// Writes public/yaml/<id>.yaml for every service. A registered file is never changed: its hash is on the chain.
// A rejected one is written again, because it has to be fixed and sent with updateMiner.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { dump } from 'js-yaml';
import { SITE } from '../src/kit/site.ts';
import type { Param, Service } from '../src/kit/types.ts';
import { services } from '../src/services/index.ts';
import { allReturns } from '../src/services/returns.ts';

export function yamlFor(s: Service): string {
  const list = (required: boolean) => s.params.filter((p) => p.required === required).map((p: Param) => ({ name: p.name, type: p.type, intents: ['*'], description: p.description }));
  const [required, optional] = [list(true), list(false)];
  return dump({
    version: '1', kind: 'miner', slug: `last-mile-${s.id}`, protocol: 'generic', name: s.title, description: s.description, base_url: SITE,
    auth: { type: 'none' },
    endpoints: [{
      path: `/${s.id}`, external_path: `/v1/${s.id}`, method: s.method ?? 'GET', description: s.description, intents: [s.intent],
      params: { [s.method === 'POST' ? 'body' : 'query']: { ...(required.length ? { required } : {}), ...(optional.length ? { optional } : {}) } },
    }],
    // The guide calls these two optional, but the node rejects a file without them.
    input_schema: { type: 'object', required: s.params.filter((p) => p.required).map((p) => p.name), properties: Object.fromEntries(s.params.map((p) => [p.name, { type: p.type, description: p.description }])) },
    output_schema: { type: 'object', properties: Object.fromEntries(Object.entries(allReturns(s.id)).map(([name, [type, description]]) => [name, { type, description }])) },
    ...(s.mapping ? { intent_mapping: { [s.intent]: { endpoint: `/${s.id}`, ...s.mapping } } } : {}),
    semantics: { signal_mapping: { reason_field: 'answer' }, supported_intents: [s.intent] },
  }, { lineWidth: -1, noRefs: true });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const locked = existsSync('registry.json') ? JSON.parse(readFileSync('registry.json', 'utf8')) : {};
  for (const s of services) {
    if (locked[s.id] && locked[s.id].state !== 'rejected') { console.log(`${s.id}: registered, left alone`); continue; }
    writeFileSync(`public/yaml/${s.id}.yaml`, yamlFor(s));
    console.log(`${s.id}: written`);
  }
}
