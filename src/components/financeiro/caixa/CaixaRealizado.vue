<template>
  <SbCard class="q-mb-md" title="Caixa diário — realizado × projetado" :eyebrow="eyebrow">
    <div class="row items-center q-gutter-sm q-mb-md">
      <q-btn-toggle
        v-model="dias"
        no-caps
        unelevated
        dense
        toggle-color="primary"
        color="white"
        text-color="grey-8"
        :options="OPCOES_DIAS"
        @update:model-value="carregar"
      />
      <span class="text-caption text-grey-7">de realizado, emendados na projeção do cenário {{ rotuloCenario }}</span>
    </div>

    <SbEmptyState v-if="loading && !realizado" variant="loading" title="Lendo os extratos…" />
    <SbEmptyState v-else-if="erro && !realizado" variant="error" title="Não foi possível carregar o caixa realizado" :message="erro" />
    <template v-else-if="realizado">
      <SbInfoCallout
        v-if="desatualizadas.length"
        titulo="Extrato desatualizado"
        icon="sync_problem"
        variant="atencao"
        class="q-mb-md"
      >
        {{ desatualizadas.map((c) => `${c.banco} (${c.empresa}) — saldo de ${dataBr(c.saldo_em)}`).join(' · ') }}.
        O realizado destas contas pode estar incompleto: sincronize antes de concluir.
      </SbInfoCallout>
      <SbInfoCallout
        v-if="salto"
        :titulo="`Saldo de hoje não bate: extratos ${formatarMoeda(salto.realizado)} × contas ${formatarMoeda(salto.projecao)}`"
        icon="compare_arrows"
        variant="atencao"
        class="q-mb-md"
      >
        Diferença de {{ formatarMoeda(salto.diferenca) }}: o saldo informado de alguma conta não reflete todos os
        movimentos do extrato (ou o contrário). A projeção parte do saldo das contas; o salto aparece no gráfico.
      </SbInfoCallout>
      <SbInfoCallout
        v-for="(obs, i) in realizado.observacoes || []"
        :key="i"
        :titulo="obs"
        icon="info"
        variant="info"
        class="q-mb-sm"
      />

      <div class="row q-col-gutter-md q-mb-md">
        <div class="col-12 col-sm-6 col-md-3">
          <SbKpiCard
            label="Realizado × esperado (acumulado)"
            :value="formatarMoeda(resumo.diferenca_acumulada)"
            :sub="`realizado ${formatarMoeda(resumo.realizado)} · esperado ${formatarMoeda(resumo.esperado)}`"
            :variant="Number(resumo.diferenca_acumulada) < 0 ? 'red' : 'green'"
          />
        </div>
        <div class="col-12 col-sm-6 col-md-3">
          <SbKpiCard
            label="Dias com inconsistência"
            :value="`${resumo.dias_com_marca ?? 0} de ${realizado.dias?.length ?? 0}`"
            :sub="marcasResumo.map((m) => `${m.rotulo}: ${m.dias}`).join(' · ') || 'nenhuma marca'"
            :variant="resumo.dias_com_marca ? 'amber' : 'green'"
          />
        </div>
        <div class="col-12 col-sm-6 col-md-3">
          <SbKpiCard
            label="Menor saldo realizado"
            :value="formatarMoeda(resumo.menor_saldo?.saldo)"
            :sub="resumo.menor_saldo ? dataBr(resumo.menor_saldo.data) : 'sem saldo nas contas'"
            :variant="abaixoDoMinimo(resumo.menor_saldo?.saldo, realizado.politica) ? 'red' : 'slate'"
          />
        </div>
        <div class="col-12 col-sm-6 col-md-3">
          <SbKpiCard
            label="Entradas × saídas no período"
            :value="formatarMoeda(Number(resumo.entradas || 0) - Number(resumo.saidas || 0))"
            :sub="`entrou ${formatarMoeda(resumo.entradas)} · saiu ${formatarMoeda(resumo.saidas)}`"
            variant="sky"
          />
        </div>
      </div>

      <GraficoSaldo
        :dados="serie"
        altura="320px"
        rotulo="Saldo realizado dos últimos dias, o esperado pelo modelo e a projeção dos próximos 90 dias"
      />
      <p class="text-caption text-grey-7 q-mt-sm">
        Verde: saldo dos extratos. Cinza: onde o modelo da projeção esperava que o saldo estivesse, partindo do mesmo
        saldo inicial — quando as duas linhas se afastam, a projeção está errando para cima ou para baixo. Vinho:
        projeção a partir do saldo de hoje.
        <template v-if="!realizado.saldo_cobre_todas_as_contas">
          <strong>Há conta sem saldo: o saldo realizado soma só as contas com saldo.</strong>
        </template>
      </p>

      <div class="row items-center q-gutter-sm q-mt-md q-mb-sm">
        <div class="sb-eyebrow">Dia a dia</div>
        <q-space />
        <q-chip
          v-for="m in marcasResumo"
          :key="m.tipo"
          dense
          clickable
          :outline="filtroMarca !== m.tipo"
          :color="filtroMarca === m.tipo ? 'primary' : undefined"
          :text-color="filtroMarca === m.tipo ? 'white' : undefined"
          :icon="m.icone"
          @click="filtroMarca = filtroMarca === m.tipo ? null : m.tipo"
        >
          {{ m.rotulo }} · {{ m.dias }}
        </q-chip>
        <q-toggle v-model="soComMarca" dense size="sm" label="Só dias com inconsistência" />
      </div>

      <SbTabela
        exportavel
        :nome-exportacao="`caixa-realizado-${dias}d`"
        :colunas="COLUNAS"
        :linhas="linhas"
        chave-linha="data"
        rotulo="Caixa realizado dia a dia contra o esperado pelo modelo"
        altura-maxima="460px"
        :classe-linha="classeDaLinha"
        :vazio="{ titulo: 'Nenhum dia neste filtro', mensagem: 'Tire o filtro de inconsistência para ver todos os dias.' }"
      >
        <template #celula-data="{ linha }">{{ dataBr(linha.data) }}</template>
        <template v-for="c in MOEDA" :key="c" #[`celula-${c}`]="{ linha }">
          {{ Number(linha[c]) ? formatarMoeda(linha[c]) : '—' }}
        </template>
        <template #celula-diferenca="{ linha }">
          <span :class="corDaDiferenca(linha.diferenca)">{{ formatarMoeda(linha.diferenca) }}</span>
        </template>
        <template #celula-diferenca_acumulada="{ linha }">
          <span :class="corDaDiferenca(linha.diferenca_acumulada)">{{ formatarMoeda(linha.diferenca_acumulada) }}</span>
        </template>
        <template #celula-saldo="{ linha }">
          <strong>{{ formatarMoeda(linha.saldo) }}</strong>
        </template>
        <template #celula-marcas="{ linha }">
          <div class="marcas">
            <SbBadge
              v-for="(m, i) in linha.marcas"
              :key="i"
              :variant="marca(m.tipo).variante"
              :icon="marca(m.tipo).icone"
            >
              {{ marca(m.tipo).rotulo }}
              <q-tooltip max-width="360px">{{ m.texto }}</q-tooltip>
            </SbBadge>
            <span v-if="!linha.marcas?.length" class="text-grey-5">—</span>
          </div>
          <div v-if="linha.vencimentos?.length" class="text-caption text-grey-7 quebra">
            vence: {{ linha.vencimentos.map((v) => `${v.nome} ${formatarMoeda(v.valor)}`).join(' · ') }}
          </div>
        </template>
      </SbTabela>
    </template>
  </SbCard>
</template>

<script setup>
// Caixa diário realizado × projetado (ticket FIN-62).
//
// Pedido do dono (06/12): visualizar o caixa dia a dia, realizado contra o projetado, para achar rupturas e
// inconsistências. O backend (`GET projecao-caixa/realizado/`) entrega cada dia já montado — saldo reconstruído,
// grupos, esperado pelo modelo do FIN-60, diferença e as marcas; a tela só junta com a projeção para o gráfico
// contínuo e filtra a tabela.
import { computed, onMounted, ref } from 'vue'

import GraficoSaldo from 'src/components/financeiro/caixa/GraficoSaldo.vue'
import SbBadge from 'src/components/common/SbBadge.vue'
import SbCard from 'src/components/common/SbCard.vue'
import SbEmptyState from 'src/components/common/SbEmptyState.vue'
import SbInfoCallout from 'src/components/common/SbInfoCallout.vue'
import SbKpiCard from 'src/components/common/SbKpiCard.vue'
import SbTabela from 'src/components/common/SbTabela.vue'
import ProjecaoCaixaService from 'src/services/ProjecaoCaixaService'
import { formatarMoeda } from 'src/utils/contabil'
import { mensagemDeErro } from 'src/utils/erros'
import {
  abaixoDoMinimo,
  contasDesatualizadas,
  dataBr,
  diasDoRealizado,
  marca,
  marcasDoResumo,
  saltoEntreRealizadoEProjecao,
  serieRealizadoProjetado,
} from 'src/utils/projecaoCaixa'

const props = defineProps({
  /** Payload da projeção (FIN-60) — a continuação do gráfico. */
  projecao: { type: Object, default: null },
  cenarioId: { type: String, default: 'meta' },
})

const OPCOES_DIAS = [
  { label: '30 dias', value: 30 },
  { label: '60 dias', value: 60 },
  { label: '90 dias', value: 90 },
  { label: '180 dias', value: 180 },
]

const COLUNAS = [
  { chave: 'data', rotulo: 'Dia', largura: '96px' },
  { chave: 'entradas', rotulo: 'Entradas', alinhamento: 'right' },
  { chave: 'saidas', rotulo: 'Saídas', alinhamento: 'right' },
  { chave: 'realizado_comparavel', rotulo: 'Realizado', alinhamento: 'right' },
  { chave: 'esperado', rotulo: 'Esperado', alinhamento: 'right' },
  { chave: 'diferenca', rotulo: 'Diferença', alinhamento: 'right' },
  { chave: 'diferenca_acumulada', rotulo: 'Diferença acumulada', alinhamento: 'right' },
  { chave: 'investimentos', rotulo: 'Investimentos', alinhamento: 'right' },
  { chave: 'saldo', rotulo: 'Saldo', alinhamento: 'right' },
  { chave: 'saldo_esperado', rotulo: 'Saldo esperado', alinhamento: 'right' },
  { chave: 'marcas', rotulo: 'Inconsistências' },
]
const MOEDA = ['entradas', 'saidas', 'realizado_comparavel', 'esperado', 'investimentos', 'saldo_esperado']

const dias = ref(60)
const realizado = ref(null)
const loading = ref(false)
const erro = ref('')
const soComMarca = ref(false)
const filtroMarca = ref(null)

const resumo = computed(() => realizado.value?.resumo || {})
const marcasResumo = computed(() => marcasDoResumo(resumo.value))
const desatualizadas = computed(() => contasDesatualizadas(realizado.value || {}))
const linhas = computed(() =>
  diasDoRealizado(realizado.value || {}, { soComMarca: soComMarca.value, tipo: filtroMarca.value }),
)
const serie = computed(() => serieRealizadoProjetado(realizado.value || {}, props.projecao || {}, props.cenarioId))
const salto = computed(() => saltoEntreRealizadoEProjecao(realizado.value || {}, props.projecao || {}))
const rotuloCenario = computed(() => (props.cenarioId === 'realizado' ? 'realizado' : 'meta'))
const eyebrow = computed(() =>
  realizado.value ? `${dataBr(realizado.value.de)} a ${dataBr(realizado.value.ate)} · extratos de todas as contas` : '',
)

const corDaDiferenca = (v) => (Number(v) < 0 ? 'text-negative' : Number(v) > 0 ? 'text-positive' : '')

function classeDaLinha(linha) {
  if (linha.marcas?.some((m) => m.tipo === 'abaixo_do_minimo')) return 'linha--abaixo'
  if (linha.marcas?.length) return 'linha--marcada'
  return ''
}

async function carregar() {
  loading.value = true
  erro.value = ''
  try {
    const { data } = await ProjecaoCaixaService.getRealizado({ dias: dias.value })
    realizado.value = data
    filtroMarca.value = null
  } catch (e) {
    erro.value = e?.response?.data?.error || mensagemDeErro(e, 'Falha ao ler os extratos.')
  } finally {
    loading.value = false
  }
}

onMounted(carregar)
defineExpose({ carregar })
</script>

<style lang="scss" scoped>
.marcas {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  min-width: 180px;
}

.quebra {
  white-space: normal;
}

:deep(td) {
  white-space: nowrap;
}

:deep(.linha--abaixo) td {
  background: #fef2f2;
}

:deep(.linha--marcada) td {
  background: #fffbeb;
}
</style>
