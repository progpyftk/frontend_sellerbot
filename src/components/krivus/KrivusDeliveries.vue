<template>
  <q-dialog v-model="show" :maximized="$q.screen.lt.sm" :persistent="saving" @hide="reset">
    <q-card class="deliveries">
      <q-card-section class="row items-center no-wrap top">
        <h2 class="col">{{ preview ? 'Simulação privada' : 'Ver como cliente' }} · {{ client.nome }}</h2>
        <q-btn flat round icon="close" aria-label="Fechar" v-close-popup :disable="saving" />
      </q-card-section>

      <template v-if="!preview">
        <q-card-section class="q-pt-none">
          <h3>Disponíveis no portal</h3>
          <p v-if="!published.length" class="notice"><q-icon name="lock" /> Nenhuma entrega liberada. O acervo continua privado.</p>
          <div v-for="doc in published" :key="doc.id" class="item">
            <div class="col">
              <strong>{{ doc.entrega.titulo }} · v{{ doc.entrega.versao }}</strong>
              <small>Liberado em {{ displayDate(doc.entrega.liberada_em) }} por {{ doc.entrega.liberada_por }}</small>
            </div>
            <q-btn no-caps flat color="negative" label="Revogar" @click="confirm('revoke',doc)" />
          </div>
          <q-input v-if="client.portal_token" :model-value="portalUrl" label="Acesso por link · somente leitura" readonly outlined dense class="q-mt-md">
            <template #append>
              <q-btn flat round dense aria-label="Copiar link" icon="content_copy" @click="copy" />
              <q-btn flat round dense aria-label="Abrir portal" icon="open_in_new" :href="portalUrl" target="_blank" rel="noopener noreferrer" />
            </template>
          </q-input>
          <q-btn no-caps flat color="negative" label="Invalidar e substituir link" :disable="saving" @click="confirm('rotate')" />
        </q-card-section>
        <q-separator />
        <q-card-section>
          <h3>Simular uma entrega <small aria-live="polite">{{ selected.length }} de {{ available.length }} selecionados</small></h3>
          <p>Escolha o que deseja conferir. A simulação é privada. Cada versão exige uma liberação separada.</p>
          <div v-for="doc in available" :key="doc.id" class="item pick" :class="{ chosen: selection.includes(doc.id) }">
            <q-checkbox v-model="selection" :val="doc.id" :label="doc.titulo + ' · v' + doc.versao" />
            <small>{{ phaseName(doc.fase) }}</small>
          </div>
          <p v-if="!available.length">Nenhuma edição final disponível para liberação. Links, rascunhos e contratos ficam internos.</p>
        </q-card-section>
        <q-card-actions align="right" class="q-px-md q-pb-md bottom">
          <q-btn no-caps color="primary" unelevated :disable="!selected.length" icon="visibility" label="Simular portal" @click="view(selected[0])" />
        </q-card-actions>
      </template>

      <q-card-section v-else class="q-pt-none">
        <q-btn flat icon="arrow_back" no-caps label="Editar seleção" @click="back" />
        <div class="viewer">
          <div class="intro"><strong>{{ client.nome }}</strong><div>Entregas da consultoria</div></div>
          <q-select v-if="selected.length > 1" :model-value="preview" :options="selected"
            :option-label="doc => doc.titulo + ' · v' + doc.versao" label="Documento" outlined dense class="q-ma-sm" @update:model-value="view" />
          <h3 class="q-pa-md">{{ externalTitle }} · v{{ preview.versao }}</h3>
          <q-linear-progress v-if="loading" indeterminate />
          <iframe v-if="pdf" :src="pdf" title="PDF da entrega" />
        </div>
        <q-btn v-if="error && !pdf && !loading" flat no-caps label="Tentar novamente" @click="view(preview)" />
        <q-btn v-if="pdf" flat no-caps icon="open_in_new" :href="pdf" target="_blank" rel="noopener" label="Abrir PDF em outra aba" />
        <q-input v-model="externalTitle" :disable="saving" outlined dense maxlength="200" label="Título que o cliente verá" class="q-mt-md" />
        <q-checkbox v-model="checked" label="Conferi o conteúdo e as referências a terceiros." />
        <div class="row justify-end">
          <q-btn no-caps color="primary" unelevated label="Revisar liberação desta versão"
            :disable="!pdf || !externalTitle.trim() || !checked || saving" @click="confirm('release',preview)" />
        </div>
      </q-card-section>
      <q-card-section v-if="error" role="alert" class="text-negative">{{ error }}</q-card-section>
      <q-dialog v-model="confirming" :persistent="saving">
        <q-card class="q-pa-lg" style="max-width: min(460px, 94vw); overflow-wrap: anywhere">
          <h3>{{ confirmation.title }}</h3>
          <p class="q-mt-sm">{{ client.nome }} · {{ client.projeto || 'Projeto a definir' }}</p>
          <p>{{ confirmation.message }}</p>
          <q-card-actions align="right">
            <q-btn flat no-caps label="Cancelar" :disable="saving" @click="confirming = false" />
            <q-btn unelevated no-caps color="primary" :label="confirmation.title" :loading="saving" @click="apply" />
          </q-card-actions>
        </q-card>
      </q-dialog>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { computed, ref, onBeforeUnmount } from 'vue'
import { useQuasar, copyToClipboard } from 'quasar'
import api from 'src/services/KrivusService'
import { phaseName, displayDate, apiError, canRelease } from './journey'

const props = defineProps({ client: { type: Object, required: true }, documents: { type: Array, required: true } })
const emit = defineEmits(['refresh'])
const $q = useQuasar()
const published = computed(() => props.documents.filter(doc => doc.entrega))
const available = computed(() => props.documents.filter(doc => !doc.entrega && doc.fase && canRelease(doc)))
const selected = computed(() => available.value.filter(doc => selection.value.includes(doc.id)))
const portalUrl = computed(() => window.location.origin + '/portal/' + props.client.portal_token)
const selection = ref([])
const show = ref(false)
const preview = ref(null)
const confirming = ref(false)
const confirmation = ref({})
const titles = new Map()
const externalTitle = ref('')
const checked = ref(false)
const saving = ref(false)
const loading = ref(false)
const error = ref('')
const pdf = ref('')
let request = 0

async function copy() {
  try {
    await copyToClipboard(portalUrl.value)
    $q.notify({ type: 'positive', message: 'Link copiado.' })
  } catch {
    error.value = 'Selecione o endereço e copie manualmente.'
  }
}

function back() {
  titles.set(preview.value.id, externalTitle.value)
  closePreview()
}
function closePreview() {
  request++
  if (pdf.value) URL.revokeObjectURL(pdf.value)
  pdf.value = ''
  preview.value = null
  checked.value = false
  error.value = ''
}
function reset() {
  titles.clear()
  closePreview()
  selection.value = []
  confirming.value = false
}
onBeforeUnmount(reset)

async function view(doc) {
  if (preview.value) titles.set(preview.value.id, externalTitle.value)
  const title = titles.get(doc.id) ?? doc.titulo
  closePreview()
  const active = request
  preview.value = doc
  externalTitle.value = title
  loading.value = true
  try {
    const { data } = await api.downloadDocumentPdf(props.client.slug, doc.id)
    if (active === request) pdf.value = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }))
  } catch {
    if (active === request) error.value = 'Não foi possível conferir o documento. Tente novamente.'
  } finally {
    if (active === request) loading.value = false
  }
}

function confirm(action, doc) {
  const title = externalTitle.value.trim()
  const messages = {
    release: ['Liberar no portal', '“' + title + '” · v' + doc?.versao + ' ficará acessível a quem tem o link. A edição liberada anterior desta série será substituída.'],
    revoke: ['Revogar acesso', '“' + doc?.entrega?.titulo + '” deixará de abrir no portal e por links diretos. Cópias baixadas permanecem disponíveis.'],
    rotate: ['Substituir link', 'O endereço atual deixará de funcionar imediatamente. As entregas continuam no novo endereço.'],
  }
  confirmation.value = { action, doc, title: messages[action][0], message: messages[action][1] }
  confirming.value = true
}

async function apply() {
  const { action, doc } = confirmation.value
  const slug = props.client.slug
  saving.value = true
  error.value = ''
  try {
    if (action === 'release') await api.releaseDocument(slug, doc, externalTitle.value.trim())
    if (action === 'revoke') await api.revokeDocument(slug, doc.id)
    if (action === 'rotate') await api.regenerateToken(slug)
    emit('refresh')
    show.value = false
    $q.notify({ type: 'positive', message: 'Portal atualizado.' })
  } catch (e) {
    error.value = apiError(e, 'Falha ao atualizar o portal. Confira a versão atual e tente novamente.')
  } finally {
    saving.value = false
    confirming.value = false
  }
}
function open(doc) {
  reset()
  show.value = true
  if (doc && available.value.some(item => item.id === doc.id)) {
    selection.value = [doc.id]
    view(doc)
  }
}
defineExpose({ open })
</script>

<style scoped>
.deliveries { width: 820px; max-width: 96vw; overflow-wrap: anywhere; color: #11283c; }
h2, h3 { font: 700 20px/1.3 Manrope, sans-serif; margin: 0; letter-spacing: -.03em; }
h3 { font-size: 17px; }
.item { display: flex; align-items: center; gap: 12px; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #dfe6e9; }
small, p { display: block; color: #526979; margin-top: 5px; }
.viewer { border: 1px solid #dfe6e9; border-radius: 12px; overflow: hidden; }
.intro { padding: 18px 24px; color: white; background: #11283c; }
.intro strong { font-size: 22px; }
iframe { display: block; border: none; width: 100%; height: 44vh; }
.notice { padding:14px; display:flex; gap:10px; align-items:center; background:#ecf6f3; color:#15594d; border-radius:12px; }
.pick { padding:6px 12px 6px 0; border-radius:10px; border:1px solid transparent; }
.pick:hover { background:#f1f6f8; }
.chosen,.chosen:hover { background:#fff3f8; border-color:#edc1d5; }
.pick small { margin:0; }
h3 small { font:600 13px Manrope; letter-spacing:0; }
@media(max-width:500px){ .pick { flex-wrap:wrap; gap:0; } .pick small { margin-left:40px; } }
.top,.bottom { position:sticky; z-index:2; background:white; }
.top { top:0; }
.bottom { bottom:0; padding-top:10px; border-top:1px solid #dee6ec; }
@media(max-width:600px){ .deliveries { max-width:100vw; } h2 { font-size:18px; } }
</style>
