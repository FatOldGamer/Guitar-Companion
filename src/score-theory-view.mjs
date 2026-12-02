import {chordPreviewNotes} from './harmony-session.mjs';
import {parseHarmonyChord} from './harmony-theory.mjs';
import {scoreTheory,describeTheorySelection,THEORY_LEVELS,theoryGlossary} from './score-theory.mjs';
import {writtenInterval} from './written-part.mjs';
import {getIconGenre,uiIcon} from './ui-icons.mjs';
import {genrePitchText} from './project-genre.mjs';
import {tonalityLabel} from './score-tonality.mjs';

const shown=(value,options)=>genrePitchText(value,getIconGenre(),options);
const esc=(value,options)=>shown(value,options).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const preference='guitarist:theory-level';
const indexOf=level=>Math.max(0,THEORY_LEVELS.findIndex(row=>row[0]===level));
export function theoryLevel(){
  try{return THEORY_LEVELS[indexOf(localStorage.getItem(preference))][0];}catch{return 'beginner';}
}
export function setTheoryLevel(value){
  try{localStorage.setItem(preference,value);}catch{}
}
export const theoryLevelOptions=level=>THEORY_LEVELS.map(([id,label])=>`<option value="${id}"${level===id?' selected':''}>${label}</option>`).join('');

export function scoreTheoryBands(score,reference){
  const {part,grid,centers,harmonyByMeasure,changes}=scoreTheory(score);
  const band=reference??grid;
  return band.map((bar,i)=>{
    const nativeIndex=reference?grid.findIndex(measure=>Math.abs(bar.start-measure.start)<1e-7):i;
    const center=centers[nativeIndex];
    const rows=(reference?changes.filter(row=>row.definition.status==='known'&&row.beat>=bar.start-1e-7&&row.beat<bar.start+bar.length-1e-7):harmonyByMeasure[i]);
    return {key: center?.changed?center.key+(center.mode==='minor'?'m':''):'',partId:part.id,rows:rows.map(row=>({beat:row.beat,symbol:row.symbol,label:row.label,secondary:row.secondary?.symbol,cadence:row.cadence}))};
  });
}

export function scoreTheoryBand({key,partId,rows},{editable=true,printable=false}={}){
  const band=document.createElement('div');
  band.className='score-theory-band';
  if(!printable)band.dataset.screenOnly='';
  if(key){
    const change=document.createElement('span');
    change.className='score-theory-key';
    change.textContent=shown(`♪ ${key}`);
    change.setAttribute('aria-label',shown(`Toonsoortwissel naar ${key}`));
    change.title=shown(`Toonsoortwissel naar ${key}`);
    band.append(change);
  }
  for(const row of rows){
    const label=document.createElement(editable?'button':'span');
    label.className='score-theory-degree';
    if(editable){
      label.type='button';
      label.dataset.action='score-theory';
      label.dataset.theoryBeat=row.beat;
      label.dataset.theoryPart=partId;
    }
    if(row.secondary)label.dataset.secondary='';
    if(row.cadence)label.dataset.cadence='';
    label.textContent=shown(row.label)+(row.secondary?' →':row.cadence?' ⌟':'');
    label.title=shown(`${row.symbol} · ${row.label}${row.secondary?` → ${row.secondary}`:''}${row.cadence?` · mogelijke slotbeweging ${row.cadence}`:''}`);
    label.setAttribute('aria-label',label.title);
    band.append(label);
  }
  return band;
}

function exampleNotes(theory,description,kind){
  if(kind==='selection'&&description.notes.length){
    const start=description.notes[0].beat;
    return description.notes.slice(0,12).filter(note=>note.beat-start<8).map(note=>({...note,beat:note.beat-start,duration:Math.min(note.duration,2)}));
  }
  if(kind==='selection'&&description.row){
    const index=theory.changes.indexOf(description.row);
    const sequence=description.center.keyKnown&&description.row.secondary?theory.changes.slice(index,index+3):[description.row];
    return sequence.flatMap((row,i)=>chordPreviewNotes(parseHarmonyChord(row.soundingSymbol),{duration:1.55}).map(note=>({...note,beat:i*1.65})));
  }
  const semitones=writtenInterval(theory.part.notationTransposition)?.semitones??0;
  return description.center.scale.map((tone,i)=>({midi:tone.midi+semitones,beat:i*.5,duration:.48}));
}

export function openScoreTheory({score,index,beat,noteIds,octaveShift,percussion,play,stop,genre=getIconGenre()}){
  const theory=scoreTheory(score);
  const description=describeTheorySelection(theory,{index,beat,noteIds,octaveShift,percussion,genre});
  if(!description)return;
  const modal=document.createElement('dialog');
  modal.className='modal score-theory-dialog';
  modal.setAttribute('aria-labelledby','score-theory-title');
  const trigger=document.activeElement;
  const {center,title,tick,measure,scaleTones,row,rockAccidentalsHint}=description;
  const toneSpelling=rockAccidentalsHint?' data-tone-spelling':'';
  const showTone=value=>esc(value,{preserveSharps:Boolean(rockAccidentalsHint)});
  const openingKey=tonalityLabel(theory.openingKey,genre);
  const currentKey=tonalityLabel(center.keyKnown?center:theory.openingKey,genre);
  const context=percussion?'Slagwerk':currentKey===openingKey?openingKey:`${openingKey} · hier ${currentKey}`;
  const isChordTransition=center.keyKnown&&row?.secondary&&!description.notes.length;
  const level=theoryLevel();
  modal.innerHTML=`<header><div><h2 id="score-theory-title">Wat is dit?</h2><p>${esc(theory.part.name)} · maat ${esc(measure)} · tel ${tick}</p></div><button class="button icon-button" type="button" data-theory-close aria-label="Uitleg sluiten">${uiIcon('close')}</button></header>
    <div class="score-theory-dialog-entry">
      <div><strong${toneSpelling}>${showTone(title)}</strong><small data-project-key="${esc(openingKey)}">${esc(context)}</small>${rockAccidentalsHint?`<small data-rock-accidentals-hint>${esc(rockAccidentalsHint)}</small>`:''}</div>
      <label class="field"><span>Niveau</span><select data-theory-level>${theoryLevelOptions(level)}</select></label>
    </div>
    <div data-theory-explanation aria-live="polite"${toneSpelling}></div>
    ${scaleTones.length?`<div class="score-theory-tones" aria-label="Toonladder"${toneSpelling}>${scaleTones.map((tone,i)=>`<span ${description.scaleDegree===i+1?'data-current':''}><small>${i+1}</small>${showTone(tone)}</span>`).join('')}</div>`:''}
    ${!percussion?`<div class="score-theory-listen">${description.notes.length||row?`<button type="button" class="button" data-theory-listen="selection">${uiIcon('play')} ${isChordTransition?'Akkoordovergang horen':'Selectie horen'}</button>`:''}${scaleTones.length?`<button type="button" class="button" data-theory-listen="scale">${uiIcon('play')} Toonladder horen</button>`:''}<button type="button" class="button icon-button" data-theory-stop aria-label="Voorbeeld stoppen">${uiIcon('stop')}</button><span data-theory-audio-status role="status"></span></div>`:''}
    <details class="score-theory-glossary"><summary>Woordenlijst</summary><dl data-theory-glossary></dl></details>
    <footer><button class="button primary" type="button" data-theory-close>Gereed</button></footer>`;
  const render=value=>{
    const depth=indexOf(value),texts=[description.beginner,description.advanced,description.expert].filter(Boolean);
    const current=texts.slice(0,depth+1);
    const extra=texts.slice(depth+1);
    modal.querySelector('[data-theory-explanation]').innerHTML=`${current.map(text=>`<p>${showTone(text)}</p>`).join('')}${extra.length?`<details><summary>Meer uitleg</summary>${extra.map(text=>`<p>${showTone(text)}</p>`).join('')}</details>`:''}`;
    modal.querySelector('[data-theory-glossary]').innerHTML=theoryGlossary.map(([term,...definitions])=>`<dt>${esc(term)}</dt><dd>${esc(definitions[depth])}</dd>`).join('');
  };
  modal.querySelector('[data-theory-level]').addEventListener('change',event=>{
    setTheoryLevel(event.target.value);
    render(event.target.value);
  });
  modal.addEventListener('click',async event=>{
    const control=event.target.closest('button');
    if(!control||!modal.contains(control))return;
    if(control.hasAttribute('data-theory-close'))modal.close();
    if(control.hasAttribute('data-theory-stop'))stop();
    if(control.dataset.theoryListen){
      const kind=control.dataset.theoryListen,status=modal.querySelector('[data-theory-audio-status]');
      status.textContent='';
      try{await play(exampleNotes(theory,description,kind),{part:theory.soundingPart,polyphonic:kind==='selection'&&!description.notes.length});}catch(error){status.textContent=error.message;}
    }
  });
  modal.addEventListener('close',()=>{
    stop();
    modal.remove();
    trigger?.focus?.({preventScroll:true});
  },{once:true});
  render(level);
  document.body.append(modal);
  modal.showModal();
  return modal;
}
