// Copies src/ to dist/ and writes the offline shell list into dist/sw.js.
import { cp, rm, readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...await walk(p));
    else out.push(p);
  }
  return out;
}

export async function build({ srcDir = 'src', outDir = 'dist' } = {}) {
  await rm(outDir, { recursive: true, force: true });
  await cp(srcDir, outDir, { recursive: true });
  const files = (await walk(outDir)).filter((p) => relative(outDir, p) !== 'sw.js').sort();
  const hash = createHash('sha256');
  for (const f of files) hash.update(relative(outDir, f)).update(await readFile(f));
  const shell = ['./', ...files.map((f) => './' + relative(outDir, f).split('\\').join('/'))];
  const swPath = join(outDir, 'sw.js');
  const sw = (await readFile(swPath, 'utf8'))
    .replace(/const SHELL = \[[\s\S]*?\];/, `const SHELL = ${JSON.stringify(shell, null, 2)};`)
    .replace(/const VERSION = '[^']*';/, `const VERSION = '${hash.digest('hex').slice(0, 12)}';`);
  await writeFile(swPath, sw);
  return shell;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const shell = await build();
  console.log(`Built ${shell.length - 1} files into dist/`);
}
