"""El personaje como un muñeco de plástico esmaltado: alto y esbelto, muy brillante, con las dos mitades unidas a ras, las patas de siempre y, en vez de brazos, dos manoplas que solo salen en los gestos.

Parte del mismo blender/medime-pastilla.glb que los demás y deja medime-esmalte.glb, esmalte.js y blender/medime-esmalte.blend.
La silueta es distinta de la de los otros aspectos: estas medidas tienen que ser las mismas que las de TELAS.esmalte en pastilla.html.

  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python blender/esmalte.py
"""
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import capsula  # noqa: E402
import comun as t  # noqa: E402

ORIGINAL = (t.RAD, t.MED, t.PZ)
t.RAD, t.MED, t.PZ = .53, .44, .97
UNION = -.06                 # altura de la línea que separa las dos mitades
LINEA = .009                 # ancho de la línea de la unión. Va pintada en la textura: tallada en la forma, a densidad normal tiembla


# ---------- Formas ----------
def media_capsula(hacia):
    """Perfil (radio, altura) de una mitad, desde la unión hasta el polo. hacia: 1 la tapa, -1 el fondo."""
    # Las dos mitades acaban en el mismo borde, sin redondear y sin reborde hacia dentro: con una muesca, a densidad normal se ve el
    # interior a trocitos; con un reborde, la luz se suaviza entre él y la pared y la parte de abajo de la pared sale oscura
    borde = [(t.RAD, UNION)]
    pared = [(t.RAD, h) for h in np.linspace(UNION, hacia * t.MED, 24)[1:]]
    cupula = [(max(t.RAD * math.cos(a), 1e-4), hacia * (t.MED + t.RAD * math.sin(a))) for a in np.linspace(0, math.pi / 2, 34)[1:]]
    return (borde + pared + cupula)[::hacia]


def bola_estirada(p, a, b, radio):
    """Distancia de los puntos p a la bola de ese radio estirada entre a y b."""
    ab = np.subtract(b, a)
    k = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - a - k[..., None] * ab, axis=-1) - radio


def distancia_a_la_manopla(p, fundido=.026):
    """Palma y pulgar fundidos. Los dedos van hacia +Z y el pulgar hacia +X."""
    palma = bola_estirada(p, (0, 0, -.026), (-.004, 0, .062), .088)
    pulgar = bola_estirada(p, (.03, 0, -.045), (.106, 0, .008), .046)
    h = np.clip(.5 + .5 * (pulgar - palma) / fundido, 0, 1)
    return pulgar * (1 - h) + palma * h - fundido * h * (1 - h)


def manopla(filas=56, columnas=56, lejos=.25, giro=.5):
    """Mano suelta, sin brazo: la página la saca del costado cuando un gesto la levanta.
    Cuelga a esa distancia del hombro y va girada para que, levantada, los dedos apunten hacia arriba y el pulgar hacia la cara."""
    a = np.linspace(0, math.pi, filas)
    b = np.linspace(0, 2 * math.pi, columnas, endpoint=False)[:, None]
    hacia = np.dstack([np.cos(b) * np.sin(a), np.sin(b) * np.sin(a), np.broadcast_to(-np.cos(a), (columnas, filas))])
    cerca, fuera = np.zeros((columnas, filas)), np.full((columnas, filas), .3)
    for _ in range(30):                                # desde el centro, hasta dónde llega la mano en cada dirección
        medio = (cerca + fuera) / 2
        dentro = distancia_a_la_manopla(hacia * medio[..., None]) < 0
        cerca, fuera = np.where(dentro, medio, cerca), np.where(dentro, fuera, medio)
    x, y, z = np.moveaxis(hacia * cerca[..., None] * (1, .8, 1), -1, 0)
    c, s = math.cos(giro), math.sin(giro)
    # Boca abajo (los dedos, lejos del hombro) e inclinada hacia fuera
    return np.dstack([x * c + z * s, -y, x * s - z * c - lejos])[::-1], np.linspace(0, 1, filas)


def pie(original, estrecho=.92, juntar=.015):
    """Las patas de los demás aspectos, de una pieza con el tobillo: algo más finas y más juntas, porque este cuerpo es más estrecho."""
    p, v = t.rejilla_torneada(original, 48, 32)
    return p * (estrecho, estrecho, 1) - (juntar, 0, 0), v


def al_cuerpo_nuevo(emblema, asoma=.0015):
    """Pasa la M de la cápsula original a esta: misma altura y anchura, pegada a la superficie nueva. El grosor se queda dentro."""
    rad, med, pz = ORIGINAL
    for v in emblema.data.vertices:
        x, y, z = v.co
        grosor = math.hypot(x, y / pz, z - max(-med, min(med, z))) - rad
        alto = z - max(-t.MED, min(t.MED, z))
        radio = math.sqrt(t.RAD ** 2 - alto ** 2)
        v.co.y = -t.PZ * math.sqrt(radio ** 2 - x ** 2) - min(max(grosor, -.02), .02) * .15 - asoma


# ---------- Materiales ----------
def donde_la_union(perfil):
    """Altura en la textura (0 a 1, a lo largo del perfil) del punto de la unión, y lo que mide la línea en esas mismas unidades."""
    r, z = np.array(perfil).T
    largo = np.concatenate([[0], np.cumsum(np.hypot(np.diff(r), np.diff(z)))])
    cerca = np.argmin(np.abs(z - UNION) + np.abs(r - t.RAD))
    return largo[cerca] / largo[-1], LINEA / largo[-1]


def esmalte(nombre, obj, tam, color, perfil, vecinos=(), hondo=None, difusa=0):
    """Color liso y lleno; todo el dibujo lo ponen los reflejos. Se hornean las sombras de contacto y la línea de la unión."""
    union, ancho = donde_la_union(perfil)
    imagen = capsula.color_de_gelatina("esmalte_" + nombre, obj, tam, color, np.minimum(color * 1.06 + .01, 1), lambda f: capsula.bulto(f, .2, .4), vecinos,
                                       lambda f: 1 - .5 * np.exp(-(np.abs(f - union) / ancho) ** 1.5), hondo=hondo, difusa=difusa)
    m = capsula.gelatina("Esmalte_" + nombre, imagen)
    pulir(m)
    return m


def pulir(material):
    """Plástico pulido, sin capa de barniz: en el borde de la silueta three.js la oscurece, y en pantallas
    de densidad normal se ve un contorno gris que parpadea. Con la luz difusa de la página no aporta nada más."""
    b = material.node_tree.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value, b.inputs["Coat Weight"].default_value = .22, 0


# ---------- Montaje ----------
def construir(o):
    azul, crema, crema_hondo = t.hexa("#6ba8fb"), t.hexa(t.CREMA), t.hexa("#e2d8c8")
    bpy.data.objects.remove(o["Costura"])
    cuerpo = o["Cuerpo"]
    tapa, bajo = media_capsula(1), media_capsula(-1)
    t.poner_malla(cuerpo, t.malla_de_rejilla("Tapa", *capsula.girar(tapa, 128)))
    fondo = bpy.data.objects.new("Esmalte_cuerpo", t.malla_de_rejilla("Fondo", *capsula.girar(bajo, 128)))
    fondo.parent = cuerpo
    bpy.context.scene.collection.objects.link(fondo)

    # El cuerpo es más alto: el torso sube, y los hombros se acercan al eje
    cuerpo.location.z += t.RAD + t.MED - ORIGINAL[0] - ORIGINAL[1]
    for lado, signo in (("L", 1), ("R", -1)):
        o["Brazo_" + lado].location.x = signo * (t.RAD - .03)
    bpy.context.view_layer.update()

    emblema = o["Emblema_M"]
    t.aligerar(emblema, .65)
    al_cuerpo_nuevo(emblema)
    tinta, _, b = t.material("Tinta")
    b.inputs["Base Color"].default_value, b.inputs["Roughness"].default_value = (*t.hexa("#2463dc"), 1), .9
    b.inputs["Specular IOR Level"].default_value = .1
    emblema.data.materials[0] = tinta

    cuerpo.data.materials.append(esmalte("tapa", cuerpo, 1024, azul, tapa))
    fondo.data.materials.append(esmalte("cuerpo", fondo, 1024, crema, bajo, ("Cuerpo", "Pierna_L", "Pierna_R"), crema_hondo))
    capsula.vestir_extremidad(o, "Brazo", *manopla(), lambda b: capsula.color_de_gelatina("esmalte_brazo", b, 256, azul, azul, lambda f: f * 0))
    capsula.vestir_extremidad(o, "Pierna", *pie(o["Pierna_L"]), lambda p: capsula.color_de_gelatina(
        "esmalte_pierna", p, 512, crema, crema, lambda f: f * 0, ("Esmalte_cuerpo",), hondo=crema_hondo * .6, difusa=.045))
    for nombre in ("Brazo_L", "Pierna_L"):
        pulir(o[nombre].data.materials[0])


if __name__ == "__main__":
    construir(t.preparar_escena())
    t.exportar(t.montar_estudio(), "esmalte", "ESMALTE")
