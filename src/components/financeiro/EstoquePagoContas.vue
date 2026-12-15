<template>
  <SbTabela
    :colunas="COLUNAS"
    :linhas="contas"
    :chave-linha="(c, i) => `${c.fornecedor}-${c.vencimento}-${c.valor}-${i}`"
    rotulo="Contas a pagar da categoria"
    :classe-linha="(c) => (c.datas_incoerentes ? 'estoque-pago--incoerente' : '')"
    :vazio="vazio"
  >
    <template #celula-fornecedor="{ linha }">
      <div>{{ linha.fornecedor }}</div>
      <div v-if="linha.historico" class="text-caption text-grey-7 ellipsis-2-lines">{{ linha.historico }}</div>
    </template>
    <template #celula-emissao="{ valor }">{{ formatarDataIso(valor) }}</template>
    <template #celula-vencimento="{ linha }">
      <span :class="{ 'text-negative text-weight-bold': linha.datas_incoerentes }">{{ formatarDataIso(linha.vencimento) }}</span>
      <q-icon v-if="linha.datas_incoerentes" name="error" color="negative" size="16px" class="q-ml-xs">
        <q-tooltip>Vencimento antes da emissão: confira a data no Tiny</q-tooltip>
      </q-icon>
    </template>
    <template #celula-valor="{ valor }">{{ formatarMoeda(valor) }}</template>
    <template #celula-situacao="{ linha }">
      <SbBadge :variant="SITUACAO_CONTA[linha.situacao]?.variante || 'slate'">
        {{ SITUACAO_CONTA[linha.situacao]?.rotulo || linha.situacao }}
      </SbBadge>
      <div v-if="linha.banco_data" class="text-caption text-grey-7">
        Banco {{ formatarDataIso(linha.banco_data) }}<template v-if="linha.banco_valor"> · {{ formatarMoeda(linha.banco_valor) }}</template>
      </div>
    </template>
  </SbTabela>
</template>

<script setup>
// Contas a pagar de uma categoria do "Estoque pago" (INV-10): usada no detalhe da categoria e nas contas fora do
// estoque. Linha com vencimento antes da emissão fica marcada (erro de cadastro no Tiny).
import SbBadge from 'src/components/common/SbBadge.vue'
import SbTabela from 'src/components/common/SbTabela.vue'
import { formatarMoeda } from 'src/utils/contabil'
import { SITUACAO_CONTA, formatarDataIso } from 'src/utils/estoquePago'

defineProps({
  contas: { type: Array, default: () => [] },
  vazio: { type: Object, default: () => ({ titulo: 'Nenhuma conta em aberto', mensagem: 'Tudo pago e baixado no Tiny.' }) },
})

const COLUNAS = [
  { chave: 'fornecedor', rotulo: 'Fornecedor / documento' },
  { chave: 'emissao', rotulo: 'Emissão', ocultaEm: 'sm' },
  { chave: 'vencimento', rotulo: 'Vencimento' },
  { chave: 'valor', rotulo: 'Valor', tipo: 'moeda', alinhamento: 'right' },
  { chave: 'situacao', rotulo: 'Situação' },
]
</script>

<style lang="scss" scoped>
:deep(.estoque-pago--incoerente) {
  background: #fdecec;
}
</style>
