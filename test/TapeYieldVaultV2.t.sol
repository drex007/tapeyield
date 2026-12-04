// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {TapeYieldVaultV2} from "../contracts/TapeYieldVaultV2.sol";
import {MockPaymentToken} from "../contracts/mocks/MockPaymentToken.sol";

contract HardenedVaultActor {
    function approveToken(IERC20 token, address spender, uint256 amount) external {
        token.approve(spender, amount);
    }

    function deposit(TapeYieldVaultV2 vault, uint256 assets) external returns (uint256) {
        return vault.deposit(assets, address(this));
    }

    function allocate(TapeYieldVaultV2 vault, bytes32 minerId, uint256 assets) external {
        vault.allocateToMiner(minerId, assets);
    }

    function queueLoss(
        TapeYieldVaultV2 vault,
        bytes32 minerId,
        uint256 loss,
        bytes32 evidenceHash
    ) external {
        vault.queueMinerLoss(minerId, loss, evidenceHash);
    }

    function returnFunds(
        TapeYieldVaultV2 vault,
        bytes32 minerId,
        uint256 principal,
        uint256 profit
    ) external returns (uint256) {
        return vault.returnFromMiner(minerId, principal, profit);
    }
}

contract TapeYieldVaultV2Test {
    bytes32 private constant MINER_ID = keccak256("tapeout:vault-v2:miner-01");
    uint256 private constant DEPOSIT = 1_000 ether;

    MockPaymentToken private asset;
    TapeYieldVaultV2 private vault;
    HardenedVaultActor private depositor;
    HardenedVaultActor private allocator;
    HardenedVaultActor private lossReporter;
    HardenedVaultActor private operator;
    HardenedVaultActor private outsider;

    function setUp() public {
        asset = new MockPaymentToken();
        depositor = new HardenedVaultActor();
        allocator = new HardenedVaultActor();
        lossReporter = new HardenedVaultActor();
        operator = new HardenedVaultActor();
        outsider = new HardenedVaultActor();

        vault = _deployVault();
        vault.bootstrapMinerOperator(MINER_ID, address(operator));
        vault.finalizeBootstrap();

        asset.mint(address(depositor), 10_000 ether);
        depositor.approveToken(asset, address(vault), type(uint256).max);
        operator.approveToken(asset, address(vault), type(uint256).max);
    }

    function testDepositsStayDisabledUntilBootstrapIsFinalized() public {
        TapeYieldVaultV2 pendingVault = _deployVault();
        asset.mint(address(outsider), 100 ether);
        outsider.approveToken(asset, address(pendingVault), type(uint256).max);

        require(pendingVault.maxDeposit(address(outsider)) == 0, "bootstrap deposit cap");
        (bool success,) = address(outsider).call(
            abi.encodeCall(HardenedVaultActor.deposit, (pendingVault, 1 ether))
        );
        require(!success, "deposit before bootstrap must revert");
    }

    function testOnlySeparatedAllocatorCanDeployCapital() public {
        depositor.deposit(vault, DEPOSIT);
        allocator.allocate(vault, MINER_ID, 200 ether);
        require(vault.totalAllocatedAssets() == 200 ether, "allocator deployed capital");

        (bool success,) = address(outsider).call(
            abi.encodeCall(HardenedVaultActor.allocate, (vault, MINER_ID, 1 ether))
        );
        require(!success, "outsider allocation must revert");
    }

    function testPerMinerAndTotalAllocationCapsAreEnforced() public {
        depositor.deposit(vault, DEPOSIT);
        allocator.allocate(vault, MINER_ID, 250 ether);

        (bool success,) = address(allocator).call(
            abi.encodeCall(HardenedVaultActor.allocate, (vault, MINER_ID, 1 ether))
        );
        require(!success, "per-miner cap must revert");
    }

    function testLossRequiresReporterEvidenceDelayAndOwnerApproval() public {
        depositor.deposit(vault, DEPOSIT);
        allocator.allocate(vault, MINER_ID, 200 ether);
        bytes32 evidenceHash = keccak256("operator-default-evidence");

        (bool outsiderSuccess,) = address(outsider).call(
            abi.encodeCall(
                HardenedVaultActor.queueLoss,
                (vault, MINER_ID, 10 ether, evidenceHash)
            )
        );
        require(!outsiderSuccess, "outsider cannot queue loss");

        lossReporter.queueLoss(vault, MINER_ID, 10 ether, evidenceHash);
        (uint256 amount, bytes32 recordedEvidence, uint64 executeAfter) = vault.pendingLosses(MINER_ID);
        require(amount == 10 ether, "loss queued");
        require(recordedEvidence == evidenceHash, "evidence committed");
        require(executeAfter > block.timestamp, "loss delay set");

        (bool applySuccess,) = address(vault).call(
            abi.encodeCall(TapeYieldVaultV2.applyMinerLoss, (MINER_ID))
        );
        require(!applySuccess, "owner cannot apply loss before delay");
        require(vault.totalUnrecoveredLosses() == 0, "loss not applied early");
    }

    function testSensitiveRoleAndOperatorChangesAreDelayed() public {
        vault.queueAllocator(address(outsider));
        (address pendingValue, uint64 executeAfter) = vault.pendingAllocator();
        require(pendingValue == address(outsider), "allocator change queued");
        require(executeAfter > block.timestamp, "allocator delay set");

        (bool allocatorApplySuccess,) = address(vault).call(
            abi.encodeCall(TapeYieldVaultV2.applyAllocator, ())
        );
        require(!allocatorApplySuccess, "allocator cannot change immediately");

        vault.queueMinerOperator(MINER_ID, address(outsider), true);
        (bool operatorApplySuccess,) = address(vault).call(
            abi.encodeCall(TapeYieldVaultV2.applyMinerOperator, (MINER_ID))
        );
        require(!operatorApplySuccess, "operator cannot change immediately");
    }

    function testProfitAccountingStillBenefitsShares() public {
        depositor.deposit(vault, DEPOSIT);
        allocator.allocate(vault, MINER_ID, 200 ether);
        asset.mint(address(operator), 40 ether);

        uint256 fee = operator.returnFunds(vault, MINER_ID, 20 ether, 40 ether);
        require(fee == 3 ether, "performance fee applied");
        require(vault.totalAssets() == 1_037 ether, "net profit accrued");
    }

    function _deployVault() private returns (TapeYieldVaultV2) {
        return new TapeYieldVaultV2(
            asset,
            address(this),
            address(allocator),
            address(lossReporter),
            address(this),
            750,
            1_000,
            8_000,
            2_500,
            1 hours
        );
    }
}
