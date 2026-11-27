const RPC_URL = process.env.XLAYER_RPC_URL || "https://rpc.xlayer.tech";
const RIG_VOUCHER = "0x9cfc959cd42b2e1d39a0d850c528210e818ae520";
const EXPECTED_CHAIN_ID = 196n;
const ERC1967_IMPLEMENTATION_SLOT =
  "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";

const SELECTORS = {
  totalSupply: "18160ddd",
  tokenByIndex: "4f6ccce7",
  ownerOf: "6352211e",
  rigs: "05244d77",
  marksOf: "fb115701",
  totalPower: "db3ad22c"
};

let nextRequestId = 1;

async function rpc(method, params) {
  const response = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: nextRequestId++, method, params })
  });

  if (!response.ok) throw new Error(`${method} failed with HTTP ${response.status}`);
  const payload = await response.json();
  if (payload.error) throw new Error(`${method} failed: ${payload.error.message}`);
  return payload.result;
}

async function call(selector, args = "") {
  return rpc("eth_call", [{ to: RIG_VOUCHER, data: `0x${selector}${args}` }, "latest"]);
}

function encodedUint(value) {
  return value.toString(16).padStart(64, "0");
}

function word(data, index = 0) {
  const firstCharacter = 2 + index * 64;
  const encoded = data.slice(firstCharacter, firstCharacter + 64);
  if (encoded.length !== 64) throw new Error(`Missing ABI word ${index}`);
  return BigInt(`0x${encoded}`);
}

function encodedAddress(data, index = 0) {
  const value = word(data, index);
  if (value > (1n << 160n) - 1n) throw new Error(`Invalid address in ABI word ${index}`);
  return `0x${value.toString(16).padStart(40, "0")}`;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const chainId = BigInt(await rpc("eth_chainId", []));
assert(chainId === EXPECTED_CHAIN_ID, `Expected X Layer chain 196, received ${chainId}`);

const code = await rpc("eth_getCode", [RIG_VOUCHER, "latest"]);
assert(code !== "0x", "Rig Voucher proxy has no deployed code");

const implementationWord = await rpc("eth_getStorageAt", [
  RIG_VOUCHER,
  ERC1967_IMPLEMENTATION_SLOT,
  "latest"
]);
const implementation = encodedAddress(implementationWord);
assert(implementation !== "0x0000000000000000000000000000000000000000", "Proxy implementation missing");

const totalSupply = word(await call(SELECTORS.totalSupply));
assert(totalSupply > 0n, "Rig Voucher has no live credentials");

const voucherId = word(await call(SELECTORS.tokenByIndex, encodedUint(0n)));
const owner = encodedAddress(await call(SELECTORS.ownerOf, encodedUint(voucherId)));
const rig = await call(SELECTORS.rigs, encodedUint(voucherId));
const sourceCircuits = encodedAddress(rig, 0);
const syncedAt = word(rig, 1);
const sourceCircuitId = word(rig, 2);
const power = word(rig, 3);
const marks = word(await call(SELECTORS.marksOf, encodedUint(voucherId)));
const totalPower = word(await call(SELECTORS.totalPower));

assert(owner !== "0x0000000000000000000000000000000000000000", "Voucher owner missing");
assert(sourceCircuits !== "0x0000000000000000000000000000000000000000", "Source circuits missing");
assert(syncedAt > 0n, "Voucher has no synchronization timestamp");

console.log(
  JSON.stringify(
    {
      network: "X Layer mainnet",
      chainId: Number(chainId),
      rpc: RPC_URL,
      rigVoucher: RIG_VOUCHER,
      implementation,
      totalSupply: totalSupply.toString(),
      sample: {
        voucherId: voucherId.toString(),
        owner,
        sourceCircuits,
        syncedAt: syncedAt.toString(),
        sourceCircuitId: sourceCircuitId.toString(),
        power: power.toString(),
        marks: marks.toString()
      },
      totalPower: totalPower.toString()
    },
    null,
    2
  )
);
