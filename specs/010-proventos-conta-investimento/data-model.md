# Modelo de dados · E01 — Proventos de conta de investimento

Esta feature **não altera o esquema persistido**: não há tabela, coluna, índice nem migration. Tudo abaixo são estruturas em memória, montadas a cada leitura a partir de dados já armazenados e cifrados.

## Fontes (inalteradas)

| Fonte | Tabela | Campos usados | Escopo |
| --- | --- | --- | --- |
| Provento da instituição | `provider_investment_transaction` (`type = INTEREST`, `removed_at is null`) | `id`, `provider_investment_id`, `transaction_date`/`trade_date`, `amount_enc`, `net_amount_enc`, `description_enc` | `user_id` |
| Provento manual | `investment_income` | `id`, alvo (posição), `income_type`, `income_date`, `amount`, `description` | `user_id` |
| Crédito bancário | `transaction` via `TransactionQueryService.listForReporting` | `id`, `account_id`, `category_id`, `type`, `status`, `posted_on`, valor efetivo, moeda, descrição, `reconciliation_state` | `user_id` |
| Conta de investimento | `account` via `AccountQueryService` | `id`, `investment_account`, `currency`, `type`; conexão por `connectionIdsByAccount` | `user_id` |
| Posição | `provider_investment` | `id`, `connection_id`, `status`, `code_enc`, `name_enc`, `type` | `user_id` |
| Categoria | `category` via `CategoryService.predefinedCategoryId(userId, "rendimentos")` | `id` | `user_id` |

## Estruturas em memória

### `BankIncomeCandidate` (crédito elegível)

| Campo | Origem | Regra |
| --- | --- | --- |
| `transactionId` | `transaction.id` | — |
| `accountId`, `connectionId` | conta / mapa de conexões | — |
| `date` | `posted_on` | Data de exibição e de pareamento. |
| `amount` | valor efetivo (`BigDecimal`, 2 casas) | `> 0`; correção do titular prevalece. |
| `code` | ticker extraído (R3) | Nulo quando há 0 ou mais de 1 código distinto. |
| `investmentId` | atribuição (R4) | Nulo quando não há posição única. |
| `incomeType` | regra de tipo (R5) | `JCP` \| `RENT` \| `DIVIDEND` \| `OTHER`. |

**Elegibilidade** (todas as condições obrigatórias): conta com `investment_account = true` e BRL, conta não cartão; `type = CREDIT`; `status ∈ {POSTED, RECONCILED}`; `category_id = rendimentos`; `reconciliation_state ≠ MATCHED`; moeda BRL; valor `> 0`.

### `IncomeReference` (instituição ou manual)

| Campo | Instituição | Manual |
| --- | --- | --- |
| `key` | `provider_investment_transaction.id` | `investment_income.id` |
| `investmentId` | `provider_investment_id` | alvo |
| `date` | `transaction_date` ou `trade_date` | `income_date` |
| `gross` | `amount` | `amount` |
| `net` | `net_amount` (opcional) | — |
| `isJcp` | descrição contém `JCP` | `income_type = JCP` |

### `MatchPair` e resultado do pareamento

- **Par possível** · `reference.investmentId = candidate.investmentId` (ambos não nulos), `|Δdias| ≤ 5` e `|candidate.amount − v| ≤ 0,01` para algum `v ∈ {net, gross, round(gross × 0,85)}`. O último valor só entra quando `reference.isJcp` ou `candidate.incomeType = JCP`.
- **Seleção** · Gulosa, na ordem `Δdias`, `candidate.date`, `candidate.transactionId`, `reference.key`. Cada referência e cada crédito participam de no máximo um par aceito.
- **Saídas**
  - `suppressed: Set<transactionId>` · créditos removidos do livro.
  - `possibleDuplicate: Map<manualId, BankIncomeCandidate>` · para manuais sem par aceito, o crédito exibido mais próximo com a mesma posição e `|Δdias| ≤ 5`, na mesma ordem de desempate.

### `ResolvedIncomeLedger` (livro de proventos resolvido)

Lista imutável de `ResolvedIncomeItem`, com todo o histórico do titular:

| Campo | PROVIDER | MANUAL | BANK |
| --- | --- | --- | --- |
| `id` | nulo | `investment_income.id` | nulo |
| `investmentId` | posição | posição | posição ou **nulo** |
| `investmentName`, `code` | da posição | da posição | da posição; senão, código extraído |
| `incomeType` | `INTEREST` | informado | regra R5 |
| `date` | data da instituição | data informada | `posted_on` |
| `amount` | bruto (como hoje) | informado | efetivo |
| `source` | `PROVIDER` | `MANUAL` | `BANK` |
| `editable` | `false` | `true` | `false` |
| `transactionId` | nulo | nulo | `transaction.id` |
| `possibleDuplicate` | nulo | `{transactionId, date, amount}` ou nulo | nulo |

**Projeções derivadas do livro**

- `income(from, to)` · itens com `from ≤ date ≤ to`. Daí saem total, `byMonth`, `byAsset` (agrupamento, contagem e participação com 1 casa `HALF_EVEN`, na ordem de [api.md](contracts/api.md)), contagens e a origem de topo: `BANK`, `PROVIDER` ou `MANUAL` quando há uma única origem; `MIXED` quando há duas ou mais; `UNAVAILABLE` sem itens.
- `overview.incomeLast12Months` / `incomeSource` · `income(today − 12 meses, today)`.
- `holding.incomeTotal` · soma de todo o histórico por `investmentId`, nas três origens. Itens sem posição não entram. O resultado estimado mantém a fórmula `saldo + incomeTotal + proceeds − custo`, com a mesma condição de custo e saldo conhecidos.

## Transições observáveis (sem estado persistido)

| Evento | Efeito na próxima leitura |
| --- | --- |
| Crédito `PENDING` → `POSTED` | Entra como `BANK`. |
| Categoria alterada para outra que não `rendimentos`, ou conta desmarcada | O item sai do livro e dos totais. |
| Valor corrigido pelo titular | O item usa o novo valor; o pareamento é reavaliado. |
| `INTEREST` compatível chega pela sincronização | O item `BANK` é suprimido e o item `PROVIDER` passa a aparecer. |
| Manual compatível registrado ou editado | O item `BANK` é suprimido. Se o valor não casar, o manual ganha `possibleDuplicate`. |
| Manual excluído | O crédito `BANK` volta a aparecer, se continuar elegível. |
| Transação conciliada como transferência interna (`MATCHED`) ou removida na origem | O item sai. |
