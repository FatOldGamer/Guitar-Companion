'use strict';
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const base=path.resolve(__dirname,'..');
const output=path.join(base,'output/open-items-0.2.1/ui-style-probe');
fs.mkdirSync(output,{recursive:true});
app.setPath('userData',fs.mkdtempSync(path.join(output,'profile-')));app.disableHardwareAcceleration();
app.whenReady().then(async()=>{
  const html=path.join(output,'index.html');
  const styles=['studio.css','workspace.css','workspace-tools.css','source-review.css'].map(name=>`<link rel="stylesheet" href="${pathToFileURL(path.join(base,'src',name)).href}">`).join('');
  fs.writeFileSync(html,`<!doctype html><meta charset="utf-8">${styles}<div class="companion-shell" data-workspace><div class="music-canvas"><article class="paper" style="--paper-width:794px;--paper-height:1123px;--paper-margin:50px;--sheet-accent:#654;--ink:#221"><button id="chord" class="chord-symbol" aria-pressed="false">C</button></article></div><footer class="transport-bar">Transport</footer></div><div id="busy-strip" class="busy-strip">Bezig</div>`);
  const win=new BrowserWindow({show:false,width:1366,height:768,title:'Guitarist Companion · CSS audit',webPreferences:{sandbox:true,contextIsolation:true,offscreen:true}});
  try{
    await win.loadFile(html);win.webContents.debugger.attach('1.3');
    await win.webContents.debugger.sendCommand('DOM.enable');await win.webContents.debugger.sendCommand('CSS.enable');
    const {root}=await win.webContents.debugger.sendCommand('DOM.getDocument');
    const {nodeId}=await win.webContents.debugger.sendCommand('DOM.querySelector',{nodeId:root.nodeId,selector:'#chord'});
    await win.webContents.debugger.sendCommand('CSS.forcePseudoState',{nodeId,forcedPseudoClasses:['hover']});
    const screen=await win.webContents.executeJavaScript(`({hover:document.querySelector('#chord').matches(':hover'),background:getComputedStyle(document.querySelector('#chord')).backgroundColor,busyBottom:getComputedStyle(document.querySelector('#busy-strip')).bottom})`);
    await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia',{media:'print'});
    const print=await win.webContents.executeJavaScript(`({hover:document.querySelector('#chord').matches(':hover'),background:getComputedStyle(document.querySelector('#chord')).backgroundColor,busyDisplay:getComputedStyle(document.querySelector('#busy-strip')).display})`);
    const report={screen,print,hoverPrintArtifact:print.background!=='rgba(0, 0, 0, 0)',busyWorkspaceSelectorApplied:screen.busyBottom==='79px'};
    fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
  }finally{win.destroy();}app.exit(0);
}).catch(error=>{console.error(error);app.exit(1);});
