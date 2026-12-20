import { useMemo, useState } from 'react';
import type { CarteiraSchema, Transacao } from '../../types/schema';
import { getMercado } from '../../types/schema';
import { useCarteira } from '../../context/CarteiraContext';
import { indexarCarteira } from '../../utils/calculations';
import { baixarCSV } from '../../utils/csv';
import { getCurrentData } from '../../utils/dates';
import { formatCurrency, formatDataISO, formatMoeda, formatMoedaCompacta, formatQuantidade } from '../../utils/format';
import { NOMES_PROVENTO } from '../../utils/ir';
import { proventosPorMes } from '../../utils/proventos';
import { podeEstornar, valorTransacao } from '../../utils/transactions';
import { GraficoBarras } from '../Charts/GraficoBarras';
import { Button } from '../UI/Button';
import { Card } from '../UI/Card';
import { IconeLixeira, IconeMais } from '../UI/Icones';
import { useToast } from '../UI/Toast';
import { SENSIVEL } from '../UI/styles';
import { Desempenho } from './Desempenho';

type Aba = 'transacoes' | 'proventos' | 'desempenho';

interface Props {
  carteira: CarteiraSchema;
  usdBrlRate: number | null;
  onNovaTransacao: () => void;
  onNovoProvento: () => void;
  onEstornar: (t: Transacao) => void;
}

const ROTULO: Record<Transacao['tipo'], string> = {
  compra: 'Compra',
  venda: 'Venda',
  aporte: 'Aporte',
  resgate: 'Resgate',
};
const COR: Record<Transacao['tipo'], string> = {
  compra: 'text-sky-300',
  aporte: 'text-sky-300',
  venda: 'text-amber-300',
  resgate: 'text-amber-300',
};
const POR_PAGINA = 30;

function AbaTransacoes({
  carteira,
  onNovaTransacao,
  onEstornar,
}: Pick<Props, 'carteira' | 'onNovaTransacao' | 'onEstornar'>) {
  const [limite, setLimite] = useState(POR_PAGINA);
  const indice = useMemo(() => indexarCarteira(carteira), [carteira]);
  // Mais recentes primeiro; em datas iguais, a lançada por último primeiro.
  const ordenadas = useMemo(
    () =>
      carteira.transacoes
        .map((t, i) => ({ t, i }))
        .sort((a, b) => b.t.data.localeCompare(a.t.data) || b.i - a.i)
        .map((x) => x.t),
    [carteira.transacoes]
  );

  function exportar() {
    baixarCSV(
      `lancamentos_${getCurrentData()}.csv`,
      [
        'Data',
        'Tipo',
        'Ticker',
        'Corretora',
        'Moeda',
        'Quantidade',
        'Preço/valor',
        'Taxas',
        'Câmbio',
        'Resultado',
        'Resultado (R$)',
        'Observação',
      ],
      ordenadas.map((t) => {
        const a = indice.ativos.get(t.ativo_id);
        return [
          t.data,
          ROTULO[t.tipo],
          a?.ticker ?? '?',
          indice.corretoras.get(t.corretora_id)?.nome ?? '?',
          getMercado(a) === 'US' ? 'USD' : 'BRL',
          t.tipo === 'aporte' || t.tipo === 'resgate' ? null : t.quantidade,
          t.preco,
          t.taxas,
          t.cotacao_usd_brl,
          t.lucro_realizado,
          t.lucro_realizado_brl,
          t.observacao,
        ];
      })
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <p className="text-xs text-slate-500">
          {ordenadas.length} lançamentos. Só o último lançamento de cada ativo em cada corretora pode ser estornado.
        </p>
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={exportar} disabled={ordenadas.length === 0}>
            CSV
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={onNovaTransacao}
            disabled={carteira.ativos.length === 0 || carteira.corretoras.length === 0}
          >
            <IconeMais className="w-3.5 h-3.5" />
            Lançar operação
          </Button>
        </div>
      </div>
      {ordenadas.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">
          Nenhum lançamento. Registre compras, vendas, aportes e resgates para calcular preço médio, resultado realizado
          e o relatório de IR automaticamente.
        </p>
      ) : (
        <div className="relative overflow-x-auto rounded-lg border border-slate-700/60">
          <table className="w-full text-xs">
            <thead className="text-slate-500 bg-surface-2/20">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Data</th>
                <th className="px-3 py-2 text-left font-medium">Operação</th>
                <th className="px-3 py-2 text-left font-medium">Ativo</th>
                <th className="px-3 py-2 text-left font-medium">Corretora</th>
                <th className="px-3 py-2 text-right font-medium">Qtd.</th>
                <th className="px-3 py-2 text-right font-medium">Preço / valor</th>
                <th className="px-3 py-2 text-right font-medium">Total</th>
                <th className="px-3 py-2 text-right font-medium">Resultado</th>
                <th className="px-2 py-2">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody className={SENSIVEL}>
              {ordenadas.slice(0, limite).map((t) => {
                const ativo = indice.ativos.get(t.ativo_id);
                const moeda = getMercado(ativo) === 'US' ? 'USD' : 'BRL';
                const porValor = t.tipo === 'aporte' || t.tipo === 'resgate';
                const estornavel = podeEstornar(carteira, t.id);
                return (
                  <tr key={t.id} className="border-t border-slate-800 hover:bg-surface-2/20">
                    <td className="px-3 py-2 text-slate-400 whitespace-nowrap">{formatDataISO(t.data)}</td>
                    <td className={`px-3 py-2 ${COR[t.tipo]}`}>{ROTULO[t.tipo]}</td>
                    <td className="px-3 py-2">
                      <span className="mono text-slate-200">{ativo?.ticker ?? '?'}</span>
                      {t.observacao && (
                        <span className="block text-[10px] text-slate-500 truncate max-w-40" title={t.observacao}>
                          {t.observacao}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-slate-400">{indice.corretoras.get(t.corretora_id)?.nome ?? '?'}</td>
                    <td className="px-3 py-2 text-right mono text-slate-300">
                      {porValor ? '—' : formatQuantidade(t.quantidade)}
                    </td>
                    <td className="px-3 py-2 text-right mono text-slate-300">{formatMoeda(t.preco, moeda)}</td>
                    <td className="px-3 py-2 text-right mono text-slate-200">
                      {formatMoeda(valorTransacao(t), moeda)}
                      {t.taxas > 0 && (
                        <span className="block text-[10px] text-slate-500">taxas {formatMoeda(t.taxas, moeda)}</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right mono">
                      {t.lucro_realizado !== undefined ? (
                        <span className={t.lucro_realizado >= 0 ? 'positive' : 'negative'}>
                          {formatMoeda(t.lucro_realizado, moeda)}
                        </span>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right">
                      {estornavel && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => onEstornar(t)}
                          title="Desfaz o lançamento e restaura a posição anterior"
                        >
                          Estornar
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {ordenadas.length > limite && (
        <div className="text-center">
          <Button size="sm" variant="ghost" onClick={() => setLimite((l) => l + POR_PAGINA)}>
            Mostrar mais ({ordenadas.length - limite})
          </Button>
        </div>
      )}
    </div>
  );
}

function AbaProventos({
  carteira,
  usdBrlRate,
  onNovoProvento,
}: Pick<Props, 'carteira' | 'usdBrlRate' | 'onNovoProvento'>) {
  const { removeProvento, desfazer } = useCarteira();
  const { mostrar } = useToast();
  const [limite, setLimite] = useState(POR_PAGINA);
  const indice = useMemo(() => indexarCarteira(carteira), [carteira]);
  const porMes = useMemo(() => proventosPorMes(carteira, usdBrlRate), [carteira, usdBrlRate]);
  const total12m = porMes.reduce((acc, m) => acc + m.valor, 0);
  const ordenados = useMemo(
    () => [...carteira.proventos].sort((a, b) => b.data.localeCompare(a.data)),
    [carteira.proventos]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <p className="text-sm text-slate-400">
          Últimos 12 meses:{' '}
          <span className={`mono font-semibold text-slate-100 ${SENSIVEL}`}>{formatCurrency(total12m)}</span>
          <span className="text-slate-600"> · média </span>
          <span className={`mono text-slate-300 ${SENSIVEL}`}>{formatCurrency(total12m / 12)}</span>
          <span className="text-slate-600">/mês</span>
        </p>
        <Button
          size="sm"
          variant="primary"
          onClick={onNovoProvento}
          disabled={carteira.ativos.length === 0 || carteira.corretoras.length === 0}
        >
          <IconeMais className="w-3.5 h-3.5" />
          Registrar provento
        </Button>
      </div>
      {ordenados.length > 0 && (
        <GraficoBarras
          dados={porMes}
          formatarValor={formatCurrency}
          formatarEixo={(v) => formatMoedaCompacta(v, 'BRL')}
        />
      )}
      {ordenados.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">
          Nenhum provento registrado. Dividendos, JCP, rendimentos de FIIs e juros entram na rentabilidade e no
          relatório de IR.
        </p>
      ) : (
        <div className="relative overflow-x-auto rounded-lg border border-slate-700/60">
          <table className="w-full text-xs">
            <thead className="text-slate-500 bg-surface-2/20">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Data</th>
                <th className="px-3 py-2 text-left font-medium">Tipo</th>
                <th className="px-3 py-2 text-left font-medium">Ativo</th>
                <th className="px-3 py-2 text-left font-medium">Corretora</th>
                <th className="px-3 py-2 text-right font-medium">Valor</th>
                <th className="px-2 py-2">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody className={SENSIVEL}>
              {ordenados.slice(0, limite).map((p) => {
                const ativo = indice.ativos.get(p.ativo_id);
                const moeda = getMercado(ativo) === 'US' ? 'USD' : 'BRL';
                return (
                  <tr key={p.id} className="border-t border-slate-800 hover:bg-surface-2/20">
                    <td className="px-3 py-2 text-slate-400 whitespace-nowrap">{formatDataISO(p.data)}</td>
                    <td className="px-3 py-2 text-slate-300">{NOMES_PROVENTO[p.tipo]}</td>
                    <td className="px-3 py-2 mono text-slate-200">{ativo?.ticker ?? '?'}</td>
                    <td className="px-3 py-2 text-slate-400">{indice.corretoras.get(p.corretora_id)?.nome ?? '?'}</td>
                    <td className="px-3 py-2 text-right mono text-slate-100">{formatMoeda(p.valor, moeda)}</td>
                    <td className="px-2 py-2 text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Remover provento de ${ativo?.ticker ?? ''} em ${formatDataISO(p.data)}`}
                        onClick={() => {
                          removeProvento(p.id);
                          mostrar('Provento removido.', 'info', { label: 'Desfazer', onClick: desfazer });
                        }}
                      >
                        <IconeLixeira className="w-3.5 h-3.5" />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {ordenados.length > limite && (
        <div className="text-center">
          <Button size="sm" variant="ghost" onClick={() => setLimite((l) => l + POR_PAGINA)}>
            Mostrar mais ({ordenados.length - limite})
          </Button>
        </div>
      )}
    </div>
  );
}

export function Lancamentos(props: Props) {
  const [aba, setAba] = useState<Aba>('transacoes');
  const abas: Array<{ id: Aba; label: string; extra?: number }> = [
    { id: 'transacoes', label: 'Lançamentos', extra: props.carteira.transacoes.length },
    { id: 'proventos', label: 'Proventos', extra: props.carteira.proventos.length },
    { id: 'desempenho', label: 'Rentabilidade' },
  ];
  return (
    <Card padded={false}>
      <div
        role="tablist"
        aria-label="Movimentações"
        className="flex gap-1 px-4 pt-3 border-b border-slate-700/50 overflow-x-auto"
      >
        {abas.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            id={`aba-${a.id}`}
            aria-selected={aba === a.id}
            aria-controls={`painel-${a.id}`}
            onClick={() => setAba(a.id)}
            className={[
              'px-3 py-2 text-sm font-medium border-b-2 -mb-px transition-colors whitespace-nowrap focus:outline-none focus-visible:text-sky-300',
              aba === a.id ? 'border-sky-500 text-slate-100' : 'border-transparent text-slate-500 hover:text-slate-300',
            ].join(' ')}
          >
            {a.label}
            {a.extra ? <span className="ml-1.5 text-xs text-slate-500">{a.extra}</span> : null}
          </button>
        ))}
      </div>
      <div className="p-5" role="tabpanel" id={`painel-${aba}`} aria-labelledby={`aba-${aba}`}>
        {aba === 'transacoes' && <AbaTransacoes {...props} />}
        {aba === 'proventos' && <AbaProventos {...props} />}
        {aba === 'desempenho' && <Desempenho carteira={props.carteira} usdBrlRate={props.usdBrlRate} />}
      </div>
    </Card>
  );
}
