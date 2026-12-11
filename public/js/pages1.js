// Dashboard, Matérias (com abas), Frequência e Notas.
import { db, save, uid, esc, mascot, emptyState, toast, formModal, confirmBox, actions, rerender, SUBJECT_COLORS, DAYS_SHORT, DAYS_LONG, statusLabel, safeUrl } from './core.js';
import { fmt, iso, parseISO, pad, meetingMinutes, degreeStats } from './calc.js';
import { today, activeSubjects, subjectById, subjStats, subjGrades, taskStatus, itemsOn, upcomingClasses, fmtDate, relDay, CATS, addDays } from './data.js';

export const ui = { tab: 'geral', attMonth: today().slice(0, 7), attSubject: '', gradeSubject: '', showArchived: false, calMonth: today().slice(0, 7) };

const RISK = {
  ok: ['Em dia', 'ok'], atencao: ['Atenção', 'warn'], critico: ['No limite de faltas', 'bad'], reprovado: ['Risco de reprovação', 'bad'],
};
const riskBadge = (st) => `<span class="badge ${RISK[st.risk][1]}">${RISK[st.risk][0]}</span>`;
const hrs = (min) => fmt(min / 60, 1).replace(',0', '') + 'h';
const barCls = (st) => (st.risk === 'ok' ? 'ok' : st.risk === 'atencao' ? 'warn' : 'bad');
const scheduleText = (s) => ((s.days || []).length ? (s.days || []).map((d) => DAYS_SHORT[d]).join('/') + (s.start ? ` ${s.start}–${s.end || '?'}` : '') : 'Sem horário');

// ============ DASHBOARD ============
// A mascote muda conforme o momento: madrugada, atrasos, tudo em dia, ou o acenar padrão.
function helloMascot(late, open, h) {
  if (h >= 23 || h < 5) return mascot('emotions/envergonhada.png', '', 'Mascote com vergonha, é tarde');
  if (late > 0) return mascot('emotions/surpresa.png', '', 'Mascote surpresa com atividades atrasadas');
  if (open === 0 && db.tasks.length) return `<img class="mascot empty-gif" src="assets/mascot/animations/olhar-coracao.gif" alt="Mascote animada com coração" style="height:150px">`;
  return mascot('emotions/feliz.png', '', 'Mascote sorrindo');
}
export function dashboard() {
  const n = db.settings.name; const now = new Date(); const h = now.getHours();
  const greet = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const subs = activeSubjects();
  const stats = subs.map((s) => ({ s, st: subjStats(s), g: subjGrades(s) }));
  const tasks = db.tasks.map((t) => ({ ...t, st: taskStatus(t) }));
  const open = tasks.filter((t) => t.st !== 'concluida');
  const late = open.filter((t) => t.st === 'atrasada');
  const prio = { alta: 0, media: 1, baixa: 2 };
  const priority = [...open].sort((a, b) => (a.st === 'atrasada' ? -1 : 0) - (b.st === 'atrasada' ? -1 : 0) || prio[a.priority] - prio[b.priority] || (a.due || '9').localeCompare(b.due || '9')).slice(0, 5);
  const pend = open.filter((t) => ['trabalho', 'projeto', 'resenha', 'lista', 'leitura', 'outro'].includes(t.type)).length;
  const exams = [...db.assessments.filter((a) => a.date >= today() && (a.score === '' || a.score == null)).map((a) => ({ t: a.name, date: a.date, sub: (subjectById(a.subjectId) || {}).name })),
    ...open.filter((t) => ['prova', 'seminario', 'apresentacao'].includes(t.type) && t.due >= today()).map((t) => ({ t: t.title, date: t.due, sub: (subjectById(t.subjectId) || {}).name }))].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5);
  const deadlines = open.filter((t) => t.due).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 5);
  const avgFreq = stats.length ? stats.reduce((a, x) => a + x.st.currentFreq, 0) / stats.length : null;
  const gs = stats.filter((x) => x.g.weighted != null);
  const avgGrade = gs.length ? gs.reduce((a, x) => a + x.g.weighted, 0) / gs.length : null;
  const deg = degreeStats(db.settings, db.courses, db.compHours);
  const todays = itemsOn(today()).filter((x) => x.kind === 'aula');
  const events = [...Array(7)].flatMap((_, i) => itemsOn(addDays(today(), i)).filter((x) => x.kind === 'evento').map((x) => ({ ...x, date: addDays(today(), i) }))).slice(0, 5);
  const alerts = stats.filter((x) => x.st.risk !== 'ok' && x.st.totalMin > 0);

  const todayHtml = todays.length ? `<ul class="list">${todays.map((c) => {
    const rec = db.attendance.find((a) => a.subjectId === c.id && a.date === today());
    return `<li><span class="dot" style="background:${c.color}"></span><div class="grow"><b>${esc(c.t)}</b><span class="muted small">${esc(c.time)}${c.end ? '–' + esc(c.end) : ''} ${esc(c.sub)}</span></div>
      <div class="row">${[['presente', '✓', 'Presente'], ['ausente', '✗', 'Ausente'], ['justificada', 'J', 'Falta justificada'], ['cancelada', '⊘', 'Aula cancelada']].map(([k, ic, lb]) => `<button class="btn sm ${rec && rec.status === k ? 'primary' : ''}" data-act="att-quick" data-id="${c.id}" data-status="${k}" title="${lb}" aria-label="${lb} — ${esc(c.t)}">${ic}</button>`).join('')}</div></li>`;
  }).join('')}</ul>` : `<p class="muted">Nenhuma aula hoje.</p>`;

  return `
  <section class="card hello">${helloMascot(late.length, open.length, h)}
    <div><h1>${greet}${n ? ', ' + esc(n) : ''}!</h1><p class="muted">${now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
    <p>${late.length ? `Você tem ${late.length} atividade(s) atrasada(s). Um passo de cada vez!` : open.length ? 'Tudo sob controle — veja o que vem pela frente.' : 'Sem pendências por aqui. Bom trabalho!'}</p>
    <div class="row"><button class="btn primary" data-act="task-add">+ Atividade</button><a class="btn" href="#/materias">Matérias</a><a class="btn" href="#/ferramentas">Pomodoro</a><a class="btn" href="#/calendario">Calendário</a></div></div></section>
  ${alerts.map((x) => `<div class="alert ${x.st.risk === 'atencao' ? '' : 'bad'}">${mascot('states/alerta.png', '', '')}<div><b>${esc(x.s.name)}:</b> ${x.st.risk === 'reprovado' ? 'limite de faltas ultrapassado' : x.st.availableAbsences === 0 ? 'sem faltas disponíveis' : `restam ${x.st.availableAbsences} falta(s) disponíveis`} (frequência projetada ${fmt(x.st.projectedFreq)}%).</div></div>`).join('')}
  <div class="grid g4" style="margin:1rem 0">
    <div class="card stat"><b>${subs.length}</b><span>Matérias ativas</span></div>
    <div class="card stat"><b>${avgFreq == null ? '—' : fmt(avgFreq) + '%'}</b><span>Frequência geral</span></div>
    <div class="card stat"><b>${fmt(avgGrade)}</b><span>Média geral (ponderada)</span></div>
    <div class="card stat"><b>${open.length}</b><span>Tarefas abertas ${late.length ? `· <span style="color:var(--bad)">${late.length} atrasada(s)</span>` : ''}</span></div>
    <div class="card stat"><b>${pend}</b><span>Trabalhos pendentes</span></div>
    <div class="card stat"><b>${fmt(deg.pct, 0)}%</b><span>Graduação concluída</span><div class="bar" style="margin-top:.4rem"><i style="width:${deg.pct}%"></i></div></div>
    <div class="card stat"><b>${deg.comp}h</b><span>Horas complementares${deg.compGoal ? ` de ${deg.compGoal}h` : ''}</span></div>
    <div class="card stat"><b>${deg.remaining}h</b><span>Carga horária restante</span></div>
  </div>
  <div class="grid g2">
    <section class="card"><h2>Aulas de hoje <small>marque a presença</small></h2>${todayHtml}</section>
    <section class="card"><h2>Próximas aulas</h2>${(() => { const u = upcomingClasses(4); return u.length ? `<ul class="list">${u.map((c) => `<li><span class="dot" style="background:${c.color}"></span><div class="grow"><b>${esc(c.t)}</b><span class="muted small">${relDay(c.date)} · ${esc(c.time)} ${esc(c.sub)}</span></div></li>`).join('')}</ul>` : emptyState('states/vazio.png', 'Sem aulas cadastradas', 'Cadastre matérias com dia e horário para ver as próximas aulas.', '<a class="btn primary" href="#/materias">Cadastrar matéria</a>'); })()}</section>
    <section class="card"><h2>Tarefas prioritárias <a class="btn sm ghost" href="#/tarefas">ver todas</a></h2>${priority.length ? `<ul class="list">${priority.map(taskRow).join('')}</ul>` : emptyState('states/concluido.png', 'Nada pendente', 'Nenhuma atividade aberta. Aproveite!', '<button class="btn" data-act="task-add">+ Nova atividade</button>')}</section>
    <section class="card"><h2>Próximas avaliações</h2>${exams.length ? `<ul class="list">${exams.map((e) => `<li><div class="grow"><b>${esc(e.t)}</b><span class="muted small">${esc(e.sub || '')}</span></div><span class="badge">${fmtDate(e.date)} · ${relDay(e.date)}</span></li>`).join('')}</ul>` : '<p class="muted">Nenhuma avaliação futura cadastrada.</p>'}</section>
    <section class="card"><h2>Próximos prazos</h2>${deadlines.length ? `<ul class="list">${deadlines.map((t) => `<li><div class="grow"><b>${esc(t.title)}</b><span class="muted small">${esc((subjectById(t.subjectId) || {}).name || '')}</span></div><span class="badge ${t.st === 'atrasada' ? 'bad' : ''}">${fmtDate(t.due)} · ${relDay(t.due)}</span></li>`).join('')}</ul>` : '<p class="muted">Sem prazos.</p>'}</section>
    <section class="card"><h2>Próximos compromissos</h2>${events.length ? `<ul class="list">${events.map((e) => `<li><span class="dot" style="background:${e.color}"></span><div class="grow"><b>${esc(e.t)}</b><span class="muted small">${relDay(e.date)} ${esc(e.time)}</span></div></li>`).join('')}</ul>` : '<p class="muted">Nenhum compromisso nos próximos 7 dias.</p>'}<button class="btn sm" data-act="event-add">+ Compromisso</button></section>
    <section class="card"><h2>Notas por matéria</h2>${stats.length ? `<ul class="list">${stats.map((x) => `<li><span class="dot" style="background:${x.s.color}"></span><div class="grow"><b>${esc(x.s.name)}</b><span class="muted small">frequência ${fmt(x.st.currentFreq, 0)}%</span></div><b>${fmt(x.g.weighted)}</b></li>`).join('')}</ul>` : '<p class="muted">Cadastre matérias para acompanhar notas.</p>'}</section>
    <section class="card"><h2>Calendário <a class="btn sm ghost" href="#/calendario">abrir</a></h2>${miniCalendar()}</section>
  </div>
  <section class="card" style="margin-top:1rem"><h2>Atalhos</h2><div class="row"><a class="btn" href="#/frequencia">Frequência</a><a class="btn" href="#/notas">Notas</a><a class="btn" href="#/anotacoes">Anotações</a><a class="btn" href="#/graduacao">Minha graduação</a><a class="btn" href="#/atalhos">SIGAA e portais</a><a class="btn" href="#/ferramentas">Ferramentas</a></div></section>`;
}

export const taskRow = (t) => `<li><input type="checkbox" data-act="task-toggle" data-id="${t.id}" ${t.status === 'concluida' ? 'checked' : ''} aria-label="Concluir ${esc(t.title)}"><div class="grow"><b style="${t.status === 'concluida' ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(t.title)}</b><span class="muted small">${esc((subjectById(t.subjectId) || {}).name || 'Sem matéria')}${t.due ? ' · ' + fmtDate(t.due) : ''}</span></div><span class="badge ${t.st === 'atrasada' ? 'bad' : t.priority === 'alta' ? 'warn' : ''}">${t.st === 'atrasada' ? 'Atrasada' : esc(t.priority)}</span></li>`;

function miniCalendar() {
  const [y, m] = today().split('-').map(Number); const first = new Date(y, m - 1, 1); const dim = new Date(y, m, 0).getDate();
  let cells = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d) => `<div class="h">${d}</div>`).join('');
  for (let i = 0; i < first.getDay(); i++) cells += '<div class="d out"></div>';
  for (let d = 1; d <= dim; d++) {
    const date = `${y}-${pad(m)}-${pad(d)}`; const it = itemsOn(date).filter((x) => x.kind !== 'aula');
    cells += `<div class="d ${date === today() ? 'today' : ''}" data-act="cal-go-day" data-date="${date}"><span class="n">${d}</span><div class="pips">${[...new Set(it.map((x) => x.color))].slice(0, 3).map((c) => `<i style="background:${c}"></i>`).join('')}</div></div>`;
  }
  return `<p class="small muted">${first.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</p><div class="cal mini">${cells}</div>`;
}

// ============ MATÉRIAS ============
const subjectFields = [
  { k: 'name', label: 'Nome da matéria', required: true, maxlength: 80, full: true },
  { k: 'code', label: 'Código', maxlength: 20 }, { k: 'teacher', label: 'Professor(a)', maxlength: 80 },
  { k: 'hours', label: 'Carga horária (horas)', type: 'number', required: true, min: 1, max: 1000, hint: 'Usada para calcular o limite de faltas.' },
  { k: 'semester', label: 'Semestre', ph: '2026.2', maxlength: 12 },
  { k: 'days', label: 'Dias da semana', type: 'days', full: true },
  { k: 'start', label: 'Início', type: 'time' }, { k: 'end', label: 'Fim', type: 'time', hint: 'A duração do encontro (ex.: 2 aulas de 50 min = 100 min) vem daqui.' },
  { k: 'room', label: 'Sala', maxlength: 30 }, { k: 'color', label: 'Cor', type: 'color' },
  { k: 'pass', label: 'Média p/ aprovação (opcional)', type: 'number', min: 0, step: 'any', hint: 'Vazio = padrão das configurações.' },
  { k: 'scale', label: 'Nota máxima (opcional)', type: 'number', min: 1, step: 'any' },
  { k: 'totalWeight', label: 'Soma total dos pesos (opcional)', type: 'number', min: 1, step: 'any', hint: 'Padrão 100.' },
  { k: 'syllabus', label: 'Ementa', type: 'textarea', full: true }, { k: 'plan', label: 'Plano de ensino', type: 'textarea', full: true },
  { k: 'notes', label: 'Observações', type: 'textarea', full: true },
];
actions['subject-add'] = () => subjectForm();
actions['subject-edit'] = (el) => subjectForm(subjectById(el.dataset.id));
function subjectForm(s) {
  formModal({
    title: s ? 'Editar matéria' : 'Nova matéria', fields: subjectFields,
    values: s || { color: SUBJECT_COLORS[db.subjects.length % SUBJECT_COLORS.length], semester: db.settings.semesterNow, days: [] },
    onSave: (v) => {
      if (v.end && v.start && v.end <= v.start) return 'O horário de fim precisa ser depois do início.';
      if (db.subjects.some((x) => x.id !== (s && s.id) && x.name.toLowerCase() === v.name.toLowerCase() && x.semester === v.semester)) return 'Já existe uma matéria com esse nome neste semestre.';
      if (s) Object.assign(s, v); else db.subjects.push({ id: uid(), archived: false, ...v });
      save(); toast(s ? 'Matéria atualizada.' : 'Matéria criada.'); rerender();
    },
  });
}
actions['subject-archive'] = (el) => { const s = subjectById(el.dataset.id); s.archived = !s.archived; save(); toast(s.archived ? 'Matéria arquivada.' : 'Matéria restaurada.'); location.hash = '#/materias'; rerender(); };
actions['subject-del'] = async (el) => {
  const s = subjectById(el.dataset.id);
  if (!(await confirmBox(`Excluir "${s.name}" e tudo ligado a ela (frequência, notas, atividades)? Isso não pode ser desfeito.`))) return;
  db.subjects = db.subjects.filter((x) => x.id !== s.id);
  db.attendance = db.attendance.filter((x) => x.subjectId !== s.id); db.assessments = db.assessments.filter((x) => x.subjectId !== s.id);
  db.tasks = db.tasks.filter((x) => x.subjectId !== s.id); db.notes = db.notes.filter((x) => x.subjectId !== s.id); db.links = db.links.filter((x) => x.subjectId !== s.id);
  save(); toast('Matéria excluída.'); location.hash = '#/materias'; rerender();
};
actions['show-archived'] = (el) => { ui.showArchived = el.checked; rerender(); };

export function subjectsPage() {
  const list = db.subjects.filter((s) => !!s.archived === ui.showArchived);
  return `<div class="page-head"><h1>Matérias</h1><div class="row"><label class="inline small"><input type="checkbox" data-act="show-archived" ${ui.showArchived ? 'checked' : ''}> Ver arquivadas</label><button class="btn primary" data-act="subject-add">+ Nova matéria</button></div></div>
  ${list.length ? `<div class="grid g3">${list.map((s) => { const st = subjStats(s), g = subjGrades(s); return `<a class="card" style="text-decoration:none;color:inherit;border-top:4px solid ${esc(s.color)}" href="#/materias/${s.id}"><h3>${esc(s.name)} ${riskBadge(st)}</h3><p class="muted small">${esc(s.code || '')} ${s.teacher ? '· ' + esc(s.teacher) : ''}<br>${esc(scheduleText(s))} ${s.room ? '· sala ' + esc(s.room) : ''}</p><div class="kpi-row small"><span>Freq. <b>${fmt(st.currentFreq, 0)}%</b></span><span>Média <b>${fmt(g.weighted)}</b></span><span>${s.hours}h</span></div></a>`; }).join('')}</div>`
    : emptyState('states/vazio.png', ui.showArchived ? 'Nenhuma matéria arquivada' : 'Nenhuma matéria cadastrada', 'Comece cadastrando as disciplinas do semestre.', ui.showArchived ? '' : '<button class="btn primary" data-act="subject-add">+ Cadastrar primeira matéria</button>')}`;
}

const TABS = [['geral', 'Informações gerais'], ['frequencia', 'Frequência'], ['avaliacoes', 'Avaliações'], ['notas', 'Notas'], ['atividades', 'Atividades'], ['anotacoes', 'Anotações'], ['arquivos', 'Arquivos']];
actions['tab'] = (el) => { ui.tab = el.dataset.tab; rerender(); };

export function subjectDetail(id) {
  const s = subjectById(id);
  if (!s) return emptyState('states/erro.png', 'Matéria não encontrada', 'Ela pode ter sido excluída.', '<a class="btn primary" href="#/materias">Voltar</a>');
  const st = subjStats(s);
  let body = '';
  if (ui.tab === 'geral') body = `<div class="grid g2"><div class="card"><h3>Dados</h3><ul class="list">
      ${[['Código', s.code], ['Professor(a)', s.teacher], ['Carga horária', s.hours + ' h'], ['Semestre', s.semester], ['Horário', scheduleText(s)], ['Duração do encontro', meetingMinutes(s) + ' min'], ['Sala', s.room]].map(([k, v]) => `<li><span class="muted" style="width:9rem">${k}</span><b class="grow">${esc(v || '—')}</b></li>`).join('')}</ul></div>
    <div class="card"><h3>Resumo</h3><p>Frequência: <b>${fmt(st.currentFreq)}%</b> ${riskBadge(st)}</p><p>Média ponderada: <b>${fmt(subjGrades(s).weighted)}</b></p></div>
    <div class="card"><h3>Ementa</h3><p style="white-space:pre-wrap">${esc(s.syllabus || 'Não informada.')}</p></div>
    <div class="card"><h3>Plano de ensino</h3><p style="white-space:pre-wrap">${esc(s.plan || 'Não informado.')}</p></div>
    <div class="card" style="grid-column:1/-1"><h3>Observações</h3><p style="white-space:pre-wrap">${esc(s.notes || '—')}</p></div></div>`;
  else if (ui.tab === 'frequencia') body = attendanceBlock(s);
  else if (ui.tab === 'avaliacoes') body = assessmentsBlock(s);
  else if (ui.tab === 'notas') body = gradesBlock(s);
  else if (ui.tab === 'atividades') { const ts = db.tasks.filter((t) => t.subjectId === s.id).map((t) => ({ ...t, st: taskStatus(t) })); body = `<div class="card"><h3>Atividades <button class="btn sm primary" data-act="task-add" data-subject="${s.id}">+ Atividade</button></h3>${ts.length ? `<ul class="list">${ts.map(taskRow).join('')}</ul>` : emptyState('states/organizando.png', 'Sem atividades', 'Nenhuma atividade para esta matéria.')}</div>`; }
  else if (ui.tab === 'anotacoes') { const ns = db.notes.filter((n) => n.subjectId === s.id); body = `<div class="card"><h3>Anotações <button class="btn sm primary" data-act="note-add" data-subject="${s.id}">+ Anotação</button></h3>${ns.length ? `<ul class="list">${ns.map((n) => `<li><div class="grow"><b>${esc(n.title)}</b><span class="muted small">${esc(n.body.slice(0, 100))}</span></div><button class="btn sm" data-act="note-edit" data-id="${n.id}">Abrir</button></li>`).join('')}</ul>` : emptyState('academic/escrevendo.png', 'Sem anotações', 'Registre o que for importante das aulas.')}</div>`; }
  else if (ui.tab === 'arquivos') { const ls = db.links.filter((l) => l.subjectId === s.id); body = `<div class="card"><h3>Arquivos e links <button class="btn sm primary" data-act="link-add" data-subject="${s.id}">+ Adicionar link</button></h3><p class="muted small">Nesta versão beta os arquivos ficam em links (Drive, OneDrive, SIGAA…). Envio de arquivos fica para a próxima versão.</p>${ls.length ? `<ul class="list">${ls.map((l) => `<li><div class="grow"><b>${esc(l.title)}</b><a class="small" href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener noreferrer">${esc(l.url)}</a></div><button class="btn sm" data-act="link-del" data-id="${l.id}">Remover</button></li>`).join('')}</ul>` : '<p class="muted">Nenhum link.</p>'}</div>`; }
  return `<div class="page-head"><div><a class="small" href="#/materias">← Matérias</a><h1><span class="dot" style="background:${esc(s.color)}"></span> ${esc(s.name)} ${s.archived ? '<span class="badge">Arquivada</span>' : ''}</h1></div>
    <div class="row"><button class="btn" data-act="subject-edit" data-id="${s.id}">Editar</button><button class="btn" data-act="subject-archive" data-id="${s.id}">${s.archived ? 'Restaurar' : 'Arquivar'}</button><button class="btn danger" data-act="subject-del" data-id="${s.id}">Excluir</button></div></div>
    <div class="tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" aria-selected="${ui.tab === k}" class="${ui.tab === k ? 'on' : ''}" data-act="tab" data-tab="${k}">${l}</button>`).join('')}</div>${body}`;
}
actions['link-add'] = (el) => formModal({ title: 'Novo link', fields: [{ k: 'title', label: 'Título', required: true, maxlength: 80, full: true }, { k: 'url', label: 'Endereço (https://…)', required: true, full: true }], wide: false, onSave: (v) => { if (!safeUrl(v.url)) return 'Use um endereço que comece com http:// ou https://.'; db.links.push({ id: uid(), subjectId: el.dataset.subject, title: v.title, url: safeUrl(v.url) }); save(); rerender(); } });
actions['link-del'] = (el) => { db.links = db.links.filter((l) => l.id !== el.dataset.id); save(); rerender(); };

// ============ FREQUÊNCIA ============
function attendanceBlock(s) {
  const st = subjStats(s);
  const recs = db.attendance.filter((a) => a.subjectId === s.id).sort((a, b) => b.date.localeCompare(a.date));
  const byDate = Object.fromEntries(recs.map((r) => [r.date, r]));
  const [y, m] = ui.attMonth.split('-').map(Number); const first = new Date(y, m - 1, 1); const dim = new Date(y, m, 0).getDate();
  let cells = DAYS_SHORT.map((d) => `<div class="h">${d}</div>`).join('') + '<div></div>'.repeat(first.getDay());
  for (let d = 1; d <= dim; d++) { const date = `${y}-${pad(m)}-${pad(d)}`; const r = byDate[date]; cells += `<div class="att-day ${r ? r.status : ''}" data-act="att-add" data-id="${s.id}" data-date="${date}" title="${r ? r.status : 'Registrar'}" role="button" tabindex="0">${d}</div>`; }
  const pct = st.allowedLossMin > 0 ? Math.min(100, (st.lostMin / st.allowedLossMin) * 100) : 0;
  const msg = st.risk === 'reprovado' ? 'Você ultrapassou o limite de faltas desta matéria.' : st.risk === 'critico' ? 'Você não tem mais faltas disponíveis. Cada ausência agora reprova por frequência.' : st.risk === 'atencao' ? `Atenção: ${st.availableAbsences} falta(s) disponível(is).` : '';
  return `${msg ? `<div class="alert ${st.risk === 'atencao' ? '' : 'bad'}">${mascot(st.risk === 'atencao' ? 'states/alerta.png' : 'emotions/irritada.png')}<div>${msg}</div></div>` : ''}
  <div class="grid g4"><div class="card stat"><b>${st.present}</b><span>Presenças</span></div><div class="card stat"><b>${st.absent}${st.justified ? ` <small class="muted">+${st.justified} just.</small>` : ''}</b><span>Faltas</span></div>
  <div class="card stat"><b>${fmt(st.currentFreq)}%</b><span>Frequência atual</span></div><div class="card stat"><b>${fmt(st.projectedFreq)}%</b><span>Projetada no semestre</span></div>
  <div class="card stat"><b>${hrs(st.presentMin)}</b><span>Carga horária frequentada</span></div><div class="card stat"><b>${hrs(st.lostMin)}</b><span>Carga horária perdida</span></div>
  <div class="card stat"><b>${st.maxAbsences}</b><span>Limite de faltas (encontros de ${st.per} min)</span></div><div class="card stat"><b>${st.availableAbsences}</b><span>Faltas disponíveis ${riskBadge(st)}</span></div></div>
  <div class="card" style="margin-top:1rem"><p class="small muted">Limite usado: ${hrs(st.lostMin)} de ${hrs(st.allowedLossMin)} permitidas (mínimo ${db.settings.minFreq}% de ${s.hours}h)</p><div class="bar ${barCls(st)}"><i style="width:${pct}%"></i></div></div>
  <div class="grid g2" style="margin-top:1rem"><section class="card"><h3>Calendário de frequência
    <span class="row"><button class="btn sm" data-act="att-month" data-d="-1" aria-label="Mês anterior">‹</button><span class="small">${first.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</span><button class="btn sm" data-act="att-month" data-d="1" aria-label="Próximo mês">›</button></span></h3>
    <div class="cal">${cells}</div><div class="legend"><span><i class="swatch" style="background:#cfe8d4"></i>Presente</span><span><i class="swatch" style="background:#f1c3be"></i>Ausente</span><span><i class="swatch" style="background:#fbe3b5"></i>Justificada</span><span><i class="swatch" style="background:#dcd6e8"></i>Cancelada</span></div></section>
  <section class="card"><h3>Histórico <button class="btn sm primary" data-act="att-add" data-id="${s.id}" data-date="${today()}">+ Registrar aula</button></h3>
    ${recs.length ? `<ul class="list" style="max-height:340px;overflow:auto">${recs.map((r) => `<li><div class="grow"><b>${fmtDate(r.date, { day: '2-digit', month: 'short', year: 'numeric' })}</b><span class="muted small">${{ presente: 'Presente', ausente: 'Ausente', justificada: 'Falta justificada', cancelada: 'Aula cancelada' }[r.status]}${r.status !== 'cancelada' ? ` · ${r.minutes || st.per} min` : ''}${r.note ? ' · ' + esc(r.note) : ''}</span></div><button class="btn sm" data-act="att-add" data-id="${s.id}" data-date="${r.date}">Editar</button><button class="btn sm" data-act="att-del" data-id="${r.id}" aria-label="Excluir registro">✕</button></li>`).join('')}</ul>` : emptyState('academic/calendario.png', 'Nenhum registro ainda', 'Registre presenças e faltas para acompanhar o limite.')}</section></div>`;
}
actions['att-month'] = (el) => { const [y, m] = ui.attMonth.split('-').map(Number); const d = new Date(y, m - 1 + Number(el.dataset.d), 1); ui.attMonth = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; rerender(); };
actions['att-add'] = (el) => {
  const s = subjectById(el.dataset.id); const date = el.dataset.date || today(); const ex = db.attendance.find((a) => a.subjectId === s.id && a.date === date);
  formModal({
    title: `${ex ? 'Editar' : 'Registrar'} aula — ${s.name}`, wide: false, submitLabel: 'Salvar',
    fields: [{ k: 'date', label: 'Data', type: 'date', required: true },
      { k: 'status', label: 'Situação', type: 'select', options: [['presente', 'Presente'], ['ausente', 'Ausente'], ['justificada', 'Falta justificada'], ['cancelada', 'Aula cancelada']] },
      { k: 'minutes', label: 'Duração do encontro (min)', type: 'number', min: 0, max: 600, hint: `Vazio = ${meetingMinutes(s)} min (horário da matéria). Ex.: 2 aulas de 50 min = 100.` },
      { k: 'note', label: 'Observação', maxlength: 120 }],
    values: ex || { date, status: 'presente', minutes: '' },
    onSave: (v) => {
      const dup = db.attendance.find((a) => a.subjectId === s.id && a.date === v.date);
      if (dup) Object.assign(dup, v); else db.attendance.push({ id: uid(), subjectId: s.id, ...v });
      save(); rerender(); toast(dup ? 'Registro atualizado.' : 'Frequência registrada.', 'ok', v.status === 'presente' ? 'emotions/feliz.png' : undefined);
    },
  });
};
actions['att-del'] = async (el) => { if (await confirmBox('Excluir este registro de frequência?')) { db.attendance = db.attendance.filter((a) => a.id !== el.dataset.id); save(); rerender(); } };
actions['att-quick'] = (el) => {
  const id = el.dataset.id; const status = el.dataset.status; const ex = db.attendance.find((a) => a.subjectId === id && a.date === today());
  if (ex && ex.status === status) db.attendance = db.attendance.filter((a) => a !== ex); else if (ex) ex.status = status; else db.attendance.push({ id: uid(), subjectId: id, date: today(), status, minutes: '', note: '' });
  save(); rerender();
};

export function attendancePage() {
  const subs = activeSubjects();
  if (!subs.length) return `<div class="page-head"><h1>Frequência</h1></div>${emptyState('states/vazio.png', 'Sem matérias', 'Cadastre matérias para controlar a frequência.', '<a class="btn primary" href="#/materias">Ir para Matérias</a>')}`;
  if (!subs.some((s) => s.id === ui.attSubject)) ui.attSubject = subs[0].id;
  const s = subjectById(ui.attSubject);
  return `<div class="page-head"><h1>Frequência</h1><div class="row"><span class="muted small">Mínimo ${db.settings.minFreq}% · alterável em Configurações</span></div></div>
  <div class="tablewrap card" style="margin-bottom:1rem"><table><thead><tr><th>Matéria</th><th>Freq.</th><th>Faltas</th><th>Perdido</th><th>Disponíveis</th><th>Situação</th></tr></thead><tbody>
  ${subs.map((x) => { const st = subjStats(x); return `<tr><td><span class="dot" style="background:${esc(x.color)}"></span> ${esc(x.name)}</td><td>${fmt(st.currentFreq)}%</td><td>${st.absent + (db.settings.justifiedCounts ? st.justified : 0)}</td><td>${hrs(st.lostMin)}</td><td>${st.availableAbsences}/${st.maxAbsences}</td><td>${riskBadge(st)}</td></tr>`; }).join('')}</tbody></table></div>
  <div class="filters"><select data-act="att-subject" aria-label="Matéria">${subs.map((x) => `<option value="${x.id}" ${x.id === s.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>${attendanceBlock(s)}`;
}
actions['att-subject'] = (el) => { ui.attSubject = el.value; rerender(); };

// ============ AVALIAÇÕES / NOTAS ============
const assessFields = (s) => [
  { k: 'name', label: 'Nome da avaliação', required: true, maxlength: 80, full: true },
  { k: 'score', label: 'Nota obtida', type: 'number', min: 0, step: 'any', hint: 'Deixe vazio se ainda não foi realizada.' },
  { k: 'max', label: 'Valor máximo', type: 'number', required: true, min: 0.01, step: 'any', def: 10 },
  { k: 'weight', label: 'Peso', type: 'number', required: true, min: 0.01, step: 'any', hint: `Soma total dos pesos: ${s.totalWeight || 100}.` },
  { k: 'date', label: 'Data', type: 'date' },
];
actions['assess-add'] = (el) => assessForm(subjectById(el.dataset.subject), null);
actions['assess-edit'] = (el) => { const a = db.assessments.find((x) => x.id === el.dataset.id); assessForm(subjectById(a.subjectId), a); };
function assessForm(s, a) {
  formModal({
    title: a ? 'Editar avaliação' : 'Nova avaliação', fields: assessFields(s), values: a || { max: 10 }, wide: false,
    onSave: (v) => {
      if (v.score !== '' && v.score > v.max) return 'A nota obtida não pode ser maior que o valor máximo.';
      if (a) Object.assign(a, v); else db.assessments.push({ id: uid(), subjectId: s.id, ...v });
      save(); rerender();
    },
  });
}
actions['assess-del'] = async (el) => { if (await confirmBox('Excluir esta avaliação?')) { db.assessments = db.assessments.filter((x) => x.id !== el.dataset.id); save(); rerender(); } };

function assessmentsBlock(s) {
  const as = db.assessments.filter((a) => a.subjectId === s.id).sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
  return `<div class="card"><h3>Avaliações <button class="btn sm primary" data-act="assess-add" data-subject="${s.id}">+ Avaliação</button></h3>
  ${as.length ? `<div class="tablewrap"><table><thead><tr><th>Nome</th><th>Nota</th><th>Peso</th><th>Data</th><th></th></tr></thead><tbody>${as.map((a) => `<tr><td>${esc(a.name)}</td><td>${a.score === '' || a.score == null ? '<span class="badge">a realizar</span>' : `${fmt(a.score, 2)} / ${fmt(a.max, 0)}`}</td><td>${fmt(a.weight, 0)}</td><td>${a.date ? fmtDate(a.date) : '—'}</td><td class="row"><button class="btn sm" data-act="assess-edit" data-id="${a.id}">Editar</button><button class="btn sm" data-act="assess-del" data-id="${a.id}" aria-label="Excluir">✕</button></td></tr>`).join('')}</tbody></table></div>` : emptyState('academic/escrevendo.png', 'Sem avaliações', 'Cadastre provas e trabalhos com peso para calcular a média.')}</div>`;
}

function gradesBlock(s) {
  const g = subjGrades(s);
  const stBadge = { 'sem-dados': ['Sem notas', ''], aprovado: ['Aprovação garantida', 'ok'], 'em-andamento': ['Em andamento', 'warn'], impossivel: ['Aprovação matematicamente difícil', 'bad'], abaixo: ['Abaixo da média', 'bad'] }[g.status];
  return `<div class="grid g4"><div class="card stat"><b>${fmt(g.weighted, 2)}</b><span>Média ponderada (avaliado)</span></div><div class="card stat"><b>${fmt(g.simple, 2)}</b><span>Média simples</span></div>
  <div class="card stat"><b>${fmt(g.accumulated, 2)}</b><span>Pontos já garantidos na média final</span></div><div class="card stat"><b>${fmt(g.sumW, 0)}/${fmt(g.totalWeight, 0)}</b><span>Peso avaliado</span></div>
  <div class="card stat"><b>${g.needed == null ? '—' : g.needed <= 0 ? '0' : fmt(g.needed, 2)}</b><span>Nota necessária no peso restante (${fmt(g.remainingWeight, 0)})</span></div><div class="card stat"><b>${fmt(g.missing, 2)}</b><span>Falta para a média ${fmt(g.pass, 1)}</span></div></div>
  <div class="card" style="margin-top:1rem"><h3>Situação <span class="badge ${stBadge[1]}">${stBadge[0]}</span></h3>
  ${g.remainingWeight > 0 ? `<p>Simulação: se você tirar essa nota em <b>todo o peso restante</b> (${fmt(g.remainingWeight, 0)}), sua média final será:</p>
    <div class="sim">${[5, 7, 9].map((x) => `<span class="btn">${x} → <b>${fmt(g.simulate(x), 2)}</b> ${g.simulate(x) >= g.pass ? '✓' : ''}</span>`).join('')}</div>
    <div class="row" style="margin-top:.75rem"><label for="sim-${s.id}">Outra nota:</label><input id="sim-${s.id}" type="number" step="any" min="0" max="${g.scale}" style="width:6rem" data-sim="${s.id}" placeholder="ex. 6,5"><b id="simout-${s.id}">—</b></div>` : '<p class="muted">Todo o peso já foi avaliado.</p>'}
  <p class="small muted" style="margin-top:.75rem">Cada matéria tem seus critérios (média ${g.pass}, nota máxima ${g.scale}, pesos somando ${g.totalWeight}) — edite em “Editar matéria”.</p></div>`;
}
export function simInput(el) {
  const s = subjectById(el.dataset.sim); const out = document.getElementById('simout-' + s.id); const v = Number(String(el.value).replace(',', '.'));
  out.textContent = el.value === '' || isNaN(v) ? '—' : `média final ${fmt(subjGrades(s).simulate(v), 2)}`;
}

export function gradesPage() {
  const subs = activeSubjects();
  if (!subs.length) return `<div class="page-head"><h1>Notas</h1></div>${emptyState('states/vazio.png', 'Sem matérias', 'Cadastre matérias para lançar notas.', '<a class="btn primary" href="#/materias">Ir para Matérias</a>')}`;
  if (!subs.some((s) => s.id === ui.gradeSubject)) ui.gradeSubject = subs[0].id;
  const s = subjectById(ui.gradeSubject);
  return `<div class="page-head"><h1>Notas</h1></div>
  <div class="tablewrap card" style="margin-bottom:1rem"><table><thead><tr><th>Matéria</th><th>Média pond.</th><th>Peso avaliado</th><th>Necessária</th><th>Situação</th></tr></thead><tbody>${subs.map((x) => { const g = subjGrades(x); return `<tr><td><span class="dot" style="background:${esc(x.color)}"></span> ${esc(x.name)}</td><td>${fmt(g.weighted, 2)}</td><td>${fmt(g.sumW, 0)}/${fmt(g.totalWeight, 0)}</td><td>${g.needed == null ? '—' : g.needed <= 0 ? '0' : fmt(g.needed, 2)}</td><td><span class="badge ${{ aprovado: 'ok', 'em-andamento': 'warn', impossivel: 'bad', abaixo: 'bad' }[g.status] || ''}">${{ 'sem-dados': 'Sem notas', aprovado: 'Aprovado', 'em-andamento': 'Em andamento', impossivel: 'Difícil', abaixo: 'Abaixo' }[g.status]}</span></td></tr>`; }).join('')}</tbody></table></div>
  <div class="filters"><select data-act="grade-subject" aria-label="Matéria">${subs.map((x) => `<option value="${x.id}" ${x.id === s.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
  ${assessmentsBlock(s)}<div style="margin-top:1rem">${gradesBlock(s)}</div>`;
}
actions['grade-subject'] = (el) => { ui.gradeSubject = el.value; rerender(); };
