import { findCountry } from './countries.ts';

type Route = { id: string; inputs: Record<string, string> };
const ASK = '(?:please\\s+)?(?:(?:can|could) you\\s+)?(?:(?:what(?:[’\']s| is| was| are)|find|get|give me|tell me|look ?up|check|fetch|report|show(?: me)?|return)\\s+)?(?:the\\s+)?(?:current\\s+|latest\\s+|live\\s+)?';
const NOW = '(?:\\s+(?:right now|now|today|currently|at the moment))?';
const HOST = '(?:https?://)?((?:[a-z0-9-]+\\.)+[a-z]{2,})/?';
const COINS = 'bitcoin|btc|ethereum|ether|eth|solana|sol|usdc|usdt|tether|bnb|xrp|ripple|cardano|ada|dogecoin|doge|litecoin|ltc|polkadot|dot|chainlink|link|avalanche|avax';
const MONEY = '[a-z]{3}|(?:(?:us|u\\.s\\.|american|canadian|australian|british|nigerian|indian|japanese|swiss)\\s+)?(?:dollars?|euros?|pounds?(?: sterling)?|naira|rupees?|yen|francs?)';
const whole = (body: string) => new RegExp(`^${ASK}${body}${NOW}\\s*[?.!]*$`, 'iu');
const RULES: [RegExp, (m: RegExpExecArray) => Route | undefined][] = [
  [whole('(?:cvss\\s+)?(?:v3(?:\\.1)?\\s+)?(?:base\\s+)?(?:severity\\s+)?(?:score|severity)\\s+(?:of|for)\\s+(CVE-\\d{4}-\\d{4,})'), (m) => ({ id: 'cve', inputs: { cve_id: m[1].toUpperCase() } })],
  [whole(`(?:usd\\s+)?price\\s+(?:of|for)\\s+(?:one\\s+|1\\s+)?(${COINS})(?:\\s+in\\s+(?:usd|us dollars|dollars))?`), (m) => ({ id: 'crypto-price', inputs: { symbol: m[1] } })],
  [whole(`(${COINS})\\s+price(?:\\s+in\\s+(?:usd|us dollars|dollars))?`), (m) => ({ id: 'crypto-price', inputs: { symbol: m[1] } })],
  [new RegExp(`^(?:please\\s+)?(?:convert|exchange|how much is|what is)\\s+([\\d,.]+)\\s+(${MONEY})\\s+(?:to|in|into)\\s+(${MONEY})${NOW}\\s*[?.!]*$`, 'i'), (m) => ({ id: 'currency', inputs: { amount: m[1], from_currency: m[2], to_currency: m[3] } })],
  // One place only: "and" would make it two questions.
  [whole('(?:air\\s+)?temperature\\s+(?:is it\\s+)?(?:in|at|for)\\s+((?:(?!\\band\\b|\\bor\\b)[\\p{L}\\s,.\'-]){2,60}?)(?:\\s+in\\s+celsius)?'), (m) => ({ id: 'temperature', inputs: { location: m[1] } })],
  [whole(`(MX|AAAA|A|TXT|NS|CNAME|SOA|CAA)\\s+(?:dns\\s+)?records?\\s+(?:of|for)\\s+${HOST}`), (m) => ({ id: 'dns', inputs: { name: m[2].toLowerCase(), record_type: m[1].toUpperCase() } })],
  [new RegExp(`^(?:check (?:if|whether)|is)\\s+(?:the\\s+)?(?:ssl|tls|https)(?:\\s+certificate)?\\s+(?:of|for|on)\\s+${HOST}(?:\\s+is)?(?:\\s+still)?\\s+valid${NOW}\\s*[?.!]*$`, 'i'), (m) => ({ id: 'ssl', inputs: { host: m[1].toLowerCase() } })],
  [whole('unemployment\\s+rate\\s+(?:in|of|for)\\s+([\\p{L}\\s.\'-]{2,40}?)(?:\\s+(?:in|for)\\s+(\\d{4}))?'), (m) => (findCountry(m[1]) ? { id: 'unemployment', inputs: { country: m[1], ...(m[2] ? { year: m[2] } : {}) } } : undefined)],
];

/** The one lookup that answers a task, when a single lookup is all the task asks for. */
export function route(task: string): Route | undefined {
  for (const [re, make] of RULES) { const m = re.exec(task.trim()); if (m) return make(m); }
  return undefined;
}
