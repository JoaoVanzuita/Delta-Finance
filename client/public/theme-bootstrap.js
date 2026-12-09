/*
 * Resolve o tema antes da primeira pintura.
 *
 * Arquivo externo (não inline) para permanecer compatível com a CSP
 * `script-src 'self'` da instalação. Lê somente preferências visuais; nenhum
 * dado financeiro é armazenado.
 */
;(function () {
  try {
    var PREFIX = 'delta.prefs'
    var active = localStorage.getItem(PREFIX + '.active') || 'guest'
    var raw = localStorage.getItem(PREFIX + '.' + active)
    var prefs = raw ? JSON.parse(raw) : {}
    var themes = ['light', 'dark', 'system']
    var preference = themes.indexOf(prefs.theme) >= 0 ? prefs.theme : 'system'
    var resolved =
      preference === 'system'
        ? window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light'
        : preference
    var root = document.documentElement
    root.setAttribute('data-theme', resolved)
    root.setAttribute('data-theme-preference', preference)
    root.style.colorScheme = resolved
    var meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', resolved === 'dark' ? '#0e0e10' : '#f6f6f4')
  } catch (error) {
    /* localStorage indisponível: mantém o padrão claro do HTML. */
  }
})()
