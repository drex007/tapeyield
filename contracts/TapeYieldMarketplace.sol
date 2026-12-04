// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

import {IMinerOwnershipVerifier} from "./interfaces/IMinerOwnershipVerifier.sol";
import {IRentalRights} from "./interfaces/IRentalRights.sol";

/// @title TapeYield Marketplace
/// @notice Non-custodial fixed-price rental registry for verified TapeOut miners.
/// @dev The contract records rental rights but does not transfer the underlying miner credential.
contract TapeYieldMarketplace is IRentalRights, Ownable, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint16 public constant BPS_DENOMINATOR = 10_000;
    uint16 public constant MAX_PLATFORM_FEE_BPS = 1_000;
    uint16 public constant MAX_RENTAL_DAYS = 365;

    struct Listing {
        address owner;
        address paymentToken;
        bytes32 minerId;
        uint128 dailyRate;
        uint16 minRentalDays;
        uint16 maxRentalDays;
        bool active;
    }

    struct Rental {
        uint256 listingId;
        bytes32 minerId;
        address owner;
        address renter;
        uint64 startsAt;
        uint64 endsAt;
        uint256 totalPrice;
    }

    IMinerOwnershipVerifier public ownershipVerifier;
    address public feeRecipient;
    uint16 public platformFeeBps;
    uint256 public nextListingId = 1;
    uint256 public nextRentalId = 1;

    mapping(uint256 listingId => Listing listing) public listings;
    mapping(uint256 rentalId => Rental rental) public rentals;
    mapping(bytes32 minerId => uint256 listingId) public activeListingIdByMiner;
    mapping(bytes32 minerId => uint256 rentalId) public currentRentalIdByMiner;
    mapping(address paymentToken => bool allowed) public allowedPaymentTokens;

    error ZeroAddress();
    error InvalidMinerId();
    error InvalidRate();
    error InvalidDuration();
    error InvalidFee();
    error NotMinerOwner();
    error NotListingOwner();
    error ListingNotActive();
    error MinerAlreadyListed();
    error MinerAlreadyRented(uint256 rentalId, uint64 endsAt);
    error PaymentTokenNotAllowed();
    error CannotRentOwnMiner();
    error PriceExceedsLimit(uint256 totalPrice, uint256 maxTotalPrice);

    event ListingCreated(
        uint256 indexed listingId,
        bytes32 indexed minerId,
        address indexed owner,
        address paymentToken,
        uint128 dailyRate,
        uint16 minRentalDays,
        uint16 maxRentalDays
    );
    event ListingUpdated(
        uint256 indexed listingId,
        uint128 dailyRate,
        uint16 minRentalDays,
        uint16 maxRentalDays
    );
    event ListingCancelled(uint256 indexed listingId, bytes32 indexed minerId, address indexed owner);
    event StaleListingInvalidated(
        uint256 indexed listingId,
        bytes32 indexed minerId,
        address indexed previousOwner
    );
    event RentalStarted(
        uint256 indexed rentalId,
        uint256 indexed listingId,
        bytes32 indexed minerId,
        address owner,
        address renter,
        uint64 startsAt,
        uint64 endsAt,
        address paymentToken,
        uint256 totalPrice,
        uint256 platformFee
    );
    event PaymentTokenAllowed(address indexed paymentToken, bool allowed);
    event PlatformFeeUpdated(uint16 previousFeeBps, uint16 newFeeBps);
    event FeeRecipientUpdated(address indexed previousRecipient, address indexed newRecipient);
    event OwnershipVerifierUpdated(address indexed previousVerifier, address indexed newVerifier);

    constructor(
        address initialOwner,
        IMinerOwnershipVerifier initialVerifier,
        address initialFeeRecipient,
        uint16 initialPlatformFeeBps
    ) Ownable(initialOwner) {
        if (address(initialVerifier) == address(0) || initialFeeRecipient == address(0)) revert ZeroAddress();
        if (initialPlatformFeeBps > MAX_PLATFORM_FEE_BPS) revert InvalidFee();

        ownershipVerifier = initialVerifier;
        feeRecipient = initialFeeRecipient;
        platformFeeBps = initialPlatformFeeBps;
    }

    function createListing(
        bytes32 minerId,
        address paymentToken,
        uint128 dailyRate,
        uint16 minRentalDays,
        uint16 maxRentalDays
    ) external whenNotPaused returns (uint256 listingId) {
        _validateTerms(minerId, paymentToken, dailyRate, minRentalDays, maxRentalDays);
        if (!ownershipVerifier.isMinerOwner(msg.sender, minerId)) revert NotMinerOwner();

        uint256 existingListingId = activeListingIdByMiner[minerId];
        if (existingListingId != 0) {
            Listing storage existingListing = listings[existingListingId];
            if (ownershipVerifier.isMinerOwner(existingListing.owner, minerId)) {
                revert MinerAlreadyListed();
            }

            existingListing.active = false;
            delete activeListingIdByMiner[minerId];
            emit StaleListingInvalidated(existingListingId, minerId, existingListing.owner);
        }

        listingId = nextListingId++;
        listings[listingId] = Listing({
            owner: msg.sender,
            paymentToken: paymentToken,
            minerId: minerId,
            dailyRate: dailyRate,
            minRentalDays: minRentalDays,
            maxRentalDays: maxRentalDays,
            active: true
        });
        activeListingIdByMiner[minerId] = listingId;

        emit ListingCreated(
            listingId,
            minerId,
            msg.sender,
            paymentToken,
            dailyRate,
            minRentalDays,
            maxRentalDays
        );
    }

    function updateListing(
        uint256 listingId,
        uint128 dailyRate,
        uint16 minRentalDays,
        uint16 maxRentalDays
    ) external whenNotPaused {
        Listing storage listing = listings[listingId];
        if (!listing.active) revert ListingNotActive();
        if (listing.owner != msg.sender) revert NotListingOwner();
        if (!ownershipVerifier.isMinerOwner(msg.sender, listing.minerId)) revert NotMinerOwner();
        _validateRentalTerms(dailyRate, minRentalDays, maxRentalDays);

        listing.dailyRate = dailyRate;
        listing.minRentalDays = minRentalDays;
        listing.maxRentalDays = maxRentalDays;

        emit ListingUpdated(listingId, dailyRate, minRentalDays, maxRentalDays);
    }

    function cancelListing(uint256 listingId) external {
        Listing storage listing = listings[listingId];
        if (!listing.active) revert ListingNotActive();
        if (listing.owner != msg.sender) revert NotListingOwner();

        listing.active = false;
        delete activeListingIdByMiner[listing.minerId];

        emit ListingCancelled(listingId, listing.minerId, msg.sender);
    }

    function rent(
        uint256 listingId,
        uint16 durationDays,
        uint256 maxTotalPrice
    ) external nonReentrant whenNotPaused returns (uint256 rentalId) {
        Listing storage listing = listings[listingId];
        if (!listing.active) revert ListingNotActive();
        if (listing.owner == msg.sender) revert CannotRentOwnMiner();
        if (!allowedPaymentTokens[listing.paymentToken]) revert PaymentTokenNotAllowed();
        if (!ownershipVerifier.isMinerOwner(listing.owner, listing.minerId)) revert NotMinerOwner();
        if (durationDays < listing.minRentalDays || durationDays > listing.maxRentalDays) {
            revert InvalidDuration();
        }

        uint256 previousRentalId = currentRentalIdByMiner[listing.minerId];
        if (previousRentalId != 0) {
            Rental storage previousRental = rentals[previousRentalId];
            if (previousRental.endsAt > block.timestamp) {
                revert MinerAlreadyRented(previousRentalId, previousRental.endsAt);
            }
        }

        uint256 totalPrice = uint256(listing.dailyRate) * durationDays;
        if (totalPrice > maxTotalPrice) revert PriceExceedsLimit(totalPrice, maxTotalPrice);

        uint256 platformFee = (totalPrice * platformFeeBps) / BPS_DENOMINATOR;
        uint256 ownerProceeds = totalPrice - platformFee;
        uint64 startsAt = uint64(block.timestamp);
        uint64 endsAt = uint64(block.timestamp + (uint256(durationDays) * 1 days));

        rentalId = nextRentalId++;
        rentals[rentalId] = Rental({
            listingId: listingId,
            minerId: listing.minerId,
            owner: listing.owner,
            renter: msg.sender,
            startsAt: startsAt,
            endsAt: endsAt,
            totalPrice: totalPrice
        });
        currentRentalIdByMiner[listing.minerId] = rentalId;

        IERC20 paymentToken = IERC20(listing.paymentToken);
        paymentToken.safeTransferFrom(msg.sender, listing.owner, ownerProceeds);
        if (platformFee != 0) paymentToken.safeTransferFrom(msg.sender, feeRecipient, platformFee);

        emit RentalStarted(
            rentalId,
            listingId,
            listing.minerId,
            listing.owner,
            msg.sender,
            startsAt,
            endsAt,
            listing.paymentToken,
            totalPrice,
            platformFee
        );
    }

    function isRentedTo(bytes32 minerId, address account) external view override returns (bool) {
        uint256 rentalId = currentRentalIdByMiner[minerId];
        if (rentalId == 0) return false;
        Rental storage rental = rentals[rentalId];
        return rental.renter == account && rental.startsAt <= block.timestamp && rental.endsAt > block.timestamp;
    }

    function setPaymentTokenAllowed(address paymentToken, bool allowed) external onlyOwner {
        if (paymentToken == address(0)) revert ZeroAddress();
        allowedPaymentTokens[paymentToken] = allowed;
        emit PaymentTokenAllowed(paymentToken, allowed);
    }

    function setPlatformFeeBps(uint16 newFeeBps) external onlyOwner {
        if (newFeeBps > MAX_PLATFORM_FEE_BPS) revert InvalidFee();
        uint16 previousFeeBps = platformFeeBps;
        platformFeeBps = newFeeBps;
        emit PlatformFeeUpdated(previousFeeBps, newFeeBps);
    }

    function setFeeRecipient(address newFeeRecipient) external onlyOwner {
        if (newFeeRecipient == address(0)) revert ZeroAddress();
        address previousRecipient = feeRecipient;
        feeRecipient = newFeeRecipient;
        emit FeeRecipientUpdated(previousRecipient, newFeeRecipient);
    }

    function setOwnershipVerifier(IMinerOwnershipVerifier newVerifier) external onlyOwner {
        if (address(newVerifier) == address(0)) revert ZeroAddress();
        address previousVerifier = address(ownershipVerifier);
        ownershipVerifier = newVerifier;
        emit OwnershipVerifierUpdated(previousVerifier, address(newVerifier));
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    function _validateTerms(
        bytes32 minerId,
        address paymentToken,
        uint128 dailyRate,
        uint16 minRentalDays,
        uint16 maxRentalDays
    ) private view {
        if (minerId == bytes32(0)) revert InvalidMinerId();
        if (!allowedPaymentTokens[paymentToken]) revert PaymentTokenNotAllowed();
        _validateRentalTerms(dailyRate, minRentalDays, maxRentalDays);
    }

    function _validateRentalTerms(
        uint128 dailyRate,
        uint16 minRentalDays,
        uint16 maxRentalDays
    ) private pure {
        if (dailyRate == 0) revert InvalidRate();
        if (
            minRentalDays == 0 ||
            maxRentalDays < minRentalDays ||
            maxRentalDays > MAX_RENTAL_DAYS
        ) revert InvalidDuration();
    }
}
