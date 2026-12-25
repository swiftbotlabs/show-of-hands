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

/** Answers to known questions from explorer events, oldest first. Only the first answer of a wallet to a question counts. */
export function readAnswers(events, contract, questions) {
  const want = String(contract).toLowerCase(), size = new Map(questions.map(q => [q.id, q.options.length])), seen = new Set(), out = [];
  for (const e of [...events].sort((a, b) => a.indexer.blockHeight - b.indexer.blockHeight || a.indexer.eventIndex - b.indexer.eventIndex)) {
    const arg = n => e.args?.find(a => a.name === n)?.value, topics = arg('topics');
    if (String(arg('contract')).toLowerCase() !== want || !Array.isArray(topics) || topics.length !== 3 || topics[0] !== ANSWER_TOPIC) continue;
    const who = '0x' + topics[1].slice(26).toLowerCase(), question = Number(BigInt(topics[2])), choice = Number(BigInt(arg('data')));
    if (!size.has(question) || choice < 1 || choice > size.get(question) || seen.has(who + question)) continue;
    seen.add(who + question);
    out.push({ who, question, choice, ms: Number(e.indexer.blockTime), block: Number(e.indexer.blockHeight), extrinsic: `${e.indexer.blockHeight}-${e.indexer.extrinsicIndex}` });
  }
  return out;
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
/** Pages through an explorer list, newest first, until `since` (ms). Says so when it had to stop early. */
async function pages(url, since, fetchImpl, maxPages) {
  const all = [];
  for (let page = 0; page < maxPages; page++) {
    const d = await getJson(`${url}page=${page}&page_size=100`, fetchImpl);
    if (!Array.isArray(d.items)) throw new Error('explorer: no list');
    all.push(...d.items);
    if (d.items.length < 100 || Number(d.items.at(-1).indexer.blockTime) < since) return all;
  }
  throw new Error('explorer: list too long'); // never show a count that misses answers
}
export const fetchAnswers = async (net, contract, questions, since, fetchImpl = fetch) =>
  readAnswers(await pages(`${net.api}/events?section=revive&method=ContractEmitted&`, since, fetchImpl, 100), contract, questions);
export const fetchDeliveries = async (net, account, since, fetchImpl = fetch) =>
  deliveries(await pages(`${net.api}/accounts/${encodeURIComponent(account)}/transfers?`, since, fetchImpl, 10), account);
/** The Portaldot account behind an answer: the signer of its transaction, or the EVM account when it came from MetaMask. */
export async function answerAccount(net, answer, fetchImpl = fetch) {
  const x = await getJson(`${net.api}/extrinsics/${answer.extrinsic}`, fetchImpl).catch(() => null);
  return x?.signer && ss58ToEvm(x.signer) === answer.who ? x.signer : evmToSs58(answer.who);
}
