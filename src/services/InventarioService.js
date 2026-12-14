import { api } from "src/boot/axios";

/** Inventário valorizado (sprint INV): fotos do estoque e o quadro estoque pago × em aberto. */
export default {
  /** INV-9: quadro da semana (`{ data }` opcional; sem data, a última) com categorias, fotos e histórico. */
  getPagoAberto(params) {
    return api.get("/api/erps/inventario/pago-aberto/", { params });
  },
};
