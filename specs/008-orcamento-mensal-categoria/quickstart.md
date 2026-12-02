# F06 · Roteiro de validação após a implementação

Pré-requisitos: checkout da feature implementada, JDK 25, Docker disponível para Testcontainers, Node 24 e npm 11. Usar PostgreSQL de teste descartável, key ring de teste e `PluggyStub`. Não é necessário configurar uma conexão bancária real. Os novos testes sugeridos abaixo serão criados na implementação.

## Ambiente e execução

A partir da raiz do projeto, preparar o cliente:

```sh
cd client
npm ci
npx playwright install chromium
```

Em um terminal na raiz, executar a verificação do servidor. Ela inclui ArchUnit, regras financeiras, Flyway e testes de integração com PostgreSQL:

```sh
cd server
./mvnw verify
```

Para reproduzir a fatia de regressões, após criar `BudgetIT` e os casos de reporting na implementação:

```sh
cd server
./mvnw -Dit.test=BudgetIT,DashboardIT,FinalDashboardIT,FinalFinancialRulesIT,FinalInvoiceIT,MigrationIT,FinalIsolationIT,QueryBudgetIT,KeyRotationIT,ExportIT test-compile failsafe:integration-test failsafe:verify
```

Em outro terminal na raiz, regenerar os tipos durante o desenvolvimento com `cd client && npm run openapi:types`. Na revisão do contrato e dos tipos já versionados, executar:

```sh
cd client
npm run verify
npm run format:check
npm run test:e2e -- e2e/budgets.spec.ts e2e/dashboard.spec.ts e2e/a11y-dashboard.spec.ts e2e/navigation.spec.ts
npm run test:e2e
npm run screenshots
```

`budgets.spec.ts` é o fluxo proposto e deve incluir os viewports de celular/desktop e axe. O projeto Playwright usa locale pt-BR e America/Sao_Paulo. Seu preview e suas respostas sintéticas validam a interação. Os testes MockMvc/PostgreSQL validam resultados reais de persistência e cálculo. Usar os mesmos vetores nos dois lados; na validação integrada, abrir a SPA apontada ao servidor de teste com esses dados e conferir a ida e volta à origem. Capturas contêm apenas fixtures sintéticas.

## Preparar a referência financeira

1. Com relógio fixo em novembro de 2026, criar titulares A e B, com contas e categorias próprias (ambos com “Alimentação”). Usar livro manual para os testes de completude conhecida. Preparar em A compra de cartão 100, débito 60 e reembolso efetivo 20 vinculado à compra. Acrescentar compra pendente 15 e compra USD 10 em Alimentação; em Transporte, débito BRL 40; sem categoria, débito BRL 20. Cada caso adicional da tabela abaixo parte de um conjunto isolado.
2. Abrir `/budgets?month=2026-11`. Conferir gasto 140 em Alimentação e 200 geral, com duas exclusões em Alimentação. Definir apenas o geral em 250. Esperar restante 50 e 80%. Definir um limite de 400 na categoria. Esperar restante 260 e 35% nessa categoria, sem alteração do geral. No detalhe, conferir +100, +60 e −20, os motivos e o valor USD original. Acessar o item/transação e voltar pelo teclado.
3. No servidor, comparar `GET /api/v1/budgets/months/2026-11` com `GET /api/v1/dashboard/summary?period=MONTH&from=2026-11-01&to=2026-11-30` e `GET /api/v1/dashboard/categories?direction=EXPENSE&from=2026-11-01&to=2026-11-30` para o mesmo titular. Em cada tela, copiar Spending-Revision do indicador exibido, abrir a composição com expectedRevision e percorrer as páginas seguintes com o cursor e tamanho 1, verificando IDs únicos de linha e soma assinada por destino e geral. Aplicar filtros de conta no Dashboard, navegar para orçamento e verificar que o total segue 200.

## Casos de regressão e aceite

| Requisitos | Operação | Resultado verificável |
| --- | --- | --- |
| FR-001–002, FR-010 | Visitar mês futuro sem limites, salvar R$ 0,01 e editar/repetir PUT. Enviar mês 13, zero, negativo, 0.009, três casas, expoente, string vazia e tipo de dado inválido | Visitar não escreve. Um registro por alvo; rejeitar entradas antes de arredondar; os demais campos e o último valor válido permanecem |
| FR-001/010/011 · remoção e concorrência | Para cada alvo (geral e categoria), criar L1, guardar o cabeçalho e o corpo desse PUT e o writeToken recebido. Remover L1 e repetir o DELETE. Reenviar esse PUT e tentar editar L1 enquanto ausente. Recriar L2 com nova intenção, mesmo valor e versão inicial 1. Repetir a criação, a edição e o DELETE de L1. Repetir o DELETE em categoria própria inativada, categoria de B e ID inexistente. | Os dois primeiros DELETE retornam 204 com uma única remoção auditada. A criação repetida após o DELETE retorna 409 BUDGET_VERSION_CONFLICT e a lista continua vazia para o alvo. Editar L1 ausente ou reenviar qualquer uma das três escritas de L1 com L2 presente produz o mesmo conflito. Só a nova intenção cria L2, sem auditoria extra pelos reenvios. L2, os demais limites, dezembro, gastos e composição permanecem íntegros. Categoria própria inativada permite remoção; externa e inexistente têm o mesmo 404. |
| FR-001–002, FR-011 | Tentar configurar categoria inativa, de receita, de transferência, OTHER ou sem categoria. Repetir com predefinida EXPENSE do titular. Inativar categoria com limite histórico | Rejeitar as inelegíveis; aceitar predefinida elegível. Histórico permanece identificável e a reatribuição dos lançamentos recalcula gasto, sem transferir o limite |
| FR-003–005, SC-002 | Compra parcelada em 3 × 100, espelhos, fatura paga em outro mês e pagamento parcial; virar ano, testar primeiro/último dia e `Clock` próximo da meia-noite em São Paulo | +100 por mês pelo item, 300 no conjunto. Pagamentos fora do gasto da competência em que ocorreram. Verificar um pagamento manual sem transação e outro com par confirmado: um fato inspecionável por evento, inclusive após reimportação. Resumo, categorias, detalhe e buckets fecham. Regressões de fatura paga, crédito comum em cartão e filtro legado de tipo passam |
| FR-004–006 | Em casos separados, transferir entre contas próprias, sugerir/confirmar/desfazer match, efetivar pendência, remover/restaurar na origem, repetir janela de importação. Adicionar compra 50 e liquidação de investimento 300 sem conciliação | Mudança de elegibilidade afeta uma única vez o mês devido; sugestão sozinha preserva totais. O débito patrimonial aparece como “Movimento de investimento”, gasto 50 em ambas as telas. Reimportação e reabertura conservam soma e contagem |
| FR-006, FR-009–010 | Original 100, créditos 80 e 50; testar juntos e separados por mês com despesa suficiente. Depois usar crédito sem vínculo e constituir o vínculo. Reclassificar compra 100 com estorno 30 | Aplicar 80 + 20 e explicar 30 excedentes. Sem vínculo, exclusão local; ao vincular, recomputar. Ao reclassificar, as contribuições da compra e do crédito acompanham o destino: 70 na nova categoria, geral 70 |
| FR-006, FR-009, SC-002 | Compra de outubro 100, crédito de novembro 30, outra categoria em novembro com despesa 50. Repetir com vários destinos, empate, saldo insuficiente e tamanho de página 1 | Outubro 100; novembro 20 com +50 e −30 na categoria afetada, origem inspecionável. Cada linha distribuída aparece uma vez. Nenhuma categoria negativa; saldo do abatimento mensal não é carregado para dezembro |
| FR-007–008, SC-003 | Alvo geral e categoria com limite 100. Gastar 79,99 / 80 / 99,99 / 100 / 100,01. Em outra fixture, passar de 320/400 a 400/400, 410/400 e editar para 500 | NORMAL / NEAR / NEAR / REACHED / EXCEEDED. Não apresentar 100% nos lados errados da fronteira. No último exemplo: 80%, 100%, 102,5% (excesso 10), depois 82% (restante 90). Estornar reduz a faixa |
| FR-008–009, FR-013 | Apenas exclusões, inclusive sem categoria e em outra moeda. Repetir com livro manual vazio; depois com duas fontes de conta/cartão, uma falha; repetir sem fato ou janela comprovada | Zero observado e motivos no primeiro caso. Zero/0% só com limite e leitura conhecida. Parcial apresenta apenas o observado e uma indicação. Desconhecido preserva limite, omite métricas e orienta a ação. Saldo atualizado e timestamp global sozinhos não mudam a cobertura de consumo |
| AC2.4, FR-009–010, SC-002 | Em cada tela, guardar a revisão do indicador Alimentação em 140. Mover o débito de 60 para Transporte antes de abrir o detalhe. Pedir a primeira página com a revisão antiga. | 409 SPENDING_VIEW_CHANGED sem linhas. Recarregar o mesmo indicador (80) e pedir a página com a nova revisão. As linhas +100 e −20 fecham em 80. Repetir sem alterações retorna os mesmos dados. |
| AC2.4, FR-009–010 · correção que preserva o total | Em orçamento e Dashboard, ler o indicador de R$ 140 e a primeira página de contribuições com tamanho 1. Guardar revisão e cursor. Pela API de transações, alterar apenas a descrição do débito de R$ 60. Tentar abrir com a revisão anterior e continuar com o cursor guardado. | Ambos retornam 409 SPENDING_VIEW_CHANGED sem linhas. Reler o indicador e todas as páginas com a nova revisão. O débito exibe a descrição corrigida, os IDs e as contribuições +100, +60 e −20 são os mesmos e o gasto permanece R$ 140. Outra leitura sem correção conserva a revisão. |
| FR-011/013/015 · Dashboard | Abrir o resumo com saldo completo e despesa UNKNOWN, depois com despesa PARTIAL e por fim COMPLETE com zero comprovado. Inspecionar resumo, vazio e região viva, com valores visíveis e ocultos. | UNKNOWN omite a quantia de despesas e o resultado dependente e orienta o próximo passo, sem declarar período sem movimentações. PARTIAL mostra os valores apurados e qualifica o conjunto uma vez por canal. COMPLETE mostra e anuncia a despesa R$ 0,00 quando visível. O modo oculto mascara as quantias em ambos os canais. |
| FR-009–011 | Paginar após uma reclassificação entre páginas, alternar novembro/dezembro rapidamente sob respostas invertidas, corrigir na tela de origem e voltar | Cursor incompatível recarrega composição por inteiro; nenhuma linha obsoleta é somada. Mês, categoria, posição e foco são restaurados. Nenhum valor de novembro aparece sob dezembro |
| FR-011, SC-005 | Duas sessões, mesmo nome de categoria. Usar IDs de B e aleatórios no PUT, GET de categoria/entradas, origem e item de fatura; tentar cursor de B, userId injetado, sessão expirada, PUT sem CSRF; inspecionar ZIP e excluir conta A | 404 indistinguível para recurso externo/ausente, nenhum cursor/payload dá acesso a B, 401/403 apropriados. Geral, composição e cache isolados. Exportação e exclusão abrangem somente A; B preservado |
| FR-001, FR-011 | Em PostgreSQL vazio e sobre V032 com dois titulares: inspecionar versão, PK/FKs, índices. Tentar geral duplicado, categoria cruzada em SQL e categoria repetida. Executar dois PUTs concorrentes, inativação concorrente, rollback e rotação durante edição | Apenas uma linha válida por alvo e cifra vinculada ao ID vencedor. Segundo editor recebe conflito ou replay do mesmo valor. Sem associação inválida no instante da gravação. Rotacionar e restaurar backup sintético com key ring correspondente preserva o limite. Cifra trocada de linha/titular falha; sem valor em claro em dump, logs ou auditoria |
| FR-012–015, SC-005 | Executar cada linha da [matriz de copy](contracts/interface.md) com asserts positivos e negativos, axe e teclado. Verificar navegação com um novo destino em Planejamento (cinco grupos, quatorze destinos) | Uma CTA primária por contexto, um fato por lugar, singular/plural reais, comandos com nomes acessíveis, foco em retry/acionador e alerta único. Gerar capturas de resumo, erro/ausência e drawer aberto nos dois viewports |
| Desempenho | Repetir GET agregado em base com 1 e 50 categorias, compras, créditos e origens; medir SQLs, duração e linhas lidas. Abrir composição e paginar. Simular alteração em outro mês dependente | Manter o teto e o perfil em lote descritos no [plano](plan.md). Uma chamada inicial de resumo, sem GET por categoria. O detalhe só carrega ao abrir e a invalidação alcança o histórico afetado |

**Aceite com pessoas (SC-001 e SC-004).** Com cinco participantes e dados sintéticos, pedir que definam um limite e indiquem gasto, mês e restante/excesso sem ajuda. Cronometrar até um minuto, exigindo sucesso de pelo menos quatro. Em tarefa independente, pedir que expliquem a pendência ou compra estrangeira partindo da categoria e apontem o valor que de fato entrou. Exigir pelo menos quatro acertos sem outra tela de resumo. Registrar contagens, tempos e dificuldade observada sem identificar as pessoas. A análise documental desta fase não substitui essas medições.

## Estado da implementação em 30/11/2026

- `cd server && ./mvnw verify`: **BUILD SUCCESS** — 189 testes unitários, 462
  testes de integração (1 skip preexistente), ArchUnit, JaCoCo, Spotless,
  Checkstyle e SpotBugs verdes.
- `BudgetIT`, `BudgetEntriesIT`, `BudgetConcurrencyIT`, `BudgetHistoryIT`,
  `BudgetRecalculationIT`, `DashboardIT`, `FinalDashboardIT`,
  `FinalIsolationIT`, `MigrationIT`, `QueryBudgetIT`, `KeyRotationIT`,
  `ExportIT`, `SpendingAllocationTest` e `SpendingEligibilityTest`: **verdes**.
- `cd client && npm run typecheck && npm test`: **483 testes verdes**;
  `format:check`, `lint` (sem erros; apenas avisos preexistentes de Fast Refresh)
  e `build`: **verdes**. `openapi:check` foi conferido com os artefatos
  preparados para commit; o aviso de caminhos ambíguos é preexistente.
- `npm run test:e2e`: **186 testes verdes**; `budgets.spec.ts`,
  `dashboard.spec.ts`, `a11y-dashboard.spec.ts` e `navigation.spec.ts` passam
  em desktop/celular, com axe e teclado.
- `npm run screenshots -- --grep "20-budgets"`: **verde** para resumo,
  categoria longa excedida, falha com retry e composição aberta nos dois
  viewports e no tema escuro.
- **KP-BUDGET** medido no `QueryBudgetIT` com a base de referência: 1 categoria
  = 46 consultas; 50 categorias = 48 consultas; 50 categorias em ≈17 ms de
  parede e ≈11 ms de CPU; Dashboard com 50 categorias = 70 consultas. A abertura
  faz um GET mensal e nenhum GET por categoria; o detalhe só carrega ao abrir.
- **Exceção registrada em 30/11/2026:** testes com participantes reais estão
  dispensados neste ambiente. SC-001/SC-004 não foram medidos; a evidência
  alternativa é a matriz de copy, axe e E2E. O roteiro permanece abaixo apenas
  como referência caso a organização decida executá-lo fora deste ambiente.
- `BudgetRecalculationIT`: **verde** com correção manual e com importação
  Pluggy real, reimportação, vínculo/desvínculo, PENDING, SOURCE_REMOVED,
  restauração e transferência confirmada/reaberta.

## Resultados por critério de sucesso em 30/11/2026

| SC | Evidência executada | Resultado |
| --- | --- | --- |
| SC-001 | Roteiro de uso com cinco participantes | **Exceção registrada** — não medido; evidência alternativa em copy/axe/E2E |
| SC-002 | `SpendingAllocationTest`, `BudgetEntriesIT`, `FinalDashboardIT`, `BudgetRecalculationIT` | Soma por origem/destino, rateio, teto, revisão, reimportação Pluggy e fechamento com Dashboard verdes |
| SC-003 | `BudgetProgressTest`, `BudgetsPage.test.tsx`, `budgets.spec.ts` | Fronteiras, faixas, percentual, restante, categoria longa e dois viewports verdes |
| SC-004 | `BudgetEntriesDrawer.test.tsx`, `SpendingEligibilityTest`, `BudgetEntriesIT`, `budgets.spec.ts` | Pendência, USD, motivos, sinais, exclusões e paginação verdes; exceção registrada para o aceite com pessoas |
| SC-005 | `FinalIsolationIT`, `BudgetConcurrencyIT`, `a11y-dashboard.spec.ts`, `budgets.spec.ts` | Isolamento A/B, cursores, revisões, 401/404/409, axe e teclado verdes |

As regressões de faturas, sincronização, conciliação e isolamento foram exercitadas
por `FinalInvoiceIT`, `InvoiceIT`, `ProviderBillIT`, `ImportIntegrityIT`,
`AccountReconciliationIT` e `FinalIsolationIT`. O delta de rotação, exportação e
remoção no encerramento da conta foi coberto por `KeyRotationIT`,
`SecretHandlingIT` e `ExportIT`.


## Execução T039

1. Adicionar `PluggyStub`, `PluggyRateLimiter` e `SyncJobService` a
   `BudgetRecalculationIT` com `@DynamicPropertySource`, como em
   `FinalDashboardIT`; registrar cliente, item e contas bancária/cartão.
2. Semear a janela de novembro/2026 via Pluggy: compra no cartão 100, débito 60,
   reembolso 20 vinculado, Transporte 40, sem categoria 20, pendente 15 e USD 10.
   Sincronizar e conferir resumo 200, Alimentação 140, composição
   +100/+60/−20, exclusões e revisão do Dashboard.
3. Reclassificar o débito de 60 para Transporte e editar valor/descrição.
   Conferir Alimentação 80, Transporte 60, limite ainda em Alimentação e
   revisões antigas retornando 409.
4. Implementado `clearRelatedTransactionId` no contrato e no serviço de
   correção, exclusivo com `relatedTransactionId` e restrito a
   reembolso/chargeback. O teste cobre vínculo, desvínculo, reenvio sem efeito e
   `UNLINKED_REFUND`.
5. Confirmado via `POST /internal-matches/{id}/confirm`; o desfazer usa a
   reabertura automática já existente quando a origem muda valor/sinal e o sync
   é repetido. Nenhum endpoint novo foi necessário.
6. Efetivar PENDING pela reimportação Pluggy (status POSTED) e validar a saída
   da exclusão; remover/restaurar a origem com `removeTransaction` +
   sincronização para `SOURCE_REMOVED` e restauração.
7. Reimportar a mesma janela sem mudanças e exigir mesmos IDs, contribuições,
   revisão estável e nenhuma duplicata. Repetir com compra de outubro e
   reembolso em dezembro para conferir os dois meses e o teto do período.
8. Fechar com `BudgetRecalculationIT`, `BudgetEntriesIT`, `FinalDashboardIT`,
   `ImportIntegrityIT`, `AccountReconciliationIT` e `ProviderBillIT`, seguido
   de `server/./mvnw verify`.
