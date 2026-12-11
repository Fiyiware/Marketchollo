import { aTantoPorUno, ivaDelProveedor, leerIvaProveedores } from './iva-proveedor';

describe('IVA del proveedor interno de Dropea', () => {
  it('el proveedor 38 factura con 0 %; el resto, sin dato (= 21 %)', () => {
    expect(ivaDelProveedor('38', undefined)).toBe(0);
    expect(ivaDelProveedor('36', undefined)).toBeNull();
    expect(ivaDelProveedor(undefined, undefined)).toBeNull();
  });

  it('manda lo que traiga el producto', () => {
    expect(ivaDelProveedor('38', 21)).toBe(0.21);
    expect(ivaDelProveedor('36', '0')).toBe(0);
  });

  it('la variable DROPEA_IVA_PROVEEDORES añade o cambia proveedores', () => {
    const tabla = leerIvaProveedores('541:21, 11:0, malo, x:abc');
    expect(tabla).toEqual({ '541': 0.21, '11': 0 });
    expect(ivaDelProveedor('11', undefined, tabla)).toBe(0);
  });

  it('entiende 21, 0.21 y "21%"; descarta lo absurdo', () => {
    expect(aTantoPorUno(21)).toBe(0.21);
    expect(aTantoPorUno(0.21)).toBe(0.21);
    expect(aTantoPorUno('21%')).toBe(0.21);
    expect(aTantoPorUno(99)).toBeUndefined();
    expect(aTantoPorUno(-1)).toBeUndefined();
  });
});
