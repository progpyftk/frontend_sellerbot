import { api } from "src/boot/axios";

// Tela de acessos (backend: app_users/acessos.py). Dev e master recebem todos os logins; o cliente, só o usuário extra dele.
const URL = "/users/acessos/";

export default {
  listar: () => api.get(URL),
  criar: (dados) => api.post(URL, dados),
  mudar: (id, dados) => api.patch(`${URL}${id}/`, dados),
  novaSenha: (id) => api.post(`${URL}${id}/senha/`),
};
