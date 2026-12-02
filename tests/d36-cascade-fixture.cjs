'use strict';
const assert = require('node:assert/strict');
const { app, BrowserWindow } = require('electron');
const { browserCascadeProbe } = require('./audit-d36-cascade.cjs');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'d36-fixture-')));
app.disableHardwareAcceleration();
const html = `<meta charset="utf-8"><style>
  @layer basis,voorgrond;
  @layer basis { .edge { border:4px solid #ee2211 !important; color:#b90030; } }
  @layer voorgrond { .edge { border-color:#fa0 !important; } .chip { background:#fedcba; } }
  .chip { background:var(--chip-base); width:120px; height:40px; }
  .role { --chip-base:#aabbcc; color:#345678; }
  .logic { border-bottom-color:#b14; border-block-end:3px solid #132435; width:140px; }
  .pseudo::before { content:'■'; color:#147abc; }
  .swatch { background:color-mix(in srgb,#333 40%,#eee); }
  .inherit { display:block; }
  .browser-default { color:#234167; }
</style>
<button class="edge">Edge</button><main class="role"><div class="chip">Chip</div>
<span class="inherit">Inherit</span><div class="logic">Logical</div><div class="pseudo">Pseudo</div>
<span class="swatch">Mix</span><span class="inline" style="background:tomato">Inline</span><svg width="18" height="18"><rect width="18" height="18" fill="#234abc"/></svg><span class="browser-default">Geen rand</span></main>`;
app.whenReady().then(async()=>{
  const win=new BrowserWindow({show:false,width:1100,height:750});
  await win.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(html));
  const make=(selector,property)=>({selector,property,approved:'#ff0000',done:[]});
  const rows=[make('.edge','border-color'),make('.chip','background'),make('.inherit','color'),make('.logic','border-block-end'),make('.pseudo::before','color'),make('.swatch','background'),make('.inline','background'),make('svg rect','fill'),make('.browser-default','border-top-color')];
  const results=await win.webContents.executeJavaScript(`(${browserCascadeProbe})(${JSON.stringify(rows)})`);
  const measured=results.map(result=>result.samples[0]);
  assert.equal(measured[0].winner.contexts[0],'@layer basis');
  assert.equal(measured[0].winner.name,'border');
  assert.equal(measured[1].winner.variables[0].source.selector,'.role');
  assert.equal(measured[2].winner.selector,'.role');
  assert.equal(measured[3].winner.name,'border-block-end');
  assert.equal(measured[4].winner.selector,'.pseudo::before');
  assert.ok(measured[5].actual.length && measured[5].winner.value.includes('color-mix('));
  assert.equal(measured[6].winner.origin,'inline');
  assert.equal(measured[7].winner.origin,'svg-attribuut');
  assert.equal(measured[8].winner.value,'currentColor');
  assert.equal(measured[8].winner.evidence.paints,false);
  console.log('Cascade-gevalproeven geslaagd.',JSON.stringify(measured.map(({value,winner})=>[value,winner.selector,winner.name])));
  win.destroy();app.exit(0);
}).catch(error=>{console.error(error);app.exit(1);});
