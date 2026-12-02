'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { controls, fixture, probeTitle } = require('./audit-d9.cjs');

const modal = 'dialog.harmony-dialog[data-harmony-tool="explain"][open]';
const command = '[data-command-action="harmony-tool:explain"]';
const trigger = '.d5-palette-trigger';
const commandLabel = 'De gekozen muziek stap voor stap begrijpen';

function contrastSamples(selector) {
  const scope = document.querySelector(selector);
  const targets = [
    ['Selectie', '.harmony-dialog-header .harmony-scope span'],
    ['Aantal noten', '.harmony-controls > small'],
    ['Uitleg akkoordkandidaten', 'button.harmony-result > small'],
    ['Akkoordnaam', '.harmony-visual-stage > .chord-grip-preview > h3'],
    ['Toon in het diagram', '.chord-grip-preview .harmony-readonly-label'],
    ['Grondtoon', '.harmony-tone-token.is-root > strong'],
    ['Titel resultaat', '.harmony-choice-area > h3'],
    ['Toongegevens', '.harmony-facts > dt, .harmony-facts > dd'],
    ['Tonen', '.chord-grip-preview .grip-tone-details > summary'],
    ['Noten in de greep', '.grip-tone-details[open] .voicing-notes p'],
  ];
  const rgb = value => value.match(/[\d.]+/g).map(Number);
  const blend = ([r,g,b,a = 1], base) => [r,g,b].map((value,index) => value * a + base[index] * (1-a));
  const background = node => node ? blend(rgb(getComputedStyle(node).backgroundColor),background(node.parentElement)) : [255,255,255];
  const luminance = channels => channels.map(value => value/255)
    .map(value => value<=0.04045 ? value/12.92 : ((value+0.055)/1.055)**2.4)
    .reduce((sum,value,index)=>sum+value*[0.2126,0.7152,0.0722][index],0);
  return targets.flatMap(([label, query]) => [...scope.querySelectorAll(query)].filter(node => node.checkVisibility()).map(node => {
    const color = getComputedStyle(node).color;
    const surface = background(node);
    const values = [luminance(blend(rgb(color),surface)),luminance(surface)].sort((a,b)=>b-a);
    return { label, text: node.textContent.trim(), color, surface, ratio: +((values[0]+0.05)/(values[1]+0.05)).toFixed(2) };
  }));
}

async function openExplanation(c, theme) {
  await c.click(c.actions('d5-settings'));
  await c.read(`(() => {
    const field = document.querySelector('dialog[open] [name=interfaceTheme]');
    field.value = ${JSON.stringify(theme)};
    field.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await c.click('dialog[open] [value=cancel]');
  await c.click(c.actions('station:chords'));
  await c.click('#sheet [data-select-measure="0"]');
  await c.click(trigger);
  await c.read(`(() => {
    const field = document.querySelector('dialog[open] [data-c-global-query]');
    field.value = ${JSON.stringify(commandLabel)};
    field.dispatchEvent(new Event('input',{bubbles:true}));
  })()`);
  await c.click(command);
  await c.until(`Boolean(${c.get(modal)})`, commandLabel);
}

async function runAuditD33Reading({ win, app, dialog, output }) {
  const c = controls(win, output);
  const originalOpen = dialog.showOpenDialog;
  const report = { status: 'running', version: app.getVersion(), packaged: app.isPackaged, visible: false, themes: {} };
  try {
    c.wc.debugger.attach('1.3');
    win.setContentSize(1424, 921);
    if (process.argv.includes('--visible-tool-windows')) win.show();
    report.visible = win.isVisible();
    await c.until('innerWidth===1424 && innerHeight===921 && Boolean(document.querySelector("#workspace"))', 'Werkruimte');
    const project = fixture();
    project.score.key = 'C';
    const guitar = project.score.parts[0];
    guitar.chords[0] = { symbol: 'C6', beat: 0 };
    const firstGrip = [[48,5,3],[55,4,5],[57,3,2],[64,2,5]];
    guitar.notes = firstGrip.map(([midi,string,fret]) => ({ midi, string, fret, beat: 0, duration: 1 })).concat(guitar.notes.slice(1));
    const filename = path.join(output, 'leesproef.guitarist');
    await fs.writeFile(filename, JSON.stringify(project));
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [filename] });
    await c.key('o', 'KeyO', 2);
    await c.until(`document.querySelector('.workspace-title h1')?.textContent === ${JSON.stringify(probeTitle)}`, 'Leesproef');
    for (const theme of ['light', 'dark', 'contrast']) {
      await openExplanation(c, theme);
      const read = () => c.read(`(${contrastSamples})(${JSON.stringify(modal)})`);
      const initial = await read();
      assert.equal(new Set(initial.map(row => row.label)).size, 9);
      await c.screenshot(`${theme}-akkoorduitleg`);
      await c.click(`${modal} .grip-tone-details > summary`);
      await c.click(`${modal} button.harmony-result`);
      const selected = await read();
      assert.ok(selected.some(row => row.label === 'Noten in de greep'));
      const minimum = Math.min(...[...initial, ...selected].map(row => row.ratio));
      report.themes[theme] = { minimum, initial, selected };
      if (!process.argv.includes('--d33-reading-baseline')) assert.ok(minimum >= 4.5, JSON.stringify(report.themes[theme]));
      await c.screenshot(`${theme}-akkoorduitleg-tonen`);
      await c.key('Escape');
    }
    report.status = 'passed';
  } catch (error) {
    report.status = 'failed';
    report.error = error.stack;
    await c.screenshot('fout').catch(() => {});
    throw error;
  } finally {
    if (c.wc.debugger.isAttached()) c.wc.debugger.detach();
    dialog.showOpenDialog = originalOpen;
    await fs.writeFile(path.join(output, 'd33-leesbaarheid.json'), JSON.stringify(report, null, 2));
  }
}

module.exports = { runAuditD33Reading };
