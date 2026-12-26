// A fase organiza o acervo. Só um registro comercial altera o estágio contratual.
export const phaseOptions = [
  { value: 'apresentacao', label: 'Apresentação' },
  { value: 'proposta', label: 'Proposta' },
  { value: 'contrato', label: 'Contrato' },
  { value: 'acompanhamento', label: 'Acompanhamento' },
]

// A carteira agrupa por situação. A ficha mantém o acervo nas quatro fases.
export const situations = [
  { value:'prospeccao', label:'Prospecção', phase:'apresentacao' },
  { value:'proposta', label:'Proposta', phase:'proposta' },
  { value:'assinatura', label:'Assinatura', phase:'contrato' },
  { value:'ativo', label:'Cliente ativo', phase:'acompanhamento' },
  { value:'encerrado', label:'Encerrado' },
]

export function dueLabel(date) {
  if (!date) return 'Sem prazo'
  const [today, tomorrow] = datesFromToday()
  if (date === today.value) return 'Hoje'
  if (date === tomorrow.value) return 'Amanhã'
  return (date < today.value ? 'Venceu em ' : '') + displayDate(date)
}

export const phaseName = fase => phaseOptions.find(item => item.value === fase)?.label || 'A classificar'
export const displayDate = date => date?.slice(0, 10).split('-').reverse().join('/') || 'A definir'
export const safeLink = url => /^https:\/\/[^/\s]+/i.test(url || '') ? url : null
export const canRelease = doc => doc.fase && doc.fase !== 'contrato' && doc.status === 'finalizado' && !doc.arquivado && !doc.url_externa &&
  !['contrato', 'termo_adesao', 'aditivo', 'rescisao', 'recibo_pagamento', 'nf'].includes(doc.tipo)

export function apiError(error, fallback) {
  const data = error?.response?.data
  if (!data || typeof data !== 'object') return fallback
  const detail = data.detail || data.error || Object.values(data).flat()[0]
  return Array.isArray(detail) && typeof detail[0] === 'string' ? detail[0] : typeof detail === 'string' ? detail : fallback
}

// O prazo é uma data comercial em São Paulo, independente do fuso do dispositivo.
export function datesFromToday() {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date())
  return ['Hoje', 'Amanhã', 'Em 7 dias'].map((label, index) => {
    const day = new Date(today + 'T12:00:00Z')
    day.setUTCDate(day.getUTCDate() + [0, 1, 7][index])
    return { label, value: day.toISOString().slice(0, 10) }
  })
}

export function readAmount(input) {
  const value = String(input ?? '').trim().replace(/^R\$\s*/i, '')
  if (!/^(?:\d{1,8}(?:[.,]\d{1,2})?|\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?)$/.test(value)) return null
  const number = Number(value.includes(',') || /\.\d{3}$/.test(value) ? value.replaceAll('.', '').replace(',', '.') : value)
  return number < 1e8 ? number : null
}
