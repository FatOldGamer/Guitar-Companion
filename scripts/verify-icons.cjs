const { app, BrowserWindow, nativeImage } = require('electron');
const fs = require('node:fs/promises');
const assert = require('node:assert/strict');
const path = require('node:path');
const { XMLValidator } = require('fast-xml-parser');

const output = path.resolve(process.argv.find(arg=>arg.startsWith('--output='))?.slice(9) ?? '.local/iconen-verificatie');
const measureOnly = process.argv.includes('--measure-only');
app.setPath('userData',path.join(output,'chromium-profiel'));

async function captureCatalog(web) {
  const { width, viewport, height } = await web.executeJavaScript('({width:innerWidth,viewport:innerHeight,height:document.documentElement.scrollHeight})');
  let pixels, scale, bitmapWidth, bitmapHeight;
  for(let y=0;y<height;y+=viewport) {
    const top=await web.executeJavaScript(`scrollTo(0,${y});new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(scrollY))))`);
    const frame=await web.capturePage();
    const size=frame.getSize();
    if(!pixels) {
      scale=size.width/width;
      bitmapWidth=size.width;
      bitmapHeight=Math.round(height*scale);
      pixels=Buffer.alloc(bitmapWidth*bitmapHeight*4);
    }
    const stride=bitmapWidth*4, start=Math.round(top*scale)*stride;
    frame.toBitmap().copy(pixels,start,0,Math.min(stride*size.height,pixels.length-start));
  }
  return nativeImage.createFromBitmap(pixels,{width:bitmapWidth,height:bitmapHeight});
}

async function checkExport(web) {
  const file=path.join(output,'verificatie-export.svg');
  const saved=new Promise((resolve,reject) => web.session.once('will-download', (_event,item) => {
    item.setSavePath(file);
    item.once('done', (_done,state) => state==='completed' ? resolve(item.getFilename()) : reject(Error(state)));
  }));
  await web.executeJavaScript(`document.getElementById('genre').value='rock';
    document.getElementById('genre').dispatchEvent(new Event('change'));
    document.querySelector('[data-export="flat"]').click();`);
  const name=await saved;
  const svg=await fs.readFile(file,'utf8');
  assert.equal(name,'rock-flat.svg');
  assert.equal(XMLValidator.validate(svg),true);
  assert.match(svg,/data-genre="rock"[^>]+viewBox="0 0 24 24"/);
  assert.match(svg,/stroke="currentColor"/);
  await fs.unlink(file);
  return name;
}

async function verify() {
  const [{ writeIconCatalog }, { ICON_GENRES }, { RECIPE }] = await Promise.all([
    import('./build-icon-catalog.mjs'),
    import('../src/ui-icons.mjs'),
    fs.readFile(path.join(__dirname,'../src/icons-data.json'),'utf8').then(JSON.parse),
  ]);
  const page = await writeIconCatalog(path.join(output,'Iconencatalogus.html'));
  const browser = new BrowserWindow({ show:false, width:1650, height:850, webPreferences:{sandbox:true,offscreen:true} });
  const web = browser.webContents;
  await browser.loadFile(page);
  const script = await fs.readFile(path.join(__dirname,'icon-render-audit.js'),'utf8');
  const report = await web.executeJavaScript(`(async()=>{${script}\nreturn auditIconRendering();})()`);
  report.minimumDisplay=await web.executeJavaScript(`(()=>{const test=document.createElement('span');
    test.style.setProperty('--icon-size','16px');test.innerHTML=uiIcon('genre');document.body.append(test);
    const height=test.firstElementChild.getBoundingClientRect().height;test.remove();return height;})()`);
  assert.equal(report.minimumDisplay,24,'Een genre-icoon blijft minimaal 24 px in een klein menu.');
  report.screenshots=[];
  if (!measureOnly) report.exportedVector=await checkExport(web);
  if (!measureOnly) {
    for(const theme of ['light','dark','contrast']) for(const genre of ICON_GENRES) {
      await web.executeJavaScript(`(()=>{for(const [id,value] of Object.entries(${JSON.stringify({genre,theme})})){
        const select=document.getElementById(id);select.value=value;select.dispatchEvent(new Event('change'));
      }})()`);
      const image = await captureCatalog(web);
      const file=`${genre}-${theme}-16-20-24-32px.png`;
      await fs.writeFile(path.join(output,file),image.toPNG());
      report.screenshots.push({file,...image.getSize()});
    }
  }
  await fs.writeFile(path.join(output,'iconen-controle.json'),JSON.stringify(report,null,2)+'\n');
  assert.equal(report.icons,2274);
  assert.equal(report.rasterizedSizes,7284);
  for(const row of report.strokeMeasurements) {
    const expected=(row.px===32?2:row.px===24?1.75:1.5)*RECIPE[row.genre].k;
    assert.ok(Math.abs(row.thickness-expected)<.1, JSON.stringify(row));
    assert.equal(row.effect,'non-scaling-stroke');
    assert.equal(row.height,row.px);
    if(row.halo) assert.ok(Math.abs(row.halo-expected*1.9)<.001,JSON.stringify(row));
  }
  assert.equal(report.clipping.length,0,JSON.stringify(report.clipping));
  console.log(`${report.icons} SVG's, ${report.rasterizedSizes} rastercontroles, ${report.strokeMeasurements.length} lijndiktes, ${report.screenshots.length} catalogusbeelden.`);
}

app.whenReady().then(verify).then(()=>app.exit(0)).catch(error=>{console.error(error);app.exit(1);});
