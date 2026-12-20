interface Opcao<T extends string> {
  valor: T;
  label: string;
  extra?: string;
}

interface SegmentadoProps<T extends string> {
  opcoes: Opcao<T>[];
  valor: T;
  onChange: (v: T) => void;
  ariaLabel: string;
}

/** Controle segmentado (grupo de botões exclusivos). */
export function Segmentado<T extends string>({ opcoes, valor, onChange, ariaLabel }: SegmentadoProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex self-start rounded-lg overflow-hidden border border-slate-700 text-xs"
    >
      {opcoes.map((o, i) => (
        <button
          key={o.valor}
          type="button"
          aria-pressed={valor === o.valor}
          onClick={() => onChange(o.valor)}
          className={[
            'px-3 py-1 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-500/60',
            i > 0 ? 'border-l border-slate-700' : '',
            valor === o.valor ? 'bg-slate-700 text-slate-200' : 'text-slate-500 hover:text-slate-300',
          ].join(' ')}
        >
          {o.label}
          {o.extra && <span className="ml-1 text-slate-500">{o.extra}</span>}
        </button>
      ))}
    </div>
  );
}
