// HOJE — "como você está e o que fazer hoje". Porta de renderHoje (app antigo),
// com a Leitura do Coach (antiga aba Coach) e o layout aprovado (design/telas/Main e HojeDesktop).
import { IconAlertTriangle, IconMessageCircle, IconCalendarEvent, IconChevronRight, IconPlus, IconRoute, IconBike, IconRun, IconCircleCheck, IconArrowRight } from '@tabler/icons-react';
import * as E from '../../engine.mjs';
import { PeriodoSel } from './PeriodoSel';
import { usePeriodo, filtra, ehAtual, comTreinos } from '../periodo';
import { useApex } from '../store';
import { href } from '../route';
import { PageHead } from '../Shell';
import { Card, CardH, Stat, Rich, Empty, Heroi, IC } from '../ui';
import { dec, signed, km, dur, dayMon, todayLabel, readyTone, workoutTitle, noEmoji, recoveryPt, recoveryTone, typeName } from '../fmt';
import { MiniRoute } from './parts';
import { ParaCompletarCard } from './ParaCompletar';
import { HistoriaCard } from './Leitura';
import { AmanhaCard, PlanoLinha } from './Amanha';
import { AvisoEquipCard } from './Equipamentos';
import { RetroCardHoje } from './Retrospectiva';

export function Hoje() {
  const { st } = useApex();
  const per = usePeriodo(), pAtual = ehAtual(per, st) ? per : '12m';
  const a = st.athlete, ws = filtra(E.sortedWorkouts(), pAtual, st);
  if (!ws.length) {
    return (<>
      <PageHead title="Hoje" sub={todayLabel()} />
      <Card><Empty icon={<IconRoute size={32} stroke={1.75} />}><b>Nenhum treino ainda.</b><br />Importe um .FIT do relógio ou registre à mão — o painel se monta sozinho.</Empty>
        <a className="btn" href={href('importar')}><IconPlus size={18} stroke={2} aria-hidden="true" />Importar treino</a></Card>
    </>);
  }
  const cx = comTreinos(ws, () => E.coachContext(ws, a));
  const rt = readyTone(cx.rd.score);
  // ---- ciclo e plano da semana (mesmas contas do renderHoje) ----
  const race = st.race;
  const blk = race ? E.mBlock(race) : null, phase = blk ? E.mPhase(blk, race) : null;
  const ccRuns = race ? E.cycleRunsInRange(race) : [], ccKm = ccRuns.reduce((s: number, w: any) => s + (w.distKm || 0), 0);
  const info = E.mWeekInfo(0), wk = st.planWeeks && st.planWeeks[info.key];
  const sessions: any[] = wk && wk.sessions ? wk.sessions.slice().sort((x: any, y: any) => (x.dow || 0) - (y.dow || 0)) : [];
  const trainS = sessions.filter((s) => !E.mType(s.type).rest);
  const okN = trainS.filter((s) => { const x = E.mSessStatus(s, info); return x === 'done' || x === 'adapted'; }).length;
  const pct = trainS.length ? Math.round(okN / trainS.length * 100) : 0;
  // ---- último treino (design: o mais recente, de qualquer modalidade) ----
  const last = ws[ws.length - 1];
  // história: a da última corrida (a bike não tem leitura)
  const lastRun = [...ws].reverse().find((x: any) => E.isRun(x)) || null;
  // Como no app antigo: a bike entra na carga (TRIMP), mas fica fora das métricas de corrida (EF, deriva, pace).
  const isBk = E.isBike(last), ef = isBk ? null : E.computeEF(last);
  let dec_: number | null = null; if (!isBk) { try { dec_ = E.computeDecoupling(last); } catch { /* idem app antigo */ } }
  const trimp = E.computeTrimp(last, a);
  const lines: { c: string; t: string }[] = E.hojeCoachLines(cx);
  const alertTxt = noEmoji(a.alert || '');
  const [alertHead, ...alertRest] = alertTxt.split(/\s*·\s*/);

  // número principal: a prontidão (o anel saiu; o estado continua com ícone e palavra)
  const heroi = <Heroi className="ready" rotulo="Prontidão" valor={cx.rd.score} tone={rt.tone} estado={rt.label} fraseHtml={E.hojeVerdict(cx)} doc="readiness" band={rt.label} />;

  // sinais do dia (vidro): forma, sono, FC de repouso e km em 7 dias; a unidade vai no rótulo
  const sinais = (
    <Card className="vidro sinais" aria-label="Sinais de hoje">
      <div className="grid-4">
        {cx.tsb != null ? <Stat v={signed(cx.tsb, 0)} l="forma" doc="form" title="Forma (TSB)" band={E.tsbState(cx.tsb)} /> : null}
        {cx.sleepLast ? <Stat v={dec(cx.sleepLast.value, 1)} l="h de sono" doc="readiness" title="Sono" band={'noite de ' + dayMon(cx.sleepLast.date)} /> : null}
        {cx.restTr ? <Stat v={Math.round(cx.restTr.latest)} l="FC repouso" doc="fcrep" band={cx.restTr.baseline != null ? 'seu normal: ' + Math.round(cx.restTr.baseline) + ' bpm' : undefined} /> : null}
        <Stat v={km(E.week7Km(cx.runs))} l="km / 7 dias" />
      </div>
    </Card>
  );

  const coach = (
    <Card className="vidro">
      <CardH icon={<IconMessageCircle {...IC} />} title="Leitura do Coach" />
      <ul className="insights">
        {lines.map((l, i) => <li key={i}><LinhaIc c={l.c} /><Rich html={l.t} /></li>)}
      </ul>
      <a className="link" href={href('coach')}>Ver leitura completa</a>
    </Card>
  );

  const plan = race ? (
    <Card className="vidro">
      <div className="row between wrap">
        <div className="stack" style={{ gap: 0 }}>
          <h2 className="lead">Plano da semana</h2>
          {!sessions.length ? <span className="f-apoio muted">Nenhum treino programado nesta semana.</span>
            : <span className="f-apoio muted"><b className="tn">{okN} de {trainS.length}</b> cumpridos</span>}
        </div>
        <a className="btn" href={href('mais', 'maratona')}><IconCalendarEvent size={18} stroke={1.75} aria-hidden="true" />{sessions.length ? 'Ver semana' : 'Lançar treinos'}</a>
      </div>
      {sessions.length ? (<>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }} aria-label="Sessões da semana">
          {sessions.map((s, i) => {
            const x = E.mSessStatus(s, info), ok = x === 'done' || x === 'adapted';
            const tone = ok ? 'ok' : x === 'missed' ? 'alerta' : 'neutro';
            return <span key={i} className={'badge ' + tone} title={E.mType(s.type).label}>{(E.M_DOW[(s.dow || 1) - 1] || '')} · {E.mType(s.type).label}{ok ? ' · feito' : x === 'missed' ? ' · não feito' : ''}</span>;
          })}
        </div>
        <div className="bar"><i style={{ width: pct + '%' }} /></div>
      </>) : null}
    </Card>
  ) : null;

  const lastCard = (
    <Card as="a" className="vidro lastw" href={href('treino', last.id)} aria-label={'Abrir o último treino: ' + workoutTitle(last)} style={{ color: 'var(--texto)', textDecoration: 'none' }}>
      <div className="row" style={{ alignItems: 'center' }}>
        <MiniRoute w={last} size={56} />
        <div className="stack grow" style={{ gap: 0, flex: 1, minWidth: 0 }}>
          <div className="row between" style={{ gap: 8 }}>
            <span className="lead lastw-t">{workoutTitle(last)}</span>
            <span className="f-apoio muted" style={{ flexShrink: 0 }}>{dayMon(last.date)}</span>
          </div>
          <span className="f-apoio muted tn">{[last.distKm ? km(last.distKm) + ' km' : '', last.durationSec ? dur(last.durationSec) : '', last.hrAvg ? last.hrAvg + ' bpm' : ''].filter(Boolean).join(' · ')}</span>
          <span className="f-apoio muted tn">{[isBk ? 'bike' : typeName(last.type).toLowerCase(),
            !isBk && last.distKm && last.durationSec ? E.paceStr(last.durationSec / last.distKm) + '/km' : '',
            ef != null ? 'EF ' + dec(ef * 1000, 1) : '', dec_ != null ? 'deriva ' + dec(dec_, 1) + '%' : '',
            trimp != null ? 'TRIMP ' + Math.round(trimp) : '', last.temp != null ? Math.round(last.temp) + ' °C' : ''].filter(Boolean).join(' · ')}</span>
        </div>
        <IconChevronRight size={24} stroke={1.75} aria-hidden="true" />
      </div>
    </Card>
  );

  const cycle = race ? (
    <Card as="a" href={href('mais', 'maratona')} style={{ color: 'var(--texto)', textDecoration: 'none' }} aria-label={'Abrir ' + (race.name || 'o ciclo de prova')}>
      <div className="row between" style={{ alignItems: 'baseline' }}>
        <h2 className="lead">{noEmoji(race.name || 'Prova')}</h2>
        {blk ? <span className="tn" style={{ color: 'var(--magenta-texto)', fontWeight: 500, fontSize: 16 }}>{blk.days >= 0 ? 'faltam ' + blk.days + ' dias' : 'prova há ' + (-blk.days) + ' dias'}</span> : null}
      </div>
      {phase ? <div className="phases" role="img" aria-label={`Fase ${phase.idx + 1} de 4: ${phase.name}`}>{[0, 1, 2, 3].map((k) => <i key={k} className={k === phase.idx ? 'on' : k < phase.idx ? 'done' : ''} />)}</div> : null}
      <span className="f-apoio muted">{phase ? phase.name + ' · ' : ''}{blk ? 'semana ' + blk.cur + ' de ' + blk.N : ''}</span>
      <span className="f-apoio muted"><b className="tn">{ccRuns.length}</b> corrida{ccRuns.length === 1 ? '' : 's'} e <b className="tn">{km(ccKm)} km</b> acumulados no ciclo</span>
    </Card>
  ) : null;
  const planoLinha = race ? <PlanoLinha /> : null;

  const recov = cx.recov ? (
    <Card as="a" href={href('mais', 'recuperacao')} style={{ color: 'var(--texto)', textDecoration: 'none' }} className="only-desk">
      <div className="row between">
        <div className="stack" style={{ gap: 0 }}>
          <h2 className="lead">Recuperação</h2>
          <span className="f-apoio muted">{recoveryPt(cx.recov.label)}{cx.sleepLast ? ' · sono de ' + dec(cx.sleepLast.value, 1) + ' h' : ''}</span>
        </div>
        <span className="tn" style={{ fontSize: 28, lineHeight: '32px', fontWeight: 500, color: `var(--${recoveryTone(cx.recov.score)})` }}>{cx.recov.score}</span>
      </div>
    </Card>
  ) : null;

  // Ordem no celular: alerta · número · Para completar · sinais · último treino · avisos de
  // equipamento e retrospectiva · Coach · plano · o resto. No computador, duas colunas.
  const o = (n: number, el: any) => <div className="hoje-o" style={{ order: n }}>{el}</div>;
  return (<>
    <PageHead heroi title="Hoje" sub={<><span className="only-mob">{todayLabel()}</span><span className="only-desk">{todayLabel(true)}</span></>} right={<PeriodoSel soAtual />} />
    {alertTxt ? (
      <Card className="alert" role="alert">
        <IconAlertTriangle size={24} stroke={1.75} color="var(--alerta)" style={{ flexShrink: 0 }} aria-hidden="true" />
        <div className="stack" style={{ gap: 0 }}>
          <span className="t">{alertHead}</span>
          {alertRest.length ? <span className="f-apoio muted">{alertRest.join(' · ')}</span> : null}
        </div>
      </Card>
    ) : null}
    {heroi}
    <div className="cols hoje-cols">
      <div className="col">{o(1, <ParaCompletarCard />)}{o(2, sinais)}{o(3, lastCard)}{o(4, <AvisoEquipCard />)}{o(5, <RetroCardHoje />)}{o(7, plan)}{o(10, cycle)}{o(11, planoLinha)}</div>
      <div className="col">{o(6, coach)}{o(8, lastRun ? <HistoriaCard w={lastRun} st={st} titulo={'Último treino · história · ' + dayMon(lastRun.date)} /> : null)}{o(9, <AmanhaCard />)}{o(12, recov)}</div>
    </div>
  </>);
}

// ícone de cada linha do Coach: check (o que foi bem), alerta (o que observar), seta (amanhã)
function LinhaIc({ c }: { c: string }) {
  if (c === 'g') return <IconCircleCheck size={24} stroke={1.75} color="var(--ok)" aria-hidden="true" />;
  if (c === 'w') return <IconAlertTriangle size={24} stroke={1.75} color="var(--atencao)" aria-hidden="true" />;
  return <IconArrowRight size={24} stroke={1.75} color="var(--ciano-forte)" aria-hidden="true" />;
}

export function ModalIcon({ w, size = 20 }: { w: any; size?: number }) {
  return E.isBike(w) ? <IconBike size={size} stroke={1.75} aria-hidden="true" /> : <IconRun size={size} stroke={1.75} aria-hidden="true" />;
}
