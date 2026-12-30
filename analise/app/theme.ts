// Aparência (Atmosfera, 30/12/2026): "Conforme o sol" (padrão), "Claro", "Escuro" e
// "Conforme o celular". A escolha fica em apex.tema, só no aparelho. A chave antiga
// apex.theme continua só com os valores de antes ("dark", "light", "auto"), porque a
// página antiga também a lê. "Reduzir transparência" fica em apex.transparencia.
import { solDoDia, temaDoMomento } from './sol.mjs';

export type TemaPref = 'sol' | 'claro' | 'escuro' | 'celular';
export type Tema = 'dark' | 'light';
const KEY = 'apex.tema', LEGADO = 'apex.theme', SOL = 'apex.sol', TRANSP = 'apex.transparencia';
export const AVISO_SOL = 'O tema agora segue o sol: claro de dia, escuro à noite. Mude em Configurações › Aparência.';
const COR: Record<Tema, string> = { dark: '#1E2022', light: '#E3E2E0' }; // theme-color = --fundo

const ler = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const gravar = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* sem storage */ } };

export function temaPref(): TemaPref {
  const t = ler(KEY);
  if (t === 'sol' || t === 'claro' || t === 'escuro' || t === 'celular') return t;
  // Testes automáticos antigos escolhem o tema pela chave antiga: seguem valendo para eles.
  if (typeof navigator !== 'undefined' && navigator.webdriver) {
    const l = ler(LEGADO);
    return l === 'light' ? 'claro' : l === 'auto' ? 'celular' : 'escuro';
  }
  return 'sol';
}

// Primeira abertura depois da Atmosfera: todos passam para "Conforme o sol", com o aviso.
// Devolve true quando migrou agora (o app mostra o aviso uma vez).
export function migraParaSol(): boolean {
  if (ler(KEY)) return false;
  if (typeof navigator !== 'undefined' && navigator.webdriver) return false;
  gravar(KEY, 'sol');
  return true;
}

// parâmetro só de teste: ?tema=claro ou ?tema=escuro (não grava nada)
function temaDaUrl(): Tema | null {
  try { const q = new URLSearchParams(location.search).get('tema'); return q === 'claro' ? 'light' : q === 'escuro' ? 'dark' : null; } catch { return null; }
}

// nascer e pôr guardados (minutos do dia, no relógio do aparelho), para o script
// que roda antes da primeira pintura decidir sem piscar
type SolGuardado = { n: number; p: number; dia: string };
function solGuardado(): SolGuardado | null { try { return JSON.parse(ler(SOL) || 'null'); } catch { return null; } }
const minDoDia = (d: Date) => d.getHours() * 60 + d.getMinutes();
const hojeIso = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

let ponto: { lat: number; lon: number } | null = null;
// o app informa o ponto da previsão depois que os dados abrem (a conta é só no aparelho)
export function usarPonto(p: { lat: number; lon: number } | null) {
  ponto = p;
  atualizaSol();
  aplicaAgora();
}
function atualizaSol(agora = new Date()) {
  const s = solDoDia({ lat: ponto ? ponto.lat : null, lon: ponto ? ponto.lon : null, data: agora, fuso: Intl.DateTimeFormat().resolvedOptions().timeZone });
  const n = s ? s.nascer : new Date(new Date(agora).setHours(6, 0, 0, 0)), p = s ? s.por : new Date(new Date(agora).setHours(18, 0, 0, 0));
  gravar(SOL, JSON.stringify({ n: minDoDia(n), p: minDoDia(p), dia: hojeIso(agora) }));
  return { nascer: n, por: p };
}
function temaDoSol(agora = new Date()): Tema {
  const g = solGuardado();
  if (!g || g.dia !== hojeIso(agora)) { const s = atualizaSol(agora); return temaDoMomento({ ...s, agora }); }
  const m = minDoDia(agora);
  return m >= g.n && m < g.p ? 'light' : 'dark';
}

export function temaResolvido(p: TemaPref = temaPref()): Tema {
  const u = temaDaUrl(); if (u) return u;
  if (p === 'claro') return 'light';
  if (p === 'escuro') return 'dark';
  if (p === 'celular') return typeof window.matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  return temaDoSol();
}

function pintaBarra(t: Tema, p: TemaPref) {
  // barra do navegador/sistema: as metas com media recebem a cor do tema em uso;
  // em "Conforme o celular", cada uma volta à sua cor e o sistema decide
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    const proprio: Tema = /light/.test(m.getAttribute('media') || '') ? 'light' : 'dark';
    m.setAttribute('content', p === 'celular' && !temaDaUrl() ? COR[proprio] : COR[t]);
  });
}

// Nunca troca o tema com uma folha, um formulário ou o replay abertos: espera fechar.
function ocupado(): boolean {
  if (document.querySelector('.sheet-bg, [role="dialog"], [aria-modal="true"]')) return true;
  if (document.documentElement.dataset.replay === 'on') return true;
  const a = document.activeElement as HTMLElement | null;
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return true;
  return /#\/(editar|completar|novo|importar)|#\/mais\/(ciclo|config)/.test(location.hash);
}

function troca(t: Tema, animar: boolean) {
  const html = document.documentElement;
  if (html.getAttribute('data-theme') === t) return;
  const muda = () => html.setAttribute('data-theme', t);
  const reduz = typeof window.matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const vt = (document as any).startViewTransition;
  if (animar && !reduz && typeof vt === 'function') vt.call(document, muda); // passagem de 300 ms (styles.css)
  else muda();
}

export function applyTheme(p: TemaPref = temaPref()) {
  const t = temaResolvido(p);
  troca(t, false);
  pintaBarra(t, p);
  aplicaTransparencia();
}
export function setTemaPref(p: TemaPref) {
  gravar(KEY, p);
  // a chave antiga só recebe os valores que a página antiga entende
  if (p === 'claro') gravar(LEGADO, 'light'); else if (p === 'escuro') gravar(LEGADO, 'dark'); else if (p === 'celular') gravar(LEGADO, 'auto');
  const t = temaResolvido(p);
  troca(t, false); // escolha à mão: troca na hora (a passagem de 300 ms é da troca automática pelo sol)
  pintaBarra(t, p);
}

// troca automática (sol e celular): confere a cada minuto e ao voltar para o app
let pendente = false;
function aplicaAgora() {
  const p = temaPref(), t = temaResolvido(p);
  if (document.documentElement.getAttribute('data-theme') === t) { pendente = false; return; }
  if (ocupado()) { pendente = true; return; }
  pendente = false;
  troca(t, true);
  pintaBarra(t, p);
}
export function iniciaTemaAutomatico() {
  setInterval(aplicaAgora, 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') aplicaAgora(); });
  // se ficou esperando uma folha ou formulário fechar, tenta de novo assim que fecha
  new MutationObserver(() => { if (pendente) aplicaAgora(); }).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('hashchange', () => { if (pendente) aplicaAgora(); });
  document.addEventListener('focusout', () => { if (pendente) setTimeout(aplicaAgora, 0); });
  if (typeof window.matchMedia === 'function') matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => { if (temaPref() === 'celular') aplicaAgora(); });
}

// ---------------- Reduzir transparência ----------------
export function transparenciaReduzida(): boolean { return ler(TRANSP) === 'reduzida'; }
export function aplicaTransparencia() {
  if (transparenciaReduzida()) document.documentElement.setAttribute('data-transparencia', 'reduzida');
  else document.documentElement.removeAttribute('data-transparencia');
}
export function setTransparenciaReduzida(v: boolean) {
  gravar(TRANSP, v ? 'reduzida' : 'normal');
  aplicaTransparencia();
}

// compatibilidade com os testes antigos (escolha por "dark" / "light" / "auto")
export type ThemePref = 'dark' | 'light' | 'auto';
export function setThemePref(p: ThemePref) { setTemaPref(p === 'light' ? 'claro' : p === 'auto' ? 'celular' : 'escuro'); }
