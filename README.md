# Roadman Rumble

Postcode wars on Dodgy Lane: a third-person hero shooter crossed with tower defence, set on one London street. Three gangs, six fighters, three estate blocks and one night bus. 18+, tongue in cheek.

## Play online with mates

1. Open the game, put your name in, press **Start a room**.
2. Send your mates the link it gives you (or the four-letter code).
3. Everyone picks a side and a fighter. Empty slots get bots. The host presses **Start the rumble**.

The host's browser runs the match, so the host should keep the game tab open and in front. Up to 8 players per room.

## How it works

- `server.js` serves the game page and relays messages between players in a room (Node + `ws`). It does not simulate anything.
- `public/index.html` is the whole game: three.js from a CDN, everything else procedural (models, textures, synthesised sound).
- `game/src/*.js` is the source, split by system. `10_net.js` is the online play: the host simulates, guests move their own fighter locally, send inputs and draw the host's snapshots (15 per second).

## Running and editing

```
npm install
npm start            # http://localhost:3000
python3 game/build.py  # rebuilds public/index.html from game/src and game/template.html
```

Deployed on Render as a Node web service (build `npm install`, start `npm start`). Pushing to `main` redeploys.
