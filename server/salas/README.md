# Salas

The optional relay shares display names, appearance, player positions, vehicles, quick messages, pins and three checkpoint races. Each room holds up to eight players. Campaign progress, combat, ambient traffic and pedestrians stay on each device. You can play alone with the relay turned off.

## Test two players on your computer

Start [the game](../../README.md#run-it) at `http://127.0.0.1:5199`. In a second terminal at the **project root**, run a local Worker with the SQLite Durable Object binding in [wrangler.jsonc](wrangler.jsonc).

```sh
npm run rooms
```

This downloads Cloudflare's `wrangler` tool from npm the first time. It runs only on your computer and needs no account.

Open the game in two browser profiles. In the first, choose multiplayer and create a room. In the second, join using the code or the invite link. Set a meeting point and check both maps. Join a race, drive to the start together and cross the gates in order. Closing a tab removes that participant.

To run the WebSocket test use Node 24 or later in another terminal.

```sh
node server/salas/test.mjs
```

The test defaults to the local relay. Full circuits run by default. Set `SMOKE=1` for a short run. Use `npm run test:relay` to run this test followed by the character sharing tests. Both targets are fixed to loopback.

## Connect an independent host

1. Use your own Worker and domain. Give it a unique name in `wrangler.jsonc`, keep the `LOBBY` binding and migration, and set the Worker's `GAME_ORIGIN` variable to your game's complete origin, such as `https://play.example.org`, without a trailing slash. Leave `LOCAL` unset for deployment.
2. Deploy with your own account after reviewing the provider's [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) and [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/). Deploying the static game alone leaves online play unavailable on independent hosts.
3. Set `roomServer` in [game.config.json](../../game.config.json) to the WebSocket address, for example `wss://rooms.example.org`, without a path or password. The environment variable `VITE_GARUA_RELAY` does the same for a single build. Check the host's `connect-src` policy. Rebuild and serve over HTTPS.

[network.ts](../../src/online/network.ts) picks the endpoint. [protocol.ts](../../src/online/protocol.ts) contains shared schemas and race checkpoints. [worker.ts](worker.ts) validates inputs and limits traffic. A shared lobby object keeps an aggregate daily budget and active room state. There are no game accounts. Room links grant entry by possession. The Worker refuses non-local origins unless GAME_ORIGIN is configured. Browser origin checks are not authentication. The chosen name travels in the WebSocket URL, so use a nickname and review your host’s logging settings.

The built-in connection and message limits aim to keep a small public game available. They are independent of provider quotas. If online play is full or unavailable, players can continue solo.

