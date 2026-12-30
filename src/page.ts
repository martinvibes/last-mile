import type { Service } from './kit/types.ts';

export type Result = { service: string; right: number; of: number; impossible_questions_right: number; impossible_questions: number; compared_with: string; tested_at: string; file: string };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** The public front page: what each service answers, a link to try it, and its latest test result. */
export function page(services: Service[], results: Map<string, Result>, film = false): string {
  const rows = services.map((s) => {
    const r = results.get(s.id);
    const example = `/v1/${s.id}?${new URLSearchParams(s.example)}`;
    return `<article>
<h2>${esc(s.title.replace(/^Last Mile /, ''))}</h2>
<p>${esc(s.description)}</p>
<p><a href="${esc(example)}"><code>${esc(decodeURIComponent(example.replace(/\+/g, ' ')))}</code></a></p>
<p class="small">${r
  ? `<a href="/evidence/${esc(r.file)}">Tested ${r.tested_at.slice(0, 10)}</a>: ${r.right} of ${r.of} answers matched ${esc(r.compared_with)}; ${r.impossible_questions_right} of ${r.impossible_questions} impossible questions handled correctly.`
  : 'Not tested at this address yet.'} <a href="/yaml/${s.id}.yaml">Telegraph setup file</a> for <code>${s.intent}</code>.</p>
</article>`;
  }).join('\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Last Mile: checked facts for AI agents</title>
<meta name="description" content="Small services that give AI agents one checked fact at a time, with its source and time.">
<style>
:root{color-scheme:light dark;--ink:#17201c;--soft:#55625b;--line:#d5ddd8;--bg:#fbfcfb;--link:#0b6b4b}
@media(prefers-color-scheme:dark){:root{--ink:#e6ece8;--soft:#9fada5;--line:#2e3833;--bg:#121714;--link:#6fd3ab}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.55 system-ui,sans-serif}
main{max-width:44rem;margin:0 auto;padding:3.5rem 1.25rem 5rem}
h1{font-size:2.4rem;line-height:1.1;margin:0 0 .75rem;letter-spacing:-.02em}
h2{font-size:1.2rem;margin:0 0 .3rem}p{margin:.4rem 0}
.lead{font-size:1.15rem;color:var(--soft);margin-bottom:2.5rem}
video{width:100%;height:auto;display:block;margin:0 0 .5rem}
article{border-top:1px solid var(--line);padding:1.4rem 0}
a{color:var(--link)}code{font:.88em ui-monospace,Menlo,monospace;overflow-wrap:anywhere}
.small{font-size:.9rem;color:var(--soft)}
</style></head><body><main>
<h1>Last Mile</h1>
<p class="lead">Services that give AI agents one checked fact at a time. Every answer names its source and the time it was read. When a fact can't be confirmed, the answer says so and gives no number.</p>
${film ? `<video controls preload="metadata" width="1920" height="1080">
<source src="/demo.mp4" type="video/mp4">
<track kind="captions" src="/demo.vtt" srclang="en" label="English" default>
</video>
<p class="small">An AI agent decides whether to release a payment, with and without these services. <a href="/demo.vtt">The spoken text</a>.</p>` : ''}
${rows}
<article><h2>Sources and licences</h2>
<p class="small">Weather: MET Norway (CC BY 4.0) and aviationweather.gov. Places: GeoNames (CC BY 4.0). Unemployment: World Bank (CC BY 4.0). Vulnerabilities: this product uses the NVD API but is not endorsed or certified by the NVD; CVE.org. Exchange rates: Kraken, Frankfurter (European Central Bank) and ExchangeRate-API. Coin prices: Kraken, Coinbase, Bitstamp, Gemini and CoinGecko.</p></article>
</main></body></html>
`;
}
