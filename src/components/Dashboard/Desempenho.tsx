import { useMemo, useState } from 'react';
import type { CarteiraSchema } from '../../types/schema';
import { useConfig } from '../../context/ConfigContext';
import type { Periodicidade } from '../../utils/calculations';
import type { PrecoHistorico, TaxaDiaria } from '../../utils/benchmarks';
import { acumularCDI, acumularIndice, fetchCDI, fetchIbovespa } from '../../utils/benchmarks';
import { SERIES } from '../../utils/cores';
import { getCurrentData } from '../../utils/dates';
import { formatCurrency, formatDataISO, formatPercent } from '../../utils/format';
import { calcularRentabilidade } from '../../utils/performance';
import { GraficoLinhas } from '../Charts/GraficoLinhas';
import { Button } from '../UI/Button';
import { Segmentado } from '../UI/Segmentado';
import { SENSIVEL } from '../UI/styles';

interface Props {
  carteira: CarteiraSchema;
  usdBrlRate: number | null;
}

interface Benchmarks {
  inicio: string;
  cdi: TaxaDiaria[] | null;
  ibov: PrecoHistorico[] | null;
  erros: string[];
}

export function Desempenho({ carteira, usdBrlRate }: Props) {
  const { tokens } = useConfig();
  const temMensal = new Set(carteira.historico_patrimonial.map((h) => h.ano_mes)).size >= 2;
  const [periodicidade, setPeriodicidade] = useState<Periodicidade>(temMensal ? 'mensal' : 'diario');
  const [bench, setBench] = useState<Benchmarks | null>(null);
  const [carregando, setCarregando] = useState(false);

  const r = useMemo(
    () => calcularRentabilidade(carteira, periodicidade, usdBrlRate),
    [carteira, periodicidade, usdBrlRate]
  );
  const datas = useMemo(() => r.serie.map((s) => s.data), [r.serie]);
  const inicio = datas[0];

  const cobre = bench !== null && inicio !== undefined && bench.inicio <= inicio;
  const cdi = useMemo(() => (cobre && bench?.cdi ? acumularCDI(bench.cdi, datas) : null), [cobre, bench, datas]);
  const ibov = useMemo(() => (cobre && bench?.ibov ? acumularIndice(bench.ibov, datas) : null), [cobre, bench, datas]);

  async function comparar() {
    if (!inicio) return;
    setCarregando(true);
    const [c, i] = await Promise.allSettled([fetchCDI(inicio, getCurrentData()), fetchIbovespa(inicio, tokens.brapi)]);
    const erros: string[] = [];
    if (c.status === 'rejected') erros.push(`CDI: ${c.reason instanceof Error ? c.reason.message : 'indisponível'}`);
    if (i.status === 'rejected')
      erros.push(`Ibovespa: ${i.reason instanceof Error ? i.reason.message : 'indisponível'}`);
    setBench({
      inicio,
      cdi: c.status === 'fulfilled' ? c.value : null,
      ibov: i.status === 'fulfilled' ? i.value : null,
      erros,
    });
    setCarregando(false);
  }

  const dados = r.serie.map((s, idx) => ({
    data: s.data,
    carteira: s.acumulado * 100,
    cdi: cdi ? cdi[idx] * 100 : null,
    ibov: ibov && ibov[idx] !== null ? (ibov[idx] as number) * 100 : null,
  }));
  const series = [
    { chave: 'carteira', nome: 'Carteira', cor: SERIES[0] },
    ...(cdi ? [{ chave: 'cdi', nome: 'CDI', cor: SERIES[1] }] : []),
    ...(ibov ? [{ chave: 'ibov', nome: 'Ibovespa', cor: SERIES[2] }] : []),
  ];

  const periodos = [...r.periodos].reverse();
  const ultimoCdi = cdi?.[cdi.length - 1];
  const ultimoIbov = ibov?.[ibov.length - 1];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
          <p className="text-sm text-slate-400">
            Acumulado:{' '}
            <span className={`mono font-semibold ${r.acumulado >= 0 ? 'positive' : 'negative'}`}>
              {r.periodos.length ? formatPercent(r.acumulado * 100) : '—'}
            </span>
          </p>
          {ultimoCdi !== undefined && (
            <p className="text-sm text-slate-400">
              CDI: <span className="mono text-slate-200">{formatPercent(ultimoCdi * 100)}</span>
            </p>
          )}
          {ultimoIbov !== undefined && ultimoIbov !== null && (
            <p className="text-sm text-slate-400">
              Ibovespa: <span className="mono text-slate-200">{formatPercent(ultimoIbov * 100)}</span>
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void comparar()}
            loading={carregando}
            disabled={datas.length < 2}
          >
            {cobre ? 'Atualizar comparação' : 'Comparar com CDI e Ibovespa'}
          </Button>
          <Segmentado
            ariaLabel="Periodicidade da rentabilidade"
            valor={periodicidade}
            onChange={setPeriodicidade}
            opcoes={[
              { valor: 'mensal', label: 'Mensal' },
              { valor: 'diario', label: 'Diário' },
            ]}
          />
        </div>
      </div>

      {bench?.erros.map((e) => (
        <p key={e} className="text-xs text-amber-400">
          {e}
        </p>
      ))}

      <GraficoLinhas
        dados={datas.length >= 2 ? dados : []}
        series={series}
        formatarValor={(v) => formatPercent(v)}
        formatarEixo={(v) => `${Math.round(v)}%`}
        vazio={
          periodicidade === 'mensal'
            ? 'São necessários ao menos dois meses consolidados (Ações → Consolidar mês).'
            : 'São necessários ao menos dois snapshots diários (Ações → Snapshot do dia).'
        }
      />

      {periodos.length > 0 && (
        <div className="max-h-64 relative overflow-auto rounded-lg border border-slate-700">
          <table className="w-full text-xs">
            <caption className="sr-only">Rentabilidade por período</caption>
            <thead className="sticky top-0 bg-surface-1 text-slate-500">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Período</th>
                <th className="px-3 py-2 text-right font-medium">Inicial</th>
                <th className="px-3 py-2 text-right font-medium">Aportes líq.</th>
                <th className="px-3 py-2 text-right font-medium">Proventos</th>
                <th className="px-3 py-2 text-right font-medium">Final</th>
                <th className="px-3 py-2 text-right font-medium">Retorno</th>
              </tr>
            </thead>
            <tbody className={SENSIVEL}>
              {periodos.map((p) => (
                <tr key={p.fim} className="border-t border-slate-800">
                  <td className="px-3 py-1.5 text-slate-300 whitespace-nowrap">
                    {formatDataISO(periodicidade === 'mensal' ? p.fim.slice(0, 7) : p.fim)}
                  </td>
                  <td className="px-3 py-1.5 text-right mono text-slate-400">{formatCurrency(p.valorInicial)}</td>
                  <td className="px-3 py-1.5 text-right mono text-slate-400">
                    {p.fluxo ? formatCurrency(p.fluxo) : '—'}
                  </td>
                  <td className="px-3 py-1.5 text-right mono text-slate-400">
                    {p.proventos ? formatCurrency(p.proventos) : '—'}
                  </td>
                  <td className="px-3 py-1.5 text-right mono text-slate-300">{formatCurrency(p.valorFinal)}</td>
                  <td
                    className={`px-3 py-1.5 text-right mono ${p.retorno === null ? 'text-slate-600' : p.retorno >= 0 ? 'positive' : 'negative'}`}
                  >
                    {p.retorno === null ? '—' : formatPercent(p.retorno * 100)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-[11px] text-slate-500">
        Rentabilidade ponderada pelo tempo (Dietz modificado) entre snapshots: compras, vendas, aportes e resgates
        lançados não contam como ganho; proventos contam como renda. Ajustes manuais de posição aparecem como ganho ou
        perda. CDI via Banco Central; Ibovespa via BRAPI.
      </p>
    </div>
  );
}
