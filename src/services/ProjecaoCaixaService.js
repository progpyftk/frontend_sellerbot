import { api } from "src/boot/axios";

/**
 * Projeção de caixa diária com alerta (API do `FIN-60`, painel do `FIN-61`).
 *
 * - `GET  projecao-caixa/?gmv_base=` — saldo de hoje, alerta, cenários meta/realizado (diário 90 dias e
 *   mensal até o fim do horizonte), margem realizada × meta e resultado × caixa;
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
