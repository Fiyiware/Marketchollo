// Cupo de peticiones por minuto (cubo de fichas). Dropea permite 60/min por
// clave en total; a las imágenes les dejamos una parte para no quitarle
// sitio a la sincronización ni a los pedidos.
export class Limitador {
  private fichas: number;
  private ultima: number;

  constructor(
    private readonly porMinuto: number,
    private readonly ahora: () => number = Date.now,
  ) {
    this.fichas = porMinuto;
    this.ultima = ahora();
  }

  private rellenar() {
    const t = this.ahora();
    this.fichas = Math.min(this.porMinuto, this.fichas + ((t - this.ultima) / 60_000) * this.porMinuto);
    this.ultima = t;
  }

  /** Coge una ficha si hay. */
  intentar(): boolean {
    this.rellenar();
    if (this.fichas >= 1) {
      this.fichas -= 1;
      return true;
    }
    return false;
  }

  /** Milisegundos hasta la próxima ficha. */
  espera(): number {
    this.rellenar();
    return this.fichas >= 1 ? 0 : Math.ceil(((1 - this.fichas) / this.porMinuto) * 60_000);
  }

  /** Espera a tener ficha, como mucho `maxMs`. false si no llega a tiempo. */
  async esperarFicha(maxMs: number): Promise<boolean> {
    const hasta = this.ahora() + maxMs;
    for (;;) {
      if (this.intentar()) return true;
      const e = this.espera();
      if (this.ahora() + e > hasta) return false;
      await new Promise((r) => setTimeout(r, e));
    }
  }
}

/** Caché en memoria con tope de bytes; se va lo que lleva más tiempo sin usarse. */
export class CacheBytes<V extends { bytes: number }> {
  private readonly m = new Map<string, V>();
  private total = 0;

  constructor(private readonly maxBytes: number) {}

  get(k: string): V | undefined {
    const v = this.m.get(k);
    if (v) {
      this.m.delete(k);
      this.m.set(k, v);
    }
    return v;
  }

  set(k: string, v: V) {
    if (v.bytes > this.maxBytes / 4) return; // una sola no puede llenarla
    const antes = this.m.get(k);
    if (antes) {
      this.total -= antes.bytes;
      this.m.delete(k);
    }
    this.m.set(k, v);
    this.total += v.bytes;
    for (const [clave, x] of this.m) {
      if (this.total <= this.maxBytes) break;
      this.m.delete(clave);
      this.total -= x.bytes;
    }
  }

  get bytes() {
    return this.total;
  }
}
