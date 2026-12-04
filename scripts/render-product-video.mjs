import { createReadStream, createWriteStream, existsSync, mkdirSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { spawn } from "node:child_process";

const root = process.cwd();
const port = 4399;
const chromePort = 9339;
const output = join(root, "docs", "TapeYield-Product-Video.webm");
const testMode = process.env.VIDEO_TEST === "1";
const contentTypes = { ".html": "text/html; charset=utf-8", ".png": "image/png", ".js": "text/javascript; charset=utf-8" };

const server = createServer((request, response) => {
  if (request.method === "POST" && request.url === "/save-video") {
    const target = createWriteStream(output);
    request.pipe(target);
    target.on("finish", () => { response.writeHead(200).end("saved"); });
    target.on("error", error => { response.writeHead(500).end(error.message); });
    return;
  }
  const pathname = new URL(request.url, `http://127.0.0.1:${port}`).pathname;
  const requested = pathname === "/" ? "/docs/tapeyield-product-video.html" : pathname;
  const safePath = normalize(requested).replace(/^(\.\.(\/|\\|$))+/, "");
  const filePath = join(root, safePath);
  if (!filePath.startsWith(root) || !existsSync(filePath) || statSync(filePath).isDirectory()) {
    response.writeHead(404).end("Not found");
    return;
  }
  response.writeHead(200, { "content-type": contentTypes[extname(filePath)] || "application/octet-stream", "cache-control": "no-store" });
  createReadStream(filePath).pipe(response);
});

await new Promise(resolve => server.listen(port, "127.0.0.1", resolve));
mkdirSync("/tmp/tapeyield-video-chrome", { recursive: true });
const chrome = spawn("google-chrome", [
  "--headless=new",
  "--no-sandbox",
  "--disable-dev-shm-usage",
  "--disable-background-timer-throttling",
  "--disable-backgrounding-occluded-windows",
  "--disable-renderer-backgrounding",
  "--autoplay-policy=no-user-gesture-required",
  `--remote-debugging-port=${chromePort}`,
  "--user-data-dir=/tmp/tapeyield-video-chrome",
  `http://127.0.0.1:${port}/${testMode ? "?test=1" : ""}`
], { stdio: ["ignore", "ignore", "pipe"] });

let chromeErrors = "";
chrome.stderr.on("data", chunk => { chromeErrors = (chromeErrors + chunk).slice(-8000); });

let completed = false;
let pageSocket;
let sequence = 0;
const pending = new Map();
async function connectPage(url) {
  if (pageSocket) return;
  pageSocket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    pageSocket.addEventListener("open", resolve, { once: true });
    pageSocket.addEventListener("error", reject, { once: true });
  });
  pageSocket.addEventListener("message", event => {
    const payload = JSON.parse(event.data);
    if (!payload.id || !pending.has(payload.id)) return;
    pending.get(payload.id)(payload);
    pending.delete(payload.id);
  });
}
function evaluate(expression) {
  const id = ++sequence;
  pageSocket.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression, returnByValue: true } }));
  return new Promise(resolve => pending.set(id, payload => resolve(payload.result?.result?.value)));
}
try {
  const deadline = Date.now() + (testMode ? 20_000 : 105_000);
  let lastTarget;
  while (Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 1000));
    const targets = await fetch(`http://127.0.0.1:${chromePort}/json`).then(response => response.json()).catch(() => []);
    const page = targets.find(target => target.type === "page");
    lastTarget = page;
    if (page?.webSocketDebuggerUrl) {
      await connectPage(page.webSocketDebuggerUrl);
      const state = await evaluate(`({ title: document.title, status: document.querySelector('#status')?.textContent })`);
      lastTarget = { ...page, state };
      if (state?.title === "RENDER_COMPLETE" && existsSync(output)) { completed = true; break; }
      if (state?.title === "RENDER_FAILED") throw new Error(`Browser video render failed: ${state.status}`);
    }
  }
  if (!completed) console.error(JSON.stringify({ lastTarget, chromeErrors }, null, 2));
} finally {
  pageSocket?.close();
  chrome.kill("SIGTERM");
  server.close();
}

if (!completed) throw new Error("TapeYield video render timed out");
console.log(JSON.stringify({ status: "ready", output, bytes: statSync(output).size, durationSeconds: testMode ? 2 : 60, format: "WebM (VP9/Opus)" }, null, 2));
