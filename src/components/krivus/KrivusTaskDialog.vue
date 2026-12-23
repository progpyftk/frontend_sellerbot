<template>
  <q-dialog v-model="show" :persistent="saving" aria-labelledby="edit-task">
    <q-card class="q-pa-lg" style="width: 500px">
      <q-form class="q-gutter-y-md" @submit="submit">
        <div id="edit-task" class="text-h6">Editar próxima ação</div>
        <q-input v-model="draft.titulo" autofocus outlined label="Tarefa" maxlength="200" lazy-rules
          hide-bottom-space :rules="[v=>!!v?.trim() || 'Informe a tarefa.']" />
        <q-input v-model="draft.responsavel_label" outlined label="Responsável" maxlength="120"
          :placeholder="draft.responsavel_nome || 'A definir'" stack-label />
        <q-input v-model="draft.prazo" outlined type="date" stack-label label="Prazo" clearable />
        <div class="row q-gutter-x-xs">
          <q-btn v-for="date in dates" :key="date.value" no-caps :outline="date.value !== draft.prazo"
            color="primary" :aria-pressed="draft.prazo===date.value" :label="date.label" @click="draft.prazo=date.value" />
        </div>
        <p v-if="error" role="alert" class="text-negative">{{ error }}</p>
        <q-card-actions align="right">
          <q-btn flat label="Cancelar" v-close-popup :disable="saving" />
          <q-btn color="primary" type="submit" label="Salvar tarefa" unelevated :loading="saving" />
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

const props = defineProps({ slug: { type:String, required:true } })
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
  const { id, titulo, responsavel_label, prazo } = draft.value
  try {
    await api.updateTask(props.slug, id, {
      titulo: titulo.trim(), responsavel_label: responsavel_label?.trim() || '', prazo: prazo || null,
    })
    show.value = false
    emit('saved')
    $q.notify({ type:'positive', message:'Tarefa atualizada.' })
  } catch (e) {
    error.value = apiError(e, 'Não foi possível atualizar a tarefa. Confira os campos.')
  } finally {
    saving.value = false
  }
}
defineExpose({ open })
</script>
