import {GUITAR_TUNINGS} from './arrangement.mjs';
import {NOTATION_INSTRUMENTS,notationInstrument,notationInstrumentFromName,instrumentPlaybackPreset} from './instruments.mjs';
import {recordingBank} from './recording-library.mjs';
import {scaleFamily} from './harmony-theory.mjs';
import {getIconGenre,uiIcon} from './ui-icons.mjs';
import {asciiPitchText,genreKeyChoices,genrePitchText} from './project-genre.mjs';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const notes=['C','C#','Db','D','Eb','E','F','F#','Gb','G','Ab','A','Bb','B','Cb'];
const minorNotes=['C','C#','D','D#','Eb','E','F','F#','G','G#','Ab','A','A#','Bb','B'];
const favoritesKey='gc.instrument-favorites.v1';
const tuningLabels={standard:'Standaard · E A D G B E','drop-d':'Drop D · D A D G B E',dadgad:'DADGAD · D A D G A D','open-g':'Open G · D G D G B D'};

export function scoreKeyOptions(current){
  const genre=getIconGenre();
  current=genrePitchText(current,genre,{syntax:true});
  const labels=[['Majeur',genreKeyChoices(notes,genre)],['Mineur',genreKeyChoices(minorNotes,genre)]];
  const options=labels.map(([label,roots],index)=>`<optgroup label="${label}">${roots.map(root=>{
    const key=root+(index?'m':'');return `<option value="${key}" ${key===current?'selected':''}>${genrePitchText(root,genre)} ${label.toLowerCase()}</option>`;
  }).join('')}</optgroup>`).join('');
  const known=labels[0][1].includes(current)||labels[1][1].some(root=>root+'m'===current);
  return (current&&!known?`<option value="${escape(current)}" selected>${escape(genrePitchText(current,genre))}</option>`:'')+options;
}

const pickerValue=row=>row.id.startsWith('gm:')?row.id.slice(3):row.id==='drum-kit'?'-1':row.id;
const instrumentText=value=>asciiPitchText(value).normalize('NFD').replace(/\p{Diacritic}/gu,'').trim().toLocaleLowerCase('nl');
export function pickerInstrument(value){
  const id=String(value);
  return notationInstrument(id==='-1'?'drum-kit':/^\d+$/.test(id)?`gm:${id}`:id)??notationInstrument('gm:24');
}
export function matchingInstruments({query='',family='',favorites=[],withoutRecording=false}={}){
  const normalized=instrumentText(query);
  const saved=new Set(favorites.map(String));
  const rows=NOTATION_INSTRUMENTS.filter(row=>!withoutRecording||!row.recorded)
    .filter(row=>family==='favorites'?saved.has(pickerValue(row)):!family||row.family===family);
  if(!normalized)return rows;
  const preferred=notationInstrumentFromName(query)?.id;
  const matches=rows.filter(row=>[row.name,...(row.aliases??[]),...(recordingBank(row.presetId)?.aliases??[])]
    .some(label=>instrumentText(label).includes(normalized)));
  const rank=row=>row.id===preferred?2:Number(instrumentText(row.name)===normalized);
  return matches.toSorted((a,b)=>rank(b)-rank(a));
}

export function instrumentPickerFields(program){
  const instruments=NOTATION_INSTRUMENTS,familyLabels=[...new Set(instruments.map(row=>row.family))];
  return `<div class="gc-instrument-filters"><label class="field"><span>Zoek instrument</span><input type="search" name="partInstrumentSearch" placeholder="Bijvoorbeeld altviool" autocomplete="off"></label>
    <label class="field"><span>Categorie</span><select name="partInstrumentFamily"><option value="">Alle categorieën</option><option value="favorites">Favorieten</option>${familyLabels.map(family=>`<option>${escape(family)}</option>`).join('')}</select></label></div>
    <label class="gc-instrument-filter-missing"><input type="checkbox" name="partInstrumentMissing"> Geen eigen opname</label>
    <div class="part-identity gc-instrument-picker"><label class="field"><span>Instrument</span><select name="partProgram" aria-describedby="gc-instrument-match gc-instrument-recording">${instrumentOptions(instruments,pickerValue(pickerInstrument(program)))}</select></label><div data-part-visual></div>
      <button type="button" class="button icon-button" data-instrument-favorite aria-label="Instrument als favoriet" aria-pressed="false"></button></div><p id="gc-instrument-match" class="gc-instrument-match" role="status"></p>
      <p id="gc-instrument-recording" class="gc-instrument-match" aria-live="polite"></p>`;
}

function instrumentOptions(visible,current){
  const groups=Map.groupBy(visible,row=>row.family);
  return [...groups].map(([group,rows])=>`<optgroup label="${escape(group)}">${rows.map(row=>`<option value="${escape(pickerValue(row))}" ${pickerValue(row)===current?'selected':''}>${escape(row.name)}</option>`).join('')}</optgroup>`).join('');
}

export function bindInstrumentPicker(form,updateSuggestion){
  const {partProgram:program,partInstrumentSearch:search,partInstrumentFamily:family,partInstrumentMissing:missing}=form.elements;
  const favorite=form.querySelector('[data-instrument-favorite]'),status=form.querySelector('#gc-instrument-match');
  let favorites=[];
  try{
    const saved=JSON.parse(localStorage.getItem(favoritesKey));
    if(Array.isArray(saved))favorites=saved.map(String).filter(value=>NOTATION_INSTRUMENTS.some(row=>pickerValue(row)===value));
  }catch{}
  const update=()=>{
    const active=favorites.includes(program.value);
    favorite.textContent=active?'★':'☆';
    favorite.setAttribute('aria-pressed',String(active));
    favorite.setAttribute('aria-label',active?'Instrument uit favorieten verwijderen':'Instrument als favoriet');
    favorite.title=favorite.getAttribute('aria-label');
    updateSuggestion();
  };
  const filter=()=>{
    const selection=program.value,previous=pickerInstrument(selection);
    const matches=matchingInstruments({query:search.value,family:family.value,favorites,withoutRecording:missing.checked});
    const keep=matches.some(row=>pickerValue(row)===selection);
    const result=matches.length===1||(family.value||search.value.trim()||missing.checked)&&matches.length&&!keep?pickerValue(matches[0]):selection;
    program.innerHTML=instrumentOptions(matches.some(row=>pickerValue(row)===result)?matches:[{...previous,family:'Huidige keuze'},...matches],result);
    status.textContent=matches.length?'':family.value==='favorites'&&!favorites.length?'Voeg een instrument toe met de ster.':'Geen instrumenten met dit filter.';
    status.hidden=Boolean(matches.length);
    update();
  };
  search.addEventListener('keydown',event=>{if(event.key==='Enter'&&search.value){event.preventDefault();event.stopPropagation();program.focus();}});
  search.addEventListener('input',filter);
  family.addEventListener('change',filter);
  missing.addEventListener('change',filter);
  program.addEventListener('change',update);
  favorite.addEventListener('click',()=>{
    const value=program.value;
    favorites=favorites.includes(value)?favorites.filter(program=>program!==value):[...favorites,value];
    try{localStorage.setItem(favoritesKey,JSON.stringify(favorites));}catch{}
    if(family.value==='favorites')filter();else update();
  });
  update();
}

export function newScoreFields(){
  return `<fieldset class="gc-new-score-fields"><legend>Muziekstuk</legend>
    <label class="field"><span>Titel</span><input name="newScoreTitle" placeholder="Naamloos" maxlength="100"></label>
    <label class="field"><span>Toonsoort</span><select name="newScoreKey">${scoreKeyOptions('C')}</select></label>
    <label class="field"><span>Tempo (BPM)</span><input type="number" name="newScoreTempo" min="15" max="1000" step="any" value="90" required></label>
    <div class="field"><span>Maatsoort</span><div class="gc-meter-fields"><input aria-label="Tellen per maat" type="number" name="newScoreNumerator" min="1" max="32" value="4" required><span>/</span><select aria-label="Telwaarde" name="newScoreDenominator">${[1,2,4,8,16,32,64].map(value=>`<option ${value===4?'selected':''}>${value}</option>`).join('')}</select></div></div>
    <label class="field"><span>Aantal maten</span><input type="number" name="newScoreBars" min="1" max="1500" value="4" required></label>
    <label class="field" data-gc-tuning><span>Gitaarstemming</span><select name="newScoreTuning">${Object.entries(tuningLabels).map(([id,label])=>`<option value="${id}">${label}</option>`).join('')}</select></label>
    <div class="gc-new-score-guide"><button type="button" class="button" data-new-score-listen>${uiIcon('play')}Hoor voorbeeld</button><details><summary>Wat stel ik hier in?</summary><p>De toonsoort geeft de noten waarmee je begint. De maatsoort verdeelt het ritme. Het tempo bepaalt hoe snel de tellen elkaar opvolgen. De stemming geeft de toon van elke open snaar.</p></details><p data-new-score-listen-status role="status" hidden></p></div>
  </fieldset>`;
}

export function newScoreSettings(fields){
  const key=String(fields.get('newScoreKey'));
  return {title:String(fields.get('newScoreTitle')??'').trim()||'Naamloos',key:key.replace(/m$/,''),mode:key.endsWith('m')?'minor':'major',
    bars:Number(fields.get('newScoreBars')),tempo:Number(fields.get('newScoreTempo')),meter:[Number(fields.get('newScoreNumerator')),Number(fields.get('newScoreDenominator'))]};
}

export function bindNewScoreLimits(form){
  const {newScoreNumerator:numerator,newScoreDenominator:denominator,newScoreBars:bars}=form.elements;
  const update=()=>{
    const length=Number(numerator.value)*4/Number(denominator.value);
    bars.max=String(length>0?Math.min(1500,Math.floor(50000/length)):1500);
  };
  numerator.addEventListener('input',update);
  denominator.addEventListener('change',update);
  update();
}

export function newScoreTuning(value){return GUITAR_TUNINGS[value];}

function auditionPitches(part,score,bar){
  const bank=recordingBank(instrumentPlaybackPreset(part));
  if(part.percussion){
    const keys=bank?.isDrum?[38,42]:[bank?.playbackKey??part.defaultDrumPitch??38];
    return Array.from({length:bar.numerator},(_,i)=>keys[Math.min(i,keys.length-1)]);
  }
  const scale=scaleFamily(score.key,score.mode).notes.map(note=>note.midi);
  const pitches=[...scale,scale[0]+12],range=bank?.melodyRange??bank?.range;
  if(!range)return pitches;
  const [min,max]=range, keys=bank.keys&&new Set(bank.keys), fixedKeys=new Set(bank.unpitchedKeys);
  const fits=pitch=>pitch>=min&&pitch<=max&&(!keys||keys.has(pitch))&&!fixedKeys.has(pitch);
  const options=Array.from({length:21},(_,i)=>pitches.map(pitch=>pitch+12*(i-10)))
    .map(candidate=>candidate.filter(fits));
  const best=options.toSorted((a,b)=>b.length-a.length||Math.abs((a[0]??min)-pitches[0])-Math.abs((b[0]??min)-pitches[0]))[0];
  return best.length?best:[bank.keys?.find(fits)??min];
}

export function newScoreAudition(score){
  const part=score.parts[0],bar=score.measures[0];
  const groups=[auditionPitches(part,score,bar)];
  if(part.instrument==='guitar'&&part.tuning)groups.push(part.tuning);
  const measures=groups.map((_,i)=>({...bar,start:i*bar.length,label:String(i+1)}));
  const notes=groups.flatMap((pitches,i)=>{
    const step=bar.length/pitches.length;
    return pitches.map((midi,j)=>({midi,beat:measures[i].start+j*step,duration:step*.8,...(part.percussion?{unpitched:true}:{})}));
  });
  return {...score,measures,parts:[{...part,notes}]};
}

export function emptyEntryGuide(kind){
  const tab=kind==='tab';
  return `<aside class="gc-first-note" aria-label="Eerste noot"><div><strong>Schrijf je eerste noot</strong><span>${tab?'Kies een snaar en typ een fretnummer. 0 is een open snaar.':'Klik op de notenbalk en typ 1. Gebruik ↑ en ↓ voor de toonhoogte.'}</span></div><button type="button" class="button" data-action="first-note">${uiIcon('note-add')}${tab?'Open snaar':'Noot'} op tel 1</button></aside>`;
}
