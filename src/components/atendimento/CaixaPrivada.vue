<template>
  <div class="inbox" :class="{ selected: selecionada }" @keydown.esc="voltar">
    <div v-if="falha" class="alert" role="alert">
      <q-icon name="wifi_off" /> {{ falha }}
      <button v-if="!indisponivel" @click="sincronizar()">Tentar de novo</button>
    </div>
    <div v-if="!indisponivel" class="workspace" :class="{ comercial: atual && venda }">
      <aside aria-label="Caixa de entrada">
        <div class="filters" :inert="ocupada || undefined">
          <span class="sr-only" role="status" aria-live="polite">{{ avisoEntrada }}</span>
          <div class="heading"><h2>Mensagens privadas</h2><span class="count" v-if="!falha">{{ total }}</span></div>
          <label class="search">
            <q-icon name="search" size="19px" />
            <input v-model="filtros.busca" type="search" aria-label="Buscar contato" placeholder="Buscar contato ou mensagem" maxlength="150" />
          </label>
          <div class="networks" role="group" aria-label="Canal">
            <button v-for="(label, value) in redes" :key="value" :aria-pressed="filtros.rede === value"
              @click="filtros.rede = value">
              <q-icon v-if="value" :name="'mdi-' + value" :class="value" />{{ label }}
            </button>
          </div>
          <div class="selects">
            <select v-model="filtros.estado" aria-label="Estado">
              <option value="">Todos os estados</option>
              <option v-for="(label, value) in estados" :key="value" :value="value">{{ label }}</option>
            </select>
            <select v-model="filtros.responsavel" aria-label="Responsável">
              <option value="">Toda a equipe</option>
              <option value="minhas">Minhas</option>
              <option value="livres">Sem responsável</option>
            </select>
          </div>
        </div>
        <div class="rows" ref="lista">
          <button v-for="row in linhas" :key="row.id" :data-id="row.id" class="thread"
            :aria-current="row.id === selecionada" :disabled="ocupada" @click="selecionar(row.id)">
            <span class="avatar" :class="row.rede">{{ iniciais(row.remetente) }}
              <q-icon :name="'mdi-' + row.rede" />
            </span>
            <span class="summary">
              <span class="line"><b>{{ row.remetente }}</b><small v-if="novas.has(row.id)" class="nova-entrada">Nova mensagem</small><time>{{ hora(row.atualizada) }}</time></span>
              <span class="account">{{ redes[row.rede] }} · {{ row.conta }}</span>
              <span class="preview" v-if="!row.simulada && !row.trecho && exemplo(row.exemplo).length"><q-icon name="photo_camera" /> Foto · <q-icon name="mic" /> Áudio do cliente</span>
              <span class="preview" v-else>{{ previa(row) }}</span>
              <span class="line tags">
                <span class="status" :class="row.estado">{{ estados[row.estado] }}</span>
                <q-icon v-if="row.revisao" name="report_problem" color="warning" aria-label="Revisão necessária" />
                <small>{{ row.minha ? 'Você' : row.responsavel?.nome }}</small>
              </span>
            </span>
          </button>
          <div v-if="!linhas.length && !falha" class="empty" role="status">
            <q-icon :name="carregando ? 'hourglass_empty' : 'search_off'" />
            {{ carregando ? 'Carregando conversas…' : 'Nenhuma conversa encontrada' }}
            <button v-if="temFiltro" class="link" @click="resetar">Limpar filtros</button>
          </div>
          <button v-if="cursor" class="more" :disabled="carregando" @click="sincronizar(true)">Carregar mais</button>
        </div>
      </aside>

      <section class="detail" aria-label="Conversa privada" :aria-busy="ocupada">
        <div v-if="!atual" class="empty placeholder">
          <button v-if="selecionada" class="link" @click="voltar">Voltar à lista</button>
          <div class="illustration" aria-hidden="true"><q-icon name="forum" /><q-icon name="lock" /></div>
          <h2>{{ selecionada ? 'Abrindo conversa…' : 'Selecione uma conversa' }}</h2>
          <span v-if="!selecionada">Confira o histórico e assuma o atendimento.</span>
        </div>
        <template v-else>
          <header class="identity">
            <button class="icon back" @click="voltar" aria-label="Voltar à lista"><q-icon name="arrow_back" /></button>
            <div class="title">
              <h2 ref="titulo" tabindex="-1">{{ atual.remetente }}</h2>
              <span><q-icon :name="'mdi-' + atual.rede" :class="atual.rede" /> {{ redes[atual.rede] }} · {{ atual.conta }} · Privada</span>
            </div>
            <button ref="botaoVenda" class="icon sale-toggle" aria-label="Painel de venda" :aria-expanded="venda" @click="alternarVenda">
              <span>Venda</span>
              <q-icon name="shopping_bag" />
              <q-tooltip>Histórico e venda</q-tooltip>
            </button>
            <button v-if="pode('assumir')" class="main-action" :disabled="travado" @click="agir('assumir')">
              <q-icon name="person_add_alt" /> Assumir
            </button>
            <button v-if="pode('reabrir')" class="main-action" :disabled="travado" @click="agir('reabrir')">Reabrir</button>
            <button v-if="pode('resolver')" class="main-action" :disabled="travado" @click="agir('resolver')">
              <q-icon name="done" /> Resolver
            </button>
          </header>
          <div class="assignment">
            <span class="status" :class="atual.estado">{{ estados[atual.estado] }}</span>
            <span class="operator"><q-icon name="person_outline" />
              {{ atual.minha ? 'Você' : atual.responsavel?.nome || 'Sem responsável' }}
            </span>
            <span class="grow" />
            <button v-if="pode('aguardar')" :disabled="travado" @click="agir('aguardar')">Aguardar cliente</button>
            <button v-if="pode('retomar')" :disabled="travado" @click="agir('retomar')">Retomar</button>
            <button v-if="pode('transferir') && atual.destinos.length" :disabled="travado" @click="abrirTransferencia">
              <q-icon name="swap_horiz" /> Transferir
            </button>
          </div>
          <div v-if="aviso" class="alert" role="status">{{ aviso }}</div>
          <div class="history" ref="historico" tabindex="0" aria-label="Histórico">
            <button v-if="atual.cursor" class="more" @click="anteriores">Mensagens anteriores</button>
            <div v-if="!atual.mensagens.length" class="empty">Ainda não há mensagens.</div>
            <template v-for="(msg, i) in historicoComExemplos" :key="msg.id">
              <article v-if="msg.amostra" class="bubble amostra">
                <AnexoMidia :anexo="msg.amostra" :visivel="visivel" />
                <footer>{{ msg.amostra.roteiro ? 'Voz sintética' : 'Foto de exemplo' }} · Cliente</footer>
              </article>
              <template v-else>
                <div v-if="data(msg.instante) !== data(historicoComExemplos[i-1]?.instante)" class="day">{{ data(msg.instante) }}</div>
                <article class="bubble" :class="{ outgoing: saida(msg) }">
                  <strong v-if="saida(msg)">{{ msg.tipo === 'own' ? 'Equipe · SellerBot' : 'Resposta externa' }}</strong>
                  <blockquote v-if="msg.citada">{{ msg.citada.texto }}</blockquote>
                  <AnexoSalvo v-if="msg.anexo" :conversa="atual.id" :mensagem="msg.id" :anexo="msg.anexo" :visivel="visivel" />
                  <div v-if="msg.tipo === 'unsupported' || msg.tipo === 'external_media'" class="media">
                    <q-icon name="headset" /> Mídia sem suporte · revisão necessária
                  </div>
                  <div v-else>{{ msg.texto }}</div>
                  <footer>
                    <span v-if="msg.processamento === 'pending' || msg.processamento === 'processing'">Processando</span>
                    <button v-if="persistente && atual.minha && !atual.bloqueio" :disabled="travado" class="link"
                      @click="citar(msg)"><q-icon name="reply" /> Citar</button>
                    <span v-if="msg.simulada && msg.tipo === 'own'">{{ msg.operador }}</span>
                    <span v-if="msg.entrega" :class="{ problema: ['failed','unknown','cancelled'].includes(msg.entrega) }">{{ recibos[msg.entrega] }}</span>
                    <time :datetime="msg.instante">{{ hora(msg.instante) }}</time>
                  </footer>
                  <div v-if="msg.simulada && msg.tipo === 'own' && atual.saida?.controle" class="conferir">
                    <button v-if="['unknown','accepted','sent','delivered'].includes(msg.entrega)" class="link"
                      :disabled="travado" @click="simulador.conferir(msg)">Conferir recibo</button>
                    <button v-if="['failed','cancelled'].includes(msg.entrega) && !msg.repetida && !bloqueio && persistente" class="link"
                      :disabled="travado" @click="simulador.conferir(msg, true)">Repetir envio</button>
                    <span v-if="msg.repetida">Repetição já registrada</span>
                  </div>
                </article>
              </template>
            </template>
            <article v-for="m in locais" :key="m.id" class="bubble outgoing ensaio">
              <AnexoMidia v-if="m.anexo" :anexo="m.anexo" :visivel="visivel" />
              <div v-if="m.texto">{{ m.texto }}</div>
              <footer><span>Envio simulado</span><span v-if="atual.saida">Só nesta aba</span><time :datetime="m.instante">{{ hora(m.instante) }}</time></footer>
            </article>
          </div>
          <button v-if="entradaAbaixo" class="link mais-novas" @click="rolar">Nova mensagem ↓</button>
          <SimuladorConversa v-if="atual.saida" ref="simulador" :key="'demo-' + chave(atual)" :item="atual" :operar="operar"
            :ocupada="ocupada" :travado="travado" :visivel="visivel" :aviso="aviso" :falha="falha"
            v-model:persistir="persistir" v-model:resultado="resultado" @alterou="rolar" @abrir="prepararSimulador" />
          <div v-if="citada && persistente" class="citada">
            <q-icon name="reply" /><span>{{ citada.texto || citada.anexo?.nome || 'Anexo' }}</span>
            <button aria-label="Remover citação" :disabled="ocupada" @click="citada = null"><q-icon name="close" /></button>
          </div>
          <button v-if="persistente && desatualizado && !bloqueio" class="link revisar" :disabled="travado"
            @click="revisar">Revisei o rascunho e quero mantê-lo</button>
          <Compositor ref="compositor" :key="chave(atual)" v-model="rascunho" :visivel="visivel"
            :rede="persistente ? redes[atual.rede] : ''" :revisao="persistente && desatualizado" :versao="atual.versao"
            :travado="travado || !!bloqueio || !atual.minha"
            :aviso="bloqueio || (desatualizado ? 'A conversa mudou. Revise seu rascunho.' : '')"
            :simular="enviar" :tem-envios="!!locais.length" @enviado="rolar" @limpar="limparEnvios" />
        </template>
      </section>
      <PainelVenda ref="painel" v-if="atual && venda" :key="[atual.empresa, atual.canal, atual.id, atual.versao, atual.bloqueio].join('/')"
        :item="atual" :travado="travado" v-model:produto="produto" v-model:valor="valor" @vender="vender" @fechar="fecharVenda"
        @revalidar="sincronizar()" />
    </div>
    <q-dialog v-model="transferir">
      <q-card v-if="atual" class="q-pa-lg" style="width: 360px; max-width: 92vw">
        <h2>Transferir conversa</h2>
        <p class="q-mt-sm">{{ atual.remetente }} · {{ redes[atual.rede] }} · {{ atual.conta }}</p>
        <q-select outlined dense v-model="destino" label="Novo responsável" option-label="nome" option-value="id"
          emit-value map-options :options="atual.destinos" />
        <div class="row justify-end q-gutter-sm q-mt-md">
          <q-btn flat no-caps label="Cancelar" v-close-popup />
          <q-btn unelevated color="primary" no-caps label="Confirmar transferência" :disable="!destino || travado"
            @click="confirmarTransferencia" />
        </div>
      </q-card>
    </q-dialog>
  </div>
</template>

<script setup>
import { computed, inject, nextTick, ref, watch } from 'vue'
import { chave, useCaixa } from 'src/components/atendimento/useCaixa'

import SimuladorConversa from './SimuladorConversa.vue'
import AnexoSalvo from './AnexoSalvo.vue'
import AnexoMidia from './AnexoMidia.vue'
import Compositor from './Compositor.vue'
import { exemplo } from './midias'
import PainelVenda from './PainelVenda.vue'
import { centralKey } from './useCentral'

defineProps({ visivel: Boolean })
const { atualizar, atual: empresa } = inject(centralKey)
const venda = ref(window.matchMedia('(min-width: 1380px)').matches)
const { filtros, linhas, total, cursor, atual, selecionada, carregando, ocupada, travado, falha, aviso, indisponivel,
  operar, novas, avisoEntrada, confirmado, locais, simular, limparEnvios, rascunho, desatualizado, abrir, fechar, sincronizar, agir } = useCaixa(atualizar, empresa.value.id)
defineExpose({ selecionar, sincronizar, ocupada, indisponivel })

const redes = { '': 'Todos', whatsapp: 'WhatsApp', instagram: 'Instagram' }
const estados = { nova: 'Nova', atendimento: 'Em atendimento', aguardando: 'Aguardando cliente', resolvida: 'Resolvida' }
const recibos = { pending: 'Reservada', sending: 'Em envio', accepted: 'Aceita · entrega não informada',
  unknown: 'Resultado incerto', cancelled: 'Cancelada antes do envio', sent: 'Enviada', delivered: 'Entregue', read: 'Lida', failed: 'Falha na entrega' }
const pode = acao => atual.value?.acoes.includes(acao)
const temFiltro = computed(() => Object.values(filtros).some(Boolean))
const resetar = () => Object.keys(filtros).forEach(key => { filtros[key] = '' })
const saida = m => ['external', 'own', 'external_media'].includes(m.tipo)
const iniciais = nome => nome.trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase()
function previa(row) {
  if (row.trecho) {
    const inicio = Math.max(0, row.trecho.toLowerCase().indexOf(filtros.busca.trim().toLowerCase()) - 12)
    return (inicio ? '…' : '') + row.trecho.slice(inicio)
  }
  return row.previa || (row.tipo ? 'Mídia sem suporte' : 'Sem mensagens')
}
const hora = iso => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const data = iso => iso && new Date(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })
const titulo = ref(null)
const historico = ref(null)
const lista = ref(null)
const transferir = ref(false)
const destino = ref(null)

function abrirTransferencia() {
  destino.value = null
  transferir.value = true
}
function confirmarTransferencia() {
  transferir.value = false
  agir('transferir', destino.value)
}
watch(() => [atual.value?.id, atual.value?.versao].join('/'), () => { transferir.value = false })

const botaoVenda = ref(null)
const painel = ref(null)
const compositor = ref(null)

const produto = ref('')
const valor = ref('')
function limparOferta() {
  produto.value = valor.value = ''
}
watch(() => [atual.value?.id, atual.value?.minha, atual.value?.bloqueio].join('/'), limparOferta)
async function vender(dados) {
  if (await agir('venda', dados) && dados.acao === 'oportunidade') limparOferta()
}

const simulador = ref(null)
const modos = new Map()
const persistir = ref(true)
const persistente = computed(() => !!atual.value?.saida && persistir.value)
const bloqueio = computed(() => atual.value?.bloqueio || atual.value?.saida?.bloqueio)
const resultado = ref('normal')
const citada = ref(null)
const entradaAbaixo = ref(false)
const historicoComExemplos = computed(() => {
  const item = atual.value
  const mensagens = [...item.mensagens]
  const i = mensagens.findIndex(m => m.simulada)
  const indice = i < 0 ? mensagens.length : i
  if (!item.cursor || indice > 0) {
    const instante = mensagens[indice - 1]?.instante
    mensagens.splice(indice, 0, ...exemplo(item.exemplo).map(a => ({ amostra: a, id: item.id + a.tipo, instante })))
  }
  return mensagens
})
function prepararSimulador() {
  aviso.value = ''
  compositor.value?.cancelar()
}
function citar(msg) {
  citada.value = msg
  compositor.value?.$el.querySelector('textarea')?.focus()
}
function revisar() { rascunho.value = rascunho.value.trim() }
function limparSelecao() {
  citada.value = null
  resultado.value = 'normal'
}
watch(() => atual.value?.id, () => {
  limparSelecao()
  persistir.value = atual.value ? modos.get(chave(atual.value)) ?? true : true
  entradaAbaixo.value = false
})
watch(persistir, salvo => {
  if (atual.value) modos.set(chave(atual.value), salvo)
  limparSelecao()
})
watch(confirmado, () => {
  compositor.value?.remover()
  limparSelecao()
})
watch(() => atual.value?.mensagens.at(-1)?.id, (id, antes) => {
  const el = historico.value
  if (!el || !antes || !id || atual.value.mensagens.at(-1)?.tipo !== 'inbound') return
  if (el.scrollHeight - el.scrollTop - el.clientHeight < 80) rolar()
  else entradaAbaixo.value = true
})
async function enviar(anexo) {
  if (!persistente.value) return simular(anexo)
  const ok = await operar({ acao: 'responder', texto: rascunho.value.trim(), resultado: resultado.value,
    citada: citada.value?.id }, anexo?.arquivo)
  if (ok) limparSelecao()
  return ok
}

async function fecharVenda() {
  venda.value = false
  await nextTick()
  botaoVenda.value?.focus({ preventScroll: true })
}
async function alternarVenda() {
  if (venda.value) return fecharVenda()
  compositor.value?.cancelar()
  venda.value = true
  await nextTick()
  painel.value?.focar()
}
async function rolar() {
  entradaAbaixo.value = false
  await nextTick()
  if (historico.value) historico.value.scrollTop = historico.value.scrollHeight
}
function selecionar(id) {
  const pedido = abrir(id)
  if (!pedido) return
  // Se a venda ocupa a tela inteira, mostrar primeiro o contato escolhido.
  if (venda.value && (window.matchMedia('(max-width: 760px)').matches || !botaoVenda.value?.offsetWidth && painel.value)) venda.value = false
  return pedido.then(async () => {
    await nextTick()
    if (selecionada.value === id) {
      titulo.value?.focus({ preventScroll: true })
      rolar()
    }
  })
}
async function anteriores() {
  const el = historico.value
  const h = el.scrollHeight
  await abrir(atual.value.id, true)
  await nextTick()
  el.scrollTop += el.scrollHeight - h
}
async function voltar(event) {
  if (ocupada.value || transferir.value) return
  if (venda.value && (event?.target?.closest('.sale') || !lista.value?.offsetWidth)) return fecharVenda()
  const id = selecionada.value
  fechar()
  await nextTick()
  lista.value?.querySelector('[data-id="' + id + '"]')?.focus({ preventScroll: true })
}
</script>

<style lang="scss" scoped src="./caixa.scss"></style>
