"""El personaje con pelito: pelo corto de peluche, peinado hacia abajo y casi rapado en la cara y alrededor de la M.

Parte del mismo blender/medime-pastilla.glb que los demás y deja medime-pelito.glb, pelito.js y blender/medime-pelito.blend.
El pelo son CAPAS copias de la superficie, cada una más fuera: la textura guarda lo alto que es cada pelo, y cada capa solo dibuja los que llegan
hasta ella, así que cada pelo se afina hacia la punta.

  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python blender/pelito.py
"""
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import comun as t  # noqa: E402

CAPAS = 18
UMBRAL = .06                        # alfa a partir del cual se dibuja un pelo
LARGO = {"Cuerpo": .04, "Brazo": .032, "Pierna": .028}
CAIDA = .95                        # cuánto se tumba el pelo hacia abajo, en largos de pelo
t.TROZO = .5


# ---------- Textura ----------
def pelos(n=768, cuantos=15000, mechones=1):
    """Alfa: la altura de cada pelo, en forma de cono. Color: cada pelo es un poco más claro o más oscuro que los demás."""
    x, y = t.AZAR.random(cuantos) * n, t.AZAR.random(cuantos) * n
    mechon = t.normalizar(t.desenfocar(t.AZAR.normal(size=(n, n)), 13)) * mechones
    xi, yi = x.astype(int), y.astype(int)
    alto = np.clip(.78 + .13 * mechon[yi, xi] + t.AZAR.uniform(-.2, .16, cuantos), .3, 1)
    tono = np.clip(.93 + .022 * mechon[yi, xi] + t.AZAR.normal(0, .03, cuantos), .8, 1)
    radio = t.AZAR.uniform(3.8, 5.6, cuantos)
    h, color = np.zeros((n, n)), np.full((n, n), .9)
    for dy in range(-6, 7):
        for dx in range(-6, 7):
            d = np.hypot(xi + dx - x, yi + dy - y) / radio
            altura = alto * np.clip(1 - d ** 1.6, 0, 1)
            fila, col = (yi + dy) % n, (xi + dx) % n
            gana = altura > h[fila, col]
            h[fila[gana], col[gana]], color[fila[gana], col[gana]] = altura[gana], tono[gana]
    return np.dstack([color, color, color, h])


# ---------- Peinado ----------
def suave(a, b, x):
    k = np.clip((x - a) / (b - a), 0, 1)
    return k * k * (3 - 2 * k)


def largo_del_cuerpo(co, emblema):
    """1 donde el pelo va entero. La cara y el contorno de la M, rapados; junto a la costura, algo más corto."""
    x, y, z = co.T
    cara = np.hypot(x / .43, (z - .215) / .19)
    cara = np.where(y < 0, suave(.95, 1.4, cara), 1)
    cerca_m = np.min(np.linalg.norm(co[:, None] - emblema[None], axis=2), axis=1)
    return np.minimum(.17 + .83 * cara, .22 + .78 * suave(.05, .12, cerca_m))


def largo_de_pierna(co):
    return 1 - .75 * suave(-.36, -.43, co[:, 2])     # las plantas no atraviesan el suelo


def direccion(co, no):
    """Hacia abajo por la superficie, con remolinos suaves para que no parezca peinado con regla."""
    abajo = np.array([0, 0, -1.])
    tangente = abajo - no * (no @ abajo)[:, None]
    x, y, z = co.T
    remolino = np.sin(7 * x + 3 * np.sin(5 * z)) * .22 + np.sin(13 * z + 6 * x + 4 * y) * .16
    return tangente + np.cross(no, tangente) * remolino[:, None]


# ---------- Malla ----------
def datos_de_malla(me):
    n = len(me.vertices)
    co, no = np.empty(n * 3), np.empty(n * 3)
    me.vertices.foreach_get("co", co)
    me.vertices.foreach_get("normal", no)
    uv = np.empty(len(me.loops) * 2)
    me.uv_layers["Fibra"].data.foreach_get("uv", uv)
    return co.reshape(-1, 3), no.reshape(-1, 3), np.array([c.vertices[:] for c in me.polygons]), uv


def color_de_raiz(tinte):
    return tinte ** 1.25 * .8


def colores_de_capa(tinte, k, corto):
    """Raíces oscuras e intensas y puntas claras: es lo que separa un mechón de otro. Donde está rapado se ve sobre todo la punta."""
    k = corto + (1 - corto) * k
    raiz = color_de_raiz(tinte)
    color = raiz + (tinte * 1.06 + .07 - raiz) * k ** .8
    return np.clip(color, 0, 1)


def malla_de_pelo(nombre, p, v, largo, tinte_de, largo_de):
    base = t.malla_de_rejilla(nombre, p, v)
    co, no, caras, uv = datos_de_malla(base)
    bpy.data.meshes.remove(base)
    factor, hacia = largo_de(co)[:, None], direccion(co, no)
    tinte = np.array([tinte_de(z) for z in co[:, 2]])
    puntos, colores = [], []
    for k in np.arange(1, CAPAS + 1) / CAPAS:
        puntos.append(co + (no * k * (1 - .4 * k) + hacia * CAIDA * k * k) * largo * factor)
        colores.append(np.column_stack([colores_de_capa(tinte, k, .6 * (1 - factor)), np.full(len(co), UMBRAL / k)]))
    me = bpy.data.meshes.new(nombre)
    me.from_pydata(np.concatenate(puntos).tolist(), [], np.concatenate([caras + len(co) * i for i in range(CAPAS)]).tolist())
    me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool))
    me.uv_layers.new(name="Fibra").data.foreach_set("uv", np.tile(uv, CAPAS).astype(np.float32))
    me.color_attributes.new("Color", "FLOAT_COLOR", "POINT").data.foreach_set("color", np.concatenate(colores).astype(np.float32).ravel())
    me.normals_split_custom_set_from_vertices(np.tile(no, (CAPAS, 1)).tolist())     # la luz, como en la superficie: pelo blando
    me.update()
    return me


def material_de_pelo(imagen):
    m, nt, b = t.material("Pelusa")
    b.inputs["Roughness"].default_value = .9
    b.inputs["Specular IOR Level"].default_value = .15
    color, tex = nt.nodes.new("ShaderNodeVertexColor"), t.textura(nt, imagen, "Fibra")
    color.layer_name = "Color"
    tono = nt.nodes.new("ShaderNodeMix")
    tono.data_type, tono.blend_type = "RGBA", "MULTIPLY"
    tono.inputs["Factor"].default_value = 1
    nt.links.new(color.outputs["Color"], tono.inputs["A"])
    nt.links.new(tex.outputs["Color"], tono.inputs["B"])
    nt.links.new(tono.outputs["Result"], b.inputs["Base Color"])
    por, menor, alfa = (nt.nodes.new("ShaderNodeMath") for _ in range(3))
    por.operation, menor.operation, alfa.operation = "MULTIPLY", "LESS_THAN", "SUBTRACT"
    nt.links.new(tex.outputs["Alpha"], por.inputs[0])
    nt.links.new(color.outputs["Alpha"], por.inputs[1])
    nt.links.new(por.outputs[0], menor.inputs[0])
    menor.inputs[1].default_value = UMBRAL
    alfa.inputs[0].default_value = 1
    nt.links.new(menor.outputs[0], alfa.inputs[1])
    nt.links.new(alfa.outputs[0], b.inputs["Alpha"])
    return m


# ---------- Montaje ----------
def vestir_extremidad(o, nombre, tinte, base, pelo, largo_de):
    """La izquierda y la derecha comparten malla."""
    p, v = t.rejilla_torneada(o[nombre + "_L"], 24, 32)
    fina, vf = t.rejilla_torneada(o[nombre + "_L"], 13, 16)
    me = t.malla_de_rejilla(nombre, p, v)
    me.materials.append(base)
    pelos_de = malla_de_pelo("Pelusa_" + nombre, fina, vf, LARGO[nombre], lambda z: tinte, largo_de)
    for lado in "LR":
        o[f"{nombre}_{lado}"].data = me
        t.colgar_pelusa(o[f"{nombre}_{lado}"], pelos_de, pelo)


def construir(o):
    azul, crema = t.hexa(t.AZUL), t.hexa(t.CREMA)
    pelo = material_de_pelo(t.guardar_imagen("pelos", pelos()))
    bordado = t.guardar_imagen("bordado", t.relieve_a_normal(t.relieve_de_bordado(), .3), datos=True)
    bpy.data.objects.remove(o["Costura"])              # la tapa el pelo azul, que cae sobre el crema

    t.aligerar(o["Emblema_M"], .22)
    t.separar(o["Emblema_M"], .009)
    t.repetir_textura(o["Emblema_M"], (3, 2))
    o["Emblema_M"].data.materials[0] = t.hilo("Bordado", t.AZUL_M, bordado, .9)
    emblema = np.array([x.co[:] for x in o["Emblema_M"].data.vertices])[::7]

    fondos = {}
    for nombre, tinte in (("Fondo_azul", azul), ("Fondo_crema", crema)):
        fondos[nombre], _, b = t.material(nombre)
        b.inputs["Base Color"].default_value, b.inputs["Roughness"].default_value = (*color_de_raiz(tinte), 1), 1
    p, v = t.rejilla_del_cuerpo(96, 12, 14)
    mitad = int(np.argmin(np.abs(v - .5)))
    t.poner_malla(o["Cuerpo"], t.malla_de_rejilla("Cuerpo", p, v, lambda fila: int(fila < mitad)), *fondos.values())
    p, v = t.rejilla_del_cuerpo(72, 10, 12)
    t.colgar_pelusa(o["Cuerpo"], malla_de_pelo("Pelusa_Cuerpo", p, v, LARGO["Cuerpo"], lambda z: azul if z > -.003 else crema,
                                               lambda co: largo_del_cuerpo(co, emblema)), pelo)
    vestir_extremidad(o, "Brazo", azul, fondos["Fondo_azul"], pelo, lambda co: np.ones(len(co)))
    vestir_extremidad(o, "Pierna", crema, fondos["Fondo_crema"], pelo, largo_de_pierna)


if __name__ == "__main__":
    construir(t.preparar_escena())
    t.exportar(t.montar_estudio(), "pelito", "PELITO")
