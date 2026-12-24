export const situations = {
  aguardando_assinatura: { label: 'Aguardando assinatura', tone: 'wait' },
  valido: { label: 'Válido', tone: 'ok' },
  reciclagem: { label: 'Reciclagem', tone: 'late', help: 'Um procedimento deste termo ganhou versão nova. Treine de novo e emita outro termo.' },
  cancelado: { label: 'Cancelado', tone: 'off' },
}

export function byTrack(rows) {
  const tracks = new Map()
  for (const row of rows) {
    if (!tracks.has(row.trilha)) tracks.set(row.trilha, { value: row.trilha, label: row.trilha_label, items: [] })
    tracks.get(row.trilha).items.push(row)
  }
  return [...tracks.values()]
}

/** "1,5" vira 90. O termo registra a carga em minutos; quem preenche pensa em horas. */
export function hoursToMinutes(input) {
  const text = String(input ?? '').trim().replace(',', '.')
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(text)) return null
  const minutes = Math.round(Number(text) * 60)
  return minutes >= 1 && minutes <= 12000 ? minutes : null
}

export function duration(minutes) {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (!hours) return rest + ' min'
  return hours + 'h' + (rest ? String(rest).padStart(2, '0') : '')
}

const plural = (list, one, many) => list.length + ' ' + (list.length === 1 ? one : many)

export function applySummary({ criados = [], atualizados = [] }) {
  const parts = []
  if (criados.length) parts.push(plural(criados, 'rascunho criado', 'rascunhos criados'))
  if (atualizados.length) parts.push(plural(atualizados, 'versão nova aberta', 'versões novas abertas'))
  return parts.length ? parts.join(' e ') + '. Revise e finalize cada procedimento.' : 'Nada mudou: os procedimentos já estavam atualizados.'
}
