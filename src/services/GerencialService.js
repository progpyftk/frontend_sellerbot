import { api } from "src/boot/axios";

/**
 * DRE & DFC gerencial — o leiaute da planilha do dono (API do `FIN-64`).
 *
 * - `GET   gerencial/dfc/?ano=&visao=` — fluxo por mês (visão `global`, `empresa:<id>` ou `conta:<id>`);
 * - `GET   gerencial/dfc/visoes/` e `gerencial/dfc/linhas/` — as visões e o catálogo de linhas do fluxo;
 * - `GET   gerencial/dfc/transacoes/?ano=&mes=&linha=&visao=` — o que está por trás de uma célula;
 * - `PATCH gerencial/dfc/transacoes/<id>/` `{linha}` — o dono põe o lançamento numa linha (null volta à regra);
 * - `GET   gerencial/dre/?ano=&empresa=global|dose|casa` e `PUT gerencial/dre/valor/` (linhas do dono);
 * - `GET   gerencial/fechamentos/` — as últimas rodadas do fechamento (diário, semanal, mensal).
 */
const BASE = "/api/financeiro/gerencial/";

export default {
  dfc(params) {
    return api.get(`${BASE}dfc/`, { params });
  },
  visoes() {
    return api.get(`${BASE}dfc/visoes/`);
  },
  linhasDoFluxo() {
    return api.get(`${BASE}dfc/linhas/`);
  },
  transacoes(params) {
    return api.get(`${BASE}dfc/transacoes/`, { params });
  },
  corrigirLinha(id, linha, aplicarAoFavorecido = false) {
    return api.patch(`${BASE}dfc/transacoes/${id}/`, { linha, aplicar_ao_favorecido: aplicarAoFavorecido });
  },
  dre(params) {
    return api.get(`${BASE}dre/`, { params });
  },
  gravarValorDre(payload) {
    return api.put(`${BASE}dre/valor/`, payload);
  },
  fechamentos() {
    return api.get(`${BASE}fechamentos/`);
  },
};
