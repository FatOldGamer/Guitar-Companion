import {GUITAR_TUNINGS} from './arrangement.mjs';
import {INSTRUMENTS,INSTRUMENT_FAMILIES} from './instruments.mjs';
import {scaleFamily} from './harmony-theory.mjs';
import {getIconGenre,uiIcon} from './ui-icons.mjs';
import {genreKeyChoices,genrePitchText} from './project-genre.mjs';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const notes=['C','C#','Db','D','Eb','E','F','F#','Gb','G','Ab','A','Bb','B','Cb'];
const minorNotes=['C','C#','D','D#','Eb','E','F','F#','G','G#','Ab','A','A#','Bb','B'];
const familyLabels=['Drums en ongestemd slagwerk',...INSTRUMENT_FAMILIES];
const instruments=[{program:-1,name:'Drumstel / ongestemd slagwerk',family:familyLabels[0]},...INSTRUMENTS];
const favoritesKey='gc.instrument-favorites.v1';
const displayNote=key=>key.replaceAll('b','♭').replaceAll('#','♯');
const tuningLabels={standard:'Standaard · E A D G B E','drop-d':'Drop D · D A D G B E',dadgad:'DADGAD · D A D G A D','open-g':'Open G · D G D G B D'};

export function scoreKeyOptions(current){
  const genre=getIconGenre();
  current=genrePitchText(current,genre,{syntax:true});
  const labels=[['Majeur',genreKeyChoices(notes,genre)],['Mineur',genreKeyChoices(minorNotes,genre)]];
  const options=labels.map(([label,roots],index)=>`<optgroup label="${label}">${roots.map(root=>{
    const key=root+(index?'m':'');return `<option value="${key}" ${key===current?'selected':''}>${genrePitchText(displayNote(root),genre)} ${label.toLowerCase()}</option>`;
  }).join('')}</optgroup>`).join('');
  const known=labels[0][1].includes(current)||labels[1][1].some(root=>root+'m'===current);
  return (current&&!known?`<option value="${escape(current)}" selected>${escape(current)}</option>`:'')+options;
}

export function matchingInstruments({query='',family='',favorites=[]}={}){
  const normalized=query.trim().toLocaleLowerCase('nl');
  return instruments.filter(row=>(family==='favorites'?favorites.includes(row.program):!family||row.family===family)&&row.name.toLocaleLowerCase('nl').includes(normalized));
}

export function instrumentPickerFields(program){
  return `<div class="gc-instrument-filters"><label class="field"><span>Zoek instrument</span><input type="search" name="partInstrumentSearch" placeholder="Bijvoorbeeld altviool" autocomplete="off"></label>
    <label class="field"><span>Categorie</span><select name="partInstrumentFamily"><option value="">Alle categorieën</option><option value="favorites">Favorieten</option>${familyLabels.map(family=>`<option>${escape(family)}</option>`).join('')}</select></label></div>
    <div class="part-identity gc-instrument-picker"><label class="field"><span>Instrument</span><select name="partProgram" aria-describedby="gc-instrument-match">${instrumentOptions(instruments,program)}</select></label><div data-part-visual></div>
      <button type="button" class="button icon-button" data-instrument-favorite aria-label="Instrument als favoriet" aria-pressed="false"></button></div><p id="gc-instrument-match" class="gc-instrument-match" role="status"></p>`;
}

function instrumentOptions(visible,current){
  const groups=Map.groupBy(visible,row=>row.family);
  return [...groups].map(([group,rows])=>`<optgroup label="${escape(group)}">${rows.map(row=>`<option value="${row.program}" ${row.program===current?'selected':''}>${escape(row.name)}</option>`).join('')}</optgroup>`).join('');
}

export function bindInstrumentPicker(form,updateSuggestion){
  const {partProgram:program,partInstrumentSearch:search,partInstrumentFamily:family}=form.elements;
  const favorite=form.querySelector('[data-instrument-favorite]'),status=form.querySelector('#gc-instrument-match');
  let favorites=[];
  try{
    const saved=JSON.parse(localStorage.getItem(favoritesKey));
    if(Array.isArray(saved))favorites=saved.filter(value=>Number.isInteger(value)&&value>=-1&&value<=127);
  }catch{}
  const update=()=>{
    const active=favorites.includes(Number(program.value));
    favorite.textContent=active?'★':'☆';
    favorite.setAttribute('aria-pressed',String(active));
    favorite.setAttribute('aria-label',active?'Instrument uit favorieten verwijderen':'Instrument als favoriet');
    favorite.title=favorite.getAttribute('aria-label');
    updateSuggestion();
  };
  const filter=()=>{
    const selection=Number(program.value),previous=instruments.find(row=>row.program===selection);
    const matches=matchingInstruments({query:search.value,family:family.value,favorites});
    const keep=matches.some(row=>row.program===selection);
    const result=matches.length===1||family.value&&matches.length&&!keep?matches[0].program:selection;
    program.innerHTML=instrumentOptions(matches.some(row=>row.program===result)?matches:[...(previous?[{...previous,family:'Huidige keuze'}]:[]),...matches],result);
    status.textContent=matches.length?'':family.value==='favorites'&&!favorites.length?'Voeg een instrument toe met de ster.':'Geen instrumenten met dit filter.';
    status.hidden=Boolean(matches.length);
    update();
  };
  search.addEventListener('keydown',event=>{if(event.key==='Enter'&&search.value){event.preventDefault();event.stopPropagation();program.focus();}});
  search.addEventListener('input',filter);
  family.addEventListener('change',filter);
  program.addEventListener('change',update);
  favorite.addEventListener('click',()=>{
    const value=Number(program.value);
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

export function newScoreAudition(score){
  const part=score.parts[0],bar=score.measures[0],scale=part.percussion?[]:scaleFamily(score.key,score.mode).notes.map(note=>note.midi);
  const groups=[part.percussion?Array.from({length:bar.numerator},(_,i)=>i===0?38:42):[...scale,scale[0]+12]];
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
