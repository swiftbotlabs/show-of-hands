#!/usr/bin/env node
// One answer from a Portaldot account, with the same code the page uses. Without --send it only shows the fee.
//   node scripts/answer.mjs --net testnet|mainnet --keys <0600 env file> --question 1 --choice 2 [--send]
// The file needs PORTALDOT_SUB_MNEMONIC. Our own answers are tests and never count towards any number we report.
import { readFileSync } from 'node:fs';
import { Keyring } from '@polkadot/keyring';
import { cryptoWaitReady } from '@polkadot/util-crypto';
import { NETS, answerCalldata, ss58ToEvm } from '../src/core.mjs';
import { prepare } from '../src/wallet.mjs';
import { args, key, opt } from './keys.mjs';

const net = opt('--net'), N = NETS[net], rec = JSON.parse(readFileSync(new URL(`../deployments/${net}.json`, import.meta.url), 'utf8'));
await cryptoWaitReady();
const pair = new Keyring({ type: 'sr25519', ss58Format: 42 }).addFromUri(key(opt('--keys'), 'PORTALDOT_SUB_MNEMONIC')), me = pair.address, evm = ss58ToEvm(me);
const said = (() => { try { return key(opt('--keys'), 'PORTALDOT_SUB_ADDRESS'); } catch { return null; } })();
if (said && said !== me) throw new Error(`the phrase gives ${me}, but the file says ${said}`);
const data = answerCalldata(Number(opt('--question')), Number(opt('--choice'))), pot = v => (Number(v) / 1e14).toFixed(4);
const p = await prepare(N.ws, me, evm, rec.address, data);
console.log(`${me} (${evm}) linked: ${p.linked}, fee ${pot(p.fee)} POT${p.linked ? `, holds ${pot(p.free)}` : ''}`);
if (args.includes('--send')) {
  const tx = q => new Promise((ok, no) => q.tx.signAndSend(pair, r => { if (r.dispatchError) no(new Error(r.dispatchError.toString())); else if (r.isError) no(new Error('the network dropped the transaction')); else if (r.status.isInBlock) ok(r.txHash.toHex()); }).catch(no));
  let q = p; if (!p.linked) { console.log('linked in', await tx(p)); q = await prepare(N.ws, me, evm, rec.address, data); }
  console.log('answered in', await tx(q)); const after = await prepare(N.ws, me, evm, rec.address, data); console.log(`really paid ${pot(q.free - after.free)} POT`);
}
process.exit(0);
