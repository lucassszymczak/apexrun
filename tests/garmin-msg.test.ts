// Aviso de falha do Garmin (05/12/2026): diz o código que o Garmin devolveu, a etapa e a hora da
// próxima tentativa; enquanto o app só espera a hora, repete a causa da última falha.
import { describe, it, expect } from 'vitest';
import { GarminError } from '../analise/app/garmin';
import { msgGarminFora, causaGarmin } from '../analise/app/garmin-sync';

const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const R = '2026-12-05T14:30:00.000Z';
describe('aviso do Garmin', () => {
  it('código e etapa', () => {
    const e = new GarminError('garmin_fora', 'x', R, { garminStatus: 503, etapa: 'lista', tentativas: 1 });
    expect(msgGarminFora(e)).toBe('O Garmin não respondeu ao buscar a lista de treinos (código 503 do Garmin). Próxima tentativa a partir das ' + hora(R) + '.');
  });
  it('sem resposta e renovação do acesso', () => {
    const e = new GarminError('garmin_fora', 'x', R, { garminStatus: 0, etapa: 'token' });
    expect(causaGarmin(e)).toBe('O Garmin não respondeu ao renovar o acesso do dia (sem resposta em 18 s).');
  });
  it('limite (429)', () => {
    expect(causaGarmin(new GarminError('limite', 'x', R, { garminStatus: 429, etapa: 'nota' }))).toBe('O Garmin pediu uma pausa ao buscar as notas (RPE) (limite de pedidos, código 429).');
  });
  it('esperando a hora: repete a causa anterior', () => {
    const e = new GarminError('garmin_fora', 'x', R, { esperando: true, tentativas: 3 });
    expect(causaGarmin(e)).toBeNull();
    expect(msgGarminFora(e, 'O Garmin não respondeu ao buscar a lista de treinos (código 500 do Garmin).')).toBe('O Garmin não respondeu ao buscar a lista de treinos (código 500 do Garmin). O app espera um pouco para não insistir (3ª falha seguida). Próxima tentativa a partir das ' + hora(R) + '.');
  });
  it('resposta antiga da função (sem detalhe): mensagem de antes', () => {
    expect(msgGarminFora(new GarminError('garmin_fora', 'x'))).toBe('O Garmin não respondeu. O app tenta de novo sozinho mais tarde.');
  });
});
