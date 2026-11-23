# Evidência visual — fixtures e determinismo

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (leitura do harness) — `observed`
**Referências**: FR-019; US4 AC3

## Fontes de fixture

| Arquivo | Papel |
| --- | --- |
| `client/screenshots/db.ts` | Banco in-memory com entidades coerentes; usuário fictício `alice.familia` |
| `client/screenshots/mockApi.ts` | Intercepta `/api/v1` via `page.route` e serve o banco |
| `client/screenshots/captures.ts` | 59 entradas e expansão de 230 variantes |
| `client/screenshots/screenshots.spec.ts` | Executa, grava PNG + `manifest.json` + `index.html` |
| `client/playwright.screenshots.config.ts` | 1 worker, Chromium, `pt-BR`, `America/Sao_Paulo` |

## Determinismo

| Fator | Estado |
| --- | --- |
| Datas | Fixas em outubro/2026 (`TODAY = '2026-10-27'`; 77 ocorrências de `2026-`) |
| Usuário | `alice.familia` (fictício) |
| Aleatoriedade | Nenhum `Math.random`, `randomUUID` ou `randomBytes` em `db.ts`/`mockApi.ts`/`captures.ts` |
| Relógio | Apenas `generatedAt: new Date().toISOString()` no manifesto; não afeta pixels |
| Viewport | Presets fixos 1280×900, 1440×900, 768×1024, 360×800, 390×844 |
| Tema | `light`/`dark` determinístico por `ThemeProvider` |
| Locale/fuso | `pt-BR` / `America/Sao_Paulo` |
| Paralelismo | `fullyParallel: false`, `workers: 1` |
| Rede | `mockApi` intercepta `/api/v1`; nenhuma Pluggy/banco real |
| Sessão | Cookie CSRF e sessão mockados |
| Animação | Spinner de `02-login-submitting` pode variar um frame; segunda execução manteve 229/230 PNGs idênticos (`RISK-013`) |

## Cobertura de fixtures

| Fixture | Uso | Entradas |
| --- | --- | --- |
| `default` | Cenário principal com dados | maioria das capturas |
| `empty` | Estados vazios | `10-dashboard-empty`, `26-investments-empty`, `27-wealth-empty` |
| `error` | Estado de erro | `10-dashboard-error` |
| Estados de componente | loading, validação, submitting, drawers, diálogos, correção | entradas `variantMode: 'state'` |

## Ausências conhecidas

- Não há fixture de “sem conexão” específica; o estado é representado por dados
  vazios/erro do dashboard.
- Não há captura de orçamento/recorrência porque a feature não existe.
- Tema escuro existe apenas onde `dark: true` está marcado no harness; rotas sem
  variante escura estão listadas como exceção em
  [`matrix.md`](./matrix.md) e no manifesto.

## Sanitização

- Todos os nomes, valores, descrições e IDs são sintéticos.
- Nenhum `.env`, banco local, sessão real ou credencial é usado.
- Revisão de PII em [`redaction.md`](./redaction.md).
