<template>
  <div class="files">
    <section v-for="group in groups" :key="group.value" class="kr-surface">
      <div class="head">
        <h3>{{ group.label }} <small>{{ group.items.length }}</small></h3>
        <button v-if="journey" @click="$emit('folder', group.value)">Abrir pasta <q-icon name="folder_open" /></button>
        <button v-else-if="group.value" @click="$emit('stage', group.value)">Ver na jornada <q-icon name="arrow_forward" /></button>
      </div>
      <p v-if="!group.items.length" class="empty">Ainda não há documentos em uso nesta etapa.</p>
      <div v-for="doc in group.items" :key="doc.id" class="file" :class="{ selected: featured === doc.id }">
        <button class="file-link" @click="$emit('open',doc)">
          <q-icon :name="doc.url_externa ? 'open_in_new' : doc.tem_arquivo ? 'picture_as_pdf' : 'description'" size="20px" />
          <span>{{ doc.titulo }}
            <small><b :class="{ shared:doc.entrega }"><q-icon :name="doc.entrega ? 'visibility' : 'lock_outline'" />
              {{ doc.entrega ? 'Liberado' : 'Privado' }}</b> · v{{ doc.versao }} · {{ doc.arquivado ? 'Arquivado' : doc.status }}{{ doc.destaque ? ' · Destaque' : '' }}</small>
            <small v-if="doc.documento_origem_titulo">Vinculado a {{ doc.documento_origem_titulo }}</small>
          </span>
        </button>
        <button v-if="!journey && !doc.entrega" class="move" :aria-label="(doc.fase ? 'Mover ' : 'Classificar ') + doc.titulo"
          @click="choose(doc)">
          <q-icon name="drive_file_move" size="19px" /> {{ doc.fase ? 'Mover' : 'Classificar' }}
        </button>
        <button class="manage" :aria-label="'Gerenciar ' + doc.titulo" @click="$emit('manage',doc)">
          <q-icon name="more_horiz" size="22px" /><q-tooltip>Gerenciar documento</q-tooltip>
        </button>
      </div>
    </section>
    <q-dialog v-model="dialog" :persistent="saving" aria-labelledby="move-title">
      <q-card class="move-card q-pa-lg">
        <h2 class="text-h6 q-ma-none" id="move-title">{{ moving?.fase ? 'Mover documento' : 'Classificar documento' }}</h2>
        <p class="q-mt-md">{{ client.nome }} · {{ phaseName(moving?.fase) }}</p>
        <b>{{ moving?.titulo }} · v{{ moving?.versao }}</b>
        <q-select v-model="target" label="Etapa de destino" class="q-my-md" autofocus outlined emit-value map-options
          :options="phaseOptions.filter(s => s.value !== moving?.fase)" :disable="saving" />
        <p>Somente esta versão mudará de pasta. A etapa atual do cliente e as entregas liberadas permanecem iguais.</p>
        <p v-if="moving?.destaque && replacing">Este destaque substituirá “{{ replacing.titulo }}” na etapa de destino.</p>
        <p v-if="error" role="alert" class="text-negative">{{ error }}</p>
        <q-card-actions align="right">
          <q-btn flat no-caps label="Cancelar" v-close-popup :disable="saving" />
          <q-btn unelevated no-caps color="primary" label="Salvar etapa" :disable="!target" :loading="saving" @click="move" />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useQuasar } from 'quasar'
import api from 'src/services/KrivusService'
import { phaseOptions, phaseName, apiError } from './journey'

const props = defineProps({ groups: Array, documents: Array, client: Object, journey: Boolean, featured: Number })
const emit = defineEmits(['folder', 'stage', 'open', 'manage', 'moved'])
const $q = useQuasar()
const moving = ref(null)
const target = ref(null)
const dialog = ref(false)
const saving = ref(false)
const error = ref('')
const replacing = computed(() => props.documents.find(d => d.fase === target.value && d.destaque))

function choose(doc) {
  moving.value = doc
  target.value = null
  error.value = ''
  dialog.value = true
}

async function move() {
  if (saving.value || !target.value || !moving.value) return
  saving.value = true
  error.value = ''
  try {
    const { data } = await api.updateDocument(props.client.slug, moving.value.id, { fase: target.value })
    dialog.value = false
    emit('moved', data)
    $q.notify({ type: 'positive', message: 'Documento salvo em ' + phaseName(data.fase) + '.' })
  } catch (e) {
    error.value = apiError(e,'Não foi possível salvar a etapa. Tente novamente.')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.files { min-width:0; }
section { overflow:hidden; margin-bottom:16px; }
.head,.file,.file-link { display:flex; align-items:center; gap:12px; min-width:0; }
.head,.file,.empty { padding:10px 20px; }
.head { justify-content:space-between; flex-wrap:wrap; }
h3 { font-size:18px; margin:0; font-weight:750; letter-spacing:-.035em; line-height:1.3; }
h3 small { display:inline; font-size:14px; margin-left:5px; }
button { font:inherit; color:inherit; border:0; background:none; cursor:pointer; padding:0; min-height:44px; font-weight:700; }
button:hover,.head button,.move { color:var(--kr-wine); }
.head button,.move { font-size:13px; }
.file { border-top:1px solid #e9edef; }
.file:hover,.file:focus-within { background:#f8fafc; }
.selected { box-shadow:inset 3px 0 var(--kr-wine); background:#fffbfd; }
.file-link { flex:1; text-align:left; overflow-wrap:anywhere; }
.file-link > i { color:#476679; background:#f0f4f6; width:36px; height:38px; border-radius:9px; flex:none; }
.file-link:hover > i { color:var(--kr-wine); background:#fae5ef; }
small { display:block; font-size:12px; color:var(--kr-muted); margin-top:4px; font-weight:500; }
.shared { color:var(--kr-green); }
.manage { width:44px; border-radius:10px; color:var(--kr-muted); }
.manage:hover { background:#fae5ef; }
.move-card { width:min(460px,95vw); overflow-wrap:anywhere; }
.empty { color:var(--kr-muted); }
@media(max-width:570px) {
  .file,.head { gap:6px; padding:10px 12px; }
  .file-link > i { display:none; }
  .move { font-size:12px; }
  .move i { display:none; }
  h3 { font-size:16px; }
}
</style>
