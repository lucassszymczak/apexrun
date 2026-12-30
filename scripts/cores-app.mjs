// Troca da paleta de superfícies: prints, geometria de cada elemento e imagens compartilhadas,
// nos dois temas, em 390 e 1440 px, com os dados sintéticos (nada do Lucas).
// Uso: node scripts/cores-app.mjs <pasta>            → grava prints, geometria e PNGs
//      node scripts/cores-app.mjs <pasta> <antes>    → também compara com a pasta <antes>
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { GOLDEN_NOW, GOLDEN_TZ } from '../analise/golden/env.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(resolve(root, 'package.json'));
const { chromium } = require('playwright');
const [outArg = 'cores', antesArg] = process.argv.slice(2);
const out = resolve(outArg); mkdirSync(out, { recursive: true });
const payload = readFileSync(resolve(root, 'analise/golden/sintetico.state.json'), 'utf8');
const PORT = +(process.env.PORTA || 5197);
// mesmo semeador do scripts/shots.mjs: trajetos do cenário sintético no IndexedDB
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
const ID = 'syn22', BIKE = 'synBike2';
export const ROTAS = ['hoje', 'treinos', `treino/${ID}`, `treino/${BIKE}`, `treino/${ID}/resumo`, `compartilhar/${ID}`, `editar/${ID}`, 'importar', 'coach',
  'progresso', 'progresso/consistencia', 'progresso/calor', 'progresso/corpo', 'progresso/segmentos',
  'mais', 'mais/maratona', 'mais/relatorio', 'mais/recuperacao', 'mais/forca', 'mais/livro', 'mais/config', 'mais/garmin', 'mais/ciclo', 'mais/percurso',
  'mais/plano', 'mais/simulador', 'mais/treino', 'mais/equipamentos', 'mais/retrospectiva'];

const SO = process.env.ROTAS ? process.env.ROTAS.split(',') : null;
const ESTADOS = [
  ['folha-kpi', 'hoje', (p) => p.locator('.main button.kpi:visible').first().click()],
  ['menu-periodo', 'treinos', (p) => p.locator('.tf-per-btn:visible').first().click()],
  ['menu-treino', `treino/${ID}`, (p) => p.getByRole('button', { name: 'Mais opções do treino' }).locator('visible=true').first().click()],
  ['privacidade', `treino/${ID}`, (p) => p.getByRole('button', { name: /Privacidade deste treino/ }).locator('visible=true').first().click()],
  ['sanfona-aberta', 'mais/livro', (p) => p.locator('details.acc > summary').first().click()],
];
const vite = spawn(process.execPath, [resolve(root, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
await new Promise((ok, fail) => {
  const t = setTimeout(() => fail(new Error('vite não subiu')), 30000);
  vite.stdout.on('data', (b) => { if (/Local:/.test(String(b))) { clearTimeout(t); ok(); } });
  vite.on('exit', (c) => fail(new Error('vite saiu ' + c)));
});

// posição e tamanho de cada elemento visível (fora o interior do mapa de ruas, que depende da rede)
function geometria() {
  const r = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('.maplibregl-map') && !el.classList.contains('maplibregl-map')) continue;
    if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
    if (el.closest('.toasts')) continue; // avisos passageiros dependem do tempo, não do layout
    const o = el.getBoundingClientRect();
    if (!o.width && !o.height) continue;
    // área do conteúdo (sem borda e sem espaço interno): a borda nova de 1 px sai do espaço interno,
    // então o conteúdo de cada card tem de ficar exatamente onde estava
    const cs = getComputedStyle(el), px = (k) => parseFloat(cs[k]) || 0;
    const l = px('borderLeftWidth') + px('paddingLeft'), t = px('borderTopWidth') + px('paddingTop');
    const b = { x: o.x + l, y: o.y + t, width: o.width - l - px('borderRightWidth') - px('paddingRight'), height: o.height - t - px('borderBottomWidth') - px('paddingBottom') };
    const id = el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : '');
    const q = (v) => Math.round(v * 2) / 2;
    r.push([id, q(b.x), q(b.y), q(b.width), q(b.height), q(o.x), q(o.y), q(o.width), q(o.height)]);
  }
  return r;
}

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [], contraste = [];
try {
  for (const tema of ['dark', 'light']) {
    const TAMS = { celular: { width: 390, height: 844 }, pequeno: { width: 360, height: 780 }, computador: { width: 1440, height: 900 } };
    for (const [dev, vp] of (process.env.TAMANHOS || 'celular,computador').split(',').map((k) => [k, TAMS[k]])) {
      const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: +(process.env.ESCALA || 1), timezoneId: GOLDEN_TZ, locale: 'pt-BR', reducedMotion: 'reduce' });
      await ctx.addInitScript(([p, th]) => {
        try { if (!sessionStorage.getItem('__cores')) { localStorage.clear(); localStorage.setItem('apex.analise.v1', p); localStorage.setItem('apex.theme', th); sessionStorage.setItem('__cores', '1'); } } catch (e) {}
      }, [payload, tema]);
      const page = await ctx.newPage();
      // sem rede externa: o mapa fica em "Só trajeto" e o clima não muda o print
      await page.route(/^https:\/\//, (r) => r.abort());
      page.on('pageerror', (e) => errors.push(`[${tema} ${dev}] ${e.message}`));
      await page.clock.setFixedTime(new Date(GOLDEN_NOW));
      await page.goto(`http://localhost:${PORT}/analise/#/hoje`);
      await page.waitForSelector('.main > *');
      await page.evaluate(seedTracksInPage);
      await page.reload();
      const geo = {};
      for (const r of SO || ROTAS) {
        await page.goto(`http://localhost:${PORT}/analise/#/${r}`);
        await page.waitForSelector('.main > *', { timeout: 15000, state: 'attached' });
        await page.waitForTimeout(400);
        const nome = `${r.replace(/\//g, '-')}-${dev}-${tema}`;
        await page.screenshot({ path: resolve(out, nome + '.png'), fullPage: true });
        geo[r] = await page.evaluate(geometria);
        // contraste de texto pela mesma regra do Lighthouse (axe-core), se AXE apontar o arquivo
        if (process.env.AXE) {
          await page.addScriptTag({ path: process.env.AXE });
          const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['color-contrast'] })).violations.flatMap((x) => x.nodes.map((n) => n.target.join(' ') + ' · ' + (n.any[0] && n.any[0].data ? n.any[0].data.contrastRatio + ':1 ' + n.any[0].data.fgColor + ' / ' + n.any[0].data.bgColor : ''))));
          if (v.length) contraste.push(...v.map((x) => `${tema} ${dev} ${r}: ${x}`));
        }
      }
      // folhas, menus e gaveta abertos (o print mostra a tela com eles por cima)
      if (!SO || process.env.ESTADOS) for (const [nome, rota, abre] of ESTADOS) {
        await page.goto(`http://localhost:${PORT}/analise/#/${rota}`); await page.reload();
        await page.waitForSelector('.main > *', { timeout: 15000, state: 'attached' });
        await page.waitForTimeout(300);
        try { await abre(page, dev); } catch (e) { errors.push(`[${tema} ${dev}] estado ${nome}: ${e.message.split('\n')[0]}`); geo['estado:' + nome] = 'falhou'; continue; }
        await page.waitForTimeout(400);
        await page.screenshot({ path: resolve(out, `estado-${nome}-${dev}-${tema}.png`) });
        geo['estado:' + nome] = await page.evaluate(geometria);
      }
      writeFileSync(resolve(out, `geo-${dev}-${tema}.json`), JSON.stringify(geo));
      // cards de compartilhar (Stories e Feed, modelos Mapa e Números): o PNG sai do canvas da prévia
      if (dev === 'celular' && !SO) {
        await page.goto(`http://localhost:${PORT}/analise/#/compartilhar/${ID}`);
        await page.waitForSelector('.share-prev canvas');
        for (const fmt of ['Stories', 'Feed']) {
          await page.getByRole('button', { name: fmt === 'Stories' ? 'Stories 9:16' : 'Feed 4:5', exact: true }).click();
          for (const mod of ['Mapa', 'Números']) {
            await page.locator('.share-models button', { hasText: mod }).click();
            await page.waitForTimeout(500);
            const url = await page.evaluate(() => document.querySelector('.share-prev canvas').toDataURL('image/png'));
            writeFileSync(resolve(out, `card-${fmt.toLowerCase()}-${mod === 'Mapa' ? 'mapa' : 'numeros'}-${tema}.png`), Buffer.from(url.split(',')[1], 'base64'));
          }
        }
      }
      await ctx.close();
      console.log('✓', tema, dev);
    }
  }
  // aparelho sem dados: tour e telas vazias, nos dois temas
  if (!SO || process.env.VAZIO) for (const tema of ['dark', 'light']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: +(process.env.ESCALA || 1), timezoneId: GOLDEN_TZ, locale: 'pt-BR', reducedMotion: 'reduce' });
    await ctx.addInitScript((th) => { if (!sessionStorage.getItem('__v')) { localStorage.clear(); localStorage.setItem('apex.theme', th); sessionStorage.setItem('__v', '1'); } }, tema);
    const page = await ctx.newPage();
    await page.route(/^https:\/\//, (r) => r.abort());
    await page.clock.setFixedTime(new Date(GOLDEN_NOW));
    const geo = {};
    await page.goto(`http://localhost:${PORT}/analise/#/hoje`); await page.waitForTimeout(800);
    await page.screenshot({ path: resolve(out, `vazio-tour-${tema}.png`) }); geo.tour = await page.evaluate(geometria);
    await page.getByRole('button', { name: 'Pular' }).click(); await page.waitForTimeout(500);
    for (const r of ['hoje', 'treinos', 'progresso', 'mais/equipamentos']) {
      await page.goto(`http://localhost:${PORT}/analise/#/${r}`); await page.waitForTimeout(500);
      await page.screenshot({ path: resolve(out, `vazio-${r.replace(/\//g, '-')}-${tema}.png`), fullPage: true }); geo[r] = await page.evaluate(geometria);
    }
    writeFileSync(resolve(out, `geo-vazio-${tema}.json`), JSON.stringify(geo));
    await ctx.close();
  }
  // critério 6: trocar o tema com o mapa de ruas aberto atualiza base, ruas, trajeto e painéis na hora
  if (!SO || process.env.MAPA) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: GOLDEN_TZ, locale: 'pt-BR', reducedMotion: 'reduce' });
    await ctx.addInitScript((p) => { if (!sessionStorage.getItem('__m')) { localStorage.clear(); localStorage.setItem('apex.analise.v1', p); localStorage.setItem('apex.theme', 'dark'); sessionStorage.setItem('__m', '1'); } }, payload);
    const page = await ctx.newPage();
    await page.route(/^https:\/\/(?!tiles\.openfreemap\.org)/, (r) => r.abort());
    await page.clock.setFixedTime(new Date(GOLDEN_NOW));
    await page.goto(`http://localhost:${PORT}/analise/#/hoje`); await page.waitForSelector('.main > *');
    await page.evaluate(seedTracksInPage); await page.reload();
    await page.goto(`http://localhost:${PORT}/analise/#/treino/${ID}`);
    const temRuas = await page.waitForFunction(() => { const m = window.__apexMapa; return !!(m && m.loaded && m.loaded() && m.getLayer('rota')); }, null, { timeout: 30000 }).then(() => true).catch(() => false);
    if (!temRuas) console.log('✗ mapa de ruas não carregou (precisa de tiles.openfreemap.org)');
    else {
      const estado = () => page.evaluate(() => {
        const m = window.__apexMapa, cs = getComputedStyle(document.documentElement), v = (k) => cs.getPropertyValue(k).trim();
        const camadas = m.getStyle().layers, fundo = camadas.find((l) => l.type === 'background'), rua = camadas.find((l) => l.type === 'line' && /road|street|highway|path/.test(l.id));
        const nrm = (c) => { const d = document.createElement('div'); d.style.color = String(c); document.body.appendChild(d); const r = getComputedStyle(d).color; d.remove(); return r; };
        const painel = getComputedStyle(document.querySelector('.seg.on-map, .chip.on-map, .mapzoom button') || document.body).backgroundColor;
        return { fundoOk: nrm(m.getPaintProperty(fundo.id, 'background-color')) === nrm(v('--mapa-terra')), ruaOk: !!rua && nrm(m.getPaintProperty(rua.id, 'line-color')) === nrm(v('--rua-mapa')), rota: !!m.getLayer('rota') && !!m.getLayer('base'), painel };
      });
      const e1 = await estado();
      await page.screenshot({ path: resolve(out, 'tema-mapa-1-escuro.png') });
      await page.evaluate(async () => { const T = await import('/analise/app/theme.ts'); T.setThemePref ? T.setThemePref('light') : T.applyTheme('light'); });
      const t0 = Date.now();
      const trocou = await page.waitForFunction(() => { const m = window.__apexMapa; if (!m || !m.isStyleLoaded() || !m.getLayer('rota')) return false; const f = m.getStyle().layers.find((l) => l.type === 'background'); return String(m.getPaintProperty(f.id, 'background-color')).replace(/\s/g, '').toLowerCase() === getComputedStyle(document.documentElement).getPropertyValue('--mapa-terra').trim().toLowerCase(); }, null, { timeout: 15000 }).then(() => true).catch(() => false);
      await page.waitForTimeout(800);
      const e2 = await estado();
      await page.screenshot({ path: resolve(out, 'tema-mapa-2-claro.png') });
      const ok = e1.fundoOk && e1.ruaOk && e1.rota && trocou && e2.fundoOk && e2.ruaOk && e2.rota && e1.painel !== e2.painel;
      console.log(`${ok ? '✓' : '✗'} troca de tema com o mapa aberto: base, ruas, trajeto e painéis (${Date.now() - t0} ms) ${JSON.stringify({ e1, e2, trocou })}`);
      if (!ok) process.exitCode = 1;
      // o mesmo mapa aberto já no tema claro (para o print de comparação)
      await page.reload(); await page.waitForFunction(() => { const m = window.__apexMapa; return !!(m && m.loaded && m.loaded() && m.getLayer('rota')); }, null, { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(800); await page.screenshot({ path: resolve(out, 'tema-mapa-3-claro-aberto.png') });
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  vite.kill();
}
if (process.env.AXE) { console.log(contraste.length ? `contraste abaixo do mínimo (${contraste.length}):\n  ` + contraste.join('\n  ') : '✓ contraste: nenhum texto abaixo do mínimo'); writeFileSync(resolve(out, 'contraste.txt'), contraste.join('\n')); }
if (errors.length) { console.log('ERROS:\n  ' + [...new Set(errors)].join('\n  ')); process.exitCode = 1; }

// comparação com a pasta "antes": nenhum elemento muda de lugar ou de tamanho
if (antesArg) {
  const antes = resolve(antesArg); let dif = 0;
  for (const tema of ['dark', 'light']) for (const dev of ['celular', 'computador', 'vazio']) {
    const f = dev === 'vazio' ? `geo-vazio-${tema}.json` : `geo-${dev}-${tema}.json`; if (!existsSync(resolve(antes, f))) continue;
    const A = JSON.parse(readFileSync(resolve(antes, f), 'utf8')), B = JSON.parse(readFileSync(resolve(out, f), 'utf8'));
    for (const r of Object.keys(A).filter((k) => k in B)) {
      const a = A[r], b = B[r] || [];
      if (a.length !== b.length) { dif++; console.log(`✗ ${tema} ${dev} ${r}: ${a.length} → ${b.length} elementos`); continue; }
      // cada elemento fica no lugar se a caixa inteira OU o conteúdo dela ficou onde estava
      const igual = (x, y) => x[0] === y[0] && (x.slice(1, 5).join() === y.slice(1, 5).join() || x.slice(5).join() === y.slice(5).join());
      for (let i = 0; i < a.length; i++) if (!igual(a[i], b[i])) { dif++; console.log(`✗ ${tema} ${dev} ${r}: ${JSON.stringify(a[i])} → ${JSON.stringify(b[i])}`); break; }
    }
  }
  console.log(dif ? `${dif} tela(s) com elemento fora do lugar` : '✓ nenhum elemento mudou de lugar ou de tamanho');
  if (dif) process.exitCode = 1;
}
