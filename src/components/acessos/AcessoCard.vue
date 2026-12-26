<template>
  <article class="acesso" :class="{ bloqueado: !login.ativo }">
    <div class="topo">
      <div class="quem">
        <strong>{{ login.username }}</strong>
        <SbBadge :variant="login.ativo ? 'green' : 'red'">{{ login.ativo ? 'Ativo' : 'Bloqueado' }}</SbBadge>
        <SbBadge v-if="papel" variant="indigo">{{ papel }}</SbBadge>
        <SbBadge v-if="login.voce" variant="slate">Você</SbBadge>
        <small>{{ login.email || 'Sem e-mail' }} · {{ login.ultimo_acesso ? 'Último login em ' + displayDate(login.ultimo_acesso) : 'Ainda não entrou' }}</small>
      </div>
      <div v-if="!login.voce" class="acoes">
        <q-btn v-if="editavel" flat no-caps color="primary" icon="tune" label="O que enxerga" @click="$emit('editar')" />
        <q-btn flat no-caps icon="key" label="Nova senha" :loading="ocupado === login.id + 'senha'" @click="$emit('senha')" />
        <q-btn flat no-caps :icon="login.ativo ? 'block' : 'lock_open'" :color="login.ativo ? 'negative' : 'positive'"
          :label="login.ativo ? 'Bloquear' : 'Desbloquear'" :loading="ocupado === login.id + 'ativo'" @click="$emit('ativo')" />
      </div>
    </div>
    <dl v-if="linhas.length">
      <div v-for="[rotulo, valor] in linhas" :key="rotulo"><dt>{{ rotulo }}</dt><dd>{{ valor }}</dd></div>
    </dl>
  </article>
</template>

<script setup>
import SbBadge from 'src/components/common/SbBadge.vue'
import { displayDate } from 'src/components/krivus/journey'

defineProps({
  login: { type: Object, required: true },
  papel: { type: String, default: '' },
  linhas: { type: Array, default: () => [] },
  editavel: { type: Boolean, default: false },
  ocupado: { type: String, default: '' },
})
defineEmits(['editar', 'senha', 'ativo'])
</script>

<style scoped>
.acesso { padding: 14px 0; border-top: 1px solid #dce6ec; overflow-wrap: anywhere; }
.acesso:first-child { border-top: 0; padding-top: 0; }
.topo { display: flex; align-items: center; justify-content: space-between; gap: 10px 14px; flex-wrap: wrap; }
.quem { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; }
.quem strong { font-size: 16px; }
.quem small { flex-basis: 100%; color: #526979; font-size: 13px; }
.acoes { display: flex; flex-wrap: wrap; gap: 4px; }
.acoes .q-btn { min-height: 44px; }
dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr)); gap: 12px 16px; margin: 10px 0 0; }
dt { color: #526979; font-size: 12px; }
dd { margin: 2px 0 0; font-size: 14px; }
.bloqueado dl { opacity: .65; }
</style>
