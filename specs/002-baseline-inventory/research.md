# Research — F00 Baseline, Inventário e Guardrails

**Date**: 2026-11-22
**Feature**: [spec.md](./spec.md)
**Plan**: [plan.md](./plan.md)

Esta pesquisa resolve as decisões de planejamento da F00. Não há pendências de
clarificação. As questões de escopo, ambiente, rotas, fixtures e evidência foram
resolvidas por leitura do repositório e verificação do ambiente, conforme
registrado em [spec.md](./spec.md#clarifications).

## Decisão 1 — A F00 é documental e não altera produto

**Decision**: executar a F00 como auditoria controlada, produzindo documentos,
manifests, inventário, baseline visual/QA, invariantes, guardrails e ADRs apenas
quando necessários. Nenhum código de aplicação, migration, OpenAPI, UI ou
deployment é alterado.

**Rationale**: a Feature é preparação para F01–F09. O guia operacional define
F00 como baseline e guardrails, sem funcionalidade nova ou redesign. A
constituição exige evidência, preservação de arquitetura e não reescrita sem
falha reproduzível.

**Alternatives considered**:

- implementar já uma correção ou funcionalidade encontrada: rejeitado, pertence a
  F01–F09 e misturaria auditoria com mudança de produto;
- refatorar módulos durante o inventário: rejeitado, elimina a possibilidade de
  comparar a baseline com o estado original;
- criar um novo harness de screenshots: rejeitado, duplica ferramenta existente.

## Decisão 2 — A fonte da verdade é o código no commit registrado

**Decision**: usar o código, os testes, as migrations e o contrato no commit
registrado como fonte da verdade. O roadmap estratégico é um snapshot; o guia
operacional complementa a F00; a especificação base é `specs/001-finance/`.

**Rationale**: o roadmap atual termina na seção 2.3 e não contém todas as fases
detalhadas; o guia contém os prompts F00–F09; a especificação base está aprovada
e cobre o MVP. O repositório já demonstrou divergências entre documentos e
código, então nenhuma afirmação documental deve prevalecer sem confirmação.

**Alternatives considered**:

- tratar o roadmap como fonte completa: rejeitado, o arquivo está incompleto;
- reescrever o roadmap ou a especificação base: fora do escopo da F00;
- usar apenas a documentação: rejeitado, não prova o comportamento implementado.

## Decisão 3 — Usar a taxonomia de status e evidência da spec

**Decision**: classificar capacidades como `implemented`, `partial`, `not_found`
ou `uncertain`, e evidências como `observed`, `inferred` ou `hypothesis`, com as
regras de [spec.md](./spec.md#baseline-conventions).

**Rationale**: a taxonomia distingue ausência real de ausência de busca,
implementação parcial de implementação completa e inferência de observação. Isso
evita que F01–F09 tratem uma hipótese como fato.

**Alternatives considered**:

- binário presente/ausente: rejeitado, não representa implementação parcial ou
  busca inconclusiva;
- status por módulo apenas: rejeitado, uma capacidade pode existir em outro
  módulo, rota, migration ou teste.

## Decisão 4 — Busca ampla com sinônimos e evidência negativa

**Decision**: buscar orçamento, recorrência, lançamentos programados,
compromissos, forecasting/projeção e equivalentes em português e inglês, em
backend, frontend, OpenAPI, migrations, testes, documentação, CI e configuração.
Registrar termos, caminhos, ocorrências e conclusão.

**Rationale**: a varredura inicial encontrou apenas infraestrutura de
agendamento (sync, snapshots, retenção) e orçamento de consultas, não uma feature
de orçamento/recorrência. Isso não prova ausência; a busca precisa cobrir
sinônimos e outras camadas antes de concluir `not_found`.

**Alternatives considered**:

- procurar apenas nomes de módulos: rejeitado, a capacidade pode estar em outro
  domínio ou em uma migration;
- assumir ausência pela inexistência de rota: rejeitado pela restrição explícita
  da Feature.

## Decisão 5 — Documentar os fluxos pelo comportamento observado

**Decision**: documentar `SYNC_CONNECTION`, `RECONCILE` e
`RECALCULATE_INVOICE` com gatilho, atores, estados, idempotência, retry,
cancelamento, falhas, testes e extensões. Se o fluxo nominal não tiver
enfileiramento/handler dedicado, registrar o caminho real e marcar o nominal como
`uncertain` ou `not_found`.

**Rationale**: a leitura inicial encontrou `RECALCULATE_INVOICE` no enum
`SyncJobType`, mas o processamento em `SyncJobService` retorna sucesso sem uma
chamada dedicada; o recálculo de fatura aparece em `InvoiceBalanceService` e
listeners. A F00 deve confirmar o caminho real, não descrever a intenção do enum
como comportamento.

**Alternatives considered**:

- assumir que o enum representa um fluxo ativo: rejeitado, seria documentação sem
  evidência;
- omitir `RECALCULATE_INVOICE`: rejeitado, o usuário pediu explicitamente os três
  fluxos;
- propor remoção do enum: rejeitado, é decisão de F01+ e exigiria código.

## Decisão 6 — Reutilizar o harness de screenshots existente

**Decision**: usar `client/screenshots/captures.ts`, `db.ts`, `mockApi.ts`,
`playwright.screenshots.config.ts` e a saída `client/screenshots-output/`. Partir
da matriz existente de 59 entradas, 27 rotas de auditoria e viewports 1280/1440,
768, 360/390; tema claro em todas as rotas e escuro nos estados marcados, com
exceções documentadas.

**Rationale**: o harness já produz manifesto, galeria e imagens determinísticas
com dados fictícios, locale `pt-BR`, fuso `America/Sao_Paulo` e Chromium. Criar
outro harness aumentaria custo e divergência.

**Alternatives considered**:

- usar o banco local ou uma sessão real: rejeitado, risco de PII e
  irreprodutibilidade;
- criar um novo projeto de screenshots: rejeitado, duplicação;
- commitar todas as imagens da matriz: rejeitado por tamanho e ruído no
  repositório.

## Decisão 7 — Separar evidência estática, de execução e externa

**Decision**: registrar cada evidência como estática (leitura), de execução
(testes, screenshots, Compose) ou externa (CI/GitHub Actions, documentação do
provedor). Não misturar as classes.

**Rationale**: a leitura prova existência e estrutura, mas não prova
comportamento em runtime. A execução prova o comportamento no ambiente
registrado, mas não prova a origem externa. A separação evita conclusões
indevidas.

**Alternatives considered**:

- tratar leitura de código como prova de comportamento: rejeitado;
- tratar CI como execução local: rejeitado, o ambiente e os segredos diferem.

## Decisão 8 — Arquivar resultados de forma reproduzível e sanitizada

**Decision**: versionar relatórios Markdown, JSONs sanitizados, manifestos e um
conjunto curado de imagens em `specs/002-baseline-inventory/baseline/`. Manter
relatórios brutos em diretórios ignorados (`target/`, `playwright-report/`,
`test-results/`, `screenshots-output/`) e arquivar a matriz completa fora do Git
quando necessário, com hash e instrução de reprodução.

**Rationale**: o `.gitignore` já ignora saídas de build, relatórios e
screenshots. Versionar tudo aumentaria o repositório e o risco de conteúdo
sensível; não versionar nada impediria a revisão e a referência pelas próximas
Features.

**Alternatives considered**:

- versionar todas as saídas: rejeitado por tamanho e risco;
- não versionar nenhum artefato: rejeitado, a baseline precisa ser referenciável;
- usar apenas links para CI: rejeitado, nem toda execução tem retenção ou acesso.

## Decisão 9 — Executar comandos existentes e registrar limitações

**Decision**: executar, quando possível, `./mvnw verify`, `npm run verify`,
`format:check`, `test:e2e`, `screenshots`, `openapi:check`,
`check-version.sh` e validações de Compose. Registrar comando, ambiente,
resultado, duração, contagens, falhas e bloqueios. Não corrigir falhas
preexistentes.

**Rationale**: a spec e o guia exigem baseline reproduzível. O ambiente atual
tem Java 25, Maven, Node, Docker, Playwright e caches; a execução local é
viável. Ferramentas como gitleaks, trivy, actionlint e age não estão instaladas e
devem ser registradas como CI-only ou não aplicáveis.

**Alternatives considered**:

- apenas ler os testes: rejeitado, não prova execução;
- executar apenas no CI: rejeitado, nem sempre há acesso ou retenção;
- instalar novas ferramentas: rejeitado, a F00 não deve adicionar dependências.

## Decisão 10 — ADRs apenas para decisões que não podem esperar

**Decision**: criar ADR somente quando a decisão for necessária para tornar a
baseline reproduzível/interpretável, resolver uma contradição que bloqueie
F01–F09 ou definir retenção/formato de evidência. Usar o formato contexto,
decisão, alternativas, consequências e evidência. Se nenhum ADR for necessário,
registrar a justificativa.

**Rationale**: a maior parte da F00 é inventário. ADRs em excesso viram
prescrição arquitetural prematura e contrariam o escopo da Feature.

**Alternatives considered**:

- criar um ADR para cada decisão de formato: rejeitado, a spec e o plano já
  definem o formato;
- não criar nenhum ADR: rejeitado se surgir uma decisão que bloqueie a
  reprodutibilidade ou uma fase futura.

## Decisão 11 — Não alterar CI, workflows ou testes de produto

**Decision**: usar os workflows existentes (`ci.yml`, `security.yml`,
`release.yml`) e os testes existentes. Não adicionar jobs, testes de produto,
migrations, endpoints ou configurações de deployment.

**Rationale**: a F00 é uma auditoria. Alterar CI/testes mudaria o objeto medido e
poderia mascarar falhas preexistentes.

**Alternatives considered**:

- adicionar um workflow só para a baseline: rejeitado, aumenta escopo e
  manutenção;
- adicionar testes para o inventário: rejeitado, a validação é documental e
  baseada em schemas/checksums.

## Decisão 12 — A baseline é um snapshot datado

**Decision**: registrar commit, branch, estado da árvore, data, ambiente e
hashes. Atualizações posteriores devem criar um delta ou uma nova versão da
baseline, sem reescrever silenciosamente a evidência anterior.

**Rationale**: o código muda; uma baseline sem commit/data não é reproduzível e
não permite distinguir falha preexistente de regressão.

**Alternatives considered**:

- documento mutável sem versionamento: rejeitado, perde rastreabilidade;
- regenerar tudo a cada fase: rejeitado, o guia recomenda atualizar apenas o que
  estiver desatualizado.

## Open Questions to Confirm During Execution

Não são bloqueios de planejamento; são evidências a coletar na F00:

1. `RECALCULATE_INVOICE`: existe enfileiramento/handler em outro caminho ou é um
   tipo vestigial? Qual serviço/listener executa o recálculo real?
2. Cobertura de tema escuro: quais rotas principais ainda não têm captura escura
   no harness atual? Registrar exceção justificada; não alterar o harness nem a
   UI na F00.
3. ADRs: as referências ADR-0004/ADR-0005 têm fonte recuperável fora do
   repositório? Se não, registrar a lacuna.
4. Documentos contraditórios: por exemplo, recomendação final de HTTP versus
   seções de TLS/`lan-http` no documento de arquitetura; registrar a decisão
   vigente no código/configuração.
5. CI: há histórico de execuções acessível no momento da F00? Se não, registrar
   a limitação e usar a definição dos workflows.
