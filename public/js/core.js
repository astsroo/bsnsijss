// Núcleo: armazenamento local, utilitários de UI (modal, formulário, toast) e mascote.
const KEY = 'maiannahub.v1';
const OLD_KEY = 'unihub.v1'; // nome antigo: migra dados se existirem

const defaults = () => ({
  v: 1,
  settings: { name: '', minFreq: 75, justifiedCounts: false, pass: 7, scale: 10, theme: 'auto', courseName: '', institution: '', matrix: '', totalHours: 0, compGoal: 0, semesterNow: '' },
  subjects: [], attendance: [], assessments: [], tasks: [], events: [], notes: [],
  courses: [], compHours: [], expenses: [], checklist: [], routine: [], studyPlan: [], studyLog: [],
  shortcuts: [], links: [], noteCategories: [],
});

function load() {
  try {
    const raw = localStorage.getItem(KEY) || localStorage.getItem(OLD_KEY);
    if (raw) { const d = JSON.parse(raw); const base = defaults(); return { ...base, ...d, settings: { ...base.settings, ...(d.settings || {}) } }; }
  } catch (e) { console.warn('Falha ao ler dados salvos', e); }
  return defaults();
}

export const db = load();
let saveErrorShown = false;
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); saveErrorShown = false; }
  catch (e) { if (!saveErrorShown) { toast('Não consegui salvar no navegador (armazenamento bloqueado ou cheio). Use Configurações → Exportar backup.', 'err'); saveErrorShown = true; } }
}
export function replaceDb(data) {
  const base = defaults();
  for (const k of Object.keys(db)) delete db[k];
  Object.assign(db, base, data, { settings: { ...base.settings, ...(data.settings || {}) } });
  save();
}
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// URL só http(s) — evita "javascript:" em links cadastrados pelo usuário
export const safeUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };

// ---------- Mascote ----------
const M = 'assets/mascot/';
export const mascot = (path, cls = '', alt = '') =>
  `<img class="mascot ${cls}" src="${M}${path}" alt="${esc(alt)}" ${alt ? '' : 'aria-hidden="true"'} loading="lazy" decoding="async">`;
export const emptyState = (img, title, text, actionHtml = '') =>
  `<div class="empty">${mascot(img, 'empty-img')}<h3>${esc(title)}</h3><p>${esc(text)}</p>${actionHtml}</div>`;

// ---------- Toast ----------
export function toast(msg, type = 'ok', img) {
  let box = $('#toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
  const t = document.createElement('div');
  t.className = 'toast ' + type;
  t.innerHTML = (img ? mascot(img, 'toast-img') : '') + `<span>${esc(msg)}</span>`;
  box.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 3600);
}

// ---------- Modal ----------
let lastFocus = null;
export function openModal(html, { wide = false, onMount } = {}) {
  closeModal(true);
  lastFocus = document.activeElement;
  const root = $('#modal-root');
  root.innerHTML = `<div class="overlay" data-close><div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div></div>`;
  const ov = $('.overlay', root);
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) closeModal(); });
  document.addEventListener('keydown', escClose);
  const first = $('input:not([type=hidden]),select,textarea,button.primary', root);
  if (first) first.focus();
  if (onMount) onMount(root);
}
function escClose(e) { if (e.key === 'Escape') closeModal(); }
export function closeModal(silent) {
  const root = $('#modal-root'); if (!root) return;
  root.innerHTML = '';
  document.removeEventListener('keydown', escClose);
  if (!silent && lastFocus && lastFocus.focus) lastFocus.focus();
}
export function confirmBox(msg, okLabel = 'Excluir') {
  return new Promise((res) => {
    openModal(`<h3>Confirmar</h3><p>${esc(msg)}</p><div class="actions"><button class="btn" data-no>Cancelar</button><button class="btn danger" data-yes>${esc(okLabel)}</button></div>`,
      { onMount: (r) => { $('[data-yes]', r).onclick = () => { closeModal(); res(true); }; $('[data-no]', r).onclick = () => { closeModal(); res(false); }; } });
  });
}

// ---------- Formulário genérico ----------
const DAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const DAYS_SHORT = DAYS;
export const DAYS_LONG = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

function fieldHtml(f, v) {
  const val = v ?? f.def ?? '';
  const id = 'f_' + f.k;
  const req = f.required ? ' required' : '';
  let input = '';
  if (f.type === 'textarea') input = `<textarea id="${id}" name="${f.k}" rows="${f.rows || 3}"${req} placeholder="${esc(f.ph || '')}">${esc(val)}</textarea>`;
  else if (f.type === 'select') input = `<select id="${id}" name="${f.k}"${req}>${f.options.map(([ov, ol]) => `<option value="${esc(ov)}" ${String(ov) === String(val) ? 'selected' : ''}>${esc(ol)}</option>`).join('')}</select>`;
  else if (f.type === 'days') {
    const sel = Array.isArray(v) ? v : (f.def || []);
    input = `<div class="chips">${DAYS.map((d, i) => `<label class="chip"><input type="checkbox" name="${f.k}" value="${i}" ${sel.includes(i) ? 'checked' : ''}><span>${d}</span></label>`).join('')}</div>`;
  } else if (f.type === 'check') input = `<label class="inline"><input type="checkbox" id="${id}" name="${f.k}" ${val ? 'checked' : ''}> ${esc(f.checkLabel || '')}</label>`;
  else input = `<input id="${id}" name="${f.k}" type="${f.type || 'text'}" value="${esc(val)}"${req}${f.min != null ? ` min="${f.min}"` : ''}${f.max != null ? ` max="${f.max}"` : ''}${f.step ? ` step="${f.step}"` : ''}${f.maxlength ? ` maxlength="${f.maxlength}"` : ''} placeholder="${esc(f.ph || '')}" ${f.list ? `list="${id}_l"` : ''}>${f.list ? `<datalist id="${id}_l">${f.list.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>` : ''}`;
  return `<div class="field ${f.full ? 'full' : ''}"><label for="${id}">${esc(f.label)}${f.required ? ' *' : ''}</label>${input}${f.hint ? `<small>${esc(f.hint)}</small>` : ''}</div>`;
}

export function formModal({ title, fields, values = {}, submitLabel = 'Salvar', onSave, wide = true, extra = '' }) {
  openModal(`<h3>${esc(title)}</h3><form novalidate><div class="grid-form">${fields.map((f) => fieldHtml(f, values[f.k])).join('')}</div>${extra}<p class="form-err" role="alert" hidden></p><div class="actions"><button type="button" class="btn" data-cancel>Cancelar</button><button class="btn primary" type="submit">${esc(submitLabel)}</button></div></form>`, {
    wide,
    onMount: (root) => {
      const form = $('form', root); const err = $('.form-err', root);
      $('[data-cancel]', root).onclick = () => closeModal();
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const out = {};
        for (const f of fields) {
          if (f.type === 'days') out[f.k] = $$(`input[name="${f.k}"]:checked`, form).map((x) => Number(x.value));
          else if (f.type === 'check') out[f.k] = form.elements[f.k].checked;
          else {
            let v = form.elements[f.k].value.trim();
            if (f.required && v === '') { return showErr(`Preencha o campo "${f.label}".`, form.elements[f.k]); }
            if (f.type === 'number' && v !== '') {
              const n = Number(v.replace(',', '.'));
              if (isNaN(n)) return showErr(`"${f.label}" precisa ser um número.`, form.elements[f.k]);
              if (f.min != null && n < f.min) return showErr(`"${f.label}" deve ser no mínimo ${f.min}.`, form.elements[f.k]);
              if (f.max != null && n > f.max) return showErr(`"${f.label}" deve ser no máximo ${f.max}.`, form.elements[f.k]);
              v = n;
            }
            out[f.k] = v;
          }
        }
        const problem = onSave(out);
        if (typeof problem === 'string') return showErr(problem);
        closeModal();
      });
      function showErr(m, el) { err.textContent = m; err.hidden = false; if (el) el.focus(); return false; }
    },
  });
}

export const statusLabel = { pendente: 'Pendente', andamento: 'Em andamento', concluida: 'Concluída', atrasada: 'Atrasada' };
export const SUBJECT_COLORS = ['#c4506f', '#7a5c8e', '#4f7f8c', '#c98a3d', '#5f8a5a', '#a0524a', '#5a6fa8', '#8a6a4f'];

// ---------- Tema ----------
export function applyTheme() {
  const t = db.settings.theme;
  document.documentElement.dataset.theme = t === 'auto' ? '' : t;
}

// ---------- Re-render e ações (delegação de cliques) ----------
let _render = () => {};
export const setRenderer = (f) => { _render = f; };
export const rerender = () => _render();
export const actions = {};
