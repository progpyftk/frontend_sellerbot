<template>
  <q-dialog v-model="visible" :persistent="saving" :maximized="$q.screen.lt.sm" :aria-label="titles[mode]">
    <q-card class="kr-dialog certificate">
      <q-form @submit="save">
        <header>
          <div><small>{{ mode === 'issue' ? client.nome : item.codigo + ' · ' + item.colaborador }}</small><h2>{{ titles[mode] }}</h2></div>
          <q-btn flat round icon="close" aria-label="Fechar" :disable="saving" v-close-popup />
        </header>
        <div class="body">
          <template v-if="mode === 'issue'">
            <fieldset>
              <legend>Procedimentos treinados</legend>
              <q-btn v-if="options.length > 1" flat dense no-caps color="primary" class="all"
                :label="form.documentos.length === options.length ? 'Desmarcar todos' : 'Marcar todos'"
                @click="form.documentos = form.documentos.length === options.length ? [] : options.map(d => d.id)" />
              <q-checkbox v-for="doc in options" :key="doc.id" v-model="form.documentos" :val="doc.id" dense color="primary"
                :label="doc.titulo + ' · v' + doc.versao" />
            </fieldset>
            <fieldset>
              <legend>Quem participou</legend>
              <div v-for="(person, index) in form.colaboradores" :key="person.key" class="person">
                <q-input v-model="person.colaborador" outlined dense label="Nome completo" maxlength="120" lazy-rules hide-bottom-space :rules="[required]" />
                <q-input v-model="person.funcao" outlined dense label="Função" maxlength="120" lazy-rules hide-bottom-space :rules="[required]" />
                <q-btn flat round icon="close" :aria-label="'Remover participante ' + (index + 1)" :disable="form.colaboradores.length === 1"
                  @click="form.colaboradores.splice(index, 1)" />
              </div>
              <div><q-btn flat dense no-caps color="primary" icon="person_add" label="Adicionar participante"
                :disable="form.colaboradores.length >= 100" @click="addPerson" /></div>
            </fieldset>
            <div class="fields">
              <q-input v-model="form.treinado_em" outlined dense type="date" stack-label label="Data do treinamento" :max="today" hide-bottom-space :rules="[pastDate]" />
              <q-input v-model="form.horas" outlined dense label="Carga horária (horas)" inputmode="decimal" hint="Ex.: 1,5" lazy-rules
                :rules="[v => !!hoursToMinutes(v) || 'Informe as horas, como 1,5.']" />
              <q-input v-model="form.instrutor" outlined dense label="Quem treinou" maxlength="120" lazy-rules hide-bottom-space :rules="[required]" />
            </div>
            <p>Sai um termo por pessoa, com os procedimentos na versão atual. Os termos ficam só com a equipe, fora do portal.</p>
          </template>
          <template v-else-if="mode === 'evidence'">
            <p>Anexe o termo assinado, em PDF ou foto legível. Depois de salvo, o termo não muda mais.</p>
            <q-file v-model="form.arquivo" outlined clearable label="Termo assinado" accept="application/pdf,image/jpeg,image/png" :max-file-size="10 * 1024 * 1024"
              hint="PDF, JPG ou PNG até 10 MB" :rules="[v => !!v || 'Escolha o arquivo assinado.']" @rejected="error = 'Escolha um PDF, JPG ou PNG de até 10 MB.'" @update:model-value="error = ''">
              <template #prepend><q-icon name="attach_file" /></template>
            </q-file>
            <q-input v-model="form.assinado_em" outlined type="date" stack-label label="Data da assinatura" :min="item.treinado_em" :max="today"
              :rules="[pastDate, v => v >= item.treinado_em || 'A assinatura não pode ser anterior ao treinamento.']" />
          </template>
          <template v-else>
            <p>O termo e a evidência continuam no histórico, marcados como cancelados. Não é possível desfazer.</p>
            <q-input v-model="form.motivo" outlined type="textarea" rows="3" autofocus label="Motivo do cancelamento" maxlength="300" counter :rules="[required]" />
          </template>
          <p v-if="error" class="text-negative" role="alert">{{ error }}</p>
        </div>
        <q-card-actions align="right">
          <q-btn flat no-caps label="Voltar" :disable="saving" v-close-popup />
          <q-btn unelevated no-caps type="submit" :color="mode === 'cancel' ? 'negative' : 'primary'" :loading="saving"
            :disable="mode === 'issue' && !form.documentos.length" :label="submitLabel" />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useQuasar } from 'quasar'
import api from 'src/services/KrivusService'
import { apiError, datesFromToday } from './journey'
import { hoursToMinutes } from './training'

const props = defineProps({
  client: { type: Object, required: true },
  options: { type: Array, default: () => [] },
})
const emit = defineEmits(['saved'])
const $q = useQuasar()
const titles = { issue: 'Emitir termos de certificação', evidence: 'Anexar termo assinado', cancel: 'Cancelar termo' }
const visible = ref(false)
const mode = ref('issue')
const item = ref({})
const form = ref({ documentos: [], colaboradores: [] })
const saving = ref(false)
const error = ref('')
const today = ref('')
let key = 0

const required = v => !!v?.trim() || 'Preencha este campo.'
const pastDate = v => (!!v && v <= today.value) || 'Escolha hoje ou uma data anterior.'
const submitLabel = computed(() => {
  if (mode.value === 'evidence') return 'Salvar evidência'
  if (mode.value === 'cancel') return 'Cancelar termo'
  const total = form.value.colaboradores.length
  return total === 1 ? 'Emitir termo' : 'Emitir ' + total + ' termos'
})
function addPerson() { form.value.colaboradores.push({ key: ++key, colaborador: '', funcao: '' }) }

function open(kind, target = {}, defaults = {}) {
  mode.value = kind
  item.value = target
  error.value = ''
  today.value = datesFromToday()[0].value
  form.value = { documentos: [], colaboradores: [], treinado_em: today.value, horas: '', instrutor: defaults.instrutor || '',
    arquivo: null, assinado_em: today.value, motivo: '' }
  if (kind === 'issue') addPerson()
  visible.value = true
}

function send() {
  const { slug } = props.client
  const f = form.value
  if (mode.value === 'evidence') return api.saveTrainingEvidence(slug, item.value.id, f.arquivo, f.assinado_em)
  if (mode.value === 'cancel') return api.cancelTraining(slug, item.value.id, f.motivo.trim())
  return api.createTrainings(slug, {
    documentos: f.documentos,
    colaboradores: f.colaboradores.map(p => ({ colaborador: p.colaborador.trim(), funcao: p.funcao.trim() })),
    treinado_em: f.treinado_em, carga_horaria_minutos: hoursToMinutes(f.horas), instrutor: f.instrutor.trim(),
  })
}
async function save() {
  if (saving.value) return
  saving.value = true
  error.value = ''
  try {
    await send()
    visible.value = false
    emit('saved')
    $q.notify({ type: 'positive', message: { issue: 'Termos emitidos. Baixe, colha a assinatura e anexe o arquivo.', evidence: 'Evidência salva.', cancel: 'Termo cancelado.' }[mode.value] })
  } catch (e) {
    error.value = apiError(e, 'Não foi possível salvar. Confira os dados e tente novamente.')
  } finally {
    saving.value = false
  }
}
defineExpose({ open })
</script>

<style scoped>
.certificate { width: 680px; max-width: 96vw; color: #10283a; }
header { display: flex; justify-content: space-between; align-items: start; gap: 10px; padding: 18px 22px 10px; }
small, p { color: #526979; font-size: 13px; }
h2 { font: 800 21px/1.3 Manrope, sans-serif; letter-spacing: -.03em; margin: 2px 0 0; }
p { margin: 0; }
.body { display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; padding: 6px 22px 16px; }
fieldset { display: grid; gap: 10px; border: 0; padding: 0; margin: 0; min-width: 0; }
legend { font-weight: 750; margin-bottom: 10px; }
.all { justify-self: start; margin: -6px 0 0 -4px; }
.person { display: grid; grid-template-columns: 1.4fr 1fr 44px; gap: 10px; align-items: start; }
.fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(180px, 100%), 1fr)); gap: 14px; }
@media (max-width: 600px) {
  .body, header { padding-inline: 14px; }
  .person { grid-template-columns: minmax(0, 1fr) 44px; }
  .person .q-field:nth-child(2) { grid-column: 1; grid-row: 2; }
  .person .q-btn { grid-column: 2; grid-row: 1; }
}
</style>
