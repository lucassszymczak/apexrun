// Testes do tema "Conforme o sol" (Atmosfera, critério 4). Roda com: node analise/sol.test.mjs
// Referência: horários de nascer e pôr do sol (Brasília, UTC−3), tolerância de 3 minutos.
import { solDoDia, temaDoMomento, diaNoFuso } from './app/sol.mjs';

let pass = 0, fail = 0;
const ok = (n, c, got) => { if (c) pass++; else fail++; console.log(`  ${c ? '✓' : '✗'} ${n}` + (got !== undefined ? `  (${got})` : '')); };
const BR = 'America/Sao_Paulo';
// instante de um horário de Brasília (UTC−3, sem horário de verão desde 2019)
const brt = (iso, hm) => new Date(`${iso}T${hm}:00-03:00`);
const hm = (d) => new Intl.DateTimeFormat('pt-BR', { timeZone: BR, hour: '2-digit', minute: '2-digit' }).format(d);
const perto = (a, b) => Math.abs(+a - +b) <= 3 * 60000;

console.log('\n== horários de referência ==');
const casos = [
  ['Curitiba 30/12/2026', -25.43, -49.27, '2026-12-30', '05:28', '19:10'],
  ['Curitiba 21/06/2027', -25.43, -49.27, '2027-06-21', '07:02', '17:35'],
  ['Recife 30/12/2026', -8.05, -34.90, '2026-12-30', '05:04', '17:39'],
];
for (const [nome, lat, lon, dia, n, p] of casos) {
  const s = solDoDia({ lat, lon, data: brt(dia, '12:00'), fuso: BR });
  ok(nome + ' · nascer ' + n, perto(s.nascer, brt(dia, n)), hm(s.nascer));
  ok(nome + ' · pôr ' + p, perto(s.por, brt(dia, p)), hm(s.por));
}

console.log('\n== troca exata ==');
const s = solDoDia({ lat: -25.43, lon: -49.27, data: brt('2026-12-30', '12:00'), fuso: BR });
ok('1 ms antes do nascer: escuro', temaDoMomento({ ...s, agora: new Date(+s.nascer - 1) }) === 'dark');
ok('no nascer: claro', temaDoMomento({ ...s, agora: s.nascer }) === 'light');
ok('1 ms antes do pôr: claro', temaDoMomento({ ...s, agora: new Date(+s.por - 1) }) === 'light');
ok('no pôr: escuro', temaDoMomento({ ...s, agora: s.por }) === 'dark');

console.log('\n== virada do dia ==');
const antes = solDoDia({ lat: -25.43, lon: -49.27, data: brt('2026-12-30', '23:59'), fuso: BR });
const depois = solDoDia({ lat: -25.43, lon: -49.27, data: brt('2026-12-31', '00:00'), fuso: BR });
ok('23h59 ainda usa o dia 30', diaNoFuso(antes.nascer, BR).d === 30);
ok('0h00 já usa o dia 31', diaNoFuso(depois.nascer, BR).d === 31);
ok('meia-noite é escuro', temaDoMomento({ ...depois, agora: brt('2026-12-31', '00:00') }) === 'dark');
ok('o nascer do dia 31 vem cerca de 24 h depois do dia 30', Math.abs((+depois.nascer - +antes.nascer) / 3600000 - 24) < 0.1);

console.log('\n== sem ponto ==');
const sp = solDoDia({ lat: null, lon: null, data: new Date(2026, 11, 30, 10) });
ok('sem ponto: nascer às 6h', sp.padrao && sp.nascer.getHours() === 6 && sp.nascer.getMinutes() === 0);
ok('sem ponto: pôr às 18h', sp.por.getHours() === 18 && sp.por.getMinutes() === 0);
ok('sem ponto, 5h59: escuro', temaDoMomento({ ...sp, agora: new Date(2026, 11, 30, 5, 59) }) === 'dark');
ok('sem ponto, 12h: claro', temaDoMomento({ ...sp, agora: new Date(2026, 11, 30, 12) }) === 'light');

console.log('\n== aparelho em outro fuso ==');
// o mesmo ponto (Curitiba) visto por um aparelho em Lisboa: os instantes são os mesmos
const lis = solDoDia({ lat: -25.43, lon: -49.27, data: brt('2026-12-30', '12:00'), fuso: 'Europe/Lisbon' });
ok('nascer igual (mesmo instante)', +lis.nascer === +s.nascer, hm(lis.nascer));
ok('pôr igual (mesmo instante)', +lis.por === +s.por, hm(lis.por));
// às 22h de Brasília já é dia 31 em Lisboa (1h): o dia do fuso do aparelho manda
const lis2 = solDoDia({ lat: -25.43, lon: -49.27, data: brt('2026-12-30', '22:00'), fuso: 'Europe/Lisbon' });
ok('22h em Brasília = dia 31 em Lisboa: usa o sol do dia 31', diaNoFuso(lis2.nascer, BR).d === 31);
ok('e o tema segue certo (escuro às 22h de Brasília)', temaDoMomento({ ...lis2, agora: brt('2026-12-30', '22:00') }) === 'dark');

console.log('\n== regiões polares ==');
ok('sem nascer nem pôr (polo no inverno): devolve null', solDoDia({ lat: 80, lon: 0, data: new Date(Date.UTC(2026, 11, 21, 12)), fuso: 'UTC' }) === null);

console.log(`\n=== RESULTADO: ${pass} passaram, ${fail} falharam ===`);
if (fail) process.exit(1);
