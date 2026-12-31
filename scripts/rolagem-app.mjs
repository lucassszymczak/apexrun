// Atmosfera, critério 8: rolagem do Hoje e de Treinos com o processador 4× mais lento
// (Chromium do Playwright, CDP Emulation.setCPUThrottlingRate), no BUILD publicado (vite preview).
// Mede os quadros por segundo com requestAnimationFrame enquanto a página rola com a roda do
// mouse, nos dois temas, a 390×844. Passa com média acima de 50 quadros por segundo.
// O iPhone real o Lucas confere. Uso: npm run build && node scripts/rolagem-app.mjs
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(resolve(root, 'package.json'));
const { chromium } = require('playwright');
const payload = readFileSync(resolve(root, 'analise/golden/sintetico.state.json'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, got) => { if (c) pass++; else fail++; console.log(`  ${c ? '✓' : '✗'} ${n}` + (got !== undefined ? `  (${got})` : '')); };
const PORT = +(process.env.PORTA || 5208);
const srv = spawn(process.execPath, [resolve(root, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('preview')), 30000); srv.stdout.on('data', (b) => { if (/Local:/.test(String(b))) { clearTimeout(t); res(); } }); });
const browser = await chromium.launch({ args: ['--enable-gpu-rasterization'] });
try {
  for (const tema of ['dark', 'light']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'pt-BR' });
    await ctx.addInitScript(([p, t]) => { if (!sessionStorage.x) { localStorage.clear(); localStorage.setItem('apex.analise.v1', p); localStorage.setItem('apex.tema', t === 'dark' ? 'escuro' : 'claro'); sessionStorage.x = 1; } }, [payload, tema]);
    const page = await ctx.newPage();
    await page.route(/^https:/, (r) => r.abort());
    const cdp = await ctx.newCDPSession(page);
    for (const rota of ['hoje', 'treinos']) {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      await page.goto(`http://localhost:${PORT}/analise/#/${rota}`); await page.waitForSelector('.main > *'); await page.waitForTimeout(1500);
      await page.evaluate(() => window.scrollTo(0, 0));
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await page.mouse.move(195, 400);
      await page.evaluate(() => { const id = (window.__qid = (window.__qid || 0) + 1); const q = (window.__q = []); const f = (t) => { if (window.__qid !== id) return; q.push(t); requestAnimationFrame(f); }; requestAnimationFrame(f); });
      const t0 = Date.now();
      for (let i = 0; i < 3; i++) {
        for (let k = 0; k < 30; k++) { await page.mouse.wheel(0, 60); await page.waitForTimeout(16); }
        for (let k = 0; k < 30; k++) { await page.mouse.wheel(0, -60); await page.waitForTimeout(16); }
      }
      const { n, dur, p5, max } = await page.evaluate(() => { window.__qid++; const q = window.__q; const d = q.slice(1).map((t, i) => t - q[i]); const s = [...d].sort((a, b) => a - b); return { n: q.length, dur: q[q.length - 1] - q[0], p5: s[Math.floor(s.length * 0.95)], max: s[s.length - 1] }; });
      const rolou = await page.evaluate(() => document.documentElement.scrollHeight > innerHeight);
      const fps = (n - 1) / (dur / 1000);
      ok(`${tema} ${rota}: média acima de 50 quadros por segundo com o processador 4× mais lento`, fps > 50 && rolou, `${fps.toFixed(1)} qps; 95% dos quadros em até ${p5.toFixed(1)} ms; pior ${max.toFixed(0)} ms; ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    }
    await ctx.close();
  }
} catch (e) { ok('execução sem exceção', false, e.message.split('\n')[0]); }
await browser.close(); srv.kill();
console.log(`\n=== RESULTADO: ${pass} passaram, ${fail} falharam ===`);
process.exit(fail ? 1 : 0);
