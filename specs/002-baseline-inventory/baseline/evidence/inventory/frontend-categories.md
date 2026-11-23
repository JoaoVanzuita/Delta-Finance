# Inventário — frontend `categories`

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (leitura de código/testes) — `observed`
**Referências**: FR-003, FR-008; US1 AC1

## Rota

| Rota | Página | Layout | Observação |
| --- | --- | --- | --- |
| `/categories` | `CategoriesPage` | autenticado | Lazy; navegação em “Organizar” |

## Página e componentes

| Item | Caminho | Observação |
| --- | --- | --- |
| Página | `client/src/features/categories/pages/CategoriesPage.tsx` | Lista agrupada por tipo (`EXPENSE`, `INCOME`, `TRANSFER`, `OTHER`), busca local, criação/edição em `Dialog` e desativação com reassociação |
| Ícone | `client/src/features/categories/CategoryIcon.tsx` | Renderiza o ícone determinístico de `visuals.ts` |
| Identidade visual | `client/src/features/categories/visuals.ts` | 12 slots determinísticos; categorias predefinidas reconhecidas pelo nome canônico e demais por hash estável do `id` |
| Componentes de UI | `Alert`, `Badge`, `Button`, `Dialog`, `EmptyState`, `Field`, `Input`, `PageHeader`, `Select`, `Skeleton` | Reutilizados de `client/src/components/ui/` |

## Query keys e invalidação

| Item | Valor | Origem |
| --- | --- | --- |
| Lista | `['categories']` | `queryKeys.categories` em `client/src/lib/query-keys.ts:34` |
| Invalidação após mutação | `categories`, `transactions`, `accounts`, `cards` e dashboard | `invalidateCategoryViews` em `client/src/lib/invalidation.ts:72-80` |

## Chamadas de API

| Operação | Cliente | Endpoint |
| --- | --- | --- |
| Listar | `categoriesApi.categories()` | `GET /categories` |
| Criar | `categoriesApi.createCategory(input)` | `POST /categories` |
| Atualizar | `categoriesApi.updateCategory(id, input)` | `PATCH /categories/{id}` |
| Desativar | `categoriesApi.deactivateCategory(id, reassignTo?)` | `DELETE /categories/{id}?reassignTo=...` |

Definições em `client/src/lib/api/domains/categories.ts`; tipos gerados em
`client/src/lib/api/schema.d.ts`.

## Estados observados

- Carregamento (`Skeleton`), vazio (`EmptyState`), erro de listagem e erro de
  mutação em `Alert`.
- Busca local por nome, sem chamada ao servidor.
- Criação e edição no mesmo formulário; tipo editável.
- Desativação com reassociação opcional e explicação do impacto.

## Testes

| Teste | Cobertura |
| --- | --- |
| `client/src/features/categories/__tests__/CategoriesPage.test.tsx` | Agrupamento por tipo, busca local, impacto da desativação e WCAG 2.1 A/AA |
| `client/src/features/categories/__tests__/visuals.test.ts` | Determinismo de ícone/cor, categorias predefinidas e “sem categoria” |

## Status

`implemented`. A área tem rota, página, componentes, query key, chamadas de API e
testes observados; não há endpoint ou migration criados pela F00.
