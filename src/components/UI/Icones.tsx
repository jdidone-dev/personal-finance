import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;

function Base({ children, ...props }: P) {
  return (
    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2} aria-hidden="true" {...props}>
      {children}
    </svg>
  );
}

const lc = { strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const IconeGrafico = (p: P) => (
  <Base strokeWidth={1.5} {...p}>
    <path
      {...lc}
      d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
    />
  </Base>
);

export const IconeUpload = (p: P) => (
  <Base {...p}>
    <path {...lc} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
  </Base>
);

export const IconeDownload = (p: P) => (
  <Base {...p}>
    <path {...lc} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
  </Base>
);

export const IconeMais = (p: P) => (
  <Base {...p}>
    <path {...lc} d="M12 4v16m8-8H4" />
  </Base>
);

export const IconeEngrenagem = (p: P) => (
  <Base {...p}>
    <path
      {...lc}
      d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
    />
    <path {...lc} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
  </Base>
);

export const IconeOlho = (p: P) => (
  <Base {...p}>
    <path {...lc} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    <path
      {...lc}
      d="M2.458 12C3.732 7.943 7.523 5 12 5s8.268 2.943 9.542 7c-1.274 4.057-5.065 7-9.542 7S3.732 16.057 2.458 12z"
    />
  </Base>
);

export const IconeOlhoFechado = (p: P) => (
  <Base {...p}>
    <path
      {...lc}
      d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88L3 3m6.88 6.88l4.24 4.24M21 21l-6.88-6.88m4.6-1.12A9.96 9.96 0 0021.542 12C20.268 7.943 16.478 5 12 5c-1.06 0-2.08.165-3.04.47"
    />
  </Base>
);

export const IconeDesfazer = (p: P) => (
  <Base {...p}>
    <path {...lc} d="M3 10h10a5 5 0 015 5v2M3 10l5 5m-5-5l5-5" />
  </Base>
);

export const IconeRefazer = (p: P) => (
  <Base {...p}>
    <path {...lc} d="M21 10H11a5 5 0 00-5 5v2m15-7l-5 5m5-5l-5-5" />
  </Base>
);

export const IconeAtualizar = (p: P) => (
  <Base {...p}>
    <path
      {...lc}
      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
    />
  </Base>
);

export const IconeLapis = (p: P) => (
  <Base {...p}>
    <path
      {...lc}
      d="M15.232 5.232l3.536 3.536M9 13l6.232-6.232a2.5 2.5 0 113.536 3.536L12.536 16.536 8 18l1.464-4.536z"
    />
  </Base>
);

export const IconeLixeira = (p: P) => (
  <Base {...p}>
    <path
      {...lc}
      d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M9 7V4a1 1 0 011-1h4a1 1 0 011 1v3M4 7h16"
    />
  </Base>
);

export const IconeMenu = (p: P) => (
  <Base {...p}>
    <path {...lc} d="M4 6h16M4 12h16M4 18h16" />
  </Base>
);
