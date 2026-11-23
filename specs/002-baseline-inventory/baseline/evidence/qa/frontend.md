# Evidência QA — frontend

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22T21:31:00-03:00`
**Classe**: execução — `observed`
**Referências**: FR-023, FR-029; SC-007, SC-009; US5 AC1

## Guarda de `schema.d.ts`

```bash
git diff --exit-code -- client/src/lib/api/schema.d.ts   # limpo antes
...
git diff --exit-code -- client/src/lib/api/schema.d.ts   # limpo depois
```

O arquivo estava limpo no snapshot e permaneceu limpo. Nenhum `git restore` foi
necessário.

## Comando

```bash
cd client
npm run verify
# typecheck → lint → test → build → openapi:check
```

## Resultado

| Etapa | Resultado |
| --- | --- |
| `tsc --noEmit` | PASS |
| `eslint .` | PASS |
| `vitest run` | 43 arquivos, **210 testes**, 210 passed |
| `tsc --noEmit && vite build` | PASS (dist gerado) |
| `openapi:lint` | PASS (`validated in 67ms`) |
| `openapi:types` | PASS (`schema.d.ts` regenerado) |
| `git diff --exit-code -- schema.d.ts` | PASS (sem diff) |

| Item | Valor |
| --- | --- |
| Exit code | `0` |
| Duração | 31 s |
| Arquivos de teste | 43 |
| Testes | 210 passed, 0 failed, 0 skipped |

Build de produção (resumo): `index-C7-6L_0c.js` 460,33 kB (gzip 142,48 kB);
chunks lazy por área; nenhum erro.

## Artefatos

- `client/dist/` (ignorado pelo Git)
- Log: `/tmp/opencode/frontend-verify.log` (fora do Git)

## Observações

- O `pretypecheck`/`prebuild` regeneram `schema.d.ts`; a igualdade foi conferida
  antes e depois.
- Nenhum teste foi criado ou alterado.
- O aviso de nova versão do Redocly (2.82.0) não afeta o resultado.
- Segunda execução (T080): 210/210 em 27 s; mesmas contagens. Detalhes em
  [`second-run.md`](./second-run.md).
