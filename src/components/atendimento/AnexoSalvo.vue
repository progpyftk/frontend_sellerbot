<template>
  <AnexoMidia v-if="local" :anexo="local" :visivel="visivel" />
  <button v-else class="abrir" @click="abrir" :disabled="carregando || !visivel">
    <q-icon :name="icone" size="22px" />
    <span>{{ anexo.nome }}<small>{{ estado }} · {{ tamanho(anexo.tamanho) }}</small></span>
  </button>
</template>
<script setup>
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import { baixarAnexo } from 'src/services/atendimentoService'
import AnexoMidia from './AnexoMidia.vue'
import { tamanho } from './midias'

const props = defineProps({ conversa: Number, mensagem: Number, anexo: Object, visivel: Boolean })
const local = shallowRef(null)
const carregando = ref(false)
const erro = ref(false)
const icone = computed(() => ({ foto: 'image', audio: 'headphones' })[props.anexo.tipo] || 'description')
const estado = computed(() => carregando.value ? 'Carregando…' : erro.value ? 'Falhou · Tentar novamente' : 'Carregar arquivo')
const req = new AbortController()
async function abrir() {
  if (carregando.value || !props.visivel) return
  carregando.value = true
  try {
    const arquivo = await baixarAnexo(props.conversa, props.mensagem, req.signal)
    if (arquivo.size !== props.anexo.tamanho || arquivo.type !== props.anexo.mime) throw Error()
    if (!req.signal.aborted) local.value = { ...props.anexo, arquivo }
  } catch { erro.value = true }
  finally { carregando.value = false }
}
onBeforeUnmount(() => req.abort())
</script>
<style scoped>
.abrir { padding: 6px 0; display: flex; align-items: center; gap: 8px; font: inherit; font-weight: 700;
  color: #264961; text-align: left; border: 0; background: transparent; cursor: pointer; }
small { display: block; font-weight: 500; }
</style>
