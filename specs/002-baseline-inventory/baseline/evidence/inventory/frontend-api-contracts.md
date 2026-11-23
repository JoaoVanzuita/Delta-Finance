# Inventário — frontend: API, contratos e biblioteca compartilhada

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (leitura de código) — `observed`
**Referências**: FR-008, FR-010; US1 AC1

## Cliente HTTP e contrato

| Item | Caminho | Observação |
| --- | --- | --- |
| Cliente | `client/src/lib/api/client.ts` (290 linhas) | Base `/api/v1`, `credentials: 'include'`, CSRF por cookie/header, `Idempotency-Key` só em operações suportadas, evento `delta:unauthenticated` |
| Erros | `client/src/lib/api/problem.ts` (97 linhas) | RFC 9457 (`ProblemDetails`), `ApiError`, `parseRetryAfter` |
| Tipos gerados | `client/src/lib/api/schema.d.ts` (5 150 linhas) | Gerado por `openapi-typescript` a partir do OpenAPI 3.1 |
| Tipos de domínio | `client/src/lib/api/finance.ts` | Reexporta tipos de `components['schemas']` |
| Domínios | `client/src/lib/api/domains/*.ts` | `accounts`, `cards`, `categories`, `goals`, `integrations`, `investments`, `reconciliation`, `transactions`, `wealth` |
| Queries | `client/src/lib/query-keys.ts` (76 linhas) | Chaves estáveis e prefixadas |
| Invalidação | `client/src/lib/invalidation.ts` (130 linhas) | Invalidação cruzada por domínio |
| Formatação | `client/src/lib/format/{index,decimal}.ts` (609 linhas) | Moeda, data, percentual, decimal |
| Tema | `client/src/lib/theme/{preferences}.ts` | Preferência de tema e tokens |
| Outros | `client/src/lib/{cn,donut,filters,labels,session-expiry,useMediaQuery}.ts` | Utilidades |

## Componentes de UI (`client/src/components/ui`)

`alert`, `badge`, `button`, `button-variants`, `card`, `control-classes`,
`dialog`, `drawer`, `empty-state`, `field`, `icon-button`, `input`,
`overlay-behavior`, `overlay-panel`, `page-header`, `popover`, `progress`,
`select`, `skeleton`, `table`, `tabs`, `textarea`, `tooltip`.

Testes: `button`, `dialog`, `drawer`, `field`, `states`.

## Layout (`client/src/components/layout`)

`AppShell`, `Brand`, `navigation`, `PublicLayout`, `RouteLoading`, `ThemeMenu`.

## Regras observadas

- Nenhum token em `localStorage`; sessão por cookie HttpOnly.
- `Idempotency-Key` só é gerado para as sete operações listadas em
  `IDEMPOTENT_OPERATIONS` (transações, itens e pagamento de fatura).
- `schema.d.ts` é derivado do contrato; `npm run openapi:check` falha se houver
  diff após regenerar.
- A UI não calcula saldo/total; invalida e relê o backend.

## Lacunas

- Não há validador de schema JSON instalado localmente (`jsonschema` ausente).
- `schema.d.ts` está limpo no commit registrado (verificado em T055/T058).
- Nenhum arquivo de contrato de orçamento/recorrência existe.
