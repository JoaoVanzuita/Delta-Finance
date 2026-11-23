# Contrato — Jornada e componentes de instituições conectadas (F02)

**Feature**: `specs/004-connected-institutions-journey`
**Data**: 2026-11-23
**Status**: proposta para implementação

Este documento define o contrato de produto/UI da F02. Ele complementa o
contrato de API em [`connections-api.md`](./connections-api.md) e o modelo em
[`../data-model.md`](../data-model.md).

## Rotas

| Rota | Papel | Compatibilidade |
| --- | --- | --- |
| `/settings/integration` | Página central “Instituições conectadas”; configuração Meu Pluggy em seção avançada. | Rota existente preservada. |
| `/settings/integration/connect` | Wizard de conexão, página inteira, dentro de `SettingsLayout`. | Rota nova; links antigos para `/settings/integration` continuam válidos. |

Nenhuma rota existente é removida. A navegação de Configurações passa a exibir
“Instituições” (rótulo curto) e a página mantém o título “Instituições
conectadas”.

### Parâmetros de URL do wizard

| Parâmetro | Valores | Persistência | Regra |
| --- | --- | --- | --- |
| `from` | `accounts`, `cards`, `dashboard`, `settings` | URL | Contexto de retorno; nunca contém dado sensível. |
| `step` | `intro`, `credentials`, `code` | URL | Etapa não sensível; normalizada conforme credenciais configuradas. |

- `submitting` não vai para a URL.
- Client Secret, Item ID e Client ID digitado nunca vão para a URL.
- Se `step=credentials` e as credenciais já estiverem configuradas, normalizar
  para `code`.
- Se `step=code` e as credenciais não estiverem configuradas, normalizar para
  `credentials`.
- O botão voltar do navegador deve respeitar a etapa anterior, sem perder o
  contexto.

## Entradas contextuais

| Contexto | Estado | CTA primária | Ações secundárias |
| --- | --- | --- | --- |
| Contas | Qualquer | “Conectar instituição” no cabeçalho. | “Nova conta manual”; “Ver cartões”; “Gerenciar conexões” quando houver dados. |
| Cartões | Qualquer | “Conectar instituição” no cabeçalho. | “Ver contas”. |
| Dashboard | Sem conexões e sem dados importados | “Conectar instituição” no estado vazio. | Nenhuma CTA concorrente. |
| Dashboard | Com dados | Sem nova CTA primária; o caminho continua por Contas/Cartões. | Ações atuais preservadas. |
| Página central | Qualquer | “Conectar instituição”. | Configuração Meu Pluggy recolhível; ações por conexão. |

Todas as entradas usam o mesmo componente `ConnectInstitutionLink` e a mesma
rota, com `from` correspondente.

## Componentes

### `ConnectedInstitutionsPage`

Evolução de `IntegrationSetupPage`.

**Estrutura**:

1. `PageHeader` com título “Instituições conectadas”, descrição em linguagem de
   produto e CTA primária “Conectar instituição”.
2. `ConnectionCreatedBanner` quando `?connected=1`: confirma o cadastro e
   informa que a importação inicial pode continuar em segundo plano.
3. `ConnectionResultSummary` para a conexão recém-criada/última conexão
   selecionada, com contagens, cobertura, frescor e importação. O ID interno da
   conexão recém-criada pode vir em `location.state` (não em URL/storage) para o
   resumo; se ausente após reload, a lista é a fonte de verdade.
4. `ConnectionsList`/`InstitutionConnectionCard` com nome, estado, cobertura,
   timestamps, limite e ações.
5. `SyncStatusPanel` existente, ajustado para a hierarquia da página.
6. `AdvancedPluggyCredentialsSection` recolhível: Client ID mascarado, status,
   limite, data de referência e ação de revisar credenciais.
7. `CredentialsDialog` existente para revisão de credenciais a partir da seção
   avançada.

**Estados**: carregando, erro de integração, erro de conexões, sem conexões,
limite atingido, conexão com ação, importação pendente/parcial, histórico vazio.
Cada estado tem próximo passo; nenhum mostra zero artificial.

**Query keys reutilizadas**: `integration`, `connections`, `syncStatus`,
`syncRuns`, `connectionQuality(id)`. A invalidação usa
`invalidateIntegrationViews`.

### `ConnectionOnboardingWizard`

Componente de página inteira em `/settings/integration/connect`.

**Contrato de etapas**:

| Etapa | Quando | Conteúdo obrigatório | CTA primária | Saída |
| --- | --- | --- | --- | --- |
| `intro` | Sempre no início. | Explicar que a autorização acontece no Meu Pluggy, que o Delta lê os dados autorizados, que não executa pagamentos e que a atualização ocorre na cadência do provedor. Explicar que a pessoa precisará do código da conexão. | “Continuar” | `credentials` se faltarem credenciais; senão `code`. |
| `credentials` | Credenciais ausentes. | `AdvancedPluggyCredentialsSection` com Client ID, Client Secret write-only, validação antes de salvar e aviso de que o segredo não será exibido depois. | “Salvar e continuar” | `code` após sucesso; permanece em erro se falhar. |
| `code` | Credenciais configuradas. | Instrução curta para autorizar no Meu Pluggy, copiar o código da conexão e não usar o ID da conta. Campo com exemplo/formato e limite verificado antes do envio; duplicidade é tratada na resposta do servidor. | “Validar e conectar” | `submitting`; erro permanece na etapa. |
| `submitting` | Enquanto o servidor valida/cria. | Estado de carregamento, sem promessa de tempo; navegação não bloqueada. | — | Página central com `?connected=1` em sucesso; erro volta a `code`. |

**Regras**:

- A introdução deve estar disponível novamente em “Como autorizar no Meu
  Pluggy” dentro da etapa de código; não pode ser uma etapa única e perdida.
- A etapa de credenciais não aparece como tarefa principal quando já está
  configurada; mostrar resumo compacto e link para revisar.
- O wizard não cria conexão sem validação do Item no servidor.
- O wizard não espera a importação inicial; após o `201`, navega para a página
  central.
- O wizard não usa `localStorage`/`sessionStorage`; o progresso é URL + estado
  React.
- Ao recarregar, a etapa é restaurada, mas Client Secret e Item ID são
  redigitados.
- Se a conexão já foi criada e a pessoa reenviar, `ITEM_ALREADY_CONNECTED` leva
  à lista central, sem duplicata.
- O limite é verificado antes da etapa de código e novamente no servidor.

### `OnboardingStepIndicator`

- `<ol>` com três etapas: “Entender”, “Credenciais” (quando aplicável),
  “Conectar”.
- `aria-current="step"` na etapa atual.
- Texto visível e não apenas cor.
- Não é um tablist; é progresso de fluxo.

### `AdvancedPluggyCredentialsSection`

Extraída do formulário de `CredentialsDialog`.

| Elemento | Regra |
| --- | --- |
| Client ID | Campo obrigatório; valor configurado exibido mascarado. |
| Client Secret | `SecretField`, `type=password`, `autoComplete=off`, write-only, limpo após salvar/fechar. |
| Validar sem salvar | Usa `POST /integrations/pluggy/validate`; não persiste. |
| Salvar credenciais | Valida antes de substituir; erro preserva a configuração anterior. |
| Estado configurado | Mostra Client ID mascarado e status; não reidrata segredo. |
| Segurança | Nenhum segredo em URL, storage, log ou telemetria. |

### `ConnectionCodeStep`

| Elemento | Regra |
| --- | --- |
| Título | “Conectar instituição” ou “Informe o código da conexão”. |
| Instrução | Passos curtos para autorizar no Meu Pluggy e copiar o código; mencionar que o código identifica a autorização, não a conta/cartão. |
| Campo | `label` “Código da conexão”; ajuda secundária “Também chamado de Item ID”; exemplo fictício; aceita colar; `autoComplete=off`. |
| Erro | `aria-invalid`, `aria-describedby`, foco no campo; mensagem do servidor quando houver. |
| Limite | Se atingido, mostrar `ConnectionLimitNotice` e bloquear o envio com ação de administrar/remover. |
| Duplicidade | Se o servidor retornar `ITEM_ALREADY_CONNECTED`, mostrar estado “Instituição já conectada” e link para a lista central. |
| Ação | “Validar e conectar”; loading “Validando conexão…”. |

### `ConnectionResultSummary`

| Campo | Fonte | Regra |
| --- | --- | --- |
| Instituição | `Connection.institutionName`/`displayName` | Nome original e nome local, quando diferentes. |
| Contas encontradas | `quality.products[ACCOUNTS].resourceCount` | “não informado” se desconhecido; não usar `accountCount` como contas. |
| Cartões encontrados | `quality.products[CREDIT_CARDS].resourceCount` | “não informado” se desconhecido. |
| Cobertura | `quality.coverageState`/`coverageSummary` | Explicar que parcial/desconhecida não significa ausência. |
| Sincronização no provedor | `quality.providerLastUpdatedAt` | “não informado” quando nulo; nunca usar hora local. |
| Consulta do Delta | `quality.metadataCheckedAt` | Dimensão separada. |
| Importação local | `quality.lastImportCompletedAt/Status` | “em andamento” quando pendente; “parcial” quando aplicável. |
| Estado | `journeyState` | Rótulo canônico e próximo passo. |

O componente consulta `GET /connections/{id}/quality`; se a consulta falhar,
mostra o resumo disponível e um aviso de detalhe indisponível, sem inventar
contagens.

### `InstitutionConnectionCard`

| Elemento | Regra |
| --- | --- |
| Nome | `displayName` com fallback para `institutionName`; nome original visível quando personalizado. |
| Código | `itemIdMasked`; nunca integral. |
| Estado | Badge com `journeyState`; ação necessária em destaque. |
| Frescor/importação | “Sincronização no provedor”, “Consulta do Delta”, “Importação local”; nulos como “não informado”. |
| Contagens | `accountCount` rotulado “contas e cartões importados”; contagens separadas no detalhe/resultado. |
| Ações | “Verificar dados disponíveis”, “Ver qualidade e cobertura”, “Atualizar autorização”, “Renomear/restaurar”, “Remover”. |
| Limite | O aviso de limite é da modalidade/conector, com data de referência; não é limite de contas. |
| Ação necessária | `ConnectionIssueAction` com próximo passo específico (consentimento, autorização, credencial, Item). |

### `ConnectionLimitNotice` (variante compacta)

- Mostra `used`, `limit` e `checkedAt`.
- Texto: “X de Y conexões da modalidade Meu Pluggy, verificadas em <data>.”
- Explica que o limite não é a quantidade de contas/cartões.
- Quando atingido: “Limite atingido. Remova ou desative uma conexão para
  adicionar outra.”
- Quando não atingido: informativo, sem CTA concorrente.
- A regra de ocupação de vaga segue o backend; conexões indisponíveis não ocupam
  vaga quando aplicável.

### `ConnectionIssueAction`

Mapeia o estado/ação para uma ação única:

| Situação | Texto principal | Ação |
| --- | --- | --- |
| Consentimento/autorização expirada | “Reautorize a instituição no Meu Pluggy e atualize o código.” | “Atualizar autorização” |
| Credencial recusada | “Revise o Client ID e o Client Secret.” | “Revisar credenciais” |
| Item indisponível | “A conexão não está disponível; reconecte a instituição.” | “Atualizar autorização” |
| Erro temporário | “O provedor não respondeu; os dados anteriores continuam disponíveis.” | “Aguardar nova tentativa” / “Verificar dados disponíveis” |
| Importação pendente | “A importação inicial está em andamento.” | “Acompanhar” |
| Importação parcial | “Parte dos produtos foi importada; veja a cobertura.” | “Ver qualidade e cobertura” |

### `ConnectionCreatedBanner`

- Aparece após `?connected=1`.
- Texto: “Instituição conectada. A importação inicial pode continuar em segundo
  plano; você pode navegar.”
- Não promete tempo real.
- Link “Ver resultado” para o resumo da conexão.
- Fecha ao navegar ou após o usuário dispensar; não usar storage.

### `DashboardEmptyOnboarding`

- Só aparece quando não há conexões e não há dados importados.
- Título: “Comece conectando uma instituição”.
- Descrição curta: autorização no Meu Pluggy, leitura pelo Delta, atualização na
  cadência do provedor.
- CTA primária “Conectar instituição”; CTA secundária “Criar conta manual” se
  fizer sentido no contexto.
- Não substitui o Dashboard com dados; não cria uma segunda CTA primária.

## Estados canônicos na UI

| Rótulo | Componente/uso | Ação |
| --- | --- | --- |
| Configuração incompleta | Banner/etapa de credenciais | Configurar credenciais. |
| Credenciais inválidas | Etapa de credenciais/alerta | Revisar credenciais; anteriores preservadas. |
| Código inválido | Campo do código | Corrigir; nenhuma conexão criada. |
| Limite do conector atingido | Aviso de limite | Administrar/remover. |
| Ação necessária | Card/alerta | Reautorizar/atualizar código. |
| Importação inicial em andamento | Resultado/card | Navegar; acompanhar. |
| Importação parcial | Resultado/card | Ver cobertura. |
| Conexão pronta | Card | Usar dados; frescor separado. |
| Erro temporário | Card/alerta | Aguardar retry. |
| Dados não informados | Campos de timestamp/cobertura | Consultar detalhes. |
| Sem dados encontrados | Resultado/card | Verificar cobertura. |

## Acessibilidade e responsividade

- Um `h1` por página; etapas do wizard em `h2`; não usar heading para estilo.
- Foco no título da etapa após avançar/voltar; retorno ao gatilho ao sair.
- `aria-live="polite"` para mudança de etapa, validação, enfileiramento e
  resultado.
- Formulários com `label`, `aria-invalid`, `aria-describedby` e erro associado.
- Botões com alvo mínimo de 44 px; foco visível; navegação por teclado.
- Nenhuma informação depende só de cor; badges têm texto.
- Diálogos de remoção usam `Dialog` com foco preso, Escape e retorno de foco.
- Layout responsivo em 360, 390, 768, 1280 e 1440 px; temas claro/escuro.
- Testes `expectNoA11yViolations` e Playwright/axe nos estados principais.

## Regras de linguagem

- Primário: “instituição”, “conexão”, “conta”, “cartão”, “código da conexão”,
  “importação”, “cobertura”, “sincronização no provedor”.
- Secundário/ajuda: “Item”, “Item ID”, “Client ID”, “Client Secret”.
- Nunca na mensagem principal: `itemId`, `accountId`, `Connect Token`, nome de
  endpoint, header HTTP, payload, stack trace.
- “Atualização na instituição” não deve ser prometida; usar “sincronização no
  provedor” e “na cadência suportada, atualmente diária”.
- “Limite do conector” não é “limite de contas”.
- “Desativar” não é “excluir”; “excluir” apaga transações importadas e mantém
  notas/categorizações apenas como metadados históricos.
- “Conexão pronta” não significa “dados atualizados”; frescor é exibido em
  separado.

## Matriz de estados de tela

| Tela/etapa | Carregando | Vazio | Erro | Sucesso |
| --- | --- | --- | --- | --- |
| Página central | Skeletons/consulta | Sem conexões + CTA | Alerta com retry | Lista + resumo |
| Wizard intro | Consulta de credenciais | — | Erro de configuração | “Continuar” |
| Credenciais | Validação | — | Erro preservando anteriores | “Salvar e continuar” |
| Código | Verificação de limite | — | Campo/limite/duplicidade | “Validar e conectar” |
| Resultado | Qualidade carregando | Sem dados encontrados | Detalhe indisponível | Contagens/cobertura/frescor |
| Remoção | Ação em andamento | — | Erro sem apagar | Desativada/excluída |

## Critérios de aceite de UI

- A pessoa inicia a conexão em Contas, Cartões ou Dashboard vazio.
- A configuração avançada é acessível e não domina o fluxo diário.
- O código da conexão é solicitado com ajuda clara e nunca reexibido integral.
- O Client Secret é write-only e não sobrevive ao fechamento/recarregamento.
- A importação inicial não bloqueia a navegação.
- O resultado mostra instituição, contagens separadas, cobertura, frescor e
  importação local.
- Desativar e excluir têm consequências distintas e confirmação explícita.
- Teclado, leitor de tela, axe e responsividade passam nos testes.
