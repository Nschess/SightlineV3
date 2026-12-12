"""Fit approved joinery and sheet pressings in metres before evaluating their Blender modifiers."""
import math
import numpy as np


def islands(mesh):
    parent = list(range(len(mesh.vertices)))

    def find(i):
        while i != parent[i]:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for edge in mesh.edges:
        a, b = edge.vertices
        parent[find(a)] = find(b)
    groups = {}
    for face in mesh.polygons:
        groups.setdefault(find(face.vertices[0]), []).append(face)
    return groups.values()


def fixed_edges(x, old, new, margin):
    """Keep the cross section at both ends; change only the length of the span."""
    return np.interp(x, [-old/2, -old/2+margin, old/2-margin, old/2],
                     [-new/2, -new/2+margin, new/2-margin, new/2])


def wood_parts(name, pts, size):
    w,d,h = size
    lo,hi = pts.min(axis=0),pts.max(axis=0)
    c=(lo+hi)*.5
    span=hi-lo
    x,y,z=pts.T
    q=pts.copy()
    # Both strap lines, corner posts and centre cleat keep their original section.
    for i,(old,new) in enumerate(((4,w),(1,d))):
        if span[i] < .22:
            if i==0:
                anchors=[-2,-1.92,-1.12,0,1.12,1.92,2]
                fitted=[-w/2,-w/2+.08,-w*.28,0,w*.28,w/2-.08,w/2]
            else:
                anchors=[-.5,-.43,.43,.5]
                fitted=[-d/2,-d/2+.07,d/2-.07,d/2]
            # Only translate narrow pieces; preserve offsets within the hardware.
            j=np.argmin(np.abs(np.asarray(anchors)-c[i]))
            q[:,i]+=fitted[j]-anchors[j]
        else:
            q[:,i]=fixed_edges(pts[:,i],old,new,.115 if i==0 else .08)
    if span[2] < .21:
        q[:,2]+=h-1.2 if c[2]>.75 else 0
    else:
        q[:,2]=np.interp(z,[0,.27,.999,1.2],[0,.27,h-.201,h])
    if name.startswith('02') or (name.startswith('04') and span[1]>.15):
        # Repeat individual source boards instead of stretching the panel as a single box.
        front=name.startswith('02') and span[0]>span[1]
        axis=0 if front else 1
        original_count=18 if front else 5
        old_pitch=.2088888889 if front else (.197 if name.startswith('04') else .169)
        available=(w-.24 if front else d-(.015 if name.startswith('04') else .155))
        count=max(1,round(available/old_pitch))
        source_index=round(c[axis]/old_pitch+(original_count-1)/2)
        gap=old_pitch-span[axis]
        for index in range(count):
            if index%original_count!=source_index:
                continue
            out=q.copy()
            pitch=available/count
            out[:,axis]=(index-(count-1)/2)*pitch+(pts[:,axis]-c[axis])*(pitch-gap)/span[axis]
            yield out
        return
    if name.startswith('03') and span[1]>.80 and span[2]>.70:
        # Keep each diagonal brace's cut width as its run and rise change.
        t=(z-.269)/(.999-.269)
        slope=(.704+d-1)*t
        q[:,1]=y-.704*t+slope-(d-1)/2
    yield q


def metal_parts(name, pts, size):
    w,_,h=size
    if (w,h)==(3,2):
        yield pts
        return
    lo,hi=pts.min(axis=0),pts.max(axis=0)
    c=(lo+hi)/2
    q=pts.copy()
    # Keep the sill, head, hinge and catch heights. Insert length in the free panel fields.
    source_z=[0,.18,.84,1.05,1.59,1.79,1.87,2]
    shift=h-2
    dest_z=[0,.18,.84+shift*.48,1.05+shift*.48,1.59+shift,1.79+shift,1.87+shift, h]
    q[:,2]=np.interp(pts[:,2],source_z,dest_z)
    front_rail = np.allclose(pts[:,1], -1.5) and np.ptp(pts[:,2]) > 0
    if (lo[2]>=1.975 and not front_rail) or hi[2]<=.0001:
        # Continuous lid and sole. Stepped corners keep their original rim width.
        for a in (0,1):
            q[:,a]=fixed_edges(pts[:,a],3,w,.12)
        yield q
        return
    across=0 if abs(c[1])>=abs(c[0]) else 1
    normal=1-across
    # Detect coplanar corner-return strips by their constant face coordinate.
    if np.ptp(pts[:,0])<.00001 and abs(c[0])>1.48: normal,across=0,1
    if np.ptp(pts[:,1])<.00001 and abs(c[1])>1.48: normal,across=1,0
    q[:,normal]+=np.sign(c[normal])*(w-3)/2
    bays=2 if w==6 else 1
    bay=w/bays
    u=pts[:,across]
    if name.startswith('Pressed') and .30<np.ptp(u)<.46:
        # Each seven-flute side becomes five flutes on the narrow bin.
        count=round((bay-.232)/(2.768/7))
        src=round(c[across]/(2.768/7)+3)
        for j in range(count):
            if j%7!=src: continue
            pitch=(bay-.232)/count
            q[:,across]=(j-(count-1)/2)*pitch+(u-c[across])*pitch/(2.768/7)
            for b in range(bays):
                yield q+np.eye(3)[across]*(b-(bays-1)/2)*bay
        return
    # Plate and its aperture move together. Preserve their width and the width of the catches.
    sign=-1 if (normal==1 and c[1]<0) else 1
    anchors=np.array([-1.5,-1.22,-1.12,-.57,-.36,.36,1.22,1.5])
    if bay==2:
        dest=np.array([-1,-.72,-.665,-.115,-.065,.165,.72,1])
    else: dest=anchors
    # Hardware moves as rigid assemblies; centre each hinge on its supporting field.
    if name.startswith('Gate pins') and abs(c[across])<1.05:
        q[:,across]=u+np.sign(c[across])*(bay-3)*.27
    elif name.startswith('Pressed') and np.ptp(u)>1:
        # The drawn shoulders remain the same width. Change each free sheet span.
        mid=(u.min()+u.max())/2
        a=np.ptp(u);b=a*(bay-.232)/2.768
        q[:,across]=mid*(bay-.232)/2.768+fixed_edges(u-mid,a,b,.14)
    elif sign<0:
        q[:,across]=np.interp(u,anchors,dest)
    else:
        q[:,across]=fixed_edges(u,3,bay,.20)
    for b in range(bays):
        yield q+np.eye(3)[across]*(b-(bays-1)/2)*bay
