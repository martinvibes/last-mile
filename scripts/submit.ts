// Usage: node --env-file=.env scripts/submit.ts check             writes every text to entry/preview.md and says what is missing; sends nothing
//        node --env-file=.env scripts/submit.ts send --approved   signs with the wallet in .env and submits the services that are active on Telegraph; needs the owner's approval first
// .env holds CONTACT_NAME, CONTACT_EMAIL, DISCORD_USERNAME, ANJOMAN_ACCOUNT (the wallet the owner signs in with) and DEMO_URL. None of them belongs in the repo.
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { closed, entries, problems } from '../entry/entry.ts';
import { signer, submit } from '../entry/send.ts';

const run = promisify(execFile), [mode, approved] = process.argv.slice(2), env = (k: string) => process.env[k]?.trim() ?? '';
if (mode !== 'check' && mode !== 'send') { console.error(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(0, 2).join('\n')); process.exit(2); }
const all = entries({ contactName: env('CONTACT_NAME'), contactEmail: env('CONTACT_EMAIL'), discordUsername: env('DISCORD_USERNAME') }, env('DEMO_URL') || undefined);

writeFileSync('entry/preview.md', all.map((x) => `# ${x.entry.projectName}\n\nregistration ${x.item}, ${x.state}\n\n${Object.entries(x.entry).flatMap(([k, v]) => (k === 'details' ? Object.entries(v as Record<string, string>).map(([d, t]) => [`details.${d}`, t]) : [[k, Array.isArray(v) ? v.join(', ') : v]])).map(([k, v]) => `**${k}**\n\n${v}\n`).join('\n')}`).join('\n---\n\n'));
const wrong = [...new Set(all.flatMap((x) => problems(x.entry)))], waiting = all.filter((x) => x.state !== 'active'), ready = all.filter((x) => x.state === 'active');
console.log(`${all.length} entries written to entry/preview.md for you to read.`);
if (!env('ANJOMAN_ACCOUNT')) wrong.push('ANJOMAN_ACCOUNT is missing');
if (!env('DEMO_URL')) wrong.push('DEMO_URL is missing');
wrong.push(...await closed(ready, fetch));
if (waiting.length) console.log(`Not active on Telegraph, so left out: ${waiting.map((x) => x.id).join(', ')}`);
for (const p of wrong) console.log(`to fix: ${p}`);
if (mode === 'check') { console.log(wrong.length ? 'Not ready.' : 'Ready. Nothing was sent.'); process.exit(wrong.length ? 1 : 0); }

if (approved !== '--approved') { console.error('Refused: this signs with the wallet and sends the entries. Ask the owner, then add --approved.'); process.exit(3); }
if (wrong.length) { console.error('Refused: something is missing.'); process.exit(4); }
const file = 'entry/sent.json';
console.log((await submit(ready, { account: env('ANJOMAN_ACCOUNT'), sign: signer(env('KEY'), run), fetch, sent: existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}, save: (s) => writeFileSync(file, JSON.stringify(s, null, 1) + '\n'), wait: 2500 })).join('\n'));
