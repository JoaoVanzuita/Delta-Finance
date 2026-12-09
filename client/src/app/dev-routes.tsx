import { lazy } from 'react'

import type { RouteObject } from 'react-router'

/**
 * Rotas só de desenvolvimento. `import.meta.env.DEV` vira `false` no build de
 * produção, então a rota e o chunk da galeria do design system não existem lá.
 */
const DesignSystemPage = import.meta.env.DEV
  ? lazy(() =>
      import('@/features/design-system/DesignSystemPage').then((module) => ({
        default: module.DesignSystemPage,
      })),
    )
  : null

export const devRoutes: RouteObject[] = DesignSystemPage
  ? [{ path: '_ds', element: <DesignSystemPage /> }]
  : []
