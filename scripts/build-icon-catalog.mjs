import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = new URL('../', import.meta.url);
const read = (file) => readFile(new URL(file, root), 'utf8');

export async function writeIconCatalog(destination) {
  const [renderer, stylesheet, accents, catalog, data] = await Promise.all([
    read('src/ui-icons.mjs'), read('src/ui-icons.css'), read('src/icon-genre-tokens.css'),
    read('scripts/icon-catalog.html'), read('src/icons-data.json').then(JSON.parse),
  ]);
  const css = stylesheet.replace(/^@import[^\n]+/, accents);
  const html = catalog.replace('/* APP_CSS */', () => css).replace('/* APP_RENDERER */',
    () => renderer.replace(/^export /gm, '') + '\nconst categories = ' + JSON.stringify(data.CATEGORIES) + ';');
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, html);
  return destination;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await writeIconCatalog(path.resolve(process.argv[2] ?? '.local/icon-catalogus.html'));
