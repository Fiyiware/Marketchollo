// Tramitar pedido: dirección de envío, método de pago y resumen.
//
// SIN CUENTA (12/12/2026): basta con el correo y el teléfono. El pedido se
// sigue con el enlace firmado que le llega por correo (/pedido/MC-…?t=…), el
// mismo al que vuelve tras pagar. Entrar en la cuenta es opcional.
//
// Métodos: "Paga al recibir" (contra reembolso: el pedido sale ya y se paga al
// repartidor) y tarjeta (Stripe). Sin Stripe configurado, solo al recibir: el
// pago simulado no existe en producción.
//
// En la web se va a la página de Stripe y se vuelve a /pedido/<id>. En el
// móvil se abre en el navegador seguro del sistema y Stripe vuelve a la app
// por marketchollo://. El pedido solo se da por pagado cuando Stripe avisa al
// servidor (webhook), no por haber vuelto.
import { origenActual } from '../lib/origen';
import { Link, router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Platform, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { capturar } from '../lib/analytics';
import { api, Direccion, MetodoPago, ResumenCarrito } from '../lib/api';
import { guardar, leer } from '../lib/almacen';
import { useCarrito } from '../lib/carrito';
import { euros } from '../lib/dinero';
import { provinciaDeCodigoPostal } from '../lib/provincias';
import { useSesion } from '../lib/sesion';
import { useTienda } from '../lib/tienda';
import { colors, font, radius } from '../theme/tokens';
import { Campo } from '../ui/campo';
import { FormularioAcceso } from '../ui/formulario-acceso';
import { Pantalla } from '../ui/pantalla';
import { Aviso, Boton, Cargando, Envoltorio, Texto, Titulo } from '../ui/primitivos';
import { ResumenTotales } from '../ui/resumen-totales';
import { titulos } from '../lib/seo';

const VACIA: Direccion = { nombre: '', apellidos: '', telefono: '', direccion: '', ciudad: '', provincia: '', codigoPostal: '' };
const CLAVE_DIRECCION = 'mc-direccion';
const CLAVE_CORREO = 'mc-correo';
const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function Checkout() {
  const { sesion } = useSesion();
  const { lineas, vaciar } = useCarrito();
  const { width } = useWindowDimensions();
  const ancha = width >= 820;
  const [d, setD] = useState<Direccion>(VACIA);
  const [r, setR] = useState<ResumenCarrito | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pagando, setPagando] = useState(false);
  const { pagos, plazoDevolucionDias } = useTienda();
  // Por defecto: tarjeta si la hay; si no, pago al recibir
  const [metodo, setMetodo] = useState<MetodoPago>(pagos.tarjeta ? 'tarjeta' : 'contra_reembolso');
  // Sin cuenta: el correo para el resumen y el enlace al pedido
  const [correo, setCorreo] = useState('');
  const [verAcceso, setVerAcceso] = useState(false);

  // Paso del embudo: carrito → checkout (con o sin cuenta)
  useEffect(() => {
    if (lineas.length) capturar('ver_checkout', { sin_cuenta: !sesion });
    // Solo al entrar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // La provincia guardada no se reutiliza: se vuelve a sacar del código
    // postal (una dirección guardada antes podía traer un valor basura).
    void leer<string>(CLAVE_CORREO).then((c) => c && setCorreo(c));
    void leer<Direccion>(CLAVE_DIRECCION).then((g) => g && setD({ ...VACIA, ...g, provincia: provinciaDeCodigoPostal(g.codigoPostal ?? '') ?? '' }));
  }, []);
  // La provincia sale SIEMPRE del código postal (no hay campo para escribirla)
  const provincia = provinciaDeCodigoPostal(d.codigoPostal);
  const cpCompleto = /^\d{5}$/.test(d.codigoPostal.trim());
  useEffect(() => {
    if (lineas.length) api.carrito(lineas, metodo).then(setR, (e: Error) => setError(e.message));
  }, [lineas, metodo]);

  const cod = r?.pago?.contraReembolso;
  const tarjeta = r?.pago?.tarjeta ?? pagos.tarjeta;
  // Si al recibir no se puede con este carrito y hay tarjeta, se pasa a tarjeta
  useEffect(() => {
    if (metodo === 'contra_reembolso' && cod && !cod.disponible && tarjeta) setMetodo('tarjeta');
  }, [metodo, cod, tarjeta]);
  const puedePagar = Boolean(r?.lineas.length) && (metodo === 'tarjeta' ? tarjeta : Boolean(cod?.disponible));

  const campo = (k: keyof Direccion) => ({ value: d[k], onChangeText: (v: string) => setD((x) => ({ ...x, [k]: v })) });

  /** Sin cuenta: se crea con el correo y se sigue con el enlace firmado. */
  const pagarSinCuenta = async (email: string, envio: Direccion) => {
    await guardar(CLAVE_CORREO, email);
    const pedido = await api.crearPedidoInvitado(email, lineas, envio, metodo, origenActual());
    const enlace = { pathname: '/pedido/[id]' as const, params: { id: pedido.numero, t: pedido.token } };
    if (pedido.metodoPago === 'contra_reembolso') {
      capturar('pedido_contra_reembolso', { total: pedido.totalCent / 100, sin_cuenta: true });
      vaciar();
      router.replace({ ...enlace, params: { ...enlace.params, pago: 'recibir' } });
      return;
    }
    capturar('iniciar_pago', { total: pedido.totalCent / 100, sin_cuenta: true });
    const pago = await api.pagarInvitado(pedido.numero, pedido.token, Platform.OS === 'web' ? 'web' : 'app');
    if ('pagado' in pago) {
      vaciar();
      router.replace({ ...enlace, params: { ...enlace.params, pago: 'ok' } });
      return;
    }
    if (Platform.OS === 'web') {
      vaciar();
      window.location.href = pago.url;
      return;
    }
    const vuelta = await WebBrowser.openAuthSessionAsync(pago.url, 'marketchollo://');
    if (vuelta.type === 'success' && vuelta.url.includes('pago=ok')) {
      vaciar();
      router.replace({ ...enlace, params: { ...enlace.params, pago: 'ok' } });
    } else {
      setError('No se ha completado el pago. No se ha cobrado nada.');
    }
  };

  const pagar = async () => {
    const email = correo.trim().toLowerCase();
    if (!sesion && !CORREO_VALIDO.test(email)) {
      setError('Pon un correo válido: ahí te mandamos el resumen y el enlace para seguir tu pedido.');
      return;
    }
    if ((['nombre', 'apellidos', 'telefono', 'direccion', 'ciudad', 'codigoPostal'] as const).some((k) => !d[k].trim())) {
      setError('Rellena todos los datos de envío.');
      return;
    }
    if (!provincia) {
      setError('Revisa el código postal: de momento solo enviamos a la península (sin Baleares, Canarias, Ceuta ni Melilla).');
      return;
    }
    if (!/^[+0-9 ]{9,16}$/.test(d.telefono.trim())) {
      setError('Pon un teléfono válido: el repartidor te llamará si hace falta.');
      return;
    }
    setPagando(true);
    setError(null);
    try {
      const envio = { ...d, provincia, codigoPostal: d.codigoPostal.trim(), telefono: d.telefono.trim() };
      await guardar(CLAVE_DIRECCION, envio);
      if (!sesion) {
        await pagarSinCuenta(email, envio);
        return;
      }
      const pedido = await api.crearPedido(sesion.accessToken, lineas, envio, metodo, origenActual());
      if (pedido.metodoPago === 'contra_reembolso') {
        capturar('pedido_contra_reembolso', { total: pedido.totalCent / 100 });
        vaciar();
        router.replace({ pathname: '/pedido/[id]', params: { id: pedido.id, pago: 'recibir' } });
        return;
      }
      capturar('iniciar_pago', { total: pedido.totalCent / 100 });
      const pago = await api.pagar(sesion.accessToken, pedido.id, Platform.OS === 'web' ? 'web' : 'app');
      if ('pagado' in pago) {
        // Sin Stripe configurado (desarrollo): pagado al momento.
        vaciar();
        router.replace({ pathname: '/pedido/[id]', params: { id: pedido.id, pago: 'ok' } });
        return;
      }
      if (Platform.OS === 'web') {
        vaciar();
        window.location.href = pago.url;
        return;
      }
      const vuelta = await WebBrowser.openAuthSessionAsync(pago.url, 'marketchollo://');
      if (vuelta.type === 'success' && vuelta.url.includes('pago=ok')) {
        vaciar();
        router.replace({ pathname: '/pedido/[id]', params: { id: pedido.id, pago: 'ok' } });
      } else {
        setError('No se ha completado el pago. No se ha cobrado nada.');
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPagando(false);
    }
  };

  if (!lineas.length) {
    return (
      <Pantalla atras titulo={titulos.checkout} noIndexar>
        <Envoltorio estilo={{ paddingVertical: 32, gap: 16 }}>
          <Titulo>Tu carrito está vacío</Titulo>
          <Boton onPress={() => router.replace('/')} estilo={{ alignSelf: 'flex-start' }}>
            Ver chollos
          </Boton>
        </Envoltorio>
      </Pantalla>
    );
  }

  return (
    <Pantalla atras titulo={titulos.checkout} noIndexar>
      <Envoltorio estilo={{ paddingVertical: 24, gap: 20 }}>
        <Titulo>Tramitar pedido</Titulo>
        {!sesion && verAcceso ? (
          <View style={{ gap: 12, maxWidth: 520 }}>
            <Texto apagado>Entra en tu cuenta y tus pedidos quedarán en «Mis pedidos». Es opcional.</Texto>
            <FormularioAcceso />
            <Pressable accessibilityRole="button" onPress={() => setVerAcceso(false)}>
              <Text style={{ fontFamily: font.medio, fontSize: 15, color: colors.tinta, textDecorationLine: 'underline' }}>
                Seguir sin cuenta
              </Text>
            </Pressable>
          </View>
        ) : (
          <View style={{ flexDirection: ancha ? 'row' : 'column', gap: 24, alignItems: 'flex-start' }}>
            <View style={{ flex: 1, width: '100%', gap: 12 }}>
              {!sesion ? (
                <View style={{ gap: 8 }}>
                  <Titulo nivel={3}>Tu correo</Titulo>
                  <Campo
                    etiqueta="Correo electrónico"
                    keyboardType="email-address"
                    autoComplete="email"
                    autoCapitalize="none"
                    value={correo}
                    onChangeText={setCorreo}
                  />
                  <Texto apagado estilo={{ fontSize: 13 }}>
                    No hace falta crear una cuenta: te mandamos el resumen y un enlace para seguir tu pedido y devolverlo.
                  </Texto>
                  <Pressable accessibilityRole="button" onPress={() => setVerAcceso(true)}>
                    <Text style={{ fontFamily: font.medio, fontSize: 14, color: colors.tinta, textDecorationLine: 'underline' }}>
                      ¿Tienes cuenta? Entra (opcional)
                    </Text>
                  </Pressable>
                </View>
              ) : null}
              <Titulo nivel={3}>Dirección de envío</Titulo>
              <Texto apagado estilo={{ fontSize: 13 }}>
                De momento enviamos solo a la península.
              </Texto>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                <Campo etiqueta="Nombre" autoComplete="given-name" {...campo('nombre')} />
                <Campo etiqueta="Apellidos" autoComplete="family-name" {...campo('apellidos')} />
              </View>
              <Campo etiqueta="Dirección" autoComplete="street-address" placeholder="Calle, número, piso" {...campo('direccion')} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                <Campo etiqueta="Código postal" keyboardType="number-pad" maxLength={5} autoComplete="postal-code" {...campo('codigoPostal')} />
                <Campo etiqueta="Ciudad" {...campo('ciudad')} />
              </View>
              <View accessible accessibilityLabel={`Provincia: ${provincia ?? 'según el código postal'}`} style={{ gap: 2 }}>
                <Text style={{ fontFamily: font.medio, fontSize: 14, color: colors.tinta }}>Provincia</Text>
                <Text
                  style={{
                    fontFamily: font.texto,
                    fontSize: 15,
                    color: cpCompleto && !provincia ? colors.rojo : provincia ? colors.tinta : colors.apagado,
                  }}
                >
                  {provincia
                    ? provincia
                    : cpCompleto
                      ? 'Ese código postal no es de la península: de momento no enviamos ahí.'
                      : 'Se rellena sola con el código postal.'}
                </Text>
              </View>
              <Campo etiqueta="Teléfono (obligatorio, para el repartidor)" keyboardType="phone-pad" autoComplete="tel" {...campo('telefono')} />

              <Titulo nivel={3} estilo={{ marginTop: 8 }}>
                Cómo quieres pagar
              </Titulo>
              <OpcionPago
                elegida={metodo === 'contra_reembolso'}
                desactivada={Boolean(cod && !cod.disponible)}
                titulo="Paga al recibir (contra reembolso)"
                detalle={
                  cod && !cod.disponible
                    ? cod.motivo ?? 'No disponible para este pedido.'
                    : `Pagas al repartidor cuando te llegue el pedido. ${
                        (cod?.recargoCent ?? pagos.recargoReembolsoCent) ? `Recargo de ${euros(cod?.recargoCent ?? pagos.recargoReembolsoCent)}.` : 'Sin recargo.'
                      }`
                }
                alElegir={() => setMetodo('contra_reembolso')}
              />
              {tarjeta ? (
                <OpcionPago
                  elegida={metodo === 'tarjeta'}
                  titulo="Tarjeta"
                  detalle="Pago seguro con Stripe."
                  alElegir={() => setMetodo('tarjeta')}
                />
              ) : null}
            </View>
            <View style={{ width: ancha ? 340 : '100%', backgroundColor: colors.suave, borderRadius: 14, padding: 20, gap: 16 }}>
              {r ? <ResumenTotales r={r} /> : <Cargando />}
              {error ? <Aviso tipo="error">{error}</Aviso> : null}
              <Boton onPress={pagar} cargando={pagando} desactivado={!puedePagar}>
                {metodo === 'contra_reembolso'
                  ? r
                    ? `Confirmar pedido · ${euros(r.totalCent)}`
                    : 'Confirmar pedido'
                  : r
                    ? `Pagar ${euros(r.totalCent)}`
                    : 'Pagar'}
              </Boton>
              <Texto apagado estilo={{ fontSize: 13 }}>
                {metodo === 'contra_reembolso' && r
                  ? `Pagarás ${euros(r.totalCent)} al repartidor. IVA incluido.`
                  : 'Pago seguro con Stripe. IVA incluido.'}
              </Texto>
              <Texto apagado estilo={{ fontSize: 13 }}>
                {`Tienes ${plazoDevolucionDias} días para devolverlo sin dar explicaciones y 3 años de garantía legal si sale defectuoso. `}
                <Link href="/devoluciones" style={{ textDecorationLine: 'underline' }}>
                  Devoluciones y garantía
                </Link>
              </Texto>
            </View>
          </View>
        )}
      </Envoltorio>
    </Pantalla>
  );
}

function OpcionPago({
  elegida,
  desactivada,
  titulo,
  detalle,
  alElegir,
}: {
  elegida: boolean;
  desactivada?: boolean;
  titulo: string;
  detalle: string;
  alElegir: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: elegida, disabled: desactivada }}
      accessibilityLabel={titulo}
      disabled={desactivada}
      onPress={alElegir}
      style={{
        flexDirection: 'row',
        gap: 12,
        alignItems: 'flex-start',
        padding: 14,
        borderRadius: radius.md,
        borderWidth: elegida ? 2 : 1,
        borderColor: elegida ? colors.tinta : colors.linea,
        backgroundColor: colors.blanco,
        opacity: desactivada ? 0.6 : 1,
      }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 11,
          borderWidth: 2,
          borderColor: colors.tinta,
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: 1,
        }}
      >
        {elegida ? <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: colors.tinta }} /> : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: font.semi, fontSize: 16, color: colors.tinta }}>{titulo}</Text>
        <Text style={{ fontFamily: font.texto, fontSize: 14, color: colors.apagado }}>{detalle}</Text>
      </View>
    </Pressable>
  );
}
