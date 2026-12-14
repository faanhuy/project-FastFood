import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const localesDir = fileURLToPath(new URL('../public/locales', import.meta.url));

function listJson(dir, base = dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) listJson(full, base, out);
    else if (entry.endsWith('.json')) out.push(relative(base, full).replaceAll('\\', '/'));
  }
  return out;
}

function keyPaths(value, prefix = '') {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return Object.entries(value).flatMap(([key, child]) =>
      keyPaths(child, prefix ? `${prefix}.${key}` : key)
    );
  }
  return [prefix];
}

function read(lang, file) {
  return JSON.parse(readFileSync(join(localesDir, lang, file), 'utf8'));
}

const viFiles = listJson(join(localesDir, 'vi'));
const enFiles = listJson(join(localesDir, 'en'));
let failed = false;

for (const file of new Set([...viFiles, ...enFiles])) {
  if (!viFiles.includes(file) || !enFiles.includes(file)) {
    console.error(`[i18n] ${file}: thiếu file ở một ngôn ngữ`);
    failed = true;
    continue;
  }

  const viKeys = new Set(keyPaths(read('vi', file)));
  const enKeys = new Set(keyPaths(read('en', file)));

  for (const key of viKeys) {
    if (!enKeys.has(key)) {
      console.error(`[i18n] ${file}: thiếu "${key}" ở en`);
      failed = true;
    }
  }
  for (const key of enKeys) {
    if (!viKeys.has(key)) {
      console.error(`[i18n] ${file}: thiếu "${key}" ở vi`);
      failed = true;
    }
  }
}

if (failed) process.exit(1);
console.log('[i18n] OK: vi/en khớp key');
