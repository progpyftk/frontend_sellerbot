<template>
  <div class="midia" :class="{ compacta }">
    <div v-if="falhou" role="alert">Não foi possível abrir {{ anexo.nome }} neste navegador.</div>
    <p v-if="falhou && anexo.roteiro">{{ anexo.roteiro }}</p>
    <button v-if="!falhou && anexo.tipo === 'foto'" class="foto" :aria-label="'Ampliar foto · ' + anexo.nome" @click="ampliada = true">
      <img :src="url" :alt="anexo.nome" @error="falhar" />
      <q-icon name="zoom_in" />
    </button>
    <template v-else-if="!falhou && anexo.tipo === 'audio'">
      <audio ref="player" controls preload="metadata" :src="url" :aria-label="anexo.nome" @error="falhar" />
      <details v-if="anexo.roteiro">
        <summary>Ver texto do áudio</summary>
        <p>{{ anexo.roteiro }}</p>
      </details>
    </template>
    <a v-else-if="!falhou" :href="url" :download="anexo.nome">
      <q-icon :name="anexo.tipo === 'pdf' ? 'picture_as_pdf' : 'description'" size="26px" />
      <span>{{ anexo.nome }}<small>{{ anexo.tipo.toUpperCase() }} · {{ tamanho(anexo.arquivo.size) }}</small></span>
      <q-icon name="download" size="20px" />
    </a>
    <small v-if="compacta && ['foto', 'audio'].includes(anexo.tipo)">{{ anexo.nome }} · {{ tamanho(anexo.arquivo.size) }}</small>
    <q-dialog v-model="ampliada">
      <div class="zoom">
        <button aria-label="Fechar foto" @click="ampliada = false"><q-icon name="close" size="22px" /></button>
        <img :src="url" :alt="anexo.nome" />
        <span>{{ anexo.nome }}</span>
      </div>
    </q-dialog>
  </div>
</template>
<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'
import { tamanho } from './midias'

const props = defineProps({ anexo: { type: Object, required: true }, compacta: Boolean, visivel: { type: Boolean, default: true } })
const emit = defineEmits(['invalido'])
const ampliada = ref(false)
const falhou = ref(false)
const player = ref()
const url = ref('')
watch(() => props.anexo, (a, _, limpar) => {
  falhou.value = false
  ampliada.value = false
  const local = a.arquivo && URL.createObjectURL(a.arquivo)
  url.value = local || a.src
  if (local) limpar(() => URL.revokeObjectURL(local))
}, { immediate: true })
function falhar() {
  falhou.value = true
  emit('invalido')
}
function parar() {
  player.value?.pause()
  ampliada.value = false
}
watch(() => props.visivel, ativo => { if (!ativo) parar() })
onBeforeUnmount(parar)
</script>
<style scoped>
.midia { max-width: 100%; white-space: normal; overflow-wrap: anywhere; }
button, a { color: inherit; font: inherit; padding: 0; border: 0; background: transparent; cursor: pointer; }
.foto { position: relative; display: block; border-radius: 10px; overflow: hidden; background: #edf2f6; }
.foto img { display: block; width: 210px; max-width: 100%; height: 145px; object-fit: contain; }
.foto i, .zoom button { position: absolute; top: 6px; right: 6px; padding: 6px; color: white; background: #142a40cc; border-radius: 50%; }
.zoom { position: relative; border-radius: 14px; background: white; padding: 12px; overflow-wrap: anywhere; }
.zoom img { display: block; max-width: 100%; max-height: 72dvh; margin: 0 auto 10px; }
audio { display: block; width: 300px; max-width: 100%; height: 42px; }
summary { color: #8c1644; cursor: pointer; font-size: 12px; font-weight: 700; margin: 8px 0 0; }
p { margin: 6px 0; font-size: 13px; }
a { display: flex; align-items: center; gap: 9px; text-decoration: none; font-weight: 700; }
a i { color: #991849; }
small { display: block; color: #516680; font-size: 12px; font-weight: 500; }
.compacta .foto img { width: 90px; height: 56px; }
.compacta small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
