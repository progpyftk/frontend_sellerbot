<template>
  <section class="kr-surface procedures">
    <header>
      <div><h3>Procedimentos</h3><p>Cada cliente recebe a própria cópia, com logo e dados dele.</p></div>
      <q-btn v-if="pendingCodes().length" unelevated no-caps color="primary" icon="library_add" label="Aplicar procedimentos" @click="prepare()" />
    </header>
    <q-linear-progress v-if="loading && !rows.length" indeterminate aria-label="Carregando procedimentos" />
    <p v-else-if="failed" role="alert" class="pad">Não foi possível carregar os procedimentos.
      <q-btn flat no-caps color="primary" label="Tentar novamente" @click="$emit('reload')" /></p>
    <p v-else-if="!rows.length" class="pad">A biblioteca ainda não tem procedimentos. Crie um em Modelos.</p>
    <div v-for="track in byTrack(rows)" :key="track.value" class="track">
      <div class="track-head">
        <h4>{{ track.label }}</h4>
        <span>{{ active(track.items) }} de {{ track.items.length }} em vigor</span>
        <q-btn v-if="missing(track.items).length" flat dense no-caps color="primary" label="Aplicar trilha" :aria-label="'Aplicar trilha ' + track.label"
          @click="prepare(missing(track.items))" />
      </div>
      <div v-for="row in track.items" :key="row.codigo" class="row-item">
        <code>{{ row.codigo }}</code>
        <button v-if="row.documento" class="name" @click="$emit('open-document', row.documento.id)">{{ row.nome }}</button>
        <span v-else class="name muted">{{ row.nome }}</span>
        <div class="state">
          <span v-if="!row.documento" class="pill">Não aplicado</span>
          <span v-else class="pill" :class="row.documento.status === 'finalizado' ? 'ok' : 'wait'">
            {{ row.documento.status === 'finalizado' ? 'Em vigor' : 'Rascunho' }} · v{{ row.documento.versao }}</span>
          <span v-if="row.documento?.no_portal" class="pill portal">Liberado</span>
          <button v-if="row.documento?.desatualizado" class="pill late" @click="prepare([row.codigo])">Biblioteca mudou · Atualizar</button>
        </div>
        <div class="tools">
          <template v-if="row.documento">
            <q-btn v-if="releasable(row)" flat round icon="ios_share" :aria-label="'Liberar ' + row.nome + ' para o cliente'" @click="$emit('release', row.documento.id)">
              <q-tooltip>Liberar para o cliente</q-tooltip></q-btn>
            <q-btn flat round icon="history" :aria-label="'Versões de ' + row.nome" @click="history(row)"><q-tooltip>Versões</q-tooltip></q-btn>
          </template>
        </div>
      </div>
    </div>

    <KrivusVersions ref="versions">
      <template #default="{ row, close }">
        <q-btn flat dense no-caps color="primary" label="Abrir" :aria-label="'Abrir versão ' + row.versao" @click="close(); $emit('open-document', row.id)" />
      </template>
    </KrivusVersions>

    <q-dialog v-model="applying" :persistent="saving" :maximized="$q.screen.lt.sm" aria-label="Aplicar procedimentos">
      <q-card class="kr-dialog apply">
        <q-form @submit="apply">
          <header>
            <div><small>{{ client.nome }}</small><h2>Aplicar procedimentos</h2></div>
            <q-btn flat round icon="close" aria-label="Fechar" :disable="saving" v-close-popup />
          </header>
          <div class="body">
            <fieldset v-for="track in byTrack(selectable)" :key="track.value">
              <legend>{{ track.label }}</legend>
              <q-checkbox v-for="row in track.items" :key="row.codigo" v-model="chosen" :val="row.codigo" color="primary" dense
                :label="row.codigo + ' · ' + row.nome + (row.documento ? ' (atualizar para a versão ' + row.versao_biblioteca + ' da biblioteca)' : '')" />
            </fieldset>
            <p v-if="updating.length" class="warning" role="status">
              Atualizar abre uma versão nova com o texto da biblioteca. As adaptações feitas para {{ client.nome }} ficam só na versão anterior, no histórico.
            </p>
            <q-linear-progress v-if="templates === null && !templatesFailed" indeterminate aria-label="Carregando campos" />
            <p v-if="templatesFailed" role="alert">Não foi possível carregar os campos.
              <q-btn flat no-caps color="primary" label="Tentar novamente" @click="loadTemplates" /></p>
            <template v-if="fields.length">
              <h3>Dados usados nos textos</h3>
              <div class="fields">
                <q-input v-for="field in fields" :key="field.name" v-model="values[field.name]" outlined dense
                  :label="field.label" :hint="field.hint" maxlength="200" />
              </div>
              <p>O que ficar em branco continua marcado no rascunho para você completar na revisão.</p>
            </template>
            <p v-if="error" class="text-negative" role="alert">{{ error }}</p>
          </div>
          <q-card-actions align="right">
            <q-btn flat no-caps label="Cancelar" :disable="saving" v-close-popup />
            <q-btn unelevated no-caps color="primary" type="submit" label="Criar rascunhos" :loading="saving" :disable="!chosen.length || templates === null" />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useQuasar } from 'quasar'
import api from 'src/services/KrivusService'
import { buildWizardFields } from 'src/utils/krivusVariables'
import KrivusVersions from './KrivusVersions.vue'
import { apiError, canRelease } from './journey'
import { applySummary, byTrack } from './training'

const props = defineProps({
  client: { type: Object, required: true },
  documents: { type: Array, default: () => [] },
  rows: { type: Array, default: () => [] },
  loading: Boolean,
  failed: Boolean,
})
const emit = defineEmits(['reload', 'refresh', 'open-document', 'release'])
const $q = useQuasar()
const versions = ref(null)
const applying = ref(false)
const saving = ref(false)
const error = ref('')
const chosen = ref([])
const values = ref({})
const templates = ref(null)
const templatesFailed = ref(false)

const missing = items => items.filter(row => !row.documento).map(row => row.codigo)
const active = items => items.filter(row => row.documento?.status === 'finalizado').length
const selectable = computed(() => props.rows.filter(row => !row.documento || row.documento.desatualizado))
const pendingCodes = () => selectable.value.map(row => row.codigo)
const updating = computed(() => selectable.value.filter(row => row.documento && chosen.value.includes(row.codigo)))
const fields = computed(() => {
  const names = (templates.value || []).filter(t => chosen.value.includes(t.codigo)).flatMap(t => t.variables || [])
  return buildWizardFields([...new Set(names)]).docFields
})
function releasable(row) {
  const doc = props.documents.find(d => d.id === row.documento.id)
  return !!doc && !row.documento.no_portal && canRelease(doc)
}

function history(row) {
  versions.value.open(row.codigo + ' · ' + row.nome, () => api.getDocumentVersions(props.client.slug, row.documento.id))
}
async function loadTemplates() {
  templatesFailed.value = false
  templates.value = null
  try {
    templates.value = (await api.getTemplates()).data.filter(t => t.tipo === 'pop')
  } catch {
    templatesFailed.value = true
  }
}
// Sem escolha explícita entram só os que faltam: atualizar descarta adaptações e pede um clique próprio.
function prepare(codes = missing(props.rows)) {
  chosen.value = [...codes]
  error.value = ''
  applying.value = true
  return loadTemplates()
}
async function apply() {
  if (saving.value || !chosen.value.length || !templates.value) return
  saving.value = true
  error.value = ''
  const variables = {}
  for (const { name } of fields.value) if (values.value[name]?.trim()) variables[name] = values.value[name].trim()
  try {
    const { data } = await api.applyProcedures(props.client.slug, {
      codigos: chosen.value, variables, atualizar: updating.value.length > 0,
    })
    applying.value = false
    emit('refresh')
    $q.notify({ type: 'positive', message: applySummary(data) })
  } catch (e) {
    error.value = apiError(e, 'Não foi possível aplicar os procedimentos.')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.procedures { overflow: hidden; }
.procedures > header, .apply header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
.procedures > header { padding: 18px 20px; }
h3 { font-size: 19px; font-weight: 750; letter-spacing: -.04em; line-height: 1.2; margin: 0; }
p { color: #526979; font-size: 13px; margin: 4px 0 0; }
.pad { padding: 0 20px 18px; }
.track-head { display: flex; align-items: center; gap: 12px; padding: 9px 20px; background: #f6f8fa; border-top: 1px solid #e3eaef; min-height: 46px; }
h4 { font-size: 14px; font-weight: 750; line-height: 1.3; margin: 0; }
.track-head span { color: var(--kr-muted); font-size: 12px; flex: 1; }
.row-item { display: grid; grid-template-columns: 56px minmax(0, 1fr) auto 92px; align-items: center; gap: 10px; padding: 5px 12px 5px 20px; border-top: 1px solid #edf1f4; min-height: 54px; }
code { font: 700 12px Manrope, sans-serif; font-variant-numeric: tabular-nums; color: #526979; }
.name { font: inherit; font-weight: 700; text-align: left; background: none; border: 0; padding: 0; min-height: 44px; color: inherit; cursor: pointer; overflow-wrap: anywhere; }
.name.muted { color: var(--kr-muted); font-weight: 600; cursor: default; min-height: 0; }
button.name:hover { color: var(--kr-wine); }
.state { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
.pill { font: inherit; font-size: 12px; font-weight: 700; padding: 4px 9px; border: 0; border-radius: 6px; background: #edf1f4; color: #526979; }
.pill.ok { background: #ddf3eb; color: #006957; }
.pill.wait { background: #fff0ce; color: #80540a; }
.pill.portal { background: #deecfa; color: #265487; }
.pill.late { background: #fbe5ef; color: #8b2652; cursor: pointer; }
.tools { display: flex; justify-content: flex-end; color: #526979; }
.apply { width: 680px; max-width: 96vw; color: #10283a; }
.apply header { padding: 18px 22px 10px; flex-wrap: nowrap; }
.apply header small { color: #526979; }
.apply h2 { font: 800 21px/1.3 Manrope, sans-serif; letter-spacing: -.03em; margin: 2px 0 0; }
.apply h3 { font-size: 16px; }
.body { display: grid; gap: 16px; padding: 6px 22px 16px; }
fieldset { display: grid; gap: 10px; border: 0; padding: 0; margin: 0; }
legend { font-weight: 750; margin-bottom: 10px; }
.fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr)); gap: 14px; }
.warning { padding: 12px; border-radius: 10px; background: #fff3df; color: #774109; margin: 0; }
@media (max-width: 650px) {
  .row-item { grid-template-columns: 48px minmax(0, 1fr) auto; padding: 8px 8px 8px 14px; }
  .state { grid-column: 2; grid-row: 2; justify-content: flex-start; }
  .tools { grid-column: 3; grid-row: 1 / 3; flex-direction: column; }
  .track-head, .procedures > header { padding-inline: 14px; }
  .body, .apply header { padding-inline: 14px; }
}
</style>
