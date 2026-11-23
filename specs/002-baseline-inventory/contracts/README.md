# Contracts — Baseline Artefacts

**Feature**: [F00 — Baseline, Inventário e Guardrails](../spec.md)
**Date**: 2026-11-22

Estes contratos descrevem os artefatos internos de evidência da F00. Eles não
alteram nem substituem a API do Delta Finance; o contrato público continua em
`specs/001-finance/contracts/openapi.yaml`.

## Artefatos

| Contrato | Artefato esperado | Uso |
| --- | --- | --- |
| [inventory-entry.schema.json](./inventory-entry.schema.json) | `baseline/inventory.json` | Entradas de inventário com status, evidência e busca |
| [visual-baseline.schema.json](./visual-baseline.schema.json) | `baseline/visual/manifest.json` | Manifesto da baseline visual, capturas e problemas |
| [qa-baseline.schema.json](./qa-baseline.schema.json) | `baseline/qa-baseline.json` | Execuções, workflows de CI, falhas e bloqueios |

Os relatórios narrativos (`baseline-feature-inventory.md`,
`baseline-flows.md`, `baseline-invariants.md`, `baseline-visual.md`,
`baseline-qa.md`, `baseline-guardrails.md`) seguem os campos definidos em
[data-model.md](../data-model.md). Os JSONs são a representação legível por
máquina dos mesmos fatos; não devem divergir do relatório.

## Regras Comuns

- `schemaVersion` inicia em `1` e só muda com decisão registrada.
- IDs são estáveis e únicos dentro do pacote.
- Todo artefato registra `commit`, data e ambiente quando aplicável.
- `not_found` exige `searchLog` com termos, superfícies e evidência negativa.
- `uncertain` exige pergunta aberta e próximo passo.
- `partial` exige lacuna explícita.
- Evidência de execução exige commit.
- Nenhum campo pode conter PII, segredo, token, Item ID integral, payload
  bancário, descrição financeira real ou valor sensível.
- Imagens e arquivos arquivados devem ter SHA-256.
- A matriz completa de screenshots e os relatórios brutos não são versionados;
  apenas o manifesto, a curadoria e os checksums entram no pacote.

## Validação

Os schemas usam JSON Schema 2020-12. A validação pode ser feita com qualquer
validador compatível disponível no ambiente, por exemplo:

```bash
python3 -m jsonschema -i baseline/inventory.json contracts/inventory-entry.schema.json
python3 -m jsonschema -i baseline/visual/manifest.json contracts/visual-baseline.schema.json
python3 -m jsonschema -i baseline/qa-baseline.json contracts/qa-baseline.schema.json
```

Se o validador não estiver disponível, a F00 deve registrar a limitação e fazer
a validação estrutural manual, sem instalar dependência nova. A ausência de
validador não autoriza pular a checagem de campos obrigatórios, datas, IDs e
hashes.

## Fora do Escopo

- Alterar o OpenAPI público ou os tipos gerados do frontend.
- Criar endpoints, tabelas, migrations ou testes de produto.
- Versionar relatórios brutos, logs, dumps, `.env`, chaves ou screenshots com
  dados reais.
