// Teste de navegador (Playwright). Uso: node tests/e2e.cjs [url]   (servidor estático em public/ precisa estar rodando)
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:8765/';
const SHOT = process.env.SHOT_DIR || '/tmp';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()));
  await page.goto(URL); await page.waitForSelector('#app:not([hidden])');
  ok(await page.locator('h1').first().innerText().then((t) => /Bom dia|Boa tarde|Boa noite/.test(t)), 'dashboard com saudação');
  // todas as rotas renderizam sem tela de erro
  for (const r of ['dashboard', 'materias', 'frequencia', 'tarefas', 'notas', 'calendario', 'anotacoes', 'graduacao', 'ferramentas', 'atalhos', 'configuracoes']) {
    await page.goto(URL + '#/' + r); await page.waitForTimeout(80);
    const t = await page.locator('main').innerText();
    ok(!/Algo deu errado/.test(t) && t.length > 20, 'rota vazia/estado ok: ' + r);
  }
  // criar matéria
  await page.goto(URL + '#/materias'); await page.click('text=+ Cadastrar primeira matéria');
  await page.fill('#f_name', 'Cálculo I'); await page.fill('#f_code', 'MAT01'); await page.fill('#f_hours', '60');
  await page.check('input[name=days][value="1"]'); await page.check('input[name=days][value="3"]');
  await page.fill('#f_start', '08:00'); await page.fill('#f_end', '09:40'); await page.fill('#f_room', '101');
  await page.click('.modal button[type=submit]');
  await page.waitForSelector('text=Cálculo I');
  ok(true, 'matéria criada');
  // duplicada deve ser barrada
  await page.click('text=+ Nova matéria'); await page.fill('#f_name', 'cálculo i'); await page.fill('#f_hours', '30'); await page.click('.modal button[type=submit]');
  ok(await page.locator('.form-err').innerText().then((t) => /Já existe/.test(t)), 'duplicidade bloqueada'); await page.click('[data-cancel]');
  // validação: campo obrigatório
  await page.click('text=+ Nova matéria'); await page.click('.modal button[type=submit]');
  ok(await page.locator('.form-err').innerText().then((t) => /Preencha/.test(t)), 'validação de obrigatório'); await page.click('[data-cancel]');
  // detalhe + frequência: 1 falta = 100 min
  await page.click('a.card:has-text("Cálculo I")'); await page.click('button[role=tab]:has-text("Frequência")');
  await page.click('text=+ Registrar aula'); await page.selectOption('#f_status', 'ausente'); await page.click('.modal button[type=submit]');
  await page.waitForSelector('text=Limite de faltas');
  const txt = await page.locator('main').innerText();
  ok(/9\s*\n?Limite de faltas/.test(txt) || /Limite de faltas/.test(txt), 'limite de faltas exibido');
  ok(/1h40|1,7h|1,67/.test(txt.replace(/\s+/g, ' ')) || /1,7h/.test(txt), 'horas perdidas = 100 min (1,7h)');
  ok(/8\s*\n?Faltas disponíveis/.test(txt), '8 faltas disponíveis após 1 falta de 100 min');
  // avaliações e notas
  await page.click('button[role=tab]:has-text("Avaliações")'); await page.click('text=+ Avaliação');
  await page.fill('#f_name', 'P1'); await page.fill('#f_score', '6'); await page.fill('#f_weight', '30'); await page.click('.modal button[type=submit]');
  await page.click('text=+ Avaliação'); await page.fill('#f_name', 'P2'); await page.fill('#f_score', '8'); await page.fill('#f_weight', '30'); await page.click('.modal button[type=submit]');
  await page.click('button[role=tab]:has-text("Notas")');
  const g = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  ok(/7,00 Média ponderada/.test(g), 'média ponderada 7,00');
  ok(/7,00 Nota necessária/.test(g), 'nota necessária 7,00');
  ok(/9 → 7,80/.test(g) && /5 → 6,20/.test(g), 'simulação 5/7/9');
  await page.fill('[data-sim]', '10'); ok(/média final 8,20/.test(await page.locator('[id^=simout]').innerText()), 'simulação personalizada ao vivo');
  // tarefa
  await page.goto(URL + '#/tarefas'); await page.click('text=+ Nova atividade >> nth=0'); await page.fill('#f_title', 'Lista 1');
  await page.selectOption('#f_priority', 'alta'); await page.fill('#f_due', '2020-01-01'); await page.click('.modal button[type=submit]');
  ok(await page.locator('main').innerText().then((t) => /Atrasada/.test(t)), 'tarefa vencida vira Atrasada');
  await page.check('input[data-act=task-toggle]'); ok(await page.locator('main').innerText().then((t) => /Concluída/.test(t)), 'concluir tarefa');
  // nota
  await page.goto(URL + '#/anotacoes'); await page.click('text=+ Nova anotação >> nth=0'); await page.fill('#f_title', 'Limites'); await page.fill('#f_body', 'lim x->0'); await page.click('.modal button[type=submit]');
  await page.fill('input[type=search]', 'xyz'); ok(await page.locator('main').innerText().then((t) => /Nada encontrado/.test(t)), 'busca sem resultado');
  await page.fill('input[type=search]', 'lim'); ok(await page.locator('main').innerText().then((t) => /Limites/.test(t)), 'busca encontra anotação');
  // evento + calendário
  await page.goto(URL + '#/calendario'); await page.click('text=+ Evento >> nth=0'); await page.fill('#f_title', 'Semana acadêmica'); await page.click('.modal button[type=submit]');
  ok(await page.locator('.cal').innerText().then((t) => /Semana acadêmica/.test(t)), 'evento no calendário mensal');
  for (const v of ['Semana', 'Dia', 'Mês']) { await page.click(`.tabs button:has-text("${v}")`); }
  // graduação
  await page.goto(URL + '#/graduacao'); await page.click('text=+ Primeira disciplina'); await page.fill('#f_name', 'Álgebra'); await page.fill('#f_code', 'MAT02'); await page.fill('#f_hours', '60'); await page.fill('#f_prereq', 'MAT01'); await page.click('.modal button[type=submit]');
  ok(await page.locator('main').innerText().then((t) => /falta: mat01/.test(t)), 'pré-requisito pendente sinalizado');
  // persistência
  await page.reload(); await page.waitForSelector('#app:not([hidden])'); await page.goto(URL + '#/materias');
  ok(await page.locator('main').innerText().then((t) => /Cálculo I/.test(t)), 'dados persistem após recarregar');
  // ferramentas
  await page.goto(URL + '#/ferramentas'); await page.fill('#cm-lines', '7 ; 30\n5 ; 30'); await page.fill('#cm-rest', '40');
  ok(await page.locator('#cm-out').innerText().then((t) => /6,00/.test(t)), 'calculadora de média');
  await page.click('button:has-text("Calc. de frequência")'); ok(await page.locator('#cf-out').innerText().then((t) => /Limite: 9/.test(t)), 'calculadora de frequência');
  await page.click('button:has-text("Pomodoro")'); await page.click('text=Iniciar'); await page.waitForTimeout(1300);
  ok(await page.locator('#pomo-time').innerText().then((t) => t !== '25:00'), 'pomodoro contando'); await page.click('text=Pausar');
  await page.click('button:has-text("Checklist")'); await page.fill('#check-new', 'Estudar'); await page.press('#check-new', 'Enter'); ok(await page.locator('main').innerText().then((t) => /Estudar/.test(t)), 'checklist');
  await page.click('button:has-text("Gastos")'); await page.click('text=+ Gasto >> nth=0'); await page.fill('#f_desc', 'Xerox'); await page.fill('#f_value', '12.5'); await page.click('.modal button[type=submit]'); ok(await page.locator('main').innerText().then((t) => /R\$\s?12,50/.test(t)), 'gastos');
  // atalhos oficiais
  await page.goto(URL + '#/atalhos');
  const hrefs = await page.locator('main a[target=_blank]').evaluateAll((a) => a.map((x) => x.href));
  ok(['https://sigaa.ufba.br/', 'https://www.ufba.br/', 'https://sipac.ufba.br/', 'https://moodle.ufba.br/'].every((u) => hrefs.includes(u)), 'atalhos oficiais UFBA');
  // dashboard com dados + screenshots
  await page.goto(URL + '#/dashboard'); await page.waitForTimeout(300);
  await page.screenshot({ path: SHOT + '/desktop-dashboard.png', fullPage: true });
  await page.goto(URL + '#/materias'); await page.screenshot({ path: SHOT + '/desktop-materias.png' });
  // mobile
  const m = await browser.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2 }); const mp = await m.newPage();
  mp.on('console', (x) => { if (x.type() === 'error') errors.push('mobile: ' + x.text()); });
  await mp.goto(URL); await mp.waitForSelector('#app:not([hidden])'); await mp.evaluate((d) => localStorage.setItem('maiannahub.v1', d), await page.evaluate(() => localStorage.getItem('maiannahub.v1'))); await mp.reload(); await mp.waitForTimeout(900);
  ok(await mp.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'mobile sem rolagem horizontal (dashboard)');
  await mp.screenshot({ path: SHOT + '/mobile-dashboard.png', fullPage: true });
  ok(await mp.locator('#tabbar').isVisible(), 'barra inferior visível no celular'); await mp.click('#more-btn'); await mp.waitForTimeout(400); await mp.screenshot({ path: SHOT + '/mobile-menu.png' });
  for (const r of ['materias', 'calendario', 'graduacao', 'ferramentas']) { await mp.goto(URL + '#/' + r); await mp.waitForTimeout(100); ok(await mp.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'mobile sem rolagem horizontal: ' + r); }
  ok(errors.length === 0, 'sem erros no console' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
  await browser.close();
  console.log(fails ? `\n${fails} FALHA(S)` : '\nTODOS OS TESTES PASSARAM'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('ERRO NO TESTE', e); process.exit(2); });
