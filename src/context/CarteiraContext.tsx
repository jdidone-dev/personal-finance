import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Ativo, CarteiraSchema, ClasseAtivo, Posicao, Provento } from '../types/schema';
import { gerarId } from '../utils/id';
import { getCurrentAnoMes, getCurrentData } from '../utils/dates';
import type { ArquivoAberto } from '../utils/fileHandler';
import {
  NOME_ARQUIVO_PADRAO,
  baixarCarteira,
  salvarComoArquivo,
  salvarNoArquivo,
  suportaFileSystemAccess,
} from '../utils/fileHandler';
import type { AutosaveRegistro } from '../utils/storage';
import {
  gravarAutosave,
  gravarHandleArquivo,
  lerAutosave,
  lerHandleArquivo,
  limparDadosLocais,
} from '../utils/storage';
import type { NovaTransacao } from '../utils/transactions';
import { estornarTransacao, simularTransacao } from '../utils/transactions';
import { useConfig } from './ConfigContext';
import type { CarteiraAction } from './carteiraReducer';
import { carteiraReducer, initialState, podeDesfazer, podeRefazer } from './carteiraReducer';

export type StatusAutosave = 'desativado' | 'pendente' | 'salvo' | 'erro';

interface CarteiraContextType {
  carteira: CarteiraSchema | null;

  // Arquivo e persistência
  nomeArquivo: string | null;
  temAlteracoesNaoSalvas: boolean;
  statusAutosave: StatusAutosave;
  autosaveDisponivel: AutosaveRegistro | null;
  abrirCarteira: (
    arquivo: ArquivoAberto | { carteira: CarteiraSchema; nome: string; handle?: null; avisos?: string[] }
  ) => void;
  /** Avisos de integridade encontrados ao abrir o arquivo. */
  avisosCarregamento: string[];
  limparAvisos: () => void;
  restaurarAutosave: () => Promise<void>;
  createNewCarteira: () => void;
  fecharCarteira: () => void;
  salvar: () => Promise<'salvo' | 'baixado' | 'cancelado'>;
  salvarComo: () => Promise<'salvo' | 'baixado' | 'cancelado'>;
  esquecerDadosLocais: () => Promise<void>;

  // Desfazer
  podeDesfazer: boolean;
  podeRefazer: boolean;
  desfazer: () => void;
  refazer: () => void;

  // Cadastros
  addCorretora: (nome: string) => string;
  updateCorretora: (id: string, nome: string) => void;
  removeCorretora: (id: string) => void;
  addClasseAtivo: (classe: Omit<ClasseAtivo, 'id'>) => string;
  updateClasseAtivo: (id: string, updates: Partial<Omit<ClasseAtivo, 'id'>>) => void;
  removeClasseAtivo: (id: string) => void;
  addAtivo: (ativo: Omit<Ativo, 'id'>) => string;
  updateAtivo: (id: string, updates: Partial<Omit<Ativo, 'id'>>) => void;
  removeAtivo: (id: string) => void;

  // Posições
  upsertPosicao: (posicao: Posicao) => void;
  updatePosicao: (ativo_id: string, corretora_id: string, updates: Partial<Posicao>) => void;
  removePosicao: (ativo_id: string, corretora_id: string) => void;
  updatePrecoCache: (ativo_id: string, preco: number, grupo?: string) => void;

  // Histórico
  consolidarMes: (usdBrlRate: number | null) => void;
  consolidarDia: (usdBrlRate: number | null) => void;

  // Lançamentos
  addTransacao: (t: NovaTransacao) => void;
  estornarTransacao: (id: string) => void;
  addProvento: (p: Omit<Provento, 'id'>) => void;
  removeProvento: (id: string) => void;
  substituirCarteira: (c: CarteiraSchema) => void;
}

const CarteiraContext = createContext<CarteiraContextType | null>(null);

const ATRASO_AUTOSAVE_MS = 600;

function focoEmCampoDeTexto(): boolean {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el as HTMLElement).isContentEditable;
}

export function CarteiraProvider({ children }: { children: ReactNode }) {
  const { preferencias } = useConfig();
  const [state, dispatch] = useReducer(carteiraReducer, initialState);
  const [handle, setHandle] = useState<FileSystemFileHandle | null>(null);
  const [nomeArquivo, setNomeArquivo] = useState<string | null>(null);
  const [autosaveDisponivel, setAutosaveDisponivel] = useState<AutosaveRegistro | null>(null);
  const [avisosCarregamento, setAvisosCarregamento] = useState<string[]>([]);
  // Chave do último estado gravado no navegador (revisão, revisão salva e nome do arquivo).
  const [chaveGravada, setChaveGravada] = useState<string | null>(null);
  const [erroAutosave, setErroAutosave] = useState(false);

  const { carteira, revision, savedRevision } = state;
  const temAlteracoesNaoSalvas = carteira !== null && revision !== savedRevision;
  const chaveAtual = `${revision}|${savedRevision}|${nomeArquivo ?? ''}`;
  const statusAutosave: StatusAutosave = !preferencias.autosave
    ? 'desativado'
    : erroAutosave
      ? 'erro'
      : carteira === null || chaveGravada === chaveAtual
        ? 'salvo'
        : 'pendente';

  // Procura dados salvos automaticamente ao iniciar.
  useEffect(() => {
    if (!preferencias.autosave) return;
    lerAutosave()
      .then((registro) => setAutosaveDisponivel(registro ?? null))
      .catch(() => setAutosaveDisponivel(null));
    // Só na montagem.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Autosave com debounce.
  useEffect(() => {
    if (!preferencias.autosave || !carteira || chaveGravada === chaveAtual) return;
    const timer = setTimeout(() => {
      const registro: AutosaveRegistro = {
        carteira,
        salvoEm: new Date().toISOString(),
        naoExportado: revision !== savedRevision,
        nomeArquivo: nomeArquivo ?? undefined,
      };
      gravarAutosave(registro)
        .then(() => {
          setChaveGravada(chaveAtual);
          setErroAutosave(false);
        })
        .catch(() => setErroAutosave(true));
    }, ATRASO_AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [carteira, revision, savedRevision, nomeArquivo, preferencias.autosave, chaveGravada, chaveAtual]);

  // Aviso ao fechar a aba quando há risco real de perder dados.
  useEffect(() => {
    const protegidoPeloAutosave = preferencias.autosave && statusAutosave === 'salvo';
    if (!temAlteracoesNaoSalvas || protegidoPeloAutosave) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [temAlteracoesNaoSalvas, preferencias.autosave, statusAutosave]);

  // Atalhos: Ctrl+Z desfaz, Ctrl+Shift+Z / Ctrl+Y refaz, Ctrl+S salva.
  const salvarRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || !carteira) return;
      const tecla = e.key.toLowerCase();
      if (tecla === 's') {
        e.preventDefault();
        salvarRef.current();
        return;
      }
      if (focoEmCampoDeTexto()) return;
      if (tecla === 'z' && !e.shiftKey) {
        e.preventDefault();
        dispatch({ type: 'UNDO' });
      } else if ((tecla === 'z' && e.shiftKey) || tecla === 'y') {
        e.preventDefault();
        dispatch({ type: 'REDO' });
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [carteira]);

  const abrirCarteira = useCallback<CarteiraContextType['abrirCarteira']>((arquivo) => {
    dispatch({ type: 'LOAD_CARTEIRA', payload: arquivo.carteira });
    setAvisosCarregamento(arquivo.avisos ?? []);
    setHandle(arquivo.handle ?? null);
    setNomeArquivo(arquivo.nome);
    void gravarHandleArquivo(arquivo.handle ?? null);
  }, []);

  const restaurarAutosave = useCallback(async () => {
    const registro = autosaveDisponivel ?? (await lerAutosave());
    if (!registro) return;
    setChaveGravada(null);
    dispatch({ type: 'LOAD_CARTEIRA', payload: registro.carteira, saved: !registro.naoExportado });
    setNomeArquivo(registro.nomeArquivo ?? null);
    setHandle((await lerHandleArquivo()) ?? null);
  }, [autosaveDisponivel]);

  const limparAvisos = useCallback(() => setAvisosCarregamento([]), []);

  const createNewCarteira = useCallback(() => {
    dispatch({ type: 'NEW_CARTEIRA' });
    setAvisosCarregamento([]);
    setHandle(null);
    setNomeArquivo(null);
    void gravarHandleArquivo(null);
  }, []);

  const fecharCarteira = useCallback(() => {
    dispatch({ type: 'CLOSE_CARTEIRA' });
    setHandle(null);
    setNomeArquivo(null);
    lerAutosave()
      .then((r) => setAutosaveDisponivel(r ?? null))
      .catch(() => setAutosaveDisponivel(null));
  }, []);

  const marcarSalvo = useCallback(() => {
    dispatch({ type: 'MARK_SAVED', revision });
  }, [revision]);

  const salvarComo = useCallback(async (): Promise<'salvo' | 'baixado' | 'cancelado'> => {
    if (!carteira) return 'cancelado';
    if (suportaFileSystemAccess()) {
      const novoHandle = await salvarComoArquivo(carteira, nomeArquivo ?? NOME_ARQUIVO_PADRAO);
      if (!novoHandle) return 'cancelado';
      setHandle(novoHandle);
      setNomeArquivo(novoHandle.name);
      void gravarHandleArquivo(novoHandle);
      marcarSalvo();
      return 'salvo';
    }
    baixarCarteira(carteira, nomeArquivo ?? NOME_ARQUIVO_PADRAO);
    marcarSalvo();
    return 'baixado';
  }, [carteira, nomeArquivo, marcarSalvo]);

  const salvar = useCallback(async (): Promise<'salvo' | 'baixado' | 'cancelado'> => {
    if (!carteira) return 'cancelado';
    if (handle) {
      try {
        if (await salvarNoArquivo(handle, carteira)) {
          marcarSalvo();
          return 'salvo';
        }
      } catch {
        // Arquivo movido/removido ou permissão revogada: cai no "Salvar como".
      }
    }
    return salvarComo();
  }, [carteira, handle, marcarSalvo, salvarComo]);

  useEffect(() => {
    salvarRef.current = () => void salvar();
  }, [salvar]);

  const esquecerDadosLocais = useCallback(async () => {
    await limparDadosLocais();
    // Não regrava agora: a carteira aberta volta a ser salva na próxima alteração.
    setAutosaveDisponivel(null);
  }, []);

  const d = useCallback((action: CarteiraAction) => dispatch(action), []);

  const acoes = useMemo(
    () => ({
      desfazer: () => d({ type: 'UNDO' }),
      refazer: () => d({ type: 'REDO' }),
      addCorretora: (nome: string) => {
        const id = gerarId();
        d({ type: 'ADD_CORRETORA', payload: { id, nome } });
        return id;
      },
      updateCorretora: (id: string, nome: string) => d({ type: 'UPDATE_CORRETORA', payload: { id, nome } }),
      removeCorretora: (id: string) => d({ type: 'REMOVE_CORRETORA', payload: id }),
      addClasseAtivo: (classe: Omit<ClasseAtivo, 'id'>) => {
        const id = gerarId();
        d({ type: 'ADD_CLASSE_ATIVO', payload: { ...classe, id } });
        return id;
      },
      updateClasseAtivo: (id: string, updates: Partial<Omit<ClasseAtivo, 'id'>>) =>
        d({ type: 'UPDATE_CLASSE_ATIVO', payload: { id, updates } }),
      removeClasseAtivo: (id: string) => d({ type: 'REMOVE_CLASSE_ATIVO', payload: id }),
      addAtivo: (ativo: Omit<Ativo, 'id'>) => {
        const id = gerarId();
        d({ type: 'ADD_ATIVO', payload: { ...ativo, id } });
        return id;
      },
      updateAtivo: (id: string, updates: Partial<Omit<Ativo, 'id'>>) =>
        d({ type: 'UPDATE_ATIVO', payload: { id, updates } }),
      removeAtivo: (id: string) => d({ type: 'REMOVE_ATIVO', payload: id }),
      upsertPosicao: (posicao: Posicao) => d({ type: 'UPSERT_POSICAO', payload: posicao }),
      updatePosicao: (ativo_id: string, corretora_id: string, updates: Partial<Posicao>) =>
        d({ type: 'UPDATE_POSICAO', payload: { ativo_id, corretora_id, updates } }),
      removePosicao: (ativo_id: string, corretora_id: string) =>
        d({ type: 'REMOVE_POSICAO', payload: { ativo_id, corretora_id } }),
      updatePrecoCache: (ativo_id: string, preco: number, grupo?: string) =>
        d({
          type: 'UPDATE_PRECO_CACHE',
          payload: { ativo_id, preco, atualizadoEm: new Date().toISOString() },
          group: grupo ?? `preco-${gerarId()}`,
        }),
      consolidarMes: (usdBrlRate: number | null) =>
        d({ type: 'CONSOLIDAR', payload: { periodo: 'mes', chave: getCurrentAnoMes(), usdBrlRate } }),
      consolidarDia: (usdBrlRate: number | null) =>
        d({ type: 'CONSOLIDAR', payload: { periodo: 'dia', chave: getCurrentData(), usdBrlRate } }),
      addProvento: (p: Omit<Provento, 'id'>) => d({ type: 'ADD_PROVENTO', payload: { ...p, id: gerarId() } }),
      removeProvento: (id: string) => d({ type: 'REMOVE_PROVENTO', payload: id }),
      substituirCarteira: (c: CarteiraSchema) => d({ type: 'REPLACE_CARTEIRA', payload: c }),
    }),
    [d]
  );

  // Validam contra o estado atual e lançam erro legível antes do dispatch.
  const addTransacao = useCallback(
    (t: NovaTransacao) => {
      if (!carteira) return;
      simularTransacao(carteira, t);
      dispatch({ type: 'ADD_TRANSACAO', payload: { transacao: t, id: gerarId() } });
    },
    [carteira]
  );

  const estornar = useCallback(
    (id: string) => {
      if (!carteira) return;
      estornarTransacao(carteira, id);
      dispatch({ type: 'ESTORNAR_TRANSACAO', payload: id });
    },
    [carteira]
  );

  const value: CarteiraContextType = useMemo(
    () => ({
      carteira,
      nomeArquivo,
      temAlteracoesNaoSalvas,
      statusAutosave,
      autosaveDisponivel,
      abrirCarteira,
      avisosCarregamento,
      limparAvisos,
      restaurarAutosave,
      createNewCarteira,
      fecharCarteira,
      salvar,
      salvarComo,
      esquecerDadosLocais,
      podeDesfazer: podeDesfazer(state),
      podeRefazer: podeRefazer(state),
      ...acoes,
      addTransacao,
      estornarTransacao: estornar,
    }),
    [
      carteira,
      nomeArquivo,
      temAlteracoesNaoSalvas,
      statusAutosave,
      autosaveDisponivel,
      abrirCarteira,
      avisosCarregamento,
      limparAvisos,
      restaurarAutosave,
      createNewCarteira,
      fecharCarteira,
      salvar,
      salvarComo,
      esquecerDadosLocais,
      state,
      acoes,
      addTransacao,
      estornar,
    ]
  );

  return <CarteiraContext.Provider value={value}>{children}</CarteiraContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCarteira(): CarteiraContextType {
  const ctx = useContext(CarteiraContext);
  if (!ctx) throw new Error('useCarteira deve ser usado dentro de CarteiraProvider');
  return ctx;
}
