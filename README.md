# Roadman Rumble

Six fighters, three crews and one South London high street. Claim the junction with your mates, put Nanna Doris on defence and keep an eye out for the N69. For adults, played on desktop with a keyboard and mouse.

![Dodgy Lane from Lil Meal Deal’s shoulder](docs/street.jpg)

## Pick a mode

**Junction Rush** lasts up to 90 seconds. Capture B to start your clock. Your crew wins as soon as it banks 30 seconds. Neutralising the block stops the other team's clock. If time runs out, the higher total wins. A tie goes to progress on B, then KOs and damage.

**Turf War** rewards holding more blocks than the other side. Push through A, B and C from your end of the street. Holding the block next to their shop lets you damage it directly. Defend your own shop and head home to heal. At five minutes, losing territory costs double. At six minutes, B resets and the next capture wins. At seven minutes the healthier shop wins, with control and combat stats as tiebreakers.

In both modes, knock out a rival on an objective to speed up capture. The N69 drops a takeaway at the junction. Grab it to restore health, charge your ultimate and earn £100 for your crew.

![Choose your fighter and switch modes](docs/select.jpg)

## Play

The hosted game has **Play solo** and **Play online**. Choose your solo mode above the fighter grid. For a private room, create a room and share the link or four-letter code. Up to eight people can join. The host picks the mode, crews and bot difficulty. Keep the host's tab in the foreground. A late arrival can join the next round.

| Input | Action |
| --- | --- |
| W A S D, Shift, Space | Move, sprint, jump |
| Mouse, left click, right click | Look, attack, focus |
| C, R | Swap shoulder, reload |
| Q, E, F | Two abilities and a charged ultimate |
| 1 to 4, then left click | Pick and place a defence |
| T, M | Taunt, toggle music |
| P or Escape | Pause or leave. Online matches keep running |

Click inside the game to capture the mouse. If the browser blocks capture, move the pointer towards the edges or use the arrow keys to turn. Settings include sensitivity, camera shake, master volume, optional speech, adaptive or fixed graphics quality, shadows and an FPS counter.

## Run locally

Use Node 18 or newer. The built client is checked in. From this directory run

```sh
npm ci
npm start
```

Open [localhost on port 3000](http://localhost:3000). Set `PORT` to change it. The Node process serves cached assets and relays WebSocket messages at `/ws`. It keeps rooms in memory. The host browser runs the simulation and guests predict their movement between snapshots. This design is for private matches with friends.

## Build and test

Edit `game/template.html`, the stylesheets in `game/` and the numbered scripts in `game/src/`. Rebuild with Python 3 and restart the server to refresh its asset cache.

```sh
python game/build.py
python game/build.py --portable Roadman-Rumble.html
```

The second command embeds all local assets and licences in one offline solo file. Double-click it to play either mode without a server. Hosted play requires the full `public/` directory alongside `server.js`. Render redeploys from `main`.

The smoke test starts a temporary Node server and two independent Chromium sessions. It checks solo controls, invitations, movement replication, overtime, rematch, Rush score replication and disconnection. It advances the match clock to exercise the tiebreak.

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/smoke.py
```

## Art and rendering

The title and six portraits use generated illustrations. The street, skinned fighters, vehicles, particles and lighting run in Three.js. Static geometry is batched, distant characters use simplified meshes, and a baked light field gives the wet road its reflections. Adaptive quality scales the 3D buffer separately from the HUD. Web Audio generates the soundtrack and effects.

The checked-in Three.js r160 distribution and the Anton, League Gothic, Barlow Condensed, Permanent Marker and Alfa Slab One fonts have their licence files in `public/assets/`.

![Offline title screen](docs/cover.jpg)
