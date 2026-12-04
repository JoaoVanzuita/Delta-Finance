# Plano de implementação · F07 — Lançamentos recorrentes e compromissos previstos

**Branch Git** `feature/roadmap-f07-recurring` · **Diretório Spec Kit** `009-lancamentos-recorrentes` · **Data** 02/12/2026 · [Especificação validada](spec.md)

## Resumo

O titular cadastra um compromisso, consulta suas datas previstas e decide qual lançamento efetivado o identifica. A F07 acrescenta o módulo `recurring` ao monólito e a página **Planejamento → Previsões**. Regra, ocorrência e vínculo têm identidades próprias. O servidor calcula a agenda, compara o extrato e apresenta a consequência financeira antes de aceitar cada confirmação. Uma previsão de R$ 1.000 associada a um débito já registrado de R$ 980 retira R$ 1.000 do previsto daquele mês. O saldo e o resultado realizados continuam a refletir o lançamento original.

## Contexto técnico

| Dimensão | Escolha |
| --- | --- |
| Plataforma | Instalação privada Docker Compose. Backend Java 25, Spring Boot 4.1.2, Spring Security, JPA/JDBC. PostgreSQL 18 e Flyway. |
| Cliente | React 19, TypeScript 6, Vite 8, Tailwind, React Router, TanStack Query e componentes locais. Tipos gerados do OpenAPI canônico. |
| Calendário e moeda | `shared.time.Clock`, America/Sao_Paulo, LocalDate e ISO-8601. `Money`/BigDecimal e código ISO de moeda, sem conversão. Backend decide os estados e totais. |
| Volume e desempenho | Uma preferência de horizonte por titular, padrão 90 dias incluindo hoje, de 1 a 90; cada regra projeta sua própria janela. No máximo 13 datas de uma regra semanal por janela. Seleção no banco por titular, conta bancária e data antes de decifrar, consulta de naturezas em lote, listas paginadas. Medir número de leituras e planos de consulta em período denso; evitar uma consulta por linha e varredura integral do extrato. |
| Verificação | JUnit, Spring Boot IT, PostgreSQL/Testcontainers, ArchUnit e Flyway. Vitest, Testing Library, Playwright Chromium e axe. Demonstração integrada contra API real para invariantes e avaliação de compreensão para SC-002. |
| Dependências externas | O insumo é o extrato local. A agenda e o histórico funcionam durante indisponibilidade da instituição. A consulta e a confirmação operam sobre dados já disponíveis no Delta. |

## Portão constitucional

Avaliação inicial contra a [Constituição 2.0.0](../../.specify/memory/constitution.md). O inventário e o código atual justificam um módulo financeiro separado. Reavaliação pós-design abaixo. O estado “atendido no desenho” é distinto do resultado dos testes da futura implementação.

| Princípios | Decisão pós-design e prova exigida na entrega |
| --- | --- |
| I, II, XI · integridade, não duplicação e cálculo | Apenas o backend calcula os grupos previstos; contrato identifica duas datas e dois valores. Comparar extrato, saldo, orçamento, resultado, item e pagamento de fatura antes/depois de gerar, confirmar e desfazer. |
| III, IV, XIV · isolamento, cifra e diagnóstico | Escopo da sessão em cada referência, 404 indistinguível, consultas por titular, cifras separadas por coluna/registro, chaves fora do banco, logs por código e contagem. IT com dois titulares, rotação, exportação e expurgo global/por conexão, inclusive revogação do replay de 24 h. |
| V, VIII · módulos e reuso | Serviços de aplicação dos produtores fornecem fatos; nenhum controller usa repositório ou abre transação. Estender as listas de módulos de negócio/financeiros e de aplicação do `ModuleBoundaryTest` para recurring. Verificar ausência de ciclos e dependência de recurring em comandos financeiros ou repositórios de outro módulo. |
| VI, X · persistência e decisão auditável | Migração nova, índices de unicidade, reversão do vínculo, histórico de pausas, encerramento e invalidação. Repetir e disputar decisões com PostgreSQL real, simular falha antes do commit. |
| VII · contrato | Incorporar as rotas, erros, nulabilidade e exemplos ao contrato canônico, regenerar o cliente, executar `openapi:check`. A prévia e a confirmação são operações distintas. |
| IX · integração pessoal | Usar origem, atualização, indisponibilidade e cobertura dos fatos locais. Importação tardia sugere, titular confirma. Provar operação local e preservar decisões em reimportação. Sem nova promessa sobre o provedor. |
| XII, XIII · interface e testes | Matriz por superfície, teclado, foco, anúncio, axe, regressão de copy e teste de identificação no tempo previsto. Relacionar cada história e SC ao roteiro de validação. |
| XV · decisões e operação | Manter ADR da decisão modular, documentar manutenção diária, recuperação de janela, migração, rotação e proteção dos registros pessoais na entrega. Aplicar `docs/review-checklist.md`. |

**Resultado dos portões inicial e pós-design** · Atendidos no desenho, sem exceção constitucional. As verificações executáveis e a avaliação com pessoas estão previstas para a entrega.

## Fase 0 · Pesquisa

A [pesquisa e as alternativas](research.md) confrontam INV-046 a INV-048 com código em `40c328d`. O motor de parcelas e o conciliador interno já resolvem fatos financeiros próprios. O catálogo de transações não expõe contraparte estruturada hoje. Na fonte atual, a sugestão exige valor exato e os demais filtros; para quantias diferentes, a seleção manual permite comparar os valores antes de confirmar. O [contrato de integração](contracts/integracoes.md) define o teste do limite de 5% quando existir identificação independente. Todas as decisões necessárias ao desenho foram resolvidas.

## Fase 1 · Fluxo, dependências e entregas

1. **Agenda e geração (US1, FR-001 a FR-004, FR-012).** Criar as relações e o histórico definidos no [modelo](data-model.md). Calcular a data a partir da primeira data prevista (âncora). Reutilizar agendamento Spring com um trabalho idempotente de manutenção no próprio processo, mais atualização imediata na mudança da regra/horizonte. A janela tem limites inclusivos e a tabela guarda uma ocorrência por regra e data.
2. **Sugestão e decisão (US2, FR-005 a FR-008, FR-010).** Ler os fatos elegíveis por contratos e computar sugestões no acesso. Um ID de lançamento pode ocupar um único vínculo ativo. Prévia consistente, confirmação, registro auditável e projeção posterior seguem o [contrato HTTP](contracts/api.md). Os produtores persistem revisões materiais na mesma transação que altera o fato. Na confirmação, guardar as revisões; na leitura ou manutenção, comparar e invalidar inclusive após perda e recuperação da elegibilidade entre consultas. A resposta da confirmação e a recarga identificam o mesmo lançamento e a versão do vínculo. O caminho crítico termina no commit local. Eventos de integração e outbox não são necessários para garantir o efeito.
3. **Vigência e histórico (US3, FR-009, FR-012).** Editar, pausar, retomar e encerrar conservam os termos de ocorrências passadas e decisões já tomadas. Distinguir descartar um candidato, pular uma data e desfazer uma associação. Manutenção e comandos de um mesmo titular compartilham a ordem de locks e a rotina de calendário.
4. **Interface (FR-003 a FR-007, FR-011).** A [matriz de interface e copy](contracts/interface.md) decide textos por estado e seus asserts. Registrar a rota no grupo Planejamento, consumir os tipos gerados, usar diálogos existentes, expor a preferência de horizonte na agenda e invalidar consultas de recurring após decisão. Atualizações do extrato, da classificação ou da fatura reconsultam candidatos e projeções afetadas. O cliente não lança débito, recalcula totais ou escolhe candidato.
5. **Aceitação.** Aplicar o [roteiro de validação](quickstart.md) para SC-001 a SC-006, com gates de migração, finanças, segurança, contratos e interface. Planejar dados sintéticos independentes por titular e inspeção das diferenças dos registros e totais reais.

## Estrutura do projeto

| Local relativo à raiz | Responsabilidade na implementação |
| --- | --- |
| `server/src/main/java/com/deltafinance/recurring/{api,application,domain,infrastructure}` | Borda HTTP, casos de uso transacionais, calendário/decisões, persistência e trabalho de manutenção. |
| `server/src/main/java/com/deltafinance/{transactions,categories,invoices,accounts}/application` | Contratos de fatos locais e validação de referências, junto aos respectivos produtores. Reconciliation conserva o seu modelo de movimentos internos. |
| `server/src/main/java/com/deltafinance/{security,shared/crypto,privacy/application}` e `server/src/main/resources/db/migration` | Allowlist de idempotência, rotação, exportação, exclusão e migração aditiva. |
| `specs/001-finance/contracts/openapi.yaml` e `client/src/lib/api/schema.d.ts` | Contrato canônico e tipos gerados na implementação. |
| `client/src/features/recurring`, `client/src/lib/api/domains`, `client/src/app`, `client/src/components/layout/navigation.ts` | Agenda, revisão, gestão de regras, cliente HTTP tipado e navegação. |
| `server/src/test/java/com/deltafinance`, `client/src/features/recurring`, `client/e2e` | Testes de domínio, concorrência e integração, componentes e fluxos de navegador. |

A entrega desta fase consiste neste plano, pesquisa, modelo, três contratos e roteiro de validação em `specs/009-lancamentos-recorrentes/`. A decomposição em tarefas pertence à fase seguinte.
