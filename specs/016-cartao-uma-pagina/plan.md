# Plano de implementação — Cartão e fatura em uma página

**F12 · 016-cartao-uma-pagina · 2026-12-06** · [Especificação](spec.md)

## Resumo

Abrir a fatura do mês diretamente no cartão e conservar as ações do detalhe, os favoritos e a identidade de cada ciclo. Uma consulta por vencimento devolve o detalhe financeiro pronto para apresentação. A página reutiliza o seletor mensal da F09 e os fluxos de pagamento, conciliação e correção da F05.

## Contexto técnico

Monólito modular Java 25, Spring MVC/Data JPA e PostgreSQL. Cliente TypeScript/React com React Router, TanStack Query e Vite. Verificação com JUnit, Testcontainers, ArchUnit, Vitest, Testing Library, Playwright e axe. A consulta mensal deve fazer uma requisição de fatura ao abrir ou trocar o mês. Testar número de consultas com históricos pequenos e longos e impedir consultas proporcionais ao número de meses ou lançamentos visíveis. Detalhes de correção e movimentos secundários carregam sob demanda.

## Constitution Check

| Princípios da [constituição](../../.specify/memory/constitution.md) | Revisão inicial e após o desenho |
| --- | --- |
| I, II, X, XI · valores, consumo e mutações | Preservar moeda e valores dos serviços atuais. Calcular subtotal de compras no servidor. Usar os mesmos comandos auditados e idempotentes. Conferir parcial, excesso, estorno e fatura do banco com F00/F05. |
| III, IV, XIV · titular e sigilo | Autenticar antes da consulta, filtrar cartão, vizinha e detalhe pelo titular. Validar dois usuários, 404 uniforme e sessão expirada. Usar fixtures e evidências sintéticas e máscara. |
| V–VIII · módulos, persistência, contrato e reuso | Controller delega à aplicação. Ampliar InvoiceCycleLookup com leitura pura e reusar as associações existentes. Contrato primeiro, tipos gerados, sem migração ou dependência nova. |
| IX · evidência bancária | Diferenciar indisponibilidade, ausência de fatura e total oficial sem detalhamento. Conservar reconciliação explícita e proveniência de datas e limites. |
| XII, XIII, XV · uso, testes e documentação | Uma página com seleção mensal, drawer com foco restituído, contratos e testes de compatibilidade, matriz responsiva e evidência de passos antes/depois. |

Sem exceções de desenho. Os gates executáveis fazem parte da implementação futura.

## Estrutura e sequência

1. **Contrato e baseline.** Promover o [recorte de API](contracts/api.md) ao OpenAPI canônico e regenerar os tipos. Registrar em evidence/ os três casos de InvoiceIT, as invariantes monetárias, caminhos e número de ações antes da mudança.
2. **Leitura por vencimento.** Em `server/src/main/java/com/deltafinance/invoices/`, InvoiceController usa a sessão, InvoiceQueryService valida o cartão e coordena a resolução por InvoiceCycleLookup. Usar consultas filtradas em InvoiceRepository e ProviderBillRepository para o mês e os vizinhos, levando em conta os ciclos necessários à correspondência de ProviderBillService. Resolver candidatos leves antes de carregar itens e pagamentos. Compartilhar a montagem do detalhe atual e o cálculo monetário do domínio. Tratar as extensões de Problem sem vazar histórico alheio.
3. **Página e cache.** Em `client/src/lib/api/domains/cards.ts` expor a leitura mensal tipada. Chave de consulta inclui cartão, mês e ID quando selecionado. Invalidação por cartão/fatura abrange detalhes mensais, lista, resumo e transações após escritas. Em CardDetailPage, compor nome/limite/uso, MonthStepper, resumo, itens, pagamentos e seção condicional. Evitar GET da lista para localizar o ciclo e efeitos tardios de requisição no mês errado.
4. **Extrair o detalhe.** De `client/src/features/invoices/pages/InvoiceDetailPage.tsx`, separar InvoiceSummary, InvoiceItemsList, InvoicePaymentsList, InvoiceProviderComparison e InvoiceCorrections. Manter a composição reutilizável antes de virar a rota antiga em adaptador. Reusar TransactionRow com dados reais, InvoiceItemDialog, InvoicePaymentDialog, ProviderReconciliationDialog e InstallmentsSection. Preservar tratamento de créditos, pares, auditoria, moeda e máscara.
5. **Ajustes e navegação.** Unificar CardCycleSettings e DisplayNameEditor na engrenagem. Preservar limite sem gravar origem de ciclo manual indevidamente. Integrar atalhos do cartão e os redirecionamentos em `client/src/app/router.tsx` conforme o [contrato de interface](contracts/interface.md). Conservar as URLs antigas e adiar a limpeza física para F18.
6. **Validação.** Seguir o [quickstart](quickstart.md), comparar as evidências e documentar a jornada em docs/features.md e docs/screens.md.

A [pesquisa](research.md) registra decisões sobre colisões e histórico. O [modelo de dados](data-model.md) define o recorte e as relações. A implementação está dividida nas [tarefas](tasks.md).
