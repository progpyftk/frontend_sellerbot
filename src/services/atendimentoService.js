// O servidor deriva a empresa do login e do X-Cliente da aba, nunca do corpo da ação.
import { api } from 'boot/axios'

const base = '/api/atendimento/conversas/'

export const listar = async (params, signal) => (await api.get(base, { params, signal })).data
export const consultar = async (id, cursor, signal) =>
  (await api.get(base + id + '/', { params: { cursor }, signal })).data

export async function executar(item, acao, destino, signal) {
  const body = { acao, operacao: crypto.randomUUID(), versao: item.versao }
  if (acao === 'transferir') body.destino = destino
  return (await api.post(base + item.id + '/acoes/', body, { signal })).data
}

const central = '/api/atendimento/'
export const empresas = async signal => (await api.get('/users/atendimento/empresas/', { signal })).data
export const comercial = async (params, signal) => (await api.get(central + 'comercial/', { params, signal })).data
export const canais = async signal => (await api.get(central + 'canais/', { signal })).data
export const agente = async signal => (await api.get(central + 'agente/', { signal })).data
export const salvarAgente = async (dados, signal) => (await api.put(central + 'agente/', dados, { signal })).data
export const vender = async (item, dados, signal) =>
  (await api.post(base + item.id + '/comercial/', { ...dados, versao: item.versao }, { signal })).data

export async function registrarSimulacao(id, dados, arquivo, signal) {
  let body = dados
  if (arquivo) {
    body = new FormData()
    body.append('dados', JSON.stringify(dados))
    body.append('arquivo', arquivo)
  }
  return (await api.post(base + id + '/simulacao/', body, { signal, timeout: 45000 })).data
}

export const baixarAnexo = async (id, mensagem, signal) =>
  (await api.get(base + id + '/anexos/' + mensagem + '/', { signal, responseType: 'blob' })).data
