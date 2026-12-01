const EPS = 1e-7;
const ALLOWED_DIVISIONS = [1, 2, 3, 4, 6, 8];
const MAX_CELLS = 256;
const pitchClass = midi => (midi % 12 + 12) % 12;

export const STRUM_DIVISIONS = Object.freeze([
  [1, 'Kwarten'], [2, 'Achtsten'], [3, 'Achtste triolen'],
  [4, 'Zestienden'], [6, 'Zestiende triolen'], [8, 'Tweeëndertigsten'],
]);

export const STRUM_STROKES = Object.freeze({
  down: {glyph:'↓', label:'Neerslag', technique:'brush-down'},
  up: {glyph:'↑', label:'Opslag', technique:'brush-up'},
  rest: {glyph:'R', label:'Rust · stopt het akkoord'},
  mute: {glyph:'X', label:'Aanslag op alle gedempte snaren', technique:'dead-note'},
  'palm-down': {glyph:'P↓', label:'Palm mute · neerslag', technique:'brush-down'},
  'palm-up': {glyph:'P↑', label:'Palm mute · opslag', technique:'brush-up'},
  bass: {glyph:'B', label:'Basnoot van de greep', technique:'fingerstyle'},
  'bass-fifth': {glyph:'B⁵', label:'Wisselbas · kwint van de grondtoon', technique:'fingerstyle'},
  'roll-down': {glyph:'↧', label:'Arpeggio van lage naar hoge snaren', technique:'arpeggio-up'},
  'roll-up': {glyph:'↥', label:'Arpeggio van hoge naar lage snaren', technique:'arpeggio-down'},
  hold: {glyph:'—', label:'Doorgaan zonder nieuwe aanslag'},
});

export function rhythmSymbol(value) {
  const symbol = String(value ?? '').trim().toUpperCase();
  if (symbol === 'X') return 'mute';
  if (/^(?:R|N\.?\s*C\.?|-)$/.test(symbol)) return 'rest';
  return null;
}

export function validBassStrings(strings) {
  return Array.isArray(strings) && strings.length >= 1 && strings.length <= 6 &&
    new Set(strings).size === strings.length && strings.every(string => Number.isInteger(string) && string >= 1 && string <= 6);
}

const accentable = stroke => !['rest', 'hold'].includes(stroke);
export const strumCell = (stroke, accent = false) => ({stroke,...(accent && accentable(stroke) ? {accent:true} : {})});

export function validStrumming(pattern) {
  return pattern !== null && typeof pattern === 'object' && !Array.isArray(pattern) &&
    ALLOWED_DIVISIONS.includes(pattern.division) && Array.isArray(pattern.cells) && pattern.cells.length >= 1 && pattern.cells.length <= MAX_CELLS &&
    (!Object.hasOwn(pattern,'bassStrings') || validBassStrings(pattern.bassStrings)) &&
    pattern.cells.every(cell => cell !== null && typeof cell === 'object' && !Array.isArray(cell) &&
      Object.hasOwn(STRUM_STROKES,cell.stroke) && (!Object.hasOwn(cell,'accent') || typeof cell.accent === 'boolean' && accentable(cell.stroke)));
}

export function strumCellCount(duration, division) {
  if (!ALLOWED_DIVISIONS.includes(division) || !Number.isFinite(duration) || duration <= 0) throw Error('Kies een geldige verdeling en akkoordduur.');
  return Math.max(1,Math.ceil(duration * division - EPS));
}

export function strumPatternForDuration(pattern, duration) {
  if (pattern == null) return undefined;
  if (!validStrumming(pattern)) throw Error('Het aanslagpatroon bevat ongeldige tellen of bassnaren.');
  const count = strumCellCount(duration, pattern.division);
  if (count > MAX_CELLS) throw Error('Gebruik maximaal 256 stappen per akkoord. Kies een ruimere verdeling of splits het akkoord.');
  const cells = Array.from({length:count},(_,i)=>i < pattern.cells.length ? strumCell(pattern.cells[i].stroke,pattern.cells[i].accent) : strumCell('hold'));
  return {division:pattern.division,cells,...(pattern.bassStrings?{bassStrings:[...pattern.bassStrings]}:{})};
}

/** Partition a chord without repeating its attacks in each new card. */
export function sliceStrumming(pattern, at, duration) {
  if (pattern == null) return undefined;
  const shift = Math.round(at * pattern.division);
  if (Math.abs(shift - at * pattern.division) > EPS) throw Error('De maatgrens valt tussen twee stappen van het aanslagpatroon. Kies een passende onderverdeling.');
  const count = strumCellCount(duration, pattern.division);
  return strumPatternForDuration({...pattern,cells:Array.from({length:count},(_,index)=>pattern.cells[index + shift]??strumCell('hold'))},duration);
}

export const defaultStrumming = (duration, symbol) => strumPatternForDuration({
  division:duration>128?1:2,cells:[strumCell(rhythmSymbol(symbol)??'down')],
},duration);

export function changeStrumDivision(pattern, duration, division) {
  const count = strumCellCount(duration,division);
  if(count>MAX_CELLS)throw Error('Deze verdeling geeft te veel stappen. Kies een ruimere verdeling.');
  const cells = Array.from({length:count},()=>strumCell('hold'));
  for (const [index,cell] of pattern.cells.entries()) {
    if(cell.stroke === 'hold')continue;
    const step = index * division / pattern.division, newIndex = Math.round(step);
    if(Math.abs(newIndex-step)>EPS||newIndex>=count)throw Error('Sommige aanslagen vallen tussen de nieuwe stappen. Wis die eerst of kies een fijnere verdeling.');
    cells[newIndex] = {...cell};
  }
  return {...pattern,division,cells};
}

export function strumSummary(pattern) {
  if(!validStrumming(pattern))return '';
  return pattern.cells.slice(0,8).map(cell=>STRUM_STROKES[cell.stroke].glyph+(cell.accent?'›':'')).join(' ')+(pattern.cells.length>8?' …':'');
}

export function bassStringMatches(notes, strings) {
  if (strings == null) return true;
  const bass = notes.reduce((lowest,note)=>Math.min(lowest,note.midi),Infinity);
  return notes.some(note=>note.midi===bass && strings.includes(note.string??note.str));
}

/** Leading holds on adjacent cards keep the preceding attack sounding. */
export function continueStrum(notes,previousChord,chord,stop){
  const last=notes.at(-1),pattern=chord.strumming;
  if(!last||previousChord?.symbol!==chord.symbol||pattern?.cells?.[0]?.stroke!=='hold'||rhythmSymbol(chord.symbol))return;
  if(Math.abs(last.beat+last.duration-chord.beat)>EPS)return;
  const next=pattern.cells.findIndex(cell=>cell.stroke!=='hold');
  const end=next<0?stop:Math.min(stop,chord.beat+next/pattern.division);
  for(let index=notes.length-1;index>=0;index--){
    const note=notes[index];
    if(Math.abs(note.beat-last.beat)>EPS)break;
    if(Math.abs(note.beat+note.duration-chord.beat)<=EPS)note.duration=end-note.beat;
  }
}

function fifthFor(voicing, open, root, allowed, maxFret) {
  if (!Number.isInteger(root)) return undefined;
  const fifth = pitchClass(root + 7);
  const lowest = Math.min(...voicing.map(note=>note.midi));
  const anchor = voicing.reduce((min,note)=>note.fret>0?Math.min(min,note.fret):min,Infinity);
  const candidates = open.flatMap((midi,index)=>{
    const string = index + 1;
    if (allowed && !allowed.includes(string)) return [];
    return Array.from({length:maxFret + 1},(_,fret)=>({midi:midi+fret,string,fret}));
  }).filter(note=>pitchClass(note.midi)===fifth && (note.fret===0 || !Number.isFinite(anchor) && note.fret<=4 || Math.abs(note.fret-anchor)<=4));
  return candidates.sort((a,b)=>Math.abs(a.midi-lowest)-Math.abs(b.midi-lowest)||Math.abs(a.fret-(anchor===Infinity?0:anchor))-Math.abs(b.fret-(anchor===Infinity?0:anchor))||b.string-a.string)[0];
}

/** Translate attacks to regular authored notes. Playback and export already
 * interpret damped strings, accents, brushes and arpeggios on these notes. */
export function strumChordNotes(voicing, chord, stop, {open,root,maxFret=24,bassStrings}={}) {
  const span = stop-chord.beat, symbol = rhythmSymbol(chord.symbol);
  if (span <= EPS) return [];
  const pattern = chord.strumming == null ? null : strumPatternForDuration(chord.strumming,span);
  if (!pattern && !symbol) return voicing.map(note=>({...note,beat:chord.beat,duration:span}));
  const allowed = pattern?.bassStrings??bassStrings;
  const cells = pattern?.cells??[strumCell(symbol)];
  const division = pattern?.division??1;
  const hits = cells.flatMap((cell,index)=>cell.stroke==='hold'?[]:[{cell,index}]);
  return hits.flatMap(({cell,index},hitIndex)=>{
    const stroke = symbol==='rest' ? 'rest' : symbol==='mute' && cell.stroke!=='rest' ? 'mute' : cell.stroke;
    if (stroke==='rest') return [];
    const beat=chord.beat+index/division, length=Math.min(stop,chord.beat+(hits[hitIndex+1]?.index??Infinity)/division)-beat;
    const sorted = voicing.map(note=>({...note,string:note.string??note.str})).sort((a,b)=>a.midi-b.midi||b.string-a.string);
    let notes=sorted;
    if(stroke==='mute')notes=open.map((midi,i)=>sorted.find(note=>note.string===i+1)??{string:i+1,midi,fret:0});
    if(stroke==='bass')notes=[sorted.find(note=>!allowed||allowed.includes(note.string))].filter(Boolean);
    if(stroke==='bass-fifth')notes=[fifthFor(sorted,open,root,allowed,maxFret)].filter(Boolean);
    if(!notes.length)throw Error(stroke==='bass-fifth'?'Geen kwint bereikbaar op de gekozen bassnaren bij deze greep.':'Geen speelbare aanslag op de gekozen snaren.');
    const techniques = [STRUM_STROKES[stroke].technique];
    if(stroke.startsWith('palm'))techniques.push('palm-mute');
    if(stroke==='mute')techniques.push('brush-down');
    return notes.map(note=>({...note,beat,duration:length,
      expression:{techniques,...(cell.accent?{articulations:['accent']}: {})}}));
  });
}
