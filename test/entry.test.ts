import { test } from 'node:test';
import assert from 'node:assert/strict';
import { services } from '../src/services/index.ts';
import { inventory, pairs, servicesPage } from '../entry/inventory.ts';
import { entry, message, problems } from '../entry/entry.ts';

const contact = { contactName: 'A Person', contactEmail: 'a@example.com', discordUsername: 'aperson' };

test('every service is listed with its registration, task type, test result, sources and cost', () => {
  const rows = inventory();
  assert.deepEqual(rows.map((r) => r.id).sort(), services.map((s) => s.id).sort());
  for (const r of rows) {
    assert.match(r.registration_id, /^\d{4}$/, r.id);
    assert.ok(r.right >= 17 && r.of === 20, `${r.id} ${r.right} of ${r.of}`);
    assert.ok(r.median_ms > 0 && r.sources.length > 10, r.id);
    assert.ok(pairs().includes(`${r.slug} (${r.registration_id})`) && servicesPage().includes(r.intent), r.id);
  }
});

test('the entry keeps to the limits of the submission service', () => {
  const e = entry(contact);
  assert.deepEqual(problems(e), []);
  assert.match(problems({ ...e, howToRun: 'x'.repeat(4001) }).join(), /howToRun is 4001 characters/);
  assert.match(problems({ ...e, contactEmail: '' }).join(), /contactEmail is missing/);
  assert.match(problems({ ...e, githubUrl: 'http://example.com' }).join(), /githubUrl is not an https link/);
  assert.match(problems({ ...e, missions: ['nonsense'] }).join(), /nonsense/);
});

test('the signed message names the action, the item and the account, in the order the rules give', () => {
  assert.equal(message({ action: 'submit', item: '7444', account: '0xAb', at: new Date('2027-01-01T10:00:00Z') }), 'Telegraph Hackathon S2P2\nAction: submit\nTrack: MINER\nItem: 7444\nAccount: 0xAb\nIssued: 2027-01-01T10:00:00Z');
});

test('nothing private is in the entry text', () => {
  const { contactName, contactEmail, discordUsername, ...rest } = entry(contact);
  assert.doesNotMatch(JSON.stringify(rest), /@|\bsk-\w/);
});
