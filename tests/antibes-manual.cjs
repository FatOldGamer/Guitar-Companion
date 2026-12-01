'use strict';

const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const {midiContent} = require('./feedback-024.cjs');

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const q = selector => `document.querySelector(${JSON.stringify(selector)})`;
const fields = name => `dialog.manual-entry-dialog [name="${name}"]`;
const ledgers = process.argv.find(arg => arg.startsWith('--antibes-ledgers='))?.slice(17)
  || 'D:\\Gitaar\\CODEX\\verification\\antibes-editor';
const sources = process.argv.find(arg => arg.startsWith('--antibes-sources='))?.slice(17)
  || 'C:\\Users\\willi\\Music\\Gumbo Jazzband\\input\\Gumbo-Website-Muziekstukken';
const TITLE = 'Dans les rues d’Antibes';
const concertForm = 'Intro · AA B AA · Interlude · CC · CC swingend · + Coda';
const transposingForm = 'Intro · AA B AA · Interlude · CC · solo CC · CC + Coda';
const routeC = '1-4,5-20,5-15,21-37,5-20,5-15,21-24,38-42,43-58,43-53,59-63,43-58,43-53,59-62,64-75';
const routeSolo = '1-4,5-20,5-15,21-37,5-20,5-15,21-24,38-42,43-58,43-53,59-63,43-58,43-53,59-63,43-58,43-53,59-62,64-75';

const specs = [
  {name:'Gitaar',file:'gitaar',ledger:'dans-guitar-entry-ledger.txt',source:'C',program:24,clef:'treble',key:'F',nextKey:'Bb',firstWritten:77,firstMidi:65,form:concertForm,route:routeC,visits:159},
  {name:'Trompet in Bes',file:'trompet',ledger:'dans-trumpet-Bb-entry-ledger.txt',source:'Bb',program:56,clef:'treble',key:'G',nextKey:'C',firstWritten:79,firstMidi:77,transposition:'b-flat',delta:-2,form:transposingForm,route:routeSolo,visits:191},
  {name:'Trombone · C-bewerking',file:'trombone',ledger:'dans-trombone-derived-entry-ledger.txt',source:'C',program:57,clef:'bass',key:'F',nextKey:'Bb',firstWritten:65,firstMidi:65,form:concertForm,route:routeC,visits:159},
  {name:'Altsaxofoon in Es',file:'altsax',ledger:'dans-altsax-Eb-entry-ledger.txt',source:'Alt',program:65,clef:'treble',key:'D',nextKey:'G',firstWritten:86,firstMidi:77,transposition:'e-flat',delta:-9,form:transposingForm,route:routeSolo,visits:191},
];

const pitchEvents = part => part.notes.map(note => [note.beat,note.duration,note.midi]);
const rhythmSpans = part => part.notes.map(note => [note.beat,note.duration]);
const noDirectImports = 'Alle noten, akkoorden en maattekens zijn als tekst getypt via het gewone editorvenster op vier lege bladen. De PDF’s zijn uitsluitend gekoppeld voor vergelijking. De proef heeft geen muziekbron geïmporteerd.';

async function runAntibesManual(h){
  const {app,output,report,step,evaluate,until,action,click,fill,key,openProject,addPart,switchPart,project,save,screenshot,opening,tabCount,arrange,actual,parseXml,parseProject,definition,pdfContent,runtime}=h;
  report.scope = noDirectImports;
  report.manualParts = [];
  const active = saved => saved.score.parts.find(part => part.id===saved.partId);
  const rehearsal = await runtime('practice');
  let finalWorkmap;

  await step('Lege editor, ongeldig handschrift en annuleren zonder wijzigingen',async()=>{
    await until(`Boolean(${q('#workspace')})&&Boolean(${q('#sheet .music-bar')})`,'lege editor');
    assert.equal(await tabCount(),1);
    const empty=await project('00-leeg.guitarist');
    assert.equal(empty.score.measures.length,4);
    assert.deepEqual(active(empty).notes,[]);
    assert.deepEqual(active(empty).chords,[]);
    await screenshot('00-blanco-editor.png');
    await action('ribbon:compose');
    await action('manual-score-entry');
    await fill(fields('manualTitle'),TITLE);
    await fill(fields('manualNotes'),'1 | 0:C4/5 | 0:C |',null);
    await click('dialog.manual-entry-dialog [data-manual-preview]');
    await until(`Boolean(${q('.manual-entry-feedback[data-error]')})`,'fout is leesbaar');
    await click('dialog.manual-entry-dialog button[value="apply"]');
    assert(await evaluate(`Boolean(${q('dialog.manual-entry-dialog[open] [data-error]')})`));
    await click('dialog.manual-entry-dialog button[value="cancel"]');
    assert.deepEqual((await project('00-leeg-na-annuleren.guitarist')).score,empty.score);
  });

  for(const [index,spec]of specs.entries())await step(`${spec.name} handmatig op een leeg blad schrijven`,async()=>{
    const ledgerText=await fs.readFile(path.join(ledgers,spec.ledger),'utf8');
    const notesText=ledgerText.split(/\r?\n/).filter(line=>/^\d+\s*\|/.test(line)).join('\n');
    assert.equal(notesText.split('\n').length,75,'Alle geschreven maten worden getypt.');
    const sourcePath=path.join(sources,`Dans les rues dAntibes ${spec.source}.pdf`);
    const sourceHash=sha256(await fs.readFile(sourcePath));
    if(index)await addPart(spec.name,String(spec.program),spec.clef);
    const empty=await project(`00-lege-${spec.file}.guitarist`);
    assert.equal(active(empty).notes.length,0);
    assert.equal(active(empty).chords.length,0);
    assert.equal(definition(active(empty)).program,spec.program);
    assert.equal(definition(active(empty)).clef,spec.clef);
    const previous=empty.score.parts.filter(part=>part.id!==empty.partId);
    await action('ribbon:compose');
    await action('manual-score-entry');
    await fill(fields('manualTitle'),TITLE);
    await fill(fields('manualComposer'),'Sidney Bechet');
    await fill(fields('manualKey'),spec.key);
    if(spec.transposition)await fill(fields('manualTransposition'),spec.transposition);
    await fill(fields('manualNotes'),notesText,null);
    await click('dialog.manual-entry-dialog details:first-of-type summary');
    await fill(fields('manualForm'),spec.form);
    const playbackNote=spec.transposition?'Oefenroute met één soloblok van 32 maten · 90 BPM als oefentempo.'
      :'Oefenroute met de gedrukte vorm · 90 BPM als oefentempo.';
    await fill(fields('manualRemark'),`${spec.file==='trombone'?'Trombonebewerking van de C-melodie, één octaaf lager dan het bronblad. ':''}${playbackNote}`);
    await fill(fields('manualRoute'),spec.route);
    await click('dialog.manual-entry-dialog [data-manual-preview]');
    await until(`${q('.manual-entry-feedback')}?.textContent.includes('75 maten · 236 noten · 51 akkoorden')`,'alle ingevoerde noten en akkoorden in het voorbeeld');
    await screenshot(`${spec.file}-getypt-voorbeeld.png`);
    await click('dialog.manual-entry-dialog button[value="apply"]');
    await until(`!${q('dialog.manual-entry-dialog[open]')}&&${q('#sheet-status')}?.textContent.includes('75 maten')`,'geschreven partij zichtbaar');
    let composed=await project(`${spec.file}-geschreven.guitarist`);
    let part=active(composed);
    assert.deepEqual(composed.score.parts.filter(row=>row.id!==part.id),previous,'Alle eerdere partijen zijn behouden.');
    assert.equal(part.notes.length,236);
    assert.equal(part.chords.length,51);
    assert.equal(part.measures.length,75);
    assert.equal(part.notes[0].midi,spec.firstMidi);
    assert.equal(part.notes.filter(note=>note.tieStart).length,6);
    assert.equal(part.notes.filter(note=>note.tuplet).length,15);
    assert.equal(part.measures[42].key,'Bb');
    assert.equal(part.performanceOrder.length,spec.visits);
    assert.equal(part.formText,spec.form);
    assert.equal(part.composer,'Sidney Bechet');
    assert.equal(part.notationTransposition,spec.transposition);
    assert.equal(part.sourceId,undefined,'De muziek bestond al voordat de PDF werd gekoppeld.');
    assert.equal(composed.practice.instrumentProgram,spec.program);

    if(spec.file==='trompet'||spec.file==='altsax'){
      const playedFirst=part.notes[0].midi;
      await click('#sheet [data-entry-kind="staff"][data-entry-note-id]');
      await key('ArrowUp');
      const moved=await project(`${spec.file}-letterstap-proef.guitarist`);
      assert.equal(active(moved).notes[0].midi,playedFirst+2,'De geschreven letterstap en klinkende pitch blijven gekoppeld.');
      await action('undo');
      composed=await project(`${spec.file}-letterstap-hersteld.guitarist`);
      part=active(composed);
      assert.equal(part.notes[0].midi,playedFirst);
      assert.equal(part.notationTransposition,spec.transposition);
    }

    await action('ribbon:files');
    await action('part-source');
    await until(`Boolean(${q('dialog[open] [data-review-link]')})`,'bronvergelijking');
    opening.push(sourcePath);
    await click('[data-review-link]');
    await until(`${q('[data-review-empty]')}?.hidden===true`,'werkelijk bronblad naast de geschreven partij',60000);
    await screenshot(`${spec.file}-bron-naast-partij.png`);
    await click('[data-review-close]');
    const linked=await project(`${spec.file}-gekoppeld.guitarist`);
    assert.deepEqual(pitchEvents(active(linked)),pitchEvents(part),'Een bron koppelen herschrijft geen noten.');
    assert.equal(sha256(Buffer.from(linked.documents[active(linked).sourceId].base64,'base64')),sourceHash);

    const standalone=await save('part-export',`${spec.file}.guitarist`);
    const single=parseProject(new Uint8Array(await fs.readFile(standalone)));
    assert.equal(single.score.parts.length,1);
    assert.deepEqual(pitchEvents(active(single)),pitchEvents(part));
    assert.equal(Object.keys(single.documents).length,1);
    assert.equal(sha256(Buffer.from(Object.values(single.documents)[0].base64,'base64')),sourceHash);
    const xmlText=await fs.readFile(await save('export-xml',`${spec.file}.musicxml`),'utf8');
    const parsed=await parseXml(xmlText);
    const playback=arrange(linked.score,linked.partId,linked.settings);
    assert.equal(parsed.measures.length,75);
    assert.equal(parsed.parts[0].notes.length,236);
    assert.equal(parsed.parts[0].notes[0].midi,spec.firstMidi);
    assert.equal(definition(parsed.parts[0]).program,spec.program);
    if(spec.delta){
      assert.match(xmlText,new RegExp(`<chromatic>${spec.delta}</chromatic>`));
      assert.equal(parsed.parts[0].notationTransposition,spec.transposition);
    }
    const midi=midiContent(await fs.readFile(await save('export-midi',`${spec.file}.mid`)));
    const timing=rehearsal.performedScoreTiming(playback.score,playback.part.id);
    assert.equal(midi.notes[0].midi,spec.firstMidi);
    assert.equal(midi.notes.length,timing.notes.length);
    const pdf=await pdfContent(app,await save('export-pdf',`${spec.file}.pdf`));
    assert(pdf.pages.length>0);
    const pdfTitle=pdf.pages[0].text.replace(/\s+/g,' ');
    assert.match(pdfTitle,/Dans les rues d[’']Antibes/);
    if(spec.transposition)assert.match(pdfTitle,new RegExp(`Geschreven in ${spec.delta===-2?'Bes':'Es'}`));
    report.manualParts.push({id:part.id,name:spec.name,program:spec.program,clef:spec.clef,sourcePath,sourceHash,
      reference:spec.file==='trombone'?'C-bewerking':'eigen geschreven editie',ledger:spec.ledger,measures:75,notes:236,chords:51,
      firstWrittenMidi:spec.firstWritten,firstSoundingMidi:spec.firstMidi,visits:spec.visits,midiAttacks:midi.notes.length,
      pdfPages:pdf.pages.length,rhythmSpans:rhythmSpans(part)});
  });

  await step('Vier geschreven partijen heropenen met hun eigen instrument en bron',async()=>{
    finalWorkmap=await save('save-project',`${TITLE}.guitarist`);
    await openProject(finalWorkmap);
    assert.equal(await tabCount(),4);
    const saved=await project('99-heropeningscontrole.guitarist');
    assert.equal(saved.score.parts.length,4);
    assert.equal(Object.keys(saved.documents).length,3,'De gitaar- en trombonebewerking delen één ongewijzigde C-bron.');
    const guitar=saved.score.parts.find(row=>row.id===report.manualParts[0].id);
    for(const checked of report.manualParts){
      await switchPart(checked.id);
      const part=saved.score.parts.find(row=>row.id===checked.id);
      const playing=actual({...saved,partId:checked.id,settings:saved.partStates[checked.id].settings});
      assert.equal(definition(playing).program,checked.program);
      assert.equal(part.notes[0].midi,checked.firstSoundingMidi);
      assert.equal(sha256(Buffer.from(saved.documents[part.sourceId].base64,'base64')),checked.sourceHash);
      assert.deepEqual(rhythmSpans(part),rhythmSpans(guitar),'De vier geschreven bladen delen alle nootmomenten en duren.');
      const concertOctave=checked.program===56||checked.program===65?12:0;
      assert.deepEqual(part.notes.map(note=>note.midi),guitar.notes.map(note=>note.midi+concertOctave),'Alle geschreven noten krijgen de bewuste klinkende omzetting.');
    }
    await switchPart(report.manualParts[0].id);
    await screenshot('99-vier-geschreven-partijen.png');
    report.workmap=finalWorkmap;
  });

  await step('Oefenen speelt elke eigen instrumentpartij en kan worden gestopt',async()=>{
    report.audio=[];
    for(const checked of report.manualParts){
      await switchPart(checked.id);
      await action('ribbon:practice');
      await click('#sheet .music-bar[data-measure="1"] [data-select-measure]');
      await until(`${q('.transport-range')}?.textContent.includes('Maat 1')`,'alleen maat 1 geselecteerd');
      await action('transport-play');
      await until(`${q('#transport-stop')}?.disabled===false`,'afspelen begonnen');
      await until(`Boolean(${q('#sheet [data-playing]')})`,'afspeelcursor loopt over het gezette blad');
      await click('#transport-stop');
      await until(`${q('#transport-stop')}?.disabled===true`,'afspelen gestopt');
      report.audio.push({part:checked.name,program:checked.program,measure:1,started:true,stopped:true,mutedTestOutput:true});
    }
  });
}

module.exports = {runAntibesManual};
