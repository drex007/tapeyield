// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {TapeOutRigAdapter} from "../contracts/TapeOutRigAdapter.sol";
import {MockTapeOutRigVoucher} from "../contracts/mocks/MockTapeOutRigVoucher.sol";

contract EmptyVoucher {}

contract TapeOutRigAdapterTest {
    uint256 private constant VOUCHER_ID = 12_400;
    address private constant VOUCHER_OWNER = address(0xA11CE);
    address private constant NEW_OWNER = address(0xB0B);
    address private constant SOURCE_CIRCUITS = address(0xC1AC017);
    address private constant BEM = address(0xBEE);
    uint64 private constant SYNCED_AT = 1_791_000_000;
    uint256 private constant POWER = 42;
    uint256 private constant MARKS = 9;

    MockTapeOutRigVoucher private voucher;
    TapeOutRigAdapter private adapter;

    function setUp() public {
        voucher = new MockTapeOutRigVoucher();
        adapter = new TapeOutRigAdapter(address(voucher));

        voucher.setRig(
            VOUCHER_ID,
            VOUCHER_OWNER,
            MockTapeOutRigVoucher.Rig({
                sourceCircuits: SOURCE_CIRCUITS,
                syncedAt: SYNCED_AT,
                sourceCircuitId: VOUCHER_ID,
                power: POWER,
                marks: MARKS
            })
        );
        voucher.setBem(BEM);
        voucher.setTotalPower(909);
        voucher.setPowerHeld(VOUCHER_OWNER, 84);
    }

    function testMinerIdRoundTripUsesVoucherTokenId() public view {
        bytes32 minerId = adapter.encodeMinerId(VOUCHER_ID);
        require(minerId == bytes32(VOUCHER_ID), "miner id encoding");
        require(adapter.decodeMinerId(minerId) == VOUCHER_ID, "miner id decoding");
    }

    function testCanonicalOwnerIsVerified() public view {
        bytes32 minerId = adapter.encodeMinerId(VOUCHER_ID);
        require(adapter.isMinerOwner(VOUCHER_OWNER, minerId), "owner should verify");
        require(!adapter.isMinerOwner(NEW_OWNER, minerId), "non-owner should not verify");
        require(!adapter.isMinerOwner(address(0), minerId), "zero account should not verify");
    }

    function testMinerDataReturnsCanonicalRawFields() public view {
        TapeOutRigAdapter.MinerData memory data = adapter.getMinerData(
            adapter.encodeMinerId(VOUCHER_ID)
        );

        require(data.voucherId == VOUCHER_ID, "voucher id");
        require(data.owner == VOUCHER_OWNER, "owner");
        require(data.sourceCircuits == SOURCE_CIRCUITS, "source circuits");
        require(data.syncedAt == SYNCED_AT, "sync timestamp");
        require(data.sourceCircuitId == VOUCHER_ID, "source circuit id");
        require(data.power == POWER, "power");
        require(data.marks == MARKS, "marks");
        require(data.rewardToken == BEM, "reward token");
        require(data.exists, "voucher exists");
        require(data.credentialDataAvailable, "credential data available");
        require(data.marksAvailable, "marks available");
        require(data.rewardTokenAvailable, "reward token available");
        require(data.verified, "credential verified");
    }

    function testUnsupportedDerivedMetricsAreExplicitlyUnavailable() public view {
        TapeOutRigAdapter.MinerData memory data = adapter.getMinerData(
            adapter.encodeMinerId(VOUCHER_ID)
        );

        require(!data.efficiencyAvailable, "efficiency must be unavailable");
        require(data.efficiency == 0, "unavailable efficiency value");
        require(!data.claimableRewardsAvailable, "claimable rewards must be unavailable");
        require(data.claimableRewards == 0, "unavailable reward value");
    }

    function testOwnershipChangesAreReadImmediately() public {
        bytes32 minerId = adapter.encodeMinerId(VOUCHER_ID);
        voucher.transferRig(VOUCHER_ID, NEW_OWNER);

        require(!adapter.isMinerOwner(VOUCHER_OWNER, minerId), "former owner rejected");
        require(adapter.isMinerOwner(NEW_OWNER, minerId), "new owner accepted");
    }

    function testMissingVoucherReturnsAnExplicitEmptyRecord() public view {
        uint256 missingId = VOUCHER_ID + 1;
        bytes32 minerId = adapter.encodeMinerId(missingId);
        TapeOutRigAdapter.MinerData memory data = adapter.getMinerData(minerId);

        require(!adapter.isMinerOwner(VOUCHER_OWNER, minerId), "missing owner rejected");
        require(data.voucherId == missingId, "requested id retained");
        require(!data.exists, "missing voucher");
        require(!data.credentialDataAvailable, "no credential data");
        require(!data.verified, "missing voucher unverified");
    }

    function testAggregatePowerReads() public view {
        (bool totalAvailable, uint256 totalPower) = adapter.getTotalPower();
        (bool accountAvailable, uint256 accountPower) = adapter.getAccountPower(VOUCHER_OWNER);
        (bool zeroAvailable, uint256 zeroPower) = adapter.getAccountPower(address(0));

        require(totalAvailable && totalPower == 909, "total power");
        require(accountAvailable && accountPower == 84, "account power");
        require(!zeroAvailable && zeroPower == 0, "zero account unavailable");
    }

    function testUpstreamFailureDoesNotBreakOwnershipReads() public {
        voucher.setCallsRevert(true);
        bytes32 minerId = adapter.encodeMinerId(VOUCHER_ID);

        require(!adapter.isMinerOwner(VOUCHER_OWNER, minerId), "failed owner call rejected");

        TapeOutRigAdapter.MinerData memory data = adapter.getMinerData(minerId);
        require(!data.exists, "failed voucher read marked unavailable");

        (bool available, uint256 power) = adapter.getTotalPower();
        require(!available && power == 0, "failed total power marked unavailable");
    }

    function testMalformedUpstreamReturnDataIsRejected() public {
        TapeOutRigAdapter malformedAdapter = new TapeOutRigAdapter(address(new EmptyVoucher()));
        bytes32 minerId = malformedAdapter.encodeMinerId(VOUCHER_ID);

        require(!malformedAdapter.isMinerOwner(VOUCHER_OWNER, minerId), "empty return rejected");
        TapeOutRigAdapter.MinerData memory data = malformedAdapter.getMinerData(minerId);
        require(!data.exists, "malformed record unavailable");
    }

    function testZeroVoucherAddressIsRejected() public {
        (bool success,) = address(this).call(
            abi.encodeWithSelector(this.deployAdapter.selector, address(0))
        );
        require(!success, "zero voucher address must revert");
    }

    function deployAdapter(address voucherAddress) external returns (TapeOutRigAdapter) {
        return new TapeOutRigAdapter(voucherAddress);
    }
}
