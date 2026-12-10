import { useEffect, useRef } from 'react'

/** Distância (px) que o dedo precisa percorrer para o gesto contar. */
export const PULL_THRESHOLD_PX = 72

/**
 * Puxar para baixo no topo da página (celular). Só dispara quando a página está na
 * posição zero e o toque desce ao menos `PULL_THRESHOLD_PX`. Não usa biblioteca:
 * listeners de toque passivos no próprio container.
 */
export function usePullToSync<T extends HTMLElement>(onPull: () => void, enabled: boolean) {
  const ref = useRef<T>(null)
  const onPullRef = useRef(onPull)

  useEffect(() => {
    onPullRef.current = onPull
  }, [onPull])

  useEffect(() => {
    const node = ref.current
    if (!node || !enabled) return

    let startY: number | null = null
    let distance = 0

    const onStart = (event: TouchEvent) => {
      const touch = event.touches[0]
      startY = window.scrollY <= 0 && event.touches.length === 1 && touch ? touch.clientY : null
      distance = 0
    }
    const onMove = (event: TouchEvent) => {
      if (startY === null) return
      const touch = event.touches[0]
      if (touch) distance = touch.clientY - startY
    }
    const onEnd = () => {
      if (startY !== null && distance >= PULL_THRESHOLD_PX) onPullRef.current()
      startY = null
      distance = 0
    }

    node.addEventListener('touchstart', onStart, { passive: true })
    node.addEventListener('touchmove', onMove, { passive: true })
    node.addEventListener('touchend', onEnd)
    node.addEventListener('touchcancel', onEnd)
    return () => {
      node.removeEventListener('touchstart', onStart)
      node.removeEventListener('touchmove', onMove)
      node.removeEventListener('touchend', onEnd)
      node.removeEventListener('touchcancel', onEnd)
    }
  }, [enabled])

  return ref
}
