import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cfDir = path.resolve(__dirname, '..');
const frontendDir = path.resolve(cfDir, '../frontend');
const frontendDist = path.join(frontendDir, 'dist');
const publicDir = path.join(cfDir, 'public');

if (!fs.existsSync(path.join(frontendDir, 'node_modules'))) {
  console.log('Installing frontend dependencies...');
  execSync('npm install --include=dev', { cwd: frontendDir, stdio: 'inherit' });
}

console.log('Building Laundry Loop React SPA with polling enabled...');
execSync('npm run build', {
  cwd: frontendDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    VITE_ENABLE_SOCKET: 'false'
  }
});

fs.rmSync(publicDir, { recursive: true, force: true });
fs.cpSync(frontendDist, publicDir, { recursive: true });
console.log(`Copied frontend/dist -> ${publicDir}`);
