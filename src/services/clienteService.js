// Cliente aberto por dev, master ou equipe (ACS-3). O servidor confere a permissão em cada chamada
// (backend: app_users/authentication.py).
//
// Vale por aba: com um valor só para o navegador, trocar o cliente em uma aba faria a outra, ainda com
// a tela do cliente anterior, gravar no cliente errado. O localStorage só guarda o último, para abas novas.
const CHAVE = "clienteAberto";

export const getClienteId = () => {
  const daAba = sessionStorage.getItem(CHAVE);
  if (daAba) return Number(daAba);
  const ultimo = localStorage.getItem(CHAVE);
  if (ultimo) sessionStorage.setItem(CHAVE, ultimo);
  return ultimo ? Number(ultimo) : null;
};

export const setClienteId = (id) => {
  sessionStorage.setItem(CHAVE, id);
  localStorage.setItem(CHAVE, id);
};

export const limparCliente = () => {
  sessionStorage.removeItem(CHAVE);
  localStorage.removeItem(CHAVE);
};

/** Dev e master veem a soma de todos os clientes, só para consulta. */
export const TODOS = 0;
export const podeVerTodos = (user) => ["dev", "master"].includes(user?.nivel);
export const emVisaoGlobal = (user) => podeVerTodos(user) && !getClienteId();

/** Acerta o cliente aberto com a lista do login. Devolve true quando ele mudou. */
export const conferirCliente = (user) => {
  const clientes = user?.clientes || [];
  const atual = getClienteId();
  if (clientes.some((cliente) => cliente.id === atual)) return false;
  if (podeVerTodos(user)) setClienteId(TODOS);
  else if (clientes.length) setClienteId(clientes[0].id);
  else limparCliente();
  return (getClienteId() || null) !== (atual || null);
};

export const cabecalhoCliente = () => {
  const id = getClienteId();
  return id ? { "X-Cliente": String(id) } : {};
};
