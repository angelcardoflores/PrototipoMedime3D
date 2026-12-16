// Lee un GLB sin dependencias: el JSON, los datos de cada accesor y los nodos por nombre
import assert from 'node:assert/strict';

const COMPONENTES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const LECTOR = { 5121: ['readUInt8', 1], 5123: ['readUInt16LE', 2], 5125: ['readUInt32LE', 4], 5126: ['readFloatLE', 4] };

export function leerGlb(b) {
  assert.equal(b.toString('ascii', 0, 4), 'glTF');
  assert.equal(b.readUInt32LE(4), 2);
  assert.equal(b.readUInt32LE(8), b.length);
  const n = b.readUInt32LE(12), json = JSON.parse(b.toString('utf8', 20, 20 + n)), bin = b.subarray(28 + n);
  const MAXIMO = { 5121: 255, 5123: 65535 };
  const datos = i => {
    const a = json.accessors[i], v = json.bufferViews[a.bufferView], k = COMPONENTES[a.type], [leer, t] = LECTOR[a.componentType];
    const ini = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), paso = v.byteStride ?? k * t;
    return Array.from({ length: a.count }, (_, j) => Array.from({ length: k }, (_, c) => bin[leer](ini + j * paso + c * t) / (a.normalized ? MAXIMO[a.componentType] : 1)));
  };
  return { json, bin, datos, nodo: nombre => json.nodes.find(x => x.name === nombre) };
}
