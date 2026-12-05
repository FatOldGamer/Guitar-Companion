import sourcePresets from './sound-presets.json' with {type:'json'};
import {RECORDING_BANKS} from './recording-library.mjs';
import {melodicNotationTypes,notationMusicXmlSounds,percussionNotationTypes} from './notation-instrument-data.mjs';

const families=[
  ['Piano en toetsen',['Akoestische piano','Heldere piano','Elektrische vleugel','Honky-tonkpiano','Elektrische piano','Elektrische piano 2','Klavecimbel','Clavinet']],
  ['Gestemd slagwerk',['Celesta','Klokkenspel','Speeldoos','Vibrafoon','Marimba','Xylofoon','Buisklokken','Dulcimer']],
  ['Orgel en accordeon',['Toonwielorgel','Slagorgel','Rockorgel','Kerkorgel','Rietorgel','Accordeon','Mondharmonica','Tango-accordeon']],
  ['Gitaar',['Klassieke gitaar','Akoestische gitaar','Jazzgitaar','Schone elektrische gitaar','Gedempte gitaar','Overstuurde gitaar','Distortiongitaar','Gitaarflageoletten']],
  ['Bas',['Contrabas pizzicato','Elektrische bas','Elektrische bas plectrum','Fretloze bas','Slapbas','Slapbas 2','Synthbas','Synthbas 2']],
  ['Strijkers',['Viool','Altviool','Cello','Contrabas arco','Tremolostrijkers','Pizzicatostrijkers','Orkestharp','Pauken']],
  ['Ensembles en stemmen',['Strijkersensemble','Strijkersensemble 2','Synthstrijkers','Synthstrijkers 2','Koor aah','Stem ooh','Synthstem','Orkestaccent']],
  ['Koperblazers',['Trompet','Trombone','Tuba','Gedempte trompet','Hoorn','Koperensemble','Synthkoper','Synthkoper 2']],
  ['Saxofoon en houtblazers',['Sopraansaxofoon','Altsaxofoon','Tenorsaxofoon','Baritonsaxofoon','Hobo','Althobo','Fagot','Klarinet']],
  ['Fluiten',['Piccolo','Dwarsfluit','Blokfluit','Panfluit','Flesfluit','Shakuhachi','Fluittoon','Ocarina']],
  ['Synthsoloklanken',['Blokgolf','Zaagtand','Calliope','Chiff','Charang','Solostem','Kwinten','Bas en lead']],
  ['Synthachtergronden',['New age','Warm','Polysynth','Koor','Strijkklank','Metaalklank','Halo','Sweep']],
  ['Klankeffecten',['Regen','Soundtrack','Kristal','Atmosfeer','Helderheid','Goblinklank','Echo','Sciencefiction']],
  ['Wereldinstrumenten',['Sitar','Banjo','Shamisen','Koto','Kalimba','Doedelzak','Fiddle','Shanai']],
  ['Slagwerkklanken',['Belletjes','Agogo','Steeldrums','Woodblock','Taiko','Melodische tom','Synthdrum','Omgekeerd bekken']],
  ['Omgeving en effecten',['Gitaarvingergeluid','Ademgeluid','Zee','Vogel','Telefoon','Helikopter','Applaus','Pistoolschot']],
];

export const INSTRUMENTS=Object.freeze(families.flatMap(([family,names],group)=>names.map((name,index)=>Object.freeze({program:group*8+index,name,family}))));
export const INSTRUMENT_FAMILIES=Object.freeze(families.map(([name])=>name));
export function playbackInstrument(program=24){
  if(!Number.isInteger(program)||program<0||program>127)throw Error('Kies een instrument uit de klankenbibliotheek.');
  return INSTRUMENTS[program];
}

export const CLEFS=Object.freeze(['treble','bass','alto','tenor','percussion']);
const DEFAULT_GUITAR_TUNING=Object.freeze([40,45,50,55,59,64]);
const DEFAULT_BASS_TUNING=Object.freeze([28,33,38,43]);
const defaultClef=program=>program===41?'alto':[32,33,34,35,36,37,38,39,42,43,47,57,58,70].includes(program)?'bass':'treble';
const defaultKind=program=>program>=24&&program<=31?'guitar':program>=32&&program<=39?'bass':'other';
const banksById=new Map(RECORDING_BANKS.map(bank=>[bank.id,bank]));
const defaultBanks=new Map(RECORDING_BANKS.filter(bank=>bank.defaultFor!==undefined).map(bank=>[bank.defaultFor,bank]));
const pizzicatoBass=banksById.get('double-bass-pizzicato');
if(pizzicatoBass&&!defaultBanks.has(32))defaultBanks.set(32,pizzicatoBass);
const gmAliases={
  0:['piano','grand piano','vleugel','concert grand','pianoforte'],1:['upright piano','staande piano'],
  2:['electric grand piano','cp80'],3:['honky tonk piano'],4:['electric piano','rhodes','wurlitzer','e piano'],
  5:['fm piano','dx piano'],6:['harpsichord','cembalo'],7:['clavinet'],8:['celesta','celeste'],
  9:['glockenspiel','orchestral bells','bells'],10:['music box'],11:['vibraphone','vibes'],13:['xylophone'],
  14:['tubular bells','orchestral chimes'],15:['dulcimer'],16:['drawbar organ','hammond'],19:['pipe organ','church organ'],
  21:['accordion','accordéon'],22:['harmonica','mouth organ'],23:['bandoneon'],24:['guitar','gitaar','guitare','gitarre','guitarra'],
  25:['steel guitar','steel string acoustic','acoustic guitar','akoestische gitaar'],
  26:['jazz electric guitar','jazz guitar','elektrische jazzgitaar'],27:['electric guitar','clean electric guitar','elektrische gitaar','clean guitar'],
  28:['muted electric guitar','muted guitar'],29:['overdriven guitar','overdrive guitar','overdriven electric guitar','overdrive gitaar'],
  30:['distortion guitar','distorted guitar','distorted electric guitar'],31:['guitar harmonics'],
  32:['acoustic bass','pizzicato bass','contrabas pizz'],33:['electric bass','bass guitar','basgitaar','electric bass finger','fingered bass'],
  34:['electric bass pick','picked bass'],35:['fretless bass'],36:['slap bass'],
  40:['violin','violino','violon'],41:['viola','bratsche'],42:['violoncello','violoncelle'],
  43:['double bass','string bass','contrabass','contrabas','upright bass','contrebasse','kontrabass','contrabasso'],
  46:['harp','concert harp','pedal harp','pedaalharp'],47:['timpani','kettledrum','keteltrom'],
  59:['muted trumpet','trumpet muted','sourdine trumpet'],60:['horn in eb','horn in es'],61:['brass section'],68:['oboe','haubois','hautbois'],
  70:['bassoon','basson','fagott'],73:['flute','fluit','flute in c','concert flute'],74:['recorder','soprano recorder','sopraanblokfluit'],
  75:['pan flute','panpipes'],80:['synth lead','square lead','lead 1 (square)','square wave','synthesizer','synthesizer blokgolf'],
  105:['banjo'],109:['bagpipes','bagpipe','doedelzak'],
  114:['steel drum','steel pan','steelpan'],115:['woodblock effect'],116:['taiko drum'],
};

function notationType(id,name,program,aliases,options={}){
  const {percussion=false,...rest}=options,bank=banksById.get(id)??(id.startsWith('gm:')?defaultBanks.get(program):undefined);
  return Object.freeze({id,name,program,percussion,
    family:percussion?'Ongestemd slagwerk':INSTRUMENTS[program].family,instrument:percussion?'drums':defaultKind(program),
    clef:percussion?'percussion':defaultClef(program),recorded:Boolean(bank),
    ...(bank?{presetId:'gc:'+bank.id}:{}),...rest,aliases:Object.freeze(aliases)});
}

export const NOTATION_INSTRUMENTS=Object.freeze([
  ...INSTRUMENTS.map(({name,program})=>notationType('gm:'+program,name,program,gmAliases[program]??[],
    program===0?{staves:2}:program===43?{writtenOctaveShift:12}:{})),
  notationType('drum-kit','Drumstel',0,['drums','drumkit','drum set','drum kit','drumset','percussion','batterie','slagwerk'],
    {percussion:true,defaultDrumPitch:38,presetId:'0:0:0:1',recorded:true}),
  ...melodicNotationTypes.map(([id,name,program,aliases,options])=>notationType(id,name,program,aliases,options)),
  ...percussionNotationTypes.map(([id,name,defaultDrumPitch,aliases])=>notationType(id,name,0,aliases,
    {percussion:true,defaultDrumPitch})),
]);
const notationById=new Map(NOTATION_INSTRUMENTS.map(type=>[type.id,type]));
export const notationInstrument=id=>notationById.get(id);
export const notationInstrumentSound=id=>Object.hasOwn(notationMusicXmlSounds,id)?notationMusicXmlSounds[id]:undefined;

function nameKey(name){
  return String(name??'').toLowerCase().normalize('NFKD').replace(/\p{Diacritic}/gu,'').replaceAll('đ','d')
    .replaceAll('♭','b').replaceAll('♯','#').replace(/['’]/g,'').replace(/[^a-z0-9#]+/g,' ').trim()
    .replace(/^\d+(?:st|nd|rd|th)?\s+/,'').replace(/\s+\d+\s*$/,'');
}
const notationByName=new Map();
for(const type of NOTATION_INSTRUMENTS)for(const name of [type.name,...type.aliases])notationByName.set(nameKey(name),type);
for(const type of NOTATION_INSTRUMENTS)for(const alias of banksById.get(type.id)?.aliases??[]){
  const key=nameKey(alias);if(!notationByName.has(key))notationByName.set(key,type);
}
export function notationInstrumentFromName(name){
  const key=nameKey(name).replace(/\b([a-g]) flat\b/g,'$1b').replace(/\b([a-g]) sharp\b/g,'$1#');
  return notationByName.get(key)??notationByName.get(key.replace(/\s+([a-g]b?)$/,' in $1'))??
    notationByName.get(nameKey(String(name??'').replace(/\([^)]*\)\s*$/,'')));
}
export function instrumentProgramFromName(name){return notationInstrumentFromName(name)?.program;}

const notationBySound=new Map(Object.entries(notationMusicXmlSounds).map(([id,sound])=>[sound,notationInstrument(id)]));
notationBySound.set('pluck.ukulele',notationInstrument('ukulele-tenor'));
notationBySound.set('brass.trumpet',notationInstrument('trumpet-bb'));
notationBySound.set('brass.trombone',notationInstrument('tenor-trombone'));
notationBySound.set('wind.reed.clarinet',notationInstrument('clarinet-bb'));
notationBySound.set('wind.pipes.bagpipes',notationInstrument('gm:109'));
const genericInstrumentLabels=new Set(['trumpet','trompet','tpt','trombone','tbn','clarinet','klarinet']);
function instrumentNameChoice(instrumentName,partName){
  const listed=notationInstrumentFromName(instrumentName),part=notationInstrumentFromName(partName);
  if(!listed)return part;
  const sameProgram=part?.program===listed.program&&part?.percussion===listed.percussion;
  return sameProgram&&(listed.id.startsWith('gm:')||genericInstrumentLabels.has(nameKey(instrumentName)))?part:listed;
}
export function notationInstrumentFromMusicXml({instrumentName,partName,sound,program,percussion=false}){
  const named=instrumentNameChoice(instrumentName,partName);
  const described=notationBySound.get(sound?.toLowerCase().trim());
  if(described&&(!percussion||described.percussion)){
    return named&&(notationInstrumentSound(named.id)===notationInstrumentSound(described.id)||
      described.id.startsWith('gm:')&&described.program===named.program)?named:described;
  }
  if(named&&(!percussion||named.percussion)&&(program===undefined||named.program===program||named.percussion&&percussion))return named;
}
export function normalizeClef(value,{line,percussion=false,program=0}={}){
  if(percussion)return 'percussion';
  if(CLEFS.includes(value))return value;
  if(value==='F')return 'bass';if(value==='C')return Number(line)===4?'tenor':'alto';if(value==='G'||value==='TAB')return 'treble';
  return defaultClef(program);
}
/** Program numbers are zero-based GM; channel 9 is the tenth MIDI channel.
 * Instrument identity is separate from the chosen practice synthesizer sound. */
export function instrumentDefinition(part={},settings={}){
  const type=notationInstrument(part.instrumentType);
  const percussion=part.instrument==='drums'||part.percussion===true||part.channel===9||Boolean(type?.percussion);
  const program=part.program??part.midiProgram??type?.program??(part.instrument==='guitar'?24:part.instrument==='bass'?33:instrumentProgramFromName(part.name)??0);
  if(!Number.isInteger(program)||program<0||program>127)throw Error('Kies een GM-instrument van 0 tot en met 127.');
  const kind=type?.instrument??part.instrument??'other',preferredTuning=Array.isArray(part.tuning)?part.tuning:type?.tuning;
  const tuning=preferredTuning?[...preferredTuning]:kind==='guitar'?[...DEFAULT_GUITAR_TUNING]:kind==='bass'?[...DEFAULT_BASS_TUNING]:[];
  const guitarCapable=!percussion&&kind==='guitar'&&tuning.length===6;
  const tabCapable=!percussion&&tuning.length>=1&&tuning.length<=12&&tuning.every(n=>Number.isInteger(n)&&n>=0&&n<=127);
  const clef=normalizeClef(settings.clef??part.clef??type?.clef,{line:settings.clefLine??part.clefLine,percussion,program});
  const [clefSign,clefLine]=({treble:['G',2],bass:['F',4],alto:['C',3],tenor:['C',4],percussion:['percussion',2]})[clef];
  const writtenOctaveShift=percussion?0:settings.writtenOctaveShift??part.writtenOctaveShift??type?.writtenOctaveShift??(kind==='guitar'?12:0);
  if(!Number.isInteger(writtenOctaveShift)||writtenOctaveShift%12||Math.abs(writtenOctaveShift)>24)throw Error('Kies een geschreven octaafverschuiving van -24, -12, 0, 12 of 24.');
  return {instrument:percussion?'drums':kind,program,percussion,channel:percussion?9:0,clef,clefSign,clefLine,writtenOctaveShift,
    stringCount:tuning.length,tuning,tabCapable,guitarCapable,name:part.name||type?.name||playbackInstrument(program).name,
    ...(type?{instrumentType:type.id,recordingPreset:type.presetId,defaultDrumPitch:part.defaultDrumPitch??type.defaultDrumPitch}:{})};
}

export function createInstrumentPart({id,name,program,instrumentType,instrument,percussion=false,clef,tuning,measures,notes=[],chords=[],...extra}={}){
  if(typeof id!=='string'||!id.trim())throw Error('Geef de partij een eigen identificatie.');
  const type=notationInstrument(instrumentType);
  if(instrumentType!==undefined&&!type)throw Error('Kies een bestaand instrumenttype.');
  program=type?.program??program??24;
  const kind=type?.instrument??(percussion||instrument==='drums'?'drums':instrument??defaultKind(program));
  tuning??=type?.tuning;
  const part={...definedNotationDefaults(type),...structuredClone(extra),id,name:name||type?.name||playbackInstrument(program).name,instrument:kind,program,
    ...(type?{instrumentType:type.id}:{}),percussion:kind==='drums',channel:kind==='drums'?9:0,
    notes:structuredClone(notes),chords:structuredClone(chords),composed:true,...(measures?{measures:structuredClone(measures)}:{}),
    ...(tuning?{tuning:[...tuning]}:kind==='guitar'?{tuning:[...DEFAULT_GUITAR_TUNING]}:kind==='bass'?{tuning:[...DEFAULT_BASS_TUNING]}:{})};
  const definition=instrumentDefinition({...part,...(clef?{clef}:{})});part.clef=definition.clef;part.clefLine=definition.clefLine;
  return part;
}

function definedNotationDefaults(type){
  return Object.fromEntries(['staves','defaultDrumPitch','notationTransposition','writtenOctaveShift']
    .filter(field=>type?.[field]!==undefined).map(field=>[field,type[field]]));
}

export function instrumentTypeForPart(part={}){
  const explicit=notationInstrument(part.instrumentType);if(explicit)return explicit;
  const definition=instrumentDefinition(part),named=notationInstrumentFromName(part.name);
  if(named&&named.percussion===definition.percussion&&named.program===definition.program&&named.instrument===definition.instrument)return named;
  return notationInstrument(definition.percussion?'drum-kit':'gm:'+definition.program);
}

export function instrumentPlaybackPreset(part={}){
  const definition=instrumentDefinition(part);
  if(definition.recordingPreset)return definition.recordingPreset;
  if(definition.instrumentType&&!definition.instrumentType.startsWith('gm:'))return 'gc:'+definition.instrumentType;
  return definition.percussion?PLAYBACK_PRESETS.find(p=>p.isDrum)?.id??'128:0:0:1':definition.program;
}

export const PLAYBACK_PRESETS=Object.freeze(sourcePresets.map(preset=>Object.freeze({...preset,
  family:preset.isDrum?'Drumstellen en slagwerk':INSTRUMENTS[preset.program].family,
  label:preset.isDrum?`Drumstel · ${preset.name}`:preset.bankMSB===0&&preset.bankLSB===0?INSTRUMENTS[preset.program].name:`${INSTRUMENTS[preset.program].name} · ${preset.name}`,
})));
const presetsById=new Map(PLAYBACK_PRESETS.map(preset=>[preset.id,preset]));
export const RECORDED_PRESETS=Object.freeze(RECORDING_BANKS.map(bank=>Object.freeze({
  id:`gc:${bank.id}`, program:bank.program, name:bank.name, label:bank.name,
  family:bank.family, bankMSB:0, bankLSB:0, isDrum:bank.isDrum===true, recorded:true,
})));
for(const preset of RECORDED_PRESETS)presetsById.set(preset.id,preset);

export function playbackPreset(value=24){
  const id=Number.isInteger(value)?`0:0:${playbackInstrument(value).program}:0`:value;
  // Keep projects saved with the old recorded Harmon choice playable.
  const preset=presetsById.get(id==='gc:trumpet:harmon'?'0:0:59:0':id);
  if(preset)return preset;
  if(typeof id==='string'&&id.startsWith('ms-basic:')){
    const generic=presetsById.get(id.slice('ms-basic:'.length));
    if(generic&&!generic.recorded)return {...generic,id,generic:true,label:`${generic.label} · MS Basic`};
  }
  if(typeof id==='string'&&/^gc:[a-z0-9][a-z0-9-]{0,99}$/.test(id)){
    const name=id.slice(3).replaceAll('-',' ');
    return {id,name,label:name,unavailable:true};
  }
  throw Error('Kies een bestaande instrumentklank uit de bibliotheek.');
}

export const SOUND_LIBRARY=Object.freeze({name:'MS Basic',source:'MuseScore Studio 4.6.5',license:'MIT',
  synthesizer:'SpessaSynth 4.4.0',synthesizerLicense:'Apache-2.0',programs:128,presets:PLAYBACK_PRESETS.length,
  sha256:'5ea2375e8bd7d8e71def1036978c1621e85b66934169b6a2744b27b9b3c2d99c'});
