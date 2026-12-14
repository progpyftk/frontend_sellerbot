<template>
  <div>
    <div class="row items-center q-gutter-sm q-mb-md">
      <q-select
        v-if="quadro?.datas?.length > 1"
        v-model="dataEscolhida"
        :options="opcoesData"
        emit-value
        map-options
        dense
        outlined
        label="Semana (data da foto)"
        style="min-width: 220px"
        @update:model-value="carregar"
      />
      <div v-else-if="quadro?.data" class="text-subtitle2 text-grey-8">Foto de {{ formatarDataIso(quadro.data) }}</div>
      <q-space />
      <q-btn flat dense no-caps color="grey-8" icon="refresh" label="Atualizar" :loading="carregando" @click="carregar" />
    </div>

    <SbEmptyState v-if="carregando && !quadro" variant="loading" title="Carregando o estoque pago × em aberto…" />
    <SbEmptyState v-else-if="erro" variant="error" title="Não foi possível carregar o quadro" :message="erro" />
    <SbEmptyState
      v-else-if="!quadro?.categorias?.length"
      title="Ainda não há semana gravada"
      message="O quadro é gravado toda semana pela rotina do inventário (foto do estoque + contas a pagar do Tiny conferidas com os extratos)."
    />
    <template v-else>
      <div class="row q-col-gutter-md q-mb-md">
        <div class="col-12 col-sm-6 col-md-3">
          <SbKpiCard
            label="Estoque parado (custo)"
            :value="formatarMoeda(quadro.total.estoque)"
            :sub="`Galpão ${formatarMoeda(quadro.total.galpao)} · Full ${formatarMoeda(quadro.total.full_ml)}`"
            variant="slate"
          />
        </div>
        <div class="col-12 col-sm-6 col-md-3">
          <SbKpiCard
            label="Já pago"
            :value="formatarMoeda(quadro.total.pago)"
            :sub="`${formatarPct(quadro.total.pct_pago)} do estoque`"
            :delta="variacao ? `${(variacao.pctPago * 100).toFixed(1)} p.p.` : null"
            :sparkline-data="historicoPct.length > 1 ? historicoPct : null"
            :variant="varianteDoPct(quadro.total.pct_pago)"
          />
        </div>
        <div class="col-12 col-sm-6 col-md-3">
          <SbKpiCard
            label="Em aberto a vencer"
            :value="formatarMoeda(quadro.total.aberto_a_vencer)"
            sub="Contas a pagar dos fornecedores do estoque"
            variant="sky"
          />
        </div>
        <div class="col-12 col-sm-6 col-md-3">
          <SbKpiCard
            label="Em aberto vencido"
            :value="formatarMoeda(quadro.total.aberto_vencido)"
            sub="Vencido sem pagamento no extrato"
            :variant="quadro.total.aberto_vencido > 0 ? 'red' : 'green'"
          />
        </div>
      </div>

      <SbCard class="q-mb-md" title="Por categoria" :eyebrow="`Foto de ${formatarDataIso(quadro.data)} · Dose + Casa`">
        <SbTabela
          exportavel
          :nome-exportacao="`estoque-pago-${quadro.data}`"
          :colunas="COLUNAS"
          :linhas="linhas"
          chave-linha="categoria"
          rotulo="Estoque pago e em aberto por categoria"
          :classe-linha="(l) => (l._total ? 'estoque-pago--total' : '')"
        >
          <template #celula-categoria="{ linha }">
            <div>{{ linha.categoria }}</div>
            <div v-if="linha.fornecedores" class="text-caption text-grey-7">{{ linha.fornecedores }}</div>
          </template>
          <template v-for="c in COLUNAS_MOEDA" :key="c" #[`celula-${c}`]="{ valor }">{{ formatarMoeda(valor) }}</template>
          <template #celula-pct_pago="{ valor }">
            <SbBadge :variant="varianteDoPct(valor)">{{ formatarPct(valor) }}</SbBadge>
          </template>
        </SbTabela>
        <div class="text-caption text-grey-7 q-mt-sm">
          Estoque = foto do inventário ao custo médio do Tiny (galpão + Full ML). Em aberto = contas a pagar dos
          fornecedores no Tiny, conferidas com os extratos Inter e Mercado Pago, limitado ao valor em estoque.
          Pago = estoque − em aberto.
        </div>
      </SbCard>

      <SbInfoCallout
        v-for="(obs, i) in quadro.observacoes"
        :key="i"
        class="q-mb-md"
        variant="atencao"
        icon="local_shipping"
        :titulo="obs.valor && Number(obs.valor) ? `Fora do estoque: ${formatarMoeda(obs.valor)}` : 'Fora do estoque'"
      >
        {{ obs.texto }}
      </SbInfoCallout>

      <div class="row q-col-gutter-md">
        <div class="col-12 col-md-5">
          <SbCard title="Fotos do inventário" eyebrow="Valor por CNPJ na data">
            <SbTabela :colunas="COLUNAS_FOTO" :linhas="quadro.fotos" chave-linha="id" rotulo="Fotos do inventário"
              :vazio="{ titulo: 'Sem foto vinculada', mensagem: '' }">
              <template #celula-cnpj="{ valor }">{{ formatarCnpjSimples(valor) }}</template>
              <template #celula-deposito="{ valor }">{{ formatarMoeda(valor) }}</template>
              <template #celula-full="{ linha }">{{ formatarMoeda(linha.full_a_venda + linha.full_fora_venda) }}</template>
              <template #celula-total="{ valor }">{{ formatarMoeda(valor) }}</template>
            </SbTabela>
          </SbCard>
        </div>
        <div class="col-12 col-md-7">
          <SbCard title="Histórico semanal" eyebrow="Uma linha por semana gravada">
            <SbTabela exportavel nome-exportacao="estoque-pago-historico" :colunas="COLUNAS_HIST"
              :linhas="historicoDesc" chave-linha="data" rotulo="Histórico semanal do estoque pago">
              <template #celula-data="{ valor }">{{ formatarDataIso(valor) }}</template>
              <template v-for="c in ['estoque', 'pago', 'aberto_total']" :key="c" #[`celula-${c}`]="{ valor }">{{ formatarMoeda(valor) }}</template>
              <template #celula-pct_pago="{ valor }">{{ formatarPct(valor) }}</template>
            </SbTabela>
          </SbCard>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
// Aba "Estoque pago" do Financeiro (INV-9).
//
// Lê `GET /api/erps/inventario/pago-aberto/`: o estoque parado da foto semanal do inventário, quanto dele já foi
// pago e quanto ainda está em aberto nos fornecedores (a vencer e vencido), por categoria, com o histórico. É a
// mesma visão da aba `Estoque_Pago_Aberto` da planilha do dono; a rotina semanal grava as duas.
import { computed, onMounted, ref } from 'vue'

import SbBadge from 'src/components/common/SbBadge.vue'
import SbCard from 'src/components/common/SbCard.vue'
import SbEmptyState from 'src/components/common/SbEmptyState.vue'
import SbInfoCallout from 'src/components/common/SbInfoCallout.vue'
import SbKpiCard from 'src/components/common/SbKpiCard.vue'
import SbTabela from 'src/components/common/SbTabela.vue'
import InventarioService from 'src/services/InventarioService'
import { formatarMoeda } from 'src/utils/contabil'
import {
  formatarCnpjSimples,
  formatarDataIso,
  formatarPct,
  linhasComTotal,
  variacaoSemanal,
  varianteDoPct,
} from 'src/utils/estoquePago'

const quadro = ref(null)
const carregando = ref(false)
const erro = ref('')
const dataEscolhida = ref(null)

// Quadro na ordem das categorias (é um demonstrativo, não uma lista): nenhuma coluna ordenável.
const COLUNAS = [
  { chave: 'categoria', rotulo: 'Categoria' },
  { chave: 'galpao', rotulo: 'Galpão', tipo: 'moeda', alinhamento: 'right', ocultaEm: 'sm' },
  { chave: 'full_ml', rotulo: 'Full ML', tipo: 'moeda', alinhamento: 'right', ocultaEm: 'sm' },
  { chave: 'estoque', rotulo: 'Estoque', tipo: 'moeda', alinhamento: 'right' },
  { chave: 'pago', rotulo: 'Pago', tipo: 'moeda', alinhamento: 'right' },
  { chave: 'aberto_a_vencer', rotulo: 'Aberto a vencer', tipo: 'moeda', alinhamento: 'right', ocultaEm: 'sm' },
  { chave: 'aberto_vencido', rotulo: 'Aberto vencido', tipo: 'moeda', alinhamento: 'right', ocultaEm: 'sm' },
  { chave: 'aberto_total', rotulo: 'Em aberto', tipo: 'moeda', alinhamento: 'right' },
  { chave: 'pct_pago', rotulo: '% pago', alinhamento: 'right' },
]
const COLUNAS_MOEDA = ['galpao', 'full_ml', 'estoque', 'pago', 'aberto_a_vencer', 'aberto_vencido', 'aberto_total']
const COLUNAS_FOTO = [
  { chave: 'cnpj', rotulo: 'CNPJ' },
  { chave: 'deposito', rotulo: 'Depósito', tipo: 'moeda', alinhamento: 'right' },
  { chave: 'full', rotulo: 'Full ML', tipo: 'moeda', alinhamento: 'right' },
  { chave: 'total', rotulo: 'Total', tipo: 'moeda', alinhamento: 'right' },
]
const COLUNAS_HIST = [
  { chave: 'data', rotulo: 'Data' },
  { chave: 'estoque', rotulo: 'Estoque', tipo: 'moeda', alinhamento: 'right' },
  { chave: 'pago', rotulo: 'Pago', tipo: 'moeda', alinhamento: 'right' },
  { chave: 'aberto_total', rotulo: 'Em aberto', tipo: 'moeda', alinhamento: 'right' },
  { chave: 'pct_pago', rotulo: '% pago', alinhamento: 'right' },
]

const linhas = computed(() => linhasComTotal(quadro.value))
const variacao = computed(() => variacaoSemanal(quadro.value))
const historicoPct = computed(() => (quadro.value?.historico ?? []).map((h) => h.pct_pago * 100))
const historicoDesc = computed(() => [...(quadro.value?.historico ?? [])].reverse())
const opcoesData = computed(() =>
  [...(quadro.value?.datas ?? [])].reverse().map((d) => ({ label: formatarDataIso(d), value: d })),
)

async function carregar() {
  carregando.value = true
  erro.value = ''
  try {
    const params = dataEscolhida.value ? { data: dataEscolhida.value } : {}
    const resposta = await InventarioService.getPagoAberto(params)
    quadro.value = resposta.data
    dataEscolhida.value = resposta.data?.data ?? null
  } catch (e) {
    quadro.value = null
    erro.value = e?.response?.data?.error || 'Tente de novo em instantes.'
  } finally {
    carregando.value = false
  }
}

onMounted(carregar)
</script>

<style lang="scss" scoped>
:deep(.estoque-pago--total) {
  font-weight: 600;
  background: #eef3fb;
}
</style>
