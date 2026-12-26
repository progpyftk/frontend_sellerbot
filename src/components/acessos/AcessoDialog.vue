<template>
  <q-dialog v-model="visivel" persistent :maximized="$q.screen.lt.sm" :aria-label="titulo">
    <q-card class="acesso-dialog">
      <q-form @submit="salvar">
        <header>
          <div><small v-if="cliente">{{ cliente.nome }}</small><h2>{{ titulo }}</h2></div>
          <q-btn flat round icon="close" aria-label="Fechar" :disable="salvando" v-close-popup />
        </header>
        <div class="corpo">
          <div v-if="!login" class="campos">
            <q-input v-model="form.username" outlined label="Usuário" maxlength="150" autocomplete="off" lazy-rules hide-bottom-space
              hint="Letras minúsculas, números, hífen e _" :rules="[v => /^[a-z0-9_-]+$/.test(v || '') || 'Use só letras minúsculas, números, hífen ou _.']" />
            <q-input v-model="form.email" outlined type="email" label="E-mail" maxlength="254" autocomplete="off" lazy-rules hide-bottom-space
              :rules="[v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v || '') || 'Informe um e-mail válido.']" />
          </div>

          <section v-if="tipo === 'cliente' && !login" aria-label="Cliente">
            <h3>De qual cliente é este login?</h3>
            <q-select v-model="form.cliente" outlined label="Cliente" :options="semLogin" emit-value map-options />
            <q-input v-if="form.cliente === NOVO" v-model="form.clienteNome" outlined class="q-mt-sm" label="Nome do novo cliente" maxlength="120"
              lazy-rules :rules="[v => !!(v || '').trim() || 'Informe o nome do cliente.']" />
          </section>

          <section v-if="tipo === 'equipe'" aria-label="Clientes que ele vê">
            <h3>Clientes que ele vê</h3>
            <p>Só aparecem para ele os clientes marcados.</p>
            <div class="caixas">
              <q-checkbox v-for="item in comLogin" :key="item.id" v-model="form.clientes" :val="item.id" color="primary" :label="item.nome" />
            </div>
          </section>

          <section v-if="tipo === 'extra'" aria-label="Contas que ele vê">
            <h3>Contas que ele vê</h3>
            <div class="caixas">
              <q-checkbox v-model="form.todas" color="primary" label="Todas as contas, inclusive as que forem ligadas depois" />
              <template v-if="!form.todas">
                <q-checkbox v-for="conta in cliente.contas" :key="chave(conta)" v-model="form.contas" :val="chave(conta)" color="primary"
                  :label="`${conta.nome} · ${CANAIS[conta.canal]}`" />
                <p v-if="!cliente.contas.length">Este cliente ainda não tem conta de marketplace ligada.</p>
              </template>
            </div>
          </section>

          <section aria-label="O que ele enxerga">
            <h3>O que {{ tipo === 'cliente' ? 'o cliente' : 'ele' }} enxerga</h3>
            <p>Marque as áreas liberadas. O servidor recusa o que ficar desmarcado, mesmo por link direto.</p>
            <div v-for="area in areas" :key="area.id" class="area">
              <q-checkbox :model-value="nivel(area.id) !== 'oculto'" color="primary" :disable="limite[area.id] === 'oculto'"
                :aria-label="area.nome" @update:model-value="marcar(area.id, $event)" />
              <div><strong>{{ area.nome }}</strong><small>{{ motivo(area) || area.ajuda }}</small></div>
              <q-btn-toggle v-if="nivel(area.id) !== 'oculto'" :model-value="nivel(area.id)" no-caps unelevated spread color="grey-2" text-color="grey-9"
                toggle-color="primary" :aria-label="'Permissão em ' + area.nome" :options="niveis(area.id)" @update:model-value="form.areas[area.id] = $event" />
            </div>
          </section>
          <p v-if="erro" class="text-negative" role="alert">{{ erro }}</p>
        </div>
        <q-card-actions align="right">
          <q-btn flat no-caps label="Cancelar" :disable="salvando" v-close-popup />
          <q-btn unelevated no-caps color="primary" type="submit" :label="login ? 'Salvar' : 'Criar usuário'" :loading="salvando" />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useQuasar } from 'quasar'
import AcessosService from 'src/services/AcessosService'
import { apiError } from 'src/components/krivus/journey'
import { limiteDoExtra, menorNivel } from 'src/utils/acessosExtra'
import { CANAIS } from './canais'

const props = defineProps({ areas: { type: Array, required: true }, clientes: { type: Array, required: true } })
const emit = defineEmits(['salvo'])
const $q = useQuasar()
const NOVO = 'novo'
const visivel = ref(false)
const tipo = ref('equipe')
const login = ref(null)
const cliente = ref(null)
const form = ref({ areas: {}, contas: [], clientes: [] })
const salvando = ref(false)
const erro = ref('')

const TITULOS = { equipe: 'Novo usuário da equipe', cliente: 'Novo login de cliente', extra: 'Novo usuário extra' }
const titulo = computed(() => (login.value ? `O que ${login.value.username} enxerga` : TITULOS[tipo.value]))
const chave = conta => `${conta.canal}:${conta.id}`
const comLogin = computed(() => props.clientes.filter(item => item.login))
const semLogin = computed(() => [{ value: NOVO, label: 'Cadastrar novo cliente' },
  ...props.clientes.filter(item => !item.login).map(item => ({ value: item.id, label: item.nome }))])

const semLimite = computed(() => Object.fromEntries(props.areas.map(area => [area.id, 'edicao'])))
const limite = computed(() => (tipo.value === 'extra' ? limiteDoExtra(props.areas, cliente.value.areas, form.value.todas) : semLimite.value))
// O formulário guarda o que foi marcado; a tela e o envio usam o que o limite atual permite.
const nivel = area => menorNivel(form.value.areas[area] || 'oculto', limite.value[area])
const marcar = (area, sim) => { form.value.areas[area] = sim ? 'consulta' : 'oculto' }
const niveis = area => [{ value: 'consulta', label: 'Só consulta' }, { value: 'edicao', label: 'Pode editar', disable: limite.value[area] !== 'edicao' }]
function motivo(area) {
  if (tipo.value !== 'extra' || limite.value[area.id] !== 'oculto') return ''
  if (cliente.value.areas?.[area.id] === 'oculto') return 'O cliente também não tem esta área.'
  return 'Mostra dados da empresa toda: só com todas as contas.'
}

function abrir(novoTipo, dados = {}) {
  tipo.value = novoTipo
  login.value = dados.login || null
  cliente.value = dados.cliente || null
  erro.value = ''
  const padrao = novoTipo === 'cliente' ? semLimite.value : Object.fromEntries(props.areas.map(area => [area.id, area.padrao]))
  const atuais = novoTipo === 'cliente' ? cliente.value?.areas : login.value?.areas
  form.value = {
    username: '', email: '', cliente: NOVO, clienteNome: '',
    areas: { ...(atuais || padrao) },
    clientes: [...(login.value?.clientes || [])],
    todas: login.value ? !!login.value.todas_as_contas : true,
    contas: (login.value?.contas || []).map(chave),
  }
  visivel.value = true
}
defineExpose({ abrir })

function dados() {
  const f = form.value
  const corpo = { areas: Object.fromEntries(props.areas.map(area => [area.id, nivel(area.id)])) }
  if (tipo.value === 'equipe') corpo.clientes = f.clientes
  if (tipo.value === 'extra') {
    corpo.todas_as_contas = f.todas
    corpo.contas = f.todas ? [] : f.contas.map(item => ({ canal: item.split(':')[0], id: Number(item.split(':')[1]) }))
  }
  if (login.value) return corpo
  if (tipo.value === 'extra') corpo.cliente = cliente.value.id
  if (tipo.value === 'cliente') Object.assign(corpo, f.cliente === NOVO ? { cliente_nome: f.clienteNome.trim() } : { cliente: f.cliente })
  return { tipo: tipo.value, username: f.username, email: f.email.trim(), ...corpo }
}

async function salvar() {
  if (salvando.value) return
  salvando.value = true
  erro.value = ''
  try {
    const { data } = login.value ? await AcessosService.mudar(login.value.id, dados()) : await AcessosService.criar(dados())
    visivel.value = false
    emit('salvo', data)
  } catch (e) {
    erro.value = apiError(e, 'Não foi possível salvar. Confira os dados e tente novamente.')
  } finally {
    salvando.value = false
  }
}
</script>

<style scoped>
.acesso-dialog { width: 720px; max-width: 96vw; color: #10283a; overflow-wrap: anywhere; }
header { display: flex; justify-content: space-between; align-items: start; gap: 10px; padding: 18px 22px 10px; }
small, p { color: #526979; font-size: 13px; }
h2 { font-size: 21px; font-weight: 800; line-height: 1.3; margin: 2px 0 0; }
h3 { font-size: 16px; font-weight: 750; line-height: 1.3; margin: 0 0 4px; }
p { margin: 2px 0 0; }
.corpo { display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; padding: 6px 22px 16px; }
.campos { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr)); gap: 14px; align-items: start; }
.caixas { display: grid; }
.caixas .q-checkbox { min-height: 44px; }
.area { display: grid; grid-template-columns: auto minmax(0, 1fr) 230px; gap: 8px; align-items: center; min-height: 64px; padding: 8px 0; border-bottom: 1px solid #e4eaee; }
.area small { display: block; }
.area .q-btn-toggle { border-radius: 9px; overflow: hidden; }
.area :deep(.q-btn) { min-height: 44px; }
@media (max-width: 600px) {
  .corpo, header { padding-inline: 14px; }
  .area { grid-template-columns: auto minmax(0, 1fr); }
  .area .q-btn-toggle { grid-column: 2; }
}
</style>
