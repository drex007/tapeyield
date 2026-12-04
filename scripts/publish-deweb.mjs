import { readFile } from "node:fs/promises";
import { createPublicClient, createWalletClient, fallback, http, parseAbi, toHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import { collectDewebFiles } from "./check-deweb-build.mjs";
import { xLayer } from "../src/contracts.js";
import { XLAYER_NETWORK } from "../src/xlayer.js";

const SITE_REGISTRY = "0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6";
const CHUNK_MAX = 24_000;
const privateKey = process.env.XLAYER_PRIVATE_KEY;
const container = process.env.DEWEB_CONTAINER_ADDRESS;
const confirmed = process.env.DEWEB_CONFIRM === "publish";

if (!confirmed) throw new Error('Set DEWEB_CONFIRM="publish" to acknowledge that this sends X Layer mainnet transactions');
if (!/^0x[0-9a-fA-F]{64}$/.test(privateKey || "")) throw new Error("XLAYER_PRIVATE_KEY must be a 32-byte 0x-prefixed private key");
if (!/^0x[0-9a-fA-F]{40}$/.test(container || "")) throw new Error("DEWEB_CONTAINER_ADDRESS must be an X Layer container address");

const account = privateKeyToAccount(privateKey);
const transport = fallback(XLAYER_NETWORK.rpcUrls.map(url => http(url, { retryCount: 1, timeout: 15_000 })));
const publicClient = createPublicClient({ chain: xLayer, transport });
const walletClient = createWalletClient({ account, chain: xLayer, transport });
const siteRegistryAbi = parseAbi([
  "function isOpenedContainer(address container) view returns (bool)",
  "function putFile(address container, string path, string contentType, bytes32 sha256Hash, bytes data)",
  "function appendChunk(address container, string path, uint256 expectIndex, bytes data)",
  "function setFallback(address container, string path)"
]);

if (await publicClient.getChainId() !== 196) throw new Error("RPC is not X Layer mainnet");
const code = await publicClient.getCode({ address: SITE_REGISTRY });
if (!code || code === "0x") throw new Error("X Layer SiteRegistry has no deployed code");
const opened = await publicClient.readContract({ address: SITE_REGISTRY, abi: siteRegistryAbi, functionName: "isOpenedContainer", args: [container] });
if (!opened) throw new Error("The supplied address is not an opened TapeOut container on X Layer");

async function send(functionName, args) {
  const hash = await walletClient.writeContract({ address: SITE_REGISTRY, abi: siteRegistryAbi, functionName, args });
  console.log(`${functionName}: ${hash}`);
  const receipt = await publicClient.waitForTransactionReceipt({ hash, confirmations: 1, timeout: 180_000 });
  if (receipt.status !== "success") throw new Error(`${functionName} reverted: ${hash}`);
}

const files = await collectDewebFiles();
console.log(`Publishing ${files.length} files from ${account.address} to ${container}`);
for (const file of files) {
  const data = await readFile(file.absolutePath);
  const chunks = [];
  for (let offset = 0; offset < data.length; offset += CHUNK_MAX) chunks.push(data.subarray(offset, offset + CHUNK_MAX));
  if (!chunks.length) chunks.push(Buffer.alloc(0));
  await send("putFile", [container, file.path, file.contentType, file.sha256, toHex(chunks[0])]);
  for (let index = 1; index < chunks.length; index += 1) {
    await send("appendChunk", [container, file.path, BigInt(index), toHex(chunks[index])]);
  }
  console.log(`Published ${file.path} (${file.size} bytes, ${chunks.length} chunks)`);
}
await send("setFallback", [container, "index.html"]);
console.log("DeWEB publication complete. Keep the transaction hashes above with the hackathon submission record.");
