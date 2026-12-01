import {STRUM_DIVISIONS,STRUM_STROKES,defaultStrumming,strumCell,strumPatternForDuration,changeStrumDivision,strumCellCount,rhythmSymbol} from './strumming.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

function beatLabel(at,meter){
  const pulse=at*meter[1]/4,whole=Math.floor(pulse+1e-7),fraction=pulse-whole;
  if(Math.abs(fraction)<1e-7)return String(whole+1);
  for(const denom of [2,3,4,6,8,12,16,24,32]) {
    const n=Math.round(fraction*denom);
    if(Math.abs(n/denom-fraction)<1e-7)return `${whole+1}+${n}/${denom}`;
  }
  return (pulse+1).toLocaleString('nl-NL',{maximumFractionDigits:3});
}

const examples={
  eighth:{division:2,cells:['down','up']},
  funk:{division:4,cells:['down','rest','mute','up','palm-down','hold','mute','up']},
  bass:{division:2,cells:['bass','hold','down','hold','bass-fifth','hold','down','up']},
  roll:{division:2,cells:['roll-down','hold','roll-up','hold']},
};

export function openStrummingEditor({symbol,duration,at=0,meter=[4,4],measure='',pattern}){
  const fixed=rhythmSymbol(symbol);
  let draft=strumPatternForDuration(pattern,duration)??defaultStrumming(duration,symbol),index=0;
  const modal=document.createElement('dialog');
  modal.className='strumming-editor modal';
  modal.setAttribute('aria-labelledby','strumming-title');
  modal.innerHTML=`<form method="dialog"><h2 id="strumming-title">Aanslag · ${esc(fixed==='rest'?'R':fixed==='mute'?'X':symbol)}</h2>${measure?`<p class="strumming-position">${esc(measure)}</p>`:''}
      <div class="strumming-controls"><label>Onderverdeling <select name="strumDivision">${STRUM_DIVISIONS.filter(([division])=>strumCellCount(duration,division)<=256).map(([division,label])=>`<option value="${division}">${label}</option>`).join('')}</select></label>
      ${fixed?'':`<label>Voorbeeld <select name="strumPreset"><option value="">Kies een patroon</option><option value="eighth">Achtsten ↓ ↑</option><option value="funk">Funk met X</option><option value="bass">Bas en akkoord</option><option value="roll">Arpeggio</option></select></label>`}
      </div>
      <div class="strumming-grid" role="group" aria-label="Stappen binnen de maat"></div>
      <div class="strumming-tools" role="group" aria-label="Aanslag op de geselecteerde stap"></div>
      ${fixed?'':`<fieldset class="strumming-bass"><legend>Snaren voor de bas</legend><div class="strumming-bass-strings">${[6,5,4,3,2,1].map(n=>`<label><input type="checkbox" name="bassString" value="${n}"> ${n}</label>`).join('')}</div><div class="strumming-bass-choices"><button type="button" class="button" data-bass-strings="all">Alle</button><button type="button" class="button" data-bass-strings="5,6">5 en 6</button><button type="button" class="button" data-bass-strings="4,5,6">4–6</button></div></fieldset>`}
      <p class="strumming-message" role="status"></p>
      <div class="modal-actions"><button value="cancel" class="button">Annuleren</button><button value="default" class="button">Standaardaanslag</button><button value="apply" class="button primary">Toepassen</button></div></form>`;
  const grid=modal.querySelector('.strumming-grid'),tools=modal.querySelector('.strumming-tools');
  const message=modal.querySelector('.strumming-message'),division=modal.querySelector('[name="strumDivision"]');
  const bassInputs=[...modal.querySelectorAll('[name="bassString"]')];
  function paint({focus}={}){
    division.value=String(draft.division);
    index=Math.min(index,draft.cells.length-1);
    grid.innerHTML=draft.cells.map((cell,i)=>{
      const name=beatLabel(at+i/draft.division,meter),stroke=STRUM_STROKES[cell.stroke];
      return `<button type="button" data-strum-step="${i}" class="strumming-step" aria-pressed="${index===i}" aria-label="Tel ${name}, ${stroke.label}${cell.accent?', accent':''}" title="Tel ${name} · ${stroke.label}"><small>${name}</small><strong>${stroke.glyph}${cell.accent?'<sup>›</sup>':''}</strong></button>`;
    }).join('');
    const available=fixed==='rest'?['rest','hold']:fixed==='mute'?['mute','rest','hold']:Object.keys(STRUM_STROKES);
    const cell=draft.cells[index];
    tools.innerHTML=available.map(stroke=>{
      const meta=STRUM_STROKES[stroke];
      return `<button type="button" class="button" data-strum-stroke="${stroke}" aria-pressed="${stroke===cell.stroke}" title="${meta.label}" aria-label="${meta.label}"><strong>${meta.glyph}</strong><small>${meta.label.split(' · ')[0]}</small></button>`;
    }).join('')+`<button type="button" class="button" data-strum-accent aria-pressed="${Boolean(cell.accent)}" ${['rest','hold'].includes(cell.stroke)?'disabled':''}><strong>›</strong><small>Accent</small></button>`;
    for(const input of bassInputs)input.checked=!draft.bassStrings||draft.bassStrings.includes(Number(input.value));
    if(focus)modal.querySelector(focus)?.focus();
  }
  function setStrings(strings){
    if(!strings.length){message.textContent='Kies minstens één snaar voor de bas.';return;}
    if(strings.length===6)delete draft.bassStrings;else draft.bassStrings=[...strings].sort((a,b)=>a-b);
    message.textContent='';
  }
  function chooseStroke(stroke, selector){
    draft.cells[index]=strumCell(stroke,draft.cells[index].accent);paint({focus:selector});
  }
  modal.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button)return;
    message.textContent='';
    if(button.dataset.strumStep!==undefined){
      index=Number(button.dataset.strumStep);paint({focus:`[data-strum-step="${index}"]`});
    }else if(button.dataset.strumStroke){
      chooseStroke(button.dataset.strumStroke,`[data-strum-stroke="${button.dataset.strumStroke}"]`);
    }else if(button.hasAttribute('data-strum-accent')){
      const cell=draft.cells[index];draft.cells[index]=strumCell(cell.stroke,!cell.accent);paint({focus:'[data-strum-accent]'});
    }else if(button.dataset.bassStrings){
      setStrings(button.dataset.bassStrings==='all'?[1,2,3,4,5,6]:button.dataset.bassStrings.split(',').map(Number));paint();
    }
  });
  modal.addEventListener('change',event=>{
    const field=event.target;
    try {
      if(field.name==='bassString')setStrings(bassInputs.filter(input=>input.checked).map(input=>Number(input.value)));
      if(field===division)draft=changeStrumDivision(draft,duration,Number(field.value));
      if(field.name==='strumPreset'&&examples[field.value]){
        const example=examples[field.value],count=strumCellCount(duration,example.division);
        if(count>256)throw Error('Dit patroon telt te veel stappen voor deze akkoordduur.');
        draft={...draft,division:example.division,cells:Array.from({length:count},(_,n)=>strumCell(example.cells[n%example.cells.length]))};
        field.value='';
      }
      paint();
    }catch(error){message.textContent=error.message;paint();}
  });
  grid.addEventListener('keydown',event=>{
    const key=event.key.toLowerCase();
    if(['arrowleft','arrowright','home','end'].includes(key)){
      event.preventDefault();
      index=Math.max(0,Math.min(draft.cells.length-1,key==='home'?0:key==='end'?draft.cells.length-1:index+(key==='arrowright'?1:-1)));
      paint({focus:`[data-strum-step="${index}"]`});
    }else{
      const stroke={r:'rest',x:'mute',d:'down',u:'up',b:'bass','-':'hold'}[key];
      if(stroke&&(!fixed||[fixed,'rest','hold'].includes(stroke))){
        event.preventDefault();chooseStroke(stroke,`[data-strum-step="${index}"]`);
      }
    }
  });
  document.body.append(modal);
  paint();modal.showModal();grid.querySelector('button')?.focus();
  return new Promise(resolve=>modal.addEventListener('close',()=>{
    const choice=modal.returnValue;modal.remove();
    resolve(choice==='apply'?{pattern:draft}:choice==='default'?{pattern:undefined}:null);
  },{once:true}));
}
