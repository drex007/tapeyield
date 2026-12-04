import { readFile } from "node:fs/promises";

const PARAMETERS_PATH = process.env.TAPEYIELD_PARAMETERS || "ignition/parameters/xlayer.json";
const RPC_URL = process.env.XLAYER_RPC_URL || "https://rpc.xlayer.tech";
const EXPECTED_CHAIN_ID = 196n;
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;
const PRIVATE_KEY_PATTERN = /^0x[0-9a-fA-F]{64}$/;
const SECP256K1_ORDER = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;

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
  assert(code !== "0x" && code !== "0x0", `${name} has no contract code on X Layer: ${address}`);
}

async function readUint(name, address, selector) {
  const result = await rpc("eth_call", [{ to: address, data: selector }, "latest"]);
  assert(/^0x[0-9a-fA-F]{64}$/.test(result), `${name} returned invalid ABI data`);
  return BigInt(result);
}

const document = JSON.parse(await readFile(PARAMETERS_PATH, "utf8"));
const parameters = document.TapeYield;
assert(parameters && typeof parameters === "object", "Missing TapeYield parameter object");

for (const name of [
  "finalOwner",
  "feeRecipient",
  "allocator",
  "vaultAsset",
  "paymentToken",
  "rigVoucher"
]) {
  validateAddress(name, parameters[name]);
}

assert(
  parameters.finalOwner.toLowerCase() !== parameters.allocator.toLowerCase(),
  "finalOwner and allocator must be separate secured addresses"
);

validateInteger("marketplaceFeeBps", parameters.marketplaceFeeBps, 0, 1_000);
validateInteger("performanceFeeBps", parameters.performanceFeeBps, 0, 2_000);
validateInteger("minimumIdleBps", parameters.minimumIdleBps, 500, 10_000);

assert(
  typeof process.env.XLAYER_PRIVATE_KEY === "string" &&
    PRIVATE_KEY_PATTERN.test(process.env.XLAYER_PRIVATE_KEY),
  "XLAYER_PRIVATE_KEY must be set to a 32-byte 0x-prefixed private key"
);
const privateKeyValue = BigInt(process.env.XLAYER_PRIVATE_KEY);
assert(
  privateKeyValue > 0n && privateKeyValue < SECP256K1_ORDER,
  "XLAYER_PRIVATE_KEY is outside the valid secp256k1 range"
);

const chainId = BigInt(await rpc("eth_chainId", []));
assert(chainId === EXPECTED_CHAIN_ID, `Expected X Layer chain 196, received ${chainId}`);

await Promise.all([
  requireContract("rigVoucher", parameters.rigVoucher),
  requireContract("vaultAsset", parameters.vaultAsset),
  requireContract("paymentToken", parameters.paymentToken)
]);

const [totalPower, vaultAssetDecimals, paymentTokenDecimals] = await Promise.all([
  readUint("rigVoucher.totalPower", parameters.rigVoucher, "0xdb3ad22c"),
  readUint("vaultAsset.decimals", parameters.vaultAsset, "0x313ce567"),
  readUint("paymentToken.decimals", parameters.paymentToken, "0x313ce567")
]);
assert(vaultAssetDecimals <= 36n, "vaultAsset decimals exceed the supported safety limit");
assert(paymentTokenDecimals <= 36n, "paymentToken decimals exceed the supported safety limit");

console.log(
  JSON.stringify(
    {
      status: "ready",
      network: "X Layer mainnet",
      chainId: Number(chainId),
      rpc: RPC_URL,
      parameters: PARAMETERS_PATH,
      roles: {
        finalOwner: parameters.finalOwner,
        feeRecipient: parameters.feeRecipient,
        allocator: parameters.allocator
      },
      contracts: {
        rigVoucher: parameters.rigVoucher,
        rigVoucherTotalPower: totalPower.toString(),
        vaultAsset: parameters.vaultAsset,
        vaultAssetDecimals: Number(vaultAssetDecimals),
        paymentToken: parameters.paymentToken,
        paymentTokenDecimals: Number(paymentTokenDecimals)
      },
      fees: {
        marketplaceFeeBps: parameters.marketplaceFeeBps,
        performanceFeeBps: parameters.performanceFeeBps,
        minimumIdleBps: parameters.minimumIdleBps
      }
    },
    null,
    2
  )
);
