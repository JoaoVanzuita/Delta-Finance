# Evidência visual — arquivamento da matriz completa

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22T21:24:00-03:00`
**Classe**: execução — `observed`
**Referências**: FR-018, FR-019; SC-006

## Comando

```bash
mkdir -p /tmp/opencode
tar -czf "/tmp/opencode/delta-f00-screenshots-$(git rev-parse --short HEAD).tar.gz" \
  -C client screenshots-output
sha256sum /tmp/opencode/delta-f00-screenshots-a6eef76.tar.gz
```

## Resultado

| Campo | Valor |
| --- | --- |
| Arquivo | `/tmp/opencode/delta-f00-screenshots-a6eef76.tar.gz` |
| Tamanho | 24 MB |
| SHA-256 | `3a36dd8c51ad8f7f4e42835f151380d088eace4406462f4d48fe7692f7528013` |
| Conteúdo | 230 PNGs + `manifest.json` + `index.html` |
| Retenção | Arquivo local temporário; reproduzível por `cd client && npm run screenshots`; publicar como artefato de CI (7 dias) se necessário |

## Fallback

Se o arquivo local for perdido, a matriz é reproduzida exatamente pelo comando
documentado, no mesmo commit, com `client/package-lock.json` e Playwright 1.63.0.
O manifesto versionado em [`../../visual/manifest.json`](../../visual/manifest.json)
registra `sourceManifest.sha256` para conferência.

## Política

- A matriz completa **não** é versionada no Git (tamanho e ruído).
- Apenas a curadoria de 29 imagens entra em `baseline/visual/`.
- Nenhum dado real está no arquivo; ver `redaction.md`.
