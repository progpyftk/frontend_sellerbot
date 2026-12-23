<template>
  <main class="kr-wrap journey">
    <q-linear-progress v-if="loading" indeterminate aria-label="Carregando a ficha" />
    <div v-if="errors.length" role="alert" class="kr-surface q-pa-md q-mb-md">
      Falha ao carregar {{ errors.join(', ') }}.
      <q-btn flat no-caps label="Tentar novamente" :disable="loading" @click="load" />
    </div>
    <template v-if="client">
      <header class="kr-heading">
        <div>
          <div class="line">
            <h1>{{ client.nome }}</h1>
            <span class="tag">{{ phaseName(client.fase) }}</span>
            <span v-if="client.status !== 'ativo'">{{ client.status }}</span>
          </div>
          <p>{{ client.projeto || 'Projeto a definir' }}<span v-if="client.aguardando_cliente"> · Aguardando cliente</span></p>
        </div>
        <div class="line actions">
          <button class="secondary" :disabled="loading || errors.includes('documentos')" @click="deliveries.open()">
            Visão do cliente <q-icon name="open_in_full" />
          </button>
          <button class="primary" @click="newDecision"><q-icon name="add" /> Registrar decisão</button>
        </div>
      </header>

      <nav aria-label="Seções da ficha">
        <button v-for="(label,key) in tabs" :key="key" :aria-pressed="tab === key" @click="navigate(key)"><q-icon :name="tabIcons[key]" />{{ label }}</button>
      </nav>

      <KrivusOperation v-if="tab === 'operacao'" :client="client" :tasks="tasks" :interactions="interactions"
        :milestones="milestones" :documents="documents" @refresh="refresh" @complete="complete"
        @open-document="openDoc" @new-document="m => editor.create(m.fase || phase, m.id)" @wizard="startWizard" />
      <template v-else>
        <KrivusRoadmap v-if="tab === 'jornada'" :active="phase" :client="client" :items="documents"
          @select="value => navigate('jornada',value)" />

        <div v-if="tab === 'documentos'" class="kr-filters">
          <q-input v-model="search" outlined dense clearable label="Buscar documento" type="search">
            <template #prepend><q-icon name="search" /></template>
          </q-input>
          <q-select v-model="docFilter" :options="docOptions" label="Mostrar" outlined dense emit-value map-options />
          <button class="secondary" @click="startWizard()">Usar modelo</button>
          <button class="primary" @click="editor.create(phase)">Adicionar documento</button>
        </div>

        <div :key="tab" class="content" :class="{ columns: tab === 'jornada' }">
          <template v-if="tab === 'jornada'">
            <section :key="phase" class="feature kr-surface" aria-live="polite">
              <div class="copy">
                <div class="caption">{{ phaseName(phase) }} · {{ featured ? 'v' + featured.versao + ' · ' + featured.status : 'Acervo' }}</div>
                <h2>{{ featured?.titulo || (loading ? 'Carregando…' : 'Sem documento nesta etapa') }}</h2>
                <p v-if="featured?.resumo">{{ featured.resumo }}</p>
                <p v-else-if="!featured">{{ phaseHelp[phase] }}</p>
                <button v-if="featured" class="primary" @click="openDoc(featured)">
                  {{ featured.url_externa ? 'Abrir original' : 'Abrir documento' }} <q-icon name="north_east" />
                </button>
                <button v-else class="primary" @click="editor.create(phase)">Adicionar documento</button>
              </div>
              <button v-if="featured" class="cover" @pointermove="tilt" @pointerleave="resetTilt" :class="{ plain: !cover }" @click="openDoc(featured)" aria-label="Abrir documento em destaque">
                <img v-if="cover" :src="cover" alt="" />
                <span v-else><q-icon :name="featured.url_externa ? 'link' : 'description'" size="42px" /><br />{{ phaseName(phase) }}</span>
              </button>
            </section>
            <aside class="next">
              <div class="caption"><q-icon name="task_alt" size="18px" /> Próxima ação</div>
              <h3>{{ pending?.titulo || 'Nenhuma ação agendada' }}</h3>
              <template v-if="pending">
                <p><q-icon name="person_outline" /> {{ pending.responsavel_label || pending.responsavel_nome || 'Responsável a definir' }}</p>
                <p><q-icon name="event" /> {{ pending.prazo ? displayDate(pending.prazo) : 'Prazo a definir' }}</p>
                <div class="task-actions">
                  <button @click="complete(pending)"><q-icon name="check" /> Concluir tarefa</button>
                  <button aria-label="Editar tarefa" @click="schedule(pending)"><q-icon name="edit" size="19px" /><q-tooltip>Editar tarefa</q-tooltip></button>
                </div>
              </template>
              <button v-else @click="newDecision">Registrar decisão <q-icon name="arrow_forward" /></button>
            </aside>
          </template>

          <div v-if="tab !== 'historico'" class="files">
            <section v-for="group in groups" :key="group.value" class="kr-surface">
              <div class="line between">
                <h3>{{ tab === 'jornada' ? 'Documentos da etapa' : group.label }}</h3>
                <button v-if="tab === 'jornada'" @click="navigate('documentos')">Ver todos <q-icon name="arrow_forward" /></button>
                <button v-else-if="group.value" @click="navigate('jornada', group.value)">Ver etapa <q-icon name="arrow_forward" /></button>
              </div>
              <div v-for="doc in group.items" :key="doc.id" class="file line">
                <button class="file-link line" @click="openDoc(doc)">
                  <q-icon :name="doc.url_externa ? 'link' : 'description'" size="20px" />
                  <span>{{ doc.titulo }}
                    <small>v{{ doc.versao }} · {{ doc.arquivado ? 'Histórico' : doc.status }} · {{ doc.entrega ? 'No portal' : 'Privado' }}{{ doc.destaque ? ' · Destaque' : '' }}</small>
                  </span>
                </button>
                <button :aria-label="'Gerenciar ' + doc.titulo" @click="editor.open(doc)"><q-icon name="more_horiz" size="22px" /></button>
              </div>
              <div v-if="tab === 'jornada'" class="tools line">
                <button @click="editor.create(phase)"><q-icon name="add" /> Adicionar</button>
                <button @click="startWizard()">Usar modelo</button>
                <button v-if="client.fase !== phase" @click="changePhase = true">Definir como atual</button>
              </div>
            </section>
            <div v-if="!groups.length && !loading" class="kr-surface q-pa-lg text-center">
              Nenhum documento encontrado.
              <button v-if="docFilter !== 'all' || search" class="secondary" @click="search = ''; docFilter = 'all'">Limpar filtros</button>
            </div>
          </div>

          <section v-if="tab !== 'documentos'" :class="['timeline', { 'kr-surface q-pa-lg': tab === 'historico' }]">
            <div class="line between">
              <h3>Histórico</h3>
              <q-select v-if="tab === 'historico'" v-model="eventFilter" dense outlined label="Mostrar"
                :options="eventOptions" emit-value map-options style="width: min(190px, 56%)" />
              <button v-if="tab === 'jornada'" @click="navigate('historico')">Ver tudo</button>
            </div>
            <p v-if="!history.length && !loading">Nenhum registro disponível.</p>
            <button v-for="event in history" :key="event.key" class="event" @click="goToEvent(event)">
              <small>{{ displayDate(event.date) }} · {{ phaseName(event.fase) }}</small>
              <strong>{{ event.title }}</strong>
              <small class="detail">{{ event.text }}</small>
            </button>
          </section>
        </div>
      </template>

      <KrivusDocumentDialog ref="editor" :client="client" @refresh="refresh" />
      <KrivusDeliveries ref="deliveries" :client="client" :documents="documents" @refresh="refresh" />
      <KrivusDocWizard ref="wizard" v-model="wizardOpen" :client="client" :templates="templates"
        :fase="wizardMilestone?.fase || phase" :milestone-id="wizardMilestone?.id" @created="load" @client-updated="updated => client = updated" />

      <q-dialog v-model="changePhase" :persistent="saving">
        <q-card class="q-pa-lg" style="width: min(460px,96vw)">
          <strong>Definir {{ phaseName(phase) }} como etapa atual?</strong>
          <p class="q-mt-sm">{{ client.nome }} passará a aparecer nesta etapa da carteira. O estágio comercial permanece inalterado.</p>
          <q-card-actions align="right">
            <q-btn flat no-caps label="Cancelar" v-close-popup :disable="saving" />
            <q-btn unelevated no-caps color="primary" label="Confirmar" :loading="saving"
              @click="save(() => api.updateClient(slug, { fase: phase }))" />
          </q-card-actions>
        </q-card>
      </q-dialog>

      <KrivusTaskDialog ref="scheduler" :slug="slug" @saved="refresh" />

      <q-dialog v-model="recording" :persistent="saving || !!(task ? result : decision.descricao || decision.titulo)">
        <q-card class="q-pa-lg" style="width: min(540px,96vw)">
          <q-form @submit="submitRecord">
          <div class="text-h6">{{ task ? 'Concluir tarefa' : 'Registrar decisão' }}</div>
          <p>{{ client.nome }} · {{ phaseName(task?.fase || phase) }}</p>
          <template v-if="task">
            <p>{{ task.titulo }}</p>
            <q-input v-model="result" type="textarea" autofocus outlined label="Resultado" placeholder="O que foi entregue ou resolvido?" lazy-rules
              :rules="[v => !!v.trim() || 'Descreva o resultado antes de concluir.']" />
          </template>
          <div v-else class="q-gutter-y-md">
            <q-input v-model="decision.descricao" type="textarea" autofocus autogrow outlined label="O que ficou decidido?" maxlength="6000" lazy-rules
              :rules="[v => !!v.trim() || 'Descreva a decisão para incluir no histórico.']" hide-bottom-space />
            <q-input v-model="decision.titulo" outlined label="Próxima ação (opcional)" maxlength="200" />
            <div v-if="decision.titulo.trim()" class="task-fields">
              <q-input v-model="decision.responsavel_label" outlined label="Responsável" maxlength="120" />
              <q-input v-model="decision.prazo" outlined label="Prazo" type="date" stack-label />
              <div class="shortcuts">
                <button v-for="d in quickDates" :key="d.value" type="button" :aria-pressed="decision.prazo === d.value"
                  @click="decision.prazo = d.value">{{ d.label }}</button>
              </div>
            </div>
          </div>
          <q-card-actions align="right" class="q-mt-md">
            <q-btn flat no-caps label="Cancelar" v-close-popup :disable="saving" />
            <q-btn unelevated no-caps color="primary" :label="task ? 'Concluir' : 'Registrar decisão'"
              type="submit" :loading="saving" />
          </q-card-actions>
          </q-form>
        </q-card>
      </q-dialog>
    </template>
  </main>
</template>

<script setup>
import { ref, computed, onMounted, nextTick, defineAsyncComponent, inject } from 'vue'
import { useQuasar } from 'quasar'
import { useRoute, useRouter } from 'vue-router'
import api from 'src/services/KrivusService'
import { phaseOptions, phaseName, safeLink, apiError, datesFromToday, displayDate } from './journey'
import KrivusRoadmap from './KrivusRoadmap.vue'
import KrivusTaskDialog from './KrivusTaskDialog.vue'
import KrivusDocWizard from './KrivusDocWizard.vue'
import KrivusDocumentDialog from './KrivusDocumentDialog.vue'
import KrivusDeliveries from './KrivusDeliveries.vue'

const KrivusOperation = defineAsyncComponent(() => import('./KrivusOperation.vue'))
const { slug } = defineProps({ slug: { type: String, required: true } })
const $q = useQuasar()
const route = useRoute()
const router = useRouter()
const portfolio = inject('krivus-portfolio', null)
const tabs = { jornada:'Jornada', documentos:'Documentos', historico:'Histórico', operacao:'Operação' }
const tabIcons = { jornada:'route', documentos:'folder_open', historico:'history', operacao:'tune' }
const docFilter = ref('all')
const docOptions = [
  { value:'all', label:'Todos os documentos' }, { value:'current', label:'Em uso' },
  { value:'draft', label:'Rascunhos' }, { value:'public', label:'No portal' }, { value:'archive', label:'Arquivados' },
]
const eventFilter = ref('all')
const eventOptions = [
  {value:'all',label:'Tudo'}, {value:'m',label:'Marcos'}, {value:'i',label:'Interações'},
  {value:'t',label:'Tarefas concluídas'}, {value:'d',label:'Documentos'},
]
const scheduler = ref(null)
const quickDates = ref([])
function schedule(item) { scheduler.value.open(item) }
function tilt(e) {
  if (e.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const box = e.currentTarget.getBoundingClientRect()
  e.currentTarget.style.setProperty('--tilt-x', (0.5 - (e.clientY - box.top)/box.height)*12 + 'deg')
  e.currentTarget.style.setProperty('--tilt-y', ((e.clientX - box.left)/box.width - 0.5)*12 + 'deg')
}
function resetTilt(e) {
  e.currentTarget.style.removeProperty('--tilt-x')
  e.currentTarget.style.removeProperty('--tilt-y')
}
const phaseHelp = {
  apresentacao: 'Vincule o material institucional e o resumo para a reunião.',
  proposta: 'Inclua uma proposta para revisar escopo, condições e prazos.',
  contrato: 'Confira aceite, empresa emissora, início e primeira cobrança antes da minuta.',
  acompanhamento: 'Inclua o relatório do ciclo e registre os próximos passos.',
}
const tab = computed(() => Object.hasOwn(tabs, route.query.aba) ? route.query.aba : 'jornada')
const phase = computed(() => phaseOptions.find(p => p.value === route.query.fase)?.value || client.value?.fase || 'apresentacao')
const client = ref(null)
const documents = ref([])
const milestones = ref([])
const tasks = ref([])
const interactions = ref([])
const templates = ref([])
const editor = ref(null)
const deliveries = ref(null)
const wizard = ref(null)
const wizardOpen = ref(false)
const wizardMilestone = ref(null)
const recording = ref(false)
const decision = ref({})
const task = ref(null)
const result = ref('')
const changePhase = ref(false)
const loading = ref(false)
const errors = ref([])
const saving = ref(false)
const search = ref('')
let request = 0

function navigate(aba, fase = phase.value) {
  router.replace({ path: route.path, query: { aba, fase } })
}
const pending = computed(() => client.value?.proxima_tarefa || tasks.value.find(t => !t.concluida))
function byPriority(a, b) {
  return Number(!!a.arquivado) - Number(!!b.arquivado) || Number(!!b.destaque) - Number(!!a.destaque)
}
const current = computed(() => documents.value.filter(d => d.fase === phase.value && !d.arquivado))
const featured = computed(() => current.value.find(d => d.destaque) || current.value.find(d => d.status === 'finalizado') || current.value[0])
const cover = computed(() => /^data:image\/(jpeg|png|webp);base64,/.test(featured.value?.capa) ? featured.value.capa : null)
const normalize = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
function includeDoc(d) {
  switch (docFilter.value) {
    case 'current': return !d.arquivado
    case 'draft': return !d.arquivado && d.status === 'rascunho'
    case 'public': return !!d.entrega
    case 'archive': return d.arquivado
    default: return true
  }
}
const groups = computed(() => {
  if (tab.value === 'jornada') return [{ value:phase.value, items:current.value }]
  const needle = normalize(search.value || '')
  return [...phaseOptions, { value:'', label:'A classificar' }].map(group => ({
    ...group,
    items: documents.value.filter(d => includeDoc(d) && (d.fase || '') === group.value &&
      normalize([d.titulo, d.tipo, group.label, d.resumo].join(' ')).includes(needle)),
  })).filter(group => group.items.length)
})
const history = computed(() => {
  const events = [
    ...milestones.value.map(m => ({ key:'m'+m.id, date:m.data, title:m.titulo, text:m.descricao, fase:m.fase })),
    ...interactions.value.map(i => ({ key:'i'+i.id, date:i.data, title:(i.decisao || i.tarefa_id) ? 'Decisão' : ({ reuniao:'Reunião', ligacao:'Ligação', nota:'Nota', decisao:'Decisão' }[i.tipo] || i.tipo), text:i.descricao, fase:i.fase })),
    ...tasks.value.filter(t => t.concluida).map(t => ({ key:'t'+t.id, date:t.updated_at, title:t.titulo, text:t.resultado || 'Tarefa concluída', fase:t.fase })),
    ...documents.value.map(d => ({
      key:'d'+d.id, date:d.created_at, fase:d.fase, doc:d,
      title:d.tem_arquivo || d.url_externa ? 'Adicionado ao acervo' : 'Documento criado',
      text:d.titulo + ' · v' + d.versao,
    })),
  ].sort((a,b) => {
    if (tab.value === 'jornada' && !!a.doc !== !!b.doc) return a.doc ? 1 : -1
    return (b.date || '').localeCompare(a.date || '')
  })
  return tab.value === 'jornada' ? events.slice(0,4) : events.filter(event => eventFilter.value === 'all' || event.key.startsWith(eventFilter.value))
})
function goToEvent(event) {
  if (event.doc) return openDoc(event.doc)
  navigate(event.fase ? 'jornada' : 'operacao', event.fase)
}
function openDoc(doc) {
  const url = safeLink(doc.url_externa)
  if (url) window.open(url, '_blank', 'noopener,noreferrer')
  else editor.value.open(doc)
}

async function load() {
  const currentRequest = ++request
  loading.value = true
  errors.value = []
  async function read(name, target, promise) {
    try {
      const { data } = await promise
      if (currentRequest === request) target.value = target === documents ? [...data].sort(byPriority) : data
    } catch {
      if (currentRequest === request) errors.value.push(name)
    }
  }
  await Promise.all([
    read('cadastro',client,api.getClient(slug)),
    read('documentos',documents,api.getDocuments(slug)),
    read('tarefas',tasks,api.getTasks(slug)),
    read('marcos',milestones,api.getMilestones(slug)),
    read('interações',interactions,api.getInteractions(slug)),
  ])
  if (currentRequest === request) loading.value = false
}
onMounted(load)
function refresh() {
  load()
  portfolio?.loadClients()
  portfolio?.loadAlerts()
}

let wizardRequest = 0
async function startWizard(milestone = null) {
  if (wizardOpen.value) return
  const id = ++wizardRequest
  try {
    const { data } = await api.getTemplates()
    if (id !== wizardRequest) return
    templates.value = data
    wizardMilestone.value = milestone
    wizardOpen.value = true
    await nextTick()
    if (id === wizardRequest) wizard.value?.start()
  } catch {
    if (id !== wizardRequest) return
    $q.notify({ type:'negative', message:'Não foi possível obter os modelos.' })
  }
}
function newDecision() {
  quickDates.value = datesFromToday()
  task.value = null
  decision.value = { chave:crypto.randomUUID(), descricao:'', titulo:'', responsavel_label:'', prazo:null, fase:phase.value }
  recording.value = true
}
function complete(item) {
  task.value = item
  result.value = ''
  recording.value = true
}
async function save(action) {
  if (saving.value) return
  saving.value = true
  try {
    await action()
    const finished = recording.value && task.value
    changePhase.value = recording.value = false
    refresh()
    $q.notify({ type:'positive', message:finished ? 'Tarefa concluída.' : 'Registro salvo.' })
  } catch (e) {
    $q.notify({ type:'negative', message:apiError(e,'Não foi possível salvar. Tente novamente.') })
  } finally {
    saving.value = false
  }
}
function submitRecord() {
  if (task.value) return save(() => api.updateTask(slug, task.value.id, { concluida:true, resultado:result.value.trim() }))
  const data = { ...decision.value, descricao:decision.value.descricao.trim(), titulo:decision.value.titulo.trim(), prazo:decision.value.prazo || null }
  if (!data.titulo) { data.responsavel_label = ''; data.prazo = null }
  save(() => api.recordDecision(slug, data))
}
</script>

<style scoped>
.journey { overflow-wrap:anywhere; }
.journey h2,.journey h3 { font-weight:750; line-height:1.18; letter-spacing:-.04em; margin:0; }
.journey h2 { font-size:clamp(24px,2vw,33px); }
.journey h3 { font-size:19px; }
.line { display:flex; gap:12px; align-items:center; min-width:0; }
.between { justify-content:space-between; }
header > div, .line > span, .columns > * { min-width:0; }
header .line, .tools { flex-wrap:wrap; }
.tag { font-size:12px; font-weight:700; border-radius:6px; padding:6px 10px; color:var(--kr-green); background:#ddf3eb; }
button { background:none; border:0; font:inherit; color:inherit; font-weight:700; text-align:left; padding:0; min-height:44px; cursor:pointer; }
button:hover { color:var(--kr-wine); }
button:disabled { opacity:.55; cursor:default; }
.primary, .secondary { display:inline-flex; align-items:center; justify-content:center; font-size:13px; gap:8px; border-radius:8px; padding:10px 16px; }
.secondary { background:white; border:1px solid #ccd6db; }
.primary { background:var(--kr-wine); color:white; }
.primary:hover { color:white; background:#73183e; }
nav { display:flex; gap:24px; border-bottom:1px solid var(--kr-line); margin-bottom:20px; }
nav button { color:var(--kr-muted); border-bottom:3px solid transparent; }
nav button[aria-pressed=true] { color:var(--kr-wine); border-color:currentColor; }
small { display:block; font-size:12px; font-weight:500; color:var(--kr-muted); margin-top:3px; }
.columns { display:grid; align-items:start; grid-template-columns:minmax(0,1fr) minmax(265px,31%); gap:24px; }
.feature { min-height:246px; overflow:hidden; display:grid; grid-template-columns:1.22fr 1fr; }
.copy { align-self:center; padding:26px; min-width:0; }
.copy:only-child { grid-column:1/-1; }
.caption { font-size:10.5px; font-weight:750; text-transform:uppercase; letter-spacing:.14em; color:var(--kr-wine); }
.copy h2 { margin-top:11px; }
.copy p, .next p { font-size:14px; line-height:1.65; color:var(--kr-muted); margin:9px 0 0; }
.copy button { margin-top:19px; }
.cover { display:grid; place-items:center; padding:20px; overflow:hidden; background:#e1e9ec; }
.cover img { width:100%; max-height:228px; object-fit:contain; filter:drop-shadow(0 7px 9px #152d4330); transition:transform .2s; }
.cover:hover img { transform:scale(1.03); }
.cover.plain { background:#18374c; color:white; text-align:center; font-size:18px; }
.cover.plain i { color:#f2a4c4; margin-bottom:8px; }
.next { background:#e2f3ed; color:#0c443c; padding:23px; border-radius:13px; }
.next p,.next .caption { color:#205e53; }
.next h3 { margin-top:12px; font-size:21px; }
.next button { margin-top:8px; font-size:13px; text-decoration:underline; text-underline-offset:4px; }
.files section { overflow:hidden; margin-bottom:16px; }
.files .between, .file, .tools { padding:10px 22px; }
.files .between button,.tools button,.timeline .between button { color:var(--kr-wine); font-size:13px; }
.file, .tools { border-top:1px solid #e9edef; }
.file-link { flex:1; }
.file-link i { display:grid; place-items:center; color:#476679; background:#f0f4f6; width:35px; height:38px; border-radius:7px; flex:none; }
.file button:last-child { min-width:44px; text-align:center; }
.file-link span { overflow-wrap:anywhere; }
.tools { padding-block:3px; justify-content:space-between; }
.event { display:block; width:calc(100% - 5px); padding:0 0 0 22px; margin:16px 0 0 5px; position:relative; }
.event::before, .event::after { content:''; position:absolute; }
.event::before { width:7px; height:7px; border-radius:50%; background:#7391a3; top:5px; left:-4px; }
.event::after { width:1px; background:#ccd8dc; top:17px; height:calc(100% - 1px); left:-1px; }
.event:last-child::after { display:none; }
.event strong { display:block; margin:4px 0; font-size:14px; }
.event .detail { white-space:pre-wrap; }
.columns .detail { display:-webkit-box; overflow:hidden; -webkit-line-clamp:3; -webkit-box-orient:vertical; }
@media(max-width:1200px){
  .feature { grid-template-columns:1fr; }
  .cover { grid-row:1; max-height:190px; }
  .cover img { max-height:150px; }
  .columns { gap:18px; }
}
@media(max-width:900px){
  .columns { grid-template-columns:minmax(0,1fr); }
  .feature { grid-template-columns:1.2fr 1fr; }
  .cover { grid-row:auto; max-height:none; }
  .cover img { max-height:200px; }
}
@media(max-width:650px){
  nav { gap:12px; margin-bottom:14px; font-size:13px; flex-wrap:wrap; }
  .feature { grid-template-columns:minmax(0,1fr); }
  .cover { grid-row:1; padding:13px; }
  .cover img { max-height:140px; }
  .copy { padding:19px; }
  .actions { gap:7px; }
  .actions button { font-size:12px; padding:10px; }
  .files .between,.file,.tools { padding:8px 14px; }
  .files h3 { font-size:16px; }
  .file-link i { display:none; }
  .files .between button { flex:none; }
}
@media(max-width:365px){
  nav { font-size:12px; gap:7px; }
}
.content,.feature,.task-fields { animation:kr-reveal .32s both; }
nav button { display:inline-flex; gap:7px; align-items:center; transition:color .2s,border-color .25s; }
nav button i { font-size:18px; }
.cover { background:radial-gradient(ellipse at 20% 12%,#ebf1f8,transparent),linear-gradient(135deg,#e7f0f5,#cadbe3); }
.cover img { transform:perspective(720px) rotateY(var(--tilt-y,0deg)) rotateX(var(--tilt-x,0deg)); transition:transform .28s ease-out; }
.cover:hover img { transform:perspective(720px) rotateY(var(--tilt-y,0deg)) rotateX(var(--tilt-x,0deg)) scale(1.045); }
.next { background:linear-gradient(140deg,#e2f7ee,#d5f0ec); border:1px solid #c8e8df; border-radius:17px; }
.next h3 { color:#103d37; }
.next i { margin-right:4px; font-size:17px; }
.task-actions { display:flex; align-items:center; gap:8px; margin-top:13px; }
.task-actions button { background:#ffffffac; text-decoration:none; text-align:center; border:1px solid #b1dace; padding:0 12px; border-radius:10px; margin:0; color:#095b4f; }
.task-actions button:hover { color:white; background:#095b4f; }
.task-actions button:first-child { flex:1; }
.task-actions button:last-child i { margin:0; }
.task-fields { display:grid; grid-template-columns:repeat(auto-fit,minmax(175px,1fr)); gap:12px; }
.shortcuts { display:flex; gap:6px; grid-column:1/-1; flex-wrap:wrap; }
.shortcuts button { padding:0 12px; border:1px solid #d5dfe6; border-radius:10px; font-size:13px; }
.shortcuts button[aria-pressed=true] { color:#93204f; background:#fff0f6; border-color:#cb759b; }
.file:hover, .event:hover { background:#f8fafc; }
.file-link:hover i { color:var(--kr-wine); background:#fae5ef; }
.event { transition:color .18s; }
.event:hover::before { background:var(--kr-wine); transform:scale(1.5); }
.event::before { transition:transform .2s; }
@media(max-width:620px) {
  nav button i { display:none; }
  nav { justify-content:space-between; gap:4px; }
  .task-actions { margin-top:10px; }
  .timeline.kr-surface { padding:14px; }
  .files .between { flex-wrap:wrap; }
}
</style>
