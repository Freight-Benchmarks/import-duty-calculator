// Import duty calculator: the math behind https://freightbenchmarks.com/import-duty-calculator/
//
// Copyright (C) 2026 Freight Benchmarks
// SPDX-License-Identifier: GPL-3.0-only
//
// This program is free software: you can redistribute it and/or modify it under the
// terms of the GNU General Public License as published by the Free Software
// Foundation, version 3.
//
// This program is distributed in the hope that it will be useful, but WITHOUT ANY
// WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A
// PARTICULAR PURPOSE. See the GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License along with this
// program. If not, see <https://www.gnu.org/licenses/>.
//
// What US Customs and Border Protection (CBP) collects on one formal entry, and the
// customs bond amount its published guidelines give. Pure functions on dollars,
// percentages and counts: no DOM, no network, no dependencies. The caller supplies
// the duty rates and the statutory figures (the merchandise processing fee rate and
// limits, the harbor maintenance fee rate, the bond guideline parameters);
// customs-fees.example.json has the shape and the values for one fiscal year.
//
// Loaded with a <script> tag this file sets the global FBDuty; under Node it is a
// CommonJS module.
(function (root, api) {
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.FBDuty = api;
})(typeof globalThis !== "undefined" ? globalThis : typeof self !== "undefined" ? self : this, (function () {
  "use strict";

  function round2(x) { return Math.round(x * 100) / 100; }
  // A positive, finite number, or 0 for anything else (NaN, negatives, strings, null).
  function num(x) { return typeof x === "number" && isFinite(x) && x > 0 ? x : 0; }

  // Merchandise processing fee on one formal entry: the ad valorem rate on the entered
  // value, no less than the minimum and no more than the maximum (19 CFR 24.23(b)(1)).
  // c: {rate_pct, min_usd, max_usd}. Zero value: no entry, no fee.
  function mpf(value, c) {
    var v = num(value);
    if (!v) return 0;
    return round2(Math.min(c.max_usd, Math.max(c.min_usd, v * c.rate_pct / 100)));
  }

  // Harbor maintenance fee: the rate on the value of cargo unloaded from a vessel, no
  // minimum, no maximum (19 CFR 24.24). c: {rate_pct}.
  function hmf(value, c) { return round2(num(value) * c.rate_pct / 100); }

  // Duty at one percentage of the entered value.
  function duty(value, pct) { return round2(num(value) * num(pct) / 100); }

  // The duty and fees on one formal entry.
  //   inp: value (entered value), ratePct (the general rate), addPct (additional
  //        duties: Section 301, 232 and the like, added up by the caller), sea (bool:
  //        the harbor maintenance fee applies to cargo unloaded from a vessel only),
  //        perYear (entries a year like this one, or 0)
  //   c:   {mpf: {rate_pct, min_usd, max_usd}, hmf: {rate_pct}}
  // Lines, in order and only where the amount is above zero: duty, add, mpf, hmf, each
  // {key, amount, src: "law"}; duty and add carry pct, mpf carries capped ("min",
  // "max" or ""). Totals: duties, fees, total, ratePct (both layers), pctOfValue
  // (total as a percentage of the value), year (0 when perYear is 0).
  function entry(inp, c) {
    var value = num(inp.value), lines = [];
    function add(key, amount, extra) {
      if (!(amount > 0)) return;
      var l = { key: key, amount: round2(amount), src: "law" };
      if (extra) for (var k in extra) l[k] = extra[k];
      lines.push(l);
    }
    var rp = num(inp.ratePct), ap = num(inp.addPct);
    if (value) {
      add("duty", duty(value, rp), { pct: rp });
      add("add", duty(value, ap), { pct: ap });
      var m = mpf(value, c.mpf);
      add("mpf", m, { capped: m === c.mpf.min_usd ? "min" : m === c.mpf.max_usd ? "max" : "" });
      if (inp.sea) add("hmf", hmf(value, c.hmf));
    }
    var duties = 0, fees = 0;
    lines.forEach(function (l) { if (l.key === "duty" || l.key === "add") duties += l.amount; else fees += l.amount; });
    var total = round2(duties + fees), perYear = Math.floor(num(inp.perYear));
    return {
      value: value, lines: lines, duties: round2(duties), fees: round2(fees), total: total,
      ratePct: round2(rp + ap), pctOfValue: value ? Math.round(total / value * 10000) / 100 : 0,
      perYear: perYear, year: perYear ? round2(total * perYear) : 0, sea: !!inp.sea
    };
  }

  // The amount CBP's guidelines give for an importer's continuous bond: the greater
  // of the minimum and the rate on a year's duties, taxes and fees, taken up to the
  // next step (the small step up to the threshold, the large step above it).
  // b: {min_usd, rate_pct, step_usd, step_to_usd, step_large_usd}. Returns the
  // amount, which rule set it ("min" or "rate") and the rate's result before steps.
  function bondContinuous(yearly, b) {
    var raw = num(yearly) * b.rate_pct / 100;
    var step = raw > b.step_to_usd ? b.step_large_usd : b.step_usd;
    var amt = Math.ceil(raw / step - 1e-9) * step;
    if (amt < b.min_usd) return { amount: b.min_usd, by: "min", raw: round2(raw) };
    return { amount: amt, by: "rate", raw: round2(raw) };
  }

  // A single transaction bond for one entry: the entered value plus the duties,
  // taxes and fees on it.
  function bondSingle(value, dutiesAndFees) { return round2(num(value) + num(dutiesAndFees)); }

  return { round2: round2, mpf: mpf, hmf: hmf, duty: duty, entry: entry, bondContinuous: bondContinuous, bondSingle: bondSingle };
})());
