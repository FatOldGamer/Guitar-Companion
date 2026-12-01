'use strict';
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const root=path.resolve(__dirname,'..');
const directory=path.join(root,'output/ux-audit-2026-11-19');
const log=(...values)=>fs.appendFileSync(path.join(directory,'render.log'),new Date().toISOString()+' '+values.map(v=>v?.stack??String(v)).join(' ')+'\n');
console.log=log;console.error=log;
for(const stream of[process.stdout,process.stderr])stream.on('error',error=>{if(error.code!=='EPIPE')log(error);});
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'gc-ux-report-')));
app.disableHardwareAcceleration();
app.whenReady().then(async()=>{
  const win=new BrowserWindow({show:false,width:1440,height:1050,webPreferences:{sandbox:true,contextIsolation:true,offscreen:true}});
  const errors=[];win.webContents.on('console-message',event=>{if(event.level==='error')errors.push(event.message);});
  try{
    await win.loadFile(path.join(directory,'rapport.html'));
    const state=await win.webContents.executeJavaScript(`(async()=>{
      for(const image of document.images)image.loading='eager';
      await Promise.all([...document.images].map(image=>image.decode().catch(()=>{})));await document.fonts.ready;
      return {title:document.title,images:[...document.images].filter(image=>image.getAttribute('src')).length,missing:[...document.images].filter(image=>image.getAttribute('src')&&(!image.complete||!image.naturalWidth)).map(image=>image.src),
        snapshots:document.querySelectorAll('.shot').length,designs:document.querySelectorAll('.design').length,
        findings:document.querySelectorAll('.finding').length,width:document.documentElement.scrollWidth};})()`);
    if(state.missing.length)throw Error('Missing report images: '+state.missing.join(', '));
    if(state.snapshots!==58)throw Error('Incomplete screenshot appendix');
    const filename=path.join(directory,'Guitarist Companion UX audit.pdf');
    fs.writeFileSync(filename,await win.webContents.printToPDF({preferCSSPageSize:true,printBackground:true,
      displayHeaderFooter:true,headerTemplate:'<div></div>',footerTemplate:'<div style="font-size:8px;width:100%;text-align:right;margin:0 13mm;color:#52676e">Guitarist Companion UX-audit · <span class="pageNumber"></span> / <span class="totalPages"></span></div>'}));
    fs.writeFileSync(path.join(directory,'report-render-verification.json'),JSON.stringify({status:'passed',...state,errors,pdf:filename},null,2));
    log('PDF generated',filename,state);
  }finally{win.destroy();}
  app.exit(0);
}).catch(error=>{log(error);app.exit(1);});
