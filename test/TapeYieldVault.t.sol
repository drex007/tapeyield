// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {TapeYieldVault} from "../contracts/TapeYieldVault.sol";
import {MockPaymentToken} from "../contracts/mocks/MockPaymentToken.sol";

contract VaultActor {
    function approveToken(IERC20 token, address spender, uint256 amount) external {
        token.approve(spender, amount);
    }

    function deposit(
        TapeYieldVault vault,
        uint256 assets
    ) external returns (uint256 shares) {
        return vault.deposit(assets, address(this));
    }

    function withdraw(
        TapeYieldVault vault,
        uint256 assets
    ) external returns (uint256 shares) {
        return vault.withdraw(assets, address(this), address(this));
    }

    function returnFromMiner(
        TapeYieldVault vault,
        bytes32 minerId,
        uint256 principal,
        uint256 profit
    ) external returns (uint256 fee) {
        return vault.returnFromMiner(minerId, principal, profit);
    }
}

contract TapeYieldVaultTest {
    bytes32 private constant MINER_ID = keccak256("tapeout:circuit:vault-01");
    uint16 private constant PERFORMANCE_FEE_BPS = 750;
    uint16 private constant MINIMUM_IDLE_BPS = 1_000;
    uint256 private constant DEPOSIT_AMOUNT = 1_000 ether;

    MockPaymentToken private assetToken;
    MockPaymentToken private unrelatedToken;
    TapeYieldVault private vault;
    VaultActor private depositor;
    VaultActor private minerOperator;
    VaultActor private outsider;
    VaultActor private feeRecipient;

    function setUp() public {
        assetToken = new MockPaymentToken();
        unrelatedToken = new MockPaymentToken();
        depositor = new VaultActor();
        minerOperator = new VaultActor();
        outsider = new VaultActor();
        feeRecipient = new VaultActor();

        vault = new TapeYieldVault(
            assetToken,
            address(this),
            address(this),
            address(feeRecipient),
            PERFORMANCE_FEE_BPS,
            MINIMUM_IDLE_BPS
        );
        vault.setMinerOperator(MINER_ID, address(minerOperator), true);

        assetToken.mint(address(depositor), 10_000 ether);
        depositor.approveToken(assetToken, address(vault), type(uint256).max);
        minerOperator.approveToken(assetToken, address(vault), type(uint256).max);
    }

    function testDepositMintsStandardVaultSharesAndWithdrawBurnsThem() public {
        uint256 expectedShares = vault.previewDeposit(DEPOSIT_AMOUNT);
        uint256 shares = depositor.deposit(vault, DEPOSIT_AMOUNT);

        require(shares == expectedShares, "preview matches deposit");
        require(vault.balanceOf(address(depositor)) == shares, "shares minted");
        require(vault.totalAssets() == DEPOSIT_AMOUNT, "assets accounted");

        uint256 assetsToWithdraw = 250 ether;
        uint256 sharesBurned = depositor.withdraw(vault, assetsToWithdraw);
        require(sharesBurned != 0, "shares burned");
        require(assetToken.balanceOf(address(depositor)) == 9_250 ether, "assets returned");
        require(vault.totalAssets() == 750 ether, "vault assets reduced");
    }

    function testAllocationPreservesShareValueAndIdleReserve() public {
        depositor.deposit(vault, DEPOSIT_AMOUNT);
        require(vault.allocatableAssets() == 900 ether, "ten percent reserve");

        vault.allocateToMiner(MINER_ID, 600 ether);

        require(assetToken.balanceOf(address(minerOperator)) == 600 ether, "operator funded");
        require(vault.availableLiquidity() == 400 ether, "idle balance");
        require(vault.totalAllocatedAssets() == 600 ether, "allocation tracked");
        require(vault.totalAssets() == DEPOSIT_AMOUNT, "allocation valued at par");
    }

    function testMinerProfitAccruesToSharesAfterPerformanceFee() public {
        depositor.deposit(vault, DEPOSIT_AMOUNT);
        vault.allocateToMiner(MINER_ID, 600 ether);
        assetToken.mint(address(minerOperator), 100 ether);

        uint256 fee = minerOperator.returnFromMiner(vault, MINER_ID, 200 ether, 100 ether);
        uint256 expectedFee = 7.5 ether;

        require(fee == expectedFee, "reported fee");
        require(assetToken.balanceOf(address(feeRecipient)) == expectedFee, "fee paid");
        require(vault.totalFeesCollected() == expectedFee, "fee tracked");
        require(vault.totalAllocatedAssets() == 400 ether, "principal reduced");
        require(vault.totalAssets() == 1_092.5 ether, "net profit accrued");

        (, uint256 principal, uint256 cumulativeProfit,,) = vault.minerAllocations(MINER_ID);
        require(principal == 400 ether, "miner principal");
        require(cumulativeProfit == 100 ether, "miner profit tracked");
    }

    function testReportedLossReducesVaultValue() public {
        depositor.deposit(vault, DEPOSIT_AMOUNT);
        vault.allocateToMiner(MINER_ID, 500 ether);

        vault.reportMinerLoss(MINER_ID, 100 ether);

        require(vault.totalAssets() == 900 ether, "loss recognized");
        require(vault.totalAllocatedAssets() == 400 ether, "principal written down");
        require(vault.totalUnrecoveredLosses() == 100 ether, "loss carryforward tracked");
        (,,, uint256 cumulativeLoss,) = vault.minerAllocations(MINER_ID);
        require(cumulativeLoss == 100 ether, "loss tracked");
    }

    function testRecoveredLossIsNotChargedAPerformanceFee() public {
        depositor.deposit(vault, DEPOSIT_AMOUNT);
        vault.allocateToMiner(MINER_ID, 500 ether);
        vault.reportMinerLoss(MINER_ID, 100 ether);

        uint256 fee = minerOperator.returnFromMiner(vault, MINER_ID, 0, 100 ether);

        require(fee == 0, "recovered loss is not feeable profit");
        require(vault.totalUnrecoveredLosses() == 0, "loss carryforward cleared");
        require(vault.totalAssets() == DEPOSIT_AMOUNT, "vault value recovered");
        require(assetToken.balanceOf(address(feeRecipient)) == 0, "no fee paid");
    }

    function testPauseBlocksDepositsAndAllocationsButNotWithdrawals() public {
        depositor.deposit(vault, DEPOSIT_AMOUNT);
        vault.allocateToMiner(MINER_ID, 100 ether);
        vault.pause();

        (bool depositSuccess,) = address(depositor).call(
            abi.encodeCall(VaultActor.deposit, (vault, 1 ether))
        );
        require(!depositSuccess, "deposit blocked");

        (bool allocationSuccess,) = address(vault).call(
            abi.encodeCall(TapeYieldVault.allocateToMiner, (MINER_ID, 1 ether))
        );
        require(!allocationSuccess, "allocation blocked");

        vault.reportMinerLoss(MINER_ID, 10 ether);
        require(vault.totalUnrecoveredLosses() == 10 ether, "owner can recognize loss while paused");

        depositor.withdraw(vault, 100 ether);
        require(assetToken.balanceOf(address(depositor)) == 9_100 ether, "withdrawal remains open");
    }

    function testWithdrawalsAreLimitedToIdleLiquidity() public {
        depositor.deposit(vault, DEPOSIT_AMOUNT);
        vault.allocateToMiner(MINER_ID, 900 ether);

        uint256 maxAssets = vault.maxWithdraw(address(depositor));
        require(maxAssets <= 100 ether, "cannot exceed idle assets");
        require(maxAssets > 99 ether, "idle assets remain available");

        (bool success,) = address(depositor).call(
            abi.encodeCall(VaultActor.withdraw, (vault, 200 ether))
        );
        require(!success, "illiquid withdrawal blocked");
    }

    function testOnlyAllocatorCanDeployCapital() public {
        depositor.deposit(vault, DEPOSIT_AMOUNT);
        vault.setAllocator(address(outsider));

        (bool success,) = address(vault).call(
            abi.encodeCall(TapeYieldVault.allocateToMiner, (MINER_ID, 100 ether))
        );
        require(!success, "old allocator blocked");
    }

    function testOperatorCannotBeReplacedWithOutstandingPrincipal() public {
        depositor.deposit(vault, DEPOSIT_AMOUNT);
        vault.allocateToMiner(MINER_ID, 100 ether);

        (bool success,) = address(vault).call(
            abi.encodeCall(
                TapeYieldVault.setMinerOperator,
                (MINER_ID, address(outsider), true)
            )
        );
        require(!success, "operator replacement blocked");

        vault.setMinerOperator(MINER_ID, address(minerOperator), false);
        assetToken.mint(address(minerOperator), 5 ether);
        minerOperator.returnFromMiner(vault, MINER_ID, 100 ether, 5 ether);
        require(vault.totalAllocatedAssets() == 0, "disabled operator can return funds");
    }

    function testFeeAndIdleSafetyBoundsAreEnforced() public {
        (bool feeSuccess,) = address(vault).call(
            abi.encodeCall(TapeYieldVault.setPerformanceFeeBps, (2_001))
        );
        require(!feeSuccess, "fee cap enforced");

        (bool idleSuccess,) = address(vault).call(
            abi.encodeCall(TapeYieldVault.setMinimumIdleBps, (499))
        );
        require(!idleSuccess, "idle floor enforced");
    }

    function testVaultAssetCannotBeRecoveredByOwner() public {
        depositor.deposit(vault, DEPOSIT_AMOUNT);

        (bool success,) = address(vault).call(
            abi.encodeCall(
                TapeYieldVault.recoverToken,
                (assetToken, address(this), 1 ether)
            )
        );
        require(!success, "vault asset protected");

        unrelatedToken.mint(address(vault), 2 ether);
        vault.recoverToken(unrelatedToken, address(this), 2 ether);
        require(unrelatedToken.balanceOf(address(this)) == 2 ether, "unrelated token recovered");
    }
}
