// As abas do Módulo Financeiro/Contábil (ticket FIN-14).
//
// A lista mora aqui — e não dentro do template — para que a aba seja **dado testável**: o
// id que aparece na URL, o rótulo, a onda do plano que a preenche e o endpoint do backend
// que vai alimentá-la. Nesta primeira onda só a aba de extratos tem tela; as outras dizem
// qual onda as preenche, em vez de mostrar número inventado.
//
// A ordem é a da leitura do negócio: primeiro o resultado (visão geral e marketplace),
// depois os demonstrativos, depois os tributos e a conciliação, e os extratos por último.

export const ABAS_FINANCEIRO = [
  {
    id: 'visao-geral',
    label: 'Visão geral',
    icone: 'insights',
    onda: 'FIN-14b',
    endpoint: '/api/financeiro/contabil/resumo/',
    descricao: 'Margem de contribuição e o resumo dos três demonstrativos.',
    disponivel: true,
  },
  {
    id: 'marketplace',
    label: 'Marketplace',
    icone: 'storefront',
    onda: 'FIN-14b',
    endpoint: '/api/financeiro/contabil/resumo/',
    descricao: 'A DRE-Aproximada por canal, corrigida (absorve a aba antiga do dashboard).',
    disponivel: true,
  },
  {
    id: 'margem',
    label: 'Margem de contribuição',
    icone: 'calculate',
    onda: 'DRE-23',
    endpoint: '/api/financeiro/margens/',
    descricao: 'A cascata da MC por data, CNPJ (um ou o grupo), marketplace e produto.',
    disponivel: true,
  },
  {
    id: 'parametros-margem',
    label: 'Parâmetros da margem',
    icone: 'tune',
    onda: 'MCS-7',
    endpoint: '/api/financeiro/parametros-margem/',
    descricao: 'Regime, alíquota efetiva, produção/processamento e embalagem por CNPJ, com vigência.',
    disponivel: true,
  },
  {
    id: 'dre',
    label: 'DRE',
    icone: 'stacked_line_chart',
    onda: 'FIN-14c',
    endpoint: '/api/financeiro/contabil/dre/',
    descricao: 'DRE gerencial (leiaute da planilha do dono, Global/Dose/Casa por mês) e a cascata contábil.',
    disponivel: true,
  },
  {
    id: 'balanco',
    label: 'Balanço',
    icone: 'account_balance',
    onda: 'FIN-14c',
    endpoint: '/api/financeiro/contabil/balanco/',
    descricao: 'Ativo = Passivo + PL com o resíduo explícito.',
    disponivel: true,
  },
  {
    id: 'dfc',
    label: 'DFC',
    icone: 'waterfall_chart',
    onda: 'FIN-14d',
    endpoint: '/api/financeiro/contabil/dfc/',
    descricao: 'Fluxo de caixa gerencial por conta, empresa e Global (leiaute da planilha) e o contábil indireto/direto.',
    disponivel: true,
  },
  {
    id: 'caixa',
    label: 'Caixa',
    icone: 'savings',
    onda: 'FIN-61',
    endpoint: '/api/financeiro/projecao-caixa/',
    descricao: 'Projeção do caixa dia a dia e mês a mês, alerta de estrangulamento, reserva e investimentos.',
    disponivel: true,
  },
  {
    id: 'estoque',
    label: 'Estoque pago',
    icone: 'inventory_2',
    onda: 'INV-9',
    endpoint: '/api/erps/inventario/pago-aberto/',
    descricao: 'Estoque parado (galpão + Full) e quanto dele já foi pago ou está em aberto nos fornecedores, semana a semana.',
    disponivel: true,
  },
  {
    id: 'tributos',
    label: 'Tributos',
    icone: 'receipt_long',
    onda: 'FIN-14d',
    endpoint: '/api/financeiro/contabil/tributos/',
    descricao: 'Apuração × contador, com a diferença classificada.',
    disponivel: true,
  },
  {
    id: 'cenarios',
    label: 'Cenários e termômetros',
    icone: 'thermostat',
    onda: 'FIN-14d',
    endpoint: '/api/financeiro/contabil/cenarios/',
    descricao: 'Simples × Presumido × Real, alíquota efetiva e cenários de 2027.',
    disponivel: true,
  },
  {
    id: 'conciliacao',
    label: 'Conciliação',
    icone: 'compare_arrows',
    onda: 'FIN-14e',
    endpoint: '/api/financeiro/contabil/conciliacao/',
    descricao: 'O que o sistema apura × o demonstrativo do contador.',
    disponivel: true,
  },
  {
    id: 'despesas',
    label: 'Despesas',
    icone: 'receipt',
    onda: 'FINT-9',
    endpoint: '/api/financeiro/despesas/lancamentos/',
    descricao: 'As despesas personalizáveis do DRE — criar, editar na célula e excluir.',
    disponivel: true,
  },
  {
    id: 'livro',
    label: 'Livro',
    icone: 'menu_book',
    onda: 'FINT-10',
    endpoint: '/api/financeiro/contabil/lancamentos/',
    descricao: 'As partidas do livro e o plano de contas — a origem de cada número do DRE.',
    disponivel: true,
  },
  {
    id: 'extratos',
    label: 'Bancos e extratos',
    icone: 'account_balance_wallet',
    onda: 'FIN-14a',
    endpoint: '/api/financeiro/bancos/',
    descricao: 'Contas, sincronização e classificação das linhas.',
    disponivel: true,
  },
];

export const ABA_PADRAO = 'visao-geral';

/** A aba existe? Devolve o id normalizado ou `null` — a tela decide o que fazer com o inválido. */
export function abaValida(id) {
  const alvo = String(id ?? '').trim().toLowerCase();
  return ABAS_FINANCEIRO.some((aba) => aba.id === alvo) ? alvo : null;
}

/** Em "Todos os clientes" ficam só as abas de venda e margem; caixa, DRE, DFC e o resto são de cada cliente (ACS-3). */
const ABAS_DA_VISAO_GLOBAL = ['marketplace', 'margem'];
export function abasVisiveis(global) {
  return global ? ABAS_FINANCEIRO.filter((aba) => ABAS_DA_VISAO_GLOBAL.includes(aba.id)) : ABAS_FINANCEIRO;
}

/** As abas que já têm tela nesta onda (as demais mostram o que as preenche). */
export function abasDisponiveis() {
  return ABAS_FINANCEIRO.filter((aba) => aba.disponivel).map((aba) => aba.id);
}

export function abaPorId(id) {
  const alvo = abaValida(id);
  return alvo ? ABAS_FINANCEIRO.find((aba) => aba.id === alvo) : null;
}
