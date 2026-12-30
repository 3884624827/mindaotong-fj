import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const serverProc = spawn(process.execPath, [path.join(__dirname, 'index.mjs')], {
  cwd: rootDir,
  stdio: 'inherit',
  env: { ...process.env, PORT: '3001' },
});

const viteBin = path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');
const clientProc = spawn(process.execPath, [viteBin, '--port', '5173', '--host'], {
  cwd: rootDir,
  stdio: 'inherit',
});

function shutdown() {
  serverProc.kill();
  clientProc.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
serverProc.on('exit', (code) => {
  if (code && code !== 0) process.exit(code);
});
clientProc.on('exit', (code) => {
  if (code && code !== 0) process.exit(code);
});
