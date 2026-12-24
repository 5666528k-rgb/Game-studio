# The duel over the network (trial)

PROTOTYPE - NOT FOR PRODUCTION.

The fight runs on both devices from one seed; only plans and orders travel (`../net.js`). Something has to carry the messages. Two carriers work with the same game code:

- **patch.gg rooms**: nothing to run. Used by itself when the game is played on patch.gg (`window.patch`).
- **Colyseus** (this folder, MIT): `npm install && npm start`, then open `index.html?net=ws://127.0.0.1:2567`. On the internet it needs a host of its own with a `wss://` address. An artifact page cannot reach either one.

Check: `DUEL_RATE=5000 npm start`, then `node ../tools/net.js`; without a server, `node ../tools/net.js patch`.

Known limits: both devices hold the whole round, so a changed page could show the enemy; a player who closes the page cannot come back into the match; a sleeping phone holds the other one up. Before a ranked mode the round must run in the room (patch.gg `server/room.js`, or this server).
