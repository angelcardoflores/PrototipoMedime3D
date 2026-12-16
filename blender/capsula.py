"""El personaje como una cápsula de medicamento: gelatina brillante, la tapa azul encajada por fuera del cuerpo crema y la M impresa.

Parte del mismo blender/medime-pastilla.glb que terciopelo.py y deja medime-capsula.glb, capsula.js y blender/medime-capsula.blend.

  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python blender/capsula.py
"""
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import terciopelo as t  # noqa: E402

DENTRO = .596                # radio del cuerpo crema; la tapa tiene el de la pastilla (RAD), porque la cara va sobre ella
BORDE = -.045                # altura a la que acaba la tapa
SURCO = .04                  # altura del surco de cierre


# ---------- Formas ----------
def girar(perfil, columnas):
    """Rejilla de un perfil (radio, altura) de abajo arriba, achatada de delante a atrás como la pastilla."""
    r, z = np.array(perfil).T
    a = np.linspace(0, 2 * math.pi, columnas, endpoint=False)[:, None]
    largo = np.concatenate([[0], np.cumsum(np.hypot(np.diff(r), np.diff(z)))])
    return np.dstack([-np.cos(a) * r, -np.sin(a) * r * t.PZ, np.broadcast_to(z, (columnas, len(z)))]), largo / largo[-1]


def perfil_de_la_tapa():
    """Labio redondeado que se mete hacia dentro, pared con el surco y cúpula."""
    grosor = .013
    labio = [(DENTRO - .012, BORDE + .004)] + [(t.RAD - grosor + grosor * math.sin(a), BORDE + grosor - grosor * math.cos(a)) for a in np.linspace(0, math.pi / 2, 8)]
    z = np.linspace(BORDE + grosor, t.MED, 44)[1:]
    pared = [(t.RAD - .0075 * math.exp(-((h - SURCO) / .014) ** 2), h) for h in z]
    cupula = [(max(t.RAD * math.cos(a), 1e-4), t.MED + t.RAD * math.sin(a)) for a in np.linspace(0, math.pi / 2, 30)[1:]]
    return labio + pared + cupula


def perfil_del_fondo():
    cupula = [(max(DENTRO * math.sin(a), 1e-4), -t.MED - t.RAD * math.cos(a)) for a in np.linspace(0, math.pi / 2, 30)]
    return cupula + [(DENTRO, h) for h in np.linspace(-t.MED, 0, 12)[1:]]


# ---------- Materiales ----------
def gelatina(nombre, imagen):
    """Mate por dentro y con una capa brillante encima: el reflejo queda nítido y el color, lleno."""
    m, nt, b = t.material(nombre)
    b.inputs["Roughness"].default_value = .32
    b.inputs["Specular IOR Level"].default_value = .5
    b.inputs["Coat Weight"].default_value = 1
    b.inputs["Coat Roughness"].default_value = .06
    b.inputs["Subsurface Weight"].default_value = .25         # solo para el render de Blender: glTF no lo lleva
    b.inputs["Subsurface Scale"].default_value = .06
    nt.links.new(t.textura(nt, imagen, "UVMap").outputs["Color"], b.inputs["Base Color"])
    return m


def color_de_gelatina(nombre, obj, tam, color, claro, donde, vecinos=(), tapado=lambda f: 1):
    """La luz entra por arriba y se acumula en la parte de abajo de cada pieza, que se ve más clara y viva; los rincones, más intensos.
    tapado(filas) oscurece además lo que queda justo debajo de otra pieza."""
    filas = (np.arange(tam) + .5)[:, None, None] / tam
    sombra = np.clip(t.hornear(obj, tam, "AO", vecinos), 0, 1)[..., None] * tapado(filas)
    c = color + (claro - color) * donde(filas)
    hondo = c ** 1.5 * .6
    grano = t.AZAR.normal(0, .003, (tam, tam, 1))
    return t.guardar_imagen(nombre, t.a_srgb(hondo + (c - hondo) * sombra) + grano, calidad=95)


def bulto(x, centro, ancho):
    return np.exp(-((x - centro) / ancho) ** 2)


# ---------- Montaje ----------
def vestir_extremidad(o, nombre, color, claro):
    p, v = t.rejilla_torneada(o[nombre + "_L"], 48, 32)
    me = t.malla_de_rejilla(nombre, p, v)
    for lado in "LR":
        o[f"{nombre}_{lado}"].data = me
    imagen = color_de_gelatina("gelatina_" + nombre.lower(), o[nombre + "_L"], 256, color, claro, lambda f: bulto(f, .1, .35))
    me.materials.append(gelatina("Gelatina_" + nombre.lower(), imagen))


def construir(o):
    azul, crema = t.hexa(t.AZUL), t.hexa(t.CREMA)
    azul_vivo, azul_claro, crema_claro = t.hexa("#74aefc"), t.hexa("#a3d2ff"), t.hexa("#fffdf8")
    bpy.data.objects.remove(o["Costura"])

    t.poner_malla(o["Cuerpo"], t.malla_de_rejilla("Tapa", *girar(perfil_de_la_tapa(), 144)))
    fondo = bpy.data.objects.new("Capsula_cuerpo", t.malla_de_rejilla("Fondo", *girar(perfil_del_fondo(), 120)))
    fondo.parent = o["Cuerpo"]
    bpy.context.scene.collection.objects.link(fondo)
    bpy.context.view_layer.update()

    emblema = o["Emblema_M"]
    t.separar(emblema, DENTRO - t.RAD + .0005)          # tinta impresa: apenas asoma
    tinta, _, b = t.material("Tinta")
    b.inputs["Base Color"].default_value, b.inputs["Roughness"].default_value = (*t.hexa(t.AZUL_M), 1), .75
    b.inputs["Specular IOR Level"].default_value = .25
    t.aligerar(emblema, .65)
    emblema.data.materials[0] = tinta

    tapa = color_de_gelatina("gelatina_tapa", o["Cuerpo"], 1024, azul_vivo, azul_claro, lambda f: .9 * bulto(f, .06, .28))
    o["Cuerpo"].data.materials.append(gelatina("Gelatina_tapa", tapa))
    r, z = np.array(perfil_del_fondo()).T
    largo = np.cumsum(np.hypot(np.diff(r), np.diff(z)))
    v_borde = np.interp(BORDE, z[1:], largo / largo[-1])        # a qué altura de la textura queda el borde de la tapa
    cuerpo = color_de_gelatina("gelatina_cuerpo", fondo, 1024, crema, crema_claro, lambda f: bulto(f, .2, .3), ("Cuerpo", "Pierna_L", "Pierna_R"),
                                lambda f: 1 - .5 * np.exp(-np.clip(v_borde - f, 0, 1) / .022))
    fondo.data.materials.append(gelatina("Gelatina_cuerpo", cuerpo))
    vestir_extremidad(o, "Brazo", azul_vivo, azul_claro)
    vestir_extremidad(o, "Pierna", crema, crema_claro)


if __name__ == "__main__":
    construir(t.preparar_escena())
    t.exportar(t.montar_estudio(), "capsula", "CAPSULA")
