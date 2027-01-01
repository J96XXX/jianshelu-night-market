"""Endpoint QEM with UV, topology, skin and bind-pose checks. Units are cm."""
import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components

# The FBX uses hundreds of overlapping translucent cards for each hair layer.
# Select distributed strips, then simplify along each strip without welding different cards.
CARDS = {'Hair':210,'Eyebrows':50,'Eyeleash':36}


def normal(points,faces):
    a,b,c = points[faces].transpose(1,0,2)
    return np.cross(b-a,c-a)


def simplify(name,points,rest,faces,tiles,parts,weights,target):
    n = len(points)
    if name in CARDS:
        a,b,c = faces.T
        graph = csr_matrix((np.ones(len(a)*2),(np.r_[a,b],np.r_[b,c])),shape=(n,n))
        count,component = connected_components(graph,directed=False)
        areas = np.bincount(component[a],weights=np.linalg.norm(normal(points,faces),axis=1))
        # Allocate cards across the whole scalp, favoring wider locks.
        centers = np.array([np.bincount(component,weights=v)/np.bincount(component) for v in points.T]).T
        distance = np.full(count,np.inf)
        selected = []
        for i in range(min(CARDS[name],count)):
            j = np.argmax(areas if not i else distance*np.sqrt(areas))
            selected.append(j)
            distance = np.minimum(distance,((centers-centers[j])**2).sum(1))
        mask = np.isin(component[a],selected)
        faces,tiles,parts = faces[mask],tiles[mask],parts[mask]
    seam = np.zeros(n,bool)
    locked = np.zeros(n,bool)
    for field in (tiles.ravel(),np.repeat(parts,3)):
        first = np.zeros(n,int)
        first[faces.ravel()] = field
        seam[faces.ravel()[first[faces.ravel()] != field]] = True
    # Keep at least one strong sample per cluster and the most complex blend.
    locked[np.argmax(weights,axis=0)] = True
    locked[np.argmax((weights>0).sum(1))] = True
    normal0 = normal(points,faces)
    normal0 /= np.maximum(np.linalg.norm(normal0,axis=1,keepdims=True),1.e-12)
    plane = np.column_stack((normal0,-(normal0*points[faces[:,0]]).sum(1)))
    quadric = np.zeros((n,4,4))
    for corner in faces.T:
        np.add.at(quadric,corner,plane[:,:,None]*plane[:,None,:])
    # Edge sorting and parallel non-adjacent collapses, with a link condition
    # to prevent welding disconnected lips, fingers or garment boundaries.
    home = np.arange(n)
    while len(faces)>target:
        edge = np.sort(np.column_stack((faces.ravel(),np.roll(faces,1,axis=1).ravel())),axis=1)
        key,counts = np.unique(edge[:,0].astype('i8')*n+edge[:,1],return_counts=True)
        u,v = key//n,key%n
        rim = np.zeros(n,bool)
        rim[u[counts==1]] = rim[v[counts==1]] = True
        valid = (counts<=2) & ~(locked[u]&locked[v]) & ((counts==1)|~(rim[u]&rim[v]))
        u,v,counts = u[valid],v[valid],counts[valid]
        def cost(i,j):
            h = np.column_stack((points[j],np.ones(len(i))))
            q = np.einsum('ni,nij,nj->n',h,quadric[i],h)
            return np.where(locked[i]|(rim[i]&~rim[j])|(seam[i]&~seam[j]),np.inf,q)
        uv_cost,vu_cost = cost(u,v),cost(v,u)
        d = ((points[u]-points[v])**2).sum(1)
        jump = abs(weights[u]-weights[v]).sum(1)
        penalty = .02 if name in CARDS else .42
        error = np.minimum(uv_cost,vu_cost)+(.012+.08*(counts==1))*d+penalty*jump**2
        if name=='Body3':
            x,h,z = points[u].T
            error *= 1+12*((h>163)&(h<176)&(abs(x)<6)&(z>11))
        error += .025*d*(seam[u]|seam[v])
        order = np.argsort(error,kind='stable')
        adjacent, star = {},{}
        for k,(a,b,c) in enumerate(faces.tolist()):
            for i,j,l in ((a,b,c),(b,c,a),(c,a,b)):
                adjacent.setdefault(i,set()).update((j,l))
                star.setdefault(i,[]).append(k)
        consumed = set()
        moves = []
        # A seam may slide only *along* a split. Use the destination UV
        # belonging to each incident chart, never the other side of the cut.
        out_tiles = tiles.copy()
        for k in order:
            if not np.isfinite(error[k]):
                break
            i,j = (u[k],v[k]) if uv_cost[k]<=vu_cost[k] else (v[k],u[k])
            if i in consumed or j in consumed or jump[k]>1.45:
                continue
            if len(adjacent[i]&adjacent[j])!=counts[k] or len(star[i])<=counts[k]:
                continue
            # The link of a tetrahedron has an extra edge even though
            # its common-neighbor count is two. Never create duplicate faces.
            if counts[k]==2:
                a,b = adjacent[i]&adjacent[j]
                if b in adjacent[a] and all(any(a in faces[f] and b in faces[f]
                                                  for f in star[q]) for q in [i,j]):
                    continue
            ring = star[i]
            if seam[i] or seam[j]:
                pairs = {}
                for f in ring:
                    if j in faces[f]:
                        a,b = tiles[f,faces[f]==i][0],tiles[f,faces[f]==j][0]
                        pairs[a] = b
                if len(set(pairs.values()))!=len(pairs):
                    continue
                if any(tiles[f,faces[f]==i][0] not in pairs for f in ring):
                    continue
                for f in ring:
                    pos = faces[f]==i
                    out_tiles[f,pos] = pairs[tiles[f,pos][0]]
            else:
                for f in ring:
                    out_tiles[f,faces[f]==i] = tiles[star[j][0],faces[star[j][0]]==j][0]
            moves.append((i,j))
            consumed.update(adjacent[i])
            consumed.update(adjacent[j])
            if len(faces)-2*len(moves)<=target:
                break
        if not moves:
            break
        i,j = np.array(moves).T
        keep = home.copy()
        keep[i] = j
        moved = keep[faces]
        live = np.all(moved!=np.roll(moved,1,axis=1),axis=1)
        changed = live & (moved!=faces).any(1)
        # A candidate may be valid on the A-pose but flip during rebinding.
        for p in (points,rest):
            before,after = normal(p,faces[changed]),normal(p,moved[changed])
            limit = np.linalg.norm(before,axis=1)*np.linalg.norm(after,axis=1)
            failed = (before*after).sum(1)<=.3*limit
            if failed.any():
                invalid = faces[changed][failed].ravel()
                locked[invalid[keep[invalid]!=invalid]] = True
                keep[invalid] = invalid
        ok = keep[i]!=i
        quadric[j[ok]] += quadric[i[ok]]
        moved = keep[faces]
        live = np.all(moved!=np.roll(moved,1,axis=1),axis=1)
        tiles = np.where(moved==faces,tiles,out_tiles)[live]
        parts,faces = parts[live],moved[live]
    return faces,tiles,parts
