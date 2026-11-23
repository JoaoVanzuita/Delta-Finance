# Inventário — backend `auth`, `security`, `shared`

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (leitura de código/testes) — `observed`
**Referências**: FR-003, FR-004, FR-009; US1 AC1

## `auth`

| Item | Caminho / tipo | Observação |
| --- | --- | --- |
| Entidade | `auth/domain/AppUser.java` (`@Entity`) | Usuário, status, hash de senha |
| Repositório | `auth/domain/AppUserRepository.java` | Busca por username normalizado |
| Controller | `auth/api/AuthController.java` | 6 operações: CSRF, register, login, logout, me, password |
| Serviço | `auth/application/AuthService.java` | Cadastro, login, logout, troca de senha |
| Serviço | `auth/application/LoginAttemptService.java` | 5 falhas/15 min por usuário+IP (HMAC) |
| Serviço | `auth/application/RegistrationRateLimiter.java` | Rate limit por IP |
| Domínio | `auth/domain/PasswordPolicy.java` | 12–128 code points, lista de senhas comuns |
| Domínio | `auth/domain/CommonPasswordList.java` | Lista local versionada |
| Auditoria | `auth/application/AuthAuditService.java` | Eventos de autenticação |
| Reset assistido | `auth/application/AssistedPasswordResetService.java` + `AssistedPasswordResetRunner.java` | Fluxo CLI fora do HTTP |
| Config | `auth/config/{AuthConfig,PasswordConfig,LoginProtectionProperties}.java` | Argon2id, proteção de login |
| DTOs | `auth/api/{LoginRequest,RegisterRequest,UserResponse,PasswordChangeRequest,ValidationMessages}.java` | Contrato de entrada/saída |

Testes específicos:

- `server/src/test/java/com/deltafinance/unit/auth/PasswordPolicyTest.java`
- `server/src/test/java/com/deltafinance/unit/auth/RegistrationRateLimiterTest.java`
- `server/src/test/java/com/deltafinance/integration/AuthSessionIT.java`
- `server/src/test/java/com/deltafinance/integration/PasswordResetIT.java`
- `server/src/test/java/com/deltafinance/integration/PasswordResetNonWebIT.java`
- `server/src/test/java/com/deltafinance/integration/RegistrationRateLimitIT.java`
- `server/src/test/java/com/deltafinance/api/AuthApiTest.java`

Status: `implemented`. Eventos: auditoria via `AuditService` (sem `@EventListener`
no módulo `auth`). Queries: `AppUserRepository` filtrado por username.

## `security`

| Item | Caminho | Observação |
| --- | --- | --- |
| Config | `security/SecurityConfig.java` | Sessão, CSRF, rotas públicas, headers |
| Filtro de idempotência | `security/IdempotencyFilter.java` | `Idempotency-Key` em mutações |
| Timeout absoluto | `security/AbsoluteSessionTimeoutFilter.java` | 12 h absolutas |
| Cookie CSRF | `security/CsrfCookieFilter.java` | Cookie legível pelo SPA |
| Sessão | `security/{SessionCookieConfig,SessionProperties,SessionAttributes}.java` | `__Host-delta_session` / `delta_session` |
| Principal | `security/{AuthenticatedUser,UserPrincipal}.java` | Usuário autenticado |
| Erros | `security/{JsonAuthenticationEntryPoint,JsonAccessDeniedHandler,ProblemHttpWriter}.java` | Problem JSON |
| IP | `security/ClientAddressResolver.java` | Resolve IP real com proxy confiável |

Testes específicos:

- `server/src/test/java/com/deltafinance/security/IdempotencyFilterTest.java`
- `server/src/test/java/com/deltafinance/unit/security/ClientAddressResolverTest.java`
- `server/src/test/java/com/deltafinance/integration/IdempotencyIT.java`
- `server/src/test/java/com/deltafinance/integration/SecurityHeadersIT.java`
- `server/src/test/java/com/deltafinance/integration/LanHttpSecurityIT.java`
- `server/src/test/java/com/deltafinance/integration/SecretHandlingIT.java`

Status: `implemented`. Não há entidade nem controller próprios.

## `shared`

| Item | Caminho | Observação |
| --- | --- | --- |
| Criptografia | `shared/crypto/{CryptoService,KeyRing,EncryptedValueReader,IndexHmacService,CryptoContext,CryptoProperties}.java` | AES-GCM + HMAC de índice |
| Rotação de chave | `shared/crypto/{KeyRotationJob,KeyRotationRunner}.java` | Rotação agendada/CLI |
| Auditoria | `shared/audit/{AuditService,AuditEventType}.java` | Eventos auditáveis |
| Erros | `shared/errors/*.java` | `ApiException`, Problem Details, handlers |
| Dinheiro | `shared/money/{Money,MoneyJsonModule}.java` | BigDecimal escalado, JSON |
| Paginação | `shared/pagination/{CursorPage,PageRequest}.java` | Cursor estável |
| Persistência | `shared/persistence/BaseEntity.java` | Base de entidades |
| Recálculo | `shared/recalculation/RecalculationBatch.java` | Lote por cartão em importação |
| Sync | `shared/sync/{SyncCancellationRegistry,SyncCancelledException}.java` | Cancelamento/timeout |
| Tempo | `shared/time/{Clock,SystemClock}.java` | Relógio injetável |
| Config | `shared/config/{CryptoConfig,ObservabilityConfig,SharedConfig}.java` | Wiring |
| Logging | `shared/logging/SensitiveDataMasker.java` | Mascaramento de PII |
| Filtro | `shared/errors/RequestIdFilter.java` | Correlação de requisição |

Testes específicos:

- `server/src/test/java/com/deltafinance/unit/crypto/CryptoServiceTest.java`
- `server/src/test/java/com/deltafinance/unit/crypto/EncryptedValueReaderTest.java`
- `server/src/test/java/com/deltafinance/unit/crypto/IndexHmacServiceTest.java`
- `server/src/test/java/com/deltafinance/unit/money/MoneyTest.java`
- `server/src/test/java/com/deltafinance/unit/money/MoneyJsonModuleTest.java`
- `server/src/test/java/com/deltafinance/unit/recalculation/RecalculationBatchTest.java`
- `server/src/test/java/com/deltafinance/integration/KeyRotationIT.java`
- `server/src/test/java/com/deltafinance/integration/BackupRestoreIT.java`
- `server/src/test/java/com/deltafinance/architecture/ModuleBoundaryTest.java` (fronteiras)

Status: `implemented`. Migrations relacionadas: `V001` (`audit_event`,
`idempotency_key`), sem migration própria para `shared`.

## Eventos e listeners observados

- `shared` publica/consome eventos via `AuditService` e `SyncCancellationRegistry`
  (registro em memória, não Spring Events).
- Listeners de domínio ficam nos módulos consumidores (`invoices`, `connections`);
  ver inventários correspondentes.

## Lacunas e observações

- `security` não tem teste de integração dedicado a CSRF além de
  `SecurityHeadersIT`/`LanHttpSecurityIT`.
- `shared` não tem entidade; a evidência de persistência vem das migrations
  `V001` (`audit_event`, `idempotency_key`).
