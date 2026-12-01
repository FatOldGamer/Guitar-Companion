'use strict';
// Every catalogue entry is actually clicked in its own suitable score fixture.
// These assertions inspect saved, arranged music rather than a success notice.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const clone=value=>structuredClone(value),near=(a,b)=>Math.abs(a-b)<1e-7;
const q=s=>`document.querySelector(${JSON.stringify(s)})`;
const fields=['beat','duration','midi','voice','staff','stem','spelling','tieStart','tieEnd','openTieStart','repeatTieTo','tuplet','writtenDuration','slurs','beams','expression'];
function musicalState(arranged){
 return {key:arranged.score.key,tempo:arranged.score.tempo,tempoMap:arranged.score.tempoMap,measures:arranged.score.measures,
  chords:arranged.part.chords.map(n=>({beat:n.beat,symbol:n.symbol,duration:n.duration})),
  notes:arranged.part.notes.map(n=>Object.fromEntries(fields.filter(k=>n[k]!==undefined).map(k=>[k,clone(n[k])]))).sort((a,b)=>a.beat-b.beat||a.midi-b.midi||String(a.voice).localeCompare(String(b.voice)))};
}
function scenario(entry,fixture){
 const score=clone(fixture),part=score.parts[0],notes=part.notes,command=entry.command,op=command.operation;
 let first=0,last=1;
 if(['arco','pizzicato'].includes(entry.id)){
  part.name='Viool';part.instrument='other';part.program=40;delete part.tuning;
 }
 if(['brush-down','brush-up','arpeggio-down','arpeggio-up','rasgueado'].includes(entry.id)){
  notes[1].beat=notes[0].beat;notes[1].midi=67;
 }
 if(entry.id==='cards'){
  // An explicit replacement covers even the written D5 in the new chord.
  part.notes=notes.filter(note=>note.beat<4||note.beat>=8||note.beat===4);
  Object.assign(part.notes.find(note=>note.beat===4),{midi:74,eventId:'cards-melody'});
 }
 if(command.type==='expression-set')for(const n of notes.slice(0,2))n.expression=entry.id.endsWith('-clear')
  ?{articulations:['accent'],ornaments:['trill'],dynamic:'ff',hairpin:{kind:'crescendo',beats:1},grace:{midi:58,placement:'before',slash:true}}
  :{dynamic:'mp'};
 if(op){
  if(['pitch-mirror','reverse-pitches','retrograde'].includes(op.type))last=3;
  if(['set-duration','scale-duration','dot','undot','shift','quantize'].includes(op.type))last=first;
  if(op.type==='enharmonic'){
   for(const n of notes.slice(0,2)){n.midi=61;n.spelling=entry.id==='sharp-spelling'?{step:'D',alter:-1,octave:4}:{step:'C',alter:1,octave:4};}
  }
  if(entry.id==='eighth')notes[0].duration=.25;
  if(entry.id==='undot')notes[0].duration=.75;
  if(op.type==='shift'&&op.beats<0){first=last=2;}
  if(op.type==='quantize'){notes[0].beat=.13;notes[0].duration=.25;}
  if(op.type==='voice'&&op.voice==='1')for(const n of notes.slice(0,2))n.voice='2';
  if(op.type==='stem'&&op.direction==='auto')for(const n of notes.slice(0,2))n.stem='down';
  if(['beam','slur','tuplet','remove-tuplet'].includes(op.type))last=2;
  if(op.type==='untie'){notes[0].tieStart=true;notes[1].tieEnd=true;}
  if(op.type==='unslur'){notes[0].slurs=[{number:1,type:'start'}];notes[1].slurs=[{number:1,type:'stop'}];}
  if(['unbeam','reset-beams'].includes(op.type)){notes[0].beams=[{number:1,type:'begin'}];notes[1].beams=[{number:1,type:'end'}];}
  if(op.type==='remove-tuplet')for(let i=0;i<3;i++){notes[i].beat=i/3;notes[i].duration=1/3;notes[i].tuplet={actual:3,normal:2};notes[i].writtenDuration=.5;}
 }
 if(entry.id==='tuplet-custom')last=2;
 return {score,first,last};
}
function assertOperation(entry,before,after,selected){
 const op=entry.command.operation,b=before.notes,a=after.notes,chosen=selected.map(i=>b[i]),at=(beat,midi)=>a.find(n=>near(n.beat,beat)&&n.midi===midi);
 const transformed=(fn)=>{for(const n of chosen)assert.ok(at(n.beat,fn(n)),entry.id+' changes the selected sounding pitch');};
 if(op.type==='transpose')transformed(n=>n.midi+op.semitones);
 else if(op.type==='diatonic')transformed(n=>n.midi+(op.steps>0?2:-1));
 else if(op.type==='enharmonic'){
  for(const n of chosen){const changed=at(n.beat,n.midi);assert.ok(changed.spelling);assert.notDeepEqual(changed.spelling,n.spelling);if(op.preference==='sharp')assert.equal(changed.spelling.alter,1);if(op.preference==='flat')assert.equal(changed.spelling.alter,-1);}
 }else if(op.type==='pitch-mirror')transformed(n=>chosen[0].midi*2-n.midi);
 else if(op.type==='reverse-pitches')chosen.forEach((n,i)=>assert.ok(at(n.beat,chosen[chosen.length-1-i].midi)));
 else if(op.type==='retrograde'){
  const end=Math.max(...chosen.map(n=>n.beat+n.duration)),start=Math.min(...chosen.map(n=>n.beat));for(const n of chosen)assert.ok(at(start+end-n.beat-n.duration,n.midi));
 }else if(['set-duration','scale-duration','dot','undot'].includes(op.type))for(const n of chosen){
  const duration=op.type==='set-duration'?op.duration:op.type==='scale-duration'?n.duration*op.factor:op.type==='dot'?n.duration*1.5:.5;
  assert.ok(near(at(n.beat,n.midi).duration,duration),entry.id+' changes duration');
 }else if(op.type==='shift')for(const n of chosen)assert.ok(at(n.beat+op.beats,n.midi));
 else if(op.type==='quantize')for(const n of chosen)assert.ok(at(Math.round(n.beat/op.grid)*op.grid,n.midi));
 else if(op.type==='voice')for(const n of chosen)assert.equal(String(at(n.beat,n.midi).voice),op.voice);
 else if(op.type==='stem')for(const n of chosen){const value=at(n.beat,n.midi).stem;assert.ok(op.direction==='auto'?value===undefined||value==='auto':value===op.direction);}
 else if(op.type==='delete-notes')assert.equal(a.length,b.length-chosen.length);
 else if(['duplicate-notes','add-interval','split'].includes(op.type)){
  assert.equal(a.length,b.length+chosen.length);if(op.type==='add-interval')for(const n of chosen)assert.ok(at(n.beat,n.midi+op.semitones));if(op.type==='split')assert.ok(a.some(n=>n.tieStart));
 }else if(op.type==='join'){assert.equal(a.length,b.length-chosen.length+1);assert.ok(near(at(chosen[0].beat,chosen[0].midi).duration,1));}
 else if(op.type==='tie'){assert.equal(at(chosen[0].beat,chosen[0].midi).tieStart,true);assert.equal(at(chosen[1].beat,chosen[1].midi).tieEnd,true);}
 else if(op.type==='untie')assert.ok(chosen.every(n=>!at(n.beat,n.midi).tieStart&&!at(n.beat,n.midi).tieEnd));
 else if(op.type==='slur')assert.ok(a.some(n=>n.slurs?.some(mark=>mark.type==='start'))&&a.some(n=>n.slurs?.some(mark=>mark.type==='stop')));
 else if(op.type==='unslur')assert.ok(a.every(n=>!n.slurs?.length));
 else if(op.type==='beam')assert.ok(a.some(n=>n.beams?.length));
 else if(op.type==='unbeam')assert.ok(chosen.every(n=>Array.isArray(at(n.beat,n.midi).beams)&&!at(n.beat,n.midi).beams.length));
 else if(op.type==='reset-beams')assert.ok(chosen.every(n=>at(n.beat,n.midi).beams===undefined));
 else if(op.type==='tuplet')assert.ok(a.slice(0,3).every(n=>n.tuplet?.actual===3&&n.tuplet?.normal===2&&near(n.duration,1/3)));
 else if(op.type==='remove-tuplet')assert.ok(a.slice(0,3).every(n=>!n.tuplet&&near(n.duration,.5)));
 else assert.fail('Missing independent effect assertion for '+entry.id);
 assert.notDeepEqual(after,before,entry.id+' must have a real musical effect in this fixture');
}
async function exerciseAllCompositionTools(c){
 const {groups,fixture,output,runtime,open,project,selectNotes,selectMeasure,tool,action,click,fill,evaluate,until,applyDialog,step,report,record,inlineForm,recover}=c;
 const {arrangeScore}=await runtime('arrangement'),{projectBytes}=await runtime('project');
 const arranged=p=>arrangeScore(p.score,p.partId,p.settings),selected=(first,last)=>Array.from({length:last-first+1},(_,i)=>first+i);
 const controls=inlineForm||'dialog[open]';
 const field=name=>`${controls} [name="${name}"]`;
 report.actualToolCoverage=[];
 async function commitBuilder(){await click('[data-builder-continue]');await until(`Boolean(${q('#workspace')})&&!${q('#chord-builder')}`,'compositie bevestigd');}
 async function fillCheck(s,checked){const current=await evaluate(`${q(s)}?.checked`);if(current!==checked)await click(s);}
 async function closeSheet(){await click('#sheet-dialog [data-action="sheet-dialog-close"]');}
 for(const group of groups)await step('Elke knop werkelijk gebruiken · '+group.label,async()=>{
  for(const entry of group.tools){
   const trial={id:entry.id,group:group.id,status:'running',checks:[],started:new Date().toISOString()};report.actualToolCoverage.push(trial);await record();
   try{
    const setup=scenario(entry,fixture),file=path.join(output,'tool-fixture-'+entry.id+'.guitarist');
    await fs.writeFile(file,projectBytes(setup.score,'g',{mode:'original',notation:'both'},{firstMeasure:1,lastMeasure:6,bpm:90,followTempo:true,loops:1,click:true,backing:true,countInBars:0,tempoPercent:100,attempts:[]}));const basis=JSON.parse(await fs.readFile(file,'utf8'));
    await open(file);await action('ribbon:compose');
    if(entry.requires==='notes'||entry.command.type!=='action')await selectNotes(setup.first,setup.last);
    else if(entry.requires==='range')await selectMeasure(1);
    else if(['clear-selection','select-notes','select-measures'].includes(entry.id))await selectNotes(0,1);
    const before=musicalState(arranged(basis));
    await tool(entry.id);trial.clicked=true;
    if(entry.command.type==='expression-dialog'){
     if(entry.command.kind==='bend'){await fill(field('semitones'),'2','Tab');await fillCheck(field('release'),true);}
     if(entry.command.kind==='whammy')await fill(field('semitones'),'-3','Tab');
     if(entry.command.kind==='grace')await fill(field('midi'),'59','Tab');
     if(entry.command.kind==='tremolo')await fill(field('strokes'),'2','Tab');
     if(entry.command.kind==='hairpin'){await fill(field('beats'),'2','Tab');await fill(field('toDynamic'),'ff','Tab');}
     await applyDialog();
    }else if(entry.command.type==='action'){
     if(entry.id==='cards'){
      const cardPanel='dialog.progression-dialog[open]:modal';
      await until(`Boolean(${q(cardPanel+' [data-p-bar]')})`,'geselecteerde sectie als akkoordkaarten');
      assert.equal(await evaluate(`Boolean(${q('.progression-inline')})`),false,'Kaarten opent in een apart venster.');
      assert.equal(await evaluate(`document.querySelectorAll(${JSON.stringify(cardPanel+' [data-p-bar]')}).length`),1,'Alleen de gekozen bestaande maat wordt als sectie geopend.');
      assert.equal(await evaluate(`${q(cardPanel+' [data-p-bar]')}?.dataset.pBar`),'0');
      assert.match(await evaluate(`${q(cardPanel+' .progression-scope')}?.textContent||''`),/Maat 2/,'Kaart verwijst naar de werkelijk gekozen bronmaat.');
      if(inlineForm){
       await fill(cardPanel+' [data-p-field="symbol:0:0"]','Dm7','Enter');
       await until(`Boolean(${q(cardPanel+' .progression-proposal.is-selected:not([data-p-choice="original"])')})`,'Speelbaar Dm7-voorstel voor de geselecteerde maat');
       assert.match(await evaluate(`${q(cardPanel+' [data-p-action="apply"]')}.textContent`),/Voorstel toepassen/);
       await click(cardPanel+' [data-p-action="apply"]');
      }else await click(cardPanel+' [data-p-action="close"]');
      await until(`!${q(cardPanel+' [data-p-bar]')}`,'Kaartbewerking is afgerond');
     }
     else if(entry.id==='insert-measure'&&!inlineForm){assert.equal(await evaluate('document.querySelectorAll("[data-builder-measure]").length'),7);await commitBuilder();}
     else if(entry.id==='meter'){
      if(inlineForm){await fill(field('meterNumerator'),'3','Tab');await applyDialog();}
      else{await fill('#chord-builder [name="meterNumerator"]','3');await click('dialog[open] button[value="adapt"]');await commitBuilder();}
     }
     else if(entry.id==='insert-note'){await fill(field('beat'),'.125','Tab');await fill(field('duration'),'.25','Tab');await fill(field('midi'),'69','Tab');await fill(field('voice'),'2','Tab');await applyDialog();}
     else if(entry.id==='transpose-custom'){await fill(field('semitones'),'3','Tab');await applyDialog();}
     else if(entry.id==='tuplet-custom'){await fill(field('actual'),'3','Tab');await fill(field('normal'),'2','Tab');await applyDialog();}
     else if(entry.id==='duration-custom')await click(`${controls} [data-duration-id="quarter"]`);
     else if(entry.id==='dynamic')await click(`${controls} [data-expression-value="sfz"]`);
     else if(entry.id==='fingering'){await fill(field('fingering'),'3','Tab');await applyDialog();}
     else if(entry.id==='note-text'){await fill(field('text'),'Speel licht','Tab');await applyDialog();}
     else if(entry.id==='key'){await fill(field('key'),'G','Tab');await applyDialog();}
     else if(entry.id==='staff-clef'){await fill(field('staffClef'),'bass','Tab');await applyDialog();}
     else if(['section-letter','section-name','measure-text'].includes(entry.id)){await fill(field('value'),entry.id==='section-letter'?'B':entry.id==='section-name'?'Brug':'Collectief','Tab');await applyDialog();}
     else if(entry.id==='navigation'){await fill(field('navigation'),'dc-fine','Tab');await fillCheck(field('fine'),true);await applyDialog();}
     else if(entry.id==='barline'){await fill(inlineForm?field('endBarline'):'#sheet-dialog [name="endBarline"]','double','Tab');if(inlineForm)await applyDialog();else await closeSheet();}
     else if(entry.id==='ending'){await fill(inlineForm?field('volta'):'#sheet-dialog [name="volta"]','1,2','Tab');if(inlineForm)await applyDialog();else await closeSheet();}
     else if(['tempo-point','tempo-ramp'].includes(entry.id)){
      if(inlineForm){await fill(field('bpm'),'110','Tab');if(entry.id==='tempo-ramp')await fill(field('transition'),'linear','Tab');await applyDialog();}
      else{await fill('[data-tempo-row]:last-child [data-tempo-field="bpm"]','110','Tab');if(entry.id==='tempo-ramp')await click('[data-tempo-row]:last-child [data-action$=":linear"]');}
     }
     else if(entry.id==='tempo-percent'){
      const modal='dialog.modal[open]';
      if(inlineForm&&await evaluate(`Boolean(${q(modal+' [name="tempoPercent"]')})`)){
       await fill(modal+' [name="tempoPercent"]','80','Tab');
       await click(modal+' button[value="apply"]');
      }else{
       await fill(inlineForm?field('tempoPercent'):'[data-form="tempo-settings"] [name="tempoPercent"]','80','Tab');
       if(inlineForm)await applyDialog();
      }
     }
     else if(entry.id==='count-in'&&inlineForm){
      const modal='dialog.modal[open]';
      const countInInput='[data-composition-dialog="count-in"] [name="countInBars"]';
      await until(`Boolean(${q(countInInput)})`,'Afteldialoog of inline-invoer geopend');
      if(await evaluate(`Boolean(${q(modal+' '+countInInput)})`)){
       await fill(modal+' [name="countInBars"]','1','Tab');
       await click(modal+' button[value="apply"]');
       await until(`!${q(modal+' '+countInInput)}`,'Afteldialoog bevestigd');
      }else{
       await fill(field('countInBars'),'1','Tab');
       await applyDialog();
      }
      await until(`${q('.transport-bar [data-action="tempo-countin"]')}?.getAttribute("aria-pressed")==="true"`,'Aftelling actief in de afspeelbalk');
     }
    }
    const saved=await project('tool-result-'+entry.id+'.guitarist'),after=musicalState(arranged(saved));
    const notes=after.notes,first=notes.find(n=>near(n.beat,before.notes[setup.first].beat)&&n.midi===before.notes[setup.first].midi);
    const command=entry.command;
    if(command.type==='operation')assertOperation(entry,before,after,selected(setup.first,setup.last));
    else if(command.type==='expression-toggle'){
     assert.ok(notes.slice(0,2).every(n=>n.expression?.[command.field]?.includes(command.value)),entry.id+' is stored on both selected notes');assert.ok(notes.slice(2).every(n=>!n.expression?.[command.field]?.includes(command.value)),entry.id+' does not leak outside selection');
    }else if(command.type==='expression-set'){
     for(const n of notes.slice(0,2))for(const [name,value]of Object.entries(command.patch))assert.deepEqual(n.expression?.[name]??null,value,entry.id+' '+name);
    }else if(command.type==='expression-dialog'){
     const name=command.kind,value=first.expression?.[name];assert.ok(value,entry.id+' persists the dialog choice');
     if(name==='hairpin'){assert.equal(value.kind,entry.defaultValue);assert.equal(value.beats,2);assert.equal(value.toDynamic,'ff');}
     if(name==='bend'){assert.equal(value.semitones,2);assert.equal(value.release,true);}
     if(name==='whammy')assert.equal(value.semitones,-3);
     if(name==='tremolo')assert.equal(value.strokes,2);
     if(name==='grace')assert.equal(value.midi,59);
    }else{
     const id=entry.id,bar=after.measures[1];
     if(id==='insert-note')assert.ok(notes.some(n=>n.midi===69&&near(n.beat,4.125)&&near(n.duration,.25)&&String(n.voice)==='2'));
     else if(id==='insert-measure'||id==='duplicate-measures'){
      assert.equal(after.measures.length,7);
      assert.deepEqual(after.measures.map(measure=>measure.label),Array.from({length:7},(_,index)=>String(index+1)));
      if(id==='insert-measure'){
       assert.ok(!notes.some(note=>note.beat>=8&&note.beat<12),'Maat 3 is nieuw en bevat geen bestaande noten.');
       assert.deepEqual(notes.map(({beat,midi,duration})=>[beat,midi,duration]),before.notes.map(({beat,midi,duration})=>[beat<8?beat:beat+4,midi,duration]));
      }
     }
     else if(id==='delete-measures')assert.equal(after.measures.length,5);
     else if(id==='meter'){assert.equal(bar.numerator,3);assert.equal(bar.denominator,4);assert.equal(bar.length,3);}
     else if(id==='transpose-custom')assert.ok(notes.slice(0,2).every(n=>n.midi===63));
     else if(id==='tuplet-custom')assert.ok(notes.slice(0,3).every(n=>n.tuplet?.actual===3&&near(n.duration,1/3)));
     else if(id==='duration-custom')assert.ok(notes.slice(0,2).every(n=>n.duration===1));
     else if(id==='dynamic')assert.ok(notes.slice(0,2).every(n=>n.expression?.dynamic==='sfz'));
     else if(id==='fingering')assert.ok(notes.slice(0,2).every(n=>n.expression?.fingering==='3'));
     else if(id==='note-text')assert.ok(notes.slice(0,2).every(n=>n.expression?.text==='Speel licht'));
     else if(id==='key'){assert.equal(bar.key,'G');assert.deepEqual(notes.map(n=>n.midi),before.notes.map(n=>n.midi));}
     else if(id==='staff-clef'){
      assert.deepEqual(saved.score.parts.find(part=>part.id===saved.partId).staffClefEdits,[{staff:1,beat:0,clef:'bass'}]);
      assert.deepEqual(notes,before.notes);
     }
     else if(['section-letter','section-name','measure-text'].includes(id)){const name=id==='section-letter'?'sectionLetter':id==='section-name'?'sectionName':'text';assert.equal(bar[name],id==='section-letter'?'B':id==='section-name'?'Brug':'Collectief');}
     else if(id==='barline')assert.equal(bar.doubleBarline,true);
     else if(id==='ending')assert.deepEqual(bar.volta,[1,2]);
     else if(id==='navigation'){assert.equal(bar.daCapo,'fine');assert.equal(bar.fine,true);}
     else if(['break','repeat-start','repeat-end','coda','to-coda'].includes(id)){const name={break:'breakMark','repeat-start':'repeatStart','repeat-end':'repeatEnd',coda:'coda','to-coda':'toCoda'}[id];assert.ok(bar[name]);}
     else if(id==='metronome')assert.equal(saved.practice.click,!basis.practice.click);
     else if(id==='count-in')assert.equal(saved.practice.countInBars,1);
     else if(id==='tempo-percent')assert.equal(saved.practice.tempoPercent,80);
     else if(['tempo-point','tempo-ramp'].includes(id)){assert.ok(after.tempoMap.some(p=>p.beat===4&&p.bpm===110&&(id!=='tempo-ramp'||p.transition==='linear')));}
     else if(id==='clear-selection')assert.equal(await evaluate('document.querySelectorAll("#sheet .music-bar[data-selected]").length'),0);
     else if(id==='select-all'){
      if(inlineForm)assert.equal(await evaluate('new Set(Array.from(document.querySelectorAll("#sheet [data-note-id][aria-pressed=true]"),node=>node.dataset.noteId)).size'),before.notes.length);
      else assert.equal(await evaluate('document.querySelectorAll("#sheet .music-bar[data-selected]").length'),6);
     }
     else if(id==='select-measures'){await click('#sheet .music-bar[data-measure="3"] [data-select-measure]');assert.ok(await evaluate(`Boolean(${q('#sheet .music-bar[data-measure="3"][data-selected]')})`));}
     else if(id==='select-notes'){await click('#sheet [data-note-id="source:2"][role="button"]');assert.ok(await evaluate(`Boolean(${q('#sheet [data-note-id="source:2"][aria-pressed="true"]')})`));}
     else if(id==='cards'){
      if(inlineForm){
       assert.equal(after.chords.find(chord=>chord.beat===4)?.symbol,'Dm7');
       assert.deepEqual(after.chords.filter(chord=>chord.beat>=8),before.chords.filter(chord=>chord.beat>=8));
       assert.ok(!saved.score.parts[0].notes.some(note=>note.eventId==='cards-melody'),'De expliciete akkoordwijziging vervangt ook een akkoordtoon uit de oorspronkelijke melodie.');
       assert.ok(saved.score.parts[0].notes.some(note=>note.beat===4&&note.harmonyRole==='accompaniment'&&note.midi%12===2),'Dm7 klinkt vanaf de oorspronkelijke inzet.');
       const outside=note=>note.beat<4||note.beat>=8;
       assert.deepEqual(after.notes.filter(outside),before.notes.filter(outside),'Het wijzigen van één akkoord behoudt de muziek buiten de maat.');
      }else assert.deepEqual(after,before);
     }
     else assert.fail('Missing action assertion for '+id);
    }
    trial.checks.push('Actual click and independent saved/effective-state assertion');
    const changed=JSON.stringify(after)!==JSON.stringify(before)||JSON.stringify(saved.practice)!==JSON.stringify(basis.practice);
    // Practice opening also synchronises the active range; only editing tools
    // promise a reversible musical mutation. View-only actions are checked above.
    if(changed&&!['select-notes','select-measures','select-all','clear-selection',...(inlineForm?[]:['cards'])].includes(entry.id)){
     // A tempo point is added immediately; changing its BPM and transition are
     // further independent edits. Undo each real edit rather than pretending
     // a whole multi-control interaction should occupy one history entry.
     const undoCount=!inlineForm&&entry.id==='tempo-point'?2:!inlineForm&&entry.id==='tempo-ramp'?3:1;
     for(let i=0;i<undoCount;i++)await action('undo');
     const undone=await project('tool-undo-'+entry.id+'.guitarist');assert.deepEqual(musicalState(arranged(undone)),before,entry.id+' undo restores the actual music');
     if(['metronome','count-in','tempo-percent'].includes(entry.id))for(const name of ['click','countInBars','tempoPercent'])assert.equal(undone.practice[name]??(name==='countInBars'?0:name==='tempoPercent'?100:undefined),basis.practice[name],entry.id+' restores practice '+name);
     trial.checks.push('Undo restored actual notes, expression, measures and tempo');
    }
    trial.status='passed';trial.finished=new Date().toISOString();await record();
   }catch(error){
    trial.status='failed';trial.error=error.stack||String(error);trial.finished=new Date().toISOString();await record();
    if(!recover)throw error;
    await recover(entry,trial);
   }
  }
 });
 const entries=groups.flatMap(g=>g.tools);
 report.actualToolSummary={registered:entries.length,clicked:report.actualToolCoverage.filter(r=>r.clicked).length,passed:report.actualToolCoverage.filter(r=>r.status==='passed').length,proof:'Each registered tool clicked with a suitable fixture; actual saved/arranged result checked, musical edits undone and checked.'};
 assert.equal(report.actualToolCoverage.length,entries.length);
 assert.deepEqual(new Set(report.actualToolCoverage.map(r=>r.id)),new Set(entries.map(e=>e.id)));
 const failed=report.actualToolCoverage.filter(row=>row.status!=='passed'||!row.clicked);
 assert.deepEqual(failed.map(row=>row.id),[],'Knoppen met mislukte werking: '+failed.map(row=>row.id).join(', '));
}
module.exports={exerciseAllCompositionTools};
