# Plano da F05 — Simplificação de Contas, Cartões e Faturas

**Branch Git** `feature/roadmap-f05-accounts-cards` · **Diretório ativo** `007-simplificar-contas-cartoes-faturas` · **Data** 25/11/2026 · [Especificação](spec.md)

## Invariantes já cobertas

| Antes de mudar a experiência | Cobertura que serve de referência |
| --- | --- |
| Compra efetivada aparece uma vez no consumo e uma vez como item rastreável da fatura. Pendente fica fora do realizado. | InvoiceIT e FinalInvoiceIT cobrem espelho, pendência, restauração e parcelamento. |
| Pagamento liquida o passivo. Um parcial preserva o restante, atraso e excesso seguem as regras de vencimento e crédito. | InvoiceIT cobre pagamento, moeda, crédito e alocação ao ciclo anterior. DashboardIT verifica o débito na conta manual mantendo o saldo de referência. |
| Cada parcela pertence a seu ciclo. Sem perfil o cartão pode ter transações e nenhuma fatura. Dados oficiais podem permitir inferir o ciclo. | InvoiceIT e CardCycleImportIT cobrem fechamento, mudança de ciclo, perfil ausente e inferência pelas Bills. |
| Correções e importações preservam identidade, vínculo conhecido e histórico. Fatura paga preserva sua quitação. | ImportIntegrityIT, SyncRecoveryIT, InvoiceIT e ProviderBillIT cobrem reprocessamento, estornos, proteção de fatura paga e conciliação explícita. Exercitar também a combinação exata de parcela/Bill tardia após quitação. |
| Conta, reserva, limite e fatura têm fontes e moedas próprias. | ReservedBalanceIT, ManualEntriesIT, DashboardIT e CardOverviewIT sustentam os rótulos e os totais. |

A [pesquisa](research.md) relaciona essas afirmações a métodos, invariantes e fluxos. KF-001 a KF-003 falharam no snapshot de 22/11 e passaram no recorte de 25/11. Comparar os três individualmente antes e depois de qualquer intervenção. Cobertura por duplicata importada não demonstra que o titular já consegue vincular um pagamento manual a outro importado.

## Resumo e ordem de entrega

1. **Caracterizar o comportamento atual.** Executar o [roteiro de validação](quickstart.md). Preparar fixtures sintéticas com dois titulares, mais de uma moeda, conta manual e importada, cartões com/sem ciclo, créditos e duas origens de pagamento. Usar as mesmas entradas antes/depois, registrando revisão, data, esperado e observado. Distinguir defeito financeiro, apresentação incorreta e ausência de dado.
2. **Entregar a leitura de contas e cartões (US1–2, FR-001–004).** Usar o agregado do domínio para a seleção de contas. No detalhe, dar precedência ao saldo na moeda da conta, referência temporal, período e movimentos. Levar reserva e metadados à área secundária. No cartão, apresentar a fatura atual, fechamento e vencimento junto aos limites apurados. Preservar o rótulo de última fatura quando não houver aberta. Parcelas futuras começam recolhidas e edição de ciclo abre por ação contextual.
3. **Simplificar faturas e pagamento (US3, FR-005–008).** Nas listas e no detalhe, usar Total, Pago e Restante do mesmo objeto de fatura. Reutilizar InvoicePaymentDialog para iniciar o registro pelo cartão ou pela fatura. Exibir cartão, ciclo, moeda, conta elegível, valor e data em uma confirmação. O domínio apura o excedente. A interface apresenta a quantia após reler fatura e cartão. Após sucesso, reler as visões participantes. Em falha de resultado incerto, consultar o estado e conservar a identidade da intenção ao repetir. Pagamentos parciais distintos continuam independentes, inclusive na mesma data.
4. **Explicar evidência externa (US4, FR-009).** Mostrar valores local/oficial do ciclo, diferenças de total e pago e data de importação. Manter o alerta separado da situação de pagamento. Usar ProviderReconciliationDialog para o ajuste explícito com motivo. Uma importação posterior preserva o histórico pago e o restante zero. Verificar esta sequência também quando chega crédito ou parcela atrasada.
5. **Fechar lacunas demonstradas.** Começar US3.6–7 pela reprodução de R$ 300 com dois registros confirmados de R$ 100. Comparar os dois desfechos na API, na conta e no histórico após nova sessão e sync. Implementar o alerta e a ação de confirmação do titular como parte da F05. A escolha entre reuso e extensão depende do resultado reproduzido. Aplicar o mesmo critério aos indicadores de caixa do período em US1.
6. **Validar a jornada completa (FR-010, SC-001–005).** Antes de aceitar cada história, conferir as telas afetadas com axe, teclado, leitor de tela e capturas mobile/desktop. Na validação transversal, reutilizar as evidências e percorrer as transições entre histórias, inclusive em falhas de rede. Comparar o recorte financeiro e as suítes completas. Em avaliação com cinco participantes, exigir quatro acertos sem ajuda por tarefa especificada. O [contrato de interface](contracts/interface.md) define a hierarquia e o [quickstart](quickstart.md) descreve as verificações.

## Fronteira do contrato

As rotas de conta, movimentos, resumo do dashboard, overview de cartão, lista/detalhe de fatura, pagamento e conciliação oficial atendem à leitura e ao registro usuais. Dados ausentes têm apresentação explícita, inclusive disponível da conta, horário de atualização na origem e conta debitada pelo pagamento importado. Somar movimentos de uma página parcial, derivar limites no navegador ou presumir BRL enquanto a moeda carrega produziria informação financeira sem suporte.

| Caso que pode exigir extensão | Teste que decide | Menor extensão admissível se falhar |
| --- | --- | --- |
| US3.6–7, confirmação de duas origens para uma liquidação | Pago 200/Restante 100 antes da confirmação, Pago 100/Restante 200 após confirmar; ambos os registros consultáveis. Manter separados preserva 200/100. Repetir com reenvio, concorrência, nova sessão e reimportação. | Se o detalhe já permite mostrar o par mas nenhuma ação existente registra a decisão, uma operação contextual de fatura recebe os IDs dos dois pagamentos e a decisão. Devolver a decisão no detalhe existente para manter a escolha após recarga. Validar titular, fatura, moeda, origens, validade do par e colisões. Em fatura paga, avaliar a cobertura após o vínculo antes de gravar a decisão, na mesma transação. Usar os pagamentos reconhecidos e o crédito com origem comprovada. Reutilizar recálculo, auditoria, idempotência e atualização das consultas. O saldo da conta pagadora e o consumo permanecem coerentes. [Modelo e transições](data-model.md) |
| US1, entradas, saídas e variação de caixa no período | Comparar o resultado exibido com uma transferência e um pagamento de fatura na mesma conta, uma página incompleta e uma conta em moeda estrangeira. A referência temporal e a moeda precisam corresponder ao recorte. | Se o dado autoritativo não existir na leitura atual, expor apenas um resumo da conta filtrado por período, com moeda, entradas, saídas, variação e cobertura. Comprovar primeiro o resultado esperado usando os movimentos efetivos e pagamentos sem dupla contagem. Reusar serviços de saldo e consulta. Exibir “indisponível” quando falta evidência do provedor. |
| US4.1, pagamentos por fonte | Em fatura de R$ 300 sem crédito, testar pela API zero registrado e R$ 100 aplicáveis pela Bill. Esperar diferença local menos instituição de −R$ 100, Pago de R$ 100 e Restante de R$ 200. | Se a leitura expuser apenas o Pago consolidado ou usar esse valor para a diferença, documentar a resposta e ajustar a comparação no detalhe existente. Preservar a regra de liquidação e testar a reimportação. |

Para cada extensão, anexar reprodução, contrato atual insuficiente, operação/campos propostos e teste de aceitação. Se a reprodução passar, usar o contrato vigente. Havendo alteração de semântica pública, atualizar OpenAPI e regenerar o cliente tipado na mesma entrega. Persistência adicional da decisão só se a relação existente não preservar os dois IDs e a decisão de forma atômica e auditável. Validar migração incremental também sobre dados anteriores. RISK-002 e RISK-003 exigem testes se qualquer alteração atingir crédito ou status; a confirmação de pagamentos não autoriza uma nova transição silenciosa de fatura paga.

## Contexto técnico

Aplicativo web familiar em LAN, SPA React 19, TypeScript 6, Vite, Tailwind e TanStack Query. Backend Java 25 e Spring Boot 4.1, PostgreSQL e Flyway. Usar os componentes locais e os serviços atuais. Vitest/Testing Library exercitam componentes, Playwright e axe cobrem navegação e acessibilidade, Maven Failsafe e Testcontainers exercitam o domínio e o contrato real com provedor simulado. [Manifesto do cliente](../../client/package.json) · [Manifesto do servidor](../../server/pom.xml)

**Escopo e custo das consultas.** Seis superfícies existentes entre lista e detalhe. Abrir um resumo não deve disparar uma consulta de fatura ou de qualidade por linha. Compartilhar resultados por chave e filtro, aproveitar os totais autoritativos e carregar histórico/itens secundários sob demanda. Verificar com lista paginada que os totais não variam pelo tamanho da página. O critério de desempenho perceptível é concluir a ação nos pontos de entrada previstos, com uma confirmação e sem navegação administrativa.

## Constitution Check

Avaliação inicial e revisão do desenho após a Fase 1 conforme a [constituição](../../.specify/memory/constitution.md). O desenho satisfaz os princípios aplicáveis. O aceite da implementação depende das evidências abaixo.

| Princípios e guardrails | Decisão de desenho e verificação |
| --- | --- |
| I–II, VIII, XI · G2/G8 | Autoridade de cálculo no domínio. Conservar InvoiceBalanceService.recalculateCard, geração, vínculos, pagamentos e crédito. Cada mudança financeira exige teste falhando antes e passando depois. RECALCULATE_INVOICE permanece vestigial. |
| III–IV, IX–X, XIV · G3/G5/G6 | Isolamento do titular em leitura, associação e mutação. Dois usuários, sessões independentes, retorno seguro para IDs alheios. Simular provedor, replay e indisponibilidade. Auditoria sanitizada da decisão, nenhuma informação financeira sensível em logs ou capturas reais. |
| V–VII · G4/G7 | Preservar fronteiras modulares e contratos existentes. Mudança de persistência, se necessária, é aditiva e validada com MigrationIT. Mudança pública exige OpenAPI, tipos gerados, openapi:check e revisão do endpoint. |
| XII–XIII, XV | Uma ação primária por contexto, controles móveis de pelo menos 44 px e WCAG 2.1 AA. Exercitar teclado, leitor de tela, foco, axe, screenshots e estados de sessão expirada, carregamento, vazio, parcial, desatualizado, erro e reenvio. Aplicar o checklist de revisão do projeto. |

**Revisão dos portões.** Na entrada, a baseline, a spec e os testes delimitam a regra vigente. Após o desenho de interface e dados, o plano atende aos princípios sem exceção solicitada. A aprovação do desenho não antecipa o resultado dos testes de implementação.

## Estrutura do projeto e artefatos

- `client/src/features/accounts/pages/` e `client/src/features/cards/pages/` contêm as listas e detalhes. A área `client/src/features/invoices/` já contém InvoicesPage, InvoiceDetailPage, InvoiceStatus, diálogos de pagamento, itens, ciclo e conciliação.
- `client/src/lib/api/`, `query-keys.ts` e `invalidation.ts` sob `client/src/lib/` centralizam formatos e atualização das consultas. Testes ficam nas features e em `client/e2e/`.
- `server/src/main/java/com/deltafinance/` contém contas, reporting, faturas e importação. Os testes financeiros ficam em `server/src/test/java/com/deltafinance/integration/`. O [OpenAPI vigente](../001-finance/contracts/openapi.yaml) continua sendo a referência pública.
- **Fase 0** — [Pesquisa e evidência](research.md). **Fase 1** — [Modelo de dados](data-model.md), [contrato de interface](contracts/interface.md) e [roteiro de validação](quickstart.md). A geração de tarefas pertence a `$speckit-tasks`.
