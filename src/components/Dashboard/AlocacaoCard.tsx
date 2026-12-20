import { useMemo, useState } from 'react';
import type { AlocacaoClasse } from '../../utils/calculations';
import { OUTROS } from '../../utils/cores';
import { formatCurrency, formatMoedaCompacta, formatNumber, parseNumero } from '../../utils/format';
import { somaMetas, sugerirAporte } from '../../utils/rebalance';
import { GraficoRosca } from '../Charts/GraficoRosca';
import { Card } from '../UI/Card';
import { SENSIVEL, inputClass } from '../UI/styles';

interface Props {
  alocacao: AlocacaoClasse[];
  cores: Map<string, string>;
  onEditarMetas: () => void;
}

export function AlocacaoCard({ alocacao, cores, onEditarMetas }: Props) {
  const [aporteTexto, setAporteTexto] = useState('');
  const total = alocacao.reduce((acc, a) => acc + a.valor, 0);
  const temMetas = alocacao.some((a) => (a.meta ?? 0) > 0);
  const totalMetas = somaMetas(alocacao);
  const aporte = parseNumero(aporteTexto);

  const sugestoes = useMemo(
    () => (temMetas && aporte > 0 ? sugerirAporte(alocacao, aporte) : []),
    [alocacao, aporte, temMetas]
  );

  const fatias = alocacao
    .filter((a) => a.valor > 0)
    .map((a) => ({ id: a.id, nome: a.nome, valor: a.valor, cor: cores.get(a.id) ?? OUTROS }));

  return (
    <Card
      title="Alocação por classe"
      action={
        <button type="button" onClick={onEditarMetas} className="text-xs text-sky-400 hover:text-sky-300">
          {temMetas ? 'Editar metas' : 'Definir metas'}
        </button>
      }
    >
      {alocacao.length === 0 ? (
        <p className="text-sm text-slate-500">Sem posições cadastradas.</p>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row items-center gap-5">
            <GraficoRosca
              fatias={fatias}
              formatarValor={formatCurrency}
              centro={{ titulo: 'Total', valor: formatMoedaCompacta(total) }}
              tamanho={150}
            />
            <table className="w-full text-xs">
              <caption className="sr-only">Alocação atual e meta por classe</caption>
              <thead>
                <tr className="text-slate-500">
                  <th className="text-left font-medium pb-1">Classe</th>
                  <th className="text-right font-medium pb-1">Atual</th>
                  {temMetas && <th className="text-right font-medium pb-1">Meta</th>}
                </tr>
              </thead>
              <tbody>
                {alocacao.map((a) => {
                  const desvio = a.meta !== undefined ? a.percentual - a.meta : null;
                  return (
                    <tr key={a.id} className="border-t border-slate-800/60">
                      <td className="py-1.5 pr-2">
                        <span className="flex items-center gap-2 text-slate-300">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ background: cores.get(a.id) ?? OUTROS }}
                          />
                          {a.nome}
                        </span>
                      </td>
                      <td className="py-1.5 text-right mono text-slate-200">
                        {formatNumber(a.percentual, 1)}%
                        <span className={`block text-[10px] text-slate-500 ${SENSIVEL}`}>
                          {formatMoedaCompacta(a.valor)}
                        </span>
                      </td>
                      {temMetas && (
                        <td className="py-1.5 text-right mono text-slate-400">
                          {a.meta !== undefined ? `${formatNumber(a.meta, a.meta % 1 ? 1 : 0)}%` : '—'}
                          {desvio !== null && Math.abs(desvio) >= 0.5 && (
                            <span className={`block text-[10px] ${desvio > 0 ? 'text-amber-400/90' : 'text-sky-400'}`}>
                              {desvio > 0 ? '▲' : '▼'} {formatNumber(Math.abs(desvio), 1)} p.p.
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {temMetas && (
            <div className="rounded-lg border border-slate-700/60 p-3 space-y-3">
              {Math.abs(totalMetas - 100) > 0.01 && (
                <p className="text-xs text-amber-400/90">
                  As metas somam {formatNumber(totalMetas, totalMetas % 1 ? 1 : 0)}% — a sugestão normaliza para 100%.
                </p>
              )}
              <label className="flex items-center gap-2 text-xs text-slate-400">
                <span className="shrink-0">Próximo aporte (R$)</span>
                <input
                  inputMode="decimal"
                  value={aporteTexto}
                  onChange={(e) => setAporteTexto(e.target.value)}
                  placeholder="ex.: 2.000"
                  className={`${inputClass} py-1.5 text-xs mono`}
                />
              </label>
              {sugestoes.length > 0 && (
                <ul className="space-y-1 text-xs">
                  {sugestoes
                    .filter((s) => s.sugestao >= 0.01)
                    .sort((a, b) => b.sugestao - a.sugestao)
                    .map((s) => (
                      <li key={s.id} className="flex justify-between gap-2 text-slate-300">
                        <span>{s.nome}</span>
                        <span className="mono">
                          {formatCurrency(s.sugestao)}
                          <span className="text-slate-500"> → {formatNumber(s.percentualFinal, 1)}%</span>
                        </span>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
