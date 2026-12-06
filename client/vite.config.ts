import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const srcDirectory = fileURLToPath(new URL('./src', import.meta.url))
const distDirectory = fileURLToPath(new URL('./dist', import.meta.url))

function filesUnder(directory: string, current = directory): string[] {
  return readdirSync(current).flatMap((entry) => {
    const absolute = join(current, entry)
    return statSync(absolute).isDirectory() ? filesUnder(directory, absolute) : [absolute]
  })
}

/**
 * Escreve `/sw.js` com uma lista fechada dos recursos públicos do build.
 *
 * A lista é derivada do `dist` final; nenhuma resposta de API ou arquivo de
 * desenvolvimento entra no cache. A versão muda quando o conjunto de arquivos
 * ou seus tamanhos mudam, permitindo descartar versões antigas na ativação.
 */
function pwaServiceWorker(): Plugin {
  return {
    name: 'delta-finance-pwa-service-worker',
    apply: 'build',
    closeBundle() {
      const swPath = join(distDirectory, 'sw.js')
      const absoluteFiles = filesUnder(distDirectory).filter(
        (file) => file !== swPath && !file.endsWith('.map'),
      )
      const files = absoluteFiles
        .map((file) => `/${relative(distDirectory, file).split(sep).join('/')}`)
        .sort()
      const precache = Array.from(new Set(['/', '/index.html', ...files])).sort()
      const version = createHash('sha256')
        .update(
          absoluteFiles
            .map((file) => `${relative(distDirectory, file)}:${statSync(file).size}`)
            .join('|'),
        )
        .digest('hex')
        .slice(0, 12)

      const source = readFileSync(swPath, 'utf8')
        .replace("/*__DELTA_PRECACHE__*/ ['/', '/index.html']", JSON.stringify(precache))
        .replaceAll('__DELTA_BUILD_VERSION__', version)
      writeFileSync(swPath, source)
    },
  }
}

export default defineConfig({
  plugins: [pwaServiceWorker(), react(), tailwindcss()],
  resolve: {
    alias: {
      '@': srcDirectory,
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:8080',
        changeOrigin: false,
      },
    },
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
})
