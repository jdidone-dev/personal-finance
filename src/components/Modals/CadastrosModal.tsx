import { useState } from 'react';
import type { Ativo, ModoClasse } from '../../types/schema';
import { getMercado, getModoClasse } from '../../types/schema';
import { useCarteira } from '../../context/CarteiraContext';
import { OUTROS } from '../../utils/cores';
import { numeroParaTexto, parseNumero } from '../../utils/format';
import { inferModoPorNome, normalizarTexto } from '../../utils/validation';
import { Badge } from '../UI/Badge';
import { Button } from '../UI/Button';
import { IconeLapis, IconeLixeira } from '../UI/Icones';
import { Modal } from '../UI/Modal';
import { Segmentado } from '../UI/Segmentado';
import { inputClass, selectCompactClass } from '../UI/styles';

export type AbaCadastros = 'corretoras' | 'ativos' | 'classes';

interface Props {
  open: boolean;
  onClose: () => void;
  abaInicial?: AbaCadastros;
  cores: Map<string, string>;
  onEditarAtivo: (a: Ativo) => void;
  onNovoAtivo: () => void;
}

/** Botão de remoção em duas etapas (sem abrir outro diálogo por cima deste). */
function RemoverEmDuasEtapas({
  rotulo,
  consequencia,
  onRemover,
  desabilitado,
  motivo,
}: {
  rotulo: string;
  consequencia: string;
  onRemover: () => void;
  desabilitado?: boolean;
  motivo?: string;
}) {
  const [confirmando, setConfirmando] = useState(false);
  if (confirmando) {
    return (
      <div className="flex flex-wrap items-center justify-end gap-2 text-xs">
        <span className="text-rose-300 max-w-64">{consequencia}</span>
        <Button size="sm" variant="ghost" onClick={() => setConfirmando(false)}>
          Cancelar
        </Button>
        <Button size="sm" variant="danger" onClick={onRemover} autoFocus>
          Remover
        </Button>
      </div>
    );
  }
  return (
    <Button
      size="icon"
      variant="ghost"
      onClick={() => setConfirmando(true)}
      disabled={desabilitado}
      title={desabilitado ? motivo : `Remover ${rotulo}`}
      aria-label={`Remover ${rotulo}`}
    >
      <IconeLixeira className="w-4 h-4" />
    </Button>
  );
}

function plural(n: number, singular: string, pluralTxt: string) {
  return `${n} ${n === 1 ? singular : pluralTxt}`;
}

function consequencias(posicoes: number, transacoes: number, proventos: number): string {
  const partes = [
    posicoes && plural(posicoes, 'posição', 'posições'),
    transacoes && plural(transacoes, 'lançamento', 'lançamentos'),
    proventos && plural(proventos, 'provento', 'proventos'),
  ].filter(Boolean);
  return partes.length ? `Também serão apagados: ${partes.join(', ')}.` : 'Nada mais será afetado.';
}

// ─── Corretoras ──────────────────────────────────────────────────────────────

function AbaCorretoras() {
  const { carteira, addCorretora, updateCorretora, removeCorretora } = useCarteira();
  const [editando, setEditando] = useState<string | null>(null);
  const [texto, setTexto] = useState('');
  const [nova, setNova] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  if (!carteira) return null;

  const existe = (nome: string, exceto?: string) =>
    carteira.corretoras.some((c) => c.id !== exceto && normalizarTexto(c.nome) === normalizarTexto(nome));

  function adicionar(e: React.FormEvent) {
    e.preventDefault();
    if (!nova.trim()) return;
    if (existe(nova)) return setErro('Já existe uma corretora com esse nome.');
    addCorretora(nova.trim());
    setNova('');
    setErro(null);
  }

  function renomear(id: string) {
    if (!texto.trim()) return setEditando(null);
    if (existe(texto, id)) return setErro('Já existe uma corretora com esse nome.');
    updateCorretora(id, texto.trim());
    setEditando(null);
    setErro(null);
  }

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-slate-800">
        {carteira.corretoras.map((c) => {
          const nPos = carteira.posicoes.filter((p) => p.corretora_id === c.id).length;
          const nTr = carteira.transacoes.filter((t) => t.corretora_id === c.id).length;
          const nPr = carteira.proventos.filter((p) => p.corretora_id === c.id).length;
          return (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              {editando === c.id ? (
                <form
                  className="flex gap-2 flex-1"
                  onSubmit={(e) => {
                    e.preventDefault();
                    renomear(c.id);
                  }}
                >
                  <input
                    className={`${inputClass} !py-1.5`}
                    value={texto}
                    onChange={(e) => setTexto(e.target.value)}
                    onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), setEditando(null))}
                    aria-label={`Novo nome para ${c.nome}`}
                    autoFocus
                  />
                  <Button size="sm" type="submit" variant="primary">
                    OK
                  </Button>
                </form>
              ) : (
                <div className="min-w-0">
                  <p className="text-sm text-slate-200">{c.nome}</p>
                  <p className="text-xs text-slate-500">{plural(nPos, 'posição', 'posições')}</p>
                </div>
              )}
              {editando !== c.id && (
                <div className="flex items-center gap-1">
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => {
                      setEditando(c.id);
                      setTexto(c.nome);
                    }}
                    aria-label={`Renomear ${c.nome}`}
                    title="Renomear"
                  >
                    <IconeLapis className="w-4 h-4" />
                  </Button>
                  <RemoverEmDuasEtapas
                    rotulo={c.nome}
                    consequencia={consequencias(nPos, nTr, nPr) + ' O histórico patrimonial é mantido.'}
                    onRemover={() => removeCorretora(c.id)}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <form onSubmit={adicionar} className="flex gap-2">
        <input
          className={`${inputClass} !py-1.5`}
          value={nova}
          onChange={(e) => {
            setNova(e.target.value);
            setErro(null);
          }}
          placeholder="Nova corretora"
          aria-label="Nome da nova corretora"
        />
        <Button size="sm" type="submit" disabled={!nova.trim()}>
          Adicionar
        </Button>
      </form>
      {erro && <p className="text-xs text-rose-400">{erro}</p>}
    </div>
  );
}

// ─── Ativos ──────────────────────────────────────────────────────────────────

function AbaAtivos({ cores, onEditarAtivo, onNovoAtivo }: Pick<Props, 'cores' | 'onEditarAtivo' | 'onNovoAtivo'>) {
  const { carteira, removeAtivo } = useCarteira();
  const [busca, setBusca] = useState('');
  if (!carteira) return null;
  const termo = normalizarTexto(busca);
  const ativos = [...carteira.ativos]
    .filter((a) => !termo || normalizarTexto(`${a.ticker} ${a.nome}`).includes(termo))
    .sort((a, b) => a.ticker.localeCompare(b.ticker));

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input
          type="search"
          className={`${inputClass} !py-1.5`}
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar ativo…"
          aria-label="Buscar ativo"
        />
        <Button size="sm" variant="primary" onClick={onNovoAtivo}>
          Novo ativo
        </Button>
      </div>
      <ul className="divide-y divide-slate-800 max-h-[50vh] overflow-y-auto pr-1">
        {ativos.map((a) => {
          const classe = carteira.classes_ativos.find((c) => c.id === a.classe_id);
          const nPos = carteira.posicoes.filter((p) => p.ativo_id === a.id).length;
          const nTr = carteira.transacoes.filter((t) => t.ativo_id === a.id).length;
          const nPr = carteira.proventos.filter((p) => p.ativo_id === a.id).length;
          return (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="min-w-0 space-y-1">
                <p className="text-sm">
                  <span className="mono font-semibold text-slate-100">{a.ticker}</span>
                  <span className="text-slate-500"> · {a.nome}</span>
                </p>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  {classe && <Badge label={classe.nome} cor={cores.get(classe.id) ?? OUTROS} />}
                  <span>{getMercado(a) === 'US' ? 'EUA (US$)' : 'Brasil (R$)'}</span>
                  <span>· preço {a.atualizacao === 'automatica' ? 'automático' : 'manual'}</span>
                  <span>· {plural(nPos, 'posição', 'posições')}</span>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => onEditarAtivo(a)}
                  aria-label={`Editar ${a.ticker}`}
                  title="Editar"
                >
                  <IconeLapis className="w-4 h-4" />
                </Button>
                <RemoverEmDuasEtapas
                  rotulo={a.ticker}
                  consequencia={consequencias(nPos, nTr, nPr)}
                  onRemover={() => removeAtivo(a.id)}
                />
              </div>
            </li>
          );
        })}
        {ativos.length === 0 && <li className="py-6 text-center text-sm text-slate-500">Nenhum ativo encontrado.</li>}
      </ul>
    </div>
  );
}

// ─── Classes e metas ─────────────────────────────────────────────────────────

function CampoMeta({
  valor,
  onSalvar,
  rotulo,
}: {
  valor?: number;
  onSalvar: (v: number | undefined) => void;
  rotulo: string;
}) {
  const [texto, setTexto] = useState(numeroParaTexto(valor));
  const [valorAnterior, setValorAnterior] = useState(valor);
  // Sincroniza quando o valor muda por fora (ex.: desfazer).
  if (valor !== valorAnterior) {
    setValorAnterior(valor);
    setTexto(numeroParaTexto(valor));
  }
  function confirmar() {
    const v = texto.trim() === '' ? undefined : parseNumero(texto);
    if (v !== undefined && (!Number.isFinite(v) || v < 0 || v > 100)) {
      setTexto(numeroParaTexto(valor));
      return;
    }
    if (v !== valor) onSalvar(v === 0 ? undefined : v);
  }
  return (
    <div className="flex items-center gap-1">
      <input
        className="w-16 bg-surface-0 border border-slate-600 rounded px-2 py-1 text-xs mono text-right text-slate-100 focus:outline-none focus:border-sky-500"
        inputMode="decimal"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={confirmar}
        onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
        placeholder="—"
        aria-label={rotulo}
      />
      <span className="text-xs text-slate-500">%</span>
    </div>
  );
}

function AbaClasses({ cores }: { cores: Map<string, string> }) {
  const { carteira, addClasseAtivo, updateClasseAtivo, removeClasseAtivo } = useCarteira();
  const [editando, setEditando] = useState<string | null>(null);
  const [texto, setTexto] = useState('');
  const [novaNome, setNovaNome] = useState('');
  const [novaModo, setNovaModo] = useState<ModoClasse>('quantidade');
  if (!carteira) return null;

  const somaMetas = carteira.classes_ativos.reduce((acc, c) => acc + (c.meta_percentual ?? 0), 0);

  function adicionar(e: React.FormEvent) {
    e.preventDefault();
    if (!novaNome.trim()) return;
    addClasseAtivo({ nome: novaNome.trim(), modo: novaModo });
    setNovaNome('');
    setNovaModo('quantidade');
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">
        Defina a meta de alocação de cada classe para acompanhar o desvio e receber sugestões de aporte. O tipo de
        registro só pode mudar enquanto a classe não tem ativos.
      </p>
      <ul className="divide-y divide-slate-800">
        {carteira.classes_ativos.map((c) => {
          const nAtivos = carteira.ativos.filter((a) => a.classe_id === c.id).length;
          return (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span
                  className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ background: cores.get(c.id) ?? OUTROS }}
                  aria-hidden="true"
                />
                {editando === c.id ? (
                  <form
                    className="flex gap-2 flex-1"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (texto.trim()) updateClasseAtivo(c.id, { nome: texto.trim() });
                      setEditando(null);
                    }}
                  >
                    <input
                      className={`${inputClass} !py-1`}
                      value={texto}
                      onChange={(e) => setTexto(e.target.value)}
                      onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), setEditando(null))}
                      aria-label={`Novo nome para ${c.nome}`}
                      autoFocus
                    />
                    <Button size="sm" type="submit" variant="primary">
                      OK
                    </Button>
                  </form>
                ) : (
                  <button
                    type="button"
                    className="text-sm text-slate-200 hover:text-sky-300 text-left truncate"
                    onClick={() => {
                      setEditando(c.id);
                      setTexto(c.nome);
                    }}
                    title="Renomear"
                  >
                    {c.nome}
                    <span className="ml-2 text-xs text-slate-500">{plural(nAtivos, 'ativo', 'ativos')}</span>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <select
                  className={selectCompactClass}
                  value={getModoClasse(c)}
                  disabled={nAtivos > 0}
                  title={nAtivos > 0 ? 'Classe com ativos: o tipo de registro não pode mudar' : undefined}
                  onChange={(e) => updateClasseAtivo(c.id, { modo: e.target.value as ModoClasse })}
                  aria-label={`Tipo de registro de ${c.nome}`}
                >
                  <option value="quantidade">Quantidade</option>
                  <option value="valor">Valor</option>
                </select>
                <CampoMeta
                  valor={c.meta_percentual}
                  rotulo={`Meta de ${c.nome}`}
                  onSalvar={(v) => updateClasseAtivo(c.id, { meta_percentual: v })}
                />
                <RemoverEmDuasEtapas
                  rotulo={c.nome}
                  consequencia="A classe será removida."
                  onRemover={() => removeClasseAtivo(c.id)}
                  desabilitado={nAtivos > 0}
                  motivo="Mova ou remova os ativos desta classe antes"
                />
              </div>
            </li>
          );
        })}
      </ul>
      <p
        className={`text-xs ${somaMetas > 0 && Math.abs(somaMetas - 100) > 0.01 ? 'text-amber-400' : 'text-slate-500'}`}
      >
        Soma das metas: {numeroParaTexto(Math.round(somaMetas * 100) / 100) || '0'}%
        {somaMetas > 0 && Math.abs(somaMetas - 100) > 0.01 && ' (o ideal é 100%)'}
      </p>
      <form onSubmit={adicionar} className="flex flex-wrap gap-2">
        <input
          className={`${inputClass} !py-1.5 !w-auto flex-1 min-w-40`}
          value={novaNome}
          onChange={(e) => {
            setNovaNome(e.target.value);
            setNovaModo(inferModoPorNome(e.target.value));
          }}
          placeholder="Nova classe"
          aria-label="Nome da nova classe"
        />
        <select
          className={selectCompactClass}
          value={novaModo}
          onChange={(e) => setNovaModo(e.target.value as ModoClasse)}
          aria-label="Tipo de registro da nova classe"
        >
          <option value="quantidade">Quantidade</option>
          <option value="valor">Valor</option>
        </select>
        <Button size="sm" type="submit" disabled={!novaNome.trim()}>
          Adicionar
        </Button>
      </form>
    </div>
  );
}

export function CadastrosModal({ open, onClose, abaInicial = 'corretoras', cores, onEditarAtivo, onNovoAtivo }: Props) {
  const [aba, setAba] = useState<AbaCadastros>(abaInicial);
  return (
    <Modal open={open} onClose={onClose} title="Cadastros" maxWidth="max-w-2xl">
      <div className="space-y-4">
        <Segmentado
          ariaLabel="Tipo de cadastro"
          valor={aba}
          onChange={setAba}
          opcoes={[
            { valor: 'corretoras', label: 'Corretoras' },
            { valor: 'ativos', label: 'Ativos' },
            { valor: 'classes', label: 'Classes e metas' },
          ]}
        />
        {aba === 'corretoras' && <AbaCorretoras />}
        {aba === 'ativos' && <AbaAtivos cores={cores} onEditarAtivo={onEditarAtivo} onNovoAtivo={onNovoAtivo} />}
        {aba === 'classes' && <AbaClasses cores={cores} />}
        <div className="flex justify-end pt-2">
          <Button variant="ghost" onClick={onClose}>
            Fechar
          </Button>
        </div>
      </div>
    </Modal>
  );
}
