import { useStore } from "src/stores/store"; // Importa o store para verificar o estado de autenticação

// Definição das rotas
const routes = [
  {
    path: "/",
    name: "landing",
    component: () => import("pages/LandingPage.vue"),
  },
  {
    // Cadastro público fechado (KRV-32): a equipe cria os logins no CRM.
    path: "/signup",
    redirect: "/login",
  },
  {
    path: "/login",
    name: "login",
    component: () => import("pages/LoginPage.vue"),
  },
  // Portal do cliente Krivus — leitura pública via token, sem login (KRV-14)
  {
    path: "/portal/:token",
    name: "krivus-portal",
    component: () => import("pages/krivus/KrivusPortalPage.vue"),
  },
  {
    path: "/app",
    component: () => import("layouts/MainLayout.vue"),
    children: [
      {
        path: "",
        redirect: { name: "dashboard" },
      },
      {
        path: "accounts",
        name: "accounts",
        component: () => import("pages/AccountsPage.vue"),
      },
      {
        path: "delivery-carriers",
        name: "delivery-carriers",
        component: () => import("pages/DeliveryCarriersPage.vue"),
      },
      {
        path: "delivery-audit",
        name: "delivery-audit",
        component: () => import("pages/DeliveryAuditPage.vue"),
      },
      {
        path: "items",
        name: "items",
        component: () => import("pages/ItemsPage.vue"),
      },
      {
        path: "items/historico",
        name: "item-changes",
        component: () => import("pages/ItemChangesPage.vue"),
      },
      {
        path: "items/revisao",
        name: "items-seo-review",
        component: () => import("pages/ItemsSeoReviewPage.vue"),
      },
      { path: 'promotions',
        name: "promotions",
        component: () => import('pages/PromotionsManagerPage.vue')
      },
      {
        path: 'promotions/ads',
        name: "promotions-ads",
        component: () => import('pages/PromotionsAdsPage.vue')
      },
      {
        // Entrada responde primeiro o estado da operação; a tabela fica em Anúncios.
        path: 'promotions/advisor',
        name: "promotions-advisor",
        component: () => import('pages/advisor/AdvisorOverviewPage.vue'),
        meta: { menu: "promotions-advisor" },
        beforeEnter: (to) => (to.query.item ? { name: 'promotions-advisor-anuncios', query: to.query } : true),
      },
      {
        path: 'promotions/advisor/anuncios',
        name: "promotions-advisor-anuncios",
        component: () => import('pages/advisor/AdvisorAnalysisPage.vue'),
        meta: { menu: "promotions-advisor" },
      },
      {
        path: 'promotions/advisor/atividade',
        name: "promotions-advisor-activity",
        component: () => import('pages/advisor/AdvisorActivityPage.vue'),
        meta: { menu: "promotions-advisor" },
      },
      {
        path: 'promotions/advisor/hoje',
        name: "promotions-advisor-hoje",
        redirect: (to) => ({ name: 'promotions-advisor', query: to.query }),
        meta: { menu: "promotions-advisor" },
      },
      {
        // Alias legado do catálogo para a rota de Anúncios.
        path: 'promotions/advisor/catalogo',
        redirect: { name: "promotions-advisor-anuncios" },
      },
      {
        path: 'promotions/advisor/automacao',
        name: "promotions-advisor-automacao",
        component: () => import('pages/advisor/AdvisorAutomationPage.vue'),
        meta: { menu: "promotions-advisor" },
      },
      {
        path: 'orders',
        name: "orders",
        component: () => import('pages/OrdersList.vue')
      },
      {
        path: 'products',
        name: 'products',
        component: () => import('pages/ProductsPage.vue')
      },
      {
        path: 'shopee/items',
        name: 'shopee-items',
        component: () => import('pages/ShopeeItemsPage.vue')
      },
      {
        path: 'shopee/orders',
        name: 'shopee-orders',
        component: () => import('pages/ShopeeOrdersPage.vue')
      },
      {
        path: 'ads',
        name: 'ads',
        component: () => import('pages/AdsPage.vue')
      },
      {
        path: 'shopee/ads',
        name: 'shopee-ads',
        component: () => import('pages/ShopeeAdsPage.vue')
      },
      {
        path: 'shopee/discounts',
        name: 'shopee-discounts',
        component: () => import('pages/ShopeeDiscountsPage.vue')
      },
      {
        path: 'shopee/flash-sales',
        name: 'shopee-flash-sales',
        component: () => import('pages/ShopeeFlashSalesPage.vue')
      },
      {
        path: 'shopee/vouchers',
        name: 'shopee-vouchers',
        component: () => import('pages/ShopeeVouchersPage.vue')
      },
      {
        path: 'tiktokshop/orders',
        name: 'tiktokshop-orders',
        component: () => import('pages/TikTokShopOrdersPage.vue')
      },
      {
        path: 'tiktokshop/items',
        name: 'tiktokshop-items',
        component: () => import('pages/TikTokShopItemsPage.vue')
      },
      {
        path: 'dashboard',
        name: 'dashboard',
        component: () => import('pages/DashboardPage.vue')
      },
      {
        path: 'item-details',
        name: 'item-details',
        component: () => import('pages/ItemDetailsPage.vue')
      },
      {
        path: 'atendimento',
        name: 'atendimento',
        component: () => import('pages/AtendimentoPage.vue')
      },
      {
        path: 'sellerbot-ai',
        name: 'sellerbot-ai',
        component: () => import('pages/SellerBotAIPage.vue')
      },
      {
        path: 'item-analytics',
        name: 'item-analytics',
        component: () => import('pages/ItemAnalyticsPage.vue')
      },
      {
        path: 'acessos',
        name: 'acessos',
        component: () => import('pages/AcessosPage.vue')
      },
      {
        path: 'settings',
        name: 'user-config',
        component: () => import('pages/UserConfigPage.vue')
      },
      {
        path: 'health',
        name: 'system-health',
        component: () => import('pages/SystemHealthPage.vue')
      },
      {
        path: 'market',
        name: 'market-intelligence',
        component: () => import('pages/MarketIntelligencePage.vue')
      },
      {
        path: 'fiscal',
        name: 'fiscal',
        component: () => import('pages/FiscalPage.vue')
      },
      {
        // Tela EAN-GS1 (ticket GS1-19): abas `configuracao` e `emissoes` na URL.
        path: 'ean-gs1/:aba?',
        name: 'ean-gs1',
        component: () => import('pages/EanGs1Page.vue')
      },
      {
        // Módulo Financeiro/Contábil com abas na URL (ticket FIN-14). O nome antigo
        // `financeiro-bancos` continua valendo como **redirect** para a aba de extratos: é o que
        // o menu usa, então nenhum link existente quebra.
        path: 'financeiro/bancos',
        name: 'financeiro-bancos',
        redirect: { name: 'financeiro', params: { aba: 'extratos' } },
      },
      {
        // A tela de Margem de Contribuição virou **aba do módulo** (ticket `DRE-23`): o nome antigo
        // continua valendo como **redirect**, então o menu e os links existentes não quebram.
        path: 'financeiro/margens',
        name: 'financeiro-margens',
        redirect: { name: 'financeiro', params: { aba: 'margem' } },
      },
      {
        path: 'financeiro/:aba?',
        name: 'financeiro',
        component: () => import('pages/FinanceiroPage.vue')
      },
    ],
  },
  // Krivus CRM — acesso exclusivo para is_staff
  {
    path: "/krivus",
    component: () => import("layouts/KrivusLayout.vue"),
    children: [
      {
        path: "",
        name: "krivus-overview",
        component: () => import("pages/krivus/KrivusOverviewPage.vue"),
      },
      {
        path: "pipeline",
        name: "krivus-pipeline",
        component: () => import("pages/krivus/KrivusPipelinePage.vue"),
      },
      {
        path: "templates",
        name: "krivus-templates",
        component: () => import("pages/krivus/KrivusTemplatesPage.vue"),
      },
      {
        path: "cobrancas",
        name: "krivus-billing",
        component: () => import("pages/krivus/KrivusBillingPage.vue"),
      },
      {
        path: "cobrancas/:slug",
        name: "krivus-payments",
        component: () => import("pages/krivus/KrivusBillingPage.vue"),
      },
      {
        path: "alertas",
        name: "krivus-alerts",
        component: () => import("pages/krivus/KrivusAlertsPage.vue"),
      },
      {
        path: ":slug",
        name: "krivus-client",
        component: () => import("pages/krivus/KrivusJourneyPage.vue"),
      },
    ],
  },

  {
    path: "/ml-redirect",
    component: () => import("pages/MLRedirect.vue"),
  },
  {
    path: "/shopee-redirect",
    component: () => import("pages/ShopeeRedirect.vue"),
  },
  {
    path: "/tiktokshop-redirect",
    component: () => import("pages/TikTokShopRedirect.vue"),
  },
  {
    path: "/tiny/callback",
    component: () => import("pages/TinyRedirect.vue"),
  },
  // Sempre deixe esta rota no final
  {
    path: "/:catchAll(.*)*",
    component: () => import("pages/ErrorNotFound.vue"),
  },


];

export default routes;
