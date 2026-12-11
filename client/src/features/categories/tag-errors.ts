import { ApiError } from '@/lib/api/problem'

export const TAG_NAME_CONFLICT_MESSAGE = 'Já existe uma tag com esse nome, ativa ou arquivada.'

/** Mensagem de erro de salvar tag: conflito de nome tem texto próprio. */
export function tagErrorMessage(caught: unknown, fallback: string): string {
  if (caught instanceof ApiError && caught.code === 'TAG_NAME_CONFLICT') {
    return TAG_NAME_CONFLICT_MESSAGE
  }
  return fallback
}
