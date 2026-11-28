# Capturas anteriores — F05

Revisão `38c30d8`, capturada em 26/11/2026 a partir de um worktree limpo do commit base, antes das alterações da F05.

- Comando: `npm run screenshots -- --grep "(11-accounts|12-account|13-account|14-account|17-cards|18-card|19-invoices|20-invoice|21-invoice)"`.
- Dados: fixtures sintéticas de `client/screenshots/db.ts` e `client/screenshots/mockApi.ts`.
- Cobertura: contas (lista, detalhe manual/importado), cartões (lista/detalhe), faturas (lista/detalhe aberto/pago) e diálogos de item, pagamento e conciliação.
- Manifesto: `manifest.json`, com viewport, tema, rota e estado de cada captura.
- As capturas atuais equivalentes ficam em `client/screenshots-output/` após `npm run screenshots`; comparar por rota, viewport, tema e fixture.
