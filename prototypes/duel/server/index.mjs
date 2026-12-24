// PROTOTYPE - NOT FOR PRODUCTION
// A Colyseus server for the duel: a room for two that passes their messages on, in order. The fight itself runs on the players' devices (net.js).
// Start: npm install && npm start  (PORT, 2567 by default). Then open the game with ?net=ws://address:2567
import { Server, Room } from 'colyseus';

const MAX_BYTES = 16 * 1024, PER_SECOND = Number(process.env.DUEL_RATE) || 30; // one message; messages from one player (a fight sends ten a second)

class Duel extends Room {
  onCreate() {
    this.maxClients = 2; this.setPrivate(true); // found by its code only
    this.onMessage('m', (client, message) => {
      const now = Date.now(), u = client.userData ||= { from: now, n: 0 };
      if (now - u.from > 1000) { u.from = now; u.n = 0; }
      if (++u.n > PER_SECOND || JSON.stringify(message ?? null).length > MAX_BYTES) return client.leave(4000);
      this.broadcast('m', message, { except: client });
    });
  }
  onJoin(client) { if (this.clients.length === 2) { this.lock(); this.broadcast('peer', null, { except: client }); } }
  onLeave() { this.broadcast('gone'); }
}

const server = new Server();
server.define('duel', Duel);
await server.listen(Number(process.env.PORT) || 2567);
console.log('duel server is up');
