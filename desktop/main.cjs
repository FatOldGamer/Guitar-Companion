'use strict';

const {installEpipeGuards}=require('./log-stream-errors.cjs');
installEpipeGuards([process.stdout,process.stderr]);

const { app, BrowserWindow, dialog, ipcMain, session, Menu, screen, shell } = require('electron');
const fs = require('node:fs/promises');
const {COPYFILE_EXCL}=require('node:fs').constants;
const path = require('node:path');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const { setTimeout:delay } = require('node:timers/promises');
const { fileURLToPath, pathToFileURL } = require('node:url');
const { recoverPdfChords } = require('./pdf-chords.cjs');
const { createSavedOutputs } = require('./saved-outputs.cjs');
const { createRecentProjects, isProjectPath, projectTitle } = require('./recent-projects.cjs');
const {mainRequest}=require('./ipc-contracts.cjs');
const {createRecognitionProgress}=require('./recognition-progress.cjs');
const {createPdfInspector}=require('./pdf-info.cjs');
const {createToolWindows}=require('./tool-windows.cjs');
const inspectPdf=createPdfInspector();
const {publicUrl,createPublicRequests,musicSearchUrl}=require('./public-requests.cjs');
const publicRequests=createPublicRequests();
const requestPublic=publicRequests.request;
const {omrRecoveryPlan,omrIncompletePages,omrCompletedPages}=require('./omr-book.cjs');
const {MAX_PDF_BYTES,MAX_PDF_PAGES,pdfRecognitionBudgetMs}=require('../src/pdf-limits.mjs');

const entry = path.resolve(__dirname, '../dist/index.html');
const entryUrl = pathToFileURL(entry).href;
const limit = 20 * 1024 * 1024;
const projectLimit = 256 * 1024 * 1024;
const formats = { project: ['guitarist', 'Guitarist Companion-muziekstuk'], xml: ['musicxml', 'MusicXML'], midi: ['mid', 'MIDI'], pdf: ['pdf', 'PDF'], wav: ['wav', 'WAV'] };
const {displayVersion,version}=require('../package.json');
const publicVersion=displayVersion??version;
const profile=path.join(app.getPath('appData'),`Guitarist Companion ${publicVersion}`);
app.setPath('userData',profile);
app.setPath('sessionData',profile);
const testMode = process.argv.includes('--self-test');
const visibleToolTest=testMode&&process.argv.includes('--visible-tool-windows');
let smoke = null;
if (testMode) {
  try {
    smoke = require('../tests/desktop.cjs');
    smoke.isolate(app);
  } catch (error) {
    console.error(error.message);
    app.exit(1);
    return;
  }
}
let win, dirty = false, closeConfirmed = false, closeSaveRequested = false, recognition;
let pdfLayout;
const toolWindows=createToolWindows({BrowserWindow,ipcMain,screen,getMainWindow:()=>win,entry,preload:path.join(__dirname,'preload.cjs'),testMode:testMode&&!visibleToolTest});
const savedOutputs = createSavedOutputs(shell);
const outputFolders=new Map();

const recentProjects = createRecentProjects({directory:app.getPath('userData'),readProject:readBounded});
const localFiles = new Map();
app.enableSandbox();
app.setAppUserModelId('nl.guitarist.companion.audit.d');

const owns = (object, key) => Object.hasOwn(object, key);
const within = (root, candidate) => {
  const relative = path.relative(root, candidate);
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
};
const trusted = url => {
  try { const parsed = new URL(url); parsed.hash = ''; return parsed.href === entryUrl; }
  catch { return false; }
};

function handle(name, fn) {
  ipcMain.handle(`guitarist:${name}`, async (event, argument) => {
    if (event.sender !== win?.webContents || !event.senderFrame || event.senderFrame !== event.sender.mainFrame || !trusted(event.senderFrame.url)) {
      throw new Error('Aanvraag buiten het lokale hoofdvenster.');
    }
    return fn(mainRequest(name,argument));
  });
}

function fileBytes(value,maximum=limit) {
  if (!(value instanceof Uint8Array) || value.byteLength < 1 || value.byteLength > maximum) throw new Error(`Kies een bestand van maximaal ${maximum/1024/1024} MB.`);
  return Buffer.from(value);
}

async function readBounded(filename,{signal,maximum=/\.(guitarist|json)$/i.test(filename)?projectLimit:/\.pdf$/i.test(filename)?MAX_PDF_BYTES:limit}={}) {
  signal?.throwIfAborted();
  const handle = await fs.open(filename, 'r');
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size < 1 || stat.size > maximum) throw new Error(`Kies een bestand van maximaal ${maximum/1024/1024} MB.`);
    const bytes = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      signal?.throwIfAborted();
      const { bytesRead } = await handle.read(bytes, offset, Math.min(1024*1024,bytes.length-offset), offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    if (offset !== stat.size) throw new Error('Het bestand is gewijzigd tijdens het openen.');
    return new Uint8Array(bytes.subarray(0, offset));
  } finally { await handle.close(); }
}

function safeTitle(value) {
  const title = String(value ?? 'gitaarpartij').replaceAll('♯','#').replaceAll('♭','b').replaceAll('𝄫','bb').replaceAll('𝄪','##')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').slice(0, 100).replace(/^[. ]+|[. ]+$/g, '');
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(title) ? `_${title}` : title || 'gitaarpartij';
}

function rememberLocalFile(filename,title,accepted=false) {
  const id = randomUUID();
  localFiles.set(id,{filename:path.normalize(filename),title,accepted});
  return id;
}

async function readLocalFile(filename, bytes, title) {
  if (typeof filename !== 'string' || !path.isAbsolute(filename)) return null;
  bytes ??= await readBounded(filename);
  if (title===undefined&&isProjectPath(filename)) {
    try { title=projectTitle(bytes); }
    catch (error) { if(error.code!=='INVALID_PROJECT')throw error; }
  }
  const localFileId=rememberLocalFile(filename,title);
  return {name:path.basename(filename),bytes,localFileId,project:title!==undefined};
}

async function saveOutput(kind, title, bytes, projectFileId) {
  if (!owns(formats, kind)) throw new Error('Kies een uitvoerformaat.');
  const [extension, name] = formats[kind];
  let destination;
  if (kind==='project'&&projectFileId!==undefined) {
    const project=localFiles.get(projectFileId);
    if(!project?.accepted||project.title===undefined||!isProjectPath(project.filename))throw new Error('Open het muziekstuk opnieuw of gebruik Opslaan als.');
    destination=project.filename;
  } else {
    const output = await dialog.showSaveDialog(win, {
      title: `${name} opslaan`, defaultPath: path.join(outputFolders.get(kind)||'',`${safeTitle(title)}.${extension}`), filters: [{ name, extensions: [extension] }],
    });
    if (output.canceled || !output.filePath) return { canceled: true };
    destination = output.filePath;
    if (path.extname(destination).toLowerCase() !== `.${extension}`) throw new Error(`Gebruik de extensie .${extension}.`);
  }
  const pending = path.join(path.dirname(destination), `.${randomUUID()}.pending`);
  try {
    await fs.writeFile(pending, bytes, { flag: 'wx' });
    // Explorer, virus scanners and other readers can hold a short-lived lock
    // on Windows. Keep the original intact until the atomic replace succeeds.
    const retryDelays=[25,50,100,200];
    for(let attempt=0;;attempt++){
      try { await fs.rename(pending,destination);break; }
      catch(error) {
        if(process.platform!=='win32'||!['EPERM','EBUSY','EACCES'].includes(error.code)||attempt>=retryDelays.length)throw error;
        await delay(retryDelays[attempt]);
      }
    }
  } finally { await fs.unlink(pending).catch(() => {}); }
  const saved = { canceled: false, ...savedOutputs.remember(destination) };
  outputFolders.set(kind,path.dirname(destination));
  if (kind === 'project') {
    const recent = await recentProjects.remember(destination,bytes);
    saved.recentWarning = recent.warning;
    saved.projectFileId = projectFileId??rememberLocalFile(destination,recent.item.title,true);
  }
  return saved;
}

function validWave(bytes) {
  return bytes.length>=48&&bytes.subarray(0,4).toString('ascii')==='RIFF'&&bytes.subarray(8,16).toString('ascii')==='WAVEfmt '&&
    bytes.readUInt32LE(4)===bytes.length-8&&bytes.readUInt32LE(16)===16&&bytes.readUInt16LE(20)===1&&bytes.readUInt16LE(22)===2&&
    bytes.readUInt32LE(24)>0&&bytes.readUInt32LE(28)===4*bytes.readUInt32LE(24)&&bytes.readUInt16LE(32)===4&&
    bytes.readUInt16LE(34)===16&&bytes.subarray(36,40).toString('ascii')==='data'&&bytes.readUInt32LE(40)===bytes.length-44&&
    (bytes.length-44)%4===0;
}

function exportBytes(kind,value) {
  if (!['pdf','xml','midi','wav'].includes(kind)) throw Error('Dit uitvoerformaat is onbekend.');
  const bytes=fileBytes(value,kind==='pdf'||kind==='wav'?64*1024*1024:limit);
  if (kind==='pdf'&&bytes.subarray(0,5).toString('ascii')!=='%PDF-') throw Error('Het PDF-bestand is ongeldig.');
  if (kind==='midi'&&bytes.subarray(0,4).toString('ascii')!=='MThd') throw Error('Het MIDI-bestand is ongeldig.');
  if (kind==='xml'&&!/<score-partwise\b/.test(bytes.subarray(0,512).toString('utf8'))) throw Error('Het MusicXML-bestand is ongeldig.');
  if (kind==='wav'&&!validWave(bytes)) throw Error('Het WAV-bestand is ongeldig.');
  return bytes;
}

async function saveSeparateOutputs({kind,entries}) {
  let total=0;
  const prepared=entries.map(entry=>{
    total+=entry.bytes.byteLength;
    if(total>128*1024*1024)throw Error('Deze uitvoer is te groot. Exporteer de partijen per stuk.');
    return {title:safeTitle(entry.title),bytes:exportBytes(kind,entry.bytes)};
  });
  const directory=await dialog.showOpenDialog(win,{
    title:`Map voor ${formats[kind][1]}-bestanden kiezen`,
    defaultPath:outputFolders.get(kind)||await recentProjects.openFolder(),
    properties:['openDirectory','createDirectory'],
  });
  if(directory.canceled||!directory.filePaths?.[0])return {canceled:true,files:[]};
  const folder=directory.filePaths[0],files=[];
  if(!path.isAbsolute(folder))throw Error('Kies een volledige opslaglocatie.');
  const extension=formats[kind][0];
  outputFolders.set(kind,folder);
  try{
    for(const {title,bytes} of prepared){
      const pending=path.join(folder,`.${randomUUID()}.pending`);
      try{
        await fs.writeFile(pending,bytes,{flag:'wx'});
        for(let suffix=1;;suffix++){
          const destination=path.join(folder,`${title}${suffix===1?'':` (${suffix})`}.${extension}`);
          try{
            try{await fs.link(pending,destination);}
            catch(error){
              if(!['ENOTSUP','EOPNOTSUPP','ENOSYS','EPERM'].includes(error.code))throw error;
              await fs.copyFile(pending,destination,COPYFILE_EXCL);
            }
            files.push(savedOutputs.remember(destination));
            break;
          }catch(error){if(error.code!=='EEXIST')throw error;}
        }
      }finally{await fs.unlink(pending).catch(()=>{});}
    }
  }catch(error){
    if(!files.length)throw error;
    return {canceled:false,files,error:'De overige bestanden zijn niet opgeslagen. Controleer de gekozen map en probeer de ontbrekende partijen opnieuw.'};
  }
  return {canceled:false,files};
}


function omrHome() {
  if (app.isPackaged) return path.join(process.resourcesPath, 'audiveris');
  return __dirname.includes('.asar') ? path.resolve(__dirname, '../../audiveris') : path.resolve(__dirname, '../.local/audiveris/Audiveris');
}

async function recognize({ name, bytes: value, pages, notationOnly }) {
  if (recognition) throw new Error('Er loopt al een herkenning.');
  const extension = path.extname(name).toLowerCase(), isPdf=extension==='.pdf';
  const bytes = fileBytes(value,isPdf?MAX_PDF_BYTES:limit);
  const valid = { '.pdf': () => bytes.subarray(0, 5).toString() === '%PDF-', '.png': () => bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])), '.jpg': () => bytes[0] === 255 && bytes[1] === 216, '.jpeg': () => bytes[0] === 255 && bytes[1] === 216, '.tif': () => ['49492a00','4d4d002a'].includes(bytes.subarray(0,4).toString('hex')), '.tiff': () => ['49492a00','4d4d002a'].includes(bytes.subarray(0,4).toString('hex')) };
  if (!owns(valid, extension) || !valid[extension]()) throw new Error('Kies een geldige PDF, PNG, JPG of TIFF.');
  const home = omrHome(), executable = path.join(home, 'Audiveris.exe');
  const job = { controller: new AbortController(), child: null, canceled:false };
  recognition = job;
  job.progress=createRecognitionProgress({send:event=>{
    if(recognition===job&&win?.webContents&&!win.webContents.isDestroyed?.()&&trusted(win.webContents.mainFrame.url))win.webContents.send('guitarist:recognition-progress',event);
  }});
  job.progress.update('prepare','Bronbestand en lokale herkenner voorbereiden.');
  const temp = path.resolve(os.tmpdir());
  let directory,outcome='failed';
  const timeForPages=count=>setTimeout(() => job.controller.abort(new Error(
    `De herkenner heeft ${count===1?'de gekozen pagina':`de ${count} gekozen pagina’s`} niet binnen de beschikbare tijd afgerond. Probeer een kleiner paginabereik.`
  )),pdfRecognitionBudgetMs(count));
  const selection=[...new Set(pages)].sort((a,b)=>a-b);
  let timeout=timeForPages(isPdf?(selection.length||MAX_PDF_PAGES):1);
  try {
    await fs.access(executable).catch(() => { throw new Error('De lokale Audiveris-bundel ontbreekt.'); });
    job.controller.signal.throwIfAborted();
    let sourcePageCount;
    if(isPdf)try{
      const info=await inspectPdf({name,bytes,signal:job.controller.signal,runtimeHome:app.isPackaged?path.join(process.resourcesPath,'pdf-runtime'):undefined});
      sourcePageCount=info.pageCount;
      job.progress.update('prepare','PDF gecontroleerd. Lokale herkenning wordt gestart.',{pageCount:info.pageCount});
    }catch{job.controller.signal.throwIfAborted();}
    if(sourcePageCount&&pages.some(page=>page>sourcePageCount))throw new Error(`Deze PDF heeft ${sourcePageCount} pagina’s. Kies alleen bestaande bronpagina’s.`);
    const workload=isPdf?(selection.length||sourcePageCount||MAX_PDF_PAGES):1;
    clearTimeout(timeout);timeout=timeForPages(workload);
    directory = await fs.mkdtemp(path.join(temp, 'gc-omr-'));
    const output = path.join(directory, 'result'), profile = path.join(directory, 'profile');
    const source = path.join(directory, `score${extension}`);
    await Promise.all([fs.mkdir(output), fs.mkdir(profile), fs.writeFile(source, bytes,{signal:job.controller.signal})]);
    job.controller.signal.throwIfAborted();
    let tail = '', partial = false,rasterRetryNeeded=false;
    const audiveris=require('./audiveris-process.cjs');
    const capture=chunk=>{
      const message=tail+chunk.toString();
      partial||=/no correct rhythm|error visiting measure|unresolved rhythm|Voice\{[^}\r\n]*excess:[^}\r\n]*\}\s+too long/i.test(message);
      rasterRetryNeeded||=/Measure\.purgeVoices|org\.audiveris\.omr\.sheet\.rhythm\.PageRhythm|\bMetronomeInter\.getNoteGlyph\b/.test(message);
      tail=message.slice(-3200);
      job.progress.readLog(chunk.toString());
    };
    const runAudiveris=(input,selected,target)=>audiveris.runAudiveris({job,input,selected,target,workload,home,profile,directory,executable,capture});
    const rasterSettings={
      runtimeHome:app.isPackaged?path.join(process.resourcesPath,'pdf-runtime'):undefined,
      popplerHome:app.isPackaged?path.join(process.resourcesPath,'poppler'):path.resolve(__dirname,'../.local/poppler'),signal:job.controller.signal};
    let {input:recognitionInput,tabPages,notice:tabNotice}=isPdf&&notationOnly
      ? await require('./pdf-raster.cjs').prepareNotationPdf({source,target:path.join(directory,'score-notation.pdf'),bytes,selection,pageCount:sourcePageCount,...rasterSettings,
        onPrepare:()=>job.progress.update('prepare','De gekozen pagina’s worden op TAB onder notenbalken gecontroleerd.')})
      : {input:source,tabPages:[],notice:''};
    job.progress.update('recognize','Audiveris herkent de gekozen bronpagina’s. Dit gebeurt lokaal.', {pageCount:sourcePageCount??1});
    await runAudiveris(recognitionInput,selection,output);
    job.controller.signal.throwIfAborted();
    const recognizedFiles = [],recognizedBooks=[];
    async function collectMusic(folder) {
      for (const item of await fs.readdir(folder, { withFileTypes: true })) {
        const child = path.join(folder, item.name);
        if (item.isFile() && /\.(mxl|musicxml)$/i.test(item.name)) recognizedFiles.push(child);
        if(item.isFile()&&/\.omr$/i.test(item.name))recognizedBooks.push(child);
        if (item.isDirectory()) await collectMusic(child);
      }
    }
    let recoveryPlan,incompletePages=[],rasterizedPages=[],rasterSourcePages=[];
    async function exportCompletedBook(folder){
      recognizedFiles.length=0;recognizedBooks.length=0;recoveryPlan=undefined;incompletePages=[];
      await collectMusic(folder);
      if(recognizedFiles.length||recognizedBooks.length!==1)return;
      const runtimeHome=app.isPackaged?path.join(process.resourcesPath,'pdf-runtime'):undefined;
      const bookBytes=await readBounded(recognizedBooks[0],{signal:job.controller.signal,maximum:MAX_PDF_BYTES});
      recoveryPlan=omrRecoveryPlan(bookBytes,{requestedPages:pages,runtimeHome});
      if(!recoveryPlan)incompletePages=omrIncompletePages(bookBytes,{requestedPages:pages,runtimeHome});
      if(recoveryPlan){
        job.progress.update('recover',`De herkenner kon bronpagina’s ${recoveryPlan.skippedPages.join(', ')} niet lezen. De reeds herkende muziekpagina’s worden geëxporteerd.`);
        const resumed=path.join(folder,'recovered');await fs.mkdir(resumed);
        await runAudiveris(recognizedBooks[0],recoveryPlan.validSheetIds,resumed);
        // Audiveris can retain the export path stored in book.xml rather than
        // the new -output folder. Search this job's original book directory too.
        recognizedFiles.length=0;recognizedBooks.length=0;await collectMusic(folder);
      }
    }
    await exportCompletedBook(output);
    if(tabPages.length&&(!recognizedFiles.length||recoveryPlan)){
      const originalOutput=path.join(directory,'original-result');
      await fs.mkdir(originalOutput);
      tail='';partial=false;rasterRetryNeeded=false;tabPages=[];
      tabNotice='Met TAB apart hield de herkenning geen volledige partituur over. De volledige bron is opnieuw gelezen.';
      job.progress.update('recover','De herkenner leest de oorspronkelijke pagina’s opnieuw, inclusief TAB.');
      await runAudiveris(source,selection,originalOutput);
      await exportCompletedBook(originalOutput);
    }
    // Retry the upstream rhythm or metronome OCR failure once. Only incomplete
    // pages are rasterized, leaving other pages and the selection unchanged.
    if(!recognizedFiles.length&&extension==='.pdf'&&rasterRetryNeeded&&incompletePages.length){
      job.progress.update('recover',`Bronpagina’s ${incompletePages.join(', ')} worden lokaal als verliesloze scan opnieuw gelezen. De overige bronpagina’s blijven gelijk.`);
      const {rasterizePdf}=require('./pdf-raster.cjs');
      const raster=await rasterizePdf({...rasterSettings,bytes:new Uint8Array(bytes),pages:incompletePages});
      job.controller.signal.throwIfAborted();
      const hybrid=path.join(directory,'retry.pdf'),retryOutput=path.join(directory,'retry-result');
      await Promise.all([fs.writeFile(hybrid,fileBytes(raster.bytes,MAX_PDF_BYTES),{signal:job.controller.signal}),fs.mkdir(retryOutput)]);
      rasterizedPages=[...raster.rasterizedPages];
      rasterSourcePages=[...raster.sourcePages];
      job.progress.update('recognize',`Dezelfde bron wordt opnieuw herkend; alleen bronpagina’s ${rasterizedPages.join(', ')} zijn als verliesloze scan voorbereid.`);
      await runAudiveris(hybrid,[...new Set(pages)].sort((a,b)=>a-b),retryOutput);
      await exportCompletedBook(retryOutput);
      if(recoveryPlan?.skippedPages.some(page=>rasterizedPages.includes(page)))throw new Error(`De opnieuw gelezen bronpagina’s ${rasterizedPages.join(', ')} konden niet volledig worden herkend. Deze muziekpagina’s zijn niet weggelaten. Bekijk de oorspronkelijke PDF en kies zo nodig een ander bereik.`);
    }
    const [result] = recognizedFiles.sort((a,b) => a.localeCompare(b, 'en', { numeric:true }));
    if(!result&&incompletePages.length)throw new Error(`De notenherkenning kon bronpagina’s ${incompletePages.join(', ')} niet afronden. Daardoor kon geen volledige bewerkbare partij worden gemaakt. De oorspronkelijke PDF is niet gewijzigd. Bekijk deze pagina’s in het bronvoorbeeld of kies een ander bereik.`);
    if (!result) throw new Error(`Audiveris vond geen bewerkbare partituur. ${tail.trim().split(/\r?\n/).slice(-3).join(' ').slice(-400)}`);
    let pdfChords, pdfMeasureJoins, pdfFirstMeasureLabel, pdfMeasurePositions, pdfHeader, sourcePages;
    const warnings = partial ? ['Audiveris meldde een probleem met het ritme. Gebruik dit blad als concept en vergelijk de maten met de scan.'] : [];
    if(tabNotice)warnings.push(tabNotice);
    if(tabPages.length)warnings.push(`TAB is voor de notenherkenning apart gehouden op bronpagina’s ${tabPages.map(row=>row.page).join(', ')}. De originele PDF bevat nog alle TAB.`);
    if(rasterizedPages.length)warnings.push(`Bronpagina’s ${rasterizedPages.join(', ')} zijn na een herkenningsfout opnieuw gelezen via een verliesloze lokale scan. De oorspronkelijke PDF is ongewijzigd. Dit blijft een herkenningsconcept: controleer de noten en ritmen aan de bron.`);
    if(recoveryPlan)warnings.push(`Bronpagina’s ${recoveryPlan.skippedPages.join(', ')} zijn door de herkenner als ongeldig gemarkeerd en niet overgenomen. De overige herkende pagina’s zijn behouden. Vergelijk deze selectie met de oorspronkelijke PDF.`);
    if (recognizedFiles.length > 1) warnings.push(`De herkenner vond ${recognizedFiles.length} afzonderlijke partituren. Deze import opent het eerste deel. Kies de pagina’s van een volgend deel om het apart te openen.`);
    if (extension === '.pdf') {
      if(!recoveryPlan&&!rasterizedPages.length&&recognizedFiles.length===1&&recognizedBooks.length===1){
        try {
          sourcePages=omrCompletedPages(await readBounded(recognizedBooks[0],{signal:job.controller.signal,maximum:MAX_PDF_BYTES}),{requestedPages:pages,
            runtimeHome:app.isPackaged?path.join(process.resourcesPath,'pdf-runtime'):undefined});
        } catch { job.controller.signal.throwIfAborted(); }
      }
      job.progress.update('recover','Akkoordtekens en maatposities uit de oorspronkelijke PDF controleren.');
      const signal = AbortSignal.any([job.controller.signal, AbortSignal.timeout(30000)]);
      try {
        const recovery = await recoverPdfChords({
          inputPath: source, resultPath: result, selectedPages: recoveryPlan?.sourcePages??[...new Set(pages)].sort((a, b) => a - b), signal,
          audiverisHome:home,runtimeHome: app.isPackaged ? path.join(process.resourcesPath, 'pdf-runtime') : undefined,
        });
        pdfChords = recovery?.parts;
        pdfMeasureJoins = recovery?.joins;
        pdfFirstMeasureLabel = recovery?.firstMeasureLabel;
        pdfMeasurePositions = recovery?.positions;
        pdfHeader = recovery?.header;
        warnings.push(...(recovery?.warnings || []));
      } catch (error) {
        job.controller.signal.throwIfAborted();
        console.warn('PDF-akkoordtekst kon niet worden uitgelezen:', error.message);
        warnings.push('De akkoordtekst kon niet rechtstreeks uit deze PDF worden gelezen. Controleer de herkende akkoorden aan de bron.');
      }
    }
    job.controller.signal.throwIfAborted();
    const resultBytes=await readBounded(result,{signal:job.controller.signal});
    job.controller.signal.throwIfAborted();
    outcome='completed';
    return { name: path.parse(name).name+path.extname(result), bytes: resultBytes, recognition:{ partial:partial||Boolean(recoveryPlan)||Boolean(rasterizedPages.length),jobId:job.progress.jobId,
      ...(tabPages.length?{tabPages}:{}),
      ...(sourcePages?.length?{sourcePages}:{}),
      ...(rasterizedPages.length?{rasterized:true,rasterizedPages,...(!recoveryPlan?{sourcePages:pages.length?[...new Set(pages)].sort((a,b)=>a-b):rasterSourcePages}:{})}:{}),
      ...(recoveryPlan?{recovered:true,sourcePages:recoveryPlan.sourcePages,skippedPages:recoveryPlan.skippedPages}:{}) },
      warnings, pdfChords, pdfMeasureJoins, pdfFirstMeasureLabel, pdfMeasurePositions, pdfHeader };
  } catch (error) {
    if (job.canceled) {outcome='canceled';return { canceled:true };}
    throw error;
  } finally {
    clearTimeout(timeout);
    if (directory && within(temp, directory) && /^gc-omr-/.test(path.basename(directory))) await fs.rm(directory, { recursive: true, force: true }).catch(() => {});
    job.progress.finish(outcome,outcome==='completed'?'Notenherkenning gereed. De partijen worden ingelezen.':outcome==='canceled'?'Notenherkenning geannuleerd. Je huidige partij blijft behouden.':'Notenherkenning gestopt. Bekijk de foutmelding voor de vervolgstap.');
    recognition = null;
  }
}

function start() {
  const local = session.defaultSession;
  const own = (contents, isMainFrame, url) => contents === win?.webContents && isMainFrame !== false && trusted(contents.mainFrame.url) && (!url || trusted(url));
  local.setPermissionRequestHandler((contents, permission, reply, details) => reply(permission === 'media' && own(contents, details.isMainFrame, details.requestingUrl) && details.mediaTypes?.join() === 'audio'));
  local.setPermissionCheckHandler((contents, permission, _origin, details) => permission === 'media' && own(contents, details.isMainFrame, details.requestingUrl) && details.mediaType === 'audio');
  local.webRequest.onBeforeRequest(({ url }, reply) => {
    let allowed = /^(data|blob):/.test(url);
    if (url.startsWith('file:')) {
      try { allowed = within(path.dirname(entry), fileURLToPath(url)); } catch { allowed = false; }
    }
    reply({ cancel: !allowed });
  });
  local.on('will-download', event => event.preventDefault());
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({ width: 1440, height: 960, minWidth: 780, minHeight: 620, show: false,
    title: `Guitarist Companion ${publicVersion}`, backgroundColor: '#152338', icon: path.join(__dirname, '../assets/mark.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true, spellcheck: false, backgroundThrottling:false, offscreen:testMode&&!visibleToolTest },
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const target=new URL(url);
      if(target.origin==='https://archive.org'||target.hostname==='ae.vicfirth.com'&&publicUrl(target.href))shell.openExternal(target.href).catch(() => {});
    } catch { /* No navigation. */ }
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', event => event.preventDefault());
  win.on('page-title-updated',event=>event.preventDefault());
  win.webContents.on('will-attach-webview', event => event.preventDefault());
  win.on('close', event => {
    if (!dirty || closeConfirmed || testMode) return;
    event.preventDefault();
    if(closeSaveRequested)return;
    const choice=dialog.showMessageBoxSync(win,{type:'warning',title:'Onbewaarde wijzigingen',message:'Wil je je wijzigingen opslaan voordat je afsluit?',buttons:['Opslaan en sluiten','Sluiten zonder opslaan','Verder werken'],defaultId:0,cancelId:2,noLink:true});
    if(choice===0){
      closeSaveRequested=true;
      win.webContents.send('guitarist:save-before-close');
    }else if(choice===1){
      closeConfirmed=true;
      win.close();
    }
  });
  win.on('closed', () => {
    toolWindows.dispose();
    recognition?.controller.abort();
    publicRequests.cancelAll();
    app.quit();
  });
  if (!testMode||visibleToolTest) win.once('ready-to-show', () => win.show());
  const loaded=win.loadFile(entry);
  if(visibleToolTest)return loaded.then(()=>{win.show();win.focus();});
  return loaded;
}

handle('info', async () => ({ version: publicVersion, omr: await fs.access(path.join(omrHome(), 'Audiveris.exe')).then(() => true, () => false) }));
handle('choose-file', async () => {
  const extensions = ['guitarist','json','pdf','png','jpg','jpeg','tif','tiff','gp','gp3','gp4','gp5','gp6','gp7','gp8','gpx','mxl','xml','musicxml','mid','midi','txt','tab','cho','chopro','chordpro'];
  const defaultPath=await recentProjects.openFolder();
  const result = await dialog.showOpenDialog(win, { title:'Bestand openen', properties:['openFile'], filters:[{name:'Alle muziekbestanden',extensions}],...(defaultPath?{defaultPath}:{}) });
  if (result.canceled || !result.filePaths[0]) return null;
  return readLocalFile(result.filePaths[0]);
});
handle('read-dropped-file', filename => readLocalFile(filename));
handle('accept-open-file', async localFileId => {
  const file=localFiles.get(localFileId);
  if(!file)return;
  await recentProjects.openedFile(file.filename,file.title);
  file.accepted=true;
});
handle('save', async ({ kind, title, bytes: value, projectFileId }) => {
  const bytes=kind==='project'?fileBytes(value,projectLimit):exportBytes(kind,value);
  if(kind==='project')projectTitle(bytes);
  return saveOutput(kind, title, bytes, projectFileId);
});
handle('save-separate-outputs',saveSeparateOutputs);
handle('output-preview-pdf',async()=>new Uint8Array(await win.webContents.printToPDF({preferCSSPageSize:true,printBackground:true})));
handle('print-pdf', async ({ title }) => saveOutput('pdf', title, await win.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true })));
handle('reveal-saved', request => savedOutputs.reveal(request));
handle('recent-projects', () => recentProjects.list());
handle('open-recent-project', async request => {
  const {filename,bytes,title}=await recentProjects.open(request,{deferRemember:true});
  return readLocalFile(filename,bytes,title);
});
handle('remove-recent-project', request => recentProjects.remove(request));
handle('request', requestPublic);
handle('cancel-request',request=>publicRequests.cancel(request));
handle('open-music-search',async request=>{
  const url=musicSearchUrl(request);
  await shell.openExternal(url);
  return {opened:true,provider:request.provider};
});
handle('inspect-pdf',async({name,bytes:value,layout})=>{
  const options={name,bytes:fileBytes(value,MAX_PDF_BYTES),layout,runtimeHome:app.isPackaged?path.join(process.resourcesPath,'pdf-runtime'):undefined};
  if(!layout)return inspectPdf(options);
  pdfLayout?.abort();
  const controller=new AbortController();pdfLayout=controller;
  try{return await inspectPdf({...options,signal:controller.signal});}
  finally{if(pdfLayout===controller)pdfLayout=undefined;}
});
handle('cancel-pdf-layout',()=>{
  if(!pdfLayout)return false;
  pdfLayout.abort();return true;
});
handle('recognize', recognize);
handle('cancel-recognition', () => {
  if (!recognition || recognition.controller.signal.aborted) return false;
  recognition.canceled = true;
  recognition.progress.cancel();
  recognition.controller.abort(new Error('Notenherkenning geannuleerd.'));
  return true;
});
handle('set-dirty', value => { dirty = value; });
handle('complete-close-save', saved=>{
  if(!closeSaveRequested)return false;
  closeSaveRequested=false;
  if(saved!==true||dirty)return false;
  closeConfirmed=true;win.close();return true;
});

app.whenReady().then(start).then(async () => {
  if (testMode) app.exit(await smoke.run({ win, app, dialog }));
}).catch(error => {
  if (testMode) { console.error(error); app.exit(1); return; }
  dialog.showErrorBox('Guitarist Companion kan niet starten', error.message);
  app.exit(1);
});
app.on('window-all-closed', () => app.quit());
