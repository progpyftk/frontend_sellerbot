<template>
  <q-page>
    <div class="kr-wrap">
      <div class="kr-heading">
        <div>
          <h1>Carteira de clientes</h1>
          <p v-if="indicators">Resultados de toda a carteira</p>
          <p v-else-if="!loading && !failed" aria-live="polite">
            {{ filtered.length }} {{ filtered.length === 1 ? 'cliente' : 'clientes' }} ·
            {{ filtered.filter(c => c.proxima_tarefa).length }} com próxima ação
          </p>
        </div>
        <q-btn color="primary" no-caps icon="add" unelevated label="Novo cliente" @click="creating = true" />
      </div>

      <KrivusRoadmap v-if="!indicators && !board && !failed && !loading && clients.length"
        :items="pool" :active="phase" @select="value => phase = value === phase ? null : value" />
      <div class="toolbar">
      <nav aria-label="Visualização da carteira">
        <router-link v-for="tab in tabs" :key="tab.name" :to="tab.to" :class="{ chosen: tab.name === activeTab }">
          <q-icon :name="tab.icon" size="18px" /> {{ tab.name }}
        </router-link>
      </nav>

        <div v-if="!indicators" class="kr-filters">
          <q-input v-model="search" outlined dense clearable aria-label="Pesquisar na carteira" placeholder="Cliente ou projeto" debounce="130">
            <template #prepend><q-icon name="search" size="18px" /></template>
          </q-input>
          <q-select v-model="filter" :options="filters" label="Exibir" outlined dense emit-value map-options />
        </div>
      </div>
      <KrivusIndicators v-if="indicators" />
      <template v-else>
        <div v-if="phase && !board" class="row items-center q-mb-md">
          <q-btn no-caps outline color="primary" icon-right="close" :label="phaseName(phase)" @click="phase = null" />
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
            <p v-if="!group.items.length" class="kr-muted">Sem clientes</p>
            <article v-for="(c,i) in group.items" :key="c.slug" :style="{ '--i': Math.min(i,7) }"
              :class="{ 'kr-surface': board, dragging: dragging === c }" :draggable="board && !moving"
              @dragstart="drag($event,c)" @dragend="endDrag">
              <q-icon v-if="board" name="drag_indicator" class="handle" size="18px"><q-tooltip>Arraste para outra etapa ou use Mover</q-tooltip></q-icon>
              <router-link :to="{ name: 'krivus-client', params: { slug: c.slug } }" class="profile" draggable="false">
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
                  <span v-if="!board" class="phase" :class="c.fase">{{ phaseName(c.fase) }}</span>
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
                <q-btn v-if="!board" flat round :aria-label="'Documentos de ' + c.nome" icon="folder_open"
                  :aria-expanded="expanded === c.slug" @click="expanded = expanded === c.slug ? '' : c.slug">
                  <q-tooltip>Documentos da etapa</q-tooltip>
                </q-btn>
                <q-btn flat no-caps color="primary" icon="swap_horiz" :label="board ? 'Mover' : ''"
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

    <q-dialog v-model="confirm" :persistent="moving">
      <q-card v-if="selected" class="q-pa-lg" style="width: 440px">
        <div class="text-h6">Mover {{ selected.nome }}</div>
        <p>A etapa atual é {{ phaseName(selected.fase) }}. A mudança organiza a carteira e mantém os registros comerciais e financeiros.</p>
        <q-select v-model="target" :options="phaseOptions" label="Nova etapa" outlined emit-value map-options />
        <q-card-actions align="right" class="q-mt-md">
          <q-btn flat label="Cancelar" :disable="moving" v-close-popup />
          <q-btn unelevated color="primary" label="Confirmar mudança" :disable="target === selected.fase" :loading="moving" @click="move" />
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
import KrivusRoadmap from 'src/components/krivus/KrivusRoadmap.vue'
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

const pool = computed(() => clients.value.filter(c => {
  if (!norm(c.nome + ' ' + (c.projeto || '')).includes(norm(search.value))) return false
  if (filter.value === 'todos') return true
  if (filter.value === 'encerrados') return c.status === 'encerrado'
  if (c.status === 'encerrado') return false
  if (filter.value === 'atrasados') return late(c)
  if (filter.value === 'aguardando') return c.aguardando_cliente
  if (filter.value === 'sem_dono') return !c.proxima_tarefa?.responsavel_label && !c.proxima_tarefa?.responsavel_nome
  return true
 }))
const sortOptions = { nome:'Cliente', fase:'Etapa', prazo:'Próxima ação', ultimo_contato:'Último contato' }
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
  if (ordering.value === 'fase') return String(phaseOptions.findIndex(option=>option.value===c.fase))
  return c[ordering.value]
}
const filtered = computed(() => pool.value.filter(c => props.board || !phase.value || c.fase === phase.value)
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
  if (!dragging.value || group.value === dragging.value.fase) return
  event.preventDefault()
  hoverPhase.value = group.value
}
function leave(e) {
  if (!e.currentTarget.contains(e.relatedTarget)) hoverPhase.value = null
}
function endDrag() { dragging.value = hoverPhase.value = null }
function drop(event,group) {
  if (!dragging.value || !group.value || dragging.value.fase === group.value) return
  event.preventDefault()
  pick(dragging.value)
  target.value = group.value
  endDrag()
}

const groups = computed(() => props.board
  ? phaseOptions.map(option => ({ label: option.label, value: option.value, items: filtered.value.filter(c => c.fase === option.value) }))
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
.phase { font-weight: 700; color: var(--kr-green); }
small { display: block; color: var(--kr-muted); font-size: 12px; margin-top: 3px; }
.overdue { color: #aa2943; font-weight: 700; }
.list .head, .list .profile { display: grid; grid-template-columns:minmax(0,1.5fr) 148px minmax(0,1.55fr) 108px; align-items: center; gap: 20px; }
.list .head { padding: 14px 70px 14px 24px; font-size: 12px; font-weight: 700; }
.list article { border-top: 1px solid var(--kr-line); display: flex; align-items: center; padding-right: 10px; }
.list article:hover, .board article:hover { background: #fff8fb; }
.list .profile { flex: 1; padding: 22px 5px 22px 24px; }
.board { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
.board section { padding: 10px; background: #eaf0f3; border-radius: 14px; }
.board h2 { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; font-size: 15px; letter-spacing: -.02em; line-height: 1.4; font-weight: 750; margin: 7px 3px 14px; }
.board h2 small { margin:0; border-radius:6px; color:var(--kr-ink); background:#ffffffbb; padding:3px 8px; }
.board section { border-top:3px solid #6299c7; }
.board section:nth-child(2) { border-color:#bc427c; }
.board section:nth-child(3) { border-color:#c38a33; }
.board section:nth-child(4) { border-color:#1aa183; }
.docs summary::after { content:'+'; float:right; font-size:16px; line-height:1; }
.docs[open] summary::after { content:'−'; }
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
nav { border:0; background:#e5ecf1; border-radius:12px; padding:4px; margin:0; gap:2px; }
nav a { min-height:37px; border:0; padding:0 14px; border-radius:9px; transition:background .2s,color .2s; font-size:13px; }
nav a:hover { color:var(--kr-ink); }
nav .chosen { background:white; box-shadow:0 1px 5px #10283a1f; }
.toolbar { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:16px; margin-bottom:20px; }
#krivus-layout .toolbar .kr-filters { margin:0; flex:1 1 335px; max-width:470px; }
#krivus-layout .toolbar .q-field:last-child { flex:0 1 182px; }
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
.phase.apresentacao { color:#27598a; background:#e3f0ff; }
.phase.proposta { color:#952053; background:#fbe9f2; }
.phase.contrato { color:#81540c; background:#fff2d9; }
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
  .list .profile { grid-template-columns:minmax(0,1fr); padding-right:12px; }
  .list .operations { align-self:flex-start; margin-top:8px; }
  .toolbar { gap:12px; }
  nav { width:100%; justify-content:space-around; }
  nav a { padding:0 7px; justify-content:center; flex:1; }
  #krivus-layout .toolbar .kr-filters { max-width:none; }
  #krivus-layout .toolbar .q-field:last-child { flex:1 1 132px; }
}
@media(max-width:480px) {
  .list .operations { position:absolute; top:0; right:0; }
  .identity { padding-right:83px; gap:8px; }
  .identity strong { font-size:15px; }
  .toolbar nav a { padding:0 3px; }
}
</style>
