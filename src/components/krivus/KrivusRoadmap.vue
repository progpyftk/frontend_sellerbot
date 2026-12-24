<template>
  <div class="road" :class="{ compact: client, portfolio: !client }" :aria-label="client ? 'Etapas da jornada' : 'Filtrar carteira por situação'" role="group"
    @pointermove="light" @pointerleave="dim">
    <svg :viewBox="'0 0 ' + steps.length * 250 + ' 76'" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="kr-stream">
          <stop stop-color="#80c3fa"/><stop offset=".36" stop-color="#ffa0c9"/>
          <stop offset=".62" stop-color="#ffd591"/><stop offset="1" stop-color="#55e8ca"/>
        </linearGradient>
      </defs>
      <path v-for="n in 12" :key="n" :d="curve(n)" stroke="url(#kr-stream)" :opacity=".05 + n / 47" />
      <path class="thread" :d="curve(12)" pathLength="1" stroke="url(#kr-stream)" />
    </svg>
    <button v-for="(step,i) in steps" :key="step.value" :aria-pressed="active === step.value"
      :aria-current="client?.fase === step.value ? 'step' : undefined"
      :style="{ '--accent': tones[i], '--delay': i * 55 + 'ms' }"
      @click="$emit('select', step.value)">
      <span class="name"><q-icon :name="icons[i]" />{{ step.label }}</span>
      <span class="point" aria-hidden="true"></span>
      <span class="stat">
        <template v-if="client">
          <span v-if="client.fase === step.value" class="here">Atual ·</span>
          <span>{{ count(step) }} {{ count(step) === 1 ? 'documento' : 'documentos' }}</span>
        </template>
        <template v-else>
          <b :key="count(step)">{{ count(step) }}</b> {{ count(step) === 1 ? 'cliente' : 'clientes' }}
        </template>
      </span>
    </button>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { phaseOptions, situations } from './journey'

const props = defineProps({ active: String, items: {type:Array,required:true}, client: Object })
defineEmits(['select'])
const steps = computed(() => props.client ? phaseOptions : situations)
const tones = ['#8ecbff','#ffabd0','#ffd599','#73ebcf','#c5d4ef']
const icons = ['co_present','description','draw','insights','inventory_2']
const counts = computed(() => {
  const result = new Map()
  for (const item of props.items) {
    const key = props.client ? item.fase : item.situacao
    if (!item.arquivado) result.set(key, (result.get(key) || 0) + 1)
  }
  return result
})
const count = step => counts.value.get(step.value) || 0

function curve(n) {
  const a = 37 - n * 2.3
  const b = 38 + a
  const t = 38 - a
  return 'M-125 38 C0 ' + b + ' 40 ' + t + ' 125 38 S285 ' + b + ' 375 38 S520 ' + t +
    ' 625 38 S775 ' + b + ' 875 38 S1050 ' + t + ' 1125 38 S1300 ' + b + ' 1375 38'
}
function light(e) {
  if (e.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const node = e.currentTarget
  node.style.setProperty('--spot', (e.clientX - node.getBoundingClientRect().left) + 'px')
}
function dim(e) { e.currentTarget.style.removeProperty('--spot') }
</script>

<style scoped>
.road {
  position:relative; isolation:isolate; display:grid; grid-template-columns:repeat(4, minmax(0,1fr));
  border-radius:20px; overflow:hidden; color:white; margin-bottom:26px;
  background:radial-gradient(ellipse 280px 190px at var(--spot,-500px) 48%,#91dbff1a,transparent),
    radial-gradient(ellipse 52% 132% at 100% 105%, #14676288, transparent),
    radial-gradient(ellipse 48% 150% at 29% -54%,#593c7099,transparent),#112b3f;
  box-shadow:0 9px 18px -13px #0c263b88;
}
.road::before { content:''; inset:0; position:absolute; background-image:radial-gradient(#bbdaef22 .9px,transparent 1px); background-size:12px 12px; mask-image:linear-gradient(transparent,#000,transparent); z-index:-1; }
svg { position:absolute; width:100%; height:72px; top:calc(50% - 36px); z-index:-1; fill:none; }
.thread { stroke-width:1.6; stroke-dasharray:1; animation:trace .95s ease-out; }
button {
  display:grid; position:relative; grid-template-rows:1fr 34px 1fr; align-items:center;
  justify-items:center; min-width:0; height:156px; padding:10px 4px; gap:2px;
  background:transparent; border:none; color:inherit; font:inherit; cursor:pointer;
  transition:background .25s; animation:arrive .4s var(--delay) backwards;
}
.portfolio { grid-template-columns:repeat(5,minmax(0,1fr)); margin-bottom:20px; }
.portfolio .name { font-size:clamp(13px,1.08vw,16px); }
.portfolio button { height:144px; }
.compact button { height:126px; }
.compact .stat { gap:4px; justify-content:center; flex-wrap:wrap; }
button:focus-visible { outline-offset:-4px!important; }
button + button::before { content:''; position:absolute; left:0; top:16%; bottom:16%; width:1px; background:linear-gradient(#ffffff21,transparent,#ffffff21); }
button::after { content:''; position:absolute; inset:auto 20% 0; height:3px; border-radius:4px; background:var(--accent); transform:scaleX(0); transition:transform .3s; }
button[aria-pressed=true]::after { transform:scaleX(1); }
button[aria-pressed=true],button:hover { background:#ffffff0d; }
.name,.stat { display:flex; align-items:center; gap:8px; }
.name { font-weight:700; font-size:clamp(14px,1.15vw,17px); letter-spacing:-.02em; }
.name i { font-size:20px; color:var(--accent); }
.point { box-sizing:content-box; width:9px; height:9px; border-radius:50%; background:var(--accent); border:4px solid #173449; box-shadow:0 0 0 1px var(--accent),0 0 19px var(--accent); transition:transform .32s cubic-bezier(.2,1.6,.4,1); }
button:hover .point,button[aria-pressed=true] .point { transform:scale(1.38); }
.stat { color:#d1e2ed; font-size:13px; font-weight:550; }
.stat b { font-size:29px; color:white; letter-spacing:-.05em; animation:arrive .25s; }
.here { color:var(--accent); font-weight:800; }
@keyframes trace { from { stroke-dashoffset:1; } }
@keyframes arrive { from { opacity:0; transform:translateY(6px); } }
@media(max-width:760px) {
  .road { grid-template-columns:repeat(2,minmax(0,1fr)); margin-bottom:16px; border-radius:15px; }
  svg { display:none; }
  .road button { height:auto; padding:15px 8px; grid-template-rows:auto auto; gap:5px; border-bottom:1px solid #ffffff1a; }
  .stat,.name { font-size:13px; gap:5px; }
  .stat b { font-size:18px; line-height:1.2; }
  .point { display:none; }
  .name i { font-size:16px; }
}
@media(max-width:360px) { .name i { display:none; } }
@media (min-width:761px) and (max-width:1140px) {
  .portfolio .name { gap:4px; }
  .portfolio .name i { font-size:16px; }
}
@media(max-width:760px) {
  .portfolio { grid-template-columns:repeat(2,minmax(0,1fr)); margin-bottom:14px; }
  .portfolio button { display:flex; align-items:center; justify-content:space-between; height:auto; padding:10px 14px; }
  .portfolio button:last-child { grid-column:span 2; }
  .portfolio .stat { font-size:0; gap:0; }
  .portfolio .stat b { font-size:17px; }
  .portfolio button::after { inset:auto 8% 0; }
  .compact button { padding:11px 5px; }
}
@media(max-width:400px) {
  .portfolio button { padding:10px; }
  .portfolio .name { font-size:12px; }
}
</style>
