// Barra de envío gratis de un paquete (tipo «te faltan X € para el envío
// gratis»), para el carrito y el resumen de totales.
//
// - Le falta algo: «Te faltan X € para el envío gratis» y una barra amarilla
//   que se llena (animada) según lo que lleva ese paquete. Debajo, desde
//   cuánto es gratis CON ESOS PRODUCTOS (el umbral real del servidor, nunca un
//   número fijo).
// - Ya es gratis: «¡Envío gratis en este paquete! 🎉» con la barra llena en
//   verde y un pequeño salto al conseguirlo.
// - No puede ser gratis (más de 5 kg o margen que no da): no se enseña barra
//   ni se promete nada; lo dice quien la usa.
//
// Sin urgencia ni descuentos: solo lo que pasa de verdad con ese paquete.
// Con «reducir movimiento», sin animaciones.
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming, ZoomIn } from 'react-native-reanimated';
import type { ResumenCarrito } from '../lib/api';
import { euros } from '../lib/dinero';
import { colors, font, radius } from '../theme/tokens';

type EnvioPaquete = Pick<
  ResumenCarrito['envios'][number],
  'subtotalCent' | 'envioCent' | 'faltaParaEnvioGratisCent' | 'envioGratisDesdeCent' | 'envioGratisPosible'
>;

/** 'gratis' | 'falta' | null (sin barra: no puede ser gratis). */
export function estadoBarra(e: EnvioPaquete): 'gratis' | 'falta' | null {
  if (e.envioCent === 0 && e.subtotalCent > 0) return 'gratis';
  if (e.envioGratisPosible && e.faltaParaEnvioGratisCent > 0) return 'falta';
  return null;
}

/** Lo que lleva el paquete respecto a su umbral, de 0 a 1. */
export function progresoEnvio(e: EnvioPaquete): number {
  if (estadoBarra(e) === 'gratis') return 1;
  if (e.envioGratisDesdeCent <= 0) return 0;
  return Math.max(0, Math.min(1, e.subtotalCent / e.envioGratisDesdeCent));
}

/**
 * `etiqueta`: delante del texto cuando hay varios paquetes ("Paquete 2").
 * `compacta`: versión pequeña para el resumen de totales.
 */
export function BarraEnvioGratis({ e, etiqueta, compacta }: { e: EnvioPaquete; etiqueta?: string; compacta?: boolean }) {
  const estado = estadoBarra(e);
  const quieto = useReducedMotion();
  const progreso = progresoEnvio(e);
  const [ancho, setAncho] = useState(0);
  const relleno = useSharedValue(quieto ? progreso : 0);

  useEffect(() => {
    relleno.value = quieto ? progreso : withTiming(progreso, { duration: 650 });
  }, [progreso, quieto, relleno]);

  // Salto al llegar al envío gratis
  const salto = useSharedValue(1);
  useEffect(() => {
    if (estado !== 'gratis' || quieto) return;
    salto.value = 0.94;
    salto.value = withSpring(1, { damping: 7, stiffness: 180 });
  }, [estado, quieto, salto]);

  const estiloRelleno = useAnimatedStyle(() => ({ width: ancho * relleno.value }));
  const estiloSalto = useAnimatedStyle(() => ({ transform: [{ scale: salto.value }] }));

  if (!estado) return null;
  const gratis = estado === 'gratis';
  const alto = compacta ? 8 : 12;
  const texto = compacta ? 14 : 15;
  const prefijo = etiqueta ? `${etiqueta}: ` : '';

  return (
    <Animated.View
      style={[
        {
          gap: compacta ? 6 : 8,
          borderRadius: radius.md,
          padding: compacta ? 0 : 12,
          backgroundColor: compacta ? 'transparent' : gratis ? 'rgba(31,138,76,0.12)' : colors.blanco,
          borderWidth: compacta ? 0 : 1,
          borderColor: gratis ? colors.verde : colors.linea,
        },
        estiloSalto,
      ]}
    >
      {gratis ? (
        <Animated.View entering={quieto ? undefined : ZoomIn.springify().damping(12)}>
          <Text style={{ fontFamily: font.tituloBold, fontSize: compacta ? 14 : 16, color: colors.verde }}>
            {prefijo}¡Envío gratis en este paquete! 🎉
          </Text>
        </Animated.View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {compacta ? null : (
            <View
              style={{
                width: 30,
                height: 30,
                borderRadius: 15,
                backgroundColor: colors.amarillo,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontSize: 15 }} accessible={false}>
                🚚
              </Text>
            </View>
          )}
          <Text style={{ flex: 1, fontFamily: font.texto, fontSize: texto, color: colors.tinta }}>
            {prefijo}Te faltan{' '}
            <Text style={{ fontFamily: font.tituloBold }}>{euros(e.faltaParaEnvioGratisCent)}</Text> para el envío gratis
          </Text>
        </View>
      )}
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={gratis ? 'Envío gratis conseguido' : `Llevas ${euros(e.subtotalCent)} de ${euros(e.envioGratisDesdeCent)} para el envío gratis`}
        accessibilityValue={{ min: 0, max: 100, now: Math.round(progreso * 100) }}
        onLayout={(ev) => setAncho(ev.nativeEvent.layout.width)}
        style={{ height: alto, backgroundColor: colors.linea, borderRadius: 99, overflow: 'hidden' }}
      >
        <Animated.View
          style={[
            {
              height: '100%',
              borderRadius: 99,
              backgroundColor: gratis ? colors.verde : colors.amarillo,
            },
            estiloRelleno,
          ]}
        />
      </View>
      {gratis || compacta ? null : (
        <Text style={{ fontFamily: font.texto, fontSize: 13, color: colors.apagado }}>
          Con estos productos, este paquete va gratis desde {euros(e.envioGratisDesdeCent)}.
        </Text>
      )}
    </Animated.View>
  );
}
