#!/usr/bin/env node
// The cross-chain example: shows how Show of Hands tells whether a wallet came in from BSC over iBridge. Read-only.
//   node scripts/bridge-example.mjs [account]      default: our own trip of 16 December 2026
import { NETS, fetchDeliveries, fmtPot } from '../src/core.mjs';
const account = process.argv[2] || '5Fk9m8YXKTMbpdbkYeL5MtPRhtxe5ZwkJWu5SRmqTNFYCMe1', d = await fetchDeliveries(NETS.mainnet, account, 0);
console.log(d.length ? `${account} came in over iBridge ${d.length} time${d.length > 1 ? 's' : ''}:` : `${account} never got POT from iBridge.`);
for (const x of d) console.log(`  block ${x.block}, ${new Date(x.ms).toISOString()}, ${fmtPot(x.pot)} POT`);
