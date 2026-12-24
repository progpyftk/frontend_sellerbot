<template>
  <div class="mark" :class="{ branded: image }" aria-hidden="true">
    <img v-if="image" :src="image" alt="" @error="reset" />
    <template v-else>{{ client.nome.slice(0,2).toUpperCase() }}</template>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue'
import api from 'src/services/KrivusService'

const props = defineProps({ client: { type: Object, required: true } })
const image = ref('')

function reset() {
  if (image.value) URL.revokeObjectURL(image.value)
  image.value = ''
}

watch(() => [props.client.slug, props.client.logo_atualizado_em], async ([slug, updated], _, onCleanup) => {
  if (!updated) return
  let active = true
  onCleanup(() => { active = false; reset() })
  try {
    const { data } = await api.getLogo(slug)
    if (active) image.value = URL.createObjectURL(data)
  } catch {
    // As iniciais mantêm o cliente identificado se o arquivo estiver indisponível.
  }
}, { immediate: true })
</script>

<style scoped>
.mark { background: #d5f3ec; color: #096a5c; display: grid; place-items: center; width: 64px; height: 64px; border-radius: 19px; font-size: 22px; font-weight: 800; flex: none; }
.branded { background: #fff; border: 1px solid var(--kr-line); width: 92px; padding: 8px; }
img { width: 100%; height: 46px; object-fit: contain; }
@media (max-width: 670px) {
  .mark { width: 46px; height: 46px; border-radius: 14px; font-size: 17px; }
  .branded { width: 68px; padding: 4px; }
  img { height: 36px; }
}
</style>
