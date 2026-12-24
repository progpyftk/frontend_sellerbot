<template>
  <q-dialog v-model="visible" :persistent="saving" aria-labelledby="action-title">
    <q-card class="invoice-action" v-if="invoice">
      <q-form @submit="save" @input="error = ''">
        <q-card-section class="fields">
          <div class="row items-center justify-between">
            <h2 class="text-h6 q-ma-none" id="action-title">{{ cancel ? 'Cancelar cobrança' : 'Nota fiscal' }}</h2>
            <q-btn flat round dense icon="close" aria-label="Fechar" :disable="saving" v-close-popup />
          </div>
          <div class="identity">
            <div>
              <b>{{ invoice.client_nome }}</b>
              <small>{{ invoice.descricao || (invoice.tipo === 'setup' ? 'Implantação' : 'Mensalidade') }}</small>
              <small>Vencimento · {{ formatDate(invoice.data_vencimento) }}</small>
            </div>
            <strong>{{ formatCurrency(invoice.valor) }}</strong>
          </div>
          <template v-if="cancel">
            <p>O valor sairá do saldo em aberto. A cobrança e o motivo ficarão no histórico.</p>
            <p v-if="invoice.tipo === 'mensalidade'">A geração mensal não recriará esta fatura.</p>
            <p v-if="invoice.nf_numero || invoice.documento_nf">A nota fiscal vinculada continuará registrada.</p>
            <q-input v-model="reason" outlined label="Motivo do cancelamento" type="textarea" rows="3" maxlength="300"
              counter autofocus :readonly="saving" :rules="[v => !!v.trim() || 'Informe o motivo.']" />
          </template>
          <template v-else>
            <p>Registre uma nota já emitida. O sistema não emite nem envia a nota ao cliente.</p>
            <div class="dates">
              <q-input v-model="number" label="Número da nota" outlined maxlength="40" autofocus
                :readonly="saving" hide-bottom-space :rules="[v => !!v.trim() || 'Informe o número.']" />
              <q-input v-model="date" label="Data de emissão" type="date" outlined stack-label :max="today"
                :readonly="saving" hide-bottom-space :rules="[v => !!v && v <= today || 'Escolha hoje ou uma data anterior.']" />
            </div>
            <q-select v-model="documentId" label="Nota no acervo (opcional)" outlined map-options emit-value
              :options="options" :loading="loading" :disable="loading || failed || saving" clearable>
              <template #no-option><q-item><q-item-section>Nenhuma nota finalizada neste acervo.</q-item-section></q-item></template>
            </q-select>
            <div v-if="failed" role="alert">Acervo indisponível. O vínculo atual será preservado.
              <q-btn no-caps flat color="primary" label="Tentar novamente" @click="loadDocuments" />
            </div>
            <div class="tools" v-else>
              <q-btn v-if="selected" flat no-caps icon="visibility" label="Conferir nota" color="primary"
                :disable="!editor || saving" @click="editor.open(selected)" />
              <q-btn outline no-caps icon="add" label="Adicionar ao acervo" color="primary" :disable="!editor || loading || saving" @click="addDocument" />
            </div>
            <small v-if="invoice.documento_nf && !documentId">Salvar removerá o vínculo. O arquivo continuará no acervo.</small>
            <small v-else-if="!notice">Somente notas fiscais finalizadas deste cliente. Os arquivos ficam privados.</small>
            <p v-if="notice" role="status">{{ notice }}</p>
          </template>
          <p v-if="error" class="text-negative" role="alert">{{ error }}</p>
        </q-card-section>
        <q-card-actions align="right" class="q-pa-md">
          <q-btn no-caps flat :label="cancel ? 'Manter cobrança' : 'Voltar'" :disable="saving" v-close-popup />
          <q-btn no-caps unelevated :color="cancel ? 'negative' : 'primary'" :label="cancel ? 'Confirmar cancelamento' : 'Salvar nota'"
            type="submit" :loading="saving" :disable="loading" />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-dialog>
  <KrivusDocumentDialog v-if="invoice && visible && !cancel" ref="editor" :documents="documents" @refresh="added"
    :client="{ slug: invoice.client_slug, nome: invoice.client_nome }" />
</template>

<script setup>
import { defineAsyncComponent, ref, computed } from 'vue'
import { useQuasar } from 'quasar'
import KrivusService from 'src/services/KrivusService'
import { apiError, datesFromToday } from './journey'
import { formatCurrency, formatDate } from './billing'

const KrivusDocumentDialog = defineAsyncComponent(() => import('./KrivusDocumentDialog.vue'))
const emit = defineEmits(['saved'])
const $q = useQuasar()
const visible = ref(false)
const invoice = ref(null)
const cancel = ref(false)
const saving = ref(false)
const loading = ref(false)
const failed = ref(false)
const reason = ref('')
const error = ref('')
const notice = ref('')
const today = ref('')
const number = ref('')
const date = ref('')
const documentId = ref(null)
const documents = ref([])
const editor = ref(null)
let request = 0

const eligible = doc => doc.tipo === 'nf' && doc.status === 'finalizado' && !doc.arquivado
const selected = computed(() => documents.value.find(doc => doc.id === documentId.value && eligible(doc)))
const options = computed(() => {
  const items = documents.value.filter(eligible).map(d => ({ label: d.titulo + ' · v' + d.versao, value: d.id }))
  const linked = invoice.value?.documento_nf
  if (linked && !items.some(d => d.value === linked)) items.push({ label: 'Nota vinculada fora do acervo ativo', value: linked })
  return items
})

function open(row, action) {
  request++
  invoice.value = row
  cancel.value = action === 'cancel'
  error.value = notice.value = reason.value = ''
  number.value = row.nf_numero || ''
  date.value = row.nf_emitida_em || ''
  today.value = datesFromToday()[0].value
  documentId.value = row.documento_nf || null
  documents.value = []
  loading.value = failed.value = false
  visible.value = true
  if (!cancel.value) loadDocuments()
}

async function loadDocuments() {
  const id = ++request
  loading.value = true
  failed.value = false
  try {
    const { data } = await KrivusService.getDocuments(invoice.value.client_slug)
    if (request === id) documents.value = data
  } catch {
    if (request === id) failed.value = true
  } finally {
    if (request === id) loading.value = false
  }
}

function addDocument() {
  editor.value.create('acompanhamento', null, { tipo: 'nf', titulo: ('Nota fiscal ' + number.value.trim()).trim() })
}

function added(doc) {
  if (eligible(doc)) {
    documentId.value = doc.id
    notice.value = 'Documento no acervo. Salve a nota para vincular à cobrança.'
  } else notice.value = 'Documento salvo no acervo. Para vincular, escolha uma nota fiscal finalizada.'
  loadDocuments()
}

async function save() {
  if (saving.value || loading.value) return
  saving.value = true
  error.value = ''
  const { client_slug: slug, id } = invoice.value
  try {
    if (cancel.value) await KrivusService.cancelInvoice(slug, id, reason.value.trim())
    else {
      const data = { nf_numero: number.value.trim(), nf_emitida_em: date.value }
      if (documentId.value !== invoice.value.documento_nf) data.documento_nf = documentId.value
      await KrivusService.registerFiscalNote(slug, id, data)
    }
    visible.value = false
    emit('saved')
    $q.notify({ type: 'positive', timeout: 1800, message: cancel.value ? 'Cobrança cancelada.' : 'Nota fiscal registrada.' })
  } catch (err) {
    error.value = apiError(err, 'Não foi possível salvar. Confira os dados e tente novamente.')
  } finally {
    saving.value = false
  }
}

defineExpose({ open })
</script>

<style scoped>
.invoice-action { width: min(540px,95vw); color: #10283a; overflow-wrap: anywhere; }
.fields { display: grid; grid-template-columns: minmax(0,1fr); gap: 16px; }
.identity, .tools { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
.identity { padding: 14px; background: #f3f6fa; border-radius: 12px; }
strong { font-size: 20px; letter-spacing: -.035em; }
small, p { display: block; margin: 0; color: #516575; line-height: 1.55; }
small { font-size: 13px; }
.dates { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); align-items: start; gap: 12px; }
@media (max-width: 460px) {
  .dates { grid-template-columns: minmax(0,1fr); }
  .q-card__actions { gap: 6px; }
  .q-card__actions .q-btn { width: 100%; margin: 0; }
}
</style>
