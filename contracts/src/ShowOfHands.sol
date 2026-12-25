// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title ShowOfHands
/// @notice One question a day for Portaldot wallets. Each answer is a transaction signed by the wallet that gives it.
/// @dev `total` is created at deployment, so an answer rewrites an existing slot and locks no deposit for its sender.
///      Answering takes no money, there is no owner and nothing can be changed. Only a wallet that signs its own transaction
///      can answer, not another contract. One answer per wallet is not enforced: readers count the first one and ignore the rest.
contract ShowOfHands {
    uint256 public total = 1; // starts at 1 so the slot exists; answers given = total - 1

    event Answer(address indexed who, uint32 indexed question, uint8 choice);

    error BadAnswer();
    error NotAWallet();

    function answer(uint32 question, uint8 choice) external {
        if (msg.sender != tx.origin) revert NotAWallet();
        if (question == 0 || choice == 0 || choice > 4) revert BadAnswer();
        unchecked { ++total; }
        emit Answer(msg.sender, question, choice);
    }
}
