// Regras da tela EAN-GS1 (ticket GS1-19) sem depender de componente: status das emissões, montagem
// do corpo do `PUT gs1/contas/<tiny_id>/` e leitura dos erros que o backend devolve (GS1-18).

import { mensagemDeErro } from './erros'

/**
 * Status de `Gs1Emissao` na ordem em que interessam ao usuário: primeiro o que pede ação.
 * `destaque` marca os que a tela realça na lista de emissões; o rótulo oficial vem do backend
 * (`status_rotulo`), este é o curto do filtro.
 */
export const STATUS_EMISSAO = [
  { id: 'incerto', rotulo: 'Incerto', variante: 'red', destaque: true },
  { id: 'bloqueado', rotulo: 'Bloqueado', variante: 'amber', destaque: true },
  { id: 'erro_tiny', rotulo: 'Erro no Tiny', variante: 'red', destaque: false },
  { id: 'recusado', rotulo: 'Recusado', variante: 'slate', destaque: false },
  { id: 'emitindo', rotulo: 'Emitindo', variante: 'sky', destaque: false },
  { id: 'emitido', rotulo: 'Emitido', variante: 'teal', destaque: false },
  { id: 'gravado_tiny', rotulo: 'Gravado no Tiny', variante: 'green', destaque: false },
]

const POR_ID = Object.fromEntries(STATUS_EMISSAO.map((s) => [s.id, s]))

export const varianteStatus = (status) => POR_ID[status]?.variante || 'slate'
export const rotuloStatus = (status) => POR_ID[status]?.rotulo || status
export const emDestaque = (status) => Boolean(POR_ID[status]?.destaque)

/** O backend só resolve `incerto` (GTIN conferido ou liberar) e `erro_tiny` (regravar no Tiny). */
export const resolvivel = (status) => status === 'incerto' || status === 'erro_tiny'

/** Contagem para o resumo da conta: só os status com pelo menos uma emissão, na ordem de `STATUS_EMISSAO`. */
export function resumoContagem(contagem = {}) {
  return STATUS_EMISSAO.filter((s) => (contagem?.[s.id] || 0) > 0).map((s) => ({ ...s, total: contagem[s.id] }))
}

export const ROTULO_CAMPO = {
  client_id: 'Client ID',
  client_secret: 'Client secret',
  username: 'Usuário',
  password: 'Senha',
  marca: 'Marca',
  cad: 'CAD',
  uf: 'UF',
  gpc_padrao: 'GPC padrão',
  ambiente: 'Ambiente',
  limite_diario: 'Limite diário',
}

/** Formulário inicial a partir de uma linha de `GET gs1/contas/`. Segredos nunca voltam: começam vazios. */
export function formularioDaConta(conta = {}) {
  return {
    client_id: conta.client_id || '',
    client_secret: '',
    username: conta.username || '',
    password: '',
    ambiente: conta.ambiente || 'hml',
    cad: conta.cad || '',
    marca: conta.marca || '',
    uf: conta.uf || 'SP',
    gpc_padrao: conta.gpc_padrao || '',
    emissao_automatica: Boolean(conta.emissao_automatica),
    limite_diario: conta.limite_diario ?? 20,
  }
}

/**
 * Corpo do `PUT`. `client_secret`/`password` só vão quando o usuário digitou algo: mandar vazio não
 * apaga no backend, mas mandar a chave faz ele testar o login na GS1 de novo sem necessidade.
 */
export function corpoDoPut(form) {
  const corpo = {
    client_id: form.client_id.trim(),
    username: form.username.trim(),
    ambiente: form.ambiente,
    cad: form.cad.trim(),
    marca: form.marca.trim(),
    uf: form.uf.trim().toUpperCase(),
    gpc_padrao: form.gpc_padrao.trim(),
    emissao_automatica: Boolean(form.emissao_automatica),
    limite_diario: Number(form.limite_diario),
  }
  if (form.client_secret.trim()) corpo.client_secret = form.client_secret.trim()
  if (form.password.trim()) corpo.password = form.password.trim()
  return corpo
}

/** Mensagem do erro do `PUT`: `faltando` vira lista de campos legível; `credencial` e os demais, o texto do backend. */
export function mensagemErroConta(e) {
  const faltando = e?.response?.data?.faltando
  if (Array.isArray(faltando) && faltando.length) {
    return `Preencha: ${faltando.map((c) => ROTULO_CAMPO[c] || c).join(', ')}.`
  }
  return mensagemDeErro(e, 'Não foi possível salvar a configuração GS1.', ['credencial'])
}
