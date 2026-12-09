// DRE & DFC gerencial (ticket FIN-64): as regras de forma das duas tabelas, no leiaute da planilha do dono.
//
// O backend já entrega cada linha com os 12 meses, o total e o % (a mesma conta que a planilha faz por
// fórmula). Aqui só se decide **como mostrar**: número no formato da planilha, custo entre parênteses,
// quais linhas aparecem e como o fluxo vira uma tabela só (saldo inicial, grupos, saldo final).

export const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

/** `-1234.5` → `(1.234,50)`; zero e vazio viram `—`. É o formato da planilha. */
export function numeroPlanilha(valor) {
  if (valor === null || valor === undefined || valor === '') return '—';
  const n = Number(valor);
  if (Number.isNaN(n) || Math.abs(n) < 0.005) return '—';
  const texto = Math.abs(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return n < 0 ? `(${texto})` : texto;
}

/** Fração → `12,3%` (o backend devolve 0,123). `null` (receita zero) vira vazio. */
export function pctPlanilha(fracao) {
  if (fracao === null || fracao === undefined) return '';
  const n = Number(fracao);
  if (Number.isNaN(n)) return '';
  return `${(n * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

/** Os meses que a tabela mostra: até o último com dado (o resto do ano fica de fora, não zerado). */
export function mesesVisiveis(mesesComDado, todos = false) {
  if (todos || !mesesComDado?.length) return MESES.map((_, i) => i + 1);
  const ultimo = Math.max(...mesesComDado);
  return MESES.map((_, i) => i + 1).filter((m) => m <= ultimo);
}

const vazio = (meses) => Object.values(meses || {}).every((v) => !v || Math.abs(Number(v)) < 0.005);

/** Linhas do DRE para a tabela. Folha zerada no ano some quando `esconderZeradas`; total e % ficam. */
export function linhasDoDre(payload, { esconderZeradas = true } = {}) {
  return (payload?.linhas || [])
    .filter((l) => l.tipo !== 'valor' || !esconderZeradas || !vazio(l.meses) || l.editavel)
    .map((l) => ({
      ...l,
      classe: l.tipo === 'total' ? (DESTAQUES.has(l.linha) ? 'linha--destaque' : 'linha--total') : l.tipo === 'pct' ? 'linha--pct' : '',
    }));
}

// Os resultados que o dono lê primeiro: lucro bruto (MC), lucro líquido e o resultado final.
const DESTAQUES = new Set([60, 85, 91]);

/**
 * O fluxo como uma tabela só: saldo inicial, cada grupo (cabeçalho com o total e as linhas), entradas,
 * saídas, variação, saldo final e, quando houver, o saldo do banco no fim do mês.
 */
export function linhasDoFluxo(payload, { esconderZeradas = true } = {}) {
  if (!payload) return [];
  const porMes = (campo) => Object.fromEntries(payload.meses.map((m) => [m.mes, m[campo]]));
  const linhas = [{ chave: 'saldo_inicial', rotulo: 'SALDO INICIAL', meses: porMes('saldo_inicial'), classe: 'linha--saldo' }];
  for (const g of payload.grupos) {
    linhas.push({ chave: `g-${g.grupo}`, rotulo: g.rotulo, meses: g.meses, total: g.total, classe: 'linha--total' });
    for (const l of g.linhas) {
      if (esconderZeradas && vazio(l.meses)) continue;
      linhas.push({ chave: `l-${l.codigo}`, codigo: l.codigo, rotulo: l.rotulo, meses: l.meses, total: l.total,
        clicavel: true, classe: l.generica ? 'linha--generica' : '' });
    }
  }
  if (payload.sem_linha?.quantidade) {
    linhas.push({ chave: 'sem-linha', codigo: null, rotulo: `SEM LINHA (${payload.sem_linha.quantidade} lançamentos)`,
      meses: payload.sem_linha.meses, clicavel: true, classe: 'linha--alerta' });
  }
  const soma = (campo) => payload.meses.reduce((s, m) => s + m[campo], 0);
  linhas.push(
    { chave: 'entradas', rotulo: 'TOTAL DE ENTRADAS', meses: porMes('entradas'), total: soma('entradas'), classe: 'linha--total' },
    { chave: 'saidas', rotulo: 'TOTAL DE SAÍDAS', meses: porMes('saidas'), total: soma('saidas'), classe: 'linha--total' },
    { chave: 'operacional', rotulo: 'RESULTADO OPERACIONAL', meses: porMes('operacional'), total: soma('operacional'), classe: 'linha--destaque' },
    { chave: 'variacao', rotulo: 'VARIAÇÃO DO CAIXA', meses: porMes('variacao'), total: soma('variacao'), classe: 'linha--total' },
    { chave: 'saldo_final', rotulo: 'SALDO FINAL', meses: porMes('saldo_final'), classe: 'linha--saldo' },
  );
  const banco = saldoDoBancoPorMes(payload.conferencia);
  if (Object.keys(banco).length) {
    linhas.push({ chave: 'banco', rotulo: 'SALDO NO BANCO (conferido)', meses: banco, classe: 'linha--banco', conferencia: true });
  }
  return linhas;
}

/** O saldo oficial conferido no último dia de cada mês (o que o banco informou), por mês. */
export function saldoDoBancoPorMes(conferencia) {
  const saida = {};
  for (const c of conferencia || []) {
    const mes = Number(c.data.slice(5, 7));
    const fimDoMes = new Date(Number(c.data.slice(0, 4)), mes, 0).getDate();
    if (Number(c.data.slice(8, 10)) === fimDoMes) saida[mes] = c.oficial;
  }
  return saida;
}

/** A situação da conferência no fim do mês: `ok`, `data` (fim de semana: o banco liquida no dia útil seguinte) ou `investigar`. */
export function situacaoDoBanco(conferencia, mes) {
  const c = (conferencia || []).find((x) => Number(x.data.slice(5, 7)) === mes
    && Number(x.data.slice(8, 10)) === new Date(Number(x.data.slice(0, 4)), mes, 0).getDate());
  return c ? c.situacao : null;
}

/** Diferença entre o saldo final do fluxo e o do banco no mês (centavos tolerados). */
export function diferencaDoBanco(payload, mes) {
  const banco = saldoDoBancoPorMes(payload?.conferencia)[mes];
  const fluxo = payload?.meses?.find((m) => m.mes === mes)?.saldo_final;
  if (banco === undefined || fluxo === undefined) return null;
  const d = Math.round((fluxo - banco) * 100) / 100;
  return Math.abs(d) < 0.01 ? 0 : d;
}

/** Opções do seletor de linha do fluxo, agrupadas na ordem da planilha. */
export function opcoesDeLinha(catalogo) {
  const nomes = { EO: 'Entrada', EE: 'Entrada', ET: 'Transferência', SO: 'Saída', SE: 'Empréstimo/Inv.', ST: 'Transferência' };
  return (catalogo || []).map((l) => ({ value: l.codigo, label: `${nomes[l.grupo] || l.grupo} · ${l.rotulo}` }));
}

/**
 * O valor digitado pelo dono no DRE vira número. Despesa entra negativa ("3.670,00", "-300", "(1.000,50)");
 * com "+" na frente é estorno e entra positivo (FDD-8). Aceita vírgula ou ponto decimal: com os dois, o último é o
 * decimal; só ponto é milhar quando separa grupos de 3 ("1.234"), senão é decimal ("1234.56").
 */
export function valorDigitadoDoDre(texto) {
  if (texto === null || texto === undefined) return null;
  const bruto = String(texto).trim();
  const estorno = bruto.startsWith('+');
  let limpo = bruto.replace(/[R$\s()+]/g, '');
  if (limpo === '' || limpo === '-') return 0;
  const virgula = limpo.lastIndexOf(',');
  const ponto = limpo.lastIndexOf('.');
  if (virgula >= 0 && ponto >= 0) {
    const decimal = virgula > ponto ? ',' : '.';
    const milhar = decimal === ',' ? '.' : ',';
    limpo = limpo.split(milhar).join('').replace(decimal, '.');
  } else if (virgula >= 0) {
    limpo = limpo.replace(/\./g, '').replace(',', '.');
  } else if (ponto >= 0 && /^-?\d{1,3}(\.\d{3})+$/.test(limpo)) {
    limpo = limpo.replace(/\./g, '');
  }
  const n = Number(limpo);
  if (Number.isNaN(n)) return null;
  return estorno ? Math.abs(n) : -Math.abs(n);
}

/** Linhas de imposto pago (DAS de cada empresa): o SellerBot estima, o dono digita o que pagou (FDD-5). */
export const LINHAS_IMPOSTO_PAGO = [23, 24];

/** Textos da edição de uma linha digitável do DRE: imposto pago ou despesa do dono. */
export function ajudaDaLinha(linha) {
  if (LINHAS_IMPOSTO_PAGO.includes(linha)) {
    return {
      tooltip: 'Imposto pago: digite o DAS pago no mês (vence a estimativa do SellerBot)',
      hint: 'DAS pago: digite o valor (entra negativo; + na frente = estorno)',
      limpar: 'Voltar à estimativa',
    };
  }
  return {
    tooltip: 'Digitado por você: clique no mês para digitar (a rotina leva para a planilha)',
    hint: 'Despesa: digite o valor (entra negativo; + na frente = estorno)',
    limpar: 'Apagar valor',
  };
}

/** As colunas da `SbTabela` no leiaute da planilha: rótulo, um mês por coluna e o total do ano. */
export function colunasPlanilha(meses, titulo) {
  return [
    { chave: 'rotulo', rotulo: titulo, largura: '320px' },
    ...meses.map((m) => ({ chave: `m${m}`, rotulo: MESES[m - 1], alinhamento: 'right' })),
    { chave: 'total', rotulo: 'Total', alinhamento: 'right' },
  ];
}

/** A `SbTabela` lê uma chave por coluna: cada mês vira `m1`…`m12` na própria linha (também vai para o CSV). */
export function comMesesAchatados(linhas) {
  return linhas.map((l) => ({
    ...l,
    ...Object.fromEntries(MESES.map((_, i) => [`m${i + 1}`, l.meses?.[i + 1] ?? null])),
  }));
}
