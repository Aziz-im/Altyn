/*
 * Алгоритм расселения вахтовиков (прототип, день 1).
 *
 * Модель: лагерь → этаж → комната → кровать → 2 места (вахта А и вахта Б).
 * Кровать делят два сменщика из разных вахт: пока один на смене 15 дней, другой дома.
 *
 * Жёсткие правила (никогда не нарушаются автоматически):
 *   R1  человек живёт в лагере, где работает;
 *   R2  в комнате живут люди только одной смены (Д или Н), обеих вахт;
 *   R3  женщины — только на женском этаже, мужчины — не на женском;
 *   R4  комната на ремонте не занимается;
 *   R5  на месте (кровать × вахта) — не больше одного человека.
 * Мягкие предпочтения (баллы): своё прежнее место, кровать своего сменщика,
 * достроить кровать до пары, комната уже нужной смены, коллеги по подразделению.
 * Кому места не нашлось — попадает в список «не хватило» с причиной; наугад не селим.
 */
(function (root) {
  'use strict';

  const REQUIRED = ['tab', 'name', 'sex', 'camp', 'shift', 'crew'];
  const LABEL = { tab: 'табельный №', name: 'ФИО', sex: 'пол', camp: 'лагерь', shift: 'смена', crew: 'вахта' };

  function slotId(bedId, crew) { return bedId + '/' + crew; }

  function validate(people, camps) {
    const errors = [];
    const seen = new Set();
    const ok = [];
    people.forEach((p, i) => {
      const row = p.row || i + 2;
      const miss = REQUIRED.filter(k => p[k] === undefined || p[k] === null || p[k] === '');
      if (miss.length) { errors.push({ row, tab: p.tab, name: p.name, text: 'не заполнено: ' + miss.map(k => LABEL[k]).join(', ') }); return; }
      if (seen.has(p.tab)) { errors.push({ row, tab: p.tab, name: p.name, text: 'табельный номер повторяется' }); return; }
      if (!camps.some(c => c.id === p.camp)) { errors.push({ row, tab: p.tab, name: p.name, text: 'неизвестный лагерь «' + p.camp + '»' }); return; }
      if (!['М', 'Ж'].includes(p.sex)) { errors.push({ row, tab: p.tab, name: p.name, text: 'пол должен быть М или Ж' }); return; }
      if (!['Д', 'Н'].includes(p.shift)) { errors.push({ row, tab: p.tab, name: p.name, text: 'смена должна быть Д или Н' }); return; }
      seen.add(p.tab);
      ok.push(p);
    });
    return { ok, errors };
  }

  /**
   * @param {object} a
   *   camps  [{id,name}]
   *   floors [{id,camp,female}]
   *   rooms  [{id,floor,beds,repair}]
   *   occupancy  {slotId: person}  — уже занятые места (другая вахта, прежние жильцы)
   *   people [{tab,name,sex,camp,shift,crew,dept,partner?,prev?}] — список от ОК
   * @returns {placed, short, errors, occupancy, roomShift, summary}
   */
  function allocate(a) {
    const floorById = Object.fromEntries(a.floors.map(f => [f.id, f]));
    const occ = Object.assign({}, a.occupancy || {});
    const beds = [];
    a.rooms.forEach(r => {
      for (let n = 1; n <= r.beds; n++) beds.push({ id: r.id + '-' + n, room: r, floor: floorById[r.floor] });
    });
    const bedById = Object.fromEntries(beds.map(b => [b.id, b]));

    // Смена комнаты определяется её жильцами (любой вахты). Пустая комната — ничья.
    const roomShift = {};
    const roomDepts = {};
    for (const [sid, p] of Object.entries(occ)) {
      const bed = bedById[sid.split('/')[0]];
      if (!bed) continue;
      roomShift[bed.room.id] = p.shift;
      (roomDepts[bed.room.id] = roomDepts[bed.room.id] || new Set()).add(p.dept);
    }
    // Где сейчас живёт каждый человек (для поиска кровати сменщика)
    const bedOfTab = {};
    for (const [sid, p] of Object.entries(occ)) bedOfTab[p.tab] = sid.split('/')[0];

    const { ok, errors } = validate(a.people, a.camps);

    // Порядок обработки детерминированный: сначала вернувшиеся на своё место,
    // затем те, чей сменщик уже живёт в лагере, затем остальные по подразделению и табельному.
    const rank = p => (p.prev ? 0 : (p.partner && bedOfTab[p.partner] ? 1 : 2));
    const queue = ok.slice().sort((x, y) =>
      rank(x) - rank(y) || String(x.dept).localeCompare(String(y.dept), 'ru') || String(x.tab).localeCompare(String(y.tab)));

    const placed = [];
    const short = [];

    for (const p of queue) {
      const legal = beds.filter(b =>
        b.room.floor && b.floor.camp === p.camp &&               // R1
        !!b.floor.female === (p.sex === 'Ж') &&                   // R3
        !b.room.repair &&                                         // R4
        !occ[slotId(b.id, p.crew)] &&                             // R5
        (!roomShift[b.room.id] || roomShift[b.room.id] === p.shift)); // R2

      if (!legal.length) { short.push(Object.assign({}, p, { reason: whyNot(p) })); continue; }

      let best = null, bestScore = -1, bestWhy = '';
      for (const b of legal) {
        let s = 0, why = 'свободное место';
        const other = occ[slotId(b.id, p.crew === 'А' ? 'Б' : 'А')];
        if (p.prev && p.prev === slotId(b.id, p.crew)) { s += 1000; why = 'своё место с прошлой вахты'; }
        else if (p.partner && other && other.tab === p.partner) { s += 500; why = 'кровать сменщика'; }
        else if (other) { s += 50; why = 'вторая половина кровати своей смены'; }
        if (roomShift[b.room.id] === p.shift) s += 20; // не открывать новую комнату без нужды
        if (roomDepts[b.room.id] && roomDepts[b.room.id].has(p.dept)) s += 5;
        if (s > bestScore) { best = b; bestScore = s; bestWhy = why; }
      }
      const sid = slotId(best.id, p.crew);
      occ[sid] = p;
      bedOfTab[p.tab] = best.id;
      roomShift[best.room.id] = p.shift;
      (roomDepts[best.room.id] = roomDepts[best.room.id] || new Set()).add(p.dept);
      placed.push(Object.assign({}, p, { slot: sid, bed: best.id, room: best.room.id, why: bestWhy }));
    }

    function whyNot(p) {
      const campName = (a.camps.find(c => c.id === p.camp) || {}).name || p.camp;
      const female = p.sex === 'Ж';
      const genderBeds = beds.filter(b => b.floor.camp === p.camp && !!b.floor.female === female);
      if (female && !genderBeds.length) return 'в лагере «' + campName + '» нет женского этажа';
      const notRepair = genderBeds.filter(b => !b.room.repair);
      if (genderBeds.length && !notRepair.length) return 'все подходящие комнаты на ремонте';
      const free = notRepair.filter(b => !occ[slotId(b.id, p.crew)]);
      if (free.length) return 'свободные кровати есть только в комнатах другой смены (' + free.length + ')';
      return 'нет свободных мест: ' + campName + ', ' + (female ? 'женщины' : 'мужчины') + ', смена ' + p.shift;
    }

    // Сводка по группам лагерь × пол × смена
    const key = p => p.camp + '|' + p.sex + '|' + p.shift;
    const summary = {};
    for (const p of ok) {
      const k = key(p);
      summary[k] = summary[k] || { camp: p.camp, sex: p.sex, shift: p.shift, need: 0, placed: 0, short: 0 };
      summary[k].need++;
    }
    placed.forEach(p => summary[key(p)].placed++);
    short.forEach(p => summary[key(p)].short++);

    return { placed, short, errors, occupancy: occ, roomShift, summary: Object.values(summary) };
  }

  const api = { allocate, validate, slotId };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Rasselenie = api;
})(typeof window !== 'undefined' ? window : globalThis);
