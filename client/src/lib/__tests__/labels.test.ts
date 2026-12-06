import { describe, expect, it } from 'vitest'

import { CARD_UNDETAILED_CATEGORY_ID, CARD_UNDETAILED_CATEGORY_NAME } from '../labels'

describe('rótulos de grupos públicos', () => {
  it('identifica a fatura oficial sem detalhamento', () => {
    expect(CARD_UNDETAILED_CATEGORY_ID).toBe('00000000-0000-0000-0000-00000000ca7d')
    expect(CARD_UNDETAILED_CATEGORY_NAME).toBe('Cartão sem detalhamento')
  })
})
