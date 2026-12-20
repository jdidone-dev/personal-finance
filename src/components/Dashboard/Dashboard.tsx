import { useMemo, useState } from 'react';
import type { Ativo, Corretora, Posicao, PosicaoEnriquecida, Transacao } from '../../types/schema';
import { getMercado } from '../../types/schema';
import { useCarteira } from '../../context/CarteiraContext';
import { useExchangeRate } from '../../hooks/useExchangeRate';
import { resumirCarteira } from '../../utils/calculations';
import { mapaCoresClasses } from '../../utils/cores';
import { formatDataISO } from '../../utils/format';
import { calcularRentabilidade } from '../../utils/performance';
import { proventosPorMes } from '../../utils/proventos';
import { AtivoModal } from '../Modals/AtivoModal';
import type { AbaCadastros } from '../Modals/CadastrosModal';
import { CadastrosModal } from '../Modals/CadastrosModal';
import { ConfirmModal } from '../Modals/ConfirmModal';
import { CorretoraModal } from '../Modals/CorretoraModal';
import { ImportarB3Modal } from '../Modals/ImportarB3Modal';
import { PosicaoModal } from '../Modals/PosicaoModal';
import { ProventoModal } from '../Modals/ProventoModal';
import { RelatorioIRModal } from '../Modals/RelatorioIRModal';
import { TransacaoModal } from '../Modals/TransacaoModal';
import { Button } from '../UI/Button';
import { useToast } from '../UI/Toast';
import { AlocacaoCard } from './AlocacaoCard';
import { AssetsTable } from './AssetsTable';
import { CorretoraView } from './CorretoraView';
import { EvolucaoPatrimonial } from './EvolucaoPatrimonial';
import type { AcaoHeader } from './Header';
import { Header } from './Header';
import { KPICards } from './KPICards';
import { Lancamentos } from './Lancamentos';

type ModalAberto =
  | { tipo: 'corretora'; corretora?: Corretora; depois?: (id: string) => void }
  | { tipo: 'ativo'; ativo?: Ativo; depois?: (id: string) => void }
  | { tipo: 'posicao'; posicao?: Posicao; ativoId?: string; corretoraId?: string }
  | { tipo: 'transacao'; ativoId?: string; corretoraId?: string }
  | { tipo: 'provento'; ativoId?: string; corretoraId?: string }
  | { tipo: 'cadastros'; aba?: AbaCadastros }
  | { tipo: 'importarB3' }
  | { tipo: 'ir' }
  | {
      tipo: 'confirmar';
      titulo: string;
      mensagem: React.ReactNode;
      rotulo: string;
      perigo?: boolean;
      onConfirmar: () => void;
    };

function PrimeirosPassos({ onAcao, temCadastros }: { onAcao: (a: AcaoHeader) => void; temCadastros: boolean }) {
  return (
    <section className="rounded-xl border border-sky-800/50 bg-sky-950/20 p-5 space-y-3">
      <h2 className="text-sm font-semibold text-slate-200">Primeiros passos</h2>
      <ol className="text-sm text-slate-400 space-y-1 list-decimal list-inside">
        <li>Cadastre suas corretoras e ativos (ou importe tudo da planilha da B3).</li>
        <li>Adicione as posições atuais ou lance as compras para o preço médio ser calculado.</li>
        <li>Registre um snapshot do dia ou consolide o mês para acompanhar a evolução e a rentabilidade.</li>
      </ol>
      <div className="flex flex-wrap gap-2 pt-1">
        <Button size="sm" variant="primary" onClick={() => onAcao('importarB3')}>
          Importar planilha da B3
        </Button>
        <Button size="sm" onClick={() => onAcao('corretora')}>
          Nova corretora
        </Button>
        <Button size="sm" onClick={() => onAcao('ativo')}>
          Novo ativo
        </Button>
        {temCadastros && (
          <Button size="sm" onClick={() => onAcao('cadastros')}>
            Gerenciar cadastros
          </Button>
        )}
      </div>
    </section>
  );
}

export default function Dashboard() {
  const {
    carteira,
    consolidarDia,
    consolidarMes,
    salvar,
    salvarComo,
    fecharCarteira,
    temAlteracoesNaoSalvas,
    statusAutosave,
    removePosicao,
    estornarTransacao,
    avisosCarregamento,
    limparAvisos,
    desfazer,
  } = useCarteira();
  const { mostrar } = useToast();
  const [modal, setModal] = useState<ModalAberto | null>(null);
  const fechar = () => setModal(null);

  const temUS = useMemo(() => {
    if (!carteira) return false;
    const us = new Set(carteira.ativos.filter((a) => getMercado(a) === 'US').map((a) => a.id));
    return carteira.posicoes.some((p) => us.has(p.ativo_id));
  }, [carteira]);
  const cambio = useExchangeRate(temUS);

  const resumo = useMemo(() => (carteira ? resumirCarteira(carteira, cambio.rate) : null), [carteira, cambio.rate]);
  const cores = useMemo(() => mapaCoresClasses(carteira?.classes_ativos ?? []), [carteira?.classes_ativos]);
  const rentabilidade = useMemo(() => {
    if (!carteira) return { acumulado: 0, desde: null, periodos: 0 };
    const meses = new Set(carteira.historico_patrimonial.map((h) => h.ano_mes)).size;
    const periodicidade = meses >= 2 ? 'mensal' : 'diario';
    const r = calcularRentabilidade(carteira, periodicidade, cambio.rate);
    const inicio = r.serie[0]?.data;
    return {
      acumulado: r.acumulado,
      periodos: r.periodos.filter((p) => p.retorno !== null).length,
      desde: inicio ? formatDataISO(periodicidade === 'mensal' ? inicio.slice(0, 7) : inicio) : null,
    };
  }, [carteira, cambio.rate]);
  const proventos12m = useMemo(
    () => (carteira ? proventosPorMes(carteira, cambio.rate).reduce((acc, m) => acc + m.valor, 0) : 0),
    [carteira, cambio.rate]
  );

  if (!carteira || !resumo) return null;

  async function onSalvar(como = false) {
    try {
      const r = await (como ? salvarComo() : salvar());
      if (r === 'salvo') mostrar('Carteira salva no arquivo.', 'sucesso');
      else if (r === 'baixado') mostrar('Arquivo baixado. Guarde-o para abrir a carteira depois.', 'sucesso');
    } catch (e) {
      mostrar(e instanceof Error ? `Falha ao salvar: ${e.message}` : 'Falha ao salvar.', 'erro');
    }
  }

  function onAcao(acao: AcaoHeader) {
    switch (acao) {
      case 'snapshot':
        consolidarDia(cambio.rate);
        mostrar('Snapshot do dia registrado.', 'sucesso', { label: 'Desfazer', onClick: desfazer });
        break;
      case 'consolidar':
        consolidarMes(cambio.rate);
        mostrar('Mês consolidado no histórico.', 'sucesso', { label: 'Desfazer', onClick: desfazer });
        break;
      case 'corretora':
        setModal({ tipo: 'corretora' });
        break;
      case 'ativo':
        setModal({ tipo: 'ativo' });
        break;
      case 'cadastros':
        setModal({ tipo: 'cadastros' });
        break;
      case 'importarB3':
        setModal({ tipo: 'importarB3' });
        break;
      case 'ir':
        setModal({ tipo: 'ir' });
        break;
      case 'salvarComo':
        void onSalvar(true);
        break;
      case 'fechar':
        if (temAlteracoesNaoSalvas) {
          setModal({
            tipo: 'confirmar',
            titulo: 'Fechar carteira',
            mensagem:
              statusAutosave === 'salvo' ? (
                <p>
                  O arquivo está desatualizado. As alterações continuam salvas neste navegador e poderão ser
                  restauradas, mas salve o arquivo para não depender disso.
                </p>
              ) : (
                <p>Há alterações que não foram salvas e serão perdidas.</p>
              ),
            rotulo: 'Fechar mesmo assim',
            perigo: statusAutosave !== 'salvo',
            onConfirmar: fecharCarteira,
          });
        } else fecharCarteira();
        break;
    }
  }

  function confirmarRemocao(item: PosicaoEnriquecida) {
    setModal({
      tipo: 'confirmar',
      titulo: 'Remover posição',
      mensagem: (
        <p>
          Remover <strong className="mono">{item.ativo.ticker}</strong> de {item.corretora.nome}? Lançamentos e
          proventos já registrados são mantidos. Dá para desfazer com Ctrl+Z.
        </p>
      ),
      rotulo: 'Remover',
      perigo: true,
      onConfirmar: () => removePosicao(item.posicao.ativo_id, item.posicao.corretora_id),
    });
  }

  function confirmarEstorno(t: Transacao) {
    const ticker = carteira!.ativos.find((a) => a.id === t.ativo_id)?.ticker ?? '';
    setModal({
      tipo: 'confirmar',
      titulo: 'Estornar lançamento',
      mensagem: (
        <p>
          O lançamento de {ticker} em {formatDataISO(t.data)} será apagado e a posição voltará ao estado anterior a ele.
        </p>
      ),
      rotulo: 'Estornar',
      perigo: true,
      onConfirmar: () => {
        try {
          estornarTransacao(t.id);
          mostrar('Lançamento estornado.', 'info', { label: 'Desfazer', onClick: desfazer });
        } catch (e) {
          mostrar(e instanceof Error ? e.message : 'Não foi possível estornar.', 'erro');
        }
      },
    });
  }

  const novoAtivoDepois = (volta: (id: string) => void) => setModal({ tipo: 'ativo', depois: volta });

  return (
    <div className="min-h-screen bg-surface-0">
      <Header
        patrimonioBRL={resumo.patrimonioBRL}
        valorUSDNaoConvertido={resumo.valorUSDNaoConvertido}
        hasUSAtivos={resumo.hasUSAssets}
        cambio={cambio}
        onAcao={onAcao}
        onSalvar={() => void onSalvar()}
      />

      <main className="max-w-screen-xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {avisosCarregamento.length > 0 && (
          <div
            className="rounded-lg border border-amber-700/50 bg-amber-950/30 px-4 py-3 text-sm text-amber-200/90"
            role="status"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-medium">O arquivo foi corrigido ao abrir:</p>
                <ul className="mt-1 list-disc list-inside text-xs space-y-0.5">
                  {avisosCarregamento.slice(0, 8).map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                  {avisosCarregamento.length > 8 && <li>… e mais {avisosCarregamento.length - 8}.</li>}
                </ul>
              </div>
              <Button size="sm" variant="ghost" onClick={limparAvisos}>
                OK
              </Button>
            </div>
          </div>
        )}

        {carteira.posicoes.length === 0 && (
          <PrimeirosPassos
            onAcao={onAcao}
            temCadastros={carteira.ativos.length > 0 || carteira.corretoras.length > 0}
          />
        )}

        <KPICards
          resumo={resumo}
          usdBrlRate={cambio.rate}
          rateLoading={cambio.loading}
          rateError={cambio.error}
          rentabilidade={rentabilidade}
          proventos12m={proventos12m}
        />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 min-w-0">
            <EvolucaoPatrimonial carteira={carteira} />
          </div>
          <AlocacaoCard
            alocacao={resumo.alocacao}
            cores={cores}
            onEditarMetas={() => setModal({ tipo: 'cadastros', aba: 'classes' })}
          />
        </div>

        <AssetsTable
          carteira={carteira}
          resumo={resumo}
          cores={cores}
          onNovaPosicao={() => setModal({ tipo: 'posicao' })}
          onEditarPosicao={(p) => setModal({ tipo: 'posicao', posicao: p })}
          onLancar={(p) => setModal({ tipo: 'transacao', ativoId: p.ativo_id, corretoraId: p.corretora_id })}
          onProvento={(p) => setModal({ tipo: 'provento', ativoId: p.ativo_id, corretoraId: p.corretora_id })}
          onRemoverPosicao={confirmarRemocao}
          onEditarAtivo={(a) => setModal({ tipo: 'ativo', ativo: a })}
        />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 min-w-0">
            <Lancamentos
              carteira={carteira}
              usdBrlRate={cambio.rate}
              onNovaTransacao={() => setModal({ tipo: 'transacao' })}
              onNovoProvento={() => setModal({ tipo: 'provento' })}
              onEstornar={confirmarEstorno}
            />
          </div>
          <CorretoraView carteira={carteira} resumo={resumo} usdBrlRate={cambio.rate} rateLoading={cambio.loading} />
        </div>

        <footer className="text-center text-xs text-slate-600 pb-4">
          Dados guardados no seu arquivo e neste navegador. Cotações: BRAPI, Finnhub, CoinGecko e AwesomeAPI.
        </footer>
      </main>

      {/* Modais: montados só quando abertos, para começarem sempre com o estado limpo. */}
      {modal?.tipo === 'corretora' && (
        <CorretoraModal
          open
          onClose={fechar}
          corretora={modal.corretora}
          onCriada={(id) => (modal.depois ? modal.depois(id) : mostrar('Corretora adicionada.', 'sucesso'))}
        />
      )}
      {modal?.tipo === 'ativo' && (
        <AtivoModal
          open
          onClose={fechar}
          ativo={modal.ativo}
          onCriado={(id) => (modal.depois ? modal.depois(id) : setModal({ tipo: 'posicao', ativoId: id }))}
        />
      )}
      {modal?.tipo === 'posicao' && (
        <PosicaoModal
          open
          onClose={fechar}
          posicao={modal.posicao}
          ativoIdInicial={modal.ativoId}
          corretoraIdInicial={modal.corretoraId}
          onNovoAtivo={() =>
            novoAtivoDepois((id) => setModal({ tipo: 'posicao', ativoId: id, corretoraId: modal.corretoraId }))
          }
          onNovaCorretora={() =>
            setModal({
              tipo: 'corretora',
              depois: (id) => setModal({ tipo: 'posicao', ativoId: modal.ativoId, corretoraId: id }),
            })
          }
        />
      )}
      {modal?.tipo === 'transacao' && (
        <TransacaoModal
          open
          onClose={fechar}
          ativoIdInicial={modal.ativoId}
          corretoraIdInicial={modal.corretoraId}
          usdBrlRate={cambio.rate}
          onRegistrada={(msg) => mostrar(msg, 'sucesso', { label: 'Desfazer', onClick: desfazer })}
        />
      )}
      {modal?.tipo === 'provento' && (
        <ProventoModal
          open
          onClose={fechar}
          ativoIdInicial={modal.ativoId}
          corretoraIdInicial={modal.corretoraId}
          usdBrlRate={cambio.rate}
          onRegistrado={(msg) => mostrar(msg, 'sucesso', { label: 'Desfazer', onClick: desfazer })}
        />
      )}
      {modal?.tipo === 'cadastros' && (
        <CadastrosModal
          open
          onClose={fechar}
          abaInicial={modal.aba}
          cores={cores}
          onEditarAtivo={(a) => setModal({ tipo: 'ativo', ativo: a })}
          onNovoAtivo={() => novoAtivoDepois(() => setModal({ tipo: 'cadastros', aba: 'ativos' }))}
        />
      )}
      {modal?.tipo === 'importarB3' && (
        <ImportarB3Modal
          open
          onClose={fechar}
          onImportado={(msg) => mostrar(msg, 'sucesso', { label: 'Desfazer', onClick: desfazer })}
        />
      )}
      {modal?.tipo === 'ir' && <RelatorioIRModal open onClose={fechar} usdBrlRate={cambio.rate} />}
      {modal?.tipo === 'confirmar' && (
        <ConfirmModal
          open
          onClose={fechar}
          onConfirm={modal.onConfirmar}
          title={modal.titulo}
          message={modal.mensagem}
          confirmLabel={modal.rotulo}
          variant={modal.perigo ? 'danger' : 'primary'}
        />
      )}
    </div>
  );
}
