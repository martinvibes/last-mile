import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { keccak256 } from '../src/kit/keccak.ts';
import { decodeText, findChain, namehash, selector, units, withNode } from '../src/kit/evm.ts';
import { SourcesDown } from '../src/kit/types.ts';
import { forgetAll } from '../src/kit/fetch.ts';
import { rpcStub, stubFetch } from './stub.ts';

beforeEach(() => forgetAll());

test('keccak matches published values', () => {
  assert.equal(keccak256(''), '0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470');
  assert.equal(keccak256('a'.repeat(200)), keccak256(Buffer.from('a'.repeat(200))));
  assert.equal(selector('transfer(address,uint256)'), '0xa9059cbb');
  assert.equal(selector('totalSupply()'), '0x18160ddd');
  assert.equal(namehash('eth'), '0x93cdeb708b7545dc668eb9280176169d1c33cfd8ed6f04690a0bcc88a93fc4ae');
  assert.equal(namehash('foo.eth'), '0xde9b09fd7c5f901e23a3f19fecc54828e9c848539801e86591bd9801b019f84f');
});

test('chain names are read in common spellings', () => {
  for (const [s, k] of [['Ethereum', 'ethereum'], ['eth mainnet', 'ethereum'], ['ETH', 'ethereum'], ['1', 'ethereum'], ['Base', 'base'], ['arbitrum one', 'arbitrum'], ['OP Mainnet', 'optimism'], ['matic', 'polygon'], ['Polygon PoS', 'polygon'], ['BNB Smart Chain', 'bsc'], ['bsc', 'bsc'], ['sepolia testnet', 'sepolia'], ['Ethereum Sepolia', 'sepolia'], ['solana', 'solana'], ['Solana mainnet-beta', 'solana'], ['solana devnet', 'solana-devnet'], ['eip155:8453', 'base']]) assert.equal(findChain(s)?.key, k, s);
  for (const s of ['dogecoin', 'narnia', '']) assert.equal(findChain(s), null, s);
});

test('a chain is known with "mainnet", its coin in brackets or "L2" added, and a test network is never taken for the main one', () => {
  for (const [s, k] of [['BSC mainnet', 'bsc'], ['Arbitrum mainnet', 'arbitrum'], ['Avalanche mainnet', 'avalanche'], ['Avalanche C-Chain mainnet', 'avalanche'], ['Binance', 'bsc'], ['Polygon (MATIC)', 'polygon'], ['Base L2', 'base'], ['Ethereum (ERC-20)', 'ethereum'], ['BNB Chain (BEP-20)', 'bsc'], ['Ethereum (Sepolia)', 'sepolia'], ['base-mainnet', 'base'], ['the Ethereum blockchain', 'ethereum'], ['Arbitrum One (L2)', 'arbitrum']]) assert.equal(findChain(s)?.key, k, s);
  for (const s of ['BSC testnet', 'Base Sepolia', 'Base (Sepolia)', 'Polygon Amoy', 'Arbitrum Nova', 'Polygon zkEVM', 'Ethereum Classic', 'opBNB', 'Avalanche Fuji', 'Arbitrum (testnet)']) assert.equal(findChain(s), null, s);
});

test('amounts keep every digit', () => {
  assert.equal(units(1n, 18), '0.000000000000000001');
  assert.equal(units(1234567890n, 6), '1234.56789');
  assert.equal(units(5n * 10n ** 18n, 18), '5');
  assert.equal(units(7n, 0), '7');
});

test('text is read in both old and new contract styles', () => {
  assert.equal(decodeText('0x' + '20'.padStart(64, '0') + '4'.padStart(64, '0') + Buffer.from('USDC').toString('hex').padEnd(64, '0')), 'USDC');
  assert.equal(decodeText('0x' + Buffer.from('MKR').toString('hex').padEnd(64, '0')), 'MKR');
  assert.equal(decodeText('0x'), '');
});

test('the next node is used when one fails, and all failing is an outage', async (t) => {
  let n = 0;
  stubFetch(t, { http: (b: any) => (++n === 1 ? 500 : rpcStub({ eth_blockNumber: () => '0x10' })(b)) });
  const r = await withNode('ethereum', (call) => call('eth_blockNumber', []));
  assert.equal(r.value, '0x10');
  t.mock.restoreAll();
  stubFetch(t, { http: 'down' });
  await assert.rejects(withNode('ethereum', (call) => call('eth_blockNumber', [])), SourcesDown);
});
