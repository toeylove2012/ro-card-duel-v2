// one step of local self-example upscaling: L1 (upscaled), L0 (source, blurred the same way), H0 = source - L0. All float32, 3 channels interleaved.
#include <math.h>
#include <string.h>
#include <stdlib.h>
void step(const float*L1,int w1,int h1,const float*L0,const float*H0,int w0,int h0,int R,int P,float*out){
  float*W=calloc((size_t)w1*h1,4); memset(out,0,(size_t)w1*h1*12); const double sx=(double)w0/w1,sy=(double)h0/h1; const int n=2*P+1; float g[15]; for(int i=0;i<n;i++)g[i]=expf(-(i-P)*(i-P)/(2.f*P*P*.45f));
  #pragma omp parallel for schedule(dynamic,8)
  for(int yb=0;yb<h1;yb++){ // gather form: every pixel takes the best patch centred on it, then neighbours vote through a second pass
    for(int x=0;x<w1;x++){ int qx=(int)lround((x+.5)*sx-.5),qy=(int)lround((yb+.5)*sy-.5),bx=qx,by=qy; float best=1e30f;
      for(int dy=-R;dy<=R;dy++)for(int dx=-R;dx<=R;dx++){ int cx=qx+dx,cy=qy+dy; if(cx<P||cy<P||cx>=w0-P||cy>=h0-P)continue; float d=.0008f*(dx*dx+dy*dy);
        for(int j=-P;j<=P&&d<best;j++){int yy=yb+j;yy=yy<0?0:yy>=h1?h1-1:yy;for(int i=-P;i<=P;i++){int xx=x+i;xx=xx<0?0:xx>=w1?w1-1:xx;const float*a=L1+3*((size_t)yy*w1+xx),*b=L0+3*((size_t)(cy+j)*w0+cx+i);float e0=a[0]-b[0],e1=a[1]-b[1],e2=a[2]-b[2];d+=(e0*e0*.3f+e1*e1+e2*e2*.7f)*g[i+P]*g[j+P];}}
        if(d<best){best=d;bx=cx;by=cy;} }
      ((int*)W)[(size_t)yb*w1+x]=by*w0+bx; } }
  #pragma omp parallel for
  for(int y=0;y<h1;y++)for(int x=0;x<w1;x++){ float s[3]={0,0,0},t=0; for(int j=-P;j<=P;j++)for(int i=-P;i<=P;i++){int yy=y+j,xx=x+i;if(yy<0||xx<0||yy>=h1||xx>=w1)continue;int m=((int*)W)[(size_t)yy*w1+xx],my=m/w0-j,mx=m%w0-i;if(mx<0||my<0||mx>=w0||my>=h0)continue;float k=g[i+P]*g[j+P];k*=k;const float*h=H0+3*((size_t)my*w0+mx);s[0]+=k*h[0];s[1]+=k*h[1];s[2]+=k*h[2];t+=k;}
    float*o=out+3*((size_t)y*w1+x);const float*l=L1+3*((size_t)y*w1+x);for(int c=0;c<3;c++)o[c]=l[c]+(t>0?s[c]/t:0);}
  free(W);
}
