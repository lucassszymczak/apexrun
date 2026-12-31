// Atmosfera (30/12/2026): prints e checagens do visual novo, nos dois temas, em 360, 390 e 1440 px,
// com os dados sintéticos (nada do Lucas). Prints do tamanho da tela (o que a pessoa vê), no topo e
// no fim da rolagem. Confere em cada tela:
//  - no máximo um número principal (.f-heroi) — critério 3;
//  - nada escondido atrás da barra inferior no fim da rolagem e nada vazando para os lados — critério 7;
//  - no máximo 6 elementos com desfoque visíveis ao mesmo tempo;
//  - com "Reduzir transparência", nenhum backdrop-filter ativo e nenhuma textura — critério 11;
//  - a textura certa em cada tema e o tema "Conforme o sol" trocando no nascer e no pôr.
// Uso: node scripts/atmosfera-app.mjs <pasta>   (ROTAS=hoje,treinos  TAMANHOS=pequeno,celular,computador)
import { spawn } from 'node:child_process';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { GOLDEN_NOW, GOLDEN_TZ } from '../analise/golden/env.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(resolve(root, 'package.json'));
const { chromium } = require('playwright');
const out = resolve(process.argv[2] || join(tmpdir(), 'apex-atmosfera')); mkdirSync(out, { recursive: true });
const payload = readFileSync(resolve(root, 'analise/golden/sintetico.state.json'), 'utf8');
const PORT = +(process.env.PORTA || 5198);
const ROTAS = process.env.ROTAS ? process.env.ROTAS.split(',') : ['hoje', 'treinos', 'progresso', 'treino/syn22', 'treino/synBike2', 'mais/config'];
const TAMS = { pequeno: { width: 360, height: 780 }, celular: { width: 390, height: 844 }, computador: { width: 1440, height: 900 } };
const tams = (process.env.TAMANHOS || 'pequeno,celular,computador').split(',');

let pass = 0, fail = 0;
const ok = (n, c, got) => { if (c) pass++; else fail++; if (!c || process.env.VERBOSO) console.log(`  ${c ? '✓' : '✗'} ${n}` + (got !== undefined ? `  (${got})` : '')); };

async function seedTracksInPage() {
  const E = await import('/analise/engine.mjs');
  const S = await import('/analise/golden/synthetic.mjs');
  const T = await import('/analise/app/track.ts');
  const D = await import('/analise/app/db.ts');
  const jobs = [];
  S.buildSynthetic(E, { onMessages: (id, m) => jobs.push([id, m]) });
  for (const [id, m] of jobs) await D.putTrack(id, T.buildTrack(m));
  return jobs.length;
}

// checagens dentro da página
function checa() {
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const herois = [...document.querySelectorAll('.f-heroi')].filter(vis).length;
  const nav = document.querySelector('.bottomnav');
  const navTop = nav && vis(nav) ? nav.getBoundingClientRect().top : innerHeight;
  // fim da rolagem: o último conteúdo tem de terminar acima da barra
  const main = document.querySelector('.tv') ? null : document.querySelector('.main'); // Treino: a gaveta rola por dentro
  let ultimo = 0;
  if (main) for (const el of main.children) { /* blocos do topo: o que fica dentro de uma sanfona fechada não conta */ if (!vis(el) || getComputedStyle(el).position === 'fixed') continue; const r = el.getBoundingClientRect(); if (r.bottom > ultimo) ultimo = r.bottom; }
  const vaza = document.documentElement.scrollWidth > innerWidth + 1;
  const emTela = (el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
  const blur = [...document.querySelectorAll('body *')].filter((el) => { const f = getComputedStyle(el).backdropFilter || getComputedStyle(el).webkitBackdropFilter; return f && f !== 'none' && vis(el) && emTela(el); }).length
    + (getComputedStyle(document.querySelector('.app') || document.body, '::before').backdropFilter !== 'none' && parseFloat(getComputedStyle(document.querySelector('.app') || document.body, '::before').height) > 0 ? 1 : 0);
  const blurTotal = [...document.querySelectorAll('body *')].filter((el) => { const f = getComputedStyle(el).backdropFilter; return f && f !== 'none'; }).length;
  const bb = getComputedStyle(document.body, '::before'); const textura = bb.display === 'none' ? 'none' : bb.backgroundImage;
  return { herois, navTop, ultimo, vaza, blur, blurTotal, textura };
}

const vite = spawn(process.execPath, [resolve(root, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
await new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('vite não subiu')), 30000);
  vite.stdout.on('data', (b) => { if (/Local:/.test(String(b))) { clearTimeout(t); res(); } });
  vite.on('exit', (c) => rej(new Error('vite saiu ' + c)));
});
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const erros = [];
try {
  for (const tema of ['escuro', 'claro']) for (const dev of tams) {
    const vp = TAMS[dev];
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: +(process.env.ESCALA || 1), timezoneId: GOLDEN_TZ, locale: 'pt-BR', reducedMotion: 'reduce' });
    await ctx.addInitScript(([p, t]) => {
      try { if (!sessionStorage.getItem('__atm')) { localStorage.clear(); localStorage.setItem('apex.analise.v1', p); localStorage.setItem('apex.tema', t); sessionStorage.setItem('__atm', '1'); } } catch (e) {}
    }, [payload, tema]);
    const page = await ctx.newPage();
    await page.route(/^https:\/\//, (r) => r.abort());
    page.on('pageerror', (e) => erros.push(`[${tema} ${dev}] ${e.message}`));
    await page.clock.setFixedTime(new Date(GOLDEN_NOW));
    await page.goto(`http://localhost:${PORT}/analise/#/hoje`);
    await page.waitForSelector('.main > *');
    await page.evaluate(seedTracksInPage);
    await page.reload();
    console.log(`\n== ${tema} · ${dev} (${vp.width} px) ==`);
    for (const r of ROTAS) {
      await page.goto(`http://localhost:${PORT}/analise/#/${r}`);
      await page.waitForSelector('.main > *', { timeout: 15000, state: 'attached' });
      await page.waitForTimeout(400);
      const nome = `${r.replace(/\//g, '-')}-${dev}-${tema}`;
      await page.screenshot({ path: resolve(out, nome + '-1.png') });
      const c1 = await page.evaluate(checa);
      ok(`${r}: no máximo um número principal`, c1.herois <= 1, c1.herois);
      ok(`${r}: nada vaza para os lados`, !c1.vaza);
      ok(`${r}: até 6 desfoques visíveis`, c1.blur <= 6, c1.blur);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(600); // listas que carregam depois (segmentos)
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(150);
      await page.screenshot({ path: resolve(out, nome + '-2.png') });
      const c2 = await page.evaluate(checa);
      ok(`${r}: nada atrás da barra inferior no fim da rolagem`, c2.ultimo <= c2.navTop + 0.5, Math.round(c2.ultimo) + ' ≤ ' + Math.round(c2.navTop));
      ok(`${r}: até 6 desfoques visíveis (fim)`, c2.blur <= 6, c2.blur);
      if (/^treino\/[^/]+$/.test(r) && dev !== 'computador') {
        // gaveta: média e expandida, e o meio da rolagem dela
        const h = page.locator('.tv-handle');
        await h.click(); await page.waitForTimeout(350); await page.screenshot({ path: resolve(out, nome + '-3.png') });
        await h.click(); await page.waitForTimeout(350);
        await page.evaluate(() => { const el = document.querySelector('.tv-panel-in'); el.scrollTop = el.scrollHeight * 0.35; });
        await page.waitForTimeout(200); await page.screenshot({ path: resolve(out, nome + '-4.png') });
        await page.evaluate(() => { const el = document.querySelector('.tv-panel-in'); el.scrollTop = el.scrollHeight * 0.7; });
        await page.waitForTimeout(200); await page.screenshot({ path: resolve(out, nome + '-5.png') });
        const cb = await page.evaluate(checa);
        ok(`${r}: até 6 desfoques visíveis (gaveta aberta)`, cb.blur <= 6, cb.blur);
        await h.click(); await page.waitForTimeout(300);
      }
      if (/^treino\/[^/]+$/.test(r)) ok(`${r}: o mapa é o fundo (sem textura)`, c2.textura === 'none', c2.textura.slice(0, 60));
      else if (r === 'progresso/calor') ok(`${r}: o mapa é o fundo (sem textura)`, c2.textura === 'none');
      else ok(`${r}: textura do tema`, new RegExp(tema === 'escuro' ? 'escuro' : 'claro').test(c2.textura), c2.textura.slice(0, 60));
    }
    // Reduzir transparência (critério 11)
    if (dev === 'celular') {
      await page.goto(`http://localhost:${PORT}/analise/#/hoje`);
      await page.evaluate(async () => { const T = await import('/analise/app/theme.ts'); T.setTransparenciaReduzida(true); });
      await page.waitForTimeout(200);
      const c = await page.evaluate(checa);
      ok('Reduzir transparência: nenhum backdrop-filter ativo', c.blurTotal === 0 && c.blur === 0, c.blurTotal);
      ok('Reduzir transparência: nenhuma textura', c.textura === 'none', c.textura);
      await page.screenshot({ path: resolve(out, `sem-transparencia-${tema}.png`) });
      await page.evaluate(async () => { const T = await import('/analise/app/theme.ts'); T.setTransparenciaReduzida(false); });
    }
    await ctx.close();
  }

  // pedido do sistema por menos transparência ou mais contraste
  for (const [nome, opc] of [['prefers-contrast: more', { contrast: 'more' }]]) {
    const ctx = await browser.newContext({ viewport: TAMS.celular, timezoneId: GOLDEN_TZ, locale: 'pt-BR', ...opc });
    await ctx.addInitScript((p) => { try { if (!sessionStorage.getItem('__atm')) { localStorage.clear(); localStorage.setItem('apex.analise.v1', p); localStorage.setItem('apex.tema', 'escuro'); sessionStorage.setItem('__atm', '1'); } } catch (e) {} }, payload);
    const page = await ctx.newPage(); await page.route(/^https:\/\//, (r) => r.abort());
    await page.clock.setFixedTime(new Date(GOLDEN_NOW));
    await page.goto(`http://localhost:${PORT}/analise/#/hoje`); await page.waitForSelector('.main > *');
    const c = await page.evaluate(checa);
    ok(`${nome}: sem desfoque e sem textura`, c.blurTotal === 0 && c.textura === 'none', c.blurTotal + ' · ' + c.textura);
    await ctx.close();
  }

  // Conforme o sol: Curitiba (ponto escolhido à mão), 30/12/2026 — troca no nascer (5h28) e no pôr (19h10)
  console.log('\n== conforme o sol ==');
  {
    const ctx = await browser.newContext({ viewport: TAMS.celular, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' });
    const st = JSON.parse(payload); st.athlete = { ...st.athlete, treino: { ...(st.athlete.treino || {}), local: 'mapa' } };
    await ctx.addInitScript((p) => {
      Object.defineProperty(navigator, 'webdriver', { get: () => false }); // caminho real (não o dos testes antigos)
      try { if (!sessionStorage.getItem('__atm')) { localStorage.clear(); localStorage.setItem('apex.analise.v1', p); localStorage.setItem('apex.previsao.ponto', JSON.stringify({ lat: -25.43, lon: -49.27 })); sessionStorage.setItem('__atm', '1'); } } catch (e) {}
    }, JSON.stringify(st));
    const page = await ctx.newPage(); await page.route(/^https:\/\//, (r) => r.abort());
    await page.clock.install({ time: new Date('2026-12-30T05:20:00-03:00') });
    await page.goto(`http://localhost:${PORT}/analise/#/hoje`); await page.waitForSelector('.main > *');
    await page.waitForTimeout(1500);
    const tema = () => page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    ok('primeira abertura: passa para "Conforme o sol"', (await page.evaluate(() => localStorage.getItem('apex.tema'))) === 'sol');
    ok('primeira abertura: o aviso aparece', await page.getByText('O tema agora segue o sol: claro de dia, escuro à noite. Mude em Configurações › Aparência.').count() === 1);
    ok('5h20: escuro', (await tema()) === 'dark', await tema());
    await page.clock.runFor(10 * 60000);
    ok('5h30 (depois do nascer, 5h28): claro', (await tema()) === 'light', await tema());
    // com uma folha aberta, espera fechar
    await page.clock.setFixedTime(new Date('2026-12-30T19:05:00-03:00')); await page.clock.runFor(61000);
    await page.locator('.main button.kpi:visible').first().click();
    await page.clock.setFixedTime(new Date('2026-12-30T19:15:00-03:00')); await page.clock.runFor(61000);
    ok('19h15 com a Folha do KPI aberta: continua claro', (await tema()) === 'light', await tema());
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    ok('fechou a folha: escuro (depois do pôr, 19h10)', (await tema()) === 'dark', await tema());
    const meta = await page.evaluate(() => [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.getAttribute('content')).join(','));
    ok('theme-color do escuro: #1E2022', meta === '#1E2022,#1E2022', meta);
    ok('nascer e pôr guardados para a próxima abertura', /"n":328,"p":1150/.test(await page.evaluate(() => localStorage.getItem('apex.sol'))), await page.evaluate(() => localStorage.getItem('apex.sol')));
    await ctx.close();
  }
} finally {
  await browser.close();
  vite.kill();
}
ok('nenhum erro de página', !erros.length, erros.slice(0, 3).join(' | '));
console.log(`\n=== RESULTADO: ${pass} passaram, ${fail} falharam ===`);
process.exit(fail ? 1 : 0);
