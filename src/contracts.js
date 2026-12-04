import {
  createPublicClient,
  createWalletClient,
  custom,
  defineChain,
  fallback,
  formatUnits,
  http,
  keccak256,
  parseAbi,
  parseUnits,
  toBytes
} from "viem";

import { TAPEYIELD_CONTRACTS, XLAYER_NETWORK } from "./xlayer.js";

export const USDT0_DECIMALS = 6;
export const SHARE_DECIMALS = 12;

export const xLayer = defineChain({
  id: 196,
  name: "X Layer",
  nativeCurrency: XLAYER_NETWORK.nativeCurrency,
  rpcUrls: {
    default: { http: XLAYER_NETWORK.rpcUrls }
  },
  blockExplorers: {
    default: { name: "OKX Explorer", url: XLAYER_NETWORK.blockExplorerUrls[0] }
  }
});

export const publicClient = createPublicClient({
  chain: xLayer,
  transport: fallback(XLAYER_NETWORK.rpcUrls.map(url => http(url, { retryCount: 1, timeout: 12_000 })))
});

export const erc20Abi = parseAbi([
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function balanceOf(address account) view returns (uint256)",
  "function decimals() view returns (uint8)",
  "function symbol() view returns (string)"
]);

export const rigVoucherAbi = parseAbi([
  "function balanceOf(address owner) view returns (uint256)",
  "function totalSupply() view returns (uint256)",
  "function tokenByIndex(uint256 index) view returns (uint256)",
  "function tokenOfOwnerByIndex(address owner, uint256 index) view returns (uint256)"
]);

export const rigAdapterAbi = parseAbi([
  "function getAccountPower(address account) view returns (bool available, uint256 power)",
  "function getTotalPower() view returns (bool available, uint256 power)",
  "function getMinerData(bytes32 minerId) view returns ((uint256 voucherId, address owner, address sourceCircuits, uint64 syncedAt, uint256 sourceCircuitId, uint256 power, uint256 marks, address rewardToken, bool exists, bool credentialDataAvailable, bool marksAvailable, bool rewardTokenAvailable, bool verified, bool efficiencyAvailable, uint256 efficiency, bool claimableRewardsAvailable, uint256 claimableRewards) data)"
]);

export const marketplaceAbi = parseAbi([
  "function nextListingId() view returns (uint256)",
  "function platformFeeBps() view returns (uint16)",
  "function listings(uint256 listingId) view returns (address owner, address paymentToken, bytes32 minerId, uint128 dailyRate, uint16 minRentalDays, uint16 maxRentalDays, bool active)",
  "function currentRentalIdByMiner(bytes32 minerId) view returns (uint256)",
  "function rentals(uint256 rentalId) view returns (uint256 listingId, bytes32 minerId, address owner, address renter, uint64 startsAt, uint64 endsAt, uint256 totalPrice)",
  "function createListing(bytes32 minerId, address paymentToken, uint128 dailyRate, uint16 minRentalDays, uint16 maxRentalDays) returns (uint256 listingId)",
  "function rent(uint256 listingId, uint16 durationDays, uint256 maxTotalPrice) returns (uint256 rentalId)",
  "function cancelListing(uint256 listingId)"
]);

export const rentalGateAbi = parseAbi([
  "function hasRentalAccess(bytes32 minerId, address account) view returns (bool)",
  "function requestUsage(bytes32 minerId, bytes32 workloadHash) returns (uint256 requestId)",
  "function usageRequests(uint256 requestId) view returns (bytes32 minerId, bytes32 workloadHash, bytes32 resultHash, address renter, address operator, uint64 requestedAt, uint64 completedAt, uint8 status)"
]);

export const vaultAbi = parseAbi([
  "function totalAssets() view returns (uint256)",
  "function totalSupply() view returns (uint256)",
  "function availableLiquidity() view returns (uint256)",
  "function totalAllocatedAssets() view returns (uint256)",
  "function performanceFeeBps() view returns (uint16)",
  "function minimumIdleBps() view returns (uint16)",
  "function balanceOf(address account) view returns (uint256)",
  "function convertToAssets(uint256 shares) view returns (uint256)",
  "function previewDeposit(uint256 assets) view returns (uint256)",
  "function previewWithdraw(uint256 assets) view returns (uint256)",
  "function maxWithdraw(address owner) view returns (uint256)",
  "function deposit(uint256 assets, address receiver) returns (uint256 shares)",
  "function withdraw(uint256 assets, address receiver, address owner) returns (uint256 shares)"
]);

const toMinerId = voucherId => `0x${BigInt(voucherId).toString(16).padStart(64, "0")}`;
const initials = voucherId => `#${voucherId.toString().slice(-3)}`;

function normalizedMiner(data) {
  return {
    id: data.voucherId.toString(),
    minerId: toMinerId(data.voucherId),
    voucherId: data.voucherId,
    name: `TapeOut Rig #${data.voucherId}`,
    circuit: `Circuit #${data.sourceCircuitId}`,
    initials: initials(data.voucherId),
    owner: data.owner,
    power: data.power,
    marks: data.marks,
    sourceCircuits: data.sourceCircuits,
    syncedAt: Number(data.syncedAt),
    verified: data.verified,
    credentialDataAvailable: data.credentialDataAvailable,
    marksAvailable: data.marksAvailable,
    color: Number(data.voucherId % 3n) === 0 ? "orange" : Number(data.voucherId % 2n) === 0 ? "cyan" : "lime"
  };
}

async function readMiner(voucherId) {
  const data = await publicClient.readContract({
    address: TAPEYIELD_CONTRACTS.rigAdapter,
    abi: rigAdapterAbi,
    functionName: "getMinerData",
    args: [toMinerId(voucherId)]
  });
  return normalizedMiner(data);
}

export async function readProtocolSnapshot() {
  const [totalSupply, totalPower, totalAssets, availableLiquidity, allocatedAssets, shareSupply, performanceFeeBps, minimumIdleBps, nextListingId, platformFeeBps, blockNumber] = await Promise.all([
    publicClient.readContract({ address: TAPEYIELD_CONTRACTS.tapeOutRigVoucher, abi: rigVoucherAbi, functionName: "totalSupply" }),
    publicClient.readContract({ address: TAPEYIELD_CONTRACTS.rigAdapter, abi: rigAdapterAbi, functionName: "getTotalPower" }),
    publicClient.readContract({ address: TAPEYIELD_CONTRACTS.vault, abi: vaultAbi, functionName: "totalAssets" }),
    publicClient.readContract({ address: TAPEYIELD_CONTRACTS.vault, abi: vaultAbi, functionName: "availableLiquidity" }),
    publicClient.readContract({ address: TAPEYIELD_CONTRACTS.vault, abi: vaultAbi, functionName: "totalAllocatedAssets" }),
    publicClient.readContract({ address: TAPEYIELD_CONTRACTS.vault, abi: vaultAbi, functionName: "totalSupply" }),
    publicClient.readContract({ address: TAPEYIELD_CONTRACTS.vault, abi: vaultAbi, functionName: "performanceFeeBps" }),
    publicClient.readContract({ address: TAPEYIELD_CONTRACTS.vault, abi: vaultAbi, functionName: "minimumIdleBps" }),
    publicClient.readContract({ address: TAPEYIELD_CONTRACTS.marketplace, abi: marketplaceAbi, functionName: "nextListingId" }),
    publicClient.readContract({ address: TAPEYIELD_CONTRACTS.marketplace, abi: marketplaceAbi, functionName: "platformFeeBps" }),
    publicClient.getBlockNumber()
  ]);

  return {
    totalSupply,
    totalPowerAvailable: totalPower[0],
    totalPower: totalPower[1],
    totalAssets,
    availableLiquidity,
    allocatedAssets,
    shareSupply,
    performanceFeeBps,
    minimumIdleBps,
    listingCount: nextListingId > 0n ? nextListingId - 1n : 0n,
    platformFeeBps,
    blockNumber
  };
}

export async function readNetworkMiners(limit = 6) {
  const supply = await publicClient.readContract({
    address: TAPEYIELD_CONTRACTS.tapeOutRigVoucher,
    abi: rigVoucherAbi,
    functionName: "totalSupply"
  });
  const count = Number(supply < BigInt(limit) ? supply : BigInt(limit));
  const ids = await Promise.all(Array.from({ length: count }, (_, index) => publicClient.readContract({
    address: TAPEYIELD_CONTRACTS.tapeOutRigVoucher,
    abi: rigVoucherAbi,
    functionName: "tokenByIndex",
    args: [BigInt(index)]
  })));
  return Promise.all(ids.map(readMiner));
}

export async function readMarketplaceListings(limit = 50) {
  const nextId = await publicClient.readContract({
    address: TAPEYIELD_CONTRACTS.marketplace,
    abi: marketplaceAbi,
    functionName: "nextListingId"
  });
  const firstId = nextId > BigInt(limit) ? nextId - BigInt(limit) : 1n;
  const ids = [];
  for (let id = firstId; id < nextId; id += 1n) ids.push(id);

  const rawListings = await Promise.all(ids.map(id => publicClient.readContract({
    address: TAPEYIELD_CONTRACTS.marketplace,
    abi: marketplaceAbi,
    functionName: "listings",
    args: [id]
  }).then(listing => ({ id, listing }))));

  return Promise.all(rawListings.filter(({ listing }) => listing[6]).map(async ({ id, listing }) => {
    const miner = await readMiner(BigInt(listing[2]));
    const rentalId = await publicClient.readContract({
      address: TAPEYIELD_CONTRACTS.marketplace,
      abi: marketplaceAbi,
      functionName: "currentRentalIdByMiner",
      args: [listing[2]]
    });
    let rental = null;
    if (rentalId > 0n) {
      const value = await publicClient.readContract({
        address: TAPEYIELD_CONTRACTS.marketplace,
        abi: marketplaceAbi,
        functionName: "rentals",
        args: [rentalId]
      });
      rental = { id: rentalId, renter: value[3], startsAt: Number(value[4]), endsAt: Number(value[5]), totalPrice: value[6] };
    }
    return {
      ...miner,
      listingId: id,
      paymentToken: listing[1],
      dailyRate: listing[3],
      minRentalDays: Number(listing[4]),
      maxRentalDays: Number(listing[5]),
      rental,
      isRented: Boolean(rental && rental.endsAt * 1000 > Date.now())
    };
  }));
}

export async function readAccountSnapshot(account) {
  const [usdt0Balance, shareBalance, maxWithdraw, voucherBalance, accountPower] = await Promise.all([
    publicClient.readContract({ address: TAPEYIELD_CONTRACTS.usdt0, abi: erc20Abi, functionName: "balanceOf", args: [account] }),
    publicClient.readContract({ address: TAPEYIELD_CONTRACTS.vault, abi: vaultAbi, functionName: "balanceOf", args: [account] }),
    publicClient.readContract({ address: TAPEYIELD_CONTRACTS.vault, abi: vaultAbi, functionName: "maxWithdraw", args: [account] }),
    publicClient.readContract({ address: TAPEYIELD_CONTRACTS.tapeOutRigVoucher, abi: rigVoucherAbi, functionName: "balanceOf", args: [account] }),
    publicClient.readContract({ address: TAPEYIELD_CONTRACTS.rigAdapter, abi: rigAdapterAbi, functionName: "getAccountPower", args: [account] })
  ]);
  const vaultAssets = shareBalance === 0n ? 0n : await publicClient.readContract({
    address: TAPEYIELD_CONTRACTS.vault,
    abi: vaultAbi,
    functionName: "convertToAssets",
    args: [shareBalance]
  });
  const ownedCount = Number(voucherBalance > 20n ? 20n : voucherBalance);
  const voucherIds = await Promise.all(Array.from({ length: ownedCount }, (_, index) => publicClient.readContract({
    address: TAPEYIELD_CONTRACTS.tapeOutRigVoucher,
    abi: rigVoucherAbi,
    functionName: "tokenOfOwnerByIndex",
    args: [account, BigInt(index)]
  })));
  const miners = await Promise.all(voucherIds.map(readMiner));
  return {
    usdt0Balance,
    shareBalance,
    vaultAssets,
    maxWithdraw,
    voucherBalance,
    accountPowerAvailable: accountPower[0],
    accountPower: accountPower[1],
    miners
  };
}

export async function previewDeposit(assets) {
  return publicClient.readContract({
    address: TAPEYIELD_CONTRACTS.vault,
    abi: vaultAbi,
    functionName: "previewDeposit",
    args: [assets]
  });
}

export async function previewWithdraw(assets) {
  return publicClient.readContract({
    address: TAPEYIELD_CONTRACTS.vault,
    abi: vaultAbi,
    functionName: "previewWithdraw",
    args: [assets]
  });
}

function walletClient(provider, account) {
  return createWalletClient({ account, chain: xLayer, transport: custom(provider) });
}

async function submitAndConfirm(provider, account, request) {
  const hash = await walletClient(provider, account).writeContract({ account, ...request });
  const receipt = await publicClient.waitForTransactionReceipt({ hash, confirmations: 1, timeout: 120_000 });
  if (receipt.status !== "success") throw new Error("Transaction reverted on X Layer");
  return { hash, receipt };
}

async function ensureAllowance(provider, account, spender, amount, onProgress) {
  const allowance = await publicClient.readContract({
    address: TAPEYIELD_CONTRACTS.usdt0,
    abi: erc20Abi,
    functionName: "allowance",
    args: [account, spender]
  });
  if (allowance >= amount) return null;
  if (allowance > 0n) {
    onProgress?.("Reset the existing USDT0 allowance");
    await submitAndConfirm(provider, account, {
      address: TAPEYIELD_CONTRACTS.usdt0,
      abi: erc20Abi,
      functionName: "approve",
      args: [spender, 0n]
    });
  }
  onProgress?.("Approve USDT0 in your wallet");
  return submitAndConfirm(provider, account, {
    address: TAPEYIELD_CONTRACTS.usdt0,
    abi: erc20Abi,
    functionName: "approve",
    args: [spender, amount]
  });
}

export async function depositToVault({ provider, account, amount, onProgress }) {
  const assets = parseUnits(amount, USDT0_DECIMALS);
  await ensureAllowance(provider, account, TAPEYIELD_CONTRACTS.vault, assets, onProgress);
  onProgress?.("Confirm the vault deposit");
  return submitAndConfirm(provider, account, {
    address: TAPEYIELD_CONTRACTS.vault,
    abi: vaultAbi,
    functionName: "deposit",
    args: [assets, account]
  });
}

export async function withdrawFromVault({ provider, account, amount, onProgress }) {
  const assets = parseUnits(amount, USDT0_DECIMALS);
  onProgress?.("Confirm the vault withdrawal");
  return submitAndConfirm(provider, account, {
    address: TAPEYIELD_CONTRACTS.vault,
    abi: vaultAbi,
    functionName: "withdraw",
    args: [assets, account, account]
  });
}

export async function createMarketplaceListing({ provider, account, voucherId, dailyRate, minDays, maxDays, onProgress }) {
  onProgress?.("Confirm the marketplace listing");
  return submitAndConfirm(provider, account, {
    address: TAPEYIELD_CONTRACTS.marketplace,
    abi: marketplaceAbi,
    functionName: "createListing",
    args: [toMinerId(voucherId), TAPEYIELD_CONTRACTS.usdt0, parseUnits(dailyRate, USDT0_DECIMALS), minDays, maxDays]
  });
}

export async function rentMarketplaceListing({ provider, account, listing, durationDays, onProgress }) {
  const totalPrice = listing.dailyRate * BigInt(durationDays);
  await ensureAllowance(provider, account, TAPEYIELD_CONTRACTS.marketplace, totalPrice, onProgress);
  onProgress?.("Confirm the miner rental");
  return submitAndConfirm(provider, account, {
    address: TAPEYIELD_CONTRACTS.marketplace,
    abi: marketplaceAbi,
    functionName: "rent",
    args: [listing.listingId, durationDays, totalPrice]
  });
}

export async function cancelMarketplaceListing({ provider, account, listingId, onProgress }) {
  onProgress?.("Confirm listing cancellation");
  return submitAndConfirm(provider, account, {
    address: TAPEYIELD_CONTRACTS.marketplace,
    abi: marketplaceAbi,
    functionName: "cancelListing",
    args: [listingId]
  });
}

export async function requestMinerUsage({ provider, account, listing, workloadReference, onProgress }) {
  if (!TAPEYIELD_CONTRACTS.rentalGate) {
    throw new Error("The rental access gate has not been deployed yet");
  }
  const normalizedReference = String(workloadReference || "").trim();
  if (normalizedReference.length < 4) throw new Error("Enter a workload reference of at least 4 characters");
  const workloadHash = keccak256(toBytes(normalizedReference));
  onProgress?.("Confirm the renter-only usage request");
  return submitAndConfirm(provider, account, {
    address: TAPEYIELD_CONTRACTS.rentalGate,
    abi: rentalGateAbi,
    functionName: "requestUsage",
    args: [listing.minerId, workloadHash]
  });
}

export function formatUsdt(value, displayDecimals = 2) {
  return Number(formatUnits(value || 0n, USDT0_DECIMALS)).toLocaleString(undefined, {
    minimumFractionDigits: displayDecimals,
    maximumFractionDigits: displayDecimals
  });
}

export function formatShares(value, displayDecimals = 4) {
  return Number(formatUnits(value || 0n, SHARE_DECIMALS)).toLocaleString(undefined, {
    minimumFractionDigits: displayDecimals,
    maximumFractionDigits: displayDecimals
  });
}

export function parseUsdt(value) {
  return parseUnits(String(value).replace(/,/g, "").trim(), USDT0_DECIMALS);
}

export function explorerTransactionUrl(hash) {
  return `${XLAYER_NETWORK.blockExplorerUrls[0]}/tx/${hash}`;
}
