import {PLAYBACK_PRESETS,playbackPreset} from './instruments.mjs';
import {RECORDING_BANKS,recordingBank} from './recording-library.mjs';
import {recordingSymbol,recordingSymbolContent} from './recording-symbols.mjs';

const categoryLabels={
  strings:'Snaarinstrumenten',wind:'Blaasinstrumenten',keys:'Toetsinstrumenten',
  percussion:'Slagwerk',electronic:'Elektronische instrumenten',generic:'MS Basic · algemene klanken',legacy:'Geen opname',
};
const acousticCategories={aerophone:'wind',chordophone:'strings',idiophone:'percussion',membranophone:'percussion',electrophone:'electronic'};
const typeByFamily={Gitaar:'Gitaar',Basgitaren:'Basgitaar',Drumstellen:'Drumstel'};
const variants=[
  [/^electric-guitar-fsbs-/,'Elektrische gitaar'],[/^guitar-banjo-/,'Gitaarbanjo'],[/^bagpipe-/,'Doedelzak'],
  [/^(grand|upright)-piano-/,'Piano'],[/^harpsichord-/,'Klavecimbel'],
  [/^(chamber|pipe)-organ$/,'Orgel'],[/^(hohner-pianet|wurlitzer|yamaha-cp)/,'Elektrische piano'],
  [/^fm-/,'FM-synthesizer'],[/^button-accordion-/,'Accordeon'],
  [/^(alto-|bass-)?flute-/,'Dwarsfluit'],[/^piccolo-/,'Piccolo'],[/^recorder-/,'Blokfluit'],
  [/^(bass-)?clarinet-/,'Klarinet'],[/^(soprano|alto|tenor|baritone|bass)-sax-|^saxello-/,'Saxofoon'],
  [/^(bass|tenor)-trombone$/,'Trombone'],[/^contrabass-tuba-/,'Tuba'],[/^trumpet-/,'Trompet'],
  [/^french-horn-/,'Hoorn'],[/^harmonica-/,'Mondharmonica'],[/^ocarina-/,'Ocarina'],
  [/^(concert|lever)-harp$/,'Harp'],[/^psaltery-/,'Psalterium'],[/^ukulele-/,'Ukulele'],
  [/^kalimba-/,'Kalimba'],[/^mbira-|^nyunga-nyunga$/,'Mbira'],
  [/^clash-cymbals$|^suspended-cymbal$/,'Bekken'],[/^rope-tension-snare$|^snare-drum$/,'Snaredrum'],
  [/^(conga|quinto|tumba)$/,'Conga'],[/^tom-/,'Tom'],[/^shaker-/,'Shaker'],
];
const compare=(a,b)=>a.localeCompare(b,'nl',{sensitivity:'base',numeric:true});
const key=label=>label.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/đ/g,'d').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const byBankId=new Map(RECORDING_BANKS.map(bank=>[bank.id,bank]));

function instrumentGroup(bank){
  // The selector groups familiar playing interfaces, including piano and organ.
  // Original acoustic classifications remain in the recording metadata.
  const model=byBankId.get(bank.techniqueOf)??bank;
  const category=['Toetsinstrumenten','Elektromechanische toetsen'].includes(model.family)?'keys':acousticCategories[model.category];
  const typeLabel=variants.find(([pattern])=>pattern.test(model.id))?.[1]??typeByFamily[model.family]??model.name.split(' · ')[0];
  return {category,type:key(typeLabel),typeLabel};
}

const entries=RECORDING_BANKS.map(bank=>({id:`gc:${bank.id}`,label:bank.name,bank,...instrumentGroup(bank)}));
const byPresetId=new Map(entries.map(entry=>[entry.id,entry]));
const grouped=Map.groupBy(entries,entry=>entry.category);
const categories=Object.entries(categoryLabels).flatMap(([id,label])=>{
  if(!grouped.has(id))return [];
  const types=[...Map.groupBy(grouped.get(id),entry=>entry.type)].map(([type,recordings])=>({
    id:type,label:recordings[0].typeLabel,
    recordings:recordings.toSorted((a,b)=>compare(a.bank.name,b.bank.name)),
  })).sort((a,b)=>compare(a.label,b.label));
  return [{id,label,types}];
});
const genericTypes=[...Map.groupBy(PLAYBACK_PRESETS,preset=>preset.family)].map(([family,presets])=>({
  id:key(family),label:family,recordings:presets.map(preset=>({
    id:`ms-basic:${preset.id}`,label:preset.label,generic:true,preset,
  })).sort((a,b)=>compare(a.label,b.label)),
}));
const genericCategory={id:'generic',label:categoryLabels.generic,types:genericTypes};
const allCategories=[...categories,genericCategory];

function genericCounterpart(value){
  const preset=playbackPreset(value);
  if(preset.generic)return preset.id;
  const same=PLAYBACK_PRESETS.find(row=>row.id===preset.id)??PLAYBACK_PRESETS.find(row=>
    row.bankMSB===0&&row.bankLSB===0&&row.program===preset.program&&row.isDrum===preset.isDrum);
  return same?`ms-basic:${same.id}`:undefined;
}

export function recordingSelection(value){
  const preset=playbackPreset(value),bank=recordingBank(preset);
  if(preset.generic)return {category:'generic',type:key(preset.family),presetId:preset.id,generic:true};
  const known=bank&&byPresetId.get(`gc:${bank.id}`);
  return known?{category:known.category,type:known.type,presetId:preset.id,bank}:
    {category:'legacy',type:'huidige-klank',presetId:preset.id,bank:undefined,label:preset.label};
}

/** Return the menu for one editor, including its valid older selection. */
export function recordingChoices(value){
  const selected=recordingSelection(value);
  if(selected.generic)return {selected,categories:allCategories};
  if(!selected.bank)return {selected,categories:[...allCategories,{
    id:'legacy',label:categoryLabels.legacy,types:[{id:selected.type,label:categoryLabels.legacy,recordings:[{
      id:selected.presetId,label:`${selected.label} · geen opname`,
    }]}],
  }]};
  if(selected.presetId===`gc:${selected.bank.id}`)return {selected,categories:allCategories};
  // Keep the identity of an older General MIDI alias on unchanged Apply.
  const menu=allCategories.map(category=>category.id!==selected.category?category:{...category,types:category.types.map(type=>
    type.id!==selected.type?type:{...type,recordings:type.recordings.map(row=>row.bank===selected.bank?{...row,id:selected.presetId}:row)})});
  return {selected,categories:menu};
}

const escape=value=>String(value).replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const levels=['category','type','recording'];
const choiceSelector='[data-recording-choice]';

function rowsFor(menu,selection){
  const types=menu.find(row=>row.id===selection.category).types;
  const recordings=types.find(row=>row.id===selection.type).recordings;
  return {category:menu,type:types,recording:recordings};
}

function currentId(selection,level){
  return level==='recording'?selection.presetId:selection[level];
}

export function chooseRecording(menu,previous,level,id){
  if(!levels.includes(level)||id===currentId(previous,level))return previous;
  const category=menu.find(row=>row.id===(level==='category'?id:previous.category));
  if(!category)return previous;
  if(level==='category'&&id==='generic'){
    const presetId=genericCounterpart(previous.presetId);
    if(presetId)return recordingSelection(presetId);
  }
  let type=category.types.find(row=>row.id===(level==='type'?id:previous.type));
  if(!type&&level==='category')type=category.types[0];
  if(!type)return previous;
  let recording=type.recordings.find(row=>row.id===(level==='recording'?id:previous.presetId));
  if(!recording&&level!=='recording'){
    const defaults=type.recordings.filter(row=>row.bank?.defaultFor!==undefined).toSorted((a,b)=>a.bank.defaultFor-b.bank.defaultFor);
    recording=defaults[0]??type.recordings[0];
  }
  if(!recording)return previous;
  return recording.generic?recordingSelection(recording.id):{category:category.id,type:type.id,presetId:recording.id,bank:recording.bank};
}

function choices(level,items,selection){
  const drawings=items.map(row=>{
    const category=level==='category'?row.id:selection.category;
    const type=level==='type'?row.id:selection.type;
    return recordingSymbolContent(level,category,type,row.bank);
  });
  const duplicates=level==='recording'?Map.groupBy(drawings.keys(),index=>drawings[index]):new Map();
  return items.map((row,index)=>{
    const pressed=row.id===currentId(selection,level);
    const drawing=drawings[index],matches=duplicates.get(drawing);
    const take=matches?.length>1?matches.indexOf(index)+1:undefined;
    const symbol=recordingSymbol(drawing,take);
    return `<button type="button" class="recording-choice" data-recording-choice="${escape(row.id)}" aria-pressed="${pressed}" tabindex="${pressed?0:-1}">${symbol}<span>${escape(row.label)}</span></button>`;
  }).join('');
}

const kindOf=selection=>selection.generic?'generic':selection.bank?'recording':'unavailable';
const recordingLabel=(selection,label)=>selection.generic?'Klank':label;

export function recordingSelector(value,{label='Opname',details=''}={}){
  const {selected,categories:menu}=recordingChoices(value);
  const rows=rowsFor(menu,selected);
  const labels={category:'Categorie',type:'Instrument',recording:recordingLabel(selected,label)};
  const flowArrow='<svg class="recording-flow-arrow" viewBox="0 0 24 12" width="24" height="12" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 6h18m-4-4 4 4-4 4"/></svg>';
  return `<div class="recording-selector" data-recording-selector data-recording-kind="${kindOf(selected)}" data-recording-label="${escape(label)}">
    ${levels.map(level=>`<div class="recording-column">
      <div class="recording-column-title" ${level==='recording'?'data-recording-column-label':''}>${escape(labels[level])}${level==='recording'?'':flowArrow}</div>
      <div class="recording-list" data-recording-list="${level}" role="group" aria-label="${escape(labels[level])}">${choices(level,rows[level],selected)}</div>
      ${level==='recording'?`<div data-sample-details>${details}</div>`:''}
    </div>`).join('')}
    <input type="hidden" name="instrumentPreset" value="${escape(selected.presetId)}">
  </div>`;
}

function revealChoice(list,button){
  const bounds=list.getBoundingClientRect(),row=button.getBoundingClientRect();
  if(row.top<bounds.top+4)list.scrollTop+=row.top-bounds.top-4;
  else if(row.bottom>bounds.bottom-4)list.scrollTop+=row.bottom-bounds.bottom+4;
}

function focusChoice(list,button){
  const previous=list.querySelector('[tabindex="0"]');
  if(previous)previous.tabIndex=-1;
  button.tabIndex=0;
}

export function bindRecordingSelector(root,{onPresetChange}={}){
  const container=root.matches?.('[data-recording-selector]')?root:root.querySelector('[data-recording-selector]');
  const preset=container.querySelector('[name="instrumentPreset"]');
  const {selected,categories:menu}=recordingChoices(preset.value);
  const lists=levels.map(level=>container.querySelector(`[data-recording-list="${level}"]`));
  let selection=selected;

  for(const [index,level] of levels.entries()){
    const list=lists[index];
    const activeChoice=()=>list.querySelector('[aria-pressed="true"]');
    revealChoice(list,activeChoice());

    list.addEventListener('click',event=>{
      const button=event.target.closest(choiceSelector);
      if(!button)return;
      const next=chooseRecording(menu,selection,level,button.dataset.recordingChoice);
      if(next===selection)return;
      activeChoice().setAttribute('aria-pressed','false');
      button.setAttribute('aria-pressed','true');
      focusChoice(list,button);
      selection=next;
      preset.value=selection.presetId;
      container.dataset.recordingKind=kindOf(selection);
      const toneLabel=recordingLabel(selection,container.dataset.recordingLabel);
      lists[2].setAttribute('aria-label',toneLabel);
      container.querySelector('[data-recording-column-label]').textContent=toneLabel;
      const rows=rowsFor(menu,selection);
      for(let downstream=index+1;downstream<levels.length;downstream++){
        const child=levels[downstream],childList=lists[downstream];
        childList.innerHTML=choices(child,rows[child],selection);
        childList.scrollTop=0;
        revealChoice(childList,childList.querySelector('[aria-pressed="true"]'));
      }
      onPresetChange?.(preset.value);
    });

    list.addEventListener('keydown',event=>{
      if(!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
      const buttons=[...list.querySelectorAll(choiceSelector)];
      const current=buttons.indexOf(event.target);
      if(current===-1)return;
      const positions={Home:0,End:buttons.length-1,ArrowUp:Math.max(0,current-1),ArrowDown:Math.min(buttons.length-1,current+1)};
      const button=buttons[positions[event.key]];
      event.preventDefault();
      focusChoice(list,button);
      button.focus({preventScroll:true});
      revealChoice(list,button);
    });

    list.addEventListener('focusout',event=>{
      if(!list.contains(event.relatedTarget))focusChoice(list,activeChoice());
    });
  }
}
