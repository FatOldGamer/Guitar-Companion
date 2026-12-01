import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const read = (file) => readFile(new URL(file, root), 'utf8');
const [data, accents, renderer] = await Promise.all([
  read('src/icons-data.json').then(JSON.parse),
  read('src/accent-tokens.json').then(JSON.parse),
  read('scripts/ui-icons-renderer.txt'),
]);
const generated = '// Gegenereerd door scripts/generate-ui-icons.mjs uit de gegevens van iconenset 3.\n';
const declarations = ['ICON_GENRES', 'ICON_GENRE_LABELS', 'ICON_GENRE_THEMES', 'ICON_GENRE_NOTES',
  'BASE', 'ALIAS', 'GENRE', 'MIN_SIZE', 'RECIPE', 'FIT', 'SCREEN_FIT', 'ENDS'];
const javascript = declarations.map((key) => key.startsWith('ICON_GENRE')
  ? `export const ${key} = Object.freeze(${JSON.stringify(data[key])});`
  : `const ${key} = ${JSON.stringify(data[key])};`).join('\n');
const css = data.ICON_GENRES.flatMap((genre) => {
  const { light, dark, contrast } = accents[genre];
  return [
    `.ui-icon[data-genre='${genre}'] { --genre-k: ${data.RECIPE[genre].k}; }`,
    `:root[data-genre='${genre}'] { --genre-accent: ${light}; }`,
    `:root[data-genre='${genre}'][data-interface-theme='dark'] { --genre-accent: ${dark}; }`,
    `:root[data-genre='${genre}'][data-interface-theme='contrast'] { --genre-accent: ${contrast}; }`,
  ];
}).join('\n');
const files = [
  ['src/ui-icons.mjs', `${generated}\n${javascript}\n\n${renderer}`],
  ['src/icon-genre-tokens.css', `/* Gegenereerd uit src/accent-tokens.json en src/icons-data.json. */\n${css}\n`],
];
const check = process.argv.includes('--check');
for (const [file, contents] of files) {
  const url = new URL(file, root);
  if (!check) await writeFile(url, contents);
  else if (await readFile(url, 'utf8') !== contents) throw Error(`Voer de iconengenerator uit. Dit bestand wijkt af: ${fileURLToPath(url)}`);
}
