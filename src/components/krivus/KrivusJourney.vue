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
            <span class="tag" :class="client.situacao">{{ client.situacao_label }}</span>
            <span v-if="phaseName(client.fase) !== client.situacao_label" class="phase-tag" :title="'Etapa atual de ' + client.nome"><q-icon name="flag" /> {{ phaseName(client.fase) }}</span>
            <span v-if="client.status === 'pausado'">Pausado</span>
          </div>
          <p>{{ client.projeto || 'Projeto a definir' }}<span v-if="client.aguardando_cliente"> · Aguardando cliente</span></p>
        </div>
        <div class="line actions">
          <button class="secondary" :disabled="loading || errors.includes('documentos')" @click="deliveries.open()">
            Ver como cliente <q-icon name="open_in_full" />
          </button>
          <button class="primary" @click="newDecision"><q-icon name="add" /> Registrar decisão</button>
        </div>
      </header>

      <nav aria-label="Seções da ficha">
        <button v-for="(label,key) in visibleTabs" :key="key" :aria-pressed="tab === key"
          @click="key === 'documentos' ? openFolder('all') : navigate(key)">
          <q-icon :name="tabIcons[key]" />{{ label }}
        </button>
        <button v-if="compact" :aria-pressed="!visibleTabs[tab]" aria-haspopup="true" aria-label="Mais seções da ficha">
          {{ visibleTabs[tab] ? 'Mais' : tabs[tab] }} <q-icon class="arrow" name="expand_more" />
          <q-menu auto-close anchor="bottom right" self="top right">
            <q-list>
              <q-item v-for="key in otherTabs" :key="key" clickable :active="tab === key" @click="navigate(key)">
                <q-item-section avatar><q-icon :name="tabIcons[key]" /></q-item-section>
                <q-item-section>{{ tabs[key] }}</q-item-section>
              </q-item>
            </q-list>
          </q-menu>
        </button>
      </nav>

      <KrivusOperation v-if="tab === 'operacao'" :client="client" :tasks="tasks" :interactions="interactions"
        :milestones="milestones" :documents="documents" @refresh="refresh" @complete="complete"
        @open-document="openDoc" @new-document="m => editor.create(m.fase || phase, m.id)" @wizard="startWizard" />
      <KrivusRegistration v-else-if="tab === 'cadastro'" :client="client" @refresh="refresh" />
      <KrivusContract v-else-if="tab === 'contrato'" :client="client" @refresh="refresh" @open-document="openById" />
      <KrivusAccesses v-else-if="tab === 'acessos'" :key="client.slug" :client="client" />
      <KrivusTraining v-else-if="tab === 'treinamento'" :client="client" :documents="documents" @refresh="refresh"
        @open-document="openById" @release="id => deliveries.open(documents.find(d => d.id === id))" />
      <template v-else>
        <KrivusStageFolders v-if="tab === 'documentos' && !errors.includes('documentos')" :client="client"
          :documents="documents" :selected="docPhase" @select="openFolder" />
        <div v-if="tab === 'documentos'" class="kr-filters">
          <q-input v-model="search" outlined dense clearable label="Buscar documento" type="search">
            <template #prepend><q-icon name="search" /></template>
          </q-input>
          <q-select v-model="docFilter" :options="docOptions" label="Mostrar" outlined dense emit-value map-options />
          <button class="secondary" @click="startWizard()">Usar modelo</button>
          <button class="primary" @click="editor.create(creationPhase)"><q-icon name="add" /> Adicionar documento</button>
        </div>

        <div :key="tab" class="content" :class="{ columns: tab === 'jornada' }">
          <template v-if="tab === 'jornada'">
            <div class="stages">
              <KrivusRoadmap :active="phase" :client="client" :items="documents" @select="value => navigate('jornada',value)" />
              <div class="stage-bar" aria-live="polite">
                <div>
                  <strong>{{ phaseName(phase) }}</strong>
                  <small v-if="phase === client.fase">Etapa atual de {{ client.nome }}</small>
                  <small v-else>Em consulta · Etapa atual: {{ phaseName(client.fase) }}</small>
                </div>
                <button v-if="phase !== client.fase && client.situacao !== 'encerrado'" class="secondary"
                  :disabled="loading || saving" @click="changePhase = true">Definir como atual</button>
                <button v-if="unassigned" class="unassigned" @click="openFolder('')">{{ unassigned }} a classificar</button>
                <button class="secondary" @click="startWizard()">Usar modelo</button>
                <button class="primary" @click="editor.create(phase)"><q-icon name="add" /> Adicionar documento</button>
              </div>
            </div>

            <aside class="next" :class="{ late:pending?.prazo && pending.prazo < today, today:pending?.prazo === today }">
              <div class="caption"><q-icon name="task_alt" size="18px" /> Próxima ação</div>
              <small v-if="pending?.fase && pending.fase !== phase" class="origin">Da etapa {{ phaseName(pending.fase) }}</small>
              <h3>{{ pending?.titulo || 'Nenhuma ação agendada' }}</h3>
              <template v-if="pending">
                <div class="task-meta">
                  <button @click="schedule(pending)"><q-icon name="person_outline" />{{ pending.responsavel_label || pending.responsavel_nome || 'Atribuir responsável' }}</button>
                  <b><q-icon name="event" />{{ dueLabel(pending.prazo) }}</b>
                </div>
                <div class="task-actions">
                  <button @click="complete(pending)"><q-icon name="check" /> Concluir tarefa</button>
                  <button aria-label="Editar tarefa" @click="schedule(pending)"><q-icon name="edit" size="19px" /><q-tooltip>Editar tarefa</q-tooltip></button>
                </div>
              </template>
              <button v-else-if="client.situacao !== 'encerrado'" @click="schedule({ titulo:'', fase: phase })"><q-icon name="add" /> Criar tarefa</button>
            </aside>
            <section v-if="!errors.includes('documentos')" :key="phase" class="feature kr-surface" aria-label="Documentos em foco"
              @keydown.left.prevent="browse(-1)" @keydown.right.prevent="browse(1)">
              <div class="copy">
                <div v-if="current.length > 1" class="browse">
                  <button aria-label="Documento anterior" @click="browse(-1)"><q-icon name="west" /></button>
                  <span>{{ position + 1 }} / {{ current.length }}</span>
                  <button aria-label="Próximo documento" @click="browse(1)"><q-icon name="east" /></button>
                </div>
                <div class="page" :key="featured?.id" aria-live="polite">
                <div class="caption edition">{{ phaseName(phase) }}<template v-if="featured"> · v{{ featured.versao }} · {{ featured.status }}</template></div>
                <h2>{{ featured?.titulo || (loading ? 'Carregando…' : 'Sem documento nesta etapa') }}</h2>
                <p v-if="featured?.resumo">{{ featured.resumo }}</p>
                <p v-else-if="!featured">{{ phaseHelp[phase] }}</p>
                <small v-if="featured" class="access" :class="{ shared:featured.entrega }"><q-icon :name="featured.entrega ? 'visibility' : 'lock_outline'" /> {{ featured.entrega ? 'Liberado ao cliente' : 'Só a equipe vê' }}</small>
                </div>
                <div v-if="featured" class="feature-choices">
                <button class="primary" @click="openDoc(featured)">
                  {{ featured.url_externa ? 'Abrir original' : 'Abrir documento' }} <q-icon name="north_east" />
                </button>
                <button v-if="!featured.entrega && canRelease(featured)" class="review" :disabled="loading || errors.includes('documentos')" @click="deliveries.open(featured)">Revisar para liberar</button>
                </div>
                <button v-else-if="!loading && !errors.includes('documentos')" class="secondary" @click="openFolder(phase)">Abrir pasta</button>
              </div>
              <button v-if="featured" class="cover" @pointermove="tilt" @pointerleave="resetTilt" :class="{ plain: !cover }" @click="openDoc(featured)" :aria-label="'Abrir ' + featured.titulo">
                <img v-if="cover" :key="featured.id" :src="cover" alt="" />
                <span v-else class="paper" :key="featured.id">
                  <q-icon :name="featured.url_externa ? 'link' : 'description'" size="30px" />
                  <b>{{ phaseName(phase) }}</b>
                  <span></span><span></span><span></span>
                  <em>v{{ featured.versao }}</em>
                </span>
              </button>
            </section>

          </template>

          <template v-if="tab !== 'historico' && !errors.includes('documentos')">
            <KrivusStageFiles v-if="groups.length" :groups="groups" :documents="documents" :client="client"
              :journey="tab === 'jornada'" :featured="tab === 'jornada' ? featured?.id : undefined"
              @open="openDoc" @manage="doc => editor.open(doc)" @moved="documentSaved" @folder="openFolder"
              @stage="value => navigate('jornada', value)" />
            <div v-else-if="!loading" class="kr-surface q-pa-lg text-center">
              <h3>{{ docPhase === 'all' ? 'Acervo' : phaseName(docPhase) }}</h3>
              <p class="q-mt-md">{{ search || docFilter !== 'all' ? 'Nenhum documento corresponde aos filtros.' : 'Nenhum documento nesta pasta.' }}</p>
              <button v-if="search || docFilter !== 'all'" class="secondary" @click="openFolder(docPhase)">Limpar filtros</button>
              <button v-else-if="docPhase && docPhase !== 'all'" class="secondary" @click="editor.create(docPhase)">Adicionar em {{ phaseName(docPhase) }}</button>
            </div>
          </template>

          <section v-if="tab !== 'documentos'" :class="['timeline', { 'kr-surface q-pa-lg': tab === 'historico' }]">
            <div class="line between">
              <h3>{{ tab === 'jornada' ? 'Histórico da etapa' : 'Histórico' }}</h3>
              <q-select v-if="tab === 'historico'" v-model="eventFilter" dense outlined label="Mostrar"
                :options="eventOptions" emit-value map-options style="width: min(190px, 56%)" />
              <button v-if="tab === 'jornada'" @click="navigate('historico')">Ver tudo</button>
            </div>
            <p v-if="!history.length && !loading">Nenhum registro {{ tab === 'jornada' ? 'nesta etapa' : 'neste filtro' }}.</p>
            <button v-for="event in history" :key="event.key" class="event" @click="goToEvent(event)">
              <small>{{ displayDate(event.date) }} · {{ phaseName(event.fase) }}</small>
              <strong>{{ event.title }}</strong>
              <small class="detail">{{ event.text }}</small>
            </button>
          </section>
        </div>
      </template>

      <KrivusDocumentDialog ref="editor" :documents="documents" :client="client" @refresh="documentSaved" />
      <KrivusDeliveries ref="deliveries" :client="client" :documents="documents" @refresh="refresh" />
      <KrivusDocWizard ref="wizard" :documents="errors.includes('documentos') ? undefined : documents" v-model="wizardOpen" :client="client" :templates="templates"
        :fase="wizardMilestone?.fase || (tab === 'documentos' && (!docPhase || docPhase === 'all') ? null : creationPhase)" :milestone-id="wizardMilestone?.id" @created="wizardSaved" @client-updated="updated => client = updated" />

      <q-dialog v-model="changePhase" :persistent="saving">
        <q-card class="q-pa-lg" style="width: min(460px,96vw)">
          <strong>Definir {{ phaseName(phase) }} como etapa atual?</strong>
          <p class="q-mt-sm">A ficha de {{ client.nome }} abrirá em {{ phaseName(phase) }}. A situação na carteira pode mudar. O estágio comercial e as cobranças permanecem iguais.</p>
          <q-card-actions align="right">
            <q-btn flat no-caps label="Cancelar" v-close-popup :disable="saving" />
            <q-btn unelevated no-caps color="primary" label="Confirmar" :loading="saving"
              @click="save(() => api.updateClient(slug, { fase: phase }))" />
          </q-card-actions>
        </q-card>
      </q-dialog>

      <KrivusTaskDialog ref="scheduler" :slug="slug" :client-name="client.nome" @saved="refresh" />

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
import { ref, computed, watch, onMounted, nextTick, defineAsyncComponent, inject } from 'vue'
import { useQuasar } from 'quasar'
import { useRoute, useRouter } from 'vue-router'
import api from 'src/services/KrivusService'
import { phaseOptions, phaseName, safeLink, canRelease, apiError, datesFromToday, dueLabel, displayDate } from './journey'
import KrivusStageFiles from './KrivusStageFiles.vue'
import KrivusStageFolders from './KrivusStageFolders.vue'
import KrivusRoadmap from './KrivusRoadmap.vue'
import KrivusTaskDialog from './KrivusTaskDialog.vue'
import KrivusDocWizard from './KrivusDocWizard.vue'
import KrivusDocumentDialog from './KrivusDocumentDialog.vue'
import KrivusDeliveries from './KrivusDeliveries.vue'

const KrivusOperation = defineAsyncComponent(() => import('./KrivusOperation.vue'))
const KrivusRegistration = defineAsyncComponent(() => import('./KrivusRegistration.vue'))
const KrivusContract = defineAsyncComponent(() => import('./KrivusContract.vue'))
const KrivusAccesses = defineAsyncComponent(() => import('./KrivusAccesses.vue'))
const KrivusTraining = defineAsyncComponent(() => import('./KrivusTraining.vue'))
const { slug } = defineProps({ slug: { type: String, required: true } })
const $q = useQuasar()
const route = useRoute()
const router = useRouter()
const portfolio = inject('krivus-portfolio', null)
const tabs = { jornada:'Jornada', cadastro:'Cadastro', documentos:'Documentos', contrato:'Contrato', treinamento:'Treinamento', acessos:'Acessos', historico:'Histórico', operacao:'Operação' }
const tabIcons = { jornada:'route', cadastro:'badge', documentos:'folder_open', contrato:'assignment', treinamento:'school', acessos:'vpn_key', historico:'history', operacao:'tune' }
const compact = computed(() => $q.screen.width < 930 || ($q.screen.gt.sm && $q.screen.width < 1240))
const mainTabs = { jornada: tabs.jornada, documentos: tabs.documentos }
const visibleTabs = computed(() => compact.value ? mainTabs : tabs)
const otherTabs = Object.keys(tabs).filter(key => !mainTabs[key])
const docPhase = computed(() => {
  if (route.query.fase === 'pendentes') return ''
  return phaseOptions.find(p => p.value === route.query.fase)?.value || 'all'
})
const phaseFilters = [...phaseOptions, { value:'', label:'A classificar' }]
const docFilter = ref('all')
const docOptions = [
  { value:'all', label:'Todos os documentos' }, { value:'current', label:'Em uso' },
  { value:'draft', label:'Rascunhos' }, { value:'public', label:'Liberados' }, { value:'archive', label:'Arquivados' },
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
const creationPhase = computed(() => tab.value === 'documentos' && docPhase.value && docPhase.value !== 'all'
  ? docPhase.value : phase.value)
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
  return router.replace({ path: route.path, query: { aba, fase: fase === 'all' ? undefined : fase } })
}
const today = datesFromToday()[0].value
const pending = computed(() => client.value?.proxima_tarefa || tasks.value.find(t => !t.concluida))
function byPriority(a, b) {
  return Number(!!a.arquivado) - Number(!!b.arquivado) || Number(!!b.destaque) - Number(!!a.destaque)
}
const unassigned = computed(() => documents.value.filter(d => !d.fase).length)
function openFolder(value) {
  search.value = ''
  docFilter.value = 'all'
  navigate('documentos', value === '' ? 'pendentes' : value)
}
const current = computed(() => documents.value.filter(d => d.fase === phase.value && !d.arquivado))
const selectedId = ref(null)
watch(phase, () => { selectedId.value = null })
const featured = computed(() => current.value.find(d => d.id === selectedId.value) ||
  current.value.find(d => d.destaque) || current.value.find(d => d.status === 'finalizado') || current.value[0])
const position = computed(() => current.value.indexOf(featured.value))
function browse(offset) {
  const n = current.value.length
  if (n > 1) selectedId.value = current.value[(position.value + offset + n) % n].id
}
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
  if (tab.value === 'jornada') return [{ value:phase.value, label:phaseName(phase.value), items:current.value }]
  const needle = normalize(search.value || '').trim()
  return phaseFilters.filter(group => docPhase.value === 'all' || docPhase.value === group.value).map(group => ({
    ...group,
    items: documents.value.filter(d => includeDoc(d) && (d.fase || '') === group.value &&
      normalize([d.titulo, d.tipo, group.label, d.resumo, d.documento_origem_titulo].join(' ')).includes(needle)),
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
    return (b.date || '').localeCompare(a.date || '')
  })
  return tab.value === 'jornada' ? events.filter(event => event.fase === phase.value).slice(0,4) : events.filter(event => eventFilter.value === 'all' || event.key.startsWith(eventFilter.value))
})
function goToEvent(event) {
  if (event.doc) return openDoc(event.doc)
  $q.dialog({ title:event.title, message:[displayDate(event.date), phaseName(event.fase), event.text].filter(Boolean).join(' · '),
    ok:{ label:'Fechar', flat:true, noCaps:true } })
}
function openDoc(doc) {
  const url = safeLink(doc.url_externa)
  if (url) window.open(url, '_blank', 'noopener,noreferrer')
  else editor.value.open(doc)
}

function openById(id) {
  const doc = documents.value.find(d => d.id === id)
  if (doc) openDoc(doc)
  else $q.notify({ type:'warning', message:'Atualize a ficha para abrir este documento.' })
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
  if (currentRequest !== request) return
  loading.value = false
  if (route.params.slug === slug && route.query.recibo && client.value && !errors.value.includes('documentos')) {
    const receipt = documents.value.find(doc => String(doc.id) === route.query.recibo)
    await router.replace({ query:{ ...route.query, recibo:undefined } })
    await nextTick()
    if (receipt && route.params.slug === slug) editor.value?.open(receipt)
  }
}
onMounted(load)
// Mudar a rota fecha os diálogos do Quasar. Só abra a pasta após a revisão do modelo.
let pendingDocument = null
function wizardSaved(doc) {
  pendingDocument = doc
  refresh()
}
watch(wizardOpen, open => {
  if (open || !pendingDocument) return
  if (route.params.slug === slug) showDocument(pendingDocument)
  pendingDocument = null
})
function documentSaved(doc) {
  showDocument(doc)
  refresh()
}
function showDocument(doc) {
  if (tab.value === 'documentos' && doc?.fase) {
    if (docPhase.value !== 'all' && docPhase.value !== doc.fase) openFolder(doc.fase)
    if (!includeDoc(doc)) docFilter.value = 'all'
    search.value = ''
  }
  if (doc?.fase && !doc.arquivado && tab.value === 'jornada') {
    if (doc.fase !== phase.value) navigate('jornada', doc.fase).then(() => { selectedId.value = doc.id })
    else selectedId.value = doc.id
  }
}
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
    const { data } = await action()
    const changed = changePhase.value
    if (changed) client.value = data
    const finished = recording.value && task.value
    changePhase.value = recording.value = false
    refresh()
    $q.notify({ type:'positive', message:changed ? 'Etapa atual salva em ' + phaseName(data.fase) + '.' : finished ? 'Tarefa concluída.' : 'Registro salvo.' })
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
header .line { flex-wrap:wrap; }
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
.copy > button { margin-top:16px; }
.cover { display:grid; place-items:center; padding:20px; overflow:hidden; background:#e1e9ec; }
.cover img { width:100%; max-height:228px; object-fit:contain; filter:drop-shadow(0 7px 9px #152d4330); transition:transform .2s; }
.cover:hover img { transform:scale(1.03); }
.cover.plain { background:#18374c; color:white; text-align:center; font-size:18px; }
.cover.plain i { color:#f2a4c4; margin-bottom:8px; }
.next { background:white; color:var(--kr-ink); padding:23px; border-radius:13px; }
.next .caption { color:var(--kr-muted); }
.next h3 { margin-top:12px; font-size:21px; }
.next button { margin-top:8px; font-size:13px; text-decoration:underline; text-underline-offset:4px; }
.timeline .between button { color:var(--kr-wine); font-size:13px; }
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
.next { border:1px solid var(--kr-line); border-radius:17px; }
.next h3 { color:var(--kr-ink); }
.next i { margin-right:4px; font-size:17px; }
.task-actions { display:flex; align-items:center; gap:8px; margin-top:13px; }
.task-actions button { background:#ecfaf6; text-decoration:none; text-align:center; border:1px solid #b1dace; padding:0 12px; border-radius:10px; margin:0; color:#095b4f; }
.task-actions button:hover { color:white; background:#095b4f; }
.task-actions button:first-child { flex:1; }
.task-actions button:last-child i { margin:0; }
.task-fields { display:grid; grid-template-columns:repeat(auto-fit,minmax(175px,1fr)); gap:12px; }
.shortcuts { display:flex; gap:6px; grid-column:1/-1; flex-wrap:wrap; }
.shortcuts button { padding:0 12px; border:1px solid #d5dfe6; border-radius:10px; font-size:13px; }
.shortcuts button[aria-pressed=true] { color:#93204f; background:#fff0f6; border-color:#cb759b; }
.event:hover { background:#f8fafc; }
.event { transition:color .18s; }
.event:hover::before { background:var(--kr-wine); transform:scale(1.5); }
.event::before { transition:transform .2s; }
@media(max-width:620px) {
  nav button i:not(.arrow) { display:none; }
  nav button .arrow { margin-left:-5px; }
  nav { justify-content:space-between; gap:4px; }
  .task-actions { margin-top:10px; }
  .timeline.kr-surface { padding:14px; }
}
.tag.prospeccao { color:#265487; background:#deecfa; }
.tag.proposta { color:#8b2652; background:#fbe5ef; }
.tag.assinatura { color:#80540a; background:#fff0ce; }
.tag.encerrado { color:#495c70; background:#e3eaf0; }
.browse { display:inline-flex; align-items:center; margin:-9px 0 13px -4px; gap:5px; color:var(--kr-muted); }
.browse button { display:grid; place-items:center; width:40px; min-height:40px; border:1px solid var(--kr-line); border-radius:50%; transition:color .2s,background .2s; }
.browse button:hover { background:var(--kr-wine); color:white; }
.browse span { min-width:55px; text-align:center; font-weight:700; font-variant-numeric:tabular-nums; }
.page,.paper,.cover img { animation:kr-reveal .28s both; }
.access { margin-top:13px; display:inline-flex; gap:6px; align-items:center; font-weight:780; background:#e8eff6; padding:6px 10px; font-size:13px; border-radius:8px; color:#1d405a; }
.access.shared { background:#dcf6ed; }
.edition { color:var(--kr-muted); font-size:11px; letter-spacing:.075em; }
.feature-choices { display:flex; gap:4px 12px; align-items:center; flex-wrap:wrap; margin-top:14px; }
.review { color:var(--kr-wine); font-size:13px; }
.review:hover { text-decoration:underline; }
.stages { grid-column:1/-1; margin-bottom:0; }
.stages :deep(.road) { margin:0; border-radius:18px 18px 0 0; }
.stage-bar { display:flex; align-items:center; gap:10px; flex-wrap:wrap; background:white; padding:14px 20px; border:1px solid var(--kr-line); border-radius:0 0 18px 18px; }
.stage-bar > div { margin-right:auto; }
.stage-bar strong { font-size:18px; font-weight:780; }
.stage-bar small { font-size:13px; }
.stage-bar .unassigned { color:#85560d; background:#fff5de; padding:0 12px; border-radius:10px; font-size:13px; }
.phase-tag { font-size:13px; font-weight:700; color:var(--kr-muted); }
@media(max-width:760px) {
  .stage-bar { padding:12px; gap:8px; }
  .stage-bar > div { width:100%; }
  .stage-bar button { flex:auto; padding-inline:10px; }
  .kr-filters button { flex:auto; padding-inline:8px; }
}
.task-meta { display:flex; flex-wrap:wrap; align-items:center; gap:0 12px; margin-top:5px; }
.task-meta button { margin:0; color:inherit; text-decoration-style:dotted; }
.task-meta b { font-size:13px; }
.next.today { background:#fff8e6; border-color:#f0dfb4; }
.next.today .caption,.next.today b { color:#835011; }
.next.today .task-actions button { background:white; color:#704809; border-color:#e8cf9c; }
.next.today .task-actions button:hover { background:#714d13; color:white; }
@media(min-width:901px) {
  .next { grid-column:2; grid-row:2; }
  .feature { grid-column:1; grid-row:2; }
}
@media(max-width:900px) {
  .next { grid-row:auto; }
  .task-meta { justify-content:space-between; }
  .task-actions { margin-top:4px; }
  .next h3 { font-size:18px; margin-top:7px; }
}
.access i { font-size:16px; }
.shared { color:var(--kr-green); }
.origin { color:inherit; margin-top:8px; }
.next.late { border-color:#f4cecd; background:#fff0eb; }
.next.late :is(.caption,h3,p) { color:#8e3340; }
.next.late button { border-color:#eac3c5; color:#842439; }
.next.late button:hover { background:#842439; color:white; }
.cover.plain { background:radial-gradient(ellipse at bottom left,#acced0,transparent 80%),linear-gradient(140deg,#edf5fa,#cddae9); }
.paper { position:relative; isolation:isolate; display:flex; align-items:start; flex-direction:column; width:min(162px,90%); aspect-ratio:.8; padding:15px; border-radius:4px 11px 4px 4px; color:#f7feff; text-align:left; font-size:14px; box-shadow:0 15px 18px -10px #24395280,5px 3px 0 #effafe; background:radial-gradient(ellipse at 100% 110%,#156a6c,transparent 70%),#112b40; rotate:5deg; transition:rotate .3s; }
.cover:hover .paper { rotate:0deg; }
.paper b { margin-bottom:14px; }
.paper span { height:2px; margin-bottom:6px; width:80%; background:#ffffff42; }
.paper span:last-of-type { width:48%; }
.paper em { margin-top:auto; font:inherit; color:#84dfce; }
@media(max-width:1200px) and (min-width:901px), (max-width:650px) {
  .cover.plain { display:none; }
  .copy { grid-column:1/-1; }
}
@media(max-width:650px) {
  .journey .actions { display:grid; width:100%; grid-template-columns:1fr 1fr; }
  .actions button { padding:8px 4px; font-size:12px; gap:3px; }
  .columns { gap:12px; }
  .browse button { min-height:44px; width:44px; }
  .browse { margin:0 0 9px; }
  .next { padding:17px; }
  nav { display:grid; grid-template-columns:auto auto auto; }
  nav button { justify-content:center; }
}
@media(max-width:360px) {
  .actions i { display:none; }
  nav { grid-template-columns:auto auto auto; }
}
@media(prefers-reduced-motion:reduce) {
  .cover:hover img,.cover:hover .paper { transform:none; rotate:0deg; }
}
</style>
