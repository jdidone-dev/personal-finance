import { useState } from 'react';
import type { TipoProvento } from '../../types/schema';
import { getMercado, getModoClasse } from '../../types/schema';
import { useCarteira } from '../../context/CarteiraContext';
import { getCurrentData } from '../../utils/dates';
import { numeroParaTexto, parseNumero } from '../../utils/format';
import { NOMES_PROVENTO } from '../../utils/ir';
import { Button } from '../UI/Button';
import { Campo, RodapeModal } from '../UI/Campo';
import { Modal } from '../UI/Modal';
import { inputClass, selectClass } from '../UI/styles';

interface Props {
  open: boolean;
  onClose: () => void;
  ativoIdInicial?: string;
  corretoraIdInicial?: string;
  usdBrlRate: number | null;
  onRegistrado?: (descricao: string) => void;
}

export function ProventoModal({ open, onClose, ativoIdInicial, corretoraIdInicial, usdBrlRate, onRegistrado }: Props) {
  const { carteira, addProvento } = useCarteira();
  const [ativoId, setAtivoId] = useState(ativoIdInicial ?? carteira?.ativos[0]?.id ?? '');
  const [corretoraId, setCorretoraId] = useState(corretoraIdInicial ?? carteira?.corretoras[0]?.id ?? '');
  const [data, setData] = useState(getCurrentData());
  const [tipoEscolhido, setTipo] = useState<TipoProvento | null>(null);
  const [valor, setValor] = useState('');
  const [cambio, setCambio] = useState(numeroParaTexto(usdBrlRate ? Math.round(usdBrlRate * 10000) / 10000 : null));
  const [erro, setErro] = useState<string | null>(null);

  if (!carteira) return null;
  const ativo = carteira.ativos.find((a) => a.id === ativoId);
  const classe = carteira.classes_ativos.find((c) => c.id === ativo?.classe_id);
  const isUS = getMercado(ativo) === 'US';
  const simbolo = isUS ? 'US$' : 'R$';
  // Sugestão de tipo pela classe
  const nomeClasse = (classe?.nome ?? '').toLowerCase();
  const tipoSugerido: TipoProvento = nomeClasse.includes('fii')
    ? 'rendimento'
    : getModoClasse(classe) === 'valor'
      ? 'juros'
      : 'dividendo';
  const tipo = tipoEscolhido ?? tipoSugerido;

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const v = parseNumero(valor);
    const c = cambio.trim() ? parseNumero(cambio) : 0;
    if (!ativo || !corretoraId) return setErro('Selecione ativo e corretora.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return setErro('Informe a data do pagamento.');
    if (!Number.isFinite(v) || v <= 0) return setErro('Informe o valor líquido recebido.');
    if (isUS && (!Number.isFinite(c) || c < 0)) return setErro('Câmbio inválido.');
    addProvento({
      data,
      tipo,
      ativo_id: ativo.id,
      corretora_id: corretoraId,
      valor: v,
      ...(isUS && c > 0 && { cotacao_usd_brl: c }),
    });
    onRegistrado?.(`${NOMES_PROVENTO[tipo]} de ${ativo.ticker} registrado.`);
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title="Registrar provento">
      <form onSubmit={salvar} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Campo label="Ativo">
            <select className={selectClass} value={ativoId} onChange={(e) => setAtivoId(e.target.value)}>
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
          <Campo label="Tipo">
            <select className={selectClass} value={tipo} onChange={(e) => setTipo(e.target.value as TipoProvento)}>
              {(Object.keys(NOMES_PROVENTO) as TipoProvento[]).map((t) => (
                <option key={t} value={t}>
                  {NOMES_PROVENTO[t]}
                </option>
              ))}
            </select>
          </Campo>
          <Campo label="Data do pagamento">
            <input type="date" className={inputClass} value={data} onChange={(e) => setData(e.target.value)} />
          </Campo>
          <Campo label={`Valor líquido (${simbolo})`} dica={tipo === 'jcp' ? 'Após o IR retido na fonte.' : undefined}>
            <input
              className={`${inputClass} mono`}
              inputMode="decimal"
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              placeholder="0,00"
              autoFocus
            />
          </Campo>
          {isUS && (
            <Campo label="Câmbio (R$ por US$)">
              <input
                className={`${inputClass} mono`}
                inputMode="decimal"
                value={cambio}
                onChange={(e) => setCambio(e.target.value)}
                placeholder="5,00"
              />
            </Campo>
          )}
        </div>

        {erro && (
          <p className="text-sm text-rose-400" role="alert">
            {erro}
          </p>
        )}

        <RodapeModal>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit">
            Registrar
          </Button>
        </RodapeModal>
      </form>
    </Modal>
  );
}
