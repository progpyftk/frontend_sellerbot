<template>
  <q-page>
    <div class="kr-wrap">
      <div class="kr-heading">
        <div><h1>Alertas</h1><p>Contatos, tarefas e cobranças que precisam de atenção</p></div>
        <q-select v-model="typeFilter" :options="typeOptions" dense outlined emit-value map-options clearable
          label="Filtrar por tipo" style="min-width: 220px" />
      </div>
      <q-skeleton v-if="loading" height="100px" />
      <SbEmptyState v-else-if="!alerts" variant="error" title="Não foi possível carregar os alertas">
        <template #action><q-btn flat label="Tentar novamente" color="primary" @click="loadAlerts" /></template>
      </SbEmptyState>
      <SbEmptyState v-else-if="filteredAlerts.length === 0"
        :title="typeFilter ? 'Nenhum alerta neste filtro' : 'Tudo em dia'"
        :message="typeFilter ? 'Escolha outro tipo ou limpe o filtro.' : 'Nenhum alerta na carteira.'"
      />
      <div class="alerts-grid" v-else>
        <router-link v-for="(a, idx) in filteredAlerts" :key="idx" class="kr-surface alert-card" :to="destination(a)">
          <div class="alert-icon" :class="'alert-icon--' + a.tipo">
            <q-icon :name="alertIcon(a.tipo)" size="18px" />
          </div>
          <div class="col">
            <div class="alert-client">{{ a.client_nome }}</div>
            <div class="alert-message">{{ a.mensagem }}</div>
          </div>
          <SbBadge :variant="alertVariant(a.tipo)">{{ alertLabel(a.tipo) }}</SbBadge>
          <q-icon name="chevron_right" />
        </router-link>
      </div>
    </div>
  </q-page>
</template>

<script setup>
import { ref, computed, inject } from 'vue'
import SbBadge from 'src/components/common/SbBadge.vue'
import SbEmptyState from 'src/components/common/SbEmptyState.vue'

const { alerts, loadingAlerts: loading, loadAlerts } = inject('krivus-portfolio')
function destination(a) {
  if (a.tipo === 'cobranca_atrasada') {
    return { name: 'krivus-billing', query: { cliente: a.client_slug, invoice: a.invoice_id } }
  }
  return { name: 'krivus-client', params: { slug: a.client_slug }, query: { aba: 'operacao', task: a.task_id } }
}

const typeFilter = ref(null)

const typeOptions = [
  { label: 'Cobrança atrasada', value: 'cobranca_atrasada' },
  { label: 'Tarefa vencida', value: 'tarefa_vencida' },
  { label: 'Cliente parado', value: 'cliente_parado' },
]

const filteredAlerts = computed(() => {
  if (!typeFilter.value) return alerts.value.alerts
  return alerts.value.alerts.filter((a) => a.tipo === typeFilter.value)
})

function alertIcon(tipo) {
  return { cobranca_atrasada: 'payments', tarefa_vencida: 'task_alt', cliente_parado: 'schedule' }[tipo] || 'warning'
}
function alertVariant(tipo) {
  return { cobranca_atrasada: 'red', tarefa_vencida: 'amber', cliente_parado: 'slate' }[tipo] || 'slate'
}
function alertLabel(tipo) {
  return { cobranca_atrasada: 'Cobrança', tarefa_vencida: 'Tarefa', cliente_parado: 'Sem contato' }[tipo] || tipo
}

</script>

<style lang="scss" scoped>
@import 'src/css/tokens';

.alerts-grid { display: flex; flex-direction: column; gap: $space-2; }
.alert-card { display: flex; gap: 12px; padding: 18px; align-items: center; text-decoration: none; color: inherit; overflow-wrap: anywhere; }
.alert-card:hover { border-color: var(--kr-wine); }
@media (max-width: 480px) { .alert-card { padding: 14px 10px; gap: 8px; flex-wrap: wrap; } }

.alert-icon {
  width: 36px; height: 36px; border-radius: $radius-md;
  display: flex; align-items: center; justify-content: center; flex-shrink: 0;
}
.alert-icon--cobranca_atrasada { background: $tint-red-bg; color: $tint-red-text; }
.alert-icon--tarefa_vencida { background: $tint-amber-bg; color: $tint-amber-text; }
.alert-icon--cliente_parado { background: $tint-slate-bg; color: $tint-slate-text; }

.alert-client { font-size: $text-small-size; font-weight: $font-semibold; color: $text-primary; }
.alert-message { font-size: 12px; color: $text-muted; }
</style>
