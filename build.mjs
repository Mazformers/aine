import { readFile, writeFile, mkdir, readdir, cp } from 'node:fs/promises';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ASSET_DIRS = ['css', 'js', 'img'];

async function listPages(dir, base = dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['partials', ...ASSET_DIRS].includes(entry.name) && dir === base) continue;
      out.push(...await listPages(p, base));
    } else if (entry.name.endsWith('.html')) out.push(p);
  }
  return out;
}

export async function build({ srcDir = 'src', outDir = 'dist' } = {}) {
  const partials = {
    header: await readFile(join(srcDir, 'partials/header.html'), 'utf8'),
    footer: await readFile(join(srcDir, 'partials/footer.html'), 'utf8'),
  };
  const written = [];
  for (const page of await listPages(srcDir)) {
    const rel = relative(srcDir, page);
    const depth = rel.split(sep).length - 1;
    const root = '../'.repeat(depth);
    let html = await readFile(page, 'utf8');
    html = html.replace(/<!-- include:(header|footer) -->/g, (_, name) => partials[name]);
    html = html.replaceAll('{{root}}', root);
    const target = join(outDir, rel);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, html);
    written.push(target);
  }
  for (const d of ASSET_DIRS) {
    await cp(join(srcDir, d), join(outDir, d), { recursive: true }).catch((e) => {
      if (e.code !== 'ENOENT') throw e;
    });
  }
  return written;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = await build();
  console.log(`Built ${files.length} pages into dist/`);
}
