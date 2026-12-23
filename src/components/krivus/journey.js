// A fase organiza o acervo. Só um registro comercial altera o estágio contratual.
export const phaseOptions = [
  { value: 'apresentacao', label: 'Apresentação' },
  { value: 'proposta', label: 'Proposta' },
  { value: 'contrato', label: 'Contrato' },
  { value: 'acompanhamento', label: 'Acompanhamento' },
]

export const phaseName = fase => phaseOptions.find(item => item.value === fase)?.label || 'A classificar'
export const displayDate = date => date?.slice(0, 10).split('-').reverse().join('/') || 'A definir'
export const safeLink = url => /^https:\/\/[^/\s]+/i.test(url || '') ? url : null
export const canRelease = doc => doc.fase && doc.fase !== 'contrato' && doc.status === 'finalizado' && !doc.arquivado && !doc.url_externa &&
  !['contrato', 'termo_adesao', 'recibo_pagamento', 'nf'].includes(doc.tipo)

export function apiError(error, fallback) {
  const data = error?.response?.data
  if (!data || typeof data !== 'object') return fallback
  const detail = data.detail || data.error || Object.values(data).flat()[0]
  return typeof detail === 'string' ? detail : fallback
}
