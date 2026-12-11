"""Bake Vibe Tribe's CC0 MakeHuman residents into skinned GLB files.

The source paths and CC0 redistribution details are in docs/COASTAL-ASSETS.md.
Run with Python, NumPy and Pillow. This exporter never downloads assets.
"""
import argparse
from collections import defaultdict
from io import BytesIO
import json
from pathlib import Path
import struct

import numpy as np
from PIL import Image, ImageEnhance, ImageOps


# separate heads, hairstyles, costume silhouettes and skin textures
RESIDENTS = {
    "marin": ("asian-female", "female_casualsuit01", "bob02", "shoes03", "brown", 1.70),
    "sol": ("african-male", "male_casualsuit03", "afro01", "shoes06", "brown", 1.81),
    "nia": ("african-female", "female_sportsuit01", "short04", "shoes06", "brownlight", 1.73),
    "rei": ("asian-male", "male_casualsuit04", "short02", "shoes02", "grey", 1.77),
    "rory": ("caucasian-male", "male_elegantsuit01", "short01", "shoes02", "green", 1.80),
}


def read_obj(path):
    pos, tex, faces = [], [], defaultdict(list)
    group = 'mesh'
    for line in path.read_text(encoding='utf-8-sig', errors='replace').splitlines():
        words = line.split()
        if not words:
            continue
        if words[0] == 'v':
            pos.append([float(v) for v in words[1:4]])
        elif words[0] == 'vt':
            tex.append([float(words[1]), 1 - float(words[2])])
        elif words[0] == 'g':
            group = words[1]
        elif words[0] == 'f':
            face = []
            for field in words[1:]:
                indices = field.split('/')
                face.append((int(indices[0]) - 1, int(indices[1]) - 1 if len(indices) > 1 and indices[1] else 0))
            faces[group].append(face)
    return np.array(pos, dtype=np.float64), np.array(tex, dtype=np.float32), faces


def proxy(base, path, weights):
    """Apply MakeHuman's barycentric binding in source coordinates."""
    pos, tex, groups = read_obj(path.with_suffix('.obj'))
    scale = np.ones(3)
    fitted, wts, hidden = [], [], set()
    mode = None
    for line in path.with_suffix('.mhclo').read_text(encoding='utf-8-sig', errors='replace').splitlines():
        words = line.split()
        if not words or words[0].startswith('#'):
            continue
        if words[0] in ('x_scale', 'y_scale', 'z_scale'):
            i = 'xyz'.index(words[0][0])
            scale[i] = abs(base[int(words[1]), i] - base[int(words[2]), i]) / float(words[3])
        elif words[0] in ('verts', 'delete_verts'):
            mode = words[0]
        elif words[0].lstrip('-').isdigit():
            if mode == 'verts':
                if len(words) == 1:
                    index = [int(words[0])]
                    bias = [1.0]
                    offset = np.zeros(3)
                else:
                    assert len(words) == 9, (path, words)
                    index = [int(x) for x in words[:3]]
                    bias = [float(x) for x in words[3:6]]
                    offset = scale * [float(x) for x in words[6:9]]
                fitted.append(np.array(bias) @ base[index] + offset)
                wts.append(np.maximum(0, np.array(bias) @ weights[index]))
            elif mode == 'delete_verts':
                i = 0
                while i < len(words):
                    start = int(words[i])
                    if i + 2 < len(words) and words[i + 1] == '-':
                        hidden.update(range(start, int(words[i + 2]) + 1))
                        i += 3
                    else:
                        hidden.add(start)
                        i += 1
    assert len(fitted) == len(pos), (path, len(fitted), len(pos))
    return np.array(fitted), tex, [f for group in groups.values() for f in group], np.array(wts), hidden


def texture_path(material, key='diffuseTexture'):
    for line in material.read_text(encoding='utf-8-sig', errors='replace').splitlines():
        fields = line.strip().split(maxsplit=1)
        if len(fields) == 2 and fields[0] == key:
            return material.parent / fields[1]
    return None


class Glb:
    def __init__(self):
        self.data = bytearray()
        self.doc = {
            'asset': {'version': '2.0', 'generator': 'Vibe Tribe / MakeHuman residents',
                      'copyright': 'MakeHuman Community assets, CC0. Adapted for Vibe Tribe.'},
            'scene': 0, 'scenes': [], 'nodes': [], 'meshes': [], 'skins': [], 'bufferViews': [],
            'accessors': [], 'materials': [], 'images': [], 'textures': [],
        }

    def add(self, key, value):
        self.doc[key].append(value)
        return len(self.doc[key]) - 1

    def view(self, data, target=None):
        self.data.extend(b'\0' * (-len(self.data) % 4))
        view = {'buffer': 0, 'byteOffset': len(self.data), 'byteLength': len(data)}
        if target:
            view['target'] = target
        self.data.extend(data)
        return self.add('bufferViews', view)

    def values(self, data, kind, dtype, target=None, bounds=False):
        values = np.ascontiguousarray(data, dtype=dtype)
        component = {'<f4': 5126, '<u2': 5123, '<u4': 5125, '<u1': 5121}[dtype]
        result = {'bufferView': self.view(values.tobytes(), target),
                  'componentType': component, 'count': len(values), 'type': kind}
        if bounds:
            result['min'], result['max'] = values.min(0).tolist(), values.max(0).tolist()
        return self.add('accessors', result)

    def texture(self, path, size, alpha=False, strength=1.0):
        with Image.open(path) as src:
            image = src.convert('RGBA' if alpha else 'RGB')
            image.thumbnail((size, size), Image.Resampling.LANCZOS)
            if strength != 1:
                mask = image.getchannel('A') if alpha else None
                image = ImageEnhance.Color(image.convert('RGB')).enhance(strength)
                if mask is not None:
                    image.putalpha(mask)
            buf = BytesIO()
            if alpha:
                image.save(buf, format='PNG', optimize=True)
            else:
                image.save(buf, format='JPEG', quality=88, optimize=True)
        view = self.view(buf.getvalue())
        img = self.add('images', {'bufferView': view, 'mimeType': 'image/png' if alpha else 'image/jpeg'})
        return self.add('textures', {'source': img})

    def material(self, name, path, size, roughness, *, alpha=False, tint=1, normal=None):
        v = {
            'name': name,
            'pbrMetallicRoughness': {
                'baseColorTexture': {'index': self.texture(path, size, alpha, tint)},
                'metallicFactor': 0, 'roughnessFactor': roughness,
            },
        }
        if alpha:
            v.update({'alphaMode': 'MASK', 'alphaCutoff': 0.36, 'doubleSided': True})
        if normal and normal.exists():
            v['normalTexture'] = {'index': self.texture(normal, 512), 'scale': 0.58}
        return self.add('materials', v)

    def primitive(self, positions, uv, faces, weights, material):
        triangles = np.array([[face[0], face[i], face[i + 1]]
                              for face in faces for i in range(1, len(face)-1)])
        corners = triangles[:, :, 0]
        tri_pos = positions[corners]
        n = np.cross(tri_pos[:, 1] - tri_pos[:, 0], tri_pos[:, 2] - tri_pos[:, 0])
        normals = np.zeros_like(positions)
        for i in range(3):
            np.add.at(normals, corners[:, i], n)
        normals /= np.maximum(np.linalg.norm(normals, axis=1), 1e-10)[:, None]
        pairs, indices = np.unique(triangles.reshape(-1, 2), axis=0, return_inverse=True)
        v, t = pairs.T
        w = weights[v].copy()
        w[w.sum(1) <= 1e-8, 0] = 1
        joints = np.argsort(-w, axis=1)[:, :4]
        skin = np.take_along_axis(w, joints, axis=1)
        skin /= skin.sum(1)[:, None]
        attrs = {
            'POSITION': self.values(positions[v], 'VEC3', '<f4', 34962, bounds=True),
            'NORMAL': self.values(normals[v], 'VEC3', '<f4', 34962),
            'TEXCOORD_0': self.values(uv[t], 'VEC2', '<f4', 34962),
            'JOINTS_0': self.values(joints, 'VEC4', '<u1', 34962),
            'WEIGHTS_0': self.values(skin, 'VEC4', '<f4', 34962),
        }
        return {'attributes': attrs, 'indices': self.values(indices, 'SCALAR', '<u2' if len(v) < 65536 else '<u4', 34963),
                'material': material}

    def save(self, path):
        self.data.extend(b'\0' * (-len(self.data) % 4))
        self.doc['buffers'] = [{'byteLength': len(self.data)}]
        meta = json.dumps(self.doc, ensure_ascii=True, separators=(',', ':')).encode()
        meta += b' ' * (-len(meta) % 4)
        header = struct.pack('<4sII', b'glTF', 2, 28 + len(meta) + len(self.data))
        path.write_bytes(header + struct.pack('<I4s', len(meta), b'JSON') + meta +
                         struct.pack('<I4s', len(self.data), b'BIN\0') + self.data)


def export_resident(source, destination, name, look, source_geometry, rig, original_weights):
    ancestry, outfit_id, hair_id, shoes_id, eyes_id, target_height = look
    body, uv, groups = source_geometry
    body = body.copy()
    race, gender = ancestry.split('-')
    with (source / (ancestry + '-young.target')).open(encoding='utf-8-sig') as f:
        for line in f:
            p = line.split()
            if p and p[0].isdigit():
                body[int(p[0])] += [float(v) for v in p[1:4]]

    def asset(folder, item, file_id=None):
        return source / folder / item / (file_id or item)

    outfit = asset('clothes', outfit_id)
    shoes = asset('clothes', shoes_id)
    hair = asset('hair', hair_id)
    eyes = asset('eyes', 'low-poly')
    skin_id = f'young_{race}_{gender}'
    skin_path = asset('skins', skin_id).with_suffix('.mhmat')
    eye_path = asset('eyes', 'materials', eyes_id).with_suffix('.mhmat')
    parts = [proxy(body, p, original_weights) for p in (outfit, shoes, hair, eyes)]
    hidden = set.union(*(p[4] for p in parts[:2]))
    skin_faces = [face for face in groups['body'] if not all(i in hidden for i, _ in face)]
    sole = min(float(parts[1][0][:, 1].min()), float(parts[0][0][:, 1].min()))
    head_top = max(float(parts[2][0][:, 1].max()), float(body[[v for f in skin_faces for v, t in f], 1].max()))
    scale = target_height / (head_top - sole)

    def transform(v):
        return (v - [0, sole, 0]) * [-scale, scale, -scale]  # turn to face -Z in the game

    glb = Glb()
    bones = list(rig)
    cube = {key: list({v for f in faces for v, _ in f}) for key, faces in groups.items() if key.startswith('joint-')}
    pivots = []
    for bone, definition in rig.items():
        head = definition['head']
        if bone == 'Root':
            pivots.append(np.zeros(3))
            continue
        ids = cube.get(head.get('cube_name'), head.get('vertex_indices'))
        if ids:
            center = body[ids].mean(0)
        else:
            x, y, z = head['default_position']
            center = np.array([x, z, -y]) * 10
        pivots.append(transform(center))
    pivots = np.array(pivots)
    matrices = np.tile(np.eye(4), (len(bones), 1, 1))
    matrices[:, 3, :3] = -pivots
    for i, bone in enumerate(bones):
        parent_name = rig[bone]['parent']
        origin = pivots[bones.index(parent_name)] if parent_name else np.zeros(3)
        node = {'name': bone, 'translation': (pivots[i] - origin).round(8).tolist()}
        children = [j for j, child in enumerate(bones) if rig[child]['parent'] == bone]
        if children:
            node['children'] = children
        glb.add('nodes', node)
    skin = glb.add('skins', {'inverseBindMatrices': glb.values(matrices.reshape(-1, 16), 'MAT4', '<f4'),
                              'joints': list(range(len(bones))), 'skeleton': 0})
    prims = [glb.primitive(transform(body), uv, skin_faces, original_weights,
                           glb.material('skin', texture_path(skin_path), 1024, 0.82, tint=0.91))]
    for i, (p, opts) in enumerate(zip(parts, [
        ('outfit', outfit.with_suffix('.mhmat'), 1024, 0.85, False),
        ('shoes', shoes.with_suffix('.mhmat'), 512, 0.78, False),
        ('hair', hair.with_suffix('.mhmat'), 512, 0.76, True),
        ('eyes', eye_path, 256, 0.38, False),
    ])):
        mat_name, file, resolution, roughness, masked = opts
        v, vt, faces, weights, _ = p
        if i in (2, 3):
            weights[:] = 0
            weights[:, bones.index('head')] = 1
        mat = glb.material(mat_name, texture_path(file), resolution, roughness, alpha=masked,
                           tint=0.76 if i == 0 else 1, normal=texture_path(file, 'normalmapTexture') if i == 0 else None)
        prims.append(glb.primitive(transform(v), vt, faces, weights, mat))
    mesh = glb.add('meshes', {'name': name, 'primitives': prims})
    main = glb.add('nodes', {'name': 'Resident', 'skin': skin, 'mesh': mesh})
    glb.add('scenes', {'nodes': [main, 0]})
    path = destination / (name + '.glb')
    glb.save(path)
    triangles = sum(glb.doc['accessors'][p['indices']]['count'] // 3 for p in prims)
    print(name, triangles, 'triangles,', path.stat().st_size, 'bytes', flush=True)


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--source', type=Path, required=True)
    args.add_argument('--output', type=Path, default=Path('public/coastal/people'))
    args.add_argument('--resident', choices=RESIDENTS, action='append')
    cfg = args.parse_args()
    rig = json.loads((cfg.source / 'rig.json').read_text(encoding='utf-8-sig'))
    original = json.loads((cfg.source / 'weights.json').read_text(encoding='utf-8-sig'))['weights']
    geo = read_obj(cfg.source / 'base.obj')
    w = np.zeros((len(geo[0]), len(rig)))
    for j, bone in enumerate(rig):
        records = original.get(bone, [])
        for vi, strength in records:
            w[vi, j] = strength
    cfg.output.mkdir(parents=True, exist_ok=True)
    for k in cfg.resident or RESIDENTS:
        export_resident(cfg.source, cfg.output, k, RESIDENTS[k], geo, rig, w)


if __name__ == '__main__':
    main()
