import { api } from "src/boot/axios";

/**
 * Projeção de caixa diária com alerta (API do `FIN-60`, painel do `FIN-61`).
 *
 * - `GET  projecao-caixa/?gmv_base=` — saldo de hoje, alerta, cenários meta/realizado (diário 90 dias e
 *   mensal até o fim do horizonte), margem realizada × meta e resultado × caixa;
 * - `GET  projecao-caixa/realizado/?dias=60` — o caixa diário dos extratos ao lado do esperado (FIN-62);
 * - `GET  projecao-caixa/livro/?de=&ate=&detalhe=1` — livro caixa: entradas e saídas dia a dia, por mês e por
 *   motivo, e a maior queda do saldo (FIN-62; as linhas só com `detalhe`, em até 93 dias);
 * - `GET|PUT projecao-caixa/politica/` — saldo mínimo, % da reserva, meta de MC, limite da divisão igual;
 * - `GET|POST projecao-caixa/investimentos/` e `PATCH|DELETE projecao-caixa/investimentos/<id>/`;
 *
 * O dia do vencimento do custo fixo (`PATCH custos-fixos/<id>/`) mora no `FinanceiroService`, com o resto
 * do cadastro do custo fixo.
 */
const BASE = "/api/financeiro/projecao-caixa/";

export default {
  getProjecao(params = {}) {
    return api.get(BASE, { params });
  },

  /** FIN-62: caixa diário realizado × esperado pelo modelo, com as marcas de inconsistência (`dias` 7–180). */
  getRealizado(params = {}) {
    return api.get(`${BASE}realizado/`, { params });
  },

  /** FIN-62: livro caixa — para onde foi o dinheiro (`de`/`ate` ISO; `detalhe: 1` traz as linhas). */
  getLivro(params = {}) {
    return api.get(`${BASE}livro/`, { params });
  },

  getPolitica() {
    return api.get(`${BASE}politica/`);
  },

  salvarPolitica(payload) {
    return api.put(`${BASE}politica/`, payload);
  },

  getInvestimentos() {
    return api.get(`${BASE}investimentos/`);
  },

  criarInvestimento(payload) {
    return api.post(`${BASE}investimentos/`, payload);
  },

  atualizarInvestimento(id, payload) {
    return api.patch(`${BASE}investimentos/${id}/`, payload);
  },

  removerInvestimento(id) {
    return api.delete(`${BASE}investimentos/${id}/`);
  },
};
