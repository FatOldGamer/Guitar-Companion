import sourcePresets from './sound-presets.json' with {type:'json'};
import {RECORDING_BANKS} from './recording-library.mjs';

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

const importInstrumentNames=new Map([
  [8,/^(celesta)$/], [9,/^(glockenspiel|klokkenspel)$/], [11,/^(vibraphone|vibrafoon)$/], [12,/^marimba$/], [13,/^(xylophone|xylofoon)$/],
  [40,/^(violin|viool)$/], [41,/^(viola|altviool)$/], [42,/^(cello|violoncello)$/], [43,/^(double bass|string bass|contrabass|contrabas|upright bass)$/],
  [46,/^(harp|orkestharp)$/], [47,/^(timpani|pauken|kettledrum)$/],
  [56,/^(?:(?:c|bb|bes) )?(?:trumpet|trompet|tpt)(?: in (?:c|bb|bes))?$/],
  [57,/^(?:(?:tenor|bass|bas|b) )?(?:trombone|tbn)$/], [58,/^tuba$/], [60,/^(french horn|hoorn|horn in (?:f|eb|es))$/],
  [64,/^(soprano saxophone|sopraansaxofoon)$/], [65,/^(alto saxophone|alto sax|altsaxofoon|altsax)$/],
  [66,/^(tenor saxophone|tenor sax|tenorsaxofoon|tenorsax)$/], [67,/^(baritone saxophone|baritone sax|baritonsaxofoon|baritonsax)$/],
  [68,/^(oboe|hobo)$/], [69,/^(english horn|cor anglais|althobo)$/], [70,/^(bassoon|fagot)$/],
  [71,/^(?:bass )?(?:clarinet|klarinet)(?: in (?:a|bb|bes))?$/],
  [72,/^piccolo$/], [73,/^(flute|dwarsfluit)$/], [74,/^(recorder|blokfluit)$/],
]);

export function instrumentProgramFromName(name){
  const label=String(name??'').toLowerCase().replaceAll('♭','b').replace(/\([^)]*\)\s*$/,'').replace(/[.]/g,' ')
    .replace(/^\s*\d+(?:st|nd|rd|th)?\s+/,'').replace(/\s+\d+\s*$/,'').replace(/\s+/g,' ').trim();
  for(const [program,pattern] of importInstrumentNames)if(pattern.test(label))return program;
}

export const CLEFS=Object.freeze(['treble','bass','alto','tenor','percussion']);
const DEFAULT_GUITAR_TUNING=Object.freeze([40,45,50,55,59,64]);
const DEFAULT_BASS_TUNING=Object.freeze([28,33,38,43]);
const defaultClef=program=>program===41?'alto':[32,33,34,35,36,37,38,39,42,43,47,57,58,70].includes(program)?'bass':'treble';
export function normalizeClef(value,{line,percussion=false,program=0}={}){
  if(percussion)return 'percussion';
  if(CLEFS.includes(value))return value;
  if(value==='F')return 'bass';if(value==='C')return Number(line)===4?'tenor':'alto';if(value==='G'||value==='TAB')return 'treble';
  return defaultClef(program);
}
/** Program numbers are zero-based GM; channel 9 is the tenth MIDI channel.
 * Instrument identity is separate from the chosen practice synthesizer sound. */
export function instrumentDefinition(part={},settings={}){
  const percussion=part.instrument==='drums'||part.percussion===true||part.channel===9;
  const program=part.program??part.midiProgram??(part.instrument==='guitar'?24:part.instrument==='bass'?33:instrumentProgramFromName(part.name)??0);
  if(!Number.isInteger(program)||program<0||program>127)throw Error('Kies een GM-instrument van 0 tot en met 127.');
  const tuning=Array.isArray(part.tuning)?[...part.tuning]:part.instrument==='guitar'?[...DEFAULT_GUITAR_TUNING]:part.instrument==='bass'?[...DEFAULT_BASS_TUNING]:[];
  const guitarCapable=!percussion&&part.instrument==='guitar'&&tuning.length===6;
  const tabCapable=!percussion&&tuning.length>=1&&tuning.length<=12&&tuning.every(n=>Number.isInteger(n)&&n>=0&&n<=127);
  const clef=normalizeClef(settings.clef??part.clef,{line:settings.clefLine??part.clefLine,percussion,program});
  const [clefSign,clefLine]=({treble:['G',2],bass:['F',4],alto:['C',3],tenor:['C',4],percussion:['percussion',2]})[clef];
  const writtenOctaveShift=percussion?0:settings.writtenOctaveShift??part.writtenOctaveShift??(part.instrument==='guitar'?12:0);
  if(!Number.isInteger(writtenOctaveShift)||writtenOctaveShift%12||Math.abs(writtenOctaveShift)>24)throw Error('Kies een geschreven octaafverschuiving van -24, -12, 0, 12 of 24.');
  return {instrument:percussion?'drums':part.instrument??'other',program,percussion,channel:percussion?9:0,clef,clefSign,clefLine,writtenOctaveShift,
    stringCount:tuning.length,tuning,tabCapable,guitarCapable,name:part.name||playbackInstrument(program).name};
}

export function createInstrumentPart({id,name,program=24,instrument,percussion=false,clef,tuning,measures,notes=[],chords=[],...extra}={}){
  if(typeof id!=='string'||!id.trim())throw Error('Geef de partij een eigen identificatie.');
  const kind=percussion||instrument==='drums'?'drums':instrument??(program>=24&&program<=31?'guitar':program>=32&&program<=39?'bass':'other');
  const part={...structuredClone(extra),id,name:name||playbackInstrument(program).name,instrument:kind,program,percussion:kind==='drums',channel:kind==='drums'?9:0,
    notes:structuredClone(notes),chords:structuredClone(chords),composed:true,...(measures?{measures:structuredClone(measures)}:{}),
    ...(tuning?{tuning:[...tuning]}:kind==='guitar'?{tuning:[...DEFAULT_GUITAR_TUNING]}:kind==='bass'?{tuning:[...DEFAULT_BASS_TUNING]}:{})};
  const definition=instrumentDefinition({...part,...(clef?{clef}:{})});part.clef=definition.clef;part.clefLine=definition.clefLine;
  return part;
}

export function instrumentPlaybackPreset(part={}){
  const definition=instrumentDefinition(part);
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
  if(!preset)throw Error('Kies een bestaande instrumentklank uit de bibliotheek.');
  return preset;
}

export const SOUND_LIBRARY=Object.freeze({name:'MS Basic',source:'MuseScore Studio 4.6.5',license:'MIT',
  synthesizer:'SpessaSynth 4.4.0',synthesizerLicense:'Apache-2.0',programs:128,presets:PLAYBACK_PRESETS.length,
  sha256:'5ea2375e8bd7d8e71def1036978c1621e85b66934169b6a2744b27b9b3c2d99c'});
