"""El personaje como un muñeco de plástico esmaltado: alto y esbelto, muy brillante, con las dos mitades unidas a ras, brazos de aleta y las patas de siempre.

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
CANTO = .0045                # redondeo de los bordes que se tocan: deja una línea fina y oscura


# ---------- Formas ----------
def media_capsula(hacia):
    """Perfil (radio, altura) de una mitad, desde dentro de la unión hasta el polo. hacia: 1 la tapa, -1 el fondo."""
    borde = [(t.RAD - .03, CANTO * .2)] + [(t.RAD - CANTO + CANTO * math.sin(a), CANTO - CANTO * math.cos(a)) for a in np.linspace(0, math.pi / 2, 6)]
    borde = [(r, UNION + hacia * h) for r, h in borde]
    pared = [(t.RAD, h) for h in np.linspace(UNION + hacia * CANTO, hacia * t.MED, 24)[1:]]
    cupula = [(max(t.RAD * math.cos(a), 1e-4), hacia * (t.MED + t.RAD * math.sin(a))) for a in np.linspace(0, math.pi / 2, 34)[1:]]
    return (borde + pared + cupula)[::hacia]


def aleta():
    """Brazo de aleta: corto, aplastado y terminado en punta redonda."""
    p, v = capsula.brazo(40, 40, hombro=.056, mano=.098, largo=.175)
    p = p * (.74, 1.1, 1)
    return p + (.012, 0, -.045), v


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
def esmalte(nombre, obj, tam, color, vecinos=(), hondo=None, difusa=0):
    """Color liso y lleno; todo el dibujo lo ponen los reflejos. Solo se hornean las sombras de contacto."""
    imagen = capsula.color_de_gelatina("esmalte_" + nombre, obj, tam, color, np.minimum(color * 1.06 + .01, 1), lambda f: capsula.bulto(f, .2, .4), vecinos,
                                       hondo=hondo, difusa=difusa)
    m = capsula.gelatina("Esmalte_" + nombre, imagen)
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value, b.inputs["Coat Roughness"].default_value = .22, .015
    return m


# ---------- Montaje ----------
def construir(o):
    azul, crema, crema_hondo = t.hexa("#6ba8fb"), t.hexa(t.CREMA), t.hexa("#e2d8c8")
    bpy.data.objects.remove(o["Costura"])
    cuerpo = o["Cuerpo"]
    t.poner_malla(cuerpo, t.malla_de_rejilla("Tapa", *capsula.girar(media_capsula(1), 128)))
    fondo = bpy.data.objects.new("Esmalte_cuerpo", t.malla_de_rejilla("Fondo", *capsula.girar(media_capsula(-1), 128)))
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

    cuerpo.data.materials.append(esmalte("tapa", cuerpo, 1024, azul))
    fondo.data.materials.append(esmalte("cuerpo", fondo, 1024, crema, ("Cuerpo", "Pierna_L", "Pierna_R"), crema_hondo))
    capsula.vestir_extremidad(o, "Brazo", *aleta(), lambda b: capsula.color_de_gelatina("esmalte_brazo", b, 256, azul, azul, lambda f: f * 0))
    capsula.vestir_extremidad(o, "Pierna", *pie(o["Pierna_L"]), lambda p: capsula.color_de_gelatina(
        "esmalte_pierna", p, 512, crema, crema, lambda f: f * 0, ("Esmalte_cuerpo",), hondo=crema_hondo * .6, difusa=.045))
    for nombre in ("Brazo_L", "Pierna_L"):
        b = o[nombre].data.materials[0].node_tree.nodes["Principled BSDF"]
        b.inputs["Roughness"].default_value, b.inputs["Coat Roughness"].default_value = .22, .015


if __name__ == "__main__":
    construir(t.preparar_escena())
    t.exportar(t.montar_estudio(), "esmalte", "ESMALTE")
