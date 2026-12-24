<template>
  <q-dialog v-model="visible" :persistent="busy" aria-labelledby="cycle-title">
    <q-card class="cycle">
      <q-card-section class="row items-center justify-between q-pb-none">
        <h2 class="text-h6 q-ma-none" id="cycle-title">{{ !result ? 'Gerar mensalidades' : finished ? 'Geração concluída' : 'Revisar mensalidades' }}</h2>
        <q-btn flat round dense icon="close" aria-label="Fechar janela" :disable="busy" v-close-popup />
      </q-card-section>
      <q-form v-if="!result" novalidate @submit="simulate">
        <q-card-section class="fields">
          <p>Escolha um mês encerrado. Você poderá conferir cada valor antes de criar as cobranças.</p>
          <q-select v-model="slug" label="Cliente" :options="options" emit-value map-options outlined autofocus
            :disable="busy || locked" :rules="[v => options.some(c => c.value === v) || 'Escolha um cliente ou a carteira.']" hide-bottom-space />
          <q-input v-model="period" label="Competência" type="month" stack-label outlined :max="lastMonth" :disable="busy"
            :rules="[validPeriod]" lazy-rules hide-bottom-space />
          <p v-if="error" role="alert" class="text-negative">{{ error }}</p>
        </q-card-section>
        <q-card-actions align="right" class="q-pa-md">
          <q-btn flat no-caps label="Voltar" :disable="busy" v-close-popup />
          <q-btn unelevated no-caps color="primary" label="Simular mensalidades" type="submit" :loading="busy" />
        </q-card-actions>
      </q-form>
      <template v-else>
        <q-card-section class="fields" aria-live="polite">
          <p>{{ scope }} · {{ formatMonth(period) }}</p>
          <div class="summary">
            <div>
              <b>{{ finished ? 'Total criado' : 'Total previsto' }}</b>
              <strong>{{ formatCurrency(total) }}</strong>
            </div>
            <span>{{ countLabel }}</span>
          </div>
          <p v-if="!finished && rows.length">Confira os valores. A confirmação registra as faturas sem enviar mensagens aos clientes.</p>
          <p v-else-if="!rows.length">Nenhuma mensalidade nova para este mês. Confira o estágio e a vigência dos contratos.</p>
          <ul v-if="rows.length">
            <li v-for="row in rows" :key="row.slug">
              <div>
                <b>{{ row.cliente }}</b>
                <small :class="{ late: row.data_vencimento < today }">
                  {{ row.data_vencimento < today ? 'Vencida em' : 'Vence em' }} {{ formatDate(row.data_vencimento) }}
                </small>
              </div>
              <div class="text-right"><b>{{ formatCurrency(row.valor) }}</b><small v-if="row.proporcional">Proporcional</small></div>
            </li>
          </ul>
          <p v-if="!finished && overdue" class="late"><q-icon name="event_busy" size="18px" /> As faturas com vencimento anterior a hoje entrarão em atraso.</p>
          <div v-if="result.pendencias.length">
            <b>Dados pendentes</b>
            <p v-for="item in result.pendencias" :key="item.cliente">{{ item.cliente }} · {{ item.motivo }}</p>
          </div>
          <p v-if="result.existentes.length">Já registradas, inclusive canceladas · {{ result.existentes.join(', ') }}</p>
          <p v-if="error" role="alert" class="text-negative">{{ error }}</p>
        </q-card-section>
        <q-card-actions align="right" class="q-pa-md">
          <q-btn v-if="finished" unelevated no-caps color="primary" label="Ver faturas" v-close-popup />
          <template v-else>
            <q-btn flat no-caps label="Alterar seleção" :disable="busy" @click="result = null; error = ''" />
            <q-btn v-if="rows.length && !error" unelevated no-caps color="primary" :label="'Criar ' + countLabel" :loading="busy" @click="confirm" />
            <q-btn v-else-if="error" unelevated no-caps color="primary" label="Simular novamente" :loading="busy" @click="simulate" />
            <q-btn v-else unelevated no-caps color="primary" label="Fechar" v-close-popup />
          </template>
        </q-card-actions>
      </template>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { computed, ref } from 'vue'
import KrivusService from 'src/services/KrivusService'
import { datesFromToday, apiError } from './journey'
import { formatCurrency, formatDate, formatMonth } from './billing'

const props = defineProps({ locked: Boolean, clients: { type: Array, required: true } })
const emit = defineEmits(['saved'])
const options = computed(() => props.locked ? props.clients : [{ label: 'Toda a carteira', value: '' }, ...props.clients])
const scope = computed(() => options.value.find(c => c.value === slug.value)?.label)
const visible = ref(false)
const slug = ref(null)
const today = ref('')
const lastMonth = ref('')
const period = ref('')
const result = ref(null)
const busy = ref(false)
const error = ref('')
const rows = computed(() => result.value?.criadas || [])
const countLabel = computed(() => rows.value.length === 1 ? '1 fatura' : rows.value.length + ' faturas')
const total = computed(() => rows.value.reduce((sum, row) => sum + Math.round(row.valor * 100), 0) / 100)
const overdue = computed(() => rows.value.some(row => row.data_vencimento < today.value))
const finished = computed(() => result.value?.simulacao === false)

function validPeriod(value) {
  return (/^\d{4}-(0[1-9]|1[0-2])$/.test(value) && value <= lastMonth.value) || 'Escolha um mês já encerrado.'
}

function open(month, client) {
  today.value = datesFromToday()[0].value
  const date = new Date(today.value + 'T12:00:00Z')
  date.setUTCDate(0)
  lastMonth.value = date.toISOString().slice(0, 7)
  period.value = month || lastMonth.value
  slug.value = client ? (props.clients.some(c => c.value === client) ? client : null) : ''
  result.value = null
  error.value = ''
  visible.value = true
}

async function simulate() {
  if (busy.value || !scope.value || validPeriod(period.value) !== true) return
  busy.value = true
  error.value = ''
  try {
    const { data } = await KrivusService.generateInvoices(period.value, slug.value)
    if (!data.simulacao || !Array.isArray(data.previa)) throw new Error()
    result.value = data
  } catch (err) {
    error.value = apiError(err, 'Não foi possível simular. Confira os dados e tente novamente.')
  } finally {
    busy.value = false
  }
}

async function confirm() {
  if (busy.value || !result.value?.simulacao || !rows.value.length || error.value) return
  busy.value = true
  try {
    const { data } = await KrivusService.generateInvoices(period.value, slug.value, result.value.previa)
    result.value = data
    emit('saved', slug.value, period.value)
  } catch (err) {
    error.value = apiError(err, 'Não foi possível confirmar a geração. Simule novamente para conferir o que já está registrado.')
  } finally {
    busy.value = false
  }
}

defineExpose({ open })
</script>

<style scoped>
.cycle { width: min(570px, 95vw); color: #10283a; overflow-wrap: anywhere; }
.fields { display: grid; grid-template-columns: minmax(0,1fr); gap: 16px; }
p, small { margin: 0; color: #516575; line-height: 1.55; }
small { display: block; font-size: 13px; }
.summary, li { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
.summary { background: #eaf6f3; color: #075e50; padding: 16px; border-radius: 14px; }
strong { display: block; font-size: 26px; letter-spacing: -.04em; }
ul { margin: 0; padding: 0; }
li { padding: 10px 0; border-top: 1px solid #e2e8ee; font-variant-numeric: tabular-nums; }
.late { color: #9a244f; font-weight: 650; }
.q-card__actions { position: sticky; bottom: 0; background: white; gap: 6px; z-index: 1; }
@media (max-width: 420px) {
  .q-card__actions .q-btn { flex: auto; margin: 0; }
}
</style>
