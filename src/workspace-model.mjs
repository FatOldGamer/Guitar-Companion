import { parseChord } from './arrangement.mjs';
import { parseChordText } from './sources.mjs';

export {effectiveChordPreferences,mixedChordPreferences,updateChordPreferences} from './harmony-preferences.mjs';
const EPS = 1e-7;

/** A selection has one inclusive written-measure range, regardless of its tool. */
export function normalizeSelection(selection, measureCount) {
  if (!selection || !Number.isInteger(measureCount) || measureCount < 1 ||
    !Number.isInteger(selection.first) || selection.first < 0 || selection.first >= measureCount) return null;
  const end = selection.last ?? selection.first;
  if (!Number.isInteger(end) || end < 0 || end >= measureCount) return null;
  const first = Math.min(selection.first,end), last = Math.max(selection.first,end);
  const anchor = selection.anchor ?? selection.first;
  const kind = ['measure','note','rest','chord','text','clef','line','page'].includes(selection.kind) ? selection.kind : 'measure';
  if(kind==='clef'&&(!Number.isInteger(selection.staff)||selection.staff<1||!Number.isFinite(selection.beat)||selection.beat<0))return null;
  if(kind==='rest'&&typeof selection.restId!=='string')return null;
  return {
    kind,first,last,anchor:Number.isInteger(anchor) && anchor >= 0 && anchor < measureCount ? anchor : first,
    ...(kind === 'chord' ? {chordBeats:[...new Set((selection.chordBeats ?? []).filter(beat=>Number.isFinite(beat) && beat >= 0))].sort((a,b)=>a-b)} : {}),
    ...(kind === 'text' ? {textMeasures:[...new Set((selection.textMeasures ?? []).filter(index=>Number.isInteger(index)&&index>=first&&index<=last))]} : {}),
    ...(kind === 'clef' ? {staff:selection.staff,beat:selection.beat} : {}),
    ...(kind === 'rest' ? {restId:selection.restId} : {}),
    ...(Number.isInteger(selection.page) && selection.page > 0 ? {page:selection.page} : {}),
  };
}

export function extendSelection(selection, index, measureCount, kind = 'measure') {
  const current = normalizeSelection(selection,measureCount);
  return normalizeSelection({kind,first:current?.anchor ?? index,last:index,anchor:current?.anchor ?? index},measureCount);
}

export function getSelectionSummary({measures = [], selection, chords = []} = {}) {
  const chosen = normalizeSelection(selection,measures.length);
  if (!chosen) return {kind:'none',first:null,last:null,measureCount:0,chordCount:0,chordBeats:[],label:'Geen selectie'};
  const firstBar = measures[chosen.first], lastBar = measures[chosen.last];
  const available = chords.filter(chord=>chord.beat >= firstBar.start-EPS && chord.beat < lastBar.start+lastBar.length-EPS);
  const beats = ['note','rest','text','clef'].includes(chosen.kind) ? [] : chosen.kind === 'chord' ? available.filter(chord=>chosen.chordBeats.includes(chord.beat)).map(chord=>chord.beat) : available.map(chord=>chord.beat);
  const chordBeats = [...new Set(beats)].sort((a,b)=>a-b);
  const firstLabel = String(firstBar.label ?? chosen.first+1), lastLabel = String(lastBar.label ?? chosen.last+1);
  const rangeLabel = chosen.first === chosen.last ? `Maat ${firstLabel}` : `Maten ${firstLabel}–${lastLabel}`;
  const label = chosen.kind === 'chord' ? `${chordBeats.length} ${chordBeats.length === 1 ? 'akkoord' : 'akkoorden'} · ${rangeLabel.toLowerCase()}` :
    chosen.kind === 'clef' ? `Sleutelwissel · balk ${chosen.staff} · ${rangeLabel.toLowerCase()} · tel ${Number((1+(chosen.beat-firstBar.start)*firstBar.denominator/4).toFixed(7))}` :
    chosen.kind === 'text' ? `${chosen.textMeasures.length} ${chosen.textMeasures.length===1?'tekst':'teksten'} · ${rangeLabel.toLowerCase()}` :
    chosen.kind === 'line' ? `Regel · ${rangeLabel.toLowerCase()}` :
    chosen.kind === 'page' && chosen.page ? `Pagina ${chosen.page} · ${rangeLabel.toLowerCase()}` : rangeLabel;
  return {...chosen,firstLabel,lastLabel,measureCount:chosen.last-chosen.first+1,chordBeats,chordCount:chordBeats.length,label};
}

// A tie keeps the current editing mode, with a stable default on an empty sheet.
export function dominantSheetSelection(candidates,preferred){
  const groups=Object.entries(candidates).map(([kind,values])=>({kind,values:[...new Set(values)]}));
  const largest=Math.max(0,...groups.map(group=>group.values.length));
  if(!largest)return null;
  return groups.find(group=>group.kind===preferred&&group.values.length===largest)??groups.find(group=>group.values.length===largest);
}

export function itemPracticeRange({measures,items,kind}){
  if(!['note','chord'].includes(kind)||!items.length)return null;
  const start=items.reduce((first,item)=>Math.min(first,item.beat),Infinity);
  if(items.length===1)return {start,tail:true,automaticLoop:false};
  const last=measures.at(-1),scoreEnd=last.start+last.length;
  const end=items.reduce((latest,item)=>Math.max(latest,kind==='note'?item.beat+item.duration:item.end??scoreEnd),start);
  return {start,end:Math.min(end,scoreEnd),tail:false,automaticLoop:true};
}

const isSilence = symbol => /^(?:N\.?C\.?|-)$/i.test(symbol);
const chordTokens = cell => String(cell ?? '').trim().split(/\s+/).filter(Boolean);

export function validateChordCells(cells) {
  if (!Array.isArray(cells) || cells.length > 1500) {
    return {valid:false,cells:[],errors:[{index:null,symbol:'',message:'Gebruik een schema van maximaal 1.500 maten.'}]};
  }
  const normalized = [], errors = [];
  if (!cells.length) errors.push({index:null,symbol:'',message:'Voeg een maat toe.'});
  for (const [index,cell] of cells.entries()) {
    const tokens = chordTokens(cell).map(symbol=>isSilence(symbol) ? 'N.C.' : symbol);
    normalized.push(tokens.join(' '));
    if (!tokens.length) errors.push({index,symbol:'',message:`Vul maat ${index+1} in of kies N.C. voor een stille maat.`});
    for (const symbol of tokens) if (!isSilence(symbol) && !parseChord(symbol)) {
      errors.push({index,symbol,message:`Maat ${index+1}: ‘${symbol}’ is geen herkenbaar akkoord.`});
    }
  }
  return {valid:errors.length === 0,cells:normalized,errors};
}

/** This converter is for a new chord grid. Import full scores through the importer. */
export function chordCellsFromText(text) {
  const score = parseChordText(text);
  const first = score.measures[0];
  if (score.measures.some(bar=>bar.numerator !== first.numerator || bar.denominator !== first.denominator || bar.repeatStart || bar.repeatEnd) ||
    score.tempoMap.some(change=>change.beat > 0)) {
    throw new Error('Open dit stuk als muziekbestand om de herhalingen, maatsoorten en tempowisselingen te behouden.');
  }
  const chords = score.parts[0].chords;
  const cells = score.measures.map(bar=>chords.filter(chord=>chord.beat >= bar.start-EPS && chord.beat < bar.start+bar.length-EPS).map(chord=>chord.symbol).join(' '));
  const validated = validateChordCells(cells);
  if (!validated.valid) throw new Error(validated.errors[0].message);
  return {cells:validated.cells,metadata:{title:score.title,artist:score.artist ?? '',composer:score.composer ?? '',
    key:`${score.key}${score.mode === 'minor' ? 'm' : ''}`,tempo:score.tempo,meter:[first.numerator,first.denominator]}};
}

function cellIndex(cells,index,end = false) {
  if (!Array.isArray(cells) || !Number.isInteger(index) || index < 0 || index > cells.length-Number(!end)) throw new Error('Kies een bestaande maat.');
}

export function addChordCell(cells,index = cells.length,text = '') {
  cellIndex(cells,index,true);
  if (cells.length >= 1500) throw new Error('Gebruik maximaal 1.500 maten.');
  return [...cells.slice(0,index),text,...cells.slice(index)];
}

export function removeChordCell(cells,index) {
  cellIndex(cells,index);
  return [...cells.slice(0,index),...cells.slice(index+1)];
}

/** The destination is the final zero-based position of the moved bar. */
export function moveChordCell(cells,from,to) {
  cellIndex(cells,from);
  cellIndex(cells,to);
  const moved = [...cells];
  const [cell] = moved.splice(from,1);
  moved.splice(to,0,cell);
  return moved;
}

export function chordCellsToChordPro(cells,metadata = {}) {
  const validated = validateChordCells(cells);
  if (!validated.valid) throw new Error(validated.errors[0].message);
  const tempo = metadata.tempo === undefined ? 90 : Number(metadata.tempo);
  const meter = metadata.meter ?? [4,4];
  if (!Number.isFinite(tempo) || tempo < 15 || tempo > 1000) throw new Error('Kies een tempo tussen 15 en 1.000 BPM.');
  if (!Array.isArray(meter) || !Number.isInteger(meter[0]) || meter[0] < 1 || meter[0] > 64 || ![1,2,4,8,16,32,64].includes(meter[1])) {
    throw new Error('Kies een geldige maatsoort.');
  }
  const key = metadata.key ?? 'C';
  if (!/^[A-G][#b]?(?:m)?$/.test(key)) throw new Error('Kies een geldige toonsoort.');
  const clean = value => String(value ?? '').replace(/[{}\r\n]/g,' ').trim().slice(0,240);
  const headers = [`{title: ${clean(metadata.title) || 'Eigen akkoorden'}}`,...['artist','composer'].filter(name=>clean(metadata[name])).map(name=>`{${name}: ${clean(metadata[name])}}`),
    `{key: ${key}}`,`{tempo: ${tempo}}`,`{time: ${meter.join('/')}}`];
  return [...headers,`| ${validated.cells.join(' | ')} |`].join('\n');
}

export function validateTempoRows(rows,measureCount) {
  const errors = [], normalized = [];
  if (!Number.isInteger(measureCount) || measureCount < 1) return {valid:false,rows:[],errors:[{index:null,message:'Kies eerst een muziekstuk met maten.'}]};
  if (!Array.isArray(rows) || rows.length > 64) return {valid:false,rows:[],errors:[{index:null,message:'Gebruik maximaal 64 tempowisselingen.'}]};
  const seen = new Set();
  for (const [index,row] of rows.entries()) {
    const measure = Number(row?.measure), bpm = Number(row?.bpm);
    if (!Number.isInteger(measure) || measure < 1 || measure > measureCount) errors.push({index,field:'measure',message:'Kies een bestaande maat.'});
    if (!Number.isFinite(bpm) || bpm < 15 || bpm > 1000) errors.push({index,field:'bpm',message:'Kies een tempo tussen 15 en 1.000 BPM.'});
    if (seen.has(measure)) errors.push({index,field:'measure',message:'Kies één tempo per maat.'});
    seen.add(measure);
    const transition = row?.transition;
    const point = {measure,bpm};
    if (transition === 'step' || transition === 'linear') point.transition = transition;
    if (transition === 'linear' && Number.isFinite(row.beforeBpm) && row.beforeBpm >= 15 && row.beforeBpm <= 1000) point.beforeBpm = row.beforeBpm;
    normalized.push(point);
  }
  return {valid:errors.length === 0,rows:normalized.sort((a,b)=>a.measure-b.measure),errors};
}

/** Hit positions stay in the quarter-beat units expected by planPractice. */
export function beatGrid(measure,{subdivision = 2} = {}) {
  const numerator = measure?.numerator ?? 4, denominator = measure?.denominator ?? 4;
  const length = measure?.length ?? numerator*4/denominator;
  if (!Number.isInteger(numerator) || numerator < 1 || numerator > 64 || ![1,2,4,8,16,32,64].includes(denominator) ||
    ![1,2].includes(subdivision) || !Number.isFinite(length) || length <= 0 || length > 256) throw new Error('Kies een geldige maatsoort voor het ritme.');
  const step = 4/denominator/subdivision;
  return Array.from({length:Math.ceil((length-EPS)/step)},(_,index)=>({
    offset:index*step,beat:Math.floor(index/subdivision)+1,main:index%subdivision === 0,
    label:index%subdivision === 0 ? String(Math.floor(index/subdivision)+1) : '&',
  }));
}

export function toggleGridHit(hits,offset) {
  if (!Array.isArray(hits) || !Number.isFinite(offset) || offset < 0 || hits.some(value=>!Number.isFinite(value) || value < 0)) throw new Error('Kies een geldige tel.');
  const selected = hits.some(value=>Math.abs(value-offset)<EPS) ? hits.filter(value=>Math.abs(value-offset)>=EPS) : [...hits,offset];
  return [...new Set(selected)].sort((a,b)=>a-b);
}

export function manualHitsFromGrid(hits,measure) {
  if (!Array.isArray(hits) || !hits.length || hits.length > 32 || hits.some(value=>!Number.isFinite(value) || value < 0 || measure && value >= measure.length)) {
    throw new Error('Kies één tot 32 aanslagen binnen de maat.');
  }
  return [...new Set(hits)].sort((a,b)=>a-b).map(value=>Number((value+1).toFixed(6))).join(' ');
}
