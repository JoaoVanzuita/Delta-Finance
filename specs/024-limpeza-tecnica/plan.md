# Plano de implementação — Limpeza técnica

**F18 · 024-limpeza-tecnica · 08/12/2026** · [Especificação](spec.md) · [Pesquisa](research.md) · [Modelo](data-model.md) · [Contrato](contracts/api.md) · [Validação](quickstart.md) · [Tarefas](tasks.md)

## Resumo

A entrega fecha a fase 5 do plano técnico em cinco incrementos independentes: aposentar as nove rotinas de manutenção históricas depois de comprovar a execução de cada uma e, quando faltar, convertê-la em migração idempotente; fundir `integrations` e `connections` no módulo `banking`; impedir duas conexões da mesma instituição no mesmo titular; apagar as telas antigas de reconciliação e de lista de faturas preservando os endereços legados; e alinhar documentação e contrato. Fora a recusa da segunda conexão do mesmo banco, nada visível muda, e nenhum valor financeiro se altera. É uma entrega de subtração: o ganho é a contagem de rotinas, adaptadores e telas igual a zero, com a suíte inteira verde.

## Contexto técnico

| Área | Decisão |
| --- | --- |
| Plataforma | Monólito modular Spring Boot e Java 25, PostgreSQL 16, JPA e Flyway. Cliente React 19, TypeScript, Vite e TanStack Query. Instalação privada por Docker Compose, desktop e mobile. |
| Domínio e serviços | `maintenance` desaparece por completo, junto dos nove serviços de backfill/reparo em `categories`, `transactions` e `invoices`. `integrations` e `connections` passam a um módulo `banking` com `credentials`, `connections`, `sync` e `quality`; as classes adaptadoras intermediárias desaparecem, as portas declaradas em `accounts` permanecem para evitar ciclo. `connections/application/ConnectionService` ganha a verificação de instituição duplicada. Nenhuma regra de projeção de gastos, fatura, orçamento, recorrência ou investimento muda. |
| Dinheiro e tempo | Nenhum cálculo financeiro é tocado. Money, BigDecimal e Clock permanecem como estão; a entrega não soma, não converte e não reclassifica valores. |
| Contrato | `specs/001-finance/contracts/openapi.yaml` perde as quatro operações marcadas obsoletas na F21 e ganha o código de erro `CONNECTION_DUPLICATE_INSTITUTION` (422). Nenhuma rota nova. Tipos regenerados em `client/src/lib/api/schema.d.ts`; `npm run openapi:check` sem diff. |
| Persistência | Uma migração aditiva: `V040__sync_run_quota_estimate.sql` (`sync_run.quota_estimate integer not null default 0`). Migrações de reparo, quando necessárias, entram como `V041+` em Java Flyway, idempotentes por predicado. Nenhuma tabela, coluna ou dado existente é removido nesta entrega. |
| Verificação | `./mvnw verify` (Spotless, SpotBugs, ArchUnit, Testcontainers), `npm run verify`, Vitest, Playwright, axe e `npm run openapi:check`. Baseline das falhas conhecidas mantido. [Roteiro de validação](quickstart.md) |
| Risco principal | A fusão de módulos pode regredir a sincronização. Mitigação: fusão por último entre os incrementos de backend, sem mudar endpoints, com as suítes de sincronização, contrato Pluggy e qualidade verdes em cada passo. |

## Constitution Check

Revisão pré-pesquisa e pós-desenho segundo a [constituição](../../.specify/memory/constitution.md). O desenho atende aos princípios aplicáveis sem exigir emenda. Nenhuma exceção temporária é solicitada; se alguma rotina de manutenção precisar permanecer (FR-004), a exceção é registrada no ADR com prazo, conforme a governança.

| Princípios | Aplicação e prova prevista |
| --- | --- |
| I, II, XI | A entrega não altera cálculo, sinal, moeda nem período. Nenhuma rotina convertida em migração pode mudar classificação financeira: a migração reproduz o reparo existente e nada mais. As invariantes de SC-005 são conferidas por saldo de conta, total de fatura, patrimônio, proventos e totais de Início, Orçamento e Transações. |
| III | A verificação de instituição duplicada é escopada por titular vindo da sessão. Duas conexões de titulares diferentes com o mesmo banco continuam permitidas, e recurso alheio responde 404 indistinguível. |
| IV | A instituição do item continua cifrada em `institution_name_enc` com AAD por registro. A comparação é feita em memória, depois de decifrar, dentro do limite de conexões do usuário. Nenhum HMAC novo de instituição, nenhum texto claro em log e nenhum identificador de item em diagnóstico de cotas. |
| V | `banking` segue `api`/`application`/`domain`/`infrastructure`; controllers continuam sem repositório e sem `@Transactional`. `ModuleBoundaryTest` é atualizado na mesma entrega, sem nova exceção. |
| VI | A única migração nova é aditiva e coberta por `MigrationIT`, funcionando em banco vazio e já migrado. Migrações de reparo são idempotentes por predicado. Nada é apagado fisicamente nesta entrega. |
| VII | Contrato primeiro: as quatro operações obsoletas saem e o código de erro novo entra antes do código. `ProblemDetail` com código estável, sem payload do provedor nem credencial. |
| VIII, IX | A fusão reaproveita fila, scheduler, retries e idempotência existentes; é movimentação de pacote, não reescrita. A regra de um banco por titular usa a validação de item já existente e preserva a reconexão por troca de itemId. |
| X | Recusar a segunda conexão é automação explicável: mensagem com o banco e o motivo, caminho correto indicado, sem alterar nada do que já está conectado. Aposentar rotinas remove automação já concluída, com registro auditável por base. |
| XIII, XIV, XV | Testes antes de remoção em cada incremento; `SyncRun.quotaEstimate` é diagnóstico não sensível; ADR da aposentadoria e atualização de `features.md`, `screens.md`, `operations.md` e README na mesma entrega. |
| XII | Nenhuma tela nova; a remoção de telas antigas não muda a navegação de seis destinos nem a barra inferior. O erro de conexão duplicada é apresentado com o texto da API e sem jargão. |

## Estrutura e sequência de entrega

A ordem segue o risco crescente e a dependência técnica: primeiro a evidência que autoriza apagar, depois o que só remove código de frontend, depois a regra nova de conexão, depois a fusão de módulos e, por último, contrato e documentação consolidados.

1. **Linha de base e evidência.** Registrar em [evidence/baseline.md](evidence/baseline.md) a contagem atual de classes em `maintenance`, de adaptadores entre `integrations` e `connections`, de telas antigas e de operações obsoletas no contrato, além dos números que precisam permanecer iguais. Levantar, por ambiente, a execução não simulada de cada uma das nove rotinas.
2. **US1 — Rotinas aposentadas.** Publicar `docs/adr/0025-manutencao-historica-aposentada.md` com data, versão e resultado por rotina e por base. Para cada rotina sem evidência, criar migração Java idempotente `V041+`. Remover `maintenance/` inteiro, os nove serviços associados, as propriedades e a seção de manutenção histórica de `docs/operations.md`.
3. **US3 — Telas antigas removidas.** Apagar `features/reconciliation/pages/ReconciliationPage.tsx`, `features/invoices/pages/InvoicesPage.tsx`, seus testes e as exportações em `app/lazy-pages.ts`; manter `app/legacy-redirects.tsx` e as rotas de redirecionamento intactas. Registrar a decisão sobre `TimeSeriesChart` e `CategoryChart`.
4. **US2 — Um banco por titular.** Adicionar `ErrorCode.CONNECTION_DUPLICATE_INSTITUTION` e a verificação em `ConnectionService.add` e na troca de itemId, com teste de integração cobrindo concorrência, item indisponível, instituição desconhecida e dois titulares. Migração `V040` e registro de cotas estimadas por sincronização.
5. **US4 — Módulo `banking`.** Mover `integrations` e `connections` para `banking/{credentials,connections,sync,quality}`, dissolver as classes adaptadoras e os dois eventos internos em chamadas diretas — mantendo as portas declaradas em `accounts`, para não criar ciclo —, atualizar `ModuleBoundaryTest` e remover do contrato as quatro operações obsoletas.
6. **US5 — Documentação.** Atualizar `docs/features.md`, `docs/screens.md`, `docs/operations.md`, README (Funcionalidades) e o mapa telas ↔ funcionalidades para os seis destinos.

Cada incremento é um commit próprio e precisa passar nos gates sozinho. A ordem pode ser alterada apenas entre US3 e US2; US4 fecha depois dos demais incrementos de backend, e a remoção de operações obsoletas acompanha US4 para não deixar contrato e cliente em desacordo.

## Project Structure

### Documentation (this feature)

```text
specs/024-limpeza-tecnica/
├── plan.md
├── spec.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── api.md
├── checklists/
│   └── requirements.md
├── evidence/
│   ├── baseline.md
│   └── verification.md
└── tasks.md
```

### Source Code (repository root)

```text
server/src/main/java/com/deltafinance/
├── banking/                              # novo módulo, absorve integrations e connections
│   ├── api/                              # IntegrationController, ConnectionController, SyncController
│   ├── application/                      # credenciais, conexões, sincronização, qualidade
│   ├── domain/                           # PluggyIntegration, PluggyConnection, SyncRun, SyncJob
│   └── infrastructure/                   # PluggyAuthClient, PluggyDataClient, ApiKeyCache, limiter
├── shared/errors/                        # ErrorCode.CONNECTION_DUPLICATE_INSTITUTION
├── maintenance/                          # removido por inteiro
├── categories/application/               # CategoryConsolidationService, InvestmentCategoryRenameService removidos
├── transactions/application/             # backfills de categoria e dedup removidos
└── invoices/application/                 # reparos de pagamento/câmbio/pendentes removidos

server/src/main/resources/db/migration/
├── V040__sync_run_quota_estimate.sql     # aditiva
└── V041+__*.sql                          # só onde o Java Flyway de reparo for necessário

server/src/test/java/com/deltafinance/
├── architecture/ModuleBoundaryTest.java  # módulos atualizados para banking
├── integration/TransferCategoryIT.java   # deixa de depender do serviço de backfill
└── unit/banking/                         # testes movidos de unit/integrations e unit/connections

client/src/
├── app/
│   ├── router.tsx                        # mantém apenas redirecionamentos legados
│   ├── lazy-pages.ts                     # sem ReconciliationPage nem InvoicesPage
│   └── legacy-redirects.tsx              # preservado
├── features/reconciliation/              # removido, menos o teste de redirecionamento
├── features/invoices/                    # InvoicesPage removida; demais blocos preservados
└── lib/api/schema.d.ts                   # regenerado

docs/
├── adr/0025-manutencao-historica-aposentada.md
├── operations.md                         # sem seção de manutenção histórica
├── features.md, screens.md, README.md
```

**Structure Decision**: repositório único com backend e cliente separados. A entrega cria um módulo (`banking`) por fusão de dois existentes e remove um (`maintenance`); a contagem final de módulos de negócio cai de dezesseis para quinze. Nenhum pacote novo fora de `banking` e nenhuma abstração nova é introduzida.
