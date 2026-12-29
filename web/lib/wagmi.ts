import { http, createConfig } from "wagmi";
import { bscTestnet } from "wagmi/chains";
import { injected } from "wagmi/connectors";
import { RPC_URL } from "./config";

/**
 * BNB Smart Chain testnet is the only chain the pool deploys to — the Zama
 * coprocessor addresses come from `block.chainid` in the contract, so the
 * frontend must never quietly run against another network.
 */
export const config = createConfig({
  chains: [bscTestnet],
  connectors: [injected()],
  transports: {
    [bscTestnet.id]: http(RPC_URL),
  },
});

declare module "wagmi" {
  interface Register {
    config: typeof config;
  }
}
