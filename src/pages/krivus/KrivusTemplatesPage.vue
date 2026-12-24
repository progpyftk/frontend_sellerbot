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
        <q-select v-model="purpose" :options="documentTypes" emit-value map-options label="Finalidade" outlined dense clearable />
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
            <small>{{ t.codigo ? t.codigo + ' · ' + trackLabel(t.trilha) : tipoLabel(t.tipo) }}</small>
            <h2>{{ t.nome }}</h2>
          </div>
          <div class="info">
            <p v-if="needsContract(t.tipo)" class="requirement"><q-icon name="link" size="18px" /> Exige contrato finalizado</p>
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
            <q-btn flat round icon="edit" title="Editar modelo" :aria-label="'Editar ' + t.nome" @click="openEditor(t)" />
            <q-btn v-if="t.tipo === 'pop'" flat round icon="history" title="Versões" :aria-label="'Versões de ' + t.nome" @click="openVersions(t)" />
            <q-btn flat no-caps label="Ver texto" :aria-label="'Ver texto de ' + t.nome" @click="preview(t)" />
            <q-btn unelevated no-caps color="primary" label="Usar modelo" :aria-label="'Usar modelo ' + t.nome" @click="choose(t)" />
          </footer>
        </article>
      </div>
    </main>

    <q-dialog v-model="previewOpen" :maximized="$q.screen.lt.sm" aria-label="Prévia do modelo">
      <q-card class="kr-dialog model-editor">
        <q-card-section class="editor-head">
          <div class="col"><small>{{ tipoLabel(activeTemplate.tipo) }} · Versão {{ activeTemplate.versao }}</small>
            <h2>{{ activeTemplate.nome }}</h2>
          </div>
          <q-btn flat round aria-label="Fechar prévia" icon="close" v-close-popup />
        </q-card-section>
        <q-card-section class="editor-body">
          <TipTapEditor readonly :model-value="activeTemplate.content" />
        </q-card-section>
        <q-card-actions v-if="activeTemplate.old" class="editor-actions" align="right">
          <q-btn flat no-caps label="Voltar às versões" v-close-popup @click="openVersions(versioned)" />
        </q-card-actions>
        <q-card-actions v-else class="editor-actions" align="right">
          <q-btn flat no-caps label="Editar modelo" v-close-popup @click="openEditor(activeTemplate)" />
          <q-btn unelevated no-caps color="primary" label="Usar modelo" v-close-popup @click="choose(activeTemplate)" />
        </q-card-actions>
      </q-card>
    </q-dialog>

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
          <q-select v-model="phase" emit-value map-options :options="phaseOptions" label="Etapa" outlined class="q-mt-md"
            :disable="needsContract(activeTemplate.tipo)" />
          <p v-if="needsContract(activeTemplate.tipo)" class="requirement">
            Na próxima etapa, vincule o documento a um contrato ou termo de adesão finalizado.
          </p>
        </template>
        <q-card-actions align="right" class="q-mt-md q-pa-none">
          <q-btn flat no-caps label="Cancelar" v-close-popup />
          <q-btn color="primary" no-caps label="Preparar documento" unelevated :disable="!client || !phase || clientsLoading || clientsFailed" @click="generate" />
        </q-card-actions>
      </q-card>
    </q-dialog>
    <KrivusDocWizard v-if="client" ref="wizard" v-model="wizardOpen" :client="client" :templates="[activeTemplate]"
      :fase="phase" @created="loadClients" @client-updated="loadClients" />

    <q-dialog :maximized="$q.screen.lt.sm" :model-value="dialogOpen" :persistent="!!saving" @update:model-value="closeEditor" :aria-label="editorTitle">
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
            <q-select v-model="activeTemplate.tipo" :options="documentTypes" emit-value map-options label="Finalidade" outlined dense />
          </div>
          <div v-if="isProcedure" class="editor-fields">
            <q-input v-model="activeTemplate.codigo" label="Código" hint="Ex.: OP-06" outlined dense maxlength="12" />
            <q-select v-model="activeTemplate.trilha" :options="tracks" emit-value map-options label="Trilha" outlined dense />
          </div>
          <p v-if="needsContract(activeTemplate.tipo)" class="requirement">
            Ao usar o modelo, você vai escolher o contrato de origem entre os documentos finalizados do cliente.
          </p>
          <TipTapEditor v-model="activeTemplate.content" template-fields :template-type="activeTemplate.tipo" :receipt="isReceipt" placeholder="Escreva o modelo. Use “Inserir campo” para personalizar o texto." />
          <q-input v-if="needsNote" v-model="note" class="q-mt-md" outlined dense label="O que mudou nesta versão" maxlength="300"
            hint="Salvar cria a próxima versão. As cópias dos clientes só mudam quando você atualizar cada um." />
          <p v-if="fieldError" class="text-negative" role="alert">{{ fieldError }}</p>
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
    <KrivusVersions ref="versions">
      <template #default="{ row, latest, close }">
        <q-btn flat dense no-caps color="primary" label="Ver texto" :aria-label="'Ver texto da versão ' + row.versao"
          @click="close(); preview({ ...versioned, versao: row.versao, content: row.content, old: !latest })" />
        <q-btn v-if="!latest" flat dense no-caps color="primary" label="Restaurar" :aria-label="'Restaurar versão ' + row.versao" @click="restore(row)" />
      </template>
    </KrivusVersions>
  </q-page>
</template>

<script setup>
import { ref, computed, inject, nextTick, onMounted } from 'vue'
import { useQuasar } from 'quasar'
import KrivusService from 'src/services/KrivusService'
import TipTapEditor, { confirmDiscard, documentText, receiptFields } from 'src/components/krivus/TipTapEditor.vue'
import SbEmptyState from 'src/components/common/SbEmptyState.vue'
import KrivusDocWizard from 'src/components/krivus/KrivusDocWizard.vue'
import KrivusVersions from 'src/components/krivus/KrivusVersions.vue'
import { VARIABLE_CATALOG, prettifyVariable, documentTypes, needsContract, normalizeSearch as normalize } from 'src/utils/krivusVariables'
import { apiError, phaseOptions } from 'src/components/krivus/journey'

const { clients, loadClients, loading: clientsLoading, failed: clientsFailed } = inject('krivus-portfolio')
const $q = useQuasar()
const failed = ref(false)
const search = ref('')
const purpose = ref(null)
const choosing = ref(false)
const previewOpen = ref(false)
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
const note = ref('')
const versions = ref(null)
const versioned = ref({})
const tracks = [{ value: 'operacional', label: 'Operacional' }, { value: 'analistas', label: 'Analistas' }]
const trackLabel = value => tracks.find(t => t.value === value)?.label || value
const isProcedure = computed(() => activeTemplate.value.tipo === 'pop')
// O texto original vem do que foi aberto: comparar evita criar versão quando só o nome muda.
const needsNote = computed(() => isProcedure.value && !!activeTemplate.value.id && !!initial.value &&
  JSON.stringify(activeTemplate.value.content) !== JSON.stringify(JSON.parse(initial.value).content))
const editorTitle = computed(() => activeTemplate.value.id ? 'Editar modelo' : 'Novo modelo')
const hasContent = computed(() => !!documentText(activeTemplate.value.content).trim())
const isReceipt = computed(() => activeTemplate.value.tipo === 'recibo_pagamento')
// O servidor só substitui marcadores inteiros dentro de um mesmo trecho de texto.
function validateFields(node) {
  if (node?.type !== 'text') {
    for (const child of node?.content || []) {
      const error = validateFields(child)
      if (error) return error
    }
    return ''
  }
  const text = node.text || ''
  const pattern = /\{\{([\p{L}\p{N}_]+)\}\}/gu
  for (const [, name] of text.matchAll(pattern)) {
    if (isReceipt.value && !receiptFields.includes(name)) {
      return 'A baixa automática não preenche “' + name + '”. Escolha um campo disponível em “Inserir campo”.'
    }
    if (name === 'numero_aditivo' && activeTemplate.value.tipo !== 'aditivo') return 'Escolha a finalidade Aditivo para usar o número do aditivo.'
    if (name === 'contrato_origem' && !needsContract(activeTemplate.value.tipo)) {
      return 'O campo “' + name + '” exige um modelo de aditivo ou rescisão.'
    }
  }
  if (/\{\{|\}\}/.test(text.replace(pattern, ''))) return 'Revise as chaves. Use {{nome_do_campo}} sem espaços e com a mesma formatação em todo o campo.'
  return ''
}
const fieldError = computed(() => validateFields(activeTemplate.value.content))
const valid = computed(() => !fieldError.value &&
  (!isProcedure.value || (activeTemplate.value.codigo?.trim() && activeTemplate.value.trilha)) && (!needsNote.value || note.value.trim()) && activeTemplate.value.nome?.trim() && activeTemplate.value.tipo && hasContent.value)
const hasFilters = computed(() => !!(purpose.value || search.value))
const filtered = computed(() => templates.value.filter(t =>
  (!purpose.value || purpose.value === t.tipo) && normalize([t.codigo, t.nome, tipoLabel(t.tipo)].join(' ')).includes(normalize(search.value))
))
const matchingClients = computed(() => clients.value.filter(c => normalize(c.nome).includes(clientQuery.value)))

function filterClients(value, update) {
  update(() => { clientQuery.value = normalize(value) })
}

function clearFilters() {
  purpose.value = null
  search.value = ''
}

function preview(t) {
  activeTemplate.value = t
  previewOpen.value = true
}

function choose(t) {
  activeTemplate.value = t
  phase.value = needsContract(t.tipo) || ['contrato', 'termo_adesao'].includes(t.tipo)
    ? 'contrato' : t.tipo === 'proposta' ? 'proposta' : 'acompanhamento'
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

function tipoLabel(tipo) {
  return documentTypes.find(t => t.value === tipo)?.label || tipo
}

function docIcon(tipo) {
  return {
    contrato: 'gavel', aditivo: 'post_add', rescisao: 'event_busy', proposta: 'handshake', relatorio: 'bar_chart', nf: 'receipt',
    termo_entrega: 'task_alt', recibo_pagamento: 'payments', termo_adesao: 'handshake', pop: 'school',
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
  error.value = note.value = ''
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
    const { id, nome, tipo, content, codigo, trilha } = activeTemplate.value
    const data = { nome: nome.trim(), tipo, content }
    if (isProcedure.value) Object.assign(data, { codigo: codigo.trim().toUpperCase(), trilha })
    // Um modelo que deixa de ser procedimento perde o código e a trilha.
    else if (codigo || trilha) Object.assign(data, { codigo: '', trilha: '' })
    if (needsNote.value) data.alteracao = note.value.trim()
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

function openVersions(t) {
  versioned.value = t
  versions.value.open(t.codigo + ' · ' + t.nome, () => KrivusService.getTemplateVersions(t.id))
}

function restore(row) {
  $q.dialog({
    title: 'Restaurar a versão ' + row.versao + '?',
    message: 'O texto dela vira uma versão nova da biblioteca. Nada é apagado, e as cópias dos clientes não mudam sozinhas.',
    ok: { label: 'Restaurar', color: 'primary', noCaps: true },
    cancel: { label: 'Cancelar', flat: true, noCaps: true },
  }).onOk(async () => {
    try {
      const { data } = await KrivusService.restoreTemplateVersion(versioned.value.id, row.versao)
      versioned.value = data
      await Promise.all([versions.value.load(), load()])
      $q.notify({ type: 'positive', message: 'Texto restaurado na versão ' + data.versao + '.' })
    } catch (e) {
      $q.notify({ type: 'negative', message: apiError(e, 'Não foi possível restaurar a versão.') })
    }
  })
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
.templates-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(305px, 100%), 1fr)); gap: 18px; }
article { display: flex; flex-direction: column; --accent: #476277; --paper: #edf3f7; overflow: hidden; overflow-wrap: anywhere; }
article:is([data-kind=proposta],[data-kind=termo_adesao]) { --accent: #a41e55; --paper: #f9eaf1; }
article[data-kind=pop] { --accent: #265487; --paper: #e6eff9; }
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
.info { flex: 1; padding: 16px 20px 6px; }
.info .requirement, .editor-body .requirement, .chooser .requirement { font-size: 13px; color: #40596b; font-weight: 650; margin: 0 0 10px; }
.chooser .requirement { margin-top: 10px; }
.model-editor { overflow-wrap: anywhere; }
.model-editor small { color: #526979; font-weight: 650; }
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
footer .q-btn:not(.q-btn--round) { padding-inline: 10px !important; }
footer :deep(.q-icon) { font-size: 18px; }
.chooser { width: 475px; overflow-wrap: anywhere; }
.chooser h2 { margin-bottom: 20px; }
.model-editor { width: 850px; display: flex; flex-direction: column; flex-wrap: nowrap; }
.editor-head { display: flex; align-items: center; padding: 16px 22px; }
.editor-head h2 { margin: 0; }
.editor-body { flex: 1 1 auto; overflow-y: auto; padding: 4px 22px 18px; }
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
