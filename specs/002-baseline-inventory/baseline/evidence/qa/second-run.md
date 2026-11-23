# Evidência QA — segunda execução (SC-007)

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22T22:20:36-03:00` (início) — `2026-11-22T22:26:50-03:00` (fim)
**Classe**: execução — `observed`
**Referências**: SC-007; US5 AC1; T080

## Comandos

```bash
cd client
npm run verify
npm run test:e2e
npm run screenshots
```

`client/src/lib/api/schema.d.ts` foi conferido com `git diff --exit-code` antes
e depois: limpo nas duas checagens.

## Resultados comparados

| Gate | Primeira execução | Segunda execução | Diferença |
| --- | --- | --- | --- |
| `npm run verify` | exit 0; 210/210; 31 s | exit 0; 210/210; 27 s | 4 s mais rápido (cache quente); mesmas contagens |
| `npm run test:e2e` | exit 0; 91/91; 71 s | exit 0; 91/91; 67 s | 4 s mais rápido; mesmas contagens |
| `npm run screenshots` | exit 0; 230/230; 238 s | exit 0; 230/230; 238 s | mesma duração; 229/230 PNGs idênticos |
| `openapi:check` | sem diff | sem diff | contrato e `schema.d.ts` estáveis |
| `format:check` | exit 0 | não repetido | comando sem escrita |

## Diferença visual observada

| Item | Primeira execução | Segunda execução |
| --- | --- | --- |
| `screenshots-output/02-login-submitting.png` SHA-256 | `462aa637d23c165a8af27bbd5968ff7802dbcf6f4c55af668dc4c9a30e768857` | `f642a29babf39762ed3f1e7b3bfdeb2454b3f597b623687a9f3eb73acef48299` |
| Manifesto original SHA-256 | `b881b7e88347ec0a23be01d24270b86be9543ec5004459e3f40cf101fb5e0d43` | `9e87451b4377275b46d91654d6c515357a099510ed15a6e886f2c9f97fa74da3` |

O manifesto da segunda execução tem as mesmas 230 entradas, o mesmo `run`
(230 planejadas/230 geradas, sem filtro) e o mesmo `dataSource`; apenas
`generatedAt` muda. Dos 230 PNGs, **229 são byte-idênticos**; somente
`02-login-submitting.png` difere, compatível com o frame do spinner no estado de
envio do login, que depende do instante da captura. Não há diferença de dados ou
de layout.

Após a comparação, a saída da primeira execução foi restaurada em
`client/screenshots-output/` (manifesto `b881b7e8…` e PNG `462aa637…`), para que
`baseline/visual/manifest.json` continue apontando para o `sourceManifest`
registrado. A imagem da segunda execução e seu manifesto ficam em
`/tmp/opencode/second-run/` (fora do Git).

## Conclusão

Os gates de frontend, E2E e screenshots são reproduzíveis em contagens e
resultados. A única diferença é um frame de animação em uma captura de estado,
registrada como `RISK-013` e limitação de determinismo visual; nenhuma correção
de produto foi aplicada na F00.
