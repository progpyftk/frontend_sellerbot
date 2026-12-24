<template>
  <section class="kr-surface logo">
    <div class="preview" :class="{ empty: !image }">
      <q-spinner v-if="loading" size="24px" aria-label="Carregando logo" />
      <img v-else-if="image" :src="image" :alt="'Logo de ' + client.nome" />
      <q-icon v-else name="image" size="28px" aria-hidden="true" />
    </div>
    <div class="text">
      <h3>Logo nos documentos</h3>
      <p v-if="failed" role="alert">Não foi possível mostrar o logo.
        <q-btn flat dense no-caps color="primary" label="Tentar novamente" @click="load" /></p>
      <p v-else>{{ client.logo_atualizado_em ? 'Entra sozinho em todos os documentos de ' + client.nome + '.' : 'Envie o logo de ' + client.nome + ' para personalizar os documentos.' }}</p>
      <p v-if="error" class="text-negative" role="alert">{{ error }}</p>
    </div>
    <div class="actions">
      <q-btn :outline="!!client.logo_atualizado_em" :unelevated="!client.logo_atualizado_em" no-caps color="primary" icon="upload"
        :label="client.logo_atualizado_em ? 'Trocar logo' : 'Enviar logo'" :loading="saving" @click="input.click()" />
      <q-btn v-if="client.logo_atualizado_em" flat round icon="delete_outline" aria-label="Remover logo" title="Remover logo" :disable="saving" @click="remove" />
      <input ref="input" type="file" accept="image/png,image/jpeg,image/webp" hidden @change="choose" />
      <small>PNG, JPG ou WebP até 5 MB</small>
    </div>
  </section>
</template>

<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'
import { useQuasar } from 'quasar'
import api from 'src/services/KrivusService'
import { apiError } from './journey'

const props = defineProps({ client: { type: Object, required: true } })
const emit = defineEmits(['refresh'])
const $q = useQuasar()
const input = ref(null)
const image = ref('')
const loading = ref(false)
const failed = ref(false)
const saving = ref(false)
const error = ref('')
let request = 0

function release() {
  if (image.value) URL.revokeObjectURL(image.value)
  image.value = ''
}
async function load() {
  const current = ++request
  failed.value = loading.value = false
  if (!props.client.logo_atualizado_em) return release()
  loading.value = true
  try {
    const { data } = await api.getLogo(props.client.slug)
    if (current !== request) return
    release()
    image.value = URL.createObjectURL(data)
  } catch {
    if (current === request) failed.value = true
  } finally {
    if (current === request) loading.value = false
  }
}
watch(() => props.client.logo_atualizado_em, load, { immediate: true })
onBeforeUnmount(() => { request++; release() })

async function run(action, message, fallback) {
  if (saving.value) return
  saving.value = true
  error.value = ''
  try {
    await action()
    emit('refresh')
    $q.notify({ type: 'positive', message })
  } catch (e) {
    error.value = apiError(e, fallback)
  } finally {
    saving.value = false
  }
}
function choose(event) {
  const [file] = event.target.files
  event.target.value = ''
  if (!file) return
  if (file.size > 5 * 1024 * 1024) {
    error.value = 'Envie uma imagem de até 5 MB.'
    return
  }
  return run(() => api.saveLogo(props.client.slug, file), 'Logo salvo.', 'Não foi possível salvar o logo.')
}
function remove() {
  $q.dialog({
    title: 'Remover o logo?', message: 'Os próximos documentos de ' + props.client.nome + ' sairão sem o logo.',
    ok: { label: 'Remover', color: 'negative', noCaps: true }, cancel: { label: 'Cancelar', flat: true, noCaps: true }, focus: 'cancel',
  }).onOk(() => run(() => api.deleteLogo(props.client.slug), 'Logo removido.', 'Não foi possível remover o logo.'))
}
</script>

<style scoped>
.logo { display: flex; align-items: center; gap: 18px; padding: 16px 20px; flex-wrap: wrap; }
.preview { display: grid; place-items: center; width: 132px; height: 72px; padding: 10px; border-radius: 11px; background: #dfe6eb; color: #526979; }
.preview.empty { background: #f4f7fa; border: 1px dashed #aec2d0; }
.preview img { max-width: 100%; max-height: 52px; object-fit: contain; }
.text { flex: 100 1 230px; min-width: 0; }
h3 { font-size: 17px; font-weight: 750; letter-spacing: -.03em; line-height: 1.3; margin: 0; }
p { margin: 3px 0 0; color: var(--kr-muted); font-size: 13px; }
.actions { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
.actions small { flex-basis: 100%; color: var(--kr-muted); font-size: 12px; }
.actions .q-btn { min-height: 44px; }
</style>
