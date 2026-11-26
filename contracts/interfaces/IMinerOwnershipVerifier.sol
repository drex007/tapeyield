// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @notice Adapter interface between TapeYield and the canonical TapeOut miner registry.
/// @dev A production adapter must translate TapeOut's credential identifier into bytes32.
interface IMinerOwnershipVerifier {
    function isMinerOwner(address account, bytes32 minerId) external view returns (bool);
}
