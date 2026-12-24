<template>
  <q-dialog :maximized="$q.screen.lt.sm" :model-value="show" :persistent="!!saving" @update:model-value="close" @hide="clear" :aria-label="heading">
    <q-card class="kr-dialog document" :aria-busy="!!saving">
      <q-card-section class="head">
        <div class="col">
          <small>{{ client.nome }} · {{ phaseName(form.fase) }}</small>
          <h2>{{ heading }}</h2>
        </div>
        <q-btn flat round icon="close" aria-label="Fechar" :disable="!!saving" @click="close" />
      </q-card-section>

      <q-card-section v-if="editing" class="body" :inert="!!saving">
        <p v-if="revision" class="notice">
          A versão {{ form.versao }} vai para o histórico.
          {{ form.entrega ? 'A entrega atual continua no portal até você substituí-la ou revogá-la.' : '' }}
        </p>
        <q-input v-model="form.titulo" autofocus outlined dense label="Título do documento" maxlength="200"
          lazy-rules hide-bottom-space :rules="[v => !!v?.trim() || 'Informe o título do documento.']" />
        <div class="fields">
          <q-select v-model="form.fase" outlined dense label="Etapa" :options="phaseOptions" map-options emit-value />
          <q-select v-model="form.tipo" outlined dense label="Tipo" :options="documentTypes" map-options emit-value :disable="!!revision" />
        </div>
        <template v-if="dependent">
          <q-select v-if="origins.length" :model-value="originId" @update:model-value="form.documento_origem = $event"
            :options="origins" outlined label="Contrato de origem" emit-value map-options
            :hint="originHint" />
          <p v-else role="status" class="warning notice">
            Primeiro, finalize um contrato ou termo de adesão deste cliente.
            {{ kind === 'text' ? 'Enquanto isso, salve o texto como rascunho.' : '' }}
          </p>
        </template>
        <div v-if="!form.id" class="kinds" role="group" aria-label="Origem do documento">
          <button v-for="option in kinds" :key="option.value" type="button" :aria-pressed="kind === option.value"
            @click="kind = option.value; error = ''">
            <q-icon :name="option.icon" size="19px" /> {{ option.label }}
          </button>
        </div>
        <div v-if="kind === 'pdf'" class="upload" :class="{ ready: upload && !checking }">
          <q-file :model-value="upload" outlined clearable accept="application/pdf,.pdf" :max-file-size="24*1024*1024"
            :loading="checking" label="Escolher ou arrastar PDF" :error="!!fileError" :error-message="fileError"
            hint="Arquivo PDF de até 24 MB" @rejected="rejectFile" @update:model-value="selectFile">
            <template #prepend><q-icon :name="upload && !checking ? 'check_circle' : 'upload_file'" /></template>
            <template v-if="upload" #append><small>{{ fileSize }}</small></template>
          </q-file>
        </div>
        <div v-else-if="kind === 'url'">
          <q-input v-model="form.url_externa" type="url" dense outlined label="Endereço do documento" maxlength="1500"
            placeholder="https://" lazy-rules :rules="[v => !!secureLink(v) || 'Informe um endereço completo que comece com https://.']" />
          <p>Somente a equipe pode abrir links externos.</p>
        </div>
        <template v-else>
          <TipTapEditor v-model="form.content" placeholder="Escreva o documento…" />
          <p v-if="hint" class="warning" role="status">{{ hint }}</p>
        </template>
        <q-input v-if="needsNote" v-model="form.alteracao" outlined dense label="O que mudou nesta versão" maxlength="300"
          hint="Aparece no histórico do procedimento. Obrigatório para finalizar." />
        <p class="privacy"><q-icon name="lock_outline" size="17px" />
          <span>{{ privacy }} {{ kind === 'text' ? 'Depois de finalizar, crie uma revisão para alterar o texto.' : '' }}</span>
        </p>
      </q-card-section>

      <q-card-section v-else class="body">
        <div class="line">
          <strong>Versão {{ form.versao }} · {{ form.arquivado ? 'Histórico' : form.status === 'finalizado' ? 'Finalizado' : 'Rascunho' }}</strong>
          <q-space />
          <q-btn flat no-caps icon="history" label="Versões" @click="versions.open(form.titulo, () => api.getDocumentVersions(client.slug, form.id))" />
          <q-btn v-if="pdf && (form.tipo !== 'recibo_pagamento' || form.status === 'finalizado')" flat no-caps icon="download" label="Baixar PDF" tag="a" :href="pdf" :download="form.titulo + '.pdf'" />
          <q-btn v-if="!form.arquivado" outline no-caps color="primary" :disable="!!saving"
            :label="canEdit ? 'Editar' : 'Nova revisão'" @click="edit" />
        </div>
        <p v-if="form.documento_origem_titulo" class="notice">
          <q-icon name="link" size="18px" /> Contrato de origem · <strong>{{ form.documento_origem_titulo }}</strong>
        </p>
        <p v-if="form.alteracao" class="notice">O que mudou nesta versão · <strong>{{ form.alteracao }}</strong></p>
        <p v-if="form.resumo">{{ form.resumo }}</p>
        <q-btn v-if="secureLink(form.url_externa)" outline no-caps label="Abrir original externo" :href="secureLink(form.url_externa)"
          target="_blank" rel="noopener noreferrer" icon-right="open_in_new" />
        <p v-else-if="form.url_externa" class="warning">Link inválido. Crie uma revisão com um endereço HTTPS.</p>
        <q-linear-progress v-else-if="loading" indeterminate aria-label="Carregando PDF" />
        <iframe v-else-if="pdf" title="Conteúdo do documento" :src="pdf" />
        <div v-else-if="pdfFailed" role="alert">
          Não foi possível abrir o PDF.
          <q-btn flat no-caps label="Tentar novamente" @click="loadPdf" />
        </div>
        <div class="line">
          <q-select class="phase" :model-value="form.fase" outlined dense label="Classificar na etapa" :options="phaseOptions"
            map-options emit-value :disable="!!saving || !!form.entrega" @update:model-value="fase => classify({ fase })" />
          <q-btn v-if="!form.arquivado && form.fase" flat no-caps :label="form.destaque ? 'Remover destaque' : 'Destacar'"
            :icon="form.destaque ? 'star' : 'star_outline'" :disable="!!saving" @click="classify({ destaque: !form.destaque })" />
          <q-btn v-if="!form.entrega" flat no-caps :disable="!!saving" :label="form.arquivado ? 'Restaurar' : 'Arquivar'"
            @click="classify({ arquivado: !form.arquivado })" />
        </div>
        <p v-if="form.entrega" class="notice">Para arquivar ou mudar a etapa, revogue a entrega em “Ver como cliente”.</p>
      </q-card-section>

      <div v-if="error" role="alert" class="text-negative q-px-md q-py-sm">{{ error }}</div>
      <q-card-actions v-if="editing" align="right" class="actions">
        <q-btn flat no-caps label="Cancelar" :disable="!!saving" @click="close" />
        <q-space />
        <q-btn v-if="kind === 'text'" flat no-caps label="Salvar rascunho" :disable="!valid || !!saving"
          :loading="saving === 'rascunho'" @click="save('rascunho')" />
        <q-btn unelevated no-caps color="primary" :label="kind === 'text' ? 'Finalizar' : 'Salvar no acervo'"
          :loading="saving === 'finalizado'" :disable="!valid || !!hint || !!saving || (needsNote && !form.alteracao?.trim()) || (dependent && !originId)" @click="save('finalizado')" />
      </q-card-actions>
    </q-card>
  </q-dialog>
  <KrivusVersions ref="versions">
    <template #default="{ row, close: closeVersions }">
      <q-btn v-if="row.id !== form.id && documents.some(d => d.id === row.id)" flat dense no-caps color="primary" label="Abrir"
        :aria-label="'Abrir versão ' + row.versao" @click="closeVersions(); open(documents.find(d => d.id === row.id))" />
    </template>
  </KrivusVersions>
</template>

<script setup>
import { computed, ref, onBeforeUnmount } from 'vue'
import { useQuasar } from 'quasar'
import TipTapEditor, { confirmDiscard, documentText, reviewHint } from './TipTapEditor.vue'
import KrivusVersions from './KrivusVersions.vue'
import api from 'src/services/KrivusService'
import { phaseName, phaseOptions, safeLink, apiError, canRelease } from './journey'
import { contractOptions, documentTypes, needsContract } from 'src/utils/krivusVariables'

const props = defineProps({
  client: { type: Object, required: true },
  documents: { type: Array, default: () => [] },
})
const emit = defineEmits(['refresh'])
const $q = useQuasar()
const show = ref(false)
const form = ref({})
const revision = ref(null)
const kind = ref('pdf')
const editing = ref(false)
const initial = ref('')
const pdf = ref('')
const loading = ref(false)
const pdfFailed = ref(false)
const saving = ref('')
const upload = ref(null)
const checking = ref(false)
const fileError = ref('')
const error = ref('')
let generation = 0

const dependent = computed(() => needsContract(form.value.tipo))
const privacy = computed(() => {
  const eligible = canRelease({ fase: form.value.fase, tipo: form.value.tipo, status: 'finalizado' })
  if (!eligible) return 'Documento privado. Este tipo ou etapa não permite entrega no portal.'
  if (kind.value === 'url') return 'Para entregar no portal, use uma cópia em PDF.'
  return 'O documento fica privado até você liberar a entrega no portal.'
})
// A partir da versão 2, todo procedimento registra o motivo da mudança.
const needsNote = computed(() => form.value.tipo === 'pop' && (!!revision.value || (!!form.value.id && form.value.versao > 1)))
const versions = ref(null)
const originalId = ref(null)
const origins = computed(() => contractOptions(props.documents, originalId.value))
const originId = computed(() => {
  if (!dependent.value) return null
  if (origins.value.length === 1) return origins.value[0].value
  return origins.value.find(o => o.value === form.value.documento_origem)?.value
})
const originHint = computed(() => {
  if (!originId.value) return 'Escolha o contrato de origem para finalizar.'
  if (originalId.value && originId.value !== originalId.value) return 'Confira a referência no texto. Trocar o vínculo mantém o conteúdo original.'
  return 'Apenas contratos e termos de adesão finalizados.'
})
const kinds = [
  { label: 'Arquivo PDF', icon: 'picture_as_pdf', value: 'pdf' },
  { label: 'Link', icon: 'link', value: 'url' },
  { label: 'Escrever', icon: 'edit_note', value: 'text' },
]
const heading = computed(() => {
  if (!editing.value) return form.value.titulo
  if (revision.value) return 'Nova revisão'
  return form.value.id ? 'Editar rascunho' : 'Adicionar documento'
})
const canEdit = computed(() => form.value.status === 'rascunho' && !form.value.tem_arquivo && !form.value.url_externa)
const fileSize = computed(() => {
  const bytes = upload.value?.size || 0
  if (bytes < 1024) return bytes + ' B'
  const mb = bytes >= 1024 ** 2
  return (bytes / (mb ? 1024 ** 2 : 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + (mb ? ' MB' : ' KB')
})
const hint = computed(() => kind.value === 'text' ? reviewHint(form.value.content) : '')
const valid = computed(() => {
  if (!form.value.titulo?.trim() || !form.value.fase || !form.value.tipo) return false
  if (kind.value === 'pdf') return !!upload.value && !checking.value
  if (kind.value === 'url') return !!secureLink(form.value.url_externa)
  return !!documentText(form.value.content).trim()
})

function secureLink(value) {
  const link = safeLink(value?.trim())
  if (!link || /\s/.test(link)) return null
  try {
    const url = new URL(link)
    if (url.protocol !== 'https:' || url.username || url.password) return null
    return link.replace(/^https:/i, 'https:')
  } catch {
    return null
  }
}

function rejectFile() {
  upload.value = null
  checking.value = false
  fileError.value = 'Selecione um PDF válido de até 24 MB.'
}

async function selectFile(file) {
  upload.value = file
  fileError.value = error.value = ''
  checking.value = !!file
  if (!file) return
  try {
    const header = await file.slice(0, 5).text()
    if (upload.value !== file) return
    if (header !== '%PDF-') return rejectFile()
    if (!form.value.titulo?.trim()) form.value.titulo = file.name.replace(/\.pdf$/i, '').slice(0, 200)
    checking.value = false
  } catch {
    if (upload.value === file) rejectFile()
  }
}

function close() {
  const dirty = editing.value && (!!upload.value || initial.value !== JSON.stringify(form.value))
  if (!saving.value) confirmDiscard($q, dirty, () => { show.value = false })
}

function clear() {
  generation++
  if (pdf.value) URL.revokeObjectURL(pdf.value)
  pdf.value = ''
  upload.value = null
  fileError.value = error.value = ''
  checking.value = pdfFailed.value = loading.value = false
  revision.value = null
}
onBeforeUnmount(clear)

function create(fase, milestone = null, defaults = {}) {
  clear()
  originalId.value = null
  form.value = { titulo: defaults.titulo || '', tipo: defaults.tipo || (['contrato', 'proposta'].includes(fase) ? fase : 'outro'), fase, milestone, content: {} }
  kind.value = milestone ? 'text' : 'pdf'
  initial.value = JSON.stringify(form.value)
  editing.value = show.value = true
}

function edit() {
  clear()
  if (!canEdit.value) {
    revision.value = form.value.id
    form.value.id = undefined
    form.value.alteracao = ''
    if (documentText(form.value.content)) kind.value = 'text'
  }
  initial.value = JSON.stringify(form.value)
  editing.value = true
}

function open(doc) {
  clear()
  originalId.value = doc.documento_origem || null
  form.value = JSON.parse(JSON.stringify(doc))
  kind.value = doc.url_externa ? 'url' : doc.tem_arquivo ? 'pdf' : 'text'
  show.value = true
  editing.value = false
  if (!doc.url_externa) return loadPdf()
}

async function loadPdf() {
  const current = generation
  loading.value = true
  pdfFailed.value = false
  try {
    const { data } = await api.downloadDocumentPdf(props.client.slug, form.value.id)
    if (current === generation) pdf.value = URL.createObjectURL(data)
  } catch {
    if (current === generation) pdfFailed.value = true
  } finally {
    if (current === generation) loading.value = false
  }
}

async function persist(action, status = 'classify') {
  if (saving.value) return
  saving.value = status
  error.value = ''
  try {
    const { data } = await action()
    emit('refresh', data)
    show.value = false
    $q.notify({ type: 'positive', message: status === 'rascunho' ? 'Rascunho salvo.' : 'Acervo atualizado.' })
  } catch (e) {
    error.value = apiError(e, 'Não foi possível salvar o documento.')
  } finally {
    saving.value = ''
  }
}

function classify(change) {
  persist(() => api.updateDocument(props.client.slug, form.value.id, change))
}

function save(status) {
  if (!valid.value || (status === 'finalizado' && (hint.value || (needsNote.value && !form.value.alteracao?.trim()) || (dependent.value && !originId.value)))) return
  const { id, titulo, tipo, fase, milestone, content, url_externa } = form.value
  const body = { titulo: titulo.trim(), tipo, fase, status }
  if (dependent.value && originId.value) body.documento_origem = originId.value
  else if (!dependent.value && id && originalId.value) body.documento_origem = null
  if (milestone) body.milestone = milestone
  if (needsNote.value) body.alteracao = (form.value.alteracao || '').trim()
  if (revision.value) body.revisao_de = revision.value
  if (kind.value === 'text') body.content = content
  if (kind.value === 'url') body.url_externa = secureLink(url_externa)
  if (id) return persist(() => api.updateDocument(props.client.slug, id, body), status)
  if (kind.value !== 'pdf') return persist(() => api.createDocument(props.client.slug, body), status)
  const data = new FormData()
  for (const [key, value] of Object.entries(body)) data.append(key, value)
  data.append('arquivo', upload.value)
  persist(() => api.createDocument(props.client.slug, data), status)
}
defineExpose({ create, open })
</script>

<style scoped>
.document { width: 850px; max-width: 96vw; overflow-wrap: anywhere; color: #10283a; display: flex; flex-direction: column; flex-wrap: nowrap; }
.head, .line, .privacy { display: flex; gap: 10px; align-items: center; }
.head { padding: 20px 22px; }
.head small, .upload small { color: #526979; font-size: 13px; font-weight: 650; }
.document h2 { font: 800 22px/1.3 Manrope, sans-serif; letter-spacing: -.03em; margin: 4px 0 0; }
.document p { margin: 0; color: #526979; font-size: 13px; }
.body { display: grid; align-content: start; flex: 1 1 auto; grid-template-columns: minmax(0,1fr); gap: 16px; overflow-y: auto; padding: 4px 22px 22px; }
.fields { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(190px,100%),1fr)); gap: 16px; }
.body :deep(.q-field__bottom) { height: auto; padding-inline: 2px; }
.body :deep(.q-select .q-field__native) { overflow-wrap: anywhere; min-width: 0; }
.kinds { display: flex; padding: 4px; background: #eff3f7; border-radius: 12px; }
.kinds button { flex: 1; display: flex; align-items: center; justify-content: center; gap: 6px; font: inherit; color: #526979; font-size: 13px; font-weight: 750; background: none; border: 0; border-radius: 9px; cursor: pointer; padding: 8px 4px; }
.kinds button:hover, .kinds [aria-pressed=true] { color: #a41e55; }
.kinds [aria-pressed=true] { background: white; box-shadow: 0 2px 6px #10283a19; }
.kinds button:focus-visible { outline: 2px solid #a41e55; }
.upload { padding: 22px 14px; background: #fafbfc; border: 1px dashed #aec2d0; border-radius: 12px; }
.upload.ready { border-color: #087968; color: #087968; background: #f1fbf8; }
.upload :deep(.q-field__control) { background: white; }
.upload :deep(.q-field__bottom) { height: auto; padding-inline: 2px; }
.upload small { white-space: nowrap; }
.notice { padding: 12px; background: #f1f5f8; border-radius: 10px; }
.document .warning { color: #84480e; }
.line { flex-wrap: wrap; }
.phase { flex: 1 1 215px; }
iframe { display: block; width: 100%; height: 52dvh; border: none; border-radius: 12px; }
.actions { padding: 12px 16px; border-top: 1px solid #dfe6eb; row-gap: 6px; }
@media (max-width: 520px) {
  .head, .body, .actions { padding-inline: 13px; }
  .kinds button { flex-direction: column; font-size: 12px; }
  .actions .q-btn { flex: auto; padding-inline: 7px !important; margin: 0; }
  .actions .q-space { display: none; }
}
@media (prefers-reduced-motion: no-preference) {
  .kinds button, .upload { transition: background .2s, border-color .2s, color .2s, box-shadow .2s; }
}
</style>
