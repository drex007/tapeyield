import { encodeFunctionResult, getFunctionSelector } from "viem";
import {
  erc20Abi,
  marketplaceAbi,
  rigAdapterAbi,
  rigVoucherAbi,
  vaultAbi
} from "../src/contracts.js";
import { TAPEYIELD_CONTRACTS } from "../src/xlayer.js";

const ACCOUNT = "0x71d4000000000000000000000000000000009f2a";
const OTHER_ACCOUNT = "0x82d4000000000000000000000000000000008e3b";
const HASH = `0x${"ab".repeat(32)}`;
const ZERO = "0x0000000000000000000000000000000000000000";
const minerResult = voucherId => encodeFunctionResult({
  abi: rigAdapterAbi,
  functionName: "getMinerData",
  result: {
    voucherId,
    owner: ACCOUNT,
    sourceCircuits: OTHER_ACCOUNT,
    syncedAt: 1_800_000_000,
    sourceCircuitId: 42n + voucherId,
    power: 500n + voucherId,
    marks: 90n + voucherId,
    rewardToken: ZERO,
    exists: true,
    credentialDataAvailable: true,
    marksAvailable: true,
    rewardTokenAvailable: false,
    verified: true,
    efficiencyAvailable: false,
    efficiency: 0n,
    claimableRewardsAvailable: false,
    claimableRewards: 0n
  }
});
const result = (abi, functionName, value) => encodeFunctionResult({ abi, functionName, result: value });
const selector = signature => getFunctionSelector(signature);
const callResults = {
  [`${TAPEYIELD_CONTRACTS.tapeOutRigVoucher.toLowerCase()}:0x18160ddd`]: result(rigVoucherAbi, "totalSupply", 2n),
  [`${TAPEYIELD_CONTRACTS.tapeOutRigVoucher.toLowerCase()}:${selector("tokenByIndex(uint256)")}`]: result(rigVoucherAbi, "tokenByIndex", 1n),
  [`${TAPEYIELD_CONTRACTS.tapeOutRigVoucher.toLowerCase()}:${selector("balanceOf(address)")}`]: result(rigVoucherAbi, "balanceOf", 1n),
  [`${TAPEYIELD_CONTRACTS.tapeOutRigVoucher.toLowerCase()}:${selector("tokenOfOwnerByIndex(address,uint256)")}`]: result(rigVoucherAbi, "tokenOfOwnerByIndex", 2n),
  [`${TAPEYIELD_CONTRACTS.rigAdapter.toLowerCase()}:${selector("getTotalPower()")}`]: result(rigAdapterAbi, "getTotalPower", [true, 1003n]),
  [`${TAPEYIELD_CONTRACTS.rigAdapter.toLowerCase()}:${selector("getAccountPower(address)")}`]: result(rigAdapterAbi, "getAccountPower", [true, 502n]),
  [`${TAPEYIELD_CONTRACTS.marketplace.toLowerCase()}:${selector("nextListingId()")}`]: result(marketplaceAbi, "nextListingId", 2n),
  [`${TAPEYIELD_CONTRACTS.marketplace.toLowerCase()}:${selector("platformFeeBps()")}`]: result(marketplaceAbi, "platformFeeBps", 150),
  [`${TAPEYIELD_CONTRACTS.marketplace.toLowerCase()}:${selector("listings(uint256)")}`]: result(marketplaceAbi, "listings", [OTHER_ACCOUNT, TAPEYIELD_CONTRACTS.usdt0, `0x${"1".padStart(64, "0")}`, 1_000_000n, 1, 30, true]),
  [`${TAPEYIELD_CONTRACTS.marketplace.toLowerCase()}:${selector("currentRentalIdByMiner(bytes32)")}`]: result(marketplaceAbi, "currentRentalIdByMiner", 0n),
  [`${TAPEYIELD_CONTRACTS.vault.toLowerCase()}:${selector("totalAssets()")}`]: result(vaultAbi, "totalAssets", 2_500_000_000n),
  [`${TAPEYIELD_CONTRACTS.vault.toLowerCase()}:${selector("availableLiquidity()")}`]: result(vaultAbi, "availableLiquidity", 1_500_000_000n),
  [`${TAPEYIELD_CONTRACTS.vault.toLowerCase()}:${selector("totalAllocatedAssets()")}`]: result(vaultAbi, "totalAllocatedAssets", 1_000_000_000n),
  [`${TAPEYIELD_CONTRACTS.vault.toLowerCase()}:0x18160ddd`]: result(vaultAbi, "totalSupply", 2_500_000_000_000_000n),
  [`${TAPEYIELD_CONTRACTS.vault.toLowerCase()}:${selector("performanceFeeBps()")}`]: result(vaultAbi, "performanceFeeBps", 750),
  [`${TAPEYIELD_CONTRACTS.vault.toLowerCase()}:${selector("minimumIdleBps()")}`]: result(vaultAbi, "minimumIdleBps", 1000),
  [`${TAPEYIELD_CONTRACTS.vault.toLowerCase()}:${selector("balanceOf(address)")}`]: result(vaultAbi, "balanceOf", 500_000_000_000_000n),
  [`${TAPEYIELD_CONTRACTS.vault.toLowerCase()}:${selector("convertToAssets(uint256)")}`]: result(vaultAbi, "convertToAssets", 500_000_000n),
  [`${TAPEYIELD_CONTRACTS.vault.toLowerCase()}:${selector("maxWithdraw(address)")}`]: result(vaultAbi, "maxWithdraw", 500_000_000n),
  [`${TAPEYIELD_CONTRACTS.vault.toLowerCase()}:${selector("previewDeposit(uint256)")}`]: result(vaultAbi, "previewDeposit", 1_000_000_000_000n),
  [`${TAPEYIELD_CONTRACTS.vault.toLowerCase()}:${selector("previewWithdraw(uint256)")}`]: result(vaultAbi, "previewWithdraw", 1_000_000_000_000n),
  [`${TAPEYIELD_CONTRACTS.usdt0.toLowerCase()}:${selector("balanceOf(address)")}`]: result(erc20Abi, "balanceOf", 8_420_680_000n),
  [`${TAPEYIELD_CONTRACTS.usdt0.toLowerCase()}:${selector("allowance(address,address)")}`]: result(erc20Abi, "allowance", 0n)
};

const targets = await fetch("http://127.0.0.1:9222/json").then(r => r.json());
const page = targets.find(target => target.type === "page" && target.url.startsWith("http://127.0.0.1:4173"));
if (!page) throw new Error("TapeYield preview target not found");

const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true });
  socket.addEventListener("error", reject, { once: true });
});

let callId = 0;
const pending = new Map();
socket.addEventListener("message", event => {
  const payload = JSON.parse(event.data);
  if (!payload.id || !pending.has(payload.id)) return;
  const { resolve, reject } = pending.get(payload.id);
  pending.delete(payload.id);
  if (payload.error) reject(new Error(payload.error.message));
  else resolve(payload.result);
});

function call(method, params = {}) {
  const id = ++callId;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

async function evaluate(expression) {
  const response = await call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
  return response.result.value;
}

await call("Page.enable");
await call("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => {
    const account = "${ACCOUNT}";
    let chainId = "0x1";
    let transactionCount = 0;
    const listeners = new Map();
    const callResults = ${JSON.stringify(callResults)};
    const txHash = "${HASH}";
    window.__walletRequests = [];
    const emit = (event, value) => (listeners.get(event) || []).forEach(listener => listener(value));
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (input, init = {}) => {
      const url = typeof input === "string" ? input : input.url;
      if (!url.includes("xlayer")) return originalFetch(input, init);
      const request = JSON.parse(init.body);
      let result;
      if (request.method === "eth_blockNumber") result = "0x49efb00";
      else if (request.method === "eth_getTransactionReceipt") result = {
        transactionHash: request.params[0], transactionIndex: "0x0", blockHash: "0x" + "cd".repeat(32), blockNumber: "0x49efb00",
        from: account, to: "${TAPEYIELD_CONTRACTS.marketplace}", cumulativeGasUsed: "0x5208", gasUsed: "0x5208",
        contractAddress: null, logs: [], logsBloom: "0x" + "00".repeat(256), status: "0x1", effectiveGasPrice: "0x1", type: "0x2"
      };
      else if (request.method === "eth_call") {
        const call = request.params[0];
        const key = call.to.toLowerCase() + ":" + call.data.slice(0, 10);
        if (call.to.toLowerCase() === "${TAPEYIELD_CONTRACTS.rigAdapter.toLowerCase()}" && call.data.slice(0, 10) === "${selector("getMinerData(bytes32)")}") {
          const voucherId = BigInt("0x" + call.data.slice(-64));
          result = voucherId === 2n ? "${minerResult(2n)}" : "${minerResult(1n)}";
        } else result = callResults[key] || "0x" + "0".repeat(64);
      } else throw new Error("Unexpected mock RPC method: " + request.method);
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: request.id, result }), { status: 200, headers: { "content-type": "application/json" } });
    };
    const provider = {
      isOkxWallet: true,
      providers: [],
      on(event, listener) {
        listeners.set(event, [...(listeners.get(event) || []), listener]);
      },
      async request({ method, params }) {
        window.__walletRequests.push({ method, params });
        if (method === "eth_requestAccounts" || method === "eth_accounts") return [account];
        if (method === "eth_chainId") return chainId;
        if (method === "wallet_switchEthereumChain") {
          chainId = params[0].chainId;
          emit("chainChanged", chainId);
          return null;
        }
        if (method === "wallet_addEthereumChain") {
          chainId = params[0].chainId;
          return null;
        }
        if (method === "eth_sendTransaction") {
          transactionCount += 1;
          return "0x" + transactionCount.toString(16).padStart(64, "a");
        }
        if (method === "eth_getBalance") return "0xf951a9fa3a9800";
        if (method === "eth_blockNumber") return "0x49efb00";
        throw new Error("Unexpected mock wallet method: " + method);
      }
    };
    provider.providers = [provider];
    window.okxwallet = provider;
    window.ethereum = provider;
  })();`
});

await evaluate("localStorage.clear()");
await call("Page.reload", { ignoreCache: true });
let appReady = false;
for (let attempt = 0; attempt < 20; attempt += 1) {
  await new Promise(resolve => setTimeout(resolve, 250));
  appReady = await evaluate("Boolean(document.querySelector('[data-page=\"marketplace\"]') && document.querySelector('#top-miners-body tr'))");
  if (appReady) break;
}
if (!appReady) throw new Error("TapeYield React app did not become ready");

const results = await evaluate(`(async () => {
  const click = selector => document.querySelector(selector).click();
  const visible = selector => !document.querySelector(selector).hidden;
  click('[data-page="marketplace"]');
  const marketOpened = document.querySelector('#page-marketplace').classList.contains('active');
  document.querySelector('#market-search').value = 'Rig #1';
  document.querySelector('#market-search').dispatchEvent(new Event('input'));
  const searchFiltered = document.querySelectorAll('#market-grid .market-card').length === 1;
  document.querySelector('#market-search').value = '';
  document.querySelector('#market-search').dispatchEvent(new Event('input'));

  click('#wallet-button');
  const walletModalOpened = visible('#wallet-modal');
  click('[data-wallet="okx"]');
  for (let attempt = 0; attempt < 20 && !document.querySelector('#wallet-button').classList.contains('connected'); attempt += 1) {
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  const walletConnected = document.querySelector('#wallet-button').classList.contains('connected') && document.querySelector('.wallet-label').textContent.includes('0x71d4');
  const xLayerSelected = window.__walletRequests.some(request => request.method === 'wallet_switchEthereumChain' && request.params[0].chainId === '0xc4');
  const liveBalanceRead = document.querySelector('#wallet-balance').textContent === '8,420.68 USDT0';
  const liveBlockRead = document.querySelector('#block-number').textContent === '77,527,808';
  const liveContractData = document.querySelector('#metric-tvl').textContent === '2,500.00 USDT0' && document.querySelector('#market-count').textContent === '1';

  click('[data-page="miners"]');
  click('[data-action="open-listing"]');
  for (let attempt = 0; attempt < 20 && !visible('#listing-modal'); attempt += 1) await new Promise(resolve => setTimeout(resolve, 50));
  const listingModalOpened = visible('#listing-modal');
  document.querySelector('#listing-form input[type="checkbox"]').checked = true;
  document.querySelector('#listing-form').requestSubmit();
  for (let attempt = 0; attempt < 40 && document.querySelector('#activity-feed .activity-copy strong')?.textContent !== 'Miner listed'; attempt += 1) await new Promise(resolve => setTimeout(resolve, 50));
  const listingCreated = document.querySelector('#activity-feed .activity-copy strong')?.textContent === 'Miner listed';

  click('[data-page="marketplace"]');
  click('[data-rent="1"]');
  const rentalModalOpened = visible('#rent-modal');
  click('[data-action="confirm-rental"]');
  for (let attempt = 0; attempt < 40 && document.querySelector('#activity-feed .activity-copy strong')?.textContent !== 'Miner rental started'; attempt += 1) await new Promise(resolve => setTimeout(resolve, 50));
  const rentalCreated = document.querySelector('#activity-feed .activity-copy strong')?.textContent === 'Miner rental started';

  click('[data-action="open-deposit"]');
  const depositModalOpened = visible('#deposit-modal');
  click('[data-action="confirm-deposit"]');
  for (let attempt = 0; attempt < 40 && document.querySelector('#activity-feed .activity-copy strong')?.textContent !== 'Vault deposit confirmed'; attempt += 1) await new Promise(resolve => setTimeout(resolve, 50));
  const depositCreated = document.querySelector('#activity-feed .activity-copy strong')?.textContent === 'Vault deposit confirmed';

  click('[data-page="activity"]');
  const activityOpened = document.querySelector('#page-activity').classList.contains('active');
  const hasNewEvents = document.querySelectorAll('#activity-feed .activity-item').length === 3;
  return { marketOpened, searchFiltered, walletModalOpened, walletConnected, xLayerSelected, liveBalanceRead, liveBlockRead, liveContractData, listingModalOpened, listingCreated, rentalModalOpened, rentalCreated, depositModalOpened, depositCreated, activityOpened, hasNewEvents };
})()`);

socket.close();
const failed = Object.entries(results).filter(([, passed]) => !passed).map(([name]) => name);
console.log(JSON.stringify(results, null, 2));
if (failed.length) {
  console.error(`Smoke checks failed: ${failed.join(", ")}`);
  process.exitCode = 1;
}
