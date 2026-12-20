import { useState } from 'react';
import type { Posicao } from '../../types/schema';
import { getMercado, getModoClasse } from '../../types/schema';
import { useCarteira } from '../../context/CarteiraContext';
import { numeroParaTexto as paraTexto, parseNumero } from '../../utils/format';
import { Button } from '../UI/Button';
import { Campo, RodapeModal } from '../UI/Campo';
import { Modal } from '../UI/Modal';
import { inputClass, selectClass } from '../UI/styles';

interface Props {
  open: boolean;
  onClose: () => void;
  posicao?: Posicao;
  ativoIdInicial?: string;
  corretoraIdInicial?: string;
  onNovoAtivo: () => void;
  onNovaCorretora: () => void;
}

/** Lê um campo numérico opcional: vazio → 0; inválido → NaN. */
function lerOpcional(texto: string): number {
  return texto.trim() === '' ? 0 : parseNumero(texto);
}

export function PosicaoModal({
  open,
  onClose,
  posicao,
  ativoIdInicial,
  corretoraIdInicial,
  onNovoAtivo,
  onNovaCorretora,
}: Props) {
  const { carteira, upsertPosicao } = useCarteira();
  const editando = !!posicao;

  const [ativoId, setAtivoId] = useState(posicao?.ativo_id ?? ativoIdInicial ?? carteira?.ativos[0]?.id ?? '');
  const [corretoraId, setCorretoraId] = useState(
    posicao?.corretora_id ?? corretoraIdInicial ?? carteira?.corretoras[0]?.id ?? ''
  );
  const [quantidade, setQuantidade] = useState(paraTexto(posicao?.quantidade));
  const [precoMedio, setPrecoMedio] = useState(paraTexto(posicao?.preco_medio));
  const [precoAtual, setPrecoAtual] = useState(paraTexto(posicao?.preco_atual_cache));
  const [cambioMedio, setCambioMedio] = useState(paraTexto(posicao?.cotacao_media_usd_brl));
  const [erro, setErro] = useState<string | null>(null);

  if (!carteira) return null;

  const ativo = carteira.ativos.find((a) => a.id === ativoId);
  const classe = carteira.classes_ativos.find((c) => c.id === ativo?.classe_id);
  const isValor = getModoClasse(classe) === 'valor';
  const isUS = getMercado(ativo) === 'US';
  const simbolo = isUS ? 'US$' : 'R$';
  const existente = carteira.posicoes.find((p) => p.ativo_id === ativoId && p.corretora_id === corretoraId);

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!ativo) return setErro('Selecione o ativo.');
    if (!corretoraId) return setErro('Selecione a corretora.');

    const base: Posicao = existente ?? {
      ativo_id: ativoId,
      corretora_id: corretoraId,
      quantidade: 0,
      preco_medio: 0,
      preco_atual_cache: 0,
    };

    if (isValor) {
      const saldo = parseNumero(precoAtual);
      const aplicado = lerOpcional(precoMedio);
      if (!Number.isFinite(saldo) || saldo < 0) return setErro('Informe o saldo atual (pode ser 0).');
      if (!Number.isFinite(aplicado) || aplicado < 0) return setErro('Valor aplicado inválido.');
      upsertPosicao({ ...base, quantidade: 1, preco_atual_cache: saldo, preco_medio: aplicado });
    } else {
      const qtd = parseNumero(quantidade);
      const pm = lerOpcional(precoMedio);
      let atual = lerOpcional(precoAtual);
      const cambio = lerOpcional(cambioMedio);
      if (!Number.isFinite(qtd) || qtd <= 0) return setErro('Informe uma quantidade maior que zero.');
      if (!Number.isFinite(pm) || pm < 0) return setErro('Preço médio inválido.');
      if (!Number.isFinite(atual) || atual < 0) return setErro('Preço atual inválido.');
      if (!Number.isFinite(cambio) || cambio < 0) return setErro('Câmbio médio inválido.');
      if (atual === 0 && !existente) atual = pm; // sem preço atual: parte do preço médio
      const nova: Posicao = { ...base, quantidade: qtd, preco_medio: pm, preco_atual_cache: atual };
      if (isUS && cambio > 0) nova.cotacao_media_usd_brl = cambio;
      else delete nova.cotacao_media_usd_brl;
      upsertPosicao(nova);
    }
    onClose();
  }

  const semCadastros = carteira.ativos.length === 0 || carteira.corretoras.length === 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editando ? `Editar posição — ${ativo?.ticker ?? ''}` : 'Nova posição'}
      maxWidth="max-w-lg"
    >
      <form onSubmit={salvar} className="space-y-4" noValidate>
        {semCadastros && (
          <p className="text-sm text-amber-400">Cadastre ao menos um ativo e uma corretora para criar posições.</p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <Campo label="Ativo">
              <select
                className={selectClass}
                value={ativoId}
                disabled={editando}
                onChange={(e) => {
                  setAtivoId(e.target.value);
                  setErro(null);
                }}
              >
                {carteira.ativos.length === 0 && <option value="">—</option>}
                {[...carteira.ativos]
                  .sort((a, b) => a.ticker.localeCompare(b.ticker))
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.ticker} — {a.nome}
                    </option>
                  ))}
              </select>
            </Campo>
            {!editando && (
              <button type="button" onClick={onNovoAtivo} className="text-xs text-sky-400 hover:text-sky-300">
                + Cadastrar novo ativo
              </button>
            )}
          </div>
          <div className="space-y-1">
            <Campo label="Corretora">
              <select
                className={selectClass}
                value={corretoraId}
                disabled={editando}
                onChange={(e) => {
                  setCorretoraId(e.target.value);
                  setErro(null);
                }}
              >
                {carteira.corretoras.length === 0 && <option value="">—</option>}
                {carteira.corretoras.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </Campo>
            {!editando && (
              <button type="button" onClick={onNovaCorretora} className="text-xs text-sky-400 hover:text-sky-300">
                + Cadastrar nova corretora
              </button>
            )}
          </div>
        </div>

        {!editando && existente && (
          <p className="text-xs text-amber-400">
            Já existe uma posição deste ativo nesta corretora; os valores abaixo vão substituí-la. Para somar uma
            compra, use “Lançar operação”.
          </p>
        )}

        {isValor ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Campo label={`Saldo atual (${simbolo})`}>
              <input
                className={`${inputClass} mono`}
                inputMode="decimal"
                value={precoAtual}
                onChange={(e) => setPrecoAtual(e.target.value)}
                placeholder="0,00"
              />
            </Campo>
            <Campo label={`Valor aplicado (${simbolo})`} dica="Opcional; usado para calcular o rendimento.">
              <input
                className={`${inputClass} mono`}
                inputMode="decimal"
                value={precoMedio}
                onChange={(e) => setPrecoMedio(e.target.value)}
                placeholder="0,00"
              />
            </Campo>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Campo label="Quantidade">
                <input
                  className={`${inputClass} mono`}
                  inputMode="decimal"
                  value={quantidade}
                  onChange={(e) => setQuantidade(e.target.value)}
                  placeholder="0"
                />
              </Campo>
              <Campo label={`Preço médio (${simbolo})`} dica="Vazio = desconhecido">
                <input
                  className={`${inputClass} mono`}
                  inputMode="decimal"
                  value={precoMedio}
                  onChange={(e) => setPrecoMedio(e.target.value)}
                  placeholder="0,00"
                />
              </Campo>
              <Campo label={`Preço atual (${simbolo})`} dica={editando ? undefined : 'Vazio = preço médio'}>
                <input
                  className={`${inputClass} mono`}
                  inputMode="decimal"
                  value={precoAtual}
                  onChange={(e) => setPrecoAtual(e.target.value)}
                  placeholder="0,00"
                />
              </Campo>
            </div>
            {isUS && (
              <Campo
                label="Câmbio médio de compra (R$ por US$)"
                dica="Opcional; permite calcular o lucro em reais e o custo para o IR."
              >
                <input
                  className={`${inputClass} mono sm:max-w-[12rem]`}
                  inputMode="decimal"
                  value={cambioMedio}
                  onChange={(e) => setCambioMedio(e.target.value)}
                  placeholder="5,00"
                />
              </Campo>
            )}
          </>
        )}

        <p className="text-xs text-slate-500">
          Ajustes feitos aqui não viram lançamentos. Para registrar compras, vendas, aportes ou resgates (com preço
          médio recalculado), use “Lançar operação”.
        </p>

        {erro && (
          <p className="text-sm text-rose-400" role="alert">
            {erro}
          </p>
        )}

        <RodapeModal>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" disabled={semCadastros}>
            {editando ? 'Salvar' : 'Adicionar posição'}
          </Button>
        </RodapeModal>
      </form>
    </Modal>
  );
}
