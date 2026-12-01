// @ts-check
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import electron from 'electron';

// The launcher imported by Node returns a path; Electron's types describe the in-app API.
const executable = /** @type {unknown} */ (electron);
if (typeof executable !== 'string') throw new Error('Het Electron-startbestand ontbreekt.');

const project = fileURLToPath(new URL('../', import.meta.url));
const child = spawn(executable, ['.', '--self-test', ...process.argv.slice(2)], {
  cwd: project,
  stdio: 'inherit',
  windowsHide: true,
});

child.once('error', (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
child.once('exit', (code) => {
  process.exitCode = code ?? 1;
});
