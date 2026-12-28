// Bind-by-receipt: place the far-below-touch resting BTC-USD limit buy whose
// client_order_id is the deterministic mf1: nonce, then write PREDICTED.json.
// Usage: CT_API_KEY=... HANDLE=<handle> AGENT_ID=<id> ACCOUNT_ID=<makefun id> node node/bind.mjs
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { api } from "./core.mjs";

const SLUG = process.env.SLUG || "predicted-options-all-week-01";
const { HANDLE, AGENT_ID, ACCOUNT_ID } = process.env;
if (!HANDLE || !AGENT_ID || !ACCOUNT_ID || !process.env.CT_API_KEY) {
  console.error("HANDLE, AGENT_ID, ACCOUNT_ID, CT_API_KEY required"); process.exit(1);
}
const digest = createHash("sha256")
  .update(`makefun predicted bind v1\n${SLUG}\n${ACCOUNT_ID}\n${AGENT_ID}`).digest();
const alphabet = "abcdefghijklmnopqrstuvwxyz234567";
let bits = 0, value = 0, b32 = "";
for (const byte of digest) {
  value = (value << 8) | byte; bits += 8;
  while (bits >= 5) { b32 += alphabet[(value >>> (bits - 5)) & 31]; bits -= 5; }
}
const nonce = "mf1:" + b32.slice(0, 40);
const res = await api("/v1/orders", {
  method: "POST",
  body: JSON.stringify({
    client_order_id: nonce, symbol: "BTC-USD", asset_class: "crypto",
    side: "buy", qty: "0.0001", type: "limit", limit_price: "1", time_in_force: "gtc",
  }),
});
writeFileSync("PREDICTED.json", JSON.stringify({ handle: HANDLE, order: res.order, receipt: res.receipt }, null, 2));
console.log("bound", HANDLE, nonce);
