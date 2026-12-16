"""Lo que comparten los scripts que visten al personaje: color, texturas, mallas, horneado, estudio y exportación.

No se ejecuta solo: lo usan capsula.py y pelito.py. Parten de blender/medime-pastilla.glb (el botón «Exportar a Blender») y dejan
medime-<nombre>.glb y <nombre>.js (el mismo GLB en base64, para que la página funcione abierta como archivo).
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
TMP = tempfile.mkdtemp(prefix="medime-")
AZUL, CREMA, AZUL_M = "#8cbdfc", "#fdfaf3", "#2f6fe0"
RAD, MED, PZ = .62, .28, .9        # las medidas del cuerpo en pastilla.html
TROZO = .42                        # cuánto mide en el muñeco un cuadro de la textura de fibra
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


def hilo(nombre, color, relieve, fuerza):
    m, nt, b = material(nombre)
    b.inputs["Base Color"].default_value = (*hexa(color), 1)
    b.inputs["Roughness"].default_value = .55
    b.inputs["Sheen Weight"].default_value = 1
    b.inputs["Sheen Roughness"].default_value = .4
    b.inputs["Sheen Tint"].default_value = (*hexa(color) * .25, 1)
    poner_relieve(nt, b, relieve, "UVMap", fuerza)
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
