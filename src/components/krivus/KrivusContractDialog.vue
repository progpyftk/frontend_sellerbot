<template>
  <q-dialog v-model="visible" persistent :maximized="$q.screen.lt.sm" :aria-label="titles[mode]">
    <q-card class="kr-dialog contract-dialog">
      <q-form @submit="save">
        <header>
          <div><small>{{ mode === 'sign' ? doc.titulo : client.nome }}</small><h2>{{ titles[mode] }}</h2></div>
          <q-btn flat round icon="close" aria-label="Fechar" :disable="saving" v-close-popup />
        </header>
        <div class="body">
          <template v-if="mode === 'sign'">
            <q-input v-model="form.assinado_em" outlined type="date" stack-label label="Data da assinatura" :max="today" hide-bottom-space
              :rules="[v => (!!v && v <= today) || 'Escolha hoje ou uma data anterior.']" />
            <q-input v-model="form.evidencia" outlined type="textarea" rows="3" label="Prova da assinatura" maxlength="2000" lazy-rules
              hint="Quem assinou, por onde e onde está o arquivo assinado." :rules="[v => !!v?.trim() || 'Descreva a prova da assinatura.']" />
            <template v-if="doc.tipo === 'aditivo' && !alreadyChanged">
              <q-checkbox v-model="form.muda" color="primary" label="Este aditivo muda a mensalidade" />
              <div v-if="form.muda" class="fields">
                <q-input v-model="form.valor" outlined label="Nova mensalidade" prefix="R$" inputmode="decimal" hide-bottom-space
                  lazy-rules :rules="[v => readAmount(v) > 0 || 'Informe um valor, como 5.500,00.']" />
                <q-input v-model="form.mes" outlined type="month" stack-label label="Vale a partir de" hide-bottom-space :rules="[validMonth]" />
              </div>
            </template>
            <q-input v-if="doc.tipo === 'rescisao'" v-model="form.data_fim" outlined type="date" stack-label clearable label="Último dia de vigência"
              hint="Encerra o contrato nesta data. O cadastro do cliente continua ativo até você encerrar." />
            <p v-if="suggested">Preenchido com o que está no texto do documento. Confira antes de salvar.</p>
          </template>

          <template v-else-if="mode === 'adjust'">
            <p v-if="ipca === undefined" role="status">Consultando o IPCA no Banco Central…</p>
            <p v-else-if="ipca" class="note">IPCA acumulado em 12 meses, do Banco Central: <strong>{{ ipca.replace('.', ',') }}%</strong></p>
            <p v-else class="note warning">O IPCA deste reajuste ainda não foi publicado ou está fora do ar. Informe o percentual depois de conferir a fonte oficial.</p>
            <div class="fields">
              <q-input v-model="form.percentual" outlined label="Percentual" suffix="%" inputmode="decimal" hide-bottom-space
                lazy-rules :rules="[v => !!readPercent(v) || 'Informe de 0,01 a 100, como 4,12.']" />
              <q-input v-model="form.mes" outlined type="month" stack-label label="Vale a partir de" :min="minMonth" hide-bottom-space
                :rules="[validMonth, v => v >= minMonth || 'O reajuste só pode valer a partir de ' + monthLabel(minMonth) + '.']" />
            </div>
            <div class="preview" aria-live="polite">
              <span>{{ formatCurrency(fee) }}</span><q-icon name="arrow_forward" />
              <strong>{{ readPercent(form.percentual) ? formatCurrency(adjusted(fee, readPercent(form.percentual))) : '—' }}</strong>
            </div>
            <p>Meses já cobrados não mudam. Se o mês escolhido já foi cobrado, comece pelo seguinte.</p>
          </template>

          <template v-else>
            <div class="fields">
              <q-input v-model="form.inicio" outlined type="date" stack-label clearable label="Início do contrato" hide-bottom-space />
              <q-input v-model="form.fim" outlined type="date" stack-label clearable label="Último dia (opcional)" hide-bottom-space
                :rules="[v => !v || !form.inicio || v >= form.inicio || 'O fim não pode ser antes do início.']" />
              <q-input v-model="form.valor" outlined :label="locked ? 'Mensalidade em vigor' : 'Mensalidade fixa'" prefix="R$" inputmode="decimal" :disable="locked"
                hide-bottom-space lazy-rules :rules="[v => readAmount(v) !== null || 'Informe um valor, como 1.500,00, ou zero.']" />
              <q-input v-model="form.dia" outlined label="Dia do vencimento" inputmode="numeric" maxlength="2" hide-bottom-space
                lazy-rules :rules="[v => /^(0?[1-9]|1\d|2[0-8])$/.test(v) || 'Escolha um dia de 1 a 28.']" />
            </div>
            <p v-if="locked">Este contrato já teve o valor alterado. Para mudar a mensalidade, registre um reajuste ou assine um aditivo.</p>
            <p v-else>A mensalidade vence no mês seguinte ao serviço. Sem data de fim, o prazo é indeterminado.</p>
          </template>
          <p v-if="error" class="text-negative" role="alert">{{ error }}</p>
        </div>
        <q-card-actions align="right">
          <q-btn flat no-caps label="Cancelar" :disable="saving" v-close-popup />
          <q-btn unelevated no-caps color="primary" type="submit" :loading="saving" :label="{ sign: 'Registrar assinatura', adjust: 'Registrar reajuste', terms: 'Salvar condições' }[mode]" />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useQuasar } from 'quasar'
import api from 'src/services/KrivusService'
import { formatCurrency } from './billing'
import { adjusted, feeFor, monthLabel, readPercent } from './contract'
import { apiError, datesFromToday, readAmount } from './journey'

const props = defineProps({ client: { type: Object, required: true }, contract: { type: Object, required: true } })
const emit = defineEmits(['saved'])
const $q = useQuasar()
const titles = { sign: 'Registrar assinatura', adjust: 'Reajuste anual', terms: 'Condições do contrato' }
const visible = ref(false)
const mode = ref('terms')
const doc = ref({})
const form = ref({})
const ipca = ref()
const saving = ref(false)
const error = ref('')
const today = ref('')

const validMonth = v => /^\d{4}-(0[1-9]|1[0-2])$/.test(v || '') || 'Escolha o mês.'
const money = value => Number(value || 0).toFixed(2).replace('.', ',')
const locked = computed(() => props.contract.historico.length > 0)
const alreadyChanged = computed(() => props.contract.historico.some(c => c.documento === doc.value.id))
const suggested = computed(() => Object.keys(doc.value.sugestao || {}).length > 0)
const minMonth = computed(() => props.contract.proximo_reajuste?.slice(0, 7) || '')
const fee = computed(() => feeFor(props.contract, form.value.mes || minMonth.value))
let request = 0

async function loadIpca() {
  const current = ++request
  ipca.value = undefined
  try {
    const { data } = await api.getContractIpca(props.client.slug)
    if (current !== request) return
    ipca.value = data.percentual ? String(data.percentual) : null
    if (ipca.value && !form.value.percentual && Number(ipca.value) > 0) form.value.percentual = ipca.value.replace('.', ',')
  } catch {
    if (current === request) ipca.value = null
  }
}

function open(kind, target = {}) {
  mode.value = kind
  doc.value = target
  error.value = ''
  request++
  today.value = datesFromToday()[0].value
  if (kind === 'sign') {
    const hint = target.sugestao || {}
    form.value = {
      assinado_em: target.assinado_em || '', evidencia: target.assinatura_evidencia || '',
      muda: !!hint.nova_mensalidade, valor: hint.nova_mensalidade ? money(hint.nova_mensalidade) : '',
      mes: hint.vigente_desde?.slice(0, 7) || '', data_fim: hint.data_fim || '',
    }
  } else if (kind === 'adjust') {
    form.value = { percentual: '', mes: minMonth.value }
    loadIpca()
  } else {
    form.value = { inicio: props.client.data_inicio, fim: props.client.data_fim, valor: money(props.client.mensalidade), dia: String(props.client.dia_vencimento ?? 7) }
  }
  visible.value = true
}

function send() {
  const f = form.value
  const { slug } = props.client
  if (mode.value === 'adjust') {
    return api.adjustContract(slug, { percentual: readPercent(f.percentual).toFixed(2), vigente_desde: f.mes + '-01' })
  }
  if (mode.value === 'sign') {
    const data = { assinado_em: f.assinado_em, evidencia: f.evidencia.trim() }
    if (doc.value.tipo === 'aditivo' && f.muda && !alreadyChanged.value) {
      Object.assign(data, { nova_mensalidade: readAmount(f.valor).toFixed(2), vigente_desde: f.mes + '-01' })
    }
    if (doc.value.tipo === 'rescisao' && f.data_fim) data.data_fim = f.data_fim
    return api.signDocument(slug, doc.value.id, data)
  }
  const data = { data_inicio: f.inicio || null, data_fim: f.fim || null, dia_vencimento: Number(f.dia) }
  if (!locked.value) data.mensalidade = readAmount(f.valor).toFixed(2)
  return api.updateClient(slug, data)
}
async function save() {
  if (saving.value) return
  saving.value = true
  error.value = ''
  try {
    await send()
    visible.value = false
    emit('saved')
    $q.notify({ type: 'positive', message: { sign: 'Assinatura registrada.', adjust: 'Reajuste registrado.', terms: 'Condições salvas.' }[mode.value] })
  } catch (e) {
    error.value = apiError(e, 'Não foi possível salvar. Confira os dados e tente novamente.')
  } finally {
    saving.value = false
  }
}
defineExpose({ open })
</script>

<style scoped>
.contract-dialog { width: 600px; max-width: 96vw; color: #10283a; overflow-wrap: anywhere; }
header { display: flex; justify-content: space-between; align-items: start; gap: 10px; padding: 18px 22px 10px; }
small, p { color: #526979; font-size: 13px; }
h2 { font: 800 21px/1.3 Manrope, sans-serif; letter-spacing: -.03em; margin: 2px 0 0; }
p { margin: 0; }
.body { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; padding: 6px 22px 16px; }
.fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(210px, 100%), 1fr)); gap: 14px; align-items: start; }
.note { padding: 12px; border-radius: 10px; background: #f1f5f8; }
.note.warning { background: #fff3df; color: #774109; }
.preview { display: flex; align-items: center; justify-content: center; gap: 14px; padding: 16px; border-radius: 12px; background: #f6f8fa; font-size: 17px; }
.preview strong { font-size: 23px; letter-spacing: -.03em; color: #087968; }
@media (max-width: 600px) { .body, header { padding-inline: 14px; } }
</style>
