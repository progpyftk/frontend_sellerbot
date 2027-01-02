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
