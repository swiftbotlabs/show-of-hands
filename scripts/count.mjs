#!/usr/bin/env node
// Counts the different wallets that answered, from public chain data. Read-only.
//   node scripts/count.mjs [--net mainnet] [--until <ISO time>] [--own more-own-wallets.json] [--json out.json]
// Left out and listed: our own wallets, and wallets that got POT from them before they answered. Wallets whose first POT came
// from the same sender are listed as a group, because that can be one person. The bridge itself is not such a sender.
import { readFileSync, writeFileSync } from 'node:fs';
import * as C from '../src/core.mjs';
import { QUESTIONS } from '../src/questions.mjs';
import { opt } from './keys.mjs';

const evmOf = a => { const e = a.startsWith('0x') ? a.toLowerCase() : C.ss58ToEvm(a); if (!/^0x[0-9a-f]{40}$/.test(e || '')) throw new Error(`not an address: ${a}`); return e; };
/** Transfers of an account, all of them, or an error: a cut list could hide who funded it. */
async function transfers(net, account, fetchImpl) {
  const all = [];
  for (let page = 0; page < 100; page++) { const d = await C.getJson(`${net.api}/accounts/${account}/transfers?page=${page}&page_size=100`, fetchImpl); if (!Array.isArray(d.items)) throw new Error('explorer: no list'); all.push(...d.items); if (d.items.length < 100) return all; }
  throw new Error(`${account} has more than 10,000 transfers: check it by hand`);
}
export async function count(net, rec, own, until, fetchImpl = fetch) {
  const mine = new Set(own.map(evmOf)), { answers, complete } = await C.fetchAnswers(net, rec.address, QUESTIONS, { block: rec.block, since: Date.parse(rec.deployedAt) - 3_600_000 }, fetchImpl);
  const first = new Map(); for (const a of answers) if (a.ms <= until && !first.has(a.who)) first.set(a.who, a);
  const rows = [], queue = [...first.values()];
  await Promise.all([1, 2, 3, 4].map(async () => { while (queue.length) {
    const a = queue.pop(), inn = (await transfers(net, a.account, fetchImpl)).filter(t => t.to === a.account && t.isNativeAsset !== false && Number(t.indexer.blockTime) <= a.ms).sort((x, y) => x.indexer.blockTime - y.indexer.blockTime);
    const giver = inn.find(t => mine.has(C.ss58ToEvm(t.from)));
    rows.push({ who: a.who, account: a.account, at: new Date(a.ms).toISOString(), funder: inn[0]?.from || null, ours: mine.has(a.who) ? 'our own wallet' : giver ? `got POT from our ${giver.from}` : null });
  } }));
  rows.sort((a, b) => a.at.localeCompare(b.at));
  const outside = rows.filter(r => !r.ours), groups = {}; for (const r of outside) if (r.funder && r.funder !== C.BRIDGE_PAYOUT) (groups[r.funder] ||= []).push(r.account);
  return { outside, left: rows.filter(r => r.ours), groups: Object.fromEntries(Object.entries(groups).filter(([, l]) => l.length > 1)), answers: answers.filter(a => a.ms <= until).length, complete };
}
if (process.argv[1]?.endsWith('count.mjs')) {
  const net = opt('--net', 'mainnet'), root = new URL('..', import.meta.url), read = f => JSON.parse(readFileSync(f, 'utf8')), rec = read(new URL(`deployments/${net}.json`, root));
  const more = opt('--own') ? read(opt('--own')) : [], own = [...read(new URL('own-wallets.json', root)), ...(more.wallets ? more.wallets.filter(w => !/public/.test(w.label)).map(w => w.address) : more)];
  const r = await count(C.NETS[net], rec, own, opt('--until') ? Date.parse(opt('--until')) : Date.now());
  console.log(`${C.NETS[net].name}, ${rec.address}\n${r.complete ? '' : 'NOT COMPLETE, at least '}${r.outside.length} different outside wallets, ${r.left.length} left out, ${r.answers} counted answers`);
  for (const x of r.left) console.log(`left out: ${x.account}, ${x.ours}`);
  for (const [f, l] of Object.entries(r.groups)) console.log(`same first funder ${f}: ${l.length} wallets`);
  if (opt('--json')) writeFileSync(opt('--json'), JSON.stringify({ at: new Date().toISOString(), contract: rec.address, ...r }, null, 1));
  if (!r.complete) process.exitCode = 3;
}
