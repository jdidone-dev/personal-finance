import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CHART, SERIES } from '../../utils/cores';
import { formatDataISO } from '../../utils/format';
import { SENSIVEL } from '../UI/styles';

interface Props {
  dados: Array<{ data: string; valor: number }>;
  formatarValor: (v: number) => string;
  formatarEixo: (v: number) => string;
  altura?: number;
  cor?: string;
}

interface DicaProps {
  active?: boolean;
  payload?: Array<{ value: number }>;
  label?: string;
  formatarValor: (v: number) => string;
}

function Dica({ active, payload, label, formatarValor }: DicaProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-surface-1 border border-slate-700 rounded-lg px-3 py-2 shadow-xl text-xs">
      <p className="text-slate-400">{label ? formatDataISO(label) : ''}</p>
      <p className="mono font-semibold text-slate-100">{formatarValor(payload[0].value)}</p>
    </div>
  );
}

/** Barras verticais finas com cantos arredondados no topo (ex.: proventos por mês). */
export function GraficoBarras({ dados, formatarValor, formatarEixo, altura = 200, cor = SERIES[0] }: Props) {
  return (
    <div className={SENSIVEL}>
      <ResponsiveContainer width="100%" height={altura}>
        <BarChart data={dados} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="25%">
          <CartesianGrid strokeDasharray="3 3" stroke={CHART.grade} vertical={false} />
          <XAxis
            dataKey="data"
            tickFormatter={(v: string) => formatDataISO(v)}
            tick={{ fill: CHART.textoSecundario, fontSize: 11 }}
            axisLine={{ stroke: CHART.eixo }}
            tickLine={false}
          />
          <YAxis
            tickFormatter={formatarEixo}
            tick={{ fill: CHART.textoSecundario, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={76}
          />
          <Tooltip content={<Dica formatarValor={formatarValor} />} cursor={{ fill: 'rgba(148,163,184,0.08)' }} />
          <Bar dataKey="valor" fill={cor} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
