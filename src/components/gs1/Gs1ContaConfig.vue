<template>
  <!-- GS1-19: configuração GS1 de um CNPJ (uma conta Tiny). Segredos nunca voltam do backend. -->
  <SbCard class="gs1c">
    <div class="gs1c-head">
      <div>
        <div class="gs1c-cnpj">{{ formatCnpj(conta.cnpj) }}</div>
        <div class="gs1c-sub">
          <template v-if="conta.configurada">
            Última execução: {{ conta.ultima_execucao ? formatDateTime(conta.ultima_execucao) : 'ainda não rodou' }}
            <template v-if="resultado"> · {{ resultado }}</template>
          </template>
          <template v-else>GS1 ainda não configurada para este CNPJ.</template>
        </div>
      </div>
      <div class="gs1c-badges">
        <SbBadge v-if="!conta.configurada" variant="slate">não configurada</SbBadge>
        <SbBadge v-else-if="conta.emissao_automatica" variant="green" icon="autorenew">automático ligado</SbBadge>
        <SbBadge v-else variant="amber">automático desligado</SbBadge>
        <SbBadge v-if="conta.configurada" :variant="conta.ambiente === 'prod' ? 'indigo' : 'sky'">
          {{ conta.ambiente === 'prod' ? 'Produção' : 'Homologação' }}
        </SbBadge>
      </div>
    </div>

    <div v-if="conta.pausado_globalmente" class="gs1c-alerta" role="status">
      A emissão automática está pausada para todas as contas pela equipe do SellerBot. A configuração
      fica salva e volta a valer quando a pausa terminar.
    </div>

    <div v-if="contagem.length" class="gs1c-contagem">
      <button v-for="s in contagem" :key="s.id" type="button" class="gs1c-cont" @click="emit('ver-emissoes', { tinyId: conta.tiny_id, status: [s.id] })">
        <SbBadge :variant="s.variante">{{ s.rotulo }}: {{ s.total }}</SbBadge>
      </button>
    </div>

    <q-form class="gs1c-form" @submit.prevent="salvar">
      <div class="gs1c-grupo">Credencial da API GS1</div>
      <div class="gs1c-grid">
        <q-input v-model="form.client_id" dense outlined label="Client ID *" :readonly="readOnly" />
        <q-input v-model="form.client_secret" dense outlined type="password" autocomplete="new-password"
                 label="Client secret *" :readonly="readOnly"
                 :hint="conta.tem_client_secret ? 'Já guardado — preencha só para trocar' : ''" />
        <q-input v-model="form.username" dense outlined label="Usuário *" autocomplete="off" :readonly="readOnly" />
        <q-input v-model="form.password" dense outlined type="password" autocomplete="new-password"
                 label="Senha *" :readonly="readOnly"
                 :hint="conta.tem_password ? 'Já guardada — preencha só para trocar' : ''" />
        <q-select v-model="form.ambiente" dense outlined emit-value map-options label="Ambiente"
                  :options="AMBIENTES" :readonly="readOnly" />
      </div>

      <div class="gs1c-grupo">Dados do cadastro do produto</div>
      <div class="gs1c-grid">
        <q-input v-model="form.marca" dense outlined label="Marca *" :readonly="readOnly" />
        <q-input v-model="form.cad" dense outlined label="CAD (código da empresa na GS1)" :readonly="readOnly" />
        <q-input v-model="form.uf" dense outlined label="UF de origem" maxlength="2" :readonly="readOnly" />
        <q-input v-model="form.gpc_padrao" dense outlined label="GPC padrão (brick, 8 dígitos)" maxlength="8"
                 hint="Usado quando a família do produto não define a categoria" :readonly="readOnly" />
      </div>

      <div class="gs1c-grupo">Emissão automática diária</div>
      <div class="gs1c-auto">
        <q-toggle v-model="form.emissao_automatica" label="Emitir sozinho os produtos novos sem EAN" :disable="readOnly" />
        <q-input v-model.number="form.limite_diario" dense outlined type="number" min="1" max="200"
                 label="Limite por dia" class="gs1c-limite" :readonly="readOnly" />
      </div>
      <div class="gs1c-nota">
        O GTIN emitido entra <strong>INATIVO</strong> no Cadastro Nacional de Produtos. Até ser ativado com
        foto e peso, a NF-e com esse código pode ser rejeitada.
      </div>

      <div v-if="!readOnly" class="gs1c-acoes">
        <q-btn unelevated no-caps color="primary" type="submit" :loading="salvando"
               :label="conta.configurada ? 'Salvar' : 'Configurar'" />
        <q-btn v-if="conta.configurada" flat no-caps color="primary" icon="play_arrow" label="Rodar agora"
               :loading="rodando" @click="rodar" />
        <span class="gs1c-nota">Ao trocar a credencial, o SellerBot testa o login na GS1 antes de salvar.</span>
      </div>
    </q-form>
  </SbCard>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useQuasar } from 'quasar'
import SbBadge from 'src/components/common/SbBadge.vue'
import SbCard from 'src/components/common/SbCard.vue'
import Gs1Service from 'src/services/Gs1Service'
import { formatCnpj, formatDateTime } from 'src/utils/formato'
import { mensagemDeErro } from 'src/utils/erros'
import { corpoDoPut, formularioDaConta, mensagemErroConta, resumoContagem } from 'src/utils/gs1'

const props = defineProps({
  conta: { type: Object, required: true },
  readOnly: { type: Boolean, default: false },
})
const emit = defineEmits(['salva', 'ver-emissoes'])
const $q = useQuasar()

const AMBIENTES = [
  { label: 'Homologação (teste)', value: 'hml' },
  { label: 'Produção', value: 'prod' },
]

const form = ref(formularioDaConta(props.conta))
watch(() => props.conta, (c) => { form.value = formularioDaConta(c) })
const salvando = ref(false)
const rodando = ref(false)

const contagem = computed(() => resumoContagem(props.conta.contagem))

const resultado = computed(() => {
  const r = props.conta.ultimo_resultado || {}
  if (r.pulado) return r.pulado
  if (!Object.keys(r).length) return ''
  const partes = [`emitidos: ${r.emitidos || 0}`, `bloqueados: ${r.bloqueados || 0}`]
  if (r.incertos) partes.push(`incertos: ${r.incertos}`)
  if (r.erros_tiny) partes.push(`erro no Tiny: ${r.erros_tiny}`)
  if (r.parou_por) partes.push(`parou: ${r.parou_por}`)
  return partes.join(', ')
})

async function salvar() {
  salvando.value = true
  try {
    const { data } = await Gs1Service.salvarConta(props.conta.tiny_id, corpoDoPut(form.value))
    emit('salva', data)
    $q.notify({ type: 'positive', message: 'Configuração GS1 salva.' })
  } catch (e) {
    $q.notify({ type: 'negative', message: mensagemErroConta(e), timeout: 7000 })
  } finally {
    salvando.value = false
  }
}

async function rodar() {
  rodando.value = true
  try {
    await Gs1Service.rodarAgora(props.conta.tiny_id)
    $q.notify({ type: 'positive', message: 'Rotina enfileirada. O resultado aparece na aba Emissões em alguns minutos.' })
  } catch (e) {
    $q.notify({ type: 'negative', message: mensagemDeErro(e, 'Não foi possível enfileirar a rotina agora.') })
  } finally {
    rodando.value = false
  }
}
</script>

<style scoped>
.gs1c { margin-bottom: 16px; }
.gs1c-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
.gs1c-cnpj { font-size: 16px; font-weight: 700; color: #101e2b; }
.gs1c-sub { font-size: 12px; color: #4c6272; margin-top: 2px; }
.gs1c-badges { display: flex; gap: 6px; flex-wrap: wrap; }
.gs1c-alerta { font-size: 12.5px; color: #92400e; background: #fffbeb; border-radius: 6px; padding: 8px 10px; margin-top: 10px; }
.gs1c-contagem { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 10px; }
.gs1c-cont { background: none; border: 0; padding: 0; cursor: pointer; }
.gs1c-form { margin-top: 8px; }
.gs1c-grupo { font-size: 12px; font-weight: 700; color: #4c6272; text-transform: uppercase; letter-spacing: 0.04em; margin: 16px 0 8px; }
.gs1c-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; }
.gs1c-auto { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
.gs1c-limite { width: 140px; }
.gs1c-nota { font-size: 12px; color: #4c6272; margin-top: 6px; }
.gs1c-acoes { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 16px; }
</style>
