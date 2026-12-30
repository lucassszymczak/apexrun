// Paleta de superfícies (29/12/2026): lê design/tokens.css e confere os contrastes pedidos,
// nos dois temas, e que os tokens de cor são exatamente os aprovados (nenhum outro mudou).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, '../design/tokens.css'), 'utf8');
function bloco(sel: RegExp): Record<string, string> {
  const m = css.match(sel); if (!m) throw new Error('bloco não encontrado: ' + sel);
  const corpo = css.slice(m.index! + m[0].length, css.indexOf('}', m.index!));
  const t: Record<string, string> = {};
  for (const [, k, v] of corpo.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) t[k] = v.trim().toLowerCase();
  return t;
}
const TEMAS = { escuro: bloco(/\[data-theme="dark"\]\s*\{/), claro: bloco(/\[data-theme="light"\]\s*\{/) };
const raiz = bloco(/\n:root\s*\{/);

function lum(hex: string) {
  const h = hex.replace('#', ''); const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const f = (x: number) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
}
export function contraste(a: string, b: string) { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }

// tokens de cor esperados (seção 3 do pedido + os que não mudam)
const ESPERADO = {
  escuro: { noite: '#07080f', superficie: '#1e2436', 'superficie-2': '#2b334b', linha: '#3a4360', texto: '#f2f2f7', 'texto-2': '#a3a9b8', 'texto-3': '#949bae', magenta: '#e8459a', 'magenta-texto': '#f062ac', 'on-magenta': '#0d0f1a', ciano: '#22d3ee', 'ciano-forte': '#22d3ee', 'on-ciano': '#0d0f1a', violeta: '#5b3fd0', 'on-violeta': '#f2f2f7', foco: 'var(--ciano)', 'zona-1': '#a5f3fc', 'zona-2': '#22d3ee', 'zona-3': '#8b7cf6', 'zona-4': '#c24fc8', 'zona-5': '#e0337f', ok: '#34d399', atencao: '#fbbf24', alerta: '#f87171', 'barra-neutra': '#465072', 'rua-mapa': '#3a4360', 'painel-mapa': 'rgba(30, 36, 54, 0.92)', 'marca-noite': '#0d0f1a' },
  claro: { noite: '#e1e5ee', superficie: '#ffffff', 'superficie-2': '#eef0f5', linha: '#bcc3d4', texto: '#0d0f1a', 'texto-2': '#4b5263', 'texto-3': '#5b6173', magenta: '#c42a7c', 'magenta-texto': '#b0226c', 'on-magenta': '#ffffff', ciano: '#07829f', 'ciano-forte': '#0b647d', 'on-ciano': '#ffffff', violeta: '#5b3fd0', 'on-violeta': '#ffffff', 'zona-1': '#07829f', 'zona-2': '#4c67d6', 'zona-3': '#6d4bd8', 'zona-4': '#9a3dbd', 'zona-5': '#b0226c', ok: '#036249', atencao: '#92400e', alerta: '#b91c1c', 'barra-neutra': '#bcc3d4', 'rua-mapa': '#bcc3d4', 'painel-mapa': 'rgba(246, 247, 251, 0.9)', 'marca-noite': '#0d0f1a' },
};

describe('paleta de superfícies', () => {
  for (const [nome, T] of Object.entries(TEMAS)) {
    const esp = ESPERADO[nome as keyof typeof ESPERADO];
    it(`${nome}: tokens de cor exatamente os aprovados`, () => {
      const cores = Object.fromEntries(Object.entries(T).filter(([k]) => k !== 'color-scheme'));
      expect(cores).toEqual(esp);
    });
    const C = (a: string, b: string) => contraste(T[a], T[b]);
    const minimo = (fs: string[], fundos: string[], m: number) => {
      const falhas: string[] = [];
      for (const f of fs) for (const b of fundos) { const v = C(f, b); if (v < m) falhas.push(`${f} sobre ${b}: ${v.toFixed(2)}`); }
      expect(falhas).toEqual([]);
    };
    it(`${nome}: card se destaca do fundo (≥ 1,25)`, () => { expect(C('superficie', 'noite')).toBeGreaterThanOrEqual(1.25); });
    it(`${nome}: textos ≥ 4,5 sobre fundo, card e campo`, () => { minimo(['texto', 'texto-2', 'texto-3'], ['noite', 'superficie', 'superficie-2'], 4.5); });
    it(`${nome}: magenta de texto ≥ 4,5 sobre fundo e card`, () => { minimo(['magenta-texto'], ['noite', 'superficie'], 4.5); });
    it(`${nome}: ciano forte e estados ≥ 4,5`, () => { minimo(['ciano-forte', 'ok', 'atencao', 'alerta'], ['noite', 'superficie', 'superficie-2'], 4.5); });
    it(`${nome}: ciano e zonas ≥ 3 sobre fundo e card`, () => { minimo(['ciano', 'zona-1', 'zona-2', 'zona-3', 'zona-4', 'zona-5'], ['noite', 'superficie'], 3); });
    it(`${nome}: texto sobre magenta e sobre ciano forte ≥ 4,5`, () => {
      expect(C('on-magenta', 'magenta')).toBeGreaterThanOrEqual(4.5);
      expect(C('on-ciano', 'ciano-forte')).toBeGreaterThanOrEqual(4.5);
    });
  }
  it('barra de status escura nos dois temas', () => { expect(raiz['barra-status']).toBe('#07080f'); });
  it('mesmos valores em :root e no tema escuro', () => {
    const r = bloco(/:root,\s*\[data-theme="dark"\]\s*\{/);
    expect(r).toEqual(TEMAS.escuro);
  });
});
