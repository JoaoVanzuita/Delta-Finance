# Segurança e Privacidade

## Connect Token

O Connect Token não faz parte do MVP. O sistema não deve solicitar, chamar
`/connect_token` nem persistir esse token no perfil pessoal. O fluxo pessoal usa
apenas Client ID, Client Secret e itemIds fornecidos pelo usuário, com API Key
temporária obtida no servidor por `POST /auth`.

## Limites da proteção

Campos financeiros sensíveis são protegidos com criptografia autenticada e
chaves externas ao PostgreSQL e à imagem Docker. Um dump isolado do banco, sem
as chaves, não deve revelar os campos protegidos; isso não equivale a proteção
contra um administrador que controle simultaneamente o backend e as chaves.

Detalhes de classificação de campos, rotação, backup e recuperação estão em
`specs/001-finance/data-model.md` e
`specs/001-finance/research.md`.

## Modelo de ameaça e fronteiras

- O isolamento entre usuários é lógico e verificado no servidor: `user_id` vem
  sempre da sessão autenticada, nunca do payload, da URL ou de um filtro.
- O backend descriptografa dados para sincronizar e calcular relatórios. A
  promessa é proteger contra vazamento do banco/dump sem as chaves, não contra um
  administrador que controle simultaneamente o backend e o key ring.
- Não há conhecimento zero nem criptografia ponta a ponta no navegador.
- Nenhum dado de outro usuário é retornado, mesmo com IDs manipulados
  (coberto por testes com dois usuários e duas integrações independentes).

## Autenticação e sessão

- Senhas armazenadas apenas como Argon2id (m=19 MiB, t=2, p=1, salt 16 B, hash
  32 B), calibrado para 100–250 ms no hardware de referência.
- Política: 12–128 caracteres, sem composição obrigatória; rejeita a senha igual
  ou contendo o nome de usuário normalizado e senhas da lista local versionada
  de 10.000+ entradas comuns, sem chamada externa.
- Sessão: cookie `HttpOnly`, `SameSite=Lax`, 30 minutos de inatividade e 12
  horas absolutas. Na release TLS, usa `__Host-delta_session` com `Secure`; no
  modo de compatibilidade `lan-http`, usa `delta_session` sem `Secure`.
  CSRF por cookie + header; logout invalida a sessão no servidor. O cliente
  também expira a sessão localmente nesses prazos, revalida ao voltar o foco e
  limpa todo o cache financeiro em 401, logout, timeout ou troca de usuário.
- Login limitado a 5 falhas por 15 minutos por usuário+IP, com bloqueio de 15
  minutos persistido a partir da falha que atingiu o limite e contador zerado em
  sucesso. O fim do bloqueio sobrevive a reinícios e não depende da janela
  deslizante.
- Cadastro limitado a 5 tentativas por hora por IP, em memória, antes do custo de
  Argon2id. Reiniciar a aplicação zera a janela; a limitação de instância única
  está registrada em `docs/operations.md`.
- O IP desses limites é resolvido da direita para a esquerda em
  `X-Forwarded-For`, ignorando prefixos forjados pelo cliente. O padrão
  (`DELTA_TRUSTED_PROXY_HOPS=2`) cobre o Caddy de borda e o Caddy do client; o
  release LAN usa `1` porque só existe o Caddy do client; deploy sem proxy deve
  usar `0`. A borda também sobrescreve o cabeçalho.
- Troca de senha e confirmação de exclusão reutilizam o mesmo limitador de
  usuário+IP para validar a senha atual; após 5 falhas retornam `429` com
  `Retry-After`. Uma sessão sequestrada não pode testar senhas sem limite.
- Mensagens de erro de autenticação são genéricas e não revelam se o usuário
  existe.

## Segredos e criptografia

- Client ID/Secret da Pluggy são cifrados com AES-256-GCM; o Client Secret é
  write-only (nunca retorna à interface).
- A API Key da Pluggy é temporária (2 h), obtida por `POST /auth` no servidor,
  mantida em cache por integração (TTL 110 min) e nunca devolvida ao navegador,
  registrada em log ou persistida por padrão.
- O key ring fica fora do banco e da imagem, versionado e com rotação
  documentada. O texto cifrado carrega a versão da chave.
- Fixtures, exemplos, Compose e CI não contêm segredos reais.

## Logs, erros e auditoria

- Logs JSON estruturados e sanitizados: sem bodies, sem valores financeiros, sem
  descrições, sem termos de busca, sem merchant, sem HMAC/tokens de índice, sem
  Client Secret, sem API Key.
- Erros usam `ProblemDetail` (RFC 9457) com código estável; respostas brutas do
  provedor não são repassadas ao cliente.
- `audit_event` registra eventos de autenticação, senha, exportação, desconexão,
  exclusão e sincronização sem conteúdo financeiro desnecessário. Acesso negado
  (`AUTHORIZATION_DENIED`) e CSRF inválido (`CSRF_REJECTED`) registram método e
  caminho sanitizado, com `user_id` nulo quando o usuário não é conhecido.
- `Idempotency-Key` (8–128 caracteres) evita duplicação das escritas financeiras
  críticas por 24 h: lançamentos (`POST`, `PATCH` e `DELETE` de transações),
  itens de fatura (`POST`, `PATCH` e `DELETE`) e pagamentos de fatura (`POST`).
  Respostas 2xx e 4xx são cifradas em `idempotency_key` e reproduzidas para o
  mesmo usuário/chave/corpo; corpo divergente ou requisição concorrente retorna
  `409`. Respostas 5xx liberam a reserva para um novo retry. Demais mutações
  ignoram o cabeçalho; login, registro e CSRF ficam fora do filtro.
- Webhooks foram removidos em 2026-10-25 (S-04); não há token/segredo de webhook
  ativo.

## Exportação de dados

- `GET /api/v1/me/export` gera, em streaming, um ZIP com JSON Lines e CSV por
  conjunto de dados ativo do titular: perfil, contas, cartões, posições de
  investimento manuais e importadas, movimentações de investimento, proventos
  manuais, cobertura de investimentos por conexão, ativos/passivos manuais, snapshots patrimoniais e seus itens, metas,
  alocações e histórico de metas, categorias, transações, faturas, itens, pagamentos, Bills
  oficiais e pagamentos oficiais, correções, reconciliações, integrações (somente
  metadados), conexões (sem itemId/HMAC), execuções de sincronização, jobs e
  auditoria sanitizada.
- O arquivo `manifest.json` documenta formato (`delta-finance-export`, versão 1),
  data, fuso `America/Sao_Paulo`, moeda `BRL`, total de registros e contagem por
  arquivo. Os nomes `*.jsonl` e `*.csv` são estáveis para uso portátil.
- Datasets de recursos removidos (webhooks) não são gerados. Os snapshots
  patrimoniais existem desde `V011__wealth_snapshots.sql` e são exportados em
  `wealth_snapshots`/`wealth_snapshot_items`. O histórico de metas permanece no
  dataset `goal_progress_snapshots`.
- Valores financeiros, descrições, apelidos e nomes de categoria são decifrados
  para o titular. Nunca são exportados: Client Secret, Client ID, API Key,
  `password_hash`, tokens, chaves, HMACs e itens externos brutos.
- Cada exportação registra `audit_event` do tipo `EXPORT_REQUESTED` com formato e
  versão, sem valores, descrições ou segredos. A consulta é sempre escopada por
  `user_id` da sessão; não há parâmetro para escolher outro titular.

## Retenção e exclusão

| Dado                                       | Prazo/regra                                                                         |
| ------------------------------------------ | ----------------------------------------------------------------------------------- |
| `login_attempt`                            | 30 dias                                                                             |
| `sync_run`                                 | 90 dias                                                                             |
| `audit_event`                              | 1 ano                                                                               |
| `idempotency_key`                          | 24 h após `expires_at`                                                              |
| `wealth_snapshot` / `wealth_snapshot_item` | 60 meses (configurável); expurgo diário                                             |
| Backups criptografados                     | 30 dias                                                                             |
| Dados ativos após exclusão                 | removidos imediatamente                                                             |
| Tombstone de identidade                    | mantido em `app_user` com status `DELETED`; senha substituída por hash inutilizável |
| Eventos de auditoria da exclusão           | mantidos por 1 ano                                                                  |

O job diário `RetentionJob` executa o expurgo operacional. O
`WealthSnapshotRetentionJob` expurga snapshots fora da retenção e registra
apenas contadores sanitizados. A desconexão padrão remove credenciais, interrompe jobs e preserva
contas, transações e histórico; `deleteImportedData=true` apaga somente os dados
de origem importada, mantendo contas manuais, lançamentos nessas contas e categorias.

A exclusão de conta exige senha + a palavra `EXCLUIR`, revoga todas as sessões,
cancela jobs, apaga credenciais e todos os dados ativos (incluindo investimentos,
patrimônio e metas) e mantém o tombstone. Cópias de backup expiram em até 30
dias; o usuário é informado disso antes de confirmar.
Outros usuários da instalação não são afetados. O procedimento operacional está
em `docs/runbooks/deletion.md`.

## Cabeçalhos, cookies e CORS

- Na release, HTTPS obrigatório terminado pelo Caddy do `client`, com CA interna,
  HSTS por 1 ano e `includeSubDomains`. O HSTS exige HTTPS na porta `443`.
  No modo de compatibilidade `lan-http`, o acesso é HTTP restrito à LAN e o HSTS
  não é enviado; esse modo só é apropriado em rede confiável.
- CSP restritiva na SPA e na API (`default-src 'self'`, `frame-ancestors
'none'`, `object-src 'none'`), `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy` restritiva,
  `Permissions-Policy` sem câmera/microfone/geolocalização/pagamento,
  `Cross-Origin-Opener-Policy` e `Cross-Origin-Resource-Policy` same-origin.
- CORS desabilitado no backend: a SPA é servida na mesma origem pelo Caddy. Não
  existe `Access-Control-Allow-Origin` para outra origem; desenvolvimento local
  usa proxy do Vite, não CORS.
- Cookie de sessão `__Host-delta_session` na release TLS ou `delta_session` em
  `lan-http` (`HttpOnly`, `SameSite=Lax`, path `/`; `Secure` apenas em TLS) e
  CSRF por cookie `XSRF-TOKEN` + header `X-XSRF-TOKEN`. Mutações sem token
  válido retornam `403`.
- Rate limits: login com 5 falhas/15 min por usuário+IP e bloqueio de 15 min
  persistido; cadastro com 5 tentativas/hora por IP em memória; chamadas à Pluggy
  usam o limitador do provedor (`RateLimit-Reset`/`Retry-After`); busca global com
  30 consultas/min/usuário, janela fixa de 60 s e `Retry-After`. Não há limite
  genérico para as demais rotas.
- Actuator exposto apenas na rede interna do Compose; Swagger desabilitado em
  produção.

## Classificação de campos pesquisáveis (FR-100)

O PostgreSQL não recebe texto claro dos campos financeiros sensíveis. A tabela
completa está em `specs/001-finance/data-model.md` e `research.md`; resumo:

| Classe                | Campos                                                                                                                                     | Pesquisa/índice                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Texto claro           | `user_id`, IDs locais, datas, tipo, status, moeda, origem, ciclo, timestamps                                                               | índices B-tree e filtros SQL                                            |
| HMAC                  | `username_hash`, `ip_hash`, `dedup_key`, `fingerprint`, hashes de IDs externos e de nome de categoria, `transaction_search_token.token_hmac` | igualdade/prefixo; não reversível; vazamento residual aceito            |
| Cifrado               | valores, saldos, descrições, apelidos, instituição, nomes de categoria, categoria bruta do provedor, nome/condição de regra, totais de fatura, juros, pagamentos, observações, Client ID/Secret | decifrado em memória no backend; sem `LIKE`, soma ou ordenação no banco; busca textual usa os tokens HMAC |
| Hash de senha         | `password_hash`                                                                                                                            | somente verificação Argon2id                                            |
| Metadado de auditoria | evento, resultado, código, contadores                                                                                                      | sanitizado, retenção de 1 ano                                           |

Consequências: a busca textual livre usa `transaction_search_token`, uma
projeção HMAC por usuário, versão de chave e token normalizado. Transações com
descrição válida sem tokens pesquisáveis usam um marcador HMAC interno para que
a cobertura conte a transação; o marcador não contém texto e nunca coincide com
um termo normalizado do usuário. O banco não recebe descrição, termo, merchant ou
valor em claro. O índice de igualdade e
prefixo revela igualdade, prefixos e frequência de tokens; esse vazamento
residual é **aceito explicitamente** (ADR-0010) e não há promessa de
conhecimento zero. Filtros por valor são aplicados após a decifragem, com teto de
varredura; relatórios percorrem candidatos filtrados por metadados. A promessa é
proteger o dump do banco sem o key ring, não contra um administrador que controle
backend e chaves.

## Dependências e verificação

- Versões fixadas, lockfiles commitados e builds reproduzíveis.
- Secret scanning (gitleaks), dependency scanning (Trivy `fs`) e container
  scanning (Trivy `image`) executam em `.github/workflows/security.yml`.
- OWASP ZAP baseline é executado por `deploy/scripts/zap-baseline.sh`; os
  relatórios ficam em `docs/security/zap/` e o resumo é registrado abaixo.
- Gate de cobertura: 80% de linhas no domínio e 100% dos caminhos críticos de
  autorização e dinheiro (`Money`, `AuthenticatedUser` e `OwnershipGuard`) em
  `server/pom.xml`.
- Testes de segurança de autenticação e sessão: `AuthSessionIT`, `IdempotencyIT`,
  `RegistrationRateLimitIT`, `PasswordResetIT`, `PasswordResetNonWebIT`,
  `SecurityHeadersIT`, `SessionExpiry.test.tsx` e `OwnershipGuardTest`.

### Resultado do ZAP baseline

Execução de 2026-10-24 contra a imagem local do cliente servida pelo Caddy
(`delta-finance-dev/client:zap`, porta local 4174), sem backend:

- **FAIL: 0**; 5 avisos (WARN): `style-src 'unsafe-inline'` exigido por estilos
  inline de gráficos/React, comentários de biblioteca no bundle, conteúdo
  dinâmico não cacheável, detecção de SPA e versão do próprio ZAP.
- Headers verificados: CSP, `X-Frame-Options`, `nosniff`, `Referrer-Policy`,
  `Permissions-Policy`, COOP, CORP e COEP.
- Os relatórios completos ficam em `docs/security/zap/` quando o scan é
  executado.

O `style-src 'unsafe-inline'` é uma decisão consciente para não quebrar os
gráficos; scripts continuam sem `unsafe-inline`/`unsafe-eval`. Rotas
autenticadas não fazem parte do baseline passivo e são cobertas por
`SecurityHeadersIT`, `IsolationIT` e `FinalIsolationIT`.

## Recuperação assistida de senha

Não há e-mail transacional. O operador executa
`deploy/scripts/reset-password.sh` apenas após verificar a identidade por canal
independente. O mecanismo exige `DELTA_OPERATOR_RESET_TOKEN` (propriedade
`delta.operator.reset.token`), gera senha temporária aleatória, revoga todas as
sessões por JDBC — inclusive no modo `web-application-type=none` —, limpa
bloqueios de login e grava `PASSWORD_RESET_ASSISTED` sem a senha. Procedimento e
walkthrough em `docs/runbooks/password-reset.md`.

## Reportar vulnerabilidades

Não abra issue pública com detalhes exploráveis. Contate o operador da
instalação por canal privado, informe versão/commit, impacto e passos de
reprodução, e não inclua dados reais de terceiros.

## F02 — Segredos, Item ID e metadados de exclusão

- **Client Secret write-only**: nunca é devolvido pela API, reidratado, gravado em
  `localStorage`/`sessionStorage`, colocado na URL ou em screenshots. O
  formulário limpa o valor após salvar/fechar e em sessão expirada.
- **Código da conexão (Item ID)**: é aceito apenas no corpo de `POST/PATCH
  /connections`; nunca em URL, storage, logs ou telemetria. Após salvo, aparece
  somente como `itemIdMasked`. `accountId` não é aceito como código.
- **Wizard**: a URL contém apenas `from`/`step`/`connected`; nenhum dado sensível.
- **Metadados de exclusão (`V021`)**: notas e nomes de categorias são recifrados
  com contexto `(user_id, connection_deletion_metadata, coluna, id)`; o
  fingerprint é HMAC e não é exportado. A tabela não é exposta nas APIs de
  conexão e é expurgada com a conta.
- **Isolamento**: toda leitura/ação é escopada por usuário; administração,
  qualidade e exclusão de outro titular respondem 404 sem revelar existência.
- **Erros**: mensagens principais não expõem nome de endpoint, header, payload,
  stack, Item ID ou segredo.

## F04 — Busca cega, categorização e privacidade

- **Classe HMAC, não AES**: `transaction_search_token.token_hmac` é
  HMAC-SHA-256 determinístico (32 bytes), calculado com a chave de índice da
  versão correspondente; o valor inclui o `user_id`. Não é cifra reversível e
  não substitui o AES dos campos originais.
- **Fórmula**: `HMAC(indexKey(key_version), "transaction-search" + 0x00 +
  user_id + 0x1F + token_normalizado)`. O `user_id` impede correlação entre
  titulares que compartilhem o mesmo token.
- **Sem texto claro**: `transaction_search_token` não tem coluna de descrição,
  merchant, termo, valor, prefixo legível ou comprimento. A normalização
  (NFKC, minúsculas, sem acentos, pontuação → espaço) é única para indexar e
  consultar.
- **Vazamento residual aceito**: igualdade, prefixo e frequência de tokens são
  observáveis no banco; um adversário com o key ring pode testar dicionário.
  Não há promessa de conhecimento zero nem ocultação do fato de que o servidor
  detém as chaves. O objetivo é impedir texto puro e leitura casual, não resistir
  a quem controla banco e key ring (ADR-0010, `RISK-F04-01`).
- **Limites de consulta**: até 5 termos, 2–64 caracteres por termo, `q` até 200,
  prefixo de 3–20, varredura de faixa de valor até 20.000 candidatos, rate limit
  de 30 consultas/min/usuário (em memória por instância) e timeout de 5 s. Acima
  disso: `SEARCH_TOO_BROAD`, `SEARCH_RATE_LIMITED` ou `SEARCH_TIMEOUT`.
- **Categorização**: `transaction.provider_category_enc`,
  `categorization_rule.name_enc`, `categorization_rule.matcher_value_enc` e
  `transaction_correction.reason_enc` são AES-256-GCM com AAD do registro e entram
  no `KeyRotationJob`. Nome, condição e motivo nunca aparecem em log, telemetria
  ou mensagem de erro.
- **Rotação do índice**: `transaction_search_token` é HMAC e **não** entra no
  `KeyRotationJob`; a rotação da chave de índice reindexa os tokens e usa
  consulta multi-versão até a limpeza das versões antigas.
- **Logs e auditoria**: termos, descrições, valores, merchant, HMAC, tokens e
  IDs externos integrais não são registrados. Auditoria de regra/lote guarda
  quem, quando, operação, contagens e resultado, sem o texto pesquisado.
- **Exportação**: tokens HMAC e `key_version` nunca são exportados. Campos
  cifrados só são decifrados para o titular quando o dataset correspondente
  existe na exportação.
- **Operação**: inspeção, backfill, rotação e restore em
  [`runbooks/search-index.md`](runbooks/search-index.md),
  [`runbooks/key-rotation.md`](runbooks/key-rotation.md) e
  [`runbooks/restore.md`](runbooks/restore.md).
