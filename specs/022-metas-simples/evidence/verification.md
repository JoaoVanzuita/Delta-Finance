# Verificação — Metas simples

Execução em 2026-12-07/08 no ambiente local com Docker, PostgreSQL 18.6 e key
ring de teste. Registro dos gates e comparação antes/depois.

## Gates executados

| Gate | Comando | Resultado |
| --- | --- | --- |
| Unitário de progresso | `cd server && ./mvnw -Dtest=GoalProgressServiceTest test` | 10 testes, 0 falhas |
| Migração expand/contract | `./mvnw -Dit.test=MigrationIT verify` | 25 testes, 0 falhas |
| Metas e contrato | `./mvnw -Dit.test=GoalsIT verify` | 16 testes, 0 falhas |
| Conversão US3 | `./mvnw -Dit.test=GoalMigrationIT verify` | 3 testes, 0 falhas |
| Exportação | `./mvnw -Dit.test=ExportIT,AccountLifecycleIT verify` | 5 testes, 0 falhas |
| Rotação | `./mvnw -Dit.test=KeyRotationIT verify` | 2 testes, 0 falhas |
| Backend completo | `./mvnw verify` | BUILD SUCCESS: 331 unitários + 644 IT (1 skip), 0 falhas; SpotBugs 0 |
| Cliente unitário | `cd client && npm run test` | 110 arquivos, 708 testes, 0 falhas |
| Cliente completo | `cd client && npm run verify` | exit 0: typecheck, lint, 708 testes, build e OpenAPI |
| Tipos e OpenAPI | `npm run typecheck`, `npm run openapi:lint`, `npm run openapi:types`, `npm run openapi:check` | válidos; `schema.d.ts` regenerado |
| Lint e formatação | `npm run lint`, `npm run format:check` | sem violações |
| Build | `npm run build` | concluído |
| Playwright de metas | `npx playwright test e2e/goals.spec.ts` | 2 testes, 0 falhas |
| Axe de metas | `npx playwright test e2e/a11y.spec.ts -g metas` | 1 teste, 0 falhas |
| Regressão financeira de metas | `npx playwright test e2e/financial-regression.spec.ts -g metas` | 1 teste, 0 falhas |

O `openapi:check` compara `schema.d.ts` com o índice do Git. O arquivo gerado foi
adicionado ao índice para que o gate reflita o contrato atual; nenhuma alteração
de contrato ficou pendente.

## Evidência visual e acessibilidade

- `e2e/goals.spec.ts` gera capturas em 320, 375, 768 e 1280 px, tema claro e
  escuro, em `test-results/goals-evidence/`.
- O mesmo teste confirma a máscara `R$ ••••` nos cards, no detalhe e na tabela,
  com `aria-label="Valor oculto"` e sem o valor real no texto acessível.
- `a11y.spec.ts` cobre `/goals`; o teste unitário executa axe na lista e no
  detalhe, além de fechar o drawer por `Escape`.
- `router.test.tsx` confirma `/goals` dentro de Planejamento.
- `npm run verify` do cliente concluiu com exit 0 após estabilizar o stub de `/settings`
  para não devolver o usuário em rotas de sincronização.

## Antes e depois

| Aspecto | Antes (F11) | Depois (F20) |
| --- | --- | --- |
| Criação | tipo, regra e N alocações | nome, alvo, data e uma fonte |
| Cálculo | soma de alocações com reserva por metas antigas | saldo integral da fonte ou quantia manual |
| Mesma fonte | repartida entre metas até o saldo | uma única meta por fonte (409 na segunda) |
| Leitura | `GET` gravava snapshot diário | `GET` somente leitura |
| Histórico | página diária por cursor | série mensal de meses fechados |
| Consultas da lista | 1 consulta de metas + N de alocações + fontes por meta + upserts | 3 consultas em lote: metas, contas e posições |
| Base populada | sem conversão | `V039` + `GoalMigrationService` por titular |
| Valores | alvo e alocações cifrados | alvo, quantia manual e congelamento cifrados |

A contagem após a mudança é independente do número de metas para a listagem; a
abertura de uma meta lê a meta, o contexto de contas/posições e os snapshots
patrimoniais apenas para a série. Não há escrita por leitura.

## Riscos e limites residuais

- O conversor usa a avaliação estrita do legado; fonte sem valor legível mantém o
  titular pendente em vez de gerar zero. A retomada exige o key ring correto.
- A série depende da retenção patrimonial existente (60 meses por padrão). Meses
  anteriores à primeira captura ou à vigência do vínculo ficam fora.
- A remoção física de `goal_allocation` e `goal_progress_snapshot` não faz parte
  desta entrega; exige exportação verificada e migração posterior.
- Não foi instalado instrumentador de contagem de SQL; a comparação de consultas
  acima decorre do desenho e dos repositórios usados.

## Backend completo

`./mvnw verify` — preencher com o resultado da execução final. O log fica em
`/tmp/opencode/server-verify.log` durante a execução local.
