import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const HEADER_PATH = path.resolve(__dirname, '../src/skin_assets.h');

async function main() {
  const { stdout } = await execFileAsync(
    CHROME,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--virtual-time-budget=12000',
      '--dump-dom',
      'http://127.0.0.1:8765/bake.html?t=' + Date.now(),
    ],
    { maxBuffer: 20 * 1024 * 1024 }
  );

  const match = stdout.match(/BAKE_RESULT:(\{[\s\S]*?\})</);
  if (!match) {
    throw new Error('Bake failed. Output snippet:\n' + stdout.slice(0, 1200));
  }
  const res = JSON.parse(match[1]);
  if (!res.ok) {
    throw new Error('Server rejected bake: ' + JSON.stringify(res));
  }
  const stat = await fs.stat(HEADER_PATH);
  console.log('BAKE_SUCCESS', {
    totalJpgBytes: res.totalBytes,
    headerBytes: stat.size,
    skins: res.perSkin,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
