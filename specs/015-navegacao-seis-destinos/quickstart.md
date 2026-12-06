# Validar a F11 após implementação

Usar Node 24 e npm 11. A suíte do cliente usa dados sintéticos e sobe o preview pelo Playwright. A partir da raiz:

```bash
cd client
npm ci
npx playwright install chromium
npm run verify
npm run format:check
npm run test:e2e -- navigation.spec.ts month-navigation.spec.ts integration-onboarding.spec.ts a11y-app.spec.ts responsive-app.spec.ts
```

1. Exercitar a [matriz de rotas](contracts/interface.md) com sessão ativa, recarga, Voltar e sessão expirada. Usar um mês diferente do atual. Conferir os detalhes de contas/cartões e as buscas de investimentos, além da fila pelo Início.
2. Com teclado, visitar os cinco destinos e abrir Configurações pelo avatar. Percorrer as cinco seções e seus links diretos. Testar em 320, 375, 767, 768 e 1280 px. Na barra inferior, conferir o foco do último controle da página. Registrar os cenários em claro e escuro, com máscara e axe.
3. Fixar relógio e titular. Simular banco atualizado hoje, ontem, limite de 36 h e um instante além, atraso de três dias e atraso combinado com reconexão de outro banco. Conferir prioridade, instituição no painel, foco ao fechar e acesso à ação. Repetir com seleção parcial, vazia, dados manuais, ausência de data, falha, parcial e importação pendente. A última consulta local recente não encobre atraso da origem.
4. Comparar os mesmos saldos, totais, mês e seleção antes e depois. Trocar de titular, verificar o isolamento e conferir os seis termos da especificação nas telas afetadas.
5. Registrar os resultados em `evidence/` da feature com screenshots sintéticos e contagens antes/depois. Aplicar `docs/review-checklist.md`. Para o gate transversal, executar `./mvnw verify` a partir de `server/` e distinguir falhas conhecidas de regressões.
