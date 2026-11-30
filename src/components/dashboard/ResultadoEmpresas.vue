<template>
  <!-- MCR-17: uma visão por empresa (Simples, Real, Presumido) e uma da operação global, mês a mês no ano -->
  <div class="rem">
    <div class="rem-head">
      <div>
        <div class="rem-title">Resultado da operação</div>
        <div class="rem-note">{{ dados?.aviso }}</div>
      </div>
      <div class="rem-acoes">
        <q-select v-model="ano" dense outlined :options="anos" class="rem-ano" />
        <q-btn v-if="!readOnly" flat dense no-caps size="sm" icon="edit" label="Custos fixos" color="primary" @click="$emit('editar')" />
      </div>
    </div>

    <q-inner-loading :showing="carregando" />
    <div v-if="!dados" class="rem-aviso">Não foi possível carregar o resultado.</div>
    <template v-else>
      <q-tabs v-model="aba" dense no-caps align="left" inline-label outside-arrows mobile-arrows class="rem-tabs">
        <q-tab name="global" label="Operação global" />
        <q-tab v-for="e in dados.empresas" :key="chave(e)" :name="chave(e)">
          <span>{{ e.razao_social || e.cnpj }}</span>
          <span class="rem-tag" :class="'rem-tag-' + e.regime">{{ ROTULO_REGIME[e.regime] || e.regime }}</span>
        </q-tab>
      </q-tabs>

      <div v-for="(a, i) in avisosDaAba" :key="i" class="rem-aviso">{{ a }}</div>
      <div v-if="empresa && empresa.motivo === 'sem_custo_fixo_da_empresa'" class="rem-aviso">
        Esta empresa não tem custo fixo próprio cadastrado: sem ele não há resultado
        {{ empresa.regime === 'real' ? 'nem IRPJ/CSLL (o Lucro Real parte do resultado)' : '(o IRPJ/CSLL do Presumido sai da receita e aparece abaixo)' }}.
        O custo fixo do login vale só para as empresas do Simples.
        <a v-if="!readOnly" href="#" @click.prevent="$emit('editar')">Cadastrar</a>
      </div>
      <div v-if="empresa && simples" class="rem-info">
        Custo fixo do login rateado entre as empresas do Simples pelo GMV do mês (passe o mouse no valor para ver a conta).
        IRPJ e CSLL estão dentro do DAS, já descontado na margem de contribuição.
      </div>

      <div class="rem-wrap">
        <table class="rem-table">
          <thead>
            <tr>
              <th>Mês</th><th class="r">Pedidos</th><th class="r">GMV</th><th class="r">Margem de contribuição</th>
              <th class="r">(−) Custo fixo</th><th class="r">= Lucro operacional</th><th class="r">(−) Empréstimos</th>
              <template v-if="!simples"><th class="r">(−) IRPJ</th><th class="r">(−) CSLL</th></template>
              <th class="r">= Resultado</th><th class="r">(−) Retirada</th><th class="r">= Sobra</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="l in linhas" :key="l.chave" :class="l.total ? 'rem-total' : ''">
              <td>{{ l.rotulo }}</td>
              <td class="r">{{ l.pedidos }}</td>
              <td class="r">{{ brl(l.gmv) }}</td>
              <td class="r" :class="cor(l.margem_contribuicao)">{{ brl(l.margem_contribuicao) }}</td>
              <td class="r">
                <span :class="l.custos_fixos?.length ? 'rem-dotted' : ''">{{ brl(l.custo_fixo_operacional_liquido) }}</span>
                <q-tooltip v-if="l.custos_fixos?.length" class="bg-grey-9" max-width="440px">
                  <div class="rem-tip-title">Custo fixo no mês (memória de cálculo)</div>
                  <div v-for="it in l.custos_fixos" :key="it.grupo + it.nome" class="rem-tip-item">
                    <div class="rem-tip-row"><span>{{ it.nome }}<span v-if="it.grupo !== 'operacional' && it.grupo !== 'empresa'"> ({{ it.grupo }})</span></span><span>{{ brl(it.liquido) }}</span></div>
                    <div class="rem-tip-mem">{{ it.memoria }}</div>
                  </div>
                  <div v-if="n(l.credito_custo_fixo)" class="rem-tip-row rem-tip-total"><span>Crédito de CBS/IBS no mês</span><span>{{ brl(l.credito_custo_fixo) }}</span></div>
                </q-tooltip>
              </td>
              <td class="r" :class="cor(l.lucro_operacional)">{{ ou(l.lucro_operacional) }}</td>
              <td class="r">{{ brl(l.custo_fixo_financeiro) }}</td>
              <template v-if="!simples">
                <td class="r">{{ ou(l.irpj) }}<q-tooltip v-if="l.memoria_ir" class="bg-grey-9" max-width="320px">{{ l.memoria_ir }}</q-tooltip></td>
                <td class="r">{{ ou(l.csll) }}<q-tooltip v-if="l.memoria_ir" class="bg-grey-9" max-width="320px">{{ l.memoria_ir }}</q-tooltip></td>
              </template>
              <td class="r" :class="cor(l.resultado_depois_ir)"><strong>{{ ou(l.resultado_depois_ir) }}</strong></td>
              <td class="r">{{ brl(l.retirada) }}</td>
              <td class="r" :class="cor(l.sobra)"><strong>{{ ou(l.sobra) }}</strong></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="empresa && empresa.trimestres?.length" class="rem-tris">
        <div v-for="t in empresa.trimestres" :key="t.trimestre" class="rem-tri">
          <div class="rem-tri-title">
            IRPJ/CSLL do {{ t.trimestre }}º trimestre{{ t.completo ? '' : ' (em curso)' }}
            <span v-if="t.irpj != null"> · IRPJ {{ brl(t.irpj) }} · CSLL {{ brl(t.csll) }}</span>
          </div>
          <div v-if="t.motivo" class="rem-aviso">{{ textoMotivo(t.motivo) }}</div>
          <div v-for="(linha, i) in t.memoria" :key="i" class="rem-mem">{{ linha }}</div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import FinanceiroService from 'src/services/FinanceiroService'

const props = defineProps({
  readOnly: { type: Boolean, default: false },
  versao: { type: Number, default: 0 }, // muda quando o custo fixo é salvo: recarrega
})
defineEmits(['editar'])

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const ROTULO_REGIME = { simples: 'Simples', presumido: 'Presumido', real: 'Real', nao_declarado: 'regime não declarado', sem_empresa: 'sem CNPJ' }
const MOTIVOS = {
  sem_custo_fixo_da_empresa: 'Sem custo fixo próprio da empresa: o Lucro Real parte do resultado, então não há IRPJ/CSLL.',
  acima_de_5_milhoes_lc224: 'Receita do ano acima de R$ 5 milhões: entra o acréscimo da LC 224/2025 (sob as ADI 7936 e 7944), que este cálculo ainda não faz — sem IRPJ/CSLL em vez de um número a menor.',
}

const anoAtual = new Date().getFullYear()
const anos = [anoAtual, anoAtual - 1]
const ano = ref(anoAtual)
const aba = ref('global')
const dados = ref(null)
const carregando = ref(false)

const n = (v) => Number(v || 0)
const brl = (v) => n(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const ou = (v) => (v == null ? '—' : brl(v))
const cor = (v) => (v == null ? '' : n(v) >= 0 ? 'rem-pos' : 'rem-neg')
const chave = (e) => (e.cnpj_id == null ? 'sem-empresa' : String(e.cnpj_id))
const textoMotivo = (m) => MOTIVOS[m] || (m.startsWith('sem_aliquota') ? `Sem alíquota cadastrada: ${m.split(': ')[1] || ''}` : m)

const empresa = computed(() => (aba.value === 'global' ? null : dados.value?.empresas.find((e) => chave(e) === aba.value) || null))
const visao = computed(() => (empresa.value || dados.value?.global || null))
const simples = computed(() => !!empresa.value && !['real', 'presumido'].includes(empresa.value.regime))
const avisosDaAba = computed(() => (aba.value === 'global' ? dados.value?.global?.avisos || [] : []))

// meses com o total do trimestre logo depois do 3º mês (ou do último mês do trimestre em curso) e o total do ano no fim
const linhas = computed(() => {
  const v = visao.value
  if (!v) return []
  const out = []
  const periodos = v.periodos || []
  v.meses.forEach((m, i) => {
    out.push({ ...m, chave: 'm' + m.mes, rotulo: MESES[m.mes - 1] })
    const tri = Math.floor((m.mes - 1) / 3) + 1
    const fimDoTri = m.mes % 3 === 0 || i === v.meses.length - 1
    const p = fimDoTri && periodos.find((x) => x.rotulo === `${tri}º tri`)
    if (p) out.push({ ...p, chave: 't' + tri, total: true })
  })
  const anoTot = periodos.find((x) => x.rotulo === 'Ano')
  if (anoTot) out.push({ ...anoTot, chave: 'ano', total: true, rotulo: `Ano ${dados.value.ano}` })
  return out
})

async function carregar() {
  carregando.value = true
  try {
    const { data } = await FinanceiroService.getResultadoOperacao(ano.value)
    dados.value = data
    if (aba.value !== 'global' && !data.empresas.some((e) => chave(e) === aba.value)) aba.value = 'global'
  } catch (e) {
    dados.value = null
  } finally {
    carregando.value = false
  }
}
onMounted(carregar)
watch(() => props.versao, carregar)
watch(ano, carregar)
</script>

<style scoped>
.rem { position: relative; margin: 12px 16px; padding: 12px 14px; border: 1px solid #e2e8f0; border-radius: 10px; background: #fff; }
.rem-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; flex-wrap: wrap; }
.rem-acoes { display: flex; align-items: center; gap: 8px; }
.rem-ano { width: 96px; }
.rem-title { font-size: 14px; font-weight: 700; color: #2d3748; }
.rem-note { font-size: 11px; color: #2c5282; margin-top: 2px; }
.rem-tabs { margin-top: 8px; border-bottom: 1px solid #e2e8f0; }
.rem-tag { font-size: 10px; font-weight: 600; border-radius: 4px; padding: 0 5px; margin-left: 6px; background: #edf2f7; color: #4a5568; }
.rem-tag-simples { background: #f0fff4; color: #276749; }
.rem-tag-presumido { background: #ebf8ff; color: #2c5282; }
.rem-tag-real { background: #faf5ff; color: #553c9a; }
.rem-aviso { font-size: 11.5px; color: #975a16; background: #fffaf0; border-radius: 6px; padding: 5px 8px; margin: 6px 0; }
.rem-info { font-size: 11.5px; color: #2c5282; background: #ebf8ff; border-radius: 6px; padding: 5px 8px; margin: 6px 0; }
.rem-wrap { overflow-x: auto; }
.rem-table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 6px; font-variant-numeric: tabular-nums; }
.rem-table th { font-size: 10.5px; font-weight: 600; color: #718096; text-align: left; border-bottom: 1px solid #e2e8f0; padding: 4px 6px; white-space: nowrap; }
.rem-table td { border-bottom: 1px solid #f1f5f9; padding: 4px 6px; white-space: nowrap; }
.rem-total td { background: #f7fafc; font-weight: 600; }
.r { text-align: right !important; }
.rem-pos { color: #276749; }
.rem-neg { color: #c53030; }
.rem-dotted { border-bottom: 1px dotted #a0aec0; cursor: help; }
.rem-tip-title { font-weight: 700; margin-bottom: 4px; }
.rem-tip-item { margin-bottom: 4px; }
.rem-tip-row { display: flex; justify-content: space-between; gap: 12px; }
.rem-tip-mem { font-size: 10.5px; color: #cbd5e0; }
.rem-tip-total { border-top: 1px solid #4a5568; padding-top: 3px; font-weight: 600; }
.rem-tris { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 8px; margin-top: 8px; }
.rem-tri { background: #f7fafc; border-radius: 8px; padding: 6px 8px; }
.rem-tri-title { font-size: 12px; font-weight: 700; color: #2d3748; margin-bottom: 2px; }
.rem-mem { font-size: 11px; color: #4a5568; line-height: 1.45; }
</style>
