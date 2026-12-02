import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { XMLValidator } from 'fast-xml-parser';
import data from '../src/icons-data.json' with { type: 'json' };
import accents from '../src/accent-tokens.json' with { type: 'json' };
import {
  getIconGenre, ICON_GENRES, ICON_GENRE_NOTES, iconMinSize, iconSet, iconWidth, setIconGenre, UI_ICON_NAMES, uiIcon,
} from '../src/ui-icons.mjs';

const genreChanges = [
  'brush-down', 'brush-up', 'chords', 'genre', 'harmony-cadence', 'harmony-grip', 'harmony-style',
  'nt-suggest-progression', 'part-guitar',
];
const unstyled = (name, genre) => {
  if (Object.hasOwn(data.GENRE[genre], name)) return data.GENRE[genre][name];
  if (Object.hasOwn(data.ALIAS, name)) return unstyled(data.ALIAS[name], genre);
  return data.BASE[name];
};
const shaft = markup => [...markup.matchAll(/<path d="([^"]+)"/g)].map(match=>match[1]);

test('the renderer and genre CSS tokens are deterministic products of the editable input', () => {
  execFileSync(process.execPath, ['scripts/generate-ui-icons.mjs', '--check'], { cwd:new URL('../', import.meta.url) });
});

test('all 2.274 icon/genre entries are bounded XML units drawn without fonts or fixed paint', () => {
  assert.equal(ICON_GENRES.length, 6);
  assert.equal(UI_ICON_NAMES.length, 379);
  assert.equal(Object.keys(data.ALIAS).length,62);
  assert.equal(Object.values(data.FIT).flatMap(Object.keys).length,56);
  const actualMin = UI_ICON_NAMES.map(iconMinSize);
  assert.deepEqual([16,20,24].map(size=>actualMin.filter(value=>value===size).length),[182,92,105]);
  for (const genre of ICON_GENRES) {
    const set = iconSet(genre);
    assert.deepEqual(Object.keys(set), UI_ICON_NAMES);
    assert.equal(iconMinSize('genre-'+genre),24);
    for (const name of UI_ICON_NAMES) {
      const svg = uiIcon(name, genre);
      assert.equal(XMLValidator.validate(svg), true, `${genre}/${name}`);
      assert.equal(iconWidth(name, genre), set[name].width);
      assert.match(svg, /viewBox="0 0 (24|32|40) 24"/);
      if (set[name].width!==24) assert.match(name, /^(dynamic-|nt-dyn-)/);
      assert.doesNotMatch(svg, /<text\b|(?:font-family|on\w+)\s*=|#[0-9a-f]{3,8}\b|\b(?:href|src)\s*=/i);
      for (const match of svg.matchAll(/\b(?:fill|stroke)="([^"]+)"/g)) assert.match(match[1], /^(?:none|currentColor)$/);
    }
  }
});

test('all 21 small-icon factors are read from the set and each produces one fitting transform', () => {
  assert.equal(Object.values(data.small).flatMap(Object.keys).length,21);
  for (const [genre,fits] of Object.entries(data.small)) for (const [name,fit] of Object.entries(fits)) {
    assert.ok(ICON_GENRES.includes(genre) && UI_ICON_NAMES.includes(name));
    assert.ok(fit > .8 && fit < (data.FIT[genre][name] ?? 1));
    const shape = iconSet(genre)[name].inner;
    assert.deepEqual([...shape.matchAll(/translate\((\d+) 12\) scale\(([\d.]+)\) translate\(-\1 -12\)/g)]
      .map(match=>Number(match[2])),[fit],`${genre}/${name}`);
  }
});

test('the six silhouettes differ only at the reference overrides and rock has a sharp spelling switch', () => {
  for (const genre of ICON_GENRES.slice(1)) {
    const changed = UI_ICON_NAMES.filter(name =>
      unstyled(name, genre)!==unstyled(name, 'standaard')).sort();
    const expected = genre==='rock' ? [...genreChanges,'enharmonic','nt-spelling-swap'].sort() : genreChanges;
    assert.deepEqual(changed, expected, genre);
    assert.equal(unstyled('genre',genre),unstyled('genre-'+genre,genre));
    assert.equal(unstyled('harmony-style',genre),unstyled('genre',genre));
  }
  assert.equal(unstyled('flat','rock'),unstyled('flat','standaard'));
  assert.equal(unstyled('nt-flat','rock'),unstyled('flat','rock'));
  assert.equal(unstyled('enharmonic','rock'),unstyled('nt-spelling-swap','rock'));
  const disallowed = [...shaft(unstyled('flat','standaard')),shaft(unstyled('enharmonic','standaard')).at(-1)];
  for (const name of UI_ICON_NAMES.filter(name=>!['flat','nt-flat'].includes(name))) {
    const svg = uiIcon(name,'rock');
    assert.doesNotMatch(svg,/♭|&(?:flat|#9837|#x266d);/i,name);
    for (const flat of disallowed) assert.ok(!svg.includes(`d="${flat}"`),name);
  }
  assert.doesNotMatch(ICON_GENRE_NOTES.rock,/♭|\b(?:[A-G]b|b(?:II|III|V|VI|VII))\b/);
});

test('setting the current genre is safe and explicit emblem previews stay independent', () => {
  try {
    assert.equal(setIconGenre('jazz'),'jazz');
    assert.equal(getIconGenre(),'jazz');
    assert.match(uiIcon('play'),/data-genre="jazz"/);
    assert.doesNotMatch(uiIcon('play'),/data-genre-static/);
    assert.match(uiIcon('genre-rock','rock'),/data-genre="rock"[^>]+data-genre-static/);
    assert.equal(setIconGenre('constructor'),'standaard');
    assert.match(uiIcon('constructor','<script>'),/data-icon="unknown" data-genre="standaard"/);
  } finally { setIconGenre('standaard'); }
});

const luminance = color => {
  const coefficients=[.2126,.7152,.0722];
  return color.match(/[0-9a-f]{2}/gi).map(value=>parseInt(value,16)/255)
    .map(value=>value<=.04045?value/12.92:((value+.055)/1.055)**2.4)
    .reduce((sum,value,index)=>sum+value*coefficients[index],0);
};
const contrast = (a,b) => {
  const [low,high]=[luminance(a),luminance(b)].sort((a,b)=>a-b);
  return (high+.05)/(low+.05);
};

test('accents reach 4.5:1 on all reference surfaces and actual working, selected and dark panels', () => {
  const tokens = readFileSync(new URL('../src/styles/tokens.css', import.meta.url),'utf8');
  const views = [...tokens.matchAll(/:root(?:\[data-interface-theme='(?:dark|contrast)'\])?\s*\{([^}]+)}/g)]
    .map(match=>[...match[1].matchAll(/--(?:surface|panel|elevated|accent-tint):\s*(#[\da-f]{6});/g)].map(bit=>bit[1]))
    .filter(colors=>colors.length===4);
  assert.equal(views.length,3);
  const surfaces={
    light:['#ffffff','#f2f4f6','#e9edf1'],
    dark:['#172335','#202f43','#293d54','#41474e'],
    contrast:['#080d15','#101923','#1b2b3c','#2b394a'],
  };
  for(const [index,[theme,colors]] of Object.entries(surfaces).entries()) for(const genre of ICON_GENRES) {
    assert.match(accents[genre][theme],/^#[\da-f]{6}$/i);
    for(const surface of [...colors,...views[index]])
      assert.ok(contrast(accents[genre][theme],surface)>=4.5,`${genre}/${theme}: ${accents[genre][theme]} bij ${surface}`);
  }
});
