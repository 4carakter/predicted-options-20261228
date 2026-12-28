import assert from "node:assert";
import { ema, trendScore } from "./core.mjs";
assert.ok(Math.abs(ema([1, 1, 1], 5) - 1) < 1e-9);
const up = Array.from({ length: 60 }, (_, i) => 100 * Math.exp(i * 0.004));
const flat = Array.from({ length: 60 }, () => 100);
assert.ok(trendScore(up) > 0.3, "uptrend scores positive");
assert.ok(Math.abs(trendScore(flat)) < 0.1, "flat scores near zero");
console.log("tests ok");
