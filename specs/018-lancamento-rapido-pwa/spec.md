# Especificação — Lançamento rápido e PWA

**F14 · 018-lancamento-rapido-pwa · 06/12/2026 · Planejada**
Origem e dependência — [plano técnico de simplificação, fase 3](<../../docs/plans/Delta Finance — Plano técnico de implementação (simplificação).md>) e [navegação da F11](../015-navegacao-seis-destinos/spec.md).

## Cenários de uso e aceitação

### US1 · Registrar uma despesa, receita ou transferência sem sair da tela (P1)

Uma pessoa que acabou de pagar um café pode registrá-lo enquanto consulta o Início, sem navegar até Transações. O mesmo caminho atende uma receita e uma transferência entre contas próprias.

1. **Dado** um titular em qualquer destino autenticado, **quando** toca “+” no celular, escolhe “Novo” no computador ou pressiona N fora de um campo, **então** um único painel de lançamento se abre sobre a tela atual, com Despesa selecionada e data de hoje.
2. **Dado** um café de R$ 12,50, **quando** o titular informa descrição, valor e conta e salva sem categoria, **então** vê a confirmação, retorna ao contexto anterior e encontra uma despesa de R$ 12,50 no período correto. Receita produz uma entrada de mesmo valor.
3. **Dadas** duas contas próprias ativas de mesma moeda, **quando** o titular registra uma transferência, **então** há uma saída na origem e uma entrada no destino, vinculadas entre si. A variação de receitas e despesas consolidadas é zero. Se uma conta for importada, o painel explica, antes de salvar, que o saldo exibido continua sendo o informado pelo banco.
4. **Dado** que a resposta se perdeu ou houve um toque repetido, **quando** o titular repete o mesmo envio, **então** aparece uma única movimentação econômica. Após o sucesso, o titular pode iniciar outro café de valor e descrição idênticos como novo lançamento.

**Teste independente** — A partir de Início, registrar cada tipo, voltar à mesma tela e conferir os lançamentos e totais. Repetir o envio durante a confirmação e após simular perda da resposta.

### US2 · Reutilizar a última conta e continuar no formulário completo (P2)

Quem registra várias compras dispõe da última conta usada. Quem precisa corrigir uma compra ou fazer um ajuste pode aproveitar o que já digitou.

1. **Dado** um registro concluído na conta A, **quando** o mesmo titular abre o painel novamente no aparelho, **então** A aparece se ainda estiver disponível. Para uma transferência, A é a origem. Cancelar ou falhar em outra conta preserva a seleção anterior.
2. **Dado** um outro titular usando o mesmo navegador, ou uma conta salva que foi desativada, **quando** o painel abre, **então** só oferece contas ativas da sessão atual e pede seleção se a preferência for inválida.
3. **Dado** um rascunho com valor, conta, descrição, categoria e data, **quando** o titular abre “Mais opções”, **então** encontra os campos compatíveis preenchidos no formulário completo. Pode registrar reembolso, chargeback ou ajuste com as validações já existentes.

**Teste independente** — Alternar dois titulares, testar a conta arquivada e passar do painel a um ajuste com motivo. Conferir que houve uma única gravação após o envio final.

### US3 · Instalar o Delta e abrir diretamente um novo lançamento (P2)

No celular, o titular pode abrir o Delta pelo ícone instalado ou acessar “Novo lançamento” pelo atalho oferecido pelo sistema.

1. **Dada** uma instalação acessada por conexão confiável e navegador compatível, **quando** o titular instala o Delta e toca o ícone, **então** abre o Início em janela própria. A cor da interface acompanha o tema claro, escuro ou do sistema.
2. **Dado** o atalho “Novo lançamento”, **quando** ele é acionado, **então** o painel abre uma vez em Início. Se for necessário entrar, a autenticação vem primeiro. Fechar e atualizar preserva o Início.
3. **Dada** uma sessão que já consultou dados e abriu o painel, **quando** a rede fica indisponível, **então** a aplicação informa a indisponibilidade. Nenhum lançamento é confirmado ou enviado automaticamente ao reconectar. Sair da sessão limpa as cópias locais da interface mantidas para a instalação.

**Teste independente** — Instalar em aparelho compatível, abrir pelo ícone e pelo atalho com e sem sessão, alternar tema e rede, sair e verificar a limpeza.

### Casos de borda

- Valor vazio, zero ou inválido, descrição ausente, conta inativa, destino igual à origem ou de moeda diferente impedem o envio. Uma pessoa sem conta ativa recebe orientação para selecionar ou cadastrar uma conta.
- Digitar “n” em descrição ou busca, usar o teclado com outro diálogo aberto ou manter a tecla pressionada preserva a interação em andamento. O titular pode desativar o atalho de tecla única.
- Mudar o mês que está sendo consultado não muda o padrão “hoje” do novo lançamento. Cancelar restitui o foco e os filtros da tela de origem.
- Se o aparelho bloquear o armazenamento de preferências ou não oferecer instalação, ainda permite lançar pelo navegador quando há conexão com o Delta.

## Requisitos

### Requisitos funcionais

- **FR-001** — Disponibilizar a ação “+” no celular, “Novo” no cabeçalho no computador e atalho N nas telas autenticadas, sem aumentar o número de destinos da navegação. Oferecer acionamento acessível, fechamento por teclado e retorno ao contexto anterior.
- **FR-002** — Oferecer Despesa, Receita e Transferência, campos valor, descrição, categoria opcional, conta e data editável com padrão hoje no calendário de São Paulo. Transferência exige também conta de destino elegível do titular.
- **FR-003** — Registrar o fato financeiro segundo as regras do lançamento manual existente. Exibir aviso de conta importada e refletir os resultados nos saldos aplicáveis, histórico e consultas de totais. Transferências próprias têm efeito consolidado zero em receitas e despesas.
- **FR-004** — Tratar toque duplo, confirmação em andamento e repetição de um envio de resultado incerto como a mesma intenção. Mostrar sucesso somente após confirmação. Informar erro recuperável e preservar os dados da tentativa em memória enquanto a sessão e o formulário estiverem ativos.
- **FR-005** — Lembrar no aparelho a conta de origem do último lançamento manual concluído pelo titular. Validá-la entre as contas ativas da sessão. A escolha manual de categoria começa em branco.
- **FR-006** — Abrir o formulário completo em “Mais opções”, com os valores compatíveis já preenchidos e acesso a reembolso, chargeback, ajuste e seus campos específicos. Preservar o acesso direto existente ao formulário completo.
- **FR-007** — Permitir instalar o Delta com nome e ícone próprios, inclusive ícone adaptável. Abrir em Início em janela independente e sincronizar a cor da interface instalada com o tema.
- **FR-008** — Oferecer o atalho instalado “Novo lançamento” onde o sistema o suporta. Retomar a intenção de abrir o painel após autenticação e consumi-la uma única vez.
- **FR-009** — Reservar o armazenamento da instalação aos arquivos públicos da interface. Dados de sessão, contas, transações e rascunhos ficam fora dele. Remover o cache estático da instalação ao sair. Em indisponibilidade, informar o estado e permitir nova tentativa explícita.
- **FR-010** — Restringir contas, categorias e comandos ao titular autenticado. Tratar descrições, valores e dados de conta como dados financeiros privados e respeitar a máscara de valores nas confirmações e telas de consulta.

### Entidades principais

| Entidade | Significado |
| --- | --- |
| Lançamento manual | Fato com tipo, conta, valor, moeda, descrição, data e eventual categoria. Transferências têm origem e destino. |
| Intenção de registro | Uma decisão de salvar, que pode exigir mais de uma tentativa até o titular receber confirmação. |
| Preferência da última conta | Referência local por titular à origem do último registro bem-sucedido. |
| Instalação | Ícone, janela própria, atalho de criação e arquivos públicos necessários para apresentar a interface. |

## Critérios de sucesso

- **SC-001** — Abrir o painel a partir de cada um dos seis destinos da F11 em uma ação. Concluir uma despesa de R$ 12,50 sem trocar de página e sem perder filtros ou mês de origem.
- **SC-002** — Nos testes de envio repetido existem exatamente um lançamento de receita/despesa ou um par de transferência. A transferência de R$ 100 tem efeito de R$ 0,00 nas receitas e despesas consolidadas. Os totais coincidem com os do formulário completo para os mesmos dados.
- **SC-003** — Em dois perfis no mesmo aparelho, zero seleções herdadas do outro titular. Os três movimentos avançados seguem acessíveis por “Mais opções”.
- **SC-004** — Em ambiente de instalação compatível, o ícone abre o Início, o atalho abre exatamente um painel e os dois temas acompanham a preferência. O fluxo de lançamento é utilizável a 375 px e por teclado.
- **SC-005** — Após consultar dados, lançar e sair, há zero respostas financeiras armazenadas pela instalação, zero envios enfileirados offline e zero caches do shell da aplicação restantes no término do logout.

## Premissas e limites

A F14 depende da navegação autenticada da F11 e do registro manual já disponível. A versão planejada adota categoria manual em branco, opção prevista no roteiro. A instalação depende do suporte do navegador e de uma origem confiável. O lançamento precisa de conexão com o servidor Delta, inclusive se a integração bancária estiver indisponível. O Delta registra movimentações e não executa operações no banco.
