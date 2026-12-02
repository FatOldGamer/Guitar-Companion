'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { performance } = require('node:perf_hooks');

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const argument = name => process.argv.find(item => item.startsWith(name + '='))?.slice(name.length + 1);

function nativeRequest(name, encoded, pages, cancelAfter) {
  return `
    (async () => {
      const progress = [], started = performance.now();
      const remove = guitarist.onRecognitionProgress(event => progress.push({ ...event, measuredAt: performance.now() - started }));
      const bytes = Uint8Array.from(atob(${JSON.stringify(encoded)}), char => char.charCodeAt(0));
      const timer = ${JSON.stringify(cancelAfter ?? null)} === null ? null : setTimeout(() => guitarist.cancelRecognition(), ${JSON.stringify(cancelAfter ?? null)});
      try {
        const result = await guitarist.recognize({ name: ${JSON.stringify(name)}, bytes, pages: ${JSON.stringify(pages)} });
        return { result, progress, durationMs: performance.now() - started };
      } catch (error) {
        return { error: error.message, progress, durationMs: performance.now() - started };
      } finally {
        clearTimeout(timer);
        remove();
      }
    })()
  `;
}

async function runAuditD35Pdf({win, app}) {
  const input = argument('--d35-pdf-cases');
  const output = argument('--smoke-out');
  assert.ok(path.isAbsolute(input ?? '') && path.isAbsolute(output ?? ''));
  const cases = JSON.parse(await fs.readFile(input, 'utf8'));
  if (process.argv.includes('--visible-tool-windows')) win.show();
  const report = { status:'running', version:app.getVersion(), packaged:app.isPackaged, visible:win.isVisible(), cases:[] };
  const write = () => fs.writeFile(path.join(output, 'herkenning.json'), JSON.stringify(report,null,2) + '\n');
  await write();
  let mismatches = 0;
  for (const test of cases) {
    assert.match(test.id,/^[a-z0-9-]+$/u);
    const bytes = await fs.readFile(test.file);
    const name = path.basename(test.file);
    const started = performance.now();
    const observed = await win.webContents.executeJavaScript(nativeRequest(name, bytes.toString('base64'), test.pages, test.cancelAfter));
    const { result, progress, error } = observed;
    const entry = {
      ...test, sha256:sha(bytes), durationMs:Math.round(observed.durationMs ?? performance.now() - started),
      firstProgressMs:progress.length ? Math.round(progress[0].measuredAt) : null, progress,
      status:error ? 'failed' : result.canceled ? 'canceled' : 'recognized', ...(error ? { error } : {}),
    };
    if (result?.bytes) {
      const rawFile = test.id + path.extname(result.name);
      assert.match(rawFile,/\.(mxl|musicxml)$/u);
      await fs.writeFile(path.join(output, rawFile), result.bytes);
      const { bytes:unused, ...details } = result;
      entry.music = { ...details, rawFile, rawSha256:sha(result.bytes) };
    }
    assert.equal(sha(await fs.readFile(test.file)),entry.sha256);
    if (test.expected && test.expected !== entry.status) mismatches++;
    report.cases.push(entry);
    await write();
    console.log(JSON.stringify({pdf:test.id,status:entry.status,durationMs:entry.durationMs}));
  }
  report.status = mismatches ? 'failed' : 'passed';
  await write();
  return mismatches ? 1 : 0;
}

module.exports = {runAuditD35Pdf};
