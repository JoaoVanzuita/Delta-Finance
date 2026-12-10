import { Navigate, useLocation } from 'react-router'

/** `/goals` continua válido e ancora a seção de metas na página de Planejar (feature 032). */
export function GoalsPage() {
  const location = useLocation()
  return <Navigate to={`/budgets${location.search}#metas`} replace />
}
