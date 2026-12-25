#!/usr/bin/env node
// Deploys ShowOfHands once. Without --send it only reads the chain and prints the plan.
//   node scripts/deploy.mjs --net mainnet|testnet --keys <0600 env file> --launch YYYY-MM-DD [--rpc url] [--send]
// The file needs PORTALDOT_EVM_DEPLOYER_KEY. The testnet has no public Ethereum RPC, so pass --rpc of a local bridge.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FetchRequest, JsonRpcProvider, Wallet, formatUnits, getCreateAddress, keccak256 } from 'ethers';
import { NETS } from '../src/core.mjs';
import { args, key, opt } from './keys.mjs';

const net = opt('--net'), N = NETS[net], launch = opt('--launch'), root = fileURLToPath(new URL('..', import.meta.url));
if (!N || !/^\d{4}-\d{2}-\d{2}$/.test(launch || '')) { console.error('usage: deploy.mjs --net mainnet|testnet --keys <file> --launch YYYY-MM-DD [--rpc url] [--send]'); process.exit(2); }
const out = `${root}deployments/${net}.json`; const pending = `${out}.pending`;
for (const f of [out, pending]) if (existsSync(f)) { console.error(`${f} exists, so a deploy was already sent. Check it on the explorer before anything else:\n${readFileSync(f, 'utf8')}`); process.exit(2); }
const art = JSON.parse(readFileSync(`${root}contracts/out/ShowOfHands.sol/ShowOfHands.json`, 'utf8')), data = art.bytecode.object;
const req = new FetchRequest(opt('--rpc', N.evmRpc)); req.timeout = 120_000;
const rpc = new JsonRpcProvider(req, N.chainId, { staticNetwork: true, batchMaxCount: 1 });
if (BigInt(await rpc.send('eth_chainId', [])) !== BigInt(N.chainId)) throw new Error('wrong chain');
const w = new Wallet(key(opt('--keys'), 'PORTALDOT_EVM_DEPLOYER_KEY'), rpc);
const gasPrice = BigInt(await rpc.send('eth_gasPrice', [])), gas = BigInt(await rpc.send('eth_estimateGas', [{ data }])), nonce = await rpc.getTransactionCount(w.address, 'latest'), have = await rpc.getBalance(w.address);
const pot = v => Number(formatUnits(v, 18)).toFixed(3), cost = gas * gasPrice, address = getCreateAddress({ from: w.address, nonce });
console.log(`${N.name}\ndeployer ${w.address} holds ${pot(have)} POT\ncost up to ${pot(cost)} POT, nearly all of it a deposit that never comes back\ncontract will be ${address}, day 0 is ${launch}`);
if (have < cost) { console.log(`STOP: ${pot(cost - have)} POT short`); process.exit(4); }
if (!args.includes('--send')) { console.log('Nothing was sent. Add --send to deploy.'); process.exit(0); }
const raw = await w.signTransaction({ data, type: 0, gasPrice, gasLimit: gas, nonce, chainId: N.chainId });
const hash = keccak256(raw); mkdirSync(`${root}deployments`, { recursive: true });
writeFileSync(pending, JSON.stringify({ address, transaction: hash, launch, sentAt: new Date().toISOString() }, null, 2) + '\n'); // before sending: a second run must stop here
await rpc.send('eth_sendRawTransaction', [raw]); console.log(`sent ${hash}`);
let rc = null; for (let i = 0; i < 60 && !rc; i++) { await new Promise(r => setTimeout(r, 3_000)); rc = await rpc.send('eth_getTransactionReceipt', [hash]).catch(() => null); }
if (!rc) throw new Error(`no block after three minutes. Look up ${hash} before trying again.`);
if (BigInt(rc.status) !== 1n) throw new Error(`transaction ${hash} failed`);
if ((await rpc.getCode(address)) !== art.deployedBytecode.object) throw new Error(`the code at ${address} is not ShowOfHands`);
writeFileSync(out, JSON.stringify({ contract: 'ShowOfHands', net, chainId: N.chainId, address, transaction: hash, block: Number(BigInt(rc.blockNumber)), launch, deployedAt: new Date().toISOString() }, null, 2) + '\n');
rmSync(pending);
console.log(`ShowOfHands ${address}, block ${Number(BigInt(rc.blockNumber))}, paid ${pot(have - await rpc.getBalance(w.address))} POT. Next: node scripts/build.mjs --net ${net}`);
