import { defineStore } from "pinia";
import { api } from "boot/axios";
import { AREA_POR_ROTA } from "src/utils/acessos";

// Veja se não há duas linhas importando as mesmas coisas do tokenService
import {
  getAccessToken, getRefreshToken,
  setAccessToken, setRefreshToken, clearTokens
} from "src/services/tokenService";

import { conferirCliente, emVisaoGlobal } from "src/services/clienteService";

// Nunca restaurar a liberação do Atendimento pelo cache de uma sessão anterior.
function usuarioSalvo() {
  const user = JSON.parse(localStorage.getItem("currentUser"));
  if (user) delete user.atendimento_habilitado;
  return user;
}

export const useStore = defineStore("main", {
  state: () => ({
    authToken: getAccessToken() || "",
    refreshToken: getRefreshToken() || "",
    currentUser: usuarioSalvo(),
    currentRoute: null, // tela aberta: decide se a área dela é só de consulta
    sessionChecked: false, // dados do usuário já conferidos no servidor nesta carga da página
  }),

  // Um getter para a interface saber facilmente se está logado
  getters: {
    isAuthenticated: (state) => !!state.authToken,
    isReadOnly: (state) => emVisaoGlobal(state.currentUser) || state.currentUser?.is_read_only === true || state.currentUser?.role === "read_only" ||
      state.currentUser?.areas?.[AREA_POR_ROTA[state.currentRoute]] === "consulta",
    canWrite() { return !this.isReadOnly },
  },

  actions: {
    // Agora recebe os dados do usuário vindos do login para economizar requisições
    loginUser(accessToken, refreshToken, userData = null) {
      this.updateTokensState(accessToken, refreshToken);

      if (userData) {
        this.currentUser = userData;
        conferirCliente(userData);
        localStorage.setItem("currentUser", JSON.stringify(this.currentUser));
      } else {
        this.fetchCurrentUser();
      }
    },

    // Separa a lógica de salvar os tokens no state e no storage
    updateTokensState(accessToken, refreshToken) {
      this.authToken = accessToken;
      this.refreshToken = refreshToken;

      setAccessToken(accessToken);
      if (refreshToken) setRefreshToken(refreshToken);

      api.defaults.headers.common["Authorization"] = `Bearer ${accessToken}`;
    },

    // Atualiza áreas e dados da sessão salva sem derrubar o login por falha de rede.
    async refreshSession() {
      this.sessionChecked = true;
      try {
        const { data } = await api.get("/users/me/");
        if (!this.isAuthenticated) return;
        this.currentUser = data;
        localStorage.setItem("currentUser", JSON.stringify(data));
        // O cliente aberto saiu da lista deste login: recarrega para não deixar dados dele na tela.
        if (conferirCliente(data)) window.location.reload();
      } catch (error) {
        console.error("Erro ao atualizar a sessão:", error);
      }
    },

    async fetchCurrentUser() {
      try {
        const response = await api.get("/users/me/");
        this.currentUser = response.data;
        conferirCliente(response.data);
        localStorage.setItem("currentUser", JSON.stringify(this.currentUser));
      } catch (error) {
        console.error("Erro ao buscar o usuário atual:", error);
        this.logoutUser();
      }
    },

    async logoutUser() {
      // Invalida o refresh token no servidor (blacklist)
      if (this.refreshToken) {
        try {
          await api.post("/users/logout/", { refresh: this.refreshToken });
        } catch (_) {
          // Ignora erros — prossegue com limpeza local independente
        }
      }

      this.authToken = "";
      this.refreshToken = "";
      this.currentUser = null;
      this.sessionChecked = false;

      clearTokens();
      delete api.defaults.headers.common["Authorization"];

      if (this.$router) {
        this.$router.push("/login");
      }
    }
  },
});
