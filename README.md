# Roadman Rumble · Recorded Delivery
This package contains the built game, its licensed assets, the shared game rules and the Node service.

## Hosting

Use one Node 22.13+ web service with WebSocket support. Install using `npm ci --omit=dev --ignore-scripts`. Run `npm start`. The service binds to the provider's PORT, defaulting to 3198. Route HTTPS and WebSocket upgrades on /delivery-ws to the same instance. Use /healthz as the health check. Leave RR_PATH unset. The included render.yaml is an example for a new guest-only service on Render’s free tier. The existing Frankfurt site runs on Starter with a persistent disk. Update the existing service in place. Recreating it from this example would leave careers behind.

## Play

Start with the Recorded Delivery tutorial to practise the controls. Select Online for live play, or Vs Bots for seven computer opponents and adjustable difficulty without joining a room. Choose Random for any compatible map. For a private online match, select Create lobby. Copy invite to share a link or tell friends your eight-character code. Choose a slot in Rinse Out or Dead Air. Each player selects Ready up, then the host selects Start 4v4 or Start match. A player can unready during the countdown. Hard bots hold empty slots until players join. Use Back to lobby after the results to change characters and play again. Quick Play prioritises the fullest public match for your mode and map. Pick from the four characters on your assigned crew or all eight in Knockout, then lock in. Team matches allow one player per role per crew. The results show all eight players ranked by points. Recorded Delivery and Knockout rotate through Palmer Street, Lockside and Crown Yard. Knockout is an eight-player free-for-all with streak bounties. Crossfade alternates between Lockside and Crown Yard.

## Operation

Lobby state lives in memory. Empty rooms are removed. Restarts interrupt sessions. The service owns admission, slot reservations, readiness and host migration. The Node process runs each match at 60 Hz with 20 snapshots per second. Browsers predict local inputs and interpolate the other players. Press F3 in a match to view network statistics. An unexpected disconnect gives a bot control and reserves the slot for 15 seconds. Career stats cover completed online 4v4 matches. Knockout and Time Trial personal bests stay on the device. Only public matches count towards leaderboards. Accounts use a public name and password. There is no password recovery. On Render attach a persistent disk at /var/data before enabling accounts. Without the disk the game allows guests only. Use SQLite's online backup API and keep backups outside the service. For local development use localhost. RR_DATABASE overrides the local database path. For local play open http://localhost:3198/.

## OpenGame

The static jam game runs without this server. The optional online preview needs exactly the matching site build and an explicit RR_OPENGAME_ORIGINS value. Only add the verified HTTPS game-frame origins, separated by commas. Keep the variable unset for ordinary hosting. Portal connections use anonymous Quick Play and fall back to bots if the server is unavailable. Portal players use the platform scoreboards. They cannot open private lobbies or use site profiles.
