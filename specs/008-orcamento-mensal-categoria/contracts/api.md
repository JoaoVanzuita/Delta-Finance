# F06 · Contrato HTTP proposto

Prefixo `/api/v1`. Sessão obrigatória, titular de `AuthenticatedUser.requireId()`, `Cache-Control: no-store` e CSRF nas escritas. Mês ISO `YYYY-MM`, datas inclusivas na resposta, BRL para a apuração. Valores monetários são strings decimais de duas casas. Valores de origem retêm a moeda efetiva do lançamento. No planejamento, este arquivo descreve o delta a incorporar em `specs/001-finance/contracts/openapi.yaml` e em `client/src/lib/api/schema.d.ts` durante a implementação.

| Método e caminho | Entrada e saída |
| --- | --- |
| GET `/budgets/months/{month}` | 200 com `BudgetMonth`. Um pedido inicial para o resumo de todo o mês. Ler é livre de efeitos colaterais |
| GET `/budgets/months/{month}/limits` | 200 com `{month,currency,items:[Limit]}` para configuração e recuperação independente se o cálculo falhar. Lista vazia é uma leitura bem-sucedida de configuração |
| PUT `/budgets/months/{month}/limits/general` | Define/edita apenas o geral. JSON `{"limit":"250.00","currency":"BRL"}` e cabeçalho `Budget-Precondition`. Retorna 200 com `Limit` confirmado |
| PUT `/budgets/months/{month}/limits/categories/{categoryId}` | Mesmo corpo e resultado, categoria do titular validada na mesma transação. Sem categoria e geral são alvos distintos |
| DELETE `/budgets/months/{month}/limits/general` | Sem corpo. Enviar o token em `Budget-Precondition`. 204 ao remover o geral ou repetir enquanto ausente |
| DELETE `/budgets/months/{month}/limits/categories/{categoryId}` | Mesma operação para categoria própria, inclusive inativada. 404 idêntico para categoria alheia ou inexistente |
| GET `/budgets/months/{month}/entries` | `scope=GENERAL\|CATEGORY\|UNCATEGORIZED`, `categoryId` obrigatório somente em CATEGORY, `view=CONTRIBUTIONS\|EXCLUSIONS`. Primeira página com `expectedRevision` do resumo, continuação com `cursor`; `pageSize` padrão 50 e máximo 100 (não confundir com o campo monetário `limit`). Consulta disponível com ou sem limite |
| GET `/categories` (existente) | Catálogo pessoal, inclusive predefinidas. Seletor apresenta somente categoria ativa de despesa. Validação da escrita é do servidor |

`Limit` contém `scope, categoryId, month, currency, limit, version, writeToken`. A URL identifica o alvo. Nem escrita nem leitura aceitam um titular como filtro. Rejeitar propriedades de identidade/escopo conflitantes, categoria virtual e moeda diferente de BRL. PUT valida representação decimal finita sem expoente, sinal negativo, separador local ou mais de duas casas e aceita `"0.01"`. O cliente normaliza vírgula decimal ao enviar e preserva o texto digitado em caso de erro. Repetição do mesmo valor e conflitos seguem o [modelo](../data-model.md).

## Precondição de escrita

PUT e DELETE exigem o cabeçalho de aplicação `Budget-Precondition`. Na criação usar `create/<uuid>`. O cliente gera um UUID ao confirmar a intenção e conserva o cabeçalho e o corpo em toda tentativa de recuperar a resposta desse envio. Uma recriação confirmada pelo titular usa outro UUID. Para editar ou remover, enviar o `writeToken` opaco obtido na lista de limites, no último PUT ou em `limitWriteToken` no resumo. O token vincula titular, mês, alvo, UUID da configuração e versão. A revisão do gasto (`Spending-Revision`) serve apenas às consultas de composição.

| Pedido autorizado no alvo | Resultado |
| --- | --- |
| PUT com `create/<uuid>` novo para o titular | Em alvo vazio, criar com versão 1 e devolver 200. Em alvo ocupado com valor igual, devolver 200 com o limite vigente. Nos dois sucessos, vincular o UUID da intenção à configuração na mesma transação. Valor diferente no alvo ocupado dá 409. |
| PUT com `create/<uuid>` já confirmado | Devolver 200 se a configuração vinculada ainda ocupa o alvo e tem o valor enviado. Alvo vazio, configuração diferente ou valor diferente dão 409 BUDGET_VERSION_CONFLICT. O reenvio preserva o estado e a auditoria, inclusive após remoção ou recriação com valor idêntico. |
| PUT com token da configuração atual | 200 na edição com versão atual. Reenvio com o mesmo valor já confirmado na mesma configuração devolve 200, sem nova escrita, versão ou auditoria. Versão obsoleta com valor diferente dá 409. |
| PUT de edição após remoção | 409 enquanto ausente. Depois de recriar, o token anterior também dá 409, inclusive com valor igual. |
| DELETE com token vigente | 204 sem corpo. A operação atinge somente a configuração do alvo naquele mês. |
| DELETE com token válido do alvo enquanto o limite está ausente | 204 sem corpo e sem segunda auditoria de remoção. |
| DELETE com token de versão obsoleta ou de outra configuração no mesmo alvo ocupado | 409. A configuração vigente fica preservada. |

Resolver sessão, CSRF e titularidade da categoria antes de verificar o estado do limite. Para uma categoria real do titular, a remoção pode limpar uma configuração histórica mesmo se aquela categoria se tornou inelegível para edição. O grupo virtual “Sem categoria” é inválido para escrita. Cabeçalho ausente, malformado (inclusive `create` sem UUID) ou de criação no DELETE dá 422 VALIDATION_FAILED. Token com formato válido que não corresponde ao titular/alvo retorna 409 BUDGET_VERSION_CONFLICT sem metadados de outra configuração. Todos os conflitos de escrita acima usam esse código. A edição só é aceita para categoria elegível.

## Resumo

`BudgetMonth` contém `month, periodStart, periodEnd, timeZone, currency, general, categories[], quality`. `general` e cada item de `categories` usam a mesma estrutura. Cada categoria com limite, fato conhecido ou exclusão fica acessível. Ao escolher uma categoria elegível ainda sem atividade, o cliente pode abrir sua composição e definir o limite diretamente. `general` independe da existência das linhas individuais.

| Campo do grupo | Forma e semântica |
| --- | --- |
| `scope, categoryId, categoryName` | GENERAL ou UNCATEGORIZED com ID nulo, CATEGORY com ID real do titular e nome de exibição. Sem categoria tem rótulo próprio. O adaptador do Dashboard mantém seu UUID virtual existente |
| `canSetLimit, limitVersion, limitWriteToken` | Capacidade decidida no servidor. Versão e token nulos sem configuração. Após inativação, nome e limite continuam consultáveis |
| `spent, limit, remaining, percentage` | Decimal textual ou null. `limit` pode existir mesmo com `spent=null`. `remaining` tem sinal, `percentage` é percentual em pontos e pode ultrapassar 100. Ambos dependem de gasto conhecido e limite configurado |
| `band` | NORMAL, NEAR, REACHED ou EXCEEDED. Null se inaplicável. Calcular antes de arredondar o percentual |
| `excludedCount` | Inteiro para fatos inteiramente excluídos no conjunto observado, null quando a leitura é desconhecida. Parcela parcialmente aplicada tem detalhe próprio. UI só exibe contagem positiva na categoria afetada |

Exemplo de grupo com limite ultrapassado (dados sintéticos):

```json
{
  "scope": "CATEGORY",
  "categoryId": "00000000-0000-4000-8000-000000000001",
  "categoryName": "Alimentação",
  "canSetLimit": true,
  "limitVersion": 1,
  "limitWriteToken": "exemplo-opaco",
  "spent": "410.00",
  "limit": "400.00",
  "remaining": "-10.00",
  "percentage": "102.5",
  "band": "EXCEEDED",
  "excludedCount": 2
}
```

`quality` contém `coverage` (COMPLETE, PARTIAL, UNKNOWN), `freshness` (CURRENT, POSSIBLY_OUTDATED, UNKNOWN, NOT_APPLICABLE) e `sources[]`. Cada fonte do titular fornece rótulo local seguro, tipo de fonte/produto, estado de importação, início/fim do intervalo **se comprovados**, `lastImportCompletedAt`, `lastAttemptAt` e `providerUpdatedAt` quando conhecidos (ISO-8601 com offset). Data ausente fica null. Uma fonte sem dados gera uma lacuna de cobertura. Um lançamento USD conhecido gera uma exclusão com valor original. Falha remota pode dar 200 parcial usando dados locais. Falha interna ao ler o consumo gera ProblemDetail e permite recuperar os limites via GET independente. O cliente reapresenta o limite confirmado do mesmo mês durante a nova tentativa.

## Composição e exclusões

Resposta de `entries`: `{items, nextCursor, hasMore}`. Cada item traz `lineId, sourceType, sourceId, transactionId?, invoiceId?, itemId?, paymentId?, occurredOn, description, origin, sourceCategoryId, allocatedCategoryId, originalAmount, originalCurrency, contribution, reasonCode`. Tipos de origem TRANSACTION e INVOICE_ITEM, mais INVOICE_PAYMENT exclusivamente nas exclusões de pagamentos independentes. IDs com sufixo ? só existem quando aplicáveis. `originalAmount` mantém o sinal da origem. `contribution` tem sinal na perspectiva do gasto: 100.00 (compra), −20.00 (abatimento), nula na lista de exclusões. O cliente renderiza “+” nas contribuições positivas. Em um abatimento, incluir `purchaseId` quando houver e discriminar magnitude recebida, `acceptedAgainstPurchase` quando aplicável, `appliedToMonth` e `unappliedAmount`, além da parcela específica na linha. Metadados do fato são exibidos uma vez no detalhe. O geral soma exclusivamente `contribution`. Na exclusão, `allocatedCategoryId` não designa outra categoria.

O GET mensal devolve o cabeçalho de resposta `Spending-Revision`. O Dashboard fornece o mesmo cabeçalho no resumo e em categorias de despesa. Cada emissão representa a projeção de despesas que produziu aquele indicador, na mesma leitura REPEATABLE READ. Usar um identificador opaco e estável para o titular, período e filtros do indicador, calculado antes de selecionar a categoria de destino. Considerar as contribuições, exclusões e os dados efetivos exibidos, inclusive quando uma mudança de composição preserva o total. A versão de edição do limite tem finalidade própria.

Ao abrir o detalhe, enviar a revisão **do indicador exibido** no parâmetro de consulta `expectedRevision`. Nas páginas seguintes, enviar o cursor que vincula essa revisão ao alvo, visão e posição. Exigir exatamente um dos parâmetros nas entradas do orçamento e no modo explícito de contribuições do Dashboard (422 VALIDATION_FAILED para combinação inválida). O modo legado de relatórios conserva seus parâmetros.

Validar sessão e acesso ao alvo antes da comparação. Em cada pedido, calcular a revisão e selecionar as linhas na mesma leitura consistente. Se a revisão divergir na abertura ou na continuação, responder 409 SPENDING_VIEW_CHANGED, sem linhas. Na ação de recarga, descartar as páginas anteriores, reler o indicador de origem e só então pedir a primeira página com a revisão recebida. Ordenar por data decrescente e identidade estável de linha como desempate total. O cursor não contém descrição, valor ou segredo. Cada acesso à origem verifica novamente a titularidade.

| Motivo principal (precedência de cima para baixo no mesmo fato) | Texto do detalhe |
| --- | --- |
| SOURCE_REMOVED | Removido na origem |
| PENDING_PURCHASE / PENDING | Compra pendente / Lançamento pendente |
| INVOICE_PAYMENT | Pagamento de fatura |
| OWN_TRANSFER / INVESTMENT_MOVEMENT | Transferência entre suas contas / Movimento de investimento (usar a natureza específica do movimento identificado) |
| FOREIGN_CURRENCY | Sem conversão para reais |
| UNLINKED_REFUND | Reembolso sem compra vinculada |
| INCOME | Receita |
| PURCHASE_CAP / PERIOD_CAP / NO_EXPENSE_EFFECT | Valor da compra já abatido / Sem gasto disponível para abater / Sem efeito no gasto |

Contar uma vez cada origem inteiramente excluída no mês e na categoria correspondente. Na presença de mais de uma condição verdadeira, o detalhe pode identificar a moeda original e os atributos do fato sem multiplicar linhas. Em redução parcialmente aplicada, discriminar o excedente na composição. Espelhos e aliases do mesmo lançamento só fornecem rastreabilidade.

## Delta do Dashboard e compatibilidade

- `GET /dashboard/summary`: servir `expenses` e a parcela de despesa de `periodResult` pela projeção corrigida. Manter os campos existentes (inclusive saldo, pendências e fatura). Acrescentar qualificação de despesa `expenseQuality` distinta de `balanceQuality`. Na UI e no anúncio do Dashboard, UNKNOWN omite despesas e resultado dependente e impede o vazio “Sem movimentações no período.” por falta de cobertura. PARTIAL qualifica uma vez os valores observados. COMPLETE permite mostrar e anunciar a despesa zero comprovada, inclusive em período vazio. Respeitar a preferência de ocultar valores nos três estados. As despesas conhecidas devem coincidir ao centavo com o orçamento para o mesmo mês sem filtros.
- `GET /dashboard/categories?direction=EXPENSE` e `GET /dashboard/timeseries`: consumir a mesma classificação e o mesmo montante aplicado. Categorias por destino, série com regras vigentes de buckets e piso. Manter receitas, filtros, chaves de resposta e semântica de contagem de origens distintas.
- `GET /reports/entries`: manter modo padrão e sinal contábil de `amount`. Em detalhe legado por categoria de despesa, projetar apenas as parcelas atribuídas à categoria e usar em `amount` o sinal contábil da parcela. No geral legado, consolidar parcelas da mesma origem para preservar identidade e soma. Para o drawer de despesa, adicionar modo explícito `view=CONTRIBUTIONS` com direção EXPENSE, os mesmos filtros de indicador e os campos de linha explicável acima; preservar envelope e incluir `amount` contábil para compatibilidade. Identidade de linha e cursor consideram o rateio. A escolha da categoria do drawer deve ser aplicada ao destino depois do rateio. A abertura do geral e da categoria no Dashboard e no orçamento usa a mesma aplicação em reporting.
- Acesso à origem usa GET autenticado da transação por ID ou detalhe da fatura do titular com ID do item. Um item de outra fatura ou pessoa produz o mesmo estado que uma origem inexistente, sem revelar metadados. A API de orçamento nunca faz requisição HTTP para a própria API de Dashboard.

## Falhas, autorização e contrato canônico

401 UNAUTHENTICATED em sessão expirada, 403 CSRF_INVALID na escrita sem token CSRF válido, 404 NOT_FOUND indistinguível para ID ausente/externo. Entrada semanticamente inválida retorna 422 VALIDATION_FAILED com campo ou os códigos existentes CATEGORY_INACTIVE / CATEGORY_NATURE_CONFLICT. JSON malformado retorna 400 INVALID_REQUEST. Conflitos de escrita do limite retornam 409 BUDGET_VERSION_CONFLICT. Mudança na composição retorna 409 SPENDING_VIEW_CHANGED. Falha de leitura obrigatória ou gravação retorna erro sanitizado; conservar `ProblemDetail`, sem causa SQL, valor recebido ou payload. Validar schema, respostas nulas, autenticação, CSRF, exemplos e geração do cliente antes de liberar a feature.
