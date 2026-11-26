// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IMinerOwnershipVerifier} from "../interfaces/IMinerOwnershipVerifier.sol";

contract MockMinerOwnershipVerifier is IMinerOwnershipVerifier {
    mapping(bytes32 minerId => address owner) public minerOwners;

    function setMinerOwner(bytes32 minerId, address owner) external {
        minerOwners[minerId] = owner;
    }

    function isMinerOwner(address account, bytes32 minerId) external view returns (bool) {
        return minerOwners[minerId] == account;
    }
}
