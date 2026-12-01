import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {verifyScore} from '../src/project.mjs';

// Freeze source-backed models separately from the mutable recognition jobs.
// Missing models are errors: publication must never silently use old OMR.
const root=path.resolve(import.meta.dirname,'..');
const batch=path.join(root,'test-results/a4-batch');
const output=path.join(batch,'ready');
const inventory=JSON.parse(await fs.readFile(path.join(batch,'inventory/manifest.json'),'utf8'));
const vectorManifest=JSON.parse(await fs.readFile(path.join(batch,'vector/manifest.json'),'utf8'));
const forms=JSON.parse(await fs.readFile(path.join(batch,'source-form-overrides.json'),'utf8'));
for(const file of ['additional-volta-reviews.json','root-additional-volta-reviews.json','root-source-form-extra.json']){
  const additional=await read(path.join(batch,file));
  for(const[id,review]of Object.entries(additional??{})){
    if(forms[id])throw Error(`Dubbele onafhankelijke vormrecords: ${id}`);
    forms[id]=review;
  }
}
const known=new Set(['4660d2d8ef81','8c2a527cb51e']);
const curveReviews=(await read(path.join(batch,'curves-review.json')))?.sources??{};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
async function read(file){try{return JSON.parse(await fs.readFile(file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}}
const manifest={kind:'guitarist-companion-source-backed-collection',created:new Date().toISOString(),sources:[],errors:[]};
await fs.mkdir(output,{recursive:true});
for(const source of inventory.files){
  const id=source.sha256.slice(0,12);
  try{
    if(hash(await fs.readFile(source.source))!==source.sha256)throw Error('Originele bron is veranderd.');
    const vector=vectorManifest.find(row=>row.sha256===source.sha256);
    let directory=path.join(batch,known.has(id)?'exports':'repaired',id);
    let score=await read(path.join(directory,'score.json'));
    let audit=known.has(id)?null:await read(path.join(directory,'audit.json'));
    if(!score){
      if(vector?.status!=='pitch-and-rhythm-candidate')throw Error('Geen volledige bronnotatie beschikbaar.');
      directory=path.join(batch,'vector',id);
      score=await read(path.join(directory,'score.json'));
      audit=await read(path.join(directory,'audit.json'));
    }
    if(!score)throw Error('Bronmodel ontbreekt.');
    const measures=score.parts[0].measures??score.measures;
    if(known.has(id)&&!score.recognition?.sourceVerified)throw Error('De bestaande bronreferentie is niet goedgekeurd.');
    if(audit){
      if(audit.measures.length!==measures.length)throw Error('Maatindeling en bronaudit verschillen.');
      if(audit.counts.noteheads!==score.parts[0].notes.length)throw Error('Bronnootkoppen en model verschillen.');
      if(audit.counts.sourceNoteheadGlyphs!==undefined&&audit.counts.sourceNoteheadGlyphs!==audit.counts.noteheads)throw Error('Niet elke bronnootkop is één keer verwerkt.');
      if(audit.measures.some(bar=>bar.issues?.length))throw Error('Onopgeloste ritme- of toonhoogtefout.');
      const sourceChords=audit.measures.flatMap(bar=>bar.chords??[]);
      if(sourceChords.length===score.parts[0].chords.length){
        for(const [index,chord] of sourceChords.entries()){
          const target=score.parts[0].chords[index];
          if(target.symbol!==chord.symbol)throw Error('Akkoordvolgorde en bron verschillen.');
          if(chord.estimated)target.estimated=true;
        }
      }
    }
    const form=forms[id];
    if(form){
      if(form.sourceSha256!==source.sha256||form.sourceMeasureCount!==measures.length)throw Error('Vormreview hoort bij een andere bronindeling.');
      for(const change of form.measures){
        const target=measures[change.number-1];
        if(!target)throw Error(`Bronmaat ${change.number} ontbreekt.`);
        Object.assign(target,change.marks);
        if(audit)Object.assign(audit.measures[change.number-1],change.marks);
      }
      if(form.meter)for(const measure of measures){
        measure.numerator=form.meter.numerator;measure.denominator=form.meter.denominator;
      }
      if(form.tempo){score.tempo=form.tempo.bpm;score.tempoMap=[{beat:0,bpm:form.tempo.bpm}];}
      score.sourceFormReview=form;
    }
    if(id==='87d8b51a8c9d'){
      score.sourceFormReview.performanceUnsupported=true;
      score.sourceFormReview.performanceWarning='De volledige afspeelvolgorde van Dans les rues d’Antibes is niet betrouwbaar vastgelegd: twee coda’s en een buitenste C-herhaling vereisen een expliciete uitvoeringsroute. Dit project bewaart de geschreven maten voor bladbewerking; er wordt geen MIDI met een veronderstelde volledige route geleverd.';
      score.warnings.push(score.sourceFormReview.performanceWarning);
    }
    if(id==='9b5fe0bbb853'){
      score.batchExportVariants=[
        {name:'Bronnotatie · standaardstemming',notation:'staff',tuning:'standard'},
        {name:'Speelbare TAB · DADGAD',notation:'both',tuning:'dadgad'},
      ];
      score.warnings.push('Drie gedrukte driestemmige grepen vragen in standaardstemming meer spreiding dan de beschikbare gitaarzetting ondersteunt. De bronnotatie blijft behouden; de afzonderlijke DADGAD-variant behoudt alle toonhoogten en heeft speelbare TAB. DADGAD vereist D–A–D–G–A–D-stemming.');
    }
    if(id==='ee5fc505e29e'){
      const measure=measures[32];
      measure.text=[measure.text,'Bindboog bij herhaling naar maat 2'].filter(Boolean).filter((value,index,all)=>all.indexOf(value)===index).join(' · ');
    }
    // Preserve source target IDs even when an older generic builder omitted them.
    if(audit)for(const [index,bar] of audit.measures.entries())for(const field of ['segnoId','codaId','dalSegnoId','toCodaId'])if(bar[field]!==undefined)measures[index][field]=bar[field];
    score.origin={...score.origin,filename:source.name,format:'PDF',sourceSha256:source.sha256};
    score.warnings=[...new Set(score.warnings??[])];
    const uncertainty={
      estimatedChordPositions:audit?.counts?.estimatedChordPositions??0,
      unresolvedCurves:curveReviews[id]?0:(audit?.curvedMarks?.length??0),
      curveLimitations:curveReviews[id]?.remainingLimitations??[],
      sourceFormNotes:form?.unresolved??[],
      sourceFormReviewed:known.has(id)||!!form||!!audit?.sourceReview?.printedFormChecked||!!audit?.sourceReview?.reviewedForm,
      numericTempoPrinted:!!form?.tempo?.printed,
    };
    if(curveReviews[id])score.sourceCurveReview=curveReviews[id];
    if(uncertainty.estimatedChordPositions)score.warnings.push(`${uncertainty.estimatedChordPositions} akkoordposities zijn uit de horizontale bronpositie afgeleid; controleer de precieze tel bij de bron.`);
    if(uncertainty.unresolvedCurves)score.warnings.push(`${uncertainty.unresolvedCurves} bronbogen zijn niet als zekere bindboog ingelezen; vergelijk de oorspronkelijke PDF.`);
    score.warnings.push(...uncertainty.curveLimitations);
    if(form?.unresolved?.length)score.warnings.push('De bron bevat uitvoeringsaanwijzingen of een vorm die niet volledig vastligt; zie de bronopmerkingen bij dit project.');
    // Keep a conservative distinction between structural evidence and a full
    // independent musical review. A successful export cannot promote a model.
    score.batchSourceCheck={sourceSha256:source.sha256,modelFrom:directory,
      everySourceHeadAccounted:known.has(id)||audit?.counts?.noteheads===audit?.counts?.sourceNoteheadGlyphs,
      allMeasureClocksChecked:known.has(id)||audit?.measures?.every(bar=>!bar.issues?.length),uncertainty};
    verifyScore(score);
    const target=path.join(output,id);await fs.mkdir(target,{recursive:true});
    await fs.writeFile(path.join(target,'score.json'),JSON.stringify(score,null,2));
    if(audit)await fs.writeFile(path.join(target,'audit.json'),JSON.stringify(audit,null,2));
    manifest.sources.push({id,name:source.name,sha256:source.sha256,modelFrom:directory,
      measures:measures.length,notes:score.parts[0].notes.length,chords:score.parts[0].chords.length,
      sourceVerified:!!score.recognition?.sourceVerified,uncertainty});
  }catch(error){manifest.errors.push({id,name:source.name,error:error.message});}
}
manifest.status=manifest.errors.length?'incomplete':'ready';
await fs.writeFile(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2));
console.log(JSON.stringify({status:manifest.status,sources:manifest.sources.length,errors:manifest.errors},null,2));
if(manifest.errors.length)process.exitCode=1;
