import { parseChord } from './arrangement.mjs';
import { suggestGripFingers } from './grip-fingering.mjs';
import {parseHarmonyChord} from './harmony-theory.mjs';
import {harmonyNeckRegion} from './harmony-voicings.mjs';
export { suggestGripFingers, validateGripFingers } from './grip-fingering.mjs';

const sharpNames = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const flatNames = ['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];
const naturals = {C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const letters = 'CDEFGAB';
const modulo = pitch => (pitch%12+12)%12;
const escape = value => String(value ?? '').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

function chordTones(chord) {
  if (!chord) return [];
  const entries = [{interval:0,degree:0,label:'grondtoon',formula:'1'}];
  if (chord.third !== null) entries.push({interval:chord.third,degree:chord.third === 2 ? 1 : chord.third === 5 ? 3 : 2,label:chord.third === 2 ? 'secunde' : chord.third === 5 ? 'kwart' : 'terts',formula:({2:'2',3:'♭3',4:'3',5:'4'})[chord.third]});
  if (chord.fifth !== null) entries.push({interval:chord.fifth,degree:4,label:'kwint',formula:({6:'♭5',7:'5',8:'♯5'})[chord.fifth]});
  if (chord.seventh !== null) entries.push({interval:chord.seventh,degree:6,label:'septiem',formula:({9:'♭♭7',10:'♭7',11:'7'})[chord.seventh]});
  const extra = chord.intervals.slice(entries.length);
  for (const interval of extra) {
    const degree = interval >= 20 ? 5 : interval >= 16 ? 3 : interval >= 12 ? 1 : 5;
    entries.push({interval,degree,label:interval >= 20 ? 'tredeciem' : interval >= 16 ? 'undeciem' : interval >= 12 ? 'none' : 'sext',formula:({9:'6',13:'♭9',14:'9',15:'♯9',16:'♭11',17:'11',18:'♯11',20:'♭13',21:'13',22:'♯13'})[interval]??String(interval)});
  }
  return entries.map(entry=>{
    const letter = letters[(letters.indexOf(chord.name[0])+entry.degree)%7];
    const alter = modulo(chord.root+entry.interval-naturals[letter]+6)-6;
    const name = Math.abs(alter) <= 2 ? letter+(alter<0 ? '♭'.repeat(-alter) : '♯'.repeat(alter)) : sharpNames[modulo(chord.root+entry.interval)];
    return {...entry,name,letter,alter,pitchClass:modulo(chord.root+entry.interval)};
  });
}

function voicingDetails(symbol,played,{family='auto',neckPosition='auto'}={}) {
  const chord = parseChord(symbol);
  const source = chordTones(chord);
  const preferFlats = /b|♭/.test(symbol);
  const names = preferFlats ? flatNames : sharpNames;
  const sourceText = source.length ? `<p>Bij ${escape(symbol)} horen ${source.map(tone=>escape(tone.name)).join(' · ')}.</p>` : '';
  const definition=parseHarmonyChord(symbol),plainTriad=definition.degrees?.length===3&&definition.degrees.every(tone=>tone.degree<=5);
  const required=definition.status==='known'?new Set(plainTriad?definition.pitchClasses:definition.requiredPitchClasses):new Set(source.map(tone=>tone.pitchClass));
  const requiredNames=definition.status==='known'?definition.degrees.filter(tone=>required.has(tone.pitchClass)).map(tone=>tone.name.replaceAll('#','♯').replaceAll('b','♭')):source.map(tone=>tone.name);
  const shellText=family==='shell'&&chord?`<p class="shell-definition">Shell-profiel: ${plainTriad?'alle drie akkoordtonen':'de bepalende akkoordtonen'} ${requiredNames.map(escape).join(' · ')}. Er wordt geen septiem toegevoegd.${chord.bass!==null?' De geschreven bas blijft behouden.':''}</p>`:'';
  const neckText=family==='open'?'<p class="open-definition">Minstens één open snaar; de overige tonen mogen hoger op de hals liggen.</p>':'';
  if (!played.length) return `<div class="voicing-notes">${sourceText}${shellText}${neckText}</div>`;
  const sounding = [...played].sort((a,b)=>a.midi-b.midi);
  const actual = sounding.map(note=>{
    const tone = source.find(candidate=>candidate.pitchClass === modulo(note.midi));
    const octave = tone ? Math.round((note.midi-naturals[tone.letter]-tone.alter)/12)-1 : Math.floor(note.midi/12)-1;
    return `${escape(tone?.name ?? names[modulo(note.midi)])}${octave}${tone ? ` (${tone.label})` : ''}`;
  }).join(' · ');
  const missing = source.filter(tone=>!played.some(note=>modulo(note.midi) === tone.pitchClass));
  const playedClasses=new Set(played.map(note=>modulo(note.midi))),formulas=source.filter(tone=>playedClasses.has(tone.pitchClass)).map(tone=>tone.formula);
  for(const note of sounding)if(!source.some(tone=>tone.pitchClass===modulo(note.midi)))formulas.push(['1','♭2','2','♭3','3','4','♭5','5','♭6','6','♭7','7'][modulo(note.midi-(chord?.root??0))]);
  const formula=[...new Set(formulas)].join(' · '),bass=sounding[0],bassTone=source.find(tone=>tone.pitchClass===modulo(bass.midi));
  const bassName=bassTone?.name??names[modulo(bass.midi)];
  return `<div class="voicing-notes">${sourceText}${shellText}${neckText}<p data-voicing-formula="${escape(formula)}">Formule: ${escape(formula)}.</p><p data-voicing-bass="${escape(bassName)}">Laagste toon: ${escape(bassName)}${bassTone?` (${escape(bassTone.label)})`:''}.</p><p>Deze greep speelt ${actual}.</p>${missing.length ? `<p>Weggelaten in deze greep: ${missing.map(tone=>escape(tone.name)).join(' · ')}.</p>` : ''}</div>`;
}

/** The chosen centre is a neck neighbourhood preference, never a pitch edit. */
export function neckPositionPicker({value = 'auto',maxFret = 24,capo = 0,scope = 'selection',disabled = false} = {}) {
  const maximum=Number.isInteger(maxFret) && Number.isInteger(capo) ? Math.max(0,Math.min(21,maxFret,24-capo)) : 0;
  const position=value==='mixed'?'mixed':Number.isInteger(value) && value>=1 && value<=21 ? value : 'auto';
  const attributes=`data-neck-scope="${scope==='global'?'global':'selection'}"`;
  const frets=Array.from({length:maximum},(_,i)=>i+1).map(fret=>`<button type="button" class="neck-fret" data-action="neck-position:${fret}" ${attributes} aria-pressed="${position===fret}" aria-label="Rond fret ${fret}${capo ? ', gerekend vanaf de capo' : ''}" ${disabled?'disabled':''}><span>${fret}</span></button>`).join('');
  const region=Number.isInteger(position)&&position<=maximum?harmonyNeckRegion(position,{maxFret:Math.min(24-capo,maxFret)}):null;
  const description=position==='mixed'?'Verschillende halsposities in deze selectie. Kies een gebied om ze samen aan te passen.':position==='auto'?'De software zoekt een passende positie.':position>maximum?`Fret ${position} valt buiten het beschikbare halsgebied. Kies een lagere positie.`:`Voorkeursgebied fret ${region.from}–${region.to}, rond fret ${position}.`;
  return `<section class="neck-position-picker" ${attributes}><div class="neck-picker-heading"><h4>Waar wil je spelen?</h4><button type="button" class="button text-button" data-action="neck-position:auto" ${attributes} aria-pressed="${position==='auto'}" ${disabled?'disabled':''}>Automatisch</button></div><div class="neck-strip" role="group" aria-label="Kies het midden van je halsgebied">${frets}</div><label class="neck-number"><span>Rond fret</span><input type="number" min="1" max="${maximum||1}" step="1" value="${Number.isInteger(position)?position:''}" placeholder="${position==='mixed'?'Verschillend':'Auto'}" data-neck-input ${attributes} aria-label="Midden van halsgebied" ${disabled||!maximum?'disabled':''}></label><p class="hint">${description} Dit is een voorkeur; de speelbare greep kan afwijken.${capo?` Frets tellen vanaf de capo op fret ${capo}.`:''}</p></section>`;
}

function fingerControls(notes,options) {
  const suggestion=suggestGripFingers(notes,options);
  const error=suggestion.status==='unavailable';
  const rows=Array.isArray(notes) ? notes.filter(note=>note?.role==='accompaniment' && note.fret>0) : [];
  const distinct=[...new Map(rows.map(note=>[note.string,note])).values()].sort((a,b)=>b.string-a.string);
  const inputs=distinct.map(note=>`<label class="finger-choice"><span>Snaar ${note.string} · fret ${note.fret}</span><select data-finger-string="${note.string}" aria-label="Vinger voor snaar ${note.string}, fret ${note.fret}"><option value="0" ${!options.manualFingers?.[note.string]?'selected':''}>Voorstel${suggestion.fingers[note.string]?` (${suggestion.fingers[note.string]})`:''}</option>${[1,2,3,4].map(finger=>`<option value="${finger}" ${options.manualFingers?.[note.string]===finger?'selected':''}>${finger} · ${['','wijsvinger','middelvinger','ringvinger','pink'][finger]}</option>`).join('')}</select></label>`).join('');
  return {suggestion,html:`<div class="grip-fingers" data-finger-status="${suggestion.status}"><p class="grip-legend ${error?'grip-warning':''}" role="status">${escape(suggestion.message)}</p>${suggestion.warnings.map(warning=>`<p class="grip-warning">${escape(warning)}</p>`).join('')}${suggestion.barres.map(barre=>`<p class="grip-legend">Barré met vinger ${barre.finger}: fret ${barre.fret}, snaren ${barre.fromString}–${barre.toString}.</p>`).join('')}${Object.keys(options.manualFingers||{}).length?'<button type="button" class="button text-button" data-action="fingers-reset">Automatische vingerzetting</button>':''}${inputs?`<details class="finger-manual"><summary>Vingers zelf kiezen</summary><p class="hint">De frets en gespeelde tonen blijven gelijk.</p>${inputs}</details>`:''}</div>`};
}

/** Positions are actual accompaniment notes. Tuning is low string to high string. */
export function chordGripPreview({symbol = '',notes = [],tuning = [40,45,50,55,59,64],capo = 0,interactive = false,compact = false,diagramOnly = false,family = 'auto',neckPosition = 'auto',maxFret = 24,manualFingers = {},scope = 'selection'} = {}) {
  const played = Array.isArray(notes) ? notes.filter(note=>note?.role === 'accompaniment') : [];
  interactive=Boolean(interactive&&!compact);
  const title = `<h3>${escape(symbol || 'Geselecteerd akkoord')}</h3>`;
  const picker=interactive?neckPositionPicker({value:neckPosition,maxFret,capo,scope}):'';
  const details=notes=>compact?`<details class="grip-tone-details"><summary>Tonen</summary>${voicingDetails(symbol,notes,{family,neckPosition})}</details>`:voicingDetails(symbol,notes,{family,neckPosition});
  const help = message=>diagramOnly?`<span>${escape(message)}</span>`:`<section class="chord-grip-preview${compact?' compact-grip':''}">${title}<p class="grip-legend">${escape(message)}</p>${details([])}${picker}</section>`;
  if (!played.length) return help('Kies een akkoord met gespeelde begeleidingsnoten om de werkelijke greep te zien.');
  if (!Array.isArray(tuning) || tuning.length !== 6 || tuning.some(midi=>!Number.isInteger(midi) || midi<24 || midi>88) ||
    !Number.isInteger(capo) || capo<0 || capo>12) return help('De stemming of capo is niet beschikbaar voor dit greepdiagram.');

  const positions = new Map();
  for (const note of played) {
    if (!Number.isInteger(note.string) || note.string<1 || note.string>6 || !Number.isInteger(note.fret) || note.fret<0 || note.fret>24-capo ||
      note.midi !== tuning[6-note.string]+capo+note.fret) return help('Deze begeleidingsnoten hebben geen eenduidige positie in de gekozen stemming.');
    const previous = positions.get(note.string);
    if (previous && previous.fret !== note.fret) return help('Kies één akkoordaanzet om de greep op dat moment te bekijken.');
    positions.set(note.string,note);
  }
  const fretted = [...positions.values()].map(note=>note.fret).filter(fret=>fret>0);
  const firstFret = fretted.length ? Math.min(...fretted) : 1;
  const base = firstFret>1 ? firstFret : 1;
  if (fretted.some(fret=>fret >= base+5)) return help('De gespeelde posities liggen over meer dan vijf frets. Bekijk de snaarposities in de tablatuur.');
  const rows = Array.from({length:6},(_,index)=>{
    const string = 6-index, note = positions.get(string);
    return {string,note,x:48+index*24};
  });
  const description = rows.map(({string,note})=>`snaar ${string} ${!note ? 'gedempt' : note.fret === 0 ? 'open' : `fret ${note.fret}`}`).join(', ');
  const fingers=interactive?fingerControls(played,{tuning,capo,manualFingers}):null;
  const line = (x1,y1,x2,y2,attributes = '')=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="currentColor" ${attributes}/>`;
  const strings = rows.map(({string,x})=>line(x,52,x,192,`data-string="${string}"`)).join('');
  const frets = Array.from({length:6},(_,index)=>line(48,52+index*28,168,52+index*28,`stroke-width="${index === 0 && base === 1 ? 4 : 1}"`)).join('');
  const numberStyle = (label,size) => diagramOnly
    ? `data-grip-label="${label}" font-size="${label==='fret'?17:18}" font-weight="700"`
    : `font-size="${size}"`;
  const marks = rows.map(({string,note,x})=>{
    const label = `<text x="${x}" y="214" text-anchor="middle" ${numberStyle('string',11)}>${string}</text>`;
    if (!note) return `<text x="${x}" y="36" text-anchor="middle" font-size="20" data-muted-string="${string}">×</text>${label}`;
    if (note.fret === 0) return `<circle cx="${x}" cy="30" r="6" stroke="currentColor" stroke-width="1.5" fill="none" data-open-string="${string}"/>${label}`;
    const y = 52+(note.fret-base+.5)*28;
    const finger=fingers?.suggestion.fingers[string];
    return `<g data-fret-string="${string}" data-fret="${note.fret}"${finger?` data-finger="${finger}"`:''}><circle cx="${x}" cy="${y}" r="${diagramOnly?11.5:10}" fill="currentColor"/><text x="${x}" y="${diagramOnly?y:y+4}" text-anchor="middle" ${diagramOnly?'dominant-baseline="central" ':''}${numberStyle('fret',11)} fill="white">${interactive?finger??'?':note.fret}</text></g>${label}`;
  }).join('');
  const baseLabel = base>1 ? `<text x="${diagramOnly?34:42}" y="${diagramOnly?66:70}" text-anchor="end" ${diagramOnly?'dominant-baseline="central" ':''}${numberStyle('position',12)} data-base-fret="${base}">${base}</text>` : '';
  const barres=(fingers?.suggestion.barres||[]).map(row=>line(48+(6-row.fromString)*24,52+(row.fret-base+.5)*28,48+(6-row.toString)*24,52+(row.fret-base+.5)*28,`stroke-width="12" stroke-linecap="round" data-barre-finger="${row.finger}"`)).join('');
  const dimensions = diagramOnly ? 'viewBox="0 0 188 228" width="188" height="228"' : 'viewBox="0 0 220 228" width="180" height="187"';
  const svg = `<svg ${dimensions} role="img" aria-label="${escape(`${symbol}. ${description}`)}" xmlns="http://www.w3.org/2000/svg"><title>${escape(`${symbol}. ${description}`)}</title>${strings}${frets}${baseLabel}${barres}${marks}</svg>`;
  if(diagramOnly)return svg;
  if(compact)return `<section class="chord-grip-preview compact-grip">${title}${svg}${details([...positions.values()])}</section>`;
  return `<section class="chord-grip-preview">${title}${svg}<p class="grip-legend">Links staat snaar 6, rechts snaar 1. ${interactive?'De cijfers in de stippen zijn vingernummers; de frets staan hieronder.':'De cijfers in de stippen geven de frets aan.'}${capo ? ` Capo op fret ${capo}; fretcijfers tellen vanaf de capo.` : ''}</p><p class="grip-legend">${escape(description)}.</p>${fingers?.html||''}${details([...positions.values()])}${picker}</section>`;
}
