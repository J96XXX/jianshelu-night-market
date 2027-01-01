"""Quadric endpoint collapses. Every retained vertex keeps its source skin and UV."""
import numpy as np


def edges(faces):
    pairs = np.column_stack((faces.ravel(), np.roll(faces, 1, axis=1).ravel()))
    return np.unique(np.sort(pairs, axis=1), axis=0, return_counts=True)


def simplify(points, faces, parts, tiles, weights, target):
    n = len(points)
    # Keep open edges, every UV/material split, and the high-influence facial rig.
    pairs, counts = edges(faces)
    fixed = (weights > 0).sum(1) > 4
    fixed[pairs[counts != 2]] = True
    for field in (tiles.ravel(), np.repeat(parts, 3)):
        first = np.zeros(n, int)
        first[faces.ravel()] = field
        fixed[faces.ravel()[first[faces.ravel()] != field]] = True
    fixed[faces[np.isin(parts, [3, 5])]] = True
    fixed[points[:, 2] < 1] = True
    fixed[(points[:, 2] > 176) & (points[:, 2] < 188) &
          (points[:, 1] < -5.4) & (abs(points[:, 0]) < 6)] = True
    uv_for = np.zeros(n, int)
    uv_for[faces] = tiles
    a,b,c = points[faces].transpose(1, 0, 2)
    normal = np.cross(b-a, c-a)
    normal /= np.maximum(1.e-10, np.linalg.norm(normal, axis=1, keepdims=True))
    plane = np.column_stack((normal, -(normal*a).sum(1)))
    Q = np.zeros((n, 4, 4))
    for corner in faces.T:
        np.add.at(Q, corner, plane[:, :, None]*plane[:, None, :])
    while len(faces) > target:
        pairs, counts = edges(faces)
        u,v = pairs[(counts == 2) & ~fixed[pairs].any(axis=1)].T
        if not len(u):
            break
        # In centimetres. Large skin changes cost more than small changes in shape.
        jump = abs(weights[u]-weights[v]).sum(1)
        def cost(i,j):
            h = np.column_stack((points[j], np.ones(len(j))))
            return np.einsum('ni,nij,nj->n', h, Q[i], h)
        uv, vu = cost(u,v), cost(v,u)
        err = np.minimum(uv,vu) + .014*((points[u]-points[v])**2).sum(1) + .8*jump**2
        order = np.argsort(err, kind='stable')
        adjacent = [set() for _ in points]
        star = [[] for _ in points]
        for i,face in enumerate(faces.tolist()):
            for k in face:
                adjacent[k].update(face)
                star[k].append(i)
        consumed = set()
        collapsed = 0
        keep = np.arange(n)
        for k in order:
            if err[k] > 1.45:
                break
            i,j = (u[k],v[k]) if uv[k] <= vu[k] else (v[k],u[k])
            if i in consumed or j in consumed or jump[k] > .48:
                continue
            if len(adjacent[i] & adjacent[j]) != 4:
                continue
            # A surviving triangle must retain winding and useful area.
            ring = faces[star[i]]
            ring = ring[~(ring == j).any(axis=1)]
            def normals(tris):
                x,y,z = points[tris].transpose(1,0,2)
                return np.cross(y-x,z-x)
            before, after = normals(ring), normals(np.where(ring == i,j,ring))
            limits = np.linalg.norm(before,axis=1)*np.linalg.norm(after,axis=1)
            if np.any((before*after).sum(1) <= .52*limits):
                continue
            Q[j] += Q[i]
            keep[i] = j
            consumed.update(adjacent[i] | adjacent[j])
            collapsed += 1
            if len(faces)-2*collapsed <= target:
                break
        if not consumed:
            break
        moved = keep[faces]
        tiles = np.where(moved == faces, tiles, uv_for[moved])
        live = np.all(moved != np.roll(moved,1,axis=1), axis=1)
        faces, parts, tiles = moved[live], parts[live], tiles[live]
    return faces, parts, tiles
