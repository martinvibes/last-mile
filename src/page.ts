import type { Service } from './kit/types.ts';
import { questions } from './front/questions.ts';
import { groups } from './front/words.ts';

export type Result = { service: string; right: number; of: number; impossible_questions_right: number; impossible_questions: number; compared_with: string; tested_at: string; file: string };
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const sum = (results: Result[], key: 'right' | 'of' | 'impossible_questions' | 'impossible_questions_right') => results.reduce((a, r) => a + r[key], 0);

export const mark = '<svg class="mark" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v19M3 8h18M6 14h12M4 8V5M8 8V5M16 8V5M20 8V5M7 14v-3M17 14v-3"/></svg>';

export const setup = 'claude mcp add telegraph -e TELEGRAPH_API_KEY=your-key -- npx -y @telegraphprotocol/telegraph-protocol-mcp@latest';

function service(s: Service, words: { name: string; question: string; example: string }, r?: Result): string {
  const example = `/v1/${s.id}?${new URLSearchParams(s.example)}`;
  return `<div class="panel" id="about-${s.id}" hidden>
<p class="question">${esc(words.question)}</p>
<p class="acts"><button type="button" class="button" data-ask="${esc(example)}">Try it with ${esc(words.example)}</button></p>
<div class="answer" aria-live="polite" hidden></div>
<p class="small">${r ? `<a href="/evidence/${encodeURIComponent(r.file)}">${r.right} of ${r.of} test answers matched</a>` : 'Not tested at this address yet'}<a href="/docs#${s.id}">Docs</a><a href="${esc(example)}">Raw answer</a><a href="/yaml/${s.id}.yaml">Telegraph setup file</a></p>
</div>`;
}

function tests(services: Service[], results: Map<string, Result>): string {
  const all = services.flatMap((s) => results.get(s.id) ?? []);
  if (!all.length) return '';
  const names = new Map(groups.flatMap((g) => g.services).map((s) => [s.id, s.name]));
  const missed = all.filter((r) => r.right < r.of);
  const ticks = all.flatMap((r) => Array.from({ length: r.of }, (_, i) => `<i class="tick${i < r.right ? '' : ' miss'}"></i>`));
  const [of, right, tricks, refused] = [sum(all, 'of'), sum(all, 'right'), sum(all, 'impossible_questions'), sum(all, 'impossible_questions_right')];
  return `<section class="tests" id="tests">
<h2>Tested in the open, misses included.</h2>
<div class="ruler" role="img" aria-label="${of} marks, one for each test question. ${of - right} are marked as missed.">${ticks.join('')}</div>
<div class="found">
<p>We asked the live services ${of} questions and checked each answer against a reference. ${right} matched.</p>
<p>We also asked ${tricks} questions that have no true answer. ${refused === tricks ? 'All' : refused} of them were refused, with no invented answer.</p>
</div>
${missed.length ? `<p class="small">Missed: ${missed.map((r) => `<a href="/evidence/${encodeURIComponent(r.file)}">${esc(names.get(r.service) ?? r.service)} ${r.of - r.right}</a>`).join('')}</p>` : ''}
</section>`;
}

/** What every page of the site starts with. */
export const head = (p: { title: string; description: string; path: string; extra: string; services: number }) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.description)}">
<meta property="og:title" content="${esc(p.title)}"><meta property="og:description" content="The last mile between a guess and a fact. ${p.services} checked-answer services for AI agents."><meta property="og:type" content="website"><meta property="og:url" content="https://last-mile-services.vercel.app${p.path}"><meta property="og:image" content="https://last-mile-services.vercel.app/card.jpg"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0c2a31">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/mona-sans.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/style.css">
${p.extra}
</head>`;

export const foot = `<footer>
<p class="brand">${mark}Last Mile</p>
<div><p class="links"><a href="/">Home</a><a href="/docs">Docs</a><a href="/openapi.json">OpenAPI</a><a href="/llms.txt">Text for agents</a><a href="https://github.com/martinvibes/last-mile">GitHub</a></p>
<p class="small">Weather: MET Norway (CC BY 4.0) and aviationweather.gov. Places: GeoNames (CC BY 4.0). Unemployment: World Bank (CC BY 4.0). Vulnerabilities: this product uses the NVD API but is not endorsed or certified by the NVD; CVE.org. Exchange rates: Kraken, Frankfurter (European Central Bank) and ExchangeRate-API. Coin prices: Kraken, Coinbase, Bitstamp, Gemini and CoinGecko.</p></div>
</footer>`;

/** The public front page: ask a live question, see what each service answers, how it tested, and how to call it. */
export function page(services: Service[], results: Map<string, Result>, film = false): string {
  const byId = new Map(services.map((s) => [s.id, s]));
  const first = questions[0];
  const field = Object.keys(first.inputs(''))[0];
  return `${head({ title: 'Last Mile: checked answers for AI agents', description: `${services.length} services that give AI agents one checked answer at a time, with its source and the time it was read.`, path: '/', extra: `<noscript><style>.panel[hidden]{display:block}[data-ask],.kinds{display:none}</style></noscript>
<script type="module" src="/app.js"></script>`, services: services.length })}
<body>
<a class="skip" href="#main">Skip to the page</a>
<header><nav aria-label="Main"><a class="brand" href="#top">${mark}Last Mile</a><a href="#services">Services</a>${results.size ? '<a href="#tests">Tests</a>' : ''}<a href="/docs">Docs</a><a class="button" href="#connect">Connect an agent</a></nav></header>
<main id="main">
<section class="hero" id="top">
<canvas id="line" aria-hidden="true"></canvas>
<div class="sky">
<h1>The last mile between a guess and a fact.</h1>
<p>${services.length} services that give AI agents one checked answer at a time, with its source and the time it was read.</p>
</div>
<div class="ground">
<form class="ask" id="ask" action="/v1/${first.service}" method="get">
<p class="sentence"><label for="subject" id="before">${esc(first.before)}</label> <input id="subject" name="${field}" value="${esc(first.value)}" autocomplete="off" autocapitalize="off" spellcheck="false" required maxlength="120"><span id="after">${esc(first.after)}</span></p>
<button class="button" type="submit">Ask</button>
</form>
<div class="kinds" role="group" aria-label="Pick a question">${questions.map((x, i) => `<button type="button" aria-pressed="${i === 0}">${esc(x.label)}</button>`).join('')}</div>
<div class="answer" id="answer" aria-live="polite"></div>
</div>
</section>
<section class="services" id="services">
<h2>${services.length} things an agent shouldn’t guess.</h2>
${groups.map((g) => `<div class="group"><h3>${esc(g.title)}</h3><div class="list"><p class="names">${g.services.map((s) => `<button type="button" aria-expanded="false" aria-controls="about-${s.id}">${esc(s.name)}</button>`).join(' ')}</p>
${g.services.map((s) => service(byId.get(s.id)!, s, results.get(s.id))).join('\n')}</div></div>`).join('\n')}
</section>
${film ? `<section class="film"><h2>Watch an agent ask before it pays.</h2><video controls preload="none" poster="/film.jpg" width="1920" height="1080">
<source src="/demo.mp4" type="video/mp4">
<track kind="captions" src="/demo.vtt" srclang="en" label="English">
</video><p class="small"><a href="/demo.vtt">Read the spoken text</a></p></section>` : ''}
${tests(services, results)}
<section class="connect" id="connect">
<h2>Give it to your agent.</h2>
<div class="ways">
<div><h3>Through Telegraph</h3><p>An open market where agents find a service and pay per answer. It runs on a test network, so the money is test money. Add its tools, then ask for last-mile-sanctions or any other.</p><pre><code>${esc(setup)}</code></pre><button type="button" class="copy">Copy</button></div>
<div><h3>Directly</h3><p>Every service is also one plain web address. No key and no charge.</p><pre><code>curl "https://last-mile-services.vercel.app/v1/sanctions?name=Garantex"</code></pre><button type="button" class="copy">Copy</button></div>
</div>
</section>
</main>
${foot}
</body></html>
`;
}
