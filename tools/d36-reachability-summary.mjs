import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { unreachedReason } from '../tests/audit-d36-reachability.cjs';

const [input, output] = process.argv.slice(2);
assert.ok(input && output, 'Geef d36-bereikbaarheid.json en het gewenste Markdown-bestand op.');
const data = JSON.parse(await readFile(input, 'utf8'));
assert.ok(['measured','passed'].includes(data.status));
assert.equal(data.rows.length, data.expectedMissing);
assert.equal(new Set(data.rows.map(row => row.id)).size, data.expectedMissing);
assert.equal(data.rows.filter(row => row.best === 'visible').length, data.visibleNative + data.visibleOnlyEmulated);

const number = new Intl.NumberFormat('nl-NL');
const format = value => number.format(value ?? 0);
const label = {
  visible:'Zichtbaar element', root:'Toepassing op het document', outside:'Buiten het zichtbare deel',
  occluded:'Achter een andere laag', hidden:'Verborgen element', pseudo:'Pseudo-element zonder zichtbare weergave',
  absent:'Geen element in de doorlopen toestanden', unsupported:'Selector niet toetsbaar met DOM',
  conditional:'CSS-voorwaarde bleef onwaar', 'not-measured':'Zonder meting',
};
const table = Object.entries(label).map(([key,title]) => `| ${title} | ${format(data.counts[key])} |`).join('\n');
const uncovered = data.rows.filter(row => row.best === 'conditional' || row.best === 'absent' || row.best === 'unsupported');
const sites = Object.entries(Object.groupBy(uncovered,row=>row.file)).sort((a,b)=>b[1].length-a[1].length).slice(0,12)
  .map(([file,rows])=>`| ${file} | ${format(rows.length)} |`).join('\n');
const reasons = {
  'dom-query':'Selector buiten bereik van de DOM-meting',
  'inactive-css-condition':'CSS-voorwaarde was in iedere proef inactief',
  'conditional-selector':'CSS-voorwaarde was in een deel van de proeven inactief',
  'workspace-without-station':'Verwacht een werkruimte zonder data-station',
  'no-cssom-match':'Geen overeenkomst voor selector plus eigenschap in het geladen stijlblad',
  'interaction-selector':'Selector gebruikt een interactietoestand, zoals hover of focus',
  'transient-selector':'Selector verwijst naar voortgang, validatie of foutfeedback',
  'selector-unmatched':'In Chromium geladen selector zonder treffer in deze proeven',
};
const diagnosis = Object.groupBy(uncovered, row=>(row.unreached ?? unreachedReason(row)).category);
const reasonsTable = Object.entries(reasons).filter(([key])=>diagnosis[key]?.length)
  .map(([key,title])=>`| ${title} | ${format(diagnosis[key].length)} |`).join('\n');
const cases = Object.groupBy(data.scenes, scene => scene.detached ? 'los-venster' : scene.emulated ? scene.medium : 'hoofdvenster');
const notes = data.failures.length ? data.failures.map(({theme,label: title,reason})=>`- ${theme}, ${title}. ${reason}`).join('\n')
  : 'Alle toegevoegde handelingen zijn uitgevoerd.';

await writeFile(output,`# Kleurtoewijzingen buiten de eerdere schermproef

Alle ${format(data.expectedMissing)} eerder ongemeten toewijzingen uit 0.6d.13 zijn langs dezelfde genummerde regels opnieuw doorgelopen. Per toewijzing vermeldt het register de CSS-voorwaarde, de best bereikte toestand, voorbeelden van vensters, gevonden stijlregels en gemeten eigenschapswaarden. Een kleurvergelijking gebruikt Chromium-berekende waarden van maximaal zestien zichtbare elementen per selector en toestand.

## Meting per toestand

Het register bevat ${format(data.scenes.length)} toestanden, waarvan ${format(cases.hoofdvenster?.length)} in het hoofdvenster en ${format(cases['los-venster']?.length)} in losse greepvensters. Daarnaast bevat het ${format(cases.screen?.length)} toestanden op geëmuleerde smalle schermen en ${format(cases.print?.length)} met het afdrukmedium. Het desktopvenster heeft een minimumbreedte van 780 px. De geëmuleerde toestanden met een kleinere breedte tellen afzonderlijk.

| Best bereikte toestand | Toewijzingen |
| --- | ---: |
${table}

Bij ${format(data.visibleNative)} toewijzingen is een zichtbaar element in een gewoon venster bereikt. ${format(data.visibleOnlyEmulated)} zijn uitsluitend in emulatie bereikt. In ${format(data.approvedColourMeasured)} toewijzingen kwam ook de goedgekeurde kleur voor in de gemeten eigenschap. De CSS-cascadeproef verklaart welke declaratie de doorslag geeft als meerdere regels op een eigenschap van toepassing zijn.

## Grootste resterende groepen

| Bestand | Zonder aangetroffen DOM-element |
| --- | ---: |
${sites}

Geen aangetroffen element betekent alleen dat de selector in deze toestanden geen treffer gaf. Voorwaardelijke fouten, andere projecten, afdrukopbouw buiten het geteste document en oudere schermroutes kunnen eigen elementen toevoegen. Het register vermeldt per regel de inactieve voorwaarden. Een CSSOM-vermelding bevestigt dat de selector en eigenschap geladen waren.

| Aanwijzing bij de niet bereikte selector | Toewijzingen |
| --- | ---: |
${reasonsTable}

De selector met een werkruimte zonder \`data-station\` past niet bij de huidige hoofdwerkruimte. De overige aanwijzingen geven aan wat in de selector of CSSOM is aangetroffen.

## Niet doorlopen stappen

${notes}

[Register per toewijzing](d36-bereikbaarheid.json)
`);

console.log({ analysed:data.rows.length, states:data.scenes.length, visibleNative:data.visibleNative,
  visibleOnlyEmulated:data.visibleOnlyEmulated, approvedColour:data.approvedColourMeasured, counts:data.counts });
