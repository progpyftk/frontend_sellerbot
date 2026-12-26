<template>
  <!-- ACS-4 e ACS-8: todos os logins para dev e master; para o cliente, só o usuário extra dele. -->
  <q-page class="q-pa-lg">
    <div class="acessos-pagina">
      <SbPageHeader title="Usuários e acessos" eyebrow="Sistema" icon="manage_accounts"
        :subtitle="gestao ? 'Quem entra no SellerBot e o que cada um enxerga' : 'Você pode ter um usuário além do seu e escolher o que ele enxerga'">
        <template v-if="gestao" #actions>
          <q-btn flat no-caps color="primary" icon="storefront" label="Login de cliente" @click="dialogo.abrir('cliente')" />
          <q-btn unelevated no-caps color="primary" icon="person_add" label="Usuário da equipe" @click="dialogo.abrir('equipe')" />
        </template>
      </SbPageHeader>

      <SbEmptyState v-if="carregando && !dados" variant="loading" title="Carregando os acessos…" />
      <SbEmptyState v-else-if="falhou" variant="error" title="Não foi possível carregar os acessos" message="Confira a conexão e tente de novo.">
        <template #action><q-btn flat no-caps color="primary" label="Tentar de novo" @click="carregar" /></template>
      </SbEmptyState>

      <div v-else-if="dados" class="blocos">
        <SbCard v-if="gestao" title="Equipe">
          <AcessoCard v-for="login in dados.equipe" :key="login.id" :login="login" :papel="PAPEIS[login.tipo]" :linhas="linhasDaEquipe(login)"
            :editavel="login.tipo === 'equipe'" :ocupado="ocupado" @editar="dialogo.abrir('equipe', { login })" @senha="pedirSenha(login)" @ativo="pedirAtivo(login)" />
        </SbCard>

        <SbCard v-for="cliente in dados.clientes" :key="cliente.id" :title="gestao ? cliente.nome : 'Usuário extra'">
          <template v-if="gestao">
            <AcessoCard v-if="cliente.login" :login="cliente.login" papel="Cliente" :linhas="linhasDoCliente(cliente)" editavel :ocupado="ocupado"
              @editar="dialogo.abrir('cliente', { login: cliente.login, cliente })" @senha="pedirSenha(cliente.login)" @ativo="pedirAtivo(cliente.login)" />
            <p v-else>Este cliente ainda não tem login.</p>
          </template>
          <AcessoCard v-for="login in cliente.extras" :key="login.id" :login="login" papel="Usuário extra" :linhas="linhasDoExtra(login, cliente)" editavel
            :ocupado="ocupado" @editar="dialogo.abrir('extra', { login, cliente })" @senha="pedirSenha(login)" @ativo="pedirAtivo(login)" />
          <div v-if="cliente.login && !cliente.extras.some(login => login.ativo)" class="vaga">
            <span>Nenhum usuário extra ativo.</span>
            <q-btn flat no-caps color="primary" icon="person_add" label="Criar usuário extra" @click="dialogo.abrir('extra', { cliente })" />
          </div>
        </SbCard>

        <SbCard v-if="dados.antigos?.length" title="Logins antigos, sem nível definido">
          <p>Entraram antes desta estrutura e não têm limite de áreas. Bloqueie os que ninguém usa.</p>
          <AcessoCard v-for="login in dados.antigos" :key="login.id" :login="login" :ocupado="ocupado" @senha="pedirSenha(login)" @ativo="pedirAtivo(login)" />
        </SbCard>

        <SbCard title="Histórico">
          <p v-if="!dados.historico.length">Nenhuma mudança registrada ainda.</p>
          <ul v-else>
            <li v-for="item in dados.historico" :key="item.id">
              <small>{{ dataHora(item.quando) }} · por {{ item.autor }}</small>
              <strong>{{ item.login }}</strong> {{ item.mudancas.join(' · ') }}
            </li>
          </ul>
        </SbCard>
      </div>

      <AcessoDialog v-if="dados" ref="dialogo" :areas="dados.areas" :clientes="dados.clientes" @salvo="salvo" />

      <q-dialog :model-value="!!credencial" persistent>
        <q-card v-if="credencial" class="senha" role="dialog" aria-label="Dados de acesso">
          <h2>Copie a senha agora</h2>
          <p>Ela não aparece de novo. Se perder, gere outra senha.</p>
          <pre>{{ mensagem }}</pre>
          <q-card-actions align="right">
            <q-btn flat no-caps color="primary" icon="content_copy" label="Copiar" @click="copiar" />
            <q-btn unelevated no-caps color="primary" label="Já guardei" @click="credencial = null" />
          </q-card-actions>
        </q-card>
      </q-dialog>
    </div>
  </q-page>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { copyToClipboard, useQuasar } from 'quasar'
import AcessoCard from 'src/components/acessos/AcessoCard.vue'
import AcessoDialog from 'src/components/acessos/AcessoDialog.vue'
import { CANAIS } from 'src/components/acessos/canais'
import SbCard from 'src/components/common/SbCard.vue'
import SbEmptyState from 'src/components/common/SbEmptyState.vue'
import SbPageHeader from 'src/components/common/SbPageHeader.vue'
import { apiError } from 'src/components/krivus/journey'
import AcessosService from 'src/services/AcessosService'
import { useStore } from 'src/stores/store'

const $q = useQuasar()
const PAPEIS = { dev: 'Dev', master: 'Master', equipe: 'Equipe' }
const gestao = ['dev', 'master'].includes(useStore().currentUser?.nivel)
const dados = ref(null)
const carregando = ref(false)
const falhou = ref(false)
const ocupado = ref('')
const dialogo = ref(null)
const credencial = ref(null)

const dataHora = data => new Date(data).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })
const mensagem = computed(() => `SellerBot: ${window.location.origin}/login\nUsuário: ${credencial.value.username}\nSenha: ${credencial.value.senha}\n\nTroque a senha em Configurações no primeiro acesso.`)

const nomesDasAreas = (areas, nivel) => dados.value.areas.filter(area => areas[area.id] === nivel).map(area => area.nome).join(', ')
const linhasDasAreas = areas => (areas
  ? [['Pode editar', nomesDasAreas(areas, 'edicao') || 'Nenhuma área'], ['Só consulta', nomesDasAreas(areas, 'consulta') || 'Nenhuma área']]
  : [['Áreas', 'Todas, com edição']])
const nomeDaConta = conta => `${conta.nome} (${CANAIS[conta.canal]}${conta.ligada === false ? ', desligada' : ''})`

function linhasDaEquipe(login) {
  if (login.tipo !== 'equipe') return [['Clientes', 'Todos'], ...linhasDasAreas(null)]
  const nomes = dados.value.clientes.filter(cliente => login.clientes.includes(cliente.id)).map(cliente => cliente.nome)
  return [['Clientes', nomes.join(', ') || 'Nenhum cliente marcado'], ...linhasDasAreas(login.areas)]
}
const linhasDoCliente = cliente => [
  ['Contas de venda', cliente.contas.map(nomeDaConta).join(', ') || 'Nenhuma ligada'],
  ['Tiny, CNPJ e GS1', cliente.empresa.map(nomeDaConta).join(', ') || 'Nenhum ligado'],
  ...linhasDasAreas(cliente.areas),
]
function linhasDoExtra(login, cliente) {
  const contas = cliente.contas.filter(conta => login.contas.some(item => item.canal === conta.canal && item.id === conta.id))
  return [['Contas', login.todas_as_contas ? 'Todas do cliente' : contas.map(nomeDaConta).join(', ') || 'Nenhuma conta liberada'], ...linhasDasAreas(login.areas)]
}

async function carregar() {
  carregando.value = true
  falhou.value = false
  try {
    dados.value = (await AcessosService.listar()).data
  } catch {
    falhou.value = true
  } finally {
    carregando.value = false
  }
}
onMounted(carregar)

function salvo(login) {
  if (login.senha) credencial.value = { username: login.username, senha: login.senha }
  else $q.notify({ type: 'positive', message: 'Acesso atualizado.' })
  carregar()
}

async function executar(chave, acao, falha) {
  if (ocupado.value) return
  ocupado.value = chave
  try {
    await acao()
    await carregar()
  } catch (e) {
    $q.notify({ type: 'negative', message: apiError(e, falha) })
  } finally {
    ocupado.value = ''
  }
}
function confirmar(title, message, label, color, acao) {
  $q.dialog({ title, message, ok: { label, color, unelevated: true, noCaps: true }, cancel: { label: 'Cancelar', flat: true, noCaps: true }, focus: 'cancel' }).onOk(acao)
}
function pedirSenha(login) {
  confirmar(`Gerar nova senha para ${login.username}?`, 'A senha atual deixa de funcionar agora. Quem já está dentro pode continuar por até 2 horas.', 'Gerar senha', 'primary',
    () => executar(login.id + 'senha', async () => {
      const { data } = await AcessosService.novaSenha(login.id)
      credencial.value = { username: login.username, senha: data.senha }
    }, 'Não foi possível gerar a senha.'))
}
function pedirAtivo(login) {
  const mudar = () => executar(login.id + 'ativo', () => AcessosService.mudar(login.id, { ativo: !login.ativo }), 'Não foi possível mudar o acesso.')
  if (!login.ativo) return mudar()
  const extra = login.tipo === 'cliente' ? ' O usuário extra deste cliente também para.' : ''
  confirmar(`Bloquear ${login.username}?`, `O login para de funcionar imediatamente.${extra} O que ele enxerga fica guardado para quando você desbloquear.`, 'Bloquear', 'negative', mudar)
}
async function copiar() {
  try {
    await copyToClipboard(mensagem.value)
    $q.notify({ type: 'positive', message: 'Dados copiados.' })
  } catch {
    $q.notify({ type: 'warning', message: 'Selecione o texto e copie manualmente.' })
  }
}
</script>

<style scoped>
.acessos-pagina { max-width: 1200px; margin: 0 auto; }
.blocos { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
p { color: #526979; margin: 0 0 10px; }
.vaga { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; padding-top: 8px; border-top: 1px solid #dce6ec; color: #526979; }
.vaga:first-child { border-top: 0; padding-top: 0; }
.vaga .q-btn { min-height: 44px; }
ul { list-style: none; margin: 0; padding: 0; max-height: 420px; overflow-y: auto; }
li { padding: 10px 0; border-top: 1px solid #dce6ec; overflow-wrap: anywhere; }
li:first-child { border-top: 0; }
li small { display: block; color: #526979; }
.senha { width: 460px; max-width: 94vw; padding: 20px 22px 10px; display: grid; gap: 12px; color: #10283a; }
.senha h2 { font-size: 20px; font-weight: 800; line-height: 1.3; margin: 0; }
pre { margin: 0; padding: 14px; border-radius: 10px; background: #f1f5f8; font-size: 13px; white-space: pre-wrap; user-select: all; }
</style>
