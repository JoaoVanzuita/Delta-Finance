# Contrato HTTP proposto · Previsões

Prefixo `/api/v1/recurring`. Incorporar este desenho ao OpenAPI canônico e gerar os tipos do cliente na implementação. Todas as operações exigem sessão, usam `AuthenticatedUser.requireId()`, `OwnershipGuard` e respostas privadas com `Cache-Control: no-store`. Datas ISO e instantes com offset. Quantias são strings decimais. O cliente só formata. Rejeitar `userId` como entrada. Nas escritas exigir CSRF e nas operações de comando enviar `Idempotency-Key`. A prévia usa POST de leitura com CSRF e não consome chave de decisão.

| Método e caminho | Entrada | Resposta |
| --- | --- | --- |
| GET /settings · PUT /settings | PUT envia `horizonDays, expectedVersion` | 200 com dias inteiros, mínimo 1, máximo 90, padrão 90, versão, hoje e fim incluso. Em 0 ou 91, responder 422 sem mudar a preferência. Mudança reflete na agenda do titular. |
| GET /rules · GET /rules/{id} | Lista por estado, conta bancária e categoria, com cursor | 200 com regras e ações disponíveis. A leitura individual inclui versão e vigência. |
| POST /rules | `ruleId` UUID criado para esta intenção, `name, direction, accountId, currency, categoryId?, frequency, firstExpectedOn, amountMode, amount?` | 201 com regra, versão e intervalo gerado. Mesmo ID e intenção já aceitos não criam outra regra, inclusive após o prazo do filtro. |
| PATCH /rules/{id} | Campos editados e `expectedVersion`. Null remove categoria ou estimativa variável. | 200 com a regra e data de vigência decididas pelo servidor. |
| POST /rules/{id}/lifecycle | `action=PAUSE/RESUME/END, expectedVersion` | 200 com estado atual e vigência. ENDED é definitivo. |
| GET /rules/{id}/history | Cursor, período opcional | Revisões e decisões paginadas, ator, instante, motivo e detalhes permitidos. |
| GET /occurrences | `from, to` inclusivos, `accountId?, categoryId?, direction?, currency?, state?, cursor?, pageSize?` | Agenda/histórico no mesmo intervalo, ordem por data e ID, ocorrências e `nextCursor`. Informar `today,zone,generatedThrough,coverage`. Limitar o futuro ao horizonte e indicar a janela efetivamente coberta. |
| GET /summary | `from`/`to` no mesmo mês-calendário, moeda e sentido, sem cursor; meses diferentes recebem 422. Filtros de conta bancária e categoria não alteram o total. | Totais das abertas por sentido e moeda, contagem, desconhecidas e parcialidade, com `scope=MONTH_ALL`, `period`, `currency` e `direction`. O filtro de estado não altera o resumo; ele só restringe a lista. Identificar o resumo como previsto em aberto se exibido nessa visão. |
| GET /occurrences/{id} | ID da ocorrência | Termos originais, estado calculado, data prevista, versão da ocorrência e decisões. Com associação ativa, devolver `match` e `transaction` no mesmo formato do comprovante. Após invalidação ou desfazimento, `match=null` e `transaction=null` para o vínculo atual. |
| GET /occurrences/{id}/candidates | `mode=SUGGESTED/MANUAL`, `from,to` na busca manual, paginação | Lançamentos elegíveis com ID, data efetiva, estado, sentido, quantia, moeda, conta bancária, categoria, motivos e divergências. Metadados de origem, cobertura e última atualização local quando conhecidos. |
| POST /occurrences/{id}/preview | `transactionId, mode` | 200 com par, prévia financeira e `reviewToken` opaco. Cancelar apenas fecha a revisão. |
| POST /occurrences/{id}/matches | `transactionId, mode, reviewToken` | 200 com `{match, occurrence, transaction, impact}`. A ocorrência passa a MATCHED. Primeira e demais associações usam esta rota. |
| POST /occurrences/{id}/ignore | `transactionId, expectedVersion` | 200 com a decisão sobre o par. Outras sugestões continuam disponíveis. |
| POST /occurrences/{id}/decision | `action=SKIP/REOPEN, expectedVersion` | 200 com a ocorrência e efeito na projeção. REOPEN desfaz uma decisão SKIPPED. |
| POST /matches/{id}/undo | Enviar `expectedVersion=match.version` obtida no POST de confirmação ou no GET da ocorrência | 200 com o vínculo encerrado, a ocorrência e o total em aberto revisto. |

Na lista, página padrão 50, máximo 100. Na agenda histórica e na busca manual, intervalo máximo de 366 dias por consulta; navegar para outro período é permitido. Validar datas, cursores e campos cruzados antes de calcular. Ordenação estável e cursor vinculado ao titular e aos filtros. Nos filtros de conta bancária e categoria validar escopo. O extrato recebe somente critérios obrigatórios e o intervalo da busca manual ou sugerida. A categoria prevista filtra a agenda e nunca restringe silenciosamente a busca manual do lançamento.

## Identidade da confirmação

No sucesso e na recarga de uma ocorrência associada, `match={matchId,version,transactionId}` é obrigatório. `matchId` e `transactionId` são UUIDs distintos. A versão inteira do vínculo começa em 1 e avança nas transições. `transaction.id` deve ser igual a `match.transactionId` e ao ID da origem escolhida na prévia. O cliente usa esse ID para abrir o detalhe autorizado e envia `matchId` na URL de desfazer. Uma versão de vínculo obsoleta recebe 409. O GET sempre reflete a decisão atual. Após o descarte da origem, omitir sua identidade, seus dados e o link também das decisões históricas.

## Prévia e retorno

`occurrence` identifica `id,state,expectedOn,amountMode,amount?,currency,direction,account,category?`. `transaction` traz `id,status,postedOn,effectiveAmount,currency,direction,account,category?,description,source`. Em ambas as modalidades, `impact` usa o mês de **expectedOn**, a moeda e o sentido da ocorrência, para **todas as abertas elegíveis do titular nesse grupo mensal**, independente de filtros da lista, com `scope=MONTH_ALL`. Nomear esse escopo na tela como “Todas as previsões de maio”, por exemplo. O débito/crédito identificado conserva o mês de `postedOn`. O servidor informa a diferença monetária e seu sentido em relação ao previsto quando ambos os montantes são conhecidos. Exibir uma quantia já apresentada no próprio registro uma única vez.

Exemplo sintético de `impact` para aluguel previsto de 1.000, débito efetivo de 980 e outra despesa prevista de 200:

```json
{
  "month": "2027-05", "direction": "EXPENSE", "currency": "BRL",
  "before": {"knownAmount":"1200.00","openCount":2,"unknownCount":0,"partial":false},
  "after":  {"knownAmount":"200.00","openCount":1,"unknownCount":0,"partial":false},
  "difference": {"magnitude":"20.00","relation":"LOWER"}
}
```

Na conta a pagar de luz sem valor, `difference=null`. Com água estimada em 80 e assinatura de 200, o antes contém 280, três abertas e uma desconhecida; o depois contém 280, duas abertas e nenhuma desconhecida. Usar `knownAmount=null` se todas as abertas estiverem sem valor. O resultado da confirmação usa a mesma semântica. Ao desfazer, o servidor informa se a previsão volta à agenda ou permanece fora da cadência. Essa disponibilidade também vem no detalhe para explicar a consequência antes da ação. Uma consulta atual da agenda fornece o estado vigente após replay de uma resposta anterior.

## Erros e repetição

Usar `ProblemDetail`, 400 JSON inválido, 401 sessão ausente, 403 CSRF, 404 para alvo alheio ou inexistente com a mesma resposta, 422 para configuração, intervalo ou valor inválido. Falha de leitura/gravação retorna erro sanitizado, sem executar parcialmente a decisão. Origem antes acessível que se tornou inelegível na confirmação retorna 409 `RECURRING_REVIEW_CHANGED` para refazer a prévia. Identidade ausente em consulta direta continua 404. Regra ou decisão com revisão obsoleta usa 409 `RECURRING_VERSION_CONFLICT`; disputa pelo lançamento usa 409 `RECURRING_MATCH_CONFLICT`. Nunca informar quem ocupou um recurso alheio.

Estender a lista explícita do filtro HTTP somente às escritas F07. As versões, modalidade e revisão integram o corpo para participar da assinatura do pedido. Dentro do TTL de 24 horas, a mesma intenção e conteúdo permitem replay da resposta cifrada após validar a geração de privacidade do titular. O descarte do extrato, individual ou global, revoga todos os comprovantes de replay F07 anteriores desse titular, inclusive os que contêm totais agregados. Para uma chave revogada, responder 409 `RECURRING_RECEIPT_REVOKED` sem corpo financeiro e sem reexecutar o comando. A UI fecha o comprovante antigo, descarta o conteúdo local afetado e relê a agenda autenticada. Um replay anterior ao expurgo descreve o aceite original; a UI consulta a ocorrência atual antes de apresentar o vínculo como ativo novamente. A decisão permitida continua no histórico. A mera desconexão que preserva dados não revoga comprovantes. Após as 24 horas, ID estável de criação, versão esperada, unicidade do par ativo e identidade do vínculo impedem duplicação ou reativação de ação desfeita. Na confirmação simultânea do mesmo par já ativo, revalidar a revisão material e, se o vínculo continuar válido, devolver o resultado vigente sem segundo efeito. Para pares distintos disputando uma ponta, uma confirmação vence e a outra recebe conflito. Ignorar repetidamente o mesmo par não duplica histórico. A UI conserva a chave no retry incerto e usa nova intenção após revisar um conflito.
