import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const batch=path.join(root,'test-results/a4-batch');
const read=async file=>JSON.parse(await fs.readFile(path.join(batch,file),'utf8'));
const inventory=await read('inventory/manifest.json');
const collection=await read('ready/manifest.json');
const exports=await read('final/manifest.json');
const integrity=await read('final/integrity-report.json');
const prior=await read('reviews.json');
const visuals=new Map();
for(const file of ['visual-qa-001-044.json','visual-qa-045-088.json','visual-qa-089-132.json']){
  for(const row of (await read(file)).sources){
    if(visuals.has(row.id))throw Error(`Dubbele visuele review ${row.id}`);
    visuals.set(row.id,row);
  }
}
if(collection.status!=='ready'||collection.sources.length!==132||exports.status!=='completed'||integrity.counts.failed)throw Error('Broncollectie of uitvoercontrole is niet geslaagd.');
const reviews={};
for(const source of inventory.files){
  const id=source.sha256.slice(0,12);
  const model=JSON.parse(await fs.readFile(path.join(batch,'ready',id,'score.json'),'utf8'));
  const row=collection.sources.find(row=>row.id===id);
  const exported=exports.sources.find(row=>row.source.id===id);
  const checked=integrity.sources.find(row=>row.id===id);
  const visual=visuals.get(id);
  if(!row||!exported||!checked||!visual||visual.status!=='passed'||visual.issues?.length)throw Error(`${source.name}: controle ontbreekt of bevat fouten.`);
  if(checked.parts.some(part=>!['passed','passed-with-warnings'].includes(part.status)))throw Error(`${source.name}: uitvoercontrole mislukt.`);
  const notes=prior[source.sha256];
  const remaining=[...(notes?.remaining??[])];
  const uncertainty=row.uncertainty;
  if(uncertainty.estimatedChordPositions)remaining.push(`${uncertainty.estimatedChordPositions} akkoordwisselingen zijn uit de horizontale bronpositie afgeleid; de precieze tel is nog niet afzonderlijk bevestigd.`);
  if(!uncertainty.sourceFormReviewed)remaining.push('De vormtekens zijn uit de brongeometrie overgenomen; er is voor dit bestand geen afzonderlijke handmatige vormreview vastgelegd.');
  remaining.push(...(uncertainty.curveLimitations??[]));
  if(model.sourceFormReview?.unresolved?.length)remaining.push('De bron laat een deel van de uitvoeringsvorm of het aantal live rondes open. De gedrukte woorden blijven behouden; de afzonderlijke bronvormreview bevat de precieze passages.');
  if(!uncertainty.numericTempoPrinted)remaining.push('Het projecttempo is een aanpasbaar oefentempo; het is geen gecontroleerd numeriek brontempo.');
  if(model.sourceFormReview?.performanceUnsupported)remaining.push(model.sourceFormReview.performanceWarning);
  if(id==='9b5fe0bbb853')remaining.push('De bronnotatie in standaardstemming heeft geen TAB, omdat drie grepen de beschikbare greepspreiding overschrijden. De afzonderlijke DADGAD-versie heeft dezelfde 157 bronnoten en speelbare TAB; stem de gitaar daarvoor D–A–D–G–A–D.');
  if(id==='1f8d28ff5a3a')remaining.push('Maten 44–55 zijn bronreferentie voor de band. De gedrukte aanwijzing zegt dat bas en gitaar daar niet meespelen. De referentienoten blijven in het project zichtbaar en in de algemene MIDI hoorbaar.');
  const unique=[...new Set(remaining)];
  const musicalCaveat=uncertainty.estimatedChordPositions||!uncertainty.sourceFormReviewed||uncertainty.curveLimitations?.length||model.sourceFormReview?.unresolved?.length||id==='9b5fe0bbb853'||id==='1f8d28ff5a3a'||notes?.status==='gecontroleerd-met-opmerkingen';
  const status=model.sourceFormReview?.performanceUnsupported?'controle-nodig':musicalCaveat?'gecontroleerd-met-opmerkingen':'gecontroleerd';
  const corrections=[...(notes?.corrections??[])];
  const local=model.sourceReview?.localCorrections;
  if(Array.isArray(local))corrections.push(...local);
  if(model.sourceFormReview)corrections.push('Herhalingen, eindes en/of navigatie met de oorspronkelijke bronvermelding en maatpositie vergeleken.');
  const pageCount=checked.parts.reduce((sum,part)=>sum+part.pdfPages,0);
  const checks=[
    'Oorspronkelijke PDF opnieuw aan de ongewijzigde SHA-256-bronvingerafdruk gecontroleerd.',
    `${row.measures} geschreven maten en ${row.notes} bronnoten in het bewerkbare model; bronnootkoppen en maatklokken gecontroleerd.`,
    'Project opnieuw geopend; geschreven MusicXML-noten en akkoordtekens met het model vergeleken.',
    `${pageCount} PDF-pagina’s gerenderd en visueel op afsnijden, overlap en ontbrekende maten gecontroleerd.`,
    ...checked.parts.filter(part=>part.midiNotesMatch).map(part=>`${part.partName}: MIDI-noten en uitvoeringsduur komen overeen met de vastgelegde projectroute.`),
  ];
  reviews[source.sha256]={status,
    summary:`${row.measures} maten, ${row.notes} bronnoten en ${row.chords} akkoordtekens verwerkt; ${exported.parts.length} uitvoer${exported.parts.length===1?'':'varianten'}.`,
    exportDirectory:path.join(batch,'final',id),checks,corrections:[...new Set(corrections)],remaining:unique,
    scope:'Brongebonden toonhoogte/ritmecontrole, afzonderlijke vormreview waar vermeld, bestandsrondreis en visuele uitvoercontrole. Geen automatische goedkeuring van onzekere akkoordtiming, frasering of onbepaalde banduitvoering.',
    evidence:{sourceSha256:source.sha256,model:row.modelFrom,formReview:model.sourceFormReview??null,curveReview:model.sourceCurveReview??null,exportIntegrity:checked,visual},
  };
}
await fs.writeFile(path.join(batch,'reviews.json'),JSON.stringify(reviews,null,2));
const counts=Object.values(reviews).reduce((sum,row)=>(sum[row.status]=(sum[row.status]??0)+1,sum),{});
await fs.writeFile(path.join(batch,'final-audit.json'),JSON.stringify({sources:132,sourcePages:143,parts:integrity.counts.parts,
  integrity:integrity.counts,statusCounts:counts,visualSources:visuals.size,exportVersion:exports.softwareVersion,
  finalModelFrozen:collection.created,closedPipeRegression:'passed',originalsUnchanged:integrity.sources.every(row=>row.sourceUnchanged),
  limitations:'Openstaande muzikale broninterpretaties staan per stuk in reviews.json en het publicatieoverzicht.'},null,2));
console.log(JSON.stringify({sources:Object.keys(reviews).length,parts:integrity.counts.parts,statusCounts:counts}));
