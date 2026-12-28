import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { load } from 'js-yaml';
import { yamlFor } from '../scripts/build-yaml.ts';
import { services } from '../src/services/index.ts';

// Telegraph rejects a whole file over one unknown key, so every level is checked.
const only = (o: object, keys: string[], where: string) => assert.deepEqual(Object.keys(o).filter((k) => !keys.includes(k)), [], where);
const locked: Record<string, { hash: string }> = existsSync('registry.json') ? JSON.parse(readFileSync('registry.json', 'utf8')) : {};

test('each task type and each name is used once', () => {
  assert.equal(new Set(services.map((s) => s.intent)).size, services.length);
  assert.equal(new Set(services.map((s) => s.id)).size, services.length);
});

for (const s of services) {
  const file = `public/yaml/${s.id}.yaml`;
  test(`${s.id}: the setup file follows Telegraph's rules`, () => {
    const y = load(readFileSync(file, 'utf8')) as any;
    only(y, ['version', 'kind', 'slug', 'protocol', 'name', 'description', 'base_url', 'auth', 'endpoints', 'intent_mapping', 'semantics'], 'top level');
    assert.equal(y.version, '1');
    assert.equal(y.kind, 'miner');
    assert.match(y.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.equal(y.slug, `last-mile-${s.id}`);
    assert.match(y.base_url, /^https:\/\/[^/]+$/);
    assert.deepEqual(y.auth, { type: 'none' });
    assert.deepEqual(y.semantics, { signal_mapping: { reason_field: 'answer' }, supported_intents: [s.intent] });
    assert.equal(y.endpoints.length, 1);
    const [e] = y.endpoints;
    only(e, ['path', 'external_path', 'method', 'description', 'intents', 'params'], 'endpoint');
    assert.deepEqual(e.intents, [s.intent]);
    assert.equal(e.external_path, `/v1/${s.id}`);
    const where = s.method === 'POST' ? 'body' : 'query';
    assert.equal(e.method, s.method ?? 'GET');
    only(e.params, [where], 'params');
    only(e.params[where], ['required', 'optional'], `params.${where}`);
    const named = [...(e.params[where].required ?? []), ...(e.params[where].optional ?? [])];
    for (const p of named) {
      only(p, ['name', 'type', 'intents', 'description'], p.name);
      assert.ok(['string', 'integer', 'number'].includes(p.type));
      assert.ok(p.description.length > 10);
    }
    assert.deepEqual(named.map((p: any) => p.name).sort(), s.params.map((p) => p.name).sort());
    if (!s.mapping) return assert.equal(y.intent_mapping, undefined);
    const m = y.intent_mapping[s.intent];
    only(y.intent_mapping, [s.intent], 'intent_mapping');
    only(m, ['endpoint', 'input', 'output'], 'mapping');
    assert.equal(m.endpoint, e.path);
    only(m.input, named.map((p: any) => p.name), 'mapped inputs');
    for (const v of Object.values(m.input) as object[]) only(v, ['from', 'how'], 'input');
    for (const v of Object.values(m.output) as object[]) only(v, ['path', 'unit'], 'output');
  });

  test(`${s.id}: the setup file is up to date, or unchanged since it was registered`, () => {
    const text = readFileSync(file, 'utf8');
    if (locked[s.id]) assert.equal(`0x${createHash('sha256').update(text).digest('hex')}`, locked[s.id].hash);
    else assert.equal(text, yamlFor(s));
  });
}
