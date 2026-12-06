# Resultado — depois da F11

Data: 2026-12-05 · Cliente: TypeScript 6 / React 19 / React Router 8 / Vite 8 · Node 24 · npm 11 · bancos e valores sintéticos.

## Contagens comparáveis

| Medida                                   | Antes                                      | Depois                                                     |
| ---------------------------------------- | ------------------------------------------ | ---------------------------------------------------------- |
| Destinos globais                         | 15 em 5 grupos                             | 6 (5 de rotina + Configurações no avatar)                  |
| Itens na lateral/barra inferior          | 15                                         | 5                                                          |
| Passos no celular até uma área de rotina | 3 (abrir gaveta, expandir grupo, escolher) | 1 (tocar na barra inferior)                                |
| Passos até Configurações                 | 1 item no grupo final                      | até 2 (avatar → Configurações)                             |
| Páginas de administração                 | 5 URLs separadas                           | índice `/settings` com 5 seções + URLs antigas preservadas |
| Selo de atualização                      | badge mínimo só no Início                  | `DataFreshnessBadge` no Início e em Contas e cartões       |

Os valores financeiros do recorte sintético foram preservados: Início `R$ 12.627,90` / `R$ 16.200,00` / `R$ 3.572,10`; Contas `R$ 6.682,10`; Cartões `R$ 1.070,00`; fatura aberta `R$ 220,00`; Investimentos `R$ 1.500,00` / `R$ 12,50` / `R$ 50,00`; Patrimônio `R$ 266.682,10` / `R$ 13.070,00` / `R$ 253.612,10`.

## Comandos e resultados

| Comando                                                                                                                                               | Resultado                                                                                                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `cd client && npm run verify`                                                                                                                         | Passou: typecheck, lint (0 erros; 3 avisos de fast-refresh já existentes), 647 testes unitários, build e `openapi:check`. |
| `cd client && npm run format:check`                                                                                                                   | Passou: todos os arquivos no estilo Prettier.                                                                             |
| `cd client && npx playwright test navigation.spec.ts month-navigation.spec.ts integration-onboarding.spec.ts a11y-app.spec.ts responsive-app.spec.ts` | 117 testes passaram.                                                                                                      |
| `cd client && npx playwright test`                                                                                                                    | 242 testes E2E passaram.                                                                                                  |
| `cd client && npm run screenshots`                                                                                                                    | 347 capturas passaram e atualizaram `client/screenshots-output/` (inclui `10-navigation-bottom-bar--390-light/dark.png`). |
| `cd server && ./mvnw verify`                                                                                                                          | `EXIT:0`; 306 testes unitários e 570 testes de integração, 0 falhas, 0 erros, 1 ignorado.                                 |

Observação: o `openapi:lint` mantém um aviso pré-existente de caminhos ambíguos em `/transactions/{id}/category-history` e `/transactions/category-batches/{id}`; nenhum contrato foi alterado por esta feature.

## Critérios de sucesso

- **SC-001** — Os cinco destinos de rotina abrem em uma ação na lateral e na barra inferior; Configurações abre em até duas ações pelo avatar em 320, 360, 375, 390, 767, 768, 1280 e 1440 px (coberto por `navigation.spec.ts`, `responsive-app.spec.ts` e teste de teclado em `a11y-app.spec.ts`).
- **SC-002** — A matriz de rotas do contrato resolve para o destino correto (teste de tabela em `router.test.tsx` e `navigation.spec.ts`), incluindo `/cards?month=2026-11` → `/accounts?month=2026-11#cartoes`, favoritos de abas e recarga/Voltar em `month-navigation.spec.ts`.
- **SC-003** — O selo deriva ação > atraso > parcial/pendente/erro > atualização, com idade exata e desempate por ID; coberto por `DataFreshnessBadge.test.tsx`, `Dashboard.test.tsx` e `financial-regression.spec.ts`.
- **SC-004** — Os seis rótulos aparecem nos contextos de transferências, recorrências, faturas, dados compartilhados, conta da corretora e opções avançadas da conta. Percursos de teclado, axe e temas claro/escuro passam em `a11y-app.spec.ts`, `a11y.spec.ts` e `responsive-app.spec.ts`, inclusive com máscara.

## Capturas

As capturas atualizadas estão em `client/screenshots-output/` com manifesto e variantes de tema/largura. Superfícies afetadas: `10-dashboard`, `10-navigation-bottom-bar`, `10-navigation-avatar`, `11-accounts`, `12-account-*`, `13-account-*`, `26-investments*`, `27-wealth*`, `24-categories`, `25-reconciliation`, `30-settings-index` e `31-account-settings`. Todas usam o banco fictício de `client/screenshots/db.ts`, sem nomes, saldos ou credenciais reais.

## Checklist de review

Aplicado o checklist de `docs/review-checklist.md` para frontend, performance, segurança e privacidade:

- sem endpoint, migration ou dependência nova; `openapi:check` passa;
- consultas continuam em `lib/query-keys`, sem consulta por linha;
- valores monetários seguem `lib/format` e os totais autoritativos do servidor;
- nenhum segredo, código de conexão, token ou valor financeiro foi adicionado a URL, storage, log ou evidência;
- estados vazio, erro, carregamento e dados manuais permanecem explícitos;
- foco, teclado, axe, 44 px, 320–1440 px e temas claro/escuro cobertos por E2E.

Falhas conhecidas: nenhuma funcional; restam apenas os avisos de lint de fast-refresh e o aviso de caminhos ambíguos do OpenAPI, ambos anteriores à F11.
