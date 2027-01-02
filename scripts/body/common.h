#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <cstring>
#include <vector>
#include <string>
#include <map>
#include <set>
#include <queue>
#include <array>
#include <thread>
#include <atomic>
#include <algorithm>
#include <functional>
#include <fstream>
#include <sstream>
#include <iostream>
using namespace std;
struct V3{float x,y,z;};
inline V3 operator+(V3 a,V3 b){return{a.x+b.x,a.y+b.y,a.z+b.z};} inline V3 operator-(V3 a,V3 b){return{a.x-b.x,a.y-b.y,a.z-b.z};} inline V3 operator*(V3 a,float k){return{a.x*k,a.y*k,a.z*k};}
inline float dot(V3 a,V3 b){return a.x*b.x+a.y*b.y+a.z*b.z;} inline V3 cross(V3 a,V3 b){return{a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};} inline float len(V3 a){return sqrtf(dot(a,a));} inline V3 norm(V3 a){float l=len(a);return l>1e-12?a*(1/l):V3{0,0,1};}
struct Mesh{string k,id,name;vector<V3>v;vector<array<int,3>>f;V3 col{.8,.6,.6};};
inline Mesh readObj(const string&p){Mesh m;FILE*F=fopen(p.c_str(),"r");if(!F){return m;}char l[512];while(fgets(l,512,F)){if(l[0]=='v'&&l[1]==' '){V3 a;sscanf(l+2,"%f %f %f",&a.x,&a.y,&a.z);m.v.push_back(a);}else if(l[0]=='f'){vector<int>q;char*sv;char*s=strtok_r(l+1," \r\n",&sv);while(s){q.push_back(atoi(s)-1);s=strtok_r(0," \r\n",&sv);}for(size_t i=2;i<q.size();i++)m.f.push_back({q[0],q[i-1],q[i]});}}fclose(F);return m;}
inline vector<Mesh> loadList(const string&file,function<bool(const string&,const string&)>ok){vector<Mesh>R;ifstream f(file);string l;vector<array<string,3>>L;while(getline(f,l)){stringstream s(l);array<string,3>a;getline(s,a[0],'\t');getline(s,a[1],'\t');getline(s,a[2]);if(ok(a[0],a[2]))L.push_back(a);}R.resize(L.size());atomic<int>n{0};vector<thread>T;for(int t=0;t<6;t++)T.emplace_back([&]{int i;while((i=n++)<(int)L.size()){R[i]=readObj("obj/"+L[i][1]+".obj");R[i].k=L[i][0];R[i].id=L[i][1];R[i].name=L[i][2];}});for(auto&t:T)t.join();return R;}
struct Img{int w,h;vector<float>z;vector<V3>c;Img(int W,int H):w(W),h(H),z(W*H,-1e9),c(W*H,{.09,.11,.17}){}void save(const string&p){int row=(w*3+3)&~3;vector<unsigned char>d(54+row*h,0);auto u4=[&](int o,int v){memcpy(&d[o],&v,4);};d[0]='B';d[1]='M';u4(2,d.size());u4(10,54);u4(14,40);u4(18,w);u4(22,h);d[26]=1;d[28]=24;for(int y=0;y<h;y++)for(int x=0;x<w;x++){V3 q=c[(h-1-y)*w+x];unsigned char*o=&d[54+y*row+x*3];o[0]=255*min(1.f,max(0.f,q.z));o[1]=255*min(1.f,max(0.f,q.y));o[2]=255*min(1.f,max(0.f,q.x));}FILE*f=fopen((p+".bmp").c_str(),"wb");fwrite(d.data(),1,d.size(),f);fclose(f);system(("sips -s format png "+p+".bmp --out "+p+".png >/dev/null && rm "+p+".bmp").c_str());}};
// view from angle a (degrees, 0 front), part of the image x0..x0+w; cx, cz = world point in the middle, s = pixels per mm
inline void draw(Img&I,const vector<V3>&v,const vector<array<int,3>>&f,const vector<V3>&n,const vector<V3>&col,float a,int ox,int ow,float cx,float cz,float s){float S=sinf(a*M_PI/180),C=cosf(a*M_PI/180);V3 R{C,S,0},D{S,-C,0};/*right, towards viewer*/vector<V3>p(v.size());for(size_t i=0;i<v.size();i++)p[i]={ox+ow/2.f+(dot(v[i]-V3{0,-60,0},R)-cx)*s,I.h/2.f-(v[i].z-cz)*s,dot(v[i],D)};V3 L=norm(R*-.45f+D*.7f+V3{0,0,.6f});for(auto&t:f){V3 A=p[t[0]],B=p[t[1]],E=p[t[2]];float d=(B.x-A.x)*(E.y-A.y)-(B.y-A.y)*(E.x-A.x);if(fabsf(d)<1e-9)continue;int x0=max((float)ox,floorf(min({A.x,B.x,E.x}))),x1=min(ox+ow-1.f,ceilf(max({A.x,B.x,E.x}))),y0=max(0.f,floorf(min({A.y,B.y,E.y}))),y1=min(I.h-1.f,ceilf(max({A.y,B.y,E.y})));for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){float w1=((x-A.x)*(E.y-A.y)-(y-A.y)*(E.x-A.x))/d,w2=((B.x-A.x)*(y-A.y)-(B.y-A.y)*(x-A.x))/d,w0=1-w1-w2;if(w0<0||w1<0||w2<0)continue;float z=w0*A.z+w1*B.z+w2*E.z;float&Z=I.z[y*I.w+x];if(z<=Z)continue;Z=z;V3 N=norm(n[t[0]]*w0+n[t[1]]*w1+n[t[2]]*w2);if(dot(N,D)<0)N=N*-1;float l=.28f+.75f*max(0.f,dot(N,L))+.25f*powf(max(0.f,dot(N,norm(L+D))),40);V3 c=col[t[0]]*w0+col[t[1]]*w1+col[t[2]]*w2;I.c[y*I.w+x]=c*l;}}}
inline vector<V3> normals(const vector<V3>&v,const vector<array<int,3>>&f){vector<V3>n(v.size(),{0,0,0});for(auto&t:f){V3 a=cross(v[t[1]]-v[t[0]],v[t[2]]-v[t[0]]);for(int i:t)n[i]=n[i]+a;}for(auto&a:n)a=norm(a);return n;}
