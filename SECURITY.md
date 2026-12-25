# Security

- **No server, no database, no keys.** The page is static files. It reads the public Portaldot explorer and node, and the visitor's own wallet signs.
- **The contract can't hold POT.** `answer` is not payable and there is no receive function. There is no owner, no upgrade and no way to stop it.
- **An answer can't lock POT.** Through Portaldot Wallet the page sets the storage deposit limit to 0, so the network refuses a call that would lock anything.
- **Chain data is untrusted.** Names, addresses and events are written to the page as text, never as HTML. Answers to unknown questions or choices are ignored.
- **The count is of wallets, not people.** One person can own several wallets. Nothing here prevents that, and the page says so.
- **The explorer is trusted for reading.** If it leaves out events, the count is too low. If it doesn't answer, or a list can't be read to its end, the page shows no number.
- The content security policy allows scripts from the page itself only, and connections only to the Portaldot explorer and node.

Found a problem? Write to the team on Telegram: @swiftbotlabs.
