# Space Game – Handel & Herstellung

A trade and crafting calculator for the browser game [space-game.gg](https://space-game.gg) (Open Alpha).
It tells you which trade routes, recipes and production chains pay best with the prices you enter.
The interface is in German.

Recipes come from the unofficial fan wiki (a selection, not complete). Volumes, station systems and
prices are placeholders that you can edit in the app.

## How to run

It is a single HTML file with no build step and no install.

1. Download or clone this repository.
2. Open `index.html` in a browser.

That's it. Everything you enter is saved in your browser's `localStorage`, so it stays on that
device and that browser. To move your data, use **Daten → Export** and **Import** (JSON).

The only external file is [tesseract.js](https://github.com/naptha/tesseract.js) 5.1.1, loaded
from the jsDelivr CDN the first time you read a screenshot. Everything else works offline.

## What the tabs do

| Tab | What it shows |
| --- | --- |
| **Handel** | Trade routes between stations: buy here, sell there, profit per cargo load (and per minute if you enter travel times). |
| **Herstellen** | Profit per recipe and per hour, multi-output smelting recipes, and a full chain analysis for one product: sell raw, make part of the chain, make it all, or buy inputs. |
| **Cr/s** | Credits per second for each recipe, with a breakdown of the whole production chain. |
| **Inventar-Planer** | Enter your inventory (or read it from a screenshot) and get the most valuable production plan, solved as a linear program. |
| **Preise** | Buy and sell prices per good and station. Prices older than 24 hours are highlighted. Can read prices from a market screenshot (OCR). |
| **Empfehlung** | Top 5 trade routes, crafting recipes and smelting recipes. |
| **Daten** | Goods, stations, recipes, settings, JSON export/import and reset. |

When you have not entered a price, the app falls back to the wiki's base price (`REF` in the code).

## Tests

The calculation logic (number parsing, chain expansion, cost optimisation, the simplex solver and
the inventory planner) has tests that run in Node.js 18 or newer, with no dependencies:

```sh
npm test
```

The tests load the `<script>` from `index.html` into a sandbox with a stubbed DOM, so they test the
same code the browser runs. See [`test/load.mjs`](test/load.mjs).

## Updating game data

Recipes live in two text blocks near the top of the script:

- `DATA`: single-output recipes, one per line:
  `Ergebnis[#Variante]|Ort|Sekunden|Ausbeute|Gebühr|Zutat:Menge,…`
- `DATA2`: smelting recipes with several outputs:
  `Name|Sekunden|Gebühr|Zutat:Menge|Ergebnis:Menge,…`

Base prices are in `REF`. After changing the built-in data, raise `DATA_VER` so saved browsers
pick up the new recipes (custom recipes are kept).

`loadMarketData()` is a placeholder for a live price feed. It currently returns the saved prices.
