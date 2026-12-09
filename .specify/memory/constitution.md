# Delta Finance Constitution

## Core Principles

Todos os princípios são normativos. DEVE e NÃO DEVE expressam requisitos
verificáveis; exceções seguem o procedimento de governança.

### I. Integridade Financeira

Valores, sinais, moedas, períodos, taxas, pagamentos, transferências, estornos,
faturas e saldos DEVEM ter semântica explícita no domínio, na API, na persistência
e na interface. Competência e caixa DEVEM ser distinguidos. Cálculos monetários
DEVEM usar `BigDecimal` e `Money`; ponto flutuante binário NÃO DEVE participar de
cálculos financeiros. Operações entre moedas diferentes DEVEM falhar ou exigir
conversão explícita; moeda estrangeira NÃO DEVE entrar silenciosamente em totais
BRL. Valores originais do provedor, valores efetivos locais, arredondamentos e
correções DEVEM permanecer auditáveis. Todo total exibido DEVE ser rastreável às
transações, posições ou snapshots que o compõem, e falha ou ausência do provedor
NÃO DEVE ser convertida em zero.

**Racional:** um único lançamento ambíguo contamina todos os agregados do produto.

### II. Não Duplicação Econômica

Uma mesma movimentação econômica NÃO DEVE ser contabilizada duas vezes. Compra no
cartão DEVE ser reconhecida como consumo uma única vez; pagamento de fatura DEVE
reduzir o passivo e o caixa, sem criar nova despesa de consumo. Transferência entre
contas próprias NÃO DEVE ser receita nem despesa. Aportes, resgates, aplicações e
movimentos patrimoniais DEVEM ter classificação separada de renda e consumo.
`PENDING` NÃO DEVE entrar em totais realizados até a efetivação. Estorno, reembolso
ou chargeback DEVE ajustar a movimentação original quando houver vínculo e ser
explicitado quando não houver. Fatura paga NÃO DEVE ser reescrita silenciosamente
por sincronização tardia.

**Racional:** receita, despesa, dívida e patrimônio só são confiáveis quando cada
evento econômico tem um único efeito consolidado.

### III. Isolamento por Usuário

Todo dado financeiro pertence ao usuário autenticado. `user_id` DEVE vir
exclusivamente da sessão, nunca de payload, URL, filtro ou cabeçalho. Toda
consulta, mutação, associação, exportação e agregação DEVE ser escopada por usuário
na aplicação e na persistência; `AuthenticatedUser`, `OwnershipGuard` e as regras
ArchUnit correspondentes DEVEM ser reutilizados. Recurso de outro titular DEVE
retornar 404, sem revelar existência. Testes DEVEM cobrir ao menos dois usuários
com integrações independentes em leitura, escrita, exclusão, exportação e
relatórios. Credenciais, API Keys, itemIds e conexões NÃO DEVEM ser compartilhados.

**Racional:** a segregação lógica é a fronteira de privacidade do produto e não pode
depender da interface ou da boa-fé do cliente.

### IV. Proteção Criptográfica e Segredos

Campos financeiros sensíveis DEVEM ser protegidos em repouso e em trânsito. Em
repouso, DEVEM ser cifrados com os mecanismos existentes:
`CryptoService`/`CryptoContext` para AEAD AES-256-GCM, `EncryptedValueReader` para
leitura e `IndexHmacService` para igualdade e deduplicação. Texto claro de valor,
descrição, instituição, categoria, credencial ou payload bancário NÃO DEVE ser
persistido, indexado, logado ou enviado a telemetria para viabilizar busca. O key ring
DEVE ficar fora do PostgreSQL, da imagem e do repositório, com versão da chave no
ciphertext, rotação, backup e recuperação documentados. Senhas DEVEM usar hash
adaptativo Argon2id; segredos Pluggy DEVEM ser write-only e a API Key DEVE permanecer
no backend. A promessa de proteção DEVE ser precisa: dump sem as chaves não revela os
campos protegidos, mas não há conhecimento zero nem criptografia ponta a ponta no
navegador.

**Racional:** o backend precisa descriptografar para operar; declarar mais do que
essa fronteira entrega é tão grave quanto proteger menos.

### V. Arquitetura Modular

O backend DEVE permanecer um monólito modular organizado nas camadas `api`,
`application`, `domain` e `infrastructure`, quando aplicáveis. Controllers NÃO DEVEM
acessar repositories, entidades JPA ou declarar `@Transactional`; regras e transações
pertencem à aplicação/domínio. `shared` NÃO DEVE depender de módulos de negócio, e
módulos NÃO DEVEM formar ciclos. Dependências entre módulos DEVEM ocorrer por serviços
ou eventos internos explícitos. `ModuleBoundaryTest` (ArchUnit) DEVE passar; nova
exceção exige justificativa registrada e teste correspondente.

**Racional:** fronteiras explícitas preservam a testabilidade e evitam que a
velocidade de entrega degrade o monólito.

### VI. Persistência Imutável e Evolutiva

PostgreSQL e Flyway são a base de persistência. Migrações já aplicadas são
imutáveis; toda mudança DEVE usar nova migração sequencial, compatível com dados
existentes e com constraints, índices e estratégia de evolução explícitos.
Migrações DEVEM funcionar em banco vazio e em banco já migrado e ser cobertas por
`MigrationIT`. Dados removidos na origem DEVEM ser marcados, não apagados
fisicamente, quando o histórico for necessário. Exclusão e retenção DEVEM seguir
política documentada e testada.

**Racional:** migrações aplicadas são contrato com instalações já em operação;
editá-las torna a atualização manual irreproduzível.

### VII. Contrato OpenAPI

`specs/001-finance/contracts/openapi.yaml` é o contrato da API. Toda alteração de
rota, payload, erro ou semântica DEVE atualizar a especificação e regenerar
`client/src/lib/api/schema.d.ts`; `npm run openapi:check` DEVE passar. Erros DEVEM
usar `ProblemDetail` com código estável, sem stack, SQL, segredo ou payload bruto do
provedor. O frontend DEVE consumir os tipos gerados, não contratos duplicados
manualmente.

### VIII. Reuso e Evolução Incremental

Serviços, módulos e mecanismos existentes DEVEM ser reutilizados antes de criar
abstrações: fila de sincronização, scheduler, retries com backoff,
`IdempotencyFilter`, reconciliação, faturas, importação e classificação. NÃO DEVE
haver reescrita de fila, scheduler, retries, idempotência, reconciliação, faturas
ou importação sem falha reproduzível, evidência registrada e plano de migração
compatível. Abstrações prematuras, dependências sem propósito e complexidade
operacional DEVEM ser evitadas; o monólito modular é a escolha padrão. A evolução
DEVE ocorrer em incrementos pequenos, verificáveis e testáveis.

**Racional:** a maior parte do risco está em regras já corrigidas por testes; uma
reescrita oportunista reabre defeitos sem garantir ganho.

### IX. Integração Bancária com Semântica de Atualização

A integração DEVE usar o fluxo pessoal Meu Pluggy: cada usuário configura Client ID,
Client Secret e itemIds próprios; descoberta automática de itens e Connect Token NÃO
DEVEM ser usados. O limite de conexões configurado e os consentimentos bancários
independentes DEVEM ser respeitados. Atualização na origem, consulta/importação local
e cobertura de produtos DEVEM ser estados distintos, nomeados com precisão e visíveis
ao usuário; a interface DEVE exibir a última tentativa, a última sincronização
bem-sucedida, o frescor e a cobertura de cada conexão. A API Key DEVE ser obtida e
renovada no backend, em cache com expiração, sem chegar ao navegador. A sincronização
automática DEVE ocorrer na cadência suportada pelo provedor, atualmente diária;
atualização manual imediata de item proxy NÃO DEVE ser prometida quando o provedor
não a oferece. Erros externos, limites, timeouts e consentimento expirado DEVEM ter
estado explícito e retry limitado com backoff. Leitura vazia, erro externo ou mudança
de itemId NÃO DEVEM ser interpretados como exclusão. Operações manuais são complemento
e contingência e NÃO DEVEM substituir nem rebaixar a integração bancária. Dados mock,
Sandbox ou fictícios NÃO DEVEM ser apresentados como dados reais. Cobertura de
conector direto ou Sandbox NÃO constitui prova de disponibilidade no Meu Pluggy.

**Racional:** prometer atualização ou cobertura inexistente destrói a confiança no
número exibido e mascara a indisponibilidade real da origem.

### X. Automação Explicável, Auditável e Reversível

Toda automação financeira — importação, correspondência, categorização,
reconciliação, projeções e geração de faturas — DEVE ser explicável, auditável,
idempotente e reversível quando aplicável. Importações DEVEM ser deduplicadas por
chave de origem estável e recuperáveis após falha parcial. Sugestões e projeções NÃO
DEVEM alterar transações efetivadas sem confirmação explícita; correspondência
confirmada DEVE ser reavaliada e registrada antes de mudar de estado. Reprocessar a
mesma janela DEVE ser idempotente. Correções do usuário DEVEM prevalecer sobre
sincronizações posteriores, segundo política de precedência explícita. Toda automação
que altera dados financeiros DEVE produzir auditoria sanitizada e permitir correção
ou reversão sem perda de histórico.

**Racional:** automação sem explicação e sem reversão transforma erro de
classificação em perda silenciosa de confiança.

### XI. Backend como Autoridade de Cálculo

O frontend DEVE apresentar dados e coletar intenções; regras financeiras, cálculos
autoritativos, autorização, arredondamento, agregação e decisão de estado DEVEM
permanecer no backend. O cliente NÃO DEVE recalcular totais financeiros, inferir
sinais, moedas ou status, nem usar `Number` para aritmética monetária; ele PODE
formatar valores e validar entrada. A API DEVE retornar valores já decididos, com
tipos e erros explícitos.

**Racional:** duas implementações da mesma regra divergem; a interface não é lugar
para a fonte da verdade financeira.

### XII. UX, Acessibilidade e Baixa Carga Cognitiva

A UX DEVE priorizar clareza, divulgação progressiva, acessibilidade, responsividade
e baixa carga cognitiva. Cada contexto DEVE ter uma única CTA primária; cards
aninhados, redundância e ações concorrentes DEVEM ser evitados. Estados de
carregamento, erro, vazio, desatualizado e ausência de dados DEVEM ser explícitos e
acionáveis; zero artificial e atualização em tempo real NÃO DEVEM ser sugeridos. As
telas DEVEM atender WCAG 2.1 AA, operar por teclado e leitor de tela, não depender
exclusivamente de cor e manter alvos de toque de pelo menos 44 px no mobile. Gráficos
DEVEM oferecer alternativa textual ou tabular. As skills `frontend-design` e
`ui-ux-pro-max` PODEM orientar decisões visuais, subordinadas a estes requisitos.

### XIII. Testes como Parte da Implementação

Testes automatizados são parte da implementação, não etapa posterior. Alterações
financeiras DEVEM incluir testes de domínio e integração cobrindo invariantes,
isolamento entre usuários, idempotência, reprocessamento, migrações e reconciliação.
Mudanças de interface DEVEM incluir testes de interação, acessibilidade com axe e
teclado, e evidência visual nos breakpoints afetados. Nenhuma task DEVE ser
declarada concluída sem executar e validar os gates aplicáveis. Correção de regra
financeira DEVE incluir teste de regressão.

### XIV. Observabilidade sem Vazamento

Logs, traces, métricas, auditoria e erros DEVEM ser estruturados e sanitizados. NÃO
DEVEM conter PII, tokens, secrets, senhas, API Keys, Client Secret, Item IDs
integrais, payloads bancários, descrições ou valores financeiros sensíveis.
Diagnóstico DEVE usar IDs internos ou HMACs, códigos estáveis, duração, contadores e
estado, sem replicar conteúdo financeiro. Auditoria DEVE registrar quem, quando,
operação e resultado sem o dado sensível. Actuator e Swagger NÃO DEVEM ser expostos
publicamente.

**Racional:** observabilidade é necessária para operar, mas não pode se tornar um
segundo banco de dados sem proteção.

### XV. Documentação, ADRs e Evidência

Documentação e decisões DEVEM refletir o comportamento real do código. Toda
alteração de comportamento, contrato, migração, operação ou limite externo DEVE
atualizar os artefatos correspondentes na mesma entrega. Trade-offs relevantes
DEVEM ser registrados em ADR com contexto, decisão, alternativas e consequências.
Capacidades externas DEVEM ter evidência datada — fonte, escopo e resultado — antes
de serem declaradas funcionais; quando o provedor não garantir a capacidade, a
limitação DEVE ser documentada e o sucesso NÃO DEVE ser simulado.

**Racional:** decisões e limitações não registradas retornam como defeitos e
expectativas falsas.

## Additional Constraints

**Stack e estrutura.** O backend DEVE usar Java com Spring Boot e Spring Security;
a persistência DEVE usar PostgreSQL com Flyway; o frontend DEVE usar React,
TypeScript, Vite e Tailwind, com componentes locais em `client/src/components/ui`
(padrão derivado de shadcn/ui); a operação DEVE usar Docker e Docker Compose. O
repositório DEVE ser único, com `server/` e `client/`. As versões de referência
estão no README e nos manifests; mudanças de versão não alteram a stack. Essas
escolhas só podem ser alteradas por emenda constitucional.

**Operação self-hosted/LAN.** A instalação é privada e familiar, sem finalidade
comercial, e NÃO DEVE ser oferecida como serviço a terceiros. A atualização DEVE ser
manual por Docker Compose, com configuração externa ao código, migrações versionadas
e procedimentos documentados e verificados de instalação, backup, restauração,
atualização e recuperação. Segredos reais NÃO DEVEM existir em imagens, repositório,
exemplos, fixtures, logs ou Compose versionado. O key ring DEVE ser copiado e protegido por
canal separado do backup do banco. A indisponibilidade de investimentos ou de fontes
externas NÃO DEVE impedir o gerenciamento bancário nem a operação com os dados já
armazenados.

**Escopo financeiro.** O Delta NÃO DEVE executar pagamentos, Pix ou transferências
bancárias; ele registra e concilia fatos e intenções, incluindo transferências entre
contas próprias e pagamentos de fatura. Cada usuário DEVE usar credenciais e conexões
próprias, sem contornar os limites da modalidade Meu Pluggy. Recomendações de
compra, venda ou alocação de investimentos NÃO DEVEM ser oferecidas.

**Investimentos, patrimônio e metas.** As funcionalidades de investimentos,
patrimônio e metas DEVEM preservar: cobertura de produto declarada pelo provedor,
sem presunção; posição em moeda estrangeira fora do consolidado BRL ou convertida
explicitamente; saldo de conta, fluxo de caixa, patrimônio bruto, passivos e
patrimônio líquido como conceitos distintos; ativos já representados por contas ou
investimentos contados uma única vez; snapshots datados e imutáveis, com lacunas,
estimativas e desatualização explícitas; metas com valor-alvo, prazo opcional, origem
do valor atual e regra de progresso, sem alocar o mesmo dinheiro integralmente em
várias metas e sem movimentar dinheiro. Importação automática NÃO DEVE ser declarada
funcional sem validação real de ponta a ponta.

**Padrões de apresentação.** Relatórios e agregações DEVEM adotar BRL, fuso
`America/Sao_Paulo` e semana iniciada na segunda-feira como padrões iniciais, de
forma consistente e testável, até que configuração explícita em contrário seja
especificada. Moedas DEVEM usar ISO-4217 e datas DEVEM ser serializadas em ISO-8601;
conversão cambial NÃO DEVE ser inferida.

**Segurança de sessão e implantação.** Sessões DEVEM usar cookies `HttpOnly` com
`SameSite=Lax` e `Secure` quando houver TLS; CSRF DEVE ser tratado conforme o modelo
de autenticação; tokens de sessão NÃO DEVEM ser armazenados em `localStorage`.
Autenticação DEVE ter limitação de tentativas, entradas DEVEM ser validadas e
mensagens de erro NÃO DEVEM revelar informações sensíveis. Fora do modo `lan-http`
documentado e restrito a LAN confiável, o acesso pela rede DEVE usar HTTPS por proxy
reverso, com HSTS em TLS e CSP restritiva (`default-src 'self'`,
`frame-ancestors 'none'`).

## Development Workflow & Quality Gates

**Processo Spec Kit.** Cada fase do roadmap DEVE ser uma Feature independente, com
`spec.md`, `plan.md` e `tasks.md` próprios. Nenhuma Feature DEVE implementar fases
futuras. Uma Feature só é encerrada após testes, revisão de tasks, análise de
consistência e convergência. Nenhuma task DEVE ser declarada concluída sem execução
e validação do trabalho. Diante de divergência entre roadmap e código atual, a
evidência DEVE ser inspecionada e registrada, e o plano da Feature atualizado; o
snapshot histórico NÃO DEVE ser assumido como atual. Especificações DEVEM declarar
escopo de autorização, classificação dos dados, invariantes financeiras, dependências
externas, modos de falha e critérios de aceitação. Planos DEVEM incluir o
Constitution Check e justificar desvios. Tarefas de teste fazem parte da entrega.
Templates e comandos do Spec Kit DEVEM referenciar esta constituição, não duplicar
suas regras.

**Portões de qualidade.** Uma alteração só é concluída quando os gates aplicáveis
passarem:

- `cd server && ./mvnw verify` para backend, incluindo ArchUnit, migrações,
  autenticação/autorização, renovação de credenciais e cobertura;
- `cd client && npm run verify && npm run format:check` para frontend, incluindo
  `openapi:check`;
- testes Playwright, acessibilidade com axe e teclado, estados de carregamento, erro,
  vazio, sessão expirada e sincronização pendente, e ausência de overflow nos
  breakpoints afetados para mudanças de interface (sem capturas de tela);
- contrato OpenAPI e `client/src/lib/api/schema.d.ts` sincronizados;
- migrações validadas em banco vazio e em banco já migrado;
- nenhum segredo real, texto financeiro sensível em claro ou payload bancário em
  logs, fixtures, exemplos ou Compose;
- documentação, ADRs e limitações atualizadas;
- `docs/review-checklist.md` aplicado ao endpoint, tela ou migração alterada.

**Portão financeiro.** Alterações em transações, faturas, relatórios, orçamento,
recorrência ou reconciliação DEVEM demonstrar, conforme o escopo, que: compra no
cartão gera consumo e item de fatura uma única vez; pagamento de fatura não é nova
despesa; transferência própria não é receita/despesa; pagamento parcial e fatura paga
preservam saldo e histórico; estorno/reembolso/chargeback têm vínculo ou política
explícita; `PENDING` não entra no realizado; multi-moeda não contamina totais BRL;
match só altera totais após confirmação; reprocessar a mesma janela é idempotente;
falha do provedor não apaga dados; isolamento entre dois usuários é testado.

**Portão de integração bancária.** A integração só pode ser declarada concluída
quando forem demonstrados: dois usuários com credenciais e integrações distintas;
múltiplos itemIds por usuário; validação de credenciais e itens antes de indicar
conexão ativa; API Key obtida e renovada exclusivamente no backend; importação de
contas, cartões, transações e investimentos; segunda sincronização sem duplicação;
falha de um usuário sem bloquear os demais; ausência de acesso cruzado; expiração
anual de consentimento, mudança de itemId e reconexão sem perda histórica; estado,
frescor e cobertura compreensíveis na interface; operação com dados locais quando o
provedor estiver indisponível; backup e restauração com estratégia segura para o
key ring.

**Documentação e mudanças.** Toda correção de regra financeira DEVE incluir teste de
regressão. Mudanças de requisito central DEVEM seguir o procedimento de emenda e não
podem ser introduzidas silenciosamente durante a implementação. Refatorações
oportunistas de fases não selecionadas NÃO DEVEM integrar a entrega.

## Governance

Esta constituição é a autoridade máxima do projeto e prevalece sobre práticas,
planos, tarefas e decisões conflitantes. Especificações, planos, tarefas, revisões e
entregas DEVEM verificar conformidade com os princípios e restrições aqui definidos.
Não conformidade bloqueia a entrega. Uma exceção temporária DEVE ser justificada por
escrito, aprovada pelo responsável pelo projeto, ter prazo e plano de correção, e ser
registrada no artefato de planejamento correspondente; exceção permanente exige
emenda constitucional.

**Procedimento de emenda.** Propostas DEVEM descrever a mudança, a motivação, o
impacto em privacidade, segurança, correção financeira, operação e compatibilidade,
além do plano de migração dos artefatos afetados. A aprovação é do responsável pelo
projeto. Após a aprovação, a constituição, a data de última alteração e os artefatos
dependentes DEVEM ser atualizados na mesma entrega.

**Versionamento.** A constituição usa versionamento semântico `MAJOR.MINOR.PATCH`.
`MAJOR` indica remoção ou redefinição incompatível de princípio ou seção. `MINOR`
indica novo princípio, nova seção ou expansão material de orientação. `PATCH` indica
esclarecimento, correção de redação ou refinamento não semântico. A data de
ratificação original NÃO DEVE ser alterada; a data de última alteração DEVE ser
atualizada em toda emenda.

**Revisão de conformidade.** A conformidade DEVE ser revisada em cada portão de fase,
em cada release e, no mínimo, anualmente. A constituição DEVE ser reavaliada quando a
documentação do Meu Pluggy, a cobertura de conectores, a stack ou uma limitação
externa mudar. Decisões, riscos, premissas e limitações DEVEM ser registrados nos
artefatos do projeto, não apenas em conversas ou conhecimento tácito.

**Version**: 2.0.0 | **Ratified**: 2026-10-22 | **Last Amended**: 2026-11-22
