// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

import {IMinerOwnershipVerifier} from "./interfaces/IMinerOwnershipVerifier.sol";
import {IRentalRights} from "./interfaces/IRentalRights.sol";

/// @title TapeYield Rental Gate
/// @notice Turns marketplace rental records into an enforceable renter-to-operator usage workflow.
/// @dev A request commits to a workload hash. Only the current canonical miner owner may complete it.
///      This gates TapeYield usage requests; it does not claim to alter TapeOut's native permissions.
contract TapeYieldRentalGate is Ownable2Step, Pausable {
    enum RequestStatus {
        None,
        Pending,
        Completed,
        Cancelled
    }

    struct UsageRequest {
        bytes32 minerId;
        bytes32 workloadHash;
        bytes32 resultHash;
        address renter;
        address operator;
        uint64 requestedAt;
        uint64 completedAt;
        RequestStatus status;
    }

    IRentalRights public immutable rentalRights;
    IMinerOwnershipVerifier public immutable ownershipVerifier;
    uint256 public nextRequestId = 1;

    mapping(uint256 requestId => UsageRequest request) public usageRequests;
    mapping(bytes32 workloadHash => bool used) public usedWorkloadHashes;

    error ZeroAddress();
    error InvalidMinerId();
    error InvalidWorkloadHash();
    error RentalAccessRequired();
    error NotCurrentMinerOwner();
    error NotRequestRenter();
    error RequestNotPending();
    error WorkloadAlreadySubmitted();

    event UsageRequested(
        uint256 indexed requestId,
        bytes32 indexed minerId,
        address indexed renter,
        bytes32 workloadHash
    );
    event UsageCompleted(
        uint256 indexed requestId,
        bytes32 indexed minerId,
        address indexed operator,
        bytes32 resultHash
    );
    event UsageCancelled(uint256 indexed requestId, bytes32 indexed minerId, address indexed renter);

    constructor(
        address initialOwner,
        IRentalRights rentalRights_,
        IMinerOwnershipVerifier ownershipVerifier_
    ) Ownable(initialOwner) {
        if (
            initialOwner == address(0) ||
            address(rentalRights_) == address(0) ||
            address(ownershipVerifier_) == address(0)
        ) revert ZeroAddress();

        rentalRights = rentalRights_;
        ownershipVerifier = ownershipVerifier_;
    }

    function hasRentalAccess(bytes32 minerId, address account) public view returns (bool) {
        return minerId != bytes32(0) && account != address(0) && rentalRights.isRentedTo(minerId, account);
    }

    /// @notice Submit a replay-protected workload commitment while the caller's rental is active.
    function requestUsage(
        bytes32 minerId,
        bytes32 workloadHash
    ) external whenNotPaused returns (uint256 requestId) {
        if (minerId == bytes32(0)) revert InvalidMinerId();
        if (workloadHash == bytes32(0)) revert InvalidWorkloadHash();
        if (usedWorkloadHashes[workloadHash]) revert WorkloadAlreadySubmitted();
        if (!rentalRights.isRentedTo(minerId, msg.sender)) revert RentalAccessRequired();

        requestId = nextRequestId++;
        usedWorkloadHashes[workloadHash] = true;
        usageRequests[requestId] = UsageRequest({
            minerId: minerId,
            workloadHash: workloadHash,
            resultHash: bytes32(0),
            renter: msg.sender,
            operator: address(0),
            requestedAt: uint64(block.timestamp),
            completedAt: 0,
            status: RequestStatus.Pending
        });

        emit UsageRequested(requestId, minerId, msg.sender, workloadHash);
    }

    /// @notice Complete a pending request. Canonical ownership is rechecked at completion time.
    function completeUsage(uint256 requestId, bytes32 resultHash) external whenNotPaused {
        if (resultHash == bytes32(0)) revert InvalidWorkloadHash();
        UsageRequest storage request = usageRequests[requestId];
        if (request.status != RequestStatus.Pending) revert RequestNotPending();
        if (!ownershipVerifier.isMinerOwner(msg.sender, request.minerId)) {
            revert NotCurrentMinerOwner();
        }

        request.resultHash = resultHash;
        request.operator = msg.sender;
        request.completedAt = uint64(block.timestamp);
        request.status = RequestStatus.Completed;

        emit UsageCompleted(requestId, request.minerId, msg.sender, resultHash);
    }

    function cancelUsage(uint256 requestId) external {
        UsageRequest storage request = usageRequests[requestId];
        if (request.status != RequestStatus.Pending) revert RequestNotPending();
        if (request.renter != msg.sender) revert NotRequestRenter();
        request.status = RequestStatus.Cancelled;
        emit UsageCancelled(requestId, request.minerId, msg.sender);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }
}
