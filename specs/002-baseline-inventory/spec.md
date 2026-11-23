# Feature Specification: F00 — Baseline, Inventário e Guardrails

**Feature Branch**: `chore/roadmap-f00-baseline`

**Created**: 2026-11-22

**Status**: Draft

**Input**: User description: "Auditoria de preparação F00: inventário rastreável,
busca por orçamento/recorrência, fluxos SYNC_CONNECTION/RECONCILE/
RECALCULATE_INVOICE, baseline visual e de testes/CI, invariantes e ADRs
necessários; sem implementar F01–F09."

## Contexto e Fontes de Evidência

Esta é uma Feature de auditoria e preparação, não de produto. O Delta Finance já
possui uma aplicação funcional; a F00 deve provar o que existe, o que é parcial, o
que não foi encontrado e o que permanece incerto, com referências rastreáveis ao
código, aos testes, ao contrato e à documentação. O resultado é um pacote de
baseline reutilizável pelas Features F01–F09, sem repetir a auditoria integral.

O estado do repositório no commit registrado é a fonte da verdade. O roadmap é um
snapshot e pode divergir do código; toda divergência deve ser registrada com
evidência, não presumida. O guia operacional complementa o roadmap com os
entregáveis específicos da F00.

Fontes primárias:

- `docs/roadmap/plano-implementacao-delta-finance.md` e a seção F00 de
  `docs/roadmap/guia-speckit-delta-finance.md`;
- `specs/001-finance/` (`spec.md`, `plan.md`, `tasks.md`, `data-model.md`,
  `research.md`, `quickstart.md` e `contracts/openapi.yaml`);
- `docs/arquitetura-distribuicao-delta-finance-simplificada.md`,
  `docs/operations.md`, `docs/security.md`, `docs/accessibility.md`,
  `docs/features.md`, `docs/screens.md` e `docs/review-checklist.md`;
- módulos backend e frontend, migrations, testes e workflows de CI;
- `client/docs/design-direction.md` e o harness de screenshots existente.

## Clarifications

### Session 2026-11-22

Respostas resolvidas por evidência do repositório e do ambiente em 2026-11-22;
nenhuma pergunta ao usuário foi necessária.

- Q: Qual diretório e quais artefatos constituem a especificação base atual do
  produto? → A: `specs/001-finance/`, verificado em 2026-11-22: `spec.md`,
  `plan.md`, `tasks.md`, `data-model.md`, `research.md`, `quickstart.md` e
  `contracts/openapi.yaml` (OpenAPI 3.1.0, 64 paths e 87 operações). A F00
  referencia esses artefatos e registra divergências; não os reescreve.
- Q: Quais testes e comandos são realmente executáveis? → A: Verificado no
  ambiente de 2026-11-22:
  - Java 25.0.4.1, Maven 3.9.16, Node 24.21.0, npm 11.19.0, Docker 29.9.2 e
    Playwright 1.63.0 com Chromium; `client/node_modules`, cache Maven e imagens
    `postgres:18.6-alpine`/`caddy:2.11.7-alpine` presentes.
  - Executáveis localmente: `cd server && ./mvnw verify` (integração via
    Testcontainers, com Docker), `cd client && npm run verify`,
    `cd client && npm run format:check`, `cd client && npm run test:e2e`
    (preview local + API mockada), `cd client && npm run screenshots`,
    `cd client && npm run openapi:check`, `./deploy/scripts/check-version.sh` e
    `docker compose config`.
  - Dependentes de rede, CI ou ferramenta ausente: workflows `ci.yml`,
    `security.yml` e `release.yml`; gitleaks, trivy e actionlint não estão
    instalados localmente (CI-only); age não está instalado e não é necessário
    para a F00. Pull de imagens e artefatos Maven/npm pode exigir rede;
    `release.yml` só roda em tag.
  - A Pluggy não é contatada: o backend usa MockWebServer/`PluggyStub` e o
    frontend E2E/screenshots usa `client/screenshots/mockApi.ts`.
- Q: Quais rotas e estados representam os fluxos financeiros centrais? → A: A
  matriz obrigatória é a de `client/e2e/auditRoutes.ts` (rotas públicas,
  Dashboard, Contas, Cartões, Faturas, Transações, Categorias, Reconciliação,
  Investimentos, Patrimônio, Metas e Configurações, incluindo 404) mais os
  estados críticos de `client/screenshots/captures.ts` (carregamento, erro,
  vazio, detalhe, correção, pagamento de fatura, conciliação e diálogos de
  privacidade).
- Q: Como produzir fixtures visuais sem usar dados bancários pessoais? → A:
  `cd client && npm run screenshots`, usando `client/screenshots/db.ts` e
  `client/screenshots/mockApi.ts` (build + preview local, Playwright 1.63). A
  saída é `client/screenshots-output/` com `manifest.json`, `index.html` e PNGs;
  as datas são fixas em outubro/2026 e nenhum banco ou sessão real é usado.
- Q: Quais evidências distinguem feature ausente, parcial e apenas localizada em
  outro módulo? → A: Buscar em backend, frontend, OpenAPI, migrations, testes,
  documentação e configuração, com termos em português e inglês. `implemented`
  exige fluxo identificável e evidência de teste ou operação; `partial` exige
  lacuna explícita de camada, fluxo ou teste; `not_found` exige busca documentada
  em todas as superfícies; `uncertain` exige evidência inconclusiva ou
  conflitante e próximo passo. A taxonomia completa está em `Baseline
  Conventions` e o protocolo em `Protocolo de busca`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Inventário verificável de capacidades (Priority: P1)

Como mantenedor ou autor de uma Feature futura, quero um inventário completo e
rastreável das capacidades atuais, para decidir escopo e reutilização sem refazer
a auditoria do repositório.

**Why this priority**: o inventário é o produto principal da F00. Sem ele, as
fases seguintes repetem trabalho e podem assumir ausência onde existe
implementação sob outro nome.

**Independent Test**: selecionar dez entradas de inventário em backend, frontend,
API, migrations e testes; cada uma deve ter status, evidência e classificação.
Entradas `not_found` ou `uncertain` devem ter escopo de busca ou pergunta aberta.

**Acceptance Scenarios**:

1. **Given** o pacote de baseline, **When** um revisor escolhe qualquer entrada
   de inventário, **Then** ela contém ID, capacidade, status, evidência,
   classificação e observações.
2. **Given** uma capacidade sem módulo com o nome esperado, **When** a busca a
   encontra em outro módulo, rota, migration ou teste, **Then** ela é registrada
   como implementada com o local real, sem inferir ausência.
3. **Given** uma capacidade sem evidência, **When** a busca foi documentada e
   conclusiva no escopo definido, **Then** o status é `not_found` com evidência
   negativa; se a busca não foi conclusiva, o status é `uncertain`.
4. **Given** o inventário e a especificação base, **When** um revisor compara os
   dois, **Then** divergências de escopo, status ou contrato estão registradas.

---

### User Story 2 - Fluxos financeiros críticos documentados (Priority: P1)

Como autor de uma Feature que altera sincronização, reconciliação ou faturas,
quero o comportamento atual dos fluxos `SYNC_CONNECTION`, `RECONCILE` e
`RECALCULATE_INVOICE` documentado, para preservar idempotência, estados e
invariantes financeiras.

**Why this priority**: esses fluxos carregam dados bancários e recálculos de
fatura. Alterá-los sem conhecer o caminho real é risco direto de duplicação,
perda de histórico ou divergência de saldo.

**Independent Test**: seguir cada registro de fluxo do gatilho até o teste ou
evidência correspondente e identificar pelo menos um ponto de extensão.

**Acceptance Scenarios**:

1. **Given** um fluxo documentado, **When** um revisor o percorre, **Then**
   encontra gatilho, ator, pré-condições, sequência, transições de estado,
   idempotência/deduplicação, retry/backoff, cancelamento/timeout, modos de
   falha, auditoria/observabilidade, testes e pontos de extensão.
2. **Given** um fluxo nominal sem enfileiramento ou handler dedicado, **When** a
   evidência mostrar que ele é vestigial ou executado por outro caminho,
   **Then** o registro aponta o caminho observado e marca o fluxo nominal como
   `uncertain` ou `not_found`.
3. **Given** qualquer afirmação em um registro de fluxo, **When** ela é
   revisada, **Then** está classificada como observada, inferida ou hipótese e
   cita arquivo, teste ou documento de origem.

---

### User Story 3 - Invariantes financeiras e pontos de extensão (Priority: P1)

Como revisor financeiro, quero cada invariante do roadmap e da especificação base
mapeada para a implementação, os testes e as lacunas atuais, para que as próximas
Features não quebrem a correção financeira.

**Why this priority**: F01–F09 alteram transações, faturas, reconciliação,
orçamento e recorrência. As invariantes são não negociáveis e precisam de uma
linha de base explícita.

**Independent Test**: selecionar cinco invariantes, localizar a regra no código
e o teste correspondente, e verificar se lacunas e riscos estão explícitos.

**Acceptance Scenarios**:

1. **Given** uma invariante do roadmap, **When** ela é inventariada, **Then**
   possui status `covered`, `partial`, `not_covered` ou `uncertain`, evidência,
   teste, risco e ponto de extensão.
2. **Given** uma regra implementada sem teste relevante, **When** o status é
   atribuído, **Then** ela é `partial`, não `covered`.
3. **Given** uma regra com origem no provedor, valor efetivo local e correção do
   usuário, **When** o registro é revisado, **Then** a precedência entre essas
   camadas está explícita.
4. **Given** a F00, **When** uma invariante parece incorreta, **Then** a
   evidência é registrada como risco ou pergunta aberta; a regra não é alterada.

---

### User Story 4 - Baseline visual reproduzível (Priority: P2)

Como revisor de UX ou designer, quero uma baseline visual das rotas principais
em desktop, tablet e mobile, com temas claro e escuro quando aplicáveis, para
comparar mudanças futuras sem redesenhar a interface agora.

**Why this priority**: as mudanças visuais pertencem a F03 e F05, mas precisam de
um "antes" confiável. A captura é evidência, não redesign.

**Independent Test**: executar o comando documentado de screenshots em um clone
limpo; o manifesto e as imagens devem corresponder à matriz planejada, usando
fixtures sintéticas.

**Acceptance Scenarios**:

1. **Given** a matriz de rotas principais, **When** a baseline é gerada,
   **Then** cobre desktop 1280/1440, tablet 768, mobile 360/390, tema claro em
   todas as rotas e tema escuro ao menos em desktop para as rotas principais,
   com exceções justificadas.
2. **Given** uma captura, **When** o manifesto é consultado, **Then** ele
   registra rota, viewport, tema, fixture, estado, arquivo, data, commit e
   comando de reprodução.
3. **Given** as imagens e fixtures, **When** são revisadas, **Then** não contêm
   dados pessoais reais, credenciais, tokens, Item IDs ou valores sensíveis.
4. **Given** um problema visual observado, **When** ele é registrado, **Then**
   inclui rota, viewport, tema, descrição e evidência, sem correção ou redesign.
5. **Given** uma captura impossível, **When** a baseline é encerrada, **Then** o
   bloqueio e o comando exato estão registrados, sem omissão silenciosa.

---

### User Story 5 - Baseline de build, testes e CI (Priority: P2)

Como mantenedor, quero um registro reproduzível de build, testes e CI, para
distinguir falhas preexistentes de regressões introduzidas por Features futuras.

**Why this priority**: os portões de qualidade dependem de saber o que já passa,
o que já falha e o que não pode ser executado no ambiente atual.

**Independent Test**: repetir os comandos documentados no mesmo ambiente e
comparar resultados, durações e limitações registradas.

**Acceptance Scenarios**:

1. **Given** uma execução de baseline, **When** o relatório é consultado,
   **Then** contém comando, ambiente, versões, commit, data, duração, resultados,
   contagens de pass/fail/skip e falhas conhecidas.
2. **Given** uma verificação executada apenas no CI, **When** o relatório é
   consultado, **Then** ela é marcada como CI-only, com workflow e job de origem.
3. **Given** uma verificação não executada, **When** o relatório é encerrado,
   **Then** o motivo, o bloqueio e o comando exato estão registrados; ela não é
   apresentada como aprovada.
4. **Given** uma falha preexistente ou instável, **When** o baseline é
   registrado, **Then** ela é isolada e não é corrigida na F00.

---

### User Story 6 - Decisões registradas apenas quando necessárias (Priority: P3)

Como mantenedor, quero ADRs curtos somente para decisões que precisam ser
registradas agora, para orientar as próximas Features sem prescrever arquitetura
especulativa.

**Why this priority**: a maior parte da F00 é evidência. ADRs em excesso
transformariam a baseline em um plano arquitetural prematuro.

**Independent Test**: revisar cada ADR criado; ele deve conter contexto, decisão,
alternativas, consequências e evidência, e não deve registrar fatos já resolvidos.

**Acceptance Scenarios**:

1. **Given** uma decisão necessária para tornar a baseline reproduzível ou
   desbloquear uma Feature futura, **When** o ADR é criado, **Then** ele contém
   contexto, decisão, alternativas, consequências, evidência, data e status.
2. **Given** uma questão apenas informativa ou já decidida no código, **When** a
   F00 é encerrada, **Then** ela é registrada como inventário, risco ou pergunta
   aberta, não como ADR.
3. **Given** que nenhuma decisão é necessária, **When** a F00 é encerrada,
   **Then** o pacote registra "nenhum ADR necessário" com a justificativa.

---

### Edge Cases

- A capacidade existe com outro nome, em outro módulo, em uma migration ou em um
  teste; a busca deve cobrir sinônimos e não declarar ausência por nomenclatura.
- `RECALCULATE_INVOICE` aparece no tipo de job, mas não foi localizado um
  enfileiramento/handler dedicado na varredura inicial; o fluxo deve ser
  confirmado e documentado, incluindo o caminho real de recálculo por serviço,
  evento ou listener.
- Um teste é ignorado por falta de Docker, Testcontainers, navegador Playwright
  ou rede; deve ser registrado como não executado, com o bloqueio exato.
- O CI não pode ser disparado localmente; a baseline usa a definição dos
  workflows e, se disponível, o histórico de execuções, marcando a origem.
- Uma rota ou estado não pode ser capturado por falha de build, sessão ou
  fixture; a lacuna deve ser registrada com comando e motivo.
- Uma fixture sintética não cobre um estado financeiro relevante; a lacuna deve
  ser registrada, sem substituir por dados reais.
- O roadmap está incompleto ou divergente do código; a evidência do repositório
  prevalece e a divergência é registrada.
- Documentos podem conter recomendações conflitantes entre si ou com o código
  (por exemplo, TLS versus `lan-http`); a baseline registra a contradição e a
  decisão vigente, sem reescrever a arquitetura.
- Referências a ADRs existem, mas os arquivos correspondentes não foram
  localizados; isso é uma lacuna documental, não uma autorização para inventar a
  decisão original.
- O commit ou a árvore de trabalho muda durante a auditoria; a baseline deve
  registrar o SHA e o estado, e revalidar as evidências afetadas.
- Contagens de testes, rotas ou migrations podem variar; o baseline registra a
  data e o commit, não apenas números.

## Requirements *(mandatory)*

### Baseline Conventions

**Status de capacidade**

| Status | Significado | Evidência mínima |
| --- | --- | --- |
| `implemented` | Capacidade presente no código, contrato ou interface, com fluxo identificável. | Arquivo, rota, migration ou teste relevante. |
| `partial` | Parte das camadas ou do fluxo existe, ou falta teste/cobertura relevante. | O que existe + lacuna explícita. |
| `not_found` | Nenhuma evidência no escopo de busca documentado. | Termos, caminhos e evidência negativa. |
| `uncertain` | Evidência insuficiente, contraditória ou busca inconclusiva. | Pergunta aberta e próximo passo. |

**Classificação de evidência**

| Classe | Significado | Exigência |
| --- | --- | --- |
| `observed` | Lido ou executado no commit registrado. | Caminho, comando ou teste. |
| `inferred` | Derivado de evidência observada, sem execução direta. | Base da inferência + o que falta confirmar. |
| `hypothesis` | Possibilidade ainda não verificada. | Próximo passo para confirmar/refutar. |

`not_found` não é prova de impossibilidade. `partial` não é `implemented`.
Inferência não é observação.

**Protocolo de busca.** A busca por capacidade DEVE cobrir, no mínimo,
`server/src/main/java`, `server/src/test/java`, `client/src`, `client/e2e`,
`client/screenshots`, `specs/001-finance`,
`server/src/main/resources/db/migration`, `.github/workflows`, `docs/` e
arquivos de configuração. Para cada termo, registrar sinônimos em português e
inglês, caminhos pesquisados, ocorrências e conclusão. A ausência de um módulo
com o nome esperado não é evidência de ausência.

### Functional Requirements

- **FR-001**: A F00 DEVE produzir um pacote de baseline com índice, commit SHA,
  branch, estado da árvore de trabalho, data, ambiente, fontes consultadas e
  links para todos os artefatos.
- **FR-002**: O pacote DEVE identificar `specs/001-finance/` como especificação
  base do produto e registrar quais artefatos foram usados como referência, sem
  reescrevê-los.
- **FR-003**: O inventário DEVE cobrir módulos de negócio do backend, áreas de
  feature do frontend, operações publicadas da API, famílias de migrations,
  suítes de teste, workflows de CI e documentos operacionais relevantes.
- **FR-004**: Cada entrada de inventário DEVE ter ID estável, capacidade, status,
  evidência, classificação (`observed`, `inferred`, `hypothesis`) e observações.
- **FR-005**: O status `not_found` SÓ DEVE ser usado com escopo de busca e
  evidência negativa documentados; caso contrário, o status DEVE ser `uncertain`.
- **FR-006**: A F00 DEVE buscar orçamento, recorrência, lançamentos programados,
  compromissos, forecasting, projeção e equivalentes em português e inglês, em
  backend, frontend, API, migrations, testes, configuração e documentação,
  registrando termos, caminhos, ocorrências e conclusão.
- **FR-007**: A busca DEVE distinguir infraestrutura de agendamento existente
  (por exemplo, jobs de sincronização, snapshots e retenção) de uma feature
  voltada ao usuário para orçamento ou recorrência.
- **FR-008**: O inventário frontend DEVE mapear rotas, navegação, páginas,
  componentes, query keys, chamadas de API e testes de cada área, com caminhos
  reais e estados relevantes.
- **FR-009**: O inventário backend DEVE mapear módulos, entidades, controllers e
  endpoints, serviços de aplicação, regras de domínio, migrations, eventos e
  listeners, consultas e testes de cada domínio.
- **FR-010**: O inventário DEVE mapear cada operação publicada da API para uma
  entrada de inventário ou para uma lacuna explícita, incluindo divergências
  entre contrato e implementação.
- **FR-011**: A F00 DEVE documentar `SYNC_CONNECTION`, `RECONCILE` e
  `RECALCULATE_INVOICE` com gatilho, ator, pré-condições, sequência, transições
  de estado, idempotência/deduplicação, retry/backoff, cancelamento/timeout,
  modos de falha, auditoria/observabilidade, testes e pontos de extensão.
- **FR-012**: Quando um fluxo nominal não tiver enfileiramento, handler ou uso
  observável, o registro DEVE apontar o caminho real e marcar o fluxo nominal
  como `uncertain` ou `not_found`, sem descrever intenção como comportamento.
- **FR-013**: Toda afirmação relevante do pacote DEVE citar fonte e ser
  classificada como `observed`, `inferred` ou `hypothesis`.
- **FR-014**: A F00 DEVE mapear cada invariante financeira do roadmap e da
  especificação base para status (`covered`, `partial`, `not_covered`,
  `uncertain`), evidência, teste, risco e ponto de extensão.
- **FR-015**: O pacote DEVE registrar riscos, lacunas, hipóteses e divergências
  entre documentos, código, fonte do provedor, valor efetivo local, correção do
  usuário e agregados.
- **FR-016**: O pacote DEVE identificar pontos de extensão observados para
  F01–F09, sem prescrever refatoração ou nova arquitetura.
- **FR-017**: A baseline visual DEVE cobrir as rotas principais em desktop
  1280/1440, tablet 768, mobile 360/390, tema claro e tema escuro ao menos em
  desktop para as rotas principais, com exceções justificadas.
- **FR-018**: Cada captura DEVE registrar rota, viewport, tema, fixture, estado,
  arquivo, data, commit e comando de reprodução em manifesto verificável.
- **FR-019**: A baseline visual DEVE usar dados sintéticos e determinísticos e
  NÃO DEVE conter dados pessoais reais, credenciais, tokens, Item IDs, payloads
  bancários ou valores/descrições sensíveis.
- **FR-020**: A F00 DEVE registrar problemas visuais observados por rota,
  viewport e tema, sem corrigi-los ou redesenhar a interface.
- **FR-021**: Capturas ou estados não produzidos DEVEM ser registrados com
  bloqueio e comando exato; nenhuma evidência pode ser fabricada ou omitida.
- **FR-022**: A baseline de qualidade DEVE registrar comandos e resultados do
  backend, incluindo build, testes unitários, integração, ArchUnit, migrations,
  análise estática e cobertura quando executáveis.
- **FR-023**: A baseline de qualidade DEVE registrar comandos e resultados do
  frontend, incluindo verificação de contrato, tipos, lint, formatação, testes,
  build, E2E e screenshots quando executáveis.
- **FR-024**: A F00 DEVE inventariar os workflows de CI, seus gatilhos, jobs,
  comandos, artefatos, permissões e diferenças em relação à execução local.
- **FR-025**: Verificações não executadas, bloqueadas ou indisponíveis DEVEM ser
  registradas com motivo e comando exato; NÃO DEVEM ser reportadas como
  aprovadas.
- **FR-026**: Falhas preexistentes, testes instáveis e limitações de ambiente
  DEVEM ser registrados separadamente e NÃO DEVEM ser corrigidos na F00.
- **FR-027**: ADRs DEVEM ser criados somente quando uma decisão for necessária
  para tornar a baseline reproduzível ou desbloquear uma Feature futura, com
  contexto, decisão, alternativas, consequências, evidência, data e status.
- **FR-028**: O pacote DEVE incluir um resumo de guardrails para F01–F09,
  cobrindo preservação de sync/reconciliação/faturas/importação, migrations
  imutáveis, isolamento por usuário, proteção de dados, contrato de API e
  evidência antes de reescrita.
- **FR-029**: A F00 NÃO DEVE alterar comportamento de produto, código de
  aplicação, migrations, contrato OpenAPI, interface ou deployment; a entrega é
  limitada a documentação, evidência e ADRs necessários.
- **FR-030**: O pacote DEVE ter seções e IDs estáveis, além de um sumário de
  blockers e riscos, para que F01–F09 possam citá-lo sem repetir a auditoria.

### Key Entities

- **Pacote de Baseline**: conjunto versionado de evidências e documentos da F00;
  atributos: commit, branch, estado da árvore, data, ambiente, índice e artefatos.
- **Entrada de Inventário**: capacidade ou área auditada; atributos: ID, nome,
  status, evidência, classificação, lacunas e observações.
- **Registro de Fluxo**: documentação de um fluxo crítico; atributos: nome,
  gatilho, atores, estados, idempotência, falhas, testes e pontos de extensão.
- **Registro de Invariante**: invariante financeira mapeada; atributos: ID,
  status, evidência, teste, risco e ponto de extensão.
- **Captura Visual**: imagem ou estado catalogado; atributos: rota, viewport,
  tema, fixture, arquivo, data e commit.
- **Execução de Qualidade**: comando ou workflow executado; atributos: comando,
  ambiente, resultado, duração, contagens e bloqueios.
- **ADR**: decisão registrada; atributos: contexto, decisão, alternativas,
  consequências, evidência, data e status.
- **Risco ou Blocker**: item que limita a baseline ou uma fase futura;
  atributos: descrição, impacto, evidência, owner e próximo passo.

### Dependencies

- Roadmap estratégico, guia operacional e especificação base do produto.
- Documentos de arquitetura, operação, segurança, acessibilidade, features e
  telas.
- Harness de screenshots e fixtures sintéticas existentes.
- Ambiente com Java/Maven, Node/npm, Docker/Testcontainers e Playwright para as
  verificações executáveis.
- Definições dos workflows de CI e, quando disponível, histórico de execuções.
- Nenhum serviço bancário real é necessário para a baseline visual ou de
  qualidade; dados sensíveis não são dependência.

## Out of Scope

- Implementar qualquer funcionalidade de F01–F09.
- Refatorar módulos, renomear domínios ou alterar arquitetura.
- Redesenhar telas, componentes ou navegação.
- Alterar comportamento, contrato, migrations, banco ou deployment.
- Corrigir falhas preexistentes, testes instáveis ou problemas visuais.
- Adicionar ou alterar testes de produto; a baseline apenas executa e registra os
  testes existentes.
- Reabrir a validação do uso familiar.
- Executar uma auditoria de segurança completa ou teste de penetração.
- Prescrever a solução técnica de orçamento, recorrência, busca ou observabilidade.
- Criar módulos de orçamento ou recorrência antes de provar ausência ou
  localização alternativa no inventário.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% dos módulos de negócio do backend, das áreas de feature do
  frontend e das suítes de teste estão inventariados com status e ao menos uma
  evidência ou nota explícita de ausência.
- **SC-002**: 100% das operações publicadas da API estão mapeadas para uma entrada
  de inventário ou para uma lacuna explícita.
- **SC-003**: A busca por orçamento, recorrência, lançamentos programados,
  compromissos e forecasting registra termos, caminhos, ocorrências e conclusão;
  um revisor consegue reproduzi-la com os comandos documentados.
- **SC-004**: Os três fluxos críticos têm registros completos; cada passo pode ser
  rastreado até arquivo, teste ou documento, e caminhos ambíguos ou vestigiais
  estão explicitamente marcados.
- **SC-005**: 100% das invariantes financeiras do roadmap e da especificação
  base têm status, evidência, risco e ponto de extensão; lacunas não são
  apresentadas como cobertas.
- **SC-006**: A matriz visual planejada está 100% capturada ou possui bloqueio
  documentado; o manifesto permite reproduzir a baseline a partir do commit.
- **SC-007**: O baseline de qualidade registra comandos, ambiente e resultados;
  uma segunda execução reproduz o mesmo resultado determinístico ou explica a
  diferença.
- **SC-008**: 100% das afirmações relevantes estão classificadas como observadas,
  inferidas ou hipóteses; nenhuma ausência é declarada sem escopo de busca.
- **SC-009**: Zero alterações em código de produto, migrations, contrato
  publicado da API, interface ou deployment; apenas documentação, evidência e
  ADRs necessários.
- **SC-010**: Um autor de Feature futura responde a cinco perguntas
  representativas de F01–F09 usando apenas o pacote de baseline, sem reabrir a
  auditoria integral (por exemplo: onde está o metadado de atualização; como a
  fatura é recalculada; se existe orçamento; como a busca lida com criptografia;
  qual teste cobre transferências).
- **SC-011**: O pacote registra commit, data e ambiente suficientes para um
  revisor identificar exatamente o estado do código descrito.
- **SC-012**: Nenhuma captura, fixture, log ou artefato de baseline contém dados
  pessoais reais, credenciais, tokens, Item IDs, payloads bancários ou valores
  financeiros sensíveis.
- **SC-013**: Todo risco ou blocker tem impacto, evidência e próximo passo
  registrados; itens sem evidência suficiente aparecem como `uncertain`.
- **SC-014**: 100% dos itens `not_found` e `uncertain` têm escopo de busca ou
  pergunta aberta e próximo passo documentados.
- **SC-015**: 100% dos workflows de CI estão inventariados com gatilhos, jobs,
  comandos, artefatos e permissões, e as diferenças entre execução local e CI
  estão explícitas.
- **SC-016**: O pacote contém um resumo de guardrails para F01–F09, com as
  restrições de preservação e a evidência que fundamenta cada um.
- **SC-017**: Todo ADR criado contém contexto, decisão, alternativas,
  consequências, evidência, data e status; se nenhum ADR for necessário, a
  justificativa está registrada.

## Assumptions

- A F00 é uma auditoria documental e de execução controlada; não altera o
  produto e não antecipa decisões de arquitetura das fases seguintes.
- `specs/001-finance/` é a especificação base aprovada e deve ser referenciada,
  não substituída.
- O roadmap estratégico é um snapshot; o guia operacional complementa a F00 e o
  código atual prevalece quando houver divergência. Divergências serão
  registradas com evidência.
- A matriz visual parte das rotas e estados já catalogados no repositório. Rotas
  ou estados adicionais só entram se representarem um fluxo financeiro central.
- O harness de screenshots existente é a fonte preferencial de dados sintéticos;
  nenhuma captura usará o banco local ou uma sessão real.
- Testes que dependem de Docker, Testcontainers, Playwright, rede ou CI podem
  não ser executáveis em todos os ambientes; no ambiente verificado em
  2026-11-22, as ferramentas principais estão presentes e o baseline registrará
  eventuais bloqueios.
- Falhas preexistentes e testes instáveis são evidência de baseline, não itens
  de correção da F00.
- A varredura inicial encontrou `RECALCULATE_INVOICE` no tipo de job, mas não um
  enfileiramento ou handler dedicado; a F00 deve confirmar o caminho real e
  registrar a conclusão, sem assumir que o fluxo está ativo.
- Não foi localizado um diretório de ADRs; referências a ADR-0004 e ADR-0005
  aparecem em documentos existentes. A F00 deve registrar essa lacuna antes de
  criar novos ADRs.
- A branch de trabalho é `chore/roadmap-f00-baseline` e o diretório da Feature é
  `specs/002-baseline-inventory`; o número do diretório é independente do
  identificador F00.
- A baseline é um snapshot datado. Atualizações posteriores devem registrar novo
  commit, data e delta, em vez de reescrever silenciosamente a evidência antiga.
