import { useMemo, useState } from 'react';
import type { Ativo, CarteiraSchema, FiltrosTabela, Posicao, PosicaoEnriquecida } from '../../types/schema';
import { useCarteira } from '../../context/CarteiraContext';
import { useConfig } from '../../context/ConfigContext';
import { usePriceUpdater } from '../../hooks/usePriceUpdater';
import type { ResumoCarteira } from '../../utils/calculations';
import { OUTROS } from '../../utils/cores';
import { baixarCSV } from '../../utils/csv';
import {
  formatCurrency,
  formatDataHora,
  formatMoeda,
  formatNumber,
  formatPercent,
  formatQuantidade,
  formatTempoRelativo,
  parseNumero,
} from '../../utils/format';
import { normalizarTexto as normalizarBusca } from '../../utils/validation';
import { NOMES_FONTE, verificarCotavel } from '../../utils/priceService';
import { getFonteCotacao } from '../../types/schema';
import { Badge } from '../UI/Badge';
import { Button } from '../UI/Button';
import { Card } from '../UI/Card';
import { IconeAtualizar, IconeLapis, IconeLixeira, IconeMais } from '../UI/Icones';
import { Menu } from '../UI/Menu';
import { useToast } from '../UI/Toast';
import { SENSIVEL, inputClass, selectCompactClass } from '../UI/styles';

type Coluna = 'ativo' | 'corretora' | 'valor' | 'lucro' | 'peso';

interface AssetsTableProps {
  carteira: CarteiraSchema;
  resumo: ResumoCarteira;
  cores: Map<string, string>;
  onNovaPosicao: () => void;
  onEditarPosicao: (p: Posicao) => void;
  onLancar: (p: Posicao) => void;
  onProvento: (p: Posicao) => void;
  onRemoverPosicao: (p: PosicaoEnriquecida) => void;
  onEditarAtivo: (a: Ativo) => void;
}

// ─── Preço/saldo editável inline ─────────────────────────────────────────────

function ValorEditavel({
  valor,
  moeda,
  rotulo,
  onSalvar,
}: {
  valor: number;
  moeda: 'BRL' | 'USD';
  rotulo: string;
  onSalvar: (v: number) => void;
}) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState('');

  function abrir() {
    // Sempre parte do valor atual (evita mostrar um rascunho antigo).
    setTexto(valor ? String(valor).replace('.', ',') : '');
    setEditando(true);
  }

  function confirmar() {
    const v = parseNumero(texto);
    if (Number.isFinite(v) && v >= 0) onSalvar(v);
    setEditando(false);
  }

  if (editando) {
    return (
      <form
        className="flex items-center justify-end gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          confirmar();
        }}
      >
        <input
          autoFocus
          inputMode="decimal"
          aria-label={rotulo}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setEditando(false)}
          onBlur={confirmar}
          className="w-28 bg-surface-0 border border-sky-600 rounded px-2 py-1 text-xs mono text-slate-100 text-right focus:outline-none"
        />
      </form>
    );
  }

  return (
    <button
      type="button"
      onClick={abrir}
      title={`${rotulo} — clique para editar`}
      className={`group/valor inline-flex items-center gap-1.5 mono text-sm text-slate-200 hover:text-sky-300 rounded px-1 -mx-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 ${SENSIVEL}`}
    >
      {formatMoeda(valor, moeda)}
      <IconeLapis className="w-3 h-3 text-slate-600 group-hover/valor:text-sky-400" />
    </button>
  );
}

// ─── Célula de preço ─────────────────────────────────────────────────────────

function CelulaPreco({ item }: { item: PosicaoEnriquecida }) {
  const { updatePrecoCache, updatePosicao } = useCarteira();
  const { tokens } = useConfig();
  const { atualizarUm, getStatus, getError } = usePriceUpdater();
  const { posicao: p, ativo, moeda } = item;

  if (item.isValorMode) {
    return (
      <ValorEditavel
        valor={p.preco_atual_cache}
        moeda={moeda}
        rotulo={`Saldo atual de ${ativo.ticker}`}
        onSalvar={(v) => updatePosicao(p.ativo_id, p.corretora_id, { preco_atual_cache: v })}
      />
    );
  }

  if (ativo.atualizacao === 'manual') {
    return (
      <ValorEditavel
        valor={p.preco_atual_cache}
        moeda={moeda}
        rotulo={`Preço atual de ${ativo.ticker}`}
        onSalvar={(v) => updatePrecoCache(ativo.id, v)}
      />
    );
  }

  const status = getStatus(ativo.id);
  const erro = getError(ativo.id);
  const cotavel = verificarCotavel(ativo, tokens);
  const fonte = NOMES_FONTE[getFonteCotacao(ativo)];

  return (
    <div className="flex flex-col items-end gap-0.5">
      <div className="flex items-center gap-1.5">
        <span className={`mono text-sm text-slate-200 ${SENSIVEL}`}>{formatMoeda(p.preco_atual_cache, moeda)}</span>
        <button
          type="button"
          onClick={() => void atualizarUm(ativo)}
          disabled={status === 'loading' || !cotavel.ok}
          aria-label={`Atualizar preço de ${ativo.ticker}`}
          title={cotavel.ok ? `Atualizar via ${fonte}` : cotavel.motivo}
          className={[
            'p-1 rounded transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 disabled:cursor-not-allowed',
            status === 'error'
              ? 'text-rose-400'
              : status === 'success'
                ? 'text-emerald-400'
                : 'text-slate-500 hover:text-sky-400',
            !cotavel.ok ? 'opacity-40' : '',
          ].join(' ')}
        >
          <IconeAtualizar className={`w-3.5 h-3.5 ${status === 'loading' ? 'animate-spin' : ''}`} />
        </button>
      </div>
      {erro ? (
        <span className="text-[10px] text-rose-400 max-w-40 truncate" title={erro}>
          {erro}
        </span>
      ) : !cotavel.ok ? (
        <span className="text-[10px] text-amber-400/80 max-w-40 truncate" title={cotavel.motivo}>
          {cotavel.motivo}
        </span>
      ) : p.preco_atualizado_em ? (
        <span className="text-[10px] text-slate-600" title={`${fonte} · ${formatDataHora(p.preco_atualizado_em)}`}>
          {formatTempoRelativo(p.preco_atualizado_em)}
        </span>
      ) : (
        <span className="text-[10px] text-slate-600">nunca atualizado</span>
      )}
    </div>
  );
}

// ─── Cabeçalho ordenável ─────────────────────────────────────────────────────

function Th({
  coluna,
  ordem,
  onOrdenar,
  children,
  alinhar = 'left',
}: {
  coluna?: Coluna;
  ordem: { coluna: Coluna; desc: boolean };
  onOrdenar: (c: Coluna) => void;
  children: React.ReactNode;
  alinhar?: 'left' | 'right';
}) {
  const ativa = coluna && ordem.coluna === coluna;
  const base = `px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap ${alinhar === 'right' ? 'text-right' : 'text-left'}`;
  if (!coluna)
    return (
      <th scope="col" className={base}>
        {children}
      </th>
    );
  return (
    <th scope="col" className={base} aria-sort={ativa ? (ordem.desc ? 'descending' : 'ascending') : 'none'}>
      <button
        type="button"
        onClick={() => onOrdenar(coluna)}
        className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-slate-300 focus:outline-none focus-visible:text-sky-300"
      >
        {children}
        <span className={ativa ? 'text-sky-400' : 'text-slate-700'} aria-hidden="true">
          {ativa ? (ordem.desc ? '↓' : '↑') : '↕'}
        </span>
      </button>
    </th>
  );
}

// ─── Tabela ──────────────────────────────────────────────────────────────────

export function AssetsTable({
  carteira,
  resumo,
  cores,
  onNovaPosicao,
  onEditarPosicao,
  onLancar,
  onProvento,
  onRemoverPosicao,
  onEditarAtivo,
}: AssetsTableProps) {
  const { tokens } = useConfig();
  const { atualizarTodos, cancelar, lote } = usePriceUpdater();
  const { mostrar } = useToast();
  const [filtros, setFiltros] = useState<FiltrosTabela>({ classeId: null, corretoraId: null, busca: '' });
  const [ordem, setOrdem] = useState<{ coluna: Coluna; desc: boolean }>({ coluna: 'valor', desc: true });

  const totalCarteira = resumo.patrimonioBRL;

  const linhas = useMemo(() => {
    const termo = normalizarBusca(filtros.busca);
    const filtradas = resumo.posicoes.filter((p) => {
      if (filtros.classeId && p.ativo.classe_id !== filtros.classeId) return false;
      if (filtros.corretoraId && p.posicao.corretora_id !== filtros.corretoraId) return false;
      if (termo && !normalizarBusca(`${p.ativo.ticker} ${p.ativo.nome}`).includes(termo)) return false;
      return true;
    });
    const valorOrd = (p: PosicaoEnriquecida) => p.valorBRL ?? -Infinity;
    const cmp: Record<Coluna, (a: PosicaoEnriquecida, b: PosicaoEnriquecida) => number> = {
      ativo: (a, b) => a.ativo.ticker.localeCompare(b.ativo.ticker, 'pt-BR'),
      corretora: (a, b) => a.corretora.nome.localeCompare(b.corretora.nome, 'pt-BR'),
      valor: (a, b) => valorOrd(a) - valorOrd(b),
      peso: (a, b) => valorOrd(a) - valorOrd(b),
      lucro: (a, b) => (a.lucroPct ?? -Infinity) - (b.lucroPct ?? -Infinity),
    };
    const f = cmp[ordem.coluna];
    return [...filtradas].sort((a, b) => (ordem.desc ? f(b, a) : f(a, b)));
  }, [resumo.posicoes, filtros, ordem]);

  const totalFiltrado = linhas.reduce((acc, p) => acc + (p.valorBRL ?? 0), 0);
  const filtrando = !!(filtros.classeId || filtros.corretoraId || filtros.busca);

  // Ativos com posição e cotação automática disponível
  const ativosCotaveis = useMemo(() => {
    const ids = new Set(carteira.posicoes.map((p) => p.ativo_id));
    return carteira.ativos.filter((a) => ids.has(a.id) && verificarCotavel(a, tokens).ok);
  }, [carteira.ativos, carteira.posicoes, tokens]);

  function ordenar(coluna: Coluna) {
    setOrdem((o) =>
      o.coluna === coluna ? { coluna, desc: !o.desc } : { coluna, desc: coluna !== 'ativo' && coluna !== 'corretora' }
    );
  }

  async function atualizarTudo() {
    const r = await atualizarTodos(ativosCotaveis);
    if (r.total === 0) return;
    if (r.concluidos < r.total) mostrar(`Atualização interrompida (${r.concluidos}/${r.total}).`, 'info');
    else if (r.falhas > 0)
      mostrar(`${r.total - r.falhas} de ${r.total} preços atualizados; ${r.falhas} falharam.`, 'erro');
    else mostrar(`${r.total} preços atualizados.`, 'sucesso');
  }

  function exportarCSV() {
    baixarCSV(
      `posicoes_${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Ticker',
        'Nome',
        'Classe',
        'Corretora',
        'Moeda',
        'Quantidade',
        'Preço médio',
        'Preço atual',
        'Valor',
        'Valor (BRL)',
        'L/P',
        'L/P %',
      ],
      linhas.map((p) => [
        p.ativo.ticker,
        p.ativo.nome,
        p.classeAtivo?.nome ?? '',
        p.corretora.nome,
        p.moeda,
        p.isValorMode ? null : p.posicao.quantidade,
        p.isValorMode ? null : p.posicao.preco_medio || null,
        p.isValorMode ? null : p.posicao.preco_atual_cache,
        p.valorTotal,
        p.valorBRL,
        p.lucroAbsoluto,
        p.lucroPct,
      ])
    );
  }

  const acaoCabecalho = (
    <div className="flex flex-wrap items-center gap-2">
      {lote ? (
        <div className="flex items-center gap-2 text-xs text-slate-400" role="status">
          <IconeAtualizar className="w-3.5 h-3.5 animate-spin text-sky-400" />
          Atualizando {lote.concluidos}/{lote.total}
          {lote.falhas > 0 && <span className="text-rose-400">({lote.falhas} falhas)</span>}
          <Button size="sm" variant="ghost" onClick={cancelar}>
            Cancelar
          </Button>
        </div>
      ) : (
        <Button
          size="sm"
          onClick={() => void atualizarTudo()}
          disabled={ativosCotaveis.length === 0}
          title={ativosCotaveis.length === 0 ? 'Nenhum ativo com cotação automática disponível' : undefined}
        >
          <IconeAtualizar className="w-3.5 h-3.5" />
          Atualizar preços{ativosCotaveis.length > 0 && ` (${ativosCotaveis.length})`}
        </Button>
      )}
      <Button
        size="sm"
        variant="ghost"
        onClick={exportarCSV}
        disabled={linhas.length === 0}
        title="Exportar as linhas visíveis em CSV"
      >
        CSV
      </Button>
      <Button size="sm" variant="primary" onClick={onNovaPosicao}>
        <IconeMais className="w-3.5 h-3.5" />
        Posição
      </Button>
    </div>
  );

  return (
    <Card
      title="Posições"
      subtitle={`${resumo.posicoes.length} posições em ${carteira.corretoras.length} corretoras`}
      action={acaoCabecalho}
      padded={false}
    >
      <div className="flex flex-wrap gap-2 px-5 py-3 border-b border-slate-700/50">
        <input
          type="search"
          value={filtros.busca}
          onChange={(e) => setFiltros((f) => ({ ...f, busca: e.target.value }))}
          placeholder="Buscar ticker ou nome…"
          aria-label="Buscar ativo"
          className={`${inputClass} !w-auto flex-1 min-w-40 !py-1.5 !text-xs`}
        />
        <select
          value={filtros.classeId ?? ''}
          onChange={(e) => setFiltros((f) => ({ ...f, classeId: e.target.value || null }))}
          className={selectCompactClass}
          aria-label="Filtrar por classe"
        >
          <option value="">Todas as classes</option>
          {carteira.classes_ativos.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
        <select
          value={filtros.corretoraId ?? ''}
          onChange={(e) => setFiltros((f) => ({ ...f, corretoraId: e.target.value || null }))}
          className={selectCompactClass}
          aria-label="Filtrar por corretora"
        >
          <option value="">Todas as corretoras</option>
          {carteira.corretoras.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
        {filtrando && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setFiltros({ classeId: null, corretoraId: null, busca: '' })}
          >
            Limpar filtros
          </Button>
        )}
      </div>

      {resumo.posicoes.length === 0 ? (
        <div className="py-14 text-center text-slate-500 text-sm space-y-3">
          <p>Nenhuma posição cadastrada.</p>
          <Button size="sm" variant="primary" onClick={onNovaPosicao}>
            <IconeMais className="w-3.5 h-3.5" />
            Adicionar a primeira posição
          </Button>
        </div>
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700/50">
                <Th coluna="ativo" ordem={ordem} onOrdenar={ordenar}>
                  Ativo
                </Th>
                <Th coluna="corretora" ordem={ordem} onOrdenar={ordenar}>
                  Corretora
                </Th>
                <Th ordem={ordem} onOrdenar={ordenar} alinhar="right">
                  Qtd.
                </Th>
                <Th ordem={ordem} onOrdenar={ordenar} alinhar="right">
                  Preço médio
                </Th>
                <Th ordem={ordem} onOrdenar={ordenar} alinhar="right">
                  Preço / saldo
                </Th>
                <Th coluna="valor" ordem={ordem} onOrdenar={ordenar} alinhar="right">
                  Valor
                </Th>
                <Th coluna="lucro" ordem={ordem} onOrdenar={ordenar} alinhar="right">
                  L/P
                </Th>
                <Th coluna="peso" ordem={ordem} onOrdenar={ordenar} alinhar="right">
                  % cart.
                </Th>
                <th scope="col" className="px-2 py-3">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((item) => {
                const { posicao: p, ativo, corretora, classeAtivo, moeda } = item;
                const positivo = (item.lucroAbsoluto ?? 0) >= 0;
                const peso = item.valorBRL !== null && totalCarteira > 0 ? (item.valorBRL / totalCarteira) * 100 : null;
                return (
                  <tr
                    key={`${p.ativo_id}-${p.corretora_id}`}
                    className="border-b border-slate-800 hover:bg-surface-2/30 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1 min-w-36">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onEditarAtivo(ativo)}
                            className="mono font-semibold text-slate-100 hover:text-sky-300 focus:outline-none focus-visible:text-sky-300"
                            title="Editar ativo"
                          >
                            {ativo.ticker}
                          </button>
                          {item.mercado === 'US' && (
                            <span className="text-[10px] font-semibold text-slate-400 border border-slate-600 rounded px-1">
                              US$
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-slate-500 truncate max-w-48" title={ativo.nome}>
                          {ativo.nome}
                        </span>
                        {classeAtivo && <Badge label={classeAtivo.nome} cor={cores.get(classeAtivo.id) ?? OUTROS} />}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-400 text-xs whitespace-nowrap">{corretora.nome}</td>
                    <td className={`px-4 py-3 text-right mono text-slate-300 ${SENSIVEL}`}>
                      {item.isValorMode ? <span className="text-slate-600">—</span> : formatQuantidade(p.quantidade)}
                    </td>
                    <td className={`px-4 py-3 text-right mono text-slate-400 ${SENSIVEL}`}>
                      {item.isValorMode ? (
                        p.preco_medio > 0 ? (
                          <span title="Valor aplicado">
                            {formatMoeda(p.preco_medio, moeda)}
                            <span className="block text-[10px] text-slate-600">aplicado</span>
                          </span>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )
                      ) : p.preco_medio > 0 ? (
                        formatMoeda(p.preco_medio, moeda)
                      ) : (
                        <span className="text-slate-600" title="Preço médio desconhecido">
                          —
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <CelulaPreco item={item} />
                    </td>
                    <td className={`px-4 py-3 text-right ${SENSIVEL}`}>
                      <div className="mono font-semibold text-slate-100 whitespace-nowrap">
                        {formatMoeda(item.valorTotal, moeda)}
                      </div>
                      {moeda === 'USD' && (
                        <div className="mono text-[11px] text-slate-500 whitespace-nowrap">
                          {item.valorBRL !== null ? `≈ ${formatCurrency(item.valorBRL)}` : 'sem câmbio'}
                        </div>
                      )}
                    </td>
                    <td className={`px-4 py-3 text-right ${SENSIVEL}`}>
                      {item.lucroAbsoluto === null ? (
                        <span
                          className="text-slate-600 text-xs"
                          title="Informe o preço médio ou o valor aplicado para calcular"
                        >
                          —
                        </span>
                      ) : (
                        <div className={positivo ? 'positive' : 'negative'}>
                          <div className="mono text-sm whitespace-nowrap">
                            {positivo ? '+' : ''}
                            {formatMoeda(item.lucroAbsoluto, moeda)}
                          </div>
                          <div className="mono text-[11px] opacity-80">
                            {item.lucroPct !== null ? formatPercent(item.lucroPct) : ''}
                          </div>
                          {moeda === 'USD' && item.lucroBRL !== null && (
                            <div
                              className="mono text-[10px] text-slate-500 whitespace-nowrap"
                              title="L/P em reais, considerando o câmbio médio de compra"
                            >
                              {item.lucroBRL >= 0 ? '+' : ''}
                              {formatCurrency(item.lucroBRL)}
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                    <td className={`px-4 py-3 text-right mono text-xs text-slate-400 ${SENSIVEL}`}>
                      {peso !== null ? `${formatNumber(peso, 1)}%` : '—'}
                    </td>
                    <td className="px-2 py-3">
                      <div className="acoes-linha flex items-center justify-end gap-0.5">
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => onLancar(p)}
                          title="Lançar compra/venda ou aporte/resgate"
                          aria-label={`Lançar operação em ${ativo.ticker}`}
                        >
                          <span className="text-sm leading-none" aria-hidden="true">
                            ±
                          </span>
                        </Button>
                        <Menu
                          ariaLabel={`Mais ações para ${ativo.ticker}`}
                          label={
                            <span className="text-base leading-none px-0.5" aria-hidden="true">
                              ⋯
                            </span>
                          }
                          buttonClassName="p-1.5 rounded-lg text-slate-400 hover:bg-surface-2 hover:text-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60"
                          items={[
                            {
                              label: 'Editar posição',
                              icon: <IconeLapis className="w-3.5 h-3.5" />,
                              onSelect: () => onEditarPosicao(p),
                            },
                            { label: 'Registrar provento', icon: '$', onSelect: () => onProvento(p) },
                            { label: 'Editar ativo', icon: '✎', onSelect: () => onEditarAtivo(ativo) },
                            {
                              label: 'Remover posição',
                              icon: <IconeLixeira className="w-3.5 h-3.5" />,
                              onSelect: () => onRemoverPosicao(item),
                              danger: true,
                              separadorAntes: true,
                            },
                          ]}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-surface-2/20">
                <td colSpan={5} className="px-4 py-3 text-xs text-slate-500">
                  {filtrando ? `${linhas.length} de ${resumo.posicoes.length} posições` : 'Total'}
                  {resumo.posicoesSemCusto > 0 && (
                    <span
                      className="ml-2 text-amber-400/80"
                      title="Posições sem preço médio/valor aplicado ficam fora do cálculo de L/P"
                    >
                      · {resumo.posicoesSemCusto} sem custo informado
                    </span>
                  )}
                </td>
                <td className={`px-4 py-3 text-right mono font-semibold text-slate-100 ${SENSIVEL}`}>
                  {formatCurrency(totalFiltrado)}
                </td>
                <td colSpan={3} />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </Card>
  );
}
