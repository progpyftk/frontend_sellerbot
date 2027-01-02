// Formatos do simulador. O arquivo só é transferido ao confirmar uma operação no SellerBot.
import fotoFonte from 'src/assets/atendimento/fonte.webp'
import fotoVaso from 'src/assets/atendimento/orquidea.webp'
import vozFonte from 'src/assets/atendimento/fonte.mp3'
import vozVaso from 'src/assets/atendimento/orquidea.mp3'

const exemplos = {
  fonte: [
    { tipo: 'foto', src: fotoFonte, nome: 'Fonte de notebook' },
    { tipo: 'audio', src: vozFonte, nome: 'Áudio do cliente',
      roteiro: 'Oi, tudo bem? Eu mandei uma foto da fonte. Como é que eu confiro se esse pino serve no meu notebook?' },
  ],
  orquidea: [
    { tipo: 'foto', src: fotoVaso, nome: 'Vaso e substrato para orquídeas' },
    { tipo: 'audio', src: vozVaso, nome: 'Áudio do cliente',
      roteiro: 'Oi, boa tarde! Vocês têm esse kit da foto? Queria saber se o substrato já vem junto com o vaso.' },
  ],
}
export const exemplo = id => Object.hasOwn(exemplos, id) ? exemplos[id] : []
export const limite = 10 * 1024 ** 2
export const tamanho = n => n >= 1024 ** 2 ? (n / 1024 ** 2).toFixed(1).replace('.', ',') + ' MB' : Math.ceil(n / 1024) + ' KB'
const documentos = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
}
export const formatos = ['image/jpeg', 'image/png', 'image/webp', 'audio/mpeg', 'audio/mp4', 'audio/ogg',
  'audio/wav', 'audio/webm', 'audio/aac', '.m4a', '.opus', ...Object.keys(documentos)].join(',')
export function anexoLocal(file) {
  if (!file.size) throw Error('O arquivo está vazio.')
  if (file.size > limite) throw Error('Escolha um arquivo de até 10 MB.')
  const mime = file.type.split(';')[0]
  const tipo = {
    'image/jpeg': 'foto', 'image/png': 'foto', 'image/webp': 'foto',
    'audio/mpeg': 'audio', 'audio/mp4': 'audio', 'audio/x-m4a': 'audio', 'audio/ogg': 'audio',
    'audio/wav': 'audio', 'audio/x-wav': 'audio', 'audio/webm': 'audio', 'audio/aac': 'audio',
    'audio/opus': 'audio', ...documentos,
  }[mime]
  if (typeof tipo !== 'string') throw Error('Use foto JPG, PNG ou WebP, áudio, PDF, DOCX ou XLSX.')
  if (Object.hasOwn(documentos, mime) && !file.name.toLowerCase().endsWith('.' + tipo)) {
    throw Error('A extensão do documento não corresponde ao formato.')
  }
  return { tipo, nome: file.name, arquivo: file }
}

// Os documentos nunca são interpretados como HTML nem abertos dentro da aplicação.
export async function verificarDocumento(anexo) {
  if (!['pdf', 'docx', 'xlsx'].includes(anexo.tipo)) return
  const bytes = new Uint8Array(await anexo.arquivo.slice(0, 5).arrayBuffer())
  const inicio = String.fromCharCode(...bytes)
  const prefixo = anexo.tipo === 'pdf' ? '%PDF-' : 'PK\u0003\u0004'
  if (!inicio.startsWith(prefixo)) throw Error('O conteúdo não corresponde ao formato do documento.')
}
