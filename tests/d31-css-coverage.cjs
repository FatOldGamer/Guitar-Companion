'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {fileURLToPath} = require('node:url');
const {setTimeout: delay} = require('node:timers/promises');

const probe = `(() => {
  const workspace = document.querySelector('#workspace');
  const dialogs = [...document.querySelectorAll('dialog[open]')].map(dialog => ({
    id: dialog.id || dialog.dataset.dialog || '',
    title: dialog.querySelector('h1,h2,h3,[role=heading]')?.textContent.trim().slice(0, 100) || '',
  }));
  return {
    station: workspace?.dataset.station || '',
    tab: workspace?.querySelector('[aria-selected=true]')?.textContent.trim().slice(0, 60) || '',
    tool: location.hash.slice(1, 120),
    dialogs,
    theme: document.documentElement.dataset.interfaceTheme || 'light',
    genre: document.documentElement.dataset.genre || '',
    size: [innerWidth, innerHeight],
  };
})()`;

const recalculate = `(() => {
  document.documentElement.style.setProperty('--gc-css-audit-probe', String(performance.now()));
  return getComputedStyle(document.documentElement).color;
})()`;

function createRecorder(contents, session) {
  const id = contents.id;
  const debuggerApi = contents.debugger;
  const attach = debuggerApi.attach.bind(debuggerApi);
  const detach = debuggerApi.detach.bind(debuggerApi);
  const send = debuggerApi.sendCommand.bind(debuggerApi);
  const snapshots = [];
  const sheets = new Map();
  const errors = [];
  let latest = '';
  let stopped = false;
  let pending = Promise.resolve();

  function remember(_event, method, params) {
    if (method === 'CSS.styleSheetAdded') {
      const {styleSheetId, sourceURL, origin, isInline} = params.header;
      sheets.set(styleSheetId, {id: styleSheetId, url: sourceURL, origin, isInline});
    }
  }

  async function setup() {
    if (!debuggerApi.isAttached()) attach('1.3');
    debuggerApi.on('message', remember);
    await send('DOM.enable');
    await send('CSS.enable');
    await send('CSS.startRuleUsageTracking');
  }

  const ready = setup().catch(error => {
    errors.push(String(error));
    stopped = true;
  });

  async function snapshot(reason, force) {
    await ready;
    if (stopped || contents.isDestroyed()) return;
    const surface = await contents.executeJavaScript(probe);
    const key = JSON.stringify([session.caseName, surface]);
    if (!force && key === latest) return;
    latest = key;
    // Close the previous interval before measuring the current surface afresh.
    const {ruleUsage: transition} = await send('CSS.stopRuleUsageTracking');
    await send('CSS.startRuleUsageTracking');
    await contents.executeJavaScript(recalculate);
    const {coverage} = await send('CSS.takeCoverageDelta');
    snapshots.push({reason, caseName: session.caseName, surface, coverage, transition});
  }

  function record(reason, force = false) {
    if (stopped || contents.isDestroyed()) return pending;
    pending = pending.then(() => snapshot(reason, force)).catch(error => {
      if (!contents.isDestroyed()) errors.push(String(error));
    });
    return pending;
  }

  // Existing acceptance routes capture screenshots through both Electron and CDP.
  debuggerApi.attach = (...args) => { if (!debuggerApi.isAttached()) attach(...args); };
  debuggerApi.detach = () => {};
  debuggerApi.sendCommand = async (method, ...args) => {
    if (method === 'Page.captureScreenshot') await record(method, true);
    return send(method, ...args);
  };
  const capturePage = contents.capturePage.bind(contents);
  contents.capturePage = async (...args) => {
    await record('capturePage', true);
    return capturePage(...args);
  };

  const timer = setInterval(() => {
    if (!contents.isDestroyed()) void record('route');
  }, 250);
  timer.unref();
  contents.once('destroyed', () => clearInterval(timer));

  async function assets() {
    return Promise.all([...sheets.values()].map(async sheet => {
      if (!sheet.url.startsWith('file:') || sheet.isInline) return sheet;
      const asset = path.basename(fileURLToPath(sheet.url));
      if (!asset.endsWith('.css')) return sheet;
      try {
        const content = await fs.readFile(fileURLToPath(sheet.url));
        return {...sheet, asset, sha256: createHash('sha256').update(content).digest('hex')};
      } catch (error) {
        errors.push(String(error));
        return sheet;
      }
    }));
  }

  return {
    record,
    close: async () => {
      clearInterval(timer);
      await record('end', true);
      stopped = true;
      if (!contents.isDestroyed() && debuggerApi.isAttached()) detach();
      return {id, snapshots, sheets: await assets(), errors};
    },
  };
}

function wrap(smoke) {
  const destination = process.env.GC_D31_COVERAGE_RAW;
  if (!destination) return;
  const isolate = smoke.isolate;
  const run = smoke.run;
  const session = {caseName: ''};
  const recorders = [];
  globalThis.gcD31Surface = async caseName => {
    session.caseName = caseName;
    await Promise.all(recorders.map(recorder => recorder.record('case', true)));
  };
  smoke.isolate = app => {
    app.on('web-contents-created', (_event, contents) => {
      if (contents.getType() === 'window') recorders.push(createRecorder(contents, session));
    });
    isolate(app);
  };
  smoke.run = async context => {
    const {win} = context;
    win.setContentSize(1424, 921);
    await globalThis.gcD31Surface('Start');
    let status;
    let error = null;
    try {
      status = process.argv.includes('--d31-extra-windows')
        ? await require('./d31-extra-windows.cjs').runExtraWindows(context)
        : await run(context);
      return status;
    } catch (failure) {
      error = String(failure);
      throw failure;
    } finally {
      const targets = await Promise.all(recorders.map(recorder => recorder.close()));
      await fs.writeFile(destination, JSON.stringify({
        route: process.env.GC_D31_COVERAGE_ROUTE, status, error, args: process.argv,
        width: 1424, height: 921, visible: win.isVisible(), targets,
      }));
    }
  };
}

module.exports = {wrap};
