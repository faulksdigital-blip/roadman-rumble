# Roadman Rumble · Recorded Delivery
This package contains the built game, its licensed assets and the Node service.

## Hosting

Use one Node web service with WebSocket support. Install using `npm ci --omit=dev --ignore-scripts`. Run `npm start`. The service binds to the provider's PORT, defaulting to 3198. Route HTTPS and WebSocket upgrades on /delivery-ws to the same instance. Use /healthz as the health check. Leave RR_PATH unset. The included render.yaml defines a free Frankfurt web service with manual deploys.

## Play

Select Create lobby. Copy invite to share a link or tell friends your eight-character code. Choose a slot in Rinse Out or Dead Air. Each player selects Ready up, then the host selects Start 4v4. A player can unready during the countdown. Empty slots go to bots. Use Back to lobby after the results to change characters and play again. Play 4v4 on the home screen enters quick play.

## Operation

Lobby state lives in memory. Empty rooms are removed. Restarts interrupt sessions. The service owns admission, slot reservations, readiness and host migration. An elected browser runs the match simulation for casual games among friends. There is no ranked anti-cheat or player account system. Bare URLs for local play use http://localhost:3198/.
