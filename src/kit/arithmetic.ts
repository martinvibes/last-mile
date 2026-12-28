/** Sums written with signs or words, turned into signs. */
const WORDS: [RegExp, string][] = [
  [/(\d),(?=\d{3}(?!\d))/g, '$1'], [/[$€£¥₦]\s*(?=[\d.])/g, ''], [/(?<=[\d)]\s*)[x×](?=\s*[\d(.-])/gi, '*'], [/÷/g, '/'], [/−/g, '-'], [/\*\*/g, '^'],
  [/\bplus\b/gi, '+'], [/\bminus\b/gi, '-'], [/\b(?:times|multiplied by)\b/gi, '*'], [/\b(?:divided by|over)\b/gi, '/'],
  [/\b(?:the )?square root of\b/gi, '√'], [/\bsquared\b/gi, '^2'], [/\bcubed\b/gi, '^3'], [/\b(?:to the power of)\b/gi, '^'], [/\bper ?cent\b/gi, '%'], [/%\s*of\b/gi, '% *'],
];

/** The value of a sum, or nothing when the text is not one. Never runs the text as code. */
export function calculate(text: string): number | undefined {
  let s = text;
  for (const [from, to] of WORDS) s = s.replace(from, to);
  const tokens = s.match(/\d+(?:\.\d+)?|\.\d+|mod\b|[-+*/^%()√]|\S/gi) ?? [];
  if (!tokens.length || tokens.some((t) => !/^(?:\d|\.\d|mod$|[-+*/^%()√]$)/i.test(t)) || tokens.length > 500) return undefined;
  let i = 0;
  const fail = (): never => { throw new Error('not a sum'); };
  const sum = (): number => { let v = product(); while (tokens[i] === '+' || tokens[i] === '-') v = tokens[i++] === '+' ? v + product() : v - product(); return v; };
  const product = (): number => {
    let v = signed();
    for (;;) {
      const t = tokens[i]?.toLowerCase();
      if (t === '*') { i++; v *= signed(); } else if (t === '/') { i++; v /= signed(); } else if (t === 'mod') { i++; v %= signed(); } else return v;
    }
  };
  const signed = (): number => (tokens[i] === '-' ? (i++, -signed()) : tokens[i] === '+' ? (i++, signed()) : power());
  const power = (): number => { const base = atom(); return tokens[i] === '^' ? (i++, base ** signed()) : base; };
  const atom = (): number => {
    const t = tokens[i++];
    let v: number;
    if (t === '(') { v = sum(); if (tokens[i++] !== ')') fail(); } else if (t === '√') v = Math.sqrt(atom()); else v = /^[\d.]/.test(t ?? '') ? Number(t) : fail();
    while (tokens[i] === '%') { i++; v /= 100; }
    return v;
  };
  try {
    const v = sum();
    if (i !== tokens.length || !Number.isFinite(v)) return undefined;
    return Number(v.toPrecision(15)) + 0; // hides the tail that binary fractions leave
  } catch { return undefined; }
}

const ASK = /^(?:please\s+)?(?:(?:what(?:['’]s| is)|how much is|calculate|compute|work out|evaluate|solve|find)\s+)?(?:the (?:value|result) of\s+)?(.+?)\s*(?:=\s*\??)?\s*[?.!]*$/i;
/** The sum, when working it out is all the task asks for. */
export function findSum(task: string): { sum: string; value: number } | undefined {
  const sum = ASK.exec(task.trim())?.[1];
  if (!sum || /^[\d.,$€£¥₦\s]+$/.test(sum) || /^\d{4}-\d{1,2}-\d{1,2}$|^\d{1,2}\/\d{1,2}\/\d{2,4}$|^24\/7$/.test(sum)) return undefined;
  const value = calculate(sum);
  return value === undefined ? undefined : { sum, value };
}
