<template>
  <q-page>
    <div class="kr-wrap">
      <div class="kr-heading">
        <div>
          <h1>Carteira</h1>
          <p>{{ indicators ? 'Resultados de toda a carteira' : 'Próximas ações por cliente' }}</p>
        </div>
        <q-btn color="primary" no-caps icon="add" unelevated label="Novo cliente" @click="creating = true" />
      </div>

      <nav aria-label="Visualização da carteira">
        <router-link v-for="tab in tabs" :key="tab.name" :to="tab.to" :class="{ chosen: tab.name === activeTab }">
          <q-icon :name="tab.icon" size="18px" /> {{ tab.name }}
        </router-link>
      </nav>

      <KrivusIndicators v-if="indicators" />
      <template v-else>
        <div class="kr-filters">
          <q-input v-model="search" outlined dense clearable aria-label="Pesquisar na carteira" placeholder="Cliente ou projeto">
            <template #prepend><q-icon name="search" size="18px" /></template>
          </q-input>
          <q-select v-model="filter" :options="filters" label="Exibir" outlined dense emit-value map-options />
          <q-select v-if="!board" v-model="phase" :options="phaseOptions" label="Etapa" outlined dense clearable emit-value map-options />
        </div>
        <q-skeleton v-if="loading" height="160px" />
        <SbEmptyState v-else-if="failed" variant="error" title="Não foi possível carregar a carteira">
          <template #action><q-btn flat color="primary" label="Tentar novamente" @click="loadClients" /></template>
        </SbEmptyState>
        <SbEmptyState v-else-if="!filtered.length" :title="clients.length ? 'Nenhum cliente neste filtro' : 'Sua carteira está vazia'">
          <template #action>
            <q-btn v-if="clients.length" flat color="primary" label="Limpar filtros" @click="reset" />
            <q-btn v-else flat color="primary" label="Cadastrar primeiro cliente" @click="creating = true" />
          </template>
        </SbEmptyState>

        <div v-else :class="board ? 'board' : 'list kr-surface'">
          <section v-for="group in groups" :key="group.label">
            <h2 v-if="board">{{ group.label }} <small>{{ group.items.length }}</small></h2>
            <div v-else class="head kr-muted">
              <span>Cliente</span><span>Etapa</span><span>Próxima ação</span><span>Último contato</span>
            </div>
            <p v-if="!group.items.length" class="kr-muted">Sem clientes</p>
            <article v-for="c in group.items" :key="c.slug" :class="{ 'kr-surface': board }">
              <router-link :to="{ name: 'krivus-client', params: { slug: c.slug } }" class="profile">
                <div class="identity">
                  <span class="kr-initials" :class="{ green: c.fase === 'acompanhamento' }">{{ c.nome.slice(0, 2).toUpperCase() }}</span>
                  <div>
                    <strong>{{ c.nome }}</strong>
                    <small v-if="c.projeto">{{ c.projeto }}</small>
                    <small v-if="health[c.slug]" :style="{ color: health[c.slug] === 'red' ? '#a62136' : '#865400' }">
                      {{ HEALTH_LABEL[health[c.slug]] }}
                    </small>
                  </div>
                </div>
                <div>
                  <span v-if="!board" class="phase">{{ phaseName(c.fase) }}</span>
                  <small v-if="c.status !== 'ativo' || c.aguardando_cliente">
                    {{ c.status !== 'ativo' ? c.status : 'Aguardando cliente' }}
                  </small>
                  <small v-if="board && (c.valor_proposta_enviada || Number(c.mensalidade))">
                    {{ c.valor_proposta_enviada && ['apresentacao','proposta'].includes(c.fase)
                      ? 'Proposta ' + money.format(c.valor_proposta_enviada) : money.format(c.mensalidade) + '/mês' }}
                  </small>
                </div>
                <div>
                  <strong>{{ c.proxima_tarefa?.titulo || 'Definir próxima ação' }}</strong>
                  <small v-if="c.proxima_tarefa">{{ c.proxima_tarefa.responsavel_label || c.proxima_tarefa.responsavel_nome || 'Responsável a definir' }}
                    · <span :class="{ overdue: late(c) }">{{ late(c) ? 'Venceu em ' : '' }}{{ date(c.proxima_tarefa.prazo) || 'Prazo a definir' }}</span>
                  </small>
                </div>
                <small class="contact">{{ date(c.ultimo_contato) || 'Sem registro' }}</small>
              </router-link>

              <details v-if="board && c.current_stage_documents?.length" class="docs">
                <summary>Documentos ({{ c.current_stage_documents.length }})</summary>
                <button v-for="doc in boardDocs(c)" :key="doc.id" @click="download(c, doc)">
                  <q-icon :name="doc.url_externa ? 'link' : 'picture_as_pdf'" /> {{ doc.titulo }} {{ doc.status === 'rascunho' ? '· rascunho' : '' }}
                </button>
              </details>
              <div class="operations">
                <q-btn flat no-caps color="primary" icon="swap_horiz" :label="board ? 'Mover' : ''"
                  :aria-label="'Mover ' + c.nome" :disable="!!moving" @click="pick(c)">
                  <q-tooltip>Mudar etapa</q-tooltip>
                </q-btn>
                <q-btn v-if="board" flat icon="post_add" :aria-label="'Gerar documento para ' + c.nome" @click="openWizard(c)">
                  <q-tooltip>Gerar documento</q-tooltip>
                </q-btn>
              </div>
            </article>
          </section>
        </div>
      </template>
    </div>

    <q-dialog v-model="confirm" :persistent="!!moving">
      <q-card v-if="selected" class="q-pa-lg" style="width: 440px">
        <div class="text-h6">Mover {{ selected.nome }}</div>
        <p>A etapa atual é {{ phaseName(selected.fase) }}. A mudança organiza a carteira e mantém os registros comerciais e financeiros.</p>
        <q-select v-model="target" :options="phaseOptions" label="Nova etapa" outlined emit-value map-options />
        <q-card-actions align="right" class="q-mt-md">
          <q-btn flat label="Cancelar" :disable="!!moving" v-close-popup />
          <q-btn unelevated color="primary" label="Confirmar mudança" :disable="target === selected.fase" :loading="!!moving" @click="move" />
        </q-card-actions>
      </q-card>
    </q-dialog>
    <KrivusNewClientDialog v-model="creating" @created="created" />
    <KrivusDocWizard v-if="wizardClient" ref="wizard" v-model="wizardOpen" :client="wizardClient" :templates="templates"
      @created="loadClients" @client-updated="loadClients" />
  </q-page>
</template>

<script setup>
import { computed, inject, nextTick, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuasar } from 'quasar'
import KrivusService from 'src/services/KrivusService'
import { downloadPdf } from 'src/components/krivus/downloadPdf'
import { phaseName, phaseOptions, safeLink } from 'src/components/krivus/journey'
import { computeHealthMap, HEALTH_LABEL } from 'src/utils/krivusHealth'
import KrivusNewClientDialog from 'src/components/krivus/KrivusNewClientDialog.vue'
import KrivusDocWizard from 'src/components/krivus/KrivusDocWizard.vue'
import KrivusIndicators from 'src/components/krivus/KrivusIndicators.vue'
import SbEmptyState from 'src/components/common/SbEmptyState.vue'

const props = defineProps({ board: Boolean })
const { clients, alerts, loading, failed, loadClients } = inject('krivus-portfolio')
const route = useRoute()
const router = useRouter()
const $q = useQuasar()
const creating = ref(false)
const selected = ref(null)
const target = ref('')
const moving = ref(false)
const confirm = ref(false)
const wizardOpen = ref(false)
const wizardClient = ref(null)
const wizard = ref(null)
const templates = ref([])
const health = computed(() => computeHealthMap(alerts.value?.alerts || []))
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const indicators = computed(() => !props.board && route.query.visao === 'indicadores')
const activeTab = computed(() => indicators.value ? 'Indicadores' : props.board ? 'Quadro' : 'Lista')
const tabs = computed(() => [
  { name: 'Lista', icon: 'view_list', to: { path: '/krivus', query: { ...route.query, visao: undefined } } },
  { name: 'Quadro', icon: 'view_kanban', to: { path: '/krivus/pipeline', query: { ...route.query, visao: undefined } } },
  { name: 'Indicadores', icon: 'insights', to: { path: '/krivus', query: { ...route.query, visao: 'indicadores' } } },
])
const filters = [
  { label: 'Em carteira', value: 'ativos' },
  { label: 'Ação atrasada', value: 'atrasados' },
  { label: 'Aguardando cliente', value: 'aguardando' },
  { label: 'Sem responsável', value: 'sem_dono' },
  { label: 'Encerrados', value: 'encerrados' },
  { label: 'Todos', value: 'todos' },
]

function queryParam(key, fallback = '') {
  return computed({
    get: () => typeof route.query[key] === 'string' ? route.query[key] : fallback,
    set: value => router.replace({ query: { ...route.query, [key]: value || undefined } }),
  })
}

const search = queryParam('busca')
const filter = queryParam('filtro', 'ativos')
const phase = queryParam('fase', null)
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date())
const late = c => !!c.proxima_tarefa?.prazo && c.proxima_tarefa.prazo < today
const date = value => value?.slice(0, 10).split('-').reverse().join('/')
const norm = v => v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

const filtered = computed(() => clients.value.filter(c => {
  if (!norm(c.nome + ' ' + (c.projeto || '')).includes(norm(search.value))) return false
  if (!props.board && phase.value && phase.value !== c.fase) return false
  if (filter.value === 'todos') return true
  if (filter.value === 'encerrados') return c.status === 'encerrado'
  if (c.status === 'encerrado') return false
  if (filter.value === 'atrasados') return late(c)
  if (filter.value === 'aguardando') return c.aguardando_cliente
  if (filter.value === 'sem_dono') return !c.proxima_tarefa?.responsavel_label && !c.proxima_tarefa?.responsavel_nome
  return true
}).sort((a, b) => (a.proxima_tarefa?.prazo || '9999').localeCompare(b.proxima_tarefa?.prazo || '9999')))

const groups = computed(() => props.board
  ? phaseOptions.map(option => ({ label: option.label, items: filtered.value.filter(c => c.fase === option.value) }))
  : [{ label: 'Carteira', items: filtered.value }])

function reset() {
  router.replace({ query: {} })
}

function pick(client) {
  selected.value = client
  target.value = client.fase
  confirm.value = true
}

async function move() {
  if (moving.value || target.value === selected.value.fase) return
  moving.value = true
  try {
    const { data } = await KrivusService.updateClient(selected.value.slug, { fase: target.value })
    Object.assign(selected.value, data)
    confirm.value = false
    $q.notify({ type: 'positive', message: 'Etapa atualizada.' })
  } catch {
    $q.notify({ type: 'negative', message: 'Não foi possível atualizar a etapa.' })
  } finally {
    moving.value = false
  }
}

function created(client) {
  loadClients()
  router.push({ name: 'krivus-client', params: { slug: client.slug } })
}

async function openWizard(client) {
  try {
    templates.value = (await KrivusService.getTemplates()).data
    wizardClient.value = client
    wizardOpen.value = true
    await nextTick()
    wizard.value.start()
  } catch {
    $q.notify({ type: 'negative', message: 'Não foi possível abrir os modelos.' })
  }
}

function boardDocs(c) {
  return [...c.current_stage_documents].sort((a, b) => Number(!!b.destaque) - Number(!!a.destaque))
}

async function download(client, doc) {
  if (doc.url_externa) {
    if (safeLink(doc.url_externa)) window.open(doc.url_externa, '_blank', 'noopener,noreferrer')
    else $q.notify({ type: 'negative', message: 'Link indisponível.' })
    return
  }
  try {
    await downloadPdf(client.slug, doc.id, doc.titulo)
  } catch {
    $q.notify({ type: 'negative', message: 'Não foi possível baixar o documento.' })
  }
}
</script>

<style scoped>
nav { display: flex; gap: 24px; margin-bottom: 22px; border-bottom: 1px solid var(--kr-line); }
nav a { display: flex; align-items: center; min-height: 44px; gap: 6px; padding: 0 1px 9px; font-weight: 700; color: var(--kr-muted); text-decoration: none; border-bottom: 3px solid transparent; }
nav .chosen { color: var(--kr-wine); border-color: currentColor; }
.profile { color: inherit; text-decoration: none; overflow-wrap: anywhere; min-width: 0; }
.identity, .operations { display: flex; align-items: center; gap: 12px; }
.operations .q-btn { min-height: 44px; padding: 6px 10px; }
strong { display: block; font-weight: 700; }
.identity strong { font-size: 16px; }
.phase { font-weight: 700; color: var(--kr-green); }
small { display: block; color: var(--kr-muted); font-size: 12px; margin-top: 3px; }
.overdue { color: #aa2943; font-weight: 700; }
.list .head, .list .profile { display: grid; grid-template-columns: 1.3fr 1fr 1.5fr .8fr; align-items: center; gap: 20px; }
.list .head { padding: 14px 70px 14px 24px; font-size: 12px; font-weight: 700; }
.list article { border-top: 1px solid var(--kr-line); display: flex; align-items: center; padding-right: 10px; }
.list article:hover, .board article:hover { background: #fff8fb; }
.list .profile { flex: 1; padding: 22px 5px 22px 24px; }
.board { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
.board section { padding: 10px; background: #eaf0f3; border-radius: 14px; }
.board h2 { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; font-size: 15px; letter-spacing: -.02em; line-height: 1.4; font-weight: 750; margin: 7px 3px 14px; }
.board h2 small { margin: 0; }
.board article { margin-bottom: 9px; }
.board .profile { display: grid; gap: 8px; padding: 15px; }
.board .contact::before { content: 'Contato · '; }
.board .operations { justify-content: space-between; border-top: 1px solid var(--kr-line); }
.docs summary { min-height: 44px; padding: 12px; color: var(--kr-muted); cursor: pointer; font-weight: 650; font-size: 12px; }
.docs button { display: block; text-align: left; min-height: 44px; background: transparent; color: var(--kr-wine); cursor: pointer; border: none; padding: 6px 12px; overflow-wrap: anywhere; max-width: 100%; }
@media (max-width: 1199px) { .board { grid-template-columns: repeat(2, minmax(0,1fr)); } }
@media (max-width: 760px) {
  .list .head { display: none; }
  .list .profile { grid-template-columns: 1fr; padding: 15px; gap: 9px; }
  .list article:first-of-type { border: 0; }
  .contact::before { content: 'Contato · '; }
  nav { gap: 16px; font-size: 13px; }
}
@media (max-width: 540px) { .board { grid-template-columns: 1fr; } }
@media (max-width: 365px) { nav .q-icon { display: none; } }
</style>
