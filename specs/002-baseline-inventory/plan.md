# Implementation Plan: F00 — Baseline, Inventário e Guardrails

**Branch**: `chore/roadmap-f00-baseline` | **Date**: 2026-11-22 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/002-baseline-inventory/spec.md`

## Summary

A F00 é uma auditoria controlada do repositório existente. O plano produz um
pacote de baseline reproduzível — inventário de capacidades, fluxos críticos,
invariantes, baseline visual, baseline de QA/CI e guardrails — sem alterar
produto, arquitetura, contrato, banco, interface ou deployment.

A execução combina duas classes de evidência:

- **estática**, obtida por leitura de código, testes, migrations, OpenAPI, CI e
  documentação;
- **de execução**, obtida ao rodar as suítes e o harness de screenshots
  existentes, com resultados e limitações registrados.

A baseline reutiliza o harness determinístico de screenshots e as fixtures
sintéticas já existentes. Artefatos textuais e manifests sanitizados são
versionados na Feature; saídas brutas de teste, relatórios e a matriz completa de
imagens permanecem em diretórios ignorados ou são arquivadas fora do Git, com
hash e instrução de reprodução. Nenhuma funcionalidade de F01–F09 é
implementada.

## Technical Context

**Language/Version**: Documentação/auditoria, sem código de produto novo.
Toolchain verificada em 2026-11-22: Java 25.0.4.1 (Temurin), Maven 3.9.16,
Node.js 24.21.0, npm 11.19.0, Docker 29.9.2 e Playwright 1.63.0 com Chromium.

**Primary Dependencies**: Spring Boot 4.1.2, JUnit 5, Testcontainers 2.0.5,
ArchUnit 1.5.0, MockWebServer, PostgreSQL 18.6; React 19.3.0, TypeScript 6.0.3,
Vite 8.3.5, Tailwind CSS 4.3.3, Vitest 4.1.11, Testing Library, Playwright 1.63.0,
axe; Flyway e OpenAPI 3.1. Nenhuma dependência nova é necessária.

**Storage**: Nenhuma alteração de schema ou migration. PostgreSQL 18.6 é usado
apenas pelos testes de integração existentes. Artefatos da baseline ficam em
`specs/002-baseline-inventory/baseline/`; saídas brutas permanecem em
`server/target/`, `client/playwright-report/`, `client/test-results/` e
`client/screenshots-output/`.

**Testing**: executar e registrar os comandos existentes:
`cd server && ./mvnw verify`; `cd client && npm run verify`;
`cd client && npm run format:check`; `cd client && npm run test:e2e`;
`cd client && npm run screenshots`; `cd client && npm run openapi:check`;
`./deploy/scripts/check-version.sh`; e validação dos Compose.
Não criar testes de produto.

**Target Platform**: Linux (ambiente local verificado), GitHub Actions (CI) e
instalação self-hosted em Docker Compose. Chromium é o navegador de referência
para screenshots e E2E.

**Project Type**: Monorepo web com backend Spring Boot (`server/`) e SPA React
(`client/`), mais uma Feature de auditoria documental. Não há alteração de
runtime.

**Performance Goals**: não há meta de performance de produto. A baseline deve ser
reproduzível em uma sessão de auditoria e usar as configurações e timeouts
existentes; completude, rastreabilidade e determinismo são os critérios.

**Constraints**:

- não implementar F01–F09, não refatorar e não redesenhar;
- não alterar código de aplicação, migrations, OpenAPI, UI ou deployment;
- não corrigir falhas preexistentes nem testes instáveis;
- não usar dados reais, segredos, tokens, Item IDs ou payloads bancários;
- não contatar a Pluggy real; usar MockWebServer/`PluggyStub` e o mock de UI;
- não reescrever a fila, o scheduler, a reconciliação, as faturas ou a importação;
- registrar commit, branch, estado da árvore, ambiente e data em toda evidência;
- separar explicitamente evidência estática, de execução e externa;
- manter relatórios brutos fora do Git quando puderem ser grandes ou sensíveis.

**Scale/Scope**: os números observados em 2026-11-22 são 16 diretórios de módulo
no backend, 14 áreas de feature no frontend, 64 paths/87 operações OpenAPI, 19
migrations, 81 arquivos Java em `server/src/test`, 43 arquivos de teste no
frontend, 15 specs E2E, 3 workflows de CI, 27 rotas de auditoria e 59 entradas de
captura. A baseline revalida esses números no commit registrado e não os trata
como constantes.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Status | Como o plano atende |
| --- | --- | --- |
| I. Integridade financeira | PASS | Nenhum cálculo ou comportamento financeiro é alterado; invariantes e fluxos são apenas inventariados. |
| II. Não duplicação econômica | PASS | O plano não muda transações, faturas, transferências ou relatórios; registra as regras e testes existentes. |
| III. Isolamento por usuário | PASS | Nenhuma query ou mutação nova; fixtures são sintéticas e não representam usuários reais. |
| IV. Proteção criptográfica e segredos | PASS | Nenhum dado sensível em claro; logs, manifests e capturas são sanitizados; nenhuma chave é criada ou exposta. |
| V. Arquitetura modular | PASS | Nenhum código de módulo é alterado; o inventário apenas lê as fronteiras existentes. |
| VI. Persistência imutável | PASS | Nenhuma migration é criada ou editada; migrations existentes são apenas referenciadas. |
| VII. Contrato OpenAPI | PASS | Nenhuma alteração de contrato; o inventário mapeia o contrato atual e aponta divergências. |
| VIII. Reuso e evolução incremental | PASS | Reutiliza harness, fixtures, comandos e documentação existentes; não reescreve mecanismos. |
| IX. Integração bancária | PASS | Nenhuma chamada real à Pluggy; fluxos de sync são documentados sem prometer atualização imediata. |
| X. Automação explicável | PASS | O plano não altera automação; registra idempotência, retries, estados e pontos de confirmação. |
| XI. Backend como autoridade | PASS | Nenhum cálculo é movido para o frontend; screenshots apenas evidenciam a interface atual. |
| XII. UX e acessibilidade | PASS | Não há redesign; problemas visuais e de acessibilidade são registrados sem correção. |
| XIII. Testes | PASS | Executa as suítes existentes e registra resultados; não cria testes de produto nem declara task concluída sem execução. |
| XIV. Observabilidade sem vazamento | PASS | Artefatos e logs são sanitizados; nenhum PII, token, segredo ou Item ID integral é arquivado. |
| XV. Documentação, ADRs e evidência | PASS | O produto da F00 é documentação rastreável, com ADRs apenas quando necessários e evidência datada. |
| Additional Constraints | PASS | Stack, self-hosting, sessão, apresentação e escopo financeiro permanecem inalterados. |
| Development Workflow & Quality Gates | PASS | Feature separada, sem fases futuras; gates aplicáveis executados e registrados; checklist aplicado. |
| Governance | PASS | Nenhuma emenda constitucional; a baseline registra riscos e divergências sem alterar decisões. |

**Post-Design Re-check**: PASS. O design é documental e não introduz violação
constitucional. Não há exceções a justificar em Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/002-baseline-inventory/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── README.md
│   ├── inventory-entry.schema.json
│   ├── visual-baseline.schema.json
│   └── qa-baseline.schema.json
├── checklists/
│   └── requirements.md
├── spec.md
└── baseline/                    # saída da execução da F00; não criada por este plano
    ├── README.md
    ├── baseline-feature-inventory.md
    ├── baseline-flows.md
    ├── baseline-invariants.md
    ├── baseline-visual.md
    ├── baseline-qa.md
    ├── baseline-guardrails.md
    ├── inventory.json
    ├── qa-baseline.json
    ├── visual/
    │   ├── manifest.json
    │   └── <imagens curadas>
    └── evidence/
        └── checksums.sha256
```

### Source Code (repository root)

```text
server/                                  # somente leitura no inventário
├── src/main/java/com/deltafinance/      # módulos, entidades, serviços, controllers
├── src/main/resources/db/migration/     # V001–V019, somente leitura
└── src/test/java/com/deltafinance/      # testes unitários, integração e ArchUnit

client/                                  # somente leitura no inventário
├── src/app/                             # composição e rotas
├── src/features/                        # 14 áreas de feature
├── src/lib/                             # API, contratos, formatação
├── e2e/                                 # 15 specs Playwright
└── screenshots/                         # harness e fixtures sintéticas reutilizadas

specs/001-finance/                       # especificação base e OpenAPI
.github/workflows/                       # CI, security e release
docs/                                    # arquitetura, operação, segurança, UX, reviews
```

**Structure Decision**: nenhum código-fonte de produto é alterado. As únicas
escritas da F00 são documentos, JSONs sanitizados, imagens curadas e ADRs
necessários sob `specs/002-baseline-inventory/` e, se houver decisão registrável,
`docs/adr/`. A matriz completa de screenshots e os relatórios brutos permanecem
em diretórios ignorados ou são arquivados fora do Git.

## Complexity Tracking

Nenhuma violação constitucional. O plano é documental e não altera runtime,
schema, contrato, interface ou deployment.

## Execution Strategy

| Fase | Trabalho | Evidência | Saída |
| --- | --- | --- | --- |
| A. Setup e snapshot | Confirmar branch, commit, estado da árvore, data, ambiente e ferramentas; criar diretórios da baseline. | Estática + ambiente | Cabeçalho do pacote, `baseline/README.md`, `baseline/evidence/checksums.sha256` |
| B. Inventário estático | Mapear módulos, entidades, endpoints, migrations, testes, CI e docs; buscar orçamento/recorrência/forecasting; classificar capacidades. | Estática | `baseline-feature-inventory.md`, `inventory.json` |
| C. Fluxos críticos | Documentar `SYNC_CONNECTION`, `RECONCILE` e `RECALCULATE_INVOICE`; rastrear gatilhos, estados, retries, falhas, testes e extensões. | Estática + testes existentes | `baseline-flows.md` |
| D. Invariantes | Mapear invariantes do roadmap e da especificação base para código, testes, riscos e extensões. | Estática + testes existentes | `baseline-invariants.md` |
| E. QA baseline | Executar comandos de backend, frontend, E2E, OpenAPI e Compose; inventariar CI; registrar falhas e bloqueios. | Execução + externa (CI) | `baseline-qa.md`, `qa-baseline.json` |
| F. Baseline visual | Executar o harness com fixtures sintéticas; validar manifesto; registrar problemas por rota; arquivar matriz completa e curadoria. | Execução | `baseline-visual.md`, `visual/manifest.json`, imagens curadas |
| G. ADRs e guardrails | Criar ADR somente se houver decisão necessária; consolidar restrições para F01–F09. | Documentação | `docs/adr/ADR-*.md` (se necessário), `baseline-guardrails.md` |
| H. Validação e pacote | Validar links, schemas, checksums, ausência de dados sensíveis e checklist; revisar consistência. | Documentação | Pacote final e relatório de validação |

Nenhuma fase altera código de produto. A ordem é deliberada: o inventário
estático reduz o escopo antes de qualquer execução; QA e visual são executados
depois que o ambiente e as fixtures estão registrados.

## Evidence Acquisition

| Evidência | Como obter | Exige subir a aplicação? | Depende de serviço externo? | Artefato |
| --- | --- | --- | --- | --- |
| Estrutura de módulos, entidades e endpoints | Leitura de código, anotações, OpenAPI e docs | Não | Não | `baseline-feature-inventory.md` |
| Migrations e constraints | Leitura de `db/migration` e `data-model.md` | Não | Não | Inventário e matriz de migrations |
| Cobertura de testes por domínio | Leitura dos testes + execução das suítes | Parcial: execução exige JVM/Testcontainers | Não para Pluggy; Docker local | `baseline-qa.md` e inventário |
| Fluxos de sync/reconciliação/fatura | Leitura de serviços, eventos, testes e docs; execução opcional de ITs | Parcial | Não; provider é mockado | `baseline-flows.md` |
| Baseline visual | `npm run screenshots` com build/preview local e mock de API | Sim | Não | `baseline-visual.md` + manifesto + imagens |
| CI | Leitura dos workflows e, se disponível, histórico de execuções | Não | Sim: GitHub Actions | `baseline-qa.md` |
| Capacidades externas do provedor | Documentação vigente e inventário de conector | Não | Pode exigir consulta à documentação | Inventário, riscos e ADR se necessário |
| ADRs existentes | Busca em `docs/`, `specs/` e referências cruzadas | Não | Não | Lacunas e ADRs novos somente se necessário |

**Regra de separação**: uma afirmação só é `observed` quando foi lida ou
executada no commit registrado. Leitura de código gera evidência estática;
execução de teste, screenshot ou CI gera evidência de execução. Documentação do
provedor ou suposição sobre cobertura gera `inferred` ou `hypothesis`.

## Artifact and Archive Policy

| Artefato | Versionar? | Local | Regra |
| --- | --- | --- | --- |
| Relatórios Markdown da baseline | Sim | `specs/002-baseline-inventory/baseline/` | Sanitizados, com commit, data e links |
| `inventory.json`, `qa-baseline.json`, `visual/manifest.json` | Sim | `specs/002-baseline-inventory/baseline/` | Pequenos, sanitizados e validados por schema |
| Imagens curadas | Sim, conjunto limitado | `specs/002-baseline-inventory/baseline/visual/` | Uma seleção por fluxo central, com hash e finalidade |
| Matriz completa de screenshots | Não | `client/screenshots-output/` | Ignorada pelo Git; arquivar em ZIP/CI artifact quando necessário |
| Relatórios brutos de teste | Não | `server/target/`, `client/playwright-report/`, `client/test-results/` | Sumarizados em `baseline-qa.md`; não versionar |
| Logs brutos | Não | Diretórios locais/CI | Sanitizar antes de qualquer citação; nunca versionar conteúdo sensível |
| ADRs | Sim, quando necessários | `docs/adr/` | Somente decisões que precisam ser registradas agora |
| Checksums | Sim | `baseline/evidence/checksums.sha256` | Cobre imagens, manifests e arquivos arquivados |

**Curadoria visual**: versionar pelo menos uma imagem por família de fluxo
central (Dashboard, Contas, Cartões/Faturas, Transações, Reconciliação,
Investimentos/Patrimônio/Metas e Configurações) em desktop claro, mobile claro e
desktop escuro quando a variante existir no harness; incluir qualquer imagem que
comprove um problema visual registrado. Exceções de tema escuro ou de rota devem
ser registradas em `exceptions`. A matriz completa é a fonte de verdade e
permanece reproduzível pelo manifesto e pelo comando documentado.

## Baseline Report Formats

| Arquivo | Conteúdo mínimo |
| --- | --- |
| `baseline/README.md` | Índice, commit, branch, data, ambiente, escopo, links e resumo de blockers |
| `baseline-feature-inventory.md` | Metodologia, resumo por status, entradas com ID/status/evidência, log de busca, referências cruzadas e lacunas |
| `baseline-flows.md` | Um registro por fluxo crítico, com gatilho, atores, estados, idempotência, retry, falhas, testes e extensões |
| `baseline-invariants.md` | Matriz de invariantes com status, evidência, teste, risco e ponto de extensão |
| `baseline-visual.md` | Matriz de rotas/viewports/temas, link do manifesto, problemas por rota, exceções e local do arquivo completo |
| `baseline-qa.md` | Comandos, ambiente, resultados, contagens, falhas conhecidas, workflows e bloqueios |
| `baseline-guardrails.md` | Restrições para F01–F09, com evidência e origem |
| `inventory.json` | Representação legível por máquina das entradas de inventário |
| `qa-baseline.json` | Representação legível por máquina das execuções e workflows |
| `visual/manifest.json` | Manifesto da baseline visual com commit, hashes, matriz, comando de reprodução e problemas |
| `docs/adr/ADR-*.md` | Decisão curta, somente quando necessária |

Os formatos detalhados e as validações estão em [data-model.md](./data-model.md)
e nos schemas de [contracts/](./contracts/README.md).

## Visual Issue Record Format

Cada problema visual observado deve ser registrado em `baseline-visual.md` com:

| Campo | Regra |
| --- | --- |
| ID | `VIS-001`, sequencial e estável |
| Rota | Caminho real, por exemplo `/dashboard` |
| Viewport | `desktop`, `desktop-wide`, `tablet`, `mobile-sm` ou `mobile` |
| Tema | `light` ou `dark` |
| Estado | Rota normal ou estado de componente (loading, error, empty, drawer, dialog) |
| Problema | Descrição observável, sem prescrever solução |
| Severidade | `blocker`, `major`, `minor` ou `observation` |
| Evidência | Arquivo da captura, hash e trecho/observação |
| Classificação | `observed`, `inferred` ou `hypothesis` |
| Status | `observed`, `confirmed`, `dismissed`, `accepted_as_risk` ou `deferred` |
| Correção | Sempre `não aplicada na F00`; registrar apenas a observação |

Categorias sugeridas: hierarquia, overflow horizontal, cards aninhados,
redundância, CTAs concorrentes, contraste, alvo de toque, texto truncado,
estado de carregamento/erro/vazio, acessibilidade e legibilidade de gráficos.
Nenhum problema visual é corrigido ou redesenhado na F00.

## ADR Format and Criteria

Um ADR só deve ser criado quando a decisão:

- for necessária para tornar a baseline reproduzível ou interpretável;
- resolver uma contradição que bloqueie F01–F09;
- definir retenção, formato ou arquivamento de evidência que precise durar; ou
- registrar uma limitação externa que afete o escopo das próximas Features.

Não criar ADR para fatos já decididos no código, para inventário, para problemas
visuais ou para prescrever refatoração. O formato é:

```markdown
# ADR-000X: Título curto

- **Status**: proposed | accepted | rejected | superseded
- **Date**: YYYY-MM-DD
- **Context**: situação e evidência
- **Decision**: decisão tomada
- **Alternatives**: opções consideradas e por que foram rejeitadas
- **Consequences**: impactos positivos, negativos e riscos
- **Evidence**: links para baseline, testes, código ou documentação
```

Se nenhuma decisão for necessária, `baseline-guardrails.md` deve registrar
"nenhum ADR necessário" com a justificativa. A ausência de `docs/adr/` é uma
lacuna documental a registrar, não uma autorização para inventar decisões.

## Capability Status Criteria

| Status | Critério | Evidência mínima | Uso inválido |
| --- | --- | --- | --- |
| `implemented` | Fluxo identificável em código, contrato ou interface, com comportamento coerente. | Arquivo, rota, migration ou teste relevante. | Declarar implementado só por documentação ou nome de módulo. |
| `partial` | Parte das camadas ou do fluxo existe, ou falta teste/cobertura relevante. | Evidência do que existe + lacuna explícita. | Tratar lacuna como implementação completa. |
| `not_found` | Nenhuma evidência após busca documentada em todas as superfícies definidas. | Termos, caminhos e evidência negativa. | Declarar ausência por falta de módulo com o nome esperado. |
| `uncertain` | Evidência insuficiente, contraditória ou busca inconclusiva. | Pergunta aberta e próximo passo. | Usar como sinônimo de `not_found` ou de `partial`. |

A classificação de evidência segue `observed`, `inferred` e `hypothesis`, conforme
[a spec](./spec.md). `not_found` não prova impossibilidade; `partial` não é
`implemented`; inferência não é observação.

## Risks and Mitigations

| Risco | Mitigação |
| --- | --- |
| Roadmap estratégico incompleto ou divergente | Usar o guia operacional e o código como fontes complementares; registrar a divergência. |
| `RECALCULATE_INVOICE` sem enfileiramento/handler dedicado | Confirmar o caminho real por serviços/listeners e marcar o fluxo nominal como `uncertain` até prova. |
| Docker/Testcontainers/Playwright ou rede indisponíveis | Registrar bloqueio e comando exato; não declarar sucesso sem execução. |
| Matriz de screenshots grande | Versionar conjunto curado; arquivar a matriz completa fora do Git com hash e manifesto. |
| Dados sensíveis em capturas/logs | Usar fixtures sintéticas; revisar e sanitizar antes de arquivar qualquer saída. |
| Falhas preexistentes ou testes instáveis | Registrar como baseline; não corrigir na F00. |
| Documentos contraditórios (por exemplo, TLS versus `lan-http`) | Registrar a contradição e a decisão vigente; não reescrever a arquitetura. |
| Referências a ADRs sem arquivos | Registrar a lacuna; não inventar a decisão original. |
| Escopo crescer para F01–F09 | Parar a execução e registrar a solicitação como fora do escopo. |

## Phase 0: Research

As decisões e alternativas estão consolidadas em [research.md](./research.md).
Não há pendências de clarificação: as dúvidas de base, ambiente, rotas,
fixtures e evidência foram resolvidas por repositório/ambiente na clarificação.

## Phase 1: Design & Contracts

- [data-model.md](./data-model.md): entidades, campos, relações, estados e regras
  de validação dos artefatos da baseline.
- [contracts/README.md](./contracts/README.md): contratos internos dos artefatos,
  com schemas JSON para inventário, baseline visual e QA.
- [quickstart.md](./quickstart.md): roteiro reproduzível de execução, arquivamento
  e validação da baseline.

## Definition of Done

A F00 está concluída quando:

- o pacote de baseline existe com índice, commit, data, ambiente e links;
- o inventário cobre módulos, frontend, API, migrations, testes, CI e docs, com
  status e evidência;
- a busca por orçamento/recorrência/forecasting tem termos, caminhos e conclusão;
- os três fluxos críticos têm registros completos e rastreáveis;
- as invariantes estão mapeadas com status, evidência, risco e extensão;
- o baseline visual cobre a matriz, tem manifesto reproduzível e problemas
  registrados sem correção;
- o baseline de QA registra comandos, resultados, falhas e bloqueios;
- nenhum dado sensível, segredo ou dado bancário real aparece nos artefatos;
- os schemas e links são válidos e os checksums conferem;
- o diff contém apenas documentação, evidência e ADRs necessários;
- F01–F09 podem citar a baseline sem repetir a auditoria integral.
