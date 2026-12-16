// Regras de exibição do status diário das contas (SKL-14). O backend classifica; aqui só se agrupa.

const PENDENCIA = ['corrigir', 'nao_lido']
const HORAS_ATRASO = 26

export const pendencias = (conta) => conta.achados.filter((a) => PENDENCIA.includes(a.nivel))
export const sugestoes = (conta) => conta.achados.filter((a) => a.nivel === 'decidir')
export const avisos = (conta) => conta.achados.filter((a) => a.nivel === 'aviso')

/** A rotina é diária: passou de 26 h sem conferir, o status mostrado já não vale. */
export const atrasada = (conta, agora = Date.now()) =>
  agora - new Date(conta.conferido_em).getTime() > HORAS_ATRASO * 3600 * 1000

/** Resumo do indicador do topo. Sem conferência nunca aparece como "em ordem". */
export function resumo(contas, agora = Date.now()) {
  if (!contas.length) return { tom: 'neutro', texto: 'Contas: sem conferência' }
  const total = contas.reduce((n, c) => n + pendencias(c).length, 0)
  if (total) return { tom: 'alerta', texto: `Contas: ${total} ${total === 1 ? 'pendência' : 'pendências'}` }
  if (contas.some((c) => atrasada(c, agora))) return { tom: 'neutro', texto: 'Contas: conferência atrasada' }
  return { tom: 'ok', texto: 'Contas em ordem' }
}
