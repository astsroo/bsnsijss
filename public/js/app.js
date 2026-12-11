// MaiannaHub — roteador, navegação e delegação de eventos.
import { db, save, esc, $, $$, mascot, actions, setRenderer, applyTheme, emptyState, toast } from './core.js';
import { dashboard, subjectsPage, subjectDetail, attendancePage, gradesPage, simInput, ui } from './pages1.js';
import { tasksPage, calendarPage, notesPage, degreePage, shortcutsPage, toolsPage, settingsPage, inputHandlers, toolsMount } from './pages2.js';

const NAV = [
  ['dashboard', 'Início', '⌂'], ['materias', 'Matérias', '▤'], ['frequencia', 'Frequência', '✓'], ['tarefas', 'Atividades', '☰'], ['notas', 'Notas', '％'],
  ['calendario', 'Calendário', '▦'], ['anotacoes', 'Anotações', '✎'], ['graduacao', 'Minha graduação', '✦'], ['ferramentas', 'Ferramentas', '⚒'], ['atalhos', 'Atalhos', '↗'], ['configuracoes', 'Configurações', '⚙'],
];
const ROUTES = {
  dashboard, materias: (id) => (id ? subjectDetail(id) : subjectsPage()), frequencia: attendancePage, tarefas: tasksPage, notas: gradesPage,
  calendario: calendarPage, anotacoes: notesPage, graduacao: degreePage, ferramentas: toolsPage, atalhos: shortcutsPage, configuracoes: settingsPage,
};
const HEAD_MASCOT = {
  materias: 'academic/mochila-caderno.png', frequencia: 'academic/calendario.png', tarefas: 'academic/checklist.png', notas: 'academic/escrevendo.png',
  calendario: 'academic/relogio.png', anotacoes: 'academic/lendo.png', graduacao: 'academic/livros.png', ferramentas: 'academic/notebook.png',
  atalhos: 'poses/em-pe.png', configuracoes: 'expressions/serena.png',
};
const TAB = [['dashboard', 'Início', '⌂'], ['materias', 'Matérias', '▤'], ['frequencia', 'Frequência', '✓'], ['tarefas', 'Tarefas', '☰']];
const TITLES = Object.fromEntries(NAV.map(([k, l]) => [k, l]));

let lastRoute = '';
// entrada suave: cards sobem em sequência e barras de progresso "enchem"
function animateIn(main) {
  main.classList.remove('enter'); void main.offsetWidth;
  [...main.children].forEach((el, i) => el.style.setProperty('--i', i));
  $$('.grid', main).forEach((g) => [...g.children].forEach((el, i) => el.style.setProperty('--i', i)));
  main.classList.add('enter');
  $$('.bar > i', main).forEach((b) => { const w = b.style.width; b.style.width = '0%'; requestAnimationFrame(() => requestAnimationFrame(() => { b.style.width = w; })); });
}
function render() {
  const [, route = 'dashboard', arg] = location.hash.split('/');
  const key = ROUTES[route] ? route : 'dashboard';
  const main = $('#main');
  const sig = key + '/' + (arg || '');
  const changed = sig !== lastRoute;
  const scroll = window.scrollY;
  if (changed && key === 'materias' && arg) ui.tab = 'geral';
  try { main.innerHTML = ROUTES[key](arg); }
  catch (e) { console.error(e); main.innerHTML = emptyState('states/erro.png', 'Algo deu errado', 'Não consegui mostrar esta página. Seus dados continuam salvos. Tente recarregar.', '<a class="btn primary" href="#/dashboard">Voltar ao início</a>'); }
  $('#side').innerHTML = NAV.map(([k, l, i]) => `<a href="#/${k}" class="${k === key ? 'on' : ''}" ${k === key ? 'aria-current="page"' : ''}><span class="ico" aria-hidden="true">${i}</span>${l}</a>`).join('');
  if (key === 'ferramentas') toolsMount();
  // mascote no cabeçalho de cada página (somente na lista principal, não no detalhe da matéria)
  const head = $('.page-head', main);
  if (head && HEAD_MASCOT[key] && !(key === 'materias' && arg)) head.insertAdjacentHTML('beforeend', mascot(HEAD_MASCOT[key], 'head-mascot', ''));
  $('#tabbar').innerHTML = TAB.map(([k, l, i]) => `<a href="#/${k}" class="${k === key ? 'on' : ''}"><span class="ti" aria-hidden="true">${i}</span>${l}</a>`).join('')
    + `<button type="button" id="more-btn" aria-label="Mais opções"><span class="ti" aria-hidden="true">•••</span>Mais</button>`;
  $('#more-btn').onclick = () => { const o = $('#side').classList.toggle('open'); $('#scrim').classList.toggle('show', o); };
  if (changed) animateIn(main);
  if (changed) { window.scrollTo(0, 0); if (lastRoute) main.focus({ preventScroll: true }); document.title = `${TITLES[key]} · MaiannaHub`; lastRoute = sig; } else window.scrollTo(0, scroll);
  closeMenu();
}
setRenderer(render);
window.addEventListener('hashchange', render);

// ---- menu mobile / tema ----
const closeMenu = () => { $('#side').classList.remove('open'); $('#scrim').classList.remove('show'); $('#menu-btn').setAttribute('aria-expanded', 'false'); };
$('#menu-btn').onclick = () => { const o = $('#side').classList.toggle('open'); $('#scrim').classList.toggle('show', o); $('#menu-btn').setAttribute('aria-expanded', String(o)); };
$('#scrim').onclick = closeMenu;
$('#theme-btn').onclick = () => { const order = ['auto', 'light', 'dark']; db.settings.theme = order[(order.indexOf(db.settings.theme) + 1) % 3]; save(); applyTheme(); toast('Tema: ' + { auto: 'automático', light: 'claro', dark: 'escuro' }[db.settings.theme]); };

// ---- delegação de eventos ----
const isField = (el) => ['SELECT', 'INPUT', 'TEXTAREA'].includes(el.tagName);
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]'); if (!el || isField(el)) return;
  const fn = actions[el.dataset.act]; if (fn) { e.preventDefault(); fn(el, e); }
});
document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-act]'); if (!el || !isField(el)) return;
  const fn = actions[el.dataset.act]; if (fn) fn(el, e);
});
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset && el.dataset.sim) simInput(el);
  else if (el.dataset && el.dataset.on && inputHandlers[el.dataset.on]) inputHandlers[el.dataset.on](el);
});
document.addEventListener('keydown', (e) => {
  const el = e.target;
  if (e.key === 'Enter' && el.dataset && el.dataset.enter) { e.preventDefault(); actions[el.dataset.enter](el); }
  else if ((e.key === 'Enter' || e.key === ' ') && el.getAttribute && el.getAttribute('role') === 'button' && el.dataset.act) { e.preventDefault(); actions[el.dataset.act](el, e); }
});
window.addEventListener('unhandledrejection', (e) => { console.error(e.reason); toast('Ocorreu um erro inesperado.', 'err', 'states/erro.png'); });

// ---- início ----
applyTheme();
$('#app').hidden = false;
render();
setTimeout(() => { const b = $('#boot'); b.classList.add('gone'); setTimeout(() => b.remove(), 400); }, 650);
if ('serviceWorker' in navigator && location.protocol === 'https:') { /* sem service worker nesta versão beta */ }
