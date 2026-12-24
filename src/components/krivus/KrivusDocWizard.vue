<template>
  <q-dialog :maximized="$q.screen.lt.sm" :model-value="model" :persistent="!!action" @update:model-value="close" @hide="reset" :aria-label="headerTitle">
    <q-card class="kr-dialog wizard-card" :aria-busy="!!action">
      <q-card-section class="top">
        <div class="col">
          <small>{{ client?.nome }} · {{ phaseName(documentPhase) }}</small>
          <h2 ref="heading" tabindex="-1" aria-live="polite">{{ headerTitle }}</h2>
        </div>
        <q-btn flat round icon="close" aria-label="Fechar" :disable="!!action" @click="close" />
      </q-card-section>
      <ol class="steps" aria-label="Criação do documento">
        <li v-for="(label, key, i) in steps" :key="key" :aria-current="step === key ? 'step' : undefined"
          :class="{ done: i < stepIndex }">
          <q-icon v-if="i < stepIndex" name="check" /> <span v-else>{{ i + 1 }}</span>{{ label }}
        </li>
      </ol>
      <q-card-section :key="step" class="panel" :inert="!!action">
        <template v-if="step === 'pick'">
          <div v-if="!templates.length">
            Ainda não há modelos para escolher.
            <q-btn flat no-caps label="Criar modelo" color="primary" :to="{ name: 'krivus-templates' }" />
          </div>
          <q-input v-if="templates.length > 4" v-model="search" outlined dense clearable type="search"
            class="q-mb-md" label="Buscar por nome ou finalidade">
            <template #prepend><q-icon name="search" /></template>
          </q-input>
          <p v-if="templates.length && !filtered.length" role="status">Nenhum modelo encontrado. Tente outro nome.</p>
          <q-list>
            <q-item v-for="t in filtered" :key="t.id" clickable :active="template?.id === t.id" @click="pickTemplate(t)">
              <q-item-section avatar><q-icon name="description" /></q-item-section>
              <q-item-section>
                <q-item-label>{{ t.nome }}</q-item-label>
                <q-item-label caption>{{ typeLabel(t.tipo) }} · Versão {{ t.versao }} · {{ t.variables?.length || 0 }} {{ t.variables?.length === 1 ? 'campo' : 'campos' }}</q-item-label>
              </q-item-section>
              <q-item-section side><q-icon name="chevron_right" /></q-item-section>
            </q-item>
          </q-list>
        </template>

        <q-form v-else-if="step === 'form'" id="prepare-document" @submit.prevent="generate">
          <div class="choice">
            <q-icon name="description" size="22px" /><strong class="col">{{ template.nome }}</strong>
            <q-btn v-if="templates.length > 1" flat no-caps label="Trocar" @click="step = 'pick'" />
          </div>
          <q-select v-model="chosenPhase" outlined dense emit-value map-options class="q-mt-md"
            label="Salvar na etapa" :options="phaseOptions" :disable="!!milestoneId || dependent" />
          <section v-if="dependent" class="origin">
            <q-linear-progress v-if="loadingOrigins" indeterminate aria-label="Buscando contratos" />
            <p v-else-if="originFailed" role="alert" class="notice warning">
              Não foi possível carregar os contratos.
              <q-btn flat no-caps label="Tentar novamente" @click="loadOrigins" />
            </p>
            <p v-else-if="!origins.length" role="status" class="notice warning">
              Primeiro, finalize um contrato ou termo de adesão no acervo de {{ client.nome }}.
              <q-btn v-if="!documents" flat no-caps label="Abrir acervo" icon-right="arrow_forward"
                :to="{ name: 'krivus-client', params: { slug: client.slug }, query: { aba: 'documentos', fase: 'contrato' } }" />
            </p>
            <q-select v-else :model-value="originId" @update:model-value="selectedOrigin = $event"
              outlined label="Contrato de origem" emit-value map-options :options="origins"
              :hint="origins.length > 1 ? 'Escolha o contrato a que este documento se refere.' : 'Único contrato finalizado no acervo atual.'" />
          </section>
          <template v-if="!dependent || origins.length">
            <template v-for="group in groups" :key="group.label">
              <section v-if="group.items.length">
                <h3>{{ group.label }}</h3>
                <p v-if="group.hint">{{ group.hint }}</p>
                <div class="fields">
                  <q-input v-for="f in group.items" :key="f.name" v-model="values[f.name]"
                    :label="f.label" :hint="f.hint || (f.type === 'currency' ? 'Exemplo 1.250,00' : undefined)"
                    :class="{ wide: f.type === 'textarea' || f.clientField === 'endereco' }"
                    :prefix="f.type === 'currency' ? 'R$' : undefined"
                    :type="['textarea', 'date', 'month'].includes(f.type) ? f.type : 'text'" :autogrow="f.type === 'textarea'"
                    :stack-label="['date', 'month'].includes(f.type)"
                    :inputmode="f.type === 'number' ? 'numeric' : f.type === 'currency' ? 'decimal' : 'text'"
                    :maxlength="limits[f.clientField]" :rules="[value => validate(f, value)]"
                    outlined dense lazy-rules hide-bottom-space />
                </div>
              </section>
            </template>
            <section v-if="fields.autoVars.length">
              <h3>Campos automáticos</h3>
              <div class="auto-fields">
                <span v-for="field in fields.autoVars" :key="field.name">{{ field.label }}</span>
              </div>
            </section>
            <p class="notice"><q-icon name="lock_outline" size="17px" /> O rascunho ficará privado no acervo. Complete os campos pendentes na revisão.</p>
          </template>
        </q-form>

        <template v-else>
          <q-input v-model="doc.titulo" label="Título do documento" maxlength="200" outlined dense
            :error="!validTitle" error-message="Informe um título com até 200 caracteres." hide-bottom-space />
          <TipTapEditor v-model="doc.content" class="q-mt-md" />
          <p class="notice" :class="{ warning: hint }" role="status">
            {{ hint || 'O documento continua privado depois de finalizado. Para editá-lo, crie uma revisão.' }}
          </p>
        </template>
      </q-card-section>

      <div v-if="error" role="alert" class="text-negative q-px-md q-py-sm">{{ error }}</div>
      <q-card-actions align="right" class="actions">
        <template v-if="step === 'review'">
          <q-btn flat no-caps color="primary" icon="download" :label="dirty ? 'Salvar e baixar PDF' : 'Baixar PDF'"
            :disable="!canSave || !!action" :loading="action === 'pdf'" @click="save('pdf')" />
          <q-space />
          <q-btn flat no-caps label="Salvar rascunho" :disable="!canSave || !!action" :loading="action === 'rascunho'" @click="save('rascunho')" />
          <q-btn unelevated no-caps label="Finalizar" color="primary" :disable="!canSave || !!hint || !!action"
            :loading="action === 'finalizado'" @click="save('finalizado')" />
        </template>
        <template v-else>
          <q-btn flat no-caps label="Cancelar" :disable="!!action" @click="close" />
          <q-btn v-if="step === 'form'" type="submit" form="prepare-document" unelevated no-caps color="primary"
            :disable="dependent && !originId" label="Gerar rascunho" icon-right="arrow_forward" :loading="action === 'generate'" />
        </template>
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useQuasar } from 'quasar'
import KrivusService from 'src/services/KrivusService'
import TipTapEditor, { documentText, reviewHint, confirmDiscard } from './TipTapEditor.vue'
import { buildWizardFields, contractOptions, needsContract, normalizeSearch, documentTypes } from 'src/utils/krivusVariables'
import { apiError, phaseName, phaseOptions } from './journey'
import { downloadPdf } from './downloadPdf'

const model = defineModel({ type: Boolean, default: false })
const props = defineProps({
  client: { type: Object, default: null },
  documents: { type: Array, default: null },
  templates: { type: Array, default: () => [] },
  fase: { type: String, default: null },
  milestoneId: { type: [Number, String], default: null },
  presetTipo: { type: String, default: null },
})
const emit = defineEmits(['created', 'client-updated'])
const $q = useQuasar()
const step = ref('pick')
const heading = ref(null)
watch(step, () => heading.value?.focus(), { flush: 'post' })
const template = ref(null)
const search = ref('')
const typeLabel = type => documentTypes.find(t => t.value === type)?.label || type
const filtered = computed(() => props.templates.filter(t =>
  normalizeSearch(t.nome + ' ' + typeLabel(t.tipo)).includes(normalizeSearch(search.value))))
const dependent = computed(() => needsContract(template.value?.tipo))
const chosenPhase = ref(null)
const documentPhase = computed(() => chosenPhase.value || props.fase || props.client?.fase)

function suggestedPhase(kind) {
  if (props.milestoneId) return props.fase || props.client.fase
  if (needsContract(kind)) return 'contrato'
  if (props.fase) return props.fase
  if (['contrato','termo_adesao'].includes(kind)) return 'contrato'
  if (kind === 'proposta') return 'proposta'
  if (['relatorio','termo_entrega','recibo_pagamento','nf','pop'].includes(kind)) return 'acompanhamento'
  return props.client.fase
}
const fetched = ref(null)
const selectedOrigin = ref(null)
const loadingOrigins = ref(false)
const originFailed = ref(false)
const origins = computed(() => contractOptions(fetched.value || props.documents || []))
const originId = computed(() => {
  if (!dependent.value) return undefined
  if (origins.value.length === 1) return origins.value[0].value
  return origins.value.find(o => o.value === selectedOrigin.value)?.value
})
let request = 0
async function loadOrigins() {
  const current = ++request
  loadingOrigins.value = true
  originFailed.value = false
  try {
    const { data } = await KrivusService.getDocuments(props.client.slug)
    if (current === request) fetched.value = data
  } catch {
    if (current === request) originFailed.value = true
  } finally {
    if (current === request) loadingOrigins.value = false
  }
}

const values = ref({})
const doc = ref({})
const action = ref('')
const error = ref('')
const saved = ref('')
const steps = { pick: 'Modelo', form: 'Dados', review: 'Revisão' }
const stepIndex = computed(() => Object.keys(steps).indexOf(step.value))
const headerTitle = computed(() => ({ pick: 'Escolha um modelo', form: 'Prepare o documento', review: 'Revise o rascunho' }[step.value]))
const limits = { razao_social: 200, cnpj: 18, endereco: 300, representante_nome: 120, representante_cargo: 80, representante_cpf: 14 }
const fields = computed(() => buildWizardFields(template.value?.variables))
const groups = computed(() => [
  { label: 'Dados deste documento', hint: 'Estes dados valem só para o texto. O cadastro e as cobranças permanecem iguais.', items: fields.value.docFields },
  { label: 'Cadastro do cliente', hint: 'Ao gerar o rascunho, você também salva as alterações abaixo no cadastro. Deixe em branco para manter o valor atual.', items: fields.value.clientFields },
])
const validTitle = computed(() => !!doc.value.titulo?.trim() && doc.value.titulo.length <= 200)
const canSave = computed(() => validTitle.value && !!documentText(doc.value.content).trim())
const hint = computed(() => reviewHint(doc.value.content))
const snapshot = computed(() => JSON.stringify(step.value === 'review' ? [doc.value.titulo, doc.value.content] : [values.value, selectedOrigin.value, chosenPhase.value]))
const dirty = computed(() => !!saved.value && saved.value !== snapshot.value)

function close() {
  if (!action.value) confirmDiscard($q, dirty.value, () => { model.value = false })
}

function reset() {
  request++
  fetched.value = selectedOrigin.value = null
  loadingOrigins.value = originFailed.value = false
  search.value = ''
  step.value = 'pick'
  template.value = null
  chosenPhase.value = null
  values.value = Object.create(null)
  doc.value = {}
  saved.value = error.value = ''
}

function start() {
  reset()
  const matches = props.templates.filter(t => t.tipo === props.presetTipo)
  if (matches.length === 1) pickTemplate(matches[0])
  else if (props.templates.length === 1) pickTemplate(props.templates[0])
}
defineExpose({ start })

function pickTemplate(t) {
  if (template.value?.id === t.id) {
    step.value = 'form'
    return
  }
  confirmDiscard($q, dirty.value, () => {
    template.value = t
    chosenPhase.value = suggestedPhase(t.tipo)
    error.value = ''
    selectedOrigin.value = null
    if (dependent.value && !fetched.value && !props.documents && !loadingOrigins.value) loadOrigins()
    values.value = Object.create(null)
    const client = props.client || {}
    const defaults = {
      mensalidade: Number(client.mensalidade) > 0 ? Number(client.mensalidade).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '',
      dia_vencimento: client.dia_vencimento ? String(client.dia_vencimento).padStart(2, '0') : '',
      data_inicio: client.data_inicio,
      data_encerramento: client.data_fim,
    }
    for (const f of fields.value.docFields) {
      if (Object.hasOwn(defaults, f.name)) values.value[f.name] = defaults[f.name] || ''
    }
    for (const f of fields.value.clientFields) values.value[f.name] = props.client?.[f.clientField] || ''
    step.value = 'form'
    saved.value = snapshot.value
  })
}

function currency(value) {
  const input = value.replace(/^R\$\s*/i, '')
  if (!/^(?:\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[,.]\d{1,2})?)$/.test(input)) return null
  const [whole, cents = ''] = input.replace(/\.(?=\d{3}(?:[.,]|$))/g, '').split(/[.,]/)
  const reais = whole.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+$)/g, '.')
  return 'R$ ' + reais + ',' + cents.padEnd(2, '0')
}

function validate(field, value) {
  const raw = value?.trim()
  if (!raw) return true
  if (field.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return 'Informe uma data válida.'
  if (field.name === 'dia_vencimento' && !/^(?:0?[1-9]|1[0-9]|2[0-8])$/.test(raw)) return 'Informe um dia de 1 a 28.'
  if (field.type === 'month' && !/^\d{4}-(0[1-9]|1[0-2])$/.test(raw)) return 'Informe ano e mês, como 2027-01.'
  if (field.type === 'currency' && !currency(raw)) return 'Informe um valor como 1.250,00.'
  if (field.type === 'number' && !/^\d+$/.test(raw)) return 'Use dias inteiros, sem sinal.'
  if (field.clientField === 'cnpj' && !/^[a-z0-9]{2}\.?[a-z0-9]{3}\.?[a-z0-9]{3}\/?[a-z0-9]{4}-?\d{2}$/i.test(raw)) return 'Confira os 14 caracteres do CNPJ.'
  return true
}

async function generate() {
  if (action.value || !props.client || (dependent.value && !originId.value)) return
  const { slug, nome } = props.client
  if ((template.value.nome + ' — ' + nome).length > 200) {
    error.value = 'Encurte o nome do modelo. O título gerado com o nome do cliente ultrapassa 200 caracteres.'
    return
  }
  action.value = 'generate'
  error.value = ''
  const variables = Object.create(null)
  const patch = {}
  for (const f of [...fields.value.clientFields, ...fields.value.docFields]) {
    const raw = values.value[f.name]?.trim()
    if (!raw) continue
    if (f.type === 'currency') variables[f.name] = currency(raw)
    else if (['date', 'month'].includes(f.type)) variables[f.name] = raw.split('-').reverse().join('/')
    else variables[f.name] = raw
    if (f.clientField && raw !== props.client[f.clientField]) patch[f.clientField] = raw
  }
  let updated = false
  try {
    if (Object.keys(patch).length) {
      const res = await KrivusService.updateClient(slug, patch)
      updated = true
      emit('client-updated', res.data)
    }
    const { data } = await KrivusService.instantiateTemplate(
      template.value.id, slug, props.milestoneId, variables, documentPhase.value, originId.value,
    )
    step.value = 'review'
    acceptDocument(data)
  } catch (e) {
    error.value = (updated ? 'Cadastro atualizado. ' : '') + apiError(e, 'Não foi possível gerar o documento.')
  } finally {
    action.value = ''
  }
}

function acceptDocument(data) {
  doc.value = { ...data }
  saved.value = snapshot.value
  emit('created', data)
}

async function save(intent) {
  if (action.value || !canSave.value || (intent === 'finalizado' && hint.value)) return
  action.value = intent
  error.value = ''
  const slug = props.client.slug
  const status = intent === 'finalizado' ? 'finalizado' : 'rascunho'
  try {
    if (intent !== 'pdf' || dirty.value) {
      const { data } = await KrivusService.updateDocument(slug, doc.value.id, {
        titulo: doc.value.titulo.trim(), content: doc.value.content, status,
      })
      acceptDocument(data)
    }
    if (intent === 'pdf') {
      await downloadPdf(slug, doc.value.id, doc.value.titulo)
    } else {
      if (status === 'finalizado') model.value = false
      $q.notify({ type: 'positive', message: status === 'finalizado' ? 'Documento finalizado.' : 'Rascunho salvo.' })
    }
  } catch (e) {
    error.value = intent === 'pdf' && !dirty.value
      ? 'O rascunho está salvo. Não foi possível baixar o PDF. Tente novamente.'
      : apiError(e, 'Não foi possível salvar o documento.')
  } finally {
    action.value = ''
  }
}
</script>

<style scoped>
.wizard-card { width: 810px; max-width: 96vw; color: #10283a; overflow-wrap: anywhere; display: flex; flex-direction: column; flex-wrap: nowrap; }
.top, .choice, .steps, .steps li, .auto-fields { display: flex; align-items: center; gap: 10px; }
.top { padding: 22px 22px 14px; }
.top small { color: #526979; font-size: 13px; font-weight: 650; }
h2, h3 { margin: 4px 0 0; font: 800 22px/1.25 Manrope, sans-serif; letter-spacing: -.03em; }
h3 { font-size: 16px; margin: 22px 0 10px; }
p { color: #526979; font-size: 13px; margin: 0 0 14px; }
.steps { margin: 0; padding: 0 22px; list-style: none; }
.steps li { flex: 1; justify-content: center; font-size: 13px; font-weight: 750; color: #526979; padding: 9px 0; border-bottom: 3px solid #e3eaf0; }
.steps [aria-current] { color: #a41e55; border-color: currentColor; }
.steps .done { color: #087968; border-color: currentColor; }
.panel { overflow-y: auto; flex: 1 1 auto; padding: 20px 22px; }
.panel .q-item { padding: 14px; border-radius: 10px; border: 1px solid #dfe6eb; margin-bottom: 8px; font-weight: 650; }
.choice, .notice { border-radius: 10px; padding: 12px; background: #f1f5f8; }
.choice .q-icon, .panel .q-item .q-icon { color: #a41e55; }
.fields { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(280px,100%),1fr)); gap: 16px; }
.origin { margin-top: 16px; }
.fields > *, .origin :deep(.q-field__native) { min-width: 0; }
.fields :deep(.q-field__bottom), .origin :deep(.q-field__bottom) { height: auto; min-height: 20px; padding-inline: 2px; }
.wide { grid-column: 1 / -1; }
.auto-fields { flex-wrap: wrap; gap: 6px; }
.auto-fields span { padding: 4px 9px; background: #e7f6f2; color: #076253; font-size: 12px; font-weight: 650; border-radius: 6px; }
.notice { margin: 18px 0 0; }
.warning { color: #84480e; background: #fff3df; }
.actions { border-top: 1px solid #dfe6eb; padding: 12px 16px; row-gap: 6px; }
@media (max-width: 520px) {
  .panel, .top, .steps { padding-inline: 13px; }
  .steps li { gap: 4px; font-size: 12px; }
  .actions { padding: 10px; }
  .actions .q-space { display: none; }
  .actions .q-btn { flex: auto; margin: 0; padding-inline: 7px !important; }
}
@media (prefers-reduced-motion: no-preference) {
  .steps li { transition: color .2s, border-color .2s; }
  .panel { animation: enter-panel .22s ease-out; }
  @keyframes enter-panel { from { opacity: .2; transform: translateY(6px); } }
}
</style>
