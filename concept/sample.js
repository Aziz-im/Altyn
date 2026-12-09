/* Пример данных для прототипа: два лагеря, вахта А уже живёт, ОК прислал список вахты Б.
 * Все имена и цифры вымышлены. */
(function (root) {
  'use strict';
  const R = typeof module !== 'undefined' && module.exports ? require('./allocate.js') : root.Rasselenie;

  const camps = [
    { id: 'P', name: 'Пионерский', alt: 1800 },
    { id: 'L', name: 'Лагерь 2700', alt: 2700 }
  ];
  const floors = [
    { id: 'П1', camp: 'P', female: false },
    { id: 'П2', camp: 'P', female: false },
    { id: 'П3', camp: 'P', female: true },
    { id: 'В1', camp: 'L', female: false },
    { id: 'В2', camp: 'L', female: false }
  ];
  const plan = { 'П1': 8, 'П2': 8, 'П3': 4, 'В1': 8, 'В2': 6 };
  const DEFAULT_REPAIR = ['П2-05', 'В2-03'];

  function rooms(repair) {
    const out = [];
    for (const [f, n] of Object.entries(plan))
      for (let i = 1; i <= n; i++) {
        const id = f + '-' + String(i).padStart(2, '0');
        out.push({ id, floor: f, beds: 3, repair: repair.includes(id) });
      }
    return out;
  }

  // детерминированный генератор
  let seed = 7;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const pick = arr => arr[Math.floor(rnd() * arr.length)];
  const M1 = ['Азамат', 'Бекзат', 'Нурлан', 'Эрлан', 'Тимур', 'Улан', 'Данияр', 'Марат', 'Санжар', 'Айбек', 'Чынгыз', 'Руслан', 'Канат', 'Медер', 'Адилет', 'Жоомарт', 'Нурсултан', 'Бакыт', 'Алмаз', 'Эмил'];
  const F1 = ['Айгерим', 'Нургуль', 'Жылдыз', 'Асель', 'Гульмира', 'Айпери', 'Бермет', 'Чолпон', 'Мээрим', 'Динара'];
  const S = ['Абдыкадыров', 'Токтогулов', 'Сыдыков', 'Иманалиев', 'Осмонов', 'Жумабеков', 'Мамытов', 'Асанов', 'Бейшеналиев', 'Турдубаев', 'Калыков', 'Эсенбаев', 'Орозбеков', 'Султанов', 'Карабаев'];
  const DEPT = { P: ['Обогатительная фабрика', 'Автотранспорт', 'Лаборатория', 'Энергослужба', 'Столовая'], L: ['Горный участок', 'Буровой участок', 'Взрывные работы', 'Автотранспорт'] };
  const name = sex => sex === 'Ж' ? pick(S) + 'а ' + pick(F1) : pick(S) + ' ' + pick(M1);

  let tabN = 10400;
  function group(camp, sex, shift, n, crew) {
    const out = [];
    for (let i = 0; i < n; i++) out.push({ tab: String(++tabN), name: name(sex), sex, camp, shift, crew, dept: pick(DEPT[camp]) });
    return out;
  }

  function build(repair) {
    seed = 7; tabN = 10400;
    const rs = rooms(repair || DEFAULT_REPAIR);
    // Вахта А — уже в лагере (расселена раньше тем же алгоритмом)
    const crewA = [].concat(
      group('P', 'М', 'Д', 26, 'А'), group('P', 'М', 'Н', 13, 'А'),
      group('P', 'Ж', 'Д', 6, 'А'), group('P', 'Ж', 'Н', 3, 'А'),
      group('L', 'М', 'Д', 18, 'А'), group('L', 'М', 'Н', 15, 'А'));
    const a = R.allocate({ camps, floors, rooms: rs, occupancy: {}, people: crewA });

    // Вахта Б — список от ОК. Большинство — сменщики вахты А (та же должность и смена).
    const listB = [];
    let row = 1;
    const partnersOf = (camp, sex, shift, share) => {
      const src = a.placed.filter(p => p.camp === camp && p.sex === sex && p.shift === shift);
      return src.slice(0, Math.round(src.length * share)).map(p => ({
        tab: String(++tabN), name: name(sex), sex, camp, shift, crew: 'Б', dept: p.dept, partner: p.tab
      }));
    };
    const add = arr => arr.forEach(p => { p.row = ++row; listB.push(p); });
    add(partnersOf('P', 'М', 'Д', 0.9)); add(group('P', 'М', 'Д', 4, 'Б'));
    add(partnersOf('P', 'М', 'Н', 1)); add(group('P', 'М', 'Н', 2, 'Б'));
    add(partnersOf('P', 'Ж', 'Д', 1)); add(group('P', 'Ж', 'Д', 2, 'Б'));
    add(partnersOf('P', 'Ж', 'Н', 1));
    add(partnersOf('L', 'М', 'Д', 1)); add(group('L', 'М', 'Д', 3, 'Б'));
    add(partnersOf('L', 'М', 'Н', 1)); add(group('L', 'М', 'Н', 5, 'Б'));
    add(group('L', 'Ж', 'Д', 1, 'Б'));                 // женщина на 2700: женского этажа там нет
    add([{ tab: String(++tabN), name: name('М'), sex: 'М', camp: 'L', shift: '', crew: 'Б', dept: 'Горный участок' }]); // ошибка в файле
    add([{ tab: listB[3].tab, name: listB[3].name, sex: 'М', camp: 'P', shift: 'Д', crew: 'Б', dept: listB[3].dept }]); // дубль строки

    const b = R.allocate({ camps, floors, rooms: rs, occupancy: a.occupancy, people: listB });
    return { camps, floors, rooms: rs, crewA: a, crewB: b, listB };
  }

  const api = { build, DEFAULT_REPAIR };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Sample = api;
})(typeof window !== 'undefined' ? window : globalThis);
