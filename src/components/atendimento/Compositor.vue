<template>
  <div class="compositor" @keydown.esc="esc">
    <div v-if="aviso" class="nota" role="status">{{ aviso }}</div>
    <div v-if="erro" role="alert">{{ erro }}</div>
    <button v-if="conferirAnexo && !travado" class="revisar" @click="versaoAnexo = versao">
      A conversa mudou · Manter este anexo
    </button>
    <div v-if="anexo" class="anexo">
      <AnexoMidia :anexo="anexo" compacta :visivel="visivel" @invalido="invalido = true" />
      <button aria-label="Remover anexo" :disabled="travado" @click="remover"><q-icon name="close" /></button>
    </div>
    <div v-if="estado" class="gravacao">
      <span role="status">{{ estado === 'gravando' ? 'Gravando · ' + tempo : estado === 'pedindo' ? 'Aguardando microfone…' : 'Preparando áudio…' }}</span>
      <button aria-label="Cancelar gravação" @click="cancelar"><q-icon name="delete_outline" /></button>
      <button v-if="estado === 'gravando'" class="acao" aria-label="Parar gravação" @click="parar">
        <q-icon name="stop" /> Parar
      </button>
    </div>
    <div v-else class="linha">
      <input ref="arquivo" type="file" hidden :accept="formatos" @change="escolher" />
      <button aria-label="Anexar foto, áudio ou documento" :disabled="lendo || travado || !!anexo" @click="arquivo.click()">
        <q-icon name="attach_file" /><q-tooltip>Foto, áudio, PDF, DOCX ou XLSX · até 10 MB</q-tooltip>
      </button>
      <textarea v-model="texto" :disabled="travado" maxlength="4000" rows="2" aria-label="Rascunho"
        :placeholder="anexo ? 'Legenda opcional' : 'Escreva uma mensagem…'" @keydown.ctrl.enter.prevent="enviar" @keydown.meta.enter.prevent="enviar" />
      <button v-if="!anexo" :disabled="lendo || travado" aria-label="Gravar áudio" @click="gravar">
        <q-icon name="mic_none" /><q-tooltip>Gravar áudio · até 2 minutos</q-tooltip>
      </button>
      <button class="acao" :disabled="!pronto" :aria-label="rotulo" @click="enviar">
        <q-icon name="send" /><span v-if="rede">{{ rede }}</span><q-tooltip>{{ rotulo }}</q-tooltip>
      </button>
    </div>
    <div class="rodape">
      <small><q-icon name="science" /> {{ rede ? 'Simulação · Mensagem e anexo salvos no SellerBot' : 'Simulação nesta aba · Nada sai para o cliente' }}</small>
      <button v-if="temEnvios" :disabled="travado" @click="$emit('limpar')">Limpar envios</button>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import AnexoMidia from './AnexoMidia.vue'
import { anexoLocal, formatos, limite, verificarDocumento } from './midias'

const props = defineProps({
  rede: String, revisao: Boolean, versao: Number, travado: Boolean, aviso: String, visivel: Boolean, temEnvios: Boolean,
  simular: { type: Function, required: true },
})
const emit = defineEmits(['limpar', 'enviado'])
const texto = defineModel({ type: String, required: true })
const anexo = shallowRef(null)
const rotulo = computed(() => props.rede ? 'Simular envio pelo ' + props.rede : 'Simular envio')
const versaoAnexo = ref(null)
const invalido = ref(false)
const lendo = ref(false)
const arquivo = ref(null)
const erro = ref('')
const estado = ref('')
const segundos = ref(0)
const tempo = computed(() => Math.floor(segundos.value / 60) + ':' + String(segundos.value % 60).padStart(2, '0'))
const conferirAnexo = computed(() => anexo.value && props.rede && versaoAnexo.value !== props.versao)
const pronto = computed(() => !props.revisao && !conferirAnexo.value && !invalido.value && !lendo.value && !props.travado && !estado.value && !!(texto.value.trim() || anexo.value))
let sessao = 0
let gravador, stream, timer, limiteTempo
function remover() {
  anexo.value = null
  invalido.value = false
  erro.value = ''
}
function escolher(event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (file && !props.travado && props.visivel) preparar(file)
}
async function preparar(file) {
  const id = sessao
  const versao = props.versao
  lendo.value = true
  erro.value = ''
  try {
    const candidato = anexoLocal(file)
    await verificarDocumento(candidato)
    if (id === sessao) {
      versaoAnexo.value = versao
      anexo.value = candidato
    }
  } catch (e) {
    if (id === sessao) erro.value = e.message
  } finally { lendo.value = false }
}
async function enviar() {
  if (pronto.value && await props.simular(anexo.value)) {
    remover()
    emit('enviado')
  }
}
function liberar() {
  clearInterval(timer)
  clearTimeout(limiteTempo)
  stream?.getTracks().forEach(track => track.stop())
  stream = null
  gravador = null
  estado.value = ''
}
function cancelar() {
  sessao++
  if (gravador?.state === 'recording') gravador.stop()
  liberar()
}
function esc(event) {
  if (estado.value) {
    event.stopPropagation()
    cancelar()
  }
}
function parar() {
  if (gravador?.state !== 'recording') return
  estado.value = 'finalizando'
  gravador.stop()
  stream.getTracks().forEach(track => track.stop())
}
function falhar() {
  cancelar()
  erro.value = 'Não foi possível gravar. Confira a permissão do microfone ou anexe um áudio.'
}
async function gravar() {
  if (props.travado || !props.visivel || lendo.value || estado.value || anexo.value) return
  erro.value = ''
  const id = ++sessao
  estado.value = 'pedindo'
  try {
    if (!window.MediaRecorder) throw Error('Gravação indisponível')
    const microfone = await navigator.mediaDevices.getUserMedia({ audio: true })
    // A permissão pode chegar depois de trocar de conversa ou cancelar.
    if (id !== sessao) {
      microfone.getTracks().forEach(track => track.stop())
      return
    }
    stream = microfone
    const formato = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported(t))
    const rec = gravador = new MediaRecorder(stream, formato ? { mimeType: formato } : {})
    const partes = []
    let bytes = 0
    rec.ondataavailable = e => {
      if (id !== sessao) return
      bytes += e.data.size
      if (bytes > limite) {
        cancelar()
        erro.value = 'Áudio acima de 10 MB. Grave um trecho menor.'
      } else partes.push(e.data)
    }
    rec.onerror = () => { if (id === sessao) falhar() }
    rec.onstop = () => {
      if (id !== sessao) return
      liberar()
      const type = (rec.mimeType || partes[0]?.type || '').split(';')[0]
      const ext = { 'audio/mp4': 'm4a', 'audio/webm': 'webm', 'audio/ogg': 'ogg' }[type]
      preparar(new File(partes, 'Mensagem de voz.' + (ext || 'audio'), { type }))
    }
    rec.start(1000)
    segundos.value = 0
    estado.value = 'gravando'
    timer = setInterval(() => segundos.value++, 1000)
    limiteTempo = setTimeout(parar, 120000)
  } catch { if (id === sessao) falhar() }
}
defineExpose({ cancelar, remover })
function ocultar() { if (document.hidden) cancelar() }
watch(() => props.travado || !props.visivel, inativo => { if (inativo) cancelar() })
onMounted(() => document.addEventListener('visibilitychange', ocultar))
onBeforeUnmount(() => {
  cancelar()
  document.removeEventListener('visibilitychange', ocultar)
})
</script>
<style scoped>
.compositor { padding: 10px 14px max(9px, env(safe-area-inset-bottom)); border-top: 1px solid var(--line); }
.linha, .anexo, .gravacao, .rodape { display: flex; align-items: center; gap: 5px; }
.linha { padding: 4px; border: 1px solid #b8cbd6; border-radius: 14px; }
.linha:focus-within { border-color: var(--wine); }
button, textarea { background: transparent; font: inherit; border: 0; color: inherit; }
button { color: #405f79; border-radius: 10px; min-width: 40px; min-height: 40px; padding: 5px; cursor: pointer; font-size: 22px; }
button:focus-visible { outline: 2px solid #146897; }
button:enabled:hover { background: #f8e8f0; color: var(--wine); }
button:disabled { opacity: .46; cursor: default; }
.acao span { font-size: 11px; display: block; font-weight: 700; }
.revisar { color: var(--wine); font-size: 12px; font-weight: 700; }
.acao { background: var(--wine); color: white; }
textarea { flex: 1; min-width: 0; padding: 7px 2px; line-height: 20px; resize: none; outline: none; }
.rodape { justify-content: space-between; margin-top: 5px; color: #506780; }
.rodape small, .rodape button { font-size: 11px; }
.rodape button { color: var(--wine); font-weight: 700; min-height: 26px; white-space: nowrap; }
.anexo { justify-content: space-between; padding: 6px 10px; background: #f2f6fb; margin-bottom: 6px; border-radius: 10px; }
.anexo > :first-child { min-width: 0; }
.gravacao { color: #941340; font-size: 13px; font-weight: 700; min-height: 62px; }
.gravacao span { flex: 1; font-variant-numeric: tabular-nums; }
.gravacao .acao { padding-inline: 10px; font-size: 14px; }
.nota, [role=alert] { color: #415873; font-size: 12px; margin-bottom: 6px; }
[role=alert] { color: #9c1745; }
@media (max-width: 540px) { .compositor { padding-inline: 8px; } .linha { gap: 1px; } textarea { font-size: 16px; } }
</style>
