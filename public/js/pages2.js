// Tarefas, Calendário, Anotações, Graduação, Atalhos, Ferramentas e Configurações.
import { db, save, uid, esc, mascot, emptyState, toast, formModal, confirmBox, closeModal, actions, rerender, replaceDb, statusLabel, DAYS_SHORT, DAYS_LONG, safeUrl, applyTheme, $, $$ } from './core.js';
import { fmt, iso, parseISO, pad, money, degreeStats, unmetPrereqs, attendanceStats, toMin } from './calc.js';
import { today, activeSubjects, subjectById, taskStatus, itemsOn, fmtDate, relDay, CATS, addDays } from './data.js';
import { ui, taskRow } from './pages1.js';

export const inputHandlers = {};
const subjOptions = (none = 'Sem matéria') => [['', none], ...activeSubjects().map((s) => [s.id, s.name])];

// ============ TAREFAS ============
const TYPES = [['trabalho', 'Trabalho'], ['lista', 'Lista'], ['prova', 'Prova'], ['seminario', 'Seminário'], ['resenha', 'Resenha'], ['projeto', 'Projeto'], ['leitura', 'Leitura'], ['apresentacao', 'Apresentação'], ['outro', 'Outra (personalizada)']];
const tf = { subject: '', due: '', priority: '', status: '' };
actions['task-add'] = (el) => taskForm(null, el && el.dataset.subject);
actions['task-edit'] = (el) => taskForm(db.tasks.find((t) => t.id === el.dataset.id));
function taskForm(t, subjectId) {
  formModal({
    title: t ? 'Editar atividade' : 'Nova atividade', submitLabel: 'Salvar',
    fields: [{ k: 'title', label: 'Título', required: true, maxlength: 100, full: true }, { k: 'desc', label: 'Descrição', type: 'textarea', full: true },
      { k: 'subjectId', label: 'Matéria', type: 'select', options: subjOptions() }, { k: 'type', label: 'Tipo', type: 'select', options: TYPES },
      { k: 'customType', label: 'Nome do tipo (se “Outra”)', maxlength: 40 }, { k: 'due', label: 'Data de entrega', type: 'date' },
      { k: 'priority', label: 'Prioridade', type: 'select', options: [['alta', 'Alta'], ['media', 'Média'], ['baixa', 'Baixa']] },
      { k: 'status', label: 'Status', type: 'select', options: [['pendente', 'Pendente'], ['andamento', 'Em andamento'], ['concluida', 'Concluída']], hint: '“Atrasada” é calculado automaticamente pela data.' },
      { k: 'attach', label: 'Anexo (link)', full: true, ph: 'https://…' }, { k: 'notes', label: 'Observações', type: 'textarea', full: true }],
    values: t || { subjectId: subjectId || '', type: 'trabalho', priority: 'media', status: 'pendente' },
    extra: t ? `<div class="row" style="margin-top:.75rem"><button type="button" class="btn danger sm" data-act="task-del" data-id="${t.id}">Excluir atividade</button></div>` : '',
    onSave: (v) => {
      if (v.attach && !safeUrl(v.attach)) return 'O anexo precisa ser um link http:// ou https://.';
      if (v.attach) v.attach = safeUrl(v.attach);
      if (t) Object.assign(t, v); else db.tasks.push({ id: uid(), ...v });
      save(); toast('Atividade salva.'); rerender();
    },
  });
}
actions['task-del'] = async (el) => { if (await confirmBox('Excluir esta atividade?')) { db.tasks = db.tasks.filter((t) => t.id !== el.dataset.id); save(); closeModal(); rerender(); } };
actions['task-toggle'] = (el) => {
  const t = db.tasks.find((x) => x.id === el.dataset.id); t.status = el.checked ? 'concluida' : 'pendente'; save();
  if (el.checked) toast('Atividade concluída! 🎉', 'ok', 'animations/olhar-coracao.gif'); rerender();
};
actions['task-filter'] = (el) => { tf[el.dataset.f] = el.value; rerender(); };

export function tasksPage() {
  const all = db.tasks.map((t) => ({ ...t, st: taskStatus(t) }));
  const wk = addDays(today(), 7);
  let list = all.filter((t) => (!tf.subject || t.subjectId === tf.subject) && (!tf.priority || t.priority === tf.priority) && (!tf.status || t.st === tf.status)
    && (!tf.due || (tf.due === 'hoje' ? t.due === today() : tf.due === 'semana' ? t.due >= today() && t.due <= wk : tf.due === 'atrasadas' ? t.st === 'atrasada' : tf.due === 'sem' ? !t.due : true)));
  list.sort((a, b) => (a.st === 'concluida') - (b.st === 'concluida') || (a.due || '9').localeCompare(b.due || '9'));
  const sel = (f, opts) => `<select data-act="task-filter" data-f="${f}" aria-label="Filtro ${f}">${opts.map(([v, l]) => `<option value="${v}" ${tf[f] === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  return `<div class="page-head"><h1>Atividades</h1><button class="btn primary" data-act="task-add">+ Nova atividade</button></div>
  <div class="filters">${sel('subject', [['', 'Todas as matérias'], ...activeSubjects().map((s) => [s.id, s.name])])}${sel('due', [['', 'Qualquer prazo'], ['hoje', 'Hoje'], ['semana', 'Próximos 7 dias'], ['atrasadas', 'Atrasadas'], ['sem', 'Sem prazo']])}${sel('priority', [['', 'Toda prioridade'], ['alta', 'Alta'], ['media', 'Média'], ['baixa', 'Baixa']])}${sel('status', [['', 'Todo status'], ['pendente', 'Pendente'], ['andamento', 'Em andamento'], ['concluida', 'Concluída'], ['atrasada', 'Atrasada']])}</div>
  ${list.length ? `<section class="card"><ul class="list">${list.map((t) => `<li><input type="checkbox" data-act="task-toggle" data-id="${t.id}" ${t.status === 'concluida' ? 'checked' : ''} aria-label="Concluir ${esc(t.title)}"><div class="grow"><b style="${t.status === 'concluida' ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(t.title)}</b><span class="muted small">${esc(t.type === 'outro' && t.customType ? t.customType : (TYPES.find((x) => x[0] === t.type) || [])[1] || '')} · ${esc((subjectById(t.subjectId) || {}).name || 'Sem matéria')}${t.due ? ' · ' + fmtDate(t.due) + ' (' + relDay(t.due) + ')' : ''}</span></div><span class="badge ${t.st === 'atrasada' ? 'bad' : t.priority === 'alta' ? 'warn' : ''}">${t.st === 'atrasada' ? 'Atrasada' : statusLabel[t.st] || t.st}</span><span class="badge">${esc(t.priority)}</span><button class="btn sm" data-act="task-edit" data-id="${t.id}">Editar</button></li>`).join('')}</ul></section>`
    : db.tasks.length ? emptyState('states/vazio.png', 'Nada com esses filtros', 'Altere os filtros para ver outras atividades.') : emptyState('states/organizando.png', 'Nenhuma atividade', 'Cadastre trabalhos, listas, provas e leituras para não perder prazos.', '<button class="btn primary" data-act="task-add">+ Nova atividade</button>')}`;
}

// ============ CALENDÁRIO ============
ui.calView = 'mes'; ui.calDate = today();
actions['cal-view'] = (el) => { ui.calView = el.dataset.v; rerender(); };
actions['cal-nav'] = (el) => {
  const d = parseISO(ui.calDate); const n = Number(el.dataset.d);
  if (ui.calView === 'mes') d.setMonth(d.getMonth() + n, 1); else d.setDate(d.getDate() + n * (ui.calView === 'semana' ? 7 : 1));
  ui.calDate = iso(d); rerender();
};
actions['cal-today'] = () => { ui.calDate = today(); rerender(); };
actions['cal-go-day'] = (el) => { ui.calDate = el.dataset.date; ui.calView = 'dia'; location.hash = '#/calendario'; rerender(); };
actions['event-add'] = (el) => eventForm(null, el && el.dataset.date);
actions['event-edit'] = (el) => eventForm(db.events.find((e) => e.id === el.dataset.id));
function eventForm(e, date) {
  formModal({
    title: e ? 'Editar evento' : 'Novo evento', wide: false,
    fields: [{ k: 'title', label: 'Título', required: true, maxlength: 80 }, { k: 'date', label: 'Data', type: 'date', required: true },
      { k: 'start', label: 'Início', type: 'time' }, { k: 'end', label: 'Fim', type: 'time' },
      { k: 'cat', label: 'Categoria', type: 'select', options: Object.entries(CATS).filter(([k]) => k !== 'aula').map(([k, v]) => [k, v[0]]) },
      { k: 'notes', label: 'Observações', type: 'textarea', full: true }],
    values: e || { date: date || ui.calDate, cat: 'compromisso' },
    extra: e ? `<div class="row" style="margin-top:.75rem"><button type="button" class="btn danger sm" data-act="event-del" data-id="${e.id}">Excluir evento</button></div>` : '',
    onSave: (v) => { if (v.start && v.end && v.end < v.start) return 'O fim não pode ser antes do início.'; if (e) Object.assign(e, v); else db.events.push({ id: uid(), ...v }); save(); rerender(); },
  });
}
actions['event-del'] = async (el) => { if (await confirmBox('Excluir este evento?')) { db.events = db.events.filter((e) => e.id !== el.dataset.id); save(); closeModal(); rerender(); } };
const evRow = (it) => `<div class="evrow" style="border-left-color:${it.color}">${it.time ? `<b>${esc(it.time)}</b>` : ''}<span>${esc(it.t)} <span class="muted">${esc(it.sub || '')}</span></span><span class="badge" style="margin-left:auto">${CATS[it.cat][0]}</span>${it.kind === 'evento' ? `<button class="btn sm" data-act="event-edit" data-id="${it.id}">Editar</button>` : it.kind === 'tarefa' ? `<button class="btn sm" data-act="task-edit" data-id="${it.id}">Abrir</button>` : ''}</div>`;

export function calendarPage() {
  const d = parseISO(ui.calDate); const v = ui.calView; let body = '', title = '';
  if (v === 'mes') {
    const y = d.getFullYear(), m = d.getMonth(); const first = new Date(y, m, 1); const dim = new Date(y, m + 1, 0).getDate();
    title = first.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    let cells = DAYS_SHORT.map((x) => `<div class="h">${x}</div>`).join('');
    for (let i = 0; i < first.getDay(); i++) cells += '<div class="d out"></div>';
    for (let k = 1; k <= dim; k++) {
      const date = `${y}-${pad(m + 1)}-${pad(k)}`; const its = itemsOn(date);
      cells += `<div class="d ${date === today() ? 'today' : ''}" data-act="cal-go-day" data-date="${date}" tabindex="0" role="button" aria-label="Dia ${k}"><span class="n">${k}</span>${its.slice(0, 3).map((i) => `<span class="ev" style="background:${i.color}">${esc(i.t)}</span>`).join('')}${its.length > 3 ? `<span class="small muted">+${its.length - 3}</span>` : ''}</div>`;
    }
    body = `<div class="cal">${cells}</div>`;
  } else if (v === 'semana') {
    const start = addDays(ui.calDate, -d.getDay()); title = `Semana de ${fmtDate(start, { day: '2-digit', month: 'long' })}`;
    body = `<div class="weekgrid">${[...Array(7)].map((_, i) => { const date = addDays(start, i); return `<div class="col ${date === today() ? 'today' : ''}"><b>${DAYS_SHORT[i]} ${date.slice(8)}</b>${itemsOn(date).map(evRow).join('') || '<p class="muted small">—</p>'}<button class="btn sm ghost" data-act="event-add" data-date="${date}">+</button></div>`; }).join('')}</div>`;
  } else {
    title = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const its = itemsOn(ui.calDate);
    body = `<div class="card">${its.length ? its.map(evRow).join('') : emptyState('states/sem-eventos.png', 'Dia livre', 'Nada agendado para este dia.')}<button class="btn" data-act="event-add" data-date="${ui.calDate}">+ Evento neste dia</button></div>`;
  }
  return `<div class="page-head"><h1>Calendário</h1><div class="row"><button class="btn primary" data-act="event-add">+ Evento</button></div></div>
  <div class="row" style="justify-content:space-between;margin-bottom:.75rem"><div class="row"><button class="btn" data-act="cal-nav" data-d="-1" aria-label="Anterior">‹</button><button class="btn" data-act="cal-today">Hoje</button><button class="btn" data-act="cal-nav" data-d="1" aria-label="Próximo">›</button><b style="text-transform:capitalize">${esc(title)}</b></div>
  <div class="tabs" style="margin:0;border:0">${[['mes', 'Mês'], ['semana', 'Semana'], ['dia', 'Dia']].map(([k, l]) => `<button class="${v === k ? 'on' : ''}" data-act="cal-view" data-v="${k}">${l}</button>`).join('')}</div></div>
  ${body}<div class="legend">${Object.values(CATS).map(([l, c]) => `<span><i class="swatch" style="background:${c}"></i>${l}</span>`).join('')}</div>`;
}

// ============ ANOTAÇÕES ============
const nf = { q: '', subject: '', cat: '', fav: false };
actions['note-add'] = (el) => noteForm(null, el && el.dataset.subject);
actions['note-edit'] = (el) => noteForm(db.notes.find((n) => n.id === el.dataset.id));
function noteForm(n, subjectId) {
  const cats = [...new Set(db.notes.map((x) => x.category).filter(Boolean))];
  formModal({
    title: n ? 'Editar anotação' : 'Nova anotação',
    fields: [{ k: 'title', label: 'Título', required: true, maxlength: 100, full: true }, { k: 'body', label: 'Conteúdo', type: 'textarea', rows: 10, full: true },
      { k: 'subjectId', label: 'Matéria', type: 'select', options: subjOptions() }, { k: 'category', label: 'Categoria', maxlength: 30, list: cats, ph: 'ex.: Resumo, Ideia…' },
      { k: 'fav', label: 'Favorita', type: 'check', checkLabel: '★ Marcar como favorita' }],
    values: n || { subjectId: subjectId || '' },
    extra: n ? `<div class="row" style="margin-top:.75rem"><button type="button" class="btn danger sm" data-act="note-del" data-id="${n.id}">Excluir anotação</button></div>` : '',
    onSave: (v) => { v.updated = Date.now(); if (n) Object.assign(n, v); else db.notes.push({ id: uid(), ...v }); save(); rerender(); },
  });
}
actions['note-del'] = async (el) => { if (await confirmBox('Excluir esta anotação?')) { db.notes = db.notes.filter((n) => n.id !== el.dataset.id); save(); closeModal(); rerender(); } };
actions['note-fav'] = (el) => { const n = db.notes.find((x) => x.id === el.dataset.id); n.fav = !n.fav; save(); rerender(); };
actions['note-filter'] = (el) => { nf[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value; rerender(); const i = $(`[data-f="${el.dataset.f}"]`); if (i && el.type === 'search') { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } };
inputHandlers['note-filter'] = (el) => actions['note-filter'](el);

export function notesPage() {
  const q = nf.q.toLowerCase();
  const list = db.notes.filter((n) => (!nf.subject || n.subjectId === nf.subject) && (!nf.cat || n.category === nf.cat) && (!nf.fav || n.fav) && (!q || (n.title + ' ' + n.body + ' ' + (n.category || '')).toLowerCase().includes(q))).sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || (b.updated || 0) - (a.updated || 0));
  const cats = [...new Set(db.notes.map((x) => x.category).filter(Boolean))];
  return `<div class="page-head"><h1>Anotações</h1><button class="btn primary" data-act="note-add">+ Nova anotação</button></div>
  <div class="filters"><input type="search" placeholder="Pesquisar anotações…" value="${esc(nf.q)}" data-f="q" data-on="note-filter" aria-label="Pesquisar">
  <select data-act="note-filter" data-f="subject" aria-label="Matéria">${[['', 'Todas as matérias'], ...activeSubjects().map((s) => [s.id, s.name])].map(([v, l]) => `<option value="${v}" ${nf.subject === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
  <select data-act="note-filter" data-f="cat" aria-label="Categoria">${[['', 'Todas as categorias'], ...cats.map((c) => [c, c])].map(([v, l]) => `<option value="${esc(v)}" ${nf.cat === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
  <label class="inline"><input type="checkbox" data-act="note-filter" data-f="fav" ${nf.fav ? 'checked' : ''}> Só favoritas</label></div>
  ${list.length ? `<div class="grid g3">${list.map((n) => `<article class="card note-card"><h3><span data-act="note-edit" data-id="${n.id}" style="flex:1">${esc(n.title)}</span><button class="btn sm ghost" data-act="note-fav" data-id="${n.id}" aria-label="Favoritar" aria-pressed="${!!n.fav}">${n.fav ? '★' : '☆'}</button></h3><p data-act="note-edit" data-id="${n.id}">${esc(n.body)}</p><div class="row small muted">${n.subjectId ? `<span class="badge">${esc((subjectById(n.subjectId) || {}).name || '')}</span>` : ''}${n.category ? `<span class="badge">${esc(n.category)}</span>` : ''}</div></article>`).join('')}</div>`
    : emptyState('academic/escrevendo.png', db.notes.length ? 'Nada encontrado' : 'Nenhuma anotação', db.notes.length ? 'Tente outra pesquisa ou limpe os filtros.' : 'Crie sua primeira anotação de aula.', db.notes.length ? '' : '<button class="btn primary" data-act="note-add">+ Nova anotação</button>')}`;
}

// ============ GRADUAÇÃO ============
const cf = { kind: '', status: '' };
actions['course-add'] = () => courseForm();
actions['course-edit'] = (el) => courseForm(db.courses.find((c) => c.id === el.dataset.id));
function courseForm(c) {
  formModal({
    title: c ? 'Editar disciplina' : 'Nova disciplina da matriz',
    fields: [{ k: 'name', label: 'Nome', required: true, maxlength: 80, full: true }, { k: 'code', label: 'Código', maxlength: 20 }, { k: 'hours', label: 'Carga horária (h)', type: 'number', required: true, min: 0, max: 2000 },
      { k: 'kind', label: 'Tipo', type: 'select', options: [['obrigatoria', 'Obrigatória'], ['optativa', 'Optativa']] }, { k: 'status', label: 'Situação', type: 'select', options: [['pendente', 'Pendente'], ['cursando', 'Cursando'], ['concluida', 'Concluída']] },
      { k: 'prereq', label: 'Pré-requisitos', hint: 'Códigos ou nomes separados por vírgula.', full: true }, { k: 'planned', label: 'Semestre planejado', ph: '2027.1', maxlength: 12 }],
    values: c || { kind: 'obrigatoria', status: 'pendente' },
    extra: c ? `<div class="row" style="margin-top:.75rem"><button type="button" class="btn danger sm" data-act="course-del" data-id="${c.id}">Excluir disciplina</button></div>` : '',
    onSave: (v) => {
      if (db.courses.some((x) => x.id !== (c && c.id) && ((v.code && x.code && x.code.toLowerCase() === v.code.toLowerCase()) || (!v.code && x.name.toLowerCase() === v.name.toLowerCase())))) return 'Essa disciplina já está cadastrada.';
      if (c) Object.assign(c, v); else db.courses.push({ id: uid(), ...v }); save(); rerender();
    },
  });
}
actions['course-del'] = async (el) => { if (await confirmBox('Excluir esta disciplina da matriz?')) { db.courses = db.courses.filter((c) => c.id !== el.dataset.id); save(); closeModal(); rerender(); } };
actions['course-plan'] = (el) => { db.courses.find((c) => c.id === el.dataset.id).planned = el.value; save(); rerender(); };
actions['course-filter'] = (el) => { cf[el.dataset.f] = el.value; rerender(); };
actions['comp-add'] = () => compForm();
actions['comp-edit'] = (el) => compForm(db.compHours.find((c) => c.id === el.dataset.id));
function compForm(c) {
  formModal({
    title: c ? 'Editar atividade complementar' : 'Nova atividade complementar', wide: false,
    fields: [{ k: 'activity', label: 'Atividade', required: true, maxlength: 100, full: true }, { k: 'hours', label: 'Horas', type: 'number', required: true, min: 0.5, max: 1000, step: 'any' }, { k: 'date', label: 'Data', type: 'date' },
      { k: 'category', label: 'Categoria', maxlength: 40, ph: 'Extensão, pesquisa, monitoria…', list: [...new Set(db.compHours.map((x) => x.category).filter(Boolean))] }],
    values: c || { date: today() },
    extra: c ? `<div class="row" style="margin-top:.75rem"><button type="button" class="btn danger sm" data-act="comp-del" data-id="${c.id}">Excluir</button></div>` : '',
    onSave: (v) => { if (c) Object.assign(c, v); else db.compHours.push({ id: uid(), ...v }); save(); rerender(); },
  });
}
actions['comp-del'] = async (el) => { if (await confirmBox('Excluir esta atividade complementar?')) { db.compHours = db.compHours.filter((c) => c.id !== el.dataset.id); save(); closeModal(); rerender(); } };
actions['degree-edit'] = () => formModal({
  title: 'Dados da graduação', wide: false,
  fields: [{ k: 'courseName', label: 'Nome da graduação', maxlength: 100 }, { k: 'institution', label: 'Instituição', maxlength: 100 }, { k: 'matrix', label: 'Matriz curricular', maxlength: 60, ph: 'ex.: 2019.1' },
    { k: 'totalHours', label: 'Carga horária total (h)', type: 'number', min: 0, hint: 'Vazio/0 = soma das disciplinas cadastradas + meta complementar.' }, { k: 'compGoal', label: 'Meta de horas complementares (h)', type: 'number', min: 0 }, { k: 'semesterNow', label: 'Semestre atual', ph: '2026.2', maxlength: 12 }],
  values: db.settings, onSave: (v) => { Object.assign(db.settings, v); save(); rerender(); },
});

export function degreePage() {
  const s = db.settings; const st = degreeStats(s, db.courses, db.compHours);
  const courses = db.courses.filter((c) => (!cf.kind || c.kind === cf.kind) && (!cf.status || c.status === cf.status)).sort((a, b) => a.name.localeCompare(b.name));
  const sem = {}; db.courses.filter((c) => c.status !== 'concluida').forEach((c) => { const k = c.status === 'cursando' ? (s.semesterNow || 'Cursando agora') : (c.planned || 'Sem semestre'); (sem[k] = sem[k] || []).push(c); });
  const semKeys = Object.keys(sem).sort((a, b) => (a === 'Sem semestre') - (b === 'Sem semestre') || a.localeCompare(b));
  const oblig = db.courses.filter((c) => c.kind === 'obrigatoria'), opt = db.courses.filter((c) => c.kind === 'optativa');
  const cnt = (arr, stt) => arr.filter((c) => c.status === stt).length;
  return `<div class="page-head"><h1>Minha graduação</h1><button class="btn" data-act="degree-edit">Editar dados</button></div>
  <section class="card"><h2>${esc(s.courseName || 'Defina o nome do seu curso')} <small>${esc(s.institution || '')} ${s.matrix ? '· matriz ' + esc(s.matrix) : ''}</small></h2>
    <div class="bar" style="height:14px"><i style="width:${st.pct}%"></i></div><p class="small muted">${fmt(st.pct, 1)}% concluído — ${st.done}h de ${st.total}h</p>
    <div class="grid g4"><div class="stat"><b>${st.doneH}h</b><span>Disciplinas concluídas</span></div><div class="stat"><b>${st.inProgH}h</b><span>Cursando</span></div><div class="stat"><b>${st.compCounted}h${st.compGoal ? ' / ' + st.compGoal + 'h' : ''}</b><span>Horas complementares</span></div><div class="stat"><b>${st.remaining}h</b><span>Restantes</span></div>
    <div class="stat"><b>${cnt(oblig, 'concluida')}/${oblig.length}</b><span>Obrigatórias concluídas</span></div><div class="stat"><b>${cnt(opt, 'concluida')}/${opt.length}</b><span>Optativas concluídas</span></div><div class="stat"><b>${cnt(db.courses, 'pendente')}</b><span>Pendentes</span></div></div></section>
  <section class="card" style="margin-top:1rem"><h2>Disciplinas da matriz <button class="btn sm primary" data-act="course-add">+ Disciplina</button></h2>
    <div class="filters"><select data-act="course-filter" data-f="kind" aria-label="Tipo"><option value="">Todas</option><option value="obrigatoria" ${cf.kind === 'obrigatoria' ? 'selected' : ''}>Obrigatórias</option><option value="optativa" ${cf.kind === 'optativa' ? 'selected' : ''}>Optativas</option></select>
    <select data-act="course-filter" data-f="status" aria-label="Situação"><option value="">Qualquer situação</option><option value="concluida" ${cf.status === 'concluida' ? 'selected' : ''}>Concluídas</option><option value="cursando" ${cf.status === 'cursando' ? 'selected' : ''}>Cursando</option><option value="pendente" ${cf.status === 'pendente' ? 'selected' : ''}>Pendentes</option></select></div>
    ${courses.length ? `<div class="tablewrap"><table><thead><tr><th>Disciplina</th><th>Tipo</th><th>CH</th><th>Situação</th><th>Pré-req.</th><th></th></tr></thead><tbody>${courses.map((c) => { const un = c.status !== 'concluida' ? unmetPrereqs(c, db.courses) : []; return `<tr><td>${esc(c.name)} <span class="muted small">${esc(c.code || '')}</span></td><td>${c.kind === 'optativa' ? 'Optativa' : 'Obrigatória'}</td><td>${c.hours}h</td><td><span class="badge ${c.status === 'concluida' ? 'ok' : c.status === 'cursando' ? 'warn' : ''}">${{ concluida: 'Concluída', cursando: 'Cursando', pendente: 'Pendente' }[c.status]}</span></td><td class="small">${esc(c.prereq || '—')} ${un.length ? `<span class="badge bad" title="Pré-requisitos ainda não concluídos">falta: ${esc(un.join(', '))}</span>` : ''}</td><td><button class="btn sm" data-act="course-edit" data-id="${c.id}">Editar</button></td></tr>`; }).join('')}</tbody></table></div>` : emptyState('academic/livros.png', 'Matriz vazia', 'Cadastre as disciplinas obrigatórias e optativas do seu curso. Cada curso tem uma matriz diferente — você define a sua.', '<button class="btn primary" data-act="course-add">+ Primeira disciplina</button>')}</section>
  <section class="card" style="margin-top:1rem"><h2>Planejador de semestres</h2>${semKeys.length ? `<div class="grid g3">${semKeys.map((k) => `<div class="card" style="background:var(--surface2)"><h3>${esc(k)} <small>${sem[k].reduce((a, c) => a + (Number(c.hours) || 0), 0)}h</small></h3><ul class="list">${sem[k].map((c) => { const un = unmetPrereqs(c, db.courses); return `<li><div class="grow"><b>${esc(c.name)}</b><span class="small muted">${c.hours}h ${un.length ? '· ⚠ pré-req: ' + esc(un.join(', ')) : ''}</span></div>${c.status === 'pendente' ? `<input style="width:5.5rem" value="${esc(c.planned || '')}" placeholder="2027.1" data-act="course-plan" data-id="${c.id}" aria-label="Semestre planejado" maxlength="12">` : ''}</li>`; }).join('')}</ul></div>`).join('')}</div><p class="small muted">Digite o semestre (ex.: 2027.1) no campo da disciplina pendente e pressione Enter ou saia do campo.</p>` : '<p class="muted">Cadastre disciplinas pendentes para planejar os próximos semestres.</p>'}</section>
  <section class="card" style="margin-top:1rem"><h2>Horas complementares <button class="btn sm primary" data-act="comp-add">+ Atividade</button></h2>${db.compHours.length ? `<div class="tablewrap"><table><thead><tr><th>Atividade</th><th>Categoria</th><th>Data</th><th>Horas</th><th></th></tr></thead><tbody>${db.compHours.map((c) => `<tr><td>${esc(c.activity)}</td><td>${esc(c.category || '—')}</td><td>${c.date ? fmtDate(c.date) : '—'}</td><td>${c.hours}h</td><td><button class="btn sm" data-act="comp-edit" data-id="${c.id}">Editar</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Nenhuma atividade complementar registrada.</p>'}</section>`;
}

// ============ ATALHOS ============
const OFFICIAL = [['SIGAA UFBA', 'https://sigaa.ufba.br/', 'Sistema acadêmico'], ['Portal UFBA', 'https://www.ufba.br/', 'Site institucional'], ['SIPAC UFBA', 'https://sipac.ufba.br/', 'Processos e protocolos'], ['Moodle UFBA', 'https://moodle.ufba.br/', 'Ambiente virtual de aprendizagem']];
actions['shortcut-add'] = () => formModal({ title: 'Novo atalho', wide: false, fields: [{ k: 'title', label: 'Nome', required: true, maxlength: 50, full: true }, { k: 'url', label: 'Endereço (https://…)', required: true, full: true }], onSave: (v) => { if (!safeUrl(v.url)) return 'Use um endereço http:// ou https://.'; db.shortcuts.push({ id: uid(), title: v.title, url: safeUrl(v.url) }); save(); rerender(); } });
actions['shortcut-del'] = (el) => { db.shortcuts = db.shortcuts.filter((s) => s.id !== el.dataset.id); save(); rerender(); };
export function shortcutsPage() {
  const card = ([t, u, d, id]) => `<div class="card shortcut"><span class="ic">🔗</span><div class="grow"><a href="${esc(u)}" target="_blank" rel="noopener noreferrer"><b>${esc(t)}</b></a><div class="small muted">${esc(d || u)}</div></div>${id ? `<button class="btn sm" data-act="shortcut-del" data-id="${id}" aria-label="Remover">✕</button>` : ''}</div>`;
  return `<div class="page-head"><h1>Atalhos universitários</h1><button class="btn primary" data-act="shortcut-add">+ Atalho</button></div>
  <p class="muted">Os links abrem os sites oficiais em outra aba. O MaiannaHub <b>não</b> tem integração com esses sistemas e <b>nunca</b> pede ou guarda suas senhas.</p>
  <div class="grid g2">${OFFICIAL.map(card).join('')}${db.shortcuts.map((s) => card([s.title, s.url, s.url, s.id])).join('')}</div>`;
}

// ============ FERRAMENTAS ============
const TOOLS = [['media', 'Calculadora de média'], ['freq', 'Calc. de frequência'], ['comp', 'Horas complementares'], ['pomodoro', 'Pomodoro'], ['cronometro', 'Cronômetro'], ['checklist', 'Checklist'], ['rotina', 'Rotina'], ['estudos', 'Planejador de estudos'], ['gastos', 'Gastos']];
ui.tool = 'media';
actions['tool'] = (el) => { ui.tool = el.dataset.t; rerender(); };

// --- timers (persistem entre páginas) ---
const pomo = { mode: 'foco', len: { foco: 25, curta: 5, longa: 15 }, remaining: 25 * 60, running: false, end: 0, done: 0 };
const sw = { running: false, start: 0, acc: 0, subject: '' };
const fmtT = (s) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600); return (h ? pad(h) + ':' : '') + pad(Math.floor((s % 3600) / 60)) + ':' + pad(s % 60); };
function beep() { try { const a = new (window.AudioContext || window.webkitAudioContext)(); const o = a.createOscillator(); const g = a.createGain(); o.connect(g); g.connect(a.destination); o.frequency.value = 880; g.gain.value = 0.15; o.start(); setTimeout(() => { o.stop(); a.close(); }, 600); } catch { /* sem áudio */ } }
setInterval(() => {
  if (pomo.running) {
    pomo.remaining = Math.round((pomo.end - Date.now()) / 1000);
    if (pomo.remaining <= 0) {
      pomo.running = false; pomo.remaining = 0; beep();
      if (pomo.mode === 'foco') { pomo.done++; db.studyLog.push({ id: uid(), date: today(), minutes: pomo.len.foco, source: 'pomodoro' }); save(); toast('Foco concluído! Hora de uma pausa.', 'ok', 'expressions/confiante.png'); }
      else toast('Pausa terminada. Vamos voltar?', 'ok', 'states/estudando.png');
      if (ui.tool === 'pomodoro' && location.hash.startsWith('#/ferramentas')) rerender();
    }
    const e = document.getElementById('pomo-time'); if (e) e.textContent = fmtT(pomo.remaining); document.title = pomo.running ? `${fmtT(pomo.remaining)} · MaiannaHub` : 'MaiannaHub — Minha vida acadêmica';
  }
  if (sw.running) { const e = document.getElementById('sw-time'); if (e) e.textContent = fmtT((sw.acc + Date.now() - sw.start) / 1000); }
}, 250);
actions['pomo-toggle'] = () => { if (pomo.running) { pomo.running = false; pomo.remaining = Math.round((pomo.end - Date.now()) / 1000); } else { if (pomo.remaining <= 0) pomo.remaining = pomo.len[pomo.mode] * 60; pomo.end = Date.now() + pomo.remaining * 1000; pomo.running = true; } rerender(); };
actions['pomo-reset'] = () => { pomo.running = false; pomo.remaining = pomo.len[pomo.mode] * 60; document.title = 'MaiannaHub — Minha vida acadêmica'; rerender(); };
actions['pomo-mode'] = (el) => { pomo.mode = el.dataset.m; pomo.running = false; pomo.remaining = pomo.len[pomo.mode] * 60; rerender(); };
actions['pomo-len'] = (el) => { const v = Math.min(180, Math.max(1, Number(el.value) || 25)); pomo.len[el.dataset.m] = v; if (!pomo.running && pomo.mode === el.dataset.m) pomo.remaining = v * 60; rerender(); };
actions['sw-toggle'] = () => { if (sw.running) { sw.acc += Date.now() - sw.start; sw.running = false; } else { sw.start = Date.now(); sw.running = true; } rerender(); };
actions['sw-reset'] = () => { sw.running = false; sw.acc = 0; rerender(); };
actions['sw-subject'] = (el) => { sw.subject = el.value; };
actions['sw-save'] = () => { const total = sw.acc + (sw.running ? Date.now() - sw.start : 0); const min = Math.round(total / 60000); if (min < 1) return toast('Estude pelo menos 1 minuto para salvar.', 'err'); db.studyLog.push({ id: uid(), date: today(), minutes: min, subjectId: sw.subject, source: 'cronometro' }); save(); sw.running = false; sw.acc = 0; toast(`${min} min de estudo registrados.`, 'ok', 'emotions/feliz.png'); rerender(); };

// --- checklist / rotina / estudos / gastos ---
actions['check-add'] = () => { const i = $('#check-new'); if (!i.value.trim()) return; db.checklist.push({ id: uid(), text: i.value.trim().slice(0, 120), done: false }); save(); rerender(); };
actions['check-toggle'] = (el) => { const c = db.checklist.find((x) => x.id === el.dataset.id); c.done = el.checked; save(); rerender(); };
actions['check-del'] = (el) => { db.checklist = db.checklist.filter((x) => x.id !== el.dataset.id); save(); rerender(); };
actions['check-clear'] = () => { db.checklist = db.checklist.filter((x) => !x.done); save(); rerender(); };
actions['routine-add'] = () => formModal({ title: 'Item de rotina', wide: false, fields: [{ k: 'text', label: 'Atividade', required: true, maxlength: 80, full: true }, { k: 'days', label: 'Dias', type: 'days', full: true, def: [1, 2, 3, 4, 5] }, { k: 'start', label: 'Início', type: 'time', required: true }, { k: 'end', label: 'Fim', type: 'time' }], values: { days: [1, 2, 3, 4, 5] },
  onSave: (v) => { if (!v.days.length) return 'Escolha pelo menos um dia.'; db.routine.push({ id: uid(), ...v }); save(); rerender(); } });
actions['routine-del'] = (el) => { db.routine = db.routine.filter((x) => x.id !== el.dataset.id); save(); rerender(); };
actions['study-add'] = () => formModal({ title: 'Bloco de estudo', wide: false, fields: [{ k: 'topic', label: 'O que estudar', required: true, maxlength: 100, full: true }, { k: 'subjectId', label: 'Matéria', type: 'select', options: subjOptions() }, { k: 'date', label: 'Data', type: 'date', required: true }, { k: 'minutes', label: 'Duração (min)', type: 'number', required: true, min: 5, max: 600 }], values: { date: today(), minutes: 50 }, onSave: (v) => { db.studyPlan.push({ id: uid(), done: false, ...v }); save(); rerender(); } });
actions['study-toggle'] = (el) => { const s = db.studyPlan.find((x) => x.id === el.dataset.id); s.done = el.checked; if (el.checked) db.studyLog.push({ id: uid(), date: today(), minutes: s.minutes, subjectId: s.subjectId, source: 'plano' }); save(); rerender(); };
actions['study-del'] = (el) => { db.studyPlan = db.studyPlan.filter((x) => x.id !== el.dataset.id); save(); rerender(); };
actions['expense-add'] = () => formModal({ title: 'Novo gasto', wide: false, fields: [{ k: 'desc', label: 'Descrição', required: true, maxlength: 80, full: true }, { k: 'value', label: 'Valor (R$)', type: 'number', required: true, min: 0.01, step: '0.01' }, { k: 'date', label: 'Data', type: 'date', required: true }, { k: 'category', label: 'Categoria', list: ['Alimentação', 'Transporte', 'Material', 'Xerox/Impressão', 'Moradia', 'Lazer', 'Outros'], maxlength: 30 }], values: { date: today(), category: 'Alimentação' }, onSave: (v) => { db.expenses.push({ id: uid(), ...v }); save(); rerender(); } });
actions['expense-del'] = (el) => { db.expenses = db.expenses.filter((x) => x.id !== el.dataset.id); save(); rerender(); };

// --- calculadoras (inputs ao vivo) ---
inputHandlers['calc-media'] = () => {
  const lines = ($('#cm-lines').value || '').split('\n').map((l) => l.split(/[;\s]+/).map((x) => Number(x.replace(',', '.')))).filter((p) => p.length >= 1 && !isNaN(p[0]) && p[0] !== 0 || (p.length && p[0] === 0 && !isNaN(p[0])));
  const rows = lines.map((p) => ({ n: p[0], w: p[1] == null || isNaN(p[1]) ? 1 : p[1] })); const sw_ = rows.reduce((a, r) => a + r.w, 0); const sp = rows.reduce((a, r) => a + r.n * r.w, 0);
  const target = Number(($('#cm-target').value || '7').replace(',', '.')); const rest = Number(($('#cm-rest').value || '').replace(',', '.'));
  let out = rows.length && sw_ > 0 ? `Média ponderada: <b>${fmt(sp / sw_, 2)}</b> · Média simples: <b>${fmt(rows.reduce((a, r) => a + r.n, 0) / rows.length, 2)}</b>` : 'Digite uma nota por linha.';
  if (rows.length && rest > 0) { const need = (target * (sw_ + rest) - sp) / rest; out += `<br>Para fechar com ${fmt(target, 1)} (peso restante ${rest}): nota necessária <b>${need <= 0 ? 'já garantido ✓' : fmt(need, 2)}</b>`; }
  $('#cm-out').innerHTML = out;
};
inputHandlers['calc-freq'] = () => {
  const v = (id) => Number(($('#' + id).value || '0').replace(',', '.'));
  const s = { hours: v('cf-h'), classMinutes: v('cf-m'), start: '', end: '' }; const absences = v('cf-a');
  const st = attendanceStats(s, Array(Math.max(0, Math.floor(absences))).fill({ status: 'ausente', minutes: s.classMinutes || 100 }), { minFreq: v('cf-f') || 75 });
  $('#cf-out').innerHTML = s.hours > 0 && s.classMinutes > 0 ? `Limite: <b>${st.maxAbsences}</b> faltas · disponíveis: <b>${st.availableAbsences}</b> · frequência projetada: <b>${fmt(st.projectedFreq)}%</b> · horas perdidas: <b>${fmt(st.lostHours)}h</b>` : 'Informe carga horária e duração do encontro.';
};
export const toolsMount = () => { if (ui.tool === 'media') inputHandlers['calc-media'](); if (ui.tool === 'freq') inputHandlers['calc-freq'](); };

export function toolsPage() {
  const t = ui.tool; let body = '';
  if (t === 'media') body = `<div class="card"><h3>Calculadora de média</h3><p class="muted small">Uma nota por linha: <code>nota ; peso</code> (peso opcional). Ex.: <code>7,5 ; 30</code></p><div class="grid-form"><div class="field full"><textarea id="cm-lines" rows="5" data-on="calc-media" placeholder="7,5 ; 30&#10;6 ; 30"></textarea></div><div class="field"><label for="cm-target">Média desejada</label><input id="cm-target" data-on="calc-media" value="7"></div><div class="field"><label for="cm-rest">Peso restante</label><input id="cm-rest" data-on="calc-media" placeholder="ex.: 40"></div></div><p id="cm-out" style="margin-top:.75rem"></p></div>`;
  else if (t === 'freq') body = `<div class="card"><h3>Calculadora de frequência</h3><div class="grid-form"><div class="field"><label for="cf-h">Carga horária (h)</label><input id="cf-h" data-on="calc-freq" value="60"></div><div class="field"><label for="cf-m">Duração do encontro (min)</label><input id="cf-m" data-on="calc-freq" value="100"></div><div class="field"><label for="cf-f">Frequência mínima (%)</label><input id="cf-f" data-on="calc-freq" value="${db.settings.minFreq}"></div><div class="field"><label for="cf-a">Faltas (encontros)</label><input id="cf-a" data-on="calc-freq" value="0"></div></div><p id="cf-out" style="margin-top:.75rem"></p></div>`;
  else if (t === 'comp') { const st = degreeStats(db.settings, db.courses, db.compHours); const cats = {}; db.compHours.forEach((c) => { const k = c.category || 'Sem categoria'; cats[k] = (cats[k] || 0) + Number(c.hours); }); body = `<div class="card"><h3>Horas complementares <button class="btn sm primary" data-act="comp-add">+ Atividade</button></h3><div class="kpi-row"><div class="stat"><b>${st.comp}h</b><span>Acumuladas</span></div><div class="stat"><b>${st.compGoal || '—'}h</b><span>Meta</span></div><div class="stat"><b>${st.compGoal ? Math.max(0, st.compGoal - st.comp) + 'h' : '—'}</b><span>Faltam</span></div></div>${st.compGoal ? `<div class="bar" style="margin:.75rem 0"><i style="width:${Math.min(100, (st.comp / st.compGoal) * 100)}%"></i></div>` : '<p class="small muted">Defina a meta em Minha graduação → Editar dados.</p>'}<ul class="list">${Object.entries(cats).map(([k, v]) => `<li><b class="grow">${esc(k)}</b>${v}h</li>`).join('') || '<li class="muted">Nenhuma atividade registrada.</li>'}</ul></div>`; }
  else if (t === 'pomodoro') body = `<div class="card" style="text-align:center">${mascot(pomo.mode === 'foco' ? 'states/estudando.png' : 'states/pausa.png', '', '')}<div class="tabs" style="justify-content:center">${[['foco', 'Foco'], ['curta', 'Pausa curta'], ['longa', 'Pausa longa']].map(([k, l]) => `<button class="${pomo.mode === k ? 'on' : ''}" data-act="pomo-mode" data-m="${k}">${l}</button>`).join('')}</div><div class="timer" id="pomo-time" aria-live="off">${fmtT(pomo.remaining)}</div><div class="row" style="justify-content:center"><button class="btn primary" data-act="pomo-toggle">${pomo.running ? 'Pausar' : 'Iniciar'}</button><button class="btn" data-act="pomo-reset">Reiniciar</button></div><p class="small muted" style="margin-top:.75rem">Ciclos de foco hoje: ${db.studyLog.filter((l) => l.source === 'pomodoro' && l.date === today()).length}</p><div class="row small" style="justify-content:center">${['foco', 'curta', 'longa'].map((m) => `<label>${m} (min) <input type="number" min="1" max="180" style="width:4.5rem" value="${pomo.len[m]}" data-act="pomo-len" data-m="${m}"></label>`).join('')}</div></div>`;
  else if (t === 'cronometro') { const tot = sw.acc + (sw.running ? Date.now() - sw.start : 0); const week = db.studyLog.filter((l) => l.date >= addDays(today(), -6)).reduce((a, l) => a + Number(l.minutes), 0); body = `<div class="card" style="text-align:center"><div class="timer" id="sw-time">${fmtT(tot / 1000)}</div><div class="row" style="justify-content:center"><select data-act="sw-subject" aria-label="Matéria" style="width:auto">${subjOptions('Matéria (opcional)').map(([v, l]) => `<option value="${v}" ${sw.subject === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select><button class="btn primary" data-act="sw-toggle">${sw.running ? 'Pausar' : 'Iniciar'}</button><button class="btn" data-act="sw-reset">Zerar</button><button class="btn" data-act="sw-save">Salvar sessão</button></div><p class="small muted" style="margin-top:.75rem">Estudo nos últimos 7 dias: <b>${Math.floor(week / 60)}h${pad(week % 60)}</b></p></div>`; }
  else if (t === 'checklist') body = `<div class="card"><h3>Checklist <button class="btn sm" data-act="check-clear">Limpar concluídos</button></h3><div class="row"><input id="check-new" placeholder="Novo item…" maxlength="120" style="flex:1" data-enter="check-add"><button class="btn primary" data-act="check-add">Adicionar</button></div>${db.checklist.length ? `<ul class="list">${db.checklist.map((c) => `<li><input type="checkbox" data-act="check-toggle" data-id="${c.id}" ${c.done ? 'checked' : ''} aria-label="${esc(c.text)}"><span class="grow" style="${c.done ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(c.text)}</span><button class="btn sm ghost" data-act="check-del" data-id="${c.id}" aria-label="Remover">✕</button></li>`).join('')}</ul>` : '<p class="muted">Lista vazia.</p>'}</div>`;
  else if (t === 'rotina') body = `<div class="card"><h3>Organizador de rotina <button class="btn sm primary" data-act="routine-add">+ Item</button></h3>${db.routine.length ? DAYS_LONG.map((dn, i) => ({ dn, items: db.routine.filter((r) => r.days.includes(i)).sort((a, b) => toMin(a.start) - toMin(b.start)) })).filter((x) => x.items.length).map((x) => `<h4 style="margin-top:.75rem">${x.dn}</h4><ul class="list">${x.items.map((r) => `<li><b>${esc(r.start)}${r.end ? '–' + esc(r.end) : ''}</b><span class="grow">${esc(r.text)}</span><button class="btn sm ghost" data-act="routine-del" data-id="${r.id}" aria-label="Remover">✕</button></li>`).join('')}</ul>`).join('') : '<p class="muted">Monte sua rotina semanal (sono, estudo, trabalho, lazer).</p>'}</div>`;
  else if (t === 'estudos') { const l = [...db.studyPlan].sort((a, b) => a.date.localeCompare(b.date)); body = `<div class="card"><h3>Planejador de estudos <button class="btn sm primary" data-act="study-add">+ Bloco</button></h3>${l.length ? `<ul class="list">${l.map((s) => `<li><input type="checkbox" data-act="study-toggle" data-id="${s.id}" ${s.done ? 'checked' : ''} aria-label="Feito"><div class="grow"><b style="${s.done ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(s.topic)}</b><span class="small muted">${esc((subjectById(s.subjectId) || {}).name || '')} · ${fmtDate(s.date)} · ${s.minutes} min</span></div><button class="btn sm ghost" data-act="study-del" data-id="${s.id}" aria-label="Remover">✕</button></li>`).join('')}</ul>` : '<p class="muted">Planeje blocos de estudo por matéria e data.</p>'}</div>`; }
  else if (t === 'gastos') { const month = today().slice(0, 7); const ms = db.expenses.filter((e) => e.date.startsWith(month)); const by = {}; ms.forEach((e) => { by[e.category || 'Outros'] = (by[e.category || 'Outros'] || 0) + Number(e.value); }); body = `<div class="card"><h3>Gastos universitários <button class="btn sm primary" data-act="expense-add">+ Gasto</button></h3><div class="kpi-row"><div class="stat"><b>${money(ms.reduce((a, e) => a + Number(e.value), 0))}</b><span>Neste mês</span></div><div class="stat"><b>${money(db.expenses.reduce((a, e) => a + Number(e.value), 0))}</b><span>Total geral</span></div></div>${Object.keys(by).length ? `<p class="small muted" style="margin-top:.5rem">${Object.entries(by).map(([k, v]) => `${esc(k)}: ${money(v)}`).join(' · ')}</p>` : ''}${db.expenses.length ? `<ul class="list">${[...db.expenses].sort((a, b) => b.date.localeCompare(a.date)).map((e) => `<li><div class="grow"><b>${esc(e.desc)}</b><span class="small muted">${fmtDate(e.date)} · ${esc(e.category || '')}</span></div><b>${money(e.value)}</b><button class="btn sm ghost" data-act="expense-del" data-id="${e.id}" aria-label="Remover">✕</button></li>`).join('')}</ul>` : '<p class="muted">Nenhum gasto registrado.</p>'}</div>`; }
  return `<div class="page-head"><h1>Ferramentas</h1></div><div class="tabs">${TOOLS.map(([k, l]) => `<button class="${t === k ? 'on' : ''}" data-act="tool" data-t="${k}">${l}</button>`).join('')}</div>${body}`;
}

// ============ CONFIGURAÇÕES ============
actions['settings-save'] = () => {
  const g = (id) => $('#' + id);
  const mf = Number(g('s-freq').value), pass = Number(g('s-pass').value), scale = Number(g('s-scale').value);
  if (!(mf > 0 && mf <= 100)) return toast('Frequência mínima deve estar entre 1 e 100.', 'err');
  if (!(scale > 0) || !(pass >= 0 && pass <= scale)) return toast('Média de aprovação deve ficar entre 0 e a nota máxima.', 'err');
  Object.assign(db.settings, { name: g('s-name').value.trim().slice(0, 40), minFreq: mf, pass, scale, justifiedCounts: g('s-just').checked, theme: g('s-theme').value });
  save(); applyTheme(); toast('Configurações salvas.'); rerender();
};
actions['export'] = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 1)], { type: 'application/json' })); a.download = `maiannahub-backup-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); toast('Backup baixado.'); };
actions['import'] = (el) => {
  const f = el.files[0]; if (!f) return; if (f.size > 20e6) return toast('Arquivo grande demais.', 'err');
  f.text().then(async (txt) => {
    let d; try { d = JSON.parse(txt); } catch { return toast('Esse arquivo não é um backup válido.', 'err'); }
    if (!d || typeof d !== 'object' || !Array.isArray(d.subjects) || !d.settings) return toast('Esse arquivo não parece um backup do MaiannaHub.', 'err');
    if (await confirmBox('Importar substitui TODOS os dados atuais por os do backup. Continuar?', 'Importar')) { replaceDb(d); applyTheme(); toast('Backup importado.'); rerender(); }
  });
};
actions['reset'] = async () => { if (await confirmBox('Apagar TODOS os dados deste navegador? Faça um backup antes. Não dá para desfazer.', 'Apagar tudo')) { replaceDb({}); applyTheme(); toast('Dados apagados.'); location.hash = '#/dashboard'; rerender(); } };

export function settingsPage() {
  const s = db.settings;
  return `<div class="page-head"><h1>Configurações</h1></div><div class="grid g2">
  <section class="card"><h2>Preferências e regras</h2><div class="grid-form"><div class="field"><label for="s-name">Seu nome</label><input id="s-name" value="${esc(s.name)}" maxlength="40"></div>
  <div class="field"><label for="s-theme">Tema</label><select id="s-theme">${[['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']].map(([v, l]) => `<option value="${v}" ${s.theme === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
  <div class="field"><label for="s-freq">Frequência mínima (%)</label><input id="s-freq" type="number" min="1" max="100" value="${s.minFreq}"></div>
  <div class="field"><label for="s-pass">Média de aprovação padrão</label><input id="s-pass" type="number" step="any" value="${s.pass}"></div>
  <div class="field"><label for="s-scale">Nota máxima padrão</label><input id="s-scale" type="number" step="any" value="${s.scale}"></div>
  <div class="field full"><label class="inline"><input id="s-just" type="checkbox" ${s.justifiedCounts ? 'checked' : ''}> Falta justificada conta no limite de faltas</label><small>Regras variam por instituição/curso — ajuste ao que vale para você. Também dá para definir média e pesos por matéria.</small></div></div>
  <div class="actions"><button class="btn primary" data-act="settings-save">Salvar</button></div></section>
  <section class="card"><h2>Seus dados</h2><p>Tudo fica salvo <b>neste navegador</b> (sem conta e sem servidor). Se limpar os dados do navegador ou trocar de aparelho, os dados não vão junto — por isso faça backups.</p>
  <div class="row"><button class="btn primary" data-act="export">Exportar backup</button><label class="btn">Importar backup<input type="file" accept="application/json,.json" data-act="import" hidden></label><button class="btn danger" data-act="reset">Apagar tudo</button></div>
  <p class="small muted" style="margin-top:1rem">Contagem: ${db.subjects.length} matérias · ${db.attendance.length} registros de frequência · ${db.tasks.length} atividades · ${db.notes.length} anotações.</p></section></div>`;
}
