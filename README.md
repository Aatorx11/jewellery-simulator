# Jewellery simulator

Carving a gemstone makes it lighter. Should the game recalculate its value from the remaining weight? In this prototype, the craftsman's work changes the value of the whole stone. The simulator tracks lost material separately so that a successful carve cannot accidentally apply the weight loss to the price a second time.

This is the crafting module from my browser-based game economy prototype, developed with AI assistance. I focused on the decisions a player makes before paying for a process and on making each outcome reproducible. The sample keeps the original calculations and tests. Material labels have been translated into English.

## One stone, two outcomes

The sample rates charge 19 coins for a manual carve on a 1,001 mg stone worth 101 coins. That includes 13 coins in fees and two units of abrasive at three coins each. With the success probability set to 50%, two different rolls give these results.

| Roll | Result | Remaining mass | Waste | Stone value | Change after costs |
| --- | --- | ---: | ---: | ---: | ---: |
| 0.2 | Success | 900 mg | 101 mg | 122 coins | +2 coins |
| 0.8 | Failure | 700 mg | 301 mg | 101 coins | −19 coins |

Both rows account for every milligram. The last column subtracts the starting value and processing cost from the final stone value. These are fictional game parameters.

## Reproduce the calculation

Run `node` from this directory and paste the following example.

```js
const { processingQuote, carveOutcome } = require('./crafting-rules.js')
const stone = { massMg: 1001, value: 101 }
const quote = processingQuote({ massMg: stone.massMg, process: 'carve', method: 'manual' })
for (const roll of [0.2, 0.8]) {
  const result = carveOutcome({ ...stone, roll, successProbability: 0.5 })
  console.log(result, result.value - stone.value - quote.totalCost)
}
```

## Rules and verification

[crafting-rules.js](crafting-rules.js) exposes a quotation function and two outcome functions. The caller supplies the random roll, so the browser and a command-line run can replay the same decision. The functions use `BigInt` for mass and price ratios, round at defined steps, and reject unsafe integer results. Quoting a job leaves the inventory unchanged.

Run `node test-crafting.cjs` to execute [the test suite](test-crafting.cjs). All 13 tests passed on Node.js 24.24.0 using only built-in modules. The suite covers rounding, invalid inputs, probability boundaries and conservation of mass. The larger trading simulation, user interface, game integration and assets are outside this extract.
