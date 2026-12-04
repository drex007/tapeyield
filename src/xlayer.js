export const XLAYER_CHAIN_ID = 196;
export const XLAYER_CHAIN_ID_HEX = "0xc4";

export const XLAYER_NETWORK = Object.freeze({
  chainId: XLAYER_CHAIN_ID_HEX,
  chainName: "X Layer Mainnet",
  nativeCurrency: {
    name: "OKB",
    symbol: "OKB",
    decimals: 18
  },
  rpcUrls: ["https://rpc.xlayer.tech", "https://xlayerrpc.okx.com"],
  blockExplorerUrls: ["https://www.okx.com/web3/explorer/xlayer"]
});

const env = import.meta.env || {};
const addressOr = (value, fallback) => /^0x[0-9a-fA-F]{40}$/.test(value || "") ? value : fallback;

export const TAPEYIELD_FEATURES = Object.freeze({
  vaultDeposits: false
});

export const TAPEYIELD_CONTRACTS = Object.freeze({
  rigAdapter: "0xB3C52E65F2Da4D2700c1e77Da47aC0D875cFB917",
  marketplace: "0xbCc182bEBb087DE9783E3ABCBd4185a42A86D5Ed",
  rentalGate: addressOr(env.VITE_TAPEYIELD_RENTAL_GATE_ADDRESS, "0xaCf2D579256c6e897212f24A8653D0f1D56E805F"),
  vault: addressOr(env.VITE_TAPEYIELD_VAULT_V2_ADDRESS, "0x26Eb73E2A477651963780d552b06804094d17c6A"),
  vaultV2: "0xE79a941203175e2f1715486F0A89afe258379f6B",
  usdt0: "0x779Ded0c9e1022225f8E0630b35a9b54bE713736",
  tapeOutRigVoucher: "0x9cfc959cd42B2e1d39a0d850c528210E818AE520"
});

const BALANCE_OF_SELECTOR = "70a08231";

export function shortAddress(address) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(address || "")) return "";
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function normalizeChainId(value) {
  if (typeof value === "number") return value;
  if (typeof value !== "string" || !value) return NaN;
  return Number.parseInt(value, value.startsWith("0x") ? 16 : 10);
}

export function formatUnits(value, decimals, displayDecimals = 2) {
  const amount = typeof value === "bigint" ? value : BigInt(value || 0);
  const divisor = 10n ** BigInt(decimals);
  const whole = amount / divisor;
  const fraction = (amount % divisor).toString().padStart(decimals, "0");
  const visibleFraction = fraction.slice(0, displayDecimals).padEnd(displayDecimals, "0");
  return `${whole.toLocaleString("en-US")}.${visibleFraction}`;
}

export function findInjectedProvider(walletType, scope = globalThis) {
  const ethereum = scope.ethereum;
  const providerList = Array.isArray(ethereum?.providers) ? ethereum.providers : [];
  const okxCandidates = [scope.okxwallet?.ethereum, scope.okxwallet, ...providerList, ethereum]
    .filter(Boolean);

  if (walletType === "okx") {
    return okxCandidates.find(provider =>
      provider.isOkxWallet || provider.isOKExWallet || provider.isOkexWallet
    ) || null;
  }

  return providerList.find(provider => provider.isMetaMask && !provider.isOkxWallet)
    || providerList.find(provider => !provider.isOkxWallet && !provider.isOKExWallet)
    || (ethereum && !ethereum.isOkxWallet && !ethereum.isOKExWallet ? ethereum : null);
}

function errorCode(error) {
  return error?.code ?? error?.data?.originalError?.code ?? error?.data?.code;
}

export async function ensureXLayer(provider) {
  if (!provider?.request) throw new Error("Selected wallet does not expose an EIP-1193 provider");

  const currentChainId = normalizeChainId(await provider.request({ method: "eth_chainId" }));
  if (currentChainId === XLAYER_CHAIN_ID) return;

  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: XLAYER_CHAIN_ID_HEX }]
    });
  } catch (error) {
    if (errorCode(error) !== 4902) throw error;
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [XLAYER_NETWORK]
    });
  }

  const selectedChainId = normalizeChainId(await provider.request({ method: "eth_chainId" }));
  if (selectedChainId !== XLAYER_CHAIN_ID) {
    throw new Error("Wallet did not switch to X Layer mainnet");
  }
}

export async function readUsdt0Balance(provider, account) {
  const encodedAccount = account.toLowerCase().slice(2).padStart(64, "0");
  const result = await provider.request({
    method: "eth_call",
    params: [{
      to: TAPEYIELD_CONTRACTS.usdt0,
      data: `0x${BALANCE_OF_SELECTOR}${encodedAccount}`
    }, "latest"]
  });
  return BigInt(result || "0x0");
}

export function walletErrorMessage(error) {
  if (errorCode(error) === 4001) return "Wallet request was cancelled";
  return error?.shortMessage || error?.message || "Wallet request failed";
}
