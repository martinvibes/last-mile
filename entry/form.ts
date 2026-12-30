// Usage: node entry/form.ts    writes entry/form.html, a page with a copy button for every field of the hackathon form. It sends nothing.
import { writeFileSync } from 'node:fs';
import { esc } from '../src/page.ts';
import { entries } from './entry.ts';
import { SITE } from './inventory.ts';

const FIELDS: [string, string][] = [['projectName', 'Project name'], ['githubUrl', 'GitHub repository'], ['accessUrl', 'Working link'], ['demoUrl', 'Demo video'], ['liveUrl', 'Live app link'], ['missions', 'Missions (tick these)'], ['pairs', 'Contribution inventory'], ['mcp', 'MCP usage evidence'], ['consumption', 'Consumption claims (optional)'], ['howToRun', 'How to run it'], ['evidence', 'Reproduction and test evidence'], ['publicSummary', 'Short public summary']];
const all = entries({ contactName: '', contactEmail: '', discordUsername: '' }, 'https://youtu.be/iXBtUwaqRT0'), ready = all.filter((x) => x.state === 'active');
/** The names the form shows beside its tick boxes. */
const NAMES: Record<string, string> = { 'web3-defi': 'Web3 Native and DeFi', 'business-commerce': 'Business & Commerce', 'healthcare-life-sciences': 'Healthcare & Life Sciences', 'science-engineering': 'Science & Engineering', 'mining-and-power': 'Mining and Power', 'resources-and-agriculture': 'Resources and Agriculture' };
const named = (slug: string) => NAMES[slug] ?? slug.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
const value = (x: (typeof all)[number], k: string) => { const v = (x.entry as Record<string, unknown>)[k] ?? x.entry.details[k]; return Array.isArray(v) ? v.map(named).join(', ') : v as string | undefined; };
writeFileSync('entry/form.html', `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Last Mile: texts for the form</title>
<style>body{font:16px/1.5 system-ui;max-width:860px;margin:2rem auto;padding:0 1rem;background:#e9efec;color:#0b2429}details{background:#fff;border-radius:10px;padding:.8rem 1rem;margin:.6rem 0}summary{cursor:pointer;font-weight:600}.f{display:grid;grid-template-columns:1fr auto;gap:.3rem 1rem;border-top:1px solid #dde5e1;padding:.7rem 0}.f b{font-weight:600}pre{grid-column:1/-1;margin:0;white-space:pre-wrap;overflow-wrap:anywhere;max-height:7.5rem;overflow:auto;font:13px/1.45 ui-monospace,monospace}button{font:inherit;padding:.3rem .9rem;border:0;border-radius:6px;background:#0c2a31;color:#fff;cursor:pointer}</style>
<h1>Texts for the form</h1><p>${ready.length} services, one block for each. Open the block with the same name as the service on <a href="https://anjoman.ai/dashboard/submit">the submit page</a> and copy each field across.</p>
${ready.map((x) => `<details><summary>last-mile-${x.id}, registration ${x.item}</summary>${FIELDS.flatMap(([k, label]) => { const v = value(x, k); return v ? [`<div class="f"><b>${label}</b><button type="button">Copy</button><pre>${esc(v)}</pre></div>`] : []; }).join('')}</details>`).join('\n')}
<script>document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;await navigator.clipboard.writeText(b.nextElementSibling.textContent);b.textContent='Copied';setTimeout(()=>b.textContent='Copy',1200)})</script></html>`);
console.log(`${ready.length} services written to entry/form.html. Left out, not active yet: ${all.filter((x) => x.state !== 'active').map((x) => x.id).join(', ') || 'none'}`);
