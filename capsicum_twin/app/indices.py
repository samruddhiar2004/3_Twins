import numpy as np

def indices(red,green,blue,nir,rededge,swir,valid):
    """Inputs: co-registered surface reflectances [0,1], explicit common crop/quality mask. No resampling here."""
    bands=[np.asarray(a,dtype=float) for a in (red,green,blue,nir,rededge,swir)]
    if len({a.shape for a in bands}|{np.shape(valid)})!=1:raise ValueError('All grids must match')
    r,g,b,n,re,s=bands; valid=np.asarray(valid,bool)&np.logical_and.reduce([np.isfinite(a)&(a>=0)&(a<=1) for a in bands])
    def div(x,y):return np.divide(x,y,out=np.full(x.shape,np.nan),where=valid&(abs(y)>1e-8))
    return dict(ndvi=div(n-r,n+r),ndre=div(n-re,n+re),ndmi=div(n-s,n+s),evi=div(2.5*(n-r),n+6*r-7.5*b+1),savi=div(1.5*(n-r),n+r+.5),vari=div(g-r,g+r-b))
