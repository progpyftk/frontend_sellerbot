<template>
  <q-input v-model="form.descricao" label="Descrição da implantação" outlined maxlength="150" :readonly="readonly"
    lazy-rules hide-bottom-space :rules="[v => !!v.trim() || 'Identifique esta implantação.']" />
  <q-input v-model="form.valor" label="Valor total da implantação" prefix="R$" inputmode="decimal" placeholder="0,00"
    outlined lazy-rules hide-bottom-space :readonly="readonly" :rules="[v => readAmount(v) >= 0.02 || 'Informe entre R$ 0,02 e R$ 99.999.999,99.']" />
  <div class="dates">
    <q-input v-model="form.vencimento_assinatura" label="Vencimento na assinatura" type="date" outlined stack-label
      :readonly="readonly" lazy-rules hide-bottom-space :rules="[v => !!v || 'Informe o vencimento.']" />
    <q-input v-model="form.vencimento_entrega" label="Vencimento na entrega" type="date" outlined stack-label
      :readonly="readonly" hide-bottom-space reactive-rules
      :rules="[v => !!v || 'Informe o vencimento.', v => v >= form.vencimento_assinatura || 'Escolha a data da assinatura ou uma data posterior.']" />
  </div>
  <div class="parts" aria-live="polite">
    <div v-for="(date, index) in [form.vencimento_assinatura, form.vencimento_entrega]" :key="index">
      <span>
        <b>{{ index ? '2 · Entrega' : '1 · Assinatura' }}</b>
        <small :class="{ 'text-negative': date && date < today }">{{ dueLabel(date) }}</small>
      </span>
      <strong>{{ cents >= 2 ? formatCurrency((index ? Math.floor(cents/2) : Math.ceil(cents/2)) / 100) : '50%' }}</strong>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { datesFromToday, dueLabel, readAmount } from './journey'
import { formatCurrency } from './billing'

defineProps({ readonly: Boolean })
const form = defineModel({ type: Object, required: true })
const today = datesFromToday()[0].value
const cents = computed(() => Math.round(readAmount(form.value.valor) * 100))
</script>

<style scoped>
.dates { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 12px; align-items: start; }
.parts { background: #edf8f6; color: #075e50; border-radius: 14px; padding: 0 14px; }
.parts > div { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px; padding: 12px 0; }
.parts > div + div { border-top: 1px solid #cfdfdc; }
small { display: block; font-size: 13px; }
strong { font-size: 18px; font-variant-numeric: tabular-nums; }
@media (max-width: 500px) { .dates { grid-template-columns: minmax(0,1fr); } }
</style>
