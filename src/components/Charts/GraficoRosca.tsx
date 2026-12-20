import { formatNumber } from '../../utils/format';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { CHART } from '../../utils/cores';
import { SENSIVEL } from '../UI/styles';

export interface FatiaRosca {
  id: string;
  nome: string;
  valor: number;
  cor: string;
}

interface Props {
  fatias: FatiaRosca[];
  formatarValor: (v: number) => string;
  centro?: { titulo: string; valor: string };
  tamanho?: number;
}

interface DicaProps {
  active?: boolean;
  payload?: Array<{ payload: FatiaRosca }>;
  total: number;
  formatarValor: (v: number) => string;
}

function Dica({ active, payload, total, formatarValor }: DicaProps) {
  if (!active || !payload?.length) return null;
  const f = payload[0].payload;
  return (
    <div className="bg-surface-1 border border-slate-700 rounded-lg px-3 py-2 shadow-xl text-xs">
      <p className="flex items-center gap-2 text-slate-300">
        <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: f.cor }} />
        {f.nome}
      </p>
      <p className="mono font-semibold text-slate-100 mt-0.5">
        {formatarValor(f.valor)} · {formatNumber(total > 0 ? (f.valor / total) * 100 : 0, 1)}%
      </p>
    </div>
  );
}

/** Rosca de composição; separação de 2px entre fatias e valor total no centro. */
export function GraficoRosca({ fatias, formatarValor, centro, tamanho = 180 }: Props) {
  const total = fatias.reduce((acc, f) => acc + f.valor, 0);
  return (
    <div className="relative" style={{ width: tamanho, height: tamanho }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={fatias}
            dataKey="valor"
            nameKey="nome"
            innerRadius="64%"
            outerRadius="100%"
            stroke={CHART.superficie}
            strokeWidth={2}
            startAngle={90}
            endAngle={-270}
            isAnimationActive={false}
          >
            {fatias.map((f) => (
              <Cell key={f.id} fill={f.cor} />
            ))}
          </Pie>
          <Tooltip content={<Dica total={total} formatarValor={formatarValor} />} />
        </PieChart>
      </ResponsiveContainer>
      {centro && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[10px] uppercase tracking-wider text-slate-500">{centro.titulo}</span>
          <span className={`mono text-sm font-semibold text-slate-100 ${SENSIVEL}`}>{centro.valor}</span>
        </div>
      )}
    </div>
  );
}
