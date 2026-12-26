import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.hoisted(() => { globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} } })
vi.mock('boot/axios', () => ({ api: { get: vi.fn(), post: vi.fn(), defaults: { headers: { common: {} } } } }))
import { api } from 'boot/axios'
import routes from 'src/router/routes'
import { useStore } from 'src/stores/store'
import { AREA_POR_ROTA, filtrarMenu, podeAbrir, ROTAS_DE_GESTAO, ROTAS_LIVRES } from 'src/utils/acessos'

describe('áreas por login', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('toda tela do /app tem área definida', () => {
    const names = routes.find(r => r.path === '/app').children.filter(r => r.component).map(r => r.name)
    expect(names.filter(name => !AREA_POR_ROTA[name] && ![...ROTAS_LIVRES, ...ROTAS_DE_GESTAO].includes(name))).toEqual([])
    expect(names.length).toBeGreaterThan(25)
  })
  it('o menu perde os itens ocultos e as seções vazias', () => {
    const menu = [
      { title: 'ML', items: [{ route: 'orders' }, { route: 'ads' }] },
      { title: 'Fiscal', items: [{ route: 'fiscal' }] },
      { title: 'Financeiro', route: 'financeiro' },
      { title: 'Sistema', items: [{ route: 'accounts' }, { route: 'user-config' }] },
    ]
    const result = filtrarMenu(menu, { areas: { vendas: 'consulta', ads: 'oculto' } })
    expect(result.map(s => [s.title, s.items.map(i => i.route)])).toEqual([['ML', ['orders']], ['Sistema', ['user-config']]])
    expect(filtrarMenu(menu, { areas: null })).toEqual(menu)
  })
  it('a tela de acessos só abre para quem gerencia', () => {
    expect([{ areas: null }, { areas: null, is_staff: true, nivel: 'equipe', gerencia_acessos: false }, { areas: null, gerencia_acessos: true }]
      .map(user => podeAbrir(user, 'acessos'))).toEqual([false, false, true])
  })
  it('a tela aberta decide se o login escreve', () => {
    const store = useStore()
    store.currentUser = { areas: { vendas: 'consulta', ads: 'edicao' } }
    store.currentRoute = 'orders'
    expect([store.isReadOnly, store.canWrite]).toEqual([true, false])
    store.currentRoute = 'ads'
    expect(store.canWrite).toBe(true)
    store.currentUser = { areas: null }
    store.currentRoute = 'orders'
    expect(store.canWrite).toBe(true)
    store.currentUser = { areas: null, is_read_only: true }
    expect(store.canWrite).toBe(false)
  })
  it('falha de rede ao conferir a sessão não derruba o login', async () => {
    const store = useStore()
    store.authToken = 't'
    store.currentUser = { id: 1, areas: null }
    api.get.mockRejectedValueOnce(new Error('rede'))
    await store.refreshSession()
    expect(store.currentUser.id).toBe(1)
    expect(store.isAuthenticated).toBe(true)
  })
})
