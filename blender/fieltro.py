"""El personaje con una cúpula de cristal llena de chispas y el cuerpo de fieltro, con costura, orejas y la M bordada.

Parte del mismo blender/medime-pastilla.glb que los demás y deja medime-fieltro.glb, fieltro.js y blender/medime-fieltro.blend.
La cúpula son tres cosas: un cristal casi transparente por fuera, un fondo luminoso por dentro que solo se ve desde dentro, y las chispas
entre los dos. No usa refracción, que obligaría a la página a dibujar la escena dos veces.

  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python blender/fieltro.py
"""
import functools
import itertools
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import capsula  # noqa: E402
import comun as t  # noqa: E402
import pelito  # noqa: E402

LANA, LANA_BAJA, HEBRA, HILO = "#fffaf0", "#fdf5e8", "#efe3cf", "#5f97f0"
FUERA = .648                  # radio del fieltro: abraza la cúpula, que tiene el de la pastilla porque la cara va sobre ella
DENTRO = .598                 # radio del fondo de la cúpula
OREJA = (.664, .06, .235)     # dónde va el centro de la izquierda
COSTURA = -.058               # altura de las puntadas
PELUSA = .015
pelito.CAPAS, pelito.CAIDA = 6, .55
t.TROZO = .3


# ---------- Formas ----------
def perfil_del_fieltro():
    """Un cuenco con el borde redondeado y un surco donde va la costura."""
    fondo = [(max(FUERA * math.sin(a), 1e-4), -t.MED - FUERA * math.cos(a)) for a in np.linspace(0, math.pi / 2, 34)]
    pared = [(FUERA - .007 * math.exp(-((h - COSTURA) / .014) ** 2), h) for h in np.linspace(-t.MED, -.012, 30)[1:]]
    borde = [(FUERA - .026 + .026 * math.cos(a), -.012 + .026 * math.sin(a)) for a in np.linspace(0, math.pi, 12)[1:]]
    return fondo + pared + borde + [(FUERA - .052, -.06)]


def perfil_de_cupula(radio, abajo):
    cupula = [(max(radio * math.cos(a), 1e-4), t.MED + radio * math.sin(a)) for a in np.linspace(0, math.pi / 2, 30)[1:]]
    return [(radio, h) for h in np.linspace(abajo, t.MED, 12)] + cupula


def perfil_de_oreja():
    """De delante atrás: el hueco, el reborde redondo y la espalda."""
    hueco = [(max(r, 1e-4), .018 + .034 * pelito.suave(.01, .066, r)) for r in np.linspace(0, .066, 12)]
    canto = [(.066 + .04 * math.sin(a), .052 * math.cos(a)) for a in np.linspace(0, math.pi * .75, 16)[1:]]
    espalda = [(max(r, 1e-4), -.037 - .012 * (1 - r / canto[-1][0])) for r in np.linspace(canto[-1][0], 0, 8)[1:]]
    return hueco + canto + espalda


def hasta_el_cristal(p, margen=.604):
    """Lo que quedaría dentro de la cúpula se lleva a su pared, entre el cristal y el fondo: si no, se vería por transparencia."""
    q = p + OREJA
    eje = np.stack([q[..., 0], q[..., 1] / t.PZ, np.maximum(0, q[..., 2] - t.MED)], -1)
    largo = np.linalg.norm(eje, axis=-1, keepdims=True)
    return p + eje * np.maximum(0, margen / largo - 1) * (1, t.PZ, 1), largo[..., 0]


def rejilla_de_oreja():
    r, d = np.array(perfil_de_oreja()).T
    a = np.linspace(0, 2 * math.pi, 40, endpoint=False)[:, None]
    p = np.dstack([np.cos(a) * r, np.broadcast_to(-d, (40, len(r))), np.sin(a) * r * 1.08])
    return hasta_el_cristal(p)[0], np.linspace(0, 1, len(r))


def pelo_de_oreja(co):
    """Sin pelo donde la oreja entra en el cristal."""
    return pelito.suave(.622, .645, hasta_el_cristal(co)[1])


def tubo(puntos, radio, lados=8):
    """Un tubo de puntas redondas a lo largo de unos puntos. Devuelve vértices y caras."""
    p = np.asarray(puntos, float)
    tang = np.gradient(p, axis=0)
    tang /= np.linalg.norm(tang, axis=1, keepdims=True)
    otro = np.where(np.abs(tang[:1, 2:]) > .9, [[1., 0, 0]], [[0, 0, 1.]])
    u = np.cross(tang, otro)
    u /= np.linalg.norm(u, axis=1, keepdims=True)
    w = np.cross(tang, u)
    s = np.linspace(-1, 1, 5)[1:-1] * math.pi / 2       # las puntas
    centros = np.concatenate([p[:1] + tang[:1] * np.sin(s[:1, None]) * radio, p, p[-1:] + tang[-1:] * np.sin(s[-1:, None]) * radio])
    radios = np.concatenate([[radio * math.cos(s[0])], np.full(len(p), radio), [radio * math.cos(s[-1])]])
    u, w = (np.concatenate([q[:1], q, q[-1:]]) for q in (u, w))
    a = np.linspace(0, 2 * math.pi, lados, endpoint=False)
    v = centros[:, None] + radios[:, None, None] * (np.cos(a)[None, :, None] * u[:, None] + np.sin(a)[None, :, None] * w[:, None])
    n = len(centros)
    caras = [(i * lados + j, i * lados + (j + 1) % lados, (i + 1) * lados + (j + 1) % lados, (i + 1) * lados + j) for i in range(n - 1) for j in range(lados)]
    tapas = [tuple(range(lados))[::-1], tuple((n - 1) * lados + j for j in range(lados))]
    return v.reshape(-1, 3), caras + tapas


def juntar(nombre, piezas, materiales, cual=()):
    """Una sola malla con muchas piezas (vértices, caras); cual dice el material de cada una."""
    me, vertices, caras, mat, n = bpy.data.meshes.new(nombre), [], [], [], 0
    for (v, c), k in itertools.zip_longest(piezas, cual, fillvalue=0):
        vertices.append(v)
        caras += [tuple(i + n for i in cara) for cara in c]
        mat += [k] * len(c)
        n += len(v)
    me.from_pydata(np.concatenate(vertices).tolist(), [], caras)
    me.polygons.foreach_set("use_smooth", np.ones(len(caras), bool))
    for m in materiales:
        me.materials.append(m)
    me.polygons.foreach_set("material_index", np.array(mat, np.int32))
    me.uv_layers.new(name="UVMap")
    me.update()
    return me


def colgar(nombre, me, padre, donde=(0, 0, 0)):
    o = bpy.data.objects.new(nombre, me)
    o.parent, o.location = padre, donde
    bpy.context.scene.collection.objects.link(o)
    return o


# ---------- Fieltro ----------
def relieve_de_fieltro(n=512, fibras=15000):
    """Lana prensada: fibras curvas en todas direcciones, unas encima de otras, y bultos blandos debajo."""
    h = np.zeros((n, n))
    x, y = t.AZAR.random(fibras) * n, t.AZAR.random(fibras) * n
    giro, curva = t.AZAR.uniform(0, 2 * math.pi, fibras), t.AZAR.normal(0, .09, fibras)
    alto = t.AZAR.uniform(.3, 1, fibras)
    for _ in range(26):
        np.maximum.at(h, (y.astype(int) % n, x.astype(int) % n), alto)
        giro += curva
        x, y = x + np.cos(giro), y + np.sin(giro)
    bultos = t.normalizar(t.desenfocar(t.AZAR.normal(size=(n, n)), 9))
    return t.normalizar(t.desenfocar(h, .75)) * .6 + bultos * .4


def tinte(z):
    """Crema, algo más tostado hacia abajo."""
    k = np.clip((np.asarray(z, float) + .85) / .75, 0, 1)[..., None]
    return t.hexa(LANA_BAJA) + (t.hexa(LANA) - t.hexa(LANA_BAJA)) * k


def fieltro(nombre, obj, tam, color, relieve, vecinos=()):
    # La sombra, difusa y sin llegar a negra: de la barriga a las patas no hay salto
    sombra = t.desenfocar(np.clip(t.hornear(obj, tam, "AO", vecinos), .45, 1), tam * .02)[..., None]
    lana = t.normalizar(t.desenfocar(t.AZAR.normal(size=(tam, tam)), tam / 60))[..., None]
    hondo = color ** 1.6 * .74                         # la sombra del crema es cálida, no gris
    imagen = t.guardar_imagen("fieltro_" + nombre, t.a_srgb((hondo + (color - hondo) * sombra) * (1 + .05 * lana)))
    m, nt, b = t.material("Fieltro_" + nombre)
    b.inputs["Roughness"].default_value, b.inputs["Specular IOR Level"].default_value = .95, .15
    b.inputs["Sheen Weight"].default_value, b.inputs["Sheen Roughness"].default_value = 1, .5
    b.inputs["Sheen Tint"].default_value = (*t.hexa(LANA) * .2, 1)
    nt.links.new(t.textura(nt, imagen, "UVMap").outputs["Color"], b.inputs["Base Color"])
    t.poner_relieve(nt, b, relieve, "Fibra", .8)
    return m


def pelillos(co, no, cuantos, largo, largo_de, ancho=.0009):
    """Hebras sueltas que se salen del fieltro: cintas finas que se rizan sobre la superficie."""
    peso = (np.hypot(co[:, 0], co[:, 1]) + .02) * (largo_de(co) > .35)
    piezas = []
    for i in t.AZAR.choice(len(co), cuantos, p=peso / peso.sum()):
        n = no[i]
        d = np.cross(n, t.AZAR.normal(size=3))
        d /= np.linalg.norm(d)
        lado, l, giro = np.cross(n, d), largo * t.AZAR.uniform(.5, 1.5), t.AZAR.normal(0, 2.2)
        s = np.linspace(0, 1, 9)
        a = giro * s
        camino = np.concatenate([[[0, 0]], np.cumsum(np.stack([np.cos(a), np.sin(a)], 1)[:-1], 0)]) * l / 8
        alza = PELUSA * .5 + np.sin(s * math.pi * t.AZAR.uniform(.5, 1)) * t.AZAR.uniform(.004, .03)
        eje = co[i] + camino[:, :1] * d + camino[:, 1:] * lado + alza[:, None] * n
        eje -= n * (camino ** 2).sum(1)[:, None] / (2 * FUERA)          # siguen la curva del cuerpo
        grueso = (ancho * np.sqrt(1 - .8 * s))[:, None]
        de_lado = -np.sin(a)[:, None] * d + np.cos(a)[:, None] * lado
        v = np.stack([eje - de_lado * grueso, eje + de_lado * grueso], 1).reshape(-1, 3)
        if largo_de(v).min() > .35:                    # fuera las que cruzarían la M o la costura, y las que se meterían en el cristal
            piezas.append((v, [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(8)]))
    return piezas


class Fieltro:
    """Viste piezas con la misma lana: la tela, su pelusa y las hebras sueltas."""

    def __init__(self):
        self.relieve = t.guardar_imagen("lana", t.relieve_a_normal(relieve_de_fieltro(), .5), datos=True)
        self.pelo = pelito.material_de_pelo(t.guardar_imagen("pelos", pelito.pelos(512, 9000, .35)))
        self.hebra, _, b = t.material("Hebra")
        self.hebra.use_backface_culling = False
        b.inputs["Base Color"].default_value, b.inputs["Roughness"].default_value = (*t.hexa(HEBRA), 1), .9

    def vestir(self, nombre, objetos, p, v, color_de, hebras, vecinos=(), tam=512, largo=.07, largo_de=lambda co: np.ones(len(co)), salto=(2, 2)):
        """objetos[0] es la pieza izquierda y objetos[1], si lo hay, su reflejo. color_de da el tinte según la altura de la malla y
        largo_de, cuánto mide la pelusa en cada punto (de la pieza izquierda)."""
        tela = None
        for o, espejo in zip(objetos, (1, -1)):
            q = p * (espejo, 1, 1)
            mide = functools.partial(lambda e, co: largo_de(co * (e, 1, 1)), espejo)
            me = t.malla_de_rejilla(o.name, q, v)
            o.data = me
            if tela is None:
                filas = np.interp((np.arange(tam) + .5) / tam, v, p[..., 2].mean(0))
                tela = fieltro(nombre, o, tam, color_de(filas)[:, None, :], self.relieve, vecinos)
            o.data.materials.append(tela)
            co, no, _, _ = pelito.datos_de_malla(me)
            filas_de_pelo = np.unique(np.append(np.arange(0, q.shape[1], salto[1]), q.shape[1] - 1))
            t.colgar_pelusa(o, pelito.malla_de_pelo("Pelusa_" + o.name, q[::salto[0]][:, filas_de_pelo], v[filas_de_pelo], PELUSA, color_de, mide), self.pelo)
            colgar("Pelillos_" + o.name, juntar("Pelillos_" + o.name, pelillos(co, no, hebras, largo, mide), [self.hebra]), o)


# ---------- Cúpula ----------
def brillante(nombre, color, fuerza=1.):
    m, nt, b = t.material(nombre)
    b.inputs["Base Color"].default_value, b.inputs["Roughness"].default_value = (0, 0, 0, 1), 1
    b.inputs["Specular IOR Level"].default_value = 0
    b.inputs["Emission Strength"].default_value = 1
    if isinstance(color, str):
        b.inputs["Emission Color"].default_value = (*t.hexa(color) * fuerza, 1)
    else:
        nt.links.new(t.textura(nt, color, "UVMap").outputs["Color"], b.inputs["Emission Color"])
    return m


def material_de_cristal(nombre, color, alfa):
    m, _, b = t.material(nombre)
    b.inputs["Base Color"].default_value, b.inputs["Roughness"].default_value = (*t.hexa(color), 1), .04
    b.inputs["Alpha"].default_value = alfa
    m.surface_render_method = "BLENDED"
    return m


def imagen_del_fondo(v, z, tam=256):
    """De abajo arriba: turquesa junto al fieltro, celeste luminoso a la altura de la cara y azul en lo alto."""
    alto = np.interp((np.arange(tam) + .5) / tam, v, z)
    colores = np.array([t.hexa(c) for c in ("#0fa8a8", "#10bfd8", "#0aa4ee", "#0a80e0", "#0a62c8")])
    c = np.stack([np.interp(alto, [0, .12, .35, .65, .9], colores[:, i]) for i in range(3)], 1)
    return t.guardar_imagen("fondo_cupula", np.broadcast_to(t.a_srgb(c)[:, None], (tam, tam, 3)).copy())


def punto_en_la_cupula(margen):
    """Al azar dentro de la cúpula, sin tocar las paredes aunque gire sobre sí misma."""
    radio = DENTRO * t.PZ - margen
    while True:
        p = t.AZAR.uniform((-radio, -radio, .04 + margen), (radio, radio, t.MED + radio))
        if np.linalg.norm([p[0], p[1], max(0, p[2] - t.MED)]) < radio:
            return p


def chispas(puntos=230, rayas=15):
    piezas, cual = [], []
    octaedro = [(1, 0, 0), (0, 1, 0), (-1, 0, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)]
    caras = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (1, 0, 5), (2, 1, 5), (3, 2, 5), (0, 3, 5)]
    for _ in range(puntos):
        piezas.append((punto_en_la_cupula(.015) + np.array(octaedro) * (.0022 + .0052 * t.AZAR.random() ** 2.2), caras))
        cual.append(int(t.AZAR.choice(3, p=(.55, .3, .15))))
    for _ in range(rayas):
        d = t.AZAR.normal(size=3)
        d *= t.AZAR.uniform(.018, .042) / np.linalg.norm(d)
        c = punto_en_la_cupula(.06)
        piezas.append(tubo([c - d, c, c + d], .0042, 6))
        cual.append(int(t.AZAR.choice(3, p=(.4, .45, .15))))
    return juntar("Chispas", piezas, [brillante("Chispa_blanca", "#ffffff"), brillante("Chispa_agua", "#a8fff0"), brillante("Chispa_miel", "#ffe2b0")], cual)


def suelo_de_la_cupula():
    """El fieltro visto a través del cristal: ondulado y teñido de turquesa."""
    r = np.append(np.linspace(1e-4, .614, 20), .614)             # la última vuelta baja: tapa el hueco con el cristal
    a = np.linspace(0, 2 * math.pi, 72, endpoint=False)[:, None]
    alto = .012 + .03 * np.sin(5 * a + 9 * r) * np.sin(7 * r) * r + .035 * (r / DENTRO) ** 3
    alto[:, -1] = -.05
    return np.dstack([np.cos(a) * r, np.sin(a) * r * t.PZ, alto]), np.linspace(0, 1, 21)


def ceja():
    """Un arco grueso de cristal, centrado en el origen y mirando al frente."""
    x = np.linspace(-.068, .068, 15)
    v, c = tubo(np.stack([x, np.zeros(15), .016 * (1 - (x / .068) ** 2) - .008], 1), .019, 12)
    return v * (1, .7, 1), c


def hacer_cupula(cuerpo, relieve):
    p, v = capsula.girar(perfil_de_cupula(t.RAD, -.04), 96)
    colgar("Cupula", t.malla_de_rejilla("Cupula", p, v), cuerpo).data.materials.append(material_de_cristal("Cristal", "#c9f4ff", .2))
    perfil = perfil_de_cupula(DENTRO, -.02)
    p, v = capsula.girar(perfil, 72)
    fondo = t.malla_de_rejilla("Fondo_cupula", p, v)
    fondo.flip_normals()                               # solo se ve la pared del otro lado
    fondo.materials.append(brillante("Fondo_cupula", imagen_del_fondo(v, np.array(perfil)[:, 1])))
    colgar("Fondo_cupula", fondo, cuerpo)
    suelo = colgar("Suelo_cupula", t.malla_de_rejilla("Suelo_cupula", *suelo_de_la_cupula()), cuerpo)
    if suelo.data.polygons[0].normal.z < 0:
        suelo.data.flip_normals()
    m, nt, b = t.material("Suelo_cupula")
    b.inputs["Base Color"].default_value, b.inputs["Roughness"].default_value = (*t.hexa("#0f7f86"), 1), 1
    t.poner_relieve(nt, b, relieve, "Fibra", 1)
    suelo.data.materials.append(m)
    colgar("Chispas", chispas(), cuerpo)
    cristal_de_ceja = material_de_cristal("Ceja_cristal", "#8fe9f5", .45)
    for lado, x in (("L", .24), ("R", -.24)):
        colgar("Ceja_" + lado, juntar("Ceja_" + lado, [ceja()], [cristal_de_ceja]), cuerpo, (x, -.5, .43))


# ---------- Montaje ----------
def patas(z):
    """El mismo tono que la barriga, con la sombra del cuerpo arriba."""
    z = np.asarray(z, float)
    return tinte(np.full(z.shape, -.85)) * (.84 + .12 * pelito.suave(-.2, -.4, z))[..., None]


def puntadas(cuantas=70):
    piezas = []
    for a in np.arange(cuantas) * 2 * math.pi / cuantas:
        b = a + np.linspace(-.5, .5, 5) * .62 * 2 * math.pi / cuantas
        r = FUERA + .004 + .004 * np.cos(np.linspace(-1, 1, 5) * math.pi / 2)
        piezas.append(tubo(np.stack([np.cos(b) * r, np.sin(b) * r * t.PZ, COSTURA + .003 * np.linspace(-1, 1, 5)], 1), .0052, 6))
    m, _, b = t.material("Hilo")
    b.inputs["Base Color"].default_value, b.inputs["Roughness"].default_value = (*t.hexa(HILO), 1), .7
    return juntar("Puntadas", piezas, [m])


def construir(o):
    cuerpo = o["Cuerpo"]
    bpy.data.objects.remove(o["Costura"])
    lana = Fieltro()

    emblema = o["Emblema_M"]
    t.aligerar(emblema, .22)
    t.separar(emblema, FUERA - t.RAD + .009)
    t.repetir_textura(emblema, (3, 2))
    bordado = t.guardar_imagen("bordado", t.relieve_a_normal(t.relieve_de_bordado(), .3), datos=True)
    emblema.data.materials[0] = t.hilo("Bordado", t.AZUL_M, bordado, .9)
    contorno = np.array([x.co[:] for x in emblema.data.vertices])[::7]

    def corto(co):
        """Menos pelusa alrededor de la M y sobre las puntadas, para que se vean."""
        cerca = np.min(np.linalg.norm(co[:, None] - contorno[None], axis=2), axis=1)
        return np.minimum(.25 + .75 * pelito.suave(.03, .08, cerca), .3 + .7 * pelito.suave(.008, .03, np.abs(co[:, 2] - COSTURA)))

    lana.vestir("cuerpo", [cuerpo], *capsula.girar(perfil_del_fieltro(), 120), tinte, 380, ("Pierna_L", "Pierna_R"), 1024, largo_de=corto, salto=(2, 3))
    colgar("Puntadas", puntadas(), cuerpo)
    hacer_cupula(cuerpo, lana.relieve)

    p, v = capsula.brazo(40, 40, hombro=.088, mano=.12, largo=.235)
    lana.vestir("brazo", [o["Brazo_L"], o["Brazo_R"]], p + (.03, 0, -.035), v, lambda z: tinte(np.asarray(z) - .1), 40, largo=.055)
    lana.vestir("pierna", [o["Pierna_L"], o["Pierna_R"]], *t.rejilla_torneada(o["Pierna_L"], 40, 32), patas, 16,
                ("Cuerpo",), largo=.04, largo_de=pelito.largo_de_pierna)
    orejas = [colgar("Oreja_" + lado, bpy.data.meshes.new("Oreja_" + lado), cuerpo, np.multiply(OREJA, (e, 1, 1))) for lado, e in (("L", 1), ("R", -1))]
    bpy.context.view_layer.update()
    lana.vestir("oreja", orejas, *rejilla_de_oreja(), lambda z: tinte(np.full(np.shape(z), -.1)), 18, largo=.032, largo_de=pelo_de_oreja)


if __name__ == "__main__":
    construir(t.preparar_escena())
    t.exportar(t.montar_estudio(), "fieltro", "FIELTRO")
