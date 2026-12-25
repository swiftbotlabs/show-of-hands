# Show of Hands

One question a day for Portaldot wallets. You answer with one transaction from your own wallet, and anyone can recount the result.

- **Cost of an answer:** the network fee, about 0.02 POT. Nothing is locked, nothing is paid to us, and there is no prize.
- **Contract:** [`contracts/src/ShowOfHands.sol`](contracts/src/ShowOfHands.sol), The address is in `deployments/mainnet.json` once it is live.
- **Status:** rehearsed on the Portaldot V3 testnet ([`deployments/testnet.json`](deployments/testnet.json)), where an answer cost 0.0207 POT. Not on mainnet yet.

## How it works

1. The page shows today's question from [`src/questions.mjs`](src/questions.mjs).
2. You pick an answer and sign `answer(question, choice)` with Portaldot Wallet or MetaMask.
3. The contract adds one to a counter and emits `Answer(who, question, choice)`. It accepts a wallet that signs for itself, not another contract.
4. Every visitor's browser reads the answers and counts them: calls signed in Portaldot Wallet from the public explorer, the ones from MetaMask from the node's logs. Only a wallet's first answer to a question counts.

The counter is created when the contract is deployed. That matters on Portaldot: a call that creates a new storage slot locks 0.77 POT of the caller's money for good, but rewriting an existing slot locks nothing.

## Portaldot Wallet and iBridge

- **Portaldot Wallet:** [`src/wallet.mjs`](src/wallet.mjs) makes a dry run on the node, shows the fee, and sends `revive.call`. An account that has never used a contract is linked first with `revive.mapAccount`.
- **iBridge:** the page can show results from only those wallets that came in from BSC. It looks for a delivery from the bridge's payout account to the wallet that answered. Try it on a real trip:

```
node scripts/bridge-example.mjs
```

## Run it

```
npm ci
npm test                       # counting rules
cd contracts && forge install foundry-rs/forge-std && forge test
node scripts/build.mjs         # writes dist/
npm run test:browser           # needs Chrome: CHROME=/path/to/chrome
```

## Count the wallets yourself

```
node scripts/count.mjs
```

It leaves out our own wallets ([`own-wallets.json`](own-wallets.json)) and any wallet that got POT from them. It also lists groups of wallets that got their first POT from the same sender.

## Limits

- It counts wallets, not people.
- It depends on the public explorer for reading.
- This is a community app, not an official Portaldot vote.

MIT. By Swift Bot Labs. See [SECURITY.md](SECURITY.md).
