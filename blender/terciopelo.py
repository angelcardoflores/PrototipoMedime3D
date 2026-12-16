"""Convierte el personaje exportado desde pastilla.html en un muñeco de terciopelo ligero para la web.

Entra blender/medime-pastilla.glb (el botón «Exportar a Blender») y salen blender/medime-terciopelo.blend,
medime-terciopelo.glb y terciopelo.js (el mismo GLB en base64, para que la página funcione abierta como archivo).

  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python blender/terciopelo.py
"""
import base64
import math
import os
import tempfile

import bpy
import numpy as np
from mathutils import Vector

AQUI = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.dirname(AQUI)
TMP = tempfile.mkdtemp(prefix="terciopelo-")
AZUL, CREMA, AZUL_M, HILO = "#8cbdfc", "#fdfaf3", "#2f6fe0", "#e9eefb"
RAD, MED, PZ = .62, .28, .9        # las medidas del cuerpo en pastilla.html
TROZO = .42                        # cuánto mide en el muñeco un cuadro de la textura de fibra
CAPAS, PELO = 5, .011              # capas de pelusa y lo que sobresale la última
AZAR = np.random.default_rng(7)


# ---------- Color y texturas ----------
def a_lineal(c):
    c = np.asarray(c, float)
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def a_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)


def hexa(h):
    return a_lineal([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def guardar_imagen(nombre, rgba, datos=False, calidad=90):
    """Guarda una matriz (alto, ancho, 3 o 4), con la primera fila abajo. JPEG si es opaca, PNG si lleva transparencia."""
    alto, ancho, canales = rgba.shape
    img = bpy.data.images.new(nombre, ancho, alto, alpha=canales == 4)
    img.colorspace_settings.name = "Non-Color" if datos else "sRGB"
    todo = np.ones((alto, ancho, 4), np.float32)
    todo[..., :canales] = rgba
    img.pixels.foreach_set(todo.ravel())
    img.file_format = "PNG" if canales == 4 else "JPEG"
    img.filepath_raw = os.path.join(TMP, nombre + (".png" if canales == 4 else ".jpg"))
    img.save(quality=calidad)
    img.pack()
    return img


def desenfocar(a, sigma):
    """Desenfoque gaussiano que da la vuelta por los bordes, para que la textura se repita sin cortes."""
    fy, fx = np.fft.fftfreq(a.shape[0])[:, None], np.fft.fftfreq(a.shape[1])[None]
    return np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (math.pi * sigma) ** 2 * (fx ** 2 + fy ** 2))).real


def normalizar(a):
    return (a - a.mean()) / a.std()


def relieve_a_normal(h, fuerza):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * fuerza
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * fuerza
    n = np.dstack([-dx, -dy, np.ones_like(h)])
    return n / np.linalg.norm(n, axis=2, keepdims=True) * .5 + .5


def relieve_de_fibra(n=512, fibras=26000):
    """Pelos cortos peinados más o menos hacia el mismo lado, agrupados en mechones."""
    h = np.zeros((n, n))
    x, y = AZAR.random(fibras) * n, AZAR.random(fibras) * n
    giro = math.pi / 2 + AZAR.normal(0, .55, fibras)
    alto = AZAR.uniform(.4, 1, fibras)
    for t in np.linspace(0, 1, 14):
        xi, yi = (x + np.cos(giro) * 11 * t).astype(int) % n, (y + np.sin(giro) * 11 * t).astype(int) % n
        np.maximum.at(h, (yi, xi), alto * (.35 + .65 * t))
    mechones = normalizar(desenfocar(AZAR.normal(size=(n, n)), 7)) * .5 + normalizar(desenfocar(AZAR.normal(size=(n, n)), 3.2)) * .5
    return normalizar(desenfocar(h, .8)) * .55 + mechones * .6


def puntas_de_pelusa(n=512, pelos=15000):
    """Transparencia de las capas de pelusa: la punta de cada pelo vista desde arriba."""
    a = np.zeros((n, n))
    np.maximum.at(a, (AZAR.integers(0, n, pelos), AZAR.integers(0, n, pelos)), AZAR.uniform(.5, 1, pelos))
    a = desenfocar(a, 1.15)
    return np.clip(a / np.percentile(a, 97), 0, 1)


def relieve_de_cordon(n=128):
    y, x = np.mgrid[0:n, 0:n] / n
    vueltas = (x + y) % 1
    return np.sqrt(np.clip(1 - (2 * vueltas - 1) ** 2, 0, 1)) * 9 + np.sin(2 * math.pi * (4 * x - 5 * y)) * .35


def relieve_de_bordado(n=256, hilos=16):
    """Puntadas de satén: hilos paralelos en diagonal, cada uno con su grosor."""
    y, x = np.mgrid[0:n, 0:n] / n
    p = (x + y) * hilos
    tension = AZAR.uniform(.75, 1.1, hilos)[np.floor(p).astype(int) % hilos]
    return np.sqrt(np.clip(1 - (2 * (p % 1) - 1) ** 2, 0, 1)) * 4.5 * tension


# ---------- Mallas ----------
def perfil_del_cuerpo(v_caps, v_medio):
    """Alturas y radios de abajo arriba, con más filas junto a la costura."""
    a = np.linspace(0, math.pi / 2, v_caps + 1)
    s = np.linspace(-1, 1, v_medio + 1)
    medio = MED * (.25 * s + .75 * s ** 3)
    z = np.concatenate([-MED - RAD * np.cos(a[:-1]), medio, MED + RAD * np.sin(a[1:])])
    r = np.concatenate([RAD * np.sin(a[:-1]), np.full(v_medio + 1, RAD), RAD * np.cos(a[1:])])
    r[[0, -1]] = 1e-4
    arco = np.concatenate([a[:-1] * RAD, math.pi / 2 * RAD + medio + MED, math.pi / 2 * RAD + 2 * MED + a[1:] * RAD])
    return z, r, arco / arco[-1]


def rejilla_del_cuerpo(columnas, v_caps, v_medio):
    """La cápsula con la costura hundida y la tela fruncida a los lados. Las UV van igual que en three.js."""
    z, r, v = perfil_del_cuerpo(v_caps, v_medio)
    t = np.linspace(0, 2 * math.pi, columnas, endpoint=False)[:, None]
    cerca = np.exp(-(z / .035) ** 2)
    frunce = (.5 * np.cos(29 * t + .7 * np.sin(3 * t)) + .5 * np.cos(17 * t + 1.3 * np.sin(2 * t))) * np.exp(-((np.abs(z) - .03) / .03) ** 2)
    radio = r - .011 * cerca + .0045 * frunce
    return np.dstack([-np.cos(t) * radio, -np.sin(t) * radio * PZ, np.broadcast_to(z, radio.shape)]), v


def rejilla_torneada(obj, filas, columnas):
    """Los brazos y las patas llegan en columnas de 91 puntos: se suaviza el pliegue del codo y se quitan puntos que sobran."""
    p = np.empty(len(obj.data.vertices) * 3)
    obj.data.vertices.foreach_get("co", p)
    p = p.reshape(-1, 91, 3)[:-1]
    for _ in range(14):
        p[:, 1:-1] = .25 * p[:, :-2] + .5 * p[:, 1:-1] + .25 * p[:, 2:]
    f = np.unique(np.linspace(0, 90, filas).round().astype(int))
    return p[::len(p) // columnas][:, f], f / 90


def malla_de_rejilla(nombre, p, v, material_de=lambda fila: 0):
    """Malla cerrada alrededor, con UV 0 de toda la pieza y UV 1 para la fibra, que mide lo mismo en todas partes."""
    col, fil = p.shape[:2]
    i, j = np.meshgrid(np.arange(col), np.arange(fil - 1), indexing="ij")
    i, j = i.ravel(), j.ravel()
    sig = (i + 1) % col
    caras = np.stack([i * fil + j, sig * fil + j, sig * fil + j + 1, i * fil + j + 1], 1)
    q = p.reshape(-1, 3)
    n = np.cross(q[caras[:, 2]] - q[caras[:, 0]], q[caras[:, 3]] - q[caras[:, 1]])
    if (n * (q[caras].mean(1) - q.mean(0))).sum() < 0:
        caras, n = caras[:, ::-1], -n
    me = bpy.data.meshes.new(nombre)
    me.from_pydata(q.tolist(), [], caras.tolist())
    me.polygons.foreach_set("use_smooth", np.ones(len(caras), bool))
    me.polygons.foreach_set("material_index", np.array([material_de(f) for f in j], np.int32))

    esquina = caras.ravel()
    u = (esquina // fil) / col
    u[(np.repeat(i, 4) == col - 1) & (esquina // fil == 0)] = 1
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.stack([u, np.asarray(v)[esquina % fil]], 1).astype(np.float32).ravel())
    eje = np.repeat(np.abs(n).argmax(1), 4)
    ejes = np.array([[1, 2], [0, 2], [0, 1]])[eje]
    me.uv_layers.new(name="Fibra").data.foreach_set("uv", (np.take_along_axis(q[esquina], ejes, 1) / TROZO).astype(np.float32).ravel())
    me.update()
    return me


def malla_de_pelusa(nombre, p, v, color_de):
    """Varias copias de la superficie, cada una un poco más fuera y más transparente, en una sola malla de dentro afuera.
    Las puntas son más claras: de lado se ven más puntas que tela, y de ahí sale el borde luminoso del terciopelo."""
    base = malla_de_rejilla(nombre, p, v)
    n = len(base.vertices)
    co, no = np.empty(n * 3), np.empty(n * 3)
    base.vertices.foreach_get("co", co)
    base.vertices.foreach_get("normal", no)
    co, no = co.reshape(-1, 3), no.reshape(-1, 3)
    caras = np.array([c.vertices[:] for c in base.polygons])
    uv = np.empty(len(base.loops) * 2)
    base.uv_layers["Fibra"].data.foreach_get("uv", uv)
    tinte = np.array([color_de(z) for z in co[:, 2]])

    t = np.arange(1, CAPAS + 1) / CAPAS
    caida = np.array([0, 0, -.35])                    # el pelo cae un poco hacia abajo
    puntos = np.concatenate([co + (no + caida * k) * PELO * k for k in t])
    me = bpy.data.meshes.new(nombre)
    me.from_pydata(puntos.tolist(), [], np.concatenate([caras + n * k for k in range(CAPAS)]).tolist())
    me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool))
    me.uv_layers.new(name="Fibra").data.foreach_set("uv", np.tile(uv, CAPAS).astype(np.float32))
    rgba = np.concatenate([np.column_stack([tinte * (.8 - .1 * k) + .34 * k, np.full(n, .62 * (1 - k) ** 1.1 + .1)]) for k in t])
    me.color_attributes.new("Color", "FLOAT_COLOR", "POINT").data.foreach_set("color", np.clip(rgba, 0, 1).astype(np.float32).ravel())
    me.update()
    bpy.data.meshes.remove(base)
    return me


# ---------- Materiales ----------
def material(nombre):
    m = bpy.data.materials.new(nombre)
    m.use_nodes = m.use_backface_culling = True
    return m, m.node_tree, m.node_tree.nodes["Principled BSDF"]


def textura(nt, imagen, uv):
    n, mapa = nt.nodes.new("ShaderNodeTexImage"), nt.nodes.new("ShaderNodeUVMap")
    n.image, mapa.uv_map = imagen, uv
    nt.links.new(mapa.outputs["UV"], n.inputs["Vector"])
    return n


def poner_relieve(nt, bsdf, imagen, uv, fuerza):
    n = nt.nodes.new("ShaderNodeNormalMap")
    n.uv_map, n.inputs["Strength"].default_value = uv, fuerza
    nt.links.new(textura(nt, imagen, uv).outputs["Color"], n.inputs["Color"])
    nt.links.new(n.outputs["Normal"], bsdf.inputs["Normal"])


def terciopelo(nombre, color, fibra, brillo):
    m, nt, b = material(nombre)
    b.inputs["Roughness"].default_value = .95
    b.inputs["Specular IOR Level"].default_value = .2
    b.inputs["Sheen Weight"].default_value = 1
    b.inputs["Sheen Roughness"].default_value = .42
    b.inputs["Sheen Tint"].default_value = (*brillo, 1)
    nt.links.new(textura(nt, color, "UVMap").outputs["Color"], b.inputs["Base Color"])
    poner_relieve(nt, b, fibra, "Fibra", .5)
    return m


def hilo(nombre, color, relieve, fuerza):
    m, nt, b = material(nombre)
    b.inputs["Base Color"].default_value = (*hexa(color), 1)
    b.inputs["Roughness"].default_value = .55
    b.inputs["Sheen Weight"].default_value = 1
    b.inputs["Sheen Roughness"].default_value = .4
    b.inputs["Sheen Tint"].default_value = (*hexa(color) * .25, 1)
    poner_relieve(nt, b, relieve, "UVMap", fuerza)
    return m


def material_de_pelusa(puntas):
    m, nt, b = material("Pelusa")
    b.inputs["Roughness"].default_value = 1
    b.inputs["Specular IOR Level"].default_value = 0
    color, t, por = nt.nodes.new("ShaderNodeVertexColor"), textura(nt, puntas, "Fibra"), nt.nodes.new("ShaderNodeMath")
    color.layer_name, por.operation = "Color", "MULTIPLY"
    nt.links.new(color.outputs["Color"], b.inputs["Base Color"])
    nt.links.new(t.outputs["Alpha"], por.inputs[0])
    nt.links.new(color.outputs["Alpha"], por.inputs[1])
    nt.links.new(por.outputs[0], b.inputs["Alpha"])
    m.surface_render_method = "BLENDED"
    return m


# ---------- Horneado ----------
def hornear(obj, tam, tipo, vecinos=(), nudos=None):
    """Hornea en las UV 0 de obj, dejando que solo le hagan sombra las piezas de vecinos. Devuelve una matriz (tam, tam)."""
    for o in bpy.data.objects:
        o.hide_render = o is not obj and o.name not in vecinos
    img = bpy.data.images.new("horno", tam, tam, float_buffer=True)
    img.colorspace_settings.name = "Non-Color"
    m = bpy.data.materials.new("horno")
    m.use_nodes = True
    if nudos:
        nudos(m.node_tree)
    destino = m.node_tree.nodes.new("ShaderNodeTexImage")
    destino.image = img
    m.node_tree.nodes.active = destino
    caras = np.empty(len(obj.data.polygons), np.int32)     # al vaciar los materiales, Blender olvida cuál lleva cada cara
    obj.data.polygons.foreach_get("material_index", caras)
    obj.data.materials.clear()
    obj.data.materials.append(m)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    obj.data.uv_layers.active = obj.data.uv_layers["UVMap"]
    bpy.ops.object.bake(type=tipo, margin=12, use_clear=True)
    a = np.empty(tam * tam * 4, np.float32)
    img.pixels.foreach_get(a)
    obj.data.materials.clear()
    obj.data.polygons.foreach_set("material_index", caras)
    bpy.data.materials.remove(m)
    bpy.data.images.remove(img)
    for o in bpy.data.objects:
        o.hide_render = False
    return a.reshape(tam, tam, 4)[..., 0]


def manchas(nt):
    """Zonas donde el pelo está peinado hacia otro lado y se ve más claro o más oscuro."""
    donde, ruido, luz = (nt.nodes.new(t) for t in ("ShaderNodeTexCoord", "ShaderNodeTexNoise", "ShaderNodeEmission"))
    ruido.inputs["Scale"].default_value = 4.2
    ruido.inputs["Detail"].default_value = 3
    ruido.inputs["Distortion"].default_value = 1.1
    nt.links.new(donde.outputs["Object"], ruido.inputs["Vector"])
    nt.links.new(ruido.outputs["Fac"], luz.inputs["Color"])
    nt.links.new(luz.outputs["Emission"], nt.nodes["Material Output"].inputs["Surface"])


def color_de_tela(nombre, obj, tam, color, vecinos=()):
    """Color con las zonas peinadas y las sombras de contacto, que tiñen hacia un tono más intenso en vez de agrisar."""
    sombra = np.clip(hornear(obj, tam, "AO", vecinos), 0, 1)[..., None]
    peinado = np.clip((hornear(obj, tam, "EMIT", (), manchas)[..., None] - .5) * 3, -1, 1)
    color = color ** 1.12 * .93                       # de frente, el terciopelo es más oscuro e intenso que su color
    hondo = color ** 1.7 * .5
    return guardar_imagen(nombre, a_srgb((hondo + (color - hondo) * sombra ** .9) * (1 + .13 * peinado)))


# ---------- Montaje ----------
def poner_malla(obj, me, *mats):
    for m in mats:
        me.materials.append(m)
    obj.data = me


def colgar_pelusa(obj, me, mat):
    if not me.materials:                              # la izquierda y la derecha comparten malla
        me.materials.append(mat)
    o = bpy.data.objects.new("Pelusa_" + obj.name, me)
    o.parent = obj
    bpy.context.scene.collection.objects.link(o)


def aligerar(obj, proporcion):
    bpy.context.view_layer.objects.active = obj
    m = obj.modifiers.new("Aligerar", "DECIMATE")
    m.ratio = proporcion
    bpy.ops.object.modifier_apply(modifier=m.name)


def repetir_textura(obj, veces):
    """Agranda las UV en vez de escalar la textura: así el GLB no exige ninguna extensión."""
    datos = obj.data.uv_layers[0].data
    obj.data.uv_layers[0].name = "UVMap"
    uv = np.empty(len(datos) * 2, np.float32)
    datos.foreach_get("uv", uv)
    datos.foreach_set("uv", (uv.reshape(-1, 2) * np.array(veces, np.float32)).ravel())


def separar(obj, cuanto):
    """Saca la pieza hacia fuera del cuerpo, para que asome por encima de la pelusa."""
    for v in obj.data.vertices:
        eje = Vector((0, 0, max(-MED, min(MED, v.co.z))))
        v.co += (v.co - eje).normalized() * cuanto


def preparar_escena():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(AQUI, "medime-pastilla.glb"))
    e = bpy.context.scene
    e.render.engine, e.cycles.device, e.cycles.samples = "CYCLES", "CPU", 96
    e.world = bpy.data.worlds.new("Estudio")
    e.world.light_settings.distance = .22
    return bpy.data.objects


def construir(o):
    azul, crema = hexa(AZUL), hexa(CREMA)
    fibra = guardar_imagen("fibra", relieve_a_normal(relieve_de_fibra(), .42), datos=True)
    cordon = guardar_imagen("cordon", relieve_a_normal(relieve_de_cordon(), .22), datos=True)
    bordado = guardar_imagen("bordado", relieve_a_normal(relieve_de_bordado(), .3), datos=True)
    puntas = puntas_de_pelusa()
    pelusa = material_de_pelusa(guardar_imagen("pelusa", np.dstack([np.ones((*puntas.shape, 3)), puntas])))

    p, v = rejilla_del_cuerpo(168, 16, 24)
    mitad = int(np.argmin(np.abs(v - .5)))
    poner_malla(o["Cuerpo"], malla_de_rejilla("Cuerpo", p, v, lambda fila: int(fila < mitad)))
    for nombre in ("Brazo", "Pierna"):
        p, v = rejilla_torneada(o[nombre + "_L"], 40, 32)
        fina, vf = rejilla_torneada(o[nombre + "_L"], 22, 32)
        tinte = azul if nombre == "Brazo" else crema
        me, pel = malla_de_rejilla(nombre, p, v), malla_de_pelusa("Pelusa_" + nombre, fina, vf, lambda z, c=tinte: c)
        pel.materials.append(pelusa)
        for lado in "LR":
            o[f"{nombre}_{lado}"].data = me
            capa = bpy.data.objects.new(f"Pelusa_{nombre}_{lado}", pel)
            capa.parent = o[f"{nombre}_{lado}"]
            bpy.context.scene.collection.objects.link(capa)
    for capa in [x for x in o if x.name.startswith("Pelusa")]:
        capa.hide_render = True
    aligerar(o["Emblema_M"], .22)
    separar(o["Emblema_M"], .008)
    repetir_textura(o["Emblema_M"], (3, 2))
    repetir_textura(o["Costura"], (110, 2))

    # La mitad de abajo del cuerpo es crema: el color se elige por la fila de la imagen, y el salto queda debajo del cordón
    filas = (np.arange(1024) + .5)[:, None, None] / 1024
    color_cuerpo = color_de_tela("cuerpo", o["Cuerpo"], 1024, np.where(filas > .5, azul, crema), ("Costura", "Pierna_L", "Pierna_R", "Emblema_M"))
    brillo_azul, brillo_crema = hexa("#b9d6ff"), hexa("#fff3df") * .55
    o["Cuerpo"].data.materials.append(terciopelo("Terciopelo_azul", color_cuerpo, fibra, brillo_azul))
    o["Cuerpo"].data.materials.append(terciopelo("Terciopelo_crema", color_cuerpo, fibra, brillo_crema))
    o["Brazo_L"].data.materials.append(terciopelo("Terciopelo_brazo", color_de_tela("brazo", o["Brazo_L"], 512, azul), fibra, brillo_azul))
    o["Pierna_L"].data.materials.append(terciopelo("Terciopelo_pierna", color_de_tela("pierna", o["Pierna_L"], 512, crema, ("Cuerpo",)), fibra, brillo_crema))
    o["Costura"].data.materials[0] = hilo("Cordon", HILO, cordon, 1)
    o["Emblema_M"].data.materials[0] = hilo("Bordado", AZUL_M, bordado, .9)

    p, v = rejilla_del_cuerpo(84, 12, 12)
    colgar_pelusa(o["Cuerpo"], malla_de_pelusa("Pelusa_Cuerpo", p, v, lambda z: azul if z > 0 else crema), pelusa)


def montar_estudio():
    """Luces, fondo y cámara para abrir el .blend y renderizar. No van en el GLB."""
    e = bpy.context.scene
    e.world.use_nodes = True
    fondo = e.world.node_tree.nodes["Background"]
    fondo.inputs[0].default_value, fondo.inputs[1].default_value = (.9, .92, .97, 1), .55
    extras = []
    for nombre, donde, fuerza, tam in (("Principal", (2.4, -3.6, 4), 170, 2), ("Relleno", (-3.4, -3, 1.6), 40, 3), ("Contraluz", (-1, 3.6, 3.2), 190, 2)):
        luz = bpy.data.lights.new(nombre, "AREA")
        luz.energy, luz.size = fuerza, tam
        extras.append(bpy.data.objects.new(nombre, luz))
        extras[-1].location = donde
    camara = bpy.data.cameras.new("Camara")
    camara.lens = 70
    extras.append(bpy.data.objects.new("Camara", camara))
    extras[-1].location = (1.5, -5.6, 1.5)
    for x in extras:
        x.rotation_euler = (Vector((0, 0, .95)) - x.location).to_track_quat("-Z", "Y").to_euler()
        e.collection.objects.link(x)
    e.camera = extras[-1]
    e.render.resolution_x, e.render.resolution_y, e.view_settings.view_transform = 1200, 1400, "Standard"
    return extras


def exportar(extras, nombre, variable):
    """Guarda medime-<nombre>.glb, el mismo GLB en base64 en <nombre>.js y la escena en blender/medime-<nombre>.blend."""
    bpy.ops.object.select_all(action="SELECT")
    for x in extras:
        x.select_set(False)
    destino = os.path.join(WEB, f"medime-{nombre}.glb")
    bpy.ops.export_scene.gltf(filepath=destino, export_format="GLB", use_selection=True, export_image_format="AUTO", export_jpeg_quality=88,
                              export_vertex_color="MATERIAL", export_animations=False, export_yup=True)
    with open(destino, "rb") as f, open(os.path.join(WEB, nombre + ".js"), "w") as js:
        js.write(f"// Generado por blender/{nombre}.py: medime-{nombre}.glb en base64\nwindow.{variable} = '" + base64.b64encode(f.read()).decode() + "';\n")
    print("GLB:", os.path.getsize(destino) // 1024, "KB")
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(AQUI, f"medime-{nombre}.blend"), compress=True)


if __name__ == "__main__":
    construir(preparar_escena())
    exportar(montar_estudio(), "terciopelo", "TERCIOPELO")
