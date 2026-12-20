/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

interface ImportMetaEnv {
  /** Apenas em `npm run dev` (.env.local); nunca embutidos no build de produção. */
  readonly VITE_FINNHUB_TOKEN?: string;
  readonly VITE_BRAPI_TOKEN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
