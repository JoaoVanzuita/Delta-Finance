# Quickstart — F02: jornada de instituições conectadas

**Feature**: `specs/004-connected-institutions-journey`
**Objetivo**: validar a implementação da F02 de ponta a ponta, sem dados reais,
sem contatar a Pluggy real e sem persistir segredo no navegador.

## Pré-requisitos

- Java 25 (Temurin) e Maven Wrapper do repositório.
- Docker disponível para Testcontainers/PostgreSQL 18.
- Node.js 24 e npm 11 no `client/`.
- Nenhuma credencial real da Pluggy em variáveis, fixtures, screenshots ou logs.
- Feature dir: `specs/004-connected-institutions-journey/`.
- Branch de trabalho sugerida: `004-connected-institutions-journey`.

## 1. Ler os artefatos antes de codar

1. [`spec.md`](./spec.md)
2. [`plan.md`](./plan.md)
3. [`research.md`](./research.md)
4. [`data-model.md`](./data-model.md)
5. [`contracts/connections-api.md`](./contracts/connections-api.md)
6. [`contracts/onboarding-ui.md`](./contracts/onboarding-ui.md)

Confirme no código atual:

- `ConnectionService.add` importa de forma síncrona.
- `SyncJobService.enqueueConnection` já enfileira `SYNC_CONNECTION`.
- `ConnectionQualityPolicy` trata job ativo como `IMPORT_PENDING`.
- `ConnectionView.accountCount` é agregado; `ConnectionQualityDetail.products`
  traz contagens separadas de `ACCOUNTS`/`CREDIT_CARDS`.
- `IntegrationService.saveCredentials` valida antes de substituir.
- `SecretField`/`CredentialsDialog` mantêm o segredo write-only.
- O OpenAPI atual tem 65 paths/88 operações e `POST /connections` sem o novo
  parâmetro.

## 2. Backend — importação inicial assíncrona

Depois de implementar o parâmetro opcional:

```bash
cd server
./mvnw -B --no-transfer-progress \
  -Dit.test=ConnectionInitialImportIT,PluggyIntegrationSetupIT,ConnectionLimitIT,ConnectionRemovalIT,CredentialLifecycleIT,SecretHandlingIT,ConnectionQualityIT \
  failsafe:integration-test failsafe:verify
```

Esperado:

- `POST /connections?enqueueInitialImport=true` retorna `201` com conexão
  `ACTIVE`, `quality.state` em `IMPORT_PENDING`/`SYNCING`/`SYNCED` conforme o
  worker, `coverageState=UNKNOWN` até a coleta e `accountCount=0` antes da
  importação;
- nenhuma conta/transação é importada antes do worker;
- `SyncJobService.processNext` processa o job, coleta a cobertura e a conexão
  passa a `SYNCED`, com contas/transações e qualidade atualizada;
- `POST /connections` sem o parâmetro continua síncrono e não duplica dados;
- Item inválido, credencial inválida, duplicidade e limite não criam conexão;
- o worker não duplica importação em caso de retry;
- nenhum Item ID integral, segredo ou payload aparece em resposta/log.

Migration dos metadados históricos:

```bash
cd server
./mvnw -B --no-transfer-progress -Dit.test=MigrationIT failsafe:verify
```

Esperado: banco vazio e banco migrado até `V020` aceitam `V021`; a tabela
`connection_deletion_metadata` existe com FK/cascade, checks e índice; nenhuma
migration antiga foi editada.

Testes unitários relacionados:

```bash
cd server
./mvnw -B --no-transfer-progress \
  -Dtest=ConnectionQualityPolicyTest,ConnectionCoverageNormalizerTest,SyncJobTest \
  test
```

## 3. Contrato OpenAPI e tipos

```bash
cd client
npm run openapi:lint
npm run openapi:types
npm run openapi:check
```

Esperado:

- `POST /connections` documenta `enqueueInitialImport` (boolean, default
  `false`) e a resposta assíncrona;
- nenhum path/schema novo além do parâmetro;
- `client/src/lib/api/schema.d.ts` regenerado sem diff pendente;
- `ContractSurfaceIT` verde;
- a descrição não promete descoberta de Items nem Connect Token.

## 4. Frontend — testes unitários e de componente

```bash
cd client
npm run test -- journeyState ConnectionOnboardingWizard ConnectionResultSummary ConnectionsList SyncStatus
npm run typecheck
npm run lint
npm run format:check
```

Esperado:

- `journeyState` cobre a precedência da FR-053:
  configuração/credenciais → código/limite → ação necessária → importação
  pendente → parcial → erro temporário → sem dados → desconhecido → pronta;
- o wizard abre em `intro`, pula credenciais quando já configuradas, mostra
  erro de Item no campo e não cria conexão;
- credenciais inválidas preservam a configuração anterior;
- limite bloqueia antes do código e oferece administrar/remover;
- duplicidade mostra “instituição já conectada” e link para a lista;
- recarregar o wizard restaura etapa/contexto, mas não Client Secret nem Item ID;
- `ConnectionResultSummary` mostra contas e cartões separados, cobertura,
  “sincronização no provedor”, “consulta do Delta” e “importação local”;
- `accountCount` é rotulado como “contas e cartões importados”, não como contas;
- estados pendente/parcial/vazio não exibem zero artificial;
- o formulário mantém labels, `aria-invalid`, `aria-describedby` e foco.

## 5. Frontend — entradas contextuais

Testes de componente/rota:

- **Contas** com e sem dados: “Conectar instituição” é a CTA primária; “Nova
  conta manual” é secundária.
- **Cartões** com e sem cartões: “Conectar instituição” é a CTA primária;
  “Ver contas” permanece secundária.
- **Dashboard vazio** (sem conexões e sem dados importados): CTA primária.
- **Dashboard com dados**: nenhuma segunda CTA primária; ações atuais
  preservadas.
- Todas as entradas levam a
  `/settings/integration/connect?from=<contexto>&step=intro`.

## 6. E2E e acessibilidade

```bash
cd client
npm run test:e2e -- integration-onboarding.spec.ts integration-setup.spec.ts a11y.spec.ts
```

Esperado:

- fluxo completo a partir de Contas, Cartões e Dashboard vazio;
- configuração avançada quando não há credenciais;
- código da conexão com ajuda e erro de campo;
- `201` assíncrono, navegação imediata e estado “importação inicial em
  andamento”;
- resultado com instituição, contas/cartões, cobertura, frescor e importação
  local;
- retomada por reload sem segredo/Item ID na URL ou storage;
- limite e duplicidade com mensagens acionáveis;
- desativação e exclusão com consequências distintas;
- teclado, foco, leitor de tela e axe sem violações críticas;
- nenhum `Client Secret`, Item ID integral, `apiKey` ou `connectToken` no DOM,
  URL, `localStorage`, `sessionStorage` ou logs do teste.

## 7. Screenshots e evidência visual

Atualizar `client/screenshots/captures.ts` com:

- página central “Instituições conectadas” (desktop/mobile, claro/escuro);
- wizard em `intro`, `credentials`, `code` e estado de validação;
- resultado com importação pendente e concluída;
- limite atingido;
- diálogo de desativação/exclusão;
- Dashboard vazio com CTA.

Executar:

```bash
cd client
npm run screenshots -- --grep "integration"
```

Esperado:

- capturas geradas em `client/screenshots-output/` com manifesto;
- nenhuma credencial, Item ID integral ou valor financeiro real;
- estados de foco/erro visíveis e legíveis;
- breakpoints 360/390/768/1280/1440 e tema escuro quando aplicável.

## 8. Gates completos

```bash
cd server
./mvnw verify

cd ../client
npm run verify
npm run format:check
```

Esperado:

- backend verde, incluindo ArchUnit, migrações, autenticação, isolamento e
  contrato;
- frontend verde, incluindo `openapi:check`, typecheck, lint, testes, build,
  E2E e axe aplicáveis;
- nenhuma migration antiga editada; `V021__connection_deletion_metadata.sql` com
  `MigrationIT` em banco vazio e migrado até `V020`; metadados exportados na
  privacidade e expurgados com a conta;
- nenhum segredo/PII em logs, fixtures, screenshots ou artefatos.

## 9. Validação manual restante

Sem credenciais reais no repositório:

1. Use o harness de E2E/screenshots com API stubada para validar a jornada
   visual e os estados.
2. Para validar contra o Meu Pluggy real, faça em ambiente local/homologação com
   credenciais pessoais fora do repositório:
   - configure Client ID/Secret;
   - autorize uma instituição no Meu Pluggy;
   - copie o Item ID do Item correto;
   - confirme que o Delta mascara o código, enfileira a importação e permite
     navegar;
   - confirme que a página central mostra instituição, contagens, cobertura,
     frescor e conclusão local;
   - confirme que desativar preserva histórico e excluir remove os dados
     importados, mantendo notas/categorizações como metadados históricos;
   - confirme que esses metadados aparecem na exportação de privacidade do
     titular e são apagados quando a conta é excluída.
3. Registre evidência datada e sanitizada; nunca anexe Item ID integral, segredo
   ou payload bancário.

## 10. Critérios de aceite da validação

- [ ] CTA primária em Contas/Cartões e Dashboard vazio.
- [ ] Configuração avançada acessível e não dominante.
- [ ] Client Secret write-only, sem storage/URL/log.
- [ ] Item ID mascarado após salvar.
- [ ] Item inválido não cria conexão.
- [ ] Importação inicial não bloqueia navegação.
- [ ] Resultado com contagens separadas, cobertura, frescor e importação local.
- [ ] Limite explicado como limite do conector.
- [ ] Desativar e excluir com consequências distintas.
- [ ] Teclado, leitor de tela, axe e responsividade verdes.
- [ ] OpenAPI e `schema.d.ts` sincronizados.
- [ ] Nenhum dado real ou segredo em evidência.

## 11. Baseline de testes registrada (T002)

A linha de base foi executada em 2026-11-23, antes das mudanças da F02, com os
testes abaixo. Na branch de partida (`e77b669`) as suítes da F02/F01 estavam
verdes. `InvoiceIT` mantém exatamente as três falhas conhecidas `KF-001`–`KF-003`
(registradas na baseline F00); elas **não** são regressões da F02 e não foram
mascaradas.

| Suíte | Resultado |
| --- | --- |
| `PluggyIntegrationSetupIT` | verde |
| `ConnectionLimitIT` | verde |
| `ConnectionRemovalIT` | verde |
| `CredentialLifecycleIT` | verde |
| `SecretHandlingIT` | verde |
| `ConnectionQualityIT` | verde |
| `ConnectionsList.test.tsx` | verde |
| `SyncStatus.test.tsx` | verde |
| `ConnectionQualityDrawer.test.tsx` | verde |
| `client/e2e/integration-setup.spec.ts` | verde |

### Resultado após a F02 (T049)

`cd server && ./mvnw verify`: 279 testes executados, com as mesmas três falhas
preexistentes de `InvoiceIT` (`KF-001`: `80.00` vs `0.00`; `KF-002`: 0 itens vs
1; `KF-003`: `POSTED` vs `SOURCE_REMOVED`). `MigrationIT`,
`ConnectionInitialImportIT`, `ConnectionQualityIT`, `ConnectionRemovalIT`,
`ConnectionLimitIT`, `CredentialLifecycleIT`, `SecretHandlingIT`, `ExportIT`,
`AccountLifecycleIT` e ArchUnit estão verdes. Nenhuma falha preexistente foi
classificada como regressão.

## 12. Cobertura de requisitos e roteiro de KPIs (T053)

- Todo FR-001–FR-053 e todos os AC de US1/US2/US3 têm task no `tasks.md`.
- Não há endpoint de descoberta, Connect Token ou fluxo comercial de Pluggy
  Connect.
- A F03 não é implementada aqui; o Dashboard só ganha o estado vazio da F02.
- Tasks de teste cobrem credenciais, Item inválido, job, limite, desativação,
  exclusão e metadados históricos.
- SC-002 é instrumentado no E2E de T025 (`integration-onboarding.spec.ts`) pelo
  tempo entre a CTA e a conexão criada/job enfileirado.
- SC-001, SC-005, SC-007, SC-008 e SC-012 são métricas de usabilidade/KPI
  pós-lançamento, com roteiro manual:
  1. SC-001: teste moderado com 5 pessoas sem ajuda, medindo conclusão.
  2. SC-005: tempo para localizar contagens/cobertura no resultado (≤ 30 s).
  3. SC-007: cenário desativar × excluir com confirmação correta.
  4. SC-008: pergunta sobre “limite de conexões ≠ limite de contas”.
  5. SC-012: contagem de suporte antes/depois do lançamento.
