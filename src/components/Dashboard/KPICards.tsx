import type { ReactNode } from 'react';
import type { ResumoCarteira } from '../../utils/calculations';
import { formatCurrency, formatNumber, formatPercent, formatUSD } from '../../utils/format';
import { SENSIVEL } from '../UI/styles';

interface KPICardsProps {
  resumo: ResumoCarteira;
  usdBrlRate: number | null;
  rateLoading: boolean;
  rateError: string | null;
  rentabilidade: { acumulado: number; desde: string | null; periodos: number };
  proventos12m: number;
}

function KPICard({
  label,
  value,
  sub,
  tom,
}: {
  label: string;
  value: string;
  sub?: ReactNode;
  tom?: 'positivo' | 'negativo';
}) {
  const cor = tom === 'positivo' ? 'text-emerald-400' : tom === 'negativo' ? 'text-rose-400' : 'text-slate-100';
  return (
    <div className="kpi-card flex flex-col gap-2 min-w-0">
      <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">{label}</span>
      <span className={`text-2xl font-bold mono ${cor} ${SENSIVEL} truncate`}>{value}</span>
      {sub && <div className="text-xs text-slate-500 space-y-0.5">{sub}</div>}
    </div>
  );
}

const tomDe = (v: number) => (v >= 0 ? 'positivo' : 'negativo');

export function KPICards({ resumo, usdBrlRate, rateLoading, rateError, rentabilidade, proventos12m }: KPICardsProps) {
  const { lucroBR, lucroUS, hasUSAssets } = resumo;

  let subPatrimonio: ReactNode = `${resumo.posicoes.length} posições`;
  if (hasUSAssets) {
    if (rateLoading) subPatrimonio = 'Buscando cotação USD/BRL…';
    else if (rateError || usdBrlRate === null)
      subPatrimonio = (
        <span className="text-amber-400/90">
          Sem cotação USD/BRL — <span className={SENSIVEL}>{formatUSD(resumo.valorUSDNaoConvertido)}</span> não
          incluídos
        </span>
      );
    else
      subPatrimonio = (
        <>
          US$ 1 = <span className="mono text-slate-400">{formatCurrency(usdBrlRate)}</span> · posições em dólar
          convertidas
        </>
      );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      <KPICard
        label="Patrimônio total"
        value={rateLoading && hasUSAssets ? '…' : formatCurrency(resumo.patrimonioBRL)}
        sub={subPatrimonio}
      />

      <KPICard
        label="Lucro / prejuízo"
        value={formatCurrency(lucroBR.absoluto + (lucroUS?.absolutoBRL ?? 0))}
        tom={tomDe(lucroBR.absoluto + (lucroUS?.absolutoBRL ?? 0))}
        sub={
          <>
            <p>
              Brasil:{' '}
              <span className={`${lucroBR.absoluto >= 0 ? 'positive' : 'negative'} ${SENSIVEL}`}>
                {formatCurrency(lucroBR.absoluto)} ({formatPercent(lucroBR.percentual)})
              </span>
            </p>
            {lucroUS && (
              <p>
                EUA:{' '}
                <span className={`${lucroUS.absoluto >= 0 ? 'positive' : 'negative'} ${SENSIVEL}`}>
                  {formatUSD(lucroUS.absoluto)} ({formatPercent(lucroUS.percentual)})
                </span>
                {lucroUS.absolutoBRL !== null && (
                  <span className={`text-slate-600 ${SENSIVEL}`}> ≈ {formatCurrency(lucroUS.absolutoBRL)}</span>
                )}
              </p>
            )}
            {resumo.posicoesSemCusto > 0 && (
              <p className="text-slate-600">
                {resumo.posicoesSemCusto} posição(ões) sem custo informado fora do cálculo
              </p>
            )}
          </>
        }
      />

      <KPICard
        label="Rentabilidade (TWR)"
        value={rentabilidade.periodos > 0 ? formatPercent(rentabilidade.acumulado * 100) : '—'}
        tom={rentabilidade.periodos > 0 ? tomDe(rentabilidade.acumulado) : undefined}
        sub={
          rentabilidade.periodos > 0 && rentabilidade.desde
            ? `Desde ${rentabilidade.desde}, descontando aportes e resgates`
            : 'Registre snapshots do histórico para calcular'
        }
      />

      <KPICard
        label="Proventos (12 meses)"
        value={formatCurrency(proventos12m)}
        sub={
          resumo.patrimonioBRL > 0 && proventos12m > 0
            ? `Yield de ${formatNumber((proventos12m / resumo.patrimonioBRL) * 100, 2)}% sobre o patrimônio atual`
            : 'Registre dividendos, JCP e rendimentos'
        }
      />
    </div>
  );
}
