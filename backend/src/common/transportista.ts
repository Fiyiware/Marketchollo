// Nombre de la transportista a partir del enlace PÚBLICO de seguimiento (el
// que ya ha pasado por urlSeguimientoPublica). Nunca se deduce de los datos
// del proveedor: si el dominio no es de una transportista conocida, no se dice.

const TRANSPORTISTAS: [RegExp, string][] = [
  [/(^|\.)correosexpress\.(com|es)$/, 'Correos Express'],
  [/(^|\.)correos\.(es|com)$/, 'Correos'],
  [/(^|\.)seur\.(com|es)$/, 'SEUR'],
  [/(^|\.)gls-(spain|group)\.(es|com|eu|net)$|(^|\.)gls\.(es|com)$/, 'GLS'],
  [/(^|\.)mrw\.(es|com)$/, 'MRW'],
  [/(^|\.)cttexpress\.(com|es)$|(^|\.)ctt\.(pt|es)$/, 'CTT'],
  [/(^|\.)tip-sa\.(com|es)$|(^|\.)tipsa\.(com|es)$/, 'TIPSA'],
  [/(^|\.)nacex\.(es|com)$/, 'Nacex'],
  [/(^|\.)dhl\.(es|com|de)$/, 'DHL'],
  [/(^|\.)ups\.(com|es)$/, 'UPS'],
  [/(^|\.)dpd\.(es|com)$/, 'DPD'],
  [/(^|\.)envialia\.(com|es)$/, 'Envialia'],
  [/(^|\.)fedex\.(com|es)$/, 'FedEx'],
  [/(^|\.)inpost\.(es|com)$/, 'InPost'],
];

export function transportistaDeUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  for (const [patron, nombre] of TRANSPORTISTAS) if (patron.test(host)) return nombre;
  return null;
}
