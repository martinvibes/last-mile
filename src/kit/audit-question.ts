import { chains, findChain, type Chain } from './evm.ts';

/** Finds what a plain question asks the contract check to look at: code, a chain, a well-known contract, or a described fault. */

const OPENING = /\/\/\s*SPDX-|\bpragma\s+solidity\s+[^;]{1,60};|\b(?:abstract\s+contract|contract|library|interface)\s+\w+\s*(?:is\s+[^{;]+)?\{|\bfunction\s*\w*\s*\([^)]*\)[\w\s(),.[\]]*\{|\bconstructor\s*\([^)]*\)[\w\s(),.[\]]*\{|\bmodifier\s+\w+[\w\s(),.[\]]*\{|\bmapping\s*\([^;]*;|\busing\s+\w+\s+for\b|\bstruct\s+\w+\s*\{|^[ \t]*(?:address|uint\d*|bool|bytes\d*)\s[^;(){}]*;/m;
const STATEMENT = /\([^()]*,[^()]*\)\s*=\s*[\w.()[\]]+\([^;]*\)\s*;|(?:\(\s*bool\s+\w+[^)]*\)\s*=\s*)?[\w.()[\]]+\.(?:call|send|transfer|delegatecall)\s*[({.]|\brequire\s*\([^;]*\)\s*;|\bselfdestruct\s*\([^;]*\)\s*;|\b\w+\s*\[[^\]]+\]\s*[-+]?=(?!=)[^;]*;/;
/** Code between single backticks: a statement, or an expression that works with one. */
const TICKED = /`([^`\n]+)`/g, STATED = /[\w)\]]\s*[-+*]?=(?![=>])\s*[^=;]+\(|;\s*$/, WORKS = /;|[-+*/]=?\s*\w|=(?!=)/;
/** The compiler version the words around the code name. */
export function versionIn(prose: string): string | undefined {
  const older = /(?:before|pre-?|older than|below|prior to|<)\s*(?:solidity|solc|version|v)?\s*0\.(\d{1,2})\b(?!\.\d)/i.exec(prose);
  if (older) return `0.${Number(older[1]) - 1}`;
  return /(?:solidity|solc|pragma|compiler|compiled\s+(?:with|for|using))\s*(?:solidity|solc|version)?\s*(?:v|\^|>=?|=|~)*\s*(0\.\d{1,2}(?:\.\d{1,2})?)/i.exec(prose)?.[1];
}
export const SOLIDITY = /\b(?:contract|library|interface)\s+\w+[^;{]*\{|\bfunction\b[^;{]*\([^)]*\)[^;{]*\{|\bconstructor\s*\([^)]*\)[^;{]*\{|\bpragma\s+solidity\b/;
export const OTHER = /\buse\s+(?:anchor_lang|solana_program|ink|cosmwasm_std)\b|#\[(?:program|ink|entry_point)|\bpub\s+(?:fn|mod)\b/;
export const VYPER = /^\s*@(?:external|internal|view|payable|deploy)\b|^\s*#\s*@version|^\s*def\s+\w+\(/m;
/** The name given to statements that came without a function. */
export const LOOSE = '_';
const blank = (s: string) => s.replace(/[^\n]/g, ' ');

/** The code in a question, on the lines where it was sent, and the words around it. */
export function split(text: string): { code: string | null; prose: string } {
  let t = text;
  if (/%20/.test(t) && /%7B/i.test(t)) try { t = decodeURIComponent(t); } catch { /* a percent sign that is part of the code */ }
  if (!t.includes('\n') && (t.match(/\\n/g)?.length ?? 0) > 1) t = t.replace(/\\n/g, '\n').replace(/\\"/g, '"');
  const fenced = [...t.matchAll(/```[ \t]*(?:solidity|sol|vyper|rust|js|javascript|text)?\s([\s\S]*?)(?:```|$)/gi)];
  if (fenced.some((m) => split(m[1]).code)) {
    let code = '', prose = '', last = 0;
    for (const m of fenced) { const from = m.index + m[0].indexOf(m[1]); code += blank(t.slice(last, from)) + m[1]; prose += `${t.slice(last, m.index)} `; last = m.index + m[0].length; }
    const inside = split(code);
    return { code: inside.code, prose: prose + t.slice(last) };
  }
  const at = OPENING.exec(t)?.index;
  if (at !== undefined && SOLIDITY.test(t)) return { code: blank(t.slice(0, at)) + t.slice(at), prose: `${t.slice(0, at)} ${t.slice(t.lastIndexOf('}') + 1)}` };
  if (SOLIDITY.test(t) && /[;}]/.test(t)) return { code: t, prose: '' };
  if (OTHER.test(t) || VYPER.test(t)) return { code: t, prose: '' };
  if (t.length < 20_000) {
    const ticked = [...t.matchAll(TICKED)].filter((m) => WORKS.test(m[1]) && /[([]/.test(m[1]));
    if (ticked.some((m) => STATED.test(m[1]) || STATEMENT.test(m[1]))) {
      const lines = '\n'.repeat(t.slice(0, ticked[0].index).split('\n').length - 1);
      return { code: `${lines}function ${LOOSE}() public { ${ticked.map((m) => m[1].replace(/;?\s*$/, ';')).join(' ')} }`, prose: t.replace(TICKED, (m, c: string) => (ticked.some((x) => x[1] === c) ? ' ' : m)) };
    }
    const s = STATEMENT.exec(t)?.index, end = Math.max(t.lastIndexOf(';'), t.lastIndexOf('}'));
    if (s !== undefined && end > s) return { code: `${blank(t.slice(0, s))}function ${LOOSE}() public { ${t.slice(s, end + 1)} }`, prose: `${t.slice(0, s)} ${t.slice(end + 1)}` };
  }
  return { code: null, prose: t };
}

const TICKER = /^(?:eth|matic|pol|bnb|avax|arb|op|sol|\d+)$/i;
/** The chain a sentence names. "The base contract" and "sends ETH" name none. */
export function chainIn(text: string): Chain | null {
  const hosts = chains.map((c) => ({ c, host: new URL(c.explorer).hostname })).sort((a, b) => b.host.length - a.host.length);
  const link = hosts.find(({ host }) => text.toLowerCase().includes(`//${host}`));
  if (link) return link.c;
  const words = text.replace(/0x[0-9a-f]+/gi, ' ').split(/[^\w.-]+/).map((w) => w.replace(/^[.-]+|[.-]+$/g, '')).filter(Boolean);
  const find = (strict: boolean): Chain | null => {
    for (let i = 0; i < words.length; i++) {
      const before = words[i - 1]?.toLowerCase() === 'the' ? words[i - 2] : words[i - 1];
      for (const n of [3, 2, 1]) {
        const w = words.slice(i, i + n);
        if (w.length < n || /^the$/i.test(w[0])) continue;
        const near = /^on$/i.test(before ?? '') || (/^(?:in|at|from)$/i.test(before ?? '') && !TICKER.test(w[0]));
        if (strict !== near || (n === 1 && (TICKER.test(w[0]) ? !near || /^\d+$/.test(w[0]) : /^(?:mainnet|erc20|bep20|spl|binance)$/i.test(w[0]) && !near))) continue;
        if (/^base$/i.test(w[0]) && !(near && (w[0] === 'Base' || i + 1 === words.length)) && !/^(?:mainnet|chain|network|l2)$/i.test(w[1] ?? '')) continue;
        const c = findChain(w.join(' '));
        if (c) return c;
      }
    }
    return null;
  };
  return find(true) ?? find(false);
}

/** Contracts people name without an address. All on Ethereum; each address was checked against its published source. */
export const KNOWN_CONTRACTS: { name: string; address: string; words: RegExp }[] = ([
  ['Uniswap V3 SwapRouter02', '0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45', /swap ?router ?02/],
  ['Uniswap V3 SwapRouter', '0xE592427A0AEce92De3Edee1F18E0157C05861564', /uniswap ?v?3 (?:swap ?)?router/],
  ['Uniswap V2 Router 02', '0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D', /uniswap ?v?2 ?(?:swap ?)?router/],
  ['Uniswap V3 Factory', '0x1F98431c8aD98523631AE4a59f267346ea31F984', /uniswap ?v?3 ?factory/],
  ['Uniswap V2 Factory', '0x5C69bEe701ef814a2B6a3EDD4B1652CB9cc5aA6f', /uniswap ?v?2 ?factory/],
  ['Uniswap V4 PoolManager', '0x000000000004444c5dc75cB358380D2e3dE08A90', /uniswap ?v?4\b/],
  ['Uniswap Universal Router', '0x66a9893cC07D91D95644AEDD05D03f95e1dBA8Af', /universal ?router/],
  ['Permit2', '0x000000000022D473030F116dDEE9F6B43aC78BA3', /permit ?2\b/],
  ['SushiSwap Router', '0xd9e1cE17f2641f24aE83637ab66a2cca9C378B9F', /sushi ?swap (?:v2 )?router/],
  ['Aave V3 Pool', '0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2', /aave ?v?3\b/],
  ['Aave V2 LendingPool', '0x7d2768dE32b0b80b7a3454c06BdAc94A69DDc7A9', /aave ?v?2\b/],
  ['Compound V3 USDC market', '0xc3d688B66703497DAA19211EEdff47f25384cdc3', /compound ?(?:v3|iii)\b|cusdcv3/],
  ['Compound Comptroller', '0x3d9819210A31b4961b30EF54bE2aeD79B9c9Cd3B', /compound (?:v2 )?comptroller|unitroller/],
  ['Curve 3pool', '0xbEbc44782C7dB0a1A60Cb6fe97d0b483032FF1C7', /\b3 ?pool\b/],
  ['Lido wstETH', '0x7f39C581F595B53c5cb19bD0b3f8dA6c935E2Ca0', /\bwsteth\b/],
  ['Lido stETH', '0xae7ab96520DE3A18E5e111B5EaAb095312D7fE84', /\bsteth\b|\blido (?:staking )?contract/],
  ['WETH9', '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', /\bweth9?\b|wrapped ether\b/],
  ['Maker Vat', '0x35D1b3F3D7966A1DFe207aa4514C12a259A0492B', /maker ?(?:dao)? vat\b/],
  ['1inch Aggregation Router V5', '0x1111111254EEB25477B68fb85Ed929f73A960582', /1inch (?:\w+ ){0,3}v5|aggregationrouterv5/],
  ['1inch Aggregation Router V6', '0x111111125421cA6dc452d289314280a0f8842A65', /1inch (?:\w+ ){0,2}(?:v6|router)|aggregationrouterv6/],
  ['Balancer V2 Vault', '0xBA12222222228d8Ba445958a75a0704d566BF2C8', /balancer (?:v2 )?vault/],
  ['Bored Ape Yacht Club', '0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D', /bored ?ape|\bbayc\b/],
  ['CryptoPunks', '0xb47e3cd837dDF8e4c57F05d70Ab865de6e193BBB', /crypto ?punks?\b/],
  ['OpenSea Seaport 1.6', '0x0000000000000068F116a894984e2DB1123eB395', /\bseaport\b/],
  ['ENS Registry', '0x00000000000C2E074eC69A0dFb2997BA6C7d2e1e', /\bens registry/],
  ['EigenLayer StrategyManager', '0x858646372CC42E1A627fcE94aa7A7033e7CF075A', /strategy ?manager/],
  ['Ethereum staking deposit contract', '0x00000000219ab540356cBB839Cbe05303d7705Fa', /(?:beacon(?: chain)?|eth ?2|staking|ethereum) deposit contract/],
  ['Safe 1.4.1', '0x41675C099F32341bf84BFc5382aF534df5C7461a', /\bsafe (?:v?1 4 1|singleton)/],
  ['Gnosis Safe 1.3.0', '0xd9Db270c1B5E3Bd161E8c8503c55cEABeE709552', /gnosis ?safe/],
  ['Multicall3', '0xcA11bde05977b3631167028862bE2a173976CA11', /multicall ?3/],
] as [string, string, RegExp][]).map(([name, address, words]) => ({ name, address, words }));
const plainWords = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
export const knownContract = (text: string): { name: string; address: string; words: RegExp } | null => KNOWN_CONTRACTS.find((c) => c.words.test(plainWords(text))) ?? null;

const OWN = /\b(?:our|my) (?:\w+ ){0,4}?(?:contracts?|protocol|vault|tokens?|pool|bridge|app|dapp|code|project|router|strategy|system|platform|market|fund|marketplace|game|dao)\b|\b(?:i|we)(?: m| re| am| are| want to| plan to| will| would like to)? (?:\w+ )?(?:writing|write|building|build|integrat\w+|develop\w*|creat\w+|mak(?:e|ing)|cod\w+|design\w*|deploy\w*|fork\w*|launch\w*|implement\w*)\b/;
/** Whether a contract is only mentioned in a question about something else, such as the asker's own contract that uses it. */
export function onlyMentioned(text: string, words: RegExp): boolean {
  const t = plainWords(text);
  return OWN.test(t) && !new RegExp(`\\b(?:audit|check|review|analy[sz]e|assess|inspect|examine|is|are|does|can|has|who \\w+)(?: (?!(?:my|our)\\b)\\w+){0,3} (?:${words.source})`).test(t);
}

/** Faults people ask about by name, with the rules that look for each. */
export type Fault = { rules: string[]; one: string; title: string; swc?: string; severity: 'high' | 'medium' | 'low'; why: string; fix: string; words: RegExp };
const FAULTS: Fault[] = [
  { rules: ['reentrancy'], one: 'reentrancy', title: 'Reentrancy', swc: 'SWC-107', severity: 'high', words: /re-?entran|\b(?:sen[dt]|transfer|call|pay|withdraw)\w*\b[^.?!]{0,80}\bbefore\s+(?:\w+\s+){0,6}?(?:updat|reduc|zero|set|chang|decreas|deduct|subtract)\w*|\b(?:updat|reduc|chang|decreas|deduct|zero)\w*\s+(?:\w+\s+){0,6}?after\s+(?:\w+\s+){0,4}?(?:send|call|transfer|pay)/i, why: 'the contract sends money or calls another address before it updates its own records, so the receiver can call back in and take the money again.', fix: 'update the records before the external call, and add a nonReentrant guard.' },
  { rules: ['tx-origin'], one: 'a tx.origin check', title: 'tx.origin used to check who is calling', swc: 'SWC-115', severity: 'high', words: /tx\.?\s?origin/i, why: 'if the owner is tricked into using a hostile contract, that contract passes the check too, because tx.origin is still the owner.', fix: 'check msg.sender instead.' },
  { rules: ['weak-random'], one: 'a predictable random number', title: 'Predictable random number', swc: 'SWC-120', severity: 'high', words: /random|\blottery\b|blockhash|prevrandao/i, why: 'block values such as the timestamp, number or hash are known to block producers, and to any contract in the same block, so the result can be predicted or steered.', fix: 'use a verifiable random source such as Chainlink VRF, or a commit and reveal scheme.' },
  { rules: ['time'], one: 'a decision that depends on the block time', title: 'Decision depends on the block time', swc: 'SWC-116', severity: 'low', words: /block\.timestamp|timestamp\s+(?:depend|manipul)|block time/i, why: 'block producers can shift the time by several seconds.', fix: 'do not let a few seconds change who gets paid.' },
  { rules: ['open-selfdestruct'], one: 'an unprotected selfdestruct', title: 'Unprotected selfdestruct', swc: 'SWC-106', severity: 'high', words: /self-?destruct|\bsuicide\b/i, why: 'without a check on the caller, anyone can trigger it. It sends away all the Ether the contract holds, and on chains or versions before the Cancun upgrade it also deletes the code.', fix: 'restrict it to the owner, or remove it.' },
  { rules: ['overflow'], one: 'an unchecked overflow', title: 'Integer overflow or underflow', swc: 'SWC-101', severity: 'high', words: /over-?flow|under-?flow/i, why: 'before Solidity 0.8, and inside unchecked blocks since, numbers wrap around without an error, so a balance can jump to a wrong value.', fix: 'use Solidity 0.8 or later, or SafeMath on older versions.' },
  { rules: ['open-delegatecall'], one: 'an open delegatecall', title: 'Delegatecall to untrusted code', swc: 'SWC-112', severity: 'high', words: /delegate-?\s?call/i, why: 'code run through delegatecall can change every record of the calling contract and take its money.', fix: 'only delegate to a fixed, trusted address, and never to one the caller picks.' },
  { rules: ['unchecked-call', 'unchecked-token'], one: 'an ignored call result', title: 'Result of a low-level call is ignored', swc: 'SWC-104', severity: 'medium', words: /unchecked\s+(?:\w+\s+){0,2}(?:call|return|send)|(?:return|returned)\s+value|ignor\w*\s+(?:the\s+)?(?:return|result)/i, why: 'call and send return false instead of failing, so the function carries on as if the payment had worked.', fix: 'check the returned value and revert when it is false.' },
  { rules: ['loop-payment', 'loop-growth'], one: 'a loop that can block the contract', title: 'Loop that can run out of gas', swc: 'SWC-128', severity: 'medium', words: /unbounded|denial.of.service|\bdos\b|(?:block )?gas limit|out of gas/i, why: 'a list that keeps growing, or one receiver that refuses payment, can make the function fail for everyone.', fix: 'limit the number of rounds, and let each person withdraw their own share.' },
  { rules: ['approve-race'], one: 'an allowance that can be spent twice', title: 'Allowance race in approve', swc: 'SWC-114', severity: 'medium', words: /approv\w*\s+(?:\w+\s+){0,2}(?:race|front|double)|allowance\s+(?:race|double)|(?:race|double.spend)[^.?!]{0,40}\b(?:approve|allowance)|approv[^.?!]*\bold\b[^.?!]*\bnew\b[^.?!]*(?:allowance|amount|value)/i, why: 'when a holder changes an allowance from one amount to another, the spender can use the old amount first and the new one after.', fix: 'set the allowance to zero first, or use increaseAllowance and decreaseAllowance.' },
  { rules: ['front-running'], one: 'a step that can be front-run', title: 'Transaction order can be exploited', swc: 'SWC-114', severity: 'medium', words: /front-?\s?run|sandwich|\bmev\b/i, why: 'a waiting transaction is public, so someone can copy it or place their own before it.', fix: 'use commit and reveal, or limits on price and time that the user sets.' },
  { rules: ['replay'], one: 'a signature that can be replayed', title: 'Signature can be used again', swc: 'SWC-121', severity: 'high', words: /replay|signature\s+(?:re-?use|can be (?:re)?used)|(?:ecrecover|signature)[^.?!]*\b(?:without|no|missing)\b[^.?!]*\bnonce/i, why: 'if nothing records that a signature was used, the same one can be sent again.', fix: 'sign a nonce and the chain id, and store used nonces.' },
  { rules: ['spot-price'], one: 'a price read from a pool at that moment', title: 'Price can be manipulated', severity: 'high', words: /oracle|flash.?\s?loan|\bspot (?:price|reserve|balance|rate)|price manipulat|getReserves|\bslot0\b/i, why: 'a flash loan can move a pool\'s price inside one transaction, and a contract that reads it then acts on a false price.', fix: 'use a time-weighted price or an independent price feed.' },
  { rules: ['open-owner', 'open-withdraw', 'open-mint', 'open-selfdestruct'], one: 'an owner-only action open to anyone', title: 'Missing access control', swc: 'SWC-105', severity: 'high', words: /access.control|only\s?owner|unprotected (?!self)|\b(?:anyone|anybody)\s+(?:can|could)|missing\s+(?:\w+\s+)?(?:modifier|authori[sz]ation)/i, why: 'a function that moves money, creates tokens or changes the owner must check who is calling. Without that check, anyone can use it.', fix: 'restrict it with onlyOwner or a role check.' },
  { rules: ['storage-pointer'], one: 'an uninitialised storage pointer', title: 'Uninitialised storage pointer', swc: 'SWC-109', severity: 'high', words: /uninitiali[sz]ed storage/i, why: 'the variable points at the first storage slots, so writing to it overwrites other variables.', fix: 'mark it memory, or point it at a real record. Solidity 0.5 and later refuse to compile it.' },
  { rules: ['no-visibility'], one: 'a function with no visibility stated', title: 'No visibility stated', swc: 'SWC-100', severity: 'medium', words: /(?:default|no|missing|without)\s+(?:\w+\s+)?visibility/i, why: 'before Solidity 0.5 a function without a stated visibility is public, so anyone can call it.', fix: 'state public, external, internal or private on every function.' },
  { rules: ['exact-balance'], one: 'an exact balance comparison', title: 'Exact balance comparison', swc: 'SWC-132', severity: 'medium', words: /forc\w+\s+(?:ether|eth)\b|exact balance|strict (?:balance )?equality/i, why: 'anyone can force Ether into a contract, which breaks an exact comparison.', fix: 'use >= or track deposits in a variable.' },
];
/** A price feed with its own time is neither a pool price nor a choice made by the block time. */
const FEED = /chainlink|latestRoundData|updatedAt|\bprice feeds?\b/i, POOL = /\bpools?\b|\bspot\b|flash.?\s?loan|\breserves?\b|\bpairs?\b/i;
export const faultsIn = (text: string): Fault[] => FAULTS.filter((f) => f.words.test(text) && !(FEED.test(text) && !POOL.test(text) && /^(?:time|spot-price)$/.test(f.rules[0]))).slice(0, 4);
export const faultByNumber = (swc: string): Fault | undefined => FAULTS.find((f) => f.swc === swc);
/** What to look for first, for a question about contract security in general. A request for an audit is not one. */
const FIRST = ['Reentrancy', 'Missing access control', 'Integer overflow or underflow', 'Result of a low-level call is ignored', 'Price can be manipulated'];
const FIRST_TOKENS: (string | Fault)[] = ['Missing access control', 'Integer overflow or underflow', 'Allowance race in approve',
  { rules: [], one: 'strong owner powers', title: 'Owner powers over holders', severity: 'medium', words: /(?!)/, why: 'an owner who can mint without a limit, pause transfers, block accounts or raise fees can take the value away from holders.', fix: 'cap or remove these powers, or put them behind a multisig and a timelock.' },
  { rules: [], one: 'a missing return value', title: 'Transfer that returns nothing or fails silently', swc: 'SWC-104', severity: 'medium', words: /(?!)/, why: 'some tokens return no value or false instead of failing, so other contracts can record a payment that never came.', fix: 'return true or revert, and use SafeERC20 when calling other tokens.' }, 'Reentrancy'];
export const generalFaults = (text: string): Fault[] => (/\b(?:what|which|how|common|typical|list)\b/i.test(text) && /vulnerab|securit|risk|attack|exploit|\bbugs?\b|best practice/i.test(text) && /contract|solidity|token|defi|erc-?\d/i.test(text)
  ? (/erc-?(?:20|777)\b|\btokens?\b/i.test(text) ? FIRST_TOKENS : FIRST).map((t) => (typeof t === 'string' ? FAULTS.find((f) => f.title === t)! : t)) : []);

/** Powers over a contract that a question asks about. */
const POWERS: [string, RegExp][] = [['mint', /\bmint(?:s|ed|ing|able)?\b|(?:create|issue|print) (?:new |more )?tokens/i], ['freeze', /fr[eo]+z|blacklist|blocklist/i], ['pause', /\bpaus/i], ['upgrade', /upgrad/i], ['fees', /\b(?:fee|tax)(?:es|s)?\b/i], ['seize', /seiz|confiscat/i]];
export const powersIn = (text: string): string[] => POWERS.map(([p, w]) => ({ p, at: text.search(w) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at).map((x) => x.p);
