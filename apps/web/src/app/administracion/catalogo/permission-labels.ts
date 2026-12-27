import type { TeamPermission } from "@ccraices/shared/supplier-catalog";

export const permissionLabels = {
  owner: "Dueño de tienda",
  requests: "Consultar y enviar solicitudes",
  orders: "Gestionar pedidos y despachos",
  create_product: "Crear y publicar productos",
  edit_details: "Editar ficha, categoría y foto",
  change_price: "Cambiar precios",
  adjust_stock: "Ajustar inventario",
  retire_product: "Retirar productos",
  review: "Aprobar o rechazar solicitudes",
  publish: "Publicar cambios aprobados",
  edit_copy: "Editar solo nombre y descripción",
} satisfies Record<TeamPermission, string>;
