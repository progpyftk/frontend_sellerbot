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
        <button v-for="(label,key) in tabs" :key="key" :aria-pressed="tab === key" @click="navigate(key)">{{ label }}</button>
      </nav>

      <KrivusOperation v-if="tab === 'operacao'" :client="client" :tasks="tasks" :interactions="interactions"
        :milestones="milestones" :documents="documents" @refresh="refresh" @complete="complete"
        @open-document="openDoc" @new-document="m => editor.create(m.fase || phase, m.id)" @wizard="startWizard" />
      <template v-else>
        <div v-if="tab === 'jornada'" class="phases kr-surface">
          <button v-for="(item,index) in phaseOptions" :key="item.value"
            :aria-pressed="phase === item.value" @click="navigate('jornada', item.value)">
            <span class="number">0{{ index + 1 }}</span>
            <span>{{ item.label }}
              <small :class="{current:item.value === client.fase}">{{ phaseSubtitle(item.value) }}</small>
            </span>
          </button>
        </div>

        <div v-if="tab === 'documentos'" class="kr-filters">
          <q-input v-model="search" outlined dense clearable label="Buscar documento" type="search">
            <template #prepend><q-icon name="search" /></template>
          </q-input>
          <button class="secondary" @click="startWizard()">Usar modelo</button>
          <button class="primary" @click="editor.create(phase)">Adicionar documento</button>
        </div>

        <div :class="{ columns: tab === 'jornada' }">
          <template v-if="tab === 'jornada'">
            <section class="feature kr-surface">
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
              <button v-if="featured" class="cover" :class="{ plain: !cover }" @click="openDoc(featured)" aria-label="Abrir documento em destaque">
                <img v-if="cover" :src="cover" alt="" />
                <span v-else><q-icon :name="featured.url_externa ? 'link' : 'description'" size="42px" /><br />{{ phaseName(phase) }}</span>
              </button>
            </section>
            <aside class="next">
              <div class="caption">Próxima ação</div>
              <h3>{{ pending?.titulo || 'Nenhuma ação agendada' }}</h3>
              <template v-if="pending">
                <p>Responsável · {{ pending.responsavel_label || pending.responsavel_nome || 'A definir' }}<br />
                  Prazo · {{ displayDate(pending.prazo) }}</p>
                <button @click="complete(pending)">Concluir tarefa <q-icon name="check" /></button>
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
            <p v-if="!groups.length && !loading">Nenhum documento encontrado.</p>
          </div>

          <section v-if="tab !== 'documentos'" :class="['timeline', { 'kr-surface q-pa-lg': tab === 'historico' }]">
            <div class="line between">
              <h3>Histórico</h3>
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

      <q-dialog v-model="recording" persistent>
        <q-card class="q-pa-lg" style="width: min(540px,96vw)">
          <div class="text-h6">{{ task ? 'Concluir tarefa' : 'Registrar decisão' }}</div>
          <p>{{ client.nome }} · {{ phaseName(task?.fase || phase) }}</p>
          <template v-if="task">
            <p>{{ task.titulo }}</p>
            <q-input v-model="result" type="textarea" autofocus outlined label="Resultado" />
          </template>
          <div v-else class="q-gutter-y-md">
            <q-input v-model="decision.descricao" type="textarea" autofocus autogrow outlined label="O que ficou decidido?" />
            <q-input v-model="decision.titulo" outlined label="Próxima ação (opcional)" maxlength="200" />
            <template v-if="decision.titulo.trim()">
              <q-input v-model="decision.responsavel_label" outlined label="Responsável" maxlength="120" />
              <q-input v-model="decision.prazo" outlined label="Prazo" type="date" stack-label />
            </template>
          </div>
          <q-card-actions align="right" class="q-mt-md">
            <q-btn flat no-caps label="Cancelar" v-close-popup :disable="saving" />
            <q-btn unelevated no-caps color="primary" :label="task ? 'Concluir' : 'Registrar decisão'"
              :disable="task ? !result.trim() : !decision.descricao.trim()" :loading="saving" @click="submitRecord" />
          </q-card-actions>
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
import { phaseOptions, phaseName, safeLink, apiError, displayDate } from './journey'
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
function phaseSubtitle(value) {
  if (value === client.value.fase) return 'Etapa atual'
  const count = documents.value.filter(d => d.fase === value && !d.arquivado).length
  return count ? count + (count === 1 ? ' documento' : ' documentos') : 'Sem documentos'
}

const pending = computed(() => client.value?.proxima_tarefa || tasks.value.find(t => !t.concluida))
function byPriority(a, b) {
  return Number(!!a.arquivado) - Number(!!b.arquivado) || Number(!!b.destaque) - Number(!!a.destaque)
}
const current = computed(() => documents.value.filter(d => d.fase === phase.value && !d.arquivado))
const featured = computed(() => current.value.find(d => d.destaque) || current.value.find(d => d.status === 'finalizado') || current.value[0])
const cover = computed(() => /^data:image\/(jpeg|png|webp);base64,/.test(featured.value?.capa) ? featured.value.capa : null)
const normalize = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const groups = computed(() => {
  if (tab.value === 'jornada') return [{ value:phase.value, items:current.value }]
  const needle = normalize(search.value || '')
  return [...phaseOptions, { value:'', label:'A classificar' }].map(group => ({
    ...group,
    items: documents.value.filter(d => (d.fase || '') === group.value &&
      normalize([d.titulo, d.tipo, group.label, d.resumo].join(' ')).includes(needle)),
  })).filter(group => group.items.length)
})
const history = computed(() => {
  const events = [
    ...milestones.value.map(m => ({ key:'m'+m.id, date:m.data, title:m.titulo, text:m.descricao, fase:m.fase })),
    ...interactions.value.map(i => ({ key:'i'+i.id, date:i.data, title:i.tarefa_id ? 'Decisão' : ({ reuniao:'Reunião', ligacao:'Ligação', nota:'Nota', decisao:'Decisão' }[i.tipo] || i.tipo), text:i.descricao, fase:i.fase })),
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
  return tab.value === 'jornada' ? events.slice(0,4) : events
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

async function startWizard(milestone = null) {
  try {
    templates.value = (await api.getTemplates()).data
    wizardMilestone.value = milestone
    wizardOpen.value = true
    await nextTick()
    wizard.value?.start()
  } catch {
    $q.notify({ type:'negative', message:'Não foi possível obter os modelos.' })
  }
}
function newDecision() {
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
    changePhase.value = recording.value = false
    refresh()
    $q.notify({ type:'positive', message:'Registro salvo.' })
  } catch (e) {
    $q.notify({ type:'negative', message:apiError(e,'Não foi possível salvar. Tente novamente.') })
  } finally {
    saving.value = false
  }
}
function submitRecord() {
  if (task.value) return save(() => api.updateTask(slug, task.value.id, { concluida:true, resultado:result.value.trim() }))
  const data = { ...decision.value, titulo:decision.value.titulo.trim(), prazo:decision.value.prazo || null }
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
.phases { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); margin-bottom:26px; overflow:hidden; }
.phases button { display:flex; gap:12px; align-items:center; padding:20px 14px; border-right:1px solid var(--kr-line); }
.phases button:focus-visible { outline-offset:-4px!important; }
.phases button:last-child { border:0; }
.phases button:hover { background:#f8eef2; }
.phases button[aria-pressed=true] { background:#fff7fa; box-shadow:inset 0 -3px var(--kr-wine); }
.number { display:grid; place-items:center; flex:none; width:31px; height:31px; background:#eef2f5; color:#465b6b; border-radius:50%; font-size:12px; }
[aria-pressed=true] .number { background:var(--kr-wine); color:white; }
small { display:block; font-size:12px; font-weight:500; color:var(--kr-muted); margin-top:3px; }
.current { color:var(--kr-green); font-weight:800; }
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
  .phases button { flex-direction:column; align-items:flex-start; padding:14px; }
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
  .phases { grid-template-columns:repeat(2,minmax(0,1fr)); margin-bottom:15px; }
  .phases button { flex-direction:row; align-items:center; gap:7px; padding:13px 8px; font-size:12px; border-bottom:1px solid var(--kr-line); }
  .phases small { font-size:10.5px; }
  .number { width:23px; height:23px; font-size:10px; }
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
  .number { display:none; }
  nav { font-size:12px; gap:7px; }
}
</style>
