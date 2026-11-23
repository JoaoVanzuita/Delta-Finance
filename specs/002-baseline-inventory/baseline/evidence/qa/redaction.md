# Evidência QA — revisão de dados sensíveis

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: revisão estática — `observed`
**Referências**: SC-012; US5 AC1

## Escopo

- `qa-baseline.json`, `baseline-qa.md` e `evidence/qa/*.md`
- Resumos de logs de execução (os logs brutos permanecem em `/tmp/opencode/`)
- Nomes de testes, códigos de erro e contagens

## Varredura

```bash
rg -n -i --glob '!*.png' \
  'client[_-]?secret|api[_-]?key|bearer |password|token|secret-|sk_live|pk_live|cpf|cnpj|@[a-z0-9.-]+\.(com|br)' \
  specs/002-baseline-inventory/baseline
```

## Ocorrências revisadas

| Ocorrência | Natureza | Veredito |
| --- | --- | --- |
| `secret-scan` | Nome de job do CI | Não é segredo |
| `PasswordPolicyTest`, `PasswordResetIT`, `/auth/password` | Nomes de teste/rota | Não é credencial |
| `ApiKeyCache`, `PluggyAuthClient.getApiKey` | Nomes de classe/método | Não contém valor de chave |
| `token` (watchdog, CSRF, temas) | Termo técnico | Não contém token real |
| `itemId`/`item-open-3`/`item…-001` | Nome de campo/ID sintético | Sanitizado |
| Valores `80.00`, `0.00`, `250` | Valores sintéticos de teste/contagem | Não são dados financeiros reais |

## Conclusão

- Nenhum PII, segredo, credencial, token, Item ID integral, payload bancário ou
  valor financeiro real foi versionado.
- Os logs brutos de backend/frontend/E2E permanecem fora do Git
  (`/tmp/opencode/`) e não contêm dados reais.
- `client/screenshots-output/` é ignorado e usa apenas fixtures sintéticas.
- SC-012 atendido para o baseline de QA.
