import { configVariable, defineConfig } from "hardhat/config";
import hardhatIgnitionViemPlugin from "@nomicfoundation/hardhat-ignition-viem";
import hardhatNodeTestRunner from "@nomicfoundation/hardhat-node-test-runner";

export default defineConfig({
  plugins: [hardhatIgnitionViemPlugin, hardhatNodeTestRunner],
  solidity: {
    version: "0.8.28",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200
      }
    }
  },
  networks: {
    xlayer: {
      type: "http",
      chainType: "op",
      chainId: 196,
      url: configVariable("XLAYER_RPC_URL", {
        default: "https://rpc.xlayer.tech"
      }),
      accounts: [configVariable("XLAYER_PRIVATE_KEY")]
    }
  }
});
