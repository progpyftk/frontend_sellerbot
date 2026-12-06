<template>
  <!-- GS1-19: tela EAN-GS1 — configuração por CNPJ e emissões da rotina diária (API do GS1-18). -->
  <q-page class="q-pa-lg">
    <div class="gs1-pagina">
      <SbPageHeader
        title="EAN-GS1"
        eyebrow="Cadastro de código de barras"
        subtitle="O SellerBot procura no Tiny os produtos sem EAN, cadastra o GTIN na GS1 Brasil e grava o código de volta no Tiny"
        icon="qr_code_2"
      />

      <q-tabs v-model="aba" dense no-caps align="left" active-color="primary" indicator-color="primary" class="q-mb-lg">
        <q-tab name="configuracao" icon="settings" label="Configuração" />
        <q-tab name="emissoes" icon="list_alt" :label="rotuloEmissoes" />
      </q-tabs>

      <q-tab-panels v-model="aba" class="bg-transparent">
        <q-tab-panel name="configuracao" class="q-pa-none">
          <SbInfoCallout titulo="O GTIN entra INATIVO na GS1" icon="warning" variant="atencao">
            Todo código emitido aqui nasce <strong>INATIVO</strong> no Cadastro Nacional de Produtos. Enquanto não
            for ativado no portal da GS1 com <strong>foto e peso</strong>, a NF-e que usar esse GTIN pode ser
            rejeitada pela SEFAZ.
          </SbInfoCallout>

          <SbEmptyState v-if="carregando && !contas.length" variant="loading" title="Carregando contas…" />
          <SbEmptyState v-else-if="erro" variant="error" title="Não foi possível carregar as contas" :message="erro" />
          <SbEmptyState v-else-if="!contas.length" title="Nenhuma conta Tiny conectada"
                        message="A emissão de GTIN parte dos produtos do Tiny. Conecte o Tiny em Minhas Contas para configurar a GS1." />
          <Gs1ContaConfig v-for="c in contas" :key="c.tiny_id" :conta="c" :read-only="readOnly"
                          @salva="substituir" @ver-emissoes="verEmissoes" />
        </q-tab-panel>

        <q-tab-panel name="emissoes" class="q-pa-none">
          <Gs1Emissoes v-model:tiny-id="filtroTinyId" v-model:status="filtroStatus" :contas="contas"
                       :read-only="readOnly" @mudou="carregarContas" />
        </q-tab-panel>
      </q-tab-panels>
    </div>
  </q-page>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import SbEmptyState from 'src/components/common/SbEmptyState.vue'
import SbInfoCallout from 'src/components/common/SbInfoCallout.vue'
import SbPageHeader from 'src/components/common/SbPageHeader.vue'
import Gs1ContaConfig from 'src/components/gs1/Gs1ContaConfig.vue'
import Gs1Emissoes from 'src/components/gs1/Gs1Emissoes.vue'
import Gs1Service from 'src/services/Gs1Service'
import { useStore } from 'src/stores/store'
import { mensagemDeErro } from 'src/utils/erros'

const route = useRoute()
const router = useRouter()
const store = useStore()
const readOnly = computed(() => store.isReadOnly)

// A aba fica na URL (`/ean-gs1/emissoes`), como no Financeiro: F5 e link voltam na mesma aba.
const ABAS = ['configuracao', 'emissoes']
const aba = computed({
  get: () => (ABAS.includes(route.params.aba) ? route.params.aba : 'configuracao'),
  set: (v) => router.replace({ name: 'ean-gs1', params: { aba: v } }),
})

const contas = ref([])
const carregando = ref(false)
const erro = ref('')
const filtroTinyId = ref(null)
const filtroStatus = ref([])

// Pendências que pedem ação (incerto + bloqueado + erro no Tiny) somadas em todos os CNPJs.
const pendentes = computed(() => contas.value.reduce(
  (soma, c) => soma + (c.contagem?.incerto || 0) + (c.contagem?.bloqueado || 0) + (c.contagem?.erro_tiny || 0), 0))
const rotuloEmissoes = computed(() => (pendentes.value ? `Emissões (${pendentes.value} pendentes)` : 'Emissões'))

async function carregarContas() {
  carregando.value = true
  erro.value = ''
  try {
    const { data } = await Gs1Service.listarContas()
    contas.value = data
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Tente de novo em instantes.')
  } finally {
    carregando.value = false
  }
}

function substituir(nova) {
  contas.value = contas.value.map((c) => (c.tiny_id === nova.tiny_id ? nova : c))
}

function verEmissoes({ tinyId, status }) {
  filtroTinyId.value = tinyId
  filtroStatus.value = status
  aba.value = 'emissoes'
}

onMounted(carregarContas)
</script>

<style scoped>
.gs1-pagina { max-width: 1200px; margin: 0 auto; }
</style>
