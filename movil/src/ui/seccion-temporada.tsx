// Sección de temporada de la portada («Especial Navidad e invierno»): chips
// «Todo / Para el frío / Regalos / Decoración» y el carrusel de siempre.
// Cambiar de chip no llama a la API: las secciones ya vienen en /portada.
// Sin cuenta atrás ni fechas: la fecha de fin solo apaga la sección.
import { useMemo, useState } from 'react';
import { ScrollView } from 'react-native';
import type { Producto, Temporada } from '../lib/api';
import { Carrusel } from './carrusel';
import { Chip } from './primitivos';

const MAX = 12;

/** «Todo»: las secciones intercaladas (el 1.º de cada una, luego el 2.º...), sin repetir. */
export function intercalar(listas: Producto[][], max = MAX): Producto[] {
  const salida: Producto[] = [];
  const vistos = new Set<string>();
  const largo = Math.max(0, ...listas.map((l) => l.length));
  for (let i = 0; i < largo && salida.length < max; i++) {
    for (const l of listas) {
      const p = l[i];
      if (p && !vistos.has(p.id) && salida.length < max) {
        vistos.add(p.id);
        salida.push(p);
      }
    }
  }
  return salida;
}

/**
 * temporada: undefined mientras carga (esqueleto), null fuera de temporada
 * (no se pinta nada, ni un hueco).
 */
export function SeccionTemporada({ temporada }: { temporada: Temporada | null | undefined }) {
  const [elegida, setElegida] = useState<string | null>(null);
  const secciones = useMemo(() => (temporada?.secciones ?? []).filter((s) => s.productos.length > 0), [temporada]);
  const todo = useMemo(() => intercalar(secciones.map((s) => s.productos)), [secciones]);

  if (temporada === null) return null;
  if (temporada === undefined) return <Carrusel titulo="Especial de temporada" etiqueta="🎄 Temporada" productos={null} />;
  if (!secciones.length) return null;

  const actual = secciones.find((s) => s.id === elegida) ?? null;
  return (
    <Carrusel
      titulo={temporada.nombre}
      sub={temporada.sub}
      etiqueta="🎄 Temporada"
      productos={actual ? actual.productos : todo}
      reinicio={actual?.id ?? 'todo'}
      verTodo={actual ? { pathname: '/navidad', params: { seccion: actual.id } } : '/navidad'}
    >
      {secciones.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}
          accessibilityRole="tablist"
          accessibilityLabel={`Secciones de ${temporada.nombre}`}
        >
          <Chip activo={!actual} onPress={() => setElegida(null)}>
            Todo
          </Chip>
          {secciones.map((s) => (
            <Chip key={s.id} activo={actual?.id === s.id} onPress={() => setElegida(s.id)}>
              {s.nombre}
            </Chip>
          ))}
        </ScrollView>
      ) : null}
    </Carrusel>
  );
}
