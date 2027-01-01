"""Measured structures (Protein Data Bank, files.rcsb.org/download/<id>.pdb) as small surfaces for the turning models.
`lab` marks what is drawn orange: DNA or RNA in a protein, or what the last column names (chains, or a bound molecule).
python3 molecules.py pdb_dir src/scenes/assets [name ...]"""
import sys, json, base64, numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
d, out = sys.argv[1:3]
AA = set('ALA ARG ASN ASP CYS GLN GLU GLY HIS ILE LEU LYS MET PHE PRO SER THR TRP TYR VAL'.split())
def surface(P,cut=None,lab=None,h=1.05,s=1.5,iso=.115):
    lo=P.min(0)-9; n=np.ceil((P.max(0)+9-lo)/h).astype(int); g=np.zeros(n); np.add.at(g,tuple(np.round((P-lo)/h).astype(int).T),1); g=gaussian_filter(g,s/h)*(1.75/h)**3
    G=np.stack(np.meshgrid(*[lo[a]+np.arange(n[a])*h for a in range(3)],indexing='ij'),-1)
    if cut is not None: g=cut(G,g)
    v,f,nn,_=marching_cubes(g,iso); v0=v; v=v*h+lo; f=f[:,::-1]
    N=np.zeros_like(v); fn=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]); [np.add.at(N,f[:,k],fn) for k in range(3)]; N/=np.linalg.norm(N,axis=1)[:,None]+1e-9
    occ=(g>iso).astype(float); ao=np.ones(len(v))
    for r,w in ((2.5,.5),(6,.95)): ao*=1-w*np.clip(map_coordinates(gaussian_filter(occ,r/h),((v+N*r*1.3-lo)/h).T,order=1)*1.9-.12,0,1)
    L=np.zeros(len(v)) if lab is None else lab(v)
    b=lambda x:base64.b64encode(x.tobytes()).decode()
    assert len(v)<65536
    return dict(n=len(v),pos=b(np.round(v*100).astype('<i2')),idx=b(f.astype('<u2')),ao=b(np.round(ao*255).astype('u1')),lab=b(np.round(L*255).astype('u1')))

KEEP = set('MSE CRO HEM M7G 2MG H2U M2G OMC OMG YYG PSU 5MC 7MG 5MU 1MA'.split())  # HETATM worth drawing; water and salts are not
LIST = '''
pol1 1KLN ABC
taq 1TAQ A
ligase 6DT1 ABCD
bamhi 1BHM ABCD
rnapol 1I6H ABCDEFGHIJKLR
rt 1RTD ABEF
antibody 1IGT ABCD AC
transposase 1MUH ABC
homeodomain 9ANT ACD
trna 1EHZ A -
haemoglobin 1A3N ABCD HEM
phosphatase 1ALK AB
pnk 1LTQ A
eif4e 1EJ1 A M7G
gfp 1EMA A
helicase 2IS1 ACD
argonaute 4W5N AB
gus 3K46 AB
lacz 1DP0 ABCD
luciferase 1LCI A
pabp 1CVJ AM
dicer 2FFL A
dnase 2DNJ ABC
rnase 7RSA A
exonuclease 3SM4 ABCDE
aav 1LP3 A
'''
import glob
for row in LIST.split('\n'):
    if not row: continue
    name, pdb, chains, other = (row.split() + [''])[:4]
    if sys.argv[3:] and name not in sys.argv[3:]: continue
    P, two = [], []
    for l in open(glob.glob(f'{d}/{pdb}.pdb*')[0]):
        res = l[17:20].strip()
        if not (l[:6] == 'ATOM  ' or l[:6] == 'HETATM' and res in KEEP) or l[21] not in chains or l[16] not in ' A' or l[12:16].strip()[0] in 'HD' or l[76:78].strip() == 'H': continue
        P.append([float(l[k:k + 8]) for k in (30, 38, 46)]); two.append(l[21] in other if other == 'AC' else res == other if other else res not in AA | KEEP)
    P, two = np.array(P), np.array(two); P -= P.mean(0); _, _, v = np.linalg.svd(P, full_matrices=False)
    v[2] *= np.sign(np.linalg.det(v)); P = P @ v.T; tree = cKDTree(P)  # longest axis left to right
    big = len(P) > 100_000; h = 4 if big else 2.2 if len(P) > 12_000 else 1.5  # coarser until it is small to load
    while True:
        m = surface(P, lab=lambda q: two[tree.query(q, k=6)[1]].mean(1), h=h, s=max(1.6, h * 0.95))
        if m['n'] < (26_000 if big else 11_000) or name in ('pol1', 'taq'): break
        h *= 1.12
    m['r'] = round(float(np.linalg.norm(P, axis=1).max()), 1); m['tall'] = round(float(np.abs(P[:, 1]).max() / m['r']), 2)
    json.dump(m, open(f'{out}/{name}.json', 'w')); print(name, len(P), 'atoms', two.sum(), 'orange', m['n'], 'points', m['r'], m['tall'], f'h={h:.1f}')
