// Проверка правил на примере: node concept/check.js
const assert = require('assert');
const S = require('./sample.js');
const d = S.build();
const occ = d.crewB.occupancy;
const roomById = Object.fromEntries(d.rooms.map(r => [r.id, r]));
const floorById = Object.fromEntries(d.floors.map(f => [f.id, f]));
const shiftOfRoom = {};

for (const [sid, p] of Object.entries(occ)) {
  const roomId = sid.split('/')[0].replace(/-\d+$/, '');
  const room = roomById[roomId], floor = floorById[room.floor];
  assert.strictEqual(floor.camp, p.camp, 'R1 лагерь ' + sid);
  assert.strictEqual(!!floor.female, p.sex === 'Ж', 'R3 этаж ' + sid);
  assert.ok(!room.repair, 'R4 ремонт ' + sid);
  if (shiftOfRoom[roomId]) assert.strictEqual(shiftOfRoom[roomId], p.shift, 'R2 смена ' + roomId);
  shiftOfRoom[roomId] = p.shift;
}
const tabs = Object.values(occ).map(p => p.tab);
assert.strictEqual(new Set(tabs).size, tabs.length, 'человек занимает одно место');

const b = d.crewB;
console.log('Вахта Б: в файле', d.listB.length, '| ошибок', b.errors.length, '| заселено', b.placed.length, '| не хватило', b.short.length);
console.log('С кроватью сменщика:', b.placed.filter(p => p.why === 'кровать сменщика').length);
b.short.forEach(p => console.log('  нет места:', p.tab, p.name, p.camp, p.sex, p.shift, '—', p.reason));
b.errors.forEach(e => console.log('  ошибка строки', e.row, e.text));
console.log('Все правила соблюдены.');
