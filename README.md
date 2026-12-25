# Optimum Sim

A 3D city builder that runs in the browser, made for LIVE streams: gifts from viewers can pay for the city or knock it down.

It is based on [3d.city](https://github.com/lo-th/3d.city) by lo-th. The city simulation is kept; the 3D view is new and draws every building in code, so the whole game is one page and one script (about 250 KB to download when compressed, instead of 37 MB).

## Play

- Drag to move, right-drag to turn, wheel to zoom. W A S D or arrows, Q and E.
- Roads, railways and power lines: drag from where it starts to where it ends. The game finds the way round buildings, crosses roads and rails at right angles, bridges water, re-uses what is there, and shows the price first. Start or end on a building and it joins on at the edge.
- The bar along the bottom has five tabs: Homes, Buildings, Services, Utilities and Transport. Homes, shops, factories, parks and the bulldozer can be dragged to fill an area.
- Power lines light every building within two squares, so they only need to pass near.
- Undo (or Ctrl+Z) takes back the last things you built or knocked down.
- Buses: put stops on roads, then use Bus route and click the stops in order.
- The city saves itself in the browser. On a website with the Optimum Games plugin (1.1.0 or newer), signed-in players' cities also save to their account, so they can carry on from another computer. Settings can save a city to a file and open it again.
- Settings has a Realistic buildings switch: bricks, roof tiles and window frames when you zoom in.

## Gifts

The **Gifts** button chooses which gift does what. They come from Optimum Creator Studio on the same computer, or from the page around the game:

```js
OptimumSim.gift({ name: 'Rose', coins: 1, count: 1, by: 'Sam' })   // follows the rules in the Gifts panel
OptimumSim.action('fire', { by: 'Sam' })                            // does one thing straight away
OptimumSim.action('moneyDown', { by: 'Sam', amount: 500 })
iframe.contentWindow.postMessage({ type: 'optimum-sim', action: 'tornado', by: 'Sam' }, '*')
```

Actions: `disaster` (random), `fire`, `tornado`, `monster`, `quake`, `flood`, `crash`, `meteor`, `meltdown`, `moneyUp`, `moneyDown`, `demolish`, `breakRoad`, `breakWire`, `powerCut`, `rescue`, `cleanUp`, `grow`, `freeBuilding`, `fireworks`.

To add a gift action, add an entry to `ACTIONS` in `src/gifts.js`. It appears in the panel by itself.

## Build

```
npm install
npm run dist            # makes dist/ and optimum-sim-<version>.zip
npm test                # the simulation, lines, disasters and saving
node tests/screens.cjs city.json pictures/   # the finished game in Chrome; needs playwright and a saved city
```

| Folder | What |
| --- | --- |
| `src/micro` | the city simulation from 3d.city / micropolisJS; changes are marked "Optimum Sim" |
| `src/city.js` | building, disasters, saving |
| `src/extras.js` | the added buildings: names, prices and what they do |
| `src/path.js` | finding the way for roads, rails and power lines |
| `src/view.js`, `src/models.js` | the 3D view and the buildings |
| `src/cloud.js` | saving to the player's account |
| `src/gifts.js` | gift actions |
| `src/main.js`, `src/index.html` | buttons and controls |

## Licence

GNU General Public License version 3 with the additional terms in [LICENSE](LICENSE) (full text in [COPYING](COPYING)). This is a modified version of 3d.city, first changed in December 2026. Simulation: micropolisJS by Graeme McCutcheon, from Micropolis by Electronic Arts Inc. and Don Hopkins. Not made, approved or supported by Electronic Arts. three.js: MIT. Barlow Semi Condensed: SIL Open Font License 1.1.
