import {createEnsembleEngraver,notationInstrument} from './notation.mjs';
import {partDisplayNames,partSymbol} from './workspace-shell.mjs';

const views=new WeakMap();
const sameBeat=(a,b)=>Math.abs(a-b)<1e-6;
const node=(tag,className,text)=>{
  const element=document.createElement(tag);
  element.className=className;
  if(text!==undefined)element.textContent=text;
  return element;
};

function ensemblePartName(part, text){
  const heading=node('div','ensemble-track-name');
  heading.title=text;
  heading.insertAdjacentHTML('afterbegin',partSymbol(part));
  const label=node('span','ensemble-track-label');
  for(const word of text.split(/\s+/)){
    if(label.childNodes.length)label.append(' ');
    label.append(node('span','ensemble-track-word',word));
  }
  heading.append(label);
  return heading;
}

export function matchingMeasureGrid(reference,measures){
  return reference.length===measures.length&&reference.every((bar,index)=>{
    const other=measures[index];
    return sameBeat(bar.start,other.start)&&sameBeat(bar.length,other.length)&&bar.numerator===other.numerator&&bar.denominator===other.denominator;
  });
}

export function ensembleSystems(measureCount,width){
  const perSystem=width>=1050?4:width>=770?3:2;
  const systems=[];
  for(let first=0;first<measureCount;first+=perSystem){
    systems.push(Array.from({length:Math.min(perSystem,measureCount-first)},(_,index)=>first+index));
  }
  return systems;
}

export const compactEnsembleHeight=height=>height>0&&height<540;

function structure(bar){
  return [bar.segno?'𝄋':'',bar.coda?'𝄌':'',bar.sectionLetter,bar.sectionName??bar.section].filter(Boolean).join(' · ');
}

/** Use the active part's playback measure grid. Scrolling and repeat jumps
 * only engrave the systems being approached or played. */
export function renderEnsembleSheet(container,{tracks,activePartId,scrollContainer=container.closest('.sheet-scroll')??container,width=scrollContainer.clientWidth,height=scrollContainer.clientHeight,initialMeasure=0,analysisBand}={}){
  const lead=tracks?.find(track=>track.score.parts[0]?.id===activePartId);
  if(!lead?.score.measures?.length)throw Error('Kies een partij met maten om de partituur te bekijken.');
  views.get(container)?.destroy();
  const measures=lead.score.measures;
  const viewport=Math.max(300,Math.floor(width||900)),margin=viewport<700?8:16,labelWidth=viewport<640?94:126;
  const minimumMusicWidth=viewport-margin*2-labelWidth-20;
  const names=partDisplayNames(tracks.map(track=>track.score.parts[0]));
  const warnings=tracks.filter(track=>!matchingMeasureGrid(measures,track.score.measures)).map(track=>track.score.parts[0].name);
  const compact=compactEnsembleHeight(height);
  const engraver=createEnsembleEngraver(tracks,measures,{compact});
  const stack=node('div','ensemble-stack'),byMeasure=[],systems=[],queue=new Set();
  let selected,selectedRange,selectedNotes=new Set(),selectedChords=new Set();
  function paintSelection(surface){
    const inRange=measure=>Boolean(selectedRange&&measure>=selectedRange.first&&measure<=selectedRange.last);
    for(const button of surface.querySelectorAll('[data-ensemble-select-measure]'))
      button.setAttribute('aria-pressed',String(inRange(Number(button.dataset.ensembleSelectMeasure))));
    for(const bar of surface.querySelectorAll('.ensemble-track-bar'))
      bar.toggleAttribute('data-selected',inRange(Number(bar.dataset.measureIndex)));
    for(const track of surface.querySelectorAll('[data-ensemble-part]')){
      const active=track.dataset.ensemblePart===activePartId;
      for(const note of track.querySelectorAll('[data-note-id]'))
        note.setAttribute('aria-pressed',String(active&&selectedNotes.has(note.dataset.noteId)));
      for(const chord of track.querySelectorAll('[data-chord-beat]'))
        chord.setAttribute('aria-pressed',String(active&&selectedChords.has(Number(chord.dataset.chordBeat))));
      for(const rest of track.querySelectorAll('[data-rest-id]'))
        rest.setAttribute('aria-pressed',String(active&&selected?.restId===rest.dataset.restId));
    }
  }
  stack.style.setProperty('--ensemble-margin',`${margin}px`);
  stack.style.setProperty('--ensemble-label-width',`${labelWidth}px`);
  stack.toggleAttribute('data-ensemble-compact',compact);
  const estimatedHeight=44+tracks.reduce((height,{score,settings})=>{
    const {staff,tab}=notationInstrument(score.parts[0],settings);
    return height+(staff?(compact?65:84):0)+(tab?(compact?73:88):0)+20+(analysisBand?23:0);
  },0);
  if(warnings.length){
    const note=node('p','ensemble-grid-note',`Andere maatindeling. De partituur volgt ${lead.score.parts[0].name}.`);
    note.title=warnings.join(', ');
    stack.append(note);
  }
  for(const [number,indices] of ensembleSystems(measures.length,viewport).entries()){
    const element=node('section','ensemble-system');
    const first=indices[0]+1,last=indices.at(-1)+1;
    element.dataset.ensembleFirst=first;
    element.dataset.ensembleLast=last;
    element.dataset.ensembleSystem=number+1;
    element.dataset.ensemblePending='';
    element.style.setProperty('--ensemble-estimate',`${estimatedHeight}px`);
    element.setAttribute('aria-label',`Maten ${measures[first-1].label??first}–${measures[last-1].label??last}`);
    const system={element,indices,mounted:false,positions:[]};
    systems.push(system);
    for(const index of indices)byMeasure[index]=system;
    stack.append(element);
  }
  container.replaceChildren(stack);

  function draw(system){
    if(system.mounted)return;
    const {element,indices}=system;
    const music=node('div','ensemble-music');
    const header=node('div','ensemble-measure-row');
    header.append(node('span','ensemble-measure-spacer'));
    for(const index of indices){
      const bar=measures[index],label=bar.label??index+1;
      const select=node('button','ensemble-measure-title',String(label));
      select.type='button';select.dataset.ensembleSelectMeasure=index;
      select.setAttribute('aria-label',`Maat ${label}`);
      const mark=structure(bar);
      if(mark)select.append(node('span','ensemble-structure',mark));
      header.append(select);
    }
    music.append(header);

    const holders=tracks.map(({score}, index)=>{
      const part=score.parts[0],row=node('div','ensemble-track');
      row.dataset.ensemblePart=part.id;
      row.toggleAttribute('data-ensemble-active',part.id===activePartId);
      row.setAttribute('role','group');row.setAttribute('aria-label',names[index]);
      row.append(ensemblePartName(part,names[index]));
      const bars=indices.map(index=>{
        const bar=node('div','music-bar ensemble-track-bar');
        bar.dataset.measure=String(index+1);bar.dataset.measureIndex=index;
        bar.dataset.measureLabel=measures[index].label??index+1;
        row.append(bar);
        return bar;
      });
      music.append(row);
      return bars;
    });
    element.append(music);
    let drawing;
    try { drawing=engraver.draw(indices,minimumMusicWidth,holders); }
    catch(error) { music.remove();throw error; }
    if(analysisBand)for(const [trackIndex,track] of tracks.entries()){
      if(!indices.some(index=>track.analysisBands?.[index]?.key||track.analysisBands?.[index]?.rows.length))continue;
      for(const [column,bar] of holders[trackIndex].entries()){
        const analysis=track.analysisBands[indices[column]],band=analysisBand(analysis),harmony=bar.querySelector(':scope>.harmony');
        if(harmony)harmony.after(band);
        else bar.prepend(band);
      }
    }
    const {widths,anchors}=drawing;
    music.style.setProperty('--ensemble-columns',`var(--ensemble-label-width) ${widths.map(value=>`${value}px`).join(' ')}`);
    music.style.width=`${labelWidth+widths.reduce((sum,value)=>sum+value,0)}px`;
    const overlay=node('div','ensemble-playback-grid');
    overlay.setAttribute('aria-hidden','true');
    overlay.append(node('span','ensemble-overlay-spacer'));
    system.positions=indices.map((index,column)=>{
      const position=node('div','ensemble-playback-position');
      position.dataset.ensembleMeasure=index+1;
      position.dataset.playbackAnchors=JSON.stringify(anchors[column]);
      overlay.append(position);
      return position;
    });
    music.append(overlay);
    paintSelection(music);
    delete element.dataset.ensemblePending;
    system.mounted=true;
    queue.delete(system);
    observer?.unobserve(element);
  }

  let scheduled=0,disposed=false;
  const pending=new Map(systems.map(system=>[system.element,system]));
  function drawNext(){
    scheduled=0;
    const next=queue.values().next().value;
    if(disposed||!next)return;
    try { draw(next); } catch(error) {
      queue.delete(next);
      observer?.unobserve(next.element);
      delete next.element.dataset.ensemblePending;
      next.element.textContent=error.message;
    }
    if(queue.size)scheduled=requestAnimationFrame(drawNext);
  }
  const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
    for(const entry of entries){
      const system=pending.get(entry.target);
      if(system?.mounted)continue;
      if(entry.isIntersecting)queue.add(system);
      else queue.delete(system);
    }
    if(queue.size&&!scheduled)scheduled=requestAnimationFrame(drawNext);
  },{root:scrollContainer,rootMargin:'180px 0px'});
  const ensureMeasure=index=>{
    const system=byMeasure[index];
    if(disposed||!system)return undefined;
    draw(system);
    return system.positions[index-system.indices[0]];
  };
  const view={measures:measures.length,pages:systems.length,warnings,ensureMeasure,systemForMeasure:index=>byMeasure[index]?.element,setSelection(value,{noteIds=[],chordBeats=[]}={}){
    selected=value;
    selectedRange=['measure','line','page'].includes(value?.kind)?value:null;
    selectedNotes=new Set(noteIds);
    selectedChords=new Set(chordBeats);
    paintSelection(stack);
  },destroy(){
    disposed=true;
    observer?.disconnect();
    if(scheduled)cancelAnimationFrame(scheduled);
    queue.clear();
    if(views.get(container)===view)views.delete(container);
  }};
  views.set(container,view);
  try{
    ensureMeasure(Math.min(measures.length-1,Math.max(0,Number(initialMeasure)||0)));
    if(observer)for(const system of systems)if(!system.mounted)observer.observe(system.element);
  }catch(error){view.destroy();throw error;}
  return view;
}
