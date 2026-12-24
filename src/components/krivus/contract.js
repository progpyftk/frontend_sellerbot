/** "2027-01-01" vira "01/2027". */
export const monthLabel = date => date ? date.slice(0, 7).split('-').reverse().join('/') : 'A definir'

/** Mensalidade em vigor em um mês ("2027-01"). A cobrança é do mês do serviço, não do valor de hoje. */
export function feeFor(contract, month) {
  const started = contract.historico.filter(c => c.vigente_desde.slice(0, 7) <= month)
  if (!started.length) return Number(contract.mensalidade.inicial)
  return Number(started.reduce((a, b) => (a.vigente_desde > b.vigente_desde ? a : b)).valor)
}

/** Percentual de 0,01 a 100, com até duas casas. Aceita "4,12". */
export function readPercent(input) {
  const text = String(input ?? '').trim().replace('%', '').trim().replace(',', '.')
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(text)) return null
  const value = Number(text)
  return value >= 0.01 && value <= 100 ? value : null
}

/** Contas em inteiros, para a prévia bater com o arredondamento do servidor. */
export function adjusted(fee, percent) {
  const cents = Math.round(fee * 100)
  const basis = 10000 + Math.round(percent * 100)
  return Math.floor((cents * basis + 5000) / 10000) / 100
}

export const signatureStates = {
  assinado: { label: 'Assinado', tone: 'ok' },
  aguardando: { label: 'Aguardando assinatura', tone: 'wait' },
  em_preparo: { label: 'Em preparo', tone: '' },
}
