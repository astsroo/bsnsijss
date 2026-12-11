// Funções puras de cálculo (sem DOM) — usadas pelo app e testadas em Node.

export const toMin = (hhmm) => {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm)) return 0;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** Duração (min) de um encontro padrão da matéria, a partir do horário início/fim. */
export const meetingMinutes = (s) => {
  const d = toMin(s.end) - toMin(s.start);
  return d > 0 ? d : Number(s.classMinutes) || 100;
};

/**
 * Frequência de uma matéria considerando a duração real de cada encontro.
 * subject.hours = carga horária total em horas (1h = 60 min).
 * rules.minFreq = % mínimo de frequência; rules.justifiedCounts = falta justificada conta no limite?
 */
export function attendanceStats(subject, records, rules = {}) {
  const minFreq = rules.minFreq ?? 75;
  const justifiedCounts = rules.justifiedCounts ?? false;
  const totalMin = Math.max(0, Number(subject.hours) || 0) * 60;
  const per = meetingMinutes(subject);
  let present = 0, absent = 0, justified = 0, cancelled = 0;
  let presentMin = 0, absentMin = 0, justifiedMin = 0;
  for (const r of records) {
    const m = Number(r.minutes) > 0 ? Number(r.minutes) : per;
    if (r.status === 'presente') { present++; presentMin += m; }
    else if (r.status === 'ausente') { absent++; absentMin += m; }
    else if (r.status === 'justificada') { justified++; justifiedMin += m; }
    else if (r.status === 'cancelada') { cancelled++; }
  }
  const lostMin = absentMin + (justifiedCounts ? justifiedMin : 0);
  const allowedLossMin = totalMin * (1 - minFreq / 100);
  const remainingLossMin = allowedLossMin - lostMin;
  const availableAbsences = Math.max(0, Math.floor(remainingLossMin / per + 1e-9));
  const maxAbsences = Math.floor(allowedLossMin / per + 1e-9);
  const heldMin = presentMin + absentMin + justifiedMin;
  const currentFreq = heldMin > 0 ? ((heldMin - lostMin) / heldMin) * 100 : 100;
  const projectedFreq = totalMin > 0 ? ((totalMin - lostMin) / totalMin) * 100 : 100;
  let risk = 'ok';
  if (totalMin > 0) {
    if (remainingLossMin < 0) risk = 'reprovado';
    else if (availableAbsences <= 0) risk = 'critico';
    else if (lostMin >= allowedLossMin * 0.75 || availableAbsences <= 1) risk = 'atencao';
  }
  return {
    present, absent, justified, cancelled, presentMin, absentMin, justifiedMin, lostMin,
    totalMin, per, allowedLossMin, maxAbsences, availableAbsences, currentFreq, projectedFreq, risk,
    attendedHours: presentMin / 60, lostHours: lostMin / 60,
  };
}

const norm = (a, scale) => (Number(a.max) > 0 ? (Number(a.score) / Number(a.max)) * scale : 0);

/**
 * Notas de uma matéria. Cada matéria define: scale (nota máxima, padrão 10), pass (média p/ aprovação),
 * totalWeight (soma total dos pesos do semestre, padrão 100). Avaliações sem nota (score vazio) são "futuras".
 */
export function gradeStats(subject, assessments) {
  const scale = Number(subject.scale) || 10;
  const pass = Number(subject.pass) || 7;
  const totalWeight = Number(subject.totalWeight) || 100;
  const done = assessments.filter((a) => a.score !== '' && a.score != null && !isNaN(Number(a.score)));
  const sumW = done.reduce((s, a) => s + (Number(a.weight) || 0), 0);
  const sumPts = done.reduce((s, a) => s + norm(a, scale) * (Number(a.weight) || 0), 0);
  const simple = done.length ? done.reduce((s, a) => s + norm(a, scale), 0) / done.length : null;
  const weighted = sumW > 0 ? sumPts / sumW : null; // média ponderada do que já foi avaliado
  const remainingWeight = Math.max(0, totalWeight - sumW);
  const accumulated = sumPts / totalWeight; // pontos já garantidos na média final
  const needed = remainingWeight > 0 ? (pass * totalWeight - sumPts) / remainingWeight : null;
  const missing = Math.max(0, pass - accumulated);
  const simulate = (x) => (sumPts + Number(x) * remainingWeight) / totalWeight;
  let status = 'sem-dados';
  if (done.length) {
    if (remainingWeight === 0) status = accumulated >= pass ? 'aprovado' : 'abaixo';
    else if (needed <= 0) status = 'aprovado';
    else if (needed > scale) status = 'impossivel';
    else status = 'em-andamento';
  }
  return { scale, pass, totalWeight, count: done.length, simple, weighted, sumW, remainingWeight, accumulated, needed, missing, simulate, status };
}

/** Horas de graduação: obrigatórias/optativas concluídas + horas complementares (limitadas à meta). */
export function degreeStats(settings, courses, compHours) {
  const doneH = courses.filter((c) => c.status === 'concluida').reduce((s, c) => s + (Number(c.hours) || 0), 0);
  const inProgH = courses.filter((c) => c.status === 'cursando').reduce((s, c) => s + (Number(c.hours) || 0), 0);
  const comp = compHours.reduce((s, c) => s + (Number(c.hours) || 0), 0);
  const compGoal = Number(settings.compGoal) || 0;
  const compCounted = compGoal ? Math.min(comp, compGoal) : comp;
  const total = Number(settings.totalHours) || courses.reduce((s, c) => s + (Number(c.hours) || 0), 0) + compGoal;
  const done = doneH + compCounted;
  return { doneH, inProgH, comp, compGoal, compCounted, total, done, remaining: Math.max(0, total - done), pct: total ? Math.min(100, (done / total) * 100) : 0 };
}

/** Pré-requisitos não cumpridos de uma disciplina (lista de nomes/códigos). */
export function unmetPrereqs(course, courses) {
  const reqs = String(course.prereq || '').split(/[,;]/).map((s) => s.trim().toLowerCase()).filter(Boolean);
  const doneSet = courses.filter((c) => c.status === 'concluida');
  return reqs.filter((r) => !doneSet.some((c) => (c.code || '').toLowerCase() === r || (c.name || '').toLowerCase() === r));
}

export const fmt = (n, d = 1) => (n == null || isNaN(n) ? '—' : Number(n).toFixed(d).replace('.', ','));
export const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const money = (n) => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
