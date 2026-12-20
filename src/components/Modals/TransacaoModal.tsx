import { useState } from 'react';
import type { TipoTransacao } from '../../types/schema';
import { getMercado, getModoClasse } from '../../types/schema';
import { useCarteira } from '../../context/CarteiraContext';
import { getCurrentData } from '../../utils/dates';
import { formatCurrency, formatMoeda, formatQuantidade, numeroParaTexto, parseNumero } from '../../utils/format';
import type { NovaTransacao, ResultadoSimulacao } from '../../utils/transactions';
import { simularTransacao, tiposPermitidos } from '../../utils/transactions';
import { Button } from '../UI/Button';
import { Campo, RodapeModal } from '../UI/Campo';
import { Modal } from '../UI/Modal';
import { Segmentado } from '../UI/Segmentado';
import { inputClass, selectClass } from '../UI/styles';

interface Props {
  open: boolean;
  onClose: () => void;
  ativoIdInicial?: string;
  corretoraIdInicial?: string;
  usdBrlRate: number | null;
  onRegistrada?: (descricao: string) => void;
}

const ROTULO_TIPO: Record<TipoTransacao, string> = {
  compra: 'Compra',
  venda: 'Venda',
  aporte: 'Aporte',
  resgate: 'Resgate',
};

const lerOpcional = (t: string) => (t.trim() === '' ? 0 : parseNumero(t));

export function TransacaoModal({ open, onClose, ativoIdInicial, corretoraIdInicial, usdBrlRate, onRegistrada }: Props) {
  const { carteira, addTransacao } = useCarteira();
  const [ativoId, setAtivoId] = useState(ativoIdInicial ?? carteira?.ativos[0]?.id ?? '');
  const [corretoraId, setCorretoraId] = useState(corretoraIdInicial ?? carteira?.corretoras[0]?.id ?? '');
  const [data, setData] = useState(getCurrentData());
  const [tipoEscolhido, setTipo] = useState<TipoTransacao | null>(null);
  const [quantidade, setQuantidade] = useState('');
  const [preco, setPreco] = useState('');
  const [taxas, setTaxas] = useState('');
  const [cambio, setCambio] = useState(numeroParaTexto(usdBrlRate ? Math.round(usdBrlRate * 10000) / 10000 : null));
  const [observacao, setObservacao] = useState('');
  const [erro, setErro] = useState<string | null>(null);

  const ativo = carteira?.ativos.find((a) => a.id === ativoId);
  const classe = carteira?.classes_ativos.find((c) => c.id === ativo?.classe_id);
  const isValor = getModoClasse(classe) === 'valor';
  const isUS = getMercado(ativo) === 'US';
  const moeda = isUS ? 'USD' : 'BRL';
  const simbolo = isUS ? 'US$' : 'R$';
  const tipos = tiposPermitidos(isValor);
  const tipo: TipoTransacao = tipoEscolhido && tipos.includes(tipoEscolhido) ? tipoEscolhido : tipos[0];
  const posicaoAtual = carteira?.posicoes.find((p) => p.ativo_id === ativoId && p.corretora_id === corretoraId);

  // Cálculos baratos: refeitos a cada render (sem memoização manual).
  const cambioNum = lerOpcional(cambio);
  const nova: NovaTransacao | null =
    ativo && corretoraId
      ? {
          data,
          tipo,
          ativo_id: ativo.id,
          corretora_id: corretoraId,
          quantidade: isValor ? 1 : parseNumero(quantidade),
          preco: parseNumero(preco),
          taxas: lerOpcional(taxas),
          ...(isUS && cambioNum > 0 && { cotacao_usd_brl: cambioNum }),
          ...(observacao.trim() && { observacao: observacao.trim() }),
        }
      : null;

  let simulacao: { ok: ResultadoSimulacao } | { erro: string } | null = null;
  if (carteira && nova && preco.trim() && (isValor || quantidade.trim())) {
    try {
      simulacao = { ok: simularTransacao(carteira, nova) };
    } catch (e) {
      simulacao = { erro: e instanceof Error ? e.message : 'Lançamento inválido.' };
    }
  }

  if (!carteira) return null;

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!nova) return setErro('Selecione ativo e corretora.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return setErro('Informe a data da operação.');
    if (data > getCurrentData()) return setErro('A data não pode estar no futuro.');
    try {
      addTransacao(nova);
      onRegistrada?.(`${ROTULO_TIPO[tipo]} de ${ativo?.ticker ?? ''} registrada.`);
      onClose();
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível registrar.');
    }
  }

  const valorBruto = isValor ? parseNumero(preco) : parseNumero(quantidade) * parseNumero(preco);

  return (
    <Modal open={open} onClose={onClose} title="Lançar operação" maxWidth="max-w-lg">
      <form onSubmit={salvar} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Campo label="Ativo">
            <select
              className={selectClass}
              value={ativoId}
              onChange={(e) => {
                setAtivoId(e.target.value);
                setErro(null);
              }}
            >
              {[...carteira.ativos]
                .sort((a, b) => a.ticker.localeCompare(b.ticker))
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.ticker} — {a.nome}
                  </option>
                ))}
            </select>
          </Campo>
          <Campo label="Corretora">
            <select className={selectClass} value={corretoraId} onChange={(e) => setCorretoraId(e.target.value)}>
              {carteira.corretoras.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </Campo>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-slate-400">Operação</span>
            <Segmentado
              ariaLabel="Tipo de operação"
              valor={tipo}
              onChange={(t) => {
                setTipo(t);
                setErro(null);
              }}
              opcoes={tipos.map((t) => ({ valor: t, label: ROTULO_TIPO[t] }))}
            />
          </div>
          <Campo label="Data">
            <input
              type="date"
              className={inputClass}
              value={data}
              max={getCurrentData()}
              onChange={(e) => setData(e.target.value)}
            />
          </Campo>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {!isValor && (
            <Campo
              label="Quantidade"
              dica={
                tipo === 'venda' && posicaoAtual ? (
                  <button
                    type="button"
                    className="text-sky-400 hover:text-sky-300"
                    onClick={() => setQuantidade(numeroParaTexto(posicaoAtual.quantidade))}
                  >
                    Vender tudo ({formatQuantidade(posicaoAtual.quantidade)})
                  </button>
                ) : undefined
              }
            >
              <input
                className={`${inputClass} mono`}
                inputMode="decimal"
                value={quantidade}
                onChange={(e) => setQuantidade(e.target.value)}
                placeholder="0"
              />
            </Campo>
          )}
          <Campo
            label={isValor ? `Valor (${simbolo})` : `Preço unitário (${simbolo})`}
            dica={
              tipo === 'resgate' && posicaoAtual ? (
                <button
                  type="button"
                  className="text-sky-400 hover:text-sky-300"
                  onClick={() => setPreco(numeroParaTexto(posicaoAtual.preco_atual_cache))}
                >
                  Resgatar tudo ({formatMoeda(posicaoAtual.preco_atual_cache, moeda)})
                </button>
              ) : undefined
            }
          >
            <input
              className={`${inputClass} mono`}
              inputMode="decimal"
              value={preco}
              onChange={(e) => setPreco(e.target.value)}
              placeholder="0,00"
            />
          </Campo>
          <Campo label={`Taxas (${simbolo})`}>
            <input
              className={`${inputClass} mono`}
              inputMode="decimal"
              value={taxas}
              onChange={(e) => setTaxas(e.target.value)}
              placeholder="0,00"
            />
          </Campo>
        </div>

        {isUS && (
          <Campo
            label="Câmbio da operação (R$ por US$)"
            dica="Usado no câmbio médio, no lucro em reais e no relatório de IR."
          >
            <input
              className={`${inputClass} mono sm:max-w-[12rem]`}
              inputMode="decimal"
              value={cambio}
              onChange={(e) => setCambio(e.target.value)}
              placeholder="5,00"
            />
          </Campo>
        )}

        <Campo label="Observação (opcional)">
          <input
            className={inputClass}
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
            maxLength={200}
          />
        </Campo>

        {/* Prévia do efeito na posição */}
        {simulacao && (
          <div
            className="rounded-lg border border-slate-700 bg-surface-0/60 p-3 text-xs space-y-1.5"
            aria-live="polite"
          >
            {'erro' in simulacao ? (
              <p className="text-rose-400">{simulacao.erro}</p>
            ) : (
              <>
                <p className="text-slate-400">
                  Valor da operação:{' '}
                  <span className="mono text-slate-200">
                    {Number.isFinite(valorBruto) ? formatMoeda(valorBruto, moeda) : '—'}
                  </span>
                </p>
                <p className="text-slate-400">
                  Posição depois:{' '}
                  {simulacao.ok.posicaoNova === null ? (
                    <span className="text-slate-200">zerada (removida)</span>
                  ) : isValor ? (
                    <span className="mono text-slate-200">
                      saldo {formatMoeda(simulacao.ok.posicaoNova.preco_atual_cache, moeda)}
                      {simulacao.ok.posicaoNova.preco_medio > 0 &&
                        ` · aplicado ${formatMoeda(simulacao.ok.posicaoNova.preco_medio, moeda)}`}
                    </span>
                  ) : (
                    <span className="mono text-slate-200">
                      {formatQuantidade(simulacao.ok.posicaoNova.quantidade)} ×{' '}
                      {simulacao.ok.posicaoNova.preco_medio > 0
                        ? `PM ${formatMoeda(simulacao.ok.posicaoNova.preco_medio, moeda)}`
                        : 'PM desconhecido'}
                    </span>
                  )}
                </p>
                {simulacao.ok.lucroRealizado !== undefined && (
                  <p className="text-slate-400">
                    Resultado realizado:{' '}
                    <span className={`mono ${simulacao.ok.lucroRealizado >= 0 ? 'positive' : 'negative'}`}>
                      {formatMoeda(simulacao.ok.lucroRealizado, moeda)}
                    </span>
                    {simulacao.ok.lucroRealizadoBRL !== undefined && (
                      <span className="mono text-slate-500"> ({formatCurrency(simulacao.ok.lucroRealizadoBRL)})</span>
                    )}
                  </p>
                )}
                {simulacao.ok.avisos.map((a) => (
                  <p key={a} className="text-amber-400">
                    {a}
                  </p>
                ))}
              </>
            )}
          </div>
        )}

        {erro && (
          <p className="text-sm text-rose-400" role="alert">
            {erro}
          </p>
        )}

        <RodapeModal>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" disabled={!!simulacao && 'erro' in simulacao}>
            Registrar {ROTULO_TIPO[tipo].toLowerCase()}
          </Button>
        </RodapeModal>
      </form>
    </Modal>
  );
}
