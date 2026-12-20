import { cloneElement, isValidElement, useId } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { labelClass } from './styles';

interface CampoProps {
  label: ReactNode;
  children: ReactElement<{ id?: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }>;
  dica?: ReactNode;
  erro?: string | null;
  className?: string;
}

/** Rótulo + controle + dica/erro, com associação acessível (id, aria-describedby). */
export function Campo({ label, children, dica, erro, className = '' }: CampoProps) {
  const id = useId();
  const descId = `${id}-desc`;
  const controle = isValidElement(children)
    ? cloneElement(children, {
        id,
        'aria-describedby': dica || erro ? descId : undefined,
        'aria-invalid': erro ? true : undefined,
      })
    : children;
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {controle}
      {(erro || dica) && (
        <p id={descId} className={`text-xs ${erro ? 'text-rose-400' : 'text-slate-500'}`}>
          {erro || dica}
        </p>
      )}
    </div>
  );
}

/** Rodapé padrão dos formulários em modal. */
export function RodapeModal({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap justify-end gap-2 pt-2">{children}</div>;
}
