// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script} from "forge-std/Script.sol";
import {Blackroom} from "../src/Blackroom.sol";

/// @notice Deploys Blackroom. ZamaMultiChainConfig picks the coprocessor and
///         ACL addresses from `block.chainid` at construction time, so this
///         same script works on BSC testnet (97) and local anvil (31337).
contract Deploy is Script {
    function run() external returns (Blackroom pool) {
        vm.startBroadcast();
        pool = new Blackroom();
        vm.stopBroadcast();
    }
}
