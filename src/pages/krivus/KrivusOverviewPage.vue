<template>
  <q-page>
    <div class="kr-wrap" :class="{ wide: board }">
      <div class="kr-heading">
        <div>
          <h1>Carteira de clientes</h1>
          <p v-if="indicators">Resultados de toda a carteira</p>
          <p v-else-if="!loading && !failed" aria-live="polite">
            {{ clients.length }} {{ clients.length === 1 ? 'cliente' : 'clientes' }} ·
            {{ scheduled }} com próxima ação
          </p>
        </div>
        <q-btn color="primary" no-caps icon="add" unelevated label="Novo cliente" @click="creating = true" />
      </div>

      <button v-if="!indicators && !board && !failed && !loading && clients.length" class="reveal"
        :aria-expanded="showSituations" @click="showSituations = !showSituations">
        <q-icon name="workspaces" /> Situações da carteira
        <q-icon :name="showSituations ? 'expand_less' : 'expand_more'" />
      </button>
      <KrivusRoadmap :class="{ collapsed: !showSituations }" v-if="!indicators && !board && !failed && !loading && clients.length"
        :items="clients" :active="situation" @select="selectSituation" />
      <div class="toolbar">
      <nav aria-label="Visualização da carteira">
        <router-link v-for="tab in tabs" :key="tab.name" :to="tab.to" :class="{ chosen: tab.name === activeTab }" :aria-current="tab.name === activeTab ? 'page' : undefined">
          <q-icon :name="tab.icon" size="18px" /> {{ tab.name }}
        </router-link>
      </nav>

        <div v-if="!indicators" class="kr-filters">
          <q-input v-model="search" outlined dense clearable aria-label="Pesquisar na carteira" placeholder="Cliente ou projeto" debounce="130">
            <template #prepend><q-icon name="search" size="18px" /></template>
          </q-input>
          <q-select class="select-filter" v-model="filter" :options="filters" label="Exibir" outlined dense emit-value map-options />
          <q-btn class="filter-mobile" icon="tune" flat color="primary" aria-label="Filtrar carteira">
            <q-menu anchor="bottom right" self="top right">
              <q-list>
                <q-item v-for="choice in filters" :key="choice.value" clickable v-close-popup :active="choice.value === filter"
                  @click="filter = choice.value"><q-item-section>{{ choice.label }}</q-item-section></q-item>
              </q-list>
            </q-menu>
          </q-btn>
        </div>
      </div>
      <KrivusIndicators v-if="indicators" />
      <template v-else>
        <div v-if="!failed && !loading && clients.length" class="priorities" role="group" aria-label="Prioridades da carteira">
          <button v-for="item in priorities" :key="item.value" :aria-pressed="filter === item.value"
            @click="filter = filter === item.value ? 'todos' : item.value">
            <q-icon :name="item.icon" />{{ item.label }} <b>{{ item.count }}</b>
          </button>
          <button v-if="filter !== 'todos' && !priorities.some(i=>i.value===filter)" class="applied mobile-selection" @click="filter = 'todos'">
            {{ filters.find(i=>i.value===filter)?.label }} <q-icon name="close" />
          </button>
          <button v-if="situation" class="applied" @click="selectSituation(situation)">
            {{ situations.find(item => item.value === situation)?.label }} <q-icon name="close" />
          </button>
          <button v-if="hasFilters" class="reset" @click="reset">Limpar filtros</button>
          <small class="total" role="status">{{ filtered.length }} de {{ clients.length }} {{ clients.length === 1 ? 'cliente' : 'clientes' }}</small>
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
          <section v-for="group in groups" :key="group.label"
            :class="{ drop: hoverPhase === group.value && dragging }"
            @dragover="over($event,group)" @dragleave="leave($event)" @drop="drop($event,group)">
            <h2 v-if="board">{{ group.label }} <small>{{ group.items.length }}</small></h2>
            <div v-else class="head kr-muted">
              <button v-for="(label,key) in sortOptions" :key="key" @click="sort(key)"
                :aria-label="label + (ordering === key ? descending ? ', ordem decrescente' : ', ordem crescente' : ', ordenar')">
                {{ label }} <q-icon :name="ordering !== key ? 'unfold_more' : descending ? 'south' : 'north'" />
              </button>
            </div>
            <p v-if="!group.items.length" class="kr-muted vacant">Sem clientes</p>
            <article v-for="(c,i) in group.items" :key="c.slug" :style="{ '--i': Math.min(i,7) }"
              :class="{ 'kr-surface': board, dragging: dragging === c }" :draggable="board && !moving && c.situacao !== 'encerrado'"
              @dragstart="drag($event,c)" @dragend="endDrag">
              <q-icon v-if="board && c.situacao !== 'encerrado'" name="drag_indicator" class="handle" size="18px"><q-tooltip>Arraste para outra etapa ou use Mover</q-tooltip></q-icon>
              <div class="profile">
                <router-link :to="{ name: 'krivus-client', params: { slug: c.slug } }" class="identity" draggable="false">
                  <span class="kr-initials" :class="{ green: c.fase === 'acompanhamento' }">{{ c.nome.slice(0, 2).toUpperCase() }}</span>
                  <div>
                    <strong>{{ c.nome }}</strong>
                    <small v-if="c.projeto">{{ c.projeto }}</small>
                    <small v-if="health[c.slug]" :style="{ color: health[c.slug] === 'red' ? '#a62136' : '#865400' }">
                      {{ HEALTH_LABEL[health[c.slug]] }}
                    </small>
                  </div>
                </router-link>
                <div>
                  <span v-if="!board" class="phase" :class="c.situacao">{{ c.situacao_label }}</span>
                  <router-link class="phase-files" draggable="false" :to="{ name:'krivus-client', params:{slug:c.slug}, query:{aba:'documentos',fase:c.fase} }">
                    <q-icon name="folder_open" /> {{ phaseName(c.fase) }} · {{ c.current_stage_documents?.length || 0 }}
                  </router-link>
                  <small v-if="c.status === 'pausado' || c.aguardando_cliente">
                    {{ c.status === 'pausado' ? 'Pausado' : 'Aguardando cliente' }}
                  </small>
                  <small v-if="board && (c.valor_proposta_enviada || Number(c.mensalidade))">
                    {{ c.valor_proposta_enviada && ['apresentacao','proposta'].includes(c.fase)
                      ? 'Proposta ' + money.format(c.valor_proposta_enviada) : money.format(c.mensalidade) + '/mês' }}
                  </small>
                </div>
                <button v-if="c.situacao !== 'encerrado'" class="task" :class="{ empty: !c.proxima_tarefa }"
                  :aria-label="(c.proxima_tarefa ? 'Editar próxima ação de ' : 'Criar tarefa para ') + c.nome" @click="editTask(c)">
                  <strong><q-icon v-if="!c.proxima_tarefa" name="add" />{{ c.proxima_tarefa?.titulo || 'Definir próxima ação' }}</strong>
                  <small v-if="c.proxima_tarefa">
                    <span :class="{ overdue: late(c), today: c.proxima_tarefa.prazo === today }">{{ dueLabel(c.proxima_tarefa.prazo) }}</span>
                    · {{ c.proxima_tarefa.responsavel_label || c.proxima_tarefa.responsavel_nome || 'Sem responsável' }}
                  </small>
                  <q-icon class="edit" name="edit" />
                </button>
                <small v-else>Conta encerrada</small>
                <small class="contact">{{ date(c.ultimo_contato) || 'Sem registro' }}</small>
              </div>

              <details v-if="board && c.current_stage_documents?.length" class="docs">
                <summary>Documentos ({{ c.current_stage_documents.length }})</summary>
                <button v-for="doc in boardDocs(c)" :key="doc.id" @click="download(c, doc)">
                  <q-icon :name="doc.url_externa ? 'link' : 'picture_as_pdf'" /> {{ doc.titulo }} {{ doc.status === 'rascunho' ? '· rascunho' : '' }}
                </button>
              </details>
              <div class="operations">
                <q-btn v-if="!board" flat no-caps :label="$q.screen.width <= 760 ? 'Documentos' : ''" :aria-label="'Documentos de ' + c.nome" icon="folder_open"
                  :aria-expanded="expanded === c.slug" @click="expanded = expanded === c.slug ? '' : c.slug">
                  <q-tooltip>Documentos da etapa</q-tooltip>
                </q-btn>
                <q-btn v-if="c.situacao !== 'encerrado'" flat no-caps color="primary" icon="swap_horiz" :label="board || $q.screen.width <= 760 ? 'Mover' : ''"
                  :aria-label="'Mover ' + c.nome" :disable="moving" @click="pick(c)">
                  <q-tooltip>Mudar etapa</q-tooltip>
                </q-btn>
                <q-btn v-if="board" flat icon="post_add" :aria-label="'Gerar documento para ' + c.nome" @click="openWizard(c)">
                  <q-tooltip>Gerar documento</q-tooltip>
                </q-btn>
              </div>
              <div v-if="!board && expanded === c.slug" class="quick docs">
                <strong>{{ phaseName(c.fase) }} · {{ c.nome }}</strong>
                <button v-for="doc in boardDocs(c)" :key="doc.id" @click="download(c,doc)">
                  <q-icon :name="doc.url_externa ? 'open_in_new' : 'download'" /> {{ doc.titulo }}
                </button>
                <router-link :to="{ name:'krivus-client',params:{slug:c.slug},query:{aba:'documentos'} }">Ver acervo <q-icon name="arrow_forward" /></router-link>
              </div>
            </article>
          </section>
        </div>
      </template>
    </div>

    <KrivusTaskDialog v-if="taskClient" ref="scheduler" :slug="taskClient.slug" :client-name="taskClient.nome" @saved="refresh" />
    <q-dialog v-model="confirm" :persistent="moving">
      <q-card v-if="selected" class="q-pa-lg" style="width: 440px">
        <div class="text-h6">Mover {{ selected.nome }}</div>
        <p class="q-mt-sm">Situação atual · {{ selected.situacao_label }}</p>
        <q-select v-if="selected.situacao !== 'encerrado'" v-model="target" :options="situations" label="Nova situação" outlined emit-value map-options />
        <p class="q-mt-md" role="status" v-if="needsStage">
          {{ target === 'encerrado' ? 'Registre o encerramento na operação do cliente para revisar os efeitos sobre o contrato.' :
            'Esta mudança exige revisão do estágio comercial na operação do cliente.' }}
        </p>
        <p class="q-mt-md" v-else>A jornada vai abrir em {{ phaseName(targetPhase) }}. Este ajuste não registra aceite, assinatura ou cobrança.</p>
        <q-card-actions align="right" class="q-mt-md">
          <q-btn flat label="Cancelar" :disable="moving" v-close-popup />
          <q-btn unelevated color="primary" :label="needsStage ? 'Revisar estágio' : 'Confirmar mudança'" :disable="!needsStage && target === selected.situacao" :loading="moving" @click="move" />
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
import { phaseName, situations, safeLink, dueLabel } from 'src/components/krivus/journey'
import { computeHealthMap, HEALTH_LABEL } from 'src/utils/krivusHealth'
import KrivusTaskDialog from 'src/components/krivus/KrivusTaskDialog.vue'
import KrivusNewClientDialog from 'src/components/krivus/KrivusNewClientDialog.vue'
import KrivusDocWizard from 'src/components/krivus/KrivusDocWizard.vue'
import KrivusRoadmap from 'src/components/krivus/KrivusRoadmap.vue'
import KrivusIndicators from 'src/components/krivus/KrivusIndicators.vue'
import SbEmptyState from 'src/components/common/SbEmptyState.vue'

const props = defineProps({ board: Boolean })
const { clients, alerts, loading, failed, loadClients, loadAlerts } = inject('krivus-portfolio')
const route = useRoute()
const router = useRouter()
const $q = useQuasar()
const creating = ref(false)
const showSituations = ref(false)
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
  { label: 'Todos', value: 'todos' },
  { label: 'Em carteira', value: 'ativos' },
  { label: 'Vence hoje', value: 'hoje' },
  { label: 'Sem próxima ação', value: 'sem_acao' },
  { label: 'Ação atrasada', value: 'atrasados' },
  { label: 'Aguardando cliente', value: 'aguardando' },
  { label: 'Sem responsável', value: 'sem_dono' },
  { label: 'Encerrados', value: 'encerrados' },
]

function queryParam(key, fallback = '') {
  return computed({
    get: () => typeof route.query[key] === 'string' ? route.query[key] : fallback,
    set: value => router.replace({ query: { ...route.query, [key]: value || undefined } }),
  })
}

const search = queryParam('busca')
const filter = computed({
  get: () => filters.find(item => item.value === route.query.filtro)?.value || 'todos',
  set: value => {
    const clearSituation = value === 'encerrados' || (situation.value === 'encerrado' && value !== 'todos')
    router.replace({ query: { ...route.query, filtro: value === 'todos' ? undefined : value,
      fase:undefined, situacao:clearSituation ? undefined : situation.value } })
  },
})
const situation = computed(() => situations.find(s => s.value === route.query.situacao || (!route.query.situacao && s.phase && s.phase === route.query.fase))?.value)
function selectSituation(value) {
  const next = situation.value === value ? undefined : value
  showSituations.value = false
  const clear = next === 'encerrado' || filter.value === 'encerrados'
  router.replace({ query: { ...route.query, fase: undefined, situacao:next, filtro:clear ? undefined : route.query.filtro } })
}
const hasFilters = computed(() => !!situation.value || filter.value !== 'todos' || search.value)
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date())
const late = c => !!c.proxima_tarefa?.prazo && c.proxima_tarefa.prazo < today
const date = value => value?.slice(0, 10).split('-').reverse().join('/')
const norm = v => v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

const openClients = computed(() => clients.value.filter(c => c.situacao !== 'encerrado'))
const scheduled = computed(() => openClients.value.filter(c => c.proxima_tarefa).length)
const priorities = computed(() => [
  { value:'atrasados', label:'Em atraso', icon:'schedule', count:openClients.value.filter(late).length },
  { value:'hoje', label:'Hoje', icon:'today', count:openClients.value.filter(c => c.proxima_tarefa?.prazo === today).length },
  { value:'sem_acao', label:'Sem ação', icon:'playlist_add', count:openClients.value.length - scheduled.value },
])
const pool = computed(() => clients.value.filter(c => {
  if (!norm(c.nome + ' ' + (c.projeto || '')).includes(norm(search.value))) return false
  if (filter.value === 'todos') return true
  if (filter.value === 'encerrados') return c.situacao === 'encerrado'
  if (c.situacao === 'encerrado') return false
  if (filter.value === 'hoje') return c.proxima_tarefa?.prazo === today
  if (filter.value === 'sem_acao') return !c.proxima_tarefa
  if (filter.value === 'atrasados') return late(c)
  if (filter.value === 'aguardando') return c.aguardando_cliente
  if (filter.value === 'sem_dono') return !c.proxima_tarefa?.responsavel_label && !c.proxima_tarefa?.responsavel_nome
  return true
 }))
const sortOptions = { nome:'Cliente', situacao:'Situação', prazo:'Próxima ação', ultimo_contato:'Último contato' }
const ordering = ref('prazo')
const descending = ref(false)
const expanded = ref('')
const dragging = ref(null)
const hoverPhase = ref(null)

function sort(key) {
  descending.value = ordering.value === key ? !descending.value : false
  ordering.value = key
}
function sortValue(c) {
  if (ordering.value === 'prazo') return c.proxima_tarefa?.prazo
  if (ordering.value === 'situacao') return String(situations.findIndex(option=>option.value===c.situacao))
  return c[ordering.value]
}
const filtered = computed(() => pool.value.filter(c => !situation.value || c.situacao === situation.value)
  .sort((a,b) => {
    const x = sortValue(a), y = sortValue(b)
    if (!x || !y) return Number(!x) - Number(!y)
    return x.localeCompare(y,'pt-BR') * (descending.value ? -1 : 1)
  }))

function drag(event,c) {
  if (!props.board || moving.value || event.target.tagName === 'A') return
  dragging.value = c
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData('application/x-krivus', 'move')
}
function over(event,group) {
  if (!dragging.value || group.value === dragging.value.situacao) return
  event.preventDefault()
  hoverPhase.value = group.value
}
function leave(e) {
  if (!e.currentTarget.contains(e.relatedTarget)) hoverPhase.value = null
}
function endDrag() { dragging.value = hoverPhase.value = null }
function drop(event,group) {
  if (!dragging.value || !group.value || dragging.value.situacao === group.value) return
  event.preventDefault()
  pick(dragging.value)
  target.value = group.value
  endDrag()
}

const groups = computed(() => props.board
  ? situations.map(option => ({ label: option.label, value: option.value, items: filtered.value.filter(c => c.situacao === option.value) }))
  : [{ label: 'Carteira', items: filtered.value }])

function reset() {
  router.replace({ query: {} })
}

function pick(client) {
  selected.value = client
  target.value = client.situacao
  confirm.value = true
}

const taskClient = ref(null)
const scheduler = ref(null)
async function editTask(client) {
  taskClient.value = client
  await nextTick()
  scheduler.value.open(client.proxima_tarefa || { titulo:'', fase:client.fase })
}
function refresh() { loadClients(); loadAlerts() }

const targetPhase = computed(() => situations.find(s => s.value === target.value)?.phase)
const needsStage = computed(() => target.value === 'encerrado' ||
  (target.value === 'assinatura' && target.value !== selected.value?.situacao && selected.value?.current_stage !== 'em_assinatura'))
async function move() {
  if (moving.value) return
  if (needsStage.value) {
    confirm.value = false
    return router.push({ name:'krivus-client', params:{ slug:selected.value.slug }, query:{ aba:'operacao', acao:'estagio', destino: target.value === 'encerrado' ? 'encerrado' : 'em_assinatura' } })
  }
  if (target.value === selected.value.situacao || !targetPhase.value) return
  moving.value = true
  try {
    const { data } = await KrivusService.updateClient(selected.value.slug, { fase: targetPhase.value })
    Object.assign(selected.value, data)
    confirm.value = false
    if (situation.value) selectSituation(situation.value)
    $q.notify({ type: 'positive', message: 'Etapa atualizada.' })
  } catch {
    $q.notify({ type: 'negative', message: 'Não foi possível atualizar a etapa.' })
  } finally {
    moving.value = false
  }
}

function created(client) {
  loadClients()
  router.push({ name: 'krivus-client', params: { slug: client.slug }, query: { aba: 'cadastro' } })
}

let wizardRequest = 0
async function openWizard(client) {
  if (wizardOpen.value) return
  const id = ++wizardRequest
  try {
    const { data } = await KrivusService.getTemplates()
    if (id !== wizardRequest) return
    templates.value = data
    wizardClient.value = client
    wizardOpen.value = true
    await nextTick()
    if (id === wizardRequest) wizard.value?.start()
  } catch {
    if (id !== wizardRequest) return
    $q.notify({ type: 'negative', message: 'Não foi possível abrir os modelos.' })
  }
}

function boardDocs(c) {
  return [...(c.current_stage_documents || [])].sort((a, b) => Number(!!b.destaque) - Number(!!a.destaque))
}

async function download(client, doc) {
  if (doc.status === 'rascunho' && doc.tipo === 'recibo_pagamento') {
    return router.push({ name:'krivus-client', params:{ slug:client.slug }, query:{ aba:'documentos', recibo:doc.id } })
  }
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
nav, nav a { display:flex; align-items:center; }
nav a { gap:6px; font-weight:700; color:var(--kr-muted); text-decoration:none; }
nav .chosen { color:var(--kr-wine); }
.profile { color: inherit; text-decoration: none; overflow-wrap: anywhere; min-width: 0; }
.identity, .operations { display: flex; align-items: center; gap: 12px; }
.operations .q-btn { min-height: 44px; padding: 6px 10px; }
strong { display: block; font-weight: 700; }
.identity strong { font-size: 16px; }
.phase-files { display:flex; align-items:center; gap:4px; font-size:12px; font-weight:650; color:var(--kr-muted); margin-top:5px; padding:4px 0; text-decoration:none; }
.phase-files:hover, .phase-files:focus-visible { color:var(--kr-wine); text-decoration:underline; }
.phase-files i { font-size:16px; }
.phase { font-weight: 700; color: var(--kr-green); }
small { display: block; color: var(--kr-muted); font-size: 12px; margin-top: 3px; }
.overdue { color: #aa2943; font-weight: 700; }
.list .head, .list .profile { display: grid; grid-template-columns:minmax(0,1.5fr) 148px minmax(0,1.55fr) 108px; align-items: center; gap: 20px; }
.list .head { padding: 14px 70px 14px 24px; font-size: 12px; font-weight: 700; }
.list article { border-top: 1px solid var(--kr-line); display: flex; align-items: center; padding-right: 10px; }
.list article:hover, .board article:hover { background: #fff8fb; }
.list .profile { flex: 1; padding: 22px 5px 22px 24px; }
.board { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; }
.board section { padding: 7px; background: #eaf0f3; border-radius: 14px; }
.board h2 { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; font-size: 15px; letter-spacing: -.02em; line-height: 1.4; font-weight: 750; margin: 7px 3px 14px; }
.board h2 small { margin:0; border-radius:6px; color:var(--kr-ink); background:#ffffffbb; padding:3px 8px; }
.board section { border-top:3px solid #6299c7; }
.board section:nth-child(2) { border-color:#bc427c; }
.board section:nth-child(3) { border-color:#c38a33; }
.board section:nth-child(4) { border-color:#1aa183; }
.docs summary::after { content:'+'; float:right; font-size:16px; line-height:1; }
.docs[open] summary::after { content:'−'; }
.board article { margin-bottom: 9px; }
.board .profile { display: grid; gap: 8px; padding: 14px 11px; }
.board .contact::before { content: 'Contato · '; }
.board .operations { justify-content: space-between; border-top: 1px solid var(--kr-line); }
.docs summary { min-height: 44px; padding: 12px; color: var(--kr-muted); cursor: pointer; font-weight: 650; font-size: 12px; }
.docs button { display: block; text-align: left; min-height: 44px; background: transparent; color: var(--kr-wine); cursor: pointer; border: none; padding: 6px 12px; overflow-wrap: anywhere; max-width: 100%; }
@media (max-width: 1259px) { .board { grid-template-columns: repeat(auto-fit, minmax(min(230px,100%),1fr)); } }
@media (max-width: 760px) {
  .list .head { display: none; }
  .list .profile { grid-template-columns: 1fr; padding: 15px; gap: 9px; }
  .list article:first-of-type { border: 0; }
  .contact::before { content: 'Contato · '; }
  nav { gap: 16px; font-size: 13px; }
}
@media (max-width: 540px) { .board { grid-template-columns: 1fr; } }
@media (max-width: 365px) { nav .q-icon { display: none; } }
nav { border:0; background:#e5ecf1; border-radius:12px; padding:4px; margin:0; gap:2px; }
nav a { min-height:37px; border:0; padding:0 14px; border-radius:9px; transition:background .2s,color .2s; font-size:13px; }
nav a:hover { color:var(--kr-ink); }
nav .chosen { background:white; box-shadow:0 1px 5px #10283a1f; }
.toolbar { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:16px; margin-bottom:20px; }
#krivus-layout .toolbar .kr-filters { margin:0; flex:1 1 335px; max-width:470px; }
#krivus-layout .toolbar .select-filter { flex:0 1 182px; }
.list { overflow:hidden; }
.list .head { background:#fafbfd; padding-right:109px; }
.list .operations { width:103px; }
.list .operations .q-btn { min-width:44px; width:44px; padding:0; }
.head button { border:0; background:none; text-align:left; padding:0; cursor:pointer; color:inherit; font:inherit; }
.head button:hover,.operations .q-btn:hover { color:var(--kr-wine); }
.list article { padding:0; flex-wrap:wrap; }
.list .profile { padding-right:6px; }
.operations { gap:3px; padding-right:10px; }
.operations .q-btn { color:var(--kr-muted); }
.phase { display:inline-flex; align-items:center; gap:6px; padding:6px 10px; border-radius:8px; font-size:12px; background:#dff5ec; }
.phase::before { content:''; background:currentColor; width:6px; height:6px; border-radius:50%; }
.phase.prospeccao { color:#27598a; background:#e3f0ff; }
.phase.proposta { color:#952053; background:#fbe9f2; }
.phase.assinatura { color:#81540c; background:#fff2d9; }
.quick { flex:0 0 100%; background:#f5f8fa; padding:14px 24px; display:flex; align-items:center; gap:8px; flex-wrap:wrap; animation:kr-reveal .2s; }
.quick a { font-weight:700; color:var(--kr-wine); margin-left:auto; text-decoration:none; padding:10px 0; }
article { position:relative; animation:kr-reveal .32s calc(var(--i)*48ms) backwards; transition:background .2s,box-shadow .2s; }
.board article { cursor:grab; }
.board section { min-height:155px; transition:background .2s; }
.board section.drop { outline:2px dashed var(--kr-green); background:#ddf4ee; }
.dragging { opacity:.48; }
.handle { position:absolute; top:12px; right:6px; color:#748895; }
.board .identity { padding-right:12px; }
@media(max-width:910px) { .list .profile,.list .head { grid-template-columns:minmax(0,1.4fr) 130px minmax(0,1.6fr) 90px; gap:12px; } }
@media(max-width:760px) {
  .list .profile { grid-template-columns:minmax(0,1fr) auto; padding:11px 14px; gap:8px; }
  .list .profile > :nth-child(n+3) { grid-column:1/-1; }
  .list .identity { min-width:0; }
  .list .identity strong { text-decoration:underline; text-decoration-color:#9aaebb; text-underline-offset:4px; }
  .list .phase { padding:5px 7px; font-size:11px; }
  .list .operations { width:100%; justify-content:space-between; padding:0 12px; margin:0; border-top:1px solid var(--kr-line); }
  .list .operations .q-btn { width:auto; padding:0 6px; font-size:13px; }
  .toolbar { gap:12px; }
  nav { width:100%; justify-content:space-around; }
  nav a { padding:0 7px; justify-content:center; flex:1; }
  #krivus-layout .toolbar .kr-filters { max-width:none; }
  #krivus-layout .toolbar .select-filter { flex:1 1 132px; }
}
@media(max-width:480px) {
  .identity { gap:8px; }
  .identity strong { font-size:15px; }
  .toolbar nav a { padding:0 3px; }
}
.identity { color:inherit; text-decoration:none; min-height:44px; }
.identity:hover strong { color:var(--kr-wine); text-decoration:underline; text-underline-offset:3px; }
.priorities { display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin:-4px 0 16px; }
.priorities button { display:inline-flex; align-items:center; min-height:38px; gap:7px; font:inherit; font-size:13px; font-weight:700; padding:6px 11px; border-radius:10px; border:1px solid var(--kr-line); background:white; color:var(--kr-muted); cursor:pointer; }
.priorities .total { margin:0 0 0 auto; font-weight:650; }
.priorities .reset { background:transparent; border:0; color:var(--kr-wine); }
.priorities button:hover { border-color:var(--kr-wine); }
.priorities button[aria-pressed=true], .priorities .applied { background:var(--kr-ink); color:white; }
.priorities i { font-size:17px; }
.priorities b { font-size:12px; background:#eaf0f5; color:var(--kr-ink); min-width:21px; border-radius:6px; padding:1px 4px; }
.priorities button:first-child b { color:#a9234a; background:#fbe7ef; }
.task { position:relative; min-width:0; background:none; padding:7px 18px 7px 8px; border:0; border-radius:9px; color:inherit; text-align:left; font:inherit; min-height:44px; cursor:pointer; overflow-wrap:anywhere; }
.task:hover,.task:focus-visible { background:#fff; box-shadow:0 0 0 1px #c9d5df; }
.task .edit { opacity:0; position:absolute; right:7px; top:12px; color:var(--kr-wine); }
.task:hover .edit,.task:focus-visible .edit { opacity:1; }
.task.empty { color:var(--kr-wine); }
.today { font-weight:800; color:#80540a; }
.phase.encerrado { color:#4a586e; background:#e9edf3; }
.board section:last-child { border-color:#95a6ba; }
.board .identity { gap:7px; }
.board .identity strong { font-size:14px; }
.board .identity .kr-initials { width:27px; height:27px; font-size:11px; }
.board .task { padding:8px; background:#f2f6fa; font-size:13px; }
.board .task .edit { display:none; }
.board .operations .q-btn { padding:4px 7px; }
.board .vacant { font-size:12px; text-align:center; padding:18px 0; border:1px dashed #bfccd8; border-radius:12px; }
#krivus-layout .wide { max-width:1660px; padding-inline:2.5%; }
@media(max-width:760px){
  .priorities { gap:5px; }
  .priorities button { flex:1 1 auto; justify-content:center; font-size:12px; min-height:42px; padding:5px; gap:4px; }
  .priorities .total { display:none; }
  .task { padding-left:0; }
  .task .edit { opacity:1; }
  .list article { border:1px solid var(--kr-line); border-radius:14px; background:white; }
  #krivus-layout .list.kr-surface { border:none; background:transparent; border-radius:0; box-shadow:none; }
  .list section { display:grid; gap:12px; }
  .task:not(.empty) { background:#f3f7fa; padding:10px 22px 10px 10px; }
  #krivus-layout .wide { padding-inline:14px; }
}
@media(max-width:415px) { .priorities button:not(.applied) i { display:none; } }
.reveal,.filter-mobile,.priorities .mobile-selection { display:none; }
.identity small,.task small,.contact { font-size:13px; }
.list .head { font-size:13px; }
@media(max-width:760px){
  .collapsed,.select-filter { display:none; }
  .filter-mobile { display:flex; height:44px; width:46px; background:white; border:1px solid var(--kr-line); }
  .priorities .mobile-selection { display:inline-flex; }
  .reveal { width:100%; background:linear-gradient(110deg,#142d48,#16404c); border:none; font:inherit; font-weight:700; font-size:13px; color:white; display:flex; gap:9px; align-items:center; padding:0 14px; min-height:44px; border-radius:12px; margin-bottom:12px; cursor:pointer; }
  .reveal i { font-size:19px; color:#a9e8e0; }
  .reveal i:last-child { color:white; margin-left:auto; }
  #krivus-layout .toolbar .kr-filters .q-field { flex:1 1 0; }
  .list .task { min-height:44px; }
  .toolbar nav a { min-height:42px; }
}
@media(max-width:480px){
  #krivus-layout .kr-heading { gap:8px; margin-bottom:14px; }
  #krivus-layout .kr-heading h1 { font-size:26px; }
  #krivus-layout .kr-heading p { font-size:13px; }
  #krivus-layout .kr-heading .q-btn { padding-inline:10px; font-size:13px; }
  #krivus-layout .list .identity .kr-initials { display:none; }
  .list .identity small { font-size:12px; margin-top:6px; }
}
</style>
