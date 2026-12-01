import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import electron from 'electron';

const script = fileURLToPath(new URL('./verify-icons.cjs', import.meta.url));
const child = spawn(electron, [script, ...process.argv.slice(2)], { windowsHide: true, stdio: 'inherit' });
child.on('error', (error) => { console.error(error); process.exitCode = 1; });
child.on('exit', (code) => { process.exitCode = code ?? 1; });
