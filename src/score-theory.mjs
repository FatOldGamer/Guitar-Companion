import {intervalBetween,mod12,parseHarmonyChord,pitchClassName,romanNumeral,scaleFamily} from './harmony-theory.mjs';
import {sourceSpelling} from './pitch-spelling.mjs';
import {scoreInWrittenPitch} from './written-part.mjs';
import {genrePitchText} from './project-genre.mjs';
import {measureTonalities,openingTonality,rockAccidentalsExplanation,rockExplicitKey,rockKeyScale,rockWrittenPitch} from './score-tonality.mjs';

const EPS=1e-7;
const theoryCache=new WeakMap();
export const THEORY_LEVELS=Object.freeze([['beginner','Beginner'],['advanced','Gevorderd'],['expert','Expert']]);

export function scoreTheory(score){
  if(theoryCache.has(score))return theoryCache.get(score);
  const soundingPart=score.parts[0];
  const written=scoreInWrittenPitch(score);
  const part=written.parts[0],grid=part.measures??written.measures;
  const harmonyByMeasure=grid.map(()=>[]);
  const chordEvents=(part.chords??[]).map((chord,index)=>({...chord,soundingSymbol:soundingPart.chords[index].symbol})).sort((a,b)=>a.beat-b.beat);
  const scales=new Map();
  const keys=measureTonalities(written,part);
  const centers=keys.map(({key,mode},index)=>{
    const root=key||'C',quality=mode,id=root+':'+quality;
    if(!scales.has(id))scales.set(id,scaleFamily(root,quality).notes);
    const previous=keys[index-1];
    return {key:root,keyKnown:Boolean(key),mode:quality,scale:scales.get(id),changed:Boolean(previous&&(key!==previous.key||mode!==previous.mode))};
  });
  let measureIndex=0,previous=null;
  const attacks=[],changes=[];
  for(const chord of chordEvents){
    while(measureIndex<grid.length-1&&chord.beat>=grid[measureIndex].start+grid[measureIndex].length-EPS)measureIndex++;
    const center=centers[measureIndex],definition=parseHarmonyChord(chord.symbol);
    const roman=romanNumeral(chord.symbol,center),sameCenter=previous?.key===center.key&&previous?.mode===center.mode;
    const sameChord=previous?.identity===(definition.status==='known'?JSON.stringify([definition.root,definition.bass,definition.intervals]):chord.symbol);
    if(sameCenter&&sameChord){attacks.push({chord,row:previous,measureIndex});continue;}
    const identity=definition.status==='known'?JSON.stringify([definition.root,definition.bass,definition.intervals]):chord.symbol;
    const row={...center,symbol:chord.symbol,soundingSymbol:chord.soundingSymbol,definition,roman,measureIndex,beat:chord.beat,label:roman.label,identity};
    attacks.push({chord,row,measureIndex});
    changes.push(row);
    if(definition.status==='known')harmonyByMeasure[measureIndex].push(row);
    previous=row;
  }
  for(const [index,row] of changes.entries()){
    const next=changes[index+1],before=changes[index-1],tones=row.definition.degrees;
    const majorThird=tones.some(tone=>tone.degree===3&&tone.alter===0);
    const dominantSeventh=tones.some(tone=>tone.degree===7&&tone.alter===-1);
    const hasSeventh=tones.some(tone=>tone.degree===7);
    const nonDiatonic=tones.some(tone=>!row.scale.some(note=>note.pitchClass===tone.pitchClass));
    if(row.definition.status==='known'&&majorThird&&(dominantSeventh||!hasSeventh&&nonDiatonic)&&next?.definition.status==='known'&&next.key===row.key&&next.mode===row.mode&&next.roman.alter===0&&next.roman.degree>1&&next.roman.degree<7&&mod12(row.definition.root+5)===next.definition.root){
      const target=next.roman.label.replace(/7$/,'');
      row.secondary=next;
      row.label=`V${dominantSeventh?'7':''}/${target}`;
    }
    if(before?.key!==row.key||before?.mode!==row.mode||row.roman.alter!==0||before.roman.alter!==0)continue;
    const authentic=before.roman.degree===5&&before.definition.degrees.some(tone=>tone.degree===3&&tone.alter===0);
    const tonic=row.roman.degree===1&&tones.some(tone=>tone.degree===3&&tone.alter===(row.mode==='minor'?-1:0));
    const plagal=before.roman.degree===4&&before.definition.degrees.some(tone=>tone.degree===3&&tone.alter===(row.mode==='minor'?-1:0));
    if(tonic&&(authentic||plagal))row.cadence=authentic?'V–I':'IV–I';
    else if(authentic&&row.roman.degree===6)row.cadence='V–vi';
  }
  const result={grid,part,soundingPart,openingKey:openingTonality(score,soundingPart),centers,attacks,harmonyByMeasure,changes};
  theoryCache.set(score,result);
  return result;
}

function pitchText(note,center,octaveShift,rockKey){
  const spelling=sourceSpelling({midi:note.midi,spelling:rockWrittenPitch(note.midi,rockKey)??note.spelling},octaveShift);
  if(spelling)return spelling.step+(spelling.alter<0?'b'.repeat(-spelling.alter):'#'.repeat(spelling.alter)) + spelling.octave;
  const ladder=scaleFamily(center.key,center.mode);
  const name=ladder.notes.find(tone=>tone.pitchClass===mod12(note.midi))?.name??pitchClassName(note.midi,{preferFlats:!/^(G|D|A|E|B|F#|C#)$/.test(center.key)});
  const octave=Math.floor((note.midi+octaveShift)/12)-1;
  return name+(name==='Cb'?octave+1:name==='B#'?octave-1:octave);
}

const intervalNames=['','prime','secunde','terts','kwart','kwint','sext','septiem','octaaf','none','decime','undecime','duodecime','tredecime'];
const intervalLabel=interval=>{
  if(interval.number===1&&!interval.semitones)return 'dezelfde toonhoogte';
  const direction=interval.direction>0?' omhoog':interval.direction<0?' omlaag':'';
  return `${interval.quality} ${intervalNames[interval.number]||`interval ${interval.number}`}${direction}`;
};

/** Separate written names/context from sounding events for auditioning a transposing part. */
export function describeTheorySelection(theory,{index=0,beat,noteIds=[],octaveShift=0,percussion=false,genre}={}){
  const measure=theory.grid[index],center=theory.centers[index];
  if(!measure||!center)return null;
  const rockKey=percussion?'':rockExplicitKey(center,genre),pitchOptions={preserveSharps:Boolean(rockKey)};
  const showPitch=(value,octave=false)=>genrePitchText(String(value).replaceAll('#','♯').replaceAll('b','♭'),genre,{...pitchOptions,octave});
  const ids=new Set(noteIds);
  const pairs=percussion?[]:theory.soundingPart.notes.flatMap((note,i)=>ids.has(note.editId)||(note.pitchEditIds||[]).some(id=>ids.has(id))?[{sounding:note,written:theory.part.notes[i]}]:[]).sort((a,b)=>a.sounding.beat-b.sounding.beat||a.sounding.midi-b.sounding.midi);
  const selectedBeat=beat??pairs[0]?.sounding.beat??theory.attacks.find(item=>item.measureIndex===index)?.chord.beat??measure.start;
  const attack=theory.attacks.findLast(item=>item.chord.beat<=selectedBeat+EPS);
  const attackInMeasure=attack?.measureIndex===index?attack:null;
  const row=attackInMeasure?.row??(attack?.row.key===center.key&&attack?.row.mode===center.mode?attack.row:null);
  const scale=percussion||!center.keyKnown?[]:rockKeyScale(rockKey)??center.scale;
  const scaleTones=scale.map(tone=>showPitch(tone.name));
  const noteText=pairs.length?pitchText(pairs[0].written,center,octaveShift,rockKey):'';
  const scaleDegree=pairs.length?scale.find(tone=>tone.pitchClass===mod12(pairs[0].written.midi))?.degree:null;
  const firstInPart=pairs.length?theory.soundingPart.notes.indexOf(pairs[0].sounding):-1;
  const priorIndex=firstInPart>0?theory.soundingPart.notes.findLastIndex((note,i)=>i<firstInPart&&note.beat<pairs[0].sounding.beat-EPS):-1;
  let interval=null;
  const second=pairs[1]?.written;
  if(second)interval=intervalBetween(noteText,pitchText(second,center,octaveShift,rockKey));
  else if(priorIndex>=0)interval=intervalBetween(pitchText(theory.part.notes[priorIndex],center,octaveShift,rockKey),noteText);
  const ongoing=row?.definition?.status==='known'?row:null;
  const notes=pairs.map(item=>item.sounding);
  const title=notes.length===1?showPitch(noteText,true):notes.length>1?`${notes.length} noten`:ongoing?showPitch(attackInMeasure?.chord.symbol??ongoing.symbol):`Maat ${measure.label??index+1}`;
  const tick=Number((1+(selectedBeat-measure.start)*measure.denominator/4).toFixed(3));
  let beginner=percussion?'De maatsoort verdeelt deze maat in tellen. Toonfuncties gelden voor partijen met een bepaalde toonhoogte.':`Deze maat staat in ${showPitch(center.key)} ${center.mode==='minor'?'mineur':'majeur'}.`;
  let advanced='',expert='';
  if(ongoing?.secondary&&center.keyKnown){
    const target=showPitch(ongoing.secondary.symbol);
    const third=ongoing.definition.degrees.find(tone=>tone.degree===3&&tone.alter===0);
    beginner=`${showPitch(ongoing.symbol)} leidt naar ${target}. Beluister hoe de spanning verandert.`;
    advanced=`${ongoing.label} is de tussendominant van ${target} binnen ${showPitch(center.key)} ${center.mode==='minor'?'mineur':'majeur'}.`;
    expert=`De grote terts ${showPitch(third.name)} stijgt een halve toon naar ${showPitch(ongoing.secondary.definition.rootName)}, de grondtoon van ${target}.`;
  }else if(ongoing){
    beginner=`${showPitch(ongoing.symbol)} bevat ${ongoing.definition.degrees.map(tone=>showPitch(tone.name)).join(' · ')}.`;
    advanced=`${ongoing.label} is de traprelatie met ${showPitch(center.key)}.`;
    expert=ongoing.roman.functionCandidate==='tonica'?'Dit akkoord kan rust geven op de tonica.':ongoing.roman.functionCandidate==='contextafhankelijk'?'De omliggende akkoorden bepalen de functie.':`Deze trap ligt in het ${ongoing.roman.functionCandidate}. `;
  }
  if(noteText){
    const fret=pairs[0].sounding.fret,string=pairs[0].sounding.string;
    beginner=`${showPitch(noteText,true)} klinkt op tel ${tick}${Number.isInteger(fret)&&Number.isInteger(string)?` · snaar ${string}, fret ${fret}`:''}.`;
    advanced=`${scaleDegree?`Trap ${scaleDegree} in ${showPitch(center.key)}`:'Buiten deze toonladder'}${interval?` · ${intervalLabel(interval)}`:''}.`;
    const soundingName=pitchText(pairs[0].sounding,{key:theory.soundingPart.key??center.key,mode:center.mode},0);
    expert=`${noteText!==soundingName?`Geschreven ${showPitch(noteText,true)} · klinkend ${showPitch(soundingName,true)}. `:''}${ongoing?`De toon ${ongoing.definition.pitchClasses.includes(mod12(pairs[0].written.midi))?'hoort bij':'ligt buiten'} ${showPitch(ongoing.symbol)}.`:scaleDegree===7&&mod12(pairs[0].written.midi+1)===scale[0]?.pitchClass?'Deze leidtoon ligt een halve toon onder de grondtoon.':'De volgende tonen bepalen de melodische functie.'}`;
  }
  if(ongoing?.cadence&&!notes.length)expert+=` ${ongoing.cadence} is een mogelijke slotbeweging. De frase bepaalt of dit als slot klinkt.`;
  if(!percussion&&!center.keyKnown){
    if(!notes.length&&!ongoing)beginner='De toonsoort is niet ingesteld.';
    advanced='De toonsoort is niet ingesteld.';
    if(!notes.length)expert='';
  }
  return {title,measure:measure.label??index+1,tick,center,scaleTones,scaleDegree,interval,notes,row:ongoing,
    rockAccidentalsHint:rockKey?rockAccidentalsExplanation:'',
    beginner:genrePitchText(beginner,genre,pitchOptions),advanced:genrePitchText(advanced,genre,pitchOptions),expert:genrePitchText(expert,genre,pitchOptions)};
}

export const theoryGlossary=Object.freeze([
  ['Grondtoon','De toon waar een akkoord of ladder om draait.','Een akkoordgrondtoon kan in een omkering boven de bas liggen.','Een tonaal centrum kan verschillen van de grondtoon van het actuele akkoord.'],
  ['Trap','De plaats van een noot of akkoord in de toonladder.','Romeinse cijfers geven de akkoordgrondtoon ten opzichte van de toonsoort.','Kwaliteit, omkering en tonalisering vullen het trapcijfer aan.'],
  ['Tussendominant','Een akkoord dat even naar een ander akkoord toe trekt.','V/V is de dominant van de vijfde trap.','Bij een korte tonalisering blijft de oorspronkelijke tonica het hoofdcentrum.'],
  ['Slotbeweging','Een opeenvolging die kan voelen als een einde.','V–I en IV–I zijn mogelijke slotbewegingen.','Frase, basligging en melodie bepalen de soort cadens.'],
  ['Ligging','Hoe de tonen van een akkoord over hoog en laag zijn verdeeld.','Dezelfde akkoordtonen krijgen in verschillende liggingen een andere klank.','Een klankligging (voicing) kan spreiding en register veranderen zonder nieuw akkoordsymbool.'],
  ['Ensemblebas','De laagste toon die je hoort als alle partijen samen spelen.','Die bas kan door een ander instrument klinken dan het akkoord.','De ensemblebas bepaalt de omkering in het samenspel.'],
]);
