// PROTOTYPE - NOT FOR PRODUCTION
// Checks of the player cards' rules. Usage: node --test tools/players.test.js
require('../i18n.js');
const test = require('node:test'), assert = require('node:assert/strict'), C = require('../players.js');
const TUNE = { card_aim: 0.006, card_react: 0.002, card_head: 0.003 };

test('the middle rating gives the middle card, which changes nothing in the fight', () => {
  const c = C.fromStats({ premier: 12500 }); assert.deepEqual(c, { aim: 60, react: 60, head: 60 });
  assert.deepEqual(C.mods(c, TUNE), { aimK: 1, react: 0, head: 0 });
});
test('better statistics never make a worse card', () => {
  for (const [k, vals] of Object.entries({ premier: [0, 5000, 12500, 22000, 30000], hs: [20, 42, 60], acc: [10, 14.5, 25], kd: [0.6, 1, 1.6] })) {
    const r = vals.map(v => C.rating(C.fromStats({ premier: 15000, [k]: v }))); for (let i = 1; i < r.length; i++) assert.ok(r[i] > r[i - 1], k + ' ' + r);
  }
});
test('a few matches pull the card to a beginner', () => assert.ok(C.rating(C.fromStats({ premier: 25000, matches: 5 })) < C.rating(C.fromStats({ premier: 25000, matches: 900 }))));
test('the form reads commas and per cent, and names a wrong field', () => {
  assert.deepEqual(C.readStats({ premier: '22 000', hs: '45,5%', kd: '' }).stats, { premier: 22000, hs: 45.5 });
  assert.match(C.readStats({ hs: '300' }).bad, /Хедшоты/); assert.match(C.readStats({ hs: 'abc' }).bad, /Хедшоты/); assert.ok(C.readStats({ matches: '10' }).bad); assert.ok(C.readStats({}).bad);
});
test('a code gives the same card back and refuses rubbish', () => {
  const c = { name: 'Дон Фернандо', aim: 78, react: 78, head: 67 }; assert.deepEqual(C.decode('вот: ' + C.encode(c) + ' лови'), c);
  assert.equal(C.decode('DUST1.zzzzzzzzzz'), null); assert.equal(C.decode(''), null); assert.equal(C.decode(C.encode({ ...c, aim: 500 })), null);
});
test('the club: buying, changing places, dropping a made card', () => {
  const club = C.openClub(null, 1000), id = 'spark'; assert.ok(C.buy(club, id)); assert.ok(!C.buy(club, id)); assert.equal(club.coins, 1000 - C.price(C.byId(id))); assert.ok(!C.buy(club, 'legend'));
  assert.ok(C.put(club, 0, id)); assert.ok(C.put(club, 1, id)); assert.equal(new Set(club.five).size, 5); assert.equal(club.five[1], id); assert.ok(!C.put(club, 0, 'legend'));
  const my = C.add(club, { name: 'Друг', aim: 70, react: 70, head: 70 }, 'friend'); C.put(club, 2, my); assert.equal(C.add(club, { name: 'Друг', aim: 71, react: 70, head: 70 }, 'friend'), my);
  assert.deepEqual(C.squad(C.openClub(JSON.stringify(club), 0)), C.squad(club)); C.drop(club, my); assert.equal(new Set(club.five).size, 5); assert.ok(C.squad(club).every(Boolean));
});
test('a spoilt save opens as a new club', () => { for (const t of ['{', '[]', '{"five":["legend"],"coins":-5,"own":["x"],"mine":[{"id":"my1","name":"","aim":1}]}']) assert.deepEqual(C.openClub(t, 7), C.openClub(null, 7)); });
test('the rival is five different players near the wanted rating', () => {
  let a = 1; const rand = () => (a = a * 16807 % 2147483647) / 2147483647, home = C.HOME.map(C.byId);
  for (const want of [55, 60, 70, 80]) for (let k = 0; k < 40; k++) { const five = C.rival(want, home, rand); assert.equal(new Set(five.map(c => c.name)).size, 5); assert.ok(Math.abs(C.mean(five) - want) <= 4, want + ' ' + C.mean(five)); }
});
