# Evidência — depois da implementação (F16)

**Data:** 07/12/2026

## Resultado funcional

- Catálogo privado em `GET/POST /api/v1/tags` e `PATCH/DELETE /api/v1/tags/{id}`.
- Substituição integral em `PUT /api/v1/transactions/{id}/tags`, com chips na lista e
  no detalhe, criação inline e gravação idempotente.
- `tagId` aceito em `/transactions`, `/transactions/summary` e `/reports/entries`;
  filtro aplicado antes de contar, paginar, ratear e limitar créditos.
- Lotes `ADD_TAG`/`REMOVE_TAG` reutilizam prévia, apply por item e undo.
- Migração `V037__tags.sql`; exportação `tags`/`transaction_tags`; exclusão de conta e
  rotação AES/HMAC cobertas.

**Passos para consultar uma tag existente:** abrir Transações → escolher a tag no
filtro principal “Tag” (1 ação) → totais e série do recorte aparecem sem abrir “Mais
filtros”. Antes: 3+ passos por categoria e soma manual.

## Capturas sintéticas e estados

As capturas são geradas pelos testes Playwright com dados sintéticos (sem dados
reais): `client/test-results/` na execução local. Cenários cobertos:

- `client/e2e/transactions-totals.spec.ts`: recorte por tag, totais, série de 12
  meses, máscara de valores e larguras 320/375/768/1280 px; axe WCAG 2.1 A/AA nos
  temas claro e escuro.
- `client/e2e/categorization.spec.ts`: gestão de tags em Configurações → Categorias,
  criação inline, colisão de nome, arquivamento e confirmação de exclusão; axe na
  página de regras e confirmação de lote.
- `client/e2e/a11y-app.spec.ts`: teclado, leitor de tela e axe nos quatro
  breakpoints, com valores mascarados.

## Estados observáveis

| Estado | Tratamento |
|---|---|
| Sem tags | Texto “Nenhuma tag cadastrada” e criação inline |
| Tag sem resultados | Lista vazia, resumo com zeros e aviso de recorte |
| Erro de catálogo | Alerta com “Tentar novamente” e chips preservados |
| Cobertura parcial | Aviso de total parcial herdado da F08 |
| Colisão de nome | 409 `TAG_NAME_CONFLICT`, catálogo recarregado |
| Tag arquivada | Chip permanece; adicionar exige reativação |
| Sessão expirada | Redirecionamento para login (fluxo global) |
| Mês atual sem gasto | Série mantém o mês com zero e histórico anterior |
