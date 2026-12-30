import { bar } from './bar.ts';
import { samples } from './samples.ts';
import { scene } from './scene.ts';
import { groups } from './words.ts';

const $ = <T extends Element>(s: string, from: ParentNode = document) => from.querySelector<T>(s)!;
const all = <T extends Element>(s: string, from: ParentNode = document) => [...from.querySelectorAll<T>(s)];
const el = (tag: string, cls: string, text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; return e; };
const still = matchMedia('(prefers-reduced-motion: reduce)');

/** The reply as it came, with the names quiet and the answer lit. */
function pretty(body: unknown): HTMLElement {
  const code = el('code', '');
  for (const line of JSON.stringify(body, null, 2).split('\n')) {
    const m = /^(\s*)("(?:[^"\\]|\\.)*")(: )(.*)$/.exec(line), row = el('span', m && m[1].length === 2 && /^"(answer|error)"$/.test(m[2]) ? 'line lit' : 'line');
    if (m) row.append(m[1], el('i', '', m[2]), m[3], m[4]); else row.append(line);
    code.append(row, '\n');
  }
  return code;
}

const wires = groups.flatMap((g) => g.services.map((s) => s.id)), top = $<HTMLElement>('#top .run'), line = scene($<HTMLCanvasElement>('#line'), $<HTMLElement>('.sky'));
const values = (box: Element) => Object.fromEntries(all<HTMLInputElement>('[name]', box).map((f) => [f.name, f.value]));

for (const box of all<HTMLElement>('.run')) {
  const { id, method } = box.dataset as { id: string; method: string }, form = $<HTMLFormElement>('form', box), reply = $<HTMLElement>('.reply', box), button = $<HTMLButtonElement>('.button', form), inputs = all<HTMLInputElement | HTMLTextAreaElement>('[name]', form);
  let turn = 0;
  const ask = async () => {
    const mine = ++turn, sent = new URLSearchParams(Object.entries(values(form)).filter(([, v]) => v.trim())), start = performance.now();
    button.disabled = true;
    if (!reply.children.length) reply.append(el('p', 'status', 'Asking the live service…'));
    reply.classList.add('waiting');
    const got = fetch(`/v1/${id}?${sent}`, { signal: AbortSignal.timeout(62_000) }).then(async (r) => ({ status: r.status, body: await r.json() as unknown, took: performance.now() - start }), () => undefined);
    if (box === top) await line.out();
    const r = await got;
    if (box === top) await line.home();
    if (mine !== turn) return;
    button.disabled = false; reply.classList.remove('waiting'); reply.replaceChildren();
    if (!r) { reply.append(el('p', 'status bad', 'The service could not be reached. Check your connection and run it again.')); return; }
    const pre = el('pre', ''); pre.tabIndex = 0; pre.append(pretty(r.body));
    reply.append(el('p', r.status === 200 ? 'status' : 'status bad', `${r.status} in ${(r.took / 1000).toFixed(1)} seconds`), pre);
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); void ask(); });

  const tabs = all<HTMLButtonElement>('.langs button', box), codes = all<HTMLElement>('.code', box);
  const write = () => { const now = samples({ id, method }, values(form)) as Record<string, string>; for (const c of codes) $('code', c).textContent = now[c.dataset.lang!]; };
  for (const f of inputs) f.addEventListener('input', write);
  tabs.forEach((t, i) => t.addEventListener('click', () => {
    tabs.forEach((x) => x.setAttribute('aria-pressed', String(x === t)));
    form.hidden = reply.hidden = i > 0; codes.forEach((c, k) => { c.hidden = k !== i - 1; });
  }));
  for (const f of inputs) if (f instanceof HTMLTextAreaElement) f.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
}
line.choose(wires.indexOf('temperature'));
$<HTMLFormElement>('form', top).requestSubmit();

for (const b of all<HTMLButtonElement>('.copy')) b.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(b.previousElementSibling!.textContent!); b.textContent = 'Copied'; } catch { b.textContent = 'Select the text to copy it'; }
  setTimeout(() => { b.textContent = 'Copy'; }, 2000);
});

// The light on the wire beside the index stays at the part being read.
const index = $<HTMLElement>('.index'), bead = $<HTMLElement>('.bead'), links = all<HTMLAnchorElement>('a', index), parts = links.map((a) => document.getElementById(a.hash.slice(1))!);
let at = -1;
function follow() {
  const mark = innerHeight * .3, end = scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
  let now = 0;
  parts.forEach((p, i) => { if (p.getBoundingClientRect().top <= mark) now = i; });
  if (end) now = parts.length - 1;
  if (now === at) return;
  at = now;
  links.forEach((a, i) => { if (i === now) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  const a = links[now], y = a.offsetTop + a.offsetHeight / 2;
  bead.style.transform = `translateY(${y}px)`;
  if (index.scrollHeight > index.clientHeight) index.scrollTo({ top: y - index.clientHeight / 2, behavior: still.matches ? 'auto' : 'smooth' });
}
let queued = false;
addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; follow(); }); } }, { passive: true });
addEventListener('resize', () => { at = -1; follow(); });
void document.fonts.ready.then(() => { at = -1; follow(); });
bar(document.querySelector('header')!);
