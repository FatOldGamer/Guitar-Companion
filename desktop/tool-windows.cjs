'use strict';
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const KEYS=Object.freeze(['chords','tempo','layout']);
const TITLES={chords:'Akkoorden',tempo:'Afspelen',layout:'Blad'};

function fitWorkArea(bounds,workArea){
  if(!workArea)return bounds;
  const width=Math.min(bounds.width,workArea.width),height=Math.min(bounds.height,workArea.height);
  return {
    x:Math.max(workArea.x,Math.min(bounds.x,workArea.x+workArea.width-width)),
    y:Math.max(workArea.y,Math.min(bounds.y,workArea.y+workArea.height-height)),
    width,height
  };
}

// These windows are views of the main renderer's state, never independent scores.
// The regular file/network/printing IPC remains restricted to the main window.
function createToolWindows({BrowserWindow,ipcMain,screen,getMainWindow,entry,preload,testMode=false}){
  const windows=new Map(),snapshots=new Map(),pending=new Map();let disposing=false,commandId=0;
  const mainUrl=pathToFileURL(entry).href,toolEntry=path.join(path.dirname(entry),'tool-window.html'),toolUrl=pathToFileURL(toolEntry).href;
  const clean=url=>{try{const value=new URL(url);value.hash='';return value.href;}catch{return '';}};
  const mainSender=event=>event.sender===getMainWindow()?.webContents&&event.senderFrame===event.sender.mainFrame&&clean(event.senderFrame.url)===mainUrl;
  const childKey=event=>KEYS.find(key=>windows.get(key)?.webContents===event.sender&&event.senderFrame===event.sender.mainFrame&&clean(event.senderFrame.url)===toolUrl);
  const state=()=>KEYS.map(key=>({key,detached:windows.has(key),visible:Boolean(windows.get(key)?.isVisible())}));
  const send=message=>{const main=getMainWindow();if(main&&!main.isDestroyed())main.webContents.send('guitarist:tool-event',message);};
  const publishState=(hiddenKey)=>send({type:'state',windows:state(),...(hiddenKey?{key:hiddenKey,hidden:true}:{})});
  function hide(key){
    windows.get(key)?.hide();
    publishState(key);
  }
  function dock(key,area='ribbon',{activate=false}={}){
    const window=windows.get(key);windows.delete(key);if(window&&!window.isDestroyed())window.destroy();
    send({type:'docked',key,area:'ribbon',activate});publishState();
    if(!testMode){const main=getMainWindow();if(main&&!main.isDestroyed()){main.show();main.focus();}}
  }
  async function open(key,{visible=true,focus=true}={}){
    let window=windows.get(key);
    if(!window){
      const mainBounds=getMainWindow()?.getBounds()||{x:100,y:100,width:1200,height:800};
      const area=screen?.getDisplayMatching(mainBounds).workArea;
      const step=28,offset=step*KEYS.indexOf(key),spread=step*(KEYS.length-1);
      const width=Math.min(650,area?.width??650),height=Math.min(820,mainBounds.height,area?.height??820);
      // Start inside the current monitor with room for the title bars of neighboring tools.
      const x=area?Math.max(area.x,Math.min(mainBounds.x+100,area.x+area.width-width-spread)):mainBounds.x+100;
      const y=area?Math.max(area.y,Math.min(mainBounds.y+50,area.y+area.height-height-spread)):mainBounds.y+50;
      const placement=fitWorkArea({x:x+offset,y:y+offset,width,height},area);
      window=new BrowserWindow({...placement,minWidth:Math.min(370,width),minHeight:Math.min(350,height),show:false,
        title:`${TITLES[key]} · Guitarist Companion`,backgroundColor:'#f6f8fb',
        webPreferences:{preload,sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true,spellcheck:false,offscreen:testMode}});
      windows.set(key,window);
      window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
      window.webContents.on('will-navigate',event=>event.preventDefault());
      window.webContents.on('will-attach-webview',event=>event.preventDefault());
      window.on('page-title-updated',event=>event.preventDefault());
      window.on('close',event=>{if(disposing)return;event.preventDefault();hide(key);});
      window.on('closed',()=>{if(windows.get(key)===window){windows.delete(key);publishState();}});
      try{await window.loadFile(toolEntry,{hash:key});}
      catch(error){if(!window.isDestroyed())window.destroy();throw error;}
    }
    if(window.isDestroyed()||windows.get(key)!==window)return;
    if(visible&&!testMode){
      if(screen&&!window.isMaximized()&&!window.isFullScreen()){
        const bounds=window.getNormalBounds();
        const fitted=fitWorkArea(bounds,screen.getDisplayMatching(bounds).workArea);
        if(Object.keys(fitted).some(dimension=>fitted[dimension]!==bounds[dimension]))window.setBounds(fitted);
      }
      if(focus){
        if(window.isMinimized())window.restore();
        window.show();
        window.focus();
      }else window.showInactive();
    }
    // Test windows remain hidden, just like the separate acceptance main window.
    publishState();return window;
  }
  ipcMain.handle('guitarist:tools',async(event,request)=>{
    if(!request||typeof request!=='object'||Array.isArray(request))throw Error('Ongeldige vensteropdracht.');
    const fromMain=mainSender(event),key=childKey(event);
    if(!fromMain&&!key)throw Error('Venster buiten de lokale werkruimte.');
    if(key){
      if(request.op==='ready')return {key,title:TITLES[key],snapshot:snapshots.get(key)||null};
      if(request.op==='dock-self'){dock(key,request.area,{activate:true});return state();}
      if(request.op==='hide-self'){hide(key);return state();}
      if(request.op==='end-drag'){send({type:'drag-ended'});return state();}
      if(request.op==='relay'){
        const message=request.message;
        if(!message||!['action','control','history'].includes(message.kind)||!Number.isSafeInteger(message.revision)||JSON.stringify(message).length>80000)throw Error('Ongeldige gereedschapsbewerking.');
        if(message.kind==='history'&&!['undo','redo'].includes(message.action))throw Error('Geschiedenis ondersteunt alleen ongedaan maken en opnieuw uitvoeren.');
        const snapshot=snapshots.get(key);
        if(!snapshot||message.revision!==snapshot.revision){if(snapshot)windows.get(key).webContents.send('guitarist:tool-snapshot',{...snapshot,stale:true});return {stale:true};}
        if(snapshot.disabled)throw Error('Dit gereedschap is nu niet beschikbaar. Rond eerst het geopende venster af en kies een partij in de werkruimte.');
        if(pending.size>=32)throw Error('Wacht tot de vorige bewerking klaar is.');
        const requestId=++commandId;
        // An action can intentionally wait for a person to finish a dialog.
        // It must not report a failure and then apply that same edit afterwards.
        return new Promise(resolve=>{const timer=message.kind==='action'?null:setTimeout(()=>{pending.delete(requestId);resolve({ok:false,error:'De werkruimte reageert niet. Probeer opnieuw.'});},30000);pending.set(requestId,{key,resolve,timer});send({type:'command',key,message,requestId});});
      }
      throw Error('Deze opdracht hoort bij de hoofdwerkruimte.');
    }
    if(request.op==='result'){
      const row=pending.get(request.requestId);if(!row)return {done:false};clearTimeout(row.timer);pending.delete(request.requestId);row.resolve({ok:request.ok===true,...(request.error?{error:String(request.error).slice(0,500)}:{})});return {done:true};
    }
    if(request.op==='publish'){
      if(!request.panels||typeof request.panels!=='object')throw Error('Vensterinhoud ontbreekt.');
      for(const [tool,panel] of Object.entries(request.panels)){
        if(!KEYS.includes(tool)||!panel||typeof panel.html!=='string'||panel.html.length>1500000||!Number.isSafeInteger(panel.revision))throw Error('Ongeldige vensterinhoud.');
        snapshots.set(tool,panel);const window=windows.get(tool);if(window&&!window.isDestroyed())window.webContents.send('guitarist:tool-snapshot',panel);
      }
      return state();
    }
    if(request.op==='state')return state();
    if(request.op==='reset'){for(const tool of [...windows.keys()])dock(tool);return state();}
    if(request.op==='focus-main'){const main=getMainWindow();if(!testMode){if(main?.isMinimized())main.restore();main?.show();main?.focus();}return state();}
    if(!KEYS.includes(request.key))throw Error('Kies een bestaand gereedschapsvenster.');
    if(['open','focus','restore'].includes(request.op)){await open(request.key,{visible:request.visible!==false,focus:request.op!=='restore'});return state();}
    if(request.op==='dock'){dock(request.key,request.area);return state();}
    if(request.op==='hide'){hide(request.key);return state();}
    throw Error('Onbekende vensteropdracht.');
  });
  return {state,windows,snapshots,dispose(){disposing=true;for(const row of pending.values()){clearTimeout(row.timer);row.resolve({ok:false,error:'De werkruimte is gesloten.'});}pending.clear();for(const window of windows.values())if(!window.isDestroyed())window.destroy();windows.clear();ipcMain.removeHandler('guitarist:tools');}};
}
module.exports={createToolWindows,KEYS};
