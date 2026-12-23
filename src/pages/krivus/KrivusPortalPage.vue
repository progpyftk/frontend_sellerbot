<template>
  <main class="portal">
    <header>
      <div>
        <KrivusLogo class="logo" aria-label="Krivus" />
        <h1>{{ client?.nome || 'Portal do cliente' }}</h1>
        <p>Entregas da consultoria</p>
      </div>
    </header>
    <section aria-live="polite">
      <q-spinner v-if="loading" aria-label="Carregando entregas" size="28px" />
      <article v-else-if="problem">
        <h2>{{ problem }}</h2>
        <button @click="load">Tentar novamente</button>
      </article>
      <article v-else-if="!client?.entregas.length">
        <h2>Nenhuma entrega disponível</h2>
        <p>Os materiais liberados pela Krivus aparecerão aqui.</p>
      </article>
      <article v-for="item in client?.entregas" :key="item.id">
        <small>Versão {{ item.versao }} · {{ dateLabel(item.liberada_em) }}</small>
        <h2>{{ item.titulo }}</h2>
        <button :disabled="opening !== null" :aria-expanded="preview?.id === item.id" @click="open(item)">
          {{ preview?.id === item.id ? 'Fechar documento' : opening === item.id ? 'Abrindo…' : 'Abrir documento' }}
          <q-icon :name="preview?.id === item.id ? 'expand_less' : 'expand_more'" />
        </button>
        <template v-if="preview?.id === item.id">
          <a :href="preview.url" :download="item.titulo + '.pdf'" rel="noreferrer">Baixar PDF</a>
          <iframe :src="preview.url" :title="item.titulo" referrerpolicy="no-referrer" />
        </template>
      </article>
    </section>
  </main>
</template>

<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { api } from 'src/boot/axios'
import KrivusLogo from 'src/components/landing/KrivusLogo.vue'

const route = useRoute()
const client = ref(null)
const loading = ref(true)
const problem = ref('')
const preview = ref(null)
const opening = ref(null)
let controller

// O portal é público e independente da sessão autenticada do SellerBot.
function request(suffix = '') {
  const base = api.defaults.baseURL.replace(/\/$/, '')
  const token = encodeURIComponent(route.params.token)
  return fetch(base + '/api/krivus/portal/' + token + '/' + suffix, {
    credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: controller.signal,
  })
}

function dateLabel(value) {
  return new Date(value).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
}

function close() {
  if (preview.value) URL.revokeObjectURL(preview.value.url)
  preview.value = null
}

async function load() {
  controller?.abort()
  controller = new AbortController()
  const { signal } = controller
  close()
  opening.value = null
  client.value = null
  problem.value = ''
  loading.value = true
  try {
    const response = await request()
    if (!response.ok) {
      if (!signal.aborted) problem.value = response.status === 404 ? 'Link inválido ou expirado' : 'Portal indisponível'
      return
    }
    const data = await response.json()
    if (!Array.isArray(data.entregas)) throw new Error()
    if (!signal.aborted) client.value = data
  } catch {
    if (!signal.aborted) problem.value = 'Não foi possível carregar as entregas'
  } finally {
    if (!signal.aborted) loading.value = false
  }
}

async function open(item) {
  if (preview.value?.id === item.id) return close()
  close()
  const { signal } = controller
  opening.value = item.id
  try {
    const response = await request('entregas/' + item.id + '/pdf/')
    if (!response.ok || !response.headers.get('content-type')?.startsWith('application/pdf')) throw new Error()
    const pdf = await response.blob()
    if (!signal.aborted) preview.value = { id: item.id, url: URL.createObjectURL(pdf) }
  } catch {
    if (!signal.aborted) {
      client.value = null
      problem.value = 'Entrega indisponível. Atualize a lista para conferir o acesso.'
    }
  } finally {
    if (!signal.aborted) opening.value = null
  }
}

watch(() => route.params.token, load, { immediate: true })
onBeforeUnmount(() => { controller?.abort(); close() })
</script>

<style scoped>
.portal { min-height: 100vh; background: #f2f6f7; color: #102638; font-family: Manrope, sans-serif; }
header { color: white; background: #102638; }
header div, section { max-width: 1060px; padding: 30px 5%; margin: auto; overflow-wrap: anywhere; }
.logo { width: 108px; }
.logo :deep(svg path:nth-child(2)) { fill: #f28ab4; }
h1, h2 { font-weight: 750; letter-spacing: -.04em; line-height: 1.2; }
h1 { color: white; font-size: clamp(28px, 5vw, 42px); margin: 22px 0 5px; }
h2 { font-size: 22px; margin: 6px 0; }
p { margin: 0; font-size: 16px; }
small { color: #006957; font-size: 13px; }
article { background: white; border: 1px solid #dfe6e9; padding: 22px; border-radius: 12px; margin-bottom: 14px; }
button, a { display: inline-flex; align-items: center; gap: 4px; padding: 0; margin-right: 14px; min-height: 44px; background: transparent; color: #982354; border: 0; font-weight: 700; cursor: pointer; }
iframe { width: 100%; height: 75vh; border: none; display: block; }
</style>
