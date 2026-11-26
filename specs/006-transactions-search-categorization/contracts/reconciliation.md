# Contrato — reconciliação como fila de exceções

**Feature**: `006-transactions-search-categorization`
**Contrato base**: `specs/001-finance/contracts/openapi.yaml`
**Guardrails**: G5, G6, G7, G8; `INV-FIN-003`; `FLOW-RECONCILE`; `RISK-004`, `RISK-005`

## 1. Escopo

A rota `/reconciliation` continua existindo e passa a ser primariamente uma fila de **pares
pendentes**. `FLOW-RECONCILE` (job mensal de sync) e `InternalMatchService` (movimento interno) são
conceitos distintos; a F04 não altera a fila de sync, a janela de 12 meses, o retry ou a deduplicação.

Critérios de sugestão preservados:

- contas diferentes;
- sinais opostos;
- mesma moeda;
- tolerância `max(R$ 0,01; 0,5% do maior valor)`;
- janela de ±3 dias para transferência e ±7 dias para pagamento de cartão;
- lookback de 366 dias;
- score 50/30/20, limiar 80;
- nome/descrição apenas como desempate;
- nenhuma confirmação automática.

A F04 **não recalibra** tolerância, janela, score ou limiar. Mudança futura exige feature própria,
recalibração e testes de `InternalMatchIT`.

## 2. `GET /api/v1/internal-matches`

Resposta aditiva de `InternalMatchView`:

```json
{
  "id": "uuid-match",
  "kind": "TRANSFER",
  "debitTransactionId": "uuid-debit",
  "creditTransactionId": "uuid-credit",
  "debit": {
    "id": "uuid-debit",
    "description": "Transferência enviada",
    "accountId": "uuid-account-a",
    "accountName": "Conta A",
    "postedOn": "2026-10-15",
    "amount": "-1500.00",
    "currency": "BRL",
    "status": "POSTED"
  },
  "credit": {
    "id": "uuid-credit",
    "description": "Transferência recebida",
    "accountId": "uuid-account-b",
    "accountName": "Conta B",
    "postedOn": "2026-10-16",
    "amount": "1500.00",
    "currency": "BRL",
    "status": "POSTED"
  },
  "differenceAmount": "0.00",
  "differenceDays": 1,
  "score": 96.00,
  "status": "PENDING",
  "reason": "Valor dentro da tolerância; diferença de 1 dia(s); contas distintas.",
  "criteriaVersion": "v2",
  "decidedAt": null
}
```

- `debit`/`credit` são montados pelo backend, sem N+1 (`InternalMatchService` carrega as pernas em
  lote).
- `differenceAmount` é `null` se as moedas forem diferentes; é dinheiro calculado somente no
  backend (`Money`), nunca no frontend.
- `differenceDays` é a diferença absoluta em dias.
- `score`/`criteriaVersion`/`reason` permanecem no DTO para a disclosure “Por que sugerimos?”; não
  são números-âncora da tela.
- Perna ausente é `null`; a UI explica a indisponibilidade e bloqueia confirmar.
- A lista é escopada por usuário; 404/403 não revelam recurso alheio.
- `status=PENDING` continua o default; `CONFIRMED`/`REJECTED` podem ser consultados para histórico.

## 3. `POST /api/v1/internal-matches/{id}/confirm`

- Exige `PENDING`; `409 MATCH_ALREADY_DECIDED` caso contrário.
- Requer as duas pernas disponíveis e mesma moeda; caso contrário, `422 MATCH_INCOMPATIBLE`.
- Confirma explicitamente, grava `INTERNAL_MATCH_CONFIRMED`, marca as duas transações como
  `MATCHED` e publica os eventos existentes.
- A transferência/pagamento permanece fora de receita/despesa (`INV-FIN-003`); totais só mudam após
  a confirmação.
- Repetir confirmação não é idempotente por natureza; a API retorna 409 para não reescrever decisão.

## 4. `POST /api/v1/internal-matches/{id}/reject`

- Exige `PENDING`; grava `INTERNAL_MATCH_REJECTED` e `decidedAt`.
- A decisão permanece; o mesmo par não é reapresentado automaticamente na mesma versão de critério.
- Uma nova versão material de critério só pode reapresentar com explicação; não há reabertura
  silenciosa de rejeição.
- Rejeitar não altera totais nem estado de reconciliação das transações.

## 5. Apresentação

Cada card mostra, em linguagem financeira:

```text
Saída de R$ 1.500,00 na Conta A ↔ entrada de R$ 1.500,00 na Conta B
Diferença: R$ 0,00 · 1 dia
Motivo: valor dentro da tolerância; contas distintas.
[Confirmar correspondência] [Rejeitar]
```

- “Por que sugerimos?” (recolhido) contém score, versão dos critérios, tolerância/janela e detalhes
  técnicos.
- Link “Abrir transação” usa `GET /api/v1/transactions/{id}` e abre o drawer.
- Estados: carregando, vazio (“nenhuma sugestão pendente”), erro, perna ausente, moeda diferente,
  decisão em andamento.
- Score não aparece como métrica principal, não vira badge e não é usado para confirmar
  automaticamente.
- A tela não carrega “100 transações mais recentes”; usa as pernas da própria sugestão.
- Confirmação/rejeição são botões explícitos, com foco, teclado, labels e alvos de 44 px.

## 6. Invariantes

- Nenhuma sugestão é confirmada por nome, descrição, valor, score ou similaridade.
- Confirmação só altera estado/totais após ação humana.
- Transferência entre contas próprias e pagamento de fatura não são receita/despesa.
- Uma transação não participa de mais de um par confirmado; sugestões duplicadas são evitadas.
- Moedas diferentes bloqueiam confirmação; nenhuma conversão.
- Decisões são auditadas com autor, momento, resultado e IDs internos; sem descrição/valor em log.
- Reavaliação de par confirmado por sincronização posterior registra auditoria sanitizada com motivo
  antes de mudar o estado; não há reversão silenciosa.
- `FLOW-RECONCILE` continua mensal, com janela de 12 meses e mesma fila; a F04 não a substitui.
- `RISK-004`/`RISK-005`/`RISK-006` permanecem monitorados; a reconciliação não recalcula relatórios
  no cliente.

## 7. Testes obrigatórios

- Par pendente com pernas fora das 100 transações mais recentes abre as duas pernas.
- Frase financeira, diferença de valor/dias e motivo aparecem; score só em “Por que sugerimos?”.
- Confirmar mantém transferência/pagamento fora de receita/despesa e só então altera totais.
- Rejeitar mantém decisão e o par não volta na mesma versão de critério.
- Perna ausente/moeda diferente bloqueiam confirmação com explicação.
- Uma transação não participa de dois pares confirmados: com dois pares concorrentes, apenas um é
  confirmado e o outro permanece pendente/rejeitado, sem sugestão duplicada.
- Reavaliação de match confirmado por sincronização posterior registra auditoria com motivo e não
  altera o estado silenciosamente.
- Critérios atuais permanecem (tolerância, janelas, score, limiar) e `InternalMatchIT` continua
  verde.
- Isolamento entre usuários; auditoria sanitizada; acessibilidade/teclado/axe.
