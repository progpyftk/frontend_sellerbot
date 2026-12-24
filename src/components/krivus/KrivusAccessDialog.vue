<template>
  <q-dialog v-model="visible" persistent :maximized="$q.screen.lt.sm" :aria-label="title">
    <q-card class="kr-dialog access-dialog">
      <q-form @submit="save">
        <header>
          <div><small>{{ client.nome }}</small><h2>{{ title }}</h2></div>
          <q-btn flat round icon="close" aria-label="Fechar" :disable="saving" v-close-popup />
        </header>
        <div class="body">
          <div v-if="!access" class="fields">
            <q-input v-model="form.username" outlined label="Usuário" maxlength="150" autocomplete="off" lazy-rules hide-bottom-space
              hint="Letras minúsculas, números, hífen e _" :rules="[v => /^[a-z0-9_-]+$/.test(v || '') || 'Use só letras minúsculas, números, hífen ou _.']" />
            <q-input v-model="form.email" outlined type="email" label="E-mail" maxlength="254" autocomplete="off" lazy-rules hide-bottom-space
              :rules="[v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v || '') || 'Informe um e-mail válido.']" />
          </div>

          <section aria-label="Contas liberadas">
            <h3>Contas liberadas</h3>
            <p v-if="!mine.length">Nenhuma conta está ligada a este cliente. Escolha em "Outras contas".</p>
            <div class="accounts">
              <q-checkbox v-for="account in mine" :key="account.key" v-model="form.contas" :val="account.key" :disable="account.propria" color="primary"
                :label="accountLabel(account)" />
            </div>
            <button v-if="others.length" type="button" class="more" :aria-expanded="showOthers" @click="showOthers = !showOthers">
              <q-icon :name="showOthers ? 'expand_less' : 'expand_more'" size="20px" /> Outras contas ({{ others.length }})</button>
            <div v-if="showOthers" class="accounts others">
              <p>Contas que não são deste cliente. Marque só se ele puder ver os dados delas.</p>
              <q-checkbox v-for="account in others" :key="account.key" v-model="form.contas" :val="account.key" color="primary" :label="accountLabel(account)" />
            </div>
          </section>

          <section aria-label="Áreas">
            <h3>Áreas</h3>
            <p>O servidor recusa o que ficar oculto, mesmo por link direto.</p>
            <div v-for="area in options.areas" :key="area.id" class="area">
              <div><strong>{{ area.nome }}</strong><small>{{ area.ajuda }}</small></div>
              <q-btn-toggle v-model="form.areas[area.id]" :options="levels" no-caps unelevated spread color="grey-2" text-color="grey-9"
                toggle-color="primary" :aria-label="'Acesso a ' + area.nome" />
            </div>
            <p v-if="ownerOnly" class="note">Fiscal, Financeiro e Custos mostram os dados do login dono do CNPJ ou do Tiny. Neste login, essas áreas podem abrir vazias.</p>
          </section>
          <p v-if="error" class="text-negative" role="alert">{{ error }}</p>
        </div>
        <q-card-actions align="right">
          <q-btn flat no-caps label="Cancelar" :disable="saving" v-close-popup />
          <q-btn unelevated no-caps color="primary" type="submit" :label="access ? 'Salvar' : 'Criar acesso'" :loading="saving" />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useQuasar } from 'quasar'
import api from 'src/services/KrivusService'
import { apiError } from './journey'

const props = defineProps({ client: { type: Object, required: true }, options: { type: Object, required: true } })
const emit = defineEmits(['saved'])
const $q = useQuasar()
const visible = ref(false)
const access = ref(null)
const form = ref({ areas: {}, contas: [] })
const showOthers = ref(false)
const saving = ref(false)
const error = ref('')
const levels = [{ value: 'oculto', label: 'Oculta' }, { value: 'consulta', label: 'Consulta' }, { value: 'edicao', label: 'Edição' }]
const channels = { ml: 'Mercado Livre', shopee: 'Shopee', tiktok: 'TikTok Shop' }

const keyOf = account => `${account.canal}:${account.id}`
const title = computed(() => (access.value ? `Contas e áreas de ${access.value.username}` : 'Novo acesso'))
const accounts = computed(() => props.options.contas.map(account => ({
  ...account, key: keyOf(account), propria: !!access.value?.contas.some(c => c.propria && keyOf(c) === keyOf(account)),
})))
const mine = computed(() => accounts.value.filter(a => a.do_cliente || a.propria))
const others = computed(() => accounts.value.filter(a => !a.do_cliente && !a.propria))
const accountLabel = a => `${a.nome} · ${channels[a.canal]}` + (a.propria ? ' · conta do próprio login' : a.do_cliente ? '' : ` · de ${a.dono}`)
const ownerOnly = computed(() => !accounts.value.some(a => a.propria) &&
  ['fiscal', 'financeiro', 'custos'].some(area => form.value.areas[area] !== 'oculto'))

function open(item = null) {
  access.value = item
  error.value = ''
  form.value = {
    username: '', email: '',
    areas: item ? { ...item.areas } : Object.fromEntries(props.options.areas.map(area => [area.id, area.padrao])),
    contas: item ? item.contas.map(keyOf) : props.options.contas.filter(a => a.do_cliente).map(keyOf),
  }
  showOthers.value = others.value.some(a => form.value.contas.includes(a.key))
  visible.value = true
}
defineExpose({ open })

async function save() {
  if (saving.value) return
  saving.value = true
  error.value = ''
  const contas = form.value.contas.map(key => ({ canal: key.split(':')[0], id: Number(key.split(':')[1]) }))
  try {
    const { data } = access.value
      ? await api.updateAccess(props.client.slug, access.value.id, { areas: form.value.areas, contas })
      : await api.createAccess(props.client.slug, { username: form.value.username, email: form.value.email.trim(), areas: form.value.areas, contas })
    visible.value = false
    emit('saved', data)
  } catch (e) {
    error.value = apiError(e, 'Não foi possível salvar. Confira os dados e tente novamente.')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.access-dialog { width: 720px; max-width: 96vw; color: #10283a; overflow-wrap: anywhere; }
header { display: flex; justify-content: space-between; align-items: start; gap: 10px; padding: 18px 22px 10px; }
small, p { color: #526979; font-size: 13px; }
h2 { font: 800 21px/1.3 Manrope, sans-serif; letter-spacing: -.03em; margin: 2px 0 0; }
h3 { font-size: 16px; font-weight: 750; line-height: 1.3; margin: 0; }
p { margin: 2px 0 0; }
.body { display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; padding: 6px 22px 16px; }
.fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr)); gap: 14px; align-items: start; }
.accounts { display: grid; }
.accounts .q-checkbox { min-height: 44px; }
.others { padding: 10px 12px; border-radius: 10px; background: #fff3df; }
.others p { color: #774109; }
.more { display: flex; align-items: center; gap: 4px; min-height: 44px; padding: 0; border: 0; background: none; color: #a41e55; font: inherit; font-weight: 700; cursor: pointer; }
.area { display: grid; grid-template-columns: minmax(0, 1fr) 290px; gap: 14px; align-items: center; padding: 10px 0; border-bottom: 1px solid #e4eaee; }
.area small { display: block; }
.area .q-btn-toggle { border-radius: 9px; overflow: hidden; }
.area :deep(.q-btn) { min-height: 44px; }
.note { margin-top: 12px; padding: 12px; border-radius: 10px; background: #f1f5f8; }
@media (max-width: 600px) { .body, header { padding-inline: 14px; } .area { grid-template-columns: minmax(0, 1fr); gap: 8px; } }
</style>
