<template>
  <div class="barra">
    <span :class="{ alerta: !!saida.bloqueio }"><q-icon name="schedule" /> {{ prazo }}</span>
    <span v-if="persistir && resultado !== 'normal'" class="alerta">{{ cenarios[resultado] }}</span>
    <button v-if="saida.pendente" :disabled="travado" @click="conferir(saida.pendente)">Ver pendência</button>
    <button v-if="saida.controle" :disabled="travado" @click="abrir()">
      <q-icon name="tune" /> Simulador
    </button>
    <q-dialog v-model="aberto" :persistent="ocupada">
      <q-card class="simulador">
        <div class="row items-center no-wrap">
          <h2>{{ alvo ? 'Conferir envio' : 'Simulador' }}</h2>
          <q-space />
          <q-btn flat round dense icon="close" aria-label="Fechar simulador" :disable="ocupada" v-close-popup />
        </div>
        <div class="origem">{{ item.remetente }} · {{ rede(item.rede) }} · {{ item.conta }}</div>
        <p>Use apenas dados fictícios. Os testes ficam no SellerBot e ninguém recebe mensagens reais.</p>
        <div v-if="erro || aviso || falha" class="aviso" role="alert">{{ erro || aviso || falha }}</div>
        <template v-if="alvo">
          <blockquote>#{{ alvo.id }} · {{ new Date(alvo.instante).toLocaleString('pt-BR') }}
            <br />{{ alvo.texto || alvo.anexo?.nome || 'Saída em conferência' }}</blockquote>
          <template v-if="repetir">
            <p>Repetir esta mensagem com o mesmo texto e anexo no {{ rede(item.rede) }}?</p>
            <q-btn no-caps color="primary" unelevated label="Confirmar repetição" :disable="travado"
              @click="registrar({ acao: 'repetir', alvo: alvo.id })" />
          </template>
          <template v-else-if="alvo.entrega === 'pending' || alvo.entrega === 'sending'">
            <p>Aguardando confirmação do servidor. Só é possível cancelar uma reserva sem transmissão após um minuto.</p>
            <q-btn v-if="saida.pendente?.antiga && alvo.entrega === 'pending'" no-caps color="primary" unelevated
              label="Cancelar reserva" :disable="travado" @click="registrar({ acao: 'cancelar', alvo: alvo.id })" />
          </template>
          <template v-else>
            <p>Simule um recibo confirmado. Se o resultado continuar incerto, feche esta janela para manter o bloqueio.</p>
            <label>Recibo da simulação
              <select v-model="recibo" :disabled="travado">
                <option value="" disabled>Escolha o resultado</option>
                <option v-for="op in recibos" :key="op" :value="op">{{ cenarios[op] }}</option>
              </select>
            </label>
            <q-btn no-caps color="primary" unelevated label="Registrar recibo" :disable="travado || !recibo"
              @click="registrar({ acao: 'conciliar', alvo: alvo.id, resultado: recibo })" />
          </template>
        </template>
        <template v-else>
          <h3>Entrada do cliente</h3>
          <textarea v-model="texto" :disabled="travado" rows="3" maxlength="4000" aria-label="Mensagem do cliente"
            placeholder="Ex. Pode me enviar uma foto do produto?" />
          <input type="file" :accept="formatos" aria-label="Anexo do cliente" :disabled="travado" @change="escolher" />
          <small>Foto, áudio, PDF, DOCX ou XLSX · até 10 MB. O arquivo será salvo no SellerBot.</small>
          <label v-if="saida.recusado" class="aceite"><input v-model="retomar" type="checkbox" :disabled="travado" />
            Esta mensagem pede explicitamente para retomar o contato.</label>
          <q-btn no-caps color="primary" unelevated label="Receber mensagem" icon="move_to_inbox"
            :disable="travado || lendo || (!texto.trim() && (!arquivo || retomar))"
            @click="registrar({ acao: retomar ? 'retomar_contato' : 'cliente', texto: texto.trim() }, arquivo)" />
          <hr />
          <h3>Resposta da equipe</h3>
          <label>Salvar respostas e anexos
            <select v-model="persistir" :disabled="travado">
              <option :value="true">No histórico do SellerBot</option>
              <option :value="false">Só nesta aba, até sair da tela</option>
            </select>
          </label>
          <label v-if="persistir">Resultado da próxima resposta
            <select v-model="resultado" :disabled="travado">
              <option v-for="op in opcoes" :key="op" :value="op">{{ cenarios[op] }}</option>
            </select>
          </label>
          <div class="botoes">
            <button :disabled="travado || !saida.prazo" @click="registrar({ acao: 'expirar' })">Encerrar janela</button>
            <button :disabled="travado || saida.recusado" @click="registrar({ acao: 'recusar' })">Simular recusa</button>
            <button :disabled="travado" @click="registrar({ acao: saida.pausado ? 'continuar' : 'pausar' })">
              {{ saida.pausado ? 'Retomar' : 'Pausar' }} {{ rede(item.rede) }} desta empresa
            </button>
          </div>
          <q-btn class="full-width q-mt-md" no-caps outline color="primary" label="Voltar à conversa" :disable="ocupada" v-close-popup />
        </template>
      </q-card>
    </q-dialog>
  </div>
</template>
<script setup>
import { computed, ref, shallowRef, watch } from 'vue'
import { rede } from './useCentral'
import { anexoLocal, formatos, verificarDocumento } from './midias'

const props = defineProps({ item: Object, operar: Function, travado: Boolean, ocupada: Boolean,
  visivel: Boolean, aviso: String, falha: String })
const emit = defineEmits(['alterou', 'abrir'])
const persistir = defineModel('persistir', { type: Boolean })
const resultado = defineModel('resultado', { type: String })
const saida = computed(() => props.item.saida)
const aberto = ref(false)
const alvo = ref(null)
const repetir = ref(false)
const texto = ref('')
const retomar = ref(false)
const arquivo = shallowRef(null)
const erro = ref('')
const lendo = ref(false)
const recibo = ref('')
const cenarios = { normal: 'Padrão do canal', aceita: 'Aceita', enviada: 'Enviada', entregue: 'Entregue',
  lida: 'Lida', falha: 'Falha confirmada', incerta: 'Resultado incerto' }
const opcoes = computed(() => saida.value.recibos ? Object.keys(cenarios) : ['normal', 'aceita', 'falha', 'incerta'])
const recibos = computed(() => {
  const proximos = {
    unknown: ['aceita', 'enviada', 'falha', 'entregue', 'lida'],
    accepted: ['enviada', 'falha', 'entregue', 'lida'],
    sent: ['falha', 'entregue', 'lida'],
    delivered: ['lida'],
  }
  return (proximos[alvo.value?.entrega] || []).filter(x => opcoes.value.includes(x))
})
const prazo = computed(() => {
  const s = saida.value
  if (s.recusado) return 'Contato recusado'
  if (s.pausado) return 'Conta pausada'
  if (s.pendente) return 'Envio pendente'
  if (!s.prazo || s.bloqueio) return 'Janela encerrada'
  return 'Até ' + new Date(s.prazo).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
})
let sessao = 0
function abrir(msg = null, retry = false) {
  emit('abrir')
  sessao++
  alvo.value = msg
  repetir.value = retry
  texto.value = erro.value = recibo.value = ''
  retomar.value = lendo.value = false
  arquivo.value = null
  aberto.value = true
}
function conferir(msg, retry) {
  const original = props.item.mensagens.find(m => m.id === msg.id)
  abrir(original || { ...msg, entrega: msg.estado }, retry)
}
async function escolher(event) {
  const id = ++sessao
  arquivo.value = null
  erro.value = ''
  const file = event.target.files[0]
  lendo.value = !!file
  if (!file) return
  try {
    const candidato = anexoLocal(file)
    await verificarDocumento(candidato)
    if (id === sessao) arquivo.value = file
  } catch (e) {
    if (id === sessao) {
      erro.value = e.message
      event.target.value = ''
    }
  } finally { if (id === sessao) lendo.value = false }
}
async function registrar(dados, file) {
  erro.value = ''
  if (await props.operar(dados, file)) {
    aberto.value = false
    emit('alterou')
  }
}
watch(aberto, ativo => {
  if (!ativo) {
    sessao++
    arquivo.value = null
    texto.value = ''
  }
})
watch(() => props.visivel, ativo => { if (!ativo) aberto.value = false })
watch(() => props.item.versao, () => { if (alvo.value && !props.ocupada) aberto.value = false })
defineExpose({ conferir })
</script>
<style scoped>
.barra, .botoes { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.barra { font-size: 12px; padding: 4px 14px; color: #415873; border-top: 1px solid var(--line); }
.barra span:first-child { margin-right: auto; }
.alerta, .aviso { color: #983b10; }
button:not(.q-btn) { color: #8c1644; font: inherit; font-weight: 700; border: 0; background: none; padding: 6px 2px; cursor: pointer; }
button:disabled { opacity: .6; }
.simulador { width: 440px; max-width: 94vw; padding: 20px; color: #152d43; font-size: 14px; overflow-wrap: anywhere; }
h2, h3 { margin: 0; font-weight: 700; line-height: 1.4; letter-spacing: 0; }
h2 { font-size: 20px; }
h3 { font-size: 15px; margin-bottom: 8px; }
.origem { color: #871944; font-weight: 600; }
p, small, blockquote { color: #405a73; font-size: 13px; display: block; margin: 8px 0 14px; }
blockquote { border-left: 3px solid #871944; padding-left: 10px; max-height: 120px; overflow: auto; white-space: pre-wrap; }
label { display: block; font-size: 13px; }
textarea, select { display: block; width: 100%; border-radius: 8px; border: 1px solid #b8cbd6; font-size: 16px; padding: 8px; color: inherit; background: white; margin: 4px 0 12px; }
input { max-width: 100%; }
.aceite, .aviso { margin-bottom: 12px; }
hr { border: 0; border-top: 1px solid #d8e2e9; margin: 20px 0; }
.botoes { font-size: 13px; }
@media (max-height: 800px) {
  .simulador { padding: 14px 18px; }
  p, small { margin-block: 5px 10px; }
  hr { margin: 12px 0; }
  textarea, select { margin-bottom: 8px; padding: 6px 8px; }
}
</style>
