// PROTOTYPE - NOT FOR PRODUCTION
// The loading picture and the main menu (the person's rule, 2026-12-29): the menu is buttons only, over the same picture the game loads with.
// It lies over the game: a match against the bot or at one screen stands still behind it, so "Продолжить" goes on from the same moment.
// Loads before the game; match, scene, NET, toTitle ... are read when a function runs.
'use strict';
const MENU = { on: false, page: 'main', then: null, wasMuted: false };
/** Is there a match to go back to? */
const menuHeld = () => !!match && !match.over && scene !== 'title' && scene !== 'club' && scene !== 'wait';
/** Does the menu stop the game's time? Not in a match over the network: the other player goes on. */
const menuStops = () => MENU.on && !(match && match.mode === 'net' && menuHeld());
const LANGS = [['ru', 'Русский'], ['en', 'English']]; // each by its own name, whatever the language now
const menuButton = (act, text, attrs = '') => `<button data-act="${act}" ${attrs}>${text}</button>`;
const MENU_PAGES = {
  main: () => menuButton('continue', tr('Продолжить'), menuHeld() ? 'class="go"' : 'disabled')
    + menuButton('atk', tr('Старт за атаку')) + menuButton('def', tr('Старт за защиту'))
    + menuButton('lang', LANGS.find(l => l[0] === LANG)[1], `aria-label="${tr('Язык')}: ${LANGS.find(l => l[0] === LANG)[1]}"`)
    + menuButton('learn', tr('Обучение')) + menuButton('net', tr('Игра по сети')) + menuButton('exit', tr('Выход')),
  lang: () => LANGS.map(([id, name]) => menuButton('lang:' + id, name, `lang="${id}" aria-pressed="${id === LANG}"`)).join('') + menuButton('back', tr('← Назад')),
  // over the network the game plays only where something carries the messages: on patch.gg, or with a server of our own (net.js)
  net: () => (NET.can ? menuButton('room', tr('Открыть комнату')) + menuButton('code', tr('Войти по коду')) : menuButton('patch', tr('Играть на patch.gg ↗')))
    + menuButton('two', tr('Вдвоём за одним экраном')) + menuButton('back', tr('← Назад')),
  sure: () => menuButton('continue', tr('Продолжить матч'), 'class="go"') + menuButton('drop', tr('Бросить матч')) + menuButton('back', tr('← Назад')),
  bye: () => menuButton('return', tr('Вернуться в игру')),
};
function drawMenu(page = MENU.page) { MENU.page = page; const box = document.querySelector('#menu nav'); box.dataset.page = page; box.innerHTML = MENU_PAGES[page](); }
/** Open the menu over whatever is on the screen. */
function openMenu(page = 'main') {
  if (match) { showStats(false); showDossier(false); } MENU.on = true; document.querySelector('#menu').hidden = false; drawMenu(page);
}
function closeMenu() { MENU.on = false; MENU.then = null; document.querySelector('#menu').hidden = true; }
/** Do what ends the match on hold; if there is one, ask first. */
function menuStart(run) { if (menuHeld()) { MENU.then = run; drawMenu('sure'); return; } closeMenu(); run(); }
const MENU_RUN = {
  match: (mode, side) => () => { newMatch(mode, side, rollSeed()); goPlan(); },
  /** The texts are made as the files load, so another language needs the page anew; the files are in the browser already. */
  lang: id => () => { store.set('lang', id); const u = new URL(location.href); if (u.searchParams.has('lang')) { u.searchParams.delete('lang'); location.replace(u.href); } else location.reload(); },
};
/** A page may close only a window that a script has opened; where it may not, the game falls silent and says goodbye with its picture. */
function leaveGame() {
  MENU.wasMuted = muted; setMuted(true); if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  openMenu('bye'); window.close();
}
/** A press on one of the menu's buttons. */
function menuClick(act) {
  const [what, arg] = act.split(':');
  if (what === 'continue') { if (menuHeld()) closeMenu(); }
  else if (what === 'back') { MENU.then = null; drawMenu('main'); }
  else if (what === 'atk' || what === 'def') menuStart(MENU_RUN.match('bot', what));
  else if (what === 'two') menuStart(MENU_RUN.match('hotseat', 'atk'));
  else if (what === 'learn') menuStart(learnStart);
  else if (what === 'lang') { if (!arg) drawMenu('lang'); else if (arg === LANG) drawMenu('main'); else menuStart(MENU_RUN.lang(arg)); }
  else if (what === 'net') drawMenu('net');
  else if (what === 'room') menuStart(() => netOpen(null));
  else if (what === 'code') menuStart(netAskCode);
  else if (what === 'patch') window.open(GAME.online, '_blank', 'noopener');
  else if (what === 'drop') { const run = MENU.then; toTitle(); closeMenu(); run(); }
  else if (what === 'exit') leaveGame();
  else if (what === 'return') { setMuted(MENU.wasMuted); drawMenu('main'); }
}
/** Keys while the menu is open: Escape goes a page back, or on with the match. The rest is the browser's: Tab, Enter and Space walk the buttons. */
function menuKey(e) {
  if (e.code === 'Escape') { if (MENU.page === 'bye') menuClick('return'); else if (MENU.page !== 'main') menuClick('back'); else menuClick('continue'); }
  const all = [...document.querySelectorAll('#menu button:not(:disabled)')], d = { ArrowDown: 1, ArrowUp: -1 }[e.code];
  if (d && all.length) { e.preventDefault(); all[(all.indexOf(document.activeElement) + d + all.length + (d < 0 && !all.includes(document.activeElement) ? 1 : 0)) % all.length].focus(); }
}
