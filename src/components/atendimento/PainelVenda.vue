<template>
  <section class="sale" aria-label="Venda simulada">
    <div class="heading">
      <h2>Atendimento e venda</h2>
      <button ref="fechar" aria-label="Fechar venda" @click="$emit('fechar')"><q-icon name="close" /></button>
    </div>
    <b>{{ item.remetente }}</b>
    <small>{{ rede(item.rede) }} · {{ item.conta }}</small>
    <p v-if="falha" role="alert">{{ falha }} <button @click="revalidar">Atualizar</button></p>
    <template v-else-if="dados">
      <form v-if="item.minha && !item.bloqueio" @submit.prevent="registrar">
        <label>Produto de interesse
          <input :disabled="travado" required maxlength="140" v-model.trim="produto" placeholder="Nome ou modelo" />
        </label>
        <label>Valor total (R$)
          <input :disabled="travado" required inputmode="decimal" v-model.trim="valor" placeholder="0,00"
            :aria-invalid="!!valor && !decimal" :aria-describedby="valor ? 'ajuda-valor' : undefined" />
        </label>
        <small v-if="valor" id="ajuda-valor" :class="{ erro: !decimal }" role="status">
          {{ decimal ? 'Total de ' + moeda(decimal) : 'Informe um valor positivo de até R$ 9.999.999.999,99. Use o formato 1.299,90.' }}
        </small>
        <button class="primary" :disabled="travado || !produto || !decimal">Registrar oportunidade</button>
      </form>
      <p v-else>{{ item.bloqueio || 'Assuma a conversa para vender.' }}</p>
      <h3>Histórico comercial</h3>
      <p v-if="!linhas.length">Nenhum registro nesta conversa.</p>
      <article v-for="o in linhas" :key="o.id">
        <small>{{ o.pedido || 'Oportunidade' }} · {{ dia(o.gerado || o.criada) }}</small>
        <b>{{ o.produto }}</b>
        <div class="price">{{ moeda(o.valor) }} <span>{{ estados[o.estado] }}</span></div>
        <template v-if="!o.pedido && item.minha && !item.bloqueio">
          <button v-if="confirmar !== o.id" :disabled="travado" @click="confirmar = o.id">Gerar pedido</button>
          <template v-else>
            <button class="primary" :disabled="travado" @click="gerar(o)">Confirmar {{ moeda(o.valor) }}</button>
            <button @click="confirmar = null">Cancelar</button>
          </template>
        </template>
      </article>
      <button v-if="dados.cursor" :disabled="carregando" @click="carregar(true)">Carregar mais</button>
    </template>
    <p v-else>Consultando histórico…</p>
    <small>Simulação sem reserva de estoque, cobrança ou envio ao cliente.</small>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { moeda, rede } from './useCentral'
import { valorEmReais } from './valorEmReais'
import { useRegistros } from './useRegistros'

const props = defineProps({ item: { type: Object, required: true }, travado: Boolean })
const emit = defineEmits(['vender', 'fechar', 'revalidar'])
const { dados, linhas, falha, carregar, carregando } = useRegistros('oportunidades', props.item)
// A troca de versão remonta o histórico. Os campos pertencem à conversa aberta.
const produto = defineModel('produto', { type: String, default: '' })
const valor = defineModel('valor', { type: String, default: '' })
const confirmar = ref(null)
const estados = { aberta: 'Em aberto', pago: 'Pago', pendente: 'Pendente' }
const dia = data => new Date(data).toLocaleDateString('pt-BR')
const decimal = computed(() => valorEmReais(valor.value))
const fechar = ref(null)
defineExpose({ focar: () => fechar.value?.focus({ preventScroll: true }) })
function revalidar() {
  emit('revalidar')
  carregar()
}
function registrar() {
  if (!decimal.value || !produto.value || props.travado) return
  emit('vender', { acao: 'oportunidade', produto: produto.value, valor: decimal.value, operacao: crypto.randomUUID() })
}
function gerar(o) {
  emit('vender', { acao: 'pedido', oportunidade: o.id, operacao: crypto.randomUUID() })
}
</script>

<style scoped>
.sale { background: white; border-left: 1px solid var(--line); overflow: auto; padding: 18px; overflow-wrap: anywhere; }
.heading, .price { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.heading { margin-bottom: 16px; }
h2, h3 { font: inherit; font-weight: 800; margin: 0; }
h2 { font-size: 16px; }
h3 { margin: 18px 0 8px; }
small, label, b { display: block; }
small, p { font-size: 12px; color: var(--muted); margin: 4px 0 12px; }
form, article { padding: 14px 0; border-block-start: 1px solid var(--line); }
label { font-size: 12px; font-weight: 700; }
input { width: 100%; font: inherit; border: 1px solid #bdd0dc; padding: 9px; border-radius: 8px; margin: 5px 0 10px; }
button { font: inherit; font-size: 13px; font-weight: 750; background: transparent; border: none; color: var(--wine); padding: 7px 0; cursor: pointer; }
.heading button { padding: 3px 6px; font-size: 20px; }
button.primary { background: var(--wine); color: white; border-radius: 8px; width: 100%; padding: 10px; }
button:disabled { opacity: .55; cursor: default; }
.price { font-weight: 800; margin-block: 7px; }
.price span { font-size: 11px; color: #395871; background: #edf5f9; border-radius: 6px; padding: 3px 6px; }
#ajuda-valor { margin: -3px 0 12px; font-weight: 700; }
.erro { color: #a12133; }
input[aria-invalid=true] { border-color: #a12133; }
.sale { min-width: 0; min-height: 0; overscroll-behavior: contain; }
.heading { position: sticky; top: -18px; background: white; z-index: 1; margin: -18px -18px 14px; padding: 10px 12px 10px 18px; border-bottom: 1px solid var(--line); }
.heading button { height: 40px; width: 40px; border-radius: 10px; color: #36526a; background: #f2f6f9; }
.heading button:hover { background: #fae7ef; color: var(--wine); }
@media (max-width: 760px) { .sale { width: 100%; border: 0; } }
</style>
