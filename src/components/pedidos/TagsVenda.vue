<template>
  <!-- MCR-16: situação do anúncio no dia da venda — em promoção e no Ads (campanha ou Ads da loja Shopee). -->
  <span v-if="tags.length" class="tv">
    <span v-for="t in tags" :key="t.chave" :class="['tv-tag', `tv-tag--${t.chave}`]">
      <q-icon :name="t.icone" size="9px" />{{ t.rotulo }}
      <q-tooltip class="bg-grey-9" max-width="260px">{{ t.dica }}</q-tooltip>
    </span>
  </span>
</template>

<script setup>
import { computed } from 'vue'
import { tagsDaVenda } from 'src/utils/resultadoPedido'

const props = defineProps({ resultado: { type: Object, default: null } })
const tags = computed(() => tagsDaVenda(props.resultado))
</script>

<style scoped>
.tv { display: inline-flex; gap: 3px; flex-wrap: wrap; }
.tv-tag { display: inline-flex; align-items: center; gap: 2px; font-size: 9.5px; font-weight: 600; border-radius: 4px; padding: 0 4px; line-height: 15px; cursor: default; }
.tv-tag--promocao { color: #9c4221; background: #feebc8; }
.tv-tag--ads { color: #2c5282; background: #bee3f8; }
.tv-tag--ads_loja { color: #2a4365; background: #ebf8ff; }
</style>
