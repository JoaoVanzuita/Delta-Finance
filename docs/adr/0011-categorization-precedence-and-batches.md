# ADR-0011 — Precedência de categorização, regras locais e lotes

**Status**: Accepted
**Data**: 2026-11-24
**Feature**: `006-transactions-search-categorization`
**Relacionado**: `FR-051`–`FR-063`, `FR-115`, `INV-FIN-007`, `INV-FIN-008`, `RISK-F04-04`, `RISK-F04-06`

## Contexto

A categoria de uma transação pode vir de quatro caminhos: provedor, taxonomia padrão, regra local ou
decisão explícita do usuário. Antes da F04 o sistema não registrava a origem nem preservava a
categoria bruta do provedor, e a importação podia reintroduzir uma categoria já corrigida. Também não
havia aplicação em massa reversível.

A decisão precisa ser determinística, explicável e reversível, sem regex, IA ou serviço externo, e não
pode alterar valores, sinais, moedas, status ou vínculos.

## Decisão

### Precedência

```text
USER_OVERRIDE > USER_RULE > PROVIDER > DEFAULT_TAXONOMY
```

| Origem | Quando | `category_rule_id/version` |
| --- | --- | --- |
| `PROVIDER` | Importação usou a categoria do provedor | `null` |
| `DEFAULT_TAXONOMY` | Importação/backfill usou a taxonomia Delta | `null` |
| `USER_RULE` | Regra local venceu | regra/versão aplicadas |
| `USER_OVERRIDE` | Correção manual, clear category, desativação ou criação manual | `null` |

Regras:

- Importação **nunca** sobrescreve `USER_OVERRIDE`/`USER_RULE`. Para `null` (clear category), o
  update respeita `edited_fields` contendo `category` e mantém a ausência.
- Regra não é reaplicada retroativamente sem preview.
- Reembolso/estorno herda origem/regra/versão do original quando não há override próprio.
- Backfills de taxonomia gravam `DEFAULT_TAXONOMY` sem marcar `edited_fields`.
- Desativação de categoria grava `USER_OVERRIDE`, limpa regra/versão, marca `edited_fields` e preserva
  `provider_category_enc`.

### Legado desconhecido

A migration `V023` só marca `USER_OVERRIDE` quando é demonstrável: `source='MANUAL'` ou
`edited_fields` contendo `category`. Importados não editados permanecem `null` e a UI mostra “Origem
não registrada (histórico)”. **Nenhuma origem é inventada.** Esta é a exceção à regra de que todo novo
caminho grava origem.

### Regras locais

- Matchers determinísticos: `TOKEN` (token exato), `PHRASE` (tokens contíguos na descrição) e
  `MERCHANT` (tokens contíguos no merchant derivado). Sem regex.
- Conta e tipo são condições AND.
- Conflito: `priority DESC`, `specificity DESC` (número de condições), `created_at ASC`, `id ASC`.
- `definition_version` incrementa em edição semântica (matcher/categoria/conta/tipo); nome e
  prioridade não contam.
- Regras só podem ser aplicadas por importação quando a categoria de destino está ativa e a natureza
  financeira é compatível (`CategoryNatureGuard`); caso contrário a transação mantém a classificação
  do provedor/taxonomia.
- Aplicação retroativa por lote grava `USER_RULE` com `category_rule_id`/`category_rule_version`, não
  `USER_OVERRIDE`. O undo restaura a origem/regra/versão anteriores; `revert` restaura a
  classificação anterior resolvida pelo provedor/taxonomia e publica `TransactionFinancialChangedEvent`.
- Preview de regra também mostra conflitos e a regra vencedora; candidatos em que a regra não vence
  ficam protegidos e não são reclassificados.
- Limite de 200 regras ativas por usuário.
- Nome e condição cifrados com AES-GCM (AAD por registro).
- Sugestão (`suggested*`) é somente leitura: não aplica, não audita como correção e não altera a
  transação.
- Exclusão é lógica; a classificação existente permanece explicável.

### Lotes

- Modos `SIMILAR`, `SELECTION`, `ALL_FILTER` e `RULE`.
- Preview persiste o conjunto exibido com `expected_version`, categoria/origem anteriores e resultado
  por item; não altera nenhuma transação.
- `SIMILAR` usa tokens HMAC apenas como pré-filtro e confirma a frase normalizada contígua após
  decifrar os candidatos.
- Apply valida expiração (30 min), categoria ativa, `CategoryNatureGuard` e `expected_version` de
  todos os itens. Divergência → `BATCH_STALE` sem alteração.
- Aplicação é por registro, grava `transaction_correction` com `origin=BATCH` e publica os eventos
  existentes.
- Undo em 24 h reverte apenas itens ainda no valor aplicado e sem override/regra posterior; os demais
  ficam `UNDO_SKIPPED`.
- Idempotência por `Idempotency-Key`; lote > 10.000 candidatos → `BATCH_TOO_LARGE`.
- Overrides são excluídos por padrão; `includeProtected=true` exige ação explícita na UI e identifica
  cada registro. Preview lista o conjunto completo, grupos de moeda/status/natureza e falhas por item;
  aplicar novamente um lote parcial repete apenas os itens falhos.
- Motivo opcional da correção de categoria é cifrado em `transaction_correction.reason_enc` e exibido
  apenas no histórico da transação.
- Nenhum lote altera valor, descrição, data, status, moeda, vínculo, fatura ou reconciliação.

## Alternativas rejeitadas

| Alternativa | Motivo |
| --- | --- |
| Inferir `PROVIDER` no legado | Inventaria origem sem evidência; viola `RISK-F04-06` |
| Regex ou IA para regras | Não determinístico/explicável; proibido pelo escopo |
| Aplicar regra retroativamente sem preview | Impede revisão e amplia falso positivo |
| Overwrite silencioso de override | Viola `INV-FIN-007` e a confiança do usuário |
| Undo destrutivo | Apagaria auditoria e decisões posteriores |

## Consequências

Positivas:
- Toda classificação nova é explicável; o legado é explicitamente desconhecido.
- Lote é reversível e nunca amplia o conjunto exibido.
- Regras não dependem de texto puro no banco.

Negativas:
- Mais metadados persistidos (origem, regra, versão, lote).
- UI precisa distinguir origem desconhecida de origem conhecida.
- Preview pode ficar obsoleto; stale detection é obrigatória.

## Conformidade

`TransactionCategoryProvenanceIT`, `CategorizationRuleIT`, `CategorizationBatchIT`,
`TransactionCorrectionIT`, `ImportIntegrityIT`, `FinalFinancialRulesIT` e os testes de UI/E2E cobrem
as regras acima. `docs/security.md` e o runbook de índice documentam que condições de regra são
cifradas e nunca aparecem em log/exportação.
