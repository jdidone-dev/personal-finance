import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from './Button';

/** Avisa quando há uma nova versão do app (service worker) e permite atualizar na hora. */
export function AvisoAtualizacao() {
  const {
    needRefresh: [precisaAtualizar, setPrecisaAtualizar],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError(erro) {
      console.warn('Falha ao registrar o service worker', erro);
    },
  });

  if (!precisaAtualizar) return null;
  return (
    <div
      className="fixed bottom-4 right-4 z-[60] flex items-center gap-3 rounded-lg border border-sky-700/60 bg-surface-1 px-4 py-3 text-sm text-slate-200 shadow-2xl"
      role="status"
    >
      <span>Nova versão disponível.</span>
      <Button size="sm" variant="primary" onClick={() => void updateServiceWorker(true)}>
        Atualizar
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setPrecisaAtualizar(false)}>
        Depois
      </Button>
    </div>
  );
}
