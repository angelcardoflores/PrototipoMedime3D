"""El personaje como una cápsula de medicamento: gelatina brillante, la tapa azul encajada por fuera del cuerpo crema y la M impresa.

Parte del mismo blender/medime-pastilla.glb que los demás y deja medime-capsula.glb, capsula.js y blender/medime-capsula.blend.

  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python blender/capsula.py
"""
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import comun as t  # noqa: E402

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


def brazo(filas=40, columnas=40, hombro=.072, mano=.103, largo=.235):
    """Una gota: la envolvente lisa de dos bolas, la del hombro (en la articulación, medio metida en el cuerpo) y la de la mano.
    La mano se separa un poco del cuerpo y se adelanta, porque la página inclina los brazos hacia atrás."""
    canto = math.asin((mano - hombro) / largo)          # inclinación de la recta que toca las dos bolas
    abajo = [(mano * math.sin(a), -largo - mano * math.cos(a)) for a in np.linspace(0, math.pi / 2 + canto, 40)]
    arriba = [(hombro * math.cos(a), hombro * math.sin(a)) for a in np.linspace(canto, math.pi / 2, 24)]
    r, z = np.array(abajo + arriba).T
    recorrido = np.concatenate([[0], np.cumsum(np.hypot(np.diff(r), np.diff(z)))])
    v = np.linspace(0, 1, filas)
    r, z = (np.interp(v * recorrido[-1], recorrido, q) for q in (np.maximum(r, 1e-4), z))
    a = np.linspace(0, 2 * math.pi, columnas, endpoint=False)[:, None]
    k = np.clip(-z / largo, 0, 1.4)
    r = r + .008 * np.sin(math.pi * np.clip(k, 0, 1))       # rellenito: los lados, algo abombados
    bajo_la_tapa = z - .02
    return np.dstack([r * np.cos(a) + .02 * k ** 2, r * np.sin(a) - .08 * k ** 1.5, np.broadcast_to(bajo_la_tapa, (columnas, filas))]), v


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


def color_de_gelatina(nombre, obj, tam, color, claro, donde, vecinos=(), tapado=lambda f: 1, hondo=None, difusa=0):
    """La luz entra por arriba y se acumula en la parte de abajo de cada pieza, que se ve más clara y viva; los rincones, más intensos.
    tapado(filas) oscurece además lo que queda justo debajo de otra pieza; hondo es el color de los rincones; difusa, cuánto se difumina la
    sombra horneada, en partes de la imagen."""
    filas = (np.arange(tam) + .5)[:, None, None] / tam
    sombra = np.clip(t.hornear(obj, tam, "AO", vecinos), 0, 1)
    if difusa:
        sombra = t.desenfocar(np.maximum(sombra, .25), difusa * tam)      # sin el negro de lo que queda dentro del cuerpo, que dejaría una raya
    sombra = sombra[..., None] * tapado(filas)
    c = color + (claro - color) * donde(filas)
    hondo = c ** 1.5 * .6 if hondo is None else hondo
    grano = t.AZAR.normal(0, .003, (tam, tam, 1))
    return t.guardar_imagen(nombre, t.a_srgb(hondo + (c - hondo) * sombra) + grano, calidad=95)


def bulto(x, centro, ancho):
    return np.exp(-((x - centro) / ancho) ** 2)


# ---------- Montaje ----------
def vestir_extremidad(o, nombre, p, v, imagen_de):
    """La derecha es el reflejo de la izquierda, con las mismas UV: así la sombra horneada cae en su sitio en las dos."""
    izquierda = o[nombre + "_L"]
    izquierda.data = t.malla_de_rejilla(nombre + "_L", p, v)
    o[nombre + "_R"].data = t.malla_de_rejilla(nombre + "_R", p * (-1, 1, 1), v)
    material = gelatina("Gelatina_" + nombre.lower(), imagen_de(izquierda))
    for lado in "LR":
        o[f"{nombre}_{lado}"].data.materials.append(material)


def construir(o):
    azul, crema = t.hexa(t.AZUL), t.hexa(t.CREMA)
    azul_vivo, azul_claro, crema_claro = t.hexa("#74aefc"), t.hexa("#a3d2ff"), t.hexa("#fffdf8")
    crema_hondo = t.hexa("#dfd2c0")                    # la sombra del crema es cálida, no gris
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
                                lambda f: 1 - .5 * np.exp(-np.clip(v_borde - f, 0, 1) / .022), crema_hondo)
    fondo.data.materials.append(gelatina("Gelatina_cuerpo", cuerpo))
    # El brazo gira mucho: su sombra es un anillo en el hombro, que vale para cualquier postura. La pata apenas se mueve: se hornea con el cuerpo
    vestir_extremidad(o, "Brazo", *brazo(), lambda b: color_de_gelatina("gelatina_brazo", b, 256, azul_vivo, azul_claro, lambda f: bulto(f, .15, .4),
                                                                      tapado=lambda f: 1 - .4 * np.clip((f - .6) / .3, 0, 1) ** 2))
    vestir_extremidad(o, "Pierna", *t.rejilla_torneada(o["Pierna_L"], 48, 32), lambda p: color_de_gelatina(
        "gelatina_pierna", p, 512, crema, crema_claro, lambda f: bulto(f, .2, .3), ("Capsula_cuerpo",), hondo=crema_hondo * .5, difusa=.045))


if __name__ == "__main__":
    construir(t.preparar_escena())
    t.exportar(t.montar_estudio(), "capsula", "CAPSULA")
