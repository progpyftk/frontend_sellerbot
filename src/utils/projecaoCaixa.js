// Painel da projeção de caixa (ticket FIN-61) — leitura pura do payload do FIN-60.
//
// Régua do módulo: **a tela não recalcula nada**. Tudo o que é número (saldo projetado, sobra, reserva,
// divisão entre sócios, alerta) chega pronto de `GET /api/financeiro/projecao-caixa/`. O que mora aqui é
// só forma: escolher o cenário, rotular, juntar as séries do gráfico e validar o que o usuário digita
// antes de mandar ao backend (que valida de novo).

export const CENARIOS = {
  meta: { id: 'meta', rotulo: 'Meta', descricao: 'margem da política' },
  realizado: { id: 'realizado', rotulo: 'Realizado', descricao: 'margem do último mês fechado' },
}

export const ROTULOS_GRUPO_CUSTO = {
  operacional: 'Custo fixo operacional',
  financeiro: 'Empréstimo',
  retirada: 'Retirada dos sócios',
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** `2027-03` → `mar/2027`. */
export function rotuloMes(mes) {
  const [ano, m] = String(mes || '').split('-')
  const idx = Number(m) - 1
  if (!ano || Number.isNaN(idx) || idx < 0 || idx > 11) return mes || '—'
  return `${MESES[idx]}/${ano}`
}

/** `2027-03-15` → `15/03`. */
export function rotuloDia(iso) {
  const [, m, d] = String(iso || '').split('-')
  return m && d ? `${d}/${m}` : iso || '—'
}

/** `2027-03-15` → `15/03/2027`. */
export function dataBr(iso) {
  if (!iso) return '—'
  return String(iso).slice(0, 10).split('-').reverse().join('/')
}

/** Os cenários que o backend devolveu, na ordem meta → realizado (o realizado falta sem mês fechado). */
export function cenariosDisponiveis(payload = {}) {
  return Object.values(CENARIOS).filter((c) => payload?.cenarios?.[c.id])
}

/** O cenário pedido, ou o primeiro que existir — nunca um objeto inventado. */
export function cenarioEscolhido(payload = {}, id = 'meta') {
  const cenarios = payload?.cenarios || {}
  if (cenarios[id]) return { id, ...cenarios[id] }
  const primeiro = cenariosDisponiveis(payload)[0]
  return primeiro ? { id: primeiro.id, ...cenarios[primeiro.id] } : null
}

/**
 * Situação do alerta para o cartão do topo. O backend manda o **primeiro** dia abaixo do mínimo entre
 * os cenários (`alerta`) e o de cada cenário; aqui só se escolhe a cor e o texto.
 */
export function situacaoDoAlerta(alerta) {
  if (!alerta) {
    return { nivel: 'ok', variante: 'green', titulo: 'Sem estrangulamento no horizonte', texto: '' }
  }
  const dias = Number(alerta.dias)
  const nivel = dias <= 30 ? 'critico' : dias <= 90 ? 'atencao' : 'longe'
  return {
    nivel,
    variante: nivel === 'critico' ? 'red' : 'amber',
    titulo: `Saldo abaixo do mínimo em ${dias} ${dias === 1 ? 'dia' : 'dias'}`,
    texto: `${dataBr(alerta.data)}${alerta.cenario ? ` · cenário ${CENARIOS[alerta.cenario]?.rotulo || alerta.cenario}` : ''}`,
  }
}

/** Séries do gráfico diário: saldo projetado de cada cenário e a linha do saldo mínimo. */
export function seriesDiarias(payload = {}) {
  const cenarios = cenariosDisponiveis(payload)
  const base = payload?.cenarios?.[cenarios[0]?.id]?.diario || []
  const minimo = Number(payload?.politica?.saldo_minimo ?? 0)
  return {
    rotulos: base.map((d) => rotuloDia(d.data)),
    series: cenarios.map((c) => ({
      id: c.id,
      rotulo: `Saldo — ${c.rotulo}`,
      valores: (payload.cenarios[c.id].diario || []).map((d) => Number(d.saldo)),
    })),
    minimo: base.map(() => minimo),
  }
}

/** Séries do gráfico mensal (saldo no fim do mês e reserva acumulada) do cenário escolhido. */
export function seriesMensais(payload = {}) {
  const cenarios = cenariosDisponiveis(payload)
  const base = payload?.cenarios?.[cenarios[0]?.id]?.mensal || []
  const minimo = Number(payload?.politica?.saldo_minimo ?? 0)
  return {
    rotulos: base.map((m) => rotuloMes(m.mes)),
    series: cenarios.map((c) => ({
      id: c.id,
      rotulo: `Saldo fim do mês — ${c.rotulo}`,
      valores: (payload.cenarios[c.id].mensal || []).map((m) => Number(m.saldo_fim)),
    })),
    minimo: base.map(() => minimo),
  }
}

/** Dias da projeção diária com evento (vencimento, distribuição, investimento) — a agenda do caixa. */
export function diasComEvento(cenario) {
  return (cenario?.diario || []).filter((d) => d.eventos?.length)
}

/** Dia abaixo do mínimo? Serve para pintar a linha da tabela diária. */
export function abaixoDoMinimo(valor, politica = {}) {
  const v = Number(valor)
  const minimo = Number(politica?.saldo_minimo)
  return !Number.isNaN(v) && !Number.isNaN(minimo) && v < minimo
}

/** Texto da divisão entre sócios (regra do dono, calculada no backend). */
export function textoDaDivisao(divisao) {
  if (!divisao) return '—'
  return divisao.modo === 'partes_iguais' ? 'partes iguais (3)' : 'fixo + metade para cada outro sócio'
}

/** Rótulo e cor da margem realizada × meta. */
export function situacaoDaMargem(linha = {}) {
  if (linha.situacao === 'na_meta') return { variante: 'green', texto: 'na meta' }
  if (linha.situacao === 'abaixo') return { variante: 'red', texto: 'abaixo da meta' }
  return { variante: 'slate', texto: 'sem venda' }
}

/**
 * Normaliza o que o usuário digitou em moeda: `11.674,84`, `11674,84` e `11674.84` valem o mesmo.
 * Devolve `null` quando não é número (a célula mostra o erro).
 */
export function numeroDigitado(valor) {
  if (valor === null || valor === undefined) return null
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : null
  const t = String(valor).trim()
  if (!t) return null
  const normal = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t
  const n = Number(normal)
  return Number.isFinite(n) ? n : null
}

/** Dia do vencimento: 1–31 ou vazio (= espalhado no mês). Devolve `{ ok, valor, erro }`. */
export function validarDiaVencimento(valor) {
  if (valor === null || valor === undefined || String(valor).trim() === '') {
    return { ok: true, valor: null }
  }
  const n = Number(String(valor).trim())
  if (!Number.isInteger(n) || n < 1 || n > 31) {
    return { ok: false, erro: 'Dia de 1 a 31, ou vazio para espalhar no mês.' }
  }
  return { ok: true, valor: n }
}

/** Texto do dia do vencimento para leitura. */
export function textoDoDia(dia) {
  return dia ? `dia ${dia}` : 'espalhado no mês'
}

/**
 * Os custos fixos do login em vigor, com o `id` que o PATCH do dia precisa. O payload da projeção
 * traz os custos sem `id`; o cadastro (`GET /custos-fixos/`) traz o histórico — o dia vale para o item
 * inteiro, então qualquer registro do item serve de alvo.
 */
export function custosParaAgenda(itens = []) {
  return itens
    .filter((it) => it.vigente)
    .map((it) => ({
      id: it.vigente.id,
      nome: it.nome,
      grupo: it.grupo,
      grupo_rotulo: ROTULOS_GRUPO_CUSTO[it.grupo] || it.grupo,
      valor_mensal: it.vigente.valor_mensal,
      dia_vencimento: it.vigente.dia_vencimento ?? null,
    }))
}

/** Valida o investimento antes do POST/PATCH (o backend valida de novo). */
export function validarInvestimento({ nome, valor, meses_para_vender: meses } = {}) {
  if (!String(nome || '').trim()) return 'Informe o nome do investimento.'
  const v = numeroDigitado(valor)
  if (v === null || v <= 0) return 'O valor deve ser maior que zero.'
  const m = Number(meses)
  if (!Number.isInteger(m) || m < 1) return 'Meses para vender: um número inteiro a partir de 1.'
  return ''
}

/**
 * Previsão de compra de cada investimento pendente no cenário: o mês em que a reserva cobre o pacote
 * (o backend devolve em `mensal[].investimentos`) ou "sem data" (`investimentos_sem_data`).
 */
export function previsaoDosInvestimentos(cenario) {
  const previsao = {}
  for (const m of cenario?.mensal || []) {
    for (const inv of m.investimentos || []) {
      previsao[inv.id ?? inv.nome] = { compra_em: inv.compra_em, mes: m.mes }
    }
  }
  for (const inv of cenario?.investimentos_sem_data || []) {
    previsao[inv.id ?? inv.nome] = { compra_em: null, mes: null }
  }
  return previsao
}

// ---------------------------------------------------------------------------------------------------
// FIN-62: caixa diário realizado × projetado (`GET /api/financeiro/projecao-caixa/realizado/`)
// ---------------------------------------------------------------------------------------------------

/** As marcas de inconsistência que o backend devolve, com rótulo e cor para a tela. */
export const MARCAS = {
  abaixo_do_minimo: { rotulo: 'Abaixo do mínimo', variante: 'red', icone: 'warning' },
  vencimento_sem_saida: { rotulo: 'Vencimento sem saída', variante: 'amber', icone: 'event_busy' },
  saida_sem_previsao: { rotulo: 'Saída sem previsão', variante: 'amber', icone: 'call_made' },
  transferencia_desbalanceada: { rotulo: 'Transferência não fecha', variante: 'indigo', icone: 'sync_problem' },
  sem_classificacao: { rotulo: 'Sem classificação', variante: 'slate', icone: 'help_outline' },
}

export function marca(tipo) {
  return MARCAS[tipo] || { rotulo: tipo, variante: 'slate', icone: 'flag' }
}

/** As marcas do resumo, na ordem de gravidade, só as que aconteceram. */
export function marcasDoResumo(resumo = {}) {
  const contagem = resumo?.por_marca || {}
  return Object.keys(MARCAS)
    .filter((tipo) => contagem[tipo])
    .map((tipo) => ({ tipo, ...MARCAS[tipo], dias: contagem[tipo] }))
}

/** Dias do realizado para a tabela: mais recentes primeiro; filtro opcional por marca. */
export function diasDoRealizado(realizado = {}, { soComMarca = false, tipo = null } = {}) {
  return [...(realizado?.dias || [])]
    .filter((d) => (soComMarca ? d.marcas?.length : true))
    .filter((d) => (tipo ? d.marcas?.some((m) => m.tipo === tipo) : true))
    .reverse()
}

/**
 * Uma série só, do passado ao futuro: o realizado e o esperado pelo modelo nos dias que passaram, a
 * projeção do cenário nos próximos dias (emendada no saldo realizado de hoje) e o mínimo da política.
 * `null` marca onde a série não existe — o gráfico não liga o que não aconteceu.
 */
export function serieRealizadoProjetado(realizado = {}, projecao = {}, cenarioId = 'meta') {
  const passado = realizado?.dias || []
  const futuro = projecao?.cenarios?.[cenarioId]?.diario || []
  const minimo = Number(realizado?.politica?.saldo_minimo ?? projecao?.politica?.saldo_minimo ?? 0)
  const num = (v) => (v === null || v === undefined ? null : Number(v))
  // A projeção parte do saldo que ela mesma usou (`saldo.total`); se ele não bate com o realizado de hoje, o salto
  // aparece no gráfico — e `saltoEntreRealizadoEProjecao` diz de quanto.
  const pontoDeHoje = num(projecao?.saldo?.total ?? (passado.length ? passado[passado.length - 1].saldo : null))

  const rotulos = [...passado.map((d) => rotuloDia(d.data)), ...futuro.map((d) => rotuloDia(d.data))]
  const vazioFuturo = futuro.map(() => null)
  const vazioPassado = passado.map(() => null)
  return {
    rotulos,
    hoje: passado.length - 1,
    series: [
      { id: 'realizado', rotulo: 'Saldo realizado', cor: '#0f766e', valores: [...passado.map((d) => num(d.saldo)), ...vazioFuturo] },
      {
        id: 'esperado',
        rotulo: 'Esperado pelo modelo',
        cor: '#9ca3af',
        tracejado: [3, 3],
        valores: [...passado.map((d) => num(d.saldo_esperado)), ...vazioFuturo],
      },
      {
        id: 'projetado',
        rotulo: `Projetado — ${CENARIOS[cenarioId]?.rotulo || cenarioId}`,
        cor: '#a51e55',
        tracejado: [6, 4],
        valores: [...vazioPassado.slice(0, -1), pontoDeHoje, ...futuro.map((d) => num(d.saldo))].slice(0, rotulos.length),
      },
    ],
    minimo: rotulos.map(() => minimo),
  }
}

/**
 * Diferença entre o saldo de hoje reconstruído dos extratos e o saldo das contas que a projeção usa. Diferente de
 * zero é inconsistência: extrato atrasado, movimento depois do saldo informado ou conta sem saldo.
 */
export function saltoEntreRealizadoEProjecao(realizado = {}, projecao = {}) {
  const dias = realizado?.dias || []
  const real = dias.length ? dias[dias.length - 1].saldo : null
  const proj = projecao?.saldo?.total
  if (real === null || real === undefined || proj === null || proj === undefined) return null
  const diferenca = Math.round((Number(real) - Number(proj)) * 100) / 100
  return Math.abs(diferenca) > 1 ? { realizado: Number(real), projecao: Number(proj), diferenca } : null
}

/** Contas com extrato atrasado — o realizado delas pode estar incompleto. */
export function contasDesatualizadas(realizado = {}) {
  return (realizado?.contas || []).filter((c) => c.desatualizada)
}
