# Feature Specification: Transações, busca global e categorização rápida

**Feature Branch**: `006-transactions-search-categorization`

**Created**: 2026-11-24

**Status**: Draft

**Input**: Criar a Feature F04 — Transações, busca global e categorização rápida. Permitir encontrar qualquer movimentação do histórico do usuário, compreender a classificação, corrigir categorias sem navegação excessiva e resolver exceções de reconciliação com confiança, preservando a criptografia dos dados, o isolamento por usuário e as invariantes financeiras da baseline de 2026-11-22.

## Contexto e baseline de referência

Esta especificação parte do snapshot de **2026-11-22** (commit
`a6eef76310483596b8be504a909191811ec31b50`) do pacote
`specs/002-baseline-inventory/baseline/`. O snapshot permanece intacto; o delta da branch corrente é
registrado abaixo, conforme `G8` e `G9`.

A branch corrente (`feature/roadmap-f04-transactions`, HEAD
`104fb2f7161160fc4fd2cc1b8de9e05109325545`, de **2026-11-24**) já contém as Features F01
(qualidade, frescor e cobertura), F02 (jornada de instituições conectadas) e F03 (navegação e
Dashboard simplificados). O contrato OpenAPI corrente tem **65 paths e 88 operações**, contra 64
paths e 87 operações do snapshot (`INV-031`). As migrations atuais vão até `V021`; a baseline
documentava `V001`–`V019`. Nenhuma evidência histórica é reescrita.

### IDs de baseline pertinentes

| ID | Relação com a F04 | Como a F04 usa |
| --- | --- | --- |
| `INV-005` | Módulo `transactions`: importação, consulta, correção e lançamento manual. | A F04 evolui a consulta e a correção de categoria; preserva deduplicação por identidade externa, idempotência das mutações e precedência da correção do usuário. |
| `INV-006` | Módulo `categories`: CRUD, taxonomia e consolidação. | A F04 reutiliza a taxonomia e as categorias ativas; não altera o significado das categorias nem cria uma taxonomia paralela. |
| `INV-010` | Módulo `reconciliation`: sugestão, confirmação e rejeição de movimentos internos. | A F04 muda a apresentação e a fila de pendências; a decisão de confirmar ou rejeitar continua explícita e humana. |
| `INV-022` | Frontend de transações: lista, filtros, detalhe, correção e entrada manual. | A F04 evolui a hierarquia da lista e substitui a busca local; preserva filtros na URL, detalhe, correção e lançamento manual. |
| `INV-031` | Contrato OpenAPI 3.1 com 64 paths e 87 operações no snapshot. | A F04 estende o contrato para busca, contagem, origem de classificação, regras, prévia e operações em lote; exige `openapi:check` limpo. |
| `INV-FIN-001` | Decimal exato, valor assinado, tipo coerente e transferência fora de receita/despesa. | Busca, categorização e lote não recalculam valores, sinais ou moedas; não convertem transferência em receita/despesa. |
| `INV-FIN-003` | Transferência entre contas próprias e pagamento de fatura não são receita/despesa; duas pernas. | A confirmação de reconciliação continua sendo o único caminho para tratar um par como interno; categoria não pode contradizer essa natureza. |
| `INV-FIN-004` | Todo total é igual à soma do drill-down. | Filtros e busca da F04 não podem divergir da projeção usada pelos relatórios (`RISK-004`). |
| `INV-FIN-005` | Reembolso vinculado reduz a despesa uma única vez; vínculo é `partial` quando o reembolso chega antes da compra. | A F04 preserva vínculos existentes e adiciona regressão; a lacuna `RISK-001` não é corrigida silenciosamente. |
| `INV-FIN-006` | `PENDING` fica fora dos totais e vira `POSTED` no mesmo registro. | A busca mostra pendentes com estado explícito; lote e regras não alteram status; pendentes nunca entram em totais. |
| `INV-FIN-007` | Correção do usuário prevalece e o valor original é preservado. | É a invariante central da F04: override manual de categoria sobrevive à reimportação e à sincronização mensal. |
| `INV-FIN-008` | Sincronização não duplica nem remove correção. | Reprocessar a mesma janela e rodar regras sobre os mesmos dados deve ser idempotente. |
| `INV-FIN-015` | Isolamento por usuário em leitura, escrita, exportação e relatórios. | Toda busca, regra, prévia, lote e fila de reconciliação é escopada pelo usuário autenticado; recurso alheio retorna 404. |
| `INV-FIN-016` | Moeda diferente de BRL fora dos totais, com motivo visível. | Busca, prévia de lote e reconciliação nunca convertem moeda nem somam moedas distintas (`RISK-005`). |
| `INV-FIN-025` | Campos sensíveis cifrados e autenticados. | Descrição e valor efetivos continuam cifrados; o índice de busca não pode introduzir texto puro. |
| `INV-FIN-026` | Sem segredo, PII ou valor financeiro em log, erro ou exportação. | Termos de busca, descrições, valores e tokens não aparecem em logs, métricas, auditoria ou mensagens de erro. |
| `FLOW-RECONCILE` | Job mensal de reconciliação com janela de 12 meses, mesma fila e deduplicação do sync. | A F04 não altera a fila nem a janela; comprova que o override manual sobrevive ao job mensal. |
| `RISK-001` | Reembolso anterior à compra não é revinculado. | Permanece aberto; a F04 não promete revinculação e adiciona teste de não regressão. |
| `RISK-004` | Filtro novo pode quebrar a igualdade total↔drill-down. | O filtro de busca/categoria deve usar a mesma semântica de relatórios ou ser explicitamente de lista, sem alterar totais. |
| `RISK-005` | Multi-moeda pode ocultar o motivo da exclusão. | A F04 mantém a sinalização de moeda e nunca mistura valores no preview. |
| `RISK-006` | Reembolso `partial` pode afetar relatório. | A F04 não altera o tratamento de reembolso; a regressão cobre que categorização e lote não mexem no vínculo. |

### Guardrails aplicados

| Guardrail | Aplicação na F04 |
| --- | --- |
| `G4` — Migrations imutáveis | Nenhuma migration aplicada (`V001`–`V021`) será editada. Índice de busca, regras e histórico de lote exigem novas migrations sequenciais, compatíveis com banco vazio e já migrado, cobertas por `MigrationIT`. O número é escolhido no plano. |
| `G5` — Isolamento por usuário | `user_id` vem exclusivamente da sessão. Busca, sugestão de semelhantes, prévia, lote, regras, reversão e reconciliação filtram pelo usuário; nenhuma fixture representa usuário real. Testes com dois usuários cobrem leitura e mutação. |
| `G6` — Proteção de dados e segredos | Nenhum texto de descrição, valor, merchant, termo de busca, segredo, token de autenticação, Item ID integral ou payload bancário em código, teste, log, screenshot, telemetria ou baseline. Fixtures sintéticas e dados mascarados. |
| `G7` — Contrato de API explícito | Toda nova operação ou campo atualiza `specs/001-finance/contracts/openapi.yaml`, regenera `client/src/lib/api/schema.d.ts` e mantém `npm run openapi:check` limpo. Erros usam `ProblemDetail` com código estável. |
| `G8` — Evidência antes de reescrita | A substituição da busca local cita `INV-005`, `INV-022`, `INV-031`, os fatos confirmados e os testes `Transactions.test.tsx` e `TransactionQueryService`. A reconciliação cita `INV-010`, `FLOW-RECONCILE`, `InternalMatchIT` e `ReconciliationPage.test.tsx`. |
| `G9` — Snapshot datado | O snapshot de 2026-11-22 permanece; o delta de F01–F03 e desta feature é registrado com commit e data, sem reescrever a evidência anterior. |
| `RISK-001`/`RISK-006` | A lacuna de reembolso não é corrigida na F04. A feature adiciona regressão de que busca, correção de categoria, regras e lote não alteram `related_transaction_id`, sinal ou valor efetivo. |
| `RISK-004` | A busca é uma consulta de lista, não um novo total. Se algum filtro alimentar relatórios, a projeção deve ser a mesma de `ReportingService`; `FinalInvoiceIT.resumoCategoriasSerieEEntriesUsamAMesmaProjecao` permanece como regressão. |
| `RISK-005` | Toda tela e prévia que lide com mais de uma moeda deve mostrar a moeda por item e explicar a exclusão de não-BRL dos totais. Nenhuma conversão implícita. |

### Fatos confirmados na branch corrente

| Fato | Evidência atual | Implicação para a F04 |
| --- | --- | --- |
| A busca textual é local no navegador e só alcança páginas já carregadas e decifradas. | `client/src/features/transactions/pages/TransactionsPage.tsx:79-89` filtra `loaded`; o placeholder é “Buscar carregadas”; o aviso diz “Busca local em N transação(ões) carregada(s)”. | A F04 substitui esse comportamento por busca global e remove o texto que sugere cobertura total. |
| Um teste fixa o comportamento limitado. | `client/src/features/transactions/__tests__/Transactions.test.tsx:165` — “busca apenas nos registros carregados”. | O teste deve ser substituído por cenário de resultado fora da primeira página; a F04 não pode manter a expectativa antiga. |
| `GET /transactions` não tem parâmetro `q` e não busca descrição. | `TransactionController.list` aceita `cursor`, `limit`, `accountId`, `categoryId`, `status`, `type`, `origin`, `from`, `to`, `minAmount`, `maxAmount`; OpenAPI em `/transactions`. | O contrato será estendido no plano com busca textual, contagem e estado de cobertura; o endpoint não pode prometer parâmetro que não existe. |
| A faixa de valores é resolvida no servidor com decifragem e varredura por páginas. | `TransactionQueryService` valida a faixa, decifra `amount_effective` e reúne `limit + 1` correspondências para manter `hasMore`/`nextCursor`. | A busca textual deve combinar com esse caminho sem quebrar cursor, contagem ou ordenação. Não criar índice em claro para valor. |
| Não existe busca global server-side de descrição, nem coluna em texto puro. | `evidence/reuse-validation.md` seção 4; `INV-005`; `INV-FIN-025`. | O índice de busca é uma decisão de segurança nova (`INV-05` do roadmap), com threat model e backfill antes de ser prometido. |
| A correção de categoria já existe dentro da transação. | `TransactionCorrectionService` valida a categoria ativa, grava `categoryId`, chama `markEdited("category")` e registra a correção. | A F04 não recria a correção; melhora o acesso na lista, a origem da classificação e as ações em lote. |
| A reimportação preserva categoria editada. | `TransactionImportService` e `ImportCategoryResolver` verificam `hasEdited("category")`; `ImportIntegrityIT` e `TransactionCorrectionIT` cobrem correção. | A precedência existente é a base de `INV-FIN-007`; regras e lote devem respeitá-la, não substituí-la. |
| Não há origem de classificação registrada. | Não existe `category_source`, `USER_OVERRIDE`, `USER_RULE` ou `DEFAULT_TAXONOMY` no backend nem no frontend. | A F04 introduz a origem observável (`PROVIDER`, `DEFAULT_TAXONOMY`, `USER_RULE`, `USER_OVERRIDE`) e a explica no detalhe. |
| Não há regras locais de categorização, seleção múltipla, prévia em lote ou desfazer. | Não há endpoints, componentes ou testes correspondentes; a lista atual não tem checkbox. | A F04 cria essas capacidades sem depender de IA ou serviço externo. |
| A reconciliação já mostra as duas pernas, a diferença e uma disclosure técnica. | `ReconciliationPage.tsx` mostra “Saída/Entrada”, diferença, `Confiança`, `Critérios` e `Motivo`; `ReconciliationPage.test.tsx` cobre confirmação e bloqueio. | A F04 evolui a linguagem financeira, garante resolução das pernas antigas e mantém a decisão explícita. |
| A reconciliação resolve as pernas a partir das 100 transações mais recentes. | `ReconciliationPage.tsx` chama `transactionsApi.transactions({ limit: 100 })`; não há `GET /transactions/{id}` no backend, apesar do path existir no OpenAPI para `PATCH`/`DELETE`. | A F04 deve garantir que qualquer par pendente abra as duas transações, inclusive antigas, sem depender da primeira página. |
| Sugestões rejeitadas não são reapresentadas pelo mesmo critério. | `InternalMatchService.suggest` ignora `REJECTED` ao varrer correspondências existentes. | Preservar a decisão e o comportamento de rejeição; mudança de critério, se ocorrer, deve ser explicada. |
| Os filtros atuais vivem na URL; o termo de busca não. | `client/src/features/transactions/filters.ts` serializa `accountId`, `categoryId`, `status`, `type`, `origin`, `from`, `to`, `minAmount`, `maxAmount`; `search` é estado local. | A F04 coloca o termo na URL e preserva filtros em back/forward e link restaurável. |
| A busca de categorias é local e pertence à gestão de categorias. | `CategoriesPage` busca por nome localmente; não é escopo da F04 mudar essa tela. | A F04 reutiliza categorias ativas e sua taxonomia, sem transformar a gestão de categorias em busca global. |
| O QA do snapshot tem falhas preexistentes no backend. | `QA-001`: 352/355 aprovados, com `KF-001`–`KF-003` em `InvoiceIT`; `QA-002`: 210 testes frontend; `QA-004`: 91 execuções E2E; `QA-005`: contrato limpo. | A F04 não corrige nem agrava `KF-001`–`KF-003`; qualquer falha nova bloqueia a entrega. |

### Lacunas confirmadas

- Não há busca textual global sobre o histórico, apenas filtro local das páginas carregadas.
- Não há índice de busca compatível com os campos cifrados, nem estratégia de backfill, rotação ou threat model.
- Não há origem de classificação por transação, nem explicação de qual regra/caminho definiu a categoria.
- Não há regras locais determinísticas, prioridade, desativação ou reversão.
- Não há seleção múltipla, prévia, confirmação de conjunto afetado ou desfazer em lote.
- A reconciliação pode exibir “uma das transações não está disponível” quando a perna está fora das 100 mais recentes.
- `RISK-001` e `RISK-006` permanecem abertos e não serão fechados por esta feature.

### Rastreabilidade com a Fase 04 do roadmap

| Item da Fase 04 | Cobertura nesta especificação |
| --- | --- |
| `F04.1` — nova hierarquia da lista e metadados no detalhe | US1, US2; FR-009–FR-018, FR-105–FR-110; SC-006, SC-016 |
| `F04.2` — busca backend global, índice, backfill e filtros | US1; FR-001–FR-021, FR-077–FR-092; SC-001–SC-005, SC-015, SC-019 |
| `F04.3` — regras locais, correção direta, semelhantes, lote e reversão | US2–US4; FR-022–FR-063; SC-006–SC-009, SC-013 |
| `F04.4` — reconciliação como exceção contextual | US5; FR-064–FR-076; SC-010–SC-011, SC-020 |
| `F04.5` — testes obrigatórios | Edge Cases, FR-114, SC-001–SC-020 |

### Terminologia

- **Busca global**: consulta textual sobre todo o histórico autorizado do usuário, independente de
  páginas já carregadas no navegador.
- **Índice de busca compatível com cifra**: projeção de tokens derivados de forma determinística sob
  segredo, sem persistir descrição, merchant ou valor em texto puro. Também chamado de índice cego
  ou blind index.
- **Categoria efetiva**: categoria exibida e usada para agregações depois de aplicar a precedência
  de classificação.
- **Origem da classificação**: caminho que definiu a categoria: `PROVIDER`, `DEFAULT_TAXONOMY`,
  `USER_RULE` ou `USER_OVERRIDE`.
- **Override manual**: correção explícita de categoria feita pelo usuário; tem precedência máxima e
  sobrevive à reimportação.
- **Regra local**: condição determinística criada pelo usuário para atribuir categoria a transações
  futuras ou elegíveis, sem IA e sem serviço externo. O “padrão de descrição” é uma frase normalizada
  contida como tokens contíguos, nunca uma expressão regular.
- **Transações semelhantes**: conjunto derivado deterministicamente de uma transação de referência
  (merchant/descrição normalizada, conta, tipo/direção), exibido antes de qualquer alteração.
- **Prévia (preview)**: resultado somente-leitura que mostra quantidade, amostra, campos afetados,
  moedas, estados e registros protegidos antes da confirmação.
- **Ação em lote**: alteração de categoria aplicada a mais de uma transação após prévia e
  confirmação explícita.
- **Reversão**: desfazer a última ação em lote dentro de janela definida ou restaurar uma correção
  anterior pelo histórico, preservando a auditoria.
- **Fila de reconciliação**: lista de pares pendentes que exigem decisão do usuário; não é um job de
  sincronização e não se confunde com `FLOW-RECONCILE`.
- **Par pendente**: sugestão de movimento interno entre duas pernas, com valor, contas, datas,
  diferença e motivo, aguardando confirmação ou rejeição.
- **Cobertura da busca**: estado que informa se o índice já cobre todo o histórico; enquanto não
  cobrir, a interface não pode afirmar busca global completa.

## Clarifications

### Session 2026-11-24

- Q: Qual nível de vazamento residual o índice de busca cega pode aceitar para viabilizar a busca global? → A: Índice cego com HMAC por usuário; aceitar e documentar o vazamento residual de igualdade/frequência, com limites de consulta e sem promessa de conhecimento zero.
- Q: A busca textual deve também encontrar pelo nome da conta ou da categoria, como a busca local faz hoje, ou esses campos devem continuar apenas como filtros estruturados? → A: Busca textual apenas em descrição efetiva, descrição original e merchant; conta, categoria, tipo e status permanecem filtros estruturados e renomear contas ou categorias não exige reindexação.
- Q: Quando uma regra local usar “padrão de descrição”, que tipo de correspondência ela deve aceitar? → A: Frase normalizada contida como tokens contíguos, sem expressão regular; a regra também pode usar token exato, merchant, conta e tipo/direção.
- Q: Quando uma ação em lote falhar em parte dos registros, ela deve ser tudo-ou-nada ou aplicar por registro com resultado explícito? → A: Aplicação por registro, com resultado explícito por transação, idempotência e ausência de falso sucesso.
- Q: A F04 deve preservar os critérios atuais de sugestão de reconciliação ou redefinir tolerância, janelas e score? → A: Preservar os critérios e o score atuais; a F04 apenas melhora a fila, a linguagem financeira e a disclosure do critério/versão.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Encontrar qualquer movimentação do histórico (Priority: P1)

Uma pessoa lembra de uma compra antiga pelo nome do estabelecimento ou por parte da descrição, mas
não lembra o mês nem a conta. Ela abre Transações, digita o termo, combina com período, conta,
categoria, tipo e demais filtros e encontra o lançamento, mesmo que ele nunca tenha sido carregado
naquela sessão. O resultado informa que a busca cobre todo o histórico, mostra a contagem e preserva
o termo e os filtros na URL.

**Why this priority**: hoje a busca só alcança as páginas já carregadas e pode levar a pessoa a
concluir, incorretamente, que uma transação não existe. Corrigir essa promessa é o núcleo da F04 e
entrega valor sozinho.

**Independent Test**: com um histórico que tenha uma transação antiga fora da primeira página e um
termo exclusivo dessa transação, buscar o termo e verificar que o resultado aparece com filtros
aplicados, contagem, estado de cobertura e URL restaurável.

**Acceptance Scenarios**:

1. **Given** existe uma transação fora das páginas já carregadas, **When** a pessoa busca um termo
   exclusivo dela, **Then** a transação é retornada e a interface informa que a busca cobre o
   histórico, não apenas o que estava carregado.
2. **Given** a pessoa aplica período, conta, categoria, tipo e termo, **When** a busca é executada,
   **Then** todos os critérios são combinados e o resultado respeita o recorte, a ordenação e a
   paginação.
3. **Given** o termo tem acento, caixa diferente ou espaços extras, **When** a pessoa busca,
   **Then** a normalização encontra o mesmo conjunto de resultados.
4. **Given** a pessoa digita dois ou mais termos, **When** a busca é executada, **Then** apenas
   registros que contenham todos os termos são retornados.
5. **Given** a busca não encontra registros, **When** o resultado chega, **Then** a interface mostra
   um estado vazio explícito, com o termo e os filtros ativos, sem sugerir que o histórico está
   vazio.
6. **Given** a pessoa recarrega a página ou usa voltar/avançar, **When** a lista é restaurada,
   **Then** termo, filtros, contagem e posição de paginação correspondem ao estado anterior.
7. **Given** o índice ainda está sendo construído, **When** a pessoa busca, **Then** a interface
   informa a cobertura parcial e não afirma que todo o histórico foi pesquisado.

---

### User Story 2 - Corrigir a categoria sem sair da transação (Priority: P1)

Uma pessoa vê uma transação classificada incorretamente e corrige a categoria diretamente na linha
ou no detalhe, sem navegar até a tela de Categorias. Depois de salvar, ela vê a nova categoria, a
origem `USER_OVERRIDE` e a classificação anterior preservada. Uma sincronização posterior não
desfaz a correção.

**Why this priority**: a correção já existe tecnicamente, mas precisa ficar acessível no fluxo
operacional e precisa explicar a classificação. É a base para reduzir correções repetitivas.

**Independent Test**: abrir uma transação na lista, alterar a categoria, confirmar, recarregar e
executar uma reimportação; a categoria corrigida permanece, a origem é `USER_OVERRIDE` e o histórico
mostra a categoria anterior.

**Acceptance Scenarios**:

1. **Given** a pessoa está na lista ou no detalhe de uma transação, **When** escolhe outra categoria
   ativa e confirma, **Then** a categoria é atualizada sem sair da página de Transações.
2. **Given** a transação já tinha categoria, **When** a correção é salva, **Then** o detalhe mostra a
   categoria anterior, a nova categoria, a origem `USER_OVERRIDE` e o motivo quando informado.
3. **Given** a pessoa tenta usar uma categoria inativa ou de outro usuário, **When** confirma,
   **Then** a operação é recusada com mensagem clara e nenhuma alteração parcial é persistida.
4. **Given** uma sincronização diária ou a reconciliação mensal reprocessa a transação, **When** a
   importação encontra uma categoria editada, **Then** a categoria do usuário prevalece e o valor
   original do provedor permanece auditável.
5. **Given** uma transação é uma transferência interna confirmada ou pagamento de fatura, **When** a
   pessoa tenta atribuir uma categoria de receita/despesa incompatível, **Then** o sistema explica o
   conflito e recusa a alteração, mantendo a natureza financeira fora de receita/despesa.
6. **Given** a pessoa abre o detalhe, **When** consulta a classificação, **Then** vê a origem
   (`PROVIDER`, `DEFAULT_TAXONOMY`, `USER_RULE` ou `USER_OVERRIDE`) e, quando houver, a regra e o
   motivo que a definiram.

---

### User Story 3 - Aplicar uma correção a transações semelhantes com prévia (Priority: P2)

Depois de corrigir uma transação, a pessoa percebe que o mesmo estabelecimento aparece várias vezes.
Ela escolhe “Aplicar a transações semelhantes”, vê a quantidade, a amostra, os estados e as moedas
afetadas, confirma somente o conjunto exibido e pode desfazer a operação dentro da janela definida.
Alternativamente, seleciona manualmente várias linhas e aplica a mesma categoria com prévia.

**Why this priority**: reduz o trabalho repetitivo e os falsos positivos, mas depende da correção
individual e da busca para ser útil.

**Independent Test**: corrigir uma transação, abrir a prévia de semelhantes, conferir quantidade e
amostra, confirmar, verificar que apenas o conjunto exibido mudou e desfazer; depois repetir com
seleção manual.

**Acceptance Scenarios**:

1. **Given** a pessoa corrigiu uma transação, **When** escolhe “Aplicar a transações semelhantes”,
   **Then** vê a quantidade total, a amostra, o critério de semelhança e os campos que serão
   alterados antes de qualquer mudança.
2. **Given** a prévia é exibida, **When** a pessoa cancela, **Then** nenhuma transação é alterada.
3. **Given** a pessoa confirma a prévia, **When** a operação conclui, **Then** apenas as transações
   do conjunto exibido recebem a categoria e o resultado informa sucesso, ignorados e falhas.
4. **Given** existem transações com override manual no conjunto candidato, **When** a prévia é
   montada, **Then** elas aparecem como protegidas e ficam fora da alteração, salvo inclusão
   explícita.
5. **Given** a pessoa seleciona linhas manualmente, **When** aplica uma categoria, **Then** a prévia
   mostra a quantidade selecionada e o lote não alcança linhas fora da seleção ou do filtro atual.
6. **Given** a operação em lote foi concluída, **When** a pessoa escolhe desfazer dentro da janela
   definida, **Then** as transações que ainda têm o valor aplicado voltam à categoria anterior e o
   histórico registra a reversão.
7. **Given** o conjunto contém moedas diferentes, **When** a prévia é exibida, **Then** os valores
   são agrupados por moeda, sem conversão nem soma entre moedas.
8. **Given** os dados mudaram entre a prévia e a confirmação, **When** a pessoa confirma, **Then** o
   sistema detecta a divergência, não aplica silenciosamente um conjunto diferente e pede nova
   prévia.

---

### User Story 4 - Criar regras locais determinísticas e reversíveis (Priority: P2)

Uma pessoa quer que o mesmo estabelecimento receba automaticamente a categoria correta nas próximas
importações. Ela cria uma regra a partir da correção, revisa as condições e a prioridade, testa o
efeito em transações antigas com prévia e pode desativar ou reverter a regra. O sistema explica por
que cada transação recebeu a categoria.

**Why this priority**: diminui a categorização manual recorrente sem depender de enriquecimento
externo, mas é uma automação e por isso deve vir depois da correção individual confiável.

**Independent Test**: criar uma regra a partir de uma correção, importar uma transação compatível,
verificar a categoria `USER_RULE` e o motivo, desativar a regra, importar outra transação e verificar
que a regra não se aplica; reverter a regra e conferir que apenas as transações ainda classificadas
por ela voltam à categoria anterior.

**Acceptance Scenarios**:

1. **Given** a pessoa corrigiu uma categoria, **When** opta por criar uma regra, **Then** o sistema
   sugere condições determinísticas (merchant/descrição normalizada, conta, tipo/direção) e exige
   revisão e confirmação antes de ativar.
2. **Given** duas regras conflitam, **When** uma transação é classificada, **Then** a ordem é
   determinística: prioridade explícita, depois maior especificidade, depois a regra mais antiga; a
   interface explica qual venceu e por quê.
3. **Given** uma transação tem override manual, **When** uma regra compatível é avaliada, **Then** o
   override prevalece e a regra não reclassifica a transação.
4. **Given** a pessoa cria ou altera uma regra, **When** solicita aplicação retroativa, **Then** vê
   uma prévia com quantidade, amostra, conflitos e transações protegidas antes de confirmar.
5. **Given** a regra é desativada, **When** novas transações são importadas, **Then** a regra não é
   aplicada; as classificações existentes permanecem até reversão explícita.
6. **Given** a regra é revertida, **When** a operação conclui, **Then** apenas as transações ainda
   classificadas por essa regra voltam à classificação anterior; overrides manuais posteriores são
   preservados.
7. **Given** a categoria de destino é desativada, **When** a regra tenta ser ativada ou aplicada,
   **Then** a operação é recusada com explicação e nenhuma transação é alterada.
8. **Given** a pessoa consulta o detalhe de uma transação, **When** a categoria veio de uma regra,
   **Then** vê o nome da regra, a prioridade e a condição que correspondeu, sem expor dados
   desnecessários.

---

### User Story 5 - Resolver exceções de reconciliação com confiança (Priority: P2)

Uma pessoa abre Reconciliação e vê somente os pares pendentes, descritos em linguagem financeira:
“Saída de R$ X na Conta A ↔ entrada de R$ X na Conta B”, com diferença de valor e de dias e um
motivo curto. Ela confirma ou rejeita cada par. Score, critérios e detalhes algorítmicos ficam em
“Por que sugerimos?”, recolhidos por padrão. Rejeitar mantém a decisão e evita reapresentar o mesmo
par indefinidamente.

**Why this priority**: a reconciliação já existe e continuará existindo, mas a apresentação atual
ainda expõe detalhes técnicos cedo demais e pode não resolver pernas antigas. A F04 torna a fila
confiável sem automatizar decisões.

**Independent Test**: com um par pendente cujas pernas estão fora da primeira página, abrir a fila,
conferir a descrição financeira, expandir “Por que sugerimos?”, confirmar e verificar que a
transferência não entrou em receita/despesa; repetir com rejeição e confirmar que o par não volta na
mesma versão de critério.

**Acceptance Scenarios**:

1. **Given** existem pares pendentes, **When** a pessoa abre Reconciliação, **Then** vê somente a
   fila pendente, em linguagem financeira, com valor, contas, datas, diferença e motivo resumido.
2. **Given** a pessoa quer entender a sugestão, **When** expande “Por que sugerimos?”, **Then** vê
   score, versão dos critérios e detalhes técnicos sem que eles apareçam por padrão.
3. **Given** a pessoa confirma um par, **When** a confirmação conclui, **Then** o par sai da fila, a
   decisão é auditada e a transferência/pagamento permanece fora de receita e despesa.
4. **Given** a pessoa rejeita um par, **When** a fila é recarregada, **Then** o par não é
   reapresentado automaticamente para a mesma versão de critério.
5. **Given** uma das pernas não está na primeira página ou não está disponível, **When** a pessoa
   abre o par, **Then** o sistema busca a transação autorizada e abre o detalhe; se realmente faltar,
   explica o motivo e não trata ausência como zero.
6. **Given** as pernas estão em moedas diferentes, **When** a pessoa tenta confirmar, **Then** a ação
   é bloqueada com explicação e nenhuma conversão é aplicada.
7. **Given** a pessoa confirma um par, **When** uma sincronização posterior reprocessa a mesma
   janela, **Then** a confirmação não é desfeita silenciosamente e qualquer reavaliação é registrada
   e explicada.

---

### Edge Cases

- Termo com apenas um caractere, espaço, pontuação ou símbolos especiais: a busca não deve falhar,
  pode exigir termo mínimo e deve explicar a regra.
- Termo com acento, cedilha, caixa alta/baixa, hífen, apóstrofo ou barra: a normalização deve ser
  consistente entre indexação e consulta.
- Muitos termos ou termo muito longo: a operação retorna erro estável de limite, sem varredura
  ilimitada e sem vazar dados.
- Busca sem resultados em histórico populoso: estado vazio distingue “nenhum resultado para este
  termo/filtro” de “histórico vazio” ou “índice indisponível”.
- Índice em construção, indisponível ou parcialmente migrado: a interface informa cobertura e não
  promete busca global completa.
- Transação antiga fora de todas as páginas carregadas: retornada normalmente, com paginação estável.
- Transação `PENDING`: aparece na busca com estado pendente, mas não compõe totais.
- Transação `SOURCE_REMOVED`: permanece no histórico pesquisável se a linha continuar acessível,
  com estado explícito e fora dos totais.
- Descrição efetiva e descrição original divergentes: ambas podem ser pesquisadas quando a política
  permitir; o resultado mostra a descrição efetiva e o detalhe diferencia a original.
- Descrição ou categoria alterada enquanto a busca está aberta: a próxima consulta reflete a nova
  classificação; resultados obsoletos não substituem os atuais.
- Categoria excluída, desativada ou renomeada: correções e regras que apontam para ela são recusadas
  ou exigem reassociação; a lista não mostra categoria inexistente.
- Regra com categoria de outro usuário, categoria inativa ou condição vazia: não pode ser salva nem
  ativada.
- Regras com a mesma prioridade e especificidade: o desempate estável é exibido; a ordem não muda
  entre execuções.
- Reversão de regra depois de um override manual: o override mais recente prevalece e não é
  revertido pela regra.
- Lote com transações de contas, moedas, status, tipos ou naturezas diferentes: a prévia separa os
  grupos e impede alterações incompatíveis.
- Lote grande: a operação respeita limite operacional, oferece prévia e reporta progresso/falhas sem
  bloquear a interface.
- Duas abas ou duas pessoas alteram o mesmo conjunto: a confirmação detecta divergência e solicita
  nova prévia.
- Sync ou importação concorrente altera uma transação entre prévia e confirmação: nenhuma alteração
  silenciosa; o resultado é explícito.
- Transação vinculada a reembolso, estorno, parcela ou fatura: a alteração de categoria não mexe no
  vínculo, no valor, no status ou na fatura.
- Par de reconciliação com perna ausente, removida na origem ou em moeda diferente: confirmação
  bloqueada com motivo; nada é presumido.
- Par rejeitado anteriormente: não reaparece automaticamente na mesma versão de critério; se uma
  versão nova mudar materialmente a evidência, a reapresentação deve ser explicada.
- Usuário A tenta buscar, pré-visualizar, aplicar lote, criar regra ou confirmar par do usuário B:
  retorno 404 ou conjunto vazio, sem revelar existência.
- Falha de rede durante busca, prévia, lote ou confirmação: estado de erro acionável; nenhuma
  mensagem de sucesso sem persistência confirmada.
- Sessão expirada durante ação em lote ou confirmação: nenhuma alteração parcial; a pessoa é
  informada e pode autenticar novamente.
- Leitor de tela e teclado: seleção múltipla, prévia, confirmação, desfazer e “Por que sugerimos?”
  operáveis sem mouse, com foco previsível e anúncios de estado.

## Requirements *(mandatory)*

### Functional Requirements

**Busca global e consulta do histórico**

- **FR-001**: A busca textual DEVE consultar todo o histórico autorizado do usuário, não apenas as
  páginas já carregadas no navegador, e DEVE retornar registros que nunca foram exibidos na sessão.
- **FR-002**: A busca DEVE ser resolvida no backend sobre os dados autorizados e DEVEM existir
  paginação estável, contagem de resultados e indicação de cobertura do índice.
- **FR-003**: A busca DEVE combinar termos textuais e filtros com semântica conjuntiva. Os filtros
  DEVEM abranger, no mínimo: período, conta, categoria (incluindo “sem categoria”), tipo, status,
  origem, faixa de valor e moeda.
- **FR-004**: A indexação e a consulta DEVEM normalizar acentos, caixa, espaços repetidos,
  pontuação e hífens, de modo que variações de digitação do mesmo termo encontrem o mesmo registro.
- **FR-005**: O suporte mínimo da busca textual DEVE incluir palavras completas normalizadas,
  múltiplos termos com AND, correspondência sem distinção de acentos/caixa e prefixo opcional. A
  interface NÃO DEVE prometer substring arbitrária quando o índice não a suportar.
- **FR-006**: A busca textual DEVE cobrir a descrição efetiva, a descrição original do provedor
  quando essa informação estiver disponível ao usuário e o merchant/estabelecimento normalizado.
  Conta, categoria e tipo são critérios estruturados de filtro, não dependem de texto livre; a busca
  textual NÃO DEVE incluir nomes de conta ou categoria, e renomear conta ou categoria NÃO DEVE exigir
  reindexação.
- **FR-007**: Os resultados DEVEM exibir descrição efetiva, categoria, data, conta/cartão e valor com
  sinal; quando a correspondência vier apenas da descrição original, o detalhe DEVE diferenciar as
  duas descrições.
- **FR-008**: A interface DEVE informar que a busca cobre o histórico do usuário, mostrar a contagem
  de resultados e nunca rotular a busca como local ou limitada às páginas carregadas.
- **FR-009**: O termo de busca DEVE ser sincronizado com a URL e sobreviver a recarregar, voltar,
  avançar e compartilhar o link, preservando os demais filtros.
- **FR-010**: Resultados de requisições obsoletas NÃO DEVEM substituir resultados de um termo mais
  recente; a interface DEVE indicar carregamento, erro e vazio de forma acionável.
- **FR-011**: Transações `PENDING` e `SOURCE_REMOVED` DEVEM poder ser encontradas e DEVEM exibir o
  estado explicitamente; elas NÃO DEVEM compor totais realizados.
- **FR-012**: A busca textual DEVE combinar com o filtro de faixa de valor existente, que continua
  sendo resolvido no servidor sobre o valor efetivo, sem criar índice em texto puro para valor.
- **FR-013**: A paginação por cursor DEVE permanecer estável e sem duplicatas ou omissões quando
  termos, filtros e faixa de valor forem combinados.
- **FR-014**: A busca DEVE ter limites explícitos de quantidade de termos, comprimento do termo e
  frequência por usuário, com erros estáveis e sem expor dados internos.
- **FR-015**: A busca DEVE respeitar o período e os demais filtros sem alterar a semântica de
  competência, status ou moeda usada pela lista e pelos relatórios.
- **FR-016**: A busca NÃO DEVE alterar valores, sinais, status, vínculos, totais ou relatórios; é uma
  operação de leitura.
- **FR-017**: Quando o índice não cobrir todo o histórico, a interface DEVE informar cobertura
  parcial e NÃO DEVE afirmar que a busca é global completa.
- **FR-018**: A busca DEVE aceitar “sem categoria” como filtro e DEVE distinguir ausência de
  categoria de categoria inexistente ou inativa.
- **FR-019**: O resultado DEVE ordenar de forma determinística por data e identificador, com o
  mesmo critério entre páginas e recarregamentos.
- **FR-020**: A busca DEVE ser resiliente à indisponibilidade do índice, exibindo estado de erro ou
  cobertura parcial em vez de resultado vazio enganoso e NUNCA substituindo silenciosamente a busca
  global por filtro apenas nas páginas carregadas.
- **FR-021**: A busca DEVE preservar o contexto da lista ao abrir detalhe, corrigir categoria ou
  retornar da ação, sem perder termo, filtros ou posição.

**Classificação e correção de categoria**

- **FR-022**: A pessoa DEVE poder alterar a categoria diretamente na linha ou no detalhe da
  transação, sem navegar até a tela de Categorias.
- **FR-023**: A correção DEVE aceitar somente categoria ativa do próprio usuário e DEVE recusar
  categoria inexistente, inativa ou alheia com erro estável e sem alteração parcial.
- **FR-024**: A correção manual DEVE registrar a origem `USER_OVERRIDE`, a categoria anterior, a nova
  categoria, o momento, o autor e o motivo quando informado, preservando a categoria original do
  provedor para auditoria.
- **FR-025**: A nova categoria DEVE refletir imediatamente na lista, no detalhe, nos filtros e nas
  agregações aplicáveis; o backend permanece a autoridade do valor e da classificação.
- **FR-026**: Reimportação, sincronização diária e reconciliação mensal NÃO DEVEM sobrescrever
  override manual de categoria (`INV-FIN-007`, `FLOW-RECONCILE`).
- **FR-027**: O detalhe DEVE exibir a origem da classificação: `PROVIDER`, `DEFAULT_TAXONOMY`,
  `USER_RULE` ou `USER_OVERRIDE`, com a regra e o motivo quando aplicáveis.
- **FR-028**: Quando existir categoria sugerida, a interface DEVE mostrar a sugestão e o motivo antes
  de qualquer confirmação; sugestão NÃO DEVE ser aplicada silenciosamente.
- **FR-029**: A pessoa DEVE poder reverter uma correção de categoria pelo histórico; a reversão
  registra uma nova decisão e NÃO DEVE apagar a auditoria anterior.
- **FR-030**: Alterar categoria NÃO DEVE modificar valor, sinal, moeda, data, status, vínculo de
  reembolso/estorno, parcela, fatura ou estado de reconciliação.
- **FR-031**: A correção NÃO DEVE fazer uma transferência interna confirmada ou pagamento de fatura
  virar receita/despesa. Se a categoria escolhida contradizer a natureza financeira, o sistema DEVE
  recusar a alteração com explicação; a natureza só pode mudar pelo fluxo próprio de reconciliação
  (`INV-FIN-003`).
- **FR-032**: “Sem categoria” DEVE permanecer um estado válido e filtrável; atribuir categoria
  remove o estado sem criar categoria artificial.
- **FR-033**: A correção de categoria DEVE ser idempotente quando repetida com o mesmo valor e NÃO
  DEVE gerar duplicidade de histórico.
- **FR-034**: Toda correção e reversão DEVE produzir auditoria sanitizada, sem descrição, valor ou
  token em log.

**Ações em lote e transações semelhantes**

- **FR-035**: A lista DEVE oferecer seleção múltipla e seleção explícita de todos os resultados do
  filtro atual, com contagem visível e possibilidade de limpar a seleção.
- **FR-036**: Toda ação em lote DEVE apresentar prévia antes de modificar registros, contendo
  quantidade, amostra, acesso à lista completa paginada do conjunto afetado quando solicitado, campos
  afetados, moedas, status, naturezas e registros protegidos.
- **FR-037**: A prévia DEVE ser calculada pelo backend a partir dos dados atuais e do usuário
  autenticado, e NÃO DEVE alterar nenhum registro.
- **FR-038**: A confirmação DEVE aplicar exatamente o conjunto previamente exibido; se os dados
  mudarem entre prévia e confirmação, o sistema DEVE detectar a divergência, abortar a aplicação
  silenciosa e solicitar nova prévia.
- **FR-039**: Transações com override manual DEVEM ser excluídas por padrão de regras e lotes
  automáticos; incluí-las exige ação explícita e identificação individual na prévia.
- **FR-040**: A ação “Aplicar a transações semelhantes” DEVE derivar o conjunto de forma
  determinística a partir da transação de referência (merchant/descrição normalizada, conta e
  tipo/direção) e DEVE exibir o critério usado antes da confirmação.
- **FR-041**: A aplicação em lote DEVE ser idempotente por solicitação, aplicar por registro e
  reportar sucesso, ignorados e falhas por transação; NUNCA DEVE apresentar sucesso quando houve
  falha parcial. Registros já aplicados NÃO DEVEM ser revertidos automaticamente por falha de outro
  registro, e a pessoa DEVE poder repetir apenas os falhos.
- **FR-042**: A pessoa DEVE poder desfazer a última operação em lote dentro de janela definida ou
  restaurar as correções pelo histórico; a reversão DEVE preservar overrides manuais posteriores.
- **FR-043**: O lote DEVE alterar somente a categoria e a origem da classificação; NÃO DEVE alterar
  valor, descrição, data, status, moeda, vínculo, fatura ou reconciliação.
- **FR-044**: O lote NÃO DEVE alcançar transações fora do filtro, da seleção ou do usuário
  autenticado, nem contornar categorias inativas.
- **FR-045**: A prévia DEVE agrupar valores por moeda quando houver mais de uma e NÃO DEVE converter
  nem somar moedas diferentes (`INV-FIN-016`, `RISK-005`).
- **FR-046**: O lote DEVE recusar categorias incompatíveis com a natureza financeira de
  transferência/pagamento de fatura, conforme `INV-FIN-003`.
- **FR-047**: O lote DEVE ter limite operacional explícito; acima do limite, a pessoa recebe
  orientação para reduzir o conjunto ou o processamento é dividido com progresso e resultado
  rastreáveis.
- **FR-048**: Seleção, prévia, confirmação e desfazer DEVEM ser operáveis por teclado e leitor de
  tela, com estados anunciados e alvos de toque adequados.

**Regras locais de categorização**

- **FR-049**: Regras locais DEVEM ser determinísticas, explicáveis e executadas sem IA, sem
  enriquecimento externo e sem enviar descrição, merchant ou valor para terceiros.
- **FR-050**: Uma regra DEVE ter, no mínimo: usuário proprietário, categoria de destino, condição
  (merchant normalizado, token exato, frase normalizada contida como tokens contíguos — sem
  expressão regular —, conta, tipo/direção ou combinação), prioridade, estado ativo/inativo e datas
  de criação/alteração.
- **FR-051**: A precedência de classificação DEVE ser explícita e estável: `USER_OVERRIDE` acima de
  `USER_RULE`, acima de `PROVIDER`, acima de `DEFAULT_TAXONOMY`.
- **FR-052**: Conflitos entre regras DEVEM ser resolvidos por prioridade explícita, depois maior
  especificidade (maior número de condições correspondidas) e depois regra mais antiga; a ordem NÃO
  DEVE variar entre execuções e DEVE ser explicada na interface.
- **FR-053**: Uma regra NÃO DEVE reclassificar transação com override manual (`INV-FIN-007`).
- **FR-054**: A criação de regra a partir de uma correção DEVE ser oferecida como sugestão e exigir
  revisão e confirmação; nenhuma regra é criada ou aplicada silenciosamente.
- **FR-055**: Aplicar uma regra a transações existentes DEVE exigir prévia/dry-run com quantidade,
  amostra, conflitos, moedas e registros protegidos antes da confirmação.
- **FR-056**: A classificação por regra DEVE registrar origem `USER_RULE`, identificador da regra e
  motivo correspondente, visíveis no detalhe.
- **FR-057**: Desativar uma regra DEVE impedir sua aplicação a novas importações e avaliações; as
  classificações existentes permanecem até reversão explícita.
- **FR-058**: Reverter uma regra DEVE afetar somente transações ainda classificadas por ela e
  preservar overrides manuais ou decisões posteriores.
- **FR-059**: Uma regra com categoria de destino inativa, de outro usuário, condição vazia ou
  contradição com a natureza financeira NÃO DEVE ser salva, ativada ou aplicada.
- **FR-060**: Alterar uma regra NÃO DEVE reescrever automaticamente o histórico; aplicação retroativa
  exige nova prévia e confirmação.
- **FR-061**: A avaliação de regras DEVE ser idempotente: reprocessar a mesma transação com o mesmo
  conjunto de regras produz a mesma categoria e não duplica histórico.
- **FR-062**: A pessoa DEVE poder desativar, reativar, editar e excluir regras mantendo auditoria e
  sem apagar transações.
- **FR-063**: A exclusão de uma regra NÃO DEVE apagar a categoria aplicada nem o registro de que ela
  foi usada; o histórico continua explicável.

**Reconciliação como exceção contextual**

- **FR-064**: A rota de Reconciliação DEVE continuar existindo e sua visão primária DEVE ser uma
  fila de pares pendentes, com estados de carregamento, vazio, erro e indisponibilidade explícitos.
- **FR-065**: Cada par DEVE ser descrito em linguagem financeira, por exemplo “Saída de R$ X na Conta
  A ↔ entrada de R$ X na Conta B”, com valor e moeda do par, contas, datas, diferença de valor e
  diferença de dias.
- **FR-066**: Cada par DEVE exibir um motivo sucinto da sugestão e as ações explícitas Confirmar e
  Rejeitar; score numérico, versão do critério e detalhes algorítmicos DEVEM ficar recolhidos em
  “Por que sugerimos?”. Os critérios e o score vigentes NÃO DEVEM ser recalibrados nesta feature; a
  disclosure apenas os explica.
- **FR-067**: A confirmação NUNCA DEVE ser automática por nome, descrição, valor, score ou
  similaridade; depende de ação humana explícita.
- **FR-068**: A confirmação DEVE ocorrer somente quando as duas pernas estiverem disponíveis ao
  usuário e compatíveis; moeda diferente ou perna ausente bloqueiam a ação com explicação.
- **FR-069**: Após confirmação, o par DEVE sair da fila, a decisão DEVE ser auditada e a
  transferência/pagamento DEVE permanecer fora de receita e despesa (`INV-FIN-003`); totais só podem
  mudar após a confirmação.
- **FR-070**: Rejeitar DEVE manter a decisão e impedir a reapresentação automática do mesmo par na
  mesma versão de critério; nova evidência material só pode reapresentar com explicação.
- **FR-071**: As pernas do par DEVEM ser recuperáveis mesmo quando antigas ou fora da primeira
  página; o link DEVE abrir a transação ou o drawer correspondente.
- **FR-072**: A ausência real de uma perna DEVE ser mostrada como indisponibilidade, não como zero,
  e NÃO DEVE permitir confirmação.
- **FR-073**: Um par confirmado NÃO DEVE ser desfeito silenciosamente por sincronização posterior;
  qualquer reavaliação DEVE ser registrada, explicada e compatível com `INV-FIN-003` e com a
  auditoria de mudança de estado de correspondência confirmada.
- **FR-074**: Uma transação NÃO DEVE participar de mais de um par confirmado, e sugestões duplicadas
  DEVEM ser evitadas.
- **FR-075**: A fila e as decisões DEVEM ser escopadas pelo usuário autenticado; sugestões não podem
  cruzar titulares.
- **FR-076**: As decisões de confirmar e rejeitar DEVEM produzir auditoria sanitizada com autor,
  momento, resultado e identificadores internos.

**Segurança, privacidade e índice de busca**

- **FR-077**: Descrição, merchant e valor NÃO DEVEM ser persistidos, indexados, logados, exportados
  ou enviados a telemetria em texto puro para viabilizar busca (`INV-FIN-025`, `G6`).
- **FR-078**: O índice de busca DEVE usar tokens derivados deterministicamente sob segredo
  (HMAC/blind index), com usuário, contexto, domínio e versão da chave incluídos na derivação para
  impedir correlação entre usuários, campos e usos.
- **FR-079**: O key ring do índice DEVE permanecer fora do banco de dados, da imagem e do repositório,
  com versão da chave associada ao token, rotação, backup e recuperação documentados.
- **FR-080**: Antes do backfill, DEVE existir threat model documentado e aceito, cobrindo vazamento
  residual por igualdade, frequência, tamanho de token, padrões de ocorrência e correlação entre
  campos; esse vazamento é risco aceito nesta fase, sem exigir truncamento, padding ou ruído
  adicional, e a interface e a documentação NÃO DEVEM prometer conhecimento zero.
- **FR-081**: O backfill DEVE ser retomável, cancelável e idempotente, com checkpoint, progresso
  observável sem dados sensíveis e procedimento de recuperação após interrupção.
- **FR-082**: A rotação da chave do índice DEVE reindexar a projeção antes de retirar a versão
  anterior, com busca funcional durante a transição e rollback documentado. O mesmo procedimento de
  verificação/reconstrução DEVE ser aplicado após a restauração de um backup, antes de a interface
  declarar cobertura completa.
- **FR-083**: A criação, a importação e a alteração da descrição efetiva ou original DEVEM refletir na
  busca imediatamente após a transação tornar-se visível, sem resultado obsoleto nem token
  remanescente do texto anterior. Falha de indexação DEVE ser reportada e NÃO DEVE ser mascarada como
  transação ausente ou busca vazia.
- **FR-084**: A remoção na origem DEVE manter a indexação somente se a transação continuar acessível
  no histórico; ela NUNCA DEVE voltar aos totais por estar indexada. Falha do provedor, leitura vazia
  ou leitura truncada NÃO DEVEM ser interpretadas como remoção nem apagar tokens.
- **FR-085**: A exclusão de uma transação ou o fim da retenção DEVEM remover os tokens
  correspondentes, sem deixar resultado órfão ou acessível.
- **FR-086**: Toda consulta e mutação de busca, correção, lote, regra e reconciliação DEVEM ser
  escopadas por `user_id` originado exclusivamente da sessão; `user_id` NUNCA DEVE vir de payload,
  URL, filtro ou cabeçalho.
- **FR-087**: Recurso de outro usuário DEVE retornar 404 sem revelar existência; busca e prévia de
  outro usuário DEVEM retornar conjunto vazio ou erro equivalente, sem metadados do titular.
- **FR-088**: A decifragem de descrição/valor DEVE ocorrer somente depois da autorização e apenas
  para os registros retornados ao usuário; caches e DTOs NÃO DEVEM misturar usuários.
- **FR-089**: Descrição, valor, merchant e termo de busca NÃO DEVEM ser enviados a IA, enriquecimento
  externo, serviço de busca de terceiros ou telemetria.
- **FR-090**: Logs, métricas, traces, auditoria e erros DEVEM conter apenas IDs internos, contagens,
  durações, códigos estáveis e HMACs quando indispensáveis, nunca o termo ou o conteúdo financeiro.
- **FR-091**: O índice NÃO DEVE ser utilizável para reconstruir descrição ou valor a partir de um
  dump sem as chaves; a limitação residual do índice cego DEVE ser declarada.
- **FR-092**: Consultas de busca DEVEM ter proteção contra abuso (limite de termos, tamanho e
  frequência) e contra varredura indiscriminada, com resposta estável e sem degradar os demais
  usuários.

**Integridade financeira e não regressão**

- **FR-093**: Busca, correção de categoria, ações em lote e regras NÃO DEVEM alterar valor, sinal,
  moeda, data, status, parcelas, fatura, vínculo de reembolso/estorno ou estado de reconciliação.
- **FR-094**: Override manual de categoria DEVE sobreviver a sincronização diária, reimportação e
  `FLOW-RECONCILE` (`INV-FIN-007`, `INV-FIN-008`).
- **FR-095**: `PENDING` DEVE permanecer fora dos totais e NÃO DEVE ser promovido a `POSTED` por
  busca, lote ou regra (`INV-FIN-006`).
- **FR-096**: Transferência interna confirmada e pagamento de fatura NÃO DEVEM entrar em
  receita/despesa por efeito de categoria, lote ou regra (`INV-FIN-003`).
- **FR-097**: Vínculos de reembolso, estorno e chargeback DEVEM ser preservados; a lacuna `RISK-001`
  permanece aberta e a F04 DEVE adicionar regressão que comprove não agravamento (`INV-FIN-005`,
  `RISK-006`).
- **FR-098**: Multi-moeda NÃO DEVE ser convertida nem somada; valores não-BRL DEVEM continuar fora de
  totais BRL com motivo visível (`INV-FIN-016`, `RISK-005`).
- **FR-099**: A busca e os novos filtros de lista NÃO DEVEM alterar a igualdade total↔drill-down dos
  relatórios; quando um filtro alimentar relatório, a projeção DEVE ser a mesma (`INV-FIN-004`,
  `RISK-004`).
- **FR-100**: Reprocessar a mesma janela, reaplicar a mesma regra ou repetir a mesma operação em lote
  DEVE ser idempotente e não duplicar transações, correções ou tokens (`INV-FIN-008`).
- **FR-101**: Um par confirmado só DEVE alterar totais após a confirmação explícita; antes disso,
  DEVE permanecer como sugestão (portão financeiro da constituição).
- **FR-102**: O frontend NÃO DEVE recalcular totais, sinais, moedas ou arredondamentos; pode formatar
  valores e validar entrada (Princípio XI).
- **FR-103**: Alterar categoria de transação vinculada a fatura NÃO DEVE reescrever fatura paga,
  criar nova despesa ou duplicar item (`INV-FIN-002`, `INV-FIN-011`, `INV-FIN-012`).
- **FR-104**: Um reembolso ou estorno classificado pelo usuário NÃO DEVE perder o vínculo com a
  compra original nem produzir despesa negativa (`INV-FIN-005`).

**Hierarquia da lista e metadados do detalhe**

- **FR-105**: Cada linha da lista DEVE priorizar, nesta ordem: descrição/estabelecimento; categoria
  com ícone; data; conta/cartão; valor com sinal. Metadados de baixa prioridade NÃO DEVEM competir
  visualmente com esses cinco campos.
- **FR-106**: Período, conta, categoria e tipo DEVEM permanecer visíveis como filtros comuns; faixa
  de valor, origem e status PODEM ficar em drawer expansível. Todo filtro ativo DEVE aparecer como
  chip removível e nenhum filtro pode ser aplicado sem indicação visual.
- **FR-107**: O detalhe da transação DEVE reunir os metadados secundários: origem manual ou do
  provedor; status técnico; descrição original do provedor; descrição efetiva/override; valor
  original e valor efetivo; moeda de origem e moeda/valor efetivos; identificação externa mascarada;
  estado de reconciliação; categoria sugerida e motivo, quando aplicáveis.
- **FR-108**: A lista NÃO DEVE exibir selo “Importada” em toda linha; informações de origem, status
  técnico e identificação externa ficam no detalhe, salvo quando exigirem ação imediata.
- **FR-109**: A origem da classificação DEVE aparecer no detalhe, não como ruído em todas as linhas;
  a sugestão e o motivo DEVEM ser visíveis somente quando houver algo a explicar ou decidir.
- **FR-110**: A lista, a seleção, o detalhe e os drawers DEVEM ser operáveis por teclado e leitor de
  tela, manter foco previsível e preservar termo, filtros e posição ao abrir e fechar o detalhe.

**Contrato, operação e documentação**

- **FR-111**: Toda nova operação, parâmetro, campo de resposta ou erro DEVE atualizar o contrato
  público da API e regenerar os tipos consumidos pelo frontend; a verificação de sincronização do
  contrato DEVE passar (`G7`).
- **FR-112**: Erros DEVEM usar o formato de problema padronizado do projeto, com código estável e sem
  stack, SQL, segredo, payload bancário, descrição, valor ou token.
- **FR-113**: Operações de escrita em lote, regras e aplicação retroativa DEVEM usar idempotência e
  auditoria compatíveis com os padrões existentes; repetir a mesma solicitação NÃO DEVE duplicar
  efeitos.
- **FR-114**: Mudanças de persistência DEVEM usar novas migrações versionadas sequenciais,
  compatíveis com banco vazio e já migrado, cobertas pelo teste de migração do projeto; nenhuma
  migração aplicada pode ser editada (`G4`).
- **FR-115**: A decisão de segurança do índice de busca (tokens, contexto, versão, vazamento
  residual, backfill e rotação) e a precedência de categorização DEVEM ser registradas em ADR e
  documentação na mesma entrega.
- **FR-116**: A F04 NÃO DEVE implementar fases futuras — orçamento (F06), recorrências (F07),
  webhooks (F08) ou mudanças de fatura (F05) — nem alterar a fila, o scheduler ou a semântica de
  `FLOW-RECONCILE`.

### Testes obrigatórios de aceitação

| Cenário obrigatório | Requisitos | Evidência esperada |
| --- | --- | --- |
| Busca retorna transação que nunca foi carregada no frontend | FR-001, FR-013 | Teste de integração e componente; substitui a expectativa de `Transactions.test.tsx:165` |
| Termos acentuados, caixa, espaços, múltiplos termos e prefixo | FR-004, FR-005 | Tabela de casos de normalização e busca, incluindo termos curtos e especiais |
| Usuário A nunca encontra, pré-visualiza, aplica ou confirma par do usuário B | FR-086, FR-087 | Extensão de `IsolationIT`/`FinalIsolationIT` para busca, lote, regras e fila |
| Mudança de descrição reflete na busca; mudança de categoria reflete no filtro e no detalhe | FR-025, FR-083 | Teste de correção seguido de consulta, sem token ou resultado obsoleto |
| Importação, criação manual, exclusão e restauração mantêm índice e cobertura coerentes | FR-081, FR-082, FR-083, FR-085 | Teste de ciclo de vida com criação, importação, exclusão e restauração de backup |
| Backfill interrompido e retomado sem duplicar ou omitir | FR-081, SC-015 | Teste de checkpoint com pelo menos três interrupções |
| Reprocessar sync/reconciliação não apaga override manual | FR-026, FR-094 | Regressão em `ImportIntegrityIT`, `TransactionCorrectionIT` e `FLOW-RECONCILE` |
| Regras conflitantes resolvem por prioridade, especificidade e antiguidade | FR-051, FR-052 | Teste determinístico repetido e explicação visível |
| Lote mostra prévia, respeita filtro, não altera protegidos e reporta falha parcial | FR-036, FR-038, FR-041, FR-044 | Teste de componente/E2E com confirmação, cancelamento e resultado por transação |
| Confirmação de match mantém transferência/pagamento fora de receita/despesa | FR-069, FR-096 | `InternalMatchIT` e regressão financeira `FinalFinancialRulesIT` |
| Reembolso/estorno e vínculos permanecem intactos após busca, regra e lote | FR-097, FR-104 | Regressão em `InvoiceIT`/`FinalInvoiceIT`, respeitando `KF-001`–`KF-003` |
| Nenhum texto financeiro em claro no armazenamento, log ou erro | FR-077, FR-090, FR-091 | Inspeção automatizada e teste de sanitização |
| Pernas antigas de reconciliação resolvem e abrem o detalhe | FR-071, SC-020 | Teste com par fora das 100 transações mais recentes |
| Desfazer/restaurar lote dentro da janela definida | FR-042, FR-058 | Teste de reversão com override manual posterior |
| Regra desativada não se aplica; reverter preserva override | FR-057, FR-058 | Teste de importação após desativação e reversão |
| Acessibilidade por teclado, leitor de tela e axe nos viewports afetados | FR-048, FR-110, SC-017 | Suíte de acessibilidade e evidência visual determinística |

### Key Entities *(include if data involved)*

- **Transação**: movimentação do usuário com conta, categoria, tipo, status, data, valor e moeda
  efetivos, descrição efetiva e original, origem (manual/importada), vínculos com reembolso, parcela,
  fatura e reconciliação. Permanece a unidade central de busca, correção e lote.
- **Token de busca**: representação derivada de um termo normalizado sob segredo, associada a uma
  transação e a uma versão de chave. Não contém o texto original e não permite reconstruí-lo por
  leitura direta do índice.
- **Origem da classificação**: registro de qual caminho definiu a categoria (`PROVIDER`,
  `DEFAULT_TAXONOMY`, `USER_RULE`, `USER_OVERRIDE`), com referência à regra e ao motivo quando
  aplicável.
- **Correção de categoria**: decisão registrada de alterar a categoria, com valor anterior, novo
  valor, autor, momento, motivo e possibilidade de reversão; preserva o histórico.
- **Regra local de categorização**: condição determinística com proprietário, categoria de destino,
  prioridade, estado e datas, usada para classificar transações futuras ou elegíveis.
- **Prévia de ação em lote**: conjunto somente-leitura com quantidade, amostra, critérios, moedas,
  status, naturezas e registros protegidos, vinculado a uma confirmação posterior.
- **Operação em lote**: alteração de categoria aplicada a um conjunto previamente exibido, com
  resultado por transação, auditoria e possibilidade de desfazer/restaurar.
- **Sugestão de reconciliação**: par de pernas (saída e entrada) com valores, contas, datas,
  diferença, motivo, score, versão de critério e estado pendente/confirmado/rejeitado.
- **Estado de cobertura da busca**: informação sobre quanto do histórico já está indexado, usada para
  não prometer busca global completa antes do backfill.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% dos cenários de teste com uma transação fora das páginas inicialmente carregadas
  retornam essa transação pela busca, e 0 telas exibem o rótulo “busca local” ou prometem cobertura
  apenas das páginas carregadas.
- **SC-002**: Pelo menos 95% das buscas com até três termos retornam a primeira página em até 1
  segundo em um histórico de 10.000 transações, e a interface apresenta carregamento perceptível
  apenas quando a resposta exceder esse tempo.
- **SC-003**: 100% das variações de acento, caixa, espaços e múltiplos termos testadas retornam o
  conjunto esperado; termos com um caractere ou acima do limite recebem resposta estável e explicada.
- **SC-004**: Uma inspeção automatizada do armazenamento, dos logs e das respostas de erro encontra 0
  ocorrências de descrição, merchant ou valor em texto puro usados para busca; 100% das entradas de
  índice são derivadas sob segredo e não expõem o conteúdo original.
- **SC-005**: 100% dos testes de isolamento com dois usuários retornam apenas dados do titular em
  busca, prévia, lote, regras e reconciliação; tentativas de acesso cruzado resultam em 404 ou
  conjunto vazio sem metadados.
- **SC-006**: A correção de categoria é concluída em no máximo 3 interações a partir da lista, e a
  aplicação a transações semelhantes é concluída em no máximo 5 interações incluindo a prévia.
- **SC-007**: 100% das ações em lote exibem prévia com quantidade, amostra, moedas, estados e
  protegidos; 0 registros são alterados antes da confirmação; e 100% das falhas parciais são
  reportadas por transação, sem falso sucesso.
- **SC-008**: 100% das operações em lote podem ser desfeitas dentro da janela definida ou restauradas
  pelo histórico; 0 overrides manuais são sobrescritos por regra, lote ou reimportação.
- **SC-009**: Em testes de conflito, 100% das execuções repetidas produzem a mesma categoria e a
  mesma explicação de precedência; nenhuma ordem depende de hash, horário de execução ou ordem de
  chegada.
- **SC-010**: 100% dos pares pendentes exibem descrição financeira, diferença de valor e dias,
  Confirmar/Rejeitar visíveis e detalhes técnicos recolhidos; 0 pares são confirmados
  automaticamente.
- **SC-011**: 100% dos pares confirmados mantêm transferência/pagamento fora de receita e despesa;
  nenhum total muda antes da confirmação.
- **SC-012**: 100% das transações `PENDING` e `SOURCE_REMOVED` encontradas pela busca exibem estado
  explícito; 0 delas aparecem em totais realizados.
- **SC-013**: 100% dos overrides manuais de categoria sobrevivem a uma sincronização diária e a uma
  execução de `FLOW-RECONCILE`; 0 vínculos de reembolso/estorno são alterados por busca, categoria,
  regra ou lote.
- **SC-014**: Em cenários multi-moeda, 0 conversões ou somas entre moedas ocorrem; cada prévia agrupa
  valores por moeda e a exclusão de não-BRL dos totais BRL permanece visível.
- **SC-015**: Um backfill interrompido e retomado pelo menos 3 vezes termina com 0 duplicatas e 0
  omissões; 100% dos checkpoints são retomáveis, a contagem de entradas de índice e resultados
  permanece estável e o progresso é observável.
- **SC-016**: 100% das telas de busca, lote e reconciliação apresentam estado de carregamento, vazio,
  erro, parcial/indisponível e sucesso sem números artificiais ou promessa de atualização em tempo
  real.
- **SC-017**: 100% dos testes de acessibilidade com axe e teclado passam nos viewports afetados
  (360, 390, 768, 1024, 1280 e 1440 px), sem depender de cor, com foco previsível e alvos de toque de
  pelo menos 44 px no mobile.
- **SC-018**: A suíte frontend mantém ou supera os 210 testes da baseline (`QA-002`), o E2E mantém ou
  supera 91 execuções (`QA-004`), o contrato permanece sincronizado (`QA-005`) e nenhuma falha nova é
  introduzida além de `KF-001`–`KF-003`.
- **SC-019**: 100% das tentativas de busca acima dos limites recebem erro estável em tempo limitado,
  sem varredura ilimitada, sem vazar termos e sem degradar outros usuários.
- **SC-020**: 100% dos pares de reconciliação com pernas antigas ou fora da primeira página abrem as
  duas transações autorizadas; perna realmente ausente é explicada e nunca exibida como zero.

## Assumptions

- A busca textual cobre descrição efetiva, descrição original (quando disponível ao usuário) e
  merchant normalizado. Conta, categoria, tipo, status, origem, período, faixa e moeda continuam
  sendo filtros estruturados. Isso evita acoplar o índice a renomeações de categoria/conta e mantém
  a busca previsível.
- O suporte mínimo é palavra completa normalizada, múltiplos termos com AND, acentos/caixa
  insensíveis e prefixo opcional. Substring arbitrária, busca semântica, fuzzy e “busca por
  significado” não fazem parte do MVP e não serão prometidas.
- O índice é construído no backend sob segredo e associado ao usuário e à transação; nenhuma
  descrição, merchant ou valor em claro é persistido. O desenho de tabelas, tipos e números de
  migration pertence ao plano, não a esta especificação.
- O índice cego adota HMAC por usuário com contexto, domínio e versão de chave; o vazamento residual
  de igualdade/frequência é aceito e documentado no threat model, sem camadas adicionais de
  truncamento, padding ou ruído nesta fase.
- Enquanto o backfill não terminar, a busca pode operar sobre cobertura parcial, mas deve dizer isso
  claramente. Não é aceitável apresentar resultado parcial como histórico completo.
- A janela de desfazer da última operação em lote é de **24 horas** ou, alternativa equivalente,
  restauração pelo histórico de correções. A escolha final de interface e armazenamento pertence ao
  plano, desde que a auditoria e a reversão sejam preservadas.
- “Transações semelhantes” significa correspondência determinística por merchant/descrição
  normalizada, conta e tipo/direção, sem IA. A pessoa sempre vê o critério e a amostra antes de
  confirmar.
- A falha parcial de um lote mantém os registros já aplicados, é reportada por transação e pode ser
  repetida apenas para os falhos; o undo cobre a reversão do conjunto efetivamente aplicado.
- Após a restauração de um backup, o índice é verificado e reconstruído quando necessário antes de a
  interface voltar a afirmar cobertura completa; tokens restaurados só são reutilizados se a versão
  de chave e o usuário forem compatíveis.
- Regras recém-criadas afetam novas importações e avaliações; aplicação a transações existentes exige
  prévia e confirmação. Nenhuma regra altera retroativamente o histórico sem ação humana.
- A precedência é `USER_OVERRIDE` > `USER_RULE` > `PROVIDER` > `DEFAULT_TAXONOMY`. A categoria
  original do provedor permanece auditável mesmo quando substituída.
- A reconciliação continua sendo uma sugestão. Não há auto-confirmação por nome, score, valor ou
  similaridade, e a fila não substitui o job mensal `FLOW-RECONCILE`.
- A F04 preserva os critérios de reconciliação vigentes: contas distintas, sinais opostos, mesma
  moeda, tolerância de `max(R$ 0,01; 0,5% do maior valor)`, janela de ±3 dias para transferência e
  ±7 dias para pagamento de cartão, lookback de 366 dias, score 50/30/20 com limiar 80 e nome apenas
  como desempate. Alterar tolerância, janela, score ou limiar é escopo de feature própria, com
  recalibração e testes.
- A F04 não corrige `RISK-001`/`RISK-006` (reembolso anterior à compra) nem as falhas preexistentes
  `KF-001`–`KF-003`. Ela adiciona regressões para não agravar.
- O público é a instalação self-hosted/LAN, em português, com histórico individual por usuário. Não
  há compartilhamento de contas, contas conjuntas ou acesso de terceiros nesta fase.
- O histórico considerado para desempenho é de até 50.000 transações por usuário; acima disso, o
  plano deve definir limites operacionais e degradação explícita.
- A descrição efetiva continua limitada ao tamanho atual do produto (500 caracteres); termos acima do
  limite são recusados com mensagem clara.
- A API segue o contrato OpenAPI e o frontend consome tipos gerados; qualquer extensão é sincronizada
  na mesma entrega (`G7`).
- A classificação e a busca não usam IA, enriquecimento comercial, API paga ou serviço externo de
  busca. Todo o processamento é local ao backend e ao banco do produto.

## Out of Scope

- Persistir descrição, merchant, valor ou termo em texto puro, criar coluna de busca em claro ou usar
  serviço externo de busca/full-text.
- Busca semântica, fuzzy, por sinônimos, por IA ou substring arbitrária não suportada pelo índice.
- Enviar descrição, valor ou merchant para IA, enrichment, telemetria ou terceiros.
- Auto-confirmar transferências, pagamentos de fatura ou pares de reconciliação por nome, score ou
  valor.
- Corrigir a lacuna `RISK-001`/`RISK-006` de reembolso anterior à compra; a F04 apenas não agrava.
- Alterar regras de fatura, pagamento, estorno, parcelamento, saldo ou relatórios (F05).
- Reescrever fila, scheduler, retry, deduplicação ou `FLOW-RECONCILE` (G1).
- Criar orçamento (F06), recorrências (F07) ou webhooks (F08).
- Mudar a taxonomia de categorias, o significado de `CategoryKind` ou a tela de gestão de categorias.
- Conversão cambial, soma de moedas distintas ou inclusão de não-BRL em totais BRL.
- Edição em lote de valor, descrição, data, status, conta ou vínculos; o lote da F04 altera categoria.
- Compartilhamento de histórico entre usuários, contas conjuntas ou exportação sem autorização.
- Aplicativo nativo, notificações push ou sincronização em tempo real.
