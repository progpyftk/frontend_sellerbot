// Cascata GMV → lucro bruto por pedido (ticket CUSTO-14).
//
// O backend materializa a cascata em `ResultadoPedido` e devolve o bloco `resultado` em cada pedido
// (ML e Shopee) e nos KPIs. Aqui só se lê, soma (packs do ML) e rotula — nenhum custo é calculado no
// front. Regras: backend `docs/reference/custo-preparacao-por-pedido.md` §7.

/** Colunas da cascata, na ordem da tela (decisão do dono, 16/11/2026). `sinal` −1 = dedução. */
export const COLUNAS_CASCATA = [
  { chave: 'gmv', rotulo: 'GMV', sinal: 1 },
  { chave: 'imposto', rotulo: 'Imposto', sinal: -1 },
  { chave: 'receita_liquida', rotulo: 'Receita líquida', sinal: 1, subtotal: true },
  { chave: 'taxas', rotulo: 'Taxas', sinal: -1 },
  { chave: 'frete', rotulo: 'Frete', sinal: -1 },
  { chave: 'ads', rotulo: 'Ads', sinal: -1 },
  { chave: 'producao', rotulo: 'Custo de produção', sinal: -1 },
  { chave: 'embalagens', rotulo: 'Embalagens', sinal: -1 },
  { chave: 'produto', rotulo: 'Custo do produto', sinal: -1 },
  { chave: 'lucro_bruto', rotulo: 'Lucro bruto', sinal: 1, subtotal: true },
];

const SOMAVEIS = [
  'gmv', 'imposto', 'receita_liquida', 'taxas', 'frete', 'repasse', 'ads', 'producao', 'embalagens', 'produto',
  'lucro_bruto', 'unidades', 'unidades_sem_custo',
];
const SOMAVEIS_DETALHE = {
  embalagens_detalhe: ['saco', 'etiqueta_identificacao', 'etiqueta_envio', 'stretch', 'por_pedido'],
};

const n = (v) => Number(v || 0);
const arred = (v) => Math.round(v * 100) / 100;

/**
 * Soma blocos `resultado` (pack do ML = vários pedidos numa linha). Bloco nulo é ignorado; se todos
 * forem nulos, devolve `null`. Flags viram "algum" (`some`); frete_detalhe soma chave a chave.
 */
export function somarResultados(blocos) {
  const validos = (blocos || []).filter(Boolean);
  if (!validos.length) return null;
  if (validos.length === 1 && blocos.length === 1) return validos[0];
  const out = { ...validos[0] };
  for (const k of SOMAVEIS) out[k] = arred(validos.reduce((s, b) => s + n(b[k]), 0));
  for (const [grupo, chaves] of Object.entries(SOMAVEIS_DETALHE)) {
    out[grupo] = Object.fromEntries(chaves.map((c) => [c, arred(validos.reduce((s, b) => s + n(b[grupo]?.[c]), 0))]));
  }
  const fretes = {};
  for (const b of validos) {
    for (const [k, v] of Object.entries(b.frete_detalhe || {})) fretes[k] = arred(n(fretes[k]) + n(v));
  }
  out.frete_detalhe = fretes;
  for (const f of ['repasse_estimado', 'ads_parcial', 'custo_incompleto']) out[f] = validos.some((b) => b[f]);
  // MCR-16: pack em promoção se algum sub-pedido estiver; Ads pela tag mais forte (campanha > loja)
  out.em_promocao = validos.some((b) => b.em_promocao);
  out.em_ads = validos.some((b) => b.em_ads === 'campanha') ? 'campanha' : validos.some((b) => b.em_ads === 'loja') ? 'loja' : '';
  out.motivo_custo_incompleto = validos.find((b) => b.motivo_custo_incompleto)?.motivo_custo_incompleto || null;
  out.regime_regular = somarRegimeRegular(validos.map((b) => b.regime_regular));
  out.margem_contribuicao = out.gmv ? out.lucro_bruto / out.gmv : null;
  out.pedidos = validos.length;
  out.parcial = validos.length < blocos.length; // algum pedido do pack sem linha
  return out;
}

/**
 * Rótulo curto do custo incompleto para o painel de vendas (MCR-14): erro de SKU, fora do Tiny ou sem custo.
 * O backend manda `motivo_custo_incompleto` {codigo, texto}; bloco antigo sem motivo cai no genérico.
 */
const ROTULO_CUSTO_INCOMPLETO = { erro_sku: 'erro de SKU', fora_do_tiny: 'fora do Tiny', sem_custo_tiny: 'sem custo no Tiny' };

export function rotuloCustoIncompleto(resultado) {
  if (!resultado?.custo_incompleto) return '';
  return ROTULO_CUSTO_INCOMPLETO[resultado.motivo_custo_incompleto?.codigo] || 'custo incompleto';
}

/** Frase do custo incompleto para o detalhe do pedido; sem motivo, o texto de antes. */
export function textoCustoIncompleto(resultado) {
  if (!resultado?.custo_incompleto) return '';
  const motivo = resultado.motivo_custo_incompleto?.texto;
  const un = `${resultado.unidades_sem_custo} unidade(s) sem custo`;
  return motivo
    ? `${un} — ${motivo}: o custo do produto e o lucro bruto estão incompletos.`
    : `${un} no Tiny: o custo do produto e o lucro bruto estão incompletos.`;
}

/** Bloco da linha da tabela: pack do ML soma os sub-pedidos; o resto usa `row.resultado`. */
export function resultadoDaLinha(row) {
  if (!row) return null;
  if (row._isPack && Array.isArray(row._packOrders)) return somarResultados(row._packOrders.map((o) => o.resultado));
  return row.resultado || null;
}

/** Margem de contribuição em % com 1 casa (`0.2291` → `22.9`); sem GMV, `null`. */
export function margemPct(resultado) {
  if (!resultado || resultado.margem_contribuicao == null) return null;
  return Math.round(Number(resultado.margem_contribuicao) * 1000) / 10;
}

/** Parcela sobre o GMV em % com 1 casa, para o "x% do GMV" das células. */
export function pctDoGmv(valor, resultado) {
  const gmv = n(resultado?.gmv);
  if (!gmv) return null;
  return Math.round((n(valor) / gmv) * 1000) / 10;
}

const ROTULOS_FRETE = {
  frete_vendedor: 'Frete pago pelo vendedor',
  credito_flex: 'Crédito Flex (ML)',
  cupom_vendedor: 'Cupom do vendedor',
  logistica: 'Logística (Shopee)',
  rebate_shopee: 'Rebate de frete Shopee',
  entrega_propria: 'Entrega própria (Entrega Direta)',
};

/** Linhas do tooltip do frete: [rótulo, valor] dos componentes que não são zero. */
export function linhasFrete(resultado) {
  return Object.entries(resultado?.frete_detalhe || {})
    .filter(([, v]) => n(v) !== 0)
    .map(([k, v]) => [ROTULOS_FRETE[k] || k, n(v)]);
}

const ROTULOS_EMBALAGEM = {
  saco: 'Saco',
  etiqueta_identificacao: 'Etiqueta de identificação',
  etiqueta_envio: 'Etiqueta de envio',
  stretch: 'Stretch',
  por_pedido: 'Valor por pedido',
};

/** Linhas do tooltip das embalagens: [rótulo, valor] dos insumos usados no pedido. */
export function linhasEmbalagens(resultado) {
  return Object.entries(resultado?.embalagens_detalhe || {})
    .filter(([, v]) => n(v) !== 0)
    .map(([k, v]) => [ROTULOS_EMBALAGEM[k] || k, n(v)]);
}

/** `0.0945` → `9,45%`. */
export function formatAliquota(aliquota) {
  if (aliquota == null) return '—';
  return `${(Number(aliquota) * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}

/** `AAAA-MM-DD` → `DD/MM`. */
export function formatDiaMes(iso) {
  if (!iso) return '—';
  const [, m, d] = String(iso).split('-');
  return `${d}/${m}`;
}

const MOTIVOS = {
  fora_do_estudo: 'Margem ainda não configurada para este login: informe a alíquota efetiva em Parâmetros da margem.',
  sem_cnpj: 'A conta não está ligada a um CNPJ: cadastre o CNPJ em Parâmetros da margem.',
  regime_nao_declarado: 'O regime tributário deste CNPJ não foi declarado: escolha o regime em Parâmetros da margem.',
  regime_nao_suportado:
    'CNPJ fora do Simples Nacional: a margem de Lucro Presumido e Real ainda não é calculada.',
  sem_aliquota: 'Este CNPJ está sem alíquota efetiva na data da venda: informe-a em Parâmetros da margem.',
  nao_e_venda: 'Pedido cancelado ou não pago: não entra na cascata.',
  antes_da_base: 'Venda anterior a 01/01/2026, início da base de custo.',
  pendente:
    'Venda ainda não calculada: o resultado é recalculado a cada 2 horas (com o Ads do dia) e no sync diário de pedidos.',
};

/** Motivos que se resolvem na aba "Parâmetros da margem" (MCS-7): o "—" vira link para ela. */
const MOTIVOS_DE_CONFIGURACAO = new Set(['fora_do_estudo', 'sem_cnpj', 'regime_nao_declarado', 'sem_aliquota']);

/** Rota da aba de parâmetros da margem no Financeiro. */
export const ROTA_PARAMETROS_MARGEM = { name: 'financeiro', params: { aba: 'parametros-margem' } };

/** Texto do "—" quando o pedido não tem cascata (`resultado_motivo` da API). */
export function textoMotivo(motivo) {
  return MOTIVOS[motivo] || MOTIVOS.pendente;
}

/** O "—" deste motivo some configurando a margem? */
export function motivoPedeConfiguracao(motivo) {
  return MOTIVOS_DE_CONFIGURACAO.has(motivo);
}

/** De onde veio a alíquota do pedido (`resultado.origens.aliquota`). */
export function rotuloOrigemImposto(origem) {
  if (origem === 'digitada') return 'alíquota digitada';
  if (origem === 'pgdas') return 'PGDAS';
  return '';
}

/** De onde veio produção/embalagem do pedido (`resultado.origens.producao|embalagem`). */
export function rotuloOrigemCustoPedido(origem) {
  if (origem === 'simples') return 'valor por pedido';
  if (origem === 'detalhado') return 'detalhado';
  if (origem === 'sem_valor') return 'não informado';
  return '';
}

/** Motivo da linha: pack do ML usa o primeiro sub-pedido sem resultado. */
export function motivoDaLinha(row) {
  if (!row) return null;
  if (row._isPack && Array.isArray(row._packOrders)) {
    return row._packOrders.find((o) => !o.resultado)?.resultado_motivo || null;
  }
  return row.resultado_motivo || null;
}

const COLS_RESUMO = ['gmv', 'imposto', 'receita_liquida', 'taxas', 'frete', 'ads', 'custo_mao_de_obra', 'custo_embalagens', 'custo_produto', 'lucro_bruto']

/**
 * Soma as linhas de `/api/financeiro/resultado-pedidos/resumo/` das contas selecionadas.
 * `contas` vazio = todas; `canais` limita a 'ml' / 'shopee'. Devolve o formato dos KPIs da cascata
 * (mesmas chaves de `CascataKpis`) e a série diária (para sparkline), ou `null` sem linhas.
 */
export function agregarCascata(linhas, { contas = [], canais = ['ml', 'shopee'] } = {}) {
  const sel = new Set(contas)
  const filtradas = (linhas || []).filter((l) => canais.includes(l.canal) && (!sel.size || sel.has(l.conta)))
  if (!filtradas.length) return null
  const t = { pedidos: 0, pedidos_custo_incompleto: 0 }
  for (const c of COLS_RESUMO) t[c] = 0
  const dias = {}
  for (const l of filtradas) {
    t.pedidos += l.pedidos || 0
    t.pedidos_custo_incompleto += l.pedidos_custo_incompleto || 0
    for (const c of COLS_RESUMO) t[c] += Number(l[c] || 0)
    if (l.data) {
      const d = (dias[l.data] ||= { data: l.data, gmv: 0, imposto: 0, lucro_bruto: 0, ads: 0, pedidos: 0 })
      d.gmv += Number(l.gmv || 0); d.imposto += Number(l.imposto || 0); d.lucro_bruto += Number(l.lucro_bruto || 0)
      d.ads += Number(l.ads || 0); d.pedidos += l.pedidos || 0
    }
  }
  for (const c of COLS_RESUMO) t[c] = arred(t[c])
  // nomes da faixa de KPIs (CascataKpis): produção/embalagens/produto
  t.producao = t.custo_mao_de_obra
  t.embalagens = t.custo_embalagens
  t.produto = t.custo_produto
  t.preparacao = arred(t.custo_mao_de_obra + t.custo_embalagens)
  t.margem_contribuicao = t.gmv ? t.lucro_bruto / t.gmv : null
  t.lucro_bruto_medio = t.pedidos ? arred(t.lucro_bruto / t.pedidos) : null
  t.diario = Object.values(dias)
    .map((d) => ({ ...d, gmv: arred(d.gmv), imposto: arred(d.imposto), lucro_bruto: arred(d.lucro_bruto), ads: arred(d.ads) }))
    .sort((a, b) => a.data.localeCompare(b.data))
  return t
}

/** Variação % entre dois valores (para o delta dos cards); sem base, `null`. */
export function variacaoPct(atual, anterior) {
  if (anterior == null || !Number(anterior) || atual == null) return null
  return ((Number(atual) - Number(anterior)) / Math.abs(Number(anterior))) * 100
}

/** `{ 'AAAA-MM-DD|conta': linha }` das linhas do resumo, para o detalhe por conta de cada dia. */
export function indicePorDiaConta(linhas) {
  return Object.fromEntries((linhas || []).filter((l) => l.data).map((l) => [`${l.data}|${l.conta}`, l]))
}

/** Margem (lucro bruto ÷ GMV) em texto `12,3%`; sem GMV, `—`. */
export function margemTexto(lucro, gmv) {
  return Number(gmv) ? `${((Number(lucro) / Number(gmv)) * 100).toFixed(1).replace('.', ',')}%` : '—'
}

// ── Filtro por margem de contribuição (CUSTO-15) ───────────────────────────
// A API guarda a margem como fração do GMV; a tela trabalha em %.
export const FAIXAS_MARGEM = [
  { label: 'Negativa', min: null, max: 0 },
  { label: '0 a 10%', min: 0, max: 10 },
  { label: '10 a 20%', min: 10, max: 20 },
  { label: '20 a 30%', min: 20, max: 30 },
  { label: '30% ou mais', min: 30, max: null },
]

const _num = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v))

/** Parâmetros `margem_contribuicao__gte/lte` (fração) a partir de mínimo/máximo em %. */
export function paramsMargem(minPct, maxPct) {
  const p = {}
  const min = _num(minPct)
  const max = _num(maxPct)
  if (min !== null) p.margem_contribuicao__gte = +(min / 100).toFixed(6)
  if (max !== null) p.margem_contribuicao__lte = +(max / 100).toFixed(6)
  return p
}

/** Texto da faixa para o índice de filtros: "10% → 20%", "… → 0%". */
export function textoFaixaMargem(minPct, maxPct) {
  const fmt = (v) => `${String(v).replace('.', ',')}%`
  const min = _num(minPct)
  const max = _num(maxPct)
  if (min === null && max === null) return ''
  return `${min === null ? '…' : fmt(min)} → ${max === null ? '∞' : fmt(max)}`
}

/** A faixa pré-definida que corresponde ao mínimo/máximo atuais (para destacar o chip). */
export function faixaAtiva(minPct, maxPct) {
  const min = _num(minPct)
  const max = _num(maxPct)
  return FAIXAS_MARGEM.find((f) => f.min === min && f.max === max) || null
}

/**
 * Margem de contribuição → custo fixo → lucro operacional → empréstimo → sobra de caixa (CUSTO-11)
 * → retirada dos sócios → sobra final (MCS-10). A retirada é distribuição de lucro, não despesa: sai depois
 * da sobra de caixa, nunca da margem.
 *
 * O custo fixo é um cadastro por login (todas as empresas do login). Quando a cascata é parte do total
 * (contas/marketplaces filtrados ou uma empresa), ele é ponderado pelo GMV: `cascata.gmv ÷ gmvTotal`.
 * Valores considerando empresa do Simples Nacional.
 */
export function resultadoOperacao(cascata, custoFixo, gmvTotal) {
  if (!cascata || !custoFixo) return null
  const gmv = Number(cascata.gmv || 0)
  const peso = gmvTotal ? Math.min(1, gmv / gmvTotal) : 1
  const margem = Number(cascata.lucro_bruto || 0)
  const fixo = arred(Number(custoFixo.operacional || 0) * peso)
  const emprestimo = arred(Number(custoFixo.financeiro || 0) * peso)
  const retirada = arred(Number(custoFixo.retirada || 0) * peso)
  const lucroOperacional = arred(margem - fixo)
  const sobra = arred(lucroOperacional - emprestimo)
  const sobraFinal = arred(sobra - retirada)
  const pct = (v) => (gmv ? v / gmv : null)
  return {
    gmv, peso, pedidos: cascata.pedidos || 0,
    margem_contribuicao: margem, margem_pct: pct(margem),
    custo_fixo: fixo, custo_fixo_pct: pct(fixo),
    custo_fixo_por_pedido: cascata.pedidos ? arred(fixo / cascata.pedidos) : null,
    lucro_operacional: lucroOperacional, lucro_operacional_pct: pct(lucroOperacional),
    emprestimo, emprestimo_pct: pct(emprestimo),
    sobra_caixa: sobra, sobra_caixa_pct: pct(sobra),
    retirada, retirada_pct: pct(retirada),
    sobra_final: sobraFinal, sobra_final_pct: pct(sobraFinal),
  }
}

/** GMV de todas as linhas do resumo (todas as contas e canais): base da ponderação do custo fixo. */
export function gmvTotalResumo(linhas) {
  return arred((linhas || []).reduce((s, l) => s + Number(l.gmv || 0), 0))
}

/** Atalhos de período das telas de pedidos (CUSTO-16); `dias` 0 = hoje, 1 = ontem, 'mes' = este mês. */
export const ATALHOS_PERIODO = [
  { label: 'Hoje', dias: 0 },
  { label: 'Ontem', dias: 1 },
  { label: 'Últimos 7 dias', dias: 7 },
  { label: 'Últimos 30 dias', dias: 30 },
  { label: 'Este mês', dias: 'mes' },
]

/**
 * Rótulo do período filtrado para os cards (CUSTO-16): "Hoje", "Ontem", "Últimos 7 dias", "Este mês",
 * "01/11 – 15/11" ou "Todo o período". Aceita `AAAA-MM-DD` ou `AAAA-MM-DDTHH:MM`; `agora` é para teste.
 */
// Data local (navegador, Brasília) em YYYY-MM-DD: o "hoje" dos cards de Vendas e Pedidos (CUSTO-16)
export function diaLocalIso(agora = new Date()) {
  return agora.getFullYear() + '-' + String(agora.getMonth() + 1).padStart(2, '0') + '-' + String(agora.getDate()).padStart(2, '0')
}

export function textoPeriodo(de, ate, agora = new Date()) {
  const dia = (v) => (v ? String(v).slice(0, 10) : null)
  const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
  const menos = (n) => { const d = new Date(agora); d.setDate(d.getDate() - n); return iso(d) }
  const ddmm = (v) => v.slice(8, 10) + '/' + v.slice(5, 7)
  const a = dia(de), b = dia(ate), hoje = iso(agora)
  if (!a && !b) return 'Todo o período'
  if (a && b) {
    if (a === b) return a === hoje ? 'Hoje' : a === menos(1) ? 'Ontem' : ddmm(a)
    if (b === hoje) {
      if (a === menos(7)) return 'Últimos 7 dias'
      if (a === menos(30)) return 'Últimos 30 dias'
      if (a === hoje.slice(0, 8) + '01') return 'Este mês'
    }
    return `${ddmm(a)} – ${ddmm(b)}`
  }
  return a ? `Desde ${ddmm(a)}` : `Até ${ddmm(b)}`
}


// --------------------------------------------------------------------------- Lucro Real e Presumido (MCR-9)
//
// Projeção pelas regras de 2027 (contrato MCR-2): o imposto é ICMS + CBS + IBS e cada custo tem crédito. As colunas
// mostram o **líquido** (bruto − crédito), que é o que fecha no lucro bruto; o bruto, o crédito e a origem ficam no
// detalhe. Fonte: bloco `regime_regular` do backend.

export const AVISO_PROJECAO =
  'Projeção pelas regras de 2027 (CBS 11,2% + IBS 0,1%, ICMS integral) · estimativa gerencial, não substitui a apuração.'

/** Chave da coluna da cascata → chave em `regime_regular.liquidos` / `creditos`. */
const CHAVE_CREDITO = { taxas: 'taxas', frete: 'frete', ads: 'ads', embalagens: 'embalagens', produto: 'produto' }

/** Valor que a coluna mostra: no Real/Presumido, o líquido do crédito; no Simples, o valor de sempre. */
export function valorColuna(resultado, chave) {
  const liq = resultado?.regime_regular?.liquidos
  if (liq && liq[chave] != null) return Number(liq[chave])
  return Number(resultado?.[chave] || 0)
}

/** Crédito de uma coluna no Real/Presumido (produto = ICMS + CBS/IBS); 0 fora dele. */
export function creditoColuna(resultado, chave) {
  const c = resultado?.regime_regular?.creditos
  if (!c) return 0
  if (chave === 'produto') return Number(c.produto_icms || 0) + Number(c.produto_cbs_ibs || 0)
  return Number(c[CHAVE_CREDITO[chave]] || 0)
}

/** Linhas do detalhe de crédito de uma coluna: bruto pago, crédito e líquido. Vazio fora do Real/Presumido. */
export function linhasCredito(resultado, chave) {
  const rr = resultado?.regime_regular
  if (!rr || (!(chave in CHAVE_CREDITO) && chave !== 'producao')) return []
  if (chave === 'producao') return [['Sem crédito (folha / valor do usuário)', 'MCR-2 D6']]
  const bruto = Number(resultado[chave] || 0)
  const linhas = [['Bruto (pago)', bruto]]
  if (chave === 'produto') {
    linhas.push(['(−) Crédito de ICMS', -Number(rr.creditos?.produto_icms || 0)])
    linhas.push(['(−) Crédito de CBS/IBS', -Number(rr.creditos?.produto_cbs_ibs || 0)])
  } else {
    linhas.push(['(−) Crédito de CBS/IBS', -creditoColuna(resultado, chave)])
  }
  linhas.push(['Líquido', valorColuna(resultado, chave)])
  return linhas
}

const ROTULO_ORIGEM_ICMS = { nfe: 'NF-e de saída', regra: 'regra UF × UF (estimativa)' }

/** Linhas do imposto no Real/Presumido: ICMS (próprio, DIFAL, FCP), CBS e IBS, e a origem do ICMS. */
export function linhasImpostoRegular(resultado) {
  const rr = resultado?.regime_regular
  if (!rr) return []
  const linhas = [['ICMS próprio', Number(rr.icms_proprio || 0)]]
  if (Number(rr.icms_difal)) linhas.push(['DIFAL', Number(rr.icms_difal)])
  if (Number(rr.icms_fcp)) linhas.push(['FCP', Number(rr.icms_fcp)])
  linhas.push(['CBS', Number(rr.cbs || 0)], ['IBS', Number(rr.ibs || 0)])
  if (rr.origem_icms) linhas.push(['Origem do ICMS', ROTULO_ORIGEM_ICMS[rr.origem_icms] || rr.origem_icms])
  return linhas
}

/** Soma os blocos `regime_regular` de um pack do ML; `null` se nenhum tiver. */
export function somarRegimeRegular(blocos) {
  const validos = (blocos || []).filter(Boolean)
  if (!validos.length) return null
  const soma = (f) => arred(validos.reduce((s, b) => s + n(f(b)), 0))
  const grupo = (g) => Object.fromEntries(Object.keys(validos[0][g] || {}).map((k) => [k, soma((b) => b[g]?.[k])]))
  const out = { ...validos[0], creditos: grupo('creditos'), liquidos: grupo('liquidos') }
  for (const k of ['valor_operacao', 'icms', 'icms_proprio', 'icms_difal', 'icms_fcp', 'cbs', 'ibs']) out[k] = soma((b) => b[k])
  return out
}


// --------------------------------------------------------------------------- Tags da venda (MCR-16)

/** Tags do anúncio no dia da venda: promoção (vendido abaixo do preço cheio) e Ads (campanha ou Ads da loja). */
export function tagsDaVenda(resultado) {
  if (!resultado) return []
  const tags = []
  if (resultado.em_promocao) {
    tags.push({ chave: 'promocao', rotulo: 'Promoção', icone: 'local_offer', dica: 'Vendido abaixo do preço cheio do anúncio (promoção ativa na hora da venda).' })
  }
  if (resultado.em_ads === 'campanha') {
    tags.push({ chave: 'ads', rotulo: 'Ads', icone: 'campaign', dica: 'O anúncio estava em campanha de Ads com gasto no dia: esta venda recebe o rateio do Ads.' })
  } else if (resultado.em_ads === 'loja') {
    tags.push({ chave: 'ads_loja', rotulo: 'Ads loja', icone: 'campaign', dica: 'Ads da loja Shopee (GMV Max) no dia: anuncia a loja inteira, e o gasto é rateado entre todas as vendas da loja.' })
  }
  return tags
}
