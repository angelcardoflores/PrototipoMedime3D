"""El personaje con piel de personaje animado: blanda, con poro fino, rubor en manos, pies y barriga, y pliegues en vez de costura.

Parte del mismo blender/medime-pastilla.glb que terciopelo.py y deja medime-piel.glb, piel.js y blender/medime-piel.blend.
En la página, estas texturas van con el sombreado de piel que ya tenía (crearPiel en pastilla.html); el .blend usa dispersión de luz de verdad.

  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python blender/piel.py
"""
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import terciopelo as t  # noqa: E402

RUBOR_AZUL, RUBOR_CREMA = "#a7a6f7", "#ffc9b4"
t.TROZO = .3


# ---------- Texturas ----------
def celdas(n=512, lado=44):
    """Distancias al punto más cercano y al segundo, con los puntos repartidos en una rejilla desordenada que se repite sin cortes."""
    azar = t.AZAR.uniform(.12, .88, (lado, lado, 2))
    y, x = np.mgrid[0:n, 0:n] * lado / n
    cx, cy = np.floor(x).astype(int), np.floor(y).astype(int)
    d = []
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            p = azar[(cy + dy) % lado, (cx + dx) % lado]
            d.append(np.hypot(cx + dx + p[..., 0] - x, cy + dy + p[..., 1] - y))
    d = np.sort(np.array(d), axis=0)
    return d[0], d[1]


def relieve_de_piel():
    """Placas diminutas separadas por surcos finos, algún poro y una ondulación muy suave."""
    f1, f2 = celdas()
    placas = np.clip((f2 - f1) / .35, 0, 1) ** .6
    g1, _ = celdas(lado=17)
    poros = -np.exp(-(g1 / .16) ** 2)
    onda = t.normalizar(t.desenfocar(t.AZAR.normal(size=f1.shape), 14))
    return t.desenfocar(placas * .8 + poros * 1.3, 1.1) + onda * .22, placas


def brillo_de_piel(placas):
    """Rugosidad: los surcos, más mates; y zonas un poco más jugosas que otras. Va en el canal verde, como pide glTF."""
    zonas = t.normalizar(t.desenfocar(t.AZAR.normal(size=placas.shape), 40))
    g = np.clip(.6 - .05 * placas + .035 * zonas, 0, 1)
    return np.dstack([np.ones_like(g), g, np.zeros_like(g)])


def sin_polos(a, filas=8):
    """En los dos extremos, donde la malla se cierra en un punto, el horneado deja motas: se usa la media de la fila de al lado."""
    a = a.copy()
    a[:filas], a[-filas:] = a[filas].mean(), a[-filas - 1].mean()
    return a


def color_de_piel(nombre, obj, tam, color, rubor, cuanto):
    """El tono cambia de una zona a otra, y en los pliegues se vuelve más intenso en vez de gris."""
    sombra = np.clip(sin_polos(t.hornear(obj, tam, "AO")), 0, 1)[..., None]
    zonas = np.clip((sin_polos(t.hornear(obj, tam, "EMIT", (), t.manchas))[..., None] - .5) * 3, -1, 1)
    mezcla = np.clip(cuanto + .1 * zonas + .12 * (1 - sombra), 0, 1)
    c = color + (rubor - color) * mezcla
    hondo = c ** 1.6 * .62
    grano = t.AZAR.normal(0, .004, (tam, tam, 1))                 # rompe los escalones de los degradados al comprimir
    return t.guardar_imagen(nombre, t.a_srgb((hondo + (c - hondo) * sombra ** 1.1) * (1 + .025 * zonas)) + grano, calidad=96)


# ---------- Formas ----------
def bulto(x, centro, ancho):
    return np.exp(-((x - centro) / ancho) ** 2)


def cuerpo_con_pliegue():
    """La unión de los dos colores es un pliegue estrecho entre dos labios blandos."""
    z, r, v = t.perfil_del_cuerpo(18, 44)
    a = np.linspace(0, 2 * np.pi, 160, endpoint=False)[:, None]
    radio = r - .024 * bulto(z, 0, .009) + .0035 * bulto(np.abs(z), .04, .03) + 0 * a
    return np.dstack([-np.cos(a) * radio, -np.sin(a) * radio * t.PZ, np.broadcast_to(z, radio.shape)]), v


def con_arrugas(p, arrugas):
    """Aprieta la pieza alrededor de su eje a ciertas alturas, con un poco de carne a los lados. arrugas: (altura, ancho, cuánto)."""
    centro = p.mean(0, keepdims=True)
    z = centro[..., 2:]
    escala = 1 + sum(-cuanto * bulto(z, alto, ancho) + cuanto * .55 * (bulto(z, alto + ancho * 2.4, ancho * 1.5) + bulto(z, alto - ancho * 2.4, ancho * 1.5))
                     for alto, ancho, cuanto in arrugas)
    return centro + (p - centro) * escala


# ---------- Materiales ----------
def piel(nombre, color, poro, brillo, dispersa):
    m, nt, b = t.material(nombre)
    b.inputs["Specular IOR Level"].default_value = .4
    b.inputs["Sheen Weight"].default_value = 1
    b.inputs["Sheen Roughness"].default_value = .5
    b.inputs["Sheen Tint"].default_value = (.16, .16, .17, 1)
    b.inputs["Subsurface Weight"].default_value = .4          # solo para el render de Blender: glTF no lo lleva
    b.inputs["Subsurface Radius"].default_value = dispersa
    b.inputs["Subsurface Scale"].default_value = .05
    nt.links.new(t.textura(nt, color, "UVMap").outputs["Color"], b.inputs["Base Color"])
    canales = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(t.textura(nt, brillo, "Fibra").outputs["Color"], canales.inputs["Color"])
    nt.links.new(canales.outputs["Green"], b.inputs["Roughness"])
    t.poner_relieve(nt, b, poro, "Fibra", .5)
    return m


# ---------- Montaje ----------
def vestir_extremidad(o, nombre, arrugas, color, rubor, donde, texturas):
    """donde(v) dice cuánto rubor lleva cada fila de la textura: v va de la punta (0) al cuerpo (1)."""
    p, v = t.rejilla_torneada(o[nombre + "_L"], 70, 32)
    me = t.malla_de_rejilla(nombre, con_arrugas(p, arrugas), v)
    for lado in "LR":
        o[f"{nombre}_{lado}"].data = me
    filas = (np.arange(512) + .5)[:, None, None] / 512
    imagen = color_de_piel("piel_" + nombre.lower(), o[nombre + "_L"], 512, color, rubor, donde(filas))
    me.materials.append(piel("Piel_" + nombre.lower(), imagen, *texturas))


def construir(o):
    azul, crema, rubor_azul, rubor_crema = (t.hexa(h) for h in (t.AZUL, t.CREMA, RUBOR_AZUL, RUBOR_CREMA))
    relieve, placas = relieve_de_piel()
    poro = t.guardar_imagen("poro", t.relieve_a_normal(relieve, 1), datos=True)
    brillo = t.guardar_imagen("brillo", brillo_de_piel(placas), datos=True)
    frio, calido = (poro, brillo, (.4, .6, 1)), (poro, brillo, (1, .45, .3))
    bpy.data.objects.remove(o["Costura"])

    t.aligerar(o["Emblema_M"], .65)
    blanda, _, b = t.material("M_blanda")
    b.inputs["Base Color"].default_value, b.inputs["Roughness"].default_value = (*t.hexa(t.AZUL_M), 1), .5
    o["Emblema_M"].data.materials[0] = blanda

    p, v = cuerpo_con_pliegue()
    t.poner_malla(o["Cuerpo"], t.malla_de_rejilla("Cuerpo", p, v))
    filas = (np.arange(1024) + .5)[:, None, None] / 1024
    arriba = filas > .5
    imagen = color_de_piel("piel_cuerpo", o["Cuerpo"], 1024, np.where(arriba, azul, crema), np.where(arriba, rubor_azul, rubor_crema),
                           .2 * bulto(filas, .5, .045) + .5 * bulto(filas, .08, .17) + .22 * bulto(filas, 1, .12))
    o["Cuerpo"].data.materials.append(piel("Piel_cuerpo", imagen, *calido))
    vestir_extremidad(o, "Brazo", [(-.232, .012, .03)], azul, rubor_azul, lambda f: .75 * bulto(f, .12, .3), frio)
    vestir_extremidad(o, "Pierna", [(-.27, .012, .025)], crema, rubor_crema, lambda f: .7 * bulto(f, .15, .28), calido)


if __name__ == "__main__":
    construir(t.preparar_escena())
    t.exportar(t.montar_estudio(), "piel", "PIEL")
