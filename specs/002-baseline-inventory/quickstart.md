# Quickstart — F00 Baseline, Inventário e Guardrails

**Date**: 2026-11-22
**Feature**: [spec.md](./spec.md)
**Plan**: [plan.md](./plan.md)

Este roteiro valida a execução da F00 e permite reproduzir o pacote de baseline
sem alterar código de produto. Ele não substitui [data-model.md](./data-model.md)
nem os contratos em [contracts/](./contracts/README.md).

Salvo indicação, os comandos partem da raiz do repositório. Caminhos
`baseline/...` são relativos a `specs/002-baseline-inventory/`.

## Pré-requisitos

- Repositório no commit registrado para a baseline; branch de trabalho
  `chore/roadmap-f00-baseline`.
- Java 25, Maven wrapper, Node.js 24, npm, Docker e Playwright/Chromium.
- Acesso ao repositório e, se necessário, ao histórico de CI no GitHub Actions.
- Nenhum dado bancário real, `.env` de produção, key ring ou credencial é
  necessário. As fixtures são sintéticas.

## 1. Registrar o snapshot

```bash
git rev-parse HEAD
git branch --show-current
git status --porcelain
date -Iseconds

java -version
server/mvnw -v
node --version
npm --version
docker --version
docker info --format '{{.ServerVersion}}'
(cd client && npx playwright --version)
```

Registrar o resultado em `baseline/README.md`. Se a árvore estiver suja,
registrar quais arquivos não fazem parte do commit e se eles afetam a evidência.

## 2. Preparar o pacote

```bash
mkdir -p specs/002-baseline-inventory/baseline/{visual,evidence}
```

Não criar schema, migration, endpoint ou alteração de produto. O pacote é
documental.

## 3. Inventário estático

Ler, no mínimo:

- `server/src/main/java/com/deltafinance`;
- `server/src/test/java/com/deltafinance`;
- `server/src/main/resources/db/migration`;
- `client/src`, `client/e2e` e `client/screenshots`;
- `specs/001-finance`, `specs/001-finance/contracts/openapi.yaml`;
- `.github/workflows`, `docs/` e arquivos de configuração.

Registrar módulos, entidades, controllers/endpoints, serviços, regras, migrations,
eventos/listeners, testes, rotas, componentes, chamadas de API e workflows.
Classificar cada entrada com a taxonomia da [spec](./spec.md) e preencher
`baseline/inventory.json`.

### Busca por orçamento, recorrência e forecasting

Executar buscas com sinônimos em português e inglês, por exemplo:

```bash
rg -n -i --glob '!client/node_modules/**' --glob '!server/target/**' \
  'or[cç]amento|budget|recorr[êe]ncia|recurring|recorrente|lan[cç]amento programado|scheduled|compromisso|commitment|forecast|forecasting|proje[cç][ãa]o|projection' \
  server client specs docs .github
```

Registrar termos, caminhos, ocorrências e conclusão em `SearchLog`. A ausência de
um módulo com o nome esperado não é evidência de ausência. Distinguir jobs de
sincronização, snapshots e retenção de uma feature de orçamento/recorrência.

## 4. Baseline de QA

Executar e registrar cada comando com `cwd`, ambiente, duração, resultado e
limitações:

```bash
( cd server && ./mvnw verify )
( cd client && npm run verify )
( cd client && npm run format:check )
( cd client && npm run test:e2e )
( cd client && npm run openapi:check )
./deploy/scripts/check-version.sh
docker compose config --quiet
cp deploy/release/.env.example .env.release
docker compose --env-file .env.release -f compose.release.yaml config --quiet
```

- Relatórios brutos ficam em `server/target/`, `client/playwright-report/` e
  `client/test-results/`; eles não são versionados.
- Resumir contagens, falhas, testes ignorados e bloqueios em
  `baseline-qa.md` e `baseline/qa-baseline.json`.
- Verificações que dependem de CI/GitHub Actions devem ser marcadas como
  `source: ci`; se o histórico não estiver disponível, registrar
  `evidence: not_available`.
- Não corrigir falhas preexistentes. Registrá-las em `knownFailures`.

## 5. Baseline visual

```bash
cd client
npm run screenshots
```

O harness usa build + preview local, fixtures de `client/screenshots/db.ts` e o
mock de `client/screenshots/mockApi.ts`. A saída fica em
`client/screenshots-output/` com `manifest.json`, `index.html` e PNGs.

Validar o manifesto:

```bash
jq '.run, (.entries | length)' client/screenshots-output/manifest.json
jq -r '.entries[].file' client/screenshots-output/manifest.json
```

- Confirmar `run.generated` e a matriz planejada.
- Registrar `manifest.json` sanitizado como `baseline/visual/manifest.json`,
  com commit, ambiente, comando de reprodução por captura, SHA-256 do manifesto
  original e hashes das imagens curadas.
- Copiar para `baseline/visual/` apenas o conjunto curado por família de fluxo
  central, em desktop claro, mobile claro e desktop escuro quando disponível,
  além de qualquer imagem que comprove um problema registrado.
- Arquivar a matriz completa fora do Git (ZIP ou artefato de CI) e registrar
  local, hash e retenção. Não versionar a matriz completa.
- Se uma rota principal não tiver variante escura no harness, registrar a
  exceção em `baseline/visual/manifest.json`; não alterar o harness nem a UI.
- Revisar cada captura e registrar problemas em `baseline-visual.md` com ID,
  rota, viewport, tema, estado, severidade, evidência e `fixStatus: not_applied`.

## 6. Fluxos e invariantes

Documentar `SYNC_CONNECTION`, `RECONCILE` e `RECALCULATE_INVOICE` com os campos
de [data-model.md](./data-model.md). Confirmar o caminho real de recálculo de
fatura; se `RECALCULATE_INVOICE` não tiver enfileiramento/handler dedicado,
registrar a evidência e marcar o fluxo nominal como `uncertain` ou `not_found`.

Mapear as invariantes do roadmap e da especificação base para código, testes,
risco e ponto de extensão em `baseline-invariants.md`. Não alterar regras.

## 7. ADRs e guardrails

Criar ADR somente se houver decisão que bloqueie a reprodutibilidade ou uma fase
futura. Se nenhum ADR for necessário, registrar a justificativa em
`baseline-guardrails.md`. Consolidar as restrições para F01–F09 e os blockers
reutilizáveis.

## 8. Validação final

```bash
python3 -m json.tool specs/002-baseline-inventory/baseline/inventory.json >/dev/null
python3 -m json.tool specs/002-baseline-inventory/baseline/visual/manifest.json >/dev/null
python3 -m json.tool specs/002-baseline-inventory/baseline/qa-baseline.json >/dev/null

cd specs/002-baseline-inventory/baseline && find . -type f ! -name checksums.sha256 -print0 \
  | sort -z | xargs -0 sha256sum > evidence/checksums.sha256
cd -
```

- Validar os JSONs contra os schemas de `contracts/` se houver validador
  disponível; caso contrário, fazer checagem estrutural manual e registrar a
  limitação.
- Conferir links relativos, IDs estáveis, campos obrigatórios, datas ISO e
  hashes.
- Procurar dados sensíveis nos artefatos versionados:
  `rg -n -i 'client[_-]?secret|api[_-]?key|bearer |item[_-]?id|password|token' specs/002-baseline-inventory/baseline`
  e revisar manualmente cada ocorrência.
- Conferir que `git status --short` mostra apenas documentação, evidência e ADRs
  necessários; nenhum código, migration, OpenAPI, UI ou deployment.
- Revalidar `checklists/requirements.md` (16/16) e o Definition of Done do
  [plan.md](./plan.md).

## Cenários de Validação

1. **Inventário reproduzível**: um revisor escolhe cinco entradas e encontra o
   arquivo/teste/rota citado; entradas `not_found`/`uncertain` têm busca ou
   pergunta aberta.
2. **Fluxos rastreáveis**: os três fluxos têm gatilho, estados, retry, falhas,
   testes e extensões; o caminho real de `RECALCULATE_INVOICE` está explícito.
3. **QA reproduzível**: os comandos registrados podem ser repetidos no mesmo
   ambiente, ou o bloqueio está documentado.
4. **Visual reproduzível**: `npm run screenshots` gera a matriz; o manifesto
   confere com as capturas e com os hashes; dados são sintéticos.
5. **Sem alteração de produto**: o diff não contém código, schema, contrato ou
   deployment.
6. **Sem vazamento**: nenhuma captura, fixture, log ou artefato contém PII,
   segredo, token, Item ID integral ou valor financeiro real.

## Resultado Esperado

- `specs/002-baseline-inventory/baseline/README.md` e relatórios de inventário,
  fluxos, invariantes, visual, QA e guardrails.
- `specs/002-baseline-inventory/baseline/inventory.json`,
  `specs/002-baseline-inventory/baseline/qa-baseline.json` e
  `specs/002-baseline-inventory/baseline/visual/manifest.json` válidos.
- Imagens curadas com hashes e matriz completa arquivada/reproduzível.
- `specs/002-baseline-inventory/baseline/evidence/checksums.sha256` atualizado.
- Nenhuma alteração de produto.
- Baseline pronta para ser citada por F01–F09.
