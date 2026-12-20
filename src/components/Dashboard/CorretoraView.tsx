import { useMemo, useState } from 'react';
import type { CarteiraSchema } from '../../types/schema';
import type { Periodicidade, ResumoCarteira } from '../../utils/calculations';
import { getSerieCorretora } from '../../utils/calculations';
import { SERIES } from '../../utils/cores';
import { formatCurrency, formatMoedaCompacta, formatUSD } from '../../utils/format';
import { GraficoLinhas } from '../Charts/GraficoLinhas';
import { Card } from '../UI/Card';
import { Segmentado } from '../UI/Segmentado';
import { SENSIVEL } from '../UI/styles';
import { mensagemSemHistorico } from './textos';

interface CorretoraViewProps {
  carteira: CarteiraSchema;
  resumo: ResumoCarteira;
  usdBrlRate: number | null;
  rateLoading: boolean;
}

export function CorretoraView({ carteira, resumo, usdBrlRate, rateLoading }: CorretoraViewProps) {
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const [periodicidade, setPeriodicidade] = useState<Periodicidade>('diario');

  const selectedId =
    activeTab && carteira.corretoras.some((c) => c.id === activeTab) ? activeTab : (carteira.corretoras[0]?.id ?? null);

  const mensal = useMemo(
    () => (selectedId ? getSerieCorretora(carteira, selectedId, 'mensal') : []),
    [carteira, selectedId]
  );
  const diario = useMemo(
    () => (selectedId ? getSerieCorretora(carteira, selectedId, 'diario') : []),
    [carteira, selectedId]
  );

  if (!selectedId) {
    return (
      <Card title="Visão por corretora">
        <p className="text-sm text-slate-500">Nenhuma corretora cadastrada. Use Ações → "Nova corretora".</p>
      </Card>
    );
  }

  const corretora = carteira.corretoras.find((c) => c.id === selectedId)!;
  const r = resumo.porCorretora.get(selectedId);
  // Se a periodicidade escolhida não tem dados, mostra a outra.
  const efetiva: Periodicidade =
    periodicidade === 'diario' ? (diario.length > 0 ? 'diario' : 'mensal') : mensal.length > 0 ? 'mensal' : 'diario';
  const serie = efetiva === 'diario' ? diario : mensal;

  return (
    <Card title="Visão por corretora">
      <div role="tablist" aria-label="Corretoras" className="flex flex-wrap gap-2 mb-5">
        {carteira.corretoras.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={c.id === selectedId}
            onClick={() => setActiveTab(c.id)}
            className={[
              'px-3 py-1.5 rounded-lg text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60',
              c.id === selectedId ? 'tab-active' : 'tab-inactive',
            ].join(' ')}
          >
            {c.nome}
            {resumo.porCorretora.get(c.id)?.hasUSAssets && <span className="ml-1.5 text-xs">🇺🇸</span>}
          </button>
        ))}
      </div>

      <div className="space-y-4" role="tabpanel">
        {!r ? (
          <p className="text-sm text-slate-500">Sem posições em {corretora.nome}.</p>
        ) : r.hasUSAssets ? (
          <div className="space-y-2">
            {r.valorBRL > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-500">Posições em BRL</span>
                <span className={`mono text-sm text-slate-300 ${SENSIVEL}`}>{formatCurrency(r.valorBRL)}</span>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-500">Posições em USD</span>
              <div className="text-right">
                <span className={`mono text-sm text-slate-300 ${SENSIVEL}`}>{formatUSD(r.valorUSD)}</span>
                <div className="text-xs text-slate-600 mono">
                  {usdBrlRate !== null ? (
                    <span className={SENSIVEL}>≈ {formatCurrency(r.valorUSD * usdBrlRate)}</span>
                  ) : rateLoading ? (
                    'convertendo…'
                  ) : (
                    'cotação indisponível'
                  )}
                </div>
              </div>
            </div>
            <div className="border-t border-slate-700/60 pt-2 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-300">Total (em BRL)</span>
              <span className={`mono text-lg font-bold text-slate-100 ${SENSIVEL}`}>
                {r.totalBRL !== null ? formatCurrency(r.totalBRL) : rateLoading ? '…' : '—'}
              </span>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-400">{corretora.nome}</span>
            <span className={`mono text-lg font-bold text-slate-100 ${SENSIVEL}`}>{formatCurrency(r.valorBRL)}</span>
          </div>
        )}

        <div className="flex items-center justify-between">
          <span className="text-xs text-slate-500 uppercase tracking-wider">Histórico (em BRL)</span>
          <Segmentado
            ariaLabel="Periodicidade do histórico"
            valor={efetiva}
            onChange={setPeriodicidade}
            opcoes={[
              { valor: 'diario', label: 'Diário', extra: diario.length ? `(${diario.length})` : undefined },
              { valor: 'mensal', label: 'Mensal', extra: mensal.length ? `(${mensal.length})` : undefined },
            ]}
          />
        </div>

        {/* O histórico é sempre gravado em BRL (posições US convertidas na data do snapshot). */}
        <GraficoLinhas
          dados={serie}
          series={[{ chave: 'valor', nome: corretora.nome, cor: SERIES[0] }]}
          formatarValor={formatCurrency}
          formatarEixo={(v) => formatMoedaCompacta(v, 'BRL')}
          vazio={mensagemSemHistorico(efetiva)}
        />
      </div>
    </Card>
  );
}
