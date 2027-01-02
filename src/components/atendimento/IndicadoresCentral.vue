<template>
  <section class="board">
    <h2>{{ geral ? 'Atendimento por empresa' : 'Indicadores de atendimento' }}</h2>
    <p>Hoje, no horário de São Paulo · Pendências incluem dias anteriores.</p>
    <div class="metrics">
      <div v-for="(label, key) in colunas" :key="key">
        <span>{{ label }}</span><b>{{ formatar(key, dados.totais[key]) }}</b>
      </div>
    </div>
    <div v-if="geral" class="companies">
      <button v-for="e in dados.results" :key="e.id" @click="acessar(e.id)">
        <strong>{{ e.nome }} <q-icon name="arrow_forward" /></strong>
        <span v-for="(label, key) in colunas" :key="key">{{ label }}<b>{{ formatar(key, e[key]) }}</b></span>
      </button>
      <p v-if="!dados.results.length">Sem empresas com canais liberados.</p>
    </div>
    <p>Receita inclui pedidos gerados e pagos hoje. Conversão mede a parcela das conversas com entrada hoje que gerou pelo menos um desses pedidos.</p>
  </section>
</template>
<script setup>
import { inject } from 'vue'
import { centralKey, moeda } from './useCentral'
defineProps({ dados: { type: Object, required: true }, geral: Boolean })
const { acessar } = inject(centralKey)
const colunas = { pendentes: 'Pendentes', conversas: 'Conversas', pedidos: 'Pedidos', pagos: 'Pagos', receita: 'Receita', conversao: 'Conversão' }
const formatar = (k, v) => k === 'receita' ? moeda(v) : v == null ? '—' : k === 'conversao' ? v.toLocaleString('pt-BR') + '%' : v
</script>
<style scoped>
.board { overflow: auto; padding: 10px 1px; }
h2 { font: inherit; font-weight: 800; font-size: 18px; margin: 0; }
p { color: #506678; margin: 6px 0 20px; font-size: 13px; }
.metrics, .companies { display: grid; grid-template-columns: repeat(auto-fit, minmax(138px, 1fr)); gap: 12px; margin-bottom: 22px; }
.metrics div, button { border: 1px solid #d8e4ec; border-radius: 14px; background: white; padding: 16px; text-align: left; color: #425d71; }
.metrics div:first-child { background: #17364c; color: white; }
.metrics b { display: block; font-size: 22px; margin-top: 6px; overflow-wrap: anywhere; }
.companies { grid-template-columns: repeat(auto-fit, minmax(min(100%, 330px), 1fr)); }
button { cursor: pointer; font: inherit; padding: 20px; }
button:hover { border-color: #991849; }
button span, strong { display: flex; justify-content: space-between; gap: 10px; padding: 8px 0; border-bottom: 1px solid #e7eff4; }
button span:last-child { border: none; }
strong { color: #991849; font-size: 18px; font-weight: 800; }
@media (max-width: 760px) { .board { padding: 16px; } }
</style>
