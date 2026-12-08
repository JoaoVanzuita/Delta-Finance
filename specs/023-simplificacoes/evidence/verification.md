# Verificação — Simplificações e remoções de baixo risco

A preencher durante a implementação. Cada área só é declarada concluída com a comparação antes/depois registrada e os gates verdes. A linha de base está em [baseline.md](baseline.md); o roteiro funcional está em [quickstart.md](../quickstart.md).

## Medição por área

| Área | Passos antes | Passos depois | Superfícies removidas | Termos técnicos na 1ª camada antes → depois | Gates |
| --- | --- | --- | --- | --- | --- |
| US3 · Detalhe técnico recolhido | 3 | | 0 | 6 → | |
| US2 · Um só caminho para lançamentos | 4 e 3 | | 3 drawers | | |
| US7 · Investimentos sem Aportes | 3 | | 1 aba | | |
| US6 · Reserva em uma linha | 3 | | seletor + histórico | | |
| US5 · Regra na hora | 5 | | página como único caminho | | |
| US4 · Lote sem prévia | 5 | | prévia até 50 | | |
| US1 · Fatura importada reflete o banco | 5 e 4 | | 1 diálogo + 2 ações | | |
| US8 · Patrimônio automático | 3 | | captura + drawer | | |

## Invariante financeira

Comparar antes e depois de cada área, nos três recortes fixos de `baseline.md`.

| Indicador | Antes | Depois | Diferença |
| --- | --- | --- | --- |
| Saldo por conta | | | |
| Total de fatura, pago e saldo devedor | | | |
| Total do banco e diferença | | | |
| Entradas, saídas e saldo do recorte | | | |
| Resultado do mês | | | |
| Totais por categoria | | | |
| Patrimônio líquido e composição | | | |
| Proventos do mês | | | |

## Isolamento

| Caso | Resultado esperado | Observado |
| --- | --- | --- |
| Leitura de fatura de outro titular | 404 | |
| Leitura de conta de outro titular | 404 | |
| Item ou pagamento em fatura `PROVIDER_BILL` | 409 `INVOICE_MANAGED_BY_PROVIDER` | |
| Lote de outro titular | 404 | |
| Regra de outro titular | 404 | |

## Contrato

| Gate | Resultado |
| --- | --- |
| `npm run openapi:lint` | |
| `npm run openapi:types` sem diff em `schema.d.ts` | |
| `npm run openapi:check` | |
| Quatro operações com `deprecated: true` | |
| Nenhuma rota nova | |

## Acessibilidade

| Superfície | 320 | 375 | 768 | 1280 | axe | Máscara |
| --- | --- | --- | --- | --- | --- | --- |
| Detalhe da transação com detalhes técnicos | | | | | | |
| Transações aberta por link de recorte | | | | | | |
| Detalhe da fatura importada com divergência | | | | | | |
| Conta com linha de reserva | | | | | | |
| Investimentos → Rendimento com aplicado no mês | | | | | | |
| Patrimônio com série mensal | | | | | | |

## Exportação e preservação

| Verificação | Resultado |
| --- | --- |
| Série histórica de reserva presente na exportação | |
| Snapshots patrimoniais presentes na exportação | |
| Itens manuais em fatura importada consultáveis e exportáveis | |
| Exclusão de conta abrange os dados preservados | |
| Rotação de chaves cobre os campos cifrados mantidos | |
| Nenhuma migração Flyway nesta entrega | |
