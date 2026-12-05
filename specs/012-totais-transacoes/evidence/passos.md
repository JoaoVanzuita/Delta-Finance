# Passos por pergunta · F08

Contagem feita sobre a interface em `1e3f08d`, a partir da tela Transações. Uma ação é um toque, uma seleção ou um campo preenchido.

## "Quanto gastei com café neste mês?"

**Antes** (5 ou mais):

1. Digitar "café" na busca.
2. Preencher "De".
3. Preencher "Até".
4. Rolar a lista (e tocar em "Carregar mais", se houver).
5. Somar os valores à mão, descontando reembolsos e transferências.

A tela mostrava apenas "N resultados".

## "Quanto gastei com Alimentação nos últimos meses?"

**Antes** (2 ações por mês, mais a navegação):

1. Ir ao Dashboard.
2. Escolher o mês.
3. Ler a categoria Alimentação.
4. Repetir os passos 2 e 3 para cada mês anterior.

## Meta

No máximo 2 ações para cada pergunta (SC-001).

## Depois

### "Quanto gastei com café neste mês?" (2 ações)

1. Digitar "café" na busca. A barra mostra os totais dos últimos 12 meses e as saídas por mês.
2. Tocar na barra do mês atual. A barra de totais passa a mostrar Saídas, Entradas e Resultado do mês.

### "Quanto gastei com Alimentação nos últimos meses?" (1 a 2 ações)

1. Escolher a categoria Alimentação. Aparecem o total de 12 meses e a altura de cada mês.
2. Tocar num mês para ler o valor dele. O valor de cada barra existe como texto acessível, mas não é escrito na tela.

SC-001 atendido na contagem de ações. A contagem foi feita pelos testes de componente e de navegador com dados sintéticos, não com pessoas.

## Gates

- `cd server && ./mvnw verify`: 302 unitários e 568 de integração, sem falha (1 ignorado), cobertura mínima atendida.
- `cd client && npm run verify`: typecheck, lint (0 erros, 3 avisos já existentes), 587 testes e build passam. O último passo, `openapi:check`, falha porque compara `schema.d.ts` com o HEAD e nada foi commitado.
- `npm run format:check`: passa.
- Playwright completo: 216 de 216.
