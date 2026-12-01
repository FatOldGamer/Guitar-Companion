import {parseHarmonyChord,parseSpelledPitch,pitchClassName,mod12} from './harmony-theory.mjs';
import {minimumGripFingers} from './grip-fingering.mjs';

const STANDARD=[40,45,50,55,59,64];
const FAMILIES=['auto','open','barre','power','shell'];
const VOICINGS=['any','close','spread','drop2','drop3'];
const NATURAL={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const bit=pc=>1<<mod12(pc);
const maskOf=values=>values.reduce((mask,value)=>mask|bit(value),0);
const popcount=value=>{let count=0;for(;value;value&=value-1)count++;return count;};
const sorted=values=>[...values].sort((a,b)=>a-b);
const sameArray=(a,b)=>a.length===b.length&&a.every((value,index)=>value===b[index]);
const countsOf=values=>{const counts=new Map();for(const value of values)counts.set(value,(counts.get(value)||0)+1);return counts;};
const EPS=1e-9;

/** Neck preference is a physical neighbourhood around a fret, independent of
 * string number, tuning and the separate four-fret validity constraint. */
export function harmonyNeckRegion(neck,{capo=0,maxFret=24}={}){
  const capos=Array.isArray(capo)?capo:[capo];
  if(!Number.isInteger(maxFret)||maxFret<0||maxFret>24||!capos.length||capos.some(n=>!Number.isInteger(n)||n<0||n>maxFret))throw Error('De fysieke halsgrens en capo bepalen geen geldig fretgebied.');
  if(neck==='auto'||neck===null||neck===undefined)return null;
  const center=Number(neck);
  if(!Number.isInteger(center)||center<Math.min(...capos)||center>maxFret)throw Error('De voorkeursfret ligt buiten het beschikbare fysieke fretgebied.');
  return {center,from:Math.max(Math.min(...capos),center-2),to:Math.min(maxFret,center+2)};
}

function neckDistance(notes,region){
  if(!region||!notes.length)return 0;
  return notes.reduce((sum,n)=>sum+Math.max(0,region.from-n.physicalFret,n.physicalFret-region.to),0)/notes.length;
}
const compareRegion=(a,b)=>Math.abs(a-b)<=EPS?0:a-b;
function bassSignature(notes){
  if(!notes?.length||notes.some(n=>!Number.isFinite(n.midi)))return null;
  const bass=Math.min(...notes.map(n=>n.midi)),strings=sorted(notes.filter(n=>n.midi===bass).map(n=>n.string??n.str));
  return strings.every(Number.isInteger)?mod12(bass)+':'+strings.join(','):null;
}
/** Reorder only the examples: retain the best, then near-equivalent bass/string
 * alternatives. All unselected candidates follow unchanged; none are invented. */
function diverseExamples(rows,{score,notes,distance}){
  if(rows.length<2)return rows;
  const first=rows[0],cost=score(first),zone=distance(first),prefix=[first],chosen=new Set(prefix),seen=new Set([bassSignature(notes(first))]);
  for(const row of rows){
    if(prefix.length>=6)break;
    const signature=bassSignature(notes(row));
    if(!chosen.has(row)&&signature!==null&&!seen.has(signature)&&compareRegion(distance(row),zone)===0&&score(row)<=cost+2+EPS){prefix.push(row);chosen.add(row);seen.add(signature);}
  }
  for(const row of rows){if(prefix.length>=6)break;if(!chosen.has(row)){prefix.push(row);chosen.add(row);}}
  return [...prefix,...rows.filter(row=>!chosen.has(row))];
}

function fixedTiming(notes,startBeat,endBeat){
  const windowed=startBeat!==null||endBeat!==null;
  if(windowed&&(!Number.isFinite(startBeat)||!Number.isFinite(endBeat)||endBeat<=startBeat))throw Error('Een akkoordvenster vraagt een begin en een later einde in kwarttellen.');
  if(!windowed)return {windowed:false,notes,slices:[{notes,startBeat:null,endBeat:null}]};
  for(const note of notes)if(!Number.isFinite(note?.beat)||!Number.isFinite(note?.duration)||note.duration<=0)throw Error('Voor vaste bronnoten in een akkoordvenster zijn betrouwbare inzetten en duren nodig.');
  const retained=notes.filter(note=>note.beat<endBeat&&note.beat+note.duration>startBeat);
  const boundaries=sorted(new Set([startBeat,endBeat,...retained.flatMap(note=>[Math.max(startBeat,note.beat),Math.min(endBeat,note.beat+note.duration)])]));
  const slices=boundaries.slice(0,-1).map((beat,index)=>({startBeat:beat,endBeat:boundaries[index+1],notes:retained.filter(note=>note.beat<=beat&&note.beat+note.duration>beat)}));
  return {windowed:true,notes:retained,slices};
}

function intersectPitches(slices,asClass=false){
  let shared=null;
  for(const slice of slices){
    const pitches=new Set(slice.notes.map(note=>asClass?mod12(note.midi):note.midi));
    shared=shared===null?pitches:new Set([...shared].filter(pitch=>pitches.has(pitch)));
  }
  return shared??new Set();
}

function toneName(midi,definition){
  const pc=mod12(midi),degree=definition.degrees.find(row=>row.pitchClass===pc);
  const name=degree?.name??(definition.bass===pc?definition.bassName:null)??pitchClassName(pc);
  const spelling=parseSpelledPitch(name);
  return name+((midi-NATURAL[spelling.letter]-spelling.alter)/12-1);
}

function configRules(options={}){
  const {
    symbol='',tuning=STANDARD,capo=0,maxFret=24,family='auto',neckPosition='auto',bassMode='root',bassStrings,
    strictTones=false,voicingType='any',externalBass=null,rootless=false,melody=null,topVoice=null,
    exactPitches=null,fixedNotes=[],startBeat=null,endBeat=null,previous=[],following=[],limit=12,
  }=options;
  if(!Array.isArray(tuning)||tuning.length!==6||tuning.some(p=>!Number.isSafeInteger(p)))throw Error('Kies zes gehele open snaarhoogten, van laag naar hoog.');
  if(!Number.isInteger(maxFret)||maxFret<0||maxFret>24)throw Error('Deze greepzoeker ondersteunt fysieke fretten 0 tot en met 24.');
  const capos=Array.isArray(capo)?[...capo]:Array(6).fill(capo);
  if(capos.length!==6||capos.some(c=>!Number.isInteger(c)||c<0||c>maxFret))throw Error('Elke capofret moet binnen de fysieke halsgrens liggen.');
  if(!Array.isArray(fixedNotes))throw Error('Geef vaste bronnoten als een lijst.');
  const timing=fixedTiming(fixedNotes,startBeat,endBeat);
  if(!timing.windowed&&timing.notes.length>6)throw Error('Geef maximaal zes gelijktijdig vastgezette gitaartonen.');
  const fixed=timing.notes.map(note=>{
    const string=note?.string??note?.str,fret=note?.fret,index=6-string;
    if(!Number.isInteger(string)||string<1||string>6||!Number.isInteger(fret)||fret<0||fret+capos[index]>maxFret||!Number.isSafeInteger(note.midi)||note.unplayable||note.string!==undefined&&note.str!==undefined&&note.string!==note.str)
      throw Error('Een vaste brontoon mist een geldige snaar- en fretpositie.');
    if(note.midi!==tuning[index]+capos[index]+fret)throw Error('De vaste brontoon komt niet overeen met de opgegeven stemming en capo.');
    return {...structuredClone(note),...(note.editId!==undefined?{editId:note.editId}:{}),string,str:string,fret,physicalFret:fret+capos[index]};
  });
  const reservedStrings=new Set(fixed.map(note=>note.string));
  const mapped=new Map(timing.notes.map((note,index)=>[note,fixed[index]]));
  const fixedSlices=timing.slices.map(slice=>({...slice,notes:slice.notes.map(note=>mapped.get(note))}));
  for(const slice of fixedSlices){
    if(new Set(slice.notes.map(note=>note.string)).size!==slice.notes.length)throw Error('Twee onafhankelijke vaste brontonen kunnen niet tegelijk dezelfde snaar bezetten.');
    const frets=slice.notes.filter(note=>note.fret>0).map(note=>note.physicalFret);
    if(frets.length&&Math.max(...frets)-Math.min(...frets)>4)throw Error('De vaste bronligging zelf overschrijdt gelijktijdig de gezamenlijke fretspreiding van vier.');
    if(minimumGripFingers(fingeringPositions(slice.notes))>4)throw Error('De vaste bronligging zelf vraagt gelijktijdig al meer dan vier vingergroepen.');
  }
  const uniqueChecks=new Map();
  for(const slice of fixedSlices){const key=slice.notes.map(note=>`${note.string}:${note.fret}:${note.midi}`).sort().join(',');if(!uniqueChecks.has(key))uniqueChecks.set(key,slice);}
  const fixedChecks=[...uniqueChecks.values()],fixedPCs=intersectPitches(fixedSlices,true),fixedPitches=intersectPitches(fixedSlices),fixedCeiling=fixed.length?Math.min(...fixed.map(note=>note.midi)):Infinity;
  if(!FAMILIES.includes(family)||!VOICINGS.includes(voicingType)||!['root','any'].includes(bassMode))throw Error('Kies een ondersteunde greepsoort, ligging en basvoorkeur.');
  if(bassStrings!==undefined&&(!Array.isArray(bassStrings)||!bassStrings.length||bassStrings.length>6||bassStrings.some(string=>!Number.isInteger(string)||string<1||string>6)))throw Error('Kies geldige snaren voor de akkoordbas.');
  const neck=neckPosition==='auto'||neckPosition==null?'auto':Number(neckPosition);
  if(neck!=='auto'&&(!Number.isInteger(neck)||neck<0||neck>maxFret))throw Error('De halsvoorkeur moet een fysieke fret binnen het instrument zijn.');
  const neckRegion=harmonyNeckRegion(neck,{capo:capos,maxFret});
  if(!Number.isInteger(limit)||limit<0||limit>1000)throw Error('Kies maximaal 1000 zichtbare greepvoorstellen.');
  if([externalBass,melody,topVoice].some(value=>value!==null&&!Number.isSafeInteger(value)))throw Error('Een vaste bas of melodietoon vraagt een gehele klinkende toonhoogte.');
  if(exactPitches!==null&&(!Array.isArray(exactPitches)||!exactPitches.length||exactPitches.length>6||exactPitches.some(p=>!Number.isSafeInteger(p))))throw Error('Een exacte herverdeling vraagt één tot en met zes klinkende tonen.');
  const definition=parseHarmonyChord(symbol),exact=exactPitches===null?null:sorted(exactPitches);
  const assumptions=[],limitations=['Vier aangrenzende gefrette posities, maximaal vier vingergroepen; geen garantie van persoonlijk comfort.'];
  if(fixed.length){
    assumptions.push(`${fixed.length} vastgezette brontonen behouden hun eigen snaar, fret en tijd; de begeleiding ligt lager en gebruikt hun snaren niet.`);
    limitations.push(timing.windowed?'Bronnoten worden per gelijktijdig tijdvak getoetst. Alleen akkoordtonen die het hele venster afdekken vullen verplichte tonen aan; overgangstechniek en persoonlijk comfort zijn niet bewezen.':'Vaste bronnoten worden als gelijktijdige momentopname getoetst; een volledig tijdsverloop van technieken en aanhoudingen vraagt aanvullende controle.');
  }
  if(!exact&&definition.status!=='known')throw Error(definition.status==='ambiguous'?'Kies de concrete gewijzigde tonen van dit akkoord voordat je een greep zoekt.':definition.status==='none'?'N.C. heeft geen voorgeschreven akkoordgreep.':'De akkoordbouw is onbekend. Kies graden of behoud eerst concrete bronnoten.');
  if(exact){
    assumptions.push('De opgegeven klinkende tonen, octaven en verdubbelingen blijven exact behouden.');
    if(definition.status!=='known')assumptions.push('De oorspronkelijke akkoordtekst blijft bewaard zonder een unieke akkoordbouw te veronderstellen.');
  }
  const isPlainTriad=definition.degrees.length===3&&definition.degrees.every(d=>d.degree<=5);
  let allowed=new Set(exact?exact.map(mod12):definition.pitchClasses);
  let required=new Set(exact?exact.map(mod12):strictTones||isPlainTriad?definition.pitchClasses:definition.requiredPitchClasses);
  if(family==='power'&&!exact){
    const fifth=definition.degrees.find(d=>d.degree===5&&d.alter===0);
    if(!fifth||definition.degrees.some(d=>![1,3,5].includes(d.degree)||d.degree===5&&d.alter!==0))throw Error('Een powergreep zou karaktertonen van dit akkoord verwijderen of de kwint veranderen. Kies bewust een 5-akkoord voor die kwaliteitswijziging.');
    if(strictTones&&definition.degrees.some(d=>d.degree===3))throw Error('Alle akkoordtonen behouden en de terts weglaten voor een powergreep zijn strijdige voorwaarden.');
    allowed=new Set([definition.root,mod12(definition.root+7)]);required=new Set(allowed);
    if(definition.degrees.some(d=>d.degree===3))assumptions.push('De powergreep laat de terts bewust open; zij bepaalt zelf geen majeur of mineur.');
  }
  if(family==='shell'&&!exact){
    // A normal triad stays a triad. Existing sevenths/alterations are retained;
    // the preference is never permission to invent a seventh or erase a #5.
    allowed=new Set(required);
  }
  if(rootless){
    if(externalBass===null)throw Error('Grondtoonloos spelen vraagt een expliciet opgegeven externe bas.');
    if(!Number.isInteger(definition.root))throw Error('Bepaal eerst de grondtoon voor een grondtoonloze greep.');
    if(mod12(externalBass)!==definition.root)throw Error('Voor deze grondtoonloze greep moet de opgegeven externe bas de akkoordgrondtoon leveren.');
    if(exact?.some(p=>mod12(p)===definition.root))throw Error('De exacte bronligging bevat de grondtoon. Grondtoonloos maken zou die tonen veranderen.');
    if([melody,topVoice].some(p=>p!==null&&mod12(p)===definition.root&&!fixedPitches.has(p)))throw Error('De vastgezette toon is de grondtoon en kan niet tegelijk uit de gitaar worden weggelaten.');
    allowed.delete(definition.root);required.delete(definition.root);
    assumptions.push(`De externe ${toneName(externalBass,definition)} levert de weggelaten akkoordgrondtoon.`);
  }
  const slashExternal=definition.bass!==null&&externalBass!==null&&mod12(externalBass)===definition.bass;
  if(family==='power'&&!slashExternal&&definition.bass!==null&&![definition.root,mod12(definition.root+7)].includes(definition.bass))throw Error('De slashbas vraagt een toon buiten de grondtoon en reine kwint van de powergreep.');
  if(!exact&&definition.bass!==null&&!slashExternal){allowed.add(definition.bass);required.add(definition.bass);}
  for(const pitch of [melody,topVoice])if(pitch!==null){
    if(fixedPitches.has(pitch))continue;
    if(family==='power'&&![definition.root,mod12(definition.root+7)].includes(mod12(pitch)))throw Error('De vaste melodietoon valt buiten de grondtoon en reine kwint van de powergreep.');
    if(exact&&!exact.includes(pitch))throw Error('De vaste melodietoon komt niet in de exacte bronligging voor.');
    if(!exact){allowed.add(mod12(pitch));required.add(mod12(pitch));}
    if(!definition.pitchClasses.includes(mod12(pitch)))assumptions.push(`${toneName(pitch,definition)} blijft als expliciete melodietoon buiten de akkoordbouw behouden.`);
  }
  const fullRequired=new Set(required);
  if(!exact)for(const pc of fixedPCs)required.delete(pc);
  if(!allowed.size||required.size>6-reservedStrings.size||exact&&exact.length+reservedStrings.size>6)throw Error('De vereiste tonen passen niet gelijktijdig op de vrije snaren van deze zes snaren.');
  const neededBass=definition.bass!==null?definition.bass:exact?null:bassMode==='root'?definition.root:null;
  const nameByMidi=new Map();
  const rule={symbol:String(symbol),definition,tuning:[...tuning],capos,maxFret,family,neck,neckRegion,bassMode,bassStrings,strictTones:Boolean(strictTones),voicingType,externalBass,rootless:Boolean(rootless),melody,topVoice,exact,
    fixed,fixedPCs,fixedPitches,fixedSlices,fixedChecks,fixedCeiling,reservedStrings,fullRequired,windowed:timing.windowed,startBeat,endBeat,
    exactCounts:exact?countsOf(exact):null,allowed,allowedMask:maskOf([...allowed]),required,requiredMask:maskOf([...required]),neededBass,previous:Array.isArray(previous)?previous:[],following:Array.isArray(following)?following:[],limit,assumptions,limitations,nameByMidi};
  rule.name=midi=>{if(!nameByMidi.has(midi))nameByMidi.set(midi,toneName(midi,definition));return nameByMidi.get(midi);};
  return rule;
}

function coverageFor(rule,extras={}){
  return {
    method:'four-fret-window-dfs',complete:true,windowFrets:4,maxFingers:4,strings:6,
    description:'Alle grepen binnen het gekozen profiel van vier aangrenzende fretposities en maximaal vier vingergroepen; open snaren tellen apart mee.'+(rule.fixed.length?' Vaste bronnoten bezetten eigen snaren; de volledige hand blijft binnen vier fysieke fretverschillen.':''),
    maxFretPhysical:rule.maxFret,capo:[...rule.capos],fretConvention:'TAB relatief aan de capo; halsvoorkeur en instrumentgrens zijn fysiek.',
    family:rule.family,voicingType:rule.voicingType,requiredPitchClasses:[...rule.required],
    neckRegion:rule.neckRegion?{...rule.neckRegion}:null,neckPriority:'Gemiddelde fysieke afstand buiten de voorkeurszone eerst; speelbaarheid en basvoorwaarden blijven verplicht.',
    fullRequiredPitchClasses:[...rule.fullRequired],providedByFixedPitchClasses:[...rule.fixedPCs].filter(pc=>rule.fullRequired.has(pc)),fixedNoteCount:rule.fixed.length,maxSimultaneousFixedNotes:Math.max(...rule.fixedSlices.map(slice=>slice.notes.length)),reservedStrings:sorted(rule.reservedStrings),registerCeilingExclusive:Number.isFinite(rule.fixedCeiling)?rule.fixedCeiling:null,
    ...(rule.windowed?{window:{startBeat:rule.startBeat,endBeat:rule.endBeat},temporalSlices:rule.fixedSlices.length}:{snapshot:true}),
    optionalPitchClasses:[...rule.allowed].filter(pc=>!rule.required.has(pc)),
    assumptions:[...rule.assumptions],limitations:[...rule.limitations],displayLimit:rule.limit,...extras,
  };
}

function isClose(pitches){return pitches.length>1&&pitches.at(-1)-pitches[0]<=12;}

/** Reconstruct the closed four-voice source; width alone never proves drop 2/3. */
export function isHarmonyVoicingType(pitches,type='any'){
  if(!Array.isArray(pitches)||!pitches.length||pitches.some(p=>!Number.isSafeInteger(p)))return false;
  const notes=sorted(pitches);
  if(type==='any')return true;
  if(type==='close')return isClose(notes);
  if(type==='spread')return !isClose(notes)&&notes.length>1;
  if(!['drop2','drop3'].includes(type)||notes.length!==4||new Set(notes).size!==4)return false;
  const lifted=notes[0]+12,closed=sorted([...notes.slice(1),lifted]);
  if(new Set(closed).size!==4||!isClose(closed))return false;
  return closed[type==='drop2'?2:1]===lifted;
}

function fingeringPositions(notes){return notes.map(n=>({string:n.string,fret:n.fret===0?0:n.physicalFret}));}
function positionOf(notes){const positions=notes.filter(n=>n.fret>0).map(n=>n.physicalFret??n.fret);return positions.length?Math.min(...positions):0;}
function hasLowestBarre(notes){
  const lowest=positionOf(notes),at=notes.filter(n=>n.fret>0&&n.physicalFret===lowest).map(n=>n.string).sort((a,b)=>a-b);
  const byString=new Map(notes.map(n=>[n.string,n]));
  for(let index=1;index<at.length;index++){
    let clear=true;
    for(let string=at[index-1]+1;string<at[index];string++){
      const note=byString.get(string);if(!note||note.fret===0||note.physicalFret<lowest){clear=false;break;}
    }
    if(clear)return true;
  }
  return false;
}
function referenceNotes(value,rule){
  return value.filter(n=>Number.isSafeInteger(typeof n==='number'?n:n?.midi)).map(n=>typeof n==='number'?{midi:n}:{...n,physicalFret:n.physicalFret??(n.fret!==undefined?n.fret+(rule.capos[6-(n.string??n.str)]??0):undefined)});
}
function movementTo(notes,other,rule){
  if(!other.length)return {pitch:0,hand:0,sharedPositions:0};
  const ref=referenceNotes(other,rule);if(!ref.length)return {pitch:0,hand:0,sharedPositions:0};
  const pitch=(notes.reduce((sum,n)=>sum+Math.min(...ref.map(p=>Math.abs(n.midi-p.midi))),0)+ref.reduce((sum,n)=>sum+Math.min(...notes.map(p=>Math.abs(n.midi-p.midi))),0))/2+Math.abs(ref.length-notes.length);
  const positioned=ref.filter(n=>Number.isInteger(n.fret)),hand=positioned.length?Math.abs(positionOf(notes)-positionOf(positioned)):0;
  const sharedPositions=notes.filter(n=>ref.some(p=>(p.string??p.str)===n.string&&p.fret===n.fret&&p.midi===n.midi)).length;
  return {pitch,hand,sharedPositions};
}

function evaluateFrets(frets,rule){
  const notes=[];
  for(let index=0;index<6;index++){
    const fret=frets[index];if(fret===null)continue;
    if(rule.reservedStrings.has(6-index))return {error:'Deze snaar is al bezet door een vastgezette brontoon.'};
    if(!Number.isInteger(fret)||fret<0||fret+rule.capos[index]>rule.maxFret)return {error:'Een fret ligt buiten het bereik vanaf de capo.'};
    const midi=rule.tuning[index]+rule.capos[index]+fret;
    if(midi>=rule.fixedCeiling)return {error:'De begeleidingsgreep moet onder de laagste vastgezette brontoon blijven.'};
    if(!rule.allowed.has(mod12(midi)))return {error:`${rule.name(midi)} behoort niet tot de gekozen akkoord- of melodietonen.`};
    notes.push({midi,string:6-index,str:6-index,fret,physicalFret:fret+rule.capos[index]});
  }
  if(!notes.length)return {error:'Kies minstens één klinkende snaar.'};
  const pitches=sorted(notes.map(n=>n.midi)),pcMask=maskOf(pitches);
  if((pcMask&rule.requiredMask)!==rule.requiredMask)return {error:'Deze greep mist een vereiste akkoordtoon.'};
  if(rule.exact&&!sameArray(pitches,rule.exact))return {error:'De exacte toonhoogten of verdubbelingen van de bronligging zijn veranderd.'};
  for(const slice of rule.fixedChecks){
    const combinedPitches=sorted([...pitches,...slice.notes.map(note=>note.midi)]);
    if(rule.melody!==null&&!combinedPitches.includes(rule.melody)||rule.topVoice!==null&&combinedPitches.at(-1)!==rule.topVoice)return {error:'De vastgezette melodie of bovenstem is niet in elk tijdvak behouden.'};
  }
  const bass=pitches[0],ensembleBass=rule.externalBass===null?bass:Math.min(bass,rule.externalBass);
  if(rule.neededBass!==null&&mod12(ensembleBass)!==rule.neededBass)return {error:'De laagste klinkende toon voldoet niet aan de gekozen bas.'};
  if(rule.bassStrings&&!notes.some(note=>note.midi===bass&&rule.bassStrings.includes(note.string)))return {error:'De laagste gitaarnoot valt buiten de gekozen bassnaren.'};
  if(rule.rootless&&(notes.some(n=>mod12(n.midi)===rule.definition.root)||rule.externalBass>=bass))return {error:'De externe grondtoon moet onder de grondtoonloze gitaarligging liggen.'};
  const positive=notes.filter(n=>n.fret>0).map(n=>n.physicalFret),position=positionOf(notes),span=positive.length?Math.max(...positive)-Math.min(...positive):0;
  if(span>3)return {error:'Deze greep valt buiten het profiel van vier aangrenzende fretposities.'};
  if(rule.family==='open'&&!notes.some(n=>n.fret===0))return {error:'Een open greep moet een effectieve open snaar laten klinken.'};
  let combinedSpan=0,fingers=0;
  for(const slice of rule.fixedChecks){
    const combined=[...notes,...slice.notes],combinedFrets=combined.filter(note=>note.fret>0).map(note=>note.physicalFret),atSpan=combinedFrets.length?Math.max(...combinedFrets)-Math.min(...combinedFrets):0;
    combinedSpan=Math.max(combinedSpan,atSpan);
    if(rule.fixed.length&&atSpan>4)return {error:'De begeleiding en gelijktijdige brontonen liggen samen verder dan vier fysieke fretverschillen uiteen.'};
    fingers=Math.max(fingers,minimumGripFingers(fingeringPositions(combined)));
    if(fingers>4)return {error:'Deze greep vraagt tegelijk met de bronnoten meer dan vier vingers.'};
  }
  if(rule.family==='barre'){
    if(notes.some(n=>n.fret===0)||notes.length<3)return {error:'Kies voor dit barréprofiel minstens drie gefrette snaren.'};
    if(!hasLowestBarre(notes)||fingers>=notes.length)return {error:'Deze greep bevat geen bruikbare gedeelde barré op de laagste fret.'};
  }
  if(rule.family==='power'){
    if(notes.some(n=>![rule.definition.root,mod12(rule.definition.root+7)].includes(mod12(n.midi)))||!notes.some(n=>mod12(n.midi)===mod12(rule.definition.root+7))||notes.length>3)return {error:'Een powergreep gebruikt uitsluitend grondtoon en reine kwint, op hoogstens drie snaren.'};
  }
  if(rule.family==='shell'&&!rule.exact&&notes.length>Math.max(1,rule.required.size))return {error:'Dit shellprofiel verdubbelt geen akkoordtonen.'};
  if(!isHarmonyVoicingType(pitches,rule.voicingType))return {error:'De gespeelde stemmen voldoen niet aan de gekozen ligging.'};
  const before=movementTo(notes,rule.previous,rule),after=movementTo(notes,rule.following,rule);
  const movement=before.pitch+after.pitch+1.5*(before.hand+after.hand);
  const openCount=notes.filter(n=>n.fret===0).length;
  const regionDistance=neckDistance(notes,rule.neckRegion),neckPenalty=regionDistance*5;
  // With no requested neck area, an open-family default should favour a low
  // shape over extra doubled strings far up the neck. This is a soft position
  // preference, not a claim that an open string requires a stretching finger.
  // Use distances from each effective nut, so a capo does not create a false
  // high-position cost. An explicit neck preference always disables this term.
  const relativeFrets=notes.filter(n=>n.fret>0).map(n=>n.fret);
  const openPositionPenalty=rule.family==='open'&&rule.neck==='auto'&&relativeFrets.length
    ?Math.max(0,Math.min(...relativeFrets)-4)*.25+Math.max(0,Math.max(...relativeFrets)-5)*.08:0;
  const score=movement+neckPenalty+openPositionPenalty+span*.8+fingers*.15+position*.08-notes.length*(rule.family==='open'||rule.family==='barre'?1.5:.45)-openCount*.15-(before.sharedPositions+after.sharedPositions)*.4+(rule.bassMode==='any'&&mod12(bass)!==rule.definition.root ? .35 : 0);
  return {notes,pitches,bass,ensembleBass,position,span,combinedSpan,fingers,movement,neckDistance:regionDistance,movementDetails:{previous:before,following:after,meaning:'Afstand tussen toonverzamelingen en handposities; geen bewezen identiteit van melodische stemmen.'},score};
}

function candidateFrom(frets,checked,rule){
  const {notes,pitches,bass,ensembleBass,position,fingers,movement,movementDetails}=checked;
  const actualPCs=new Set([...pitches.map(mod12),...rule.fixedPCs]);
  const missing=rule.definition.degrees.filter(d=>!actualPCs.has(d.pitchClass));
  const previous=referenceNotes(rule.previous,rule),removed=[],added=[];
  if(previous.length){
    const a=countsOf(previous.map(n=>n.midi)),b=countsOf(pitches);
    for(const [midi,count] of a)for(let n=b.get(midi)||0;n<count;n++)removed.push({midi,name:rule.name(midi),change:'removed'});
    for(const [midi,count] of b)for(let n=a.get(midi)||0;n<count;n++)added.push({midi,name:rule.name(midi),change:'added'});
  }
  const explanation=[`${rule.name(bass)} is de laagste gitaarnoot.`,
    rule.externalBass!==null?`${rule.name(ensembleBass)} is de ensemblebas met de opgegeven externe bas.`:'',
    rule.definition.status!=='known'?'De bronnoten blijven exact behouden; de akkoordnaam is nog niet bepaald.':missing.length?`${rule.windowed?'Niet doorlopend in de gitaar':'Niet in de gitaar'}: ${missing.map(d=>`${d.name} (${d.label})`).join(', ')}.`:'Alle geschreven akkoordtonen zijn in de gitaar aanwezig.',
    rule.rootless?`De externe ${rule.name(rule.externalBass)} levert de grondtoon van de begeleiding.`:'',
    rule.fixed.length?`${rule.fixed.length} bronnoten behouden hun eigen snaar en tijd boven de begeleiding.`:'',
    rule.family==='power'?'De terts blijft bewust open.':'',
    movementDetails.previous.sharedPositions?`${movementDetails.previous.sharedPositions} snaarposities komen met de vorige greep overeen.`:'',
  ].filter(Boolean).join(' ');
  return {id:`harmony:${rule.tuning.join(',')}:${rule.capos.join(',')}:${frets.map(f=>f===null?'x':f).join(',')}`,
    symbol:rule.symbol,notes:notes.map(note=>({...note,name:rule.name(note.midi)})),frets:[...frets],bass,bassName:rule.name(bass),ensembleBass,ensembleBassName:rule.name(ensembleBass),position,
    retainedNotes:rule.fixed.map(note=>({...structuredClone(note),name:note.name??rule.name(note.midi)})),combinedNotes:[...notes.map(note=>({...note,...(rule.windowed?{beat:rule.startBeat,duration:rule.endBeat-rule.startBeat}:{})})),...rule.fixed].map(note=>({...structuredClone(note),name:note.name??rule.name(note.midi)})),combinedSpan:checked.combinedSpan,
    missingTones:missing.map(d=>d.name),omittedDegrees:missing.map(d=>d.label),changedTones:[...removed,...added],movement,movementDetails,fingers,score:checked.score,neckRegion:rule.neckRegion?{...rule.neckRegion}:null,neckDistance:checked.neckDistance,
    explanation,assumptions:[...rule.assumptions],voicingType:rule.voicingType};
}

/** Keep the full physical solver cost dominant; style is a bounded tie-break.
 * Only the supplied candidate set is re-ranked. The search count and its
 * declared coverage remain intact, even when a caller supplied only a subset.
 */
export function rankHarmonyVoicings(result,{genre='any'}={}){
  const candidates=Array.isArray(result?.candidates)?result.candidates:[];
  const profile=['acoustic','jazz','rock','blues','classical'].includes(genre)?genre:'any';
  const criteria={any:'De oorspronkelijke solvervolgorde blijft behouden.',acoustic:'Kleine voorkeur voor werkelijk aanwezige open snaren.',jazz:'Kleine voorkeur voor drie begeleidingsstemmen.',rock:'Kleine voorkeur voor drie begeleidingsstemmen.',blues:'Kleine voorkeur voor drie begeleidingsstemmen.',classical:'Kleine voorkeur voor vier begeleidingsstemmen.'};
  const bias=candidate=>{
    const count=candidate.notes?.length??0;
    if(profile==='any')return 0;
    if(profile==='acoustic')return -.18*Math.min(6,(candidate.frets||[]).filter(fret=>fret===0).length)/6;
    return -.18/(1+Math.abs(count-(profile==='classical'?4:3)));
  };
  const ranked=candidates.map((candidate,index)=>{
    // Older callers without a full solver score retain their given order;
    // movement alone cannot replace neck, span, fingers or register costs.
    const score=Number.isFinite(candidate.score)?candidate.score:index;
    return {candidate,index,rankedScore:score+bias(candidate)};
  });
  // An available in-zone voicing stays ahead even when low preceding/following
  // chords favour a distant hand position. Style never overrides that request.
  ranked.sort((a,b)=>compareRegion(a.candidate.neckDistance??0,b.candidate.neckDistance??0)||a.rankedScore-b.rankedScore||a.index-b.index);
  const examples=diverseExamples(ranked,{score:row=>Number.isFinite(row.candidate.score)?row.candidate.score:row.rankedScore,notes:row=>row.candidate.notes,distance:row=>row.candidate.neckDistance??0});
  const total=Number.isFinite(result?.total)?result.total:candidates.length;
  return {...result,total,candidates:examples.slice(0,12).map(row=>({...row.candidate,rankingScore:row.rankedScore})),
    coverage:{...result?.coverage,displayLimit:12,ranking:{genre:profile,maximumAdjustment:.18,consideredCandidates:candidates.length,completeCandidateRanking:total<=candidates.length,criteria:criteria[profile],priorities:['neck-region-distance','solver-and-style-cost','bounded-bass-string-diversity'],diversity:{firstExamples:6,maximumCostGap:2,sameNeckDistance:true,group:'Werkelijk laagste gitaar-pitchklasse en basdragende snaar of snaren; de beste kandidaat blijft eerst.'},scope:'De aangeleverde kandidaten; geen nieuwe of grotere genrezoekruimte.'}}};
}

/** Enumerate a declared finite guitar profile; `limit` affects display, not count. */
export function generateHarmonyVoicings(options={}){
  let rule;
  try{rule=configRules(options);}catch(error){return {candidates:[],total:0,reason:error.message,coverage:{complete:false,method:'four-fret-window-dfs',description:'De zoekvraag heeft nog geen geldig begrensd profiel.',assumptions:[],limitations:[]}};}
  const seen=new Set(),found=[];let examined=0;
  // Open effective strings are additional choices independent of the four
  // physical frets. Windows cover every available positive fret, including 24.
  for(let anchor=1;anchor<=Math.max(1,rule.maxFret);anchor++){
    const ranges=rule.tuning.map((open,index)=>{
      const choices=[null],c=rule.capos[index];
      if(rule.reservedStrings.has(6-index))return choices;
      const add=fret=>{const midi=open+c+fret;if(midi<rule.fixedCeiling&&rule.allowed.has(mod12(midi))&&(!rule.exactCounts||rule.exactCounts.has(midi))&&(!choices.some(n=>n?.fret===fret)))choices.push({fret,midi});};
      if(rule.family!=='barre')add(0);
      for(let physical=Math.max(anchor,c+1);physical<=Math.min(anchor+3,rule.maxFret);physical++)add(physical-c);
      return choices;
    });
    const remainingMasks=Array(7).fill(0);
    for(let index=5;index>=0;index--)remainingMasks[index]=remainingMasks[index+1]|maskOf(ranges[index].filter(Boolean).map(n=>n.midi));
    const frets=Array(6).fill(null),usedCounts=new Map();
    const maxVoices=rule.exact?.length??Math.min(6-rule.reservedStrings.size,rule.family==='power'?3:rule.family==='shell'?Math.max(1,rule.required.size):6);
    function visit(index,mask,count){
      if((mask|remainingMasks[index])!==(mask|remainingMasks[index]|rule.requiredMask)||popcount(rule.requiredMask&~mask)>6-index||count>maxVoices)return;
      if(rule.exact&&count+6-index<rule.exact.length)return;
      if(index===6){
        if((mask&rule.requiredMask)!==rule.requiredMask||rule.exact&&count!==rule.exact.length)return;
        const key=frets.map(f=>f===null?'x':f).join(',');if(seen.has(key))return;seen.add(key);examined++;
        const checked=evaluateFrets(frets,rule);if(!checked.error)found.push({frets:[...frets],checked});
        return;
      }
      for(const choice of ranges[index]){
        if(choice&&rule.exactCounts&&(usedCounts.get(choice.midi)||0)>=rule.exactCounts.get(choice.midi))continue;
        frets[index]=choice?.fret??null;
        if(choice)usedCounts.set(choice.midi,(usedCounts.get(choice.midi)||0)+1);
        visit(index+1,mask|(choice?bit(choice.midi):0),count+(choice?1:0));
        if(choice){const count=usedCounts.get(choice.midi)-1;if(count)usedCounts.set(choice.midi,count);else usedCounts.delete(choice.midi);}
      }
      frets[index]=null;
    }
    visit(0,0,0);
  }
  found.sort((a,b)=>compareRegion(a.checked.neckDistance,b.checked.neckDistance)||a.checked.score-b.checked.score||a.checked.position-b.checked.position||a.frets.join(',').localeCompare(b.frets.join(',')));
  const examples=diverseExamples(found,{score:row=>row.checked.score,notes:row=>row.checked.notes,distance:row=>row.checked.neckDistance});
  const reason=found.length?'':'Geen greep voldoet aan alle gekozen voorwaarden binnen vier aangrenzende fretposities en vier vingergroepen.'+(rule.fixed.length?` De bronnoten reserveren ${rule.reservedStrings.size} snaren en de begeleiding moet onder ${rule.name(rule.fixedCeiling)} blijven.`:'')+' Maak een voorwaarde ruimer of behoud een andere ligging.';
  return {candidates:examples.slice(0,rule.limit).map(row=>candidateFrom(row.frets,row.checked,rule)),total:found.length,reason,
    coverage:coverageFor(rule,{examined,distinctCandidates:found.length,exampleDiversity:{firstExamples:6,maximumCostGap:2,sameNeckDistance:true,group:'Werkelijk laagste gitaar-pitchklasse en basdragende snaar of snaren.'}})};
}

/** Validate a manual relative-fret diagram against exactly the same music rules. */
export function validateManualHarmonyVoicing(frets,options={}){
  let rule;
  try{
    rule=configRules(options);
    if(!Array.isArray(frets)||frets.length!==6)throw Error('Geef zes snaarposities van laag naar hoog.');
    const normalized=frets.map(f=>f===null||f==='x'||f==='X'?null:f);
    const checked=evaluateFrets(normalized,rule);
    if(checked.error)throw Error(checked.error);
    return {candidate:candidateFrom(normalized,checked,rule),error:'',coverage:coverageFor(rule,{method:'manual-validation',complete:false,enumerationPerformed:false})};
  }catch(error){return {candidate:null,error:error.message,coverage:rule?coverageFor(rule,{method:'manual-validation',complete:false,enumerationPerformed:false}):{complete:false}};}
}
