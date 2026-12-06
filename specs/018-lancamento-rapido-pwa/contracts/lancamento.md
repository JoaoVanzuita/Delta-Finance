# Contrato do lançamento e dos acionadores

Base `/api/v1`. Reutilizar [OpenAPI canônico, operação postTransactions](../../001-finance/contracts/openapi.yaml). A especificação da F14 não introduz rota de sugestão nem altera o contrato público.

| Entrada | Contrato |
| --- | --- |
| Consultas | Usar as leituras autenticadas de contas e categorias do formulário completo. Exibir opções ativas do titular. O servidor identifica o titular pela sessão. |
| POST /transactions | Sessão e CSRF do cliente existente. O drawer envia sempre Idempotency-Key. accountId, type, postedOn (AAAA-MM-DD), amount (string decimal normalizada) e description (1–500 caracteres depois de remover espaços extremos). categoryId é opcional. A transferência exige transferAccountId elegível. O servidor resolve moeda e sinal. |
| Resposta | 201 com Transaction, inclusive a perna de origem da transferência. Repetição idêntica com a mesma chave devolve a resposta original na janela de 24 h. O cabeçalho permanece opcional para os consumidores existentes. |
| Mais opções | Refund/chargeback usam relatedTransactionId quando necessário para identificar a original. Ajuste exige adjustmentReason de até 500 caracteres. Notes admite até 2.000 caracteres. Usar o mesmo serviço e validação de ManualEntryForm. |
| Falha | Preservar ProblemDetail e a renovação de CSRF do cliente. Tratar 401, 403, 404 por recurso alheio/inexistente, 409 por conflito de intenção e 422 por entrada inválida. Em IDEMPOTENCY_IN_PROGRESS, aguardar e permitir repetir com a mesma chave. Em IDEMPOTENCY_KEY_REUSED, não repetir automaticamente. |
| Após confirmação | Atualizar a preferência do titular, invalidar consultas de transações e suas projeções pelo mecanismo existente, anunciar sucesso e restituir foco ao acionador. Replay da mesma intenção preserva um único efeito. |

Exemplo sintético do corpo da despesa:

```json
{
  "accountId": "00000000-0000-4000-8000-000000000001",
  "type": "DEBIT",
  "amount": "12.50",
  "description": "Café",
  "postedOn": "2026-12-06"
}
```

**Interface.** Abaixo de 768 px, o botão “+” tem nome acessível “Novo lançamento”, área de toque mínima de 44 px e espaço para barra inferior e safe area. A partir de 768 px, “Novo” fica no cabeçalho. Usar uma CTA de criação por contexto e preservar a rota completa de favoritos. O atalho N ignora composição de caracteres, repetição, modificadores de comando, foco em controles de edição e sobreposição aberta. Permitir desativá-lo. O painel oferece título, rótulos, erro associado ao campo, foco contido, Escape e devolução de foco; não sobrepor dois diálogos ao escolher “Mais opções”.
