import {PRACTICE_EQ_FREQUENCIES as frequencies,PRACTICE_EQ_RANGE as range} from './practice-mix.mjs';
import {legacyPracticeEqPoints} from './practice-channel-eq.mjs';

const chart={width:600,height:222,first:48,last:574,top:21,bottom:182};
const labelHz=frequency=>frequency>=1000?`${frequency/1000}k`:String(frequency);
const labelDb=value=>`${value>0?'+':''}${value} dB`;
const limit=value=>Math.min(range.max,Math.max(range.min,value));
const x=index=>chart.first+index*(chart.last-chart.first)/(frequencies.length-1);
const y=value=>chart.top+(range.max-value)*(chart.bottom-chart.top)/(range.max-range.min);
const points=values=>values.map((value,index)=>`${x(index)},${y(value)}`).join(' ');
const valuesFor=mix=>mix.eq?.slice()??legacyPracticeEqPoints(mix).map(value=>Math.round(value*10)/10);

export function practiceEqSummary(mix){
  return `<svg class="eq-miniature" viewBox="0 0 64 22" fill="none" aria-hidden="true"><path d="M3 11h58" stroke="#88a3bc" stroke-dasharray="2 2"/><polyline points="${valuesFor(mix).map((value,index)=>`${4+index*6.2},${11-value*.68}`).join(' ')}" stroke="currentColor" stroke-width="1.5"/></svg>`;
}

export function practiceEqView(mix) {
  const values=valuesFor(mix),preamp=mix.preampDb??0;
  return `<fieldset class="mixer-eq" data-practice-eq><legend>Equalizer</legend>
    <label class="eq-preamp"><span>Preamp</span><input type="range" min="${range.min}" max="${range.max}" step="1" value="${preamp}" data-eq-preamp aria-label="Preamp in decibel" aria-valuetext="${labelDb(preamp)}"><output data-preamp-value>${labelDb(preamp)}</output></label>
    <div class="eq-chart"><svg viewBox="0 0 ${chart.width} ${chart.height}" aria-label="Grafische equalizer, tien banden" data-eq-chart>
      <rect class="eq-grid-band" x="${chart.first-13}" y="${chart.top}" width="${chart.last-chart.first+26}" height="${chart.bottom-chart.top}" rx="5"/>
      ${[12,6,0,-6,-12].map(db=>`<line class="eq-grid-line${db===0?' eq-grid-zero':''}" x1="${chart.first-13}" x2="${chart.last+13}" y1="${y(db)}" y2="${y(db)}"/><text x="29" y="${y(db)+4}" text-anchor="end">${db>0?'+':''}${db}</text>`).join('')}
      ${frequencies.map((frequency,index)=>`<line class="eq-grid-line" x1="${x(index)}" x2="${x(index)}" y1="${chart.top}" y2="${chart.bottom}"/><text x="${x(index)}" y="${chart.bottom+21}" text-anchor="middle">${labelHz(frequency)}</text>`).join('')}
      <polyline class="eq-curve" points="${points(values)}" data-eq-curve/>
      ${frequencies.map((frequency,index)=>`<circle class="eq-node" cx="${x(index)}" cy="${y(values[index])}" r="8" role="slider" tabindex="0" aria-label="${frequency} Hz" aria-orientation="vertical" aria-valuemin="${range.min}" aria-valuemax="${range.max}" aria-valuenow="${values[index]}" aria-valuetext="${labelDb(values[index])}" data-eq-node="${index}"><title>${frequency} Hz · ${labelDb(values[index])}</title></circle>`).join('')}
      <text class="eq-unit" x="14" y="13">dB</text><text class="eq-unit" x="${chart.last+15}" y="${chart.height-4}" text-anchor="end">Hz</text>
    </svg><div class="eq-chart-footer"><output data-eq-value aria-live="off"></output><button class="button text-button" type="button" data-eq-reset>EQ herstellen</button></div></div>
  </fieldset>`;
}

export function bindPracticeEq(root,mix,{onPreview}={}) {
  const editor=root.querySelector('[data-practice-eq]'),svg=editor.querySelector('[data-eq-chart]');
  const curve=svg.querySelector('[data-eq-curve]'),nodes=[...svg.querySelectorAll('[data-eq-node]')];
  const preamp=editor.querySelector('[data-eq-preamp]'),preampValue=editor.querySelector('[data-preamp-value]');
  const readout=editor.querySelector('[data-eq-value]'),values=valuesFor(mix);
  let active=0,drag,changedBands=false,changedPreamp=false,pending;
  const patch=()=>({...(changedBands?{eq:values.slice()}:{}),...(changedPreamp?{preampDb:preamp.valueAsNumber}:{})});
  const preview=()=>{
    if(!onPreview||pending!==undefined)return;
    pending=requestAnimationFrame(()=>{pending=undefined;onPreview(patch());});
  };
  const show=index=>{active=index;readout.textContent=`${frequencies[index]} Hz · ${labelDb(values[index])}`;};
  function update(index,value){
    values[index]=limit(value);
    const node=nodes[index];
    node.setAttribute('cy',y(values[index]));
    node.setAttribute('aria-valuenow',values[index]);
    node.setAttribute('aria-valuetext',labelDb(values[index]));
    node.firstElementChild.textContent=`${frequencies[index]} Hz · ${labelDb(values[index])}`;
  }
  function set(index,value){
    if(values[index]===value)return;
    update(index,value);
    changedBands=true;
    curve.setAttribute('points',points(values));
    show(index);
    preview();
  }
  const indexAt=event=>{
    const target=event.target.closest('[data-eq-node]');
    return target?Number(target.dataset.eqNode):undefined;
  };
  svg.addEventListener('focusin',event=>{const index=indexAt(event);if(index!==undefined)show(index);});
  svg.addEventListener('pointerdown',event=>{
    const index=indexAt(event);
    if(index===undefined||event.button!==0||drag)return;
    const height=svg.getBoundingClientRect().height;
    if(!height)return;
    drag={id:event.pointerId,index,clientY:event.clientY,gain:values[index],height};
    nodes[index].focus();svg.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  svg.addEventListener('pointermove',event=>{
    if(!drag||drag.id!==event.pointerId)return;
    const gain=drag.gain+(drag.clientY-event.clientY)*chart.height/drag.height*(range.max-range.min)/(chart.bottom-chart.top);
    set(drag.index,limit(Math.round(gain)));
  });
  const endDrag=event=>{if(drag?.id===event.pointerId)drag=undefined;};
  for(const type of ['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(type,endDrag);
  svg.addEventListener('dblclick',event=>{const index=indexAt(event);if(index!==undefined)set(index,0);});
  svg.addEventListener('keydown',event=>{
    const index=indexAt(event);
    if(index===undefined)return;
    const value={ArrowUp:values[index]+1,ArrowDown:values[index]-1,PageUp:values[index]+3,PageDown:values[index]-3,Home:range.min,End:range.max,Backspace:0}[event.key];
    if(value===undefined)return;
    event.preventDefault();set(index,limit(Math.round(value)));
  });
  preamp.addEventListener('input',()=>{
    const value=labelDb(preamp.valueAsNumber);
    preampValue.textContent=value;preamp.setAttribute('aria-valuetext',value);
    changedPreamp=true;preview();
  });
  editor.querySelector('[data-eq-reset]').addEventListener('click',()=>{
    values.forEach((_,index)=>update(index,0));
    curve.setAttribute('points',points(values));
    show(active);changedBands=true;preview();
  });
  show(0);
  return {patch,dispose(){if(pending!==undefined)cancelAnimationFrame(pending);}};
}
