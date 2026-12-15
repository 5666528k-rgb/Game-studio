// PROTOTYPE - NOT FOR PRODUCTION
// Balance run the person asked for: N rounds per tactic in headless Chrome. Usage: node tools/batch.js 100
// QA batch: many rounds per tactic, headless, no drawing. Not part of the game.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const N = +process.argv[2] || 25;
const T = { long: ['H3', 1], short: ['D3', 1], mid: ['G4', -1] };      // flash / HE targets: site entrance per route
const S = { long: ['G2', 1], short: ['E2', 1], mid: ['H4', 0] };       // smoke targets
const base = () => [0, 1, 2, 3, 4].map(i => ({ zone: ['long', 'long', 'short', 'short', 'mid'][i], move: 'run', check: false, task: i === 4 ? 'defuse' : 'kill', buy: 'kevlar' }));
const tactics = {
  'База: 2 лонг, 2 шорт, 1 мид, бег, без проверки, бронежилеты': f => f,
  'Все 5 на Лонг': f => f.map(x => ({ ...x, zone: 'long' })),
  'Все 5 на Шорт': f => f.map(x => ({ ...x, zone: 'short' })),
  'Все 5 через Мид': f => f.map(x => ({ ...x, zone: 'mid' })),
  'Все шагом': f => f.map(x => ({ ...x, move: 'walk' })),
  'Бег + проверка нычек': f => f.map(x => ({ ...x, check: true })),
  'Шаг + проверка нычек': f => f.map(x => ({ ...x, move: 'walk', check: true })),
  'Все на задании Дефьюз': f => f.map(x => ({ ...x, task: 'defuse' })),
  'Закуп: P250 + флешка': f => f.map(x => ({ ...x, buy: 'p250flash' })),
  'Закуп: 2 флешки + дым на вход': f => f.map(x => ({ ...x, buy: 'nades' })),
  'Закуп: ничего (эко, $800 копим)': f => f.map(x => ({ ...x, buy: 'none' })),
  'Сплит + бег + проверка + P250 и флешка': f => f.map(x => ({ ...x, check: true, buy: 'p250flash' })),
};
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 800, height: 500 } });
  p.on('pageerror', e => console.error('PAGEERROR: ' + e.message));
  await p.goto('file:///home/user/game-studio/prototypes/round-attack/index.html?manual=1&render=cheap&scene=plan');
  await p.waitForFunction(() => !document.getElementById('load'), null, { timeout: 120000 });
  const out = [];
  let round = 0;
  for (const [name, mk] of Object.entries(tactics)) {
    const plan = mk(base());
    const res = { name, win: 0, n: 0, defused: 0, exploded: 0, wiped: 0, ctAlive: 0, tKilled: 0, time: 0 };
    for (let k = 0; k < N; k++, round++) {
      const r = await p.evaluate(({ plan, round, T, S }) => {
        const st = game.state; st.round = round;
        st.fighters.forEach((f, i) => {
          const q = plan[i]; Object.assign(f, { zone: q.zone, move: q.move, check: q.check, task: q.task, pistol: 'usp', primary: null, armor: 0, helmet: false, kit: false, nades: [] });
          const tgt = (c) => game.at(c[0], c[1]);
          if (q.buy === 'kevlar') f.armor = 100;
          if (q.buy === 'p250flash') { f.pistol = 'p250'; f.nades.push({ type: 'flash', target: tgt(T[q.zone]) }); }
          if (q.buy === 'nades') { f.nades.push({ type: 'flash', target: tgt(T[q.zone]) }, { type: 'flash', target: tgt(T[q.zone]) }); if (i < 3) f.nades.push({ type: 'smoke', target: tgt(S[q.zone]) }); }
        });
        game.playPlan();
        let guard = 0; while (game.scene === 'play' && guard++ < 200) game.step(60, false);
        const u = game.units;
        return { res: game.state.result, t: game.state.t, ct: u.filter(x => x.side === 'ct' && x.alive).length, tk: u.filter(x => x.side === 't' && !x.alive).length };
      }, { plan, round: k, T, S });
      res.n++; res.time += r.t; res.ctAlive += r.ct; res.tKilled += r.tk;
      if (r.res.winner === 'ct') res.win++;
      if (/обезвр/.test(r.res.title)) res.defused++; else if (/взорв/.test(r.res.title)) res.exploded++; else if (/Защита/.test(r.res.title)) res.killall = (res.killall || 0) + 1; else res.wiped++;
    }
    out.push(res); console.log(JSON.stringify(res));
  }
  await b.close();
})();
