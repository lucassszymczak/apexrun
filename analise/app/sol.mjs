// Nascer e pôr do sol para o tema "Conforme o sol" (Atmosfera, 30/12/2026).
// Equação solar padrão da NOAA (planilha "NOAA Solar Calculations", baseada em Meeus,
// "Astronomical Algorithms"), com a refração padrão (zênite de 90,833°).
// Função pura: a conta é feita no aparelho, com o ponto da previsão; nada é enviado.

const RAD = Math.PI / 180;

// data do calendário (ano, mês, dia) do instante `agora` no fuso IANA `fuso`
export function diaNoFuso(agora, fuso) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: fuso || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(agora);
  const g = (t) => +p.find((x) => x.type === t).value;
  return { a: g('year'), m: g('month'), d: g('day') };
}

// posição do sol no instante (dia juliano) jd: declinação (graus) e equação do tempo (minutos)
function posicao(jd) {
  const T = (jd - 2451545) / 36525;
  const L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(M * RAD) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * M * RAD) * (0.019993 - 0.000101 * T) + Math.sin(3 * M * RAD) * 0.000289;
  const lonVerd = L0 + C;
  const omega = 125.04 - 1934.136 * T;
  const lambda = lonVerd - 0.00569 - 0.00478 * Math.sin(omega * RAD);
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(omega * RAD);
  const decl = Math.asin(Math.sin(eps * RAD) * Math.sin(lambda * RAD)) / RAD;
  const y = Math.tan((eps / 2) * RAD) ** 2;
  const eqt = 4 / RAD * (y * Math.sin(2 * L0 * RAD) - 2 * e * Math.sin(M * RAD) + 4 * e * y * Math.sin(M * RAD) * Math.cos(2 * L0 * RAD) - 0.5 * y * y * Math.sin(4 * L0 * RAD) - 1.25 * e * e * Math.sin(2 * M * RAD));
  return { decl, eqt };
}

// minutos UTC (a partir da 0h UTC do dia) do nascer (sinal -1) ou do pôr (sinal +1)
function evento(jd0, lat, lon, sinal) {
  let min = 720 - 4 * lon; // primeira aproximação: meio-dia solar
  for (let i = 0; i < 3; i++) {
    const { decl, eqt } = posicao(jd0 + min / 1440);
    const cosH = Math.cos(90.833 * RAD) / (Math.cos(lat * RAD) * Math.cos(decl * RAD)) - Math.tan(lat * RAD) * Math.tan(decl * RAD);
    if (cosH > 1 || cosH < -1) return null; // sol não nasce ou não se põe (regiões polares)
    const H = Math.acos(cosH) / RAD;
    min = 720 - 4 * (lon - sinal * H) - eqt;
  }
  return min;
}

// { nascer, por } como instantes (Date) do dia de `data` no fuso `fuso`, para o ponto lat/lon.
// Sem ponto: nascer às 6h e pôr às 18h do relógio do aparelho. Polo sem nascer/pôr: null.
export function solDoDia({ lat, lon, data = new Date(), fuso } = {}) {
  if (lat == null || lon == null || !isFinite(lat) || !isFinite(lon)) {
    const n = new Date(data); n.setHours(6, 0, 0, 0);
    const p = new Date(data); p.setHours(18, 0, 0, 0);
    return { nascer: n, por: p, padrao: true };
  }
  const { a, m, d } = diaNoFuso(data, fuso);
  const utc0 = Date.UTC(a, m - 1, d);
  const jd0 = utc0 / 86400000 + 2440587.5;
  const n = evento(jd0, lat, lon, -1), p = evento(jd0, lat, lon, +1);
  if (n == null || p == null) return null;
  return { nascer: new Date(utc0 + n * 60000), por: new Date(utc0 + p * 60000), padrao: false };
}

// claro do nascer ao pôr do sol; escuro no resto
export function temaDoMomento({ nascer, por, agora = new Date() }) {
  const t = +agora;
  return t >= +nascer && t < +por ? 'light' : 'dark';
}
