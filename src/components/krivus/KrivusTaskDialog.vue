<template>
  <q-dialog v-model="show" :persistent="saving" aria-labelledby="task-title">
    <q-card class="task-dialog">
      <q-form @submit="submit" @input="error = ''">
        <q-card-section class="row items-center no-wrap q-pb-none">
          <div class="col">
            <h2 id="task-title" class="text-h6 q-ma-none">{{ draft.id ? 'Editar tarefa' : 'Nova tarefa' }}</h2>
            <span v-if="clientName">{{ clientName }}</span>
          </div>
          <q-btn flat round icon="close" aria-label="Fechar tarefa" v-close-popup :disable="saving" />
        </q-card-section>
        <q-card-section class="task-fields">
          <q-input v-model="draft.titulo" autofocus outlined label="Tarefa" maxlength="200" lazy-rules
            placeholder="Ex. Revisar a proposta comercial" aria-required="true"
            hide-bottom-space :rules="[v => !!v?.trim() || 'Informe a tarefa.']" />
          <q-input v-model="draft.responsavel_label" outlined label="Responsável (opcional)" maxlength="120"
            :placeholder="draft.responsavel_nome || 'A definir'" stack-label />
          <q-input v-model="draft.prazo" outlined type="date" stack-label label="Prazo (opcional)" clearable />
          <div class="quick-dates">
            <q-btn v-for="date in dates" :key="date.value" no-caps :outline="date.value !== draft.prazo"
              color="primary" :aria-pressed="draft.prazo === date.value" :label="date.label" @click="draft.prazo = date.value" />
          </div>
          <span v-if="draft.prazo && draft.prazo < dates[0].value" role="status">Com esse prazo, a tarefa ficará em atraso.</span>
          <p v-if="error" role="alert" class="text-negative q-ma-none">{{ error }}</p>
        </q-card-section>
        <q-card-actions align="right" class="q-pa-md">
          <q-btn flat no-caps label="Cancelar" v-close-popup :disable="saving" />
          <q-btn color="primary" type="submit" no-caps :label="draft.id ? 'Salvar tarefa' : 'Criar tarefa'" unelevated :loading="saving" />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref } from 'vue'
import { useQuasar } from 'quasar'
import api from 'src/services/KrivusService'
import { apiError, datesFromToday } from './journey'

const props = defineProps({
  slug: { type: String, required: true },
  clientName: { type: String, default: '' },
})
const emit = defineEmits(['saved'])
const $q = useQuasar()
const draft = ref({})
const dates = ref([])
const error = ref('')
const saving = ref(false)
const show = ref(false)

function open(task) {
  draft.value = { ...task }
  dates.value = datesFromToday()
  error.value = ''
  show.value = true
}

async function submit() {
  if (saving.value) return
  saving.value = true
  error.value = ''
  const { id, titulo, responsavel_label, prazo, fase } = draft.value
  const values = { titulo: titulo.trim(), responsavel_label: responsavel_label?.trim() || '', prazo: prazo || null }
  try {
    if (id) await api.updateTask(props.slug, id, values)
    else await api.createTask(props.slug, { ...values, fase })
    show.value = false
    emit('saved')
    $q.notify({ type: 'positive', message: id ? 'Tarefa atualizada.' : 'Tarefa criada.' })
  } catch (e) {
    error.value = apiError(e, 'Não foi possível salvar a tarefa. Confira os campos.')
  } finally {
    saving.value = false
  }
}
defineExpose({ open })
</script>

<style scoped>
.task-dialog { width: min(490px, 95vw); overflow-wrap: anywhere; }
.task-dialog span { color: #50667a; }
.task-fields { display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); }
.quick-dates { display: flex; flex-wrap: wrap; gap: 8px; }
.quick-dates .q-btn { flex: 1 1 auto; min-height: 44px; padding-inline: 8px; }
</style>
