import './workspace-styles.mjs';
import {applyInterfaceAppearance, bindInterfaceAppearance} from './interface-appearance.mjs';
import {bindRibbonDisclosureScroll, revealRibbonElement} from './ribbon-disclosure-scroll.mjs';
import {filterRibbonCommands, findRibbonCommand, updateRibbonLegend} from './audit-c-workspace.mjs';
import {ICON_GENRES,setIconGenre,uiIcon} from './ui-icons.mjs';
import {resolveShortcut} from './renderer/keyboard-shortcuts.mjs';
import {createGenreTextView} from './renderer/genre-text-view.mjs';
import {asciiPitchText} from './project-genre.mjs';

bindInterfaceAppearance();
bindRibbonDisclosureScroll(document);
const api=globalThis.guitarist,content=document.querySelector('#tool-content'),status=document.querySelector('#tool-status');
const disclosures=new Map();
let commandQuery="";
let focusedCommandRequest=0;
let tool,revision=-1,pending=null,working=false,dockArea='ribbon',relayQueue=Promise.resolve(),queuedCount=0,lastSucceeded=true;
const genreTextView=createGenreTextView(document);
const controls=()=>[...content.querySelectorAll('input:not([data-c-filter]),select,textarea')];
const disclosureKey=details=>details.dataset.ribbonTask??details.querySelector(':scope>summary')?.textContent.trim();
function snapshot(panel){
  if(!panel||typeof panel.html!=='string')return;
  dockArea=panel.dockArea||'ribbon';
  if(panel.appearance)applyInterfaceAppearance(panel.appearance);
  const active=document.activeElement;
  const editing=content.contains(active)&&active.matches('input:not([type=checkbox],[type=radio],[data-c-filter]),textarea')&&active.value!==active.defaultValue;
  if(editing&&!panel.stale){pending=panel;status.textContent='De muziekselectie is gewijzigd. Rond je invoer af om de nieuwe selectie te zien.';return;}
  const inside=content.contains(active);
  const focused=controls().indexOf(active),scroll=content.scrollTop,searchFocused=inside&&active.matches('[data-c-filter]');
  const commandFocused=inside&&active.matches('button[data-action]')?active.dataset.action:null;
  content.innerHTML=panel.html;revision=panel.revision;pending=null;content.scrollTop=scroll;
  const genre=content.querySelector('svg.ui-icon[data-genre]')?.dataset.genre;
  if(ICON_GENRES.includes(genre))genreTextView.setGenre(genre);
  if(ICON_GENRES.includes(genre)&&document.documentElement.dataset.genre!==genre){
    document.documentElement.dataset.genre=genre;
    setIconGenre(genre);
    document.querySelector('#tool-drag').innerHTML=uiIcon('move');
    document.querySelector('#dock-self').innerHTML=uiIcon('dock')+'Vastzetten';
    document.querySelector('#hide-self').innerHTML=uiIcon('close');
  }
  content.inert=Boolean(panel.disabled);
  for(const details of content.querySelectorAll('details')){const key=disclosureKey(details);if(disclosures.has(key))details.open=disclosures.get(key);}
  const search=content.querySelector('[data-c-filter]');
  if(search){
    if(panel.commandTarget?.serial>focusedCommandRequest&&!panel.disabled)commandQuery='';
    search.value=commandQuery;
    filterRibbonCommands(content,commandQuery);
    if(searchFocused)search.focus({preventScroll:true});
  }
  if(focused>=0)controls()[focused]?.focus({preventScroll:true});
  if(panel.commandTarget?.serial>focusedCommandRequest&&!panel.disabled){
    const target=findRibbonCommand(content,panel.commandTarget.action);
    if(target){
      focusedCommandRequest=panel.commandTarget.serial;
      target.focus({preventScroll:true});
      revealRibbonElement(target);
    }
  }else if(commandFocused)findRibbonCommand(content,commandFocused)?.focus({preventScroll:true});
  status.textContent=panel.stale?'De selectie is gewijzigd. De oude invoer is niet op een andere selectie toegepast.':panel.selection||'';
}
const relay=message=>{
  const queued=queuedCount>0;if(!queued)lastSucceeded=true;queuedCount++;working=true;content.setAttribute('aria-busy','true');
  const execute=async()=>{try{if(queued&&!lastSucceeded){status.textContent='Controleer de gewijzigde selectie en kies je bewerking opnieuw.';return;}const result=await api.toolRequest({op:'relay',message:{...message,revision}});lastSucceeded=result?.ok!==false&&!result?.stale;if(result?.error)status.textContent=result.error;}catch(error){lastSucceeded=false;status.textContent=error.message;}finally{queuedCount--;working=queuedCount>0;if(!working)content.removeAttribute('aria-busy');}};
  relayQueue=relayQueue.then(execute,execute);return relayQueue;
};
document.querySelector('#dock-self').addEventListener('click',()=>api.toolRequest({op:'dock-self',area:dockArea}));
document.querySelector('#hide-self').addEventListener('click',()=>api.toolRequest({op:'hide-self'}));
document.querySelector('#tool-drag').addEventListener('dragstart',event=>{event.dataTransfer.setData('application/x-guitarist-tool',tool);event.dataTransfer.setData('text/plain','guitarist-tool:'+tool);event.dataTransfer.effectAllowed='move';});
document.querySelector('#tool-drag').addEventListener('dragend',()=>api.toolRequest({op:'end-drag'}));
content.addEventListener('toggle',event=>{
  const details=event.target;
  if(details.matches('details')&&content.contains(details))disclosures.set(disclosureKey(details),details.open);
},true);
content.addEventListener('click',event=>{
  const button=event.target.closest('[data-action]');if(!button||button.disabled||button.getAttribute('aria-disabled')==='true')return;event.preventDefault();
  relay({kind:'action',action:button.dataset.action});
});
function commit(control){
  if(!control.matches('input:not([data-c-filter]),select,textarea')||control.disabled)return;
  const values=controls().map(row=>({value:row.value,checked:row.checked,tag:row.tagName,name:row.name}));
  relay({kind:'control',index:controls().indexOf(control),values});
  if(control.tagName==='INPUT'||control.tagName==='TEXTAREA')control.defaultValue=control.value;
  if(['checkbox','radio'].includes(control.type))control.defaultChecked=control.checked;
  if(pending){const next=pending;pending=null;snapshot({...next,stale:true});}
}
content.addEventListener('change',event=>commit(event.target));
content.addEventListener('input',event=>{if(event.target.matches('[data-c-filter]')){commandQuery=event.target.value;filterRibbonCommands(content,commandQuery);return;}if(event.target.name==='instrumentSearch'){const query=asciiPitchText(event.target.value).trim().toLocaleLowerCase('nl'),select=event.target.form?.elements.instrumentPreset;if(select)for(const option of select.options)option.hidden=!option.selected&&!asciiPitchText(option.textContent).toLocaleLowerCase('nl').includes(query);}});
content.addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target.matches('input,select')){event.preventDefault();commit(event.target);}});
for(const eventType of ['focusin','pointerover'])content.addEventListener(eventType,event=>{
  const button=event.target.closest('[data-c-command]');
  if(button)updateRibbonLegend(content,button);
});
document.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();api.toolRequest({op:'hide-self'});}});
document.addEventListener('keydown',event=>{const key=resolveShortcut(event,['global']);if(key&&['undo','redo'].includes(key.action)){event.preventDefault();relay({kind:'history',action:key.action});}});
api.onToolSnapshot(snapshot);
const ready=await api.toolRequest({op:'ready'});tool=ready.key;document.querySelector('#workspace').dataset.ribbonTab=tool;document.querySelector('#tool-title').textContent=ready.title;snapshot(ready.snapshot);
