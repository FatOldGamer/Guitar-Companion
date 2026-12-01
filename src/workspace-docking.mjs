import {DOCK_LAYOUT_STORAGE_KEY,DOCK_TOOLS,defaultDockLayout,normalizeDockLayout,updateDockLayout} from './dock-layout.mjs';
export function createWorkspaceDocking({api,buildPanel,context,activate,controls,action,render,notify}){
  let layout=defaultDockLayout(),windows=[],queued=false,revision=0;
  const cached=new Map(),opening=new Map();
  try{layout=normalizeDockLayout(JSON.parse(localStorage.getItem(DOCK_LAYOUT_STORAGE_KEY)||localStorage.getItem('guitarist:tool-layout:v2')||localStorage.getItem('guitarist:tool-layout:v1')));}catch{}
  let restoreOnStart=DOCK_TOOLS.filter(key=>layout.tools[key].visible);
  const save=()=>{try{localStorage.setItem(DOCK_LAYOUT_STORAGE_KEY,JSON.stringify(layout));}catch{}};
  const known=key=>DOCK_TOOLS.includes(key);
  const request=async value=>{if(!api?.toolRequest)throw Error('Losse vensters zijn beschikbaar in de desktopversie.');return api.toolRequest(value);};
  async function publish(){
    if(!api?.toolRequest)return;
    const panels={};
    for(const key of DOCK_TOOLS.filter(key=>layout.tools[key].detached)){
      const panel=buildPanel(key),fingerprint=context(),signature=JSON.stringify([panel,fingerprint]);
      if(cached.get(key)?.signature===signature)continue;
      const record={...panel,revision:++revision};cached.set(key,{signature,fingerprint,record});panels[key]=record;
    }
    if(Object.keys(panels).length)windows=await request({op:'publish',panels});
  }
  async function showTool(key,restore){
    const previous=layout.tools[key];
    if(!restore){
      layout=updateDockLayout(layout,key,{detached:true,visible:true});
      save();
    }
    try{
      await publish();
      if(layout.tools[key].visible)windows=await request({op:restore?'restore':'open',key});
      render();
    }catch(error){
      if(layout.tools[key].visible){
        layout=updateDockLayout(layout,key,{...previous,visible:false});
        save();
      }
      render();
      notify(error.message,true);
    }finally{opening.delete(key);}
  }
  async function open(key,{restore=false}={}){
    if(!known(key)||restore&&!layout.tools[key].visible)return;
    const pending=opening.get(key);
    if(pending){
      if(!restore&&pending.restore){await pending.done;return open(key);}
      return pending.done;
    }
    const done=showTool(key,restore);
    opening.set(key,{restore,done});
    return done;
  }
  async function dock(key,area='ribbon',{activateTool=true}={}){
    if(!known(key))return;
    layout=updateDockLayout(layout,key,{detached:false,area});save();cached.delete(key);
    windows=await request({op:'dock',key,area});if(activateTool)activate(key);render();
  }
  async function receive(event){
    if(event.type==='drag-ended'){removeZones();return;}
    if(event.type==='state'){
      windows=event.windows;
      const {key}=event;
      if(known(key)&&event.hidden===true&&layout.tools[key].visible){
        layout=updateDockLayout(layout,key,{visible:false});
        save();
      }
      render();
      return;
    }
    if(event.type==='docked'){
      if(known(event.key)){layout=updateDockLayout(layout,event.key,{detached:false,area:event.area});cached.delete(event.key);save();if(event.activate)activate(event.key);else render();}return;
    }
    if(event.type!=='command'||!known(event.key))return;
    const {key,message}=event,old=cached.get(key);
    if(document.querySelector('dialog[open]'))throw Error('Rond eerst het geopende venster af.');
    if(old?.record.disabled)throw Error('Ga terug naar de bladmuziek om dit gereedschap te gebruiken.');
    if(!old||old.record.revision!==message.revision||old.fingerprint!==context()){cached.delete(key);await publish();throw Error('De selectie is veranderd. Kies de bewerking opnieuw in het venster.');}
    activate(key); // One authoritative context and one undo history for every view.
    if(message.kind==='history'){if(!['undo','redo'].includes(message.action))throw Error('Geschiedenis ondersteunt alleen ongedaan maken en opnieuw uitvoeren.');await action(message.action);return;}
    if(message.kind==='action'){
      if(typeof message.action!=='string'||message.action.length>160)return;
      const template=document.createElement('template');template.innerHTML=old.record.html;
      const button=[...template.content.querySelectorAll('[data-action]')].find(row=>row.dataset.action===message.action&&!row.disabled&&row.getAttribute("aria-disabled")!=="true");
      if(!button)throw Error('Deze bewerking is niet beschikbaar voor de huidige selectie.');
      if(!/^(tempo-click|tempo-countin|layer:|toggle-|selection-mode:|clear-selection|dock-|view-window)/.test(message.action))await request({op:'focus-main'});
      await action(message.action);return;
    }
    if(message.kind==='control'){
      const list=controls();
      if(!Number.isInteger(message.index)||!list[message.index]||!Array.isArray(message.values)||message.values.length!==list.length)throw Error('De instellingen zijn veranderd. Kies het veld opnieuw.');
      if(message.values.some((item,index)=>item.tag!==list[index].tagName||item.name!==list[index].name||typeof item.value!=='string'||item.value.length>10000))throw Error('De instellingen zijn veranderd. Kies het veld opnieuw.');
      for(const [index,item] of message.values.entries()){const field=list[index];if(field.disabled)continue;field.value=item.value;if(['checkbox','radio'].includes(field.type))field.checked=Boolean(item.checked);}
      const field=list[message.index];if(field.disabled)return;
      field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));
    }
  }
  api?.onToolEvent?.(async event=>{try{await receive(event);if(event.requestId)await request({op:'result',requestId:event.requestId,ok:true});}catch(error){cached.delete(event.key);await publish();notify(error.message,true);if(event.requestId)await request({op:'result',requestId:event.requestId,ok:false,error:error.message});}});
  function rendered(){
    if(queued||!api?.toolRequest)return;queued=true;
    queueMicrotask(async()=>{
      queued=false;
      const restore=restoreOnStart;
      restoreOnStart=[];
      try{
        for(const key of restore)if(!windows.some(row=>row.key===key&&row.visible))await open(key,{restore:true});
        await publish();
      }catch(error){notify(error.message,true);}
    });
  }
  async function command(name){
    const [operation,key,area]=name.split(':');
    if(operation==='dock-open'||operation==='dock-focus'){await open(key);return true;}
    if(operation==='dock-place'){await dock(key,area);return true;}
    if(operation==='dock-hide'){windows=await request({op:'hide',key});render();return true;}
    if(operation==='dock-reset'){layout=defaultDockLayout();save();cached.clear();windows=await request({op:'reset'});render();return true;}
    if(operation==='dock-show-all'){for(const key of DOCK_TOOLS)if(layout.tools[key].detached)await open(key);return true;}
    if(operation==='dock-all'){for(const key of DOCK_TOOLS)if(layout.tools[key].detached)await dock(key,'ribbon',{activateTool:false});return true;}
    return false;
  }
  let dragging=false;
  function removeZones(){document.querySelectorAll('.dock-drop-zone').forEach(row=>row.remove());dragging=false;}
  document.addEventListener('dragstart',event=>{const tab=event.target.closest('[data-tool-tab]');if(tab&&known(tab.dataset.toolTab)){event.dataTransfer.setData('application/x-guitarist-tool',tab.dataset.toolTab);event.dataTransfer.effectAllowed='move';}});
  document.addEventListener('dragenter',event=>{
    if(![...event.dataTransfer?.types||[]].includes('application/x-guitarist-tool'))return;
    event.preventDefault();if(dragging)return;dragging=true;
    for(const [area,label] of [['ribbon','Terugzetten in het lint']]){const zone=document.createElement('div');zone.className='dock-drop-zone';zone.dataset.area=area;zone.textContent=label;document.body.append(zone);}
  });
  document.addEventListener('dragover',event=>{if(event.target.closest('.dock-drop-zone')){event.preventDefault();event.dataTransfer.dropEffect='move';}});
  document.addEventListener('drop',event=>{const zone=event.target.closest('.dock-drop-zone');if(!zone)return;event.preventDefault();event.stopPropagation();const key=event.dataTransfer.getData('application/x-guitarist-tool'),area=zone.dataset.area;removeZones();dock(key,area).catch(error=>notify(error.message,true));});
  document.addEventListener('dragend',removeZones);
  document.addEventListener('keydown',event=>{if(event.key==='Escape')removeZones();});
  document.addEventListener('dblclick',event=>{const tab=event.target.closest('[data-tool-tab]');if(tab&&known(tab.dataset.toolTab))open(tab.dataset.toolTab);});
  return {rendered,command,open,dock,get layout(){return layout;},get windows(){return windows;},get supported(){return Boolean(api?.toolRequest);},isDetached:key=>Boolean(layout.tools[key]?.detached),area:key=>layout.tools[key]?.area||'ribbon'};
}
