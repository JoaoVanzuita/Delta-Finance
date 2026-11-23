# Data Model — F00 Baseline, Inventário e Guardrails

**Date**: 2026-11-22
**Feature**: [spec.md](./spec.md)
**Plan**: [plan.md](./plan.md)

A F00 não altera o banco de dados nem o schema do produto. O modelo abaixo
descreve os artefatos documentais e legíveis por máquina que compõem o pacote de
baseline. Os formatos são contratos internos de evidência, não contratos da API
do Delta Finance.

## Visão Geral

```text
BaselinePackage
├── InventoryEntry (1..*)
│   ├── EvidenceItem (1..*)
│   └── SearchLog (0..1; obrigatório quando status = not_found)
├── FlowRecord (3)
│   └── EvidenceItem (0..*)
├── InvariantRecord (1..*)
│   └── EvidenceItem (0..*)
├── VisualBaseline (1)
│   ├── VisualCapture (1..*)
│   └── VisualIssue (0..*)
├── QaBaseline (1)
│   ├── QaRun (1..*)
│   ├── CiWorkflow (1..*)
│   └── RiskBlocker (0..*)
├── Adr (0..*)
└── RiskBlocker (0..*)
```

## Entidades

### BaselinePackage

Representa o pacote versionado de evidências da F00.

| Campo | Tipo | Obrigatório | Regra |
| --- | --- | --- | --- |
| `schemaVersion` | inteiro | sim | Versão do formato da baseline; iniciar em `1` |
| `commit` | string | sim | SHA completo do commit auditado |
| `branch` | string | sim | Branch de trabalho no momento da captura |
| `worktreeState` | enum | sim | `clean`, `dirty` ou `unknown`; incluir resumo se `dirty` |
| `createdAt` | data-hora | sim | ISO-8601 com fuso |
| `environment` | objeto | sim | SO, Java, Maven, Node, npm, Docker, Playwright, banco de teste e navegador |
| `scope` | string | sim | Resumo do escopo F00 e fontes consultadas |
| `artifacts` | lista | sim | Caminhos e hashes dos relatórios, manifests e imagens |
| `status` | enum | sim | `draft`, `complete` ou `complete_with_blockers` |
| `blockers` | lista | não | IDs de `RiskBlocker` que impedem completude |
| `notes` | string | não | Observações de escopo ou divergência |

**Validação**: todo `BaselinePackage` deve ter ao menos um `InventoryEntry`, os
três `FlowRecord` críticos, ao menos uma `InvariantRecord`, um `VisualBaseline` e
um `QaBaseline`. `commit` deve corresponder ao commit usado nas evidências.

### InventoryEntry

Representa uma capacidade, módulo, fluxo, tela, endpoint, migration, teste ou
workflow inventariado.

| Campo | Tipo | Obrigatório | Regra |
| --- | --- | --- | --- |
| `id` | string | sim | `INV-001`, estável e único |
| `capability` | string | sim | Nome da capacidade ou área |
| `group` | enum | sim | `backend`, `frontend`, `api`, `migrations`, `tests`, `ci`, `docs`, `cross-cutting` |
| `status` | enum | sim | `implemented`, `partial`, `not_found`, `uncertain` |
| `evidenceClass` | enum | sim | `observed`, `inferred`, `hypothesis` |
| `evidence` | lista | sim | Um ou mais `EvidenceItem` |
| `related` | objeto | não | Rotas, módulos, operações, migrations, testes e documentos relacionados |
| `notes` | string | sim | Justificativa curta do status |
| `gap` | string | condicional | Obrigatório quando `status = partial` |
| `searchLog` | objeto | condicional | Obrigatório quando `status = not_found` |
| `openQuestion` | string | condicional | Obrigatório quando `status = uncertain` |
| `nextStep` | string | condicional | Obrigatório quando `status = uncertain` |

**Validação**:

- `implemented` exige ao menos uma evidência de código, rota, contrato, migration
  ou teste; documentação isolada não basta.
- `partial` exige `gap` não vazio.
- `not_found` exige `searchLog` com termos, superfícies e evidência negativa.
- `uncertain` exige `openQuestion` e `nextStep`.
- A ausência de módulo com o nome esperado não pode, sozinha, produzir
  `not_found`.
- Se a evidência for apenas derivada, `evidenceClass` deve ser `inferred` ou
  `hypothesis`.

### EvidenceItem

Representa uma fonte que sustenta uma afirmação.

| Campo | Tipo | Obrigatório | Regra |
| --- | --- | --- | --- |
| `id` | string | sim | `EV-001`, estável |
| `type` | enum | sim | `file`, `test`, `route`, `api`, `migration`, `doc`, `ci`, `run`, `screenshot` |
| `reference` | string | sim | Caminho, URL, comando ou identificador |
| `description` | string | sim | O que a evidência mostra |
| `classification` | enum | sim | `observed`, `inferred`, `hypothesis` |
| `commit` | string | condicional | Obrigatório para evidência de execução |
| `checksum` | string | não | SHA-256 para arquivos ou imagens arquivadas |
| `sanitized` | booleano | sim | Deve ser `true` para qualquer artefato versionado |

**Validação**: `reference` não pode conter segredo, token, Item ID integral,
descrição financeira real ou payload bancário. Evidência de execução sem
`commit` é inválida.

### SearchLog

Registra a busca que sustenta `not_found` ou uma conclusão de ausência.

| Campo | Tipo | Obrigatório | Regra |
| --- | --- | --- | --- |
| `terms` | lista | sim | Termos em português e inglês, incluindo sinônimos |
| `surfaces` | lista | sim | Backend, frontend, API, migrations, testes, docs, CI e configuração |
| `commands` | lista | sim | Comandos ou consultas reproduzíveis |
| `matches` | lista | não | Ocorrências encontradas e classificação |
| `conclusion` | string | sim | Por que a busca é conclusiva no escopo |
| `searchedAt` | data-hora | sim | ISO-8601 |
| `commit` | string | sim | Commit pesquisado |

**Validação**: `not_found` sem `SearchLog` é inválido. Uma busca parcial deve
produzir `uncertain`, não `not_found`.

### FlowRecord

Documenta um fluxo crítico do produto.

| Campo | Tipo | Obrigatório | Regra |
| --- | --- | --- | --- |
| `id` | string | sim | `FLOW-SYNC-CONNECTION`, `FLOW-RECONCILE`, `FLOW-RECALCULATE-INVOICE` |
| `name` | string | sim | Nome do fluxo |
| `status` | enum | sim | `implemented`, `partial`, `not_found`, `uncertain` |
| `trigger` | string | sim | Evento, endpoint, scheduler ou job que inicia |
| `actors` | lista | sim | Usuário, scheduler, worker, listener ou serviço |
| `preconditions` | lista | sim | Estado necessário |
| `steps` | lista | sim | Sequência observada, com referência de código |
| `states` | lista | sim | Transições de `sync_job`, `sync_run`, conexão ou fatura |
| `idempotency` | string | sim | Deduplicação, chave e efeito de reprocessar |
| `retry` | string | sim | Limite, backoff, `Retry-After` e falhas não retentáveis |
| `cancellation` | string | sim | Timeout, cancelamento e recuperação de órfãos |
| `failureModes` | lista | sim | Falhas externas e locais conhecidas |
| `observability` | string | sim | Logs, métricas, `sync_run` e auditoria |
| `tests` | lista | sim | Testes que cobrem o fluxo |
| `extensionPoints` | lista | sim | Pontos para F01–F09, sem prescrever solução |
| `evidenceClass` | enum | sim | `observed`, `inferred`, `hypothesis` |
| `openQuestions` | lista | condicional | Obrigatório se `status` for `uncertain` |

**Validação**: todo passo deve citar arquivo, teste, documento ou execução. Se o
fluxo nominal não tiver gatilho/handler, o `status` não pode ser `implemented`
sem explicar o caminho real.

### InvariantRecord

Mapeia uma invariante financeira para a implementação e os testes.

| Campo | Tipo | Obrigatório | Regra |
| --- | --- | --- | --- |
| `id` | string | sim | `INV-FIN-001`, estável |
| `source` | string | sim | Roadmap, especificação base ou documento |
| `statement` | string | sim | Invariante em linguagem verificável |
| `status` | enum | sim | `covered`, `partial`, `not_covered`, `uncertain` |
| `evidence` | lista | sim | `EvidenceItem` que sustenta o status |
| `tests` | lista | condicional | Obrigatório para `covered` e `partial` |
| `risk` | string | sim | Risco de regressão ou ambiguidade |
| `extensionPoints` | lista | sim | Onde F01–F09 podem tocar a regra |
| `notes` | string | não | Observações e divergências |

**Validação**: `covered` exige teste relevante; regra implementada sem teste é
`partial`. Nenhuma invariante pode ser alterada na F00.

### VisualBaseline

Representa a baseline visual de uma execução.

| Campo | Tipo | Obrigatório | Regra |
| --- | --- | --- | --- |
| `schemaVersion` | inteiro | sim | Iniciar em `1` |
| `commit` | string | sim | Commit das capturas |
| `generatedAt` | data-hora | sim | ISO-8601 |
| `environment` | objeto | sim | SO, navegador, Playwright e locale/fuso |
| `sourceManifest` | objeto | sim | Caminho e SHA-256 do `manifest.json` original |
| `run` | objeto | sim | Planejadas, geradas, filtradas, viewports e temas |
| `captures` | lista | sim | `VisualCapture` |
| `issues` | lista | não | `VisualIssue` |
| `archive` | objeto | não | Local, hash e retenção da matriz completa |
| `exceptions` | lista | não | Capturas não produzidas, com motivo e próximo passo |

**Validação**: `run.generated` deve ser igual ao número de `captures`; toda
captura planejada ausente deve aparecer em `exceptions`. A matriz completa deve
ser reproduzível pelo comando documentado.

### VisualCapture

Representa uma imagem ou estado catalogado.

| Campo | Tipo | Obrigatório | Regra |
| --- | --- | --- | --- |
| `id` | string | sim | `CAP-001` ou slug estável |
| `route` | string | sim | Caminho real |
| `commit` | string | sim | Commit da captura |
| `command` | string | sim | Comando de reprodução |
| `viewport` | enum | sim | `desktop`, `desktop-wide`, `tablet`, `mobile-sm`, `mobile` |
| `width` | inteiro | sim | Largura em pixels |
| `height` | inteiro | sim | Altura em pixels |
| `theme` | enum | sim | `light` ou `dark` |
| `fixture` | enum | sim | `default`, `empty` ou `error` |
| `state` | string | sim | Rota normal ou estado de componente |
| `file` | string | sim | Caminho da imagem |
| `sha256` | string | sim | Hash da imagem arquivada |
| `mode` | enum | sim | `route` ou `state` |
| `issueIds` | lista | não | Problemas visuais associados |

**Validação**: toda captura deve ter rota, viewport, tema, fixture e hash. A
imagem versionada deve ser sintética e sanitizada.

### VisualIssue

Registra um problema visual observado, sem corrigi-lo.

| Campo | Tipo | Obrigatório | Regra |
| --- | --- | --- | --- |
| `id` | string | sim | `VIS-001`, estável |
| `route` | string | sim | Rota onde foi observado |
| `viewport` | enum | sim | Viewport da observação |
| `theme` | enum | sim | `light` ou `dark` |
| `state` | string | sim | Estado da tela |
| `description` | string | sim | Observação objetiva, sem prescrever solução |
| `severity` | enum | sim | `blocker`, `major`, `minor`, `observation` |
| `evidence` | string | sim | Arquivo, hash ou referência |
| `classification` | enum | sim | `observed`, `inferred`, `hypothesis` |
| `status` | enum | sim | `observed`, `confirmed`, `dismissed`, `accepted_as_risk`, `deferred` |
| `fixStatus` | enum | sim | Sempre `not_applied` na F00 |

**Validação**: `blocker` e `major` exigem evidência visual; `fixStatus` diferente
de `not_applied` é inválido na F00.

### QaBaseline

Representa a baseline de build, testes e CI.

| Campo | Tipo | Obrigatório | Regra |
| --- | --- | --- | --- |
| `schemaVersion` | inteiro | sim | Iniciar em `1` |
| `commit` | string | sim | Commit auditado |
| `environment` | objeto | sim | SO, Java, Maven, Node, npm, Docker, Playwright e banco |
| `runs` | lista | sim | `QaRun` |
| `workflows` | lista | sim | `CiWorkflow` |
| `knownFailures` | lista | não | Falhas preexistentes e testes instáveis |
| `blockers` | lista | não | `RiskBlocker` de execução |

**Validação**: toda execução deve ter comando, status e ambiente. Verificação não
executada não pode ser registrada como `passed`.

### QaRun

Representa um comando ou workflow executado.

| Campo | Tipo | Obrigatório | Regra |
| --- | --- | --- | --- |
| `id` | string | sim | `QA-001`, estável |
| `command` | string | sim | Comando exato |
| `cwd` | string | sim | Diretório de execução |
| `source` | enum | sim | `local` ou `ci` |
| `status` | enum | sim | `passed`, `failed`, `blocked`, `not_run` |
| `startedAt` | data-hora | sim | ISO-8601 |
| `durationSeconds` | número | não | Duração observada |
| `exitCode` | inteiro | condicional | Obrigatório para execução local concluída (`passed`/`failed`) |
| `counts` | objeto | não | Passed, failed, skipped, total |
| `artifacts` | lista | não | Relatórios e caminhos |
| `limitations` | lista | não | Bloqueios e ressalvas |

**Validação**: `blocked` e `not_run` exigem `limitations` com motivo. `passed` sem
execução é inválido.

### CiWorkflow

Representa um workflow de CI inventariado.

| Campo | Tipo | Obrigatório | Regra |
| --- | --- | --- | --- |
| `id` | string | sim | `CI-001`, estável |
| `file` | string | sim | Caminho do workflow |
| `triggers` | lista | sim | Push, PR, tag, schedule, dispatch |
| `jobs` | lista | sim | Nome, runner, comandos e artefatos |
| `permissions` | lista | sim | Permissões declaradas |
| `localEquivalent` | string | não | Comando local equivalente, se houver |
| `evidence` | string | sim | Arquivo, URL de execução ou `not_available` |

**Validação**: job de CI não pode ser apresentado como execução local. Se não
houver histórico, registrar `evidence: not_available`.

### Adr

Registra uma decisão que precisa ser tomada agora.

| Campo | Tipo | Obrigatório | Regra |
| --- | --- | --- | --- |
| `id` | string | sim | `ADR-000X`, único |
| `title` | string | sim | Título curto |
| `status` | enum | sim | `proposed`, `accepted`, `rejected`, `superseded` |
| `date` | data | sim | ISO-8601 |
| `context` | string | sim | Situação e evidência |
| `decision` | string | sim | Decisão |
| `alternatives` | lista | sim | Opções e motivo de rejeição |
| `consequences` | lista | sim | Impactos e riscos |
| `evidence` | lista | sim | Links para baseline/código/docs |

**Validação**: ADR sem contexto, decisão ou evidência é inválido. ADR para fato já
decidido no código é desnecessário e deve ser registrado como inventário.

### RiskBlocker

Representa um risco, lacuna ou bloqueio reutilizável pelas próximas Features.

| Campo | Tipo | Obrigatório | Regra |
| --- | --- | --- | --- |
| `id` | string | sim | `RISK-001`, estável |
| `description` | string | sim | Descrição objetiva |
| `impact` | string | sim | Efeito na baseline ou em F01–F09 |
| `evidence` | string | sim | Referência |
| `owner` | string | não | Responsável pela próxima ação |
| `nextStep` | string | sim | Ação concreta |
| `status` | enum | sim | `open`, `accepted`, `resolved`, `deferred` |

**Validação**: `blocker` de baseline exige `status = open` e `nextStep`. Riscos
resolvidos devem manter evidência e data.

## State Transitions

### InventoryEntry

```text
uncertain -> implemented | partial | not_found
partial   -> implemented | uncertain
not_found -> implemented | partial | uncertain   (somente com nova evidência)
implemented -> partial | uncertain               (somente com regressão/evidência nova)
```

Toda transição deve registrar data, commit e evidência que a motivou. `not_found`
não pode voltar a `implemented` sem referência concreta.

### QaRun

```text
not_run -> blocked | passed | failed
blocked -> not_run | passed | failed   (quando o bloqueio é removido)
passed  -> failed                     (somente em nova execução)
failed  -> passed                     (somente em nova execução)
```

### VisualIssue

```text
observed -> confirmed | dismissed
confirmed -> accepted_as_risk | deferred
```

Na F00, o estado final normalmente é `observed` ou `confirmed`; a correção
pertence a F03/F05 ou outra Feature responsável.

### Adr

```text
proposed -> accepted | rejected
accepted -> superseded
```

## Data Volume and Scale

Os valores observados em 2026-11-22 são a linha de base, não constantes:

- 16 diretórios de módulo no backend, incluindo `shared`;
- 14 áreas de feature no frontend;
- 64 paths e 87 operações no OpenAPI 3.1.0;
- 19 migrations Flyway;
- 81 arquivos Java em `server/src/test`, 43 arquivos de teste no frontend e 15
  specs E2E;
- 3 workflows de CI;
- 27 rotas de auditoria e 59 entradas de captura base.

O pacote textual deve permanecer pequeno e revisável. A matriz completa de
screenshots pode ser grande; por isso, apenas um conjunto curado é versionado,
com manifesto, hashes e instrução de reprodução para a matriz completa.

## Storage and Archival Rules

- Relatórios Markdown, JSONs sanitizados e imagens curadas:
  `specs/002-baseline-inventory/baseline/`.
- Imagens completas e relatórios brutos: diretórios ignorados
  (`client/screenshots-output/`, `client/playwright-report/`,
  `client/test-results/`, `server/target/`).
- A matriz completa pode ser arquivada em ZIP ou artefato de CI, com SHA-256 e
  local registrados no manifesto.
- Nenhum artefato versionado pode conter PII, segredo, token, Item ID integral,
  payload bancário, descrição financeira real ou valor sensível.
- Nenhuma alteração de schema, migration ou tabela do produto é necessária.
