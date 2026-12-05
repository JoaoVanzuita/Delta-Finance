# Acessibilidade do seletor mensal

## Matriz em Chromium

Cada sessão usa dados sintéticos, o tema do sistema e a preferência de ocultação
de valores ativa. O roteiro abre o controle pelo teclado, confirma o foco
inicial em Mês, cancela com Escape, reabre, confirma setembro com o teclado
e volta a agosto com a seta. A verificação inclui o retorno de foco e alvos
de pelo menos 44 × 44 px. O axe inspeciona cada diálogo em WCAG 2.1 A/AA.

| Largura | Tema claro | Tema escuro |
| ---: | --- | --- |
| 320 | 4 telas aprovadas | 4 telas aprovadas |
| 375 | 4 telas aprovadas | 4 telas aprovadas |
| 768 | 4 telas aprovadas | 4 telas aprovadas |
| 1280 | 4 telas aprovadas | 4 telas aprovadas |

As [32 capturas dos controles](capturas/) registram a posição e legibilidade dos
rótulos nos quatro tamanhos e dois temas. O teste da barra de Transações
confere que a máscara cobre valores e proporções no HTML. O teste de Dashboard
confere a persistência da máscara por titular e o anúncio acessível.

## Estados e limite da validação

- O percurso de Transações cobre carregamento com a consulta pendente, mês
  vazio, retorno tardio do mês anterior e erro de leitura com o mês atual visível.
- O Dashboard cobre carregamento e falha recuperável. Orçamento cobre a resposta
  atrasada da competência anterior e a reabertura da composição por histórico.
- O teclado foi validado por eventos de navegador. A leitura manual com
  tecnologia assistiva permanece pendente. O ambiente dispõe de Chromium e axe,
  sem leitor de tela instalado.
