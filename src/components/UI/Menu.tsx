import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';

export interface ItemMenu {
  label: string;
  onSelect: () => void;
  icon?: ReactNode;
  disabled?: boolean;
  title?: string;
  danger?: boolean;
  separadorAntes?: boolean;
}

interface MenuProps {
  label: ReactNode;
  items: ItemMenu[];
  ariaLabel?: string;
  align?: 'left' | 'right';
  buttonClassName?: string;
}

/** Menu suspenso acessível (teclado: setas, Enter, Esc). */
export function Menu({ label, items, ariaLabel, align = 'right', buttonClassName }: MenuProps) {
  const [aberto, setAberto] = useState(false);
  const raizRef = useRef<HTMLDivElement>(null);
  const botaoRef = useRef<HTMLButtonElement>(null);
  const itensRef = useRef<Array<HTMLButtonElement | null>>([]);
  const menuId = useId();

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (raizRef.current && !raizRef.current.contains(e.target as Node)) setAberto(false);
    };
    document.addEventListener('mousedown', fora);
    requestAnimationFrame(() => itensRef.current.find((el) => el && !el.disabled)?.focus());
    return () => document.removeEventListener('mousedown', fora);
  }, [aberto]);

  function mover(delta: number) {
    const habilitados = itensRef.current.filter((el): el is HTMLButtonElement => !!el && !el.disabled);
    const atual = habilitados.indexOf(document.activeElement as HTMLButtonElement);
    habilitados[(atual + delta + habilitados.length) % habilitados.length]?.focus();
  }

  return (
    <div className="relative" ref={raizRef}>
      <button
        ref={botaoRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-controls={menuId}
        aria-label={ariaLabel}
        onClick={() => setAberto((v) => !v)}
        className={
          buttonClassName ??
          'inline-flex items-center gap-1.5 rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium text-slate-400 hover:bg-surface-2 hover:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500/50'
        }
      >
        {label}
      </button>
      {aberto && (
        <div
          id={menuId}
          role="menu"
          className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} top-full mt-1 min-w-56 bg-surface-1 border border-slate-700 rounded-xl p-1 shadow-2xl z-30`}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setAberto(false);
              botaoRef.current?.focus();
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              mover(1);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              mover(-1);
            } else if (e.key === 'Tab') setAberto(false);
          }}
        >
          {items.map((item, i) => (
            <div key={item.label}>
              {item.separadorAntes && <div className="my-1 border-t border-slate-700/70" />}
              <button
                ref={(el) => {
                  itensRef.current[i] = el;
                }}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                title={item.title}
                onClick={() => {
                  setAberto(false);
                  item.onSelect();
                }}
                className={[
                  'w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors focus:outline-none',
                  'disabled:opacity-40 disabled:cursor-not-allowed',
                  item.danger
                    ? 'text-rose-300 hover:bg-rose-950/50 focus:bg-rose-950/50'
                    : 'text-slate-300 hover:bg-surface-2 focus:bg-surface-2',
                ].join(' ')}
              >
                {item.icon && <span className="w-4 text-center text-slate-500">{item.icon}</span>}
                {item.label}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
