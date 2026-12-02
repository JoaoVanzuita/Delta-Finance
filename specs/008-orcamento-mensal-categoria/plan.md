# Plano F06 · Orçamento mensal por categoria

**Branch Git** `feature/roadmap-f06-budgets` · **Feature** `008-orcamento-mensal-categoria` · **Data** 29/11/2026 · [Especificação](spec.md)

## Resumo

O titular poderá definir um limite em reais por categoria de despesa ativa e, se desejar, outro para o mês inteiro. A consulta abre com o gasto conhecido, mesmo sem limite, e permite chegar em uma ação às contribuições e aos lançamentos que ficaram de fora. O geral inclui categorias sem limite e “Sem categoria”. A edição vale apenas para o mês selecionado.

A busca atual confirmou ausência de orçamento financeiro. Introduzir **budgets** para guardar limites. Manter **reporting** como autoridade de consumo e corrigir a sua composição tanto para o orçamento quanto para o Dashboard. Na implementação, a primeira regressão será uma compra de outubro com abatimento de R$ 30 em novembro, quando outra categoria tem R$ 50 de despesa. Hoje o total pode mostrar R$ 20 e o detalhe listar apenas R$ 50. As duas telas deverão mostrar +50 e −30 na categoria que recebeu o abatimento. [Pesquisa e evidência](research.md) · [ADR-0013 — apuração compartilhada](../../docs/adr/0013-shared-spending-projection.md)

## Contexto técnico e estrutura

Monólito Java 25, Spring Boot 4.1.2, Spring Security, PostgreSQL 18 e Flyway. SPA React 19, TypeScript, Vite e TanStack Query. Execução LAN com Docker Compose. Testes via JUnit, MockMvc, PostgreSQL/Testcontainers, ArchUnit, Vitest, Testing Library, Playwright e axe. Escala do MVP: uma pessoa por sessão, um mês civil por consulta do orçamento, todas as suas contas, uma moeda de cálculo e paginação do detalhe em até 100 linhas. Sem câmbio, recorrência, transporte de limite entre meses, novos jobs ou chamada ao provedor para montar a tela.

| Local no repositório | Responsabilidade planejada |
| --- | --- |
| `server/src/main/java/com/deltafinance/budgets/api` | Controller e DTOs de transporte. Resolver sessão, validar forma e delegar à aplicação |
| `budgets/application`, `budgets/domain`, `budgets/infrastructure/persistence` no mesmo pacote raiz | Serviço de configuração e consulta, limite mensal e regra de progresso, persistência própria. A subpasta de persistência segue a camada de infraestrutura constitucional. O cálculo econômico permanece em reporting |
| `reporting/application` e `reporting/api/DashboardController` | Evoluir montagem de entradas, distribuição por categoria e detalhe paginado. Expor serviço de consumo para budgets. Manter contrato do resumo agregado existente |
| `transactions/application`, `invoices/application`, `categories/application`, `connections/application`, `investments/application` | Publicar somente consultas/classificações em lote que faltam ao cálculo, validação bloqueante de categoria e evidência de cobertura. Adotar dados de conciliação confirmada já disponíveis |
| `server/src/main/resources/db/migration`, `shared/crypto`, `privacy/application` | V033 após V032, catálogo de rotação, exportação pessoal e exclusão no encerramento da conta |
| `specs/001-finance/contracts/openapi.yaml` e `client/src/lib/api/schema.d.ts` | Atualizar contrato canônico e gerar tipos na implementação |
| `client/src/features/budgets`, `client/src/app`, `client/src/components/layout/navigation.ts`, `client/src/lib` | Página, editor, drawer, cache, invalidação, rota e entrada em Planejamento |
| `client/src/features/{dashboard,transactions,invoices}` | Mostrar composição explicável e abrir origem exata preservando contexto e foco |
| `server/src/test`, `client/src/features`, `client/e2e`, `client/screenshots` | Regressões financeiras, integração, interação, texto, acessibilidade e evidência sintética |

Artefatos desta fase: [pesquisa](research.md), [modelo e cálculo](data-model.md), [contrato HTTP](contracts/api.md), [contrato de interface e matriz de copy](contracts/interface.md) e [roteiro de validação](quickstart.md).

## Sequência de entrega planejada

1. **Fixar a equivalência financeira (histórias 1 e 2).** Reproduzir no Dashboard as divergências da redistribuição, da compra reclassificada com reembolso e da liquidação de investimento. Introduzir em reporting um resultado por período que registra origem, categoria beneficiada, parcela aplicada e exclusões. Obter transações por `TransactionQueryService`, parcelas/ajustes por `InvoiceReportingService` e classificação pelas aplicações donas. Reusar `ReportQueryResolver`, `Money`, efeitos de fatura e critérios de agregação existentes. Toda leitura cruzada ocorre por serviço de aplicação. Testar antes/depois com o mesmo conjunto de fatos.
2. **Persistir a intenção do titular (histórias 1 e 3).** V033 guarda os limites e os UUIDs das intenções de criação confirmadas. Validar mês/data, moeda BRL e valor positivo com até duas casas antes da normalização. Permitir um geral e um por categoria do titular/mês. FK composta e validação de categoria EXPENSE ativa sob lock protegem o vínculo inclusive com edições simultâneas. Cifrar o limite com AAD contendo o ID estável e registrar rotação, exportação e exclusão. PUT e DELETE usam Budget-Precondition e escrita condicional por titular, mês, alvo, UUID e versão. O PUT de criação usa `create/<uuid>`. O vínculo entre intenção e configuração persiste após a remoção. Um reenvio da criação removida devolve 409, e uma nova confirmação pode recriar o limite. DELETE repetido no alvo vazio devolve 204. Um token anterior à recriação dá 409 mesmo quando as versões numéricas coincidem.
3. **Compor a API (histórias 1–3).** Resumo mensal com `limit, spent, remaining, percentage, band`, competência, moeda e qualidade. Calcular gastos com e sem limites na mesma passagem. Fornecer paginação de composição e exclusões por categoria ou geral. Em falha local do cálculo, o cliente ainda pode consultar os limites. Aplicar os mesmos lançamentos e abatimentos a `/dashboard/summary`, categorias, série e detalhe de despesas, preservando os demais campos e filtros.
4. **Entregar o fluxo (histórias 1–3).** Adicionar `/budgets` ao grupo Planejamento. Seletor de competência, editor curto, gasto por categoria, faixas e drawer com ligação à origem. Apresentar cobertura local de consumo e data conhecida. Preservar navegação com teclado, foco, posição e filtros ao voltar. No Dashboard, aplicar expenseQuality ao resumo visual, ao estado vazio e ao anúncio acessível. Testar UNKNOWN, PARTIAL e COMPLETE com despesa zero. Validar dezembro/janeiro e histórico corrigido. A chave de orçamento é independente da seleção anterior do Dashboard.
5. **Aceitar com dados sintéticos.** Executar o roteiro nos gates de backend, frontend, migração e interface. Demonstrar o fechamento ao centavo e que a leitura parcial não produz zero artificial. Registrar os resultados observados de SC-001 a SC-005 na fase de implementação.

## Cache, custo e consistência

- No servidor, uma leitura agregada por titular/período e uma transação de leitura com snapshot consistente (PostgreSQL REPEATABLE READ) por resumo ou página. Agrupar limites por mês; carregar nomes, pais, créditos anteriores, faturas e estados de fonte em lote. Restringir o histórico às compras referenciadas. Usar `TransactionViewAssembler.assemble(userId,rows)` ou projeção mínima em lote no caminho hoje baseado em `assembleOne`. Restringir consultas de parcelas às transações e faturas relevantes, incluindo pais fora do mês. Decifrar somente os campos necessários. A página corta a projeção **depois** do rateio.
- Não persistir consumo, restante, percentual nem cópia de lançamento. Tráfego da abertura: um GET mensal; catálogo só ao selecionar alvo e página de detalhe só ao abri-lo. O servidor dispensa cache entre requisições no MVP. A nova leitura pode recalcular o mês inteiro; medir também CPU, linhas lidas e duração com muitos lançamentos, além do número de SQLs. Preservar o teto existente de **menos de 80 consultas** de `QueryBudgetIT` no resumo do Dashboard e adotar o mesmo teto inicial para o resumo mensal no cenário representativo. Comparar 1 e 50 categorias/pais de crédito para detectar crescimento por linha, controlando o tamanho de lote.
- No cliente, cache somente em memória, por sessão e prefixo budgets, mês, alvo, visão e cursor. Limpar cache ao expirar/trocar sessão. Após salvar limite, reconsultar configuração/resumo daquele mês. Após correção, reclassificação, vínculo ou desvínculo, conciliação, alteração em fatura, movimentos de investimento, conta, categoria ou importação concluída, invalidar os prefixos de orçamento e Dashboard afetados em `client/src/lib/invalidation.ts`. Na dúvida sobre meses dependentes (ex.: compra antiga reclassificada e crédito posterior), invalidar todos os meses desse titular. Refetch ao voltar à tela/recuperar foco e após sync externo observado, sem reutilizar indefinidamente dados de outra aba. Na mudança de competência, evitar placeholder do mês anterior. Uma resposta atrasada só atualiza a chave que a originou.
- O indicador de despesa e a composição usam a revisão da mesma apuração. O client guarda o cabeçalho `Spending-Revision` junto aos dados do indicador e inclui essa revisão na chave de cache do detalhe. Envia `expectedRevision` ao abrir e o cursor nas continuações. Uma alteração dos dados exibidos antes da primeira página ou entre páginas produz 409 SPENDING_VIEW_CHANGED, inclusive quando muda apenas a descrição efetiva de uma linha. A ação de recarga atualiza primeiro o indicador e depois a composição, preservando o contexto. O editor reenvia o token da configuração observada e o valor. Em conflito, apresenta a configuração atual para revisão. Auditoria e telemetria registram resultado, tempos e contadores sanitizados.

## Copy no plano

A [matriz por tela e estado](contracts/interface.md) integra este plano e especifica literais, razões funcionais e asserts de presença e ausência em frontend/E2E. As decisões que mudam o fluxo são:

| Contexto | Copy e critério funcional |
| --- | --- |
| Resumo do mês | Manter “Gasto”, “Limite” quando configurado e competência no seletor. Retirar “Total de … no período” e “Receitas … · Despesas … · Resultado …”, que repetem fatos do resumo |
| Linha e edição rápida | Usar “% do limite”, “Restante” ou “Acima do limite” com excesso. Sem limite, “Definir limite”; sem percentual. O mês e o alvo identificam a edição. Um único aviso anuncia sucesso ou orienta retry |
| Composição e origem | Manter “Ver composição”, nome acessível com categoria e “Sem categoria”. Retirar a dica que só manda abrir o detalhe. O sinal da contribuição e o destino exato do link explicam o valor |
| Exclusões | Um acionador junto à categoria, com “1 lançamento fora do gasto” ou “2 lançamentos fora do gasto”. Motivo e moeda na abertura. Omitir contagem zero e selo global duplicado |
| Vazio, falha e cobertura | Cada vazio indica causa e ação. Com evidência parcial, “Dados parciais” uma vez e “Detalhes”. Com falha na gravação, “Não foi possível salvar o limite. Tente novamente.” e foco na nova tentativa. Ocultar valores inaplicáveis. Verificar UI de sessão, troca de mês e retry em separado |

## Constitution Check · antes da pesquisa e após o desenho

Referência: [Constituição 2.0.0](../../.specify/memory/constitution.md). Na entrada, F06 tem autorização explícita para criar o domínio após a busca e corrigir o cálculo compartilhado. A revisão pós-desenho registra como demonstrar cada portão na implementação.

| Princípios | Resultado da revisão de desenho e prova exigida |
| --- | --- |
| I, II, X, XI · integridade e autoridade | Money/BigDecimal, BRL, período civil, sinais e tetos com linha de origem. Backend calcula percentual e faixa. Regressões com fatura, investimentos, vínculo/retirada, rateio e idempotência fecham centavo por centavo |
| III, IV, XIV · privacidade | Sessão e CSRF existentes; reusar consultas por usuário e ID que falham com 404, FK composta e ArchUnit. T009a introduz o OwnershipGuard exigido pela constituição e reutiliza o padrão de verificação hoje presente em serviços como CategoryService.requireCategory, inclusive para leitura direta, cursor e associação; o audit AUTHORIZATION_DENIED cobre 404. AAD, rotação, ausência de valor em logs, exportação e tombstone têm cenários de dois titulares |
| V, VI, VIII · fronteiras e evolução | budgets depende de reporting e categories por aplicação. reporting não depende de budgets. Controllers sem transação, entidade JPA ou repositório. Incluir budgets nas listas BUSINESS_MODULES e FINANCIAL_MODULES de ModuleBoundaryTest. V033 aditiva; MigrationIT em banco vazio e sobre V032 com dados |
| VII, XV · contrato e evidência | Delta escrito no diretório da feature; implementação atualiza OpenAPI e gera o cliente. Conferir o ADR-0013 na implementação de reporting. Registrar ainda o inventário de migrations corrente e documentação de rotação/privacidade pertinente. Baseline F00 permanece datada. Verificar docs/review-checklist.md na entrega |
| IX · integração | Consulta local, sem novo acesso externo ou reescrita de jobs. Cobertura e datas explicitam o alcance observado. PluggyStub em todos os testes do provedor |
| XII, XIII · UX e qualidade | Copy por estado com assert positivo/negativo, teclado, axe, contraste, toque de 44 px, testes das faixas, regressões de API e evidência visual em celular e computador |

**Portão pré-pesquisa e revisão de fase 1:** desenho compatível com a constituição e os guardrails F00; a lacuna de `OwnershipGuard` é resolvida por T009a, sem exceção permanente. A aprovação funcional, as medições e os gates executáveis pertencem à implementação.
