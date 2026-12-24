export function formatCurrency(v) {
  if (!v && v !== 0) return '—'
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)
}
export function formatDate(d) {
  if (!d) return '—'
  const [y, m, day] = d.split('-')
  return `${day}/${m}/${y}`
}

export function formatMonth(d) {
  if (!d) return '—'
  const [y, m] = d.split('-')
  return `${m}/${y}`
}

// Somar centavos evita acumular diferenças de arredondamento no extrato.
export function balance(rows) {
  const totals = { pago: 0, pendente: 0, atrasado: 0 }
  let next = null
  let latest = null
  for (const row of rows) {
    if (!['pago', 'pendente', 'atrasado'].includes(row.status)) continue
    totals[row.status] += Math.round(Number(row.valor) * 100)
    if (row.status === 'pago') {
      if (row.data_pagamento && (!latest || row.data_pagamento > latest.data_pagamento)) latest = row
    } else if (!next || row.data_vencimento < next.data_vencimento) next = row
  }
  return {
    received: totals.pago / 100,
    pending: totals.pendente / 100,
    overdue: totals.atrasado / 100,
    open: (totals.pendente + totals.atrasado) / 100,
    next, latest,
  }
}
