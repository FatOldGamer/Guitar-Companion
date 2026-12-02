import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { colourPlanHtml } from './colour-plan-html.mjs';
import { buildModel, verifyColourPlan } from './colour-plan-model.mjs';
import { inspectStyles } from './style-census.mjs';

const [previous, output, source] = process.argv.slice(2);
if (!previous || !output || !source)
  throw new Error('Gebruik: node tools/build-colour-plan.mjs <vorige-inventaris.json> <uitvoermap> <bronmap-v0.6d.10>');
const [inventory, baseline, current] = await Promise.all([
  readFile(resolve(previous), 'utf8').then(JSON.parse), inspectStyles(resolve(source)), inspectStyles(resolve('src')),
]);
const model = buildModel(inventory, baseline, current);
const proof = verifyColourPlan(model);
await mkdir(output, { recursive: true });
await Promise.all([
  writeFile(join(output, 'Kleurenblad.html'), colourPlanHtml(model)),
  writeFile(join(output, 'kleurplan.json'), JSON.stringify(model, null, 2) + '\n'),
  writeFile(join(output, 'beeldbewijs-nodig.json'), JSON.stringify(model.approvalQueue, null, 2) + '\n'),
  writeFile(join(output, 'datacontrole.json'), JSON.stringify(proof, null, 2) + '\n'),
  writeFile(join(output, 'LEESMIJ.md'), `# Kleurplan beoordelen

Open \`Kleurenblad.html\` in een browser. Het eerste scherm toont de aantallen per thema en de rolkleuren. Kies daarna een functie en open de gewenste rol. Met **Eigenschap** vergelijk je bijvoorbeeld alleen randen. Iedere declaratie is uitklapbaar.

Maak voor een leesbare afbeelding een browseropname op 1.440 × 1.050 pixels bij 100% zoom. Leg het overzicht en de rollen afzonderlijk vast. Gebruik bij lange tabellen een afbeelding per functie. Samenvoegingen boven ΔE 6 vragen daarnaast vóór- en nabeeld in de echte app per venster. De te controleren vensters staan in \`beeldbewijs-nodig.json\`. Een afbeelding van het kleurenblad is daar geen vervanging voor.

Maak dezelfde uitvoer vanuit de projectmap met de JSON van het vorige kleurenblad en de gearchiveerde bronmap van tag \`v0.6d.10\`.

\`\`\`powershell
node tools/build-colour-plan.mjs ".local/d11-verification/kleurrollen-voorstel.json" ".local/d11b-kleurplan" ".local/d29-theory-snapshot-baseline/src"
\`\`\`

De generator schrijft alleen rapporten. De code en kleuren van de app blijven zoals ze waren.
`),
]);
console.log(JSON.stringify(proof));
