<template>
  <section class="records">
    <template v-if="aba === 'configuracoes'">
      <h2>Canais e permissões</h2>
      <p>Contas liberadas para o seu login. O envio externo permanece desativado.</p>
      <p v-if="!contas">Aguardando confirmação das permissões.</p>
      <div v-for="c in contas?.results" :key="c.id + c.superficie" class="record">
        <b>{{ c.conta }}</b><span>{{ rede(c.rede) }} · {{ c.superficie === 'privada' ? 'Privado' : 'Público' }}</span>
        <span>{{ c.permissao_resposta ? 'Leitura e resposta' : 'Somente leitura' }}</span>
      </div>
    </template>
    <p v-else-if="falha" role="alert">{{ falha }}</p>
    <template v-else-if="aba === 'indicadores'">
      <IndicadoresCentral v-if="dados" :dados="dados" />
    </template>
    <template v-else>
      <h2>{{ titulos[aba] }}</h2>
      <p v-if="bloqueio" role="status">{{ bloqueio }}</p>
      <p v-else>Selecione um registro para abrir a conversa de origem.</p>
      <button class="record" :disabled="!!bloqueio" v-for="r in linhas" :key="r.id || r.conversa" @click="$emit('conversa', r.conversa)">
        <span><b>{{ r.contato }}</b><small>{{ rede(r.rede) }} · {{ r.conta }}</small></span>
        <span v-if="r.produto">{{ r.produto }}<small>{{ r.pedido || 'Sem pedido' }}</small></span>
        <b v-if="r.valor">{{ moeda(r.valor) }}</b>
        <span>{{ estados[r.estado] }}<small>{{ data(r.gerado || r.criada || r.atualizada) }}</small></span>
        <q-icon name="arrow_forward" />
      </button>
      <p v-if="!linhas.length">{{ carregando ? 'Carregando…' : 'Nenhum registro encontrado.' }}</p>
      <button v-if="dados?.cursor" :disabled="carregando" @click="carregar(true)">Carregar mais</button>
    </template>
  </section>
</template>

<script setup>
import { moeda, rede } from './useCentral'
import { useRegistros } from './useRegistros'
import IndicadoresCentral from './IndicadoresCentral.vue'

const props = defineProps({ aba: { type: String, required: true }, contas: Object, bloqueio: String })
defineEmits(['conversa'])
const titulos = { oportunidades: 'Oportunidades', clientes: 'Clientes por conta', pedidos: 'Pedidos gerados' }
const estados = { aberta: 'Em aberto', pendente: 'Pendente', pago: 'Pago', atendimento: 'Em atendimento',
  nova: 'Nova', aguardando: 'Aguardando cliente', resolvida: 'Resolvida' }
const data = iso => new Date(iso).toLocaleDateString('pt-BR')
const { dados, falha, carregar, carregando, linhas } = useRegistros(
  props.aba === 'configuracoes' ? null : props.aba)
defineExpose({ recarregar: () => carregar() })
</script>

<style scoped>
.records { min-height: 0; overflow: auto; border-radius: 16px; background: white; padding: 22px; border: 1px solid #d3e0ea; }
h2 { font: inherit; font-size: 18px; font-weight: 800; margin: 0; }
p { color: #4b6478; margin: 6px 0 16px; }
button { cursor: pointer; color: #991849; background: white; border: none; font: inherit; font-weight: 700; padding: 10px; }
.record { width: 100%; text-align: left; padding: 15px 8px; border-top: 1px solid #e2eaf0; display: flex; gap: 18px; align-items: center; color: inherit; font-weight: 500; overflow-wrap: anywhere; }
.record span, .record > b { flex: 1; }
button.record:hover { background: #f8fbfd; }
.record i { color: #991849; font-size: 19px; }
small { display: block; color: #506678; font-size: 12px; margin-top: 3px; }
button.record:disabled { cursor: wait; opacity: .65; }
@media (max-width: 760px) {
  .records { border-radius: 0; border: none; padding: 16px; }
  .record { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; padding: 13px 0; }
  .record i { display: none; }
}
</style>
