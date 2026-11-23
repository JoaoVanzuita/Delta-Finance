# Evidência QA — E2E Playwright

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22T21:32:00-03:00`
**Classe**: execução — `observed`
**Referências**: FR-023; SC-007; US5 AC1

## Comando

```bash
cd client
npm run test:e2e   # playwright test
```

## Resultado

| Item | Valor |
| --- | --- |
| Exit code | `0` |
| Duração | 71 s (1,2 min) |
| Testes | **91 passed**, 0 failed, 0 skipped |
| Specs | 15 |
| Navegador | Chromium (Playwright 1.63.0) |
| Backend | API mockada no navegador (`e2e` stubs) |

## Cobertura observada

- A11y em rotas públicas e autenticadas (`a11y.spec.ts`, `a11y-app.spec.ts`)
- Responsividade sem overflow em 1280/1440/768/360/390 e zoom 200%
- Alvos de toque ≥ 44 px em 360/390
- Dashboard, transações, faturas, investimentos, patrimônio, metas, integração,
  reconciliação, privacidade e isolamento entre dois usuários
- Regressão financeira (`financial-regression.spec.ts`)

## Artefatos

- `client/playwright-report/` (ignorado pelo Git)
- `client/test-results/` (ignorado pelo Git)
- Log: `/tmp/opencode/e2e.log` (fora do Git)

## Limitações

- E2E usa API mockada; não prova o backend real (coberto por
  `./mvnw verify`).
- Nenhum teste foi criado, alterado ou ignorado pela F00.
- Segunda execução (T080): 91/91 em 67 s; mesmas contagens. Detalhes em
  [`second-run.md`](./second-run.md).
