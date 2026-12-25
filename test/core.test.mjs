import assert from 'node:assert/strict';
import test from 'node:test';
import { Interface, id, keccak256 } from 'ethers';
import { decodeAddress, encodeAddress } from '@polkadot/util-crypto';
import * as C from '../src/core.mjs';
import { QUESTIONS } from '../src/questions.mjs';

const abi = new Interface(['event Answer(address indexed who, uint32 indexed question, uint8 choice)', 'function answer(uint32 question, uint8 choice)']);
const ME = '5Fk9m8YXKTMbpdbkYeL5MtPRhtxe5ZwkJWu5SRmqTNFYCMe1', K = '0x' + 'ab'.repeat(20), A = '0x' + '11'.repeat(20), B = '0x' + '22'.repeat(20);
const ev = (block, who, q, c, contract = K, name = 'Answer') => { const l = abi.encodeEventLog(name, [who, q, c]); return { indexer: { blockHeight: block, blockTime: block * 1000, eventIndex: 1, extrinsicIndex: 2 }, args: [{ name: 'contract', value: contract }, { name: 'data', value: l.data }, { name: 'topics', value: l.topics }] }; };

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
test('only the first answer of a wallet to a question counts; strangers and nonsense do not', () => {
  const got = C.readAnswers([ev(9, A, 1, 3), ev(3, A, 1, 2), ev(4, B, 1, 2), ev(5, A, 2, 1), ev(2, A, 1, 4, B), ev(6, B, 999, 1), ev(7, B, 2, 9), { indexer: { blockHeight: 1 }, args: [] }], K.toUpperCase().replace('0X', '0x'), QUESTIONS);
  assert.deepEqual(got.map(a => [a.block, a.who, a.question, a.choice]), [[3, A, 1, 2], [4, B, 1, 2], [5, A, 2, 1]]);
  assert.deepEqual(C.tally(got, QUESTIONS[0]), [0, 2, 0, 0]);
  assert.equal(C.wallets(got), 2);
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
test('paging: stops at `since`, and refuses to count a list it could not finish', async () => {
  const full = t => ({ ok: true, json: async () => ({ items: Array.from({ length: 100 }, (_, i) => ({ ...ev(1, A, 1, 1), indexer: { blockHeight: 1, blockTime: t, eventIndex: i, extrinsicIndex: 0 } })) }) });
  let n = 0;
  assert.equal((await C.fetchAnswers(C.NETS.mainnet, K, QUESTIONS, 50, async () => full(++n < 3 ? 100 : 10))).length, 1);
  assert.equal(n, 3);
  await assert.rejects(C.fetchAnswers(C.NETS.mainnet, K, QUESTIONS, 50, async () => full(100)), /too long/);
  await assert.rejects(C.fetchAnswers(C.NETS.mainnet, K, QUESTIONS, 50, async () => ({ ok: false, status: 500 })), /500/);
});
