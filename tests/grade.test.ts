// Atmosfera (30/12/2026), critério 2: varre o CSS e os estilos inline de analise/app/ (e o
// design/tokens.css) e confere:
//   - fonte só em 72, 28, 16 e 13 px;
//   - padding, margin, gap, altura (height e min-height), inset e raio só em múltiplos de 8.
// As imagens compartilhadas (analise/app/share/) ficam fora: têm tons e medidas fixos.
//
// Exceções da seção 4.2 do pedido, escritas aqui:
//   - linhas de 1 px e contorno de foco de 2 px (valores 1 e 2 em qualquer propriedade);
//   - pílula: raio 999 px;
//   - porcentagens, vh/vw/lvh/dvh, em, calc() com var(--safe-*) (larguras fluidas e áreas
//     seguras do iPhone): só os números em px entram na conta;
//   - puxador da gaveta (40×4) e marcas de gráfico, listadas uma a uma em MARCAS abaixo,
//     com o seletor ou o arquivo. Coordenadas dentro de SVG e do mapa não usam estas
//     propriedades e não entram na varredura.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';

const RAIZ = resolve(__dirname, '..');
const APP = join(RAIZ, 'analise/app');
const arquivos: string[] = [];
(function anda(d: string) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) { if (f !== 'share') anda(p); }
    else if (/\.(css|tsx)$/.test(f)) arquivos.push(p);
  }
})(APP);
arquivos.push(join(RAIZ, 'design/tokens.css'));

const FONTES = new Set([13, 16, 28, 72]);

// Marcas de gráfico e o puxador: medidas menores que 8 que desenham, não espaçam.
// Cada linha: trecho que identifica a regra (seletor no CSS, ou texto da linha no tsx) e o motivo.
const MARCAS: [RegExp, string][] = [
  [/^\.sheet \.grip \{/, 'puxador da folha (40×4)'],
  [/^\.tv-handle i \{/, 'puxador da gaveta (40×4)'],
  [/^\.heat( i)? \{/, 'mapa de calor de carga: células de 12 px com 3 px entre elas (gráfico)'],
  [/^\.tv-legend i \{/, 'amostra de cor da legenda do gráfico (16×6)'],
  [/^\.regua \.meta \{/, 'marcador da meta na régua do simulador (3 px, centralizado com −1,5)'],
  [/className="bar" style=\{\{ display: 'block', height: 6 \}\}/, 'barra de custo da subida (gráfico)'],
  [/className="stack"><i style=\{\{ display: 'block', height: 6/, 'barra das fases do ciclo (gráfico)'],
  [/aria-hidden="true" className="imp-steps"|height: 4, borderRadius: 2/, 'barra de passos da importação (gráfico)'],
];

type Achado = { onde: string; o: string };

function varre() {
  const fontes: Achado[] = [];
  const grade: Achado[] = [];
  for (const f of arquivos) {
    const linhas = readFileSync(f, 'utf8').split('\n');
    const css = f.endsWith('.css');
    linhas.forEach((ln, i) => {
      const onde = relative(RAIZ, f) + ':' + (i + 1);
      if (MARCAS.some(([re]) => re.test(ln.trim()))) return;
      for (const m of ln.matchAll(/font-size:\s*([\d.]+)px|font:\s*(?:\d{3}\s+)?([\d.]+)px|fontSize:\s*'?([\d.]+)(?!\d|%|em|rem|v)/g)) {
        const v = +(m[1] || m[2] || m[3]);
        if (!FONTES.has(v)) fontes.push({ onde, o: m[0] });
      }
      if (css) {
        for (const m of ln.matchAll(/(?<![\w-])(padding(?:-[a-z]+)?|margin(?:-[a-z]+)?|(?:row-|column-)?gap|border(?:-[a-z]+)*-radius|min-height|height|inset|top|bottom)\s*:\s*([^;}]+)/g)) {
          if (/^(top|bottom)$/.test(m[1])) continue; // posição: não é espaço da grade
          for (const n of m[2].matchAll(/(-?[\d.]+)px/g)) {
            const v = Math.abs(+n[1]);
            if (v % 8 && v !== 1 && v !== 2 && v !== 999) grade.push({ onde, o: m[1] + ': ' + m[2].trim() });
          }
        }
      } else {
        for (const m of ln.matchAll(/(?<![\w-])(padding\w*|margin\w*|gap|rowGap|columnGap|borderRadius|minHeight|height)\s*:\s*(-?[\d.]+)(?![\d.]*\s*['"`]?\s*\+)(?=\s*[,}])/g)) {
          const v = Math.abs(+m[2]);
          if (v % 8 && v !== 1 && v !== 2 && v !== 999) grade.push({ onde, o: m[1] + ': ' + m[2] });
        }
        for (const m of ln.matchAll(/(?<![\w-])(padding\w*|margin\w*|gap|rowGap|columnGap|borderRadius|minHeight|height)\s*:\s*'([^']+)'/g)) {
          for (const n of m[2].matchAll(/(-?[\d.]+)px/g)) {
            const v = Math.abs(+n[1]);
            if (v % 8 && v !== 1 && v !== 2 && v !== 999) grade.push({ onde, o: m[1] + ": '" + m[2] + "'" });
          }
        }
      }
    });
  }
  return { fontes, grade };
}

describe('Atmosfera: escala de fonte e grade de 8 (critério 2)', () => {
  const { fontes, grade } = varre();
  it('varre o app inteiro (fora as imagens compartilhadas)', () => {
    expect(arquivos.length).toBeGreaterThan(30);
    expect(arquivos.some((f) => f.includes('/share/'))).toBe(false);
  });
  it('fonte só em 72, 28, 16 e 13 px', () => {
    expect(fontes.map((a) => a.onde + ' ' + a.o)).toEqual([]);
  });
  it('espaço, altura e raio só em múltiplos de 8 (com as exceções da seção 4.2)', () => {
    expect(grade.map((a) => a.onde + ' ' + a.o)).toEqual([]);
  });
  it('os tokens antigos de espaço e raio saíram', () => {
    const tudo = arquivos.map((f) => readFileSync(f, 'utf8')).join('\n');
    expect(tudo).not.toMatch(/--space-\d|--radius-(sm|md|lg|xl|pill)/);
  });
});
