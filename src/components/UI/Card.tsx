import type { ReactNode } from 'react';

interface CardProps {
  children: ReactNode;
  className?: string;
  title?: string;
  subtitle?: ReactNode;
  action?: ReactNode;
  padded?: boolean;
}

export function Card({ children, className = '', title, subtitle, action, padded = true }: CardProps) {
  return (
    <section className={['bg-surface-1 rounded-xl border border-slate-700/50', className].join(' ')}>
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-700/50">
          <div>
            {title && <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">{title}</h2>}
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={padded ? 'p-5' : ''}>{children}</div>
    </section>
  );
}
