<template>
  <q-dialog v-model="model" :persistent="saving" @before-show="reset">
    <q-card class="client-dialog">
      <q-form @submit="create">
        <q-card-section>
          <div class="text-h6">Novo cliente</div>
          <p class="text-grey-8">A jornada começa em Apresentação. Contrato e contas podem ser preenchidos depois.</p>
          <q-input v-model.trim="form.nome" label="Nome da empresa" maxlength="120" outlined autofocus
            :rules="[value => !!value || 'Informe o nome da empresa']" />
          <q-input v-model.trim="form.contato_nome" label="Contato (opcional)" outlined />
          <q-input v-model.trim="form.contato_email" label="E-mail (opcional)" outlined type="email" class="q-mt-md" />
          <q-input v-model.trim="form.contato_telefone" label="Telefone (opcional)" outlined type="tel" class="q-mt-md" />
          <q-select v-model="form.lead_origem" label="Origem (opcional)" class="q-mt-md" :options="origins"
            emit-value map-options outlined />
          <p v-if="error" class="text-negative q-mt-md" role="alert">{{ error }}</p>
        </q-card-section>
        <q-card-actions align="right" class="q-pa-md">
          <q-btn flat label="Cancelar" :disable="saving" v-close-popup />
          <q-btn color="primary" unelevated type="submit" label="Criar cliente" :loading="saving" />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref } from 'vue'
import KrivusService from 'src/services/KrivusService'

const model = defineModel({ type: Boolean, default: false })
const emit = defineEmits(['created'])
const origins = [
  { label: 'Indicação', value: 'indicacao' },
  { label: 'Instagram', value: 'instagram' },
  { label: 'Google', value: 'google' },
  { label: 'Evento', value: 'evento' },
  { label: 'Outro', value: 'outro' },
]
const form = ref({})
const saving = ref(false)
const error = ref('')

function reset() {
  error.value = ''
  form.value = { nome: '', contato_nome: '', contato_email: '', contato_telefone: '', lead_origem: '' }
}

async function create() {
  if (saving.value) return
  const normalized = form.value.nome.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').slice(0, 50).replace(/^-+|-+$/g, '')
  const reserved = ['pipeline', 'alertas', 'cobrancas', 'templates']
  const slug = reserved.includes(normalized) ? normalized + '-cliente' : normalized
  if (!slug) {
    error.value = 'Inclua letras ou números no nome da empresa.'
    return
  }
  saving.value = true
  error.value = ''
  try {
    const { data } = await KrivusService.createClient({
      ...form.value, slug, current_stage: 'lead', data_inicio: null, cor_hex: '#982354',
    })
    model.value = false
    emit('created', data)
  } catch (e) {
    const data = e.response?.data
    error.value = data?.slug ? 'Já existe uma empresa com esse identificador. Confira o nome na carteira.'
      : data?.contato_email?.[0] || data?.detail || 'Não foi possível cadastrar o cliente. Confira os dados.'
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.client-dialog { width: 480px; max-width: 95vw; }
</style>
