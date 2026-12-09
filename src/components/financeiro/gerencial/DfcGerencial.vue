<template>
  <div class="dfc-gerencial">
    <div class="row items-center q-col-gutter-sm q-mb-md">
      <div class="col-auto">
        <q-select v-model="visao" dense outlined bg-color="white" emit-value map-options :options="opcoesVisao"
          label="Visão" style="min-width: 260px" @update:model-value="carregar" />
      </div>
      <div class="col-auto">
        <q-select v-model="ano" dense outlined bg-color="white" :options="anos" label="Ano" style="min-width: 100px"
          @update:model-value="carregar" />
      </div>
      <div class="col-auto"><q-toggle v-model="esconderZeradas" dense size="sm" label="Esconder linhas zeradas" /></div>
      <div class="col-auto"><q-toggle v-model="anoInteiro" dense size="sm" label="Ano inteiro" /></div>
      <q-space />
      <div v-if="ultimo" class="col-auto text-caption text-grey-7">
        Último fechamento: {{ ultimo.cadencia }} em {{ new Date(ultimo.executado_em).toLocaleString('pt-BR') }}
        <SbBadge v-if="ultimo.conferencia_ok === false" variant="red" icon="warning">saldo a conferir</SbBadge>
        <SbBadge v-else-if="ultimo.conferencia_ok" variant="green" icon="verified">bate com o banco</SbBadge>
      </div>
    </div>

    <SbEmptyState v-if="loading && !payload" variant="loading" title="Carregando o fluxo de caixa…" />
    <SbEmptyState v-else-if="erro" variant="error" title="Não foi possível carregar o fluxo" :message="erro" />
    <template v-else-if="payload">
      <SbInfoCallout v-if="semAbertura.length" titulo="Abertura sem saldo oficial" icon="warning" variant="atencao"
        class="q-mb-md">
        {{ semAbertura.join(', ') }}: sem saldo do banco em 31/12 do ano anterior; o saldo inicial foi deduzido do
        primeiro saldo conferido ou ficou zerado.
      </SbInfoCallout>
      <div class="tabela-planilha">
        <SbTabela :colunas="colunas" :linhas="linhasTabela" chave-linha="chave" :classe-linha="(l) => l.classe"
          exportavel :nome-exportacao="`fluxo-gerencial-${ano}`" :rotulo="`Fluxo de caixa ${rotuloVisao} ${ano}`"
          altura-maxima="75vh">
          <template v-for="m in meses" :key="m" #[`celula-m${m}`]="{ linha: l }">
            <div class="valor" :class="{ negativo: l.meses[m] < 0, clicavel: l.clicavel && l.meses[m] }" data-sem-clique
              @click="l.clicavel && l.meses[m] && abrirCelula(l, m)">
              {{ numeroPlanilha(l.meses[m]) }}
              <q-icon v-if="l.conferencia && diferencaDoBanco(payload, m)"
                :name="situacaoDoBanco(payload.conferencia, m) === 'data' ? 'schedule' : 'error'"
                :color="situacaoDoBanco(payload.conferencia, m) === 'data' ? 'grey-6' : 'negative'" size="14px">
                <q-tooltip>
                  Fluxo − banco: {{ numeroPlanilha(diferencaDoBanco(payload, m)) }}.
                  {{ situacaoDoBanco(payload.conferencia, m) === 'data'
                    ? 'Mês fechou no fim de semana: o banco liquida no dia útil seguinte e a diferença some no mês seguinte.'
                    : 'Diferença em dia útil: o extrato está incompleto, investigar.' }}
                </q-tooltip>
              </q-icon>
            </div>
          </template>
          <template #celula-total="{ linha: l }">
            <strong class="valor" :class="{ negativo: l.total < 0 }">{{ l.total === undefined ? '' : numeroPlanilha(l.total) }}</strong>
          </template>
        </SbTabela>
      </div>
      <div class="text-caption text-grey-7 q-mt-sm">
        Clique num valor para ver os lançamentos e corrigir a linha. Em marrom, as linhas genéricas (esporádicos,
        boletos do MP sem beneficiário, outros) — são as que pedem identificação.
      </div>
    </template>

    <q-dialog v-model="celula.aberta">
      <q-card class="dialogo-celula">
        <q-card-section class="row items-center">
          <div>
            <div class="text-subtitle1">{{ celula.rotulo }}</div>
            <div class="text-caption text-grey-7">{{ MESES[celula.mes - 1] }}/{{ ano }} · {{ rotuloVisao }}</div>
          </div>
          <q-space />
          <q-btn flat round dense icon="close" v-close-popup />
        </q-card-section>
        <q-card-section class="q-pt-none">
          <SbEmptyState v-if="celula.loading" variant="loading" title="Carregando lançamentos…" />
          <SbTabela v-else :colunas="COLUNAS_LANCAMENTOS" :linhas="celula.transacoes" chave-linha="id"
            rotulo="Lançamentos da célula" altura-maxima="60vh" exportavel nome-exportacao="lancamentos-da-celula">
            <template #celula-data="{ linha: t }">{{ t.data.split('-').reverse().join('/') }}</template>
            <template #celula-contraparte="{ linha: t }">
              <span class="quebra">{{ t.contraparte || t.descricao }}</span>
              <div v-if="t.favorecido" class="text-caption text-grey-7">favorecido: {{ t.favorecido }}</div>
            </template>
            <template #celula-valor="{ linha: t }">
              <span :class="{ 'text-negative': t.tipo === 'D' }">{{ t.tipo === 'D' ? '−' : '' }}{{ formatarMoeda(t.valor) }}</span>
            </template>
            <template #celula-linha="{ linha: t }">
              <div style="min-width: 300px" data-sem-clique>
                <q-select :model-value="t.linha" dense outlined emit-value map-options options-dense
                  :options="opcoesLinha" :disable="readOnly" @update:model-value="(v) => corrigir(t, v)">
                  <template #after>
                    <q-btn v-if="t.origem === 'dono'" flat dense round size="sm" icon="undo"
                      :disable="readOnly" @click="corrigir(t, null)">
                      <q-tooltip>Devolver à regra automática</q-tooltip>
                    </q-btn>
                  </template>
                </q-select>
                <div v-if="t.origem === 'dono'" class="text-caption text-primary">corrigida por você</div>
              </div>
            </template>
          </SbTabela>
        </q-card-section>
      </q-card>
    </q-dialog>
  </div>
</template>

<script setup>
// Fluxo de caixa gerencial (ticket FIN-64): o leiaute das abas de fluxo da planilha do dono — por conta
// (Inter e Mercado Pago de cada empresa), por empresa e Global —, lido do que o fechamento gravou. A correção
// de linha feita aqui fica gravada como "do dono": a regra automática não a desfaz e a planilha a recebe.
import { computed, onMounted, reactive, ref } from 'vue'
import { useQuasar } from 'quasar'

import SbBadge from 'src/components/common/SbBadge.vue'
import SbEmptyState from 'src/components/common/SbEmptyState.vue'
import SbInfoCallout from 'src/components/common/SbInfoCallout.vue'
import SbTabela from 'src/components/common/SbTabela.vue'
import GerencialService from 'src/services/GerencialService'
import { useStore } from 'src/stores/store'
import { formatarMoeda } from 'src/utils/contabil'
import { mensagemDeErro } from 'src/utils/erros'
import {
  MESES,
  colunasPlanilha,
  comMesesAchatados,
  diferencaDoBanco,
  linhasDoFluxo,
  mesesVisiveis,
  numeroPlanilha,
  opcoesDeLinha,
  situacaoDoBanco,
} from 'src/utils/gerencial'

const COLUNAS_LANCAMENTOS = [
  { chave: 'data', rotulo: 'Data', largura: '90px' },
  { chave: 'conta', rotulo: 'Conta', largura: '60px' },
  { chave: 'contraparte', rotulo: 'Lançamento' },
  { chave: 'valor', rotulo: 'Valor', alinhamento: 'right' },
  { chave: 'linha', rotulo: 'Linha do fluxo' },
]

const $q = useQuasar()
const store = useStore()
const readOnly = computed(() => store.isReadOnly)

const hoje = new Date().getFullYear()
const anos = [hoje - 1, hoje, hoje + 1]
const ano = ref(hoje)
const visao = ref('global')
const visoes = ref([])
const catalogo = ref([])
const fechamentos = ref([])
const esconderZeradas = ref(true)
const anoInteiro = ref(false)
const payload = ref(null)
const loading = ref(false)
const erro = ref('')
const celula = reactive({ aberta: false, loading: false, rotulo: '', mes: 1, codigo: null, transacoes: [] })

const opcoesVisao = computed(() => visoes.value.map((v) => ({ value: v.id, label: v.rotulo })))
const rotuloVisao = computed(() => visoes.value.find((v) => v.id === visao.value)?.rotulo || 'Global')
const opcoesLinha = computed(() => opcoesDeLinha(catalogo.value))
const ultimo = computed(() => fechamentos.value[0])
const linhasTabela = computed(() => comMesesAchatados(linhasDoFluxo(payload.value, { esconderZeradas: esconderZeradas.value })))
const mesesComDado = computed(() => {
  const p = payload.value
  if (!p) return []
  return p.meses.filter((m) => m.entradas || m.saidas).map((m) => m.mes)
})
const meses = computed(() => mesesVisiveis(mesesComDado.value, anoInteiro.value))
const colunas = computed(() => colunasPlanilha(meses.value, `Fluxo de caixa · ${rotuloVisao.value} · ${ano.value}`))
const semAbertura = computed(() =>
  Object.entries(payload.value?.abertura_fonte || {}).filter(([, f]) => f !== 'oficial').map(([s]) => s))

async function carregar() {
  loading.value = true
  erro.value = ''
  try {
    const { data } = await GerencialService.dfc({ ano: ano.value, visao: visao.value })
    payload.value = data
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Falha ao carregar o fluxo de caixa gerencial.')
  } finally {
    loading.value = false
  }
}

async function abrirCelula(linha, mes) {
  Object.assign(celula, { aberta: true, loading: true, rotulo: linha.rotulo, mes, codigo: linha.codigo, transacoes: [] })
  try {
    const params = { ano: ano.value, mes, visao: visao.value }
    if (linha.codigo) params.linha = linha.codigo
    const { data } = await GerencialService.transacoes(params)
    celula.transacoes = data
  } catch (e) {
    $q.notify({ type: 'negative', message: mensagemDeErro(e, 'Falha ao carregar os lançamentos.') })
  } finally {
    celula.loading = false
  }
}

async function corrigir(t, linha, aplicar = false) {
  try {
    const { data } = await GerencialService.corrigirLinha(t.id, linha, aplicar)
    Object.assign(t, { linha: data.linha, origem: data.origem })
    if (aplicar) {
      $q.notify({ type: 'positive', message: `Linha aplicada a mais ${data.aplicadas} lançamento(s) de ${data.favorecido}` })
    } else if (data.outros > 0) {
      // FDD-8: os outros lançamentos do mesmo favorecido só mudariam na rodada seguinte; o dono decide agora
      $q.notify({
        type: 'positive', timeout: 12000,
        message: `Linha corrigida. ${data.favorecido} tem mais ${data.outros} lançamento(s) neste ano em outra linha.`,
        actions: [{ label: `Aplicar aos outros ${data.outros}`, color: 'white', handler: () => corrigir(t, linha, true) }],
      })
    } else {
      $q.notify({ type: 'positive', message: linha === null ? 'Lançamento devolvido à regra' : 'Linha do lançamento corrigida' })
    }
    await carregar()
    if (aplicar && celula.aberta) await abrirCelula({ rotulo: celula.rotulo, codigo: celula.codigo }, celula.mes)
  } catch (e) {
    $q.notify({ type: 'negative', message: mensagemDeErro(e, 'Não foi possível corrigir a linha.') })
  }
}

onMounted(async () => {
  const [v, c, f] = await Promise.allSettled([
    GerencialService.visoes(), GerencialService.linhasDoFluxo(), GerencialService.fechamentos(),
  ])
  if (v.status === 'fulfilled') {
    visoes.value = v.value.data
    // quem enxerga só parte das empresas do dono não tem a visão Global (FDD-4)
    if (visoes.value.length && !visoes.value.some((x) => x.id === visao.value)) visao.value = visoes.value[0].id
  }
  if (c.status === 'fulfilled') catalogo.value = c.value.data
  if (f.status === 'fulfilled') fechamentos.value = f.value.data
  await carregar()
})
</script>

<style lang="scss" scoped>
@import './planilha.scss';

.dialogo-celula {
  width: 1000px;
  max-width: 96vw;
}

.tabela-lancamentos td {
  vertical-align: top;
}

.quebra {
  white-space: normal;
  max-width: 320px;
}
</style>
