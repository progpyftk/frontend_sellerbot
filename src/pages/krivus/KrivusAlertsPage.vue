<template>
  <q-page>
    <div class="kr-wrap">
      <div class="kr-heading">
        <div><h1>Alertas</h1><p>Contratos, contatos, tarefas e cobranças que precisam de atenção</p></div>
        <q-btn outline no-caps icon="refresh" color="primary" label="Atualizar" :loading="loading" @click="loadAlerts" />
      </div>
      <nav v-if="alerts" class="kr-surface" aria-label="Filtrar alertas">
        <button v-for="option in options" :key="option.value" :class="{ quiet: !option.count }" :aria-pressed="typeFilter === option.value"
          @click="typeFilter = typeFilter === option.value ? null : option.value">
          <q-icon :name="alertIcon(option.value)" size="20px" />
          {{ option.label }}<strong>{{ option.count }}</strong>
        </button>
      </nav>
      <q-skeleton v-if="loading" height="100px" />
      <SbEmptyState v-else-if="!alerts" variant="error" title="Não foi possível carregar os alertas">
        <template #action><q-btn flat label="Tentar novamente" color="primary" @click="loadAlerts" /></template>
      </SbEmptyState>
      <SbEmptyState v-else-if="filteredAlerts.length === 0"
        :title="typeFilter ? 'Nenhum alerta neste filtro' : 'Tudo em dia'"
        :message="typeFilter ? 'Escolha outro tipo ou limpe o filtro.' : 'Nenhum alerta na carteira.'">
        <template #action>
          <q-btn v-if="typeFilter" flat no-caps color="primary" label="Ver todos os alertas" @click="typeFilter = null" />
          <q-btn v-else flat no-caps color="primary" label="Voltar à carteira" to="/krivus" />
        </template>
      </SbEmptyState>
      <div class="alerts-grid" v-else aria-live="polite">
        <router-link v-for="(a, idx) in filteredAlerts" :key="idx" class="kr-surface alert-card" :to="destination(a)">
          <div class="alert-icon" :class="'alert-icon--' + a.tipo">
            <q-icon :name="alertIcon(a.tipo)" size="18px" />
          </div>
          <div class="col">
            <div class="alert-client">{{ a.client_nome }} <SbBadge :variant="alertVariant(a.tipo)">{{ alertLabel(a.tipo) }}</SbBadge></div>
            <div class="alert-message">{{ a.mensagem }}</div>
          </div>
          <div class="go">{{ actionLabel(a.tipo) }} <q-icon name="arrow_forward" /></div>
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
const contractTypes = ['assinatura_pendente', 'reajuste_pendente', 'contrato_vencendo', 'contrato_vencido']
function destination(a) {
  if (a.tipo === 'cobranca_atrasada') {
    return { name: 'krivus-billing', query: { cliente: a.client_slug, invoice: a.invoice_id } }
  }
  if (contractTypes.includes(a.tipo)) return { name: 'krivus-client', params: { slug: a.client_slug }, query: { aba: 'contrato' } }
  return { name: 'krivus-client', params: { slug: a.client_slug },
    query: { aba: 'operacao', task: a.task_id, secao: a.tipo === 'cliente_parado' ? 'interacoes' : undefined } }
}

const typeFilter = ref(null)

const typeOptions = [
  { label: 'Cobrança atrasada', value: 'cobranca_atrasada' },
  { label: 'Tarefa vencida', value: 'tarefa_vencida' },
  { label: 'Sem contato', value: 'cliente_parado' },
  { label: 'Assinatura', value: 'assinatura_pendente' },
  { label: 'Reajuste', value: 'reajuste_pendente' },
  { label: 'Contrato vencendo', value: 'contrato_vencendo' },
  { label: 'Contrato vencido', value: 'contrato_vencido' },
]

const options = computed(() => typeOptions.map(item => ({
  ...item, count:alerts.value.alerts.filter(a => a.tipo === item.value).length,
})).filter(item => item.count || !contractTypes.includes(item.value)))
const actionLabel = type => ({ tarefa_vencida:'Abrir tarefa', cobranca_atrasada:'Ver cobrança', cliente_parado:'Ver contatos' })[type] || (contractTypes.includes(type) ? 'Ver contrato' : 'Ver ficha')

const filteredAlerts = computed(() => {
  if (!typeFilter.value) return alerts.value.alerts
  return alerts.value.alerts.filter((a) => a.tipo === typeFilter.value)
})

function alertIcon(tipo) {
  return { cobranca_atrasada: 'payments', tarefa_vencida: 'task_alt', cliente_parado: 'schedule', assinatura_pendente: 'draw', reajuste_pendente: 'trending_up', contrato_vencendo: 'event', contrato_vencido: 'event_busy' }[tipo] || 'warning'
}
function alertVariant(tipo) {
  return { cobranca_atrasada: 'red', tarefa_vencida: 'amber', cliente_parado: 'slate', assinatura_pendente: 'amber', reajuste_pendente: 'amber', contrato_vencendo: 'amber', contrato_vencido: 'red' }[tipo] || 'slate'
}
function alertLabel(tipo) {
  return { cobranca_atrasada: 'Cobrança', tarefa_vencida: 'Tarefa' }[tipo] || typeOptions.find(o => o.value === tipo)?.label || tipo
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
.alert-icon--cobranca_atrasada, .alert-icon--contrato_vencido { background: $tint-red-bg; color: $tint-red-text; }
.alert-icon--tarefa_vencida, .alert-icon--assinatura_pendente, .alert-icon--reajuste_pendente, .alert-icon--contrato_vencendo { background: $tint-amber-bg; color: $tint-amber-text; }
.alert-icon--cliente_parado { background: $tint-slate-bg; color: $tint-slate-text; }

.alert-client { font-size: $text-small-size; font-weight: $font-semibold; color: $text-primary; }
.alert-message { font-size: 12px; color: $text-muted; }
nav { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(150px,30%),1fr)); padding:6px; margin-bottom:24px; }
nav button { display:flex; gap:10px; align-items:center; justify-content:center; font:inherit; color:var(--kr-muted); font-weight:700; padding:15px 6px; background:transparent; border:0; border-radius:12px; cursor:pointer; transition:background .2s,color .2s; }
nav button:hover { background:#eff6f8; }
nav button[aria-pressed=true] { background:var(--kr-ink); color:white; }
nav strong { border-radius:7px; padding:2px 8px; background:#e7eef4; color:var(--kr-ink); }
.alert-card { transition:transform .2s, border-color .2s; }
.alert-card:hover { transform:translateX(3px); }
.alert-message { font-size:14px; }
.alert-client { font-weight:750; font-size:16px; }
@media(max-width:760px) { nav button { flex-direction:column; font-size:12px; padding:12px 3px; } }
.go { color:var(--kr-wine); font-weight:750; }
.alert-client { display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin-bottom:4px; }
nav button:not(.quiet)[aria-pressed=false] { color:var(--kr-wine); }
nav button:not(.quiet)[aria-pressed=false] strong { background:#fbe6ef; color:var(--kr-wine); }
@media(max-width:760px) {
  nav button { justify-content:space-between; }
  .alert-card { flex-wrap:wrap; align-items:flex-start; gap:7px; }
  .go { width:100%; padding-left:43px; font-size:13px; }
}
</style>
