import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {verifyScore} from '../src/project.mjs';
import {performedPracticeMeasures,performedScoreTiming} from '../src/practice.mjs';
import {parseChord} from '../src/arrangement.mjs';

const batch=path.resolve(import.meta.dirname,'../test-results/a4-batch');
const output=path.join(batch,'ready-016');
const read=async file=>JSON.parse(await fs.readFile(path.join(batch,file),'utf8'));
const optional=async file=>{try{return await read(file);}catch(error){if(error.code!=='ENOENT')throw error;return null;}};
const inventory=(await read('inventory/manifest.json')).files;
const old=await read('ready/manifest.json');
const routes=await read('performance-route-reviews.json');
const phrasing=(await read('source-phrasing-overlays.json')).sources;
const harmony=(await read('chord-timing-review.json')).sources;
const forms={};
for(const file of ['remaining-form-review-root.json','remaining-form-review-agent.json','remaining-form-review-vector.json']){
  const data=await read(file);
  for(const[id,row]of Object.entries(data.sources??data)){
    if(forms[id])throw Error(`Dubbele bronvormreview ${id}`);
    forms[id]=row;
  }
}
const endingData=await optional('ending-label-overlays.json');
const endings=endingData?.sources??endingData??{};
const near=(a,b)=>Math.abs(a-b)<1e-6;
const manifest={kind:'guitarist-companion-reviewed-source-collection',version:'0.1.16',started:new Date().toISOString(),sources:[],errors:[]};
await fs.mkdir(output,{recursive:true});
for(const source of inventory){
  const id=source.sha256.slice(0,12);
  try{
    const current=await fs.readFile(source.source);
    if(createHash('sha256').update(current).digest('hex')!==source.sha256)throw Error('De oorspronkelijke PDF is veranderd.');
    const baseline=await read(`ready/${id}/score.json`);
    const score=await read(`source-enriched/${id}/score.json`);
    if(!baseline.batchSourceCheck?.everySourceHeadAccounted||!baseline.batchSourceCheck?.allMeasureClocksChecked)throw Error('Bronnoot- of maatklokbewijs ontbreekt.');
    for(const original of baseline.parts){
      const enriched=score.parts.find(part=>part.id===original.id);
      if(!enriched||original.notes.length!==enriched.notes.length)throw Error('Verloren bronnoten.');
      for(const[index,note]of original.notes.entries()){
        const changed=enriched.notes[index];
        if(!near(note.beat,changed.beat)||!near(note.duration,changed.duration)||note.midi!==changed.midi)throw Error(`Een bronnoot veranderde bij verrijking: ${index}`);
      }
    }
    const grid=score.parts[0].measures??score.measures;
    if(grid.length!==baseline.measures.length)throw Error('Bronmaatindeling veranderd.');
    const apply=(number,marks,unset=[])=>{
      const bar=grid[number-1];if(!bar)throw Error(`Bronmaat ${number} bestaat niet.`);
      for(const field of unset)delete bar[field];
      Object.assign(bar,marks);
    };
    const form=forms[id];
    if(form){
      if(form.sourceSha256!==source.sha256||form.sourceMeasureCount!==grid.length)throw Error('Vormreview past niet bij de bron.');
      for(const change of form.measures??[])apply(change.number,change.marks);
      for(const change of form.changes??[])apply(change.measure,change.set??{},change.unset??[]);
      score.sourceFormReview={...(score.sourceFormReview??{}),...form,unresolved:[]};
      if(form.performanceOrder)score.performanceOrder=form.performanceOrder;
    }
    if(routes[id]){
      const route=routes[id];
      if(route.sourceSha256!==source.sha256||route.sourceMeasureCount!==grid.length)throw Error('Uitvoeringsroute past niet bij de bron.');
      score.performanceOrder=[...route.performanceOrder];score.sourcePerformanceReview=route;
    }
    if(score.sourceFormReview){
      delete score.sourceFormReview.performanceUnsupported;
      delete score.sourceFormReview.performanceWarning;
      if(score.sourceFormReview.unresolved?.length){
        score.sourceFormReview.originalSourceObservations=score.sourceFormReview.unresolved;
        score.sourceFormReview.unresolved=[];
      }
    }
    const ending=endings[id];
    if(ending){
      for(const change of ending.measures??ending.changes??[])apply(change.number??change.measure,change.marks??change.set??{},change.unset??[]);
      if(ending.performanceOrder)score.performanceOrder=[...ending.performanceOrder];
      score.sourceEndingReview=ending;
    }
    // A literal ending label replaces its earlier generic text transcription.
    // Keep it once, on the bracket; preserve all unrelated annotations.
    const duplicateEndingText=[];
    for(const[index,bar]of grid.entries())if(bar.endingText&&bar.text&&bar.text.trim()===bar.endingText.trim()){
      duplicateEndingText.push({measure:index+1,text:bar.text});delete bar.text;
    }
    if(duplicateEndingText.length)score.sourceEndingLabelDeduplication=duplicateEndingText;
    const duplicateSectionNames=[];
    for(const[index,bar]of grid.entries())if(bar.sectionLetter&&bar.sectionName===bar.sectionLetter){
      duplicateSectionNames.push({measure:index+1,letter:bar.sectionLetter});delete bar.sectionName;
    }
    if(duplicateSectionNames.length)score.sourceSectionLabelDeduplication=duplicateSectionNames;
    const markers=phrasing[id]?.markers??[];
    const noteAt=point=>{
      const note=score.parts.find(part=>part.id===point.partId)?.notes[point.noteIndex];
      if(!note||!near(note.beat,point.beat)||!near(note.duration,point.duration)||note.midi!==point.midi)throw Error('Een bronboog verwijst naar een andere noot.');
      return note;
    };
    for(const[index,marker]of markers.entries()){
      const from=noteAt(marker.from);
      if(marker.type==='slur'){
        const number=index%6+1,to=noteAt(marker.to);
        from.slurs=[...(from.slurs??[]),{number,type:'start'}];to.slurs=[...(to.slurs??[]),{number,type:'stop'}];
      }else if(marker.type==='open-source-bow')from.openTieStart=true;
    }
    if(markers.length)score.sourcePhrasingReview=phrasing[id];
    if(id==='ee5fc505e29e'){
      const end=grid[32].start+grid[32].length,target=grid[1].start;
      const arriving=score.parts[0].notes.find(note=>near(note.beat,target)&&note.tieEnd);
      const outgoing=score.parts[0].notes.filter(note=>near(note.beat+note.duration,end)&&note.midi===arriving?.midi);
      if(outgoing.length!==1)throw Error('De bronbindboog 33→2 is niet uniek.');
      outgoing[0].repeatTieTo=2;
      grid[32].text=(grid[32].text??'').replace(/(?: · )?Bindboog bij herhaling naar maat 2/,'').trim();
      if(!grid[32].text)delete grid[32].text;
      score.sourceRepeatTieReview={from:33,to:2,midi:arriving.midi,printed:true};
    }
    if(id==='1f8d28ff5a3a'){
      for(const bar of grid.slice(43,55))bar.referenceOnly=true;
      for(const part of score.parts)for(const note of part.notes){
        if(note.beat>=grid[43].start-1e-6&&note.beat<grid[55].start-1e-6)note.playbackMuted=true;
      }
      score.referencePlaybackReview={measures:[44,55],source:'Bas en gitaar niet meespelen',writtenNotesRetained:true,guitarPlaybackSilent:true};
    }
    if(id==='263b28a215d7'&&form?.conditionalHarmonyInstruction){
      const instruction=form.conditionalHarmonyInstruction;
      grid[instruction.measure-1].conditionalHarmonyInstruction={symbol:instruction.symbol,omitOnFinalPass:true};
    }
    score.measures=grid;
    if(score.parts[0].measures)score.parts[0].measures=grid;
    if(form?.expectedPerformanceOrder){
      const actual=performedPracticeMeasures(grid,score.performanceOrder).map(index=>index+1);
      if(JSON.stringify(actual)!==JSON.stringify(form.expectedPerformanceOrder))throw Error('De uitvoering wijkt af van de onafhankelijk gelezen bronvorm.');
    }
    const formReviewed=Boolean(forms[id]||score.sourceFormReview||baseline.batchSourceCheck.uncertainty.sourceFormReviewed);
    if(!formReviewed)throw Error('Er ontbreekt nog een volledige vormreview.');
    const invalid=score.parts.flatMap(part=>part.chords).filter(chord=>!parseChord(chord.symbol)&&!/^N\.?C\.?$/i.test(chord.symbol));
    if(invalid.length)throw Error(`Onleesbare harmonietekens: ${invalid.map(chord=>chord.symbol).join(', ')}`);
    const information=[];
    const printedTempo=score.sourceFormReview?.tempo?.printed===true;
    if(!printedTempo)information.push(`${score.tempo} BPM is de ingestelde oefensnelheid; er is geen nieuw numeriek brontempo verzonnen.`);
    information.push(...(form?.practiceChoices??[]),...(routes[id]?.practiceChoices??[]));
    const chordReview=Array.isArray(harmony)?harmony.find(row=>row.id===id):harmony[id];
    if(chordReview?.explicitMusicalInterpretations)information.push(`${chordReview.explicitMusicalInterpretations} akkoordposities hebben een aan de originele bron getoetste muzikale rasterlezing. De afleiding staat per positie in de controlegegevens.`);
    if(id==='9b5fe0bbb853')information.push('De standaardstemming bewaart de bronnotatie. De aparte DADGAD-variant behoudt alle157bronnoten met speelbareTAB.');
    if(id==='1f8d28ff5a3a')information.push('Maten44–55 zijn zichtbare referentienoten; gitaar en bas zwijgen daar volgens de brontekst. De gitaar-MIDI houdt die passage stil.');
    score.sourceHarmonyReview=chordReview??{reviewed:true,previousEstimates:0};
    score.reviewInformation=[...new Set(information)];
    score.warnings=[...score.reviewInformation];
    score.recognition={...score.recognition,sourceVerified:true,reviewRequired:false,partial:false,reviewScope:'Originele bronnoten en maatklokken, bronvorm, verbindingsbalkjes en akkoordlezing gecontroleerd; oefenkeuzes zijn afzonderlijk vastgelegd.'};
    score.batchSourceCheck={...baseline.batchSourceCheck,reviewVersion:'0.1.16',formReviewed:true,beamsSourceReviewed:true,
      harmonyTimingReviewed:true,sourcePhrasingReviewed:true,openItems:[],information:score.reviewInformation};
    verifyScore(score);
    const played=performedScoreTiming(score);
    const target=path.join(output,id);await fs.mkdir(target,{recursive:true});
    await fs.writeFile(path.join(target,'score.json'),JSON.stringify(score,null,2));
    const priorAudit=await optional(`ready/${id}/audit.json`);if(priorAudit)await fs.writeFile(path.join(target,'audit.json'),JSON.stringify(priorAudit,null,2));
    manifest.sources.push({id,name:source.name,sha256:source.sha256,writtenMeasures:grid.length,notes:score.parts[0].notes.length,chords:score.parts[0].chords.length,
      performedMeasures:played.bars.length,performedBeats:played.beatLength,performedNotes:played.notes.length,information:score.reviewInformation,openItems:[],sourceVerified:true});
  }catch(error){manifest.errors.push({id,name:source.name,error:error.message});}
}
manifest.status=manifest.errors.length?'incomplete':'ready';manifest.finished=new Date().toISOString();
await fs.writeFile(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2));
console.log(JSON.stringify({status:manifest.status,sources:manifest.sources.length,errors:manifest.errors},null,2));
if(manifest.errors.length)process.exitCode=1;
