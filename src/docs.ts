import type { Row } from '../entry/inventory.ts';
import { samples, SITE } from './front/samples.ts';
import { groups, type Words } from './front/words.ts';
import { esc, foot, head, mark, setup } from './page.ts';
import { allReturns, returns } from './services/returns.ts';

const EXPLORER = 'https://sepolia.etherscan.io', CONTRACT = '0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b';
/** Round 310 of 30 December 2026: the transaction that settled our own paid asks of that round, with everyone else's. */
const SETTLED = '0x011c31a2e433ad25b58e465e149aab23fc9a8346b6ece5e61a3c744b88d53c88';
const short = (h: string) => `${h.slice(0, 10)}…${h.slice(-6)}`;
const seconds = (ms: number) => (ms / 1000).toFixed(1);

/** The address of a service with its values open for writing. It works as a plain form where scripts are off. */
function run(r: Row, values = r.service.example, first = false): string {
  const s = r.service, code = Object.entries(samples(s, values));
  const field = (name: string, required: boolean) => {
    const v = values[name] ?? '', about = `name="${name}" aria-label="${name}"${required ? ' required' : ' placeholder="optional"'} autocomplete="off" spellcheck="false"`;
    return v.length > 46 || s.documents ? `<textarea ${about} rows="1">${esc(v)}</textarea>` : `<input ${about} value="${esc(v)}">`;
  };
  return `<div class="run" data-id="${s.id}" data-method="${s.method ?? 'GET'}">
${first ? '' : `<div class="langs" role="group" aria-label="Show as"><button type="button" aria-pressed="true">Try it</button>${code.map(([l]) => `<button type="button" aria-pressed="false">${l}</button>`).join('')}</div>`}
<form class="address" action="/v1/${s.id}" method="get">
<p class="url"><span class="base">${SITE.slice(8)}</span><span class="path">/v1/${s.id}</span>${s.params.filter((p) => !first || p.name in values).map((p, i) => `<label class="slot"><span>${i ? '&amp;' : '?'}${p.name}=</span>${field(p.name, p.required)}</label>`).join('')}</p>
<button class="button" type="submit">Run</button>
</form>
${first ? '' : code.map(([l, c]) => `<div class="code" data-lang="${l}" hidden><pre><code>${esc(c)}</code></pre><button type="button" class="copy">Copy</button></div>`).join('')}
<div class="reply" aria-live="polite"></div>
</div>`;
}

const fields = (list: [string, [string, string]][]) => list.map(([k, [type, what]]) => `<div><dt><code>${k}</code><span>${type}</span></dt><dd>${esc(what)}</dd></div>`).join('');

function one(r: Row, w: Words): string {
  const s = r.service, own = Object.entries(returns[s.id]), rest = own.slice(6), every = Object.entries(allReturns(s.id)).filter(([k]) => !(k in returns[s.id]));
  return `<section class="one" id="${s.id}" aria-labelledby="name-${s.id}">
<h3 id="name-${s.id}"><a href="#${s.id}">${esc(w.name)}</a></h3>
<p class="question">${esc(w.question)}</p>
<p class="about">${esc(s.description)}</p>
${run(r)}
<div class="two">
<div><h4>What to send</h4><dl>${s.params.map((p) => `<div><dt><code>${p.name}</code><span>${p.required ? 'needed' : 'optional'}</span></dt><dd>${esc(p.description)}</dd></div>`).join('')}</dl></div>
<div><h4>What comes back</h4><dl>${fields(own.slice(0, 6))}</dl>
<details><summary>${rest.length + every.length} more fields</summary><dl>${fields([...rest, ...every])}</dl></details></div>
</div>
<div class="not"><h4>What it can’t tell you</h4><ul>${r.limits.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>
<p class="facts"><a href="/evidence/${encodeURIComponent(r.evidence)}">${r.right} of ${r.of} test answers right</a><span>Half answered within ${seconds(r.median_ms)} s</span><a href="/yaml/${s.id}.yaml">Telegraph setup file</a></p>
${r.misses ? `<p class="facts"><span>${esc(r.misses)}</span></p>` : ''}
<p class="facts"><span>Reads from ${esc(r.sources)}.</span></p>
</section>`;
}

const anatomy: [string, string][] = [
  ['"matched": true,\n"match_score": 1,', 'The value itself, under the name Telegraph gives it. If it could not be read, the field is left out.'],
  ['"answer": "Yes, the name \\"Garantex\\" is on the\n  US (entry 36025) and EU (entry EU.12747.39)\n  sanctions lists …"', 'The same answer in words, with anything a careful reader would want to know next.'],
  ['"as_of": "2026-12-27T00:00:00Z",', 'When the facts were true. This can be earlier than now: here, the day the lists were copied.'],
  ['"sources": [{\n  "name": "UK sanctions list",\n  "url": "https://www.gov.uk/…",\n  "read_at": "2026-12-27T00:00:00Z"\n}, …]', 'Where each fact came from, with a link and the time it was read. For a blockchain, the block too.'],
  ['"checks": { "names_checked": 92841, … }', 'What we compared it with, such as a second source.'],
  ['"limits": ["Matching is by name only. …", …]', 'What this answer does not cover, so your agent does not lean on it too far.'],
];

/** The docs: how to ask, what an answer holds, what a refusal means, then every service with a form that runs it. */
export function docs(rows: Row[]): string {
  const byId = new Map(rows.map((r) => [r.id, r])), temperature = byId.get('temperature')!;
  const parts = [['start', 'Start'], ['answers', 'Reading an answer'], ['refusals', 'When there is no answer'], ['chain', 'Paying and proof'], ['files', 'For programs']];
  return `${head({ title: 'Last Mile docs', description: `How to ask each of the ${rows.length} Last Mile services, what comes back and what it cannot tell you.`, path: '/docs', extra: '<link rel="stylesheet" href="/docs.css">\n<script type="module" src="/docs.js"></script>', services: rows.length })}
<body class="docs">
<a class="skip" href="#main">Skip to the page</a>
<header><nav aria-label="Main"><a class="brand" href="/">${mark}Last Mile</a><a href="/#services">Services</a><a href="/#tests">Tests</a><a href="/docs" aria-current="page">Docs</a><a class="button" href="/#connect">Connect an agent</a></nav></header>
<main id="main">
<section class="hero" id="top">
<canvas id="line" aria-hidden="true"></canvas>
<div class="sky"><h1>Every service is one web address.</h1><p>Put your question in it and read the answer. No key, no sign-up.</p></div>
<div class="ground">${run(temperature, { location: 'Lagos' }, true)}</div>
</section>
<div class="book">
<nav class="index" aria-label="Docs"><i class="bead" aria-hidden="true"></i>
<ul>${parts.slice(0, 3).map(([id, t]) => `<li><a href="#${id}">${t}</a></li>`).join('')}</ul>
${groups.map((g) => `<p>${esc(g.title)}</p><ul>${g.services.map((s) => `<li><a href="#${s.id}">${esc(s.name)}</a></li>`).join('')}</ul>`).join('\n')}
<p>Under the hood</p><ul>${parts.slice(3).map(([id, t]) => `<li><a href="#${id}">${t}</a></li>`).join('')}</ul>
</nav>
<div class="pages">
<section class="part" id="start"><h2>Start</h2>
<div class="two">
<div><h4>Directly</h4><p>Ask from anything that can open a web address. It is free and needs no key.</p><pre><code>${esc(samples({ id: 'sanctions' }, { name: 'Garantex' }).curl)}</code></pre><button type="button" class="copy">Copy</button></div>
<div><h4>Through Telegraph</h4><p>Telegraph is an open market where agents pay for each answer. It runs on a test network, so the money is test money. Get a key at <a href="https://anjoman.ai">anjoman.ai</a>, then add its tools to your agent.</p><pre><code>${esc(setup)}</code></pre><button type="button" class="copy">Copy</button></div>
</div>
<p class="after">Then ask your agent in plain words, for example: “Ask last-mile-sanctions whether Garantex is under sanctions.” Each answer costs one cent in test USDC and comes with a receipt.</p>
</section>
<section class="part" id="answers"><h2>Reading an answer</h2>
<p class="lead">Every reply is JSON with the same parts. This one was asked on 30 December 2026 and is shortened here.</p>
<div class="anatomy">${anatomy.map(([c, t]) => `<div><pre><code>${esc(c)}</code></pre><p>${esc(t)}</p></div>`).join('')}</div>
</section>
<section class="part" id="refusals"><h2>When there is no answer</h2>
<p class="lead">You are told so. No service fills a gap with a guess.</p>
<dl class="codes">
<div><dt>200</dt><dd><b>Nothing found.</b> The question was clear, but there is no such place, record or company. The answer says so and the value is left out. <span>No place called "Narnia" was found, so no temperature is given.</span></dd></div>
<div><dt>400</dt><dd><b>The question can’t be read.</b> An input is missing or makes no sense. The reply says what to send, with an example. <span>Missing 'record_type': A, AAAA, CNAME, MX, NS, TXT, SOA, CAA, SRV or PTR.</span></dd></div>
<div><dt>404</dt><dd><b>The address has no service.</b> <a href="/health">/health</a> lists them all. <span>No such service.</span></dd></div>
<div><dt>429</dt><dd><b>Too fast.</b> You can send 600 requests a minute, or ${[...rows].filter((r) => r.service.perMinute).sort((a, b) => b.service.perMinute! - a.service.perMinute!).map((r) => `${r.service.perMinute} for ${names.get(r.id)}`).join(', ')}. <span>Too many requests. Wait a minute and try again.</span></dd></div>
<div><dt>503</dt><dd><b>The sources are down or slow.</b> Try again shortly. Most services stop waiting after 20 seconds, and the longest tasks after 58. <span>The sources took too long to answer. Try again shortly.</span></dd></div>
</dl>
</section>
${groups.map((g) => `<div class="kind"><h2>${esc(g.title)}</h2>
${g.services.map((w) => one(byId.get(w.id)!, w)).join('\n')}</div>`).join('\n')}
<section class="part" id="chain"><h2>Paying and proof</h2>
<p class="lead">All ${rows.length} services are registered in <a href="${EXPLORER}/address/${CONTRACT}">Telegraph’s contract</a> on Ethereum Sepolia, a test network.</p>
<ol class="steps">
<li><b>You ask.</b> One cent in test USDC is set aside from your balance.</li>
<li><b>You get the answer and a receipt.</b> The receipt names the service, the round and a hash.</li>
<li><b>The round closes.</b> Every receipt of a three-hour round is settled in one transaction. <a href="${EXPLORER}/tx/${SETTLED}">See one from 30 December</a>.</li>
</ol>
<table><caption>Each registration, on the public record</caption><thead><tr><th scope="col">Service</th><th scope="col">Number</th><th scope="col">Transaction</th></tr></thead><tbody>
${groups.flatMap((g) => g.services).map((w) => { const r = byId.get(w.id)!; return `<tr><td><a href="#${w.id}">${esc(w.name)}</a>${r.state === 'active' ? '' : ' <span>waiting for Telegraph’s check</span>'}</td><td>${esc(r.registration_id)}</td><td><a href="${EXPLORER}/tx/${esc(r.tx)}"><code>${esc(short(r.tx))}</code></a></td></tr>`; }).join('\n')}
</tbody></table>
</section>
<section class="part" id="files"><h2>For programs</h2>
<dl class="codes">
<div><dt><a href="/openapi.json">openapi.json</a></dt><dd>Every address, input and reply field, for tools that write clients.</dd></div>
<div><dt><a href="/llms.txt">llms.txt</a></dt><dd>These docs as plain text, for an agent to read before it asks.</dd></div>
<div><dt><a href="/health">health</a></dt><dd>The services running now, each with an example.</dd></div>
</dl>
</section>
</div>
</div>
</main>
${foot}
</body></html>
`;
}
const names = new Map(groups.flatMap((g) => g.services).map((s) => [s.id, s.name.toLowerCase()]));
