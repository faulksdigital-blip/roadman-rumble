# Roadman Rumble · Recorded Delivery
This package contains the built game, its licensed assets, the shared game rules and the Node service.

## Hosting

Use one Node 22.13+ web service with WebSocket support. Install using `npm ci --omit=dev --ignore-scripts`. Run `npm start`. The service binds to the provider's PORT, defaulting to 3198. Route HTTPS and WebSocket upgrades on /delivery-ws to the same instance. Use /healthz as the health check. Leave RR_PATH unset. The included render.yaml defines a free Frankfurt web service with manual deploys.

## Play

Choose Recorded Delivery, then Create lobby. Copy invite to share a link or tell friends your eight-character code. Choose a slot in Rinse Out or Dead Air. Each player selects Ready up, then the host selects Start 4v4. A player can unready during the countdown. Empty slots go to bots. Use Back to lobby after the results to change characters and play again. Select Quick Play to find a public match with the same bot difficulty.

## Operation

Lobby state lives in memory. Empty rooms are removed. Restarts interrupt sessions. The service owns admission, slot reservations, readiness and host migration. The Node process runs each match at 60 Hz with 20 snapshots per second. Browsers predict local inputs and interpolate the other players. Press F3 in a match to view network statistics. An unexpected disconnect gives a bot control and reserves the slot for 15 seconds. Career stats cover completed online 4v4 matches. Only public matches count towards leaderboards. Accounts use a public name and password. There is no password recovery. On Render attach a persistent disk at /var/data before enabling accounts. Without the disk the game allows guests only. Use SQLite's online backup API and keep backups outside the service. For local development use localhost. RR_DATABASE overrides the local database path. Bare URLs for local play use http://localhost:3198/.
