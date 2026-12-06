# F11 — Navegação em seis destinos

**Feature** `015-navegacao-seis-destinos` · **Criada em** 2026-12-05 · **Estado** Rascunho para implementação

O titular precisa consultar suas finanças, ajustar preferências e entender quando um banco precisa de atenção. A F11 reúne os caminhos existentes em seis destinos. Origem do escopo e dependência funcional: [plano técnico, fase 2](../../docs/plans/Delta%20Finance%20%E2%80%94%20Plano%20t%C3%A9cnico%20de%20implementa%C3%A7%C3%A3o%20%28simplifica%C3%A7%C3%A3o%29.md) e [Início, F10](../014-inicio-resultado-mes/spec.md).

## Cenários de uso e aceitação

### US1 — Encontrar uma área e retomar um favorito (P1)

Quem consulta o Delta todos os dias precisa reconhecer a mesma ordem de destinos no computador e no celular. Teste independente: partir do Início, visitar as quatro outras áreas de rotina e abrir um favorito em cada área reorganizada.

1. Com sessão ativa, ao abrir a navegação, o titular encontra Início, Transações, Contas e cartões, Planejamento e Investimentos nessa ordem. No computador ficam na lateral. Abaixo de 768 px ficam na barra inferior. O avatar no topo dá acesso ao sexto destino, Configurações.
2. Ao abrir Contas e cartões, o usuário encontra as duas listas e seus detalhes. Um favorito antigo da lista de cartões leva diretamente à seção Cartões e conserva o mês informado.
3. Ao abrir Planejamento, o usuário vê Orçamento e pode passar para Contas fixas ou Metas. Ao abrir Investimentos, pode consultar Patrimônio e retornar às posições, proventos e demais consultas já disponíveis. Favoritos, recarga e Voltar recuperam a área e a seleção correspondentes.
4. Havendo transferências a confirmar, o card de atenção do Início continua abrindo a fila existente. A pessoa pode concluir o fluxo habitual.

### US2 — Administrar pelo avatar (P2)

Quem configura uma instituição ou muda uma preferência precisa encontrar essas ações no mesmo lugar. Teste independente: abrir Configurações pelo avatar e por um favorito de regras, localizar a seção esperada e usar Voltar.

1. Ao entrar pelo avatar, o titular encontra Instituições, Categorias e regras, Preferências, Privacidade e Conta. Cada seção permite usar as ações existentes, inclusive conectar instituição e editar regras.
2. Ao seguir um link antigo para preferências, regras, conta ou conexão de instituição, a seção ou o passo solicitado abre em seu contexto. Na expiração da sessão, o conteúdo privado fica protegido em todos esses caminhos.

### US3 — Entender a atualização e agir (P2)

Quem vê um saldo precisa saber se pode confiar na data e onde corrigir um problema. Teste independente: abrir Início e Contas e cartões com o mesmo conjunto de bancos em cada condição abaixo.

1. Quando todos os bancos têm atualização confirmada nas últimas 36 horas e os dados estão completos, as telas mostram um selo discreto com o dia da atualização (“Atualizado hoje” ou “Atualizado ontem”, conforme a data). O detalhe continua disponível.
2. Quando um banco ultrapassa 36 horas, o selo amarelo identifica a instituição e o atraso, por exemplo “Nubank sem dados há 3 dias”. Ao acioná-lo, abre o detalhe dessa instituição.
3. Quando um banco exige ação, o selo vermelho mostra, por exemplo, “Reconectar Itaú”, mesmo se outro banco estiver atrasado. O detalhe permite chegar à ação correspondente.
4. Sem data confiável, em falha, com informação parcial ou somente contas manuais, o texto descreve a condição conhecida. O usuário consegue distinguir cada aviso pelo texto e acessar detalhes usando teclado.

### Casos de borda

- Exatamente 36 horas ainda pertence à janela de atualização. Na virada de data, usar o calendário de São Paulo. Se o instante dentro da janela cair antes de ontem, mostrar a data real.
- Uma conta vazia, o carregamento e uma falha bancária têm mensagens distintas. A navegação continua acessível com os dados locais disponíveis.
- Em 320 px, os cinco destinos podem ser acionados e a última ação da página alcançada sem sobreposição da barra. Ao redimensionar entre 767 e 768 px, a seleção acompanha a rota.
- Com valores ocultos, abrir um favorito, aba ou detalhe conserva a máscara e o contexto do titular.

## Requisitos funcionais

| ID | Comportamento verificável |
| --- | --- |
| FR-001 | Oferecer os seis destinos e os dois arranjos de navegação descritos em US1, com Configurações apenas pelo avatar na navegação global e sem gaveta lateral móvel. |
| FR-002 | Reunir as listas de contas e cartões, abrir Cartões a partir de seu favorito e preservar os fluxos de detalhe e faturas. |
| FR-003 | Apresentar Orçamento, Contas fixas e Metas como abas de Planejamento e Patrimônio como aba de Investimentos. Manter os demais conteúdos de investimentos acessíveis. |
| FR-004 | Abrir favoritos existentes na seção, aba, filtro ou detalhe correto, inclusive a fila pelo card de atenção. Preservar o mês nas superfícies mensais, a seleção após recarga e o histórico de navegação. |
| FR-005 | Reunir as cinco seções de US2, seus formulários e o acesso direto a regras e ao fluxo de conexão. |
| FR-006 | Mostrar o mesmo estado de atualização no Início e em Contas e cartões para os mesmos dados. Priorizar ação, depois atraso, antes de indicar atualização completa. Conservar tentativa, sucesso, origem e produtos compartilhados no detalhe. |
| FR-007 | Empregar na interface os seis rótulos abaixo. O vocabulário também se aplica a títulos, botões, avisos e nomes acessíveis das telas afetadas. |
| FR-008 | Indicar destino e aba atuais, oferecer foco visível e operar menu, abas, selo e detalhe pelo teclado. Preservar máscara, sessão, dados por titular e valores financeiros ao mudar de caminho. |

| Expressão atual | Rótulo para o titular |
| --- | --- |
| Reconciliação | Confirmar transferências |
| Previsões | Contas fixas |
| Bill / Bill oficial | Fatura do banco |
| Cobertura | Dados compartilhados |
| Perímetro de investimento | Conta da corretora |
| Saldo reservado: tratamento | Opções avançadas da conta |

## Critérios de sucesso

- **SC-001** Cinco destinos de rotina abrem em uma ação cada. Configurações abre em até duas ações pelo avatar em todas as larguras avaliadas.
- **SC-002** Todos os favoritos da matriz de rotas abrem seu conteúdo e indicam o destino correto, incluindo após recarga e Voltar.
- **SC-003** Nos três cenários de US3 com dados completos o aviso identifica corretamente o estado em ambas as telas. Cada atraso ou pedido de reconexão identificado abre o banco correspondente em uma ação.
- **SC-004** Os seis rótulos aparecem nos contextos respectivos. Todo percurso de aceitação pode ser concluído por teclado em temas claro e escuro, inclusive com valores ocultos.

## Premissas e limites

A sessão autenticada e os dados de atualização existentes sustentam estas jornadas. Identificação de instituições, saldos e situação das conexões são dados privados do titular. A mudança é de apresentação e mantém os cálculos, classificações, consentimentos e operações atuais. O detalhe de faturas cabe à F12, o filtro “A confirmar” à F13, a aba Rendimento à F17 e a retirada de Aportes à F21. Os endereços compatíveis seguem disponíveis durante a transição até a revisão da F18.
