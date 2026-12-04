---
description: "Tarefas de implementação e validação da F07"
---

# Tasks: F07 — Lançamentos recorrentes e compromissos previstos

**Input** · [Especificação](spec.md), [plano](plan.md), [pesquisa](research.md), [modelo](data-model.md), [API](contracts/api.md), [integrações](contracts/integracoes.md), [interface](contracts/interface.md) e [roteiro de validação](quickstart.md).

**Prerequisites** · Branch `feature/roadmap-f07-recurring`. A inspeção de 03/12/2026 no HEAD `40c328d` abrangeu pacotes do servidor/cliente, migrations, OpenAPI e testes. Não há regra, ocorrência, vínculo, rota nem contrato de recorrência do titular. O orçamento mensal presente e o motor de faturas têm outras responsabilidades. Consultar apenas as entradas INV-046 a INV-048 e as evidências delimitadas. [Inventário F00](../002-baseline-inventory/baseline/baseline-feature-inventory.md#inv-046--recorrência-de-receitasdespesas) · [Busca dirigida](../002-baseline-inventory/baseline/evidence/inventory/search-budget-recurrence.md) · [Conclusão](../002-baseline-inventory/baseline/evidence/inventory/search-conclusion.md) · [Invariantes](../002-baseline-inventory/baseline/baseline-invariants.md) · [Guardrails](../002-baseline-inventory/baseline/baseline-guardrails.md)

**Tests** · Escrever os testes indicados no início de cada história e observar a falha esperada antes de implementar o comportamento. Valores de exemplo são dados sintéticos. O teste de invariantes usa PostgreSQL e API reais, com origem bancária simulada. Nenhuma tarefa está concluída.

## Format: `[ID] [P?] [Story] Description`

Cada linha informa área, mudança, arquivo(s), requisitos e pré-requisitos diretos. [P] identifica somente escrita independente de testes no mesmo lote após seu pré-requisito comum. Os marcadores [US1], [US2] e [US3] seguem as histórias da especificação.

## Path Conventions

Caminhos relativos à raiz. Os artefatos da F07 em `recurring` e as suítes com esse nome são **novos**; os destinos seguem a estrutura conferida de `server/src/main/java/com/deltafinance`, `server/src/test/java/com/deltafinance`, `client/src/features/budgets` e `client/e2e`. A última migration atual é V033. O contrato canônico fica em `specs/001-finance/contracts/openapi.yaml`.

**Aceitação comum às tarefas de interface** · Em componentes e E2E, escopar os asserts ao registro/diálogo e ao viewport ativo. Contar todas as ocorrências visíveis do fato, inclusive combinações de título, badge e hint. Manter nomes acessíveis, sr-only, anúncio de carregamento/resultado e foco. Usar data principal por registro, detalhes sob demanda, hint apenas se orientar uma escolha, vazio com causa e próximo passo em uma frase, alerta acionável em até duas frases. Testar plural real e omitir zero/“Não informado” quando inaplicável. Zero conhecido pode aparecer.

**Asserts negativos comuns** · Aplicar a cada nova superfície, além dos pares presença/ausência indicados nas tarefas, o corpus de FR-011 para texto visível escrito pelo produto: “inventad”, “não inventa”, “não é tratada como zero”, “não são tratadas como saldo zero”, “nada é alterado”, “não há obrigação local”, “total autoritativo”, “domínio”, “frescor”, “evidência”, “consentimento”, “snapshot”, “perímetro”, “índice”, “atribuição”, “quitação”, “recorte”, “fallback”, “backfill”, “taxonomia”, “posição(ões)”, “conta(s)”, “item(ns)” e “transação(ões)”. Cobrir títulos, badges, labels, erros, vazios, disclosures e hints. Textos do próprio titular não passam por censura.

**Segurança comum às tarefas de API e consulta** · Cada nova leitura, busca, resumo, cursor, prévia, comando e consulta interna precisa de caso A/B nos testes da sua história, inclusive com IDs válidos do outro titular. Identidade exclusivamente da sessão no HTTP; manutenção usa o titular persistido. Verificar 404 indistinguível, CSRF nas escritas, ausência de ID de titular aceito no pedido e `Cache-Control: no-store`. Cifrar em repouso e usar somente fixtures sintéticas sem dados pessoais reais, segredos ou dados financeiros sensíveis em claro.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose** · Confirmar a decisão de reuso e fixar exemplos reproduzíveis antes de criar o módulo.

- [X] T001 [DOC] Reconfirmar INV-046, INV-047, INV-048 (`not_found`) no HEAD da implementação, registrar data, commit, superfícies, resultados e falsos positivos. Registrar o reuso de Clock, Money, sessão, cifra, idempotência, leitura de extrato e fatos de fatura. Aplicar G1/G2/G3/G8/G9. Autorizar o módulo `recurring` somente após esta verificação. Arquivos: `specs/009-lancamentos-recorrentes/research.md`. Ref. FR-001, FR-002, FR-005. Dep. nenhuma.

- [X] T002 [QA] [DOC] Fixar exemplos de caixa-preta para 28/29/30/31, anos bissextos, janela inclusiva, quantias, cinco estados e tolerâncias. Vincular cada exemplo ao teste da história abaixo e registrar a regra de desempate sem seleção automática. INV-046, INV-047, INV-048. Arquivos: `specs/009-lancamentos-recorrentes/quickstart.md`. Ref. FR-001, FR-002, FR-005, FR-006, FR-012. Dep. T001.

**Checkpoint** · Decisão de reuso e exemplos vinculados à F07.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose** · Preparar persistência privada e fronteiras dos módulos. Esta fase bloqueia as três histórias.

- [X] T003 [DB] [QA] Escrever a regressão de migração em banco vazio e vindo de V033. Exercitar colisão regra/data, vínculos ativos por ponta, escopo composto, identidades distintas em duas regras no mesmo dia e exclusão física de transação manual sem apagar decisão. Verificar revisão material de base estável em dados existentes e metadados de revogação do replay por titular. G4/G5, INV-FIN-015. Arquivos: `server/src/test/java/com/deltafinance/integration/MigrationIT.java`. Ref. FR-002, FR-008, FR-010. Dep. T002.

- [X] T004 [DB] Criar a próxima migration aditiva (usar V034 se livre). Separar regra, ocorrência, vínculo, histórico versionado e preferência. Aplicar `UNIQUE(rule_id,expected_on)`, `UNIQUE(user_id,id)`, FKs internas compostas com titular e índices parciais únicos `(user_id,occurrence_id) WHERE state='ACTIVE'` e `(user_id,transaction_id) WHERE state='ACTIVE'`. Incluir revisões materiais por produtor/titular/lançamento com avanço durável, revisões observadas e versão do vínculo, geração de privacidade nos recibos F07 e campos de origem anuláveis no expurgo. Impedir supressão duplicada do par. Conta bancária/categoria/transação são referências lógicas verificadas no produtor, sem FK que bloqueie exclusão ou apague histórico. Indexar datas, conta bancária, categoria e manutenção segundo o modelo. Subgates verificáveis: (a) relações, unicidades e índices; (b) revisões materiais e privacidade/replay; (c) origem anulável e expurgo; cada subgate exige teste próprio antes do seguinte. Passar T003. INV-046, INV-047, G4. Arquivos: `server/src/main/resources/db/migration/V034__recurring.sql`. Ref. FR-001, FR-002, FR-008, FR-009, FR-010. Dep. T003.

- [X] T005 [BE] [QA] Incluir recurring nas listas de módulos de negócio, financeiros e nos guards de aplicação. Exigir camadas, ausência de ciclos e escopo de usuário nas consultas. Impedir que recurring chame comandos de pagamento, gravação de Transaction ou reconciliação. Exercitar as regras contra o módulo em cada incremento. G1/G2/G5, INV-FIN-003, INV-FIN-015. Arquivos: `server/src/test/java/com/deltafinance/architecture/ModuleBoundaryTest.java`. Ref. FR-002, FR-008, FR-010. Dep. T004.

- [X] T006 [BE] [QA] Mapear nome e quantias para cifra com `CryptoContext(userId,tabela,campo,id)` e leitura via EncryptedValueReader; recifrar cópias e histórico por linha e registrar campos na rotação. Testar leitura após rotação, troca de AAD, ausência de estimativa opcional e falha real da cifra. Nenhum índice de texto/valor em claro. G6/G10, INV-FIN-025, INV-FIN-026. Arquivos: `server/src/main/java/com/deltafinance/recurring/infrastructure/persistence/RecurringEncryptedFields.java`, `server/src/main/java/com/deltafinance/shared/crypto/KeyRotationJob.java`, `server/src/test/java/com/deltafinance/integration/KeyRotationIT.java`. Ref. FR-001, FR-010. Dep. T005.

- [X] T007 [BE] [QA] Adicionar só as escritas F07 à allowlist, com chave por titular, pedido e conteúdo. Cobrir replay cifrado, conflito de chave e expiração de 24 h; excluir a prévia de leitura do replay de comandos. Testar geração de privacidade na reserva, gravação e replay: geração revogada dá 409 RECURRING_RECEIPT_REVOKED, sem corpo financeiro nem nova execução, mesmo quando o preenchimento do cache termina após o expurgo. Regredir as rotas existentes de transações/faturas. G5/G6/G7, INV-FIN-015, INV-FIN-025. Arquivos: `server/src/main/java/com/deltafinance/security/IdempotencyFilter.java`, `server/src/test/java/com/deltafinance/security/IdempotencyFilterTest.java`. Ref. FR-008, FR-010. Dep. T006.

**Checkpoint** · Infraestrutura pronta para o incremento financeiro isolado.

---

## Phase 3: User Story 1 — Ver o que está previsto (Priority: P1) 🎯 MVP

**Goal** · Cadastrar um compromisso e consultar a agenda mensal, inclusive quando seu valor ainda é desconhecido.

**Independent Test** · Criar salário mensal, despesa semanal e assinatura anual com extrato vazio. Avançar o relógio e repetir a geração. Datas e IDs permanecem corretos, e os totais realizados conservam os valores iniciais.

### Tests for User Story 1 ⚠️

- [X] T008 [P] [US1] [QA] Escrever os testes da semanal, mensal, anual, feriado, 28/29/30/31 em fevereiro de 2027 e 2028, volta ao dia original em março/maio e anual 29/02. Usar Clock fixo de São Paulo nas duas faces da meia-noite, N=1/60/90 válidos e 0/91 inválidos, primeira data e último dia inclusivos. INV-046, INV-047. Arquivos: `server/src/test/java/com/deltafinance/unit/recurring/RecurringCalendarTest.java`. Ref. FR-001, FR-002, FR-012; SC-001. Dep. T007.

- [X] T009 [P] [US1] [QA] Testar duas regras na mesma data, duplicação sob dois trabalhadores, reduzir/reampliar janela, falha antes do commit, reinício e usuários independentes. Comparar IDs e contagens de transações antes/depois e comprovar que nenhuma ordem financeira é disparada. INV-047, G1/G5, INV-FIN-008, INV-FIN-015. Arquivos: `server/src/test/java/com/deltafinance/integration/RecurringGenerationIT.java`. Ref. FR-002, FR-003, FR-010; SC-001, SC-005. Dep. T007.

- [X] T010 [P] [US1] [QA] Preparar linhas para UPCOMING, DUE, OVERDUE, MATCHED e SKIPPED. Em cada linha, testar uma ocorrência visível exata de “Prevista”, “Prevista para hoje”, “Sem correspondência”, “Associada” ou “Pulada”, uma data principal e ausência dos demais estados, códigos e rótulos de cobrança. Verificar nome acessível mesmo com texto curto. Arquivos: `client/src/features/recurring/__tests__/OccurrenceRow.test.tsx`. Ref. FR-003, FR-004, FR-011, FR-012; SC-005. Dep. T007.

- [X] T011 [P] [US1] [QA] Escrever matriz HTTP de A/B para settings, regras (lista/criação/detalhe), occurrences (lista/detalhe), decisão SKIP/REOPEN e summary. Exercitar IDs, filtros, cursores adulterados, titular em payload, 401/403/404 indistinguível, 422, paginação e datas. No summary, validar `scope=MONTH_ALL`, que filtros de conta bancária/categoria não reduzem o total do mês e que `from`/`to` em meses diferentes recebem 422. No PUT de horizonte testar 0, 1, 90 e 91, com 422 e preferência preservada nos inválidos. Verificar modelos próprios, ausência de efeitos no extrato e identidade da criação após replay. G5/G7, INV-FIN-015. Arquivos: `server/src/test/java/com/deltafinance/api/RecurringAgendaContractIT.java`. Ref. FR-001, FR-002, FR-003, FR-004, FR-010; SC-005. Dep. T007.

- [X] T012 [P] [US1] [QA] Fixar Dashboard, drill-down, relatórios, orçamento e saldo com extrato vazio e com fatos efetivos. Criar previsão sem transação, gerar e avançar o relógio. Comparar todos os totais ao centavo e contagens por moeda/conta bancária. Reexecutar DashboardIT, FinalInvoiceIT e FinalFinancialRulesIT. INV-FIN-001, INV-FIN-004, INV-FIN-006, INV-FIN-016, INV-FIN-017. Arquivos: `server/src/test/java/com/deltafinance/integration/RecurringRealizedIT.java`. Ref. FR-002, FR-003; SC-001, SC-003. Dep. T007.

### Implementation for User Story 1

- [X] T013 [US1] [BE] Modelar `ACTIVE/PAUSED/ENDED`, `WEEKLY/MONTHLY/YEARLY`, `INCOME/EXPENSE`, `FIXED/VARIABLE`, conta bancária e primeira data prevista (âncora) obrigatórias, categoria opcional. “FIXED exige quantia positiva. VARIABLE com quantia positiva é estimativa, com quantia nula é valor em aberto.” Quantias decimais, moeda ISO, estimativa nula preservada na ocorrência. Implementar cálculo de calendário e precedência MATCHED/SKIPPED sobre a data. Passar T008. Arquivos: `server/src/main/java/com/deltafinance/recurring/domain/RecurringRule.java`, `server/src/main/java/com/deltafinance/recurring/domain/RecurringOccurrence.java`. Ref. FR-001, FR-002, FR-012. Dep. T008, T009, T010, T011, T012.

- [X] T014 [US1] [BE] Criar/consultar regra versionada, registrar revisão inicial e intenção estável de criação. Validar conta bancária, moeda e categoria ativa do sentido correto em contratos por titular, projetando DTOs e mantendo a categoria histórica consultável. Verificar titularidade diretamente no serviço com os cenários A/B de T011; executar a matriz HTTP em T019. G5, INV-FIN-015, INV-FIN-016. Arquivos: `server/src/main/java/com/deltafinance/recurring/application/RecurringRuleService.java`, `server/src/main/java/com/deltafinance/accounts/application/AccountQueryService.java`, `server/src/main/java/com/deltafinance/categories/application/CategoryService.java`. Ref. FR-001, FR-002, FR-009, FR-010. Dep. T013.

- [X] T015 [US1] [BE] Materializar só `[today,today+N−1]` a partir da primeira data. Preferência `horizon_days` por titular, padrão 90, mínimo 1 e máximo 90. Inicializar com segurança, inserir por regra/data e manter IDs, decisões e pares ignorados nos reprocessamentos. Serializar por titular; atualizar a marca da janela com o lote no commit. Passar T009. Arquivos: `server/src/main/java/com/deltafinance/recurring/application/OccurrenceGenerationService.java`. Ref. FR-002, FR-003, FR-010. Dep. T014.

- [X] T016 [US1] [BE] Usar agendamento Spring local em lotes limitados. Completar a janela na inicialização, virada local e acesso com janela incompleta; recuperar após falha com nova tentativa limitada, registrar intervalo sem geração e impedir materialização retroativa de anos. Reusar lógica de T015 nas escritas. Preservar FLOW-SYNC-CONNECTION e sua fila, regredir SyncRecoveryIT (G1/G3). Arquivos: `server/src/main/java/com/deltafinance/recurring/infrastructure/RecurringMaintenanceJob.java`. Ref. FR-002, FR-010; SC-001. Dep. T015.

- [X] T017 [US1] [BE] Implementar pular/reabrir a data no serviço de decisões da ocorrência, com titular, versão, histórico e idempotência. Pular retira só a ocorrência do previsto; reabrir restaura a elegibilidade na data e vigência atuais. Tornar impossível pular uma ocorrência já associada. Cobrir a API com T011 e verificar os totais na US1. Arquivos: `server/src/main/java/com/deltafinance/recurring/application/RecurringOccurrenceDecisionService.java`. Ref. FR-003, FR-009, FR-010, FR-012; SC-004. Dep. T016.

- [X] T018 [US1] [BE] Ler agenda/histórico por titular e data inclusiva, filtrar conta bancária, categoria, moeda, sentido e estado, ordenar data/ID. Calcular no backend grupos de abertas por mês-calendário/moeda/sentido, incluindo todas as abertas elegíveis do titular no mês; filtros de conta bancária e categoria restringem só as linhas e expõem `scope=MONTH_ALL`. Calcular contagem desconhecida, total parcial e quantia nula se todas forem desconhecidas. Incluir dia/fuso, cobertura, versão e disponibilidade. Validar filtros e composição no serviço; executar T011 após publicar a API em T019 e conferir T012 no checkpoint da história. INV-FIN-001, INV-FIN-004, INV-FIN-015, INV-FIN-016. Arquivos: `server/src/main/java/com/deltafinance/recurring/application/RecurringAgendaQuery.java`. Ref. FR-003, FR-004, FR-012. Dep. T017.

- [X] T019 [US1] [BE] Expor settings GET/PUT, rules GET/POST, rules/{id}, occurrences, occurrences/{id}, decision SKIP/REOPEN e summary conforme contrato. Aplicar sessão, OwnershipGuard, CSRF, no-store e ProblemDetail. Filtrar antes de decifrar; validar período máximo 366 dias, página 50/máximo 100 e cursor opaco ligado a titular/filtros. Passar T011. Arquivos: `server/src/main/java/com/deltafinance/recurring/api/RecurringAgendaController.java`. Ref. FR-001, FR-002, FR-003, FR-004, FR-010. Dep. T018.

- [X] T020 [US1] [BE] [FE] Publicar o delta da agenda, incluindo settings, decision SKIP/REOPEN, erros e nulabilidade, gerar tipos e cliente HTTP. Validar OpenAPI e `openapi:check`. Contratos de previsão e lançamento conservam DTOs separados. G7. Arquivos: `specs/001-finance/contracts/openapi.yaml`, `client/src/lib/api/schema.d.ts`, `client/src/lib/api/domains/recurring.ts`. Ref. FR-001, FR-002, FR-003, FR-004, FR-010. Dep. T019.

- [X] T021 [US1] [FE] [UX] Criar o componente de entrada com o h1 e registrar a página da F07 (componente em `client/src/features/recurring/pages/RecurringPage.tsx`) e a rota /recurring no grupo Planejamento. Testar presença de um link “Previsões” no menu ativo e um h1 “Agenda de compromissos”; ausência de um segundo link para o mesmo destino e de sobretítulo “Planejamento” na página. Regredir navegação existente. Arquivos: `client/src/features/recurring/pages/RecurringPage.tsx`, `client/src/app/router.tsx`, `client/src/app/lazy-pages.ts`, `client/src/components/layout/navigation.ts`, `client/e2e/navigation.spec.ts`. Ref. FR-003, FR-011. Dep. T020.

- [X] T022 [US1] [FE] [UX] Completar a página de entrada com a agenda mensal, filtros de período/conta bancária/categoria, navegação entre meses e o controle “Dias de previsão” da preferência do titular. Reusar a linha nas visões previstas, passadas sem correspondência e associadas. Testar presença de “Agenda de compromissos”, filtros “Período”, “Conta bancária” e “Categoria”, “Dias de previsão”, nome, um único estado visível e uma data por linha, e ausência de sobretítulo repetido, “Vencida” e código interno. Testar 1 e 90 aceitos, 0 e 91 recusados com “Escolha de 1 a 90 dias.”, preferência anterior preservada e efeito imediato na agenda. Passar T010 e regredir navigation.spec.ts. Arquivos: `client/src/features/recurring/pages/RecurringPage.tsx`, `client/src/features/recurring/components/OccurrenceRow.tsx`. Ref. FR-002, FR-003, FR-004, FR-011, FR-012. Dep. T021.

- [X] T023 [US1] [FE] [UX] Montar cadastro rápido com primeira data, conta bancária/moeda, sentido, frequência e modo de valor; oferecer categoria opcional. Testar presença de “Criar regra”, “Conta bancária” e “Estimativa (opcional)” e erro “Informe um valor maior que zero.” Verificar ausência de zero inicial, de hint que repita o label e do controle “Dias de previsão” no editor. Testar criação variável sem quantia e data ajustada do dia 31. Arquivos: `client/src/features/recurring/components/RuleEditor.tsx`, `client/src/features/recurring/__tests__/RuleEditor.test.tsx`. Ref. FR-001, FR-011. Dep. T022.

- [X] T024 [US1] [FE] [UX] Expor pular/reabrir no detalhe de uma previsão, com os controles e a consequência aprovados. Testar presença de “Pular ocorrência”, “Esta data sairá das previsões em aberto. Você pode desfazer depois.” e “Reabrir ocorrência” para a pulada, e ausência de “Dar baixa”, “Pagar” e mensagem duplicada. Pular em 06/05 e reabrir em 07/05: verificar “Pulada” e depois “Sem correspondência”. Asserir o novo estado uma vez após o retorno do servidor, foco restaurado e montante atualizado. Arquivos: `client/src/features/recurring/components/OccurrenceActions.tsx`, `client/src/features/recurring/__tests__/OccurrenceActions.test.tsx`. Ref. FR-003, FR-009, FR-011, FR-012; SC-004. Dep. T023.

- [X] T025 [US1] [FE] [UX] Renderizar resumo e vazios do contrato com os valores do servidor. Testar presença de “Total parcial” apenas onde aplicável, “Valor estimado”, “Valor em aberto”, zero comprovado, plural real e a frase específica de cada vazio seguida da CTA uma única vez. Incluir a luz: R$ 280 com “Total parcial” antes da associação, R$ 280 sem o rótulo depois e R$ 280 com o rótulo restabelecido ao desfazer. Com filtro de conta bancária ou categoria, o total continua sendo o do mês inteiro e o rótulo “Todas as previsões de maio” aparece. Testar ausência de “Saldo”, “Nada por aqui”, “Não informado”, zero artificial e repetição da quantia. Respeitar ocultação de valores inclusive no leitor de tela. Arquivos: `client/src/features/recurring/components/RecurringSummary.tsx`, `client/src/features/recurring/__tests__/RecurringSummary.test.tsx`. Ref. FR-003, FR-011; SC-005, SC-006. Dep. T024.

- [X] T026 [US1] [FE] [UX] Tratar sessão expirada, carregamento, erro e recuperação da agenda, distinguindo consulta local de falha da atualização bancária. Testar presença de “Carregando previsões”, “Sua sessão expirou. Entre novamente.”, “As previsões não carregaram. Tente novamente.”, “A atualização falhou. Consulte o último extrato disponível.” e ação de nova tentativa no estado apropriado; ausência de mensagem de vazio durante erro, contadores sintéticos e alerta duplicado. Reusar status, aria-label e sr-only existentes. Arquivos: `client/src/features/recurring/components/AgendaFeedback.tsx`, `client/src/features/recurring/__tests__/AgendaFeedback.test.tsx`. Ref. FR-003, FR-010, FR-011; SC-005. Dep. T025.

- [X] T027 [US1] [QA] Percorrer cadastro→agenda→mês seguinte; relógio fixo em 04/05, 05/05 e 06/05 para previsão de 05/05. Testar presença de um estado e uma data por linha em desktop/mobile, ausência de estados concorrentes e de cobrança, anúncio de carregamento e foco. Pular em 06/05 e reabrir em 07/05 sem transação: checar estado, exclusão/restituição do previsto e ausência de alteração em saldo. Alterar “Dias de previsão” na agenda e conferir a janela resultante, sem o controle no editor da regra. Validar histórico/filtragem por mês e executar T008–T012 contra a entrega. Arquivos: `client/e2e/recurring-agenda.spec.ts`. Ref. FR-001, FR-002, FR-003, FR-004, FR-011, FR-012; SC-001, SC-005. Dep. T026.

**Checkpoint** · Agenda e cadastro utilizáveis com extrato vazio e sem efeito no realizado.

---

## Phase 4: User Story 2 — Conferir o extrato e decidir a correspondência (Priority: P1)

**Goal** · Escolher um lançamento real, ver a consequência financeira e confirmar, ignorar ou desfazer uma associação.

**Independent Test** · Com duas previsões e dois débitos de mesmo nome, selecionar um pelo extrato, cancelar e repetir. Confirmar, verificar o ID do débito e o previsto restante, reenviar e desfazer. Comparar ambas as transações antes e depois.

### Tests for User Story 2 ⚠️

- [X] T028 [P] [US2] [QA] Cobrir valor fixo e variável estimado de 100 nos dias −3/+3, 95/105 com contraparte estruturada e 94,99/105,01 ou dia ±4 fora. Testar sinal ausente/derivado da descrição, valor exato, categoria divergente, moeda/conta bancária/sentido diversos e valor desconhecido. Seleção manual flexibiliza só data/valor. INV-FIN-001, INV-FIN-015, INV-FIN-016. Arquivos: `server/src/test/java/com/deltafinance/unit/recurring/RecurringMatchingTest.java`. Ref. FR-005, FR-006; SC-003. Dep. T027.

- [X] T029 [P] [US2] [QA] Para candidates nos dois modos, preview, matches, ignore, decision e undo testar autenticação, CSRF, ID/conta bancária/ocorrência/transação/vínculo de B, cursor/token de B, ausência de metadados e 404 indistinguível. Validar prévia sem efeitos e resposta e recarga de dois homônimos: match.matchId, match.version, match.transactionId e transaction.id devem identificar o vínculo e o lançamento escolhidos. Testar undo com a versão do vínculo e 409 com versão obsoleta. G5/G7, INV-FIN-015. Arquivos: `server/src/test/java/com/deltafinance/api/RecurringDecisionContractIT.java`. Ref. FR-005, FR-006, FR-007, FR-008, FR-010; SC-005. Dep. T027.

- [X] T030 [P] [US2] [QA] Usar importação real da aplicação com PluggyStub/MockWebServer sintético. Testar importação tardia, PENDING→POSTED, RECONCILED elegível, correção, remoção, falha de sync, ignorar/reimportar e candidato único na ocorrência seguinte. Para SUGGESTED e MANUAL, testar correção só de valor ou data ainda na tolerância e perda e recuperação de elegibilidade em commits distintos entre leituras (POSTED → PENDING → POSTED). Esperar uma invalidação, previsão restaurada e nova decisão explícita. Categoria de natureza compatível, rollback e reimportação idêntica conservam vínculo e total. Confirmar e comparar ID, estado, conta bancária, categoria, data, valor, histórico e total de receitas/despesas antes/depois. Regredir FLOW-SYNC-CONNECTION/FLOW-RECONCILE, ImportIntegrityIT, SyncRecoveryIT, InternalMatchIT, INV-FIN-003, INV-FIN-006, INV-FIN-007, INV-FIN-008, INV-FIN-019. Arquivos: `server/src/test/java/com/deltafinance/integration/RecurringImportIT.java`. Ref. FR-005, FR-006, FR-007, FR-008, FR-010; SC-003, SC-004. Dep. T027.

- [X] T031 [P] [US2] [QA] Exercitar compra de assinatura, parcela só projetada, parcela individual efetiva, origem agregada e débito/crédito do pagamento de fatura com mesma quantia. Verificar candidatos por ID; confirmar e desfazer conservam contagem de compras, parcelas, itens, pagamentos e totais, inclusive fatura paga. Regredir FLOW-RECALCULATE-INVOICE, InvoiceIT e FinalInvoiceIT, INV-FIN-002, INV-FIN-003, INV-FIN-010, INV-FIN-011, INV-FIN-012. Arquivos: `server/src/test/java/com/deltafinance/integration/RecurringCardIT.java`. Ref. FR-005, FR-008; SC-003. Dep. T027.

- [X] T032 [P] [US2] [QA] Exercitar diretamente os serviços transacionais, sem depender de controllers. Disputar com barreira no PostgreSQL mesmo par, duas ocorrências por lançamento e dois lançamentos por ocorrência. Cobrir edição/remoção entre prévia e commit, retries, rollback e revisão expirada; verificar uma decisão ativa, uma retirada do previsto, erro 409 e nenhuma atualização parcial. INV-FIN-007, INV-FIN-008, INV-FIN-015. Arquivos: `server/src/test/java/com/deltafinance/integration/RecurringMatchConcurrencyIT.java`. Ref. FR-007, FR-008, FR-010; SC-003, SC-004. Dep. T027.

- [X] T033 [P] [US2] [QA] Escrever teste de prévia e comprovante com dois lançamentos de descrição igual. Testar presença do estado uma vez por registro, das duas datas, conta bancária, valor, efeito e destino do detalhe com o transactionId escolhido; ausência de estado redundante e do valor real repetido. Testar datas iguais, meses diferentes, cancelar, diferença inaplicável, o escopo “Todas as previsões de maio” e, no par aluguel 1.000/débito 980, a presença de “R$ 20 a menos que o previsto”. Arquivos: `client/src/features/recurring/__tests__/MatchReview.test.tsx`. Ref. FR-004, FR-007, FR-011; SC-002, SC-006. Dep. T027.

### Implementation for User Story 2

- [X] T034 [US2] [BE] Expor leitura de fatos por titular/IDs e janela, protegida ao confirmar, com status, postedOn, moeda, valor efetivo, natureza e identidade local. Sinal estruturado de contraparte é opcional; na fonte atual sinal ausente. Excluir ID do provedor e estabelecimento derivado da descrição como provas de contraparte. Persistir a revisão material no commit das escritas de importação, correção e remoção, e expô-la na leitura. Verificar no teste do produtor com dois titulares, inclusive mudança e retorno ao fato original; integrar T030 em T041 e o teste HTTP T029 em T042. Subgates verificáveis: (a) leitura de fatos e DTOs; (b) revisão material nas escritas; (c) casos A/B e retorno ao original. FLOW-SYNC-CONNECTION, INV-FIN-006, INV-FIN-007, INV-FIN-015. Arquivos: `server/src/main/java/com/deltafinance/transactions/application/TransactionQueryService.java`, `server/src/main/java/com/deltafinance/transactions/application/TransactionImportService.java`, `server/src/main/java/com/deltafinance/transactions/application/TransactionCorrectionService.java`, `server/src/main/java/com/deltafinance/transactions/application/ManualTransactionService.java`. Ref. FR-005, FR-010. Dep. T028, T029, T030, T031, T032, T033.

- [X] T035 [US2] [BE] Fornecer natureza de fatura em lote por IDs próprios para distinguir origem agregada, parcela individual e ambas as pernas de pagamento entre ciclos. Cobrir revisões materiais nas mudanças de elegibilidade determinadas por faturas, reconciliação e movimentos patrimoniais. Registrar no commit de cada produtor as transições materiais de elegibilidade, inclusive perda e recuperação entre consultas. Exercitar os contratos de leitura com dois titulares e regressões de InvoiceIT/InternalMatchIT. Validar a associação de ponta a ponta de T031 após T039. Preservar InstallmentService e CardPaymentClassifier. FLOW-RECALCULATE-INVOICE, G2, INV-FIN-002, INV-FIN-003, INV-FIN-010, INV-FIN-015. Arquivos: `server/src/main/java/com/deltafinance/invoices/application/InvoiceReportingService.java`, `server/src/main/java/com/deltafinance/invoices/application/InvoicePaymentService.java`, `server/src/main/java/com/deltafinance/reconciliation/application/InternalMatchDecisionService.java`, `server/src/main/java/com/deltafinance/investments/application/InvestmentContributionService.java`. Ref. FR-005, FR-008, FR-010. Dep. T034.

- [X] T036 [US2] [BE] Implementar elegibilidade e tolerâncias de T028 com Money/BigDecimal sem arredondar 5% para cima; considerar contraparte independente apenas quando disponível. Reusar conceitos de InternalMatchService sem invocar seu comando. Excluir pendentes/removidos, transferências, ajustes, estornos, fluxos patrimoniais e pagamentos; falha para classificar bloqueia a sugestão. FLOW-RECONCILE, InternalMatchIT, INV-FIN-003, INV-FIN-005, INV-FIN-006, INV-FIN-016. Arquivos: `server/src/main/java/com/deltafinance/recurring/domain/RecurringMatchingPolicy.java`. Ref. FR-005, FR-006. Dep. T035.

- [X] T037 [US2] [BE] Implementar consulta sob demanda e busca manual paginada por titular no extrato local. Usar ordenação e motivos do contrato de integrações; ambas as modalidades validam natureza, moeda, conta bancária, sentido e disponibilidade. Suprimir pares ignorados só na sugestão. Expor data da última atualização, origem e cobertura verificáveis; continuar consultável com falha do provedor. Exercitar neste serviço os casos de seleção de T028. A integração financeira de T030/T031 e a suíte HTTP T029 são validadas com seus respectivos serviços e endpoints. INV-FIN-015, INV-FIN-018, INV-FIN-019. Arquivos: `server/src/main/java/com/deltafinance/recurring/application/RecurringCandidateQuery.java`. Ref. FR-005, FR-006, FR-010. Dep. T036.

- [X] T038 [US2] [BE] Montar prévia consistente de occurrenceId/expectedOn e transactionId/postedOn, categoria, valor/direção de cada lado. Retornar antes/depois do mês-calendário, com `scope=MONTH_ALL`, incluindo todas as abertas elegíveis do titular no mês, independentemente dos filtros da lista, e diferença quando conhecida. Vincular revisão opaca a titular, par, modo, composição, versões e revisões materiais dos produtores. Cobrir 31/05→01/06 e luz desconhecida com débito de 95. INV-FIN-001, INV-FIN-007. Arquivos: `server/src/main/java/com/deltafinance/recurring/application/RecurringMatchPreview.java`. Ref. FR-007, FR-008, FR-010. Dep. T037.

- [X] T039 [US2] [BE] Confirmar só com intenção explícita e prévia vigente, relendo a origem em transação serializável. Locks preferência→regra→ocorrência→vínculo, unicidade por ponta, retry limitado com revalidação, auditoria no commit. Usar `SUGGESTED/MANUAL` e `ACTIVE/IGNORED/UNDONE/INVALIDATED`. Guardar as revisões materiais observadas. Retornar match={matchId,version,transactionId}, occurrence, transaction e impact. Duplo envio tem efeito único. Subgates verificáveis: (a) locks e unicidade; (b) retry e revalidação; (c) auditoria e retorno idempotente. Validar no serviço a confirmação e a disputa de T032; executar T029 somente em T042; INV-FIN-001, INV-FIN-007, INV-FIN-008, INV-FIN-015. Arquivos: `server/src/main/java/com/deltafinance/recurring/application/RecurringMatchService.java`, `server/src/main/java/com/deltafinance/recurring/domain/RecurringMatch.java`. Ref. FR-006, FR-007, FR-008, FR-009, FR-010. Dep. T038.

- [X] T040 [US2] [BE] Ignorar apenas o par e desfazer vínculo por sua identidade/versão. Integrar as decisões de pular/reabrir da US1 para respeitar vínculos ativos e datas puladas. Registrar decisões, impedir estados incompatíveis, reabrir conforme data e vigência. Fazer retry tardio conservar a decisão atual. Validar seleção manual de um ignorado e fim da busca para ocorrência pulada. INV-FIN-007, INV-FIN-008. Arquivos: `server/src/main/java/com/deltafinance/recurring/application/RecurringOccurrenceDecisionService.java`. Ref. FR-006, FR-007, FR-008, FR-009, FR-012. Dep. T039.

- [X] T041 [US2] [BE] Revalidar em lote na agenda/resumo, histórico, candidaturas e prévia e na manutenção periódica. Comparar revisões persistidas mesmo após retorno ao estado original. Aplicar a matriz de correções de contracts/integracoes.md para as duas modalidades, incluindo a categoria sem mudança de natureza. Ao perder elegibilidade, invalidar uma vez, registrar motivo e liberar previsão elegível. Falha temporária não equivale a remoção. Exercitar exclusão manual física e posterior retorno à elegibilidade sem confirmação silenciosa. Subgates verificáveis: (a) agenda/resumo; (b) histórico/candidatos/prévia; (c) job; (d) exclusão e retorno à elegibilidade. T030/T032, G1/G3, INV-FIN-006, INV-FIN-007, INV-FIN-019. Arquivos: `server/src/main/java/com/deltafinance/recurring/application/RecurringMatchRevalidation.java`, `server/src/main/java/com/deltafinance/recurring/infrastructure/RecurringMaintenanceJob.java`. Ref. FR-008, FR-010, FR-012. Dep. T040.

- [X] T042 [US2] [BE] Expor candidates, preview, matches, ignore e undo. Regredir decision SKIP/REOPEN da US1 e distinguir 404 de revisão própria que ficou obsoleta (409). Cancelamento de prévia sem comando de escrita. Verificar a leitura após recarga e o undo com match.version. Aprovar a suíte HTTP T029 completa nesta tarefa e garantir CSRF, no-store e ProblemDetail sanitizado. G5/G7. Arquivos: `server/src/main/java/com/deltafinance/recurring/api/RecurringDecisionController.java`. Ref. FR-005, FR-006, FR-007, FR-008, FR-010. Dep. T041.

- [X] T043 [US2] [BE] [FE] Publicar DTOs e erros da revisão, match.matchId, match.version e match.transactionId obrigatórios no sucesso e na recarga com vínculo ativo; documentar a exceção do replay revogado e as respostas com origem expurgada. Regenerar tipos, implementar chamadas tipadas e validar openapi:check. G7, T029. Arquivos: `specs/001-finance/contracts/openapi.yaml`, `client/src/lib/api/schema.d.ts`, `client/src/lib/api/domains/recurring.ts`. Ref. FR-004, FR-005, FR-006, FR-007, FR-008, FR-010. Dep. T042.

- [X] T044 [US2] [FE] [UX] Implementar fila “Aguardando identificação” como título único e entrada para procurar no extrato. Incluir abertas consultáveis do período, inclusive passadas; excluir associadas/puladas. Testar presença de “Procurar no extrato”, “Ignorar sugestão”, vazio com causa e próximo passo; ausência de badge “Aguardando identificação” em cada linha, “Melhor escolha”, candidato pré-selecionado, “Associar automaticamente”, controles de ativação e avisos sobre funcionalidades futuras. Arquivos: `client/src/features/recurring/components/IdentificationQueue.tsx`, `client/src/features/recurring/__tests__/IdentificationQueue.test.tsx`. Ref. FR-003, FR-005, FR-006, FR-010, FR-011. Dep. T043.

- [X] T045 [US2] [FE] [UX] Antes de confirmar, mostrar previsão e lançamento selecionado com nome/descrição, conta bancária, estado único e data própria. Testar presença de “Efetivado”, “Confirmar associação”, “Cancelar”, R$ 1.200 → R$ 200 previstos, débito de R$ 980 uma vez e “R$ 20 a menos que o previsto”; ausência de “Pagar”, legenda redundante, zero ou diferença desconhecida. Com filtro de conta bancária ou categoria ativo, o total da revisão continua sendo o do mês inteiro e o escopo “Todas as previsões de maio” aparece. Foco inicial, Escape e retorno ao acionador. Passar a parte de prévia de T033. Arquivos: `client/src/features/recurring/components/MatchReview.tsx`, `client/src/features/recurring/__tests__/MatchReview.test.tsx`. Ref. FR-004, FR-006, FR-007, FR-011; SC-002. Dep. T044.

- [X] T046 [US2] [FE] [UX] No resultado manter uma vez “Associada”, o previsto restante e a identificação do lançamento efetivo (descrição, conta bancária, data e quantia). “Detalhes” abre o transactionId devolvido; testar dois lançamentos homônimos com IDs distintos antes/depois e após recarregar. Enviar match.version ao desfazer. Testar presença de “Desfazer associação” e ausência de toast duplicado, quantia repetida e estado da outra opção. Passar T033. Arquivos: `client/src/features/recurring/components/MatchResult.tsx`, `client/src/features/recurring/__tests__/MatchReview.test.tsx`. Ref. FR-004, FR-007, FR-008, FR-011; SC-003, SC-006. Dep. T045.

- [X] T047 [US2] [FE] [UX] Testar presença de “Ignorar sugestão”: apenas o par escolhido sai da lista e a ocorrência continua aberta. Em “Desfazer associação”, comprovar que só o vínculo selecionado é encerrado e o previsto é restituído uma vez. No conflito, mostrar “Os valores da revisão mudaram. Confira a nova prévia.” ou “Este lançamento já está associado. Escolha outro no extrato.”, conforme o contrato, e conduzir a nova revisão; ausência de sucesso prematuro, aviso duplicado ou confirmação automática. Preservar anúncio e foco. Pular e reabrir ficam cobertos por T024. Arquivos: `client/src/features/recurring/components/OccurrenceActions.tsx`, `client/src/features/recurring/__tests__/OccurrenceActions.test.tsx`. Ref. FR-006, FR-008, FR-010, FR-011, FR-012. Dep. T046.

- [X] T048 [US2] [FE] [QA] Invalidar leituras afetadas de recurring após decisões e atualizações do extrato/fatura, inclusive após resposta perdida. Testar presença da projeção atual e candidato recém-importado, ausência de resultado antigo, sugestão duplicada ou “Associada” antes de nova confirmação. Após descarte individual/global, limpar comprovantes/dados locais afetados e reler a agenda. Testar presença de “Os dados do extrato foram removidos. Consulte o histórico da previsão.” e ausência dos dados expurgados. Não somar valores em cache. G1/G3, INV-FIN-007, INV-FIN-008. Arquivos: `client/src/lib/query-keys.ts`, `client/src/lib/invalidation.ts`, `client/src/features/recurring/__tests__/RecurringRefresh.test.tsx`. Ref. FR-005, FR-007, FR-010. Dep. T047.

- [X] T049 [US2] [QA] Estender a regressão com aluguel 1.000→débito 980, salário 3.000→3.100, água estimada 80, assinatura 200 e luz sem valor→95. Verificar projeção e parcialidade antes/depois/cancelar/desfazer, saldo, orçamento, Dashboard, relatórios e o mesmo lançamento ao centavo. Reexecutar FinalFinancialRulesIT, DashboardIT e InvoiceIT. INV-FIN-001, INV-FIN-002, INV-FIN-004, INV-FIN-006, INV-FIN-016, INV-FIN-017. Arquivos: `server/src/test/java/com/deltafinance/integration/RecurringRealizedIT.java`. Ref. FR-003, FR-007, FR-008; SC-003, SC-006. Dep. T048.

- [X] T050 [US2] [QA] [UX] Executar percurso com dois candidatos homônimos: abrir por sugestão e por busca manual, cancelar, confirmar o segundo e visitar o lançamento pelo resultado e pelas decisões no detalhe da ocorrência. Asserir presença exatamente uma vez de “Associada” por linha, “Efetivado” na origem, data/conta bancária/valor corretos; ausência da outra identidade, badges duplicados e cópia proibida. Arquivos: `client/e2e/recurring.spec.ts`. Ref. FR-004, FR-006, FR-007, FR-011; SC-002, SC-005. Dep. T049.

- [ ] T051 [US2] [QA] [UX] Executar ensaio de compreensão da prévia do aluguel com cinco pessoas. Validar presença de estado, datas e restante, e ausência de identificação ambígua ou estado duplicado. Aprovação se pelo menos quatro identificarem sem ajuda a previsão, o débito afetado e o total restante antes de confirmar em até um minuto. Registrar somente resultado agregado. Arquivos: `specs/009-lancamentos-recorrentes/quickstart.md`. Ref. FR-004, FR-007, FR-011; SC-002. Dep. T050.

**Checkpoint** · Confirmação rastreável e reversível. R$ 1.200 → R$ 200 previstos e o débito de R$ 980 segue identificável.

---

## Phase 5: User Story 3 — Ajustar a regra preservando decisões anteriores (Priority: P2)

**Goal** · Editar, pausar, retomar ou encerrar com histórico acessível e efeitos limitados à vigência.

**Independent Test** · Partir de uma regra com uma passada aberta, uma futura associada e uma pulada. Alterar a cadência, exercitar pausa/retomada, consultar o vínculo e verificar o encerramento definitivo.

### Tests for User Story 3 ⚠️

- [X] T052 [P] [US3] [QA] Preparar passada aberta, futura associada, pulada e futuras abertas. Alterar valor, primeira data prevista (âncora) e frequência; pausar dia 05/04 e retomar 06/05 na regra de dia 5. Exigir próximo dia 05/06, identidade preservada, nada acumulado na pausa e vínculo intacto. Encerramento definitivo e concorrência com geração/decisão. INV-FIN-007, INV-FIN-008. Arquivos: `server/src/test/java/com/deltafinance/integration/RecurringLifecycleIT.java`. Ref. FR-001, FR-008, FR-009, FR-012; SC-004. Dep. T050.

- [X] T053 [P] [US3] [QA] Cobrir PATCH de regra, PAUSE/RESUME/END e histórico paginado: versão obsoleta, vigência local, repetição, 401/403 e 404 indistinguível para IDs/filtros/cursores alheios. Testar PATCH com `null` removendo categoria e estimativa variável, com a projeção correspondente. A troca de conta bancária/categoria do titular exige validação própria. G5/G7, INV-FIN-015. Arquivos: `server/src/test/java/com/deltafinance/api/RecurringLifecycleContractIT.java`. Ref. FR-001, FR-009, FR-010; SC-005. Dep. T050.

- [X] T054 [P] [US3] [QA] Escrever testes de edição avançada, pausa/retomada/encerramento e histórico. Exigir presença de “Ativa”, “Pausada”, “Encerrada” e consequência com vigência e reversibilidade no diálogo aplicável; ausência de “Excluir tudo”, alerta genérico e opção de retomar encerrada. Cobrir foco e navegação por teclado. Arquivos: `client/src/features/recurring/__tests__/RuleLifecycle.test.tsx`. Ref. FR-009, FR-011; SC-004, SC-005. Dep. T050.

### Implementation for User Story 3

- [X] T055 [US3] [BE] Editar termos versionados desde hoje; recalcular futuras abertas, preservar passadas e decisões, permitir limpar categoria e estimativa opcionais. Validar conta bancária apagada/categoria inativa, interromper geração quando a conta bancária sumir e exigir correção para retomar. T052/T053, G5, INV-FIN-007, INV-FIN-015. Arquivos: `server/src/main/java/com/deltafinance/recurring/application/RecurringRuleService.java`. Ref. FR-001, FR-009, FR-010. Dep. T052, T053, T054.

- [X] T056 [US3] [BE] Pausar, retomar e encerrar com locks/versionamento do gerador. Distinguir fora da cadência de fora do horizonte, restaurar hoje só quando pertencer à cadência e manter histórico de revisões/decisões com ator e instante. Consultar passado aberto mesmo após encerramento. Passar T052. Arquivos: `server/src/main/java/com/deltafinance/recurring/application/RecurringRuleLifecycle.java`. Ref. FR-002, FR-008, FR-009, FR-012. Dep. T055.

- [X] T057 [US3] [BE] Expor edição, lifecycle e history por titular, ações disponíveis e data de vigência, ordenar histórico por instante/ID e versões no mesmo dia. Usar ProblemDetail/versão e validar T053 incluindo conflitos sem mudança parcial. G5/G7. Arquivos: `server/src/main/java/com/deltafinance/recurring/api/RecurringRuleController.java`. Ref. FR-001, FR-009, FR-010. Dep. T056.

- [X] T058 [US3] [BE] [FE] Publicar PATCH/lifecycle/history e seus erros/ações por estado, regenerar tipos e completar cliente. Regredir openapi:check, G7. Arquivos: `specs/001-finance/contracts/openapi.yaml`, `client/src/lib/api/schema.d.ts`, `client/src/lib/api/domains/recurring.ts`. Ref. FR-001, FR-009, FR-010. Dep. T057.

- [X] T059 [US3] [FE] [UX] Integrar a edição avançada, a lista de regras e as confirmações de ciclo com dados da API. Exibir a lista com estados “Ativa”, “Pausada” e “Encerrada”, ações válidas e navegação ao detalhe. Testar presença de “A mudança vale para previsões abertas a partir de hoje.”, “Pausar regra”, “Retomar regra”, “Encerrar regra”, a próxima data da cadência após retomada e o aviso imediato/definitivo do contrato. Limpar categoria e estimativa opcionais pela edição e refletir na agenda. Asserir ausência de “Excluir tudo”, hint redundante, ação impossível, controles de ativação e avisos sobre funcionalidades futuras. Passar T054. Arquivos: `client/src/features/recurring/pages/RecurringPage.tsx`, `client/src/features/recurring/components/RuleEditor.tsx`, `client/src/features/recurring/components/RuleLifecycle.tsx`, `client/src/features/recurring/components/RuleList.tsx`, `client/src/features/recurring/__tests__/RuleLifecycle.test.tsx`, `client/src/features/recurring/__tests__/RuleList.test.tsx`. Ref. FR-001, FR-009, FR-011. Dep. T058.

- [X] T060 [US3] [FE] [UX] Apresentar decisões e “Detalhes”, com origem, atualização, cobertura e data da decisão qualificadas quando disponíveis. Testar presença de “Histórico”, estado uma vez por linha, identidade da transação confirmada, “Sugestão ignorada”, “Associação desfeita” e “Associação invalidada” com motivo aplicável, e “Cobertura parcial” quando comprovada; ausência de data secundária no card, campo expurgado, código interno e métrica inaplicável. Mostrar “A conta bancária foi removida. Escolha outra para retomar a regra.” quando aplicável. Arquivos: `client/src/features/recurring/components/RuleHistory.tsx`, `client/src/features/recurring/__tests__/RuleHistory.test.tsx`. Ref. FR-004, FR-009, FR-010, FR-011. Dep. T059.

- [X] T061 [US3] [QA] Percorrer edição, pausa, retomada e encerramento com histórico e datas distintas. Testar presença das ações válidas, associação anterior, previsão passada em aberto, próxima data da cadência após retomada e data da decisão no histórico; ausência de ocorrência do intervalo pausado, botão de retomada após encerrar e estado repetido. Conferir foco de retorno e anúncio de resultado. Arquivos: `client/e2e/recurring-lifecycle.spec.ts`. Ref. FR-009, FR-011, FR-012; SC-004, SC-005. Dep. T060.

**Checkpoint** · Datas da pausa excluídas e decisões históricas consultáveis.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose** · Fechar privacidade, compatibilidade, acessibilidade e validação operacional. A composição do Dashboard é opcional e vem separada das regressões obrigatórias dos seus indicadores.

- [X] T062 [BE] [QA] Incluir regras, ocorrências, preferências e decisões no fluxo de exportação pessoal segundo a política existente. Testar exportação A/B, decifragem autorizada, omissão de segredos e metadados expurgados; regredir ExportIT. G5/G6/G10, INV-FIN-015, INV-FIN-025, INV-FIN-026. Arquivos: `server/src/main/java/com/deltafinance/privacy/application/ExportDatasetCatalog.java`, `server/src/test/java/com/deltafinance/integration/ExportIT.java`. Ref. FR-009, FR-010; SC-005. Dep. T061.

- [X] T063 [BE] [QA] Integrar expurgo ordenado à exclusão do titular e retirada de detalhes do extrato no descarte de conexão. Cobrir ConnectionService.remove com descarte individual e DisconnectService com descarte global: no commit, limpar cópias da origem e revogar os comprovantes F07 anteriores do titular conforme o contrato de replay. Antes de 24 h testar repetição da chave, detalhe, histórico e exportação, concorrência com preenchimento do cache, rollback, desconexão sem descarte e isolamento de B. Testar remoção manual de origem sem bloquear a exclusão, conservação da decisão permitida e dados de B intactos. Regredir IsolationIT, SecretHandlingIT e política existente. G5/G6, INV-FIN-015, INV-FIN-025, INV-FIN-026. Exercitar falhas de leitura/escrita com SecretHandlingIT: registros e ProblemDetail só contêm códigos sanitizados, sem quantia, nome, descrição, segredo ou payload. Subgates verificáveis: (a) descarte individual; (b) descarte global; (c) replay/cache/rollback; (d) remoção manual e isolamento de B. Arquivos: `server/src/main/java/com/deltafinance/privacy/application/AccountDeletionService.java`, `server/src/main/java/com/deltafinance/privacy/application/DisconnectService.java`, `server/src/main/java/com/deltafinance/connections/application/ConnectionService.java`, `server/src/test/java/com/deltafinance/integration/RecurringPrivacyIT.java`. Ref. FR-009, FR-010; SC-005. Dep. T062.

- [ ] T064 [FE] [UX] Opcional, fora do MVP, executar apenas se a composição do Dashboard for adotada. Consumir a lista escopada existente, em seção “Próximas previsões” com até 3 abertas, por data e ID, link para a agenda e nenhum card quando vazio. Testar presença do título e estado/data únicos por linha para 1–3 itens; ausência de quarta linha, badge duplicado, saldo projetado entre os indicadores e placeholder zero. Regredir DashboardIT e T012/T049 em ambas as variantes. INV-048, INV-FIN-004, INV-FIN-015, INV-FIN-017. Arquivos: `client/src/features/dashboard/pages/DashboardPage.tsx`, `client/e2e/dashboard.spec.ts`. Ref. FR-003, FR-004, FR-011; pedido 9 opcional. Dep. T063.

- [X] T065 [QA] [UX] Incluir a rota na auditoria; exercer agenda/revisão/resultado com teclado, axe e screenshots sintéticos nas larguras 320/360/390/768/1280 e alvos de 44 px. Testar presença de nomes acessíveis, loading, foco inicial/retorno e estados visíveis únicos; ausência do vocabulário proibido, plural artificial, repetição e quantias indevidas no modo privado. G6/G10, INV-FIN-026. Arquivos: `client/e2e/auditRoutes.ts`, `client/e2e/a11y-app.spec.ts`, `client/e2e/responsive-app.spec.ts`. Ref. FR-004, FR-007, FR-011; SC-005. Dep. T063.

- [X] T066 [DOC] Registrar decisão modular, limite de geração, recuperação da janela, referência histórica, limitação atual da contraparte e operação de chaves/backup. Usar o próximo número de ADR disponível. Referenciar INV-046, INV-047, INV-048 e G1/G4/G6/G8/G9. Arquivos: `docs/adr/0014-recurring.md`, `docs/operations.md`. Ref. FR-002, FR-008, FR-010; SC-001, SC-004. Dep. T065.

- [ ] T067 [QA] [DOC] Executar quickstart e registrar resultados rastreáveis: Maven verify com IT realmente executados, frontend verify/format, openapi:check, Playwright com resultado individual de recurring-agenda.spec.ts, recurring.spec.ts e recurring-lifecycle.spec.ts, cenários de concorrência e medidas de UI. Inspecionar planos de consulta em extrato denso, filtro antes da decifragem e leituras em lote. Regredir os fluxos da matriz abaixo; se a variante T064 for entregue, incluir seus testes neste gate. Documentar falhas observadas sem decretar isenção por VIS-* ou KF-*. Arquivos: `specs/009-lancamentos-recorrentes/quickstart.md`, `docs/review-checklist.md`. Ref. FR-001–FR-012; SC-001–SC-006. Dep. T066, T051, T064 (se adotada).

**Checkpoint** · Portões técnicos e de compreensão aferidos, com resultado da variante opcional registrado.

---

## Dependencies & Execution Order

### Phase Dependencies

Setup T001–T002 → Foundational T003–T007 → US1 T008–T027 → US2 T028–T050 → US3 T052–T061 → Polish. O ensaio de compreensão T051 depende do fluxo US2 pronto e pode decorrer durante US3. A entrega final requer seu resultado. T064 é opcional e não bloqueia qualquer história. Se executada, também precede a validação final T067.

### User Story Dependencies

US2 consome regras e ocorrências de US1. US3 reutiliza suas identidades e, para comprovar preservação de vínculos reais, o caminho de confirmação da US2. Cada checkpoint tem um cenário independente com dados próprios. O formulário, o cliente OpenAPI, o scheduler de manutenção e o contrato canônico têm edições serializadas. Implementar o domínio antes do serviço, o serviço antes da borda e o contrato tipado antes das interações integradas.

### Parallel Opportunities

| Lote | Pré-requisito comum | Trabalho que pode ocorrer ao mesmo tempo |
| --- | --- | --- |
| US1 | T007 | T008–T012, cinco arquivos diferentes para calendário, geração, linha, contrato HTTP e proteção do realizado. |
| US2 | T027 | T028–T033, seis arquivos diferentes para política, API, importação, cartão, concorrência e revisão. |
| US3 | T050 | T052–T054, três arquivos diferentes para vigência, contrato HTTP e controles da regra. |

### Parallel Example: User Story 1

Executar a escrita de T008 (`RecurringCalendarTest.java`) e T010 (`OccurrenceRow.test.tsx`) após T007. Integrar e executar ambas com o código da história.

### Parallel Example: User Story 2

Executar T029 (`RecurringDecisionContractIT.java`) e T031 (`RecurringCardIT.java`) após T027. A primeira confere o contrato e a segunda observa o motor real de faturas.

### Parallel Example: User Story 3

Executar T052 (`RecurringLifecycleIT.java`) e T054 (`RuleLifecycle.test.tsx`) após T050. A primeira cobre a vigência no banco e a segunda cobre decisões e avisos na interface.

## Implementation Strategy

**MVP First** · Entregar Setup, Foundational e US1. Demonstrar cadastro, calendário, valores em aberto e separação do realizado antes de iniciar a associação.

**Incremental Delivery** · Acrescentar revisão e confirmação no extrato (US2), depois gestão da vigência e histórico (US3). Na entrega principal, manter a agenda em Planejamento conforme o plano. A extensão opcional T064 admite zero a três linhas no Dashboard, sem ampliar consultas ou agregações do realizado. A regressão dos totais de Dashboard, orçamento e relatórios é obrigatória com ou sem o bloco.

## Auditoria de cobertura

### Visões, estado único e identidade do lançamento

| Situação sob teste | O que comprova a aceitação | Tarefas |
| --- | --- | --- |
| Previsão de 05/05 vista em 04/05 | A linha exibe “Prevista” uma vez e 05/05 como data principal. Em 05/05 muda para “Prevista para hoje” uma vez. | T008, T010, T022, T027 |
| Mesma previsão vista em 06/05 sem decisão | A linha exibe “Sem correspondência” uma vez e mantém 05/05. “Aguardando identificação” aparece apenas no título da fila. Ausência de “Vencida”, “Em atraso” e “Inadimplente”. | T010, T022, T027, T044 |
| Ocorrência correspondida | Depois da decisão a linha exibe “Associada” uma vez e deixa a fila de abertas. No registro próprio do extrato, “Efetivado” aparece uma vez junto à data efetiva. | T010, T033, T044–T046, T050 |
| Duas descrições coincidem | Revisão, confirmação, resultado e detalhe preservam o transactionId escolhido. Conta bancária, descrição, valor e data permitem ao titular reconhecer o débito. Com data coincidente, os dois registros continuam distinguíveis pelo estado e pelo contexto. | T029, T033, T038–T039, T042–T046, T050–T051 |

### Requisitos e cenários de aceitação

| Requisito | Tarefas que o materializam e verificam |
| --- | --- |
| FR-001 · Cadastro, valor e edição | T011, T013–T014, T019–T023, T052–T059 |
| FR-002 · Calendário, horizonte, idempotência | T002–T004, T008–T009, T013–T016, T027, T052, T056 |
| FR-003 · Agenda e somas por grupo | T012, T018–T020, T022, T025–T027, T044, T049 |
| FR-004 · Identidade, estado e data dos dois lados | T010–T011, T022, T033, T038, T043–T046, T050–T051, T060 |
| FR-005 · Elegibilidade e tolerâncias | T028–T031, T034–T038, T042–T045 |
| FR-006 · Sugestão, escolha manual e confirmação explícita | T028–T030, T036–T040, T042–T045, T047–T050 |
| FR-007 · Prévia e efeito financeiro | T029–T033, T038–T039, T043, T045–T051 |
| FR-008 · Exclusividade, reversão, cartão | T003–T007, T029–T032, T035–T041, T046–T050 |
| FR-009 · Vigência, alterações e decisões históricas | T004, T014, T039–T041, T052–T063 |
| FR-010 · Revalidação, titularidade e privacidade | T003–T007, T009, T011, T014–T019, T029–T032, T037–T043, T053, T057, T062–T063 |
| FR-011 · Copy e acessibilidade | T010, T021–T027, T033, T044–T048, T050–T051, T054, T059–T061, T065 |
| FR-012 · Estados e precedência | T008, T010, T013, T018, T022, T027, T040–T041, T052, T056 |

As referências AC abaixo seguem a ordem numerada de cada história na especificação.

| História | AC → tarefas | Critérios de sucesso |
| --- | --- | --- |
| US1 | AC1 → T008–T009/T012/T023/T027; AC2 → T009/T015–T019; AC3 → T010/T022/T027; AC4 → T008/T010/T017/T024/T027; AC5 → T018/T025/T049 | SC-001, SC-004, SC-005, SC-006 |
| US2 | AC1 → T033/T038/T045/T051; AC2 → T039/T046/T049–T050; AC3 → T038/T049; AC4 → T030/T037/T040/T044/T045; AC5 → T031/T035/T049; AC6 → T038/T046/T049; AC7 → T030/T039/T044/T048 | SC-002, SC-003, SC-004, SC-005, SC-006 |
| US3 | AC1 → T052/T055/T060; AC2 → T052/T056/T061; AC3 → T053/T056–T061 | SC-004, SC-005 |

### Regressões dos fluxos existentes

| Fluxo / invariante da F00 | Regressão obrigatória na implementação |
| --- | --- |
| FLOW-SYNC-CONNECTION, FLOW-RECONCILE, G1/G3, INV-FIN-003/006/007/008/019 | T016, T030, T034, T036–T041, T048. Rodar SyncRecoveryIT, ImportIntegrityIT e InternalMatchIT junto ao teste da F07. |
| FLOW-RECALCULATE-INVOICE, G2, INV-FIN-002/010/011/012 | T031, T035, T049. Rodar InvoiceIT e FinalInvoiceIT para compra, parcela e pagamento; preservar a fatura fechada/paga. |
| Dashboard, relatórios e orçamento, INV-FIN-001/004/016/017 | T012, T049, T064 se adotada. Comparar resumo e composição sem ocorrência, com ocorrência aberta e após decisão. Rodar DashboardIT e FinalFinancialRulesIT. |
| Persistência, autenticação e privacidade, G4/G5/G6/G7, INV-FIN-015/025/026 | T003–T007, T011, T029, T053, T062–T063, T067. MigrationIT, IsolationIT, KeyRotationIT, SecretHandlingIT, ExportIT e tipos gerados acompanham os testes novos. |
| Navegação e interface, G6/G10, FR-011 | T021–T027, T044–T051, T059–T061, T065. Regredir navigation.spec.ts, responsive-app.spec.ts e a11y-app.spec.ts com dados sintéticos. |

**Resultado da auditoria documental** · 67 tarefas abertas. Os 12 requisitos funcionais, os 15 AC numerados, os seis critérios de sucesso e as dez frentes solicitadas têm implementação ou verificação atribuída. Cada tarefa informa o requisito ou a diretriz correspondente. Os 14 marcadores [P] se limitam a três lotes sem caminho de escrita comum. A ordem e a dependência condicional de T064 para a aceitação da variante são acíclicas. Calendário, geração, scheduler, política de seleção, prévia, decisão, revalidação, API e confirmação visual têm entregas distintas. A execução dos testes e a observação das telas pertencem às histórias de implementação.
