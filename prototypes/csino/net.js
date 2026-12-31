// PROTOTYPE - NOT FOR PRODUCTION
// The duel over the network. Both devices play the same round from the same seed, so only the plans and the orders travel, never the fighters.
// Time is cut into turns of TURN steps. An order goes out for a turn DELAY turns ahead, and a turn is played only when both sides' orders for it are here.
// Two carriers can take the messages: patch.gg's rooms (window.patch), or a Colyseus server (?net=ws://address, see server/).
'use strict';
(() => {
  const TURN = 6, DELAY = 3, LATE = 2; // steps in a turn, turns an order waits, spare turns before a device that fell behind hurries
  const asked = new URLSearchParams(location.search).get('net');

  /** Sines and the like differ in the last digit between browsers, and after a thousand steps that is another fight. Here they are made of + - * / and the square root alone, which are exact everywhere. */
  function evenMath() {
    const H = Math.PI / 2, H1 = 1.5707963267341256, H2 = 6.077100506506192e-11, { sqrt, abs, floor, round } = Math;
    const s0 = x => { const z = x * x; return x + x * z * (-1 / 6 + z * (1 / 120 + z * (-1 / 5040 + z * (1 / 362880 + z * (-1 / 39916800 + z / 6227020800))))); };
    const c0 = x => { const z = x * x; return 1 - z / 2 + z * z * (1 / 24 + z * (-1 / 720 + z * (1 / 40320 + z * (-1 / 3628800 + z * (1 / 479001600 - z / 87178291200))))); };
    const turn = (x, q) => { const n = round(x / H), r = x - n * H1 - n * H2; switch (((n + q) % 4 + 4) % 4) { case 0: return s0(r); case 1: return c0(r); case 2: return -s0(r); default: return -c0(r); } };
    const small = x => { const z = x * x; let s = 0; for (let k = 23; k > 0; k -= 2) s = 1 / k - z * s; return x * s; }; // |x| <= tan(pi/16)
    const half = x => x / (1 + sqrt(1 + x * x));
    const atan = x => { if (x !== x) return x; if (abs(x) === Infinity) return x > 0 ? H : -H; return abs(x) > 1 ? (x > 0 ? H : -H) - 4 * small(half(half(1 / x))) : 4 * small(half(half(x))); };
    const atan2 = (y, x) => x > 0 ? atan(y / x) : x < 0 ? atan(y / x) + (y >= 0 && !Object.is(y, -0) ? Math.PI : -Math.PI) : y > 0 ? H : y < 0 ? -H : Object.is(x, -0) ? (Object.is(y, -0) ? -Math.PI : Math.PI) : y;
    const hypot = (...a) => { let s = 0; for (const v of a) s += v * v; return sqrt(s); };
    Object.assign(Math, { sin: x => turn(x, 0), cos: x => turn(x, 1), tan: x => turn(x, 0) / turn(x, 1), atan, atan2, hypot,
      acos: x => x >= 1 ? 0 : x <= -1 ? Math.PI : 2 * atan2(sqrt(1 - x), sqrt(1 + x)), asin: x => atan2(x, sqrt(Math.max(0, 1 - x * x))) });
  }

  /** patch.gg's rooms: nothing to run, a guest needs no account. */
  const patchLink = {
    async open(code, on) {
      const room = code ? await patch.rooms.join(code) : await patch.rooms.create({ max: 2 });
      room.on('message', m => on.message(m)); room.on('join', () => on.peer()); room.on('leave', () => on.gone()); room.on('close', () => on.gone());
      return { code: room.code, link: async () => (await room.invite()).link, send: m => room.send(m), leave: () => room.leave() };
    },
    waiting: async () => (await patch.getLaunch() || {}).room || null,
  };
  /** A Colyseus server of our own: server/index.mjs. */
  const colyseusLink = {
    async open(code, on) {
      if (!window.Colyseus) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/colyseus.js'; s.onload = ok; s.onerror = () => no(new Error('no Colyseus client')); document.head.append(s); });
      const client = new Colyseus.Client(asked), room = code ? await client.joinById(code) : await client.create('duel'); let left = false;
      room.onMessage('m', m => on.message(m)); room.onMessage('peer', () => on.peer()); room.onMessage('gone', () => on.gone()); room.onLeave(() => left || on.gone());
      return { code: room.roomId, link: async () => { const u = new URL(location.href); u.searchParams.set('room', room.roomId); return u.href; }, send: m => room.send('m', m), leave: () => { left = true; room.leave(); } };
    },
    waiting: async () => new URLSearchParams(location.search).get('room'),
  };
  const carrier = asked ? colyseusLink : window.patch && patch.rooms ? patchLink : null;
  if (carrier) evenMath();

  let line = null, inbox = new Map(), plans = new Map(), sent = [], round = 0, n = 0, late = 0, marks = new Map();
  /** What the game gives: start(seed, mine), plan(round, data), obey(player, order), mark() a number that stands for the state of the fight, gone(), broken(). */
  let game = null;
  const key = (r, t) => r + ':' + t;
  function hear(m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'start') return Number.isInteger(m.seed) && game.start(m.seed, 1, m.ver);
    if (m.t === 'plan' && Number.isInteger(m.r)) { plans.set(m.r, m.d); game.plan(m.r); return; }
    if (m.t === 'broken') return game.broken(m.r, m.n);
    if (m.t === 'turn' && Number.isInteger(m.r) && Number.isInteger(m.n) && Array.isArray(m.c)) inbox.set(key(m.r, m.n), m);
  }
  window.NET = {
    can: !!carrier, TURN, DELAY,
    waiting: () => carrier ? carrier.waiting() : null,
    /** Make a room, or join one by its code. The one who made it chooses the seed and starts the match when the other comes in. */
    async open(code, g, ver, seed) {
      NET.leave(); game = g; let on = true; const mine = {}; NET.mine = mine;
      const l = await carrier.open(code, { message: m => NET.mine === mine && hear(m), peer: () => { if (NET.mine !== mine || code || !on) return; on = false; line.send({ t: 'start', seed, ver }); game.start(seed, 0, ver); }, gone: () => NET.mine === mine && game.gone() });
      if (NET.mine !== mine) { l.leave(); return null; } line = l; return l;
    },
    link: () => line ? line.link() : Promise.resolve(''),
    leave() { NET.mine = null; if (line) line.leave(); line = null; inbox = new Map(); plans = new Map(); sent = []; },
    sendPlan(r, d) { line.send({ t: 'plan', r, d }); },
    planOf: r => plans.get(r) || null,
    /** A round starts: the first turns have no orders in them. */
    begin(r) { round = r; n = 0; late = 0; sent = []; marks = new Map(); for (const k of inbox.keys()) if (+k.split(':')[0] < r) inbox.delete(k); },
    /** The player's order: it is carried out on both devices at the same step, a third of a second later. */
    order(c) { sent.push(JSON.parse(JSON.stringify(c))); },
    /** One step of the fight may be played? False while the other side's orders are not here yet. */
    step(mine) {
      if (n % TURN === 0) { const t = n / TURN, theirs = inbox.get(key(round, t));
        if (t >= DELAY && !theirs) { late++; return false; }
        const out = { t: 'turn', r: round, n: t + DELAY, c: sent, h: game.mark() }; sent = []; marks.set(out.n, out); line.send(out); late = 0;
        if (theirs) { const ours = marks.get(t); if (theirs.h !== ours.h) { line.send({ t: 'broken', r: round, n: t }); game.broken(round, t); return false; } for (const k of [0, 1]) for (const c of (k === mine ? ours : theirs).c.slice(0, 20)) game.obey(k, c); marks.delete(t); inbox.delete(key(round, t)); }
      }
      n++; return true;
    },
    /** Steps in a row without the other side, and whether this device has fallen behind it. */
    get late() { return late; }, get behind() { return inbox.has(key(round, Math.floor(n / TURN) + DELAY + LATE)); },
  };
})();
