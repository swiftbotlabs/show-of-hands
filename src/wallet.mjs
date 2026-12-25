// Signing through a Polkadot-style wallet (Portaldot Wallet and others that fill window.injectedWeb3). Loaded only when a
// visitor signs with such a wallet, because the chain library is large. The page never sees a key. The storage deposit limit
// is 0, so an answer can never lock POT: if it would, the network refuses it.
import { ApiPromise, WsProvider } from '@polkadot/api';
import { ss58ToId } from './core.mjs';

const isEvmMade = a => ss58ToId(a).slice(20).every(b => b === 0xee);

let ready = null;
function connect(ws) {
  if (ready) return ready;
  const provider = new WsProvider(ws, 2_500, {}, 40_000);
  let timer;
  ready = Promise.race([
    ApiPromise.create({ provider, noInitWarn: true, throwOnConnect: true }),
    new Promise((_, no) => { timer = setTimeout(() => no(new Error('the Portaldot node did not answer, try again in a minute')), 45_000); }),
  ]).catch(e => { ready = null; provider.disconnect().catch(() => {}); throw e; }).finally(() => clearTimeout(timer));
  return ready;
}

/** Dry run on the node for the weight, then the fee for this account. */
export async function prepare(ws, account, evm, contract, data) {
  const api = await connect(ws);
  // An account has to be linked once (mapAccount) before it can call a contract. The dry run does not show this, so look it up.
  // Accounts made from an EVM address are always linked.
  const linked = isEvmMade(account) || (await api.query.revive.originalAccount(evm)).isSome;
  if (!linked) return { linked, tx: api.tx.revive.mapAccount(), fee: (await api.tx.revive.mapAccount().paymentInfo(account)).partialFee.toBigInt() };
  const dry = await api.call.reviveApi.call(account, contract, 0, null, 0, data);
  if (dry.result.isErr) throw new Error(`the node refused the dry run: ${dry.result.asErr.toString()}`);
  if (Number(dry.result.asOk.flags.bits ?? dry.result.asOk.flags) !== 0) throw new Error('the contract refused this answer');
  const w = dry.weightRequired, up = v => (v.toBigInt() * 12n) / 10n;
  const tx = api.tx.revive.call(contract, 0, { refTime: up(w.refTime), proofSize: up(w.proofSize) }, 0, data);
  const [info, state] = await Promise.all([tx.paymentInfo(account), api.query.system.account(account)]);
  return { fee: info.partialFee.toBigInt(), free: state.data.free.toBigInt(), minimum: api.consts.balances.existentialDeposit.toBigInt(), linked, tx };
}

/** An error after the wallet signed: the fee may be spent, so the page must not call it a cancel. */
export class AfterSend extends Error { sent = true; }

/** Asks the wallet to sign, sends, and resolves when the answer is in a block. */
export function send(prepared, account, signer) {
  return new Promise((resolve, reject) => {
    let unsub = null, timer = null;
    const fail = m => { clearTimeout(timer); unsub?.(); reject(new AfterSend(m)); };
    prepared.tx.signAndSend(account, { signer }, r => {
      timer ??= setTimeout(() => fail('no block after two minutes. Look at the transaction in your wallet before you try again'), 120_000);
      if (r.dispatchError) return fail('the transaction ran but failed, so nothing was counted. The network keeps the fee');
      if (r.isError) return fail('the network dropped the transaction, so nothing was counted');
      if (r.status.isInBlock || r.status.isFinalized) { clearTimeout(timer); unsub?.(); resolve(r.txHash.toHex()); }
    }).then(u => { unsub = u; }, reject);
  });
}
