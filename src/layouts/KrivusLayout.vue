<template>
  <q-layout view="hHh LpR fFf" id="krivus-layout">
    <q-header v-if="$q.screen.lt.md" class="kr-mobile">
      <q-toolbar>
        <q-btn flat round aria-label="Abrir menu" icon="menu" @click="drawer = !drawer" />
        <router-link to="/krivus" aria-label="Krivus · Carteira"><KrivusLogo class="kr-logo" /></router-link>
        <q-space />
        <KrivusSearch :clients="clients" :menu="menu" />
        <FeedbackFAB />
        <q-btn flat round aria-label="Alertas" icon="notifications_none" to="/krivus/alertas">
          <q-badge v-if="alerts?.total" floating color="primary">{{ alerts.total }}</q-badge>
        </q-btn>
      </q-toolbar>
    </q-header>
    <q-drawer v-model="drawer" :width="238" :breakpoint="1023" show-if-above class="kr-side">
      <nav aria-label="Krivus" class="kr-nav">
        <router-link class="kr-brand" to="/krivus" aria-label="Krivus · Carteira">
          <KrivusLogo class="kr-logo" />
        </router-link>
        <router-link v-for="item in menu" :key="item.name" :to="item.name === 'krivus-overview' && route.name === 'krivus-client' ? portfolioRoute : { name: item.name }"
          class="kr-item" :class="{ selected: route.name === item.name || (item.name === 'krivus-billing' && isBilling) || (item.name === 'krivus-overview' && route.name === 'krivus-pipeline') }">
          <q-icon :name="item.icon" size="20px" />{{ item.label }}
          <q-badge v-if="item.name === 'krivus-alerts' && alerts?.total" rounded color="primary" class="q-ml-auto">
            {{ alerts.total }}
          </q-badge>
        </router-link>
        <div class="kr-side-title">Clientes <span>{{ clients.length }}</span></div>
        <q-input v-model="search" dense dark outlined clearable placeholder="Buscar cliente" aria-label="Buscar cliente"
          class="q-mb-sm" @keydown.enter.prevent="openFirst">
          <template #prepend><q-icon name="search" size="18px" /></template>
        </q-input>
        <div class="kr-scroll">
          <router-link v-for="client in matches" :key="client.id" :to="clientRoute(client.slug)"
            class="kr-item" :class="{ selected: client.slug === route.params.slug }">
            <span class="kr-initials" :class="{ green: client.fase === 'acompanhamento' }">{{ client.nome.slice(0, 2).toUpperCase() }}</span>
            <span>{{ client.nome }}</span>
          </router-link>
          <button v-if="failed" class="kr-retry" @click="loadClients">Recarregar clientes</button>
          <small v-else-if="!matches.length && !loading">Nenhum cliente encontrado.</small>
        </div>
        <div class="kr-footer">
          <span class="me">{{ (store.currentUser?.username || 'K').slice(0,1).toUpperCase() }}</span>
          <strong>{{ store.currentUser?.username || 'Equipe Krivus' }}</strong><small>Equipe Krivus</small>
          <router-link to="/app/dashboard"><q-icon name="arrow_back" /> Voltar ao SellerBot</router-link>
        </div>
      </nav>
    </q-drawer>
    <q-page-container>
      <div v-if="$q.screen.gt.sm" class="kr-top">
        <q-icon name="workspaces" size="19px" /><router-link :to="portfolioRoute">Carteira</router-link>
        <template v-if="pageName"><span>/</span><strong>{{ pageName }}</strong></template>
        <q-space />
        <KrivusSearch :clients="clients" :menu="menu" />
        <FeedbackFAB />
        <q-btn round flat icon="notifications_none" aria-label="Alertas" to="/krivus/alertas">
          <q-badge v-if="alerts?.total" floating color="primary">{{ alerts.total }}</q-badge>
        </q-btn>
      </div>
      <router-view :key="isBilling ? route.path : undefined" />
    </q-page-container>
  </q-layout>
</template>

<script setup>
import { computed, provide, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'src/stores/store'
import KrivusService from 'src/services/KrivusService'
import KrivusLogo from 'src/components/landing/KrivusLogo.vue'
import KrivusSearch from 'src/components/krivus/KrivusSearch.vue'
import FeedbackFAB from 'src/components/common/FeedbackFAB.vue'

const route = useRoute()
const router = useRouter()
const store = useStore()
const menu = [
  { name: 'krivus-overview', label: 'Carteira', icon: 'grid_view' },
  { name: 'krivus-alerts', label: 'Alertas', icon: 'notifications_none' },
  { name: 'krivus-billing', label: 'Cobranças', icon: 'payments' },
  { name: 'krivus-templates', label: 'Modelos', icon: 'description' },
]
// Os diálogos do Quasar são montados diretamente no body.
onMounted(() => document.body.classList.add('kr-workspace'))
onBeforeUnmount(() => document.body.classList.remove('kr-workspace'))
const drawer = ref(false)
const search = ref('')
const clients = ref([])
const alerts = ref(null)
const loadingAlerts = ref(false)
const loading = ref(true)
const failed = ref(false)
const portfolioRoute = ref('/krivus')

const fold = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
const matches = computed(() => clients.value.filter(c => fold(c.nome).includes(fold(search.value || ''))))
const isBilling = computed(() => ['krivus-billing', 'krivus-payments'].includes(route.name))
function clientRoute(slug) {
  return { name: isBilling.value ? 'krivus-payments' : 'krivus-client', params: { slug } }
}

const pageName = computed(() => {
  if (route.name === 'krivus-payments') return 'Pagamentos'
  if (route.name === 'krivus-client') return clients.value.find(c => c.slug === route.params.slug)?.nome
  if (route.name === 'krivus-pipeline') return 'Quadro'
  if (route.name === 'krivus-overview' && route.query.visao === 'indicadores') return 'Indicadores'
  return menu.slice(1).find(item => item.name === route.name)?.label
})

function openFirst() {
  if (matches.value.length) router.push(clientRoute(matches.value[0].slug))
}

let request = 0
async function loadClients() {
  const current = ++request
  loading.value = true
  failed.value = false
  try {
    const { data } = await KrivusService.getClients()
    if (request === current) clients.value = data
  } catch {
    if (request === current) failed.value = true
  } finally {
    if (request === current) loading.value = false
  }
}

async function loadAlerts() {
  if (loadingAlerts.value) return
  loadingAlerts.value = true
  try {
    alerts.value = (await KrivusService.getAlerts()).data
  } catch {
    alerts.value = null
  } finally {
    loadingAlerts.value = false
  }
}

// O estado da lista dura somente enquanto a equipe navega na área Krivus.
const payments = {
  search: ref(''), filter: ref('all'), month: ref(null), status: ref(null), term: ref(''),
  from: ref({ name: 'krivus-billing' }),
}
provide('krivus-payment-list', payments)
watch(() => route.fullPath, () => {
  if (route.name === 'krivus-billing') {
    payments.from.value = { name: 'krivus-billing', query: { ...route.query } }
    if (route.query.invoice) {
      payments.month.value = payments.status.value = null
      payments.term.value = ''
    }
  } else if (route.name !== 'krivus-payments') {
    payments.from.value = { name: 'krivus-billing' }
  }
}, { immediate: true })

provide('krivus-portfolio', { clients, alerts, loading, loadingAlerts, failed, loadClients, loadAlerts })
watch(() => route.fullPath, () => {
  if (['krivus-overview', 'krivus-pipeline'].includes(route.name)) portfolioRoute.value = route.fullPath
}, { immediate: true })
watch(() => route.name, (name, previous) => {
  search.value = ''
  if (!previous || previous === 'krivus-client') loadClients()
  if (!previous || name === 'krivus-alerts' || ['krivus-client', 'krivus-billing', 'krivus-payments'].includes(previous)) loadAlerts()
}, { immediate: true })
</script>

<style lang="scss">
#krivus-layout {
  --kr-ink: #11283c;
  --kr-muted: #526979;
  --kr-wine: #a41e55;
  --kr-line: #dee6ec;
  --kr-green: #006957;
  font: 500 14px/1.5 Manrope, sans-serif;
  color: var(--kr-ink);
  .q-page-container, .q-page { background: #f4f7fa; }
  .q-page { padding: 0; }
  @media (min-width: 1024px) { .q-page { min-height: calc(100vh - 65px) !important; } }
  .kr-wrap { max-width: 1340px; margin: auto; padding: 30px 4% 60px; }
  .kr-heading { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 16px; margin-bottom: 26px; }
  .kr-heading h1 { font-size: clamp(31px, 2.9vw, 44px); margin: 0; font-weight: 750; line-height: 1.18; letter-spacing: -.045em; }
  .kr-heading p { color: var(--kr-muted); margin: 8px 0 0; }
  .kr-heading .q-btn { min-height: 44px; }
  .kr-heading .bg-primary { background: var(--kr-wine) !important; }
  .kr-filters { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; margin: 0 0 18px; }
  .kr-filters .q-field { background: white; border-radius: 8px; flex: 1 1 170px; min-width: 0; }
  .kr-surface { background: white; border: 1px solid var(--kr-line); border-radius: 17px; box-shadow: 0 3px 10px #10283a05; }
  .kr-muted { color: var(--kr-muted); }
  .kr-mobile, .kr-side { background: linear-gradient(160deg,#102b40,#0b2031 70%); color: #edf4f7; }
  .kr-logo { width: 113px; color: #edf4f7; display: block; }
  .kr-logo svg path:nth-child(2) { fill: #f28ab4; }
  .kr-mobile .kr-logo { width: 90px; margin-left: 8px; }
  .kr-nav { display: flex; flex-direction: column; height: 100%; overflow-y: auto; padding: 28px 16px 10px; }
  .kr-nav a { text-decoration: none; color: inherit; }
  .kr-scroll small { display:block; padding:12px; color:#c1d2df; }
  .kr-brand { margin: 2px 11px 34px; }
  .kr-nav .kr-item { display: flex; align-items: center; gap: 12px; padding: 12px; margin-bottom: 3px; transition: background .2s, color .2s; min-height: 44px; font-weight: 650; color: #ccdae4; border-radius: 8px; overflow-wrap: anywhere; }
  .kr-item:hover, .kr-item.selected { color: white; background: #213e52; }
  .kr-item.selected { box-shadow: inset 3px 0 #f28ab4; }
  .kr-side-title, .kr-top small { font-size: 10.5px; text-transform: uppercase; font-weight: 750; letter-spacing: .14em; }
  .kr-side-title { color: #abc2d1; margin: 25px 10px 10px; }
  .kr-initials { display: grid; place-items: center; border-radius: 50%; width: 34px; height: 34px; flex: none; color: #892451; background: #f2dae6; font-size: 12px; font-weight: 800; }
  .kr-initials.green { color: #00594c; background: #c9eee5; }
  .kr-scroll { flex: 1 0 98px; overflow-y: auto; }
  .kr-retry { border: none; background: transparent; color: #fff; cursor: pointer; }
  .kr-footer { border-top: 1px solid #335063; padding: 15px 9px 0; font-size: 13px; color: #ccdae4; overflow-wrap: anywhere; }
  .kr-footer a { display: flex; align-items: center; gap: 6px; min-height: 44px; }
  .kr-top { display: flex; align-items: center; gap: 12px; height: 65px; padding: 0 4%; color: var(--kr-muted); font-size: 13px; background: white; border-bottom: 1px solid var(--kr-line); }
  .kr-top a { color: inherit; text-decoration: none; font-weight: 700; }
  .kr-top strong { color: var(--kr-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 32%; }
  :is(button, a):focus-visible { outline: 3px solid #ce729c; outline-offset: 2px; }
  @media (max-width: 900px) { .kr-wrap { padding: 24px 20px 52px; } }
  @media (max-width: 620px) {
    .kr-wrap { padding: 19px 14px 54px; }
    .kr-heading { margin-bottom: 20px; }
    .kr-filters { gap: 8px; }
    .kr-filters .q-field { flex-basis: 140px; }
  }
}
@import 'src/css/krivus.scss';
</style>
