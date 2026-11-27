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

Open the local URL printed by Vite. Wallet and transaction actions run in clearly labelled preview mode; UI state is stored in `localStorage`.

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
3. Connect the simulated OKX Wallet when prompted and confirm the preview rental.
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
| Simulated block counter | X Layer public RPC block subscription or 30–60 second polling |

Before production deployment, configure and verify:

- X Layer chain ID `196`, RPC endpoint, explorer URL, and OKX Wallet network switching;
- TapeOut miner/credential, BEM/FAB, marketplace, and vault contract addresses and ABIs;
- TapeSend endpoint authentication and event schemas;
- asset decimals, allowance handling, slippage rules, error states, and transaction finality;
- audited escrow/vault contracts and an explicit emergency withdrawal path.

## Deployment

After `npm run build`, `dist/` is the complete static artifact and can be uploaded to a DeWEB/circuit container as-is. It has no third-party runtime dependencies and supports deep navigation through URL hashes.

No hosted URL is included because this workspace does not provide a verified X Layer DeWEB deployment credential or production contract configuration.

## Marketplace contract

`contracts/TapeYieldMarketplace.sol` is the first on-chain MVP component. It provides:

- adapter-based TapeOut miner ownership verification;
- fixed-price ERC-20 rentals with configurable duration bounds;
- direct, non-custodial payment splitting between miner owners and the treasury;
- time-limited rental-right records for frontend and strategy integrations;
- payment-token allowlisting, a fee cap, pausing, ownership rechecks, and reentrancy protection.

The marketplace records rental rights but does not transfer or escrow the underlying TapeOut credential. A production `IMinerOwnershipVerifier` adapter must be implemented after confirming TapeOut's canonical registry ABI and credential identifier format.

```bash
npm run contracts:compile
npm run contracts:test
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
