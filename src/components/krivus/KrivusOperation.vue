<template>
  <section class="operation">
    <div class="operation-intro kr-surface">
      <div class="op-actions">
        <q-btn outline no-caps color="primary" icon="edit" label="Editar cliente" @click="openEditClient" />
        <q-btn flat no-caps color="primary" icon="flag" icon-right="expand_more" :label="stageLabel" @click="openStage" />
        <q-btn flat no-caps color="primary" label="Cobranças" icon="payments" :to="{path:'/krivus/cobrancas', query:{ cliente: client.slug }}" />
      </div>
      <div class="meta-row">
        <span v-if="client.data_inicio" class="meta-item"><q-icon name="calendar_today" /> Desde {{ formatDate(client.data_inicio) }}</span>
        <span v-if="Number(client.mensalidade)" class="meta-item"><q-icon name="payments" /> {{ formatCurrency(client.mensalidade) }}/mês</span>
        <span v-if="client.contato_nome" class="meta-item"><q-icon name="person_outline" /> {{ client.contato_nome }}</span>
        <a class="meta-item" v-if="client.contato_telefone" :href="'tel:' + client.contato_telefone"><q-icon name="call" /> {{ client.contato_telefone }}</a>
        <a class="meta-item" v-if="client.contato_email" :href="'mailto:' + client.contato_email"><q-icon name="mail" /> {{ client.contato_email }}</a>
        <span class="meta-item" v-for="acc in client.ml_accounts_detail" :key="'ml' + acc.id">
          <q-icon name="store" size="13px" color="amber-8" /> {{ acc.account_nickname }}
        </span>
        <span class="meta-item" v-for="acc in client.shopee_accounts_detail" :key="'sh' + acc.id">
          <q-icon name="store" size="13px" color="deep-orange" /> {{ acc.shop_name }}
        </span>
      </div>
    </div>
    <nav class="op-nav" aria-label="Seções da operação">
      <button v-for="item in sections" :key="item.id" type="button" :aria-pressed="section === item.id" @click="section = item.id">
        <q-icon :name="item.icon" size="18px" /> {{ item.label }} <span v-if="item.count != null">{{ item.count }}</span>
      </button>
    </nav>

    <section v-if="section === 'tarefas'" id="sec-tarefas" class="op-panel kr-surface">
      <header class="section-header">
        <h2>Tarefas</h2>
        <q-btn unelevated no-caps icon="add" label="Nova tarefa" color="primary" @click="openNewTask" />
      </header>
      <template v-if="tasks.length">
        <div class="progress-row">
          <span>{{ completed }} de {{ tasks.length }} concluídas</span>
          <q-linear-progress rounded size="6px" color="positive" :value="completed / tasks.length" aria-label="Progresso das tarefas" />
        </div>
        <div v-for="task in tasks" :key="task.id" :id="'tarefa-' + task.id" tabindex="-1" class="task-item">
          <q-checkbox :aria-label="task.titulo" :model-value="task.concluida" :disable="!!busyTask"
            @update:model-value="val => toggleTask(task, val)" color="positive" />
          <div class="task-info">
            <strong :class="{ 'task-done': task.concluida }">{{ task.titulo }}</strong>
            <div v-if="task.concluida && task.resultado" class="task-result">{{ task.resultado }}</div>
            <div class="task-meta">
              <span v-if="task.responsavel_label || task.responsavel_nome"><q-icon name="person_outline" /> {{ task.responsavel_label || task.responsavel_nome }}</span>
              <span v-if="task.prazo" :class="{ late: !task.concluida && task.prazo < quickDates[0].value }">
                <q-icon name="event" /> {{ !task.concluida && task.prazo < quickDates[0].value ? 'Em atraso · ' : '' }}{{ formatDate(task.prazo) }}
              </span>
              <span v-if="task.decisao">Vinculada a uma decisão</span>
            </div>
          </div>
          <q-btn v-if="!task.decisao && !task.concluida" flat round icon="delete_outline" :aria-label="'Remover tarefa ' + task.titulo"
            :loading="busyTask === task.id" @click="confirmRemove('tarefa', task)" />
        </div>
      </template>
      <p v-else class="op-empty">Nenhuma tarefa cadastrada. Registre o próximo passo e quem vai cuidar dele.</p>
    </section>

    <section v-else-if="section === 'interacoes'" id="sec-interacoes" class="op-panel kr-surface">
      <header class="section-header">
        <h2>Interações</h2>
        <q-btn unelevated no-caps icon="add" label="Registrar" color="primary" @click="openNewInteraction" />
      </header>
      <div v-if="interactions.length">
        <article v-for="i in interactions" :key="i.id" class="interaction-item">
          <div class="row items-center q-gutter-x-sm">
            <SbBadge variant="teal">{{ (i.decisao || i.tarefa_id) ? 'Decisão' : labelFor(interactionTipoOptions, i.tipo) }}</SbBadge>
            <span>{{ formatDate(i.data) }}</span><span v-if="i.autor_nome">{{ i.autor_nome }}</span>
            <q-space />
            <q-btn v-if="!i.decisao && !i.tarefa_id" flat round icon="delete_outline" aria-label="Remover interação" @click="confirmRemove('interação', i)" />
          </div>
          <div class="interaction-desc">{{ i.descricao }}</div>
        </article>
      </div>
      <p v-else class="op-empty">Registre reuniões, ligações e notas para acompanhar o contato com o cliente.</p>
    </section>

    <section v-else-if="section === 'indicadores'" class="op-panel kr-surface">
      <SbKpiGrid v-if="statsLoaded" :columns="4" class="q-mb-md">
        <SbKpiCard
          label="Vendas brutas" variant="teal" :prefix="'R$'"
          :value="formatNumber(stats.total_gmv)" sub="últimos 30 dias"
          :sparkline-data="gmvSparkline" sparkline-color="#7f1642"
        />
        <SbKpiCard
          label="Pedidos" variant="sky"
          :value="stats.total_orders?.toLocaleString('pt-BR') || '0'" sub="últimos 30 dias"
          :sparkline-data="ordersSparkline" sparkline-color="#0284c7"
        />
        <SbKpiCard
          label="Anúncios ativos" variant="indigo"
          :value="stats.ml?.active_items?.toLocaleString('pt-BR') || '0'" sub="Mercado Livre"
        />
        <SbKpiCard
          label="Gasto com anúncios" variant="amber" :prefix="'R$'"
          :value="formatNumber(stats.ml?.ads_cost)"
          :sub="stats.ml?.ads_roas ? `ROAS ${stats.ml.ads_roas}x` : 'ROAS —'"
        />
      </SbKpiGrid>
      <template v-if="hasBadges">
        <div class="section-header q-mb-md" id="sec-lifetime">
          <h2 class="section-title">Conquistas no Mercado Livre</h2>
        </div>

        <div class="lifetime-track q-mb-md">
          <button type="button" v-for="b in lifetimeBadges" :key="b.key" class="lifetime-badge" @click="openLifetimeDialog(b)">
            <span class="lifetime-icon" :class="{ 'lifetime-icon--done': client[b.field] }">
              <q-icon :name="b.icon" size="20px" />
            </span>
            <span class="lifetime-label">{{ b.label }}</span>
            <span class="lifetime-date">{{ client[b.field] ? formatDate(client[b.field]) : 'Definir data' }}</span>
          </button>
        </div>

      </template>
      <template v-if="client.data_inicio && timeseries.length">
        <div class="section-header q-mb-md" id="sec-evolucao">
          <h2 class="section-title">Evolução desde o início da consultoria</h2>
        </div>
        <SbCard :padded="false" class="q-mb-md">
          <div ref="evolutionChartRef" class="evolution-chart q-pa-sm" v-show="timeseries.length" />
        </SbCard>

      </template>

      <p v-if="!statsLoaded && !hasBadges && !timeseries.length" class="op-empty">{{ statsPending ? 'Carregando indicadores…' : 'Indicadores indisponíveis.' }}</p>
    </section>

    <section v-else class="op-panel kr-surface" id="sec-marcos">
      <header class="section-header">
        <h2>Marcos</h2>
        <q-btn unelevated color="primary" label="Novo marco" icon="add" no-caps @click="openNewMilestone" />
      </header>
      <div v-if="milestones.length" class="timeline-wrapper">
        <button v-for="m in milestones" :key="m.id" type="button" class="milestone-item" @click="openMilestoneDrawer(m)">
          <span class="milestone-date">{{ formatDate(m.data) }}</span>
          <span class="milestone-title">{{ m.titulo }}</span>
          <span v-if="m.document_count" class="milestone-docs">
            <q-icon name="description" /> {{ m.document_count }} {{ m.document_count === 1 ? 'documento' : 'documentos' }}
          </span>
          <SbBadge :variant="categoriaVariant(m.categoria)">{{ labelFor(categoriaOptions, m.categoria) }}</SbBadge>
          <q-icon name="chevron_right" size="20px" />
        </button>
      </div>
      <p v-else class="op-empty">Registre reuniões, conquistas e etapas importantes da jornada deste cliente.</p>
    </section>

    <q-dialog v-model="editClientDialog" persistent aria-label="Editar cliente">
      <q-card class="edit-dialog">
        <q-form v-if="editForm" @submit="saveClient" class="edit-layout">
          <q-card-section class="row items-center justify-between">
            <div class="text-h6">Editar cliente</div>
            <q-btn flat round dense icon="close" aria-label="Fechar edição" :disable="savingClient" v-close-popup />
          </q-card-section>
          <q-card-section class="edit-client-body fields" @input="editError = ''">
            <q-input v-model="editForm.nome" label="Nome da empresa" maxlength="120" outlined autofocus
              lazy-rules hide-bottom-space :rules="[required]" />
            <q-input v-model="editForm.projeto" label="Projeto" maxlength="180" outlined />
            <div class="form-line">
              <q-select v-model="editForm.status" :options="[{label:'Ativo',value:'ativo'},{label:'Pausado',value:'pausado'},{label:'Encerrado',value:'encerrado'}]"
                emit-value map-options label="Situação" outlined />
              <q-checkbox v-model="editForm.aguardando_cliente" label="Aguardando cliente" />
            </div>
            <div class="swatches">
              <span>Cor do cliente</span>
              <button v-for="cor in coresSugeridas" :key="cor" type="button" class="color-swatch" :aria-label="'Cor ' + cor"
                :aria-pressed="editForm.cor_hex === cor" :style="{ background:cor }" @click="editForm.cor_hex = cor">
                <q-icon v-if="editForm.cor_hex === cor" name="check" size="17px" />
              </button>
            </div>
            <strong>Contato e dados fiscais</strong>
            <div class="form-line">
              <q-input v-model="editForm.contato_nome" label="Nome do contato" maxlength="120" autocomplete="name" outlined />
              <q-input v-model="editForm.contato_telefone" label="Telefone com DDD" type="tel" maxlength="20" autocomplete="tel" outlined />
            </div>
            <q-input v-model="editForm.contato_email" label="E-mail" type="email" maxlength="254" autocomplete="email" outlined
              lazy-rules hide-bottom-space :rules="[v => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) || 'Use um endereço como nome@empresa.com.']" />
            <div class="form-line">
              <q-input v-model="editForm.razao_social" label="Razão social" maxlength="200" outlined />
              <q-input v-model="editForm.cnpj" label="CNPJ" maxlength="18" outlined placeholder="00.000.000/0000-00" />
            </div>
            <q-input v-model="editForm.endereco" label="Endereço" maxlength="300" outlined />
            <strong>Contrato e cobrança</strong>
            <div class="form-line">
              <q-input v-model="editForm.data_inicio" label="Início do contrato" type="date" stack-label outlined />
              <q-input v-model="editForm.mensalidade" label="Mensalidade" prefix="R$" type="number" step="0.01" min="0" inputmode="decimal"
                outlined lazy-rules hide-bottom-space :rules="[v => /^\d{1,8}(\.\d{1,2})?$/.test(v) || 'Informe um valor com até 2 casas decimais ou 0.']" />
            </div>
            <q-expansion-item ref="tierEditor" v-model="showTiers" label="Faixas de cobrança" icon="stacked_bar_chart" class="tier-editor">
              <p>Informe as faixas do contrato. Cada faixa começa onde a anterior termina. Deixe o limite final em branco se não houver teto.</p>
              <div v-for="(tier, idx) in editForm.billing_tiers" :key="idx" class="tier-row">
                <div class="row items-center justify-between">
                  <b>Faixa {{ idx + 1 }}</b>
                  <q-btn flat round dense icon="delete_outline" :aria-label="'Excluir faixa ' + (idx + 1)" @click="removeTier(idx)" />
                </div>
                <div class="form-line">
                  <q-input v-model.number="tier.faturamento_min" label="De" prefix="R$" type="number" min="0" step="0.01" outlined dense />
                  <q-input :model-value="tier.faturamento_max" label="Até" prefix="R$" type="number" min="0" step="0.01" outlined dense
                    :placeholder="idx === editForm.billing_tiers.length - 1 ? 'Sem limite' : ''"
                    @update:model-value="v => tier.faturamento_max = (v === '' || v === null) ? null : Number(v)" />
                  <q-select v-model="tier.tipo" label="Cálculo" :options="[{label:'Fixo',value:'fixo'},{label:'Percentual',value:'percentual'}]"
                    emit-value map-options outlined dense />
                  <q-input v-model.number="tier.valor" label="Valor" :prefix="tier.tipo === 'percentual' ? '%' : 'R$'" type="number" min="0" step="0.01" outlined dense />
                </div>
              </div>
              <q-btn flat icon="add" label="Adicionar faixa" color="primary" no-caps @click="addTier" />
            </q-expansion-item>
            <strong>Contas vinculadas</strong>
            <div v-if="loadingAccounts" role="status">Carregando contas…</div>
            <div v-else-if="accountsError" role="alert">Não foi possível listar as contas dos canais.
              <q-btn flat no-caps label="Tentar novamente" @click="loadAccounts" />
            </div>
            <template v-else>
              <div>Mercado Livre</div>
              <div class="accounts-checklist">
                <span v-if="!mlAccounts.length">Nenhuma conta disponível.</span>
                <q-checkbox v-for="acc in mlAccounts" :key="acc.id" v-model="editForm.ml_accounts" :val="acc.id" :label="acc.account_nickname" />
              </div>
              <div>Shopee</div>
              <div class="accounts-checklist">
                <span v-if="!shopeeAccounts.length">Nenhuma conta disponível.</span>
                <q-checkbox v-for="acc in shopeeAccounts" :key="acc.id" v-model="editForm.shopee_accounts" :val="acc.id" :label="acc.shop_name" />
              </div>
            </template>
          </q-card-section>
          <q-card-actions align="right" class="q-pa-md">
            <div v-if="tierError || editError" class="text-negative full-width q-mb-sm" role="alert">{{ tierError || editError }}</div>
            <q-btn flat no-caps label="Cancelar" v-close-popup :disable="savingClient" />
            <q-btn unelevated no-caps label="Salvar alterações" color="primary" :loading="savingClient" type="submit" />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>

    <q-dialog v-model="moveStageDialog" :persistent="savingStage" aria-label="Mover estágio">
      <q-card class="op-dialog">
        <q-form @submit="moveStage">
          <q-card-section class="fields">
            <div>
              <div class="text-h6">Mover estágio</div>
              <span class="op-sub">{{ client.nome }}</span>
            </div>
            <q-select v-model="targetStage" :options="stages" emit-value map-options outlined autofocus label="Estágio comercial"
              lazy-rules="ondemand" hide-bottom-space :rules="[v => (!!v && v !== client.current_stage) || 'Selecione um novo estágio.']" />
            <q-input v-if="requiresProof" v-model="evidence" outlined label="Evidência" type="textarea" autogrow
              :hint="targetStage === 'proposta_enviada' ? 'Informe a data, o canal e a versão enviada.' : 'Informe a data, o canal e a referência da via assinada.'"
              lazy-rules :rules="[required]" />
            <div class="op-sub">A mudança cria um marco na jornada. <b v-if="targetStage === 'encerrado'">O cadastro também será encerrado.</b></div>
          </q-card-section>
          <q-card-actions align="right" class="q-pa-md">
            <q-btn flat no-caps label="Cancelar" :disable="savingStage" v-close-popup />
            <q-btn unelevated no-caps color="primary" label="Confirmar" :loading="savingStage" type="submit" />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>

    <q-dialog v-model="lifetimeDialog" :persistent="savingLifetime" aria-label="Registrar conquista">
      <q-card class="op-dialog">
        <q-form @submit="saveLifetime">
          <q-card-section class="fields">
            <div>
              <div class="text-h6">Registrar conquista</div>
              <span class="op-sub">{{ client.nome }}</span>
            </div>
            <strong>{{ activeBadge?.label }}</strong>
            <q-input v-model="lifetimeDate" type="date" stack-label outlined autofocus label="Data da conquista"
              lazy-rules hide-bottom-space :rules="[required]" />
          </q-card-section>
          <q-card-actions align="right" class="q-pa-md">
            <q-btn flat no-caps label="Cancelar" :disable="savingLifetime" v-close-popup />
            <q-btn unelevated no-caps color="primary" label="Salvar" :loading="savingLifetime" type="submit" />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>

    <q-dialog v-model="milestoneDrawerOpen" position="right" :persistent="savingMilestone" aria-label="Marco">
      <q-card class="milestone-drawer">
        <q-form v-if="activeMilestone" class="drawer-inner" @submit="saveMilestoneDrawer">
          <div class="row items-center q-mb-lg">
            <q-btn flat round icon="close" aria-label="Fechar marco" :disable="savingMilestone" v-close-popup />
            <strong>{{ activeMilestone.id ? 'Editar marco' : 'Novo marco' }}</strong>
            <q-space />
            <q-btn v-if="activeMilestone.id" flat round icon="delete_outline" aria-label="Excluir marco" color="negative" :disable="savingMilestone" @click="confirmDeleteMilestone" />
            <q-btn unelevated no-caps color="primary" label="Salvar" :loading="savingMilestone" type="submit" />
          </div>
          <div class="fields q-mb-lg">
            <q-input v-model="activeMilestone.titulo" label="Título do marco" maxlength="200" outlined autofocus lazy-rules hide-bottom-space :rules="[required]" />
            <q-select outlined label="Etapa" v-model="activeMilestone.fase" :options="phaseOptions" emit-value map-options />
            <div class="form-line">
              <q-input v-model="activeMilestone.data" label="Data" stack-label type="date" outlined lazy-rules hide-bottom-space :rules="[required]" />
              <q-select v-model="activeMilestone.categoria" label="Categoria" :options="categoriaOptions" emit-value map-options outlined />
            </div>
            <q-input v-model="activeMilestone.descricao" label="Notas" type="textarea" outlined autogrow />
          </div>

          <div class="q-mb-lg">
            <div class="row items-center q-mb-sm">
              <div class="drawer-label">Links externos</div>
              <q-space />
              <q-btn flat size="sm" icon="add_link" label="Adicionar" color="primary" no-caps @click="openNewLink" />
            </div>
            <div v-if="activeMilestone.links?.length" class="link-list">
              <div v-for="(link, idx) in activeMilestone.links" :key="idx" class="link-item row items-center">
                <q-icon name="link" size="16px" color="grey-6" class="q-mr-sm" />
                <a :href="safeLink(link.url)" target="_blank" rel="noopener" class="link-anchor">{{ link.titulo }}</a>
                <q-space />
                <q-btn flat round dense icon="close" aria-label="Excluir link" @click="removeLink(idx)" />
              </div>
            </div>
            <div class="text-grey-8 text-caption" v-else>Nenhum link adicionado.</div>
          </div>

          <div class="q-mb-md">
            <div class="row items-center q-mb-sm">
              <div class="drawer-label">Documentos</div>
              <q-space />
              <q-btn v-if="activeMilestone.id" flat size="sm" icon="add" label="Novo documento" color="primary" no-caps @click="emit('newDocument', activeMilestone)" />
              <q-btn flat size="sm" icon="file_copy" v-if="activeMilestone.id" label="Modelo" color="grey-7" no-caps @click="emit('wizard', activeMilestone)" />
            </div>
            <div v-if="milestoneDrawerDocuments.length" class="doc-list">
              <div v-for="doc in milestoneDrawerDocuments" :key="doc.id" class="doc-item row items-center" role="button" tabindex="0" @keydown.enter="emit('openDocument', doc)" @keydown.space.prevent="emit('openDocument', doc)" @click="emit('openDocument', doc)">
                <q-icon :name="docIcon(doc.tipo)" size="18px" color="primary" class="q-mr-sm" />
                <div>
                  <div class="doc-title">{{ doc.titulo }}</div>
                  <div class="doc-meta">{{ doc.tipo }} · {{ doc.status }}</div>
                </div>
                <q-space />
                <q-icon name="chevron_right" color="grey-4" />
              </div>
            </div>
            <div class="text-grey-8 text-caption" v-else>{{ activeMilestone.id ? 'Nenhum documento neste marco.' : 'Salve o marco para vincular documentos.' }}</div>
          </div>
        </q-form>
      </q-card>
    </q-dialog>

    <q-dialog v-model="newLinkDialog" aria-label="Adicionar link externo">
      <q-card class="op-dialog">
        <q-form @submit="addLink">
          <q-card-section class="fields">
            <div>
              <div class="text-h6">Adicionar link externo</div>
              <span class="op-sub">{{ client.nome }}</span>
            </div>
            <q-input v-model="newLink.titulo" label="Título" outlined autofocus lazy-rules hide-bottom-space :rules="[required]" />
            <q-input v-model="newLink.url" label="Endereço do link" type="url" outlined placeholder="https://..."
              lazy-rules hide-bottom-space :rules="[validLink]" />
          </q-card-section>
          <q-card-actions align="right" class="q-pa-md">
            <q-btn flat no-caps label="Cancelar" v-close-popup />
            <q-btn unelevated no-caps color="primary" label="Adicionar" type="submit" />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>

    <q-dialog v-model="newTaskDialog" :persistent="savingTask" aria-label="Nova tarefa">
      <q-card class="op-dialog">
        <q-form @submit="saveTask">
          <q-card-section class="fields">
            <div>
              <div class="text-h6">Nova tarefa</div>
              <span class="op-sub">{{ client.nome }}</span>
            </div>
            <q-input v-model="newTask.titulo" label="Título" maxlength="200" outlined autofocus lazy-rules hide-bottom-space
              placeholder="Ex. Revisar a proposta comercial" :rules="[v => !!v?.trim() || 'Dê um título à tarefa.']" />
            <q-input v-model="newTask.responsavel_label" outlined label="Responsável (opcional)" maxlength="120" />
            <q-input v-model="newTask.prazo" clearable type="date" label="Prazo (opcional)" stack-label outlined />
            <div class="row items-center q-gutter-xs">
              <q-btn v-for="day in quickDates" :key="day.value" no-caps dense color="primary" :outline="newTask.prazo !== day.value"
                :aria-pressed="newTask.prazo === day.value" :label="day.label" class="q-px-sm"
                @click="newTask.prazo = day.value" />
            </div>
            <div class="op-sub" v-if="newTask.prazo && newTask.prazo < quickDates[0].value" role="status">Essa tarefa já ficará em atraso.</div>
          </q-card-section>
          <q-card-actions align="right" class="q-pa-md">
            <q-btn flat no-caps label="Cancelar" :disable="savingTask" v-close-popup />
            <q-btn unelevated no-caps color="primary" label="Criar tarefa" :loading="savingTask" type="submit" />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>

    <q-dialog v-model="newInteractionDialog" :persistent="savingInteraction" aria-label="Registrar interação">
      <q-card class="op-dialog">
        <q-form @submit="saveInteraction">
          <q-card-section class="fields">
            <div>
              <div class="text-h6">Registrar interação</div>
              <span class="op-sub">{{ client.nome }}</span>
            </div>
            <div class="form-line">
              <q-select v-model="newInteraction.tipo" :options="interactionTipoOptions" emit-value map-options label="Tipo" outlined />
              <q-input v-model="newInteraction.data" type="date" label="Data" stack-label outlined lazy-rules hide-bottom-space :rules="[required]" />
            </div>
            <q-input v-model="newInteraction.descricao" type="textarea" label="Descrição" outlined autofocus autogrow
              lazy-rules hide-bottom-space :rules="[v => !!v?.trim() || 'Descreva o que aconteceu.']" />
            <div v-if="newInteraction.tipo === 'nota'" class="op-sub">Notas não alteram a data do último contato.</div>
          </q-card-section>
          <q-card-actions align="right" class="q-pa-md">
            <q-btn flat no-caps label="Cancelar" :disable="savingInteraction" v-close-popup />
            <q-btn unelevated no-caps color="primary" label="Registrar" :loading="savingInteraction" type="submit" />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>

  </section>
</template>

<script setup>
import { ref, computed, onMounted, watch, nextTick } from 'vue'
import { useRoute } from 'vue-router'
import { useQuasar } from 'quasar'
import KrivusService from 'src/services/KrivusService'
import { api } from 'src/boot/axios'
import SbKpiCard from 'src/components/common/SbKpiCard.vue'
import SbKpiGrid from 'src/components/common/SbKpiGrid.vue'
import SbBadge from 'src/components/common/SbBadge.vue'
import SbCard from 'src/components/common/SbCard.vue'
import { phaseOptions, safeLink, apiError, datesFromToday } from './journey'

const props = defineProps({
  client: { type: Object, required: true },
  documents: { type: Array, required: true },
  milestones: { type: Array, required: true },
  interactions: { type: Array, required: true },
  tasks: { type: Array, required: true },
})
const emit = defineEmits(['refresh','newDocument','wizard','openDocument','complete'])
const route = useRoute()
const $q = useQuasar()
const client = computed(() => props.client)
const timeseries = ref([])
const stats = ref({})
const statsLoaded = ref(false)
const statsPending = ref(false)
const section = ref('tarefas')
const completed = computed(() => props.tasks.filter(t => t.concluida).length)
const hasBadges = computed(() => client.value.ml_accounts?.length || lifetimeBadges.some(b => client.value[b.field]))
const sections = computed(() => {
  const items = [
    { id: 'tarefas', icon: 'task_alt', label: 'Tarefas', count: props.tasks.length },
    { id: 'interacoes', icon: 'forum', label: 'Interações', count: props.interactions.length },
    { id: 'marcos', icon: 'flag', label: 'Marcos', count: props.milestones.length },
  ]
  if (hasBadges.value || client.value.shopee_accounts?.length) items.push({ id: 'indicadores', icon: 'insights', label: 'Indicadores' })
  return items
})

function labelFor(options, value) { return options.find(item => item.value === value)?.label || value }
const quickDates = ref(datesFromToday())
function today() { return datesFromToday()[0].value }
function required(value) { return !!value?.trim() || 'Preencha este campo.' }
const gmvSparkline = computed(() => timeseries.value.map((r) => r.gmv))
const ordersSparkline = computed(() => timeseries.value.map((r) => r.orders))

const stages = [
  { value: 'lead', label: 'Lead' },
  { value: 'proposta_enviada', label: 'Proposta Enviada' },
  { value: 'contrato_assinado', label: 'Contrato Assinado' },
  { value: 'diagnostico', label: 'Diagnóstico' },
  { value: 'setup_implementacao', label: 'Setup & Implementação' },
  { value: 'entregue', label: 'Entregue' },
  { value: 'gestao_continua', label: 'Gestão Contínua' },
  { value: 'encerrado', label: 'Encerrado' },
]

const lifetimeBadges = [
  { key: 'ativacao', field: 'ativacao_em', label: 'Ativação', icon: 'my_location' },
  { key: 'flex', field: 'flex_em', label: 'Flex', icon: 'local_shipping' },
  { key: 'coletas', field: 'coletas_em', label: 'Coletas', icon: 'inventory_2' },
  { key: 'full', field: 'full_em', label: 'Full', icon: 'rocket_launch' },
  { key: 'gold', field: 'gold_em', label: 'Gold', icon: 'emoji_events' },
]

const categoriaOptions = [
  { label: 'Onboarding', value: 'onboarding' },
  { label: 'Contrato', value: 'contrato' },
  { label: 'Lançamento', value: 'lancamento' },
  { label: 'Conquista', value: 'conquista' },
  { label: 'Reunião', value: 'reuniao' },
  { label: 'Encerramento', value: 'encerramento' },
  { label: 'Outro', value: 'outro' },
]
const categoriaVariantMap = {
  onboarding: 'sky', contrato: 'indigo', lancamento: 'green',
  conquista: 'amber', reuniao: 'indigo', encerramento: 'red', outro: 'slate',
}
function categoriaVariant(cat) { return categoriaVariantMap[cat] || 'slate' }

const interactionTipoOptions = [
  { label: 'Reunião', value: 'reuniao' },
  { label: 'Ligação', value: 'ligacao' },
  { label: 'Nota', value: 'nota' },
]

function docIcon(tipo) { return { contrato: 'gavel', proposta: 'handshake', relatorio: 'bar_chart', nf: 'receipt', outro: 'description' }[tipo] || 'description' }

function formatCurrency(v) {
  if (!v && v !== 0) return '—'
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)
}
function formatNumber(v) {
  if (!v && v !== 0) return '0,00'
  return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v)
}
function formatDate(d) {
  if (!d) return '—'
  const [y, m, day] = d.split('-')
  return `${day}/${m}/${y}`
}
// Editar cliente
const editClientDialog = ref(false)
const editForm = ref(null)
const savingClient = ref(false)
const loadingAccounts = ref(false)
const accountsError = ref(false)
const tierEditor = ref(null)
const showTiers = ref(false)
const editError = ref('')
const mlAccounts = ref([])
const shopeeAccounts = ref([])
const coresSugeridas = computed(() => [...new Set([client.value.cor_hex, '#a41e55', '#0ea5e9', '#658aa1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#4c6272'].filter(Boolean))])

async function loadAccounts() {
  loadingAccounts.value = true
  accountsError.value = false
  try {
    const [ml, sh] = await Promise.all([api.get('/mercadolivre/accounts/'), api.get('/shopee/accounts/')])
    mlAccounts.value = Array.isArray(ml.data) ? ml.data : (ml.data.results || [])
    shopeeAccounts.value = Array.isArray(sh.data) ? sh.data : (sh.data.results || [])
  } catch {
    accountsError.value = true
  } finally {
    loadingAccounts.value = false
  }
}

function openEditClient() {
  editError.value = ''
  showTiers.value = false
  editForm.value = {
    nome: client.value.nome,
    projeto: client.value.projeto,
    aguardando_cliente: client.value.aguardando_cliente,
    data_inicio: client.value.data_inicio,
    mensalidade: client.value.mensalidade,
    status: client.value.status,
    cor_hex: client.value.cor_hex,
    cnpj: client.value.cnpj || '',
    razao_social: client.value.razao_social || '',
    endereco: client.value.endereco || '',
    contato_nome: client.value.contato_nome || '',
    contato_email: client.value.contato_email || '',
    contato_telefone: client.value.contato_telefone || '',
    billing_tiers: JSON.parse(JSON.stringify(client.value.billing_tiers || [])),
    ml_accounts: client.value.ml_accounts?.slice() ?? (client.value.ml_accounts_detail || []).map((a) => a.id),
    shopee_accounts: client.value.shopee_accounts?.slice() ?? (client.value.shopee_accounts_detail || []).map((a) => a.id),
  }
  editClientDialog.value = true
  if (!loadingAccounts.value) loadAccounts()
}

// Editor de faixas de cobrança — validação espelha validate_billing_tiers do backend
function addTier() {
  const tiers = editForm.value.billing_tiers
  const lastMax = tiers.length ? tiers[tiers.length - 1].faturamento_max : null
  tiers.push({ faturamento_min: lastMax ?? 0, faturamento_max: null, tipo: 'percentual', valor: null })
}
function removeTier(idx) { editForm.value.billing_tiers.splice(idx, 1) }

const tierError = computed(() => {
  const tiers = editForm.value?.billing_tiers || []
  if (!tiers.length) return ''
  const sorted = [...tiers].sort((a, b) => (a.faturamento_min || 0) - (b.faturamento_min || 0))
  if ((sorted[0].faturamento_min || 0) !== 0) return 'A primeira faixa precisa começar em R$ 0.'
  for (let i = 0; i < sorted.length; i++) {
    const { faturamento_min: min, faturamento_max: max, valor } = sorted[i]
    if (!Number.isFinite(min) || min < 0) return 'Informe o início de cada faixa.'
    if (max != null && (!Number.isFinite(max) || max <= min)) return 'O limite de cada faixa deve ser maior que o início.'
    if (!Number.isFinite(valor) || valor < 0) {
      return 'Toda faixa precisa de um valor.'
    }
    if (i < sorted.length - 1) {
      if (sorted[i].faturamento_max == null) return 'Só a última faixa pode ficar sem limite superior.'
      if (sorted[i + 1].faturamento_min !== sorted[i].faturamento_max) {
        return 'Cada faixa precisa começar exatamente onde a anterior termina.'
      }
    }
  }
  return ''
})

async function saveClient() {
  if (savingClient.value) return
  if (tierError.value) {
    showTiers.value = true
    await nextTick()
    tierEditor.value?.$el.scrollIntoView({ block: 'start' })
    return
  }
  editError.value = ''
  savingClient.value = true
  try {
    const payload = { ...editForm.value, data_inicio: editForm.value.data_inicio || null }
    if (loadingAccounts.value || accountsError.value) {
      delete payload.ml_accounts
      delete payload.shopee_accounts
    }
    await KrivusService.updateClient(client.value.slug, payload)
    emit('refresh')
    editClientDialog.value = false
    $q.notify({ type: 'positive', message: 'Cliente atualizado!' })
  } catch (e) {
    editError.value = apiError(e, 'Não foi possível salvar as alterações. Confira os dados do cliente.')
  } finally {
    savingClient.value = false
  }
}

// Gráfico de evolução (Plotly via CDN, mesmo padrão do DashboardPage.vue)
const evolutionChartRef = ref(null)
let plotlyReady

function loadPlotly() {
  if (window.Plotly) return Promise.resolve()
  if (!plotlyReady) {
    plotlyReady = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://cdn.plot.ly/plotly-basic-3.0.0.min.js'
      script.onload = resolve
      script.onerror = reject
      document.head.appendChild(script)
    })
  }
  return plotlyReady
}

watch(evolutionChartRef, async (chart, oldChart, cleanup) => {
  if (!chart) return
  cleanup(() => window.Plotly?.purge(chart))
  try {
    await loadPlotly()
    if (chart === evolutionChartRef.value) await renderEvolutionChart(chart)
  } catch {
    plotlyReady = undefined
    $q.notify({ type: 'warning', message: 'Não foi possível exibir o gráfico de evolução.' })
  }
}, { flush: 'post' })

function renderEvolutionChart(chart) {
  const months = timeseries.value.map((r) => r.month)
  const gmv = timeseries.value.map((r) => r.gmv)
  const orders = timeseries.value.map((r) => r.orders)

  const traces = [
    { x: months, y: gmv, name: 'GMV', type: 'scatter', mode: 'lines+markers', line: { color: '#7f1642' } },
    { x: months, y: orders, name: 'Pedidos', type: 'bar', yaxis: 'y2', marker: { color: '#f7a8c8' }, opacity: 0.6 },
  ]

  const shapes = []
  if (client.value?.data_inicio) {
    const inicioMonth = client.value.data_inicio.slice(0, 7)
    if (months.includes(inicioMonth)) {
      shapes.push({ type: 'line', x0: inicioMonth, x1: inicioMonth, y0: 0, y1: 1, yref: 'paper', line: { color: '#d97706', width: 2, dash: 'dot' } })
    }
  }

  const layout = {
    margin: { l: 50, r: 50, t: 10, b: 30 },
    height: 260,
    font: { family: 'Manrope, sans-serif', size: 11, color: '#4c6272' },
    xaxis: { gridcolor: '#eef0f4' },
    yaxis: { title: 'GMV', gridcolor: '#eef0f4', tickprefix: 'R$' },
    yaxis2: { title: 'Pedidos', overlaying: 'y', side: 'right', showgrid: false },
    shapes,
    legend: { orientation: 'h', y: -0.2 },
  }

  return window.Plotly.react(chart, traces, layout, { responsive: true, displayModeBar: false })
}

const moveStageDialog = ref(false)
const savingStage = ref(false)
const targetStage = ref('')
const stageLabel = computed(() => 'Estágio · ' + (stages.find(s => s.value === client.value.current_stage)?.label || 'A definir'))
const evidence = ref('')
const requiresProof = computed(() => ['contrato_assinado','proposta_enviada'].includes(targetStage.value))

function openStage() {
  targetStage.value = client.value.current_stage
  evidence.value = ''
  moveStageDialog.value = true
}
watch(targetStage, () => { evidence.value = '' })

async function moveStage() {
  if (savingStage.value || !targetStage.value || targetStage.value === client.value.current_stage || (requiresProof.value && !evidence.value.trim())) return
  savingStage.value = true
  try {
    await KrivusService.updateStage(client.value.slug, targetStage.value, evidence.value)
    moveStageDialog.value = false
    emit('refresh')
    $q.notify({ type: 'positive', message: 'Estágio atualizado e marco registrado.' })
  } catch (e) {
    $q.notify({ type: 'negative', message: apiError(e, 'Não foi possível registrar a mudança. Verifique os dados.') })
  } finally {
    savingStage.value = false
  }
}

// Lifetime da conta
const lifetimeDialog = ref(false)
const activeBadge = ref(null)
const lifetimeDate = ref('')
const savingLifetime = ref(false)

function openLifetimeDialog(badge) {
  activeBadge.value = badge
  lifetimeDate.value = client.value[badge.field] || today()
  lifetimeDialog.value = true
}

async function saveLifetime() {
  if (savingLifetime.value) return
  savingLifetime.value = true
  try {
    await KrivusService.updateLifetime(client.value.slug, activeBadge.value.key, lifetimeDate.value)
    emit('refresh')
    lifetimeDialog.value = false
    $q.notify({ type: 'positive', message: 'Conquista atualizada!' })
  } catch (e) {
    $q.notify({ type: 'negative', message: apiError(e, 'Erro ao salvar a conquista.') })
  } finally {
    savingLifetime.value = false
  }
}

// Marcos (timeline livre + drawer completo)
const milestoneDrawerOpen = ref(false)
const activeMilestone = ref(null)
const savingMilestone = ref(false)
const milestoneDrawerDocuments = computed(() => props.documents.filter(d => d.milestone && d.milestone === activeMilestone.value?.id))

function openMilestoneDrawer(m) {
  activeMilestone.value = { ...m, links:[...(m.links || [])] }
  milestoneDrawerOpen.value = true
}

function openNewMilestone() {
  activeMilestone.value = { fase: client.value.fase, titulo: '', data: today(), categoria: 'outro', descricao: '', ordem: 0, links: [] }

  milestoneDrawerOpen.value = true
}

async function saveMilestoneDrawer() {
  if (savingMilestone.value) return
  savingMilestone.value = true
  try {
    if (activeMilestone.value.id) {
      await KrivusService.updateMilestone(client.value.slug, activeMilestone.value.id, activeMilestone.value)
    } else {
      await KrivusService.createMilestone(client.value.slug, activeMilestone.value)
    }
    milestoneDrawerOpen.value = false
    emit('refresh')
    $q.notify({ type: 'positive', message: 'Marco salvo!' })
  } catch (e) {
    $q.notify({ type: 'negative', message: apiError(e, 'Erro ao salvar marco.') })
  } finally {
    savingMilestone.value = false
  }
}

function confirmDeleteMilestone() {
  $q.dialog({
    title: 'Excluir marco',
    message: `Excluir "${activeMilestone.value.titulo}"? Esta ação não pode ser desfeita.`,
    cancel: { label: 'Cancelar', flat: true },
    ok: { label: 'Excluir', color: 'negative' }, persistent: true,
  }).onOk(async () => {
    savingMilestone.value = true
    try {
      await KrivusService.deleteMilestone(client.value.slug, activeMilestone.value.id)
      milestoneDrawerOpen.value = false
      emit('refresh')
      $q.notify({ type: 'positive', message: 'Marco excluído.' })
    } catch (e) {
      $q.notify({ type: 'negative', message: apiError(e, 'Não foi possível excluir o marco.') })
    } finally {
      savingMilestone.value = false
    }
  })
}

const newLinkDialog = ref(false)
const newLink = ref({ titulo: '', url: '' })
function openNewLink() { newLink.value = { titulo: '', url: '' }; newLinkDialog.value = true }
function validLink(value) {
  const url = value?.trim()
  try {
    if (safeLink(url) && !/\s/.test(url) && new URL(url).hostname) return true
  } catch {
    return 'Confira o endereço do link.'
  }
  return 'Use um link completo iniciado por https://.'
}

function addLink() {
  if (!activeMilestone.value.links) activeMilestone.value.links = []
  activeMilestone.value.links.push({ titulo: newLink.value.titulo.trim(), url: newLink.value.url.trim() })
  newLinkDialog.value = false
}
function removeLink(idx) { activeMilestone.value.links.splice(idx, 1) }

// Tarefas
const newTaskDialog = ref(false)
const newTask = ref({ titulo: '', prazo: '' })
const savingTask = ref(false)
const busyTask = ref(null)

function openNewTask() {
  quickDates.value = datesFromToday()
  newTask.value = { titulo: '', prazo: '', responsavel_label: '' }
  newTaskDialog.value = true
}

async function saveTask() {
  if (savingTask.value) return
  savingTask.value = true
  try {
    await KrivusService.createTask(client.value.slug, { ...newTask.value, prazo: newTask.value.prazo || null, fase:client.value.fase })
    emit('refresh')
    newTaskDialog.value = false
    $q.notify({ type: 'positive', message: 'Tarefa criada!' })
  } catch (e) {
    $q.notify({ type: 'negative', message: apiError(e, 'Erro ao criar tarefa.') })
  } finally {
    savingTask.value = false
  }
}

async function toggleTask(task, concluida) {
  if (busyTask.value) return
  if (concluida) return emit('complete',task)
  busyTask.value = task.id
  try {
    await KrivusService.updateTask(client.value.slug, task.id, { concluida })
    emit('refresh')
  } catch (e) {
    $q.notify({ type: 'negative', message: apiError(e, 'Não foi possível reabrir a tarefa.') })
  } finally {
    busyTask.value = null
  }
}

function confirmRemove(type, item) {
  const task = type === 'tarefa'
  if (item.decisao || item.concluida || item.tarefa_id) return
  $q.dialog({
    title: 'Excluir ' + type + '?',
    message: task ? item.titulo : item.descricao.slice(0, 140),
    cancel: { label: 'Cancelar', flat: true },
    ok: { label: 'Excluir', color: 'negative' },
  }).onOk(async () => {
    if (task) busyTask.value = item.id
    try {
      if (task) await KrivusService.deleteTask(client.value.slug, item.id)
      else await KrivusService.deleteInteraction(client.value.slug, item.id)
      emit('refresh')
      $q.notify({ type: 'positive', message: task ? 'Tarefa excluída.' : 'Interação excluída.' })
    } catch (e) {
      $q.notify({ type: 'negative', message: apiError(e, 'Não foi possível excluir a ' + type + '.') })
    } finally {
      if (task) busyTask.value = null
    }
  })
}

// Interações
const newInteractionDialog = ref(false)
const newInteraction = ref({ tipo: 'nota', data: '', descricao: '' })
const savingInteraction = ref(false)

function openNewInteraction() {
  newInteraction.value = { fase: client.value.fase, tipo: 'nota', data: today(), descricao: '' }
  newInteractionDialog.value = true
}

async function saveInteraction() {
  if (savingInteraction.value) return
  savingInteraction.value = true
  try {
    await KrivusService.createInteraction(client.value.slug, newInteraction.value)
    emit('refresh')
    newInteractionDialog.value = false
    $q.notify({ type: 'positive', message: 'Interação registrada!' })
  } catch (e) {
    $q.notify({ type: 'negative', message: apiError(e, 'Erro ao registrar interação.') })
  } finally {
    savingInteraction.value = false
  }
}

async function openLinkedSection() {
  const task = route.query.task
  if (!task) {
    const requested = route.query.secao
    section.value = sections.value.some(item => item.id === requested) ? requested : 'tarefas'
    return
  }
  section.value = 'tarefas'
  await nextTick()
  document.getElementById('tarefa-' + task)?.focus()
}
watch([() => route.query.task, () => route.query.secao], openLinkedSection)
watch(() => props.tasks, () => {
  if (route.query.task && section.value === 'tarefas') openLinkedSection()
}, { flush: 'post' })

onMounted(openLinkedSection)

watch(() => JSON.stringify([client.value.slug, client.value.ml_accounts, client.value.shopee_accounts, client.value.data_inicio]), (_, previous, cleanup) => {
  let active = true
  cleanup(() => { active = false })
  statsLoaded.value = false
  timeseries.value = []
  if (!(client.value.ml_accounts?.length || client.value.shopee_accounts?.length)) {
    if (!hasBadges.value && section.value === 'indicadores') section.value = 'tarefas'
    return
  }

  const slug = client.value.slug
  statsPending.value = true
  KrivusService.getClientStats(slug, 30).then(({ data }) => {
    if (!active) return
    stats.value = data
    statsLoaded.value = true
  }).catch(() => {
    if (active) $q.notify({ type: 'warning', message: 'Indicadores indisponíveis.' })
  }).finally(() => { if (active) statsPending.value = false })
  if (client.value.data_inicio) KrivusService.getTimeseries(slug).then(({ data }) => {
    if (active) timeseries.value = data.series
  }).catch(() => {
    if (active) $q.notify({ type: 'warning', message: 'Evolução indisponível.' })
  })
}, { immediate: true })
</script>

<style scoped>
.operation { color: #10283a; overflow-wrap: anywhere; }
.operation-intro { padding: 14px 18px; }
.op-actions, .meta-row, .task-meta, .accounts-checklist, .swatches, .section-header { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.op-actions > :last-child { margin-left: auto; }
.meta-row { gap: 12px 20px; font-size: 13px; color: #50667a; }
.meta-row:not(:empty) { padding-top: 14px; margin-top: 14px; border-top: 1px solid var(--kr-line); }
.meta-item { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }
a.meta-item { color: #087968; text-underline-offset: 3px; }
.meta-item .q-icon, .task-meta .q-icon { font-size: 17px; }
.op-nav { display: flex; flex-wrap: wrap; gap: 8px; margin: 22px 0 14px; }
.op-nav button, .milestone-item, .lifetime-badge, .color-swatch { font: inherit; cursor: pointer; border: 0; color: inherit; }
.op-nav button { display: flex; gap: 7px; align-items: center; min-height: 44px; padding: 8px 14px; border-radius: 12px; background: transparent; font-weight: 700; font-size: 14px; color: #50667a; transition: color .18s, background .18s; }
.op-nav span { border-radius: 6px; font-size: 12px; padding: 2px 6px; background: #e4eaf0; }
.op-nav button:hover { background: #e6edf2; }
.op-nav button[aria-pressed="true"] { color: white; background: #10283a; }
.op-nav button[aria-pressed="true"] span { background: #345166; }
.op-panel { padding: clamp(15px, 2vw, 24px); animation: open-section .22s ease-out; }
@keyframes open-section { from { opacity: .45; transform: translateY(5px); } }
.section-header { justify-content: space-between; margin: 0 0 16px; }
.section-header h2 { font-size: 20px; font-weight: 800; letter-spacing: -.035em; line-height: 1.25; margin: 0; }
.op-empty { color: #50667a; padding: 18px 0 0; margin: 0; border-top: 1px solid var(--kr-line); }
.progress-row { display: flex; align-items: center; gap: 14px; font-size: 13px; color: #50667a; white-space: nowrap; margin-bottom: 15px; }
.progress-row .q-linear-progress { max-width: 190px; }
.task-item, .interaction-item { border-top: 1px solid var(--kr-line); padding: 14px 0; color: #50667a; font-size: 13px; transition: background .18s; }
.task-item { display: flex; gap: 6px; align-items: center; scroll-margin: 82px; }
.task-item:focus { background: #fff3f7; outline: 2px solid #a41e55; border-radius: 8px; }
.task-info { flex: 1; min-width: 0; }
.task-info strong { font-size: 15px; color: #10283a; }
.task-info .task-done { text-decoration: line-through; color: #50667a; }
.task-meta { margin-top: 4px; gap: 5px 16px; }
.late { color: #a41e55; font-weight: 700; }
.task-result, .interaction-desc { white-space: pre-wrap; font-size: 14px; color: #10283a; margin-top: 6px; line-height: 1.6; }
.timeline-wrapper { display: grid; }
.milestone-item { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; background: white; padding: 16px 8px; border-top: 1px solid var(--kr-line); text-align: left; text-transform: none; }
.milestone-item:hover, .task-item:hover, .interaction-item:hover, .doc-item:hover { background: #f5f7fa; }
.milestone-title { flex: 1 1 160px; font-weight: 700; }
.milestone-date, .milestone-docs, .lifetime-date, .doc-meta, .op-sub { font-size: 13px; color: #50667a; }
.lifetime-track { display: grid; gap: 10px; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); }
.lifetime-badge { padding: 14px 6px; border: 1px solid var(--kr-line); border-radius: 14px; background: #fff; transition: transform .18s, border-color .18s; }
.lifetime-badge:hover { transform: translateY(-2px); border-color: #087968; }
.lifetime-icon { width: 42px; height: 42px; border-radius: 50%; background: #eef2f6; color: #50667a; display: grid; place-items: center; margin: 0 auto 8px; }
.lifetime-icon--done { background: #d9f5ed; color: #087968; }
.lifetime-label { display: block; font-size: 14px; font-weight: 750; }
.evolution-chart { width: 100%; min-height: 260px; }

.op-dialog, .edit-dialog, .milestone-drawer { color: #10283a; overflow-wrap: anywhere; }
.op-dialog { width: min(490px, 95vw); }
.edit-dialog { width: min(630px, 95vw); }
.edit-layout { display: flex; flex-direction: column; max-height: 85vh; max-height: 85dvh; }
.edit-client-body { overflow: auto; min-height: 0; border-block: 1px solid #e0e7ed; }
.fields { display: grid; gap: 16px; padding: 20px; grid-template-columns: minmax(0,1fr); }
.form-line { display: grid; gap: 14px; grid-template-columns: repeat(2,minmax(0, 1fr)); align-items: start; }
.edit-client-body > strong { border-top: 1px solid #e0e7ed; padding-top: 16px; }
.tier-editor { background: #f5f7fa; padding: 4px; border-radius: 12px; }
.tier-editor p, .tier-row { padding: 10px; margin: 0 0 8px; font-size: 13px; }
.tier-row { background: white; border-radius: 8px; }
.tier-row .row { margin-bottom: 10px; }
.swatches { gap: 10px; }
.color-swatch { width: 28px; height: 28px; border-radius: 50%; padding: 0; color: white; }
.color-swatch[aria-pressed="true"] { box-shadow: 0 0 0 2px #fff, 0 0 0 4px #10283a; }
.color-swatch:focus-visible { outline: 3px solid #a41e55; outline-offset: 5px; }
.milestone-drawer { width: min(520px, 96vw); height: 100vh; }
.drawer-inner { padding: 22px; }
.drawer-inner .fields { padding: 0; }
.drawer-label, .doc-title { font-weight: 750; }
.doc-list, .link-list { display: grid; gap: 8px; }
.doc-item, .link-item { padding: 10px; border: 1px solid #dbe4eb; border-radius: 10px; }
.doc-item { cursor: pointer; }
.link-anchor { color: #a41e55; }
@media (max-width: 630px) {
  .op-nav { display: grid; grid-template-columns: repeat(2,minmax(0, 1fr)); gap: 5px; }
  .op-nav button { font-size: 13px; padding: 6px 8px; gap: 5px; }
  .op-nav span { margin-left: auto; }
  .op-actions > :last-child { margin-left: 0; }
  .op-actions { gap: 4px; }
  .operation-intro, .drawer-inner, .fields { padding: 14px; }
  .drawer-inner .fields { padding: 0; }
  .milestone-item { gap: 8px; padding-inline: 0; }
  .milestone-title { flex-basis: 100%; order: -1; }
}
@media (max-width: 490px) {
  .form-line { grid-template-columns: minmax(0,1fr); }
  .tier-row .form-line { grid-template-columns: repeat(2,minmax(0,1fr)); gap: 10px; }
  .section-header h2 { font-size: 18px; }
}
@media (max-width: 370px) {
  .op-nav .q-icon { display: none; }
  .tier-row .form-line { grid-template-columns: minmax(0,1fr); }
}
@media (prefers-reduced-motion: reduce) {
  .op-panel { animation: none; }
  .op-nav button, .task-item, .interaction-item, .lifetime-badge { transition: none; transform: none; }
}
</style>
