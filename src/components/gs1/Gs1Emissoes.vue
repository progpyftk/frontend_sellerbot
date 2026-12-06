<template>
  <!-- GS1-19: emissões e pendências da rotina GS1. `incerto` e `bloqueado` vêm destacados, com os motivos. -->
  <div class="gs1e">
    <div class="gs1e-filtros">
      <q-select v-model="tinyIdModel" dense outlined emit-value map-options label="CNPJ" class="gs1e-cnpj"
                :options="opcoesCnpj" />
      <div class="gs1e-status" role="group" aria-label="Filtrar por status">
        <button v-for="s in STATUS_EMISSAO" :key="s.id" type="button"
                :class="['gs1e-chip', statusModel.includes(s.id) && 'gs1e-chip--on', s.destaque && 'gs1e-chip--destaque']"
                :aria-pressed="statusModel.includes(s.id)" @click="alternar(s.id)">
          {{ s.rotulo }}
        </button>
        <button v-if="statusModel.length" type="button" class="gs1e-limpar" @click="statusModel = []">limpar filtro</button>
      </div>
      <q-btn flat dense no-caps icon="refresh" label="Atualizar" :loading="carregando" @click="carregar" />
    </div>

    <SbEmptyState v-if="carregando && !linhas.length" variant="loading" title="Carregando emissões…" />
    <SbEmptyState v-else-if="erro" variant="error" title="Não foi possível carregar as emissões" :message="erro" />
    <SbEmptyState v-else-if="!linhas.length" title="Nenhuma emissão neste filtro"
                  message="A rotina roda uma vez por dia; produtos sem EAN aparecem aqui como emitidos ou pendentes." />

    <div v-else class="gs1e-scroll">
      <table class="gs1e-tabela">
        <thead>
          <tr>
            <th>Status</th><th>SKU</th><th>Descrição</th><th>GTIN</th><th>Motivos e avisos</th><th>Atualizado</th>
            <th v-if="!readOnly"><span class="sr-only">Ações</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="e in linhas" :key="e.id" :class="emDestaque(e.status) && `gs1e-linha--${e.status}`">
            <td><SbBadge :variant="varianteStatus(e.status)" :title="e.status_rotulo">{{ rotuloStatus(e.status) }}</SbBadge></td>
            <td class="gs1e-mono">{{ e.sku }}</td>
            <td>{{ e.descricao || '—' }}</td>
            <td class="gs1e-mono">
              {{ e.gtin || '—' }}
              <div v-if="e.duplicados?.length" class="gs1e-dup">GS1 criou também: {{ e.duplicados.join(', ') }}</div>
            </td>
            <td>
              <div v-if="emDestaque(e.status)" class="gs1e-rotulo">{{ e.status_rotulo }}</div>
              <ul v-if="e.motivos?.length" class="gs1e-lista gs1e-lista--motivos">
                <li v-for="(m, i) in e.motivos" :key="`m${i}`">{{ m }}</li>
              </ul>
              <ul v-if="e.avisos?.length" class="gs1e-lista gs1e-lista--avisos">
                <li v-for="(a, i) in e.avisos" :key="`a${i}`">{{ a }}</li>
              </ul>
              <span v-if="!e.motivos?.length && !e.avisos?.length && !emDestaque(e.status)">—</span>
            </td>
            <td class="gs1e-data">{{ formatDateTime(e.atualizado_em) }}</td>
            <td v-if="!readOnly" class="gs1e-acoes">
              <template v-if="e.status === 'incerto'">
                <q-btn dense unelevated no-caps size="sm" color="primary" label="Informar GTIN" :loading="resolvendo === e.id" @click="informarGtin(e)" />
                <q-btn dense flat no-caps size="sm" color="grey-8" label="Liberar nova tentativa" :disable="resolvendo === e.id" @click="liberar(e)" />
              </template>
              <q-btn v-else-if="e.status === 'erro_tiny'" dense unelevated no-caps size="sm" color="primary"
                     label="Regravar no Tiny" :loading="resolvendo === e.id" @click="resolver(e, {}, 'GTIN regravado no Tiny.')" />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-if="linhas.length >= 1000" class="gs1e-nota">Mostrando as 1.000 mais recentes; filtre por CNPJ ou status para ver o resto.</div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useQuasar } from 'quasar'
import SbBadge from 'src/components/common/SbBadge.vue'
import SbEmptyState from 'src/components/common/SbEmptyState.vue'
import Gs1Service from 'src/services/Gs1Service'
import { formatCnpj, formatDateTime } from 'src/utils/formato'
import { mensagemDeErro } from 'src/utils/erros'
import { STATUS_EMISSAO, emDestaque, rotuloStatus, varianteStatus } from 'src/utils/gs1'

const props = defineProps({
  contas: { type: Array, default: () => [] },
  tinyId: { type: Number, default: null },
  status: { type: Array, default: () => [] },
  readOnly: { type: Boolean, default: false },
})
const emit = defineEmits(['update:tinyId', 'update:status', 'mudou'])
const $q = useQuasar()

const tinyIdModel = computed({ get: () => props.tinyId, set: (v) => emit('update:tinyId', v) })
const statusModel = computed({ get: () => props.status, set: (v) => emit('update:status', v) })
const opcoesCnpj = computed(() => [
  { label: 'Todos os CNPJs', value: null },
  ...props.contas.filter((c) => c.configurada).map((c) => ({ label: formatCnpj(c.cnpj), value: c.tiny_id })),
])

const linhas = ref([])
const carregando = ref(false)
const erro = ref('')
const resolvendo = ref(null)

function alternar(id) {
  statusModel.value = statusModel.value.includes(id) ? statusModel.value.filter((s) => s !== id) : [...statusModel.value, id]
}

async function carregar() {
  carregando.value = true
  erro.value = ''
  try {
    const { data } = await Gs1Service.listarEmissoes({ tinyId: props.tinyId, status: props.status })
    linhas.value = data
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Tente de novo em instantes.')
    linhas.value = []
  } finally {
    carregando.value = false
  }
}

async function resolver(e, corpo, sucesso) {
  resolvendo.value = e.id
  try {
    await Gs1Service.resolverEmissao(e.id, corpo)
    $q.notify({ type: 'positive', message: sucesso })
    emit('mudou')
    await carregar()
  } catch (err) {
    $q.notify({ type: 'negative', message: mensagemDeErro(err, 'Não foi possível resolver esta emissão.', ['gtin', 'status']), timeout: 7000 })
  } finally {
    resolvendo.value = null
  }
}

function informarGtin(e) {
  $q.dialog({
    title: `Informar GTIN do SKU ${e.sku}`,
    message: 'Procure o SKU no portal da GS1. O SellerBot confere na GS1 que o GTIN é deste SKU antes de gravar no Tiny.',
    prompt: { model: '', type: 'text', inputmode: 'numeric', label: 'GTIN (13 dígitos)' },
    cancel: true,
  }).onOk((gtin) => {
    if (String(gtin || '').trim()) resolver(e, { gtin: String(gtin).trim() }, 'GTIN conferido e gravado.')
  })
}

function liberar(e) {
  $q.dialog({
    title: 'Liberar nova tentativa',
    message: `Só libere se você conferiu no portal da GS1 que o SKU ${e.sku} NÃO foi cadastrado. Caso contrário, a próxima rotina emite um segundo GTIN para o mesmo produto.`,
    cancel: true,
    ok: { label: 'Liberar', color: 'negative', unelevated: true, noCaps: true },
  }).onOk(() => resolver(e, { liberar: true }, 'Liberado: a próxima rotina tenta emitir de novo.'))
}

watch(() => [props.tinyId, props.status], carregar, { deep: true })
onMounted(carregar)
defineExpose({ carregar })
</script>

<style scoped>
.gs1e-filtros { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 16px; }
.gs1e-cnpj { min-width: 220px; }
.gs1e-status { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; flex: 1 1 320px; }
.gs1e-chip { border: 1px solid #b8cbd6; background: #fff; color: #4c6272; border-radius: 999px; padding: 3px 10px; font-size: 12px; cursor: pointer; }
.gs1e-chip--destaque { font-weight: 700; }
.gs1e-chip--on { background: #a51e55; border-color: #a51e55; color: #fff; }
.gs1e-limpar { border: 0; background: none; color: #a51e55; font-size: 12px; cursor: pointer; text-decoration: underline; }
.gs1e-scroll { overflow-x: auto; }
.gs1e-tabela { width: 100%; min-width: 960px; border-collapse: collapse; font-size: 13px; }
.gs1e-tabela th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #4c6272; padding: 8px; border-bottom: 1px solid #dfe9ef; white-space: nowrap; }
.gs1e-tabela td { padding: 8px; border-bottom: 1px solid #edf2f7; vertical-align: top; }
.gs1e-linha--incerto td:first-child { box-shadow: inset 3px 0 0 #dc2626; }
.gs1e-linha--incerto { background: #fef2f2; }
.gs1e-linha--bloqueado td:first-child { box-shadow: inset 3px 0 0 #d97706; }
.gs1e-linha--bloqueado { background: #fffbeb; }
.gs1e-mono { font-family: 'JetBrains Mono Variable', monospace; font-size: 12px; white-space: nowrap; }
.gs1e-dup { font-size: 11px; color: #991b1b; white-space: normal; }
.gs1e-rotulo { font-weight: 600; color: #101e2b; margin-bottom: 2px; }
.gs1e-lista { margin: 0; padding-left: 16px; }
.gs1e-lista--avisos { color: #4c6272; font-size: 12px; }
.gs1e-data { white-space: nowrap; color: #4c6272; }
.gs1e-acoes { white-space: nowrap; }
.gs1e-acoes .q-btn + .q-btn { margin-left: 6px; }
.gs1e-nota { font-size: 12px; color: #4c6272; margin-top: 8px; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
</style>
