<template>
  <button type="button" class="trigger" aria-label="Busca rápida" aria-haspopup="dialog" @click="open">
    <q-icon name="search" size="20px" /><span>Buscar na Krivus</span><kbd>{{ mac ? '⌘' : 'Ctrl' }} K</kbd>
  </button>
  <q-dialog v-model="visible" position="top" aria-label="Busca rápida" @show="field?.focus()">
    <q-card class="palette" @keydown.up.prevent="step(-1)" @keydown.down.prevent="step(1)">
      <div class="input">
        <q-icon name="search" size="24px"/>
        <input v-model="query" ref="field" placeholder="Buscar cliente, projeto ou página"
          aria-label="Buscar cliente, projeto ou página" role="combobox" aria-controls="kr-results"
          aria-autocomplete="list" aria-expanded="true" :aria-activedescendant="items.length ? 'kr-option-'+index : undefined"
          @keydown.enter.prevent="choose(items[index])" />
        <q-btn flat round dense icon="close" aria-label="Fechar busca" v-close-popup />
      </div>
      <div id="kr-results" role="listbox" aria-label="Resultados">
        <button v-for="(item,i) in items" :key="item.path" :id="'kr-option-'+i" role="option"
          :aria-selected="i === index" tabindex="-1" @click="choose(item)" @pointerenter="index=i">
          <q-icon :name="item.icon" size="21px"/>
          <span>{{ item.label }}<small v-if="item.note">{{ item.note }}</small></span>
          <q-icon v-if="i === index" name="keyboard_return" class="q-ml-auto" />
        </button>
        <p v-if="!items.length" role="status">Nenhum resultado. Tente outra palavra.</p>
      </div>
      <footer v-if="$q.screen.gt.xs">↑ ↓ para navegar &nbsp; · &nbsp; Enter para abrir &nbsp; · &nbsp; Esc para fechar</footer>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { computed,ref,watch,nextTick,onMounted,onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { phaseName } from './journey'

const props=defineProps({clients:Array,menu:Array})
const router=useRouter()
const route=useRoute()
const billing=computed(()=>['krivus-billing','krivus-payments'].includes(route.name))
const visible=ref(false)
const query=ref('')
const field=ref(null)
const index=ref(0)
const mac=/Mac|iPhone|iPad/.test(navigator.platform)
const fold=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
const catalog=computed(()=>[
  ...props.clients.map(c=>({label:c.nome,note:[c.situacao_label,phaseName(c.fase),c.projeto].filter(Boolean).join(' · '),icon:'business',path:(billing.value ? '/krivus/cobrancas/' : '/krivus/')+c.slug})),
  ...props.menu.map(m=>({...m,note:m.name==='krivus-billing'?'Pagamentos por cliente':'',path:router.resolve({name:m.name}).path})),
  {label:'Quadro',icon:'view_kanban',path:'/krivus/pipeline'},
  {label:'Indicadores',icon:'insights',path:'/krivus?visao=indicadores'},
].map(item=>({...item, text:fold(item.label+' '+(item.note||''))})))
const items = computed(() => {
  const needle = fold(query.value)
  return catalog.value.filter(item => item.text.includes(needle))
})
watch(items,()=>{index.value=0})
function open(){ query.value='';index.value=0;visible.value=true }
function choose(item){ if(item){visible.value=false;router.push(item.path)} }
async function step(delta){
  const n=items.value.length
  if(!n) return
  index.value=(index.value+delta+n)%n
  await nextTick()
  document.getElementById('kr-option-'+index.value)?.scrollIntoView({block:'nearest'})
}
function shortcut(e){
  if (!(e.ctrlKey||e.metaKey) || e.key.toLowerCase()!=='k' || e.altKey || e.isComposing) return
  if (!visible.value && (document.querySelector('.q-dialog') || e.target.isContentEditable)) return
  e.preventDefault()
  if(visible.value) visible.value=false
  else open()
}
onMounted(()=>window.addEventListener('keydown',shortcut))
onBeforeUnmount(()=>window.removeEventListener('keydown',shortcut))
</script>

<style scoped>
button { cursor:pointer; border:0; font:inherit; color:inherit; }
.trigger { display:flex; align-items:center; gap:9px; background:#f6f8fa; color:#516579; border:1px solid #dee6ec; padding:0 9px 0 13px; height:39px; border-radius:11px; font-weight:600; }
.trigger:hover { border-color:#a41e55; color:#a41e55; }
kbd { font:600 11px Manrope; padding:3px 6px; background:white; color:#516579; border-radius:5px; box-shadow:0 1px 3px #11283c26; margin-left:36px; }
.palette { width:610px; margin:10vh auto 0; color:#10283a; }
.input,#kr-results button { display:flex; align-items:center; gap:14px; }
.input { padding:16px 20px; border-bottom:1px solid #dbe4ea; }
input { outline:none; border:0; flex:1; min-width:0; font-size:16px; }
#kr-results { padding:10px; max-height:55dvh; overflow:auto; }
#kr-results button { background:none; width:100%; text-align:left; padding:13px; border-radius:12px; font-weight:700; overflow-wrap:anywhere; }
#kr-results [aria-selected=true] { background:#faedf4; color:#94204d; }
small { display:block; font-weight:500; margin-top:2px; color:#526979; font-size:12px; }
footer,p { margin:0; padding:14px 24px; font-size:13px; color:#526979; }
footer { background:#f6f8fa; }
@media(max-width:1023px){
  .trigger { background:none; border:0; color:white; height:44px; width:44px; }
  .trigger span,kbd { display:none; }
  .palette { margin:10px auto 0; }
  .input { padding:12px; gap:6px; }
}
</style>
