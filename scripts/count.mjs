#!/usr/bin/env node
// Counts the different wallets that answered, from public chain data. Read-only.
//   node scripts/count.mjs [--net mainnet] [--until <ISO time>] [--json out.json]
// Left out and listed: our own wallets (own-wallets.json), and wallets that got POT from them. Wallets whose first POT came from
// the same sender are listed as a group, because that can be one person. The bridge itself is not such a sender.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import * as C from '../src/core.mjs';
import { QUESTIONS } from '../src/questions.mjs';
import { opt } from './keys.mjs';

const net = opt('--net', 'mainnet'), N = C.NETS[net], root = new URL('..', import.meta.url), rec = JSON.parse(readFileSync(new URL(`deployments/${net}.json`, root), 'utf8'));
const ownFile = new URL('own-wallets.json', root), own = new Set((existsSync(ownFile) ? JSON.parse(readFileSync(ownFile, 'utf8')) : []).map(a => (a.startsWith('0x') ? a.toLowerCase() : C.ss58ToEvm(a))));
const until = opt('--until') ? Date.parse(opt('--until')) : Date.now(), start = Date.parse(rec.deployedAt);
const answers = (await C.fetchAnswers(N, rec.address, QUESTIONS, start - 3_600_000)).filter(a => a.ms <= until), first = new Map(); for (const a of answers) if (!first.has(a.who)) first.set(a.who, a);
const rows = [], queue = [...first.values()];
await Promise.all([1, 2, 3, 4].map(async () => { while (queue.length) {
  const a = queue.pop(), account = await C.answerAccount(N, a), got = [];
  for (let page = 0; page < 20; page++) { const d = await C.getJson(`${N.api}/accounts/${account}/transfers?page=${page}&page_size=100`); got.push(...d.items); if (d.items.length < 100) break; }
  const inn = got.filter(t => t.to === account).sort((x, y) => x.indexer.blockTime - y.indexer.blockTime);
  rows.push({ who: a.who, account, at: new Date(a.ms).toISOString(), funder: inn[0]?.from || null, ours: own.has(a.who) || inn.some(t => own.has(C.ss58ToEvm(t.from))) });
} }));
const outside = rows.filter(r => !r.ours).sort((a, b) => a.at.localeCompare(b.at)), groups = {}; for (const r of outside) if (r.funder && r.funder !== C.BRIDGE_PAYOUT) (groups[r.funder] ||= []).push(r.account);
console.log(`${N.name}, ${rec.address}\n${outside.length} different outside wallets, ${rows.length - outside.length} of ours left out, ${answers.length} counted answers`);
for (const [f, l] of Object.entries(groups)) if (l.length > 1) console.log(`same first funder ${f}: ${l.length} wallets`);
if (opt('--json')) writeFileSync(opt('--json'), JSON.stringify({ at: new Date().toISOString(), contract: rec.address, outside, groups }, null, 1));
