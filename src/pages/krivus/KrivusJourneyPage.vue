<template>
  <q-page>
    <!-- Desmontar a ficha ao trocar de empresa também descarta modais e respostas atrasadas. -->
    <KrivusJourney :key="$route.params.slug" :slug="$route.params.slug" />
  </q-page>
</template>

<script setup>
import KrivusJourney from 'src/components/krivus/KrivusJourney.vue'
</script>
