import assert from 'node:assert/strict';
import test from 'node:test';
import { Interface, id, keccak256 } from 'ethers';
import { decodeAddress, encodeAddress } from '@polkadot/util-crypto';
import * as C from '../src/core.mjs';
import { QUESTIONS } from '../src/questions.mjs';
import { count } from '../scripts/count.mjs';

const abi = new Interface(['event Answer(address indexed who, uint32 indexed question, uint8 choice)', 'function answer(uint32 question, uint8 choice)']);
const ME = '5Fk9m8YXKTMbpdbkYeL5MtPRhtxe5ZwkJWu5SRmqTNFYCMe1', K = '0x' + 'ab'.repeat(20), A = '0x' + '11'.repeat(20), B = '0x' + '22'.repeat(20);
const ss = a => C.evmToSs58(a);
const call = (block, signer, q, c, o = {}) => ({ indexer: { blockHeight: block, blockTime: block * 1000, extrinsicIndex: 1 }, isSuccess: true, signer, call: { section: 'revive', method: 'call', args: [{ name: 'dest', value: K }, { name: 'data', value: abi.encodeFunctionData('answer', [q, c]) }] }, ...o });
const log = (block, who, q, c, address = K) => { const l = abi.encodeEventLog('Answer', [who, q, c]); return { address, topics: l.topics, data: l.data, blockNumber: '0x' + block.toString(16) }; };
/** A fake chain: `calls` for the explorer, `logs` for the node, `moves` per account for transfers. */
const chain = ({ calls = [], logs = [], moves = {}, head = 1000, fail = () => false, full = null } = {}) => async (url, init) => {
  const json = v => ({ ok: true, json: async () => v });
  if (fail(url, init)) return { ok: false, status: 503 };
  if (init?.method === 'POST') return json(JSON.parse(init.body).map(({ id, method, params: [p] }) => ({ id, result: method === 'eth_blockNumber' ? '0x' + head.toString(16) : method === 'eth_getLogs' ? logs.filter(l => Number(l.blockNumber) >= Number(p.fromBlock) && Number(l.blockNumber) <= Number(p.toBlock)) : { timestamp: '0x' + Number(p).toString(16) } })));
  if (url.includes('/extrinsics?')) return json({ items: full || [...calls].sort((a, b) => b.indexer.blockHeight - a.indexer.blockHeight) });
  return json({ items: moves[url.match(/accounts\/(\w+)\//)[1]] || [] });
};
const read = o => C.fetchAnswers(C.NETS.mainnet, K, QUESTIONS, { block: 1, since: 0 }, chain(o));

test('the questions fit the contract and each other', () => {
  assert.equal(new Set(QUESTIONS.map(q => q.id)).size, QUESTIONS.length);
  assert.deepEqual(QUESTIONS.map(q => q.day), QUESTIONS.map((_, i) => i));
  for (const q of QUESTIONS) { assert.ok(q.id > 0 && q.options.length >= 2 && q.options.length <= 4, q.text); assert.equal(new Set(q.options).size, q.options.length); }
});
test('selector, topic and calldata agree with the ABI', () => {
  assert.equal(C.ANSWER_SELECTOR, abi.getFunction('answer').selector);
  assert.equal(C.ANSWER_TOPIC, id('Answer(address,uint32,uint8)'));
  assert.equal(C.answerCalldata(7, 4), abi.encodeFunctionData('answer', [7, 4]));
});
test('addresses agree with polkadot.js, and typos fail', () => {
  assert.equal(C.idToSs58(decodeAddress(ME)), ME);
  assert.equal(C.idToSs58(C.ss58ToId(encodeAddress(ME, 0))), ME);
  for (const bad of [ME.slice(0, -1) + '2', '', 'x', A, ME + ME, 'z'.repeat(60)]) assert.equal(C.ss58ToId(bad), null);
  assert.equal(C.ss58ToEvm(C.evmToSs58(A)), A);
  assert.equal(C.ss58ToEvm(ME), '0x' + keccak256(decodeAddress(ME)).slice(26)); // how the chain derives a contract-side address
});
test('both sources count: only the first answer of a wallet to a question, and only good ones', async () => {
  const { answers, complete } = await read({ calls: [call(9, ss(A), 1, 3), call(3, ss(A), 1, 2), call(5, ss(A), 2, 1), call(6, ss(B), 1, 4, { isSuccess: false }), call(7, ME, 999, 1), call(8, ME, 2, 5)], logs: [log(4, B, 1, 2), log(2, A, 1, 4, B), log(10, A, 1, 1)] });
  assert.ok(complete);
  assert.deepEqual(answers.map(a => [a.block, a.who, a.question, a.choice, a.ms]), [[3, A, 1, 2, 3000], [4, B, 1, 2, 4000], [5, A, 2, 1, 5000]]);
  assert.deepEqual(C.tally(answers, QUESTIONS[0]), [0, 2, 0, 0]);
  assert.equal(C.wallets(answers), 2);
});
test('calls to other contracts, other functions and wrapped calls are not answers', () => {
  const x = call(1, ME, 1, 1); assert.equal(C.readCall(x, K).account, ME);
  const w = (n, v) => ({ ...x, call: { ...x.call, args: x.call.args.map(a => (a.name === n ? { ...a, value: v } : a)) } });
  for (const bad of [w('dest', B), w('data', '0x'), w('data', x.call.args[1].value + '00'), w('data', '0xdeadbeef' + x.call.args[1].value.slice(10)), { ...x, call: { ...x.call, section: 'utility' } }, { ...x, signer: null }, null]) assert.equal(C.readCall(bad, K), null);
});
test('one failed source means no number; a cut list is said to be incomplete', async () => {
  await assert.rejects(read({ calls: [call(1, ME, 1, 1)], fail: (u, i) => i?.method === 'POST' }));
  await assert.rejects(read({ logs: [log(1, A, 1, 1)], fail: u => u.includes('/extrinsics?') }));
  const r = await read({ full: Array.from({ length: 100 }, () => call(1, ME, 1, 1, { call: { section: 'revive', method: 'call', args: [{ name: 'dest', value: B }] } })), logs: [log(1, A, 1, 1)] });
  assert.equal(r.complete, false); assert.equal(r.answers.length, 1);
});
test('logs are read over the whole range, window by window', async () => {
  const { answers } = await read({ head: 120_000, logs: [log(1, A, 1, 1), log(50_000, B, 1, 1), log(50_001, A, 2, 1), log(120_000, B, 2, 1)] });
  assert.equal(answers.length, 4);
});
test('the count leaves out our wallets and those we funded before they answered, and shows shared funders', async () => {
  const OWN = ['5Fk9m8YXKTMbpdbkYeL5MtPRhtxe5ZwkJWu5SRmqTNFYCMe1', '0x0Dae934Ed7E191C6A33Af4BAADeD7c7A92ebb138'], w = i => '0x' + String(i).padStart(40, '3'), mv = (from, to, t, o = {}) => ({ from, to: ss(to), isNativeAsset: true, indexer: { blockTime: t } , ...o });
  const F = ss('0x' + '77'.repeat(20)), logs = [log(10, OWN[1].toLowerCase(), 1, 1), log(11, w(1), 1, 1), log(12, w(2), 1, 1), log(13, w(3), 1, 1), log(14, w(4), 1, 1), log(15, w(5), 1, 1), log(16, w(6), 1, 1)];
  const moves = { [ss(w(1))]: [mv(ME, w(1), 5)], [ss(w(2))]: [mv(ME, w(2), 99_000), mv(F, w(2), 1)], [ss(w(3))]: [mv(F, w(3), 1), mv(ME, w(3), 2, { isNativeAsset: false })], [ss(w(4))]: [mv(C.BRIDGE_PAYOUT, w(4), 1)], [ss(w(5))]: [mv(C.BRIDGE_PAYOUT, w(5), 1)] };
  const r = await count(C.NETS.mainnet, { address: K, block: 1, deployedAt: '1970-01-01T00:00:00Z' }, OWN, Infinity, chain({ calls: [call(9, ME, 1, 1)], logs, moves }));
  assert.deepEqual(r.left.map(x => x.who), [C.ss58ToEvm(ME), OWN[1].toLowerCase(), w(1)]);
  assert.deepEqual(r.outside.map(x => x.who), [w(2), w(3), w(4), w(5), w(6)]);
  assert.deepEqual(Object.values(r.groups).map(g => g.length), [2]);
});
test('questions open day by day, newest first', () => {
  const L = Date.parse('2026-12-30T00:00:00Z');
  assert.deepEqual(C.openQuestions(QUESTIONS, L, L - 1), []);
  assert.deepEqual(C.openQuestions(QUESTIONS, L, L).map(q => q.id), [1]);
  assert.deepEqual(C.openQuestions(QUESTIONS, L, L + 2 * C.DAY).map(q => q.id), [3, 2, 1]);
});
test('a streak ends today or yesterday, and breaks on a missed day', () => {
  const at = d => ({ who: A, question: 1, ms: d * C.DAY + 5 }), now = 100 * C.DAY + 9;
  assert.equal(C.streak([at(100), at(99), at(98), at(96)], A, now), 3);
  assert.equal(C.streak([at(99), at(98)], A, now), 2);
  assert.equal(C.streak([at(98)], A, now), 0);
  assert.equal(C.streak([at(100)], B, now), 0);
});
test('deliveries come only from the bridge payout account', () => {
  const m = (ms, o = {}) => ({ from: C.BRIDGE_PAYOUT, to: ME, balance: '716000000000000', isNativeAsset: true, indexer: { blockTime: ms, blockHeight: ms }, ...o });
  assert.deepEqual(C.deliveries([m(1), m(5), m(3, { from: ME }), m(4, { to: 'x' }), m(6, { isNativeAsset: false })], ME).map(d => d.ms), [5, 1]);
  assert.equal(C.fmtPot(716_000_000_000_000n), '7.16');
});
