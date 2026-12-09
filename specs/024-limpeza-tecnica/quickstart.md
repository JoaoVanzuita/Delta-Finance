# Como validar Limpeza técnica

Usar o ambiente de desenvolvimento com key ring de teste, PostgreSQL e os pré-requisitos do repositório. Usar dois titulares fictícios, cada um com uma conexão Pluggy válida, e um terceiro itemId válido do mesmo banco para exercitar a recusa de duplicidade. Aplicar sobre uma base com histórico já produzido, porque a maior parte desta entrega é remover código sem mexer em número. Conferir o [modelo](data-model.md) e o [contrato](contracts/api.md).

## Linha de base obrigatória

Antes da primeira alteração, registrar em [evidence/baseline.md](evidence/baseline.md):

- a contagem de classes em `com.deltafinance.maintenance`, de serviços de reparo associados e de propriedades de manutenção;
- a contagem de adaptadores e eventos entre `integrations` e `connections`;
- a contagem de módulos de negócio em `ModuleBoundaryTest`;
- a contagem de operações marcadas `deprecated` no contrato;
- os endereços antigos que precisam continuar resolvendo;
- os números que devem permanecer iguais: saldo de cada conta, total de cada fatura, patrimônio líquido, proventos do mês e totais de Início, Orçamento e Transações para três recortes fixos (todas as contas no mês corrente, uma conta corrente no mês corrente, uma categoria no trimestre).

## Cenários

| Verificação | Ação | Resultado esperado |
| --- | --- | --- |
| Rotinas aposentadas | Subir a aplicação sem nenhuma propriedade `delta.categories.*`, `delta.transactions.*`, `delta.cards.backfill` ou `delta.invoices.payment-allocation-repair`. Procurar `com.deltafinance.maintenance` no artefato. | Nenhuma rotina executa, nenhuma classe de manutenção existe no artefato e o ADR lista data, versão e resultado por rotina e por base. |
| Reparo por migração | Subir uma base sem o reparo aplicado e conferir `flyway_schema_history`. Reabrir a mesma base. | A migração de reparo aplica o efeito da rotina, não duplica nem reescreve dados já corretos, e a segunda abertura é no-op. `MigrationIT` verde. |
| Base parcialmente reparada | Combinar, numa base de teste, um reparo aplicado e outro não. | Só a rotina sem evidência virou migração; as demais não existem. Nenhum dado corrigido é reescrito. |
| Um banco por titular | Com o titular A e o banco X já conectado, cadastrar um segundo itemId do banco X. Repetir pela troca de itemId de outra conexão, apontando para X. | Ambas as tentativas respondem 422 `CONNECTION_DUPLICATE_INSTITUTION`, com o nome do banco e a explicação de cotas. Contas, transações e faturas do item já conectado não mudam. |
| Reconexão continua | Trocar o itemId da conexão existente do banco X pelo novo itemId do mesmo banco. | A troca conclui, o registro local é preservado e o histórico continua vinculado. |
| Outro titular, mesmo banco | Conectar o banco X no titular B. | Permitido. Nenhum dos dois titulares vê ou altera dado do outro; chamadas por ID com o titular errado respondem 404 indistinguível. |
| Instituição desconhecida | Conectar um item cujo provedor não informe instituição. | O cadastro segue normalmente e nenhuma instituição é inventada. |
| Concorrência | Disparar dois cadastros simultâneos de itens do mesmo banco. | Um é aceito; o outro recebe a mesma recusa 422, nunca erro interno. |
| Item repetido e limite | Repetir um itemId já conectado e, separadamente, ultrapassar o limite de conexões. | As recusas anteriores à nova regra mantêm código e mensagem: 409 `ITEM_ALREADY_CONNECTED` e 409 `CONNECTION_LIMIT_REACHED`. |
| Diagnóstico de cotas | Executar sincronizações e conferir `sync_run.quota_estimate`. | O valor é preenchido por execução, maior ou igual a zero, e não expõe itemId, credencial ou valor financeiro. |
| Fusão de módulos | Percorrer credenciais, cadastro, sincronização manual, sincronização automática, qualidade e renomeação de conexão. Comparar respostas com a linha de base. | Respostas idênticas; nenhuma sincronização muda de resultado ou de classificação de erro; `ModuleBoundaryTest` verde com `banking`. |
| Endereços antigos | Abrir `/reconciliation`, `/cards/:id/invoices?tab=transactions`, `/cards/:id/invoices?tab=settings`, `/invoices/:id` com `itemId`, `paymentId` e `returnTo`, e `/invoices/:id` inexistente. | Todos resolvem para o destino atual com mês preservado; o inexistente responde como não encontrado, com caminho de volta, sem redirecionar para cartão arbitrário. |
| Telas removidas | Procurar `ReconciliationPage` e `InvoicesPage` no cliente; abrir o menu em 320 px e em 1280 px. | Nenhuma referência às telas removidas; seis destinos, cinco de rotina na barra inferior e Configurações no menu do avatar. |
| Operações removidas | Chamar as quatro operações obsoletas diretamente e conferir `/openapi.yaml`. | Respondem 404. O contrato não as lista e `schema.d.ts` foi regenerado sem diff. |
| Gráficos | Abrir "Ver análise" no Início. | `TimeSeriesChart` e `CategoryChart` disponíveis, com a decisão registrada em `evidence/verification.md`. |
| Invariante financeira | Repetir os três recortes fixos depois de cada incremento. | Saldos, faturas, patrimônio, proventos e totais de Início, Orçamento e Transações iguais ao centavo. |
| Navegação e acessibilidade | Rodar os e2e de navegação e axe em 320, 375, 768 e 1280 px, temas claro e escuro, máscara ativa. | Sem violações; todos os testes de navegação usam apenas os destinos atuais. |
| Documentação | Percorrer `docs/features.md`, `docs/screens.md`, `docs/operations.md`, README e o mapa telas ↔ funcionalidades. | Nenhuma tela removida, rotina de manutenção ou termo substituído; todos os endereços citados resolvem. |

## Comandos de verificação

Na raiz de `server/`, com Docker disponível:

```sh
./mvnw -Dtest=ModuleBoundaryTest,ConnectionServiceTest test
./mvnw -Dit.test=ConnectionIT,SyncIT,PluggyImportIT,MigrationIT,TransferCategoryIT,ExportIT verify
./mvnw verify
```

Na raiz de `client/`, com as dependências instaladas:

```sh
npm run openapi:check
npm run test -- src/app/__tests__
npm run test:e2e
npm run verify
```

Na raiz do repositório:

```sh
grep -rn "com.deltafinance.maintenance" server/src || echo "sem classes de manutenção"
grep -rn "ReconciliationPage\|InvoicesPage" client/src || echo "sem telas removidas"
```

## Registro

Preencher [evidence/verification.md](evidence/verification.md) com a contagem antes/depois de rotinas, adaptadores, módulos e operações obsoletas; o resultado da verificação de endereços antigos; a decisão sobre os gráficos, com data de revisão; e a comparação dos números da invariante financeira. Um incremento só é declarado concluído com essa comparação registrada e os gates verdes.
