import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { unzipSync } from 'fflate';
import { importMusic, parseMusicXml } from '../src/sources.mjs';
import { mergeRecognizedLeadSheet } from '../src/recognized-lead-sheet.mjs';
import { joinRecognizedMeasures } from '../src/recognized-measures.mjs';
import { sourceReviewIssues } from '../src/source-review.mjs';

const threshold=1e-5;
const decoder=new TextDecoder();
const names=new Set(['baby-brown','big-butter']);
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const directory=process.argv[2];
const destination=process.argv[3];
assert.ok(directory && destination,'Geef de herkenningsmap en het bestand voor de vergelijking op.');

function commonPart(score,id) {
  return score.parts.find(part=>part.id===id)??[...score.parts].sort((a,b)=>b.notes.length-a.notes.length)[0];
}

function measureNotes(score,id) {
  const part=commonPart(score,id);
  const grid=part.measures??score.measures;
  const issuesByMeasure=Map.groupBy(sourceReviewIssues(score,part.id),issue=>issue.measure);
  return grid.map((bar,index)=>{
    const end=bar.start+bar.length;
    const notes=part.notes.filter(note=>note.beat>=bar.start-threshold && note.beat<end-threshold)
      .map(note=>({beat:note.beat-bar.start,duration:note.duration,midi:note.midi}))
      .sort((a,b)=>a.beat-b.beat || a.midi-b.midi || a.duration-b.duration);
    return {measure:index+1,label:bar.label,notes,time:[bar.numerator,bar.denominator],length:bar.length,
      sourcePage:bar.sourcePage??null,reviewRequired:bar.reviewRequired===true,
      issues:issuesByMeasure.get(index)??[],
      ...(bar.reviewReason?{reviewReason:bar.reviewReason}:{}),clef:bar.clef??part.clef??null,
      clefLine:part.clefLine??null,staffClefs:bar.staffClefs??[]};
  });
}

function sameTime(left,right) {
  return left.time.every((number,index)=>number===right.time[index]) &&
    Math.abs(left.length-right.length)<threshold && left.notes.length===right.notes.length &&
    left.notes.every((note,index)=>Math.abs(note.beat-right.notes[index].beat)<threshold && Math.abs(note.duration-right.notes[index].duration)<threshold);
}

function reviewCounts(rows) {
  return {valsAlarm:rows.filter(row=>row.status==='exact'&&row.issues.length).length,
    gemist:rows.filter(row=>row.status!=='exact'&&row.status!=='extra'&&!row.issues.length).length};
}

function compare(actual,expected) {
  const counts={exact:0,octaaf:0,verschillend:0,ontbreekt:0,extra:0};
  const rows=[];
  for(let index=0;index<Math.max(actual.length,expected.length);index++){
    const left=actual[index],right=expected[index];
    let status;
    if(!left)status='ontbreekt';
    else if(!right)status='extra';
    else if(!sameTime(left,right))status='verschillend';
    else {
      const pitchDifferences=left.notes.map((note,index)=>note.midi-right.notes[index].midi);
      status=pitchDifferences.every(value=>!value)?'exact':
        [12,-12].some(octave=>pitchDifferences.every(value=>value===octave))?'octaaf':'verschillend';
    }
    counts[status]++;
    rows.push({position:index+1,status,actual:left??null,source:right??null,issues:left?.issues??[]});
  }
  return {counts:{...counts,...reviewCounts(rows)},rows,expectedMeasures:expected.length,actualMeasures:actual.length};
}

function musicText(bytes,file) {
  if (!file.endsWith('.mxl')) return decoder.decode(bytes);
  const entries=unzipSync(bytes);
  const container=decoder.decode(entries['META-INF/container.xml']);
  const named=container.match(/full-path="([^"<>]+)"/u)?.[1];
  const source=named??Object.keys(entries).find(entry=>!entry.startsWith('META-INF/') && /\.(xml|musicxml)$/iu.test(entry));
  assert.ok(entries[source],'De gecomprimeerde partituur mist het aangegeven MusicXML-bestand.');
  return decoder.decode(entries[source]);
}

function basis(score) {
  return {
    measures:score.measures.length,
    parts:score.parts.map(part=>({id:part.id,name:part.name,clef:part.clef??null,staves:part.staves??1,
      measures:measureNotes(score,part.id),notes:part.notes.length})),
    metadata:score.recognition??null,warnings:score.warnings,
  };
}

function nativeStructure(xml) {
  return [...xml.matchAll(/<part\s+id="([^"]+)">([\s\S]*?)<\/part>/gu)].map(([,id,body])=>{
    const measures=[...body.matchAll(/<measure\b[^>]*>([\s\S]*?)<\/measure>/gu)].map(([,bar])=>bar);
    const systems=[];
    for(const bar of measures){
      if(!systems.length||/<print\b[^>]*\bnew-(?:system|page)="yes"/u.test(bar))systems.push(0);
      systems[systems.length-1]++;
    }
    const openingClefs=[...(measures[0]??'').matchAll(/<clef[^>]*>\s*<sign>([^<]+)<\/sign>(?:\s*<line>([^<]+)<\/line>)?/gu)]
      .map(([,sign,line])=>sign+(line??''));
    const meter=body.match(/<time\b[^>]*>\s*<beats>([^<]+)<\/beats>\s*<beat-type>([^<]+)<\/beat-type>/u);
    return {id,measures:measures.length,systems,openingClefs,openingMeter:meter?`${meter[1]}/${meter[2]}`:null};
  });
}

function orderedTriples(notes) {
  return notes.sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]);
}

function historicalBaby(scanned,ref,xml) {
  const byPart=scanned.parts.map(part=>({id:part.id,byLabel:new Map(measureNotes(scanned,part.id).map(bar=>[bar.label,bar]))}));
  const xmlClefs=new Map([...xml.matchAll(/<part\s+id="([^"]+)">([\s\S]*?)<\/part>/gu)].map(([,id,body])=>[id,
    [...body.matchAll(/<measure\s+number="([^"]+)"[^>]*>([\s\S]*?)<\/measure>/gu)].flatMap(([,label,measure])=>
      [...measure.matchAll(/<clef[^>]*>([\s\S]*?)<\/clef>/gu)].map(([,clef])=>({label:Number(label),
        sign:clef.match(/<sign>([^<]+)/u)?.[1]??null,octaveChange:Number(clef.match(/<clef-octave-change>([^<]+)/u)?.[1]??0)})))]));
  const rows=ref.maataudit.map(row=>{
    let offset=0;
    const readings=row.recognitionLabels.flatMap(label=>{
      const current=byPart.flatMap(part=>part.byLabel.has(String(label))?[{id:part.id,bar:part.byLabel.get(String(label))}]:[]);
      const entries=current.map(({id,bar})=>({id,label,offset,bar,xmlClef:xmlClefs.get(id)?.filter(clef=>clef.label<=label).at(-1)??null}));
      offset+=current[0]?.bar.length??0;
      return entries;
    });
    const detected=orderedTriples(readings.flatMap(({bar,offset})=>bar.notes.map(note=>[note.beat+offset,note.duration,note.midi])));
    const reference=orderedTriples(row.expected.map(triple=>[...triple]));
    const sameRhythm=detected.length===reference.length&&detected.every((note,index)=>Math.abs(note[0]-reference[index][0])<threshold&&Math.abs(note[1]-reference[index][1])<threshold);
    const differences=sameRhythm?detected.map((note,index)=>note[2]-reference[index][2]):[];
    const status=!sameRhythm?'verschillend':differences.every(delta=>delta===0)?'exact':
      [12,-12].some(octave=>differences.every(delta=>delta===octave))?'octaaf':'verschillend';
    return {measure:row.bar,recognitionLabels:row.recognitionLabels,status,differences,reference,detected,
      historicalClassification:row.exact?'exact':row.octaveOnly?'octaaf':'verschillend',
      historicalMatches:JSON.stringify(detected)===JSON.stringify(orderedTriples(row.recognized.map(triple=>[...triple]))),
      readings:readings.filter(entry=>entry.bar.notes.length).map(({id,label,xmlClef})=>({id,label,xmlClef})),
      issues:readings.filter(entry=>entry.bar.notes.length||!detected.length).flatMap(({id,label,bar})=>bar.issues.map(issue=>({...issue,id,label})))};
  });
  return {sourceSha256:ref.sourceSha256,sourceClef:{sign:'G',octaveChange:0},
    sourceOctavePolicy:'Toonhoogte op de gedrukte G-sleutel zonder 8 vergeleken. De herkende XML wisselt tussen G met 8 erboven en eronder.',
    counts:{exact:rows.filter(row=>row.status==='exact').length,octaaf:rows.filter(row=>row.status==='octaaf').length,
      min12:rows.filter(row=>row.status==='octaaf'&&row.differences[0]===-12).length,plus12:rows.filter(row=>row.status==='octaaf'&&row.differences[0]===12).length,
      verschillend:rows.filter(row=>row.status==='verschillend').length,identiekeHerkenningHistorisch:rows.filter(row=>row.historicalMatches).length,
      ...reviewCounts(rows)},xmlClefs:[...xmlClefs],rows};
}

function amazingGrace(score,labels) {
  // Read against the five printed systems, preserving the written octave. The
  // footer explicitly states that a guitar performs this part an octave lower.
  const chordNotes={G:[55,59,62],D7:[62,66,72],C:[60,64,67]};
  const chords=['G','G','D7','G','G','D7','G','G','C','G','G','D7','G'];
  const actual=measureNotes(score);
  const expected=chords.map((symbol,index)=>({measure:index+1,sourcePage:index<9?1:2,clef:'G',time:[3,4],length:3,
    notes:chordNotes[symbol].map(midi=>({beat:0,duration:3,midi}))}));
  return {guitarSoundingOffset:-12,sourceSystems:[3,3,3,3,1],
    ...compare(labels.map(label=>actual.find(bar=>bar.label===String(label))),expected),
    sourceToRecognitionLabels:labels,phantomMeasures:actual.filter(bar=>!labels.includes(Number(bar.label))),
    recognizedUnaligned:actual.length};
}

const input=JSON.parse(await fs.readFile(path.join(directory,'herkenning.json'),'utf8'));
const baselinePath=process.env.GC_D35_REFERENCE_PAIRS;
const pairs=new Map((baselinePath?JSON.parse(await fs.readFile(baselinePath,'utf8')).cases:[]).map(pair=>[pair.id,pair]));
const babyHistorical=process.env.GC_D35_BABY_HISTORICAL;
const results=[];
for(const sample of input.cases){
  const {music,progress,...summary}=sample;
  const result={...summary,phases:[...new Set(progress.map(event=>event.phase))]};
  if(music){
    const pdfBytes=new Uint8Array(await fs.readFile(sample.file));
    const rawBytes=new Uint8Array(await fs.readFile(path.join(directory,music.rawFile)));
    const text=musicText(rawBytes,music.rawFile);
    result.xmlFacts=nativeStructure(text);
    let unverified,imported;
    try{
      const scanned=await parseMusicXml(text,{name:music.name,recognizedPdf:true,sourcePages:music.recognition?.sourcePages??sample.pages});
      unverified=joinRecognizedMeasures(mergeRecognizedLeadSheet(scanned),music.pdfMeasureJoins,music.pdfFirstMeasureLabel);
      imported=await importMusic({name:path.basename(sample.file),bytes:pdfBytes},{pages:sample.pages.join(','),recognize:async()=>({...music,bytes:rawBytes})});
    }catch(error){
      result.importError=error.message;
      results.push(result);
      continue;
    }
    result.raw=basis(unverified);
    result.opened=basis(imported);
    if(names.has(sample.id)||pairs.has(sample.id)){
      const pair=pairs.get(sample.id);
      const projectDirectory=process.env.GC_D35_PROJECTS??'C:/Users/willi/Music/Gumbo Jazzband/guitar companion/Projecten';
      const projectFile=pair?.reference??path.join(projectDirectory,path.parse(sample.file).name+'.guitarist');
      const projectBytes=await fs.readFile(projectFile);
      if(pair){assert.equal(sha256(pdfBytes),pair.sha256);assert.equal(sha256(projectBytes),pair.referenceSha256);}
      const {score,partId}=JSON.parse(projectBytes);
      const reference=measureNotes(score,partId);
      result.controlled={projectFile,projectSha256:sha256(projectBytes),raw:compare(measureNotes(unverified),reference),opened:compare(measureNotes(imported),reference)};
    }
    if(sample.id==='baby-brown'&&babyHistorical){
      const historical=JSON.parse(await fs.readFile(babyHistorical,'utf8'));
      assert.equal(sha256(pdfBytes),historical.sourceSha256);
      result.historicalSourceAlignment=historicalBaby(unverified,historical,text);
    }
    if(['amazing-grace','amazing-grace-tab-gescheiden','amazing-separate-tab'].includes(sample.id)){
      const labels=sample.id==='amazing-grace'?[1,2,3,6,7,8,11,12,13,16,17,18,21]:[1,2,3,4,5,6,7,8,9,10,11,12,13];
      result.printedSourceAlignment=amazingGrace(imported,labels);
    }
  }
  results.push(result);
}
const report={method:'Per positie onset in kwarttellen, duur, MIDI en maatsoort. Een afwijkend octaaf is een aparte categorie en telt niet mee bij exact.',
  version:input.version,packaged:input.packaged,visible:input.visible,results};
await fs.writeFile(destination,JSON.stringify(report,null,2)+'\n');
console.table(results.map(result=>({id:result.id,status:result.status,raw:result.raw?.measures,opened:result.opened?.measures,
  source:result.controlled?.raw.expectedMeasures??result.sourceMeasures,exact:result.controlled?.raw.counts.exact,octaaf:result.controlled?.raw.counts.octaaf,
  different:result.controlled?.raw.counts.verschillend,error:result.importError,ms:result.durationMs})));
