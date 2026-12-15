// Aba "Estoque pago" do Financeiro (INV-9): regras de apresentação, fora do componente para serem testáveis.

/** `2026-12-14` → `14/12/2026` (sem fuso: a data da foto é uma data, não um instante). */
export function formatarDataIso(iso) {
  if (!iso) return '—';
  const [a, m, d] = String(iso).slice(0, 10).split('-');
  return a && m && d ? `${d}/${m}/${a}` : String(iso);
}

/** Fração (0.629) → `62,9%`. */
export function formatarPct(fracao) {
  if (fracao === null || fracao === undefined || Number.isNaN(Number(fracao))) return '—';
  return `${(Number(fracao) * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

/** Cor do % pago: até 50% vermelho, até 80% âmbar, acima verde. */
export function varianteDoPct(fracao) {
  const v = Number(fracao) || 0;
  if (v >= 0.8) return 'green';
  if (v >= 0.5) return 'amber';
  return 'red';
}

/** CNPJ só com dígitos → `00.000.000/0000-00`. */
export function formatarCnpjSimples(cnpj) {
  const d = String(cnpj ?? '').replace(/\D/g, '');
  return d.length === 14 ? `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}` : String(cnpj ?? '');
}

/** Linhas da tabela por categoria com a linha de total no fim (marcada para o estilo). */
export function linhasComTotal(quadro) {
  if (!quadro?.categorias?.length) return [];
  const linhas = quadro.categorias.map((c) => ({ ...c, _total: false }));
  if (quadro.total) linhas.push({ ...quadro.total, categoria: 'Total', fornecedores: '', _total: true });
  return linhas;
}

/** Variação do % pago e do em aberto contra a semana anterior do histórico (null se não houver). */
export function variacaoSemanal(quadro) {
  const hist = quadro?.historico ?? [];
  const i = hist.findIndex((h) => h.data === quadro?.data);
  if (i <= 0) return null;
  const atual = hist[i];
  const anterior = hist[i - 1];
  return {
    dataAnterior: anterior.data,
    pctPago: atual.pct_pago - anterior.pct_pago,
    abertoTotal: atual.aberto_total - anterior.aberto_total,
    estoque: atual.estoque - anterior.estoque,
  };
}

// ── INV-10: detalhe por categoria, faixa do % pago e alertas ──

/** `0,0% a 100,0%` quando o pior e o melhor caso diferem; só o % quando são iguais. */
export function faixaPct(min, max) {
  if (max === null || max === undefined || Math.abs(Number(max) - Number(min)) < 0.0005) return formatarPct(min);
  return `${formatarPct(min)} a ${formatarPct(max)}`;
}

export const ROTULO_BLOCO = {
  deposito: 'Galpão',
  full_a_venda: 'Full à venda',
  full_fora_venda: 'Full fora de venda',
};

export const SITUACAO_CONTA = {
  a_vencer: { rotulo: 'A vencer', variante: 'sky' },
  vencido_sem_banco: { rotulo: 'Vencida, sem pagamento no banco', variante: 'red' },
  pago_sem_baixa: { rotulo: 'Paga no banco, sem baixa no Tiny', variante: 'amber' },
};

export const NIVEL_ALERTA = {
  erro: { rotulo: 'Erro', variante: 'red', icone: 'error' },
  aviso: { rotulo: 'Atenção', variante: 'amber', icone: 'warning' },
  info: { rotulo: 'Info', variante: 'slate', icone: 'info' },
};

/** Soma das contas por situação (para o rodapé do detalhe). */
export function totaisDasContas(contas) {
  const t = { a_vencer: 0, vencido_sem_banco: 0, pago_sem_baixa: 0, total: 0 };
  for (const c of contas ?? []) {
    t[c.situacao] = (t[c.situacao] ?? 0) + Number(c.valor || 0);
    t.total += Number(c.valor || 0);
  }
  for (const k of Object.keys(t)) t[k] = Math.round(t[k] * 100) / 100;
  return t;
}
