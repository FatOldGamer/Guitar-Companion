import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { applyCountLabel, applyToLabel } from '../src/ui/labels.mjs';

const read = (file) => readFile(new URL('../' + file, import.meta.url), 'utf8');

test('the application has six spacing, four radius and seven type tokens', async () => {
  const css = await read('src/styles/tokens.css');
  const sizes = (family) => [...css.matchAll(new RegExp(`^  --${family}-(\\w+):`, 'gm'))].map((row) => row[1]);
  assert.deepEqual(sizes('space'), ['4', '8', '12', '16', '24', '32']);
  assert.deepEqual(sizes('radius'), ['4', '8', '12', 'round']);
  assert.deepEqual(sizes('type'), ['11', '12', '13', '14', '16', '20', '24']);
  assert.ok(sizes('layer').length >= 3);
});

test('selection, panel and dialog share the foundations without a new color value', async () => {
  const css = await read('src/ui/panel.css');
  assert.match(css, /\.ui-panel-head/u);
  assert.match(css, /\.ui-dialog-foot/u);
  assert.match(css, /\[aria-pressed='true'\].+::after/u);
  assert.match(css, /border:\s*solid currentColor/u);
  assert.doesNotMatch(css, /#[\da-f]{3,8}\b|\b(?:rgb|hsl)\(/iu);
  const demo = await read('dev/style-demo.html');
  assert.doesNotMatch(demo, /<style\b|\bstyle=/iu);
  assert.match(demo, /aria-pressed="true"/u);
});

test('apply labels keep their scope and put a colon only in a counted action', () => {
  assert.equal(applyToLabel('maten 1–4'), 'Toepassen op maten 1–4');
  assert.equal(applyCountLabel('', 'de gitaarpartij'), 'Toepassen op de gitaarpartij');
  assert.equal(applyCountLabel('1 met nieuwe noten', 'maat 1'), 'Toepassen: 1 met nieuwe noten · maat 1');
});
