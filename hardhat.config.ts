import { configVariable, defineConfig } from "hardhat/config";

export default defineConfig({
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
      accounts: []
    }
  }
});
