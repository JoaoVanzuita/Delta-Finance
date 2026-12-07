# Evidência — antes da implementação (F16)

**Data:** 07/12/2026 · **Branch:** `feature/simplificacao-conveniencia`

## Fluxo atual medido

O código da branch não possui catálogo de tags, vínculo com transações nem parâmetro
`tagId` na API. Para responder “quanto gastei com café entre categorias”, o titular
precisava:

1. abrir Transações;
2. escolher uma categoria por vez (ou buscar termos que variam entre estabelecimentos);
3. somar manualmente os totais de cada recorte, sem interseção entre categorias.

**Passos:** 3+ por categoria, sem total combinado. **Destinos:** Transações e, no
máximo, o detalhe do lançamento. **Conceitos técnicos visíveis:** filtros de
categoria, busca textual e totais do recorte; nenhum conceito de rótulo livre.

## Limitações registradas

- Uma compra pertence a uma única categoria; “café” e “trabalho” não podiam coexistir
  no mesmo lançamento.
- O filtro por categoria não soma compras de categorias distintas.
- Não havia valor de referência na API para `tagId`; o contrato OpenAPI central e
  `client/src/lib/api/schema.d.ts` não conheciam tags.
- O banco estava na V036, sem tabelas de catálogo/vínculo e com os CHECKs de lote
  limitados a `SIMILAR`, `SELECTION`, `ALL_FILTER`, `RULE` e `SET_EXCLUDED`.
- Exportação, exclusão de conta e rotação de chaves não mencionavam tags.

## Valores de referência do cenário

- Mês M: R$ 12 e R$ 18 de despesas elegíveis em categorias distintas + R$ 40 sem tag.
- Mês anterior: R$ 9.
- Total geral de M antes da tag: R$ 70; recorte desejado “café”: R$ 30 em M e R$ 9 no
  mês anterior.
