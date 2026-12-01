'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');

const range=(from,to)=>Array.from({length:to-from+1},(_,i)=>from+i);
const expectedRoute=[1,...range(2,9),...range(2,7),...range(10,27),...range(2,7),...range(10,27)];

function readMidi(bytes){
  assert.equal(bytes.subarray(0,4).toString(),'MThd');
  const resolution=bytes.readUInt16BE(12), notes=[], endTicks=[], active=new Map();
  for(let chunk=14;chunk<bytes.length;){
    assert.equal(bytes.subarray(chunk,chunk+4).toString(),'MTrk');
    let at=chunk+8, tick=0, status;
    const end=at+bytes.readUInt32BE(chunk+4);
    const vlq=()=>{
      let value=0, byte;
      do {byte=bytes[at++];value=(value<<7)|(byte&127);} while(byte&128);
      return value;
    };
    while(at<end){
      tick+=vlq();
      if(bytes[at]&128)status=bytes[at++];
      if(status===255){
        const type=bytes[at++], length=vlq();
        if(type===47)endTicks.push(tick);
        at+=length;
        continue;
      }
      const kind=status&240, pitch=bytes[at++];
      if(kind===192||kind===208)continue;
      const velocity=bytes[at++], key=[status&15,pitch].join('/');
      if(kind===144&&velocity){
        const note={start:tick/resolution,pitch};
        notes.push(note);
        active.set(key,note);
      } else if(kind===128||kind===144){
        assert.ok(active.has(key),'Iedere note-off sluit een actieve noot.');
        active.get(key).end=tick/resolution;
        active.delete(key);
      }
    }
    assert.equal(at,end);
    chunk=end;
  }
  assert.equal(active.size,0);
  return {resolution,notes,endTicks};
}

async function runBlueMoonFine({win,app,dialog,output}){
  const input=process.argv.find(value=>value.startsWith('--accept-blue-moon-fine=')).split('=').slice(1).join('=');
  const report={status:'running',packaged:app.isPackaged,version:app.getVersion(),expectedRoute};
  const record=()=>fs.writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2));
  const originalOpen=dialog.showOpenDialog,originalSave=dialog.showSaveDialog;
  let savePath;
  const evaluation=code=>win.webContents.executeJavaScript(code,true);
  const selector=action=>`[data-action="${action}"]`;
  const query=css=>`document.querySelector(${JSON.stringify(css)})`;
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function until(expression,caption,wait=18000){
    const deadline=Date.now()+wait;
    do{
      const observed=await evaluation(expression);
      if(observed)return observed;
      const error=await evaluation(`${query('#notice.error.show')}?.textContent`);
      if(error)throw Error(caption+' — '+error);
      await pause(60);
    }while(Date.now()<deadline);
    throw Error(caption+' duurde te lang.');
  }
  async function click(css){
    const point=await until(`(()=>{const n=${query(css)};if(!n||n.disabled||n.closest('[hidden]'))return null;
      n.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});const r=n.getBoundingClientRect();
      const x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);
      return n.contains(document.elementFromPoint(x,y))?{x,y}:null;})()`,css);
    for(const type of ['mousePressed','mouseReleased'])await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1});
  }
  async function save(action,name){
    if(!await evaluation(`Boolean(${query(selector(action))})`))await click(selector('inspector:export'));
    savePath=path.join(output,name);
    await click(selector(action));
    await until(`${query('#notice')}?.textContent.includes(${JSON.stringify(name)})`,name+' opgeslagen');
    return fs.readFile(path.join(output,name));
  }
  try {
    assert.equal(app.isPackaged,true);
    const project=JSON.parse(await fs.readFile(input,'utf8'));
    assert.equal(project.score.measures[26].fineOffset,3);
    assert.equal(project.score.measures[0].length,4);
    project.practice={...project.practice,bpm:600,followTempo:false,tempoPercent:100,countInBars:0,click:true,backing:true,listen:false};
    const fixture=path.join(output,'Blue Moon-afspeelproef.guitarist');
    await fs.writeFile(fixture,JSON.stringify(project));
    dialog.showOpenDialog=async()=>({canceled:false,filePaths:[fixture]});
    dialog.showSaveDialog=async()=>{
      assert.ok(savePath);
      const filePath=savePath;
      savePath=null;
      return {canceled:false,filePath};
    };
    win.setContentSize(1440,970);
    win.webContents.setBackgroundThrottling(false);
    win.webContents.setAudioMuted(true);
    win.webContents.debugger.attach('1.3');
    await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
    await record();
    await click(selector('open-project'));
    await until(`${query('.workspace-title h1')}?.textContent===${JSON.stringify(project.score.title)}&&Boolean(${query('#sheet [data-navigation-mark="fine"][data-placement="beat"]')})`,'Blue Moon met Fine geopend');
    await evaluation(`(()=>{
      const started=performance.now(),observations=[];
      const take=()=>{const text=document.querySelector('#transport-position')?.textContent??'';
        if(observations.at(-1)?.text!==text)observations.push({time:performance.now()-started,text});};
      const observer=new MutationObserver(take);
      observer.observe(document.body,{childList:true,subtree:true,characterData:true});
      take();
      window.blueMoonFineProbe={observations,observer};
    })()`);
    await click('#transport-play');
    await until(`${query('#notice')}?.textContent.includes('Oefening afgerond.')&&! ${query('#transport-play')}.disabled`,'Volledige muziek afgespeeld',45000);
    report.observed=await evaluation(`(()=>{const p=window.blueMoonFineProbe;p.observer.disconnect();return p.observations;})()`);
    const ticks=report.observed.map(event=>/Maat (\d+) · tel (\d+)/.exec(event.text)).filter(Boolean);
    const visits=[];
    for(const [_,measure,pulse] of ticks){
      const last=visits.at(-1);
      if(last?.measure===Number(measure))last.pulses.push(Number(pulse));
      else visits.push({measure:Number(measure),pulses:[Number(pulse)]});
    }
    report.visits=visits;
    assert.deepEqual(visits.map(visit=>visit.measure),expectedRoute);
    assert.deepEqual(visits.filter(visit=>visit.measure===27).map(visit=>visit.pulses),[[1,2,3,4],[1,2,3]]);
    const midi=readMidi(await save('export-midi','Blue Moon.mid'));
    assert.deepEqual(midi.endTicks,[227*midi.resolution,227*midi.resolution]);
    assert.deepEqual(midi.notes[0],{start:3,end:4,pitch:60});
    assert.deepEqual(midi.notes.at(-1),{start:219.5,end:227,pitch:53});
    assert.deepEqual(midi.notes.find(note=>note.start===131),{start:131,end:132,pitch:60});
    assert.ok(midi.notes.every(note=>note.start<227&&note.end<=227));
    report.midi={...midi,beats:227};
    const pdf=await save('export-pdf','C-partij voor gitaar.pdf');
    assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
    report.status='passed';
    return 0;
  } catch(error){
    report.status='failed';
    report.error=error.stack;
    return 1;
  } finally {
    dialog.showOpenDialog=originalOpen;
    dialog.showSaveDialog=originalSave;
    if(win.webContents.debugger.isAttached())win.webContents.debugger.detach();
    await record();
  }
}

module.exports={runBlueMoonFine};
