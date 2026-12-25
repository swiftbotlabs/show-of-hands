// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {ShowOfHands} from "../src/ShowOfHands.sol";

contract ShowOfHandsTest is Test {
    event Answer(address indexed who, uint32 indexed question, uint8 choice);

    ShowOfHands s = new ShowOfHands();

    function testFuzz_recordsTheCaller(address who, uint32 question, uint8 choice) public {
        question = uint32(bound(question, 1, type(uint32).max));
        choice = uint8(bound(choice, 1, 4));
        vm.expectEmit(true, true, false, true, address(s));
        emit Answer(who, question, choice);
        vm.prank(who, who);
        s.answer(question, choice);
        assertEq(s.total(), 2);
    }

    function test_refusesOtherContracts() public {
        vm.expectRevert(ShowOfHands.NotAWallet.selector);
        s.answer(1, 1); // the test contract is not the signer
    }

    function testFuzz_refusesBadChoice(uint8 choice) public {
        vm.assume(choice == 0 || choice > 4);
        vm.prank(tx.origin, tx.origin);
        vm.expectRevert(ShowOfHands.BadAnswer.selector);
        s.answer(1, choice);
    }

    function test_refusesQuestionZero() public {
        vm.prank(tx.origin, tx.origin);
        vm.expectRevert(ShowOfHands.BadAnswer.selector);
        s.answer(0, 1);
    }

    /// An answer rewrites the one slot made at deployment. A new slot would lock a deposit of the visitor on Portaldot.
    function test_neverCreatesAStorageSlot() public {
        bytes32 slot0;
        assertEq(uint256(vm.load(address(s), slot0)), 1);
        vm.record();
        for (uint32 q = 1; q <= 5; ++q) {
            vm.prank(address(uint160(q)), address(uint160(q)));
            s.answer(q, 1);
        }
        (, bytes32[] memory writes) = vm.accesses(address(s));
        assertEq(writes.length, 5);
        for (uint256 i; i < writes.length; ++i) assertEq(writes[i], slot0);
        assertEq(s.total(), 6);
    }

    function test_answeringTakesNoMoney() public {
        vm.deal(tx.origin, 2 ether);
        vm.startPrank(tx.origin, tx.origin);
        (bool a,) = address(s).call{value: 1}(abi.encodeCall(s.answer, (1, 1)));
        (bool b,) = address(s).call{value: 1}("");
        assertFalse(a);
        assertFalse(b);
        assertEq(address(s).balance, 0);
    }
}
