// Livro caixa (ticket FIN-62) — leitura pura do `GET /api/financeiro/projecao-caixa/livro/`.
//
// Pergunta do dono: "onde o caixa foi embora, e por quê?". O backend entrega tudo somado — saldo de cada dia,
// entradas e saídas, motivos, blocos da ponte, maior queda; aqui só se escolhe período, rotula e filtra.

import { dataBr, rotuloMes } from 'src/utils/projecaoCaixa'

export const TIPOS = {
  operacao: { rotulo: 'Operação', descricao: 'vendas menos custos e despesas do dia a dia', cor: '#0f766e' },
  financiamento: { rotulo: 'Empréstimos e retiradas', descricao: 'crédito recebido, parcelas e retiradas dos sócios', cor: '#7c3aed' },
  investimento: { rotulo: 'Investimentos', descricao: 'imobilizado: veículo, máquinas, equipamentos', cor: '#0369a1' },
  sem_classificacao: { rotulo: 'Sem classificação', descricao: 'saiu e ninguém disse o porquê', cor: '#b45309' },
}

const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Períodos prontos, a partir de `hoje` (ISO). O backend corta em hoje e valida o tamanho. */
export function periodosDoLivro(hoje) {
  const [a, m, d] = String(hoje).split('-').map(Number)
  const h = new Date(a, m - 1, d)
  const mesesAtras = (n) => iso(new Date(h.getFullYear(), h.getMonth() - n, 1))
  return [
    { id: '12m', rotulo: '12 meses', de: mesesAtras(11), ate: iso(h) },
    { id: 'ano', rotulo: `${a}`, de: `${a}-01-01`, ate: iso(h) },
    { id: '6m', rotulo: '6 meses', de: mesesAtras(5), ate: iso(h) },
    { id: '3m', rotulo: '3 meses', de: mesesAtras(2), ate: iso(h) },
  ]
}

/** `2026-03-15` → `15/03/26` (o período passa de um ano: o dia sozinho confunde). */
export function rotuloDiaCurto(data) {
  const [a, m, d] = String(data || '').split('-')
  return a && m && d ? `${d}/${m}/${a.slice(2)}` : data || '—'
}

/** Série do gráfico: o saldo do fim de cada dia e o mínimo da política. */
export function serieDoLivro(livro = {}, saldoMinimo = null) {
  const dias = livro?.dias || []
  const minimo = saldoMinimo === null || saldoMinimo === undefined ? null : Number(saldoMinimo)
  return {
    rotulos: dias.map((d) => rotuloDiaCurto(d.data)),
    series: [
      {
        id: 'saldo',
        rotulo: 'Saldo do fim do dia (extratos)',
        cor: '#0f766e',
        valores: dias.map((d) => (d.saldo_fim === null || d.saldo_fim === undefined ? null : Number(d.saldo_fim))),
      },
    ],
    minimo: minimo === null || Number.isNaN(minimo) ? [] : dias.map(() => minimo),
  }
}

/** O bloco de um mês ou da queda (`por_tipo`), `null` quando não teve movimento. */
export function bloco(porTipo = [], tipo) {
  return (porTipo || []).find((b) => b.tipo === tipo) || null
}

/**
 * A ponte da maior queda: saldo do pico, o líquido de cada bloco (com os motivos dentro) e o saldo do vale.
 * Os valores vêm prontos; a ordem é a de leitura — o que mais tirou dinheiro primeiro.
 */
export function ponteDaQueda(queda) {
  if (!queda) return []
  const blocos = [...(queda.por_tipo || [])]
    .sort((x, y) => Number(x.liquido) - Number(y.liquido))
    .map((b) => ({
      tipo: b.tipo,
      rotulo: TIPOS[b.tipo]?.rotulo || b.rotulo,
      descricao: TIPOS[b.tipo]?.descricao || '',
      valor: b.liquido,
      entradas: b.entradas,
      saidas: b.saidas,
      motivos: (queda.por_motivo || []).filter((m) => m.tipo === b.tipo),
    }))
  const linhas = [
    { tipo: 'saldo', rotulo: `Saldo em ${dataBr(queda.pico)} (o pico)`, valor: queda.saldo_pico },
    ...blocos,
  ]
  if (Number(queda.ajuste)) {
    linhas.push({
      tipo: 'ajuste',
      rotulo: 'Transferências que não fecharam / contas sem saldo',
      descricao: 'mexeu no saldo sem ser entrada nem saída',
      valor: queda.ajuste,
      motivos: [],
    })
  }
  linhas.push({ tipo: 'saldo', rotulo: `Saldo em ${dataBr(queda.vale)} (o vale)`, valor: queda.saldo_vale })
  return linhas
}

/** "Para onde foi" de um mês: os motivos com mais saída, em texto curto. */
export function principaisMotivos(mes, n = 3) {
  return (mes?.por_motivo || [])
    .filter((m) => Number(m.saidas) > 0)
    .slice(0, n)
}

/** Os dias de um mês, com ou sem os dias parados. */
export function diasDoMes(livro = {}, mes, { soComMovimento = false } = {}) {
  return (livro?.dias || []).filter((d) => d.mes === mes && (!soComMovimento || d.linhas > 0))
}

/** As linhas do extrato de um dia (do payload com `detalhe`). */
export function linhasDoDia(transacoes = [], data) {
  return (transacoes || []).filter((t) => t.data === data)
}

/** Filtro da tabela de linhas do mês: motivo, entrada/saída, transferências e texto livre. */
export function filtrarLinhas(transacoes = [], { motivo = null, sentido = null, comTransferencias = false, texto = '' } = {}) {
  const busca = String(texto || '').trim().toLowerCase()
  return (transacoes || []).filter((t) => {
    if (!comTransferencias && t.transferencia) return false
    if (motivo && t.motivo !== motivo) return false
    if (sentido === 'entrada' && !(Number(t.valor) > 0)) return false
    if (sentido === 'saida' && !(Number(t.valor) < 0)) return false
    if (busca && !`${t.descricao} ${t.contraparte} ${t.rotulo} ${t.banco}`.toLowerCase().includes(busca)) return false
    return true
  })
}

/** Mês a abrir de início: o do vale da maior queda (onde o caixa chegou ao fundo), senão o último. */
export function mesInicial(livro = {}) {
  const vale = livro?.maior_queda?.vale
  if (vale) return vale.slice(0, 7)
  const meses = livro?.meses || []
  return meses.length ? meses[meses.length - 1].mes : null
}

export { rotuloMes }
