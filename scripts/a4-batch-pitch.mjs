import {unzipSync} from 'fflate';
import {XMLParser} from 'fast-xml-parser';
const array=value=>value==null?[]:Array.isArray(value)?value:[value];
export function musicXmlClefs(bytes){
  let xml;
  if(bytes[0]===80&&bytes[1]===75){
    const files=unzipSync(bytes),container=files['META-INF/container.xml'];
    const match=container&&new TextDecoder().decode(container).match(/full-path=["']([^"']+)["']/);
    if(!match||!files[match[1]])throw Error('MXL heeft geen gedeclareerde partituur.');
    xml=new TextDecoder().decode(files[match[1]]);
  }else xml=new TextDecoder().decode(bytes);
  const parsed=new XMLParser({ignoreAttributes:false,parseTagValue:false}).parse(xml);
  const result=new Map();
  for(const part of array(parsed['score-partwise']?.part)){
    const staves=new Map();let instrumentTranspose=0;
    for(const measure of array(part.measure))for(const attributes of array(measure.attributes)){
      for(const change of array(attributes.transpose)){
        const amount=Number(change.chromatic??0)+12*Number(change['octave-change']??0);
        if(amount!==0)instrumentTranspose=amount;
      }
      for(const clef of array(attributes.clef)){
        const staff=Number(clef['@_number']??1),entry={sign:clef.sign??'G',octaveChange:Number(clef['clef-octave-change']??0)};
        const values=staves.get(staff)??[];
        if(!values.some(value=>JSON.stringify(value)===JSON.stringify(entry)))values.push(entry);
        staves.set(staff,values);
      }
    }
    result.set(String(part['@_id']),{staves,instrumentTranspose});
  }
  return result;
}

/** Normalize a candidate's written treble pitch for guitar, retaining evidence.
 * An Audiveris G8vb clef already encodes the desired guitar-sounding octave. */
export function guitarizeRecognizedScore(score,bytes){
  if(score.recognition?.sourceVerified)return [];
  const meta=musicXmlClefs(bytes),report=[];
  for(const part of score.parts){
    if(part.instrument==='drums')continue;
    const source=meta.get(part.id),changes=[];
    for(const note of part.notes){
      const choices=source?.staves.get(note.staff??1)??[];
      const clef=choices.length===1?choices[0]:null;
      const delta=clef?.sign==='G'&&!source?.instrumentTranspose?-12-12*clef.octaveChange:0;
      note.sourceImportedMidi=note.midi;
      if(clef?.sign==='G')note.sourceWrittenMidi=note.midi-(source?.instrumentTranspose??0)-12*clef.octaveChange;
      note.sourceOctaveAdaptation=delta;
      note.midi+=delta;
      if(note.spelling&&delta%12===0)note.spelling={...note.spelling,octave:note.spelling.octave+delta/12};
      if(!changes.some(row=>row.staff===(note.staff??1)))changes.push({staff:note.staff??1,clef,ambiguous:!clef,instrumentTranspose:source?.instrumentTranspose??null,delta});
    }
    part.sourceOctaveAdaptations=changes;report.push({partId:part.id,changes});
  }
  score.warnings.push('Gitaarbewerking: de concrete MusicXML-sleutel en eventuele 8vb-aanduiding bepalen de octaafomzetting. G8vb-noten zijn al gitaar-klinkend en worden niet nogmaals verlaagd. Andere of wisselende sleutels behouden voorlopig de herkende toonhoogte. Controleer dit concept aan de oorspronkelijke PDF.');
  return report;
}
