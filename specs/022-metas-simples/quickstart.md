# Como validar Metas simples após a implementação

Usar o ambiente de desenvolvimento com key ring de teste, PostgreSQL e os pré-requisitos do repositório. Usar dois titulares fictícios com contas e posições distintas. Aplicar a atualização a uma base descartável com o esquema anterior e repetir em uma base vazia. Conferir o [modelo de transição](data-model.md) e o [contrato](contracts/api.md).

| Verificação | Ação | Resultado esperado |
| --- | --- | --- |
| Conta, posição e manual | Em Planejamento → Metas, criar uma meta de R$ 3.000 para cada fonte. Usar saldos de R$ 1.200 e R$ 3.200, e valor manual de R$ 200. Editar o manual para R$ 350. | Guardados de R$ 1.200, R$ 3.200 e R$ 350. Restantes de R$ 1.800, R$ 0 e R$ 2.650. Extrato e posições idênticos antes e depois. |
| Exclusividade e isolamento | Tentar associar a mesma conta em duas gravações simultâneas. Tentar ler, editar, listar histórico e confirmar aviso de um ID de outro titular. | Exatamente uma associação e um conflito. Todas as tentativas cruzadas por ID devolvem 404, inclusive ao criar vínculo. A lista só contém recursos próprios. |
| Congelamento | Pausar a meta da conta, aumentar seu saldo para R$ 1.500 e reabrir. Reativar. Repetir com arquivamento. | R$ 1.200 em pausa e R$ 1.500 após retomar. Estado e congelamento sobrevivem ao reinício. |
| Prazo e arredondamento | Fixar a data de teste em 07/12/2026, o restante em R$ 1.000 e o prazo em 10/02/2027. Usar também hoje, ontem, sem prazo e meta atingida. | R$ 333,34 no primeiro caso, R$ 1.000 com prazo hoje, indicação de vencimento para ontem, parcela ausente sem prazo e zero ao atingir alvo com prazo vigente. |
| Série e qualidade | Vínculo desde setembro. Capturas de R$ 900 em setembro e R$ 1.200 em novembro, sem outubro. Trocar de fonte e abrir uma meta manual. | Duas observações datadas e uma lacuna. Nenhum valor retroativo da nova fonte. A manual explica a ausência de série. Distinguir zero válido, moeda incompatível e referência desatualizada. |
| Conversão | Incluir conta a 100%, posição a 100%, duas candidatas à mesma fonte, patrimônio líquido de R$ 8.245,32, várias alocações, parcial, fixa, manual, sem alocação, pausada e arquivada. Comparar por ID. | Vincular apenas as elegíveis e congelar os demais valores ao centavo. Conferir valor de pausa, valores acima do alvo, titular e originais exportáveis. O aviso manual persiste até “Entendi”. |
| Retomada | Interromper antes do commit de um titular. Injetar falha de leitura cifrada em outra execução. Retomar com os dados do corte e as chaves corretas. Reexecutar após editar meta convertida. | Nenhuma conversão parcial por titular, nenhum zero artificial, cada meta convertida uma vez. Edição e aviso confirmado são preservados. |
| Acessibilidade | Abrir lista, formulário, detalhe, aviso e histórico a 320, 375, 768 e 1280 px em temas claro e escuro, também por teclado e com valores ocultos. | Foco previsível, rótulos associados, dados de evolução acessíveis em texto e nenhuma quantia revelada em texto alternativo com a máscara ativa. |

## Comandos de verificação futura

Na raiz de `server/`, com Docker disponível:

```sh
./mvnw -Dtest=GoalProgressServiceTest test
./mvnw -Dit.test=GoalsIT,GoalMigrationIT,MigrationIT,ExportIT,AccountLifecycleIT,KeyRotationIT verify
./mvnw verify
```

Na raiz de `client/`, com as dependências instaladas:

```sh
npm run test -- src/features/goals/__tests__/GoalProgress.test.tsx
npm run test:e2e -- e2e/goals.spec.ts
npm run verify
npm run format:check
```

Comparar contagem de consultas e passos com a linha de base. Registrar nos gates a inspeção de exportação/exclusão por titular, rotação, backup e restauração, regressão dos totais e verificação de tipos gerados no OpenAPI.
