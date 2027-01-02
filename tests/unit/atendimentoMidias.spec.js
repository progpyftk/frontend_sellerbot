import { describe, expect, it } from 'vitest'
import { anexoLocal, exemplo, limite } from 'src/components/atendimento/midias'
import { padroes, previaAgente } from 'src/components/atendimento/previaAgente'

describe('Anexos locais', () => {
  it.each([
    ['image/png', 'foto'], ['image/jpeg', 'foto'], ['image/webp', 'foto'], ['application/pdf', 'pdf'],
    ['audio/mpeg', 'audio'], ['audio/mp4', 'audio'], ['audio/x-m4a', 'audio'], ['audio/webm;codecs=opus', 'audio'],
    ['audio/wav', 'audio'], ['audio/ogg', 'audio'], ['audio/aac', 'audio'],
  ])('aceita %s até o limite', (type, tipo) => {
    const arquivo = { type, size: limite, name: 'arquivo.' + tipo }
    expect(anexoLocal(arquivo)).toEqual({ tipo, nome: arquivo.name, arquivo })
  })
  it.each(['image/svg+xml', 'text/html', 'application/javascript', 'video/mp4', '', 'text/plain'])('rejeita %s mesmo com extensão pdf', type => {
    expect(() => anexoLocal({ name: 'anexo.pdf', type, size: 4 })).toThrow()
  })
  it.each([0, limite + 1])('recusa arquivo de %s bytes', size => {
    expect(() => anexoLocal({ type: 'audio/mp4', size })).toThrow()
  })
  it.each(['https://invalido.test/a.mp3', null, '__proto__', 'constructor'])('não resolve referência arbitrária %s', id => {
    expect(exemplo(id)).toEqual([])
  })
  it('separa os dois exemplos locais por marca', () => {
    const [fonte, voz] = exemplo('fonte')
    const [vaso, cliente] = exemplo('orquidea')
    expect(fonte.src).not.toEqual(vaso.src)
    expect(voz.src).not.toEqual(cliente.src)
    expect(voz.roteiro).toContain('pino')
    expect(cliente.roteiro).toContain('vaso')
  })
})
describe('Prévia sem envio', () => {
  const perfil = { ...padroes, nome: 'Equipe', ativo: true, tom: 'direto' }
  it.each(['whatsapp', 'instagram'])('não sugere em %s com perfil inativo', rede => {
    expect(previaAgente({ ...perfil, ativo: false }, rede, 'inicio').mensagem).toBeUndefined()
  })
  it.each(['acolhedor', 'direto', 'tecnico'])('personaliza abertura com tom %s', tom => {
    expect(previaAgente({ ...perfil, tom }, 'instagram', 'inicio').mensagem).toContain('Equipe')
    expect(previaAgente({ ...perfil, tom, saudacao: ' Bom dia! ' }, 'whatsapp', 'inicio').mensagem).toBe('Bom dia!')
  })
  it('anexos aguardam uma pessoa por padrão', () => {
    expect(previaAgente(perfil, 'whatsapp', 'midia').mensagem).toBeUndefined()
  })
  it('não sugere em canal fora do escopo', () => {
    expect(previaAgente({ ...perfil, canais: 'instagram' }, 'whatsapp', 'humano').mensagem).toBeUndefined()
  })
})

describe('Documentos em simulação', () => {
  it.each([
    ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'docx'],
    ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'xlsx'],
    ['application/pdf', 'pdf'],
  ])('confere formato, extensão e início de %s', async (type, ext) => {
    const { verificarDocumento } = await import('src/components/atendimento/midias')
    const file = new File([ext === 'pdf' ? '%PDF-1.4' : 'PK\u0003\u0004'], 'teste.' + ext, { type })
    await verificarDocumento(anexoLocal(file))
    expect(() => anexoLocal(new File(['x'], 'teste.exe', { type }))).toThrow()
    await expect(verificarDocumento(anexoLocal(new File(['errado'], 'teste.' + ext, { type })))).rejects.toThrow()
  })
})
