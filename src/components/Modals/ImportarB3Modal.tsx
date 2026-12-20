import { useMemo, useState } from 'react';
import { useCarteira } from '../../context/CarteiraContext';
import type { LinhaB3, MapaInstituicoes } from '../../utils/b3Import';
import { aplicarImportacaoB3, extrairLinhasB3, instituicoesDaPlanilha, sugerirCorretora } from '../../utils/b3Import';
import { formatCurrency, formatQuantidade } from '../../utils/format';
import { gerarId } from '../../utils/id';
import { lerPlanilha } from '../../utils/planilha';
import { Button } from '../UI/Button';
import { RodapeModal } from '../UI/Campo';
import { IconeUpload } from '../UI/Icones';
import { Modal } from '../UI/Modal';
import { SENSIVEL, selectCompactClass } from '../UI/styles';

interface Props {
  open: boolean;
  onClose: () => void;
  onImportado: (mensagem: string) => void;
}

const CRIAR = '__criar__';

const ROTULO_ACAO = { criada: 'nova', atualizada: 'atualizada', removida: 'removida' } as const;
const COR_ACAO = { criada: 'text-emerald-400', atualizada: 'text-sky-300', removida: 'text-rose-400' } as const;

export function ImportarB3Modal({ open, onClose, onImportado }: Props) {
  const { carteira, substituirCarteira } = useCarteira();
  const [arquivo, setArquivo] = useState<string | null>(null);
  const [linhas, setLinhas] = useState<LinhaB3[]>([]);
  const [avisosLeitura, setAvisosLeitura] = useState<string[]>([]);
  const [mapa, setMapa] = useState<MapaInstituicoes>({});
  const [removerAusentes, setRemoverAusentes] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const instituicoes = useMemo(() => instituicoesDaPlanilha(linhas), [linhas]);

  const previa = useMemo(() => {
    if (!carteira || linhas.length === 0) return null;
    return aplicarImportacaoB3(carteira, linhas, { mapaInstituicoes: mapa, removerAusentes, gerarId });
  }, [carteira, linhas, mapa, removerAusentes]);

  if (!carteira) return null;

  async function escolher(file: File) {
    setCarregando(true);
    setErro(null);
    try {
      const abas = await lerPlanilha(file);
      const r = extrairLinhasB3(abas);
      if (r.linhas.length === 0) {
        setLinhas([]);
        setErro(
          'Nenhuma posição reconhecida. Use o relatório de posição (Área do Investidor → Extratos → Posição → Baixar Excel).'
        );
      } else {
        const sugestao: MapaInstituicoes = {};
        for (const inst of instituicoesDaPlanilha(r.linhas)) sugestao[inst] = sugerirCorretora(inst, carteira!);
        setMapa(sugestao);
        setLinhas(r.linhas);
      }
      setAvisosLeitura(r.avisos);
      setArquivo(file.name);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível ler a planilha.');
    } finally {
      setCarregando(false);
    }
  }

  function aplicar() {
    if (!previa) return;
    substituirCarteira(previa.carteira);
    const { itens } = previa.resumo;
    const n = (a: string) => itens.filter((i) => i.acao === a).length;
    onImportado(
      `Importação concluída: ${n('criada')} novas, ${n('atualizada')} atualizadas${n('removida') ? `, ${n('removida')} removidas` : ''}. Use Desfazer se precisar voltar.`
    );
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title="Importar posição da B3" maxWidth="max-w-3xl">
      <div className="space-y-5">
        <div className="text-sm text-slate-400 space-y-1">
          <p>
            Na Área do Investidor da B3, abra <strong className="text-slate-300">Extratos → Posição</strong> e baixe o
            arquivo em Excel. Ele traz ações, BDRs, ETFs, FIIs, Tesouro Direto e renda fixa registrada na B3, de todas
            as corretoras. Ativos no exterior (ex.: Avenue) e cripto não aparecem.
          </p>
          <p className="text-xs text-slate-500">O arquivo é lido apenas no seu navegador.</p>
        </div>

        <label className="flex items-center justify-center gap-3 rounded-xl border-2 border-dashed border-slate-600 hover:border-sky-500 px-4 py-6 cursor-pointer transition-colors focus-within:border-sky-500">
          <IconeUpload className="w-5 h-5 text-slate-400" />
          <span className="text-sm text-slate-300">
            {carregando
              ? 'Lendo planilha…'
              : arquivo
                ? `${arquivo} — escolher outro`
                : 'Escolher arquivo (.xlsx ou .csv)'}
          </span>
          <input
            type="file"
            accept=".xlsx,.csv"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void escolher(f);
              e.target.value = '';
            }}
          />
        </label>

        {erro && (
          <p className="text-sm text-rose-400" role="alert">
            {erro}
          </p>
        )}
        {avisosLeitura.length > 0 && (
          <ul className="text-xs text-amber-400 space-y-0.5">
            {avisosLeitura.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        )}

        {linhas.length > 0 && (
          <>
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Instituições → corretoras
              </h3>
              <div className="space-y-2">
                {instituicoes.map((inst) => (
                  <div key={inst} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="text-slate-300 truncate max-w-md" title={inst}>
                      {inst}
                    </span>
                    <select
                      className={selectCompactClass}
                      value={mapa[inst] ?? CRIAR}
                      onChange={(e) =>
                        setMapa((m) => ({ ...m, [inst]: e.target.value === CRIAR ? null : e.target.value }))
                      }
                      aria-label={`Corretora para ${inst}`}
                    >
                      <option value={CRIAR}>Criar nova corretora</option>
                      {carteira.corretoras.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nome}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
              <label className="flex items-start gap-2 text-sm text-slate-300 pt-1">
                <input
                  type="checkbox"
                  className="mt-1 accent-sky-500"
                  checked={removerAusentes}
                  onChange={(e) => setRemoverAusentes(e.target.checked)}
                />
                <span>
                  Remover posições dessas corretoras que não estão na planilha
                  <span className="block text-xs text-slate-500">
                    Útil para refletir vendas. Posições em dólar e de outras corretoras não são tocadas.
                  </span>
                </span>
              </label>
            </section>

            {previa && (
              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Prévia</h3>
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-400">
                  {previa.resumo.corretorasCriadas.length > 0 && (
                    <span>Corretoras novas: {previa.resumo.corretorasCriadas.join(', ')}</span>
                  )}
                  {previa.resumo.classesCriadas.length > 0 && (
                    <span>Classes novas: {previa.resumo.classesCriadas.join(', ')}</span>
                  )}
                  {previa.resumo.ativosCriados.length > 0 && (
                    <span>{previa.resumo.ativosCriados.length} ativos novos</span>
                  )}
                </div>
                <div className="max-h-72 relative overflow-auto rounded-lg border border-slate-700">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-surface-1">
                      <tr className="text-slate-500 text-left">
                        <th className="px-3 py-2 font-medium">Ativo</th>
                        <th className="px-3 py-2 font-medium">Corretora</th>
                        <th className="px-3 py-2 font-medium">Ação</th>
                        <th className="px-3 py-2 font-medium text-right">Quantidade</th>
                        <th className="px-3 py-2 font-medium text-right">Valor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {previa.resumo.itens.map((i) => (
                        <tr key={`${i.ticker}-${i.corretora}-${i.acao}`} className="border-t border-slate-800">
                          <td className="px-3 py-1.5">
                            <span className="mono text-slate-200">{i.ticker}</span>
                          </td>
                          <td className="px-3 py-1.5 text-slate-400">{i.corretora}</td>
                          <td className={`px-3 py-1.5 ${COR_ACAO[i.acao]}`}>{ROTULO_ACAO[i.acao]}</td>
                          <td className={`px-3 py-1.5 text-right mono text-slate-300 ${SENSIVEL}`}>
                            {i.quantidade === null
                              ? '—'
                              : i.quantidadeAnterior !== null && i.quantidadeAnterior !== i.quantidade
                                ? `${formatQuantidade(i.quantidadeAnterior)} → ${formatQuantidade(i.quantidade)}`
                                : formatQuantidade(i.quantidade)}
                          </td>
                          <td className={`px-3 py-1.5 text-right mono text-slate-300 ${SENSIVEL}`}>
                            {formatCurrency(i.valor)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {previa.resumo.avisos.length > 0 && (
                  <ul className="text-xs text-amber-400 space-y-0.5">
                    {previa.resumo.avisos.map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                  </ul>
                )}
                <p className="text-xs text-slate-500">
                  O preço médio não vem na planilha da B3: posições novas ficam com custo desconhecido até você
                  editá-las ou lançar as compras. O preço atual usa o valor de fechamento do relatório.
                </p>
              </section>
            )}
          </>
        )}

        <RodapeModal>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={aplicar} disabled={!previa || previa.resumo.itens.length === 0}>
            Importar {previa ? `${previa.resumo.itens.length} posições` : ''}
          </Button>
        </RodapeModal>
      </div>
    </Modal>
  );
}
