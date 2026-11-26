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
  document.querySelector('#market-search').value = 'Vector';
  document.querySelector('#market-search').dispatchEvent(new Event('input'));
  const searchFiltered = document.querySelectorAll('#market-grid .market-card').length === 1;
  document.querySelector('#market-search').value = '';
  document.querySelector('#market-search').dispatchEvent(new Event('input'));

  click('#wallet-button');
  const walletModalOpened = visible('#wallet-modal');
  click('[data-wallet="OKX Wallet"]');
  const walletConnected = document.querySelector('#wallet-button').classList.contains('connected') && document.querySelector('.wallet-label').textContent.includes('0x71d4');

  click('[data-page="miners"]');
  click('[data-action="open-listing"]');
  const listingModalOpened = visible('#listing-modal');
  document.querySelector('#listing-form input[type="checkbox"]').checked = true;
  document.querySelector('#listing-form').requestSubmit();
  const listingCreated = document.querySelector('#activity-feed .activity-copy strong').textContent === 'Miner listing confirmed';

  click('[data-page="marketplace"]');
  click('[data-rent="vector"]');
  const rentalModalOpened = visible('#rent-modal');
  click('[data-action="confirm-rental"]');
  const rentalCreated = document.querySelector('#activity-feed .activity-copy strong').textContent === 'Miner rental started';

  click('[data-action="open-deposit"]');
  const depositModalOpened = visible('#deposit-modal');
  click('[data-action="confirm-deposit"]');
  const depositCreated = document.querySelector('#activity-feed .activity-copy strong').textContent === 'Vault deposit confirmed';

  click('[data-page="activity"]');
  const activityOpened = document.querySelector('#page-activity').classList.contains('active');
  const hasNewEvents = document.querySelectorAll('#activity-feed .activity-item').length >= 9;
  return { marketOpened, searchFiltered, walletModalOpened, walletConnected, listingModalOpened, listingCreated, rentalModalOpened, rentalCreated, depositModalOpened, depositCreated, activityOpened, hasNewEvents };
})()`);

socket.close();
const failed = Object.entries(results).filter(([, passed]) => !passed).map(([name]) => name);
console.log(JSON.stringify(results, null, 2));
if (failed.length) {
  console.error(`Smoke checks failed: ${failed.join(", ")}`);
  process.exitCode = 1;
}
