# Personal Finance

Controle da carteira de investimentos que roda inteiramente no navegador (React + Vite + TypeScript). Os dados ficam
num arquivo JSON seu e, opcionalmente, numa cópia local no próprio navegador. Não há servidor nem conta.

## Funcionalidades

- **Posições por corretora**, em reais e em dólar, com cotação automática (BRAPI, Finnhub, CoinGecko) ou preço manual.
  Botão "Atualizar preços" para todos os ativos de uma vez.
- **Lançamentos** de compra, venda, aporte e resgate, com preço médio, câmbio médio (ativos dos EUA) e resultado
  realizado calculados automaticamente. O último lançamento de cada posição pode ser estornado.
- **Proventos** (dividendos, JCP, rendimentos, juros) com gráfico mensal.
- **Evolução patrimonial** diária ou mensal, total ou por corretora, e **rentabilidade ponderada pelo tempo**
  comparada com CDI e Ibovespa.
- **Alocação por classe** com metas e sugestão de onde fazer o próximo aporte.
- **Relatório de apoio ao IR**: bens e direitos em 31/12, vendas por mês com limites de isenção, proventos e
  exterior. Exporta CSV.
- **Importação da planilha de posição da B3** (Área do Investidor).
- **Salvamento automático** no navegador, salvar no mesmo arquivo (Chrome/Edge), desfazer/refazer (Ctrl+Z / Ctrl+Y),
  modo privacidade e instalação como aplicativo (PWA, funciona offline).

## Uso rápido

Requer Node.js 20 ou mais recente.

```bash
npm install
```

```bash
npm run dev
```

O app abre em `http://localhost:5173`. No Windows, `iniciar.bat` (ou `iniciar.ps1`) instala, gera o build e abre em
`http://localhost:3000`.

## Tokens das APIs de cotação

| Fonte      | Uso                | Token                                         |
| ---------- | ------------------ | --------------------------------------------- |
| BRAPI      | Ativos brasileiros | Opcional (sem token há limite de requisições) |
| Finnhub    | Ativos dos EUA     | Obrigatório (gratuito em finnhub.io)          |
| CoinGecko  | Criptomoedas       | Opcional (chave "demo")                       |
| AwesomeAPI | Câmbio USD/BRL     | Não usa                                       |

Informe os tokens em **⚙ Configurações**. Eles ficam só na memória da aba, ou no armazenamento do navegador se você
marcar "Lembrar neste navegador". **Nunca são embutidos no build**: o site publicado é público e qualquer variável
`VITE_*` acabaria no JavaScript. Para desenvolvimento local, é possível usar `.env.local` (veja `.env.example`); esses
valores só são lidos em `npm run dev`.

## Scripts

| Comando             | O que faz                                        |
| ------------------- | ------------------------------------------------ |
| `npm run dev`       | Servidor de desenvolvimento                      |
| `npm run build`     | Checagem de tipos e build de produção em `dist/` |
| `npm run preview`   | Serve o build localmente                         |
| `npm test`          | Testes (Vitest)                                  |
| `npm run lint`      | ESLint                                           |
| `npm run typecheck` | TypeScript sem gerar arquivos                    |
| `npm run format`    | Prettier                                         |
| `npm run check`     | Tipos, lint e testes                             |

A CI (`.github/workflows/ci.yml`) roda lint, tipos, testes e build em cada pull request. O deploy no GitHub Pages
(`deploy.yml`) roda os testes antes de publicar. Há também scripts para AWS S3 e Azure Storage em `deploy/`.

## Privacidade

- O arquivo da carteira e a planilha da B3 são lidos apenas no navegador.
- As únicas requisições externas são as cotações (só o ticker é enviado) e, sob demanda, CDI (Banco Central) e
  Ibovespa (BRAPI).
- `carteira_investimentos.json` está no `.gitignore`; não versione seus dados.

Detalhes técnicos em [ARCHITECTURE.md](ARCHITECTURE.md).
