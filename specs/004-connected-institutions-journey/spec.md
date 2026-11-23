# Feature Specification: Jornada de instituições conectadas

**Feature Branch**: `004-connected-institutions-journey`

**Created**: 2026-11-23

**Status**: Draft

**Input**: Criar a Feature F02 — Jornada de instituições conectadas. Transformar a integração
bancária atual, predominantemente técnica, em uma jornada simples para conectar e administrar
instituições/Items Meu Pluggy, começando por Contas, Cartões ou Dashboard vazio e reutilizando o
fluxo real de Item ID.

## Contexto e baseline de referência

Esta especificação parte do snapshot de **2026-11-22** (commit
`a6eef76310483596b8be504a909191811ec31b50`) do pacote
`specs/002-baseline-inventory/baseline/`. O snapshot orienta o escopo, mas o código, o contrato
OpenAPI e os testes da branch corrente foram conferidos antes de registrar as decisões de reuso.

A branch corrente já contém a Feature F01 (qualidade, frescor e cobertura), commit
`e77b669ae9f030f058db5164b96d7c86941ae905` de **2026-11-23**. O delta em relação ao snapshot está
registrado na seção de fatos confirmados, conforme `G9`; a evidência histórica da F00 não é
reescrita.

### IDs de baseline pertinentes

| ID | Relação com a F02 | Como a F02 usa |
| --- | --- | --- |
| `INV-007` | Módulo `connections`: persistência de conexões, fila durável, scheduler, estados de sync, retry/backoff e limite de conexões. | A F02 reutiliza o cadastro, a validação, a fila e os estados existentes. Não reescreve scheduler, retry, deduplicação ou estados de `sync_job`/`sync_run`; altera apenas a espera percebida pela pessoa na importação inicial. |
| `INV-008` | Módulo `integrations`: credenciais Meu Pluggy, validação, cliente HTTP, cache de API Key, rate limit e tratamento de erros do provedor. | A configuração avançada reutiliza a validação antes de substituir credenciais e os estados sanitizados de erro. A F02 não cria novo cliente de provedor nem expõe segredo. |
| `INV-030` | Frontend `integration`: rota `/settings/integration`, `IntegrationSetupPage`, formulário de credenciais, lista de conexões, aviso de limite e painel de status. | A F02 evolui essa área para a jornada centrada em “instituição conectada”, sem duplicar página, componentes, query keys ou chamadas existentes. |
| `INV-031` | Contrato OpenAPI 3.1 com 64 paths e 87 operações no snapshot. | A F02 só estende o contrato quando faltar uma capacidade real. Não inventa descoberta automática de Items, criação de Item por endpoint ou fluxo comercial de Pluggy Connect. Toda extensão atualiza OpenAPI e tipos gerados (`G7`). |
| `FLOW-SYNC-CONNECTION` | Fluxo implementado de cadastro, enfileiramento, importação, idempotência, retry, cancelamento e estados de conexão. | É a fonte de verdade para validação do Item, importação idempotente, preservação de dados e estados de falha. A F02 muda o momento em que a interface libera a navegação, não a semântica do fluxo. |
| `evidence/flows/sync-connection.md` | Sequência detalhada do onboarding/importação; o cadastro atual (`ConnectionService.add`) executa a importação inicial de forma síncrona. | É a evidência do comportamento atual que a F02 substitui apenas na experiência de espera. Idempotência, deduplicação, retry e preservação de dados permanecem obrigatórios. |

### Guardrails aplicados

| Guardrail | Aplicação na F02 |
| --- | --- |
| `G3` | Preservar a importação bancária: manter idempotência, deduplicação e os mocks `PluggyStub`/`MockWebServer`; não contatar a Pluggy real em testes. A importação inicial em segundo plano não pode duplicar dados nem alterar a semântica de lista vazia, leitura parcial ou retry. |
| `G4` | Migrations são imutáveis. Se a contagem separada de contas/cartões ou o estado da importação inicial exigirem persistência nova, usar migration aditiva e cobrir com `MigrationIT`; nunca editar `V001`–`V019`. |
| `G5` | Toda conexão, credencial, contagem, cobertura e ação de administração é escopada pelo usuário autenticado. Nenhuma consulta, agregação ou fixture pode cruzar titulares; acesso cruzado retorna “não encontrado”. |
| `G6` | Nenhum Client Secret, Item ID integral, token, API Key, payload bancário ou valor financeiro real em código, teste, log, screenshot, telemetria ou baseline. O Client Secret permanece write-only e o Item ID salvo permanece mascarado. |
| `G7` | O contrato é explícito. Só adicionar operação/campo quando houver capacidade real faltante; atualizar `specs/001-finance/contracts/openapi.yaml`, regenerar `client/src/lib/api/schema.d.ts` e passar `npm run openapi:check`. Não prometer endpoint de descoberta de Items. |
| `G8` | Antes de substituir um mecanismo, citar o inventário, o fluxo e o teste que comprovam o comportamento atual. A F02 reutiliza o fluxo atual de Item ID, a validação no provedor, a fila, os estados e a remoção com/sem histórico. |
| `G9` | O snapshot é datado. A F01 já alterou o contrato (65 paths/88 operações) e adicionou qualidade/cobertura; este delta é registrado aqui, sem reescrever a evidência de 2026-11-22. |

### Fatos confirmados na branch corrente

| Fato | Evidência atual | Implicação para a F02 |
| --- | --- | --- |
| A área de integração existe em `/settings/integration`, com página, credenciais, conexões, limite e painel de sync. | `client/src/features/integration/`; `INV-030`; testes `ConnectionsList.test.tsx`, `SyncStatus.test.tsx`, `ConnectionQualityDrawer.test.tsx`. | Evoluir a área existente em vez de criar uma integração paralela. |
| Os pontos de entrada atuais são secundários e técnicos. | Contas vazio: CTA secundária “Configurar integração” ao lado de “Criar conta manual”; Cartões: “Adicionar conexão” no cabeçalho e “Configurar integração” no vazio; Dashboard: “Revisar integração” em atenção. | A F02 precisa de uma CTA primária contextual “Conectar instituição” nos três pontos, com a mesma jornada. |
| Não existe wizard/onboarding de conexão. | `ConnectionForm.tsx` é um único campo “itemId da conexão”; não há etapas, retomada, explicação da autorização no Meu Pluggy nem configuração avançada dentro do fluxo. | A jornada com etapas curtas e retomáveis é a principal entrega de produto. |
| O servidor valida o Item antes de salvar a conexão. | `ConnectionService.add` busca o Item no provedor, verifica credenciais, duplicidade e limite antes de persistir; `PluggyIntegrationSetupIT.itemIdInexistenteRetornaValidacaoDeCampoSemCriarConexao`. | Reutilizar a validação atual; a F02 não pode criar conexão parcialmente ativa. |
| O cadastro atual executa a importação inicial dentro da requisição. | `ConnectionService.add` importa contas, investimentos e transações de forma síncrona antes de responder; `FLOW-SYNC-CONNECTION` e `evidence/flows/sync-connection.md`. | A F02 exige que a importação inicial ocorra em segundo plano e que a navegação não espere a conclusão. |
| Credenciais novas só substituem as antigas depois de validação no provedor. | `IntegrationService.saveCredentials`; `POST /integrations/pluggy/validate`; `SecretHandlingIT.atualizacaoInvalidaMantemConfiguracaoAnteriorEAcessoAosDados`. | Preservar a validação antes de substituir; a etapa avançada não pode permitir sobrescrever credenciais válidas com inválidas. |
| O Client Secret é write-only e o Item ID salvo é mascarado. | `SecretField.tsx`; `SecretHandlingIT.respostasNaoExpoemSecretApiKeyOuConnectToken`; `ConnectionView.itemIdMasked`; `PluggyIntegrationSetupIT` verifica que o ID integral não aparece. | Manter o segredo fora do navegador e mascarar o código da conexão em todas as telas e respostas. |
| O limite é do conector Meu Pluggy, com data de referência, e conexões indisponíveis não ocupam vaga. | `ConnectionLimitNotice.tsx`; `IntegrationView.connectionLimitCheckedAt`; `ConnectionLimitIT`; schema `Integration.connectionLimit`. | Reutilizar a semântica e a linguagem; não apresentar o limite como limite interno de contas. |
| A remoção já distingue desativar de excluir dados. | `ConnectionsList.tsx` (diálogo com duas consequências); `DELETE /connections/{id}?deleteHistory=...`; `ConnectionRemovalIT`. | Preservar a distinção, reforçar a explicação de consequências e manter a ação segura como padrão. |
| A F01 adicionou qualidade, frescor e cobertura por conexão. | `/connections/{id}/quality`; `ConnectionView.quality`; `ConnectionQualitySummary`/`ConnectionQualityDetail`; `ConnectionQualityDrawer.tsx`; OpenAPI atual com 65 paths/88 operações. | Reutilizar os rótulos e estados de qualidade; a F02 não redefine a semântica de frescor nem de cobertura. |
| O fluxo manual de “verificar dados disponíveis” já existe e não promete atualização da origem. | `POST /connections/{id}/sync` responde `202`; `ConnectionsList` usa “Verificar dados disponíveis” e explica que não solicita atualização imediata à instituição. | Manter o rótulo e a expectativa; a F02 não promete refresh bancário. |

### Lacunas confirmadas

| Lacuna | Efeito atual | O que a F02 deve entregar |
| --- | --- | --- |
| Falta uma CTA primária contextual em Contas, Cartões e Dashboard vazio. | A pessoa precisa descobrir “Configurar integração” em Configurações. | “Conectar instituição” como ação principal nesses contextos, iniciando a mesma jornada. |
| A configuração de credenciais e o cadastro do Item ID aparecem no mesmo nível da tarefa. | A tarefa parece técnica e exige entender “itemId”, Client ID e Client Secret antes de começar. | Configuração Meu Pluggy como etapa avançada, explicada em linguagem simples e recolhível quando já estiver pronta. |
| A importação inicial bloqueia a resposta do cadastro. | A pessoa espera a importação terminar e não consegue navegar durante o processamento. | Importação inicial em segundo plano, com estado visível e navegação liberada após a validação. |
| A visão principal não separa contas e cartões por conexão. | `accountCount` agrega contas e cartões; a cobertura detalhada exige abrir o painel de qualidade. | Resumo com contas e cartões separados, cobertura, frescor do provedor e conclusão da importação local. |
| A linguagem principal ainda é técnica. | “itemId da conexão”, “Configurar integração” e “Item” aparecem como tarefa principal. | Linguagem de produto: “instituição”, “conexão”, “código da conexão”, com termos técnicos apenas em ajuda secundária. |
| Não há retomada explícita da jornada. | Fechar a tela perde o contexto; não há clareza sobre o que foi concluído. | Retomar na última etapa incompleta, sem restaurar Client Secret nem exibir Item ID integral. |

### Terminologia

| Termo no produto | Significado | Evitar |
| --- | --- | --- |
| Instituição conectada | Conexão/Item autorizado no fluxo pessoal Meu Pluggy e associado ao Delta. | Usar “Item” como termo principal na jornada. |
| Dashboard vazio | Dashboard sem conexões e sem dados importados; é o único estado do Dashboard em que “Conectar instituição” ocupa a ação principal. | Chamar de “vazio” um Dashboard que já tem dados ou apenas sem movimentações no período. |
| Código da conexão | Item ID fornecido pelo Meu Pluggy para a autorização da instituição. | Chamar de “ID da conta”, “accountId” ou exibir o valor integral depois de salvo. |
| Configuração Meu Pluggy | Client ID e Client Secret da aplicação pessoal do usuário. | Tratar como tarefa diária ou exibir o segredo novamente. |
| Autorização na instituição | Consentimento concedido no Meu Pluggy/instituição para leitura de dados. | Dizer que o Delta cria a autorização ou acessa a senha bancária. |
| Sincronização no provedor | Momento informado pelo provedor para o Item; não é atualização da instituição bancária. | Rotular como “banco atualizado”. |
| Consulta do Delta | Momento em que o Delta leu metadados/recursos disponíveis. | Confundir com importação concluída. |
| Importação concluída no Delta | Momento em que o Delta terminou de gravar os dados localmente. | Usar como prova de frescor da origem. |
| Cobertura | Produtos/recursos disponíveis na origem e situação da importação local. | Dizer que “não há dados” quando a cobertura é parcial ou desconhecida. |
| Limite do conector | Limite de conexões da modalidade Meu Pluggy, com data de referência. | Apresentar como limite interno de contas ou cartões do Delta. |
| Desativar | Interromper novas sincronizações e retirar as contas importadas dos saldos correntes, preservando o histórico. Transações, faturas e relatórios históricos permanecem consultáveis. | Chamar de “excluir”, dizer que apaga o histórico ou que relatórios históricos somem. |
| Excluir | Remover definitivamente os dados importados e o histórico operacional daquela conexão. As transações importadas são apagadas; notas e categorizações feitas nelas permanecem apenas como metadados históricos. | Chamar de “desativar”, apresentar como ação reversível ou prometer que as transações importadas continuarão disponíveis. |

## Clarifications

### Session 2026-11-23

- Q: Quando alguém fecha o wizard e volta depois, o que pode ser lembrado para retomar a jornada sem guardar informação sensível no navegador? → A: Apenas a etapa e o contexto de origem são lembrados no navegador; Client Secret e código da conexão são sempre redigitados.
- Q: Quando Contas ou Cartões já têm dados, “Conectar instituição” deve continuar sendo a ação principal da página ou aparecer apenas como ação secundária? → A: Continua sendo a ação principal em Contas e Cartões, inclusive com dados; no Dashboard, aparece apenas quando não houver conexões nem dados importados.
- Q: Ao desativar uma conexão, o que deve continuar visível para a pessoa nos históricos e relatórios? → A: Transações, faturas e relatórios históricos continuam visíveis; apenas os saldos correntes deixam de incluir as contas desativadas.
- Q: Ao excluir definitivamente uma conexão, o que acontece com categorizações, notas e outros ajustes manuais feitos em transações importadas? → A: As transações importadas são apagadas; notas e categorizações feitas nelas são preservadas como metadados históricos, sem reaparecer como transações ativas.
- Q: Os estados da jornada devem reutilizar os estados e a semântica já existentes ou formar um conjunto simplificado só para o wizard? → A: Reutilizam os estados existentes de integração, conexão, qualidade e importação, traduzidos para rótulos simples; não há máquina de estados paralela.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Conectar uma instituição a partir do contexto (Priority: P1)

A pessoa está em Contas, Cartões ou no Dashboard vazio e quer trazer os dados de uma instituição.
Ela encontra “Conectar instituição” como ação principal, entende em linguagem simples que a
autorização acontece no Meu Pluggy e, se ainda não configurou as credenciais pessoais, recebe uma
explicação curta na etapa avançada. Depois de autorizar a instituição no Meu Pluggy, ela informa o
código da conexão; o Delta valida o Item, cria a conexão e inicia a importação inicial em segundo
plano, sem prendê-la na tela.

**Why this priority**: É o núcleo da F02. Sem uma jornada compreensível e sem bloqueio, a pessoa
não consegue trazer dados bancários nem chegar ao valor do produto.

**Independent Test**: Partir de cada um dos três pontos de entrada, percorrer a jornada com
credenciais válidas e um Item de teste, e verificar que a conexão é criada, a importação inicial é
enfileirada e a navegação permanece disponível. Repetir com Item inválido e verificar que nenhuma
conexão é criada.

**Acceptance Scenarios**:

1. **Given** a pessoa está em Contas sem nenhuma instituição conectada e sem credenciais Meu
   Pluggy, **When** ela clica em “Conectar instituição”, **Then** vê a introdução da jornada, a
   etapa avançada de credenciais com explicação curta e consegue validar e salvar Client ID e Client
   Secret sem que o segredo seja exibido depois.
2. **Given** as credenciais acabaram de ser salvas na etapa avançada, **When** a pessoa retorna à
   jornada, **Then** a etapa de credenciais aparece como concluída, o Client ID é exibido apenas
   mascarado e ela segue para a orientação de autorização no Meu Pluggy sem redigitar o segredo.
3. **Given** as credenciais já estão configuradas e a pessoa está em Cartões, **When** ela clica em
   “Conectar instituição”, **Then** a configuração avançada fica recolhida ou é pulada, a orientação
   de autorização é exibida e o campo do código da conexão fica disponível.
4. **Given** a pessoa está no Dashboard vazio, **When** ela conclui a jornada com um Item válido,
   **Then** a conexão é criada, a importação inicial é iniciada em segundo plano e ela pode voltar
   ao Dashboard imediatamente, vendo o estado “importação inicial em andamento”.
5. **Given** a pessoa informa um código de conexão inexistente, malformado, de outra aplicação ou
   um ID de conta, **When** ela envia o formulário, **Then** vê uma mensagem acionável no campo, a
   conexão não é criada e nenhum dado é importado.
6. **Given** a pessoa tenta adicionar um Item que já está conectado, **When** ela envia o código,
   **Then** o sistema não cria duplicata, informa que a instituição já está conectada e oferece
   acesso à conexão existente.
7. **Given** o limite do conector já foi atingido, **When** a pessoa inicia a jornada, **Then** ela
   vê o limite antes de informar o código, entende que é um limite da modalidade Meu Pluggy e recebe
   uma ação para administrar ou remover uma conexão.
8. **Given** a pessoa informa credenciais inválidas na etapa avançada, **When** a validação falha,
   **Then** as credenciais anteriores permanecem ativas, os dados já importados continuam
   disponíveis e a jornada explica como corrigir sem apagar a configuração existente.
9. **Given** a pessoa fecha a jornada no meio do preenchimento, **When** ela a reabre, **Then** o
   fluxo retoma na última etapa incompleta, reconhece credenciais já configuradas, não restaura o
   Client Secret nem o código da conexão digitado e mantém apenas o contexto e a etapa concluída.
10. **Given** Contas ou Cartões já têm dados, **When** a pessoa abre a página, **Then**
    “Conectar instituição” continua sendo a ação principal, sem competir com uma segunda CTA
    primária; no Dashboard com dados, a ação não ocupa o destaque principal.

---

### User Story 2 - Entender o resultado da conexão (Priority: P1)

Depois de conectar uma instituição, a pessoa precisa saber o que foi encontrado e o que ainda está
em processamento. Ela vê o nome da instituição, quantas contas e quantos cartões foram encontrados,
a cobertura de produtos, a data informada pelo provedor e a conclusão da importação no Delta, sem
confundir essas dimensões.

**Why this priority**: Uma conexão sem resultado compreensível gera falsa impressão de ausência de
dados, de atualização bancária ou de limite interno. A confiança no número exibido depende dessa
distinção.

**Independent Test**: Conectar um Item de teste com duas contas e um cartão, simular importação
pendente, concluída, vazia e parcial, e verificar os rótulos, contagens e estados exibidos.

**Acceptance Scenarios**:

1. **Given** a importação inicial terminou com duas contas e um cartão, **When** a pessoa abre a
   instituição conectada, **Then** vê “2 contas” e “1 cartão” separadamente, a cobertura, a
   sincronização informada pelo provedor e a hora em que o Delta concluiu a importação.
2. **Given** a importação inicial ainda está em andamento, **When** a pessoa abre o resumo,
   **Then** vê “importação inicial em andamento”, o último estado conhecido e a indicação de que o
   resultado será atualizado quando concluir, sem percentual inventado, promessa de tempo real ou
   zero artificial.
3. **Given** o provedor retorna uma lista vazia, **When** a importação termina, **Then** a pessoa vê
   “nenhuma conta ou cartão encontrado até agora” junto com a cobertura aplicável, e não uma
   afirmação definitiva de que a instituição não possui dados.
4. **Given** a cobertura é parcial ou desconhecida, **When** a pessoa consulta o resultado,
   **Then** o sistema explica que cobertura parcial não significa ausência de dados e mantém a
   última cobertura conhecida consultável.
5. **Given** o provedor não informa a sincronização do Item, **When** a pessoa vê o resumo,
   **Then** o campo aparece como “não informado” e nenhuma data local é usada como substituta.
6. **Given** a importação falhou por timeout ou rate limit, **When** a pessoa abre o resumo,
   **Then** vê um estado temporário explícito, é informada de que os dados anteriores foram
   preservados e de que uma nova tentativa ocorrerá, sem ser instruída a trocar credenciais.
7. **Given** a pessoa tem três conexões com contagens diferentes, **When** ela compara as
   instituições, **Then** cada conexão mostra suas próprias contas e cartões e o total de conexões
   não é apresentado como total de contas.
8. **Given** a conexão exige autorização ou consentimento, **When** a pessoa abre o resumo,
   **Then** vê a ação necessária em linguagem simples e não vê o estado “Conexão pronta” nem dados
   apresentados como atualizados.

---

### User Story 3 - Administrar uma instituição conectada (Priority: P2)

A pessoa já tem uma instituição conectada e precisa ajustar o nome local, conferir o estado,
atualizar a autorização quando o Item mudou, entender o limite do conector, desativar a conexão
preservando o histórico ou excluir definitivamente os dados importados.

**Why this priority**: A administração completa a jornada e evita que a pessoa recomece do zero ou
confunda desativação com exclusão. Pode ser entregue depois do fluxo inicial, mas é necessária para
a operação contínua.

**Independent Test**: Com uma conexão existente, renomear, restaurar o nome, atualizar a
autorização com um Item válido, desativar, reativar por nova autorização, excluir definitivamente e
verificar estados, dados preservados, limite e mensagens.

**Acceptance Scenarios**:

1. **Given** uma conexão existente, **When** a pessoa define um nome local, **Then** o nome
   personalizado passa a ser exibido, o nome original da instituição continua consultável e a
   restauração volta ao nome original sem alterar o provedor.
2. **Given** a instituição mudou de Item após nova autorização, **When** a pessoa atualiza a
   autorização na conexão existente, **Then** o vínculo local, as contas e o histórico são
   preservados, nada é duplicado e um Item inválido mantém a autorização anterior.
3. **Given** uma conexão pronta, **When** a pessoa escolhe “Desativar e manter dados”, **Then** novas
   sincronizações param, as contas importadas saem dos saldos correntes, o histórico permanece e a
   conexão continua visível como indisponível.
4. **Given** uma conexão desativada, **When** a pessoa reautoriza a mesma conexão com um código
   válido, **Then** ela volta a sincronizar preservando o histórico, sem criar uma segunda conexão.
5. **Given** uma conexão existente, **When** a pessoa escolhe “Excluir conexão e dados”, **Then** o
   sistema exige confirmação explícita, informa quais dados serão apagados e quais serão
   preservados, e só então remove os dados importados e o histórico operacional, mantendo notas e
   categorizações apenas como metadados históricos.
6. **Given** o limite do conector está cheio, **When** a pessoa desativa uma conexão, **Then** a
   vaga é liberada e uma nova conexão pode ser adicionada, com a explicação de que o limite é da
   modalidade Meu Pluggy.
7. **Given** uma conexão exige ação, **When** a pessoa abre as ações, **Then** vê o próximo passo
   específico para consentimento, autorização ou código desatualizado, em vez de um erro genérico.
8. **Given** a pessoa tenta acessar uma conexão de outro titular, **When** a operação é solicitada,
   **Then** o sistema responde como não encontrado, sem revelar a existência do recurso.

---

### Edge Cases

- “Dashboard vazio” significa Dashboard sem conexões e sem dados importados. No Dashboard com
  dados, a ação de conectar não ocupa o destaque principal; ela permanece acessível por Contas ou
  Cartões.
- A pessoa cancela a etapa avançada de credenciais sem salvar: nenhuma conexão é criada, o contexto
  de origem é preservado e nenhum segredo ou código de conexão não salvo permanece na tela.
- O provedor está indisponível durante a validação de credenciais ou do Item: a configuração
  anterior permanece intacta, nenhuma conexão parcial é criada e a pessoa recebe orientação de nova
  tentativa.
- O Item é válido, mas a autorização anual ou o consentimento bancário está expirado: a conexão
  pode ser registrada apenas em estado explícito de ação necessária, nunca como ativa, e nenhum
  dado é apresentado como importado.
- O Item pertence a outra aplicação Meu Pluggy ou o código informado é um `accountId`: a validação
  falha, nenhuma conexão é criada e a mensagem distingue o código da conexão do ID da conta.
- O limite é atingido exatamente ao adicionar uma conexão: a próxima tentativa é bloqueada com
  mensagem acionável e a data de referência do limite é exibida.
- A importação inicial fica na fila por mais tempo que o esperado: a interface não inventa
  percentual, não promete tempo real e mantém a navegação disponível.
- A pessoa sai, recarrega a página ou perde a sessão durante a importação: o processamento continua
  no servidor, nenhum segredo é restaurado e o estado é encontrado ao retornar.
- O provedor retorna dados vazios ou parciais: nada é apagado, o estado “vazio” ou “parcial” é
  explícito e a cobertura não é convertida em zero.
- Uma falha de um produto, como investimentos, não impede a importação de contas, cartões e
  transações; o resultado deve mostrar cobertura parcial.
- Duas conexões expõem a mesma conta: as contagens por conexão permanecem corretas e a remoção de
  uma conexão não apaga dados da outra.
- A pessoa desativa ou exclui uma conexão enquanto há importação em andamento: a operação é
  cancelada de forma segura e o resultado respeita a escolha (histórico preservado ou dados
  apagados).
- Após a desativação, transações, faturas e relatórios históricos continuam visíveis; apenas os
  saldos correntes deixam de incluir as contas desativadas.
- A pessoa exclui uma conexão com notas ou categorizações em transações importadas: as transações
  são apagadas, mas as notas e categorizações permanecem como metadados históricos, sem reaparecer
  como lançamentos ativos, sem duplicar relatórios e sem recompor saldos.
- A pessoa atualiza a autorização enquanto há importação em andamento: a troca é validada antes de
  substituir o Item, o histórico é reconciliado sem duplicação e o estado final é explícito.
- O nome da instituição é muito longo ou contém caracteres especiais: o nome é truncado visualmente
  sem perder o valor completo em detalhes acessíveis.
- A pessoa usa teclado, leitor de tela ou tela pequena: todas as etapas, diálogos e estados são
  operáveis, com foco gerenciado e alvos de toque adequados.
- A conexão é válida, mas não retorna nenhuma conta ou cartão: o resultado não é tratado como erro
  de conexão nem como prova de que a instituição não possui produtos.

## Requirements *(mandatory)*

### Functional Requirements

**Entrada e arquitetura de informação**

- **FR-001**: Contas e Cartões DEVEM oferecer “Conectar instituição” como ação principal em qualquer
  estado, inclusive quando já houver dados. O Dashboard vazio — sem conexões nem dados importados —
  DEVE oferecer a mesma ação principal. Os três contextos iniciam a mesma jornada.
- **FR-002**: Cada contexto DEVE ter uma única CTA primária, sem dividir o destaque com ações
  secundárias. Em Contas, a criação de conta manual permanece disponível como ação secundária; em
  Cartões, a conexão de instituição é a ação principal mesmo quando já existem cartões.
- **FR-003**: A jornada DEVE preservar o contexto de origem e permitir retornar a ele sem perder
  etapas não sensíveis já concluídas.
- **FR-004**: O produto DEVE ter uma visão central de “Instituições conectadas” para listar, entender
  e administrar conexões; a “Configuração Meu Pluggy” DEVE ficar separada como acesso avançado.
- **FR-005**: A linguagem principal DEVE usar “instituição”, “conexão”, “conta”, “cartão” e “código
  da conexão”. Termos técnicos como “Item”, “Item ID”, “Item proxy” e “Client Secret” DEVEM aparecer
  apenas quando necessários, acompanhados de explicação em linguagem simples.
- **FR-006**: O sistema DEVE distinguir o número de conexões/Items do número de contas e cartões
  encontrados. Nenhuma tela pode apresentar a quantidade de conexões como se fosse a quantidade de
  contas ou cartões.

**Configuração avançada de credenciais**

- **FR-007**: Quando as credenciais Meu Pluggy não estiverem configuradas, a jornada DEVE apresentar
  uma etapa avançada com explicação curta sobre o que é o Meu Pluggy, por que Client ID e Client
  Secret são necessários e que o Delta apenas lê os dados autorizados.
- **FR-008**: Quando as credenciais já estiverem configuradas, a etapa avançada DEVE ficar recolhida
  ou ser pulada, mostrando o Client ID mascarado e o estado “configurada”, sem ocupar o fluxo
  diário.
- **FR-009**: Credenciais novas DEVEM ser validadas antes de substituir as existentes. Se a validação
  falhar, a configuração anterior, as conexões e os dados importados DEVEM permanecer intactos.
- **FR-010**: O Client Secret DEVE ser write-only: nunca ser exibido depois de salvo, nunca ser
  restaurado no navegador, nunca ser gravado em armazenamento persistente do cliente, telemetria ou
  exportação, e ser limpo após envio ou fechamento da etapa.
- **FR-011**: Após salvar credenciais válidas, a jornada DEVE retornar à mesma etapa de conexão,
  reconhecer a configuração como pronta e não exigir que a pessoa redigite o segredo.
- **FR-012**: A pessoa DEVE poder revisar ou atualizar as credenciais em uma seção avançada, sem
  perder o contexto da conexão que estava tentando adicionar.

**Autorização e código da conexão**

- **FR-013**: A jornada DEVE explicar, em linguagem simples, que a autorização da instituição
  acontece no fluxo pessoal Meu Pluggy, que o Delta apenas lê os dados autorizados, que a
  atualização costuma ocorrer na cadência suportada pelo provedor e que o Delta não executa
  pagamentos.
- **FR-014**: A orientação DEVE ensinar a pessoa a conectar a instituição no Meu Pluggy usando o
  conector MeuPluggy, autorizar a leitura e copiar o código da conexão. A jornada NÃO DEVE sugerir
  que o Delta cria o Item, descobre Items automaticamente ou oferece um fluxo comercial de Pluggy
  Connect.
- **FR-015**: O código da conexão DEVE ser solicitado como identificador da autorização da
  instituição, não da conta ou do cartão. A jornada DEVE alertar para não usar o ID da conta e
  explicar a diferença em ajuda contextual.
- **FR-016**: O campo do código DEVE aceitar colagem, mostrar exemplo e formato esperado, validar o
  preenchimento obrigatório e nunca reexibir o valor integral depois de salvo.
- **FR-017**: Depois de salvo, o código da conexão DEVE permanecer mascarado em todas as telas,
  respostas, exportações e detalhes técnicos, sem aparecer integralmente em logs ou telemetria.

**Validação e criação da conexão**

- **FR-018**: Antes de criar uma conexão utilizável, o sistema DEVE validar o código com o provedor
  e confirmar que o Item pertence à aplicação Meu Pluggy do usuário autenticado.
- **FR-019**: Código inválido, malformado, inexistente, de outra aplicação ou correspondente a um ID
  de conta NÃO DEVE criar conexão, importar dados ou deixar estado parcialmente ativo. A mensagem
  DEVE ser específica no campo e orientar a correção.
- **FR-020**: Se o Item for válido, mas exigir autorização, consentimento ou outra ação da pessoa, a
  conexão SÓ PODE ser registrada em estado explícito de ação necessária, nunca como ativa ou
  sincronizada, e nenhum dado pode ser apresentado como importado.
- **FR-021**: Se o código já estiver conectado, o sistema NÃO DEVE criar duplicata; DEVE identificar a
  conexão existente e oferecer o caminho para administrá-la.
- **FR-022**: Se o limite do conector estiver atingido, o sistema DEVE impedir a nova conexão antes
  de solicitar o código e oferecer uma ação para administrar ou remover uma conexão existente.
- **FR-023**: A conexão SÓ PODE ser criada depois da validação bem-sucedida do código e SÓ DEVE
  ser considerada utilizável quando não houver ação necessária pendente. A interface DEVE mostrar o
  nome da instituição retornado pelo provedor e o estado inicial da conexão.
- **FR-024**: Se o provedor estiver indisponível, ocorrer timeout ou rate limit durante a validação,
  nenhuma conexão parcial DEVE ser criada; a pessoa DEVE receber orientação de nova tentativa e a
  configuração anterior DEVE permanecer intacta.
- **FR-025**: A criação DEVE ser idempotente: envio repetido, recarregamento ou nova tentativa não
  pode criar conexões duplicadas para o mesmo Item.

**Importação inicial**

- **FR-026**: Depois de uma conexão validada, a importação inicial DEVE começar em segundo plano. A
  pessoa DEVE poder navegar imediatamente, sem esperar a importação terminar.
- **FR-027**: A interface DEVE mostrar que a importação inicial está “na fila” ou “em andamento”,
  com o último estado conhecido, sem percentual inventado, sem promessa de tempo real e sem zero
  artificial.
- **FR-028**: Navegar para outra área, recarregar a página ou encerrar a sessão NÃO DEVE cancelar a
  importação inicial. Ao retornar, a pessoa DEVE encontrar o estado atualizado e o resultado
  disponível.
- **FR-029**: A importação inicial DEVE ser idempotente. Repetir a verificação, reabrir a conexão ou
  aguardar uma nova tentativa NÃO DEVE duplicar contas, cartões, transações ou investimentos.
- **FR-030**: Falha, timeout, rate limit ou indisponibilidade durante a importação inicial NÃO DEVE
  remover a conexão nem apagar dados anteriores. O estado DEVE ser explícito, a nova tentativa
  automática informada e a pessoa NÃO DEVE ser instruída a reconectar sem necessidade.
- **FR-031**: Resposta vazia ou parcial do provedor NÃO DEVE ser tratada como exclusão de dados nem
  como prova de ausência. A cobertura aplicável DEVE ser exibida e o último dado válido preservado.
- **FR-032**: A ação manual de verificar dados disponíveis DEVE deixar claro que consulta o que o
  provedor já disponibilizou e NÃO solicita atualização imediata à instituição de origem.

**Resultado e estados**

- **FR-033**: O resumo da conexão DEVE mostrar o nome da instituição, a quantidade de contas e a
  quantidade de cartões separadamente, a cobertura de produtos, a sincronização informada pelo
  provedor e a conclusão da importação no Delta.
- **FR-034**: O sistema DEVE distinguir três dimensões temporais: sincronização no provedor, consulta
  do Delta e importação concluída no Delta. A data do provedor NÃO DEVE ser rotulada como
  atualização da instituição bancária, e a ausência de valor DEVE ser exibida como “não informado”.
- **FR-035**: A cobertura DEVE ser apresentada por produto, distinguindo disponibilidade na origem e
  situação da importação local. Cobertura parcial ou desconhecida NÃO DEVE ser convertida em zero,
  “sem dados” ou ausência definitiva.
- **FR-036**: As contagens DEVEM ser sempre por conexão. O total de conexões ou Items NÃO DEVE ser
  somado ou apresentado como total de contas ou cartões.
- **FR-037**: Enquanto a importação estiver pendente, o resumo DEVE mostrar o último estado
  conhecido e indicar que o resultado será atualizado ao concluir, sem exigir atualização manual e
  sem prometer tempo real.
- **FR-038**: Estados de ação necessária, erro temporário, importação parcial, vazio e desconhecido
  DEVEM ter explicação em linguagem simples, próximo passo e indicação do que foi preservado.
- **FR-039**: O resumo DEVE ser compreensível sem abrir detalhes técnicos; códigos de diagnóstico
  podem existir apenas em seção secundária.

**Administração da conexão**

- **FR-040**: Cada conexão DEVE permitir definir um nome de exibição local e restaurar o nome
  original da instituição. A alteração NÃO DEVE mudar o nome no provedor nem o vínculo da conexão.
- **FR-041**: O cartão da conexão DEVE mostrar nome, estado, ação necessária quando houver,
  consentimento/autorização quando disponível, última tentativa, último sucesso, cobertura e
  situação da importação.
- **FR-042**: Quando a autorização mudar, a pessoa DEVE poder atualizar o código na mesma conexão.
  O novo código DEVE ser validado antes de substituir o anterior; um código inválido DEVE manter a
  autorização anterior, e o histórico local DEVE ser reconciliado sem duplicação.
- **FR-043**: “Desativar e manter dados” DEVE interromper novas sincronizações, retirar as contas
  importadas dos saldos correntes, preservar o histórico e manter a conexão visível como
  indisponível. Transações, faturas e relatórios históricos DEVEM permanecer consultáveis; a
  desativação NÃO DEVE apagar nem ocultar esses dados. A conexão DEVE poder voltar a sincronizar por
  nova autorização válida.
- **FR-044**: “Excluir conexão e dados” DEVE ser uma ação distinta e explícita, exigir confirmação e
  apagar os dados importados e o histórico operacional daquela conexão — jobs, execuções e vínculos
  —, preservando contas manuais, categorias, lançamentos manuais e demais conexões. Notas e
  categorizações feitas em transações importadas DEVEM ser preservadas como metadados históricos,
  sem manter ou recriar as transações apagadas e sem recompô-las em saldos ou relatórios correntes.
- **FR-045**: Os diálogos de desativação e exclusão DEVEM explicar, antes da confirmação, o que será
  mantido, o que será removido, o efeito nos saldos e relatórios e se a ação é reversível. Após a
  desativação, os históricos e relatórios DEVEM permanecer consultáveis, mesmo que as contas deixem
  de compor os saldos correntes. Na exclusão, a confirmação DEVE informar que as transações
  importadas serão apagadas e que notas e categorizações serão mantidas apenas como metadados
  históricos. A opção segura (desativar) DEVE ser apresentada como padrão, e a exclusão deve exigir
  escolha deliberada.
- **FR-046**: O aviso de limite DEVE mostrar quantidade usada, limite total e data de referência,
  explicar que o limite é da modalidade/conector Meu Pluggy e não um limite interno de contas ou
  cartões, e oferecer ação quando o limite for atingido. Conexões desativadas/indisponíveis
  (`ITEM_UNAVAILABLE`) NÃO DEVEM ocupar vaga; conexões que exigem ação ou ainda podem ser
  reautorizadas (`INCOMPLETE`, `ACTIVE`, `SYNCING`, `SYNCED`, `CREDENTIAL_FAILURE`,
  `ACTION_REQUIRED`, `AUTHORIZATION_EXPIRED`) DEVEM ocupar vaga. A UI e os testes DEVEM usar essa
  regra.
- **FR-047**: Toda conexão, contagem, cobertura e ação de administração DEVE ser escopada pelo
  usuário autenticado. Acesso a recurso de outro titular DEVE responder como não encontrado, sem
  revelar existência.

**Estados, retomada e acessibilidade**

- **FR-048**: Cada etapa da jornada DEVE ter estados explícitos e acionáveis de carregamento, vazio,
  erro, pendente, parcial e sucesso, sem sugerir atualização em tempo real ou zero artificial, usando
  os rótulos canônicos da FR-053.
- **FR-049**: Ao reabrir a jornada, o sistema DEVE retomar apenas a última etapa incompleta e o
  contexto de origem. Credenciais já configuradas DEVEM ser reconhecidas; o Client Secret e o
  código da conexão não DEVEM ser restaurados nem armazenados no cliente e DEVEM ser redigitados.
  Um código já salvo em uma conexão existente permanece apenas mascarado.
- **FR-050**: Se a sessão expirar no meio da jornada, a pessoa DEVE ser conduzida ao login sem que
  nenhum segredo permaneça na tela; após autenticar, ela PODE retomar a jornada ou reiniciá-la com
  indicação clara.
- **FR-051**: A jornada DEVE ser responsiva, operável por teclado e leitor de tela, atender WCAG 2.1
  AA, gerenciar foco ao abrir/fechar etapas e diálogos, não depender exclusivamente de cor e manter
  alvos de toque de pelo menos 44 px no mobile.
- **FR-052**: Cada etapa DEVE ter uma única CTA primária, com divulgação progressiva do conteúdo
  avançado e sem cards aninhados, ações concorrentes ou redundância que aumentem a carga cognitiva.
- **FR-053**: A jornada DEVE reutilizar os estados existentes de integração, conexão, qualidade e
  importação, sem criar uma máquina de estados paralela, e apresentá-los com os seguintes rótulos
  canônicos e um único próximo passo associado: “Configuração incompleta”, “Credenciais inválidas”,
  “Código inválido”, “Limite do conector atingido”, “Ação necessária”, “Importação inicial em
  andamento”, “Importação parcial”, “Conexão pronta”, “Erro temporário”, “Dados não informados” e
  “Sem dados encontrados”. “Conexão pronta” significa conexão utilizável e sem ação pendente;
  frescor e cobertura continuam dimensões separadas.

### Key Entities *(include if data involved)*

- **Instituição conectada**: conexão entre o usuário e uma autorização/Item do Meu Pluggy. Possui
  identificador local estável, código mascarado, nome da instituição, nome de exibição local, estado,
  consentimento/autorização, timestamps, contagens de contas e cartões e resumo de cobertura.
- **Configuração Meu Pluggy**: credenciais pessoais da aplicação. Possui Client ID mascarado, Client
  Secret write-only, estado da integração, limite do conector, quantidade de conexões e data de
  referência do limite.
- **Conta ou cartão importado**: conta financeira ou cartão associado a uma conexão, com origem
  importada ou manual. A F02 não altera a semântica financeira, os saldos ou as faturas.
- **Resultado da importação**: estado da tentativa e da conclusão, contagens, produtos cobertos,
  erros sanitizados e timestamps das três dimensões temporais.
- **Metadados históricos de exclusão**: notas e categorizações preservadas após a exclusão de uma
  conexão, sem transações ativas, vínculos operacionais ou efeito em saldos e relatórios correntes.
  São mantidos enquanto a conta existir, entram na exportação de privacidade e são apagados com a
  conta.
- **Jornada de conexão**: sequência de etapas com origem, progresso, etapa atual e estado
  retomável. Apenas etapa e contexto são lembrados no cliente; Client Secret e código da conexão
  não são armazenados e precisam ser redigitados.
- **Limite do conector**: quantidade máxima de conexões da modalidade Meu Pluggy, data de referência
  e regra de ocupação de vaga.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Pelo menos 90% das pessoas em teste de usabilidade conseguem concluir a primeira
  conexão com um Item válido, partindo de Contas, Cartões ou Dashboard vazio, sem ajuda externa.
- **SC-002**: O tempo mediano entre a CTA “Conectar instituição” e a conexão criada com importação
  inicial iniciada é de até 3 minutos quando as credenciais já estão configuradas e de até 8 minutos
  quando é necessário configurá-las, excluindo o tempo de espera do provedor.
- **SC-003**: 100% das tentativas com Item inválido, malformado, de outra aplicação ou ID de conta
  resultam em zero conexões criadas e zero registros importados.
- **SC-004**: Após o envio de um Item válido, 100% das pessoas conseguem navegar para outra área em
  até 5 segundos após a resposta de criação; nenhuma tela bloqueia a navegação enquanto a importação
  inicial estiver em andamento.
- **SC-005**: Pelo menos 95% das pessoas identificam, em até 30 segundos e sem abrir detalhes
  técnicos, a instituição, a quantidade de contas, a quantidade de cartões, a cobertura, a
  sincronização do provedor e a conclusão da importação local.
- **SC-006**: 100% dos testes de segurança verificam que o Client Secret e o Item ID integral não
  aparecem na interface, em persistência local no dispositivo, logs, telemetria, exportações ou
  respostas.
- **SC-007**: 100% dos fluxos de desativação e exclusão exibem consequências distintas antes da
  confirmação, e pelo menos 95% das pessoas em teste identificam corretamente qual ação preserva o
  histórico, qual apaga as transações importadas e o que acontece com notas e categorizações.
- **SC-008**: Pelo menos 95% das pessoas em teste identificam que o limite exibido é da modalidade
  Meu Pluggy, não um limite interno de contas ou cartões, e sabem como liberar uma vaga.
- **SC-009**: 100% das etapas da jornada passam nos testes automatizados de acessibilidade WCAG 2.1
  AA aplicáveis, na navegação por teclado e na leitura por leitor de tela, sem perda de foco ou ação
  inacessível.
- **SC-010**: 100% das conexões com importação inicial em andamento exibem um estado visível até a
  conclusão, sem conexão que desapareça ou fique sem próximo passo.
- **SC-011**: 100% dos cenários de resposta vazia, parcial, timeout, rate limit e falha de produto
  preservam os dados válidos anteriores e não exibem zero artificial.
- **SC-012**: O volume de contatos de suporte sobre “onde conectar a instituição” e “qual código usar”
  reduz em pelo menos 50% após 60 dias da entrega, comparado à medição de referência dos 30 dias
  anteriores.

## Assumptions

- O fluxo pessoal Meu Pluggy continua baseado em Item ID fornecido pelo usuário. Pluggy Connect
  comercial, Connect Token, descoberta automática de Items e criação de Item por endpoint não estão
  disponíveis e não serão presumidos.
- A pessoa possui uma conta Meu Pluggy, conecta a instituição no ambiente do provedor e autoriza a
  leitura; o Delta não coleta senha bancária nem intermedeia a autorização.
- A autenticação, o isolamento por usuário, a criptografia, a validação de credenciais, a fila de
  importação, o scheduler, o retry, a deduplicação e a remoção com/sem histórico existentes são
  reutilizados.
- A semântica de qualidade, frescor e cobertura definida na F01 é a referência para os rótulos e
  estados da F02; a F02 não redefine o significado dos timestamps.
- A importação inicial usa a leitura dos dados já disponibilizados pelo provedor. Não há promessa de
  atualização imediata da instituição; a cadência suportada é a vigente, atualmente diária.
- O limite do conector é externo, pode mudar e é exibido com data de referência. A regra vigente de
  que conexões indisponíveis não ocupam vaga é preservada.
- A visão central pode evoluir a página de integração existente; não haverá uma segunda página ou
  uma segunda fonte de verdade para conexões.
- A F02 entrega uma interface web responsiva; aplicativo nativo e notificações por e-mail/push não
  fazem parte desta feature.
- A importação pode terminar depois que a pessoa sai da tela; não há notificação externa no escopo.
- Os testes usam dados sintéticos e mocks do provedor; nenhuma chamada real à Pluggy, nenhum segredo
  real e nenhum dado financeiro real são usados em testes, screenshots ou evidências.
- Se uma contagem separada de contas/cartões ou um estado de importação inicial exigir extensão do
  contrato, a extensão seguirá `G7` e será limitada à capacidade real; nenhum endpoint de descoberta
  será inventado.
- A retenção e a exclusão de dados seguem a política de privacidade vigente; a F02 inclui a
  preservação backend de metadados históricos de exclusão, com migration aditiva, exportação de
  privacidade e expurgo com a conta.

## Out of Scope

- Integração comercial com Pluggy Connect, Connect Token, criação de Item pelo Delta ou descoberta
  automática de Items.
- Novo provedor de Open Finance ou substituição do Meu Pluggy.
- Alteração da cadência de sincronização, da fila, do scheduler, do retry, da deduplicação, da
  reconciliação ou dos estados de `sync_job`/`sync_run`.
- Redesenho de navegação e Dashboard (F03), busca e categorização de transações (F04), UX de contas,
  cartões e faturas (F05), orçamento (F06), recorrência (F07), webhooks (F08) e observabilidade
  (F09).
- Alteração de cálculos financeiros, saldos, faturas, investimentos, patrimônio ou metas.
- Cadastro em lote de vários Items em uma única jornada.
- Compartilhamento de conexões entre usuários ou uso de credenciais de outra pessoa.
- Preenchimento automático do código da conexão, leitura de QR Code ou integração direta com o
  dashboard do provedor.
- Edição do nome da instituição no provedor; o nome local é apenas de exibição no Delta.
- Notificações por e-mail, push ou mensageria sobre o fim da importação.
- Promessa de atualização bancária imediata, tempo real ou cobertura garantida de todos os produtos.
