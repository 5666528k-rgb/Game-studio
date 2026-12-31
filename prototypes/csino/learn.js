// PROTOTYPE - NOT FOR PRODUCTION
// The lesson the game opens with (the person's rule, 2026-12-27): two fighters against two, three rounds, "Пропустить"
// at the right, and a helper who explains the point of the game and the strategy and teaches to take the last round apart.
// Rounds 1 and 2 are the attack against the same hiding places, so what round 1 showed can be used in round 2; round 3 is
// the defence. Loads before the game; everything of the game's own (match, state, scene, tune, REPLAY ...) is read when a
// function runs. The rules of the fight are the game's: the lesson only sets the squads, the money, the cards and the bot's plan.
'use strict';
const LEARN = { on: false, at: {}, lines: {}, answer: {}, live: null, shown: new Set(), watched: false, fell: [], drawT: 0, scrolled: '' };
/** Fighters in a squad, rounds, and the round after which the sides change. */
const LEARN_SIZE = 2, LEARN_ROUNDS = 3, LEARN_HALF = 2;
/** The three cards opened in each round; the first round has none. */
const LEARN_HANDS = [[], ['m4', 'aim', 'kit'], ['ak', 'react', 'nades']];
/** Where the bot's two defenders sit in both rounds of the attack, their role and tactic: one looks at Short's end and the plant, the other at Long. */
const LEARN_DEF = [['N4', 'anchor', 'save'], ['N12', 'support', 'aggr']];
const learning = () => !!match && !!match.learn;

// ---- Starting, skipping, the match itself --------------------------------------------------------
/** Open the lesson from its first round. */
function learnStart() {
  $('#overlay').hidden = true; $('#overlay').className = '';
  newMatch('bot', 'atk', rollSeed(), LEARN_SIZE); match.learn = true;
  const [p1, p2] = match.players; p1.name = tr('Вы'); p2.name = tr('Соперник');
  Object.assign(LEARN, { at: {}, lines: {}, answer: {}, live: null, shown: new Set(), watched: false, fell: [] });
  goPlan();
}
/** The player has seen the lesson or passed it by: from now on the game opens with the menu. */
const learnDone = () => store.set('learned', '1');
/** Money for the round: at least what the lesson's purchase needs. Both sides get the same. */
function learnRound() {
  const need = match.round ? tune.learn_bank : tune.learn_bank_first;
  for (const p of match.players) p.bank = Math.max(p.bank, need);
  LEARN.live = null; LEARN.shown = new Set(); LEARN.watched = false;
}
/** The bot's plan in the lesson: always the same places and the same line, so the last round is worth reading. */
function learnBot(p) {
  if (!p.buff) autoBuff(p);
  applyPreset(p, 'force');
  p.squad.forEach((f, i) => {
    if (p.side === 'def') [f.slot, f.stance, f.fall] = LEARN_DEF[i];
    else Object.assign(f, { zone: 'short', stance: i ? 'support' : 'entry', fall: 'aggr' });
  });
  for (const f of p.squad) aimNades(f);
}

// ---- What the helper says --------------------------------------------------------------------------
const learnFighter = role => me().squad.find(f => roleOf(f) === role);
const bold = s => `<b>${esc(s)}</b>`;
/** Names of the hiding places the bot held in the last round. */
const learnHeld = () => [...(sideOwner('atk').past[0] || [])].map(n => slots.find(s => s.name === n)).filter(Boolean).map(s => `${quoted(s.label)}`);
/** The lines for a step: t: the words, hot: what to show with a ring, need: goes on by itself once this is true. */
function learnScript(round, step) {
  const p = me(), money = () => fmt$(bankLeft(p)), bought = () => spentOf(p) > 0, ready = { t: tr('Всё готово. Нажмите <b>ГОТОВ</b>, и раунд начнётся.'), hot: '[data-ready]' };
  const S = [{
    roles: () => [
      { t: tr('Привет, я ваш помощник. За три раунда 2 на 2 покажу, как здесь побеждают. Вы капитан: стреляют и бегают бойцы сами, а вы придумываете план.') },
      { t: tr`<b>Суть игры.</b> Вы атакуете. На ${tune.plant_at}-й секунде защита закладывает бомбу. Раунд ваш, если вы обезвредите её за ${tune.bomb_time} с или убьёте обоих врагов.` },
      { t: tr('<b>Роли.</b> Энтри бежит первым. Поддержка держится за ним и сразу стреляет в того, кто его убил. Это размен: потеряли одного, но и враг остался один.'), hot: '#buy .cols' },
      { t: tr('Роли уже стоят как надо. Нажмите <b>К закупке</b>.'), hot: '#buy [data-step=buy]' }],
    buy: () => [
      { t: tr`<b>Деньги общие</b> на весь отряд: ${money()}. Кто выживет, сохранит оружие на следующий раунд. Кто погибнет, потеряет.`, hot: '#topbar .bt' },
      { t: tr('На винтовки пока не хватает. <b>Форс</b> купит пистолеты-пулемёты, а на остаток броню и гранаты. Нажмите его.'), hot: '#buy [data-preset=force]', need: bought },
      { t: tr('Куплено. Теперь решим, куда идти. Нажмите <b>К плану</b>.'), hot: '#buy [data-step=plan]' }],
    plan: () => [
      { t: tr('К бомбе ведут три дороги: <b>Лонг, Шорт и Мид</b>. Под названием время, за которое боец добежит. Выберите любую.'), hot: '#dock .pos' },
      { t: tr('<b>Стратегия.</b> Ведите обоих одной дорогой. Поодиночке их и убьют по одному, а вдвоём Поддержка успеет разменять Энтри.'), hot: '#dock .cards' },
      { t: tr('Нажмите <b>Вся карта</b>. Маленькие серые фигуры: нычки, где может сидеть враг. В каких он сейчас, узнаете после раунда.'), hot: '[data-whole]' }, ready],
  }, {
    buff: () => [
      { t: tr('Перед раундом открываются <b>три карты</b>, себе оставляете одну. Соперник выбирает из этих же трёх.'), hot: '#draft .open' },
      { t: tr('M4A1 сразу даёт винтовку одному бойцу. «Тренер» слабее, зато действует до конца матча. С «Сапёрным набором» бомба обезвреживается вдвое быстрее. Возьмите одну.'), hot: '#draft .open' }],
    roles: () => { const e = learnFighter('entry'), held = learnHeld(), where = held.length ? tr`В прошлом раунде враги сидели тут: ${bold(held.join(', '))}.` : tr('Вспомните, где враги сидели в прошлом раунде.');
      return [{ t: tr`<b>Вот зачем был разбор.</b> ${where} В обучении они сядут туда же, а живой соперник часто повторяется.` },
        !e ? { t: tr('Сейчас никто не бежит первым. Поставьте одному бойцу роль <b>Энтри</b>.'), hot: '#buy [data-stance="0:entry"]', need: () => !!learnFighter('entry') }
          : e.fall === 'save' ? { t: tr`У бойца ${bold(e.name)} уже стоит <b>Сейв</b>. Так и оставьте: на бегу он заглянет в эти места.`, hot: `#buy [data-order="${e.i}:save"]` }
          : { t: tr`Поставьте бойцу ${bold(e.name)} тактику <b>Сейв</b>. Тогда он заглянет в эти места, а не пробежит мимо.`, hot: `#buy [data-order="${e.i}:save"]`, need: () => e.fall === 'save' },
        { t: tr('Одна поправка по делу лучше, чем новый план целиком. Дальше <b>К закупке</b>.'), hot: '#buy [data-step=buy]' }]; },
    buy: () => [
      { t: tr`Для обучения банк пополнен, сейчас в нём ${money()}. Нажмите <b>Фулл</b>: броня, винтовки и гранаты.`, hot: '#buy [data-preset=full]', need: bought },
      { t: tr('В настоящем матче на Фулл хватает не всегда. Тогда копят на <b>Эко</b>: раунд играют почти без покупок, чтобы в следующем взять винтовки.'), hot: '#buy [data-preset=eco]' },
      { t: tr('Дальше <b>К плану</b>.'), hot: '#buy [data-step=plan]' }],
    plan: () => [
      { t: tr('Нажмите <b>Вся карта</b>. Кружки на линиях: гранаты. Рядом секунда взрыва. Бойцы бросят их сами, а перетащить кружок в другое место можете вы.'), hot: '[data-whole]' },
      { t: tr('Дорогу можно оставить прежней: вы знаете, кто на ней ждёт. Или обойти врага по другой. Решайте вы.'), hot: '#dock .pos' }, ready],
  }, {
    buff: () => [{ t: tr('<b>Стороны поменялись:</b> теперь вы защита. Снова выберите карту. Когда заняты обе стороны, легче понять, о чём думает соперник.'), hot: '#draft .open' }],
    roles: () => [
      { t: tr`Бомбу закладывают ваши, сами, на ${tune.plant_at}-й секунде. Раунд ваш, если она взорвётся или если вы убьёте обоих. Время работает на вас, спешить должен враг.` },
      { t: tr('<b>Якорь</b> сидит в нычке и не даёт обезвредить бомбу. <b>Поддержка</b> мешает гранатами и приходит на помощь.'), hot: '#buy .cols' },
      { t: tr('Оставьте одного Якоря и одну Поддержку. Дальше <b>К закупке</b>.'), hot: '#buy [data-step=buy]' }],
    buy: () => [
      { t: tr`При смене сторон снаряжение обнуляется, но банк для обучения снова полный: ${money()}. Нажмите <b>Фулл</b>.`, hot: '#buy [data-preset=full]', need: bought },
      { t: tr('Дальше <b>К плану</b>.'), hot: '#buy [data-step=plan]' }],
    plan: () => { const from = [...new Set(LEARN.fell)], [a, b] = p.squad; return [
      { t: from.length ? tr`<b>Берите лучшее у соперника.</b> По вашим бойцам стреляли отсюда: ${bold(from.map(n => `${quoted(n)}`).join(', '))}. Теперь эти места могут поработать на вас.` : tr('Вы дважды атаковали и знаете дороги. Подумайте, где вам самим было бы труднее всего пройти.') },
      { t: tr`Нажмите серую фигуру: туда встанет ${bold(a.name)}. Подпись говорит, кому место подходит: <b>Якр</b> Якорю, <b>Пдржк</b> Поддержке. Якорю лучше видеть бомбу.`, hot: '#dock [data-spot="0"]', need: () => !!a.slot },
      { t: tr`Теперь место для второго, ${bold(b.name)}. Сначала нажмите его карточку, потом фигуру. Не ставьте обоих рядом: одна граната достанет двоих.`, hot: '#dock [data-spot="1"]', need: () => !!b.slot }, ready]; },
  }];
  if (step === 'results') return learnReview();
  if (step === 'replay') return [{ t: tr('Красный круг: кто погиб. Жёлтый: кто попал. Смотрите, кто двигался, а кто стоял и ждал. Потом вернитесь к итогам.'), hot: '#replay [data-rback]' }];
  return S[round] && S[round][step] ? S[round][step]() : [];
}
/** Short stops in the fight, each once a round: the fight stands still until the player has read them. */
const LEARN_LIVE = [
  { id: 'start', round: 0, when: () => state.t > 0.4, t: () => tr('Дальше бойцы действуют сами, по вашему плану. Наверху время до закладки бомбы. Врага на карте нет, пока его никто не увидел.'), hot: '#timer' },
  { id: 'start', round: 2, when: () => state.t > 0.4, t: () => tr('Теперь ждём. Когда таймер дойдёт до нуля, ближайший боец сам заложит бомбу. Атаке придётся прийти к вам.'), hot: '#timer' },
  { id: 'seen', round: 0, when: () => units.some(u => u.side !== state.side && u.alive && u.seen), t: () => tr('Враг замечен! Что увидел один, знает и второй. Кто стоит и ждёт, обычно стреляет раньше того, кто выбегает.') },
  { id: 'seen', round: 1, when: () => units.some(u => u.side !== state.side && u.alive && u.seen), t: () => tr`Есть контакт. Если план рушится, жмите <b>Пауза</b>: за раунд у вас ${tune.pause_time} с, чтобы сменить дорогу или бросить гранату.`, hot: '#foot [data-pause]' },
  { id: 'planted', round: 0, when: () => bomb.planted, t: () => tr`Бомба заложена, осталось ${tune.bomb_time} с. Если тянуть нельзя, один раз за раунд есть колл <b>Дожать</b>: все бегут обезвреживать.`, hot: '#foot [data-call="atk:push"]' },
  { id: 'planted', round: 2, when: () => bomb.planted, t: () => tr('Бомба стоит. Теперь не нужно искать врага, он сам придёт к ней. Колл <b>Ретейк</b> собирает всех у бомбы.'), hot: '#foot [data-call="def:retake"]' },
];

// ---- Taking the round apart: three questions ---------------------------------------------------------
/** What can be true of a death, the most telling first (the order of deathWhy in replay.js). q: an answer to choose; fix: what to change after a loss, by side; good: what to keep after a win. */
const LEARN_FACTS = [
  { id: 'defusing', is: d => d.defusing || d.planting, q: tr('Возился с бомбой, и его никто не прикрыл'), fix: { atk: tr('Пока один обезвреживает, второй должен прикрывать. Поможет и дым на бомбу.'), def: tr('Ставьте второго бойца так, чтобы он видел бомбу и прикрыл закладку.') }, good: tr('Боец у бомбы беззащитен. Ловите врага именно в этот момент.') },
  { id: 'blind', is: d => d.blind, q: tr('Его ослепила флешка'), fix: { atk: tr('Ослепить могут и вас. Ведите бойцов вдвоём: второй прикроет первого.'), def: tr('Ослеплённый в углу беззащитен. Второй боец должен видеть его место.') }, good: tr('Флешка перед выходом работает. Берите её каждый раунд.') },
  { id: 'nade', is: d => d.what === tr('Огонь') || d.what === 'HE', q: tr('Его достала граната'), fix: { atk: tr('Гранату кидают туда, где вас ждут. Смените дорогу.'), def: tr('Враг знал это место. Сядьте в другую нычку.') }, good: tr('Граната сработала. Кидайте её туда, где враг сидел раньше.') },
  { id: 'two', is: d => d.against > 1, q: tr('Он вышел один против двоих'), fix: { atk: tr('Ведите обоих одной дорогой: пусть двое выходят на одного, а не наоборот.'), def: tr('Встаньте ближе друг к другу, чтобы второй успел помочь.') }, good: tr('Двое на одного, это и есть преимущество. Держите бойцов вместе.') },
  { id: 'back', is: d => d.back, q: tr('В него стреляли сбоку или в спину'), fix: { atk: tr('Сбоку осталась непроверенная нычка. Поддержка на Сейве сначала смотрит по сторонам.'), def: tr('Выберите угол, к которому подходят только с одной стороны.') }, good: tr('Выход сбоку застаёт врасплох. Запомните это место.') },
  { id: 'hurt', is: d => d.busy || d.hp < 50, q: tr('Он принял бой раненым или с занятыми руками'), fix: { atk: tr('Раненому нельзя идти первым. Возьмите обоим броню.'), def: tr('Раненому лучше не высовываться. Поставьте Якорю Сейв.') }, good: tr('Враг уже был ранен. Первый урон тоже выигрывает раунды.') },
  { id: 'ran', is: d => d.ran && d.foeStood, q: tr('Он бежал, а враг стоял и ждал'), fix: { atk: tr('Поставьте Энтри на Сейв: он заглянет в известные нычки, а не выбежит вслепую.'), def: tr('Не бегайте навстречу. Поставьте Сейв, и пусть выбегает враг.') }, good: tr('Вы стояли, а враг бежал. Ждать выгоднее, чем выбегать.') },
  { id: 'smoke', is: d => d.smoke, q: tr('Он стоял в дыму и увидел врага позже'), fix: { atk: tr('Включите приказ «Ждать» перед дымом.'), def: tr('Не садитесь туда, куда ляжет дым.') }, good: tr('В дыму враг видит хуже. Стреляйте по выходам из дыма.') },
  { id: 'gun', is: d => !!d.gun && !!d.foeGun && W(d.foeGun).price - W(d.gun).price >= tune.replay_gun_gap, q: tr('Его оружие было слабее'), fix: { atk: tr('Купите винтовки. Если денег мало, пропустите покупку и накопите.'), def: tr('Купите винтовки. Если денег мало, пропустите покупку и накопите.') }, good: tr('Ваше оружие было сильнее. Берегите бойцов с винтовками.') },
  { id: 'first', is: d => !d.shotBack, q: tr('Враг просто выстрелил раньше'), fix: { atk: tr('Перед выходом бросьте флешку или огонь туда, где вас ждали.'), def: tr('Поставьте Якорю Агрессив: он выглядывает первым.') }, good: tr('Вы выстрелили раньше. Кто первым увидел, тот чаще и побеждает.') },
  { id: 'duel', is: () => true, q: tr('Перестрелка была равной'), fix: { atk: tr('План был нормальный, решила меткость. Из-за одной дуэли его не меняют.'), def: tr('Место было хорошее, решила меткость. Из-за одной дуэли его не меняют.') }, good: tr('Дуэль была равной, вам немного повезло. Не рассчитывайте на это каждый раз.') },
];
const learnFact = d => LEARN_FACTS.find(f => f.is(d));
/** Wrong answers: things that were surely not so in this death. */
const learnWrong = d => ['ran', 'gun', 'blind', 'back', 'two', 'defusing'].map(id => LEARN_FACTS.find(f => f.id === id)).filter(f => !f.is(d)).slice(0, 2);
/** The review after a round. The moments are those of the results screen, so the answer can be checked in the replay. */
function learnReview() {
  const won = sideOwner(state.result.winner) === my(), list = moments(), k = list.findIndex(m => m.who.length), last = match.over, side = my().side, out = [];
  out.push({ t: won ? tr('<b>Раунд ваш!</b> Победу тоже разбирают: надо понять, что сработало, и повторить. Капитан задаёт себе три вопроса.') : tr('<b>Раунд проигран, и это нормально.</b> Не спешите дальше. Капитан после раунда задаёт себе три вопроса.') });
  if (list.length) out.push({ t: tr('<b>Вопрос 1. Где решился раунд?</b> Нажмите этот момент, и камера покажет его ещё раз.'), hot: `#overlay [data-moment="${Math.max(0, k)}"]`, need: () => LEARN.watched });
  let advice = '';
  if (k >= 0) {
    const n = list[k].who[0], d = REPLAY.rec.deaths.find(q => q.who === n), f = learnFact(d), name = REPLAY.rec.units[n].name;
    const opts = [f, ...learnWrong(d)].map((o, i) => ({ t: o.q, ok: i === 0 })); for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(fxr() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
    out.push({ t: tr`<b>Вопрос 2. Почему погиб ${won ? tr('враг ') : ''}${esc(name)}?</b>`, opts, right: f.q });
    advice = won ? f.good : f.fix[side];
  }
  if (!won && side === 'atk' && state.result.how === 'obj') advice = tr('Не хватило времени. Выберите дорогу короче, поставьте Агрессив или раньше жмите «Дожать».') + (advice ? tr(' И ещё: ') + advice : '');
  if (!won && side === 'def' && state.result.how === 'obj' && bomb.planted) advice = tr('Бомбу обезвредили. Держите хотя бы одного бойца там, откуда её видно.') + (advice ? tr(' И ещё: ') + advice : '');
  if (advice) out.push({ t: tr`<b>Вопрос 3. Что ${won ? tr('повторить') : tr('поменять')}?</b> ${advice}` });
  if (last) out.push({ t: tr('<b>Обучение пройдено.</b> Запомните три вопроса: где решился раунд, почему, что поменять. И меняйте по одному. В большом матче у вас пять бойцов и 16 раундов.').replace('16', tune.half_rounds * 2), hot: '#overlay .row .go' });
  else out.push({ t: match.round ? tr('Следующий раунд последний, и вы сыграете за защиту.') : tr('Запомните, где сидели враги: в следующем раунде это пригодится.'), hot: '#overlay [data-next]' });
  return out;
}

// ---- The helper on the screen ---------------------------------------------------------------------------
/** Which lines belong on the screen now; '' for none. */
function learnKey() {
  if (!learning()) return '';
  if (scene === 'plan') return match.round + ':' + planStep;
  if (scene === 'results' && state.result) return match.round + (REPLAY.on ? ':replay' : ':results');
  return '';
}
/** The lines of the step on the screen and the place in them: {key, list, i, line}. A step keeps its place when the player comes back to it. */
function learnNow() {
  if (LEARN.live) return { key: 'live', list: [LEARN.live], i: 0, line: LEARN.live };
  const key = learnKey(); if (!key) return null;
  const [round, step] = key.split(':'), list = LEARN.lines[key] ||= learnScript(+round, step), i = Math.min(LEARN.at[key] ||= 0, list.length - 1);
  return list.length ? { key, list, i, line: list[i] } : null;
}
/** May he go on to the next line? A question wants its answer first. */
const learnMore = n => n.key === 'live' || n.i < n.list.length - 1 && !(n.line.opts && LEARN.answer[n.key] === undefined);
/** The next line, or in the fight on with it. True when there was something to go on to. */
function learnNext() {
  const n = learnNow(); if (!n || !learnMore(n)) return false;
  if (n.key === 'live') { LEARN.live = null; learnDraw(true); return true; }
  LEARN.at[n.key] = n.i + 1; tone(720, 0.05, 'triangle', 0.1); learnDraw(true); return true;
}
/** A press on one of the lesson's buttons. */
function learnClick(what) {
  if (what === 'start') return learnStart();
  if (what === 'skip') { learnDone(); return toTitle(); }
  if (!learning()) return;
  const n = learnNow(); if (!n) return;
  if (what === 'next') learnNext();
  else if (what === 'back') { LEARN.at[n.key] = Math.max(0, n.i - 1); if (n.list[LEARN.at[n.key]].need) n.list[LEARN.at[n.key]].need = null; learnDraw(true); }
  else if (n.line.opts && LEARN.answer[n.key] === undefined && n.line.opts[+what]) { LEARN.answer[n.key] = +what; tone(n.line.opts[+what].ok ? 880 : 240, 0.12, 'triangle', 0.15); learnDraw(true); }
}
/** Every step of the game: the class of the page, the lines that go on by themselves, the stops in the fight, Enter. True while the fight must stand still. */
function learnStep() {
  const on = learning(); if (LEARN.on !== on) { LEARN.on = on; document.body.classList.toggle('learn', on); document.body.classList.remove('lres'); $('#lbar').hidden = !on; if (!on) { LEARN.live = null; learnDraw(true); } topAt = -1; }
  if (!on) return false;
  document.body.classList.toggle('lres', scene === 'results');
  if (scene === 'results' && REPLAY.on) LEARN.watched = true;
  if (scene === 'play' && !LEARN.live && !stopped() && state.phase === 'live') {
    const q = LEARN_LIVE.find(q => q.round === match.round && !LEARN.shown.has(q.id) && q.when());
    if (q) { LEARN.shown.add(q.id); LEARN.live = { t: q.t(), hot: q.hot }; learnDraw(true); }
  }
  if (scene !== 'play') LEARN.live = null;
  const n = learnNow(); if (n && n.line.need && n.i < n.list.length - 1 && n.line.need()) { LEARN.at[n.key] = n.i + 1; learnDraw(true); }
  if (n && pressed('Enter') && scene !== 'plan' && !REPLAY.on || n && scene === 'plan' && pressed('Enter')) { if (learnNext()) hit.delete('Enter'); }
  return scene === 'play' && !!LEARN.live;
}
/** The round is over: remember where the shots that felled the player's men came from, for the defence's round. */
function learnRoundEnd() {
  if (my().side === 'atk') for (const d of REPLAY.rec.deaths) if (d.side === 'atk' && d.from) LEARN.fell.push(placeName(d.from));
  if (match.over) learnDone();
}
/** Upright phone: in the plan and the replay the helper stands across the whole screen, so the map is fitted in under him. 0 where he is not in the way. */
function learnTop() {
  const B = document.body.classList, map = B.contains('planning') && !B.contains('buying') || scene === 'results' && REPLAY.on;
  return learning() && map && B.contains('m') && innerHeight > innerWidth && !$('#coach').hidden ? $('#coach').getBoundingClientRect().bottom : 0;
}
/** The helper's panel and the ring round what he speaks of; ten times a second, or at once with now. */
function learnDraw(now = false) {
  const t = performance.now(); if (!now && t - LEARN.drawT < 100) return; LEARN.drawT = t;
  const el = $('#coach'), ring = $('#lring'), n = learning() ? learnNow() : null; el.hidden = !n; if (!n) { ring.hidden = true; document.documentElement.style.setProperty('--ch', '0px'); return; }
  setHTML($('#lwhat'), tr`<b>Обучение 2 на 2</b><span>раунд ${match.round + 1} из ${LEARN_ROUNDS}, ${my().side === 'atk' ? tr('атака') : tr('защита')}</span>`);
  const { line, i, list, key } = n, got = LEARN.answer[key], face = portraits.attack3 || portraits.attack || '';
  const quiz = line.opts ? `<div class="lopts">${line.opts.map((o, k) => `<button data-learn="${k}" class="${got === undefined ? '' : o.ok ? 'ok' : got === k ? 'no' : 'off'}" ${got === undefined ? '' : 'disabled'}>${esc(o.t)}</button>`).join('')}</div>${got === undefined ? '' : `<p>${line.opts[got].ok ? tr('Верно.') : tr('Не совсем. Верный ответ отмечен зелёным, его видно и в повторе.')}</p>`}` : '';
  setHTML(el, `<span class="lface" style="--img:${face ? `url(${face})` : 'none'}"></span><div class="lsay"><p>${line.t}</p>${quiz}
    <div class="lnav"><small>${key === 'live' ? tr('Помощник') : tr`${i + 1} из ${list.length}`}</small>${i ? tr('<button data-learn="back">Назад</button>') : ''}${learnMore(n) ? `<button class="lgo" data-learn="next">${key === 'live' ? tr('В бой') : tr('Дальше')}</button>` : ''}</div></div>`);
  document.documentElement.style.setProperty('--lt', Math.round(Math.max(0, ...['#squads', '#topbar'].map(q => $(q).hidden ? 0 : $(q).getBoundingClientRect().bottom))) + 'px');
  document.documentElement.style.setProperty('--ch', Math.round(el.getBoundingClientRect().bottom) + 'px');
  const hot = line.hot && document.querySelector(line.hot); if (hot && LEARN.scrolled !== key + i) { LEARN.scrolled = key + i; hot.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  const b = hot && hot.getBoundingClientRect(); ring.hidden = !b || !b.width; if (!ring.hidden) Object.assign(ring.style, { left: b.left - 5 + 'px', top: b.top - 5 + 'px', width: b.width + 10 + 'px', height: b.height + 10 + 'px' });
}
