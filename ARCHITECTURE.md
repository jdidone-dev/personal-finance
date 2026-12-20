# Arquitetura

Aplicação estática (SPA) sem backend. O estado da carteira vive num `useReducer` e é persistido em três lugares:
o arquivo JSON do usuário (fonte da verdade), uma cópia automática no IndexedDB e, opcionalmente, preferências e
tokens no `localStorage`.

## Diretórios

```
src/
├── main.tsx, App.tsx            # Providers (Config > Toast > Carteira); Dashboard carregado sob demanda
├── index.css                    # Tailwind + modo privacidade (.sensivel) + ações de linha
├── types/schema.ts              # Tipos do JSON (versão 1.2) e helpers (getMercado, getModoClasse…)
├── context/
│   ├── ConfigContext.tsx        # Preferências (autosave, privacidade) e tokens das APIs
│   ├── CarteiraContext.tsx      # Estado, autosave, arquivo, atalhos de teclado
│   └── carteiraReducer.ts       # Ações puras + desfazer/refazer (50 passos, agrupamento)
├── hooks/
│   ├── usePriceUpdater.ts       # Cotação individual e em lote (intervalo entre requisições, cancelável)
│   └── useExchangeRate.ts       # USD/BRL só quando há posições nos EUA
├── utils/                       # Funções puras, cobertas por testes (*.test.ts)
│   ├── validation.ts            # zod: validação, migração de versões antigas e integridade referencial
│   ├── calculations.ts          # Posições enriquecidas, resumo, alocação, séries históricas
│   ├── transactions.ts          # Compra/venda/aporte/resgate, preço e câmbio médios, estorno
│   ├── performance.ts           # Rentabilidade (Dietz modificado encadeado / TWR)
│   ├── benchmarks.ts            # CDI (BCB SGS 12) e Ibovespa (BRAPI)
│   ├── rebalance.ts             # Sugestão de aporte pelas metas
│   ├── ir.ts                    # Bens e direitos, apuração mensal, proventos
│   ├── b3Import.ts, planilha.ts # Leitura e aplicação da planilha de posição da B3
│   ├── priceService.ts          # BRAPI, Finnhub, CoinGecko
│   ├── storage.ts               # IndexedDB e localStorage
│   ├── fileHandler.ts           # File System Access API com fallback de download
│   ├── format.ts, dates.ts, csv.ts, cores.ts, id.ts, proventos.ts
└── components/
    ├── UI/                      # Button, Card, Modal (foco preso), Menu, Toast, Campo, Segmentado, ícones…
    ├── Charts/                  # Linhas, área empilhada, rosca, barras (Recharts)
    ├── FileHandler/             # Tela inicial: abrir, restaurar cópia local, nova carteira
    ├── Dashboard/               # Header, KPIs, evolução, alocação, posições, lançamentos, rentabilidade
    └── Modals/                  # Ativo, corretora, posição, lançamento, provento, cadastros, B3, IR, confirmação
```

## Modelo de dados (resumo)

```typescript
interface CarteiraSchema {
  versao_schema: '1.2';
  ultima_atualizacao: string;
  corretoras: { id; nome }[];
  classes_ativos: { id; nome; modo?: 'quantidade' | 'valor'; meta_percentual? }[];
  ativos: { id; ticker; nome; classe_id; atualizacao; mercado?: 'BR' | 'US'; fonte_cotacao?; codigo_cotacao? }[];
  posicoes: {
    ativo_id;
    corretora_id;
    quantidade;
    preco_medio;
    preco_atual_cache;
    preco_atualizado_em?;
    cotacao_media_usd_brl?;
  }[];
  historico_patrimonial: { ano_mes; corretora_id; valor_total /* BRL */; cotacao_usd_brl? }[];
  historico_diario: { data; corretora_id; valor_total /* BRL */; cotacao_usd_brl? }[];
  transacoes: {
    id;
    data;
    tipo;
    ativo_id;
    corretora_id;
    quantidade;
    preco;
    taxas;
    cotacao_usd_brl?;
    lucro_realizado?;
    lucro_realizado_brl?;
    posicao_anterior;
    observacao?;
  }[];
  proventos: { id; data; tipo; ativo_id; corretora_id; valor; cotacao_usd_brl? }[];
}
```

Convenções:

- **Mercado define a moeda** (BR = R$, US = US$), independentemente da fonte de cotação.
- **Classe por valor** (renda fixa, fundos, previdência): `quantidade = 1`, `preco_atual_cache` = saldo e
  `preco_medio` = valor aplicado. Em qualquer modo, `preco_medio = 0` significa custo desconhecido e a posição fica
  fora do cálculo de lucro.
- **Histórico sempre em BRL**: posições em dólar são convertidas pelo câmbio do dia do snapshot (registrado junto).
- **Transações guardam o estado anterior** da posição, o que permite estornar o último lançamento e reconstruir a
  posição em qualquer data (usado no relatório de IR).
- Arquivos de versões anteriores são migrados ao abrir; registros órfãos ou duplicados são descartados com aviso.

## Fluxo

```
Arquivo JSON ─► validarCarteira (zod + migração + integridade) ─► LOAD_CARTEIRA
                                                                     │
                     ┌───────────── carteiraReducer (puro, com desfazer) ─────────────┐
                     │                                                                 │
              Componentes (resumirCarteira em useMemo)        Autosave (IndexedDB, 600 ms)
                     │                                                                 │
              Ações do usuário ─► dispatch                     Salvar ─► mesmo arquivo ou download
```

## Decisões

| Tema             | Decisão                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------ |
| Tokens           | Secrets do deploy embutidos no build; um token informado em ⚙ Configurações tem prioridade |
| Persistência     | Autosave local + aviso de alterações não salvas; o arquivo continua sendo a fonte oficial  |
| Cotações em lote | Sequenciais com intervalo, num único passo de desfazer                                     |
| Rentabilidade    | Fluxos vêm dos lançamentos; ajustes manuais de posição aparecem como ganho/perda           |
| Gráficos         | Paleta categórica validada para daltonismo no fundo escuro; cor segue a entidade           |
| Bundle           | Recharts e React em chunks próprios; painel e leitor de Excel carregados sob demanda       |
| Offline          | Service worker (vite-plugin-pwa) guarda só os arquivos do app; cotações vão sempre à rede  |

## Testes

`npm test` roda os testes unitários das funções puras (cálculos, transações, validação/migração, reducer,
importação da B3, rentabilidade, IR, formatação). A interface foi verificada manualmente no navegador.

## Deploy

- **GitHub Pages**: `.github/workflows/deploy.yml` (push na `main`), com testes antes do build.
- **AWS S3** e **Azure Storage**: scripts em `deploy/`. `index.html`, `sw.js` e o manifesto são enviados sem cache
  para que o app instalado receba atualizações; os demais assets têm hash no nome e cache de 1 ano.
