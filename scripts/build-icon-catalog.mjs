import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = new URL('../', import.meta.url);
const read = (file) => readFile(new URL(file, root), 'utf8');

export async function writeIconCatalog(destination) {
  const [renderer, stylesheet, accents, tokens, utilities, catalog, data] = await Promise.all([
    read('src/ui-icons.mjs'), read('src/ui-icons.css'), read('src/icon-genre-tokens.css'),
    read('src/styles/tokens.css'), read('src/styles/utilities.css'),
    read('scripts/icon-catalog.html'), read('src/icons-data.json').then(JSON.parse),
  ]);
  const iconOverrides = utilities.split('/* Iconen: begin */')[1].split('/* Iconen: einde */')[0];
  const css = tokens + '\n' + stylesheet.replace(/^@import[^\n]+/, accents) + iconOverrides;
  const html = catalog.replace('/* APP_CSS */', () => css).replace('/* APP_RENDERER */',
    () => renderer.replace(/^export /gm, '') + '\nconst categories = ' + JSON.stringify(data.CATEGORIES) + ';');
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, html);
  return destination;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await writeIconCatalog(path.resolve(process.argv[2] ?? '.local/icon-catalogus.html'));
