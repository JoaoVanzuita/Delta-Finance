# Contrato da instalação web

| Recurso público | Resultado esperado no build distribuído |
| --- | --- |
| `/manifest.webmanifest` | 200 com `application/manifest+json` e link rel=manifest no HTML. Nome Delta Finance, short_name identificável, lang pt-BR, escopo da origem na raiz, display standalone e start_url /dashboard. |
| Ícones | PNG quadrados reais de 192×192 e 512×512 para uso geral e ícone maskable com área segura para recorte. URLs estáticas da mesma origem respondem com imagem e tamanho declarados. |
| Atalho | shortcuts inclui “Novo lançamento”, com URL /dashboard?new=1. Abrir o painel somente após validação de sessão. Consumir apenas new=1 por replace, preservando demais parâmetros. Um refresh posterior não reabre o painel. |
| `/sw.js` | 200 com MIME de JavaScript, `Cache-Control: no-cache` e escopo na raiz. Registro no build de produção em contexto seguro com suporte. Falta de suporte mantém o fluxo web normal. |
| Cores | Reutilizar as cores do tema do shell no manifesto e a meta theme-color dinâmica existente no HTML, na primeira pintura e ao trocar preferências. |
| Hospedagem | As rotas da SPA atendem navegação direta e o atalho. Manifesto, ícones e worker devem servir o conteúdo real ou 404, sem cair no fallback da SPA. Preservar política de segurança e `/api/*` no proxy. |

**Cache permitido.** Usar lista fechada gerada a partir do build da mesma origem. Permitir o HTML público canônico do shell, JS/CSS versionados, bootstrap do tema e ícones/recursos públicos explicitamente listados. Cachear apenas GET validado com resposta bem-sucedida, tipo esperado e sem redirecionamento para conteúdo de sessão. Para navegação offline, usar apenas o shell canônico e indicar indisponibilidade da conexão. Não gravar a URL de navegação ou sua query como chave do shell.

**Rede e sessão.** Toda chamada a /api ou /api/*, inclusive autenticação, exportação, leituras e escritas, sai do tratamento de cache antes de qualquer fallback. Outros métodos e origens também ficam fora. Nunca servir HTML de contingência a uma chamada de API, enfileirar POST ou replicar dados do TanStack Query para armazenamento persistente. Falha de instalação ou de atualização de uma versão não deixa shell misto.

**Logout.** Limpar cache financeiro em memória pela rotina de sessão existente. Apagar todos os caches pertencentes ao shell do Delta, inclusive versões antigas e quando a página ainda não tiver controlador. Coordenar a exclusão com o worker para que escritas anteriores ao logout não repovoem o cache. A confirmação da limpeza corresponde ao término da operação. Validar também logout em duas abas. A aplicação instalada pode voltar a preparar recursos públicos em uma sessão de uso posterior.
