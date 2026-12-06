# Evidência — instalação e preview (T025)

Data: 06/12/2026. Build de distribuição gerado por `vite build` e servido por
`vite preview` em `http://127.0.0.1:4173` (origem potencialmente confiável do
Chromium). Não havia aparelho físico com a CA da LAN disponível neste ambiente;
a validação em telefone com CA/ACME permanece registrada como pendência de
campo abaixo.

## Ambiente

| Item | Versão / resultado |
| --- | --- |
| Node / npm | 24.21.0 / 11.19.0 |
| Playwright | 1.63.0 |
| Navegador | Google Chrome for Testing 153.0.8010.12 (Chromium headless) |
| Contexto | `127.0.0.1` — `isSecureContext: true` |
| Manifesto resolvido | `http://127.0.0.1:4173/manifest.webmanifest` |
| Erros do manifesto (`Page.getAppManifest`) | `[]` |
| Erros de instalabilidade (`Page.getInstallabilityErrors`) | `[]` |
| Service worker | escopo `http://127.0.0.1:4173/`, controlando a página |
| Cache ativo | `delta-shell-8a2a438c0336` (prefixo próprio + versão do build) |

## Manifesto e ícones

- Nome **Delta Finance**, `short_name` **Delta**, `lang` `pt-BR`.
- `display: standalone`, `scope: /`, `start_url: /dashboard`.
- `theme_color` e `background_color` `#f5f7fb`, alinhados à primeira pintura;
  `public/theme-bootstrap.js` e `lib/theme/preferences.ts` continuam trocando
  `meta[name=theme-color]` para claro `#f5f7fb` / escuro `#0a1120`.
- Ícones PNG reais 192×192, 512×512 e maskable 512×512; atalho “Novo
  lançamento” para `/dashboard?new=1`.
- Cabeçalhos no build: manifesto com MIME de manifesto e `no-cache`; worker com
  JavaScript e `no-cache` (conferidos no e2e e no smoke test de release).

## Comportamentos verificados no preview

- Ícone/atalho: a rota `/dashboard?new=1` abre o painel uma única vez após a
  sessão e remove `new` por `replace` (AuthFlow + e2e).
- Tema: axe em claro e escuro nas larguras 320, 375, 768 e 1280 px sem violações.
- Sessão expirada: 401 de sessão conhecida leva ao login com aviso (testes
  existentes e AuthFlow).
- Limpeza em duas abas: logout remove `delta-shell-*` nas duas abas; caches de
  API nunca aparecem no `Cache Storage`; POST/GET de API não são servidos nem
  reenfileirados offline (e2e `pwa.spec.ts`).
- Instalação real pelo ícone, atalho do sistema operacional e abertura em janela
  standalone: **não executada** neste ambiente por falta de aparelho físico e de
  CA instalada no dispositivo.

## Pendência de campo

Executar no telefone com o build distribuído por HTTPS confiável (CA interna ou
domínio ACME): abrir o ícone em janela própria, acionar “Novo lançamento” com e
sem sessão, alternar tema do sistema e repetir a limpeza de cache em duas abas.
Registrar navegador/versão do aparelho. A auditoria PWA do Lighthouse foi
descontinuada; usar o diagnóstico de instalação do Chromium (acima, vazio para
erros) e a abertura real como prova principal.
