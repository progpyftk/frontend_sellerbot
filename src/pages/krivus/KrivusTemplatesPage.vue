<template>
  <q-page>
    <div class="kr-wrap">
      <div class="kr-heading">
        <div><h1>Modelos</h1><p>Escolha o material e gere uma versão privada para o cliente.</p></div>
        <q-btn unelevated color="primary" label="Novo modelo" icon="add" @click="openNew" />
      </div>
      <div class="kr-filters">
        <q-input v-model="search" outlined dense clearable placeholder="Buscar por nome" aria-label="Buscar modelo" />
        <q-select v-model="purpose" :options="tipoOptions" emit-value map-options label="Finalidade" outlined dense clearable />
      </div>
      <q-skeleton v-if="loading" height="160px" />
      <SbEmptyState v-else-if="failed" variant="error" title="Não foi possível abrir os modelos">
        <template #action><q-btn flat color="primary" label="Tentar novamente" @click="load" /></template>
      </SbEmptyState>
      <SbEmptyState v-else-if="!filtered.length" :title="templates.length ? 'Nenhum modelo neste filtro' : 'Nenhum modelo criado'" />
      <div v-else class="templates-grid">
        <article v-for="t in filtered" :key="t.id" class="kr-surface">
          <div class="cover">
            <q-icon :name="docIcon(t.tipo)" size="25px" />
            <div>
              <small>{{ tipoLabel(t.tipo) }}</small>
              <h2>{{ t.nome }}</h2>
            </div>
          </div>
          <div class="q-pa-md">
            <small class="kr-muted">Versão {{ t.versao }} · {{ formatDate(t.updated_at) }}</small>
            <details v-if="t.variables?.length">
              <summary>Campos do modelo ({{ t.variables.length }})</summary>
              <ul><li v-for="field in t.variables" :key="field">{{ VARIABLE_CATALOG[field]?.label || prettifyVariable(field) }}</li></ul>
            </details>
          </div>
          <div class="row items-center justify-between q-px-sm q-pb-sm q-mt-auto">
            <q-btn flat label="Editar" @click="openEdit(t)" />
            <q-btn unelevated color="primary" label="Usar modelo" @click="choose(t)" />
          </div>
        </article>
      </div>
    </div>
    <q-dialog v-model="choosing">
      <q-card class="q-pa-lg" style="width: 470px">
        <div class="text-h6">{{ activeTemplate.nome }}</div>
        <q-select v-model="client" :options="clients" option-label="nome" option-value="id" label="Cliente" outlined class="q-mt-md" />
        <q-select v-model="phase" emit-value map-options :options="phaseOptions" label="Etapa" outlined class="q-mt-md" />
        <q-card-actions align="right" class="q-mt-md">
          <q-btn flat label="Cancelar" v-close-popup />
          <q-btn color="primary" label="Preparar documento" unelevated :disable="!client || !phase" @click="generate" />
        </q-card-actions>
      </q-card>
    </q-dialog>
    <KrivusDocWizard v-if="client" ref="wizard" v-model="wizardOpen" :client="client" :templates="[activeTemplate]"
      :fase="phase" @created="loadClients" @client-updated="loadClients" />
    <!-- Template editor dialog -->
    <q-dialog v-model="dialogOpen" full-width>
      <q-card style="max-width: 860px; width: 100%">
        <q-card-section class="row items-center q-pb-none">
          <div class="text-h6">{{ activeTemplate.id ? 'Editar modelo' : 'Novo modelo' }}</div>
          <q-space />
          <q-btn v-if="activeTemplate.id" flat round aria-label="Excluir modelo" icon="delete" color="negative" @click="confirmDelete" />
          <q-btn flat round aria-label="Fechar" icon="close" color="grey" v-close-popup />
        </q-card-section>
        <q-card-section class="q-gutter-sm">
          <div class="row q-gutter-sm">
            <q-input v-model="activeTemplate.nome" label="Nome do modelo" outlined dense style="flex:1 1 220px" />
            <q-select v-model="activeTemplate.tipo" :options="tipoOptions" emit-value map-options label="Tipo" outlined dense style="flex:1 1 200px" />
          </div>
          <TipTapEditor v-model="activeTemplate.content" placeholder="Escreva o modelo aqui. Use {{cliente}}, {{data_inicio}}, {{mensalidade}}, {{gmv_30d}}, {{roas}}, {{data_hoje}} como variáveis." />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="Cancelar" color="grey" v-close-popup />
          <q-btn unelevated label="Salvar" :disable="!activeTemplate.nome?.trim()" color="primary" :loading="saving" @click="save" />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup>
import { ref, computed, inject, nextTick, onMounted } from 'vue'
import { useQuasar } from 'quasar'
import KrivusService from 'src/services/KrivusService'
import TipTapEditor from 'src/components/krivus/TipTapEditor.vue'
import SbEmptyState from 'src/components/common/SbEmptyState.vue'
import KrivusDocWizard from 'src/components/krivus/KrivusDocWizard.vue'
import { VARIABLE_CATALOG, prettifyVariable } from 'src/utils/krivusVariables'
import { phaseOptions } from 'src/components/krivus/journey'

const { clients, loadClients } = inject('krivus-portfolio')
const failed = ref(false)
const search = ref('')
const purpose = ref(null)
const choosing = ref(false)
const client = ref(null)
const phase = ref(null)
const wizard = ref(null)
const wizardOpen = ref(false)
const filtered = computed(() => templates.value.filter(t =>
  (!purpose.value || purpose.value === t.tipo) &&
  t.nome.toLowerCase().includes((search.value || '').toLowerCase())
))

function choose(t) {
  activeTemplate.value = t
  phase.value = ['contrato', 'proposta'].includes(t.tipo) ? t.tipo : 'acompanhamento'
  client.value = null
  choosing.value = true
}

async function generate() {
  choosing.value = false
  wizardOpen.value = true
  await nextTick()
  wizard.value.start()
}

const $q = useQuasar()
const templates = ref([])
const loading = ref(true)
const dialogOpen = ref(false)
const saving = ref(false)
const activeTemplate = ref({ nome: '', tipo: 'outro', content: {} })

const tipoOptions = [
  { label: 'Proposta', value: 'proposta' },
  { label: 'Contrato', value: 'contrato' },
  { label: 'Termo de Entrega', value: 'termo_entrega' },
  { label: 'Recibo de Pagamento', value: 'recibo_pagamento' },
  { label: 'Termo de Adesão - Gestão Contínua', value: 'termo_adesao' },
  { label: 'Relatório', value: 'relatorio' },
  { label: 'Faturamento / NF', value: 'nf' },
  { label: 'Outro', value: 'outro' },
]

function tipoLabel(tipo) {
  return tipoOptions.find((t) => t.value === tipo)?.label || tipo
}

function docIcon(tipo) {
  return {
    contrato: 'gavel', proposta: 'handshake', relatorio: 'bar_chart', nf: 'receipt',
    termo_entrega: 'task_alt', recibo_pagamento: 'payments', termo_adesao: 'handshake',
    outro: 'description',
  }[tipo] || 'description'
}

function formatDate(d) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('pt-BR')
}

async function load() {
  loading.value = true
  failed.value = false
  try {
    const res = await KrivusService.getTemplates()
    templates.value = res.data
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

function openNew() {
  activeTemplate.value = { nome: '', tipo: 'outro', content: {} }
  dialogOpen.value = true
}

function openEdit(t) {
  activeTemplate.value = JSON.parse(JSON.stringify(t))
  dialogOpen.value = true
}

async function save() {
  saving.value = true
  try {
    if (activeTemplate.value.id) {
      await KrivusService.updateTemplate(activeTemplate.value.id, activeTemplate.value)
    } else {
      await KrivusService.createTemplate(activeTemplate.value)
    }
    dialogOpen.value = false
    await load()
    $q.notify({ type: 'positive', message: 'Modelo salvo.' })
  } catch {
    $q.notify({ type: 'negative', message: 'Não foi possível salvar o modelo.' })
  } finally {
    saving.value = false
  }
}

function confirmDelete() {
  $q.dialog({
    title: 'Excluir modelo',
    message: `Excluir "${activeTemplate.value.nome}"?`,
    cancel: true, persistent: true,
  }).onOk(async () => {
    try {
      await KrivusService.deleteTemplate(activeTemplate.value.id)
      dialogOpen.value = false
      await load()
    } catch {
      $q.notify({ type: 'negative', message: 'Não foi possível excluir o modelo.' })
    }
  })
}

onMounted(load)
</script>

<style scoped>
.templates-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(265px, 100%), 1fr)); gap: 18px; }
article { display: flex; flex-direction: column; overflow: hidden; overflow-wrap: anywhere; }
.cover { background: #11283c; color: white; padding: 20px; display: flex; flex-direction: column; gap: 26px; }
.cover .q-icon { color: #f28ab4; }
.cover small { text-transform: uppercase; letter-spacing: .12em; font-size: 11px; }
.cover h2 { color: white; margin: 3px 0 0; font-size: 21px; font-weight: 700; line-height: 1.2; letter-spacing: -.03em; }
summary { min-height: 44px; padding-top: 12px; color: var(--kr-wine); cursor: pointer; font-weight: 650; }
article .q-btn { min-height: 44px; }
</style>
