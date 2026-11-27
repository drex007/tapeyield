// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IMinerOwnershipVerifier} from "./interfaces/IMinerOwnershipVerifier.sol";
import {ITapeOutRigVoucher} from "./interfaces/ITapeOutRigVoucher.sol";

/// @title TapeOut Rig Adapter
/// @notice Maps TapeYield miner IDs to canonical TapeOut Rig Voucher tokens on X Layer.
/// @dev A TapeYield miner ID is the voucher token ID left-padded to bytes32.
contract TapeOutRigAdapter is IMinerOwnershipVerifier {
    struct MinerData {
        uint256 voucherId;
        address owner;
        address sourceCircuits;
        uint64 syncedAt;
        uint256 sourceCircuitId;
        uint256 power;
        uint256 marks;
        address rewardToken;
        bool exists;
        bool credentialDataAvailable;
        bool marksAvailable;
        bool rewardTokenAvailable;
        bool verified;
        bool efficiencyAvailable;
        uint256 efficiency;
        bool claimableRewardsAvailable;
        uint256 claimableRewards;
    }

    address public immutable rigVoucher;

    error ZeroAddress();

    constructor(address rigVoucher_) {
        if (rigVoucher_ == address(0)) revert ZeroAddress();
        rigVoucher = rigVoucher_;
    }

    /// @notice Convert an X Layer Rig Voucher token ID into TapeYield's miner ID format.
    function encodeMinerId(uint256 voucherId) public pure returns (bytes32) {
        return bytes32(voucherId);
    }

    /// @notice Recover an X Layer Rig Voucher token ID from a TapeYield miner ID.
    function decodeMinerId(bytes32 minerId) public pure returns (uint256) {
        return uint256(minerId);
    }

    /// @inheritdoc IMinerOwnershipVerifier
    /// @dev Returns false rather than reverting if the voucher does not exist or its proxy call fails.
    function isMinerOwner(address account, bytes32 minerId) external view returns (bool) {
        if (account == address(0)) return false;

        (bool available, address voucherOwner) = _readAddress(
            abi.encodeCall(ITapeOutRigVoucher.ownerOf, (decodeMinerId(minerId)))
        );
        return available && voucherOwner == account;
    }

    /// @notice Read the canonical data currently exposed for a TapeOut miner credential.
    /// @dev Unavailable derived metrics are explicit: their value is zero and availability is false.
    function getMinerData(bytes32 minerId) external view returns (MinerData memory data) {
        data.voucherId = decodeMinerId(minerId);

        (data.exists, data.owner) = _readAddress(
            abi.encodeCall(ITapeOutRigVoucher.ownerOf, (data.voucherId))
        );
        data.exists = data.exists && data.owner != address(0);
        if (!data.exists) return data;

        (
            data.credentialDataAvailable,
            data.sourceCircuits,
            data.syncedAt,
            data.sourceCircuitId,
            data.power
        ) = _readRig(data.voucherId);

        (data.marksAvailable, data.marks) = _readUint(
            abi.encodeCall(ITapeOutRigVoucher.marksOf, (data.voucherId))
        );
        (data.rewardTokenAvailable, data.rewardToken) = _readAddress(
            abi.encodeCall(ITapeOutRigVoucher.bem, ())
        );

        // "Verified" means the canonical voucher has readable, synchronized source-circuit data.
        data.verified =
            data.credentialDataAvailable &&
            data.sourceCircuits != address(0) &&
            data.syncedAt != 0;

        // The canonical voucher does not expose official efficiency or claimable-reward views.
        data.efficiencyAvailable = false;
        data.claimableRewardsAvailable = false;
    }

    /// @notice Read the aggregate power represented by all X Layer Rig Vouchers.
    function getTotalPower() external view returns (bool available, uint256 power) {
        return _readUint(abi.encodeCall(ITapeOutRigVoucher.totalPower, ()));
    }

    /// @notice Read the aggregate voucher power held by an account.
    function getAccountPower(address account) external view returns (bool available, uint256 power) {
        if (account == address(0)) return (false, 0);
        return _readUint(abi.encodeCall(ITapeOutRigVoucher.powerHeld, (account)));
    }

    function _readRig(
        uint256 voucherId
    ) private view returns (bool, address, uint64, uint256, uint256) {
        (bool success, bytes memory result) = rigVoucher.staticcall(
            abi.encodeCall(ITapeOutRigVoucher.rigs, (voucherId))
        );
        if (!success || result.length != 128) return (false, address(0), 0, 0, 0);

        uint256 sourceCircuitsWord;
        uint256 syncedAtWord;
        uint256 sourceCircuitId;
        uint256 power;
        assembly ("memory-safe") {
            sourceCircuitsWord := mload(add(result, 0x20))
            syncedAtWord := mload(add(result, 0x40))
            sourceCircuitId := mload(add(result, 0x60))
            power := mload(add(result, 0x80))
        }

        if (sourceCircuitsWord > type(uint160).max || syncedAtWord > type(uint64).max) {
            return (false, address(0), 0, 0, 0);
        }

        return (
            true,
            address(uint160(sourceCircuitsWord)),
            uint64(syncedAtWord),
            sourceCircuitId,
            power
        );
    }

    function _readAddress(
        bytes memory callData
    ) private view returns (bool available, address value) {
        (bool success, bytes memory result) = rigVoucher.staticcall(callData);
        if (!success || result.length != 32) return (false, address(0));

        uint256 word;
        assembly ("memory-safe") {
            word := mload(add(result, 0x20))
        }
        if (word > type(uint160).max) return (false, address(0));
        return (true, address(uint160(word)));
    }

    function _readUint(
        bytes memory callData
    ) private view returns (bool available, uint256 value) {
        (bool success, bytes memory result) = rigVoucher.staticcall(callData);
        if (!success || result.length != 32) return (false, 0);

        assembly ("memory-safe") {
            value := mload(add(result, 0x20))
        }
        return (true, value);
    }
}
