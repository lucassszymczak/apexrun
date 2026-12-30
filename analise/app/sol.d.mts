export function diaNoFuso(agora: Date, fuso?: string): { a: number; m: number; d: number };
export function solDoDia(o?: { lat?: number | null; lon?: number | null; data?: Date; fuso?: string }): { nascer: Date; por: Date; padrao: boolean } | null;
export function temaDoMomento(o: { nascer: Date; por: Date; agora?: Date }): 'light' | 'dark';
