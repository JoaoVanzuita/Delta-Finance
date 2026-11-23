# Evidência QA — backend

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22T21:26:23-03:00` (início) — `2026-11-22T21:30:38-03:00` (fim)
**Classe**: execução — `observed`
**Referências**: FR-022; SC-007; US5 AC1

## Comando

```bash
cd server
./mvnw -B --no-transfer-progress verify
```

## Ambiente

Java Temurin 25.0.4.1; Maven 3.9.16; Docker 29.9.2; PostgreSQL 18.6
(Testcontainers); TZ do runner não fixado (ambiente local `America/Sao_Paulo`).

## Resultado

| Item | Valor |
| --- | --- |
| Exit code | `1` |
| Duração | 255 s (4m15s) |
| Surefire (unit/api/security/arch) | 105 testes, 0 falhas, 0 erros, 0 skip |
| Failsafe (integração) | 250 testes, **3 falhas**, 0 erros, 0 skip |
| Total executado | 355 testes |
| Build | `BUILD FAILURE` por falha de teste no failsafe |

## Falhas observadas

| Teste | Esperado | Obtido | Observação |
| --- | --- | --- | --- |
| `InvoiceIT.estornoAutomaticoViraEspelhoSemEfeitoDeRelatorio:218` | total `80.00` | `0.00` | Teste usa datas fixas de outubro/2026; execução em 22/11/2026 |
| `InvoiceIT.transacaoPendenteSuspendeEEspelhoEReativaAoTornarEfetiva:617` | 1 item de fatura | lista vazia | Mesma classe/time-sensitivity |
| `InvoiceIT.remocaoNaOrigemSuspendeEspelhoAteReativacao:699` | `SOURCE_REMOVED` | `POSTED` | Mesma classe/time-sensitivity |

Reexecução isolada:

```bash
./mvnw -B -Dit.test=InvoiceIT failsafe:integration-test failsafe:verify
# Tests run: 29, Failures: 3  (exit 1, 36 s)
```

As três falhas são **reproduzíveis** e **preexistentes**: a F00 não alterou
`server/` (`git diff --name-only -- server/` vazio). Elas não foram corrigidas
(FR-026).

## Componentes verificados

| Componente | Resultado |
| --- | --- |
| Build/compilação | OK (jar gerado) |
| Testes unitários/surefire | 105/105 |
| Testes de integração/failsafe | 247/250 |
| ArchUnit (`ModuleBoundaryTest`) | 8/8 |
| `MigrationIT` | 6/6 |
| Testcontainers/PostgreSQL | OK |
| Spotless | PASS (execução separada) |
| Checkstyle | PASS (execução separada) |
| SpotBugs | PASS — `BugInstance size is 0` (execução separada) |
| JaCoCo | 81,4% linhas; 64,0% branches (relatório gerado após a execução) |

## Cobertura JaCoCo (execução atual)

| Métrica | Coberto/Total | % |
| --- | --- | --- |
| Instruções | 54 800 / 66 751 | 82,1% |
| Branches | 3 474 / 5 425 | 64,0% |
| Linhas | 11 742 / 14 428 | 81,4% |
| Complexidade | 3 211 / 5 153 | 62,3% |
| Métodos | 2 105 / 2 424 | 86,8% |
| Classes | 458 / 485 | 94,4% |

Comando: `./mvnw -B jacoco:report` (2 s).

## Artefatos

- `server/target/surefire-reports/`
- `server/target/failsafe-reports/`
- `server/target/site/jacoco/`
- Logs: `/tmp/opencode/backend-verify.log`, `/tmp/opencode/invoiceit-rerun.log`,
  `/tmp/opencode/static-analysis.log`, `/tmp/opencode/jacoco-report.log` (fora do Git)

## Limitações

- `verify` para no failsafe:verify; Spotless/Checkstyle/SpotBugs foram executados
  separadamente e passaram.
- A falha é de teste, não de compilação; nenhuma correção foi aplicada.
- O relatório JaCoCo não é gerado automaticamente quando o `verify` falha.
