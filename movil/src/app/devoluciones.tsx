// Política de devoluciones y garantía. El plazo de desistimiento viene del
// servidor (configurable en el panel; 14 días es el mínimo legal). La garantía
// legal de 3 años es otra cosa y no se puede acortar (Real Decreto-ley 7/2021,
// arts. 114 a 124 de la Ley General para la Defensa de los Consumidores).
// PENDIENTE: revisión legal del texto.
import { View } from 'react-native';
import { useTienda } from '../lib/tienda';
import { Pantalla } from '../ui/pantalla';
import { Envoltorio, Texto, Titulo } from '../ui/primitivos';
import { useTema } from '../lib/tema';
import { titulos } from '../lib/seo';

export default function Devoluciones() {
  useTema(); // se repinta al cambiar de modo
  const { plazoDevolucionDias: dias } = useTienda();
  const apartados: [string, string[]][] = [
    [
      'Dos cosas distintas: devolución y garantía',
      [
        `Devolución (desistimiento): durante ${dias} días puedes devolver cualquier producto aunque esté bien, sin dar explicaciones.`,
        'Garantía legal: durante 3 años desde la entrega, si el producto sale defectuoso o no es como se describía, respondemos nosotros. No caduca a los 14 días y no tienes que pagar nada por usarla.',
      ],
    ],
    [
      'Plazo para devolver',
      [
        `Tienes ${dias} días naturales desde que recibes el pedido para devolverlo, sin tener que darnos explicaciones.`,
        'Si el pedido llegó en varios paquetes, el plazo de cada producto cuenta desde que recibes su paquete.',
      ],
    ],
    [
      'Cómo devolver un producto',
      [
        'Escríbenos a hola@marketchollo.com con tu número de pedido (MC-…) y el producto que quieres devolver.',
        'Te indicaremos nosotros la dirección a la que enviarlo. No lo mandes a ninguna otra: nuestros productos salen de almacenes distintos y la devolución tiene que volver al almacén del que salió.',
        'Envíalo en su embalaje original, con todos sus accesorios y sin usar.',
      ],
    ],
    [
      'Gastos de envío de la devolución',
      [
        'El envío de la devolución lo pagas tú.',
        'Si el producto llega defectuoso, roto o no es el que pediste, la devolución corre de nuestra cuenta: te diremos cómo enviarlo sin coste.',
      ],
    ],
    [
      'Reembolso',
      [
        'Te devolvemos lo que pagaste por el producto, con el mismo medio de pago, en un máximo de 14 días desde que nos llega la devolución.',
        'Si devuelves el pedido entero, te devolvemos también el envío que pagaste al comprar (el envío ordinario).',
      ],
    ],
    [
      'Garantía legal de 3 años',
      [
        'Todos nuestros productos nuevos tienen 3 años de garantía legal desde que los recibes. Cubre cualquier defecto o falta de conformidad: que no funcione, que se estropee con un uso normal o que no sea como se describía en la ficha.',
        'Si el defecto aparece en los 2 primeros años, se da por hecho que ya venía de origen: no tienes que demostrarlo.',
        'Escríbenos a hola@marketchollo.com con tu número de pedido, una foto o un vídeo del problema. Te lo reparamos o te lo cambiamos sin coste; si no es posible, te rebajamos el precio o te devolvemos el dinero.',
        'Los gastos de envío para la garantía corren de nuestra cuenta.',
        'La garantía no cubre el desgaste normal por el uso ni los daños por un mal uso o un golpe.',
      ],
    ],
    [
      'Excepciones a la devolución',
      ['Por higiene, no se pueden devolver productos de cuidado personal o de belleza que se hayan desprecintado.'],
    ],
  ];
  return (
    <Pantalla atras titulo={titulos.devoluciones(dias)}>
      <Envoltorio estilo={{ paddingVertical: 24, gap: 20, maxWidth: 760 }}>
        <Titulo>Devoluciones y garantía</Titulo>
        {apartados.map(([titulo, parrafos]) => (
          <View key={titulo} style={{ gap: 8 }}>
            <Titulo nivel={3}>{titulo}</Titulo>
            {parrafos.map((t) => (
              <Texto key={t}>{t}</Texto>
            ))}
          </View>
        ))}
      </Envoltorio>
    </Pantalla>
  );
}
