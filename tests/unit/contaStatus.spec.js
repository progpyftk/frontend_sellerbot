import { describe, expect, it } from 'vitest'

import { pendencias, resumo, sugestoes } from 'src/utils/contaStatus'

const AGORA = new Date('2026-12-16T15:00:00Z').getTime()
const conta = (niveis, conferido_em = '2026-12-16T10:00:00Z') => ({
  conferido_em, achados: niveis.map((nivel) => ({ nivel, item: 'x', detalhe: 'y' })),
})

describe('status das contas (SKL-14)', () => {
  it('conta como pendência o que corrigir e o que não foi lido, não as sugestões', () => {
    const c = conta(['corrigir', 'decidir', 'nao_lido', 'aviso'])
    expect(pendencias(c)).toHaveLength(2)
    expect(sugestoes(c)).toHaveLength(1)
    expect(resumo([c, conta([])], AGORA)).toEqual({ tom: 'alerta', texto: 'Contas: 2 pendências' })
  })

  it('só diz "em ordem" com conferência recente', () => {
    expect(resumo([conta(['decidir'])], AGORA).tom).toBe('ok')
    expect(resumo([conta([], '2026-12-14T10:00:00Z')], AGORA).texto).toBe('Contas: conferência atrasada')
    expect(resumo([], AGORA).texto).toBe('Contas: sem conferência')
  })
})
