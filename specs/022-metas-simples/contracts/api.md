# Contrato proposto — Metas

Recorte para incorporar ao [OpenAPI canônico](../../001-finance/contracts/openapi.yaml) na implementação. Prefixo `/api/v1`, titular obtido da sessão e proteção CSRF nas mutações. Entregar o novo formato e o cliente juntos. A rota de Planejamento continua em `/goals`.

| Método e caminho | Resultado |
| --- | --- |
| GET `/goals` | 200, envelope existente `{items: Goal[]}`. Progresso e fonte atuais, sem carregar a série. |
| GET `/goals/{id}` | 200, `Goal`. Abrir o detalhe não consome o aviso no servidor. |
| POST `/goals` | 201, cria por `GoalRequest` e devolve `Goal`. |
| PATCH `/goals/{id}` | 200, aplica formulário completo. Trocar o valor manual substitui o valor anterior. Limpar o prazo exige enviar `targetDate: null`. |
| POST `/goals/{id}/status` | 200, `{status: ACTIVE, PAUSED ou ARCHIVED}`, devolve `Goal`. ACTIVE também serve para reconhecer CHANGED. |
| DELETE `/goals/{id}` | 204, exclui a meta, seus dependentes e libera a fonte. |
| GET `/goals/{id}/progress` | 200, `{basis, items}`, meses fechados em ordem cronológica. Substitui a página diária por cursor. Parâmetros antigos não selecionam uma série diária. |
| PUT `/goals/{id}/migration-notice/acknowledgement` | 204, sem corpo. Reconhece a conversão daquela meta do titular. Repetição, inclusive sem aviso pendente, retorna 204. |

## Entrada

`GoalRequest` possui nome, alvo BRL como string decimal, data ISO opcional e campos da fonte discriminados por `sourceType`. Os três campos de transporte da origem compõem um único campo lógico no formulário. Rejeitar tipos antigos, combinações mistas e valor negativo. Os campos obrigatórios para cada variante estão exemplificados abaixo.

```json
{"name":"Reserva","targetAmount":"3000.00","targetDate":null,"sourceType":"ACCOUNT","sourceId":"80000000-0000-4000-8000-000000000001"}
```

```json
{"name":"Viagem","targetAmount":"2000.00","targetDate":"2027-02-10","sourceType":"MANUAL","manualAmount":"1000.00"}
```

INVESTMENT tem a mesma forma de ACCOUNT, com o ID da posição. Em MANUAL, zero explícito é válido. Ausência do valor é erro. Fonte externa exige ID e dispensa `manualAmount`. Campos exclusivos da outra variante devem estar ausentes ou nulos. Não aceitar gravação com regra antiga ou lista de alocações.

## Saída

`Goal` contém `id, name, targetAmount, targetDate, sourceType, sourceId, sourceLabel, manualAmount, status, createdAt, changedAt, currentValue, percentage, remainingAmount, monthlyAmount, quality, referenceDate, negativeBalance, migrationNotice`. Quantias e porcentagem em strings decimais com duas casas. `manualAmount` só se aplica a MANUAL. `sourceLabel` identifica a fonte por nome de exibição. Preservar uma descrição genérica quando a origem não estiver acessível. Manter `referenceDate` nula se a data for desconhecida.

- `quality` admite AVAILABLE, STALE, FROZEN ou UNAVAILABLE. Um congelamento sem valor tem qualidade UNAVAILABLE. Nesta qualidade os quatro cálculos monetários/percentuais são nulos. A situação da meta é independente da qualidade.
- `monthlyAmount` também é nulo sem prazo vigente ou para meta pausada/arquivada. O cliente usa a data e o estado retornados para rotular a ausência. `negativeBalance` indica saldo automático observado abaixo de zero.
- `migrationNotice` é nulo ou contém o motivo pendente (`NET_WORTH`, `ALLOCATION_PATTERN`, `SOURCE_INELIGIBLE` ou `SOURCE_IN_USE`). Apresentar a explicação e a ação “Entendi”. Só esta ação confirma o aviso. Nomes e quantias nunca entram em erros ou telemetria.
- Na série, `basis` é WEALTH_SNAPSHOT ou MANUAL. Em MANUAL, devolver lista vazia. Cada ponto automático tem `month` em YYYY-MM, `capturedOn`, `referenceDate`, `currentValue` e `quality` (AVAILABLE, STALE ou UNAVAILABLE). O mês sem captura mantém datas e valor nulos. Um item excluído pode ter data de captura, com valor nulo. A série descreve o guardado observado, independentemente de mudanças de alvo.

## Erros

Responder com ProblemDetail do projeto. Sessão ausente gera 401. Meta ou fonte alheia em qualquer acesso gera o mesmo 404 de ID inexistente, inclusive no reconhecimento. Combinação inválida, moeda ou tipo inelegível do próprio titular gera 422 de validação. Duplo vínculo confirmado pelo índice único gera 409 com código `GOAL_SOURCE_IN_USE`. A indisponibilidade posterior de uma fonte já vinculada aparece na leitura como qualidade e preserva o acesso à meta.
