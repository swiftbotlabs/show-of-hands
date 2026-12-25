// The Show of Hands page. Reading is free and needs no wallet; an answer is one small transaction the visitor signs.
import * as C from './core.mjs';
import { QUESTIONS } from './questions.mjs';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const meta = n => (document.querySelector(`meta[name="${n}"]`)?.content || '').trim();
const NET = C.NETS[meta('soh-net')] || C.NETS.mainnet, CONTRACT = meta('soh-contract'), LAUNCH = Date.parse(meta('soh-launch'));
const OPEN = /^0x[0-9a-fA-F]{40}$/.test(CONTRACT) && Number.isFinite(LAUNCH);
const say = (text, kind = '') => { const m = $('msg'); m.className = `msg ${kind}`; m.textContent = text; };
const short = s => `${s.slice(0, 6)}…${s.slice(-4)}`;
const day = ms => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const people = n => `${n} ${n === 1 ? 'wallet' : 'wallets'}`;
const txLink = a => `${NET.explorer}/#/extrinsics/${a.extrinsic}`;

let answers = null, current = null, me = null, bridged = null, onlyBridged = false; // me: { evm }, known after an answer in this browser
try { const m = localStorage.getItem('soh-me'); if (/^0x[0-9a-f]{40}$/.test(m)) me = { evm: m }; } catch { /* private mode */ }

// ------------------------------------------------------------------ the crowd: one raised hand per wallet
const HANDS_SHOWN = 60;
function hand(a) {
  const link = el('a', `hand${me?.evm === a.who ? ' mine' : ''}`); link.href = txLink(a); link.target = '_blank'; link.rel = 'noopener';
  link.setAttribute('aria-label', `${me?.evm === a.who ? 'Your answer' : 'Answer of ' + short(a.who)}, open the transaction`);
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  s.setAttribute('viewBox', '0 0 24 32'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', '#hand'); s.append(u); link.append(s);
  return link;
}
const counted = () => (onlyBridged && bridged ? answers.filter(a => bridged.has(a.who)) : answers);
function drawResults() {
  const box = $('results'), list = counted().filter(a => a.question === current.id), n = C.tally(list, current), total = list.length;
  box.replaceChildren();
  current.options.forEach((text, i) => {
    const mine = list.filter(a => a.choice === i + 1), row = el('div', `row c${i + 1}`), head = el('div', 'row-head');
    head.append(el('span', 'row-text', text), el('span', 'row-n', total ? `${n[i]} · ${Math.round((100 * n[i]) / total)}%` : '0'));
    const crowd = el('div', 'crowd'); mine.slice(-HANDS_SHOWN).forEach(a => crowd.append(hand(a)));
    if (mine.length > HANDS_SHOWN) crowd.append(el('span', 'more', `and ${mine.length - HANDS_SHOWN} more`));
    row.append(head, crowd); box.append(row);
  });
  $('results-note').textContent = total ? `${people(total)} answered${onlyBridged ? ' and came in over iBridge' : ''}. Tap a hand to see its transaction.` : onlyBridged ? 'No wallet that came in over iBridge has answered this one yet.' : 'No hands up yet. Yours can be the first.';
}

// ------------------------------------------------------------------ question of the day
function drawQuestion() {
  const mine = me && answers?.find(a => a.who === me.evm && a.question === current.id);
  $('q-day').textContent = `Question ${current.id} · ${day(LAUNCH + current.day * C.DAY)}`;
  $('q-text').textContent = current.text;
  const src = $('q-source'); src.hidden = !current.source; if (current.source) src.querySelector('a').href = current.source;
  const box = $('options'); box.replaceChildren();
  current.options.forEach((text, i) => {
    const l = el('label', `option c${i + 1}`), r = el('input'); r.type = 'radio'; r.name = 'choice'; r.value = String(i + 1);
    if (mine) { r.disabled = true; r.checked = mine.choice === i + 1; }
    l.append(r, el('span', null, text)); box.append(l);
  });
  $('sign').hidden = Boolean(mine);
  if (mine) { const s = C.streak(answers, me.evm, Date.now()); say(`Your hand is up.${s > 1 ? ` ${s} days in a row.` : ''}`, 'ok'); } else say('');
}
function drawList() {
  const box = $('older'); box.replaceChildren();
  const open = C.openQuestions(QUESTIONS, LAUNCH, Date.now());
  for (const q of open) {
    const b = el('button', 'older-q'); b.type = 'button'; b.setAttribute('aria-current', String(q === current));
    b.append(el('span', null, q.text), el('span', 'older-n', people(answers.filter(a => a.question === q.id).length)));
    b.addEventListener('click', () => { current = q; drawAll(); $('q-text').focus(); }); box.append(b);
  }
  $('older-wrap').hidden = open.length < 2;
}
function drawAll() { drawQuestion(); drawResults(); drawList(); $('s-wallets').textContent = String(C.wallets(answers)); }

async function load() {
  try { answers = await C.fetchAnswers(NET, CONTRACT, QUESTIONS, LAUNCH - C.DAY); } catch {
    if (!answers) { $('results-note').textContent = 'The explorer did not answer, so there is nothing to count right now. Reload in a minute.'; return false; }
    return false;
  }
  drawAll(); return true;
}

// ------------------------------------------------------------------ iBridge: who came in from BSC
$('only-bridged').addEventListener('change', async ev => {
  const box = ev.target; onlyBridged = false;
  if (!box.checked || !answers) return drawResults();
  box.disabled = true; $('results-note').textContent = 'Looking up iBridge deliveries for each wallet…';
  try {
    if (!bridged) {
      const set = new Set(), first = new Map(); for (const a of answers) if (!first.has(a.who)) first.set(a.who, a);
      const queue = [...first.values()];
      await Promise.all([1, 2, 3, 4].map(async () => { while (queue.length) { const a = queue.pop(); if ((await C.fetchDeliveries(NET, await C.answerAccount(NET, a), 0)).length) set.add(a.who); } }));
      bridged = set;
    }
    onlyBridged = true; drawResults();
  } catch { box.checked = false; drawResults(); $('results-note').textContent = 'The explorer did not answer for every wallet, so the iBridge view is not shown. Try again in a minute.'; }
  finally { box.disabled = false; }
});
async function showArrival(account) {
  try {
    const d = await C.fetchDeliveries(NET, account, 0);
    $('arrival').textContent = d.length ? `This wallet last came in over iBridge on ${day(d[0].ms)}, with ${C.fmtPot(d[0].pot)} POT.` : '';
  } catch { $('arrival').textContent = ''; }
}

// ------------------------------------------------------------------ answer
const plain = e => /reject|denied|cancel/i.test(e?.message || '') || e?.code === 4001 ? 'You cancelled in the wallet. Nothing was sent.' : `It did not go through: ${String(e?.message || e).slice(0, 160)}`;
const picked = () => Number(document.querySelector('input[name="choice"]:checked')?.value || 0);
let busy = false;
function button(label, run) {
  const b = el('button', 'btn', label); b.type = 'button';
  b.addEventListener('click', async () => {
    if (busy) return; const c = picked(); if (!c) return say('Pick an answer first.', 'bad');
    busy = true; $('sign').setAttribute('aria-busy', 'true');
    try { await run(current, c); } catch (e) { say(plain(e), 'bad'); } finally { busy = false; $('sign').removeAttribute('aria-busy'); }
  });
  return b;
}
function listWallets() {
  const box = $('wallets'); box.replaceChildren();
  for (const [name, w] of Object.entries(window.injectedWeb3 || {})) if (typeof w?.enable === 'function') box.append(button(`Answer with ${/portaldot/i.test(name) ? 'Portaldot Wallet' : name === 'polkadot-js' ? 'polkadot{.js}' : name}`, (q, c) => withPolkadot(w, q, c)));
  if (window.ethereum?.request && NET.evmRpc) box.append(button('Answer with MetaMask', withEvm));
  $('no-wallet').hidden = box.children.length > 0;
}
const already = evm => answers?.some(a => a.who === evm && a.question === current.id);
/** Waits until the explorer shows the answer, so the page never claims one that is not on chain. */
async function sent(evm, q) {
  me = { evm }; try { localStorage.setItem('soh-me', evm); } catch { /* private mode */ }
  $('sign').hidden = true; say('Your answer is in a block. Waiting for it to show in the count…', 'ok');
  for (let i = 0; i < 24; i++) {
    await new Promise(r => setTimeout(r, 5_000));
    await load();
    if (answers.some(a => a.who === evm && a.question === q.id)) { bridged = null; return; }
    say('Your answer is in a block. Waiting for it to show in the count…', 'ok'); $('sign').hidden = true;
  }
  say('Your answer is in a block, but the explorer has not listed it yet. Reload in a few minutes.', 'ok');
}
async function chooseAccount(list) {
  if (list.length === 1) return list[0].address;
  const box = $('accounts'); box.replaceChildren(el('p', 'accounts-h', 'Which account?'));
  return new Promise(done => { for (const a of list.slice(0, 20)) { const b = el('button', 'btn btn-line', `${a.name ? a.name.slice(0, 24) + ' ' : ''}${short(a.address)}`); b.type = 'button'; b.addEventListener('click', () => { box.replaceChildren(); done(a.address); }); box.append(b); } box.querySelector('button').focus(); });
}
async function withPolkadot(w, q, c) {
  say('Allow this page in your wallet…');
  const ext = await w.enable('Show of Hands');
  const list = (await ext.accounts.get()).filter(a => C.ss58ToId(a.address));
  if (!list.length) return say('The wallet shared no Portaldot account with this page.', 'bad');
  say(''); const account = C.idToSs58(C.ss58ToId(await chooseAccount(list))), evm = C.ss58ToEvm(account);
  if (already(evm)) { me = { evm }; return drawAll(); }
  showArrival(account);
  say('Asking the network for the fee…');
  const W = await import('./wallet.js');
  let p = await W.prepare(NET.ws, account, evm, CONTRACT, C.answerCalldata(q.id, c));
  if (!p.linked) {
    say(`First time in a contract app: your account needs to be linked once, for ${pot(p.fee)}. Sign that, then your answer.`);
    await W.send(p, account, ext.signer);
    p = await W.prepare(NET.ws, account, evm, CONTRACT, C.answerCalldata(q.id, c));
    if (!p.linked) throw new Error('the account is not linked yet, try again in a minute');
  }
  if (p.free < p.fee + p.minimum) return say(`The fee is ${pot(p.fee)}, and ${pot(p.minimum)} has to stay in the account. This one holds ${pot(p.free)}.`, 'bad');
  say(`Network fee ${pot(p.fee)}, nothing is locked. Check and sign in your wallet.`);
  await W.send(p, account, ext.signer);
  await sent(evm, q);
}
const pot = v => `${(Number(v) / 1e14).toFixed(4).replace(/0+$/, '').replace(/\.$/, '')} POT`;
async function withEvm(q, c) {
  const eth = window.ethereum, chainId = '0x' + NET.chainId.toString(16);
  const from = String((await eth.request({ method: 'eth_requestAccounts' }))[0] || '').toLowerCase();
  if (!/^0x[0-9a-f]{40}$/.test(from)) return say('The wallet shared no account with this page.', 'bad');
  if (already(from)) { me = { evm: from }; return drawAll(); }
  showArrival(C.evmToSs58(from));
  try { await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] }); } catch (e) {
    if (e.code === 4001) throw e;
    await eth.request({ method: 'wallet_addEthereumChain', params: [{ chainId, chainName: NET.name, rpcUrls: [NET.evmRpc], nativeCurrency: { name: 'POT', symbol: 'POT', decimals: 18 }, blockExplorerUrls: [NET.explorer] }] });
  }
  if (await eth.request({ method: 'eth_chainId' }) !== chainId) throw new Error('your wallet is on another network');
  say('Check the fee and sign in your wallet. No POT is transferred.');
  const hash = await eth.request({ method: 'eth_sendTransaction', params: [{ from, to: CONTRACT, value: '0x0', data: C.answerCalldata(q.id, c) }] });
  say('Sent. Waiting for the block…');
  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 3_000));
    const rc = await eth.request({ method: 'eth_getTransactionReceipt', params: [hash] }).catch(() => null);
    if (rc) { if (rc.status !== '0x1') throw new Error('the network rejected the answer'); return sent(from, q); }
  }
  throw new Error('no block after two minutes; look at the transaction in your wallet before you try again');
}

// ------------------------------------------------------------------ start
function start() {
  const open = OPEN ? C.openQuestions(QUESTIONS, LAUNCH, Date.now()) : [];
  if (!open.length) { // not deployed yet, or before the first day: show the first question, closed
    current = QUESTIONS[0]; answers = [];
    $('q-day').textContent = 'The first question'; $('q-text').textContent = current.text; $('q-source').querySelector('a').href = current.source; $('q-source').hidden = false;
    const box = $('options'); current.options.forEach((t, i) => { const l = el('label', `option c${i + 1}`), r = el('input'); r.type = 'radio'; r.name = 'choice'; r.disabled = true; l.append(r, el('span', null, t)); box.append(l); });
    $('sign').hidden = true; $('count').hidden = true; say('Answering opens soon.'); return;
  }
  $('contract').textContent = CONTRACT; $('contract-line').hidden = false;
  current = open[0]; answers = []; drawQuestion(); $('results-note').textContent = 'Counting hands…'; answers = null;
  listWallets(); setTimeout(listWallets, 1_500); // wallets inject late in some in-app browsers
  load();
}
start();
