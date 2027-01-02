// Ensaio determinístico. Não consulta provedor, não interpreta anexos e não publica mensagens.
export const padroes = { canais: 'ambos', midias: 'revisar', saudacao: '', transicao: '', escalonamento: '' }
export const canais = { ambos: 'WhatsApp e Instagram', whatsapp: 'WhatsApp', instagram: 'Instagram' }
export const midias = { revisar: 'Aguardar revisão humana', texto: 'Pedir detalhes em texto' }
export const tons = { acolhedor: 'Acolhedor', direto: 'Direto', tecnico: 'Técnico' }
export const cenarios = {
  inicio: 'Olá! Podem me ajudar?',
  midia: 'Enviei uma foto e um áudio.',
  humano: 'Quero falar com uma pessoa.',
}

export function previaAgente(perfil, rede, caso) {
  if (!perfil.ativo) return { motivo: 'Agente desativado. Ative a simulação para testar.' }
  if (perfil.canais !== 'ambos' && perfil.canais !== rede) return { motivo: 'Canal fora da configuração do agente.' }
  const pessoa = perfil.transicao.trim() || 'Vou chamar alguém da equipe para ajudar você.'
  if (caso === 'humano') return { mensagem: pessoa, motivo: 'Encaminhar para a equipe.' }
  if (caso === 'midia') {
    if (perfil.midias === 'revisar') return { motivo: 'Aguardar uma pessoa conferir os anexos.' }
    return { mensagem: 'Pode descrever sua dúvida em texto para eu ajudar?', motivo: 'A mídia não foi analisada.' }
  }
  const nome = perfil.nome.trim() || 'Assistente'
  const aberturas = {
    acolhedor: 'Olá! Eu sou ' + nome + '. Que bom receber sua mensagem! Como posso ajudar?',
    direto: 'Olá, aqui é ' + nome + '. Como posso ajudar?',
    tecnico: 'Olá, aqui é ' + nome + '. Qual é o produto e o que você precisa verificar?',
  }
  return { mensagem: perfil.saudacao.trim() || aberturas[perfil.tom] }
}
