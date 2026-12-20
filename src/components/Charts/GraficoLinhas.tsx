import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CHART } from '../../utils/cores';
import { formatDataISO } from '../../utils/format';
import { SENSIVEL } from '../UI/styles';

export interface SerieLinha {
  chave: string;
  nome: string;
  cor: string;
}

interface GraficoLinhasProps {
  /** Cada ponto tem `data` (ISO) e uma propriedade numérica por série (`chave`). */
  dados: ReadonlyArray<{ data: string }>;
  series: SerieLinha[];
  formatarValor: (v: number) => string;
  formatarEixo: (v: number) => string;
  altura?: number;
  vazio?: string;
}

interface TooltipProps {
  active?: boolean;
  payload?: Array<{ dataKey: string; value: number | null; color: string; name: string }>;
  label?: string;
  formatarValor: (v: number) => string;
}

function Dica({ active, payload, label, formatarValor }: TooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-surface-1 border border-slate-700 rounded-lg px-3 py-2 shadow-xl text-xs space-y-1">
      <p className="text-slate-400">{label ? formatDataISO(label) : ''}</p>
      {payload
        .filter((p) => p.value !== null && p.value !== undefined)
        .map((p) => (
          <p key={p.dataKey} className="flex items-center gap-2 text-slate-200">
            <span className="inline-block w-2.5 h-0.5 rounded" style={{ background: p.color }} />
            {payload.length > 1 && <span className="text-slate-400">{p.name}</span>}
            <span className="mono font-semibold ml-auto">{formatarValor(p.value as number)}</span>
          </p>
        ))}
    </div>
  );
}

/** Gráfico de linhas (uma ou mais séries no mesmo eixo), com cursor e dica ao passar o mouse. */
export function GraficoLinhas({
  dados,
  series,
  formatarValor,
  formatarEixo,
  altura = 220,
  vazio = 'Sem dados para exibir.',
}: GraficoLinhasProps) {
  if (dados.length === 0) {
    return <div className="flex items-center justify-center h-40 text-slate-500 text-sm text-center px-4">{vazio}</div>;
  }
  const poucosPontos = dados.length <= 24;
  return (
    <div className={SENSIVEL}>
      <ResponsiveContainer width="100%" height={altura}>
        <LineChart data={dados as Array<{ data: string }>} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={CHART.grade} vertical={false} />
          <XAxis
            dataKey="data"
            tickFormatter={(v: string) => formatDataISO(v)}
            tick={{ fill: CHART.textoSecundario, fontSize: 11 }}
            axisLine={{ stroke: CHART.eixo }}
            tickLine={false}
            minTickGap={24}
          />
          <YAxis
            tickFormatter={formatarEixo}
            tick={{ fill: CHART.textoSecundario, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={76}
          />
          <Tooltip content={<Dica formatarValor={formatarValor} />} cursor={{ stroke: CHART.eixo, strokeWidth: 1 }} />
          {series.length > 1 && (
            <Legend
              verticalAlign="top"
              align="right"
              iconType="plainline"
              wrapperStyle={{ fontSize: 11, color: CHART.textoSecundario, paddingBottom: 4 }}
            />
          )}
          {series.map((s) => (
            <Line
              key={s.chave}
              type="monotone"
              dataKey={s.chave}
              name={s.nome}
              stroke={s.cor}
              strokeWidth={2}
              connectNulls
              dot={poucosPontos ? { r: 4, fill: s.cor, stroke: CHART.superficie, strokeWidth: 2 } : false}
              activeDot={{ r: 5, stroke: CHART.superficie, strokeWidth: 2 }}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
