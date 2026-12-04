# TapeYield

TapeYield is a Vite + React liquidity and automated-yield MVP for TapeOut miners on X Layer. The static frontend reads the deployed contracts and submits real wallet transactions:

- canonical TapeOut Rig Voucher supply, ownership, power, marks, and synchronization data;
- a non-custodial fixed-price USDT0 rental marketplace;
- owner listing and cancellation flows;
- ERC-4626 Auto Yield Vault deposits, withdrawals, share previews, and accounting;
- confirmed-session activity with X Layer explorer links;
- explicit marketplace and performance fees, plus yield-risk disclosures.

## Development

Install dependencies and start Vite:

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. Users can choose OKX Wallet or a MetaMask-compatible browser wallet, and the app switches or adds X Layer mainnet (chain ID `196`) when required. Public protocol data is read from redundant X Layer RPC endpoints. Account authorization comes only from the selected EIP-1193 provider.

The browser smoke test in `scripts/browser-smoke.mjs` exercises marketplace filtering, network switching, live ABI reads, USDT0 approvals, miner listing/rental, vault deposit, receipt confirmation, and activity links against a deterministic mock X Layer provider.

## Production build

```bash
npm run check
npm run build
npm run preview
```

Vite writes the optimized static artifact to `dist/`.

## Demo route

1. Start on **Dashboard** and call out the live Rig Voucher supply, TapeOut power, marketplace listings, and vault assets.
2. Connect OKX Wallet or a compatible browser wallet and approve X Layer mainnet.
3. Open **My miners**, choose an owned Rig Voucher, set its USDT0 daily rate and rental duration, then create a real listing.
4. With a different wallet, open **Marketplace**, approve USDT0 when requested, and rent the listing.
5. Open **Auto Vault**, enter a USDT0 amount, review the ERC-4626 share quote, then deposit or withdraw.
6. Open **Activity** to show confirmed transactions and their explorer links.
7. Finish on **How it works** for the X Layer/TapeOut architecture and fee model.

## On-chain integration

`src/contracts.js` is the frontend contract boundary. It contains minimal ABIs and implements:

- redundant public X Layer reads with RPC fallback;
- Rig Voucher enumeration and adapter-backed miner data;
- live marketplace listing/rental state;
- wallet-specific USDT0, tySHARE, vault, and owned-rig state;
- exact-amount USDT0 approvals before rent or deposit;
- listing, cancellation, rental, deposit, and withdrawal transactions;
- one-confirmation receipt handling and explorer links.

The UI intentionally does not display an invented efficiency, APY, or claimable reward amount. The current canonical Rig Voucher and TapeYield contracts do not expose those measurements.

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

## DeWEB deployment

The Vite bundle is DeWEB-ready: relative asset URLs, hash navigation, no backend, and no reserved `sw.js` or `/.tape/` files. Build and validate every file against TapeOut's 24,000-byte chunk and 8,400,000-byte per-file limits:

```bash
npm run deweb:check
```

Publishing requires an opened X Layer TapeOut circuit container controlled by the publishing wallet. Use a fresh, secured wallet—not a key ever pasted into chat or source control:

```bash
read -rsp "X Layer publishing key: " XLAYER_PRIVATE_KEY
export XLAYER_PRIVATE_KEY
export DEWEB_CONTAINER_ADDRESS=0xYourOpenedContainer
export DEWEB_CONFIRM=publish
npm run deweb:publish
unset XLAYER_PRIVATE_KEY DEWEB_CONTAINER_ADDRESS DEWEB_CONFIRM
```

The publisher uploads all `dist/` files to X Layer's `SiteRegistry` at `0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6`, includes each file's SHA-256, appends 24,000-byte chunks in order, and sets `index.html` as the SPA fallback. Keep the emitted transaction hashes. Name activation/gateway access depends on the selected TapeOut container and remains an owner-controlled on-chain step.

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
