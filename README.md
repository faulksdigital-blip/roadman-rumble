# Roadman Rumble

Six fighters, three crews and one South London high street. A desktop browser game for adults, played with a keyboard and mouse.

## Take the Ends

Choose **Play Now** and **Let's Go** to start a 3v3 match. New players start as MC Pull-Up. Follow the gold crown into the junction, hold left click to attack and press Q for Bass Drop when rivals crowd the ring.

1. **Take the junction.** The crew with more people in the ring earns time. If numbers stay level for three seconds, the fighter closest to the centre breaks the tie. Bank eight seconds to launch a push.
2. **Take their shop.** Follow the arrows. Bank ten seconds at the rival shop within a 28-second push to win. Defenders respawn behind their shop. Attackers get reinforcements from the junction.
3. **Regroup.** If the defenders hold out, play returns to the junction. Reach halfway during an attack and that crew starts its next push at 50%.
4. **Sudden death.** If nobody wins in three minutes, the first crew to bank three seconds at the junction wins.

![Turn left at Spin City to reach the junction](docs/street.jpg)

### Routes in Take the Ends and Push the Trolley

Hold **Tab** to see your crew, cover and the live objective. The other team stays hidden. The match keeps running while you look.

- **High Street** bends past two corner shops on the way into the junction. Follow the gold road arrows or cut across the pavement to intercept the other crew. Watch for the N69 when you cross the yellow box.
- **Market** has amber arches. Cut back out halfway to surprise a rival on the road, or follow the stalls through to the far exit beside their shop.
- **High Walk** has blue chevrons. Jump onto the first crate, land, then jump again. Look over the street and pick your moment to drop into the ring. Your crew needs bodies inside to score.

![Hold Tab to see the trolley route and the active radio pad](docs/routes.jpg)

### Breaking a tie

Both street modes favour the crew with more people in the ring. If numbers stay level for three seconds, get closer to the centre than your opponent. The shrinking gold ring shows where to stand.

- **Pirate Radio** opens seven seconds in. Stand on the gold pad for one second to put your crew on air. It wins tied headcounts and speeds up captures and pushes for eight seconds. You need a teammate in the ring to benefit. Opponents can contest the pad or outnumber you at the objective. The next broadcast is across the junction.
- **Fizz** is on High Walk and in the market. A blue can restores up to 35% of your health and immediately recharges Q. Pick one up by running through it. A can stays put if you already have full health and your special is ready.

![The gold radio pad on the side street](docs/radio.jpg)

An amber cross means the throw would catch on cover. Press **C** to swap shoulders and edge out until it clears. Hold **right click** to halve the spread and aim without assistance.

| Input | Arcade controls |
| --- | --- |
| W A S D | Move |
| Double tap a direction | Dodge. A well-timed dodge takes one second off your special cooldown |
| Mouse | Look and aim |
| Hold left click | Attack with automatic reload |
| Hold right click | Focus in Take the Ends and Push the Trolley |
| C | Swap shoulder |
| Hold Tab | Street map in Take the Ends and Push the Trolley |
| Q | Use your fighter's special |
| Shift, Space | Sprint, jump |
| T, M | Taunt, toggle music |
| P or Escape | Pause or leave. Online matches keep running |

## Choose a mode

![Five modes on the game selection screen](docs/modes.jpg)

**Push the Trolley** puts a sound system on wheels. Outnumber them inside the moving ring, win the tiebreak or clear everyone out for a burst of speed. If neither team claims a fresh stretch of road for eight seconds, **Breakaway** speeds up pushes in either direction until a crew takes new ground. Ram the rival shutters to win. After three minutes, the crew that pushed the trolley into the other half wins. If it sits on the halfway line, the first push four metres past the middle wins.

![The speaker trolley rounding a bend on Dodgy Lane](docs/trolley.jpg)

**Snatch the Crown** is a race to make three deliveries. Run over the crown and bring it within five metres of the other shop. Escort the runner or knock them out to steal it. A dropped crown returns to the junction after ten seconds if nobody grabs it. The leader at three minutes wins, with a next-delivery tiebreak.

**King of the Ends** stays at one junction. First to 30 points wins. The larger crew inside the ring scores once a second, then twice a second in the last 15 seconds. The higher score wins after 90 seconds. If scores are level, the next point decides it.

**Turf War** is the longer strategy game. Claim blocks A, B and C, place defences and keep your shop open. Securing the block next to their shop lets you damage it directly. Holding more blocks drains the rival shop. At five minutes this costs double. At six minutes B resets and the next capture wins. At seven minutes the healthier shop wins, with control and combat stats as tiebreakers. Use Q and E for abilities, F for a charged ultimate, R to reload, and 1 to 4 then left click to place defences.

## On the street

In the three new modes, events start at 30 seconds, specials recharge faster after a minute, and events come more frequently after 90 seconds. Final orders bring faster respawns and stronger knockback. Listen for the N69, collect chicken to heal and look for openings when the lights go out. The music follows the action. Adjust the difficulty under Settings.

![Choose a fighter and preview their special](docs/select.jpg)

## Play with Mates

In the hosted game, create a private room and share the link or four-letter code. The host picks the mode and starts the match. The four arcade modes start at 3v3 and can accommodate up to eight people. Bots fill empty places. Keep the host's tab in the foreground. A late arrival can join the next round.

## Locker

Finish matches to earn XP for your fighter. Check your results, unlock cosmetics, titles and emotes, and preview them in the Locker. Progress is stored in the current browser. Keep the offline file in the same place if you play from a download.

![Fighter customisation and career stats](docs/locker.jpg)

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
python game/build.py --portable Roadman-Rumble-Ends.html
```

The second command embeds all local assets and licences in one offline solo file. Double-click it to play all five modes without a server. Hosted play requires the full `public/` directory alongside `server.js`. Render redeploys from `main`.

The smoke test starts a temporary Node server and two independent Chromium sessions. It checks solo controls, invitations, movement, dodging, a saved shop checkpoint, a second push, trolley reversal, a stolen crown, King scoring, a Turf War rematch, overtime and host disconnection. The test stages some objective states and advances the clock so it can verify results on both clients.

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/smoke.py
```

## Art and rendering

The title and six portraits use generated illustrations. The street, skinned fighters, vehicles, particles and lighting run in Three.js. Static geometry is batched, distant characters use simplified meshes, and a baked light field gives the wet road its reflections. Adaptive quality scales the 3D buffer separately from the HUD. Web Audio generates the soundtrack and effects.

The checked-in Three.js r160 distribution and the Anton, League Gothic, Barlow Condensed, Permanent Marker and Alfa Slab One fonts have their licence files in `public/assets/`.

![Offline title screen](docs/cover.jpg)
