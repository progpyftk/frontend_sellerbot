<template>
  <section aria-label="Prévia do agente" class="ensaio">
    <h3><q-icon name="science" /> Testar configuração</h3>
    <p>Prévia local com exemplos fixos, mesmo antes de salvar.</p>
    <div class="selecao">
      <button v-for="rede in ['whatsapp', 'instagram']" :key="rede" type="button"
        :aria-pressed="canal === rede" @click="canal = rede">
        <q-icon :name="'mdi-' + rede" /> {{ canais[rede] }}
      </button>
    </div>
    <label>Exemplo de conversa
      <select v-model="caso">
        <option value="inicio">Primeiro contato</option>
        <option value="midia">Foto ou áudio</option>
        <option value="humano">Pedido de atendimento humano</option>
      </select>
    </label>
    <div class="dialogo" aria-live="polite">
      <div>{{ cenarios[caso] }}</div>
      <div v-if="resultado.mensagem" class="resposta"><strong>{{ perfil.nome || 'Assistente' }} · Rascunho</strong>{{ resultado.mensagem }}</div>
      <p v-if="resultado.motivo">{{ resultado.motivo }}</p>
    </div>
    <p><q-icon name="lock_outline" /> Revisão humana obrigatória. Sem envio automático, transcrição ou leitura de imagens.</p>
    <p>O conhecimento, as regras e os critérios de encaminhamento ficam salvos para a futura integração com a IA.</p>
  </section>
</template>
<script setup>
import { computed, ref } from 'vue'
import { canais, cenarios, previaAgente } from './previaAgente'
const props = defineProps({ perfil: { type: Object, required: true } })
const canal = ref('whatsapp')
const caso = ref('inicio')
const resultado = computed(() => previaAgente(props.perfil, canal.value, caso.value))
</script>
<style scoped>
.ensaio { min-width: 0; background: #f5f8fb; border: 1px solid #d6e2ed; padding: 18px; border-radius: 15px; }
h3 { font: inherit; font-size: 16px; font-weight: 800; margin: 0; }
h3 i { color: #971749; font-size: 20px; }
p { font-size: 13px; line-height: 1.5; color: #48637b; margin: 9px 0; }
.selecao { display: flex; padding: 4px; background: #e4ecf4; border-radius: 12px; margin: 16px 0; flex-wrap: wrap; }
button { flex: 1; padding: 9px 4px; border-radius: 9px; font: inherit; font-size: 13px; font-weight: 700; color: #3d5670; background: transparent; border: 0; cursor: pointer; }
button[aria-pressed=true] { background: white; color: #971749; box-shadow: 0 1px 5px #1a38551e; }
label { font-size: 13px; font-weight: 700; }
select { display: block; width: 100%; font: inherit; font-weight: 500; border: 1px solid #b6c7d8; background: white; border-radius: 9px; padding: 10px; margin: 6px 0; }
.dialogo { padding: 14px; background: radial-gradient(#c0d3e588 .8px, transparent 1px) 0 0/15px 15px, #e9f0f6; border-radius: 12px; margin: 14px 0; }
.dialogo div { max-width: 90%; border-radius: 2px 12px 12px; background: white; width: fit-content; padding: 10px 12px; overflow-wrap: anywhere; font-size: 14px; white-space: pre-wrap; }
.dialogo .resposta { background: #d3e7f9; margin: 14px 0 0 auto; border-radius: 12px 2px 12px 12px; }
strong { display: block; font-size: 11px; margin-bottom: 4px; }
@media (max-width: 480px) { .ensaio { padding: 12px; } }
</style>
