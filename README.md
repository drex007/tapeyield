# TapeYield

TapeYield is a Vite + React hackathon frontend for a liquidity and automated-yield layer for TapeOut miners on X Layer. It demonstrates the full product story in a fast static DeWEB bundle:

- public miner analytics and efficiency ranking;
- verified rental marketplace with fixed-price and revenue-share terms;
- miner-owner listing and reward-claim flows;
- Auto Yield Vault deposit/withdraw experience and allocation view;
- TapeSend-style notifications and activity history;
- explicit marketplace and performance fees, plus yield-risk disclosures.

## Development

Install dependencies and start Vite:

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. Wallet connection is production EIP-1193 behavior: users can choose OKX Wallet or a MetaMask-compatible browser wallet, and the app switches or adds X Layer mainnet (chain ID `196`) when required. Authorized sessions, account changes, network changes, the current block, OKB balance, and USDT0 balance are read from the selected wallet provider. Contract transactions remain clearly labelled preview-only until the next integration step.

The optional browser smoke test in `scripts/browser-smoke.mjs` exercises marketplace filtering, wallet connection, miner listing, rental, vault deposit, and activity updates against a Chrome DevTools session on port 9222 while Vite runs on port 4173.

## Production build

```bash
npm run check
npm run build
npm run preview
```

Vite writes the optimized static artifact to `dist/`.

## Demo route

1. Start on **Dashboard** and call out live miner efficiency, protocol TVL, and the 18.42% projected vault APY.
2. Open **Marketplace**, filter the listings, and rent a miner.
3. Connect OKX Wallet or a compatible browser wallet, approve X Layer mainnet, and preview the rental.
4. Open **My miners**, choose **List a miner**, review the 1.5% marketplace fee, and submit.
5. Open **Auto Vault**, enter a USDT amount, review the variable-yield projection and 7.5% performance fee, then deposit.
6. Open **Activity** to show the new TapeSend-style protocol events.
7. Finish on **How it works** for the X Layer/TapeOut architecture and fee model.

## Production integration boundary

The frontend deliberately does not invent contract addresses. The demo data and transactions must be replaced with verified X Layer deployments before handling funds:

| Preview behavior | Production adapter |
| --- | --- |
| `miners` and `ownedMiners` in `src/legacy-app.js` | X Layer RPC reads for TapeOut processors, credentials, claimable BEM/FAB, and ownership |
| `completeTransaction("listing")` | Marketplace contract `list(...)` transaction and receipt confirmation |
| `completeTransaction("rental")` | Rental/escrow contract transaction with allowance and network checks |
| `completeTransaction("deposit")` | ERC-20 approval plus vault `deposit(...)`; vault share balance read from chain |
| `activities` | TapeSend endpoint subscription and delivery status |
| Wallet connection and block/balance display | Live EIP-1193 provider reads on X Layer mainnet |
| Preview listing/rental/deposit actions | Deployed marketplace and vault transaction calls |

Before production deployment, configure and verify:

- X Layer chain ID `196`, RPC endpoint, explorer URL, and OKX Wallet network switching;
- TapeOut miner/credential, BEM/FAB, marketplace, and vault contract addresses and ABIs;
- TapeSend endpoint authentication and event schemas;
- asset decimals, allowance handling, slippage rules, error states, and transaction finality;
- audited escrow/vault contracts and an explicit emergency withdrawal path.

## Live X Layer configuration

The frontend's checked-in production network and contract configuration lives in `src/xlayer.js`. No private keys are present or required in the browser bundle.

| Component | X Layer mainnet address |
| --- | --- |
| TapeOut rig adapter | `0xB3C52E65F2Da4D2700c1e77Da47aC0D875cFB917` |
| TapeYield marketplace | `0xbCc182bEBb087DE9783E3ABCBd4185a42A86D5Ed` |
| TapeYield vault | `0x26Eb73E2A477651963780d552b06804094d17c6A` |
| USDT0 | `0x779Ded0c9e1022225f8E0630b35a9b54bE713736` |
| TapeOut Rig Voucher | `0x9cfc959cd42B2e1d39a0d850c528210E818AE520` |

Wallet connection never treats a `localStorage` flag as proof of authorization. On reload, the app asks the selected provider for already-authorized accounts using `eth_accounts`; it does not trigger a wallet prompt until the user explicitly connects or switches network.

## Deployment

After `npm run build`, `dist/` is the complete static artifact and can be uploaded to a DeWEB/circuit container as-is. It has no third-party runtime dependencies and supports deep navigation through URL hashes.

No hosted URL is included yet because publishing requires an owner-controlled TapeOut circuit container. The production contract addresses are configured; the final transaction wiring and DeWEB publication are separate commit-sized steps.

## Marketplace contract

`contracts/TapeYieldMarketplace.sol` is the first on-chain MVP component. It provides:

- adapter-based TapeOut miner ownership verification;
- fixed-price ERC-20 rentals with configurable duration bounds;
- direct, non-custodial payment splitting between miner owners and the treasury;
- time-limited rental-right records for frontend and strategy integrations;
- payment-token allowlisting, a fee cap, pausing, ownership rechecks, and reentrancy protection.

The marketplace records rental rights but does not transfer or escrow the underlying TapeOut credential.

```bash
npm run contracts:compile
npm run contracts:test
```

## TapeOut X Layer adapter

`contracts/TapeOutRigAdapter.sol` is the production ownership and miner-data boundary for the marketplace. It reads the current TapeOut Rig Voucher proxy at deployment time through a constructor-injected address. On X Layer mainnet, the verified proxy used for integration is:

```text
0x9cfc959cd42B2e1d39a0d850c528210E818AE520
```

TapeYield encodes a voucher token ID as `bytes32(uint256(voucherId))`. The adapter exposes:

- live credential ownership for marketplace listing and rental rechecks;
- source circuits, source circuit ID, synchronization timestamp, raw `power`, and marks;
- protocol-wide and account-level power reads;
- failure-safe reads that return an unavailable result if the upstream proxy reverts or changes ABI.

Every separately fetched field carries an availability signal. `verified` means the voucher exists and has readable, synchronized source-circuit data; it is not a freshness or performance score. The Rig Voucher does **not** expose an official efficiency calculation or per-voucher claimable BEM/FAB value. Those fields are returned with explicit `...Available = false` flags; the zero values must not be interpreted as real measurements. A separately verified reward source can be added later without weakening the ownership boundary.

Hardhat includes a read-only `xlayer` network configured for chain ID `196`. Override its public RPC with `XLAYER_RPC_URL` when needed. The live verification command checks the chain, proxy, implementation slot, enumerable supply, ownership, rig data, marks, and total power without sending a transaction:

```bash
npm run contracts:verify-tapeout
```

## X Layer deployment

The production deployment is declared in `ignition/modules/TapeYield.ts` using Hardhat Ignition. It deploys the TapeOut adapter, marketplace, and vault; allowlists the selected marketplace payment token; and then transfers marketplace and vault ownership from the deployer to the configured final owner. No private key or production parameter file is committed.

First, simulate the complete deployment and run its state assertions locally:

```bash
npm run contracts:deploy:simulate
npm run contracts:test:deployment
```

For X Layer mainnet, copy `ignition/parameters/xlayer.example.json` to the ignored `ignition/parameters/xlayer.json`, replace every placeholder with a verified address, and provide the deployment key only through the environment:

```bash
read -rsp "X Layer deployment key: " XLAYER_PRIVATE_KEY
export XLAYER_PRIVATE_KEY
npm run contracts:preflight:xlayer
npm run contracts:deploy:xlayer
```

The preflight refuses the wrong chain, malformed roles, fee values outside the contracts' safety caps, or token/voucher addresses without deployed code. Hardhat also validates chain ID `196` before signing. Ignition asks for confirmation on a live network and records the deployed addresses, transaction journal, contract artifacts, and build information under `ignition/deployments/chain-196/`. Commit that generated directory after reviewing the deployment so the mainnet record is reproducible.

The deployer needs only enough OKB for deployment gas and does not retain contract ownership after the module finishes. Use a dedicated deployment key, verify all role and token addresses carefully, and remove the key from the shell after deployment:

```bash
unset XLAYER_PRIVATE_KEY
```

## Yield vault contract

`contracts/TapeYieldVault.sol` is an ERC-4626 vault for the second on-chain MVP component. It provides:

- standard ERC-20 deposits, withdrawals, previews, and transferable vault shares;
- owner-approved TapeOut miner operators and a separate capital allocator;
- explicit accounting for deployed principal, returned profit, and reported losses;
- a capped performance fee charged only on returned profit above unrecovered reported losses;
- a mandatory idle-liquidity floor, withdrawal limits based on available liquidity, and emergency pausing;
- strengthened virtual-share protection against empty-vault donation attacks.

Miner allocations are valued at their reported principal until funds are returned or a loss is reported. This makes the allocator, loss reporter, and miner operators trusted operational roles for the MVP; production deployment should assign ownership and allocation permissions to secured multisig or delayed governance accounts and connect only audited TapeOut strategy adapters.
