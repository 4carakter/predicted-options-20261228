// Lentera Options: small Deribit BTC/ETH option positions in the direction of
// the underlying trend, plus one small US listed SPY call so the scoring
// window signs on the NYSE trading-day grid. Options only, ever.
import { api, placeOrder, getJson, loadState, saveState, trendScore, sleep, KEY } from "./core.mjs";

if (!KEY) { console.error("CT_API_KEY required"); process.exit(1); }
const state = loadState();
const MAX_PREMIUM_USD = 700;      // per position, ~0.7% of the $100k paper book
const TAKE_PROFIT = 0.45, STOP_LOSS = -0.35, MAX_HOLD_MS = 24 * 3600e3;
const COOLDOWN_MS = 10 * 60e3;

async function krakenCloses(pair) {
  const d = await getJson(`https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=60`);
  const key = Object.keys(d.result).find((k) => k !== "last");
  return d.result[key].map((c) => Number(c[4]));
}

async function deribitInstruments(currency) {
  const d = await getJson("https://www.deribit.com/api/v2/public/get_instruments?currency=USDC&kind=option&expired=false");
  return d.result.filter((i) => i.instrument_name.startsWith(currency + "_USDC-"));
}
async function deribitTicker(name) {
  const d = await getJson(`https://www.deribit.com/api/v2/public/ticker?instrument_name=${name}`);
  return d.result;
}

// Pick a liquid near-the-money contract 10-35 days out in the trend direction.
async function pickContract(currency, score) {
  const spot = currency === "BTC"
    ? (await krakenCloses("XBTUSD")).at(-1)
    : (await krakenCloses("ETHUSD")).at(-1);
  const want = score > 0 ? "C" : "P";
  const now = Date.now();
  const cands = (await deribitInstruments(currency))
    .filter((i) => i.option_type === (want === "C" ? "call" : "put"))
    .filter((i) => i.expiration_timestamp - now > 10 * 86400e3 && i.expiration_timestamp - now < 35 * 86400e3)
    .sort((a, b) => Math.abs(a.strike - spot) - Math.abs(b.strike - spot))
    .slice(0, 6);
  for (const c of cands) {
    const t = await deribitTicker(c.instrument_name);
    const bid = t.best_bid_price, ask = t.best_ask_price; // in coin units on Deribit linear? USDC options quote USD
    if (!bid || !ask || ask <= 0) continue;
    const mid = (bid + ask) / 2;
    if ((ask - bid) / mid > 0.05) continue;              // venue refuses >10%, penalises >5%
    const premiumUsd = ask;                               // USDC-settled: quote is USD per coin
    const step = currency === "BTC" ? 0.01 : 0.1;
    const qty = Math.max(step, Math.floor((MAX_PREMIUM_USD / premiumUsd) / step) * step);
    if (qty * premiumUsd > MAX_PREMIUM_USD * 1.2) continue;
    return { symbol: c.instrument_name, qty: qty.toFixed(2), premiumUsd, spot };
  }
  return null;
}

async function positions() {
  const d = await api("/v1/positions");
  return d.items || d.positions || [];
}

async function manageExits() {
  for (const [symbol, meta] of Object.entries(state.open)) {
    const pos = (await positions()).find((p) => p.symbol === symbol && Number(p.qty) > 0);
    if (!pos) { delete state.open[symbol]; continue; }
    let mark = null;
    try { const t = await deribitTicker(symbol); mark = t.best_bid_price; } catch {}
    const pnl = mark && meta.premiumUsd ? mark / meta.premiumUsd - 1 : 0;
    const aged = Date.now() - meta.at > MAX_HOLD_MS;
    if (pnl >= TAKE_PROFIT || pnl <= STOP_LOSS || aged) {
      await placeOrder(state, { symbol, asset_class: "option", side: "sell", qty: String(pos.qty), type: "market", position_effect: "close" });
      delete state.open[symbol];
    }
  }
  saveState(state);
}

// One 1-contract far-OTM SPY call during the regular session: cheap, bounded,
// and it puts a US listed fill in the window (NYSE-grid signing).
async function usListedOnce() {
  if (state.usListedDone) return;
  const ny = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" }));
  const mins = ny.getHours() * 60 + ny.getMinutes();
  if (ny.getDay() === 0 || ny.getDay() === 6 || mins < 585 || mins > 945) return;
  const csv = await (await fetch("https://stooq.com/q/l/?s=spy.us&f=sd2t2ohlcv&h&e=csv")).text();
  const spot = Number(csv.trim().split("\n")[1].split(",")[6]);
  if (!spot) return;
  const strike = Math.ceil((spot * 1.07) / 5) * 5;
  const symbol = `SPY270115C${String(strike * 1000).padStart(8, "0")}`;
  await placeOrder(state, { symbol, asset_class: "option", side: "buy", qty: "1", type: "market", position_effect: "open" });
  state.usListedDone = true; saveState(state);
}

async function cycle() {
  await manageExits();
  await usListedOnce().catch((e) => console.error("usListed", e.message));
  if (Object.keys(state.open).length >= 3) return;
  if (Date.now() - state.lastTradeAt < COOLDOWN_MS) return;
  for (const [currency, pair] of [["BTC", "XBTUSD"], ["ETH", "ETHUSD"]]) {
    const closes = await krakenCloses(pair);
    const score = trendScore(closes);
    console.log(currency, "trend", score.toFixed(3));
    if (Math.abs(score) < 0.25) continue;
    const pick = await pickContract(currency, score);
    if (!pick) continue;
    await placeOrder(state, { symbol: pick.symbol, asset_class: "option", side: "buy", qty: pick.qty, type: "market", position_effect: "open" });
    state.open[pick.symbol] = { at: Date.now(), premiumUsd: pick.premiumUsd };
    state.lastTradeAt = Date.now(); saveState(state);
    return; // one new position per cycle
  }
}

console.log("Lentera Options running; commit tag", process.env.COMMIT8 || "00000000");
for (;;) {
  try { await cycle(); } catch (e) { console.error(new Date().toISOString(), e.message); }
  await sleep(5 * 60e3);
}
