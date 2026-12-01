'use strict';
require('../desktop/log-stream-errors.cjs').installEpipeGuards([process.stdout,process.stderr]);
const {app,BrowserWindow}=require('electron'),fs=require('node:fs/promises'),path=require('node:path');
const root=path.resolve(__dirname,'..'),output=path.join(root,'test-results/expression-render025');
app.setPath('userData',path.join(output,'profile'));app.disableHardwareAcceleration();
let win;const errors=[];
app.whenReady().then(async()=>{
  await fs.mkdir(output,{recursive:true});
  win=new BrowserWindow({width:1440,height:1100,show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
  win.webContents.on('console-message',event=>{if(event.level===3||event.level==='error')errors.push(event.message);});
  await win.loadFile(path.join(output,'index.html'));
  for(let attempt=0;attempt<60;attempt++){if(await win.webContents.executeJavaScript('Boolean(window.expressionReady||window.expressionFailure)'))break;await new Promise(resolve=>setTimeout(resolve,100));}
  const failure=await win.webContents.executeJavaScript('window.expressionFailure||(!window.expressionReady?"Renderer did not initialize":null)');if(failure)throw Error(failure);
  for(const notation of ['both','staff','tab']){
    if(!await win.webContents.executeJavaScript(`window.renderExpressionVariant(${JSON.stringify(notation)})`))throw Error(await win.webContents.executeJavaScript('window.expressionFailure'));
    await win.webContents.executeJavaScript('document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))');
    await fs.writeFile(path.join(output,notation+'.png'),(await win.webContents.capturePage()).toPNG());
    const pdf=await win.webContents.printToPDF({pageSize:'A4',printBackground:true});if(!pdf.subarray(0,5).equals(Buffer.from('%PDF-')))throw Error('Expected a real PDF.');await fs.writeFile(path.join(output,notation+'.pdf'),pdf);
  }
  const report={status:errors.length?'failed':'passed',packaged:app.isPackaged,version:app.getVersion(),errors,renders:await win.webContents.executeJavaScript('window.expressionRenders'),limits:'Rendering API smoke for staff/TAB grace notes, tremolo, ornaments, stems and 2/3 dots. No claim about physical technique audio.'};
  await fs.writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report));app.exit(errors.length?1:0);
}).catch(async error=>{await fs.mkdir(output,{recursive:true});await fs.writeFile(path.join(output,'report.json'),JSON.stringify({status:'failed',error:error.stack,errors},null,2));console.error(error);app.exit(1);});
