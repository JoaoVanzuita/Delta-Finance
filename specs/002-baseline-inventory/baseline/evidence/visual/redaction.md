# Evidência visual — revisão de dados sensíveis

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: revisão estática + inspeção de fixtures — `observed`
**Referências**: FR-019; SC-012; US4 AC3

## Escopo

- `client/screenshots/db.ts`, `client/screenshots/mockApi.ts`,
  `client/screenshots/captures.ts`
- `client/screenshots-output/manifest.json` (230 entradas)
- 29 imagens curadas em `baseline/visual/` e o manifesto sanitizado

## Varreduras

```bash
rg -n -i 'client[_-]?secret|api[_-]?key|bearer |item[_-]?id|password|token|cpf|cnpj|@' \
  client/screenshots-output/manifest.json
# nenhuma ocorrência

rg -n -i 'client[_-]?secret|api[_-]?key|bearer |item[_-]?id|password|token|sk_live|pk_live' \
  client/screenshots/db.ts client/screenshots/mockApi.ts
# ocorrências listadas abaixo

rg -n -i 'client[_-]?secret|api[_-]?key|bearer |item[_-]?id|password|token' \
  specs/002-baseline-inventory/baseline/visual/manifest.json
# nenhuma ocorrência
```

## Ocorrências revisadas

| Ocorrência | Natureza | Veredito |
| --- | --- | --- |
| `mockApi.ts:410` `XSRF-TOKEN` / `csrf-token` | Cookie CSRF fictício do mock | Não é segredo real; valor literal de teste |
| `mockApi.ts:441` `/auth/password` | Nome de rota | Não é credencial |
| `mockApi.ts:608` `invoiceItemId: 'item-open-3'` | ID sintético de item de fatura | Não é Item ID bancário |
| `mockApi.ts:659` `itemIdMasked: 'item…-002'` | Item ID mascarado | Sanitizado |
| `db.ts:896` `itemIdMasked: 'item…-001'` | Item ID mascarado | Sanitizado |

## Dados das fixtures

- Usuário: `alice.familia` (fictício).
- Datas fixas em outubro/2026.
- Valores, descrições e IDs são sintéticos e coerentes entre si.
- Nenhum `.env`, banco local, sessão real, token real, credencial Pluggy ou
  payload bancário é usado.
- Nenhuma imagem contém dado pessoal real.

## Conclusão

Não foram encontrados PII, credenciais, tokens, Item IDs integrais, payloads
bancários ou valores financeiros reais. As únicas ocorrências de “token/password”
são nomes de rota/cookie fictício do mock. SC-012 atendido para a baseline
visual.
