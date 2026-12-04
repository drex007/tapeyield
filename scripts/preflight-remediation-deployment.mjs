import { readFile } from "node:fs/promises";
import { decodeFunctionResult, encodeFunctionData, parseAbi } from "viem";

const PARAMETERS_PATH = process.env.TAPEYIELD_PARAMETERS || "ignition/parameters/remediation.xlayer.json";
const RPC_URL = process.env.XLAYER_RPC_URL || "https://rpc.xlayer.tech";
const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;
const PRIVATE_KEY_PATTERN = /^0x[0-9a-fA-F]{64}$/;
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
const SECP256K1_ORDER = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const EXPECTED_CHAIN_ID = 196n;
const marketplaceAbi = parseAbi(["function ownershipVerifier() view returns (address)"]);
const erc20Abi = parseAbi(["function decimals() view returns (uint8)"]);

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function validateAddress(name, value) {
  assert(typeof value === "string" && ADDRESS_PATTERN.test(value), `${name} must be an EVM address`);
  assert(value.toLowerCase() !== ZERO_ADDRESS, `${name} cannot be the zero address`);
}

function validateInteger(name, value, minimum, maximum) {
  assert(Number.isInteger(value), `${name} must be an integer`);
  assert(value >= minimum && value <= maximum, `${name} must be between ${minimum} and ${maximum}`);
}

let requestId = 1;
async function rpc(method, params) {
  const response = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: requestId++, method, params })
  });
  if (!response.ok) throw new Error(`${method} failed with HTTP ${response.status}`);
  const payload = await response.json();
  if (payload.error) throw new Error(`${method} failed: ${payload.error.message}`);
  return payload.result;
}

async function requireContract(name, address) {
  const code = await rpc("eth_getCode", [address, "latest"]);
  assert(code && code !== "0x" && code !== "0x0", `${name} has no X Layer contract code: ${address}`);
}

async function readContract(address, abi, functionName) {
  const data = encodeFunctionData({ abi, functionName });
  const result = await rpc("eth_call", [{ to: address, data }, "latest"]);
  return decodeFunctionResult({ abi, functionName, data: result });
}

const document = JSON.parse(await readFile(PARAMETERS_PATH, "utf8"));
const parameters = document.TapeYieldRemediation;
assert(parameters && typeof parameters === "object", "Missing TapeYieldRemediation parameter object");

for (const name of [
  "finalOwner",
  "allocator",
  "lossReporter",
  "feeRecipient",
  "vaultAsset",
  "marketplace",
  "rigAdapter"
]) validateAddress(name, parameters[name]);

const finalOwner = parameters.finalOwner.toLowerCase();
const allocator = parameters.allocator.toLowerCase();
const lossReporter = parameters.lossReporter.toLowerCase();
assert(finalOwner !== allocator, "finalOwner must be different from allocator");
assert(finalOwner !== lossReporter, "finalOwner must be different from lossReporter");
const combinedOperationalRoles = allocator === lossReporter;

validateInteger("performanceFeeBps", parameters.performanceFeeBps, 0, 2_000);
validateInteger("minimumIdleBps", parameters.minimumIdleBps, 500, 10_000);
validateInteger("maxTotalAllocationBps", parameters.maxTotalAllocationBps, 1, 9_500);
validateInteger("maxMinerAllocationBps", parameters.maxMinerAllocationBps, 1, parameters.maxTotalAllocationBps);
validateInteger("governanceDelay", parameters.governanceDelay, 3_600, 2_592_000);

assert(
  typeof process.env.XLAYER_PRIVATE_KEY === "string" && PRIVATE_KEY_PATTERN.test(process.env.XLAYER_PRIVATE_KEY),
  "XLAYER_PRIVATE_KEY must be set to a 32-byte 0x-prefixed private key"
);
const privateKeyValue = BigInt(process.env.XLAYER_PRIVATE_KEY);
assert(privateKeyValue > 0n && privateKeyValue < SECP256K1_ORDER, "XLAYER_PRIVATE_KEY is outside the valid secp256k1 range");

const chainId = BigInt(await rpc("eth_chainId", []));
assert(chainId === EXPECTED_CHAIN_ID, `Expected X Layer chain 196, received ${chainId}`);
await Promise.all([
  requireContract("marketplace", parameters.marketplace),
  requireContract("rigAdapter", parameters.rigAdapter),
  requireContract("vaultAsset", parameters.vaultAsset)
]);

const [configuredVerifier, assetDecimals] = await Promise.all([
  readContract(parameters.marketplace, marketplaceAbi, "ownershipVerifier"),
  readContract(parameters.vaultAsset, erc20Abi, "decimals")
]);
assert(
  configuredVerifier.toLowerCase() === parameters.rigAdapter.toLowerCase(),
  "marketplace ownershipVerifier does not match rigAdapter"
);
assert(assetDecimals <= 36, "vaultAsset decimals exceed the supported safety limit");

console.log(JSON.stringify({
  status: "ready",
  network: "X Layer mainnet",
  chainId: Number(chainId),
  parameters: PARAMETERS_PATH,
  roles: {
    finalOwner: parameters.finalOwner,
    allocator: parameters.allocator,
    lossReporter: parameters.lossReporter,
    feeRecipient: parameters.feeRecipient,
    warning: combinedOperationalRoles
      ? "allocator and lossReporter share one operational wallet; compromise of that wallet affects both roles"
      : null
  },
  existingContracts: {
    marketplace: parameters.marketplace,
    rigAdapter: parameters.rigAdapter,
    vaultAsset: parameters.vaultAsset
  },
  safeguards: {
    minimumIdleBps: parameters.minimumIdleBps,
    maxTotalAllocationBps: parameters.maxTotalAllocationBps,
    maxMinerAllocationBps: parameters.maxMinerAllocationBps,
    governanceDelay: parameters.governanceDelay
  }
}, null, 2));
