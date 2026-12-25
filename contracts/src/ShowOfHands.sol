// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title ShowOfHands
/// @notice One question a day for Portaldot wallets. Each answer is a transaction signed by the wallet that gives it.
/// @dev `total` is created at deployment, so an answer rewrites an existing slot and locks no deposit for its sender.
///      Holds no funds, has no owner and cannot be changed. The contract does not enforce one answer per wallet: readers
///      count the first answer of a wallet to a question and ignore later ones.
contract ShowOfHands {
    uint256 public total = 1; // starts at 1 so the slot exists; answers given = total - 1

    event Answer(address indexed who, uint32 indexed question, uint8 choice);

    error BadAnswer();

    function answer(uint32 question, uint8 choice) external {
        if (question == 0 || choice == 0 || choice > 4) revert BadAnswer();
        unchecked { ++total; }
        emit Answer(msg.sender, question, choice);
    }
}
