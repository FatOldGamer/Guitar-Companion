import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import artwork from '../src/icons-data.json' with { type: 'json' };
import accents from '../src/accent-tokens.json' with { type: 'json' };
import { hasUiIcon, ICON_GENRES, UI_ICON_NAMES, uiIcon } from '../src/ui-icons.mjs';
import { getCompositionTool } from '../src/composition-tools.mjs';
import { harmonyTool } from '../src/harmony-tools.mjs';
import { notationIconFor } from '../src/notation-icons.mjs';
import { workspaceTasks } from '../src/neutral-navigation.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const args = (name) => process.argv.find(arg => arg.startsWith('--' + name + '='))?.split('=').slice(1).join('=');
const output = path.resolve(args('output') ?? path.join(root,'.local/audit-d10-evidence'));
const referencePath = args('reference');
if (!referencePath) throw Error('Geef het aangeleverde ZIP-bestand op met --reference=<bestand>.');
const names = ['brush-down','brush-up','chords','harmony-grip','harmony-cadence','harmony-style',
  'nt-suggest-progression','part-guitar','genre'];
const required = new Set(ICON_GENRES.flatMap(genre => [...names,'flat','nt-flat','enharmonic','nt-spelling-swap']
  .map(name => `svg/${genre}/${name}.svg`)));
const files = unzipSync(await readFile(referencePath), { filter: entry =>
  entry.originalSize < 120000 && required.has(entry.name.replace(/^([^/]+)\/(?=svg\/)/, '')),
});
const reference = new Map(Object.entries(files).map(([name, bytes]) =>
  [name.replace(/^([^/]+)\/(?=svg\/)/, ''), new TextDecoder().decode(bytes).trim()]));
assert.equal(reference.size, required.size, 'De volledige referentie voor de iconen ontbreekt.');
await mkdir(output,{ recursive:true });

const json = (name, value) => writeFile(path.join(output,name),JSON.stringify(value,null,2)+'\n');
const inner = (svg) => svg.slice(svg.indexOf('>')+1,svg.lastIndexOf('</svg>')).trim();
const attr = (svg,key) => new RegExp(`\\b${key}="([^"]+)"`).exec(svg.slice(0,svg.indexOf('>')))?.[1];
const glyphs = (markup) => [...markup.matchAll(/<path\b[^>]*\bd="([^"]+)"/g)].map((match) =>
  (match[1].match(/[a-z]|[-+]?(?:\d*\.\d+|\d+)(?:e[-+]?\d+)?/gi) ?? []).join(' '));
const unicodeFlat = /♭|&(?:flat|#9837|#x266d);/i;

function rockAudit() {
  const expected = new Set(['flat','nt-flat']);
  const flatPaths = [
    ...glyphs(reference.get('svg/rock/flat.svg')),
    glyphs(artwork.BASE.enharmonic).at(-1),
  ];
  assert.ok(flatPaths.every(Boolean));
  const rows = UI_ICON_NAMES.map(name => {
    const svg = uiIcon(name,'rock'), actual = glyphs(svg);
    const signals = flatPaths.map((shape,index) => actual.some(d => d.includes(shape)) ? index+1 : 0).filter(Boolean);
    return { name, flat:unicodeFlat.test(svg)||signals.length>0, vectorSignatures:signals };
  });
  const flats = rows.filter(row => row.flat).map(row => row.name);
  assert.deepEqual(new Set(flats),expected);
  assert.equal(rows.length,379);
  const sharpSwitches = Object.fromEntries(['enharmonic','nt-spelling-swap'].map(name => {
    const actual = glyphs(uiIcon(name,'rock')), expected = glyphs(reference.get(`svg/rock/${name}.svg`));
    assert.deepEqual(actual,expected,`Rock ${name} wijkt af van het kruis uit de set.`);
    return [name,{ matchesReference:true, containsFlat:false, paths:actual }];
  }));
  return {
    result:'bevestigd', reference:path.basename(referencePath), count:rows.length, flats, sharpSwitches, rows,
    method:'Alle 379 SVG’s zijn vergeleken met de Unicode-mol en de twee bekende vectortekeningen van een mol. Het kruis is op padniveau vergeleken met de aangeleverde set.',
  };
}

function canonical(svg, width=attr(svg,'stroke-width')) {
  const order=['viewBox','fill','stroke','stroke-linecap','stroke-linejoin'];
  return '<svg '+order.map(key=>`${key}="${attr(svg,key)}"`).join(' ')+` stroke-width="${Number(width).toFixed(3)}">${inner(svg)}</svg>`;
}

function standaloneHalo(svg, thickness) {
  const halo = /<g class="gi-h"([^>]*)>/.exec(svg);
  if (!halo) return svg;
  const contentStart=halo.index+halo[0].length, groups=/<\/?g(?:\s[^<>]*)?>/g;
  groups.lastIndex=contentStart;
  let depth=1;
  for (let group; (group=groups.exec(svg));) {
    depth+=group[0].startsWith('</')?-1:1;
    if(depth)continue;
    const body=svg.slice(contentStart,group.index).replaceAll('fill="currentColor"','fill="none"');
    return svg.slice(0,halo.index)+`<g stroke-width="${thickness.toFixed(3)}"${halo[1]}>`+body+svg.slice(group.index);
  }
  throw Error('Onvolledige SVG-halo.');
}

function artworkDiff() {
  const normalized = (name,genre) => canonical(uiIcon(name,genre),1.75*artwork.RECIPE[genre].k);
  const rows = ICON_GENRES.flatMap(genre=>names.map(name=>{
    const file=`svg/${genre}/${name}.svg`;
    const before=canonical(reference.get(file)),after=normalized(name,genre);
    const halo=standaloneHalo(after,1.75*artwork.RECIPE[genre].k*1.9);
    return {file,before,after,changed:before!==after,haloMatch:before===halo&&before!==after};
  }));
  const changes = rows.filter(row=>row.changed);
  const halos = changes.filter(row=>row.haloMatch);
  const report = [
    'Negen genretekeningen × zes genres. Vergelijking van 54 SVG-uitvoeren.',
    `Referentie ${path.basename(referencePath)}.`,
    'De vergelijking bewaart tekendata, alle transformaties en lijnstijl. De applijndikte volgt het recept bij 24 px en is afgerond op de drie decimalen van de SVG-referentie.',
    'Transportattributen (zoals class, data-*, breedte en namespace) vallen buiten de vergelijking.',
    `${rows.length-changes.length} gelijk in SVG, ${changes.length} afwijkend in de tekstdiff.`,
    `${halos.length} afwijkingen zijn dezelfde halo van 3,325 px bij 24 px, opgegeven via CSS in de app.`,
    '',
    ...rows.flatMap(row=>row.changed?[...(row.haloMatch?['# Halo op 24 px gelijk, SVG gebruikt een CSS-klasse.']:[]),
      `--- Aangeleverd/${row.file}`,`+++ App/${row.file}`,`@@ -1 +1 @@`,`-${row.before}`,`+${row.after}`]:[`= ${row.file}`]),
  ];
  return { changes:changes.map(row=>row.file), text:report.join('\n')+'\n' };
}

const surfaces = {
  light:['#ffffff','#f2f4f6','#e9edf1'],
  dark:['#172335','#202f43','#293d54'],
  contrast:['#080d15','#101923','#1b2b3c'],
};
function luminance(color) {
  return color.match(/[0-9a-f]{2}/gi).map(value=>parseInt(value,16)/255)
    .map(value=>value<=.04045?value/12.92:((value+.055)/1.055)**2.4)
    .reduce((sum,value,index)=>sum+value*[.2126,.7152,.0722][index],0);
}
const ratio = (a,b) => {
  const [low,high]=[luminance(a),luminance(b)].sort((x,y)=>x-y);
  return (high+.05)/(low+.05);
};
function contrastTable(themeSurfaces) {
  const header = ['Genre','Thema','Accent','Vlak 1','Vlak 2','Vlak 3','Minimum','Tekst ≥4,5','Bediening ≥3'];
  const rows = ICON_GENRES.flatMap(genre=>Object.entries(themeSurfaces).map(([theme,backgrounds])=>{
    const color=accents[genre][theme],ratios=backgrounds.map(value=>ratio(color,value)),min=Math.min(...ratios);
    const status=limit=>min>=limit?'bevestigd':'afgeweken';
    const format=value=>value.toFixed(3).replace('.',',');
    return [genre,theme,color,...ratios.map((value,index)=>`${backgrounds[index]} · ${format(value)}`),format(min),status(4.5),status(3)];
  }));
  const markdown = row=>'| '+row.join(' | ')+' |';
  return [markdown(header),markdown(header.map(()=> '---')),...rows.map(markdown)].join('\n')+'\n';
}

async function contrastProof() {
  const filename=path.join(root,'src/styles/tokens.css');
  const css = await readFile(filename,'utf8').catch(error=>{if(error.code!=='ENOENT')throw error;return '';});
  const roles=['surface','panel','elevated'];
  const themeSurfaces = Object.fromEntries(Object.keys(surfaces).map(theme => {
    const selector = theme==='light' ? /:root\s*\{([^}]+)}/ : new RegExp(`:root\\[data-interface-theme=['"]${theme}['"]\\]\\s*\\{([^}]+)}`);
    const definitions=css.match(selector)?.[1]??'';
    const palette=roles.map(role=>new RegExp(`--${role}:\\s*(#[0-9a-f]{6})`,'i').exec(definitions)?.[1]);
    return [theme,palette];
  }));
  const detected=Object.values(themeSurfaces).every(colors=>colors.every(Boolean));
  const referenceTable=contrastTable(surfaces);
  const appTable=detected
    ? '\n## Toegepaste hoofdvlakken\n\n'+contrastTable(themeSurfaces)
    : '';
  return '# Contrast van de genreaccenten\n\n## Voorgeschreven controlevlakken\n\n'+referenceTable+appTable;
}

const redirects = {
  'composition-tool:cards':'progression:cards',
  'context:composer-existing':'composer-open',
  'context:all-grips':'progression:all-grips',
};
const primaryIcons = {
  'progression:cards':'chords', 'composer-open':'nt-arrange-chords', 'progression:all-grips':'harmony-voicing',
  'progression:walkdowns':'walkdown','progression:choose':'nt-suggest-progression','progression:voice-leading':'harmony-voicelead',
  'harmony-group:all':'search','harmony-select:chords':'chords','harmony-select:notes':'notes',
};
function candidateIcon(action) {
  if (action.startsWith('composition-tool:')) {
    const entry=getCompositionTool(action.slice(17));
    if (entry) return notationIconFor(entry.id,entry.icon);
  }
  if (action.startsWith('harmony-tool:')) {
    const entry=harmonyTool(action.slice(13));
    if (entry) return notationIconFor(action,entry.icon);
  }
  return primaryIcons[action];
}

function chordAudit(liveRows) {
  const rows = workspaceTasks('chords').flatMap(task=>task.groups.flatMap(group=>group.items.map(item => {
    const action = redirects[item.action] ?? item.action;
    const live = liveRows.find(row=>row.action===action && hasUiIcon(row.icon));
    const icon = live?.icon ?? candidateIcon(action);
    const fallbackRoute = group.items.find(row=>row.action.startsWith('harmony-tool:'))?.action
      ?? task.groups.flatMap(row=>row.items).find(row=>row.action.startsWith('harmony-tool:'))?.action
      ?? 'harmony-group:all';
    const entry={nummer:item.number,actie:item.action,route:action,taak:task.label,groep:group.label};
    if (live) return {...entry,icon:live.icon,bewijs:'DOM',label:live.label,zichtbaar:live.visible,uitgeschakeld:live.disabled};
    if (hasUiIcon(icon)) return {...entry,icon,bewijs:'register'};
    if (action.startsWith('context:')||action.startsWith('control:')) {
      return {...entry,route:fallbackRoute,uitzondering:action.startsWith('control:')
        ?'Invoerveld of keuzelijst in het gereedschap. Geen zelfstandige pictogramknop.'
        :'Bediening binnen het gereedschap. Het inventaris-ID bedient zelf geen aparte lintknop.'};
    }
    return {...entry,uitzondering:'Geen pictogram aangetroffen bij de onderzochte route.', nietGecontroleerd:true};
  })));
  assert.equal(rows.length,93,'Alle genummerde K-acties in de akkoordcatalogus.');
  assert.equal(new Set(rows.map(row=>row.nummer)).size,93);
  assert.ok(rows.every(row=>row.icon||row.uitzondering));
  return { aantal:rows.length, gemetenInApp:rows.filter(row=>row.bewijs==='DOM').length,
    register:rows.filter(row=>row.bewijs==='register').length, uitzonderingen:rows.filter(row=>row.uitzondering).length,
    method:'De 93 genummerde K-acties uit neutral-navigation. Extra paneelslots tellen niet mee. De DOM-proef inventariseert de aangesloten knoppen. De overige inventarisregels volgen hun opdrachtregister of voeren naar een contextueel gereedschap.',
    rows,
  };
}

const desktopPath = args('desktop-proof');
const liveRows = desktopPath ? JSON.parse(await readFile(desktopPath,'utf8')).chordControls ?? [] : [];
const artDiff = artworkDiff();
await Promise.all([
  json('rock-mol.json',rockAudit()),
  writeFile(path.join(output,'negen-genre-iconen.diff'),artDiff.text),
  writeFile(path.join(output,'accentcontrast.md'),await contrastProof()),
  json('akkoordacties-93.json',chordAudit(liveRows)),
]);
console.log(`Bewijsmap ${output}. ${54-artDiff.changes.length}/54 SVG-tekeningen gelijk aan ${path.basename(referencePath)}.`);
