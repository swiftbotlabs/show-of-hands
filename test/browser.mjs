// Browser tests with faked chain answers: PLAYWRIGHT=<path to playwright-core> CHROME=<binary> node test/browser.mjs [shots dir]
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { Interface } from 'ethers';
import * as C from '../src/core.mjs';
import { QUESTIONS } from '../src/questions.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright-core');
const SHOTS = process.argv[2]; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const K = '0x' + 'ab'.repeat(20), abi = new Interface(['event Answer(address indexed who, uint32 indexed question, uint8 choice)']);
const today = new Date().toISOString().slice(0, 10), launch = new Date(Date.now() - 2 * C.DAY).toISOString().slice(0, 10); // question 3 is today's
const tmp = mkdtempSync(join(tmpdir(), 'soh-'));
const build = (dir, ...a) => execFileSync('node', ['scripts/build.mjs', '--out', join(tmp, dir), ...a], { stdio: ['ignore', 'ignore', 'inherit'] });
build('open', '--contract', K, '--launch', launch, '--block', '50'); build('closed', '--closed');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const HEAD = Object.fromEntries(readFileSync(join(tmp, 'open/_headers'), 'utf8').split('\n/fonts')[0].split('\n').slice(1).filter(Boolean).map(l => { const i = l.indexOf(':'); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }).filter(([k]) => k !== 'Strict-Transport-Security')); // the tests run over http
const srv = createServer((q, r) => { try { const p = q.url.split('?')[0]; const f = join(tmp, p.endsWith('/') ? p + 'index.html' : p); r.writeHead(200, { ...HEAD, 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f)); } catch { r.writeHead(404); r.end(); } }).listen(0);
const base = `http://127.0.0.1:${srv.address().port}`;
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(`${c ? 'ok  ' : 'FAIL'} ${n} ${c ? '' : x}`); };
const evmOf = i => '0x' + (i + 1).toString(16).padStart(40, '0');
let block = 100; const event = (who, q, c, ms = Date.now() - 3_600_000) => { const l = abi.encodeEventLog('Answer', [who, q, c]); block++; return { ms, address: K, topics: l.topics, data: l.data, blockNumber: '0x' + block.toString(16) }; };

const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--no-sandbox'] });
/** A page whose explorer answers come from `state`. */
async function open(path, state, { init, wallet, viewport = { width: 390, height: 844 } } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, reducedMotion: 'reduce' }), p = await ctx.newPage(); p.errors = [];
  p.on('pageerror', e => p.errors.push(e.message)); p.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && p.errors.push(m.text()));
  await ctx.route(/portaldot\.dev/, r => {
    const u = r.request().url(); if (state.down) return r.fulfill({ status: 503, body: 'no', headers: { 'access-control-allow-origin': '*' } });
    if (r.request().method() === 'POST') { state.reads = (state.reads || 0) + 1; return r.fulfill({ json: r.request().postDataJSON().map(({ id, method, params: [p] }) => ({ id, result: method === 'eth_blockNumber' ? '0x' + (block + 5).toString(16) : method === 'eth_getLogs' ? state.events : { timestamp: '0x' + Math.floor(state.events.find(e => e.blockNumber === p).ms / 1000).toString(16) } })) }); }
    if (u.includes('/extrinsics?')) return r.fulfill({ json: { items: [] } });
    const a = u.match(/accounts\/([^/]+)\/transfers/); if (a) return r.fulfill({ json: { items: state.bridged.has(a[1]) ? [{ from: C.BRIDGE_PAYOUT, to: a[1], balance: '550000000000000', isNativeAsset: true, indexer: { blockHeight: 5, blockTime: Date.parse('2026-12-20T10:00:00Z') } }] : [] } });
    return r.abort();
  });
  if (wallet) await ctx.route(/wallet\.js$/, r => r.fulfill({ contentType: 'text/javascript', body: wallet }));
  if (init) await p.addInitScript(init.fn, init.arg);
  await p.goto(base + path); return p;
}
const crowd = (n, q) => Array.from({ length: n }, (_, i) => event(evmOf(i), q, [1, 1, 2, 3, 1, 4, 2][i % 7]));
const fits = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

const tests = {
  async closed() {
    const p = await open('/closed/', { events: [], bridged: new Set() });
    ok('closed: shows the first question, says it opens soon, offers no signing', (await p.textContent('#q-text')) === QUESTIONS[0].text && /opens soon/.test(await p.textContent('#msg')) && !(await p.isVisible('#sign')) && !(await p.isVisible('#count')));
    if (SHOTS) await p.screenshot({ path: join(SHOTS, 'closed-phone.png'), fullPage: true }); ok('closed: no errors', !p.errors.length, p.errors.join(' | ')); await p.context().close();
  },
  async results() {
    const ev = [...crowd(23, 3), ...crowd(75, 1)], state = { events: ev, bridged: new Set([C.evmToSs58(evmOf(0)), C.evmToSs58(evmOf(2))]) };
    for (const [n, w, h] of [['phone', 360, 780], ['desktop', 1280, 900]]) {
      const p = await open('/open/', state, { viewport: { width: w, height: h } }); await p.waitForSelector('.hand');
      ok(`${n}: today's question is number 3`, (await p.textContent('#q-text')) === QUESTIONS[2].text);
      ok(`${n}: one hand per wallet, 23 in all`, (await p.locator('.hand').count()) === 23 && /^23 wallets answered/.test(await p.textContent('#results-note')));
      ok(`${n}: numbers and shares`, (await p.locator('.row-n').first().textContent()) === '11 · 48%', await p.locator('.row-n').first().textContent());
      ok(`${n}: nothing sticks out sideways`, await fits(p)); ok(`${n}: 75 different wallets named`, (await p.textContent('#s-wallets')) === '75');
      const small = await p.evaluate(() => [...document.querySelectorAll('button,.option,.switch,.hand')].filter(e => e.offsetParent && (e.offsetHeight < 40 || e.offsetWidth < 30)).length); ok(`${n}: tap targets are big enough`, small === 0, small);
      if (SHOTS) await p.screenshot({ path: join(SHOTS, `results-${n}.png`), fullPage: true });
      if (n === 'phone') {
        await p.check('#only-bridged'); await p.waitForFunction(() => /over iBridge/.test(document.getElementById('results-note').textContent) && !/Looking/.test(document.getElementById('results-note').textContent));
        ok('iBridge view keeps the two bridged wallets', (await p.locator('.hand').count()) === 2, await p.textContent('#results-note'));
        await p.uncheck('#only-bridged'); await p.locator('.older-q', { hasText: QUESTIONS[0].text }).click(); ok('older question: 75 answers, 60 hands and a "more" line', (await p.locator('.hand').count()) + (await p.locator('.more').count()) < 75 + 1 && /^75 wallets/.test(await p.textContent('#results-note')));
        ok('no wallet here: says what to do', await p.isVisible('#no-wallet'));
      }
      ok(`${n}: no errors`, !p.errors.length, p.errors.join(' | ')); await p.context().close();
    }
  },
  async policy() {
    const p = await open('/open/', { events: crowd(1, 3), bridged: new Set() }); await p.waitForSelector('.hand');
    const r = await p.evaluate(async () => {
      const hits = []; document.addEventListener('securitypolicyviolation', e => hits.push(e.effectiveDirective));
      const s = document.createElement('script'); s.textContent = 'window.inline = 1'; document.body.append(s);
      const x = document.createElement('script'); x.src = 'https://example.com/x.js'; document.body.append(x);
      const i = document.createElement('img'); i.src = 'https://example.com/x.png'; document.body.append(i);
      const f = document.createElement('iframe'); f.src = 'https://example.com/'; document.body.append(f);
      const sent = await fetch('https://example.com/').then(() => 'sent', () => 'blocked'); await new Promise(r => setTimeout(r, 300));
      return { hits, sent, inline: window.inline };
    });
    ok('policy: inline and foreign scripts, pictures, frames and connections are blocked', r.sent === 'blocked' && !r.inline && ['script-src-elem', 'img-src', 'frame-src', 'connect-src'].every(d => r.hits.includes(d)), JSON.stringify(r)); await p.context().close();
    const ctx = await browser.newContext(), o = await ctx.newPage(); await o.route('http://outer.test/', r => r.fulfill({ contentType: 'text/html', body: `<iframe src="${base}/open/"></iframe>` })); await o.goto('http://outer.test/'); await o.waitForTimeout(800);
    ok('policy: the page cannot be framed by another site', !(await Promise.all(o.frames().slice(1).map(f => f.locator('#q-text').count().catch(() => 0)))).some(Boolean)); await ctx.close();
  },
  async explorerDown() {
    const p = await open('/open/', { down: true, events: [], bridged: new Set() }); await p.waitForFunction(() => /could not be read/.test(document.getElementById('results-note').textContent));
    ok('chain down: no made-up zero, and no signing', !(await p.locator('.row').count()) && !(await p.isVisible('#sign'))); ok('explorer down: no errors', !p.errors.length, p.errors.join(' | ')); await p.context().close();
  },
  async metamask() {
    const me = evmOf(40), state = { events: crowd(5, 3), bridged: new Set([C.evmToSs58(me)]) };
    const p = await open('/open/', state, { init: { arg: { me, chain: '0x' + C.NETS.mainnet.chainId.toString(16) }, fn: ({ me, chain }) => { window.calls = []; let on = '0x1'; window.ethereum = { request: async ({ method, params }) => { window.calls.push([method, params]); switch (method) { case 'eth_requestAccounts': return [me]; case 'eth_chainId': return on; case 'wallet_switchEthereumChain': throw Object.assign(new Error('unknown chain'), { code: 4902 }); case 'wallet_addEthereumChain': on = chain; return null; case 'eth_sendTransaction': if (window.refuse) throw Object.assign(new Error('User rejected'), { code: 4001 }); return '0x' + '9'.repeat(64); case 'eth_getTransactionReceipt': return window.hold ? null : { status: window.fails ? '0x0' : '0x1' }; } } }; } } });
    await p.waitForSelector('.hand'); const go = p.getByRole('button', { name: 'Answer with MetaMask' });
    await go.click(); ok('MetaMask: asks for an answer first', /Pick an answer/.test(await p.textContent('#msg')));
    await p.locator('.option').nth(1).click(); await p.evaluate(() => { window.refuse = true; }); await go.click(); await p.waitForFunction(() => /cancelled/.test(document.getElementById('msg').textContent)); ok('MetaMask: a refusal is said plainly', true);
    if (SHOTS) await p.screenshot({ path: join(SHOTS, 'picked-phone.png') });
    await p.evaluate(() => { window.refuse = false; window.fails = true; }); await go.click(); await p.waitForFunction(() => /went out, but it failed/.test(document.getElementById('msg').textContent), null, { timeout: 15_000 });
    ok('MetaMask: a failed, paid transaction is not called a cancel', !/cancelled|Nothing was sent/.test(await p.textContent('#msg'))); ok('the choice survives an error', await p.locator('.option input').nth(1).isChecked());
    await p.evaluate(() => { window.fails = false; window.hold = true; }); await p.check('#only-bridged'); await go.click(); await p.waitForFunction(() => /Waiting for the block/.test(document.getElementById('msg').textContent));
    ok('while signing: question and answer cannot be changed', (await p.locator('.option input:enabled').count()) === 0 && (await p.locator('.older-q:enabled').count()) === 0);
    await p.evaluate(() => { window.hold = false; }); await p.waitForFunction(() => /in a block/.test(document.getElementById('msg').textContent), null, { timeout: 15_000 });
    const tx = (await p.evaluate(() => window.calls.filter(c => c[0] === 'eth_sendTransaction').at(-1)))[1][0];
    ok('MetaMask: the right call, no POT sent', tx.to === K && tx.from === me && BigInt(tx.value) === 0n && tx.data === C.answerCalldata(3, 2), JSON.stringify(tx));
    ok('MetaMask: does not claim the count before the chain read has it', !(await p.locator('.hand.mine').count())); ok('MetaMask: shows the last bridge arrival', /20 December, with 5\.5 POT/.test(await p.textContent('#arrival')), await p.textContent('#arrival'));
    state.events.push(event(me, 3, 2, Date.now())); await p.waitForSelector('.hand.mine', { timeout: 15_000 }); ok('after an answer the iBridge view is off again', !(await p.isChecked('#only-bridged')) && /^6 wallets answered\. /.test(await p.textContent('#results-note')), await p.textContent('#results-note')); ok('MetaMask: my hand is up', /Your hand is up/.test(await p.textContent('#msg')) && !(await p.isVisible('#sign')));
    if (SHOTS) await p.screenshot({ path: join(SHOTS, 'answered-phone.png'), fullPage: true }); await p.reload(); await p.waitForSelector('.hand.mine'); ok('after a reload it is still known, and signing stays closed', !(await p.isVisible('#sign')));
    ok('MetaMask: no errors', !p.errors.length, p.errors.join(' | ')); await p.context().close();
  },
  async nodeGoesDown() {
    const me = evmOf(60), state = { events: crowd(4, 3), bridged: new Set() };
    const p = await open('/open/', state, { init: { arg: { me, chain: '0x' + C.NETS.mainnet.chainId.toString(16) }, fn: ({ me, chain }) => { window.sentTx = 0; window.ethereum = { request: async ({ method }) => { if (method === 'eth_sendTransaction') window.sentTx++; return { eth_requestAccounts: [me], eth_chainId: chain, wallet_switchEthereumChain: null, eth_sendTransaction: '0x' + '8'.repeat(64), eth_getTransactionReceipt: { status: '0x1' } }[method]; } }; } } });
    await p.waitForSelector('.hand'); await p.locator('.option').nth(0).click(); state.down = true; await p.getByRole('button', { name: 'Answer with MetaMask' }).click();
    await p.waitForFunction(() => /in a block/.test(document.getElementById('msg').textContent), null, { timeout: 15_000 }); await p.waitForTimeout(6_000);
    ok('chain down after sending: still says it is in a block, one transaction, no second try offered', /in a block/.test(await p.textContent('#msg')) && (await p.evaluate(() => window.sentTx)) === 1 && !(await p.isVisible('#sign')), await p.textContent('#msg'));
    ok('chain down after sending: no errors', !p.errors.length, p.errors.join(' | ')); await p.context().close();
  },
  async portaldotWallet() {
    const a = '5Fk9m8YXKTMbpdbkYeL5MtPRhtxe5ZwkJWu5SRmqTNFYCMe1', b = C.evmToSs58(evmOf(50)), state = { events: crowd(3, 3), bridged: new Set() };
    const wallet = `let linked=false;export async function prepare(ws,account,evm,contract,data){window.calls.push(['prepare',account,evm,contract,data]);return linked?{linked,fee:200000000000n,free:500000000000000n,minimum:10000000000000n}:{linked,fee:109000000000n}}export async function send(p,account){window.calls.push([p.linked?'answer':'link',account]);linked=true}`;
    const p = await open('/open/', state, { wallet, init: { arg: [a, b], fn: list => { window.calls = []; window.said = []; addEventListener('DOMContentLoaded', () => new MutationObserver(() => window.said.push(document.getElementById('msg').textContent)).observe(document.getElementById('msg'), { childList: true, characterData: true, subtree: true })); window.injectedWeb3 = { 'portaldot-wallet': { enable: async () => ({ accounts: { get: async () => [{ address: list[1], name: 'Other' }, { address: list[0], name: 'Main' }] }, signer: {} }) } }; } } });
    await p.waitForSelector('.hand'); await p.locator('.option').nth(3).click(); await p.getByRole('button', { name: 'Answer with Portaldot Wallet' }).click(); await p.getByRole('button', { name: /Main/ }).click();
    await p.waitForFunction(() => window.calls.some(c => c[0] === 'answer')); const calls = await p.evaluate(() => window.calls);
    ok('Portaldot Wallet: names the answer before signing', (await p.evaluate(() => window.said)).some(t => /You are answering "Nothing, it was easy"/.test(t))); ok('Portaldot Wallet: links the account once, then answers', calls.map(c => c[0]).join() === 'prepare,link,prepare,answer', calls.map(c => c[0]).join());
    ok('Portaldot Wallet: chosen account, contract and data are right', calls[2][1] === a && calls[2][2] === C.ss58ToEvm(a) && calls[2][3] === K && calls[2][4] === C.answerCalldata(3, 4)); ok('Portaldot Wallet: no errors', !p.errors.length, p.errors.join(' | ')); await p.context().close();
  },
};
await Promise.all(Object.entries(tests).map(async ([n, f]) => { try { await f(); } catch (e) { ok(`${n} finished`, false, String(e.message).slice(0, 300)); } }));
await browser.close(); srv.close(); console.log(bad ? `${bad} FAILED` : 'all browser checks passed', today); process.exit(bad ? 1 : 0);
