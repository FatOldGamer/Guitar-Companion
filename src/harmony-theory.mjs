/** Musical relationships for the harmony workbench.
 * Spelling, sounding pitch, chord identity and physical position stay separate.
 * Definitions are exact within 12-TET; contextual labels remain candidates.
 * No imports from arrangement: the notation/arrangement adapters depend on this
 * module, never the other way round.
 */
export const mod12=n=>((n%12)+12)%12;
export function sameHarmony(before, after) {
  return ['known', 'ambiguous'].includes(before.status) && before.status === after.status &&
    before.root === after.root && before.bass === after.bass &&
    before.intervals.length === after.intervals.length &&
    before.intervals.every((interval, index) => interval === after.intervals[index]);
}
const LETTERS='CDEFGAB';
const NATURAL=[0,2,4,5,7,9,11];
const CHROMATIC_DEGREES=[1,2,2,3,3,4,4,5,6,6,7,7];
const FLATS=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const SHARPS=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const unique=values=>[...new Set(values)];
const acc=alter=>alter<0?'b'.repeat(-alter):'#'.repeat(alter);
const pitchText=value=>String(value??'').trim().replace(/♭/g,'b').replace(/♯/g,'#').replace(/𝄫/gu,'bb').replace(/𝄪/gu,'##').replace(/♮/g,'');

export function pitchClassName(value,{preferFlats=true}={}){
  if(!Number.isInteger(value))throw new Error('Geef een gehele toonhoogte of toonklasse.');
  return (preferFlats?FLATS:SHARPS)[mod12(value)];
}

export function parseSpelledPitch(value){
  if(value&&typeof value==='object'&&typeof value.letter==='string'){
    return parseSpelledPitch(value.letter+acc(value.pitchAlter??value.alter??0)+(Number.isInteger(value.octave)?value.octave:''));
  }
  const match=pitchText(value).match(/^([A-Ga-g])([#b]*|x)(-?\d+)?$/);
  if(!match)throw new Error('Gebruik een nootnaam zoals C, F#, Bbb of C4.');
  const letter=match[1].toUpperCase(),alter=match[2]==='x'?2:[...match[2]].reduce((sum,a)=>sum+(a==='#'?1:-1),0);
  if(Math.abs(alter)>8)throw new Error('Deze toonspelling bevat te veel voortekens.');
  const octave=match[3]===undefined?undefined:Number(match[3]),natural=NATURAL[LETTERS.indexOf(letter)];
  const name=letter+acc(alter),result={letter,alter,name,pitchClass:mod12(natural+alter)};
  if(octave!==undefined){result.octave=octave;result.midi=12*(octave+1)+natural+alter;result.text=name+octave;}
  else result.text=name;
  return result;
}

export function transposeSpelledPitch(value,{diatonic=0,semitones=0}={}){
  const p=parseSpelledPitch(value);
  if(!Number.isInteger(diatonic)||!Number.isInteger(semitones))throw new Error('Geef een geheel interval in letters en halve tonen.');
  const octave=p.octave??4,d=7*octave+LETTERS.indexOf(p.letter)+diatonic;
  const targetOctave=Math.floor(d/7),rank=((d%7)+7)%7;
  const sounding=(p.midi??12*(octave+1)+NATURAL[LETTERS.indexOf(p.letter)]+p.alter)+semitones;
  const alter=sounding-(12*(targetOctave+1)+NATURAL[rank]);
  const result=parseSpelledPitch(LETTERS[rank]+acc(alter)+(p.octave===undefined?'':targetOctave));
  return result;
}

export function intervalBetween(from,to){
  const a=parseSpelledPitch(from),b=parseSpelledPitch(to);
  if(a.octave===undefined||b.octave===undefined)throw new Error('Een gericht interval vraagt twee tonen met octaaf.');
  const diatonic=7*(b.octave-a.octave)+LETTERS.indexOf(b.letter)-LETTERS.indexOf(a.letter),semitones=b.midi-a.midi;
  const direction=diatonic===0?Math.sign(semitones):Math.sign(diatonic),d=Math.abs(diatonic),h=direction<0?-semitones:semitones;
  const reference=12*Math.floor(d/7)+NATURAL[d%7],delta=h-reference,perfect=[0,3,4].includes(d%7);
  const quality=perfect?(delta===0?'rein':delta>0?'overmatig':'verminderd'):(delta===0?'groot':delta===-1?'klein':delta>0?'overmatig':'verminderd');
  const multiplicity=quality==='overmatig'?delta:quality==='verminderd'?-(perfect?delta:delta+1):1;
  return {diatonic,semitones,number:d+1,quality,multiplicity,direction,contraryDirections:diatonic!==0&&semitones!==0&&Math.sign(diatonic)!==Math.sign(semitones)};
}

const degreeValue=value=>{
  if(value&&typeof value==='object'){
    const degree=Number(value.degree),alter=Number(value.alter??0);
    if(Number.isInteger(degree)&&degree>=1&&degree<=99&&Number.isInteger(alter)&&Math.abs(alter)<=8)return {degree,alter};
  }
  const match=pitchText(value).match(/^([#b]*)([1-9]\d?)$/);
  if(!match)throw new Error('Gebruik een akkoordgraad zoals 3, b7 of #11.');
  return {degree:Number(match[2]),alter:[...match[1]].reduce((s,c)=>s+(c==='#'?1:-1),0)};
};
export function spellDegree(root,value){
  const {degree,alter}=degreeValue(value),diatonic=degree-1,semitones=12*Math.floor(diatonic/7)+NATURAL[diatonic%7]+alter;
  const p=transposeSpelledPitch(root,{diatonic,semitones});
  return {...p,pitchAlter:p.alter,degreeAlter:alter,degree,alter,label:acc(alter)+degree,semitones};
}

const qualityRows=[
  ['', 'Majeur',['1','3','5']],['m','Mineur',['1','b3','5']],['5','Powerchord',['1','5']],
  ['sus2','Sus 2',['1','2','5']],['sus4','Sus 4',['1','4','5']],['dim','Verminderd',['1','b3','b5']],['aug','Overmatig',['1','3','#5']],
  ['6','Majeur 6',['1','3','5','6']],['m6','Mineur 6',['1','b3','5','6']],['6/9','Sext-none',['1','3','5','6','9']],
  ['7','Dominant 7',['1','3','5','b7']],['maj7','Majeur 7',['1','3','5','7']],['m7','Mineur 7',['1','b3','5','b7']],
  ['m(maj7)','Mineur-majeur 7',['1','b3','5','7']],['m7b5','Halfverminderd',['1','b3','b5','b7']],['dim7','Verminderd 7',['1','b3','b5','bb7']],
  ['add9','Add 9',['1','3','5','9']],['madd9','Mineur add 9',['1','b3','5','9']],
  ['9','Dominant 9',['1','3','5','b7','9']],['maj9','Majeur 9',['1','3','5','7','9']],['m9','Mineur 9',['1','b3','5','b7','9']],
  ['11','Dominant 11',['1','3','5','b7','9','11']],['m11','Mineur 11',['1','b3','5','b7','9','11']],
  ['13','Dominant 13',['1','3','5','b7','9','11','13']],['maj13','Majeur 13',['1','3','5','7','9','11','13']],['m13','Mineur 13',['1','b3','5','b7','9','11','13']],
  ['7sus4','Dominant sus 4',['1','4','5','b7']],['7b5','Dominant b5',['1','3','b5','b7']],['7#5','Dominant #5',['1','3','#5','b7']],
  ['7b9','Dominant b9',['1','3','5','b7','b9']],['7#9','Dominant #9',['1','3','5','b7','#9']],['7#11','Dominant #11',['1','3','5','b7','#11']],
  ['7alt','Altered dominant',['1','3','b7']],
];
export const HARMONY_QUALITIES=Object.freeze(qualityRows.map(([id,label,formula])=>Object.freeze({id,suffix:id,label,name:label,formula:Object.freeze(formula)})));
const unknownChord=(symbol,reason)=>({status:'unknown',symbol,original:symbol,root:null,rootName:null,bass:null,bassName:null,degrees:[],intervals:[],pitchClasses:[],requiredPitchClasses:[],optionalPitchClasses:[],explanation:reason??'Deze schrijfwijze blijft bewaard. De akkoordbouw is nog niet bepaald.'});

function chordResult({symbol,root,bass=null,formula,quality='',ambiguous=false,possibleDegrees=[]}){
  const r=parseSpelledPitch(root),b=bass?parseSpelledPitch(bass):null;
  const degrees=formula.map(v=>spellDegree(r.name,v)).sort((a,b)=>a.degree-b.degree||a.alter-b.alter);
  const highest=Math.max(...degrees.map(d=>d.degree));
  const required=degrees.filter(d=>d.degree!==5||d.alter!==0||degrees.length===2).filter(d=>![9,11].includes(d.degree)||d.degree===highest||d.alter!==0);
  const pitchClasses=unique(degrees.map(d=>d.pitchClass)),requiredPitchClasses=unique(required.map(d=>d.pitchClass));
  return {status:ambiguous?'ambiguous':'known',symbol,original:symbol,quality,root:r.pitchClass,rootName:r.name,bass:b?.pitchClass??null,bassName:b?.name??null,
    degrees,formula:degrees.map(d=>d.label),intervals:degrees.map(d=>d.semitones),pitchClasses,
    requiredPitchClasses,optionalPitchClasses:pitchClasses.filter(pc=>!requiredPitchClasses.includes(pc)),
    possibleDegrees:possibleDegrees.map(d=>spellDegree(r.name,d)),
    explanation:ambiguous?'Alt bepaalt de terts en kleine septiem; kies de gewijzigde kwinten en nonen afzonderlijk.':degrees.map(d=>`${d.label} = ${d.name}`).join(' · ')};
}

/** A declared chord-symbol grammar. Unparsed text is never silently discarded. */
export function parseHarmonyChord(value){
  const original=String(value??'').trim();
  if(/^(?:N\.?\s*C\.?|geen akkoord|R|X)$/i.test(original))return {...unknownChord(original,''),status:'none',explanation:'Geen aangeduide harmonie. Dit is geen stilzwijgend C-akkoord.'};
  let text=pitchText(original).replace(/Δ/g,'maj').replace(/[−–]/g,'m').replace(/°|º/g,'dim').replace(/ø/g,'halfDim').replace(/\s/g,'');
  const match=text.match(/^([A-Ga-g](?:#+|b+|x)?)(.*)$/);
  if(!match)return unknownChord(original);
  let root,bass=null;
  try{root=parseSpelledPitch(match[1]).name;}catch{return unknownChord(original);}
  let suffix=match[2],bassMatch=suffix.match(/\/([A-Ga-g](?:#+|b+|x)?)$/);
  if(bassMatch){try{bass=parseSpelledPitch(bassMatch[1]).name;}catch{return unknownChord(original);}suffix=suffix.slice(0,bassMatch.index);}
  if(/^\[[#b\d,;]+\]$/.test(suffix)){
    try{return chordResult({symbol:original,root,bass,formula:unique(suffix.slice(1,-1).split(/[,;]/).map(d=>{const v=degreeValue(d);return acc(v.alter)+v.degree;})),quality:'custom'});}
    catch{return unknownChord(original);}
  }
  suffix=suffix.replace(/[(),]/g,'');
  let kind='major',majorSeventh=false;
  const prefix=suffix.match(/^(halfDim|minor|min|maj|dim|aug|M|m|o|\+|-)/);
  if(prefix){
    suffix=suffix.slice(prefix[0].length);
    kind=['minor','min','m','-'].includes(prefix[0])?'minor':['dim','o'].includes(prefix[0])?'dim':['aug','+'].includes(prefix[0])?'aug':prefix[0]==='halfDim'?'halfDim':'major';
    majorSeventh=['maj','M'].includes(prefix[0]);
  }
  if(['minor','aug','dim'].includes(kind)&&/^(maj|Maj|M)/.test(suffix)){suffix=suffix.replace(/^(maj|Maj|M)/,'');majorSeventh=true;}
  let formula=kind==='minor'?['1','b3','5']:kind==='dim'||kind==='halfDim'?['1','b3','b5']:kind==='aug'?['1','3','#5']:['1','3','5'];
  const extension=suffix.match(/^(6\/9|13|11|9|7|6|5)/);
  let ext=extension?.[0]??'';
  if(extension)suffix=suffix.slice(ext.length);
  if(kind==='halfDim'&&!ext)ext='7';
  if(ext==='5'&&(kind!=='major'||majorSeventh))return unknownChord(original);
  if(ext==='5')formula=['1','5'];
  else if(ext==='6'||ext==='6/9')formula.push('6',...(ext==='6/9'?['9']:[]));
  else if(['7','9','11','13'].includes(ext)){
    formula.push(majorSeventh?'7':kind==='dim'?'bb7':'b7');
    if(Number(ext)>=9)formula.push('9');
    if(Number(ext)>=11)formula.push('11');
    if(Number(ext)>=13)formula.push('13');
  }else if(majorSeventh)return unknownChord(original,'Een majeur-septiemteken vraagt hier een uitbreiding zoals maj7 of maj9.');
  const altered=new Set();let ambiguous=false;
  while(suffix){
    let token;
    if((token=suffix.match(/^sus([24])/))){formula=formula.filter(d=>degreeValue(d).degree!==3);formula.push(token[1]);}
    else if((token=suffix.match(/^add([#b]*[1-9]\d?)/))){formula.push(token[1]);}
    else if((token=suffix.match(/^(?:omit|no)([1-9]\d?)/))){formula=formula.filter(d=>degreeValue(d).degree!==Number(token[1]));}
    else if((token=suffix.match(/^([#b]+)([1-9]\d?)/))){
      const degree=Number(token[2]);
      if(!altered.has(degree)){formula=formula.filter(d=>degreeValue(d).degree!==degree);altered.add(degree);}
      formula.push(token[1]+degree);
    }
    else if((token=suffix.match(/^alt/))){
      ambiguous=true;formula=formula.filter(d=>![5,9,11,13].includes(degreeValue(d).degree));
      if(!formula.some(d=>degreeValue(d).degree===7))formula.push('b7');
    }
    else return unknownChord(original);
    suffix=suffix.slice(token[0].length);
  }
  if(!formula.length)return unknownChord(original,'Deze formule bevat geen tonen.');
  try{return chordResult({symbol:original,root,bass,formula:unique(formula),quality:match[2].replace(/\/[A-Ga-g][#b]*$/,''),ambiguous,possibleDegrees:ambiguous?['b5','#5','b9','#9']:[]});}
  catch{return unknownChord(original);}
}

/** Construct from degrees as well as familiar names; no fixed name dictionary
 * is required to preserve a valid, freely specified chord. */
export function constructHarmonyChord({root='C',quality='',bass='',degrees,add=[],omit=[],alterations=[]}={}){
  const r=parseSpelledPitch(root),b=bass?parseSpelledPitch(bass):null;
  if(degrees){
    if(!Array.isArray(degrees)||!degrees.length)throw new Error('Kies minstens één akkoordgraad.');
    const formula=unique(degrees.map(d=>{const v=degreeValue(d);return acc(v.alter)+v.degree;}));
    return chordResult({symbol:r.name+'['+formula.join(',')+']'+(b?'/'+b.name:''),root:r.name,bass:b?.name,formula,quality:'custom'});
  }
  const edits=[...add.map(v=>'add'+(typeof v==='object'?acc(v.alter??0)+v.degree:v)),...omit.map(v=>'omit'+(typeof v==='object'?v.degree:v)),...alterations.map(v=>typeof v==='object'?acc(v.alter??0)+v.degree:v)].join('');
  const parsed=parseHarmonyChord(r.name+quality+edits+(b?'/'+b.name:''));
  if(parsed.status==='unknown')throw new Error('Deze combinatie valt buiten de ondersteunde akkoordschrijfwijze. De oorspronkelijke tekst kan wel bewaard blijven.');
  return parsed;
}

const familyRows=[
  ['major','Majeur',[2,2,1,2,2,2,1],[1,2,3,4,5,6,7],['Ionisch','Dorisch','Frygisch','Lydisch','Mixolydisch','Aeolisch','Lokrisch']],
  ['harmonic-minor','Harmonisch mineur',[2,1,2,2,1,3,1],[1,2,3,4,5,6,7],['Harmonisch mineur','Lokrisch 6','Ionisch #5','Dorisch #4','Frygisch dominant','Lydisch #2','Superlokrisch bb7']],
  ['melodic-minor','Melodisch mineur',[2,1,2,2,2,2,1],[1,2,3,4,5,6,7],['Melodisch mineur','Dorisch b2','Lydisch #5','Lydisch dominant','Mixolydisch b6','Lokrisch 2','Altered']],
  ['harmonic-major','Harmonisch majeur',[2,2,1,2,1,3,1],[1,2,3,4,5,6,7],[]],
  ['pentatonic','Majeurpentatoniek',[2,2,3,2,3],[1,2,3,5,6],['Majeurpentatoniek','','','','Mineurpentatoniek']],
  ['blues','Blues, vaste zesnotenbenadering',[3,2,1,1,3,2],[1,3,4,5,5,7],[]],
  ['whole-tone','Heletoons',[2,2,2,2,2,2],[1,2,3,4,5,7],[]],
  ['octatonic','Octatonisch half-heel',[1,2,1,2,1,2,1,2],[1,2,3,3,4,5,6,7],['Half-heel','Heel-half']],
  ['chromatic','Chromatisch',[1,1,1,1,1,1,1,1,1,1,1,1],[1,1,2,2,3,4,4,5,5,6,6,7],[]],
];
export const SCALE_FAMILIES=Object.freeze(familyRows.map(([id,name,steps,degreeNumbers,modeNames])=>Object.freeze({id,name,label:name,steps:Object.freeze(steps),degreeNumbers:Object.freeze(degreeNumbers),modeNames:Object.freeze(modeNames)})));
const familyAlias={minor:['major',5],ionian:['major',0],dorian:['major',1],phrygian:['major',2],lydian:['major',3],mixolydian:['major',4],aeolian:['major',5],locrian:['major',6],'minor-pentatonic':['pentatonic',4],melodicMinor:['melodic-minor',0],harmonicMinor:['harmonic-minor',0],wholeTone:['whole-tone',0]};

export function scaleFamily(root='C',family='major',rotation=0,{direction='ascending',convention='jazz'}={}){
  const r=parseSpelledPitch(root);let profile;
  if(typeof family==='string'){
    if(familyAlias[family]){rotation+=familyAlias[family][1];family=familyAlias[family][0];}
    profile=SCALE_FAMILIES.find(f=>f.id===family);
  }else if(family&&Array.isArray(family.steps))profile={id:'custom',name:'Eigen toonmateriaal',modeNames:[],...family};
  if(!profile)throw new Error('Kies een toonladderfamilie.');
  const steps=profile.steps;
  if(!steps.length||steps.some(s=>!Number.isInteger(s)||s<1)||steps.reduce((a,b)=>a+b,0)!==12)throw new Error('Een stapcyclus moet positieve gehele stappen bevatten die samen 12 zijn.');
  if(!Number.isInteger(rotation))throw new Error('Kies een gehele rotatie.');
  if(!['ascending','descending','up','down'].includes(direction))throw new Error('Kies stijgend of dalend.');
  const descending=['descending','down'].includes(direction),rot=((rotation%steps.length)+steps.length)%steps.length;
  if(descending&&convention==='classical'&&profile.id==='melodic-minor'&&rot===0){
    const natural=scaleFamily(root,'minor',0,{direction:'descending',convention:'jazz'});
    return {...natural,id:profile.id,family:profile.id,rotation:rot,name:r.name+' klassiek melodisch mineur, dalend',convention:'classical',explanation:'De klassieke dalende leerboekvorm gebruikt hier natuurlijk mineur.'};
  }
  const cycle=steps.map((_,i)=>steps[(i+rot)%steps.length]),intervals=[0];
  for(let i=0;i<cycle.length-1;i++)intervals.push(intervals.at(-1)+cycle[i]);
  const nums=profile.degreeNumbers?.length===steps.length?profile.degreeNumbers:steps.length===7?[1,2,3,4,5,6,7]:null;
  const sourceIndices=intervals.map((_,i)=>(i+rot)%steps.length);
  const degrees=sourceIndices.map((source,i)=>nums?nums[source]+(i+rot>=steps.length?7:0)-nums[rot]+1:Math.min(7,Math.floor(intervals[i]*7/12)+1));
  const generated=intervals.map((semitones,i)=>{
    const degree=degrees[i],base=12*Math.floor((degree-1)/7)+NATURAL[(degree-1)%7],alter=semitones-base;
    const p=spellDegree(r.name,{degree,alter});
    const rootMidi=r.midi??parseSpelledPitch(r.name+'4').midi,midi=rootMidi+semitones;
    const octave=(midi-NATURAL[LETTERS.indexOf(p.letter)]-p.pitchAlter)/12-1;
    return {...p,midi,octave,semitones};
  });
  let notes=generated;
  if(descending)notes=[generated[0],...generated.slice(1).reverse().map(n=>({...n,midi:n.midi-12,octave:n.octave-1,semitones:n.semitones-12}))];
  const mode=profile.modeNames[rot]||(rot?profile.name+' · rotatie '+(rot+1):profile.name);
  return {id:profile.id,family:profile.id,name:r.name+' '+mode,label:mode,root:r.pitchClass,rootName:r.name,rotation:rot,rotationCount:steps.length,direction:descending?'descending':'ascending',convention,
    steps:cycle,intervals:notes.map(n=>n.semitones),formula:notes.map(n=>n.label),pitchClasses:notes.map(n=>n.pitchClass),notes,
    explanation:profile.id==='blues'?'Een vaste 12-TET-benadering; intonatie en frase zijn hiermee niet volledig vastgelegd.':'De tonen volgen uit de stapcyclus. Het hoorbare centrum vraagt context.'};
}

export function scaleRotations(root='C',family='major',options={}){
  const first=scaleFamily(root,family,0,options);
  return Array.from({length:first.rotationCount},(_,rotation)=>scaleFamily(root,family,rotation,options));
}

export function diatonicChords(root='C',family='major',rotation=0,{seventh=false}={}){
  const scale=scaleFamily(root,family,rotation);
  if(scale.notes.length!==7)throw new Error('Deze tertsenstapeling is voor zeven tonen per octaaf.');
  const romans=['I','II','III','IV','V','VI','VII'];
  return scale.notes.map((tone,i)=>{
    const selected=Array.from({length:seventh?4:3},(_,j)=>{
      const index=i+j*2,n=scale.notes[index%7];return {...n,midi:n.midi+12*Math.floor(index/7)};
    });
    const intervals=selected.map(n=>n.midi-selected[0].midi),formula=intervals.map((h,j)=>acc(h-NATURAL[j*2])+[1,3,5,7][j]);
    const exact=HARMONY_QUALITIES.find(q=>q.formula.join(',')===formula.join(','));
    let suffix=exact?.suffix;
    if(suffix===undefined&&intervals[1]===4&&intervals[2]===8&&intervals[3]===11)suffix='augmaj7';
    if(suffix===undefined&&intervals[1]===4&&intervals[2]===8&&intervals[3]===10)suffix='aug7';
    const symbol=suffix===undefined?tone.name+'['+formula.join(',')+']':tone.name+suffix;
    const chord=chordResult({symbol,root:tone.name,formula,quality:suffix??'custom'});
    const minor=intervals[1]===3,dim=intervals[2]===6,aug=intervals[2]===8;
    const roman=(minor?romans[i].toLowerCase():romans[i])+(dim?(seventh&&intervals[3]===10?'ø':'°'):aug?'+':'')+(seventh?'7':'');
    return {...chord,degree:i+1,roman,notes:chord.degrees,voicing:selected};
  });
}

const instrumentValue=(value,index,string,fallback)=>{
  if(Array.isArray(value))return value[index]??fallback;
  if(value&&typeof value==='object')return value[string]??fallback;
  return value??fallback;
};
export function fretboardPositions(target,{tuning=[40,45,50,55,59,64],capo=0,maxFret=24}={}){
  if(!Array.isArray(tuning)||!tuning.length||tuning.length>24)throw new Error('Geef een stemming met één waarde per snaar.');
  if(Array.isArray(target)){
    const rows=target.flatMap(t=>fretboardPositions(t,{tuning,capo,maxFret}));
    return [...new Map(rows.map(n=>[`${n.string}:${n.fret}`,n])).values()].sort((a,b)=>b.string-a.string||a.fret-b.fret);
  }
  let exact=null,pc=null,targetName=null;
  if(target!==undefined&&target!==null){
    if(typeof target==='number'){if(!Number.isInteger(target))throw new Error('Een gewone fret vraagt een gehele toonhoogte.');exact=target;}
    else if(typeof target==='string'){const p=parseSpelledPitch(target);exact=p.midi??null;pc=p.pitchClass;targetName=p.name;}
    else if(Number.isInteger(target.midi))exact=target.midi;
    else if(Number.isInteger(target.pitchClass))pc=mod12(target.pitchClass);
    else throw new Error('Geef een toonhoogte of toonklasse.');
    if(targetName===null&&target?.name)try{const named=parseSpelledPitch(target.name);if(named.pitchClass===(exact===null?pc:mod12(exact)))targetName=named.name;}catch{}
  }
  const rows=[];
  for(let i=0;i<tuning.length;i++){
    const config=tuning[i],string=typeof config==='object'?(config.string??tuning.length-i):tuning.length-i;
    const open=typeof config==='object'?(config.midi??config.open):config;
    const c=typeof config==='object'?(config.capo??instrumentValue(capo,i,string,0)):instrumentValue(capo,i,string,0);
    const end=typeof config==='object'?(config.maxFret??instrumentValue(maxFret,i,string,24)):instrumentValue(maxFret,i,string,24);
    if(!Number.isInteger(open)||!Number.isInteger(c)||!Number.isInteger(end)||c<0||end<c||end>96)throw new Error('Controleer stemming, capo en hoogste fysieke fret.');
    const starts=exact===null?Array.from({length:end-c+1},(_,f)=>f):[exact-open-c];
    for(const fret of starts){
      if(fret<0||fret>end-c)continue;
      const midi=open+c+fret;if(pc!==null&&mod12(midi)!==pc)continue;
      const name=targetName??pitchClassName(midi),spelled=parseSpelledPitch(name),octave=(midi-NATURAL[LETTERS.indexOf(spelled.letter)]-spelled.alter)/12-1;
      rows.push({string,str:string,fret,physicalFret:c+fret,capo:c,midi,pitchClass:mod12(midi),name,octave});
    }
  }
  return rows;
}

function normalizedNotes(values){
  if(!Array.isArray(values))return [];
  return values.flatMap((value,index)=>{
    if(typeof value==='number')return Number.isFinite(value)?[{midi:value,name:pitchClassName(Math.round(value)),pitchClass:mod12(Math.round(value)),index}]:[];
    if(typeof value==='string'){
      try{const p=parseSpelledPitch(value);return [{...p,index}];}catch{return [];}
    }
    if(!value||value.rest||value.isRest||value.muted||value.midi===null)return [];
    if(Number.isFinite(value.midi)){
      let p;try{p=value.pitchName?parseSpelledPitch(value.pitchName):value.name?parseSpelledPitch(value.name):null;}catch{}
      const pc=mod12(Math.round(value.midi)),spellingConflict=Boolean(p&&p.pitchClass!==pc);
      return [{...value,midi:value.midi,name:p&&!spellingConflict?p.name:pitchClassName(Math.round(value.midi)),pitchClass:pc,index,...(spellingConflict?{sourceName:p.name,spellingConflict:true}:{})}];
    }
    if(Number.isInteger(value.pitchClass))return [{...value,name:value.name??pitchClassName(value.pitchClass),pitchClass:mod12(value.pitchClass),index}];
    return [];
  });
}

/** Name candidates describe evidence, never an inferred authorial intention. */
export function analyseHarmonyNotes(values,{symbol='',key='',keyMode='major',externalBass=[],limit=12}={}){
  const notes=normalizedNotes(values),outside=normalizedNotes(typeof externalBass==='number'?[externalBass]:Array.isArray(externalBass)?externalBass:externalBass?[externalBass]:[]);
  const pitchClasses=unique(notes.map(n=>n.pitchClass)).sort((a,b)=>a-b),combined=[...notes,...outside];
  const numbered=notes.filter(n=>Number.isFinite(n.midi)),allNumbered=combined.filter(n=>Number.isFinite(n.midi));
  const guitarBass=numbered.length?[...numbered].sort((a,b)=>a.midi-b.midi)[0]:null,ensembleBass=allNumbered.length?[...allNumbered].sort((a,b)=>a.midi-b.midi)[0]:null,topNote=numbered.length?[...numbered].sort((a,b)=>b.midi-a.midi)[0]:null;
  const observed=new Set(combined.map(n=>n.pitchClass)),candidates=[],seen=new Set();
  const expected=symbol?parseHarmonyChord(symbol):null;
  const addCandidate=chord=>{
    if(!chord||chord.status!=='known'||seen.has(chord.symbol))return;
    const extra=[...observed].filter(pc=>!chord.pitchClasses.includes(pc)&&pc!==chord.bass),missing=chord.degrees.filter(d=>!observed.has(d.pitchClass));
    // A missing fifth cannot distinguish a major/minor seventh from an altered
    // fifth variant; a missing third does not prove a major or minor quality.
    if(extra.length||missing.some(d=>d.degree!==5)||chord.degrees.length===2&&missing.length)return;
    seen.add(chord.symbol);
    const bass=ensembleBass?.pitchClass,ownBass=guitarBass?.pitchClass;
    const degree=chord.degrees.find(d=>d.pitchClass===bass),ownDegree=chord.degrees.find(d=>d.pitchClass===ownBass);
    const bassName=ensembleBass?.name??null;
    const candidate={symbol:chord.symbol,rootName:chord.rootName,root:chord.root,formula:chord.formula,notes:chord.degrees,bassName,bassDegree:degree?.label??null,guitarBassDegree:ownDegree?.label??null,
      displaySymbol:chord.root===bass||bass===undefined?chord.symbol:chord.symbol+'/'+bassName,match:missing.length?'compatible':'exact',missingTones:missing.map(d=>d.name),extraTones:[],
      explanation:missing.length?`Deze lezing past bij de waargenomen tonen; ${missing.map(d=>d.name).join(', ')} is niet waargenomen.`:'Alle akkoordtonen zijn in deze toonklasse-inhoud aanwezig.',rank:missing.length*2+(chord.root===bass?0:1)};
    if(key)try{candidate.roman=romanNumeral(chord.symbol,{key,mode:keyMode}).label;}catch{}
    candidates.push(candidate);
  };
  if(expected?.status==='known')addCandidate(expected);
  for(const root of observed)for(const q of HARMONY_QUALITIES.filter(q=>q.id!=='7alt'))addCandidate(parseHarmonyChord((combined.find(n=>n.pitchClass===root)?.name??pitchClassName(root))+q.suffix));
  candidates.sort((a,b)=>(a.symbol===symbol?-10:0)-(b.symbol===symbol?-10:0)||a.rank-b.rank||a.symbol.localeCompare(b.symbol));
  const caveats=[];
  if(candidates.length>1)caveats.push('Dezelfde tonen ondersteunen meer dan één akkoordnaam. Bas, tijd en vervolg bepalen de muzikale lezing.');
  if(!numbered.length&&notes.length)caveats.push('Zonder octaven is geen laagste of hoogste klinkende toon bepaald.');
  if(expected?.status==='unknown')caveats.push('Het oorspronkelijke akkoordlabel blijft bewaard; de schrijfwijze is niet geïnterpreteerd.');
  if(expected?.status==='ambiguous')caveats.push('Het alt-label bepaalt geen unieke verzameling klinkende tonen.');
  if(outside.length&&guitarBass?.midi!==ensembleBass?.midi)caveats.push('Gitaarbas en laagste ensembletoon verschillen.');
  if(notes.some(n=>n.spellingConflict))caveats.push('Een opgegeven toonspelling wijkt af van de klinkende hoogte; de oorspronkelijke naam blijft als brongegeven beschikbaar.');
  return {status:!notes.length?'silence':candidates.length>1?'ambiguous':candidates.length?'identified':'unlabelled',notes,pitchClasses,guitarBass,ensembleBass,topNote,candidates:candidates.slice(0,Math.max(1,Math.min(48,limit))),candidateCount:candidates.length,originalSymbol:symbol,caveats,
    explanation:!notes.length?'Geen bepaalde tonen in de selectie.':candidates.length?'De namen zijn mogelijke lezingen van deze tonen.':'De voicing blijft bruikbaar zonder eenduidige akkoordnaam.'};
}

function degreeByPitchClass(interval, scale, reference) {
  // An exact scale tone takes precedence. Ties use conventional chromatic
  // degrees (such as bII and #IV), independent of the written chord root.
  const preferred = CHROMATIC_DEGREES[interval];
  let nearest = { degree: preferred, alter: Infinity };
  for (const [index, natural] of NATURAL.entries()) {
    const degree = index + 1;
    const expected = reference === 'major' ? natural : scale.notes.find((note) => note.degree === degree)?.semitones ?? natural;
    const alter = mod12(interval - expected + 6) - 6;
    const [distance, closest] = [Math.abs(alter), Math.abs(nearest.alter)];
    if (distance < closest || (distance === closest && degree === preferred)) nearest = { degree, alter };
  }
  return nearest;
}

export function romanNumeral(symbol,{key='C',mode='major',reference='scale'}={}){
  const chord=parseHarmonyChord(symbol);if(chord.status!=='known')return {label:'?',explanation:'Akkoordbouw onbekend.'};
  const scale=scaleFamily(key,mode);
  const {degree,alter}=degreeByPitchClass(mod12(chord.root-scale.root),scale,reference);
  const minor=chord.degrees.some(d=>d.degree===3&&d.alter===-1),dim=chord.degrees.some(d=>d.degree===5&&d.alter===-1),aug=chord.degrees.some(d=>d.degree===5&&d.alter===1);
  const roman=['I','II','III','IV','V','VI','VII'][degree-1],seventh=chord.degrees.find(d=>d.degree===7);
  const label=acc(alter)+(minor?roman.toLowerCase():roman)+(dim?(seventh&&seventh.alter===-1?'ø':'°'):aug?'+':'')+(seventh?'7':'');
  return {label,degree,alter,reference,key:scale.rootName,mode,functionCandidate:degree===1?'tonica':degree===5||degree===7?'dominantgebied':degree===2||degree===4?'predominantgebied':'contextafhankelijk',explanation:'Traprelatie met '+key+'; de harmonische functie vraagt frase, bas en vervolg.'};
}

export function harmonyAlternatives(symbol,{key='C',keyMode='major',nextSymbol='',melody=[],limit=16}={}){
  const source=parseHarmonyChord(symbol);if(source.status!=='known')return [];
  const selectedMelody=normalizedNotes(melody),melodyClasses=unique(selectedMelody.map(n=>n.pitchClass));
  const rows=[],seen=new Set([symbol]);
  const add=(candidate,type,label,explanation,extra={})=>{
    const chord=parseHarmonyChord(candidate);if(chord.status!=='known'||seen.has(candidate))return;
    const outside=melodyClasses.filter(pc=>!chord.pitchClasses.includes(pc));
    // Fixed melody is a strict filter for these simple chord-tone alternatives.
    // Deliberately coloured non-chord tensions need an explicit different task.
    if(outside.length)return;
    seen.add(candidate);
    const common=source.degrees.filter(d=>chord.pitchClasses.includes(d.pitchClass)).map(d=>d.name);
    rows.push({id:type+':'+candidate,symbol:candidate,type,label,explanation,notes:chord.degrees,pitchClasses:chord.pitchClasses,commonTones:common,
      changes:{added:chord.degrees.filter(d=>!source.pitchClasses.includes(d.pitchClass)).map(d=>d.name),removed:source.degrees.filter(d=>!chord.pitchClasses.includes(d.pitchClass)).map(d=>d.name)},
      melodyChecked:melodyClasses.length>0,melodyPreserved:melodyClasses.length?true:null,caveat:melodyClasses.length?'De vastgezette melodietonen zijn akkoordtonen. Ritme en register blijven meewegen.':'Er is geen vaste melodie meegegeven.',...extra});
  };
  const next=parseHarmonyChord(nextSymbol);
  if(source.degrees.some(d=>d.degree===3&&d.alter===0)&&source.degrees.some(d=>d.degree===7&&d.alter===-1)){
    add(pitchClassName(source.root+6)+'7','tritone','Tritonussubstitutie','Terts en kleine septiem delen enharmonische toonklassen; de bas kiest een andere route.');
  }
  if(next.status==='known'){
    const dominant=pitchClassName(next.root+7)+'7';
    add(dominant,'secondary-dominant','Dominant naar '+next.rootName,'De terts van dit dominantakkoord leidt naar de grondtoon van het volgende akkoord.');
  }
  try{
    for(const chord of diatonicChords(key,keyMode,0,{seventh:source.degrees.some(d=>d.degree===7)}))add(chord.symbol,'diatonic','Ladderakkoord · '+chord.roman,'Een alternatief uit het gekozen toonmateriaal. De melodie en plaats in de frase bepalen de werking.');
    const parallel=scaleFamily(key,keyMode).rotation===5?'major':'minor';
    for(const chord of diatonicChords(key,parallel,0,{seventh:source.degrees.some(d=>d.degree===7)}))add(chord.symbol,'borrowed','Ontlening','Dit akkoord komt uit de parallelle '+(parallel==='minor'?'mineur':'majeur')+'context. De toonsoort verandert daardoor niet automatisch.');
  }catch{}
  return rows.slice(0,Math.max(1,Math.min(48,limit)));
}

/** An explicit melodic voice can cross. Unlabelled voicings get a disclosed
 * order-preserving candidate pairing, never a claim of recovered voice IDs. */
export function compareVoiceLeading(before,after){
  const a=normalizedNotes(before).filter(n=>Number.isFinite(n.midi)),b=normalizedNotes(after).filter(n=>Number.isFinite(n.midi));
  const byVoice=notes=>new Map(notes.filter(n=>n.voiceId!==undefined).map(n=>[n.voiceId,n]));
  const av=byVoice(a),bv=byVoice(b),explicit=av.size===a.length&&bv.size===b.length&&a.length>0;
  const pairs=[];let added=[],removed=[];
  if(explicit){
    for(const [id,note]of av){const next=bv.get(id);if(next)pairs.push({from:note,to:next,voiceId:id});else removed.push(note);}
    added=[...bv].filter(([id])=>!av.has(id)).map(([,note])=>note);
  }else{
    const aa=[...a].sort((x,y)=>x.midi-y.midi),bb=[...b].sort((x,y)=>x.midi-y.midi);
    // Sequence alignment: retain order and allow voices to enter or leave.
    // Cost has units of semitones; a gap costs six and is a disclosed model.
    const costs=Array.from({length:aa.length+1},()=>Array(bb.length+1).fill(Infinity));
    const paths=Array.from({length:aa.length+1},()=>Array(bb.length+1));costs[0][0]=0;
    for(let i=0;i<=aa.length;i++)for(let j=0;j<=bb.length;j++){
      if(i<aa.length&&j<bb.length){const c=costs[i][j]+Math.abs(aa[i].midi-bb[j].midi);if(c<=costs[i+1][j+1]){costs[i+1][j+1]=c;paths[i+1][j+1]=[i,j,'pair'];}}
      if(i<aa.length&&costs[i][j]+6<costs[i+1][j]){costs[i+1][j]=costs[i][j]+6;paths[i+1][j]=[i,j,'remove'];}
      if(j<bb.length&&costs[i][j]+6<costs[i][j+1]){costs[i][j+1]=costs[i][j]+6;paths[i][j+1]=[i,j,'add'];}
    }
    let i=aa.length,j=bb.length;
    while(i||j){const previous=paths[i][j];if(!previous)break;const [x,y,kind]=previous;if(kind==='pair')pairs.unshift({from:aa[x],to:bb[y]});else if(kind==='remove')removed.unshift(aa[x]);else added.unshift(bb[y]);i=x;j=y;}
  }
  for(const pair of pairs){pair.semitones=pair.to.midi-pair.from.midi;pair.direction=Math.sign(pair.semitones);pair.held=pair.semitones===0;}
  const min=notes=>notes.length?Math.min(...notes.map(n=>n.midi)):null,max=notes=>notes.length?Math.max(...notes.map(n=>n.midi)):null;
  const lowestA=min(a),lowestB=min(b),topA=max(a),topB=max(b),position=notes=>{const frets=notes.map(n=>n.fret).filter(f=>Number.isFinite(f)&&f>0);return frets.length?Math.min(...frets):null;};
  const posa=position(a),posb=position(b),commonPitches=unique(a.map(n=>n.midi).filter(n=>b.some(other=>other.midi===n)));
  return {mapping:explicit?'explicit':'candidate',pairs,added,removed,totalMotion:pairs.reduce((sum,p)=>sum+Math.abs(p.semitones),0),commonPitches,
    commonPitchClasses:unique(a.map(n=>n.pitchClass).filter(pc=>b.some(n=>n.pitchClass===pc))),bassMotion:lowestA===null||lowestB===null?null:lowestB-lowestA,topMotion:topA===null||topB===null?null:topB-topA,
    handShift:posa===null||posb===null?null:posb-posa,
    explanation:explicit?'De beweging volgt de expliciete stemidentiteiten.':'Eén mogelijke koppeling met behoud van de verticale volgorde; dit bewijst geen oorspronkelijke stemidentiteit.',
    caveats:['Weinig toonbeweging is niet hetzelfde als weinig handbeweging.','Een gelijkblijvende hoogte bewijst geen overbinding of dezelfde fysieke snaar.']};
}
