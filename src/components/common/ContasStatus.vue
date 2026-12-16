<template>
  <button v-if="estado" type="button" :class="['cs-chip', `cs-chip--${estado.tom}`]" @click="aberto = true">
    <q-icon :name="ICONES[estado.tom]" size="16px" />
    <span>{{ estado.texto }}</span>
  </button>

  <q-dialog v-model="aberto">
    <q-card class="cs-card">
      <q-card-section class="row items-center no-wrap">
        <div class="col">
          <div class="cs-titulo">Status das contas</div>
          <div class="cs-sub">Conferência automática todo dia às 7h</div>
        </div>
        <q-btn v-close-popup flat round dense icon="close" aria-label="Fechar" />
      </q-card-section>
      <q-separator />

      <q-card-section class="cs-lista">
        <div v-if="erro" class="cs-vazio">Não foi possível carregar o status das contas.</div>
        <div v-else-if="!contas.length" class="cs-vazio">Nenhuma conta conferida ainda.</div>
        <section v-for="c in contas" :key="`${c.marketplace}-${c.conta_id}`" class="cs-conta">
          <header class="row items-center">
            <strong class="col">{{ nomeConta(c.conta) }} <span class="cs-sub">{{ c.marketplace }}</span></strong>
            <span :class="['cs-selo', pendencias(c).length ? 'cs-selo--alerta' : 'cs-selo--ok']">
              {{ pendencias(c).length ? `${pendencias(c).length} pendente(s)` : 'Em ordem' }}
            </span>
          </header>
          <div class="cs-sub">
            Conferida em {{ quando(c.conferido_em) }}<span v-if="atrasada(c)"> · atrasada</span>
          </div>

          <ul v-if="pendencias(c).length" class="cs-itens cs-itens--alerta">
            <li v-for="(a, i) in pendencias(c)" :key="i"><b>{{ a.item }}:</b> {{ a.detalhe }}</li>
          </ul>
          <ul v-if="c.correcoes.length" class="cs-itens cs-itens--ok">
            <li v-for="(a, i) in c.correcoes" :key="i"><b>Corrigido · {{ a.item }}:</b> {{ a.detalhe }}</li>
          </ul>
          <ul v-if="avisos(c).length" class="cs-itens">
            <li v-for="(a, i) in avisos(c)" :key="i"><b>{{ a.item }}:</b> {{ a.detalhe }}</li>
          </ul>

          <details v-if="sugestoes(c).length">
            <summary>Sugestões ({{ sugestoes(c).length }})</summary>
            <ul class="cs-itens">
              <li v-for="(a, i) in sugestoes(c)" :key="i"><b>{{ a.item }}:</b> {{ a.detalhe }}</li>
            </ul>
          </details>
          <details>
            <summary>Configuração atual</summary>
            <dl class="cs-config">
              <template v-for="(valor, item) in c.itens" :key="item"><dt>{{ item }}</dt><dd>{{ valor }}</dd></template>
            </dl>
          </details>
        </section>
      </q-card-section>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import CoreService from 'src/services/CoreService'
import { atrasada, avisos, pendencias, resumo, sugestoes } from 'src/utils/contaStatus'
import { nomeConta } from 'src/utils/nomeConta'

const ICONES = { alerta: 'warning', ok: 'check_circle', neutro: 'help_outline' }

const contas = ref([])
const carregado = ref(false)
const erro = ref(false)
const aberto = ref(false)

const estado = computed(() => {
  if (erro.value) return { tom: 'neutro', texto: 'Contas: status indisponível' }
  return carregado.value ? resumo(contas.value) : null
})

const quando = (iso) =>
  new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })

onMounted(async () => {
  try {
    const { data } = await CoreService.getContasStatus()
    contas.value = [...data.contas].sort((a, b) => pendencias(b).length - pendencias(a).length)
  } catch {
    erro.value = true
  } finally {
    carregado.value = true
  }
})
</script>

<style lang="scss" scoped>
.cs-chip {
  display: inline-flex; align-items: center; gap: 6px; margin-right: 8px; padding: 5px 10px;
  border: 1px solid #dfe9ef; border-radius: 8px; background: #fff; font-size: 12px; font-weight: 600; cursor: pointer;
}
.cs-chip--alerta { color: #b42318; border-color: #f3b8b1; background: #fef3f2; }
.cs-chip--ok { color: #027a48; }
.cs-chip--neutro { color: #4c6272; }
.cs-card { width: 620px; max-width: 94vw; border-radius: 12px; }
.cs-titulo { font-size: 16px; font-weight: 700; color: #1a1f36; }
.cs-sub { font-size: 12px; font-weight: 400; color: #4c6272; }
.cs-lista { max-height: 70vh; overflow-y: auto; }
.cs-vazio { padding: 24px 0; text-align: center; color: #4c6272; }
.cs-conta { padding: 12px 0; font-size: 13px; overflow-wrap: anywhere; }
.cs-conta + .cs-conta { border-top: 1px solid #dfe9ef; }
.cs-selo { font-size: 12px; font-weight: 600; }
.cs-selo--alerta { color: #b42318; }
.cs-selo--ok { color: #027a48; }
.cs-itens { margin: 8px 0; padding-left: 18px; }
.cs-itens--alerta { color: #b42318; }
.cs-itens--ok { color: #027a48; }
summary { display: list-item; list-style: disclosure-closed inside; cursor: pointer; padding: 4px 0; color: #4c6272; }
details[open] > summary { list-style-type: disclosure-open; }
.cs-config { display: grid; grid-template-columns: minmax(110px, 2fr) 3fr; gap: 4px 12px; margin: 6px 0; }
.cs-config dt { color: #4c6272; }
.cs-config dd { margin: 0; }
@media (max-width: 480px) { .cs-chip { padding: 5px 8px; font-size: 11px; } }
</style>
