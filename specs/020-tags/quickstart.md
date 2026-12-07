# Roteiro de validação — Tags

Usar este roteiro na implementação. Pré-requisitos: Java 25, Node 24, npm, Docker para Testcontainers e o ambiente Playwright do repositório. Usar dois titulares com dados sintéticos independentes e manter todas as comparações no mesmo recorte e fuso do projeto.

## Cenários de aceitação

| Caso | Preparação e ação | Conferência |
| --- | --- | --- |
| Café entre categorias | No mês M, lançar R$ 12 e R$ 18 de despesas elegíveis em categorias distintas e R$ 40 sem tag. No mês anterior, lançar R$ 9. Criar “café” inline e marcar os lançamentos de R$ 12, R$ 18 e R$ 9. Marcar também “trabalho” na compra de R$ 18. | M tem dois resultados e R$ 30 em saídas, o mês anterior R$ 9. Com categoria da compra de R$ 12, saídas R$ 12. Conferir a composição correspondente. O total geral de M continua R$ 70. |
| Navegação e remoção | Abrir a barra do mês anterior, voltar e recarregar. Tirar “café” do lançamento de R$ 18. Abrir novamente o filtro e o detalhe. | A URL conserva a tag e o mês. Os totais de café em M passam para R$ 12. “Trabalho”, categoria e valor continuam presentes. |
| Elegibilidade | Em cenário separado com despesas marcadas de R$ 12 e R$ 18, vincular reembolso elegível de R$ 5 no mesmo mês. Comparar sem e com a tag no crédito. Acrescentar marcadas pendente, ignorada, transferência própria e USD. | Saídas R$ 30 antes de marcar o crédito, R$ 25 depois. Os itens inelegíveis seguem visíveis conforme o filtro, com motivo e moeda corretos e sem duplicar a composição. |
| Cartão e paginação | Marcar compra parcelada em dois vencimentos. Usar uma página pequena, atravessar cursores, comparar resumo com composição em todos os ciclos. Testar revisão após alterar associação. | Cada parcela entra em seu vencimento. Pagamento segue regra do recorte da conta. A soma das contribuições em todas as páginas fecha com a F08; cursor de composição de outra tag é inválido. |
| Gestão | Criar em Configurações → Categorias, tentar duplicar com espaços/caixa, renomear, alterar cor, arquivar, reativar e excluir. Reabrir um endereço com o ID apagado. | Duplicata é identificada; histórico e vínculos continuam consultáveis durante arquivamento. Excluir remove os vínculos e libera o nome. A interface permite limpar filtro inválido. |
| Lote | Em recorte de várias páginas com “café”, adicionar “trabalho”, exceto uma linha; repetir em modo remover e em seleção explícita. Deixar um item já no alvo. Aplicar, mudar posteriormente um vínculo e desfazer. | A prévia mostra o conjunto inteiro e a quantidade afetada. O undo só toca vínculos elegíveis. Vencimento, conflito, tag arquivada/apagada e resultado parcial têm saída identificável. |
| Privacidade e integridade | Criar “café” também no titular B. Usar seu ID na consulta, PUT e lote do titular A. Fazer PUT com um ID inválido entre IDs válidos, reimportar duas vezes, exportar A, rotacionar chave de dados e executar o procedimento de reindexação HMAC em base de teste. Excluir A. | 404 indistinguível e zero gravações parciais. Reimportação conserva o conjunto. CSV/JSONL contêm apenas catálogo e vínculos do titular. As duas rotações mantêm nome, vínculos e rejeição de duplicata. B conserva seus próprios dados. |

Cobrir pela UI estados de carregamento, falha, vazio, recorte parcial, sessão expirada e histórico sem gasto no mês atual. Rodar axe e teclado em 320, 375, 768 e 1280 px, claro/escuro, com valores mascarados. Medir o número de ações para consultar uma tag existente a partir de Transações e registrar as condições e os resultados em `evidence/`.

## Gates a partir da raiz

```bash
(cd server && ./mvnw -Dit.test=MigrationIT,TagIT,TransactionSearchIT,TransactionSummaryIT,CategorizationBatchIT,ExportIT,KeyRotationIT,AccountLifecycleIT verify)
(cd server && ./mvnw verify)
(cd client && npm run verify && npm run format:check)
(cd client && npm run test:e2e -- e2e/transactions-totals.spec.ts e2e/categorization.spec.ts e2e/a11y-app.spec.ts)
```

`TagIT` é a suíte a criar durante a implementação. Rodar o gate de OpenAPI com os tipos sincronizados, os hooks de pre-commit/pre-push e o [checklist de revisão](../../docs/review-checklist.md). Registrar qualquer falha preexistente com a baseline KF-001 a KF-003. Antes da release com migração, seguir o [runbook de backup cifrado](../../docs/runbooks/backup.md).
