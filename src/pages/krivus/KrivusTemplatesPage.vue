<template>
  <q-page>
    <main class="kr-wrap">
      <header class="kr-heading">
        <div><h1>Modelos</h1><p>Escolha um modelo para criar um documento privado para o cliente.</p></div>
        <q-btn unelevated no-caps color="primary" label="Novo modelo" icon="add" @click="openEditor()" />
      </header>
      <div class="kr-filters">
        <q-input v-model="search" outlined dense clearable label="Buscar modelo" type="search">
          <template #prepend><q-icon name="search" /></template>
        </q-input>
        <q-select v-model="purpose" :options="tipoOptions" emit-value map-options label="Finalidade" outlined dense clearable />
        <q-btn v-if="hasFilters" flat no-caps icon="filter_alt_off" label="Limpar filtros" @click="clearFilters" />
        <span v-if="!failed && !loading" role="status" class="result-count">
          {{ filtered.length }} {{ filtered.length === 1 ? 'modelo' : 'modelos' }}
        </span>
      </div>
      <div v-if="loading" class="templates-grid" role="status" aria-label="Carregando modelos">
        <q-skeleton v-for="i in 3" :key="i" height="255px" />
      </div>
      <SbEmptyState v-else-if="failed" variant="error" title="Não foi possível abrir os modelos">
        <template #action><q-btn flat no-caps color="primary" label="Tentar novamente" @click="load" /></template>
      </SbEmptyState>
      <SbEmptyState v-else-if="!filtered.length" :title="templates.length ? 'Nenhum modelo encontrado' : 'Nenhum modelo criado'"
        :message="templates.length ? 'Tente outro nome ou remova os filtros.' : 'Crie um modelo para reutilizar textos e preencher dados do cliente.'">
        <template v-if="!templates.length" #action>
          <q-btn flat no-caps color="primary" label="Criar primeiro modelo" @click="openEditor()" />
        </template>
      </SbEmptyState>
      <div v-else class="templates-grid">
        <article v-for="(t, index) in filtered" :key="t.id" class="kr-surface" :data-kind="t.tipo" :style="{ '--order': Math.min(index, 7) }">
          <div class="cover">
            <div class="letter" aria-hidden="true"><q-icon :name="docIcon(t.tipo)" size="24px" /></div>
            <small>{{ tipoLabel(t.tipo) }}</small>
            <h2>{{ t.nome }}</h2>
          </div>
          <div class="info">
            <div class="meta">Versão {{ t.versao }} <span v-if="t.updated_at">· Atualizado em {{ formatDate(t.updated_at) }}</span></div>
            <details v-if="t.variables?.length">
              <summary>
                {{ t.variables.length }} {{ t.variables.length === 1 ? 'campo' : 'campos' }} do modelo
                <q-icon name="expand_more" size="20px" />
              </summary>
              <ul><li v-for="field in t.variables" :key="field">{{ VARIABLE_CATALOG[field]?.label || prettifyVariable(field) }}</li></ul>
            </details>
            <p v-else>Texto fixo, sem campos para preencher.</p>
          </div>
          <footer>
            <q-btn flat no-caps icon="edit" label="Editar" :aria-label="'Editar ' + t.nome" @click="openEditor(t)" />
            <q-btn unelevated no-caps color="primary" label="Usar modelo" :aria-label="'Usar modelo ' + t.nome" @click="choose(t)" />
          </footer>
        </article>
      </div>
    </main>

    <q-dialog v-model="choosing" aria-label="Preparar documento">
      <q-card class="kr-dialog chooser q-pa-lg">
        <small>Usar modelo</small>
        <h2>{{ activeTemplate.nome }}</h2>
        <div v-if="clientsFailed" role="alert">
          Não foi possível carregar os clientes.
          <q-btn flat no-caps label="Tentar novamente" @click="loadClients" />
        </div>
        <p v-else-if="!clientsLoading && !clients.length">
          Cadastre um cliente na <router-link to="/krivus">carteira</router-link> para usar este modelo.
        </p>
        <template v-else>
          <q-select v-model="client" :options="matchingClients" option-label="nome" option-value="id" clearable
            use-input input-debounce="0" :loading="clientsLoading" @filter="filterClients" label="Cliente" outlined>
            <template #no-option><q-item><q-item-section>Nenhum cliente encontrado.</q-item-section></q-item></template>
          </q-select>
          <q-select v-model="phase" emit-value map-options :options="phaseOptions" label="Etapa" outlined class="q-mt-md" />
        </template>
        <q-card-actions align="right" class="q-mt-md q-pa-none">
          <q-btn flat no-caps label="Cancelar" v-close-popup />
          <q-btn color="primary" no-caps label="Preparar documento" unelevated :disable="!client || !phase || clientsLoading || clientsFailed" @click="generate" />
        </q-card-actions>
      </q-card>
    </q-dialog>
    <KrivusDocWizard v-if="client" ref="wizard" v-model="wizardOpen" :client="client" :templates="[activeTemplate]"
      :fase="phase" @created="loadClients" @client-updated="loadClients" />

    <q-dialog :model-value="dialogOpen" :persistent="!!saving" @update:model-value="closeEditor" :aria-label="editorTitle">
      <q-card class="kr-dialog model-editor" :aria-busy="!!saving">
        <q-card-section class="editor-head">
          <h2>{{ editorTitle }}</h2>
          <q-space />
          <q-btn flat round aria-label="Fechar" icon="close" :disable="!!saving" @click="closeEditor" />
        </q-card-section>
        <q-card-section class="editor-body" :inert="!!saving">
          <div class="editor-fields">
            <q-input v-model="activeTemplate.nome" autofocus label="Nome do modelo" outlined dense maxlength="200"
              lazy-rules hide-bottom-space :rules="[v => !!v?.trim() || 'Informe o nome do modelo.']" />
            <q-select v-model="activeTemplate.tipo" :options="tipoOptions" emit-value map-options label="Finalidade" outlined dense />
          </div>
          <TipTapEditor v-model="activeTemplate.content" template-fields :receipt="isReceipt" placeholder="Escreva o modelo. Use “Inserir campo” para personalizar o texto." />
          <p v-if="invalidReceipt" class="text-negative" role="alert">A baixa automática preenche apenas cliente, data de hoje, cidade do foro, valor recebido e descrição do serviço. Substitua os campos incompatíveis usando “Inserir campo”.</p>
          <p v-if="!hasContent" class="kr-muted" role="status">Escreva o conteúdo para salvar o modelo.</p>
        </q-card-section>
        <div v-if="error" role="alert" class="text-negative q-px-md q-py-sm">{{ error }}</div>
        <q-card-actions class="editor-actions" align="right">
          <q-btn v-if="activeTemplate.id" flat no-caps aria-label="Excluir modelo" title="Excluir modelo" icon="delete_outline"
            color="negative" :disable="!!saving" :loading="saving === 'delete'" @click="confirmDelete" />
          <q-space />
          <q-btn flat no-caps label="Cancelar" :disable="!!saving" @click="closeEditor" />
          <q-btn unelevated no-caps label="Salvar modelo" :disable="!valid || !!saving" color="primary" :loading="saving === 'save'" @click="save" />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup>
import { ref, computed, inject, nextTick, onMounted } from 'vue'
import { useQuasar } from 'quasar'
import KrivusService from 'src/services/KrivusService'
import TipTapEditor, { confirmDiscard, documentText, receiptFields } from 'src/components/krivus/TipTapEditor.vue'
import SbEmptyState from 'src/components/common/SbEmptyState.vue'
import KrivusDocWizard from 'src/components/krivus/KrivusDocWizard.vue'
import { VARIABLE_CATALOG, prettifyVariable } from 'src/utils/krivusVariables'
import { apiError, phaseOptions } from 'src/components/krivus/journey'

const { clients, loadClients, loading: clientsLoading, failed: clientsFailed } = inject('krivus-portfolio')
const $q = useQuasar()
const failed = ref(false)
const search = ref('')
const purpose = ref(null)
const choosing = ref(false)
const client = ref(null)
const clientQuery = ref('')
const phase = ref(null)
const wizard = ref(null)
const wizardOpen = ref(false)
const templates = ref([])
const loading = ref(true)
const dialogOpen = ref(false)
const saving = ref('')
const error = ref('')
const initial = ref('')
const activeTemplate = ref({})
const editorTitle = computed(() => activeTemplate.value.id ? 'Editar modelo' : 'Novo modelo')
const hasContent = computed(() => !!documentText(activeTemplate.value.content).trim())
// O servidor substitui cada campo do recibo dentro de um único trecho de texto.
function validReceipt(node) {
  if (node?.type !== 'text') return !node?.content || node.content.every(validReceipt)
  const rest = receiptFields.reduce((text, key) => text.replaceAll('{{' + key + '}}', ''), node.text || '')
  return !rest.includes('{{') && !rest.includes('}}')
}
const isReceipt = computed(() => activeTemplate.value.tipo === 'recibo_pagamento')
const invalidReceipt = computed(() => isReceipt.value && !validReceipt(activeTemplate.value.content))
const valid = computed(() => !invalidReceipt.value && activeTemplate.value.nome?.trim() && activeTemplate.value.tipo && hasContent.value)
const normalize = text => (text || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const hasFilters = computed(() => !!(purpose.value || search.value))
const filtered = computed(() => templates.value.filter(t =>
  (!purpose.value || purpose.value === t.tipo) && normalize(t.nome).includes(normalize(search.value))
))
const matchingClients = computed(() => clients.value.filter(c => normalize(c.nome).includes(clientQuery.value)))

function filterClients(value, update) {
  update(() => { clientQuery.value = normalize(value) })
}

function clearFilters() {
  purpose.value = null
  search.value = ''
}

function choose(t) {
  activeTemplate.value = t
  phase.value = ['contrato', 'proposta'].includes(t.tipo) ? t.tipo : 'acompanhamento'
  client.value = null
  clientQuery.value = ''
  choosing.value = true
}

async function generate() {
  choosing.value = false
  wizardOpen.value = true
  await nextTick()
  wizard.value.start()
}

const tipoOptions = [
  { label: 'Proposta', value: 'proposta' },
  { label: 'Contrato', value: 'contrato' },
  { label: 'Termo de entrega', value: 'termo_entrega' },
  { label: 'Recibo de pagamento', value: 'recibo_pagamento' },
  { label: 'Termo de adesão à gestão contínua', value: 'termo_adesao' },
  { label: 'Relatório', value: 'relatorio' },
  { label: 'Faturamento e nota fiscal', value: 'nf' },
  { label: 'Outro', value: 'outro' },
]

function tipoLabel(tipo) {
  return tipoOptions.find(t => t.value === tipo)?.label || tipo
}

function docIcon(tipo) {
  return {
    contrato: 'gavel', proposta: 'handshake', relatorio: 'bar_chart', nf: 'receipt',
    termo_entrega: 'task_alt', recibo_pagamento: 'payments', termo_adesao: 'handshake',
  }[tipo] || 'description'
}

function formatDate(value) {
  return new Date(value).toLocaleDateString('pt-BR')
}

async function load() {
  loading.value = true
  failed.value = false
  try {
    templates.value = (await KrivusService.getTemplates()).data
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

function openEditor(t) {
  activeTemplate.value = t ? JSON.parse(JSON.stringify(t)) : { nome: '', tipo: 'outro', content: {} }
  initial.value = JSON.stringify(activeTemplate.value)
  error.value = ''
  dialogOpen.value = true
}

function closeEditor() {
  if (saving.value) return
  confirmDiscard($q, initial.value !== JSON.stringify(activeTemplate.value), () => { dialogOpen.value = false })
}

async function save() {
  if (!valid.value || saving.value) return
  saving.value = 'save'
  error.value = ''
  try {
    const { id, nome, tipo, content } = activeTemplate.value
    const data = { nome: nome.trim(), tipo, content }
    if (id) await KrivusService.updateTemplate(id, data)
    else await KrivusService.createTemplate(data)
    dialogOpen.value = false
    if ((purpose.value && purpose.value !== tipo) || !normalize(nome).includes(normalize(search.value))) clearFilters()
    await load()
    $q.notify({ type: 'positive', message: 'Modelo salvo.' })
  } catch (e) {
    error.value = apiError(e, 'Não foi possível salvar o modelo.')
  } finally {
    saving.value = ''
  }
}

function confirmDelete() {
  const { id, nome } = activeTemplate.value
  $q.dialog({
    title: 'Excluir modelo?',
    message: 'O modelo “' + nome + '” será excluído. Os documentos já criados serão preservados.',
    ok: { label: 'Excluir', color: 'negative', noCaps: true },
    cancel: { label: 'Cancelar', flat: true, noCaps: true },
    focus: 'cancel',
  }).onOk(async () => {
    saving.value = 'delete'
    error.value = ''
    try {
      await KrivusService.deleteTemplate(id)
      dialogOpen.value = false
      await load()
      $q.notify({ type: 'positive', message: 'Modelo excluído.' })
    } catch (e) {
      error.value = apiError(e, 'Não foi possível excluir o modelo.')
    } finally {
      saving.value = ''
    }
  })
}

onMounted(load)
</script>

<style scoped>
.kr-filters .q-select { max-width: 350px; }
.result-count { color: var(--kr-muted); font-size: 13px; font-weight: 700; }
.templates-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(290px, 100%), 1fr)); gap: 18px; align-items: start; }
article { --accent: #476277; --paper: #edf3f7; overflow: hidden; overflow-wrap: anywhere; }
article:is([data-kind=proposta],[data-kind=termo_adesao]) { --accent: #a41e55; --paper: #f9eaf1; }
article:is([data-kind=termo_entrega],[data-kind=recibo_pagamento],[data-kind=relatorio]) { --accent: #087968; --paper: #e2f5ef; }
.cover { position: relative; isolation: isolate; overflow: hidden; padding: 20px 84px 20px 20px; background: var(--paper); min-height: 130px; }
.cover small, .chooser small { display: block; color: var(--accent,#a41e55); text-transform: uppercase; letter-spacing: .095em; font-size: 11px; font-weight: 800; }
h2 { margin: 8px 0 0; font: 800 21px/1.25 Manrope, sans-serif; letter-spacing: -.035em; color: #10283a; }
.letter {
  position: absolute; right: -15px; bottom: -16px; width: 82px; height: 105px; padding: 13px;
  color: var(--accent); background: white; border-radius: 7px; transform: rotate(12deg);
  box-shadow: -4px -3px 14px #10283a09, -6px 8px 0 #ffffff99, -11px 14px 0 #ffffff75;
}
.letter::after { display: block; content: ''; margin-top: 10px; height: 4px; border-radius: 5px; background: currentColor; box-shadow: 0 10px, 0 20px; opacity: .18; }
.info { padding: 16px 20px 6px; }
.meta, .info p { color: var(--kr-muted); font-size: 12px; font-weight: 600; }
.info p { margin: 12px 0; }
summary { display: flex; align-items: center; justify-content: space-between; min-height: 44px; cursor: pointer; font-weight: 750; font-size: 13px; }
summary::-webkit-details-marker { display: none; }
summary:focus-visible { outline: 2px solid #a41e55; }
details[open] summary, summary:hover { color: #a41e55; }
details[open] .q-icon { transform: rotate(180deg); }
ul { margin: 0 0 14px; padding-left: 18px; color: var(--kr-muted); font-size: 13px; line-height: 1.8; }
footer { display: flex; justify-content: space-between; align-items: center; gap: 4px; padding: 12px; border-top: 1px solid var(--kr-line); flex-wrap: wrap; }
footer .q-btn { min-height: 44px; }
footer :deep(.q-icon) { font-size: 18px; }
.chooser { width: 475px; overflow-wrap: anywhere; }
.chooser h2 { margin-bottom: 20px; }
.model-editor { width: 850px; display: flex; flex-direction: column; flex-wrap: nowrap; }
.editor-head { display: flex; align-items: center; padding: 16px 22px; }
.editor-head h2 { margin: 0; }
.editor-body { overflow-y: auto; padding: 4px 22px 18px; }
.editor-body p { margin: 10px 0 0; font-size: 13px; color: #526979; }
.editor-fields { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(250px,100%),1fr)); gap: 14px; margin-bottom: 16px; }
.editor-actions { padding: 12px 16px; border-top: 1px solid #dfe6eb; row-gap: 6px; }
@media (max-width: 650px) {
  .kr-filters .q-select { max-width: none; }
  .result-count { flex-basis: 100%; }
  .editor-actions, .editor-head, .editor-body { padding-inline: 12px; }
  .editor-actions .q-btn, .chooser .q-btn { padding-inline: 8px !important; }
}
@media (prefers-reduced-motion: no-preference) {
  article { animation: reveal .3s ease-out backwards; animation-delay: calc(var(--order) * 38ms); }
  @keyframes reveal { from { opacity: 0; transform: translateY(8px); } }
  .letter, summary .q-icon { transition: transform .25s ease; }
  article:hover .letter, article:focus-within .letter { transform: translate(-3px,-8px) rotate(4deg); }
}
</style>
