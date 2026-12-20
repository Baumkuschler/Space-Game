# Space Game – Handel & Herstellung

A trade and crafting calculator for the browser game [space-game.gg](https://space-game.gg) (Open Alpha).
It tells you which trade routes, recipes and production chains pay best with the prices you enter.
The interface is in German.

Recipes come from the unofficial fan wiki (a selection, not complete). Volumes, station systems and
prices are placeholders that you can edit in the app.

## How to run

No build step and no install.

1. Download or clone this repository (the whole folder, not just `index.html`).
2. Open `index.html` in a browser, for example by double-clicking it.

That's it. Everything you enter is saved in your browser's `localStorage`, so it stays on that
device and that browser. To move your data, use **Daten → Export** and **Import** (JSON).

The only external file is [tesseract.js](https://github.com/naptha/tesseract.js) 5.1.1, loaded
from the jsDelivr CDN the first time you read a screenshot. Everything else works offline.

## What the tabs do

| Tab | What it shows |
| --- | --- |
| **Schiffe & Fitting** | All six ships and 64 modules from the fan wiki. Fit a ship slot by slot with a live check of CPU, Netz, Kabelbaum and the power balance (under thrust and standing still, with battery runtime), or let the optimizer find the best fit for a role (hauler, miner, combat, allrounder) with preference toggles. Shows module costs (buy vs. build) and a shopping/build list that decides per ingredient whether to buy it finished (e.g. Steuereinheit, Energieblock, with the cheapest station) or to make it from raw materials. |
| **Mein Inventar** | One inventory (paste a screenshot with Strg+V or type it in) with two views. **Verkaufen**: total sell value per system, how much to sell at once (loss limit), selling in portions with waiting, and the current market stock. **Verarbeiten**: the most valuable production plan for your stock, solved as a linear program, from "sell now" to "up to the final product", with parallel slots and the fees you need up front. |
| **Herstellen** | Every recipe with the measured market formula: profit of the first piece, the best quantity per market visit (selling lowers the price, buying ingredients raises it, the market stops when it is full), profit for that quantity, time with all slots of the facility, and profit per hour. Three ways to count: buy the ingredients, ingredients from your own stock, or the whole chain. Click a recipe for its production tree and a per-piece strategy comparison. Multi-output smelting recipes below. |
| **Markt & Preise** | The market model (sell 85 %, buy 115 % of the base price at normal stock, quantity discount, normal stock per good) and buy/sell prices per good and station. Prices older than 24 hours are highlighted. Can read prices from a market screenshot (OCR). |
| **Handel** | Trade routes between stations: buy here, sell there, best quantity per trip, profit per trip (and per minute if you enter travel times). |
| **Daten** | Backup as a file, JSON export/import, price import, reset. |

When you have not entered a price, the app falls back to the wiki's base price (`REF` in the code).

## Tests

The calculation logic (number parsing, chain expansion, cost optimisation, the simplex solver and
the inventory planner) has tests that run in Node.js 18 or newer, with no dependencies:

```sh
npm test
```

The tests run the files from `js/` in the order `index.html` lists them, in a sandbox with a stubbed
DOM, so they test the same code the browser runs. See [`test/load.mjs`](test/load.mjs).

## Fitting model

Ship and module values are in `HULLS` and `MODS_TXT` in `js/fitting.js` (source: fan wiki ship pages,
module comparison and "Energie an Bord", game version 0.6.1-alpha). The rules:

- Kabelbaum: `(Grundlast + running consumers) × (1 + loss)` must fit the throughput (loss 8 % tier I, 5 % tier II).
- Power under thrust = dynamo (+ solar); standing still = solar only. Battery runtime = capacity ÷ missing power.
- Identical bonuses add up in full (as in the Bordbuch); in the game they stack weaker, so values are upper bounds.
- Assumptions marked in the UI: dynamo factor 1 for all ships except the Weasel (1.4), solar falls with 1/AU², resistances capped at 75 %.

The optimizer checks every combination when the search space is small (≤ 60,000 fits) and otherwise
uses a local search (single and pair swaps, soft penalties, restarts). The tests compare it with a full search.

## Updating game data

Recipes live in two text blocks in `js/data.js`:

- `DATA`: single-output recipes, one per line:
  `Ergebnis[#Variante]|Ort|Sekunden|Ausbeute|Gebühr|Zutat:Menge,…`
- `DATA2`: smelting recipes with several outputs:
  `Name|Sekunden|Gebühr|Zutat:Menge|Ergebnis:Menge,…`

Base prices are in `REF` (`js/core.js`). After changing the built-in data, raise `DATA_VER` so saved browsers
pick up the new recipes (custom recipes are kept).

`loadMarketData()` (`js/state.js`) is a placeholder for a live price feed. It currently returns the saved prices.

## Code layout

`index.html` holds only the page skeleton. Styles are in `style.css`, the code in `js/`, loaded as
plain `<script>` tags in this order (they share one global scope, so later files use what earlier
ones define):

| File | Contents |
| --- | --- |
| `js/data.js` | Stations, recipes (`DATA`, `DATA2`), volumes, default state |
| `js/catalog.js` | Generated game data (base prices, volumes, normal/max stocks, markups, jumps, repair costs, ore belts, market model) for all 9 systems. Regenerate after a game update with `python3 tools/spieldaten.py <path>/SpaceGameClient.dll <version>` (the client embeds the game's content YAML since 0.7). Until 0.6.1 this came from the spacegame-credit-companion catalog (see docs/THIRD-PARTY-NOTICES.md). |
| `js/state.js` | State, saving in the browser, price import |
| `js/core.js` | Helpers, reference prices, sell-price model, checks, keyboard |
| `js/trade.js` | Handel tab |
| `js/make.js` | Herstellen tab: chain analysis, yield, recipe costs, smelting |
| `js/ocr.js` | Reading prices from a screenshot |
| `js/inventory.js` | Inventar-Planer: simplex, production plan, inventory OCR |
| `js/value.js` | Verkaufswert: inventory screenshot → total sell value per station |
| `js/crs.js` | Cr/s tab and production chain detail |
| `js/prices.js` | Preise and Empfehlung tabs |
| `js/fitting.js` | Ship and module data, fitting balance, optimizer |
| `js/ship-ui.js` | Schiffe & Fitting tab |
| `js/app.js` | Quick search, Daten tab, rendering, event handlers |
| `js/main.js` | Start-up |

They are classic scripts rather than ES modules on purpose: browsers refuse to load ES modules
from a file opened by double-click, and this way the app keeps working without a web server.
A new file goes into `index.html` at the right place in that order.
Every `<script>` and the stylesheet carry `?v=N`: raise N on each release so browsers load the new files instead of a cached copy.
