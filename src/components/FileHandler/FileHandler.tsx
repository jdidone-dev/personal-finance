import { useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { abrirComSeletorNativo, lerArquivoCarteira, suportaFileSystemAccess } from '../../utils/fileHandler';
import { formatDataHora } from '../../utils/format';
import { useCarteira } from '../../context/CarteiraContext';
import { Button } from '../UI/Button';
import { IconeGrafico, IconeMais, IconeUpload } from '../UI/Icones';

export function FileHandler() {
  const { abrirCarteira, createNewCarteira, autosaveDisponivel, restaurarAutosave, esquecerDadosLocais } =
    useCarteira();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [arrastando, setArrastando] = useState(false);

  async function processar(fn: () => Promise<void>) {
    setError(null);
    setLoading(true);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao processar arquivo.');
    } finally {
      setLoading(false);
    }
  }

  async function abrir() {
    if (suportaFileSystemAccess()) {
      await processar(async () => {
        const aberto = await abrirComSeletorNativo();
        if (aberto) abrirCarteira(aberto);
      });
    } else {
      inputRef.current?.click();
    }
  }

  async function abrirArquivo(file: File) {
    await processar(async () => {
      const resultado = await lerArquivoCarteira(file);
      abrirCarteira({ ...resultado, nome: file.name, handle: null });
    });
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) void abrirArquivo(file);
    e.target.value = '';
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setArrastando(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void abrirArquivo(file);
  }

  const resumoAutosave = autosaveDisponivel
    ? `${autosaveDisponivel.carteira.posicoes.length} posições • salvo em ${formatDataHora(autosaveDisponivel.salvoEm)}`
    : '';

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center bg-surface-0 p-6"
      onDragOver={(e) => {
        e.preventDefault();
        setArrastando(true);
      }}
      onDragLeave={() => setArrastando(false)}
      onDrop={handleDrop}
    >
      <main className="w-full max-w-md space-y-8">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-sky-600/20 border border-sky-500/30 mb-2">
            <IconeGrafico className="w-8 h-8 text-sky-400" />
          </div>
          <h1 className="text-2xl font-bold text-slate-100">Gestão de Investimentos</h1>
          <p className="text-sm text-slate-400">
            Consolidação de carteira no navegador — seus dados ficam no seu dispositivo.
          </p>
        </div>

        <div className="space-y-3">
          {autosaveDisponivel && (
            <section className="bg-surface-1 rounded-xl border border-emerald-700/40 p-5 space-y-3">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-slate-200">Continuar de onde parou</h2>
                <p className="text-xs text-slate-500">
                  {autosaveDisponivel.nomeArquivo ? `${autosaveDisponivel.nomeArquivo} • ` : ''}
                  {resumoAutosave}
                  {autosaveDisponivel.naoExportado && (
                    <span className="block text-amber-400/90 mt-1">
                      Contém alterações que ainda não foram salvas em arquivo.
                    </span>
                  )}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="primary"
                  className="flex-1 justify-center"
                  onClick={() => void processar(restaurarAutosave)}
                >
                  Restaurar carteira
                </Button>
                <Button
                  variant="ghost"
                  title="Apaga a cópia salva neste navegador"
                  onClick={() => {
                    if (
                      !autosaveDisponivel.naoExportado ||
                      window.confirm('A cópia local tem alterações não salvas em arquivo. Descartar mesmo assim?')
                    ) {
                      void esquecerDadosLocais();
                    }
                  }}
                >
                  Descartar
                </Button>
              </div>
            </section>
          )}

          <section
            className={`bg-surface-1 rounded-xl border p-5 space-y-3 transition-colors ${
              arrastando ? 'border-sky-500 bg-sky-950/30' : 'border-slate-700/50'
            }`}
          >
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-slate-200">Abrir carteira existente</h2>
              <p className="text-xs text-slate-500">
                Selecione ou arraste seu arquivo <code className="text-sky-400">carteira_investimentos.json</code>.
                {suportaFileSystemAccess() && ' As alterações poderão ser salvas no mesmo arquivo.'}
              </p>
            </div>
            <Button variant="primary" className="w-full justify-center" loading={loading} onClick={() => void abrir()}>
              <IconeUpload className="w-4 h-4" />
              Abrir arquivo de carteira (.json)
            </Button>
            <input
              ref={inputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleFileChange}
              aria-label="Arquivo de carteira"
            />
            {error && (
              <div
                role="alert"
                className="rounded-lg bg-rose-950/60 border border-rose-800/50 px-4 py-3 text-xs text-rose-300"
              >
                {error}
              </div>
            )}
          </section>

          <div className="flex items-center gap-3 text-slate-600">
            <div className="flex-1 h-px bg-slate-800" />
            <span className="text-xs uppercase tracking-wider">ou</span>
            <div className="flex-1 h-px bg-slate-800" />
          </div>

          <section className="bg-surface-1 rounded-xl border border-slate-700/50 p-5 space-y-3">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-slate-200">Iniciar nova carteira</h2>
              <p className="text-xs text-slate-500">
                Comece do zero. Você pode importar a planilha de posição da B3 depois.
              </p>
            </div>
            <Button variant="secondary" className="w-full justify-center" onClick={createNewCarteira}>
              <IconeMais className="w-4 h-4" />
              Iniciar nova carteira do zero
            </Button>
          </section>
        </div>

        <p className="text-center text-xs text-slate-600">
          Seus dados não saem do navegador. Apenas os códigos dos ativos são enviados aos serviços de cotação (BRAPI,
          Finnhub, CoinGecko) quando você pede para atualizar preços.
        </p>
      </main>
    </div>
  );
}
