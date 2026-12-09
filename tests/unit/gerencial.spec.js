import { describe, expect, it } from 'vitest';

import {
  diferencaDoBanco,
  linhasDoDre,
  linhasDoFluxo,
  mesesVisiveis,
  numeroPlanilha,
  pctPlanilha,
  saldoDoBancoPorMes,
  valorDigitadoDoDre,
} from 'src/utils/gerencial';

const meses = (pares) => Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, pares[i + 1] || 0]));

describe('formato da planilha', () => {
  it('custo entre parênteses, zero vira traço', () => {
    expect(numeroPlanilha(-1234.5)).toBe('(1.234,50)');
    expect(numeroPlanilha(83718.54)).toBe('83.718,54');
    expect(numeroPlanilha(0)).toBe('—');
    expect(numeroPlanilha(null)).toBe('—');
  });

  it('percentual com uma casa e vazio sem receita', () => {
    expect(pctPlanilha(0.212)).toBe('21,2%');
    expect(pctPlanilha(null)).toBe('');
  });

  it('meses até o último com dado, ou o ano inteiro', () => {
    expect(mesesVisiveis([1, 2, 11])).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(mesesVisiveis([3], true)).toHaveLength(12);
  });

  it('valor digitado no DRE entra sempre como despesa', () => {
    expect(valorDigitadoDoDre('3.670,00')).toBe(-3670);
    expect(valorDigitadoDoDre('(1.000,50)')).toBe(-1000.5);
    expect(valorDigitadoDoDre('')).toBe(0);
    expect(valorDigitadoDoDre('abc')).toBeNull();
  });
});

describe('DRE', () => {
  const payload = {
    linhas: [
      { linha: 4, tipo: 'total', meses: meses({ 1: 100 }) },
      { linha: 12, tipo: 'valor', meses: meses({}), editavel: false },
      { linha: 65, tipo: 'valor', meses: meses({}), editavel: true },
      { linha: 60, tipo: 'total', meses: meses({ 1: 20 }) },
      { linha: 61, tipo: 'pct', meses: meses({ 1: 0.2 }) },
    ],
  };

  it('esconde folha zerada, mas não a linha que o dono digita', () => {
    const linhas = linhasDoDre(payload).map((l) => l.linha);
    expect(linhas).toEqual([4, 65, 60, 61]);
    expect(linhasDoDre(payload, { esconderZeradas: false })).toHaveLength(5);
  });

  it('destaca o lucro bruto e marca os totais', () => {
    const porLinha = Object.fromEntries(linhasDoDre(payload).map((l) => [l.linha, l.classe]));
    expect(porLinha[60]).toBe('linha--destaque');
    expect(porLinha[4]).toBe('linha--total');
    expect(porLinha[61]).toBe('linha--pct');
  });
});

describe('fluxo', () => {
  const mes = (m, ini, ent, sai) => ({ mes: m, saldo_inicial: ini, entradas: ent, saidas: sai, variacao: ent - sai,
    saldo_final: ini + ent - sai, operacional: ent - sai });
  const payload = {
    meses: [mes(1, 1000, 500, 200), ...Array.from({ length: 11 }, (_, i) => mes(i + 2, 1300, 0, 0))],
    grupos: [
      { grupo: 'EO', rotulo: 'ENTRADAS OPERACIONAIS', meses: meses({ 1: 500 }), total: 500, linhas: [
        { codigo: 1, rotulo: 'Mercado Livre', meses: meses({ 1: 500 }), total: 500, generica: false },
        { codigo: 2, rotulo: 'Magalu', meses: meses({}), total: 0, generica: false },
      ] },
      { grupo: 'SO', rotulo: 'SAÍDAS OPERACIONAIS', meses: meses({ 1: 200 }), total: 200, linhas: [
        { codigo: 47, rotulo: 'OUTROS/GASTOS ESPORÁDICOS', meses: meses({ 1: 200 }), total: 200, generica: true },
      ] },
    ],
    sem_linha: { quantidade: 0, meses: {} },
    conferencia: [
      { data: '2026-01-31', oficial: 1300, extrato: 1300, situacao: 'ok' },
      { data: '2025-12-31', oficial: 1000, extrato: 1000, situacao: 'ok' },
    ],
  };

  it('monta saldo inicial, grupos, totais, saldo final e o saldo do banco', () => {
    const chaves = linhasDoFluxo(payload).map((l) => l.chave);
    expect(chaves).toEqual(['saldo_inicial', 'g-EO', 'l-1', 'g-SO', 'l-47', 'entradas', 'saidas', 'operacional',
      'variacao', 'saldo_final', 'banco']);
    expect(linhasDoFluxo(payload).find((l) => l.chave === 'l-47').classe).toBe('linha--generica');
  });

  it('só o fim do mês conta como saldo do banco, e a diferença zera quando bate', () => {
    expect(saldoDoBancoPorMes(payload.conferencia)).toEqual({ 1: 1300, 12: 1000 });
    expect(diferencaDoBanco(payload, 1)).toBe(0);
    expect(diferencaDoBanco(payload, 3)).toBeNull();
  });
});

import { colunasPlanilha, comMesesAchatados } from 'src/utils/gerencial';

describe('tabela da planilha na SbTabela', () => {
  it('uma coluna por mês visível, mais rótulo e total', () => {
    expect(colunasPlanilha([1, 2], 'DRE').map((c) => c.chave)).toEqual(['rotulo', 'm1', 'm2', 'total']);
  });
  it('os meses viram chaves da linha', () => {
    const [l] = comMesesAchatados([{ rotulo: 'x', meses: { 1: 10, 2: -5 } }]);
    expect([l.m1, l.m2, l.m3]).toEqual([10, -5, null]);
  });
});

import { situacaoDoBanco } from 'src/utils/gerencial';

describe('situação da conferência', () => {
  it('diferença de fim de semana é só data; fora do fim do mês não conta', () => {
    const conf = [{ data: '2026-01-31', situacao: 'data' }, { data: '2026-03-30', situacao: 'ok' }];
    expect(situacaoDoBanco(conf, 1)).toBe('data');
    expect(situacaoDoBanco(conf, 3)).toBeNull();
  });
});

describe('ajudaDaLinha (FDD-5)', () => {
  it('imposto pago volta à estimativa; despesa do dono é apagada', async () => {
    const { ajudaDaLinha } = await import('src/utils/gerencial');
    expect(ajudaDaLinha(24).limpar).toBe('Voltar à estimativa');
    expect(ajudaDaLinha(23).hint).toMatch(/DAS/);
    expect(ajudaDaLinha(64).limpar).toBe('Apagar valor');
  });
});

describe('valorDigitadoDoDre (FDD-8)', () => {
  it('ponto decimal, milhar e estorno', () => {
    expect(valorDigitadoDoDre('1234.56')).toBe(-1234.56);
    expect(valorDigitadoDoDre('1.234')).toBe(-1234);
    expect(valorDigitadoDoDre('1.234.567')).toBe(-1234567);
    expect(valorDigitadoDoDre('1,234.56')).toBe(-1234.56);
    expect(valorDigitadoDoDre('1.234,56')).toBe(-1234.56);
    expect(valorDigitadoDoDre('+250,00')).toBe(250);
    expect(valorDigitadoDoDre('abc')).toBeNull();
  });
});
