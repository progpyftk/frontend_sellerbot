<template>
  <q-dialog v-model="model" :persistent="saving" aria-labelledby="new-client-title" @before-show="reset">
    <q-card class="client-dialog">
      <q-form @submit="create" @input="error = ''">
        <q-card-section class="intro">
          <div class="row items-center justify-between">
            <h2 id="new-client-title" class="text-h6 q-ma-none">Novo cliente</h2>
            <q-btn flat round dense icon="close" aria-label="Fechar cadastro" v-close-popup :disable="saving" />
          </div>
          <p>Só o nome da empresa é obrigatório. O cliente entra em Prospecção, e a ficha abre no Cadastro para você completar logo, contrato e faturamento.</p>
        </q-card-section>
        <q-card-section class="fields">
          <q-input v-model="form.nome" label="Nome da empresa" maxlength="120" outlined autofocus
            autocomplete="organization" lazy-rules hide-bottom-space aria-required="true"
            :rules="[v => !!v?.trim() || 'Informe o nome da empresa.', () => !!slug || 'Inclua letras ou números no nome.']" />
          <div v-if="existing" class="existing" role="status">
            <strong>{{ existing.nome }}</strong> já usa esse nome na carteira.
            <router-link :to="{ name: 'krivus-client', params: { slug: existing.slug } }">Abrir ficha</router-link>
          </div>
          <q-select v-model="form.lead_origem" label="Como conheceu a Krivus?" :options="origins"
            emit-value map-options clearable outlined />
          <div class="contact"><q-icon name="person_outline" size="20px" /> Contato <span>Opcional</span></div>
          <q-input v-model="form.contato_nome" label="Nome do contato" maxlength="120" autocomplete="name" outlined />
          <div class="line">
            <q-input v-model="form.contato_email" label="E-mail" outlined type="email" maxlength="254"
              autocomplete="email" lazy-rules hide-bottom-space
              :rules="[v => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) || 'Use um endereço como nome@empresa.com.']" />
            <q-input v-model="form.contato_telefone" label="Telefone com DDD" outlined type="tel"
              maxlength="20" autocomplete="tel" placeholder="(11) 90000-0000" />
          </div>
          <p v-if="error" class="text-negative q-ma-none" role="alert">{{ error }}</p>
        </q-card-section>
        <q-card-actions align="right" class="q-pa-md">
          <q-btn flat no-caps label="Cancelar" :disable="saving" v-close-popup />
          <q-btn color="primary" no-caps unelevated type="submit" label="Criar cliente" :disable="!!existing" :loading="saving" />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { computed, inject, ref } from 'vue'
import KrivusService from 'src/services/KrivusService'
import { apiError } from './journey'

const model = defineModel({ type: Boolean, default: false })
const emit = defineEmits(['created'])
const origins = [
  { label: 'Indicação', value: 'indicacao' },
  { label: 'Instagram', value: 'instagram' },
  { label: 'Google', value: 'google' },
  { label: 'Evento', value: 'evento' },
  { label: 'Outro', value: 'outro' },
]
const { clients } = inject('krivus-portfolio')
const form = ref({})
const saving = ref(false)
const error = ref('')
const slug = computed(() => {
  const normalized = (form.value.nome || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').slice(0, 50).replace(/^-+|-+$/g, '')
  return ['pipeline', 'alertas', 'cobrancas', 'templates'].includes(normalized) ? normalized + '-cliente' : normalized
})

const existing = computed(() => clients.value.find(client => client.slug === slug.value))

function reset() {
  error.value = ''
  form.value = { nome: '', contato_nome: '', contato_email: '', contato_telefone: '', lead_origem: null }
}

async function create() {
  if (saving.value || existing.value || !slug.value) return
  saving.value = true
  error.value = ''
  try {
    const { data } = await KrivusService.createClient({
      ...form.value, nome: form.value.nome.trim(), lead_origem: form.value.lead_origem || '',
      slug: slug.value, current_stage: 'lead', data_inicio: null, cor_hex: '#a41e55',
    })
    model.value = false
    emit('created', data)
  } catch (e) {
    error.value = e.response?.data?.slug ? 'Este nome já está em uso. Confira a carteira ou diferencie o início do nome da empresa.'
      : apiError(e, 'Não foi possível cadastrar o cliente. Confira os dados e tente novamente.')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.client-dialog { width: min(540px, 95vw); color: #10283a; }
.intro { padding: 22px 24px 0; }
.intro p { margin: 6px 0 0; color: #50667a; }
.existing { padding: 10px 14px; background: #fff2f7; border-radius: 10px; overflow-wrap: anywhere; }
.existing a { display: block; padding: 8px 0; font-weight: 750; color: #8b1948; }
.fields { display: grid; grid-template-columns: minmax(0,1fr); gap: 14px; padding: 22px 24px; }
.contact { display: flex; gap: 8px; align-items: center; padding-top: 18px; border-top: 1px solid #e0e7ed; font-weight: 750; }
.contact span { color: #516575; font-weight: 500; font-size: 12px; margin-left: auto; }
.line { display: grid; grid-template-columns: 1.2fr 1fr; align-items: start; gap: 12px; }
.line > * { min-width: 0; }
@media (max-width: 520px) {
  .line { grid-template-columns: minmax(0,1fr); }
  .fields, .intro { padding-inline: 16px; }
}
</style>
