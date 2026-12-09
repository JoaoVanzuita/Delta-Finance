# Pesquisa — Limpeza técnica

**F18 · 024-limpeza-tecnica · 08/12/2026** · [Especificação](spec.md) · [Plano](plan.md)

Resolver as decisões em aberto antes do desenho. Cada item registra a escolha, o motivo e o que foi descartado. Nenhuma decisão abaixo muda regra financeira.

## R1 — Como provar que cada rotina de manutenção já cumpriu o papel antes de removê-la

**Decisão.** A remoção de cada rotina depende de evidência datada de execução não simulada em produção **e** em desenvolvimento, registrada em `docs/adr/0025-manutencao-historica-aposentada.md` com versão, resultado e quantidade de registros afetados. Rotina sem evidência em alguma base vira migração Java idempotente antes da remoção. A remoção é por rotina, não em bloco.

**Racional.** As nove rotinas são `ApplicationRunner` condicionados por propriedade (`delta.categories.backfill`, `delta.categories.investment-rename`, `delta.categories.salary-backfill`, `delta.categories.card-payment-backfill`, `delta.categories.internal-transfer-backfill`, `delta.transactions.currency-repair`, `delta.transactions.pending-dedup`, `delta.cards.backfill`, `delta.invoices.payment-allocation-repair`). Elas existiram para corrigir dados de uma base de referência; apagar sem evidência deixa bases silenciosamente sem o reparo, o que viola o princípio VI. O ADR é o registro auditável que a governança exige.

**Alternativas descartadas.** Remover todas de uma vez confiando no estado atual do banco local, que não prova nada sobre outras instalações. Manter todas e apenas documentá-las como obsoletas, que preserva o custo de manutenção que esta fase existe para eliminar.

## R2 — Como transformar uma rotina em migração idempotente sem parâmetros de ambiente

**Decisão.** A migração reproduz o predicado do reparo, e não o seu relatório: aplica a correção apenas nas linhas que ainda satisfazem a condição de defeito. Parâmetros que hoje vêm por propriedade (`accountReference`, `fromBillMonth`, `untilBillMonth`, janela de meses) são derivados dos dados — todas as contas do usuário para a realocação de pagamento, todo o histórico para a promoção de compras pendentes. Concluída a migração, o predicado fica vazio e reaplicar não altera nada.

**Racional.** Idempotência por predicado não exige coluna de controle, tabela de estado nem registro de execução, e continua correta em bases que já receberam o reparo manualmente. É o mesmo princípio que a constituição exige de migração: funcionar em banco vazio e em banco já migrado.

**Alternativas descartadas.** Marcar execução em tabela de controle, que adiciona estado permanente para uma operação única. Reaproveitar o `dry-run` dos runners como migração, que mantém `JdbcTemplate` e `ApplicationContext` no caminho de inicialização — exatamente o que se quer eliminar.

## R3 — Como reconhecer a mesma instituição sem guardar o nome em claro

**Decisão.** A verificação decifra `institution_name_enc` das conexões do próprio titular e compara os nomes normalizados (aparência, caixa e espaços), descartando conexões `ITEM_UNAVAILABLE`. A comparação acontece em memória, dentro do limite de conexões já configurado, e não cria índice, coluna nem HMAC novo.

**Racional.** O modelo do provedor hoje expõe apenas `PluggyItem.institutionName`; não há identificador de conector no domínio. O universo comparado é o das conexões ativas do titular, que é limitado por configuração (ordem de poucas unidades), então decifrar e comparar é custo irrelevante. Criar um HMAC de instituição seria uma nova coluna cifrada, com backfill e rotação, para resolver um universo minúsculo. Se o provedor passar a informar identificador de conector, ele substitui a comparação sem mudar a regra nem o contrato.

**Limitação registrada.** Nomes grafados de forma diferente pelo provedor para o mesmo banco não são detectados. A consequência é permissiva — aceita um segundo item — e nunca bloqueia um cadastro legítimo, o que é o erro aceitável.

**Alternativas descartadas.** Coluna `institution_hmac` com índice único por usuário: exige migração, backfill e rotação para um ganho marginal. Comparação de nomes em texto claro persistido: violaria o princípio IV.

## R4 — Onde a recusa entra e qual erro devolve

**Decisão.** A verificação vive em `banking/application/ConnectionService`, aplicada em `add` e em `updateItemId`, depois das validações que já existem (credenciais, item repetido, limite de conexões) e antes de persistir. A recusa é `422` com código `CONNECTION_DUPLICATE_INSTITUTION`, `ProblemDetail` e texto que nomeia o banco e explica as cotas.

**Racional.** Item repetido continua tendo precedência, porque é o erro mais específico. Colocar a regra depois do limite de conexões mantém a mensagem correta quando os dois problemas coexistem. `422` distingue a recusa semântica de `409`, hoje usado para conflito de estado (limite, credencial incompleta, item já conectado), preservando a semântica existente sem renumerar códigos.

**Alternativas descartadas.** Tratar como `409` reaproveitando `ITEM_ALREADY_CONNECTED`, que confundiria dois problemas diferentes e deixaria a interface sem o caminho correto. Verificar no controlador, que viola o princípio V ao mover regra para a camada de API.

## R5 — Como medir e registrar o consumo estimado de cotas

**Decisão.** `sync_run` ganha `quota_estimate integer not null default 0` (migração `V040`), preenchido ao final de cada execução com o número de leituras de produto ponderado pelo custo relativo de cada recurso já conhecido (contas, transações, investimentos, faturas). O valor é diagnóstico, não sensível, e não entra em tela.

**Racional.** O plano pede diagnóstico de cotas por item, e o registro de execução já é a fonte operacional por tentativa. Um inteiro derivado dos contadores existentes não exige chamada nova ao provedor nem guarda payload. Coluna aditiva com default atende o princípio VI sem backfill.

**Alternativas descartadas.** Persistir o payload de cotas do provedor, que traria dado bruto para o banco. Calcular em memória na leitura, que perderia a série histórica justamente onde o diagnóstico precisa dela.

## R6 — Como fundir `integrations` e `connections` sem regressão de sincronização

**Decisão.** Mover por subpacote, na ordem `credentials` → `connections` → `sync` → `quality`, em commits separados dentro do incremento. As duas classes de ligação que existem só para atravessar a fronteira entre as áreas desaparecem: `ConnectionCounter` e seu adaptador viram chamada direta, e os eventos `IntegrationDisconnectedEvent` e `IntegrationCredentialsUpdatedEvent` viram chamadas diretas no encerramento da integração e na atualização de credenciais. Os quatro adaptadores que implementam portas declaradas em `accounts` (`ConnectionStatusAdapter`, `ConnectionNameAdapter`, `ConnectionReservedBalanceTreatmentAdapter`, `AccountBalanceQualityAdapter`) e o de fatura (`CardBillImportQualityAdapter`) perdem a classe: o serviço correspondente de `banking` implementa a porta diretamente. `ConnectionController`, `IntegrationController` e `SyncController` mantêm caminho, payload e códigos; as tabelas `pluggy_integration`, `pluggy_connection`, `sync_run` e `sync_job` não são tocadas. `BUSINESS_MODULES` e `FINANCIAL_MODULES` em `ModuleBoundaryTest` passam a listar `banking`.

**Racional.** As portas em `accounts/application` existem porque `banking` depende de `accounts` para importar contas; a dependência inversa direta fecharia um ciclo vedado pelo princípio V. Manter a porta e remover a classe adaptadora elimina a indireção sem criar ciclo, e as suítes de importação e de qualidade continuam servindo de prova de não regressão, atendendo ao princípio VIII: é redução de indireção, não reescrita de sincronização.

**Alternativas descartadas.** Fusão big-bang em um commit, que impede identificar qual passo regrediu. Remover também as portas de `accounts` e chamar `banking` diretamente, que criaria ciclo entre módulos. Manter `credentials` em `integrations` e mover só as conexões, que perpetuaria o custo que a fase existe para eliminar.

## R7 — Quais operações obsoletas saem nesta entrega e como evitar quebra de cliente

**Decisão.** Saem do contrato e do código, nesta entrega, as quatro operações que a F21 marcou `deprecated` sem consumidor: `GET /budgets/months/{month}/entries`, `GET /investments/contributions`, `PUT /accounts/{id}/reserved-balance-treatment` e `POST /invoices/{id}/reconcile-provider`. Antes de remover, uma busca no cliente confirma zero uso em `client/src` além de `schema.d.ts`; depois, os tipos são regenerados e `npm run openapi:check` fecha sem diff.

**Racional.** Manter rota sem consumidor é contrato que promete comportamento que ninguém sustenta, e a especificação da F21 declarou que a remoção caberia aqui. Conferir o cliente antes de apagar evita quebrar tela por dependência esquecida.

**Alternativas descartadas.** Remover só no próximo ciclo, que deixaria a limpeza incompleta e a contagem de operações obsoletas diferente de zero. Remover sem regenerar tipos, que deixaria `schema.d.ts` descrevendo rotas inexistentes.

## R8 — O que fazer com os gráficos de evolução e de categorias

**Decisão.** Ambos permanecem em "Ver análise" nesta entrega. A decisão fica registrada em `evidence/verification.md` como pendência com data de revisão, e a remoção só acontece se a medição de uso registrada mostrar zero acessos no período.

**Racional.** A história manda decidir com base em uso, e não existe medição de acesso por componente no produto. Remover sem evidência contradiz a própria especificação e o princípio X, que exige ação justificada. Permanecer é a escolha reversível.

**Alternativas descartadas.** Remover por simetria com as outras telas antigas, que eliminaria a única visualização de série e de composição fora do Início. Manter indefinidamente sem registro, que deixaria a decisão em aberto para sempre.

## R9 — Como as rotinas deixam de existir sem esvaziar a evidência histórica

**Decisão.** O conteúdo dos reparos que já rodaram fica descrito no ADR — o que cada um corrigia, quando rodou e quantas linhas afetou — e não em código. `docs/operations.md` perde a seção "Manutenção histórica" e mantém as operações permanentes (`KeyRotationRunner`, `AssistedPasswordResetRunner`), que não são históricas.

**Racional.** O valor de um reparo já aplicado é a memória do que aconteceu com os dados, não o código que o aplicou. `TransferCategoryIT` hoje executa `InternalTransferCategoryBackfillService` como preparação de cenário; passa a montar o estado pelo próprio fluxo de importação e correção, que é o caminho que existe em produção.

**Alternativas descartadas.** Manter os serviços sem os runners "por segurança", que deixa metade do código morto no produto e mantém a contagem de classes de manutenção diferente de zero. Manter o `TransferCategoryIT` acoplado ao serviço, o que impediria a remoção.
