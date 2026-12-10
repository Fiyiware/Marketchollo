// Tramitar pedido: dirección de envío, resumen y pago con Stripe.
//
// En la web se va a la página de Stripe y se vuelve a /pedido/<id>. En el
// móvil se abre en el navegador seguro del sistema y Stripe vuelve a la app
// por marketchollo://. El pedido solo se da por pagado cuando Stripe avisa al
// servidor (webhook), no por haber vuelto.
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Platform, useWindowDimensions, View } from 'react-native';
import { capturar } from '../lib/analytics';
import { api, Direccion, ResumenCarrito } from '../lib/api';
import { guardar, leer } from '../lib/almacen';
import { useCarrito } from '../lib/carrito';
import { euros } from '../lib/dinero';
import { useSesion } from '../lib/sesion';
import { colors } from '../theme/tokens';
import { Campo } from '../ui/campo';
import { FormularioAcceso } from '../ui/formulario-acceso';
import { Pantalla } from '../ui/pantalla';
import { Aviso, Boton, Cargando, Envoltorio, Texto, Titulo } from '../ui/primitivos';
import { ResumenTotales } from '../ui/resumen-totales';

const VACIA: Direccion = { nombre: '', apellidos: '', telefono: '', direccion: '', ciudad: '', provincia: '', codigoPostal: '' };
const CLAVE_DIRECCION = 'mc-direccion';

export default function Checkout() {
  const { sesion } = useSesion();
  const { lineas, vaciar } = useCarrito();
  const { width } = useWindowDimensions();
  const ancha = width >= 820;
  const [d, setD] = useState<Direccion>(VACIA);
  const [r, setR] = useState<ResumenCarrito | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pagando, setPagando] = useState(false);

  useEffect(() => {
    void leer<Direccion>(CLAVE_DIRECCION).then((g) => g && setD(g));
  }, []);
  useEffect(() => {
    if (lineas.length) api.carrito(lineas).then(setR, (e: Error) => setError(e.message));
  }, [lineas]);

  const campo = (k: keyof Direccion) => ({ value: d[k], onChangeText: (v: string) => setD((x) => ({ ...x, [k]: v })) });

  const pagar = async () => {
    if (!sesion) return;
    if (Object.values(d).some((v) => !v.trim())) {
      setError('Rellena todos los datos de envío.');
      return;
    }
    setPagando(true);
    setError(null);
    try {
      await guardar(CLAVE_DIRECCION, d);
      const pedido = await api.crearPedido(sesion.accessToken, lineas, d);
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
      <Pantalla atras>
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
    <Pantalla atras>
      <Envoltorio estilo={{ paddingVertical: 24, gap: 20 }}>
        <Titulo>Tramitar pedido</Titulo>
        {!sesion ? (
          <View style={{ gap: 12 }}>
            <Texto apagado>Entra o crea tu cuenta para seguir tu pedido y poder devolverlo.</Texto>
            <FormularioAcceso />
          </View>
        ) : (
          <View style={{ flexDirection: ancha ? 'row' : 'column', gap: 24, alignItems: 'flex-start' }}>
            <View style={{ flex: 1, width: '100%', gap: 12 }}>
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
                <Campo etiqueta="Provincia" {...campo('provincia')} />
              </View>
              <Campo etiqueta="Teléfono (para el repartidor)" keyboardType="phone-pad" autoComplete="tel" {...campo('telefono')} />
            </View>
            <View style={{ width: ancha ? 340 : '100%', backgroundColor: colors.suave, borderRadius: 14, padding: 20, gap: 16 }}>
              {r ? <ResumenTotales r={r} /> : <Cargando />}
              {error ? <Aviso tipo="error">{error}</Aviso> : null}
              <Boton onPress={pagar} cargando={pagando} desactivado={!r?.lineas.length}>
                {r ? `Pagar ${euros(r.totalCent)}` : 'Pagar'}
              </Boton>
              <Texto apagado estilo={{ fontSize: 13 }}>
                Pago seguro con Stripe. IVA incluido.
              </Texto>
            </View>
          </View>
        )}
      </Envoltorio>
    </Pantalla>
  );
}
