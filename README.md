# Roadman Rumble

Six fighters, three crews and one South London high street. A desktop browser game for adults, played with a keyboard and mouse.

## King of the Ends

Choose **Play Now** and **Let's Go**. Follow the gold crown into the circle. Outnumber the other crew inside it to earn a point a second. If the numbers are level, nobody scores. The first crew to 30 wins. If the clock runs out after 90 seconds, the higher score wins. A tie goes to the next crew to hold a majority.

![MC Pull-Up following the crown down Dodgy Lane](docs/street.jpg)

New players start as MC Pull-Up. Hold left click to attack and press Q for Bass Drop when rivals crowd the circle. A knockout puts you back on the street in three seconds. You can swap fighters before a rematch.

| Input | Action |
| --- | --- |
| W A S D | Move |
| Mouse | Look and aim |
| Hold left click | Attack with automatic reload |
| Q | Use your fighter's special |
| Shift, Space | Sprint, jump |
| T, M | Taunt, toggle music |
| P or Escape | Pause or leave. Online matches keep running |

The first solo round eases you in. Adjust the opposition in Settings. Watch for street events at 20, 40 and 60 seconds. The N69 takes the amber lane, chicken bags restore health, ice changes how you stop, a blackout cuts the lights and a special reset gives everyone their move back. Points count double for the final 15 seconds.

![Choose a fighter and preview their special](docs/select.jpg)

## Play with Mates

In the hosted game, create a private room and share the link or four-letter code. The host picks the mode and starts the match. King of the Ends starts at 3v3 and can accommodate up to eight people. Bots fill empty places. Keep the host's tab in the foreground. A late arrival can join the next round.

## Locker

Finish matches to earn XP for your fighter. Check your results, unlock cosmetics, titles and emotes, and preview them in the Locker. Progress is stored in the current browser. Keep the offline file in the same place if you play from a download.

![Fighter customisation and career stats](docs/locker.jpg)

## Other modes

**Junction Rush** lasts up to 90 seconds. Capture B to start your clock. Your crew wins as soon as it banks 30 seconds. Neutralising the block stops the other team's clock. If time runs out, the higher total wins. A tie goes to progress on B, then KOs and damage.

**Turf War** rewards holding more blocks than the other side. Push through A, B and C from your end of the street. Holding the block next to their shop lets you damage it directly. Defend your own shop and head home to heal. At five minutes, losing territory costs double. At six minutes, B resets and the next capture wins. At seven minutes the healthier shop wins, with control and combat stats as tiebreakers.

These two modes include the larger move sets and defences. Use Q and E for abilities, F for a charged ultimate, and 1 to 4 then left click to place defences. The N69 drops a takeaway at the junction.

## Settings

Click inside the game to capture the mouse. If the browser blocks capture, move the pointer towards the edges or use the arrow keys to turn. Settings include sensitivity, camera shake, master volume, adaptive or fixed graphics quality, shadows and an FPS counter. Optional commentary uses the browser's speech synthesis when a British English voice is available.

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
python game/build.py --portable Roadman-Rumble-King.html
```

The second command embeds all local assets and licences in one offline solo file. Double-click it to play all three modes without a server. Hosted play requires the full `public/` directory alongside `server.js`. Render redeploys from `main`.

The smoke test starts a temporary Node server and two independent Chromium sessions. It checks solo controls, invitations, movement, circle scoring, results, a Turf War rematch, overtime and host disconnection. It advances the match clock to exercise the time limits.

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/smoke.py
```

## Art and rendering

The title and six portraits use generated illustrations. The street, skinned fighters, vehicles, particles and lighting run in Three.js. Static geometry is batched, distant characters use simplified meshes, and a baked light field gives the wet road its reflections. Adaptive quality scales the 3D buffer separately from the HUD. Web Audio generates the soundtrack and effects.

The checked-in Three.js r160 distribution and the Anton, League Gothic, Barlow Condensed, Permanent Marker and Alfa Slab One fonts have their licence files in `public/assets/`.

![Offline title screen](docs/cover.jpg)
