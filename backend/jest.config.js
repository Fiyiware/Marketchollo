// Tests del backend.
//
// De momento son de lógica pura (precios, carrito, reparto por proveedor): es
// donde está el dinero y no necesitan base de datos. Cuando haya consultas
// que merezca la pena proteger, se añadirán tests de integración contra un
// Postgres de pruebas.
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: '.',
  testRegex: '\\.spec\\.ts$',
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.spec.json' }],
  },
};
