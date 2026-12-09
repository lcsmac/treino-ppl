import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../docs/logic.js';

const P = JSON.parse(readFileSync(new URL('../docs/program.json', import.meta.url)));
const pid = P.id;
const wo = (w, t) => L.getWorkout(P, w, t);
const name = (line, o = 0) => P.exercises[line.options[o].ex];
const byName = (w, t, n) => wo(w, t).lines.find(l => name(l) === n);
function rec(logs, w, t, line, opt, set, load, value, status = 'done') {
  const id = L.logId(pid, line.id, opt, set);
  logs[id] = { id, programId: pid, week: w, workout: t, lineId: line.id, pos: line.pos, opt, exId: line.options[opt].ex,
    exName: name(line, opt), origName: name(line), set, optional: set > line.sets, load, value, unit: line.unit,
    status, doneAt: status === 'done' ? '2026-01-01T10:00:00Z' : null, updatedAt: '2026-01-01T10:00:00Z', deleted: false, pass: 1 };
  return logs[id];
}
const seqNames = (w, t, states = {}) => L.sequence(wo(w, t), states, pid).map(s => `${name(L.getLine(wo(w, t), s.lineId))}#${s.set}`);

test('I1 plano de 10 semanas: contagens', () => {
  const lines = P.weeks.flatMap(w => w.workouts.flatMap(x => x.lines));
  assert.equal(P.weeks.length, 10);
  assert.equal(lines.length, 460); // 46 linhas por semana
  assert.equal(new Set(lines.map(l => l.id)).size, lines.length);
  assert.equal(lines.reduce((a, l) => a + l.opt, 0), 0);
  assert.equal(lines.filter(l => l.ss).length, 0);
  for (const l of lines) assert.equal(l.options.length, 3);
});
test('I2 semana 1 sem introdução geral: só os exercícios novos começam com 2 séries leves', () => {
  const intro = P.weeks[0].workouts.flatMap(x => x.lines.filter(l => l.intro).map(l => name(l)));
  assert.deepEqual(intro.sort(), ['Barbell Reverse Wrist Curl', 'Cable External Rotation', 'Cable External Rotation at 90°', 'DB Reverse Wrist Curl', 'DB Wrist Curl', 'Machine Hip Abduction', 'Pallof Press', 'Rope Face Pull', 'Seated Calf Raise', 'Suitcase Carry']);
  for (const x of P.weeks[0].workouts) for (const l of x.lines) if (l.intro) assert.deepEqual([l.sets, l.rpe1, l.rpeL, l.tech], [2, '~7', '~8', 'N/A']);
  assert.equal(byName(1, 'Push A', 'Incline Barbell Bench Press').sets, 4);
  assert.equal(byName(2, 'Legs A', 'Machine Hip Abduction').sets, 3);
});
test('I3 lombar: sem agachamento no Smith, RDL, panturrilha em pé, elevação de pernas nem roda abdominal', () => {
  const fora = ['Smith Machine Squat', 'High-Bar Back Squat', 'Barbell RDL', 'DB RDL', 'Standing Calf Raise', 'Roman Chair Leg Raise', 'Hanging Leg Raise', 'Ab Wheel Rollout'];
  for (const w of P.weeks) for (const x of w.workouts) for (const l of x.lines) assert.ok(!fora.includes(name(l)), `${name(l)} na semana ${w.n}`);
  for (let w = 2; w <= 10; w++) {
    assert.deepEqual(wo(w, 'Legs B').lines.slice(0, 2).map(l => [name(l), l.rest]), [['Leg Press', '2-3 min'], ['Machine Hip Thrust', '2-3 min']]);
    assert.equal(wo(w, 'Legs A').lines[0].options.map(o => P.exercises[o.ex]).join(), 'Belt Squat,Hack Squat,Leg Press');
    const p = byName(w, 'Legs B', 'Side Plank'); assert.deepEqual([p.unit, p.perSide, p.sets], ['s', true, 3]);
    const c = byName(w, 'Pull B', 'Suitcase Carry'); assert.deepEqual([c.unit, c.perSide, c.sets, c.id.endsWith('legs-a-9')], ['s', true, 3, true]);
    assert.equal(byName(w, 'Legs B', 'Lying Leg Curl').sets, 4);
  }
});
test('I8 academias: supino inclinado com barra a 45° no Push A, sem Smith, máquina inclinada nem banco na polia', () => {
  const fora = ['Low Incline Smith Machine Press', '45° Incline Machine Press', 'Seated Cable Flye', 'Seated Super-Bayesian High Cable Curl', 'Cable Wrist Curl', 'Cable Reverse Wrist Curl'];
  for (const w of P.weeks) for (const x of w.workouts) for (const l of x.lines) for (let o = 0; o < 3; o++) assert.ok(!fora.includes(name(l, o)), `${name(l, o)} na semana ${w.n} ${x.type}`);
  for (let w = 1; w <= 10; w++) {
    const l = wo(w, 'Push A').lines[0]; assert.deepEqual([name(l), l.rest, l.sets], ['Incline Barbell Bench Press', '2-3 min', 4]);
  }
});
test('I9 polias ocupadas: todo exercício tem ao menos uma opção sem polia; tríceps acima da cabeça no Push A', () => {
  const cabo = n => /Cable|Pressdown|Face Pull|Pallof|Katana|Lat Pulldown|Anti-Rotation/.test(n);
  for (const w of P.weeks) for (const x of w.workouts) for (const l of x.lines)
    assert.ok([0, 1, 2].some(o => !cabo(name(l, o))), `${name(l)} na semana ${w.n} ${x.type}: só opções com polia`);
  for (const w of [1, 6]) { const l = wo(w, 'Push A').lines.find(x => x.muscle === 'Tríceps');
    assert.ok(name(l).startsWith('Overhead Cable Triceps Extension')); assert.ok(l.id.endsWith('push-a-5'));
    assert.deepEqual([name(l, 1), name(l, 2)], ['Seated DB Overhead Triceps Extension', 'EZ-Bar Skull Crusher']); }
});
test('I4 panturrilha: 14 séries em 4 dias, sentada na sexta', () => {
  const l = byName(2, 'Pull B', 'Seated Calf Raise'); assert.deepEqual([l.sets, l.tech, l.rpeL], [3, 'Falha', '10']);
  const tot = P.weeks[1].workouts.flatMap(x => x.lines).filter(l => l.muscle === 'Panturrilha').reduce((a, l) => a + l.sets, 0);
  assert.equal(tot, 14);
});
test('I6 Pallof por lado', () => {
  const l = byName(3, 'Pull A', 'Pallof Press'); assert.deepEqual([l.unit, l.perSide, l.reps], ['reps', true, '10-12/lado']);
});
test('I7 link de busca marcado como busca', () => {
  assert.equal(byName(1, 'Push A', 'Cable External Rotation').options[0].link, 'search');
  assert.equal(byName(1, 'Pull A', 'Neutral-Grip Lat Pulldown').options[0].link, 'video');
});
test('R8 RPE da última série vem da planilha', () => {
  const l = byName(3, 'Push A', 'Incline Barbell Bench Press'); const st = { opt: 0, optionalOn: false };
  assert.equal(L.rpeFor(l, st, 4), '~9'); assert.equal(L.rpeFor(l, st, 1), '~8');
});
test('R1/R6 rascunho não conta; posição conta uma vez', () => {
  const logs = {}, l = byName(2, 'Pull A', 'Neutral-Grip Lat Pulldown');
  rec(logs, 2, 'Pull A', l, 0, 1, 50, 10, 'draft');
  assert.equal(L.progress(wo(2, 'Pull A'), logs, {}, pid).done, 0);
  rec(logs, 2, 'Pull A', l, 0, 1, 50, 10); rec(logs, 2, 'Pull A', l, 1, 1, 45, 10);
  assert.equal(L.progress(wo(2, 'Pull A'), logs, {}, pid).done, 1);
  assert.equal(L.doneInOption(logs, pid, l, 2, 1), false);
});
test('ordem da semana: Push, Pull, Legs e descanso no domingo', () => {
  assert.deepEqual(L.WORKOUT_ORDER, ['Push A', 'Pull A', 'Legs A', 'Push B', 'Pull B', 'Legs B']);
  assert.deepEqual(L.nextWorkout(P, 1, 'Legs B'), { week: 2, type: 'Push A' });
  assert.deepEqual(L.nextWorkout(P, 1, 'Push A'), { week: 1, type: 'Pull A' });
  assert.equal(L.WORKOUT_DAYS['Legs B'], 'Sáb'); assert.equal(Object.values(L.WORKOUT_DAYS).includes('Dom'), false);
});
test('R3 retomada na próxima série pendente', () => {
  const logs = {}, l = byName(2, 'Pull A', 'Neutral-Grip Lat Pulldown');
  rec(logs, 2, 'Pull A', l, 0, 1, 50, 10); rec(logs, 2, 'Pull A', l, 0, 2, 50, 9);
  const t = L.resumeTarget(P, logs, {}, { week: 2, type: 'Pull A', lineId: l.id, set: 2 });
  assert.deepEqual([t.week, t.type, t.step], [2, 'Pull A', { lineId: l.id, set: 3 }]);
});
test('retomada vai para o treino seguinte quando o treino terminou', () => {
  const logs = {}, w = wo(1, 'Legs B');
  for (const s of L.sequence(w, {}, pid)) rec(logs, 1, 'Legs B', L.getLine(w, s.lineId), 0, s.set, 10, 10);
  const last = w.lines.at(-1);
  const t = L.resumeTarget(P, logs, {}, { week: 1, type: 'Legs B', lineId: last.id, set: 2 });
  assert.deepEqual([t.week, t.type], [2, 'Push A']); assert.equal(t.step.set, 1);
});
test('C1/C2 semana anterior e série sem par', () => {
  const logs = {}, l2 = byName(2, 'Pull A', 'Neutral-Grip Lat Pulldown'), l3 = byName(3, 'Pull A', 'Neutral-Grip Lat Pulldown'), l1 = byName(1, 'Pull A', 'Neutral-Grip Lat Pulldown');
  rec(logs, 2, 'Pull A', l2, 0, 1, 50, 10);
  assert.equal(L.comparison(P, logs, 3, 'Pull A', l3.options[0].ex, 1).rec.load, 50);
  rec(logs, 1, 'Pull A', l1, 0, 1, 40, 10); rec(logs, 1, 'Pull A', l1, 0, 2, 40, 9);
  const c = L.comparison(P, logs, 2, 'Pull A', l2.options[0].ex, 3);
  assert.deepEqual([c.kind, c.week], ['none', 1]);
});
test('C3 principal na semana 5, alternativa na semana 6', () => {
  const logs = {}, l5 = byName(5, 'Pull A', 'Incline DB Stretch Curl');
  rec(logs, 5, 'Pull A', l5, 1, 1, 60, 12); // alternativa 1 da semana 5 = Bayesian
  const l6 = byName(6, 'Pull A', 'Bayesian Cable Curl');
  assert.equal(name(l5, 1), 'Bayesian Cable Curl');
  assert.equal(L.comparison(P, logs, 6, 'Pull A', l6.options[0].ex, 1).rec.load, 60);
  rec(logs, 5, 'Pull A', l5, 0, 2, 14, 12);
  assert.equal(name(l6, 2), 'Incline DB Stretch Curl');
  const c = L.comparison(P, logs, 6, 'Pull A', l6.options[2].ex, 2);
  assert.deepEqual([c.kind, c.rec.load], ['prev', 14]);
  // C4: exercício nunca feito não herda o resultado da mesma posição
  assert.equal(L.comparison(P, logs, 6, 'Pull A', l6.options[1].ex, 1).kind, 'none');
});
test('C5 mesmo exercício em outro treino não entra', () => {
  const logs = {}, a = byName(2, 'Push A', 'Leg Press Calf Press'), b = byName(3, 'Legs A', 'Leg Press Calf Press');
  rec(logs, 2, 'Push A', a, 0, 1, 80, 12);
  assert.equal(L.comparison(P, logs, 3, 'Legs A', b.options[0].ex, 1).kind, 'none');
});
test('C6 rascunho na semana anterior não aparece', () => {
  const logs = {}, l2 = byName(2, 'Push A', 'Pec Deck'), l3 = byName(3, 'Push A', 'Pec Deck');
  rec(logs, 2, 'Push A', l2, 0, 1, 50, 10, 'draft');
  assert.equal(L.comparison(P, logs, 3, 'Push A', l3.options[0].ex, 1).kind, 'none');
});
test('comparação recua para a última vez feita', () => {
  const logs = {}, l2 = byName(2, 'Push A', 'Pec Deck'), l4 = byName(4, 'Push A', 'Pec Deck');
  rec(logs, 2, 'Push A', l2, 0, 1, 50, 10);
  const c = L.comparison(P, logs, 4, 'Push A', l4.options[0].ex, 1);
  assert.deepEqual([c.kind, c.week], ['earlier', 2]);
});
test('S1 sem superséries: cada exercício com todas as séries seguidas', () => {
  assert.deepEqual(seqNames(2, 'Pull B').slice(-8), ['Suitcase Carry#1', 'Suitcase Carry#2', 'Suitcase Carry#3', 'Weighted Decline Crunch#1', 'Weighted Decline Crunch#2', 'Weighted Decline Crunch#3', 'DB Reverse Wrist Curl#1', 'DB Reverse Wrist Curl#2']);
  for (const w of P.weeks) for (const x of w.workouts) for (const l of x.lines) { assert.equal(l.ss, null); assert.doesNotMatch(l.rest + l.notes, /supersérie/i); }
});
test('S5/S8 sem séries opcionais depois do ajuste de 60 min', () => {
  for (const w of P.weeks) for (const x of w.workouts) for (const l of x.lines) assert.equal(l.opt, 0);
});
test('S7 a opcional sempre aparece, mas só entra no progresso depois de registrada (linha de teste)', () => {
  const w = structuredClone(wo(4, 'Pull A')), l = w.lines.find(x => name(x) === 'DB Wrist Curl'); l.opt = 1;
  const logs = {};
  assert.deepEqual(L.lineProgress(l, logs, {}, pid), { done: 0, total: 2 });
  assert.equal(L.totalSets(l, { opt: 0, optionalOn: false }), 3);
  assert.ok(L.sequence(w, {}, pid).some(s => s.lineId === l.id && s.set === 3));
  rec(logs, 4, 'Pull A', l, 0, 1, 60, 10); rec(logs, 4, 'Pull A', l, 0, 2, 60, 10);
  assert.notEqual(L.nextPending(w, logs, {}, pid, { lineId: l.id, set: 2 })?.lineId, l.id); // não empurra para a opcional
  rec(logs, 4, 'Pull A', l, 0, 3, 60, 10);
  assert.deepEqual(L.lineProgress(l, logs, {}, pid), { done: 3, total: 3 });
  assert.match(L.toCsv(logs), /;3;sim;60;10;/);
  assert.equal(L.rpeFor(l, {}, 3), l.rpeL); assert.equal(L.rpeFor(l, {}, 2), l.rpe1);
});
test('carga sugerida: série anterior, depois comparação', () => {
  const logs = {}, l2 = byName(2, 'Push A', 'Pec Deck'), l3 = byName(3, 'Push A', 'Pec Deck');
  rec(logs, 2, 'Push A', l2, 0, 1, 50, 10);
  assert.equal(L.suggestedLoad(P, logs, 3, 'Push A', l3, 0, 1), 50);
  rec(logs, 3, 'Push A', l3, 0, 1, 52.5, 10);
  assert.equal(L.suggestedLoad(P, logs, 3, 'Push A', l3, 0, 2), 52.5);
  assert.equal(L.suggestedLoad(P, logs, 3, 'Push A', l3, 1, 1), null);
});
test('D2/D3 restauração não duplica e mantém o mais recente', () => {
  const logs = {}, l = byName(2, 'Push A', 'Pec Deck');
  const r = rec(logs, 2, 'Push A', l, 0, 1, 50, 10);
  let m = L.mergeLogs(logs, [structuredClone(r)]);
  assert.deepEqual([m.added, m.updated, m.ignored, Object.keys(m.logs).length], [0, 0, 1, 1]);
  m = L.mergeLogs(logs, [{ ...r, load: 55, updatedAt: '2026-02-01T00:00:00Z' }]);
  assert.equal(m.logs[r.id].load, 55);
  m = L.mergeLogs(logs, [{ ...r, load: 45, updatedAt: '2025-01-01T00:00:00Z' }]);
  assert.equal(m.logs[r.id].load, 50);
});
test('D4 backup inválido é recusado', () => {
  assert.ok(L.validateBackup({ foo: 1 })); assert.ok(L.validateBackup({ format: 'lcs-workout-backup', version: 1, logs: [{}] }));
  assert.equal(L.validateBackup({ format: 'lcs-workout-backup', version: 1, logs: [] }), null);
});
test('D8 CSV com BOM, ponto e vírgula e vírgula decimal', () => {
  const logs = {}, l = byName(2, 'Push A', 'Pec Deck');
  rec(logs, 2, 'Push A', l, 0, 1, 52.5, 10); rec(logs, 2, 'Push A', l, 0, 2, 50, 9, 'draft');
  const csv = L.toCsv(logs);
  assert.ok(csv.startsWith('﻿programa;semana')); assert.match(csv, /;52,5;10;repetições;/);
  assert.equal(csv.trim().split('\r\n').length, 2);
});
test('números aceitam vírgula e ponto', () => {
  assert.equal(L.parseNum('52,5'), 52.5); assert.equal(L.parseNum('52.5'), 52.5); assert.equal(L.parseNum(''), null); assert.equal(L.parseNum('abc'), null);
});

test('plano: até 7 exercícios, descansos, aquecimento e volume semanal', () => {
  const vol = w => { const v = {}; for (const x of P.weeks[w - 1].workouts) for (const l of x.lines) v[l.muscle] = (v[l.muscle] || 0) + l.sets; return v; };
  for (const w of [2, 3, 8]) {
    const v = vol(w);
    assert.deepEqual([v['Bíceps'], v['Tríceps'], v['Panturrilha'], v['Abdômen'], v['Peitoral'], v['Quadríceps'], v['Deltoide lateral']], [11, 9, 14, 22, 16, 13, 9]);
    assert.deepEqual([v['Manguito rotador'], v['Antebraço'], v['Glúteos'], v['Costas (dorsais)'] + v['Costas (meio)'], v['Posterior de coxa']], [4, 6, 8, 14, 8]);
  }
  for (const w of P.weeks) for (const x of w.workouts) {
    assert.ok(x.lines.length >= 6 && x.lines.length <= 9);
    assert.deepEqual(x.lines.map(l => l.pos), x.lines.map((_, i) => i + 1));
    assert.notEqual(x.lines[0].warm, '0');
    for (const l of x.lines) { assert.ok(['2-3 min', '60-90 s'].includes(l.rest)); assert.ok(l.sets >= 2 && l.sets <= 4); assert.ok(l.notes.length > 20); }
  }
  assert.equal(byName(2, 'Push A', 'Pec Deck').warm, '0');
  assert.equal(byName(2, 'Legs B', 'Machine Hip Thrust').rpe1, '~8');
  assert.match(P.general.notes, /Seg Push A · Ter Pull A/); assert.match(P.general.notes, /Sem superséries/);
});
test('plano: bloco 2 troca isolados e eles já entram com as séries completas na semana 6', () => {
  assert.equal(byName(5, 'Push A', 'DB Lateral Raise').sets, 3);
  const e6 = byName(6, 'Push A', 'Egyptian Cable Lateral Raise'), e7 = byName(7, 'Push A', 'Egyptian Cable Lateral Raise');
  assert.deepEqual([e6.sets, !!e6.intro, e7.sets], [3, false, 3]);
  assert.equal(byName(6, 'Push A', 'DB Flye').sets, 4);
  assert.equal(P.weeks[5].workouts.flatMap(x => x.lines).filter(l => l.intro).length, 0);
  for (const t of L.WORKOUT_ORDER) assert.equal(name(wo(6, t).lines[0]), name(wo(5, t).lines[0])); // compostos fixos
  assert.equal(byName(6, 'Legs B', 'Leg Press Calf Press').sets, 4);
  assert.deepEqual([byName(2, 'Legs B', 'Leg Press').sets, byName(2, 'Legs B', 'Lying Leg Curl').sets], [4, 4]);
});
test('descrições: todo exercício e toda alternativa do plano tem como fazer', () => {
  for (const w of P.weeks) for (const x of w.workouts) for (const l of x.lines) for (const o of l.options) {
    const d = P.desc[o.ex]; assert.ok(d, P.exercises[o.ex]);
    for (const k of ['pt', 'pos', 'mov', 'cuid']) assert.ok(d[k] && d[k].length > (k === 'pt' ? 5 : 20), `${P.exercises[o.ex]} ${k}`);
  }
});
test('Pull A começa com 2 séries de barra neutra; a puxada neutra mantém o id', () => {
  for (const w of [1, 2, 6, 10]) {
    const x = wo(w, 'Pull A');
    assert.deepEqual([name(x.lines[0]), x.lines[0].sets, x.lines[0].rest, x.lines[0].warm], ['Neutral-Grip Pull-Up', 2, '2-3 min', '2']);
    assert.deepEqual([name(x.lines[1]), x.lines[1].id, x.lines[1].warm], ['Neutral-Grip Lat Pulldown', `w${w}-pull-a-1`, '0']);
    assert.deepEqual(x.lines[1].options.map(o => P.exercises[o.ex]), ['Neutral-Grip Lat Pulldown', 'Machine Pulldown', 'Wide-Grip Lat Pulldown']);
  }
});
test('registros antigos continuam achados pelo id da linha quando o exercício não mudou', () => {
  const preacher = byName(2, 'Push A', 'Machine Preacher Curl');
  assert.equal(preacher.id, 'w2-legs-a-7');
  const logs = {}; rec(logs, 2, 'Legs A', preacher, 0, 1, 30, 12);
  assert.equal(L.positionDone(logs, pid, preacher, 1), true);
  assert.equal(byName(2, 'Push A', 'Pec Deck').id, 'w2-push-a-3');
  assert.equal(byName(2, 'Push A', 'DB Lateral Raise').id, 'w2-push-a-lateral'); // exercício novo na vaga: id novo
});

test('G1 academias: última na academia, registros antigos vão para a padrão', () => {
  const logs = {}, a = byName(2, 'Push A', 'Pec Deck'), b = byName(3, 'Push A', 'Pec Deck');
  const r1 = rec(logs, 2, 'Push A', a, 0, 1, 50, 10); r1.doneAt = '2026-01-01T10:00:00Z'; // sem campo gym
  assert.equal(L.gymOf(r1), L.DEFAULT_GYM);
  const ex = a.options[0].ex, curId = L.logId(pid, b.id, 0, 1);
  assert.equal(L.lastInGym(logs, ex, 1, L.DEFAULT_GYM, curId).load, 50);
  assert.equal(L.lastInGym(logs, ex, 1, 'g9', curId), null);
  const r2 = rec(logs, 3, 'Push A', b, 0, 2, 40, 12); r2.gym = 'g9'; r2.doneAt = '2026-01-08T10:00:00Z';
  assert.equal(L.lastInGym(logs, ex, 1, 'g9', curId).load, 40); // sem a mesma série, usa outra série
  assert.equal(L.lastInGym(logs, ex, 1, L.DEFAULT_GYM, curId).load, 50);
});
test('G2 carga sugerida prefere a academia selecionada; CSV traz a academia', () => {
  const logs = {}, a = byName(2, 'Push A', 'Pec Deck'), b = byName(4, 'Push A', 'Pec Deck');
  const r1 = rec(logs, 2, 'Push A', a, 0, 1, 50, 10); r1.gym = 'g1x';
  const r2 = rec(logs, 3, 'Push A', byName(3, 'Push A', 'Pec Deck'), 0, 1, 35, 10); r2.gym = 'g9'; r2.doneAt = '2026-01-08T10:00:00Z';
  assert.equal(L.suggestedLoad(P, logs, 4, 'Push A', b, 0, 1, 'g1x'), 50);
  assert.equal(L.suggestedLoad(P, logs, 4, 'Push A', b, 0, 1, 'g9'), 35);
  const csv = L.toCsv(logs, [{ id: 'g1x', name: 'Smart Fit' }, { id: 'g9', name: 'Bluefit' }]);
  assert.match(csv, /Smart Fit/); assert.match(csv, /Bluefit/); assert.match(csv.split('\r\n')[0], /;academia;id$/);
});

test('G3 última na academia: série correspondente da sessão mais recente; senão, a última feita', () => {
  const logs = {}, a = byName(2, 'Push A', 'Pec Deck'), b = byName(3, 'Push A', 'Pec Deck');
  const ex = a.options[0].ex, none = 'x';
  const r1 = rec(logs, 2, 'Push A', a, 0, 1, 50, 10); r1.doneAt = '2026-01-01T10:00:00Z';
  const r2 = rec(logs, 2, 'Push A', a, 0, 2, 52, 10); r2.doneAt = '2026-01-01T10:05:00Z';
  const r3 = rec(logs, 3, 'Push A', b, 0, 1, 55, 9); r3.doneAt = '2026-01-08T10:00:00Z';
  assert.equal(L.lastInGym(logs, ex, 1, L.DEFAULT_GYM, none).load, 55);
  assert.equal(L.lastInGym(logs, ex, 2, L.DEFAULT_GYM, none).load, 55); // sessão mais recente só tem a série 1
  r3.set = 2; r3.id = 'y'; logs.y = r3; delete logs[L.logId(pid, b.id, 0, 1)];
  assert.equal(L.lastInGym(logs, ex, 1, L.DEFAULT_GYM, none).set, 2);
});

test('PC: exercícios de peso corporal conhecidos e leitura do texto PC', () => {
  const ids = new Set(Object.keys(P.exercises));
  for (const e of L.BODYWEIGHT) assert.ok(ids.has(e), e);
  assert.ok(L.isBodyweight('hanging-leg-raise')); assert.ok(!L.isBodyweight('leg-press'));
  assert.ok(L.isPC('PC') && L.isPC(' pc ') && !L.isPC('10') && !L.isPC(''));
});

test('W1 comparação entre semanas: mesma série do mesmo treino na semana anterior, ignorando o dia atual', () => {
  const logs = {}, a = byName(2, 'Push A', 'Pec Deck'), b = byName(3, 'Push A', 'Pec Deck'), ex = a.options[0].ex, g = L.DEFAULT_GYM;
  const at = (r, iso) => { r.doneAt = iso; r.updatedAt = iso; return r; };
  at(rec(logs, 2, 'Push A', a, 0, 1, 50, 10), '2026-01-05T10:00:00Z');
  at(rec(logs, 2, 'Push A', a, 0, 2, 52, 9), '2026-01-05T10:05:00Z');
  // hoje (semana 3): série 1 já feita; na série 2 a comparação é a série 2 da semana 2, não a série 1 de hoje
  at(rec(logs, 3, 'Push A', b, 0, 1, 55, 10), '2026-01-12T10:00:00Z');
  const today = L.localDay('2026-01-12T10:30:00Z');
  let c = L.weekComparison(P, logs, 3, 'Push A', ex, 2, g, L.logId(pid, b.id, 0, 2), today);
  assert.deepEqual([c.kind, c.rec.week, c.rec.set, c.rec.load], ['prev', 2, 2, 52]);
  c = L.weekComparison(P, logs, 3, 'Push A', ex, 1, g, L.logId(pid, b.id, 0, 1), today);
  assert.deepEqual([c.rec.week, c.rec.load], [2, 50]);
  // semana anterior sem a série 3: usa a última série dessa sessão
  c = L.weekComparison(P, logs, 3, 'Push A', ex, 3, g, 'x', today);
  assert.deepEqual([c.kind, c.rec.set], ['prev', 2]);
  // outra academia: nada
  assert.equal(L.weekComparison(P, logs, 3, 'Push A', ex, 1, 'g9', 'x', today), null);
});
test('W2 sem a semana anterior: última vez em um dia anterior; só o dia atual não conta', () => {
  const logs = {}, ex = byName(2, 'Push A', 'Pec Deck').options[0].ex, g = L.DEFAULT_GYM;
  const at = (r, iso) => { r.doneAt = iso; r.updatedAt = iso; return r; };
  at(rec(logs, 1, 'Push A', byName(1, 'Push A', 'Pec Deck'), 0, 1, 45, 10), '2025-12-29T10:00:00Z');
  const l4 = byName(4, 'Push A', 'Pec Deck');
  let c = L.weekComparison(P, logs, 4, 'Push A', ex, 1, g, 'x', L.localDay('2026-01-19T10:00:00Z'));
  assert.deepEqual([c.kind, c.rec.week, c.rec.load], ['earlier', 1, 45]);
  // a semana anterior registrada hoje (dois treinos no mesmo dia) não entra
  const l3 = byName(3, 'Push A', 'Pec Deck');
  at(rec(logs, 3, 'Push A', l3, 0, 1, 60, 8), '2026-01-19T09:00:00Z');
  c = L.weekComparison(P, logs, 4, 'Push A', ex, 1, g, L.logId(pid, l4.id, 0, 1), L.localDay('2026-01-19T10:00:00Z'));
  assert.deepEqual([c.kind, c.rec.week], ['earlier', 1]);
  assert.equal(L.weekComparison(P, {}, 4, 'Push A', ex, 1, g, 'x', '2026-01-19'), null);
});
test('mobilidade: lista antes do treino e alongamento depois, com descrição, prancha invertida em todo treino', () => {
  for (const t of L.WORKOUT_ORDER) {
    const pre = P.mobility.pre[t], post = P.mobility.post[t];
    assert.ok(pre.length >= 10 && post.length >= 4);
    for (const i of [...pre, ...post]) for (const k of ['id', 'nome', 'dose', 'pos', 'mov', 'cuid']) assert.ok(i[k], `${t} ${i.id} sem ${k}`);
    assert.ok(pre.some(i => i.id === 'prancha-invertida') && pre.some(i => i.id === 'chin-tuck'));
    assert.ok(!post.some(i => i.id === 'prancha-invertida'));
  }
});

test('todayLogs/doneToday: só registros do dia, sem apagados', () => {
  const t = new Date(2026, 11, 9, 10).toISOString(), y = new Date(2026, 11, 8, 10).toISOString(), day = L.localDay(t);
  const logs = {
    a: { id: 'a', status: 'done', doneAt: t, gym: 'g1' },
    b: { id: 'b', status: 'draft', updatedAt: t },
    c: { id: 'c', status: 'done', doneAt: y, updatedAt: t },
    d: { id: 'd', status: 'done', doneAt: t, deleted: true },
  };
  assert.deepEqual(L.todayLogs(logs, day).map(r => r.id).sort(), ['a', 'b']);
  assert.equal(L.doneToday(logs, day), true);
  assert.equal(L.doneToday({ b: logs.b }, day), false);
});
