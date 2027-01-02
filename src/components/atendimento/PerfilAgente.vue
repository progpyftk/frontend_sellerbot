<template>
  <section class="agent" aria-label="Perfil do agente">
    <h2>Agente de {{ atual.nome }}</h2>
    <p>Configure o atendimento desta empresa. As mudanças só valem para a simulação.</p>
    <div v-if="aviso" ref="feedback" class="feedback" role="status">
      {{ aviso }}
      <button v-if="!perfil || (conflito && !remoto)" :disabled="ocupado" @click="consultar">
        {{ conflito ? 'Comparar versões' : 'Tentar novamente' }}
      </button>
    </div>
    <section v-if="remoto" class="comparison" aria-label="Versão salva">
      <h3>Versão salva na empresa</h3>
      <dl>
        <template v-for="(titulo, chave) in campos" :key="chave">
          <dt>{{ titulo }}</dt><dd>{{ exibir(remoto, chave) }}</dd>
        </template>
      </dl>
      <button @click="usarServidor">Descartar rascunho e usar versão salva</button>
      <button @click="manterEdicao">Manter meu rascunho para revisar</button>
    </section>
    <div v-if="perfil" class="configuracao">
    <form @submit.prevent="salvar">
      <fieldset :disabled="ocupado" @input="limparSucesso">
        <legend v-if="conflito">Seu rascunho</legend>
        <h3>Identidade e canais</h3>
        <label class="ativo"><input type="checkbox" v-model="perfil.ativo" /> Ativo na simulação</label>
        <label>Nome do agente<input required maxlength="60" v-model.trim="perfil.nome" /></label>
        <label>Tom de voz
          <select v-model="perfil.tom">
            <option v-for="(nome, valor) in tons" :key="valor" :value="valor">{{ nome }}</option>
          </select>
        </label>
        <label>Canais do agente
          <select v-model="perfil.canais">
            <option v-for="(nome, valor) in canais" :key="valor" :value="valor">{{ nome }}</option>
          </select>
        </label>
        <label>Saudação personalizada
          <textarea rows="2" maxlength="300" v-model="perfil.saudacao" placeholder="Deixe em branco para usar o nome e o tom de voz." />
        </label>
        <h3>Conhecimento e limites</h3>
        <label>Conhecimento da empresa<textarea rows="4" maxlength="3000" v-model="perfil.conhecimento" /></label>
        <label>Regras comerciais<textarea rows="4" maxlength="2000" v-model="perfil.regras" /></label>
        <small>Use somente orientações de atendimento. Não inclua senhas, tokens ou dados de clientes.</small>
        <h3>Áudios, imagens e atendimento humano</h3>
        <label>Ao receber um anexo
          <select v-model="perfil.midias">
            <option v-for="(nome, valor) in midias" :key="valor" :value="valor">{{ nome }}</option>
          </select>
        </label>
        <label>Quando chamar a equipe
          <textarea rows="3" maxlength="600" v-model="perfil.escalonamento" placeholder="Ex. troca, pagamento ou dúvida sem resposta confirmada." />
        </label>
        <label>Mensagem de encaminhamento
          <textarea rows="2" maxlength="300" v-model="perfil.transicao" placeholder="Vou chamar alguém da equipe para ajudar você." />
        </label>
        <div class="acoes">
        <button class="save" :disabled="pausado || ocupado || conflito || !perfil.nome">
          {{ ocupado ? 'Aguarde…' : 'Salvar perfil' }}
        </button>
        <small v-if="alterado">Rascunho nesta aba até você trocar de empresa ou sair do Atendimento.</small>
        </div>
      </fieldset>
    </form>
    <PreviaAgente :perfil="perfil" />
    </div>
    <p v-else-if="ocupado" role="status">Carregando perfil…</p>
  </section>
</template>

<script setup>
import { computed, inject, onBeforeUnmount, ref, watch } from 'vue'
import { agente, salvarAgente } from 'src/services/atendimentoService'
import { centralKey } from './useCentral'
import PreviaAgente from './PreviaAgente.vue'
import { padroes, canais, midias, tons } from './previaAgente'

const props = defineProps({ visivel: Boolean, pausado: Boolean })
const { atual, validar, atualizar } = inject(centralKey)
const empresa = atual.value.id
const opcoes = { tom: tons, canais, midias }
const campos = { nome: 'Nome', tom: 'Tom', conhecimento: 'Conhecimento', regras: 'Regras',
  canais: 'Canais', saudacao: 'Saudação', midias: 'Anexos', escalonamento: 'Quando chamar a equipe',
  transicao: 'Mensagem de encaminhamento', ativo: 'Simulação' }
function exibir(dados, campo) {
  if (campo === 'ativo') return dados.ativo ? 'Ativa' : 'Desativada'
  return opcoes[campo] ? opcoes[campo][dados[campo]] : dados[campo] || 'Em branco'
}

const perfil = ref()
const original = ref()
const remoto = ref()
const conflito = ref(false)
const ocupado = ref(false)
const aviso = ref('')
const feedback = ref(null)
watch(aviso, texto => {
  if (texto && props.visivel) feedback.value?.scrollIntoView({ block: 'nearest' })
}, { flush: 'post' })
const alterado = computed(() => perfil.value && Object.keys(campos).some(k => perfil.value[k] !== original.value[k]))
const sessao = new AbortController()
const sucesso = 'Perfil salvo na simulação.'
function limparSucesso() {
  if (aviso.value === sucesso) aviso.value = ''
}
function carregar(dados) {
  original.value = dados
  perfil.value = { ...dados }
  remoto.value = undefined
  conflito.value = false
}
function usarServidor() {
  carregar(remoto.value)
  aviso.value = 'Versão salva carregada.'
}
function manterEdicao() {
  // Só avançar a versão após a escolha explícita. A confirmação ainda exige Salvar.
  const edicao = perfil.value
  carregar(remoto.value)
  perfil.value = { ...edicao, versao: original.value.versao }
  aviso.value = 'Revise o texto. Ao salvar, você substituirá a versão da empresa.'
}
function revogar() {
  perfil.value = original.value = remoto.value = undefined
  conflito.value = false
  aviso.value = 'Acesso ao perfil indisponível.'
  atualizar()
}
async function executar(gravar) {
  if (ocupado.value || !validar() || atual.value?.id !== empresa) return
  if (gravar && (props.pausado || conflito.value || !perfil.value?.nome)) return
  ocupado.value = true
  try {
    const { signal } = sessao
    const resposta = gravar ? await salvarAgente({ ...perfil.value }, signal) : await agente(signal)
    if (signal.aborted || !validar()) return
    if (resposta.empresa !== empresa || empresa !== atual.value?.id) return revogar()
    if (conflito.value) {
      remoto.value = { ...padroes, ...resposta.perfil }
      aviso.value = 'Compare as versões antes de continuar. Seu rascunho está abaixo.'
    } else {
      carregar({ ...padroes, ...resposta.perfil })
      aviso.value = gravar ? sucesso : ''
    }
  } catch (e) {
    if (sessao.signal.aborted || !validar()) return
    const status = e.response?.status
    if ([401, 403, 404].includes(status)) return revogar()
    if (gravar && status === 409) conflito.value = true
    if (conflito.value) aviso.value = 'O perfil mudou. Seu rascunho foi preservado. Consulte a versão salva.'
    else aviso.value = gravar
      ? 'Não foi possível confirmar o salvamento. Seu rascunho foi preservado. Tente salvar novamente.'
      : 'Não foi possível carregar o perfil.'
  } finally {
    ocupado.value = false
  }
}
const consultar = () => executar(false)
const salvar = () => executar(true)
function recarregar() {
  if (!alterado.value && !conflito.value) consultar()
}
watch(() => props.visivel, visivel => { if (visivel) recarregar() }, { immediate: true })
onBeforeUnmount(() => sessao.abort())
defineExpose({ recarregar })
</script>

<style scoped>
.agent { min-height: 0; overflow: auto; border-radius: 16px; background: white; padding: 22px; border: 1px solid #d3e0ea; }
h2, h3, legend { font: inherit; font-weight: 800; margin: 0; }
h2 { font-size: 18px; }
p { color: #4b6478; margin: 6px 0 16px; }
fieldset { border: none; margin: 0; padding: 0; min-width: 0; }
form, .feedback, .comparison { min-width: 0; max-width: 680px; }
.configuracao { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(300px, 1fr); align-items: start; gap: 32px; max-width: 1200px; }
.configuracao > section { position: sticky; top: 0; }
.agent { container: perfil / inline-size; }
fieldset h3 { font-size: 15px; padding: 18px 0 4px; margin-top: 18px; border-top: 1px solid #dbe5ec; }
fieldset h3:first-of-type { border: 0; margin: 0; padding-top: 0; }
.ativo { display: flex; gap: 7px; align-items: center; color: #385570; }
.ativo input { accent-color: #991849; width: 18px; height: 18px; }
.acoes { position: sticky; bottom: -1px; background: white; border-top: 1px solid #dbe5ec; padding: 12px 0; }
@container perfil (max-width: 730px) {
  .configuracao { display: block; }
  .configuracao > section { position: static; margin-top: 18px; }
}
.comparison, .feedback { padding: 12px 15px; border-radius: 10px; background: #eef5f9; margin-bottom: 14px; }
.comparison { background: #fffbf3; border: 1px solid #ead8af; }
dt { font-weight: 700; }
dd { white-space: pre-wrap; overflow-wrap: anywhere; margin: 0 0 8px; }
button { cursor: pointer; font: inherit; font-weight: 700; background: transparent; color: #991849; border: none; padding: 10px; }
button:disabled { opacity: .6; cursor: default; }
label { display: block; font-size: 13px; font-weight: 700; margin: 13px 0; }
small { display: block; color: #506678; font-size: 12px; margin-top: 6px; }
input:not([type=checkbox]), textarea, select { width: 100%; font: inherit; font-weight: 500; display: block; margin-top: 6px; border-radius: 9px; border: 1px solid #b0c5d2; background: white; padding: 10px; }
.save { background: #991849; color: white; border-radius: 9px; padding-inline: 20px; }
@media (max-width: 760px) { .agent { border-radius: 0; border: none; padding: 16px; } }
</style>
