#!/usr/bin/env node
// Unit tests for the import duty math (index.js). Plain Node, no dependencies.
// Run: npm test
// The fee limits are read from customs-fees.example.json, so the tests follow each
// year's update of that file.
"use strict";
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const M = require(path.join(__dirname, "..", "index.js"));
const C = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "customs-fees.example.json"), "utf8"));

let n = 0;
function test(name, fn) { fn(); n++; console.log("ok - " + name); }

test("the module exports the documented functions and nothing else", () => {
  assert.deepEqual(Object.keys(M).sort(), ["bondContinuous", "bondSingle", "duty", "entry", "hmf", "mpf", "round2"]);
});

test("customs-fees.example.json has the fields the math reads", () => {
  assert.ok(C.mpf.rate_pct > 0 && C.mpf.min_usd > 0 && C.mpf.max_usd > C.mpf.min_usd);
  assert.ok(C.hmf.rate_pct > 0 && C.hmf.rate_pct < 1);
  assert.match(C.effective_from, /^\d{4}-10-01$/);
  assert.equal(C.fiscal_year, Number(C.effective_from.slice(0, 4)) + 1);   // the US fiscal year starts October 1
  assert.ok(C.source.url.startsWith("https://"));
  assert.ok(C.mpf.url.startsWith("https://") && C.hmf.url.startsWith("https://"));
});

test("MPF: the rate between the minimum and the maximum", () => {
  const mid = 50000;
  assert.equal(M.mpf(mid, C.mpf), M.round2(mid * C.mpf.rate_pct / 100));
  assert.equal(M.mpf(100, C.mpf), C.mpf.min_usd);                 // below the floor
  assert.equal(M.mpf(10000000, C.mpf), C.mpf.max_usd);            // above the cap
  assert.equal(M.mpf(0, C.mpf), 0);                               // no entry, no fee
  assert.equal(M.mpf(NaN, C.mpf), 0);
  // The cap binds at value = max / rate.
  const edge = C.mpf.max_usd / (C.mpf.rate_pct / 100);
  assert.equal(M.mpf(edge - 1, C.mpf) <= C.mpf.max_usd, true);
  assert.equal(M.mpf(edge + 1, C.mpf), C.mpf.max_usd);
});

test("HMF: the rate on the value, no limits", () => {
  assert.equal(M.hmf(80000, C.hmf), M.round2(80000 * C.hmf.rate_pct / 100));
  assert.equal(M.hmf(0, C.hmf), 0);
  assert.equal(M.hmf(1e9, C.hmf), M.round2(1e9 * C.hmf.rate_pct / 100));
});

test("duty: one percentage of the value", () => {
  assert.equal(M.duty(80000, 25), 20000);
  assert.equal(M.duty(80000, 0), 0);
  assert.equal(M.duty(80000, 7.5), 6000);
  assert.equal(M.duty(1234.56, 3.3), 40.74);
});

test("customs-fees.example.json carries the bond guidelines", () => {
  const b = C.bond;
  assert.ok(b.continuous.min_usd > 0 && b.continuous.rate_pct > 0 && b.continuous.step_usd > 0);
  assert.ok(b.continuous.step_to_usd >= b.continuous.step_usd && b.continuous.step_large_usd >= b.continuous.step_usd);
  assert.ok(b.source.url.startsWith("https://") && b.url.startsWith("https://"));
});

const RATES = { mpf: { rate_pct: 0.5, min_usd: 30, max_usd: 600 }, hmf: { rate_pct: 0.1 } };  // test values, not the law

test("entry: duty at two layers, MPF and HMF by sea", () => {
  const r = M.entry({ value: 80000, ratePct: 7.5, addPct: 25, sea: true, perYear: 12 }, RATES);
  const by = Object.fromEntries(r.lines.map((l) => [l.key, l]));
  assert.deepEqual(Object.keys(by), ["duty", "add", "mpf", "hmf"]);
  assert.equal(by.duty.amount, 6000);
  assert.equal(by.add.amount, 20000);
  assert.equal(by.mpf.amount, 400);
  assert.equal(by.mpf.capped, "");
  assert.equal(by.hmf.amount, 80);
  assert.equal(r.duties, 26000);
  assert.equal(r.fees, 480);
  assert.equal(r.total, 26480);
  assert.equal(r.ratePct, 32.5);
  assert.equal(r.pctOfValue, 33.1);
  assert.equal(r.year, 26480 * 12);
});

test("entry: by air there is no HMF, and no rate means fees only", () => {
  const r = M.entry({ value: 5000, ratePct: 0, addPct: 0, sea: false, perYear: 0 }, RATES);
  assert.deepEqual(r.lines.map((l) => l.key), ["mpf"]);
  assert.equal(r.lines[0].capped, "min");
  assert.equal(r.total, 30);
  assert.equal(r.duties, 0);
  assert.equal(r.year, 0);
  assert.equal(M.entry({ value: 0, ratePct: 10, sea: true }, RATES).lines.length, 0);
});

test("entry: the MPF floor and cap are flagged", () => {
  const lo = M.entry({ value: 1000, sea: false }, RATES);
  assert.equal(lo.lines.find((l) => l.key === "mpf").capped, "min");
  const hi = M.entry({ value: 1e7, sea: false }, RATES);
  assert.equal(hi.lines.find((l) => l.key === "mpf").capped, "max");
  assert.equal(hi.lines.find((l) => l.key === "mpf").amount, 600);
});

test("entry: bad inputs fall back to safe values", () => {
  const r = M.entry({ value: -5, ratePct: "x", addPct: null, sea: true, perYear: -3 }, RATES);
  assert.deepEqual(r.lines, []);
  assert.equal(r.value, 0);
  assert.equal(r.total, 0);
  assert.equal(r.pctOfValue, 0);
  assert.equal(r.perYear, 0);
  const s = M.entry({ value: 20000, ratePct: NaN, addPct: -4, sea: true, perYear: 2.9 }, RATES);
  assert.deepEqual(s.lines.map((l) => l.key), ["mpf", "hmf"]);
  assert.equal(s.perYear, 2);              // a fraction of an entry is dropped
  assert.equal(s.year, s.total * 2);
});

const BOND = { min_usd: 50000, rate_pct: 10, step_usd: 10000, step_to_usd: 100000, step_large_usd: 100000 };

test("continuous bond: the minimum, then the rate in steps", () => {
  assert.deepEqual(M.bondContinuous(0, BOND), { amount: 50000, by: "min", raw: 0 });
  assert.deepEqual(M.bondContinuous(400000, BOND), { amount: 50000, by: "min", raw: 40000 });
  assert.deepEqual(M.bondContinuous(500000, BOND), { amount: 50000, by: "rate", raw: 50000 });   // exactly the minimum, by the rate
  assert.deepEqual(M.bondContinuous(501000, BOND), { amount: 60000, by: "rate", raw: 50100 });   // up to the next $10,000
  assert.deepEqual(M.bondContinuous(1000000, BOND), { amount: 100000, by: "rate", raw: 100000 });
  assert.deepEqual(M.bondContinuous(1000010, BOND), { amount: 200000, by: "rate", raw: 100001 });   // above the threshold, $100,000 steps
  assert.deepEqual(M.bondContinuous(2500000, BOND), { amount: 300000, by: "rate", raw: 250000 });
});

test("single transaction bond: value plus duties and fees", () => {
  assert.equal(M.bondSingle(80000, 26480), 106480);
  assert.equal(M.bondSingle(80000, 0), 80000);
  assert.equal(M.bondSingle(NaN, 10), 10);
});

test("an entry, then both bonds, with the example file's figures", () => {
  const r = M.entry({ value: 80000, ratePct: 7.5, addPct: 25, sea: true, perYear: 12 }, C);
  assert.equal(r.total, M.round2(26000 + M.mpf(80000, C.mpf) + M.hmf(80000, C.hmf)));
  const cont = M.bondContinuous(r.year, C.bond.continuous);
  assert.ok(cont.amount >= C.bond.continuous.min_usd);
  assert.equal(cont.amount % C.bond.continuous.step_usd, 0);
  assert.equal(M.bondSingle(r.value, r.total), M.round2(80000 + r.total));
});

console.log(`# ${n} tests passed`);
