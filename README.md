# Optimum Sim

A 3D city builder that runs in the browser, made for LIVE streams: gifts from viewers can pay for the city or knock it down.

It is based on [3d.city](https://github.com/lo-th/3d.city) by lo-th. The city simulation is kept; the 3D view is new and draws every building in code, so the whole game is one page and one script (about 250 KB to download when compressed, instead of 37 MB).

## Play

- Drag to move, right-drag to turn, wheel to zoom. W A S D or arrows, Q and E. R turns the building you are placing.
- Roads, railways and power lines: drag from where it starts to where it ends. The game finds the way round buildings, crosses roads and rails at right angles, bridges water, re-uses what is there, and shows the price first. Start or end on a building and it joins on at the edge.
- The bar along the bottom has seven tabs: Homes, Buildings, Services, Utilities, Transport, Workmen and Disasters. Homes, shops, factories, parks and the bulldozer can be dragged to fill an area.
- Power lines light every building within two squares, so they only need to pass near.
- Water: every building that needs power needs water too. Pumps go beside water, towers go anywhere, and pipes run underground and serve buildings within two squares. Buildings without water stop growing.
- Bridges: stone, steel or suspension, dragged from bank to bank. Ships sail under a suspension bridge if the water is wide enough. A road dragged over water still makes the plain kind.
- Undo (or Ctrl+Z) takes back the last things you built or knocked down.
- Buses: put stops on roads, then use Bus route and click the stops in order.
- Motorways: drag from one road to another. They climb over houses, roads and water, but not over tall buildings, and need three clear squares at each end to come down.
- Metro: drag with Metro tunnel. A station is added at each end. The city goes dark while you work underground.
- Roundabouts: mini ones go on a junction, full ones over a 3 by 3 crossroads.
- Workmen: hired teams drive out and mend roads, power lines, water pipes and buildings, clear rubble and put out fires.
- Disasters: choose one and how big, then click where it hits.
- Nine kinds of map. Buy land makes the map bigger, from 128 up to 256 squares across.
- City news (the bell) lists what is wrong now, every message, and achievements. Traffic, crime and the rest can be shown on the city itself.
- The city saves itself in the browser. On a website with the Optimum Games plugin (1.1.0 or newer), signed-in players' cities also save to their account, so they can carry on from another computer. Settings can save a city to a file and open it again.
- Settings has a Realistic buildings switch (bricks, roof tiles and window frames when you zoom in), and how many people, bikes and vehicles there are.

## Gifts

The **Gifts** button chooses which gift does what. They come from Optimum Creator Studio on the same computer, or from the page around the game:

```js
OptimumSim.gift({ name: 'Rose', coins: 1, count: 1, by: 'Sam' })   // follows the rules in the Gifts panel
OptimumSim.action('fire', { by: 'Sam' })                            // does one thing straight away
OptimumSim.action('moneyDown', { by: 'Sam', amount: 500 })
iframe.contentWindow.postMessage({ type: 'optimum-sim', action: 'tornado', by: 'Sam' }, '*')
```

Actions: `disaster` (random), `fire`, `tornado`, `monster`, `quake`, `flood`, `typhoon`, `lightning`, `crash`, `meteor`, `meltdown`, `moneyUp`, `moneyDown`, `demolish`, `breakRoad`, `breakWire`, `burstPipe`, `powerCut`, `rescue`, `cleanUp`, `repair`, `grow`, `freeBuilding`, `fireworks`.

To add a gift action, add an entry to `ACTIONS` in `src/gifts.js`. It appears in the panel by itself.

## Build

```
npm install
npm run dist            # makes dist/ and optimum-sim-<version>.zip
npm test                # the simulation, lines, disasters and saving
node tests/new.mjs [old-city.json ...]   # maps, land, motorways, metro, workmen, ports; and that older cities still open
node tests/screens.cjs city.json pictures/   # the finished game in Chrome; needs playwright and a saved city
```

| Folder | What |
| --- | --- |
| `src/micro` | the city simulation from 3d.city / micropolisJS; changes are marked "Optimum Sim" |
| `src/city.js` | building, disasters, saving |
| `src/extras.js` | the added buildings: names, prices and what they do |
| `src/maps.js` | the kinds of land |
| `src/layers.js` | motorways, the metro and roundabouts |
| `src/water.js` | pumps, pipes and who has water |
| `src/bridges.js`, `src/spans.js` | the bridges you place: the rules, and how they look |
| `src/crews.js` | workmen, and what needs repairing |
| `src/disasters.js` | the Disasters tab |
| `src/advice.js` | what City news says is wrong |
| `src/moving.js` | cars, deliveries, people, planes, ships and trains |
| `src/beasts.js` | the zoo's animals |
| `src/trees.js` | the kinds of tree, and drawing thousands of them |
| `src/path.js` | finding the way for roads, rails and power lines |
| `src/view.js`, `src/models.js`, `src/landmarks.js` | the 3D view and the buildings |
| `src/cloud.js` | saving to the player's account |
| `src/gifts.js` | gift actions |
| `src/main.js`, `src/index.html` | buttons and controls |

## Licence

GNU General Public License version 3 with the additional terms in [LICENSE](LICENSE) (full text in [COPYING](COPYING)). This is a modified version of 3d.city, first changed in December 2026. Simulation: micropolisJS by Graeme McCutcheon, from Micropolis by Electronic Arts Inc. and Don Hopkins. Not made, approved or supported by Electronic Arts. three.js: MIT. Barlow Semi Condensed: SIL Open Font License 1.1.
