import { findSum } from './arithmetic.ts';
import { norm } from './text.ts';

/** One thing a task asks for that can be counted or compared, and what the result shows. */
export type Check = { requirement: string; met: boolean; seen: string };

const NUMBERS = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
const N = `\\d[\\d,]*|${NUMBERS.slice(1).join('|')}|a single|an?`;
const toNumber = (s: string) => { const w = s.toLowerCase(); return /^(?:a single|an?)$/.test(w) ? 1 : NUMBERS.includes(w) ? NUMBERS.indexOf(w) : Number(w.replace(/,/g, '')); };
const words = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
const sentences = (s: string) => s.replace(/\b(?:Dr|Mr|Mrs|Ms|Prof|St|vs|etc|No|Inc|Ltd|Jr|Sr|e\.g|i\.e|U\.S|U\.K)\./g, 'x').split(/[.!?]+(?=["”')\]]*(?:\s|$))|\n+/).filter((x) => /[\p{L}\p{N}]/u.test(x)).length;
const lines = (s: string) => s.split('\n').filter((l) => l.trim()).length;
const BULLET = /^\s*(?:[-*•–]|\(?\d{1,2}[.):]|\(?[a-z][.)])\s+/i;
/** How many things a list holds, or nothing when the text does not look like a list. */
function items(s: string): number | undefined {
  const rows = s.split('\n').filter((l) => l.trim()), bullets = rows.filter((l) => BULLET.test(l)).length;
  if (bullets) return bullets;
  const pieces = s.replace(/^[^:\n]{0,60}:/, '').split(/,\s*(?:and\s+)?|\s+and\s+|;/).filter((x) => x.trim());
  if (rows.length === 1) return pieces.length > 1 && pieces.every((p) => words(p) <= 5) ? pieces.length : undefined;
  return rows.every((r) => words(r) <= 8) ? rows.length : undefined;
}
const COUNTERS: Record<string, (s: string) => number | undefined> = { word: words, character: (s) => s.trim().length, sentence: sentences, paragraph: (s) => s.trim().split(/\n\s*\n/).length, line: lines, 'bullet point': items, bullet: items, item: items };

const LIMIT = new RegExp(`(?:\\b(exactly|precisely|at most|at least|no more than|not more than|no fewer than|no less than|fewer than|less than|under|below|over|more than|up to|within|around|about|approximately|roughly|maximum(?: of)?|max|minimum(?: of)?|min)\\s+)?\\b(${N})[\\s-]+(words?|characters?|sentences?|paragraphs?|lines?|bullet points?|bullets?|items?)\\b(?:\\s+(or fewer|or less|or more|max(?:imum)?|min(?:imum)?|at most|at least))?`, 'gi');
const WRITING = /\b(?:write|describe|give|list|name|summari[sz]e|provide|compose|draft|reply|answer|respond|explain|in|as|using|keep it to|limit(?: it)? to)\b[^.?!]{0,60}$/i;
const NOT_A_LIMIT = /\b(?:these|those|the|this|has|have|had|contains?|following|first|last|of|every|each|per)\s*$/i;

function counted(task: string, result: string): Check[] {
  const out: Check[] = [];
  for (const m of task.matchAll(LIMIT)) {
    const before = task.slice(0, m.index), rule = `${m[1] ?? ''} ${m[4] ?? ''}`.toLowerCase().trim(), n = toNumber(m[2]);
    if (!rule && (NOT_A_LIMIT.test(before) || !WRITING.test(before))) continue;
    if (/^an?$/i.test(m[2]) && !/^sentence|^paragraph/i.test(m[3])) continue;
    const unit = m[3].toLowerCase().replace(/s$/, ''), got = COUNTERS[unit](result);
    if (got === undefined) continue;
    const loose = unit === 'word' || unit === 'character';
    const met = /at least|minimum|\bmin\b|or more|no fewer|no less/.test(rule) ? got >= n
      : /at most|no more|not more|up to|within|max|or fewer|or less/.test(rule) ? got <= n
        : /fewer than|less than|under|below/.test(rule) ? got < n
          : /more than|\bover\b/.test(rule) ? got > n
            : /around|about|approx|roughly/.test(rule) ? Math.abs(got - n) <= Math.max(1, n * 0.2)
              : /exactly|precisely/.test(rule) || !loose ? got === n : Math.abs(got - n) <= n * 0.1;
    out.push({ requirement: m[0].trim(), met, seen: `${got} ${unit}${got === 1 ? '' : 's'}` });
  }
  const list = new RegExp(`\\b(?:list|name|give|provide|suggest|identify)\\s+(?:me\\s+)?(?:the\\s+)?(?:top\\s+)?(${N})\\s+(?!words?\\b|characters?\\b|sentences?\\b|paragraphs?\\b|lines?\\b|bullet|items?\\b)((?:\\p{L}+\\s+){0,2}\\p{L}+s)\\b`, 'iu').exec(task);
  if (list && !/^an?$|^a single$/i.test(list[1])) {
    const n = toNumber(list[1]), got = items(result);
    if (got !== undefined) out.push({ requirement: `${list[1]} ${list[2]}`, met: got === n, seen: `${got} listed` });
  }
  return out;
}

const unfence = (s: string) => /^\s*```\w*\n([\s\S]*?)\n?```\s*$/.exec(s)?.[1] ?? s;
function asJson(task: string, result: string): Check[] {
  if (!/\b(?:return|respond|reply|output|answer|give|provide|format|write|produce|convert)\b[^.]*\bjson\b|\b(?:as|in|valid)\s+(?:valid\s+)?json\b/i.test(task)) return [];
  let v: unknown;
  try { v = JSON.parse(unfence(result)); } catch { return [{ requirement: 'valid JSON', met: false, seen: 'text that does not parse as JSON' }]; }
  const out: Check[] = [{ requirement: 'valid JSON', met: true, seen: 'it parses' }];
  const keys = /\b(?:keys?|fields?|properties)\b\s*(?:named|called|:)?\s*([^.;\n]+)/i.exec(task)?.[1].split(/,\s*(?:and\s+)?|\s+and\s+/).map((k) => k.trim().replace(/^["'`]|["'`]$/g, ''));
  if (keys?.length && keys.every((k) => /^[\w-]+$/.test(k))) {
    const rows = Array.isArray(v) ? v : [v], absent = keys.filter((k) => !rows.length || !rows.every((r) => r !== null && typeof r === 'object' && k in r));
    out.push({ requirement: `keys ${keys.join(', ')}`, met: !absent.length, seen: absent.length ? `missing ${absent.join(', ')}` : 'all present' });
  }
  return out;
}

const QUOTED = '["“\'‘]([^"”\'’]+)["”\'’]';
function wording(task: string, result: string): Check[] {
  const out: Check[] = [], text = result.trim(), low = text.toLowerCase();
  const has = (w: string) => new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu').test(text);
  for (const m of task.matchAll(new RegExp(`\\b(?:includ(?:e|es|ing)|contain(?:s|ing)?|mention(?:s|ing)?|us(?:e|es|ing)|say(?:s|ing)?|avoid(?:s|ing)?)\\s+(?:the\\s+)?(?:exact\\s+)?(?:words?|phrases?|terms?|names?|text)?\\s*${QUOTED}`, 'gi'))) {
    const banned = /^avoid/i.test(m[0]) || /\b(?:not|don['’]?t|never|without|no|avoid)\s*$/i.test(task.slice(0, m.index));
    out.push({ requirement: `${banned ? 'does not use' : 'uses'} "${m[1]}"`, met: has(m[1]) !== banned, seen: has(m[1]) ? 'it is there' : 'it is not there' });
  }
  const start = new RegExp(`\\b(?:start|begin)(?:s|ning|ing)?\\s+with\\s+(?:the\\s+)?(?:words?|phrase|letter)?\\s*${QUOTED}`, 'i').exec(task)?.[1];
  if (start) out.push({ requirement: `starts with "${start}"`, met: low.startsWith(start.toLowerCase()), seen: `starts "${text.slice(0, 30)}"` });
  const end = new RegExp(`\\bend(?:s|ing)?\\s+with\\s+(?:the\\s+)?(?:words?|phrase|letter)?\\s*${QUOTED}`, 'i').exec(task)?.[1];
  if (end) out.push({ requirement: `ends with "${end}"`, met: low.endsWith(end.toLowerCase()) || low.replace(/[.!?]+$/, '').endsWith(end.toLowerCase()), seen: `ends "${text.slice(-30)}"` });
  if (/\b(?:answer|reply|respond|say)\b[^.?!]{0,20}\byes or no\b|\byes or no\W*$/i.test(task)) { const m = /^\W*(yes|no)\b/i.exec(text); out.push({ requirement: 'a yes or no answer', met: Boolean(m), seen: m ? `it says ${m[1].toLowerCase()}` : 'neither' }); }
  if (/\b(?:in|to|use|using)\s+(?:all\s+)?(?:caps|capitals|capital letters|upper ?case)\b/i.test(task)) {
    const all = /\p{L}/u.test(text) && text === text.toUpperCase();
    if (all || !/\p{Lu}{3}/u.test(text)) out.push({ requirement: 'capital letters', met: all, seen: all ? 'all capitals' : 'small letters used' });
  }
  return out;
}

const numbersIn = (s: string) => (s.replace(/(\d),(?=\d{3}(?!\d))/g, '$1').match(/(?<![\w.])-?\d+(?:\.\d+)?/g) ?? []);
function reworked(task: string, result: string): Check[] {
  const out: Check[] = [], sum = findSum(task);
  if (sum) {
    const said = numbersIn(result.includes('=') ? result.slice(result.lastIndexOf('=') + 1) : result.replace(sum.sum, ' '));
    const near = (t: string) => { const places = t.split('.')[1]?.length ?? 0; return Number(t) === sum.value || (places > 0 && Math.abs(Number(t) - sum.value) <= 0.5 * 10 ** -places + 1e-9); };
    out.push({ requirement: `${sum.sum} = ${sum.value}`, met: said.some(near), seen: said.length ? `the result says ${said.at(-1)}` : 'no number' });
  }
  const sort = /\b(?:sort|order|arrange|put)\b[^:]*:\s*(.+)$/is.exec(task);
  if (sort && /\b(?:sort|order|arrange)\b/i.test(task)) {
    const split = (s: string) => s.replace(/^[^:\n]*:\s*(?=\S)/, '').replace(/[[\]{}."“”]+(?=\s|$|,)|^[[{"“]+/g, '').split(/,\s*(?:and\s+)?|\n|;|\s+and\s+/).map((x) => x.replace(BULLET, '').replace(/^["“']|["”']$/g, '').trim()).filter(Boolean);
    const given = split(sort[1]), numeric = given.length > 1 && given.every((x) => /^-?\d+(?:\.\d+)?$/.test(x));
    const down = /descending|largest to smallest|highest to lowest|high to low|biggest first|reverse|z to a|z-a/i.test(task);
    if (numeric || (given.length > 1 && /alphabetic|a to z|a-z|z to a/i.test(task))) {
      const want = [...given].sort((a, b) => (numeric ? Number(a) - Number(b) : a.localeCompare(b, 'en', { sensitivity: 'base' })) * (down ? -1 : 1));
      const got = split(result).slice(-want.length), met = got.length === want.length && got.every((x, i) => (numeric ? Number(x) === Number(want[i]) : norm(x) === norm(want[i])));
      out.push({ requirement: `the order ${want.join(', ')}`, met, seen: got.join(', ').slice(0, 200) });
    }
  }
  return out;
}

const DECLINES = /^(?:(?:i['’]?m|i am|sorry|unfortunately|apologies|my apologies)\b[^.!?]{0,80}\b(?:can['’]?t|cannot|can not|unable|not able|won['’]?t|don['’]?t have access)\b|i\s+(?:can['’]?t|cannot|can not|won['’]?t|am unable|don['’]?t have access|do not have access)\b|as an ai\b)/i;
/** Counts and compares what plain code can. `spoiled` says why a result is no answer at all, and `settled` that a sum was the whole task. */
export function measure(task: string, result: string): { spoiled?: string; checks: Check[]; settled?: boolean } {
  const text = result.trim();
  const spoiled = !text || /^(?:null|undefined|n\/a)$/i.test(text) ? 'The result is empty.'
    : norm(text) === norm(task) ? 'The result only repeats the task.'
      : text.length < 400 && DECLINES.test(text) && !/apolog|declin|refus|sorry|excuse|reject/i.test(task) ? 'The result declines to do the task.'
        : text.length < 200 && /^(?:TODO|TBD|FIXME)\b|^lorem ipsum/i.test(text) && !/lorem|todo|placeholder/i.test(task) ? 'The result is a placeholder, not finished work.' : undefined;
  if (!spoiled && findSum(task)) return { checks: reworked(task, text), settled: true };
  return { ...(spoiled ? { spoiled } : {}), checks: spoiled ? [] : [...counted(task, text), ...asJson(task, text), ...wording(task, text), ...reworked(task, text)] };
}
