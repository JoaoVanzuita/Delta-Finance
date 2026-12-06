# Plano de implementação — Transferência na transação

**F13 · 017-transferencia-na-transacao · 06/12/2026** · Branch de trabalho `feature/simplificacao-conveniencia` · [Especificação](spec.md)

## Resumo

Reconhecer automaticamente correspondências inequívocas na importação, oferecer desfazer e concentrar as dúvidas no detalhe de Transações ou da ocorrência. A decisão deve atualizar a projeção compartilhada sem mover dinheiro nem introduzir uma segunda liquidação. Entregar por história, começando pelas transferências e faturas exatas.

## Contexto técnico

Monólito modular Java 25 com Spring MVC, JPA/JDBC, PostgreSQL e Flyway. SPA React, TypeScript, Vite, React Router e TanStack Query. Ambiente self-hosted com Docker Compose. Usar JUnit, Testcontainers, ArchUnit, Vitest, Playwright e axe. Considerar contas importadas em momentos diferentes, o horizonte de recorrência da F07, a janela de consulta existente e históricos maiores que uma página. Selecionar candidatos por titular e janelas temporais em lote antes de decifrar. Preservar orçamento de consultas da F00 e limites da F08. Evitar consultas por linha, combinações entre todos os movimentos do histórico e qualquer novo processamento acionado pela leitura da fila.

## Constitution Check

| Princípios | Verificação antes da pesquisa e após o desenho |
| --- | --- |
| I, II, XI · semântica e cálculo | Valor efetivo decimal, moeda conhecida, datas civis. F08/F19 determinam o reconhecimento no perímetro. Previsto vive na F07. O cliente apresenta classificações e totais vindos do servidor. |
| III, IV, XIV · titular e privacidade | Sessão, consultas por titular, 404 uniforme e auditoria sanitizada. Exportação, descarte, retenção e rotação cobrem os vínculos e os campos cifrados existentes. |
| V, VI, VIII · módulos e persistência | Migrar aditivamente sobre a última versão disponível, com tratamento dos registros existentes. Porta de faturas evita ciclo. Recorrência consome evento e fornece leitura por porta, sem dependência dos produtores sobre ela. |
| VII, IX · contrato e importação | Publicar recorte OpenAPI e gerar tipos antes de implementar. Respeitar as fontes bancárias atuais. Falha de importação não autoriza excluir fatos ou confirmar sobre um lote incompleto. |
| X · automação | A regra exata produz uma decisão AUTO auditável, reversível e idempotente. A sugestão continua sem efeito até decisão. Veto manual prevalece em reprocessamento. |
| XII, XIII, XV · uso, testes e evidências | Medir passos e testar finanças, concorrência, migração, teclado, axe e máscara. Documentar a decisão que evolui a revisão manual da F07. |

A revisão de desenho atende aos princípios sem exceções propostas. Os portões executáveis constam nas [tarefas](tasks.md).

## Estrutura e sequência

1. **Contrato e baseline.** Usar [recorte HTTP](contracts/api.md), [jornada](contracts/interface.md) e [modelo](data-model.md). Na implementação, registrar dados sintéticos, contagens e referência de falhas conhecidas antes de alterar o código. Promover somente então o recorte ao contrato canônico.
2. **Esquema e decisão comum.** Em `server/src/main/resources/db/migration/` evoluir origem, alvo fatura e histórico invalidado. Em `reconciliation/application/` separar busca de candidatos, decisão transacional e projeção de leitura. Reusar locks e serviços de decisão. Sob bloqueio, reler ambos os lados e alternativas para transferência, fatura e correspondências manuais. Serializar importações e decisões conflitantes por titular ou garantir isolamento equivalente, inclusive contra inserção tardia de um terceiro candidato. Restaurar a classificação derivada somente se não houver outro vínculo válido.
3. **US1.** Rodar a decisão exata após a importação íntegra e a revalidação dos fatos do titular. A propriedade `delta.matching.auto-confirm=true` é o padrão e governa novas decisões bancárias e recorrentes. Com false, manter revalidação, veto e decisões humanas. Disponibilizar os exatos não decididos pelas ações manuais, mantendo “A confirmar” reservado às dúvidas. Reusar classificação de crédito do cartão e reconhecimento F05. Emitir `TransactionFinancialChangedEvent` para cada lançamento afetado somente em transição efetiva e impedir realimentação. Reutilizar cálculo de revisão da projeção e invalidar consultas após a escrita. UI em `client/src/features/transactions/` oferece rótulo, origem e desfazer.
4. **US2.** Expor seleção de IDs revisáveis por porta de leitura de `transactions/application/`, com contribuições em lote, sem ciclo entre módulos. Integrar busca HMAC, paginação, resumo F08, contagem e atenção do Dashboard pelo mesmo recorte. Na navegação antiga, revisão histórica explícita quando faltar mês. No comando manual confirmar duas pernas reais ou aplicar a categoria canônica ao lado conhecido. Integrar filtros e drawer a `client/src/lib/api/domains/`, chaves de consulta e invalidação existentes.
5. **US3.** Em `recurring/application/`, consumir a conclusão do processamento bancário, revalidar, completar a janela da F07 e avaliar ocorrências abertas de modo FIXED. Verificar unicidade antes de consumir qualquer candidato, com revisão material vigente. Usar transações, índices, histórico e ator SYSTEM existentes. Acrescentar origem ao resumo de agenda, simplificar a revisão e oferecer desfazer. Alimentar com os casos recorrentes o mesmo contrato de leitura de Transações. A agenda conserva os casos para os quais o titular ainda precisa buscar um lançamento.
6. **Integração e evidência.** Seguir o [quickstart](quickstart.md). Comparar antes e depois, revisar privacidade e os atalhos para a rota antiga. Atualizar documentação e registrar a decisão arquitetural da automação.

A [pesquisa](research.md) fundamenta o desenho. Esta feature agrega metadados de correspondência no esquema existente. O número de migração é determinado na integração. O diretório usa o próximo prefixo sequencial do repositório.
