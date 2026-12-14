// Carrito: líneas con cantidad, resumen con envío y, en cada paquete, la
// barra de "Te faltan X € para el envío gratis" (ui/barra-envio-gratis.tsx;
// para subir el ticket medio: el envío se come el margen de lo barato).
import {
  Link,
  router,
  useFocusEffect,
  useLocalSearchParams,
} from "expo-router";
import { useCallback, useState } from "react";
import {
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { api, ResumenCarrito } from "../../lib/api";
import { TarjetaProducto } from "../../ui/tarjeta-producto";
import { useCarrito } from "../../lib/carrito";
import { euros } from "../../lib/dinero";
import { colors, font, radius } from "../../theme/tokens";
import { Arte } from "../../ui/arte";
import { Pantalla } from "../../ui/pantalla";
import { Paso } from "../../ui/paso";
import { ResumenTotales } from "../../ui/resumen-totales";
import { BarraEnvioGratis, estadoBarra } from "../../ui/barra-envio-gratis";
import {
  Aviso,
  Boton,
  Cargando,
  Envoltorio,
  Texto,
  Titulo,
} from "../../ui/primitivos";
import { useTema } from '../../lib/tema';
import { titulos } from '../../lib/seo';

export default function Carrito() {
  useTema(); // se repinta al cambiar de modo
  const { lineas, fijarCantidad, quitar } = useCarrito();
  const { width } = useWindowDimensions();
  const ancha = width >= 820;
  const { pago } = useLocalSearchParams<{ pago?: string }>();
  const [r, setR] = useState<ResumenCarrito | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!lineas.length) {
        setR(null);
        return;
      }
      api.carrito(lineas).then(
        (res) => {
          setR(res);
          setError(null);
          // Lo que el servidor ha quitado (agotado) o recortado, también aquí
          for (const l of lineas) {
            const s = res.lineas.find((x) => x.productoId === l.productoId);
            if (!s) quitar(l.productoId);
            else if (s.cantidad !== l.cantidad)
              fijarCantidad(l.productoId, s.cantidad);
          }
        },
        (e: Error) => setError(e.message),
      );
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [JSON.stringify(lineas)]),
  );

  if (!lineas.length) {
    return (
      <Pantalla titulo={titulos.carrito} noIndexar>
        <Envoltorio
          estilo={{ paddingVertical: 48, alignItems: "center", gap: 16 }}
        >
          <Titulo>Tu carrito está vacío</Titulo>
          <Texto apagado>Echa un vistazo a los chollos del día.</Texto>
          <Boton onPress={() => router.push("/")}>Ver chollos</Boton>
        </Envoltorio>
      </Pantalla>
    );
  }

  return (
    <Pantalla titulo={titulos.carrito} noIndexar>
      <Envoltorio estilo={{ paddingVertical: 24, gap: 20 }}>
        <Titulo>Tu carrito</Titulo>
        {pago === "cancelado" ? (
          <Aviso>No se ha cobrado nada. Tu carrito sigue aquí.</Aviso>
        ) : null}
        {error ? <Aviso tipo="error">{error}</Aviso> : null}
        {r?.avisos.map((a) => (
          <Aviso key={a}>{a}</Aviso>
        ))}
        {!r && !error ? <Cargando /> : null}
        {r ? (
          <View
            style={{
              flexDirection: ancha ? "row" : "column",
              gap: 24,
              alignItems: "flex-start",
            }}
          >
            <View style={{ flex: 1, width: "100%", gap: 12 }}>
              {r.envios.map((e, i) => {
                const suyas = r.lineas.filter((l) => l.paquete === i);
                return (
                  <View key={i} style={{ gap: 12 }}>
                    {r.envios.length > 1 ? (
                      <Text
                        style={{
                          fontFamily: font.tituloBold,
                          fontSize: 17,
                          color: colors.tinta,
                          marginTop: i ? 8 : 0,
                        }}
                      >
                        Paquete {i + 1}
                      </Text>
                    ) : null}
                    {suyas.map((l) => (
                      <View
                        key={l.productoId}
                        style={{
                          flexDirection: "row",
                          gap: 14,
                          alignItems: "center",
                          borderWidth: 1,
                          borderColor: colors.linea,
                          borderRadius: radius.md,
                          padding: 10,
                        }}
                      >
                        <Link
                          href={`/producto/${l.productoId}`}
                          style={{ width: 84 }}
                        >
                          <Arte
                            imagen={l.imagen}
                            color={l.categoriaColor}
                            categoriaId={l.categoriaId}
                            nombre={l.nombre}
                            radio={radius.sm}
                            estilo={{ width: 84 }}
                          />
                        </Link>
                        <View style={{ flex: 1, gap: 4 }}>
                          <Link href={`/producto/${l.productoId}`}>
                            <Text
                              numberOfLines={2}
                              style={{
                                fontFamily: font.semi,
                                color: colors.tinta,
                              }}
                            >
                              {l.nombre}
                            </Text>
                          </Link>
                          <Texto apagado estilo={{ fontSize: 13 }}>
                            {l.opcion ? `${l.opcion} · ` : ""}llega en{" "}
                            {l.plazo.min}–{l.plazo.max} días
                          </Texto>
                          <View
                            style={{
                              flexDirection: "row",
                              alignItems: "center",
                              justifyContent: "space-between",
                              flexWrap: "wrap",
                              gap: 8,
                            }}
                          >
                            <Paso
                              valor={l.cantidad}
                              cambiar={(n) => fijarCantidad(l.productoId, n)}
                            />
                            <Text
                              style={{
                                fontFamily: font.titulo,
                                fontSize: 20,
                                color: colors.tinta,
                              }}
                            >
                              {euros(l.totalCent)}
                            </Text>
                          </View>
                          <Pressable
                            onPress={() => quitar(l.productoId)}
                            accessibilityRole="button"
                          >
                            <Text
                              style={{
                                color: colors.apagado,
                                textDecorationLine: "underline",
                                fontSize: 14,
                              }}
                            >
                              Eliminar
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    ))}
                    <EnvioDelPaquete e={e} ancla={suyas[0]?.productoId} />
                  </View>
                );
              })}
            </View>
            <View
              style={{
                width: ancha ? 340 : "100%",
                backgroundColor: colors.suave,
                borderRadius: 14,
                padding: 20,
                gap: 16,
              }}
            >
              <ResumenTotales r={r} sinFaltas />
              <Boton
                onPress={() => router.push("/checkout")}
                desactivado={!r.lineas.length}
              >
                Tramitar pedido
              </Boton>
              <Texto apagado estilo={{ fontSize: 13 }}>
                IVA incluido. Pago seguro con tarjeta.
              </Texto>
            </View>
          </View>
        ) : null}
      </Envoltorio>
    </Pantalla>
  );
}

/**
 * Bajo cada paquete: la barra de envío gratis («Te faltan X € para el envío
 * gratis» o «¡Envío gratis en este paquete! 🎉») y productos que van en ese
 * mismo paquete (añadirlos no suma otro envío), con «Ver todos los que
 * combinan con este paquete» (/combinar). Sin proveedores.
 */
function EnvioDelPaquete({
  e,
  ancla,
}: {
  e: ResumenCarrito["envios"][number];
  // Un producto de este paquete: dice a /combinar de qué paquete se trata
  ancla?: string;
}) {
  const conBarra = estadoBarra(e) !== null;
  return (
    <View
      style={{
        gap: 10,
        backgroundColor: colors.suave,
        borderRadius: radius.md,
        padding: 12,
      }}
    >
      {conBarra ? (
        <BarraEnvioGratis e={e} />
      ) : (
        // No puede ir gratis (más de 5 kg o productos que no lo permiten): sin promesas
        <Texto estilo={{ fontSize: 14 }}>
          {"Envío de este paquete: " + euros(e.envioCent) + (e.nota ? ". " + e.nota : "")}
        </Texto>
      )}
      {e.sugerencias.length ? (
        <View style={{ gap: 8 }}>
          <Texto estilo={{ fontSize: 14, fontFamily: font.semi }}>
            Añade más a este envío: no pagas un envío extra
          </Texto>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 10 }}
          >
            {e.sugerencias.map((p) => (
              <TarjetaProducto key={p.id} p={p} ancho={160} />
            ))}
          </ScrollView>
        </View>
      ) : null}
      {conBarra && ancla ? (
        // TODOS los que caben en este paquete y le ayudan a llegar al envío gratis
        <Boton
          variante="fantasma"
          onPress={() =>
            router.push({ pathname: "/combinar", params: { ancla } })
          }
        >
          Ver todos los que combinan con este paquete
        </Boton>
      ) : null}
    </View>
  );
}
