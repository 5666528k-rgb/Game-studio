'use strict';
// Подсказки: одно небольшое окно в углу говорит, что делать сейчас. Кнопка справа внизу их выключает (просьба автора, 2026-12-31).
let tipsOn = store.get('tips') !== 'off', tipKey = null, tipEnd = 0;
/** What the player can do on the screen he looks at: [key of the moment, text], or null where nothing needs saying. */
function tipNow() {
  if (!match || !state || !$('#overlay').hidden) return null;
  if (scene === 'play') return state.phase === 'plan' ? null : ['fight', tr('Кнопка над бойцом меняет его темп: Быстро или Медленно. Гранату под ней можно бросить в любой момент.')];
  if (scene !== 'plan') return null;
  const p = me();
  if (planStep === 'wheel') {
    const w = state.wheel, q = match.players[w.who];
    if (w.phase === 'turn') return ['turn', tr('Число покажет, на какой секунде защита поставит бомбу.')];
    if (w.phase === 'done') return ['done', w.num < 12 ? tr('Бомба встанет рано: атаке стоит спешить.') : w.num > 24 ? tr('Бомба встанет поздно: атака может идти медленно и проверять нычки.') : tr('Времени до бомбы средне: хватит на обычный выход.')];
    return staked(q) ? ['bet2', tr('Нажмите ещё раз, чтобы добавить монету. Готовы: «Крутить».')] : ['bet', tr('Нажмите на поле: это ставка в одну монету. Число платит 35 к 1, дюжина и колонка 2 к 1, остальное 1 к 1. Можно не ставить.')];
  }
  if (planStep === 'spin') {
    const m = machineOf(p); if (!m || spinBusy()) return null;
    if (!m.spins) return ['free' + m.kind, m.kind === 'joker' ? tr('Четвёртый боец пришёл на раунд. Крутите: барабаны дадут ему вещи.') : tr('Первая прокрутка бесплатна. Каждый барабан даёт вещь своему бойцу.')];
    if (m.held.some(Boolean)) return ['held', tr('Зажатый барабан останется на месте. Нажмите его кнопку ещё раз, чтобы отпустить.')];
    return ['spun' + m.kind, m.kind === 'gun' ? tr('Не понравилось оружие: «Ещё раз» за монету. Хорошее сохраните кнопкой «Держать».') : m.kind === 'armor' ? tr('Новая броня держит 100 очков, поношенная 10.') : m.kind === 'zone' ? tr('Барабан решает, на какой линии появится боец. Куда бежать, выберете на плане.') : tr('Джокер играет один раунд: много монет на него не тратьте.')];
  }
  if (planStep === 'shop') return ['shop', tr('Граната стоит монету. Нажмите ещё раз, чтобы вернуть её.')];
  return p.side === 'atk' ? ['atk', tr('Выберите на карточке, куда бежит боец, а кнопкой над ней темп. Гранату тяните на карту.')] : ['def', tr('Нажмите силуэт на карте: там встанет выбранный боец. Кнопка над карточкой решает, стрелять первым или ждать.')];
}
/** Keep the window up to date. On a phone, and in the fight, a tip fades after a while so that it covers nothing. */
function showTip() {
  const box = $('#tips'), text = box.firstElementChild, b = box.lastElementChild, live = (scene === 'plan' || scene === 'play') && !!match && $('#overlay').hidden;
  box.hidden = !live; if (!live) { tipKey = null; return; }
  document.body.dataset.step = scene === 'plan' ? planStep : 'fight'; // the style puts the window where this screen has room
  const t = tipsOn ? tipNow() : null, key = t ? t[0] : '';
  if (key !== tipKey) { tipKey = key; text.textContent = t ? t[1] : ''; text.className = ''; tipEnd = performance.now() + (document.body.classList.contains('m') || scene === 'play' ? 7000 : 60000); if (t) { text.style.animation = 'none'; void text.offsetWidth; text.style.animation = ''; } }
  else if (t && performance.now() > tipEnd) text.className = 'old';
  const name = tipsOn ? tr('Отключить подсказки') : tr('Включить подсказки');
  if (b.title !== name) { b.innerHTML = `${tipsOn ? '💡' : '?'} <span>${esc(name)}</span>`; b.title = name; b.setAttribute('aria-label', name); b.setAttribute('aria-pressed', tipsOn); }
}
$('#tips').lastElementChild.addEventListener('click', () => { tipsOn = !tipsOn; store.set('tips', tipsOn ? 'on' : 'off'); tipKey = null; showTip(); });
setInterval(showTip, 250);
