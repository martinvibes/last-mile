// Packs the services and the public files into Vercel's ready-made output format. Usage: node scripts/build-vercel.ts [folder]
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { build, type PluginBuild } from 'esbuild';
import { inventory } from '../entry/inventory.ts';
import { docs } from '../src/docs.ts';
import { llms, openapi } from '../src/machine.ts';
import { page, type Result } from '../src/page.ts';
import { services } from '../src/services/index.ts';

const out = process.argv[2] ?? '.vercel/output';
rmSync(out, { recursive: true, force: true });
const fn = join(out, 'functions/api.func');
const web = join(out, 'static');
mkdirSync(fn, { recursive: true });
mkdirSync(web, { recursive: true });

// Data files travel beside the code, so a code change does not upload them again.
const dataApart = { name: 'data-apart', setup(b: PluginBuild) { b.onResolve({ filter: /\/data\/[\w-]+\.json$/ }, (a) => ({ path: `./data/${basename(a.path)}`, external: true })); } };
cpSync('data', join(fn, 'data'), { recursive: true });
await build({ plugins: [dataApart], supported: { 'import-attributes': true }, entryPoints: ['src/vercel.ts'], outfile: join(fn, 'index.mjs'), bundle: true, platform: 'node', target: 'node22', format: 'esm', minifySyntax: true, logLevel: 'warning' });
writeFileSync(join(fn, '.vc-config.json'), JSON.stringify({ runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, maxDuration: 60 }));

cpSync('public', web, { recursive: true });
for (const css of ['style.css', 'docs.css']) cpSync(`src/front/${css}`, join(web, css));
for (const [from, to] of [['main', 'app'], ['docs', 'docs']]) await build({ entryPoints: [`src/front/${from}.ts`], outfile: join(web, `${to}.js`), bundle: true, platform: 'browser', target: 'es2022', format: 'esm', minify: true, logLevel: 'warning' });
const results = new Map<string, Result>();
if (existsSync('evidence')) {
  cpSync('evidence', join(web, 'evidence'), { recursive: true });
  for (const file of readdirSync('evidence').filter((f) => f.endsWith('.json')).sort()) { // later dates replace earlier ones
    const r = JSON.parse(readFileSync(join('evidence', file), 'utf8'));
    results.set(r.service, { ...r, file });
  }
}
const film = existsSync('demo/demo.mp4');
if (film) { cpSync('demo/demo.mp4', join(web, 'demo.mp4')); cpSync('demo/captions.vtt', join(web, 'demo.vtt')); }
writeFileSync(join(web, 'index.html'), page(services, results, film));
const rows = inventory();
mkdirSync(join(web, 'docs'));
writeFileSync(join(web, 'docs/index.html'), docs(rows));
writeFileSync(join(web, 'openapi.json'), JSON.stringify(openapi(rows), null, 1));
writeFileSync(join(web, 'llms.txt'), llms(rows));
writeFileSync(join(out, 'config.json'), JSON.stringify({
  version: 3,
  routes: [
    { src: '/yaml/.*', headers: { 'content-type': 'text/yaml; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate' }, continue: true },
    { handle: 'filesystem' },
    { src: '/.*', dest: '/api' },
  ],
}));
