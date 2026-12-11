// Consultas derivadas sobre os dados (matérias, frequência, eventos do calendário).
import { db } from './core.js';
import { attendanceStats, gradeStats, iso, parseISO, toMin } from './calc.js';

export const today = () => iso(new Date());
export const activeSubjects = () => db.subjects.filter((s) => !s.archived);
export const subjectById = (id) => db.subjects.find((s) => s.id === id);
export const rules = () => ({ minFreq: Number(db.settings.minFreq) || 75, justifiedCounts: !!db.settings.justifiedCounts });
export const subjStats = (s) => attendanceStats(s, db.attendance.filter((a) => a.subjectId === s.id), rules());
export const subjGrades = (s) => gradeStats({ pass: db.settings.pass, scale: db.settings.scale, ...cleanRule(s) }, db.assessments.filter((a) => a.subjectId === s.id));
function cleanRule(s) { const o = {}; for (const k of ['pass', 'scale', 'totalWeight']) if (s[k] !== '' && s[k] != null) o[k] = s[k]; return o; }

export const taskStatus = (t) => (t.status !== 'concluida' && t.due && t.due < today() ? 'atrasada' : t.status);

export const CATS = {
  aula: ['Aula', '#c4506f'], prova: ['Prova', '#c0463f'], trabalho: ['Trabalho', '#c98a3d'], entrega: ['Entrega', '#7a5c8e'],
  seminario: ['Seminário', '#4f7f8c'], compromisso: ['Compromisso', '#5a6fa8'], evento: ['Evento acadêmico', '#5f8a5a'], data: ['Data importante', '#a0524a'],
};
const taskCat = (t) => ({ prova: 'prova', seminario: 'seminario', apresentacao: 'seminario', trabalho: 'trabalho', projeto: 'trabalho', resenha: 'trabalho', lista: 'entrega', leitura: 'entrega' }[t.type] || 'entrega');

/** Tudo que acontece em uma data (YYYY-MM-DD) para o calendário/dashboard. */
export function itemsOn(date) {
  const d = parseISO(date); const wd = d.getDay(); const out = [];
  for (const s of activeSubjects()) {
    if ((s.days || []).includes(wd)) out.push({ t: s.name, time: s.start || '', end: s.end || '', cat: 'aula', color: s.color, kind: 'aula', id: s.id, sub: s.room ? 'Sala ' + s.room : '' });
  }
  for (const a of db.assessments) if (a.date === date) { const s = subjectById(a.subjectId); out.push({ t: a.name, time: '', cat: 'prova', color: CATS.prova[1], kind: 'avaliacao', id: a.id, sub: s ? s.name : '' }); }
  for (const t of db.tasks) if (t.due === date && t.status !== 'concluida') { const s = subjectById(t.subjectId); const c = taskCat(t); out.push({ t: t.title, time: '', cat: c, color: CATS[c][1], kind: 'tarefa', id: t.id, sub: s ? s.name : '' }); }
  for (const e of db.events) if (e.date === date) out.push({ t: e.title, time: e.start || '', end: e.end || '', cat: e.cat, color: (CATS[e.cat] || CATS.evento)[1], kind: 'evento', id: e.id, sub: e.notes || '' });
  return out.sort((a, b) => toMin(a.time) - toMin(b.time) || a.t.localeCompare(b.t));
}
export const addDays = (date, n) => { const d = parseISO(date); d.setDate(d.getDate() + n); return iso(d); };

/** Próximas aulas a partir de agora (até `limit`). */
export function upcomingClasses(limit = 4) {
  const out = []; const now = new Date(); const nowMin = now.getHours() * 60 + now.getMinutes();
  for (let i = 0; i < 8 && out.length < limit; i++) {
    const date = addDays(today(), i);
    for (const it of itemsOn(date).filter((x) => x.kind === 'aula')) if (i > 0 || toMin(it.end || it.time) >= nowMin) out.push({ ...it, date });
  }
  return out.slice(0, limit);
}
export const fmtDate = (s, opts = { day: '2-digit', month: 'short' }) => (s ? parseISO(s).toLocaleDateString('pt-BR', opts) : '');
export const relDay = (s) => {
  const diff = Math.round((parseISO(s) - parseISO(today())) / 86400000);
  return diff === 0 ? 'hoje' : diff === 1 ? 'amanhã' : diff === -1 ? 'ontem' : diff < 0 ? `${-diff} dias atrás` : `em ${diff} dias`;
};
