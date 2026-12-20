import { useState } from 'react';
import type { Ativo, FonteCotacao, Mercado, ModoClasse, TipoAtualizacao } from '../../types/schema';
import { getFonteCotacao, getMercado, getModoClasse } from '../../types/schema';
import { useCarteira } from '../../context/CarteiraContext';
import { useConfig } from '../../context/ConfigContext';
import { formatMoeda } from '../../utils/format';
import { NOMES_FONTE, buscarPreco } from '../../utils/priceService';
import { inferModoPorNome, normalizarTexto } from '../../utils/validation';
import { Button } from '../UI/Button';
import { Campo, RodapeModal } from '../UI/Campo';
import { Modal } from '../UI/Modal';
import { Segmentado } from '../UI/Segmentado';
import { inputClass, selectClass } from '../UI/styles';

interface Props {
  open: boolean;
  onClose: () => void;
  ativo?: Ativo;
  onCriado?: (id: string) => void;
}

const NOVA_CLASSE = '__nova__';

const DICA_CODIGO: Record<FonteCotacao, string> = {
  brapi: 'Opcional. Use se o código na BRAPI for diferente do ticker.',
  finnhub: 'Opcional. Use se o símbolo no Finnhub for diferente do ticker.',
  coingecko: 'Id da moeda na CoinGecko (ex.: bitcoin, ethereum, solana).',
};

function pareceCripto(nomeClasse: string): boolean {
  const n = normalizarTexto(nomeClasse);
  return n.includes('cripto') || n.includes('crypto');
}

export function AtivoModal({ open, onClose, ativo, onCriado }: Props) {
  const { carteira, addAtivo, updateAtivo, addClasseAtivo } = useCarteira();
  const { tokens } = useConfig();
  const classes = carteira?.classes_ativos ?? [];

  const [ticker, setTicker] = useState(ativo?.ticker ?? '');
  const [nome, setNome] = useState(ativo?.nome ?? '');
  const [classeId, setClasseId] = useState(ativo?.classe_id ?? classes[0]?.id ?? NOVA_CLASSE);
  const [novaClasseNome, setNovaClasseNome] = useState('');
  const [novaClasseModo, setNovaClasseModo] = useState<ModoClasse>('quantidade');
  const [mercado, setMercado] = useState<Mercado>(getMercado(ativo));
  const [atualizacao, setAtualizacao] = useState<TipoAtualizacao>(ativo?.atualizacao ?? 'automatica');
  const [fonte, setFonte] = useState<FonteCotacao>(ativo ? getFonteCotacao(ativo) : 'brapi');
  const [fonteTocada, setFonteTocada] = useState(!!ativo?.fonte_cotacao);
  const [codigo, setCodigo] = useState(ativo?.codigo_cotacao ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const [teste, setTeste] = useState<{ carregando: boolean; texto?: string; ok?: boolean }>({ carregando: false });

  const classe = classes.find((c) => c.id === classeId);
  const modoEscolhido: ModoClasse = classeId === NOVA_CLASSE ? novaClasseModo : getModoClasse(classe);
  const isValor = modoEscolhido === 'valor';
  const temPosicoes = !!ativo && !!carteira?.posicoes.some((p) => p.ativo_id === ativo.id);
  const modoOriginal = ativo ? getModoClasse(classes.find((c) => c.id === ativo.classe_id)) : null;

  // Fonte padrão acompanha mercado/classe até o usuário escolher manualmente.
  function fontePadrao(m: Mercado, nomeClasse: string): FonteCotacao {
    if (pareceCripto(nomeClasse)) return 'coingecko';
    return m === 'US' ? 'finnhub' : 'brapi';
  }
  function mudarMercado(m: Mercado) {
    setMercado(m);
    if (!fonteTocada) setFonte(fontePadrao(m, classeId === NOVA_CLASSE ? novaClasseNome : (classe?.nome ?? '')));
  }
  function mudarClasse(id: string) {
    setClasseId(id);
    setErro(null);
    const c = classes.find((x) => x.id === id);
    if (c && getModoClasse(c) === 'valor') setAtualizacao('manual');
    if (!fonteTocada) setFonte(fontePadrao(mercado, c?.nome ?? ''));
  }

  function montar(): Omit<Ativo, 'id'> {
    const padrao: FonteCotacao = mercado === 'US' ? 'finnhub' : 'brapi';
    const auto = atualizacao === 'automatica' && !isValor;
    return {
      ticker: ticker.trim().toUpperCase(),
      nome: nome.trim() || ticker.trim().toUpperCase(),
      classe_id: classeId,
      atualizacao: auto ? 'automatica' : 'manual',
      mercado,
      ...(auto && fonte !== padrao && { fonte_cotacao: fonte }),
      ...(auto && codigo.trim() && { codigo_cotacao: codigo.trim() }),
    };
  }

  async function testar() {
    setTeste({ carregando: true });
    try {
      const preco = await buscarPreco({ ...montar(), id: 'teste', atualizacao: 'automatica' }, tokens);
      setTeste({
        carregando: false,
        ok: true,
        texto: `Cotação encontrada: ${formatMoeda(preco, mercado === 'US' ? 'USD' : 'BRL')}`,
      });
    } catch (e) {
      setTeste({ carregando: false, ok: false, texto: e instanceof Error ? e.message : 'Falha na cotação' });
    }
  }

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const t = ticker.trim().toUpperCase();
    if (!t) return setErro('Informe o ticker ou um código curto para o ativo.');
    if (classeId === NOVA_CLASSE && !novaClasseNome.trim()) return setErro('Informe o nome da nova classe.');
    if (atualizacao === 'automatica' && !isValor && fonte === 'coingecko' && !codigo.trim()) {
      return setErro('Informe o id da moeda na CoinGecko (ex.: bitcoin).');
    }
    const duplicado = carteira?.ativos.some(
      (a) => a.id !== ativo?.id && a.ticker.toUpperCase() === t && getMercado(a) === mercado
    );
    if (duplicado) return setErro(`Já existe um ativo ${t} no mercado ${mercado}.`);
    if (temPosicoes && modoOriginal !== modoEscolhido) {
      return setErro(
        'Este ativo tem posições: só é possível movê-lo para uma classe do mesmo tipo (por quantidade ou por valor).'
      );
    }

    let idClasse = classeId;
    if (classeId === NOVA_CLASSE) {
      idClasse = addClasseAtivo({ nome: novaClasseNome.trim(), modo: novaClasseModo });
    }
    const dados = { ...montar(), classe_id: idClasse };
    if (ativo) {
      // Remove campos opcionais que deixaram de valer.
      updateAtivo(ativo.id, { ...dados, fonte_cotacao: dados.fonte_cotacao, codigo_cotacao: dados.codigo_cotacao });
      onClose();
    } else {
      const id = addAtivo(dados);
      onClose();
      onCriado?.(id); // depois de fechar: o chamador pode abrir o próximo passo
    }
  }

  const auto = atualizacao === 'automatica' && !isValor;

  return (
    <Modal open={open} onClose={onClose} title={ativo ? `Editar ${ativo.ticker}` : 'Novo ativo'} maxWidth="max-w-lg">
      <form onSubmit={salvar} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Campo label="Ticker / código">
            <input
              className={`${inputClass} mono uppercase`}
              value={ticker}
              onChange={(e) => {
                setTicker(e.target.value);
                setErro(null);
              }}
              placeholder="PETR4, VOO, BTC…"
              autoFocus
            />
          </Campo>
          <Campo label="Nome">
            <input
              className={inputClass}
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Petrobras PN"
            />
          </Campo>
        </div>

        <Campo
          label="Classe"
          dica={isValor ? 'Classe registrada por valor: informe saldo e valor aplicado, sem quantidade.' : undefined}
        >
          <select className={selectClass} value={classeId} onChange={(e) => mudarClasse(e.target.value)}>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome} {getModoClasse(c) === 'valor' ? '(por valor)' : ''}
              </option>
            ))}
            <option value={NOVA_CLASSE}>+ Nova classe…</option>
          </select>
        </Campo>

        {classeId === NOVA_CLASSE && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg border border-slate-700 p-3">
            <Campo label="Nome da classe">
              <input
                className={inputClass}
                value={novaClasseNome}
                onChange={(e) => {
                  setNovaClasseNome(e.target.value);
                  setNovaClasseModo(inferModoPorNome(e.target.value));
                  if (!fonteTocada) setFonte(fontePadrao(mercado, e.target.value));
                }}
                placeholder="Ex.: Criptomoedas"
              />
            </Campo>
            <Campo label="Registro">
              <select
                className={selectClass}
                value={novaClasseModo}
                onChange={(e) => setNovaClasseModo(e.target.value as ModoClasse)}
              >
                <option value="quantidade">Por quantidade × preço</option>
                <option value="valor">Por valor (saldo)</option>
              </select>
            </Campo>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-slate-400">Mercado / moeda</span>
            <Segmentado
              ariaLabel="Mercado"
              valor={mercado}
              onChange={mudarMercado}
              opcoes={[
                { valor: 'BR', label: 'Brasil (R$)' },
                { valor: 'US', label: 'EUA (US$)' },
              ]}
            />
          </div>
          {!isValor && (
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-slate-400">Preço</span>
              <Segmentado
                ariaLabel="Atualização de preço"
                valor={atualizacao}
                onChange={setAtualizacao}
                opcoes={[
                  { valor: 'automatica', label: 'Automático' },
                  { valor: 'manual', label: 'Manual' },
                ]}
              />
            </div>
          )}
        </div>
        {temPosicoes && ativo && mercado !== getMercado(ativo) && (
          <p className="text-xs text-amber-400">
            Atenção: os valores das posições existentes continuam como estão e passarão a ser lidos em{' '}
            {mercado === 'US' ? 'dólar' : 'real'}.
          </p>
        )}

        {auto && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Campo label="Fonte da cotação">
              <select
                className={selectClass}
                value={fonte}
                onChange={(e) => {
                  setFonte(e.target.value as FonteCotacao);
                  setFonteTocada(true);
                }}
              >
                {(Object.keys(NOMES_FONTE) as FonteCotacao[]).map((f) => (
                  <option key={f} value={f}>
                    {NOMES_FONTE[f]}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo label="Código na fonte" dica={DICA_CODIGO[fonte]}>
              <input
                className={`${inputClass} mono`}
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
                placeholder={fonte === 'coingecko' ? 'bitcoin' : ticker.toUpperCase() || 'igual ao ticker'}
              />
            </Campo>
          </div>
        )}
        {auto && fonte === 'finnhub' && !tokens.finnhub && (
          <p className="text-xs text-amber-400">A fonte Finnhub exige um token: configure em ⚙ Configurações.</p>
        )}

        {auto && (
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" onClick={() => void testar()} loading={teste.carregando} disabled={!ticker.trim()}>
              Testar cotação
            </Button>
            {teste.texto && (
              <span className={`text-xs ${teste.ok ? 'text-emerald-400' : 'text-rose-400'}`} role="status">
                {teste.texto}
              </span>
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
          <Button variant="primary" type="submit">
            {ativo ? 'Salvar' : 'Adicionar ativo'}
          </Button>
        </RodapeModal>
      </form>
    </Modal>
  );
}
