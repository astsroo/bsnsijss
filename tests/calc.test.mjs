import assert from 'node:assert/strict';
import { test } from 'node:test';
import { attendanceStats, gradeStats, degreeStats, unmetPrereqs, meetingMinutes } from '../public/js/calc.js';

// Matéria de 60h, 2 aulas de 50min seguidas (08:00–09:40 = 100 min), mínimo 75% => pode perder 15h = 900 min = 9 encontros.
const subj = { hours: 60, start: '08:00', end: '09:40' };

test('duração do encontro vem do horário', () => assert.equal(meetingMinutes(subj), 100));

test('uma falta conta os 100 min, não "1 dia"', () => {
  const s = attendanceStats(subj, [{ status: 'ausente' }], { minFreq: 75 });
  assert.equal(s.absentMin, 100);
  assert.equal(s.maxAbsences, 9);
  assert.equal(s.availableAbsences, 8);
  assert.ok(Math.abs(s.projectedFreq - (1 - 100 / 3600) * 100) < 1e-9);
});

test('duração individual do registro sobrescreve o padrão', () => {
  const s = attendanceStats(subj, [{ status: 'ausente', minutes: 50 }], { minFreq: 75 });
  assert.equal(s.absentMin, 50);
});

test('cancelada não conta; justificada só conta se configurado', () => {
  const recs = [{ status: 'cancelada' }, { status: 'justificada' }, { status: 'presente' }];
  assert.equal(attendanceStats(subj, recs, { minFreq: 75 }).lostMin, 0);
  assert.equal(attendanceStats(subj, recs, { minFreq: 75, justifiedCounts: true }).lostMin, 100);
});

test('risco: reprovado ao passar do limite, crítico no limite', () => {
  const nine = Array(9).fill({ status: 'ausente' });
  assert.equal(attendanceStats(subj, nine, { minFreq: 75 }).risk, 'critico');
  const ten = Array(10).fill({ status: 'ausente' });
  assert.equal(attendanceStats(subj, ten, { minFreq: 75 }).risk, 'reprovado');
  assert.equal(attendanceStats(subj, [], { minFreq: 75 }).risk, 'ok');
});

test('regra configurável: 70% => 18h de perda', () => {
  assert.equal(attendanceStats(subj, [], { minFreq: 70 }).maxAbsences, 10);
});

test('notas: ponderada, necessária e simulação', () => {
  const s = { scale: 10, pass: 7, totalWeight: 100 };
  const g = gradeStats(s, [
    { score: 6, max: 10, weight: 30 },
    { score: 8, max: 10, weight: 30 },
  ]);
  assert.ok(Math.abs(g.weighted - 7) < 1e-9);
  assert.equal(g.remainingWeight, 40);
  // pontos = 6*30+8*30 = 420; precisa (700-420)/40 = 7
  assert.ok(Math.abs(g.needed - 7) < 1e-9);
  assert.ok(Math.abs(g.simulate(9) - (420 + 360) / 100) < 1e-9);
  assert.ok(Math.abs(g.simulate(5) - 6.2) < 1e-9);
});

test('notas: valor máximo diferente de 10', () => {
  const g = gradeStats({ scale: 10, pass: 7, totalWeight: 100 }, [{ score: 40, max: 50, weight: 50 }]);
  assert.ok(Math.abs(g.weighted - 8) < 1e-9);
});

test('notas: impossível aprovar', () => {
  const g = gradeStats({ scale: 10, pass: 7, totalWeight: 100 }, [{ score: 1, max: 10, weight: 80 }]);
  assert.equal(g.status, 'impossivel');
});

test('graduação: progresso e horas complementares limitadas à meta', () => {
  const st = degreeStats({ totalHours: 3000, compGoal: 200 },
    [{ status: 'concluida', hours: 60 }, { status: 'cursando', hours: 60 }, { status: 'pendente', hours: 60 }],
    [{ hours: 150 }, { hours: 100 }]);
  assert.equal(st.doneH, 60);
  assert.equal(st.compCounted, 200);
  assert.equal(st.done, 260);
  assert.equal(st.remaining, 2740);
});

test('pré-requisitos', () => {
  const cs = [{ code: 'MAT01', name: 'Cálculo I', status: 'concluida' }, { code: 'MAT02', name: 'Cálculo II', status: 'pendente' }];
  assert.deepEqual(unmetPrereqs({ prereq: 'MAT01, MAT02' }, cs), ['mat02']);
  assert.deepEqual(unmetPrereqs({ prereq: 'cálculo i' }, cs), []);
});
