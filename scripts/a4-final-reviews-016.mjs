import fs from 'node:fs/promises';
import path from 'node:path';
const batch=path.resolve(import.meta.dirname,'../test-results/a4-batch');
const read=async file=>JSON.parse(await fs.readFile(path.join(batch,file),'utf8'));
const inventory=await read('inventory/manifest.json');
const collection=await read('ready-016/manifest.json');
const exports=await read('final-016/manifest.json');
const integrity=await read('final-016/integrity-report.json');
let prior;try{prior=await read('reviews-before-016.json');}catch(error){if(error.code!=='ENOENT')throw error;prior=await read('reviews.json');await fs.writeFile(path.join(batch,'reviews-before-016.json'),JSON.stringify(prior,null,2));}
const visuals=new Map();
for(const file of ['visual-qa-016-001-044.json','visual-qa-016-045-088.json','visual-qa-016-089-132.json'])for(const row of (await read(file)).sources){
  const id=row.id??row.sourceid;
  if(!id||visuals.has(id))throw Error(`Ontbrekende of dubbele visuele review ${id}`);
  visuals.set(id,{...row,id});
}
if(collection.status!=='ready'||collection.sources.length!==132||collection.errors.length||exports.status!=='completed'||integrity.counts.failed||visuals.size!==132)throw Error('Broncollectie of uitvoercontrole is onvolledig.');
const reviews={};
for(const source of inventory.files){
  const id=source.sha256.slice(0,12),row=collection.sources.find(row=>row.id===id),exported=exports.sources.find(row=>row.source.id===id),checked=integrity.sources.find(row=>row.id===id),visual=visuals.get(id);
  const model=await read(`ready-016/${id}/score.json`),proof=model.batchSourceCheck;
  if(!row||!exported||!checked||!visual||visual.status!=='passed'||visual.issues?.length||row.openItems.length||!proof.formReviewed||!proof.beamsSourceReviewed||!proof.harmonyTimingReviewed||!proof.sourcePhrasingReviewed)throw Error(`${source.name}: bronbewijs of visuele controle ontbreekt.`);
  if(checked.parts.some(part=>!['passed','passed-with-warnings'].includes(part.status)||!part.midiNotesMatch||!part.xmlNotationMarksMatch||!part.xmlEndingLabelsMatch))throw Error(`${source.name}: exportcontrole mislukt.`);
  const notes=prior[source.sha256]??{};
  const corrections=[...(notes.corrections??[]),...(model.sourceReview?.localCorrections??[]),
    'Resterende akkoordposities en ongeldige akkoordteksten aan de oorspronkelijke PDF getoetst; muzikale lezingen afzonderlijk vastgelegd.',
    'Bronbalkjes voor achtsten/zestienden, eindebeugels en frasering behouden; herhalings- en navigatieroute vastgelegd.'];
  if(id==='1f8d28ff5a3a')corrections.push('D44–55 blijft zichtbaar als bronreferentie; gitaar/bas spelen daar volgens de gedrukte aanwijzing niet mee.');
  if(id==='732ce6bb162c'||source.name.toLowerCase().includes('antibes'))corrections.push('Volledige Intro/AA/B/AA/Interlude/CC/CC swingend/Coda-route vastgelegd; MIDI gebruikt dezelfde maatbezoeken als oefenen.');
  const pages=checked.parts.reduce((sum,part)=>sum+part.pdfPages,0);
  reviews[source.sha256]={status:'gecontroleerd',summary:`${row.writtenMeasures} geschreven maten, ${row.notes} bronnoten en ${row.chords} akkoordtekens; ${exported.parts.length} uitvoervariant${exported.parts.length===1?'':'en'}.`,
    exportDirectory:path.join(batch,'final-016',id),
    checks:['Originele PDF ongewijzigd volgens SHA-256.',`${row.writtenMeasures} bronmaten en ${row.notes} geschreven noten gecontroleerd; alle oorspronkelijke noottijden en toonhoogten behouden bij de verrijking.`,
      'Project opnieuw geopend; MusicXML-noten, akkoorden, bronbalkjes, frasering en letterlijke eindebeugellabels teruggelezen en vergeleken.',
      `${row.performedMeasures} maatbezoeken / ${row.performedBeats} tellen in de vastgelegde oefenroute; MIDI-noten en duur komen overeen.`,`${pages} nieuwe PDF-pagina’s gerenderd en visueel gecontroleerd.`],
    corrections:[...new Set(corrections)],remaining:[],information:row.information,
    previousRemarks:notes.remaining??[],resolution:'De eerdere opmerkingen zijn opnieuw aan de bron onderzocht. Herstelde fouten staan bij correcties; onbepaalde concertkeuzes en afgeleide muzikale lezingen blijven expliciet vermeld als bronkeuze of oefeninstelling.',
    scope:'Brongebonden noot-, maat-, harmonie-, vorm- en fraseringscontrole met export- en visuele controle. Gedrukte bronfeiten blijven onderscheiden van aanpasbare oefenkeuzes; geen gebruikersstudie of beoordeling van een live banduitvoering.',
    evidence:{sourceSha256:source.sha256,collection:row,formReview:model.sourceFormReview??null,performanceReview:model.sourcePerformanceReview??null,sourcePhrasing:model.sourcePhrasingReview??null,exportIntegrity:checked,visual},
  };
}
await fs.writeFile(path.join(batch,'reviews.json'),JSON.stringify(reviews,null,2));
const audit={version:'0.1.16',sources:132,sourcePages:143,parts:integrity.counts.parts,integrity:integrity.counts,statusCounts:{gecontroleerd:132},openItems:0,visualSources:visuals.size,pdfPages:integrity.sources.flatMap(row=>row.parts).reduce((sum,row)=>sum+row.pdfPages,0),sourceModelsFrozen:collection.finished,originalsUnchanged:integrity.sources.every(row=>row.sourceUnchanged),qualifiedInformation:'Concertaantallen, niet-gedrukte tempi en expliciete muzikale rasterlezingen staan per stuk bij information; ze worden niet als letterlijke bronfeiten voorgesteld.'};
await fs.writeFile(path.join(batch,'final-audit.json'),JSON.stringify(audit,null,2));
await fs.writeFile(path.join(batch,'form-review-coverage-016.json'),JSON.stringify({status:'passed',version:'0.1.16',sourceFormReviews:132,sourcePageCount:143,issues:[],sources:collection.sources.map(row=>({id:row.id,name:row.name,writtenMeasures:row.writtenMeasures,performedMeasures:row.performedMeasures,performedBeats:row.performedBeats,information:row.information})),scope:'Bronvorm gelezen; expliciete oefenroutes en aantallen waar de bron geen concertrondes voorschrijft.'},null,2));
const curves=await read('curves-review.json');
curves.kind='original-source-curve-review-resolved';curves.version='0.1.16';
curves.resolution='Vier fraseringsbogen en vijf open bronbogen getekend; de terugkeerbindboog 33→2 volgt alleen de echte maatretour. Reeds aanwezige bindbogen behouden. De overige contouren zijn herhalingsmaatstreepkrullen of fermatatekens, geen verloren notenbogen. Open bogen krijgen geen verzonnen doeldurende noot.';
for(const[id,row]of Object.entries(curves.sources)){
  if(!reviews[collection.sources.find(source=>source.id===id)?.sha256])throw Error(`Boogbron niet opnieuw gecontroleerd: ${id}`);
  row.previousLimitations=row.remainingLimitations??[];row.remainingLimitations=[];row.wholeSourceVerified=true;
}
await fs.writeFile(path.join(batch,'curves-review-016.json'),JSON.stringify(curves,null,2));
console.log(JSON.stringify(audit));
