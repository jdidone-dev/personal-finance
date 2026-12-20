import { OUTROS } from '../../utils/cores';

interface BadgeProps {
  label: string;
  /** Cor de identidade (mesma usada nos gráficos). O texto mantém a cor neutra. */
  cor?: string;
}

export function Badge({ label, cor = OUTROS }: BadgeProps) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-xs font-medium bg-surface-2/70 text-slate-200 whitespace-nowrap">
      <span className="inline-block w-2 h-2 rounded-full shrink-0" style={{ background: cor }} aria-hidden="true" />
      {label}
    </span>
  );
}
