<template>
  <!-- MCR-8: resultado da operação e IRPJ/CSLL hipotéticos das empresas do Lucro Real/Presumido, com memória de cálculo -->
  <div v-if="dados && dados.empresas.length" class="rrr">
    <div class="rrr-head">
      <div>
        <div class="rrr-title">Resultado da operação — Lucro Real e Presumido ({{ dados.ano }})</div>
        <div class="rrr-note">{{ dados.aviso }}</div>
      </div>
      <q-btn v-if="!readOnly" flat dense no-caps size="sm" icon="edit" label="Custos fixos das empresas" color="primary" @click="$emit('editar')" />
    </div>

    <div v-for="e in dados.empresas" :key="e.cnpj_id" class="rrr-emp">
      <div class="rrr-emp-title">
        {{ e.razao_social || e.cnpj }} <span class="rrr-tag">Lucro {{ e.regime === 'real' ? 'Real' : 'Presumido' }}</span>
      </div>
      <div v-if="e.motivo === 'sem_custo_fixo_da_empresa'" class="rrr-aviso">
        Esta empresa não tem custo fixo próprio cadastrado: sem ele não há resultado da operação
        {{ e.regime === 'real' ? 'nem IRPJ/CSLL (o Lucro Real parte do resultado)' : '(o IRPJ/CSLL do Presumido sai da receita e aparece abaixo)' }}.
        O custo fixo do login não é usado para empresa do Lucro Real/Presumido.
        <a v-if="!readOnly" href="#" @click.prevent="$emit('editar')">Cadastrar</a>
      </div>

      <div class="rrr-wrap">
        <table class="rrr-table">
          <thead>
            <tr>
              <th>Mês</th><th class="r">Pedidos</th><th class="r">Receita bruta</th><th class="r">Margem de contribuição</th>
              <th class="r">(−) Custo fixo líquido</th><th class="r">Resultado antes IR/CS</th><th class="r">(−) IRPJ</th>
              <th class="r">(−) CSLL</th><th class="r">Resultado depois IR/CS</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in e.meses" :key="m.mes">
              <td>{{ MESES[m.mes - 1] }}</td>
              <td class="r">{{ m.pedidos }}</td>
              <td class="r">{{ brl(m.receita_bruta) }}</td>
              <td class="r" :class="cor(m.margem_contribuicao)">{{ brl(m.margem_contribuicao) }}</td>
              <td class="r">
                <span class="rrr-dotted">{{ brl(n(m.custo_fixo_operacional_liquido) + n(m.custo_fixo_financeiro)) }}</span>
                <q-tooltip v-if="m.custos_fixos.length" class="bg-grey-9" max-width="420px">
                  <div class="rrr-tip-title">Custos fixos da empresa no mês (memória de cálculo)</div>
                  <div v-for="i in m.custos_fixos" :key="i.nome" class="rrr-tip-item">
                    <div class="rrr-tip-row"><span>{{ i.nome }}</span><span>{{ brl(i.valor) }} → {{ brl(i.liquido) }}</span></div>
                    <div class="rrr-tip-mem">{{ i.memoria }}</div>
                  </div>
                  <div class="rrr-tip-row rrr-tip-total"><span>Crédito de CBS/IBS no mês</span><span>{{ brl(m.credito_custo_fixo) }}</span></div>
                </q-tooltip>
              </td>
              <td class="r" :class="cor(m.resultado_antes_ir)">{{ m.resultado_antes_ir == null ? '—' : brl(m.resultado_antes_ir) }}</td>
              <td class="r">{{ m.irpj == null ? '—' : brl(m.irpj) }}<q-tooltip v-if="m.memoria_ir" class="bg-grey-9" max-width="320px">{{ m.memoria_ir }}</q-tooltip></td>
              <td class="r">{{ m.csll == null ? '—' : brl(m.csll) }}<q-tooltip v-if="m.memoria_ir" class="bg-grey-9" max-width="320px">{{ m.memoria_ir }}</q-tooltip></td>
              <td class="r" :class="cor(m.resultado_depois_ir)"><strong>{{ m.resultado_depois_ir == null ? '—' : brl(m.resultado_depois_ir) }}</strong></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="rrr-tris">
        <div v-for="t in e.trimestres" :key="t.trimestre" class="rrr-tri">
          <div class="rrr-tri-title">
            {{ t.trimestre }}º trimestre{{ t.completo ? '' : ' (em curso)' }}
            <span v-if="t.irpj != null"> · IRPJ {{ brl(t.irpj) }} · CSLL {{ brl(t.csll) }}</span>
          </div>
          <div v-if="t.motivo" class="rrr-aviso">{{ textoMotivo(t.motivo) }}</div>
          <div v-for="(linha, i) in t.memoria" :key="i" class="rrr-mem">{{ linha }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref, watch } from 'vue'
import FinanceiroService from 'src/services/FinanceiroService'

const props = defineProps({
  readOnly: { type: Boolean, default: false },
  versao: { type: Number, default: 0 }, // muda quando o custo fixo é salvo: recarrega
})
defineEmits(['editar'])

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const dados = ref(null)
const n = (v) => Number(v || 0)
const brl = (v) => n(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const cor = (v) => (v == null ? '' : n(v) >= 0 ? 'rrr-pos' : 'rrr-neg')

const MOTIVOS = {
  sem_custo_fixo_da_empresa: 'Sem custo fixo próprio da empresa: o Lucro Real parte do resultado, então não há IRPJ/CSLL.',
  acima_de_5_milhoes_lc224: 'Receita do ano acima de R$ 5 milhões: entra o acréscimo da LC 224/2025 (sob as ADI 7936 e 7944), que este cálculo ainda não faz — sem IRPJ/CSLL em vez de um número a menor.',
}
const textoMotivo = (m) => MOTIVOS[m] || (m.startsWith('sem_aliquota') ? `Sem alíquota cadastrada: ${m.split(': ')[1] || ''}` : m)

async function carregar() {
  try {
    const { data } = await FinanceiroService.getResultadoOperacao(new Date().getFullYear())
    dados.value = data
  } catch (e) {
    dados.value = null
  }
}
onMounted(carregar)
watch(() => props.versao, carregar)
</script>

<style scoped>
.rrr { margin: 12px 16px; padding: 12px 14px; border: 1px solid #e2e8f0; border-radius: 10px; background: #fff; }
.rrr-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
.rrr-title { font-size: 14px; font-weight: 700; color: #2d3748; }
.rrr-note { font-size: 11px; color: #2c5282; margin-top: 2px; }
.rrr-emp { margin-top: 12px; }
.rrr-emp-title { font-size: 13px; font-weight: 700; color: #2d3748; }
.rrr-tag { font-size: 10px; font-weight: 600; color: #2c5282; background: #ebf8ff; border-radius: 4px; padding: 0 5px; margin-left: 4px; }
.rrr-aviso { font-size: 11.5px; color: #975a16; background: #fffaf0; border-radius: 6px; padding: 5px 8px; margin: 6px 0; }
.rrr-wrap { overflow-x: auto; }
.rrr-table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 6px; font-variant-numeric: tabular-nums; }
.rrr-table th { font-size: 10.5px; font-weight: 600; color: #718096; text-align: left; border-bottom: 1px solid #e2e8f0; padding: 4px 6px; white-space: nowrap; }
.rrr-table td { border-bottom: 1px solid #f1f5f9; padding: 4px 6px; white-space: nowrap; }
.r { text-align: right !important; }
.rrr-pos { color: #276749; }
.rrr-neg { color: #c53030; }
.rrr-dotted { border-bottom: 1px dotted #a0aec0; cursor: help; }
.rrr-tip-title { font-weight: 700; margin-bottom: 4px; }
.rrr-tip-item { margin-bottom: 4px; }
.rrr-tip-row { display: flex; justify-content: space-between; gap: 12px; }
.rrr-tip-mem { font-size: 10.5px; color: #cbd5e0; }
.rrr-tip-total { border-top: 1px solid #4a5568; padding-top: 3px; font-weight: 600; }
.rrr-tris { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 8px; margin-top: 8px; }
.rrr-tri { background: #f7fafc; border-radius: 8px; padding: 6px 8px; }
.rrr-tri-title { font-size: 12px; font-weight: 700; color: #2d3748; margin-bottom: 2px; }
.rrr-mem { font-size: 11px; color: #4a5568; line-height: 1.45; }
</style>
