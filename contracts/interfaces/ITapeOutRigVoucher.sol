// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @notice Read-only subset of TapeOut's Rig Voucher contract on X Layer.
/// @dev A voucher token is the X Layer representation of a TapeOut miner credential.
interface ITapeOutRigVoucher {
    function ownerOf(uint256 tokenId) external view returns (address);

    function rigs(
        uint256 tokenId
    ) external view returns (address sourceCircuits, uint64 syncedAt, uint256 sourceCircuitId, uint256 power);

    function marksOf(uint256 tokenId) external view returns (uint256);

    function powerHeld(address account) external view returns (uint256);

    function totalPower() external view returns (uint256);

    function bem() external view returns (address);
}
