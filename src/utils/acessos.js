// Áreas liberadas por login de cliente (KRV-32). O servidor recusa o que estiver fechado
// (backend: app_users/access.py); aqui só escolhemos o que mostrar. `areas` nulo = sem limite.

/** Área exigida por cada tela do /app. Tela fora do mapa fica fechada para login com limite. */
export const AREA_POR_ROTA = {
  dashboard: 'vendas', orders: 'vendas', 'shopee-orders': 'vendas', 'tiktokshop-orders': 'vendas',
  items: 'anuncios', 'item-changes': 'anuncios', 'items-seo-review': 'anuncios', 'item-details': 'anuncios',
  'item-analytics': 'anuncios', 'shopee-items': 'anuncios', 'tiktokshop-items': 'anuncios',
  ads: 'ads', 'shopee-ads': 'ads',
  promotions: 'promocoes', 'promotions-ads': 'promocoes', 'promotions-advisor': 'promocoes',
  'promotions-advisor-anuncios': 'promocoes', 'promotions-advisor-activity': 'promocoes',
  'promotions-advisor-automacao': 'promocoes', 'shopee-discounts': 'promocoes', 'shopee-vouchers': 'promocoes',
  'shopee-flash-sales': 'promocoes',
  'market-intelligence': 'mercado',
  products: 'custos', 'ean-gs1': 'custos',
  'delivery-carriers': 'logistica', 'delivery-audit': 'logistica',
  fiscal: 'fiscal',
  financeiro: 'financeiro',
  atendimento: 'atendimento',
  'sellerbot-ai': 'ia',
  accounts: 'contas', 'system-health': 'contas',
}
/** Telas do próprio login, sempre abertas. */
export const ROTAS_LIVRES = ['user-config']
/** Só para dev, master e o login principal do cliente. */
export const ROTAS_DE_GESTAO = ['acessos']

export function podeAbrir(user, rota) {
  // Nem o acesso irrestrito às áreas substitui a liberação do piloto pelo servidor.
  if (rota === 'atendimento' && user?.atendimento_habilitado !== true) return false
  if (ROTAS_DE_GESTAO.includes(rota)) return !!user?.gerencia_acessos
  if (!user?.areas || ROTAS_LIVRES.includes(rota)) return true
  return ['consulta', 'edicao'].includes(user.areas[AREA_POR_ROTA[rota]])
}

/** Primeira tela liberada, para quem não vê o Dashboard. */
export function primeiraRota(user) {
  return Object.keys(AREA_POR_ROTA).find(rota => podeAbrir(user, rota)) || ROTAS_LIVRES[0]
}

/** Tira do menu o que o login não abre; seção sem itens some. */
export function filtrarMenu(sections, user) {
  return sections
    .map(section => (section.items ? { ...section, items: section.items.filter(item => podeAbrir(user, item.route)) } : section))
    .filter(section => (section.items ? section.items.length : podeAbrir(user, section.route)))
}
