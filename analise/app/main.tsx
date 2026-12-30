// Ordem importa: sb-env define as chaves da sync ANTES de o motor carregar.
import './sb-env';
import '@fontsource/outfit/400.css';
import '@fontsource/outfit/500.css';
import '../../design/tokens.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { applyTheme, migraParaSol, iniciaTemaAutomatico, usarPonto, AVISO_SOL } from './theme';
import { pontoDaPrevisao } from './amanha-app';
import { boot, toast, getState } from './store';
import { App } from './App';
import { runGarminSync } from './garmin-sync';
import { syncTracks } from './track-sync';

// Prévia (só no build de prévia, VITE_PREVIA=1): abre com os dados sintéticos de exemplo,
// nada do Lucas, para ver o visual no iPhone antes de publicar.
const previa: Promise<void> = import.meta.env.VITE_PREVIA === '1'
  ? import('../golden/sintetico.state.json').then((m) => { try { if (!localStorage.getItem('apex.analise.v1')) localStorage.setItem('apex.analise.v1', JSON.stringify(m.default)); } catch { /* sem storage */ } })
  : Promise.resolve();
const migrou = migraParaSol();
applyTheme();
const root = createRoot(document.getElementById('root')!);
previa.then(() => boot())
  .catch((e) => console.error('[apex] falha ao abrir', e))
  .finally(() => {
    root.render(<StrictMode><App /></StrictMode>);
    // tema conforme o sol: o ponto da previsão (a conta é só no aparelho)
    try { usarPonto(pontoDaPrevisao(getState())); } catch { usarPonto(null); }
    iniciaTemaAutomatico();
    if (migrou) setTimeout(() => toast(AVISO_SOL, 9000), 900);
    // Garmin: depois que a tela já apareceu, sem atrasar a abertura (no máximo a cada 15 min)
    setTimeout(() => { runGarminSync(); }, 2000);
    setTimeout(() => { syncTracks(); }, 4000); // trajetos nos dois aparelhos
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') runGarminSync(); });
  });

// Offline (Etapa 4): o service worker só existe no build publicado
if (import.meta.env.PROD && import.meta.env.VITE_PREVIA !== '1' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js', { scope: './' }).catch((e) => console.warn('[apex] offline indisponível', e)); });
}
