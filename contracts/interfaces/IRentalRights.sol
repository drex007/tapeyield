// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @notice Minimal rental-rights boundary consumed by TapeYield integrations.
interface IRentalRights {
    function isRentedTo(bytes32 minerId, address account) external view returns (bool);
}
