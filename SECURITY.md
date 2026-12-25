# Security

- **No server, no database, no keys.** The page is static files. It reads the public Portaldot explorer and node, and the visitor's own wallet signs.
- **Answering never sends POT to the contract.** `answer` is not payable, and there is no owner, no upgrade and no way to stop it. Don't send POT to its address: anything that gets there by other means is lost.
- **Only a wallet can answer.** The contract refuses calls that come through another contract, so one transaction can't raise many hands.
- **An answer can't lock POT.** Through Portaldot Wallet the page sets the storage deposit limit to 0, so the network refuses a call that would lock anything.
- **Chain data is untrusted.** Names, addresses and events are written to the page as text, never as HTML. Answers to unknown questions or choices are ignored.
- **The count is of wallets, not people.** One person can own several wallets. Nothing here prevents that, and the page says so.
- **The explorer and the node are trusted for reading.** If they leave answers out or make some up, the count is wrong. If one of them doesn't answer, the page shows no new number. If a list is too long to read to its end, the page says "at least".
- The content security policy allows scripts from the page itself only, and connections only to the Portaldot explorer and node.

Found a problem? Write to the team on Telegram: @swiftbotlabs.
