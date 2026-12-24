<template>
  <q-form class="registration" @submit="save" @input="error = ''">
    <section class="kr-surface ready" aria-label="Situação do cadastro">
      <div v-for="item in readiness" :key="item.label" :class="{ done: !item.missing.length }">
        <q-icon :name="item.missing.length ? 'pending' : 'check_circle'" size="22px" />
        <div><strong>{{ item.missing.length ? item.label : item.done }}</strong>
          <small v-if="item.missing.length">Falta {{ item.missing.join(', ') }}</small></div>
      </div>
    </section>

    <KrivusClientLogo :client="client" @refresh="$emit('refresh')" />

    <section class="kr-surface group">
      <div><h3>Empresa</h3><p>Entram nos contratos e na nota fiscal.</p></div>
      <div class="fields">
        <q-input v-model="form.nome" outlined label="Nome da empresa" maxlength="120" lazy-rules hide-bottom-space :rules="[v => !!v?.trim() || 'Informe o nome da empresa.']" />
        <q-input v-model="form.razao_social" outlined label="Razão social" maxlength="200" />
        <q-input v-model="form.cnpj" outlined label="CNPJ" maxlength="18" placeholder="00.000.000/0000-00" lazy-rules hide-bottom-space
          :rules="[v => !v || v === client.cnpj || v.replace(/[.\/\s-]/g, '').length === 14 || 'Confira os 14 caracteres do CNPJ.']" />
        <q-input v-model="form.inscricao_estadual" outlined label="Inscrição estadual" maxlength="20" placeholder="Número ou Isento" />
        <q-input v-model="form.inscricao_municipal" outlined label="Inscrição municipal" maxlength="20" />
        <q-input v-model="form.endereco" class="wide" outlined label="Endereço completo" maxlength="300" placeholder="Rua, número, bairro, cidade/UF e CEP" />
      </div>
    </section>

    <section class="kr-surface group">
      <div><h3>Quem assina o contrato</h3><p>Representante legal da empresa.</p></div>
      <div class="fields">
        <q-input v-model="form.representante_nome" outlined label="Nome do representante" maxlength="120" />
        <q-input v-model="form.representante_cargo" outlined label="Cargo" maxlength="80" />
        <q-input v-model="form.representante_cpf" outlined label="CPF" maxlength="14" inputmode="numeric" placeholder="000.000.000-00" lazy-rules hide-bottom-space
          :rules="[v => !v || v.replace(/\D/g, '').length === 11 || 'Confira os 11 números do CPF.']" />
      </div>
    </section>

    <section class="kr-surface group">
      <div><h3>Contato principal</h3><p>Com quem a equipe fala no dia a dia.</p></div>
      <div class="fields">
        <q-input v-model="form.contato_nome" outlined label="Nome do contato" maxlength="120" />
        <q-input v-model="form.contato_email" outlined label="E-mail do contato" type="email" maxlength="254" lazy-rules hide-bottom-space :rules="[email]" />
        <q-input v-model="form.contato_telefone" outlined label="Telefone do contato" type="tel" maxlength="20" />
      </div>
    </section>

    <section class="kr-surface group">
      <div><h3>Faturamento</h3><p>Quem recebe a cobrança e a nota fiscal. Valor e vencimento ficam na aba Contrato.</p>
        <q-btn v-if="canCopy" flat dense no-caps color="primary" label="Usar o contato principal" @click="copyContact" /></div>
      <div class="fields">
        <q-input v-model="form.financeiro_nome" outlined label="Responsável financeiro" maxlength="120" />
        <q-input v-model="form.financeiro_email" outlined label="E-mail financeiro" type="email" maxlength="254" lazy-rules hide-bottom-space :rules="[email]" />
        <q-input v-model="form.financeiro_telefone" outlined label="Telefone financeiro" type="tel" maxlength="20" />
      </div>
    </section>

    <div class="save kr-surface" :class="{ dirty }">
      <p v-if="error" class="text-negative" role="alert">{{ error }}</p>
      <p v-else role="status">{{ dirty ? 'Há alterações não salvas.' : 'Cadastro salvo.' }}</p>
      <q-btn v-if="dirty" flat no-caps label="Descartar" :disable="saving" @click="reset" />
      <q-btn unelevated no-caps color="primary" type="submit" label="Salvar cadastro" :loading="saving" :disable="!dirty" />
    </div>
  </q-form>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { useQuasar } from 'quasar'
import api from 'src/services/KrivusService'
import KrivusClientLogo from './KrivusClientLogo.vue'
import { apiError } from './journey'
import { missingFor, registrationFields } from './registration'

const props = defineProps({ client: { type: Object, required: true } })
const emit = defineEmits(['refresh'])
const $q = useQuasar()
const form = ref({})
const saving = ref(false)
const error = ref('')

const snapshot = client => Object.fromEntries(registrationFields.map(name => [name, client[name] || '']))
const changed = computed(() => Object.fromEntries(Object.entries(snapshot(form.value))
  .map(([name, value]) => [name, String(value).trim()]).filter(([name, value]) => value !== (props.client[name] || ''))))
const dirty = computed(() => Object.keys(changed.value).length > 0)
const readiness = computed(() => [
  { label: 'Contrato incompleto', done: 'Pronto para contrato', missing: missingFor('contrato', form.value) },
  { label: 'Faturamento incompleto', done: 'Pronto para faturar', missing: missingFor('faturamento', form.value) },
])
const canCopy = computed(() => !form.value.financeiro_nome && !form.value.financeiro_email && !form.value.financeiro_telefone &&
  !!(form.value.contato_nome || form.value.contato_email || form.value.contato_telefone))
const email = v => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) || 'Use um endereço como nome@empresa.com.'

function reset() {
  form.value = snapshot(props.client)
  error.value = ''
}
reset()
// Trocar o logo recarrega o cliente: o que está sendo digitado continua na tela.
watch(() => props.client, (client, previous) => {
  const typed = Object.fromEntries(registrationFields.filter(name => form.value[name] !== (previous[name] || '')).map(name => [name, form.value[name]]))
  form.value = { ...snapshot(client), ...typed }
})
function copyContact() {
  for (const field of ['nome', 'email', 'telefone']) form.value['financeiro_' + field] = form.value['contato_' + field]
}

async function save() {
  if (saving.value || !dirty.value) return
  saving.value = true
  error.value = ''
  try {
    await api.updateClient(props.client.slug, changed.value)
    for (const name of registrationFields) form.value[name] = String(form.value[name] || '').trim()
    emit('refresh')
    $q.notify({ type: 'positive', message: 'Cadastro salvo.' })
  } catch (e) {
    error.value = apiError(e, 'Não foi possível salvar o cadastro. Confira os dados e tente novamente.')
  } finally {
    saving.value = false
  }
}

function leave() {
  if (!dirty.value) return true
  return new Promise(resolve => {
    $q.dialog({
      title: 'Sair sem salvar?', message: 'Você perderá as alterações do cadastro.',
      ok: { label: 'Sair sem salvar', color: 'negative', noCaps: true }, cancel: { label: 'Continuar editando', flat: true, noCaps: true }, focus: 'cancel',
    }).onOk(() => resolve(true)).onCancel(() => resolve(false)).onDismiss(() => resolve(false))
  })
}
onBeforeRouteUpdate(leave)
onBeforeRouteLeave(leave)
</script>

<style scoped>
.registration { display: grid; gap: 18px; grid-template-columns: minmax(0, 1fr); overflow-wrap: anywhere; }
h3 { font-size: 17px; font-weight: 750; letter-spacing: -.03em; line-height: 1.3; margin: 0; }
p { color: var(--kr-muted); font-size: 13px; margin: 3px 0 0; }
.ready { display: grid; grid-template-columns: 1fr 1fr; }
.ready > div { display: flex; gap: 11px; align-items: center; padding: 14px 20px; color: #80540a; }
.ready > div + div { border-left: 1px solid var(--kr-line); }
.ready .done { color: #006957; }
.ready small { display: block; font-size: 12px; color: var(--kr-muted); }
.group { display: grid; grid-template-columns: 230px minmax(0, 1fr); gap: 24px; padding: 20px; }
.fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(210px, 100%), 1fr)); gap: 14px; align-items: start; }
.wide { grid-column: 1 / -1; }
.save { position: sticky; bottom: 12px; z-index: 2; display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding: 10px 12px 10px 20px; }
.save p { flex: 1; margin: 0; }
.save.dirty { border-color: #e8c3d3; box-shadow: 0 8px 26px #10283a24; }
.save .q-btn { min-height: 44px; }
@media (max-width: 800px) {
  .group { grid-template-columns: minmax(0, 1fr); gap: 14px; padding: 16px 14px; }
  .ready > div { padding: 12px 14px; }
}
@media (max-width: 520px) {
  .ready { grid-template-columns: 1fr; }
  .ready > div + div { border-left: 0; border-top: 1px solid var(--kr-line); }
}
</style>
