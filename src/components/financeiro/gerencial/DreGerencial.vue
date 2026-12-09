<template>
  <div class="dre-gerencial">
    <div class="row items-center q-col-gutter-sm q-mb-md">
      <div class="col-auto">
        <q-btn-toggle v-model="empresa" no-caps unelevated toggle-color="primary" color="white" text-color="grey-8"
          :options="opcoesEmpresa" @update:model-value="carregar" />
      </div>
      <div class="col-auto">
        <q-select v-model="ano" dense outlined bg-color="white" :options="anos" label="Ano" style="min-width: 100px"
          @update:model-value="carregar" />
      </div>
      <div class="col-auto"><q-toggle v-model="mostrarPct" dense size="sm" label="% da receita" /></div>
      <div class="col-auto"><q-toggle v-model="esconderZeradas" dense size="sm" label="Esconder linhas zeradas" /></div>
      <div class="col-auto"><q-toggle v-model="anoInteiro" dense size="sm" label="Ano inteiro" /></div>
      <q-space />
      <div v-if="payload?.atualizado_em" class="col-auto text-caption text-grey-7">
        Atualizado em {{ new Date(payload.atualizado_em).toLocaleString('pt-BR') }}
      </div>
    </div>

    <SbInfoCallout v-if="empresa !== 'global'" titulo="Por empresa, o DRE vai até a margem de contribuição"
      icon="info" class="q-mb-md">
      Despesas fixas, sócios e dívidas são do grupo e aparecem só no Global (decisão de 08/12/2026). A Organics usa o
      CNPJ da Casa e entra na Casa.
    </SbInfoCallout>

    <SbEmptyState v-if="loading && !payload" variant="loading" title="Carregando o DRE…" />
    <SbEmptyState v-else-if="erro" variant="error" title="Não foi possível carregar o DRE" :message="erro" />
    <SbEmptyState v-else-if="payload && !payload.meses_com_dado.length" title="Nenhum fechamento gravado neste ano"
      message="O DRE gerencial é gravado pelo fechamento mensal (comando fechamento_dre_dfc --gravar)." />
    <div v-else-if="payload" class="tabela-planilha">
      <SbTabela :colunas="colunas" :linhas="linhasTabela" chave-linha="linha" :classe-linha="(l) => l.classe"
        exportavel :nome-exportacao="`dre-gerencial-${empresa}-${ano}`" :rotulo="`DRE ${rotuloEmpresa} ${ano}`"
        altura-maxima="75vh">
        <template #celula-rotulo="{ linha: l }">
          {{ l.rotulo }}
          <q-icon v-if="l.editavel" name="edit" size="12px" color="grey-6" class="q-ml-xs">
            <q-tooltip>{{ ajudaDaLinha(l.linha).tooltip }}</q-tooltip>
          </q-icon>
        </template>
        <template v-for="m in meses" :key="m" #[`celula-m${m}`]="{ linha: l }">
          <span v-if="l.tipo === 'pct'">{{ pctPlanilha(l.meses[m]) }}</span>
          <div v-else class="valor" :class="{ negativo: l.meses[m] < 0, editavel: l.editavel && !readOnly }">
            {{ numeroPlanilha(l.meses[m]) }}
            <div v-if="mostrarPct && l.pct?.[m] !== null && l.meses[m]" class="pct">{{ pctPlanilha(Math.abs(l.pct[m])) }}</div>
            <q-popup-edit v-if="l.editavel && !readOnly" v-slot="scope" :model-value="numeroPlanilha(l.meses[m])"
              buttons label-set="Gravar" label-cancel="Cancelar" :validate="(v) => valorDigitadoDoDre(v) !== null"
              @save="(v) => gravar(l, m, v)">
              <div class="text-caption q-mb-xs">{{ l.rotulo }} · {{ MESES[m - 1] }}/{{ ano }}</div>
              <q-input v-model="scope.value" dense autofocus :hint="ajudaDaLinha(l.linha).hint"
                @keyup.enter="scope.set" />
              <q-btn flat dense size="sm" color="grey-8" icon="backspace" :label="ajudaDaLinha(l.linha).limpar"
                class="q-mt-sm" @click="limpar(l, m); scope.cancel()" />
            </q-popup-edit>
          </div>
        </template>
        <template #celula-total="{ linha: l }">
          <strong v-if="l.tipo === 'pct'">{{ pctPlanilha(l.total) }}</strong>
          <div v-else class="valor" :class="{ negativo: l.total < 0 }">
            <strong>{{ numeroPlanilha(l.total) }}</strong>
            <div v-if="mostrarPct && l.pct_total !== null && l.total" class="pct">{{ pctPlanilha(Math.abs(l.pct_total)) }}</div>
          </div>
        </template>
      </SbTabela>
    </div>
  </div>
</template>

<script setup>
// DRE gerencial (ticket FIN-64): o leiaute da aba DRE2026_Global_SB da planilha do dono, lido do que o
// fechamento mensal gravou. Nada é recalculado aqui: o backend devolve linhas, totais e %.
import { computed, onMounted, ref } from 'vue'
import { useQuasar } from 'quasar'

import SbEmptyState from 'src/components/common/SbEmptyState.vue'
import SbInfoCallout from 'src/components/common/SbInfoCallout.vue'
import SbTabela from 'src/components/common/SbTabela.vue'
import GerencialService from 'src/services/GerencialService'
import { useStore } from 'src/stores/store'
import { mensagemDeErro } from 'src/utils/erros'
import {
  MESES,
  colunasPlanilha,
  comMesesAchatados,
  linhasDoDre,
  mesesVisiveis,
  numeroPlanilha,
  pctPlanilha,
  valorDigitadoDoDre,
  ajudaDaLinha,
} from 'src/utils/gerencial'

const EMPRESAS = [
  { label: 'Global', value: 'global' },
  { label: 'Dose Verde', value: 'dose' },
  { label: 'Casa dos Suportes', value: 'casa' },
]

const $q = useQuasar()
const store = useStore()
const readOnly = computed(() => store.isReadOnly)

const hoje = new Date().getFullYear()
const anos = [hoje - 1, hoje, hoje + 1]
const ano = ref(hoje)
const empresa = ref('global')
// as visões que o login enxerga (o backend devolve; contador de uma empresa só não tem a Global, FDD-4)
const permitidas = ref(null)
const opcoesEmpresa = computed(() => EMPRESAS.filter((e) => !permitidas.value || permitidas.value.includes(e.value)))
const mostrarPct = ref(false)
const esconderZeradas = ref(true)
const anoInteiro = ref(false)
const payload = ref(null)
const loading = ref(false)
const erro = ref('')

const rotuloEmpresa = computed(() => EMPRESAS.find((e) => e.value === empresa.value)?.label)
const meses = computed(() => mesesVisiveis(payload.value?.meses_com_dado, anoInteiro.value))
const linhasTabela = computed(() => comMesesAchatados(linhasDoDre(payload.value, { esconderZeradas: esconderZeradas.value })))
const colunas = computed(() => colunasPlanilha(meses.value, `DRE ${rotuloEmpresa.value} · ${ano.value}`))

async function carregar() {
  loading.value = true
  erro.value = ''
  try {
    const { data } = await GerencialService.dre({ ano: ano.value, empresa: empresa.value })
    payload.value = data
    permitidas.value = data.empresas || null
  } catch (e) {
    const outras = e?.response?.status === 403 ? e.response.data?.empresas : null
    if (outras?.length && !outras.includes(empresa.value)) {
      permitidas.value = outras
      empresa.value = outras[0]
      loading.value = false
      return carregar()
    }
    erro.value = mensagemDeErro(e, 'Falha ao carregar o DRE gerencial.')
  } finally {
    loading.value = false
  }
}

async function gravar(linha, mes, texto) {
  const valor = valorDigitadoDoDre(texto)
  try {
    await GerencialService.gravarValorDre({ ano: ano.value, mes, linha: linha.linha, valor })
    $q.notify({ type: 'positive', message: `${linha.rotulo} · ${MESES[mes - 1]} gravado` })
    await carregar()
  } catch (e) {
    $q.notify({ type: 'negative', message: mensagemDeErro(e, 'Não foi possível gravar o valor.') })
  }
}

async function limpar(linha, mes) {
  try {
    await GerencialService.gravarValorDre({ ano: ano.value, mes, linha: linha.linha, valor: null })
    $q.notify({ type: 'positive', message: `${linha.rotulo} · ${MESES[mes - 1]} apagado` })
    await carregar()
  } catch (e) {
    $q.notify({ type: 'negative', message: mensagemDeErro(e, 'Não foi possível apagar o valor.') })
  }
}

onMounted(carregar)
</script>

<style lang="scss" scoped>
@import './planilha.scss';
</style>
