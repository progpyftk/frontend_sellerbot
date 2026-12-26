// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { cabecalhoCliente, conferirCliente, emVisaoGlobal, getClienteId, limparCliente, setClienteId } from "src/services/clienteService";

const equipe = { clientes: [{ id: 1, nome: "Dose Verde" }, { id: 2, nome: "Livpro" }] };

describe("cliente aberto", () => {
  beforeEach(limparCliente);

  it("abre o primeiro cliente e mantém a escolha válida", () => {
    expect(conferirCliente(equipe)).toBe(true);
    expect(cabecalhoCliente()).toEqual({ "X-Cliente": "1" });
    setClienteId(2);
    expect(conferirCliente(equipe)).toBe(false);
    expect(getClienteId()).toBe(2);
  });

  it("sai do cliente que deixou de estar liberado", () => {
    setClienteId(9);
    expect(conferirCliente(equipe)).toBe(true);
    expect(getClienteId()).toBe(1);
  });

  it("login de cliente não envia cabeçalho", () => {
    setClienteId(1);
    conferirCliente({ nivel: null, clientes: [] });
    expect(cabecalhoCliente()).toEqual({});
  });

  it("dev e master começam em todos os clientes, sem cabeçalho", () => {
    const master = { nivel: "master", ...equipe };
    expect(conferirCliente(master)).toBe(false);
    expect(cabecalhoCliente()).toEqual({});
    expect(emVisaoGlobal(master)).toBe(true);
    setClienteId(2);
    expect(emVisaoGlobal(master)).toBe(false);
    expect(emVisaoGlobal({ nivel: "equipe" })).toBe(false);
  });

  it("outra aba trocar de cliente não muda esta", () => {
    setClienteId(1);
    localStorage.setItem("clienteAberto", "2");
    expect(getClienteId()).toBe(1);
  });
});
