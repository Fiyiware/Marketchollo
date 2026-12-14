// «Ver todos los que combinan con este paquete» (14/12/2026, aprobado por
// Luiggi): TODOS los productos que pueden ir en el mismo paquete que un
// producto del carrito, sin sumar otro envío, y con los que ese paquete puede
// llegar al envío gratis (o seguir siéndolo).
//
// Un producto combina si, añadiendo una unidad:
//  - va en el MISMO paquete (mismo proveedor y proveedor interno, y sin pasar
//    del máximo de productos distintos por paquete: si no, saldría otro envío),
//  - el paquete no pasa del peso máximo del envío gratis (5 kg), y
//  - el paquete sigue pudiendo ser gratis según las reglas de siempre
//    (calcularCarrito: 59 €, PVP mínimo, ≥ 2 € de beneficio y ≥ 10 % de margen
//    pagando nosotros el envío). Lo que lo impediría no se enseña.
//
// Orden: primero los que completan lo que falta, del más barato al más caro
// (el que menos se pasa); luego los que se quedan cerca, del que menos deja
// por completar al que más. Empates: el orden en que llegan (más vendidos).
//
// Se simula con calcularCarrito, así lo que se promete aquí es lo mismo que
// luego se cobra. Solo con las líneas de ese proveedor: los demás paquetes no
// cambian. No toca precios.
import { calcularCarrito, ContextoCarrito, LineaPedida, ProductoParaCarrito, REGLAS_GRATIS_POR_DEFECTO, ResumenCarrito } from './calculo';

export interface Combinacion {
  productoId: string;
  /** Lo que faltaría para el envío gratis después de añadirlo (0: ya es gratis) */
  faltaDespuesCent: number;
  /** Con él, el paquete tiene envío gratis */
  consigueEnvioGratis: boolean;
}

export interface ResultadoCombinan {
  /** Índice del paquete del ancla en el carrito entero (el de `envios`) */
  paquete: number;
  resumen: ResumenCarrito;
  combinan: Combinacion[];
  /** Por qué no hay ninguno, si no lo hay (sin márgenes ni proveedores) */
  motivo: string | null;
}

const clave = (p: { proveedorId: string; subproveedor: string | null }) => `${p.proveedorId}::${p.subproveedor ?? ''}`;

/** El paquete de `r` en el que va `productoId` (−1 si no está). */
function paqueteDe(r: ResumenCarrito, productoId: string): number {
  return r.paquetes.findIndex((p) => p.lineas.some((l) => l.productoId === productoId));
}

/**
 * `ancla`: un producto que ya está en el carrito; define el paquete.
 * `candidatos`: productos de la tienda, en el orden de desempate (más vendidos
 * primero). Los que no sean del mismo proveedor interno se descartan aquí.
 * null si el ancla no está en el carrito.
 */
export function productosQueCombinan(
  pedidas: LineaPedida[],
  productos: Map<string, ProductoParaCarrito>,
  ctx: ContextoCarrito,
  ancla: string,
  candidatos: ProductoParaCarrito[],
): ResultadoCombinan | null {
  const resumen = calcularCarrito(pedidas, productos, ctx);
  const paquete = paqueteDe(resumen, ancla);
  if (paquete < 0) return null;
  const reglas = ctx.reglasGratis ?? REGLAS_GRATIS_POR_DEFECTO;
  const suyo = resumen.paquetes[paquete];
  const base = { resumen, paquete };

  if (suyo.pesoGramos > reglas.pesoMaxGramos) {
    return { ...base, combinan: [], motivo: `Los paquetes de más de ${reglas.pesoMaxGramos / 1000} kg no tienen envío gratis.` };
  }

  // Solo las líneas de este proveedor interno: los demás paquetes no cambian
  const grupo = clave(suyo);
  const delGrupo: LineaPedida[] = resumen.lineas
    .filter((l) => clave(l) === grupo)
    .map((l) => ({ productoId: l.productoId, cantidad: l.cantidad }));
  const antes = calcularCarrito(delGrupo, productos, ctx);
  const enCarrito = new Set(resumen.lineas.map((l) => l.productoId));

  const combinan: (Combinacion & { precioCent: number; orden: number })[] = [];
  candidatos.forEach((c, orden) => {
    if (enCarrito.has(c.id) || clave(c) !== grupo || !c.activo || c.stock <= 0) return;
    if (suyo.pesoGramos + c.pesoGramos > reglas.pesoMaxGramos) return;
    const conEl = new Map(productos).set(c.id, c);
    const r = calcularCarrito([...delGrupo, { productoId: c.id, cantidad: 1 }], conEl, ctx);
    // Otro paquete más (máximo de productos distintos): ya no "combina"
    if (r.paquetes.length !== antes.paquetes.length) return;
    const i = paqueteDe(r, c.id);
    if (i < 0 || i !== paqueteDe(r, ancla)) return;
    const e = r.envios[i];
    if (!e.gratis && !e.envioGratisPosible) return;
    combinan.push({
      productoId: c.id,
      faltaDespuesCent: e.gratis ? 0 : e.faltaParaEnvioGratisCent,
      consigueEnvioGratis: e.gratis,
      precioCent: c.pvpCent,
      orden,
    });
  });

  combinan.sort(
    (a, b) =>
      a.faltaDespuesCent - b.faltaDespuesCent ||
      // Los que completan: el que menos se pasa (más barato) primero
      (a.consigueEnvioGratis ? a.precioCent - b.precioCent : 0) ||
      a.orden - b.orden,
  );

  return {
    ...base,
    combinan: combinan.map(({ productoId, faltaDespuesCent, consigueEnvioGratis }) => ({ productoId, faltaDespuesCent, consigueEnvioGratis })),
    motivo: combinan.length ? null : 'Ahora mismo no hay más productos que puedan ir en este paquete.',
  };
}
