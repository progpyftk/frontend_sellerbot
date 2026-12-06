<template>
  <div class="grafico-saldo" :style="{ height: altura }">
    <canvas ref="canvas" role="img" :aria-label="rotulo" />
  </div>
</template>

<script setup>
// Linha do saldo projetado por cenário, com o saldo mínimo da política tracejado (ticket FIN-61).
// Recebe as séries prontas de `seriesDiarias`/`seriesMensais` — o gráfico não calcula nada.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  CategoryScale,
  Chart,
  Filler,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js'

Chart.register(LineController, LineElement, PointElement, CategoryScale, LinearScale, Tooltip, Legend, Filler)

const props = defineProps({
  /** `{ rotulos: [], series: [{ id, rotulo, valores, cor?, tracejado? }], minimo: [] }` — `null` em `valores` é buraco. */
  dados: { type: Object, required: true },
  rotulo: { type: String, default: 'Saldo projetado' },
  altura: { type: String, default: '280px' },
})

// Meta = cor da marca; realizado = cinza-azulado (o que de fato aconteceu); mínimo = vermelho tracejado.
const CORES = { meta: '#a51e55', realizado: '#4c6272' }

const canvas = ref(null)
let grafico = null

const brl = (v) =>
  Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })

function config() {
  const { rotulos = [], series = [], minimo = [] } = props.dados || {}
  return {
    type: 'line',
    data: {
      labels: rotulos,
      datasets: [
        ...series.map((s) => ({
          label: s.rotulo,
          data: s.valores,
          borderColor: s.cor || CORES[s.id] || '#0f766e',
          backgroundColor: s.cor || CORES[s.id] || '#0f766e',
          borderDash: s.tracejado || [],
          spanGaps: false,
          borderWidth: 2,
          pointRadius: 0,
          pointHitRadius: 6,
          tension: 0.2,
        })),
        {
          label: 'Saldo mínimo',
          data: minimo,
          borderColor: '#dc2626',
          borderDash: [6, 4],
          borderWidth: 1.5,
          pointRadius: 0,
          fill: false,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } },
        tooltip: {
          filter: (item) => item.parsed.y !== null,
          callbacks: { label: (ctx) => ` ${ctx.dataset.label}: ${brl(ctx.parsed.y)}` },
        },
      },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: 10 }, color: '#6b7280', maxTicksLimit: 14 } },
        y: {
          grid: { color: '#eef2f5' },
          ticks: {
            font: { size: 10 },
            color: '#6b7280',
            callback: (v) => `${Math.round(v / 1000).toLocaleString('pt-BR')} mil`,
          },
        },
      },
    },
  }
}

function desenhar() {
  if (!canvas.value) return
  grafico?.destroy()
  grafico = new Chart(canvas.value, config())
}

onMounted(desenhar)
watch(() => props.dados, desenhar, { deep: true })
onBeforeUnmount(() => grafico?.destroy())
</script>

<style scoped>
.grafico-saldo {
  position: relative;
  width: 100%;
}
</style>
