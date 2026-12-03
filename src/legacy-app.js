import {
  XLAYER_CHAIN_ID,
  ensureXLayer,
  findInjectedProvider,
  formatUnits,
  normalizeChainId,
  readUsdt0Balance,
  shortAddress,
  walletErrorMessage
} from "./xlayer.js";

const miners = [
  { id: "vector", name: "Vector-7", circuit: "CIR-0x8F21", initials: "V7", efficiency: 99.2, hash: 184.6, yield: 22.8, price: 42, duration: 14, model: "fixed", status: "Available", color: "lime" },
  { id: "helix", name: "Helix Prime", circuit: "CIR-0x1A72", initials: "HP", efficiency: 98.7, hash: 156.2, yield: 21.4, price: 39, duration: 7, model: "fixed", status: "Available", color: "cyan" },
  { id: "nebula", name: "Nebula Core", circuit: "CIR-0x42C9", initials: "NC", efficiency: 97.9, hash: 221.8, yield: 20.9, price: 15, duration: 30, model: "share", status: "Available", color: "orange" },
  { id: "atlas", name: "Atlas-11", circuit: "CIR-0x77D4", initials: "A11", efficiency: 96.8, hash: 127.4, yield: 19.6, price: 31, duration: 14, model: "fixed", status: "Available", color: "lime" },
  { id: "quartz", name: "Quartz-X", circuit: "CIR-0x9B11", initials: "QX", efficiency: 95.6, hash: 98.7, yield: 18.7, price: 12, duration: 30, model: "share", status: "Available", color: "cyan" },
  { id: "flux", name: "Flux Node", circuit: "CIR-0x5E08", initials: "FN", efficiency: 94.9, hash: 112.5, yield: 17.8, price: 24, duration: 7, model: "fixed", status: "Available", color: "orange" }
];

const ownedMiners = [
  { ...miners[0], rewards: 684.32, ownerStatus: "Idle" },
  { ...miners[2], rewards: 412.18, ownerStatus: "Rented · 8d left" },
  { ...miners[3], rewards: 188.12, ownerStatus: "Listed" }
];

const allocation = [
  { name: "Vector-7", circuit: "CIR-0x8F21", initials: "V7", share: 28, efficiency: 99.2, status: "Mining" },
  { name: "Helix Prime", circuit: "CIR-0x1A72", initials: "HP", share: 23, efficiency: 98.7, status: "Mining" },
  { name: "Nebula Core", circuit: "CIR-0x42C9", initials: "NC", share: 19, efficiency: 97.9, status: "Mining" },
  { name: "Atlas-11", circuit: "CIR-0x77D4", initials: "A11", share: 16, efficiency: 96.8, status: "Mining" },
  { name: "8 more miners", circuit: "Diversified tail", initials: "+8", share: 14, efficiency: 95.4, status: "Active" }
];

let activities = [
  { day: "Today", icon: "↗", title: "Vault allocation updated", copy: "Capital rotated into Vector-7 after its efficiency reached 99.2%.", time: "2h ago", unread: true },
  { day: "Today", icon: "+", title: "Yield harvested", copy: "42.86 BEM was harvested and compounded into your position.", time: "5h ago", unread: true },
  { day: "Today", icon: "◇", title: "Rental payment received", copy: "Nebula Core generated a 142.00 USDT rental payment.", time: "8h ago", unread: true },
  { day: "Yesterday", icon: "✓", title: "Miner rental started", copy: "Nebula Core was rented for 14 days by 0x92b1...18e4.", time: "1d ago", unread: false },
  { day: "Yesterday", icon: "◉", title: "Vault deposit confirmed", copy: "1,000.00 USDT was deposited into the Auto Yield Vault.", time: "1d ago", unread: false },
  { day: "Nov 23", icon: "⌘", title: "Atlas-11 listed", copy: "Your 14-day fixed-price listing is live on the marketplace.", time: "3d ago", unread: false }
];

const state = {
  connected: false,
  account: null,
  provider: null,
  providerType: localStorage.getItem("tapeyield-wallet-provider") || null,
  wallet: null,
  chainId: null,
  usdt0Balance: 0n,
  okbBalance: 0n,
  listenersProvider: null,
  page: location.hash.replace("#", "") || "dashboard",
  activeMiner: null,
  vaultMode: "deposit"
};

const qs = (selector, root = document) => root.querySelector(selector);
const qsa = (selector, root = document) => [...root.querySelectorAll(selector)];
const format = (value, digits = 0) => Number(value).toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });

function minerAvatar(miner) {
  return `<span class="miner-avatar" data-tone="${miner.color || "lime"}">${miner.initials}</span>`;
}

function renderTopMiners() {
  qs("#top-miners-body").innerHTML = miners.slice(0, 4).map((m, index) => `
    <tr data-rent="${m.id}">
      <td><div class="miner-cell">${minerAvatar(m)}<span><strong>${m.name}</strong><small>${m.circuit}</small></span></div></td>
      <td><div class="efficiency"><span>${m.efficiency}%</span><span class="efficiency-bar"><i style="width:${m.efficiency}%"></i></span></div></td>
      <td>${m.hash} TH/s</td><td class="lime">${m.yield}%</td>
      <td><span class="status-chip ${index === 2 ? "rented" : ""}">${index === 2 ? "Rented" : "Available"}</span></td>
    </tr>`).join("");
}

function renderRecent() {
  qs("#recent-listings").innerHTML = miners.slice(0, 3).map(m => `
    <article class="mini-listing" data-rent="${m.id}" tabindex="0">
      <div class="mini-listing-top">${minerAvatar(m)}<div><h3>${m.name}</h3><small>${m.circuit} · Verified</small></div></div>
      <div class="mini-listing-stats"><span>Efficiency<strong>${m.efficiency}%</strong></span><span>Hashrate<strong>${m.hash} TH/s</strong></span><span>Terms<strong class="mini-listing-price">${m.model === "share" ? `${m.price}% share` : `${m.price} BEM/day`}</strong></span></div>
    </article>`).join("");
}

function renderMarket() {
  const query = (qs("#market-search")?.value || "").toLowerCase();
  const activeFilter = qs(".filter.active")?.dataset.filter || "all";
  const sort = qs("#market-sort")?.value || "efficiency";
  const list = miners.filter(m => (activeFilter === "all" || m.model === activeFilter) && `${m.name} ${m.circuit}`.toLowerCase().includes(query));
  list.sort((a, b) => sort === "price" ? a.price - b.price : sort === "yield" ? b.yield - a.yield : b.efficiency - a.efficiency);
  qs("#market-count").textContent = list.length;
  qs("#market-grid").innerHTML = list.length ? list.map(m => `
    <article class="market-card">
      <div class="market-card-head">${minerAvatar(m)}<div><h3>${m.name}</h3><p>${m.circuit} · X Layer</p></div><span class="verified-tick">✓ Verified</span></div>
      <div class="market-card-metrics"><div><span>Efficiency</span><strong>${m.efficiency}%</strong></div><div><span>Hashrate</span><strong>${m.hash} TH/s</strong></div><div><span>Projected yield</span><strong class="lime">${m.yield}%</strong></div></div>
      <div class="rent-terms"><span>${m.model === "fixed" ? "Rental price" : "Owner share"}<strong>${m.model === "fixed" ? `${m.price} BEM/day` : `${m.price}% of yield`}</strong><small>${m.duration}-day term</small></span><b class="model-chip">${m.model === "fixed" ? "Fixed price" : "Revenue share"}</b></div>
      <button class="button secondary" data-rent="${m.id}">View &amp; rent</button>
    </article>`).join("") : `<div class="panel" style="grid-column:1/-1;padding:40px;text-align:center;color:var(--muted)">No listings match those filters.</div>`;
}

function renderOwned() {
  qs("#owned-list").innerHTML = ownedMiners.map(m => `
    <article class="owned-card">
      <div class="miner-cell">${minerAvatar(m)}<span><strong>${m.name}</strong><small>${m.circuit} · Credential verified</small></span></div>
      <div class="owned-stat"><span>Efficiency</span><strong>${m.efficiency}%</strong></div>
      <div class="owned-stat"><span>Claimable</span><strong class="lime">${format(m.rewards, 2)} BEM</strong></div>
      <div class="owned-stat"><span>Status</span><strong>${m.ownerStatus}</strong></div>
      <div class="owned-actions"><button class="button secondary" data-action="claim-single" data-miner="${m.name}">Claim</button><button class="button ${m.ownerStatus === "Idle" ? "primary" : "secondary"}" data-action="open-listing">${m.ownerStatus === "Idle" ? "List for rent" : "Manage"}</button></div>
    </article>`).join("");
}

function renderAllocation() {
  qs("#allocation-list").innerHTML = allocation.map(m => `
    <div class="allocation-row"><div class="miner-cell"><span class="miner-avatar">${m.initials}</span><span><strong>${m.name}</strong><small>${m.circuit}</small></span></div><span class="allocation-progress"><i style="width:${Math.min(m.share * 3, 100)}%"></i></span><strong>${m.share}%</strong><span>${m.efficiency}% eff.</span></div>`).join("");
}

function renderActivity() {
  let lastDay = "";
  qs("#activity-feed").innerHTML = activities.map(item => {
    const day = item.day !== lastDay ? `<div class="activity-day">${item.day}</div>` : "";
    lastDay = item.day;
    return `${day}<article class="activity-item ${item.unread ? "unread" : ""}"><span class="activity-icon">${item.icon}</span><div class="activity-copy"><strong>${item.title}</strong><p>${item.copy}</p></div><time class="activity-time">${item.time}</time></article>`;
  }).join("");
  const unread = activities.filter(a => a.unread).length;
  qsa(".notification-badge").forEach(el => { el.textContent = unread; el.hidden = unread === 0; });
  qsa(".unread-dot").forEach(el => el.hidden = unread === 0);
}

function updateWalletUI() {
  const accountLabel = shortAddress(state.account);
  const walletLabel = state.connected
    ? accountLabel
    : state.account
      ? "Switch to X Layer"
      : "Connect wallet";
  const usdt0Balance = state.connected ? formatUnits(state.usdt0Balance, 6) : "0.00";

  qsa(".wallet-label").forEach(el => { el.textContent = walletLabel; });
  qs("#wallet-button").classList.toggle("connected", state.connected);
  qs("#wallet-button").classList.toggle("wrong-network", Boolean(state.account && !state.connected));
  qs("#wallet-button").title = state.connected
    ? `${state.wallet} · ${state.account} · ${formatUnits(state.okbBalance, 18, 4)} OKB`
    : state.account
      ? "Switch this wallet to X Layer mainnet"
      : "Connect OKX Wallet, MetaMask, or another EVM wallet";
  qs("#miner-wallet-banner").classList.toggle("hidden", state.connected);
  qs("#wallet-balance").textContent = `${usdt0Balance} USDT0`;
  qs("#modal-balance").textContent = `${usdt0Balance} USDT0`;
  qsa('[data-action="quick-vault-action"]').forEach(el => {
    el.textContent = state.connected
      ? `Preview ${state.vaultMode} — no funds`
      : `${state.account ? "Switch network" : "Connect wallet"} to ${state.vaultMode}`;
  });
  qsa('[data-action="confirm-deposit"]').forEach(el => {
    el.textContent = state.connected ? "Preview deposit — no funds" : "Connect wallet to deposit";
  });
  qsa('[data-action="confirm-rental"]').forEach(el => {
    el.textContent = state.connected ? "Preview rental — no funds" : "Connect wallet to rent";
  });

  const networkPill = qs("#network-pill");
  networkPill?.classList.toggle("connected", state.connected);
  networkPill?.classList.toggle("wrong-network", Boolean(state.account && !state.connected));
  if (qs("#network-label")) {
    qs("#network-label").textContent = state.connected ? "X Layer" : state.account ? "Wrong network" : "X Layer";
  }
  if (qs("#tapesend-endpoint")) qs("#tapesend-endpoint").textContent = accountLabel || "Not connected";
  if (qs("#tapesend-delivery")) qs("#tapesend-delivery").textContent = "Preview only";
  if (qs("#wallet-integration-status")) {
    qs("#wallet-integration-status").textContent = state.connected
      ? `Wallet live · ${accountLabel}`
      : "Live wallet connection · contract actions in preview";
  }
}

function navigate(page, updateHash = true) {
  const valid = qs(`#page-${page}`) ? page : "dashboard";
  state.page = valid;
  qsa(".page").forEach(el => el.classList.toggle("active", el.id === `page-${valid}`));
  qsa("[data-page]").forEach(el => el.classList.toggle("active", el.dataset.page === valid));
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
  qsa(".modal").forEach(m => m.hidden = true);
  qs("#modal-backdrop").hidden = true;
  document.body.style.overflow = "";
}

async function connectWallet() {
  if (state.connected) {
    await refreshWalletData();
    showToast(`${state.wallet} connected on X Layer`);
    return true;
  }
  if (state.account && state.provider) {
    try {
      await ensureXLayer(state.provider);
      state.chainId = XLAYER_CHAIN_ID;
      state.connected = true;
      await refreshWalletData();
      updateWalletUI();
      showToast("Wallet switched to X Layer mainnet");
      return true;
    } catch (error) {
      showToast(walletErrorMessage(error));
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
  state.usdt0Balance = 0n;
  state.okbBalance = 0n;
  updateWalletUI();
}

async function refreshWalletData() {
  if (!state.provider || !state.account || !state.connected) return;
  try {
    const [usdt0Balance, okbBalance, blockNumber] = await Promise.all([
      readUsdt0Balance(state.provider, state.account),
      state.provider.request({ method: "eth_getBalance", params: [state.account, "latest"] }).then(BigInt),
      state.provider.request({ method: "eth_blockNumber" }).then(BigInt)
    ]);
    state.usdt0Balance = usdt0Balance;
    state.okbBalance = okbBalance;
    qs("#block-number").textContent = blockNumber.toLocaleString("en-US");
    qs("#last-updated").textContent = "just now";
  } catch (error) {
    console.warn("Unable to refresh X Layer wallet data", error);
  }
  updateWalletUI();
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
    await refreshWalletData();
    updateWalletUI();
  });
  provider.on("chainChanged", async chainId => {
    state.chainId = normalizeChainId(chainId);
    state.connected = Boolean(state.account && state.chainId === XLAYER_CHAIN_ID);
    if (state.connected) await refreshWalletData();
    updateWalletUI();
    showToast(state.connected ? "Connected to X Layer mainnet" : "Switch to X Layer to continue");
  });
  provider.on("disconnect", () => clearWalletState());
}

async function connectSelectedWallet(providerType) {
  const provider = findInjectedProvider(providerType, window);
  if (!provider) {
    showToast(providerType === "okx" ? "OKX Wallet was not detected" : "No compatible browser wallet was detected");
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
    localStorage.removeItem("tapeyield-connected");
    localStorage.removeItem("tapeyield-wallet");
    bindProviderListeners(provider);
    closeModals();
    await refreshWalletData();
    showToast(`${state.wallet} connected to X Layer`);
  } catch (error) {
    showToast(walletErrorMessage(error));
  }
}

async function restoreWallet() {
  if (!state.providerType) {
    updateWalletUI();
    return;
  }
  const provider = findInjectedProvider(state.providerType, window);
  if (!provider) {
    updateWalletUI();
    return;
  }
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
    if (state.connected) await refreshWalletData();
  } catch (error) {
    console.warn("Unable to restore wallet session", error);
  }
  updateWalletUI();
}

function showRent(minerId) {
  const miner = miners.find(m => m.id === minerId);
  if (!miner) return;
  state.activeMiner = miner;
  qs("#rent-miner-name").textContent = miner.name;
  qs("#rent-summary").innerHTML = `${minerAvatar(miner)}<div><strong>${miner.name}</strong><span>${miner.hash} TH/s · ${miner.efficiency}% efficiency · ${miner.duration} days</span></div>`;
  qs("#rent-subtotal").textContent = miner.model === "fixed" ? `${format(miner.price * miner.duration)} BEM` : `${miner.price}% of mined yield`;
  openModal("rent-modal");
  updateWalletUI();
}

function completeTransaction(kind) {
  if (!state.connected) { connectWallet(); return; }
  closeModals();
  const messages = {
    deposit: "Deposit preview complete — no funds moved",
    withdraw: "Withdrawal preview complete — no funds moved",
    rental: `${state.activeMiner?.name || "Miner"} rental preview complete — no funds moved`,
    listing: "Listing preview complete — nothing was submitted on-chain",
    claim: "Reward claim preview complete — no transaction was submitted"
  };
  showToast(messages[kind]);
  if (kind === "deposit") activities.unshift({ day: "Today", icon: "◉", title: "Vault deposit previewed", copy: "Preview only: no USDT0 approval or deposit transaction was submitted.", time: "now", unread: true });
  if (kind === "withdraw") activities.unshift({ day: "Today", icon: "↙", title: "Vault withdrawal previewed", copy: "Preview only: no vault shares were redeemed.", time: "now", unread: true });
  if (kind === "rental") activities.unshift({ day: "Today", icon: "✓", title: "Miner rental previewed", copy: `Preview only: ${state.activeMiner.name} was not rented on-chain.`, time: "now", unread: true });
  if (kind === "listing") activities.unshift({ day: "Today", icon: "⌘", title: "Miner listing previewed", copy: "Preview only: the listing was not published on-chain.", time: "now", unread: true });
  renderActivity();
}

function showToast(message) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  qs("#toast-region").append(toast);
  setTimeout(() => toast.classList.add("out"), 3300);
  setTimeout(() => toast.remove(), 3600);
}

function updateVaultPreview(source = qs("#vault-quick-amount")) {
  const amount = Number(String(source.value).replace(/,/g, "")) || 0;
  if (source === qs("#vault-quick-amount")) {
    qs("#share-preview").textContent = `${format(amount / 1.0015, 2)} hsUSDT`;
    qs("#yield-preview").textContent = `${format(amount * .1842, 2)} USDT`;
  } else {
    qs("#deposit-yield").textContent = `+${format(amount * .1842, 2)} USDT`;
  }
}

function updateListingPreview() {
  const model = qs("#listing-model").value;
  const price = Number(qs("#listing-price").value) || 0;
  qs("#price-label").textContent = model === "fixed" ? "Daily price" : "Owner revenue share";
  qs("#price-unit").textContent = model === "fixed" ? "BEM / day" : "% of yield";
  const gross = model === "fixed" ? price * 14 : price;
  const unit = model === "fixed" ? "BEM" : "% share";
  qs("#listing-gross").textContent = `${format(gross, model === "fixed" ? 0 : 1)} ${unit}`;
  qs("#listing-fee").textContent = `${format(gross * .015, 2)} ${unit}`;
  qs("#listing-net").textContent = `${format(gross * .985, 2)} ${unit}`;
}

let initialized = false;

export function initTapeYield() {
if (initialized) return;
initialized = true;

document.addEventListener("click", event => {
  const pageButton = event.target.closest("[data-page]");
  if (pageButton) navigate(pageButton.dataset.page);

  const rentButton = event.target.closest("[data-rent]");
  if (rentButton) showRent(rentButton.dataset.rent);

  const action = event.target.closest("[data-action]")?.dataset.action;
  if (!action) return;
  if (action === "close-modal") closeModals();
  if (action === "connect-wallet") connectWallet();
  if (action === "open-deposit") { openModal("deposit-modal"); updateWalletUI(); }
  if (action === "open-listing") { if (state.connected) openModal("listing-modal"); else connectWallet(); }
  if (action === "confirm-deposit") completeTransaction("deposit");
  if (action === "quick-vault-action") completeTransaction(state.vaultMode);
  if (action === "confirm-rental") completeTransaction("rental");
  if (action === "claim-rewards" || action === "claim-single") completeTransaction("claim");
});

qs("#wallet-button").addEventListener("click", () => connectWallet());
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
  qsa(".filter").forEach(el => el.classList.remove("active"));
  button.classList.add("active");
  renderMarket();
}));
qs("#market-search").addEventListener("input", renderMarket);
qs("#market-sort").addEventListener("change", renderMarket);

qsa("[data-vault-tab]").forEach(button => button.addEventListener("click", () => {
  state.vaultMode = button.dataset.vaultTab;
  qsa("[data-vault-tab]").forEach(el => el.classList.toggle("active", el === button));
  updateWalletUI();
}));
qsa("[data-quick]").forEach(button => button.addEventListener("click", () => {
  qs("#vault-quick-amount").value = format(button.dataset.quick);
  updateVaultPreview();
}));
qs("#max-button").addEventListener("click", () => {
  qs("#vault-quick-amount").value = state.connected ? formatUnits(state.usdt0Balance, 6) : "0";
  updateVaultPreview();
});
qs("#vault-quick-amount").addEventListener("input", event => updateVaultPreview(event.target));
qs("#deposit-amount").addEventListener("input", event => updateVaultPreview(event.target));
qsa(".token-tabs button").forEach(button => button.addEventListener("click", () => {
  qsa(".token-tabs button").forEach(el => el.classList.toggle("active", el === button));
  qsa("#deposit-modal .amount-input span").forEach(el => el.textContent = button.textContent);
}));

qs("#listing-model").addEventListener("change", updateListingPreview);
qs("#listing-price").addEventListener("input", updateListingPreview);
qs("#listing-form").addEventListener("submit", event => { event.preventDefault(); completeTransaction("listing"); });
qs("#mark-read").addEventListener("click", () => {
  activities = activities.map(a => ({ ...a, unread: false }));
  renderActivity();
  showToast("All TapeSend notifications marked as read");
});

qsa(".range-tabs button").forEach(button => button.addEventListener("click", () => {
  qsa(".range-tabs button").forEach(el => el.classList.toggle("active", el === button));
  showToast(`${button.textContent} performance range selected`);
}));

function init() {
  renderTopMiners();
  renderRecent();
  renderMarket();
  renderOwned();
  renderAllocation();
  renderActivity();
  updateWalletUI();
  restoreWallet();
  updateVaultPreview();
  updateVaultPreview(qs("#deposit-amount"));
  updateListingPreview();
  navigate(state.page, false);
  setInterval(() => {
    if (state.connected) refreshWalletData();
  }, 30000);
}

init();
}
