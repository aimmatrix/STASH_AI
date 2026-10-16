/* GENERATED from stash-pet/scene.js (936f8dd19920d10d). Do not edit. */
"use strict";(()=>{var Sh="160",Ps={LEFT:0,MIDDLE:1,RIGHT:2,ROTATE:0,DOLLY:1,PAN:2},Is={ROTATE:0,PAN:1,DOLLY_PAN:2,DOLLY_ROTATE:3},e0=0,Pu=1,t0=2;var ud=1,Th=2,Ai=3,di=0,Xt=1,mt=2;var ui=0,Zi=1,Ci=2,Iu=3,Lu=4,n0=5,gs=100,i0=101,s0=102,Du=103,Uu=104,r0=200,o0=201,a0=202,l0=203,Uc=204,Nc=205,c0=206,h0=207,u0=208,f0=209,d0=210,p0=211,m0=212,g0=213,y0=214,_0=0,v0=1,x0=2,Sa=3,M0=4,b0=5,E0=6,S0=7,fd=0,T0=1,w0=2,Ji=0,wh=1,Ah=2,Rh=3,xo=4,A0=5,Ch=6;var dd=300,ur=301,fr=302,Oc=303,Fc=304,il=306,so=1e3,ti=1001,zc=1002,vn=1003,Nu=1004;var jl=1005;var kn=1006,R0=1007;var ro=1008;var Ki=1009,C0=1010,P0=1011,Ph=1012,pd=1013,Xi=1014,qi=1015,Dn=1016,md=1017,gd=1018,vs=1020,I0=1021,ni=1023,L0=1024,D0=1025,xs=1026,dr=1027,U0=1028,yd=1029,N0=1030,_d=1031,vd=1033,Ql=33776,ec=33777,tc=33778,nc=33779,Ou=35840,Fu=35841,zu=35842,Bu=35843,xd=36196,ku=37492,Hu=37496,Vu=37808,Gu=37809,Wu=37810,Xu=37811,qu=37812,Yu=37813,Zu=37814,Ju=37815,Ku=37816,$u=37817,ju=37818,Qu=37819,ef=37820,tf=37821,ic=36492,nf=36494,sf=36495,O0=36283,rf=36284,of=36285,af=36286;var Ta=2300,wa=2301,sc=2302,lf=2400,cf=2401,hf=2402;var Md=3e3,Ms=3001,F0=3200,z0=3201,bd=0,B0=1,bn="",zt="srgb",Pi="srgb-linear",Ih="display-p3",sl="display-p3-linear",Aa="linear",Et="srgb",Ra="rec709",Ca="p3";var ks=7680;var uf=519,k0=512,H0=513,V0=514,Ed=515,G0=516,W0=517,X0=518,q0=519,Bc=35044;var ff="300 es",kc=1035,Ri=2e3,Pa=2001,pi=class{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});let i=this._listeners;i[e]===void 0&&(i[e]=[]),i[e].indexOf(t)===-1&&i[e].push(t)}hasEventListener(e,t){if(this._listeners===void 0)return!1;let i=this._listeners;return i[e]!==void 0&&i[e].indexOf(t)!==-1}removeEventListener(e,t){if(this._listeners===void 0)return;let s=this._listeners[e];if(s!==void 0){let r=s.indexOf(t);r!==-1&&s.splice(r,1)}}dispatchEvent(e){if(this._listeners===void 0)return;let i=this._listeners[e.type];if(i!==void 0){e.target=this;let s=i.slice(0);for(let r=0,o=s.length;r<o;r++)s[r].call(this,e);e.target=null}}},ln=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"],df=1234567,jr=Math.PI/180,oo=180/Math.PI;function fi(){let n=Math.random()*4294967295|0,e=Math.random()*4294967295|0,t=Math.random()*4294967295|0,i=Math.random()*4294967295|0;return(ln[n&255]+ln[n>>8&255]+ln[n>>16&255]+ln[n>>24&255]+"-"+ln[e&255]+ln[e>>8&255]+"-"+ln[e>>16&15|64]+ln[e>>24&255]+"-"+ln[t&63|128]+ln[t>>8&255]+"-"+ln[t>>16&255]+ln[t>>24&255]+ln[i&255]+ln[i>>8&255]+ln[i>>16&255]+ln[i>>24&255]).toLowerCase()}function Vt(n,e,t){return Math.max(e,Math.min(t,n))}function Lh(n,e){return(n%e+e)%e}function Y0(n,e,t,i,s){return i+(n-e)*(s-i)/(t-e)}function Z0(n,e,t){return n!==e?(t-n)/(e-n):0}function Qr(n,e,t){return(1-t)*n+t*e}function J0(n,e,t,i){return Qr(n,e,1-Math.exp(-t*i))}function K0(n,e=1){return e-Math.abs(Lh(n,e*2)-e)}function $0(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*(3-2*n))}function j0(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*n*(n*(n*6-15)+10))}function Q0(n,e){return n+Math.floor(Math.random()*(e-n+1))}function em(n,e){return n+Math.random()*(e-n)}function tm(n){return n*(.5-Math.random())}function nm(n){n!==void 0&&(df=n);let e=df+=1831565813;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}function im(n){return n*jr}function sm(n){return n*oo}function Hc(n){return(n&n-1)===0&&n!==0}function rm(n){return Math.pow(2,Math.ceil(Math.log(n)/Math.LN2))}function Ia(n){return Math.pow(2,Math.floor(Math.log(n)/Math.LN2))}function om(n,e,t,i,s){let r=Math.cos,o=Math.sin,a=r(t/2),l=o(t/2),c=r((e+i)/2),h=o((e+i)/2),f=r((e-i)/2),u=o((e-i)/2),d=r((i-e)/2),g=o((i-e)/2);switch(s){case"XYX":n.set(a*h,l*f,l*u,a*c);break;case"YZY":n.set(l*u,a*h,l*f,a*c);break;case"ZXZ":n.set(l*f,l*u,a*h,a*c);break;case"XZX":n.set(a*h,l*g,l*d,a*c);break;case"YXY":n.set(l*d,a*h,l*g,a*c);break;case"ZYZ":n.set(l*g,l*d,a*h,a*c);break;default:console.warn("THREE.MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: "+s)}}function hi(n,e){switch(e.constructor){case Float32Array:return n;case Uint32Array:return n/4294967295;case Uint16Array:return n/65535;case Uint8Array:return n/255;case Int32Array:return Math.max(n/2147483647,-1);case Int16Array:return Math.max(n/32767,-1);case Int8Array:return Math.max(n/127,-1);default:throw new Error("Invalid component type.")}}function xt(n,e){switch(e.constructor){case Float32Array:return n;case Uint32Array:return Math.round(n*4294967295);case Uint16Array:return Math.round(n*65535);case Uint8Array:return Math.round(n*255);case Int32Array:return Math.round(n*2147483647);case Int16Array:return Math.round(n*32767);case Int8Array:return Math.round(n*127);default:throw new Error("Invalid component type.")}}var rl={DEG2RAD:jr,RAD2DEG:oo,generateUUID:fi,clamp:Vt,euclideanModulo:Lh,mapLinear:Y0,inverseLerp:Z0,lerp:Qr,damp:J0,pingpong:K0,smoothstep:$0,smootherstep:j0,randInt:Q0,randFloat:em,randFloatSpread:tm,seededRandom:nm,degToRad:im,radToDeg:sm,isPowerOfTwo:Hc,ceilPowerOfTwo:rm,floorPowerOfTwo:Ia,setQuaternionFromProperEuler:om,normalize:xt,denormalize:hi},K=class n{constructor(e=0,t=0){n.prototype.isVector2=!0,this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){let t=this.x,i=this.y,s=e.elements;return this.x=s[0]*t+s[3]*i+s[6],this.y=s[1]*t+s[4]*i+s[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(Vt(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y;return t*t+i*i}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){let i=Math.cos(t),s=Math.sin(t),r=this.x-e.x,o=this.y-e.y;return this.x=r*i-o*s+e.x,this.y=r*s+o*i+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}},ct=class n{constructor(e,t,i,s,r,o,a,l,c){n.prototype.isMatrix3=!0,this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,a,l,c)}set(e,t,i,s,r,o,a,l,c){let h=this.elements;return h[0]=e,h[1]=s,h[2]=a,h[3]=t,h[4]=r,h[5]=l,h[6]=i,h[7]=o,h[8]=c,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],this}extractBasis(e,t,i){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),i.setFromMatrix3Column(this,2),this}setFromMatrix4(e){let t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],a=i[3],l=i[6],c=i[1],h=i[4],f=i[7],u=i[2],d=i[5],g=i[8],y=s[0],m=s[3],p=s[6],b=s[1],_=s[4],M=s[7],C=s[2],w=s[5],T=s[8];return r[0]=o*y+a*b+l*C,r[3]=o*m+a*_+l*w,r[6]=o*p+a*M+l*T,r[1]=c*y+h*b+f*C,r[4]=c*m+h*_+f*w,r[7]=c*p+h*M+f*T,r[2]=u*y+d*b+g*C,r[5]=u*m+d*_+g*w,r[8]=u*p+d*M+g*T,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8];return t*o*h-t*a*c-i*r*h+i*a*l+s*r*c-s*o*l}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8],f=h*o-a*c,u=a*l-h*r,d=c*r-o*l,g=t*f+i*u+s*d;if(g===0)return this.set(0,0,0,0,0,0,0,0,0);let y=1/g;return e[0]=f*y,e[1]=(s*c-h*i)*y,e[2]=(a*i-s*o)*y,e[3]=u*y,e[4]=(h*t-s*l)*y,e[5]=(s*r-a*t)*y,e[6]=d*y,e[7]=(i*l-c*t)*y,e[8]=(o*t-i*r)*y,this}transpose(){let e,t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){let t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,i,s,r,o,a){let l=Math.cos(r),c=Math.sin(r);return this.set(i*l,i*c,-i*(l*o+c*a)+o+e,-s*c,s*l,-s*(-c*o+l*a)+a+t,0,0,1),this}scale(e,t){return this.premultiply(rc.makeScale(e,t)),this}rotate(e){return this.premultiply(rc.makeRotation(-e)),this}translate(e,t){return this.premultiply(rc.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,i,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<9;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<9;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e}clone(){return new this.constructor().fromArray(this.elements)}},rc=new ct;function Sd(n){for(let e=n.length-1;e>=0;--e)if(n[e]>=65535)return!0;return!1}function La(n){return document.createElementNS("http://www.w3.org/1999/xhtml",n)}function am(){let n=La("canvas");return n.style.display="block",n}var pf={};function eo(n){n in pf||(pf[n]=!0,console.warn(n))}var mf=new ct().set(.8224621,.177538,0,.0331941,.9668058,0,.0170827,.0723974,.9105199),gf=new ct().set(1.2249401,-.2249404,0,-.0420569,1.0420571,0,-.0196376,-.0786361,1.0982735),Zo={[Pi]:{transfer:Aa,primaries:Ra,toReference:n=>n,fromReference:n=>n},[zt]:{transfer:Et,primaries:Ra,toReference:n=>n.convertSRGBToLinear(),fromReference:n=>n.convertLinearToSRGB()},[sl]:{transfer:Aa,primaries:Ca,toReference:n=>n.applyMatrix3(gf),fromReference:n=>n.applyMatrix3(mf)},[Ih]:{transfer:Et,primaries:Ca,toReference:n=>n.convertSRGBToLinear().applyMatrix3(gf),fromReference:n=>n.applyMatrix3(mf).convertLinearToSRGB()}},lm=new Set([Pi,sl]),gt={enabled:!0,_workingColorSpace:Pi,get workingColorSpace(){return this._workingColorSpace},set workingColorSpace(n){if(!lm.has(n))throw new Error(`Unsupported working color space, "${n}".`);this._workingColorSpace=n},convert:function(n,e,t){if(this.enabled===!1||e===t||!e||!t)return n;let i=Zo[e].toReference,s=Zo[t].fromReference;return s(i(n))},fromWorkingColorSpace:function(n,e){return this.convert(n,this._workingColorSpace,e)},toWorkingColorSpace:function(n,e){return this.convert(n,e,this._workingColorSpace)},getPrimaries:function(n){return Zo[n].primaries},getTransfer:function(n){return n===bn?Aa:Zo[n].transfer}};function cr(n){return n<.04045?n*.0773993808:Math.pow(n*.9478672986+.0521327014,2.4)}function oc(n){return n<.0031308?n*12.92:1.055*Math.pow(n,.41666)-.055}var Hs,Da=class{static getDataURL(e){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>"u")return e.src;let t;if(e instanceof HTMLCanvasElement)t=e;else{Hs===void 0&&(Hs=La("canvas")),Hs.width=e.width,Hs.height=e.height;let i=Hs.getContext("2d");e instanceof ImageData?i.putImageData(e,0,0):i.drawImage(e,0,0,e.width,e.height),t=Hs}return t.width>2048||t.height>2048?(console.warn("THREE.ImageUtils.getDataURL: Image converted to jpg for performance reasons",e),t.toDataURL("image/jpeg",.6)):t.toDataURL("image/png")}static sRGBToLinear(e){if(typeof HTMLImageElement<"u"&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&e instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&e instanceof ImageBitmap){let t=La("canvas");t.width=e.width,t.height=e.height;let i=t.getContext("2d");i.drawImage(e,0,0,e.width,e.height);let s=i.getImageData(0,0,e.width,e.height),r=s.data;for(let o=0;o<r.length;o++)r[o]=cr(r[o]/255)*255;return i.putImageData(s,0,0),t}else if(e.data){let t=e.data.slice(0);for(let i=0;i<t.length;i++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[i]=Math.floor(cr(t[i]/255)*255):t[i]=cr(t[i]);return{data:t,width:e.width,height:e.height}}else return console.warn("THREE.ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),e}},cm=0,Ua=class{constructor(e=null){this.isSource=!0,Object.defineProperty(this,"id",{value:cm++}),this.uuid=fi(),this.data=e,this.version=0}set needsUpdate(e){e===!0&&this.version++}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];let i={uuid:this.uuid,url:""},s=this.data;if(s!==null){let r;if(Array.isArray(s)){r=[];for(let o=0,a=s.length;o<a;o++)s[o].isDataTexture?r.push(ac(s[o].image)):r.push(ac(s[o]))}else r=ac(s);i.url=r}return t||(e.images[this.uuid]=i),i}};function ac(n){return typeof HTMLImageElement<"u"&&n instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&n instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&n instanceof ImageBitmap?Da.getDataURL(n):n.data?{data:Array.from(n.data),width:n.width,height:n.height,type:n.data.constructor.name}:(console.warn("THREE.Texture: Unable to serialize Texture."),{})}var hm=0,Hn=class n extends pi{constructor(e=n.DEFAULT_IMAGE,t=n.DEFAULT_MAPPING,i=ti,s=ti,r=kn,o=ro,a=ni,l=Ki,c=n.DEFAULT_ANISOTROPY,h=bn){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:hm++}),this.uuid=fi(),this.name="",this.source=new Ua(e),this.mipmaps=[],this.mapping=t,this.channel=0,this.wrapS=i,this.wrapT=s,this.magFilter=r,this.minFilter=o,this.anisotropy=c,this.format=a,this.internalFormat=null,this.type=l,this.offset=new K(0,0),this.repeat=new K(1,1),this.center=new K(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new ct,this.generateMipmaps=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,typeof h=="string"?this.colorSpace=h:(eo("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace=h===Ms?zt:bn),this.userData={},this.version=0,this.onUpdate=null,this.isRenderTargetTexture=!1,this.needsPMREMUpdate=!1}get image(){return this.source.data}set image(e=null){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];let i={metadata:{version:4.6,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(i.userData=this.userData),t||(e.textures[this.uuid]=i),i}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(e){if(this.mapping!==dd)return e;if(e.applyMatrix3(this.matrix),e.x<0||e.x>1)switch(this.wrapS){case so:e.x=e.x-Math.floor(e.x);break;case ti:e.x=e.x<0?0:1;break;case zc:Math.abs(Math.floor(e.x)%2)===1?e.x=Math.ceil(e.x)-e.x:e.x=e.x-Math.floor(e.x);break}if(e.y<0||e.y>1)switch(this.wrapT){case so:e.y=e.y-Math.floor(e.y);break;case ti:e.y=e.y<0?0:1;break;case zc:Math.abs(Math.floor(e.y)%2)===1?e.y=Math.ceil(e.y)-e.y:e.y=e.y-Math.floor(e.y);break}return this.flipY&&(e.y=1-e.y),e}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}get encoding(){return eo("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace===zt?Ms:Md}set encoding(e){eo("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace=e===Ms?zt:bn}};Hn.DEFAULT_IMAGE=null;Hn.DEFAULT_MAPPING=dd;Hn.DEFAULT_ANISOTROPY=1;var It=class n{constructor(e=0,t=0,i=0,s=1){n.prototype.isVector4=!0,this.x=e,this.y=t,this.z=i,this.w=s}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,i,s){return this.x=e,this.y=t,this.z=i,this.w=s,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w!==void 0?e.w:1,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=this.w,o=e.elements;return this.x=o[0]*t+o[4]*i+o[8]*s+o[12]*r,this.y=o[1]*t+o[5]*i+o[9]*s+o[13]*r,this.z=o[2]*t+o[6]*i+o[10]*s+o[14]*r,this.w=o[3]*t+o[7]*i+o[11]*s+o[15]*r,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){this.w=2*Math.acos(e.w);let t=Math.sqrt(1-e.w*e.w);return t<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/t,this.y=e.y/t,this.z=e.z/t),this}setAxisAngleFromRotationMatrix(e){let t,i,s,r,l=e.elements,c=l[0],h=l[4],f=l[8],u=l[1],d=l[5],g=l[9],y=l[2],m=l[6],p=l[10];if(Math.abs(h-u)<.01&&Math.abs(f-y)<.01&&Math.abs(g-m)<.01){if(Math.abs(h+u)<.1&&Math.abs(f+y)<.1&&Math.abs(g+m)<.1&&Math.abs(c+d+p-3)<.1)return this.set(1,0,0,0),this;t=Math.PI;let _=(c+1)/2,M=(d+1)/2,C=(p+1)/2,w=(h+u)/4,T=(f+y)/4,z=(g+m)/4;return _>M&&_>C?_<.01?(i=0,s=.707106781,r=.707106781):(i=Math.sqrt(_),s=w/i,r=T/i):M>C?M<.01?(i=.707106781,s=0,r=.707106781):(s=Math.sqrt(M),i=w/s,r=z/s):C<.01?(i=.707106781,s=.707106781,r=0):(r=Math.sqrt(C),i=T/r,s=z/r),this.set(i,s,r,t),this}let b=Math.sqrt((m-g)*(m-g)+(f-y)*(f-y)+(u-h)*(u-h));return Math.abs(b)<.001&&(b=1),this.x=(m-g)/b,this.y=(f-y)/b,this.z=(u-h)/b,this.w=Math.acos((c+d+p-1)/2),this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this.z=Math.max(e.z,Math.min(t.z,this.z)),this.w=Math.max(e.w,Math.min(t.w,this.w)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this.z=Math.max(e,Math.min(t,this.z)),this.w=Math.max(e,Math.min(t,this.w)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this.w=e.w+(t.w-e.w)*i,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}},Vc=class extends pi{constructor(e=1,t=1,i={}){super(),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=1,this.scissor=new It(0,0,e,t),this.scissorTest=!1,this.viewport=new It(0,0,e,t);let s={width:e,height:t,depth:1};i.encoding!==void 0&&(eo("THREE.WebGLRenderTarget: option.encoding has been replaced by option.colorSpace."),i.colorSpace=i.encoding===Ms?zt:bn),i=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:kn,depthBuffer:!0,stencilBuffer:!1,depthTexture:null,samples:0},i),this.texture=new Hn(s,i.mapping,i.wrapS,i.wrapT,i.magFilter,i.minFilter,i.format,i.type,i.anisotropy,i.colorSpace),this.texture.isRenderTargetTexture=!0,this.texture.flipY=!1,this.texture.generateMipmaps=i.generateMipmaps,this.texture.internalFormat=i.internalFormat,this.depthBuffer=i.depthBuffer,this.stencilBuffer=i.stencilBuffer,this.depthTexture=i.depthTexture,this.samples=i.samples}setSize(e,t,i=1){(this.width!==e||this.height!==t||this.depth!==i)&&(this.width=e,this.height=t,this.depth=i,this.texture.image.width=e,this.texture.image.height=t,this.texture.image.depth=i,this.dispose()),this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.texture=e.texture.clone(),this.texture.isRenderTargetTexture=!0;let t=Object.assign({},e.texture.image);return this.texture.source=new Ua(t),this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,e.depthTexture!==null&&(this.depthTexture=e.depthTexture.clone()),this.samples=e.samples,this}dispose(){this.dispatchEvent({type:"dispose"})}},Qt=class extends Vc{constructor(e=1,t=1,i={}){super(e,t,i),this.isWebGLRenderTarget=!0}},Na=class extends Hn{constructor(e=null,t=1,i=1,s=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=vn,this.minFilter=vn,this.wrapR=ti,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var Gc=class extends Hn{constructor(e=null,t=1,i=1,s=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=vn,this.minFilter=vn,this.wrapR=ti,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var En=class{constructor(e=0,t=0,i=0,s=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=i,this._w=s}static slerpFlat(e,t,i,s,r,o,a){let l=i[s+0],c=i[s+1],h=i[s+2],f=i[s+3],u=r[o+0],d=r[o+1],g=r[o+2],y=r[o+3];if(a===0){e[t+0]=l,e[t+1]=c,e[t+2]=h,e[t+3]=f;return}if(a===1){e[t+0]=u,e[t+1]=d,e[t+2]=g,e[t+3]=y;return}if(f!==y||l!==u||c!==d||h!==g){let m=1-a,p=l*u+c*d+h*g+f*y,b=p>=0?1:-1,_=1-p*p;if(_>Number.EPSILON){let C=Math.sqrt(_),w=Math.atan2(C,p*b);m=Math.sin(m*w)/C,a=Math.sin(a*w)/C}let M=a*b;if(l=l*m+u*M,c=c*m+d*M,h=h*m+g*M,f=f*m+y*M,m===1-a){let C=1/Math.sqrt(l*l+c*c+h*h+f*f);l*=C,c*=C,h*=C,f*=C}}e[t]=l,e[t+1]=c,e[t+2]=h,e[t+3]=f}static multiplyQuaternionsFlat(e,t,i,s,r,o){let a=i[s],l=i[s+1],c=i[s+2],h=i[s+3],f=r[o],u=r[o+1],d=r[o+2],g=r[o+3];return e[t]=a*g+h*f+l*d-c*u,e[t+1]=l*g+h*u+c*f-a*d,e[t+2]=c*g+h*d+a*u-l*f,e[t+3]=h*g-a*f-l*u-c*d,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,i,s){return this._x=e,this._y=t,this._z=i,this._w=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){let i=e._x,s=e._y,r=e._z,o=e._order,a=Math.cos,l=Math.sin,c=a(i/2),h=a(s/2),f=a(r/2),u=l(i/2),d=l(s/2),g=l(r/2);switch(o){case"XYZ":this._x=u*h*f+c*d*g,this._y=c*d*f-u*h*g,this._z=c*h*g+u*d*f,this._w=c*h*f-u*d*g;break;case"YXZ":this._x=u*h*f+c*d*g,this._y=c*d*f-u*h*g,this._z=c*h*g-u*d*f,this._w=c*h*f+u*d*g;break;case"ZXY":this._x=u*h*f-c*d*g,this._y=c*d*f+u*h*g,this._z=c*h*g+u*d*f,this._w=c*h*f-u*d*g;break;case"ZYX":this._x=u*h*f-c*d*g,this._y=c*d*f+u*h*g,this._z=c*h*g-u*d*f,this._w=c*h*f+u*d*g;break;case"YZX":this._x=u*h*f+c*d*g,this._y=c*d*f+u*h*g,this._z=c*h*g-u*d*f,this._w=c*h*f-u*d*g;break;case"XZY":this._x=u*h*f-c*d*g,this._y=c*d*f-u*h*g,this._z=c*h*g+u*d*f,this._w=c*h*f+u*d*g;break;default:console.warn("THREE.Quaternion: .setFromEuler() encountered an unknown order: "+o)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){let i=t/2,s=Math.sin(i);return this._x=e.x*s,this._y=e.y*s,this._z=e.z*s,this._w=Math.cos(i),this._onChangeCallback(),this}setFromRotationMatrix(e){let t=e.elements,i=t[0],s=t[4],r=t[8],o=t[1],a=t[5],l=t[9],c=t[2],h=t[6],f=t[10],u=i+a+f;if(u>0){let d=.5/Math.sqrt(u+1);this._w=.25/d,this._x=(h-l)*d,this._y=(r-c)*d,this._z=(o-s)*d}else if(i>a&&i>f){let d=2*Math.sqrt(1+i-a-f);this._w=(h-l)/d,this._x=.25*d,this._y=(s+o)/d,this._z=(r+c)/d}else if(a>f){let d=2*Math.sqrt(1+a-i-f);this._w=(r-c)/d,this._x=(s+o)/d,this._y=.25*d,this._z=(l+h)/d}else{let d=2*Math.sqrt(1+f-i-a);this._w=(o-s)/d,this._x=(r+c)/d,this._y=(l+h)/d,this._z=.25*d}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let i=e.dot(t)+1;return i<Number.EPSILON?(i=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=i):(this._x=0,this._y=-e.z,this._z=e.y,this._w=i)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=i),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs(Vt(this.dot(e),-1,1)))}rotateTowards(e,t){let i=this.angleTo(e);if(i===0)return this;let s=Math.min(1,t/i);return this.slerp(e,s),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x=this._x*e,this._y=this._y*e,this._z=this._z*e,this._w=this._w*e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){let i=e._x,s=e._y,r=e._z,o=e._w,a=t._x,l=t._y,c=t._z,h=t._w;return this._x=i*h+o*a+s*c-r*l,this._y=s*h+o*l+r*a-i*c,this._z=r*h+o*c+i*l-s*a,this._w=o*h-i*a-s*l-r*c,this._onChangeCallback(),this}slerp(e,t){if(t===0)return this;if(t===1)return this.copy(e);let i=this._x,s=this._y,r=this._z,o=this._w,a=o*e._w+i*e._x+s*e._y+r*e._z;if(a<0?(this._w=-e._w,this._x=-e._x,this._y=-e._y,this._z=-e._z,a=-a):this.copy(e),a>=1)return this._w=o,this._x=i,this._y=s,this._z=r,this;let l=1-a*a;if(l<=Number.EPSILON){let d=1-t;return this._w=d*o+t*this._w,this._x=d*i+t*this._x,this._y=d*s+t*this._y,this._z=d*r+t*this._z,this.normalize(),this}let c=Math.sqrt(l),h=Math.atan2(c,a),f=Math.sin((1-t)*h)/c,u=Math.sin(t*h)/c;return this._w=o*f+this._w*u,this._x=i*f+this._x*u,this._y=s*f+this._y*u,this._z=r*f+this._z*u,this._onChangeCallback(),this}slerpQuaternions(e,t,i){return this.copy(e).slerp(t,i)}random(){let e=Math.random(),t=Math.sqrt(1-e),i=Math.sqrt(e),s=2*Math.PI*Math.random(),r=2*Math.PI*Math.random();return this.set(t*Math.cos(s),i*Math.sin(r),i*Math.cos(r),t*Math.sin(s))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},x=class n{constructor(e=0,t=0,i=0){n.prototype.isVector3=!0,this.x=e,this.y=t,this.z=i}set(e,t,i){return i===void 0&&(i=this.z),this.x=e,this.y=t,this.z=i,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(yf.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(yf.setFromAxisAngle(e,t))}applyMatrix3(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[3]*i+r[6]*s,this.y=r[1]*t+r[4]*i+r[7]*s,this.z=r[2]*t+r[5]*i+r[8]*s,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=e.elements,o=1/(r[3]*t+r[7]*i+r[11]*s+r[15]);return this.x=(r[0]*t+r[4]*i+r[8]*s+r[12])*o,this.y=(r[1]*t+r[5]*i+r[9]*s+r[13])*o,this.z=(r[2]*t+r[6]*i+r[10]*s+r[14])*o,this}applyQuaternion(e){let t=this.x,i=this.y,s=this.z,r=e.x,o=e.y,a=e.z,l=e.w,c=2*(o*s-a*i),h=2*(a*t-r*s),f=2*(r*i-o*t);return this.x=t+l*c+o*f-a*h,this.y=i+l*h+a*c-r*f,this.z=s+l*f+r*h-o*c,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[4]*i+r[8]*s,this.y=r[1]*t+r[5]*i+r[9]*s,this.z=r[2]*t+r[6]*i+r[10]*s,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this.z=Math.max(e.z,Math.min(t.z,this.z)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this.z=Math.max(e,Math.min(t,this.z)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){let i=e.x,s=e.y,r=e.z,o=t.x,a=t.y,l=t.z;return this.x=s*l-r*a,this.y=r*o-i*l,this.z=i*a-s*o,this}projectOnVector(e){let t=e.lengthSq();if(t===0)return this.set(0,0,0);let i=e.dot(this)/t;return this.copy(e).multiplyScalar(i)}projectOnPlane(e){return lc.copy(this).projectOnVector(e),this.sub(lc)}reflect(e){return this.sub(lc.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(Vt(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y,s=this.z-e.z;return t*t+i*i+s*s}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,i){let s=Math.sin(t)*e;return this.x=s*Math.sin(i),this.y=Math.cos(t)*e,this.z=s*Math.cos(i),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,i){return this.x=e*Math.sin(t),this.y=i,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){let t=this.setFromMatrixColumn(e,0).length(),i=this.setFromMatrixColumn(e,1).length(),s=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=i,this.z=s,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let e=(Math.random()-.5)*2,t=Math.random()*Math.PI*2,i=Math.sqrt(1-e**2);return this.x=i*Math.cos(t),this.y=i*Math.sin(t),this.z=e,this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}},lc=new x,yf=new En,Ii=class{constructor(e=new x(1/0,1/0,1/0),t=new x(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t+=3)this.expandByPoint(jn.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,i=e.count;t<i;t++)this.expandByPoint(jn.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){let i=jn.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(i),this.max.copy(e).add(i),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);let i=e.geometry;if(i!==void 0){let r=i.getAttribute("position");if(t===!0&&r!==void 0&&e.isInstancedMesh!==!0)for(let o=0,a=r.count;o<a;o++)e.isMesh===!0?e.getVertexPosition(o,jn):jn.fromBufferAttribute(r,o),jn.applyMatrix4(e.matrixWorld),this.expandByPoint(jn);else e.boundingBox!==void 0?(e.boundingBox===null&&e.computeBoundingBox(),Jo.copy(e.boundingBox)):(i.boundingBox===null&&i.computeBoundingBox(),Jo.copy(i.boundingBox)),Jo.applyMatrix4(e.matrixWorld),this.union(Jo)}let s=e.children;for(let r=0,o=s.length;r<o;r++)this.expandByObject(s[r],t);return this}containsPoint(e){return!(e.x<this.min.x||e.x>this.max.x||e.y<this.min.y||e.y>this.max.y||e.z<this.min.z||e.z>this.max.z)}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return!(e.max.x<this.min.x||e.min.x>this.max.x||e.max.y<this.min.y||e.min.y>this.max.y||e.max.z<this.min.z||e.min.z>this.max.z)}intersectsSphere(e){return this.clampPoint(e.center,jn),jn.distanceToSquared(e.center)<=e.radius*e.radius}intersectsPlane(e){let t,i;return e.normal.x>0?(t=e.normal.x*this.min.x,i=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,i=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,i+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,i+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,i+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,i+=e.normal.z*this.min.z),t<=-e.constant&&i>=-e.constant}intersectsTriangle(e){if(this.isEmpty())return!1;this.getCenter(Wr),Ko.subVectors(this.max,Wr),Vs.subVectors(e.a,Wr),Gs.subVectors(e.b,Wr),Ws.subVectors(e.c,Wr),ki.subVectors(Gs,Vs),Hi.subVectors(Ws,Gs),us.subVectors(Vs,Ws);let t=[0,-ki.z,ki.y,0,-Hi.z,Hi.y,0,-us.z,us.y,ki.z,0,-ki.x,Hi.z,0,-Hi.x,us.z,0,-us.x,-ki.y,ki.x,0,-Hi.y,Hi.x,0,-us.y,us.x,0];return!cc(t,Vs,Gs,Ws,Ko)||(t=[1,0,0,0,1,0,0,0,1],!cc(t,Vs,Gs,Ws,Ko))?!1:($o.crossVectors(ki,Hi),t=[$o.x,$o.y,$o.z],cc(t,Vs,Gs,Ws,Ko))}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,jn).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize(jn).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()?this:(bi[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),bi[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),bi[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),bi[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),bi[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),bi[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),bi[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),bi[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(bi),this)}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}},bi=[new x,new x,new x,new x,new x,new x,new x,new x],jn=new x,Jo=new Ii,Vs=new x,Gs=new x,Ws=new x,ki=new x,Hi=new x,us=new x,Wr=new x,Ko=new x,$o=new x,fs=new x;function cc(n,e,t,i,s){for(let r=0,o=n.length-3;r<=o;r+=3){fs.fromArray(n,r);let a=s.x*Math.abs(fs.x)+s.y*Math.abs(fs.y)+s.z*Math.abs(fs.z),l=e.dot(fs),c=t.dot(fs),h=i.dot(fs);if(Math.max(-Math.max(l,c,h),Math.min(l,c,h))>a)return!1}return!0}var um=new Ii,Xr=new x,hc=new x,pr=class{constructor(e=new x,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){let i=this.center;t!==void 0?i.copy(t):um.setFromPoints(e).getCenter(i);let s=0;for(let r=0,o=e.length;r<o;r++)s=Math.max(s,i.distanceToSquared(e[r]));return this.radius=Math.sqrt(s),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){let t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){let i=this.center.distanceToSquared(e);return t.copy(e),i>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius=this.radius*e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;Xr.subVectors(e,this.center);let t=Xr.lengthSq();if(t>this.radius*this.radius){let i=Math.sqrt(t),s=(i-this.radius)*.5;this.center.addScaledVector(Xr,s/i),this.radius+=s}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(hc.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint(Xr.copy(e.center).add(hc)),this.expandByPoint(Xr.copy(e.center).sub(hc))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}},Ei=new x,uc=new x,jo=new x,Vi=new x,fc=new x,Qo=new x,dc=new x,bs=class{constructor(e=new x,t=new x(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,Ei)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);let i=t.dot(this.direction);return i<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,i)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){let t=Ei.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):(Ei.copy(this.origin).addScaledVector(this.direction,t),Ei.distanceToSquared(e))}distanceSqToSegment(e,t,i,s){uc.copy(e).add(t).multiplyScalar(.5),jo.copy(t).sub(e).normalize(),Vi.copy(this.origin).sub(uc);let r=e.distanceTo(t)*.5,o=-this.direction.dot(jo),a=Vi.dot(this.direction),l=-Vi.dot(jo),c=Vi.lengthSq(),h=Math.abs(1-o*o),f,u,d,g;if(h>0)if(f=o*l-a,u=o*a-l,g=r*h,f>=0)if(u>=-g)if(u<=g){let y=1/h;f*=y,u*=y,d=f*(f+o*u+2*a)+u*(o*f+u+2*l)+c}else u=r,f=Math.max(0,-(o*u+a)),d=-f*f+u*(u+2*l)+c;else u=-r,f=Math.max(0,-(o*u+a)),d=-f*f+u*(u+2*l)+c;else u<=-g?(f=Math.max(0,-(-o*r+a)),u=f>0?-r:Math.min(Math.max(-r,-l),r),d=-f*f+u*(u+2*l)+c):u<=g?(f=0,u=Math.min(Math.max(-r,-l),r),d=u*(u+2*l)+c):(f=Math.max(0,-(o*r+a)),u=f>0?r:Math.min(Math.max(-r,-l),r),d=-f*f+u*(u+2*l)+c);else u=o>0?-r:r,f=Math.max(0,-(o*u+a)),d=-f*f+u*(u+2*l)+c;return i&&i.copy(this.origin).addScaledVector(this.direction,f),s&&s.copy(uc).addScaledVector(jo,u),d}intersectSphere(e,t){Ei.subVectors(e.center,this.origin);let i=Ei.dot(this.direction),s=Ei.dot(Ei)-i*i,r=e.radius*e.radius;if(s>r)return null;let o=Math.sqrt(r-s),a=i-o,l=i+o;return l<0?null:a<0?this.at(l,t):this.at(a,t)}intersectsSphere(e){return this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){let t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;let i=-(this.origin.dot(e.normal)+e.constant)/t;return i>=0?i:null}intersectPlane(e,t){let i=this.distanceToPlane(e);return i===null?null:this.at(i,t)}intersectsPlane(e){let t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let i,s,r,o,a,l,c=1/this.direction.x,h=1/this.direction.y,f=1/this.direction.z,u=this.origin;return c>=0?(i=(e.min.x-u.x)*c,s=(e.max.x-u.x)*c):(i=(e.max.x-u.x)*c,s=(e.min.x-u.x)*c),h>=0?(r=(e.min.y-u.y)*h,o=(e.max.y-u.y)*h):(r=(e.max.y-u.y)*h,o=(e.min.y-u.y)*h),i>o||r>s||((r>i||isNaN(i))&&(i=r),(o<s||isNaN(s))&&(s=o),f>=0?(a=(e.min.z-u.z)*f,l=(e.max.z-u.z)*f):(a=(e.max.z-u.z)*f,l=(e.min.z-u.z)*f),i>l||a>s)||((a>i||i!==i)&&(i=a),(l<s||s!==s)&&(s=l),s<0)?null:this.at(i>=0?i:s,t)}intersectsBox(e){return this.intersectBox(e,Ei)!==null}intersectTriangle(e,t,i,s,r){fc.subVectors(t,e),Qo.subVectors(i,e),dc.crossVectors(fc,Qo);let o=this.direction.dot(dc),a;if(o>0){if(s)return null;a=1}else if(o<0)a=-1,o=-o;else return null;Vi.subVectors(this.origin,e);let l=a*this.direction.dot(Qo.crossVectors(Vi,Qo));if(l<0)return null;let c=a*this.direction.dot(fc.cross(Vi));if(c<0||l+c>o)return null;let h=-a*Vi.dot(dc);return h<0?null:this.at(h/o,r)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},Mt=class n{constructor(e,t,i,s,r,o,a,l,c,h,f,u,d,g,y,m){n.prototype.isMatrix4=!0,this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,a,l,c,h,f,u,d,g,y,m)}set(e,t,i,s,r,o,a,l,c,h,f,u,d,g,y,m){let p=this.elements;return p[0]=e,p[4]=t,p[8]=i,p[12]=s,p[1]=r,p[5]=o,p[9]=a,p[13]=l,p[2]=c,p[6]=h,p[10]=f,p[14]=u,p[3]=d,p[7]=g,p[11]=y,p[15]=m,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new n().fromArray(this.elements)}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],t[9]=i[9],t[10]=i[10],t[11]=i[11],t[12]=i[12],t[13]=i[13],t[14]=i[14],t[15]=i[15],this}copyPosition(e){let t=this.elements,i=e.elements;return t[12]=i[12],t[13]=i[13],t[14]=i[14],this}setFromMatrix3(e){let t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,i){return e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),i.setFromMatrixColumn(this,2),this}makeBasis(e,t,i){return this.set(e.x,t.x,i.x,0,e.y,t.y,i.y,0,e.z,t.z,i.z,0,0,0,0,1),this}extractRotation(e){let t=this.elements,i=e.elements,s=1/Xs.setFromMatrixColumn(e,0).length(),r=1/Xs.setFromMatrixColumn(e,1).length(),o=1/Xs.setFromMatrixColumn(e,2).length();return t[0]=i[0]*s,t[1]=i[1]*s,t[2]=i[2]*s,t[3]=0,t[4]=i[4]*r,t[5]=i[5]*r,t[6]=i[6]*r,t[7]=0,t[8]=i[8]*o,t[9]=i[9]*o,t[10]=i[10]*o,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){let t=this.elements,i=e.x,s=e.y,r=e.z,o=Math.cos(i),a=Math.sin(i),l=Math.cos(s),c=Math.sin(s),h=Math.cos(r),f=Math.sin(r);if(e.order==="XYZ"){let u=o*h,d=o*f,g=a*h,y=a*f;t[0]=l*h,t[4]=-l*f,t[8]=c,t[1]=d+g*c,t[5]=u-y*c,t[9]=-a*l,t[2]=y-u*c,t[6]=g+d*c,t[10]=o*l}else if(e.order==="YXZ"){let u=l*h,d=l*f,g=c*h,y=c*f;t[0]=u+y*a,t[4]=g*a-d,t[8]=o*c,t[1]=o*f,t[5]=o*h,t[9]=-a,t[2]=d*a-g,t[6]=y+u*a,t[10]=o*l}else if(e.order==="ZXY"){let u=l*h,d=l*f,g=c*h,y=c*f;t[0]=u-y*a,t[4]=-o*f,t[8]=g+d*a,t[1]=d+g*a,t[5]=o*h,t[9]=y-u*a,t[2]=-o*c,t[6]=a,t[10]=o*l}else if(e.order==="ZYX"){let u=o*h,d=o*f,g=a*h,y=a*f;t[0]=l*h,t[4]=g*c-d,t[8]=u*c+y,t[1]=l*f,t[5]=y*c+u,t[9]=d*c-g,t[2]=-c,t[6]=a*l,t[10]=o*l}else if(e.order==="YZX"){let u=o*l,d=o*c,g=a*l,y=a*c;t[0]=l*h,t[4]=y-u*f,t[8]=g*f+d,t[1]=f,t[5]=o*h,t[9]=-a*h,t[2]=-c*h,t[6]=d*f+g,t[10]=u-y*f}else if(e.order==="XZY"){let u=o*l,d=o*c,g=a*l,y=a*c;t[0]=l*h,t[4]=-f,t[8]=c*h,t[1]=u*f+y,t[5]=o*h,t[9]=d*f-g,t[2]=g*f-d,t[6]=a*h,t[10]=y*f+u}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(fm,e,dm)}lookAt(e,t,i){let s=this.elements;return Pn.subVectors(e,t),Pn.lengthSq()===0&&(Pn.z=1),Pn.normalize(),Gi.crossVectors(i,Pn),Gi.lengthSq()===0&&(Math.abs(i.z)===1?Pn.x+=1e-4:Pn.z+=1e-4,Pn.normalize(),Gi.crossVectors(i,Pn)),Gi.normalize(),ea.crossVectors(Pn,Gi),s[0]=Gi.x,s[4]=ea.x,s[8]=Pn.x,s[1]=Gi.y,s[5]=ea.y,s[9]=Pn.y,s[2]=Gi.z,s[6]=ea.z,s[10]=Pn.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],a=i[4],l=i[8],c=i[12],h=i[1],f=i[5],u=i[9],d=i[13],g=i[2],y=i[6],m=i[10],p=i[14],b=i[3],_=i[7],M=i[11],C=i[15],w=s[0],T=s[4],z=s[8],E=s[12],v=s[1],I=s[5],N=s[9],G=s[13],D=s[2],k=s[6],X=s[10],te=s[14],ee=s[3],$=s[7],ae=s[11],he=s[15];return r[0]=o*w+a*v+l*D+c*ee,r[4]=o*T+a*I+l*k+c*$,r[8]=o*z+a*N+l*X+c*ae,r[12]=o*E+a*G+l*te+c*he,r[1]=h*w+f*v+u*D+d*ee,r[5]=h*T+f*I+u*k+d*$,r[9]=h*z+f*N+u*X+d*ae,r[13]=h*E+f*G+u*te+d*he,r[2]=g*w+y*v+m*D+p*ee,r[6]=g*T+y*I+m*k+p*$,r[10]=g*z+y*N+m*X+p*ae,r[14]=g*E+y*G+m*te+p*he,r[3]=b*w+_*v+M*D+C*ee,r[7]=b*T+_*I+M*k+C*$,r[11]=b*z+_*N+M*X+C*ae,r[15]=b*E+_*G+M*te+C*he,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[4],s=e[8],r=e[12],o=e[1],a=e[5],l=e[9],c=e[13],h=e[2],f=e[6],u=e[10],d=e[14],g=e[3],y=e[7],m=e[11],p=e[15];return g*(+r*l*f-s*c*f-r*a*u+i*c*u+s*a*d-i*l*d)+y*(+t*l*d-t*c*u+r*o*u-s*o*d+s*c*h-r*l*h)+m*(+t*c*f-t*a*d-r*o*f+i*o*d+r*a*h-i*c*h)+p*(-s*a*h-t*l*f+t*a*u+s*o*f-i*o*u+i*l*h)}transpose(){let e=this.elements,t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,i){let s=this.elements;return e.isVector3?(s[12]=e.x,s[13]=e.y,s[14]=e.z):(s[12]=e,s[13]=t,s[14]=i),this}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8],f=e[9],u=e[10],d=e[11],g=e[12],y=e[13],m=e[14],p=e[15],b=f*m*c-y*u*c+y*l*d-a*m*d-f*l*p+a*u*p,_=g*u*c-h*m*c-g*l*d+o*m*d+h*l*p-o*u*p,M=h*y*c-g*f*c+g*a*d-o*y*d-h*a*p+o*f*p,C=g*f*l-h*y*l-g*a*u+o*y*u+h*a*m-o*f*m,w=t*b+i*_+s*M+r*C;if(w===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let T=1/w;return e[0]=b*T,e[1]=(y*u*r-f*m*r-y*s*d+i*m*d+f*s*p-i*u*p)*T,e[2]=(a*m*r-y*l*r+y*s*c-i*m*c-a*s*p+i*l*p)*T,e[3]=(f*l*r-a*u*r-f*s*c+i*u*c+a*s*d-i*l*d)*T,e[4]=_*T,e[5]=(h*m*r-g*u*r+g*s*d-t*m*d-h*s*p+t*u*p)*T,e[6]=(g*l*r-o*m*r-g*s*c+t*m*c+o*s*p-t*l*p)*T,e[7]=(o*u*r-h*l*r+h*s*c-t*u*c-o*s*d+t*l*d)*T,e[8]=M*T,e[9]=(g*f*r-h*y*r-g*i*d+t*y*d+h*i*p-t*f*p)*T,e[10]=(o*y*r-g*a*r+g*i*c-t*y*c-o*i*p+t*a*p)*T,e[11]=(h*a*r-o*f*r-h*i*c+t*f*c+o*i*d-t*a*d)*T,e[12]=C*T,e[13]=(h*y*s-g*f*s+g*i*u-t*y*u-h*i*m+t*f*m)*T,e[14]=(g*a*s-o*y*s-g*i*l+t*y*l+o*i*m-t*a*m)*T,e[15]=(o*f*s-h*a*s+h*i*l-t*f*l-o*i*u+t*a*u)*T,this}scale(e){let t=this.elements,i=e.x,s=e.y,r=e.z;return t[0]*=i,t[4]*=s,t[8]*=r,t[1]*=i,t[5]*=s,t[9]*=r,t[2]*=i,t[6]*=s,t[10]*=r,t[3]*=i,t[7]*=s,t[11]*=r,this}getMaxScaleOnAxis(){let e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],i=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],s=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,i,s))}makeTranslation(e,t,i){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,i,0,0,0,1),this}makeRotationX(e){let t=Math.cos(e),i=Math.sin(e);return this.set(1,0,0,0,0,t,-i,0,0,i,t,0,0,0,0,1),this}makeRotationY(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,0,i,0,0,1,0,0,-i,0,t,0,0,0,0,1),this}makeRotationZ(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,0,i,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){let i=Math.cos(t),s=Math.sin(t),r=1-i,o=e.x,a=e.y,l=e.z,c=r*o,h=r*a;return this.set(c*o+i,c*a-s*l,c*l+s*a,0,c*a+s*l,h*a+i,h*l-s*o,0,c*l-s*a,h*l+s*o,r*l*l+i,0,0,0,0,1),this}makeScale(e,t,i){return this.set(e,0,0,0,0,t,0,0,0,0,i,0,0,0,0,1),this}makeShear(e,t,i,s,r,o){return this.set(1,i,r,0,e,1,o,0,t,s,1,0,0,0,0,1),this}compose(e,t,i){let s=this.elements,r=t._x,o=t._y,a=t._z,l=t._w,c=r+r,h=o+o,f=a+a,u=r*c,d=r*h,g=r*f,y=o*h,m=o*f,p=a*f,b=l*c,_=l*h,M=l*f,C=i.x,w=i.y,T=i.z;return s[0]=(1-(y+p))*C,s[1]=(d+M)*C,s[2]=(g-_)*C,s[3]=0,s[4]=(d-M)*w,s[5]=(1-(u+p))*w,s[6]=(m+b)*w,s[7]=0,s[8]=(g+_)*T,s[9]=(m-b)*T,s[10]=(1-(u+y))*T,s[11]=0,s[12]=e.x,s[13]=e.y,s[14]=e.z,s[15]=1,this}decompose(e,t,i){let s=this.elements,r=Xs.set(s[0],s[1],s[2]).length(),o=Xs.set(s[4],s[5],s[6]).length(),a=Xs.set(s[8],s[9],s[10]).length();this.determinant()<0&&(r=-r),e.x=s[12],e.y=s[13],e.z=s[14],Qn.copy(this);let c=1/r,h=1/o,f=1/a;return Qn.elements[0]*=c,Qn.elements[1]*=c,Qn.elements[2]*=c,Qn.elements[4]*=h,Qn.elements[5]*=h,Qn.elements[6]*=h,Qn.elements[8]*=f,Qn.elements[9]*=f,Qn.elements[10]*=f,t.setFromRotationMatrix(Qn),i.x=r,i.y=o,i.z=a,this}makePerspective(e,t,i,s,r,o,a=Ri){let l=this.elements,c=2*r/(t-e),h=2*r/(i-s),f=(t+e)/(t-e),u=(i+s)/(i-s),d,g;if(a===Ri)d=-(o+r)/(o-r),g=-2*o*r/(o-r);else if(a===Pa)d=-o/(o-r),g=-o*r/(o-r);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+a);return l[0]=c,l[4]=0,l[8]=f,l[12]=0,l[1]=0,l[5]=h,l[9]=u,l[13]=0,l[2]=0,l[6]=0,l[10]=d,l[14]=g,l[3]=0,l[7]=0,l[11]=-1,l[15]=0,this}makeOrthographic(e,t,i,s,r,o,a=Ri){let l=this.elements,c=1/(t-e),h=1/(i-s),f=1/(o-r),u=(t+e)*c,d=(i+s)*h,g,y;if(a===Ri)g=(o+r)*f,y=-2*f;else if(a===Pa)g=r*f,y=-1*f;else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+a);return l[0]=2*c,l[4]=0,l[8]=0,l[12]=-u,l[1]=0,l[5]=2*h,l[9]=0,l[13]=-d,l[2]=0,l[6]=0,l[10]=y,l[14]=-g,l[3]=0,l[7]=0,l[11]=0,l[15]=1,this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<16;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<16;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e[t+9]=i[9],e[t+10]=i[10],e[t+11]=i[11],e[t+12]=i[12],e[t+13]=i[13],e[t+14]=i[14],e[t+15]=i[15],e}},Xs=new x,Qn=new Mt,fm=new x(0,0,0),dm=new x(1,1,1),Gi=new x,ea=new x,Pn=new x,_f=new Mt,vf=new En,Oa=class n{constructor(e=0,t=0,i=0,s=n.DEFAULT_ORDER){this.isEuler=!0,this._x=e,this._y=t,this._z=i,this._order=s}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,i,s=this._order){return this._x=e,this._y=t,this._z=i,this._order=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,i=!0){let s=e.elements,r=s[0],o=s[4],a=s[8],l=s[1],c=s[5],h=s[9],f=s[2],u=s[6],d=s[10];switch(t){case"XYZ":this._y=Math.asin(Vt(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(-h,d),this._z=Math.atan2(-o,r)):(this._x=Math.atan2(u,c),this._z=0);break;case"YXZ":this._x=Math.asin(-Vt(h,-1,1)),Math.abs(h)<.9999999?(this._y=Math.atan2(a,d),this._z=Math.atan2(l,c)):(this._y=Math.atan2(-f,r),this._z=0);break;case"ZXY":this._x=Math.asin(Vt(u,-1,1)),Math.abs(u)<.9999999?(this._y=Math.atan2(-f,d),this._z=Math.atan2(-o,c)):(this._y=0,this._z=Math.atan2(l,r));break;case"ZYX":this._y=Math.asin(-Vt(f,-1,1)),Math.abs(f)<.9999999?(this._x=Math.atan2(u,d),this._z=Math.atan2(l,r)):(this._x=0,this._z=Math.atan2(-o,c));break;case"YZX":this._z=Math.asin(Vt(l,-1,1)),Math.abs(l)<.9999999?(this._x=Math.atan2(-h,c),this._y=Math.atan2(-f,r)):(this._x=0,this._y=Math.atan2(a,d));break;case"XZY":this._z=Math.asin(-Vt(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(u,c),this._y=Math.atan2(a,r)):(this._x=Math.atan2(-h,d),this._y=0);break;default:console.warn("THREE.Euler: .setFromRotationMatrix() encountered an unknown order: "+t)}return this._order=t,i===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,i){return _f.makeRotationFromQuaternion(e),this.setFromRotationMatrix(_f,t,i)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return vf.setFromEuler(this),this.setFromQuaternion(vf,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};Oa.DEFAULT_ORDER="XYZ";var ao=class{constructor(){this.mask=1}set(e){this.mask=(1<<e|0)>>>0}enable(e){this.mask|=1<<e|0}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e|0}disable(e){this.mask&=~(1<<e|0)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return(this.mask&(1<<e|0))!==0}},pm=0,xf=new x,qs=new En,Si=new Mt,ta=new x,qr=new x,mm=new x,gm=new En,Mf=new x(1,0,0),bf=new x(0,1,0),Ef=new x(0,0,1),ym={type:"added"},_m={type:"removed"},en=class n extends pi{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:pm++}),this.uuid=fi(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=n.DEFAULT_UP.clone();let e=new x,t=new Oa,i=new En,s=new x(1,1,1);function r(){i.setFromEuler(t,!1)}function o(){t.setFromQuaternion(i,void 0,!1)}t._onChange(r),i._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:e},rotation:{configurable:!0,enumerable:!0,value:t},quaternion:{configurable:!0,enumerable:!0,value:i},scale:{configurable:!0,enumerable:!0,value:s},modelViewMatrix:{value:new Mt},normalMatrix:{value:new ct}}),this.matrix=new Mt,this.matrixWorld=new Mt,this.matrixAutoUpdate=n.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=n.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new ao,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.userData={}}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return qs.setFromAxisAngle(e,t),this.quaternion.multiply(qs),this}rotateOnWorldAxis(e,t){return qs.setFromAxisAngle(e,t),this.quaternion.premultiply(qs),this}rotateX(e){return this.rotateOnAxis(Mf,e)}rotateY(e){return this.rotateOnAxis(bf,e)}rotateZ(e){return this.rotateOnAxis(Ef,e)}translateOnAxis(e,t){return xf.copy(e).applyQuaternion(this.quaternion),this.position.add(xf.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis(Mf,e)}translateY(e){return this.translateOnAxis(bf,e)}translateZ(e){return this.translateOnAxis(Ef,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(Si.copy(this.matrixWorld).invert())}lookAt(e,t,i){e.isVector3?ta.copy(e):ta.set(e,t,i);let s=this.parent;this.updateWorldMatrix(!0,!1),qr.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?Si.lookAt(qr,ta,this.up):Si.lookAt(ta,qr,this.up),this.quaternion.setFromRotationMatrix(Si),s&&(Si.extractRotation(s.matrixWorld),qs.setFromRotationMatrix(Si),this.quaternion.premultiply(qs.invert()))}add(e){if(arguments.length>1){for(let t=0;t<arguments.length;t++)this.add(arguments[t]);return this}return e===this?(console.error("THREE.Object3D.add: object can't be added as a child of itself.",e),this):(e&&e.isObject3D?(e.parent!==null&&e.parent.remove(e),e.parent=this,this.children.push(e),e.dispatchEvent(ym)):console.error("THREE.Object3D.add: object not an instance of THREE.Object3D.",e),this)}remove(e){if(arguments.length>1){for(let i=0;i<arguments.length;i++)this.remove(arguments[i]);return this}let t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(_m)),this}removeFromParent(){let e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),Si.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),Si.multiply(e.parent.matrixWorld)),e.applyMatrix4(Si),this.add(e),e.updateWorldMatrix(!1,!0),this}getObjectById(e){return this.getObjectByProperty("id",e)}getObjectByName(e){return this.getObjectByProperty("name",e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let i=0,s=this.children.length;i<s;i++){let o=this.children[i].getObjectByProperty(e,t);if(o!==void 0)return o}}getObjectsByProperty(e,t,i=[]){this[e]===t&&i.push(this);let s=this.children;for(let r=0,o=s.length;r<o;r++)s[r].getObjectsByProperty(e,t,i);return i}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(qr,e,mm),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(qr,gm,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);let t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}traverse(e){e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverseVisible(e)}traverseAncestors(e){let t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale),this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix),this.matrixWorldNeedsUpdate=!1,e=!0);let t=this.children;for(let i=0,s=t.length;i<s;i++){let r=t[i];(r.matrixWorldAutoUpdate===!0||e===!0)&&r.updateMatrixWorld(e)}}updateWorldMatrix(e,t){let i=this.parent;if(e===!0&&i!==null&&i.matrixWorldAutoUpdate===!0&&i.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix),t===!0){let s=this.children;for(let r=0,o=s.length;r<o;r++){let a=s[r];a.matrixWorldAutoUpdate===!0&&a.updateWorldMatrix(!1,!0)}}}toJSON(e){let t=e===void 0||typeof e=="string",i={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},i.metadata={version:4.6,type:"Object",generator:"Object3D.toJSON"});let s={};s.uuid=this.uuid,s.type=this.type,this.name!==""&&(s.name=this.name),this.castShadow===!0&&(s.castShadow=!0),this.receiveShadow===!0&&(s.receiveShadow=!0),this.visible===!1&&(s.visible=!1),this.frustumCulled===!1&&(s.frustumCulled=!1),this.renderOrder!==0&&(s.renderOrder=this.renderOrder),Object.keys(this.userData).length>0&&(s.userData=this.userData),s.layers=this.layers.mask,s.matrix=this.matrix.toArray(),s.up=this.up.toArray(),this.matrixAutoUpdate===!1&&(s.matrixAutoUpdate=!1),this.isInstancedMesh&&(s.type="InstancedMesh",s.count=this.count,s.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(s.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(s.type="BatchedMesh",s.perObjectFrustumCulled=this.perObjectFrustumCulled,s.sortObjects=this.sortObjects,s.drawRanges=this._drawRanges,s.reservedRanges=this._reservedRanges,s.visibility=this._visibility,s.active=this._active,s.bounds=this._bounds.map(a=>({boxInitialized:a.boxInitialized,boxMin:a.box.min.toArray(),boxMax:a.box.max.toArray(),sphereInitialized:a.sphereInitialized,sphereRadius:a.sphere.radius,sphereCenter:a.sphere.center.toArray()})),s.maxGeometryCount=this._maxGeometryCount,s.maxVertexCount=this._maxVertexCount,s.maxIndexCount=this._maxIndexCount,s.geometryInitialized=this._geometryInitialized,s.geometryCount=this._geometryCount,s.matricesTexture=this._matricesTexture.toJSON(e),this.boundingSphere!==null&&(s.boundingSphere={center:s.boundingSphere.center.toArray(),radius:s.boundingSphere.radius}),this.boundingBox!==null&&(s.boundingBox={min:s.boundingBox.min.toArray(),max:s.boundingBox.max.toArray()}));function r(a,l){return a[l.uuid]===void 0&&(a[l.uuid]=l.toJSON(e)),l.uuid}if(this.isScene)this.background&&(this.background.isColor?s.background=this.background.toJSON():this.background.isTexture&&(s.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(s.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){s.geometry=r(e.geometries,this.geometry);let a=this.geometry.parameters;if(a!==void 0&&a.shapes!==void 0){let l=a.shapes;if(Array.isArray(l))for(let c=0,h=l.length;c<h;c++){let f=l[c];r(e.shapes,f)}else r(e.shapes,l)}}if(this.isSkinnedMesh&&(s.bindMode=this.bindMode,s.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(r(e.skeletons,this.skeleton),s.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){let a=[];for(let l=0,c=this.material.length;l<c;l++)a.push(r(e.materials,this.material[l]));s.material=a}else s.material=r(e.materials,this.material);if(this.children.length>0){s.children=[];for(let a=0;a<this.children.length;a++)s.children.push(this.children[a].toJSON(e).object)}if(this.animations.length>0){s.animations=[];for(let a=0;a<this.animations.length;a++){let l=this.animations[a];s.animations.push(r(e.animations,l))}}if(t){let a=o(e.geometries),l=o(e.materials),c=o(e.textures),h=o(e.images),f=o(e.shapes),u=o(e.skeletons),d=o(e.animations),g=o(e.nodes);a.length>0&&(i.geometries=a),l.length>0&&(i.materials=l),c.length>0&&(i.textures=c),h.length>0&&(i.images=h),f.length>0&&(i.shapes=f),u.length>0&&(i.skeletons=u),d.length>0&&(i.animations=d),g.length>0&&(i.nodes=g)}return i.object=s,i;function o(a){let l=[];for(let c in a){let h=a[c];delete h.metadata,l.push(h)}return l}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let i=0;i<e.children.length;i++){let s=e.children[i];this.add(s.clone())}return this}};en.DEFAULT_UP=new x(0,1,0);en.DEFAULT_MATRIX_AUTO_UPDATE=!0;en.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;var ei=new x,Ti=new x,pc=new x,wi=new x,Ys=new x,Zs=new x,Sf=new x,mc=new x,gc=new x,yc=new x,na=!1,_s=class n{constructor(e=new x,t=new x,i=new x){this.a=e,this.b=t,this.c=i}static getNormal(e,t,i,s){s.subVectors(i,t),ei.subVectors(e,t),s.cross(ei);let r=s.lengthSq();return r>0?s.multiplyScalar(1/Math.sqrt(r)):s.set(0,0,0)}static getBarycoord(e,t,i,s,r){ei.subVectors(s,t),Ti.subVectors(i,t),pc.subVectors(e,t);let o=ei.dot(ei),a=ei.dot(Ti),l=ei.dot(pc),c=Ti.dot(Ti),h=Ti.dot(pc),f=o*c-a*a;if(f===0)return r.set(0,0,0),null;let u=1/f,d=(c*l-a*h)*u,g=(o*h-a*l)*u;return r.set(1-d-g,g,d)}static containsPoint(e,t,i,s){return this.getBarycoord(e,t,i,s,wi)===null?!1:wi.x>=0&&wi.y>=0&&wi.x+wi.y<=1}static getUV(e,t,i,s,r,o,a,l){return na===!1&&(console.warn("THREE.Triangle.getUV() has been renamed to THREE.Triangle.getInterpolation()."),na=!0),this.getInterpolation(e,t,i,s,r,o,a,l)}static getInterpolation(e,t,i,s,r,o,a,l){return this.getBarycoord(e,t,i,s,wi)===null?(l.x=0,l.y=0,"z"in l&&(l.z=0),"w"in l&&(l.w=0),null):(l.setScalar(0),l.addScaledVector(r,wi.x),l.addScaledVector(o,wi.y),l.addScaledVector(a,wi.z),l)}static isFrontFacing(e,t,i,s){return ei.subVectors(i,t),Ti.subVectors(e,t),ei.cross(Ti).dot(s)<0}set(e,t,i){return this.a.copy(e),this.b.copy(t),this.c.copy(i),this}setFromPointsAndIndices(e,t,i,s){return this.a.copy(e[t]),this.b.copy(e[i]),this.c.copy(e[s]),this}setFromAttributeAndIndices(e,t,i,s){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,i),this.c.fromBufferAttribute(e,s),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return ei.subVectors(this.c,this.b),Ti.subVectors(this.a,this.b),ei.cross(Ti).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(e){return n.getNormal(this.a,this.b,this.c,e)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(e,t){return n.getBarycoord(e,this.a,this.b,this.c,t)}getUV(e,t,i,s,r){return na===!1&&(console.warn("THREE.Triangle.getUV() has been renamed to THREE.Triangle.getInterpolation()."),na=!0),n.getInterpolation(e,this.a,this.b,this.c,t,i,s,r)}getInterpolation(e,t,i,s,r){return n.getInterpolation(e,this.a,this.b,this.c,t,i,s,r)}containsPoint(e){return n.containsPoint(e,this.a,this.b,this.c)}isFrontFacing(e){return n.isFrontFacing(this.a,this.b,this.c,e)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){let i=this.a,s=this.b,r=this.c,o,a;Ys.subVectors(s,i),Zs.subVectors(r,i),mc.subVectors(e,i);let l=Ys.dot(mc),c=Zs.dot(mc);if(l<=0&&c<=0)return t.copy(i);gc.subVectors(e,s);let h=Ys.dot(gc),f=Zs.dot(gc);if(h>=0&&f<=h)return t.copy(s);let u=l*f-h*c;if(u<=0&&l>=0&&h<=0)return o=l/(l-h),t.copy(i).addScaledVector(Ys,o);yc.subVectors(e,r);let d=Ys.dot(yc),g=Zs.dot(yc);if(g>=0&&d<=g)return t.copy(r);let y=d*c-l*g;if(y<=0&&c>=0&&g<=0)return a=c/(c-g),t.copy(i).addScaledVector(Zs,a);let m=h*g-d*f;if(m<=0&&f-h>=0&&d-g>=0)return Sf.subVectors(r,s),a=(f-h)/(f-h+(d-g)),t.copy(s).addScaledVector(Sf,a);let p=1/(m+y+u);return o=y*p,a=u*p,t.copy(i).addScaledVector(Ys,o).addScaledVector(Zs,a)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}},Td={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},Wi={h:0,s:0,l:0},ia={h:0,s:0,l:0};function _c(n,e,t){return t<0&&(t+=1),t>1&&(t-=1),t<1/6?n+(e-n)*6*t:t<1/2?e:t<2/3?n+(e-n)*6*(2/3-t):n}var ye=class{constructor(e,t,i){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,i)}set(e,t,i){if(t===void 0&&i===void 0){let s=e;s&&s.isColor?this.copy(s):typeof s=="number"?this.setHex(s):typeof s=="string"&&this.setStyle(s)}else this.setRGB(e,t,i);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=zt){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,gt.toWorkingColorSpace(this,t),this}setRGB(e,t,i,s=gt.workingColorSpace){return this.r=e,this.g=t,this.b=i,gt.toWorkingColorSpace(this,s),this}setHSL(e,t,i,s=gt.workingColorSpace){if(e=Lh(e,1),t=Vt(t,0,1),i=Vt(i,0,1),t===0)this.r=this.g=this.b=i;else{let r=i<=.5?i*(1+t):i+t-i*t,o=2*i-r;this.r=_c(o,r,e+1/3),this.g=_c(o,r,e),this.b=_c(o,r,e-1/3)}return gt.toWorkingColorSpace(this,s),this}setStyle(e,t=zt){function i(r){r!==void 0&&parseFloat(r)<1&&console.warn("THREE.Color: Alpha component of "+e+" will be ignored.")}let s;if(s=/^(\w+)\(([^\)]*)\)/.exec(e)){let r,o=s[1],a=s[2];switch(o){case"rgb":case"rgba":if(r=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setRGB(Math.min(255,parseInt(r[1],10))/255,Math.min(255,parseInt(r[2],10))/255,Math.min(255,parseInt(r[3],10))/255,t);if(r=/^\s*(\d+)\%\s*,\s*(\d+)\%\s*,\s*(\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setRGB(Math.min(100,parseInt(r[1],10))/100,Math.min(100,parseInt(r[2],10))/100,Math.min(100,parseInt(r[3],10))/100,t);break;case"hsl":case"hsla":if(r=/^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\%\s*,\s*(\d*\.?\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setHSL(parseFloat(r[1])/360,parseFloat(r[2])/100,parseFloat(r[3])/100,t);break;default:console.warn("THREE.Color: Unknown color model "+e)}}else if(s=/^\#([A-Fa-f\d]+)$/.exec(e)){let r=s[1],o=r.length;if(o===3)return this.setRGB(parseInt(r.charAt(0),16)/15,parseInt(r.charAt(1),16)/15,parseInt(r.charAt(2),16)/15,t);if(o===6)return this.setHex(parseInt(r,16),t);console.warn("THREE.Color: Invalid hex color "+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=zt){let i=Td[e.toLowerCase()];return i!==void 0?this.setHex(i,t):console.warn("THREE.Color: Unknown color "+e),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=cr(e.r),this.g=cr(e.g),this.b=cr(e.b),this}copyLinearToSRGB(e){return this.r=oc(e.r),this.g=oc(e.g),this.b=oc(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=zt){return gt.fromWorkingColorSpace(cn.copy(this),e),Math.round(Vt(cn.r*255,0,255))*65536+Math.round(Vt(cn.g*255,0,255))*256+Math.round(Vt(cn.b*255,0,255))}getHexString(e=zt){return("000000"+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=gt.workingColorSpace){gt.fromWorkingColorSpace(cn.copy(this),t);let i=cn.r,s=cn.g,r=cn.b,o=Math.max(i,s,r),a=Math.min(i,s,r),l,c,h=(a+o)/2;if(a===o)l=0,c=0;else{let f=o-a;switch(c=h<=.5?f/(o+a):f/(2-o-a),o){case i:l=(s-r)/f+(s<r?6:0);break;case s:l=(r-i)/f+2;break;case r:l=(i-s)/f+4;break}l/=6}return e.h=l,e.s=c,e.l=h,e}getRGB(e,t=gt.workingColorSpace){return gt.fromWorkingColorSpace(cn.copy(this),t),e.r=cn.r,e.g=cn.g,e.b=cn.b,e}getStyle(e=zt){gt.fromWorkingColorSpace(cn.copy(this),e);let t=cn.r,i=cn.g,s=cn.b;return e!==zt?`color(${e} ${t.toFixed(3)} ${i.toFixed(3)} ${s.toFixed(3)})`:`rgb(${Math.round(t*255)},${Math.round(i*255)},${Math.round(s*255)})`}offsetHSL(e,t,i){return this.getHSL(Wi),this.setHSL(Wi.h+e,Wi.s+t,Wi.l+i)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,i){return this.r=e.r+(t.r-e.r)*i,this.g=e.g+(t.g-e.g)*i,this.b=e.b+(t.b-e.b)*i,this}lerpHSL(e,t){this.getHSL(Wi),e.getHSL(ia);let i=Qr(Wi.h,ia.h,t),s=Qr(Wi.s,ia.s,t),r=Qr(Wi.l,ia.l,t);return this.setHSL(i,s,r),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){let t=this.r,i=this.g,s=this.b,r=e.elements;return this.r=r[0]*t+r[3]*i+r[6]*s,this.g=r[1]*t+r[4]*i+r[7]*s,this.b=r[2]*t+r[5]*i+r[8]*s,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},cn=new ye;ye.NAMES=Td;var vm=0,mi=class extends pi{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:vm++}),this.uuid=fi(),this.name="",this.type="Material",this.blending=Zi,this.side=di,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=Uc,this.blendDst=Nc,this.blendEquation=gs,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new ye(0,0,0),this.blendAlpha=0,this.depthFunc=Sa,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=uf,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=ks,this.stencilZFail=ks,this.stencilZPass=ks,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBuild(){}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(let t in e){let i=e[t];if(i===void 0){console.warn(`THREE.Material: parameter '${t}' has value of undefined.`);continue}let s=this[t];if(s===void 0){console.warn(`THREE.Material: '${t}' is not a property of THREE.${this.type}.`);continue}s&&s.isColor?s.set(i):s&&s.isVector3&&i&&i.isVector3?s.copy(i):this[t]=i}}toJSON(e){let t=e===void 0||typeof e=="string";t&&(e={textures:{},images:{}});let i={metadata:{version:4.6,type:"Material",generator:"Material.toJSON"}};i.uuid=this.uuid,i.type=this.type,this.name!==""&&(i.name=this.name),this.color&&this.color.isColor&&(i.color=this.color.getHex()),this.roughness!==void 0&&(i.roughness=this.roughness),this.metalness!==void 0&&(i.metalness=this.metalness),this.sheen!==void 0&&(i.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(i.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(i.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(i.emissive=this.emissive.getHex()),this.emissiveIntensity&&this.emissiveIntensity!==1&&(i.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(i.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(i.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(i.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(i.shininess=this.shininess),this.clearcoat!==void 0&&(i.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(i.clearcoatRoughness=this.clearcoatRoughness),this.clearcoatMap&&this.clearcoatMap.isTexture&&(i.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(i.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(i.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,i.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.iridescence!==void 0&&(i.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(i.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessRange!==void 0&&(i.iridescenceThicknessRange=this.iridescenceThicknessRange),this.iridescenceMap&&this.iridescenceMap.isTexture&&(i.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(i.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(i.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(i.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(i.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(i.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(i.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(i.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(i.lightMap=this.lightMap.toJSON(e).uuid,i.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(i.aoMap=this.aoMap.toJSON(e).uuid,i.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(i.bumpMap=this.bumpMap.toJSON(e).uuid,i.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(i.normalMap=this.normalMap.toJSON(e).uuid,i.normalMapType=this.normalMapType,i.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(i.displacementMap=this.displacementMap.toJSON(e).uuid,i.displacementScale=this.displacementScale,i.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(i.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(i.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(i.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(i.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(i.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(i.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(i.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(i.combine=this.combine)),this.envMapIntensity!==void 0&&(i.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(i.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(i.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(i.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(i.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(i.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(i.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(i.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&this.attenuationDistance!==1/0&&(i.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(i.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(i.size=this.size),this.shadowSide!==null&&(i.shadowSide=this.shadowSide),this.sizeAttenuation!==void 0&&(i.sizeAttenuation=this.sizeAttenuation),this.blending!==Zi&&(i.blending=this.blending),this.side!==di&&(i.side=this.side),this.vertexColors===!0&&(i.vertexColors=!0),this.opacity<1&&(i.opacity=this.opacity),this.transparent===!0&&(i.transparent=!0),this.blendSrc!==Uc&&(i.blendSrc=this.blendSrc),this.blendDst!==Nc&&(i.blendDst=this.blendDst),this.blendEquation!==gs&&(i.blendEquation=this.blendEquation),this.blendSrcAlpha!==null&&(i.blendSrcAlpha=this.blendSrcAlpha),this.blendDstAlpha!==null&&(i.blendDstAlpha=this.blendDstAlpha),this.blendEquationAlpha!==null&&(i.blendEquationAlpha=this.blendEquationAlpha),this.blendColor&&this.blendColor.isColor&&(i.blendColor=this.blendColor.getHex()),this.blendAlpha!==0&&(i.blendAlpha=this.blendAlpha),this.depthFunc!==Sa&&(i.depthFunc=this.depthFunc),this.depthTest===!1&&(i.depthTest=this.depthTest),this.depthWrite===!1&&(i.depthWrite=this.depthWrite),this.colorWrite===!1&&(i.colorWrite=this.colorWrite),this.stencilWriteMask!==255&&(i.stencilWriteMask=this.stencilWriteMask),this.stencilFunc!==uf&&(i.stencilFunc=this.stencilFunc),this.stencilRef!==0&&(i.stencilRef=this.stencilRef),this.stencilFuncMask!==255&&(i.stencilFuncMask=this.stencilFuncMask),this.stencilFail!==ks&&(i.stencilFail=this.stencilFail),this.stencilZFail!==ks&&(i.stencilZFail=this.stencilZFail),this.stencilZPass!==ks&&(i.stencilZPass=this.stencilZPass),this.stencilWrite===!0&&(i.stencilWrite=this.stencilWrite),this.rotation!==void 0&&this.rotation!==0&&(i.rotation=this.rotation),this.polygonOffset===!0&&(i.polygonOffset=!0),this.polygonOffsetFactor!==0&&(i.polygonOffsetFactor=this.polygonOffsetFactor),this.polygonOffsetUnits!==0&&(i.polygonOffsetUnits=this.polygonOffsetUnits),this.linewidth!==void 0&&this.linewidth!==1&&(i.linewidth=this.linewidth),this.dashSize!==void 0&&(i.dashSize=this.dashSize),this.gapSize!==void 0&&(i.gapSize=this.gapSize),this.scale!==void 0&&(i.scale=this.scale),this.dithering===!0&&(i.dithering=!0),this.alphaTest>0&&(i.alphaTest=this.alphaTest),this.alphaHash===!0&&(i.alphaHash=!0),this.alphaToCoverage===!0&&(i.alphaToCoverage=!0),this.premultipliedAlpha===!0&&(i.premultipliedAlpha=!0),this.forceSinglePass===!0&&(i.forceSinglePass=!0),this.wireframe===!0&&(i.wireframe=!0),this.wireframeLinewidth>1&&(i.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!=="round"&&(i.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!=="round"&&(i.wireframeLinejoin=this.wireframeLinejoin),this.flatShading===!0&&(i.flatShading=!0),this.visible===!1&&(i.visible=!1),this.toneMapped===!1&&(i.toneMapped=!1),this.fog===!1&&(i.fog=!1),Object.keys(this.userData).length>0&&(i.userData=this.userData);function s(r){let o=[];for(let a in r){let l=r[a];delete l.metadata,o.push(l)}return o}if(t){let r=s(e.textures),o=s(e.images);r.length>0&&(i.textures=r),o.length>0&&(i.images=o)}return i}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;let t=e.clippingPlanes,i=null;if(t!==null){let s=t.length;i=new Array(s);for(let r=0;r!==s;++r)i[r]=t[r].clone()}return this.clippingPlanes=i,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(e){e===!0&&this.version++}},qt=class extends mi{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new ye(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.combine=fd,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}};var Ht=new x,sa=new K,un=class{constructor(e,t,i=!1){if(Array.isArray(e))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,this.name="",this.array=e,this.itemSize=t,this.count=e!==void 0?e.length/t:0,this.normalized=i,this.usage=Bc,this._updateRange={offset:0,count:-1},this.updateRanges=[],this.gpuType=qi,this.version=0}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}get updateRange(){return console.warn("THREE.BufferAttribute: updateRange() is deprecated and will be removed in r169. Use addUpdateRange() instead."),this._updateRange}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this}copyAt(e,t,i){e*=this.itemSize,i*=t.itemSize;for(let s=0,r=this.itemSize;s<r;s++)this.array[e+s]=t.array[i+s];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,i=this.count;t<i;t++)sa.fromBufferAttribute(this,t),sa.applyMatrix3(e),this.setXY(t,sa.x,sa.y);else if(this.itemSize===3)for(let t=0,i=this.count;t<i;t++)Ht.fromBufferAttribute(this,t),Ht.applyMatrix3(e),this.setXYZ(t,Ht.x,Ht.y,Ht.z);return this}applyMatrix4(e){for(let t=0,i=this.count;t<i;t++)Ht.fromBufferAttribute(this,t),Ht.applyMatrix4(e),this.setXYZ(t,Ht.x,Ht.y,Ht.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)Ht.fromBufferAttribute(this,t),Ht.applyNormalMatrix(e),this.setXYZ(t,Ht.x,Ht.y,Ht.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)Ht.fromBufferAttribute(this,t),Ht.transformDirection(e),this.setXYZ(t,Ht.x,Ht.y,Ht.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let i=this.array[e*this.itemSize+t];return this.normalized&&(i=hi(i,this.array)),i}setComponent(e,t,i){return this.normalized&&(i=xt(i,this.array)),this.array[e*this.itemSize+t]=i,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=hi(t,this.array)),t}setX(e,t){return this.normalized&&(t=xt(t,this.array)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=hi(t,this.array)),t}setY(e,t){return this.normalized&&(t=xt(t,this.array)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=hi(t,this.array)),t}setZ(e,t){return this.normalized&&(t=xt(t,this.array)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=hi(t,this.array)),t}setW(e,t){return this.normalized&&(t=xt(t,this.array)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,i){return e*=this.itemSize,this.normalized&&(t=xt(t,this.array),i=xt(i,this.array)),this.array[e+0]=t,this.array[e+1]=i,this}setXYZ(e,t,i,s){return e*=this.itemSize,this.normalized&&(t=xt(t,this.array),i=xt(i,this.array),s=xt(s,this.array)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this}setXYZW(e,t,i,s,r){return e*=this.itemSize,this.normalized&&(t=xt(t,this.array),i=xt(i,this.array),s=xt(s,this.array),r=xt(r,this.array)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this.array[e+3]=r,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return this.name!==""&&(e.name=this.name),this.usage!==Bc&&(e.usage=this.usage),e}};var Fa=class extends un{constructor(e,t,i){super(new Uint16Array(e),t,i)}};var za=class extends un{constructor(e,t,i){super(new Uint32Array(e),t,i)}};var Ke=class extends un{constructor(e,t,i){super(new Float32Array(e),t,i)}};var xm=0,Bn=new Mt,vc=new en,Js=new x,In=new Ii,Yr=new Ii,jt=new x,At=class n extends pi{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:xm++}),this.uuid=fi(),this.name="",this.type="BufferGeometry",this.index=null,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={}}getIndex(){return this.index}setIndex(e){return Array.isArray(e)?this.index=new(Sd(e)?za:Fa)(e,1):this.index=e,this}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,i=0){this.groups.push({start:e,count:t,materialIndex:i})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){let t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);let i=this.attributes.normal;if(i!==void 0){let r=new ct().getNormalMatrix(e);i.applyNormalMatrix(r),i.needsUpdate=!0}let s=this.attributes.tangent;return s!==void 0&&(s.transformDirection(e),s.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}applyQuaternion(e){return Bn.makeRotationFromQuaternion(e),this.applyMatrix4(Bn),this}rotateX(e){return Bn.makeRotationX(e),this.applyMatrix4(Bn),this}rotateY(e){return Bn.makeRotationY(e),this.applyMatrix4(Bn),this}rotateZ(e){return Bn.makeRotationZ(e),this.applyMatrix4(Bn),this}translate(e,t,i){return Bn.makeTranslation(e,t,i),this.applyMatrix4(Bn),this}scale(e,t,i){return Bn.makeScale(e,t,i),this.applyMatrix4(Bn),this}lookAt(e){return vc.lookAt(e),vc.updateMatrix(),this.applyMatrix4(vc.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(Js).negate(),this.translate(Js.x,Js.y,Js.z),this}setFromPoints(e){let t=[];for(let i=0,s=e.length;i<s;i++){let r=e[i];t.push(r.x,r.y,r.z||0)}return this.setAttribute("position",new Ke(t,3)),this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new Ii);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error('THREE.BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box. Alternatively set "mesh.frustumCulled" to "false".',this),this.boundingBox.set(new x(-1/0,-1/0,-1/0),new x(1/0,1/0,1/0));return}if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let i=0,s=t.length;i<s;i++){let r=t[i];In.setFromBufferAttribute(r),this.morphTargetsRelative?(jt.addVectors(this.boundingBox.min,In.min),this.boundingBox.expandByPoint(jt),jt.addVectors(this.boundingBox.max,In.max),this.boundingBox.expandByPoint(jt)):(this.boundingBox.expandByPoint(In.min),this.boundingBox.expandByPoint(In.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&console.error('THREE.BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new pr);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error('THREE.BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere. Alternatively set "mesh.frustumCulled" to "false".',this),this.boundingSphere.set(new x,1/0);return}if(e){let i=this.boundingSphere.center;if(In.setFromBufferAttribute(e),t)for(let r=0,o=t.length;r<o;r++){let a=t[r];Yr.setFromBufferAttribute(a),this.morphTargetsRelative?(jt.addVectors(In.min,Yr.min),In.expandByPoint(jt),jt.addVectors(In.max,Yr.max),In.expandByPoint(jt)):(In.expandByPoint(Yr.min),In.expandByPoint(Yr.max))}In.getCenter(i);let s=0;for(let r=0,o=e.count;r<o;r++)jt.fromBufferAttribute(e,r),s=Math.max(s,i.distanceToSquared(jt));if(t)for(let r=0,o=t.length;r<o;r++){let a=t[r],l=this.morphTargetsRelative;for(let c=0,h=a.count;c<h;c++)jt.fromBufferAttribute(a,c),l&&(Js.fromBufferAttribute(e,c),jt.add(Js)),s=Math.max(s,i.distanceToSquared(jt))}this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius)&&console.error('THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){let e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){console.error("THREE.BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}let i=e.array,s=t.position.array,r=t.normal.array,o=t.uv.array,a=s.length/3;this.hasAttribute("tangent")===!1&&this.setAttribute("tangent",new un(new Float32Array(4*a),4));let l=this.getAttribute("tangent").array,c=[],h=[];for(let v=0;v<a;v++)c[v]=new x,h[v]=new x;let f=new x,u=new x,d=new x,g=new K,y=new K,m=new K,p=new x,b=new x;function _(v,I,N){f.fromArray(s,v*3),u.fromArray(s,I*3),d.fromArray(s,N*3),g.fromArray(o,v*2),y.fromArray(o,I*2),m.fromArray(o,N*2),u.sub(f),d.sub(f),y.sub(g),m.sub(g);let G=1/(y.x*m.y-m.x*y.y);isFinite(G)&&(p.copy(u).multiplyScalar(m.y).addScaledVector(d,-y.y).multiplyScalar(G),b.copy(d).multiplyScalar(y.x).addScaledVector(u,-m.x).multiplyScalar(G),c[v].add(p),c[I].add(p),c[N].add(p),h[v].add(b),h[I].add(b),h[N].add(b))}let M=this.groups;M.length===0&&(M=[{start:0,count:i.length}]);for(let v=0,I=M.length;v<I;++v){let N=M[v],G=N.start,D=N.count;for(let k=G,X=G+D;k<X;k+=3)_(i[k+0],i[k+1],i[k+2])}let C=new x,w=new x,T=new x,z=new x;function E(v){T.fromArray(r,v*3),z.copy(T);let I=c[v];C.copy(I),C.sub(T.multiplyScalar(T.dot(I))).normalize(),w.crossVectors(z,I);let G=w.dot(h[v])<0?-1:1;l[v*4]=C.x,l[v*4+1]=C.y,l[v*4+2]=C.z,l[v*4+3]=G}for(let v=0,I=M.length;v<I;++v){let N=M[v],G=N.start,D=N.count;for(let k=G,X=G+D;k<X;k+=3)E(i[k+0]),E(i[k+1]),E(i[k+2])}}computeVertexNormals(){let e=this.index,t=this.getAttribute("position");if(t!==void 0){let i=this.getAttribute("normal");if(i===void 0)i=new un(new Float32Array(t.count*3),3),this.setAttribute("normal",i);else for(let u=0,d=i.count;u<d;u++)i.setXYZ(u,0,0,0);let s=new x,r=new x,o=new x,a=new x,l=new x,c=new x,h=new x,f=new x;if(e)for(let u=0,d=e.count;u<d;u+=3){let g=e.getX(u+0),y=e.getX(u+1),m=e.getX(u+2);s.fromBufferAttribute(t,g),r.fromBufferAttribute(t,y),o.fromBufferAttribute(t,m),h.subVectors(o,r),f.subVectors(s,r),h.cross(f),a.fromBufferAttribute(i,g),l.fromBufferAttribute(i,y),c.fromBufferAttribute(i,m),a.add(h),l.add(h),c.add(h),i.setXYZ(g,a.x,a.y,a.z),i.setXYZ(y,l.x,l.y,l.z),i.setXYZ(m,c.x,c.y,c.z)}else for(let u=0,d=t.count;u<d;u+=3)s.fromBufferAttribute(t,u+0),r.fromBufferAttribute(t,u+1),o.fromBufferAttribute(t,u+2),h.subVectors(o,r),f.subVectors(s,r),h.cross(f),i.setXYZ(u+0,h.x,h.y,h.z),i.setXYZ(u+1,h.x,h.y,h.z),i.setXYZ(u+2,h.x,h.y,h.z);this.normalizeNormals(),i.needsUpdate=!0}}normalizeNormals(){let e=this.attributes.normal;for(let t=0,i=e.count;t<i;t++)jt.fromBufferAttribute(e,t),jt.normalize(),e.setXYZ(t,jt.x,jt.y,jt.z)}toNonIndexed(){function e(a,l){let c=a.array,h=a.itemSize,f=a.normalized,u=new c.constructor(l.length*h),d=0,g=0;for(let y=0,m=l.length;y<m;y++){a.isInterleavedBufferAttribute?d=l[y]*a.data.stride+a.offset:d=l[y]*h;for(let p=0;p<h;p++)u[g++]=c[d++]}return new un(u,h,f)}if(this.index===null)return console.warn("THREE.BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;let t=new n,i=this.index.array,s=this.attributes;for(let a in s){let l=s[a],c=e(l,i);t.setAttribute(a,c)}let r=this.morphAttributes;for(let a in r){let l=[],c=r[a];for(let h=0,f=c.length;h<f;h++){let u=c[h],d=e(u,i);l.push(d)}t.morphAttributes[a]=l}t.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;for(let a=0,l=o.length;a<l;a++){let c=o[a];t.addGroup(c.start,c.count,c.materialIndex)}return t}toJSON(){let e={metadata:{version:4.6,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(e.uuid=this.uuid,e.type=this.type,this.name!==""&&(e.name=this.name),Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0){let l=this.parameters;for(let c in l)l[c]!==void 0&&(e[c]=l[c]);return e}e.data={attributes:{}};let t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});let i=this.attributes;for(let l in i){let c=i[l];e.data.attributes[l]=c.toJSON(e.data)}let s={},r=!1;for(let l in this.morphAttributes){let c=this.morphAttributes[l],h=[];for(let f=0,u=c.length;f<u;f++){let d=c[f];h.push(d.toJSON(e.data))}h.length>0&&(s[l]=h,r=!0)}r&&(e.data.morphAttributes=s,e.data.morphTargetsRelative=this.morphTargetsRelative);let o=this.groups;o.length>0&&(e.data.groups=JSON.parse(JSON.stringify(o)));let a=this.boundingSphere;return a!==null&&(e.data.boundingSphere={center:a.center.toArray(),radius:a.radius}),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let t={};this.name=e.name;let i=e.index;i!==null&&this.setIndex(i.clone(t));let s=e.attributes;for(let c in s){let h=s[c];this.setAttribute(c,h.clone(t))}let r=e.morphAttributes;for(let c in r){let h=[],f=r[c];for(let u=0,d=f.length;u<d;u++)h.push(f[u].clone(t));this.morphAttributes[c]=h}this.morphTargetsRelative=e.morphTargetsRelative;let o=e.groups;for(let c=0,h=o.length;c<h;c++){let f=o[c];this.addGroup(f.start,f.count,f.materialIndex)}let a=e.boundingBox;a!==null&&(this.boundingBox=a.clone());let l=e.boundingSphere;return l!==null&&(this.boundingSphere=l.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this}dispose(){this.dispatchEvent({type:"dispose"})}},Tf=new Mt,ds=new bs,ra=new pr,wf=new x,Ks=new x,$s=new x,js=new x,xc=new x,oa=new x,aa=new K,la=new K,ca=new K,Af=new x,Rf=new x,Cf=new x,ha=new x,ua=new x,tt=class extends en{constructor(e=new At,t=new qt){super(),this.isMesh=!0,this.type="Mesh",this.geometry=e,this.material=t,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0&&(this.morphTargetInfluences=e.morphTargetInfluences.slice()),e.morphTargetDictionary!==void 0&&(this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary)),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}getVertexPosition(e,t){let i=this.geometry,s=i.attributes.position,r=i.morphAttributes.position,o=i.morphTargetsRelative;t.fromBufferAttribute(s,e);let a=this.morphTargetInfluences;if(r&&a){oa.set(0,0,0);for(let l=0,c=r.length;l<c;l++){let h=a[l],f=r[l];h!==0&&(xc.fromBufferAttribute(f,e),o?oa.addScaledVector(xc,h):oa.addScaledVector(xc.sub(t),h))}t.add(oa)}return t}raycast(e,t){let i=this.geometry,s=this.material,r=this.matrixWorld;s!==void 0&&(i.boundingSphere===null&&i.computeBoundingSphere(),ra.copy(i.boundingSphere),ra.applyMatrix4(r),ds.copy(e.ray).recast(e.near),!(ra.containsPoint(ds.origin)===!1&&(ds.intersectSphere(ra,wf)===null||ds.origin.distanceToSquared(wf)>(e.far-e.near)**2))&&(Tf.copy(r).invert(),ds.copy(e.ray).applyMatrix4(Tf),!(i.boundingBox!==null&&ds.intersectsBox(i.boundingBox)===!1)&&this._computeIntersections(e,t,ds)))}_computeIntersections(e,t,i){let s,r=this.geometry,o=this.material,a=r.index,l=r.attributes.position,c=r.attributes.uv,h=r.attributes.uv1,f=r.attributes.normal,u=r.groups,d=r.drawRange;if(a!==null)if(Array.isArray(o))for(let g=0,y=u.length;g<y;g++){let m=u[g],p=o[m.materialIndex],b=Math.max(m.start,d.start),_=Math.min(a.count,Math.min(m.start+m.count,d.start+d.count));for(let M=b,C=_;M<C;M+=3){let w=a.getX(M),T=a.getX(M+1),z=a.getX(M+2);s=fa(this,p,e,i,c,h,f,w,T,z),s&&(s.faceIndex=Math.floor(M/3),s.face.materialIndex=m.materialIndex,t.push(s))}}else{let g=Math.max(0,d.start),y=Math.min(a.count,d.start+d.count);for(let m=g,p=y;m<p;m+=3){let b=a.getX(m),_=a.getX(m+1),M=a.getX(m+2);s=fa(this,o,e,i,c,h,f,b,_,M),s&&(s.faceIndex=Math.floor(m/3),t.push(s))}}else if(l!==void 0)if(Array.isArray(o))for(let g=0,y=u.length;g<y;g++){let m=u[g],p=o[m.materialIndex],b=Math.max(m.start,d.start),_=Math.min(l.count,Math.min(m.start+m.count,d.start+d.count));for(let M=b,C=_;M<C;M+=3){let w=M,T=M+1,z=M+2;s=fa(this,p,e,i,c,h,f,w,T,z),s&&(s.faceIndex=Math.floor(M/3),s.face.materialIndex=m.materialIndex,t.push(s))}}else{let g=Math.max(0,d.start),y=Math.min(l.count,d.start+d.count);for(let m=g,p=y;m<p;m+=3){let b=m,_=m+1,M=m+2;s=fa(this,o,e,i,c,h,f,b,_,M),s&&(s.faceIndex=Math.floor(m/3),t.push(s))}}}};function Mm(n,e,t,i,s,r,o,a){let l;if(e.side===Xt?l=i.intersectTriangle(o,r,s,!0,a):l=i.intersectTriangle(s,r,o,e.side===di,a),l===null)return null;ua.copy(a),ua.applyMatrix4(n.matrixWorld);let c=t.ray.origin.distanceTo(ua);return c<t.near||c>t.far?null:{distance:c,point:ua.clone(),object:n}}function fa(n,e,t,i,s,r,o,a,l,c){n.getVertexPosition(a,Ks),n.getVertexPosition(l,$s),n.getVertexPosition(c,js);let h=Mm(n,e,t,i,Ks,$s,js,ha);if(h){s&&(aa.fromBufferAttribute(s,a),la.fromBufferAttribute(s,l),ca.fromBufferAttribute(s,c),h.uv=_s.getInterpolation(ha,Ks,$s,js,aa,la,ca,new K)),r&&(aa.fromBufferAttribute(r,a),la.fromBufferAttribute(r,l),ca.fromBufferAttribute(r,c),h.uv1=_s.getInterpolation(ha,Ks,$s,js,aa,la,ca,new K),h.uv2=h.uv1),o&&(Af.fromBufferAttribute(o,a),Rf.fromBufferAttribute(o,l),Cf.fromBufferAttribute(o,c),h.normal=_s.getInterpolation(ha,Ks,$s,js,Af,Rf,Cf,new x),h.normal.dot(i.direction)>0&&h.normal.multiplyScalar(-1));let f={a,b:l,c,normal:new x,materialIndex:0};_s.getNormal(Ks,$s,js,f.normal),h.face=f}return h}var Vn=class n extends At{constructor(e=1,t=1,i=1,s=1,r=1,o=1){super(),this.type="BoxGeometry",this.parameters={width:e,height:t,depth:i,widthSegments:s,heightSegments:r,depthSegments:o};let a=this;s=Math.floor(s),r=Math.floor(r),o=Math.floor(o);let l=[],c=[],h=[],f=[],u=0,d=0;g("z","y","x",-1,-1,i,t,e,o,r,0),g("z","y","x",1,-1,i,t,-e,o,r,1),g("x","z","y",1,1,e,i,t,s,o,2),g("x","z","y",1,-1,e,i,-t,s,o,3),g("x","y","z",1,-1,e,t,i,s,r,4),g("x","y","z",-1,-1,e,t,-i,s,r,5),this.setIndex(l),this.setAttribute("position",new Ke(c,3)),this.setAttribute("normal",new Ke(h,3)),this.setAttribute("uv",new Ke(f,2));function g(y,m,p,b,_,M,C,w,T,z,E){let v=M/T,I=C/z,N=M/2,G=C/2,D=w/2,k=T+1,X=z+1,te=0,ee=0,$=new x;for(let ae=0;ae<X;ae++){let he=ae*I-G;for(let Ee=0;Ee<k;Ee++){let J=Ee*v-N;$[y]=J*b,$[m]=he*_,$[p]=D,c.push($.x,$.y,$.z),$[y]=0,$[m]=0,$[p]=w>0?1:-1,h.push($.x,$.y,$.z),f.push(Ee/T),f.push(1-ae/z),te+=1}}for(let ae=0;ae<z;ae++)for(let he=0;he<T;he++){let Ee=u+he+k*ae,J=u+he+k*(ae+1),le=u+(he+1)+k*(ae+1),Se=u+(he+1)+k*ae;l.push(Ee,J,Se),l.push(J,le,Se),ee+=6}a.addGroup(d,ee,E),d+=ee,u+=te}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.depth,e.widthSegments,e.heightSegments,e.depthSegments)}};function mr(n){let e={};for(let t in n){e[t]={};for(let i in n[t]){let s=n[t][i];s&&(s.isColor||s.isMatrix3||s.isMatrix4||s.isVector2||s.isVector3||s.isVector4||s.isTexture||s.isQuaternion)?s.isRenderTargetTexture?(console.warn("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),e[t][i]=null):e[t][i]=s.clone():Array.isArray(s)?e[t][i]=s.slice():e[t][i]=s}}return e}function _n(n){let e={};for(let t=0;t<n.length;t++){let i=mr(n[t]);for(let s in i)e[s]=i[s]}return e}function bm(n){let e=[];for(let t=0;t<n.length;t++)e.push(n[t].clone());return e}function wd(n){return n.getRenderTarget()===null?n.outputColorSpace:gt.workingColorSpace}var es={clone:mr,merge:_n},Em=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,Sm=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,Gt=class extends mi{constructor(e){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=Em,this.fragmentShader=Sm,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={derivatives:!1,fragDepth:!1,drawBuffers:!1,shaderTextureLOD:!1,clipCullDistance:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=mr(e.uniforms),this.uniformsGroups=bm(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this}toJSON(e){let t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(let s in this.uniforms){let o=this.uniforms[s].value;o&&o.isTexture?t.uniforms[s]={type:"t",value:o.toJSON(e).uuid}:o&&o.isColor?t.uniforms[s]={type:"c",value:o.getHex()}:o&&o.isVector2?t.uniforms[s]={type:"v2",value:o.toArray()}:o&&o.isVector3?t.uniforms[s]={type:"v3",value:o.toArray()}:o&&o.isVector4?t.uniforms[s]={type:"v4",value:o.toArray()}:o&&o.isMatrix3?t.uniforms[s]={type:"m3",value:o.toArray()}:o&&o.isMatrix4?t.uniforms[s]={type:"m4",value:o.toArray()}:t.uniforms[s]={value:o}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;let i={};for(let s in this.extensions)this.extensions[s]===!0&&(i[s]=!0);return Object.keys(i).length>0&&(t.extensions=i),t}},Ba=class extends en{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new Mt,this.projectionMatrix=new Mt,this.projectionMatrixInverse=new Mt,this.coordinateSystem=Ri}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorldInverse.copy(this.matrixWorld).invert()}updateWorldMatrix(e,t){super.updateWorldMatrix(e,t),this.matrixWorldInverse.copy(this.matrixWorld).invert()}clone(){return new this.constructor().copy(this)}},hn=class extends Ba{constructor(e=50,t=1,i=.1,s=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=e,this.zoom=1,this.near=i,this.far=s,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){let t=.5*this.getFilmHeight()/e;this.fov=oo*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){let e=Math.tan(jr*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return oo*2*Math.atan(Math.tan(jr*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}setViewOffset(e,t,i,s,r,o){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=this.near,t=e*Math.tan(jr*.5*this.fov)/this.zoom,i=2*t,s=this.aspect*i,r=-.5*s,o=this.view;if(this.view!==null&&this.view.enabled){let l=o.fullWidth,c=o.fullHeight;r+=o.offsetX*s/l,t-=o.offsetY*i/c,s*=o.width/l,i*=o.height/c}let a=this.filmOffset;a!==0&&(r+=e*a/this.getFilmWidth()),this.projectionMatrix.makePerspective(r,r+s,t,t-i,e,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}},Qs=-90,er=1,Wc=class extends en{constructor(e,t,i){super(),this.type="CubeCamera",this.renderTarget=i,this.coordinateSystem=null,this.activeMipmapLevel=0;let s=new hn(Qs,er,e,t);s.layers=this.layers,this.add(s);let r=new hn(Qs,er,e,t);r.layers=this.layers,this.add(r);let o=new hn(Qs,er,e,t);o.layers=this.layers,this.add(o);let a=new hn(Qs,er,e,t);a.layers=this.layers,this.add(a);let l=new hn(Qs,er,e,t);l.layers=this.layers,this.add(l);let c=new hn(Qs,er,e,t);c.layers=this.layers,this.add(c)}updateCoordinateSystem(){let e=this.coordinateSystem,t=this.children.concat(),[i,s,r,o,a,l]=t;for(let c of t)this.remove(c);if(e===Ri)i.up.set(0,1,0),i.lookAt(1,0,0),s.up.set(0,1,0),s.lookAt(-1,0,0),r.up.set(0,0,-1),r.lookAt(0,1,0),o.up.set(0,0,1),o.lookAt(0,-1,0),a.up.set(0,1,0),a.lookAt(0,0,1),l.up.set(0,1,0),l.lookAt(0,0,-1);else if(e===Pa)i.up.set(0,-1,0),i.lookAt(-1,0,0),s.up.set(0,-1,0),s.lookAt(1,0,0),r.up.set(0,0,1),r.lookAt(0,1,0),o.up.set(0,0,-1),o.lookAt(0,-1,0),a.up.set(0,-1,0),a.lookAt(0,0,1),l.up.set(0,-1,0),l.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+e);for(let c of t)this.add(c),c.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();let{renderTarget:i,activeMipmapLevel:s}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());let[r,o,a,l,c,h]=this.children,f=e.getRenderTarget(),u=e.getActiveCubeFace(),d=e.getActiveMipmapLevel(),g=e.xr.enabled;e.xr.enabled=!1;let y=i.texture.generateMipmaps;i.texture.generateMipmaps=!1,e.setRenderTarget(i,0,s),e.render(t,r),e.setRenderTarget(i,1,s),e.render(t,o),e.setRenderTarget(i,2,s),e.render(t,a),e.setRenderTarget(i,3,s),e.render(t,l),e.setRenderTarget(i,4,s),e.render(t,c),i.texture.generateMipmaps=y,e.setRenderTarget(i,5,s),e.render(t,h),e.setRenderTarget(f,u,d),e.xr.enabled=g,i.texture.needsPMREMUpdate=!0}},ka=class extends Hn{constructor(e,t,i,s,r,o,a,l,c,h){e=e!==void 0?e:[],t=t!==void 0?t:ur,super(e,t,i,s,r,o,a,l,c,h),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}},Xc=class extends Qt{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;let i={width:e,height:e,depth:1},s=[i,i,i,i,i,i];t.encoding!==void 0&&(eo("THREE.WebGLCubeRenderTarget: option.encoding has been replaced by option.colorSpace."),t.colorSpace=t.encoding===Ms?zt:bn),this.texture=new ka(s,t.mapping,t.wrapS,t.wrapT,t.magFilter,t.minFilter,t.format,t.type,t.anisotropy,t.colorSpace),this.texture.isRenderTargetTexture=!0,this.texture.generateMipmaps=t.generateMipmaps!==void 0?t.generateMipmaps:!1,this.texture.minFilter=t.minFilter!==void 0?t.minFilter:kn}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;let i={uniforms:{tEquirect:{value:null}},vertexShader:`

				varying vec3 vWorldDirection;

				vec3 transformDirection( in vec3 dir, in mat4 matrix ) {

					return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );

				}

				void main() {

					vWorldDirection = transformDirection( position, modelMatrix );

					#include <begin_vertex>
					#include <project_vertex>

				}
			`,fragmentShader:`

				uniform sampler2D tEquirect;

				varying vec3 vWorldDirection;

				#include <common>

				void main() {

					vec3 direction = normalize( vWorldDirection );

					vec2 sampleUV = equirectUv( direction );

					gl_FragColor = texture2D( tEquirect, sampleUV );

				}
			`},s=new Vn(5,5,5),r=new Gt({name:"CubemapFromEquirect",uniforms:mr(i.uniforms),vertexShader:i.vertexShader,fragmentShader:i.fragmentShader,side:Xt,blending:ui});r.uniforms.tEquirect.value=t;let o=new tt(s,r),a=t.minFilter;return t.minFilter===ro&&(t.minFilter=kn),new Wc(1,10,this).update(e,o),t.minFilter=a,o.geometry.dispose(),o.material.dispose(),this}clear(e,t,i,s){let r=e.getRenderTarget();for(let o=0;o<6;o++)e.setRenderTarget(this,o),e.clear(t,i,s);e.setRenderTarget(r)}},Mc=new x,Tm=new x,wm=new ct,Ln=class{constructor(e=new x(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,i,s){return this.normal.set(e,t,i),this.constant=s,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,i){let s=Mc.subVectors(i,t).cross(Tm.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(s,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){let e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t){let i=e.delta(Mc),s=this.normal.dot(i);if(s===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;let r=-(e.start.dot(this.normal)+this.constant)/s;return r<0||r>1?null:t.copy(e.start).addScaledVector(i,r)}intersectsLine(e){let t=this.distanceToPoint(e.start),i=this.distanceToPoint(e.end);return t<0&&i>0||i<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){let i=t||wm.getNormalMatrix(e),s=this.coplanarPoint(Mc).applyMatrix4(e),r=this.normal.applyMatrix3(i).normalize();return this.constant=-s.dot(r),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}},ps=new pr,da=new x,lo=class{constructor(e=new Ln,t=new Ln,i=new Ln,s=new Ln,r=new Ln,o=new Ln){this.planes=[e,t,i,s,r,o]}set(e,t,i,s,r,o){let a=this.planes;return a[0].copy(e),a[1].copy(t),a[2].copy(i),a[3].copy(s),a[4].copy(r),a[5].copy(o),this}copy(e){let t=this.planes;for(let i=0;i<6;i++)t[i].copy(e.planes[i]);return this}setFromProjectionMatrix(e,t=Ri){let i=this.planes,s=e.elements,r=s[0],o=s[1],a=s[2],l=s[3],c=s[4],h=s[5],f=s[6],u=s[7],d=s[8],g=s[9],y=s[10],m=s[11],p=s[12],b=s[13],_=s[14],M=s[15];if(i[0].setComponents(l-r,u-c,m-d,M-p).normalize(),i[1].setComponents(l+r,u+c,m+d,M+p).normalize(),i[2].setComponents(l+o,u+h,m+g,M+b).normalize(),i[3].setComponents(l-o,u-h,m-g,M-b).normalize(),i[4].setComponents(l-a,u-f,m-y,M-_).normalize(),t===Ri)i[5].setComponents(l+a,u+f,m+y,M+_).normalize();else if(t===Pa)i[5].setComponents(a,f,y,_).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),ps.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{let t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),ps.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(ps)}intersectsSprite(e){return ps.center.set(0,0,0),ps.radius=.7071067811865476,ps.applyMatrix4(e.matrixWorld),this.intersectsSphere(ps)}intersectsSphere(e){let t=this.planes,i=e.center,s=-e.radius;for(let r=0;r<6;r++)if(t[r].distanceToPoint(i)<s)return!1;return!0}intersectsBox(e){let t=this.planes;for(let i=0;i<6;i++){let s=t[i];if(da.x=s.normal.x>0?e.max.x:e.min.x,da.y=s.normal.y>0?e.max.y:e.min.y,da.z=s.normal.z>0?e.max.z:e.min.z,s.distanceToPoint(da)<0)return!1}return!0}containsPoint(e){let t=this.planes;for(let i=0;i<6;i++)if(t[i].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}};function Ad(){let n=null,e=!1,t=null,i=null;function s(r,o){t(r,o),i=n.requestAnimationFrame(s)}return{start:function(){e!==!0&&t!==null&&(i=n.requestAnimationFrame(s),e=!0)},stop:function(){n.cancelAnimationFrame(i),e=!1},setAnimationLoop:function(r){t=r},setContext:function(r){n=r}}}function Am(n,e){let t=e.isWebGL2,i=new WeakMap;function s(c,h){let f=c.array,u=c.usage,d=f.byteLength,g=n.createBuffer();n.bindBuffer(h,g),n.bufferData(h,f,u),c.onUploadCallback();let y;if(f instanceof Float32Array)y=n.FLOAT;else if(f instanceof Uint16Array)if(c.isFloat16BufferAttribute)if(t)y=n.HALF_FLOAT;else throw new Error("THREE.WebGLAttributes: Usage of Float16BufferAttribute requires WebGL2.");else y=n.UNSIGNED_SHORT;else if(f instanceof Int16Array)y=n.SHORT;else if(f instanceof Uint32Array)y=n.UNSIGNED_INT;else if(f instanceof Int32Array)y=n.INT;else if(f instanceof Int8Array)y=n.BYTE;else if(f instanceof Uint8Array)y=n.UNSIGNED_BYTE;else if(f instanceof Uint8ClampedArray)y=n.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+f);return{buffer:g,type:y,bytesPerElement:f.BYTES_PER_ELEMENT,version:c.version,size:d}}function r(c,h,f){let u=h.array,d=h._updateRange,g=h.updateRanges;if(n.bindBuffer(f,c),d.count===-1&&g.length===0&&n.bufferSubData(f,0,u),g.length!==0){for(let y=0,m=g.length;y<m;y++){let p=g[y];t?n.bufferSubData(f,p.start*u.BYTES_PER_ELEMENT,u,p.start,p.count):n.bufferSubData(f,p.start*u.BYTES_PER_ELEMENT,u.subarray(p.start,p.start+p.count))}h.clearUpdateRanges()}d.count!==-1&&(t?n.bufferSubData(f,d.offset*u.BYTES_PER_ELEMENT,u,d.offset,d.count):n.bufferSubData(f,d.offset*u.BYTES_PER_ELEMENT,u.subarray(d.offset,d.offset+d.count)),d.count=-1),h.onUploadCallback()}function o(c){return c.isInterleavedBufferAttribute&&(c=c.data),i.get(c)}function a(c){c.isInterleavedBufferAttribute&&(c=c.data);let h=i.get(c);h&&(n.deleteBuffer(h.buffer),i.delete(c))}function l(c,h){if(c.isGLBufferAttribute){let u=i.get(c);(!u||u.version<c.version)&&i.set(c,{buffer:c.buffer,type:c.type,bytesPerElement:c.elementSize,version:c.version});return}c.isInterleavedBufferAttribute&&(c=c.data);let f=i.get(c);if(f===void 0)i.set(c,s(c,h));else if(f.version<c.version){if(f.size!==c.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");r(f.buffer,c,h),f.version=c.version}}return{get:o,remove:a,update:l}}var fn=class n extends At{constructor(e=1,t=1,i=1,s=1){super(),this.type="PlaneGeometry",this.parameters={width:e,height:t,widthSegments:i,heightSegments:s};let r=e/2,o=t/2,a=Math.floor(i),l=Math.floor(s),c=a+1,h=l+1,f=e/a,u=t/l,d=[],g=[],y=[],m=[];for(let p=0;p<h;p++){let b=p*u-o;for(let _=0;_<c;_++){let M=_*f-r;g.push(M,-b,0),y.push(0,0,1),m.push(_/a),m.push(1-p/l)}}for(let p=0;p<l;p++)for(let b=0;b<a;b++){let _=b+c*p,M=b+c*(p+1),C=b+1+c*(p+1),w=b+1+c*p;d.push(_,M,w),d.push(M,C,w)}this.setIndex(d),this.setAttribute("position",new Ke(g,3)),this.setAttribute("normal",new Ke(y,3)),this.setAttribute("uv",new Ke(m,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.widthSegments,e.heightSegments)}},Rm=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,Cm=`#ifdef USE_ALPHAHASH
	const float ALPHA_HASH_SCALE = 0.05;
	float hash2D( vec2 value ) {
		return fract( 1.0e4 * sin( 17.0 * value.x + 0.1 * value.y ) * ( 0.1 + abs( sin( 13.0 * value.y + value.x ) ) ) );
	}
	float hash3D( vec3 value ) {
		return hash2D( vec2( hash2D( value.xy ), value.z ) );
	}
	float getAlphaHashThreshold( vec3 position ) {
		float maxDeriv = max(
			length( dFdx( position.xyz ) ),
			length( dFdy( position.xyz ) )
		);
		float pixScale = 1.0 / ( ALPHA_HASH_SCALE * maxDeriv );
		vec2 pixScales = vec2(
			exp2( floor( log2( pixScale ) ) ),
			exp2( ceil( log2( pixScale ) ) )
		);
		vec2 alpha = vec2(
			hash3D( floor( pixScales.x * position.xyz ) ),
			hash3D( floor( pixScales.y * position.xyz ) )
		);
		float lerpFactor = fract( log2( pixScale ) );
		float x = ( 1.0 - lerpFactor ) * alpha.x + lerpFactor * alpha.y;
		float a = min( lerpFactor, 1.0 - lerpFactor );
		vec3 cases = vec3(
			x * x / ( 2.0 * a * ( 1.0 - a ) ),
			( x - 0.5 * a ) / ( 1.0 - a ),
			1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) )
		);
		float threshold = ( x < ( 1.0 - a ) )
			? ( ( x < a ) ? cases.x : cases.y )
			: cases.z;
		return clamp( threshold , 1.0e-6, 1.0 );
	}
#endif`,Pm=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,Im=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,Lm=`#ifdef USE_ALPHATEST
	if ( diffuseColor.a < alphaTest ) discard;
#endif`,Dm=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,Um=`#ifdef USE_AOMAP
	float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
	reflectedLight.indirectDiffuse *= ambientOcclusion;
	#if defined( USE_CLEARCOAT ) 
		clearcoatSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_SHEEN ) 
		sheenSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD )
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
	#endif
#endif`,Nm=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,Om=`#ifdef USE_BATCHING
	attribute float batchId;
	uniform highp sampler2D batchingTexture;
	mat4 getBatchingMatrix( const in float i ) {
		int size = textureSize( batchingTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( batchingTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( batchingTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( batchingTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( batchingTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
#endif`,Fm=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( batchId );
#endif`,zm=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,Bm=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,km=`float G_BlinnPhong_Implicit( ) {
	return 0.25;
}
float D_BlinnPhong( const in float shininess, const in float dotNH ) {
	return RECIPROCAL_PI * ( shininess * 0.5 + 1.0 ) * pow( dotNH, shininess );
}
vec3 BRDF_BlinnPhong( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float shininess ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( specularColor, 1.0, dotVH );
	float G = G_BlinnPhong_Implicit( );
	float D = D_BlinnPhong( shininess, dotNH );
	return F * ( G * D );
} // validated`,Hm=`#ifdef USE_IRIDESCENCE
	const mat3 XYZ_TO_REC709 = mat3(
		 3.2404542, -0.9692660,  0.0556434,
		-1.5371385,  1.8760108, -0.2040259,
		-0.4985314,  0.0415560,  1.0572252
	);
	vec3 Fresnel0ToIor( vec3 fresnel0 ) {
		vec3 sqrtF0 = sqrt( fresnel0 );
		return ( vec3( 1.0 ) + sqrtF0 ) / ( vec3( 1.0 ) - sqrtF0 );
	}
	vec3 IorToFresnel0( vec3 transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - vec3( incidentIor ) ) / ( transmittedIor + vec3( incidentIor ) ) );
	}
	float IorToFresnel0( float transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - incidentIor ) / ( transmittedIor + incidentIor ));
	}
	vec3 evalSensitivity( float OPD, vec3 shift ) {
		float phase = 2.0 * PI * OPD * 1.0e-9;
		vec3 val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );
		vec3 pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );
		vec3 var = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );
		vec3 xyz = val * sqrt( 2.0 * PI * var ) * cos( pos * phase + shift ) * exp( - pow2( phase ) * var );
		xyz.x += 9.7470e-14 * sqrt( 2.0 * PI * 4.5282e+09 ) * cos( 2.2399e+06 * phase + shift[ 0 ] ) * exp( - 4.5282e+09 * pow2( phase ) );
		xyz /= 1.0685e-7;
		vec3 rgb = XYZ_TO_REC709 * xyz;
		return rgb;
	}
	vec3 evalIridescence( float outsideIOR, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0 ) {
		vec3 I;
		float iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );
		float sinTheta2Sq = pow2( outsideIOR / iridescenceIOR ) * ( 1.0 - pow2( cosTheta1 ) );
		float cosTheta2Sq = 1.0 - sinTheta2Sq;
		if ( cosTheta2Sq < 0.0 ) {
			return vec3( 1.0 );
		}
		float cosTheta2 = sqrt( cosTheta2Sq );
		float R0 = IorToFresnel0( iridescenceIOR, outsideIOR );
		float R12 = F_Schlick( R0, 1.0, cosTheta1 );
		float T121 = 1.0 - R12;
		float phi12 = 0.0;
		if ( iridescenceIOR < outsideIOR ) phi12 = PI;
		float phi21 = PI - phi12;
		vec3 baseIOR = Fresnel0ToIor( clamp( baseF0, 0.0, 0.9999 ) );		vec3 R1 = IorToFresnel0( baseIOR, iridescenceIOR );
		vec3 R23 = F_Schlick( R1, 1.0, cosTheta2 );
		vec3 phi23 = vec3( 0.0 );
		if ( baseIOR[ 0 ] < iridescenceIOR ) phi23[ 0 ] = PI;
		if ( baseIOR[ 1 ] < iridescenceIOR ) phi23[ 1 ] = PI;
		if ( baseIOR[ 2 ] < iridescenceIOR ) phi23[ 2 ] = PI;
		float OPD = 2.0 * iridescenceIOR * thinFilmThickness * cosTheta2;
		vec3 phi = vec3( phi21 ) + phi23;
		vec3 R123 = clamp( R12 * R23, 1e-5, 0.9999 );
		vec3 r123 = sqrt( R123 );
		vec3 Rs = pow2( T121 ) * R23 / ( vec3( 1.0 ) - R123 );
		vec3 C0 = R12 + Rs;
		I = C0;
		vec3 Cm = Rs - T121;
		for ( int m = 1; m <= 2; ++ m ) {
			Cm *= r123;
			vec3 Sm = 2.0 * evalSensitivity( float( m ) * OPD, float( m ) * phi );
			I += Cm * Sm;
		}
		return max( I, vec3( 0.0 ) );
	}
#endif`,Vm=`#ifdef USE_BUMPMAP
	uniform sampler2D bumpMap;
	uniform float bumpScale;
	vec2 dHdxy_fwd() {
		vec2 dSTdx = dFdx( vBumpMapUv );
		vec2 dSTdy = dFdy( vBumpMapUv );
		float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;
		float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;
		float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;
		return vec2( dBx, dBy );
	}
	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
		vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
		vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
		vec3 vN = surf_norm;
		vec3 R1 = cross( vSigmaY, vN );
		vec3 R2 = cross( vN, vSigmaX );
		float fDet = dot( vSigmaX, R1 ) * faceDirection;
		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
		return normalize( abs( fDet ) * surf_norm - vGrad );
	}
#endif`,Gm=`#if NUM_CLIPPING_PLANES > 0
	vec4 plane;
	#pragma unroll_loop_start
	for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
		plane = clippingPlanes[ i ];
		if ( dot( vClipPosition, plane.xyz ) > plane.w ) discard;
	}
	#pragma unroll_loop_end
	#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
		bool clipped = true;
		#pragma unroll_loop_start
		for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			clipped = ( dot( vClipPosition, plane.xyz ) > plane.w ) && clipped;
		}
		#pragma unroll_loop_end
		if ( clipped ) discard;
	#endif
#endif`,Wm=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,Xm=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,qm=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,Ym=`#if defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#elif defined( USE_COLOR )
	diffuseColor.rgb *= vColor;
#endif`,Zm=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR )
	varying vec3 vColor;
#endif`,Jm=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
	varying vec3 vColor;
#endif`,Km=`#if defined( USE_COLOR_ALPHA )
	vColor = vec4( 1.0 );
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
	vColor = vec3( 1.0 );
#endif
#ifdef USE_COLOR
	vColor *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.xyz *= instanceColor.xyz;
#endif`,$m=`#define PI 3.141592653589793
#define PI2 6.283185307179586
#define PI_HALF 1.5707963267948966
#define RECIPROCAL_PI 0.3183098861837907
#define RECIPROCAL_PI2 0.15915494309189535
#define EPSILON 1e-6
#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
#define whiteComplement( a ) ( 1.0 - saturate( a ) )
float pow2( const in float x ) { return x*x; }
vec3 pow2( const in vec3 x ) { return x*x; }
float pow3( const in float x ) { return x*x*x; }
float pow4( const in float x ) { float x2 = x*x; return x2*x2; }
float max3( const in vec3 v ) { return max( max( v.x, v.y ), v.z ); }
float average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }
highp float rand( const in vec2 uv ) {
	const highp float a = 12.9898, b = 78.233, c = 43758.5453;
	highp float dt = dot( uv.xy, vec2( a,b ) ), sn = mod( dt, PI );
	return fract( sin( sn ) * c );
}
#ifdef HIGH_PRECISION
	float precisionSafeLength( vec3 v ) { return length( v ); }
#else
	float precisionSafeLength( vec3 v ) {
		float maxComponent = max3( abs( v ) );
		return length( v / maxComponent ) * maxComponent;
	}
#endif
struct IncidentLight {
	vec3 color;
	vec3 direction;
	bool visible;
};
struct ReflectedLight {
	vec3 directDiffuse;
	vec3 directSpecular;
	vec3 indirectDiffuse;
	vec3 indirectSpecular;
};
#ifdef USE_ALPHAHASH
	varying vec3 vPosition;
#endif
vec3 transformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );
}
vec3 inverseTransformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( vec4( dir, 0.0 ) * matrix ).xyz );
}
mat3 transposeMat3( const in mat3 m ) {
	mat3 tmp;
	tmp[ 0 ] = vec3( m[ 0 ].x, m[ 1 ].x, m[ 2 ].x );
	tmp[ 1 ] = vec3( m[ 0 ].y, m[ 1 ].y, m[ 2 ].y );
	tmp[ 2 ] = vec3( m[ 0 ].z, m[ 1 ].z, m[ 2 ].z );
	return tmp;
}
float luminance( const in vec3 rgb ) {
	const vec3 weights = vec3( 0.2126729, 0.7151522, 0.0721750 );
	return dot( weights, rgb );
}
bool isPerspectiveMatrix( mat4 m ) {
	return m[ 2 ][ 3 ] == - 1.0;
}
vec2 equirectUv( in vec3 dir ) {
	float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;
	float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;
	return vec2( u, v );
}
vec3 BRDF_Lambert( const in vec3 diffuseColor ) {
	return RECIPROCAL_PI * diffuseColor;
}
vec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
}
float F_Schlick( const in float f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
} // validated`,jm=`#ifdef ENVMAP_TYPE_CUBE_UV
	#define cubeUV_minMipLevel 4.0
	#define cubeUV_minTileSize 16.0
	float getFace( vec3 direction ) {
		vec3 absDirection = abs( direction );
		float face = - 1.0;
		if ( absDirection.x > absDirection.z ) {
			if ( absDirection.x > absDirection.y )
				face = direction.x > 0.0 ? 0.0 : 3.0;
			else
				face = direction.y > 0.0 ? 1.0 : 4.0;
		} else {
			if ( absDirection.z > absDirection.y )
				face = direction.z > 0.0 ? 2.0 : 5.0;
			else
				face = direction.y > 0.0 ? 1.0 : 4.0;
		}
		return face;
	}
	vec2 getUV( vec3 direction, float face ) {
		vec2 uv;
		if ( face == 0.0 ) {
			uv = vec2( direction.z, direction.y ) / abs( direction.x );
		} else if ( face == 1.0 ) {
			uv = vec2( - direction.x, - direction.z ) / abs( direction.y );
		} else if ( face == 2.0 ) {
			uv = vec2( - direction.x, direction.y ) / abs( direction.z );
		} else if ( face == 3.0 ) {
			uv = vec2( - direction.z, direction.y ) / abs( direction.x );
		} else if ( face == 4.0 ) {
			uv = vec2( - direction.x, direction.z ) / abs( direction.y );
		} else {
			uv = vec2( direction.x, direction.y ) / abs( direction.z );
		}
		return 0.5 * ( uv + 1.0 );
	}
	vec3 bilinearCubeUV( sampler2D envMap, vec3 direction, float mipInt ) {
		float face = getFace( direction );
		float filterInt = max( cubeUV_minMipLevel - mipInt, 0.0 );
		mipInt = max( mipInt, cubeUV_minMipLevel );
		float faceSize = exp2( mipInt );
		highp vec2 uv = getUV( direction, face ) * ( faceSize - 2.0 ) + 1.0;
		if ( face > 2.0 ) {
			uv.y += faceSize;
			face -= 3.0;
		}
		uv.x += face * faceSize;
		uv.x += filterInt * 3.0 * cubeUV_minTileSize;
		uv.y += 4.0 * ( exp2( CUBEUV_MAX_MIP ) - faceSize );
		uv.x *= CUBEUV_TEXEL_WIDTH;
		uv.y *= CUBEUV_TEXEL_HEIGHT;
		#ifdef texture2DGradEXT
			return texture2DGradEXT( envMap, uv, vec2( 0.0 ), vec2( 0.0 ) ).rgb;
		#else
			return texture2D( envMap, uv ).rgb;
		#endif
	}
	#define cubeUV_r0 1.0
	#define cubeUV_m0 - 2.0
	#define cubeUV_r1 0.8
	#define cubeUV_m1 - 1.0
	#define cubeUV_r4 0.4
	#define cubeUV_m4 2.0
	#define cubeUV_r5 0.305
	#define cubeUV_m5 3.0
	#define cubeUV_r6 0.21
	#define cubeUV_m6 4.0
	float roughnessToMip( float roughness ) {
		float mip = 0.0;
		if ( roughness >= cubeUV_r1 ) {
			mip = ( cubeUV_r0 - roughness ) * ( cubeUV_m1 - cubeUV_m0 ) / ( cubeUV_r0 - cubeUV_r1 ) + cubeUV_m0;
		} else if ( roughness >= cubeUV_r4 ) {
			mip = ( cubeUV_r1 - roughness ) * ( cubeUV_m4 - cubeUV_m1 ) / ( cubeUV_r1 - cubeUV_r4 ) + cubeUV_m1;
		} else if ( roughness >= cubeUV_r5 ) {
			mip = ( cubeUV_r4 - roughness ) * ( cubeUV_m5 - cubeUV_m4 ) / ( cubeUV_r4 - cubeUV_r5 ) + cubeUV_m4;
		} else if ( roughness >= cubeUV_r6 ) {
			mip = ( cubeUV_r5 - roughness ) * ( cubeUV_m6 - cubeUV_m5 ) / ( cubeUV_r5 - cubeUV_r6 ) + cubeUV_m5;
		} else {
			mip = - 2.0 * log2( 1.16 * roughness );		}
		return mip;
	}
	vec4 textureCubeUV( sampler2D envMap, vec3 sampleDir, float roughness ) {
		float mip = clamp( roughnessToMip( roughness ), cubeUV_m0, CUBEUV_MAX_MIP );
		float mipF = fract( mip );
		float mipInt = floor( mip );
		vec3 color0 = bilinearCubeUV( envMap, sampleDir, mipInt );
		if ( mipF == 0.0 ) {
			return vec4( color0, 1.0 );
		} else {
			vec3 color1 = bilinearCubeUV( envMap, sampleDir, mipInt + 1.0 );
			return vec4( mix( color0, color1, mipF ), 1.0 );
		}
	}
#endif`,Qm=`vec3 transformedNormal = objectNormal;
#ifdef USE_TANGENT
	vec3 transformedTangent = objectTangent;
#endif
#ifdef USE_BATCHING
	mat3 bm = mat3( batchingMatrix );
	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );
	transformedNormal = bm * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = bm * transformedTangent;
	#endif
#endif
#ifdef USE_INSTANCING
	mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = im * transformedTangent;
	#endif
#endif
transformedNormal = normalMatrix * transformedNormal;
#ifdef FLIP_SIDED
	transformedNormal = - transformedNormal;
#endif
#ifdef USE_TANGENT
	transformedTangent = ( modelViewMatrix * vec4( transformedTangent, 0.0 ) ).xyz;
	#ifdef FLIP_SIDED
		transformedTangent = - transformedTangent;
	#endif
#endif`,eg=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,tg=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,ng=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,ig=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,sg="gl_FragColor = linearToOutputTexel( gl_FragColor );",rg=`
const mat3 LINEAR_SRGB_TO_LINEAR_DISPLAY_P3 = mat3(
	vec3( 0.8224621, 0.177538, 0.0 ),
	vec3( 0.0331941, 0.9668058, 0.0 ),
	vec3( 0.0170827, 0.0723974, 0.9105199 )
);
const mat3 LINEAR_DISPLAY_P3_TO_LINEAR_SRGB = mat3(
	vec3( 1.2249401, - 0.2249404, 0.0 ),
	vec3( - 0.0420569, 1.0420571, 0.0 ),
	vec3( - 0.0196376, - 0.0786361, 1.0982735 )
);
vec4 LinearSRGBToLinearDisplayP3( in vec4 value ) {
	return vec4( value.rgb * LINEAR_SRGB_TO_LINEAR_DISPLAY_P3, value.a );
}
vec4 LinearDisplayP3ToLinearSRGB( in vec4 value ) {
	return vec4( value.rgb * LINEAR_DISPLAY_P3_TO_LINEAR_SRGB, value.a );
}
vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}
vec4 LinearToLinear( in vec4 value ) {
	return value;
}
vec4 LinearTosRGB( in vec4 value ) {
	return sRGBTransferOETF( value );
}`,og=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vec3 cameraToFrag;
		if ( isOrthographic ) {
			cameraToFrag = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToFrag = normalize( vWorldPosition - cameraPosition );
		}
		vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vec3 reflectVec = reflect( cameraToFrag, worldNormal );
		#else
			vec3 reflectVec = refract( cameraToFrag, worldNormal, refractionRatio );
		#endif
	#else
		vec3 reflectVec = vReflect;
	#endif
	#ifdef ENVMAP_TYPE_CUBE
		vec4 envColor = textureCube( envMap, vec3( flipEnvMap * reflectVec.x, reflectVec.yz ) );
	#else
		vec4 envColor = vec4( 0.0 );
	#endif
	#ifdef ENVMAP_BLENDING_MULTIPLY
		outgoingLight = mix( outgoingLight, outgoingLight * envColor.xyz, specularStrength * reflectivity );
	#elif defined( ENVMAP_BLENDING_MIX )
		outgoingLight = mix( outgoingLight, envColor.xyz, specularStrength * reflectivity );
	#elif defined( ENVMAP_BLENDING_ADD )
		outgoingLight += envColor.xyz * specularStrength * reflectivity;
	#endif
#endif`,ag=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform float flipEnvMap;
	#ifdef ENVMAP_TYPE_CUBE
		uniform samplerCube envMap;
	#else
		uniform sampler2D envMap;
	#endif
	
#endif`,lg=`#ifdef USE_ENVMAP
	uniform float reflectivity;
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		varying vec3 vWorldPosition;
		uniform float refractionRatio;
	#else
		varying vec3 vReflect;
	#endif
#endif`,cg=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,hg=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vWorldPosition = worldPosition.xyz;
	#else
		vec3 cameraToVertex;
		if ( isOrthographic ) {
			cameraToVertex = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToVertex = normalize( worldPosition.xyz - cameraPosition );
		}
		vec3 worldNormal = inverseTransformDirection( transformedNormal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vReflect = reflect( cameraToVertex, worldNormal );
		#else
			vReflect = refract( cameraToVertex, worldNormal, refractionRatio );
		#endif
	#endif
#endif`,ug=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,fg=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,dg=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,pg=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,mg=`#ifdef USE_GRADIENTMAP
	uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
	#ifdef USE_GRADIENTMAP
		return vec3( texture2D( gradientMap, coord ).r );
	#else
		vec2 fw = fwidth( coord ) * 0.5;
		return mix( vec3( 0.7 ), vec3( 1.0 ), smoothstep( 0.7 - fw.x, 0.7 + fw.x, coord.x ) );
	#endif
}`,gg=`#ifdef USE_LIGHTMAP
	vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
	vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
	reflectedLight.indirectDiffuse += lightMapIrradiance;
#endif`,yg=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,_g=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,vg=`varying vec3 vViewPosition;
struct LambertMaterial {
	vec3 diffuseColor;
	float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,xg=`uniform bool receiveShadow;
uniform vec3 ambientLightColor;
#if defined( USE_LIGHT_PROBES )
	uniform vec3 lightProbe[ 9 ];
#endif
vec3 shGetIrradianceAt( in vec3 normal, in vec3 shCoefficients[ 9 ] ) {
	float x = normal.x, y = normal.y, z = normal.z;
	vec3 result = shCoefficients[ 0 ] * 0.886227;
	result += shCoefficients[ 1 ] * 2.0 * 0.511664 * y;
	result += shCoefficients[ 2 ] * 2.0 * 0.511664 * z;
	result += shCoefficients[ 3 ] * 2.0 * 0.511664 * x;
	result += shCoefficients[ 4 ] * 2.0 * 0.429043 * x * y;
	result += shCoefficients[ 5 ] * 2.0 * 0.429043 * y * z;
	result += shCoefficients[ 6 ] * ( 0.743125 * z * z - 0.247708 );
	result += shCoefficients[ 7 ] * 2.0 * 0.429043 * x * z;
	result += shCoefficients[ 8 ] * 0.429043 * ( x * x - y * y );
	return result;
}
vec3 getLightProbeIrradiance( const in vec3 lightProbe[ 9 ], const in vec3 normal ) {
	vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
	vec3 irradiance = shGetIrradianceAt( worldNormal, lightProbe );
	return irradiance;
}
vec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {
	vec3 irradiance = ambientLightColor;
	return irradiance;
}
float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	#if defined ( LEGACY_LIGHTS )
		if ( cutoffDistance > 0.0 && decayExponent > 0.0 ) {
			return pow( saturate( - lightDistance / cutoffDistance + 1.0 ), decayExponent );
		}
		return 1.0;
	#else
		float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
		if ( cutoffDistance > 0.0 ) {
			distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
		}
		return distanceFalloff;
	#endif
}
float getSpotAttenuation( const in float coneCosine, const in float penumbraCosine, const in float angleCosine ) {
	return smoothstep( coneCosine, penumbraCosine, angleCosine );
}
#if NUM_DIR_LIGHTS > 0
	struct DirectionalLight {
		vec3 direction;
		vec3 color;
	};
	uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
	void getDirectionalLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {
		light.color = directionalLight.color;
		light.direction = directionalLight.direction;
		light.visible = true;
	}
#endif
#if NUM_POINT_LIGHTS > 0
	struct PointLight {
		vec3 position;
		vec3 color;
		float distance;
		float decay;
	};
	uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
	void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = pointLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float lightDistance = length( lVector );
		light.color = pointLight.color;
		light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
		light.visible = ( light.color != vec3( 0.0 ) );
	}
#endif
#if NUM_SPOT_LIGHTS > 0
	struct SpotLight {
		vec3 position;
		vec3 direction;
		vec3 color;
		float distance;
		float decay;
		float coneCos;
		float penumbraCos;
	};
	uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];
	void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = spotLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float angleCos = dot( light.direction, spotLight.direction );
		float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );
		if ( spotAttenuation > 0.0 ) {
			float lightDistance = length( lVector );
			light.color = spotLight.color * spotAttenuation;
			light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );
			light.visible = ( light.color != vec3( 0.0 ) );
		} else {
			light.color = vec3( 0.0 );
			light.visible = false;
		}
	}
#endif
#if NUM_RECT_AREA_LIGHTS > 0
	struct RectAreaLight {
		vec3 color;
		vec3 position;
		vec3 halfWidth;
		vec3 halfHeight;
	};
	uniform sampler2D ltc_1;	uniform sampler2D ltc_2;
	uniform RectAreaLight rectAreaLights[ NUM_RECT_AREA_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
	struct HemisphereLight {
		vec3 direction;
		vec3 skyColor;
		vec3 groundColor;
	};
	uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {
		float dotNL = dot( normal, hemiLight.direction );
		float hemiDiffuseWeight = 0.5 * dotNL + 0.5;
		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );
		return irradiance;
	}
#endif`,Mg=`#ifdef USE_ENVMAP
	vec3 getIBLIrradiance( const in vec3 normal ) {
		#ifdef ENVMAP_TYPE_CUBE_UV
			vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
			vec4 envMapColor = textureCubeUV( envMap, worldNormal, 1.0 );
			return PI * envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
		#ifdef ENVMAP_TYPE_CUBE_UV
			vec3 reflectVec = reflect( - viewDir, normal );
			reflectVec = normalize( mix( reflectVec, normal, roughness * roughness) );
			reflectVec = inverseTransformDirection( reflectVec, viewMatrix );
			vec4 envMapColor = textureCubeUV( envMap, reflectVec, roughness );
			return envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	#ifdef USE_ANISOTROPY
		vec3 getIBLAnisotropyRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
			#ifdef ENVMAP_TYPE_CUBE_UV
				vec3 bentNormal = cross( bitangent, viewDir );
				bentNormal = normalize( cross( bentNormal, bitangent ) );
				bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
				return getIBLRadiance( viewDir, bentNormal, roughness );
			#else
				return vec3( 0.0 );
			#endif
		}
	#endif
#endif`,bg=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,Eg=`varying vec3 vViewPosition;
struct ToonMaterial {
	vec3 diffuseColor;
};
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Toon
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,Sg=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,Tg=`varying vec3 vViewPosition;
struct BlinnPhongMaterial {
	vec3 diffuseColor;
	vec3 specularColor;
	float specularShininess;
	float specularStrength;
};
void RE_Direct_BlinnPhong( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;
}
void RE_IndirectDiffuse_BlinnPhong( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_BlinnPhong
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,wg=`PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb * ( 1.0 - metalnessFactor );
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
material.roughness = max( roughnessFactor, 0.0525 );material.roughness += geometryRoughness;
material.roughness = min( material.roughness, 1.0 );
#ifdef IOR
	material.ior = ior;
	#ifdef USE_SPECULAR
		float specularIntensityFactor = specularIntensity;
		vec3 specularColorFactor = specularColor;
		#ifdef USE_SPECULAR_COLORMAP
			specularColorFactor *= texture2D( specularColorMap, vSpecularColorMapUv ).rgb;
		#endif
		#ifdef USE_SPECULAR_INTENSITYMAP
			specularIntensityFactor *= texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a;
		#endif
		material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );
	#else
		float specularIntensityFactor = 1.0;
		vec3 specularColorFactor = vec3( 1.0 );
		material.specularF90 = 1.0;
	#endif
	material.specularColor = mix( min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor, diffuseColor.rgb, metalnessFactor );
#else
	material.specularColor = mix( vec3( 0.04 ), diffuseColor.rgb, metalnessFactor );
	material.specularF90 = 1.0;
#endif
#ifdef USE_CLEARCOAT
	material.clearcoat = clearcoat;
	material.clearcoatRoughness = clearcoatRoughness;
	material.clearcoatF0 = vec3( 0.04 );
	material.clearcoatF90 = 1.0;
	#ifdef USE_CLEARCOATMAP
		material.clearcoat *= texture2D( clearcoatMap, vClearcoatMapUv ).x;
	#endif
	#ifdef USE_CLEARCOAT_ROUGHNESSMAP
		material.clearcoatRoughness *= texture2D( clearcoatRoughnessMap, vClearcoatRoughnessMapUv ).y;
	#endif
	material.clearcoat = saturate( material.clearcoat );	material.clearcoatRoughness = max( material.clearcoatRoughness, 0.0525 );
	material.clearcoatRoughness += geometryRoughness;
	material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
#endif
#ifdef USE_IRIDESCENCE
	material.iridescence = iridescence;
	material.iridescenceIOR = iridescenceIOR;
	#ifdef USE_IRIDESCENCEMAP
		material.iridescence *= texture2D( iridescenceMap, vIridescenceMapUv ).r;
	#endif
	#ifdef USE_IRIDESCENCE_THICKNESSMAP
		material.iridescenceThickness = (iridescenceThicknessMaximum - iridescenceThicknessMinimum) * texture2D( iridescenceThicknessMap, vIridescenceThicknessMapUv ).g + iridescenceThicknessMinimum;
	#else
		material.iridescenceThickness = iridescenceThicknessMaximum;
	#endif
#endif
#ifdef USE_SHEEN
	material.sheenColor = sheenColor;
	#ifdef USE_SHEEN_COLORMAP
		material.sheenColor *= texture2D( sheenColorMap, vSheenColorMapUv ).rgb;
	#endif
	material.sheenRoughness = clamp( sheenRoughness, 0.07, 1.0 );
	#ifdef USE_SHEEN_ROUGHNESSMAP
		material.sheenRoughness *= texture2D( sheenRoughnessMap, vSheenRoughnessMapUv ).a;
	#endif
#endif
#ifdef USE_ANISOTROPY
	#ifdef USE_ANISOTROPYMAP
		mat2 anisotropyMat = mat2( anisotropyVector.x, anisotropyVector.y, - anisotropyVector.y, anisotropyVector.x );
		vec3 anisotropyPolar = texture2D( anisotropyMap, vAnisotropyMapUv ).rgb;
		vec2 anisotropyV = anisotropyMat * normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) ) * anisotropyPolar.b;
	#else
		vec2 anisotropyV = anisotropyVector;
	#endif
	material.anisotropy = length( anisotropyV );
	if( material.anisotropy == 0.0 ) {
		anisotropyV = vec2( 1.0, 0.0 );
	} else {
		anisotropyV /= material.anisotropy;
		material.anisotropy = saturate( material.anisotropy );
	}
	material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );
	material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;
	material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;
#endif`,Ag=`struct PhysicalMaterial {
	vec3 diffuseColor;
	float roughness;
	vec3 specularColor;
	float specularF90;
	#ifdef USE_CLEARCOAT
		float clearcoat;
		float clearcoatRoughness;
		vec3 clearcoatF0;
		float clearcoatF90;
	#endif
	#ifdef USE_IRIDESCENCE
		float iridescence;
		float iridescenceIOR;
		float iridescenceThickness;
		vec3 iridescenceFresnel;
		vec3 iridescenceF0;
	#endif
	#ifdef USE_SHEEN
		vec3 sheenColor;
		float sheenRoughness;
	#endif
	#ifdef IOR
		float ior;
	#endif
	#ifdef USE_TRANSMISSION
		float transmission;
		float transmissionAlpha;
		float thickness;
		float attenuationDistance;
		vec3 attenuationColor;
	#endif
	#ifdef USE_ANISOTROPY
		float anisotropy;
		float alphaT;
		vec3 anisotropyT;
		vec3 anisotropyB;
	#endif
};
vec3 clearcoatSpecularDirect = vec3( 0.0 );
vec3 clearcoatSpecularIndirect = vec3( 0.0 );
vec3 sheenSpecularDirect = vec3( 0.0 );
vec3 sheenSpecularIndirect = vec3(0.0 );
vec3 Schlick_to_F0( const in vec3 f, const in float f90, const in float dotVH ) {
    float x = clamp( 1.0 - dotVH, 0.0, 1.0 );
    float x2 = x * x;
    float x5 = clamp( x * x2 * x2, 0.0, 0.9999 );
    return ( f - vec3( f90 ) * x5 ) / ( 1.0 - x5 );
}
float V_GGX_SmithCorrelated( const in float alpha, const in float dotNL, const in float dotNV ) {
	float a2 = pow2( alpha );
	float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );
	float gl = dotNV * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNL ) );
	return 0.5 / max( gv + gl, EPSILON );
}
float D_GGX( const in float alpha, const in float dotNH ) {
	float a2 = pow2( alpha );
	float denom = pow2( dotNH ) * ( a2 - 1.0 ) + 1.0;
	return RECIPROCAL_PI * a2 / pow2( denom );
}
#ifdef USE_ANISOTROPY
	float V_GGX_SmithCorrelated_Anisotropic( const in float alphaT, const in float alphaB, const in float dotTV, const in float dotBV, const in float dotTL, const in float dotBL, const in float dotNV, const in float dotNL ) {
		float gv = dotNL * length( vec3( alphaT * dotTV, alphaB * dotBV, dotNV ) );
		float gl = dotNV * length( vec3( alphaT * dotTL, alphaB * dotBL, dotNL ) );
		float v = 0.5 / ( gv + gl );
		return saturate(v);
	}
	float D_GGX_Anisotropic( const in float alphaT, const in float alphaB, const in float dotNH, const in float dotTH, const in float dotBH ) {
		float a2 = alphaT * alphaB;
		highp vec3 v = vec3( alphaB * dotTH, alphaT * dotBH, a2 * dotNH );
		highp float v2 = dot( v, v );
		float w2 = a2 / v2;
		return RECIPROCAL_PI * a2 * pow2 ( w2 );
	}
#endif
#ifdef USE_CLEARCOAT
	vec3 BRDF_GGX_Clearcoat( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material) {
		vec3 f0 = material.clearcoatF0;
		float f90 = material.clearcoatF90;
		float roughness = material.clearcoatRoughness;
		float alpha = pow2( roughness );
		vec3 halfDir = normalize( lightDir + viewDir );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float dotNH = saturate( dot( normal, halfDir ) );
		float dotVH = saturate( dot( viewDir, halfDir ) );
		vec3 F = F_Schlick( f0, f90, dotVH );
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
		return F * ( V * D );
	}
#endif
vec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 f0 = material.specularColor;
	float f90 = material.specularF90;
	float roughness = material.roughness;
	float alpha = pow2( roughness );
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( f0, f90, dotVH );
	#ifdef USE_IRIDESCENCE
		F = mix( F, material.iridescenceFresnel, material.iridescence );
	#endif
	#ifdef USE_ANISOTROPY
		float dotTL = dot( material.anisotropyT, lightDir );
		float dotTV = dot( material.anisotropyT, viewDir );
		float dotTH = dot( material.anisotropyT, halfDir );
		float dotBL = dot( material.anisotropyB, lightDir );
		float dotBV = dot( material.anisotropyB, viewDir );
		float dotBH = dot( material.anisotropyB, halfDir );
		float V = V_GGX_SmithCorrelated_Anisotropic( material.alphaT, alpha, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL );
		float D = D_GGX_Anisotropic( material.alphaT, alpha, dotNH, dotTH, dotBH );
	#else
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
	#endif
	return F * ( V * D );
}
vec2 LTC_Uv( const in vec3 N, const in vec3 V, const in float roughness ) {
	const float LUT_SIZE = 64.0;
	const float LUT_SCALE = ( LUT_SIZE - 1.0 ) / LUT_SIZE;
	const float LUT_BIAS = 0.5 / LUT_SIZE;
	float dotNV = saturate( dot( N, V ) );
	vec2 uv = vec2( roughness, sqrt( 1.0 - dotNV ) );
	uv = uv * LUT_SCALE + LUT_BIAS;
	return uv;
}
float LTC_ClippedSphereFormFactor( const in vec3 f ) {
	float l = length( f );
	return max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );
}
vec3 LTC_EdgeVectorFormFactor( const in vec3 v1, const in vec3 v2 ) {
	float x = dot( v1, v2 );
	float y = abs( x );
	float a = 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y;
	float b = 3.4175940 + ( 4.1616724 + y ) * y;
	float v = a / b;
	float theta_sintheta = ( x > 0.0 ) ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v;
	return cross( v1, v2 ) * theta_sintheta;
}
vec3 LTC_Evaluate( const in vec3 N, const in vec3 V, const in vec3 P, const in mat3 mInv, const in vec3 rectCoords[ 4 ] ) {
	vec3 v1 = rectCoords[ 1 ] - rectCoords[ 0 ];
	vec3 v2 = rectCoords[ 3 ] - rectCoords[ 0 ];
	vec3 lightNormal = cross( v1, v2 );
	if( dot( lightNormal, P - rectCoords[ 0 ] ) < 0.0 ) return vec3( 0.0 );
	vec3 T1, T2;
	T1 = normalize( V - N * dot( V, N ) );
	T2 = - cross( N, T1 );
	mat3 mat = mInv * transposeMat3( mat3( T1, T2, N ) );
	vec3 coords[ 4 ];
	coords[ 0 ] = mat * ( rectCoords[ 0 ] - P );
	coords[ 1 ] = mat * ( rectCoords[ 1 ] - P );
	coords[ 2 ] = mat * ( rectCoords[ 2 ] - P );
	coords[ 3 ] = mat * ( rectCoords[ 3 ] - P );
	coords[ 0 ] = normalize( coords[ 0 ] );
	coords[ 1 ] = normalize( coords[ 1 ] );
	coords[ 2 ] = normalize( coords[ 2 ] );
	coords[ 3 ] = normalize( coords[ 3 ] );
	vec3 vectorFormFactor = vec3( 0.0 );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 0 ], coords[ 1 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 1 ], coords[ 2 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 2 ], coords[ 3 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 3 ], coords[ 0 ] );
	float result = LTC_ClippedSphereFormFactor( vectorFormFactor );
	return vec3( result );
}
#if defined( USE_SHEEN )
float D_Charlie( float roughness, float dotNH ) {
	float alpha = pow2( roughness );
	float invAlpha = 1.0 / alpha;
	float cos2h = dotNH * dotNH;
	float sin2h = max( 1.0 - cos2h, 0.0078125 );
	return ( 2.0 + invAlpha ) * pow( sin2h, invAlpha * 0.5 ) / ( 2.0 * PI );
}
float V_Neubelt( float dotNV, float dotNL ) {
	return saturate( 1.0 / ( 4.0 * ( dotNL + dotNV - dotNL * dotNV ) ) );
}
vec3 BRDF_Sheen( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, vec3 sheenColor, const in float sheenRoughness ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float D = D_Charlie( sheenRoughness, dotNH );
	float V = V_Neubelt( dotNV, dotNL );
	return sheenColor * ( D * V );
}
#endif
float IBLSheenBRDF( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	float r2 = roughness * roughness;
	float a = roughness < 0.25 ? -339.2 * r2 + 161.4 * roughness - 25.9 : -8.48 * r2 + 14.3 * roughness - 9.95;
	float b = roughness < 0.25 ? 44.0 * r2 - 23.7 * roughness + 3.26 : 1.97 * r2 - 3.27 * roughness + 0.72;
	float DG = exp( a * dotNV + b ) + ( roughness < 0.25 ? 0.0 : 0.1 * ( roughness - 0.25 ) );
	return saturate( DG * RECIPROCAL_PI );
}
vec2 DFGApprox( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	const vec4 c0 = vec4( - 1, - 0.0275, - 0.572, 0.022 );
	const vec4 c1 = vec4( 1, 0.0425, 1.04, - 0.04 );
	vec4 r = roughness * c0 + c1;
	float a004 = min( r.x * r.x, exp2( - 9.28 * dotNV ) ) * r.x + r.y;
	vec2 fab = vec2( - 1.04, 1.04 ) * a004 + r.zw;
	return fab;
}
vec3 EnvironmentBRDF( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness ) {
	vec2 fab = DFGApprox( normal, viewDir, roughness );
	return specularColor * fab.x + specularF90 * fab.y;
}
#ifdef USE_IRIDESCENCE
void computeMultiscatteringIridescence( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float iridescence, const in vec3 iridescenceF0, const in float roughness, inout vec3 singleScatter, inout vec3 multiScatter ) {
#else
void computeMultiscattering( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness, inout vec3 singleScatter, inout vec3 multiScatter ) {
#endif
	vec2 fab = DFGApprox( normal, viewDir, roughness );
	#ifdef USE_IRIDESCENCE
		vec3 Fr = mix( specularColor, iridescenceF0, iridescence );
	#else
		vec3 Fr = specularColor;
	#endif
	vec3 FssEss = Fr * fab.x + specularF90 * fab.y;
	float Ess = fab.x + fab.y;
	float Ems = 1.0 - Ess;
	vec3 Favg = Fr + ( 1.0 - Fr ) * 0.047619;	vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );
	singleScatter += FssEss;
	multiScatter += Fms * Ems;
}
#if NUM_RECT_AREA_LIGHTS > 0
	void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
		vec3 normal = geometryNormal;
		vec3 viewDir = geometryViewDir;
		vec3 position = geometryPosition;
		vec3 lightPos = rectAreaLight.position;
		vec3 halfWidth = rectAreaLight.halfWidth;
		vec3 halfHeight = rectAreaLight.halfHeight;
		vec3 lightColor = rectAreaLight.color;
		float roughness = material.roughness;
		vec3 rectCoords[ 4 ];
		rectCoords[ 0 ] = lightPos + halfWidth - halfHeight;		rectCoords[ 1 ] = lightPos - halfWidth - halfHeight;
		rectCoords[ 2 ] = lightPos - halfWidth + halfHeight;
		rectCoords[ 3 ] = lightPos + halfWidth + halfHeight;
		vec2 uv = LTC_Uv( normal, viewDir, roughness );
		vec4 t1 = texture2D( ltc_1, uv );
		vec4 t2 = texture2D( ltc_2, uv );
		mat3 mInv = mat3(
			vec3( t1.x, 0, t1.y ),
			vec3(    0, 1,    0 ),
			vec3( t1.z, 0, t1.w )
		);
		vec3 fresnel = ( material.specularColor * t2.x + ( vec3( 1.0 ) - material.specularColor ) * t2.y );
		reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );
		reflectedLight.directDiffuse += lightColor * material.diffuseColor * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );
	}
#endif
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_CLEARCOAT
		float dotNLcc = saturate( dot( geometryClearcoatNormal, directLight.direction ) );
		vec3 ccIrradiance = dotNLcc * directLight.color;
		clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularDirect += irradiance * BRDF_Sheen( directLight.direction, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );
	#endif
	reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Physical( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularIndirect += irradiance * material.sheenColor * IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
	#endif
	vec3 singleScattering = vec3( 0.0 );
	vec3 multiScattering = vec3( 0.0 );
	vec3 cosineWeightedIrradiance = irradiance * RECIPROCAL_PI;
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.iridescence, material.iridescenceFresnel, material.roughness, singleScattering, multiScattering );
	#else
		computeMultiscattering( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.roughness, singleScattering, multiScattering );
	#endif
	vec3 totalScattering = singleScattering + multiScattering;
	vec3 diffuse = material.diffuseColor * ( 1.0 - max( max( totalScattering.r, totalScattering.g ), totalScattering.b ) );
	reflectedLight.indirectSpecular += radiance * singleScattering;
	reflectedLight.indirectSpecular += multiScattering * cosineWeightedIrradiance;
	reflectedLight.indirectDiffuse += diffuse * cosineWeightedIrradiance;
}
#define RE_Direct				RE_Direct_Physical
#define RE_Direct_RectArea		RE_Direct_RectArea_Physical
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Physical
#define RE_IndirectSpecular		RE_IndirectSpecular_Physical
float computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {
	return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
}`,Rg=`
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
#ifdef USE_IRIDESCENCE
	float dotNVi = saturate( dot( normal, geometryViewDir ) );
	if ( material.iridescenceThickness == 0.0 ) {
		material.iridescence = 0.0;
	} else {
		material.iridescence = saturate( material.iridescence );
	}
	if ( material.iridescence > 0.0 ) {
		material.iridescenceFresnel = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );
		material.iridescenceF0 = Schlick_to_F0( material.iridescenceFresnel, 1.0, dotNVi );
	}
#endif
IncidentLight directLight;
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	PointLight pointLight;
	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS )
		pointLightShadow = pointLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
	SpotLight spotLight;
	vec4 spotColor;
	vec3 spotLightCoord;
	bool inSpotLightMap;
	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
		spotLight = spotLights[ i ];
		getSpotLightInfo( spotLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#define SPOT_LIGHT_MAP_INDEX UNROLLED_LOOP_INDEX
		#elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		#define SPOT_LIGHT_MAP_INDEX NUM_SPOT_LIGHT_MAPS
		#else
		#define SPOT_LIGHT_MAP_INDEX ( UNROLLED_LOOP_INDEX - NUM_SPOT_LIGHT_SHADOWS + NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#endif
		#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )
			spotLightCoord = vSpotLightCoord[ i ].xyz / vSpotLightCoord[ i ].w;
			inSpotLightMap = all( lessThan( abs( spotLightCoord * 2. - 1. ), vec3( 1.0 ) ) );
			spotColor = texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy );
			directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;
		#endif
		#undef SPOT_LIGHT_MAP_INDEX
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		spotLightShadow = spotLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )
	RectAreaLight rectAreaLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {
		rectAreaLight = rectAreaLights[ i ];
		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if defined( RE_IndirectDiffuse )
	vec3 iblIrradiance = vec3( 0.0 );
	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	#if defined( USE_LIGHT_PROBES )
		irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );
	#endif
	#if ( NUM_HEMI_LIGHTS > 0 )
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
		}
		#pragma unroll_loop_end
	#endif
#endif
#if defined( RE_IndirectSpecular )
	vec3 radiance = vec3( 0.0 );
	vec3 clearcoatRadiance = vec3( 0.0 );
#endif`,Cg=`#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
		irradiance += lightMapIrradiance;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV )
		iblIrradiance += getIBLIrradiance( geometryNormal );
	#endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		radiance += getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,Pg=`#if defined( RE_IndirectDiffuse )
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,Ig=`#if defined( USE_LOGDEPTHBUF ) && defined( USE_LOGDEPTHBUF_EXT )
	gl_FragDepthEXT = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,Lg=`#if defined( USE_LOGDEPTHBUF ) && defined( USE_LOGDEPTHBUF_EXT )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,Dg=`#ifdef USE_LOGDEPTHBUF
	#ifdef USE_LOGDEPTHBUF_EXT
		varying float vFragDepth;
		varying float vIsPerspective;
	#else
		uniform float logDepthBufFC;
	#endif
#endif`,Ug=`#ifdef USE_LOGDEPTHBUF
	#ifdef USE_LOGDEPTHBUF_EXT
		vFragDepth = 1.0 + gl_Position.w;
		vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
	#else
		if ( isPerspectiveMatrix( projectionMatrix ) ) {
			gl_Position.z = log2( max( EPSILON, gl_Position.w + 1.0 ) ) * logDepthBufFC - 1.0;
			gl_Position.z *= gl_Position.w;
		}
	#endif
#endif`,Ng=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = vec4( mix( pow( sampledDiffuseColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), sampledDiffuseColor.rgb * 0.0773993808, vec3( lessThanEqual( sampledDiffuseColor.rgb, vec3( 0.04045 ) ) ) ), sampledDiffuseColor.w );
	
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,Og=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,Fg=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
	#if defined( USE_POINTS_UV )
		vec2 uv = vUv;
	#else
		vec2 uv = ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy;
	#endif
#endif
#ifdef USE_MAP
	diffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`,zg=`#if defined( USE_POINTS_UV )
	varying vec2 vUv;
#else
	#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
		uniform mat3 uvTransform;
	#endif
#endif
#ifdef USE_MAP
	uniform sampler2D map;
#endif
#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,Bg=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,kg=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,Hg=`#if defined( USE_MORPHCOLORS ) && defined( MORPHTARGETS_TEXTURE )
	vColor *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,Vg=`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	#ifdef MORPHTARGETS_TEXTURE
		for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
			if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
		}
	#else
		objectNormal += morphNormal0 * morphTargetInfluences[ 0 ];
		objectNormal += morphNormal1 * morphTargetInfluences[ 1 ];
		objectNormal += morphNormal2 * morphTargetInfluences[ 2 ];
		objectNormal += morphNormal3 * morphTargetInfluences[ 3 ];
	#endif
#endif`,Gg=`#ifdef USE_MORPHTARGETS
	uniform float morphTargetBaseInfluence;
	#ifdef MORPHTARGETS_TEXTURE
		uniform float morphTargetInfluences[ MORPHTARGETS_COUNT ];
		uniform sampler2DArray morphTargetsTexture;
		uniform ivec2 morphTargetsTextureSize;
		vec4 getMorph( const in int vertexIndex, const in int morphTargetIndex, const in int offset ) {
			int texelIndex = vertexIndex * MORPHTARGETS_TEXTURE_STRIDE + offset;
			int y = texelIndex / morphTargetsTextureSize.x;
			int x = texelIndex - y * morphTargetsTextureSize.x;
			ivec3 morphUV = ivec3( x, y, morphTargetIndex );
			return texelFetch( morphTargetsTexture, morphUV, 0 );
		}
	#else
		#ifndef USE_MORPHNORMALS
			uniform float morphTargetInfluences[ 8 ];
		#else
			uniform float morphTargetInfluences[ 4 ];
		#endif
	#endif
#endif`,Wg=`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	#ifdef MORPHTARGETS_TEXTURE
		for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
			if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
		}
	#else
		transformed += morphTarget0 * morphTargetInfluences[ 0 ];
		transformed += morphTarget1 * morphTargetInfluences[ 1 ];
		transformed += morphTarget2 * morphTargetInfluences[ 2 ];
		transformed += morphTarget3 * morphTargetInfluences[ 3 ];
		#ifndef USE_MORPHNORMALS
			transformed += morphTarget4 * morphTargetInfluences[ 4 ];
			transformed += morphTarget5 * morphTargetInfluences[ 5 ];
			transformed += morphTarget6 * morphTargetInfluences[ 6 ];
			transformed += morphTarget7 * morphTargetInfluences[ 7 ];
		#endif
	#endif
#endif`,Xg=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
#ifdef FLAT_SHADED
	vec3 fdx = dFdx( vViewPosition );
	vec3 fdy = dFdy( vViewPosition );
	vec3 normal = normalize( cross( fdx, fdy ) );
#else
	vec3 normal = normalize( vNormal );
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif
#endif
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )
	#ifdef USE_TANGENT
		mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn = getTangentFrame( - vViewPosition, normal,
		#if defined( USE_NORMALMAP )
			vNormalMapUv
		#elif defined( USE_CLEARCOAT_NORMALMAP )
			vClearcoatNormalMapUv
		#else
			vUv
		#endif
		);
	#endif
	#if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )
		tbn[0] *= faceDirection;
		tbn[1] *= faceDirection;
	#endif
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	#ifdef USE_TANGENT
		mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );
	#endif
	#if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )
		tbn2[0] *= faceDirection;
		tbn2[1] *= faceDirection;
	#endif
#endif
vec3 nonPerturbedNormal = normal;`,qg=`#ifdef USE_NORMALMAP_OBJECTSPACE
	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef FLIP_SIDED
		normal = - normal;
	#endif
	#ifdef DOUBLE_SIDED
		normal = normal * faceDirection;
	#endif
	normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif`,Yg=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,Zg=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,Jg=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
	#endif
#endif`,Kg=`#ifdef USE_NORMALMAP
	uniform sampler2D normalMap;
	uniform vec2 normalScale;
#endif
#ifdef USE_NORMALMAP_OBJECTSPACE
	uniform mat3 normalMatrix;
#endif
#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY ) )
	mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {
		vec3 q0 = dFdx( eye_pos.xyz );
		vec3 q1 = dFdy( eye_pos.xyz );
		vec2 st0 = dFdx( uv.st );
		vec2 st1 = dFdy( uv.st );
		vec3 N = surf_norm;
		vec3 q1perp = cross( q1, N );
		vec3 q0perp = cross( N, q0 );
		vec3 T = q1perp * st0.x + q0perp * st1.x;
		vec3 B = q1perp * st0.y + q0perp * st1.y;
		float det = max( dot( T, T ), dot( B, B ) );
		float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
		return mat3( T * scale, B * scale, N );
	}
#endif`,$g=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,jg=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,Qg=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,ey=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,ty=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,ny=`vec3 packNormalToRGB( const in vec3 normal ) {
	return normalize( normal ) * 0.5 + 0.5;
}
vec3 unpackRGBToNormal( const in vec3 rgb ) {
	return 2.0 * rgb.xyz - 1.0;
}
const float PackUpscale = 256. / 255.;const float UnpackDownscale = 255. / 256.;
const vec3 PackFactors = vec3( 256. * 256. * 256., 256. * 256., 256. );
const vec4 UnpackFactors = UnpackDownscale / vec4( PackFactors, 1. );
const float ShiftRight8 = 1. / 256.;
vec4 packDepthToRGBA( const in float v ) {
	vec4 r = vec4( fract( v * PackFactors ), v );
	r.yzw -= r.xyz * ShiftRight8;	return r * PackUpscale;
}
float unpackRGBAToDepth( const in vec4 v ) {
	return dot( v, UnpackFactors );
}
vec2 packDepthToRG( in highp float v ) {
	return packDepthToRGBA( v ).yx;
}
float unpackRGToDepth( const in highp vec2 v ) {
	return unpackRGBAToDepth( vec4( v.xy, 0.0, 0.0 ) );
}
vec4 pack2HalfToRGBA( vec2 v ) {
	vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );
	return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );
}
vec2 unpackRGBATo2Half( vec4 v ) {
	return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );
}
float viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {
	return ( viewZ + near ) / ( near - far );
}
float orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {
	return depth * ( near - far ) - near;
}
float viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {
	return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );
}
float perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {
	return ( near * far ) / ( ( far - near ) * depth - far );
}`,iy=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,sy=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,ry=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,oy=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,ay=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,ly=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,cy=`#if NUM_SPOT_LIGHT_COORDS > 0
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#if NUM_SPOT_LIGHT_MAPS > 0
	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		uniform sampler2D spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		struct SpotLightShadow {
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform sampler2D pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
	float texture2DCompare( sampler2D depths, vec2 uv, float compare ) {
		return step( compare, unpackRGBAToDepth( texture2D( depths, uv ) ) );
	}
	vec2 texture2DDistribution( sampler2D shadow, vec2 uv ) {
		return unpackRGBATo2Half( texture2D( shadow, uv ) );
	}
	float VSMShadow (sampler2D shadow, vec2 uv, float compare ){
		float occlusion = 1.0;
		vec2 distribution = texture2DDistribution( shadow, uv );
		float hard_shadow = step( compare , distribution.x );
		if (hard_shadow != 1.0 ) {
			float distance = compare - distribution.x ;
			float variance = max( 0.00000, distribution.y * distribution.y );
			float softness_probability = variance / (variance + distance * distance );			softness_probability = clamp( ( softness_probability - 0.3 ) / ( 0.95 - 0.3 ), 0.0, 1.0 );			occlusion = clamp( max( hard_shadow, softness_probability ), 0.0, 1.0 );
		}
		return occlusion;
	}
	float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
		float shadow = 1.0;
		shadowCoord.xyz /= shadowCoord.w;
		shadowCoord.z += shadowBias;
		bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
		bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
		if ( frustumTest ) {
		#if defined( SHADOWMAP_TYPE_PCF )
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
			float dx0 = - texelSize.x * shadowRadius;
			float dy0 = - texelSize.y * shadowRadius;
			float dx1 = + texelSize.x * shadowRadius;
			float dy1 = + texelSize.y * shadowRadius;
			float dx2 = dx0 / 2.0;
			float dy2 = dy0 / 2.0;
			float dx3 = dx1 / 2.0;
			float dy3 = dy1 / 2.0;
			shadow = (
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx0, dy0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx1, dy0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx2, dy2 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy2 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx3, dy2 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx0, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx2, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx3, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx1, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx2, dy3 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy3 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx3, dy3 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx0, dy1 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy1 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx1, dy1 ), shadowCoord.z )
			) * ( 1.0 / 17.0 );
		#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
			float dx = texelSize.x;
			float dy = texelSize.y;
			vec2 uv = shadowCoord.xy;
			vec2 f = fract( uv * shadowMapSize + 0.5 );
			uv -= f * texelSize;
			shadow = (
				texture2DCompare( shadowMap, uv, shadowCoord.z ) +
				texture2DCompare( shadowMap, uv + vec2( dx, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, uv + vec2( 0.0, dy ), shadowCoord.z ) +
				texture2DCompare( shadowMap, uv + texelSize, shadowCoord.z ) +
				mix( texture2DCompare( shadowMap, uv + vec2( -dx, 0.0 ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, 0.0 ), shadowCoord.z ),
					 f.x ) +
				mix( texture2DCompare( shadowMap, uv + vec2( -dx, dy ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, dy ), shadowCoord.z ),
					 f.x ) +
				mix( texture2DCompare( shadowMap, uv + vec2( 0.0, -dy ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( 0.0, 2.0 * dy ), shadowCoord.z ),
					 f.y ) +
				mix( texture2DCompare( shadowMap, uv + vec2( dx, -dy ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( dx, 2.0 * dy ), shadowCoord.z ),
					 f.y ) +
				mix( mix( texture2DCompare( shadowMap, uv + vec2( -dx, -dy ), shadowCoord.z ),
						  texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, -dy ), shadowCoord.z ),
						  f.x ),
					 mix( texture2DCompare( shadowMap, uv + vec2( -dx, 2.0 * dy ), shadowCoord.z ),
						  texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, 2.0 * dy ), shadowCoord.z ),
						  f.x ),
					 f.y )
			) * ( 1.0 / 9.0 );
		#elif defined( SHADOWMAP_TYPE_VSM )
			shadow = VSMShadow( shadowMap, shadowCoord.xy, shadowCoord.z );
		#else
			shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );
		#endif
		}
		return shadow;
	}
	vec2 cubeToUV( vec3 v, float texelSizeY ) {
		vec3 absV = abs( v );
		float scaleToCube = 1.0 / max( absV.x, max( absV.y, absV.z ) );
		absV *= scaleToCube;
		v *= scaleToCube * ( 1.0 - 2.0 * texelSizeY );
		vec2 planar = v.xy;
		float almostATexel = 1.5 * texelSizeY;
		float almostOne = 1.0 - almostATexel;
		if ( absV.z >= almostOne ) {
			if ( v.z > 0.0 )
				planar.x = 4.0 - v.x;
		} else if ( absV.x >= almostOne ) {
			float signX = sign( v.x );
			planar.x = v.z * signX + 2.0 * signX;
		} else if ( absV.y >= almostOne ) {
			float signY = sign( v.y );
			planar.x = v.x + 2.0 * signY + 2.0;
			planar.y = v.z * signY - 2.0;
		}
		return vec2( 0.125, 0.25 ) * planar + vec2( 0.375, 0.75 );
	}
	float getPointShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		vec2 texelSize = vec2( 1.0 ) / ( shadowMapSize * vec2( 4.0, 2.0 ) );
		vec3 lightToPosition = shadowCoord.xyz;
		float dp = ( length( lightToPosition ) - shadowCameraNear ) / ( shadowCameraFar - shadowCameraNear );		dp += shadowBias;
		vec3 bd3D = normalize( lightToPosition );
		#if defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_PCF_SOFT ) || defined( SHADOWMAP_TYPE_VSM )
			vec2 offset = vec2( - 1, 1 ) * shadowRadius * texelSize.y;
			return (
				texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xyy, texelSize.y ), dp ) +
				texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yyy, texelSize.y ), dp ) +
				texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xyx, texelSize.y ), dp ) +
				texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yyx, texelSize.y ), dp ) +
				texture2DCompare( shadowMap, cubeToUV( bd3D, texelSize.y ), dp ) +
				texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xxy, texelSize.y ), dp ) +
				texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yxy, texelSize.y ), dp ) +
				texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xxx, texelSize.y ), dp ) +
				texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yxx, texelSize.y ), dp )
			) * ( 1.0 / 9.0 );
		#else
			return texture2DCompare( shadowMap, cubeToUV( bd3D, texelSize.y ), dp );
		#endif
	}
#endif`,hy=`#if NUM_SPOT_LIGHT_COORDS > 0
	uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		struct SpotLightShadow {
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
#endif`,uy=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
	vec3 shadowWorldNormal = inverseTransformDirection( transformedNormal, viewMatrix );
	vec4 shadowWorldPosition;
#endif
#if defined( USE_SHADOWMAP )
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );
			vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * pointLightShadows[ i ].shadowNormalBias, 0 );
			vPointShadowCoord[ i ] = pointShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
		shadowWorldPosition = worldPosition;
		#if ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
			shadowWorldPosition.xyz += shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias;
		#endif
		vSpotLightCoord[ i ] = spotLightMatrix[ i ] * shadowWorldPosition;
	}
	#pragma unroll_loop_end
#endif`,fy=`float getShadowMask() {
	float shadow = 1.0;
	#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
		directionalLight = directionalLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
		spotLight = spotLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( spotShadowMap[ i ], spotLight.shadowMapSize, spotLight.shadowBias, spotLight.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
		pointLight = pointLightShadows[ i ];
		shadow *= receiveShadow ? getPointShadow( pointShadowMap[ i ], pointLight.shadowMapSize, pointLight.shadowBias, pointLight.shadowRadius, vPointShadowCoord[ i ], pointLight.shadowCameraNear, pointLight.shadowCameraFar ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#endif
	return shadow;
}`,dy=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,py=`#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform highp sampler2D boneTexture;
	mat4 getBoneMatrix( const in float i ) {
		int size = textureSize( boneTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
#endif`,my=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,gy=`#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#endif`,yy=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,_y=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,vy=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,xy=`#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
uniform float toneMappingExposure;
vec3 LinearToneMapping( vec3 color ) {
	return saturate( toneMappingExposure * color );
}
vec3 ReinhardToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	return saturate( color / ( vec3( 1.0 ) + color ) );
}
vec3 OptimizedCineonToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	color = max( vec3( 0.0 ), color - 0.004 );
	return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );
}
vec3 RRTAndODTFit( vec3 v ) {
	vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
	vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
	return a / b;
}
vec3 ACESFilmicToneMapping( vec3 color ) {
	const mat3 ACESInputMat = mat3(
		vec3( 0.59719, 0.07600, 0.02840 ),		vec3( 0.35458, 0.90834, 0.13383 ),
		vec3( 0.04823, 0.01566, 0.83777 )
	);
	const mat3 ACESOutputMat = mat3(
		vec3(  1.60475, -0.10208, -0.00327 ),		vec3( -0.53108,  1.10813, -0.07276 ),
		vec3( -0.07367, -0.00605,  1.07602 )
	);
	color *= toneMappingExposure / 0.6;
	color = ACESInputMat * color;
	color = RRTAndODTFit( color );
	color = ACESOutputMat * color;
	return saturate( color );
}
const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
	vec3( 1.6605, - 0.1246, - 0.0182 ),
	vec3( - 0.5876, 1.1329, - 0.1006 ),
	vec3( - 0.0728, - 0.0083, 1.1187 )
);
const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
	vec3( 0.6274, 0.0691, 0.0164 ),
	vec3( 0.3293, 0.9195, 0.0880 ),
	vec3( 0.0433, 0.0113, 0.8956 )
);
vec3 agxDefaultContrastApprox( vec3 x ) {
	vec3 x2 = x * x;
	vec3 x4 = x2 * x2;
	return + 15.5 * x4 * x2
		- 40.14 * x4 * x
		+ 31.96 * x4
		- 6.868 * x2 * x
		+ 0.4298 * x2
		+ 0.1191 * x
		- 0.00232;
}
vec3 AgXToneMapping( vec3 color ) {
	const mat3 AgXInsetMatrix = mat3(
		vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
		vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
		vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
	);
	const mat3 AgXOutsetMatrix = mat3(
		vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
		vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
		vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
	);
	const float AgxMinEv = - 12.47393;	const float AgxMaxEv = 4.026069;
	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
	color *= toneMappingExposure;
	color = AgXInsetMatrix * color;
	color = max( color, 1e-10 );	color = log2( color );
	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
	color = clamp( color, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );
	color = AgXOutsetMatrix * color;
	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	return color;
}
vec3 CustomToneMapping( vec3 color ) { return color; }`,My=`#ifdef USE_TRANSMISSION
	material.transmission = transmission;
	material.transmissionAlpha = 1.0;
	material.thickness = thickness;
	material.attenuationDistance = attenuationDistance;
	material.attenuationColor = attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		material.transmission *= texture2D( transmissionMap, vTransmissionMapUv ).r;
	#endif
	#ifdef USE_THICKNESSMAP
		material.thickness *= texture2D( thicknessMap, vThicknessMapUv ).g;
	#endif
	vec3 pos = vWorldPosition;
	vec3 v = normalize( cameraPosition - pos );
	vec3 n = inverseTransformDirection( normal, viewMatrix );
	vec4 transmitted = getIBLVolumeRefraction(
		n, v, material.roughness, material.diffuseColor, material.specularColor, material.specularF90,
		pos, modelMatrix, viewMatrix, projectionMatrix, material.ior, material.thickness,
		material.attenuationColor, material.attenuationDistance );
	material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
	totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );
#endif`,by=`#ifdef USE_TRANSMISSION
	uniform float transmission;
	uniform float thickness;
	uniform float attenuationDistance;
	uniform vec3 attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		uniform sampler2D transmissionMap;
	#endif
	#ifdef USE_THICKNESSMAP
		uniform sampler2D thicknessMap;
	#endif
	uniform vec2 transmissionSamplerSize;
	uniform sampler2D transmissionSamplerMap;
	uniform mat4 modelMatrix;
	uniform mat4 projectionMatrix;
	varying vec3 vWorldPosition;
	float w0( float a ) {
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - a + 3.0 ) - 3.0 ) + 1.0 );
	}
	float w1( float a ) {
		return ( 1.0 / 6.0 ) * ( a *  a * ( 3.0 * a - 6.0 ) + 4.0 );
	}
	float w2( float a ){
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - 3.0 * a + 3.0 ) + 3.0 ) + 1.0 );
	}
	float w3( float a ) {
		return ( 1.0 / 6.0 ) * ( a * a * a );
	}
	float g0( float a ) {
		return w0( a ) + w1( a );
	}
	float g1( float a ) {
		return w2( a ) + w3( a );
	}
	float h0( float a ) {
		return - 1.0 + w1( a ) / ( w0( a ) + w1( a ) );
	}
	float h1( float a ) {
		return 1.0 + w3( a ) / ( w2( a ) + w3( a ) );
	}
	vec4 bicubic( sampler2D tex, vec2 uv, vec4 texelSize, float lod ) {
		uv = uv * texelSize.zw + 0.5;
		vec2 iuv = floor( uv );
		vec2 fuv = fract( uv );
		float g0x = g0( fuv.x );
		float g1x = g1( fuv.x );
		float h0x = h0( fuv.x );
		float h1x = h1( fuv.x );
		float h0y = h0( fuv.y );
		float h1y = h1( fuv.y );
		vec2 p0 = ( vec2( iuv.x + h0x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p1 = ( vec2( iuv.x + h1x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p2 = ( vec2( iuv.x + h0x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		vec2 p3 = ( vec2( iuv.x + h1x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		return g0( fuv.y ) * ( g0x * textureLod( tex, p0, lod ) + g1x * textureLod( tex, p1, lod ) ) +
			g1( fuv.y ) * ( g0x * textureLod( tex, p2, lod ) + g1x * textureLod( tex, p3, lod ) );
	}
	vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {
		vec2 fLodSize = vec2( textureSize( sampler, int( lod ) ) );
		vec2 cLodSize = vec2( textureSize( sampler, int( lod + 1.0 ) ) );
		vec2 fLodSizeInv = 1.0 / fLodSize;
		vec2 cLodSizeInv = 1.0 / cLodSize;
		vec4 fSample = bicubic( sampler, uv, vec4( fLodSizeInv, fLodSize ), floor( lod ) );
		vec4 cSample = bicubic( sampler, uv, vec4( cLodSizeInv, cLodSize ), ceil( lod ) );
		return mix( fSample, cSample, fract( lod ) );
	}
	vec3 getVolumeTransmissionRay( const in vec3 n, const in vec3 v, const in float thickness, const in float ior, const in mat4 modelMatrix ) {
		vec3 refractionVector = refract( - v, normalize( n ), 1.0 / ior );
		vec3 modelScale;
		modelScale.x = length( vec3( modelMatrix[ 0 ].xyz ) );
		modelScale.y = length( vec3( modelMatrix[ 1 ].xyz ) );
		modelScale.z = length( vec3( modelMatrix[ 2 ].xyz ) );
		return normalize( refractionVector ) * thickness * modelScale;
	}
	float applyIorToRoughness( const in float roughness, const in float ior ) {
		return roughness * clamp( ior * 2.0 - 2.0, 0.0, 1.0 );
	}
	vec4 getTransmissionSample( const in vec2 fragCoord, const in float roughness, const in float ior ) {
		float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );
		return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );
	}
	vec3 volumeAttenuation( const in float transmissionDistance, const in vec3 attenuationColor, const in float attenuationDistance ) {
		if ( isinf( attenuationDistance ) ) {
			return vec3( 1.0 );
		} else {
			vec3 attenuationCoefficient = -log( attenuationColor ) / attenuationDistance;
			vec3 transmittance = exp( - attenuationCoefficient * transmissionDistance );			return transmittance;
		}
	}
	vec4 getIBLVolumeRefraction( const in vec3 n, const in vec3 v, const in float roughness, const in vec3 diffuseColor,
		const in vec3 specularColor, const in float specularF90, const in vec3 position, const in mat4 modelMatrix,
		const in mat4 viewMatrix, const in mat4 projMatrix, const in float ior, const in float thickness,
		const in vec3 attenuationColor, const in float attenuationDistance ) {
		vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
		vec3 refractedRayExit = position + transmissionRay;
		vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
		vec2 refractionCoords = ndcPos.xy / ndcPos.w;
		refractionCoords += 1.0;
		refractionCoords /= 2.0;
		vec4 transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );
		vec3 transmittance = diffuseColor * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance );
		vec3 attenuatedColor = transmittance * transmittedLight.rgb;
		vec3 F = EnvironmentBRDF( n, v, specularColor, specularF90, roughness );
		float transmittanceFactor = ( transmittance.r + transmittance.g + transmittance.b ) / 3.0;
		return vec4( ( 1.0 - F ) * attenuatedColor, 1.0 - ( 1.0 - transmittedLight.a ) * transmittanceFactor );
	}
#endif`,Ey=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_SPECULARMAP
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,Sy=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_DISPLACEMENTMAP
	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SPECULARMAP
	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,Ty=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	vUv = vec3( uv, 1 ).xy;
#endif
#ifdef USE_MAP
	vMapUv = ( mapTransform * vec3( MAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ALPHAMAP
	vAlphaMapUv = ( alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_LIGHTMAP
	vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_AOMAP
	vAoMapUv = ( aoMapTransform * vec3( AOMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_BUMPMAP
	vBumpMapUv = ( bumpMapTransform * vec3( BUMPMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_NORMALMAP
	vNormalMapUv = ( normalMapTransform * vec3( NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DISPLACEMENTMAP
	vDisplacementMapUv = ( displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_EMISSIVEMAP
	vEmissiveMapUv = ( emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_METALNESSMAP
	vMetalnessMapUv = ( metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ROUGHNESSMAP
	vRoughnessMapUv = ( roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ANISOTROPYMAP
	vAnisotropyMapUv = ( anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOATMAP
	vClearcoatMapUv = ( clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	vClearcoatNormalMapUv = ( clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	vClearcoatRoughnessMapUv = ( clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCEMAP
	vIridescenceMapUv = ( iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	vIridescenceThicknessMapUv = ( iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_COLORMAP
	vSheenColorMapUv = ( sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	vSheenRoughnessMapUv = ( sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULARMAP
	vSpecularMapUv = ( specularMapTransform * vec3( SPECULARMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_COLORMAP
	vSpecularColorMapUv = ( specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	vSpecularIntensityMapUv = ( specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_TRANSMISSIONMAP
	vTransmissionMapUv = ( transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_THICKNESSMAP
	vThicknessMapUv = ( thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) ).xy;
#endif`,wy=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,Ay=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,Ry=`uniform sampler2D t2D;
uniform float backgroundIntensity;
varying vec2 vUv;
void main() {
	vec4 texColor = texture2D( t2D, vUv );
	#ifdef DECODE_VIDEO_TEXTURE
		texColor = vec4( mix( pow( texColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), texColor.rgb * 0.0773993808, vec3( lessThanEqual( texColor.rgb, vec3( 0.04045 ) ) ) ), texColor.w );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Cy=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,Py=`#ifdef ENVMAP_TYPE_CUBE
	uniform samplerCube envMap;
#elif defined( ENVMAP_TYPE_CUBE_UV )
	uniform sampler2D envMap;
#endif
uniform float flipEnvMap;
uniform float backgroundBlurriness;
uniform float backgroundIntensity;
varying vec3 vWorldDirection;
#include <cube_uv_reflection_fragment>
void main() {
	#ifdef ENVMAP_TYPE_CUBE
		vec4 texColor = textureCube( envMap, vec3( flipEnvMap * vWorldDirection.x, vWorldDirection.yz ) );
	#elif defined( ENVMAP_TYPE_CUBE_UV )
		vec4 texColor = textureCubeUV( envMap, vWorldDirection, backgroundBlurriness );
	#else
		vec4 texColor = vec4( 0.0, 0.0, 0.0, 1.0 );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Iy=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,Ly=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Dy=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
varying vec2 vHighPrecisionZW;
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vHighPrecisionZW = gl_Position.zw;
}`,Uy=`#if DEPTH_PACKING == 3200
	uniform float opacity;
#endif
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
varying vec2 vHighPrecisionZW;
void main() {
	#include <clipping_planes_fragment>
	vec4 diffuseColor = vec4( 1.0 );
	#if DEPTH_PACKING == 3200
		diffuseColor.a = opacity;
	#endif
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <logdepthbuf_fragment>
	float fragCoordZ = 0.5 * vHighPrecisionZW[0] / vHighPrecisionZW[1] + 0.5;
	#if DEPTH_PACKING == 3200
		gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );
	#elif DEPTH_PACKING == 3201
		gl_FragColor = packDepthToRGBA( fragCoordZ );
	#endif
}`,Ny=`#define DISTANCE
varying vec3 vWorldPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <worldpos_vertex>
	#include <clipping_planes_vertex>
	vWorldPosition = worldPosition.xyz;
}`,Oy=`#define DISTANCE
uniform vec3 referencePosition;
uniform float nearDistance;
uniform float farDistance;
varying vec3 vWorldPosition;
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <clipping_planes_pars_fragment>
void main () {
	#include <clipping_planes_fragment>
	vec4 diffuseColor = vec4( 1.0 );
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	float dist = length( vWorldPosition - referencePosition );
	dist = ( dist - nearDistance ) / ( farDistance - nearDistance );
	dist = saturate( dist );
	gl_FragColor = packDepthToRGBA( dist );
}`,Fy=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,zy=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,By=`uniform float scale;
attribute float lineDistance;
varying float vLineDistance;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	vLineDistance = scale * lineDistance;
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,ky=`uniform vec3 diffuse;
uniform float opacity;
uniform float dashSize;
uniform float totalSize;
varying float vLineDistance;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	#include <clipping_planes_fragment>
	if ( mod( vLineDistance, totalSize ) > dashSize ) {
		discard;
	}
	vec3 outgoingLight = vec3( 0.0 );
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,Hy=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinbase_vertex>
		#include <skinnormal_vertex>
		#include <defaultnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <fog_vertex>
}`,Vy=`uniform vec3 diffuse;
uniform float opacity;
#ifndef FLAT_SHADED
	varying vec3 vNormal;
#endif
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	#include <clipping_planes_fragment>
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;
	#else
		reflectedLight.indirectDiffuse += vec3( 1.0 );
	#endif
	#include <aomap_fragment>
	reflectedLight.indirectDiffuse *= diffuseColor.rgb;
	vec3 outgoingLight = reflectedLight.indirectDiffuse;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Gy=`#define LAMBERT
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Wy=`#define LAMBERT
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_lambert_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	#include <clipping_planes_fragment>
	vec4 diffuseColor = vec4( diffuse, opacity );
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_lambert_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Xy=`#define MATCAP
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <displacementmap_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
	vViewPosition = - mvPosition.xyz;
}`,qy=`#define MATCAP
uniform vec3 diffuse;
uniform float opacity;
uniform sampler2D matcap;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	#include <clipping_planes_fragment>
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	vec3 viewDir = normalize( vViewPosition );
	vec3 x = normalize( vec3( viewDir.z, 0.0, - viewDir.x ) );
	vec3 y = cross( viewDir, x );
	vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;
	#ifdef USE_MATCAP
		vec4 matcapColor = texture2D( matcap, uv );
	#else
		vec4 matcapColor = vec4( vec3( mix( 0.2, 0.8, uv.y ) ), 1.0 );
	#endif
	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Yy=`#define NORMAL
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	vViewPosition = - mvPosition.xyz;
#endif
}`,Zy=`#define NORMAL
uniform float opacity;
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <packing>
#include <uv_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	gl_FragColor = vec4( packNormalToRGB( normal ), opacity );
	#ifdef OPAQUE
		gl_FragColor.a = 1.0;
	#endif
}`,Jy=`#define PHONG
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Ky=`#define PHONG
uniform vec3 diffuse;
uniform vec3 emissive;
uniform vec3 specular;
uniform float shininess;
uniform float opacity;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_phong_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	#include <clipping_planes_fragment>
	vec4 diffuseColor = vec4( diffuse, opacity );
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_phong_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,$y=`#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
	varying vec3 vWorldPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
#ifdef USE_TRANSMISSION
	vWorldPosition = worldPosition.xyz;
#endif
}`,jy=`#define STANDARD
#ifdef PHYSICAL
	#define IOR
	#define USE_SPECULAR
#endif
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
#ifdef IOR
	uniform float ior;
#endif
#ifdef USE_SPECULAR
	uniform float specularIntensity;
	uniform vec3 specularColor;
	#ifdef USE_SPECULAR_COLORMAP
		uniform sampler2D specularColorMap;
	#endif
	#ifdef USE_SPECULAR_INTENSITYMAP
		uniform sampler2D specularIntensityMap;
	#endif
#endif
#ifdef USE_CLEARCOAT
	uniform float clearcoat;
	uniform float clearcoatRoughness;
#endif
#ifdef USE_IRIDESCENCE
	uniform float iridescence;
	uniform float iridescenceIOR;
	uniform float iridescenceThicknessMinimum;
	uniform float iridescenceThicknessMaximum;
#endif
#ifdef USE_SHEEN
	uniform vec3 sheenColor;
	uniform float sheenRoughness;
	#ifdef USE_SHEEN_COLORMAP
		uniform sampler2D sheenColorMap;
	#endif
	#ifdef USE_SHEEN_ROUGHNESSMAP
		uniform sampler2D sheenRoughnessMap;
	#endif
#endif
#ifdef USE_ANISOTROPY
	uniform vec2 anisotropyVector;
	#ifdef USE_ANISOTROPYMAP
		uniform sampler2D anisotropyMap;
	#endif
#endif
varying vec3 vViewPosition;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <iridescence_fragment>
#include <cube_uv_reflection_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_physical_pars_fragment>
#include <transmission_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <clearcoat_pars_fragment>
#include <iridescence_pars_fragment>
#include <roughnessmap_pars_fragment>
#include <metalnessmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	#include <clipping_planes_fragment>
	vec4 diffuseColor = vec4( diffuse, opacity );
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <roughnessmap_fragment>
	#include <metalnessmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <clearcoat_normal_fragment_begin>
	#include <clearcoat_normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_physical_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
	vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
	#include <transmission_fragment>
	vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
	#ifdef USE_SHEEN
		float sheenEnergyComp = 1.0 - 0.157 * max3( material.sheenColor );
		outgoingLight = outgoingLight * sheenEnergyComp + sheenSpecularDirect + sheenSpecularIndirect;
	#endif
	#ifdef USE_CLEARCOAT
		float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );
		vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );
		outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;
	#endif
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Qy=`#define TOON
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,e_=`#define TOON
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <gradientmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_toon_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	#include <clipping_planes_fragment>
	vec4 diffuseColor = vec4( diffuse, opacity );
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_toon_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,t_=`uniform float size;
uniform float scale;
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
#ifdef USE_POINTS_UV
	varying vec2 vUv;
	uniform mat3 uvTransform;
#endif
void main() {
	#ifdef USE_POINTS_UV
		vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	#endif
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	gl_PointSize = size;
	#ifdef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) gl_PointSize *= ( scale / - mvPosition.z );
	#endif
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <fog_vertex>
}`,n_=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <color_pars_fragment>
#include <map_particle_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <logdepthbuf_fragment>
	#include <map_particle_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,i_=`#include <common>
#include <batching_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,s_=`uniform vec3 color;
uniform float opacity;
#include <common>
#include <packing>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <logdepthbuf_pars_fragment>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main() {
	#include <logdepthbuf_fragment>
	gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,r_=`uniform float rotation;
uniform vec2 center;
#include <common>
#include <uv_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	vec4 mvPosition = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
	vec2 scale;
	scale.x = length( vec3( modelMatrix[ 0 ].x, modelMatrix[ 0 ].y, modelMatrix[ 0 ].z ) );
	scale.y = length( vec3( modelMatrix[ 1 ].x, modelMatrix[ 1 ].y, modelMatrix[ 1 ].z ) );
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) scale *= - mvPosition.z;
	#endif
	vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
	rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,o_=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,et={alphahash_fragment:Rm,alphahash_pars_fragment:Cm,alphamap_fragment:Pm,alphamap_pars_fragment:Im,alphatest_fragment:Lm,alphatest_pars_fragment:Dm,aomap_fragment:Um,aomap_pars_fragment:Nm,batching_pars_vertex:Om,batching_vertex:Fm,begin_vertex:zm,beginnormal_vertex:Bm,bsdfs:km,iridescence_fragment:Hm,bumpmap_pars_fragment:Vm,clipping_planes_fragment:Gm,clipping_planes_pars_fragment:Wm,clipping_planes_pars_vertex:Xm,clipping_planes_vertex:qm,color_fragment:Ym,color_pars_fragment:Zm,color_pars_vertex:Jm,color_vertex:Km,common:$m,cube_uv_reflection_fragment:jm,defaultnormal_vertex:Qm,displacementmap_pars_vertex:eg,displacementmap_vertex:tg,emissivemap_fragment:ng,emissivemap_pars_fragment:ig,colorspace_fragment:sg,colorspace_pars_fragment:rg,envmap_fragment:og,envmap_common_pars_fragment:ag,envmap_pars_fragment:lg,envmap_pars_vertex:cg,envmap_physical_pars_fragment:Mg,envmap_vertex:hg,fog_vertex:ug,fog_pars_vertex:fg,fog_fragment:dg,fog_pars_fragment:pg,gradientmap_pars_fragment:mg,lightmap_fragment:gg,lightmap_pars_fragment:yg,lights_lambert_fragment:_g,lights_lambert_pars_fragment:vg,lights_pars_begin:xg,lights_toon_fragment:bg,lights_toon_pars_fragment:Eg,lights_phong_fragment:Sg,lights_phong_pars_fragment:Tg,lights_physical_fragment:wg,lights_physical_pars_fragment:Ag,lights_fragment_begin:Rg,lights_fragment_maps:Cg,lights_fragment_end:Pg,logdepthbuf_fragment:Ig,logdepthbuf_pars_fragment:Lg,logdepthbuf_pars_vertex:Dg,logdepthbuf_vertex:Ug,map_fragment:Ng,map_pars_fragment:Og,map_particle_fragment:Fg,map_particle_pars_fragment:zg,metalnessmap_fragment:Bg,metalnessmap_pars_fragment:kg,morphcolor_vertex:Hg,morphnormal_vertex:Vg,morphtarget_pars_vertex:Gg,morphtarget_vertex:Wg,normal_fragment_begin:Xg,normal_fragment_maps:qg,normal_pars_fragment:Yg,normal_pars_vertex:Zg,normal_vertex:Jg,normalmap_pars_fragment:Kg,clearcoat_normal_fragment_begin:$g,clearcoat_normal_fragment_maps:jg,clearcoat_pars_fragment:Qg,iridescence_pars_fragment:ey,opaque_fragment:ty,packing:ny,premultiplied_alpha_fragment:iy,project_vertex:sy,dithering_fragment:ry,dithering_pars_fragment:oy,roughnessmap_fragment:ay,roughnessmap_pars_fragment:ly,shadowmap_pars_fragment:cy,shadowmap_pars_vertex:hy,shadowmap_vertex:uy,shadowmask_pars_fragment:fy,skinbase_vertex:dy,skinning_pars_vertex:py,skinning_vertex:my,skinnormal_vertex:gy,specularmap_fragment:yy,specularmap_pars_fragment:_y,tonemapping_fragment:vy,tonemapping_pars_fragment:xy,transmission_fragment:My,transmission_pars_fragment:by,uv_pars_fragment:Ey,uv_pars_vertex:Sy,uv_vertex:Ty,worldpos_vertex:wy,background_vert:Ay,background_frag:Ry,backgroundCube_vert:Cy,backgroundCube_frag:Py,cube_vert:Iy,cube_frag:Ly,depth_vert:Dy,depth_frag:Uy,distanceRGBA_vert:Ny,distanceRGBA_frag:Oy,equirect_vert:Fy,equirect_frag:zy,linedashed_vert:By,linedashed_frag:ky,meshbasic_vert:Hy,meshbasic_frag:Vy,meshlambert_vert:Gy,meshlambert_frag:Wy,meshmatcap_vert:Xy,meshmatcap_frag:qy,meshnormal_vert:Yy,meshnormal_frag:Zy,meshphong_vert:Jy,meshphong_frag:Ky,meshphysical_vert:$y,meshphysical_frag:jy,meshtoon_vert:Qy,meshtoon_frag:e_,points_vert:t_,points_frag:n_,shadow_vert:i_,shadow_frag:s_,sprite_vert:r_,sprite_frag:o_},xe={common:{diffuse:{value:new ye(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new ct},alphaMap:{value:null},alphaMapTransform:{value:new ct},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new ct}},envmap:{envMap:{value:null},flipEnvMap:{value:-1},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new ct}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new ct}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new ct},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new ct},normalScale:{value:new K(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new ct},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new ct}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new ct}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new ct}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new ye(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMap:{value:[]},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotShadowMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMap:{value:[]},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null}},points:{diffuse:{value:new ye(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new ct},alphaTest:{value:0},uvTransform:{value:new ct}},sprite:{diffuse:{value:new ye(16777215)},opacity:{value:1},center:{value:new K(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new ct},alphaMap:{value:null},alphaMapTransform:{value:new ct},alphaTest:{value:0}}},ci={basic:{uniforms:_n([xe.common,xe.specularmap,xe.envmap,xe.aomap,xe.lightmap,xe.fog]),vertexShader:et.meshbasic_vert,fragmentShader:et.meshbasic_frag},lambert:{uniforms:_n([xe.common,xe.specularmap,xe.envmap,xe.aomap,xe.lightmap,xe.emissivemap,xe.bumpmap,xe.normalmap,xe.displacementmap,xe.fog,xe.lights,{emissive:{value:new ye(0)}}]),vertexShader:et.meshlambert_vert,fragmentShader:et.meshlambert_frag},phong:{uniforms:_n([xe.common,xe.specularmap,xe.envmap,xe.aomap,xe.lightmap,xe.emissivemap,xe.bumpmap,xe.normalmap,xe.displacementmap,xe.fog,xe.lights,{emissive:{value:new ye(0)},specular:{value:new ye(1118481)},shininess:{value:30}}]),vertexShader:et.meshphong_vert,fragmentShader:et.meshphong_frag},standard:{uniforms:_n([xe.common,xe.envmap,xe.aomap,xe.lightmap,xe.emissivemap,xe.bumpmap,xe.normalmap,xe.displacementmap,xe.roughnessmap,xe.metalnessmap,xe.fog,xe.lights,{emissive:{value:new ye(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:et.meshphysical_vert,fragmentShader:et.meshphysical_frag},toon:{uniforms:_n([xe.common,xe.aomap,xe.lightmap,xe.emissivemap,xe.bumpmap,xe.normalmap,xe.displacementmap,xe.gradientmap,xe.fog,xe.lights,{emissive:{value:new ye(0)}}]),vertexShader:et.meshtoon_vert,fragmentShader:et.meshtoon_frag},matcap:{uniforms:_n([xe.common,xe.bumpmap,xe.normalmap,xe.displacementmap,xe.fog,{matcap:{value:null}}]),vertexShader:et.meshmatcap_vert,fragmentShader:et.meshmatcap_frag},points:{uniforms:_n([xe.points,xe.fog]),vertexShader:et.points_vert,fragmentShader:et.points_frag},dashed:{uniforms:_n([xe.common,xe.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:et.linedashed_vert,fragmentShader:et.linedashed_frag},depth:{uniforms:_n([xe.common,xe.displacementmap]),vertexShader:et.depth_vert,fragmentShader:et.depth_frag},normal:{uniforms:_n([xe.common,xe.bumpmap,xe.normalmap,xe.displacementmap,{opacity:{value:1}}]),vertexShader:et.meshnormal_vert,fragmentShader:et.meshnormal_frag},sprite:{uniforms:_n([xe.sprite,xe.fog]),vertexShader:et.sprite_vert,fragmentShader:et.sprite_frag},background:{uniforms:{uvTransform:{value:new ct},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:et.background_vert,fragmentShader:et.background_frag},backgroundCube:{uniforms:{envMap:{value:null},flipEnvMap:{value:-1},backgroundBlurriness:{value:0},backgroundIntensity:{value:1}},vertexShader:et.backgroundCube_vert,fragmentShader:et.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:et.cube_vert,fragmentShader:et.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:et.equirect_vert,fragmentShader:et.equirect_frag},distanceRGBA:{uniforms:_n([xe.common,xe.displacementmap,{referencePosition:{value:new x},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:et.distanceRGBA_vert,fragmentShader:et.distanceRGBA_frag},shadow:{uniforms:_n([xe.lights,xe.fog,{color:{value:new ye(0)},opacity:{value:1}}]),vertexShader:et.shadow_vert,fragmentShader:et.shadow_frag}};ci.physical={uniforms:_n([ci.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new ct},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new ct},clearcoatNormalScale:{value:new K(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new ct},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new ct},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new ct},sheen:{value:0},sheenColor:{value:new ye(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new ct},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new ct},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new ct},transmissionSamplerSize:{value:new K},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new ct},attenuationDistance:{value:0},attenuationColor:{value:new ye(0)},specularColor:{value:new ye(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new ct},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new ct},anisotropyVector:{value:new K},anisotropyMap:{value:null},anisotropyMapTransform:{value:new ct}}]),vertexShader:et.meshphysical_vert,fragmentShader:et.meshphysical_frag};var pa={r:0,b:0,g:0};function a_(n,e,t,i,s,r,o){let a=new ye(0),l=r===!0?0:1,c,h,f=null,u=0,d=null;function g(m,p){let b=!1,_=p.isScene===!0?p.background:null;_&&_.isTexture&&(_=(p.backgroundBlurriness>0?t:e).get(_)),_===null?y(a,l):_&&_.isColor&&(y(_,1),b=!0);let M=n.xr.getEnvironmentBlendMode();M==="additive"?i.buffers.color.setClear(0,0,0,1,o):M==="alpha-blend"&&i.buffers.color.setClear(0,0,0,0,o),(n.autoClear||b)&&n.clear(n.autoClearColor,n.autoClearDepth,n.autoClearStencil),_&&(_.isCubeTexture||_.mapping===il)?(h===void 0&&(h=new tt(new Vn(1,1,1),new Gt({name:"BackgroundCubeMaterial",uniforms:mr(ci.backgroundCube.uniforms),vertexShader:ci.backgroundCube.vertexShader,fragmentShader:ci.backgroundCube.fragmentShader,side:Xt,depthTest:!1,depthWrite:!1,fog:!1})),h.geometry.deleteAttribute("normal"),h.geometry.deleteAttribute("uv"),h.onBeforeRender=function(C,w,T){this.matrixWorld.copyPosition(T.matrixWorld)},Object.defineProperty(h.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),s.update(h)),h.material.uniforms.envMap.value=_,h.material.uniforms.flipEnvMap.value=_.isCubeTexture&&_.isRenderTargetTexture===!1?-1:1,h.material.uniforms.backgroundBlurriness.value=p.backgroundBlurriness,h.material.uniforms.backgroundIntensity.value=p.backgroundIntensity,h.material.toneMapped=gt.getTransfer(_.colorSpace)!==Et,(f!==_||u!==_.version||d!==n.toneMapping)&&(h.material.needsUpdate=!0,f=_,u=_.version,d=n.toneMapping),h.layers.enableAll(),m.unshift(h,h.geometry,h.material,0,0,null)):_&&_.isTexture&&(c===void 0&&(c=new tt(new fn(2,2),new Gt({name:"BackgroundMaterial",uniforms:mr(ci.background.uniforms),vertexShader:ci.background.vertexShader,fragmentShader:ci.background.fragmentShader,side:di,depthTest:!1,depthWrite:!1,fog:!1})),c.geometry.deleteAttribute("normal"),Object.defineProperty(c.material,"map",{get:function(){return this.uniforms.t2D.value}}),s.update(c)),c.material.uniforms.t2D.value=_,c.material.uniforms.backgroundIntensity.value=p.backgroundIntensity,c.material.toneMapped=gt.getTransfer(_.colorSpace)!==Et,_.matrixAutoUpdate===!0&&_.updateMatrix(),c.material.uniforms.uvTransform.value.copy(_.matrix),(f!==_||u!==_.version||d!==n.toneMapping)&&(c.material.needsUpdate=!0,f=_,u=_.version,d=n.toneMapping),c.layers.enableAll(),m.unshift(c,c.geometry,c.material,0,0,null))}function y(m,p){m.getRGB(pa,wd(n)),i.buffers.color.setClear(pa.r,pa.g,pa.b,p,o)}return{getClearColor:function(){return a},setClearColor:function(m,p=1){a.set(m),l=p,y(a,l)},getClearAlpha:function(){return l},setClearAlpha:function(m){l=m,y(a,l)},render:g}}function l_(n,e,t,i){let s=n.getParameter(n.MAX_VERTEX_ATTRIBS),r=i.isWebGL2?null:e.get("OES_vertex_array_object"),o=i.isWebGL2||r!==null,a={},l=m(null),c=l,h=!1;function f(D,k,X,te,ee){let $=!1;if(o){let ae=y(te,X,k);c!==ae&&(c=ae,d(c.object)),$=p(D,te,X,ee),$&&b(D,te,X,ee)}else{let ae=k.wireframe===!0;(c.geometry!==te.id||c.program!==X.id||c.wireframe!==ae)&&(c.geometry=te.id,c.program=X.id,c.wireframe=ae,$=!0)}ee!==null&&t.update(ee,n.ELEMENT_ARRAY_BUFFER),($||h)&&(h=!1,z(D,k,X,te),ee!==null&&n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,t.get(ee).buffer))}function u(){return i.isWebGL2?n.createVertexArray():r.createVertexArrayOES()}function d(D){return i.isWebGL2?n.bindVertexArray(D):r.bindVertexArrayOES(D)}function g(D){return i.isWebGL2?n.deleteVertexArray(D):r.deleteVertexArrayOES(D)}function y(D,k,X){let te=X.wireframe===!0,ee=a[D.id];ee===void 0&&(ee={},a[D.id]=ee);let $=ee[k.id];$===void 0&&($={},ee[k.id]=$);let ae=$[te];return ae===void 0&&(ae=m(u()),$[te]=ae),ae}function m(D){let k=[],X=[],te=[];for(let ee=0;ee<s;ee++)k[ee]=0,X[ee]=0,te[ee]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:k,enabledAttributes:X,attributeDivisors:te,object:D,attributes:{},index:null}}function p(D,k,X,te){let ee=c.attributes,$=k.attributes,ae=0,he=X.getAttributes();for(let Ee in he)if(he[Ee].location>=0){let le=ee[Ee],Se=$[Ee];if(Se===void 0&&(Ee==="instanceMatrix"&&D.instanceMatrix&&(Se=D.instanceMatrix),Ee==="instanceColor"&&D.instanceColor&&(Se=D.instanceColor)),le===void 0||le.attribute!==Se||Se&&le.data!==Se.data)return!0;ae++}return c.attributesNum!==ae||c.index!==te}function b(D,k,X,te){let ee={},$=k.attributes,ae=0,he=X.getAttributes();for(let Ee in he)if(he[Ee].location>=0){let le=$[Ee];le===void 0&&(Ee==="instanceMatrix"&&D.instanceMatrix&&(le=D.instanceMatrix),Ee==="instanceColor"&&D.instanceColor&&(le=D.instanceColor));let Se={};Se.attribute=le,le&&le.data&&(Se.data=le.data),ee[Ee]=Se,ae++}c.attributes=ee,c.attributesNum=ae,c.index=te}function _(){let D=c.newAttributes;for(let k=0,X=D.length;k<X;k++)D[k]=0}function M(D){C(D,0)}function C(D,k){let X=c.newAttributes,te=c.enabledAttributes,ee=c.attributeDivisors;X[D]=1,te[D]===0&&(n.enableVertexAttribArray(D),te[D]=1),ee[D]!==k&&((i.isWebGL2?n:e.get("ANGLE_instanced_arrays"))[i.isWebGL2?"vertexAttribDivisor":"vertexAttribDivisorANGLE"](D,k),ee[D]=k)}function w(){let D=c.newAttributes,k=c.enabledAttributes;for(let X=0,te=k.length;X<te;X++)k[X]!==D[X]&&(n.disableVertexAttribArray(X),k[X]=0)}function T(D,k,X,te,ee,$,ae){ae===!0?n.vertexAttribIPointer(D,k,X,ee,$):n.vertexAttribPointer(D,k,X,te,ee,$)}function z(D,k,X,te){if(i.isWebGL2===!1&&(D.isInstancedMesh||te.isInstancedBufferGeometry)&&e.get("ANGLE_instanced_arrays")===null)return;_();let ee=te.attributes,$=X.getAttributes(),ae=k.defaultAttributeValues;for(let he in $){let Ee=$[he];if(Ee.location>=0){let J=ee[he];if(J===void 0&&(he==="instanceMatrix"&&D.instanceMatrix&&(J=D.instanceMatrix),he==="instanceColor"&&D.instanceColor&&(J=D.instanceColor)),J!==void 0){let le=J.normalized,Se=J.itemSize,De=t.get(J);if(De===void 0)continue;let Ce=De.buffer,ke=De.type,Ge=De.bytesPerElement,Ie=i.isWebGL2===!0&&(ke===n.INT||ke===n.UNSIGNED_INT||J.gpuType===pd);if(J.isInterleavedBufferAttribute){let We=J.data,U=We.stride,pe=J.offset;if(We.isInstancedInterleavedBuffer){for(let j=0;j<Ee.locationSize;j++)C(Ee.location+j,We.meshPerAttribute);D.isInstancedMesh!==!0&&te._maxInstanceCount===void 0&&(te._maxInstanceCount=We.meshPerAttribute*We.count)}else for(let j=0;j<Ee.locationSize;j++)M(Ee.location+j);n.bindBuffer(n.ARRAY_BUFFER,Ce);for(let j=0;j<Ee.locationSize;j++)T(Ee.location+j,Se/Ee.locationSize,ke,le,U*Ge,(pe+Se/Ee.locationSize*j)*Ge,Ie)}else{if(J.isInstancedBufferAttribute){for(let We=0;We<Ee.locationSize;We++)C(Ee.location+We,J.meshPerAttribute);D.isInstancedMesh!==!0&&te._maxInstanceCount===void 0&&(te._maxInstanceCount=J.meshPerAttribute*J.count)}else for(let We=0;We<Ee.locationSize;We++)M(Ee.location+We);n.bindBuffer(n.ARRAY_BUFFER,Ce);for(let We=0;We<Ee.locationSize;We++)T(Ee.location+We,Se/Ee.locationSize,ke,le,Se*Ge,Se/Ee.locationSize*We*Ge,Ie)}}else if(ae!==void 0){let le=ae[he];if(le!==void 0)switch(le.length){case 2:n.vertexAttrib2fv(Ee.location,le);break;case 3:n.vertexAttrib3fv(Ee.location,le);break;case 4:n.vertexAttrib4fv(Ee.location,le);break;default:n.vertexAttrib1fv(Ee.location,le)}}}}w()}function E(){N();for(let D in a){let k=a[D];for(let X in k){let te=k[X];for(let ee in te)g(te[ee].object),delete te[ee];delete k[X]}delete a[D]}}function v(D){if(a[D.id]===void 0)return;let k=a[D.id];for(let X in k){let te=k[X];for(let ee in te)g(te[ee].object),delete te[ee];delete k[X]}delete a[D.id]}function I(D){for(let k in a){let X=a[k];if(X[D.id]===void 0)continue;let te=X[D.id];for(let ee in te)g(te[ee].object),delete te[ee];delete X[D.id]}}function N(){G(),h=!0,c!==l&&(c=l,d(c.object))}function G(){l.geometry=null,l.program=null,l.wireframe=!1}return{setup:f,reset:N,resetDefaultState:G,dispose:E,releaseStatesOfGeometry:v,releaseStatesOfProgram:I,initAttributes:_,enableAttribute:M,disableUnusedAttributes:w}}function c_(n,e,t,i){let s=i.isWebGL2,r;function o(h){r=h}function a(h,f){n.drawArrays(r,h,f),t.update(f,r,1)}function l(h,f,u){if(u===0)return;let d,g;if(s)d=n,g="drawArraysInstanced";else if(d=e.get("ANGLE_instanced_arrays"),g="drawArraysInstancedANGLE",d===null){console.error("THREE.WebGLBufferRenderer: using THREE.InstancedBufferGeometry but hardware does not support extension ANGLE_instanced_arrays.");return}d[g](r,h,f,u),t.update(f,r,u)}function c(h,f,u){if(u===0)return;let d=e.get("WEBGL_multi_draw");if(d===null)for(let g=0;g<u;g++)this.render(h[g],f[g]);else{d.multiDrawArraysWEBGL(r,h,0,f,0,u);let g=0;for(let y=0;y<u;y++)g+=f[y];t.update(g,r,1)}}this.setMode=o,this.render=a,this.renderInstances=l,this.renderMultiDraw=c}function h_(n,e,t){let i;function s(){if(i!==void 0)return i;if(e.has("EXT_texture_filter_anisotropic")===!0){let T=e.get("EXT_texture_filter_anisotropic");i=n.getParameter(T.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else i=0;return i}function r(T){if(T==="highp"){if(n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.HIGH_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.HIGH_FLOAT).precision>0)return"highp";T="mediump"}return T==="mediump"&&n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.MEDIUM_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let o=typeof WebGL2RenderingContext<"u"&&n.constructor.name==="WebGL2RenderingContext",a=t.precision!==void 0?t.precision:"highp",l=r(a);l!==a&&(console.warn("THREE.WebGLRenderer:",a,"not supported, using",l,"instead."),a=l);let c=o||e.has("WEBGL_draw_buffers"),h=t.logarithmicDepthBuffer===!0,f=n.getParameter(n.MAX_TEXTURE_IMAGE_UNITS),u=n.getParameter(n.MAX_VERTEX_TEXTURE_IMAGE_UNITS),d=n.getParameter(n.MAX_TEXTURE_SIZE),g=n.getParameter(n.MAX_CUBE_MAP_TEXTURE_SIZE),y=n.getParameter(n.MAX_VERTEX_ATTRIBS),m=n.getParameter(n.MAX_VERTEX_UNIFORM_VECTORS),p=n.getParameter(n.MAX_VARYING_VECTORS),b=n.getParameter(n.MAX_FRAGMENT_UNIFORM_VECTORS),_=u>0,M=o||e.has("OES_texture_float"),C=_&&M,w=o?n.getParameter(n.MAX_SAMPLES):0;return{isWebGL2:o,drawBuffers:c,getMaxAnisotropy:s,getMaxPrecision:r,precision:a,logarithmicDepthBuffer:h,maxTextures:f,maxVertexTextures:u,maxTextureSize:d,maxCubemapSize:g,maxAttributes:y,maxVertexUniforms:m,maxVaryings:p,maxFragmentUniforms:b,vertexTextures:_,floatFragmentTextures:M,floatVertexTextures:C,maxSamples:w}}function u_(n){let e=this,t=null,i=0,s=!1,r=!1,o=new Ln,a=new ct,l={value:null,needsUpdate:!1};this.uniform=l,this.numPlanes=0,this.numIntersection=0,this.init=function(f,u){let d=f.length!==0||u||i!==0||s;return s=u,i=f.length,d},this.beginShadows=function(){r=!0,h(null)},this.endShadows=function(){r=!1},this.setGlobalState=function(f,u){t=h(f,u,0)},this.setState=function(f,u,d){let g=f.clippingPlanes,y=f.clipIntersection,m=f.clipShadows,p=n.get(f);if(!s||g===null||g.length===0||r&&!m)r?h(null):c();else{let b=r?0:i,_=b*4,M=p.clippingState||null;l.value=M,M=h(g,u,_,d);for(let C=0;C!==_;++C)M[C]=t[C];p.clippingState=M,this.numIntersection=y?this.numPlanes:0,this.numPlanes+=b}};function c(){l.value!==t&&(l.value=t,l.needsUpdate=i>0),e.numPlanes=i,e.numIntersection=0}function h(f,u,d,g){let y=f!==null?f.length:0,m=null;if(y!==0){if(m=l.value,g!==!0||m===null){let p=d+y*4,b=u.matrixWorldInverse;a.getNormalMatrix(b),(m===null||m.length<p)&&(m=new Float32Array(p));for(let _=0,M=d;_!==y;++_,M+=4)o.copy(f[_]).applyMatrix4(b,a),o.normal.toArray(m,M),m[M+3]=o.constant}l.value=m,l.needsUpdate=!0}return e.numPlanes=y,e.numIntersection=0,m}}function f_(n){let e=new WeakMap;function t(o,a){return a===Oc?o.mapping=ur:a===Fc&&(o.mapping=fr),o}function i(o){if(o&&o.isTexture){let a=o.mapping;if(a===Oc||a===Fc)if(e.has(o)){let l=e.get(o).texture;return t(l,o.mapping)}else{let l=o.image;if(l&&l.height>0){let c=new Xc(l.height/2);return c.fromEquirectangularTexture(n,o),e.set(o,c),o.addEventListener("dispose",s),t(c.texture,o.mapping)}else return null}}return o}function s(o){let a=o.target;a.removeEventListener("dispose",s);let l=e.get(a);l!==void 0&&(e.delete(a),l.dispose())}function r(){e=new WeakMap}return{get:i,dispose:r}}var gr=class extends Ba{constructor(e=-1,t=1,i=1,s=-1,r=.1,o=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=i,this.bottom=s,this.near=r,this.far=o,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,i,s,r,o){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),i=(this.right+this.left)/2,s=(this.top+this.bottom)/2,r=i-e,o=i+e,a=s+t,l=s-t;if(this.view!==null&&this.view.enabled){let c=(this.right-this.left)/this.view.fullWidth/this.zoom,h=(this.top-this.bottom)/this.view.fullHeight/this.zoom;r+=c*this.view.offsetX,o=r+c*this.view.width,a-=h*this.view.offsetY,l=a-h*this.view.height}this.projectionMatrix.makeOrthographic(r,o,a,l,this.near,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}},or=4,Pf=[.125,.215,.35,.446,.526,.582],ys=20,bc=new gr,If=new ye,Ec=null,Sc=0,Tc=0,ms=(1+Math.sqrt(5))/2,tr=1/ms,Lf=[new x(1,1,1),new x(-1,1,1),new x(1,1,-1),new x(-1,1,-1),new x(0,ms,tr),new x(0,ms,-tr),new x(tr,0,ms),new x(-tr,0,ms),new x(ms,tr,0),new x(-ms,tr,0)],yr=class{constructor(e){this._renderer=e,this._pingPongRenderTarget=null,this._lodMax=0,this._cubeSize=0,this._lodPlanes=[],this._sizeLods=[],this._sigmas=[],this._blurMaterial=null,this._cubemapMaterial=null,this._equirectMaterial=null,this._compileMaterial(this._blurMaterial)}fromScene(e,t=0,i=.1,s=100){Ec=this._renderer.getRenderTarget(),Sc=this._renderer.getActiveCubeFace(),Tc=this._renderer.getActiveMipmapLevel(),this._setSize(256);let r=this._allocateTargets();return r.depthBuffer=!0,this._sceneToCubeUV(e,i,s,r),t>0&&this._blur(r,0,0,t),this._applyPMREM(r),this._cleanup(r),r}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=Nf(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=Uf(),this._compileMaterial(this._equirectMaterial))}dispose(){this._dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose()}_setSize(e){this._lodMax=Math.floor(Math.log2(e)),this._cubeSize=Math.pow(2,this._lodMax)}_dispose(){this._blurMaterial!==null&&this._blurMaterial.dispose(),this._pingPongRenderTarget!==null&&this._pingPongRenderTarget.dispose();for(let e=0;e<this._lodPlanes.length;e++)this._lodPlanes[e].dispose()}_cleanup(e){this._renderer.setRenderTarget(Ec,Sc,Tc),e.scissorTest=!1,ma(e,0,0,e.width,e.height)}_fromTexture(e,t){e.mapping===ur||e.mapping===fr?this._setSize(e.image.length===0?16:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4),Ec=this._renderer.getRenderTarget(),Sc=this._renderer.getActiveCubeFace(),Tc=this._renderer.getActiveMipmapLevel();let i=t||this._allocateTargets();return this._textureToCubeUV(e,i),this._applyPMREM(i),this._cleanup(i),i}_allocateTargets(){let e=3*Math.max(this._cubeSize,112),t=4*this._cubeSize,i={magFilter:kn,minFilter:kn,generateMipmaps:!1,type:Dn,format:ni,colorSpace:Pi,depthBuffer:!1},s=Df(e,t,i);if(this._pingPongRenderTarget===null||this._pingPongRenderTarget.width!==e||this._pingPongRenderTarget.height!==t){this._pingPongRenderTarget!==null&&this._dispose(),this._pingPongRenderTarget=Df(e,t,i);let{_lodMax:r}=this;({sizeLods:this._sizeLods,lodPlanes:this._lodPlanes,sigmas:this._sigmas}=d_(r)),this._blurMaterial=p_(r,e,t)}return s}_compileMaterial(e){let t=new tt(this._lodPlanes[0],e);this._renderer.compile(t,bc)}_sceneToCubeUV(e,t,i,s){let a=new hn(90,1,t,i),l=[1,-1,1,1,1,1],c=[1,1,1,-1,-1,-1],h=this._renderer,f=h.autoClear,u=h.toneMapping;h.getClearColor(If),h.toneMapping=Ji,h.autoClear=!1;let d=new qt({name:"PMREM.Background",side:Xt,depthWrite:!1,depthTest:!1}),g=new tt(new Vn,d),y=!1,m=e.background;m?m.isColor&&(d.color.copy(m),e.background=null,y=!0):(d.color.copy(If),y=!0);for(let p=0;p<6;p++){let b=p%3;b===0?(a.up.set(0,l[p],0),a.lookAt(c[p],0,0)):b===1?(a.up.set(0,0,l[p]),a.lookAt(0,c[p],0)):(a.up.set(0,l[p],0),a.lookAt(0,0,c[p]));let _=this._cubeSize;ma(s,b*_,p>2?_:0,_,_),h.setRenderTarget(s),y&&h.render(g,a),h.render(e,a)}g.geometry.dispose(),g.material.dispose(),h.toneMapping=u,h.autoClear=f,e.background=m}_textureToCubeUV(e,t){let i=this._renderer,s=e.mapping===ur||e.mapping===fr;s?(this._cubemapMaterial===null&&(this._cubemapMaterial=Nf()),this._cubemapMaterial.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):this._equirectMaterial===null&&(this._equirectMaterial=Uf());let r=s?this._cubemapMaterial:this._equirectMaterial,o=new tt(this._lodPlanes[0],r),a=r.uniforms;a.envMap.value=e;let l=this._cubeSize;ma(t,0,0,3*l,2*l),i.setRenderTarget(t),i.render(o,bc)}_applyPMREM(e){let t=this._renderer,i=t.autoClear;t.autoClear=!1;for(let s=1;s<this._lodPlanes.length;s++){let r=Math.sqrt(this._sigmas[s]*this._sigmas[s]-this._sigmas[s-1]*this._sigmas[s-1]),o=Lf[(s-1)%Lf.length];this._blur(e,s-1,s,r,o)}t.autoClear=i}_blur(e,t,i,s,r){let o=this._pingPongRenderTarget;this._halfBlur(e,o,t,i,s,"latitudinal",r),this._halfBlur(o,e,i,i,s,"longitudinal",r)}_halfBlur(e,t,i,s,r,o,a){let l=this._renderer,c=this._blurMaterial;o!=="latitudinal"&&o!=="longitudinal"&&console.error("blur direction must be either latitudinal or longitudinal!");let h=3,f=new tt(this._lodPlanes[s],c),u=c.uniforms,d=this._sizeLods[i]-1,g=isFinite(r)?Math.PI/(2*d):2*Math.PI/(2*ys-1),y=r/g,m=isFinite(r)?1+Math.floor(h*y):ys;m>ys&&console.warn(`sigmaRadians, ${r}, is too large and will clip, as it requested ${m} samples when the maximum is set to ${ys}`);let p=[],b=0;for(let T=0;T<ys;++T){let z=T/y,E=Math.exp(-z*z/2);p.push(E),T===0?b+=E:T<m&&(b+=2*E)}for(let T=0;T<p.length;T++)p[T]=p[T]/b;u.envMap.value=e.texture,u.samples.value=m,u.weights.value=p,u.latitudinal.value=o==="latitudinal",a&&(u.poleAxis.value=a);let{_lodMax:_}=this;u.dTheta.value=g,u.mipInt.value=_-i;let M=this._sizeLods[s],C=3*M*(s>_-or?s-_+or:0),w=4*(this._cubeSize-M);ma(t,C,w,3*M,2*M),l.setRenderTarget(t),l.render(f,bc)}};function d_(n){let e=[],t=[],i=[],s=n,r=n-or+1+Pf.length;for(let o=0;o<r;o++){let a=Math.pow(2,s);t.push(a);let l=1/a;o>n-or?l=Pf[o-n+or-1]:o===0&&(l=0),i.push(l);let c=1/(a-2),h=-c,f=1+c,u=[h,h,f,h,f,f,h,h,f,f,h,f],d=6,g=6,y=3,m=2,p=1,b=new Float32Array(y*g*d),_=new Float32Array(m*g*d),M=new Float32Array(p*g*d);for(let w=0;w<d;w++){let T=w%3*2/3-1,z=w>2?0:-1,E=[T,z,0,T+2/3,z,0,T+2/3,z+1,0,T,z,0,T+2/3,z+1,0,T,z+1,0];b.set(E,y*g*w),_.set(u,m*g*w);let v=[w,w,w,w,w,w];M.set(v,p*g*w)}let C=new At;C.setAttribute("position",new un(b,y)),C.setAttribute("uv",new un(_,m)),C.setAttribute("faceIndex",new un(M,p)),e.push(C),s>or&&s--}return{lodPlanes:e,sizeLods:t,sigmas:i}}function Df(n,e,t){let i=new Qt(n,e,t);return i.texture.mapping=il,i.texture.name="PMREM.cubeUv",i.scissorTest=!0,i}function ma(n,e,t,i,s){n.viewport.set(e,t,i,s),n.scissor.set(e,t,i,s)}function p_(n,e,t){let i=new Float32Array(ys),s=new x(0,1,0);return new Gt({name:"SphericalGaussianBlur",defines:{n:ys,CUBEUV_TEXEL_WIDTH:1/e,CUBEUV_TEXEL_HEIGHT:1/t,CUBEUV_MAX_MIP:`${n}.0`},uniforms:{envMap:{value:null},samples:{value:1},weights:{value:i},latitudinal:{value:!1},dTheta:{value:0},mipInt:{value:0},poleAxis:{value:s}},vertexShader:Dh(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;
			uniform int samples;
			uniform float weights[ n ];
			uniform bool latitudinal;
			uniform float dTheta;
			uniform float mipInt;
			uniform vec3 poleAxis;

			#define ENVMAP_TYPE_CUBE_UV
			#include <cube_uv_reflection_fragment>

			vec3 getSample( float theta, vec3 axis ) {

				float cosTheta = cos( theta );
				// Rodrigues' axis-angle rotation
				vec3 sampleDirection = vOutputDirection * cosTheta
					+ cross( axis, vOutputDirection ) * sin( theta )
					+ axis * dot( axis, vOutputDirection ) * ( 1.0 - cosTheta );

				return bilinearCubeUV( envMap, sampleDirection, mipInt );

			}

			void main() {

				vec3 axis = latitudinal ? poleAxis : cross( poleAxis, vOutputDirection );

				if ( all( equal( axis, vec3( 0.0 ) ) ) ) {

					axis = vec3( vOutputDirection.z, 0.0, - vOutputDirection.x );

				}

				axis = normalize( axis );

				gl_FragColor = vec4( 0.0, 0.0, 0.0, 1.0 );
				gl_FragColor.rgb += weights[ 0 ] * getSample( 0.0, axis );

				for ( int i = 1; i < n; i++ ) {

					if ( i >= samples ) {

						break;

					}

					float theta = dTheta * float( i );
					gl_FragColor.rgb += weights[ i ] * getSample( -1.0 * theta, axis );
					gl_FragColor.rgb += weights[ i ] * getSample( theta, axis );

				}

			}
		`,blending:ui,depthTest:!1,depthWrite:!1})}function Uf(){return new Gt({name:"EquirectangularToCubeUV",uniforms:{envMap:{value:null}},vertexShader:Dh(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;

			#include <common>

			void main() {

				vec3 outputDirection = normalize( vOutputDirection );
				vec2 uv = equirectUv( outputDirection );

				gl_FragColor = vec4( texture2D ( envMap, uv ).rgb, 1.0 );

			}
		`,blending:ui,depthTest:!1,depthWrite:!1})}function Nf(){return new Gt({name:"CubemapToCubeUV",uniforms:{envMap:{value:null},flipEnvMap:{value:-1}},vertexShader:Dh(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			uniform float flipEnvMap;

			varying vec3 vOutputDirection;

			uniform samplerCube envMap;

			void main() {

				gl_FragColor = textureCube( envMap, vec3( flipEnvMap * vOutputDirection.x, vOutputDirection.yz ) );

			}
		`,blending:ui,depthTest:!1,depthWrite:!1})}function Dh(){return`

		precision mediump float;
		precision mediump int;

		attribute float faceIndex;

		varying vec3 vOutputDirection;

		// RH coordinate system; PMREM face-indexing convention
		vec3 getDirection( vec2 uv, float face ) {

			uv = 2.0 * uv - 1.0;

			vec3 direction = vec3( uv, 1.0 );

			if ( face == 0.0 ) {

				direction = direction.zyx; // ( 1, v, u ) pos x

			} else if ( face == 1.0 ) {

				direction = direction.xzy;
				direction.xz *= -1.0; // ( -u, 1, -v ) pos y

			} else if ( face == 2.0 ) {

				direction.x *= -1.0; // ( -u, v, 1 ) pos z

			} else if ( face == 3.0 ) {

				direction = direction.zyx;
				direction.xz *= -1.0; // ( -1, v, -u ) neg x

			} else if ( face == 4.0 ) {

				direction = direction.xzy;
				direction.xy *= -1.0; // ( -u, -1, v ) neg y

			} else if ( face == 5.0 ) {

				direction.z *= -1.0; // ( u, v, -1 ) neg z

			}

			return direction;

		}

		void main() {

			vOutputDirection = getDirection( uv, faceIndex );
			gl_Position = vec4( position, 1.0 );

		}
	`}function m_(n){let e=new WeakMap,t=null;function i(a){if(a&&a.isTexture){let l=a.mapping,c=l===Oc||l===Fc,h=l===ur||l===fr;if(c||h)if(a.isRenderTargetTexture&&a.needsPMREMUpdate===!0){a.needsPMREMUpdate=!1;let f=e.get(a);return t===null&&(t=new yr(n)),f=c?t.fromEquirectangular(a,f):t.fromCubemap(a,f),e.set(a,f),f.texture}else{if(e.has(a))return e.get(a).texture;{let f=a.image;if(c&&f&&f.height>0||h&&f&&s(f)){t===null&&(t=new yr(n));let u=c?t.fromEquirectangular(a):t.fromCubemap(a);return e.set(a,u),a.addEventListener("dispose",r),u.texture}else return null}}}return a}function s(a){let l=0,c=6;for(let h=0;h<c;h++)a[h]!==void 0&&l++;return l===c}function r(a){let l=a.target;l.removeEventListener("dispose",r);let c=e.get(l);c!==void 0&&(e.delete(l),c.dispose())}function o(){e=new WeakMap,t!==null&&(t.dispose(),t=null)}return{get:i,dispose:o}}function g_(n){let e={};function t(i){if(e[i]!==void 0)return e[i];let s;switch(i){case"WEBGL_depth_texture":s=n.getExtension("WEBGL_depth_texture")||n.getExtension("MOZ_WEBGL_depth_texture")||n.getExtension("WEBKIT_WEBGL_depth_texture");break;case"EXT_texture_filter_anisotropic":s=n.getExtension("EXT_texture_filter_anisotropic")||n.getExtension("MOZ_EXT_texture_filter_anisotropic")||n.getExtension("WEBKIT_EXT_texture_filter_anisotropic");break;case"WEBGL_compressed_texture_s3tc":s=n.getExtension("WEBGL_compressed_texture_s3tc")||n.getExtension("MOZ_WEBGL_compressed_texture_s3tc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_s3tc");break;case"WEBGL_compressed_texture_pvrtc":s=n.getExtension("WEBGL_compressed_texture_pvrtc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_pvrtc");break;default:s=n.getExtension(i)}return e[i]=s,s}return{has:function(i){return t(i)!==null},init:function(i){i.isWebGL2?(t("EXT_color_buffer_float"),t("WEBGL_clip_cull_distance")):(t("WEBGL_depth_texture"),t("OES_texture_float"),t("OES_texture_half_float"),t("OES_texture_half_float_linear"),t("OES_standard_derivatives"),t("OES_element_index_uint"),t("OES_vertex_array_object"),t("ANGLE_instanced_arrays")),t("OES_texture_float_linear"),t("EXT_color_buffer_half_float"),t("WEBGL_multisampled_render_to_texture")},get:function(i){let s=t(i);return s===null&&console.warn("THREE.WebGLRenderer: "+i+" extension not supported."),s}}}function y_(n,e,t,i){let s={},r=new WeakMap;function o(f){let u=f.target;u.index!==null&&e.remove(u.index);for(let g in u.attributes)e.remove(u.attributes[g]);for(let g in u.morphAttributes){let y=u.morphAttributes[g];for(let m=0,p=y.length;m<p;m++)e.remove(y[m])}u.removeEventListener("dispose",o),delete s[u.id];let d=r.get(u);d&&(e.remove(d),r.delete(u)),i.releaseStatesOfGeometry(u),u.isInstancedBufferGeometry===!0&&delete u._maxInstanceCount,t.memory.geometries--}function a(f,u){return s[u.id]===!0||(u.addEventListener("dispose",o),s[u.id]=!0,t.memory.geometries++),u}function l(f){let u=f.attributes;for(let g in u)e.update(u[g],n.ARRAY_BUFFER);let d=f.morphAttributes;for(let g in d){let y=d[g];for(let m=0,p=y.length;m<p;m++)e.update(y[m],n.ARRAY_BUFFER)}}function c(f){let u=[],d=f.index,g=f.attributes.position,y=0;if(d!==null){let b=d.array;y=d.version;for(let _=0,M=b.length;_<M;_+=3){let C=b[_+0],w=b[_+1],T=b[_+2];u.push(C,w,w,T,T,C)}}else if(g!==void 0){let b=g.array;y=g.version;for(let _=0,M=b.length/3-1;_<M;_+=3){let C=_+0,w=_+1,T=_+2;u.push(C,w,w,T,T,C)}}else return;let m=new(Sd(u)?za:Fa)(u,1);m.version=y;let p=r.get(f);p&&e.remove(p),r.set(f,m)}function h(f){let u=r.get(f);if(u){let d=f.index;d!==null&&u.version<d.version&&c(f)}else c(f);return r.get(f)}return{get:a,update:l,getWireframeAttribute:h}}function __(n,e,t,i){let s=i.isWebGL2,r;function o(d){r=d}let a,l;function c(d){a=d.type,l=d.bytesPerElement}function h(d,g){n.drawElements(r,g,a,d*l),t.update(g,r,1)}function f(d,g,y){if(y===0)return;let m,p;if(s)m=n,p="drawElementsInstanced";else if(m=e.get("ANGLE_instanced_arrays"),p="drawElementsInstancedANGLE",m===null){console.error("THREE.WebGLIndexedBufferRenderer: using THREE.InstancedBufferGeometry but hardware does not support extension ANGLE_instanced_arrays.");return}m[p](r,g,a,d*l,y),t.update(g,r,y)}function u(d,g,y){if(y===0)return;let m=e.get("WEBGL_multi_draw");if(m===null)for(let p=0;p<y;p++)this.render(d[p]/l,g[p]);else{m.multiDrawElementsWEBGL(r,g,0,a,d,0,y);let p=0;for(let b=0;b<y;b++)p+=g[b];t.update(p,r,1)}}this.setMode=o,this.setIndex=c,this.render=h,this.renderInstances=f,this.renderMultiDraw=u}function v_(n){let e={geometries:0,textures:0},t={frame:0,calls:0,triangles:0,points:0,lines:0};function i(r,o,a){switch(t.calls++,o){case n.TRIANGLES:t.triangles+=a*(r/3);break;case n.LINES:t.lines+=a*(r/2);break;case n.LINE_STRIP:t.lines+=a*(r-1);break;case n.LINE_LOOP:t.lines+=a*r;break;case n.POINTS:t.points+=a*r;break;default:console.error("THREE.WebGLInfo: Unknown draw mode:",o);break}}function s(){t.calls=0,t.triangles=0,t.points=0,t.lines=0}return{memory:e,render:t,programs:null,autoReset:!0,reset:s,update:i}}function x_(n,e){return n[0]-e[0]}function M_(n,e){return Math.abs(e[1])-Math.abs(n[1])}function b_(n,e,t){let i={},s=new Float32Array(8),r=new WeakMap,o=new It,a=[];for(let c=0;c<8;c++)a[c]=[c,0];function l(c,h,f){let u=c.morphTargetInfluences;if(e.isWebGL2===!0){let d=h.morphAttributes.position||h.morphAttributes.normal||h.morphAttributes.color,g=d!==void 0?d.length:0,y=r.get(h);if(y===void 0||y.count!==g){let D=function(){N.dispose(),r.delete(h),h.removeEventListener("dispose",D)};y!==void 0&&y.texture.dispose();let b=h.morphAttributes.position!==void 0,_=h.morphAttributes.normal!==void 0,M=h.morphAttributes.color!==void 0,C=h.morphAttributes.position||[],w=h.morphAttributes.normal||[],T=h.morphAttributes.color||[],z=0;b===!0&&(z=1),_===!0&&(z=2),M===!0&&(z=3);let E=h.attributes.position.count*z,v=1;E>e.maxTextureSize&&(v=Math.ceil(E/e.maxTextureSize),E=e.maxTextureSize);let I=new Float32Array(E*v*4*g),N=new Na(I,E,v,g);N.type=qi,N.needsUpdate=!0;let G=z*4;for(let k=0;k<g;k++){let X=C[k],te=w[k],ee=T[k],$=E*v*4*k;for(let ae=0;ae<X.count;ae++){let he=ae*G;b===!0&&(o.fromBufferAttribute(X,ae),I[$+he+0]=o.x,I[$+he+1]=o.y,I[$+he+2]=o.z,I[$+he+3]=0),_===!0&&(o.fromBufferAttribute(te,ae),I[$+he+4]=o.x,I[$+he+5]=o.y,I[$+he+6]=o.z,I[$+he+7]=0),M===!0&&(o.fromBufferAttribute(ee,ae),I[$+he+8]=o.x,I[$+he+9]=o.y,I[$+he+10]=o.z,I[$+he+11]=ee.itemSize===4?o.w:1)}}y={count:g,texture:N,size:new K(E,v)},r.set(h,y),h.addEventListener("dispose",D)}let m=0;for(let b=0;b<u.length;b++)m+=u[b];let p=h.morphTargetsRelative?1:1-m;f.getUniforms().setValue(n,"morphTargetBaseInfluence",p),f.getUniforms().setValue(n,"morphTargetInfluences",u),f.getUniforms().setValue(n,"morphTargetsTexture",y.texture,t),f.getUniforms().setValue(n,"morphTargetsTextureSize",y.size)}else{let d=u===void 0?0:u.length,g=i[h.id];if(g===void 0||g.length!==d){g=[];for(let _=0;_<d;_++)g[_]=[_,0];i[h.id]=g}for(let _=0;_<d;_++){let M=g[_];M[0]=_,M[1]=u[_]}g.sort(M_);for(let _=0;_<8;_++)_<d&&g[_][1]?(a[_][0]=g[_][0],a[_][1]=g[_][1]):(a[_][0]=Number.MAX_SAFE_INTEGER,a[_][1]=0);a.sort(x_);let y=h.morphAttributes.position,m=h.morphAttributes.normal,p=0;for(let _=0;_<8;_++){let M=a[_],C=M[0],w=M[1];C!==Number.MAX_SAFE_INTEGER&&w?(y&&h.getAttribute("morphTarget"+_)!==y[C]&&h.setAttribute("morphTarget"+_,y[C]),m&&h.getAttribute("morphNormal"+_)!==m[C]&&h.setAttribute("morphNormal"+_,m[C]),s[_]=w,p+=w):(y&&h.hasAttribute("morphTarget"+_)===!0&&h.deleteAttribute("morphTarget"+_),m&&h.hasAttribute("morphNormal"+_)===!0&&h.deleteAttribute("morphNormal"+_),s[_]=0)}let b=h.morphTargetsRelative?1:1-p;f.getUniforms().setValue(n,"morphTargetBaseInfluence",b),f.getUniforms().setValue(n,"morphTargetInfluences",s)}}return{update:l}}function E_(n,e,t,i){let s=new WeakMap;function r(l){let c=i.render.frame,h=l.geometry,f=e.get(l,h);if(s.get(f)!==c&&(e.update(f),s.set(f,c)),l.isInstancedMesh&&(l.hasEventListener("dispose",a)===!1&&l.addEventListener("dispose",a),s.get(l)!==c&&(t.update(l.instanceMatrix,n.ARRAY_BUFFER),l.instanceColor!==null&&t.update(l.instanceColor,n.ARRAY_BUFFER),s.set(l,c))),l.isSkinnedMesh){let u=l.skeleton;s.get(u)!==c&&(u.update(),s.set(u,c))}return f}function o(){s=new WeakMap}function a(l){let c=l.target;c.removeEventListener("dispose",a),t.remove(c.instanceMatrix),c.instanceColor!==null&&t.remove(c.instanceColor)}return{update:r,dispose:o}}var Ha=class extends Hn{constructor(e,t,i,s,r,o,a,l,c,h){if(h=h!==void 0?h:xs,h!==xs&&h!==dr)throw new Error("DepthTexture format must be either THREE.DepthFormat or THREE.DepthStencilFormat");i===void 0&&h===xs&&(i=Xi),i===void 0&&h===dr&&(i=vs),super(null,s,r,o,a,l,h,i,c),this.isDepthTexture=!0,this.image={width:e,height:t},this.magFilter=a!==void 0?a:vn,this.minFilter=l!==void 0?l:vn,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.compareFunction=e.compareFunction,this}toJSON(e){let t=super.toJSON(e);return this.compareFunction!==null&&(t.compareFunction=this.compareFunction),t}},Rd=new Hn,Cd=new Ha(1,1);Cd.compareFunction=Ed;var Pd=new Na,Id=new Gc,Ld=new ka,Of=[],Ff=[],zf=new Float32Array(16),Bf=new Float32Array(9),kf=new Float32Array(4);function Er(n,e,t){let i=n[0];if(i<=0||i>0)return n;let s=e*t,r=Of[s];if(r===void 0&&(r=new Float32Array(s),Of[s]=r),e!==0){i.toArray(r,0);for(let o=1,a=0;o!==e;++o)a+=t,n[o].toArray(r,a)}return r}function Yt(n,e){if(n.length!==e.length)return!1;for(let t=0,i=n.length;t<i;t++)if(n[t]!==e[t])return!1;return!0}function Zt(n,e){for(let t=0,i=e.length;t<i;t++)n[t]=e[t]}function ol(n,e){let t=Ff[e];t===void 0&&(t=new Int32Array(e),Ff[e]=t);for(let i=0;i!==e;++i)t[i]=n.allocateTextureUnit();return t}function S_(n,e){let t=this.cache;t[0]!==e&&(n.uniform1f(this.addr,e),t[0]=e)}function T_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2f(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Yt(t,e))return;n.uniform2fv(this.addr,e),Zt(t,e)}}function w_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3f(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else if(e.r!==void 0)(t[0]!==e.r||t[1]!==e.g||t[2]!==e.b)&&(n.uniform3f(this.addr,e.r,e.g,e.b),t[0]=e.r,t[1]=e.g,t[2]=e.b);else{if(Yt(t,e))return;n.uniform3fv(this.addr,e),Zt(t,e)}}function A_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4f(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Yt(t,e))return;n.uniform4fv(this.addr,e),Zt(t,e)}}function R_(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Yt(t,e))return;n.uniformMatrix2fv(this.addr,!1,e),Zt(t,e)}else{if(Yt(t,i))return;kf.set(i),n.uniformMatrix2fv(this.addr,!1,kf),Zt(t,i)}}function C_(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Yt(t,e))return;n.uniformMatrix3fv(this.addr,!1,e),Zt(t,e)}else{if(Yt(t,i))return;Bf.set(i),n.uniformMatrix3fv(this.addr,!1,Bf),Zt(t,i)}}function P_(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Yt(t,e))return;n.uniformMatrix4fv(this.addr,!1,e),Zt(t,e)}else{if(Yt(t,i))return;zf.set(i),n.uniformMatrix4fv(this.addr,!1,zf),Zt(t,i)}}function I_(n,e){let t=this.cache;t[0]!==e&&(n.uniform1i(this.addr,e),t[0]=e)}function L_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2i(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Yt(t,e))return;n.uniform2iv(this.addr,e),Zt(t,e)}}function D_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3i(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Yt(t,e))return;n.uniform3iv(this.addr,e),Zt(t,e)}}function U_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4i(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Yt(t,e))return;n.uniform4iv(this.addr,e),Zt(t,e)}}function N_(n,e){let t=this.cache;t[0]!==e&&(n.uniform1ui(this.addr,e),t[0]=e)}function O_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2ui(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Yt(t,e))return;n.uniform2uiv(this.addr,e),Zt(t,e)}}function F_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3ui(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Yt(t,e))return;n.uniform3uiv(this.addr,e),Zt(t,e)}}function z_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4ui(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Yt(t,e))return;n.uniform4uiv(this.addr,e),Zt(t,e)}}function B_(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s);let r=this.type===n.SAMPLER_2D_SHADOW?Cd:Rd;t.setTexture2D(e||r,s)}function k_(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture3D(e||Id,s)}function H_(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTextureCube(e||Ld,s)}function V_(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture2DArray(e||Pd,s)}function G_(n){switch(n){case 5126:return S_;case 35664:return T_;case 35665:return w_;case 35666:return A_;case 35674:return R_;case 35675:return C_;case 35676:return P_;case 5124:case 35670:return I_;case 35667:case 35671:return L_;case 35668:case 35672:return D_;case 35669:case 35673:return U_;case 5125:return N_;case 36294:return O_;case 36295:return F_;case 36296:return z_;case 35678:case 36198:case 36298:case 36306:case 35682:return B_;case 35679:case 36299:case 36307:return k_;case 35680:case 36300:case 36308:case 36293:return H_;case 36289:case 36303:case 36311:case 36292:return V_}}function W_(n,e){n.uniform1fv(this.addr,e)}function X_(n,e){let t=Er(e,this.size,2);n.uniform2fv(this.addr,t)}function q_(n,e){let t=Er(e,this.size,3);n.uniform3fv(this.addr,t)}function Y_(n,e){let t=Er(e,this.size,4);n.uniform4fv(this.addr,t)}function Z_(n,e){let t=Er(e,this.size,4);n.uniformMatrix2fv(this.addr,!1,t)}function J_(n,e){let t=Er(e,this.size,9);n.uniformMatrix3fv(this.addr,!1,t)}function K_(n,e){let t=Er(e,this.size,16);n.uniformMatrix4fv(this.addr,!1,t)}function $_(n,e){n.uniform1iv(this.addr,e)}function j_(n,e){n.uniform2iv(this.addr,e)}function Q_(n,e){n.uniform3iv(this.addr,e)}function ev(n,e){n.uniform4iv(this.addr,e)}function tv(n,e){n.uniform1uiv(this.addr,e)}function nv(n,e){n.uniform2uiv(this.addr,e)}function iv(n,e){n.uniform3uiv(this.addr,e)}function sv(n,e){n.uniform4uiv(this.addr,e)}function rv(n,e,t){let i=this.cache,s=e.length,r=ol(t,s);Yt(i,r)||(n.uniform1iv(this.addr,r),Zt(i,r));for(let o=0;o!==s;++o)t.setTexture2D(e[o]||Rd,r[o])}function ov(n,e,t){let i=this.cache,s=e.length,r=ol(t,s);Yt(i,r)||(n.uniform1iv(this.addr,r),Zt(i,r));for(let o=0;o!==s;++o)t.setTexture3D(e[o]||Id,r[o])}function av(n,e,t){let i=this.cache,s=e.length,r=ol(t,s);Yt(i,r)||(n.uniform1iv(this.addr,r),Zt(i,r));for(let o=0;o!==s;++o)t.setTextureCube(e[o]||Ld,r[o])}function lv(n,e,t){let i=this.cache,s=e.length,r=ol(t,s);Yt(i,r)||(n.uniform1iv(this.addr,r),Zt(i,r));for(let o=0;o!==s;++o)t.setTexture2DArray(e[o]||Pd,r[o])}function cv(n){switch(n){case 5126:return W_;case 35664:return X_;case 35665:return q_;case 35666:return Y_;case 35674:return Z_;case 35675:return J_;case 35676:return K_;case 5124:case 35670:return $_;case 35667:case 35671:return j_;case 35668:case 35672:return Q_;case 35669:case 35673:return ev;case 5125:return tv;case 36294:return nv;case 36295:return iv;case 36296:return sv;case 35678:case 36198:case 36298:case 36306:case 35682:return rv;case 35679:case 36299:case 36307:return ov;case 35680:case 36300:case 36308:case 36293:return av;case 36289:case 36303:case 36311:case 36292:return lv}}var qc=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.setValue=G_(t.type)}},Yc=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=cv(t.type)}},Zc=class{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,i){let s=this.seq;for(let r=0,o=s.length;r!==o;++r){let a=s[r];a.setValue(e,t[a.id],i)}}},wc=/(\w+)(\])?(\[|\.)?/g;function Hf(n,e){n.seq.push(e),n.map[e.id]=e}function hv(n,e,t){let i=n.name,s=i.length;for(wc.lastIndex=0;;){let r=wc.exec(i),o=wc.lastIndex,a=r[1],l=r[2]==="]",c=r[3];if(l&&(a=a|0),c===void 0||c==="["&&o+2===s){Hf(t,c===void 0?new qc(a,n,e):new Yc(a,n,e));break}else{let f=t.map[a];f===void 0&&(f=new Zc(a),Hf(t,f)),t=f}}}var hr=class{constructor(e,t){this.seq=[],this.map={};let i=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let s=0;s<i;++s){let r=e.getActiveUniform(t,s),o=e.getUniformLocation(t,r.name);hv(r,o,this)}}setValue(e,t,i,s){let r=this.map[t];r!==void 0&&r.setValue(e,i,s)}setOptional(e,t,i){let s=t[i];s!==void 0&&this.setValue(e,i,s)}static upload(e,t,i,s){for(let r=0,o=t.length;r!==o;++r){let a=t[r],l=i[a.id];l.needsUpdate!==!1&&a.setValue(e,l.value,s)}}static seqWithValue(e,t){let i=[];for(let s=0,r=e.length;s!==r;++s){let o=e[s];o.id in t&&i.push(o)}return i}};function Vf(n,e,t){let i=n.createShader(e);return n.shaderSource(i,t),n.compileShader(i),i}var uv=37297,fv=0;function dv(n,e){let t=n.split(`
`),i=[],s=Math.max(e-6,0),r=Math.min(e+6,t.length);for(let o=s;o<r;o++){let a=o+1;i.push(`${a===e?">":" "} ${a}: ${t[o]}`)}return i.join(`
`)}function pv(n){let e=gt.getPrimaries(gt.workingColorSpace),t=gt.getPrimaries(n),i;switch(e===t?i="":e===Ca&&t===Ra?i="LinearDisplayP3ToLinearSRGB":e===Ra&&t===Ca&&(i="LinearSRGBToLinearDisplayP3"),n){case Pi:case sl:return[i,"LinearTransferOETF"];case zt:case Ih:return[i,"sRGBTransferOETF"];default:return console.warn("THREE.WebGLProgram: Unsupported color space:",n),[i,"LinearTransferOETF"]}}function Gf(n,e,t){let i=n.getShaderParameter(e,n.COMPILE_STATUS),s=n.getShaderInfoLog(e).trim();if(i&&s==="")return"";let r=/ERROR: 0:(\d+)/.exec(s);if(r){let o=parseInt(r[1]);return t.toUpperCase()+`

`+s+`

`+dv(n.getShaderSource(e),o)}else return s}function mv(n,e){let t=pv(e);return`vec4 ${n}( vec4 value ) { return ${t[0]}( ${t[1]}( value ) ); }`}function gv(n,e){let t;switch(e){case wh:t="Linear";break;case Ah:t="Reinhard";break;case Rh:t="OptimizedCineon";break;case xo:t="ACESFilmic";break;case Ch:t="AgX";break;case A0:t="Custom";break;default:console.warn("THREE.WebGLProgram: Unsupported toneMapping:",e),t="Linear"}return"vec3 "+n+"( vec3 color ) { return "+t+"ToneMapping( color ); }"}function yv(n){return[n.extensionDerivatives||n.envMapCubeUVHeight||n.bumpMap||n.normalMapTangentSpace||n.clearcoatNormalMap||n.flatShading||n.shaderID==="physical"?"#extension GL_OES_standard_derivatives : enable":"",(n.extensionFragDepth||n.logarithmicDepthBuffer)&&n.rendererExtensionFragDepth?"#extension GL_EXT_frag_depth : enable":"",n.extensionDrawBuffers&&n.rendererExtensionDrawBuffers?"#extension GL_EXT_draw_buffers : require":"",(n.extensionShaderTextureLOD||n.envMap||n.transmission)&&n.rendererExtensionShaderTextureLod?"#extension GL_EXT_shader_texture_lod : enable":""].filter(ar).join(`
`)}function _v(n){return[n.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":""].filter(ar).join(`
`)}function vv(n){let e=[];for(let t in n){let i=n[t];i!==!1&&e.push("#define "+t+" "+i)}return e.join(`
`)}function xv(n,e){let t={},i=n.getProgramParameter(e,n.ACTIVE_ATTRIBUTES);for(let s=0;s<i;s++){let r=n.getActiveAttrib(e,s),o=r.name,a=1;r.type===n.FLOAT_MAT2&&(a=2),r.type===n.FLOAT_MAT3&&(a=3),r.type===n.FLOAT_MAT4&&(a=4),t[o]={type:r.type,location:n.getAttribLocation(e,o),locationSize:a}}return t}function ar(n){return n!==""}function Wf(n,e){let t=e.numSpotLightShadows+e.numSpotLightMaps-e.numSpotLightShadowsWithMaps;return n.replace(/NUM_DIR_LIGHTS/g,e.numDirLights).replace(/NUM_SPOT_LIGHTS/g,e.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,e.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,t).replace(/NUM_RECT_AREA_LIGHTS/g,e.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,e.numPointLights).replace(/NUM_HEMI_LIGHTS/g,e.numHemiLights).replace(/NUM_DIR_LIGHT_SHADOWS/g,e.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,e.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,e.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,e.numPointLightShadows)}function Xf(n,e){return n.replace(/NUM_CLIPPING_PLANES/g,e.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,e.numClippingPlanes-e.numClipIntersection)}var Mv=/^[ \t]*#include +<([\w\d./]+)>/gm;function Jc(n){return n.replace(Mv,Ev)}var bv=new Map([["encodings_fragment","colorspace_fragment"],["encodings_pars_fragment","colorspace_pars_fragment"],["output_fragment","opaque_fragment"]]);function Ev(n,e){let t=et[e];if(t===void 0){let i=bv.get(e);if(i!==void 0)t=et[i],console.warn('THREE.WebGLRenderer: Shader chunk "%s" has been deprecated. Use "%s" instead.',e,i);else throw new Error("Can not resolve #include <"+e+">")}return Jc(t)}var Sv=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function qf(n){return n.replace(Sv,Tv)}function Tv(n,e,t,i){let s="";for(let r=parseInt(e);r<parseInt(t);r++)s+=i.replace(/\[\s*i\s*\]/g,"[ "+r+" ]").replace(/UNROLLED_LOOP_INDEX/g,r);return s}function Yf(n){let e="precision "+n.precision+` float;
precision `+n.precision+" int;";return n.precision==="highp"?e+=`
#define HIGH_PRECISION`:n.precision==="mediump"?e+=`
#define MEDIUM_PRECISION`:n.precision==="lowp"&&(e+=`
#define LOW_PRECISION`),e}function wv(n){let e="SHADOWMAP_TYPE_BASIC";return n.shadowMapType===ud?e="SHADOWMAP_TYPE_PCF":n.shadowMapType===Th?e="SHADOWMAP_TYPE_PCF_SOFT":n.shadowMapType===Ai&&(e="SHADOWMAP_TYPE_VSM"),e}function Av(n){let e="ENVMAP_TYPE_CUBE";if(n.envMap)switch(n.envMapMode){case ur:case fr:e="ENVMAP_TYPE_CUBE";break;case il:e="ENVMAP_TYPE_CUBE_UV";break}return e}function Rv(n){let e="ENVMAP_MODE_REFLECTION";if(n.envMap)switch(n.envMapMode){case fr:e="ENVMAP_MODE_REFRACTION";break}return e}function Cv(n){let e="ENVMAP_BLENDING_NONE";if(n.envMap)switch(n.combine){case fd:e="ENVMAP_BLENDING_MULTIPLY";break;case T0:e="ENVMAP_BLENDING_MIX";break;case w0:e="ENVMAP_BLENDING_ADD";break}return e}function Pv(n){let e=n.envMapCubeUVHeight;if(e===null)return null;let t=Math.log2(e)-2,i=1/e;return{texelWidth:1/(3*Math.max(Math.pow(2,t),7*16)),texelHeight:i,maxMip:t}}function Iv(n,e,t,i){let s=n.getContext(),r=t.defines,o=t.vertexShader,a=t.fragmentShader,l=wv(t),c=Av(t),h=Rv(t),f=Cv(t),u=Pv(t),d=t.isWebGL2?"":yv(t),g=_v(t),y=vv(r),m=s.createProgram(),p,b,_=t.glslVersion?"#version "+t.glslVersion+`
`:"";t.isRawShaderMaterial?(p=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,y].filter(ar).join(`
`),p.length>0&&(p+=`
`),b=[d,"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,y].filter(ar).join(`
`),b.length>0&&(b+=`
`)):(p=[Yf(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,y,t.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",t.batching?"#define USE_BATCHING":"",t.instancing?"#define USE_INSTANCING":"",t.instancingColor?"#define USE_INSTANCING_COLOR":"",t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+h:"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.displacementMap?"#define USE_DISPLACEMENTMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.mapUv?"#define MAP_UV "+t.mapUv:"",t.alphaMapUv?"#define ALPHAMAP_UV "+t.alphaMapUv:"",t.lightMapUv?"#define LIGHTMAP_UV "+t.lightMapUv:"",t.aoMapUv?"#define AOMAP_UV "+t.aoMapUv:"",t.emissiveMapUv?"#define EMISSIVEMAP_UV "+t.emissiveMapUv:"",t.bumpMapUv?"#define BUMPMAP_UV "+t.bumpMapUv:"",t.normalMapUv?"#define NORMALMAP_UV "+t.normalMapUv:"",t.displacementMapUv?"#define DISPLACEMENTMAP_UV "+t.displacementMapUv:"",t.metalnessMapUv?"#define METALNESSMAP_UV "+t.metalnessMapUv:"",t.roughnessMapUv?"#define ROUGHNESSMAP_UV "+t.roughnessMapUv:"",t.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+t.anisotropyMapUv:"",t.clearcoatMapUv?"#define CLEARCOATMAP_UV "+t.clearcoatMapUv:"",t.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+t.clearcoatNormalMapUv:"",t.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+t.clearcoatRoughnessMapUv:"",t.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+t.iridescenceMapUv:"",t.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+t.iridescenceThicknessMapUv:"",t.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+t.sheenColorMapUv:"",t.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+t.sheenRoughnessMapUv:"",t.specularMapUv?"#define SPECULARMAP_UV "+t.specularMapUv:"",t.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+t.specularColorMapUv:"",t.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+t.specularIntensityMapUv:"",t.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+t.transmissionMapUv:"",t.thicknessMapUv?"#define THICKNESSMAP_UV "+t.thicknessMapUv:"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.flatShading?"#define FLAT_SHADED":"",t.skinning?"#define USE_SKINNING":"",t.morphTargets?"#define USE_MORPHTARGETS":"",t.morphNormals&&t.flatShading===!1?"#define USE_MORPHNORMALS":"",t.morphColors&&t.isWebGL2?"#define USE_MORPHCOLORS":"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_TEXTURE":"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_TEXTURE_STRIDE "+t.morphTextureStride:"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_COUNT "+t.morphTargetsCount:"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.sizeAttenuation?"#define USE_SIZEATTENUATION":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.useLegacyLights?"#define LEGACY_LIGHTS":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",t.logarithmicDepthBuffer&&t.rendererExtensionFragDepth?"#define USE_LOGDEPTHBUF_EXT":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#if ( defined( USE_MORPHTARGETS ) && ! defined( MORPHTARGETS_TEXTURE ) )","	attribute vec3 morphTarget0;","	attribute vec3 morphTarget1;","	attribute vec3 morphTarget2;","	attribute vec3 morphTarget3;","	#ifdef USE_MORPHNORMALS","		attribute vec3 morphNormal0;","		attribute vec3 morphNormal1;","		attribute vec3 morphNormal2;","		attribute vec3 morphNormal3;","	#else","		attribute vec3 morphTarget4;","		attribute vec3 morphTarget5;","		attribute vec3 morphTarget6;","		attribute vec3 morphTarget7;","	#endif","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(ar).join(`
`),b=[d,Yf(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,y,t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.matcap?"#define USE_MATCAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+c:"",t.envMap?"#define "+h:"",t.envMap?"#define "+f:"",u?"#define CUBEUV_TEXEL_WIDTH "+u.texelWidth:"",u?"#define CUBEUV_TEXEL_HEIGHT "+u.texelHeight:"",u?"#define CUBEUV_MAX_MIP "+u.maxMip+".0":"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoat?"#define USE_CLEARCOAT":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescence?"#define USE_IRIDESCENCE":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaTest?"#define USE_ALPHATEST":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.sheen?"#define USE_SHEEN":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors||t.instancingColor?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.gradientMap?"#define USE_GRADIENTMAP":"",t.flatShading?"#define FLAT_SHADED":"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.useLegacyLights?"#define LEGACY_LIGHTS":"",t.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",t.logarithmicDepthBuffer&&t.rendererExtensionFragDepth?"#define USE_LOGDEPTHBUF_EXT":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",t.toneMapping!==Ji?"#define TONE_MAPPING":"",t.toneMapping!==Ji?et.tonemapping_pars_fragment:"",t.toneMapping!==Ji?gv("toneMapping",t.toneMapping):"",t.dithering?"#define DITHERING":"",t.opaque?"#define OPAQUE":"",et.colorspace_pars_fragment,mv("linearToOutputTexel",t.outputColorSpace),t.useDepthPacking?"#define DEPTH_PACKING "+t.depthPacking:"",`
`].filter(ar).join(`
`)),o=Jc(o),o=Wf(o,t),o=Xf(o,t),a=Jc(a),a=Wf(a,t),a=Xf(a,t),o=qf(o),a=qf(a),t.isWebGL2&&t.isRawShaderMaterial!==!0&&(_=`#version 300 es
`,p=[g,"precision mediump sampler2DArray;","#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+p,b=["precision mediump sampler2DArray;","#define varying in",t.glslVersion===ff?"":"layout(location = 0) out highp vec4 pc_fragColor;",t.glslVersion===ff?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+b);let M=_+p+o,C=_+b+a,w=Vf(s,s.VERTEX_SHADER,M),T=Vf(s,s.FRAGMENT_SHADER,C);s.attachShader(m,w),s.attachShader(m,T),t.index0AttributeName!==void 0?s.bindAttribLocation(m,0,t.index0AttributeName):t.morphTargets===!0&&s.bindAttribLocation(m,0,"position"),s.linkProgram(m);function z(N){if(n.debug.checkShaderErrors){let G=s.getProgramInfoLog(m).trim(),D=s.getShaderInfoLog(w).trim(),k=s.getShaderInfoLog(T).trim(),X=!0,te=!0;if(s.getProgramParameter(m,s.LINK_STATUS)===!1)if(X=!1,typeof n.debug.onShaderError=="function")n.debug.onShaderError(s,m,w,T);else{let ee=Gf(s,w,"vertex"),$=Gf(s,T,"fragment");console.error("THREE.WebGLProgram: Shader Error "+s.getError()+" - VALIDATE_STATUS "+s.getProgramParameter(m,s.VALIDATE_STATUS)+`

Program Info Log: `+G+`
`+ee+`
`+$)}else G!==""?console.warn("THREE.WebGLProgram: Program Info Log:",G):(D===""||k==="")&&(te=!1);te&&(N.diagnostics={runnable:X,programLog:G,vertexShader:{log:D,prefix:p},fragmentShader:{log:k,prefix:b}})}s.deleteShader(w),s.deleteShader(T),E=new hr(s,m),v=xv(s,m)}let E;this.getUniforms=function(){return E===void 0&&z(this),E};let v;this.getAttributes=function(){return v===void 0&&z(this),v};let I=t.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return I===!1&&(I=s.getProgramParameter(m,uv)),I},this.destroy=function(){i.releaseStatesOfProgram(this),s.deleteProgram(m),this.program=void 0},this.type=t.shaderType,this.name=t.shaderName,this.id=fv++,this.cacheKey=e,this.usedTimes=1,this.program=m,this.vertexShader=w,this.fragmentShader=T,this}var Lv=0,Kc=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e){let t=e.vertexShader,i=e.fragmentShader,s=this._getShaderStage(t),r=this._getShaderStage(i),o=this._getShaderCacheForMaterial(e);return o.has(s)===!1&&(o.add(s),s.usedTimes++),o.has(r)===!1&&(o.add(r),r.usedTimes++),this}remove(e){let t=this.materialCache.get(e);for(let i of t)i.usedTimes--,i.usedTimes===0&&this.shaderCache.delete(i.code);return this.materialCache.delete(e),this}getVertexShaderID(e){return this._getShaderStage(e.vertexShader).id}getFragmentShaderID(e){return this._getShaderStage(e.fragmentShader).id}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){let t=this.materialCache,i=t.get(e);return i===void 0&&(i=new Set,t.set(e,i)),i}_getShaderStage(e){let t=this.shaderCache,i=t.get(e);return i===void 0&&(i=new $c(e),t.set(e,i)),i}},$c=class{constructor(e){this.id=Lv++,this.code=e,this.usedTimes=0}};function Dv(n,e,t,i,s,r,o){let a=new ao,l=new Kc,c=[],h=s.isWebGL2,f=s.logarithmicDepthBuffer,u=s.vertexTextures,d=s.precision,g={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distanceRGBA",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function y(E){return E===0?"uv":`uv${E}`}function m(E,v,I,N,G){let D=N.fog,k=G.geometry,X=E.isMeshStandardMaterial?N.environment:null,te=(E.isMeshStandardMaterial?t:e).get(E.envMap||X),ee=te&&te.mapping===il?te.image.height:null,$=g[E.type];E.precision!==null&&(d=s.getMaxPrecision(E.precision),d!==E.precision&&console.warn("THREE.WebGLProgram.getParameters:",E.precision,"not supported, using",d,"instead."));let ae=k.morphAttributes.position||k.morphAttributes.normal||k.morphAttributes.color,he=ae!==void 0?ae.length:0,Ee=0;k.morphAttributes.position!==void 0&&(Ee=1),k.morphAttributes.normal!==void 0&&(Ee=2),k.morphAttributes.color!==void 0&&(Ee=3);let J,le,Se,De;if($){let mn=ci[$];J=mn.vertexShader,le=mn.fragmentShader}else J=E.vertexShader,le=E.fragmentShader,l.update(E),Se=l.getVertexShaderID(E),De=l.getFragmentShaderID(E);let Ce=n.getRenderTarget(),ke=G.isInstancedMesh===!0,Ge=G.isBatchedMesh===!0,Ie=!!E.map,We=!!E.matcap,U=!!te,pe=!!E.aoMap,j=!!E.lightMap,fe=!!E.bumpMap,Q=!!E.normalMap,Ue=!!E.displacementMap,Te=!!E.emissiveMap,R=!!E.metalnessMap,S=!!E.roughnessMap,V=E.anisotropy>0,ue=E.clearcoat>0,se=E.iridescence>0,ie=E.sheen>0,Pe=E.transmission>0,be=V&&!!E.anisotropyMap,Ae=ue&&!!E.clearcoatMap,ze=ue&&!!E.clearcoatNormalMap,Ye=ue&&!!E.clearcoatRoughnessMap,re=se&&!!E.iridescenceMap,ot=se&&!!E.iridescenceThicknessMap,L=ie&&!!E.sheenColorMap,oe=ie&&!!E.sheenRoughnessMap,ve=!!E.specularMap,de=!!E.specularColorMap,Ne=!!E.specularIntensityMap,at=Pe&&!!E.transmissionMap,ut=Pe&&!!E.thicknessMap,it=!!E.gradientMap,_e=!!E.alphaMap,O=E.alphaTest>0,me=!!E.alphaHash,ge=!!E.extensions,Be=!!k.attributes.uv1,Oe=!!k.attributes.uv2,dt=!!k.attributes.uv3,pt=Ji;return E.toneMapped&&(Ce===null||Ce.isXRRenderTarget===!0)&&(pt=n.toneMapping),{isWebGL2:h,shaderID:$,shaderType:E.type,shaderName:E.name,vertexShader:J,fragmentShader:le,defines:E.defines,customVertexShaderID:Se,customFragmentShaderID:De,isRawShaderMaterial:E.isRawShaderMaterial===!0,glslVersion:E.glslVersion,precision:d,batching:Ge,instancing:ke,instancingColor:ke&&G.instanceColor!==null,supportsVertexTextures:u,outputColorSpace:Ce===null?n.outputColorSpace:Ce.isXRRenderTarget===!0?Ce.texture.colorSpace:Pi,map:Ie,matcap:We,envMap:U,envMapMode:U&&te.mapping,envMapCubeUVHeight:ee,aoMap:pe,lightMap:j,bumpMap:fe,normalMap:Q,displacementMap:u&&Ue,emissiveMap:Te,normalMapObjectSpace:Q&&E.normalMapType===B0,normalMapTangentSpace:Q&&E.normalMapType===bd,metalnessMap:R,roughnessMap:S,anisotropy:V,anisotropyMap:be,clearcoat:ue,clearcoatMap:Ae,clearcoatNormalMap:ze,clearcoatRoughnessMap:Ye,iridescence:se,iridescenceMap:re,iridescenceThicknessMap:ot,sheen:ie,sheenColorMap:L,sheenRoughnessMap:oe,specularMap:ve,specularColorMap:de,specularIntensityMap:Ne,transmission:Pe,transmissionMap:at,thicknessMap:ut,gradientMap:it,opaque:E.transparent===!1&&E.blending===Zi,alphaMap:_e,alphaTest:O,alphaHash:me,combine:E.combine,mapUv:Ie&&y(E.map.channel),aoMapUv:pe&&y(E.aoMap.channel),lightMapUv:j&&y(E.lightMap.channel),bumpMapUv:fe&&y(E.bumpMap.channel),normalMapUv:Q&&y(E.normalMap.channel),displacementMapUv:Ue&&y(E.displacementMap.channel),emissiveMapUv:Te&&y(E.emissiveMap.channel),metalnessMapUv:R&&y(E.metalnessMap.channel),roughnessMapUv:S&&y(E.roughnessMap.channel),anisotropyMapUv:be&&y(E.anisotropyMap.channel),clearcoatMapUv:Ae&&y(E.clearcoatMap.channel),clearcoatNormalMapUv:ze&&y(E.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:Ye&&y(E.clearcoatRoughnessMap.channel),iridescenceMapUv:re&&y(E.iridescenceMap.channel),iridescenceThicknessMapUv:ot&&y(E.iridescenceThicknessMap.channel),sheenColorMapUv:L&&y(E.sheenColorMap.channel),sheenRoughnessMapUv:oe&&y(E.sheenRoughnessMap.channel),specularMapUv:ve&&y(E.specularMap.channel),specularColorMapUv:de&&y(E.specularColorMap.channel),specularIntensityMapUv:Ne&&y(E.specularIntensityMap.channel),transmissionMapUv:at&&y(E.transmissionMap.channel),thicknessMapUv:ut&&y(E.thicknessMap.channel),alphaMapUv:_e&&y(E.alphaMap.channel),vertexTangents:!!k.attributes.tangent&&(Q||V),vertexColors:E.vertexColors,vertexAlphas:E.vertexColors===!0&&!!k.attributes.color&&k.attributes.color.itemSize===4,vertexUv1s:Be,vertexUv2s:Oe,vertexUv3s:dt,pointsUvs:G.isPoints===!0&&!!k.attributes.uv&&(Ie||_e),fog:!!D,useFog:E.fog===!0,fogExp2:D&&D.isFogExp2,flatShading:E.flatShading===!0,sizeAttenuation:E.sizeAttenuation===!0,logarithmicDepthBuffer:f,skinning:G.isSkinnedMesh===!0,morphTargets:k.morphAttributes.position!==void 0,morphNormals:k.morphAttributes.normal!==void 0,morphColors:k.morphAttributes.color!==void 0,morphTargetsCount:he,morphTextureStride:Ee,numDirLights:v.directional.length,numPointLights:v.point.length,numSpotLights:v.spot.length,numSpotLightMaps:v.spotLightMap.length,numRectAreaLights:v.rectArea.length,numHemiLights:v.hemi.length,numDirLightShadows:v.directionalShadowMap.length,numPointLightShadows:v.pointShadowMap.length,numSpotLightShadows:v.spotShadowMap.length,numSpotLightShadowsWithMaps:v.numSpotLightShadowsWithMaps,numLightProbes:v.numLightProbes,numClippingPlanes:o.numPlanes,numClipIntersection:o.numIntersection,dithering:E.dithering,shadowMapEnabled:n.shadowMap.enabled&&I.length>0,shadowMapType:n.shadowMap.type,toneMapping:pt,useLegacyLights:n._useLegacyLights,decodeVideoTexture:Ie&&E.map.isVideoTexture===!0&&gt.getTransfer(E.map.colorSpace)===Et,premultipliedAlpha:E.premultipliedAlpha,doubleSided:E.side===mt,flipSided:E.side===Xt,useDepthPacking:E.depthPacking>=0,depthPacking:E.depthPacking||0,index0AttributeName:E.index0AttributeName,extensionDerivatives:ge&&E.extensions.derivatives===!0,extensionFragDepth:ge&&E.extensions.fragDepth===!0,extensionDrawBuffers:ge&&E.extensions.drawBuffers===!0,extensionShaderTextureLOD:ge&&E.extensions.shaderTextureLOD===!0,extensionClipCullDistance:ge&&E.extensions.clipCullDistance&&i.has("WEBGL_clip_cull_distance"),rendererExtensionFragDepth:h||i.has("EXT_frag_depth"),rendererExtensionDrawBuffers:h||i.has("WEBGL_draw_buffers"),rendererExtensionShaderTextureLod:h||i.has("EXT_shader_texture_lod"),rendererExtensionParallelShaderCompile:i.has("KHR_parallel_shader_compile"),customProgramCacheKey:E.customProgramCacheKey()}}function p(E){let v=[];if(E.shaderID?v.push(E.shaderID):(v.push(E.customVertexShaderID),v.push(E.customFragmentShaderID)),E.defines!==void 0)for(let I in E.defines)v.push(I),v.push(E.defines[I]);return E.isRawShaderMaterial===!1&&(b(v,E),_(v,E),v.push(n.outputColorSpace)),v.push(E.customProgramCacheKey),v.join()}function b(E,v){E.push(v.precision),E.push(v.outputColorSpace),E.push(v.envMapMode),E.push(v.envMapCubeUVHeight),E.push(v.mapUv),E.push(v.alphaMapUv),E.push(v.lightMapUv),E.push(v.aoMapUv),E.push(v.bumpMapUv),E.push(v.normalMapUv),E.push(v.displacementMapUv),E.push(v.emissiveMapUv),E.push(v.metalnessMapUv),E.push(v.roughnessMapUv),E.push(v.anisotropyMapUv),E.push(v.clearcoatMapUv),E.push(v.clearcoatNormalMapUv),E.push(v.clearcoatRoughnessMapUv),E.push(v.iridescenceMapUv),E.push(v.iridescenceThicknessMapUv),E.push(v.sheenColorMapUv),E.push(v.sheenRoughnessMapUv),E.push(v.specularMapUv),E.push(v.specularColorMapUv),E.push(v.specularIntensityMapUv),E.push(v.transmissionMapUv),E.push(v.thicknessMapUv),E.push(v.combine),E.push(v.fogExp2),E.push(v.sizeAttenuation),E.push(v.morphTargetsCount),E.push(v.morphAttributeCount),E.push(v.numDirLights),E.push(v.numPointLights),E.push(v.numSpotLights),E.push(v.numSpotLightMaps),E.push(v.numHemiLights),E.push(v.numRectAreaLights),E.push(v.numDirLightShadows),E.push(v.numPointLightShadows),E.push(v.numSpotLightShadows),E.push(v.numSpotLightShadowsWithMaps),E.push(v.numLightProbes),E.push(v.shadowMapType),E.push(v.toneMapping),E.push(v.numClippingPlanes),E.push(v.numClipIntersection),E.push(v.depthPacking)}function _(E,v){a.disableAll(),v.isWebGL2&&a.enable(0),v.supportsVertexTextures&&a.enable(1),v.instancing&&a.enable(2),v.instancingColor&&a.enable(3),v.matcap&&a.enable(4),v.envMap&&a.enable(5),v.normalMapObjectSpace&&a.enable(6),v.normalMapTangentSpace&&a.enable(7),v.clearcoat&&a.enable(8),v.iridescence&&a.enable(9),v.alphaTest&&a.enable(10),v.vertexColors&&a.enable(11),v.vertexAlphas&&a.enable(12),v.vertexUv1s&&a.enable(13),v.vertexUv2s&&a.enable(14),v.vertexUv3s&&a.enable(15),v.vertexTangents&&a.enable(16),v.anisotropy&&a.enable(17),v.alphaHash&&a.enable(18),v.batching&&a.enable(19),E.push(a.mask),a.disableAll(),v.fog&&a.enable(0),v.useFog&&a.enable(1),v.flatShading&&a.enable(2),v.logarithmicDepthBuffer&&a.enable(3),v.skinning&&a.enable(4),v.morphTargets&&a.enable(5),v.morphNormals&&a.enable(6),v.morphColors&&a.enable(7),v.premultipliedAlpha&&a.enable(8),v.shadowMapEnabled&&a.enable(9),v.useLegacyLights&&a.enable(10),v.doubleSided&&a.enable(11),v.flipSided&&a.enable(12),v.useDepthPacking&&a.enable(13),v.dithering&&a.enable(14),v.transmission&&a.enable(15),v.sheen&&a.enable(16),v.opaque&&a.enable(17),v.pointsUvs&&a.enable(18),v.decodeVideoTexture&&a.enable(19),E.push(a.mask)}function M(E){let v=g[E.type],I;if(v){let N=ci[v];I=es.clone(N.uniforms)}else I=E.uniforms;return I}function C(E,v){let I;for(let N=0,G=c.length;N<G;N++){let D=c[N];if(D.cacheKey===v){I=D,++I.usedTimes;break}}return I===void 0&&(I=new Iv(n,v,E,r),c.push(I)),I}function w(E){if(--E.usedTimes===0){let v=c.indexOf(E);c[v]=c[c.length-1],c.pop(),E.destroy()}}function T(E){l.remove(E)}function z(){l.dispose()}return{getParameters:m,getProgramCacheKey:p,getUniforms:M,acquireProgram:C,releaseProgram:w,releaseShaderCache:T,programs:c,dispose:z}}function Uv(){let n=new WeakMap;function e(r){let o=n.get(r);return o===void 0&&(o={},n.set(r,o)),o}function t(r){n.delete(r)}function i(r,o,a){n.get(r)[o]=a}function s(){n=new WeakMap}return{get:e,remove:t,update:i,dispose:s}}function Nv(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.material.id!==e.material.id?n.material.id-e.material.id:n.z!==e.z?n.z-e.z:n.id-e.id}function Zf(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.z!==e.z?e.z-n.z:n.id-e.id}function Jf(){let n=[],e=0,t=[],i=[],s=[];function r(){e=0,t.length=0,i.length=0,s.length=0}function o(f,u,d,g,y,m){let p=n[e];return p===void 0?(p={id:f.id,object:f,geometry:u,material:d,groupOrder:g,renderOrder:f.renderOrder,z:y,group:m},n[e]=p):(p.id=f.id,p.object=f,p.geometry=u,p.material=d,p.groupOrder=g,p.renderOrder=f.renderOrder,p.z=y,p.group=m),e++,p}function a(f,u,d,g,y,m){let p=o(f,u,d,g,y,m);d.transmission>0?i.push(p):d.transparent===!0?s.push(p):t.push(p)}function l(f,u,d,g,y,m){let p=o(f,u,d,g,y,m);d.transmission>0?i.unshift(p):d.transparent===!0?s.unshift(p):t.unshift(p)}function c(f,u){t.length>1&&t.sort(f||Nv),i.length>1&&i.sort(u||Zf),s.length>1&&s.sort(u||Zf)}function h(){for(let f=e,u=n.length;f<u;f++){let d=n[f];if(d.id===null)break;d.id=null,d.object=null,d.geometry=null,d.material=null,d.group=null}}return{opaque:t,transmissive:i,transparent:s,init:r,push:a,unshift:l,finish:h,sort:c}}function Ov(){let n=new WeakMap;function e(i,s){let r=n.get(i),o;return r===void 0?(o=new Jf,n.set(i,[o])):s>=r.length?(o=new Jf,r.push(o)):o=r[s],o}function t(){n=new WeakMap}return{get:e,dispose:t}}function Fv(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"DirectionalLight":t={direction:new x,color:new ye};break;case"SpotLight":t={position:new x,direction:new x,color:new ye,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":t={position:new x,color:new ye,distance:0,decay:0};break;case"HemisphereLight":t={direction:new x,skyColor:new ye,groundColor:new ye};break;case"RectAreaLight":t={color:new ye,position:new x,halfWidth:new x,halfHeight:new x};break}return n[e.id]=t,t}}}function zv(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"DirectionalLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new K};break;case"SpotLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new K};break;case"PointLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new K,shadowCameraNear:1,shadowCameraFar:1e3};break}return n[e.id]=t,t}}}var Bv=0;function kv(n,e){return(e.castShadow?2:0)-(n.castShadow?2:0)+(e.map?1:0)-(n.map?1:0)}function Hv(n,e){let t=new Fv,i=zv(),s={version:0,hash:{directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let h=0;h<9;h++)s.probe.push(new x);let r=new x,o=new Mt,a=new Mt;function l(h,f){let u=0,d=0,g=0;for(let N=0;N<9;N++)s.probe[N].set(0,0,0);let y=0,m=0,p=0,b=0,_=0,M=0,C=0,w=0,T=0,z=0,E=0;h.sort(kv);let v=f===!0?Math.PI:1;for(let N=0,G=h.length;N<G;N++){let D=h[N],k=D.color,X=D.intensity,te=D.distance,ee=D.shadow&&D.shadow.map?D.shadow.map.texture:null;if(D.isAmbientLight)u+=k.r*X*v,d+=k.g*X*v,g+=k.b*X*v;else if(D.isLightProbe){for(let $=0;$<9;$++)s.probe[$].addScaledVector(D.sh.coefficients[$],X);E++}else if(D.isDirectionalLight){let $=t.get(D);if($.color.copy(D.color).multiplyScalar(D.intensity*v),D.castShadow){let ae=D.shadow,he=i.get(D);he.shadowBias=ae.bias,he.shadowNormalBias=ae.normalBias,he.shadowRadius=ae.radius,he.shadowMapSize=ae.mapSize,s.directionalShadow[y]=he,s.directionalShadowMap[y]=ee,s.directionalShadowMatrix[y]=D.shadow.matrix,M++}s.directional[y]=$,y++}else if(D.isSpotLight){let $=t.get(D);$.position.setFromMatrixPosition(D.matrixWorld),$.color.copy(k).multiplyScalar(X*v),$.distance=te,$.coneCos=Math.cos(D.angle),$.penumbraCos=Math.cos(D.angle*(1-D.penumbra)),$.decay=D.decay,s.spot[p]=$;let ae=D.shadow;if(D.map&&(s.spotLightMap[T]=D.map,T++,ae.updateMatrices(D),D.castShadow&&z++),s.spotLightMatrix[p]=ae.matrix,D.castShadow){let he=i.get(D);he.shadowBias=ae.bias,he.shadowNormalBias=ae.normalBias,he.shadowRadius=ae.radius,he.shadowMapSize=ae.mapSize,s.spotShadow[p]=he,s.spotShadowMap[p]=ee,w++}p++}else if(D.isRectAreaLight){let $=t.get(D);$.color.copy(k).multiplyScalar(X),$.halfWidth.set(D.width*.5,0,0),$.halfHeight.set(0,D.height*.5,0),s.rectArea[b]=$,b++}else if(D.isPointLight){let $=t.get(D);if($.color.copy(D.color).multiplyScalar(D.intensity*v),$.distance=D.distance,$.decay=D.decay,D.castShadow){let ae=D.shadow,he=i.get(D);he.shadowBias=ae.bias,he.shadowNormalBias=ae.normalBias,he.shadowRadius=ae.radius,he.shadowMapSize=ae.mapSize,he.shadowCameraNear=ae.camera.near,he.shadowCameraFar=ae.camera.far,s.pointShadow[m]=he,s.pointShadowMap[m]=ee,s.pointShadowMatrix[m]=D.shadow.matrix,C++}s.point[m]=$,m++}else if(D.isHemisphereLight){let $=t.get(D);$.skyColor.copy(D.color).multiplyScalar(X*v),$.groundColor.copy(D.groundColor).multiplyScalar(X*v),s.hemi[_]=$,_++}}b>0&&(e.isWebGL2?n.has("OES_texture_float_linear")===!0?(s.rectAreaLTC1=xe.LTC_FLOAT_1,s.rectAreaLTC2=xe.LTC_FLOAT_2):(s.rectAreaLTC1=xe.LTC_HALF_1,s.rectAreaLTC2=xe.LTC_HALF_2):n.has("OES_texture_float_linear")===!0?(s.rectAreaLTC1=xe.LTC_FLOAT_1,s.rectAreaLTC2=xe.LTC_FLOAT_2):n.has("OES_texture_half_float_linear")===!0?(s.rectAreaLTC1=xe.LTC_HALF_1,s.rectAreaLTC2=xe.LTC_HALF_2):console.error("THREE.WebGLRenderer: Unable to use RectAreaLight. Missing WebGL extensions.")),s.ambient[0]=u,s.ambient[1]=d,s.ambient[2]=g;let I=s.hash;(I.directionalLength!==y||I.pointLength!==m||I.spotLength!==p||I.rectAreaLength!==b||I.hemiLength!==_||I.numDirectionalShadows!==M||I.numPointShadows!==C||I.numSpotShadows!==w||I.numSpotMaps!==T||I.numLightProbes!==E)&&(s.directional.length=y,s.spot.length=p,s.rectArea.length=b,s.point.length=m,s.hemi.length=_,s.directionalShadow.length=M,s.directionalShadowMap.length=M,s.pointShadow.length=C,s.pointShadowMap.length=C,s.spotShadow.length=w,s.spotShadowMap.length=w,s.directionalShadowMatrix.length=M,s.pointShadowMatrix.length=C,s.spotLightMatrix.length=w+T-z,s.spotLightMap.length=T,s.numSpotLightShadowsWithMaps=z,s.numLightProbes=E,I.directionalLength=y,I.pointLength=m,I.spotLength=p,I.rectAreaLength=b,I.hemiLength=_,I.numDirectionalShadows=M,I.numPointShadows=C,I.numSpotShadows=w,I.numSpotMaps=T,I.numLightProbes=E,s.version=Bv++)}function c(h,f){let u=0,d=0,g=0,y=0,m=0,p=f.matrixWorldInverse;for(let b=0,_=h.length;b<_;b++){let M=h[b];if(M.isDirectionalLight){let C=s.directional[u];C.direction.setFromMatrixPosition(M.matrixWorld),r.setFromMatrixPosition(M.target.matrixWorld),C.direction.sub(r),C.direction.transformDirection(p),u++}else if(M.isSpotLight){let C=s.spot[g];C.position.setFromMatrixPosition(M.matrixWorld),C.position.applyMatrix4(p),C.direction.setFromMatrixPosition(M.matrixWorld),r.setFromMatrixPosition(M.target.matrixWorld),C.direction.sub(r),C.direction.transformDirection(p),g++}else if(M.isRectAreaLight){let C=s.rectArea[y];C.position.setFromMatrixPosition(M.matrixWorld),C.position.applyMatrix4(p),a.identity(),o.copy(M.matrixWorld),o.premultiply(p),a.extractRotation(o),C.halfWidth.set(M.width*.5,0,0),C.halfHeight.set(0,M.height*.5,0),C.halfWidth.applyMatrix4(a),C.halfHeight.applyMatrix4(a),y++}else if(M.isPointLight){let C=s.point[d];C.position.setFromMatrixPosition(M.matrixWorld),C.position.applyMatrix4(p),d++}else if(M.isHemisphereLight){let C=s.hemi[m];C.direction.setFromMatrixPosition(M.matrixWorld),C.direction.transformDirection(p),m++}}}return{setup:l,setupView:c,state:s}}function Kf(n,e){let t=new Hv(n,e),i=[],s=[];function r(){i.length=0,s.length=0}function o(f){i.push(f)}function a(f){s.push(f)}function l(f){t.setup(i,f)}function c(f){t.setupView(i,f)}return{init:r,state:{lightsArray:i,shadowsArray:s,lights:t},setupLights:l,setupLightsView:c,pushLight:o,pushShadow:a}}function Vv(n,e){let t=new WeakMap;function i(r,o=0){let a=t.get(r),l;return a===void 0?(l=new Kf(n,e),t.set(r,[l])):o>=a.length?(l=new Kf(n,e),a.push(l)):l=a[o],l}function s(){t=new WeakMap}return{get:i,dispose:s}}var jc=class extends mi{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=F0,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}},Qc=class extends mi{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}},Gv=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,Wv=`uniform sampler2D shadow_pass;
uniform vec2 resolution;
uniform float radius;
#include <packing>
void main() {
	const float samples = float( VSM_SAMPLES );
	float mean = 0.0;
	float squared_mean = 0.0;
	float uvStride = samples <= 1.0 ? 0.0 : 2.0 / ( samples - 1.0 );
	float uvStart = samples <= 1.0 ? 0.0 : - 1.0;
	for ( float i = 0.0; i < samples; i ++ ) {
		float uvOffset = uvStart + i * uvStride;
		#ifdef HORIZONTAL_PASS
			vec2 distribution = unpackRGBATo2Half( texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( uvOffset, 0.0 ) * radius ) / resolution ) );
			mean += distribution.x;
			squared_mean += distribution.y * distribution.y + distribution.x * distribution.x;
		#else
			float depth = unpackRGBAToDepth( texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( 0.0, uvOffset ) * radius ) / resolution ) );
			mean += depth;
			squared_mean += depth * depth;
		#endif
	}
	mean = mean / samples;
	squared_mean = squared_mean / samples;
	float std_dev = sqrt( squared_mean - mean * mean );
	gl_FragColor = pack2HalfToRGBA( vec2( mean, std_dev ) );
}`;function Xv(n,e,t){let i=new lo,s=new K,r=new K,o=new It,a=new jc({depthPacking:z0}),l=new Qc,c={},h=t.maxTextureSize,f={[di]:Xt,[Xt]:di,[mt]:mt},u=new Gt({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new K},radius:{value:4}},vertexShader:Gv,fragmentShader:Wv}),d=u.clone();d.defines.HORIZONTAL_PASS=1;let g=new At;g.setAttribute("position",new un(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let y=new tt(g,u),m=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=ud;let p=this.type;this.render=function(w,T,z){if(m.enabled===!1||m.autoUpdate===!1&&m.needsUpdate===!1||w.length===0)return;let E=n.getRenderTarget(),v=n.getActiveCubeFace(),I=n.getActiveMipmapLevel(),N=n.state;N.setBlending(ui),N.buffers.color.setClear(1,1,1,1),N.buffers.depth.setTest(!0),N.setScissorTest(!1);let G=p!==Ai&&this.type===Ai,D=p===Ai&&this.type!==Ai;for(let k=0,X=w.length;k<X;k++){let te=w[k],ee=te.shadow;if(ee===void 0){console.warn("THREE.WebGLShadowMap:",te,"has no shadow.");continue}if(ee.autoUpdate===!1&&ee.needsUpdate===!1)continue;s.copy(ee.mapSize);let $=ee.getFrameExtents();if(s.multiply($),r.copy(ee.mapSize),(s.x>h||s.y>h)&&(s.x>h&&(r.x=Math.floor(h/$.x),s.x=r.x*$.x,ee.mapSize.x=r.x),s.y>h&&(r.y=Math.floor(h/$.y),s.y=r.y*$.y,ee.mapSize.y=r.y)),ee.map===null||G===!0||D===!0){let he=this.type!==Ai?{minFilter:vn,magFilter:vn}:{};ee.map!==null&&ee.map.dispose(),ee.map=new Qt(s.x,s.y,he),ee.map.texture.name=te.name+".shadowMap",ee.camera.updateProjectionMatrix()}n.setRenderTarget(ee.map),n.clear();let ae=ee.getViewportCount();for(let he=0;he<ae;he++){let Ee=ee.getViewport(he);o.set(r.x*Ee.x,r.y*Ee.y,r.x*Ee.z,r.y*Ee.w),N.viewport(o),ee.updateMatrices(te,he),i=ee.getFrustum(),M(T,z,ee.camera,te,this.type)}ee.isPointLightShadow!==!0&&this.type===Ai&&b(ee,z),ee.needsUpdate=!1}p=this.type,m.needsUpdate=!1,n.setRenderTarget(E,v,I)};function b(w,T){let z=e.update(y);u.defines.VSM_SAMPLES!==w.blurSamples&&(u.defines.VSM_SAMPLES=w.blurSamples,d.defines.VSM_SAMPLES=w.blurSamples,u.needsUpdate=!0,d.needsUpdate=!0),w.mapPass===null&&(w.mapPass=new Qt(s.x,s.y)),u.uniforms.shadow_pass.value=w.map.texture,u.uniforms.resolution.value=w.mapSize,u.uniforms.radius.value=w.radius,n.setRenderTarget(w.mapPass),n.clear(),n.renderBufferDirect(T,null,z,u,y,null),d.uniforms.shadow_pass.value=w.mapPass.texture,d.uniforms.resolution.value=w.mapSize,d.uniforms.radius.value=w.radius,n.setRenderTarget(w.map),n.clear(),n.renderBufferDirect(T,null,z,d,y,null)}function _(w,T,z,E){let v=null,I=z.isPointLight===!0?w.customDistanceMaterial:w.customDepthMaterial;if(I!==void 0)v=I;else if(v=z.isPointLight===!0?l:a,n.localClippingEnabled&&T.clipShadows===!0&&Array.isArray(T.clippingPlanes)&&T.clippingPlanes.length!==0||T.displacementMap&&T.displacementScale!==0||T.alphaMap&&T.alphaTest>0||T.map&&T.alphaTest>0){let N=v.uuid,G=T.uuid,D=c[N];D===void 0&&(D={},c[N]=D);let k=D[G];k===void 0&&(k=v.clone(),D[G]=k,T.addEventListener("dispose",C)),v=k}if(v.visible=T.visible,v.wireframe=T.wireframe,E===Ai?v.side=T.shadowSide!==null?T.shadowSide:T.side:v.side=T.shadowSide!==null?T.shadowSide:f[T.side],v.alphaMap=T.alphaMap,v.alphaTest=T.alphaTest,v.map=T.map,v.clipShadows=T.clipShadows,v.clippingPlanes=T.clippingPlanes,v.clipIntersection=T.clipIntersection,v.displacementMap=T.displacementMap,v.displacementScale=T.displacementScale,v.displacementBias=T.displacementBias,v.wireframeLinewidth=T.wireframeLinewidth,v.linewidth=T.linewidth,z.isPointLight===!0&&v.isMeshDistanceMaterial===!0){let N=n.properties.get(v);N.light=z}return v}function M(w,T,z,E,v){if(w.visible===!1)return;if(w.layers.test(T.layers)&&(w.isMesh||w.isLine||w.isPoints)&&(w.castShadow||w.receiveShadow&&v===Ai)&&(!w.frustumCulled||i.intersectsObject(w))){w.modelViewMatrix.multiplyMatrices(z.matrixWorldInverse,w.matrixWorld);let G=e.update(w),D=w.material;if(Array.isArray(D)){let k=G.groups;for(let X=0,te=k.length;X<te;X++){let ee=k[X],$=D[ee.materialIndex];if($&&$.visible){let ae=_(w,$,E,v);w.onBeforeShadow(n,w,T,z,G,ae,ee),n.renderBufferDirect(z,null,G,ae,w,ee),w.onAfterShadow(n,w,T,z,G,ae,ee)}}}else if(D.visible){let k=_(w,D,E,v);w.onBeforeShadow(n,w,T,z,G,k,null),n.renderBufferDirect(z,null,G,k,w,null),w.onAfterShadow(n,w,T,z,G,k,null)}}let N=w.children;for(let G=0,D=N.length;G<D;G++)M(N[G],T,z,E,v)}function C(w){w.target.removeEventListener("dispose",C);for(let z in c){let E=c[z],v=w.target.uuid;v in E&&(E[v].dispose(),delete E[v])}}}function qv(n,e,t){let i=t.isWebGL2;function s(){let O=!1,me=new It,ge=null,Be=new It(0,0,0,0);return{setMask:function(Oe){ge!==Oe&&!O&&(n.colorMask(Oe,Oe,Oe,Oe),ge=Oe)},setLocked:function(Oe){O=Oe},setClear:function(Oe,dt,pt,Kt,mn){mn===!0&&(Oe*=Kt,dt*=Kt,pt*=Kt),me.set(Oe,dt,pt,Kt),Be.equals(me)===!1&&(n.clearColor(Oe,dt,pt,Kt),Be.copy(me))},reset:function(){O=!1,ge=null,Be.set(-1,0,0,0)}}}function r(){let O=!1,me=null,ge=null,Be=null;return{setTest:function(Oe){Oe?Ge(n.DEPTH_TEST):Ie(n.DEPTH_TEST)},setMask:function(Oe){me!==Oe&&!O&&(n.depthMask(Oe),me=Oe)},setFunc:function(Oe){if(ge!==Oe){switch(Oe){case _0:n.depthFunc(n.NEVER);break;case v0:n.depthFunc(n.ALWAYS);break;case x0:n.depthFunc(n.LESS);break;case Sa:n.depthFunc(n.LEQUAL);break;case M0:n.depthFunc(n.EQUAL);break;case b0:n.depthFunc(n.GEQUAL);break;case E0:n.depthFunc(n.GREATER);break;case S0:n.depthFunc(n.NOTEQUAL);break;default:n.depthFunc(n.LEQUAL)}ge=Oe}},setLocked:function(Oe){O=Oe},setClear:function(Oe){Be!==Oe&&(n.clearDepth(Oe),Be=Oe)},reset:function(){O=!1,me=null,ge=null,Be=null}}}function o(){let O=!1,me=null,ge=null,Be=null,Oe=null,dt=null,pt=null,Kt=null,mn=null;return{setTest:function(wt){O||(wt?Ge(n.STENCIL_TEST):Ie(n.STENCIL_TEST))},setMask:function(wt){me!==wt&&!O&&(n.stencilMask(wt),me=wt)},setFunc:function(wt,gn,li){(ge!==wt||Be!==gn||Oe!==li)&&(n.stencilFunc(wt,gn,li),ge=wt,Be=gn,Oe=li)},setOp:function(wt,gn,li){(dt!==wt||pt!==gn||Kt!==li)&&(n.stencilOp(wt,gn,li),dt=wt,pt=gn,Kt=li)},setLocked:function(wt){O=wt},setClear:function(wt){mn!==wt&&(n.clearStencil(wt),mn=wt)},reset:function(){O=!1,me=null,ge=null,Be=null,Oe=null,dt=null,pt=null,Kt=null,mn=null}}}let a=new s,l=new r,c=new o,h=new WeakMap,f=new WeakMap,u={},d={},g=new WeakMap,y=[],m=null,p=!1,b=null,_=null,M=null,C=null,w=null,T=null,z=null,E=new ye(0,0,0),v=0,I=!1,N=null,G=null,D=null,k=null,X=null,te=n.getParameter(n.MAX_COMBINED_TEXTURE_IMAGE_UNITS),ee=!1,$=0,ae=n.getParameter(n.VERSION);ae.indexOf("WebGL")!==-1?($=parseFloat(/^WebGL (\d)/.exec(ae)[1]),ee=$>=1):ae.indexOf("OpenGL ES")!==-1&&($=parseFloat(/^OpenGL ES (\d)/.exec(ae)[1]),ee=$>=2);let he=null,Ee={},J=n.getParameter(n.SCISSOR_BOX),le=n.getParameter(n.VIEWPORT),Se=new It().fromArray(J),De=new It().fromArray(le);function Ce(O,me,ge,Be){let Oe=new Uint8Array(4),dt=n.createTexture();n.bindTexture(O,dt),n.texParameteri(O,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(O,n.TEXTURE_MAG_FILTER,n.NEAREST);for(let pt=0;pt<ge;pt++)i&&(O===n.TEXTURE_3D||O===n.TEXTURE_2D_ARRAY)?n.texImage3D(me,0,n.RGBA,1,1,Be,0,n.RGBA,n.UNSIGNED_BYTE,Oe):n.texImage2D(me+pt,0,n.RGBA,1,1,0,n.RGBA,n.UNSIGNED_BYTE,Oe);return dt}let ke={};ke[n.TEXTURE_2D]=Ce(n.TEXTURE_2D,n.TEXTURE_2D,1),ke[n.TEXTURE_CUBE_MAP]=Ce(n.TEXTURE_CUBE_MAP,n.TEXTURE_CUBE_MAP_POSITIVE_X,6),i&&(ke[n.TEXTURE_2D_ARRAY]=Ce(n.TEXTURE_2D_ARRAY,n.TEXTURE_2D_ARRAY,1,1),ke[n.TEXTURE_3D]=Ce(n.TEXTURE_3D,n.TEXTURE_3D,1,1)),a.setClear(0,0,0,1),l.setClear(1),c.setClear(0),Ge(n.DEPTH_TEST),l.setFunc(Sa),Te(!1),R(Pu),Ge(n.CULL_FACE),Q(ui);function Ge(O){u[O]!==!0&&(n.enable(O),u[O]=!0)}function Ie(O){u[O]!==!1&&(n.disable(O),u[O]=!1)}function We(O,me){return d[O]!==me?(n.bindFramebuffer(O,me),d[O]=me,i&&(O===n.DRAW_FRAMEBUFFER&&(d[n.FRAMEBUFFER]=me),O===n.FRAMEBUFFER&&(d[n.DRAW_FRAMEBUFFER]=me)),!0):!1}function U(O,me){let ge=y,Be=!1;if(O)if(ge=g.get(me),ge===void 0&&(ge=[],g.set(me,ge)),O.isWebGLMultipleRenderTargets){let Oe=O.texture;if(ge.length!==Oe.length||ge[0]!==n.COLOR_ATTACHMENT0){for(let dt=0,pt=Oe.length;dt<pt;dt++)ge[dt]=n.COLOR_ATTACHMENT0+dt;ge.length=Oe.length,Be=!0}}else ge[0]!==n.COLOR_ATTACHMENT0&&(ge[0]=n.COLOR_ATTACHMENT0,Be=!0);else ge[0]!==n.BACK&&(ge[0]=n.BACK,Be=!0);Be&&(t.isWebGL2?n.drawBuffers(ge):e.get("WEBGL_draw_buffers").drawBuffersWEBGL(ge))}function pe(O){return m!==O?(n.useProgram(O),m=O,!0):!1}let j={[gs]:n.FUNC_ADD,[i0]:n.FUNC_SUBTRACT,[s0]:n.FUNC_REVERSE_SUBTRACT};if(i)j[Du]=n.MIN,j[Uu]=n.MAX;else{let O=e.get("EXT_blend_minmax");O!==null&&(j[Du]=O.MIN_EXT,j[Uu]=O.MAX_EXT)}let fe={[r0]:n.ZERO,[o0]:n.ONE,[a0]:n.SRC_COLOR,[Uc]:n.SRC_ALPHA,[d0]:n.SRC_ALPHA_SATURATE,[u0]:n.DST_COLOR,[c0]:n.DST_ALPHA,[l0]:n.ONE_MINUS_SRC_COLOR,[Nc]:n.ONE_MINUS_SRC_ALPHA,[f0]:n.ONE_MINUS_DST_COLOR,[h0]:n.ONE_MINUS_DST_ALPHA,[p0]:n.CONSTANT_COLOR,[m0]:n.ONE_MINUS_CONSTANT_COLOR,[g0]:n.CONSTANT_ALPHA,[y0]:n.ONE_MINUS_CONSTANT_ALPHA};function Q(O,me,ge,Be,Oe,dt,pt,Kt,mn,wt){if(O===ui){p===!0&&(Ie(n.BLEND),p=!1);return}if(p===!1&&(Ge(n.BLEND),p=!0),O!==n0){if(O!==b||wt!==I){if((_!==gs||w!==gs)&&(n.blendEquation(n.FUNC_ADD),_=gs,w=gs),wt)switch(O){case Zi:n.blendFuncSeparate(n.ONE,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case Ci:n.blendFunc(n.ONE,n.ONE);break;case Iu:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case Lu:n.blendFuncSeparate(n.ZERO,n.SRC_COLOR,n.ZERO,n.SRC_ALPHA);break;default:console.error("THREE.WebGLState: Invalid blending: ",O);break}else switch(O){case Zi:n.blendFuncSeparate(n.SRC_ALPHA,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case Ci:n.blendFunc(n.SRC_ALPHA,n.ONE);break;case Iu:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case Lu:n.blendFunc(n.ZERO,n.SRC_COLOR);break;default:console.error("THREE.WebGLState: Invalid blending: ",O);break}M=null,C=null,T=null,z=null,E.set(0,0,0),v=0,b=O,I=wt}return}Oe=Oe||me,dt=dt||ge,pt=pt||Be,(me!==_||Oe!==w)&&(n.blendEquationSeparate(j[me],j[Oe]),_=me,w=Oe),(ge!==M||Be!==C||dt!==T||pt!==z)&&(n.blendFuncSeparate(fe[ge],fe[Be],fe[dt],fe[pt]),M=ge,C=Be,T=dt,z=pt),(Kt.equals(E)===!1||mn!==v)&&(n.blendColor(Kt.r,Kt.g,Kt.b,mn),E.copy(Kt),v=mn),b=O,I=!1}function Ue(O,me){O.side===mt?Ie(n.CULL_FACE):Ge(n.CULL_FACE);let ge=O.side===Xt;me&&(ge=!ge),Te(ge),O.blending===Zi&&O.transparent===!1?Q(ui):Q(O.blending,O.blendEquation,O.blendSrc,O.blendDst,O.blendEquationAlpha,O.blendSrcAlpha,O.blendDstAlpha,O.blendColor,O.blendAlpha,O.premultipliedAlpha),l.setFunc(O.depthFunc),l.setTest(O.depthTest),l.setMask(O.depthWrite),a.setMask(O.colorWrite);let Be=O.stencilWrite;c.setTest(Be),Be&&(c.setMask(O.stencilWriteMask),c.setFunc(O.stencilFunc,O.stencilRef,O.stencilFuncMask),c.setOp(O.stencilFail,O.stencilZFail,O.stencilZPass)),V(O.polygonOffset,O.polygonOffsetFactor,O.polygonOffsetUnits),O.alphaToCoverage===!0?Ge(n.SAMPLE_ALPHA_TO_COVERAGE):Ie(n.SAMPLE_ALPHA_TO_COVERAGE)}function Te(O){N!==O&&(O?n.frontFace(n.CW):n.frontFace(n.CCW),N=O)}function R(O){O!==e0?(Ge(n.CULL_FACE),O!==G&&(O===Pu?n.cullFace(n.BACK):O===t0?n.cullFace(n.FRONT):n.cullFace(n.FRONT_AND_BACK))):Ie(n.CULL_FACE),G=O}function S(O){O!==D&&(ee&&n.lineWidth(O),D=O)}function V(O,me,ge){O?(Ge(n.POLYGON_OFFSET_FILL),(k!==me||X!==ge)&&(n.polygonOffset(me,ge),k=me,X=ge)):Ie(n.POLYGON_OFFSET_FILL)}function ue(O){O?Ge(n.SCISSOR_TEST):Ie(n.SCISSOR_TEST)}function se(O){O===void 0&&(O=n.TEXTURE0+te-1),he!==O&&(n.activeTexture(O),he=O)}function ie(O,me,ge){ge===void 0&&(he===null?ge=n.TEXTURE0+te-1:ge=he);let Be=Ee[ge];Be===void 0&&(Be={type:void 0,texture:void 0},Ee[ge]=Be),(Be.type!==O||Be.texture!==me)&&(he!==ge&&(n.activeTexture(ge),he=ge),n.bindTexture(O,me||ke[O]),Be.type=O,Be.texture=me)}function Pe(){let O=Ee[he];O!==void 0&&O.type!==void 0&&(n.bindTexture(O.type,null),O.type=void 0,O.texture=void 0)}function be(){try{n.compressedTexImage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function Ae(){try{n.compressedTexImage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function ze(){try{n.texSubImage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function Ye(){try{n.texSubImage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function re(){try{n.compressedTexSubImage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function ot(){try{n.compressedTexSubImage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function L(){try{n.texStorage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function oe(){try{n.texStorage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function ve(){try{n.texImage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function de(){try{n.texImage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function Ne(O){Se.equals(O)===!1&&(n.scissor(O.x,O.y,O.z,O.w),Se.copy(O))}function at(O){De.equals(O)===!1&&(n.viewport(O.x,O.y,O.z,O.w),De.copy(O))}function ut(O,me){let ge=f.get(me);ge===void 0&&(ge=new WeakMap,f.set(me,ge));let Be=ge.get(O);Be===void 0&&(Be=n.getUniformBlockIndex(me,O.name),ge.set(O,Be))}function it(O,me){let Be=f.get(me).get(O);h.get(me)!==Be&&(n.uniformBlockBinding(me,Be,O.__bindingPointIndex),h.set(me,Be))}function _e(){n.disable(n.BLEND),n.disable(n.CULL_FACE),n.disable(n.DEPTH_TEST),n.disable(n.POLYGON_OFFSET_FILL),n.disable(n.SCISSOR_TEST),n.disable(n.STENCIL_TEST),n.disable(n.SAMPLE_ALPHA_TO_COVERAGE),n.blendEquation(n.FUNC_ADD),n.blendFunc(n.ONE,n.ZERO),n.blendFuncSeparate(n.ONE,n.ZERO,n.ONE,n.ZERO),n.blendColor(0,0,0,0),n.colorMask(!0,!0,!0,!0),n.clearColor(0,0,0,0),n.depthMask(!0),n.depthFunc(n.LESS),n.clearDepth(1),n.stencilMask(4294967295),n.stencilFunc(n.ALWAYS,0,4294967295),n.stencilOp(n.KEEP,n.KEEP,n.KEEP),n.clearStencil(0),n.cullFace(n.BACK),n.frontFace(n.CCW),n.polygonOffset(0,0),n.activeTexture(n.TEXTURE0),n.bindFramebuffer(n.FRAMEBUFFER,null),i===!0&&(n.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),n.bindFramebuffer(n.READ_FRAMEBUFFER,null)),n.useProgram(null),n.lineWidth(1),n.scissor(0,0,n.canvas.width,n.canvas.height),n.viewport(0,0,n.canvas.width,n.canvas.height),u={},he=null,Ee={},d={},g=new WeakMap,y=[],m=null,p=!1,b=null,_=null,M=null,C=null,w=null,T=null,z=null,E=new ye(0,0,0),v=0,I=!1,N=null,G=null,D=null,k=null,X=null,Se.set(0,0,n.canvas.width,n.canvas.height),De.set(0,0,n.canvas.width,n.canvas.height),a.reset(),l.reset(),c.reset()}return{buffers:{color:a,depth:l,stencil:c},enable:Ge,disable:Ie,bindFramebuffer:We,drawBuffers:U,useProgram:pe,setBlending:Q,setMaterial:Ue,setFlipSided:Te,setCullFace:R,setLineWidth:S,setPolygonOffset:V,setScissorTest:ue,activeTexture:se,bindTexture:ie,unbindTexture:Pe,compressedTexImage2D:be,compressedTexImage3D:Ae,texImage2D:ve,texImage3D:de,updateUBOMapping:ut,uniformBlockBinding:it,texStorage2D:L,texStorage3D:oe,texSubImage2D:ze,texSubImage3D:Ye,compressedTexSubImage2D:re,compressedTexSubImage3D:ot,scissor:Ne,viewport:at,reset:_e}}function Yv(n,e,t,i,s,r,o){let a=s.isWebGL2,l=e.has("WEBGL_multisampled_render_to_texture")?e.get("WEBGL_multisampled_render_to_texture"):null,c=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),h=new WeakMap,f,u=new WeakMap,d=!1;try{d=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function g(R,S){return d?new OffscreenCanvas(R,S):La("canvas")}function y(R,S,V,ue){let se=1;if((R.width>ue||R.height>ue)&&(se=ue/Math.max(R.width,R.height)),se<1||S===!0)if(typeof HTMLImageElement<"u"&&R instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&R instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&R instanceof ImageBitmap){let ie=S?Ia:Math.floor,Pe=ie(se*R.width),be=ie(se*R.height);f===void 0&&(f=g(Pe,be));let Ae=V?g(Pe,be):f;return Ae.width=Pe,Ae.height=be,Ae.getContext("2d").drawImage(R,0,0,Pe,be),console.warn("THREE.WebGLRenderer: Texture has been resized from ("+R.width+"x"+R.height+") to ("+Pe+"x"+be+")."),Ae}else return"data"in R&&console.warn("THREE.WebGLRenderer: Image in DataTexture is too big ("+R.width+"x"+R.height+")."),R;return R}function m(R){return Hc(R.width)&&Hc(R.height)}function p(R){return a?!1:R.wrapS!==ti||R.wrapT!==ti||R.minFilter!==vn&&R.minFilter!==kn}function b(R,S){return R.generateMipmaps&&S&&R.minFilter!==vn&&R.minFilter!==kn}function _(R){n.generateMipmap(R)}function M(R,S,V,ue,se=!1){if(a===!1)return S;if(R!==null){if(n[R]!==void 0)return n[R];console.warn("THREE.WebGLRenderer: Attempt to use non-existing WebGL internal format '"+R+"'")}let ie=S;if(S===n.RED&&(V===n.FLOAT&&(ie=n.R32F),V===n.HALF_FLOAT&&(ie=n.R16F),V===n.UNSIGNED_BYTE&&(ie=n.R8)),S===n.RED_INTEGER&&(V===n.UNSIGNED_BYTE&&(ie=n.R8UI),V===n.UNSIGNED_SHORT&&(ie=n.R16UI),V===n.UNSIGNED_INT&&(ie=n.R32UI),V===n.BYTE&&(ie=n.R8I),V===n.SHORT&&(ie=n.R16I),V===n.INT&&(ie=n.R32I)),S===n.RG&&(V===n.FLOAT&&(ie=n.RG32F),V===n.HALF_FLOAT&&(ie=n.RG16F),V===n.UNSIGNED_BYTE&&(ie=n.RG8)),S===n.RGBA){let Pe=se?Aa:gt.getTransfer(ue);V===n.FLOAT&&(ie=n.RGBA32F),V===n.HALF_FLOAT&&(ie=n.RGBA16F),V===n.UNSIGNED_BYTE&&(ie=Pe===Et?n.SRGB8_ALPHA8:n.RGBA8),V===n.UNSIGNED_SHORT_4_4_4_4&&(ie=n.RGBA4),V===n.UNSIGNED_SHORT_5_5_5_1&&(ie=n.RGB5_A1)}return(ie===n.R16F||ie===n.R32F||ie===n.RG16F||ie===n.RG32F||ie===n.RGBA16F||ie===n.RGBA32F)&&e.get("EXT_color_buffer_float"),ie}function C(R,S,V){return b(R,V)===!0||R.isFramebufferTexture&&R.minFilter!==vn&&R.minFilter!==kn?Math.log2(Math.max(S.width,S.height))+1:R.mipmaps!==void 0&&R.mipmaps.length>0?R.mipmaps.length:R.isCompressedTexture&&Array.isArray(R.image)?S.mipmaps.length:1}function w(R){return R===vn||R===Nu||R===jl?n.NEAREST:n.LINEAR}function T(R){let S=R.target;S.removeEventListener("dispose",T),E(S),S.isVideoTexture&&h.delete(S)}function z(R){let S=R.target;S.removeEventListener("dispose",z),I(S)}function E(R){let S=i.get(R);if(S.__webglInit===void 0)return;let V=R.source,ue=u.get(V);if(ue){let se=ue[S.__cacheKey];se.usedTimes--,se.usedTimes===0&&v(R),Object.keys(ue).length===0&&u.delete(V)}i.remove(R)}function v(R){let S=i.get(R);n.deleteTexture(S.__webglTexture);let V=R.source,ue=u.get(V);delete ue[S.__cacheKey],o.memory.textures--}function I(R){let S=R.texture,V=i.get(R),ue=i.get(S);if(ue.__webglTexture!==void 0&&(n.deleteTexture(ue.__webglTexture),o.memory.textures--),R.depthTexture&&R.depthTexture.dispose(),R.isWebGLCubeRenderTarget)for(let se=0;se<6;se++){if(Array.isArray(V.__webglFramebuffer[se]))for(let ie=0;ie<V.__webglFramebuffer[se].length;ie++)n.deleteFramebuffer(V.__webglFramebuffer[se][ie]);else n.deleteFramebuffer(V.__webglFramebuffer[se]);V.__webglDepthbuffer&&n.deleteRenderbuffer(V.__webglDepthbuffer[se])}else{if(Array.isArray(V.__webglFramebuffer))for(let se=0;se<V.__webglFramebuffer.length;se++)n.deleteFramebuffer(V.__webglFramebuffer[se]);else n.deleteFramebuffer(V.__webglFramebuffer);if(V.__webglDepthbuffer&&n.deleteRenderbuffer(V.__webglDepthbuffer),V.__webglMultisampledFramebuffer&&n.deleteFramebuffer(V.__webglMultisampledFramebuffer),V.__webglColorRenderbuffer)for(let se=0;se<V.__webglColorRenderbuffer.length;se++)V.__webglColorRenderbuffer[se]&&n.deleteRenderbuffer(V.__webglColorRenderbuffer[se]);V.__webglDepthRenderbuffer&&n.deleteRenderbuffer(V.__webglDepthRenderbuffer)}if(R.isWebGLMultipleRenderTargets)for(let se=0,ie=S.length;se<ie;se++){let Pe=i.get(S[se]);Pe.__webglTexture&&(n.deleteTexture(Pe.__webglTexture),o.memory.textures--),i.remove(S[se])}i.remove(S),i.remove(R)}let N=0;function G(){N=0}function D(){let R=N;return R>=s.maxTextures&&console.warn("THREE.WebGLTextures: Trying to use "+R+" texture units while this GPU supports only "+s.maxTextures),N+=1,R}function k(R){let S=[];return S.push(R.wrapS),S.push(R.wrapT),S.push(R.wrapR||0),S.push(R.magFilter),S.push(R.minFilter),S.push(R.anisotropy),S.push(R.internalFormat),S.push(R.format),S.push(R.type),S.push(R.generateMipmaps),S.push(R.premultiplyAlpha),S.push(R.flipY),S.push(R.unpackAlignment),S.push(R.colorSpace),S.join()}function X(R,S){let V=i.get(R);if(R.isVideoTexture&&Ue(R),R.isRenderTargetTexture===!1&&R.version>0&&V.__version!==R.version){let ue=R.image;if(ue===null)console.warn("THREE.WebGLRenderer: Texture marked for update but no image data found.");else if(ue.complete===!1)console.warn("THREE.WebGLRenderer: Texture marked for update but image is incomplete");else{Se(V,R,S);return}}t.bindTexture(n.TEXTURE_2D,V.__webglTexture,n.TEXTURE0+S)}function te(R,S){let V=i.get(R);if(R.version>0&&V.__version!==R.version){Se(V,R,S);return}t.bindTexture(n.TEXTURE_2D_ARRAY,V.__webglTexture,n.TEXTURE0+S)}function ee(R,S){let V=i.get(R);if(R.version>0&&V.__version!==R.version){Se(V,R,S);return}t.bindTexture(n.TEXTURE_3D,V.__webglTexture,n.TEXTURE0+S)}function $(R,S){let V=i.get(R);if(R.version>0&&V.__version!==R.version){De(V,R,S);return}t.bindTexture(n.TEXTURE_CUBE_MAP,V.__webglTexture,n.TEXTURE0+S)}let ae={[so]:n.REPEAT,[ti]:n.CLAMP_TO_EDGE,[zc]:n.MIRRORED_REPEAT},he={[vn]:n.NEAREST,[Nu]:n.NEAREST_MIPMAP_NEAREST,[jl]:n.NEAREST_MIPMAP_LINEAR,[kn]:n.LINEAR,[R0]:n.LINEAR_MIPMAP_NEAREST,[ro]:n.LINEAR_MIPMAP_LINEAR},Ee={[k0]:n.NEVER,[q0]:n.ALWAYS,[H0]:n.LESS,[Ed]:n.LEQUAL,[V0]:n.EQUAL,[X0]:n.GEQUAL,[G0]:n.GREATER,[W0]:n.NOTEQUAL};function J(R,S,V){if(V?(n.texParameteri(R,n.TEXTURE_WRAP_S,ae[S.wrapS]),n.texParameteri(R,n.TEXTURE_WRAP_T,ae[S.wrapT]),(R===n.TEXTURE_3D||R===n.TEXTURE_2D_ARRAY)&&n.texParameteri(R,n.TEXTURE_WRAP_R,ae[S.wrapR]),n.texParameteri(R,n.TEXTURE_MAG_FILTER,he[S.magFilter]),n.texParameteri(R,n.TEXTURE_MIN_FILTER,he[S.minFilter])):(n.texParameteri(R,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(R,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE),(R===n.TEXTURE_3D||R===n.TEXTURE_2D_ARRAY)&&n.texParameteri(R,n.TEXTURE_WRAP_R,n.CLAMP_TO_EDGE),(S.wrapS!==ti||S.wrapT!==ti)&&console.warn("THREE.WebGLRenderer: Texture is not power of two. Texture.wrapS and Texture.wrapT should be set to THREE.ClampToEdgeWrapping."),n.texParameteri(R,n.TEXTURE_MAG_FILTER,w(S.magFilter)),n.texParameteri(R,n.TEXTURE_MIN_FILTER,w(S.minFilter)),S.minFilter!==vn&&S.minFilter!==kn&&console.warn("THREE.WebGLRenderer: Texture is not power of two. Texture.minFilter should be set to THREE.NearestFilter or THREE.LinearFilter.")),S.compareFunction&&(n.texParameteri(R,n.TEXTURE_COMPARE_MODE,n.COMPARE_REF_TO_TEXTURE),n.texParameteri(R,n.TEXTURE_COMPARE_FUNC,Ee[S.compareFunction])),e.has("EXT_texture_filter_anisotropic")===!0){let ue=e.get("EXT_texture_filter_anisotropic");if(S.magFilter===vn||S.minFilter!==jl&&S.minFilter!==ro||S.type===qi&&e.has("OES_texture_float_linear")===!1||a===!1&&S.type===Dn&&e.has("OES_texture_half_float_linear")===!1)return;(S.anisotropy>1||i.get(S).__currentAnisotropy)&&(n.texParameterf(R,ue.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(S.anisotropy,s.getMaxAnisotropy())),i.get(S).__currentAnisotropy=S.anisotropy)}}function le(R,S){let V=!1;R.__webglInit===void 0&&(R.__webglInit=!0,S.addEventListener("dispose",T));let ue=S.source,se=u.get(ue);se===void 0&&(se={},u.set(ue,se));let ie=k(S);if(ie!==R.__cacheKey){se[ie]===void 0&&(se[ie]={texture:n.createTexture(),usedTimes:0},o.memory.textures++,V=!0),se[ie].usedTimes++;let Pe=se[R.__cacheKey];Pe!==void 0&&(se[R.__cacheKey].usedTimes--,Pe.usedTimes===0&&v(S)),R.__cacheKey=ie,R.__webglTexture=se[ie].texture}return V}function Se(R,S,V){let ue=n.TEXTURE_2D;(S.isDataArrayTexture||S.isCompressedArrayTexture)&&(ue=n.TEXTURE_2D_ARRAY),S.isData3DTexture&&(ue=n.TEXTURE_3D);let se=le(R,S),ie=S.source;t.bindTexture(ue,R.__webglTexture,n.TEXTURE0+V);let Pe=i.get(ie);if(ie.version!==Pe.__version||se===!0){t.activeTexture(n.TEXTURE0+V);let be=gt.getPrimaries(gt.workingColorSpace),Ae=S.colorSpace===bn?null:gt.getPrimaries(S.colorSpace),ze=S.colorSpace===bn||be===Ae?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,S.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,S.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,S.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,ze);let Ye=p(S)&&m(S.image)===!1,re=y(S.image,Ye,!1,s.maxTextureSize);re=Te(S,re);let ot=m(re)||a,L=r.convert(S.format,S.colorSpace),oe=r.convert(S.type),ve=M(S.internalFormat,L,oe,S.colorSpace,S.isVideoTexture);J(ue,S,ot);let de,Ne=S.mipmaps,at=a&&S.isVideoTexture!==!0&&ve!==xd,ut=Pe.__version===void 0||se===!0,it=C(S,re,ot);if(S.isDepthTexture)ve=n.DEPTH_COMPONENT,a?S.type===qi?ve=n.DEPTH_COMPONENT32F:S.type===Xi?ve=n.DEPTH_COMPONENT24:S.type===vs?ve=n.DEPTH24_STENCIL8:ve=n.DEPTH_COMPONENT16:S.type===qi&&console.error("WebGLRenderer: Floating point depth texture requires WebGL2."),S.format===xs&&ve===n.DEPTH_COMPONENT&&S.type!==Ph&&S.type!==Xi&&(console.warn("THREE.WebGLRenderer: Use UnsignedShortType or UnsignedIntType for DepthFormat DepthTexture."),S.type=Xi,oe=r.convert(S.type)),S.format===dr&&ve===n.DEPTH_COMPONENT&&(ve=n.DEPTH_STENCIL,S.type!==vs&&(console.warn("THREE.WebGLRenderer: Use UnsignedInt248Type for DepthStencilFormat DepthTexture."),S.type=vs,oe=r.convert(S.type))),ut&&(at?t.texStorage2D(n.TEXTURE_2D,1,ve,re.width,re.height):t.texImage2D(n.TEXTURE_2D,0,ve,re.width,re.height,0,L,oe,null));else if(S.isDataTexture)if(Ne.length>0&&ot){at&&ut&&t.texStorage2D(n.TEXTURE_2D,it,ve,Ne[0].width,Ne[0].height);for(let _e=0,O=Ne.length;_e<O;_e++)de=Ne[_e],at?t.texSubImage2D(n.TEXTURE_2D,_e,0,0,de.width,de.height,L,oe,de.data):t.texImage2D(n.TEXTURE_2D,_e,ve,de.width,de.height,0,L,oe,de.data);S.generateMipmaps=!1}else at?(ut&&t.texStorage2D(n.TEXTURE_2D,it,ve,re.width,re.height),t.texSubImage2D(n.TEXTURE_2D,0,0,0,re.width,re.height,L,oe,re.data)):t.texImage2D(n.TEXTURE_2D,0,ve,re.width,re.height,0,L,oe,re.data);else if(S.isCompressedTexture)if(S.isCompressedArrayTexture){at&&ut&&t.texStorage3D(n.TEXTURE_2D_ARRAY,it,ve,Ne[0].width,Ne[0].height,re.depth);for(let _e=0,O=Ne.length;_e<O;_e++)de=Ne[_e],S.format!==ni?L!==null?at?t.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,_e,0,0,0,de.width,de.height,re.depth,L,de.data,0,0):t.compressedTexImage3D(n.TEXTURE_2D_ARRAY,_e,ve,de.width,de.height,re.depth,0,de.data,0,0):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):at?t.texSubImage3D(n.TEXTURE_2D_ARRAY,_e,0,0,0,de.width,de.height,re.depth,L,oe,de.data):t.texImage3D(n.TEXTURE_2D_ARRAY,_e,ve,de.width,de.height,re.depth,0,L,oe,de.data)}else{at&&ut&&t.texStorage2D(n.TEXTURE_2D,it,ve,Ne[0].width,Ne[0].height);for(let _e=0,O=Ne.length;_e<O;_e++)de=Ne[_e],S.format!==ni?L!==null?at?t.compressedTexSubImage2D(n.TEXTURE_2D,_e,0,0,de.width,de.height,L,de.data):t.compressedTexImage2D(n.TEXTURE_2D,_e,ve,de.width,de.height,0,de.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):at?t.texSubImage2D(n.TEXTURE_2D,_e,0,0,de.width,de.height,L,oe,de.data):t.texImage2D(n.TEXTURE_2D,_e,ve,de.width,de.height,0,L,oe,de.data)}else if(S.isDataArrayTexture)at?(ut&&t.texStorage3D(n.TEXTURE_2D_ARRAY,it,ve,re.width,re.height,re.depth),t.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,0,re.width,re.height,re.depth,L,oe,re.data)):t.texImage3D(n.TEXTURE_2D_ARRAY,0,ve,re.width,re.height,re.depth,0,L,oe,re.data);else if(S.isData3DTexture)at?(ut&&t.texStorage3D(n.TEXTURE_3D,it,ve,re.width,re.height,re.depth),t.texSubImage3D(n.TEXTURE_3D,0,0,0,0,re.width,re.height,re.depth,L,oe,re.data)):t.texImage3D(n.TEXTURE_3D,0,ve,re.width,re.height,re.depth,0,L,oe,re.data);else if(S.isFramebufferTexture){if(ut)if(at)t.texStorage2D(n.TEXTURE_2D,it,ve,re.width,re.height);else{let _e=re.width,O=re.height;for(let me=0;me<it;me++)t.texImage2D(n.TEXTURE_2D,me,ve,_e,O,0,L,oe,null),_e>>=1,O>>=1}}else if(Ne.length>0&&ot){at&&ut&&t.texStorage2D(n.TEXTURE_2D,it,ve,Ne[0].width,Ne[0].height);for(let _e=0,O=Ne.length;_e<O;_e++)de=Ne[_e],at?t.texSubImage2D(n.TEXTURE_2D,_e,0,0,L,oe,de):t.texImage2D(n.TEXTURE_2D,_e,ve,L,oe,de);S.generateMipmaps=!1}else at?(ut&&t.texStorage2D(n.TEXTURE_2D,it,ve,re.width,re.height),t.texSubImage2D(n.TEXTURE_2D,0,0,0,L,oe,re)):t.texImage2D(n.TEXTURE_2D,0,ve,L,oe,re);b(S,ot)&&_(ue),Pe.__version=ie.version,S.onUpdate&&S.onUpdate(S)}R.__version=S.version}function De(R,S,V){if(S.image.length!==6)return;let ue=le(R,S),se=S.source;t.bindTexture(n.TEXTURE_CUBE_MAP,R.__webglTexture,n.TEXTURE0+V);let ie=i.get(se);if(se.version!==ie.__version||ue===!0){t.activeTexture(n.TEXTURE0+V);let Pe=gt.getPrimaries(gt.workingColorSpace),be=S.colorSpace===bn?null:gt.getPrimaries(S.colorSpace),Ae=S.colorSpace===bn||Pe===be?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,S.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,S.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,S.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,Ae);let ze=S.isCompressedTexture||S.image[0].isCompressedTexture,Ye=S.image[0]&&S.image[0].isDataTexture,re=[];for(let _e=0;_e<6;_e++)!ze&&!Ye?re[_e]=y(S.image[_e],!1,!0,s.maxCubemapSize):re[_e]=Ye?S.image[_e].image:S.image[_e],re[_e]=Te(S,re[_e]);let ot=re[0],L=m(ot)||a,oe=r.convert(S.format,S.colorSpace),ve=r.convert(S.type),de=M(S.internalFormat,oe,ve,S.colorSpace),Ne=a&&S.isVideoTexture!==!0,at=ie.__version===void 0||ue===!0,ut=C(S,ot,L);J(n.TEXTURE_CUBE_MAP,S,L);let it;if(ze){Ne&&at&&t.texStorage2D(n.TEXTURE_CUBE_MAP,ut,de,ot.width,ot.height);for(let _e=0;_e<6;_e++){it=re[_e].mipmaps;for(let O=0;O<it.length;O++){let me=it[O];S.format!==ni?oe!==null?Ne?t.compressedTexSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,O,0,0,me.width,me.height,oe,me.data):t.compressedTexImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,O,de,me.width,me.height,0,me.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,O,0,0,me.width,me.height,oe,ve,me.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,O,de,me.width,me.height,0,oe,ve,me.data)}}}else{it=S.mipmaps,Ne&&at&&(it.length>0&&ut++,t.texStorage2D(n.TEXTURE_CUBE_MAP,ut,de,re[0].width,re[0].height));for(let _e=0;_e<6;_e++)if(Ye){Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,0,0,0,re[_e].width,re[_e].height,oe,ve,re[_e].data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,0,de,re[_e].width,re[_e].height,0,oe,ve,re[_e].data);for(let O=0;O<it.length;O++){let ge=it[O].image[_e].image;Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,O+1,0,0,ge.width,ge.height,oe,ve,ge.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,O+1,de,ge.width,ge.height,0,oe,ve,ge.data)}}else{Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,0,0,0,oe,ve,re[_e]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,0,de,oe,ve,re[_e]);for(let O=0;O<it.length;O++){let me=it[O];Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,O+1,0,0,oe,ve,me.image[_e]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,O+1,de,oe,ve,me.image[_e])}}}b(S,L)&&_(n.TEXTURE_CUBE_MAP),ie.__version=se.version,S.onUpdate&&S.onUpdate(S)}R.__version=S.version}function Ce(R,S,V,ue,se,ie){let Pe=r.convert(V.format,V.colorSpace),be=r.convert(V.type),Ae=M(V.internalFormat,Pe,be,V.colorSpace);if(!i.get(S).__hasExternalTextures){let Ye=Math.max(1,S.width>>ie),re=Math.max(1,S.height>>ie);se===n.TEXTURE_3D||se===n.TEXTURE_2D_ARRAY?t.texImage3D(se,ie,Ae,Ye,re,S.depth,0,Pe,be,null):t.texImage2D(se,ie,Ae,Ye,re,0,Pe,be,null)}t.bindFramebuffer(n.FRAMEBUFFER,R),Q(S)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,ue,se,i.get(V).__webglTexture,0,fe(S)):(se===n.TEXTURE_2D||se>=n.TEXTURE_CUBE_MAP_POSITIVE_X&&se<=n.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&n.framebufferTexture2D(n.FRAMEBUFFER,ue,se,i.get(V).__webglTexture,ie),t.bindFramebuffer(n.FRAMEBUFFER,null)}function ke(R,S,V){if(n.bindRenderbuffer(n.RENDERBUFFER,R),S.depthBuffer&&!S.stencilBuffer){let ue=a===!0?n.DEPTH_COMPONENT24:n.DEPTH_COMPONENT16;if(V||Q(S)){let se=S.depthTexture;se&&se.isDepthTexture&&(se.type===qi?ue=n.DEPTH_COMPONENT32F:se.type===Xi&&(ue=n.DEPTH_COMPONENT24));let ie=fe(S);Q(S)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,ie,ue,S.width,S.height):n.renderbufferStorageMultisample(n.RENDERBUFFER,ie,ue,S.width,S.height)}else n.renderbufferStorage(n.RENDERBUFFER,ue,S.width,S.height);n.framebufferRenderbuffer(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.RENDERBUFFER,R)}else if(S.depthBuffer&&S.stencilBuffer){let ue=fe(S);V&&Q(S)===!1?n.renderbufferStorageMultisample(n.RENDERBUFFER,ue,n.DEPTH24_STENCIL8,S.width,S.height):Q(S)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,ue,n.DEPTH24_STENCIL8,S.width,S.height):n.renderbufferStorage(n.RENDERBUFFER,n.DEPTH_STENCIL,S.width,S.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.RENDERBUFFER,R)}else{let ue=S.isWebGLMultipleRenderTargets===!0?S.texture:[S.texture];for(let se=0;se<ue.length;se++){let ie=ue[se],Pe=r.convert(ie.format,ie.colorSpace),be=r.convert(ie.type),Ae=M(ie.internalFormat,Pe,be,ie.colorSpace),ze=fe(S);V&&Q(S)===!1?n.renderbufferStorageMultisample(n.RENDERBUFFER,ze,Ae,S.width,S.height):Q(S)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,ze,Ae,S.width,S.height):n.renderbufferStorage(n.RENDERBUFFER,Ae,S.width,S.height)}}n.bindRenderbuffer(n.RENDERBUFFER,null)}function Ge(R,S){if(S&&S.isWebGLCubeRenderTarget)throw new Error("Depth Texture with cube render targets is not supported");if(t.bindFramebuffer(n.FRAMEBUFFER,R),!(S.depthTexture&&S.depthTexture.isDepthTexture))throw new Error("renderTarget.depthTexture must be an instance of THREE.DepthTexture");(!i.get(S.depthTexture).__webglTexture||S.depthTexture.image.width!==S.width||S.depthTexture.image.height!==S.height)&&(S.depthTexture.image.width=S.width,S.depthTexture.image.height=S.height,S.depthTexture.needsUpdate=!0),X(S.depthTexture,0);let ue=i.get(S.depthTexture).__webglTexture,se=fe(S);if(S.depthTexture.format===xs)Q(S)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,ue,0,se):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,ue,0);else if(S.depthTexture.format===dr)Q(S)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,ue,0,se):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,ue,0);else throw new Error("Unknown depthTexture format")}function Ie(R){let S=i.get(R),V=R.isWebGLCubeRenderTarget===!0;if(R.depthTexture&&!S.__autoAllocateDepthBuffer){if(V)throw new Error("target.depthTexture not supported in Cube render targets");Ge(S.__webglFramebuffer,R)}else if(V){S.__webglDepthbuffer=[];for(let ue=0;ue<6;ue++)t.bindFramebuffer(n.FRAMEBUFFER,S.__webglFramebuffer[ue]),S.__webglDepthbuffer[ue]=n.createRenderbuffer(),ke(S.__webglDepthbuffer[ue],R,!1)}else t.bindFramebuffer(n.FRAMEBUFFER,S.__webglFramebuffer),S.__webglDepthbuffer=n.createRenderbuffer(),ke(S.__webglDepthbuffer,R,!1);t.bindFramebuffer(n.FRAMEBUFFER,null)}function We(R,S,V){let ue=i.get(R);S!==void 0&&Ce(ue.__webglFramebuffer,R,R.texture,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,0),V!==void 0&&Ie(R)}function U(R){let S=R.texture,V=i.get(R),ue=i.get(S);R.addEventListener("dispose",z),R.isWebGLMultipleRenderTargets!==!0&&(ue.__webglTexture===void 0&&(ue.__webglTexture=n.createTexture()),ue.__version=S.version,o.memory.textures++);let se=R.isWebGLCubeRenderTarget===!0,ie=R.isWebGLMultipleRenderTargets===!0,Pe=m(R)||a;if(se){V.__webglFramebuffer=[];for(let be=0;be<6;be++)if(a&&S.mipmaps&&S.mipmaps.length>0){V.__webglFramebuffer[be]=[];for(let Ae=0;Ae<S.mipmaps.length;Ae++)V.__webglFramebuffer[be][Ae]=n.createFramebuffer()}else V.__webglFramebuffer[be]=n.createFramebuffer()}else{if(a&&S.mipmaps&&S.mipmaps.length>0){V.__webglFramebuffer=[];for(let be=0;be<S.mipmaps.length;be++)V.__webglFramebuffer[be]=n.createFramebuffer()}else V.__webglFramebuffer=n.createFramebuffer();if(ie)if(s.drawBuffers){let be=R.texture;for(let Ae=0,ze=be.length;Ae<ze;Ae++){let Ye=i.get(be[Ae]);Ye.__webglTexture===void 0&&(Ye.__webglTexture=n.createTexture(),o.memory.textures++)}}else console.warn("THREE.WebGLRenderer: WebGLMultipleRenderTargets can only be used with WebGL2 or WEBGL_draw_buffers extension.");if(a&&R.samples>0&&Q(R)===!1){let be=ie?S:[S];V.__webglMultisampledFramebuffer=n.createFramebuffer(),V.__webglColorRenderbuffer=[],t.bindFramebuffer(n.FRAMEBUFFER,V.__webglMultisampledFramebuffer);for(let Ae=0;Ae<be.length;Ae++){let ze=be[Ae];V.__webglColorRenderbuffer[Ae]=n.createRenderbuffer(),n.bindRenderbuffer(n.RENDERBUFFER,V.__webglColorRenderbuffer[Ae]);let Ye=r.convert(ze.format,ze.colorSpace),re=r.convert(ze.type),ot=M(ze.internalFormat,Ye,re,ze.colorSpace,R.isXRRenderTarget===!0),L=fe(R);n.renderbufferStorageMultisample(n.RENDERBUFFER,L,ot,R.width,R.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+Ae,n.RENDERBUFFER,V.__webglColorRenderbuffer[Ae])}n.bindRenderbuffer(n.RENDERBUFFER,null),R.depthBuffer&&(V.__webglDepthRenderbuffer=n.createRenderbuffer(),ke(V.__webglDepthRenderbuffer,R,!0)),t.bindFramebuffer(n.FRAMEBUFFER,null)}}if(se){t.bindTexture(n.TEXTURE_CUBE_MAP,ue.__webglTexture),J(n.TEXTURE_CUBE_MAP,S,Pe);for(let be=0;be<6;be++)if(a&&S.mipmaps&&S.mipmaps.length>0)for(let Ae=0;Ae<S.mipmaps.length;Ae++)Ce(V.__webglFramebuffer[be][Ae],R,S,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+be,Ae);else Ce(V.__webglFramebuffer[be],R,S,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+be,0);b(S,Pe)&&_(n.TEXTURE_CUBE_MAP),t.unbindTexture()}else if(ie){let be=R.texture;for(let Ae=0,ze=be.length;Ae<ze;Ae++){let Ye=be[Ae],re=i.get(Ye);t.bindTexture(n.TEXTURE_2D,re.__webglTexture),J(n.TEXTURE_2D,Ye,Pe),Ce(V.__webglFramebuffer,R,Ye,n.COLOR_ATTACHMENT0+Ae,n.TEXTURE_2D,0),b(Ye,Pe)&&_(n.TEXTURE_2D)}t.unbindTexture()}else{let be=n.TEXTURE_2D;if((R.isWebGL3DRenderTarget||R.isWebGLArrayRenderTarget)&&(a?be=R.isWebGL3DRenderTarget?n.TEXTURE_3D:n.TEXTURE_2D_ARRAY:console.error("THREE.WebGLTextures: THREE.Data3DTexture and THREE.DataArrayTexture only supported with WebGL2.")),t.bindTexture(be,ue.__webglTexture),J(be,S,Pe),a&&S.mipmaps&&S.mipmaps.length>0)for(let Ae=0;Ae<S.mipmaps.length;Ae++)Ce(V.__webglFramebuffer[Ae],R,S,n.COLOR_ATTACHMENT0,be,Ae);else Ce(V.__webglFramebuffer,R,S,n.COLOR_ATTACHMENT0,be,0);b(S,Pe)&&_(be),t.unbindTexture()}R.depthBuffer&&Ie(R)}function pe(R){let S=m(R)||a,V=R.isWebGLMultipleRenderTargets===!0?R.texture:[R.texture];for(let ue=0,se=V.length;ue<se;ue++){let ie=V[ue];if(b(ie,S)){let Pe=R.isWebGLCubeRenderTarget?n.TEXTURE_CUBE_MAP:n.TEXTURE_2D,be=i.get(ie).__webglTexture;t.bindTexture(Pe,be),_(Pe),t.unbindTexture()}}}function j(R){if(a&&R.samples>0&&Q(R)===!1){let S=R.isWebGLMultipleRenderTargets?R.texture:[R.texture],V=R.width,ue=R.height,se=n.COLOR_BUFFER_BIT,ie=[],Pe=R.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,be=i.get(R),Ae=R.isWebGLMultipleRenderTargets===!0;if(Ae)for(let ze=0;ze<S.length;ze++)t.bindFramebuffer(n.FRAMEBUFFER,be.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+ze,n.RENDERBUFFER,null),t.bindFramebuffer(n.FRAMEBUFFER,be.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+ze,n.TEXTURE_2D,null,0);t.bindFramebuffer(n.READ_FRAMEBUFFER,be.__webglMultisampledFramebuffer),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,be.__webglFramebuffer);for(let ze=0;ze<S.length;ze++){ie.push(n.COLOR_ATTACHMENT0+ze),R.depthBuffer&&ie.push(Pe);let Ye=be.__ignoreDepthValues!==void 0?be.__ignoreDepthValues:!1;if(Ye===!1&&(R.depthBuffer&&(se|=n.DEPTH_BUFFER_BIT),R.stencilBuffer&&(se|=n.STENCIL_BUFFER_BIT)),Ae&&n.framebufferRenderbuffer(n.READ_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.RENDERBUFFER,be.__webglColorRenderbuffer[ze]),Ye===!0&&(n.invalidateFramebuffer(n.READ_FRAMEBUFFER,[Pe]),n.invalidateFramebuffer(n.DRAW_FRAMEBUFFER,[Pe])),Ae){let re=i.get(S[ze]).__webglTexture;n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,re,0)}n.blitFramebuffer(0,0,V,ue,0,0,V,ue,se,n.NEAREST),c&&n.invalidateFramebuffer(n.READ_FRAMEBUFFER,ie)}if(t.bindFramebuffer(n.READ_FRAMEBUFFER,null),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),Ae)for(let ze=0;ze<S.length;ze++){t.bindFramebuffer(n.FRAMEBUFFER,be.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+ze,n.RENDERBUFFER,be.__webglColorRenderbuffer[ze]);let Ye=i.get(S[ze]).__webglTexture;t.bindFramebuffer(n.FRAMEBUFFER,be.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+ze,n.TEXTURE_2D,Ye,0)}t.bindFramebuffer(n.DRAW_FRAMEBUFFER,be.__webglMultisampledFramebuffer)}}function fe(R){return Math.min(s.maxSamples,R.samples)}function Q(R){let S=i.get(R);return a&&R.samples>0&&e.has("WEBGL_multisampled_render_to_texture")===!0&&S.__useRenderToTexture!==!1}function Ue(R){let S=o.render.frame;h.get(R)!==S&&(h.set(R,S),R.update())}function Te(R,S){let V=R.colorSpace,ue=R.format,se=R.type;return R.isCompressedTexture===!0||R.isVideoTexture===!0||R.format===kc||V!==Pi&&V!==bn&&(gt.getTransfer(V)===Et?a===!1?e.has("EXT_sRGB")===!0&&ue===ni?(R.format=kc,R.minFilter=kn,R.generateMipmaps=!1):S=Da.sRGBToLinear(S):(ue!==ni||se!==Ki)&&console.warn("THREE.WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):console.error("THREE.WebGLTextures: Unsupported texture color space:",V)),S}this.allocateTextureUnit=D,this.resetTextureUnits=G,this.setTexture2D=X,this.setTexture2DArray=te,this.setTexture3D=ee,this.setTextureCube=$,this.rebindTextures=We,this.setupRenderTarget=U,this.updateRenderTargetMipmap=pe,this.updateMultisampleRenderTarget=j,this.setupDepthRenderbuffer=Ie,this.setupFrameBufferTexture=Ce,this.useMultisampledRTT=Q}function Zv(n,e,t){let i=t.isWebGL2;function s(r,o=bn){let a,l=gt.getTransfer(o);if(r===Ki)return n.UNSIGNED_BYTE;if(r===md)return n.UNSIGNED_SHORT_4_4_4_4;if(r===gd)return n.UNSIGNED_SHORT_5_5_5_1;if(r===C0)return n.BYTE;if(r===P0)return n.SHORT;if(r===Ph)return n.UNSIGNED_SHORT;if(r===pd)return n.INT;if(r===Xi)return n.UNSIGNED_INT;if(r===qi)return n.FLOAT;if(r===Dn)return i?n.HALF_FLOAT:(a=e.get("OES_texture_half_float"),a!==null?a.HALF_FLOAT_OES:null);if(r===I0)return n.ALPHA;if(r===ni)return n.RGBA;if(r===L0)return n.LUMINANCE;if(r===D0)return n.LUMINANCE_ALPHA;if(r===xs)return n.DEPTH_COMPONENT;if(r===dr)return n.DEPTH_STENCIL;if(r===kc)return a=e.get("EXT_sRGB"),a!==null?a.SRGB_ALPHA_EXT:null;if(r===U0)return n.RED;if(r===yd)return n.RED_INTEGER;if(r===N0)return n.RG;if(r===_d)return n.RG_INTEGER;if(r===vd)return n.RGBA_INTEGER;if(r===Ql||r===ec||r===tc||r===nc)if(l===Et)if(a=e.get("WEBGL_compressed_texture_s3tc_srgb"),a!==null){if(r===Ql)return a.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(r===ec)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(r===tc)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(r===nc)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(a=e.get("WEBGL_compressed_texture_s3tc"),a!==null){if(r===Ql)return a.COMPRESSED_RGB_S3TC_DXT1_EXT;if(r===ec)return a.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(r===tc)return a.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(r===nc)return a.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(r===Ou||r===Fu||r===zu||r===Bu)if(a=e.get("WEBGL_compressed_texture_pvrtc"),a!==null){if(r===Ou)return a.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(r===Fu)return a.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(r===zu)return a.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(r===Bu)return a.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(r===xd)return a=e.get("WEBGL_compressed_texture_etc1"),a!==null?a.COMPRESSED_RGB_ETC1_WEBGL:null;if(r===ku||r===Hu)if(a=e.get("WEBGL_compressed_texture_etc"),a!==null){if(r===ku)return l===Et?a.COMPRESSED_SRGB8_ETC2:a.COMPRESSED_RGB8_ETC2;if(r===Hu)return l===Et?a.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:a.COMPRESSED_RGBA8_ETC2_EAC}else return null;if(r===Vu||r===Gu||r===Wu||r===Xu||r===qu||r===Yu||r===Zu||r===Ju||r===Ku||r===$u||r===ju||r===Qu||r===ef||r===tf)if(a=e.get("WEBGL_compressed_texture_astc"),a!==null){if(r===Vu)return l===Et?a.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:a.COMPRESSED_RGBA_ASTC_4x4_KHR;if(r===Gu)return l===Et?a.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:a.COMPRESSED_RGBA_ASTC_5x4_KHR;if(r===Wu)return l===Et?a.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:a.COMPRESSED_RGBA_ASTC_5x5_KHR;if(r===Xu)return l===Et?a.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:a.COMPRESSED_RGBA_ASTC_6x5_KHR;if(r===qu)return l===Et?a.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:a.COMPRESSED_RGBA_ASTC_6x6_KHR;if(r===Yu)return l===Et?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:a.COMPRESSED_RGBA_ASTC_8x5_KHR;if(r===Zu)return l===Et?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:a.COMPRESSED_RGBA_ASTC_8x6_KHR;if(r===Ju)return l===Et?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:a.COMPRESSED_RGBA_ASTC_8x8_KHR;if(r===Ku)return l===Et?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:a.COMPRESSED_RGBA_ASTC_10x5_KHR;if(r===$u)return l===Et?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:a.COMPRESSED_RGBA_ASTC_10x6_KHR;if(r===ju)return l===Et?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:a.COMPRESSED_RGBA_ASTC_10x8_KHR;if(r===Qu)return l===Et?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:a.COMPRESSED_RGBA_ASTC_10x10_KHR;if(r===ef)return l===Et?a.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:a.COMPRESSED_RGBA_ASTC_12x10_KHR;if(r===tf)return l===Et?a.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:a.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(r===ic||r===nf||r===sf)if(a=e.get("EXT_texture_compression_bptc"),a!==null){if(r===ic)return l===Et?a.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:a.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(r===nf)return a.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(r===sf)return a.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(r===O0||r===rf||r===of||r===af)if(a=e.get("EXT_texture_compression_rgtc"),a!==null){if(r===ic)return a.COMPRESSED_RED_RGTC1_EXT;if(r===rf)return a.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(r===of)return a.COMPRESSED_RED_GREEN_RGTC2_EXT;if(r===af)return a.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return r===vs?i?n.UNSIGNED_INT_24_8:(a=e.get("WEBGL_depth_texture"),a!==null?a.UNSIGNED_INT_24_8_WEBGL:null):n[r]!==void 0?n[r]:null}return{convert:s}}var eh=class extends hn{constructor(e=[]){super(),this.isArrayCamera=!0,this.cameras=e}},Yi=class extends en{constructor(){super(),this.isGroup=!0,this.type="Group"}},Jv={type:"move"},to=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new Yi,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new Yi,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new x,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new x),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new Yi,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new x,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new x),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){let t=this._hand;if(t)for(let i of e.hand.values())this._getHandJoint(t,i)}return this.dispatchEvent({type:"connected",data:e}),this}disconnect(e){return this.dispatchEvent({type:"disconnected",data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,i){let s=null,r=null,o=null,a=this._targetRay,l=this._grip,c=this._hand;if(e&&t.session.visibilityState!=="visible-blurred"){if(c&&e.hand){o=!0;for(let y of e.hand.values()){let m=t.getJointPose(y,i),p=this._getHandJoint(c,y);m!==null&&(p.matrix.fromArray(m.transform.matrix),p.matrix.decompose(p.position,p.rotation,p.scale),p.matrixWorldNeedsUpdate=!0,p.jointRadius=m.radius),p.visible=m!==null}let h=c.joints["index-finger-tip"],f=c.joints["thumb-tip"],u=h.position.distanceTo(f.position),d=.02,g=.005;c.inputState.pinching&&u>d+g?(c.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:e.handedness,target:this})):!c.inputState.pinching&&u<=d-g&&(c.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:e.handedness,target:this}))}else l!==null&&e.gripSpace&&(r=t.getPose(e.gripSpace,i),r!==null&&(l.matrix.fromArray(r.transform.matrix),l.matrix.decompose(l.position,l.rotation,l.scale),l.matrixWorldNeedsUpdate=!0,r.linearVelocity?(l.hasLinearVelocity=!0,l.linearVelocity.copy(r.linearVelocity)):l.hasLinearVelocity=!1,r.angularVelocity?(l.hasAngularVelocity=!0,l.angularVelocity.copy(r.angularVelocity)):l.hasAngularVelocity=!1));a!==null&&(s=t.getPose(e.targetRaySpace,i),s===null&&r!==null&&(s=r),s!==null&&(a.matrix.fromArray(s.transform.matrix),a.matrix.decompose(a.position,a.rotation,a.scale),a.matrixWorldNeedsUpdate=!0,s.linearVelocity?(a.hasLinearVelocity=!0,a.linearVelocity.copy(s.linearVelocity)):a.hasLinearVelocity=!1,s.angularVelocity?(a.hasAngularVelocity=!0,a.angularVelocity.copy(s.angularVelocity)):a.hasAngularVelocity=!1,this.dispatchEvent(Jv)))}return a!==null&&(a.visible=s!==null),l!==null&&(l.visible=r!==null),c!==null&&(c.visible=o!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){let i=new Yi;i.matrixAutoUpdate=!1,i.visible=!1,e.joints[t.jointName]=i,e.add(i)}return e.joints[t.jointName]}},th=class extends pi{constructor(e,t){super();let i=this,s=null,r=1,o=null,a="local-floor",l=1,c=null,h=null,f=null,u=null,d=null,g=null,y=t.getContextAttributes(),m=null,p=null,b=[],_=[],M=new K,C=null,w=new hn;w.layers.enable(1),w.viewport=new It;let T=new hn;T.layers.enable(2),T.viewport=new It;let z=[w,T],E=new eh;E.layers.enable(1),E.layers.enable(2);let v=null,I=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(J){let le=b[J];return le===void 0&&(le=new to,b[J]=le),le.getTargetRaySpace()},this.getControllerGrip=function(J){let le=b[J];return le===void 0&&(le=new to,b[J]=le),le.getGripSpace()},this.getHand=function(J){let le=b[J];return le===void 0&&(le=new to,b[J]=le),le.getHandSpace()};function N(J){let le=_.indexOf(J.inputSource);if(le===-1)return;let Se=b[le];Se!==void 0&&(Se.update(J.inputSource,J.frame,c||o),Se.dispatchEvent({type:J.type,data:J.inputSource}))}function G(){s.removeEventListener("select",N),s.removeEventListener("selectstart",N),s.removeEventListener("selectend",N),s.removeEventListener("squeeze",N),s.removeEventListener("squeezestart",N),s.removeEventListener("squeezeend",N),s.removeEventListener("end",G),s.removeEventListener("inputsourceschange",D);for(let J=0;J<b.length;J++){let le=_[J];le!==null&&(_[J]=null,b[J].disconnect(le))}v=null,I=null,e.setRenderTarget(m),d=null,u=null,f=null,s=null,p=null,Ee.stop(),i.isPresenting=!1,e.setPixelRatio(C),e.setSize(M.width,M.height,!1),i.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(J){r=J,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(J){a=J,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return c||o},this.setReferenceSpace=function(J){c=J},this.getBaseLayer=function(){return u!==null?u:d},this.getBinding=function(){return f},this.getFrame=function(){return g},this.getSession=function(){return s},this.setSession=async function(J){if(s=J,s!==null){if(m=e.getRenderTarget(),s.addEventListener("select",N),s.addEventListener("selectstart",N),s.addEventListener("selectend",N),s.addEventListener("squeeze",N),s.addEventListener("squeezestart",N),s.addEventListener("squeezeend",N),s.addEventListener("end",G),s.addEventListener("inputsourceschange",D),y.xrCompatible!==!0&&await t.makeXRCompatible(),C=e.getPixelRatio(),e.getSize(M),s.renderState.layers===void 0||e.capabilities.isWebGL2===!1){let le={antialias:s.renderState.layers===void 0?y.antialias:!0,alpha:!0,depth:y.depth,stencil:y.stencil,framebufferScaleFactor:r};d=new XRWebGLLayer(s,t,le),s.updateRenderState({baseLayer:d}),e.setPixelRatio(1),e.setSize(d.framebufferWidth,d.framebufferHeight,!1),p=new Qt(d.framebufferWidth,d.framebufferHeight,{format:ni,type:Ki,colorSpace:e.outputColorSpace,stencilBuffer:y.stencil})}else{let le=null,Se=null,De=null;y.depth&&(De=y.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,le=y.stencil?dr:xs,Se=y.stencil?vs:Xi);let Ce={colorFormat:t.RGBA8,depthFormat:De,scaleFactor:r};f=new XRWebGLBinding(s,t),u=f.createProjectionLayer(Ce),s.updateRenderState({layers:[u]}),e.setPixelRatio(1),e.setSize(u.textureWidth,u.textureHeight,!1),p=new Qt(u.textureWidth,u.textureHeight,{format:ni,type:Ki,depthTexture:new Ha(u.textureWidth,u.textureHeight,Se,void 0,void 0,void 0,void 0,void 0,void 0,le),stencilBuffer:y.stencil,colorSpace:e.outputColorSpace,samples:y.antialias?4:0});let ke=e.properties.get(p);ke.__ignoreDepthValues=u.ignoreDepthValues}p.isXRRenderTarget=!0,this.setFoveation(l),c=null,o=await s.requestReferenceSpace(a),Ee.setContext(s),Ee.start(),i.isPresenting=!0,i.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(s!==null)return s.environmentBlendMode};function D(J){for(let le=0;le<J.removed.length;le++){let Se=J.removed[le],De=_.indexOf(Se);De>=0&&(_[De]=null,b[De].disconnect(Se))}for(let le=0;le<J.added.length;le++){let Se=J.added[le],De=_.indexOf(Se);if(De===-1){for(let ke=0;ke<b.length;ke++)if(ke>=_.length){_.push(Se),De=ke;break}else if(_[ke]===null){_[ke]=Se,De=ke;break}if(De===-1)break}let Ce=b[De];Ce&&Ce.connect(Se)}}let k=new x,X=new x;function te(J,le,Se){k.setFromMatrixPosition(le.matrixWorld),X.setFromMatrixPosition(Se.matrixWorld);let De=k.distanceTo(X),Ce=le.projectionMatrix.elements,ke=Se.projectionMatrix.elements,Ge=Ce[14]/(Ce[10]-1),Ie=Ce[14]/(Ce[10]+1),We=(Ce[9]+1)/Ce[5],U=(Ce[9]-1)/Ce[5],pe=(Ce[8]-1)/Ce[0],j=(ke[8]+1)/ke[0],fe=Ge*pe,Q=Ge*j,Ue=De/(-pe+j),Te=Ue*-pe;le.matrixWorld.decompose(J.position,J.quaternion,J.scale),J.translateX(Te),J.translateZ(Ue),J.matrixWorld.compose(J.position,J.quaternion,J.scale),J.matrixWorldInverse.copy(J.matrixWorld).invert();let R=Ge+Ue,S=Ie+Ue,V=fe-Te,ue=Q+(De-Te),se=We*Ie/S*R,ie=U*Ie/S*R;J.projectionMatrix.makePerspective(V,ue,se,ie,R,S),J.projectionMatrixInverse.copy(J.projectionMatrix).invert()}function ee(J,le){le===null?J.matrixWorld.copy(J.matrix):J.matrixWorld.multiplyMatrices(le.matrixWorld,J.matrix),J.matrixWorldInverse.copy(J.matrixWorld).invert()}this.updateCamera=function(J){if(s===null)return;E.near=T.near=w.near=J.near,E.far=T.far=w.far=J.far,(v!==E.near||I!==E.far)&&(s.updateRenderState({depthNear:E.near,depthFar:E.far}),v=E.near,I=E.far);let le=J.parent,Se=E.cameras;ee(E,le);for(let De=0;De<Se.length;De++)ee(Se[De],le);Se.length===2?te(E,w,T):E.projectionMatrix.copy(w.projectionMatrix),$(J,E,le)};function $(J,le,Se){Se===null?J.matrix.copy(le.matrixWorld):(J.matrix.copy(Se.matrixWorld),J.matrix.invert(),J.matrix.multiply(le.matrixWorld)),J.matrix.decompose(J.position,J.quaternion,J.scale),J.updateMatrixWorld(!0),J.projectionMatrix.copy(le.projectionMatrix),J.projectionMatrixInverse.copy(le.projectionMatrixInverse),J.isPerspectiveCamera&&(J.fov=oo*2*Math.atan(1/J.projectionMatrix.elements[5]),J.zoom=1)}this.getCamera=function(){return E},this.getFoveation=function(){if(!(u===null&&d===null))return l},this.setFoveation=function(J){l=J,u!==null&&(u.fixedFoveation=J),d!==null&&d.fixedFoveation!==void 0&&(d.fixedFoveation=J)};let ae=null;function he(J,le){if(h=le.getViewerPose(c||o),g=le,h!==null){let Se=h.views;d!==null&&(e.setRenderTargetFramebuffer(p,d.framebuffer),e.setRenderTarget(p));let De=!1;Se.length!==E.cameras.length&&(E.cameras.length=0,De=!0);for(let Ce=0;Ce<Se.length;Ce++){let ke=Se[Ce],Ge=null;if(d!==null)Ge=d.getViewport(ke);else{let We=f.getViewSubImage(u,ke);Ge=We.viewport,Ce===0&&(e.setRenderTargetTextures(p,We.colorTexture,u.ignoreDepthValues?void 0:We.depthStencilTexture),e.setRenderTarget(p))}let Ie=z[Ce];Ie===void 0&&(Ie=new hn,Ie.layers.enable(Ce),Ie.viewport=new It,z[Ce]=Ie),Ie.matrix.fromArray(ke.transform.matrix),Ie.matrix.decompose(Ie.position,Ie.quaternion,Ie.scale),Ie.projectionMatrix.fromArray(ke.projectionMatrix),Ie.projectionMatrixInverse.copy(Ie.projectionMatrix).invert(),Ie.viewport.set(Ge.x,Ge.y,Ge.width,Ge.height),Ce===0&&(E.matrix.copy(Ie.matrix),E.matrix.decompose(E.position,E.quaternion,E.scale)),De===!0&&E.cameras.push(Ie)}}for(let Se=0;Se<b.length;Se++){let De=_[Se],Ce=b[Se];De!==null&&Ce!==void 0&&Ce.update(De,le,c||o)}ae&&ae(J,le),le.detectedPlanes&&i.dispatchEvent({type:"planesdetected",data:le}),g=null}let Ee=new Ad;Ee.setAnimationLoop(he),this.setAnimationLoop=function(J){ae=J},this.dispose=function(){}}};function Kv(n,e){function t(m,p){m.matrixAutoUpdate===!0&&m.updateMatrix(),p.value.copy(m.matrix)}function i(m,p){p.color.getRGB(m.fogColor.value,wd(n)),p.isFog?(m.fogNear.value=p.near,m.fogFar.value=p.far):p.isFogExp2&&(m.fogDensity.value=p.density)}function s(m,p,b,_,M){p.isMeshBasicMaterial||p.isMeshLambertMaterial?r(m,p):p.isMeshToonMaterial?(r(m,p),f(m,p)):p.isMeshPhongMaterial?(r(m,p),h(m,p)):p.isMeshStandardMaterial?(r(m,p),u(m,p),p.isMeshPhysicalMaterial&&d(m,p,M)):p.isMeshMatcapMaterial?(r(m,p),g(m,p)):p.isMeshDepthMaterial?r(m,p):p.isMeshDistanceMaterial?(r(m,p),y(m,p)):p.isMeshNormalMaterial?r(m,p):p.isLineBasicMaterial?(o(m,p),p.isLineDashedMaterial&&a(m,p)):p.isPointsMaterial?l(m,p,b,_):p.isSpriteMaterial?c(m,p):p.isShadowMaterial?(m.color.value.copy(p.color),m.opacity.value=p.opacity):p.isShaderMaterial&&(p.uniformsNeedUpdate=!1)}function r(m,p){m.opacity.value=p.opacity,p.color&&m.diffuse.value.copy(p.color),p.emissive&&m.emissive.value.copy(p.emissive).multiplyScalar(p.emissiveIntensity),p.map&&(m.map.value=p.map,t(p.map,m.mapTransform)),p.alphaMap&&(m.alphaMap.value=p.alphaMap,t(p.alphaMap,m.alphaMapTransform)),p.bumpMap&&(m.bumpMap.value=p.bumpMap,t(p.bumpMap,m.bumpMapTransform),m.bumpScale.value=p.bumpScale,p.side===Xt&&(m.bumpScale.value*=-1)),p.normalMap&&(m.normalMap.value=p.normalMap,t(p.normalMap,m.normalMapTransform),m.normalScale.value.copy(p.normalScale),p.side===Xt&&m.normalScale.value.negate()),p.displacementMap&&(m.displacementMap.value=p.displacementMap,t(p.displacementMap,m.displacementMapTransform),m.displacementScale.value=p.displacementScale,m.displacementBias.value=p.displacementBias),p.emissiveMap&&(m.emissiveMap.value=p.emissiveMap,t(p.emissiveMap,m.emissiveMapTransform)),p.specularMap&&(m.specularMap.value=p.specularMap,t(p.specularMap,m.specularMapTransform)),p.alphaTest>0&&(m.alphaTest.value=p.alphaTest);let b=e.get(p).envMap;if(b&&(m.envMap.value=b,m.flipEnvMap.value=b.isCubeTexture&&b.isRenderTargetTexture===!1?-1:1,m.reflectivity.value=p.reflectivity,m.ior.value=p.ior,m.refractionRatio.value=p.refractionRatio),p.lightMap){m.lightMap.value=p.lightMap;let _=n._useLegacyLights===!0?Math.PI:1;m.lightMapIntensity.value=p.lightMapIntensity*_,t(p.lightMap,m.lightMapTransform)}p.aoMap&&(m.aoMap.value=p.aoMap,m.aoMapIntensity.value=p.aoMapIntensity,t(p.aoMap,m.aoMapTransform))}function o(m,p){m.diffuse.value.copy(p.color),m.opacity.value=p.opacity,p.map&&(m.map.value=p.map,t(p.map,m.mapTransform))}function a(m,p){m.dashSize.value=p.dashSize,m.totalSize.value=p.dashSize+p.gapSize,m.scale.value=p.scale}function l(m,p,b,_){m.diffuse.value.copy(p.color),m.opacity.value=p.opacity,m.size.value=p.size*b,m.scale.value=_*.5,p.map&&(m.map.value=p.map,t(p.map,m.uvTransform)),p.alphaMap&&(m.alphaMap.value=p.alphaMap,t(p.alphaMap,m.alphaMapTransform)),p.alphaTest>0&&(m.alphaTest.value=p.alphaTest)}function c(m,p){m.diffuse.value.copy(p.color),m.opacity.value=p.opacity,m.rotation.value=p.rotation,p.map&&(m.map.value=p.map,t(p.map,m.mapTransform)),p.alphaMap&&(m.alphaMap.value=p.alphaMap,t(p.alphaMap,m.alphaMapTransform)),p.alphaTest>0&&(m.alphaTest.value=p.alphaTest)}function h(m,p){m.specular.value.copy(p.specular),m.shininess.value=Math.max(p.shininess,1e-4)}function f(m,p){p.gradientMap&&(m.gradientMap.value=p.gradientMap)}function u(m,p){m.metalness.value=p.metalness,p.metalnessMap&&(m.metalnessMap.value=p.metalnessMap,t(p.metalnessMap,m.metalnessMapTransform)),m.roughness.value=p.roughness,p.roughnessMap&&(m.roughnessMap.value=p.roughnessMap,t(p.roughnessMap,m.roughnessMapTransform)),e.get(p).envMap&&(m.envMapIntensity.value=p.envMapIntensity)}function d(m,p,b){m.ior.value=p.ior,p.sheen>0&&(m.sheenColor.value.copy(p.sheenColor).multiplyScalar(p.sheen),m.sheenRoughness.value=p.sheenRoughness,p.sheenColorMap&&(m.sheenColorMap.value=p.sheenColorMap,t(p.sheenColorMap,m.sheenColorMapTransform)),p.sheenRoughnessMap&&(m.sheenRoughnessMap.value=p.sheenRoughnessMap,t(p.sheenRoughnessMap,m.sheenRoughnessMapTransform))),p.clearcoat>0&&(m.clearcoat.value=p.clearcoat,m.clearcoatRoughness.value=p.clearcoatRoughness,p.clearcoatMap&&(m.clearcoatMap.value=p.clearcoatMap,t(p.clearcoatMap,m.clearcoatMapTransform)),p.clearcoatRoughnessMap&&(m.clearcoatRoughnessMap.value=p.clearcoatRoughnessMap,t(p.clearcoatRoughnessMap,m.clearcoatRoughnessMapTransform)),p.clearcoatNormalMap&&(m.clearcoatNormalMap.value=p.clearcoatNormalMap,t(p.clearcoatNormalMap,m.clearcoatNormalMapTransform),m.clearcoatNormalScale.value.copy(p.clearcoatNormalScale),p.side===Xt&&m.clearcoatNormalScale.value.negate())),p.iridescence>0&&(m.iridescence.value=p.iridescence,m.iridescenceIOR.value=p.iridescenceIOR,m.iridescenceThicknessMinimum.value=p.iridescenceThicknessRange[0],m.iridescenceThicknessMaximum.value=p.iridescenceThicknessRange[1],p.iridescenceMap&&(m.iridescenceMap.value=p.iridescenceMap,t(p.iridescenceMap,m.iridescenceMapTransform)),p.iridescenceThicknessMap&&(m.iridescenceThicknessMap.value=p.iridescenceThicknessMap,t(p.iridescenceThicknessMap,m.iridescenceThicknessMapTransform))),p.transmission>0&&(m.transmission.value=p.transmission,m.transmissionSamplerMap.value=b.texture,m.transmissionSamplerSize.value.set(b.width,b.height),p.transmissionMap&&(m.transmissionMap.value=p.transmissionMap,t(p.transmissionMap,m.transmissionMapTransform)),m.thickness.value=p.thickness,p.thicknessMap&&(m.thicknessMap.value=p.thicknessMap,t(p.thicknessMap,m.thicknessMapTransform)),m.attenuationDistance.value=p.attenuationDistance,m.attenuationColor.value.copy(p.attenuationColor)),p.anisotropy>0&&(m.anisotropyVector.value.set(p.anisotropy*Math.cos(p.anisotropyRotation),p.anisotropy*Math.sin(p.anisotropyRotation)),p.anisotropyMap&&(m.anisotropyMap.value=p.anisotropyMap,t(p.anisotropyMap,m.anisotropyMapTransform))),m.specularIntensity.value=p.specularIntensity,m.specularColor.value.copy(p.specularColor),p.specularColorMap&&(m.specularColorMap.value=p.specularColorMap,t(p.specularColorMap,m.specularColorMapTransform)),p.specularIntensityMap&&(m.specularIntensityMap.value=p.specularIntensityMap,t(p.specularIntensityMap,m.specularIntensityMapTransform))}function g(m,p){p.matcap&&(m.matcap.value=p.matcap)}function y(m,p){let b=e.get(p).light;m.referencePosition.value.setFromMatrixPosition(b.matrixWorld),m.nearDistance.value=b.shadow.camera.near,m.farDistance.value=b.shadow.camera.far}return{refreshFogUniforms:i,refreshMaterialUniforms:s}}function $v(n,e,t,i){let s={},r={},o=[],a=t.isWebGL2?n.getParameter(n.MAX_UNIFORM_BUFFER_BINDINGS):0;function l(b,_){let M=_.program;i.uniformBlockBinding(b,M)}function c(b,_){let M=s[b.id];M===void 0&&(g(b),M=h(b),s[b.id]=M,b.addEventListener("dispose",m));let C=_.program;i.updateUBOMapping(b,C);let w=e.render.frame;r[b.id]!==w&&(u(b),r[b.id]=w)}function h(b){let _=f();b.__bindingPointIndex=_;let M=n.createBuffer(),C=b.__size,w=b.usage;return n.bindBuffer(n.UNIFORM_BUFFER,M),n.bufferData(n.UNIFORM_BUFFER,C,w),n.bindBuffer(n.UNIFORM_BUFFER,null),n.bindBufferBase(n.UNIFORM_BUFFER,_,M),M}function f(){for(let b=0;b<a;b++)if(o.indexOf(b)===-1)return o.push(b),b;return console.error("THREE.WebGLRenderer: Maximum number of simultaneously usable uniforms groups reached."),0}function u(b){let _=s[b.id],M=b.uniforms,C=b.__cache;n.bindBuffer(n.UNIFORM_BUFFER,_);for(let w=0,T=M.length;w<T;w++){let z=Array.isArray(M[w])?M[w]:[M[w]];for(let E=0,v=z.length;E<v;E++){let I=z[E];if(d(I,w,E,C)===!0){let N=I.__offset,G=Array.isArray(I.value)?I.value:[I.value],D=0;for(let k=0;k<G.length;k++){let X=G[k],te=y(X);typeof X=="number"||typeof X=="boolean"?(I.__data[0]=X,n.bufferSubData(n.UNIFORM_BUFFER,N+D,I.__data)):X.isMatrix3?(I.__data[0]=X.elements[0],I.__data[1]=X.elements[1],I.__data[2]=X.elements[2],I.__data[3]=0,I.__data[4]=X.elements[3],I.__data[5]=X.elements[4],I.__data[6]=X.elements[5],I.__data[7]=0,I.__data[8]=X.elements[6],I.__data[9]=X.elements[7],I.__data[10]=X.elements[8],I.__data[11]=0):(X.toArray(I.__data,D),D+=te.storage/Float32Array.BYTES_PER_ELEMENT)}n.bufferSubData(n.UNIFORM_BUFFER,N,I.__data)}}}n.bindBuffer(n.UNIFORM_BUFFER,null)}function d(b,_,M,C){let w=b.value,T=_+"_"+M;if(C[T]===void 0)return typeof w=="number"||typeof w=="boolean"?C[T]=w:C[T]=w.clone(),!0;{let z=C[T];if(typeof w=="number"||typeof w=="boolean"){if(z!==w)return C[T]=w,!0}else if(z.equals(w)===!1)return z.copy(w),!0}return!1}function g(b){let _=b.uniforms,M=0,C=16;for(let T=0,z=_.length;T<z;T++){let E=Array.isArray(_[T])?_[T]:[_[T]];for(let v=0,I=E.length;v<I;v++){let N=E[v],G=Array.isArray(N.value)?N.value:[N.value];for(let D=0,k=G.length;D<k;D++){let X=G[D],te=y(X),ee=M%C;ee!==0&&C-ee<te.boundary&&(M+=C-ee),N.__data=new Float32Array(te.storage/Float32Array.BYTES_PER_ELEMENT),N.__offset=M,M+=te.storage}}}let w=M%C;return w>0&&(M+=C-w),b.__size=M,b.__cache={},this}function y(b){let _={boundary:0,storage:0};return typeof b=="number"||typeof b=="boolean"?(_.boundary=4,_.storage=4):b.isVector2?(_.boundary=8,_.storage=8):b.isVector3||b.isColor?(_.boundary=16,_.storage=12):b.isVector4?(_.boundary=16,_.storage=16):b.isMatrix3?(_.boundary=48,_.storage=48):b.isMatrix4?(_.boundary=64,_.storage=64):b.isTexture?console.warn("THREE.WebGLRenderer: Texture samplers can not be part of an uniforms group."):console.warn("THREE.WebGLRenderer: Unsupported uniform value type.",b),_}function m(b){let _=b.target;_.removeEventListener("dispose",m);let M=o.indexOf(_.__bindingPointIndex);o.splice(M,1),n.deleteBuffer(s[_.id]),delete s[_.id],delete r[_.id]}function p(){for(let b in s)n.deleteBuffer(s[b]);o=[],s={},r={}}return{bind:l,update:c,dispose:p}}var co=class{constructor(e={}){let{canvas:t=am(),context:i=null,depth:s=!0,stencil:r=!0,alpha:o=!1,antialias:a=!1,premultipliedAlpha:l=!0,preserveDrawingBuffer:c=!1,powerPreference:h="default",failIfMajorPerformanceCaveat:f=!1}=e;this.isWebGLRenderer=!0;let u;i!==null?u=i.getContextAttributes().alpha:u=o;let d=new Uint32Array(4),g=new Int32Array(4),y=null,m=null,p=[],b=[];this.domElement=t,this.debug={checkShaderErrors:!0,onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this._outputColorSpace=zt,this._useLegacyLights=!1,this.toneMapping=Ji,this.toneMappingExposure=1;let _=this,M=!1,C=0,w=0,T=null,z=-1,E=null,v=new It,I=new It,N=null,G=new ye(0),D=0,k=t.width,X=t.height,te=1,ee=null,$=null,ae=new It(0,0,k,X),he=new It(0,0,k,X),Ee=!1,J=new lo,le=!1,Se=!1,De=null,Ce=new Mt,ke=new K,Ge=new x,Ie={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0};function We(){return T===null?te:1}let U=i;function pe(P,H){for(let q=0;q<P.length;q++){let Y=P[q],W=t.getContext(Y,H);if(W!==null)return W}return null}try{let P={alpha:!0,depth:s,stencil:r,antialias:a,premultipliedAlpha:l,preserveDrawingBuffer:c,powerPreference:h,failIfMajorPerformanceCaveat:f};if("setAttribute"in t&&t.setAttribute("data-engine",`three.js r${Sh}`),t.addEventListener("webglcontextlost",_e,!1),t.addEventListener("webglcontextrestored",O,!1),t.addEventListener("webglcontextcreationerror",me,!1),U===null){let H=["webgl2","webgl","experimental-webgl"];if(_.isWebGL1Renderer===!0&&H.shift(),U=pe(H,P),U===null)throw pe(H)?new Error("Error creating WebGL context with your selected attributes."):new Error("Error creating WebGL context.")}typeof WebGLRenderingContext<"u"&&U instanceof WebGLRenderingContext&&console.warn("THREE.WebGLRenderer: WebGL 1 support was deprecated in r153 and will be removed in r163."),U.getShaderPrecisionFormat===void 0&&(U.getShaderPrecisionFormat=function(){return{rangeMin:1,rangeMax:1,precision:1}})}catch(P){throw console.error("THREE.WebGLRenderer: "+P.message),P}let j,fe,Q,Ue,Te,R,S,V,ue,se,ie,Pe,be,Ae,ze,Ye,re,ot,L,oe,ve,de,Ne,at;function ut(){j=new g_(U),fe=new h_(U,j,e),j.init(fe),de=new Zv(U,j,fe),Q=new qv(U,j,fe),Ue=new v_(U),Te=new Uv,R=new Yv(U,j,Q,Te,fe,de,Ue),S=new f_(_),V=new m_(_),ue=new Am(U,fe),Ne=new l_(U,j,ue,fe),se=new y_(U,ue,Ue,Ne),ie=new E_(U,se,ue,Ue),L=new b_(U,fe,R),Ye=new u_(Te),Pe=new Dv(_,S,V,j,fe,Ne,Ye),be=new Kv(_,Te),Ae=new Ov,ze=new Vv(j,fe),ot=new a_(_,S,V,Q,ie,u,l),re=new Xv(_,ie,fe),at=new $v(U,Ue,fe,Q),oe=new c_(U,j,Ue,fe),ve=new __(U,j,Ue,fe),Ue.programs=Pe.programs,_.capabilities=fe,_.extensions=j,_.properties=Te,_.renderLists=Ae,_.shadowMap=re,_.state=Q,_.info=Ue}ut();let it=new th(_,U);this.xr=it,this.getContext=function(){return U},this.getContextAttributes=function(){return U.getContextAttributes()},this.forceContextLoss=function(){let P=j.get("WEBGL_lose_context");P&&P.loseContext()},this.forceContextRestore=function(){let P=j.get("WEBGL_lose_context");P&&P.restoreContext()},this.getPixelRatio=function(){return te},this.setPixelRatio=function(P){P!==void 0&&(te=P,this.setSize(k,X,!1))},this.getSize=function(P){return P.set(k,X)},this.setSize=function(P,H,q=!0){if(it.isPresenting){console.warn("THREE.WebGLRenderer: Can't change size while VR device is presenting.");return}k=P,X=H,t.width=Math.floor(P*te),t.height=Math.floor(H*te),q===!0&&(t.style.width=P+"px",t.style.height=H+"px"),this.setViewport(0,0,P,H)},this.getDrawingBufferSize=function(P){return P.set(k*te,X*te).floor()},this.setDrawingBufferSize=function(P,H,q){k=P,X=H,te=q,t.width=Math.floor(P*q),t.height=Math.floor(H*q),this.setViewport(0,0,P,H)},this.getCurrentViewport=function(P){return P.copy(v)},this.getViewport=function(P){return P.copy(ae)},this.setViewport=function(P,H,q,Y){P.isVector4?ae.set(P.x,P.y,P.z,P.w):ae.set(P,H,q,Y),Q.viewport(v.copy(ae).multiplyScalar(te).floor())},this.getScissor=function(P){return P.copy(he)},this.setScissor=function(P,H,q,Y){P.isVector4?he.set(P.x,P.y,P.z,P.w):he.set(P,H,q,Y),Q.scissor(I.copy(he).multiplyScalar(te).floor())},this.getScissorTest=function(){return Ee},this.setScissorTest=function(P){Q.setScissorTest(Ee=P)},this.setOpaqueSort=function(P){ee=P},this.setTransparentSort=function(P){$=P},this.getClearColor=function(P){return P.copy(ot.getClearColor())},this.setClearColor=function(){ot.setClearColor.apply(ot,arguments)},this.getClearAlpha=function(){return ot.getClearAlpha()},this.setClearAlpha=function(){ot.setClearAlpha.apply(ot,arguments)},this.clear=function(P=!0,H=!0,q=!0){let Y=0;if(P){let W=!1;if(T!==null){let Re=T.texture.format;W=Re===vd||Re===_d||Re===yd}if(W){let Re=T.texture.type,Fe=Re===Ki||Re===Xi||Re===Ph||Re===vs||Re===md||Re===gd,He=ot.getClearColor(),Xe=ot.getClearAlpha(),st=He.r,Je=He.g,je=He.b;Fe?(d[0]=st,d[1]=Je,d[2]=je,d[3]=Xe,U.clearBufferuiv(U.COLOR,0,d)):(g[0]=st,g[1]=Je,g[2]=je,g[3]=Xe,U.clearBufferiv(U.COLOR,0,g))}else Y|=U.COLOR_BUFFER_BIT}H&&(Y|=U.DEPTH_BUFFER_BIT),q&&(Y|=U.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),U.clear(Y)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.dispose=function(){t.removeEventListener("webglcontextlost",_e,!1),t.removeEventListener("webglcontextrestored",O,!1),t.removeEventListener("webglcontextcreationerror",me,!1),Ae.dispose(),ze.dispose(),Te.dispose(),S.dispose(),V.dispose(),ie.dispose(),Ne.dispose(),at.dispose(),Pe.dispose(),it.dispose(),it.removeEventListener("sessionstart",mn),it.removeEventListener("sessionend",wt),De&&(De.dispose(),De=null),gn.stop()};function _e(P){P.preventDefault(),console.log("THREE.WebGLRenderer: Context Lost."),M=!0}function O(){console.log("THREE.WebGLRenderer: Context Restored."),M=!1;let P=Ue.autoReset,H=re.enabled,q=re.autoUpdate,Y=re.needsUpdate,W=re.type;ut(),Ue.autoReset=P,re.enabled=H,re.autoUpdate=q,re.needsUpdate=Y,re.type=W}function me(P){console.error("THREE.WebGLRenderer: A WebGL context could not be created. Reason: ",P.statusMessage)}function ge(P){let H=P.target;H.removeEventListener("dispose",ge),Be(H)}function Be(P){Oe(P),Te.remove(P)}function Oe(P){let H=Te.get(P).programs;H!==void 0&&(H.forEach(function(q){Pe.releaseProgram(q)}),P.isShaderMaterial&&Pe.releaseShaderCache(P))}this.renderBufferDirect=function(P,H,q,Y,W,Re){H===null&&(H=Ie);let Fe=W.isMesh&&W.matrixWorld.determinant()<0,He=Kp(P,H,q,Y,W);Q.setMaterial(Y,Fe);let Xe=q.index,st=1;if(Y.wireframe===!0){if(Xe=se.getWireframeAttribute(q),Xe===void 0)return;st=2}let Je=q.drawRange,je=q.attributes.position,kt=Je.start*st,Cn=(Je.start+Je.count)*st;Re!==null&&(kt=Math.max(kt,Re.start*st),Cn=Math.min(Cn,(Re.start+Re.count)*st)),Xe!==null?(kt=Math.max(kt,0),Cn=Math.min(Cn,Xe.count)):je!=null&&(kt=Math.max(kt,0),Cn=Math.min(Cn,je.count));let $t=Cn-kt;if($t<0||$t===1/0)return;Ne.setup(W,Y,He,q,Xe);let Mi,Dt=oe;if(Xe!==null&&(Mi=ue.get(Xe),Dt=ve,Dt.setIndex(Mi)),W.isMesh)Y.wireframe===!0?(Q.setLineWidth(Y.wireframeLinewidth*We()),Dt.setMode(U.LINES)):Dt.setMode(U.TRIANGLES);else if(W.isLine){let lt=Y.linewidth;lt===void 0&&(lt=1),Q.setLineWidth(lt*We()),W.isLineSegments?Dt.setMode(U.LINES):W.isLineLoop?Dt.setMode(U.LINE_LOOP):Dt.setMode(U.LINE_STRIP)}else W.isPoints?Dt.setMode(U.POINTS):W.isSprite&&Dt.setMode(U.TRIANGLES);if(W.isBatchedMesh)Dt.renderMultiDraw(W._multiDrawStarts,W._multiDrawCounts,W._multiDrawCount);else if(W.isInstancedMesh)Dt.renderInstances(kt,$t,W.count);else if(q.isInstancedBufferGeometry){let lt=q._maxInstanceCount!==void 0?q._maxInstanceCount:1/0,Zl=Math.min(q.instanceCount,lt);Dt.renderInstances(kt,$t,Zl)}else Dt.render(kt,$t)};function dt(P,H,q){P.transparent===!0&&P.side===mt&&P.forceSinglePass===!1?(P.side=Xt,P.needsUpdate=!0,Yo(P,H,q),P.side=di,P.needsUpdate=!0,Yo(P,H,q),P.side=mt):Yo(P,H,q)}this.compile=function(P,H,q=null){q===null&&(q=P),m=ze.get(q),m.init(),b.push(m),q.traverseVisible(function(W){W.isLight&&W.layers.test(H.layers)&&(m.pushLight(W),W.castShadow&&m.pushShadow(W))}),P!==q&&P.traverseVisible(function(W){W.isLight&&W.layers.test(H.layers)&&(m.pushLight(W),W.castShadow&&m.pushShadow(W))}),m.setupLights(_._useLegacyLights);let Y=new Set;return P.traverse(function(W){let Re=W.material;if(Re)if(Array.isArray(Re))for(let Fe=0;Fe<Re.length;Fe++){let He=Re[Fe];dt(He,q,W),Y.add(He)}else dt(Re,q,W),Y.add(Re)}),b.pop(),m=null,Y},this.compileAsync=function(P,H,q=null){let Y=this.compile(P,H,q);return new Promise(W=>{function Re(){if(Y.forEach(function(Fe){Te.get(Fe).currentProgram.isReady()&&Y.delete(Fe)}),Y.size===0){W(P);return}setTimeout(Re,10)}j.get("KHR_parallel_shader_compile")!==null?Re():setTimeout(Re,10)})};let pt=null;function Kt(P){pt&&pt(P)}function mn(){gn.stop()}function wt(){gn.start()}let gn=new Ad;gn.setAnimationLoop(Kt),typeof self<"u"&&gn.setContext(self),this.setAnimationLoop=function(P){pt=P,it.setAnimationLoop(P),P===null?gn.stop():gn.start()},it.addEventListener("sessionstart",mn),it.addEventListener("sessionend",wt),this.render=function(P,H){if(H!==void 0&&H.isCamera!==!0){console.error("THREE.WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(M===!0)return;P.matrixWorldAutoUpdate===!0&&P.updateMatrixWorld(),H.parent===null&&H.matrixWorldAutoUpdate===!0&&H.updateMatrixWorld(),it.enabled===!0&&it.isPresenting===!0&&(it.cameraAutoUpdate===!0&&it.updateCamera(H),H=it.getCamera()),P.isScene===!0&&P.onBeforeRender(_,P,H,T),m=ze.get(P,b.length),m.init(),b.push(m),Ce.multiplyMatrices(H.projectionMatrix,H.matrixWorldInverse),J.setFromProjectionMatrix(Ce),Se=this.localClippingEnabled,le=Ye.init(this.clippingPlanes,Se),y=Ae.get(P,p.length),y.init(),p.push(y),li(P,H,0,_.sortObjects),y.finish(),_.sortObjects===!0&&y.sort(ee,$),this.info.render.frame++,le===!0&&Ye.beginShadows();let q=m.state.shadowsArray;if(re.render(q,P,H),le===!0&&Ye.endShadows(),this.info.autoReset===!0&&this.info.reset(),ot.render(y,P),m.setupLights(_._useLegacyLights),H.isArrayCamera){let Y=H.cameras;for(let W=0,Re=Y.length;W<Re;W++){let Fe=Y[W];Su(y,P,Fe,Fe.viewport)}}else Su(y,P,H);T!==null&&(R.updateMultisampleRenderTarget(T),R.updateRenderTargetMipmap(T)),P.isScene===!0&&P.onAfterRender(_,P,H),Ne.resetDefaultState(),z=-1,E=null,b.pop(),b.length>0?m=b[b.length-1]:m=null,p.pop(),p.length>0?y=p[p.length-1]:y=null};function li(P,H,q,Y){if(P.visible===!1)return;if(P.layers.test(H.layers)){if(P.isGroup)q=P.renderOrder;else if(P.isLOD)P.autoUpdate===!0&&P.update(H);else if(P.isLight)m.pushLight(P),P.castShadow&&m.pushShadow(P);else if(P.isSprite){if(!P.frustumCulled||J.intersectsSprite(P)){Y&&Ge.setFromMatrixPosition(P.matrixWorld).applyMatrix4(Ce);let Fe=ie.update(P),He=P.material;He.visible&&y.push(P,Fe,He,q,Ge.z,null)}}else if((P.isMesh||P.isLine||P.isPoints)&&(!P.frustumCulled||J.intersectsObject(P))){let Fe=ie.update(P),He=P.material;if(Y&&(P.boundingSphere!==void 0?(P.boundingSphere===null&&P.computeBoundingSphere(),Ge.copy(P.boundingSphere.center)):(Fe.boundingSphere===null&&Fe.computeBoundingSphere(),Ge.copy(Fe.boundingSphere.center)),Ge.applyMatrix4(P.matrixWorld).applyMatrix4(Ce)),Array.isArray(He)){let Xe=Fe.groups;for(let st=0,Je=Xe.length;st<Je;st++){let je=Xe[st],kt=He[je.materialIndex];kt&&kt.visible&&y.push(P,Fe,kt,q,Ge.z,je)}}else He.visible&&y.push(P,Fe,He,q,Ge.z,null)}}let Re=P.children;for(let Fe=0,He=Re.length;Fe<He;Fe++)li(Re[Fe],H,q,Y)}function Su(P,H,q,Y){let W=P.opaque,Re=P.transmissive,Fe=P.transparent;m.setupLightsView(q),le===!0&&Ye.setGlobalState(_.clippingPlanes,q),Re.length>0&&Jp(W,Re,H,q),Y&&Q.viewport(v.copy(Y)),W.length>0&&qo(W,H,q),Re.length>0&&qo(Re,H,q),Fe.length>0&&qo(Fe,H,q),Q.buffers.depth.setTest(!0),Q.buffers.depth.setMask(!0),Q.buffers.color.setMask(!0),Q.setPolygonOffset(!1)}function Jp(P,H,q,Y){if((q.isScene===!0?q.overrideMaterial:null)!==null)return;let Re=fe.isWebGL2;De===null&&(De=new Qt(1,1,{generateMipmaps:!0,type:j.has("EXT_color_buffer_half_float")?Dn:Ki,minFilter:ro,samples:Re?4:0})),_.getDrawingBufferSize(ke),Re?De.setSize(ke.x,ke.y):De.setSize(Ia(ke.x),Ia(ke.y));let Fe=_.getRenderTarget();_.setRenderTarget(De),_.getClearColor(G),D=_.getClearAlpha(),D<1&&_.setClearColor(16777215,.5),_.clear();let He=_.toneMapping;_.toneMapping=Ji,qo(P,q,Y),R.updateMultisampleRenderTarget(De),R.updateRenderTargetMipmap(De);let Xe=!1;for(let st=0,Je=H.length;st<Je;st++){let je=H[st],kt=je.object,Cn=je.geometry,$t=je.material,Mi=je.group;if($t.side===mt&&kt.layers.test(Y.layers)){let Dt=$t.side;$t.side=Xt,$t.needsUpdate=!0,Tu(kt,q,Y,Cn,$t,Mi),$t.side=Dt,$t.needsUpdate=!0,Xe=!0}}Xe===!0&&(R.updateMultisampleRenderTarget(De),R.updateRenderTargetMipmap(De)),_.setRenderTarget(Fe),_.setClearColor(G,D),_.toneMapping=He}function qo(P,H,q){let Y=H.isScene===!0?H.overrideMaterial:null;for(let W=0,Re=P.length;W<Re;W++){let Fe=P[W],He=Fe.object,Xe=Fe.geometry,st=Y===null?Fe.material:Y,Je=Fe.group;He.layers.test(q.layers)&&Tu(He,H,q,Xe,st,Je)}}function Tu(P,H,q,Y,W,Re){P.onBeforeRender(_,H,q,Y,W,Re),P.modelViewMatrix.multiplyMatrices(q.matrixWorldInverse,P.matrixWorld),P.normalMatrix.getNormalMatrix(P.modelViewMatrix),W.onBeforeRender(_,H,q,Y,P,Re),W.transparent===!0&&W.side===mt&&W.forceSinglePass===!1?(W.side=Xt,W.needsUpdate=!0,_.renderBufferDirect(q,H,Y,W,P,Re),W.side=di,W.needsUpdate=!0,_.renderBufferDirect(q,H,Y,W,P,Re),W.side=mt):_.renderBufferDirect(q,H,Y,W,P,Re),P.onAfterRender(_,H,q,Y,W,Re)}function Yo(P,H,q){H.isScene!==!0&&(H=Ie);let Y=Te.get(P),W=m.state.lights,Re=m.state.shadowsArray,Fe=W.state.version,He=Pe.getParameters(P,W.state,Re,H,q),Xe=Pe.getProgramCacheKey(He),st=Y.programs;Y.environment=P.isMeshStandardMaterial?H.environment:null,Y.fog=H.fog,Y.envMap=(P.isMeshStandardMaterial?V:S).get(P.envMap||Y.environment),st===void 0&&(P.addEventListener("dispose",ge),st=new Map,Y.programs=st);let Je=st.get(Xe);if(Je!==void 0){if(Y.currentProgram===Je&&Y.lightsStateVersion===Fe)return Au(P,He),Je}else He.uniforms=Pe.getUniforms(P),P.onBuild(q,He,_),P.onBeforeCompile(He,_),Je=Pe.acquireProgram(He,Xe),st.set(Xe,Je),Y.uniforms=He.uniforms;let je=Y.uniforms;return(!P.isShaderMaterial&&!P.isRawShaderMaterial||P.clipping===!0)&&(je.clippingPlanes=Ye.uniform),Au(P,He),Y.needsLights=jp(P),Y.lightsStateVersion=Fe,Y.needsLights&&(je.ambientLightColor.value=W.state.ambient,je.lightProbe.value=W.state.probe,je.directionalLights.value=W.state.directional,je.directionalLightShadows.value=W.state.directionalShadow,je.spotLights.value=W.state.spot,je.spotLightShadows.value=W.state.spotShadow,je.rectAreaLights.value=W.state.rectArea,je.ltc_1.value=W.state.rectAreaLTC1,je.ltc_2.value=W.state.rectAreaLTC2,je.pointLights.value=W.state.point,je.pointLightShadows.value=W.state.pointShadow,je.hemisphereLights.value=W.state.hemi,je.directionalShadowMap.value=W.state.directionalShadowMap,je.directionalShadowMatrix.value=W.state.directionalShadowMatrix,je.spotShadowMap.value=W.state.spotShadowMap,je.spotLightMatrix.value=W.state.spotLightMatrix,je.spotLightMap.value=W.state.spotLightMap,je.pointShadowMap.value=W.state.pointShadowMap,je.pointShadowMatrix.value=W.state.pointShadowMatrix),Y.currentProgram=Je,Y.uniformsList=null,Je}function wu(P){if(P.uniformsList===null){let H=P.currentProgram.getUniforms();P.uniformsList=hr.seqWithValue(H.seq,P.uniforms)}return P.uniformsList}function Au(P,H){let q=Te.get(P);q.outputColorSpace=H.outputColorSpace,q.batching=H.batching,q.instancing=H.instancing,q.instancingColor=H.instancingColor,q.skinning=H.skinning,q.morphTargets=H.morphTargets,q.morphNormals=H.morphNormals,q.morphColors=H.morphColors,q.morphTargetsCount=H.morphTargetsCount,q.numClippingPlanes=H.numClippingPlanes,q.numIntersection=H.numClipIntersection,q.vertexAlphas=H.vertexAlphas,q.vertexTangents=H.vertexTangents,q.toneMapping=H.toneMapping}function Kp(P,H,q,Y,W){H.isScene!==!0&&(H=Ie),R.resetTextureUnits();let Re=H.fog,Fe=Y.isMeshStandardMaterial?H.environment:null,He=T===null?_.outputColorSpace:T.isXRRenderTarget===!0?T.texture.colorSpace:Pi,Xe=(Y.isMeshStandardMaterial?V:S).get(Y.envMap||Fe),st=Y.vertexColors===!0&&!!q.attributes.color&&q.attributes.color.itemSize===4,Je=!!q.attributes.tangent&&(!!Y.normalMap||Y.anisotropy>0),je=!!q.morphAttributes.position,kt=!!q.morphAttributes.normal,Cn=!!q.morphAttributes.color,$t=Ji;Y.toneMapped&&(T===null||T.isXRRenderTarget===!0)&&($t=_.toneMapping);let Mi=q.morphAttributes.position||q.morphAttributes.normal||q.morphAttributes.color,Dt=Mi!==void 0?Mi.length:0,lt=Te.get(Y),Zl=m.state.lights;if(le===!0&&(Se===!0||P!==E)){let zn=P===E&&Y.id===z;Ye.setState(Y,P,zn)}let Ft=!1;Y.version===lt.__version?(lt.needsLights&&lt.lightsStateVersion!==Zl.state.version||lt.outputColorSpace!==He||W.isBatchedMesh&&lt.batching===!1||!W.isBatchedMesh&&lt.batching===!0||W.isInstancedMesh&&lt.instancing===!1||!W.isInstancedMesh&&lt.instancing===!0||W.isSkinnedMesh&&lt.skinning===!1||!W.isSkinnedMesh&&lt.skinning===!0||W.isInstancedMesh&&lt.instancingColor===!0&&W.instanceColor===null||W.isInstancedMesh&&lt.instancingColor===!1&&W.instanceColor!==null||lt.envMap!==Xe||Y.fog===!0&&lt.fog!==Re||lt.numClippingPlanes!==void 0&&(lt.numClippingPlanes!==Ye.numPlanes||lt.numIntersection!==Ye.numIntersection)||lt.vertexAlphas!==st||lt.vertexTangents!==Je||lt.morphTargets!==je||lt.morphNormals!==kt||lt.morphColors!==Cn||lt.toneMapping!==$t||fe.isWebGL2===!0&&lt.morphTargetsCount!==Dt)&&(Ft=!0):(Ft=!0,lt.__version=Y.version);let cs=lt.currentProgram;Ft===!0&&(cs=Yo(Y,H,W));let Ru=!1,Gr=!1,Jl=!1,an=cs.getUniforms(),hs=lt.uniforms;if(Q.useProgram(cs.program)&&(Ru=!0,Gr=!0,Jl=!0),Y.id!==z&&(z=Y.id,Gr=!0),Ru||E!==P){an.setValue(U,"projectionMatrix",P.projectionMatrix),an.setValue(U,"viewMatrix",P.matrixWorldInverse);let zn=an.map.cameraPosition;zn!==void 0&&zn.setValue(U,Ge.setFromMatrixPosition(P.matrixWorld)),fe.logarithmicDepthBuffer&&an.setValue(U,"logDepthBufFC",2/(Math.log(P.far+1)/Math.LN2)),(Y.isMeshPhongMaterial||Y.isMeshToonMaterial||Y.isMeshLambertMaterial||Y.isMeshBasicMaterial||Y.isMeshStandardMaterial||Y.isShaderMaterial)&&an.setValue(U,"isOrthographic",P.isOrthographicCamera===!0),E!==P&&(E=P,Gr=!0,Jl=!0)}if(W.isSkinnedMesh){an.setOptional(U,W,"bindMatrix"),an.setOptional(U,W,"bindMatrixInverse");let zn=W.skeleton;zn&&(fe.floatVertexTextures?(zn.boneTexture===null&&zn.computeBoneTexture(),an.setValue(U,"boneTexture",zn.boneTexture,R)):console.warn("THREE.WebGLRenderer: SkinnedMesh can only be used with WebGL 2. With WebGL 1 OES_texture_float and vertex textures support is required."))}W.isBatchedMesh&&(an.setOptional(U,W,"batchingTexture"),an.setValue(U,"batchingTexture",W._matricesTexture,R));let Kl=q.morphAttributes;if((Kl.position!==void 0||Kl.normal!==void 0||Kl.color!==void 0&&fe.isWebGL2===!0)&&L.update(W,q,cs),(Gr||lt.receiveShadow!==W.receiveShadow)&&(lt.receiveShadow=W.receiveShadow,an.setValue(U,"receiveShadow",W.receiveShadow)),Y.isMeshGouraudMaterial&&Y.envMap!==null&&(hs.envMap.value=Xe,hs.flipEnvMap.value=Xe.isCubeTexture&&Xe.isRenderTargetTexture===!1?-1:1),Gr&&(an.setValue(U,"toneMappingExposure",_.toneMappingExposure),lt.needsLights&&$p(hs,Jl),Re&&Y.fog===!0&&be.refreshFogUniforms(hs,Re),be.refreshMaterialUniforms(hs,Y,te,X,De),hr.upload(U,wu(lt),hs,R)),Y.isShaderMaterial&&Y.uniformsNeedUpdate===!0&&(hr.upload(U,wu(lt),hs,R),Y.uniformsNeedUpdate=!1),Y.isSpriteMaterial&&an.setValue(U,"center",W.center),an.setValue(U,"modelViewMatrix",W.modelViewMatrix),an.setValue(U,"normalMatrix",W.normalMatrix),an.setValue(U,"modelMatrix",W.matrixWorld),Y.isShaderMaterial||Y.isRawShaderMaterial){let zn=Y.uniformsGroups;for(let $l=0,Qp=zn.length;$l<Qp;$l++)if(fe.isWebGL2){let Cu=zn[$l];at.update(Cu,cs),at.bind(Cu,cs)}else console.warn("THREE.WebGLRenderer: Uniform Buffer Objects can only be used with WebGL 2.")}return cs}function $p(P,H){P.ambientLightColor.needsUpdate=H,P.lightProbe.needsUpdate=H,P.directionalLights.needsUpdate=H,P.directionalLightShadows.needsUpdate=H,P.pointLights.needsUpdate=H,P.pointLightShadows.needsUpdate=H,P.spotLights.needsUpdate=H,P.spotLightShadows.needsUpdate=H,P.rectAreaLights.needsUpdate=H,P.hemisphereLights.needsUpdate=H}function jp(P){return P.isMeshLambertMaterial||P.isMeshToonMaterial||P.isMeshPhongMaterial||P.isMeshStandardMaterial||P.isShadowMaterial||P.isShaderMaterial&&P.lights===!0}this.getActiveCubeFace=function(){return C},this.getActiveMipmapLevel=function(){return w},this.getRenderTarget=function(){return T},this.setRenderTargetTextures=function(P,H,q){Te.get(P.texture).__webglTexture=H,Te.get(P.depthTexture).__webglTexture=q;let Y=Te.get(P);Y.__hasExternalTextures=!0,Y.__hasExternalTextures&&(Y.__autoAllocateDepthBuffer=q===void 0,Y.__autoAllocateDepthBuffer||j.has("WEBGL_multisampled_render_to_texture")===!0&&(console.warn("THREE.WebGLRenderer: Render-to-texture extension was disabled because an external texture was provided"),Y.__useRenderToTexture=!1))},this.setRenderTargetFramebuffer=function(P,H){let q=Te.get(P);q.__webglFramebuffer=H,q.__useDefaultFramebuffer=H===void 0},this.setRenderTarget=function(P,H=0,q=0){T=P,C=H,w=q;let Y=!0,W=null,Re=!1,Fe=!1;if(P){let Xe=Te.get(P);Xe.__useDefaultFramebuffer!==void 0?(Q.bindFramebuffer(U.FRAMEBUFFER,null),Y=!1):Xe.__webglFramebuffer===void 0?R.setupRenderTarget(P):Xe.__hasExternalTextures&&R.rebindTextures(P,Te.get(P.texture).__webglTexture,Te.get(P.depthTexture).__webglTexture);let st=P.texture;(st.isData3DTexture||st.isDataArrayTexture||st.isCompressedArrayTexture)&&(Fe=!0);let Je=Te.get(P).__webglFramebuffer;P.isWebGLCubeRenderTarget?(Array.isArray(Je[H])?W=Je[H][q]:W=Je[H],Re=!0):fe.isWebGL2&&P.samples>0&&R.useMultisampledRTT(P)===!1?W=Te.get(P).__webglMultisampledFramebuffer:Array.isArray(Je)?W=Je[q]:W=Je,v.copy(P.viewport),I.copy(P.scissor),N=P.scissorTest}else v.copy(ae).multiplyScalar(te).floor(),I.copy(he).multiplyScalar(te).floor(),N=Ee;if(Q.bindFramebuffer(U.FRAMEBUFFER,W)&&fe.drawBuffers&&Y&&Q.drawBuffers(P,W),Q.viewport(v),Q.scissor(I),Q.setScissorTest(N),Re){let Xe=Te.get(P.texture);U.framebufferTexture2D(U.FRAMEBUFFER,U.COLOR_ATTACHMENT0,U.TEXTURE_CUBE_MAP_POSITIVE_X+H,Xe.__webglTexture,q)}else if(Fe){let Xe=Te.get(P.texture),st=H||0;U.framebufferTextureLayer(U.FRAMEBUFFER,U.COLOR_ATTACHMENT0,Xe.__webglTexture,q||0,st)}z=-1},this.readRenderTargetPixels=function(P,H,q,Y,W,Re,Fe){if(!(P&&P.isWebGLRenderTarget)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let He=Te.get(P).__webglFramebuffer;if(P.isWebGLCubeRenderTarget&&Fe!==void 0&&(He=He[Fe]),He){Q.bindFramebuffer(U.FRAMEBUFFER,He);try{let Xe=P.texture,st=Xe.format,Je=Xe.type;if(st!==ni&&de.convert(st)!==U.getParameter(U.IMPLEMENTATION_COLOR_READ_FORMAT)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}let je=Je===Dn&&(j.has("EXT_color_buffer_half_float")||fe.isWebGL2&&j.has("EXT_color_buffer_float"));if(Je!==Ki&&de.convert(Je)!==U.getParameter(U.IMPLEMENTATION_COLOR_READ_TYPE)&&!(Je===qi&&(fe.isWebGL2||j.has("OES_texture_float")||j.has("WEBGL_color_buffer_float")))&&!je){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}H>=0&&H<=P.width-Y&&q>=0&&q<=P.height-W&&U.readPixels(H,q,Y,W,de.convert(st),de.convert(Je),Re)}finally{let Xe=T!==null?Te.get(T).__webglFramebuffer:null;Q.bindFramebuffer(U.FRAMEBUFFER,Xe)}}},this.copyFramebufferToTexture=function(P,H,q=0){let Y=Math.pow(2,-q),W=Math.floor(H.image.width*Y),Re=Math.floor(H.image.height*Y);R.setTexture2D(H,0),U.copyTexSubImage2D(U.TEXTURE_2D,q,0,0,P.x,P.y,W,Re),Q.unbindTexture()},this.copyTextureToTexture=function(P,H,q,Y=0){let W=H.image.width,Re=H.image.height,Fe=de.convert(q.format),He=de.convert(q.type);R.setTexture2D(q,0),U.pixelStorei(U.UNPACK_FLIP_Y_WEBGL,q.flipY),U.pixelStorei(U.UNPACK_PREMULTIPLY_ALPHA_WEBGL,q.premultiplyAlpha),U.pixelStorei(U.UNPACK_ALIGNMENT,q.unpackAlignment),H.isDataTexture?U.texSubImage2D(U.TEXTURE_2D,Y,P.x,P.y,W,Re,Fe,He,H.image.data):H.isCompressedTexture?U.compressedTexSubImage2D(U.TEXTURE_2D,Y,P.x,P.y,H.mipmaps[0].width,H.mipmaps[0].height,Fe,H.mipmaps[0].data):U.texSubImage2D(U.TEXTURE_2D,Y,P.x,P.y,Fe,He,H.image),Y===0&&q.generateMipmaps&&U.generateMipmap(U.TEXTURE_2D),Q.unbindTexture()},this.copyTextureToTexture3D=function(P,H,q,Y,W=0){if(_.isWebGL1Renderer){console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: can only be used with WebGL2.");return}let Re=P.max.x-P.min.x+1,Fe=P.max.y-P.min.y+1,He=P.max.z-P.min.z+1,Xe=de.convert(Y.format),st=de.convert(Y.type),Je;if(Y.isData3DTexture)R.setTexture3D(Y,0),Je=U.TEXTURE_3D;else if(Y.isDataArrayTexture||Y.isCompressedArrayTexture)R.setTexture2DArray(Y,0),Je=U.TEXTURE_2D_ARRAY;else{console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: only supports THREE.DataTexture3D and THREE.DataTexture2DArray.");return}U.pixelStorei(U.UNPACK_FLIP_Y_WEBGL,Y.flipY),U.pixelStorei(U.UNPACK_PREMULTIPLY_ALPHA_WEBGL,Y.premultiplyAlpha),U.pixelStorei(U.UNPACK_ALIGNMENT,Y.unpackAlignment);let je=U.getParameter(U.UNPACK_ROW_LENGTH),kt=U.getParameter(U.UNPACK_IMAGE_HEIGHT),Cn=U.getParameter(U.UNPACK_SKIP_PIXELS),$t=U.getParameter(U.UNPACK_SKIP_ROWS),Mi=U.getParameter(U.UNPACK_SKIP_IMAGES),Dt=q.isCompressedTexture?q.mipmaps[W]:q.image;U.pixelStorei(U.UNPACK_ROW_LENGTH,Dt.width),U.pixelStorei(U.UNPACK_IMAGE_HEIGHT,Dt.height),U.pixelStorei(U.UNPACK_SKIP_PIXELS,P.min.x),U.pixelStorei(U.UNPACK_SKIP_ROWS,P.min.y),U.pixelStorei(U.UNPACK_SKIP_IMAGES,P.min.z),q.isDataTexture||q.isData3DTexture?U.texSubImage3D(Je,W,H.x,H.y,H.z,Re,Fe,He,Xe,st,Dt.data):q.isCompressedArrayTexture?(console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: untested support for compressed srcTexture."),U.compressedTexSubImage3D(Je,W,H.x,H.y,H.z,Re,Fe,He,Xe,Dt.data)):U.texSubImage3D(Je,W,H.x,H.y,H.z,Re,Fe,He,Xe,st,Dt),U.pixelStorei(U.UNPACK_ROW_LENGTH,je),U.pixelStorei(U.UNPACK_IMAGE_HEIGHT,kt),U.pixelStorei(U.UNPACK_SKIP_PIXELS,Cn),U.pixelStorei(U.UNPACK_SKIP_ROWS,$t),U.pixelStorei(U.UNPACK_SKIP_IMAGES,Mi),W===0&&Y.generateMipmaps&&U.generateMipmap(Je),Q.unbindTexture()},this.initTexture=function(P){P.isCubeTexture?R.setTextureCube(P,0):P.isData3DTexture?R.setTexture3D(P,0):P.isDataArrayTexture||P.isCompressedArrayTexture?R.setTexture2DArray(P,0):R.setTexture2D(P,0),Q.unbindTexture()},this.resetState=function(){C=0,w=0,T=null,Q.reset(),Ne.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return Ri}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;let t=this.getContext();t.drawingBufferColorSpace=e===Ih?"display-p3":"srgb",t.unpackColorSpace=gt.workingColorSpace===sl?"display-p3":"srgb"}get outputEncoding(){return console.warn("THREE.WebGLRenderer: Property .outputEncoding has been removed. Use .outputColorSpace instead."),this.outputColorSpace===zt?Ms:Md}set outputEncoding(e){console.warn("THREE.WebGLRenderer: Property .outputEncoding has been removed. Use .outputColorSpace instead."),this.outputColorSpace=e===Ms?zt:Pi}get useLegacyLights(){return console.warn("THREE.WebGLRenderer: The property .useLegacyLights has been deprecated. Migrate your lighting according to the following guide: https://discourse.threejs.org/t/updates-to-lighting-in-three-js-r155/53733."),this._useLegacyLights}set useLegacyLights(e){console.warn("THREE.WebGLRenderer: The property .useLegacyLights has been deprecated. Migrate your lighting according to the following guide: https://discourse.threejs.org/t/updates-to-lighting-in-three-js-r155/53733."),this._useLegacyLights=e}},nh=class extends co{};nh.prototype.isWebGL1Renderer=!0;var _r=class extends en{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(e,t){return super.copy(e,t),e.background!==null&&(this.background=e.background.clone()),e.environment!==null&&(this.environment=e.environment.clone()),e.fog!==null&&(this.fog=e.fog.clone()),this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,e.overrideMaterial!==null&&(this.overrideMaterial=e.overrideMaterial.clone()),this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){let t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),this.backgroundBlurriness>0&&(t.object.backgroundBlurriness=this.backgroundBlurriness),this.backgroundIntensity!==1&&(t.object.backgroundIntensity=this.backgroundIntensity),t}},ih=class{constructor(e,t){this.isInterleavedBuffer=!0,this.array=e,this.stride=t,this.count=e!==void 0?e.length/t:0,this.usage=Bc,this._updateRange={offset:0,count:-1},this.updateRanges=[],this.version=0,this.uuid=fi()}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}get updateRange(){return console.warn("THREE.InterleavedBuffer: updateRange() is deprecated and will be removed in r169. Use addUpdateRange() instead."),this._updateRange}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.array=new e.array.constructor(e.array),this.count=e.count,this.stride=e.stride,this.usage=e.usage,this}copyAt(e,t,i){e*=this.stride,i*=t.stride;for(let s=0,r=this.stride;s<r;s++)this.array[e+s]=t.array[i+s];return this}set(e,t=0){return this.array.set(e,t),this}clone(e){e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=fi()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=this.array.slice(0).buffer);let t=new this.array.constructor(e.arrayBuffers[this.array.buffer._uuid]),i=new this.constructor(t,this.stride);return i.setUsage(this.usage),i}onUpload(e){return this.onUploadCallback=e,this}toJSON(e){return e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=fi()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=Array.from(new Uint32Array(this.array.buffer))),{uuid:this.uuid,buffer:this.array.buffer._uuid,type:this.array.constructor.name,stride:this.stride}}},yn=new x,Va=class n{constructor(e,t,i,s=!1){this.isInterleavedBufferAttribute=!0,this.name="",this.data=e,this.itemSize=t,this.offset=i,this.normalized=s}get count(){return this.data.count}get array(){return this.data.array}set needsUpdate(e){this.data.needsUpdate=e}applyMatrix4(e){for(let t=0,i=this.data.count;t<i;t++)yn.fromBufferAttribute(this,t),yn.applyMatrix4(e),this.setXYZ(t,yn.x,yn.y,yn.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)yn.fromBufferAttribute(this,t),yn.applyNormalMatrix(e),this.setXYZ(t,yn.x,yn.y,yn.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)yn.fromBufferAttribute(this,t),yn.transformDirection(e),this.setXYZ(t,yn.x,yn.y,yn.z);return this}setX(e,t){return this.normalized&&(t=xt(t,this.array)),this.data.array[e*this.data.stride+this.offset]=t,this}setY(e,t){return this.normalized&&(t=xt(t,this.array)),this.data.array[e*this.data.stride+this.offset+1]=t,this}setZ(e,t){return this.normalized&&(t=xt(t,this.array)),this.data.array[e*this.data.stride+this.offset+2]=t,this}setW(e,t){return this.normalized&&(t=xt(t,this.array)),this.data.array[e*this.data.stride+this.offset+3]=t,this}getX(e){let t=this.data.array[e*this.data.stride+this.offset];return this.normalized&&(t=hi(t,this.array)),t}getY(e){let t=this.data.array[e*this.data.stride+this.offset+1];return this.normalized&&(t=hi(t,this.array)),t}getZ(e){let t=this.data.array[e*this.data.stride+this.offset+2];return this.normalized&&(t=hi(t,this.array)),t}getW(e){let t=this.data.array[e*this.data.stride+this.offset+3];return this.normalized&&(t=hi(t,this.array)),t}setXY(e,t,i){return e=e*this.data.stride+this.offset,this.normalized&&(t=xt(t,this.array),i=xt(i,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this}setXYZ(e,t,i,s){return e=e*this.data.stride+this.offset,this.normalized&&(t=xt(t,this.array),i=xt(i,this.array),s=xt(s,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this.data.array[e+2]=s,this}setXYZW(e,t,i,s,r){return e=e*this.data.stride+this.offset,this.normalized&&(t=xt(t,this.array),i=xt(i,this.array),s=xt(s,this.array),r=xt(r,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this.data.array[e+2]=s,this.data.array[e+3]=r,this}clone(e){if(e===void 0){console.log("THREE.InterleavedBufferAttribute.clone(): Cloning an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let i=0;i<this.count;i++){let s=i*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)t.push(this.data.array[s+r])}return new un(new this.array.constructor(t),this.itemSize,this.normalized)}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.clone(e)),new n(e.interleavedBuffers[this.data.uuid],this.itemSize,this.offset,this.normalized)}toJSON(e){if(e===void 0){console.log("THREE.InterleavedBufferAttribute.toJSON(): Serializing an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let i=0;i<this.count;i++){let s=i*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)t.push(this.data.array[s+r])}return{itemSize:this.itemSize,type:this.array.constructor.name,array:t,normalized:this.normalized}}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.toJSON(e)),{isInterleavedBufferAttribute:!0,itemSize:this.itemSize,data:this.data.uuid,offset:this.offset,normalized:this.normalized}}},Es=class extends mi{constructor(e){super(),this.isSpriteMaterial=!0,this.type="SpriteMaterial",this.color=new ye(16777215),this.map=null,this.alphaMap=null,this.rotation=0,this.sizeAttenuation=!0,this.transparent=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.alphaMap=e.alphaMap,this.rotation=e.rotation,this.sizeAttenuation=e.sizeAttenuation,this.fog=e.fog,this}},nr,Zr=new x,ir=new x,sr=new x,rr=new K,Jr=new K,Dd=new Mt,ga=new x,Kr=new x,ya=new x,$f=new K,Ac=new K,jf=new K,Ss=class extends en{constructor(e=new Es){if(super(),this.isSprite=!0,this.type="Sprite",nr===void 0){nr=new At;let t=new Float32Array([-.5,-.5,0,0,0,.5,-.5,0,1,0,.5,.5,0,1,1,-.5,.5,0,0,1]),i=new ih(t,5);nr.setIndex([0,1,2,0,2,3]),nr.setAttribute("position",new Va(i,3,0,!1)),nr.setAttribute("uv",new Va(i,2,3,!1))}this.geometry=nr,this.material=e,this.center=new K(.5,.5)}raycast(e,t){e.camera===null&&console.error('THREE.Sprite: "Raycaster.camera" needs to be set in order to raycast against sprites.'),ir.setFromMatrixScale(this.matrixWorld),Dd.copy(e.camera.matrixWorld),this.modelViewMatrix.multiplyMatrices(e.camera.matrixWorldInverse,this.matrixWorld),sr.setFromMatrixPosition(this.modelViewMatrix),e.camera.isPerspectiveCamera&&this.material.sizeAttenuation===!1&&ir.multiplyScalar(-sr.z);let i=this.material.rotation,s,r;i!==0&&(r=Math.cos(i),s=Math.sin(i));let o=this.center;_a(ga.set(-.5,-.5,0),sr,o,ir,s,r),_a(Kr.set(.5,-.5,0),sr,o,ir,s,r),_a(ya.set(.5,.5,0),sr,o,ir,s,r),$f.set(0,0),Ac.set(1,0),jf.set(1,1);let a=e.ray.intersectTriangle(ga,Kr,ya,!1,Zr);if(a===null&&(_a(Kr.set(-.5,.5,0),sr,o,ir,s,r),Ac.set(0,1),a=e.ray.intersectTriangle(ga,ya,Kr,!1,Zr),a===null))return;let l=e.ray.origin.distanceTo(Zr);l<e.near||l>e.far||t.push({distance:l,point:Zr.clone(),uv:_s.getInterpolation(Zr,ga,Kr,ya,$f,Ac,jf,new K),face:null,object:this})}copy(e,t){return super.copy(e,t),e.center!==void 0&&this.center.copy(e.center),this.material=e.material,this}};function _a(n,e,t,i,s,r){rr.subVectors(n,t).addScalar(.5).multiply(i),s!==void 0?(Jr.x=r*rr.x-s*rr.y,Jr.y=s*rr.x+r*rr.y):Jr.copy(rr),n.copy(e),n.x+=Jr.x,n.y+=Jr.y,n.applyMatrix4(Dd)}var vr=class extends mi{constructor(e){super(),this.isLineBasicMaterial=!0,this.type="LineBasicMaterial",this.color=new ye(16777215),this.map=null,this.linewidth=1,this.linecap="round",this.linejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.linewidth=e.linewidth,this.linecap=e.linecap,this.linejoin=e.linejoin,this.fog=e.fog,this}},Qf=new x,ed=new x,td=new Mt,Rc=new bs,va=new pr,Ga=class extends en{constructor(e=new At,t=new vr){super(),this.isLine=!0,this.type="Line",this.geometry=e,this.material=t,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,i=[0];for(let s=1,r=t.count;s<r;s++)Qf.fromBufferAttribute(t,s-1),ed.fromBufferAttribute(t,s),i[s]=i[s-1],i[s]+=Qf.distanceTo(ed);e.setAttribute("lineDistance",new Ke(i,1))}else console.warn("THREE.Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}raycast(e,t){let i=this.geometry,s=this.matrixWorld,r=e.params.Line.threshold,o=i.drawRange;if(i.boundingSphere===null&&i.computeBoundingSphere(),va.copy(i.boundingSphere),va.applyMatrix4(s),va.radius+=r,e.ray.intersectsSphere(va)===!1)return;td.copy(s).invert(),Rc.copy(e.ray).applyMatrix4(td);let a=r/((this.scale.x+this.scale.y+this.scale.z)/3),l=a*a,c=new x,h=new x,f=new x,u=new x,d=this.isLineSegments?2:1,g=i.index,m=i.attributes.position;if(g!==null){let p=Math.max(0,o.start),b=Math.min(g.count,o.start+o.count);for(let _=p,M=b-1;_<M;_+=d){let C=g.getX(_),w=g.getX(_+1);if(c.fromBufferAttribute(m,C),h.fromBufferAttribute(m,w),Rc.distanceSqToSegment(c,h,u,f)>l)continue;u.applyMatrix4(this.matrixWorld);let z=e.ray.origin.distanceTo(u);z<e.near||z>e.far||t.push({distance:z,point:f.clone().applyMatrix4(this.matrixWorld),index:_,face:null,faceIndex:null,object:this})}}else{let p=Math.max(0,o.start),b=Math.min(m.count,o.start+o.count);for(let _=p,M=b-1;_<M;_+=d){if(c.fromBufferAttribute(m,_),h.fromBufferAttribute(m,_+1),Rc.distanceSqToSegment(c,h,u,f)>l)continue;u.applyMatrix4(this.matrixWorld);let w=e.ray.origin.distanceTo(u);w<e.near||w>e.far||t.push({distance:w,point:f.clone().applyMatrix4(this.matrixWorld),index:_,face:null,faceIndex:null,object:this})}}}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}};var Ts=class extends Hn{constructor(e,t,i,s,r,o,a,l,c){super(e,t,i,s,r,o,a,l,c),this.isCanvasTexture=!0,this.needsUpdate=!0}},Gn=class{constructor(){this.type="Curve",this.arcLengthDivisions=200}getPoint(){return console.warn("THREE.Curve: .getPoint() not implemented."),null}getPointAt(e,t){let i=this.getUtoTmapping(e);return this.getPoint(i,t)}getPoints(e=5){let t=[];for(let i=0;i<=e;i++)t.push(this.getPoint(i/e));return t}getSpacedPoints(e=5){let t=[];for(let i=0;i<=e;i++)t.push(this.getPointAt(i/e));return t}getLength(){let e=this.getLengths();return e[e.length-1]}getLengths(e=this.arcLengthDivisions){if(this.cacheArcLengths&&this.cacheArcLengths.length===e+1&&!this.needsUpdate)return this.cacheArcLengths;this.needsUpdate=!1;let t=[],i,s=this.getPoint(0),r=0;t.push(0);for(let o=1;o<=e;o++)i=this.getPoint(o/e),r+=i.distanceTo(s),t.push(r),s=i;return this.cacheArcLengths=t,t}updateArcLengths(){this.needsUpdate=!0,this.getLengths()}getUtoTmapping(e,t){let i=this.getLengths(),s=0,r=i.length,o;t?o=t:o=e*i[r-1];let a=0,l=r-1,c;for(;a<=l;)if(s=Math.floor(a+(l-a)/2),c=i[s]-o,c<0)a=s+1;else if(c>0)l=s-1;else{l=s;break}if(s=l,i[s]===o)return s/(r-1);let h=i[s],u=i[s+1]-h,d=(o-h)/u;return(s+d)/(r-1)}getTangent(e,t){let s=e-1e-4,r=e+1e-4;s<0&&(s=0),r>1&&(r=1);let o=this.getPoint(s),a=this.getPoint(r),l=t||(o.isVector2?new K:new x);return l.copy(a).sub(o).normalize(),l}getTangentAt(e,t){let i=this.getUtoTmapping(e);return this.getTangent(i,t)}computeFrenetFrames(e,t){let i=new x,s=[],r=[],o=[],a=new x,l=new Mt;for(let d=0;d<=e;d++){let g=d/e;s[d]=this.getTangentAt(g,new x)}r[0]=new x,o[0]=new x;let c=Number.MAX_VALUE,h=Math.abs(s[0].x),f=Math.abs(s[0].y),u=Math.abs(s[0].z);h<=c&&(c=h,i.set(1,0,0)),f<=c&&(c=f,i.set(0,1,0)),u<=c&&i.set(0,0,1),a.crossVectors(s[0],i).normalize(),r[0].crossVectors(s[0],a),o[0].crossVectors(s[0],r[0]);for(let d=1;d<=e;d++){if(r[d]=r[d-1].clone(),o[d]=o[d-1].clone(),a.crossVectors(s[d-1],s[d]),a.length()>Number.EPSILON){a.normalize();let g=Math.acos(Vt(s[d-1].dot(s[d]),-1,1));r[d].applyMatrix4(l.makeRotationAxis(a,g))}o[d].crossVectors(s[d],r[d])}if(t===!0){let d=Math.acos(Vt(r[0].dot(r[e]),-1,1));d/=e,s[0].dot(a.crossVectors(r[0],r[e]))>0&&(d=-d);for(let g=1;g<=e;g++)r[g].applyMatrix4(l.makeRotationAxis(s[g],d*g)),o[g].crossVectors(s[g],r[g])}return{tangents:s,normals:r,binormals:o}}clone(){return new this.constructor().copy(this)}copy(e){return this.arcLengthDivisions=e.arcLengthDivisions,this}toJSON(){let e={metadata:{version:4.6,type:"Curve",generator:"Curve.toJSON"}};return e.arcLengthDivisions=this.arcLengthDivisions,e.type=this.type,e}fromJSON(e){return this.arcLengthDivisions=e.arcLengthDivisions,this}},ho=class extends Gn{constructor(e=0,t=0,i=1,s=1,r=0,o=Math.PI*2,a=!1,l=0){super(),this.isEllipseCurve=!0,this.type="EllipseCurve",this.aX=e,this.aY=t,this.xRadius=i,this.yRadius=s,this.aStartAngle=r,this.aEndAngle=o,this.aClockwise=a,this.aRotation=l}getPoint(e,t){let i=t||new K,s=Math.PI*2,r=this.aEndAngle-this.aStartAngle,o=Math.abs(r)<Number.EPSILON;for(;r<0;)r+=s;for(;r>s;)r-=s;r<Number.EPSILON&&(o?r=0:r=s),this.aClockwise===!0&&!o&&(r===s?r=-s:r=r-s);let a=this.aStartAngle+e*r,l=this.aX+this.xRadius*Math.cos(a),c=this.aY+this.yRadius*Math.sin(a);if(this.aRotation!==0){let h=Math.cos(this.aRotation),f=Math.sin(this.aRotation),u=l-this.aX,d=c-this.aY;l=u*h-d*f+this.aX,c=u*f+d*h+this.aY}return i.set(l,c)}copy(e){return super.copy(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}toJSON(){let e=super.toJSON();return e.aX=this.aX,e.aY=this.aY,e.xRadius=this.xRadius,e.yRadius=this.yRadius,e.aStartAngle=this.aStartAngle,e.aEndAngle=this.aEndAngle,e.aClockwise=this.aClockwise,e.aRotation=this.aRotation,e}fromJSON(e){return super.fromJSON(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}},sh=class extends ho{constructor(e,t,i,s,r,o){super(e,t,i,i,s,r,o),this.isArcCurve=!0,this.type="ArcCurve"}};function Uh(){let n=0,e=0,t=0,i=0;function s(r,o,a,l){n=r,e=a,t=-3*r+3*o-2*a-l,i=2*r-2*o+a+l}return{initCatmullRom:function(r,o,a,l,c){s(o,a,c*(a-r),c*(l-o))},initNonuniformCatmullRom:function(r,o,a,l,c,h,f){let u=(o-r)/c-(a-r)/(c+h)+(a-o)/h,d=(a-o)/h-(l-o)/(h+f)+(l-a)/f;u*=h,d*=h,s(o,a,u,d)},calc:function(r){let o=r*r,a=o*r;return n+e*r+t*o+i*a}}}var xa=new x,Cc=new Uh,Pc=new Uh,Ic=new Uh,ji=class extends Gn{constructor(e=[],t=!1,i="centripetal",s=.5){super(),this.isCatmullRomCurve3=!0,this.type="CatmullRomCurve3",this.points=e,this.closed=t,this.curveType=i,this.tension=s}getPoint(e,t=new x){let i=t,s=this.points,r=s.length,o=(r-(this.closed?0:1))*e,a=Math.floor(o),l=o-a;this.closed?a+=a>0?0:(Math.floor(Math.abs(a)/r)+1)*r:l===0&&a===r-1&&(a=r-2,l=1);let c,h;this.closed||a>0?c=s[(a-1)%r]:(xa.subVectors(s[0],s[1]).add(s[0]),c=xa);let f=s[a%r],u=s[(a+1)%r];if(this.closed||a+2<r?h=s[(a+2)%r]:(xa.subVectors(s[r-1],s[r-2]).add(s[r-1]),h=xa),this.curveType==="centripetal"||this.curveType==="chordal"){let d=this.curveType==="chordal"?.5:.25,g=Math.pow(c.distanceToSquared(f),d),y=Math.pow(f.distanceToSquared(u),d),m=Math.pow(u.distanceToSquared(h),d);y<1e-4&&(y=1),g<1e-4&&(g=y),m<1e-4&&(m=y),Cc.initNonuniformCatmullRom(c.x,f.x,u.x,h.x,g,y,m),Pc.initNonuniformCatmullRom(c.y,f.y,u.y,h.y,g,y,m),Ic.initNonuniformCatmullRom(c.z,f.z,u.z,h.z,g,y,m)}else this.curveType==="catmullrom"&&(Cc.initCatmullRom(c.x,f.x,u.x,h.x,this.tension),Pc.initCatmullRom(c.y,f.y,u.y,h.y,this.tension),Ic.initCatmullRom(c.z,f.z,u.z,h.z,this.tension));return i.set(Cc.calc(l),Pc.calc(l),Ic.calc(l)),i}copy(e){super.copy(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(s.clone())}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,i=this.points.length;t<i;t++){let s=this.points[t];e.points.push(s.toArray())}return e.closed=this.closed,e.curveType=this.curveType,e.tension=this.tension,e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(new x().fromArray(s))}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}};function nd(n,e,t,i,s){let r=(i-e)*.5,o=(s-t)*.5,a=n*n,l=n*a;return(2*t-2*i+r+o)*l+(-3*t+3*i-2*r-o)*a+r*n+t}function jv(n,e){let t=1-n;return t*t*e}function Qv(n,e){return 2*(1-n)*n*e}function ex(n,e){return n*n*e}function no(n,e,t,i){return jv(n,e)+Qv(n,t)+ex(n,i)}function tx(n,e){let t=1-n;return t*t*t*e}function nx(n,e){let t=1-n;return 3*t*t*n*e}function ix(n,e){return 3*(1-n)*n*n*e}function sx(n,e){return n*n*n*e}function io(n,e,t,i,s){return tx(n,e)+nx(n,t)+ix(n,i)+sx(n,s)}var Wa=class extends Gn{constructor(e=new K,t=new K,i=new K,s=new K){super(),this.isCubicBezierCurve=!0,this.type="CubicBezierCurve",this.v0=e,this.v1=t,this.v2=i,this.v3=s}getPoint(e,t=new K){let i=t,s=this.v0,r=this.v1,o=this.v2,a=this.v3;return i.set(io(e,s.x,r.x,o.x,a.x),io(e,s.y,r.y,o.y,a.y)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},rh=class extends Gn{constructor(e=new x,t=new x,i=new x,s=new x){super(),this.isCubicBezierCurve3=!0,this.type="CubicBezierCurve3",this.v0=e,this.v1=t,this.v2=i,this.v3=s}getPoint(e,t=new x){let i=t,s=this.v0,r=this.v1,o=this.v2,a=this.v3;return i.set(io(e,s.x,r.x,o.x,a.x),io(e,s.y,r.y,o.y,a.y),io(e,s.z,r.z,o.z,a.z)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},Xa=class extends Gn{constructor(e=new K,t=new K){super(),this.isLineCurve=!0,this.type="LineCurve",this.v1=e,this.v2=t}getPoint(e,t=new K){let i=t;return e===1?i.copy(this.v2):(i.copy(this.v2).sub(this.v1),i.multiplyScalar(e).add(this.v1)),i}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new K){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},oh=class extends Gn{constructor(e=new x,t=new x){super(),this.isLineCurve3=!0,this.type="LineCurve3",this.v1=e,this.v2=t}getPoint(e,t=new x){let i=t;return e===1?i.copy(this.v2):(i.copy(this.v2).sub(this.v1),i.multiplyScalar(e).add(this.v1)),i}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new x){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},qa=class extends Gn{constructor(e=new K,t=new K,i=new K){super(),this.isQuadraticBezierCurve=!0,this.type="QuadraticBezierCurve",this.v0=e,this.v1=t,this.v2=i}getPoint(e,t=new K){let i=t,s=this.v0,r=this.v1,o=this.v2;return i.set(no(e,s.x,r.x,o.x),no(e,s.y,r.y,o.y)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Ya=class extends Gn{constructor(e=new x,t=new x,i=new x){super(),this.isQuadraticBezierCurve3=!0,this.type="QuadraticBezierCurve3",this.v0=e,this.v1=t,this.v2=i}getPoint(e,t=new x){let i=t,s=this.v0,r=this.v1,o=this.v2;return i.set(no(e,s.x,r.x,o.x),no(e,s.y,r.y,o.y),no(e,s.z,r.z,o.z)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Za=class extends Gn{constructor(e=[]){super(),this.isSplineCurve=!0,this.type="SplineCurve",this.points=e}getPoint(e,t=new K){let i=t,s=this.points,r=(s.length-1)*e,o=Math.floor(r),a=r-o,l=s[o===0?o:o-1],c=s[o],h=s[o>s.length-2?s.length-1:o+1],f=s[o>s.length-3?s.length-1:o+2];return i.set(nd(a,l.x,c.x,h.x,f.x),nd(a,l.y,c.y,h.y,f.y)),i}copy(e){super.copy(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(s.clone())}return this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,i=this.points.length;t<i;t++){let s=this.points[t];e.points.push(s.toArray())}return e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(new K().fromArray(s))}return this}},Ja=Object.freeze({__proto__:null,ArcCurve:sh,CatmullRomCurve3:ji,CubicBezierCurve:Wa,CubicBezierCurve3:rh,EllipseCurve:ho,LineCurve:Xa,LineCurve3:oh,QuadraticBezierCurve:qa,QuadraticBezierCurve3:Ya,SplineCurve:Za}),ah=class extends Gn{constructor(){super(),this.type="CurvePath",this.curves=[],this.autoClose=!1}add(e){this.curves.push(e)}closePath(){let e=this.curves[0].getPoint(0),t=this.curves[this.curves.length-1].getPoint(1);if(!e.equals(t)){let i=e.isVector2===!0?"LineCurve":"LineCurve3";this.curves.push(new Ja[i](t,e))}return this}getPoint(e,t){let i=e*this.getLength(),s=this.getCurveLengths(),r=0;for(;r<s.length;){if(s[r]>=i){let o=s[r]-i,a=this.curves[r],l=a.getLength(),c=l===0?0:1-o/l;return a.getPointAt(c,t)}r++}return null}getLength(){let e=this.getCurveLengths();return e[e.length-1]}updateArcLengths(){this.needsUpdate=!0,this.cacheLengths=null,this.getCurveLengths()}getCurveLengths(){if(this.cacheLengths&&this.cacheLengths.length===this.curves.length)return this.cacheLengths;let e=[],t=0;for(let i=0,s=this.curves.length;i<s;i++)t+=this.curves[i].getLength(),e.push(t);return this.cacheLengths=e,e}getSpacedPoints(e=40){let t=[];for(let i=0;i<=e;i++)t.push(this.getPoint(i/e));return this.autoClose&&t.push(t[0]),t}getPoints(e=12){let t=[],i;for(let s=0,r=this.curves;s<r.length;s++){let o=r[s],a=o.isEllipseCurve?e*2:o.isLineCurve||o.isLineCurve3?1:o.isSplineCurve?e*o.points.length:e,l=o.getPoints(a);for(let c=0;c<l.length;c++){let h=l[c];i&&i.equals(h)||(t.push(h),i=h)}}return this.autoClose&&t.length>1&&!t[t.length-1].equals(t[0])&&t.push(t[0]),t}copy(e){super.copy(e),this.curves=[];for(let t=0,i=e.curves.length;t<i;t++){let s=e.curves[t];this.curves.push(s.clone())}return this.autoClose=e.autoClose,this}toJSON(){let e=super.toJSON();e.autoClose=this.autoClose,e.curves=[];for(let t=0,i=this.curves.length;t<i;t++){let s=this.curves[t];e.curves.push(s.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.autoClose=e.autoClose,this.curves=[];for(let t=0,i=e.curves.length;t<i;t++){let s=e.curves[t];this.curves.push(new Ja[s.type]().fromJSON(s))}return this}},Qi=class extends ah{constructor(e){super(),this.type="Path",this.currentPoint=new K,e&&this.setFromPoints(e)}setFromPoints(e){this.moveTo(e[0].x,e[0].y);for(let t=1,i=e.length;t<i;t++)this.lineTo(e[t].x,e[t].y);return this}moveTo(e,t){return this.currentPoint.set(e,t),this}lineTo(e,t){let i=new Xa(this.currentPoint.clone(),new K(e,t));return this.curves.push(i),this.currentPoint.set(e,t),this}quadraticCurveTo(e,t,i,s){let r=new qa(this.currentPoint.clone(),new K(e,t),new K(i,s));return this.curves.push(r),this.currentPoint.set(i,s),this}bezierCurveTo(e,t,i,s,r,o){let a=new Wa(this.currentPoint.clone(),new K(e,t),new K(i,s),new K(r,o));return this.curves.push(a),this.currentPoint.set(r,o),this}splineThru(e){let t=[this.currentPoint.clone()].concat(e),i=new Za(t);return this.curves.push(i),this.currentPoint.copy(e[e.length-1]),this}arc(e,t,i,s,r,o){let a=this.currentPoint.x,l=this.currentPoint.y;return this.absarc(e+a,t+l,i,s,r,o),this}absarc(e,t,i,s,r,o){return this.absellipse(e,t,i,i,s,r,o),this}ellipse(e,t,i,s,r,o,a,l){let c=this.currentPoint.x,h=this.currentPoint.y;return this.absellipse(e+c,t+h,i,s,r,o,a,l),this}absellipse(e,t,i,s,r,o,a,l){let c=new ho(e,t,i,s,r,o,a,l);if(this.curves.length>0){let f=c.getPoint(0);f.equals(this.currentPoint)||this.lineTo(f.x,f.y)}this.curves.push(c);let h=c.getPoint(1);return this.currentPoint.copy(h),this}copy(e){return super.copy(e),this.currentPoint.copy(e.currentPoint),this}toJSON(){let e=super.toJSON();return e.currentPoint=this.currentPoint.toArray(),e}fromJSON(e){return super.fromJSON(e),this.currentPoint.fromArray(e.currentPoint),this}},uo=class n extends At{constructor(e=[new K(0,-.5),new K(.5,0),new K(0,.5)],t=12,i=0,s=Math.PI*2){super(),this.type="LatheGeometry",this.parameters={points:e,segments:t,phiStart:i,phiLength:s},t=Math.floor(t),s=Vt(s,0,Math.PI*2);let r=[],o=[],a=[],l=[],c=[],h=1/t,f=new x,u=new K,d=new x,g=new x,y=new x,m=0,p=0;for(let b=0;b<=e.length-1;b++)switch(b){case 0:m=e[b+1].x-e[b].x,p=e[b+1].y-e[b].y,d.x=p*1,d.y=-m,d.z=p*0,y.copy(d),d.normalize(),l.push(d.x,d.y,d.z);break;case e.length-1:l.push(y.x,y.y,y.z);break;default:m=e[b+1].x-e[b].x,p=e[b+1].y-e[b].y,d.x=p*1,d.y=-m,d.z=p*0,g.copy(d),d.x+=y.x,d.y+=y.y,d.z+=y.z,d.normalize(),l.push(d.x,d.y,d.z),y.copy(g)}for(let b=0;b<=t;b++){let _=i+b*h*s,M=Math.sin(_),C=Math.cos(_);for(let w=0;w<=e.length-1;w++){f.x=e[w].x*M,f.y=e[w].y,f.z=e[w].x*C,o.push(f.x,f.y,f.z),u.x=b/t,u.y=w/(e.length-1),a.push(u.x,u.y);let T=l[3*w+0]*M,z=l[3*w+1],E=l[3*w+0]*C;c.push(T,z,E)}}for(let b=0;b<t;b++)for(let _=0;_<e.length-1;_++){let M=_+b*e.length,C=M,w=M+e.length,T=M+e.length+1,z=M+1;r.push(C,w,z),r.push(T,z,w)}this.setIndex(r),this.setAttribute("position",new Ke(o,3)),this.setAttribute("uv",new Ke(a,2)),this.setAttribute("normal",new Ke(c,3))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.points,e.segments,e.phiStart,e.phiLength)}},Li=class n extends uo{constructor(e=1,t=1,i=4,s=8){let r=new Qi;r.absarc(0,-t/2,e,Math.PI*1.5,0),r.absarc(0,t/2,e,0,Math.PI*.5),super(r.getPoints(i),s),this.type="CapsuleGeometry",this.parameters={radius:e,length:t,capSegments:i,radialSegments:s}}static fromJSON(e){return new n(e.radius,e.length,e.capSegments,e.radialSegments)}},Di=class n extends At{constructor(e=1,t=32,i=0,s=Math.PI*2){super(),this.type="CircleGeometry",this.parameters={radius:e,segments:t,thetaStart:i,thetaLength:s},t=Math.max(3,t);let r=[],o=[],a=[],l=[],c=new x,h=new K;o.push(0,0,0),a.push(0,0,1),l.push(.5,.5);for(let f=0,u=3;f<=t;f++,u+=3){let d=i+f/t*s;c.x=e*Math.cos(d),c.y=e*Math.sin(d),o.push(c.x,c.y,c.z),a.push(0,0,1),h.x=(o[u]/e+1)/2,h.y=(o[u+1]/e+1)/2,l.push(h.x,h.y)}for(let f=1;f<=t;f++)r.push(f,f+1,0);this.setIndex(r),this.setAttribute("position",new Ke(o,3)),this.setAttribute("normal",new Ke(a,3)),this.setAttribute("uv",new Ke(l,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.segments,e.thetaStart,e.thetaLength)}},qe=class n extends At{constructor(e=1,t=1,i=1,s=32,r=1,o=!1,a=0,l=Math.PI*2){super(),this.type="CylinderGeometry",this.parameters={radiusTop:e,radiusBottom:t,height:i,radialSegments:s,heightSegments:r,openEnded:o,thetaStart:a,thetaLength:l};let c=this;s=Math.floor(s),r=Math.floor(r);let h=[],f=[],u=[],d=[],g=0,y=[],m=i/2,p=0;b(),o===!1&&(e>0&&_(!0),t>0&&_(!1)),this.setIndex(h),this.setAttribute("position",new Ke(f,3)),this.setAttribute("normal",new Ke(u,3)),this.setAttribute("uv",new Ke(d,2));function b(){let M=new x,C=new x,w=0,T=(t-e)/i;for(let z=0;z<=r;z++){let E=[],v=z/r,I=v*(t-e)+e;for(let N=0;N<=s;N++){let G=N/s,D=G*l+a,k=Math.sin(D),X=Math.cos(D);C.x=I*k,C.y=-v*i+m,C.z=I*X,f.push(C.x,C.y,C.z),M.set(k,T,X).normalize(),u.push(M.x,M.y,M.z),d.push(G,1-v),E.push(g++)}y.push(E)}for(let z=0;z<s;z++)for(let E=0;E<r;E++){let v=y[E][z],I=y[E+1][z],N=y[E+1][z+1],G=y[E][z+1];h.push(v,I,G),h.push(I,N,G),w+=6}c.addGroup(p,w,0),p+=w}function _(M){let C=g,w=new K,T=new x,z=0,E=M===!0?e:t,v=M===!0?1:-1;for(let N=1;N<=s;N++)f.push(0,m*v,0),u.push(0,v,0),d.push(.5,.5),g++;let I=g;for(let N=0;N<=s;N++){let D=N/s*l+a,k=Math.cos(D),X=Math.sin(D);T.x=E*X,T.y=m*v,T.z=E*k,f.push(T.x,T.y,T.z),u.push(0,v,0),w.x=k*.5+.5,w.y=X*.5*v+.5,d.push(w.x,w.y),g++}for(let N=0;N<s;N++){let G=C+N,D=I+N;M===!0?h.push(D,D+1,G):h.push(D+1,D,G),z+=3}c.addGroup(p,z,M===!0?1:2),p+=z}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radiusTop,e.radiusBottom,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}},Ui=class n extends qe{constructor(e=1,t=1,i=32,s=1,r=!1,o=0,a=Math.PI*2){super(0,e,t,i,s,r,o,a),this.type="ConeGeometry",this.parameters={radius:e,height:t,radialSegments:i,heightSegments:s,openEnded:r,thetaStart:o,thetaLength:a}}static fromJSON(e){return new n(e.radius,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}},lh=class n extends At{constructor(e=[],t=[],i=1,s=0){super(),this.type="PolyhedronGeometry",this.parameters={vertices:e,indices:t,radius:i,detail:s};let r=[],o=[];a(s),c(i),h(),this.setAttribute("position",new Ke(r,3)),this.setAttribute("normal",new Ke(r.slice(),3)),this.setAttribute("uv",new Ke(o,2)),s===0?this.computeVertexNormals():this.normalizeNormals();function a(b){let _=new x,M=new x,C=new x;for(let w=0;w<t.length;w+=3)d(t[w+0],_),d(t[w+1],M),d(t[w+2],C),l(_,M,C,b)}function l(b,_,M,C){let w=C+1,T=[];for(let z=0;z<=w;z++){T[z]=[];let E=b.clone().lerp(M,z/w),v=_.clone().lerp(M,z/w),I=w-z;for(let N=0;N<=I;N++)N===0&&z===w?T[z][N]=E:T[z][N]=E.clone().lerp(v,N/I)}for(let z=0;z<w;z++)for(let E=0;E<2*(w-z)-1;E++){let v=Math.floor(E/2);E%2===0?(u(T[z][v+1]),u(T[z+1][v]),u(T[z][v])):(u(T[z][v+1]),u(T[z+1][v+1]),u(T[z+1][v]))}}function c(b){let _=new x;for(let M=0;M<r.length;M+=3)_.x=r[M+0],_.y=r[M+1],_.z=r[M+2],_.normalize().multiplyScalar(b),r[M+0]=_.x,r[M+1]=_.y,r[M+2]=_.z}function h(){let b=new x;for(let _=0;_<r.length;_+=3){b.x=r[_+0],b.y=r[_+1],b.z=r[_+2];let M=m(b)/2/Math.PI+.5,C=p(b)/Math.PI+.5;o.push(M,1-C)}g(),f()}function f(){for(let b=0;b<o.length;b+=6){let _=o[b+0],M=o[b+2],C=o[b+4],w=Math.max(_,M,C),T=Math.min(_,M,C);w>.9&&T<.1&&(_<.2&&(o[b+0]+=1),M<.2&&(o[b+2]+=1),C<.2&&(o[b+4]+=1))}}function u(b){r.push(b.x,b.y,b.z)}function d(b,_){let M=b*3;_.x=e[M+0],_.y=e[M+1],_.z=e[M+2]}function g(){let b=new x,_=new x,M=new x,C=new x,w=new K,T=new K,z=new K;for(let E=0,v=0;E<r.length;E+=9,v+=6){b.set(r[E+0],r[E+1],r[E+2]),_.set(r[E+3],r[E+4],r[E+5]),M.set(r[E+6],r[E+7],r[E+8]),w.set(o[v+0],o[v+1]),T.set(o[v+2],o[v+3]),z.set(o[v+4],o[v+5]),C.copy(b).add(_).add(M).divideScalar(3);let I=m(C);y(w,v+0,b,I),y(T,v+2,_,I),y(z,v+4,M,I)}}function y(b,_,M,C){C<0&&b.x===1&&(o[_]=b.x-1),M.x===0&&M.z===0&&(o[_]=C/2/Math.PI+.5)}function m(b){return Math.atan2(b.z,-b.x)}function p(b){return Math.atan2(-b.y,Math.sqrt(b.x*b.x+b.z*b.z))}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.vertices,e.indices,e.radius,e.details)}};var xn=class extends Qi{constructor(e){super(e),this.uuid=fi(),this.type="Shape",this.holes=[]}getPointsHoles(e){let t=[];for(let i=0,s=this.holes.length;i<s;i++)t[i]=this.holes[i].getPoints(e);return t}extractPoints(e){return{shape:this.getPoints(e),holes:this.getPointsHoles(e)}}copy(e){super.copy(e),this.holes=[];for(let t=0,i=e.holes.length;t<i;t++){let s=e.holes[t];this.holes.push(s.clone())}return this}toJSON(){let e=super.toJSON();e.uuid=this.uuid,e.holes=[];for(let t=0,i=this.holes.length;t<i;t++){let s=this.holes[t];e.holes.push(s.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.uuid=e.uuid,this.holes=[];for(let t=0,i=e.holes.length;t<i;t++){let s=e.holes[t];this.holes.push(new Qi().fromJSON(s))}return this}},rx={triangulate:function(n,e,t=2){let i=e&&e.length,s=i?e[0]*t:n.length,r=Ud(n,0,s,t,!0),o=[];if(!r||r.next===r.prev)return o;let a,l,c,h,f,u,d;if(i&&(r=hx(n,e,r,t)),n.length>80*t){a=c=n[0],l=h=n[1];for(let g=t;g<s;g+=t)f=n[g],u=n[g+1],f<a&&(a=f),u<l&&(l=u),f>c&&(c=f),u>h&&(h=u);d=Math.max(c-a,h-l),d=d!==0?32767/d:0}return fo(r,o,t,a,l,d,0),o}};function Ud(n,e,t,i,s){let r,o;if(s===Mx(n,e,t,i)>0)for(r=e;r<t;r+=i)o=id(r,n[r],n[r+1],o);else for(r=t-i;r>=e;r-=i)o=id(r,n[r],n[r+1],o);return o&&al(o,o.next)&&(mo(o),o=o.next),o}function ws(n,e){if(!n)return n;e||(e=n);let t=n,i;do if(i=!1,!t.steiner&&(al(t,t.next)||Ut(t.prev,t,t.next)===0)){if(mo(t),t=e=t.prev,t===t.next)break;i=!0}else t=t.next;while(i||t!==e);return e}function fo(n,e,t,i,s,r,o){if(!n)return;!o&&r&&mx(n,i,s,r);let a=n,l,c;for(;n.prev!==n.next;){if(l=n.prev,c=n.next,r?ax(n,i,s,r):ox(n)){e.push(l.i/t|0),e.push(n.i/t|0),e.push(c.i/t|0),mo(n),n=c.next,a=c.next;continue}if(n=c,n===a){o?o===1?(n=lx(ws(n),e,t),fo(n,e,t,i,s,r,2)):o===2&&cx(n,e,t,i,s,r):fo(ws(n),e,t,i,s,r,1);break}}}function ox(n){let e=n.prev,t=n,i=n.next;if(Ut(e,t,i)>=0)return!1;let s=e.x,r=t.x,o=i.x,a=e.y,l=t.y,c=i.y,h=s<r?s<o?s:o:r<o?r:o,f=a<l?a<c?a:c:l<c?l:c,u=s>r?s>o?s:o:r>o?r:o,d=a>l?a>c?a:c:l>c?l:c,g=i.next;for(;g!==e;){if(g.x>=h&&g.x<=u&&g.y>=f&&g.y<=d&&lr(s,a,r,l,o,c,g.x,g.y)&&Ut(g.prev,g,g.next)>=0)return!1;g=g.next}return!0}function ax(n,e,t,i){let s=n.prev,r=n,o=n.next;if(Ut(s,r,o)>=0)return!1;let a=s.x,l=r.x,c=o.x,h=s.y,f=r.y,u=o.y,d=a<l?a<c?a:c:l<c?l:c,g=h<f?h<u?h:u:f<u?f:u,y=a>l?a>c?a:c:l>c?l:c,m=h>f?h>u?h:u:f>u?f:u,p=ch(d,g,e,t,i),b=ch(y,m,e,t,i),_=n.prevZ,M=n.nextZ;for(;_&&_.z>=p&&M&&M.z<=b;){if(_.x>=d&&_.x<=y&&_.y>=g&&_.y<=m&&_!==s&&_!==o&&lr(a,h,l,f,c,u,_.x,_.y)&&Ut(_.prev,_,_.next)>=0||(_=_.prevZ,M.x>=d&&M.x<=y&&M.y>=g&&M.y<=m&&M!==s&&M!==o&&lr(a,h,l,f,c,u,M.x,M.y)&&Ut(M.prev,M,M.next)>=0))return!1;M=M.nextZ}for(;_&&_.z>=p;){if(_.x>=d&&_.x<=y&&_.y>=g&&_.y<=m&&_!==s&&_!==o&&lr(a,h,l,f,c,u,_.x,_.y)&&Ut(_.prev,_,_.next)>=0)return!1;_=_.prevZ}for(;M&&M.z<=b;){if(M.x>=d&&M.x<=y&&M.y>=g&&M.y<=m&&M!==s&&M!==o&&lr(a,h,l,f,c,u,M.x,M.y)&&Ut(M.prev,M,M.next)>=0)return!1;M=M.nextZ}return!0}function lx(n,e,t){let i=n;do{let s=i.prev,r=i.next.next;!al(s,r)&&Nd(s,i,i.next,r)&&po(s,r)&&po(r,s)&&(e.push(s.i/t|0),e.push(i.i/t|0),e.push(r.i/t|0),mo(i),mo(i.next),i=n=r),i=i.next}while(i!==n);return ws(i)}function cx(n,e,t,i,s,r){let o=n;do{let a=o.next.next;for(;a!==o.prev;){if(o.i!==a.i&&_x(o,a)){let l=Od(o,a);o=ws(o,o.next),l=ws(l,l.next),fo(o,e,t,i,s,r,0),fo(l,e,t,i,s,r,0);return}a=a.next}o=o.next}while(o!==n)}function hx(n,e,t,i){let s=[],r,o,a,l,c;for(r=0,o=e.length;r<o;r++)a=e[r]*i,l=r<o-1?e[r+1]*i:n.length,c=Ud(n,a,l,i,!1),c===c.next&&(c.steiner=!0),s.push(yx(c));for(s.sort(ux),r=0;r<s.length;r++)t=fx(s[r],t);return t}function ux(n,e){return n.x-e.x}function fx(n,e){let t=dx(n,e);if(!t)return e;let i=Od(t,n);return ws(i,i.next),ws(t,t.next)}function dx(n,e){let t=e,i=-1/0,s,r=n.x,o=n.y;do{if(o<=t.y&&o>=t.next.y&&t.next.y!==t.y){let u=t.x+(o-t.y)*(t.next.x-t.x)/(t.next.y-t.y);if(u<=r&&u>i&&(i=u,s=t.x<t.next.x?t:t.next,u===r))return s}t=t.next}while(t!==e);if(!s)return null;let a=s,l=s.x,c=s.y,h=1/0,f;t=s;do r>=t.x&&t.x>=l&&r!==t.x&&lr(o<c?r:i,o,l,c,o<c?i:r,o,t.x,t.y)&&(f=Math.abs(o-t.y)/(r-t.x),po(t,n)&&(f<h||f===h&&(t.x>s.x||t.x===s.x&&px(s,t)))&&(s=t,h=f)),t=t.next;while(t!==a);return s}function px(n,e){return Ut(n.prev,n,e.prev)<0&&Ut(e.next,n,n.next)<0}function mx(n,e,t,i){let s=n;do s.z===0&&(s.z=ch(s.x,s.y,e,t,i)),s.prevZ=s.prev,s.nextZ=s.next,s=s.next;while(s!==n);s.prevZ.nextZ=null,s.prevZ=null,gx(s)}function gx(n){let e,t,i,s,r,o,a,l,c=1;do{for(t=n,n=null,r=null,o=0;t;){for(o++,i=t,a=0,e=0;e<c&&(a++,i=i.nextZ,!!i);e++);for(l=c;a>0||l>0&&i;)a!==0&&(l===0||!i||t.z<=i.z)?(s=t,t=t.nextZ,a--):(s=i,i=i.nextZ,l--),r?r.nextZ=s:n=s,s.prevZ=r,r=s;t=i}r.nextZ=null,c*=2}while(o>1);return n}function ch(n,e,t,i,s){return n=(n-t)*s|0,e=(e-i)*s|0,n=(n|n<<8)&16711935,n=(n|n<<4)&252645135,n=(n|n<<2)&858993459,n=(n|n<<1)&1431655765,e=(e|e<<8)&16711935,e=(e|e<<4)&252645135,e=(e|e<<2)&858993459,e=(e|e<<1)&1431655765,n|e<<1}function yx(n){let e=n,t=n;do(e.x<t.x||e.x===t.x&&e.y<t.y)&&(t=e),e=e.next;while(e!==n);return t}function lr(n,e,t,i,s,r,o,a){return(s-o)*(e-a)>=(n-o)*(r-a)&&(n-o)*(i-a)>=(t-o)*(e-a)&&(t-o)*(r-a)>=(s-o)*(i-a)}function _x(n,e){return n.next.i!==e.i&&n.prev.i!==e.i&&!vx(n,e)&&(po(n,e)&&po(e,n)&&xx(n,e)&&(Ut(n.prev,n,e.prev)||Ut(n,e.prev,e))||al(n,e)&&Ut(n.prev,n,n.next)>0&&Ut(e.prev,e,e.next)>0)}function Ut(n,e,t){return(e.y-n.y)*(t.x-e.x)-(e.x-n.x)*(t.y-e.y)}function al(n,e){return n.x===e.x&&n.y===e.y}function Nd(n,e,t,i){let s=ba(Ut(n,e,t)),r=ba(Ut(n,e,i)),o=ba(Ut(t,i,n)),a=ba(Ut(t,i,e));return!!(s!==r&&o!==a||s===0&&Ma(n,t,e)||r===0&&Ma(n,i,e)||o===0&&Ma(t,n,i)||a===0&&Ma(t,e,i))}function Ma(n,e,t){return e.x<=Math.max(n.x,t.x)&&e.x>=Math.min(n.x,t.x)&&e.y<=Math.max(n.y,t.y)&&e.y>=Math.min(n.y,t.y)}function ba(n){return n>0?1:n<0?-1:0}function vx(n,e){let t=n;do{if(t.i!==n.i&&t.next.i!==n.i&&t.i!==e.i&&t.next.i!==e.i&&Nd(t,t.next,n,e))return!0;t=t.next}while(t!==n);return!1}function po(n,e){return Ut(n.prev,n,n.next)<0?Ut(n,e,n.next)>=0&&Ut(n,n.prev,e)>=0:Ut(n,e,n.prev)<0||Ut(n,n.next,e)<0}function xx(n,e){let t=n,i=!1,s=(n.x+e.x)/2,r=(n.y+e.y)/2;do t.y>r!=t.next.y>r&&t.next.y!==t.y&&s<(t.next.x-t.x)*(r-t.y)/(t.next.y-t.y)+t.x&&(i=!i),t=t.next;while(t!==n);return i}function Od(n,e){let t=new hh(n.i,n.x,n.y),i=new hh(e.i,e.x,e.y),s=n.next,r=e.prev;return n.next=e,e.prev=n,t.next=s,s.prev=t,i.next=t,t.prev=i,r.next=i,i.prev=r,i}function id(n,e,t,i){let s=new hh(n,e,t);return i?(s.next=i.next,s.prev=i,i.next.prev=s,i.next=s):(s.prev=s,s.next=s),s}function mo(n){n.next.prev=n.prev,n.prev.next=n.next,n.prevZ&&(n.prevZ.nextZ=n.nextZ),n.nextZ&&(n.nextZ.prevZ=n.prevZ)}function hh(n,e,t){this.i=n,this.x=e,this.y=t,this.prev=null,this.next=null,this.z=0,this.prevZ=null,this.nextZ=null,this.steiner=!1}function Mx(n,e,t,i){let s=0;for(let r=e,o=t-i;r<t;r+=i)s+=(n[o]-n[r])*(n[r+1]+n[o+1]),o=r;return s}var $i=class n{static area(e){let t=e.length,i=0;for(let s=t-1,r=0;r<t;s=r++)i+=e[s].x*e[r].y-e[r].x*e[s].y;return i*.5}static isClockWise(e){return n.area(e)<0}static triangulateShape(e,t){let i=[],s=[],r=[];sd(e),rd(i,e);let o=e.length;t.forEach(sd);for(let l=0;l<t.length;l++)s.push(o),o+=t[l].length,rd(i,t[l]);let a=rx.triangulate(i,s);for(let l=0;l<a.length;l+=3)r.push(a.slice(l,l+3));return r}};function sd(n){let e=n.length;e>2&&n[e-1].equals(n[0])&&n.pop()}function rd(n,e){for(let t=0;t<e.length;t++)n.push(e[t].x),n.push(e[t].y)}var gi=class n extends At{constructor(e=new xn([new K(.5,.5),new K(-.5,.5),new K(-.5,-.5),new K(.5,-.5)]),t={}){super(),this.type="ExtrudeGeometry",this.parameters={shapes:e,options:t},e=Array.isArray(e)?e:[e];let i=this,s=[],r=[];for(let a=0,l=e.length;a<l;a++){let c=e[a];o(c)}this.setAttribute("position",new Ke(s,3)),this.setAttribute("uv",new Ke(r,2)),this.computeVertexNormals();function o(a){let l=[],c=t.curveSegments!==void 0?t.curveSegments:12,h=t.steps!==void 0?t.steps:1,f=t.depth!==void 0?t.depth:1,u=t.bevelEnabled!==void 0?t.bevelEnabled:!0,d=t.bevelThickness!==void 0?t.bevelThickness:.2,g=t.bevelSize!==void 0?t.bevelSize:d-.1,y=t.bevelOffset!==void 0?t.bevelOffset:0,m=t.bevelSegments!==void 0?t.bevelSegments:3,p=t.extrudePath,b=t.UVGenerator!==void 0?t.UVGenerator:bx,_,M=!1,C,w,T,z;p&&(_=p.getSpacedPoints(h),M=!0,u=!1,C=p.computeFrenetFrames(h,!1),w=new x,T=new x,z=new x),u||(m=0,d=0,g=0,y=0);let E=a.extractPoints(c),v=E.shape,I=E.holes;if(!$i.isClockWise(v)){v=v.reverse();for(let U=0,pe=I.length;U<pe;U++){let j=I[U];$i.isClockWise(j)&&(I[U]=j.reverse())}}let G=$i.triangulateShape(v,I),D=v;for(let U=0,pe=I.length;U<pe;U++){let j=I[U];v=v.concat(j)}function k(U,pe,j){return pe||console.error("THREE.ExtrudeGeometry: vec does not exist"),U.clone().addScaledVector(pe,j)}let X=v.length,te=G.length;function ee(U,pe,j){let fe,Q,Ue,Te=U.x-pe.x,R=U.y-pe.y,S=j.x-U.x,V=j.y-U.y,ue=Te*Te+R*R,se=Te*V-R*S;if(Math.abs(se)>Number.EPSILON){let ie=Math.sqrt(ue),Pe=Math.sqrt(S*S+V*V),be=pe.x-R/ie,Ae=pe.y+Te/ie,ze=j.x-V/Pe,Ye=j.y+S/Pe,re=((ze-be)*V-(Ye-Ae)*S)/(Te*V-R*S);fe=be+Te*re-U.x,Q=Ae+R*re-U.y;let ot=fe*fe+Q*Q;if(ot<=2)return new K(fe,Q);Ue=Math.sqrt(ot/2)}else{let ie=!1;Te>Number.EPSILON?S>Number.EPSILON&&(ie=!0):Te<-Number.EPSILON?S<-Number.EPSILON&&(ie=!0):Math.sign(R)===Math.sign(V)&&(ie=!0),ie?(fe=-R,Q=Te,Ue=Math.sqrt(ue)):(fe=Te,Q=R,Ue=Math.sqrt(ue/2))}return new K(fe/Ue,Q/Ue)}let $=[];for(let U=0,pe=D.length,j=pe-1,fe=U+1;U<pe;U++,j++,fe++)j===pe&&(j=0),fe===pe&&(fe=0),$[U]=ee(D[U],D[j],D[fe]);let ae=[],he,Ee=$.concat();for(let U=0,pe=I.length;U<pe;U++){let j=I[U];he=[];for(let fe=0,Q=j.length,Ue=Q-1,Te=fe+1;fe<Q;fe++,Ue++,Te++)Ue===Q&&(Ue=0),Te===Q&&(Te=0),he[fe]=ee(j[fe],j[Ue],j[Te]);ae.push(he),Ee=Ee.concat(he)}for(let U=0;U<m;U++){let pe=U/m,j=d*Math.cos(pe*Math.PI/2),fe=g*Math.sin(pe*Math.PI/2)+y;for(let Q=0,Ue=D.length;Q<Ue;Q++){let Te=k(D[Q],$[Q],fe);Ce(Te.x,Te.y,-j)}for(let Q=0,Ue=I.length;Q<Ue;Q++){let Te=I[Q];he=ae[Q];for(let R=0,S=Te.length;R<S;R++){let V=k(Te[R],he[R],fe);Ce(V.x,V.y,-j)}}}let J=g+y;for(let U=0;U<X;U++){let pe=u?k(v[U],Ee[U],J):v[U];M?(T.copy(C.normals[0]).multiplyScalar(pe.x),w.copy(C.binormals[0]).multiplyScalar(pe.y),z.copy(_[0]).add(T).add(w),Ce(z.x,z.y,z.z)):Ce(pe.x,pe.y,0)}for(let U=1;U<=h;U++)for(let pe=0;pe<X;pe++){let j=u?k(v[pe],Ee[pe],J):v[pe];M?(T.copy(C.normals[U]).multiplyScalar(j.x),w.copy(C.binormals[U]).multiplyScalar(j.y),z.copy(_[U]).add(T).add(w),Ce(z.x,z.y,z.z)):Ce(j.x,j.y,f/h*U)}for(let U=m-1;U>=0;U--){let pe=U/m,j=d*Math.cos(pe*Math.PI/2),fe=g*Math.sin(pe*Math.PI/2)+y;for(let Q=0,Ue=D.length;Q<Ue;Q++){let Te=k(D[Q],$[Q],fe);Ce(Te.x,Te.y,f+j)}for(let Q=0,Ue=I.length;Q<Ue;Q++){let Te=I[Q];he=ae[Q];for(let R=0,S=Te.length;R<S;R++){let V=k(Te[R],he[R],fe);M?Ce(V.x,V.y+_[h-1].y,_[h-1].x+j):Ce(V.x,V.y,f+j)}}}le(),Se();function le(){let U=s.length/3;if(u){let pe=0,j=X*pe;for(let fe=0;fe<te;fe++){let Q=G[fe];ke(Q[2]+j,Q[1]+j,Q[0]+j)}pe=h+m*2,j=X*pe;for(let fe=0;fe<te;fe++){let Q=G[fe];ke(Q[0]+j,Q[1]+j,Q[2]+j)}}else{for(let pe=0;pe<te;pe++){let j=G[pe];ke(j[2],j[1],j[0])}for(let pe=0;pe<te;pe++){let j=G[pe];ke(j[0]+X*h,j[1]+X*h,j[2]+X*h)}}i.addGroup(U,s.length/3-U,0)}function Se(){let U=s.length/3,pe=0;De(D,pe),pe+=D.length;for(let j=0,fe=I.length;j<fe;j++){let Q=I[j];De(Q,pe),pe+=Q.length}i.addGroup(U,s.length/3-U,1)}function De(U,pe){let j=U.length;for(;--j>=0;){let fe=j,Q=j-1;Q<0&&(Q=U.length-1);for(let Ue=0,Te=h+m*2;Ue<Te;Ue++){let R=X*Ue,S=X*(Ue+1),V=pe+fe+R,ue=pe+Q+R,se=pe+Q+S,ie=pe+fe+S;Ge(V,ue,se,ie)}}}function Ce(U,pe,j){l.push(U),l.push(pe),l.push(j)}function ke(U,pe,j){Ie(U),Ie(pe),Ie(j);let fe=s.length/3,Q=b.generateTopUV(i,s,fe-3,fe-2,fe-1);We(Q[0]),We(Q[1]),We(Q[2])}function Ge(U,pe,j,fe){Ie(U),Ie(pe),Ie(fe),Ie(pe),Ie(j),Ie(fe);let Q=s.length/3,Ue=b.generateSideWallUV(i,s,Q-6,Q-3,Q-2,Q-1);We(Ue[0]),We(Ue[1]),We(Ue[3]),We(Ue[1]),We(Ue[2]),We(Ue[3])}function Ie(U){s.push(l[U*3+0]),s.push(l[U*3+1]),s.push(l[U*3+2])}function We(U){r.push(U.x),r.push(U.y)}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON(),t=this.parameters.shapes,i=this.parameters.options;return Ex(t,i,e)}static fromJSON(e,t){let i=[];for(let r=0,o=e.shapes.length;r<o;r++){let a=t[e.shapes[r]];i.push(a)}let s=e.options.extrudePath;return s!==void 0&&(e.options.extrudePath=new Ja[s.type]().fromJSON(s)),new n(i,e.options)}},bx={generateTopUV:function(n,e,t,i,s){let r=e[t*3],o=e[t*3+1],a=e[i*3],l=e[i*3+1],c=e[s*3],h=e[s*3+1];return[new K(r,o),new K(a,l),new K(c,h)]},generateSideWallUV:function(n,e,t,i,s,r){let o=e[t*3],a=e[t*3+1],l=e[t*3+2],c=e[i*3],h=e[i*3+1],f=e[i*3+2],u=e[s*3],d=e[s*3+1],g=e[s*3+2],y=e[r*3],m=e[r*3+1],p=e[r*3+2];return Math.abs(a-h)<Math.abs(o-c)?[new K(o,1-l),new K(c,1-f),new K(u,1-g),new K(y,1-p)]:[new K(a,1-l),new K(h,1-f),new K(d,1-g),new K(m,1-p)]}};function Ex(n,e,t){if(t.shapes=[],Array.isArray(n))for(let i=0,s=n.length;i<s;i++){let r=n[i];t.shapes.push(r.uuid)}else t.shapes.push(n.uuid);return t.options=Object.assign({},e),e.extrudePath!==void 0&&(t.options.extrudePath=e.extrudePath.toJSON()),t}var go=class n extends lh{constructor(e=1,t=0){let i=[1,0,0,-1,0,0,0,1,0,0,-1,0,0,0,1,0,0,-1],s=[0,2,4,0,4,3,0,3,5,0,5,2,1,2,5,1,5,3,1,3,4,1,4,2];super(i,s,e,t),this.type="OctahedronGeometry",this.parameters={radius:e,detail:t}}static fromJSON(e){return new n(e.radius,e.detail)}},Ka=class n extends At{constructor(e=.5,t=1,i=32,s=1,r=0,o=Math.PI*2){super(),this.type="RingGeometry",this.parameters={innerRadius:e,outerRadius:t,thetaSegments:i,phiSegments:s,thetaStart:r,thetaLength:o},i=Math.max(3,i),s=Math.max(1,s);let a=[],l=[],c=[],h=[],f=e,u=(t-e)/s,d=new x,g=new K;for(let y=0;y<=s;y++){for(let m=0;m<=i;m++){let p=r+m/i*o;d.x=f*Math.cos(p),d.y=f*Math.sin(p),l.push(d.x,d.y,d.z),c.push(0,0,1),g.x=(d.x/t+1)/2,g.y=(d.y/t+1)/2,h.push(g.x,g.y)}f+=u}for(let y=0;y<s;y++){let m=y*(i+1);for(let p=0;p<i;p++){let b=p+m,_=b,M=b+i+1,C=b+i+2,w=b+1;a.push(_,M,w),a.push(M,C,w)}}this.setIndex(a),this.setAttribute("position",new Ke(l,3)),this.setAttribute("normal",new Ke(c,3)),this.setAttribute("uv",new Ke(h,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.innerRadius,e.outerRadius,e.thetaSegments,e.phiSegments,e.thetaStart,e.thetaLength)}},yo=class n extends At{constructor(e=new xn([new K(0,.5),new K(-.5,-.5),new K(.5,-.5)]),t=12){super(),this.type="ShapeGeometry",this.parameters={shapes:e,curveSegments:t};let i=[],s=[],r=[],o=[],a=0,l=0;if(Array.isArray(e)===!1)c(e);else for(let h=0;h<e.length;h++)c(e[h]),this.addGroup(a,l,h),a+=l,l=0;this.setIndex(i),this.setAttribute("position",new Ke(s,3)),this.setAttribute("normal",new Ke(r,3)),this.setAttribute("uv",new Ke(o,2));function c(h){let f=s.length/3,u=h.extractPoints(t),d=u.shape,g=u.holes;$i.isClockWise(d)===!1&&(d=d.reverse());for(let m=0,p=g.length;m<p;m++){let b=g[m];$i.isClockWise(b)===!0&&(g[m]=b.reverse())}let y=$i.triangulateShape(d,g);for(let m=0,p=g.length;m<p;m++){let b=g[m];d=d.concat(b)}for(let m=0,p=d.length;m<p;m++){let b=d[m];s.push(b.x,b.y,0),r.push(0,0,1),o.push(b.x,b.y)}for(let m=0,p=y.length;m<p;m++){let b=y[m],_=b[0]+f,M=b[1]+f,C=b[2]+f;i.push(_,M,C),l+=3}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON(),t=this.parameters.shapes;return Sx(t,e)}static fromJSON(e,t){let i=[];for(let s=0,r=e.shapes.length;s<r;s++){let o=t[e.shapes[s]];i.push(o)}return new n(i,e.curveSegments)}};function Sx(n,e){if(e.shapes=[],Array.isArray(n))for(let t=0,i=n.length;t<i;t++){let s=n[t];e.shapes.push(s.uuid)}else e.shapes.push(n.uuid);return e}var nt=class n extends At{constructor(e=1,t=32,i=16,s=0,r=Math.PI*2,o=0,a=Math.PI){super(),this.type="SphereGeometry",this.parameters={radius:e,widthSegments:t,heightSegments:i,phiStart:s,phiLength:r,thetaStart:o,thetaLength:a},t=Math.max(3,Math.floor(t)),i=Math.max(2,Math.floor(i));let l=Math.min(o+a,Math.PI),c=0,h=[],f=new x,u=new x,d=[],g=[],y=[],m=[];for(let p=0;p<=i;p++){let b=[],_=p/i,M=0;p===0&&o===0?M=.5/t:p===i&&l===Math.PI&&(M=-.5/t);for(let C=0;C<=t;C++){let w=C/t;f.x=-e*Math.cos(s+w*r)*Math.sin(o+_*a),f.y=e*Math.cos(o+_*a),f.z=e*Math.sin(s+w*r)*Math.sin(o+_*a),g.push(f.x,f.y,f.z),u.copy(f).normalize(),y.push(u.x,u.y,u.z),m.push(w+M,1-_),b.push(c++)}h.push(b)}for(let p=0;p<i;p++)for(let b=0;b<t;b++){let _=h[p][b+1],M=h[p][b],C=h[p+1][b],w=h[p+1][b+1];(p!==0||o>0)&&d.push(_,M,w),(p!==i-1||l<Math.PI)&&d.push(M,C,w)}this.setIndex(d),this.setAttribute("position",new Ke(g,3)),this.setAttribute("normal",new Ke(y,3)),this.setAttribute("uv",new Ke(m,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.widthSegments,e.heightSegments,e.phiStart,e.phiLength,e.thetaStart,e.thetaLength)}};var tn=class n extends At{constructor(e=1,t=.4,i=12,s=48,r=Math.PI*2){super(),this.type="TorusGeometry",this.parameters={radius:e,tube:t,radialSegments:i,tubularSegments:s,arc:r},i=Math.floor(i),s=Math.floor(s);let o=[],a=[],l=[],c=[],h=new x,f=new x,u=new x;for(let d=0;d<=i;d++)for(let g=0;g<=s;g++){let y=g/s*r,m=d/i*Math.PI*2;f.x=(e+t*Math.cos(m))*Math.cos(y),f.y=(e+t*Math.cos(m))*Math.sin(y),f.z=t*Math.sin(m),a.push(f.x,f.y,f.z),h.x=e*Math.cos(y),h.y=e*Math.sin(y),u.subVectors(f,h).normalize(),l.push(u.x,u.y,u.z),c.push(g/s),c.push(d/i)}for(let d=1;d<=i;d++)for(let g=1;g<=s;g++){let y=(s+1)*d+g-1,m=(s+1)*(d-1)+g-1,p=(s+1)*(d-1)+g,b=(s+1)*d+g;o.push(y,m,b),o.push(m,p,b)}this.setIndex(o),this.setAttribute("position",new Ke(a,3)),this.setAttribute("normal",new Ke(l,3)),this.setAttribute("uv",new Ke(c,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.tube,e.radialSegments,e.tubularSegments,e.arc)}};var xr=class n extends At{constructor(e=new Ya(new x(-1,-1,0),new x(-1,1,0),new x(1,1,0)),t=64,i=1,s=8,r=!1){super(),this.type="TubeGeometry",this.parameters={path:e,tubularSegments:t,radius:i,radialSegments:s,closed:r};let o=e.computeFrenetFrames(t,r);this.tangents=o.tangents,this.normals=o.normals,this.binormals=o.binormals;let a=new x,l=new x,c=new K,h=new x,f=[],u=[],d=[],g=[];y(),this.setIndex(g),this.setAttribute("position",new Ke(f,3)),this.setAttribute("normal",new Ke(u,3)),this.setAttribute("uv",new Ke(d,2));function y(){for(let _=0;_<t;_++)m(_);m(r===!1?t:0),b(),p()}function m(_){h=e.getPointAt(_/t,h);let M=o.normals[_],C=o.binormals[_];for(let w=0;w<=s;w++){let T=w/s*Math.PI*2,z=Math.sin(T),E=-Math.cos(T);l.x=E*M.x+z*C.x,l.y=E*M.y+z*C.y,l.z=E*M.z+z*C.z,l.normalize(),u.push(l.x,l.y,l.z),a.x=h.x+i*l.x,a.y=h.y+i*l.y,a.z=h.z+i*l.z,f.push(a.x,a.y,a.z)}}function p(){for(let _=1;_<=t;_++)for(let M=1;M<=s;M++){let C=(s+1)*(_-1)+(M-1),w=(s+1)*_+(M-1),T=(s+1)*_+M,z=(s+1)*(_-1)+M;g.push(C,w,z),g.push(w,T,z)}}function b(){for(let _=0;_<=t;_++)for(let M=0;M<=s;M++)c.x=_/t,c.y=M/s,d.push(c.x,c.y)}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON();return e.path=this.parameters.path.toJSON(),e}static fromJSON(e){return new n(new Ja[e.path.type]().fromJSON(e.path),e.tubularSegments,e.radius,e.radialSegments,e.closed)}};var $a=class extends mi{constructor(e){super(),this.isShadowMaterial=!0,this.type="ShadowMaterial",this.color=new ye(0),this.transparent=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.fog=e.fog,this}},ja=class extends Gt{constructor(e){super(e),this.isRawShaderMaterial=!0,this.type="RawShaderMaterial"}},ii=class extends mi{constructor(e){super(),this.isMeshStandardMaterial=!0,this.defines={STANDARD:""},this.type="MeshStandardMaterial",this.color=new ye(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new ye(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=bd,this.normalScale=new K(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.defines={STANDARD:""},this.color.copy(e.color),this.roughness=e.roughness,this.metalness=e.metalness,this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.emissive.copy(e.emissive),this.emissiveMap=e.emissiveMap,this.emissiveIntensity=e.emissiveIntensity,this.bumpMap=e.bumpMap,this.bumpScale=e.bumpScale,this.normalMap=e.normalMap,this.normalMapType=e.normalMapType,this.normalScale.copy(e.normalScale),this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.roughnessMap=e.roughnessMap,this.metalnessMap=e.metalnessMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapIntensity=e.envMapIntensity,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.flatShading=e.flatShading,this.fog=e.fog,this}},Ve=class extends ii{constructor(e){super(),this.isMeshPhysicalMaterial=!0,this.defines={STANDARD:"",PHYSICAL:""},this.type="MeshPhysicalMaterial",this.anisotropyRotation=0,this.anisotropyMap=null,this.clearcoatMap=null,this.clearcoatRoughness=0,this.clearcoatRoughnessMap=null,this.clearcoatNormalScale=new K(1,1),this.clearcoatNormalMap=null,this.ior=1.5,Object.defineProperty(this,"reflectivity",{get:function(){return Vt(2.5*(this.ior-1)/(this.ior+1),0,1)},set:function(t){this.ior=(1+.4*t)/(1-.4*t)}}),this.iridescenceMap=null,this.iridescenceIOR=1.3,this.iridescenceThicknessRange=[100,400],this.iridescenceThicknessMap=null,this.sheenColor=new ye(0),this.sheenColorMap=null,this.sheenRoughness=1,this.sheenRoughnessMap=null,this.transmissionMap=null,this.thickness=0,this.thicknessMap=null,this.attenuationDistance=1/0,this.attenuationColor=new ye(1,1,1),this.specularIntensity=1,this.specularIntensityMap=null,this.specularColor=new ye(1,1,1),this.specularColorMap=null,this._anisotropy=0,this._clearcoat=0,this._iridescence=0,this._sheen=0,this._transmission=0,this.setValues(e)}get anisotropy(){return this._anisotropy}set anisotropy(e){this._anisotropy>0!=e>0&&this.version++,this._anisotropy=e}get clearcoat(){return this._clearcoat}set clearcoat(e){this._clearcoat>0!=e>0&&this.version++,this._clearcoat=e}get iridescence(){return this._iridescence}set iridescence(e){this._iridescence>0!=e>0&&this.version++,this._iridescence=e}get sheen(){return this._sheen}set sheen(e){this._sheen>0!=e>0&&this.version++,this._sheen=e}get transmission(){return this._transmission}set transmission(e){this._transmission>0!=e>0&&this.version++,this._transmission=e}copy(e){return super.copy(e),this.defines={STANDARD:"",PHYSICAL:""},this.anisotropy=e.anisotropy,this.anisotropyRotation=e.anisotropyRotation,this.anisotropyMap=e.anisotropyMap,this.clearcoat=e.clearcoat,this.clearcoatMap=e.clearcoatMap,this.clearcoatRoughness=e.clearcoatRoughness,this.clearcoatRoughnessMap=e.clearcoatRoughnessMap,this.clearcoatNormalMap=e.clearcoatNormalMap,this.clearcoatNormalScale.copy(e.clearcoatNormalScale),this.ior=e.ior,this.iridescence=e.iridescence,this.iridescenceMap=e.iridescenceMap,this.iridescenceIOR=e.iridescenceIOR,this.iridescenceThicknessRange=[...e.iridescenceThicknessRange],this.iridescenceThicknessMap=e.iridescenceThicknessMap,this.sheen=e.sheen,this.sheenColor.copy(e.sheenColor),this.sheenColorMap=e.sheenColorMap,this.sheenRoughness=e.sheenRoughness,this.sheenRoughnessMap=e.sheenRoughnessMap,this.transmission=e.transmission,this.transmissionMap=e.transmissionMap,this.thickness=e.thickness,this.thicknessMap=e.thicknessMap,this.attenuationDistance=e.attenuationDistance,this.attenuationColor.copy(e.attenuationColor),this.specularIntensity=e.specularIntensity,this.specularIntensityMap=e.specularIntensityMap,this.specularColor.copy(e.specularColor),this.specularColorMap=e.specularColorMap,this}};function Ea(n,e,t){return!n||!t&&n.constructor===e?n:typeof e.BYTES_PER_ELEMENT=="number"?new e(n):Array.prototype.slice.call(n)}function Tx(n){return ArrayBuffer.isView(n)&&!(n instanceof DataView)}var Mr=class{constructor(e,t,i,s){this.parameterPositions=e,this._cachedIndex=0,this.resultBuffer=s!==void 0?s:new t.constructor(i),this.sampleValues=t,this.valueSize=i,this.settings=null,this.DefaultSettings_={}}evaluate(e){let t=this.parameterPositions,i=this._cachedIndex,s=t[i],r=t[i-1];n:{e:{let o;t:{i:if(!(e<s)){for(let a=i+2;;){if(s===void 0){if(e<r)break i;return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}if(i===a)break;if(r=s,s=t[++i],e<s)break e}o=t.length;break t}if(!(e>=r)){let a=t[1];e<a&&(i=2,r=a);for(let l=i-2;;){if(r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(i===l)break;if(s=r,r=t[--i-1],e>=r)break e}o=i,i=0;break t}break n}for(;i<o;){let a=i+o>>>1;e<t[a]?o=a:i=a+1}if(s=t[i],r=t[i-1],r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(s===void 0)return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}this._cachedIndex=i,this.intervalChanged_(i,r,s)}return this.interpolate_(i,r,e,s)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(e){let t=this.resultBuffer,i=this.sampleValues,s=this.valueSize,r=e*s;for(let o=0;o!==s;++o)t[o]=i[r+o];return t}interpolate_(){throw new Error("call to abstract method")}intervalChanged_(){}},uh=class extends Mr{constructor(e,t,i,s){super(e,t,i,s),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:lf,endingEnd:lf}}intervalChanged_(e,t,i){let s=this.parameterPositions,r=e-2,o=e+1,a=s[r],l=s[o];if(a===void 0)switch(this.getSettings_().endingStart){case cf:r=e,a=2*t-i;break;case hf:r=s.length-2,a=t+s[r]-s[r+1];break;default:r=e,a=i}if(l===void 0)switch(this.getSettings_().endingEnd){case cf:o=e,l=2*i-t;break;case hf:o=1,l=i+s[1]-s[0];break;default:o=e-1,l=t}let c=(i-t)*.5,h=this.valueSize;this._weightPrev=c/(t-a),this._weightNext=c/(l-i),this._offsetPrev=r*h,this._offsetNext=o*h}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,c=l-a,h=this._offsetPrev,f=this._offsetNext,u=this._weightPrev,d=this._weightNext,g=(i-t)/(s-t),y=g*g,m=y*g,p=-u*m+2*u*y-u*g,b=(1+u)*m+(-1.5-2*u)*y+(-.5+u)*g+1,_=(-1-d)*m+(1.5+d)*y+.5*g,M=d*m-d*y;for(let C=0;C!==a;++C)r[C]=p*o[h+C]+b*o[c+C]+_*o[l+C]+M*o[f+C];return r}},fh=class extends Mr{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,c=l-a,h=(i-t)/(s-t),f=1-h;for(let u=0;u!==a;++u)r[u]=o[c+u]*f+o[l+u]*h;return r}},dh=class extends Mr{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e){return this.copySampleValue_(e-1)}},si=class{constructor(e,t,i,s){if(e===void 0)throw new Error("THREE.KeyframeTrack: track name is undefined");if(t===void 0||t.length===0)throw new Error("THREE.KeyframeTrack: no keyframes in track named "+e);this.name=e,this.times=Ea(t,this.TimeBufferType),this.values=Ea(i,this.ValueBufferType),this.setInterpolation(s||this.DefaultInterpolation)}static toJSON(e){let t=e.constructor,i;if(t.toJSON!==this.toJSON)i=t.toJSON(e);else{i={name:e.name,times:Ea(e.times,Array),values:Ea(e.values,Array)};let s=e.getInterpolation();s!==e.DefaultInterpolation&&(i.interpolation=s)}return i.type=e.ValueTypeName,i}InterpolantFactoryMethodDiscrete(e){return new dh(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodLinear(e){return new fh(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodSmooth(e){return new uh(this.times,this.values,this.getValueSize(),e)}setInterpolation(e){let t;switch(e){case Ta:t=this.InterpolantFactoryMethodDiscrete;break;case wa:t=this.InterpolantFactoryMethodLinear;break;case sc:t=this.InterpolantFactoryMethodSmooth;break}if(t===void 0){let i="unsupported interpolation for "+this.ValueTypeName+" keyframe track named "+this.name;if(this.createInterpolant===void 0)if(e!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw new Error(i);return console.warn("THREE.KeyframeTrack:",i),this}return this.createInterpolant=t,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return Ta;case this.InterpolantFactoryMethodLinear:return wa;case this.InterpolantFactoryMethodSmooth:return sc}}getValueSize(){return this.values.length/this.times.length}shift(e){if(e!==0){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]+=e}return this}scale(e){if(e!==1){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]*=e}return this}trim(e,t){let i=this.times,s=i.length,r=0,o=s-1;for(;r!==s&&i[r]<e;)++r;for(;o!==-1&&i[o]>t;)--o;if(++o,r!==0||o!==s){r>=o&&(o=Math.max(o,1),r=o-1);let a=this.getValueSize();this.times=i.slice(r,o),this.values=this.values.slice(r*a,o*a)}return this}validate(){let e=!0,t=this.getValueSize();t-Math.floor(t)!==0&&(console.error("THREE.KeyframeTrack: Invalid value size in track.",this),e=!1);let i=this.times,s=this.values,r=i.length;r===0&&(console.error("THREE.KeyframeTrack: Track is empty.",this),e=!1);let o=null;for(let a=0;a!==r;a++){let l=i[a];if(typeof l=="number"&&isNaN(l)){console.error("THREE.KeyframeTrack: Time is not a valid number.",this,a,l),e=!1;break}if(o!==null&&o>l){console.error("THREE.KeyframeTrack: Out of order keys.",this,a,l,o),e=!1;break}o=l}if(s!==void 0&&Tx(s))for(let a=0,l=s.length;a!==l;++a){let c=s[a];if(isNaN(c)){console.error("THREE.KeyframeTrack: Value is not a valid number.",this,a,c),e=!1;break}}return e}optimize(){let e=this.times.slice(),t=this.values.slice(),i=this.getValueSize(),s=this.getInterpolation()===sc,r=e.length-1,o=1;for(let a=1;a<r;++a){let l=!1,c=e[a],h=e[a+1];if(c!==h&&(a!==1||c!==e[0]))if(s)l=!0;else{let f=a*i,u=f-i,d=f+i;for(let g=0;g!==i;++g){let y=t[f+g];if(y!==t[u+g]||y!==t[d+g]){l=!0;break}}}if(l){if(a!==o){e[o]=e[a];let f=a*i,u=o*i;for(let d=0;d!==i;++d)t[u+d]=t[f+d]}++o}}if(r>0){e[o]=e[r];for(let a=r*i,l=o*i,c=0;c!==i;++c)t[l+c]=t[a+c];++o}return o!==e.length?(this.times=e.slice(0,o),this.values=t.slice(0,o*i)):(this.times=e,this.values=t),this}clone(){let e=this.times.slice(),t=this.values.slice(),i=this.constructor,s=new i(this.name,e,t);return s.createInterpolant=this.createInterpolant,s}};si.prototype.TimeBufferType=Float32Array;si.prototype.ValueBufferType=Float32Array;si.prototype.DefaultInterpolation=wa;var As=class extends si{};As.prototype.ValueTypeName="bool";As.prototype.ValueBufferType=Array;As.prototype.DefaultInterpolation=Ta;As.prototype.InterpolantFactoryMethodLinear=void 0;As.prototype.InterpolantFactoryMethodSmooth=void 0;var ph=class extends si{};ph.prototype.ValueTypeName="color";var mh=class extends si{};mh.prototype.ValueTypeName="number";var gh=class extends Mr{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=(i-t)/(s-t),c=e*a;for(let h=c+a;c!==h;c+=4)En.slerpFlat(r,0,o,c-a,o,c,l);return r}},_o=class extends si{InterpolantFactoryMethodLinear(e){return new gh(this.times,this.values,this.getValueSize(),e)}};_o.prototype.ValueTypeName="quaternion";_o.prototype.DefaultInterpolation=wa;_o.prototype.InterpolantFactoryMethodSmooth=void 0;var Rs=class extends si{};Rs.prototype.ValueTypeName="string";Rs.prototype.ValueBufferType=Array;Rs.prototype.DefaultInterpolation=Ta;Rs.prototype.InterpolantFactoryMethodLinear=void 0;Rs.prototype.InterpolantFactoryMethodSmooth=void 0;var yh=class extends si{};yh.prototype.ValueTypeName="vector";var _h=class{constructor(e,t,i){let s=this,r=!1,o=0,a=0,l,c=[];this.onStart=void 0,this.onLoad=e,this.onProgress=t,this.onError=i,this.itemStart=function(h){a++,r===!1&&s.onStart!==void 0&&s.onStart(h,o,a),r=!0},this.itemEnd=function(h){o++,s.onProgress!==void 0&&s.onProgress(h,o,a),o===a&&(r=!1,s.onLoad!==void 0&&s.onLoad())},this.itemError=function(h){s.onError!==void 0&&s.onError(h)},this.resolveURL=function(h){return l?l(h):h},this.setURLModifier=function(h){return l=h,this},this.addHandler=function(h,f){return c.push(h,f),this},this.removeHandler=function(h){let f=c.indexOf(h);return f!==-1&&c.splice(f,2),this},this.getHandler=function(h){for(let f=0,u=c.length;f<u;f+=2){let d=c[f],g=c[f+1];if(d.global&&(d.lastIndex=0),d.test(h))return g}return null}}},wx=new _h,vh=class{constructor(e){this.manager=e!==void 0?e:wx,this.crossOrigin="anonymous",this.withCredentials=!1,this.path="",this.resourcePath="",this.requestHeader={}}load(){}loadAsync(e,t){let i=this;return new Promise(function(s,r){i.load(e,s,t,r)})}parse(){}setCrossOrigin(e){return this.crossOrigin=e,this}setWithCredentials(e){return this.withCredentials=e,this}setPath(e){return this.path=e,this}setResourcePath(e){return this.resourcePath=e,this}setRequestHeader(e){return this.requestHeader=e,this}};vh.DEFAULT_MATERIAL_NAME="__DEFAULT";var vo=class extends en{constructor(e,t=1){super(),this.isLight=!0,this.type="Light",this.color=new ye(e),this.intensity=t}dispose(){}copy(e,t){return super.copy(e,t),this.color.copy(e.color),this.intensity=e.intensity,this}toJSON(e){let t=super.toJSON(e);return t.object.color=this.color.getHex(),t.object.intensity=this.intensity,this.groundColor!==void 0&&(t.object.groundColor=this.groundColor.getHex()),this.distance!==void 0&&(t.object.distance=this.distance),this.angle!==void 0&&(t.object.angle=this.angle),this.decay!==void 0&&(t.object.decay=this.decay),this.penumbra!==void 0&&(t.object.penumbra=this.penumbra),this.shadow!==void 0&&(t.object.shadow=this.shadow.toJSON()),t}},Qa=class extends vo{constructor(e,t,i){super(e,i),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy(en.DEFAULT_UP),this.updateMatrix(),this.groundColor=new ye(t)}copy(e,t){return super.copy(e,t),this.groundColor.copy(e.groundColor),this}},Lc=new Mt,od=new x,ad=new x,el=class{constructor(e){this.camera=e,this.bias=0,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new K(512,512),this.map=null,this.mapPass=null,this.matrix=new Mt,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new lo,this._frameExtents=new K(1,1),this._viewportCount=1,this._viewports=[new It(0,0,1,1)]}getViewportCount(){return this._viewportCount}getFrustum(){return this._frustum}updateMatrices(e){let t=this.camera,i=this.matrix;od.setFromMatrixPosition(e.matrixWorld),t.position.copy(od),ad.setFromMatrixPosition(e.target.matrixWorld),t.lookAt(ad),t.updateMatrixWorld(),Lc.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),this._frustum.setFromProjectionMatrix(Lc),i.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),i.multiply(Lc)}getViewport(e){return this._viewports[e]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(e){return this.camera=e.camera.clone(),this.bias=e.bias,this.radius=e.radius,this.mapSize.copy(e.mapSize),this}clone(){return new this.constructor().copy(this)}toJSON(){let e={};return this.bias!==0&&(e.bias=this.bias),this.normalBias!==0&&(e.normalBias=this.normalBias),this.radius!==1&&(e.radius=this.radius),(this.mapSize.x!==512||this.mapSize.y!==512)&&(e.mapSize=this.mapSize.toArray()),e.camera=this.camera.toJSON(!1).object,delete e.camera.matrix,e}};var ld=new Mt,$r=new x,Dc=new x,xh=class extends el{constructor(){super(new hn(90,1,.5,500)),this.isPointLightShadow=!0,this._frameExtents=new K(4,2),this._viewportCount=6,this._viewports=[new It(2,1,1,1),new It(0,1,1,1),new It(3,1,1,1),new It(1,1,1,1),new It(3,0,1,1),new It(1,0,1,1)],this._cubeDirections=[new x(1,0,0),new x(-1,0,0),new x(0,0,1),new x(0,0,-1),new x(0,1,0),new x(0,-1,0)],this._cubeUps=[new x(0,1,0),new x(0,1,0),new x(0,1,0),new x(0,1,0),new x(0,0,1),new x(0,0,-1)]}updateMatrices(e,t=0){let i=this.camera,s=this.matrix,r=e.distance||i.far;r!==i.far&&(i.far=r,i.updateProjectionMatrix()),$r.setFromMatrixPosition(e.matrixWorld),i.position.copy($r),Dc.copy(i.position),Dc.add(this._cubeDirections[t]),i.up.copy(this._cubeUps[t]),i.lookAt(Dc),i.updateMatrixWorld(),s.makeTranslation(-$r.x,-$r.y,-$r.z),ld.multiplyMatrices(i.projectionMatrix,i.matrixWorldInverse),this._frustum.setFromProjectionMatrix(ld)}},Cs=class extends vo{constructor(e,t,i=0,s=2){super(e,t),this.isPointLight=!0,this.type="PointLight",this.distance=i,this.decay=s,this.shadow=new xh}get power(){return this.intensity*4*Math.PI}set power(e){this.intensity=e/(4*Math.PI)}dispose(){this.shadow.dispose()}copy(e,t){return super.copy(e,t),this.distance=e.distance,this.decay=e.decay,this.shadow=e.shadow.clone(),this}},Mh=class extends el{constructor(){super(new gr(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}},br=class extends vo{constructor(e,t){super(e,t),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy(en.DEFAULT_UP),this.updateMatrix(),this.target=new en,this.shadow=new Mh}dispose(){this.shadow.dispose()}copy(e){return super.copy(e),this.target=e.target.clone(),this.shadow=e.shadow.clone(),this}};var tl=class{constructor(e=!0){this.autoStart=e,this.startTime=0,this.oldTime=0,this.elapsedTime=0,this.running=!1}start(){this.startTime=cd(),this.oldTime=this.startTime,this.elapsedTime=0,this.running=!0}stop(){this.getElapsedTime(),this.running=!1,this.autoStart=!1}getElapsedTime(){return this.getDelta(),this.elapsedTime}getDelta(){let e=0;if(this.autoStart&&!this.running)return this.start(),0;if(this.running){let t=cd();e=(t-this.oldTime)/1e3,this.oldTime=t,this.elapsedTime+=e}return e}};function cd(){return(typeof performance>"u"?Date:performance).now()}var Nh="\\[\\]\\.:\\/",Ax=new RegExp("["+Nh+"]","g"),Oh="[^"+Nh+"]",Rx="[^"+Nh.replace("\\.","")+"]",Cx=/((?:WC+[\/:])*)/.source.replace("WC",Oh),Px=/(WCOD+)?/.source.replace("WCOD",Rx),Ix=/(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC",Oh),Lx=/\.(WC+)(?:\[(.+)\])?/.source.replace("WC",Oh),Dx=new RegExp("^"+Cx+Px+Ix+Lx+"$"),Ux=["material","materials","bones","map"],bh=class{constructor(e,t,i){let s=i||Pt.parseTrackName(t);this._targetGroup=e,this._bindings=e.subscribe_(t,s)}getValue(e,t){this.bind();let i=this._targetGroup.nCachedObjects_,s=this._bindings[i];s!==void 0&&s.getValue(e,t)}setValue(e,t){let i=this._bindings;for(let s=this._targetGroup.nCachedObjects_,r=i.length;s!==r;++s)i[s].setValue(e,t)}bind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].bind()}unbind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].unbind()}},Pt=class n{constructor(e,t,i){this.path=t,this.parsedPath=i||n.parseTrackName(t),this.node=n.findNode(e,this.parsedPath.nodeName),this.rootNode=e,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(e,t,i){return e&&e.isAnimationObjectGroup?new n.Composite(e,t,i):new n(e,t,i)}static sanitizeNodeName(e){return e.replace(/\s/g,"_").replace(Ax,"")}static parseTrackName(e){let t=Dx.exec(e);if(t===null)throw new Error("PropertyBinding: Cannot parse trackName: "+e);let i={nodeName:t[2],objectName:t[3],objectIndex:t[4],propertyName:t[5],propertyIndex:t[6]},s=i.nodeName&&i.nodeName.lastIndexOf(".");if(s!==void 0&&s!==-1){let r=i.nodeName.substring(s+1);Ux.indexOf(r)!==-1&&(i.nodeName=i.nodeName.substring(0,s),i.objectName=r)}if(i.propertyName===null||i.propertyName.length===0)throw new Error("PropertyBinding: can not parse propertyName from trackName: "+e);return i}static findNode(e,t){if(t===void 0||t===""||t==="."||t===-1||t===e.name||t===e.uuid)return e;if(e.skeleton){let i=e.skeleton.getBoneByName(t);if(i!==void 0)return i}if(e.children){let i=function(r){for(let o=0;o<r.length;o++){let a=r[o];if(a.name===t||a.uuid===t)return a;let l=i(a.children);if(l)return l}return null},s=i(e.children);if(s)return s}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(e,t){e[t]=this.targetObject[this.propertyName]}_getValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)e[t++]=i[s]}_getValue_arrayElement(e,t){e[t]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(e,t){this.resolvedProperty.toArray(e,t)}_setValue_direct(e,t){this.targetObject[this.propertyName]=e[t]}_setValue_direct_setNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++]}_setValue_array_setNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(e,t){this.resolvedProperty[this.propertyIndex]=e[t]}_setValue_arrayElement_setNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(e,t){this.resolvedProperty.fromArray(e,t)}_setValue_fromArray_setNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(e,t){this.bind(),this.getValue(e,t)}_setValue_unbound(e,t){this.bind(),this.setValue(e,t)}bind(){let e=this.node,t=this.parsedPath,i=t.objectName,s=t.propertyName,r=t.propertyIndex;if(e||(e=n.findNode(this.rootNode,t.nodeName),this.node=e),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!e){console.warn("THREE.PropertyBinding: No target node found for track: "+this.path+".");return}if(i){let c=t.objectIndex;switch(i){case"materials":if(!e.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.materials){console.error("THREE.PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.",this);return}e=e.material.materials;break;case"bones":if(!e.skeleton){console.error("THREE.PropertyBinding: Can not bind to bones as node does not have a skeleton.",this);return}e=e.skeleton.bones;for(let h=0;h<e.length;h++)if(e[h].name===c){c=h;break}break;case"map":if("map"in e){e=e.map;break}if(!e.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.map){console.error("THREE.PropertyBinding: Can not bind to material.map as node.material does not have a map.",this);return}e=e.material.map;break;default:if(e[i]===void 0){console.error("THREE.PropertyBinding: Can not bind to objectName of node undefined.",this);return}e=e[i]}if(c!==void 0){if(e[c]===void 0){console.error("THREE.PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.",this,e);return}e=e[c]}}let o=e[s];if(o===void 0){let c=t.nodeName;console.error("THREE.PropertyBinding: Trying to update property for track: "+c+"."+s+" but it wasn't found.",e);return}let a=this.Versioning.None;this.targetObject=e,e.needsUpdate!==void 0?a=this.Versioning.NeedsUpdate:e.matrixWorldNeedsUpdate!==void 0&&(a=this.Versioning.MatrixWorldNeedsUpdate);let l=this.BindingType.Direct;if(r!==void 0){if(s==="morphTargetInfluences"){if(!e.geometry){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.",this);return}if(!e.geometry.morphAttributes){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.",this);return}e.morphTargetDictionary[r]!==void 0&&(r=e.morphTargetDictionary[r])}l=this.BindingType.ArrayElement,this.resolvedProperty=o,this.propertyIndex=r}else o.fromArray!==void 0&&o.toArray!==void 0?(l=this.BindingType.HasFromToArray,this.resolvedProperty=o):Array.isArray(o)?(l=this.BindingType.EntireArray,this.resolvedProperty=o):this.propertyName=s;this.getValue=this.GetterByBindingType[l],this.setValue=this.SetterByBindingTypeAndVersioning[l][a]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};Pt.Composite=bh;Pt.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3};Pt.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2};Pt.prototype.GetterByBindingType=[Pt.prototype._getValue_direct,Pt.prototype._getValue_array,Pt.prototype._getValue_arrayElement,Pt.prototype._getValue_toArray];Pt.prototype.SetterByBindingTypeAndVersioning=[[Pt.prototype._setValue_direct,Pt.prototype._setValue_direct_setNeedsUpdate,Pt.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[Pt.prototype._setValue_array,Pt.prototype._setValue_array_setNeedsUpdate,Pt.prototype._setValue_array_setMatrixWorldNeedsUpdate],[Pt.prototype._setValue_arrayElement,Pt.prototype._setValue_arrayElement_setNeedsUpdate,Pt.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[Pt.prototype._setValue_fromArray,Pt.prototype._setValue_fromArray_setNeedsUpdate,Pt.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var F1=new Float32Array(1);var nl=class{constructor(e,t,i=0,s=1/0){this.ray=new bs(e,t),this.near=i,this.far=s,this.camera=null,this.layers=new ao,this.params={Mesh:{},Line:{threshold:1},LOD:{},Points:{threshold:1},Sprite:{}}}set(e,t){this.ray.set(e,t)}setFromCamera(e,t){t.isPerspectiveCamera?(this.ray.origin.setFromMatrixPosition(t.matrixWorld),this.ray.direction.set(e.x,e.y,.5).unproject(t).sub(this.ray.origin).normalize(),this.camera=t):t.isOrthographicCamera?(this.ray.origin.set(e.x,e.y,(t.near+t.far)/(t.near-t.far)).unproject(t),this.ray.direction.set(0,0,-1).transformDirection(t.matrixWorld),this.camera=t):console.error("THREE.Raycaster: Unsupported camera type: "+t.type)}intersectObject(e,t=!0,i=[]){return Eh(e,this,i,t),i.sort(hd),i}intersectObjects(e,t=!0,i=[]){for(let s=0,r=e.length;s<r;s++)Eh(e[s],this,i,t);return i.sort(hd),i}};function hd(n,e){return n.distance-e.distance}function Eh(n,e,t,i){if(n.layers.test(e.layers)&&n.raycast(e,t),i===!0){let s=n.children;for(let r=0,o=s.length;r<o;r++)Eh(s[r],e,t,!0)}}var ri=class{constructor(e=1,t=0,i=0){return this.radius=e,this.phi=t,this.theta=i,this}set(e,t,i){return this.radius=e,this.phi=t,this.theta=i,this}copy(e){return this.radius=e.radius,this.phi=e.phi,this.theta=e.theta,this}makeSafe(){return this.phi=Math.max(1e-6,Math.min(Math.PI-1e-6,this.phi)),this}setFromVector3(e){return this.setFromCartesianCoords(e.x,e.y,e.z)}setFromCartesianCoords(e,t,i){return this.radius=Math.sqrt(e*e+t*t+i*i),this.radius===0?(this.theta=0,this.phi=0):(this.theta=Math.atan2(e,i),this.phi=Math.acos(Vt(t/this.radius,-1,1))),this}clone(){return new this.constructor().copy(this)}};typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:Sh}}));typeof window<"u"&&(window.__THREE__?console.warn("WARNING: Multiple instances of Three.js being imported."):window.__THREE__=Sh);var Fd={type:"change"},Fh={type:"start"},zd={type:"end"},ll=new bs,Bd=new Ln,Ox=Math.cos(70*rl.DEG2RAD),cl=class extends pi{constructor(e,t){super(),this.object=e,this.domElement=t,this.domElement.style.touchAction="none",this.enabled=!0,this.target=new x,this.cursor=new x,this.minDistance=0,this.maxDistance=1/0,this.minZoom=0,this.maxZoom=1/0,this.minTargetRadius=0,this.maxTargetRadius=1/0,this.minPolarAngle=0,this.maxPolarAngle=Math.PI,this.minAzimuthAngle=-1/0,this.maxAzimuthAngle=1/0,this.enableDamping=!1,this.dampingFactor=.05,this.enableZoom=!0,this.zoomSpeed=1,this.enableRotate=!0,this.rotateSpeed=1,this.enablePan=!0,this.panSpeed=1,this.screenSpacePanning=!0,this.keyPanSpeed=7,this.zoomToCursor=!1,this.autoRotate=!1,this.autoRotateSpeed=2,this.keys={LEFT:"ArrowLeft",UP:"ArrowUp",RIGHT:"ArrowRight",BOTTOM:"ArrowDown"},this.mouseButtons={LEFT:Ps.ROTATE,MIDDLE:Ps.DOLLY,RIGHT:Ps.PAN},this.touches={ONE:Is.ROTATE,TWO:Is.DOLLY_PAN},this.target0=this.target.clone(),this.position0=this.object.position.clone(),this.zoom0=this.object.zoom,this._domElementKeyEvents=null,this.getPolarAngle=function(){return a.phi},this.getAzimuthalAngle=function(){return a.theta},this.getDistance=function(){return this.object.position.distanceTo(this.target)},this.listenToKeyEvents=function(L){L.addEventListener("keydown",ie),this._domElementKeyEvents=L},this.stopListenToKeyEvents=function(){this._domElementKeyEvents.removeEventListener("keydown",ie),this._domElementKeyEvents=null},this.saveState=function(){i.target0.copy(i.target),i.position0.copy(i.object.position),i.zoom0=i.object.zoom},this.reset=function(){i.target.copy(i.target0),i.object.position.copy(i.position0),i.object.zoom=i.zoom0,i.object.updateProjectionMatrix(),i.dispatchEvent(Fd),i.update(),r=s.NONE},this.update=function(){let L=new x,oe=new En().setFromUnitVectors(e.up,new x(0,1,0)),ve=oe.clone().invert(),de=new x,Ne=new En,at=new x,ut=2*Math.PI;return function(_e=null){let O=i.object.position;L.copy(O).sub(i.target),L.applyQuaternion(oe),a.setFromVector3(L),i.autoRotate&&r===s.NONE&&I(E(_e)),i.enableDamping?(a.theta+=l.theta*i.dampingFactor,a.phi+=l.phi*i.dampingFactor):(a.theta+=l.theta,a.phi+=l.phi);let me=i.minAzimuthAngle,ge=i.maxAzimuthAngle;isFinite(me)&&isFinite(ge)&&(me<-Math.PI?me+=ut:me>Math.PI&&(me-=ut),ge<-Math.PI?ge+=ut:ge>Math.PI&&(ge-=ut),me<=ge?a.theta=Math.max(me,Math.min(ge,a.theta)):a.theta=a.theta>(me+ge)/2?Math.max(me,a.theta):Math.min(ge,a.theta)),a.phi=Math.max(i.minPolarAngle,Math.min(i.maxPolarAngle,a.phi)),a.makeSafe(),i.enableDamping===!0?i.target.addScaledVector(h,i.dampingFactor):i.target.add(h),i.target.sub(i.cursor),i.target.clampLength(i.minTargetRadius,i.maxTargetRadius),i.target.add(i.cursor),i.zoomToCursor&&w||i.object.isOrthographicCamera?a.radius=$(a.radius):a.radius=$(a.radius*c),L.setFromSpherical(a),L.applyQuaternion(ve),O.copy(i.target).add(L),i.object.lookAt(i.target),i.enableDamping===!0?(l.theta*=1-i.dampingFactor,l.phi*=1-i.dampingFactor,h.multiplyScalar(1-i.dampingFactor)):(l.set(0,0,0),h.set(0,0,0));let Be=!1;if(i.zoomToCursor&&w){let Oe=null;if(i.object.isPerspectiveCamera){let dt=L.length();Oe=$(dt*c);let pt=dt-Oe;i.object.position.addScaledVector(M,pt),i.object.updateMatrixWorld()}else if(i.object.isOrthographicCamera){let dt=new x(C.x,C.y,0);dt.unproject(i.object),i.object.zoom=Math.max(i.minZoom,Math.min(i.maxZoom,i.object.zoom/c)),i.object.updateProjectionMatrix(),Be=!0;let pt=new x(C.x,C.y,0);pt.unproject(i.object),i.object.position.sub(pt).add(dt),i.object.updateMatrixWorld(),Oe=L.length()}else console.warn("WARNING: OrbitControls.js encountered an unknown camera type - zoom to cursor disabled."),i.zoomToCursor=!1;Oe!==null&&(this.screenSpacePanning?i.target.set(0,0,-1).transformDirection(i.object.matrix).multiplyScalar(Oe).add(i.object.position):(ll.origin.copy(i.object.position),ll.direction.set(0,0,-1).transformDirection(i.object.matrix),Math.abs(i.object.up.dot(ll.direction))<Ox?e.lookAt(i.target):(Bd.setFromNormalAndCoplanarPoint(i.object.up,i.target),ll.intersectPlane(Bd,i.target))))}else i.object.isOrthographicCamera&&(i.object.zoom=Math.max(i.minZoom,Math.min(i.maxZoom,i.object.zoom/c)),i.object.updateProjectionMatrix(),Be=!0);return c=1,w=!1,Be||de.distanceToSquared(i.object.position)>o||8*(1-Ne.dot(i.object.quaternion))>o||at.distanceToSquared(i.target)>0?(i.dispatchEvent(Fd),de.copy(i.object.position),Ne.copy(i.object.quaternion),at.copy(i.target),!0):!1}}(),this.dispose=function(){i.domElement.removeEventListener("contextmenu",Ae),i.domElement.removeEventListener("pointerdown",Te),i.domElement.removeEventListener("pointercancel",S),i.domElement.removeEventListener("wheel",se),i.domElement.removeEventListener("pointermove",R),i.domElement.removeEventListener("pointerup",S),i._domElementKeyEvents!==null&&(i._domElementKeyEvents.removeEventListener("keydown",ie),i._domElementKeyEvents=null)};let i=this,s={NONE:-1,ROTATE:0,DOLLY:1,PAN:2,TOUCH_ROTATE:3,TOUCH_PAN:4,TOUCH_DOLLY_PAN:5,TOUCH_DOLLY_ROTATE:6},r=s.NONE,o=1e-6,a=new ri,l=new ri,c=1,h=new x,f=new K,u=new K,d=new K,g=new K,y=new K,m=new K,p=new K,b=new K,_=new K,M=new x,C=new K,w=!1,T=[],z={};function E(L){return L!==null?2*Math.PI/60*i.autoRotateSpeed*L:2*Math.PI/60/60*i.autoRotateSpeed}function v(L){let oe=Math.abs(L)/(100*(window.devicePixelRatio|0));return Math.pow(.95,i.zoomSpeed*oe)}function I(L){l.theta-=L}function N(L){l.phi-=L}let G=function(){let L=new x;return function(ve,de){L.setFromMatrixColumn(de,0),L.multiplyScalar(-ve),h.add(L)}}(),D=function(){let L=new x;return function(ve,de){i.screenSpacePanning===!0?L.setFromMatrixColumn(de,1):(L.setFromMatrixColumn(de,0),L.crossVectors(i.object.up,L)),L.multiplyScalar(ve),h.add(L)}}(),k=function(){let L=new x;return function(ve,de){let Ne=i.domElement;if(i.object.isPerspectiveCamera){let at=i.object.position;L.copy(at).sub(i.target);let ut=L.length();ut*=Math.tan(i.object.fov/2*Math.PI/180),G(2*ve*ut/Ne.clientHeight,i.object.matrix),D(2*de*ut/Ne.clientHeight,i.object.matrix)}else i.object.isOrthographicCamera?(G(ve*(i.object.right-i.object.left)/i.object.zoom/Ne.clientWidth,i.object.matrix),D(de*(i.object.top-i.object.bottom)/i.object.zoom/Ne.clientHeight,i.object.matrix)):(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - pan disabled."),i.enablePan=!1)}}();function X(L){i.object.isPerspectiveCamera||i.object.isOrthographicCamera?c/=L:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),i.enableZoom=!1)}function te(L){i.object.isPerspectiveCamera||i.object.isOrthographicCamera?c*=L:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),i.enableZoom=!1)}function ee(L,oe){if(!i.zoomToCursor)return;w=!0;let ve=i.domElement.getBoundingClientRect(),de=L-ve.left,Ne=oe-ve.top,at=ve.width,ut=ve.height;C.x=de/at*2-1,C.y=-(Ne/ut)*2+1,M.set(C.x,C.y,1).unproject(i.object).sub(i.object.position).normalize()}function $(L){return Math.max(i.minDistance,Math.min(i.maxDistance,L))}function ae(L){f.set(L.clientX,L.clientY)}function he(L){ee(L.clientX,L.clientX),p.set(L.clientX,L.clientY)}function Ee(L){g.set(L.clientX,L.clientY)}function J(L){u.set(L.clientX,L.clientY),d.subVectors(u,f).multiplyScalar(i.rotateSpeed);let oe=i.domElement;I(2*Math.PI*d.x/oe.clientHeight),N(2*Math.PI*d.y/oe.clientHeight),f.copy(u),i.update()}function le(L){b.set(L.clientX,L.clientY),_.subVectors(b,p),_.y>0?X(v(_.y)):_.y<0&&te(v(_.y)),p.copy(b),i.update()}function Se(L){y.set(L.clientX,L.clientY),m.subVectors(y,g).multiplyScalar(i.panSpeed),k(m.x,m.y),g.copy(y),i.update()}function De(L){ee(L.clientX,L.clientY),L.deltaY<0?te(v(L.deltaY)):L.deltaY>0&&X(v(L.deltaY)),i.update()}function Ce(L){let oe=!1;switch(L.code){case i.keys.UP:L.ctrlKey||L.metaKey||L.shiftKey?N(2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):k(0,i.keyPanSpeed),oe=!0;break;case i.keys.BOTTOM:L.ctrlKey||L.metaKey||L.shiftKey?N(-2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):k(0,-i.keyPanSpeed),oe=!0;break;case i.keys.LEFT:L.ctrlKey||L.metaKey||L.shiftKey?I(2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):k(i.keyPanSpeed,0),oe=!0;break;case i.keys.RIGHT:L.ctrlKey||L.metaKey||L.shiftKey?I(-2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):k(-i.keyPanSpeed,0),oe=!0;break}oe&&(L.preventDefault(),i.update())}function ke(L){if(T.length===1)f.set(L.pageX,L.pageY);else{let oe=ot(L),ve=.5*(L.pageX+oe.x),de=.5*(L.pageY+oe.y);f.set(ve,de)}}function Ge(L){if(T.length===1)g.set(L.pageX,L.pageY);else{let oe=ot(L),ve=.5*(L.pageX+oe.x),de=.5*(L.pageY+oe.y);g.set(ve,de)}}function Ie(L){let oe=ot(L),ve=L.pageX-oe.x,de=L.pageY-oe.y,Ne=Math.sqrt(ve*ve+de*de);p.set(0,Ne)}function We(L){i.enableZoom&&Ie(L),i.enablePan&&Ge(L)}function U(L){i.enableZoom&&Ie(L),i.enableRotate&&ke(L)}function pe(L){if(T.length==1)u.set(L.pageX,L.pageY);else{let ve=ot(L),de=.5*(L.pageX+ve.x),Ne=.5*(L.pageY+ve.y);u.set(de,Ne)}d.subVectors(u,f).multiplyScalar(i.rotateSpeed);let oe=i.domElement;I(2*Math.PI*d.x/oe.clientHeight),N(2*Math.PI*d.y/oe.clientHeight),f.copy(u)}function j(L){if(T.length===1)y.set(L.pageX,L.pageY);else{let oe=ot(L),ve=.5*(L.pageX+oe.x),de=.5*(L.pageY+oe.y);y.set(ve,de)}m.subVectors(y,g).multiplyScalar(i.panSpeed),k(m.x,m.y),g.copy(y)}function fe(L){let oe=ot(L),ve=L.pageX-oe.x,de=L.pageY-oe.y,Ne=Math.sqrt(ve*ve+de*de);b.set(0,Ne),_.set(0,Math.pow(b.y/p.y,i.zoomSpeed)),X(_.y),p.copy(b);let at=(L.pageX+oe.x)*.5,ut=(L.pageY+oe.y)*.5;ee(at,ut)}function Q(L){i.enableZoom&&fe(L),i.enablePan&&j(L)}function Ue(L){i.enableZoom&&fe(L),i.enableRotate&&pe(L)}function Te(L){i.enabled!==!1&&(T.length===0&&(i.domElement.setPointerCapture(L.pointerId),i.domElement.addEventListener("pointermove",R),i.domElement.addEventListener("pointerup",S)),ze(L),L.pointerType==="touch"?Pe(L):V(L))}function R(L){i.enabled!==!1&&(L.pointerType==="touch"?be(L):ue(L))}function S(L){Ye(L),T.length===0&&(i.domElement.releasePointerCapture(L.pointerId),i.domElement.removeEventListener("pointermove",R),i.domElement.removeEventListener("pointerup",S)),i.dispatchEvent(zd),r=s.NONE}function V(L){let oe;switch(L.button){case 0:oe=i.mouseButtons.LEFT;break;case 1:oe=i.mouseButtons.MIDDLE;break;case 2:oe=i.mouseButtons.RIGHT;break;default:oe=-1}switch(oe){case Ps.DOLLY:if(i.enableZoom===!1)return;he(L),r=s.DOLLY;break;case Ps.ROTATE:if(L.ctrlKey||L.metaKey||L.shiftKey){if(i.enablePan===!1)return;Ee(L),r=s.PAN}else{if(i.enableRotate===!1)return;ae(L),r=s.ROTATE}break;case Ps.PAN:if(L.ctrlKey||L.metaKey||L.shiftKey){if(i.enableRotate===!1)return;ae(L),r=s.ROTATE}else{if(i.enablePan===!1)return;Ee(L),r=s.PAN}break;default:r=s.NONE}r!==s.NONE&&i.dispatchEvent(Fh)}function ue(L){switch(r){case s.ROTATE:if(i.enableRotate===!1)return;J(L);break;case s.DOLLY:if(i.enableZoom===!1)return;le(L);break;case s.PAN:if(i.enablePan===!1)return;Se(L);break}}function se(L){i.enabled===!1||i.enableZoom===!1||r!==s.NONE||(L.preventDefault(),i.dispatchEvent(Fh),De(L),i.dispatchEvent(zd))}function ie(L){i.enabled===!1||i.enablePan===!1||Ce(L)}function Pe(L){switch(re(L),T.length){case 1:switch(i.touches.ONE){case Is.ROTATE:if(i.enableRotate===!1)return;ke(L),r=s.TOUCH_ROTATE;break;case Is.PAN:if(i.enablePan===!1)return;Ge(L),r=s.TOUCH_PAN;break;default:r=s.NONE}break;case 2:switch(i.touches.TWO){case Is.DOLLY_PAN:if(i.enableZoom===!1&&i.enablePan===!1)return;We(L),r=s.TOUCH_DOLLY_PAN;break;case Is.DOLLY_ROTATE:if(i.enableZoom===!1&&i.enableRotate===!1)return;U(L),r=s.TOUCH_DOLLY_ROTATE;break;default:r=s.NONE}break;default:r=s.NONE}r!==s.NONE&&i.dispatchEvent(Fh)}function be(L){switch(re(L),r){case s.TOUCH_ROTATE:if(i.enableRotate===!1)return;pe(L),i.update();break;case s.TOUCH_PAN:if(i.enablePan===!1)return;j(L),i.update();break;case s.TOUCH_DOLLY_PAN:if(i.enableZoom===!1&&i.enablePan===!1)return;Q(L),i.update();break;case s.TOUCH_DOLLY_ROTATE:if(i.enableZoom===!1&&i.enableRotate===!1)return;Ue(L),i.update();break;default:r=s.NONE}}function Ae(L){i.enabled!==!1&&L.preventDefault()}function ze(L){T.push(L.pointerId)}function Ye(L){delete z[L.pointerId];for(let oe=0;oe<T.length;oe++)if(T[oe]==L.pointerId){T.splice(oe,1);return}}function re(L){let oe=z[L.pointerId];oe===void 0&&(oe=new K,z[L.pointerId]=oe),oe.set(L.pageX,L.pageY)}function ot(L){let oe=L.pointerId===T[0]?T[1]:T[0];return z[oe]}i.domElement.addEventListener("contextmenu",Ae),i.domElement.addEventListener("pointerdown",Te),i.domElement.addEventListener("pointercancel",S),i.domElement.addEventListener("wheel",se,{passive:!1}),this.update()}};var Mo=new x;function Wn(n,e,t,i,s,r){let o=2*Math.PI*s/4,a=Math.max(r-2*s,0),l=Math.PI/4;Mo.copy(e),Mo[i]=0,Mo.normalize();let c=.5*o/(o+a),h=1-Mo.angleTo(n)/l;return Math.sign(Mo[t])===1?h*c:a/(o+a)+c+c*(1-h)}var $e=class extends Vn{constructor(e=1,t=1,i=1,s=2,r=.1){if(s=s*2+1,r=Math.min(e/2,t/2,i/2,r),super(1,1,1,s,s,s),s===1)return;let o=this.toNonIndexed();this.index=null,this.attributes.position=o.attributes.position,this.attributes.normal=o.attributes.normal,this.attributes.uv=o.attributes.uv;let a=new x,l=new x,c=new x(e,t,i).divideScalar(2).subScalar(r),h=this.attributes.position.array,f=this.attributes.normal.array,u=this.attributes.uv.array,d=h.length/6,g=new x,y=.5/s;for(let m=0,p=0;m<h.length;m+=3,p+=2)switch(a.fromArray(h,m),l.copy(a),l.x-=Math.sign(l.x)*y,l.y-=Math.sign(l.y)*y,l.z-=Math.sign(l.z)*y,l.normalize(),h[m+0]=c.x*Math.sign(a.x)+l.x*r,h[m+1]=c.y*Math.sign(a.y)+l.y*r,h[m+2]=c.z*Math.sign(a.z)+l.z*r,f[m+0]=l.x,f[m+1]=l.y,f[m+2]=l.z,Math.floor(m/d)){case 0:g.set(1,0,0),u[p+0]=Wn(g,l,"z","y",r,i),u[p+1]=1-Wn(g,l,"y","z",r,t);break;case 1:g.set(-1,0,0),u[p+0]=1-Wn(g,l,"z","y",r,i),u[p+1]=1-Wn(g,l,"y","z",r,t);break;case 2:g.set(0,1,0),u[p+0]=1-Wn(g,l,"x","z",r,e),u[p+1]=Wn(g,l,"z","x",r,i);break;case 3:g.set(0,-1,0),u[p+0]=1-Wn(g,l,"x","z",r,e),u[p+1]=1-Wn(g,l,"z","x",r,i);break;case 4:g.set(0,0,1),u[p+0]=1-Wn(g,l,"x","y",r,e),u[p+1]=1-Wn(g,l,"y","x",r,t);break;case 5:g.set(0,0,-1),u[p+0]=Wn(g,l,"x","y",r,e),u[p+1]=1-Wn(g,l,"y","x",r,t);break}}};var hl=class extends _r{constructor(e=null){super();let t=new Vn;t.deleteAttribute("uv");let i=new ii({side:Xt}),s=new ii,r=5;e!==null&&e._useLegacyLights===!1&&(r=900);let o=new Cs(16777215,r,28,2);o.position.set(.418,16.199,.3),this.add(o);let a=new tt(t,i);a.position.set(-.757,13.219,.717),a.scale.set(31.713,28.305,28.591),this.add(a);let l=new tt(t,s);l.position.set(-10.906,2.009,1.846),l.rotation.set(0,-.195,0),l.scale.set(2.328,7.905,4.651),this.add(l);let c=new tt(t,s);c.position.set(-5.607,-.754,-.758),c.rotation.set(0,.994,0),c.scale.set(1.97,1.534,3.955),this.add(c);let h=new tt(t,s);h.position.set(6.167,.857,7.803),h.rotation.set(0,.561,0),h.scale.set(3.927,6.285,3.687),this.add(h);let f=new tt(t,s);f.position.set(-2.017,.018,6.124),f.rotation.set(0,.333,0),f.scale.set(2.002,4.566,2.064),this.add(f);let u=new tt(t,s);u.position.set(2.291,-.756,-2.621),u.rotation.set(0,-.286,0),u.scale.set(1.546,1.552,1.496),this.add(u);let d=new tt(t,s);d.position.set(-2.193,-.369,-5.547),d.rotation.set(0,.516,0),d.scale.set(3.875,3.487,2.986),this.add(d);let g=new tt(t,Sr(50));g.position.set(-16.116,14.37,8.208),g.scale.set(.1,2.428,2.739),this.add(g);let y=new tt(t,Sr(50));y.position.set(-16.109,18.021,-8.207),y.scale.set(.1,2.425,2.751),this.add(y);let m=new tt(t,Sr(17));m.position.set(14.904,12.198,-1.832),m.scale.set(.15,4.265,6.331),this.add(m);let p=new tt(t,Sr(43));p.position.set(-.462,8.89,14.52),p.scale.set(4.38,5.441,.088),this.add(p);let b=new tt(t,Sr(20));b.position.set(3.235,11.486,-12.541),b.scale.set(2.5,2,.1),this.add(b);let _=new tt(t,Sr(100));_.position.set(0,20,0),_.scale.set(1,.1,1),this.add(_)}dispose(){let e=new Set;this.traverse(t=>{t.isMesh&&(e.add(t.geometry),e.add(t.material))});for(let t of e)t.dispose()}};function Sr(n){let e=new qt;return e.color.setScalar(n),e}var ul={name:"CopyShader",uniforms:{tDiffuse:{value:null},opacity:{value:1}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform float opacity;

		uniform sampler2D tDiffuse;

		varying vec2 vUv;

		void main() {

			vec4 texel = texture2D( tDiffuse, vUv );
			gl_FragColor = opacity * texel;


		}`};var Un=class{constructor(){this.isPass=!0,this.enabled=!0,this.needsSwap=!0,this.clear=!1,this.renderToScreen=!1}setSize(){}render(){console.error("THREE.Pass: .render() must be implemented in derived pass.")}dispose(){}},Fx=new gr(-1,1,1,-1,0,1),zh=class extends At{constructor(){super(),this.setAttribute("position",new Ke([-1,3,0,-1,-1,0,3,-1,0],3)),this.setAttribute("uv",new Ke([0,2,0,0,2,0],2))}},zx=new zh,ts=class{constructor(e){this._mesh=new tt(zx,e)}dispose(){this._mesh.geometry.dispose()}render(e){e.render(this._mesh,Fx)}get material(){return this._mesh.material}set material(e){this._mesh.material=e}};var Tr=class extends Un{constructor(e,t){super(),this.textureID=t!==void 0?t:"tDiffuse",e instanceof Gt?(this.uniforms=e.uniforms,this.material=e):e&&(this.uniforms=es.clone(e.uniforms),this.material=new Gt({name:e.name!==void 0?e.name:"unspecified",defines:Object.assign({},e.defines),uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader})),this.fsQuad=new ts(this.material)}render(e,t,i){this.uniforms[this.textureID]&&(this.uniforms[this.textureID].value=i.texture),this.fsQuad.material=this.material,this.renderToScreen?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this.fsQuad.render(e))}dispose(){this.material.dispose(),this.fsQuad.dispose()}};var bo=class extends Un{constructor(e,t){super(),this.scene=e,this.camera=t,this.clear=!0,this.needsSwap=!1,this.inverse=!1}render(e,t,i){let s=e.getContext(),r=e.state;r.buffers.color.setMask(!1),r.buffers.depth.setMask(!1),r.buffers.color.setLocked(!0),r.buffers.depth.setLocked(!0);let o,a;this.inverse?(o=0,a=1):(o=1,a=0),r.buffers.stencil.setTest(!0),r.buffers.stencil.setOp(s.REPLACE,s.REPLACE,s.REPLACE),r.buffers.stencil.setFunc(s.ALWAYS,o,4294967295),r.buffers.stencil.setClear(a),r.buffers.stencil.setLocked(!0),e.setRenderTarget(i),this.clear&&e.clear(),e.render(this.scene,this.camera),e.setRenderTarget(t),this.clear&&e.clear(),e.render(this.scene,this.camera),r.buffers.color.setLocked(!1),r.buffers.depth.setLocked(!1),r.buffers.color.setMask(!0),r.buffers.depth.setMask(!0),r.buffers.stencil.setLocked(!1),r.buffers.stencil.setFunc(s.EQUAL,1,4294967295),r.buffers.stencil.setOp(s.KEEP,s.KEEP,s.KEEP),r.buffers.stencil.setLocked(!0)}},fl=class extends Un{constructor(){super(),this.needsSwap=!1}render(e){e.state.buffers.stencil.setLocked(!1),e.state.buffers.stencil.setTest(!1)}};var Eo=class{constructor(e,t){if(this.renderer=e,this._pixelRatio=e.getPixelRatio(),t===void 0){let i=e.getSize(new K);this._width=i.width,this._height=i.height,t=new Qt(this._width*this._pixelRatio,this._height*this._pixelRatio,{type:Dn}),t.texture.name="EffectComposer.rt1"}else this._width=t.width,this._height=t.height;this.renderTarget1=t,this.renderTarget2=t.clone(),this.renderTarget2.texture.name="EffectComposer.rt2",this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2,this.renderToScreen=!0,this.passes=[],this.copyPass=new Tr(ul),this.copyPass.material.blending=ui,this.clock=new tl}swapBuffers(){let e=this.readBuffer;this.readBuffer=this.writeBuffer,this.writeBuffer=e}addPass(e){this.passes.push(e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}insertPass(e,t){this.passes.splice(t,0,e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}removePass(e){let t=this.passes.indexOf(e);t!==-1&&this.passes.splice(t,1)}isLastEnabledPass(e){for(let t=e+1;t<this.passes.length;t++)if(this.passes[t].enabled)return!1;return!0}render(e){e===void 0&&(e=this.clock.getDelta());let t=this.renderer.getRenderTarget(),i=!1;for(let s=0,r=this.passes.length;s<r;s++){let o=this.passes[s];if(o.enabled!==!1){if(o.renderToScreen=this.renderToScreen&&this.isLastEnabledPass(s),o.render(this.renderer,this.writeBuffer,this.readBuffer,e,i),o.needsSwap){if(i){let a=this.renderer.getContext(),l=this.renderer.state.buffers.stencil;l.setFunc(a.NOTEQUAL,1,4294967295),this.copyPass.render(this.renderer,this.writeBuffer,this.readBuffer,e),l.setFunc(a.EQUAL,1,4294967295)}this.swapBuffers()}bo!==void 0&&(o instanceof bo?i=!0:o instanceof fl&&(i=!1))}}this.renderer.setRenderTarget(t)}reset(e){if(e===void 0){let t=this.renderer.getSize(new K);this._pixelRatio=this.renderer.getPixelRatio(),this._width=t.width,this._height=t.height,e=this.renderTarget1.clone(),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.renderTarget1=e,this.renderTarget2=e.clone(),this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2}setSize(e,t){this._width=e,this._height=t;let i=this._width*this._pixelRatio,s=this._height*this._pixelRatio;this.renderTarget1.setSize(i,s),this.renderTarget2.setSize(i,s);for(let r=0;r<this.passes.length;r++)this.passes[r].setSize(i,s)}setPixelRatio(e){this._pixelRatio=e,this.setSize(this._width,this._height)}dispose(){this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.copyPass.dispose()}};var So=class extends Un{constructor(e,t,i=null,s=null,r=null){super(),this.scene=e,this.camera=t,this.overrideMaterial=i,this.clearColor=s,this.clearAlpha=r,this.clear=!0,this.clearDepth=!1,this.needsSwap=!1,this._oldClearColor=new ye}render(e,t,i){let s=e.autoClear;e.autoClear=!1;let r,o;this.overrideMaterial!==null&&(o=this.scene.overrideMaterial,this.scene.overrideMaterial=this.overrideMaterial),this.clearColor!==null&&(e.getClearColor(this._oldClearColor),e.setClearColor(this.clearColor)),this.clearAlpha!==null&&(r=e.getClearAlpha(),e.setClearAlpha(this.clearAlpha)),this.clearDepth==!0&&e.clearDepth(),e.setRenderTarget(this.renderToScreen?null:i),this.clear===!0&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),e.render(this.scene,this.camera),this.clearColor!==null&&e.setClearColor(this._oldClearColor),this.clearAlpha!==null&&e.setClearAlpha(r),this.overrideMaterial!==null&&(this.scene.overrideMaterial=o),e.autoClear=s}};var kd={name:"LuminosityHighPassShader",shaderID:"luminosityHighPass",uniforms:{tDiffuse:{value:null},luminosityThreshold:{value:1},smoothWidth:{value:1},defaultColor:{value:new ye(0)},defaultOpacity:{value:0}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform sampler2D tDiffuse;
		uniform vec3 defaultColor;
		uniform float defaultOpacity;
		uniform float luminosityThreshold;
		uniform float smoothWidth;

		varying vec2 vUv;

		void main() {

			vec4 texel = texture2D( tDiffuse, vUv );

			vec3 luma = vec3( 0.299, 0.587, 0.114 );

			float v = dot( texel.xyz, luma );

			vec4 outputColor = vec4( defaultColor.rgb, defaultOpacity );

			float alpha = smoothstep( luminosityThreshold, luminosityThreshold + smoothWidth, v );

			gl_FragColor = mix( outputColor, texel, alpha );

		}`};var wr=class n extends Un{constructor(e,t,i,s){super(),this.strength=t!==void 0?t:1,this.radius=i,this.threshold=s,this.resolution=e!==void 0?new K(e.x,e.y):new K(256,256),this.clearColor=new ye(0,0,0),this.renderTargetsHorizontal=[],this.renderTargetsVertical=[],this.nMips=5;let r=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);this.renderTargetBright=new Qt(r,o,{type:Dn}),this.renderTargetBright.texture.name="UnrealBloomPass.bright",this.renderTargetBright.texture.generateMipmaps=!1;for(let f=0;f<this.nMips;f++){let u=new Qt(r,o,{type:Dn});u.texture.name="UnrealBloomPass.h"+f,u.texture.generateMipmaps=!1,this.renderTargetsHorizontal.push(u);let d=new Qt(r,o,{type:Dn});d.texture.name="UnrealBloomPass.v"+f,d.texture.generateMipmaps=!1,this.renderTargetsVertical.push(d),r=Math.round(r/2),o=Math.round(o/2)}let a=kd;this.highPassUniforms=es.clone(a.uniforms),this.highPassUniforms.luminosityThreshold.value=s,this.highPassUniforms.smoothWidth.value=.01,this.materialHighPassFilter=new Gt({uniforms:this.highPassUniforms,vertexShader:a.vertexShader,fragmentShader:a.fragmentShader}),this.separableBlurMaterials=[];let l=[3,5,7,9,11];r=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);for(let f=0;f<this.nMips;f++)this.separableBlurMaterials.push(this.getSeperableBlurMaterial(l[f])),this.separableBlurMaterials[f].uniforms.invSize.value=new K(1/r,1/o),r=Math.round(r/2),o=Math.round(o/2);this.compositeMaterial=this.getCompositeMaterial(this.nMips),this.compositeMaterial.uniforms.blurTexture1.value=this.renderTargetsVertical[0].texture,this.compositeMaterial.uniforms.blurTexture2.value=this.renderTargetsVertical[1].texture,this.compositeMaterial.uniforms.blurTexture3.value=this.renderTargetsVertical[2].texture,this.compositeMaterial.uniforms.blurTexture4.value=this.renderTargetsVertical[3].texture,this.compositeMaterial.uniforms.blurTexture5.value=this.renderTargetsVertical[4].texture,this.compositeMaterial.uniforms.bloomStrength.value=t,this.compositeMaterial.uniforms.bloomRadius.value=.1;let c=[1,.8,.6,.4,.2];this.compositeMaterial.uniforms.bloomFactors.value=c,this.bloomTintColors=[new x(1,1,1),new x(1,1,1),new x(1,1,1),new x(1,1,1),new x(1,1,1)],this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors;let h=ul;this.copyUniforms=es.clone(h.uniforms),this.blendMaterial=new Gt({uniforms:this.copyUniforms,vertexShader:h.vertexShader,fragmentShader:h.fragmentShader,blending:Ci,depthTest:!1,depthWrite:!1,transparent:!0}),this.enabled=!0,this.needsSwap=!1,this._oldClearColor=new ye,this.oldClearAlpha=1,this.basic=new qt,this.fsQuad=new ts(null)}dispose(){for(let e=0;e<this.renderTargetsHorizontal.length;e++)this.renderTargetsHorizontal[e].dispose();for(let e=0;e<this.renderTargetsVertical.length;e++)this.renderTargetsVertical[e].dispose();this.renderTargetBright.dispose();for(let e=0;e<this.separableBlurMaterials.length;e++)this.separableBlurMaterials[e].dispose();this.compositeMaterial.dispose(),this.blendMaterial.dispose(),this.basic.dispose(),this.fsQuad.dispose()}setSize(e,t){let i=Math.round(e/2),s=Math.round(t/2);this.renderTargetBright.setSize(i,s);for(let r=0;r<this.nMips;r++)this.renderTargetsHorizontal[r].setSize(i,s),this.renderTargetsVertical[r].setSize(i,s),this.separableBlurMaterials[r].uniforms.invSize.value=new K(1/i,1/s),i=Math.round(i/2),s=Math.round(s/2)}render(e,t,i,s,r){e.getClearColor(this._oldClearColor),this.oldClearAlpha=e.getClearAlpha();let o=e.autoClear;e.autoClear=!1,e.setClearColor(this.clearColor,0),r&&e.state.buffers.stencil.setTest(!1),this.renderToScreen&&(this.fsQuad.material=this.basic,this.basic.map=i.texture,e.setRenderTarget(null),e.clear(),this.fsQuad.render(e)),this.highPassUniforms.tDiffuse.value=i.texture,this.highPassUniforms.luminosityThreshold.value=this.threshold,this.fsQuad.material=this.materialHighPassFilter,e.setRenderTarget(this.renderTargetBright),e.clear(),this.fsQuad.render(e);let a=this.renderTargetBright;for(let l=0;l<this.nMips;l++)this.fsQuad.material=this.separableBlurMaterials[l],this.separableBlurMaterials[l].uniforms.colorTexture.value=a.texture,this.separableBlurMaterials[l].uniforms.direction.value=n.BlurDirectionX,e.setRenderTarget(this.renderTargetsHorizontal[l]),e.clear(),this.fsQuad.render(e),this.separableBlurMaterials[l].uniforms.colorTexture.value=this.renderTargetsHorizontal[l].texture,this.separableBlurMaterials[l].uniforms.direction.value=n.BlurDirectionY,e.setRenderTarget(this.renderTargetsVertical[l]),e.clear(),this.fsQuad.render(e),a=this.renderTargetsVertical[l];this.fsQuad.material=this.compositeMaterial,this.compositeMaterial.uniforms.bloomStrength.value=this.strength,this.compositeMaterial.uniforms.bloomRadius.value=this.radius,this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,e.setRenderTarget(this.renderTargetsHorizontal[0]),e.clear(),this.fsQuad.render(e),this.fsQuad.material=this.blendMaterial,this.copyUniforms.tDiffuse.value=this.renderTargetsHorizontal[0].texture,r&&e.state.buffers.stencil.setTest(!0),this.renderToScreen?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(i),this.fsQuad.render(e)),e.setClearColor(this._oldClearColor,this.oldClearAlpha),e.autoClear=o}getSeperableBlurMaterial(e){let t=[];for(let i=0;i<e;i++)t.push(.39894*Math.exp(-.5*i*i/(e*e))/e);return new Gt({defines:{KERNEL_RADIUS:e},uniforms:{colorTexture:{value:null},invSize:{value:new K(.5,.5)},direction:{value:new K(.5,.5)},gaussianCoefficients:{value:t}},vertexShader:`varying vec2 vUv;
				void main() {
					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
				}`,fragmentShader:`#include <common>
				varying vec2 vUv;
				uniform sampler2D colorTexture;
				uniform vec2 invSize;
				uniform vec2 direction;
				uniform float gaussianCoefficients[KERNEL_RADIUS];

				void main() {
					float weightSum = gaussianCoefficients[0];
					vec3 diffuseSum = texture2D( colorTexture, vUv ).rgb * weightSum;
					for( int i = 1; i < KERNEL_RADIUS; i ++ ) {
						float x = float(i);
						float w = gaussianCoefficients[i];
						vec2 uvOffset = direction * invSize * x;
						vec3 sample1 = texture2D( colorTexture, vUv + uvOffset ).rgb;
						vec3 sample2 = texture2D( colorTexture, vUv - uvOffset ).rgb;
						diffuseSum += (sample1 + sample2) * w;
						weightSum += 2.0 * w;
					}
					gl_FragColor = vec4(diffuseSum/weightSum, 1.0);
				}`})}getCompositeMaterial(e){return new Gt({defines:{NUM_MIPS:e},uniforms:{blurTexture1:{value:null},blurTexture2:{value:null},blurTexture3:{value:null},blurTexture4:{value:null},blurTexture5:{value:null},bloomStrength:{value:1},bloomFactors:{value:null},bloomTintColors:{value:null},bloomRadius:{value:0}},vertexShader:`varying vec2 vUv;
				void main() {
					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
				}`,fragmentShader:`varying vec2 vUv;
				uniform sampler2D blurTexture1;
				uniform sampler2D blurTexture2;
				uniform sampler2D blurTexture3;
				uniform sampler2D blurTexture4;
				uniform sampler2D blurTexture5;
				uniform float bloomStrength;
				uniform float bloomRadius;
				uniform float bloomFactors[NUM_MIPS];
				uniform vec3 bloomTintColors[NUM_MIPS];

				float lerpBloomFactor(const in float factor) {
					float mirrorFactor = 1.2 - factor;
					return mix(factor, mirrorFactor, bloomRadius);
				}

				void main() {
					gl_FragColor = bloomStrength * ( lerpBloomFactor(bloomFactors[0]) * vec4(bloomTintColors[0], 1.0) * texture2D(blurTexture1, vUv) +
						lerpBloomFactor(bloomFactors[1]) * vec4(bloomTintColors[1], 1.0) * texture2D(blurTexture2, vUv) +
						lerpBloomFactor(bloomFactors[2]) * vec4(bloomTintColors[2], 1.0) * texture2D(blurTexture3, vUv) +
						lerpBloomFactor(bloomFactors[3]) * vec4(bloomTintColors[3], 1.0) * texture2D(blurTexture4, vUv) +
						lerpBloomFactor(bloomFactors[4]) * vec4(bloomTintColors[4], 1.0) * texture2D(blurTexture5, vUv) );
				}`})}};wr.BlurDirectionX=new K(1,0);wr.BlurDirectionY=new K(0,1);var Hd={name:"OutputShader",uniforms:{tDiffuse:{value:null},toneMappingExposure:{value:1}},vertexShader:`
		precision highp float;

		uniform mat4 modelViewMatrix;
		uniform mat4 projectionMatrix;

		attribute vec3 position;
		attribute vec2 uv;

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`
	
		precision highp float;

		uniform sampler2D tDiffuse;

		#include <tonemapping_pars_fragment>
		#include <colorspace_pars_fragment>

		varying vec2 vUv;

		void main() {

			gl_FragColor = texture2D( tDiffuse, vUv );

			// tone mapping

			#ifdef LINEAR_TONE_MAPPING

				gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );

			#elif defined( REINHARD_TONE_MAPPING )

				gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );

			#elif defined( CINEON_TONE_MAPPING )

				gl_FragColor.rgb = OptimizedCineonToneMapping( gl_FragColor.rgb );

			#elif defined( ACES_FILMIC_TONE_MAPPING )

				gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );

			#elif defined( AGX_TONE_MAPPING )

				gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );

			#endif

			// color space

			#ifdef SRGB_TRANSFER

				gl_FragColor = sRGBTransferOETF( gl_FragColor );

			#endif

		}`};var dl=class extends Un{constructor(){super();let e=Hd;this.uniforms=es.clone(e.uniforms),this.material=new ja({name:e.name,uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader}),this.fsQuad=new ts(this.material),this._outputColorSpace=null,this._toneMapping=null}render(e,t,i){this.uniforms.tDiffuse.value=i.texture,this.uniforms.toneMappingExposure.value=e.toneMappingExposure,(this._outputColorSpace!==e.outputColorSpace||this._toneMapping!==e.toneMapping)&&(this._outputColorSpace=e.outputColorSpace,this._toneMapping=e.toneMapping,this.material.defines={},gt.getTransfer(this._outputColorSpace)===Et&&(this.material.defines.SRGB_TRANSFER=""),this._toneMapping===wh?this.material.defines.LINEAR_TONE_MAPPING="":this._toneMapping===Ah?this.material.defines.REINHARD_TONE_MAPPING="":this._toneMapping===Rh?this.material.defines.CINEON_TONE_MAPPING="":this._toneMapping===xo?this.material.defines.ACES_FILMIC_TONE_MAPPING="":this._toneMapping===Ch&&(this.material.defines.AGX_TONE_MAPPING=""),this.material.needsUpdate=!0),this.renderToScreen===!0?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this.fsQuad.render(e))}dispose(){this.material.dispose(),this.fsQuad.dispose()}};window.__stashBooted=!0;var fp=n=>document.querySelector(n),Vr=(n,e)=>{let t={type:n,...e||{}};try{window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(t))}catch{}try{typeof window.onStashEvent=="function"&&window.onStashEvent(t)}catch{}};var Wt=(n,e,t)=>Math.max(e,Math.min(t,n)),sn=(n,e,t)=>n+(e-n)*t,bt=(n,e,t,i)=>sn(n,e,1-Math.exp(-t*i)),Me=(n,e)=>n+Math.random()*(e-n),_l=n=>n[Math.floor(Math.random()*n.length)],vl=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches,wl=[{id:"cloud",name:"Cloud",shell:"#eef2f7",shade:"#c3ccd9",price:0},{id:"mint",name:"Mint",shell:"#c6f6dd",shade:"#7fd6ad",price:0},{id:"peach",name:"Peach",shell:"#fed7aa",shade:"#f0a46a",price:0},{id:"blush",name:"Blush",shell:"#fbcfe8",shade:"#e79cc4",price:0},{id:"lilac",name:"Lilac",shell:"#ddd6fe",shade:"#a99bf0",price:0},{id:"sky",name:"Sky",shell:"#bae6fd",shade:"#7cc4ec",price:0},{id:"lemon",name:"Lemon",shell:"#fef08a",shade:"#dcc548",price:0},{id:"coral",name:"Coral",shell:"#fecaca",shade:"#ee8f8f",price:0},{id:"graphite",name:"Graphite",shell:"#64748b",shade:"#3f4b5e",price:120},{id:"cherry",name:"Cherry",shell:"#fb7185",shade:"#be123c",price:150},{id:"ocean",name:"Ocean",shell:"#60a5fa",shade:"#1d4ed8",price:150},{id:"gold",name:"Gold",shell:"#fcd34d",shade:"#c08a0c",price:250,metal:!0},{id:"black",name:"Black",shell:"#23272f",shade:"#121419",price:150,gloss:!0}],Or=[{id:"green",name:"Green",hex:"#34d399",price:0},{id:"blue",name:"Blue",hex:"#60a5fa",price:0},{id:"pink",name:"Pink",hex:"#f472b6",price:0},{id:"white",name:"White",hex:"#f1f5f9",price:0},{id:"teal",name:"Teal",hex:"#2dd4bf",price:60},{id:"cyan",name:"Cyan",hex:"#22d3ee",price:60},{id:"purple",name:"Purple",hex:"#a78bfa",price:60},{id:"lime",name:"Lime",hex:"#a3e635",price:60}],ou=[{id:"dots",name:"Dots",price:0},{id:"big",name:"Big eyes",price:0},{id:"cat",name:"Cat",price:0},{id:"sunny",name:"Sunny",price:0},{id:"robot",name:"Robot",price:0},{id:"calm",name:"Calm",price:0},{id:"wink",name:"Wink",price:80},{id:"smirk",name:"Smirk",price:80},{id:"tongue",name:"Cheeky",price:80},{id:"kawaii",name:"Squee",price:90},{id:"shy",name:"Shy",price:90},{id:"heart",name:"Heart eyes",price:100},{id:"star",name:"Star eyes",price:100},{id:"sparkle",name:"Sparkle",price:120},{id:"pixel",name:"Pixel",price:120},{id:"money",name:"Money eyes",price:150}],Ol=[["hat","Hats"],["top","Tops"],["neck","Neck"],["hand","Hand"],["back","Back"],["bag","Bags"],["glasses","Glasses"],["watch","Watches"]],au={hat:[{id:"bow",name:"Bow",price:60},{id:"beanie",name:"Beanie",price:80},{id:"cap",name:"Cap",price:100},{id:"bucket",name:"Bucket hat",price:120},{id:"headphones",name:"Headphones",price:150},{id:"crown",name:"Crown",price:600},{id:"party",name:"Party hat",price:70},{id:"beret",name:"Beret",price:90},{id:"chef",name:"Chef hat",price:110},{id:"tophat",name:"Top hat",price:140},{id:"flowercrown",name:"Flower crown",price:160}],top:[{id:"tee",name:"Coin tee",price:60},{id:"stripes",name:"Stripes",price:90},{id:"hawaiian",name:"Hawaiian",price:120},{id:"hoodie",name:"Hoodie",price:150},{id:"varsity",name:"Varsity",price:200},{id:"suit",name:"Suit",price:250},{id:"tiedye",name:"Tie-dye",price:110},{id:"football",name:"Football shirt",price:140},{id:"denim",name:"Denim jacket",price:180},{id:"puffer",name:"Puffer jacket",price:220}],neck:[{id:"bowtie",name:"Bow tie",price:50},{id:"scarf",name:"Scarf",price:100},{id:"chain",name:"Gold chain",price:180},{id:"chain67",name:"67 chain",price:67},{id:"bandana",name:"Bandana",price:70},{id:"medal",name:"Gold medal",price:120},{id:"pearls",name:"Pearls",price:160}],hand:[{id:"matcha",name:"Iced matcha",price:90},{id:"boba",name:"Boba tea",price:90},{id:"coin",name:"Gold coin",price:50},{id:"balloon",name:"Balloon",price:70},{id:"receipt",name:"Receipt",price:40},{id:"icecream",name:"Ice cream",price:60},{id:"coffee",name:"Coffee",price:80},{id:"piggy",name:"Piggy bank",price:100},{id:"phone",name:"Phone",price:130}],back:[{id:"backpack",name:"Backpack",price:150},{id:"cape",name:"Cape",price:300},{id:"wings",name:"Wings",price:350},{id:"jetpack",name:"Jetpack",price:400},{id:"skateboard",name:"Skateboard",price:220},{id:"guitar",name:"Guitar",price:280}],bag:[{id:"bumbag",name:"Bum bag",price:90},{id:"crossbody",name:"Crossbody",price:120},{id:"moneysack",name:"Money sack",price:200},{id:"tote",name:"Tote bag",price:100}],glasses:[{id:"round",name:"Round specs",price:90},{id:"star",name:"Star specs",price:120},{id:"shades",name:"Shades",price:150},{id:"visor",name:"Cyber visor",price:200},{id:"hearts",name:"Heart specs",price:110},{id:"goggles",name:"Ski goggles",price:170}],watch:[{id:"sport",name:"Sport",price:80},{id:"classic",name:"Classic",price:120},{id:"smart",name:"Smart",price:150},{id:"diamond",name:"Diamond",price:500},{id:"beads",name:"Bead bracelet",price:60},{id:"fitband",name:"Fitness band",price:160}]},dp=new Set(["hat","glasses"]),pp=new Set(["beanie","cap","bucket","headphones","tophat","beret","chef"]),xl=["baby","kid","teen","grown"],Bx=["ok","low","glitch","critical","dead"];var mp={baby:.84,kid:.88,teen:.96,grown:1.04},To={shell:"#a8b0bc",shade:"#7c8594"},lu={hat:null,top:null,neck:null,hand:null,back:null,bag:null,glasses:null,watch:null},kx={colour:"cloud",led:"green",face:"dots",wear:{...lu}},Z={...kx,wear:{...lu},stage:"baby",life:"ok",mood:"happy"},Fn=()=>xl.includes(Z.stage)?Z.stage:"baby";var Vd=()=>["low","glitch","critical"].includes(Z.life),Fr=()=>(Or.find(n=>n.id===Z.led)||Or[0]).hex,cu=()=>wl.find(n=>n.id===Z.colour)||wl[0],$n=fp("#c"),hu=fp("#stage"),pn;try{pn=new co({canvas:$n,antialias:!0,alpha:!0,powerPreference:"high-performance"})}catch(n){throw Vr("error",{reason:"no_webgl"}),n}pn.setPixelRatio(Math.min(window.devicePixelRatio||1,2));pn.toneMapping=xo;pn.toneMappingExposure=.86;pn.shadowMap.enabled=!0;pn.shadowMap.type=Th;var vt=new _r,Hx=new yr(pn);vt.environment=Hx.fromScene(new hl,.04).texture;var Gd=(n,e,t)=>{let i=document.createElement("canvas");i.width=64,i.height=256;let s=i.getContext("2d"),r=s.createRadialGradient(32,100,0,32,110,190);r.addColorStop(0,n),r.addColorStop(.48,e),r.addColorStop(1,t),s.fillStyle=r,s.fillRect(0,0,64,256);let o=new Ts(i);return o.colorSpace=zt,o},Kh={live:Gd("#2a3f66","#182644","#0f182b"),dead:Gd("#323b4b","#1e2430","#10141b")};vt.background=Kh.live;var Jt=new hn(34,1,.1,60);Jt.position.set(.9,1.3,5);var On=null,Nn=null,Wd=null,Vx=new qt({color:0}),Gx=new vr({color:0}),Bh=new Map,Wx=n=>{let e=n.material;return!e||Array.isArray(e)?!1:e===Hl?!0:!!(e.emissive&&(e.emissiveIntensity||0)*Math.max(e.emissive.r,e.emissive.g,e.emissive.b)>.9)};try{let n=()=>new Qt(1,1,{type:Dn,samples:4});Nn=new Eo(pn,n()),Nn.renderToScreen=!1,Nn.addPass(new So(vt,Jt)),Wd=new wr(new K(256,256),.55,.3,.32),Nn.addPass(Wd);let e=new Tr(new Gt({uniforms:{baseTexture:{value:null},bloomTexture:{value:Nn.renderTarget2.texture}},vertexShader:"varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",fragmentShader:"uniform sampler2D baseTexture; uniform sampler2D bloomTexture; varying vec2 vUv; void main() { gl_FragColor = texture2D(baseTexture, vUv) + vec4(texture2D(bloomTexture, vUv).rgb, 0.0); }"}),"baseTexture");e.needsSwap=!0,On=new Eo(pn,n()),On.addPass(new So(vt,Jt)),On.addPass(e),On.addPass(new dl)}catch{On=null,Nn=null}var Ls={frames:0,time:0,checked:!1},Al=()=>{if(!On||!Nn){pn.render(vt,Jt);return}let n=vt.background;vt.background=null,vt.traverse(e=>{(e.isMesh&&!Wx(e)||e.isLine)&&(Bh.set(e,e.material),e.material=e.isLine?Gx:Vx)}),Nn.render(),Bh.forEach((e,t)=>{t.material=e}),Bh.clear(),vt.background=n,On.render()},Ot=new cl(Jt,$n);Ot.enableDamping=!0;Ot.dampingFactor=.08;Ot.enablePan=!1;Ot.rotateSpeed=.75;Ot.zoomSpeed=.8;Ot.minPolarAngle=.28;Ot.maxPolarAngle=Math.PI*.54;Ot.target.set(0,.9,0);var $h=new Qa(14543103,1712952,.85);vt.add($h);var Bi=new br(16774890,2.3);Bi.position.set(2.4,4.2,3.2);Bi.castShadow=!0;Bi.shadow.mapSize.set(2048,2048);Object.assign(Bi.shadow.camera,{left:-2.2,right:2.2,top:3.2,bottom:-1.2,near:.5,far:14});Bi.shadow.bias=-4e-4;Bi.shadow.normalBias=.025;vt.add(Bi);var Uo=new br(8246268,1.7);Uo.position.set(-3,2.6,-3.2);vt.add(Uo);var gp=new br(12891645,.5);gp.position.set(-3,1.2,2.5);vt.add(gp);function ht(n,e,t,i={}){let s=document.createElement("canvas");s.width=n,s.height=e;let r=s.getContext("2d");t(r,n,e);let o=new Ts(s);return o.colorSpace=i.linear?bn:zt,o.anisotropy=4,i.repeat&&(o.wrapS=o.wrapT=so,o.repeat.set(i.repeat[0],i.repeat[1])),o}function Fl(n){return(e,t,i)=>{let s=e.createRadialGradient(t/2,i/2,0,t/2,i/2,t/2);n.forEach(([r,o])=>s.addColorStop(r,o)),e.fillStyle=s,e.fillRect(0,0,t,i)}}var Xx=new qt({map:ht(256,256,Fl([[0,"rgba(148,170,210,0.20)"],[.55,"rgba(120,140,180,0.08)"],[1,"rgba(0,0,0,0)"]])),transparent:!0,depthWrite:!1}),yp=new tt(new Di(2.6,64),Xx);yp.rotation.x=-Math.PI/2;vt.add(yp);var _p=new qt({color:3462041,transparent:!0,opacity:.16,depthWrite:!1}),uu=new tt(new Ka(1.62,1.645,96),_p);uu.rotation.x=-Math.PI/2;uu.position.y=.003;vt.add(uu);var zl=new tt(new fn(7,7),new $a({opacity:.3}));zl.rotation.x=-Math.PI/2;zl.position.y=.002;zl.receiveShadow=!0;vt.add(zl);var Bl=new tt(new fn(1.7,1.7),new qt({map:ht(128,128,Fl([[0,"rgba(2,6,14,0.75)"],[.5,"rgba(2,6,14,0.3)"],[1,"rgba(2,6,14,0)"]])),transparent:!0,depthWrite:!1}));Bl.rotation.x=-Math.PI/2;Bl.position.y=.004;vt.add(Bl);var is=(n,e={})=>new Ve({color:n,roughness:.42,metalness:0,clearcoat:.6,clearcoatRoughness:.28,...e}),Le={shell:is("#eef2f7",{sheen:.4,sheenColor:new ye("#ffffff"),sheenRoughness:.6}),shade:is("#c3ccd9",{roughness:.5}),sleeve:is("#eef2f7"),fore:is("#eef2f7"),leg:is("#c3ccd9",{roughness:.5}),dark:is("#0b1220",{roughness:.25,clearcoat:1}),led:new ii({color:0,emissive:new ye("#34d399"),emissiveIntensity:2.4,roughness:.3}),gold:new Ve({color:"#f5c542",metalness:1,roughness:.2,clearcoat:.5}),silver:new Ve({color:"#eef2f7",metalness:1,roughness:.14,clearcoat:.6}),glass:new Ve({color:"#ffffff",roughness:.05,metalness:0,transparent:!0,opacity:.28,clearcoat:1,side:mt,depthWrite:!1})},kh=new Map,ne=(n,e)=>{let t=n+JSON.stringify(e||{});return kh.has(t)||kh.set(t,is(n,e)),kh.get(t)},qx=(n,e=2)=>new ii({color:0,emissive:new ye(n),emissiveIntensity:e});function F(n,e,t,i){let s=new tt(n,e);return s.castShadow=!0,s.receiveShadow=!0,i&&(s.userData.part=i),t&&t.add(s),s}var ce=(n,e=0,t=0,i=0)=>{let s=new Yi;return s.position.set(e,t,i),n&&n.add(s),s};function zs(n,e,t,i){let s=n[0]-e,r=n[1]-e,o=n[2]-e,a=Math.max(Math.abs(t)-s,0),l=Math.max(Math.abs(i)-r,0),c=a*a+l*l;return c>=e*e?o:o+Math.sqrt(e*e-c)}function Us(n,e,t,i,s,r,o,a=44,l=30){let c=new fn(n,e,a,l),h=c.attributes.position;for(let f=0;f<h.count;f++){let u=h.getX(f)+t,d=h.getY(f)+i;h.setXYZ(f,u,d,zs(s,r,u,d)+o)}return c.computeVertexNormals(),c}var _i=[.64,.54,.5],Jn=.4,fu=[.56,.54,.49],kl=.48,Rn=[.4,.3,.31],rn=.24,ai=.48,Rl=.3,du=512,vp=348,Go=document.createElement("canvas");Go.width=du;Go.height=vp;var Yx=Go.getContext("2d"),Oo=new Ts(Go);Oo.colorSpace=zt;Oo.anisotropy=8;var Hl=new Ve({color:16777215,map:Oo,emissive:16777215,emissiveMap:Oo,emissiveIntensity:1.3,roughness:.16,metalness:0,clearcoat:1,clearcoatRoughness:.05,alphaTest:.5});function Tn(n,e,t,i,s,r){n.beginPath(),n.moveTo(e+r,t),n.arcTo(e+i,t,e+i,t+s,r),n.arcTo(e+i,t+s,e,t+s,r),n.arcTo(e,t+s,e,t,r),n.arcTo(e,t,e+i,t,r),n.closePath()}function Wo(n,e,t,i){let s=e/du;n.save(),n.setTransform(1,0,0,1,0,0),n.clearRect(0,0,e,t),Tn(n,0,0,e,t,t*.44),n.fillStyle=i.expr==="off"?"#070b13":"#0b1220",n.fill(),n.clip();let r=n.createRadialGradient(e*.38,t*.3,4,e*.5,t*.5,e*.62);if(r.addColorStop(0,"rgba(120,160,255,0.06)"),r.addColorStop(1,"rgba(0,0,0,0.3)"),n.fillStyle=r,n.fillRect(0,0,e,t),n.save(),i.crt){let v=Math.max(.015,1-i.crt*1.25),I=i.crt>.8?Math.max(.02,1-(i.crt-.8)*5):1;n.translate(e/2,t/2),n.scale(I,v),n.translate(-e/2,-t/2)}let o=i.col,a=i.glow??1;n.fillStyle=o,n.strokeStyle=o,n.lineCap="round",n.lineJoin="round",n.shadowColor=o,n.shadowBlur=26*s*a;let l=(i.lx||0)*24*s,c=(i.ly||0)*16*s,h=164*s+l,f=348*s+l,u=164*s+c,d=256*s+l,g=250*s+c,y=i.blink||0,m=(v,I,N)=>{n.save(),n.translate(v,I),n.scale(1,Math.max(.1,1-y)),N(),n.restore()},p=(v,I,N)=>{n.beginPath(),n.arc(v,I,N,0,Math.PI*2),n.fill()},b=(v,I,N,G=g)=>{n.lineWidth=N*s,n.beginPath(),n.moveTo(d-v*s,G),n.quadraticCurveTo(d,G+I*s,d+v*s,G),n.stroke()},_=(v,I)=>{n.beginPath(),n.moveTo(d-v*s,g-8*s),n.quadraticCurveTo(d,g+I*s,d+v*s,g-8*s),n.closePath(),n.fill()},M=(v,I,N,G)=>{n.lineWidth=G*s,n.beginPath(),n.arc(v,I+N*.45*s,N*s,Math.PI*1.12,Math.PI*1.88),n.stroke()},C=(v,I,N)=>{n.save(),n.shadowBlur=0,n.fillStyle="rgba(255,255,255,0.92)",p(v*s,I*s,N*s),n.restore()},w=1+(i.chub||0)*.7,T=(v=.42)=>{n.save(),n.shadowBlur=0,n.fillStyle=`rgba(251,113,133,${Math.min(.85,v*(1+(i.chub||0)*.5))})`,n.beginPath(),n.ellipse(90*s+l*.5,240*s+c*.5,34*s*w,18*s*w,0,0,Math.PI*2),n.ellipse(422*s+l*.5,240*s+c*.5,34*s*w,18*s*w,0,0,Math.PI*2),n.fill(),n.restore()},z=v=>{n.save(),n.shadowBlur=0,n.strokeStyle=`rgba(226,232,240,${v})`,n.lineWidth=5*s,n.beginPath(),n.moveTo(430*s,0),n.lineTo(388*s,72*s),n.lineTo(428*s,124*s),n.lineTo(356*s,206*s),n.lineTo(386*s,300*s),n.moveTo(388*s,72*s),n.lineTo(318*s,60*s),n.moveTo(428*s,124*s),n.lineTo(500*s,150*s),n.moveTo(356*s,206*s),n.lineTo(300*s,236*s),n.stroke(),n.restore()};switch(i.expr){case"big":m(h,u,()=>{p(0,0,54*s),C(-16,-18,15)}),m(f,u,()=>{p(0,0,54*s),C(-16,-18,15)}),b(34,28,18,g+10*s),T();break;case"cat":m(h,u,()=>p(0,0,30*s)),m(f,u,()=>p(0,0,30*s)),n.beginPath(),n.moveTo(d-14*s,g-36*s),n.lineTo(d+14*s,g-36*s),n.lineTo(d,g-22*s),n.closePath(),n.fill(),n.lineWidth=15*s,n.beginPath(),n.moveTo(d-52*s,g-4*s),n.quadraticCurveTo(d-26*s,g+32*s,d,g-6*s),n.quadraticCurveTo(d+26*s,g+32*s,d+52*s,g-4*s),n.stroke(),n.lineWidth=7*s,n.beginPath(),n.moveTo(34*s,206*s),n.lineTo(104*s,220*s),n.moveTo(34*s,250*s),n.lineTo(104*s,240*s),n.moveTo(478*s,206*s),n.lineTo(408*s,220*s),n.moveTo(478*s,250*s),n.lineTo(408*s,240*s),n.stroke(),T(.3);break;case"sunny":M(h,u,40,20),M(f,u,40,20),_(62,78),T(.5);break;case"wink":m(h,u,()=>p(0,0,36*s)),n.lineWidth=20*s,n.beginPath(),n.moveTo(f-36*s,u+6*s),n.quadraticCurveTo(f,u-30*s,f+36*s,u+6*s),n.stroke(),b(54,40,20),n.save(),n.shadowBlur=0,n.fillStyle="#fb7185",n.beginPath(),n.ellipse(d+22*s,g+26*s,16*s,13*s,0,0,Math.PI),n.fill(),n.restore(),T();break;case"pixel":{let v=22*s,I=(N,G,D,k)=>n.fillRect(D+N*v-v/2,k+G*v-v/2,v*.9,v*.9);m(h,u,()=>{I(-.5,-.5,0,0),I(.5,-.5,0,0),I(-.5,.5,0,0),I(.5,.5,0,0)}),m(f,u,()=>{I(-.5,-.5,0,0),I(.5,-.5,0,0),I(-.5,.5,0,0),I(.5,.5,0,0)}),[[-3,0],[-2,1],[-1,1],[0,1],[1,1],[2,1],[3,0]].forEach(([N,G])=>I(N,G,d,g-6*s)),n.save(),n.shadowBlur=0,n.fillStyle="rgba(11,18,32,0.55)";for(let N=0;N<e;N+=8*s)n.fillRect(N,0,2*s,t);for(let N=0;N<t;N+=8*s)n.fillRect(0,N,e,2*s);n.restore();break}case"worried":m(h,u+18*s,()=>p(0,0,26*s)),m(f,u+18*s,()=>p(0,0,26*s)),n.lineWidth=15*s,n.beginPath(),n.moveTo(h-44*s,u-36*s),n.lineTo(h+30*s,u-14*s),n.moveTo(f+44*s,u-36*s),n.lineTo(f-30*s,u-14*s),n.stroke(),n.lineWidth=17*s,n.beginPath(),n.moveTo(d-60*s,g+20*s),n.quadraticCurveTo(d-30*s,g-6*s,d,g+12*s),n.quadraticCurveTo(d+30*s,g+30*s,d+60*s,g+6*s),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="#7dd3fc",n.beginPath(),n.moveTo(452*s,56*s),n.quadraticCurveTo(474*s,92*s,452*s,100*s),n.quadraticCurveTo(430*s,92*s,452*s,56*s),n.fill(),n.restore();break;case"cheer":M(h,u,44,24),M(f,u,44,24),_(66,92),T(.55);break;case"squint":n.lineWidth=22*s,[h,f].forEach(v=>{n.beginPath(),n.moveTo(v-36*s,u+18*s),n.lineTo(v,u-16*s),n.lineTo(v+36*s,u+18*s),n.stroke()}),_(60,84),T(.6);break;case"sleepy":[h,f].forEach(v=>{n.beginPath(),n.arc(v,u+4*s,34*s,0,Math.PI),n.closePath(),n.fill(),n.lineWidth=10*s,n.beginPath(),n.moveTo(v-42*s,u+2*s),n.lineTo(v+42*s,u+2*s),n.stroke()}),b(22,6,16,g+8*s);break;case"dizzy":n.lineWidth=11*s,[h,f].forEach((v,I)=>{n.beginPath();for(let N=0;N<Math.PI*4.2;N+=.2){let G=(4+N*6.5)*s,D=N*(I?-1:1)+i.t*6,k=v+Math.cos(D)*G,X=u+Math.sin(D)*G;N===0?n.moveTo(k,X):n.lineTo(k,X)}n.stroke()}),n.lineWidth=15*s,n.beginPath(),n.moveTo(d-56*s,g+10*s);for(let v=1;v<=8;v++)n.lineTo(d-56*s+v*14*s,g+10*s+(v%2?-12:12)*s);n.stroke();break;case"glitch":{m(h,u,()=>p(0,0,34*s)),n.fillRect(f-40*s,u-6*s,80*s,24*s),n.lineWidth=15*s,n.beginPath(),n.moveTo(d-64*s,g+10*s);for(let I=1;I<=6;I++)n.lineTo(d-64*s+I*21.3*s,g+10*s+(I%2?-22:0)*s);n.stroke(),n.shadowBlur=0,n.globalAlpha=.3,n.fillRect(0,70*s,e,16*s),n.fillRect(70*s,284*s,e*.6,10*s),n.globalAlpha=1;let v=3+Math.floor(Math.random()*4);for(let I=0;I<v;I++){let N=Math.random()*t,G=(6+Math.random()*34)*s,D=(Math.random()-.5)*80*s;n.drawImage((Go===n.canvas,n.canvas),0,N,e,G,D,N,e,G)}for(let I=0;I<6;I++)n.globalAlpha=.22,n.fillRect(Math.random()*e,Math.random()*t,Me(8,60)*s,Me(4,14)*s);n.globalAlpha=1;break}case"critical":n.lineWidth=20*s,[h,f].forEach(v=>{n.beginPath(),n.moveTo(v-30*s,u-30*s),n.lineTo(v+30*s,u+30*s),n.moveTo(v+30*s,u-30*s),n.lineTo(v-30*s,u+30*s),n.stroke()}),n.lineWidth=18*s,n.beginPath(),n.moveTo(d-56*s,g+26*s),n.quadraticCurveTo(d,g-28*s,d+56*s,g+26*s),n.stroke(),z(.85);break;case"off":n.shadowBlur=0,n.strokeStyle="#2b3646",n.lineWidth=14*s,n.beginPath(),n.arc(256*s,176*s,46*s,-Math.PI/2+.65,-Math.PI/2-.65+Math.PI*2),n.stroke(),n.beginPath(),n.moveTo(256*s,112*s),n.lineTo(256*s,172*s),n.stroke(),z(.55);break;case"boot":{n.font=`700 ${78*s}px Fredoka, 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("STASH",e/2,t*.42),n.lineWidth=6*s,Tn(n,e*.25,t*.62,e*.5,24*s,12*s),n.stroke(),Tn(n,e*.25+6*s,t*.62+6*s,Math.max(1,(e*.5-12*s)*Wt(i.progress,0,1)),12*s,6*s),n.fill();break}case"charge":{let v=e*.3,I=t*.28,N=e*.36,G=t*.44;n.lineWidth=14*s,Tn(n,v,I,N,G,22*s),n.stroke(),n.fillRect(v+N+8*s,I+G*.32,18*s,G*.36),Tn(n,v+18*s,I+18*s,Math.max(1,(N-36*s)*Wt(i.progress,0,1)),G-36*s,10*s),n.fill(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.moveTo(e*.5+6*s,I+26*s),n.lineTo(e*.45,t*.52),n.lineTo(e*.5,t*.52),n.lineTo(e*.48,I+G-26*s),n.lineTo(e*.56,t*.46),n.lineTo(e*.51,t*.46),n.closePath(),n.fill();break}case"robot":m(h,u,()=>{Tn(n,-36*s,-26*s,72*s,52*s,12*s),n.fill()}),m(f,u,()=>{Tn(n,-36*s,-26*s,72*s,52*s,12*s),n.fill()}),Tn(n,d-64*s,g-6*s,128*s,20*s,8*s),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",[-22,0,22].forEach(v=>n.fillRect(d+(v-3)*s,g-8*s,6*s,24*s)),n.restore();break;case"calm":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.arc(v,u-14*s,36*s,Math.PI*.15,Math.PI*.85),n.stroke()}),b(36,22,16,g+4*s),T(.38);break;case"smirk":m(h,u+6*s,()=>p(0,0,32*s)),m(f,u+6*s,()=>p(0,0,32*s)),n.lineWidth=13*s,n.beginPath(),n.moveTo(f-40*s,u-48*s),n.quadraticCurveTo(f,u-74*s,f+42*s,u-52*s),n.stroke(),n.lineWidth=18*s,n.beginPath(),n.moveTo(d-52*s,g+14*s),n.quadraticCurveTo(d+10*s,g+30*s,d+58*s,g-14*s),n.stroke(),T(.3);break;case"tongue":m(h,u,()=>p(0,0,32*s)),n.lineWidth=18*s,n.beginPath(),n.moveTo(f-34*s,u-18*s),n.lineTo(f+30*s,u),n.lineTo(f-34*s,u+18*s),n.stroke(),_(58,62),n.save(),n.shadowBlur=0,n.fillStyle="#fb7185",n.beginPath(),n.ellipse(d+14*s,g+30*s,24*s,26*s,0,0,Math.PI*2),n.fill(),n.strokeStyle="#be123c",n.lineWidth=4*s,n.beginPath(),n.moveTo(d+14*s,g+14*s),n.lineTo(d+14*s,g+38*s),n.stroke(),n.restore(),T(.45);break;case"kawaii":n.lineWidth=20*s,n.beginPath(),n.moveTo(h-32*s,u-30*s),n.lineTo(h+26*s,u),n.lineTo(h-32*s,u+30*s),n.stroke(),n.beginPath(),n.moveTo(f+32*s,u-30*s),n.lineTo(f-26*s,u),n.lineTo(f+32*s,u+30*s),n.stroke(),n.lineWidth=14*s,n.beginPath(),n.moveTo(d-40*s,g),n.quadraticCurveTo(d-20*s,g+30*s,d,g+2*s),n.quadraticCurveTo(d+20*s,g+30*s,d+40*s,g),n.stroke(),T(.7);break;case"shy":m(h-10*s,u+20*s,()=>p(0,0,31*s)),m(f-10*s,u+20*s,()=>p(0,0,31*s)),n.lineWidth=12*s,n.beginPath(),n.moveTo(d-30*s,g+14*s),n.quadraticCurveTo(d-15*s,g+4*s,d,g+14*s),n.quadraticCurveTo(d+15*s,g+24*s,d+30*s,g+14*s),n.stroke(),T(.8),n.save(),n.shadowBlur=0,n.strokeStyle="rgba(251,113,133,0.9)",n.lineWidth=5*s,[70,92,114,398,420,442].forEach(v=>{n.beginPath(),n.moveTo(v*s+l*.5,228*s+c*.5),n.lineTo((v-10)*s+l*.5,252*s+c*.5),n.stroke()}),n.restore();break;case"heart":{let v=(N,G,D)=>{n.beginPath(),n.moveTo(N,G+D*.9),n.bezierCurveTo(N-D*1.6,G-D*.1,N-D*.9,G-D*1.3,N,G-D*.45),n.bezierCurveTo(N+D*.9,G-D*1.3,N+D*1.6,G-D*.1,N,G+D*.9),n.fill()};n.save(),n.fillStyle="#fb7185",n.shadowColor="#fb7185";let I=1+Math.sin((i.t||0)*7)*.06;m(h,u,()=>v(0,0,44*s*I)),m(f,u,()=>v(0,0,44*s*I)),n.restore(),_(54,70);break}case"star":{let v=(N,G,D,k)=>{n.beginPath();for(let X=0;X<10;X++){let te=X/10*Math.PI*2-Math.PI/2,ee=X%2?k:D;n.lineTo(N+Math.cos(te)*ee,G+Math.sin(te)*ee)}n.closePath(),n.fill()};n.save(),n.fillStyle="#fde047",n.shadowColor="#fde047";let I=Math.sin((i.t||0)*3)*.12;[h,f].forEach(N=>m(N,u,()=>{n.rotate(I),v(0,0,52*s,22*s)})),n.restore(),_(60,80),T(.4);break}case"sparkle":m(h,u,()=>{p(0,0,56*s),C(-18,-20,17),C(16,18,8)}),m(f,u,()=>{p(0,0,56*s),C(-18,-20,17),C(16,18,8)}),n.lineWidth=14*s,n.beginPath(),n.arc(d,g+8*s,16*s,0,Math.PI*2),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="rgba(255,255,255,0.9)",[[70,80,12],[450,70,10],[440,270,8]].forEach(([v,I,N])=>{let G=.6+.4*Math.abs(Math.sin((i.t||0)*4+v));n.beginPath(),n.moveTo(v*s,(I-N*1.8*G)*s),n.lineTo((v+N*.4)*s,I*s),n.lineTo(v*s,(I+N*1.8*G)*s),n.lineTo((v-N*.4)*s,I*s),n.closePath(),n.fill(),n.beginPath(),n.moveTo((v-N*1.8*G)*s,I*s),n.lineTo(v*s,(I+N*.4)*s),n.lineTo((v+N*1.8*G)*s,I*s),n.lineTo(v*s,(I-N*.4)*s),n.closePath(),n.fill()}),n.restore(),T(.5);break;case"money":n.save(),n.fillStyle="#fbbf24",n.shadowColor="#fbbf24",n.font=`800 ${128*s}px -apple-system, 'Helvetica Neue', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",[h,f].forEach(v=>m(v,u+6*s,()=>n.fillText("\xA3",0,0))),n.restore(),_(70,86),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.fillRect(d-64*s,g-8*s,128*s,10*s),n.restore();break;case"sip":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.arc(v,u-10*s,34*s,Math.PI*.18,Math.PI*.82),n.stroke()}),n.beginPath(),n.ellipse(d-20*s,g+6*s,15*s,12*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d-20*s,g+6*s,6*s,5*s,0,0,Math.PI*2),n.fill(),n.restore(),T(.6);break;case"content":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.arc(v,u+18*s,36*s,Math.PI*1.15,Math.PI*1.85),n.stroke()}),b(40,26,16,g+4*s),T(.7);break;case"yawn":n.lineWidth=14*s,[h,f].forEach(v=>{n.beginPath(),n.moveTo(v-36*s,u+4*s),n.quadraticCurveTo(v,u+18*s,v+36*s,u+4*s),n.stroke()}),n.beginPath(),n.ellipse(d,g+14*s,30*s,40*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d,g+16*s,19*s,28*s,0,0,Math.PI*2),n.fill(),n.restore();break;case"surprised":m(h,u-6*s,()=>{p(0,0,40*s),C(-12,-14,11)}),m(f,u-6*s,()=>{p(0,0,40*s),C(-12,-14,11)}),n.lineWidth=14*s,n.beginPath(),n.ellipse(d,g+12*s,20*s,26*s,0,0,Math.PI*2),n.stroke();break;case"angry":n.lineWidth=17*s,n.beginPath(),n.moveTo(h-46*s,u-44*s),n.lineTo(h+36*s,u-12*s),n.moveTo(f+46*s,u-44*s),n.lineTo(f-36*s,u-12*s),n.stroke(),[h,f].forEach(v=>{n.beginPath(),n.arc(v,u+8*s,30*s,0,Math.PI),n.closePath(),n.fill()}),n.lineWidth=18*s,n.beginPath(),n.moveTo(d-50*s,g+26*s),n.quadraticCurveTo(d,g-18*s,d+50*s,g+26*s),n.stroke();break;case"pant":n.lineWidth=16*s,[h,f].forEach((v,I)=>{let N=I?-1:1;n.beginPath(),n.moveTo(v-30*s*N,u-16*s),n.lineTo(v+18*s*N,u+4*s),n.lineTo(v-30*s*N,u+22*s),n.stroke()}),n.beginPath(),n.ellipse(d,g+14*s,26*s,22*s+Math.sin((i.t||0)*12)*6*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d,g+16*s,15*s,12*s+Math.sin((i.t||0)*12)*4*s,0,0,Math.PI*2),n.fill(),n.fillStyle="#7dd3fc",n.beginPath(),n.moveTo(452*s,56*s),n.quadraticCurveTo(474*s,92*s,452*s,100*s),n.quadraticCurveTo(430*s,92*s,452*s,56*s),n.fill(),n.restore(),T(.7);break;case"stuffed":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.arc(v,u+18*s,34*s,Math.PI*1.15,Math.PI*1.85),n.stroke()}),n.lineWidth=12*s,n.beginPath(),n.ellipse(d,g+8*s,13*s,15*s,0,0,Math.PI*2),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="rgba(251,113,133,0.75)",n.beginPath(),n.ellipse(96*s,236*s,48*s,30*s,0,0,Math.PI*2),n.ellipse(416*s,236*s,48*s,30*s,0,0,Math.PI*2),n.fill(),n.restore();break;case"buzzed":{let v=Math.sin((i.t||0)*61)*4*s,I=Math.cos((i.t||0)*53)*3*s;[h,f].forEach(N=>{n.lineWidth=12*s,n.beginPath(),n.arc(N+v,u+I,46*s,0,Math.PI*2),n.stroke(),p(N+v*2,u+I*2,13*s)}),n.lineWidth=12*s,n.beginPath();for(let N=0;N<=8;N++){let G=d-56*s+N*14*s,D=g+8*s+(N%2?-9:9)*s;N?n.lineTo(G,D):n.moveTo(G,D)}n.stroke();break}default:m(h,u,()=>p(0,0,36*s)),m(f,u,()=>p(0,0,36*s)),b(52,42,20),T()}n.restore(),i.crt&&(n.save(),n.globalAlpha=Math.min(1,i.crt*2)*(1-Math.max(0,i.crt-.85)*6),n.fillStyle="#e2e8f0",n.fillRect(e*.1,t/2-2*s,e*.8*(i.crt>.8?Math.max(0,1-(i.crt-.8)*5):1),4*s),n.restore()),n.shadowBlur=0;let E=n.createLinearGradient(0,0,e*.55,t*.7);E.addColorStop(0,"rgba(255,255,255,0.07)"),E.addColorStop(.5,"rgba(255,255,255,0)"),n.fillStyle=E,n.fillRect(0,0,e,t),n.fillStyle="rgba(255,255,255,0.022)";for(let v=0;v<t;v+=6*s)n.fillRect(0,v,e,2*s);n.restore()}var Nt=ce(vt),Yn=ce(Nt),Fi=.26,pu=ce(Yn,0,Fi,0),xp=[-1,1].map(n=>{let e=ce(pu,n*.14,-Fi,0);F(new Li(.1,.14,6,18),Le.leg,e,"leg").position.y=.2;let t=F(new nt(.12,32,20),Le.leg,e,"leg");t.position.set(0,.065,.03),t.scale.set(1,.62,1.25);let i=F(new qe(.112,.118,.026,32),ne("#334155",{roughness:.85,clearcoat:0}),e,"leg");return i.position.set(0,.016,.03),i.scale.z=1.25,e}),Mp=ce(Yn);[-1,1].forEach(n=>{let e=F(new nt(1,24,16),Le.shade,Mp,"leg");e.position.set(n*.2,.07,.08),e.scale.set(.16,.085,.19)});var _t=ce(Yn),Kn=F(new $e(.8,.6,.62,5,rn),Le.shell,_t,"body");Kn.position.y=ai;var bp=F(new $e(.805,.2,.625,4,.09),Le.shade,_t,"body");bp.position.y=.26;bp.scale.set(1,1,1);var mu=F(new $e(.26,.055,.06,2,.025),Le.dark,_t,"slot");mu.position.set(0,.63,zs(Rn,rn,0,.63-ai)-.018);var Vl=F(new nt(.07,24,16),Le.led,_t,"body");Vl.position.set(0,.44,.305);Vl.scale.z=.45;var Rt=F(new $e(.8,.6,.62,6,rn),Le.sleeve,_t,"body");Rt.position.y=ai;Rt.scale.set(1.045,1.035,1.06);Rt.visible=!1;var Ml=new Ln(new x(0,1,0),-Rl);pn.localClippingEnabled=!0;var Hh=(()=>{let n=Math.abs(Rl-ai)-(Rn[1]-rn),e=Math.sqrt(rn*rn-n*n),t=(Rn[0]-rn+e)*1.05,i=(Rn[2]-rn+e)*1.066,s=e*1.05,r=new xn;r.moveTo(-t+s,-i),r.lineTo(t-s,-i),r.absarc(t-s,-i+s,s,-Math.PI/2,0),r.lineTo(t,i-s),r.absarc(t-s,i-s,s,0,Math.PI/2),r.lineTo(-t+s,i),r.absarc(-t+s,i-s,s,Math.PI/2,Math.PI),r.lineTo(-t,-i+s),r.absarc(-t+s,-i+s,s,Math.PI,Math.PI*1.5);let o=r.getSpacedPoints(120).map(l=>new x(l.x,Rl+.006,l.y));o.pop();let a=F(new xr(new ji(o,!0),160,.018,8,!0),is("#ffffff",{roughness:.8,clearcoat:.04}),_t,"body");return a.visible=!1,a})();function Ep(n){let e=ce(Yn,n*.45,.6,0),t=F(new Li(.074,.12,8,20),Le.sleeve,e,"arm");t.position.y=-.095;let i=ce(e,0,-.19,0),s=F(new Li(.068,.1,8,20),Le.fore,i,"arm");s.position.y=-.085;let r=ce(i,0,-.13,0),o=ce(i,0,-.205,0),a=ce(o),l=ce(a);l.scale.x=n;let c=F(new nt(1,32,22),Le.shade,l,"arm");c.scale.set(.078,.084,.064);let h=F(new nt(1,24,16),Le.shade,l,"arm");h.scale.set(.05,.03,.045),h.position.set(.02,.05,-.01);let f=ce(l);f.rotation.order="YXZ",[0,1,2].forEach(()=>F(new At,Le.shade,f,"arm"));let u=ce(l);F(new Li(.024,.036,6,14),Le.shade,u,"arm").position.y=-.026;let d=ce(l),g=ce(d);g.scale.x=n;let y={g:e,elbow:i,upper:t,fore:s,hand:o,handUp:a,side:l,palm:c,fingers:f,thumb:u,holdIn:d,holdFix:g,wrist:r,s:n,grip:"",upright:0};return oi(y,"open"),y}var Vh=new Map,Zx=new Li(.02,.05,6,14);function Xd(n,e,t=.022){let i=n.toFixed(3)+":"+e.toFixed(2)+":"+t;return Vh.has(i)||Vh.set(i,new tn(n,t,12,24,e)),Vh.get(i)}function oi(n,e,t=.09,i={}){let s=[e,t,i.dz,i.dy,i.dt,i.w,i.h,i.rf].join(":");if(n.grip===s)return;n.grip=s;let r=n.fingers,o=n.thumb,a=n.holdIn;r.rotation.set(0,0,0),r.position.set(0,0,0),r.scale.set(1,1,1),o.rotation.set(0,0,0),o.position.set(0,0,0),a.position.set(0,0,0),a.rotation.set(0,0,0);let l=r.children,c=(h,f,u,d,g)=>l.forEach((y,m)=>{y.geometry=Xd(h+(g?g[m]:0),f[m],d),y.position.set(0,0,u[m]),y.rotation.set(0,0,0)});if(e==="wrap"){let h=new x(.005,-.005,t+.045+(i.dz||0));c(t+.016,[Math.PI*.8,Math.PI*.86,Math.PI*.72],[-.036,.002,.04],.022,i.rf),r.rotation.set(Math.PI/2,Math.PI*.32,0),r.position.copy(h);let f=Math.PI*.74,u=t+.026+(i.dt||0);o.position.set(h.x+Math.cos(f)*u,h.y+.03,h.z+Math.sin(f)*u),o.rotation.set(.35,0,-.5),a.position.copy(h)}else if(e==="flat"){let h=i.w||.13,f=i.t||.018,u=new x(0,0,.064+f/2+(i.dz||0)),d=f/2+.017;c(d,[Math.PI*1.08,Math.PI*1.12,Math.PI*1.02],[-.036,.002,.04],.02),r.rotation.set(Math.PI/2,Math.PI/2,0),r.position.set(u.x+h/2-d+.022,u.y,u.z),o.position.set(u.x-h/2-.006,u.y+.035,u.z+.004),o.rotation.set(0,0,.18),a.position.copy(u)}else if(e==="cradle"){let h=i.h||.12;c(.05,[Math.PI*.42,Math.PI*.46,Math.PI*.4],[-.034,0,.034],.021),r.rotation.set(Math.PI/2,-Math.PI*.5,0),r.position.set(0,.03,.03),o.position.set(-.06,.05,.02),o.rotation.set(.2,0,.5),a.position.set(0,.084+h,.01)}else if(e==="peace")l.forEach((h,f)=>{f<2?(h.geometry=Zx,h.position.set(f?.024:-.022,.118,.012),h.rotation.set(-.12,0,f?-.22:.24)):(h.geometry=Xd(.026,Math.PI*1.25,.02),h.position.set(.035,.03,.052),h.rotation.set(0,Math.PI/2,0))}),o.position.set(-.03,.03,.06),o.rotation.set(1,0,-1.4);else if(e==="fist"){let h=new x(0,-.01,.05);c(.026,[Math.PI*1.3,Math.PI*1.35,Math.PI*1.2],[-.032,0,.032],.02),r.rotation.set(Math.PI/2,Math.PI*.42,0),r.position.copy(h),o.position.set(-.045,.035,.07),o.rotation.set(1,0,-1.3),a.position.copy(h)}else e==="pinch"?(c(.04,[Math.PI*.62,Math.PI*.55,Math.PI*.45],[-.026,0,.026],.02),r.rotation.set(0,Math.PI/2,Math.PI*.12),r.position.set(0,.04,.05),o.position.set(-.05,.05,.05),o.rotation.set(.2,0,-2.4),a.position.set(0,.09+(i.dy||0),.06)):(c(.045,[Math.PI*.45,Math.PI*.5,Math.PI*.42],[-.034,0,.034],.021),r.rotation.set(0,0,-Math.PI*.22),r.position.set(.012,-.03,0),o.position.set(-.055,0,.035),o.rotation.set(.4,0,-.75))}var on=Ep(-1),Bt=Ep(1),qn=ce(Yn,0,.74,0),ft=ce(qn,0,.5,0),Gl=F(new $e(1.28,1.08,1,7,Jn),Le.shell,ft,"head"),Sp=F(new $e(1.12,1.08,.98,7,kl),Le.shell,ft,"head"),gu=F(Us(1,.68,0,0,_i,Jn,.004),Hl,ft,"head"),yu=F(Us(.76,.5,0,-.03,fu,kl,.004),Hl,ft,"head");gu.castShadow=yu.castShadow=!1;var jh=new ii({color:0,emissive:new ye("#34d399"),emissiveIntensity:1.4,roughness:.4}),Wl=[-1,1].map(n=>{let e=F(new nt(.135,32,20),Le.shade,ft,"head");e.position.set(n*.655,-.02,0),e.scale.set(.55,1,1);let t=F(new tn(.075,.012,10,36),jh,e,"head");return t.rotation.y=Math.PI/2,t.position.x=n*.118,t.scale.set(1/.55*.55,1,1),t.castShadow=!1,e}),zr=ce(ft,0,.5,0),Po=F(new qe(.026,.032,.28,14),Le.shade,zr,"antenna");Po.position.y=.14;var Dr=F(new nt(.066,24,16),Le.led,zr,"antenna");Dr.position.y=.3;var Tp=ht(128,128,Fl([[0,"rgba(255,255,255,1)"],[.25,"rgba(255,255,255,0.45)"],[1,"rgba(255,255,255,0)"]])),as=new Ss(new Es({map:Tp,color:3462041,transparent:!0,depthWrite:!1,blending:Ci,opacity:.9}));as.scale.setScalar(.5);as.userData.noHit=!0;Dr.add(as);var Fs=new Ss(as.material.clone());Fs.scale.setScalar(.42);Fs.userData.noHit=!0;Fs.position.z=.06;Vl.add(Fs);var Fo=new Cs(3462041,.9,2.2,2);Fo.position.set(0,-.05,.85);ft.add(Fo);var wp=ce(ft,0,.54,0),Io=ce(ft,0,.02,.5),Jx=ce(ft),Os=ce(_t),qd=ce(_t),Yd=ce(_t),vi=ce(ft,.27,.12,.42);{let n=[new x(0,0,0),new x(.05,.16,.03),new x(-.02,.34,.05),new x(.07,.52,.04),new x(.16,.66,.02)],e=new ji(n);F(new xr(e,40,.022,8),ne("#16a34a",{roughness:.6}),vi,"plant");let t=(r,o,a,l)=>{let c=e.getPoint(r),h=F(new nt(1,18,12),ne(l,{roughness:.5}),vi,"plant");h.position.copy(c),h.scale.set(.13*a,.045*a,.06*a),h.rotation.set(.2,0,o),h.translateX(.1*a*Math.sign(o))};t(.3,.6,1,"#22c55e"),t(.52,-.7,.9,"#4ade80"),t(.74,.5,.8,"#22c55e");let i=e.getPoint(1),s=ce(vi,i.x,i.y,i.z);for(let r=0;r<6;r++){let o=r/6*Math.PI*2,a=F(new nt(.055,16,12),ne("#f9a8d4",{roughness:.5,sheen:1,sheenColor:new ye("#fff")}),s,"plant");a.position.set(Math.cos(o)*.065,Math.sin(o)*.065,0),a.scale.z=.5}F(new nt(.04,16,12),ne("#fde047",{roughness:.6}),s,"plant").position.z=.02,s.rotation.x=-.4}vi.scale.setScalar(.001);vi.visible=!1;var zo=ce(vt);{let n=ne("#22c55e",{roughness:.7,clearcoat:0}),e=ne("#16a34a",{roughness:.7,clearcoat:0});for(let t=0;t<26;t++){let i=Me(0,Math.PI*2),s=Me(.38,1.05),r=ce(zo,Math.cos(i)*s-.15,0,Math.sin(i)*s*.8);for(let o=0;o<3;o++){let a=F(new Ui(.018,Me(.08,.17),5),o%2?n:e,r);a.position.set(Me(-.03,.03),.05,Me(-.03,.03)),a.rotation.z=Me(-.4,.4),a.rotation.x=Me(-.3,.3)}if(t%6===0){let o=F(new nt(.022,10,8),ne("#f8fafc"),r);o.position.set(0,.14,0),F(new nt(.01,8,6),ne("#fde047"),o).position.z=.016}}}zo.scale.setScalar(.001);zo.visible=!1;function pl(n,e,t=512,i=256,s){return ht(t,i,(r,o,a)=>{r.fillStyle=n,r.fillRect(0,0,o,a),e&&e(r,o,a)},s?{repeat:s}:{})}var Ap=(n,e,t,i,s="\xA3")=>{n.fillStyle="#fbbf24",n.beginPath(),n.arc(e,t,i,0,7),n.fill(),n.strokeStyle="#b45309",n.lineWidth=i*.12,n.beginPath(),n.arc(e,t,i*.72,0,7),n.stroke(),n.fillStyle="#92400e",n.font=`800 ${i*1.1}px 'DM Sans', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText(s,e,t+i*.06)},Kx=(n,e,t)=>{n.fillStyle="#1e3a8a";for(let i=t*.06;i<t;i+=t/5.2)n.fillRect(0,i,e,t/14)},$x=(n,e,t)=>{let i=Qh(7);for(let s=0;s<26;s++){let r=i()*e,o=i()*t,a=10+i()*14;n.fillStyle="#15803d",n.beginPath(),n.ellipse(r+a,o+a*.6,a*.9,a*.35,.6,0,7),n.fill(),n.fillStyle=s%3?"#fde68a":"#fff7ed";for(let l=0;l<5;l++){let c=l/5*Math.PI*2;n.beginPath(),n.arc(r+Math.cos(c)*a*.55,o+Math.sin(c)*a*.55,a*.45,0,7),n.fill()}n.fillStyle="#ea580c",n.beginPath(),n.arc(r,o,a*.28,0,7),n.fill()}};function Qh(n){return()=>{n|=0,n=n+1831565813|0;let e=Math.imul(n^n>>>15,1|n);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296}}var Br={tee:{base:"#10b981",sleeve:"#10b981",hem:"#047857",front:(n,e,t)=>Ap(n,e*.5,t*.46,t*.2)},stripes:{base:"#f8fafc",sleeve:"#f8fafc",hem:"#1e3a8a",all:Kx},hawaiian:{base:"#f97316",sleeve:"#f97316",hem:"#c2410c",all:$x,front:(n,e,t)=>{n.fillStyle="rgba(0,0,0,0.12)",n.fillRect(e*.495,0,e*.012,t),n.fillStyle="#fff7ed",[.25,.5,.75].forEach(i=>{n.beginPath(),n.arc(e*.52,t*i,7,0,7),n.fill()})}},hoodie:{base:"#64748b",sleeve:"#64748b",long:!0,hem:"#475569",front:(n,e,t)=>{n.fillStyle="#4b5a70",n.beginPath(),n.moveTo(e*.3,t*.95),n.lineTo(e*.34,t*.55),n.lineTo(e*.66,t*.55),n.lineTo(e*.7,t*.95),n.closePath(),n.fill(),n.strokeStyle="#f1f5f9",n.lineWidth=7,n.lineCap="round",n.beginPath(),n.moveTo(e*.45,0),n.lineTo(e*.44,t*.34),n.moveTo(e*.55,0),n.lineTo(e*.56,t*.3),n.stroke()}},varsity:{base:"#1e3a8a",sleeve:"#f1f5f9",long:!0,hem:"#f8fafc",front:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.42}px Fredoka, 'DM Sans', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("S",e*.32,t*.42),[.2,.42,.64].forEach(i=>{n.beginPath(),n.arc(e*.56,t*i,8,0,7),n.fill()}),n.fillRect(0,t*.86,e,t*.04),n.fillRect(0,t*.93,e,t*.04)},all:(n,e,t)=>{n.fillStyle="#f8fafc",n.fillRect(0,t*.86,e,t*.04),n.fillRect(0,t*.93,e,t*.04)}},puffer:{base:"#0ea5e9",sleeve:"#0ea5e9",long:!0,hem:"#0369a1",puffy:!0,extra:"puffer_collar",all:(n,e,t)=>{for(let i=0;i<t;i+=t/6){let s=n.createLinearGradient(0,i,0,i+t/6);s.addColorStop(0,"rgba(255,255,255,0.18)"),s.addColorStop(.55,"rgba(255,255,255,0)"),s.addColorStop(1,"rgba(0,0,0,0.22)"),n.fillStyle=s,n.fillRect(0,i,e,t/6)}},front:(n,e,t)=>{n.fillStyle="#e2e8f0",n.fillRect(e*.495,0,e*.012,t)}},denim:{base:"#3b6ea5",sleeve:"#3b6ea5",long:!0,hem:"#284f78",all:(n,e,t)=>{n.strokeStyle="rgba(255,255,255,0.08)",n.lineWidth=2;for(let i=-t;i<e;i+=6)n.beginPath(),n.moveTo(i,0),n.lineTo(i+t,t),n.stroke()},front:(n,e,t)=>{n.strokeStyle="#f59e0b",n.setLineDash([6,5]),n.lineWidth=3,[[.28,.25],[.6,.25]].forEach(([i,s])=>{n.strokeRect(e*i,t*s,e*.12,t*.2)}),n.beginPath(),n.moveTo(e*.5,0),n.lineTo(e*.5,t),n.stroke(),n.setLineDash([]),n.fillStyle="#d1d5db",[.2,.45,.7].forEach(i=>{n.beginPath(),n.arc(e*.52,t*i,6,0,7),n.fill()})}},football:{base:"#16a34a",sleeve:"#f8fafc",hem:"#f8fafc",all:(n,e,t)=>{n.fillStyle="#15803d";for(let i=0;i<e;i+=40)n.fillRect(i,0,20,t)},front:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.55}px -apple-system, Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("10",e*.5,t*.5)},back:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.25}px -apple-system, Arial`,n.textAlign="center",n.fillText("STASH",e/2,t*.3),n.font=`800 ${t*.5}px -apple-system, Arial`,n.fillText("10",e/2,t*.75)}},tiedye:{base:"#f472b6",sleeve:"#f472b6",hem:"#be185d",all:(n,e,t)=>{let i=["#f472b6","#fde047","#60a5fa","#a78bfa","#34d399"];for(let s=Math.max(e,t);s>0;s-=18){n.fillStyle=i[Math.floor(s/18)%i.length],n.beginPath();for(let r=0;r<Math.PI*2;r+=.1){let o=s+Math.sin(r*6+s*.05)*10;n.lineTo(e/2+Math.cos(r)*o,t*.45+Math.sin(r)*o*.8)}n.fill()}}},suit:{base:"#111827",sleeve:"#111827",long:!0,hem:"#030712",front:(n,e,t)=>{n.fillStyle="#f8fafc",n.beginPath(),n.moveTo(e*.38,0),n.lineTo(e*.62,0),n.lineTo(e*.5,t*.72),n.closePath(),n.fill(),n.fillStyle="#dc2626",n.beginPath(),n.moveTo(e*.47,t*.04),n.lineTo(e*.53,t*.04),n.lineTo(e*.545,t*.5),n.lineTo(e*.5,t*.62),n.lineTo(e*.455,t*.5),n.closePath(),n.fill(),n.strokeStyle="#374151",n.lineWidth=5,n.beginPath(),n.moveTo(e*.36,0),n.lineTo(e*.48,t*.75),n.moveTo(e*.64,0),n.lineTo(e*.52,t*.75),n.stroke(),n.fillStyle="#4b5563",[.8,.92].forEach(i=>{n.beginPath(),n.arc(e*.5,t*i,7,0,7),n.fill()})}}};var Gh=new Map;function Zd(n,e,t){n.save(),n.translate(0,e*.1),n.scale(1,.68),t(),n.restore()}function Jd(n,e){let t=e?.78:.42,i=e?.04:.6,s=e?.22:0;n.roughness===t&&n.sheen===s||(n.roughness=t,n.clearcoat=i,n.sheen=s,n.sheenColor=new ye("#ffffff"),n.sheenRoughness=.6,n.needsUpdate=!0)}function Rp(n,e,t=1){let i=n+"@"+t;if(Gh.has(i))return Gh.get(i);let s=(f,u,d)=>{f.save(),f.translate(u/2,0),f.scale(1/t,1),f.translate(-u/2,0),d(),f.restore()},r={roughness:.78,clearcoat:.04,sheen:.22,sheenColor:new ye("#ffffff"),sheenRoughness:.6,clippingPlanes:[Ml],clipShadows:!0},o=e.all?pl(e.base,e.all,256,256):null,a=new Ve({color:"#ffffff",map:o||pl(e.base,null,8,8),...r}),l=new Ve({color:"#ffffff",map:pl(e.base,(f,u,d)=>{e.all&&e.all(f,u,d),e.front&&Zd(f,d,()=>s(f,u,()=>e.front(f,u,d)))}),...r}),c=e.back?new Ve({color:"#ffffff",map:pl(e.base,(f,u,d)=>Zd(f,d,()=>s(f,u,()=>e.back(f,u,d)))),...r}):a,h=[a,a,a,a,l,c];return Gh.set(i,h),h}var Ct=new Map,Cp=[];function Ni(n,e){Cp.push({obj:n,fn:e})}function bl(n,e,t,i,s=20){return F(new Ui(n,e,s),t,i,"item")}function Kd(n,e,t,i=1){let s=ce(n);return[-1,1].forEach(r=>{let o=bl(.13*i,.23*i,ne(e,{roughness:.5}),s);o.position.x=r*.11*i,o.rotation.z=r*Math.PI/2,o.scale.z=.55}),F(new nt(.058*i,16,12),ne(t),s,"item"),s}function nn(n,e,t,i,s=!1,r=64){let o=new ji(n,s);return F(new xr(o,r,e,10,s),t,i,"item")}function Pp(n,e,t,i,s){let r=F(new nt(1,40,20,0,Math.PI*2,0,Math.PI/2),i,s,"item");return r.scale.set(n,e,t),r}var $d=ht(256,32,(n,e,t)=>{n.fillStyle="#000",n.fillRect(0,0,e,t),n.strokeStyle="#fff",n.lineWidth=6;for(let i=0;i<8;i++)n.beginPath(),n.ellipse(i*32+16,t/2,13,9,0,0,7),n.stroke()},{linear:!0,repeat:[18,1]}),dn={full:{key:"f",half:_i,r:Jn,screenTop:.34,pods:!1},pods:{key:"p",half:_i,r:Jn,screenTop:.34,pods:!0},baby:{key:"b",half:fu,r:kl,screenTop:.22,pods:!1}},Ip=new x(0,1,0),jd=new x,jx=new x,Lo=n=>e=>ls(e,n.half,n.r),Xn=n=>ls(jx.set(n.x,n.y-ai,n.z),Rn,rn);function Qx(n,e,t,i,s=2){let r=0,o=s;for(let a=0;a<28;a++){let l=(r+o)/2;jd.copy(t).multiplyScalar(l).add(e),n(jd)<i?r=l:o=l}return t.clone().multiplyScalar((r+o)/2).add(e)}function ss(n,e,t,i=0){let s=new x(0,n.half[1]-n.r,0);return Qx(Lo(n),s,new x(Math.cos(t)*Math.sin(e),Math.sin(t),Math.cos(t)*Math.cos(e)),i)}function eu(n,e,t,i=0){let s=-1.45,r=Math.PI/2;for(let o=0;o<24;o++){let a=(s+r)/2;ss(n,e,a,i).y<t?s=a:r=a}return(s+r)/2}var Ar=(n,e,t,i=0)=>ss(n,e,eu(n,e,t,i),i);function Ur(n,e,t=.002){let i=new x,s=(r,o,a)=>n(i.set(e.x+r,e.y+o,e.z+a));return new x(s(t,0,0)-s(-t,0,0),s(0,t,0)-s(0,-t,0),s(0,0,t)-s(0,0,-t)).normalize()}function os(n,e,t){for(let i=0;i<6;i++){let s=n(e)-t;if(Math.abs(s)<1e-4)break;e.addScaledVector(Ur(n,e),-s)}return e}var Qd=(n,e)=>(n.quaternion.setFromUnitVectors(Ip,e.clone().normalize()),n),Do=n=>Array.from({length:n},(e,t)=>-Math.PI+2*Math.PI*t/n);function Oi(n,e=!0){let t=n[0].length,i=e?t+1:t,s=n.length,r=new Float32Array(i*s*3),o=new Float32Array(i*s*2),a=[];for(let c=0;c<s;c++)for(let h=0;h<i;h++){let f=n[c][h%t],u=c*i+h;r[u*3]=f.x,r[u*3+1]=f.y,r[u*3+2]=f.z,o[u*2]=h/(i-1),o[u*2+1]=c/(s-1)}for(let c=0;c<s-1;c++)for(let h=0;h<i-1;h++){let f=c*i+h,u=f+1,d=f+i,g=d+1;a.push(f,u,d,u,g,d)}let l=new At;if(l.setAttribute("position",new un(r,3)),l.setAttribute("uv",new un(o,2)),l.setIndex(a),l.computeVertexNormals(),e){let c=l.attributes.normal;for(let h=0;h<s;h++){let f=h*i,u=f+t,d=c.getX(f)+c.getX(u),g=c.getY(f)+c.getY(u),y=c.getZ(f)+c.getZ(u),m=Math.hypot(d,g,y)||1;c.setXYZ(f,d/m,g/m,y/m),c.setXYZ(u,d/m,g/m,y/m)}}return l}function ns(n,{yb:e,yt:t=null,off:i=.03,n:s=72,m:r=26}){let o=Do(s),a=typeof i=="function"?i:()=>i,l=o.map(f=>eu(n,f,e(f),a(0,f))),c=o.map(f=>t?eu(n,f,t(f),a(1,f)):Math.PI/2),h=[];for(let f=0;f<=r;f++){let u=f/r;h.push(o.map((d,g)=>ss(n,d,sn(l[g],c[g],u),a(u,d))))}return{geo:Oi(h),rings:h,A:o}}function Wh(n,e,{w:t,dy:i=()=>0,thick:s=.022,steps:r=7,closeU:o=!0}){let a=n.map((h,f)=>{let u=n[(f-1+n.length)%n.length],d=n[(f+1)%n.length],y=!o&&(f===0||f===n.length-1)?f===0?n[1].clone().sub(h):h.clone().sub(n[f-1]):d.clone().sub(u);return new x(-y.z,0,y.x).normalize()}),l=(h,f)=>n.map((u,d)=>u.clone().addScaledVector(a[d],t(e[d])*h).add(new x(0,i(h,e[d])+f,0))),c=[];for(let h=0;h<=r;h++)c.push(l(h/r,-s/2));for(let h=r;h>=0;h--)c.push(l(h/r,s/2));return c.push(c[0]),Oi(c,o)}function Ns(n,e,{w:t=.06,t:i=.016,off:s=.022,closed:r=!1,seg:o=90}={}){let l=new ji(e.map(f=>os(n,f.clone(),s+i/2)),r).getSpacedPoints(o);r&&l.pop();let c=l.length,h=l.map((f,u)=>{let d=os(n,f.clone(),s+i/2),g=Ur(n,d),y=r||u>0&&u<c-1?l[(u+1)%c].clone().sub(l[(u-1+c)%c]):u===0?l[1].clone().sub(l[0]):l[u].clone().sub(l[u-1]),m=new x().crossVectors(y.normalize(),g).normalize(),p=(b,_)=>d.clone().addScaledVector(m,b*t/2).addScaledVector(g,_*i/2);return[p(1,1),p(1,-1),p(-1,-1),p(-1,1)]});return r&&h.push(h[0]),Oi(h,!0)}function wo(n,e,t,i,s=.01){let r=n.attributes.position;for(let o=0;o<r.count;o++){let a=r.getX(o),l=r.getY(o),c=r.getZ(o),h=Wt(e<0?(c-(t-i))/i:(t+i-c)/i,0,1);r.setZ(o,c+(e*(zs(Rn,rn,a,l-ai)+s)-t)*Math.pow(h,1.5))}return n.computeVertexNormals(),n}function Xh(n,e,t,i,s=.062){[-1,1].forEach(o=>{let a=[[.2,i,-.33],[.22,.79,-.12],[.22,.79,.12],[.2,.68,.33],[.2,.5,.34],[.27,.3,.29],[.39,.22,.06],[.35,.23,-.2],[.22,t,-.32]].map(([c,h,f])=>new x(o*c,h,f));F(Ns(Xn,a,{w:s,t:.016,off:.012}),e,n,"item").userData.underHead=!0,F(new $e(.075,.034,.016,2,.006),Le.silver,n,"item").position.copy(os(Xn,new x(o*.2,.44,.34),.032))}),F(Ns(Xn,[new x(-.2,.57,.33),new x(0,.57,.34),new x(.2,.57,.33)],{w:.03,t:.012,off:.03,seg:30}),e,n,"item"),F(new $e(.06,.04,.02,2,.008),ne("#0f172a",{roughness:.4}),n,"item").position.copy(os(Xn,new x(0,.57,.34),.046))}function Nr(n,e,t,i,s={}){let r=(o,a)=>[e+o*i,t+a*i];n.save(),s.bg&&(Tn(n,e-i/2,t-i/2,i,i,i*.22),n.fillStyle=s.bg,n.fill()),n.fillStyle=s.fg||"#ffffff",n.strokeStyle=s.fg||"#ffffff",n.lineCap="butt",n.lineJoin="round",n.lineWidth=i*.08,n.font=`800 ${i*.66}px 'DM Sans', 'Arial Black', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("$",...r(0,-.08)),n.beginPath(),n.moveTo(...r(-.37,-.04)),n.lineTo(...r(-.17,.16)),n.moveTo(...r(.37,-.04)),n.lineTo(...r(.17,.16)),n.stroke(),n.beginPath(),n.moveTo(...r(-.37,.15)),n.lineTo(...r(0,.35)),n.lineTo(...r(.37,.15)),n.stroke(),n.fillStyle=s.dot||"#22c55e",n.beginPath(),n.arc(...r(.3,-.3),i*.08,0,7),n.fill(),n.restore()}var Lp=(n={})=>ht(256,256,(e,t,i)=>{n.fill&&(e.fillStyle=n.fill,e.fillRect(0,0,t,i)),Nr(e,t/2,i/2,t*(n.size||.86),n)});function rs(n,e,t={}){let i=new tt(t.round?new Di(e/2,40):new fn(e,e),new Ve({map:Lp(t),transparent:!t.fill&&!t.bg,roughness:t.roughness??.5,clearcoat:t.clearcoat??.3,alphaTest:.05}));return i.userData.part="item",n.add(i),i}function e1(n,e,t=.78,i=1.06){let s=ce(null),r=new fn(1,1,12,16),o=r.attributes.position.array.slice(),a=new Ve({color:n,roughness:.6,sheen:1,sheenColor:new ye("#ffffff"),sheenRoughness:.5,side:Xt}),l=new Ve({color:e,roughness:.55,sheen:1,sheenColor:new ye("#ffffff"),sheenRoughness:.5,side:di}),c=F(r,a,s,"item"),h=F(r,l,s,"item");c.userData.underHead=h.userData.underHead=!0,c.castShadow=!0,h.castShadow=!1;let f=r.attributes.position,u=g=>{for(let y=0;y<f.count;y++){let m=o[y*3]+.5,p=o[y*3+1]+.5,b=sn(i,.6,p),_=(m-.5)*b,M=sn(-t,0,p),C=1-p,w=2*m-1,T=-.03-.16*C-.1*(1-w*w)*(.4+C)+Math.sin(g*2.3+p*5+m*3.2)*.03*C+(d.lift||0)*-.25*C*C;f.setXYZ(y,_,M+(d.lift||0)*.12*C*C,T)}f.needsUpdate=!0,r.computeVertexNormals()},d={g:s,shape:u,lift:0};return u(0),s.position.set(0,.79,-.3),Ni(s,g=>{s.visible&&s.parent&&s.parent.visible&&u(g)}),s}var xi={matcha:{type:"wrap",r:.095,dz:.005,dt:-.01,rf:[0,-.009,-.018],kind:"drink"},boba:{type:"wrap",r:.088,dz:.005,dt:-.01,rf:[0,0,-.009],kind:"drink"},coffee:{type:"wrap",r:.08,dz:.005,dt:-.01,rf:[0,0,-.012],kind:"drink"},icecream:{type:"wrap",r:.052,dz:.005,rf:[0,-.015,-.024],kind:"icecream"},coin:{type:"pinch",dy:.024,kind:"coin"},receipt:{type:"pinch",dy:-.03,kind:"receipt"},balloon:{type:"fist",kind:"balloon"},phone:{type:"flat",w:.13,t:.018,kind:"phone"},piggy:{type:"cradle",h:.122,kind:"piggy"}},Rr={bow:(n=dn.full)=>{let e=ce(null,0,-n.half[1],0),t=Ar(n,.95,n.half[1]-.075,.02),i=Ur(Lo(n),t),s=Kd(e,"#f472b6","#db2777");return s.position.copy(t).addScaledVector(i,.042),s.quaternion.setFromUnitVectors(new x(0,0,1),i),s.rotateZ(-.4),e},beanie:(n=dn.full)=>{let e=ce(null,0,-n.half[1],0),t=n.screenTop,i=(u,d,g)=>ht(1024,32,(y,m,p)=>{y.fillStyle=u,y.fillRect(0,0,m,p);let b=m/g;for(let _=0;_<g;_++){let M=y.createLinearGradient(_*b,0,(_+1)*b,0);M.addColorStop(0,d),M.addColorStop(.5,u),M.addColorStop(1,d),y.fillStyle=M,y.fillRect(_*b,0,b,p)}}),s=u=>t+.035-.14*(1-Math.cos(u))/2,r=ns(n,{yb:s,off:u=>.028+.05*u*u});F(r.geo,new Ve({map:i("#f97316","#dc5f0c",70),roughness:.95,sheen:1,sheenColor:new ye("#fed7aa"),sheenRoughness:.7,side:mt}),e,"item");let o=ns(n,{yb:u=>s(u)-.015,yt:u=>s(u)+.12,off:.062,m:6}),a=new Ve({map:i("#c2410c","#9a3412",90),roughness:.95,sheen:1,sheenColor:new ye("#fdba74"),sheenRoughness:.7,side:mt});F(o.geo,a,e,"item"),[o.rings[0],o.rings[o.rings.length-1]].forEach(u=>nn(u,.026,a,e,!0,144));let l=new nt(.11,32,24),c=l.attributes.position,h=Qh(3);for(let u=0;u<c.count;u++){let d=1+(h()-.5)*.16;c.setXYZ(u,c.getX(u)*d,c.getY(u)*d,c.getZ(u)*d)}l.computeVertexNormals();let f=ss(n,0,Math.PI/2,.078);return F(l,ne("#fdba74",{roughness:1,clearcoat:0,sheen:1,sheenColor:new ye("#fff7ed")}),e,"item").position.copy(f).add(new x(0,.085,0)),e},cap:(n=dn.full)=>{let e=ce(null,0,-n.half[1],0),t=n.screenTop,i=ht(1024,256,(h,f,u)=>{h.fillStyle="#2563eb",h.fillRect(0,0,f,u),h.fillStyle="rgba(255,255,255,0.05)";for(let d=0;d<u;d+=4)h.fillRect(0,d,f,1);h.strokeStyle="#1e40af",h.lineWidth=5;for(let d=0;d<=6;d++)h.beginPath(),h.moveTo(d*f/6,u),h.lineTo(d*f/6,0),h.stroke();h.fillStyle="#1e40af";for(let d=0;d<6;d++)h.beginPath(),h.arc((d+.5)*f/6,u*.2,4,0,7),h.fill();h.save(),h.translate(f*.5,u*.6),h.scale(.62,1),Nr(h,0,0,u*.48,{fg:"#ffffff",dot:"#4ade80"}),h.restore()}),s=h=>t+.04-.11*(1-Math.cos(h))/2,r=ns(n,{yb:s,off:h=>.026+.018*Math.sin(h*Math.PI)});F(r.geo,new Ve({map:i,roughness:.78,clearcoat:.05,sheen:.4,side:mt}),e,"item");let o=ne("#1e3a8a",{roughness:.7,side:mt});F(new nt(.036,16,12),o,e,"item").position.copy(ss(n,0,Math.PI/2,.035)),nn(r.rings[0],.012,o,e,!0,144);let a=Array.from({length:41},(h,f)=>sn(-1.3,1.3,f/40)),l=a.map(h=>Ar(n,h,s(h)+.01,.04)),c=F(Wh(l,a,{closeU:!1,w:h=>.36*Math.pow(Math.max(0,Math.cos(h/1.3*Math.PI/2)),.55)+.004,dy:(h,f)=>-.06*h-.03*h*h-.05*(f/1.3)*(f/1.3)*h,thick:.024}),o,e,"item");return c.castShadow=!0,e},bucket:(n=dn.full)=>{let e=ce(null,0,-n.half[1],0),t=n.screenTop,i=ht(512,128,(c,h,f)=>{c.fillStyle="#84cc16",c.fillRect(0,0,h,f),c.fillStyle="rgba(0,0,0,0.07)";for(let u=0;u<h;u+=3)c.fillRect(u,0,1,f);for(let u=0;u<f;u+=3)c.fillRect(0,u,h,1)}),s=new Ve({map:i,roughness:.85,sheen:.5,side:mt}),r=c=>t+.03-.05*(1-Math.cos(c))/2,o=ns(n,{yb:r,off:c=>.034+.03*c});F(o.geo,s,e,"item");let a=ns(n,{yb:c=>r(c)+.005,yt:c=>r(c)+.065,off:.05,m:3});F(a.geo,ne("#4d7c0f",{roughness:.7,side:mt}),e,"item");let l=F(Wh(o.rings[0],o.A,{w:()=>.21,dy:c=>-.075*c-.025*c*c,thick:.026}),s,e,"item");return l.castShadow=!0,e},headphones:(n=dn.full)=>{let e=ce(null,0,-n.half[1],0),t=Lo(n),i=-.02,s=n.pods?.745:n.half[0]+.004,r=s+.095,o=ne("#1f2937",{roughness:.38,clearcoat:.6}),a=ne("#f43f5e",{roughness:.7,sheen:.6}),l=[];for(let f=0;f<=20;f++){let u=sn(.22,Math.PI-.22,f/20);l.push(ss(n,u<Math.PI/2?Math.PI/2:-Math.PI/2,u<Math.PI/2?u:Math.PI-u,.05))}F(Ns(t,l,{w:.1,t:.04,off:.03,seg:80}),o,e,"item");let c=F(new Li(.032,.34,6,16),a,e,"item");c.rotation.z=Math.PI/2,c.position.copy(ss(n,0,Math.PI/2,.034)),c.scale.set(1,1,1.3);let h=new Ve({map:Lp({fill:"#1f2937",size:.62}),roughness:.4,clearcoat:.6});return[-1,1].forEach(f=>{let u=l[f>0?0:l.length-1],d=F(new qe(.17,.17,.13,40),[o,h,h],e,"item");d.rotation.z=Math.PI/2,d.rotation.x=f>0?0:Math.PI,d.position.set(f*r,i,0);let g=F(new qe(.135,.135,.032,32),a,e,"item");g.rotation.z=Math.PI/2,g.position.set(f*(s+.016),i,0),nn([u,new x(f*sn(u.x*f,r,.6),sn(u.y,i+.17,.55),0),new x(f*r,i+.165,0)],.022,Le.silver,e,!1,16)}),e},crown:(n=dn.full)=>{let e=ce(null,0,-n.half[1],0),t=Le.gold,i=Do(72),s=n.half[1]-.075,r=.16,o=i.map(l=>Ar(n,l,s,.022)),a=(l,c)=>o.map(h=>new x(h.x*l,h.y+c,h.z*l));F(Oi([a(1,0),a(1.03,r*.5),a(1.05,r)]),t,e,"item"),F(Oi([a(.985,0),a(1.015,r*.5),a(1.035,r)]),ne("#a16207",{roughness:.5,metalness:.6,side:Xt}),e,"item"),nn(a(1.005,.004),.017,t,e,!0,144),nn(a(1.045,r),.015,t,e,!0,144);for(let l=0;l<8;l++){let c=Math.round((l+.5)*72/8)%72,h=a(1.045,r)[c],f=new x(h.x,0,h.z).normalize(),u=ce(e);u.position.copy(h),Qd(u,Ip.clone().addScaledVector(f,.22));let d=bl(.05,.16,t,u,4);d.position.y=.075,d.rotation.y=Math.PI/4,F(new nt(.026,12,10),t,u,"item").position.y=.165}return[["#ef4444",0],["#3b82f6",.62],["#10b981",-.62]].forEach(([l,c])=>{let h=Math.round((c+Math.PI)/(2*Math.PI)*72)%72,f=a(1.03,r*.48)[h],u=new x(f.x,0,f.z).normalize(),d=F(new go(.042),new Ve({color:l,roughness:.05,metalness:.1,clearcoat:1,emissive:l,emissiveIntensity:.25}),e,"item");d.position.copy(f).addScaledVector(u,.012),d.scale.set(1,1.2,.55),d.lookAt(d.position.clone().add(u))}),e},hoodie_hood:()=>{let n=ce(null),e=ne("#64748b",{roughness:.85,clearcoat:0,sheen:.6}),t=[[-.34,.7,.16],[-.36,.76,-.06],[-.22,.79,-.26],[0,.8,-.32],[.22,.79,-.26],[.36,.76,-.06],[.34,.7,.16]].map(([s,r,o])=>os(Xn,new x(s,r,o),.085));nn(t,.08,e,n,!1,48).userData.underHead=!0;let i=ne("#e2e8f0",{roughness:.8});return[-1,1].forEach(s=>{let r=os(Xn,new x(s*.1,.7,.33),.04),o=os(Xn,new x(s*.11,.55,.34),.04);nn([r,r.clone().lerp(o,.5),o],.009,i,n,!1,10),F(new nt(.016,10,8),i,n,"item").position.copy(o)}),n},bowtie:()=>{let n=Kd(null,"#f43f5e","#be123c",.72);return n.position.set(0,.6,.36),n},scarf:()=>{let n=ce(null),e=ne("#10b981",{roughness:.9,clearcoat:0,sheen:1,sheenColor:new ye("#a7f3d0")}),t=F(new tn(.37,.078,16,48),e,n,"item");t.rotation.x=Math.PI/2,t.scale.set(1.06,.84,1),t.position.y=.735;let i=F(new $e(.14,.34,.05,3,.02),ne("#047857",{roughness:.9,clearcoat:0}),n,"item");return i.position.set(.17,.57,.335),i.rotation.z=.14,n},chain:()=>{let n=ce(null),e=[];for(let s=0;s<24;s++){let r=s/24*Math.PI*2,o=Math.max(0,Math.cos(r));e.push(new x(Math.sin(r)*.31,.765-.2*Math.pow(o,1.6),Math.cos(r)*.3+.035))}let t=Le.gold.clone();t.bumpMap=$d,t.bumpScale=2,nn(e,.018,t,n,!0,120);let i=F(new qe(.068,.068,.022,32),Le.gold,n,"item");return i.rotation.x=Math.PI/2,i.position.set(0,.5,.345),n},chain67:()=>{let n=ce(null),e=[];for(let u=0;u<24;u++){let d=u/24*Math.PI*2,g=Math.max(0,Math.cos(d));e.push(new x(Math.sin(d)*.31,.765-.17*Math.pow(g,1.6),Math.cos(d)*.3+.04))}let t=Le.silver.clone();t.bumpMap=$d,t.bumpScale=3,nn(e,.022,t,n,!0,120);let i=ce(n,0,.6,.35),s=new xn,r=.24,o=.16,a=.045;s.moveTo(-r/2+a,-o/2),s.lineTo(r/2-a,-o/2),s.quadraticCurveTo(r/2,-o/2,r/2,-o/2+a),s.lineTo(r/2,o/2-a),s.quadraticCurveTo(r/2,o/2,r/2-a,o/2),s.lineTo(-r/2+a,o/2),s.quadraticCurveTo(-r/2,o/2,-r/2,o/2-a),s.lineTo(-r/2,-o/2+a),s.quadraticCurveTo(-r/2,-o/2,-r/2+a,-o/2),F(new gi(s,{depth:.025,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:3}),Le.gold,i,"item").position.set(0,-.11,-.005);let c=ht(256,172,(u,d,g)=>{let y=u.createLinearGradient(0,0,0,g);y.addColorStop(0,"#fff3c4"),y.addColorStop(.5,"#f5c542"),y.addColorStop(1,"#b7791f"),u.clearRect(0,0,d,g),u.font=`800 ${g*.82}px 'DM Sans', 'Arial Black', Arial, sans-serif`,u.textAlign="center",u.textBaseline="middle",u.lineWidth=10,u.strokeStyle="#7c4a03",u.strokeText("67",d/2,g*.56),u.fillStyle=y,u.fillText("67",d/2,g*.56),u.fillStyle="#ffffff";for(let m=0;m<22;m++){let p=m/22,b=p<.5?sn(10,d-10,p*2):sn(d-10,10,(p-.5)*2),_=p<.5?9:g-9;u.beginPath(),u.arc(b,_,5,0,7),u.fill()}}),h=new tt(new fn(.235,.158),new Ve({map:c,transparent:!0,metalness:.7,roughness:.25,emissive:"#ffffff",emissiveMap:c,emissiveIntensity:.35}));h.position.set(0,-.11,.032),h.userData.part="item",i.add(h);let f=F(new tn(.025,.008,8,16),Le.silver,i,"item");return f.position.y=-.02,Ni(i,u=>{i.rotation.z=Math.sin(u*1.7)*.06}),i.userData.sparkle=!0,n},matcha:()=>{let n=ce(null,0,0,0),e=ht(64,256,(l,c,h)=>{let f=l.createLinearGradient(0,0,0,h);f.addColorStop(0,"#9bd067"),f.addColorStop(.42,"#7cb342"),f.addColorStop(.55,"#c8dfa6"),f.addColorStop(.62,"#f4f1e6"),f.addColorStop(1,"#f7f4ea"),l.fillStyle=f,l.fillRect(0,0,c,h),l.fillStyle="rgba(124,179,66,0.5)";for(let u=0;u<5;u++)l.beginPath(),l.ellipse(Me(0,c),Me(h*.5,h*.75),Me(6,16),Me(10,26),0,0,7),l.fill()});F(new qe(.088,.07,.22,32),new Ve({map:e,roughness:.25,clearcoat:.5}),n,"item").position.y=0;let t=F(new qe(.098,.078,.27,32,1,!0),Le.glass,n,"item");t.position.y=.02,t.castShadow=!1;let i=F(new nt(.1,28,12,0,Math.PI*2,0,Math.PI/2),Le.glass,n,"item");i.scale.y=.42,i.position.y=.155,i.castShadow=!1;let s=F(new tn(.099,.008,8,32),ne("#e2e8f0"),n,"item");s.rotation.x=Math.PI/2,s.position.y=.155;for(let l=0;l<3;l++){let c=F(new $e(.055,.055,.055,2,.012),new Ve({color:"#e0f2fe",roughness:.05,transparent:!0,opacity:.55,clearcoat:1}),n,"item");c.position.set(Me(-.03,.03),.075+l*.02,Me(-.03,.03)),c.rotation.set(Me(0,3),Me(0,3),0)}let r=F(new qe(.013,.013,.36,12),ne("#34d399",{roughness:.3}),n,"item");r.position.set(.03,.2,0),r.rotation.z=-.18;let o=F(new qe(.094,.084,.07,32,1,!0),ne("#f4f1e6",{roughness:.9,clearcoat:0,side:mt}),n,"item");o.position.y=.03;let a=ht(128,40,(l,c,h)=>{l.fillStyle="#f4f1e6",l.fillRect(0,0,c,h),l.fillStyle="#4d7c0f",l.beginPath(),l.ellipse(c*.5,h*.5,16,8,-.5,0,7),l.fill(),l.font="700 14px 'DM Sans', Arial",l.fillStyle="#365314",l.textAlign="left",l.fillText("matcha",c*.6,h*.62),l.textAlign="right",l.fillText("matcha",c*.4,h*.62)});return o.material=new Ve({map:a,roughness:.9,side:mt}),n},boba:()=>{let n=ce(null,0,0,0);F(new qe(.088,.07,.22,32),ne("#c08457",{roughness:.3}),n,"item");let e=F(new qe(.098,.078,.27,32,1,!0),Le.glass,n,"item");e.position.y=.02,e.castShadow=!1;let t=F(new Di(.1,32),new Ve({color:"#fbcfe8",transparent:!0,opacity:.7,roughness:.1,clearcoat:1}),n,"item");t.rotation.x=-Math.PI/2,t.position.y=.155;let i=ne("#1f1308",{roughness:.15,clearcoat:1});for(let r=0;r<12;r++){let o=r*2.4;F(new nt(.019,12,10),i,n,"item").position.set(Math.cos(o)*.045*(r%3?1:.4),-.085+Math.floor(r/6)*.03,Math.sin(o)*.045*(r%3?1:.4))}let s=F(new qe(.02,.02,.38,14),ne("#f472b6",{roughness:.3}),n,"item");return s.position.set(.025,.19,0),s.rotation.z=-.16,n},coin:()=>{let n=ce(null,0,0,0);n.userData.baseY=.11;let e=ht(256,256,(s,r,o)=>{s.fillStyle="#f5c542",s.fillRect(0,0,r,o),Ap(s,r/2,o/2,r*.46)}),t=new Ve({map:e,metalness:.9,roughness:.25,clearcoat:.6}),i=F(new qe(.13,.13,.034,48),[Le.gold,t,t],n,"item");return i.rotation.x=Math.PI/2,n.userData.sparkle=!0,n},balloon:()=>{let n=ce(null),e=10,t=.82,i=t/e,s=Array.from({length:e+1},(y,m)=>new x(-.35*(m/e),i*m,.08*(m/e))),r=s.map(y=>y.clone()),o=s.map(()=>new x),a=!1,l=new At().setFromPoints(s),c=new Ga(l,new vr({color:"#e2e8f0"}));n.add(c);let h=ce(n),f=F(new nt(.2,40,28),ne("#fb7185",{roughness:.1,clearcoat:1}),h,"item");f.scale.set(1,1.16,1),f.position.y=.23;let u=F(new nt(.04,12,10),new qt({color:"#ffffff",transparent:!0,opacity:.6}),h,"item");u.position.set(-.07,.33,.15),u.scale.set(1,1.6,.4),bl(.035,.05,ne("#e11d48"),h).position.y=0;let d=new x,g=new x;return Ni(n,(y,m)=>{if(!zi(n)){a=!1;return}if(n.updateWorldMatrix(!0,!1),n.getWorldPosition(d),!a){for(let T=0;T<=e;T++)o[T].copy(s[T]).applyMatrix4(n.matrixWorld),r[T].copy(o[T]);a=!0}let p=Math.min(m||.016,.033);for(let T=1;T<=e;T++){let z=g.copy(o[T]).sub(r[T]).multiplyScalar(.94);r[T].copy(o[T]);let E=T===e?3.2:.6;o[T].add(z),o[T].y+=E*p*p,o[T].x+=Math.sin(y*1.1+T)*12e-5}o[0].copy(d);for(let T=0;T<6;T++)for(let z=0;z<e;z++){let E=o[z],v=o[z+1];g.copy(v).sub(E);let I=g.length()||1e-6,N=(I-i*Nt.scale.y)/I;z===0?v.addScaledVector(g,-N):(E.addScaledVector(g,.5*N),v.addScaledVector(g,-.5*N))}let b=ft.worldToLocal(o[e].clone().add(new x(0,.23*Nt.scale.y,0))),_=ls(b,_i,Jn)-.26;if(_<0){let T=b.clone().addScaledVector(Ur(Lo(dn.full),b),-_);o[e].add(ft.localToWorld(T).sub(ft.localToWorld(b.clone())))}zi(Kn)&&[[.23,.27],[0,.07]].forEach(([T,z])=>{let E=Kn.worldToLocal(o[e].clone().add(new x(0,T*Nt.scale.y,0))),v=ls(E,Rn,rn)-(z+.04)/Math.max(.001,Math.min(_t.scale.x,_t.scale.y,_t.scale.z)*Nt.scale.x);if(v<0){let I=G=>ls(G,Rn,rn),N=E.clone().addScaledVector(Ur(I,E),-v);o[e].add(Kn.localToWorld(N).sub(Kn.localToWorld(E.clone())))}}),Wl.forEach(T=>{if(!zi(T))return;T.getWorldPosition(g);let z=o[e].clone().add(new x(0,.23*Nt.scale.y,0)),E=z.distanceTo(g),v=(.135+.26)*Nt.scale.y;E<v&&o[e].add(z.sub(g).multiplyScalar((v-E)/Math.max(E,1e-4)))});let M=new Mt().copy(n.matrixWorld).invert(),C=l.attributes.position;for(let T=0;T<=e;T++)g.copy(o[T]).applyMatrix4(M),C.setXYZ(T,g.x,g.y,g.z);C.needsUpdate=!0,l.computeBoundingSphere(),g.copy(o[e]).applyMatrix4(M),h.position.copy(g);let w=o[e].clone().sub(o[e-1]).normalize();h.rotation.z=-Math.atan2(w.x,w.y)*.6,h.rotation.x=Math.atan2(w.z,w.y)*.6}),n},backpack:()=>{let n=ce(null),e=ne("#f59e0b",{roughness:.62,sheen:.3}),t=ne("#b45309",{roughness:.6}),i=.6,s=.46,r=.24,o=.47,a=-.312,l=new $e(i,s,r,6,.1);l.translate(0,o,a-r/2),wo(l,-1,a,r,.008),F(l,e,n,"item");let c=new $e(.42,.24,.09,4,.04);c.translate(0,o-.07,a-r+.015),F(c,t,n,"item");let h=rs(n,.15,{bg:"#78350f",size:.8,roughness:.6});return h.rotation.y=Math.PI,h.position.set(0,o-.06,a-r-.032),nn([new x(-.22,o+.17,a-r+.01),new x(-.1,o+.215,a-r*.55),new x(.1,o+.215,a-r*.55),new x(.22,o+.17,a-r+.01)],.008,t,n,!1,24),F(new $e(.03,.05,.012,2,.005),Le.silver,n,"item").position.set(.22,o+.15,a-r+0),F(new tn(.06,.016,8,20,Math.PI),t,n,"item").position.set(0,o+s/2-.01,a-r*.45),Xh(n,ne("#92400e",{roughness:.7}),o-.16,o+.2),n},cape:()=>e1("#8b5cf6","#6d28d9"),wings:()=>{let n=ce(null),e=new xn;e.moveTo(0,0),e.bezierCurveTo(.15,.35,.55,.58,.8,.52),e.quadraticCurveTo(.74,.32,.65,.34),e.quadraticCurveTo(.58,.16,.47,.2),e.quadraticCurveTo(.37,.02,.26,.08),e.quadraticCurveTo(.13,-.08,0,0);let t=new gi(e,{depth:.022,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2});t.translate(0,0,-.011);let i=new Ve({color:"#e0f2fe",roughness:.25,sheen:1,sheenColor:new ye("#bae6fd"),clearcoat:.6,iridescence:.7,transmission:.25,thickness:.05}),s=new $e(.22,.16,.1,3,.045);s.translate(0,.52,-.36),wo(s,-1,-.312,.1,.006),F(s,ne("#e0f2fe",{roughness:.35,clearcoat:.6}),n,"item");let r=[-1,1].map(o=>{let a=ce(n,o*.07,.5,-.41),l=ce(a);l.rotation.set(-.62,0,o*.18);let c=F(t,i,l,"item");return c.scale.x=o,a});return Ni(n,o=>{let a=.28+Math.sin(o*4.2)*.2;r[0].rotation.y=a,r[1].rotation.y=-a}),n},jetpack:()=>{let n=ce(null),e=ne("#334155",{roughness:.4,clearcoat:.5}),t=-.312,i=.47,s=new $e(.5,.4,.09,4,.04);s.translate(0,i,t-.045),wo(s,-1,t,.09,.006),F(s,e,n,"item");let r=ht(512,256,(a,l,c)=>{let h=a.createLinearGradient(0,0,l,0);h.addColorStop(0,"#94a3b8"),h.addColorStop(.5,"#e2e8f0"),h.addColorStop(1,"#94a3b8"),a.fillStyle="#cbd5e1",a.fillRect(0,0,l,c),a.fillStyle="#ef4444",a.fillRect(0,c*.06,l,c*.07),a.fillRect(0,c*.87,l,c*.07),Nr(a,l*.5,c*.5,c*.46,{fg:"#0f172a",dot:"#16a34a"})}),o=new Ve({map:r,metalness:.75,roughness:.28,clearcoat:.6});return[-1,1].forEach(a=>{let l=a*.155,c=t-.09-.075;F(new qe(.105,.105,.36,32),o,n,"item").position.set(l,i+.02,c),Pp(.105,.1,.105,ne("#ef4444",{roughness:.3,clearcoat:1}),n).position.set(l,i+.2,c),F(new qe(.058,.085,.08,20),e,n,"item").position.set(l,i-.2,c);let h=new tt(new Ui(.07,.3,16),new qt({color:"#fb923c",transparent:!0,opacity:.85,blending:Ci,depthWrite:!1}));h.rotation.x=Math.PI,h.position.set(l,i-.38,c),n.add(h);let f=new tt(new Ui(.035,.18,12),new qt({color:"#fde68a",transparent:!0,opacity:.95,blending:Ci,depthWrite:!1}));f.rotation.x=Math.PI,f.position.set(l,i-.33,c),n.add(f),Ni(h,()=>{let u=.8+Math.random()*.45;h.scale.set(1,u,1),f.scale.set(1,.7+Math.random()*.5,1)})}),Xh(n,ne("#1f2937",{roughness:.6}),i-.14,i+.18),n.userData.hover=!0,n},bumbag:()=>{let n=ce(null),e=[];for(let l=0;l<16;l++){let c=l/16*Math.PI*2;e.push(new x(Math.sin(c)*.42,.37,Math.cos(c)*.34))}F(Ns(Xn,e,{w:.045,t:.014,off:.01,closed:!0,seg:120}),ne("#1f2937",{roughness:.6}),n,"item");let t=.31,i=new $e(.34,.17,.12,4,.055);i.translate(0,.35,t+.06),wo(i,1,t,.12,.012),F(i,ne("#ec4899",{roughness:.5}),n,"item");let s=t+.12+.002;return F(new Vn(.27,.008,.008),ne("#9d174d"),n,"item").position.set(0,.395,s-.01),rs(n,.085,{bg:"#ffffff",fg:"#ec4899",dot:"#22c55e",size:.8}).position.set(0,.338,s),F(new $e(.02,.035,.008,2,.004),Le.silver,n,"item").position.set(.12,.38,s),n},crossbody:()=>{let n=ce(null),e=[new x(.3,.8,0),new x(.22,.7,.3),new x(0,.52,.33),new x(-.24,.36,.3),new x(-.42,.3,0),new x(-.24,.38,-.3),new x(.02,.56,-.33),new x(.24,.72,-.28)];F(Ns(Xn,e,{w:.04,t:.012,off:.01,closed:!0,seg:120}),ne("#7c2d12",{roughness:.6}),n,"item").userData.underHead=!0;let t=.27,i=new $e(.25,.2,.08,3,.03);i.translate(-.26,.31,t+.04),wo(i,1,t,.08,.012),F(i,ne("#a16207",{roughness:.55}),n,"item");let s=zs(Rn,rn,-.26,.36-ai)+.012+.08,r=F(new $e(.25,.1,.02,3,.008),ne("#854d0e",{roughness:.55}),n,"item");r.position.set(-.26,.37,s),r.rotation.y=-.35;let o=rs(n,.07,{bg:"#fde68a",fg:"#78350f",dot:"#16a34a",size:.8,round:!0});return o.position.set(-.26,.36,s+.012),o.rotation.y=-.35,n},moneysack:()=>{let n=ce(null,.85,0,.3),e=[[.001,0],[.12,.01],[.2,.06],[.23,.15],[.2,.25],[.12,.31],[.06,.34],[.08,.38],[.11,.41],[.001,.42]].map(([r,o])=>new K(r,o)),t=ht(256,128,(r,o,a)=>{r.fillStyle="#d6b37a",r.fillRect(0,0,o,a),r.fillStyle="#78350f",r.font=`800 ${a*.5}px 'DM Sans', Arial`,r.textAlign="center",r.textBaseline="middle",r.fillText("\xA3",o*.5,a*.58)});F(new uo(e,36,Math.PI),new Ve({map:t,roughness:.9,sheen:.6}),n,"item").scale.set(1,1,.9);let s=F(new tn(.065,.015,8,20),ne("#a16207",{roughness:.8}),n,"item");return s.rotation.x=Math.PI/2,s.position.y=.345,n.rotation.set(0,-.6,-.05),n.userData.sparkle=!0,n},round:()=>{let n=ce(null),e=ne("#f59e0b",{roughness:.3,metalness:.3});[-1,1].forEach(s=>{F(new tn(.125,.02,10,36),e,n,"item").position.set(s*.18,0,.05)});let t=F(new qe(.014,.014,.11,8),e,n,"item");t.rotation.z=Math.PI/2,t.position.set(0,.03,.05);let i=new Ve({color:"#fff7ed",transparent:!0,opacity:.12,roughness:0,clearcoat:1});return[-1,1].forEach(s=>{let r=F(new Di(.115,32),i,n,"item");r.position.set(s*.18,0,.05),r.castShadow=!1}),n},star:()=>{let n=ce(null),e=new xn,t=new Qi;for(let o=0;o<10;o++){let a=o/10*Math.PI*2+Math.PI/2,l=o%2?.075:.16,c=Math.cos(a)*l,h=Math.sin(a)*l;o?e.lineTo(c,h):e.moveTo(c,h);let f=o%2?.045:.105,u=Math.cos(a)*f,d=Math.sin(a)*f;o?t.lineTo(u,d):t.moveTo(u,d)}e.holes.push(t);let i=new gi(e,{depth:.025,bevelEnabled:!0,bevelThickness:.01,bevelSize:.008,bevelSegments:2}),s=ne("#f472b6",{roughness:.25});[-1,1].forEach(o=>F(i,s,n,"item").position.set(o*.18,0,.03));let r=F(new qe(.014,.014,.1,8),s,n,"item");return r.rotation.z=Math.PI/2,r.position.set(0,.02,.045),n},shades:()=>{let n=ce(null),e=new xn,t=.28,i=.19,s=.07;e.moveTo(-t/2+s,-i/2),e.lineTo(t/2-s,-i/2),e.quadraticCurveTo(t/2,-i/2,t/2,-i/2+s),e.lineTo(t/2,i/2),e.lineTo(-t/2,i/2),e.lineTo(-t/2,-i/2+s),e.quadraticCurveTo(-t/2,-i/2,-t/2+s,-i/2);let r=new gi(e,{depth:.02,bevelEnabled:!0,bevelThickness:.012,bevelSize:.012,bevelSegments:3}),o=new Ve({color:"#0b0f19",roughness:.04,clearcoat:1,transparent:!0,opacity:.9,metalness:.2});return[-1,1].forEach(l=>F(r,o,n,"item").position.set(l*.18,0,.03)),F(new $e(.62,.035,.03,2,.012),ne("#111827",{roughness:.3}),n,"item").position.set(0,.095,.05),n},visor:()=>{let n=ce(null),e=new Ve({color:"#22d3ee",emissive:"#0891b2",emissiveIntensity:.7,roughness:.05,transparent:!0,opacity:.55,clearcoat:1,side:mt,depthWrite:!1}),t=F(Us(1.18,.22,0,.02,_i,Jn,.055,40,6),e,n,"item"),i=F(Us(.92,.18,0,-.016,fu,kl,.05,40,6),e,n,"item");t.castShadow=i.castShadow=!1,n.userData.full=t,n.userData.baby=i;let s=new qt({color:"#ecfeff"}),r=new tt(Us(.3,.018,-.3,.07,_i,Jn,.062,10,1),s);return n.add(r),n.userData.full2=r,n},tophat:(n=dn.full)=>{let e=ce(null,0,-n.half[1],0),t=ne("#111827",{roughness:.4,clearcoat:.5,side:mt}),i=Do(72),s=n.half[1]-.1,r=.5,o=i.map(u=>Ar(n,u,s,.03)),a=(u,d)=>o.map(g=>new x(g.x*u,d,g.z*u)),c=[[0,1],[.12,.98],[.55,.965],[.9,.995],[.98,1]].map(([u,d])=>a(d,s+u*r));c.push(a(.985,s+r),a(.7,s+r),a(.3,s+r),a(0,s+r)),F(Oi(c),t,e,"item"),F(Oi([a(1.012,s+.012),a(.995,s+.1)]),ne("#dc2626",{roughness:.55,side:mt}),e,"item"),F(new $e(.085,.06,.02,2,.008),Le.gold,e,"item").position.copy(a(1,s+.056)[36]).add(new x(0,0,.012));let f=F(Wh(a(1,s+.004),i,{w:()=>.13,dy:(u,d)=>(.08*Math.pow(Math.sin(d),2)-.012)*u*u,thick:.024}),t,e,"item");return f.castShadow=!0,e},beret:(n=dn.full)=>{let e=ce(null,0,-n.half[1],0),t=ne("#b91c1c",{roughness:.92,clearcoat:0,sheen:1,sheenColor:new ye("#fecaca"),side:mt}),i=h=>n.half[1]-.115+.045*Math.sin(h),s=ns(n,{yb:i,yt:h=>i(h)+.045,off:.024,m:3});F(s.geo,t,e,"item");let r=s.rings[s.rings.length-1],o=Math.max(...r.map(h=>h.y)),l=[[1,0],[1.13,.025],[1.23,.06],[1.25,.1],[1.13,.145],[.8,.18],[.42,.198],[0,.205]].map(([h,f],u)=>r.map(d=>new x(d.x*h+.08*(u/7)*h,sn(d.y,o,Sn(u/3))+f,d.z*h)));return F(Oi(l),t,e,"item"),F(new qe(.018,.028,.06,10),t,e,"item").position.set(.08,o+.225,0),e},party:(n=dn.full)=>{let e=ce(null,0,-n.half[1],0),t=ht(256,256,(c,h,f)=>{c.fillStyle="#f472b6",c.fillRect(0,0,h,f),c.fillStyle="#fde047";for(let d=-h;d<h*2;d+=46)c.save(),c.translate(d,0),c.rotate(.6),c.fillRect(0,-f,20,f*3),c.restore();c.fillStyle="#60a5fa";let u=Qh(5);for(let d=0;d<26;d++)c.beginPath(),c.arc(u()*h,u()*f,5,0,7),c.fill()}),i=ss(n,Math.PI*.4,.74,0),s=Ur(Lo(n),i),r=ce(e);r.position.copy(i).addScaledVector(s,-.018),Qd(r,s);let o=F(new Ui(.17,.42,40,1,!0),new Ve({map:t,roughness:.55,clearcoat:.3,side:mt}),r,"item");o.position.y=.21;let a=F(new nt(.055,18,14),ne("#fde047",{roughness:.95,clearcoat:0,sheen:1}),r,"item");a.position.y=.43;let l=F(new tn(.165,.026,10,40),ne("#ffffff",{roughness:.95,clearcoat:0,sheen:1}),r,"item");return l.rotation.x=Math.PI/2,l.position.y=.03,Ni(a,c=>{a.position.x=Math.sin(c*3)*.008}),e},chef:(n=dn.full)=>{let e=ce(null,0,-n.half[1],0),t=n.screenTop,i=ne("#f8fafc",{roughness:.9,clearcoat:0,sheen:.8,sheenColor:new ye("#ffffff"),side:mt}),s=f=>t+.035-.07*(1-Math.cos(f))/2,r=ns(n,{yb:s,yt:f=>s(f)+.15,off:.03,m:6});F(r.geo,i,e,"item");let o=r.rings[r.rings.length-1],a=Math.max(...o.map(f=>f.y)),l=r.A,c=[[1,0],[1.1,.05],[1.2,.15],[1.23,.26],[1.15,.36],[.93,.43],[.56,.47],[.22,.485],[0,.49]],h=c.map(([f,u],d)=>o.map((g,y)=>{let m=1+.05*Math.sin(l[y]*9)*Math.sin(Math.PI*d/(c.length-1));return new x(g.x*f*m,sn(g.y,a,Math.min(1,d/2))+u,g.z*f*m)}));return F(Oi(h),i,e,"item"),nn(r.rings[0],.014,ne("#e2e8f0",{roughness:.9}),e,!0,144),e},flowercrown:(n=dn.full)=>{let e=ce(null,0,-n.half[1],0),t=Do(64),i=t.map(a=>Ar(n,a,n.half[1]-.13,.026)),s=ne("#16a34a",{roughness:.7});nn(i,.02,s,e,!0,128);let r=ne("#22c55e",{roughness:.6});for(let a=2;a<64;a+=5){let l=i[a],c=i[(a+1)%64],h=F(new nt(1,12,8),r,e,"item");h.position.copy(l).add(new x(0,.012,0)),h.scale.set(.045,.012,.022),h.lookAt(c.clone().add(new x(0,.04,0)))}let o=["#f9a8d4","#fde047","#ffffff","#c4b5fd","#fb7185","#fde047","#f9a8d4","#ffffff","#c4b5fd"];return o.forEach((a,l)=>{let c=i[Math.round(l*64/o.length)%64],h=new x(c.x,0,c.z).normalize().add(new x(0,.75,0)).normalize(),f=ce(e);f.position.copy(c).addScaledVector(h,.012),f.quaternion.setFromUnitVectors(new x(0,0,1),h);for(let u=0;u<5;u++){let d=u/5*Math.PI*2,g=F(new nt(.035,12,10),ne(a,{roughness:.5,sheen:1}),f,"item");g.position.set(Math.cos(d)*.038,Math.sin(d)*.038,0),g.scale.z=.45}F(new nt(.022,10,8),ne("#f59e0b"),f,"item").position.z=.012}),e},puffer_collar:()=>{let n=F(new tn(.31,.075,16,40),ne("#0ea5e9",{roughness:.4,clearcoat:.7}),null,"item");return n.rotation.x=Math.PI/2,n.position.set(0,.77,.01),n.scale.set(1.2,1.05,1),n},medal:()=>{let n=ce(null);[-1,1].forEach(i=>{let s=F(new $e(.07,.3,.012,2,.004),ne(i<0?"#2563eb":"#dc2626",{roughness:.6}),n,"item");s.position.set(i*.06,.63,.335),s.rotation.z=i*.38});let e=ht(256,256,(i,s,r)=>{let o=i.createRadialGradient(s*.4,r*.35,10,s/2,r/2,s/2);o.addColorStop(0,"#fff3c4"),o.addColorStop(.6,"#f5c542"),o.addColorStop(1,"#b7791f"),i.fillStyle=o,i.fillRect(0,0,s,r),i.fillStyle="#7c4a03",i.font=`800 ${r*.55}px -apple-system, Arial, sans-serif`,i.textAlign="center",i.textBaseline="middle",i.fillText("1",s/2,r*.54)}),t=F(new qe(.085,.085,.02,40),[Le.gold,new Ve({map:e,metalness:.8,roughness:.25,clearcoat:.7}),Le.gold],n,"item");return t.rotation.x=Math.PI/2,t.position.set(0,.47,.345),n.userData.sparkle=!0,n},pearls:()=>{let n=ce(null),e=new Ve({color:"#fdf8f2",roughness:.15,clearcoat:1,sheen:1,sheenColor:new ye("#fbcfe8"),iridescence:.4});for(let t=0;t<30;t++){let i=t/30*Math.PI*2,s=Math.max(0,Math.cos(i));F(new nt(.024,14,10),e,n,"item").position.set(Math.sin(i)*.31,.765-.15*Math.pow(s,1.6),Math.cos(i)*.3+.04)}return n},bandana:()=>{let n=ce(null),e=ht(256,256,(l,c,h)=>{l.fillStyle="#dc2626",l.fillRect(0,0,c,h),l.fillStyle="#ffffff";for(let f=12;f<h;f+=32)for(let u=f/32%2*16;u<c;u+=32)l.beginPath(),l.arc(u,f,5,0,7),l.fill();l.strokeStyle="#fff",l.lineWidth=4,l.strokeRect(10,10,c-20,h-20)}),t=new xn;t.moveTo(-.24,0),t.lineTo(.24,0),t.lineTo(0,-.24),t.closePath();let i=new yo(t,8),s=i.attributes.uv,r=i.attributes.position;for(let l=0;l<r.count;l++){s.setXY(l,r.getX(l)/.48+.5,-r.getY(l)/.24);let c=r.getX(l),h=r.getY(l);r.setZ(l,-.06*(c*c)/.06+.02*(h/-.24))}i.computeVertexNormals();let o=F(i,new Ve({map:e,roughness:.85,side:mt}),n,"item");o.position.set(0,.74,.34),o.rotation.x=-.18;let a=F(new tn(.33,.03,10,40),new Ve({map:e,roughness:.85}),n,"item");return a.rotation.x=Math.PI/2,a.scale.set(1.08,.9,1),a.position.y=.76,n},phone:()=>{let n=ce(null),e=F(new $e(.13,.24,.018,3,.012),ne("#111827",{roughness:.25,clearcoat:1,metalness:.3}),n,"item"),t=document.createElement("canvas");t.width=128,t.height=240;let i=t.getContext("2d"),s=new Ts(t);s.colorSpace=zt;let r=f=>{i.fillStyle="#0b1220",i.fillRect(0,0,128,240),i.fillStyle="#121b2c",i.fillRect(8,14-f%60,112,44),i.fillStyle="#34d399",i.font="700 16px -apple-system, Arial",i.fillText("\xA3128",16,42-f%60),i.strokeStyle="#34d399",i.lineWidth=3,i.beginPath();for(let u=0;u<10;u++)i.lineTo(10+u*12,150-(u*7+Math.sin(u+f*.05)*6)-f%60*.3);i.stroke();for(let u=0;u<4;u++)i.fillStyle="#18233a",i.fillRect(8,168+u*22-f%22,112,16);s.needsUpdate=!0};r(0),n.userData.drawScreen=r;let o=document.createElement("canvas");o.width=192,o.height=130;let a=o.getContext("2d");n.userData.selfie=(f,u)=>{if(f==="flash"){i.fillStyle="#ffffff",i.fillRect(0,0,128,240),s.needsUpdate=!0;return}if((f==="view"||!n.userData.took)&&(Wo(a,192,130,{expr:f==="view"?"big":"wink",col:Fr(),glow:.9,t:u}),n.userData.took=f!=="view"),i.fillStyle="#0b1220",i.fillRect(0,0,128,240),f==="view"){let d=i.createLinearGradient(0,0,0,240);d.addColorStop(0,"#1e3a5f"),d.addColorStop(1,"#0f172a"),i.fillStyle=d,i.fillRect(0,20,128,170),i.fillStyle="#e2e8f0",Tn(i,16,52,96,90,30),i.fill(),i.drawImage(o,22,64,84,57),i.strokeStyle="rgba(255,255,255,0.5)",i.lineWidth=1;for(let g=1;g<3;g++)i.beginPath(),i.moveTo(g*128/3,20),i.lineTo(g*128/3,190),i.stroke(),i.beginPath(),i.moveTo(0,20+g*170/3),i.lineTo(128,20+g*170/3),i.stroke();i.fillStyle="#ffffff",i.beginPath(),i.arc(64,214,14,0,7),i.fill(),i.strokeStyle="#0b1220",i.lineWidth=3,i.beginPath(),i.arc(64,214,10,0,7),i.stroke()}else{i.fillStyle="#111827",i.fillRect(0,0,128,240),i.fillStyle="#f8fafc",Tn(i,12,38,104,140,6),i.fill();let d=i.createLinearGradient(0,46,0,136);d.addColorStop(0,"#38bdf8"),d.addColorStop(1,"#a78bfa"),i.fillStyle=d,i.fillRect(20,46,88,90),i.fillStyle="#e2e8f0",Tn(i,30,58,68,64,22),i.fill(),i.drawImage(o,34,68,60,41),i.fillStyle="#0f172a",i.font="700 13px -apple-system, Arial",i.textAlign="center",i.fillText("me + my stash",64,160),i.fillStyle="#fb7185",i.font="700 22px -apple-system, Arial",i.fillText("\u2665 1",64,206)}s.needsUpdate=!0};let l=new tt(new fn(.115,.215),new qt({map:s}));l.position.z=-.0095,l.rotation.y=Math.PI,n.add(l),l.userData.part="item";let c=F(new qe(.012,.012,.006,16),ne("#334155",{roughness:.1}),n,"item");return c.rotation.x=Math.PI/2,c.position.set(-.035,.09,.011),rs(n,.05,{size:.9,fg:"#e2e8f0",dot:"#34d399"}).position.set(0,-.01,.0095),n},icecream:()=>{let n=ce(null),e=ht(128,128,(a,l,c)=>{a.fillStyle="#d6a061",a.fillRect(0,0,l,c),a.strokeStyle="#a16207",a.lineWidth=4;for(let h=-l;h<l*2;h+=18)a.beginPath(),a.moveTo(h,0),a.lineTo(h+c,c),a.moveTo(h,c),a.lineTo(h+c,0),a.stroke()},{repeat:[2,1]}),t=F(new Ui(.055,.18,28,1,!0),new Ve({map:e,roughness:.8,side:mt}),n,"item");t.rotation.x=Math.PI,t.position.y=-.03;let i=F(new nt(.065,28,20),ne("#f9a8d4",{roughness:.6,clearcoat:.3}),n,"item");i.position.y=.085,i.scale.y=.92;let s=F(new nt(.058,28,20),ne("#a7f3d0",{roughness:.6,clearcoat:.3}),n,"item");s.position.y=.17,s.scale.y=.9;let r=F(new nt(.02,16,12),ne("#dc2626",{roughness:.15,clearcoat:1}),n,"item");r.position.y=.235;let o=F(new nt(.014,10,8),ne("#f9a8d4",{roughness:.5}),n,"item");return o.position.set(.05,.05,.02),o.scale.y=1.6,Ni(o,a=>{let l=a*.25%1;o.position.y=.06-l*.07,o.scale.setScalar(l<.9?1:.001),o.scale.y=l<.9?1.6:.001}),n.userData.scoops=[i,s],n},piggy:()=>{let n=ce(null),e=ne("#f9a8d4",{roughness:.3,clearcoat:.8}),t=ne("#db2777",{roughness:.4});F(new nt(.11,32,24),e,n,"item").scale.set(1,.88,1.3);let s=F(new qe(.04,.045,.03,24),e,n,"item");s.rotation.x=Math.PI/2,s.position.z=.15,[-1,1].forEach(o=>{F(new nt(.008,8,6),t,n,"item").position.set(o*.014,0,.166);let a=bl(.03,.05,e,n,12);a.position.set(o*.06,.09,.07),a.rotation.z=-o*.4,[-1,1].forEach(l=>{F(new qe(.02,.018,.04,12),e,n,"item").position.set(o*.06,-.09,l*.07)})}),[-1,1].forEach(o=>{F(new nt(.01,8,6),ne("#111827"),n,"item").position.set(o*.04,.035,.125)});let r=F(new $e(.05,.008,.014,1,.003),ne("#111827"),n,"item");return r.position.y=.097,nn([new x(0,.01,-.14),new x(.02,.04,-.17),new x(-.01,.06,-.17),new x(.01,.05,-.155)],.006,e,n,!1,20),n.rotation.y=.5,n.scale.setScalar(1.15),n},coffee:()=>{let n=ce(null),e=F(new qe(.075,.058,.2,32,1,!0),ne("#f8fafc",{roughness:.75,side:mt}),n,"item"),t=ht(256,64,(o,a,l)=>{o.fillStyle="#92400e",o.fillRect(0,0,a,l),o.fillStyle="#fde68a",o.font="800 30px -apple-system, Arial",o.textAlign="center",o.textBaseline="middle",o.fillText("\u2605 STASH \u2605",a/2,l/2+2)}),i=F(new qe(.073,.066,.075,32,1,!0),new Ve({map:t,roughness:.9,side:mt}),n,"item");i.position.y=-.005,i.scale.setScalar(1.015);let s=F(new qe(.08,.08,.025,32),ne("#1f2937",{roughness:.4}),n,"item");s.position.y=.112;let r=F(new qe(.068,.078,.02,32),ne("#334155",{roughness:.4}),n,"item");return r.position.y=.13,F(new qe(.075,.075,.004,32),ne("#3f2a1d"),n,"item").position.y=.098,n.userData.steam=!0,n},receipt:()=>{let n=ce(null),e=ht(128,512,(r,o,a)=>{r.fillStyle="#fafaf9",r.fillRect(0,0,o,a),r.fillStyle="#78716c",r.font="700 14px Menlo, monospace",r.fillText("STASH MART",18,26);for(let l=0;l<16;l++)r.fillRect(12,50+l*24,40+Math.random()*30,5),r.fillRect(o-40,50+l*24,26,5);r.fillStyle="#111827",r.font="800 16px Menlo, monospace",r.fillText("TOTAL \xA312",14,a-30)}),t=new fn(.12,.36,1,24),i=t.attributes.position;for(let r=0;r<i.count;r++){let o=i.getY(r);i.setZ(r,Math.max(0,-o-.05)*Math.max(0,-o-.05)*1.6)}t.computeVertexNormals();let s=F(t,new Ve({map:e,roughness:.95,side:mt}),n,"item");return s.position.y=-.17,s.castShadow=!0,n.userData.strip=s,n},guitar:()=>{let n=ce(null),e=ne("#c2763a",{roughness:.45,clearcoat:.9}),t=ne("#3f2a1d",{roughness:.5}),i=new xn;i.absarc(0,-.12,.16,0,Math.PI*2,!1);let s=new xn;s.absarc(0,.1,.12,0,Math.PI*2,!1);let r=new gi(i,{depth:.07,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2,curveSegments:32}),o=new gi(s,{depth:.07,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2,curveSegments:32}),a=ce(n,.2,.36,-.335);a.rotation.x=-.34;let l=ce(a);l.rotation.set(0,Math.PI,.66),l.scale.setScalar(1.25),F(r,e,l,"item"),F(o,e,l,"item"),F(new Di(.045,24),ne("#1c1008"),l,"item").position.set(0,0,.081),F(new $e(.09,.02,.012,2,.004),t,l,"item").position.set(0,-.16,.083),rs(l,.07,{bg:"#0f172a",size:.82,round:!0}).position.set(.075,-.2,.0805),F(new $e(.05,.42,.03,2,.01),t,l,"item").position.set(0,.42,.05),F(new $e(.07,.1,.03,2,.01),t,l,"item").position.set(0,.67,.05);for(let y=0;y<4;y++)F(new qe(.0025,.0025,.62,4),Le.silver,l,"item").position.set(-.012+y*.008,.25,.083);let g=ne("#111827",{roughness:.6});return F(Ns(Xn,[new x(.34,.3,-.22),new x(.4,.3,.05),new x(.24,.4,.3),new x(0,.55,.32),new x(-.22,.7,.28),new x(-.3,.8,0),new x(-.22,.72,-.28),new x(-.12,.66,-.31)],{w:.05,t:.014,off:.012}),g,n,"item").userData.underHead=!0,n},skateboard:()=>{let n=ce(null),e=ht(1024,256,(a,l,c)=>{let h=a.createLinearGradient(0,0,l,0);h.addColorStop(0,"#22d3ee"),h.addColorStop(.5,"#a78bfa"),h.addColorStop(1,"#f472b6"),a.fillStyle=h,a.fillRect(0,0,l,c),Nr(a,l*.3,c*.5,c*.78,{fg:"#0f172a",dot:"#fde047"}),a.fillStyle="#0f172a",a.font=`800 ${c*.42}px 'DM Sans', 'Arial Black', Arial, sans-serif`,a.textAlign="left",a.textBaseline="middle",a.fillText("STASH",l*.42,c*.54)}),t=ce(n,0,.45,-.37);t.rotation.z=.12;let i=new $e(.96,.26,.026,5,.012),s=i.attributes.position;for(let a=0;a<s.count;a++){let l=s.getX(a),c=Math.max(0,Math.abs(l)-.36)/.12;s.setZ(a,s.getZ(a)+c*c*.05)}i.computeVertexNormals();let r=ne("#111827",{roughness:.95,clearcoat:0}),o=ne("#1f2937");return F(i,[o,o,o,o,r,new Ve({map:e,roughness:.4,clearcoat:.6})],t,"item"),[-1,1].forEach(a=>{F(new $e(.03,.17,.03,2,.008),Le.silver,t,"item").position.set(a*.3,0,-.03),[-1,1].forEach(c=>{F(new qe(.032,.032,.032,20),ne("#fde68a",{roughness:.5}),t,"item").position.set(a*.3,c*.095,-.052)})}),Xh(n,ne("#111827",{roughness:.6}),.32,.6),n},tote:()=>{let n=ce(null),e=ht(256,288,(l,c,h)=>{l.fillStyle="#f5f0e6",l.fillRect(0,0,c,h),l.fillStyle="rgba(0,0,0,0.04)";for(let f=0;f<c;f+=3)l.fillRect(f,0,1,h);Nr(l,c/2,h*.4,c*.5,{bg:"#0f172a",fg:"#ffffff",dot:"#22c55e"}),l.fillStyle="#0f172a",l.font=`800 ${h*.13}px 'DM Sans', 'Arial Black', Arial, sans-serif`,l.textAlign="center",l.textBaseline="middle",l.fillText("STASH",c/2,h*.8)}),t=ne("#ece4d4",{roughness:.95}),i=new Ve({map:e,roughness:.95}),s=F(new $e(.26,.29,.06,3,.02),[t,t,t,t,i,i],n,"item");s.position.set(.42,.33,-.37),s.rotation.set(0,.62,.04),s.updateMatrix();let r=new x(-.1,.13,0).applyMatrix4(s.matrix),o=new x(.1,.13,0).applyMatrix4(s.matrix),a=[[.34,.58,-.24],[.3,.66,-.13],[.2,.8,-.02],[.27,.68,-.27],[.35,.58,-.31]].map(([l,c,h])=>os(Xn,new x(l,c,h),.02));return F(Ns(Xn,a,{w:.034,t:.012,off:.012,seg:50}),t,n,"item").userData.underHead=!0,nn([r,r.clone().lerp(a[0],.5).add(new x(0,.02,0)),a[0]],.012,t,n,!1,12),nn([o,o.clone().lerp(a[4],.5).add(new x(0,.02,0)),a[4]],.012,t,n,!1,12),n},hearts:()=>{let n=ce(null),e=new xn;e.moveTo(0,-.09),e.bezierCurveTo(-.17,0,-.11,.12,0,.05),e.bezierCurveTo(.11,.12,.17,0,0,-.09);let t=new Qi;t.moveTo(0,-.065),t.bezierCurveTo(-.13,0,-.085,.09,0,.03),t.bezierCurveTo(.085,.09,.13,0,0,-.065),e.holes.push(t);let i=new gi(e,{depth:.02,bevelEnabled:!0,bevelThickness:.008,bevelSize:.006,bevelSegments:2,curveSegments:18}),s=ne("#ef4444",{roughness:.25}),r=new xn(t.getPoints(24)),o=new Ve({color:"#fb7185",transparent:!0,opacity:.45,roughness:.05,clearcoat:1});[-1,1].forEach(l=>{F(i,s,n,"item").position.set(l*.18,0,.03);let c=F(new yo(r),o,n,"item");c.position.set(l*.18,0,.04),c.castShadow=!1});let a=F(new qe(.012,.012,.12,8),s,n,"item");return a.rotation.z=Math.PI/2,a.position.set(0,.03,.045),n},goggles:()=>{let n=ce(null),e=ht(256,64,(r,o,a)=>{let l=r.createLinearGradient(0,0,o,a);l.addColorStop(0,"#f97316"),l.addColorStop(.5,"#facc15"),l.addColorStop(1,"#a855f7"),r.fillStyle=l,r.fillRect(0,0,o,a),r.fillStyle="rgba(255,255,255,0.35)",r.fillRect(o*.1,a*.15,o*.25,a*.12)}),t=F(Us(1,.28,0,.06,_i,Jn,.045,40,8),ne("#111827",{roughness:.4}),n,"item"),i=F(Us(.9,.2,0,.06,_i,Jn,.06,40,8),new Ve({map:e,roughness:.05,metalness:.4,clearcoat:1}),n,"item");t.castShadow=i.castShadow=!1;let s=Do(72).map(r=>Ar(dn.full,r,.15,.04));return nn(s,.035,ne("#2563eb",{roughness:.7}),n,!0,144),n.userData.onHead=!0,n},fitband:()=>{let n=ce(null),e=ht(256,32,(r,o,a)=>{r.fillStyle="#1f2937",r.fillRect(0,0,o,a),r.strokeStyle="#374151",r.lineWidth=2;for(let l=0;l<o;l+=6)r.beginPath(),r.moveTo(l,0),r.lineTo(l+3,a),r.stroke()},{repeat:[3,1]}),t=F(new tn(.084,.024,12,40),new Ve({map:e,roughness:.95,sheen:.6}),n,"item");t.rotation.x=Math.PI/2,t.scale.set(1,1,1.25),F(new $e(.075,.032,.05,3,.012),ne("#0b0f19",{roughness:.3,clearcoat:1}),n,"item").position.set(0,0,.1);let s=F(new fn(.014,.014),qx("#34d399",2.2),n,"item");return s.position.set(.024,.017,.1),s.rotation.x=-Math.PI/2,Ni(s,r=>{s.material.emissiveIntensity=1+Math.max(0,Math.sin(r*7.5))*2.5}),n},beads:()=>{let n=ce(null),e=["#f472b6","#fde047","#60a5fa","#34d399","#a78bfa","#fb923c"];for(let i=0;i<14;i++){let s=i/14*Math.PI*2;F(new nt(.022,14,10),ne(e[i%e.length],{roughness:.2,clearcoat:1}),n,"item").position.set(Math.cos(s)*.088,0,Math.sin(s)*.088)}return F(new $e(.04,.04,.03,2,.008),ne("#ffffff",{roughness:.3}),n,"item").position.set(0,0,.1),n},sport:()=>ml("#a3e635","#0b1220"),classic:()=>ml("#92400e","#fde68a",!0),smart:()=>ml("#111827","led"),diamond:()=>ml("#e5e7eb","gem")};function ml(n,e,t){let i=ce(null),s=F(new tn(.084,.026,10,30),ne(n,{roughness:.4,metalness:n==="#e5e7eb"?.9:0}),i,"item");s.rotation.x=Math.PI/2;let r=ce(i,0,0,.095);if(e==="led"){let o=F(new $e(.1,.1,.03,2,.02),ne("#111827"),r,"item"),a=F(new fn(.075,.075),Le.led,r,"item");a.position.z=.017}else if(e==="gem"){F(new qe(.05,.05,.03,24),Le.silver,r,"item").rotation.x=Math.PI/2;let o=F(new go(.045),new Ve({color:"#e0f2fe",roughness:0,metalness:0,clearcoat:1,emissive:"#7dd3fc",emissiveIntensity:.4}),r,"item");o.position.z=.03,i.userData.sparkle=!0}else{let o=F(new qe(.055,.055,.03,28),t?Le.gold:ne("#1f2937"),r,"item");o.rotation.x=Math.PI/2;let a=F(new Di(.045,28),ne(e,{roughness:.3}),r,"item");a.position.z=.016}return i}var _u=n=>n==="baby"?dn.baby:n==="teen"||n==="grown"?dn.pods:dn.full;function vu(n,e,t=Fn()){if(n!=="hat")return e;let i=_u(t).key;return e+"@"+(i==="p"&&e!=="headphones"?"f":i)}function gl(n,e){if(!Ct.has(n)){let t=e();Ct.set(n,t)}return Ct.get(n)}function qh(n,e){n.parent!==e&&e.add(n)}var Zn={shell:new ye("#eef2f7"),shade:new ye("#c3ccd9")};function kr(){let n=Fn(),e=n==="baby",t=u=>!e||dp.has(u);Ct.forEach(u=>{u.visible=!1}),Rt.visible=!1,Hh.visible=!1;for(let[u]of Ol){let d=Z.wear[u];if(!d||!Rr[d]||!t(u)||u==="top")continue;let g={hat:wp,glasses:Io,neck:Os,hand:on.holdFix,back:qd,bag:Yd,watch:Bt.wrist}[u],y=u==="hat"?gl(vu(u,d,n),()=>Rr[d](_u(n))):gl(d,Rr[d]);qh(y,d==="visor"||d==="goggles"?Jx:g),d==="goggles"&&(y.scale.setScalar(e?.86:1),y.position.set(0,e?-.05:0,e?-.02:0)),y.visible=!0,d==="visor"&&(y.userData.full.visible=!e,y.userData.full2.visible=!e,y.userData.baby.visible=e)}let i=t("hand")?Z.wear.hand:null,s=i&&xi[i]||{type:"open"};oi(on,s.type,s.r,s),oi(Bt,"open"),Z._held=i;let r=null,o=!1,a=!e&&Br[Z.wear.top]?Z.wear.top:null;if(a){let u=Br[a];if(Rt.material=Rp("t:"+a,u,Rt.userData.aspect||1),Rt.visible=!0,r=u.sleeve,o=!!u.long,Hh.material.color.set(u.hem||ql(u.base,"#000000",.3)),Hh.visible=!0,a==="hoodie"){let d=gl("hoodie_hood",Rr.hoodie_hood);qh(d,_t),d.visible=!0}if(u.extra&&Rr[u.extra]){let d=gl(u.extra,Rr[u.extra]);qh(d,_t),d.visible=!0}Rt.scale.set(u.puffy?1.08:1.045,u.puffy?1.05:1.035,u.puffy?1.1:1.06)}Os.position.z=Rt.visible?.035:0,Os.scale.set(Rt.visible?1.06:1,1,1),[Yd,qd].forEach(u=>u.scale.set(Rt.visible?Rt.scale.x*1.01:1,1,Rt.visible?Rt.scale.z*1.01:1));let l=cu();Le.shell.metalness=l.metal?.65:0,Le.shell.roughness=l.metal?.25:l.gloss?.3:.42,Le.shell.clearcoat=l.gloss?1:.6,Le.shell.sheen=l.gloss?.15:.4,Zn.shell.set(l.shell),Zn.shade.set(l.shade),Zn.sleeve=new ye(r||l.shell),Zn.fore=new ye(o?r:l.shell),Zn.longSleeve=o,Jd(Le.sleeve,!!r),Jd(Le.fore,o);let c=r?1.13:1,h=o?1.1:1;Z._armK={k:c,k2:h},[on,Bt].forEach(u=>{u.upper.scale.set(c,1,c),u.fore.scale.set(h,1,h)}),Zn.leg=new ye(l.shade);let f=t("hat")?Z.wear.hat:null;Z._antennaHidden=!!(f&&pp.has(f)),Z._hover=!e&&Z.wear.back==="jetpack",t1(),n1()}function t1(){let n=Fn(),e=n==="baby";Sp.visible=yu.visible=e,Gl.visible=gu.visible=!e,_t.visible=!e,pu.visible=!e,Mp.visible=e,on.g.visible=Bt.g.visible=!e,Wl.forEach(t=>{t.visible=n==="teen"||n==="grown"}),zr.visible=!Z._antennaHidden&&n!=="kid",e?(Po.scale.y=.45,Po.position.y=.063,Dr.position.y=.15,Dr.scale.setScalar(.75)):(Po.scale.y=1,Po.position.y=.14,Dr.position.y=.3,Dr.scale.setScalar(1)),as.visible=n==="grown"&&Z.life!=="dead",Vl.visible=n==="grown"&&!Rt.visible,qn.position.y=e?.1:.74,ft.position.y=e?.54:.5,e?(Io.position.set(0,-.016,.47),Io.scale.setScalar(.76)):(Io.position.set(0,.02,.5),Io.scale.setScalar(1)),Fo.position.z=e?.8:.85,vi.position.set(e?.2:.27,e?.08:.12,e?.4:.42)}function n1(){let n=Ol.map(([e])=>Z.wear[e]).filter(Boolean).map(e=>{var t;return(t=Object.values(au).flat().find(i=>i.id===e))==null?void 0:t.name}).filter(Boolean);$n.setAttribute("aria-label",`Stash, ${Z.stage}, ${cu().name} shell${n.length?", wearing "+n.join(", "):""}`)}var Xo={glow:Tp,heart:ht(128,128,(n,e)=>{n.fillStyle="#fb7185",n.shadowColor="#fb7185",n.shadowBlur=16,n.beginPath(),n.moveTo(e/2,e*.82),n.bezierCurveTo(e*.1,e*.55,e*.12,e*.18,e/2,e*.34),n.bezierCurveTo(e*.88,e*.18,e*.9,e*.55,e/2,e*.82),n.fill()}),spark:ht(64,64,Fl([[0,"rgba(255,255,240,1)"],[.2,"rgba(253,224,71,0.9)"],[.55,"rgba(251,146,60,0.25)"],[1,"rgba(251,146,60,0)"]])),star:ht(128,128,(n,e)=>{let t=n.createRadialGradient(e/2,e/2,0,e/2,e/2,e/2);t.addColorStop(0,"rgba(255,255,255,1)"),t.addColorStop(1,"rgba(255,255,255,0)"),n.fillStyle=t,n.beginPath(),n.moveTo(e/2,0),n.quadraticCurveTo(e*.55,e*.45,e,e/2),n.quadraticCurveTo(e*.55,e*.55,e/2,e),n.quadraticCurveTo(e*.45,e*.55,0,e/2),n.quadraticCurveTo(e*.45,e*.45,e/2,0),n.fill()}),z:ht(128,128,(n,e)=>{n.fillStyle="#cbd5e1",n.font=`600 ${e*.8}px Fredoka, 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("z",e/2,e/2)}),plus:ht(256,128,(n,e,t)=>{n.font=`800 ${t*.62}px 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.lineWidth=10,n.strokeStyle="rgba(4,20,14,0.85)",n.strokeText("+10",e/2,t/2),n.fillStyle="#fbbf24",n.fillText("+10",e/2,t/2)})};Xo.note=ht(128,128,(n,e)=>{n.fillStyle="#ffffff",n.beginPath(),n.ellipse(e*.38,e*.72,e*.16,e*.12,-.4,0,7),n.fill(),n.fillRect(e*.5,e*.18,e*.07,e*.55),n.beginPath(),n.moveTo(e*.57,e*.18),n.quadraticCurveTo(e*.85,e*.3,e*.78,e*.48),n.lineTo(e*.57,e*.34),n.fill()});var No=[];function Lt(n,e,t={}){if(No.length>170)return;let i=new Es({map:Xo[n],color:t.color||16777215,transparent:!0,depthWrite:!1,blending:t.add?Ci:Zi}),s=new Ss(i);s.position.copy(e);let r=t.size||.15;s.scale.set(r*(t.aspect||1),r,1),vt.add(s),No.push({s,v:(t.v||new x).clone(),g:t.g??0,life:t.life||1,age:0,size:r,aspect:t.aspect||1,grow:t.grow||0,drag:t.drag||0,wob:t.wob||0,ph:Math.random()*6})}function i1(n){for(let e=No.length-1;e>=0;e--){let t=No[e];if(t.age+=n,t.age>=t.life){vt.remove(t.s),t.s.material.dispose(),No.splice(e,1);continue}t.v.y-=t.g*n,t.drag&&t.v.multiplyScalar(1-t.drag*n),t.s.position.addScaledVector(t.v,n),t.wob&&(t.s.position.x+=Math.sin(t.age*6+t.ph)*t.wob*n);let i=t.age/t.life;t.s.material.opacity=i<.15?i/.15:1-Math.pow((i-.15)/.85,2);let s=t.size*(1+t.grow*t.age);t.s.scale.set(s*t.aspect,s,1)}}var El=[],s1=new qe(.07,.07,.018,28);function Xl(n,e=1,t=1){for(let i=0;i<e;i++){let s=new tt(s1,Le.gold);s.castShadow=!0,s.position.copy(n),vt.add(s),El.push({m:s,v:new x(Me(-.5,.5)*t,Me(2,2.8),Me(.4,.9)),w:new x(Me(4,9),Me(-3,3),Me(-2,2)),age:0,bounced:0})}}function r1(n){for(let e=El.length-1;e>=0;e--){let t=El[e];if(t.age+=n,t.v.y-=6.5*n,t.m.position.addScaledVector(t.v,n),t.m.rotation.x+=t.w.x*n,t.m.rotation.y+=t.w.y*n,t.m.position.y<.01&&(t.m.position.y=.01,t.bounced<2?(t.v.y=-t.v.y*.4,t.v.x*=.6,t.v.z*=.6,t.bounced++):(t.v.set(0,0,0),t.w.multiplyScalar(.9))),t.age>2.2){let i=Math.max(0,1-(t.age-2.2)/.5);t.m.scale.setScalar(i),i<=0&&(vt.remove(t.m),El.splice(e,1))}}}var Ao=null,Sl=!0,ep=!1;function Dp(){if(!Sl)return null;if(!Ao)try{Ao=new(window.AudioContext||window.webkitAudioContext)}catch{return null}return Ao.state==="suspended"&&Ao.resume(),Ao}function Ze(n,e,t={}){let i=Dp();if(!i)return;let s=i.currentTime+(t.delay||0),r=i.createOscillator(),o=i.createGain();r.type=t.type||"sine",r.frequency.setValueAtTime(n,s),t.slide&&r.frequency.exponentialRampToValueAtTime(Math.max(30,n*t.slide),s+e),o.gain.setValueAtTime(1e-4,s),o.gain.exponentialRampToValueAtTime(t.vol||.1,s+(t.attack||.01)),o.gain.exponentialRampToValueAtTime(1e-4,s+e),r.connect(o).connect(i.destination),r.start(s),r.stop(s+e+.05)}var we={boop(){Ze(520,.16,{slide:1.7}),Ze(780,.14,{delay:.07,slide:1.35,vol:.08})},coin(){Ze(988,.08,{type:"square",vol:.04}),Ze(1319,.28,{type:"square",vol:.04,delay:.07})},up(){[523,659,784,1047].forEach((n,e)=>Ze(n,.22,{type:"triangle",vol:.09,delay:e*.08}))},sad(){[392,349,311,262].forEach((n,e)=>Ze(n,.42,{type:"triangle",vol:.07,delay:e*.3}))},zap(){Ze(160,.22,{type:"sawtooth",vol:.035,slide:.45}),Ze(900,.06,{type:"square",vol:.025,delay:.05})},bleep(){Ze(1200,.08,{type:"square",vol:.035}),Ze(1600,.09,{type:"square",vol:.035,delay:.09})},pick(){Ze(660,.08,{type:"triangle",vol:.06}),Ze(990,.08,{type:"triangle",vol:.05,delay:.05})},off(){Ze(440,1,{vol:.09,slide:.12})},boot(){[262,392,523,784].forEach((n,e)=>Ze(n,.2,{vol:.08,delay:.2+e*.13}))},charge(){Ze(200,1.2,{type:"sawtooth",vol:.03,slide:4.5})},snore(){Ze(130,.7,{vol:.05,slide:.8,attack:.2})},grr(){Ze(110,.32,{type:"sawtooth",vol:.05,slide:.8}),Ze(140,.22,{type:"sawtooth",vol:.035,delay:.12,slide:.7})},thudStep(){Ze(85,.12,{type:"sine",vol:.09,slide:.7})},puff(){[0,.35,.7].forEach(n=>Ze(240,.16,{type:"triangle",vol:.035,delay:n,slide:.6}))},thud(){Ze(70,.18,{type:"sine",vol:.12,slide:.6})},burp(){Ze(120,.26,{type:"sawtooth",vol:.05,slide:.65}),Ze(95,.18,{type:"triangle",vol:.05,delay:.1,slide:.8})},chomp(){Ze(260,.05,{type:"square",vol:.03}),Ze(200,.06,{type:"square",vol:.025,delay:.06})},ding(){Ze(1568,.12,{type:"sine",vol:.03}),Ze(2093,.16,{type:"sine",vol:.025,delay:.08})},lift(){Ze(330,.1,{type:"triangle",vol:.05,slide:1.4})},shutter(){Ze(2600,.025,{type:"square",vol:.05}),Ze(900,.05,{type:"square",vol:.045,delay:.05,slide:.6})},giggle(){[700,820,700,900].forEach((n,e)=>Ze(n,.07,{type:"triangle",vol:.06,delay:e*.075}))},whoosh(){Ze(300,.5,{type:"sine",vol:.05,slide:3})},slurp(){Ze(520,.07,{type:"triangle",vol:.025,slide:1.4})},ahh(){Ze(392,.35,{type:"sine",vol:.05,slide:.8})},beat(){Ze(90,.12,{type:"sine",vol:.08}),Ze(90,.12,{type:"sine",vol:.06,delay:.18})},yawn(){Ze(330,.9,{type:"sine",vol:.05,slide:.55,attack:.25})},note(){Ze(_l([523,587,659,784]),.14,{type:"triangle",vol:.04})},step(){Ze(140,.05,{type:"sine",vol:.03})},purr(){for(let n=0;n<6;n++)Ze(110+n%2*8,.12,{type:"sine",vol:.04,delay:n*.1})}};function Up(){ep||(ep=!0,Dp())}var A={t:0,blink:0,nextBlink:2,look:new K,lookTarget:new K,lastPointer:-10,nextWander:1,squint:0,dizzy:0,taps:[],spin:0,bounceY:0,bounceV:0,scale:mp.grown,scaleV:0,crt:0,crtOn:!1,boot:0,charge:0,plant:0,plantWiggle:0,deadAt:-1,lean:0,flicker:1,nextZ:0,nextSpark:0,nextCheer:0,hoverY:0,glitchJit:0,sparkle:0,flash:0,surprise:0,idleFace:null,idleFaceT:0,nextIdle:7,wave:0,paused:!1},o1=["lz","lx","lez","lex","rz","rx","rez","rex"],yi={lz:-.38,lx:0,lez:.18,lex:-.1,rz:.38,rx:0,rez:-.18,rex:-.1},tp="";function Np(n){let e=$n.getBoundingClientRect(),t=(n.clientX-e.left)/e.width*2-1,i=-((n.clientY-e.top)/e.height)*2+1;A.lookTarget.set(Wt(t*1.2,-1,1),Wt((i-.15)*1.2,-1,1)),A.lastPointer=A.t}var Cr={down:{lz:-.38,lx:0,lez:.18,lex:-.1,rz:.38,rx:0,rez:-.18,rex:-.1},wave:{rz:1.32,rx:0,rez:1.3,rex:0,swing:.32},hold:{lz:-.5,lx:-.2,lez:.08,lex:-1.25},holdLow:{lz:-.5,lx:-.08,lez:.08,lex:-.9},cheer:{lz:-2,lx:0,lez:-.4,lex:0,rz:2,rx:0,rez:.4,rex:0,swing:.14},hips:{lz:-.95,lx:.12,lez:1.75,lex:.25,rz:.95,rx:.12,rez:-1.75,rex:.25},worried:{lz:-.25,lx:-.6,lez:.5,lex:-.7,rz:.25,rx:-.6,rez:-.5,rex:-.7},low:{lz:-.36,lx:.06,lez:.14,lex:0,rz:.36,rx:.06,rez:-.14,rex:0},critical:{lz:-.38,lx:0,lez:.16,lex:-.05,rz:.6,rx:.12,rez:-.25,rex:0},dead:{lz:-.4,lx:.12,lez:.12,lex:0,rz:.46,rx:.15,rez:-.06,rex:0}};function Op(n){let e=Fn(),t=Z.life,i=!!Z.wear.hand&&e!=="baby"&&t!=="dead",s=a=>({...Cr[a]}),r={...s("down"),lean:0,headZ:0,headX:0},o=t==="dead"||t==="critical"||t==="glitch"||t==="low";if(t==="dead")r={...s("dead"),lean:-.24,headZ:-.1,headX:.34};else if(t==="critical")r={...s("critical"),lean:-.085,headZ:-.06+Math.sin(n*9)*.01,headX:.12};else if(t==="glitch")r={...s("down"),lean:0,headZ:0,headX:.05},Math.random()<.04&&(A.glitchJit=Me(-.06,.06)),r.headZ+=A.glitchJit;else if(t==="low")r={...s("low"),lean:0,headZ:.05*Math.sin(n*.8),headX:.16};else if(Z.mood==="cheer"){let a=Math.sin(n*9)*Cr.cheer.swing;r={...s("cheer"),lean:0,headZ:Math.sin(n*4.5)*.05,headX:-.06},r.lz-=a,r.lez+=a,r.rz+=a,r.rez-=a}else if(Z.mood==="worried")r={...s("worried"),lean:0,headZ:Math.sin(n*13)*.012,headX:.06};else if(Z.mood==="angry")r={...s("hips"),lean:0,headZ:Math.sin(n*1.6)*.025,headX:.09};else if(e==="teen"||e==="grown"){let a=Cr.wave;r.rz=a.rz,r.rx=a.rx,r.rez=a.rez+Math.sin(n*7.5)*a.swing,r.rex=a.rex}if(i&&Object.assign(r,t==="low"||t==="critical"?Cr.holdLow:Cr.hold),A.wave>0&&!o){let a=Cr.wave;r.rz=a.rz,r.rx=a.rx,r.rez=a.rez+Math.sin(n*15)*(a.swing+.06),r.rex=a.rex}return!o&&e!=="baby"&&_1(r,n),r}function a1(n){let e=Z.life,t=Fr(),i=Z.face,s=1;if(A.crt>0&&A.crtOn)return{expr:"critical",col:"#f87171",glow:1,crt:A.crt,t:n};if(A.boot>0)return{expr:"boot",col:t,glow:1,progress:1-A.boot/1.9,t:n};if(A.charge>0)return{expr:"charge",col:"#34d399",glow:1.2,progress:1-A.charge/1.5,t:n};if(e==="dead")return{expr:"off",col:"#334155",glow:0,t:n};if(A.dizzy>0)return{expr:"dizzy",col:t,glow:1,t:n};if(e==="critical")return{expr:"critical",col:"#f87171",glow:A.flicker,t:n};if(e==="glitch")return{expr:"glitch",col:"#fbbf24",glow:1,t:Math.floor(n*14)};if(A.squint>0)return{expr:"squint",col:t,glow:1.15,t:n,lx:A.look.x,ly:A.look.y};if(A.surprise>0)return{expr:"surprised",col:t,glow:1.1,t:n,lx:A.look.x,ly:A.look.y};if(B.face&&e==="ok")return{expr:B.face,col:t,glow:1.1,blink:B.face==="sip"||B.face==="content"||B.face==="yawn"?0:A.blink,lx:A.look.x,ly:A.look.y,t:n};if(e==="low")return{expr:"sleepy",col:ql(t,"#0b1220",.45),glow:.5,lx:A.look.x*.4,ly:A.look.y*.4,t:n};Z.mood==="worried"?(i="worried",t="#fbbf24"):Z.mood==="angry"?(i="angry",t="#fb923c"):Z.mood==="cheer"?i="cheer":A.idleFace&&A.idleFaceT>0&&(i=A.idleFace);let r=i==="heart"||i==="star"||i==="sparkle"?Math.floor(n*20)/20:n;return{expr:i,col:t,glow:s,blink:A.blink,lx:A.look.x,ly:A.look.y,t:r}}function ql(n,e,t){return"#"+new ye(n).lerp(new ye(e),t).getHexString()}function Yh(){let n=Z.life;return n==="dead"?"#000000":n==="critical"?"#f87171":n==="glitch"||Z.mood==="worried"&&n!=="low"?"#fbbf24":Z.mood==="angry"&&n==="ok"?"#fb923c":n==="ok"&&Tt.party>.3?ql(Fr(),"#"+new ye().setHSL(A.t*.35%1,.9,.6).getHexString(),Math.min(1,Tt.party)):Fr()}function An(n,e){let t=new x;ft.getWorldPosition(t);for(let i=0;i<e;i++)Lt(n,t.clone().add(new x(Me(-.7,.7),Me(-.6,.6),Me(.2,.6))),{v:new x(Me(-.6,.6),Me(.2,1.2),Me(0,.5)),size:Me(.08,.2),life:Me(.7,1.3),add:!0,color:n==="star"?16708551:16777215})}function tu(n,e){let t=Z.stage,i=Z.life,s=xl.includes(n.stage)?n.stage:t,r=Bx.includes(n.life)?n.life:i,o=["happy","worried","cheer","angry"].includes(n.mood)?n.mood:Z.mood;if(Z.stage=s,Z.life=r,Z.mood=r==="dead"?"happy":o,A.crt=0,A.crtOn=!1,e){r==="dead"&&(A.plant=1,A.deadAt=-10),kr();return}i==="dead"&&r!=="dead"?(A.plant=Math.min(A.plant,.4),A.boot=1.9,we.boot(),A.scaleV+=1.4,setTimeout(()=>An("star",14),1900)):r==="dead"&&i!=="dead"?(A.crtOn=!0,A.crt=1e-4,A.deadAt=A.t,we.off(),setTimeout(()=>we.sad(),900)):r==="ok"&&i!=="ok"?(A.charge=1.5,we.charge(),setTimeout(()=>{we.up(),An("star",16),Cl(4)},1500)):r!==i&&(r==="low"?we.snore():r==="glitch"?we.zap():r==="critical"&&(we.zap(),setTimeout(()=>we.zap(),180))),xl.indexOf(s)>xl.indexOf(t)&&(A.scaleV+=1.6,An("star",18),we.up(),setTimeout(()=>Cl(3),300)),o==="cheer"&&r!=="dead"&&(we.up(),An("star",10)),kr()}function Cl(n){let e=new x;mu.getWorldPosition(e),Fn()==="baby"&&ft.getWorldPosition(e),Xl(e,n)}function Fp(n){let e=new x;ft.getWorldPosition(e);let t=ht(256,128,(i,s,r)=>{i.font=`800 ${r*.56}px -apple-system, 'Helvetica Neue', Arial, sans-serif`,i.textAlign="center",i.textBaseline="middle",i.lineWidth=10,i.strokeStyle="rgba(4,20,14,0.85)",i.strokeText(n,s/2,r/2),i.fillStyle="#fbbf24",i.fillText(n,s/2,r/2)});Xo._plus=t,Lt("_plus",e.add(new x(0,.7,.4)),{v:new x(0,.6,0),size:.34,aspect:2,life:1.6})}var B={name:null,t:0,dur:0,rightUpright:0,fired:{},lastBeat:-1},Sn=n=>(n=Wt(n,0,1),n*n*(3-2*n));var St=(n,e=.18,t=.2)=>n<e?Sn(n/e):n>1-t?Sn((1-n)/t):1,np=()=>-.8-.45*Tt.round-(Z.wear.bag==="bumbag"?.35:0)-(Z.wear.top&&Br[Z.wear.top]&&Br[Z.wear.top].puffy?.15:0),ip=n=>{if(!Z._held)return n;let e={...n};return["lz","lx","lez","lex"].forEach(t=>delete e[t]),e},Qe=(n,e,t)=>{for(let i in e)typeof e[i]=="number"&&typeof n[i]=="number"&&(n[i]=sn(n[i],e[i],t))};var Yl={sip:{dur:3.2,pose:(n,e)=>{let t=St(n,.22,.22);Qe(e,{lz:-.14,lx:-1.55,lez:.44,lex:-.5,headX:.18,headZ:.08,lean:.03},t),B.headY=-.42*t,B.item={rz:-.2*t,rx:.12*t},B.face=n>.24&&n<.78?"sip":n>=.78?"content":null,n>.3&&n<.74&&B.beat(.13)&&M1()},end:()=>{An("star",5),we.ahh()}},flip:{dur:1.7,pose:(n,e)=>{let t=n<.16?Sn(n/.16):n<.24?1-Sn((n-.16)/.08):0;Qe(e,{lex:-1.25+.35*t,lx:-.2+.15*t},1);let i=Wt((n-.22)/.6,0,1);B.item={x:-.35*Math.sin(i*Math.PI),y:Math.sin(i*Math.PI)*.72,rx:i*Math.PI*8},A.lookTarget.set(-.4,.2+Math.sin(i*Math.PI)*.8),A.lastPointer=A.t,B.face=i>0&&i<1?"surprised":n>=.82?"squint":null,B.once("toss",n>.22)&&we.coin(),B.once("catch",n>.82)&&(we.coin(),A.bounceV+=.6)}},tug:{dur:1.9,pose:(n,e)=>{let t=Math.sin(n*Math.PI*3)*St(n,.1,.25);Qe(e,{lex:-1.25+.4*t,lx:-.2+.2*t},1),A.lookTarget.set(-.6,.9),A.lastPointer=A.t,B.face="sunny"}},wrist:{dur:2.6,pose:(n,e)=>{let t=St(n,.22,.22);if(Qe(e,{rz:.32,rx:-1.25,rez:-.9,rex:-.55,headX:.22,headZ:-.05},t),B.headY=.36*t,t>.5&&(A.lookTarget.set(.75,-.7),A.lastPointer=A.t),B.face=n>.25&&n<.8?Z.wear.watch==="fitband"?"calm":"big":null,B.once("read",n>.35))if(Z.wear.watch==="fitband"){let i=new x;Bt.wrist.getWorldPosition(i),Lt("heart",i.add(new x(0,.1,.1)),{v:new x(0,.5,0),size:.12,life:1.2}),Fp(`${68+Math.floor(Math.random()*14)} bpm`),we.beat()}else A.flash=.6,we.bleep()}},stretch:{dur:2.8,pose:(n,e)=>{let t=St(n,.3,.3),i=!!Z._held;Qe(e,i?{rz:2.2,rx:0,rez:.25,rex:0,headX:-.18,lean:0}:{lz:-2.2,lx:0,lez:-.25,lex:0,rz:2.2,rx:0,rez:.25,rex:0,headX:-.18},t),B.face=n>.2&&n<.75?"yawn":null,B.once("yawn",n>.2)&&we.yawn()}},dance:{dur:4.4,pose:(n,e,t)=>{let i=St(n,.1,.12),s=Math.sin(t*9),r=!Z._held;Qe(e,{rz:1.6+s*.5,rx:0,rez:.7-s*.5,rex:0,headZ:s*.12,lean:s*.05},i),r&&Qe(e,{lz:-1.6+s*.5,lx:0,lez:-.7-s*.5,lex:0},i),B.bob=Math.abs(s)*.06*i,B.sway=Math.sin(t*4.5)*.35*i,B.face="sunny",B.beat(.42)&&(ft.getWorldPosition(rt),Lt("note",rt.clone().add(new x(Me(-.6,.6),.4,.3)),{v:new x(Me(-.2,.2),.6,0),size:.16,life:1.4,wob:.6,color:11006928}),we.note())}},admire:{dur:2.2,pose:(n,e)=>{let t=St(n,.35,.2);Z._held||Qe(e,{lz:-.95,lx:0,lez:1.25,lex:.15},t),Qe(e,{rz:.95,rx:0,rez:-1.25,rex:.15,headX:-.08},t),B.face="squint"}},pet:{dur:1.4,pose:(n,e,t)=>{let i=St(n,.15,.3),s=Z._held?-1:1;Qe(e,{headZ:s*(.14+Math.sin(t*11)*.04),headX:.12},i),B.face="content",B.beat(.32)&&(ft.getWorldPosition(rt),Lt("heart",rt.clone().add(new x(Me(-.4,.4),.55,.3)),{v:new x(0,.6,.1),size:.12,life:1.1,wob:.4}))}},scroll:{dur:3.4,pose:(n,e)=>{let t=St(n,.2,.2);Qe(e,{lz:-.12,lx:-1.15,lez:.6,lex:-.85,headX:.3,headZ:.04},t),B.headY=-.3*t,B.item={ry:Math.PI*t,rx:-.35*t,rz:.25*t},A.lookTarget.set(-.4,-.7),A.lastPointer=A.t,B.face=n>.2&&n<.62?"big":n>=.62&&n<.85?"squint":null;let i=Ct.get("phone");i&&i.userData.drawScreen&&B.beat(.08)&&i.userData.drawScreen(B.t*40),B.once("giggle",n>.62)&&we.giggle()}},selfie:{dur:4.6,pose:(n,e,t)=>{let i=St(n,.14,.16),s=Sn((n-.6)/.12);Qe(e,{lz:-.6,lx:-2.39,lez:.08,lex:-.08,headX:-.1,headZ:-.1,rz:1.2,rx:-.3,rez:1.6,rex:-.25},i*(1-s)),Qe(e,{lz:-.3,lx:-1.3,lez:.35,lex:-.5,headX:.04,headZ:-.08},i*s),B.headY=-.32*i*(1-s),B.item={rx:-.3*i*(1-s),ry:(-2*(1-s)+Math.PI*s)*i},B.rightUpright=i*(1-s),oi(Bt,n>.1&&n<.6?"peace":"open");let r=Ct.get("phone");r&&r.userData.selfie&&B.beat(.06)&&r.userData.selfie(n<.5?"view":n<.56?"flash":"photo",t),B.face=n<.16?null:n<.48?"big":n<.6?"wink":n<.9?"heart":null,B.once("shutter",n>.5)&&v1(),B.once("photo",n>.535)&&x1(),B.once("giggle",n>.72)&&we.giggle()},end:()=>{let n=Ct.get("phone");n&&(n.userData.took=!1,n.userData.drawScreen&&n.userData.drawScreen(0))}},munch:{dur:4.4,pose:(n,e)=>{let t=St(n,.14,.18),i=n<.64,s=Sn((n-.66)/.1)*t;Qe(e,{rz:.2,rx:-1.72,rez:-.5,rex:-.62,headX:.24,headZ:-.08},t*(i?1:0)),Qe(e,{rz:.42,rx:np(),rez:-.7,rex:-.35,headX:.04},s),i&&(e.rex+=Math.sin(B.t*20)*.04*t),B.rightUpright=i?t:0,B.once("grab",n>.05)&&(oi(Bt,"pinch",.09,{dy:.035}),Ds.scale.setScalar(1),Ds.visible=!0);let r=Math.floor(B.t/.42);if(n>.24&&i&&B.once("bite"+r,!0)){we.chomp(),Ds.scale.multiplyScalar(.85),Ds.getWorldPosition(rt);for(let o=0;o<3;o++)Lt("glow",rt.clone(),{v:new x(Me(-.3,.3),Me(0,.3),Me(.1,.4)),g:1.6,size:.025,life:.7,color:16096779})}B.once("gone",n>.64)&&(Ds.visible=!1,oi(Bt,"open")),B.once("burp",n>.84)&&(we.burp(),A.puff=1,ft.getWorldPosition(rt),Lt("glow",rt.clone().add(new x(0,-.1,.6)),{v:new x(0,.3,.2),size:.16,grow:1.6,life:1,color:14870768})),B.face=n<.2?"big":i?"kawaii":"stuffed"},cleanup:()=>{Ds.visible&&(Ds.visible=!1,oi(Bt,"open"))}},flex:{dur:2.4,pose:(n,e)=>{let t=St(n,.2,.25);Qe(e,ip({lz:-1.3,lx:-.25,lez:-1.75,lex:-.2,rz:1.3,rx:-.25,rez:1.75,rex:-.2,headX:-.06}),t),B.rightUpright=t,B.face=n>.18&&n<.86?"smirk":null,B.once("pow",n>.32)&&(we.up(),An("star",8),A.bounceV+=.6)}},gym:{dur:7,pose:(n,e)=>{let t=St(n,.08,.12),i=n<.8?1:0,s=Sn((n-.8)/.06)*t,r=Math.sin(B.t*4.4),o=Math.max(0,r)*i,a=Math.max(0,-r)*i;Qe(e,{lz:-.46,lx:-.12-.5*o,lez:.14,lex:-.2-1.75*o,rz:.46,rx:-.12-.5*a,rez:-.14,rex:-.2-1.75*a,headX:.06,headZ:(a-o)*.05},t*(1-s)),Qe(e,{lz:-1.3,lx:-.25,lez:-1.75,lex:-.2,rz:1.3,rx:-.25,rez:1.75,rex:-.2,headX:-.06},s),B.rightUpright=0,B.freeHands=!0,B.bob=-.015*(o+a)*t,B.once("kit",n>.08)&&Ir(!0,"gym");let l=Math.floor(B.t*4.4/Math.PI);i&&n>.08&&B.once("rep"+l,!0)&&(we.lift(),l%2&&l>2&&Co()),B.face=n<.3?"calm":n<.8?"squint":"smirk",B.once("pow",n>.84)&&(we.up(),An("star",10),A.bounceV+=.7)},cleanup:()=>Ro()},bench:{dur:9,pose:(n,e)=>{let t=St(n,.12,.12);B.once("kit",n>.01)&&Ir(!0,"bench"),Object.assign(B,{freeHands:!0,tilt:-1.5*t,legTilt:1.15*t,floorY:.24,headFree:!0,liftK:t,facing:-1.05*t});let i=Sn((n-.1)/.08)*(1-Sn((n-.88)/.08)),s=(1-Math.cos(Math.max(0,B.t-1.2)*2.3))/2;Qe(e,{lz:-.42,lx:-1.3-.45*s,lez:0,lex:-1.35*(1-s),rz:.42,rx:-1.3-.45*s,rez:0,rex:-1.35*(1-s),headX:.22,headZ:0,lean:0},i),B.face=n<.14?null:n<.7?s>.6?"squint":"calm":n<.88?"pant":"smirk";let r=Math.floor(Math.max(0,B.t-1.2)*2.3/(Math.PI*2));i>.9&&s>.95&&B.once("rep"+r,!0)&&(we.lift(),r%2&&Co())},cleanup:()=>Ro()},pilates:{dur:11,pose:(n,e,t)=>{let i=St(n,.08,.1);B.once("kit",n>.01)&&Ir(!0,"pilates");let s=0,r=0;if(n<.55){let o=(1-Math.cos(Math.max(0,B.t-.8)*1.45))/2;s=sn(.3,-1.3,o)*Sn(n/.08),Qe(e,{lz:-.3,lx:-1.35,lez:.1,lex:-.1,rz:.3,rx:-1.35,rez:-.1,rex:-.1,headX:.12},i),B.face=o>.6?"calm":"squint"}else if(n<.86){s=-1.15,r=-.7;let o=Math.sin(t*16)*.16;Qe(e,{lz:-.22,lx:.22+o,lez:.05,lex:0,rz:.22,rx:.22+o,rez:-.05,rex:0,headX:.3},i),B.face="squint"}else Qe(e,{lz:-1.15,rz:1.15,lez:.3,rez:-.3,headX:-.05},i),B.face="content";Object.assign(B,{freeHands:!0,tilt:s*i,legTilt:(-Math.PI/2-s+r)*i,floorY:.025,headFree:!1,liftK:i,facing:-(Math.PI/2)*i}),B.once("breathe",n>.6)&&we.puff()},cleanup:()=>Ro()},treadmill:{dur:8,pose:(n,e,t)=>{let i=St(n,.1,.12),s=Tt.round;B.once("kit",n>.01)&&(Ir(!0,"treadmill"),A.bounceV+=.8);let r=Wt(t-(B.lastT??t),0,.1);B.lastT=t,B.step=(B.step||0)+12*(1-.3*s)*r*i;let o=Math.sin(B.step);Object.assign(B,{freeHands:!0,facing:1*i,stepAmp:.6*i,tilt:.12*i}),B.bob=.105*i+Math.abs(o)*.03*i,Qe(e,{lz:-.4,lx:o*.75,lez:.15,lex:-1.3,rz:.4,rx:-o*.75,rez:-.15,rex:-1.3,headX:.06},i),B.face=n<.12?null:n<.55?"squint":"pant";let a=Math.floor(B.step/Math.PI);n>.08&&n<.92&&B.once("s"+a,!0)&&(we.step(),a%6===5&&Co())},cleanup:()=>Ro()},jacks:{dur:5.6,pose:(n,e)=>{let t=St(n,.08,.12);B.once("kit",n>.01)&&Ir(!0,"jacks"),B.freeHands=!0;let i=(1-Math.cos(B.t*Math.PI*2/.62))/2*t;Qe(e,{lz:-.38-1.22*i,lez:.2+.35*i,lx:0,lex:0,rz:.38+1.22*i,rez:-.2-.35*i,rx:0,rex:0,headX:-.04*i},t),B.legSpread=i;let s=Math.floor(B.t/.62);n>.05&&n<.92&&B.once("j"+s,!0)&&(A.bounceV+=.9*(1-.4*Tt.round),we.step(),s%3===2&&Co()),B.face=n<.6?"kawaii":"pant"},cleanup:()=>Ro()},belly:{dur:2.6,pose:(n,e,t)=>{let i=St(n,.2,.25),s=!!Z._held,r=np();Qe(e,{rz:.42,rx:r,rez:-.7+Math.sin(t*9)*.1,rex:-.35,headX:.12},i),s||Qe(e,{lz:-.42,lx:r,lez:.7-Math.sin(t*9)*.1,lex:-.35},i),B.face=n>.15&&n<.85?"stuffed":null,B.once("burp",n>.6)&&Math.random()<.6&&we.burp()}},stomp:{dur:1.8,pose:(n,e,t)=>{let i=St(n,.1,.25);Qe(e,ip({lz:-.66,lx:.08,lez:.32,lex:-.12,rz:.66,rx:.08,rez:-.32,rex:-.12,headX:.12,headZ:Math.sin(t*14)*.05}),i),B.face="angry",B.once("hop",n>.12)&&(A.bounceV+=1.2),B.once("thud",n>.42)&&(we.thud(),we.grr(),ft.getWorldPosition(rt),[-1,1].forEach(s=>{for(let r=0;r<3;r++)Lt("glow",rt.clone().add(new x(s*.62,.3,0)),{v:new x(s*Me(.2,.5),Me(.4,.8),0),size:.13,grow:1.5,life:1,color:14870768})}))}},buzz:{dur:1.8,pose:(n,e,t)=>{let i=St(n,.1,.2);Qe(e,{headZ:Math.sin(t*38)*.06,headX:-.04},i),Nt.position.x+=Math.sin(t*70)*.012*i,A.lookTarget.set(Math.sin(t*9)*.8,.1),A.lastPointer=A.t,B.face="buzzed",B.once("zip",n>.1)&&Ze(880,.25,{type:"square",vol:.025,slide:1.6})}},swat:{dur:1.6,pose:(n,e)=>{let t=St(n,.15,.3),i=Math.sin(Wt(n/.5,0,1)*Math.PI);if(Qe(e,{rz:1.5+i*.4,rx:-.3,rez:.5+i*.8,rex:0,headZ:-.06},t),B.face=n<.4?"worried":"squint",B.once("hit",n>.3)){let s=Bp.find(r=>r.s.visible);s&&(s.pop=1.4,we.ding(),Lt("spark",s.s.position.clone(),{size:.12,life:.4,add:!0}))}}},lick:{dur:3,pose:(n,e,t)=>{let i=St(n,.22,.22);Qe(e,{lz:-.14,lx:-1.56,lez:.44,lex:-.52,headX:.16,headZ:.06},i),B.headY=-.4*i,B.item={rz:-.3*i},B.face=n>.24&&n<.8?"tongue":n>=.8?"content":null;let s=Ct.get("icecream");s&&s.userData.scoops.forEach((r,o)=>{r.scale.x=r.scale.z=1+Math.max(0,Math.sin(t*9+o))*.06*i}),n>.3&&n<.76&&B.beat(.35)&&we.slurp()}},shake:{dur:2,pose:(n,e,t)=>{let i=St(n,.15,.25),s=Math.sin(t*28)*i;if(Qe(e,{lez:.08+.25*s,lex:-1.1+.12*s,lx:-.35,headZ:-.12*i},1),B.item={rz:.3*s},A.lookTarget.set(-.5,-.3),A.lastPointer=A.t,B.face=n>.15&&n<.7?"big":n>=.7?"money":null,n>.15&&n<.7&&B.beat(.11)&&we.coin(),B.once("pop",n>.72)){let r=Ct.get("piggy");r&&(r.getWorldPosition(rt),Xl(rt.clone().add(new x(0,.1,0)),1,.5))}}},read:{dur:3.4,pose:(n,e)=>{let t=St(n,.2,.2);Qe(e,{lz:-.2,lx:-1.2,lez:.5,lex:-.7,headX:.25},t),B.headY=-.25*t,B.item={rx:-.25*t};let i=Ct.get("receipt");i&&(i.userData.strip.scale.y=1+.6*Sn((n-.1)/.4)*t),A.lookTarget.set(-.35+Math.sin(n*30)*.12,-.7+n*.3),A.lastPointer=A.t,B.face=n>.2&&n<.55?"big":n>=.55&&n<.72?"surprised":n>=.72?"content":null}},sit:{dur:7,pose:(n,e,t)=>{let i=St(n,.14,.14);B.bob=-.17*i,B.legX=-1.35*i,Qe(e,{lez:.3,lex:-.2,rez:-.3,rex:-.2},Z._held?0:i),Qe(e,{lz:Z._held?e.lz:-.62,rz:.62,lean:Math.sin(t*.9)*.03,headX:.04+Math.sin(t*.5)*.04},i),B.face=n>.2&&n<.85?"calm":null,B.once("plop",n>.13)&&(we.step(),A.bounceV+=.3)}},nod:{dur:3.4,pose:(n,e)=>{let t=Sn(n/.7)*(n<.72?1:0),i=n>=.72?St((n-.72)/.28,.1,.5):0,s=!!Z._held;Qe(e,{headX:(s?.34:.45)*t-.12*i,headZ:.12*t,lean:.04*t},1),s&&Qe(e,{lz:-.66,lx:.08,lez:.1,lex:-.55},t),B.face=n<.72?"sleepy":"surprised",B.once("jolt",n>.72)&&(A.bounceV+=1,we.bleep()),n<.7&&B.beat(1.1)&&(ft.getWorldPosition(rt),Lt("z",rt.clone().add(new x(.55,.45,.1)),{v:new x(.12,.35,0),size:.16,life:1.8,grow:.4,wob:.3}))}},hello:{dur:1.8,pose:(n,e,t)=>{let i=St(n,.15,.25);Qe(e,{rz:1.4,rx:0,rez:1.25+Math.sin(t*16)*.35,rex:0,headZ:-.08},i),B.face="sunny",B.once("hop",n>.1)&&(A.bounceV+=1.3,we.boop())}},walk:{dur:6,pose:(n,e,t)=>{let i=Tt.round,s=Tt.jitter,r=Tt.buff,o=St(n,.1,.14),a=i>.45&&n>.42&&n<.6,l=i>.45?(n<.42?n:n<.6?.42:n-.18)/.82:n,c=Math.sin(l*Math.PI*2)*.5*(1-.3*i),h=Math.cos(l*Math.PI*2),f=10*(1-.42*i)*(1+.55*s);B.walkX=c*o,B.facing=a?0:Math.atan2(h,.35)*.9*o*(h===0?0:1);let u=Wt(t-(B.lastT??t),0,.1);B.lastT=t,a||(B.step=(B.step||0)+f*u);let d=B.step,g=a?0:(.42*(1-.38*i)+.08*r)*o;B.stepAmp=g;let y=Math.sin(d);e.lean+=y*(.035+.13*i)*o*(a?0:1),B.bob=-Math.abs(y)*(.012+.04*i)*o*(a?0:1)+(s>.3?Math.abs(Math.sin(d*2))*.02*s*o:0);let m=.32*i;Qe(e,{lz:-.38-m+y*.25*(1-.5*i),rz:.38+m+y*.25*(1-.5*i)},Z._held?0:o),Z._held||Qe(e,{lx:y*(.45+.2*r)*(1-.4*i)},o),Qe(e,{rx:-y*(.45+.2*r)*(1-.4*i),headX:-.07*r+.08*i},o),a?(Qe(e,{headX:.18,rz:.42,rx:-.75,rez:-.7,rex:-.35},o),B.face="pant",B.once("puff",!0)&&(we.puff(),Co())):B.face=s>.5?"buzzed":r>.5?"smirk":null;let p=Math.floor(d/Math.PI);!a&&B.once("step"+p,!0)&&(i>.35?we.thudStep():we.step(),i>.5&&(A.bounceV-=.15))}}};Z.body={round:0,jitter:0,bags:0,pings:0,party:0,buff:0};var Tt={round:0,jitter:0,party:0,buff:0};function nu(n,e){if(!n||typeof n!="object")return;let t=(i,s=1)=>typeof i=="number"&&Number.isFinite(i)?Wt(i,0,s):0;Z.body={round:t(n.round),jitter:t(n.jitter),bags:Math.round(t(n.bags,3)),pings:Math.round(t(n.pings,5)),party:t(n.party),buff:t(n.buff)},e&&Object.assign(Tt,{round:Z.body.round,jitter:Z.body.jitter,party:Z.body.party,buff:Z.body.buff})}var l1=ce(vt),c1=[[.62,.58,-.45],[-.6,.66,.4],[.94,-.14,-.9]],h1=c1.map(([n,e,t],i)=>{let s=ce(l1,n,0,e);s.rotation.y=t;let r=["#f472b6","#fbbf24","#60a5fa"][i],o=ne(r,{roughness:.85,clearcoat:0}),a=F(new $e(.22,.26,.11,2,.012),o,s,"item");a.position.y=.13;let l=F(new $e(.225,.03,.115,2,.008),ne(ql(r,"#000000",.18),{roughness:.8}),s,"item");return l.position.y=.25,F(new tn(.055,.008,6,20,Math.PI),ne("#f8fafc",{roughness:.9}),s,"item").position.set(0,.26,0),rs(s,.1,{bg:"#ffffff",fg:r,dot:"#22c55e",size:.78}).position.set(0,.13,.0565),s.scale.setScalar(.001),s.visible=!1,s}),u1=ht(128,128,(n,e)=>{n.fillStyle="#ef4444",n.beginPath(),n.arc(e/2,e/2,e*.42,0,7),n.fill(),n.fillStyle="#ffffff",n.beginPath(),n.moveTo(e*.32,e*.62),n.quadraticCurveTo(e*.32,e*.3,e/2,e*.3),n.quadraticCurveTo(e*.68,e*.3,e*.68,e*.62),n.lineTo(e*.74,e*.68),n.lineTo(e*.26,e*.68),n.closePath(),n.fill(),n.beginPath(),n.arc(e/2,e*.74,e*.06,0,7),n.fill()}),xu=ce(_t,0,.36,zs(Rn,rn,0,.36-ai)-.004);xu.visible=!1;var zp=F(new nt(.024,16,12),Le.shade,xu,"body");zp.scale.set(1,1.3,.35);var Bp=Array.from({length:5},(n,e)=>{let t=new Ss(new Es({map:u1,transparent:!0,depthWrite:!1}));return t.userData.noHit=!0,t.scale.setScalar(.001),t.visible=!1,vt.add(t),{s:t,pop:0,k:0,ph:e*1.7}});function f1(){let n=ce(null),e=ne("#334155",{roughness:.35,metalness:.6});return F(new qe(.018,.018,.25,12),Le.silver,n,"item"),[-1,1].forEach(t=>{let i=F(new qe(.056,.056,.04,24),e,n,"item");i.position.y=t*.115}),n.visible=!1,n}var Bo=[on,Bt].map(n=>{let e=f1();return e.rotation.x=Math.PI/2,n.holdFix.add(e),e}),Tl=(()=>{let n=ce(null);return n.visible=!1,n})();wp.add(Tl);var sp="";function rp(n){let e=_u(Fn());if(n&&sp!==e.key){Tl.clear();let t=ns(e,{yb:()=>e.screenTop+.02,yt:()=>e.screenTop+.1,off:.03,m:4}),i=F(t.geo,ne("#ef4444",{roughness:.9,clearcoat:0,side:mt}),Tl,"item");i.position.y=-e.half[1],sp=e.key}Tl.visible=n}var Ds=(()=>{let n=ce(null),e=ne("#f59e0b",{roughness:.55}),t=F(new qe(.068,.062,.03,24),e,n,"item");t.position.y=-.04;let i=F(new qe(.072,.072,.026,24),ne("#78350f",{roughness:.8}),n,"item");i.position.y=-.013;let s=F(new Vn(.11,.006,.11),ne("#facc15",{roughness:.5}),n,"item");s.position.y=.003,s.rotation.y=.4;let r=F(new qe(.076,.07,.008,18),ne("#22c55e",{roughness:.6}),n,"item");r.position.y=.011;let o=Pp(.07,.05,.07,e,n);o.position.y=.015;for(let a=0;a<7;a++){let l=a/7*Math.PI*2,c=F(new nt(.005,6,4),ne("#fef3c7"),n,"item");c.position.set(Math.cos(l)*.035,.055,Math.sin(l)*.035),c.scale.set(1.6,.6,1)}return n.visible=!1,Bt.holdFix.add(n),n})(),yl=new x;function Zh(n){n.updateWorldMatrix(!0,!1);let e=n.geometry.attributes.position,t=9;for(let i=0;i<e.count;i+=3)yl.fromBufferAttribute(e,i).applyMatrix4(n.matrixWorld),Nt.worldToLocal(yl),yl.y<t&&(t=yl.y);return t}function d1(n,e,t){let i=_t.scale.y,s=_t.scale.z,r=Math.cos(n),o=Math.sin(n),a=rn*Math.min(i,s),l=Rn[1]*i,c=Rn[2]*s,h=Fi+(ai*i-Fi)*r-((l-a)*Math.abs(r)+(c-a)*Math.abs(o)+a),f=n+qn.rotation.x,u=Math.cos(f),d=Math.sin(f),g=qn.position.y-Fi,m=Fi+g*r+ft.position.y*u-((_i[1]-Jn)*Math.abs(u)+(_i[2]-Jn)*Math.abs(d)+Jn);return t?Math.max(e-h,.01-m):e-Math.min(h,m)}var Bs=ce(Nt),ko=(()=>{let n=ce(Bs),e=ne("#334155",{roughness:.4,metalness:.5}),t=ne("#111827",{roughness:.7});return F(new $e(.46,.08,.62,3,.03),t,n,"item").position.set(0,.2,-.13),[[-.17,.08],[.17,.08],[-.17,-.36],[.17,-.36]].forEach(([r,o])=>{F(new qe(.022,.022,.16,10),e,n,"item").position.set(r,.08,o)}),rs(n,.07,{bg:"#22c55e",size:.8}).position.set(0,.2,.181),n.visible=!1,n})(),Pl=(()=>{let n=ce(Bs),e=ne("#1f2937",{roughness:.35,metalness:.6}),t=F(new qe(.016,.016,1,12),Le.silver,n,"item");t.rotation.z=Math.PI/2;let i=[-1,1].map(s=>{let r=ce(n);return[0,.05].forEach((o,a)=>{let l=F(new qe(a?.11:.15,a?.11:.15,.04,28),e,r,"item");l.rotation.z=Math.PI/2,l.position.x=s*o}),r});return n.userData.fit=(s,r)=>{let o=s.distanceTo(r);n.position.copy(s).add(r).multiplyScalar(.5),t.scale.y=o+.5,i[0].position.x=-(o/2+.12),i[1].position.x=o/2+.12,n.quaternion.setFromUnitVectors(new x(1,0,0),r.clone().sub(s).normalize())},n.visible=!1,n})(),kp=(()=>{let n=ce(Bs);F(new $e(1,.025,2.1,2,.012),ne("#a78bfa",{roughness:.9,clearcoat:0}),n,"item").position.set(0,.0125,-.55);let t=rs(n,.16,{fg:"#ffffff",dot:"#22c55e",size:.85});return t.rotation.x=-Math.PI/2,t.position.set(0,.026,.38),n.visible=!1,n})(),Hp=(()=>{let n=ce(Bs),e=ne("#334155",{roughness:.4,metalness:.4}),t=ht(64,256,(l,c,h)=>{l.fillStyle="#111827",l.fillRect(0,0,c,h),l.fillStyle="#1f2937";for(let f=0;f<h;f+=16)l.fillRect(0,f,c,6)},{repeat:[1,4]});F(new $e(.86,.1,1.5,3,.04),e,n,"item").position.set(0,.05,.05);let s=F(new fn(.7,1.4),new ii({map:t,roughness:.9}),n,"item");s.rotation.x=-Math.PI/2,s.position.set(0,.102,.05),[-1,1].forEach(l=>{nn([new x(l*.4,.1,.66),new x(l*.43,.75,.74),new x(l*.86,.78,.5),new x(l*.88,.78,.15)],.022,Le.silver,n,!1,30)});let r=ht(256,128,(l,c,h)=>{l.fillStyle="#0b1220",l.fillRect(0,0,c,h),Nr(l,46,h/2,64,{}),l.fillStyle="#34d399",l.font="700 40px -apple-system, Arial",l.fillText("2.4 km",92,64),l.fillStyle="#94a3b8",l.font="600 24px -apple-system, Arial",l.fillText("keep going!",92,98)}),o=F(new $e(.5,.2,.08,3,.03),e,n,"item");o.position.set(0,.85,.76),o.rotation.x=.5;let a=new tt(new fn(.42,.16),new qt({map:r}));return a.position.set(0,.85+.02,.76-.048),a.rotation.set(.5,Math.PI,0),a.userData.part="item",n.add(a),Ni(n,(l,c)=>{n.visible&&(t.offset.y-=(c||.016)*1.6)}),n.visible=!1,n})();ko.name="bench";Pl.name="barbell";kp.name="mat";Hp.name="treadmill";Bo.forEach((n,e)=>{n.name="dumbbell"+e});var Il={gym:[],bench:[ko,Pl],pilates:[kp],treadmill:[Hp],jacks:[]};var p1=new Mt,m1=new Mt,g1=new Mt;function y1(n,e){let t=Z.life,i=t!=="dead",s=Fn(),r=s==="baby",o=Z.body;Tt.round=bt(Tt.round,i?o.round:o.round*.6,1.4,n),Tt.jitter=bt(Tt.jitter,i&&t==="ok"?o.jitter:0,2,n),Tt.party=bt(Tt.party,i&&t==="ok"?o.party:0,2,n),Tt.buff=bt(Tt.buff,o.buff,1.4,n);let a=Tt.round,l=A.puff||0,c=1+Wt(-A.bounceV*.012,-.03,.05)*a,h=(1+.72*a+.06*l)*c,f=1+.86*a+.1*l;r||_t.scale.set(h,_t.scale.y*(1+.1*a),f);let u=Rt.visible?Rt.scale.x:1,d=(.45+.31*a+.025*l)*u+.05*Tt.buff;on.g.position.x=-d,Bt.g.position.x=d,A.legSpread=bt(A.legSpread||0,B.legSpread||0,14,n),xp.forEach((M,C)=>{let w=C?1:-1;M.position.x=w*(.14+.13*a+.15*A.legSpread),M.rotation.z=w*.32*A.legSpread,M.scale.set(1+.5*a,1-.14*a,1+.4*a),M.rotation.y=w*.32*a}),xu.visible=!r&&a>.2&&!Rt.visible,zp.scale.setScalar(Wt((a-.2)*2,.001,1));let g=new x(_t.scale.x*Os.scale.x,_t.scale.y*Os.scale.y,_t.scale.z*Os.scale.z),y=1+.12*a,m=Z.wear.neck&&Ct.get(Z.wear.neck);if(m&&m.visible){let M=w=>w.isMesh&&(w.geometry.type==="TorusGeometry"||w.geometry.type==="TubeGeometry");(m.position.z>.15?[m]:m.children.filter(w=>!M(w))).forEach(w=>{w.userData.base||(w.updateMatrix(),w.userData.base={p:w.position.clone(),q:w.quaternion.clone(),s:w.scale.clone()},w.matrixAutoUpdate=!1);let T=w.userData.base,z=T.p.z;if(T.p.z>.15&&m!==w){let E=zs(Rn,rn,T.p.x*Os.scale.x,T.p.y-ai);z=E+(T.p.z-E)/g.z}else if(m===w){let E=zs(Rn,rn,T.p.x,T.p.y-ai);z=E+(T.p.z-E)/g.z}w.matrix.makeTranslation(T.p.x,T.p.y,z).multiply(p1.makeScale(1/g.x,1/g.y,1/g.z)).multiply(g1.makeRotationFromQuaternion(T.q)).multiply(m1.makeScale(T.s.x*y,T.s.y*y,T.s.z*y)),w.matrixWorldNeedsUpdate=!0})}["puffer_collar"].forEach(M=>{let C=Ct.get(M);if(!C||!C.visible)return;C.userData.baseScale||(C.userData.baseScale=C.scale.clone());let w=C.userData.baseScale,T=1+.3*a;C.scale.set(w.x*T/_t.scale.x,w.y,w.z*T/_t.scale.z)});let p=!r&&Rt.visible&&Br[Z.wear.top]?Z.wear.top:null;if(p){let M=Math.round(_t.scale.x/_t.scale.y*5)/5;M!==Rt.userData.aspect&&(Rt.userData.aspect=M,Rt.material=Rp("t:"+p,Br[p],M))}let b=(1+.6*Tt.buff)*(1+.28*a);[on,Bt].forEach(M=>{let C=Z._armK||{k:1,k2:1};M.upper.scale.set(C.k*b,1,C.k*b);let w=(1+.32*Tt.buff)*(1+.22*a);M.fore.scale.set(C.k2*w,1,C.k2*w)});{let M=Z._armK||{k:1,k2:1},C=M.k2*(1+.32*Tt.buff)*(1+.22*a);Bo.forEach(T=>T.scale.set(1,1+.9*(C-1),1));let w=Z.wear.watch&&Ct.get(Z.wear.watch);w&&w.scale.set(C,1,C)}let _=Tt.jitter;if(_>.01&&(Nt.position.x+=Math.sin(e*57)*.008*_,qn.rotation.z+=Math.sin(e*43)*.022*_,i&&e>(A.nextZap||0)&&(A.nextZap=e+Me(1.2,2.6)/Math.max(.3,_),Lt("spark",rt.clone().add(new x(Me(-.5,.5),.75*A.scale,Me(0,.3))),{v:new x(Me(-.4,.4),.5,0),size:.09,life:.4,add:!0}))),h1.forEach((M,C)=>{let w=i&&C<o.bags&&!A.kit,T=bt(M.scale.x,w?1:.001,6,n);M.scale.setScalar(T),M.visible=T>.01}),ft.getWorldPosition(rt),Bp.forEach((M,C)=>{let w=i&&C<o.pings;if(M.k=bt(M.k,w?1:0,5,n),M.s.visible=M.k>.02,!M.s.visible)return;let T=Math.max(1,o.pings),z=e*.55+C/T*Math.PI*2;w&&Math.random()<n*.12&&(M.pop=1,C===0&&we.ding()),M.pop=Math.max(0,M.pop-n*3),M.s.position.set(rt.x+Math.cos(z)*.98*A.scale,rt.y+(.38+Math.sin(e*2.2+M.ph)*.06)*A.scale,rt.z+Math.sin(z)*.62*A.scale+.05),M.s.scale.setScalar((.22+M.pop*.09+Math.sin(e*9+M.ph)*.006)*M.k*A.scale)}),Tt.party>.3&&i&&e>(A.nextConfetti||0)){A.nextConfetti=e+Me(4,7);for(let M=0;M<10;M++)Lt("glow",rt.clone().add(new x(Me(-.6,.6),.9,Me(0,.4))),{v:new x(Me(-.3,.3),Me(-.2,.3),Me(-.1,.2)),g:.8,size:.05,life:1.6,add:!0,color:new ye().setHSL(Math.random(),.9,.6).getHex()})}if(Z.mood==="angry"&&i&&t==="ok"&&e>(A.nextSteam2||0)){A.nextSteam2=e+.45;let M=Math.random()<.5?-1:1;Lt("glow",rt.clone().add(new x(M*.62*A.scale,.3*A.scale,0)),{v:new x(M*.25,.5,0),size:.12,grow:1.4,life:.9,color:14870768,wob:.2})}if(A.puff=Math.max(0,l-n*.6),Pl.visible){let M=new x,C=new x;on.holdIn.getWorldPosition(M),Bt.holdIn.getWorldPosition(C),Bs.worldToLocal(M),Bs.worldToLocal(C),Pl.userData.fit(M,C)}}var Vp={tilt:0,legTilt:0,floorY:null,headFree:!1,freeHands:!1,legSpread:0,liftK:1},iu={sip:"drink",flip:"coin",tug:"balloon",scroll:"phone",selfie:"phone",lick:"icecream",shake:"piggy",read:"receipt"};function Mn(n,e){let t=Yl[n];return!t||iu[n]&&!(Z._held&&xi[Z._held]&&xi[Z._held].kind===iu[n])||B.name&&!e?!1:(B.name&&Gp(!0),Object.assign(B,{name:n,t:0,dur:t.dur,face:null,headY:null,item:null,rightUpright:0,bob:0,sway:0,walkX:0,facing:0,step:0,stepAmp:0,legX:0,fired:{},lastBeat:-1,...Vp}),!0)}function Gp(n){let e=Yl[B.name];e&&e.end&&!n&&e.end(),e&&e.cleanup&&e.cleanup(),Object.assign(B,{name:null,face:null,headY:null,item:null,rightUpright:0,bob:0,sway:0,walkX:0,facing:0,stepAmp:0,legX:0,...Vp}),oi(Bt,"open")}B.once=(n,e)=>!e||B.fired[n]?!1:(B.fired[n]=!0,!0);B.beat=n=>{let e=Math.floor(B.t/n);return e===B.lastBeat?!1:(B.lastBeat=e,!0)};function _1(n,e){B.name&&Yl[B.name].pose(Wt(B.t/B.dur,0,1),n,e)}function op(){let n=new Date().getHours(),t=n>=22||n<6?["nod","nod","stretch","sit"]:["stretch","walk","dance","sit"],i=Z._held&&xi[Z._held]?xi[Z._held].kind:null;i&&t.push(...Array(3).fill({drink:"sip",coin:"flip",balloon:"tug",phone:"scroll",icecream:"lick",piggy:"shake",receipt:"read"}[i]).filter(Boolean)),i==="phone"&&t.push("selfie","selfie"),Z.wear.watch&&t.push("wrist","wrist");let s=Z.body||{};return s.round>.3&&t.push("belly","belly","munch"),s.party>.3&&t.push("dance","dance"),s.jitter>.3&&t.push("buzz","buzz"),s.pings>0&&t.push("swat"),s.buff>.3&&t.push("flex","flex"),t}function Ir(n,e="gym"){let t=Z._held&&Ct.get(Z._held);if(Object.values(Il).flat().forEach(i=>{i.visible=!1}),n){t&&(t.visible=!1),["hat","back","bag"].forEach(s=>{let r=Z.wear[s],o=r&&Ct.get(vu(s,r));o&&(o.visible=!1)}),Z._hover=!1,zr.visible=Fn()!=="kid";let i=e==="pilates"||e==="jacks"?"open":"fist";oi(on,i),oi(Bt,i),Bo.forEach(s=>{s.visible=e==="gym"}),(Il[e]||[]).forEach(s=>{s.visible=!0}),ko.scale.y=.001,rp(!0),A.kit=e}else Bo.forEach(i=>{i.visible=!1}),rp(!1),A.kit=null,kr()}var Ro=()=>{A.kit&&Ir(!1)};function Co(){ft.getWorldPosition(rt);let n=Math.random()<.5?-1:1;Lt("glow",rt.clone().add(new x(n*.5,.25,.35)),{v:new x(n*.2,.2,.1),g:2.2,size:.05,life:.8,add:!0,color:8246268})}var Mu=new Cs(16777215,0,2.6,2);vt.add(Mu);function v1(){let n=Ct.get("phone");if(!n)return;n.getWorldPosition(rt),Mu.position.copy(rt),A.camFlash=1,we.shutter(),Lt("glow",rt.clone(),{size:.9,life:.28,add:!0,color:16777215});for(let t=0;t<6;t++)Lt("spark",rt.clone(),{v:new x(Me(-.6,.6),Me(-.3,.6),Me(0,.5)),size:.06,life:.45,add:!0,drag:3});let e=document.createElement("canvas");e.width=192,e.height=130,Wo(e.getContext("2d"),192,130,{expr:"wink",col:Fr(),glow:.9,t:A.t}),Xo._photo=ht(220,260,(t,i,s)=>{t.fillStyle="#f8fafc",Tn(t,0,0,i,s,10),t.fill();let r=t.createLinearGradient(0,14,0,196);r.addColorStop(0,"#38bdf8"),r.addColorStop(1,"#a78bfa"),t.fillStyle=r,t.fillRect(14,14,i-28,182),t.fillStyle="#e2e8f0",Tn(t,40,44,i-80,120,40),t.fill(),t.drawImage(e,50,62,i-100,82),t.fillStyle="#0f172a",t.font="700 22px -apple-system, Arial",t.textAlign="center",t.fillText("me + my stash",i/2,232)})}function x1(){let n=Ct.get("phone");!n||!Xo._photo||(n.getWorldPosition(rt),Lt("_photo",rt.clone().add(new x(0,.1,.1)),{v:new x(.12,.42,.2),size:.34,aspect:220/260,life:2.2,drag:1.2,wob:.12}))}function M1(){let n=Z._held&&Ct.get(Z._held);n&&(n.getWorldPosition(rt),Lt("glow",rt.clone().add(new x(Me(-.03,.03),.16,.02)),{v:new x(0,.25,0),size:.03,life:.6,add:!0,color:16777215}),we.slurp())}var Ll=new nl,Dl=new K,Lr=null,wn=null;$n.addEventListener("pointerdown",n=>{Lr={x:n.clientX,y:n.clientY,t:performance.now()},Up(),Np(n);let e=b1(n);wn=e&&e.part==="head"&&Z.life==="ok"?{x:n.clientX,y:n.clientY,dist:0}:null,wn&&(Ot.enabled=!1)});$n.addEventListener("pointermove",n=>{Np(n),wn&&(wn.dist+=Math.hypot(n.clientX-wn.x,n.clientY-wn.y),wn.x=n.clientX,wn.y=n.clientY,wn.dist>60&&(wn.dist=0,B.name!=="pet"?(Mn("pet",!0),we.purr(),Vr("tap",{part:"pat"})):B.t=Math.min(B.t,.4)))});var Wp=n=>{Lr&&!(wn!=null&&wn.dist)&&Math.hypot(n.clientX-Lr.x,n.clientY-Lr.y)<10&&performance.now()-Lr.t<450&&E1(n),Lr=null,wn=null,Ot.enabled=!0};$n.addEventListener("pointerup",Wp);$n.addEventListener("pointercancel",Wp);function b1(n){let e=$n.getBoundingClientRect();Dl.set((n.clientX-e.left)/e.width*2-1,-((n.clientY-e.top)/e.height)*2+1),Ll.setFromCamera(Dl,Jt);let t=Ll.intersectObject(Nt,!0).filter(r=>!r.object.userData.noHit&&!r.object.isSprite&&!r.object.isLine&&zi(r.object));if(!t.length)return null;let i=t[0].object,s=null;for(;i&&!s;)s=i.userData.part,i=i.parent;return{part:s||"body",point:t[0].point,object:t[0].object}}function zi(n){for(;n;){if(!n.visible)return!1;n=n.parent}return!0}function E1(n){let e=$n.getBoundingClientRect();Dl.set((n.clientX-e.left)/e.width*2-1,-((n.clientY-e.top)/e.height)*2+1),Ll.setFromCamera(Dl,Jt);let t=Ll.intersectObject(Nt,!0).filter(r=>!r.object.userData.noHit&&!r.object.isSprite&&!r.object.isLine&&zi(r.object));if(!t.length)return;let i=t[0].object,s=null;for(;i&&!s;)s=i.userData.part,i=i.parent;S1(s||"body",t[0].point)}function S1(n,e){let t=Z.life;Vr("tap",{part:n});let i=A.t;if(A.taps=A.taps.filter(r=>i-r<2.2),A.taps.push(i),t==="dead"){A.plantWiggle=1,Ze(220,.4,{vol:.05,slide:.8});return}if(A.taps.length>=5&&t!=="critical"){A.taps=[],A.spin=1,A.dizzy=1.8,we.whoosh(),setTimeout(()=>we.giggle(),500);return}if(t==="critical"){Xp(10),we.zap(),A.bounceV+=.6;return}if(t==="glitch"){A.glitchJit=Me(-.2,.2),we.zap();return}if(t==="low"){A.squint=.6,we.snore();return}if(n==="antenna"){A.flash=1,we.bleep(),An("star",6);return}if(n==="slot"||n==="body"&&e.y<.9){let r=new x;mu.getWorldPosition(r),Xl(r,1,.6),Lt("plus",r.clone().add(new x(0,.15,.2)),{v:new x(0,.7,0),size:.24,aspect:2,life:1.1}),we.coin(),A.bounceV+=.9;return}if(n==="arm"){if(Z.wear.watch&&e.x>0&&Mn("wrist",!0))return;A.wave=1.2,we.giggle();return}if(n==="item"){let r=Z._held&&xi[Z._held]?xi[Z._held].kind:null,o={drink:"sip",coin:"flip",balloon:"tug",phone:"selfie",icecream:"lick",piggy:"shake",receipt:"read"}[r];if(r==="phone"&&(o=(A.phoneTaps=(A.phoneTaps||0)+1)%2?"selfie":"scroll"),o&&T1(e)&&Mn(o,!0))return;A.bounceV+=.8,we.pick(),An("star",5);return}if(n==="plant"){A.bounceV+=.8,we.pick(),An("star",5);return}A.squint=1.1,A.bounceV+=1.5,we.boop();let s=new x;ft.getWorldPosition(s);for(let r=0;r<5;r++)Lt("heart",s.clone().add(new x(Me(-.5,.5),Me(.1,.5),.5)),{v:new x(Me(-.3,.3),Me(.7,1.2),.1),size:Me(.1,.17),life:Me(1,1.5),wob:.4})}function T1(n){let e=Z._held&&Ct.get(Z._held);return e?(e.getWorldPosition(rt),rt.distanceTo(n)<.45):!1}function Xp(n){let e=new x;Wl[1].getWorldPosition(e);for(let t=0;t<n;t++)Lt("spark",e.clone().add(new x(.06,.05,.05)),{v:new x(Me(.2,1.4),Me(.4,1.6),Me(-.4,.6)),g:4,size:Me(.04,.09),life:Me(.35,.7),add:!0})}var rt=new x,ap=new En,w1=new En,Ul=performance.now(),lp=!0,Nl=0;function bu(n){let e=Math.min(.05,(n-Ul)/1e3);Ul=n,A.t+=e,qp(e),D1(e),Ot.update(),Al(),!Ls.checked&&A.t>1&&(Ls.frames++,Ls.time+=e,Ls.time>2.5&&(Ls.checked=!0,Ls.time/Ls.frames>.024&&(On=null,Nn=null,pn.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5)),Eu()))),lp&&(lp=!1,Vr("ready",{ms:Math.round(performance.now())})),Nl=A.paused?0:requestAnimationFrame(bu)}function qp(n){let e=A.t,t=Z.life,i=Fn(t);if(["squint","dizzy","spin","boot","charge","wave","flash","plantWiggle","surprise","idleFaceT"].forEach(v=>{A[v]>0&&(A[v]=Math.max(0,A[v]-n*(v==="spin"?1.25:v==="flash"?2.5:1)))}),A.crtOn&&(A.crt=Math.min(1,A.crt+n/.9),A.crt>=1&&(A.crtOn=!1,A.crt=0)),A.nextBlink-=n,A.nextBlink<=0&&(A.blinkT=.16,A.nextBlink=Me(2,5.2),Math.random()<.2&&(A.nextBlink=.25)),A.blinkT>0?(A.blinkT-=n,A.blink=Math.sin(Wt(1-A.blinkT/.16,0,1)*Math.PI)):A.blink=0,A.nextIdle-=n,A.nextIdle<=0){if(A.nextIdle=Me(8,15),t==="ok"&&Z.mood==="angry"&&!vl&&i!=="baby"&&!B.name)Mn(Math.random()<.6?"stomp":_l(op()));else if(t==="ok"&&Z.mood==="happy"&&!vl){let v=Math.random();i!=="baby"&&!B.name&&v<.55?Mn(_l(op())):v<.66?A.squint=.9:v<.8?(A.idleFace=_l(["calm","smirk","tongue","kawaii"].filter(I=>I!==Z.face)),A.idleFaceT=1.4):v<.9&&i!=="baby"?A.wave=1.1:(A.surprise=.7,A.bounceV+=.7)}}e-A.lastPointer>3&&(A.nextWander-=n,A.nextWander<=0&&(A.lookTarget.set(Me(-.7,.7),Me(-.4,.5)),A.nextWander=Me(1.6,3.6)));let s=t!=="dead";A.look.x=bt(A.look.x,s?A.lookTarget.x:0,6,n),A.look.y=bt(A.look.y,s?A.lookTarget.y:0,6,n);let r=mp[i];A.scaleV+=(r-A.scale)*120*n,A.scaleV*=Math.exp(-9*n),A.scale+=A.scaleV*n,A.bounceV+=-A.bounceY*160*n,A.bounceV*=Math.exp(-7*n),A.bounceY+=A.bounceV*n;let o=Z.mood==="cheer"&&t!=="dead"&&!Vd()?Math.abs(Math.sin(e*4.5))*.12:0,a=Z._hover&&t!=="dead"?.16+Math.sin(e*2.2)*.05:0;A.hoverY=bt(A.hoverY,a,3,n);let l=Tt.round,c=Math.sin(e*(t==="low"?1.2:2.1-.7*l))*(vl?.004:.012+.018*l),h=1-Wt(A.bounceV*.02,-.06,.06);Nt.scale.set(A.scale/Math.sqrt(h),A.scale*h,A.scale/Math.sqrt(h)),Nt.position.y=Math.max(0,A.bounceY)+o+A.hoverY,Nt.rotation.y=(A.spin>0?(1-A.spin)*Math.PI*2:0)+(A.facing||0),_t.scale.y=1+c,qn.position.y=(i==="baby"?.1:.74-.07*l)+c*.6,B.name&&(B.t+=n,(B.t>=B.dur||t!=="ok")&&Gp(t!=="ok"));let f=Op(e),u=t==="dead"?2.5:9;o1.forEach(v=>{yi[v]=bt(yi[v],f[v],u,n)}),on.g.rotation.set(yi.lx,0,yi.lz),on.elbow.rotation.set(yi.lex,0,yi.lez),Bt.g.rotation.set(yi.rx,0,yi.rz),Bt.elbow.rotation.set(yi.rex,0,yi.rez),[on,Bt].forEach(v=>{let I=v===on?Z._held&&i!=="baby"&&t!=="dead"&&!B.freeHands?1:0:B.rightUpright||0;v.upright=bt(v.upright,I,10,n),ap.copy(v.g.quaternion).multiply(v.elbow.quaternion).invert(),v.handUp.quaternion.copy(w1).slerp(ap,v.upright)}),Rt.visible&&(Ml.normal.set(0,1,0),Ml.constant=-Rl,Ml.applyMatrix4(_t.matrixWorld));let d=t==="ok"&&!B.name?Math.sin(e*.7)*.018:0;A.lean=bt(A.lean,f.lean+d,t==="dead"?1.6:5,n),Yn.rotation.z=A.lean;let g=t==="dead"?1.6:7;qn.rotation.z=bt(qn.rotation.z,f.headZ,g,n),qn.rotation.x=bt(qn.rotation.x,f.headX+(s?-A.look.y*.12:0),g,n),ft.rotation.y=bt(ft.rotation.y,B.headY!==null&&B.headY!==void 0?B.headY:s?A.look.x*.28:0,6,n),A.walkX=bt(A.walkX||0,B.walkX||0,4,n),A.facing=bt(A.facing||0,B.facing||0,5,n),Nt.position.x=A.walkX,Nt.position.y+=A.bob=bt(A.bob||0,B.bob||0,6,n),A.legX=bt(A.legX||0,B.legX||0,6,n),xp.forEach((v,I)=>{v.rotation.x=Math.sin((B.step||0)+I*Math.PI)*(B.stepAmp||0)+A.legX}),Yn.rotation.y=B.sway||0,A.tilt=bt(A.tilt||0,B.tilt||0,4.5,n),A.legTilt=bt(A.legTilt||0,B.legTilt||0,4.5,n),Yn.rotation.x=A.tilt,pu.rotation.x=A.legTilt;let y=B.floorY!==void 0&&B.floorY!==null?d1(A.tilt,B.floorY,B.headFree)*(B.liftK??1):0;if(A.lift=bt(A.lift||0,y,7,n),Yn.position.set(0,Fi-Fi*Math.cos(A.tilt)+A.lift,-Fi*Math.sin(A.tilt)),B.floorY!==void 0&&B.floorY!==null){let v=Zh(Kn),I=Zh(Gl),N=B.liftK??1,G=B.headFree?Math.max(B.floorY*N+.004-v,.012-I):B.floorY*N+.004-Math.min(v,I);if(G>0&&(Yn.position.y+=G,A.lift+=G),ko.visible){let D=Math.min(.24*Sn(-A.tilt/1.4),Zh(Kn)-.004);ko.scale.y=Wt(D/.24,.001,1)}}y1(n,e);let m=Z._held&&Ct.get(Z._held);if(m){let v=B.item||{};m.position.set(v.x||0,(m.userData.baseY||0)+(v.y||0),v.z||0),m.rotation.set(v.rx||0,v.ry||0,v.rz||0)}{let v=qn.rotation.z+Yn.rotation.z,I=qn.rotation.x,N=Nt.position.y,G=A.antPrev?{z:v-A.antPrev.z,x:I-A.antPrev.x,y:N-A.antPrev.y}:{z:0,x:0,y:0};A.antPrev={z:v,x:I,y:N},A.antV=A.antV||{z:0,x:0},A.ant=A.ant||{z:0,x:0};let D=t==="dead"?-.9:Math.sin(e*3)*.03,k=0;A.antV.z+=-G.z*40+(D-A.ant.z)*120*n,A.antV.x+=-G.x*40-G.y*12+(k-A.ant.x)*120*n,A.antV.z*=Math.exp(-6*n),A.antV.x*=Math.exp(-6*n),A.ant.z=Wt(A.ant.z+A.antV.z*n,-1,1),A.ant.x=Wt(A.ant.x+A.antV.x*n,-.6,.6),zr.rotation.z=A.ant.z,zr.rotation.x=A.ant.x}gu.position.x=yu.position.x=t==="glitch"&&Math.random()<.15?Me(-.01,.01):0;let p=t==="dead",b=p?A1.set(To.shell):Zn.shell;Le.shell.color.lerp(b,1-Math.exp(-4*n)),Le.shade.color.lerp(p?R1.set(To.shade):Zn.shade,1-Math.exp(-4*n)),Le.sleeve.color.lerp(p&&!Rt.visible?C1.set(To.shell):Zn.sleeve,1-Math.exp(-6*n)),Le.fore.color.lerp(p&&!(Rt.visible&&Zn.longSleeve)?I1.set(To.shell):Zn.fore,1-Math.exp(-6*n)),Le.leg.color.lerp(p?P1.set(To.shade):Zn.leg,1-Math.exp(-6*n));let _=Yh();Pr.set(_),A.camFlash>0&&(A.camFlash=Math.max(0,A.camFlash-n*4.5)),Mu.intensity=(A.camFlash||0)*9,pn.toneMappingExposure=.86+(A.camFlash||0)*.55;let M=i==="grown"?2.6:1.6;t==="low"&&(M=.8),p&&(M=0),A.flash>0&&(M+=A.flash*6),t==="critical"&&(Math.random()<.08?A.flicker=Me(.15,1):A.flicker=bt(A.flicker,1,4,n),M*=A.flicker),Le.led.emissive.copy(Pr),Le.led.emissiveIntensity=M,jh.emissive.copy(Pr),jh.emissiveIntensity=p?0:M*.55,as.material.color.copy(Pr),as.material.opacity=(t==="low"?.4:.9)+A.flash*.6,as.scale.setScalar(.5+Math.sin(e*3)*.04+A.flash*.5),Fs.material.color.copy(Pr),Fs.material.opacity=p?0:.7,Fs.visible=!p,Fo.color.copy(Pr),Fo.intensity=p?0:(t==="low"?.35:.9)*(t==="critical"?A.flicker:1),Hl.emissiveIntensity=p?.6:t==="low"?.85:1.3;let C=a1(e);C.chub=Math.round(Tt.round*10)/10;let w=[C.chub,C.expr,C.col,(C.glow||0).toFixed(2),Math.round((C.lx||0)*30),Math.round((C.ly||0)*30),Math.round((C.blink||0)*12),C.crt?C.crt.toFixed(3):0,C.progress?C.progress.toFixed(2):0,C.expr==="glitch"||C.expr==="dizzy"||C.expr==="buzzed"||C.expr==="pant"?C.t.toFixed(2):0,C.mask||"",C.fangs?1:0].join("|");w!==tp&&(tp=w,Wo(Yx,du,vp,C),Oo.needsUpdate=!0);let T=p&&e-A.deadAt>1.4?1:0;A.plant=bt(A.plant,T,T?1.3:4,n),vi.visible=A.plant>.01,zo.visible=vi.visible;let z=A.plant<1?1-Math.pow(1-A.plant,3):1;if(vi.scale.setScalar(Math.max(.001,z*(i==="baby"?.75:1))),vi.rotation.z=Math.sin(e*1.4)*.05+Math.sin(e*18)*.12*A.plantWiggle,zo.scale.setScalar(Math.max(.001,z)),t==="low"&&e>A.nextZ&&(A.nextZ=e+1.3,ft.getWorldPosition(rt),Lt("z",rt.clone().add(new x(.55,.45,.1)),{v:new x(.12,.35,0),size:.18,life:2.2,grow:.4,wob:.3})),t==="critical"&&e>A.nextSpark&&(A.nextSpark=e+Me(.4,1.4),Xp(6),Math.random()<.4&&we.zap()),Z.mood==="cheer"&&!Vd()&&t!=="dead"&&e>A.nextCheer&&(A.nextCheer=e+.9,ft.getWorldPosition(rt),Xl(rt.clone().add(new x(0,.6,0)),1,1.4)),Z._held==="coffee"&&e>(A.nextSteam||0)){A.nextSteam=e+.5;let v=Ct.get("coffee");v&&zi(v)&&(v.getWorldPosition(rt),Lt("glow",rt.clone().add(new x(Me(-.02,.02),.17,0)),{v:new x(Me(-.03,.03),.18,0),size:.07,life:1.8,grow:1.2,wob:.2,color:13358561}))}A.sparkle-=n,A.sparkle<=0&&(A.sparkle=.35,Ct.forEach(v=>{if(v.visible&&v.userData.sparkle&&zi(v)){let I=new Ii().setFromObject(v);I.isEmpty()||Lt("star",new x(Me(I.min.x,I.max.x),Me(I.min.y,I.max.y),I.max.z+.02),{size:Me(.05,.1),life:.5,add:!0})}}));let E=cu().id==="black"&&!p;$h.intensity=bt($h.intensity,p?.6:.85,3,n),Uo.color.lerp(p?cp.set("#94a3b8"):cp.set("#7dd3fc"),1-Math.exp(-3*n)),Uo.intensity=bt(Uo.intensity,E?2.6:1.7,3,n),Bi.intensity=bt(Bi.intensity,p?1.7:2.3,3,n),_p.color.lerp(p?hp.set("#64748b"):hp.set(Yh()==="#000000"?"#34d399":Yh()),1-Math.exp(-3*n)),hu.classList.toggle("dead",p),vt.background=p?Kh.dead:Kh.live,Bl.scale.setScalar(A.scale*(1-Math.min(.5,Nt.position.y))),Cp.forEach(v=>v.fn(e,n)),i1(n),r1(n)}var A1=new ye,R1=new ye,C1=new ye,P1=new ye,cp=new ye,hp=new ye,I1=new ye,Pr=new ye,Ho=5;function Eu(){let n=hu.getBoundingClientRect(),e=Math.max(1,n.width),t=Math.max(1,n.height);pn.setSize(e,t,!1),Jt.aspect=e/t;let i=Math.tan(rl.degToRad(Jt.fov/2)),s=1.9/i,r=1.25/(i*Jt.aspect),o=Math.max(s,r),a=Jt.position.clone().sub(Ot.target),l=a.length();a.setLength(l*(o/Ho)),Jt.position.copy(Ot.target).add(a),Ho=o,Ot.minDistance=o*.5,Ot.maxDistance=o*1.7,Jt.updateProjectionMatrix(),On&&(On.setPixelRatio(pn.getPixelRatio()),On.setSize(e,t)),Nn&&(Nn.setPixelRatio(pn.getPixelRatio()),Nn.setSize(e,t)),A.paused&&Al()}new ResizeObserver(Eu).observe(hu);var L1={hat:"head",glasses:"head",top:"body",neck:"body",bag:"body",hand:"body",watch:"body",back:"back"},yt={on:!1,t:0,fromT:new x,toT:new x,from:new ri,to:new ri};function Vo(n){if(Yp=n||"all",Hr=0,vl)return;Fn(Z.life)==="baby"&&n!=="all"&&(n="head");let t=new x,i=new ri().setFromVector3(Jt.position.clone().sub(Ot.target)),s=1,r=Math.abs(i.theta)>1.1?.3*Math.sign(i.theta||1):i.theta,o=1.42;n==="head"?(ft.getWorldPosition(t),t.y+=.04,s=.64):n==="body"?(Kn.getWorldPosition(t),t.y+=.08,s=.56,o=1.4):n==="back"?(Kn.getWorldPosition(t),t.y+=.26,s=.86,r=2.45,o=1.32):(t.set(0,.9,0),r=.18,o=1.45),yt.fromT.copy(Ot.target),yt.toT.copy(t),yt.from.copy(i),yt.to.set(Ho*s,o,r);let a=yt.to.theta-yt.from.theta;for(;a>Math.PI;)a-=Math.PI*2;for(;a<-Math.PI;)a+=Math.PI*2;yt.to.theta=yt.from.theta+a,yt.t=0,yt.on=!0}function D1(n){if(Hr&&A.t>Hr&&Vo(Yp),!yt.on)return;yt.t=Math.min(1,yt.t+n/.9);let e=yt.t<.5?2*yt.t*yt.t:1-Math.pow(-2*yt.t+2,2)/2;Ot.target.lerpVectors(yt.fromT,yt.toT,e);let t=new ri(sn(yt.from.radius,yt.to.radius,e),sn(yt.from.phi,yt.to.phi,e),sn(yt.from.theta,yt.to.theta,e));Jt.position.copy(Ot.target).add(new x().setFromSpherical(t)),yt.t>=1&&(yt.on=!1)}var Yp="all",Hr=0;$n.addEventListener("pointerdown",()=>{yt.on=!1,Hr=0});$n.addEventListener("pointerup",()=>{Hr=A.t+5});function ls(n,e,t){let i=Math.abs(n.x)-(e[0]-t),s=Math.abs(n.y)-(e[1]-t),r=Math.abs(n.z)-(e[2]-t),o=Math.max(i,0),a=Math.max(s,0),l=Math.max(r,0);return Math.sqrt(o*o+a*a+l*l)+Math.min(Math.max(i,Math.max(s,r)),0)-t}var Jh=(n,e,t)=>Math.hypot(n.x,n.y-Wt(n.y,-t/2,t/2),n.z)-e;function U1(n=["hand"],e={}){vt.updateMatrixWorld(!0);let t=[];if(e.hand){let c=on,h=f=>u=>(u.length()-1)*Math.min(f.x,f.y,f.z);t.push({name:"palm",m:c.palm,sdf:h(c.palm.scale)}),c.fingers.children.forEach((f,u)=>{let{radius:d,tube:g,arc:y}=f.geometry.parameters;t.push({name:"finger"+u,m:f,sdf:m=>{let p=Math.atan2(m.y,m.x);return p<0&&(p+=Math.PI*2),p<=y?Math.hypot(Math.hypot(m.x,m.y)-d,m.z)-g:Math.min(Math.hypot(m.x-d,m.y,m.z),Math.hypot(m.x-d*Math.cos(y),m.y-d*Math.sin(y),m.z))-g}})}),t.push({name:"thumb",m:c.thumb.children[0],sdf:f=>Jh(f,.024,.036)})}e.arms&&[on,Bt].forEach((c,h)=>{t.push({name:"upper"+h,m:c.upper,sdf:f=>Jh(f,.074,.12)}),t.push({name:"fore"+h,m:c.fore,sdf:f=>Jh(f,.068,.1)})}),Fn()==="baby"?t.push({name:"head",m:Sp,sdf:c=>ls(c,[.56,.54,.49],.48)}):(t.push({name:"head",m:Gl,sdf:c=>ls(c,[.64,.54,.5],.4)}),t.push({name:"body",m:Kn,sdf:c=>ls(c,[.4,.3,.31],.24)}),Wl.forEach((c,h)=>{zi(c)&&t.push({name:"pod"+h,m:c,sdf:f=>f.length()-.135})}));let s=[],r=new Mt,o=new x,a={},l=n.map(c=>{let h=Z.wear[c],f=vu(c,h);return h&&Ct.has(f)?[h,Ct.get(f)]:null}).filter(Boolean).concat((e.objects||[]).map((c,h)=>[c.name||"object"+h,c]));for(let[c,h]of l){if(!zi(h))continue;let f=null;h.traverse(u=>{if(!u.isMesh||!u.visible||!u.geometry||!u.geometry.attributes.position)return;let d=u.geometry.attributes.position;for(let g of t)if(!(u.userData.underHead&&g.name==="head")){r.copy(g.m.matrixWorld).invert();for(let y=0;y<d.count;y+=2){o.fromBufferAttribute(d,y).applyMatrix4(u.matrixWorld).applyMatrix4(r);let m=g.sdf(o);m<-(e.tol??.004)&&(!f||m<f.depth)&&(f={item:c,part:g.name,depth:+m.toFixed(3)}),e.gaps&&m<(a[g.name]??9)&&(a[g.name]=m)}}}),f&&s.push(f)}return e.gaps?{out:s,gaps:Object.fromEntries(Object.entries(a).map(([c,h])=>[c,+h.toFixed(3)]))}:s}function N1(n,e=1/30){for(let t=0;t<n;t+=e)A.t+=e,qp(e)}function su(n,e={}){if(!n||typeof n!="object")return;let t=JSON.stringify({c:Z.colour,l:Z.led,f:Z.face,w:Z.wear});if(wl.some(s=>s.id===n.colour)&&(Z.colour=n.colour),Or.some(s=>s.id===n.led)&&(Z.led=n.led),ou.some(s=>s.id===n.face)&&(Z.face=n.face),n.wear&&typeof n.wear=="object"){let s={...lu};for(let[r]of Ol){let o=n.wear[r];o&&(au[r]||[]).some(a=>a.id===o)&&(s[r]=o)}Z.wear=s}let i=t!==JSON.stringify({c:Z.colour,l:Z.led,f:Z.face,w:Z.wear});if(kr(),i&&!e.quiet){if(A.bounceV+=.8,An("star",6),we.pick(),e.slot&&setTimeout(()=>Vo(L1[e.slot]||"all"),60),e.slot&&Z.wear[e.slot]&&Z.life==="ok"&&Fn()!=="baby"){let s=e.slot==="hand"&&xi[Z.wear.hand]?xi[Z.wear.hand].kind:null,r={drink:"sip",coin:"flip",balloon:"tug",phone:"selfie",icecream:"lick",piggy:"shake",receipt:"read"}[s];setTimeout(()=>Mn(r||(e.slot==="watch"?"wrist":"admire"),!0),700)}Z.wear.back==="jetpack"&&e.slot==="back"&&we.whoosh(),e.kind==="led"&&(A.flash=1),e.kind==="face"&&(A.squint=0,A.idleFaceT=0)}}var up={buy:()=>{we.coin(),setTimeout(()=>we.up(),120),An("star",18),A.bounceV+=1.4,A.spin=1,Cl(3)},earn:n=>{we.coin(),Cl(Math.min(6,Math.max(1,Math.round((n&&n.points||10)/10)))),n&&n.points&&Fp("+"+n.points),A.bounceV+=1,A.squint=.8},cheer:()=>{let n=Z.mood;Z.mood="cheer",we.up(),An("star",12),setTimeout(()=>{Z.mood==="cheer"&&(Z.mood=n==="cheer"?"happy":n)},2600)},wave:()=>{A.wave=1.4,we.giggle()},spin:()=>{A.spin=1,A.dizzy=1.4,we.whoosh(),setTimeout(()=>we.giggle(),500)},surprise:()=>{A.spin=1,An("star",14),we.up(),A.bounceV+=1.3},dance:()=>Mn("dance",!0),cross:()=>Mn("stomp",!0),munch:()=>Mn("munch",!0),buzz:()=>Mn("buzz",!0),flex:()=>Mn("flex",!0),gym:n=>Mn(n&&n.workout&&Il[n.workout]?n.workout:"gym",!0),bags:()=>{A.bounceV+=.6,we.thud()},act:n=>n&&Mn(n.action,!0),shake:()=>{A.bounceV+=.5,Ze(300,.12,{type:"triangle",vol:.05,slide:.7})}};function ru(n){if(!(!n||typeof n!="object"))switch(n.type){case"init":n.body&&nu(n.body,!0),typeof n.sound=="boolean"&&(Sl=n.sound),n.status&&tu(n.status,!0),su(n.look,{quiet:!0}),n.focus&&Vo(n.focus);break;case"look":su(n.look,n);break;case"status":tu(n.status||{},!!n.quiet);break;case"body":nu(n.body,!!n.quiet);break;case"focus":Vo(n.kind||"all");break;case"fx":up[n.name]&&up[n.name](n);break;case"sound":Sl=!!n.on,Sl&&we.pick();break;case"pause":if(n.on)A.paused=!0,A.pausedAt=performance.now();else if(A.paused){A.paused=!1;let e=performance.now()-(A.pausedAt||0);Ul=performance.now(),Nl||(Nl=requestAnimationFrame(bu)),e>8e3&&Z.life==="ok"&&Fn()!=="baby"&&setTimeout(()=>Mn("hello",!0),400)}break;case"touch":Up();break;case"faceThumbs":{let e=(Or.find(r=>r.id===n.led)||Or[0]).hex,t={},i=document.createElement("canvas");i.width=192,i.height=130;let s=i.getContext("2d");for(let r of ou)Wo(s,i.width,i.height,{expr:r.id,col:e,glow:.9,t:1.3}),t[r.id]=i.toDataURL("image/png");Vr("faceThumbs",{led:n.led,thumbs:t});break}default:}}var Zp=n=>{let e=n&&n.data;if(typeof e=="string")try{e=JSON.parse(e)}catch{return}ru(e)};window.addEventListener("message",Zp);document.addEventListener("message",Zp);window.StashScene={handle:ru,catalogue:{SHELLS:wl,LEDS:Or,FACES:ou,SLOTS:Ol,ITEMS:au,BABY_OK:dp,HIDES_ANTENNA:pp},drawFace:Wo,ledHex:Fr,state:Z,debug:{clipReport:U1,simulate:N1,setStatus:tu,setLookFromHost:su,focusOn:Vo,built:Ct,act:B,startAction:n=>Mn(n,!0),render:()=>Al(),ACTIONS:Yl,GRIPS:xi,NEEDS:iu,gymProps:Bs,WORKOUT_KIT:Il,dumbbells:Bo,headShell:Gl,body:Kn,torso:Yn,root:Nt,setBody:nu,bodyNow:Tt,armL:on,armR:Bt,setGrip:oi,applyLook:kr,poseTarget:Op,bloom:n=>(n||(On=null,Nn=null),!!On),pause:n=>ru({type:"pause",on:!!n}),cam:()=>({pos:Jt.position.toArray().map(n=>+n.toFixed(2)),target:Ot.target.toArray().map(n=>+n.toFixed(2)),baseDist:Ho,min:Ot.minDistance}),camAt:(n="all",e=1,t=.25,i=1.4)=>{let s={handL:on.hand,handR:Bt.hand,head:ft,body:Kn,all:Nt}[n]||Nt;Hr=0,yt.on=!1,Ot.minDistance=.05,vt.updateMatrixWorld(!0);let r=new x;s.getWorldPosition(r),n==="all"&&r.set(0,.9,0),Ot.target.copy(r),Jt.position.copy(r).add(new x().setFromSpherical(new ri(Ho*e,i,t))),Jt.lookAt(r),Jt.updateMatrixWorld(),Al()}}};var O1=()=>{kr(),Eu(),Nl=requestAnimationFrame(n=>{Ul=n,bu(n)})};O1();Vr("booted");})();
