# Roteiro de validação — F14

Executar durante a implementação. Usar Node 24, npm 11, navegador Playwright do projeto e Java 25 com Docker para as suítes da API. Preparar dados sintéticos de dois titulares, duas contas manuais ativas em BRL, uma conta importada e um destino de moeda diferente. Usar um aparelho com navegador que ofereça instalação e atalhos e origem HTTPS confiável. O preview em loopback serve para testar o build e o worker no computador.

## Cenários independentes

| História | Procedimento e resultado |
| --- | --- |
| US1 · gasto cotidiano | No Início em 375 px, tocar +, registrar Café por R$ 12,50 com conta, descrição e data de hoje. Navegar pelos seis destinos e conferir abertura em uma ação. Repetir no desktop com Novo e N. Testar N enquanto digita, com IME e com outro diálogo aberto. Fechar por Escape, verificar foco, mês e filtros. |
| US1 · dinheiro e retry | Registrar receita de R$ 30 e transferência de R$ 100. Conferir entradas/saídas, duas pernas e variação zero no resultado da transferência; comparar com o formulário completo e o saldo informado na conta importada. Simular POST processado com resposta perdida, repetir e confirmar mesmo corpo/chave e só um efeito no banco. Abrir novo registro idêntico após o sucesso e confirmar que é aceito. |
| US2 · conta e formulário | Registrar usando conta A, cancelar na B, reabrir e verificar A. Repetir com A inativa, com armazenamento bloqueado e com outro titular. Expandir Mais opções, verificar os campos comuns e as regras de reembolso, chargeback e ajuste. Testar acesso direto a /transactions/new. |
| US3 · instalação | Instalar o build distribuído via HTTPS, documentar navegador e versão. Conferir ícones 192/512 e recorte maskable. Abrir o ícone em janela própria no Início. Acionar “Novo lançamento” com sessão e após logout/login. Em ambos, abrir uma única vez; ao atualizar, permanecer no Início. Conferir cor inicial e troca de tema, inclusive tema do sistema. |
| US3 · cache e limpeza | Depois de abrir dados e salvar, enumerar todas as chaves de Cache Storage do Delta e compará-las com a lista pública do build. Cortar rede; a API falha sem resposta financeira cacheada e não ocorre POST ao reconectar. Restabelecer a rede. Com duas abas abertas e requisição estática em voo, encerrar a sessão em uma aba, verificar zero caches próprios ao fim e ausência de dados do titular anterior. Fazer atualização com duas versões do build. |

## Comandos de verificação

A partir da raiz, depois de implementar as suítes previstas e instalar as dependências locais:

```bash
(cd client && npm run verify && npm run format:check)
(cd client && npm run test:e2e -- e2e/quick-entry.spec.ts e2e/pwa.spec.ts e2e/manual-reconciliation.spec.ts e2e/a11y-app.spec.ts)
(cd server && ./mvnw -Dit.test=ManualEntriesIT,IdempotencyIT verify)
(cd server && ./mvnw verify)
```

Em cada variante Caddy, apontar DELTA_TEST_ORIGIN para a instalação de teste. Para a CA interna, usar a raiz confiável do kit também no aparelho.

```bash
curl -fsSI "${DELTA_TEST_ORIGIN}/manifest.webmanifest"
curl -fsSI "${DELTA_TEST_ORIGIN}/sw.js"
```

Esperar MIME de manifesto e de JavaScript, no-cache no worker e recursos reais, inclusive os ícones nos tamanhos declarados. No DevTools, inspecionar Application → Manifest, Service Workers e Cache Storage. Registrar diagnóstico de instalação e resultado do lançamento standalone. Se a versão do Lighthouse incluir a auditoria PWA, arquivar também o relatório de installability; se não incluir, registrar essa condição e a versão junto da prova no navegador e no aparelho. [Orientação do Chromium](https://developer.chrome.com/docs/devtools/progressive-web-apps/).

Rodar axe/teclado em 320, 375, 768 e 1280 px, claro e escuro e valores mascarados. Guardar resultados, medições de passos e capturas sintéticas em evidence/ da feature durante a implementação. Conferir as falhas conhecidas do backend contra a baseline do projeto.
