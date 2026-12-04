// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {TapeYieldMarketplace} from "../contracts/TapeYieldMarketplace.sol";
import {TapeYieldRentalGate} from "../contracts/TapeYieldRentalGate.sol";
import {MockMinerOwnershipVerifier} from "../contracts/mocks/MockMinerOwnershipVerifier.sol";
import {MockPaymentToken} from "../contracts/mocks/MockPaymentToken.sol";

contract MarketActor {
    function approveToken(IERC20 token, address spender, uint256 amount) external {
        token.approve(spender, amount);
    }

    function createListing(
        TapeYieldMarketplace marketplace,
        bytes32 minerId,
        address paymentToken,
        uint128 dailyRate,
        uint16 minRentalDays,
        uint16 maxRentalDays
    ) external returns (uint256) {
        return marketplace.createListing(
            minerId,
            paymentToken,
            dailyRate,
            minRentalDays,
            maxRentalDays
        );
    }

    function cancelListing(TapeYieldMarketplace marketplace, uint256 listingId) external {
        marketplace.cancelListing(listingId);
    }

    function rent(
        TapeYieldMarketplace marketplace,
        uint256 listingId,
        uint16 durationDays,
        uint256 maxTotalPrice
    ) external returns (uint256) {
        return marketplace.rent(listingId, durationDays, maxTotalPrice);
    }

    function requestUsage(
        TapeYieldRentalGate gate,
        bytes32 minerId,
        bytes32 workloadHash
    ) external returns (uint256) {
        return gate.requestUsage(minerId, workloadHash);
    }

    function completeUsage(
        TapeYieldRentalGate gate,
        uint256 requestId,
        bytes32 resultHash
    ) external {
        gate.completeUsage(requestId, resultHash);
    }

    function cancelUsage(TapeYieldRentalGate gate, uint256 requestId) external {
        gate.cancelUsage(requestId);
    }
}

contract TapeYieldMarketplaceTest {
    bytes32 private constant MINER_ID = keccak256("tapeout:circuit:8f21");
    uint128 private constant DAILY_RATE = 100 ether;
    uint16 private constant PLATFORM_FEE_BPS = 150;

    TapeYieldMarketplace private marketplace;
    TapeYieldRentalGate private rentalGate;
    MockMinerOwnershipVerifier private verifier;
    MockPaymentToken private paymentToken;
    MarketActor private minerOwner;
    MarketActor private renter;
    MarketActor private secondRenter;
    MarketActor private treasury;

    function setUp() public {
        verifier = new MockMinerOwnershipVerifier();
        paymentToken = new MockPaymentToken();
        minerOwner = new MarketActor();
        renter = new MarketActor();
        secondRenter = new MarketActor();
        treasury = new MarketActor();

        marketplace = new TapeYieldMarketplace(
            address(this),
            verifier,
            address(treasury),
            PLATFORM_FEE_BPS
        );
        marketplace.setPaymentTokenAllowed(address(paymentToken), true);
        rentalGate = new TapeYieldRentalGate(address(this), marketplace, verifier);
        verifier.setMinerOwner(MINER_ID, address(minerOwner));

        paymentToken.mint(address(renter), 10_000 ether);
        paymentToken.mint(address(secondRenter), 10_000 ether);
        renter.approveToken(paymentToken, address(marketplace), type(uint256).max);
        secondRenter.approveToken(paymentToken, address(marketplace), type(uint256).max);
    }

    function testVerifiedOwnerCanCreateAndCancelListing() public {
        uint256 listingId = _createDefaultListing();
        require(listingId == 1, "first listing id");
        require(marketplace.activeListingIdByMiner(MINER_ID) == listingId, "active listing index");

        (
            address listingOwner,
            address token,
            bytes32 minerId,
            uint128 dailyRate,
            uint16 minDays,
            uint16 maxDays,
            bool active
        ) = marketplace.listings(listingId);

        require(listingOwner == address(minerOwner), "listing owner");
        require(token == address(paymentToken), "payment token");
        require(minerId == MINER_ID, "miner id");
        require(dailyRate == DAILY_RATE, "daily rate");
        require(minDays == 1 && maxDays == 30, "duration bounds");
        require(active, "listing active");

        minerOwner.cancelListing(marketplace, listingId);
        (,,,,,, active) = marketplace.listings(listingId);
        require(!active, "listing cancelled");
        require(marketplace.activeListingIdByMiner(MINER_ID) == 0, "listing index cleared");
    }

    function testRentSplitsPaymentAndRecordsRentalRights() public {
        uint256 listingId = _createDefaultListing();
        uint16 durationDays = 7;
        uint256 totalPrice = uint256(DAILY_RATE) * durationDays;
        uint256 expectedFee = (totalPrice * PLATFORM_FEE_BPS) / 10_000;

        uint256 rentalId = renter.rent(marketplace, listingId, durationDays, totalPrice);

        require(paymentToken.balanceOf(address(minerOwner)) == totalPrice - expectedFee, "owner proceeds");
        require(paymentToken.balanceOf(address(treasury)) == expectedFee, "platform fee");
        require(marketplace.currentRentalIdByMiner(MINER_ID) == rentalId, "current rental index");
        require(marketplace.isRentedTo(MINER_ID, address(renter)), "renter has rights");
        require(!marketplace.isRentedTo(MINER_ID, address(secondRenter)), "other account has no rights");

        (
            uint256 recordedListingId,
            bytes32 minerId,
            address recordedOwner,
            address recordedRenter,
            uint64 startsAt,
            uint64 endsAt,
            uint256 recordedPrice
        ) = marketplace.rentals(rentalId);

        require(recordedListingId == listingId, "recorded listing");
        require(minerId == MINER_ID, "recorded miner");
        require(recordedOwner == address(minerOwner), "recorded owner");
        require(recordedRenter == address(renter), "recorded renter");
        require(endsAt - startsAt == uint64(uint256(durationDays) * 1 days), "rental duration");
        require(recordedPrice == totalPrice, "recorded price");
    }

    function testUnverifiedAccountCannotListMiner() public {
        (bool success,) = address(secondRenter).call(
            abi.encodeCall(
                MarketActor.createListing,
                (marketplace, MINER_ID, address(paymentToken), DAILY_RATE, 1, 30)
            )
        );
        require(!success, "unverified listing must revert");
    }

    function testCannotRentMinerTwiceAtTheSameTime() public {
        uint256 listingId = _createDefaultListing();
        uint256 totalPrice = uint256(DAILY_RATE) * 7;
        renter.rent(marketplace, listingId, 7, totalPrice);

        (bool success,) = address(secondRenter).call(
            abi.encodeCall(MarketActor.rent, (marketplace, listingId, 7, totalPrice))
        );
        require(!success, "overlapping rental must revert");
    }

    function testPriceLimitProtectsRenterFromListingChanges() public {
        uint256 listingId = _createDefaultListing();
        uint256 quotedPrice = uint256(DAILY_RATE) * 7;

        (bool success,) = address(renter).call(
            abi.encodeCall(MarketActor.rent, (marketplace, listingId, 7, quotedPrice - 1))
        );
        require(!success, "price over renter limit must revert");
    }

    function testOwnershipIsRecheckedBeforeRental() public {
        uint256 listingId = _createDefaultListing();
        verifier.setMinerOwner(MINER_ID, address(secondRenter));

        (bool success,) = address(renter).call(
            abi.encodeCall(
                MarketActor.rent,
                (marketplace, listingId, 7, uint256(DAILY_RATE) * 7)
            )
        );
        require(!success, "stale owner listing must revert");
    }

    function testNewMinerOwnerCanReplaceStaleListing() public {
        uint256 staleListingId = _createDefaultListing();
        verifier.setMinerOwner(MINER_ID, address(secondRenter));

        uint256 replacementListingId = secondRenter.createListing(
            marketplace,
            MINER_ID,
            address(paymentToken),
            DAILY_RATE,
            2,
            14
        );

        (,,,,,, bool staleListingActive) = marketplace.listings(staleListingId);
        (address replacementOwner,,,,,, bool replacementListingActive) = marketplace.listings(
            replacementListingId
        );

        require(!staleListingActive, "stale listing deactivated");
        require(replacementListingActive, "replacement listing active");
        require(replacementOwner == address(secondRenter), "replacement owner");
        require(
            marketplace.activeListingIdByMiner(MINER_ID) == replacementListingId,
            "listing index replaced"
        );
    }

    function testFeeCannotExceedSafetyCap() public {
        (bool success,) = address(marketplace).call(
            abi.encodeCall(TapeYieldMarketplace.setPlatformFeeBps, (1_001))
        );
        require(!success, "fee above cap must revert");
    }

    function testCancellingListingDoesNotTerminateExistingRental() public {
        uint256 listingId = _createDefaultListing();
        renter.rent(marketplace, listingId, 7, uint256(DAILY_RATE) * 7);

        minerOwner.cancelListing(marketplace, listingId);
        require(marketplace.isRentedTo(MINER_ID, address(renter)), "rental survives listing cancellation");
    }

    function testActiveRenterCanSubmitEnforceableUsageRequest() public {
        uint256 listingId = _createDefaultListing();
        renter.rent(marketplace, listingId, 7, uint256(DAILY_RATE) * 7);
        bytes32 workloadHash = keccak256("prove-workload-01");

        uint256 requestId = renter.requestUsage(rentalGate, MINER_ID, workloadHash);

        require(requestId == 1, "first request id");
        require(rentalGate.usedWorkloadHashes(workloadHash), "workload replay protected");
        (
            bytes32 minerId,
            bytes32 recordedWorkloadHash,
            ,
            address recordedRenter,
            ,
            ,
            ,
            TapeYieldRentalGate.RequestStatus status
        ) = rentalGate.usageRequests(requestId);
        require(minerId == MINER_ID, "miner recorded");
        require(recordedWorkloadHash == workloadHash, "workload recorded");
        require(recordedRenter == address(renter), "renter recorded");
        require(status == TapeYieldRentalGate.RequestStatus.Pending, "request pending");
    }

    function testWalletWithoutActiveRentalCannotSubmitUsage() public {
        bytes32 workloadHash = keccak256("unauthorized-workload");
        (bool success,) = address(secondRenter).call(
            abi.encodeCall(
                MarketActor.requestUsage,
                (rentalGate, MINER_ID, workloadHash)
            )
        );
        require(!success, "non-renter usage must revert");
    }

    function testOnlyCurrentCanonicalOwnerCanCompleteUsage() public {
        uint256 listingId = _createDefaultListing();
        renter.rent(marketplace, listingId, 7, uint256(DAILY_RATE) * 7);
        uint256 requestId = renter.requestUsage(
            rentalGate,
            MINER_ID,
            keccak256("owner-completion-workload")
        );

        (bool outsiderSuccess,) = address(secondRenter).call(
            abi.encodeCall(
                MarketActor.completeUsage,
                (rentalGate, requestId, keccak256("invalid-result"))
            )
        );
        require(!outsiderSuccess, "non-owner completion must revert");

        verifier.setMinerOwner(MINER_ID, address(secondRenter));
        (bool previousOwnerSuccess,) = address(minerOwner).call(
            abi.encodeCall(
                MarketActor.completeUsage,
                (rentalGate, requestId, keccak256("stale-owner-result"))
            )
        );
        require(!previousOwnerSuccess, "stale owner completion must revert");

        bytes32 resultHash = keccak256("canonical-result");
        secondRenter.completeUsage(rentalGate, requestId, resultHash);
        (,, bytes32 recordedResult,, address operator,,, TapeYieldRentalGate.RequestStatus status) =
            rentalGate.usageRequests(requestId);
        require(recordedResult == resultHash, "result recorded");
        require(operator == address(secondRenter), "current owner recorded");
        require(status == TapeYieldRentalGate.RequestStatus.Completed, "request completed");
    }

    function testRenterCanCancelPendingUsageRequest() public {
        uint256 listingId = _createDefaultListing();
        renter.rent(marketplace, listingId, 7, uint256(DAILY_RATE) * 7);
        uint256 requestId = renter.requestUsage(
            rentalGate,
            MINER_ID,
            keccak256("cancelled-workload")
        );

        renter.cancelUsage(rentalGate, requestId);
        (,,,,,,, TapeYieldRentalGate.RequestStatus status) = rentalGate.usageRequests(requestId);
        require(status == TapeYieldRentalGate.RequestStatus.Cancelled, "request cancelled");
    }

    function _createDefaultListing() private returns (uint256) {
        return minerOwner.createListing(
            marketplace,
            MINER_ID,
            address(paymentToken),
            DAILY_RATE,
            1,
            30
        );
    }
}
