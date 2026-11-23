# Evidência visual — execução do harness

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22T21:20:16-03:00` (início) — `2026-11-22T21:24:14-03:00` (manifesto)
**Classe**: execução — `observed`
**Referências**: FR-017, FR-018; US4 AC1

## Comando

```bash
cd client
npm run screenshots
# playwright test -c playwright.screenshots.config.ts
```

## Ambiente

| Campo | Valor |
| --- | --- |
| SO | Linux 7.2.9-1-cachyos amd64 |
| Browser | Chromium (Desktop Chrome), Playwright 1.63.0 |
| Locale / fuso | `pt-BR` / `America/Sao_Paulo` |
| Workers | 1 (sequencial) |
| Web server | `npm run build && npm run preview` em `http://127.0.0.1:4173` |
| Dados | `screenshots/db.ts` + `mockApi.ts` (sintéticos) |
| Duração | 238 s (4,0 min) |
| Exit code | `0` |
| Resultado | **230 passed, 0 failed** |

## Saída

| Item | Valor |
| --- | --- |
| Diretório | `client/screenshots-output/` |
| PNGs | 230 |
| Tamanho | 26 MB |
| Manifesto | `client/screenshots-output/manifest.json` |
| SHA-256 do manifesto | `b881b7e88347ec0a23be01d24270b86be9543ec5004459e3f40cf101fb5e0d43` |
| Galeria | `client/screenshots-output/index.html` |

`run` no manifesto:

```json
{"planned":230,"generated":230,"filtered":false,
 "viewports":["desktop","desktop-wide","tablet","mobile-sm","mobile"],
 "themes":["light","dark"]}
```

## Observações

- `client/src/lib/api/schema.d.ts` permaneceu limpo após o `prebuild`
  (`git diff --exit-code` passou).
- Nenhum dado real, rede externa ou banco local foi usado.
- Nenhuma rota ficou sem captura; as exceções são de variante escura, não de
  captura.
- Log completo: `/tmp/opencode/screenshots.log` (fora do Git).
- Segunda execução (T080): 230/230 em 238 s; 229/230 PNGs idênticos. Somente
  `02-login-submitting.png` variou por frame de animação (`RISK-013`). A saída da
  primeira execução foi restaurada para preservar o `sourceManifest`; detalhes em
  [`../qa/second-run.md`](../qa/second-run.md).
