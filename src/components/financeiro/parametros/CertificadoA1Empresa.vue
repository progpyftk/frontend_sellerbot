<template>
  <!-- DRE-26: certificado A1 do CNPJ — é com ele que o SellerBot busca as notas na SEFAZ (de hora em hora) -->
  <div class="ca1">
    <div class="ca1-head">
      <div class="ca1-titulo">Certificado digital A1 (busca das notas na SEFAZ)</div>
      <SbBadge :variant="VARIANTE[estado?.status] || 'slate'">{{ ROTULO[estado?.status] || 'carregando…' }}</SbBadge>
    </div>
    <div v-if="estado?.tem_certificado" class="ca1-sub">
      {{ estado.titular }} · válido até {{ data(estado.valido_ate) }}
      <template v-if="estado.enviado_por"> · enviado por {{ estado.enviado_por }}</template>
    </div>
    <div v-if="estado?.mensagem" class="ca1-aviso">{{ estado.mensagem }}</div>
    <div v-if="!estado?.tem_certificado" class="ca1-sub">
      Sem o certificado, o SellerBot não consegue buscar as notas deste CNPJ na SEFAZ — elas só entram pelo Tiny ou pela
      importação de XML.
    </div>

    <div v-if="!readOnly" class="ca1-form">
      <q-file v-model="arquivo" dense outlined accept=".pfx,.p12" label="Arquivo .pfx" class="ca1-f-arq" clearable />
      <q-input v-model="senha" dense outlined type="password" label="Senha do certificado" autocomplete="new-password" class="ca1-f-senha" />
      <q-btn unelevated no-caps color="primary" :label="estado?.tem_certificado ? 'Trocar certificado' : 'Enviar certificado'"
             :loading="enviando" :disable="!arquivo" @click="enviar" />
      <q-btn v-if="estado?.tem_certificado" flat no-caps color="negative" label="Remover" @click="remover" />
    </div>
    <div class="ca1-nota">O arquivo e a senha ficam cifrados no banco; a senha nunca é mostrada de volta. Só o dono do CNPJ envia ou remove.</div>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { useQuasar } from 'quasar'
import SbBadge from 'src/components/common/SbBadge.vue'
import FiscalService from 'src/services/FiscalService'

const props = defineProps({
  cnpjId: { type: Number, required: true },
  readOnly: { type: Boolean, default: false },
})
const $q = useQuasar()

const ROTULO = { valido: 'válido', vence_em_breve: 'vence em breve', vencido: 'vencido', ambiente: 'provisório (servidor)', ausente: 'sem certificado' }
const VARIANTE = { valido: 'green', vence_em_breve: 'amber', vencido: 'red', ambiente: 'amber', ausente: 'red' }

const estado = ref(null)
const arquivo = ref(null)
const senha = ref('')
const enviando = ref(false)
const data = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—')

async function carregar() {
  try {
    const { data: d } = await FiscalService.getCertificadoA1(props.cnpjId)
    estado.value = d
  } catch (e) {
    estado.value = { status: 'ausente', mensagem: 'Não foi possível ler a situação do certificado.' }
  }
}

async function enviar() {
  enviando.value = true
  try {
    const { data: d } = await FiscalService.enviarCertificadoA1(props.cnpjId, arquivo.value, senha.value)
    estado.value = d
    arquivo.value = null
    senha.value = ''
    $q.notify({ type: 'positive', message: 'Certificado salvo: a busca na SEFAZ usa ele a partir da próxima hora.' })
  } catch (e) {
    $q.notify({ type: 'negative', message: e?.response?.data?.detail || 'Não foi possível salvar o certificado.' })
  } finally {
    enviando.value = false
  }
}

function remover() {
  $q.dialog({ title: 'Remover certificado', message: 'A busca das notas deste CNPJ na SEFAZ para até um novo ser enviado. Remover?', cancel: true })
    .onOk(async () => {
      try {
        await FiscalService.removerCertificadoA1(props.cnpjId)
        await carregar()
        $q.notify({ type: 'positive', message: 'Certificado removido.' })
      } catch (e) {
        $q.notify({ type: 'negative', message: e?.response?.data?.detail || 'Não foi possível remover.' })
      }
    })
}

onMounted(carregar)
</script>

<style scoped>
.ca1 { border-top: 1px solid #edf2f7; margin-top: 10px; padding-top: 10px; }
.ca1-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.ca1-titulo { font-size: 13px; font-weight: 700; color: #2d3748; }
.ca1-sub { font-size: 12px; color: #4a5568; margin-top: 3px; }
.ca1-aviso { font-size: 11.5px; color: #975a16; background: #fffaf0; border-radius: 6px; padding: 5px 8px; margin-top: 6px; }
.ca1-form { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 8px; }
.ca1-f-arq { flex: 1 1 220px; }
.ca1-f-senha { flex: 1 1 180px; }
.ca1-nota { font-size: 11px; color: #a0aec0; margin-top: 4px; }
</style>
