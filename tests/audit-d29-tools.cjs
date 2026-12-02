'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { controls, fixture } = require('./audit-d9.cjs');

const modal = 'dialog.harmony-dialog[open]';
const action = (id) => `[data-h-action="${id}"]`;
const named = (name) => `[name="${name}"]`;
const summary = (icon) => `summary:has([data-icon="${icon}"])`;
const priority = ['K102', 'K103', 'K291', 'K540', 'K085', 'K608'];
const noButtonIcon = {
  field: 'Invoerveld. De naam staat bij het veld.',
  choice: 'Keuzelijst. De naam staat bij de lijst.',
  toggle: 'Selectievakje. Het vinkje toont de gekozen stand.',
  candidate: 'Het akkoord en de trap benoemen de keuze zelf.',
  grip: 'Het greepdiagram op de knop toont de keuze zelf.',
  pivot: 'Akkoordnaam en beide graden tonen het gemeenschappelijke akkoord. De kaart speelt het akkoord af.',
};

const tools = [
  ['construct', 'Akkoord opbouwen', 0, [
    ['K062', action('build-mode:symbol')], ['K068', action('build-mode:build')],
    ['K289', action('degree-add')], ['K609', action('degree:1:remove')],
    ['K116', named('symbolEdit'), 'choice'],
    ['K268', action('audition-preview')], ['K474', action('audition-original')], ['K531', action('stop')],
    ['K608', action('help')], ['K085', '.harmony-dialog-header ' + action('close')], ['K540', action('apply')],
  ]],
  ['degrees', 'Akkoordtonen toevoegen of wijzigen', 0, [
    ['K102', action('degree:1:1')], ['K103', action('degree:1:-1')],
  ]],
  ['explain', 'De gekozen muziek stap voor stap begrijpen', 0, [
    ['K120', '[data-h-action^="interpretation:"]', 'candidate'],
  ]],
  ['position', 'Een halsgebied kiezen', 1, [
    ['K301', named('neck'), 'choice'], ['K301', named('bassMode'), 'choice'],
    ['K412', summary('harmony-ensemble')], ['K658', summary('harmony-position')],
    ['K216', action('candidate:0'), 'grip'], ['K246', summary('settings')],
    ['K265', action('view-comparison')], ['K291', action('preferences')], ['K391', action('more-grips')],
    ['K638', '.harmony-grip-comparison > summary'],
  ]],
  ['manual', 'Zelf een greep opbouwen', 1, [
    ['K304', named('manual'), 'toggle'], ['K571', named('fret0'), 'field'],
  ]],
  ['scales', 'Toonladders op de hals onderzoeken', 0, [
    ['K353', named('scaleRoot'), 'field'], ['K353', named('scaleFamily'), 'choice'], ['K353', named('rotation'), 'choice'],
  ]],
  ['parallel', 'Twee ladders vanaf dezelfde grondtoon vergelijken', 0, [
    ['K539', named('compareFamily'), 'choice'], ['K539', named('compareRotation'), 'choice'],
  ]],
  ['function', 'Akkoordgraden en mogelijke functies', 0, [
    ['K305', named('analysisKey'), 'field'], ['K305', named('analysisMode'), 'choice'], ['K305', named('seventh'), 'toggle'],
  ]],
  ['substitute', 'Alternatieve harmonieën onder dezelfde melodie', 1, [
    ['K026', action('candidate:0'), 'candidate'], ['K163', named('preserveMelody'), 'toggle'],
  ]],
  ['cadences', 'Slotbewegingen in hun context onderzoeken', [0, 2], [
    ['K552', named('phraseEnd'), 'toggle'],
  ]],
  ['walkdown', 'Grepen verbinden met minder beweging', [4, 5], [
    ['K214', action('candidate:1'), 'candidate'], ['K454', summary('harmony-position')], ['K493', action('candidate:0')],
    ['K663', named('division'), 'choice'], ['K663', named('chromatic'), 'toggle'], ['K663', named('preserveMelody'), 'toggle'],
  ]],
  ['modulation', 'Gemeenschappelijke akkoorden tussen toonsoorten', 0, [
    ['K272', '[data-h-action^="pivot:"]', 'pivot'], ['K425', named('targetKey'), 'field'],
  ]],
  ['transpose', 'Een passage naar een andere toonhoogte', [0, 2], [
    ['K333', named('interval'), 'choice'], ['K333', named('up'), 'choice'],
  ]],
];

function configuration() {
  const project = fixture();
  project.score.title = 'Proef · Gereedschappen voor akkoorden';
  project.score.key = 'C';
  const part = project.score.parts[0];
  part.chords = ['C6', 'F', 'G7', 'C', 'Bb', 'G'].map((symbol, index) => ({ symbol, beat: index * 4, duration: 4 }));
  const chordNotes = [[48, 5, 3], [55, 4, 5], [57, 3, 2], [64, 2, 5]];
  part.notes = [
    ...chordNotes.map(([midi, string, fret]) => ({ midi, string, fret, beat: 0, duration: 1 })),
    ...part.notes.slice(1),
  ];
  return project;
}

async function openTool(c, id, label, selection) {
  const [first, last] = Array.isArray(selection) ? selection : [selection];
  const measure = (index) => `#sheet [data-select-measure="${index}"]`;
  await c.click(measure(first));
  if (last !== undefined) {
    await c.read(`${c.get(measure(last))}.dispatchEvent(new MouseEvent('click', { bubbles:true, shiftKey:true }))`);
    await c.frame();
  }
  await c.click('.d5-palette-trigger');
  const search = c.get('[data-c-global-query]');
  await c.until(`Boolean(${search})`, 'Opdrachtenpalet');
  await c.read(`(${search}.value=${JSON.stringify(label)},${search}.dispatchEvent(new Event('input',{bubbles:true})))`);
  const commandTool = id === 'walkdown' ? 'voicelead' : id;
  const command = `[data-command-action="harmony-tool:${commandTool}"]:not([data-d5-unavailable])`;
  await c.click(command);
  if (id !== commandTool) await c.click(`${modal} ${action('tool:' + id)}`);
  await c.until(`Boolean(${c.get(`${modal}[data-harmony-tool="${id}"]`)})`, `Gereedschap ${id}`);
}

async function change(c, name, value) {
  const field = c.get(`${modal} ${named(name)}`);
  await c.read(`${field}.value=${JSON.stringify(value)};${field}.dispatchEvent(new Event('change',{bubbles:true}));true`);
  await c.frame();
}

async function prepare(c, tool) {
  if (tool === 'construct') await change(c, 'symbolEdit', 'music');
  if (tool === 'position') {
    await change(c, 'neck', '5');
    await change(c, 'bassMode', 'any');
    await c.click(`${modal} ${summary('settings')}`);
    await change(c, 'mode', 'accompaniment');
    await c.click(`${modal} ${summary('settings')}`);
    if (await c.read(`Boolean(${c.get(`${modal} ${action('view-comparison')}`)})`)) {
      await c.click(`${modal} ${action('view-comparison')}`);
      await c.read(`document.querySelector('${modal} .harmony-visual-stage').scrollTo({top:0,behavior:'instant'})`);
    }
  }
  if (tool === 'walkdown') {
    await c.click(`${modal} ${action('candidate:1')}`);
  }
}

function readEvidence(scope, checks, highlight = true) {
  const dialog = document.querySelector(scope);
  const byRect = (target) => {
    const rect = target.getBoundingClientRect();
    const container = target.closest('.harmony-controls,.harmony-visual-stage') || dialog;
    const bounds = container.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 &&
      rect.top >= Math.max(0, bounds.top) - 1 && rect.bottom <= Math.min(innerHeight, bounds.bottom) + 1;
  };
  return checks.map(([id, selector, kind]) => {
    const node = dialog.querySelector(selector);
    if (!node) return { id, selector, kind, missing: true };
    const label = node.closest('label')?.querySelector(':scope > span');
    const icon = node.querySelector('[data-icon]')?.dataset.icon ?? null;
    const name = node.getAttribute('aria-label') || node.title || label?.textContent.trim() || node.textContent.trim();
    const inImage = byRect(node);
    if (highlight && inImage) {
      node.style.outline = '2px solid #bc4800';
      node.style.outlineOffset = '-2px';
    }
    return { id, selector, kind, icon, name, inImage, inactive: node.disabled || node.getAttribute('aria-disabled') === 'true' };
  });
}

async function snapshotTool(c, tool, checks) {
  const evidence = () => c.read(`(${readEvidence.toString()})(${JSON.stringify(modal)},${JSON.stringify(checks)})`);
  const first = await evidence();
  await c.screenshot(tool);
  const rows = first.map((row) => ({ ...row, ...(row.inImage ? { image: `${tool}.png` } : {}) }));
  let page = 1;
  for (const row of rows.filter(({ image, missing }) => !image && !missing)) {
    if (row.image) continue;
    const target = c.get(`${modal} ${row.selector}`);
    await c.read(`${target}.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})`);
    await c.frame();
    const frame = await evidence();
    const name = `${tool}-${++page}`;
    await c.screenshot(name);
    for (const visible of frame.filter(({ inImage }) => inImage)) {
      const current = rows.find(({ id, selector }) => id === visible.id && selector === visible.selector);
      if (!current.image) current.image = `${name}.png`;
    }
  }
  return rows.map(({ kind, inImage, ...row }) => ({
    ...row,
    ...(kind && !row.icon ? { reason: noButtonIcon[kind] } : {}),
  }));
}

async function checkInventory(rows) {
  const numbers = [...new Set(rows.map(({ id }) => id))].sort();
  assert.equal(numbers.length, 38);
  if (!process.env.GC_D29_ACTION_INVENTORY) return;
  const prior = JSON.parse(await fs.readFile(process.env.GC_D29_ACTION_INVENTORY, 'utf8'));
  const published = prior.rows.filter(({ uitzondering }) => uitzondering?.startsWith('Bediening binnen')).map(({ nummer }) => nummer).sort();
  assert.deepEqual(numbers, published);
}

async function runAuditD29Tools({ win, app, dialog, output }) {
  const c = controls(win, output);
  const originalOpen = dialog.showOpenDialog;
  const report = { version: app.getVersion(), packaged: app.isPackaged, visible: win.isVisible(), tools: [], status: 'running' };
  const input = configuration();
  const file = path.join(output, 'gereedschappen.guitarist');
  try {
    await fs.writeFile(file, JSON.stringify(input));
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    c.wc.debugger.attach('1.3');
    await c.wc.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
    await c.until('Boolean(document.querySelector("#workspace"))', 'Werkruimte start');
    if (process.argv.includes('--visible-tool-windows')) {
      win.show();
      await c.frame();
      assert.equal(report.visible = win.isVisible(), true);
    }
    await c.key('o', 'KeyO', 2);
    await c.until(`document.querySelector('.workspace-title h1')?.textContent === ${JSON.stringify(input.score.title)}`, 'Werkmap laden');
    await c.click(c.actions('station:chords'));
    for (const [tool, label, selection, checks] of tools) {
      report.current = tool;
      await openTool(c, tool, label, selection);
      await prepare(c, tool);
      report.tools.push({ tool, rows: await snapshotTool(c, tool, checks) });
      await c.key('Escape');
      await c.until(`!${c.get(modal)}`, `Gereedschap ${tool} sluiten`);
    }
    const rows = report.tools.flatMap(({ rows }) => rows);
    await checkInventory(rows);
    assert.ok(priority.every((id) => rows.some((row) => row.id === id && row.icon && row.image)), 'Zes prioriteitsknoppen met pictogram');
    assert.deepEqual(rows.filter(({ missing, image, icon, reason }) => missing || !image || (!icon && !reason)), []);
    report.rows = new Set(rows.map(({ id }) => id)).size;
    delete report.current;
    report.status = 'passed';
  } catch (error) {
    report.status = 'failed';
    report.error = error.stack;
    await c.screenshot('fout').catch(() => {});
    throw error;
  } finally {
    dialog.showOpenDialog = originalOpen;
    if (c.wc.debugger.isAttached()) c.wc.debugger.detach();
    await fs.writeFile(path.join(output, 'd29-gereedschappen.json'), JSON.stringify(report, null, 2));
  }
}

module.exports = { runAuditD29Tools, configuration, openTool, prepare, tools };
