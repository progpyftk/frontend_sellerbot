<template>
  <main class="portal">
    <header>
      <div>
        <div class="mast"><KrivusLogo class="logo" aria-label="Krivus" />
          <button v-if="client" :disabled="loading || !!opening" @click="load"><q-icon name="refresh" />Atualizar</button>
        </div>
        <svg class="silk" viewBox="0 0 600 260" aria-hidden="true" preserveAspectRatio="none">
          <defs><linearGradient id="wave"><stop stop-color="#ff8abc"/><stop offset="1" stop-color="#58e2c6"/></linearGradient></defs>
          <path v-for="n in 26" :key="n" :d="'M0 260 C200 '+(240-6*n)+' 360 '+(35+9*n)+' 610 '+(n*4)" />
        </svg>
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
      <article v-else-if="!client?.entregas.length" class="empty">
        <q-icon name="folder_open" size="42px" />
        <h2>Nenhuma entrega disponível</h2>
        <p>Os materiais liberados pela Krivus aparecerão aqui.</p>
      </article>
      <article v-for="item in client?.entregas" :key="item.id" class="delivery">
        <q-icon name="picture_as_pdf" class="pdf-icon" size="26px" />
        <small>Versão {{ item.versao }} · {{ dateLabel(item.liberada_em) }}</small>
        <h2>{{ item.titulo }}</h2>
        <button :disabled="opening !== null" :aria-expanded="preview?.id === item.id" @click="open(item)">
          {{ preview?.id === item.id ? 'Fechar documento' : opening === item.id ? 'Abrindo…' : 'Abrir documento' }}
          <q-icon :name="preview?.id === item.id ? 'expand_less' : 'expand_more'" />
        </button>
        <template v-if="preview?.id === item.id">
          <a :href="preview.url" :download="item.titulo + '.pdf'" rel="noreferrer">Baixar PDF</a>
          <a :href="preview.url" target="_blank" rel="noopener noreferrer">Abrir em outra aba <q-icon name="open_in_new" /></a>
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
header { position:relative; isolation:isolate; background:linear-gradient(110deg,#0b2031,#153750 74%,#145051); overflow:hidden; }
header > div { padding-bottom:72px; }
.mast { padding:0; display:flex; justify-content:space-between; align-items:center; gap:18px; }
.mast button { margin:0; color:white; font-size:14px; }
.silk { position:absolute; z-index:-1; bottom:0; right:0; width:58%; height:100%; fill:none; stroke:url(#wave); stroke-width:1; opacity:.4; mask-image:linear-gradient(90deg,transparent,#000); }
section { position:relative; margin-top:-68px; }
article { box-shadow:0 10px 32px #0b20310b; border-radius:18px; padding:26px; }
.empty { text-align:center; padding:52px 20px; }
.empty i,.pdf-icon { color:#962452; background:#fbeaf2; padding:14px; border-radius:14px; box-sizing:content-box; margin-bottom:12px; }
.empty p { color:#526979; }
.pdf-icon { float:right; margin-left:8px; }
button:hover,a:hover { text-decoration:underline; }
a { margin-right:20px; }
iframe { margin-top:16px; background:#edf2f4; border-radius:12px; }
@media(prefers-reduced-motion:no-preference) {
  article,iframe { animation:reveal .38s ease-out; }
  .silk { animation:drift 1.2s ease-out; }
}
@keyframes reveal { from { opacity:0;transform:translateY(8px); } }
@keyframes drift { from { opacity:0;transform:translateX(5%); } }
@media(max-width:600px) { article { padding:18px; } .pdf-icon { font-size:18px!important; padding:10px; } }
</style>
