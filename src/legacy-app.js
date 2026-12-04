import {
  cancelMarketplaceListing,
  createMarketplaceListing,
  depositToVault,
  explorerTransactionUrl,
  formatShares,
  formatUsdt,
  parseUsdt,
  previewDeposit,
  previewWithdraw,
  readAccountSnapshot,
  readMarketplaceListings,
  readNetworkMiners,
  readProtocolSnapshot,
  requestMinerUsage,
  rentMarketplaceListing,
  withdrawFromVault
} from "./contracts.js";
import {
  TAPEYIELD_CONTRACTS,
  TAPEYIELD_FEATURES,
  XLAYER_CHAIN_ID,
  ensureXLayer,
  findInjectedProvider,
  formatUnits,
  normalizeChainId,
  shortAddress,
  walletErrorMessage
} from "./xlayer.js";

let activities = [];

const state = {
  connected: false,
  account: null,
  provider: null,
  providerType: localStorage.getItem("tapeyield-wallet-provider") || null,
  wallet: null,
  chainId: null,
  okbBalance: 0n,
  listenersProvider: null,
  page: location.hash.replace("#", "") || "dashboard",
  activeListing: null,
  activeUsageListing: null,
  vaultMode: "withdraw",
  protocol: null,
  accountData: null,
  networkMiners: [],
  listings: [],
  busy: false,
  lastError: null
};

const qs = (selector, root = document) => root.querySelector(selector);
const qsa = (selector, root = document) => [...root.querySelectorAll(selector)];
const format = (value, digits = 0) => Number(value).toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
const nowSeconds = () => Math.floor(Date.now() / 1000);

function safeAmount(value) {
  const normalized = String(value || "").replace(/,/g, "").trim();
  if (!/^\d+(\.\d{0,6})?$/.test(normalized) || Number(normalized) <= 0) {
    throw new Error("Enter a valid USDT0 amount greater than zero");
  }
  return normalized;
}

function minerAvatar(miner) {
  return `<span class="miner-avatar" data-tone="${miner.color || "lime"}">${miner.initials}</span>`;
}

function powerLabel(value) {
  if (value === null || value === undefined) return "Unavailable";
  return BigInt(value).toLocaleString("en-US");
}

function minerStatus(miner) {
  if (!miner.verified) return "Unverified";
  if (miner.isRented) return `Rented until ${new Date(miner.rental.endsAt * 1000).toLocaleDateString()}`;
  return "Available";
}

function renderTopMiners() {
  const target = qs("#top-miners-body");
  if (!state.networkMiners.length) {
    target.innerHTML = `<tr><td colspan="5" class="empty-cell">No TapeOut rig data is currently available.</td></tr>`;
    return;
  }
  target.innerHTML = state.networkMiners.slice(0, 4).map(miner => `
    <tr>
      <td><div class="miner-cell">${minerAvatar(miner)}<span><strong>${miner.name}</strong><small>${miner.circuit}</small></span></div></td>
      <td><span class="status-chip ${miner.verified ? "" : "rented"}">${miner.verified ? "Verified" : "Unavailable"}</span></td>
      <td>${powerLabel(miner.power)}</td>
      <td class="lime">${miner.marksAvailable ? miner.marks.toLocaleString("en-US") : "Unavailable"}</td>
      <td>${miner.syncedAt ? new Date(miner.syncedAt * 1000).toLocaleDateString() : "Unknown"}</td>
    </tr>`).join("");
}

function renderRecent() {
  const target = qs("#recent-listings");
  const listings = state.listings.slice(-3).reverse();
  target.innerHTML = listings.length ? listings.map(miner => `
    <article class="mini-listing" data-rent="${miner.listingId}" tabindex="0">
      <div class="mini-listing-top">${minerAvatar(miner)}<div><h3>${miner.name}</h3><small>${miner.circuit} · ${miner.verified ? "Verified" : "Data unavailable"}</small></div></div>
      <div class="mini-listing-stats"><span>Raw power<strong>${powerLabel(miner.power)}</strong></span><span>Marks<strong>${miner.marksAvailable ? miner.marks.toLocaleString("en-US") : "—"}</strong></span><span>Rate<strong class="mini-listing-price">${formatUsdt(miner.dailyRate)} USDT0/day</strong></span></div>
    </article>`).join("") : `<div class="empty-state"><strong>No active listings yet</strong><p>Connect a wallet that owns a TapeOut Rig Voucher to create the first listing.</p></div>`;
}

function renderMarket() {
  const query = (qs("#market-search")?.value || "").toLowerCase();
  const activeFilter = qs(".filter.active")?.dataset.filter || "all";
  const sort = qs("#market-sort")?.value || "newest";
  const list = state.listings.filter(miner => {
    const searchable = `${miner.name} ${miner.circuit} ${miner.owner} ${miner.listingId}`.toLowerCase();
    if (!searchable.includes(query)) return false;
    if (activeFilter === "available") return !miner.isRented;
    if (activeFilter === "rented") return miner.isRented;
    return true;
  });
  list.sort((a, b) => sort === "price"
    ? Number(a.dailyRate - b.dailyRate)
    : sort === "power"
      ? Number(b.power - a.power)
      : Number(b.listingId - a.listingId));
  qs("#market-count").textContent = list.length;
  qs("#market-grid").innerHTML = list.length ? list.map(miner => `
    <article class="market-card">
      <div class="market-card-head">${minerAvatar(miner)}<div><h3>${miner.name}</h3><p>${miner.circuit} · X Layer</p></div><span class="verified-tick">${miner.verified ? "✓ Verified" : "Data unavailable"}</span></div>
      <div class="market-card-metrics"><div><span>Raw power</span><strong>${powerLabel(miner.power)}</strong></div><div><span>Marks</span><strong>${miner.marksAvailable ? miner.marks.toLocaleString("en-US") : "—"}</strong></div><div><span>Status</span><strong class="lime">${minerStatus(miner)}</strong></div></div>
      <div class="rent-terms"><span>Daily rate<strong>${formatUsdt(miner.dailyRate)} USDT0</strong><small>${miner.minRentalDays}–${miner.maxRentalDays} day term</small></span><b class="model-chip">Fixed price</b></div>
      ${(() => {
        const rentedByConnectedWallet = Boolean(
          miner.isRented &&
          state.account &&
          miner.rental?.renter?.toLowerCase() === state.account.toLowerCase()
        );
        if (rentedByConnectedWallet && TAPEYIELD_CONTRACTS.rentalGate) {
          return `<button class="button primary" data-use-miner="${miner.listingId}">Request miner usage</button>`;
        }
        if (rentedByConnectedWallet) {
          return `<button class="button secondary" disabled>Usage gate deployment pending</button>`;
        }
        return `<button class="button secondary" data-rent="${miner.listingId}" ${miner.isRented ? "disabled" : ""}>${miner.isRented ? "Currently rented" : "View &amp; rent"}</button>`;
      })()}
    </article>`).join("") : `<div class="empty-state market-empty"><strong>No active on-chain listings match</strong><p>Listings created through the TapeYield marketplace will appear here after confirmation.</p></div>`;

  const rates = state.listings.map(item => item.dailyRate);
  qs("#market-min-rate").textContent = rates.length ? `${formatUsdt(rates.reduce((a, b) => a < b ? a : b))} USDT0/day` : "—";
}

function renderOwned() {
  const miners = state.accountData?.miners || [];
  const target = qs("#owned-list");
  if (!state.connected) {
    target.innerHTML = `<div class="empty-state"><strong>Wallet not connected</strong><p>Connect on X Layer to read your TapeOut Rig Vouchers.</p></div>`;
    return;
  }
  if (!miners.length) {
    target.innerHTML = `<div class="empty-state"><strong>No TapeOut rigs found</strong><p>This address does not currently own an enumerable Rig Voucher on X Layer.</p></div>`;
    return;
  }
  target.innerHTML = miners.map(miner => {
    const listing = state.listings.find(item => item.minerId.toLowerCase() === miner.minerId.toLowerCase());
    return `
      <article class="owned-card">
        <div class="miner-cell">${minerAvatar(miner)}<span><strong>${miner.name}</strong><small>${miner.circuit} · ${miner.verified ? "Credential verified" : "Credential data unavailable"}</small></span></div>
        <div class="owned-stat"><span>Raw power</span><strong>${powerLabel(miner.power)}</strong></div>
        <div class="owned-stat"><span>Marks</span><strong class="lime">${miner.marksAvailable ? miner.marks.toLocaleString("en-US") : "Unavailable"}</strong></div>
        <div class="owned-stat"><span>Status</span><strong>${listing ? minerStatus(listing) : "Unlisted"}</strong></div>
        <div class="owned-actions">${listing
          ? `<button class="button secondary" data-cancel-listing="${listing.listingId}">Cancel listing</button>`
          : `<button class="button primary" data-list-miner="${miner.voucherId}">List for rent</button>`}
        </div>
      </article>`;
  }).join("");
}

function renderAllocation() {
  const protocol = state.protocol;
  const target = qs("#allocation-list");
  if (!protocol) {
    target.innerHTML = `<div class="empty-state"><p>Loading vault accounting…</p></div>`;
    return;
  }
  const total = protocol.totalAssets;
  const idleShare = total > 0n ? Number(protocol.availableLiquidity * 10000n / total) / 100 : 0;
  const allocatedShare = total > 0n ? Number(protocol.allocatedAssets * 10000n / total) / 100 : 0;
  target.innerHTML = [
    { name: "Idle liquidity", initials: "IL", value: protocol.availableLiquidity, share: idleShare },
    { name: "Miner allocations", initials: "MA", value: protocol.allocatedAssets, share: allocatedShare }
  ].map(item => `<div class="allocation-row"><div class="miner-cell"><span class="miner-avatar">${item.initials}</span><span><strong>${item.name}</strong><small>${formatUsdt(item.value)} USDT0</small></span></div><span class="allocation-progress"><i style="width:${Math.min(item.share, 100)}%"></i></span><strong>${format(item.share, 2)}%</strong><span>On-chain</span></div>`).join("");
}

function renderActivity() {
  let lastDay = "";
  const target = qs("#activity-feed");
  target.innerHTML = activities.length ? activities.map(item => {
    const day = item.day !== lastDay ? `<div class="activity-day">${item.day}</div>` : "";
    lastDay = item.day;
    const copy = item.url ? `<a href="${item.url}" target="_blank" rel="noreferrer">${item.copy} View transaction ↗</a>` : `<p>${item.copy}</p>`;
    return `${day}<article class="activity-item ${item.unread ? "unread" : ""}"><span class="activity-icon">${item.icon}</span><div class="activity-copy"><strong>${item.title}</strong>${copy}</div><time class="activity-time">${item.time}</time></article>`;
  }).join("") : `<div class="empty-state"><strong>No session transactions</strong><p>Confirmed TapeYield transactions from this browser session will appear here with explorer links.</p></div>`;
  const unread = activities.filter(activity => activity.unread).length;
  qsa(".notification-badge").forEach(element => { element.textContent = unread; element.hidden = unread === 0; });
  qsa(".unread-dot").forEach(element => { element.hidden = unread === 0; });
}

function updateProtocolUI() {
  const protocol = state.protocol;
  if (!protocol) return;
  qs("#block-number").textContent = protocol.blockNumber.toLocaleString("en-US");
  qs("#metric-tvl").textContent = `${formatUsdt(protocol.totalAssets)} USDT0`;
  qs("#metric-power").textContent = protocol.totalPowerAvailable ? powerLabel(protocol.totalPower) : "Unavailable";
  qs("#metric-miners").textContent = protocol.totalSupply.toLocaleString("en-US");
  qs("#metric-listings").textContent = protocol.listingCount.toLocaleString("en-US");
  qsa("[data-vault-total-assets]").forEach(element => { element.textContent = `${formatUsdt(protocol.totalAssets)} USDT0`; });
  qsa("[data-vault-liquidity]").forEach(element => { element.textContent = `${formatUsdt(protocol.availableLiquidity)} USDT0`; });
  qsa("[data-vault-performance-fee]").forEach(element => { element.textContent = `${format(Number(protocol.performanceFeeBps) / 100, 2)}%`; });
  qs("#marketplace-fee").textContent = `${format(Number(protocol.platformFeeBps) / 100, 2)}%`;
  qs("#last-updated").textContent = "just now";
}

function updateAccountUI() {
  const data = state.accountData;
  qs("#owned-count").textContent = data ? data.voucherBalance.toLocaleString("en-US") : "0";
  qs("#owner-power").textContent = data?.accountPowerAvailable ? powerLabel(data.accountPower) : "—";
  qs("#owner-vault-assets").textContent = data ? `${formatUsdt(data.vaultAssets)} USDT0` : "0.00 USDT0";
  qs("#owner-shares").textContent = data ? `${formatShares(data.shareBalance)} tySHARE` : "0.0000 tySHARE";
  renderOwned();
}

function updateWalletUI() {
  const accountLabel = shortAddress(state.account);
  const walletLabel = state.connected ? accountLabel : state.account ? "Switch to X Layer" : "Connect wallet";
  const usdt0Balance = state.accountData?.usdt0Balance || 0n;
  const vaultBalance = state.accountData?.maxWithdraw || 0n;
  qsa(".wallet-label").forEach(element => { element.textContent = walletLabel; });
  qs("#wallet-button").classList.toggle("connected", state.connected);
  qs("#wallet-button").classList.toggle("wrong-network", Boolean(state.account && !state.connected));
  qs("#wallet-button").title = state.connected
    ? `${state.wallet} · ${state.account} · ${formatUnits(state.okbBalance, 18, 4)} OKB`
    : state.account ? "Switch this wallet to X Layer mainnet" : "Connect OKX Wallet, MetaMask, or another EVM wallet";
  qs("#miner-wallet-banner").classList.toggle("hidden", state.connected);
  qs("#wallet-balance").textContent = `${formatUsdt(state.vaultMode === "deposit" ? usdt0Balance : vaultBalance)} USDT0`;
  qs("#modal-balance").textContent = `${formatUsdt(usdt0Balance)} USDT0`;
  qs('[data-action="quick-vault-action"]').textContent = state.connected
    ? `${state.vaultMode === "deposit" ? "Deposit" : "Withdraw"} USDT0`
    : `${state.account ? "Switch network" : "Connect wallet"} to ${state.vaultMode}`;
  qs('[data-action="confirm-deposit"]').textContent = TAPEYIELD_FEATURES.vaultDeposits
    ? state.connected ? "Deposit USDT0" : "Connect wallet to deposit"
    : "Deposits disabled — operator onboarding pending";
  qs('[data-action="confirm-rental"]').textContent = state.connected ? "Rent on X Layer" : "Connect wallet to rent";
  qs('[data-action="confirm-usage"]').textContent = state.connected ? "Submit gated request" : "Connect wallet to request usage";
  if (!TAPEYIELD_FEATURES.vaultDeposits) {
    qsa('[data-vault-tab="deposit"], [data-action="confirm-deposit"], [data-action="open-deposit"]').forEach(element => {
      element.disabled = true;
    });
  }
  const networkPill = qs("#network-pill");
  networkPill?.classList.toggle("connected", state.connected);
  networkPill?.classList.toggle("wrong-network", Boolean(state.account && !state.connected));
  qs("#network-label").textContent = state.connected ? "X Layer" : state.account ? "Wrong network" : "X Layer";
  qs("#activity-wallet").textContent = accountLabel || "Not connected";
  qs("#wallet-integration-status").textContent = state.connected ? `On-chain actions live · ${accountLabel}` : "Live X Layer reads · connect to transact";
  updateAccountUI();
}

function navigate(page, updateHash = true) {
  const valid = qs(`#page-${page}`) ? page : "dashboard";
  state.page = valid;
  qsa(".page").forEach(element => element.classList.toggle("active", element.id === `page-${valid}`));
  qsa("[data-page]").forEach(element => element.classList.toggle("active", element.dataset.page === valid));
  if (updateHash) history.replaceState(null, "", `#${valid}`);
  document.title = `${qs(`#page-${valid}`).dataset.title} — TapeYield`;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function openModal(id) {
  qs("#modal-backdrop").hidden = false;
  const modal = qs(`#${id}`);
  modal.hidden = false;
  document.body.style.overflow = "hidden";
  setTimeout(() => qs("button, input, select", modal)?.focus(), 20);
}

function closeModals() {
  qsa(".modal").forEach(modal => { modal.hidden = true; });
  qs("#modal-backdrop").hidden = true;
  document.body.style.overflow = "";
}

function showToast(message, type = "info") {
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;
  qs("#toast-region").append(toast);
  setTimeout(() => toast.classList.add("out"), 4300);
  setTimeout(() => toast.remove(), 4600);
}

function transactionError(error) {
  const message = walletErrorMessage(error);
  if (message.includes("insufficient allowance")) return "USDT0 approval was insufficient";
  if (message.includes("PriceExceedsLimit")) return "The listing price changed; refresh and try again";
  if (message.includes("user rejected") || message.includes("User rejected")) return "Wallet request was cancelled";
  return message.replace(/^ContractFunctionExecutionError:\s*/, "");
}

function addTransactionActivity(icon, title, copy, hash) {
  activities.unshift({ day: "Today", icon, title, copy, url: explorerTransactionUrl(hash), time: "now", unread: true });
  renderActivity();
}

async function withTransaction(label, operation, onSuccess) {
  if (state.busy) return;
  state.busy = true;
  qsa("button").forEach(button => { if (button.matches('[data-action="confirm-deposit"], [data-action="confirm-rental"], [data-action="confirm-usage"], [data-action="quick-vault-action"], #listing-form button[type="submit"]')) button.disabled = true; });
  try {
    await ensureXLayer(state.provider);
    state.chainId = XLAYER_CHAIN_ID;
    state.connected = true;
    const result = await operation(message => showToast(message));
    showToast(`${label} confirmed on X Layer`, "success");
    onSuccess(result);
    closeModals();
    await safeRefresh();
  } catch (error) {
    console.error(error);
    showToast(transactionError(error), "error");
  } finally {
    state.busy = false;
    qsa("button").forEach(button => { if (button.matches('[data-action="confirm-deposit"], [data-action="confirm-rental"], [data-action="confirm-usage"], [data-action="quick-vault-action"], #listing-form button[type="submit"]')) button.disabled = false; });
    updateWalletUI();
  }
}

async function requireWallet() {
  if (state.connected) return true;
  return connectWallet();
}

async function connectWallet() {
  if (state.connected) {
    await safeRefresh();
    showToast(`${state.wallet} connected on X Layer`);
    return true;
  }
  if (state.account && state.provider) {
    try {
      await ensureXLayer(state.provider);
      state.chainId = XLAYER_CHAIN_ID;
      state.connected = true;
      await safeRefresh();
      showToast("Wallet switched to X Layer mainnet");
      return true;
    } catch (error) {
      showToast(walletErrorMessage(error), "error");
      return false;
    }
  }
  openModal("wallet-modal");
  return false;
}

function walletName(providerType) {
  return providerType === "okx" ? "OKX Wallet" : "Browser Wallet";
}

function clearWalletState() {
  state.connected = false;
  state.account = null;
  state.chainId = null;
  state.okbBalance = 0n;
  state.accountData = null;
  updateWalletUI();
}

async function refreshOnChainData() {
  const [protocol, networkMiners, listings] = await Promise.all([
    readProtocolSnapshot(),
    readNetworkMiners(),
    readMarketplaceListings()
  ]);
  state.protocol = protocol;
  state.networkMiners = networkMiners;
  state.listings = listings;
  if (state.provider && state.account && state.connected) {
    const [accountData, okbBalance] = await Promise.all([
      readAccountSnapshot(state.account),
      state.provider.request({ method: "eth_getBalance", params: [state.account, "latest"] }).then(BigInt)
    ]);
    state.accountData = accountData;
    state.okbBalance = okbBalance;
  }
  updateProtocolUI();
  renderTopMiners();
  renderRecent();
  renderMarket();
  renderOwned();
  renderAllocation();
  populateListingMiners();
  updateWalletUI();
}

async function safeRefresh() {
  try {
    await refreshOnChainData();
    state.lastError = null;
  } catch (error) {
    const wasUnavailable = Boolean(state.lastError);
    state.lastError = error;
    console.error("Unable to refresh X Layer data", error);
    qs("#last-updated").textContent = "unavailable";
    if (!wasUnavailable) showToast("X Layer data could not be refreshed. Check your connection.", "error");
  }
}

function bindProviderListeners(provider) {
  if (!provider?.on || state.listenersProvider === provider) return;
  state.listenersProvider = provider;
  provider.on("accountsChanged", async accounts => {
    if (!accounts?.length) {
      clearWalletState();
      showToast("Wallet disconnected");
      return;
    }
    state.account = accounts[0];
    state.connected = state.chainId === XLAYER_CHAIN_ID;
    await safeRefresh();
  });
  provider.on("chainChanged", async chainId => {
    state.chainId = normalizeChainId(chainId);
    state.connected = Boolean(state.account && state.chainId === XLAYER_CHAIN_ID);
    if (state.connected) await safeRefresh();
    else updateWalletUI();
    showToast(state.connected ? "Connected to X Layer mainnet" : "Switch to X Layer to continue");
  });
  provider.on("disconnect", () => clearWalletState());
}

async function connectSelectedWallet(providerType) {
  const provider = findInjectedProvider(providerType, window);
  if (!provider) {
    showToast(providerType === "okx" ? "OKX Wallet was not detected" : "No compatible browser wallet was detected", "error");
    return;
  }
  try {
    const accounts = await provider.request({ method: "eth_requestAccounts" });
    if (!accounts?.[0]) throw new Error("Wallet returned no account");
    await ensureXLayer(provider);
    state.provider = provider;
    state.providerType = providerType;
    state.wallet = walletName(providerType);
    state.account = accounts[0];
    state.chainId = XLAYER_CHAIN_ID;
    state.connected = true;
    localStorage.setItem("tapeyield-wallet-provider", providerType);
    bindProviderListeners(provider);
    closeModals();
    await safeRefresh();
    showToast(`${state.wallet} connected to X Layer`, "success");
  } catch (error) {
    showToast(walletErrorMessage(error), "error");
  }
}

async function restoreWallet() {
  if (!state.providerType) return updateWalletUI();
  const provider = findInjectedProvider(state.providerType, window);
  if (!provider) return updateWalletUI();
  try {
    const [accounts, chainId] = await Promise.all([
      provider.request({ method: "eth_accounts" }),
      provider.request({ method: "eth_chainId" })
    ]);
    state.provider = provider;
    state.wallet = walletName(state.providerType);
    state.account = accounts?.[0] || null;
    state.chainId = normalizeChainId(chainId);
    state.connected = Boolean(state.account && state.chainId === XLAYER_CHAIN_ID);
    bindProviderListeners(provider);
    if (state.connected) await safeRefresh();
  } catch (error) {
    console.warn("Unable to restore wallet session", error);
  }
  updateWalletUI();
}

function showRent(listingId) {
  const listing = state.listings.find(item => item.listingId === BigInt(listingId));
  if (!listing || listing.isRented) return;
  state.activeListing = listing;
  qs("#rent-miner-name").textContent = listing.name;
  qs("#rent-summary").innerHTML = `${minerAvatar(listing)}<div><strong>${listing.name}</strong><span>Power ${powerLabel(listing.power)} · ${listing.verified ? "Verified" : "Data unavailable"}</span></div>`;
  const duration = qs("#rent-duration");
  duration.min = listing.minRentalDays;
  duration.max = listing.maxRentalDays;
  duration.value = listing.minRentalDays;
  updateRentalPreview();
  openModal("rent-modal");
  updateWalletUI();
}

async function showUsage(listingId) {
  if (!await requireWallet()) return;
  const listing = state.listings.find(item => item.listingId === BigInt(listingId));
  const isActiveRenter = Boolean(
    listing?.isRented &&
    listing.rental?.renter?.toLowerCase() === state.account?.toLowerCase()
  );
  if (!isActiveRenter) {
    showToast("This wallet does not hold the active rental for that miner", "error");
    return;
  }
  if (!TAPEYIELD_CONTRACTS.rentalGate) {
    showToast("The rental access gate is awaiting mainnet deployment", "error");
    return;
  }
  state.activeUsageListing = listing;
  qs("#usage-miner-name").textContent = listing.name;
  qs("#usage-workload-reference").value = "";
  openModal("usage-modal");
}

function updateRentalPreview() {
  if (!state.activeListing) return;
  const days = Number(qs("#rent-duration").value || 0);
  const valid = Number.isInteger(days) && days >= state.activeListing.minRentalDays && days <= state.activeListing.maxRentalDays;
  qs("#rent-subtotal").textContent = valid ? `${formatUsdt(state.activeListing.dailyRate * BigInt(days))} USDT0` : "Invalid duration";
  qs("#rent-duration-help").textContent = `Allowed: ${state.activeListing.minRentalDays}–${state.activeListing.maxRentalDays} days`;
}

function populateListingMiners(selectedVoucherId = null) {
  const select = qs("#listing-miner");
  if (!select) return;
  const listedIds = new Set(state.listings.map(item => item.minerId.toLowerCase()));
  const eligible = (state.accountData?.miners || []).filter(miner => !listedIds.has(miner.minerId.toLowerCase()));
  select.innerHTML = eligible.length
    ? eligible.map(miner => `<option value="${miner.voucherId}">${miner.name} · ${miner.circuit}</option>`).join("")
    : `<option value="">No unlisted rigs available</option>`;
  if (selectedVoucherId !== null) select.value = String(selectedVoucherId);
}

async function openListing(voucherId = null) {
  if (!await requireWallet()) return;
  populateListingMiners(voucherId);
  if (!qs("#listing-miner").value) {
    showToast("This wallet has no unlisted TapeOut Rig Voucher", "error");
    return;
  }
  openModal("listing-modal");
  updateListingPreview();
}

async function submitListing() {
  if (!await requireWallet()) return;
  const voucherId = qs("#listing-miner").value;
  const dailyRate = safeAmount(qs("#listing-price").value);
  const minDays = Number(qs("#listing-min-days").value);
  const maxDays = Number(qs("#listing-max-days").value);
  if (!voucherId) throw new Error("Select an unlisted TapeOut rig");
  if (!Number.isInteger(minDays) || !Number.isInteger(maxDays) || minDays < 1 || maxDays < minDays || maxDays > 365) {
    throw new Error("Rental duration must be between 1 and 365 days, with maximum not below minimum");
  }
  await withTransaction("Listing", onProgress => createMarketplaceListing({
    provider: state.provider,
    account: state.account,
    voucherId: BigInt(voucherId),
    dailyRate,
    minDays,
    maxDays,
    onProgress
  }), result => addTransactionActivity("⌘", "Miner listed", `Rig #${voucherId} is live at ${dailyRate} USDT0 per day.`, result.hash));
}

async function submitRental() {
  if (!await requireWallet() || !state.activeListing) return;
  const durationDays = Number(qs("#rent-duration").value);
  if (!Number.isInteger(durationDays) || durationDays < state.activeListing.minRentalDays || durationDays > state.activeListing.maxRentalDays) {
    showToast(`Choose ${state.activeListing.minRentalDays}–${state.activeListing.maxRentalDays} rental days`, "error");
    return;
  }
  const listing = state.activeListing;
  await withTransaction("Rental", onProgress => rentMarketplaceListing({
    provider: state.provider,
    account: state.account,
    listing,
    durationDays,
    onProgress
  }), result => addTransactionActivity("✓", "Miner rental started", `${listing.name} was rented for ${durationDays} days.`, result.hash));
}

async function submitUsage() {
  if (!await requireWallet() || !state.activeUsageListing) return;
  const workloadReference = qs("#usage-workload-reference").value.trim();
  if (workloadReference.length < 4) {
    showToast("Enter a workload reference of at least 4 characters", "error");
    return;
  }
  const listing = state.activeUsageListing;
  await withTransaction("Usage request", onProgress => requestMinerUsage({
    provider: state.provider,
    account: state.account,
    listing,
    workloadReference,
    onProgress
  }), result => addTransactionActivity(
    "⌁",
    "Renter usage requested",
    `${listing.name} accepted a renter-only workload commitment.`,
    result.hash
  ));
}

async function submitVault(mode, source) {
  if (mode === "deposit" && !TAPEYIELD_FEATURES.vaultDeposits) {
    showToast("Vault V2 deposits will open after a real miner operator is approved", "error");
    return;
  }
  if (!await requireWallet()) return;
  let amount;
  try {
    amount = safeAmount(source.value);
    const raw = parseUsdt(amount);
    const available = mode === "deposit" ? state.accountData.usdt0Balance : state.accountData.maxWithdraw;
    if (raw > available) throw new Error(`Amount exceeds your available ${mode === "deposit" ? "USDT0 balance" : "vault liquidity"}`);
  } catch (error) {
    showToast(error.message, "error");
    return;
  }
  const operation = mode === "deposit" ? depositToVault : withdrawFromVault;
  const title = mode === "deposit" ? "Vault deposit" : "Vault withdrawal";
  await withTransaction(title, onProgress => operation({ provider: state.provider, account: state.account, amount, onProgress }), result => {
    addTransactionActivity(mode === "deposit" ? "◉" : "↙", `${title} confirmed`, `${amount} USDT0 ${mode === "deposit" ? "was deposited" : "was withdrawn"}.`, result.hash);
  });
}

async function cancelListing(listingId) {
  if (!await requireWallet()) return;
  await withTransaction("Listing cancellation", onProgress => cancelMarketplaceListing({
    provider: state.provider,
    account: state.account,
    listingId: BigInt(listingId),
    onProgress
  }), result => addTransactionActivity("×", "Listing cancelled", `Listing #${listingId} was removed from the marketplace.`, result.hash));
}

async function updateVaultPreview(source = qs("#vault-quick-amount")) {
  let assets;
  try {
    assets = parseUsdt(safeAmount(source.value));
  } catch {
    qs("#share-preview").textContent = "—";
    return;
  }
  try {
    const shares = state.vaultMode === "deposit" ? await previewDeposit(assets) : await previewWithdraw(assets);
    if (source === qs("#vault-quick-amount")) {
      qs("#receive-label").textContent = state.vaultMode === "deposit" ? "You receive" : "Shares burned";
      qs("#share-preview").textContent = `${formatShares(shares)} tySHARE`;
      qs("#yield-preview").textContent = "Not reported on-chain";
    } else {
      qs("#deposit-yield").textContent = `${formatShares(shares)} tySHARE`;
    }
  } catch {
    qs("#share-preview").textContent = "Unavailable";
  }
}

function updateListingPreview() {
  const price = Number(qs("#listing-price").value) || 0;
  const days = Number(qs("#listing-min-days").value) || 0;
  const gross = price * days;
  const feeBps = Number(state.protocol?.platformFeeBps || 150n);
  qs("#listing-gross").textContent = `${format(gross, 2)} USDT0`;
  qs("#listing-fee").textContent = `${format(gross * feeBps / 10000, 2)} USDT0`;
  qs("#listing-net").textContent = `${format(gross * (10000 - feeBps) / 10000, 2)} USDT0`;
}

let initialized = false;

export function initTapeYield() {
  if (initialized) return;
  initialized = true;

  document.addEventListener("click", async event => {
    const pageButton = event.target.closest("[data-page]");
    if (pageButton) navigate(pageButton.dataset.page);
    const rentButton = event.target.closest("[data-rent]");
    if (rentButton) showRent(rentButton.dataset.rent);
    const usageButton = event.target.closest("[data-use-miner]");
    if (usageButton) await showUsage(usageButton.dataset.useMiner);
    const listButton = event.target.closest("[data-list-miner]");
    if (listButton) await openListing(listButton.dataset.listMiner);
    const cancelButton = event.target.closest("[data-cancel-listing]");
    if (cancelButton) await cancelListing(cancelButton.dataset.cancelListing);
    const action = event.target.closest("[data-action]")?.dataset.action;
    if (!action) return;
    if (action === "close-modal") closeModals();
    if (action === "connect-wallet") await connectWallet();
    if (action === "open-deposit") {
      if (!TAPEYIELD_FEATURES.vaultDeposits) showToast("Vault deposits are not open during the marketplace-first pilot", "error");
      else { openModal("deposit-modal"); updateWalletUI(); await updateVaultPreview(qs("#deposit-amount")); }
    }
    if (action === "open-listing") await openListing();
    if (action === "confirm-deposit") await submitVault("deposit", qs("#deposit-amount"));
    if (action === "quick-vault-action") await submitVault(state.vaultMode, qs("#vault-quick-amount"));
    if (action === "confirm-rental") await submitRental();
    if (action === "confirm-usage") await submitUsage();
  });

  qs("#wallet-button").addEventListener("click", connectWallet);
  qs("#notifications-button").addEventListener("click", () => navigate("activity"));
  qs("#modal-backdrop").addEventListener("click", closeModals);
  qsa(".wallet-option").forEach(button => button.addEventListener("click", () => connectSelectedWallet(button.dataset.wallet)));
  document.addEventListener("keydown", event => { if (event.key === "Escape") closeModals(); });
  document.addEventListener("keydown", event => {
    const target = event.target.closest?.('[data-rent][tabindex="0"]');
    if (target && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      showRent(target.dataset.rent);
    }
  });
  window.addEventListener("hashchange", () => navigate(location.hash.replace("#", ""), false));

  qsa(".filter").forEach(button => button.addEventListener("click", () => {
    qsa(".filter").forEach(element => element.classList.remove("active"));
    button.classList.add("active");
    renderMarket();
  }));
  qs("#market-search").addEventListener("input", renderMarket);
  qs("#market-sort").addEventListener("change", renderMarket);

  qsa("[data-vault-tab]").forEach(button => button.addEventListener("click", async () => {
    if (button.dataset.vaultTab === "deposit" && !TAPEYIELD_FEATURES.vaultDeposits) return;
    state.vaultMode = button.dataset.vaultTab;
    qsa("[data-vault-tab]").forEach(element => element.classList.toggle("active", element === button));
    updateWalletUI();
    await updateVaultPreview();
  }));
  qsa("[data-quick]").forEach(button => button.addEventListener("click", async () => {
    qs("#vault-quick-amount").value = format(button.dataset.quick);
    await updateVaultPreview();
  }));
  qs("#max-button").addEventListener("click", async event => {
    event.preventDefault();
    const value = state.vaultMode === "deposit" ? state.accountData?.usdt0Balance : state.accountData?.maxWithdraw;
    qs("#vault-quick-amount").value = value ? formatUsdt(value, 6).replace(/,/g, "") : "0";
    await updateVaultPreview();
  });
  qs("#vault-quick-amount").addEventListener("input", event => updateVaultPreview(event.target));
  qs("#deposit-amount").addEventListener("input", event => updateVaultPreview(event.target));
  qs("#rent-duration").addEventListener("input", updateRentalPreview);
  qs("#listing-price").addEventListener("input", updateListingPreview);
  qs("#listing-min-days").addEventListener("input", updateListingPreview);
  qs("#listing-form").addEventListener("submit", async event => {
    event.preventDefault();
    try { await submitListing(); } catch (error) { showToast(error.message, "error"); }
  });
  qs("#mark-read").addEventListener("click", () => {
    activities = activities.map(activity => ({ ...activity, unread: false }));
    renderActivity();
    showToast("Session notifications marked as read");
  });

  renderActivity();
  renderTopMiners();
  renderRecent();
  renderMarket();
  renderOwned();
  renderAllocation();
  updateWalletUI();
  updateListingPreview();
  navigate(state.page, false);
  safeRefresh();
  restoreWallet();
  setInterval(() => safeRefresh(), 30_000);
}
