import { bar } from './bar.ts';
import { groups } from './words.ts';
import { problem, questions, sourceLinks } from './questions.ts';
import { scene } from './scene.ts';

const $ = <T extends Element>(s: string, from: ParentNode = document) => from.querySelector<T>(s)!;
const el = (tag: string, cls: string, text: string) => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; return e; };

type Got = { status: number; body?: Record<string, any>; ms: number };
async function get(url: string): Promise<Got> {
  const start = performance.now(), ms = () => performance.now() - start;
  try { const r = await fetch(url, { signal: AbortSignal.timeout(60_000) }); return { status: r.status, body: await r.json(), ms: ms() }; }
  catch { return { status: 0, ms: ms() }; }
}

function show(box: HTMLElement, { status, body, ms }: Got, verdict?: string) {
  box.replaceChildren();
  if (status !== 200 || !body?.answer) { box.append(el('p', 'said', problem(status, body))); return; }
  const what = el('div', 'what', ''), said = el('p', 'said long', body.answer), from = el('div', 'from', ''), list = el('ul', '', '');
  if (verdict) what.append(el('p', 'verdict', verdict));
  what.append(said);
  for (const s of sourceLinks(body, new Date())) {
    const row = el('li', '', ''), name = el(s.url ? 'a' : 'span', '', s.name);
    if (s.url) { (name as HTMLAnchorElement).href = s.url; (name as HTMLAnchorElement).rel = 'noopener noreferrer'; }
    row.append(name, el('time', '', s.read)); list.append(row);
  }
  from.append(el('p', '', `Answered in ${(ms / 1000).toFixed(1)} seconds${list.children.length ? ', from' : ''}`));
  if (list.children.length) from.append(list);
  box.append(what, from);
  if (said.scrollHeight > said.clientHeight + 2) { const more = el('button', 'more', 'Show the whole answer'); more.onclick = () => { said.classList.remove('long'); more.remove(); }; said.after(more); } else said.classList.remove('long');
}

// The question at the top.
const form = $<HTMLFormElement>('#ask'), subject = $<HTMLInputElement>('#subject'), answer = $<HTMLElement>('#answer'), kinds = [...document.querySelectorAll<HTMLButtonElement>('.kinds button')];
const line = scene($<HTMLCanvasElement>('#line'), $<HTMLElement>('.sky'));
let now = 0, turn = 0;
const fit = () => { if (!CSS.supports('field-sizing', 'content')) subject.style.width = `${Math.max(3, subject.value.length + 1)}ch`; };
const wire = () => line.choose(groups.flatMap((g) => g.services).findIndex((s) => s.id === questions[now].service));
subject.addEventListener('input', fit);
let fresh = false; // the first click selects the name, so typing replaces it
subject.addEventListener('focus', () => { fresh = true; });
subject.addEventListener('click', () => { if (fresh) subject.select(); fresh = false; });

async function ask() {
  const q = questions[now], mine = ++turn, value = subject.value.trim();
  if (!value) return subject.focus();
  answer.replaceChildren(el('p', 'waiting', 'Asking the live service…'));
  const reply = get(`/v1/${q.service}?${new URLSearchParams(q.inputs(value))}`);
  await line.out();
  const got = await reply;
  if (mine !== turn) return;
  await line.home();
  if (mine === turn) show(answer, got, got.status === 200 && got.body ? q.verdict(got.body) : undefined);
}
form.addEventListener('submit', (e) => { e.preventDefault(); void ask(); });
kinds.forEach((b, i) => b.addEventListener('click', () => {
  now = i;
  kinds.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  $('#before').textContent = questions[i].before; $('#after').textContent = questions[i].after; subject.value = questions[i].value;
  fit(); wire(); void ask();
}));
fit(); wire(); void ask();

// The services: one open at a time.
const names = [...document.querySelectorAll<HTMLButtonElement>('.names button')];
for (const b of names) b.addEventListener('click', () => {
  const open = b.getAttribute('aria-expanded') !== 'true';
  for (const x of names) { const on = x === b && open; x.setAttribute('aria-expanded', String(on)); document.getElementById(x.getAttribute('aria-controls')!)!.hidden = !on; }
});
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-ask]')) b.addEventListener('click', async () => {
  const box = $<HTMLElement>('.answer', b.closest('.panel')!);
  box.hidden = false; box.replaceChildren(el('p', 'waiting', 'Asking the live service…')); b.disabled = true;
  show(box, await get(b.dataset.ask!)); b.disabled = false;
});

for (const b of document.querySelectorAll<HTMLButtonElement>('.copy')) b.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(b.previousElementSibling!.textContent!); b.textContent = 'Copied'; } catch { b.textContent = 'Select the text to copy it'; }
  setTimeout(() => { b.textContent = 'Copy'; }, 2000);
});
bar(document.querySelector('header')!);
