// Writes cases/contract-audit.json from SmartBugs Curated (https://github.com/smartbugs/smartbugs-curated, Apache 2.0).
// Usage: node scripts/build-audit-cases.ts <folder of smartbugs-curated>
// Chosen by rule, not by hand: from the contracts kept aside while the checker was written, the two smallest in each of six categories.
import { readFileSync, writeFileSync } from 'node:fs';

const root = process.argv[2];
type Labelled = { path: string; source: string; vulnerabilities: { category: string; lines: number[] }[] };
const all: Labelled[] = JSON.parse(readFileSync(`${root}/vulnerabilities.json`, 'utf8'));
const aside = all.sort((a, b) => (a.path < b.path ? -1 : 1)).filter((_, i) => i % 2 === 1);
/** Removes every comment, so the labels cannot give the answer away. Line numbers stay the same. */
const read = (path: string) => readFileSync(`${root}/${path}`, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m) => m.replace(/[^\n]/g, '')).replace(/[ \t]+$/gm, '').trimEnd();

const cases = ['reentrancy', 'access_control', 'unchecked_low_level_calls', 'arithmetic', 'bad_randomness', 'denial_of_service'].flatMap((category) =>
  aside.filter((v) => v.vulnerabilities[0].category === category).map((v) => ({ v, code: read(v.path) })).sort((a, b) => a.code.length - b.code.length).slice(0, 2)
    .map(({ v, code }) => ({ q: { source: code }, ref: v.path, expect: { category, lines: v.vulnerabilities.filter((x) => x.category === category).flatMap((x) => x.lines) } })));
const tokens = [['0xdAC17F958D2ee523a2206206994597C13D831ec7', 'Ethereum'], ['0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', 'Ethereum'], ['0x6982508145454Ce325dDbE47a25d4ec3d2311933', 'Ethereum'], ['0x95aD61b0a150d79219dCF64E1E6Cc01f0B64C4cE', 'Ethereum'], ['0x514910771AF9Ca656af840dff83E8264EcF986CA', 'Ethereum'], ['0x55d398326f99059fF775485246999027B3197955', 'BNB Smart Chain'], ['EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Solana'], ['DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', 'Solana']]
  .map(([contract, chain]) => ({ q: { contract, chain } }));
const failures = [
  { q: { contract: '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045', chain: 'Ethereum' }, status: [200], absent: 'highest_severity', says: 'no contract' },
  { q: { source: 'use anchor_lang::prelude::*;\n#[program]\npub mod vault { pub fn take(ctx: Context<Take>) -> Result<()> { Ok(()) } }' }, status: [200], absent: 'highest_severity', says: 'Solidity only' },
  { q: { contract: '0x123' }, status: [200], absent: 'highest_severity', says: 'not a complete address' },
  { q: { question: 'Audit my staking contract for vulnerabilities' }, status: [200], absent: 'highest_severity', says: 'nothing was checked' },
];
writeFileSync('cases/contract-audit.json', JSON.stringify({ cases: [...cases, ...tokens], failures }, null, 1) + '\n');
console.log(cases.map((c) => `${c.ref} (${c.q.source.length})`).join('\n'), `\n${cases.length + tokens.length} cases`);
