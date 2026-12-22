"""Texture sharpness of each chart, median/10th percentile pixels per metre at 2048: python uvs.py SCRATCH/game"""
import sys,numpy as np
g=sys.argv[1]; u=np.load(g+'/uv.npz'); L=np.load(g+'/labels.npz'); uv=u['uv']; lab=L['lab']; d=np.load(g+'/low.npz'); V,F=d['V'],d['F']
T=V[F]; A=np.linalg.norm(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]),axis=1)/2
for l in np.unique(lab):
    k=lab==l; q=uv[k]; e=q[:,1]-q[:,0]; f=q[:,2]-q[:,0]; r=np.sqrt(np.abs(e[:,0]*f[:,1]-e[:,1]*f[:,0])/2/A[k])*2048
    print(f'{l//2}/{l%2}:{int(np.median(r))}/{int(np.percentile(r,10))}',end='  ')
print()
