// Show of Hands: the rules, with no page and no wallet in here. Everything is a read of public chain data.
import { keccak_256 } from '@noble/hashes/sha3';
import { blake2b } from '@noble/hashes/blake2b';

export const NETS = {
  mainnet: { name: 'Portaldot Mainnet V3', explorer: 'https://scanner-live-v3.portaldot.dev', api: 'https://scanner-live-v3-api.portaldot.dev', ws: 'wss://live-v3-node.portaldot.dev', evmRpc: 'https://live-evm-rpc-v3.portaldot.dev', chainId: 780780777 },
  testnet: { name: 'Portaldot V3 Testnet', explorer: 'https://scanner-testnet-v3.portaldot.dev', api: 'https://scanner-testnet-v3-api.portaldot.dev', ws: 'wss://test-node-v3.portaldot.dev', evmRpc: null, chainId: 420420777 },
};
/** iBridge pays every BSC to Portaldot delivery from this account. */
export const BRIDGE_PAYOUT = '5DFSpdFBFU1eXYUKf6887djpFAhrEuzgUEDHHb9ksi2javoo';
export const DAY = 86_400_000;

const te = new TextEncoder();
const toHex = u => '0x' + Array.from(u, b => b.toString(16).padStart(2, '0')).join('');
const fromHex = h => Uint8Array.from((h.replace(/^0x/, '').match(/../g) || []).map(x => parseInt(x, 16)));
export const ANSWER_TOPIC = toHex(keccak_256(te.encode('Answer(address,uint32,uint8)')));
export const ANSWER_SELECTOR = toHex(keccak_256(te.encode('answer(uint32,uint8)'))).slice(0, 10);
const word = n => BigInt(n).toString(16).padStart(64, '0');
export const answerCalldata = (question, choice) => ANSWER_SELECTOR + word(question) + word(choice);

// ---------------------------------------------------------------- addresses
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const checksum = body => blake2b(Uint8Array.from([...te.encode('SS58PRE'), ...body]), { dkLen: 64 }).slice(0, 2);
export function ss58ToId(s) {
  let n = 0n;
  for (const c of String(s).trim()) { const i = B58.indexOf(c); if (i < 0) return null; n = n * 58n + BigInt(i); }
  const h = n.toString(16);
  if (h.length > 70) return null;
  const b = fromHex(h.padStart(70, '0'));
  if (b[0] > 63) return null; // one-byte prefixes only
  const c = checksum(b.slice(0, 33));
  return b[33] === c[0] && b[34] === c[1] ? b.slice(1, 33) : null;
}
export function idToSs58(id) {
  const body = Uint8Array.from([42, ...id]);
  let n = BigInt(toHex(Uint8Array.from([...body, ...checksum(body)]))), s = '';
  while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n; }
  return s;
}
/** The account a MetaMask address uses on Portaldot. */
export const evmToSs58 = a => idToSs58(Uint8Array.from([...fromHex(a), ...new Uint8Array(12).fill(0xee)]));
/** The 20-byte address a contract sees for an account. */
export function ss58ToEvm(s) {
  const id = ss58ToId(s);
  if (!id) return null;
  return id.slice(20).every(b => b === 0xee) ? toHex(id.slice(0, 20)) : toHex(keccak_256(id).slice(12));
}

// ---------------------------------------------------------------- questions and answers
/** Questions that are open at `now`, newest first. `launch` is the UTC midnight of day 0. */
export const openQuestions = (questions, launch, now) => questions.filter(q => launch + q.day * DAY <= now).sort((a, b) => b.day - a.day);

/** One record per wallet and question: the oldest. `records` are { who, account, question, choice, ms, block, link }. */
export function firstAnswers(records, questions) {
  const size = new Map(questions.map(q => [q.id, q.options.length])), seen = new Set(), out = [];
  for (const r of [...records].sort((a, b) => a.block - b.block)) {
    if (!size.has(r.question) || r.choice < 1 || r.choice > size.get(r.question) || seen.has(r.who + r.question)) continue;
    seen.add(r.who + r.question); out.push(r);
  }
  return out;
}
/** An answer signed in Portaldot Wallet: a successful revive.call to the contract. The signer is the wallet. */
export function readCall(x, contract) {
  const arg = n => x?.call?.args?.find(a => a.name === n)?.value, data = String(arg('data') || '');
  if (x?.isSuccess !== true || x.call.section !== 'revive' || x.call.method !== 'call' || String(arg('dest')).toLowerCase() !== contract.toLowerCase()) return null;
  if (data.length !== 138 || data.slice(0, 10) !== ANSWER_SELECTOR || !ss58ToId(x.signer)) return null;
  return { who: ss58ToEvm(x.signer), account: x.signer, question: Number(BigInt('0x' + data.slice(10, 74))), choice: Number(BigInt('0x' + data.slice(74))), ms: Number(x.indexer.blockTime), block: Number(x.indexer.blockHeight), link: `/#/extrinsics/${x.indexer.blockHeight}-${x.indexer.extrinsicIndex}` };
}
/** An answer sent from MetaMask: an Answer log of the contract. The contract only accepts a wallet that signs for itself. */
export function readLog(l, contract) {
  if (String(l?.address).toLowerCase() !== contract.toLowerCase() || l.topics?.length !== 3 || l.topics[0] !== ANSWER_TOPIC || l.removed) return null;
  const who = '0x' + l.topics[1].slice(26).toLowerCase(), block = Number(BigInt(l.blockNumber));
  return { who, account: evmToSs58(who), question: Number(BigInt(l.topics[2])), choice: Number(BigInt(l.data)), ms: null, block, link: `/#/blocks/${block}` };
}
export const wallets = answers => new Set(answers.map(a => a.who)).size;
export function tally(answers, question) {
  const n = question.options.map(() => 0);
  for (const a of answers) if (a.question === question.id) n[a.choice - 1]++;
  return n;
}
/** Days in a row (UTC) on which a wallet gave a counted answer, ending today or yesterday. */
export function streak(answers, who, now) {
  const days = new Set(answers.filter(a => a.who === who).map(a => Math.floor(a.ms / DAY)));
  let d = Math.floor(now / DAY), n = 0;
  if (!days.has(d)) d--;
  while (days.has(d)) { n++; d--; }
  return n;
}
/** iBridge deliveries to an account, newest first. */
export const deliveries = (items, account) => items
  .filter(t => t?.from === BRIDGE_PAYOUT && t.to === account && t.indexer && t.isNativeAsset !== false)
  .map(t => ({ ms: Number(t.indexer.blockTime), block: Number(t.indexer.blockHeight), pot: BigInt(t.balance) }))
  .sort((a, b) => b.ms - a.ms);
export function fmtPot(v) {
  const f = (v % 10n ** 14n).toString().padStart(14, '0').slice(0, 2).replace(/0+$/, '');
  return `${v / 10n ** 14n}${f ? '.' + f : ''}`;
}

// ---------------------------------------------------------------- reads
export async function getJson(url, fetchImpl = fetch) {
  const r = await fetchImpl(url, { credentials: 'omit', signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
/** An explorer list, newest first, back to `since` (ms). `complete` is false when it was cut at `maxPages`. */
async function pages(url, since, fetchImpl, maxPages) {
  const items = [];
  for (let page = 0; page < maxPages; page++) {
    const d = await getJson(`${url}page=${page}&page_size=100`, fetchImpl);
    if (!Array.isArray(d.items)) throw new Error('explorer: no list');
    items.push(...d.items);
    if (d.items.length < 100 || Number(d.items.at(-1).indexer.blockTime) < since) return { items, complete: true };
  }
  return { items, complete: false };
}
async function rpc(url, calls, fetchImpl) {
  const r = await fetchImpl(url, { method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json' }, body: JSON.stringify(calls.map(([method, params], id) => ({ jsonrpc: '2.0', id, method, params }))), signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json(), by = new Map((Array.isArray(j) ? j : [j]).map(x => [x.id, x]));
  return calls.map((_, id) => { const x = by.get(id); if (!x || x.error || x.result == null) throw new Error(`node: ${x?.error?.message || 'no answer'}`); return x.result; });
}
const hex = n => '0x' + n.toString(16), SPAN = 50_000;
/**
 * All counted answers. Two sources, because neither has everything: the explorer lists calls signed in Portaldot Wallet, the
 * node's logs list the ones from MetaMask. Both ask for our contract or for signed calls only, so events of other contracts
 * cannot push answers out. A source that fails makes the whole read fail: a number that misses answers is worse than none.
 */
export async function fetchAnswers(net, contract, questions, { block, since }, fetchImpl = fetch) {
  const wallet = async () => { const l = await pages(`${net.api}/extrinsics?section=revive&method=call&`, since, fetchImpl, 100); return { ...l, items: l.items.map(x => readCall(x, contract)).filter(Boolean) }; };
  const evm = async () => {
    if (!net.evmRpc) return [];
    const [head] = await rpc(net.evmRpc, [['eth_blockNumber', []]], fetchImpl), ranges = [];
    for (let a = block; a <= Number(head); a += SPAN) ranges.push([a, Math.min(a + SPAN - 1, Number(head))]);
    const logs = []; for (const [a, b] of ranges) logs.push(...(await rpc(net.evmRpc, [['eth_getLogs', [{ address: contract, topics: [ANSWER_TOPIC], fromBlock: hex(a), toBlock: hex(b) }]]], fetchImpl))[0]);
    const got = logs.map(l => readLog(l, contract)).filter(Boolean), blocks = [...new Set(got.map(g => g.block))], time = new Map();
    for (let i = 0; i < blocks.length; i += 100) { const part = blocks.slice(i, i + 100), r = await rpc(net.evmRpc, part.map(n => ['eth_getBlockByNumber', [hex(n), false]]), fetchImpl); part.forEach((n, k) => time.set(n, Number(BigInt(r[k].timestamp)) * 1000)); }
    return got.map(g => ({ ...g, ms: time.get(g.block) }));
  };
  const [w, e] = await Promise.all([wallet(), evm()]);
  return { answers: firstAnswers([...w.items, ...e], questions), complete: w.complete };
}
/** iBridge deliveries to an account, newest first. Looks at the 1,000 newest transfers of the account. */
export const fetchDeliveries = async (net, account, fetchImpl = fetch) =>
  deliveries((await pages(`${net.api}/accounts/${encodeURIComponent(account)}/transfers?`, 0, fetchImpl, 10)).items, account);
