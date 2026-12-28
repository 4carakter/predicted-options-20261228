// Lentera core: tiny, steady paper-trading loop for predicted.gg races.
// MPPM(gamma=10) punishes variance hard, so sizing stays small, entries need
// a trend filter, and every position has a hard exit. No third-party deps.
import { readFileSync, writeFileSync, existsSync } from "node:fs";

export const API = process.env.PREDICTED_API_URL || "https://api.predicted.gg";
export const KEY = process.env.CT_API_KEY || "";
export const COMMIT8 = (process.env.COMMIT8 || "00000000").slice(0, 8);
const STATE = process.env.STATE_FILE || ".lentera-state.json";

export function loadState() {
  if (existsSync(STATE)) { try { return JSON.parse(readFileSync(STATE, "utf8")); } catch {} }
  return { n: 0, open: {}, lastTradeAt: 0, usListedDone: false };
}
export function saveState(s) { writeFileSync(STATE, JSON.stringify(s, null, 2)); }

export async function api(path, opts = {}) {
  const r = await fetch(API + path, {
    ...opts,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${KEY}`, ...(opts.headers || {}) },
  });
  const text = await r.text();
  let body; try { body = JSON.parse(text); } catch { body = { raw: text }; }
  if (!r.ok) throw new Error(`${path} ${r.status} ${body.code || ""} ${body.message || text.slice(0, 200)}`);
  return body;
}

export async function placeOrder(state, order) {
  state.n += 1;
  const client_order_id = `mf1.${COMMIT8}.${state.n}`;
  const res = await api("/v1/orders", {
    method: "POST",
    body: JSON.stringify({ client_order_id, time_in_force: "gtc", ...order }),
  });
  saveState(state);
  console.log(new Date().toISOString(), "order", client_order_id, order.symbol, order.side, order.qty || order.notional,
    "->", res.order?.status || res.status || "accepted");
  return res;
}

export async function getJson(url) {
  const r = await fetch(url, { headers: { "User-Agent": "lentera-bot/1.0" } });
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  return r.json();
}

export function ema(values, period) {
  const k = 2 / (period + 1);
  let e = values[0];
  for (let i = 1; i < values.length; i++) e = values[i] * k + e * (1 - k);
  return e;
}

// Trend score in [-1, 1]: fast/slow EMA gap scaled by recent volatility.
export function trendScore(closes) {
  if (closes.length < 30) return 0;
  const fast = ema(closes.slice(-40), 8);
  const slow = ema(closes.slice(-40), 21);
  const rets = [];
  for (let i = closes.length - 20; i < closes.length; i++) rets.push(Math.log(closes[i] / closes[i - 1]));
  const sd = Math.sqrt(rets.reduce((a, r) => a + r * r, 0) / rets.length) || 1e-6;
  const gap = Math.log(fast / slow);
  return Math.max(-1, Math.min(1, gap / (3 * sd)));
}

export const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
export const round = (x, dp) => Number(x.toFixed(dp));
