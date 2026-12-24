<template>
  <section class="accesses">
    <div class="kr-surface head">
      <div><h3>Acessos ao SellerBot</h3>
        <p>Logins de {{ client.nome }} para o painel de vendas. O CRM é interno e não aparece para eles.</p></div>
      <div class="actions">
        <q-btn v-if="data?.sem_limite.length" flat no-caps color="primary" label="Vincular login existente" @click="linking = true" />
        <q-btn unelevated no-caps color="primary" icon="person_add" label="Novo acesso" :disable="!data" @click="dialog.open()" />
      </div>
    </div>

    <q-linear-progress v-if="loading && !data" indeterminate aria-label="Carregando os acessos" />
    <div v-if="failed" class="kr-surface empty" role="alert">Não foi possível carregar os acessos.
      <q-btn flat no-caps color="primary" label="Tentar novamente" @click="load" /></div>
    <div v-else-if="data && !data.acessos.length" class="kr-surface empty">
      <q-icon name="vpn_key" size="30px" /><strong>Nenhum acesso criado</strong>
      <p>Crie um login e escolha as contas e as áreas que ele pode abrir.</p>
    </div>

    <template v-if="data && !failed">
      <article v-for="access in data.acessos" :key="access.id" class="kr-surface card" :class="{ blocked: !access.ativo }">
        <div class="who">
          <div><strong>{{ access.username }}</strong><span class="pill" :class="access.ativo ? 'ok' : 'late'">{{ access.ativo ? 'Ativo' : 'Bloqueado' }}</span>
            <small>{{ access.email || 'Sem e-mail' }} · {{ access.ultimo_acesso ? 'Último login em ' + displayDate(access.ultimo_acesso) : 'Ainda não entrou' }}</small></div>
          <div class="actions">
            <q-btn flat no-caps color="primary" icon="tune" label="Contas e áreas" @click="dialog.open(access)" />
            <q-btn flat no-caps icon="key" label="Nova senha" :loading="busy === access.id + 'key'" @click="askPassword(access)" />
            <q-btn flat no-caps :icon="access.ativo ? 'block' : 'lock_open'" :color="access.ativo ? 'negative' : 'positive'"
              :label="access.ativo ? 'Bloquear' : 'Desbloquear'" :loading="busy === access.id + 'ativo'" @click="askActive(access)" />
          </div>
        </div>
        <dl>
          <div><dt>Contas</dt><dd>{{ accountNames(access) || 'Nenhuma conta liberada' }}</dd></div>
          <div v-for="level in ['edicao', 'consulta']" :key="level"><dt>{{ levelLabels[level] }}</dt><dd>{{ areaNames(access, level) || 'Nenhuma área' }}</dd></div>
        </dl>
      </article>
    </template>

    <KrivusAccessDialog v-if="data" ref="dialog" :client="client" :options="data" @saved="saved" />

    <q-dialog v-model="linking">
      <q-card class="kr-dialog small-dialog" role="dialog" aria-label="Vincular login existente">
        <h2>Vincular login existente</h2>
        <p>Estes logins entram hoje sem limite de áreas. Ao vincular, nada muda até você ajustar as áreas.</p>
        <q-select v-model="chosen" outlined label="Login" :options="linkOptions" emit-value map-options />
        <q-card-actions align="right"><q-btn flat no-caps label="Cancelar" v-close-popup />
          <q-btn unelevated no-caps color="primary" label="Vincular" :disable="!chosen" :loading="busy === 'link'" @click="link" /></q-card-actions>
      </q-card>
    </q-dialog>

    <q-dialog :model-value="!!credentials" persistent>
      <q-card v-if="credentials" class="kr-dialog small-dialog" role="dialog" aria-label="Dados de acesso">
        <h2>Copie a senha agora</h2>
        <p>Ela não aparece de novo. Se perder, gere outra senha.</p>
        <pre>{{ message }}</pre>
        <q-card-actions align="right">
          <q-btn flat no-caps color="primary" icon="content_copy" label="Copiar" @click="copy" />
          <q-btn unelevated no-caps color="primary" label="Já guardei" @click="credentials = null" /></q-card-actions>
      </q-card>
    </q-dialog>
  </section>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { copyToClipboard, useQuasar } from 'quasar'
import api from 'src/services/KrivusService'
import KrivusAccessDialog from './KrivusAccessDialog.vue'
import { apiError, displayDate } from './journey'

const props = defineProps({ client: { type: Object, required: true } })
const $q = useQuasar()
const data = ref(null)
const loading = ref(false)
const failed = ref(false)
const busy = ref('')
const dialog = ref(null)
const linking = ref(false)
const chosen = ref(null)
const credentials = ref(null)
const levelLabels = { edicao: 'Pode editar', consulta: 'Só consulta' }

const linkOptions = computed(() => data.value.sem_limite.map(user => ({ value: user.id, label: [user.username, user.email].filter(Boolean).join(' · ') })))
const message = computed(() => `SellerBot: ${window.location.origin}/login\nUsuário: ${credentials.value.username}\nSenha: ${credentials.value.senha}\n\nTroque a senha em Configurações no primeiro acesso.`)
const accountNames = access => access.contas.map(ref => data.value.contas.find(a => a.canal === ref.canal && a.id === ref.id)?.nome).filter(Boolean).join(', ')
const areaNames = (access, level) => data.value.areas.filter(area => access.areas[area.id] === level).map(area => area.nome).join(', ')

async function load() {
  loading.value = true
  failed.value = false
  try {
    data.value = (await api.getAccesses(props.client.slug)).data
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
onMounted(load)

function saved(access) {
  if (access.senha) credentials.value = { username: access.username, senha: access.senha }
  else $q.notify({ type: 'positive', message: 'Acesso atualizado.' })
  load()
}

async function run(key, action, fallback) {
  if (busy.value) return
  busy.value = key
  try {
    await action()
  } catch (e) {
    $q.notify({ type: 'negative', message: apiError(e, fallback) })
  } finally {
    busy.value = ''
  }
}
function confirm(title, text, label, color, action) {
  $q.dialog({ title, message: text, ok: { label, color, unelevated: true, noCaps: true }, cancel: { label: 'Cancelar', flat: true, noCaps: true }, focus: 'cancel' }).onOk(action)
}
function askPassword(access) {
  confirm(`Gerar nova senha para ${access.username}?`, 'A senha atual deixa de funcionar agora. Quem já está dentro pode continuar por até 2 horas.', 'Gerar senha', 'primary',
    () => run(access.id + 'key', async () => {
      const { data: result } = await api.resetAccessPassword(props.client.slug, access.id)
      credentials.value = { username: access.username, senha: result.senha }
    }, 'Não foi possível gerar a senha.'))
}
function askActive(access) {
  const change = () => run(access.id + 'ativo', async () => {
    await api.updateAccess(props.client.slug, access.id, { ativo: !access.ativo })
    await load()
  }, 'Não foi possível mudar o acesso.')
  if (!access.ativo) return change()
  confirm(`Bloquear ${access.username}?`, 'O login para de funcionar imediatamente. Contas e áreas ficam guardadas para quando você desbloquear.', 'Bloquear', 'negative', change)
}
function link() {
  run('link', async () => {
    const { data: access } = await api.linkAccess(props.client.slug, chosen.value)
    linking.value = false
    chosen.value = null
    await load()
    dialog.value?.open(data.value.acessos.find(a => a.id === access.id))
  }, 'Não foi possível vincular o login.')
}
async function copy() {
  try {
    await copyToClipboard(message.value)
    $q.notify({ type: 'positive', message: 'Dados copiados.' })
  } catch {
    $q.notify({ type: 'warning', message: 'Selecione o texto e copie manualmente.' })
  }
}
</script>

<style scoped>
.accesses { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; overflow-wrap: anywhere; }
h3 { font-size: 17px; font-weight: 750; letter-spacing: -.03em; line-height: 1.3; margin: 0; }
p { color: var(--kr-muted); font-size: 13px; margin: 3px 0 0; }
.head, .who { display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; }
.head, .card { padding: 18px 20px; }
.actions { display: flex; flex-wrap: wrap; gap: 4px; }
.actions .q-btn { min-height: 44px; }
.who strong { font-size: 16px; }
.who small { display: block; color: var(--kr-muted); font-size: 13px; margin-top: 2px; }
.pill { margin-left: 8px; padding: 3px 9px; border-radius: 20px; font-size: 12px; font-weight: 700; }
.pill.ok { background: #ddf3eb; color: #006957; }
.pill.late { background: #fbe5ef; color: #8b2652; }
dl { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; margin: 14px 0 0; padding-top: 14px; border-top: 1px solid var(--kr-line); }
dt { color: var(--kr-muted); font-size: 12px; }
dd { margin: 2px 0 0; font-size: 14px; }
.blocked dl { opacity: .65; }
.empty { padding: 34px 20px; text-align: center; }
.empty strong { display: block; margin-top: 6px; }
.small-dialog { width: 460px; max-width: 94vw; padding: 20px 22px 10px; display: grid; gap: 12px; color: #10283a; }
.small-dialog h2 { font: 800 20px/1.3 Manrope, sans-serif; letter-spacing: -.03em; margin: 0; }
.small-dialog p { color: #526979; margin: 0; }
pre { margin: 0; padding: 14px; border-radius: 10px; background: #f1f5f8; font-size: 13px; white-space: pre-wrap; user-select: all; }
@media (max-width: 700px) { dl { grid-template-columns: minmax(0, 1fr); gap: 10px; } .head, .card { padding: 16px 14px; } }
</style>
