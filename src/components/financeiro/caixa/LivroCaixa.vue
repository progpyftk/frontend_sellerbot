<template>
  <SbCard class="q-mb-md" title="Livro caixa — para onde foi o dinheiro" :eyebrow="eyebrow">
    <div class="row items-center q-gutter-sm q-mb-md">
      <q-btn-toggle
        v-model="periodoId"
        no-caps
        unelevated
        dense
        toggle-color="primary"
        color="white"
        text-color="grey-8"
        :options="periodos.map((p) => ({ label: p.rotulo, value: p.id }))"
        @update:model-value="escolherPeriodo"
      />
      <q-input v-model="de" type="date" dense outlined label="De" style="width: 150px" />
      <q-input v-model="ate" type="date" dense outlined label="Até" style="width: 150px" />
      <q-btn dense flat no-caps color="primary" icon="refresh" label="Aplicar" @click="periodoId = null; carregar()" />
    </div>

    <SbEmptyState v-if="loading && !livro" variant="loading" title="Lendo os extratos…" />
    <SbEmptyState v-else-if="erro && !livro" variant="error" title="Não foi possível montar o livro caixa" :message="erro" />
    <template v-else-if="livro">
      <SbInfoCallout
        v-for="(obs, i) in livro.observacoes || []"
        :key="i"
        :titulo="obs"
        icon="info"
        variant="info"
        class="q-mb-sm"
      />

      <!-- Resumo do período -->
      <div class="row q-col-gutter-md q-mb-md">
        <div class="col-12 col-sm-6 col-md-3">
          <SbKpiCard
            label="Variação do saldo no período"
            :value="formatarMoeda(resumo.variacao)"
            :sub="`${formatarMoeda(livro.saldo_inicial)} em ${dataBr(livro.de)} → ${formatarMoeda(livro.saldo_final)} em ${dataBr(livro.ate)}`"
            :variant="Number(resumo.variacao) < 0 ? 'red' : 'green'"
          />
        </div>
        <div class="col-12 col-sm-6 col-md-3">
          <SbKpiCard
            label="Entrou × saiu"
            :value="formatarMoeda(resumo.liquido)"
            :sub="`entrou ${formatarMoeda(resumo.entradas)} · saiu ${formatarMoeda(resumo.saidas)} (sem transferências)`"
            variant="sky"
          />
        </div>
        <div class="col-12 col-sm-6 col-md-3">
          <SbKpiCard
            label="Menor saldo"
            :value="formatarMoeda(resumo.menor_saldo?.saldo)"
            :sub="resumo.menor_saldo ? dataBr(resumo.menor_saldo.data) : 'sem saldo nas contas'"
            :variant="Number(resumo.menor_saldo?.saldo) < Number(saldoMinimo ?? -Infinity) ? 'red' : 'slate'"
          />
        </div>
        <div class="col-12 col-sm-6 col-md-3">
          <SbKpiCard
            label="Saiu sem classificação"
            :value="formatarMoeda(resumo.saidas_sem_classificacao)"
            :sub="`${resumo.sem_classificacao || 0} linha(s) sem motivo no período`"
            :variant="Number(resumo.saidas_sem_classificacao) ? 'amber' : 'green'"
          />
        </div>
      </div>

      <!-- A maior queda: a resposta a "onde o caixa foi embora" -->
      <div v-if="queda" class="queda q-mb-md">
        <div class="row items-baseline q-mb-sm">
          <div class="text-subtitle1 text-weight-bold">
            O caixa caiu {{ formatarMoeda(queda.queda) }} entre {{ dataBr(queda.pico) }} e {{ dataBr(queda.vale) }}
          </div>
          <span class="text-caption text-grey-7 q-ml-sm">
            ({{ queda.dias }} dias · a maior queda do período)
          </span>
          <q-space />
          <q-btn
            dense
            flat
            no-caps
            color="primary"
            icon="event"
            :label="`Abrir ${rotuloMes(queda.vale.slice(0, 7))}`"
            @click="abrirMes(queda.vale.slice(0, 7))"
          />
        </div>
        <div class="row q-col-gutter-lg">
          <div class="col-12 col-md-7">
            <table class="ponte">
              <tbody>
                <template v-for="(l, i) in ponte" :key="i">
                  <tr :class="`ponte__linha ponte__linha--${l.tipo}`" @click="l.motivos?.length && alternar(l.tipo)">
                    <td>
                      <q-icon
                        v-if="l.motivos?.length"
                        :name="abertos[l.tipo] ? 'expand_more' : 'chevron_right'"
                        size="18px"
                        class="q-mr-xs"
                      />
                      <span v-if="TIPOS[l.tipo]" class="ponto" :style="{ background: TIPOS[l.tipo].cor }" />
                      <strong v-if="l.tipo === 'saldo'">{{ l.rotulo }}</strong>
                      <template v-else>
                        {{ l.rotulo }}
                        <span class="text-caption text-grey-7"> — {{ l.descricao }}</span>
                      </template>
                    </td>
                    <td class="text-right" :class="l.tipo === 'saldo' ? 'text-weight-bold' : corDoValor(l.valor)">
                      {{ l.tipo === 'saldo' ? '' : Number(l.valor) > 0 ? '+ ' : '' }}{{ formatarMoeda(l.valor) }}
                    </td>
                  </tr>
                  <template v-if="abertos[l.tipo]">
                    <tr v-for="m in l.motivos" :key="`${l.tipo}-${m.motivo}`" class="ponte__motivo">
                      <td>
                        {{ m.motivo }}
                        <span class="text-caption text-grey-6">
                          · {{ m.linhas }} linha(s)<template v-if="Number(m.entradas)"> · entrou {{ formatarMoeda(m.entradas) }}</template><template v-if="Number(m.saidas)"> · saiu {{ formatarMoeda(m.saidas) }}</template>
                        </span>
                      </td>
                      <td class="text-right" :class="corDoValor(m.liquido)">{{ formatarMoeda(m.liquido) }}</td>
                    </tr>
                  </template>
                </template>
              </tbody>
            </table>
            <p class="text-caption text-grey-7 q-mt-xs q-mb-none">
              Clique num bloco para ver os motivos. Saldo do pico + cada bloco = saldo do vale.
            </p>
          </div>
          <div class="col-12 col-md-5">
            <div class="sb-eyebrow q-mb-xs">Maiores saídas nesse intervalo</div>
            <div v-for="t in queda.maiores_saidas" :key="t.id" class="saida">
              <span class="text-grey-7">{{ dataBr(t.data) }}</span>
              <span class="saida__desc">
                {{ t.descricao || t.contraparte || 'sem descrição' }}
                <span class="text-caption" :class="t.classificacao ? 'text-grey-6' : 'text-warning text-weight-medium'">
                  · {{ t.motivo }}
                </span>
              </span>
              <span class="text-negative">{{ formatarMoeda(t.valor) }}</span>
            </div>
          </div>
        </div>
      </div>

      <GraficoSaldo :dados="serie" altura="280px" rotulo="Saldo do fim de cada dia, somado de todas as contas" />
      <p class="text-caption text-grey-7 q-mt-sm">
        Saldo do fim de cada dia, somando todas as contas, reconstruído a partir do saldo atual e dos extratos.
        <strong v-if="!livro.saldo_cobre_todas_as_contas">Há conta sem saldo: ela fica fora desta linha.</strong>
      </p>

      <!-- Mês a mês -->
      <div class="row items-center q-mt-lg q-mb-sm">
        <div class="sb-eyebrow">Mês a mês — clique num mês para abrir os dias e as linhas</div>
      </div>
      <SbTabela
        exportavel
        :nome-exportacao="`livro-caixa-meses-${livro.de}-${livro.ate}`"
        :colunas="COLUNAS_MES"
        :linhas="livro.meses || []"
        chave-linha="mes"
        rotulo="Saldo, entradas, saídas e motivos de cada mês"
        :classe-linha="(l) => (l.mes === mesAberto ? 'linha--aberta' : Number(l.variacao) < 0 ? 'linha--queda' : '')"
        @linha="(l) => abrirMes(l.mes)"
      >
        <template #celula-mes="{ linha }"><strong>{{ rotuloMes(linha.mes) }}</strong></template>
        <template v-for="c in ['entradas', 'saidas', 'saldo_fim']" :key="c" #[`celula-${c}`]="{ linha }">
          {{ formatarMoeda(linha[c]) }}
        </template>
        <template #celula-variacao="{ linha }">
          <strong :class="corDoValor(linha.variacao)">{{ formatarMoeda(linha.variacao) }}</strong>
        </template>
        <template v-for="t in Object.keys(TIPOS)" :key="t" #[`celula-${t}`]="{ linha }">
          <span v-if="bloco(linha.por_tipo, t)" :class="corDoValor(bloco(linha.por_tipo, t).liquido)">
            {{ formatarMoeda(bloco(linha.por_tipo, t).liquido) }}
          </span>
          <span v-else class="text-grey-5">—</span>
        </template>
        <template #celula-motivos="{ linha }">
          <div class="quebra motivos">
            <span v-for="m in principaisMotivos(linha)" :key="m.motivo">
              {{ m.motivo }} <strong>{{ formatarMoeda(m.saidas) }}</strong>
            </span>
          </div>
        </template>
      </SbTabela>

      <!-- O mês aberto: dia a dia e todas as linhas -->
      <div v-if="mesAberto" ref="mesRef" class="q-mt-lg">
        <div class="row items-center q-gutter-sm q-mb-sm">
          <div class="text-subtitle1 text-weight-bold">{{ rotuloMes(mesAberto) }}</div>
          <span v-if="mesResumo" class="text-caption text-grey-7">
            saldo {{ formatarMoeda(mesResumo.saldo_inicio) }} → {{ formatarMoeda(mesResumo.saldo_fim) }}
            (<span :class="corDoValor(mesResumo.variacao)">{{ formatarMoeda(mesResumo.variacao) }}</span>)
          </span>
          <q-space />
          <q-btn-toggle
            v-model="visao"
            no-caps
            unelevated
            dense
            toggle-color="primary"
            color="white"
            text-color="grey-8"
            :options="[{ label: 'Dia a dia', value: 'dias' }, { label: 'Todas as linhas', value: 'linhas' }]"
          />
          <q-btn flat dense round icon="close" @click="mesAberto = null"><q-tooltip>Fechar o mês</q-tooltip></q-btn>
        </div>

        <div v-if="mesResumo" class="row q-gutter-xs q-mb-sm">
          <q-chip
            v-for="m in mesResumo.por_motivo"
            :key="m.motivo"
            dense
            clickable
            :outline="filtroMotivo !== m.motivo"
            :color="filtroMotivo === m.motivo ? 'primary' : undefined"
            :text-color="filtroMotivo === m.motivo ? 'white' : undefined"
            @click="filtrarMotivo(m.motivo)"
          >
            {{ m.motivo }}:
            <strong class="q-ml-xs" :class="filtroMotivo === m.motivo ? '' : corDoValor(m.liquido)">{{ formatarMoeda(m.liquido) }}</strong>
          </q-chip>
        </div>

        <SbEmptyState v-if="carregandoMes" variant="loading" title="Lendo as linhas do mês…" />
        <SbEmptyState v-else-if="erroMes" variant="error" title="Não foi possível abrir o mês" :message="erroMes" />

        <template v-else-if="visao === 'dias'">
          <q-toggle v-model="soComMovimento" dense size="sm" label="Esconder dias sem movimento" class="q-mb-xs" />
          <SbTabela
            exportavel
            :nome-exportacao="`livro-caixa-dias-${mesAberto}`"
            :colunas="COLUNAS_DIA"
            :linhas="diasDoMesAberto"
            chave-linha="data"
            rotulo="Saldo, entradas e saídas de cada dia do mês"
            altura-maxima="520px"
            titulo-detalhe="Linhas do extrato"
            :subtitulo-detalhe="diaAberto ? dataBr(diaAberto.data) : ''"
            largura-detalhe="520px"
            :detalhavel="(l) => l.linhas > 0"
            :classe-linha="(l) => (Number(l.liquido) < 0 && Number(l.saidas) >= limiteDestaque ? 'linha--queda' : '')"
            @linha="(l) => (diaAberto = l)"
          >
            <template #celula-data="{ linha }">{{ dataBr(linha.data) }}</template>
            <template v-for="c in ['saldo_inicio', 'saldo_fim']" :key="c" #[`celula-${c}`]="{ linha }">
              {{ formatarMoeda(linha[c]) }}
            </template>
            <template #celula-entradas="{ linha }">
              <span v-if="Number(linha.entradas)" class="text-positive">{{ formatarMoeda(linha.entradas) }}</span>
              <span v-else class="text-grey-5">—</span>
            </template>
            <template #celula-saidas="{ linha }">
              <span v-if="Number(linha.saidas)" class="text-negative">{{ formatarMoeda(linha.saidas) }}</span>
              <span v-else class="text-grey-5">—</span>
            </template>
            <template #celula-liquido="{ linha }">
              <strong :class="corDoValor(linha.liquido)">{{ formatarMoeda(linha.liquido) }}</strong>
            </template>
            <template #celula-principais_saidas="{ linha }">
              <div class="quebra motivos">
                <span v-for="(p, i) in linha.principais_saidas" :key="i">
                  {{ p.descricao }} <strong>{{ formatarMoeda(p.valor) }}</strong>
                  <span class="text-caption text-grey-6">({{ p.motivo }})</span>
                </span>
                <span v-if="linha.sem_classificacao" class="text-warning text-caption">
                  {{ linha.sem_classificacao }} sem classificação
                </span>
              </div>
            </template>
            <template #detalhe="{ linha }">
              <div v-if="linha">
                <div class="text-caption text-grey-7 q-mb-sm">
                  Saldo {{ formatarMoeda(linha.saldo_inicio) }} → {{ formatarMoeda(linha.saldo_fim) }} ·
                  entrou {{ formatarMoeda(linha.entradas) }} · saiu {{ formatarMoeda(linha.saidas) }}
                </div>
                <div v-for="t in linhasDoDia(transacoes, linha.data)" :key="t.id" class="linha-extrato" :class="{ 'linha-extrato--transf': t.transferencia }">
                  <div class="linha-extrato__desc">
                    <div>{{ t.descricao || t.contraparte || 'sem descrição' }}</div>
                    <div class="text-caption text-grey-7">
                      {{ t.banco }} ·
                      <span :class="t.classificacao ? '' : 'text-warning text-weight-medium'">{{ t.motivo }}</span>
                      <template v-if="t.classificacao && t.rotulo !== t.motivo"> · {{ t.rotulo }}</template>
                    </div>
                  </div>
                  <div :class="t.transferencia ? 'text-grey-6' : corDoValor(t.valor)" class="text-right nowrap">
                    {{ formatarMoeda(t.valor) }}
                  </div>
                </div>
                <p v-if="!linhasDoDia(transacoes, linha.data).length" class="text-grey-6">Sem linhas neste dia.</p>
              </div>
            </template>
          </SbTabela>
        </template>

        <template v-else>
          <div class="row items-center q-gutter-sm q-mb-xs">
            <q-input v-model="busca" dense outlined clearable placeholder="Buscar descrição, contraparte, categoria…" style="min-width: 280px">
              <template #prepend><q-icon name="search" /></template>
            </q-input>
            <q-btn-toggle
              v-model="sentido"
              no-caps
              unelevated
              dense
              toggle-color="primary"
              color="white"
              text-color="grey-8"
              :options="[{ label: 'Tudo', value: null }, { label: 'Entradas', value: 'entrada' }, { label: 'Saídas', value: 'saida' }]"
            />
            <q-toggle v-model="comTransferencias" dense size="sm" label="Mostrar transferências entre contas" />
          </div>
          <SbTabela
            exportavel
            :nome-exportacao="`livro-caixa-linhas-${mesAberto}`"
            :colunas="COLUNAS_LINHA"
            :linhas="linhasFiltradas"
            chave-linha="id"
            rotulo="Todas as linhas do extrato do mês"
            altura-maxima="560px"
            :vazio="{ titulo: 'Nenhuma linha neste filtro', mensagem: '' }"
            :classe-linha="(l) => (l.classificacao ? '' : 'linha--sem-motivo')"
          >
            <template #celula-data="{ linha }">{{ dataBr(linha.data) }}</template>
            <template #celula-descricao="{ linha }">
              <div class="quebra descricao">{{ linha.descricao || linha.contraparte || 'sem descrição' }}</div>
            </template>
            <template #celula-motivo="{ linha }">
              <span :class="linha.classificacao ? '' : 'text-warning text-weight-medium'">{{ linha.motivo }}</span>
            </template>
            <template #celula-rotulo="{ linha }"><div class="quebra">{{ linha.classificacao ? linha.rotulo : '—' }}</div></template>
            <template #celula-valor="{ linha }">
              <strong :class="linha.transferencia ? 'text-grey-6' : corDoValor(linha.valor)">{{ formatarMoeda(linha.valor) }}</strong>
            </template>
          </SbTabela>
          <div class="text-caption text-grey-7 q-mt-xs">
            {{ linhasFiltradas.length }} linha(s) · as linhas sem classificação estão em amarelo: classifique na aba
            Extratos para o motivo aparecer.
          </div>
        </template>
      </div>
    </template>
  </SbCard>
</template>

<script setup>
// Livro caixa (ticket FIN-62).
//
// Pedido do dono (06/12): "preciso enxergar onde ocorreu a baixa do caixa, e qual o motivo" — o empréstimo, o carro
// e os equipamentos, a sobra que sumiu até outubro. O backend (`GET projecao-caixa/livro/`) entrega o saldo de cada
// dia, os meses, os motivos, a maior queda e a ponte que a explica; as linhas de um mês vêm sob demanda (`detalhe`).
// A tela não soma nada: só escolhe período e mês, filtra e mostra.
import { computed, nextTick, onMounted, reactive, ref } from 'vue'

import GraficoSaldo from 'src/components/financeiro/caixa/GraficoSaldo.vue'
import SbCard from 'src/components/common/SbCard.vue'
import SbEmptyState from 'src/components/common/SbEmptyState.vue'
import SbInfoCallout from 'src/components/common/SbInfoCallout.vue'
import SbKpiCard from 'src/components/common/SbKpiCard.vue'
import SbTabela from 'src/components/common/SbTabela.vue'
import ProjecaoCaixaService from 'src/services/ProjecaoCaixaService'
import { formatarMoeda } from 'src/utils/contabil'
import { mensagemDeErro } from 'src/utils/erros'
import {
  TIPOS,
  bloco,
  diasDoMes,
  filtrarLinhas,
  linhasDoDia,
  mesInicial,
  periodosDoLivro,
  ponteDaQueda,
  principaisMotivos,
  rotuloMes,
  serieDoLivro,
} from 'src/utils/livroCaixa'
import { dataBr } from 'src/utils/projecaoCaixa'

const props = defineProps({
  /** Data de hoje do backend (ISO) — base dos períodos prontos. */
  hoje: { type: String, default: '' },
  /** Saldo mínimo da política, para a linha do gráfico. */
  saldoMinimo: { type: [String, Number], default: null },
})

const COLUNAS_MES = [
  { chave: 'mes', rotulo: 'Mês' },
  { chave: 'entradas', rotulo: 'Entradas', alinhamento: 'right' },
  { chave: 'saidas', rotulo: 'Saídas', alinhamento: 'right' },
  { chave: 'variacao', rotulo: 'Variação', alinhamento: 'right' },
  { chave: 'saldo_fim', rotulo: 'Saldo no fim', alinhamento: 'right' },
  { chave: 'operacao', rotulo: 'Operação', alinhamento: 'right' },
  { chave: 'financiamento', rotulo: 'Empréstimos/retiradas', alinhamento: 'right' },
  { chave: 'investimento', rotulo: 'Investimentos', alinhamento: 'right' },
  { chave: 'sem_classificacao', rotulo: 'Sem motivo', alinhamento: 'right' },
  { chave: 'motivos', rotulo: 'Para onde mais foi' },
]
const COLUNAS_DIA = [
  { chave: 'data', rotulo: 'Dia', largura: '96px' },
  { chave: 'saldo_inicio', rotulo: 'Saldo no início', alinhamento: 'right' },
  { chave: 'entradas', rotulo: 'Entradas', alinhamento: 'right' },
  { chave: 'saidas', rotulo: 'Saídas', alinhamento: 'right' },
  { chave: 'liquido', rotulo: 'Líquido', alinhamento: 'right' },
  { chave: 'saldo_fim', rotulo: 'Saldo no fim', alinhamento: 'right' },
  { chave: 'principais_saidas', rotulo: 'Maiores saídas do dia' },
]
const COLUNAS_LINHA = [
  { chave: 'data', rotulo: 'Dia', largura: '96px' },
  { chave: 'banco', rotulo: 'Conta' },
  { chave: 'descricao', rotulo: 'Descrição' },
  { chave: 'motivo', rotulo: 'Motivo' },
  { chave: 'rotulo', rotulo: 'Categoria' },
  { chave: 'valor', rotulo: 'Valor', alinhamento: 'right', tipo: 'numero' },
]

const periodos = computed(() => periodosDoLivro(props.hoje || new Date().toISOString().slice(0, 10)))
const periodoId = ref('12m')
const de = ref(periodos.value[0].de)
const ate = ref(periodos.value[0].ate)

const livro = ref(null)
const loading = ref(false)
const erro = ref('')

const mesAberto = ref(null)
const mesRef = ref(null)
const detalheMes = ref(null)
const carregandoMes = ref(false)
const erroMes = ref('')
const visao = ref('dias')
const soComMovimento = ref(true)
const diaAberto = ref(null)
const filtroMotivo = ref(null)
const busca = ref('')
const sentido = ref(null)
const comTransferencias = ref(false)
const abertos = reactive({})

const resumo = computed(() => livro.value?.resumo || {})
const queda = computed(() => livro.value?.maior_queda || null)
const ponte = computed(() => ponteDaQueda(queda.value))
const serie = computed(() => serieDoLivro(livro.value || {}, props.saldoMinimo))
const eyebrow = computed(() =>
  livro.value ? `${dataBr(livro.value.de)} a ${dataBr(livro.value.ate)} · extratos de todas as contas` : '',
)
const mesResumo = computed(() => (livro.value?.meses || []).find((m) => m.mes === mesAberto.value) || null)
const diasDoMesAberto = computed(() =>
  diasDoMes(detalheMes.value || livro.value || {}, mesAberto.value, { soComMovimento: soComMovimento.value }),
)
const transacoes = computed(() => detalheMes.value?.transacoes || [])
const linhasFiltradas = computed(() =>
  filtrarLinhas(transacoes.value, {
    motivo: filtroMotivo.value,
    sentido: sentido.value,
    comTransferencias: comTransferencias.value,
    texto: busca.value,
  }),
)
// Destaque do dia: saída do tamanho de 5% do que saiu no mês (um dia "pesado"); só forma, não muda número.
const limiteDestaque = computed(() => Number(mesResumo.value?.saidas || 0) * 0.05)

const corDoValor = (v) => (Number(v) < 0 ? 'text-negative' : Number(v) > 0 ? 'text-positive' : '')

function alternar(tipo) {
  abertos[tipo] = !abertos[tipo]
}

function escolherPeriodo(id) {
  const p = periodos.value.find((x) => x.id === id)
  if (!p) return
  de.value = p.de
  ate.value = p.ate
  carregar()
}

function filtrarMotivo(motivo) {
  filtroMotivo.value = filtroMotivo.value === motivo ? null : motivo
  if (filtroMotivo.value) visao.value = 'linhas'
}

async function abrirMes(mes) {
  mesAberto.value = mes
  filtroMotivo.value = null
  diaAberto.value = null
  detalheMes.value = null
  await lerMes(mes)
  await nextTick()
  mesRef.value?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
}

async function carregar() {
  loading.value = true
  erro.value = ''
  try {
    const { data } = await ProjecaoCaixaService.getLivro({ de: de.value, ate: ate.value })
    livro.value = data
    if (!mesAberto.value) mesAberto.value = mesInicial(data)
    if (mesAberto.value) lerMes(mesAberto.value)
  } catch (e) {
    erro.value = e?.response?.data?.error || mensagemDeErro(e, 'Falha ao ler os extratos.')
  } finally {
    loading.value = false
  }
}

/** Lê as linhas do mês (`detalhe`); o mês some se não estiver mais no período. */
async function lerMes(mes) {
  const m = (livro.value?.meses || []).find((x) => x.mes === mes)
  if (!m) {
    mesAberto.value = null
    return
  }
  carregandoMes.value = true
  erroMes.value = ''
  try {
    const { data } = await ProjecaoCaixaService.getLivro({ de: m.de, ate: m.ate, detalhe: 1 })
    if (mesAberto.value === mes) detalheMes.value = data
  } catch (e) {
    erroMes.value = e?.response?.data?.error || mensagemDeErro(e, 'Falha ao ler as linhas do mês.')
  } finally {
    carregandoMes.value = false
  }
}

onMounted(carregar)
defineExpose({ carregar })
</script>

<style lang="scss" scoped>
.queda {
  border: 1px solid #fde2e2;
  background: #fffafa;
  border-radius: 10px;
  padding: 14px 16px;
}

.ponte {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;

  td {
    padding: 6px 8px;
    border-bottom: 1px solid #f1f1f1;
    white-space: nowrap;
  }

  td:first-child {
    white-space: normal;
  }
}

.ponte__linha {
  cursor: pointer;
}

.ponte__linha--saldo td {
  background: #f7f7f8;
  cursor: default;
}

.ponte__motivo td {
  padding-left: 40px;
  font-size: 12px;
  color: #374151;
}

.ponto {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  margin-right: 6px;
}

.saida {
  display: grid;
  grid-template-columns: 74px 1fr auto;
  gap: 8px;
  font-size: 12px;
  padding: 4px 0;
  border-bottom: 1px solid #f3f3f3;
}

.saida__desc {
  overflow: hidden;
  text-overflow: ellipsis;
}

.motivos {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 170px;
  font-size: 12px;
  white-space: normal;
}

.nowrap {
  white-space: nowrap;
}

.descricao {
  max-width: 340px;
}

.quebra {
  white-space: normal;
}

.linha-extrato {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 0;
  border-bottom: 1px solid #f1f1f1;
  font-size: 13px;
}

.linha-extrato--transf {
  opacity: 0.6;
}

.linha-extrato__desc {
  min-width: 0;
}

:deep(td) {
  white-space: nowrap;
}

:deep(.linha--queda) td {
  background: #fff7f7;
}

:deep(.linha--aberta) td {
  background: #eef6ff;
}

:deep(.linha--sem-motivo) td {
  background: #fffbeb;
}
</style>
