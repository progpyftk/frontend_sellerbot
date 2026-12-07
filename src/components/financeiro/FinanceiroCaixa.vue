<template>
  <div class="financeiro-caixa">
    <!-- Barra do painel: GMV base (o backend recalcula), cenário em foco e a política. -->
    <div class="row items-end q-col-gutter-sm q-mb-md">
      <div class="col-12 col-sm-auto">
        <q-input
          v-model="gmvDigitado"
          dense
          outlined
          bg-color="white"
          inputmode="decimal"
          label="GMV base do mês (R$)"
          :hint="dicaGmv"
          class="campo-gmv"
          @keydown.enter="carregar"
        >
          <template #append>
            <q-btn flat dense round icon="refresh" aria-label="Recalcular com este GMV" @click="carregar">
              <q-tooltip>Recalcular com este GMV</q-tooltip>
            </q-btn>
          </template>
        </q-input>
      </div>
      <div class="col-12 col-sm-auto">
        <q-btn-toggle
          v-model="cenarioId"
          no-caps
          unelevated
          toggle-color="primary"
          color="white"
          text-color="grey-8"
          :options="opcoesCenario"
        />
      </div>
      <q-space />
      <div class="col-12 col-sm-auto">
        <q-btn
          flat
          no-caps
          color="primary"
          icon="tune"
          label="Política de caixa"
          :disable="!payload"
          @click="abrirPolitica"
        />
      </div>
    </div>

    <SbEmptyState v-if="loading && !payload" variant="loading" title="Projetando o caixa…" />
    <SbEmptyState
      v-else-if="erro && !payload"
      variant="error"
      title="Não foi possível carregar a projeção de caixa"
      :message="erro"
    />
    <template v-else-if="payload">
      <!-- 1. O que importa primeiro: quanto há hoje e quando o caixa fura o mínimo. -->
      <div class="row q-col-gutter-md q-mb-md">
        <div class="col-12 col-sm-6 col-md-3">
          <SbKpiCard
            label="Saldo de hoje"
            :value="formatarMoeda(payload.saldo?.total)"
            :sub="`${formatarMoeda(payload.saldo?.em_transito_mercado_pago)} em trânsito no Mercado Pago`"
            variant="sky"
          />
        </div>
        <div class="col-12 col-sm-6 col-md-3">
          <SbKpiCard
            label="Alerta de estrangulamento"
            :value="alerta.titulo"
            :sub="alerta.texto || `mínimo ${formatarMoeda(payload.politica?.saldo_minimo)} até ${dataBr(payload.ate)}`"
            :variant="alerta.variante"
          />
        </div>
        <div class="col-12 col-sm-6 col-md-3">
          <SbKpiCard
            :label="`Menor saldo de fim de mês · ${rotuloCenario}`"
            :value="formatarMoeda(cenario?.menor_saldo_fim_de_mes?.saldo)"
            :sub="cenario?.menor_saldo_fim_de_mes ? rotuloMes(cenario.menor_saldo_fim_de_mes.mes) : '—'"
            :variant="menorAbaixo ? 'red' : 'slate'"
          />
        </div>
        <div class="col-12 col-sm-6 col-md-3">
          <SbKpiCard
            :label="`Margem do cenário · ${rotuloCenario}`"
            :value="cenario ? `${formatarNumero(cenario.mc)}%` : '—'"
            :sub="`sobre GMV de ${formatarMoeda(cenario?.gmv_base)}/mês`"
            variant="teal"
          />
        </div>
      </div>

      <SbInfoCallout
        v-if="!payload.cenarios?.realizado"
        titulo="Sem cenário realizado"
        icon="info"
        variant="atencao"
        class="q-mb-md"
      >
        Ainda não há mês fechado com venda para medir a margem realizada; a projeção mostra só a meta.
      </SbInfoCallout>

      <!-- 2. Livro caixa (FIN-62): cada entrada e saída dos extratos e para onde foi o dinheiro -->
      <LivroCaixa :hoje="payload.hoje" :saldo-minimo="payload.politica?.saldo_minimo" />

      <!-- 3. Realizado × projetado (FIN-62): os extratos dia a dia emendados na projeção -->
      <CaixaRealizado ref="realizadoRef" :projecao="payload" :cenario-id="cenarioId" />

      <!-- 4. Caixa dia a dia (90 dias) -->
      <SbCard class="q-mb-md" title="Saldo projetado dia a dia" :eyebrow="`próximos ${diario.length} dias`">
        <GraficoSaldo :dados="seriesDia" rotulo="Saldo projetado nos próximos 90 dias, por cenário" />
        <div class="row items-center q-mt-md q-mb-sm">
          <div class="sb-eyebrow">Agenda do caixa · {{ rotuloCenario }}</div>
          <q-space />
          <q-toggle v-model="todosOsDias" dense size="sm" label="Mostrar todos os dias" />
        </div>
        <SbTabela
          exportavel
          :nome-exportacao="`caixa-diario-${cenarioId}`"
          :colunas="COLUNAS_DIA"
          :linhas="linhasDia"
          chave-linha="data"
          rotulo="Projeção diária do caixa"
          altura-maxima="420px"
          :classe-linha="(l) => (abaixoDoMinimo(l.saldo, payload.politica) ? 'linha--abaixo' : '')"
          :vazio="{ titulo: 'Nenhum vencimento nos próximos 90 dias', mensagem: 'Marque “Mostrar todos os dias”.' }"
        >
          <template #celula-data="{ linha }">{{ dataBr(linha.data) }}</template>
          <template v-for="c in MOEDA_DIA" :key="c" #[`celula-${c}`]="{ linha }">
            {{ linha[c] ? formatarMoeda(linha[c]) : '—' }}
          </template>
          <template #celula-saldo="{ linha }">
            <strong>{{ formatarMoeda(linha.saldo) }}</strong>
          </template>
          <template #celula-eventos="{ linha }">
            <span class="text-caption quebra">{{ (linha.eventos || []).join(' · ') || '—' }}</span>
          </template>
        </SbTabela>
      </SbCard>

      <!-- 5. Caixa mês a mês até o fim do horizonte -->
      <SbCard class="q-mb-md" title="Saldo projetado mês a mês" :eyebrow="`até ${rotuloMes(payload.ate?.slice(0, 7))}`">
        <GraficoSaldo :dados="seriesMes" rotulo="Saldo projetado no fim de cada mês, por cenário" />
        <div class="sb-eyebrow q-mt-md q-mb-sm">Sobra, reserva e sócios · {{ rotuloCenario }}</div>
        <SbTabela
          exportavel
          :nome-exportacao="`caixa-mensal-${cenarioId}`"
          :colunas="COLUNAS_MES"
          :linhas="cenario?.mensal || []"
          chave-linha="mes"
          rotulo="Projeção mensal do caixa"
          :classe-linha="(l) => (abaixoDoMinimo(l.saldo_fim, payload.politica) ? 'linha--abaixo' : '')"
        >
          <template #celula-mes="{ linha }">{{ rotuloMes(linha.mes) }}</template>
          <template v-for="c in MOEDA_MES" :key="c" #[`celula-${c}`]="{ linha }">
            {{ formatarMoeda(linha[c]) }}
          </template>
          <template #celula-sobra="{ linha }">
            <span :class="Number(linha.sobra) < 0 ? 'text-negative' : ''">{{ formatarMoeda(linha.sobra) }}</span>
          </template>
          <template #celula-saldo_fim="{ linha }">
            <strong>{{ formatarMoeda(linha.saldo_fim) }}</strong>
          </template>
          <template #celula-divisao="{ linha }">
            <span v-if="Number(linha.socios) > 0" class="text-caption quebra">
              {{ textoDaDivisao(linha.divisao) }}
              <br />fixo {{ formatarMoeda(linha.divisao?.socio_com_fixo) }} · outros
              {{ formatarMoeda(linha.divisao?.cada_outro_socio) }}
            </span>
            <span v-else class="text-caption text-grey-6">sem distribuição</span>
          </template>
          <template #celula-investimentos="{ linha }">
            <span class="text-caption quebra">
              {{ (linha.investimentos || []).map((i) => `${i.nome} (${dataBr(i.compra_em)})`).join(' · ') || '—' }}
            </span>
          </template>
        </SbTabela>
      </SbCard>

      <!-- 6. Margem realizada × meta e resultado × caixa -->
      <SbCard class="q-mb-md" title="Resultado × caixa" eyebrow="últimos meses · margem realizada × meta">
        <p class="text-caption text-grey-7 q-mb-sm">
          O resultado pode sobrar e o caixa cair: a coluna “Diferença” mostra quanto da sobra do resultado não virou
          caixa (antes dos sócios). Caixa operacional vem dos extratos, sem movimentos financeiros nem investimentos.
        </p>
        <SbTabela
          exportavel
          nome-exportacao="resultado-x-caixa"
          :colunas="COLUNAS_MARGEM"
          :linhas="payload.margem || []"
          chave-linha="mes"
          rotulo="Margem realizada contra a meta e resultado contra o caixa, por mês"
        >
          <template #celula-mes="{ linha }">
            {{ rotuloMes(linha.mes) }}
            <SbBadge v-if="!linha.fechado" variant="slate">em curso</SbBadge>
          </template>
          <template #celula-mc_pct="{ linha }">
            {{ linha.mc_pct === null ? '—' : `${formatarNumero(linha.mc_pct)}%` }}
            <SbBadge :variant="situacaoDaMargem(linha).variante">{{ situacaoDaMargem(linha).texto }}</SbBadge>
          </template>
          <template v-for="c in MOEDA_MARGEM" :key="c" #[`celula-${c}`]="{ linha }">
            {{ formatarMoeda(linha[c]) }}
          </template>
          <template #celula-diferenca_resultado_caixa="{ linha }">
            <strong :class="Number(linha.diferenca_resultado_caixa) > 0 ? 'text-negative' : 'text-positive'">
              {{ formatarMoeda(linha.diferenca_resultado_caixa) }}
            </strong>
          </template>
        </SbTabela>
      </SbCard>

      <div class="row q-col-gutter-md">
        <!-- 7. Investimentos planejados (editáveis pelo usuário) -->
        <div class="col-12">
          <SbCard title="Investimentos planejados" eyebrow="comprados quando a reserva cobre o pacote inteiro">
            <div class="row items-center q-mb-sm">
              <span class="text-caption text-grey-7">
                Clique no nome, valor, meses ou ordem para editar. Executado sai da projeção.
              </span>
              <q-space />
              <q-btn
                unelevated
                no-caps
                color="primary"
                icon="add"
                label="Novo investimento"
                :disable="readOnly"
                @click="abrirNovoInvestimento"
              />
            </div>
            <SbTabela
              :colunas="COLUNAS_INV"
              :linhas="investimentos"
              chave-linha="id"
              rotulo="Investimentos planejados"
              :classe-linha="(l) => (l.executado_em ? 'linha--executada' : '')"
              :vazio="{ titulo: 'Nenhum investimento planejado', mensagem: 'Cadastre em “Novo investimento”.' }"
            >
              <template #celula-nome="{ linha }">
                <SbCelulaEditavel
                  :valor="linha.nome"
                  tipo="texto"
                  :editavel="!readOnly"
                  :validar="(v) => (String(v || '').trim() ? true : 'Informe o nome.')"
                  :salvar="(v) => salvarInvestimento(linha, { nome: String(v).trim() })"
                  rotulo="Nome"
                />
              </template>
              <template #celula-valor="{ linha }">
                <SbCelulaEditavel
                  :valor="linha.valor"
                  tipo="moeda"
                  :formatar="formatarMoeda"
                  :editavel="!readOnly"
                  :validar="(v) => (v > 0 ? true : 'Maior que zero.')"
                  :salvar="(v) => salvarInvestimento(linha, { valor: v })"
                  rotulo="Valor"
                />
              </template>
              <template #celula-meses_para_vender="{ linha }">
                <SbCelulaEditavel
                  :valor="linha.meses_para_vender"
                  tipo="numero"
                  :editavel="!readOnly"
                  :validar="(v) => (Number.isInteger(v) && v >= 1 ? true : 'Inteiro a partir de 1.')"
                  :salvar="(v) => salvarInvestimento(linha, { meses_para_vender: v })"
                  rotulo="Meses para vender"
                />
              </template>
              <template #celula-ordem="{ linha }">
                <SbCelulaEditavel
                  :valor="linha.ordem"
                  tipo="numero"
                  :editavel="!readOnly"
                  :validar="(v) => (Number.isInteger(v) && v >= 0 ? true : 'Inteiro a partir de 0.')"
                  :salvar="(v) => salvarInvestimento(linha, { ordem: v })"
                  rotulo="Ordem"
                />
              </template>
              <template #celula-previsao="{ linha }">
                <span v-if="linha.executado_em" class="text-caption">executado em {{ dataBr(linha.executado_em) }}</span>
                <SbBadge v-else-if="previsao[linha.id]?.compra_em" variant="green">
                  {{ dataBr(previsao[linha.id].compra_em) }}
                </SbBadge>
                <SbBadge v-else variant="amber">sem data no horizonte</SbBadge>
              </template>
              <template #celula-acoes="{ linha }">
                <div class="row no-wrap justify-center" data-sem-clique>
                  <q-btn
                    flat
                    dense
                    round
                    :color="linha.executado_em ? 'positive' : 'grey-7'"
                    :icon="linha.executado_em ? 'task_alt' : 'radio_button_unchecked'"
                    :disable="readOnly"
                    :aria-label="linha.executado_em ? `Desmarcar ${linha.nome} como executado` : `Marcar ${linha.nome} como executado`"
                    @click="alternarExecutado(linha)"
                  >
                    <q-tooltip>{{ linha.executado_em ? 'Desmarcar executado' : 'Marcar como executado (hoje)' }}</q-tooltip>
                  </q-btn>
                  <q-btn
                    flat
                    dense
                    round
                    color="grey-7"
                    icon="delete_outline"
                    :disable="readOnly"
                    :aria-label="`Excluir o investimento ${linha.nome}`"
                    @click="pedirRemocao(linha)"
                  >
                    <q-tooltip>Excluir</q-tooltip>
                  </q-btn>
                </div>
              </template>
            </SbTabela>
          </SbCard>
        </div>

        <!-- 8. Vencimento das despesas fixas (editável) e saldo por conta -->
        <div class="col-12 col-md-7">
          <SbCard title="Vencimento das despesas fixas" eyebrow="sem dia = espalhado no mês">
            <SbTabela
              :colunas="COLUNAS_CUSTO"
              :linhas="custos"
              chave-linha="id"
              rotulo="Dia de vencimento de cada despesa fixa"
              :vazio="{ titulo: 'Nenhum custo fixo em vigor', mensagem: 'Cadastre no Dashboard → Custos fixos.' }"
            >
              <template #celula-nome="{ linha }">
                {{ linha.nome }}
                <div class="text-caption text-grey-7">{{ linha.grupo_rotulo }}</div>
              </template>
              <template #celula-valor_mensal="{ linha }">{{ formatarMoeda(linha.valor_mensal) }}</template>
              <template #celula-dia_vencimento="{ linha }">
                <SbCelulaEditavel
                  :valor="linha.dia_vencimento"
                  tipo="texto"
                  :formatar="textoDoDia"
                  :editavel="!readOnly"
                  :validar="(v) => validarDiaVencimento(v).erro || true"
                  :salvar="(v) => salvarDia(linha, v)"
                  rotulo="Dia do vencimento"
                />
              </template>
            </SbTabela>
          </SbCard>
        </div>
        <div class="col-12 col-md-5">
          <SbCard title="Saldo por conta" :eyebrow="`hoje, ${dataBr(payload.hoje)}`">
            <SbTabela
              :colunas="COLUNAS_CONTA"
              :linhas="payload.saldo?.contas || []"
              chave-linha="id"
              rotulo="Saldo de cada conta bancária"
            >
              <template #celula-banco="{ linha }">
                {{ linha.banco }}
                <SbBadge v-if="linha.banco === 'mercadopago'" variant="sky">em trânsito</SbBadge>
              </template>
              <template #celula-saldo="{ linha }">{{ formatarMoeda(linha.saldo) }}</template>
              <template #celula-saldo_em="{ linha }">{{ linha.saldo_em ? dataBr(linha.saldo_em) : '—' }}</template>
            </SbTabela>
          </SbCard>
        </div>
      </div>
    </template>

    <!-- POLÍTICA -->
    <q-dialog v-model="mostrarPolitica">
      <q-card class="dialogo">
        <q-card-section class="text-h6">Política de caixa</q-card-section>
        <q-card-section class="q-gutter-md">
          <q-input v-model="politica.saldo_minimo" dense outlined bg-color="white" inputmode="decimal" label="Saldo mínimo (R$)" hint="abaixo dele o painel alerta" />
          <q-input v-model="politica.pct_reserva" dense outlined bg-color="white" inputmode="decimal" label="% da sobra que fica na reserva" suffix="%" hint="o resto vai aos sócios no dia 15" />
          <q-input v-model="politica.meta_mc" dense outlined bg-color="white" inputmode="decimal" label="Meta de margem de contribuição" suffix="%" />
          <q-input v-model="politica.limite_divisao_igual" dense outlined bg-color="white" inputmode="decimal" label="Limite para dividir em partes iguais (R$)" hint="acima dele, fixo incluído, tudo em 3 partes" />
          <div v-if="erroPolitica" class="text-caption text-red-9">{{ erroPolitica }}</div>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat no-caps label="Cancelar" @click="mostrarPolitica = false" />
          <q-btn unelevated no-caps color="primary" label="Salvar" :loading="salvando" :disable="readOnly" @click="salvarPolitica" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- NOVO INVESTIMENTO -->
    <q-dialog v-model="mostrarNovo">
      <q-card class="dialogo">
        <q-card-section class="text-h6">Novo investimento</q-card-section>
        <q-card-section class="q-gutter-md">
          <q-input v-model="novo.nome" dense outlined bg-color="white" label="Nome" maxlength="120" />
          <q-input v-model="novo.valor" dense outlined bg-color="white" inputmode="decimal" label="Valor (R$)" />
          <q-input v-model.number="novo.meses_para_vender" dense outlined bg-color="white" type="number" min="1" label="Meses para vender" hint="o custo volta ao caixa espalhado nesses meses" />
          <q-input v-model.number="novo.ordem" dense outlined bg-color="white" type="number" min="0" label="Ordem" />
          <div v-if="erroNovo" class="text-caption text-red-9">{{ erroNovo }}</div>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat no-caps label="Cancelar" @click="mostrarNovo = false" />
          <q-btn unelevated no-caps color="primary" label="Salvar" :loading="salvando" @click="criarInvestimento" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- EXCLUIR INVESTIMENTO -->
    <q-dialog v-model="mostrarRemover">
      <q-card class="dialogo">
        <q-card-section class="text-h6">Excluir investimento?</q-card-section>
        <q-card-section>
          {{ removerAlvo?.nome }} — <strong>{{ formatarMoeda(removerAlvo?.valor) }}</strong>
          <div class="text-caption text-grey-7 q-mt-xs">A exclusão é definitiva. Se já foi comprado, prefira marcar como executado.</div>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat no-caps label="Cancelar" @click="mostrarRemover = false" />
          <q-btn unelevated no-caps color="negative" label="Excluir" :loading="salvando" @click="confirmarRemocao" />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </div>
</template>

<script setup>
// Aba "Caixa" do módulo financeiro (ticket FIN-61) — o painel da projeção do FIN-60.
//
// O que a aba faz: lê `GET /api/financeiro/projecao-caixa/` e mostra o saldo de hoje, o alerta de
// estrangulamento, o caixa dia a dia (90 dias) e mês a mês nos dois cenários, a margem realizada × meta e
// o resultado × caixa. **Não recalcula nada** — toda edição (política, investimento, dia do vencimento)
// grava no backend e a projeção é pedida de novo.
//
// Requisito do dono (06/12): o usuário edita na tela o planejamento de investimentos (nome, valor, meses
// para vender, ordem, executado, excluir) e o dia de vencimento de cada despesa fixa.
import { computed, onMounted, reactive, ref } from 'vue'
import { useQuasar } from 'quasar'

import CaixaRealizado from 'src/components/financeiro/caixa/CaixaRealizado.vue'
import LivroCaixa from 'src/components/financeiro/caixa/LivroCaixa.vue'
import GraficoSaldo from 'src/components/financeiro/caixa/GraficoSaldo.vue'
import SbBadge from 'src/components/common/SbBadge.vue'
import SbCard from 'src/components/common/SbCard.vue'
import SbCelulaEditavel from 'src/components/common/SbCelulaEditavel.vue'
import SbEmptyState from 'src/components/common/SbEmptyState.vue'
import SbInfoCallout from 'src/components/common/SbInfoCallout.vue'
import SbKpiCard from 'src/components/common/SbKpiCard.vue'
import SbTabela from 'src/components/common/SbTabela.vue'
import FinanceiroService from 'src/services/FinanceiroService'
import ProjecaoCaixaService from 'src/services/ProjecaoCaixaService'
import { useStore } from 'src/stores/store'
import { formatarMoeda } from 'src/utils/contabil'
import { mensagemDeErro } from 'src/utils/erros'
import {
  abaixoDoMinimo,
  cenarioEscolhido,
  cenariosDisponiveis,
  custosParaAgenda,
  dataBr,
  diasComEvento,
  numeroDigitado,
  previsaoDosInvestimentos,
  rotuloMes,
  seriesDiarias,
  seriesMensais,
  situacaoDaMargem,
  situacaoDoAlerta,
  textoDaDivisao,
  textoDoDia,
  validarDiaVencimento,
  validarInvestimento,
} from 'src/utils/projecaoCaixa'

const $q = useQuasar()
const store = useStore()
const readOnly = computed(() => store.isReadOnly)

const COLUNAS_DIA = [
  { chave: 'data', rotulo: 'Dia', largura: '96px' },
  { chave: 'entrada', rotulo: 'Entrada', alinhamento: 'right' },
  { chave: 'fixo', rotulo: 'Fixo', alinhamento: 'right' },
  { chave: 'distribuicao', rotulo: 'Sócios', alinhamento: 'right' },
  { chave: 'investimento', rotulo: 'Investimento', alinhamento: 'right' },
  { chave: 'saldo', rotulo: 'Saldo', alinhamento: 'right' },
  { chave: 'eventos', rotulo: 'Eventos' },
]
const MOEDA_DIA = ['entrada', 'fixo', 'distribuicao', 'investimento']

const COLUNAS_MES = [
  { chave: 'mes', rotulo: 'Mês', largura: '90px' },
  { chave: 'mc', rotulo: 'MC', alinhamento: 'right' },
  { chave: 'fixo_operacional', rotulo: 'Fixo oper.', alinhamento: 'right' },
  { chave: 'financeiro', rotulo: 'Empréstimos', alinhamento: 'right' },
  { chave: 'retirada_fixa', rotulo: 'Retirada fixa', alinhamento: 'right' },
  { chave: 'sobra', rotulo: 'Sobra', alinhamento: 'right' },
  { chave: 'reserva_do_mes', rotulo: 'Reserva do mês', alinhamento: 'right' },
  { chave: 'socios', rotulo: 'Sócios (dia 15)', alinhamento: 'right' },
  { chave: 'divisao', rotulo: 'Divisão' },
  { chave: 'reserva_acumulada', rotulo: 'Reserva acum.', alinhamento: 'right' },
  { chave: 'saldo_fim', rotulo: 'Saldo fim', alinhamento: 'right' },
  { chave: 'investimentos', rotulo: 'Investimentos' },
]
const MOEDA_MES = ['mc', 'fixo_operacional', 'financeiro', 'retirada_fixa', 'reserva_do_mes', 'socios', 'reserva_acumulada']

const COLUNAS_MARGEM = [
  { chave: 'mes', rotulo: 'Mês', largura: '120px' },
  { chave: 'gmv', rotulo: 'GMV', alinhamento: 'right' },
  { chave: 'mc', rotulo: 'MC', alinhamento: 'right' },
  { chave: 'mc_pct', rotulo: 'MC % (meta)', largura: '190px' },
  { chave: 'resultado_antes_socios', rotulo: 'Resultado antes dos sócios', alinhamento: 'right' },
  { chave: 'caixa_operacional', rotulo: 'Caixa operacional', alinhamento: 'right' },
  { chave: 'emprestimos_pagos', rotulo: 'Empréstimos pagos', alinhamento: 'right' },
  { chave: 'caixa_antes_socios', rotulo: 'Caixa antes dos sócios', alinhamento: 'right' },
  { chave: 'diferenca_resultado_caixa', rotulo: 'Diferença', alinhamento: 'right' },
  { chave: 'retiradas_pagas', rotulo: 'Retiradas pagas', alinhamento: 'right' },
]
const MOEDA_MARGEM = ['gmv', 'mc', 'resultado_antes_socios', 'caixa_operacional', 'emprestimos_pagos', 'caixa_antes_socios', 'retiradas_pagas']

const COLUNAS_INV = [
  { chave: 'ordem', rotulo: 'Ordem', largura: '70px', ordenavel: true },
  { chave: 'nome', rotulo: 'Investimento' },
  { chave: 'valor', rotulo: 'Valor', alinhamento: 'right', largura: '140px' },
  { chave: 'meses_para_vender', rotulo: 'Meses p/ vender', largura: '110px' },
  { chave: 'previsao', rotulo: 'Compra prevista', largura: '150px' },
  { chave: 'acoes', rotulo: 'Ações', alinhamento: 'center', largura: '96px' },
]

const COLUNAS_CUSTO = [
  { chave: 'nome', rotulo: 'Despesa' },
  { chave: 'valor_mensal', rotulo: 'Valor/mês', alinhamento: 'right', largura: '130px' },
  { chave: 'dia_vencimento', rotulo: 'Vencimento', largura: '150px' },
]

const COLUNAS_CONTA = [
  { chave: 'banco', rotulo: 'Banco' },
  { chave: 'empresa', rotulo: 'Empresa (raiz)' },
  { chave: 'saldo', rotulo: 'Saldo', alinhamento: 'right' },
  { chave: 'saldo_em', rotulo: 'Atualizado' },
]

const payload = ref(null)
const investimentos = ref([])
const custos = ref([])
const loading = ref(false)
const erro = ref('')
const salvando = ref(false)

const gmvDigitado = ref('')
const cenarioId = ref('meta')
const todosOsDias = ref(false)

const mostrarPolitica = ref(false)
const erroPolitica = ref('')
const politica = reactive({ saldo_minimo: '', pct_reserva: '', meta_mc: '', limite_divisao_igual: '' })

const mostrarNovo = ref(false)
const erroNovo = ref('')
const novo = reactive({ nome: '', valor: '', meses_para_vender: 4, ordem: 0 })

const realizadoRef = ref(null)

const mostrarRemover = ref(false)
const removerAlvo = ref(null)

const formatarNumero = (v) =>
  v === null || v === undefined ? '—' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 })

const opcoesCenario = computed(() =>
  cenariosDisponiveis(payload.value || {}).map((c) => ({ label: c.rotulo, value: c.id })),
)
const cenario = computed(() => cenarioEscolhido(payload.value || {}, cenarioId.value))
const rotuloCenario = computed(() => (cenario.value?.id === 'realizado' ? 'realizado' : 'meta'))
const alerta = computed(() => situacaoDoAlerta(payload.value?.alerta))
const menorAbaixo = computed(() =>
  abaixoDoMinimo(cenario.value?.menor_saldo_fim_de_mes?.saldo, payload.value?.politica),
)
const diario = computed(() => cenario.value?.diario || [])
const linhasDia = computed(() => (todosOsDias.value ? diario.value : diasComEvento(cenario.value)))
const seriesDia = computed(() => seriesDiarias(payload.value || {}))
const seriesMes = computed(() => seriesMensais(payload.value || {}))
const previsao = computed(() => previsaoDosInvestimentos(cenario.value))

const dicaGmv = computed(() => {
  const g = payload.value?.gmv
  if (!g) return ''
  const ultimo = g.ultimo_mes_fechado
  return ultimo
    ? `último mês fechado (${rotuloMes(ultimo.mes)}): ${formatarMoeda(ultimo.gmv)} · média 3 meses: ${formatarMoeda(g.media_3_meses)}`
    : `média 3 meses: ${formatarMoeda(g.media_3_meses)}`
})

/** Erro da API do FIN-60 vem como `{error}`; a célula lê `message`. */
function comMensagem(e) {
  const texto = e?.response?.data?.error || mensagemDeErro(e, 'Não foi possível salvar.')
  return Object.assign(new Error(texto), { response: undefined })
}

async function carregarProjecao() {
  const params = {}
  const gmv = numeroDigitado(gmvDigitado.value)
  if (gmvDigitado.value !== '' && gmv !== null) params.gmv_base = gmv
  const { data } = await ProjecaoCaixaService.getProjecao(params)
  payload.value = data
  if (gmvDigitado.value === '' && data?.gmv?.base !== undefined) {
    gmvDigitado.value = String(data.gmv.base).replace('.', ',')
  }
  if (!data?.cenarios?.[cenarioId.value]) cenarioId.value = cenariosDisponiveis(data)[0]?.id || 'meta'
}

async function carregarInvestimentos() {
  const { data } = await ProjecaoCaixaService.getInvestimentos()
  investimentos.value = Array.isArray(data) ? data : []
}

async function carregarCustos() {
  const { data } = await FinanceiroService.getCustosFixos()
  custos.value = custosParaAgenda(data?.itens || [])
}

async function carregar() {
  if (gmvDigitado.value !== '' && numeroDigitado(gmvDigitado.value) === null) {
    $q.notify({ type: 'warning', message: 'GMV base inválido.' })
    return
  }
  loading.value = true
  erro.value = ''
  try {
    await Promise.all([carregarProjecao(), carregarInvestimentos(), carregarCustos()])
  } catch (e) {
    erro.value = e?.response?.data?.error || mensagemDeErro(e, 'Falha ao carregar a projeção.')
    if (payload.value) $q.notify({ type: 'negative', message: erro.value })
  } finally {
    loading.value = false
  }
}

/** Depois de gravar, só a projeção muda — os cadastros já estão na tela. */
async function reprojetar() {
  try {
    await carregarProjecao()
  } catch (e) {
    $q.notify({ type: 'negative', message: mensagemDeErro(e, 'Falha ao refazer a projeção.') })
  }
}

// --- política ------------------------------------------------------------------------------------
function abrirPolitica() {
  const p = payload.value?.politica || {}
  for (const k of Object.keys(politica)) politica[k] = p[k] === undefined ? '' : String(p[k]).replace('.', ',')
  erroPolitica.value = ''
  mostrarPolitica.value = true
}

async function salvarPolitica() {
  const corpo = {}
  for (const [k, v] of Object.entries(politica)) {
    const n = numeroDigitado(v)
    if (n === null || n < 0) {
      erroPolitica.value = 'Todos os campos são números a partir de zero.'
      return
    }
    corpo[k] = n
  }
  if (corpo.pct_reserva > 100 || corpo.meta_mc > 100) {
    erroPolitica.value = 'Percentuais vão de 0 a 100.'
    return
  }
  salvando.value = true
  try {
    await ProjecaoCaixaService.salvarPolitica(corpo)
    mostrarPolitica.value = false
    $q.notify({ type: 'positive', message: 'Política salva.' })
    await reprojetar()
  } catch (e) {
    erroPolitica.value = comMensagem(e).message
  } finally {
    salvando.value = false
  }
}

// --- investimentos -------------------------------------------------------------------------------
async function salvarInvestimento(linha, corpo) {
  try {
    const { data } = await ProjecaoCaixaService.atualizarInvestimento(linha.id, corpo)
    Object.assign(linha, data || corpo)
  } catch (e) {
    throw comMensagem(e)
  }
  await reprojetar()
}

async function alternarExecutado(linha) {
  const hoje = payload.value?.hoje || new Date().toISOString().slice(0, 10)
  try {
    await salvarInvestimento(linha, { executado_em: linha.executado_em ? null : hoje })
  } catch (e) {
    $q.notify({ type: 'negative', message: e.message })
  }
}

function abrirNovoInvestimento() {
  const maior = Math.max(0, ...investimentos.value.map((i) => Number(i.ordem) || 0))
  Object.assign(novo, { nome: '', valor: '', meses_para_vender: 4, ordem: investimentos.value.length ? maior + 1 : 0 })
  erroNovo.value = ''
  mostrarNovo.value = true
}

async function criarInvestimento() {
  const problema = validarInvestimento(novo)
  if (problema) {
    erroNovo.value = problema
    return
  }
  salvando.value = true
  try {
    await ProjecaoCaixaService.criarInvestimento({
      nome: novo.nome.trim(),
      valor: numeroDigitado(novo.valor),
      meses_para_vender: novo.meses_para_vender,
      ordem: Number(novo.ordem) || 0,
    })
    mostrarNovo.value = false
    await Promise.all([carregarInvestimentos(), reprojetar()])
  } catch (e) {
    erroNovo.value = comMensagem(e).message
  } finally {
    salvando.value = false
  }
}

function pedirRemocao(linha) {
  removerAlvo.value = linha
  mostrarRemover.value = true
}

async function confirmarRemocao() {
  salvando.value = true
  try {
    await ProjecaoCaixaService.removerInvestimento(removerAlvo.value.id)
    mostrarRemover.value = false
    await Promise.all([carregarInvestimentos(), reprojetar()])
  } catch (e) {
    $q.notify({ type: 'negative', message: comMensagem(e).message })
  } finally {
    salvando.value = false
  }
}

// --- dia do vencimento ---------------------------------------------------------------------------
async function salvarDia(linha, valor) {
  const { ok, valor: dia, erro: problema } = validarDiaVencimento(valor)
  if (!ok) throw new Error(problema)
  try {
    await FinanceiroService.salvarDiaVencimentoCustoFixo(linha.id, dia)
    linha.dia_vencimento = dia
  } catch (e) {
    throw comMensagem(e)
  }
  // o dia muda o esperado e a marca de vencimento sem saída do realizado (FIN-62)
  await Promise.all([reprojetar(), realizadoRef.value?.carregar()])
}

onMounted(carregar)
</script>

<style lang="scss" scoped>
.campo-gmv {
  min-width: 260px;
}

.dialogo {
  width: 440px;
  max-width: 96vw;
}

/* Valor negativo não pode quebrar entre o sinal e o "R$"; só eventos e textos longos quebram. */
:deep(td) {
  white-space: nowrap;
}

.quebra {
  white-space: normal;
  display: inline-block;
  min-width: 220px;
}

:deep(.linha--abaixo) td {
  background: #fef2f2;
}

:deep(.linha--executada) td {
  color: #9ca3af;
}
</style>
