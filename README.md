# MaiannaHub (beta) — organização universitária

Site estático (HTML + CSS + JavaScript puro, sem build e sem dependências). **Sem login**: os dados ficam salvos no
`localStorage` do navegador de quem usa. Feito para uso por uma pessoa só.

## O que tem
Início (dashboard) · Matérias (abas: geral, frequência, avaliações, notas, atividades, anotações, arquivos/links) ·
Frequência (cálculo por minutos reais de cada encontro) · Atividades · Notas (média ponderada, nota necessária, simulações) ·
Calendário (mês/semana/dia) · Anotações · Minha graduação (matriz, pré-requisitos, planejador, horas complementares) ·
Atalhos (SIGAA/Portal/SIPAC/Moodle UFBA — só links, sem senhas) · Ferramentas (média, frequência, horas complementares,
Pomodoro, cronômetro, checklist, rotina, planejador de estudos, gastos) · Configurações (regras + backup).

## Rodar no computador
Módulos JS não abrem direto por `file://`; use um servidor estático qualquer:
```
cd public && python3 -m http.server 8765      # abra http://localhost:8765
```
## Publicar grátis
- **Vercel**: suba esta pasta no GitHub → vercel.com → *Add New Project* → importe o repositório → *Deploy*
  (o `vercel.json` já aponta `public` como pasta de saída; não precisa de build).
- **Mais rápido (sem GitHub)**: arraste a pasta `public` em https://app.netlify.com/drop .

## Importante (limites do beta)
- Os dados **não vão para a nuvem**: limpar dados do navegador ou trocar de aparelho apaga tudo. Use **Configurações → Exportar backup** com frequência (e *Importar* no outro aparelho).
- Anexos: só **links** (Drive etc.). Upload de arquivos não existe nesta versão.
- Sem login, sem sincronização entre aparelhos, sem recuperação de senha (não há senha).
- Sem push/notificações; os alertas aparecem dentro do site.

## Testes
- `node --test tests/calc.test.mjs` — cálculos (frequência, notas, graduação).
- `node tests/e2e.cjs` — teste de navegador (Playwright) com o site servido em `http://localhost:8765/`.

## Mascote
`public/assets/mascot/` — recortes da folha original (`tools/slice_mascot.py`, `tools/build_mascot.sh`), sem redesenho;
GIFs em `animations/`. A mascote é sempre exibida com `object-fit: contain`.
