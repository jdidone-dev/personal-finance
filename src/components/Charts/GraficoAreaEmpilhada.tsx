import { Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CHART } from '../../utils/cores';
import { formatDataISO } from '../../utils/format';
import { SENSIVEL } from '../UI/styles';
import type { SerieLinha } from './GraficoLinhas';

interface Props {
  dados: Array<Record<string, number | string>>;
  series: SerieLinha[];
  formatarValor: (v: number) => string;
  formatarEixo: (v: number) => string;
  altura?: number;
}

interface DicaProps {
  active?: boolean;
  payload?: Array<{ dataKey: string; value: number; color: string; name: string }>;
  label?: string;
  formatarValor: (v: number) => string;
}

function Dica({ active, payload, label, formatarValor }: DicaProps) {
  if (!active || !payload?.length) return null;
  const total = payload.reduce((acc, p) => acc + (p.value ?? 0), 0);
  return (
    <div className="bg-surface-1 border border-slate-700 rounded-lg px-3 py-2 shadow-xl text-xs space-y-1 min-w-44">
      <p className="text-slate-400">{label ? formatDataISO(label) : ''}</p>
      {[...payload].reverse().map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-slate-300">
          <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: p.color }} />
          {p.name}
          <span className="mono ml-auto">{formatarValor(p.value ?? 0)}</span>
        </p>
      ))}
      <p className="flex justify-between border-t border-slate-700 pt-1 text-slate-100 font-semibold">
        Total <span className="mono">{formatarValor(total)}</span>
      </p>
    </div>
  );
}

/** Área empilhada (composição do patrimônio por corretora ao longo do tempo). */
export function GraficoAreaEmpilhada({ dados, series, formatarValor, formatarEixo, altura = 220 }: Props) {
  return (
    <div className={SENSIVEL}>
      <ResponsiveContainer width="100%" height={altura}>
        <AreaChart data={dados} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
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
          <Tooltip content={<Dica formatarValor={formatarValor} />} cursor={{ stroke: CHART.eixo }} />
          <Legend
            verticalAlign="top"
            align="right"
            iconType="square"
            wrapperStyle={{ fontSize: 11, color: CHART.textoSecundario, paddingBottom: 4 }}
          />
          {series.map((s) => (
            <Area
              key={s.chave}
              type="monotone"
              dataKey={s.chave}
              name={s.nome}
              stackId="1"
              stroke={CHART.superficie}
              strokeWidth={2}
              fill={s.cor}
              fillOpacity={0.85}
              isAnimationActive={false}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
