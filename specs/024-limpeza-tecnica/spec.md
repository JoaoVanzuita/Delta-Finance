# Especificação F18 — Limpeza técnica

**Feature** `024-limpeza-tecnica` · **Data** 08/12/2026 · **Estado** Especificada · **Dependência** F11, F12, F13 e F21.

O titular quer o mesmo produto de sempre, com uma diferença de fundo: o que as fases anteriores tornaram obsoleto deixa de existir. Esta entrega aposenta as rotinas de reparo histórico que só existiam para rodar uma vez por base, unifica a área interna que cuida de credenciais, conexões, sincronização e qualidade, impede que o mesmo banco seja conectado duas vezes no mesmo titular e retira as telas antigas de reconciliação e de listagem de faturas, mantendo os endereços existentes resolvendo. Fora a recusa da segunda conexão do mesmo banco, nada visível muda. [Plano técnico, F18](../../docs/plans/Delta%20Finance%20%E2%80%94%20Plano%20t%C3%A9cnico%20de%20implementa%C3%A7%C3%A3o%20%28simplifica%C3%A7%C3%A3o%29.md#f18--limpeza-técnica)

## Cenários de uso e aceitação

### US1 — Nenhum reparo histórico precisa ser executado à mão (P1, MVP)

Quem opera o produto convive hoje com nove rotinas de manutenção que existem apenas para aplicar um reparo de dados uma única vez. Cada uma nasce desligada, ligada por propriedade, com modo simulado, conta de referência e janela de meses informados por ambiente, e continua no produto depois de cumprir o papel. Quem opera precisa conferir manualmente se a rotina rodou em cada base, e quem mantém o produto carrega para sempre um caminho de execução que não deveria mais existir. **Teste independente:** iniciar a aplicação sem nenhuma propriedade de manutenção habilitada e comparar uma base que já recebeu os reparos com uma base nova migrada do zero: os dados resultantes são equivalentes e não existe mais desvio de execução manual disponível.

1. Cada uma das nove rotinas tem registro datado de execução não simulada em produção e em desenvolvimento, com versão, resultado e quantidade de registros afetados.
2. Após a entrega não existe rotina de manutenção no produto: nenhuma propriedade de ativação, modo simulado, serviço de reparo ou teste correspondente permanece.
3. Uma base que ainda não recebeu um reparo recebe o mesmo efeito por migração versionada, reaplicável sem duplicar, sem apagar e sem reescrever dados já corretos.
4. Um reparo convertido em migração não depende de parâmetro informado manualmente por ambiente: a regra equivalente é derivada dos próprios dados.
5. Quando a conversão em migração não for possível sem mudar o significado do reparo, a rotina permanece e a exceção fica registrada com motivo, responsável, prazo e plano de correção.
6. Nenhum valor de saldo, fatura, patrimônio, proventos ou total de análise muda por causa da aposentadoria das rotinas.

### US2 — Meu banco aparece uma vez só (P1)

Quem conecta contas espera que o mesmo banco não apareça duas vezes no produto. Hoje é possível cadastrar um segundo item da instituição que já está conectada no mesmo titular, o que consome cotas do Open Finance, duplica contas e obriga a conferir dois painéis para o mesmo banco. **Teste independente:** cadastrar uma conexão de um banco e tentar cadastrar um segundo item do mesmo banco, com o mesmo titular, e depois repetir com outro titular.

1. Cadastrar um item de uma instituição que já tem conexão ativa do mesmo titular é recusado com erro próprio e texto que explica o efeito nas cotas do Open Finance.
2. A recusa indica o caminho correto quando o objetivo é renovar consentimento ou trocar o identificador do item: a reconexão do item existente, que continua funcionando sem perda de histórico.
3. A mesma recusa vale ao alterar o identificador de uma conexão existente para uma instituição que já está ativa em outro item do titular.
4. Conexões indisponíveis ou removidas na origem não bloqueiam a instituição, e nenhuma conexão de outro titular influencia a decisão.
5. Uma base que já tem dois itens da mesma instituição continua funcionando: a regra vale para novos cadastros e para novas trocas de identificador, sem remover nem mesclar o que já existe.
6. Contas, cartões, transações, faturas e patrimônio dos itens já conectados ficam intactos após uma recusa.
7. Cada sincronização registra o consumo estimado de cotas por conexão, para diagnóstico, sem guardar nem exibir credencial, identificador do item ou dado financeiro em claro.

### US3 — Links e favoritos antigos continuam abrindo a tela certa (P2)

Quem guardou um endereço de reconciliação, de cartões, do histórico de faturas ou do detalhe de uma fatura precisa continuar chegando ao destino atual depois que as telas antigas deixarem de existir. Remover tela é seguro; remover endereço não é. **Teste independente:** percorrer o inventário de endereços antigos, incluindo favoritos de fatura com mês, item e pagamento, e conferir que cada um resolve para a tela equivalente, sem erro e sem tela vazia.

1. Os endereços antigos de reconciliação, cartões, histórico de faturas e detalhe de fatura continuam resolvendo por redirecionamento para o destino atual, preservando mês e parâmetros relevantes.
2. Um favorito de fatura inexistente responde como não encontrado, com caminho de volta, e nunca redireciona para um cartão arbitrário.
3. As telas antigas de reconciliação e de lista de faturas deixam de existir no produto, sem rota, link ou importação remanescente.
4. A navegação permanece com cinco destinos de rotina e Configurações no menu do avatar; a navegação em grupos e o menu lateral móvel não existem em nenhum ponto do produto.
5. Os gráficos de evolução e de categorias continuam disponíveis em "Ver análise" ou saem, conforme decisão registrada com base no uso observado; nenhuma outra tela depende deles.
6. Nenhum endereço novo é introduzido nesta entrega além dos redirecionamentos já existentes.

### US4 — Uma só área de conexão bancária para manter (P2)

Quem mantém o produto paga hoje o custo de duas áreas com responsabilidades sobrepostas: as credenciais de um lado, e conexões, sincronização e qualidade do outro, ligadas por adaptadores e eventos internos. Cada mudança em conexão precisa ser feita em dois lugares. Unificar reduz o custo de cada fase futura sem alterar contrato público, dados guardados ou comportamento observável. **Teste independente:** percorrer cadastro, sincronização, consulta de qualidade, renomeação e remoção de conexão antes e depois da unificação, comparando respostas públicas e dados armazenados.

1. Credenciais da integração, conexões, sincronização e qualidade passam a viver numa única área interna, sem camada de adaptação entre elas.
2. Os endereços públicos e os formatos de resposta de integração e conexões permanecem idênticos: nenhum cliente, tela ou automação precisa mudar.
3. Os dados guardados continuam legíveis sem migração de conteúdo, e nenhuma sincronização muda de resultado, de ordem de importação ou de classificação de erro.
4. As regras de fronteira entre módulos refletem a nova área e continuam barrando dependência cruzada indevida, ciclo entre módulos e consulta financeira sem escopo de titular.
5. As operações públicas que perderam o último consumidor na entrega anterior são removidas do contrato publicado nesta entrega, depois de terem sido sinalizadas como obsoletas.

### US5 — A documentação descreve o produto que existe (P3)

Quem chega ao projeto hoje encontra descrição de telas que não existem mais, de termos substituídos e de rotinas de manutenção. **Teste independente:** percorrer `docs/features.md`, `docs/screens.md`, a seção Funcionalidades do README e o mapa telas ↔ funcionalidades, verificando cada endereço citado.

1. A documentação de funcionalidades, de telas e a seção Funcionalidades do README descrevem os seis destinos atuais e nenhuma tela removida.
2. O mapa telas ↔ funcionalidades cobre os seis destinos, e cada endereço citado resolve no produto.
3. A documentação não menciona rotinas de manutenção, telas antigas nem os termos substituídos na fase anterior.

### Casos de borda

- Uma base recebeu alguns reparos e outros não: a decisão de converter em migração é por rotina e por base, não em bloco.
- Um reparo dependia de janela de meses ou de conta de referência informados por propriedade: a conversão precisa derivar esses parâmetros dos dados, ou a rotina permanece como exceção registrada.
- Uma migração de reparo é reaplicada sobre dados já corrigidos pelo titular depois da execução original: precisa preservar a correção e não reescrever o valor.
- Já existem dois itens da mesma instituição no titular antes da regra: ambos continuam funcionando e nenhuma consolidação automática acontece.
- A instituição do item não é informada pelo provedor: a verificação de duplicidade não bloqueia o cadastro e não inventa instituição.
- Dois cadastros do mesmo banco chegam simultaneamente: apenas um é aceito, e o outro recebe a mesma recusa da regra, não um erro interno.
- Consulta da instituição falha durante o cadastro: a falha já tratada hoje continua sendo a resposta, e a nova recusa não substitui erro de credencial, consentimento ou limite de conexões.
- O provedor devolve o mesmo itemId já conectado: a recusa por item repetido, que já existe, continua tendo precedência sobre a recusa por instituição.
- Favorito de fatura aponta para cartão excluído ou de outro titular: resposta de não encontrado, indistinguível entre os dois casos.
- Endereço antigo com mês em formato inválido: assume o mês corrente, como hoje, sem erro na tela.

## Requisitos

### Requisitos funcionais

- **FR-001** Registrar, para cada uma das nove rotinas de manutenção, a data, a versão e o resultado da execução não simulada em produção e em desenvolvimento, em decisão arquitetural publicada no repositório.
- **FR-002** Remover as nove rotinas de manutenção, seus serviços de reparo, as propriedades de ativação, os modos simulados e os testes associados, de modo que nenhuma classe de manutenção permaneça no produto.
- **FR-003** Quando uma base não tiver recebido o reparo, converter a rotina em migração versionada equivalente, idempotente e sem dependência de parâmetro por ambiente, antes de removê-la.
- **FR-004** Manter a rotina e registrar a exceção, com motivo, responsável, prazo e plano de correção, apenas quando a conversão em migração não puder preservar o significado do reparo.
- **FR-005** Rejeitar o cadastro de conexão cuja instituição já tenha conexão ativa do mesmo titular, com código de erro próprio e mensagem que explique o efeito nas cotas do Open Finance.
- **FR-006** Aplicar a mesma rejeição à alteração do identificador de uma conexão existente quando a nova instituição já estiver ativa em outro item do titular.
- **FR-007** Preservar o fluxo de reconexão que troca o identificador do item da mesma instituição, sem tratá-lo como duplicidade e sem perda de histórico.
- **FR-008** Avaliar apenas conexões ativas do próprio titular na verificação de duplicidade, ignorando conexões indisponíveis ou removidas na origem e nunca considerando outro titular.
- **FR-009** Não bloquear o cadastro quando a instituição do item não for conhecida, mantendo as demais validações de conexão com a precedência que têm hoje.
- **FR-010** Registrar o consumo estimado de cotas por conexão em cada sincronização, para diagnóstico, sem ampliar dados sensíveis expostos em registro, resposta ou log.
- **FR-011** Unificar credenciais de integração, conexões, sincronização e qualidade numa única área interna, eliminando os adaptadores e eventos internos que hoje as ligam.
- **FR-012** Preservar integralmente os endereços públicos, os formatos de resposta e os dados já armazenados de integração e de conexões, sem exigir mudança em clientes nem migração de conteúdo.
- **FR-013** Atualizar as regras de fronteira entre módulos para refletir a área unificada, mantendo a proibição de dependência cruzada indevida, de ciclo entre módulos e de consulta financeira sem escopo de titular.
- **FR-014** Remover as telas antigas de reconciliação e de lista de faturas, mantendo seus endereços resolvendo por redirecionamento para o destino atual, com mês e parâmetros relevantes preservados.
- **FR-015** Preservar favoritos e links profundos de fatura, incluindo mês, item, pagamento e retorno, e responder como não encontrado, sem redirecionamento arbitrário, quando a fatura não existir ou não pertencer ao titular.
- **FR-016** Manter a navegação com cinco destinos de rotina e Configurações no menu do avatar, garantindo que a navegação em grupos e o menu lateral móvel não existam mais.
- **FR-017** Decidir, com base no uso observado, a permanência dos gráficos de evolução e de categorias em "Ver análise", registrando a decisão na documentação da entrega.
- **FR-018** Remover do contrato publicado as operações que perderam o último consumidor na entrega anterior, atualizando tipos publicados e verificação de contrato na mesma entrega.
- **FR-019** Atualizar a documentação de funcionalidades, de telas, a seção Funcionalidades do README e o mapa telas ↔ funcionalidades para os seis destinos.
- **FR-020** Manter intactos saldos, faturas, patrimônio, proventos e totais de análise em todas as áreas desta entrega, para os mesmos recortes, ao centavo.
- **FR-021** Restringir toda consulta, alteração e remoção ao titular autenticado, respondendo a recurso de outro titular como inexistente, sem revelar existência.
- **FR-022** Entregar cada uma das cinco áreas como incremento independente, reversível isoladamente, sem exigir a reversão das demais.

### Entidades do produto

| Entidade | Significado |
| --- | --- |
| Rotina de manutenção | Reparo de dados históricos executado uma única vez por base, hoje dependente de propriedade, modo simulado e parâmetros por ambiente. |
| Registro de execução | Anotação datada do que cada rotina fez em cada base, com versão e resultado, usada para decidir entre aposentar ou converter em migração. |
| Migração de reparo | Versão aplicada automaticamente na abertura da base, que produz o mesmo efeito da rotina sem executar trabalho manual. |
| Conexão ativa | Item conectado e disponível do titular, única situação que conta para a regra de um banco por titular. |
| Instituição do item | Banco informado pelo provedor para um item conectado, base da verificação de duplicidade. |
| Cota do Open Finance | Limite de custo por conexão mantida, razão pela qual o mesmo banco não deve aparecer duas vezes. |
| Consumo estimado de cotas | Registro por sincronização que permite diagnosticar o custo de cada conexão. |
| Área de conexão bancária | Responsabilidade única que reúne credenciais, conexões, sincronização e qualidade. |
| Endereço legado | URL existente que continua resolvendo por redirecionamento para a tela atual, mesmo após a remoção da tela antiga. |
| Mapa telas ↔ funcionalidades | Documento que associa cada destino do menu às funcionalidades que o compõem. |

## Critérios de sucesso

- **SC-001** Depois da entrega, nenhuma rotina de manutenção precisa ser executada em nenhuma base, e o número de rotinas existentes no produto é zero. Cada base tem, para cada um dos nove reparos, um registro de execução datado ou uma migração aplicada, conferível em uma consulta.
- **SC-002** Uma tentativa de cadastrar ou de apontar um identificador para um banco já conectado no mesmo titular é recusada em 100% dos casos, com mensagem que identifica o banco e explica a razão, e a reconexão do item existente continua concluindo com sucesso.
- **SC-003** Todos os endereços antigos inventariados continuam resolvendo para a tela equivalente: nenhum responde erro, nenhum abre tela vazia e nenhum perde o mês de referência.
- **SC-004** A contagem de rotas, links e importações que apontam para as telas removidas é zero, e a suíte de verificação de contrato entre telas e destinos continua verde.
- **SC-005** Para os mesmos recortes, saldo, fatura, patrimônio, proventos e totais de análise são idênticos aos anteriores à entrega, ao centavo.
- **SC-006** A verificação completa do projeto passa sem nenhuma falha nova além das já conhecidas do baseline, incluindo as regras de fronteira entre módulos e a suíte de integração bancária.
- **SC-007** O menu oferece seis destinos, sendo cinco de rotina e Configurações no menu do avatar, e os testes ponta a ponta de navegação usam exclusivamente os destinos atuais.
- **SC-008** Em verificação com dois titulares, nenhuma consulta ou ação cruzada tem êxito e os totais de ambos permanecem iguais antes e depois.
- **SC-009** A documentação de funcionalidades, de telas, o README e o mapa telas ↔ funcionalidades citam apenas destinos existentes, com zero referências a telas removidas, rotinas de manutenção ou termos substituídos.

## Premissas e limites

As fases anteriores já entregaram o que esta entrega pressupõe: a navegação plana com seis destinos e Configurações no avatar (F11), a página única de cartão e fatura com os redirecionamentos de `/cards/:id/invoices` e `/invoices/:id` (F12), a confirmação automática de correspondências com `/reconciliation` redirecionando para a lista filtrada (F13) e a remoção das áreas de detalhe técnico, aba Aportes, saldos reservados e faturas manuais em cartão importado (F21). Portanto, "aposentar telas antigas" significa apagar o que já não é alcançável, não reescrever o roteamento.

As rotinas de manutenção nasceram desligadas e ligadas por propriedade; a aposentadoria depende de evidência de execução por base, não de suposição. Onde a evidência não existir, a conversão em migração é o caminho preferido, e a permanência da rotina é a exceção documentada, conforme a governança da constituição.

A unificação da área de conexão é interna: nenhum endpoint, payload, campo armazenado ou comportamento de sincronização muda de significado. A regra de um banco por titular vale daqui em diante e não reorganiza o que já está conectado; mesclar itens existentes e migrar dados entre eles fica fora desta entrega.

A remoção física de tabelas e colunas que perderam uso, a remoção dos dados históricos preservados pela entrega anterior e a evolução do patrimônio sem captura manual pertencem a uma fase posterior, anunciada e com migração própria, e não são pré-requisito para esta entrega.

A decisão sobre os gráficos de evolução e de categorias depende de uso observado; na ausência de evidência suficiente no momento da entrega, eles permanecem em "Ver análise" e a decisão fica registrada como pendência com data de revisão.
