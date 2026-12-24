<template>
  <div class="contract">
    <q-linear-progress v-if="loading && !contract" indeterminate aria-label="Carregando contrato" />
    <section v-else-if="failed" role="alert" class="kr-surface pad">Não foi possível carregar o contrato.
      <q-btn flat no-caps color="primary" label="Tentar novamente" @click="load" /></section>
    <template v-if="contract">
      <ul v-if="contract.alertas.length" class="alerts" aria-label="Avisos do contrato">
        <li v-for="alert in contract.alertas" :key="alert.tipo + alert.document_id"><q-icon name="warning_amber" size="20px" />{{ alert.mensagem }}</li>
      </ul>
      <p v-if="needsStage" class="hint" role="status"><q-icon name="info_outline" size="19px" />
        O contrato está assinado, mas o cliente continua antes da assinatura. Mova o estágio em Operação para liberar as cobranças mensais.</p>

      <section class="kr-surface terms">
        <header>
          <h3>Condições em vigor</h3>
          <q-btn outline no-caps color="primary" icon="edit" label="Editar condições" @click="dialog.open('terms')" />
        </header>
        <dl>
          <div><dt>Mensalidade</dt><dd>{{ Number(contract.mensalidade.atual) ? formatCurrency(contract.mensalidade.atual) : 'Não definida' }}</dd>
            <small v-if="contract.mensalidade.proxima">{{ formatCurrency(contract.mensalidade.proxima.valor) }} a partir de {{ monthLabel(contract.mensalidade.proxima.vigente_desde) }}</small>
            <small v-else>Vence no dia {{ client.dia_vencimento }} do mês seguinte</small></div>
          <div><dt>Vigência</dt><dd>{{ displayDate(contract.vigencia.inicio) }}</dd>
            <small>{{ contract.vigencia.fim ? 'Até ' + displayDate(contract.vigencia.fim) : contract.vigencia.inicio ? 'Prazo indeterminado' : 'Informe o início do contrato' }}</small></div>
          <div><dt>Próximo reajuste</dt><dd>{{ endsFirst ? 'Não há' : monthLabel(contract.proximo_reajuste) }}</dd>
            <small v-if="endsFirst">O contrato termina antes</small>
            <button v-else-if="contract.proximo_reajuste" class="link" @click="dialog.open('adjust')">Registrar reajuste</button>
            <small v-else>Depende do início e da mensalidade</small></div>
          <div><dt>Aviso prévio</dt><dd>{{ contract.aviso_previo.dias }} dias</dd>
            <small>Avisando hoje, vai até {{ displayDate(contract.aviso_previo.ultimo_dia_se_avisar_hoje) }}</small></div>
        </dl>
      </section>

      <section class="kr-surface">
        <header><div><h3>Assinaturas</h3><p>Finalizado não é assinado. Registre a data e a prova de cada assinatura.</p></div></header>
        <p v-if="!contract.documentos.length" class="pad">Nenhum contrato, aditivo ou rescisão neste cliente.</p>
        <article v-for="doc in contract.documentos" :key="doc.id">
          <div class="main">
            <button class="name" @click="$emit('open-document', doc.id)">{{ doc.titulo }}</button>
            <small>{{ doc.tipo_label }} · v{{ doc.versao }}<template v-if="doc.assinado_em"> · Assinado em {{ displayDate(doc.assinado_em) }}</template></small>
            <small v-if="doc.assinatura_evidencia" class="evidence">{{ doc.assinatura_evidencia }}</small>
          </div>
          <span class="pill" :class="signatureStates[doc.situacao_assinatura]?.tone">{{ signatureStates[doc.situacao_assinatura]?.label }}</span>
          <q-btn v-if="doc.situacao_assinatura === 'aguardando'" unelevated no-caps color="primary" label="Registrar assinatura"
            :aria-label="'Registrar assinatura de ' + doc.titulo" @click="dialog.open('sign', doc)" />
          <q-btn v-else-if="doc.situacao_assinatura === 'assinado'" flat no-caps color="primary" label="Corrigir"
            :aria-label="'Corrigir assinatura de ' + doc.titulo" @click="dialog.open('sign', doc)" />
          <q-btn v-else flat no-caps color="primary" label="Finalizar" :aria-label="'Abrir ' + doc.titulo + ' para finalizar'" @click="$emit('open-document', doc.id)" />
        </article>
      </section>

      <section class="kr-surface">
        <header><div><h3>Histórico de valores</h3><p>Cada valor vale a partir do mês indicado e não muda o que já foi cobrado.</p></div></header>
        <article v-for="(change, index) in changes" :key="change.id">
          <div class="main">
            <strong>{{ formatCurrency(change.valor) }}</strong>
            <small>{{ change.tipo_label }}<template v-if="change.percentual"> de {{ String(change.percentual).replace('.', ',') }}%</template> · antes {{ formatCurrency(change.valor_anterior) }}</small>
            <small v-if="change.documento_titulo">{{ change.documento_titulo }}</small>
          </div>
          <span class="since">Desde {{ monthLabel(change.vigente_desde) }}</span>
          <q-btn v-if="!index" flat no-caps color="primary" label="Desfazer" :loading="undoing" @click="undo(change)" />
        </article>
        <article>
          <div class="main"><strong>{{ Number(contract.mensalidade.inicial) ? formatCurrency(contract.mensalidade.inicial) : 'Não definida' }}</strong><small>Valor inicial</small></div>
          <span class="since">{{ contract.vigencia.inicio ? 'Desde ' + monthLabel(contract.vigencia.inicio) : 'Sem início' }}</span>
        </article>
      </section>
      <KrivusContractDialog ref="dialog" :client="client" :contract="contract" @saved="$emit('refresh')" />
    </template>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useQuasar } from 'quasar'
import api from 'src/services/KrivusService'
import KrivusContractDialog from './KrivusContractDialog.vue'
import { formatCurrency } from './billing'
import { monthLabel, signatureStates } from './contract'
import { apiError, displayDate } from './journey'

const props = defineProps({ client: { type: Object, required: true } })
const emit = defineEmits(['refresh', 'open-document'])
const $q = useQuasar()
const contract = ref(null)
const loading = ref(false)
const failed = ref(false)
const undoing = ref(false)
const dialog = ref(null)
let request = 0

const changes = computed(() => [...contract.value.historico].sort((a, b) => b.vigente_desde.localeCompare(a.vigente_desde)))
const endsFirst = computed(() => !!contract.value.vigencia.fim && contract.value.proximo_reajuste > contract.value.vigencia.fim)
const needsStage = computed(() => ['lead', 'proposta_enviada', 'em_assinatura'].includes(props.client.current_stage) &&
  contract.value.documentos.some(d => ['contrato', 'termo_adesao'].includes(d.tipo) && d.assinado_em))

async function load() {
  const current = ++request
  loading.value = true
  try {
    const { data } = await api.getContract(props.client.slug)
    if (current !== request) return
    contract.value = data
    failed.value = false
  } catch {
    if (current !== request) return
    contract.value = null
    failed.value = true
  } finally {
    if (current === request) loading.value = false
  }
}
// A ficha recarrega o cliente depois de qualquer mudança em documento, assinatura ou valor.
watch(() => props.client, load, { immediate: true })

function undo(change) {
  $q.dialog({
    title: 'Desfazer este valor?',
    message: 'A mensalidade volta a ' + formatCurrency(change.valor_anterior) + ' a partir de ' + monthLabel(change.vigente_desde) + '.',
    ok: { label: 'Desfazer', color: 'negative', noCaps: true }, cancel: { label: 'Voltar', flat: true, noCaps: true }, focus: 'cancel',
  }).onOk(async () => {
    undoing.value = true
    try {
      await api.undoContractChange(props.client.slug, change.id)
      emit('refresh')
      $q.notify({ type: 'positive', message: 'Valor desfeito.' })
    } catch (e) {
      $q.notify({ type: 'negative', message: apiError(e, 'Não foi possível desfazer o valor.') })
    } finally {
      undoing.value = false
    }
  })
}
</script>

<style scoped>
.contract { display: grid; gap: 18px; grid-template-columns: minmax(0, 1fr); overflow-wrap: anywhere; }
section { overflow: hidden; }
header { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; padding: 18px 20px; }
h3 { font-size: 19px; font-weight: 750; letter-spacing: -.04em; line-height: 1.2; margin: 0; }
p { color: var(--kr-muted); font-size: 13px; margin: 4px 0 0; }
.pad { padding: 0 20px 18px; }
section.pad { padding-top: 18px; }
.alerts, .hint { margin: 0; padding: 12px 18px; border-radius: 13px; background: #fff3df; color: #774109; font-weight: 650; }
.alerts { list-style: none; display: grid; gap: 8px; }
.alerts li, .hint { display: flex; align-items: center; gap: 9px; }
.hint { background: #e6eff9; color: #265487; }
dl { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); margin: 0; border-top: 1px solid #e3eaef; }
dl > div { padding: 16px 20px; }
dl > div + div { border-left: 1px solid #edf1f4; }
dt { font-size: 12px; font-weight: 700; color: var(--kr-muted); }
dd { margin: 4px 0; font-size: 21px; font-weight: 780; letter-spacing: -.03em; }
small { display: block; color: var(--kr-muted); font-size: 12px; }
.link { font: inherit; font-size: 13px; font-weight: 700; color: var(--kr-wine); background: none; border: 0; padding: 4px 0; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }
article { display: grid; grid-template-columns: minmax(0, 1fr) auto 190px; align-items: center; gap: 14px; padding: 12px 20px; border-top: 1px solid #edf1f4; }
article .q-btn { justify-self: end; }
.name { font: inherit; font-weight: 700; text-align: left; background: none; border: 0; padding: 2px 0; color: inherit; cursor: pointer; }
.name:hover { color: var(--kr-wine); }
.evidence { white-space: pre-wrap; }
.since { font-size: 13px; font-weight: 650; color: var(--kr-muted); }
.pill { font-size: 12px; font-weight: 700; padding: 4px 9px; border-radius: 6px; background: #edf1f4; color: #526979; }
.pill.ok { background: #ddf3eb; color: #006957; }
.pill.wait { background: #fff0ce; color: #80540a; }
@media (max-width: 900px) {
  dl { grid-template-columns: 1fr 1fr; }
  dl > div:nth-child(3) { border-left: 0; }
  dl > div:nth-child(n+3) { border-top: 1px solid #edf1f4; }
}
@media (max-width: 650px) {
  header, article, dl > div { padding-inline: 14px; }
  article { grid-template-columns: minmax(0, 1fr) auto; gap: 8px; }
  article .q-btn { grid-column: 1 / -1; justify-self: start; }
  .pad { padding-inline: 14px; }
  dd { font-size: 18px; }
}
</style>
