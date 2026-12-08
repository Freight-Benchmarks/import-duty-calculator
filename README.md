# Import duty calculator

The math behind the Freight Benchmarks import duty calculator. For one formal US customs entry it works out the duty at up to two rate layers (a general rate and the additional duties), the Merchandise Processing Fee held between its minimum and maximum, and the Harbor Maintenance Fee on cargo that arrives by sea; it also gives the customs bond amount under the guidelines US Customs and Border Protection (CBP) publishes, for a continuous bond and for a single transaction bond.

**Live calculator: <https://freightbenchmarks.com/import-duty-calculator/>**

[Freight Benchmarks](https://freightbenchmarks.com/) runs the calculator and publishes benchmarks of the fees US importers are billed on container shipments.

The code is one file of pure functions on dollars, percentages and counts. It has no dependencies, touches no DOM and makes no network calls. You supply the duty rates and the statutory figures; `customs-fees.example.json` holds those figures for one fiscal year.

## Install

The package is not on the npm registry. Install it from GitHub:

```sh
npm install github:Freight-Benchmarks/import-duty-calculator
```

or copy `index.js` (and `customs-fees.example.json`, if you want the figures) into your project. Keep the license header in the file.

## Use

### Node

```js
const duty = require("@freightbenchmarks/import-duty-calculator");
const fees = require("@freightbenchmarks/import-duty-calculator/customs-fees.example.json");

const r = duty.entry({ value: 80000, ratePct: 7.5, addPct: 25, sea: true, perYear: 12 }, fees);
console.log(r.total);   // 26377.12
```

### Browser

Loaded with a `<script>` tag, the file sets one global, `FBDuty`:

```html
<script src="index.js"></script>
<script>
  var fees = {
    mpf: { rate_pct: 0.3464, min_usd: 34.58, max_usd: 670.86 },
    hmf: { rate_pct: 0.125 }
  };
  var r = FBDuty.entry({ value: 80000, ratePct: 7.5, addPct: 25, sea: true }, fees);
  console.log(r.total);   // 26377.12
</script>
```

The figures above are the fiscal year 2027 values from `customs-fees.example.json`. Check them before you rely on them (see [The statutory figures](#the-statutory-figures)).

## API

Every amount is in US dollars, rounded to the cent. Every rate is a percentage: `7.5` means 7.5%.

Money, rate and count arguments must be JavaScript numbers. Anything that is not a positive, finite number (a negative, `NaN`, `null`, `undefined`, or a string such as `"5"`) counts as 0, so parse form input before you call. The fee and bond parameter objects are not validated: pass every field.

### `entry(inp, c)`

The duty and fees on one formal entry.

`inp`:

| Field | Type | Meaning |
|---|---|---|
| `value` | number | Entered value of the goods |
| `ratePct` | number | The general duty rate, or the preferential rate under a trade agreement |
| `addPct` | number | The additional duties, added up by the caller: Section 301, Section 232, other trade measures, antidumping or countervailing duty. Optional |
| `sea` | boolean | `true` when the goods are unloaded from a vessel. The Harbor Maintenance Fee is charged only then |
| `perYear` | number | Entries a year like this one, for the yearly total. Optional; a fraction is dropped |

`c`: `{ mpf: { rate_pct, min_usd, max_usd }, hmf: { rate_pct } }`. The parsed `customs-fees.example.json` has this shape.

Returns:

| Field | Meaning |
|---|---|
| `value` | The entered value used (0 if the input was not a positive number) |
| `lines` | The lines of the estimate, in this order, each only when its amount is above zero: `duty`, `add`, `mpf`, `hmf` |
| `duties` | `duty` plus `add` |
| `fees` | `mpf` plus `hmf` |
| `total` | `duties` plus `fees` |
| `ratePct` | `ratePct` plus `addPct` |
| `pctOfValue` | `total` as a percentage of `value`, to two decimals |
| `perYear` | Entries a year used, a whole number |
| `year` | `total` times `perYear`, or 0 when `perYear` is 0 |
| `sea` | The `sea` input as a boolean |

Each line is `{ key, amount, src }`, where `src` is always `"law"`: the line follows from the rates you passed in. The `duty` and `add` lines also carry `pct`, the rate applied. The `mpf` line carries `capped`: `"min"` when the fee is the minimum, `"max"` when it is the maximum, `""` otherwise.

With no entered value there is no entry: `lines` is empty and every total is 0.

### `mpf(value, c)`

The Merchandise Processing Fee on one formal entry. `c`: `{ rate_pct, min_usd, max_usd }`. Returns a number; 0 when `value` is 0.

### `hmf(value, c)`

The Harbor Maintenance Fee on the value of cargo unloaded from a vessel. `c`: `{ rate_pct }`. Returns a number. The function does not know how the goods arrive: call it for ocean cargo only, or use `entry` with `sea`.

### `duty(value, pct)`

Duty at one percentage of the entered value. Returns a number.

### `bondContinuous(yearly, b)`

The continuous bond amount under CBP's guidelines. `yearly` is a year's duties, taxes and fees. `b`: `{ min_usd, rate_pct, step_usd, step_to_usd, step_large_usd }`; `bond.continuous` in `customs-fees.example.json` has this shape.

Returns `{ amount, by, raw }`: the bond amount; `"min"` when the minimum set it or `"rate"` when the rate did; and the rate's result before it was taken up to a step.

### `bondSingle(value, dutiesAndFees)`

The single transaction bond amount for one entry: the entered value plus the duties, taxes and fees on it. Returns a number.

### `round2(x)`

`x` rounded to two decimals with `Math.round(x * 100) / 100`. The other functions use it for every amount they return.

## Worked examples

The output below was produced by running the code with the figures in `customs-fees.example.json` (fiscal year 2027).

### An ocean entry with two duty layers

Goods with an entered value of $80,000, a general rate of 7.5%, additional duties of 25%, arriving by sea, 12 entries a year:

```js
const duty = require("@freightbenchmarks/import-duty-calculator");
const fees = require("@freightbenchmarks/import-duty-calculator/customs-fees.example.json");

const r = duty.entry({ value: 80000, ratePct: 7.5, addPct: 25, sea: true, perYear: 12 }, fees);
console.log(r);
```

```
{
  value: 80000,
  lines: [
    { key: 'duty', amount: 6000, src: 'law', pct: 7.5 },
    { key: 'add', amount: 20000, src: 'law', pct: 25 },
    { key: 'mpf', amount: 277.12, src: 'law', capped: '' },
    { key: 'hmf', amount: 100, src: 'law' }
  ],
  duties: 26000,
  fees: 377.12,
  total: 26377.12,
  ratePct: 32.5,
  pctOfValue: 32.97,
  perYear: 12,
  year: 316525.44,
  sea: true
}
```

### The bonds for that entry

```js
console.log(duty.bondContinuous(r.year, fees.bond.continuous));
console.log(duty.bondContinuous(1250000, fees.bond.continuous));
console.log(duty.bondSingle(r.value, r.total));
```

```
{ amount: 50000, by: 'min', raw: 31652.54 }
{ amount: 200000, by: 'rate', raw: 125000 }
106377.12
```

A year of these entries carries $316,525.44 in duties and fees. Ten percent of that is $31,652.54, below the $50,000 minimum, so the minimum sets the continuous bond. An importer with $1,250,000 a year in duties, taxes and fees gets $125,000 from the rate, which is above the $100,000 threshold and so goes up to the next $100,000: $200,000. The single transaction bond is the $80,000 of goods plus the $26,377.12 of duties and fees.

### The fee at its minimum and at its maximum

A duty-free $4,000 entry by air, then a $500,000 ocean entry at 2.5%:

```js
const small = duty.entry({ value: 4000, ratePct: 0, sea: false }, fees);
console.log(small.lines, small.total);

const large = duty.entry({ value: 500000, ratePct: 2.5, sea: true }, fees);
console.log(large.lines, large.total, large.pctOfValue);
```

```
[ { key: 'mpf', amount: 34.58, src: 'law', capped: 'min' } ] 34.58
[
  { key: 'duty', amount: 12500, src: 'law', pct: 2.5 },
  { key: 'mpf', amount: 670.86, src: 'law', capped: 'max' },
  { key: 'hmf', amount: 625, src: 'law' }
] 13795.86 2.76
```

The small entry has no duty line because the rate is 0, and no Harbor Maintenance Fee because it arrives by air. Its Merchandise Processing Fee is the minimum. The large entry pays the maximum.

## How the amounts are computed

**Duty.** The entered value times the rate, for each of the two layers apart: `value × ratePct / 100` and `value × addPct / 100`. For most imports the entered value is the price paid or payable to the supplier, without the international freight and insurance.

**Merchandise Processing Fee (MPF).** `value × rate_pct / 100`, but no less than `min_usd` and no more than `max_usd` per formal entry (19 CFR 24.23(b)(1)). With the fiscal year 2027 figures, 0.3464% between $34.58 and $670.86, the minimum applies to entries under about $9,983 and the maximum to entries over about $193,666. An entry with no value pays no fee.

**Harbor Maintenance Fee (HMF).** `value × rate_pct / 100`, with no minimum and no maximum (19 CFR 24.24). It is charged on cargo unloaded from a vessel at a US port, so `entry` adds it only when `sea` is true. Goods that arrive by air, or by truck or rail, do not pay it.

**Continuous bond.** CBP's guide sets an importer's continuous bond at the greater of a minimum and a rate on the duties, taxes and fees of the previous 12 months, in steps. The function does this:

1. `raw = yearly × rate_pct / 100`.
2. The step is `step_usd` while `raw` is at or below `step_to_usd`, and `step_large_usd` above it.
3. `raw` goes up to the next multiple of the step. An exact multiple stays where it is.
4. If the result is below `min_usd`, the amount is `min_usd` and `by` is `"min"`. Otherwise `by` is `"rate"`.

With the figures in the example file: $50,000 or 10% of the year's duties, taxes and fees, whichever is greater, in steps of $10,000 up to $100,000 and in steps of $100,000 above that.

What you pass as `yearly` is up to you. The live calculator passes `entry(...).year` when the visitor gives the entries a year, and otherwise `entry(...).total`, treating the one entry as the whole year.

**Single transaction bond.** The entered value plus the duties, taxes and fees on the entry: `value + dutiesAndFees`. The live calculator passes `entry(...).value` and `entry(...).total`.

A bond amount is the size of the guarantee to CBP, not its price. A surety sells the bond for a premium, which this code does not estimate.

## The statutory figures

`customs-fees.example.json` holds statutory US customs user fees and CBP bond guidelines. They are set by law or published by CBP, not measured. The file has:

- the Merchandise Processing Fee rate, minimum and maximum, with the fiscal year they apply to, the date they took effect, and the Federal Register notice and regulation they come from;
- the Harbor Maintenance Fee rate and its regulation;
- the continuous bond parameters (minimum, rate, the two steps and the threshold between them), with the CBP guide and regulation they come from.

CBP adjusts the Merchandise Processing Fee minimum and maximum for inflation every October 1, so the file goes out of date each year. The current values are kept at <https://freightbenchmarks.com/import-duty-calculator/>. Before you rely on the file, check it against that page or against the sources it cites.

## What it does not do

- **No tariff classification and no duty-rate lookup.** The caller supplies both rates. Rates are looked up in the [Harmonized Tariff Schedule](https://hts.usitc.gov/).
- **No trade-remedy determination.** Whether Section 301, Section 232, antidumping, countervailing or other additional duties apply to the goods and their origin is for you to settle; the code takes their sum as `addPct`.
- **Percentage rates only.** Specific duties (an amount per unit or per kilogram) and compound rates are not supported.
- **One formal entry.** It does not cover informal entries, which pay a different Merchandise Processing Fee, entries into a foreign-trade zone, excise taxes, or quota.
- **The general bond rules only.** CBP's guide has other amounts for some cases, such as unconditionally duty-free goods and restricted merchandise, and CBP can require a larger bond. The bond premium is not estimated.
- **No valuation.** It takes the entered value as given.
- **It is not customs advice.**

## Tests

```sh
npm test
```

The tests are plain Node with `node:assert` and need nothing installed. They read the fee limits from `customs-fees.example.json`, so they keep passing when that file is updated for a new fiscal year.

## Related

- [Landed cost calculator](https://freightbenchmarks.com/landed-cost-calculator/): the whole cost of a container to the door, with freight, delivery, duty, the customs fees and the charges billed after arrival
- [freightbenchmarks/landed-cost-calculator](https://github.com/Freight-Benchmarks/landed-cost-calculator): the source of that calculator's math
- [Freight Benchmarks data](https://freightbenchmarks.com/data/): the fee benchmark data and its license

## License

Copyright (C) 2026 Freight Benchmarks.

This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation, version 3 (GPL-3.0-only). It is distributed without any warranty. See [LICENSE](LICENSE).

The license covers the code. The rates, limits and bond guideline figures in `customs-fees.example.json` are public law and public CBP guidance.

## Disclaimer

These are estimates, not legal, tax or customs advice. Confirm every figure with a licensed customs broker or with CBP.
