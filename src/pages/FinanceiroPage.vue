<template>
  <q-page class="financeiro-page q-pa-lg">
    <div class="financeiro-container">
      <SbPageHeader
        title="Financeiro & Contábil"
        eyebrow="Módulo financeiro"
        subtitle="DRE contábil, Balanço e DFC por CNPJ (e no grupo), com apuração de tributos, termômetros de regime e os extratos bancários"
        icon="account_balance"
      >
        <template #actions>
          <q-btn
            flat
            dense
            color="grey-8"
            icon="refresh"
            label="Atualizar"
            :loading="carregando"
            @click="recarregar"
          />
        </template>
      </SbPageHeader>

      <!-- Navegação por abas na URL: `#/app/financeiro/<aba>` — o link é compartilhável e o
           botão voltar do navegador anda entre as abas, como o plano pede. -->
      <div class="tabs-wrapper q-mb-lg">
        <q-tabs
          :model-value="aba"
          dense
          no-caps
          align="left"
          active-color="primary"
          indicator-color="primary"
          class="financeiro-tabs"
          @update:model-value="irPara"
        >
          <q-tab
            v-for="item in abas"
            :key="item.id"
            :name="item.id"
            :icon="item.icone"
            :label="item.label"
          />
        </q-tabs>
      </div>

      <q-tab-panels :key="versao" :model-value="aba" animated class="bg-transparent">
        <q-tab-panel name="visao-geral" class="q-pa-none">
          <FinanceiroVisaoGeral />
        </q-tab-panel>

        <q-tab-panel name="marketplace" class="q-pa-none">
          <FinanceiroMarketplace />
        </q-tab-panel>

        <q-tab-panel name="margem" class="q-pa-none">
          <FinanceiroMargem />
        </q-tab-panel>

        <q-tab-panel name="parametros-margem" class="q-pa-none">
          <FinanceiroParametrosMargem />
        </q-tab-panel>

        <q-tab-panel name="dre" class="q-pa-none">
          <div class="row q-mb-md">
            <q-btn-toggle v-model="modoDre" no-caps unelevated dense toggle-color="primary" color="white" text-color="grey-8"
              :options="MODOS_DEMONSTRATIVO" />
          </div>
          <DreGerencial v-if="modoDre === 'gerencial'" />
          <FinanceiroDre v-else />
        </q-tab-panel>

        <q-tab-panel name="balanco" class="q-pa-none">
          <FinanceiroBalanco />
        </q-tab-panel>

        <q-tab-panel name="dfc" class="q-pa-none">
          <div class="row q-mb-md">
            <q-btn-toggle v-model="modoDfc" no-caps unelevated dense toggle-color="primary" color="white" text-color="grey-8"
              :options="MODOS_DEMONSTRATIVO" />
          </div>
          <DfcGerencial v-if="modoDfc === 'gerencial'" />
          <FinanceiroDfc v-else />
        </q-tab-panel>

        <q-tab-panel name="caixa" class="q-pa-none">
          <FinanceiroCaixa />
        </q-tab-panel>

        <q-tab-panel name="estoque" class="q-pa-none">
          <FinanceiroEstoquePago />
        </q-tab-panel>

        <q-tab-panel name="tributos" class="q-pa-none">
          <FinanceiroTributos />
        </q-tab-panel>

        <q-tab-panel name="cenarios" class="q-pa-none">
          <FinanceiroCenarios />
        </q-tab-panel>

        <q-tab-panel name="conciliacao" class="q-pa-none">
          <FinanceiroConciliacao />
        </q-tab-panel>

        <q-tab-panel name="despesas" class="q-pa-none">
          <FinanceiroDespesas />
        </q-tab-panel>

        <q-tab-panel name="livro" class="q-pa-none">
          <FinanceiroLivro />
        </q-tab-panel>

        <q-tab-panel name="extratos" class="q-pa-none">
          <BancosExtratosPage />
        </q-tab-panel>

        <!-- As abas das ondas seguintes dizem **o que as preenche** (onda do plano e endpoint
             do backend). Nenhum número é inventado para a tela não parecer pronta. -->
        <q-tab-panel
          v-for="item in abasPendentes"
          :key="item.id"
          :name="item.id"
          class="q-pa-none"
        >
          <SbCard>
            <SbEmptyState
              :title="`${item.label} — entra na onda ${item.onda}`"
              :message="`${item.descricao} O backend já entrega em ${item.endpoint}; a tela chega na ${item.onda}.`"
            />
          </SbCard>
        </q-tab-panel>
      </q-tab-panels>
    </div>
  </q-page>
</template>

<script setup>
// Casca do Módulo Financeiro/Contábil (ticket FIN-14, onda 0).
//
// O que esta onda entrega: a **página com abas na URL**, a aba de **extratos bancários** dentro
// do módulo (rota `/app/financeiro/extratos`) e o encaixe para as ondas seguintes. As abas que
// ainda não têm tela mostram a onda e o endpoint que as preenche — nunca dado de mentira.
//
// Por que a aba vem da URL: o plano pede link compartilhável e o botão voltar funcionando; a
// lista de abas é dado puro (`utils/financeiro.js`), então o que é regra fica testável.
//
// A largura dos extratos ainda traz o cabeçalho da própria página: quebrá-la em componentes de
// aba é o `FIN-23`, e fazer isso aqui seria esconder a dívida.
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import BancosExtratosPage from 'pages/BancosExtratosPage.vue'
import FinanceiroBalanco from 'src/components/financeiro/FinanceiroBalanco.vue'
import FinanceiroCaixa from 'src/components/financeiro/FinanceiroCaixa.vue'
import FinanceiroCenarios from 'src/components/financeiro/FinanceiroCenarios.vue'
import FinanceiroConciliacao from 'src/components/financeiro/FinanceiroConciliacao.vue'
import FinanceiroDespesas from 'src/components/financeiro/FinanceiroDespesas.vue'
import FinanceiroDfc from 'src/components/financeiro/FinanceiroDfc.vue'
import FinanceiroDre from 'src/components/financeiro/FinanceiroDre.vue'
import FinanceiroEstoquePago from 'src/components/financeiro/FinanceiroEstoquePago.vue'
import FinanceiroLivro from 'src/components/financeiro/FinanceiroLivro.vue'
import FinanceiroMargem from 'src/components/financeiro/FinanceiroMargem.vue'
import FinanceiroMarketplace from 'src/components/financeiro/FinanceiroMarketplace.vue'
import FinanceiroParametrosMargem from 'src/components/financeiro/FinanceiroParametrosMargem.vue'
import FinanceiroTributos from 'src/components/financeiro/FinanceiroTributos.vue'
import FinanceiroVisaoGeral from 'src/components/financeiro/FinanceiroVisaoGeral.vue'
import DfcGerencial from 'src/components/financeiro/gerencial/DfcGerencial.vue'
import DreGerencial from 'src/components/financeiro/gerencial/DreGerencial.vue'
import SbCard from 'src/components/common/SbCard.vue'
import SbEmptyState from 'src/components/common/SbEmptyState.vue'
import SbPageHeader from 'src/components/common/SbPageHeader.vue'
import { ABAS_FINANCEIRO, ABA_PADRAO, abaValida, abasVisiveis } from 'src/utils/financeiro'
import { emVisaoGlobal } from 'src/services/clienteService'
import { useStore } from 'src/stores/store'
import { somenteRecorte } from 'src/utils/urlDoRecorte'

const route = useRoute()
const router = useRouter()

const carregando = ref(false)
const versao = ref(0)

// DRE e DFC têm duas visões (FIN-64): a **gerencial**, no leiaute da planilha do dono (padrão — é a que ele
// usa para decidir), e a **contábil**, do livro, por CNPJ.
const MODOS_DEMONSTRATIVO = [
  { label: 'Gerencial', value: 'gerencial', icon: 'table_view' },
  { label: 'Contábil', value: 'contabil', icon: 'menu_book' },
]
const modoDre = ref('gerencial')
const modoDfc = ref('gerencial')

const abas = abasVisiveis(emVisaoGlobal(useStore().currentUser))
const abaVisivel = (id) => abas.some((item) => item.id === abaValida(id))
const abaPadrao = abaVisivel(ABA_PADRAO) ? ABA_PADRAO : abas[0].id
const aba = computed(() => (abaVisivel(route.params.aba) ? abaValida(route.params.aba) : abaPadrao))
const abasPendentes = computed(() => ABAS_FINANCEIRO.filter((item) => !item.disponivel))

// Aba desconhecida na URL (link antigo, digitação) não deixa a tela vazia: volta para a padrão.
watch(
  () => route.params.aba,
  (valor) => {
    if (!abaVisivel(valor)) {
      router.replace({ name: 'financeiro', params: { aba: abaPadrao } })
    }
  },
  { immediate: true },
)

function irPara(id) {
  const alvo = abaVisivel(id) ? abaValida(id) : abaPadrao
  if (alvo !== aba.value) {
    // A troca de aba **preserva o recorte** (empresa/competência) e **descarta a visão** (ordem e
    // busca): a coluna ordenada de uma aba não existe na outra, e o recorte atravessar é o que o
    // dono espera ao pular de demonstrativo (FINT-11).
    router.replace({
      name: 'financeiro',
      params: { aba: alvo },
      query: somenteRecorte(route.query),
    })
  }
}

// O header já mostra o "Atualizar"; aqui ele remonta o painel ativo (as telas carregam no
// `onMounted`, então a chave nova é o jeito simples de refazer a busca sem acoplar serviço).
function recarregar() {
  carregando.value = true
  versao.value += 1
  setTimeout(() => {
    carregando.value = false
  }, 300)
}
</script>

<style lang="scss" scoped>
@import 'src/css/tokens.scss';

.financeiro-container {
  max-width: 1400px;
  margin: 0 auto;
}

.financeiro-tabs {
  border-bottom: 1px solid $border;
}
</style>
