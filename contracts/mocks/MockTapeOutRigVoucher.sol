// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ITapeOutRigVoucher} from "../interfaces/ITapeOutRigVoucher.sol";

contract MockTapeOutRigVoucher is ITapeOutRigVoucher {
    struct Rig {
        address sourceCircuits;
        uint64 syncedAt;
        uint256 sourceCircuitId;
        uint256 power;
        uint256 marks;
    }

    mapping(uint256 voucherId => address owner) private _owners;
    mapping(uint256 voucherId => Rig rig) private _rigs;
    mapping(address account => uint256 power) private _powerHeld;

    uint256 private _totalPower;
    address private _bem;
    bool public callsRevert;

    function setRig(uint256 voucherId, address owner, Rig calldata rig) external {
        _owners[voucherId] = owner;
        _rigs[voucherId] = rig;
    }

    function transferRig(uint256 voucherId, address newOwner) external {
        _owners[voucherId] = newOwner;
    }

    function setPowerHeld(address account, uint256 power) external {
        _powerHeld[account] = power;
    }

    function setTotalPower(uint256 power) external {
        _totalPower = power;
    }

    function setBem(address bem_) external {
        _bem = bem_;
    }

    function setCallsRevert(bool value) external {
        callsRevert = value;
    }

    function ownerOf(uint256 tokenId) external view returns (address) {
        _checkCall();
        address owner = _owners[tokenId];
        require(owner != address(0), "nonexistent voucher");
        return owner;
    }

    function rigs(
        uint256 tokenId
    ) external view returns (address, uint64, uint256, uint256) {
        _checkCall();
        Rig memory rig = _rigs[tokenId];
        return (rig.sourceCircuits, rig.syncedAt, rig.sourceCircuitId, rig.power);
    }

    function marksOf(uint256 tokenId) external view returns (uint256) {
        _checkCall();
        return _rigs[tokenId].marks;
    }

    function powerHeld(address account) external view returns (uint256) {
        _checkCall();
        return _powerHeld[account];
    }

    function totalPower() external view returns (uint256) {
        _checkCall();
        return _totalPower;
    }

    function bem() external view returns (address) {
        _checkCall();
        return _bem;
    }

    function _checkCall() private view {
        require(!callsRevert, "mock call failed");
    }
}
