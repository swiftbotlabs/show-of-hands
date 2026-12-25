#!/usr/bin/env node
// Builds dist/: node scripts/build.mjs [--net mainnet|testnet] [--contract 0x..] [--launch 2026-12-30 --block n] [--closed] [--out dir]
// Without --contract it uses deployments/<net>.json when that exists; without either, the page is built closed.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NETS } from '../src/core.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), args = process.argv.slice(2);
const opt = n => { const i = args.indexOf(n); if (i < 0) return null; const v = args[i + 1]; if (!v || v.startsWith('--')) throw new Error(`${n} needs a value`); return v; };
const net = opt('--net') || 'mainnet', N = NETS[net], OUT = opt('--out') || join(ROOT, 'dist');
if (!N) throw new Error(`unknown net ${net}`);
const file = join(ROOT, 'deployments', `${net}.json`), rec = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
const closed = args.includes('--closed'), contract = closed ? '' : opt('--contract') || rec.address || '', launch = closed ? '' : opt('--launch') || rec.launch || '', block = closed ? '' : opt('--block') || rec.block || '';
if (contract && !/^0x[0-9a-fA-F]{40}$/.test(contract)) throw new Error('bad contract address');
if (contract && !(/^\d{4}-\d{2}-\d{2}$/.test(launch) && Number(block) > 0)) throw new Error('a contract needs --launch YYYY-MM-DD and --block');
const ESBUILD = process.env.ESBUILD || (existsSync(join(ROOT, 'node_modules/.bin/esbuild')) ? join(ROOT, 'node_modules/.bin/esbuild') : 'esbuild');
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
cpSync(join(ROOT, 'public'), OUT, { recursive: true });
cpSync(join(ROOT, 'contracts/src/ShowOfHands.sol'), join(OUT, 'ShowOfHands.sol.txt'));
const html = readFileSync(join(ROOT, 'public/index.html'), 'utf8').replace('%CONNECT%', [N.api, N.ws, N.evmRpc].filter(Boolean).join(' ')).replace('%NET%', net).replace('%CONTRACT%', contract).replace('%LAUNCH%', launch && `${launch}T00:00:00Z`).replace('%BLOCK%', block);
if (/%[A-Z]+%/.test(html)) throw new Error('a placeholder is left in index.html');
writeFileSync(join(OUT, 'index.html'), html);
for (const [f, extra] of [['page', ['--external:./wallet.js']], ['wallet', []]]) {
  execFileSync(ESBUILD, [join(ROOT, 'src', `${f}.mjs`), '--bundle', '--minify', '--format=esm', '--platform=browser', '--target=es2022', '--legal-comments=none', `--outfile=${join(OUT, `${f}.js`)}`, ...extra], { stdio: ['ignore', 'ignore', 'inherit'] });
  console.log(`${f}.js ${(statSync(join(OUT, `${f}.js`)).size / 1024).toFixed(0)} KB`);
}
console.log(`${net}, contract ${contract || 'none (closed)'}, launch ${launch || '-'}`);
