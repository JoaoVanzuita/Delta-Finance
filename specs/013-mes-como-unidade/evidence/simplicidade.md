# Simplicidade da consulta mensal

## Base F08

Revisão `5335a39`. Levantamento estático dos controles renderizados em uma entrada sem parâmetros, com regras existentes na agenda. A contagem parte da visão principal e considera cada preenchimento e acionamento como uma ação. Os rótulos são os do topo do conteúdo no código. A visibilidade por resolução será medida no navegador.

| Tela | Caminho para o mês anterior | Ações | Rótulos do período e da busca no topo |
| --- | --- | ---: | --- |
| Dashboard | Abrir Personalizado, preencher De e Até, aplicar | 4 | Semana, Mês, Ano, Personalizado |
| Transações | Abrir Filtros, preencher De e Até, aplicar | 4 | Buscar no histórico, Filtros |
| Orçamento | Acionar Mês anterior | 1 | Mês de referência |
| Previsões | Acionar Mês anterior na Agenda | 1 | Período |

O menu oferece 15 destinos. Os cinco destinos do percurso são Dashboard, Transações, Orçamento, Previsões e Cartões. Na base, nenhum desses links carrega o parâmetro `month`.

## F09

| Tela | Ação para consultar o mês anterior | Ações | Rótulos do período e da busca no topo |
| --- | --- | ---: | --- |
| Dashboard | Acionar Mês anterior | 1 | Mês e ano, Mais filtros |
| Transações | Acionar Mês anterior | 1 | Mês e ano, Buscar neste mês, Mais filtros |
| Orçamento | Acionar Mês anterior | 1 | Mês e ano |
| Previsões | Acionar Mês anterior | 1 | Mês e ano |

- SC-001 · Uma ação nas quatro telas. O Playwright verifica o endereço depois
  da ação nos quatro tamanhos em ambos os temas.
- SC-002 · Os cinco destinos conservaram a referência em desktop e celular.
  Recarga, segunda aba e Voltar/Avançar reproduziram a referência. O menu mantém
  seus 15 destinos.
- SC-003 · O Playwright comparou lista e resumo nos três modos com lançamentos
  antes, durante e depois dos limites. Vitest conferiu o corpo da prévia de lote,
  o reinício de página e o cancelamento da busca pendente em Voltar.
- SC-004 · A matriz automatizada validou teclado, foco, dimensões e axe.
  A confirmação com leitor de tela segue pendente. [Matriz e capturas](acessibilidade.md)
