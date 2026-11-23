# Validação — varredura de PII e segredos (pacote completo)

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: revisão estática — `observed`
**Referências**: SC-012; T069

## Comando

```bash
rg -n -i --glob '!*.png' \
  'client[_-]?secret|api[_-]?key|bearer |password|token|item[_-]?id|cpf|cnpj|sk_live|pk_live' \
  specs/002-baseline-inventory/baseline

rg -n -i --glob '!*.png' '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}' \
  specs/002-baseline-inventory/baseline
```

## Contagens e interpretação

| Padrão | Ocorrências | Natureza | Veredito |
| --- | --- | --- | --- |
| `client_secret`/`api_key`/`bearer` | 8 | Nomes de classe/campo e o próprio comando de varredura | Sem valor de segredo |
| `password`/`token`/`secret` | 60 | Nomes de teste, rota, cookie fictício, conceito de token de cancelamento | Sem credencial real |
| `item_id`/`item-` | 21 | Campos de modelo, testes, IDs sintéticos mascarados | Sem Item ID integral |
| `cpf`/`cnpj` | 2 | Apenas o texto do comando de varredura | Nenhum documento real |
| `R$ [0-9]` | 0 | — | Nenhum valor financeiro real |
| E-mail | 0 | — | Nenhum e-mail |

## Revisão manual

- `ApiKeyCache`, `PluggyAuthClient.getApiKey` são nomes de classes/métodos; não
  contêm chave.
- `XSRF-TOKEN`/`csrf-token` em `mockApi.ts` é valor fictício do mock.
- `item…-001`/`item…-002` são IDs mascarados nas fixtures.
- `item-open-3` é `invoiceItemId` sintético, não Item ID bancário.
- Valores como `80.00`/`0.00` são expectativas de teste, não dados reais.
- Nenhum `.env`, dump, log bruto, token, segredo ou payload bancário foi
  versionado.

## Artefatos de imagem

- 29 PNGs em `baseline/visual/` são capturas de fixtures sintéticas
  (`alice.familia`, outubro/2026).
- A matriz completa (230 PNGs) está fora do Git em
  `/tmp/opencode/delta-f00-screenshots-a6eef76.tar.gz`.
- Revisão visual dedicada em
  [`evidence/visual/redaction.md`](./visual/redaction.md).

## Conclusão

SC-012 atendido: nenhum PII, credencial, token, Item ID integral, payload
bancário ou valor financeiro real foi encontrado no pacote versionado.
