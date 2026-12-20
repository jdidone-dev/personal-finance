import { useCarteira } from '../../context/CarteiraContext';
import { useConfig } from '../../context/ConfigContext';
import type { ExchangeRateState } from '../../hooks/useExchangeRate';
import { getCurrentAnoMes, getCurrentData } from '../../utils/dates';
import { formatCurrency, formatDataISO, formatUSD } from '../../utils/format';
import { Button } from '../UI/Button';
import {
  IconeDesfazer,
  IconeDownload,
  IconeGrafico,
  IconeMenu,
  IconeOlho,
  IconeOlhoFechado,
  IconeRefazer,
} from '../UI/Icones';
import { Menu } from '../UI/Menu';
import { SENSIVEL } from '../UI/styles';
import { Configuracoes } from './Configuracoes';

export type AcaoHeader =
  'snapshot' | 'consolidar' | 'importarB3' | 'ir' | 'cadastros' | 'corretora' | 'ativo' | 'salvarComo' | 'fechar';

interface HeaderProps {
  patrimonioBRL: number;
  valorUSDNaoConvertido: number;
  hasUSAtivos: boolean;
  cambio: ExchangeRateState;
  onAcao: (acao: AcaoHeader) => void;
  onSalvar: () => void;
}

function StatusSalvamento() {
  const { temAlteracoesNaoSalvas, statusAutosave, nomeArquivo } = useCarteira();
  let texto: string;
  let cor = 'text-slate-500';
  if (statusAutosave === 'erro') {
    texto = 'Falha ao salvar no navegador';
    cor = 'text-rose-400';
  } else if (temAlteracoesNaoSalvas) {
    texto = statusAutosave === 'salvo' ? 'Salvo no navegador · arquivo desatualizado' : 'Alterações não salvas';
    cor = 'text-amber-400/90';
  } else {
    texto = nomeArquivo ? `Salvo em ${nomeArquivo}` : 'Salvo';
  }
  return (
    <span className={`text-[11px] ${cor} truncate max-w-[16rem]`} title={nomeArquivo ?? undefined}>
      {statusAutosave === 'pendente' ? 'Salvando no navegador…' : texto}
    </span>
  );
}

export function Header({ patrimonioBRL, valorUSDNaoConvertido, hasUSAtivos, cambio, onAcao, onSalvar }: HeaderProps) {
  const { podeDesfazer, podeRefazer, desfazer, refazer, temAlteracoesNaoSalvas } = useCarteira();
  const { preferencias, setPreferencia } = useConfig();
  const hoje = getCurrentData();
  const mes = getCurrentAnoMes();
  const semCambio = hasUSAtivos && cambio.rate === null;

  return (
    <header className="sticky top-0 z-20 bg-surface-0/90 backdrop-blur border-b border-slate-800">
      <div className="max-w-screen-xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-sky-600/20 flex items-center justify-center shrink-0">
            <IconeGrafico className="w-4 h-4 text-sky-400" />
          </div>
          <div className="flex flex-col min-w-0">
            <div className="flex items-baseline gap-2 min-w-0">
              <span className="text-sm font-semibold text-slate-200 hidden sm:inline">Investimentos</span>
              <span className={`mono text-sm text-slate-300 ${SENSIVEL}`}>
                {cambio.loading && hasUSAtivos ? '…' : formatCurrency(patrimonioBRL)}
              </span>
              {valorUSDNaoConvertido > 0 && (
                <span className={`mono text-xs text-amber-400/90 ${SENSIVEL}`} title="Sem cotação USD/BRL">
                  + {formatUSD(valorUSDNaoConvertido)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 min-w-0">
              <StatusSalvamento />
              {hasUSAtivos && (
                <span className="text-[11px] text-slate-500 hidden md:inline">
                  {cambio.loading ? (
                    '· buscando USD/BRL…'
                  ) : cambio.error ? (
                    <button
                      type="button"
                      onClick={cambio.refetch}
                      className="text-rose-400 hover:text-rose-300"
                      title={cambio.error}
                    >
                      · USD/BRL indisponível — tentar de novo
                    </button>
                  ) : cambio.rate !== null ? (
                    <>
                      · US$ 1 = <span className="mono">{formatCurrency(cambio.rate)}</span>
                    </>
                  ) : null}
                </span>
              )}
            </div>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-1" aria-label="Ações da carteira">
          <Button
            size="icon"
            variant="ghost"
            onClick={desfazer}
            disabled={!podeDesfazer}
            title="Desfazer (Ctrl+Z)"
            aria-label="Desfazer"
          >
            <IconeDesfazer className="w-4 h-4" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            onClick={refazer}
            disabled={!podeRefazer}
            title="Refazer (Ctrl+Shift+Z)"
            aria-label="Refazer"
          >
            <IconeRefazer className="w-4 h-4" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            onClick={() => setPreferencia('privacidade', !preferencias.privacidade)}
            aria-pressed={preferencias.privacidade}
            title={preferencias.privacidade ? 'Mostrar valores' : 'Ocultar valores (modo privacidade)'}
            aria-label="Modo privacidade"
          >
            {preferencias.privacidade ? <IconeOlhoFechado className="w-4 h-4" /> : <IconeOlho className="w-4 h-4" />}
          </Button>
          <Configuracoes />
          <Menu
            ariaLabel="Mais ações"
            label={
              <>
                <IconeMenu className="w-4 h-4" />
                <span className="hidden sm:inline">Ações</span>
              </>
            }
            items={[
              { label: 'Nova corretora', icon: '＋', onSelect: () => onAcao('corretora') },
              { label: 'Novo ativo', icon: '＋', onSelect: () => onAcao('ativo') },
              { label: 'Gerenciar cadastros', icon: '☰', onSelect: () => onAcao('cadastros') },
              {
                label: `Snapshot do dia (${formatDataISO(hoje)})`,
                icon: '📸',
                onSelect: () => onAcao('snapshot'),
                disabled: semCambio,
                title: semCambio ? 'Aguarde a cotação USD/BRL' : undefined,
                separadorAntes: true,
              },
              {
                label: `Consolidar mês (${formatDataISO(mes)})`,
                icon: '🗓',
                onSelect: () => onAcao('consolidar'),
                disabled: semCambio,
                title: semCambio ? 'Aguarde a cotação USD/BRL' : undefined,
              },
              {
                label: 'Importar planilha da B3',
                icon: '⇪',
                onSelect: () => onAcao('importarB3'),
                separadorAntes: true,
              },
              { label: 'Relatório para o IR', icon: '🧾', onSelect: () => onAcao('ir') },
              { label: 'Salvar como…', icon: '💾', onSelect: () => onAcao('salvarComo'), separadorAntes: true },
              { label: 'Fechar carteira', icon: '⏏', onSelect: () => onAcao('fechar'), danger: true },
            ]}
          />
          <Button size="sm" variant="primary" onClick={onSalvar} title="Salvar (Ctrl+S)">
            <IconeDownload className="w-3.5 h-3.5" />
            Salvar
            {temAlteracoesNaoSalvas && (
              <span className="w-1.5 h-1.5 rounded-full bg-amber-300" aria-label="alterações não salvas" />
            )}
          </Button>
        </nav>
      </div>
    </header>
  );
}
