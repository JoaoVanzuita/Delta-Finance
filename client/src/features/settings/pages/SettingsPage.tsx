import { PageHeader, SectionHeader } from '@/components/ui/page-header'
import { AccountSettingsPage } from '@/features/auth/pages/AccountSettingsPage'
import { CategoriesPage } from '@/features/categories/pages/CategoriesPage'
import { CategorizationRulesPage } from '@/features/categorization/pages/CategorizationRulesPage'
import { IntegrationSetupPage } from '@/features/integration/pages/IntegrationSetupPage'
import { PrivacySettingsPage } from '@/features/privacy/pages/PrivacySettingsPage'

import { PreferencesPage } from './PreferencesPage'

const SECTIONS = [
  { id: 'instituicoes', label: 'Instituições' },
  { id: 'categorias', label: 'Categorias e regras' },
  { id: 'preferencias', label: 'Preferências' },
  { id: 'privacidade', label: 'Privacidade' },
  { id: 'conta', label: 'Conta' },
] as const

/**
 * Índice de Configurações.
 *
 * Reúne as cinco seções em uma página com âncoras, reutilizando os formulários
 * existentes. As URLs antigas continuam abrindo a mesma seção em seu contexto.
 */
export function SettingsPage() {
  return (
    <div className="space-y-8">
      <PageHeader
        overline="Configurações"
        title="Configurações"
        description="Instituições, categorias e regras, preferências, privacidade e conta no mesmo lugar."
      />

      <nav aria-label="Seções desta página" className="border-b border-line">
        <ul className="-mb-px flex flex-wrap gap-1">
          {SECTIONS.map((section) => (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                onClick={() => {
                  document.getElementById(section.id)?.focus({ preventScroll: true })
                }}
                className="inline-flex min-h-11 items-center border-b-2 border-transparent px-3 text-body-sm font-semibold text-ink-muted hover:border-line-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                {section.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <section
        id="instituicoes"
        tabIndex={-1}
        className="scroll-mt-24 space-y-4 focus-visible:outline-none"
      >
        <SectionHeader
          title="Instituições"
          description="Conexões do Meu Pluggy, importação e atualização dos dados."
        />
        <IntegrationSetupPage embedded />
      </section>

      <section
        id="categorias"
        tabIndex={-1}
        className="scroll-mt-24 space-y-4 focus-visible:outline-none"
      >
        <SectionHeader
          title="Categorias e regras"
          description="Classificação das transações e regras locais."
        />
        <h3 className="text-section-title font-semibold text-ink">Categorias</h3>
        <CategoriesPage embedded />
        <h3 className="pt-2 text-section-title font-semibold text-ink">Regras</h3>
        <CategorizationRulesPage embedded />
      </section>

      <section
        id="preferencias"
        tabIndex={-1}
        className="scroll-mt-24 space-y-4 focus-visible:outline-none"
      >
        <SectionHeader title="Preferências" description="Tema e cor principal." />
        <PreferencesPage embedded />
      </section>

      <section
        id="privacidade"
        tabIndex={-1}
        className="scroll-mt-24 space-y-4 focus-visible:outline-none"
      >
        <SectionHeader
          title="Privacidade"
          description="Exportação, desconexão e exclusão de dados."
        />
        <PrivacySettingsPage embedded />
      </section>

      <section
        id="conta"
        tabIndex={-1}
        className="scroll-mt-24 space-y-4 focus-visible:outline-none"
      >
        <SectionHeader title="Conta" description="Identidade, senha e sessão." />
        <AccountSettingsPage embedded />
      </section>
    </div>
  )
}
