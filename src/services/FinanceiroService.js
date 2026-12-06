import { api } from "src/boot/axios";

/**
 * Integração bancária (Financeiro/Contábil).
 *
 * Nenhum endpoint é específico do Banco Inter: a tela descobre os bancos e os
 * campos de credencial em `GET /api/financeiro/bancos/` e monta o formulário a
 * partir de `campos_credencial`. Segredos são write-only — nunca são devolvidos
 * pela API nem registrados em log por este service.
 */
export default {
  /** Cascata GMV → lucro bruto por conta e dia (CUSTO-14), para o dashboard. */
  getResultadoPedidosResumo(params) {
    return api.get("/api/financeiro/resultado-pedidos/resumo/", { params });
  },

  /** Parâmetros da margem por CNPJ (MCS-3/4/5): alíquota, produção e embalagem em vigor e histórico. */
  /** MCR-8: resultado da operação e IRPJ/CSLL hipotéticos do Lucro Real/Presumido, com memória de cálculo. */
  getResultadoOperacao(ano) {
    return api.get("/api/financeiro/resultado-operacao/", { params: { ano } });
  },
  getParametrosMargem(params) {
    return api.get("/api/financeiro/parametros-margem/", { params });
  },
  /** Novo valor `{tipo, cnpj_id?, modo?, valor?, percentual?}`; sem `vigencia_de`, vale a partir de hoje. */
  salvarParametroMargem(payload) {
    return api.post("/api/financeiro/parametros-margem/", payload);
  },
  /** O valor digitado deixa de valer depois de `ultimo_dia`. */
  encerrarParametroMargem(payload) {
    return api.post("/api/financeiro/parametros-margem/encerrar/", payload);
  },

  /** Custo fixo mensal com vigência (CUSTO-11): itens em vigor na data e histórico. */
  getCustosFixos(params) {
    return api.get("/api/financeiro/custos-fixos/", { params });
  },
  /** Novo valor de um item a partir de `vigencia_de` (item novo: informar `grupo`). */
  salvarCustoFixo(payload) {
    return api.post("/api/financeiro/custos-fixos/", payload);
  },
  /** O item deixa de valer depois de `ultimo_dia`. */
  encerrarCustoFixo(payload) {
    return api.post("/api/financeiro/custos-fixos/encerrar/", payload);
  },
  /** FIN-61: dia em que o item sai do caixa (1–31, ou `null` = espalhado no mês); vale para o item inteiro. */
  salvarDiaVencimentoCustoFixo(id, dia) {
    return api.patch(`/api/financeiro/custos-fixos/${id}/`, { dia_vencimento: dia });
  },
  /** Apaga um registro lançado errado; o valor anterior volta a valer. */
  excluirCustoFixo(id) {
    return api.delete(`/api/financeiro/custos-fixos/${id}/`);
  },

  /** Lista os bancos suportados e os campos de credencial de cada um. */
  getBancos() {
    return api.get("/api/financeiro/bancos/");
  },

  /** Lista as conexões bancárias do usuário (sem segredos). */
  getConexoes() {
    return api.get("/api/financeiro/conexoes/");
  },

  /**
   * Cria uma conexão bancária (multipart).
   * @param {Object} payload
   * @param {number} payload.fiscal_account
   * @param {string} payload.banco            código do banco (ex: "inter")
   * @param {string} payload.ambiente         ex: "producao" | "homologacao"
   * @param {Object} payload.credenciais      { [nome_do_campo]: valor }
   * @param {File|null} payload.certificado   quando o banco exige certificado (`.pfx`/`.p12` **ou** `.crt`/`.pem`)
   * @param {File|null} [payload.chave]        a chave privada (`.key`) quando o banco entrega o par separado
   * @param {string} [payload.senha_certificado] senha, quando o certificado é um `.pfx`
   */
  criarConexao({
    fiscal_account,
    banco,
    ambiente,
    credenciais = {},
    certificado = null,
    chave = null,
    senha_certificado = "",
  }) {
    const formData = new FormData();
    formData.append("fiscal_account", fiscal_account);
    formData.append("banco", banco);
    formData.append("ambiente", ambiente);
    formData.append("credenciais", JSON.stringify(credenciais || {}));
    if (certificado) formData.append("certificado", certificado);
    // O Inter entrega o par **`.crt` + `.key`**, não um `.pfx`: sem enviar a chave, o certificado
    // chega sozinho e a conexão falha na hora de usar ("precisa vir com a chave"). O backend já
    // aceita e guarda os dois cifrados (`FIN-25`) — faltava a tela mandar.
    if (chave) formData.append("chave", chave);
    if (senha_certificado) formData.append("senha_certificado", senha_certificado);
    return api.post("/api/financeiro/conexoes/", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },

  /**
   * Atualiza uma conexão **existente** (ticket `FIN-35`).
   *
   * Serve para trocar a credencial e/ou renovar o certificado **sem perder o que já está ligado à
   * conexão** — a conta, as importações e as transações classificadas. Remover e recriar apagaria
   * tudo isso em cascata, que foi o risco medido em 26/09 (a Casa tinha 10 transações, 6
   * classificadas).
   *
   * O que não for enviado **não é apagado**: mandar só o certificado novo mantém as credenciais, e
   * vice-versa (o serializer trata campo ausente como "manter").
   *
   * @param {number} id                      id da conexão
   * @param {Object} payload                 os mesmos campos de `criarConexao`, todos opcionais
   */
  atualizarConexao(id, { credenciais = null, certificado = null, chave = null, senha_certificado = "" } = {}) {
    const formData = new FormData();
    if (credenciais) formData.append("credenciais", JSON.stringify(credenciais));
    if (certificado) formData.append("certificado", certificado);
    if (chave) formData.append("chave", chave);
    if (senha_certificado) formData.append("senha_certificado", senha_certificado);
    return api.patch(`/api/financeiro/conexoes/${id}/`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },

  /** Testa a autenticação de uma conexão. Retorna { ok, mensagem, saldo? }. */
  testarConexao(conexaoId) {
    return api.post(`/api/financeiro/conexoes/${conexaoId}/testar/`);
  },

  /** Remove uma conexão bancária. */
  removerConexao(conexaoId) {
    return api.delete(`/api/financeiro/conexoes/${conexaoId}/`);
  },

  /**
   * Sincroniza o extrato de uma conta em um período.
   * @param {number} contaId
   * @param {{data_inicio: string, data_fim: string}} periodo
   */
  sincronizarConta(contaId, { data_inicio, data_fim }) {
    return api.post(`/api/financeiro/contas/${contaId}/sincronizar/`, {
      data_inicio,
      data_fim,
    });
  },

  /**
   * Lista as transações importadas de uma conta no período.
   * @param {Object} params { conta, data_inicio, data_fim, classificacao, ... }
   *   `classificacao` aceita "nao_classificadas", "classificadas" ou um código do plano.
   *   O `resumo` da resposta sempre mede o escopo (conta/período), não o recorte aplicado.
   */
  getTransacoes(params = {}) {
    return api.get("/api/financeiro/transacoes/", { params });
  },

  /**
   * Só o termômetro do extrato (quanto falta classificar), sem carregar as linhas.
   * Aceita os mesmos filtros de `getTransacoes`.
   * @param {Object} params { conta, data_inicio, data_fim, ... }
   */
  getResumoTransacoes(params = {}) {
    return api.get("/api/financeiro/transacoes/resumo/", { params });
  },

  /**
   * O que falta classificar, agrupado pela contraparte — com os `ids` de cada grupo.
   * É o caminho para resolver várias linhas iguais com uma escolha só.
   * Resposta: { grupos: [{ contraparte_*, linhas, valor, tipos, ids, ... }],
   *             contrapartes, linhas, resumo }.
   * @param {Object} params { conta, data_inicio, data_fim, cnpj, busca }
   */
  getPendentesPorContraparte(params = {}) {
    return api.get("/api/financeiro/transacoes/pendentes-por-contraparte/", { params });
  },

  /**
   * Catálogo de categorias do plano de contas, a fonte da lista de classificação.
   * A lista vem do backend para ser a mesma que o motor de classificação usa.
   * Resposta: { categorias: [...], grupos: [{ nome, categorias }] }.
   */
  getCategorias() {
    return api.get("/api/financeiro/categorias/");
  },

  /**
   * Aplica uma mesma categoria a várias transações de uma vez.
   * @param {number[]} ids
   * @param {string} classificacao código do plano ("" limpa a classificação)
   */
  classificarLote(ids, classificacao) {
    return api.post("/api/financeiro/transacoes/classificar-lote/", { ids, classificacao });
  },

  /**
   * Roda a classificação automática sobre as transações já gravadas.
   * @param {boolean} incluirUsuario true também refaz o que o usuário classificou à mão;
   *   false (padrão) preserva a decisão do dono.
   */
  reclassificar(incluirUsuario = false) {
    return api.post("/api/financeiro/transacoes/reclassificar/", {
      incluir_usuario: !!incluirUsuario,
    });
  },

  /**
   * Atualiza a classificação/concilição de uma transação.
   * @param {number} transacaoId
   * @param {{classificacao?: string, conciliado?: boolean}} payload
   */
  atualizarTransacao(transacaoId, payload) {
    return api.patch(`/api/financeiro/transacoes/${transacaoId}/`, payload);
  },

  /**
   * Importa extrato a partir de arquivo OFX/CSV (multipart).
   * @param {number} contaId
   * @param {File} arquivo
   * @param {string} formato  "ofx" | "csv" (vindo de formatos_arquivo do banco)
   */
  importarArquivo(contaId, arquivo, formato) {
    const formData = new FormData();
    formData.append("arquivo", arquivo);
    formData.append("formato", formato);
    return api.post(`/api/financeiro/contas/${contaId}/importar-arquivo/`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
};
