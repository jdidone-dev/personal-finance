import { useEffect, useRef, useState } from 'react';
import { useCarteira } from '../../context/CarteiraContext';
import { useConfig } from '../../context/ConfigContext';
import type { ApiTokens } from '../../utils/storage';
import { Button } from '../UI/Button';
import { IconeEngrenagem } from '../UI/Icones';
import { useToast } from '../UI/Toast';

const campoToken =
  'w-full bg-surface-0 border border-slate-600 rounded-lg px-3 py-1.5 text-xs mono text-slate-300 placeholder-slate-600 focus:outline-none focus:border-sky-500';

function CampoToken({
  id,
  rotulo,
  site,
  valor,
  placeholder,
  ajuda,
  doDeploy = false,
  onChange,
}: {
  id: keyof ApiTokens;
  rotulo: string;
  site: string;
  valor: string | undefined;
  placeholder: string;
  ajuda: string;
  /** Há um token embutido no build para esta fonte. */
  doDeploy?: boolean;
  onChange: (id: keyof ApiTokens, v: string) => void;
}) {
  const usandoDeploy = doDeploy && !valor?.trim();
  return (
    <div className="space-y-1.5">
      <label htmlFor={`token-${id}`} className="flex items-center gap-2">
        <span className="text-xs font-semibold text-slate-300">{rotulo}</span>
        <span className="text-xs text-slate-600">{site}</span>
      </label>
      <input
        id={`token-${id}`}
        type="password"
        autoComplete="off"
        spellCheck={false}
        value={valor ?? ''}
        onChange={(e) => onChange(id, e.target.value)}
        placeholder={usandoDeploy ? 'Usando o token do deploy' : placeholder}
        className={campoToken}
      />
      <p className="text-xs text-slate-600">
        {usandoDeploy ? (
          <span className="text-emerald-400/90">✓ Token configurado no deploy. Preencha só para usar outro. </span>
        ) : null}
        {ajuda}
      </p>
    </div>
  );
}

/** Painel de configurações: tokens de API, salvamento automático e dados locais. */
export function Configuracoes() {
  const [aberto, setAberto] = useState(false);
  const raizRef = useRef<HTMLDivElement>(null);
  const { tokensUsuario, tokensBuild, setTokens, preferencias, setPreferencia } = useConfig();
  const { esquecerDadosLocais } = useCarteira();
  const { mostrar } = useToast();

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (raizRef.current && !raizRef.current.contains(e.target as Node)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false);
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', fora);
      document.removeEventListener('keydown', esc);
    };
  }, [aberto]);

  const alterarToken = (id: keyof ApiTokens, v: string) => setTokens({ ...tokensUsuario, [id]: v });

  return (
    <div className="relative" ref={raizRef}>
      <Button
        size="icon"
        variant="ghost"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        title="Configurações"
        aria-label="Configurações"
      >
        <IconeEngrenagem className="w-4 h-4" />
      </Button>

      {aberto && (
        <div
          role="dialog"
          aria-label="Configurações"
          className="absolute right-0 top-full mt-1 w-[min(92vw,22rem)] bg-surface-1 border border-slate-700 rounded-xl p-4 shadow-2xl z-30 space-y-4 max-h-[80vh] overflow-y-auto"
        >
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Cotações</h3>
          <CampoToken
            id="brapi"
            rotulo="🇧🇷 BRAPI"
            site="brapi.dev"
            valor={tokensUsuario.brapi}
            doDeploy={Boolean(tokensBuild.brapi)}
            placeholder="Token opcional (mais requisições)"
            ajuda="Ações, FIIs, ETFs e BDRs da B3. Sem token o limite de requisições é menor."
            onChange={alterarToken}
          />
          <CampoToken
            id="finnhub"
            rotulo="🇺🇸 Finnhub"
            site="finnhub.io"
            valor={tokensUsuario.finnhub}
            doDeploy={Boolean(tokensBuild.finnhub)}
            placeholder="Necessário para ativos dos EUA"
            ajuda="Token gratuito em finnhub.io (60 req/min)."
            onChange={alterarToken}
          />
          <CampoToken
            id="coingecko"
            rotulo="₿ CoinGecko"
            site="coingecko.com"
            valor={tokensUsuario.coingecko}
            placeholder="Chave demo opcional"
            ajuda="Criptomoedas. Funciona sem chave, com limite menor."
            onChange={alterarToken}
          />
          <label className="flex items-start gap-2 text-xs text-slate-400">
            <input
              type="checkbox"
              className="mt-0.5 accent-sky-500"
              checked={preferencias.lembrarTokens}
              onChange={(e) => setPreferencia('lembrarTokens', e.target.checked)}
            />
            <span>
              Lembrar tokens neste navegador
              <span className="block text-slate-600">
                Ficam só no seu navegador (localStorage). Não use em computadores compartilhados.
              </span>
            </span>
          </label>

          <div className="border-t border-slate-700" />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Dados</h3>
          <label className="flex items-start gap-2 text-xs text-slate-400">
            <input
              type="checkbox"
              className="mt-0.5 accent-sky-500"
              checked={preferencias.autosave}
              onChange={(e) => setPreferencia('autosave', e.target.checked)}
            />
            <span>
              Salvar automaticamente neste navegador
              <span className="block text-slate-600">
                Protege contra perda ao fechar a aba. O arquivo .json continua sendo seu backup.
              </span>
            </span>
          </label>
          <Button
            size="sm"
            variant="ghost"
            className="text-rose-300 hover:text-rose-200"
            onClick={() => {
              if (window.confirm('Apagar a cópia da carteira e os tokens salvos neste navegador?')) {
                setPreferencia('lembrarTokens', false);
                void esquecerDadosLocais().then(() =>
                  mostrar(
                    preferencias.autosave
                      ? 'Dados locais apagados. A carteira aberta volta a ser salva na próxima alteração.'
                      : 'Dados locais apagados.',
                    'sucesso'
                  )
                );
              }
            }}
          >
            Apagar dados salvos neste navegador
          </Button>
        </div>
      )}
    </div>
  );
}
