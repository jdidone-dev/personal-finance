import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

type TipoToast = 'sucesso' | 'erro' | 'info';

interface Toast {
  id: number;
  tipo: TipoToast;
  mensagem: string;
  acao?: { label: string; onClick: () => void };
}

interface ToastContextType {
  mostrar: (mensagem: string, tipo?: TipoToast, acao?: Toast['acao']) => void;
}

const ToastContext = createContext<ToastContextType | null>(null);

const ESTILO: Record<TipoToast, string> = {
  sucesso: 'border-emerald-700/60 bg-emerald-950/90 text-emerald-200',
  erro: 'border-rose-700/60 bg-rose-950/90 text-rose-200',
  info: 'border-slate-600 bg-surface-1/95 text-slate-200',
};

let proximoId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const remover = useCallback((id: number) => {
    setToasts((t) => t.filter((x) => x.id !== id));
  }, []);

  // Até 3 avisos; no desktop ficam à esquerda para não cobrir os botões dos diálogos (alinhados à direita).
  const mostrar = useCallback<ToastContextType['mostrar']>(
    (mensagem, tipo = 'info', acao) => {
      const id = proximoId++;
      setToasts((t) => [...t.slice(-2), { id, tipo, mensagem, acao }]);
      setTimeout(() => remover(id), acao ? 7000 : 4000);
    },
    [remover]
  );

  const value = useMemo(() => ({ mostrar }), [mostrar]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="fixed bottom-4 left-1/2 -translate-x-1/2 sm:left-4 sm:translate-x-0 z-[60] flex flex-col gap-2 w-[min(92vw,24rem)]"
        role="status"
        aria-live="polite"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-sm shadow-2xl ${ESTILO[t.tipo]}`}
          >
            <span>{t.mensagem}</span>
            <div className="flex items-center gap-2 shrink-0">
              {t.acao && (
                <button
                  type="button"
                  className="font-semibold underline underline-offset-2"
                  onClick={() => {
                    t.acao!.onClick();
                    remover(t.id);
                  }}
                >
                  {t.acao.label}
                </button>
              )}
              <button
                type="button"
                aria-label="Fechar aviso"
                className="opacity-60 hover:opacity-100"
                onClick={() => remover(t.id)}
              >
                ✕
              </button>
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast(): ToastContextType {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast deve ser usado dentro de ToastProvider');
  return ctx;
}
