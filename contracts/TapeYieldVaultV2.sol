// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC4626} from "@openzeppelin/contracts/token/ERC20/extensions/ERC4626.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

/// @title TapeYield Vault V2
/// @notice Hardened ERC-4626 vault with separated roles, delayed operator changes and allocation caps.
/// @dev Miner principal remains valued at par until profit, principal return, or loss is reported.
contract TapeYieldVaultV2 is ERC4626, Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint16 public constant BPS_DENOMINATOR = 10_000;
    uint16 public constant MAX_PERFORMANCE_FEE_BPS = 2_000;
    uint16 public constant MIN_IDLE_BPS_FLOOR = 500;
    uint16 public constant MAX_TOTAL_ALLOCATION_BPS = 9_500;
    uint64 public constant MIN_GOVERNANCE_DELAY = 1 hours;
    uint64 public constant MAX_GOVERNANCE_DELAY = 30 days;

    struct MinerAllocation {
        address operator;
        uint256 principal;
        uint256 cumulativeProfit;
        uint256 cumulativeLoss;
        bool enabled;
    }

    struct PendingAddressChange {
        address value;
        uint64 executeAfter;
    }

    struct PendingOperatorChange {
        address operator;
        uint64 executeAfter;
        bool enabled;
    }

    struct PendingLoss {
        uint256 amount;
        bytes32 evidenceHash;
        uint64 executeAfter;
    }

    address public allocator;
    address public lossReporter;
    address public feeRecipient;
    uint16 public performanceFeeBps;
    uint16 public minimumIdleBps;
    uint16 public maxTotalAllocationBps;
    uint16 public maxMinerAllocationBps;
    uint64 public immutable governanceDelay;
    bool public bootstrapFinalized;
    uint256 public totalAllocatedAssets;
    uint256 public totalFeesCollected;
    uint256 public totalUnrecoveredLosses;

    PendingAddressChange public pendingAllocator;
    PendingAddressChange public pendingLossReporter;
    PendingAddressChange public pendingFeeRecipient;
    mapping(bytes32 minerId => MinerAllocation allocation) public minerAllocations;
    mapping(bytes32 minerId => PendingOperatorChange change) public pendingOperatorChanges;
    mapping(bytes32 minerId => PendingLoss loss) public pendingLosses;

    error ZeroAddress();
    error InvalidMinerId();
    error InvalidAmount();
    error InvalidFee();
    error InvalidIdleRequirement();
    error InvalidAllocationCaps();
    error InvalidGovernanceDelay();
    error NotAllocator();
    error NotLossReporter();
    error NotMinerOperator();
    error MinerNotEnabled();
    error OutstandingPrincipal();
    error InsufficientAllocatableAssets(uint256 requested, uint256 available);
    error AllocationCapExceeded(uint256 requestedTotal, uint256 maximumTotal);
    error MinerAllocationCapExceeded(uint256 requestedTotal, uint256 maximumTotal);
    error PrincipalExceeded(uint256 requested, uint256 outstanding);
    error CannotRecoverVaultAsset();
    error ChangeNotReady(uint64 executeAfter);
    error NoPendingChange();
    error BootstrapFinalized();

    event AddressChangeQueued(bytes32 indexed role, address indexed value, uint64 executeAfter);
    event AllocatorUpdated(address indexed previousAllocator, address indexed newAllocator);
    event LossReporterUpdated(address indexed previousReporter, address indexed newReporter);
    event FeeRecipientUpdated(address indexed previousRecipient, address indexed newRecipient);
    event PerformanceFeeUpdated(uint16 previousFeeBps, uint16 newFeeBps);
    event MinimumIdleUpdated(uint16 previousIdleBps, uint16 newIdleBps);
    event AllocationCapsUpdated(uint16 maxTotalAllocationBps, uint16 maxMinerAllocationBps);
    event MinerOperatorChangeQueued(
        bytes32 indexed minerId,
        address indexed operator,
        bool enabled,
        uint64 executeAfter
    );
    event MinerOperatorUpdated(bytes32 indexed minerId, address indexed operator, bool enabled);
    event BootstrapCompleted();
    event AssetsAllocated(bytes32 indexed minerId, address indexed operator, uint256 assets);
    event MinerReturnReported(
        bytes32 indexed minerId,
        address indexed operator,
        uint256 principalReturned,
        uint256 grossProfit,
        uint256 profitSubjectToFee,
        uint256 performanceFee
    );
    event MinerLossQueued(
        bytes32 indexed minerId,
        address indexed reporter,
        uint256 loss,
        bytes32 evidenceHash,
        uint64 executeAfter
    );
    event MinerLossReported(
        bytes32 indexed minerId,
        address indexed reporter,
        uint256 loss,
        uint256 remainingPrincipal,
        bytes32 evidenceHash
    );
    event TokenRecovered(address indexed token, address indexed recipient, uint256 amount);

    constructor(
        IERC20 asset_,
        address initialOwner,
        address initialAllocator,
        address initialLossReporter,
        address initialFeeRecipient,
        uint16 initialPerformanceFeeBps,
        uint16 initialMinimumIdleBps,
        uint16 initialMaxTotalAllocationBps,
        uint16 initialMaxMinerAllocationBps,
        uint64 governanceDelay_
    )
        ERC20("TapeYield Vault Share V2", "tySHAREv2")
        ERC4626(asset_)
        Ownable(initialOwner)
    {
        if (
            address(asset_) == address(0) ||
            initialOwner == address(0) ||
            initialAllocator == address(0) ||
            initialLossReporter == address(0) ||
            initialFeeRecipient == address(0)
        ) revert ZeroAddress();
        if (initialPerformanceFeeBps > MAX_PERFORMANCE_FEE_BPS) revert InvalidFee();
        if (
            initialMinimumIdleBps < MIN_IDLE_BPS_FLOOR ||
            initialMinimumIdleBps > BPS_DENOMINATOR
        ) revert InvalidIdleRequirement();
        _validateAllocationCaps(initialMaxTotalAllocationBps, initialMaxMinerAllocationBps);
        if (
            governanceDelay_ < MIN_GOVERNANCE_DELAY ||
            governanceDelay_ > MAX_GOVERNANCE_DELAY
        ) revert InvalidGovernanceDelay();

        allocator = initialAllocator;
        lossReporter = initialLossReporter;
        feeRecipient = initialFeeRecipient;
        performanceFeeBps = initialPerformanceFeeBps;
        minimumIdleBps = initialMinimumIdleBps;
        maxTotalAllocationBps = initialMaxTotalAllocationBps;
        maxMinerAllocationBps = initialMaxMinerAllocationBps;
        governanceDelay = governanceDelay_;
    }

    modifier onlyAllocator() {
        if (msg.sender != allocator) revert NotAllocator();
        _;
    }

    modifier onlyLossReporter() {
        if (msg.sender != lossReporter) revert NotLossReporter();
        _;
    }

    function totalAssets() public view override returns (uint256) {
        return availableLiquidity() + totalAllocatedAssets;
    }

    function availableLiquidity() public view returns (uint256) {
        return IERC20(asset()).balanceOf(address(this));
    }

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
        return paused() || !bootstrapFinalized ? 0 : type(uint256).max;
    }

    function maxMint(address) public view override returns (uint256) {
        return paused() || !bootstrapFinalized ? 0 : type(uint256).max;
    }

    /// @notice Configure initial operators before deposits are enabled.
    function bootstrapMinerOperator(bytes32 minerId, address operator) external onlyOwner {
        if (bootstrapFinalized) revert BootstrapFinalized();
        if (minerId == bytes32(0)) revert InvalidMinerId();
        if (operator == address(0)) revert ZeroAddress();
        MinerAllocation storage allocation = minerAllocations[minerId];
        allocation.operator = operator;
        allocation.enabled = true;
        emit MinerOperatorUpdated(minerId, operator, true);
    }

    function finalizeBootstrap() external onlyOwner {
        if (bootstrapFinalized) revert BootstrapFinalized();
        bootstrapFinalized = true;
        emit BootstrapCompleted();
    }

    function maxRedeem(address shareOwner) public view override returns (uint256) {
        uint256 ownerShares = balanceOf(shareOwner);
        uint256 idleAssets = availableLiquidity();
        if (idleAssets >= totalAssets()) return ownerShares;
        return Math.min(ownerShares, convertToShares(idleAssets));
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

        uint256 vaultAssets = totalAssets();
        uint256 requestedTotal = totalAllocatedAssets + assets;
        uint256 maximumTotal = Math.mulDiv(vaultAssets, maxTotalAllocationBps, BPS_DENOMINATOR);
        if (requestedTotal > maximumTotal) {
            revert AllocationCapExceeded(requestedTotal, maximumTotal);
        }

        uint256 requestedMinerTotal = allocation.principal + assets;
        uint256 maximumMinerTotal = Math.mulDiv(vaultAssets, maxMinerAllocationBps, BPS_DENOMINATOR);
        if (requestedMinerTotal > maximumMinerTotal) {
            revert MinerAllocationCapExceeded(requestedMinerTotal, maximumMinerTotal);
        }

        allocation.principal = requestedMinerTotal;
        totalAllocatedAssets = requestedTotal;
        IERC20(asset()).safeTransfer(allocation.operator, assets);
        emit AssetsAllocated(minerId, allocation.operator, assets);
    }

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
        performanceFee = Math.mulDiv(profitSubjectToFee, performanceFeeBps, BPS_DENOMINATOR);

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

    /// @notice Propose a loss with an evidence commitment. The multisig owner must execute it after delay.
    function queueMinerLoss(
        bytes32 minerId,
        uint256 loss,
        bytes32 evidenceHash
    ) external onlyLossReporter {
        if (loss == 0) revert InvalidAmount();
        if (evidenceHash == bytes32(0)) revert InvalidAmount();
        MinerAllocation storage allocation = minerAllocations[minerId];
        if (loss > allocation.principal) revert PrincipalExceeded(loss, allocation.principal);

        uint64 executeAfter = uint64(block.timestamp) + governanceDelay;
        pendingLosses[minerId] = PendingLoss({
            amount: loss,
            evidenceHash: evidenceHash,
            executeAfter: executeAfter
        });
        emit MinerLossQueued(minerId, msg.sender, loss, evidenceHash, executeAfter);
    }

    function applyMinerLoss(bytes32 minerId) external onlyOwner {
        PendingLoss memory pendingLoss = pendingLosses[minerId];
        if (pendingLoss.executeAfter == 0) revert NoPendingChange();
        if (block.timestamp < pendingLoss.executeAfter) {
            revert ChangeNotReady(pendingLoss.executeAfter);
        }
        MinerAllocation storage allocation = minerAllocations[minerId];
        if (pendingLoss.amount > allocation.principal) {
            revert PrincipalExceeded(pendingLoss.amount, allocation.principal);
        }

        allocation.principal -= pendingLoss.amount;
        allocation.cumulativeLoss += pendingLoss.amount;
        totalAllocatedAssets -= pendingLoss.amount;
        totalUnrecoveredLosses += pendingLoss.amount;
        delete pendingLosses[minerId];
        emit MinerLossReported(
            minerId,
            lossReporter,
            pendingLoss.amount,
            allocation.principal,
            pendingLoss.evidenceHash
        );
    }

    function queueAllocator(address value) external onlyOwner {
        pendingAllocator = _queueAddressChange(keccak256("ALLOCATOR"), value);
    }

    function applyAllocator() external onlyOwner {
        address value = _consumeAddressChange(pendingAllocator);
        address previous = allocator;
        allocator = value;
        delete pendingAllocator;
        emit AllocatorUpdated(previous, value);
    }

    function queueLossReporter(address value) external onlyOwner {
        pendingLossReporter = _queueAddressChange(keccak256("LOSS_REPORTER"), value);
    }

    function applyLossReporter() external onlyOwner {
        address value = _consumeAddressChange(pendingLossReporter);
        address previous = lossReporter;
        lossReporter = value;
        delete pendingLossReporter;
        emit LossReporterUpdated(previous, value);
    }

    function queueFeeRecipient(address value) external onlyOwner {
        pendingFeeRecipient = _queueAddressChange(keccak256("FEE_RECIPIENT"), value);
    }

    function applyFeeRecipient() external onlyOwner {
        address value = _consumeAddressChange(pendingFeeRecipient);
        address previous = feeRecipient;
        feeRecipient = value;
        delete pendingFeeRecipient;
        emit FeeRecipientUpdated(previous, value);
    }

    function queueMinerOperator(bytes32 minerId, address operator, bool enabled) external onlyOwner {
        if (minerId == bytes32(0)) revert InvalidMinerId();
        if (operator == address(0)) revert ZeroAddress();
        uint64 executeAfter = uint64(block.timestamp) + governanceDelay;
        pendingOperatorChanges[minerId] = PendingOperatorChange({
            operator: operator,
            executeAfter: executeAfter,
            enabled: enabled
        });
        emit MinerOperatorChangeQueued(minerId, operator, enabled, executeAfter);
    }

    function applyMinerOperator(bytes32 minerId) external onlyOwner {
        PendingOperatorChange memory change = pendingOperatorChanges[minerId];
        if (change.executeAfter == 0) revert NoPendingChange();
        if (block.timestamp < change.executeAfter) revert ChangeNotReady(change.executeAfter);

        MinerAllocation storage allocation = minerAllocations[minerId];
        if (allocation.principal != 0 && allocation.operator != change.operator) {
            revert OutstandingPrincipal();
        }
        allocation.operator = change.operator;
        allocation.enabled = change.enabled;
        delete pendingOperatorChanges[minerId];
        emit MinerOperatorUpdated(minerId, change.operator, change.enabled);
    }

    function setPerformanceFeeBps(uint16 value) external onlyOwner {
        if (value > MAX_PERFORMANCE_FEE_BPS) revert InvalidFee();
        uint16 previous = performanceFeeBps;
        performanceFeeBps = value;
        emit PerformanceFeeUpdated(previous, value);
    }

    function setMinimumIdleBps(uint16 value) external onlyOwner {
        if (value < MIN_IDLE_BPS_FLOOR || value > BPS_DENOMINATOR) {
            revert InvalidIdleRequirement();
        }
        uint16 previous = minimumIdleBps;
        minimumIdleBps = value;
        emit MinimumIdleUpdated(previous, value);
    }

    function setAllocationCaps(uint16 totalCap, uint16 minerCap) external onlyOwner {
        _validateAllocationCaps(totalCap, minerCap);
        maxTotalAllocationBps = totalCap;
        maxMinerAllocationBps = minerCap;
        emit AllocationCapsUpdated(totalCap, minerCap);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    function recoverToken(IERC20 token, address recipient, uint256 amount) external onlyOwner {
        if (address(token) == address(0) || recipient == address(0)) revert ZeroAddress();
        if (address(token) == asset()) revert CannotRecoverVaultAsset();
        token.safeTransfer(recipient, amount);
        emit TokenRecovered(address(token), recipient, amount);
    }

    function _queueAddressChange(
        bytes32 role,
        address value
    ) private returns (PendingAddressChange memory change) {
        if (value == address(0)) revert ZeroAddress();
        change = PendingAddressChange({
            value: value,
            executeAfter: uint64(block.timestamp) + governanceDelay
        });
        emit AddressChangeQueued(role, value, change.executeAfter);
    }

    function _consumeAddressChange(
        PendingAddressChange memory change
    ) private view returns (address) {
        if (change.executeAfter == 0) revert NoPendingChange();
        if (block.timestamp < change.executeAfter) revert ChangeNotReady(change.executeAfter);
        return change.value;
    }

    function _validateAllocationCaps(uint16 totalCap, uint16 minerCap) private pure {
        if (
            totalCap == 0 ||
            totalCap > MAX_TOTAL_ALLOCATION_BPS ||
            minerCap == 0 ||
            minerCap > totalCap
        ) revert InvalidAllocationCaps();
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

    function _decimalsOffset() internal pure override returns (uint8) {
        return 6;
    }
}
