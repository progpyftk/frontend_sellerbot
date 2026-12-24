<template>
  <div class="training">
    <p v-if="!client.logo_atualizado_em" class="kr-surface hint" role="status">Os documentos sairão sem o logo de {{ client.nome }}.
      <router-link :to="{ query: { ...$route.query, aba: 'cadastro' } }">Enviar logo no Cadastro</router-link></p>
    <KrivusProcedures :client="client" :documents="documents" :rows="procedures" :loading="loading" :failed="failed.procedures"
      @reload="load" @refresh="$emit('refresh')" @open-document="id => $emit('open-document', id)" @release="id => $emit('release', id)" />
    <KrivusCertificates :client="client" :options="options" :items="trainings" :loading="loading" :failed="failed.trainings" @reload="load" />
  </div>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import api from 'src/services/KrivusService'
import KrivusProcedures from './KrivusProcedures.vue'
import KrivusCertificates from './KrivusCertificates.vue'

const props = defineProps({
  client: { type: Object, required: true },
  documents: { type: Array, default: () => [] },
})
defineEmits(['refresh', 'open-document', 'release'])
const procedures = ref([])
const trainings = ref([])
const loading = ref(false)
const failed = reactive({ procedures: false, trainings: false })
// O termo cita a versão em uso: rascunho e versão arquivada ficam de fora.
const options = computed(() => props.documents.filter(d => d.tipo === 'pop' && d.status === 'finalizado' && !d.arquivado)
  .sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR')))
let request = 0

async function load() {
  const current = ++request
  loading.value = true
  async function read(name, target, promise) {
    try {
      const { data } = await promise
      if (current !== request) return
      target.value = data
      failed[name] = false
    } catch {
      if (current === request) failed[name] = true
    }
  }
  await Promise.all([
    read('procedures', procedures, api.getProcedures(props.client.slug)),
    read('trainings', trainings, api.getTrainings(props.client.slug)),
  ])
  if (current === request) loading.value = false
}
// Finalizar, revisar ou liberar um procedimento em outro diálogo recarrega os documentos da ficha.
watch(() => props.documents, load, { immediate: true })
</script>

<style scoped>
.training { display: grid; gap: 18px; grid-template-columns: minmax(0, 1fr); }
.hint { margin: 0; padding: 12px 20px; }
.hint a { color: var(--kr-wine); font-weight: 700; }
</style>
