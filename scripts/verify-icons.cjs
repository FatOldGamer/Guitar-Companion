const { app, BrowserWindow, nativeImage } = require('electron');
const fs = require('node:fs/promises');
const assert = require('node:assert/strict');
const path = require('node:path');
const { XMLValidator } = require('fast-xml-parser');

const output = path.resolve(process.argv.find(arg=>arg.startsWith('--output='))?.slice(9) ?? '.local/iconen-verificatie');
const measureOnly = process.argv.includes('--measure-only');
const emblemProof = process.argv.includes('--emblems');
const fitProof = process.argv.includes('--fit-proof');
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

async function checkExport(web,name='flat',{small}={}) {
  const file=path.join(output,small?'rock-'+name+'.svg':'verificatie-export.svg');
  const saved=new Promise((resolve,reject) => web.session.once('will-download', (_event,item) => {
    item.setSavePath(file);
    item.once('done', (_done,state) => state==='completed' ? resolve(item.getFilename()) : reject(Error(state)));
  }));
  await web.executeJavaScript(`document.getElementById('genre').value='rock';
    document.getElementById('genre').dispatchEvent(new Event('change'));
    document.querySelector(${JSON.stringify(`[data-export="${name}"]`)}).click();`);
  const filename=await saved;
  const svg=await fs.readFile(file,'utf8');
  assert.equal(filename,`rock-${name}.svg`);
  assert.equal(XMLValidator.validate(svg),true);
  assert.match(svg,/data-genre="rock"[^>]+viewBox="0 0 24 24"/);
  assert.match(svg,/stroke="currentColor"/);
  if (small) {
    const groups = [...svg.matchAll(/translate\(12 12\) scale\(([\d.]+)\) translate\(-12 -12\)/g)];
    assert.deepEqual(groups.map(match=>Number(match[1])),[small]);
  } else await fs.unlink(file);
  return filename;
}

async function captureEmblems(web) {
  const files = [];
  for (const [theme, label] of [['light','Licht'],['dark','Donker'],['contrast','Hoog contrast']]) {
    const clip = await web.executeJavaScript(`(() => {
      document.documentElement.dataset.interfaceTheme = ${JSON.stringify(theme)};
      const card = document.createElement('main');
      card.style.cssText = 'padding:20px;width:810px;color:var(--text);background:var(--panel);';
      card.innerHTML = '<h1>' + ${JSON.stringify(label)} + '</h1>' + [24,32,48].map(size =>
        '<div style="display:grid;grid-template-columns:65px repeat(6,1fr);align-items:center;text-align:center;padding:11px 0">' +
        '<strong>' + size + ' px</strong>' + ICON_GENRES.map(genre => '<div style="color:inherit;--icon-size:' +
        size + 'px">' + uiIcon('genre-'+genre,genre) + '<br>' + ICON_GENRE_LABELS[genre] + '</div>').join('') + '</div>'
      ).join('');
      document.body.replaceChildren(card);
      return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => resolve({
        x:0,y:0,width:card.offsetWidth,height:card.offsetHeight
      }),100))));
    })()`);
    const name = `emblemen-${theme}-24-32-48px.png`;
    await fs.writeFile(path.join(output,name),(await web.capturePage(clip)).toPNG());
    files.push(name);
  }
  return files;
}

async function captureScreenFit(browser) {
  const files = [];
  browser.setContentSize(930,1024);
  for (const stage of ['voor','na']) {
    const basename = `iconen-screen-fit-${stage}`;
    await browser.loadFile(path.join(output,basename+'.html'));
    const image = await captureCatalog(browser.webContents);
    const file = basename+'.png';
    await fs.writeFile(path.join(output,file),image.toPNG());
    files.push({file,...image.getSize()});
  }
  return files;
}

async function verify() {
  const [{ writeIconCatalog }, { ICON_GENRES }, { RECIPE, small }] = await Promise.all([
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
  if (fitProof) report.fitExportedVector=await checkExport(web,'harmony-cadence',{small:small.rock['harmony-cadence']});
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
  if (emblemProof) report.emblems = await captureEmblems(web);
  if (fitProof) report.fitScreenshots = await captureScreenFit(browser);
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
