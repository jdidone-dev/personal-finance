import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useCarteira } from '../../context/CarteiraContext';
import { baixarCSV } from '../../utils/csv';
import { formatCurrency, formatMoeda, formatQuantidade } from '../../utils/format';
import {
  LIMITE_ISENCAO,
  LINHA_IR_PROVENTO,
  NOMES_CATEGORIA,
  NOMES_PROVENTO,
  apuracaoVendas,
  bensEDireitos,
  proventosDoAno,
  resumoExterior,
} from '../../utils/ir';
import { Button } from '../UI/Button';
import { Modal } from '../UI/Modal';
import { SENSIVEL, selectCompactClass } from '../UI/styles';

interface Props {
  open: boolean;
  onClose: () => void;
  usdBrlRate: number | null;
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const nomeMes = (anoMes: string) => `${MESES[Number(anoMes.slice(5, 7)) - 1]}/${anoMes.slice(0, 4)}`;

function Secao({ titulo, acao, children }: { titulo: string; acao?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">{titulo}</h3>
        {acao}
      </div>
      {children}
    </section>
  );
}

const th = 'px-3 py-2 font-medium text-slate-500 text-left whitespace-nowrap';
const td = 'px-3 py-1.5 border-t border-slate-800';

export function RelatorioIRModal({ open, onClose, usdBrlRate }: Props) {
  const { carteira } = useCarteira();
  const anoAtual = new Date().getFullYear();

  const anos = useMemo(() => {
    const s = new Set<number>([anoAtual, anoAtual - 1]);
    carteira?.transacoes.forEach((t) => s.add(Number(t.data.slice(0, 4))));
    carteira?.proventos.forEach((p) => s.add(Number(p.data.slice(0, 4))));
    return Array.from(s)
      .filter((a) => a <= anoAtual)
      .sort((a, b) => b - a);
  }, [carteira, anoAtual]);

  const [ano, setAno] = useState(anoAtual - 1);

  const dados = useMemo(() => {
    if (!carteira) return null;
    const bens = bensEDireitos(carteira, ano);
    const vendas = apuracaoVendas(carteira, ano, usdBrlRate);
    return { bens, vendas, exterior: resumoExterior(vendas), proventos: proventosDoAno(carteira, ano, usdBrlRate) };
  }, [carteira, ano, usdBrlRate]);

  if (!carteira || !dados) return null;
  const { bens, vendas, exterior, proventos } = dados;
  const totalBens = bens.linhas.reduce((acc, l) => acc + (l.custoBRL ?? 0), 0);
  const totalDarf = vendas.reduce((acc, v) => acc + v.impostoEstimado, 0);
  const totalProventos = proventos.reduce((acc, p) => acc + p.totalBRL, 0);
  const semTransacoes = carteira.transacoes.length === 0;

  const exportarBens = () =>
    baixarCSV(
      `ir_${ano}_bens_e_direitos.csv`,
      [
        'Ticker',
        'Nome',
        'Classe',
        'Categoria',
        'Corretora',
        'Quantidade',
        'Moeda',
        'Custo (moeda)',
        `Custo em 31/12/${ano} (R$)`,
        'Observação',
      ],
      bens.linhas.map((l) => [
        l.ticker,
        l.nome,
        l.classe,
        NOMES_CATEGORIA[l.categoria],
        l.corretora,
        l.quantidade,
        l.moeda,
        l.custoOriginal,
        l.custoBRL,
        l.observacao,
      ])
    );
  const exportarVendas = () =>
    baixarCSV(
      `ir_${ano}_vendas.csv`,
      [
        'Mês',
        'Categoria',
        'Total vendido (R$)',
        'Lucro (R$)',
        'Isento',
        'Imposto estimado (R$)',
        'Vendas sem preço médio',
      ],
      vendas.map((v) => [
        v.mes,
        NOMES_CATEGORIA[v.categoria],
        v.totalVendido,
        v.lucro,
        v.isento ? 'sim' : 'não',
        v.impostoEstimado,
        v.lucroDesconhecido,
      ])
    );
  const exportarProventos = () =>
    baixarCSV(
      `ir_${ano}_proventos.csv`,
      ['Tipo', 'Ficha sugerida', 'Ticker', 'Nome', 'Corretora', 'Total (R$)', 'Exterior'],
      proventos.map((p) => [
        NOMES_PROVENTO[p.tipo],
        LINHA_IR_PROVENTO[p.tipo],
        p.ticker,
        p.nome,
        p.corretora,
        p.totalBRL,
        p.exterior ? 'sim' : 'não',
      ])
    );

  return (
    <Modal open={open} onClose={onClose} title="Relatório de apoio ao Imposto de Renda" maxWidth="max-w-4xl">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm text-slate-400">
            Ano-calendário
            <select className={selectCompactClass} value={ano} onChange={(e) => setAno(Number(e.target.value))}>
              {anos.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
          <p className="text-xs text-slate-500">Declaração entregue em {ano + 1}.</p>
        </div>

        <div className="rounded-lg border border-amber-700/50 bg-amber-950/30 px-4 py-3 text-xs text-amber-200/90 space-y-1">
          <p>
            Estimativa para conferência, não substitui os informes das instituições nem um contador. Não compensa
            prejuízos de meses anteriores, não separa day trade e depende de os lançamentos estarem completos.
          </p>
          {semTransacoes && (
            <p>
              Você ainda não registrou compras e vendas: as seções de vendas e a posição histórica ficam vazias ou
              aproximadas.
            </p>
          )}
        </div>

        <Secao
          titulo={`Bens e direitos — posição em 31/12/${ano} (custo de aquisição)`}
          acao={
            <Button size="sm" variant="ghost" onClick={exportarBens} disabled={bens.linhas.length === 0}>
              CSV
            </Button>
          }
        >
          {bens.avisos.map((a) => (
            <p key={a} className="text-xs text-amber-400">
              {a}
            </p>
          ))}
          <div className="max-h-72 relative overflow-auto rounded-lg border border-slate-700">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-surface-1">
                <tr>
                  <th className={th}>Ativo</th>
                  <th className={th}>Categoria</th>
                  <th className={th}>Corretora</th>
                  <th className={`${th} text-right`}>Quantidade</th>
                  <th className={`${th} text-right`}>Custo</th>
                  <th className={`${th} text-right`}>Custo (R$)</th>
                </tr>
              </thead>
              <tbody className={SENSIVEL}>
                {bens.linhas.map((l) => (
                  <tr key={`${l.ticker}-${l.corretora}`}>
                    <td className={td}>
                      <span className="mono text-slate-200">{l.ticker}</span>
                      <span className="block text-[11px] text-slate-500 truncate max-w-56">{l.nome}</span>
                    </td>
                    <td className={`${td} text-slate-400`}>{NOMES_CATEGORIA[l.categoria]}</td>
                    <td className={`${td} text-slate-400`}>{l.corretora}</td>
                    <td className={`${td} text-right mono text-slate-300`}>
                      {l.quantidade === null ? '—' : formatQuantidade(l.quantidade)}
                    </td>
                    <td className={`${td} text-right mono text-slate-300`}>
                      {l.custoOriginal === null ? '—' : formatMoeda(l.custoOriginal, l.moeda)}
                    </td>
                    <td className={`${td} text-right mono`}>
                      {l.custoBRL !== null ? (
                        <span className="text-slate-100">{formatCurrency(l.custoBRL)}</span>
                      ) : (
                        <span className="text-amber-400" title={l.observacao}>
                          {l.observacao}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
                {bens.linhas.length === 0 && (
                  <tr>
                    <td colSpan={6} className={`${td} text-center text-slate-500 py-4`}>
                      Nenhuma posição em 31/12/{ano}.
                    </td>
                  </tr>
                )}
              </tbody>
              {bens.linhas.length > 0 && (
                <tfoot>
                  <tr>
                    <td colSpan={5} className={`${td} text-slate-400`}>
                      Total com custo conhecido
                    </td>
                    <td className={`${td} text-right mono font-semibold text-slate-100 ${SENSIVEL}`}>
                      {formatCurrency(totalBens)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          <p className="text-[11px] text-slate-500">
            Ativos no exterior: custo em reais pelo câmbio médio de compra registrado. Edições manuais feitas depois de
            31/12 não são desfeitas na reconstrução.
          </p>
        </Secao>

        <Secao
          titulo="Vendas e ganho de capital por mês"
          acao={
            <Button size="sm" variant="ghost" onClick={exportarVendas} disabled={vendas.length === 0}>
              CSV
            </Button>
          }
        >
          {vendas.length === 0 ? (
            <p className="text-xs text-slate-500">Nenhuma venda ou resgate registrado em {ano}.</p>
          ) : (
            <div className="relative overflow-auto rounded-lg border border-slate-700">
              <table className="w-full text-xs">
                <thead className="bg-surface-1">
                  <tr>
                    <th className={th}>Mês</th>
                    <th className={th}>Categoria</th>
                    <th className={`${th} text-right`}>Vendido</th>
                    <th className={`${th} text-right`}>Lucro</th>
                    <th className={th}>Situação</th>
                    <th className={`${th} text-right`}>Imposto (DARF)</th>
                  </tr>
                </thead>
                <tbody className={SENSIVEL}>
                  {vendas.map((v) => {
                    const limite = LIMITE_ISENCAO[v.categoria];
                    return (
                      <tr key={`${v.mes}-${v.categoria}`}>
                        <td className={`${td} text-slate-300`}>{nomeMes(v.mes)}</td>
                        <td className={`${td} text-slate-400`}>{NOMES_CATEGORIA[v.categoria]}</td>
                        <td className={`${td} text-right mono text-slate-300`}>{formatCurrency(v.totalVendido)}</td>
                        <td className={`${td} text-right mono ${v.lucro >= 0 ? 'positive' : 'negative'}`}>
                          {formatCurrency(v.lucro)}
                          {v.lucroDesconhecido > 0 && (
                            <span className="block text-[10px] text-amber-400">
                              {v.lucroDesconhecido} sem preço médio
                            </span>
                          )}
                        </td>
                        <td className={`${td} text-slate-400`}>
                          {v.categoria === 'exterior'
                            ? 'Ajuste anual'
                            : v.categoria === 'renda_fixa'
                              ? 'Retido na fonte'
                              : v.isento
                                ? `Isento${limite ? ` (≤ ${formatCurrency(limite)})` : ''}`
                                : v.lucro > 0
                                  ? 'Tributável'
                                  : 'Prejuízo'}
                        </td>
                        <td className={`${td} text-right mono text-slate-100`}>
                          {v.impostoEstimado > 0 ? formatCurrency(v.impostoEstimado) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={5} className={`${td} text-slate-400`}>
                      Total estimado em DARFs mensais
                    </td>
                    <td className={`${td} text-right mono font-semibold text-slate-100 ${SENSIVEL}`}>
                      {formatCurrency(totalDarf)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          {vendas.some((v) => v.categoria === 'exterior') && (
            <p className={`text-xs text-slate-300 ${SENSIVEL}`}>
              Exterior (apuração anual, 15%): ganho líquido de{' '}
              <span className={`mono ${exterior.lucro >= 0 ? 'positive' : 'negative'}`}>
                {formatCurrency(exterior.lucro)}
              </span>
              {exterior.imposto > 0 && (
                <>
                  {' '}
                  · imposto estimado <span className="mono">{formatCurrency(exterior.imposto)}</span>
                </>
              )}
              .
            </p>
          )}
        </Secao>

        <Secao
          titulo="Proventos recebidos"
          acao={
            <Button size="sm" variant="ghost" onClick={exportarProventos} disabled={proventos.length === 0}>
              CSV
            </Button>
          }
        >
          {proventos.length === 0 ? (
            <p className="text-xs text-slate-500">Nenhum provento registrado em {ano}.</p>
          ) : (
            <div className="max-h-64 relative overflow-auto rounded-lg border border-slate-700">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-surface-1">
                  <tr>
                    <th className={th}>Tipo</th>
                    <th className={th}>Ficha sugerida</th>
                    <th className={th}>Ativo</th>
                    <th className={th}>Corretora</th>
                    <th className={`${th} text-right`}>Total (R$)</th>
                  </tr>
                </thead>
                <tbody className={SENSIVEL}>
                  {proventos.map((p) => (
                    <tr key={`${p.tipo}-${p.ticker}-${p.corretora}`}>
                      <td className={`${td} text-slate-300`}>{NOMES_PROVENTO[p.tipo]}</td>
                      <td className={`${td} text-slate-400`}>
                        {p.exterior ? 'Exterior (ajuste anual)' : LINHA_IR_PROVENTO[p.tipo]}
                      </td>
                      <td className={`${td} mono text-slate-200`}>{p.ticker}</td>
                      <td className={`${td} text-slate-400`}>{p.corretora}</td>
                      <td className={`${td} text-right mono text-slate-100`}>{formatCurrency(p.totalBRL)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={4} className={`${td} text-slate-400`}>
                      Total
                    </td>
                    <td className={`${td} text-right mono font-semibold text-slate-100 ${SENSIVEL}`}>
                      {formatCurrency(totalProventos)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </Secao>

        <div className="flex justify-end">
          <Button variant="ghost" onClick={onClose}>
            Fechar
          </Button>
        </div>
      </div>
    </Modal>
  );
}
