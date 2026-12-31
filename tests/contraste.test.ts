// Atmosfera (30/12/2026): lê design/tokens.css e confere, nos dois temas,
// 1) os tokens de cor da seção 3 do pedido (e os que não mudam);
// 2) cada camada composta sobre --fundo (vidro, camada 2 dentro do vidro, denso, mapa e o
//    cartão sólido de "Reduzir transparência") com todos os textos a 4,5:1 ou mais;
// 3) texto direto na textura: contra os pixels mais claros (escuro) ou mais escuros (claro)
//    da imagem, descartando 0,5% — as imagens são lidas pelo Chromium do Playwright.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';

const css = readFileSync(resolve(__dirname, '../design/tokens.css'), 'utf8');
function bloco(sel: RegExp): Record<string, string> {
  const m = css.match(sel); if (!m) throw new Error('bloco não encontrado: ' + sel);
  const corpo = css.slice(m.index! + m[0].length, css.indexOf('}', m.index!));
  const t: Record<string, string> = {};
  for (const [, k, v] of corpo.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) t[k] = v.trim().toLowerCase();
  return t;
}
const TEMAS = { escuro: bloco(/\[data-theme="dark"\]\s*\{/), claro: bloco(/\[data-theme="light"\]\s*\{/) };

type RGBA = [number, number, number, number];
function cor(v: string): RGBA {
  const s = v.trim().toLowerCase();
  if (s === 'transparent') return [0, 0, 0, 0];
  const m = s.match(/^rgba?\(([^)]+)\)$/);
  if (m) { const p = m[1].split(',').map((x) => parseFloat(x)); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
  const h = s.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
}
// cor `a` (com transparência) por cima de `b` (opaca)
const sobre = (a: RGBA, b: RGBA): RGBA => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1) as RGBA;
function lum(c: RGBA) {
  const f = (x: number) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
}
export function contraste(a: RGBA, b: RGBA) { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }

// seção 3 do pedido + os que não mudam
const ESPERADO = {
  escuro: {
    fundo: '#1e2022', textura: 'url("atmosfera/fundos/escuro.webp")', vidro: 'rgba(242, 242, 247, 0.14)', 'vidro-borda': 'rgba(242, 242, 247, 0.22)',
    'superficie-2': 'rgba(242, 242, 247, 0.16)', 'vidro-denso': 'rgba(46, 48, 52, 0.92)', 'painel-mapa': 'rgba(38, 40, 44, 0.8)', superficie: '#3c3e40',
    linha: 'rgba(242, 242, 247, 0.16)', texto: '#ffffff', 'texto-2': '#d3d7e2', 'texto-3': '#d3d7e2', 'ciano-forte': '#8be9f7', 'magenta-texto': '#ffc2de',
    ok: '#8ff0cc', atencao: '#ffd98a', alerta: '#f87171', 'alerta-texto': '#ffc9c9', 'mapa-terra': '#1e2436', 'mapa-linha': '#3a4360', 'barra-status': 'transparent',
    noite: '#07080f', magenta: '#e8459a', ciano: '#22d3ee', violeta: '#5b3fd0', 'zona-1': '#a5f3fc', 'zona-2': '#22d3ee', 'zona-3': '#8b7cf6', 'zona-4': '#c24fc8', 'zona-5': '#e0337f', 'marca-noite': '#0d0f1a',
  },
  claro: {
    fundo: '#e3e2e0', textura: 'url("atmosfera/fundos/claro.webp")', vidro: 'rgba(255, 255, 255, 0.64)', 'vidro-borda': 'rgba(255, 255, 255, 0.9)',
    'superficie-2': 'rgba(13, 15, 26, 0.07)', 'vidro-denso': 'rgba(255, 255, 255, 0.9)', 'painel-mapa': 'rgba(255, 255, 255, 0.8)', superficie: '#faf9f9',
    linha: 'rgba(13, 15, 26, 0.16)', texto: '#0d0f1a', 'texto-2': '#333b4d', 'texto-3': '#333b4d', 'ciano-forte': '#0a5468', 'magenta-texto': '#8e1654',
    ok: '#03563f', atencao: '#6e2f0a', alerta: '#b91c1c', 'alerta-texto': '#8f1515', 'mapa-terra': '#ffffff', 'mapa-linha': '#bcc3d4', 'barra-status': 'rgba(7, 8, 15, 0.56)',
    noite: '#e1e5ee', magenta: '#c42a7c', ciano: '#07829f', violeta: '#5b3fd0', 'zona-1': '#07829f', 'zona-2': '#4c67d6', 'zona-3': '#6d4bd8', 'zona-4': '#9a3dbd', 'zona-5': '#b0226c', 'marca-noite': '#0d0f1a',
  },
};
const TEXTOS = ['texto', 'texto-2', 'texto-3', 'ciano-forte', 'magenta-texto', 'ok', 'atencao', 'alerta-texto'];

// pixel claro (escuro) ou escuro (claro) da textura, descartando 0,5% dos extremos
async function extremoDaTextura(arq: string, maisClaro: boolean): Promise<RGBA> {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const b = await chromium.launch();
  try {
    const page = await b.newPage();
    const url = 'data:image/webp;base64,' + readFileSync(arq).toString('base64');
    return await page.evaluate(async ({ url, maisClaro }: { url: string; maisClaro: boolean }) => {
      const im = new Image(); im.src = url; await im.decode();
      const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
      const x = c.getContext('2d')!; x.drawImage(im, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data, n = d.length / 4;
      const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const L = new Float64Array(n);
      for (let i = 0; i < n; i++) L[i] = 0.2126 * f(d[i * 4]) + 0.7152 * f(d[i * 4 + 1]) + 0.0722 * f(d[i * 4 + 2]);
      const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => L[a] - L[b]);
      const k = Math.floor(n * 0.005), j = maisClaro ? idx[n - 1 - k] : idx[k];
      return [d[j * 4], d[j * 4 + 1], d[j * 4 + 2], 1];
    }, { url, maisClaro });
  } finally { await b.close(); }
}

describe('Atmosfera: tokens e contraste por camada', () => {
  const textura: Record<string, RGBA> = {};
  beforeAll(async () => {
    textura.escuro = await extremoDaTextura(resolve(__dirname, '../design/atmosfera/fundos/escuro.webp'), true);
    textura.claro = await extremoDaTextura(resolve(__dirname, '../design/atmosfera/fundos/claro.webp'), false);
  }, 120000);

  for (const [nome, T] of Object.entries(TEMAS)) {
    const esp = ESPERADO[nome as keyof typeof ESPERADO];
    const v = (k: string) => cor(T[k]);
    it(`${nome}: tokens de cor da seção 3 e os que não mudam`, () => {
      const lidos = Object.fromEntries(Object.keys(esp).map((k) => [k, T[k]]));
      expect(lidos).toEqual(esp);
    });
    const fundo = v('fundo');
    const vidro = sobre(v('vidro'), fundo);
    const camadas: Record<string, RGBA> = {
      fundo, vidro, 'camada 2 (dentro do vidro)': sobre(v('superficie-2'), vidro), denso: sobre(v('vidro-denso'), fundo),
      'painel do mapa': sobre(v('painel-mapa'), fundo), 'cartão sólido': v('superficie'),
    };
    const falhas = (fs: string[], fundos: Record<string, RGBA>, m: number) => {
      const r: string[] = [];
      for (const f of fs) for (const [n, b] of Object.entries(fundos)) { const c = contraste(v(f), b); if (c < m) r.push(`${f} sobre ${n}: ${c.toFixed(2)}`); }
      return r;
    };
    it(`${nome}: textos ≥ 4,5 em todas as camadas`, () => { expect(falhas(TEXTOS, camadas, 4.5)).toEqual([]); });
    it(`${nome}: textos ≥ 4,5 direto na textura (pixel extremo)`, () => { expect(falhas(TEXTOS, { textura: textura[nome] }, 4.5)).toEqual([]); });
    it(`${nome}: ciano e zonas ≥ 3 no denso (onde ficam os gráficos)`, () => {
      expect(falhas(['ciano', 'zona-1', 'zona-2', 'zona-3', 'zona-4', 'zona-5', 'magenta'], { denso: camadas.denso }, 3)).toEqual([]);
    });
    it(`${nome}: foco ≥ 3 sobre a textura e as camadas`, () => {
      const foco = T.foco === 'var(--ciano-forte)' ? 'ciano-forte' : 'ciano';
      expect(falhas([foco], { ...camadas, textura: textura[nome] }, 3)).toEqual([]);
    });
    it(`${nome}: texto sobre magenta e sobre ciano forte ≥ 4,5`, () => {
      expect(contraste(v('on-magenta'), v('magenta'))).toBeGreaterThanOrEqual(4.5);
      expect(contraste(v('on-ciano'), v('ciano-forte'))).toBeGreaterThanOrEqual(4.5);
    });
    it(`${nome}: relógio branco do iPhone ≥ 4,5 sobre a faixa da barra de status`, () => {
      const faixa = sobre(v('barra-status'), nome === 'escuro' ? textura.escuro : fundo);
      expect(contraste([255, 255, 255, 1], faixa)).toBeGreaterThanOrEqual(4.5);
    });
  }
  it('mesmos valores em :root e no tema escuro', () => {
    expect(bloco(/:root,\s*\[data-theme="dark"\]\s*\{/)).toEqual(TEMAS.escuro);
  });
});
