<template>
  <q-dialog v-model="show" :persistent="saving" @hide="clear">
    <q-card class="document">
      <q-card-section class="row items-center no-wrap">
        <div class="col">
          <div class="text-caption">{{ client.nome }} · {{ phaseName(form.fase) }}</div>
          <h2>{{ editing ? (revision ? 'Nova revisão' : 'Documento privado') : form.titulo }}</h2>
        </div>
        <q-btn flat round icon="close" aria-label="Fechar" v-close-popup :disable="saving" />
      </q-card-section>

      <q-card-section v-if="editing" class="q-pt-none q-gutter-y-md">
        <p v-if="revision">A versão anterior ficará no histórico. Uma liberação existente continua válida até a substituição ou revogação.</p>
        <q-input v-model="form.titulo" outlined dense label="Título" maxlength="200" />
        <div class="fields">
          <q-select v-model="form.fase" outlined dense label="Etapa" :options="phaseOptions" map-options emit-value />
          <q-select v-model="form.tipo" outlined dense label="Tipo" :options="types" map-options emit-value :disable="!!revision" />
        </div>
        <q-btn-toggle v-if="!form.id" v-model="kind" :options="kinds" no-caps unelevated color="grey-2" text-color="dark" />
        <template v-if="kind === 'pdf'">
          <q-file v-model="upload" outlined accept="application/pdf,.pdf" label="Escolher PDF de até 24 MB" :max-file-size="24*1024*1024"
            @rejected="error = 'Use um arquivo PDF de até 24 MB.'" @update:model-value="error = ''" />
        </template>
        <template v-else-if="kind === 'url'">
          <q-input v-model="form.url_externa" type="url" outlined label="Endereço seguro (https://)" />
          <p>Links externos são exclusivos da equipe. Use uma cópia em PDF para o portal.</p>
        </template>
        <TipTapEditor v-else v-model="form.content" placeholder="Escreva o documento…" />
        <p>Finalizar preserva esta edição. O conteúdo continua privado.</p>
      </q-card-section>

      <q-card-section v-else class="q-pt-none q-gutter-y-md">
        <div class="row items-center q-gutter-sm">
          <span>Versão {{ form.versao }} · {{ form.arquivado ? 'Histórico' : form.status }}</span>
          <q-space />
          <q-btn v-if="pdf" flat no-caps icon="download" label="Baixar PDF" tag="a" :href="pdf" :download="form.titulo + '.pdf'" />
          <q-btn v-if="form.status === 'rascunho' && !form.tem_arquivo && !form.url_externa" flat no-caps label="Editar" @click="editing = true" />
          <q-btn v-else-if="!form.arquivado" outline no-caps label="Nova revisão" @click="revise" />
        </div>
        <p v-if="form.resumo">{{ form.resumo }}</p>
        <q-btn v-if="safeLink(form.url_externa)" outline no-caps label="Abrir original externo" :href="safeLink(form.url_externa)" target="_blank" rel="noopener noreferrer" icon-right="open_in_new" />
        <q-linear-progress v-else-if="loading" indeterminate />
        <iframe v-else-if="pdf" title="Conteúdo do documento" :src="pdf" />
        <div class="row items-center q-gutter-sm">
          <q-select class="col" :model-value="form.fase" outlined dense label="Classificar na etapa" :options="phaseOptions"
            map-options emit-value :disable="saving" @update:model-value="fase => classify({ fase })" />
          <q-btn v-if="!form.arquivado && form.fase" flat no-caps :label="form.destaque ? 'Remover destaque' : 'Destacar'" icon="star_outline"
            :disable="saving" @click="classify({ destaque: !form.destaque })" />
          <q-btn v-if="!form.entrega" flat no-caps :disable="saving" :label="form.arquivado ? 'Restaurar' : 'Arquivar'"
            @click="classify({ arquivado: !form.arquivado })" />
        </div>
        <p v-if="form.entrega">Há uma versão disponível no portal. Para revogar, abra “Visão do cliente”.</p>
      </q-card-section>

      <q-card-section v-if="error" role="alert" class="text-negative">{{ error }}</q-card-section>
      <q-card-actions v-if="editing" align="right" class="q-pa-md">
        <q-btn v-if="kind === 'text'" flat no-caps label="Salvar rascunho" :disable="!valid || saving" @click="save('rascunho')" />
        <q-btn unelevated no-caps color="primary" :label="kind === 'text' ? 'Finalizar' : 'Salvar no acervo'"
          :loading="saving" :disable="!valid" @click="save('finalizado')" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { computed, ref, onBeforeUnmount } from 'vue'
import { useQuasar } from 'quasar'
import TipTapEditor from './TipTapEditor.vue'
import api from 'src/services/KrivusService'
import { phaseName, phaseOptions, safeLink, apiError } from './journey'

const props = defineProps({ client: { type: Object, required: true } })
const emit = defineEmits(['refresh'])
const $q = useQuasar()
const show = ref(false)
const form = ref({})
const revision = ref(null)
const kind = ref('pdf')
const editing = ref(false)
const pdf = ref('')
const loading = ref(false)
const saving = ref(false)
const upload = ref(null)
const error = ref('')
let generation = 0

const types = Object.entries({
  proposta: 'Proposta', contrato: 'Contrato', relatorio: 'Relatório', outro: 'Outro',
  termo_entrega: 'Termo de entrega', termo_adesao: 'Termo de adesão', recibo_pagamento: 'Recibo', nf: 'Nota fiscal',
}).map(([value, label]) => ({ value, label }))
const kinds = [{ label: 'Arquivo PDF', value: 'pdf' }, { label: 'Link', value: 'url' }, { label: 'Escrever', value: 'text' }]
const valid = computed(() => form.value.titulo?.trim() && form.value.fase &&
  (kind.value === 'pdf' ? !!upload.value : kind.value === 'url' ? !!safeLink(form.value.url_externa) : true))

function clear() {
  generation++
  if (pdf.value) URL.revokeObjectURL(pdf.value)
  pdf.value = ''
  upload.value = null
  error.value = ''
  loading.value = false
  revision.value = null
}
onBeforeUnmount(clear)

function create(fase, milestone = null) {
  clear()
  form.value = { titulo: '', tipo: ['contrato', 'proposta'].includes(fase) ? fase : 'outro', fase, milestone, content: {} }
  kind.value = milestone ? 'text' : 'pdf'
  editing.value = show.value = true
}

function revise() {
  revision.value = form.value.id
  form.value.id = undefined
  editing.value = true
}

async function open(doc) {
  clear()
  form.value = JSON.parse(JSON.stringify(doc))
  kind.value = doc.url_externa ? 'url' : doc.tem_arquivo ? 'pdf' : 'text'
  show.value = true
  editing.value = false
  if (doc.url_externa) return
  const current = generation
  loading.value = true
  try {
    const res = await api.downloadDocumentPdf(props.client.slug, doc.id)
    if (current === generation) pdf.value = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }))
  } catch {
    if (current === generation) error.value = 'Não foi possível abrir este PDF.'
  } finally {
    if (current === generation) loading.value = false
  }
}

async function persist(action) {
  if (saving.value) return
  saving.value = true
  error.value = ''
  try {
    await action()
    emit('refresh')
    show.value = false
    $q.notify({ type: 'positive', message: 'Acervo atualizado.' })
  } catch (e) {
    error.value = apiError(e, 'Não foi possível salvar o documento.')
  } finally {
    saving.value = false
  }
}

function classify(change) {
  persist(() => api.updateDocument(props.client.slug, form.value.id, change))
}

function save(status) {
  if (!valid.value) return
  const { id, titulo, tipo, fase, milestone, content, url_externa } = form.value
  const body = { titulo: titulo.trim(), tipo, fase, status }
  if (milestone) body.milestone = milestone
  if (revision.value) body.revisao_de = revision.value
  if (kind.value === 'text') body.content = content
  if (kind.value === 'url') body.url_externa = url_externa
  if (id) return classify(body)
  if (kind.value !== 'pdf') return persist(() => api.createDocument(props.client.slug, body))
  const data = new FormData()
  for (const [key, value] of Object.entries(body)) data.append(key, value)
  data.append('arquivo', upload.value)
  persist(() => api.createDocument(props.client.slug, data))
}
defineExpose({ create, open })
</script>

<style scoped>
.document { width: 870px; max-width: 96vw; overflow-wrap: anywhere; color: #11283c; }
.document h2 { font: 700 20px/1.3 Manrope, sans-serif; margin: 5px 0 0; }
.document p { margin-bottom: 0; color: #526979; }
.fields { display: grid; grid-template-columns: repeat(auto-fit,minmax(185px,1fr)); gap: 12px; }
iframe { display: block; width: 100%; height: 52vh; border: none; }
</style>
