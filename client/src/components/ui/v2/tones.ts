export type Tone = 'blue' | 'orange' | 'green' | 'violet' | 'rose' | 'sky' | 'neutral'

/** Círculo tonal de ícone: traço na cor do tom, fundo suave. */
export const TONE_CLASSES: Record<Tone, string> = {
  blue: 'bg-tone-blue-soft text-tone-blue',
  orange: 'bg-tone-orange-soft text-tone-orange',
  green: 'bg-tone-green-soft text-tone-green',
  violet: 'bg-tone-violet-soft text-tone-violet',
  rose: 'bg-tone-rose-soft text-tone-rose',
  sky: 'bg-tone-sky-soft text-tone-sky',
  neutral: 'bg-tone-neutral-soft text-tone-neutral',
}
