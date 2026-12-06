import { api } from "src/boot/axios";

// API da tela EAN-GS1 (backend GS1-18, `app_erps/views_gs1.py`). Escopo: as contas Tiny do usuário.
export default {
  /** Contas Tiny com a configuração GS1 (sem segredos) e a contagem de emissões por status. */
  listarContas() {
    return api.get("/api/erps/gs1/contas/");
  },

  /** Cria/atualiza a configuração. Credencial nova é testada na GS1 antes de salvar (400 `credencial`). */
  salvarConta(tinyId, corpo) {
    return api.put(`/api/erps/gs1/contas/${tinyId}/`, corpo);
  },

  /** Enfileira a rotina diária agora para esta conta (202). */
  rodarAgora(tinyId) {
    return api.post(`/api/erps/gs1/contas/${tinyId}/rodar/`);
  },

  /** Emissões e pendências; `status` é lista (vira `a,b` na query). */
  listarEmissoes({ tinyId, status = [] } = {}) {
    const params = {};
    if (tinyId) params.tiny_id = tinyId;
    if (status.length) params.status = status.join(",");
    return api.get("/api/erps/gs1/emissoes/", { params });
  },

  /** `incerto`: `{ gtin }` ou `{ liberar: true }`; `erro_tiny`: corpo vazio regrava no Tiny. */
  resolverEmissao(id, corpo = {}) {
    return api.post(`/api/erps/gs1/emissoes/${id}/resolver/`, corpo);
  },
};
