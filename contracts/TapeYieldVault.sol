// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC4626} from "@openzeppelin/contracts/token/ERC20/extensions/ERC4626.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

/// @title TapeYield Vault
/// @notice ERC-4626 vault that allocates capital to approved TapeOut miner operators.
/// @dev Miner principal is valued at par until profit, principal return, or loss is reported.
contract TapeYieldVault is ERC4626, Ownable, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint16 public constant BPS_DENOMINATOR = 10_000;
    uint16 public constant MAX_PERFORMANCE_FEE_BPS = 2_000;
    uint16 public constant MIN_IDLE_BPS_FLOOR = 500;

    struct MinerAllocation {
        address operator;
        uint256 principal;
        uint256 cumulativeProfit;
        uint256 cumulativeLoss;
        bool enabled;
    }

    address public allocator;
    address public feeRecipient;
    uint16 public performanceFeeBps;
    uint16 public minimumIdleBps;
    uint256 public totalAllocatedAssets;
    uint256 public totalFeesCollected;
    uint256 public totalUnrecoveredLosses;

    mapping(bytes32 minerId => MinerAllocation allocation) public minerAllocations;

    error ZeroAddress();
    error InvalidMinerId();
    error InvalidAmount();
    error InvalidFee();
    error InvalidIdleRequirement();
    error NotAllocator();
    error NotMinerOperator();
    error MinerNotEnabled();
    error OutstandingPrincipal();
    error InsufficientAllocatableAssets(uint256 requested, uint256 available);
    error PrincipalExceeded(uint256 requested, uint256 outstanding);
    error CannotRecoverVaultAsset();

    event AllocatorUpdated(address indexed previousAllocator, address indexed newAllocator);
    event FeeRecipientUpdated(address indexed previousRecipient, address indexed newRecipient);
    event PerformanceFeeUpdated(uint16 previousFeeBps, uint16 newFeeBps);
    event MinimumIdleUpdated(uint16 previousIdleBps, uint16 newIdleBps);
    event MinerOperatorUpdated(bytes32 indexed minerId, address indexed operator, bool enabled);
    event AssetsAllocated(bytes32 indexed minerId, address indexed operator, uint256 assets);
    event MinerReturnReported(
        bytes32 indexed minerId,
        address indexed operator,
        uint256 principalReturned,
        uint256 grossProfit,
        uint256 profitSubjectToFee,
        uint256 performanceFee
    );
    event MinerLossReported(bytes32 indexed minerId, uint256 loss, uint256 remainingPrincipal);
    event TokenRecovered(address indexed token, address indexed recipient, uint256 amount);

    constructor(
        IERC20 asset_,
        address initialOwner,
        address initialAllocator,
        address initialFeeRecipient,
        uint16 initialPerformanceFeeBps,
        uint16 initialMinimumIdleBps
    )
        ERC20("TapeYield Vault Share", "tySHARE")
        ERC4626(asset_)
        Ownable(initialOwner)
    {
        if (
            address(asset_) == address(0) ||
            initialAllocator == address(0) ||
            initialFeeRecipient == address(0)
        ) revert ZeroAddress();
        if (initialPerformanceFeeBps > MAX_PERFORMANCE_FEE_BPS) revert InvalidFee();
        if (
            initialMinimumIdleBps < MIN_IDLE_BPS_FLOOR ||
            initialMinimumIdleBps > BPS_DENOMINATOR
        ) revert InvalidIdleRequirement();

        allocator = initialAllocator;
        feeRecipient = initialFeeRecipient;
        performanceFeeBps = initialPerformanceFeeBps;
        minimumIdleBps = initialMinimumIdleBps;
    }

    modifier onlyAllocator() {
        if (msg.sender != allocator) revert NotAllocator();
        _;
    }

    modifier onlyAllocatorOrOwner() {
        if (msg.sender != allocator && msg.sender != owner()) revert NotAllocator();
        _;
    }

    /// @notice Total vault value, including miner principal currently deployed.
    function totalAssets() public view override returns (uint256) {
        return availableLiquidity() + totalAllocatedAssets;
    }

    /// @notice Asset tokens currently held by the vault and immediately withdrawable.
    function availableLiquidity() public view returns (uint256) {
        return IERC20(asset()).balanceOf(address(this));
    }

    /// @notice Idle assets that may be allocated while preserving the configured reserve.
    function allocatableAssets() public view returns (uint256) {
        uint256 idleAssets = availableLiquidity();
        uint256 requiredIdleAssets = Math.mulDiv(
            totalAssets(),
            minimumIdleBps,
            BPS_DENOMINATOR,
            Math.Rounding.Ceil
        );
        return idleAssets > requiredIdleAssets ? idleAssets - requiredIdleAssets : 0;
    }

    function maxDeposit(address) public view override returns (uint256) {
        return paused() ? 0 : type(uint256).max;
    }

    function maxMint(address) public view override returns (uint256) {
        return paused() ? 0 : type(uint256).max;
    }

    /// @dev Redemptions are capped by idle liquidity; deployed miner capital is not recalled synchronously.
    function maxRedeem(address shareOwner) public view override returns (uint256) {
        uint256 ownerShares = balanceOf(shareOwner);
        uint256 idleAssets = availableLiquidity();
        if (idleAssets >= totalAssets()) return ownerShares;

        uint256 liquidShares = convertToShares(idleAssets);
        return Math.min(ownerShares, liquidShares);
    }

    function setMinerOperator(bytes32 minerId, address operator, bool enabled) external onlyOwner {
        if (minerId == bytes32(0)) revert InvalidMinerId();
        if (operator == address(0)) revert ZeroAddress();

        MinerAllocation storage allocation = minerAllocations[minerId];
        if (allocation.principal != 0 && allocation.operator != operator) {
            revert OutstandingPrincipal();
        }

        allocation.operator = operator;
        allocation.enabled = enabled;
        emit MinerOperatorUpdated(minerId, operator, enabled);
    }

    function allocateToMiner(
        bytes32 minerId,
        uint256 assets
    ) external onlyAllocator nonReentrant whenNotPaused {
        if (assets == 0) revert InvalidAmount();

        MinerAllocation storage allocation = minerAllocations[minerId];
        if (!allocation.enabled || allocation.operator == address(0)) revert MinerNotEnabled();

        uint256 available = allocatableAssets();
        if (assets > available) revert InsufficientAllocatableAssets(assets, available);

        allocation.principal += assets;
        totalAllocatedAssets += assets;
        IERC20(asset()).safeTransfer(allocation.operator, assets);

        emit AssetsAllocated(minerId, allocation.operator, assets);
    }

    /// @notice Return miner principal and profit. The approved operator must first approve the vault.
    function returnFromMiner(
        bytes32 minerId,
        uint256 principalReturned,
        uint256 grossProfit
    ) external nonReentrant returns (uint256 performanceFee) {
        if (principalReturned == 0 && grossProfit == 0) revert InvalidAmount();

        MinerAllocation storage allocation = minerAllocations[minerId];
        if (msg.sender != allocation.operator) revert NotMinerOperator();
        if (principalReturned > allocation.principal) {
            revert PrincipalExceeded(principalReturned, allocation.principal);
        }

        uint256 lossOffset = Math.min(grossProfit, totalUnrecoveredLosses);
        uint256 profitSubjectToFee = grossProfit - lossOffset;
        totalUnrecoveredLosses -= lossOffset;

        performanceFee = Math.mulDiv(
            profitSubjectToFee,
            performanceFeeBps,
            BPS_DENOMINATOR,
            Math.Rounding.Floor
        );

        allocation.principal -= principalReturned;
        allocation.cumulativeProfit += grossProfit;
        totalAllocatedAssets -= principalReturned;
        totalFeesCollected += performanceFee;

        IERC20 vaultAsset = IERC20(asset());
        vaultAsset.safeTransferFrom(msg.sender, address(this), principalReturned + grossProfit);
        if (performanceFee != 0) vaultAsset.safeTransfer(feeRecipient, performanceFee);

        emit MinerReturnReported(
            minerId,
            msg.sender,
            principalReturned,
            grossProfit,
            profitSubjectToFee,
            performanceFee
        );
    }

    /// @notice Reduce deployed principal after an evidenced miner loss.
    function reportMinerLoss(
        bytes32 minerId,
        uint256 loss
    ) external onlyAllocatorOrOwner {
        if (paused() && msg.sender != owner()) revert EnforcedPause();
        if (loss == 0) revert InvalidAmount();

        MinerAllocation storage allocation = minerAllocations[minerId];
        if (loss > allocation.principal) revert PrincipalExceeded(loss, allocation.principal);

        allocation.principal -= loss;
        allocation.cumulativeLoss += loss;
        totalAllocatedAssets -= loss;
        totalUnrecoveredLosses += loss;

        emit MinerLossReported(minerId, loss, allocation.principal);
    }

    function setAllocator(address newAllocator) external onlyOwner {
        if (newAllocator == address(0)) revert ZeroAddress();
        address previousAllocator = allocator;
        allocator = newAllocator;
        emit AllocatorUpdated(previousAllocator, newAllocator);
    }

    function setFeeRecipient(address newFeeRecipient) external onlyOwner {
        if (newFeeRecipient == address(0)) revert ZeroAddress();
        address previousRecipient = feeRecipient;
        feeRecipient = newFeeRecipient;
        emit FeeRecipientUpdated(previousRecipient, newFeeRecipient);
    }

    function setPerformanceFeeBps(uint16 newFeeBps) external onlyOwner {
        if (newFeeBps > MAX_PERFORMANCE_FEE_BPS) revert InvalidFee();
        uint16 previousFeeBps = performanceFeeBps;
        performanceFeeBps = newFeeBps;
        emit PerformanceFeeUpdated(previousFeeBps, newFeeBps);
    }

    function setMinimumIdleBps(uint16 newIdleBps) external onlyOwner {
        if (newIdleBps < MIN_IDLE_BPS_FLOOR || newIdleBps > BPS_DENOMINATOR) {
            revert InvalidIdleRequirement();
        }
        uint16 previousIdleBps = minimumIdleBps;
        minimumIdleBps = newIdleBps;
        emit MinimumIdleUpdated(previousIdleBps, newIdleBps);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    /// @notice Recover unrelated tokens accidentally sent to the vault.
    function recoverToken(IERC20 token, address recipient, uint256 amount) external onlyOwner {
        if (address(token) == address(0) || recipient == address(0)) revert ZeroAddress();
        if (address(token) == asset()) revert CannotRecoverVaultAsset();
        token.safeTransfer(recipient, amount);
        emit TokenRecovered(address(token), recipient, amount);
    }

    function _deposit(
        address caller,
        address receiver,
        uint256 assets,
        uint256 shares
    ) internal override nonReentrant whenNotPaused {
        super._deposit(caller, receiver, assets, shares);
    }

    function _withdraw(
        address caller,
        address receiver,
        address shareOwner,
        uint256 assets,
        uint256 shares
    ) internal override nonReentrant {
        super._withdraw(caller, receiver, shareOwner, assets, shares);
    }

    /// @dev Six extra share decimals increase the cost of empty-vault donation attacks.
    function _decimalsOffset() internal pure override returns (uint8) {
        return 6;
    }
}
