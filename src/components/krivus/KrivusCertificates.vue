<template>
  <section class="kr-surface certificates">
    <header>
      <div><h3>Termos de certificação</h3><p>Prova de que cada colaborador foi treinado, na versão exata do procedimento.</p></div>
      <q-btn unelevated no-caps color="primary" icon="workspace_premium" label="Emitir termos" :disable="!options.length" @click="issue" />
    </header>
    <p v-if="!options.length" class="pad">Finalize ao menos um procedimento deste cliente para emitir termos.</p>
    <div v-if="items.length" class="kr-filters">
      <q-input v-model="search" outlined dense clearable type="search" label="Buscar pessoa, função ou procedimento"><template #prepend><q-icon name="search" /></template></q-input>
      <q-select v-model="status" outlined dense emit-value map-options label="Situação" :options="statusOptions" />
    </div>
    <q-linear-progress v-if="loading && !items.length" indeterminate aria-label="Carregando termos" />
    <p v-else-if="failed" role="alert" class="pad">Não foi possível carregar os termos.
      <q-btn flat no-caps color="primary" label="Tentar novamente" @click="$emit('reload')" /></p>
    <p v-else-if="!items.length && options.length" class="pad">Nenhum termo emitido.</p>
    <p v-else-if="items.length && !filtered.length" class="pad" role="status">Nenhum termo neste filtro.</p>
    <article v-for="item in filtered" :key="item.id" :class="{ off: item.situacao === 'cancelado' }">
      <div class="who">
        <strong>{{ item.colaborador }}</strong>
        <small>{{ item.funcao }} · {{ item.codigo }}</small>
      </div>
      <div class="what">
        <span class="docs">{{ item.procedimentos.map(p => (p.codigo || p.titulo) + ' v' + p.versao).join(', ') }}</span>
        <small>Treinado em {{ displayDate(item.treinado_em) }} · {{ duration(item.carga_horaria_minutos) }} · por {{ item.instrutor }}</small>
        <small v-if="item.assinado_em">Assinado em {{ displayDate(item.assinado_em) }}<template v-if="item.evidencia_por"> · anexado por {{ item.evidencia_por }}</template></small>
        <small v-if="item.motivo_cancelamento">Motivo: {{ item.motivo_cancelamento }}</small>
      </div>
      <span class="pill" :class="situations[item.situacao]?.tone">{{ situations[item.situacao]?.label || item.situacao }}
        <q-tooltip v-if="situations[item.situacao]?.help">{{ situations[item.situacao].help }}</q-tooltip></span>
      <div class="tools">
        <template v-if="item.situacao === 'aguardando_assinatura'">
          <q-btn flat dense no-caps color="primary" label="Baixar" icon="download" :aria-label="'Baixar termo de ' + item.colaborador" :loading="busy === item.id" @click="download(item)" />
          <q-btn outline dense no-caps color="primary" label="Anexar assinado" :aria-label="'Anexar termo assinado de ' + item.colaborador" @click="dialog.open('evidence', item)" />
        </template>
        <q-btn v-else-if="item.assinado_em" flat dense no-caps color="primary" icon="verified" label="Baixar assinado"
          :aria-label="'Baixar termo assinado de ' + item.colaborador" :loading="busy === item.id" @click="download(item, true)" />
        <q-btn v-if="item.situacao !== 'cancelado'" flat round icon="more_horiz" :aria-label="'Mais ações para ' + item.colaborador">
          <q-menu>
            <q-list>
              <q-item v-if="item.assinado_em" v-close-popup clickable @click="download(item)"><q-item-section>Baixar termo original</q-item-section></q-item>
              <q-item v-if="!item.assinado_em" v-close-popup clickable @click="remove(item)"><q-item-section>Excluir termo</q-item-section></q-item>
              <q-item v-close-popup clickable @click="dialog.open('cancel', item)"><q-item-section class="text-negative">Cancelar termo</q-item-section></q-item>
            </q-list>
          </q-menu>
        </q-btn>
      </div>
    </article>
    <KrivusCertificateDialog ref="dialog" :client="client" :options="options" @saved="$emit('reload')" />
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useQuasar } from 'quasar'
import api from 'src/services/KrivusService'
import { normalizeSearch } from 'src/utils/krivusVariables'
import KrivusCertificateDialog from './KrivusCertificateDialog.vue'
import { saveBlob } from './downloadPdf'
import { apiError, displayDate } from './journey'
import { duration, situations } from './training'

const props = defineProps({
  client: { type: Object, required: true },
  options: { type: Array, default: () => [] },
  items: { type: Array, default: () => [] },
  loading: Boolean,
  failed: Boolean,
})
const emit = defineEmits(['reload'])
const $q = useQuasar()
const dialog = ref(null)
const search = ref('')
const status = ref('all')
const busy = ref(null)
const statusOptions = [{ value: 'all', label: 'Todas' }, ...Object.entries(situations).map(([value, s]) => ({ value, label: s.label }))]
const filtered = computed(() => props.items.filter(item => (status.value === 'all' || item.situacao === status.value) &&
  normalizeSearch([item.colaborador, item.funcao, item.codigo, ...item.procedimentos.map(p => p.titulo)].join(' ')).includes(normalizeSearch(search.value))))

function issue() {
  dialog.value.open('issue', {}, { instrutor: props.items[0]?.instrutor })
}
const extensions = { 'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png' }
async function download(item, signed = false) {
  if (busy.value) return
  busy.value = item.id
  try {
    const { data } = await (signed ? api.getTrainingEvidence : api.downloadTraining)(props.client.slug, item.id)
    saveBlob(data, item.codigo + ' ' + item.colaborador + (signed ? ' assinado' + (extensions[item.evidencia_tipo] || '') : '.pdf'))
  } catch {
    $q.notify({ type: 'negative', message: 'Não foi possível baixar o termo.' })
  } finally {
    busy.value = null
  }
}
function remove(item) {
  $q.dialog({
    title: 'Excluir termo?', message: 'O termo ' + item.codigo + ' de ' + item.colaborador + ' ainda não foi assinado e será apagado.',
    ok: { label: 'Excluir', color: 'negative', noCaps: true }, cancel: { label: 'Voltar', flat: true, noCaps: true }, focus: 'cancel',
  }).onOk(async () => {
    try {
      await api.deleteTraining(props.client.slug, item.id)
      emit('reload')
      $q.notify({ type: 'positive', message: 'Termo excluído.' })
    } catch (e) {
      $q.notify({ type: 'negative', message: apiError(e, 'Não foi possível excluir o termo.') })
    }
  })
}
</script>

<style scoped>
header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; padding: 18px 20px; }
h3 { font-size: 19px; font-weight: 750; letter-spacing: -.04em; line-height: 1.2; margin: 0; }
p { color: var(--kr-muted); font-size: 13px; margin: 4px 0 0; }
.pad { padding: 0 20px 18px; }
.certificates .kr-filters { padding: 0 20px; margin-bottom: 14px; }
article { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr) 160px 290px; gap: 14px; align-items: center; padding: 12px 12px 12px 20px; border-top: 1px solid #edf1f4; overflow-wrap: anywhere; }
article.off { color: var(--kr-muted); }
small { display: block; color: var(--kr-muted); font-size: 12px; }
.docs { font-size: 13px; font-weight: 650; }
.pill { font-size: 12px; font-weight: 700; padding: 4px 9px; border-radius: 6px; background: #edf1f4; color: #526979; justify-self: start; }
.pill.ok { background: #ddf3eb; color: #006957; }
.pill.wait { background: #fff0ce; color: #80540a; }
.pill.late { background: #fbe5ef; color: #8b2652; }
.tools { display: flex; align-items: center; justify-content: flex-end; gap: 6px; flex-wrap: wrap; }
.tools .q-btn { min-height: 40px; }
.tools .q-btn--outline { padding-inline: 10px; }
@media (max-width: 1000px) {
  article { grid-template-columns: minmax(0, 1fr) auto; gap: 8px 12px; }
  .pill { grid-column: 2; grid-row: 1; }
  .what, .tools { grid-column: 1 / -1; }
  .tools { justify-content: flex-start; }
}
@media (max-width: 650px) {
  header, article { padding-inline: 14px; }
  .certificates .kr-filters { padding-inline: 14px; }
}
</style>
