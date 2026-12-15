// Gắn version cho service worker sau khi build: mỗi lần build = 1 cache name,
// nhờ vậy activate của SW mới sẽ xoá cache cũ thay vì phục vụ bundle cũ mãi.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const distDir = fileURLToPath(new URL('../dist/', import.meta.url));
const swPath = join(distDir, 'sw.js');

if (!existsSync(swPath)) {
  console.warn('[stamp-sw] dist/sw.js không tồn tại, bỏ qua');
  process.exit(0);
}

function collectFiles(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? collectFiles(full) : [full];
  });
}

const hash = createHash('sha256');
for (const file of collectFiles(distDir).sort()) {
  if (file.endsWith('sw.js')) continue;
  hash.update(file.replace(distDir, ''));
  hash.update(readFileSync(file));
}
const version = hash.digest('hex').slice(0, 12);

const source = readFileSync(swPath, 'utf8');
writeFileSync(swPath, source.replaceAll('__BUILD_VERSION__', version));
console.log(`[stamp-sw] SW version = ${version}`);
