// Limite do usuário extra, igual ao do servidor (backend: app_users/access.py, `ceiling`), que recusa o que passar.
const ORDEM = ['oculto', 'consulta', 'edicao']
export const menorNivel = (a, b) => (ORDEM.indexOf(a) <= ORDEM.indexOf(b) ? a : b)

/** Máximo por área. `doCliente` nulo = o cliente vê tudo. */
export function limiteDoExtra(areas, doCliente, todasAsContas) {
  return Object.fromEntries(areas.map(area => {
    const teto = doCliente ? doCliente[area.id] : 'edicao'
    if (todasAsContas) return [area.id, teto]
    if (area.empresa_toda) return [area.id, 'oculto']
    return [area.id, area.id === 'contas' ? menorNivel(teto, 'consulta') : teto]
  }))
}
