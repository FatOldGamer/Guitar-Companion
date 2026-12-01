import {fretboardPositions,parseHarmonyChord,parseSpelledPitch} from './harmony-theory.mjs';
import {uiIcon} from './ui-icons.mjs';

const STANDARD=[40,45,50,55,59,64];
const WINDOW=6;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const cellKey=(string,fret)=>`${string}:${fret}`;
const visiblePitch=value=>value.replace(/#/g,'♯').replace(/b/g,'♭');

/** Both fret values and the shown window are relative to the capo. The
 * instrument limit and preferred neck position are given in physical frets. */
export function mountCustomGripBoard(host,{frets=[],symbol='',tuning=STANDARD,capo=0,maxFret=24,preferredFret='auto',onChange=()=>{}}={}){
  const positions=new Map(fretboardPositions(undefined,{tuning,capo,maxFret}).map(position=>[cellKey(position.string,position.fret),position]));
  const chordTones=new Map(parseHarmonyChord(symbol).degrees.map(tone=>[tone.pitchClass,tone.name]));
  const strings=tuning.map((_,index)=>tuning.length-index);
  const highest=maxFret-capo,shown=Math.min(WINDOW,highest),lastStart=Math.max(1,highest-shown+1);
  let values=strings.map((_,index)=>frets[index]??null),spellings=new Map();
  const placed=values.filter(fret=>Number.isInteger(fret)&&fret>0&&fret<=highest);
  const preferred=Number(preferredFret)-capo;
  const startAt=placed.length?Math.min(...placed):Number.isFinite(preferred)?preferred-2:1;
  let start=clamp(startAt,1,lastStart);
  let activeString=strings[0],activeFret=shown?start:0;

  host.classList.add('custom-grip-board');
  host.innerHTML=`<div class="custom-grip-board-toolbar" ${shown?'':'hidden'}>
    <button type="button" class="button icon-button" data-grip-board-previous aria-label="Lagere fretten tonen" title="Lagere fretten tonen">${uiIcon('back')}</button>
    <label><span>Vanaf fret</span><input type="number" min="1" max="${lastStart}" step="1" inputmode="numeric" data-grip-board-start></label>
    <button type="button" class="button icon-button" data-grip-board-next aria-label="Hogere fretten tonen" title="Hogere fretten tonen">${uiIcon('next')}</button>
    ${capo?`<small class="custom-grip-board-capo">Vanaf capo ${capo}</small>`:''}
  </div><div class="custom-grip-board-grid" role="group" aria-label="Gitaarhals. Gebruik de pijltjestoetsen voor snaar en fret en Enter om te kiezen."></div>`;
  const grid=host.querySelector('.custom-grip-board-grid');
  const input=host.querySelector('[data-grip-board-start]');
  const previous=host.querySelector('[data-grip-board-previous]'),next=host.querySelector('[data-grip-board-next]');
  let buttons=new Map();

  function fretVisible(fret){return fret==='mute'||fret===0||fret>=start&&fret<start+shown;}
  function pitchAt(string,fret){
    const position=positions.get(cellKey(string,fret)),spelling=spellings.get(string);
    if(spelling?.fret===fret)return {name:spelling.name,pitch:spelling.pitch};
    const name=chordTones.get(position.pitchClass)??position.name;
    const octave=name===position.name?position.octave:(position.midi-parseSpelledPitch(name+'0').midi)/12;
    return {name,pitch:name+octave};
  }
  function paint(){
    for(const [index,string] of strings.entries()){
      const selected=values[index];
      const offscreen=grid.querySelector(`[data-grip-board-outside="${string}"]`);
      offscreen.textContent=positions.has(cellKey(string,selected))&&!fretVisible(selected)?`${selected} · ${visiblePitch(pitchAt(string,selected).pitch)}`:'';
    }
    for(const button of buttons.values()){
      const {gripBoardString,gripBoardFret}=button.dataset;
      const string=Number(gripBoardString),fret=gripBoardFret==='mute'?null:Number(gripBoardFret);
      const selected=values[strings.length-string]===fret;
      const marker=button.querySelector('[data-grip-board-pitch]');
      button.setAttribute('aria-pressed',String(selected));
      if(fret===null){
        marker.textContent='×';
        button.setAttribute('aria-label',`Snaar ${string} niet aanslaan`);
      }else{
        const {name,pitch}=pitchAt(string,fret);
        marker.textContent=visiblePitch(selected?pitch:name);
        const description=fret===0?'open':`fret ${fret}`;
        button.setAttribute('aria-label',`Snaar ${string}, ${description}, ${pitch}`);
      }
    }
    const activeKey=cellKey(activeString,activeFret);
    for(const [key,button] of buttons)button.tabIndex=key===activeKey?0:-1;
  }
  function draw(){
    const cell=(string,fret)=>{
      const tone=positions.get(cellKey(string,fret));
      return `<button type="button" class="custom-grip-board-cell" data-grip-board-string="${string}" data-grip-board-fret="${fret}" ${tone&&chordTones.has(tone.pitchClass)?'data-grip-board-chord-tone':''}><span data-grip-board-pitch></span></button>`;
    };
    const row=(fret,label)=>`<span class="custom-grip-board-row-label" aria-hidden="true">${label}</span>${strings.map(string=>cell(string,fret)).join('')}`;
    grid.innerHTML=`<span class="custom-grip-board-row-label" aria-hidden="true">Fret</span>${strings.map(string=>`<span class="custom-grip-board-string-label" aria-hidden="true">${string}<small data-grip-board-outside="${string}"></small></span>`).join('')}${row('mute','×')}${row(0,'0')}${Array.from({length:shown},(_,index)=>row(start+index,start+index)).join('')}`;
    buttons=new Map([...grid.querySelectorAll('button')].map(button=>[cellKey(button.dataset.gripBoardString,button.dataset.gripBoardFret),button]));
    input.value=String(start);
    previous.setAttribute('aria-disabled',String(start<=1));
    next.setAttribute('aria-disabled',String(start>=lastStart));
    if(!fretVisible(activeFret))activeFret=start;
    paint();
  }
  function showStart(value){
    const updated=Number.isFinite(value)?clamp(Math.round(value),1,lastStart):start;
    if(updated===start){input.value=String(start);return false;}
    start=updated;draw();return true;
  }
  function revealFret(fret){
    if(!Number.isInteger(fret)||fret<=0||fret>highest||fretVisible(fret))return false;
    return showStart(fret<start?fret:fret-shown+1);
  }
  function setFrets(frets,{reveal=false,strings:inspected}={}){
    const incoming=strings.map((_,index)=>frets[index]??null);
    const moved=incoming.findLast((fret,index)=>fret!==values[index]&&Number.isInteger(fret)&&fret>0&&fret<=highest);
    values=incoming;
    if(inspected)spellings=new Map(inspected.filter(row=>row.name&&row.pitch).map(row=>[row.string,row]));
    if(!reveal||!revealFret(moved))paint();
  }
  grid.addEventListener('focusin',event=>{
    const cell=event.target.closest('[data-grip-board-fret]');if(!cell)return;
    const prior=buttons.get(cellKey(activeString,activeFret));if(prior)prior.tabIndex=-1;
    activeString=Number(cell.dataset.gripBoardString);
    activeFret=cell.dataset.gripBoardFret==='mute'?'mute':Number(cell.dataset.gripBoardFret);
    cell.tabIndex=0;
  });
  grid.addEventListener('click',event=>{
    const cell=event.target.closest('[data-grip-board-fret]');if(!cell)return;
    const index=strings.length-Number(cell.dataset.gripBoardString),fret=cell.dataset.gripBoardFret==='mute'?null:Number(cell.dataset.gripBoardFret);
    if(values[index]===fret)return;
    values[index]=fret;paint();onChange([...values]);
  });
  grid.addEventListener('keydown',event=>{
    if(event.altKey||event.ctrlKey||event.metaKey||!event.target.closest('[data-grip-board-fret]'))return;
    let string=activeString,fret=activeFret;
    switch(event.key){
      case 'ArrowLeft':string=clamp(string+1,1,strings.length);break;
      case 'ArrowRight':string=clamp(string-1,1,strings.length);break;
      case 'ArrowUp':fret=fret==='mute'||fret===0?'mute':fret-1;break;
      case 'ArrowDown':fret=fret==='mute'?0:Math.min(highest,fret+1);break;
      case 'Home':fret=0;break;
      case 'End':fret=highest;break;
      default:return;
    }
    event.preventDefault();
    revealFret(fret);
    buttons.get(cellKey(string,fret))?.focus();
  });
  input.addEventListener('change',()=>showStart(input.valueAsNumber));
  input.addEventListener('keydown',event=>{
    if(event.key!=='Enter')return;
    event.preventDefault();showStart(input.valueAsNumber);
  });
  previous.addEventListener('click',()=>showStart(start-shown+1));
  next.addEventListener('click',()=>showStart(start+shown-1));
  draw();
  return {setFrets,getFrets:()=>[...values]};
}
