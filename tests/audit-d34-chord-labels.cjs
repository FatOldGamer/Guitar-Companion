'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { fixture } = require('./audit-d9.cjs');

const primary = 'chordsOnChangeOnly';
const measure = 'chordsOnEveryMeasure';
const system = 'chordsOnEverySystem';
const page = 'chordsOnEveryPage';
const controls = [primary,measure,system,page];
const inspector = '#tool-panel .chord-display-options';
const sheetStyle = '#sheet-dialog[open] .chord-display-options';
const selector = (scope,name) => `${scope} [name="${name}"]`;
const title = 'Proef · Akkoordherhaling op twee pagina’s';
const chords = [[0,'C7'],[2,'C7'],[4,'C7'],[17.5,'F7'],[65,'G7'],[89,'C7']];
const changes = [chords[0],...chords.slice(3)];

function reminderFixture() {
  const project = fixture();
  project.score.title = title;
  Object.assign(project.settings,{ chordGripDisplay:'inline',measuresPerLine:4,rowsPerPage:3,fitPages:2,noteSize:72,gripSize:60 });
  project.score.parts[0].chords = chords.map(([beat,symbol])=>({beat,symbol}));
  return project;
}

async function states(c,scope) {
  return c.read(`Array.from(document.querySelectorAll('${scope} input'),field=>[field.name,field.checked,field.disabled])`);
}

async function choose(c,scope,name,checked) {
  const field = c.get(selector(scope,name));
  assert.equal(await c.read(`${field}.disabled`),false);
  if (await c.read(`${field}.checked`) !== checked) await c.click(selector(scope,name));
  await c.until(`${field}.checked===${checked}`,`${name} is gewijzigd`);
}

async function selectTheme(c, theme) {
  await c.click(c.actions('d5-settings'));
  await c.read(`(() => {const field=document.querySelector('dialog[open] [name=interfaceTheme]'); field.value=${JSON.stringify(theme)}; field.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await c.until(`document.documentElement.dataset.interfaceTheme===${JSON.stringify(theme)}`, 'Thema gewijzigd');
  await c.click('dialog[open] [value=cancel]');
}

function contrastFor(scope) {
  const components = value => value.match(/[\d.]+/g).map(Number);
  const blend = ([r,g,b,a=1], base) => [r,g,b].map((value,index)=>value*a+base[index]*(1-a));
  const background = node => node ? blend(components(getComputedStyle(node).backgroundColor),background(node.parentElement)) : [255,255,255];
  const relativeLuminance = rgb => rgb.map(value=>value/255).map(value=>value<=.04045?value/12.92:((value+.055)/1.055)**2.4)
    .reduce((sum,value,index)=>sum+value*[.2126,.7152,.0722][index],0);
  return [...document.querySelectorAll(`${scope} :is(.check span,legend,.chord-display-help,input)`)].map(node=>{
    const style = getComputedStyle(node),bg = background(node);
    const fg = components(node.matches('input')?style.borderTopColor:style.color);
    const [light,dark] = [relativeLuminance(blend(fg,bg)),relativeLuminance(bg)].sort((a,b)=>b-a);
    return { label:node.textContent.trim() || node.name,ratio:(light+.05)/(dark+.05),opacity:Number(style.opacity) };
  });
}

function measureSheet() {
  const papers = [...document.querySelectorAll('#sheet .paper')];
  const rows = papers.map(paper=>[...paper.querySelectorAll('.music-line')].map(row=>[...row.querySelectorAll('.music-bar')].map(bar=>Number(bar.dataset.measureIndex))));
  const names = papers.map(paper=>[...paper.querySelectorAll('.chord-symbol')].map(node=>[
    Number(node.dataset.chordBeat ?? node.dataset.renderChordBeat),node.dataset.chordSymbol,node.dataset.chordReminder??'',node.matches('button'),
  ]));
  const grips = papers.map(paper=>[...paper.querySelectorAll('.inline-chord-grip')].map(node=>Number(node.dataset.gripBeat)));
  return { rows,names,grips,
    noOverflow:papers.every(paper=>[...paper.querySelectorAll('.music-line')].every(row=>row.getBoundingClientRect().bottom<=paper.querySelector('.paper-foot').getBoundingClientRect().top+1)),
    viewport:[innerWidth,innerHeight] };
}

function repetitions(rows, scope) {
  if (scope === 'all') return chords;
  const boundaries = rows.flatMap(pageRows=>{
    if (scope === 'measure') return pageRows.flat();
    if (scope === 'system') return pageRows.map(row=>row[0]);
    return scope === 'page' ? [pageRows[0][0]] : [];
  });
  const reminders = boundaries.flatMap(index=>{
    const beat=index*4;
    if (changes.some(([attack])=>attack===beat)) return [];
    const active=chords.findLast(([attack])=>attack<=beat);
    return active ? [[beat,active[1]]] : [];
  });
  return [...changes,...reminders].sort((a,b)=>a[0]-b[0]);
}

async function assertNotation(c,scope) {
  const result = await c.read(`(${measureSheet})()`);
  assert.equal(result.rows.length,2,JSON.stringify(result.rows));
  assert.equal(result.noOverflow,true);
  assert.deepEqual(result.rows.flat(2),Array.from({length:24},(_,index)=>index));
  assert.deepEqual(result.names.flat().map(([beat,symbol])=>[beat,symbol]),repetitions(result.rows,scope));
  assert.deepEqual(result.grips,result.names.map(names=>names.map(([beat])=>beat)));
  for (const [beat,,reminder,editable] of result.names.flat()) {
    assert.equal(editable,reminder!=='held',`Een vastgehouden akkoord op tel ${beat} is geen extra invoerpunt`);
  }
  return result;
}

async function auditChordReminders({c,dialog,output,openProject,exportPdf}) {
  const file = path.join(output,'proef-akkoordherhaling-24.guitarist');
  const project = reminderFixture();
  await fs.writeFile(file,JSON.stringify(project));
  dialog.showOpenDialog = async()=>({canceled:false,filePaths:[file]});
  await openProject(c,title);
  const chordsStation = () => c.click(c.actions('station:chords'));
  const outputStation = () => c.click(c.actions('station:output'));
  const openStyle = () => c.click('#tool-panel [data-action="sheet-dialog:style"]');
  async function closeStyle() {
    await c.click('#sheet-dialog[open] [data-action="sheet-dialog-close"]');
    await c.until('!document.querySelector("#sheet-dialog[open]")','Bladstijl is gesloten');
  }
  await chordsStation();
  const visible = await c.read(`(() => {
    const panel=document.querySelector('${inspector}');
    const panelBox=panel.getBoundingClientRect(), field=panel.querySelector('[name=${primary}]');
    const box=field.getBoundingClientRect();
    return { labels:[...panel.querySelectorAll('label span')].map(label=>label.textContent.trim()),
      visible:field.checkVisibility() && box.top>=panelBox.top && box.bottom<=Math.min(panelBox.bottom,innerHeight) };
  })()`);
  assert.deepEqual(visible,{labels:['Akkoordnamen en grepen alleen bij wisselingen','Elke maat','Begin van elke regel','Begin van elke pagina'],visible:true});
  const initial = [[primary,true,false],...controls.slice(1).map(name=>[name,false,false])];
  assert.deepEqual(await states(c,inspector),initial);
  await c.screenshot('d34-akkoorden-zichtbare-keuzes');
  const observed = {};
  async function checkVariant(scope) {
    const notation = await assertNotation(c,scope);
    await outputStation();
    const pdf = await exportPdf(`d34-pdf-${scope}`);
    assert.equal(pdf.pages,2);
    assert.deepEqual(pdf.printed,notation.names.map(names=>names.map(([,symbol])=>symbol)));
    observed[scope] = { notation,pdf };
    await chordsStation();
  }
  await checkVariant('default');
  await choose(c,inspector,system,true);
  await checkVariant('system');
  await choose(c,inspector,system,false);
  await outputStation();
  await openStyle();
  assert.deepEqual(await states(c,sheetStyle),initial);
  await choose(c,sheetStyle,page,true);
  await c.screenshot('d34-bladstijl-begin-pagina');
  await closeStyle();
  await chordsStation();
  assert.deepEqual(await states(c,inspector),[[primary,true,false],[measure,false,false],[system,false,false],[page,true,false]]);
  await checkVariant('page');
  await choose(c,inspector,measure,true);
  const inherited = [[primary,true,false],[measure,true,false],[system,true,true],[page,true,true]];
  assert.deepEqual(await states(c,inspector),inherited);
  const lockCount = async scope => c.read(`document.querySelectorAll(${JSON.stringify(`${scope} .chord-display-inherited [data-icon="lock"]`)}).length`);
  const inspectorLocks = await lockCount(inspector);
  if (process.argv.includes('--d36-locks')) assert.equal(inspectorLocks,2);
  await c.screenshot('d36-akkoorden-elke-maat');
  await checkVariant('measure');
  await outputStation();
  await openStyle();
  assert.deepEqual(await states(c,sheetStyle),inherited);
  const sheetStyleLocks = await lockCount(sheetStyle);
  if (process.argv.includes('--d36-locks')) assert.equal(sheetStyleLocks,2);
  await c.screenshot('d36-bladstijl-elke-maat');
  await closeStyle();
  await chordsStation();
  await c.click('.workspace-top-actions [data-action="save-project"]');
  await c.until('document.querySelector("#notice")?.textContent.includes("Bewaard")','Maat- en paginakeuze zijn opgeslagen');
  const stored = JSON.parse(await fs.readFile(file,'utf8'));
  assert.equal(stored.settings[measure],true);
  assert.equal(stored.settings[system],false);
  assert.equal(stored.settings[page],true);
  assert.deepEqual(stored.score.parts[0].chords.map(({beat,symbol})=>[beat,symbol]),chords);
  await choose(c,inspector,measure,false);
  await openProject(c,title);
  await chordsStation();
  await c.until(`${c.get(selector(inspector,measure))}.checked`,'Heropenen herstelt de opgeslagen maatkeuze');
  assert.deepEqual(await states(c,inspector),[[primary,true,false],[measure,true,false],[system,true,true],[page,true,true]]);
  await choose(c,inspector,measure,false);
  assert.deepEqual(await states(c,inspector),[[primary,true,false],[measure,false,false],[system,false,false],[page,true,false]]);
  await choose(c,inspector,page,false);
  assert.deepEqual(await states(c,inspector),initial);
  assert.equal(await lockCount(inspector),0);
  await c.screenshot('d36-standaard-hersteld');
  await checkVariant('reset');
  assert.deepEqual(observed.reset.notation,observed.default.notation);
  assert.deepEqual(observed.reset.pdf.printed,observed.default.pdf.printed);
  assert.deepEqual(observed.reset.pdf.shapeCounts,observed.default.pdf.shapeCounts);
  await choose(c,inspector,primary,false);
  assert.deepEqual(await states(c,inspector),[[primary,false,false],...controls.slice(1).map(name=>[name,false,true])]);
  await checkVariant('all');
  const totalPaths = item => item.pdf.shapeCounts.reduce((sum,count)=>sum+count,0);
  for (const scope of ['all','page','system','measure']) assert.ok(totalPaths(observed[scope])>totalPaths(observed.default));

  const contrast = {};
  for (const theme of ['light','dark','contrast']) {
    await selectTheme(c,theme);
    const samples = {};
    for (const scope of [inspector,sheetStyle]) {
      if (scope===sheetStyle) { await outputStation(); await openStyle(); }
      const help = await c.read(`${c.get(scope+' .chord-display-help')}.textContent.trim()`);
      assert.equal(help,'Niet nodig: alle akkoorden worden getoond.');
      const ratios = await c.read(`(${contrastFor})(${JSON.stringify(scope)})`);
      assert.equal(ratios.length,10,JSON.stringify(ratios));
      assert.ok(ratios.every(row=>row.ratio>=4.5&&row.opacity===1),JSON.stringify(ratios));
      const section = scope===inspector?'akkoorden':'bladstijl';
      samples[section]=ratios;
      await c.screenshot(`d34-${theme}-${section}-uitgeschakeld`);
      if (scope===sheetStyle) { await closeStyle(); await chordsStation(); }
    }
    contrast[theme]=samples;
  }
  await selectTheme(c,'light');
  return { visible,persisted:true,sharedSettings:true,inherited,inspectorLocks,sheetStyleLocks,resetEqual:true,observed,contrast };
}

module.exports = {auditChordReminders};
