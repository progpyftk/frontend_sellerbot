/**
 * Catálogo de {{variáveis}} dos templates de documento Krivus.
 *
 * O DocWizard monta o formulário a partir da lista `variables` que o backend
 * extrai do template. Este catálogo só melhora a apresentação (label, tipo de
 * input, agrupamento) — variável desconhecida vira input de texto com label
 * prettificado, então criar um template novo não exige mexer aqui.
 *
 * `auto: true`  -> o backend preenche sozinho, o wizard não pergunta.
 * `clientField` -> valor pré-preenchido do Client e salvo de volta nele
 *                  (preenche uma vez, todo documento futuro herda).
 */

export const VARIABLE_CATALOG = {
  // Auto-preenchidas pelo backend — nunca aparecem no form
  cliente: { auto: true, label: 'Nome do cliente' },
  contrato_origem: { auto: true, label: 'Título do contrato de origem' },
  numero_aditivo: { auto: true, label: 'Número do aditivo' },
  data_hoje: { auto: true, label: 'Data de hoje' },
  logo_cliente: { auto: true, label: 'Logo do cliente' },
  gmv_30d: { auto: true, label: 'GMV (30d)' },
  orders_30d: { auto: true, label: 'Pedidos (30d)' },
  roas: { auto: true, label: 'ROAS' },
  ads_cost_30d: { auto: true, label: 'Gasto Ads (30d)' },
  tiers_tabela: { auto: true, label: 'Faixas de cobrança (histórico)' },
  lifetime_conquistas: { auto: true, label: 'Conquistas de lifetime' },
  razao_social_contratada: { auto: true, label: 'Razão social (Krivus)' },
  cnpj_contratada: { auto: true, label: 'CNPJ (Krivus)' },
  endereco_contratada: { auto: true, label: 'Endereço da Krivus' },
  representante_contratada: { auto: true, label: 'Representante da Krivus' },
  chave_pix: { auto: true, label: 'Chave PIX (Krivus)' },
  cidade_foro: { auto: true, label: 'Cidade do foro' },
  comarca_foro: { auto: true, label: 'Comarca do foro' },

  // Dados do cliente — pré-preenchidos do Client e persistidos de volta
  razao_social_contratante: { label: 'Razão social do cliente', group: 'cliente', clientField: 'razao_social' },
  cnpj_contratante: { label: 'CNPJ do cliente', group: 'cliente', clientField: 'cnpj', hint: '00.000.000/0000-00' },
  endereco_contratante: { label: 'Endereço do cliente', group: 'cliente', clientField: 'endereco' },
  representante_contratante: { label: 'Representante legal do cliente', group: 'cliente', clientField: 'representante_nome' },
  cargo_representante_contratante: { label: 'Cargo do representante', group: 'cliente', clientField: 'representante_cargo' },
  cpf_representante_contratante: { label: 'CPF do representante', group: 'cliente', clientField: 'representante_cpf', hint: '000.000.000-00' },

  // Dados específicos do documento — digitados a cada geração
  mensalidade: { label: 'Mensalidade atual', type: 'currency' },
  nova_mensalidade: { label: 'Nova mensalidade', type: 'currency' },
  dia_vencimento: { label: 'Dia de vencimento', type: 'number', hint: 'De 1 a 28' },
  mes_inicio_novo_valor: { label: 'Primeiro mês do novo valor', type: 'month' },
  data_inicio: { label: 'Início do contrato', type: 'date' },
  data_assinatura_contrato: { label: 'Assinatura do contrato original', type: 'date' },
  data_inicio_alteracao: { label: 'Início da alteração', type: 'date' },
  data_encerramento: { label: 'Último dia de vigência', type: 'date' },
  data_pagamento_saldo: { label: 'Pagamento do saldo', type: 'date' },
  saldo_final: { label: 'Saldo final', type: 'currency' },
  descricao_alteracao: { label: 'Descrição da alteração', type: 'textarea' },
  contas_e_canais: { label: 'Contas e canais atendidos', type: 'textarea' },
  limite_produtos_anuncios: { label: 'Limite de produtos e anúncios' },
  prazo_implantacao_dias: { label: 'Prazo de implantação (dias úteis)', type: 'number' },
  valor_total: { label: 'Valor total', type: 'currency', group: 'documento' },
  valor_diagnostico_setup: { label: 'Valor do diagnóstico + setup', type: 'currency', group: 'documento' },
  valor_implementacao_adicional: { label: 'Valor de implementação adicional', type: 'currency', group: 'documento' },
  valor_recebido: { label: 'Valor recebido', type: 'currency', group: 'documento' },
  prazo_diagnostico_dias: { label: 'Prazo do diagnóstico (dias)', type: 'number', group: 'documento' },
  prazo_setup_dias: { label: 'Prazo do setup (dias)', type: 'number', group: 'documento' },
  forma_pagamento: { label: 'Forma de pagamento', group: 'documento', hint: 'Ex: PIX à vista / 2x no PIX' },
  descricao_servico: { label: 'Descrição do serviço', type: 'textarea', group: 'documento' },
  resumo_diagnostico: { label: 'Resumo do diagnóstico', type: 'textarea', group: 'documento' },

  // Procedimentos (POP): entram no meio de frases, por isso são textos livres
  sistema_gestao: { label: 'Sistema de gestão', hint: 'Ex.: Tiny' },
  responsavel_operacao: { label: 'Responsável pela operação', hint: 'Nome ou cargo' },
  responsavel_contas: { label: 'Responsável pelas contas', hint: 'Nome ou cargo' },
  horario_corte: { label: 'Horário de corte', hint: 'Ex.: 13h' },
  margem_minima: { label: 'Margem mínima', hint: 'Ex.: 15%' },
  limite_tacos: { label: 'Limite de TACOS', hint: 'Ex.: 6%' },
}

/** Etapa do pipeline -> tipo de template gerado ao entrar nela. */
export const STAGE_TEMPLATE_MAP = {
  proposta_enviada: 'proposta',
  contrato_assinado: 'contrato',
  entregue: 'termo_entrega',
  gestao_continua: 'termo_adesao',
}

/** "valor_total" -> "Valor total" (fallback para variável fora do catálogo). */
export function prettifyVariable(name) {
  const label = name.replace(/_/g, ' ')
  return label.charAt(0).toUpperCase() + label.slice(1)
}

/**
 * Separa as variáveis de um template nos grupos que o wizard renderiza.
 * Retorna { clientFields: [...], docFields: [...], autoVars: [...] } onde cada
 * field é { name, label, type, hint, clientField? }.
 */
export function buildWizardFields(templateVariables) {
  const clientFields = []
  const docFields = []
  const autoVars = []

  for (const name of templateVariables || []) {
    const meta = Object.hasOwn(VARIABLE_CATALOG, name) ? VARIABLE_CATALOG[name] : null
    if (meta?.auto) {
      autoVars.push({ name, label: meta.label })
      continue
    }
    const field = {
      name,
      label: meta?.label || prettifyVariable(name),
      type: meta?.type || 'text',
      hint: meta?.hint || '',
      clientField: meta?.clientField || null,
    }
    if (meta?.group === 'cliente') clientFields.push(field)
    else docFields.push(field)
  }

  return { clientFields, docFields, autoVars }
}

export const documentTypes = [
  { label: 'Proposta', value: 'proposta' },
  { label: 'Contrato', value: 'contrato' },
  { label: 'Termo de adesão', value: 'termo_adesao' },
  { label: 'Aditivo', value: 'aditivo' },
  { label: 'Rescisão', value: 'rescisao' },
  { label: 'Termo de entrega', value: 'termo_entrega' },
  { label: 'Recibo de pagamento', value: 'recibo_pagamento' },
  { label: 'Relatório', value: 'relatorio' },
  { label: 'Faturamento e nota fiscal', value: 'nf' },
  { label: 'Procedimento (POP)', value: 'pop' },
  { label: 'Outro', value: 'outro' },
]

export const needsContract = type => ['aditivo', 'rescisao'].includes(type)
export const normalizeSearch = text => (text || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

// Uma revisão pode ter como origem a versão anterior de um contrato já arquivado.
export function contractOptions(documents, originalId) {
  return documents.filter(doc => ['contrato', 'termo_adesao'].includes(doc.tipo) &&
    doc.status === 'finalizado' && (!doc.arquivado || doc.id === originalId))
    .map(doc => ({
      value: doc.id,
      label: doc.titulo + ' · Versão ' + doc.versao + ' · #' + doc.id + (doc.arquivado ? ' (histórico)' : ''),
    }))
}
