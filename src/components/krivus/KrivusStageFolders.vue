<template>
  <section class="folders" aria-label="Documentos por etapa">
    <div class="heading">
      <h2>Acervo de {{ client.nome }}</h2>
      <div class="links">
        <button :aria-pressed="selected === 'all'" @click="$emit('select','all')">
          Todos <b>{{ documents.length }}</b>
        </button>
        <button v-if="unassigned || selected === ''" :aria-pressed="selected === ''" @click="$emit('select','')">
          <q-icon name="label_outline" /> A classificar <b>{{ unassigned }}</b>
        </button>
      </div>
    </div>
    <div class="grid">
      <button v-for="stage in folders" :key="stage.value" :class="stage.value"
        :aria-pressed="selected === stage.value" @click="$emit('select', stage.value)">
        <span class="top">
          <span class="folder" aria-hidden="true"><i></i></span>
          <span v-if="client.fase === stage.value" class="here"><q-icon name="flag" /> Atual</span>
        </span>
        <strong>{{ stage.label }}</strong>
        <span class="stats">{{ stage.live }} em uso<template v-if="stage.archived"> · {{ stage.archived }} {{ stage.archived === 1 ? 'arquivado' : 'arquivados' }}</template></span>
      </button>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { phaseOptions } from './journey'

const props = defineProps({ client: Object, documents: Array, selected: String })
defineEmits(['select'])
const unassigned = computed(() => props.documents.filter(d => !d.fase).length)
const folders = computed(() => phaseOptions.map(stage => {
  const items = props.documents.filter(d => d.fase === stage.value)
  const archived = items.filter(d => d.arquivado).length
  return { ...stage, archived, live: items.length - archived }
}))
</script>

<style scoped>
.folders { margin-bottom: 18px; }
.heading,.links,.top,.here { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
.heading,.top { justify-content:space-between; }
.heading { margin-bottom:12px; }
h2 { font-size:22px; font-weight:780; line-height:1.3; margin:0; letter-spacing:-.035em; }
button { cursor:pointer; background:none; color:inherit; font:inherit; border:0; }
.links button { font-weight:700; padding:8px 11px; border-radius:10px; color:var(--kr-muted); min-height:40px; }
.links button:hover,.links button[aria-pressed=true] { background:#f9e4ed; color:#921e4d; }
.links b { margin-left:3px; }
.grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:14px; }
.grid button { text-align:left; min-width:0; padding:18px; border-radius:17px; border:1px solid var(--kr-line); background:white; }
.apresentacao { --tone:#377bbc; --wash:#ecf5ff; }
.proposta { --tone:#b63e70; --wash:#fff1f6; }
.contrato { --tone:#b3741b; --wash:#fff6e6; }
.acompanhamento { --tone:#0a806f; --wash:#e7f8f4; }
.grid button:hover,.grid button[aria-pressed=true] { background:var(--wash); border-color:var(--tone); }
.grid button[aria-pressed=true] { box-shadow:inset 0 0 0 1px var(--tone); }
.top { margin:4px 0 12px; }
.here { font-size:12px; font-weight:750; gap:4px; color:var(--kr-green); }
.folder { position:relative; isolation:isolate; display:block; width:42px; height:29px; border-radius:4px; background:var(--tone); }
.folder::before,.folder::after,.folder i { content:''; position:absolute; border-radius:4px; }
.folder::before { top:-5px; width:48%; height:10px; background:var(--tone); }
.folder i { inset:3px 4px 1px; background:#fff; box-shadow:0 -2px #ffffff80; }
.folder::after { inset:7px -1px 0 0; background:linear-gradient(#ffffff38,transparent),var(--tone); transform-origin:bottom; transform:skewX(-5deg); }
button:hover .folder i,button[aria-pressed=true] .folder i { transform:translateY(-5px) rotate(-4deg); }
button:hover .folder::after,button[aria-pressed=true] .folder::after { transform:skewX(-10deg) scaleY(.86); }
strong { display:block; font-size:clamp(15px,1.25vw,19px); letter-spacing:-.035em; }
.stats { color:var(--kr-muted); font-size:13px; display:block; margin-top:3px; }
@media(max-width:830px) { .grid { grid-template-columns:repeat(2,minmax(0,1fr)); gap:9px; } }
@media(max-width:530px) {
  .grid button { padding:12px 10px; }
  .top { margin:4px 0 8px; gap:3px; }
  .folder { width:31px; height:22px; }
  .stats { font-size:12px; }
  strong { font-size:clamp(12px,3.8vw,16px); }
  .links button { font-size:13px; }
}
@media(prefers-reduced-motion:no-preference) {
  button,.folder i,.folder::after { transition:transform .22s,background-color .2s,border-color .2s; }
}
</style>
