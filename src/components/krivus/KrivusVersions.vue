<template>
  <q-dialog v-model="visible" :maximized="$q.screen.lt.sm" aria-label="Histórico de versões">
    <q-card class="kr-dialog versions">
      <header>
        <div><small>Histórico de versões</small><h2>{{ title }}</h2></div>
        <q-btn flat round icon="close" aria-label="Fechar histórico" v-close-popup />
      </header>
      <q-linear-progress v-if="loading" indeterminate aria-label="Carregando versões" />
      <p v-else-if="failed" role="alert">Não foi possível carregar o histórico.
        <q-btn flat no-caps color="primary" label="Tentar novamente" @click="load" />
      </p>
      <p v-else-if="!rows.length">Ainda não há versões registradas.</p>
      <ol v-else>
        <li v-for="(row, index) in rows" :key="row.versao" :class="{ latest: !index }">
          <div class="info">
            <strong>Versão {{ row.versao }}<span v-if="row.status"> · {{ row.status === 'finalizado' ? 'Finalizada' : 'Rascunho' }}</span><span
              v-if="row.no_portal" class="shared"> · No portal</span></strong>
            <p>{{ row.alteracao || (row.versao === 1 ? 'Primeira versão' : 'Motivo não informado') }}</p>
            <small>{{ day(row.data) }}<template v-if="row.responsavel"> · {{ row.responsavel }}</template></small>
          </div>
          <slot :row="row" :latest="!index" :close="close" />
        </li>
      </ol>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref } from 'vue'

const visible = ref(false)
const title = ref('')
const rows = ref([])
const loading = ref(false)
const failed = ref(false)
let loader = null
let request = 0

async function load() {
  const current = ++request
  loading.value = true
  failed.value = false
  try {
    const { data } = await loader()
    if (current === request) rows.value = [...data].sort((a, b) => b.versao - a.versao)
  } catch {
    if (current === request) failed.value = true
  } finally {
    if (current === request) loading.value = false
  }
}
function open(name, fetcher) {
  title.value = name
  loader = fetcher
  rows.value = []
  visible.value = true
  return load()
}
function close() { visible.value = false }
const day = value => value ? new Date(value).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : ''
defineExpose({ open, close, load })
</script>

<style scoped>
.versions { width: 560px; max-width: 96vw; padding: 20px 22px; color: #10283a; overflow-wrap: anywhere; }
header { display: flex; justify-content: space-between; align-items: start; gap: 10px; margin-bottom: 14px; }
h2 { font: 800 20px/1.3 Manrope, sans-serif; letter-spacing: -.03em; margin: 3px 0 0; }
small, p { color: #526979; font-size: 13px; }
p { margin: 3px 0; }
ol { list-style: none; margin: 0; padding: 0; }
li { display: flex; align-items: center; gap: 12px; padding: 13px 0; border-top: 1px solid #e3eaef; }
.info { flex: 1; min-width: 0; }
.info p { color: #10283a; font-size: 14px; }
.latest strong { color: #a41e55; }
.latest strong span { color: inherit; }
strong .shared { color: #087968; }
</style>
