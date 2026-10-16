/* GENERATED from stash-pet/scene.js (4fe1596227e0dc67). Do not edit. */
"use strict";(()=>{var Ph="160",Us={LEFT:0,MIDDLE:1,RIGHT:2,ROTATE:0,DOLLY:1,PAN:2},Ns={ROTATE:0,PAN:1,DOLLY_PAN:2,DOLLY_ROTATE:3},f0=0,ku=1,d0=2;var xd=1,Ih=2,Ci=3,di=0,Yt=1,dt=2;var ui=0,$i=1,pi=2,Bu=3,Hu=4,p0=5,xs=100,m0=101,g0=102,Vu=103,Gu=104,y0=200,_0=201,v0=202,x0=203,Bc=204,Hc=205,b0=206,M0=207,E0=208,S0=209,T0=210,w0=211,A0=212,R0=213,C0=214,P0=0,I0=1,L0=2,Ca=3,D0=4,U0=5,N0=6,O0=7,bd=0,z0=1,F0=2,ji=0,Lh=1,Dh=2,Uh=3,wo=4,k0=5,Nh=6;var Md=300,mr=301,gr=302,Vc=303,Gc=304,ll=306,ho=1e3,ti=1001,Wc=1002,bn=1003,Wu=1004;var sc=1005;var Hn=1006,B0=1007;var uo=1008;var Qi=1009,H0=1010,V0=1011,Oh=1012,Ed=1013,Zi=1014,Ji=1015,Dn=1016,Sd=1017,Td=1018,Es=1020,G0=1021,ni=1023,W0=1024,X0=1025,Ss=1026,yr=1027,q0=1028,wd=1029,Y0=1030,Ad=1031,Rd=1033,rc=33776,oc=33777,ac=33778,lc=33779,Xu=35840,qu=35841,Yu=35842,Zu=35843,Cd=36196,Ju=37492,Ku=37496,$u=37808,ju=37809,Qu=37810,ef=37811,tf=37812,nf=37813,sf=37814,rf=37815,of=37816,af=37817,lf=37818,cf=37819,hf=37820,uf=37821,cc=36492,ff=36494,df=36495,Z0=36283,pf=36284,mf=36285,gf=36286;var Pa=2300,Ia=2301,hc=2302,yf=2400,_f=2401,vf=2402;var Pd=3e3,Ts=3001,J0=3200,K0=3201,Id=0,$0=1,wn="",kt="srgb",Ii="srgb-linear",zh="display-p3",cl="display-p3-linear",La="linear",St="srgb",Da="rec709",Ua="p3";var Ws=7680;var xf=519,j0=512,Q0=513,em=514,Ld=515,tm=516,nm=517,im=518,sm=519,Xc=35044;var bf="300 es",qc=1035,Pi=2e3,Na=2001,mi=class{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});let i=this._listeners;i[e]===void 0&&(i[e]=[]),i[e].indexOf(t)===-1&&i[e].push(t)}hasEventListener(e,t){if(this._listeners===void 0)return!1;let i=this._listeners;return i[e]!==void 0&&i[e].indexOf(t)!==-1}removeEventListener(e,t){if(this._listeners===void 0)return;let s=this._listeners[e];if(s!==void 0){let r=s.indexOf(t);r!==-1&&s.splice(r,1)}}dispatchEvent(e){if(this._listeners===void 0)return;let i=this._listeners[e.type];if(i!==void 0){e.target=this;let s=i.slice(0);for(let r=0,o=s.length;r<o;r++)s[r].call(this,e);e.target=null}}},un=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"],Mf=1234567,so=Math.PI/180,fo=180/Math.PI;function fi(){let n=Math.random()*4294967295|0,e=Math.random()*4294967295|0,t=Math.random()*4294967295|0,i=Math.random()*4294967295|0;return(un[n&255]+un[n>>8&255]+un[n>>16&255]+un[n>>24&255]+"-"+un[e&255]+un[e>>8&255]+"-"+un[e>>16&15|64]+un[e>>24&255]+"-"+un[t&63|128]+un[t>>8&255]+"-"+un[t>>16&255]+un[t>>24&255]+un[i&255]+un[i>>8&255]+un[i>>16&255]+un[i>>24&255]).toLowerCase()}function Wt(n,e,t){return Math.max(e,Math.min(t,n))}function Fh(n,e){return(n%e+e)%e}function rm(n,e,t,i,s){return i+(n-e)*(s-i)/(t-e)}function om(n,e,t){return n!==e?(t-n)/(e-n):0}function ro(n,e,t){return(1-t)*n+t*e}function am(n,e,t,i){return ro(n,e,1-Math.exp(-t*i))}function lm(n,e=1){return e-Math.abs(Fh(n,e*2)-e)}function cm(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*(3-2*n))}function hm(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*n*(n*(n*6-15)+10))}function um(n,e){return n+Math.floor(Math.random()*(e-n+1))}function fm(n,e){return n+Math.random()*(e-n)}function dm(n){return n*(.5-Math.random())}function pm(n){n!==void 0&&(Mf=n);let e=Mf+=1831565813;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}function mm(n){return n*so}function gm(n){return n*fo}function Yc(n){return(n&n-1)===0&&n!==0}function ym(n){return Math.pow(2,Math.ceil(Math.log(n)/Math.LN2))}function Oa(n){return Math.pow(2,Math.floor(Math.log(n)/Math.LN2))}function _m(n,e,t,i,s){let r=Math.cos,o=Math.sin,a=r(t/2),l=o(t/2),c=r((e+i)/2),h=o((e+i)/2),f=r((e-i)/2),u=o((e-i)/2),d=r((i-e)/2),m=o((i-e)/2);switch(s){case"XYX":n.set(a*h,l*f,l*u,a*c);break;case"YZY":n.set(l*u,a*h,l*f,a*c);break;case"ZXZ":n.set(l*f,l*u,a*h,a*c);break;case"XZX":n.set(a*h,l*m,l*d,a*c);break;case"YXY":n.set(l*d,a*h,l*m,a*c);break;case"ZYZ":n.set(l*m,l*d,a*h,a*c);break;default:console.warn("THREE.MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: "+s)}}function hi(n,e){switch(e.constructor){case Float32Array:return n;case Uint32Array:return n/4294967295;case Uint16Array:return n/65535;case Uint8Array:return n/255;case Int32Array:return Math.max(n/2147483647,-1);case Int16Array:return Math.max(n/32767,-1);case Int8Array:return Math.max(n/127,-1);default:throw new Error("Invalid component type.")}}function xt(n,e){switch(e.constructor){case Float32Array:return n;case Uint32Array:return Math.round(n*4294967295);case Uint16Array:return Math.round(n*65535);case Uint8Array:return Math.round(n*255);case Int32Array:return Math.round(n*2147483647);case Int16Array:return Math.round(n*32767);case Int8Array:return Math.round(n*127);default:throw new Error("Invalid component type.")}}var hl={DEG2RAD:so,RAD2DEG:fo,generateUUID:fi,clamp:Wt,euclideanModulo:Fh,mapLinear:rm,inverseLerp:om,lerp:ro,damp:am,pingpong:lm,smoothstep:cm,smootherstep:hm,randInt:um,randFloat:fm,randFloatSpread:dm,seededRandom:pm,degToRad:mm,radToDeg:gm,isPowerOfTwo:Yc,ceilPowerOfTwo:ym,floorPowerOfTwo:Oa,setQuaternionFromProperEuler:_m,normalize:xt,denormalize:hi},$=class n{constructor(e=0,t=0){n.prototype.isVector2=!0,this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){let t=this.x,i=this.y,s=e.elements;return this.x=s[0]*t+s[3]*i+s[6],this.y=s[1]*t+s[4]*i+s[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(Wt(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y;return t*t+i*i}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){let i=Math.cos(t),s=Math.sin(t),r=this.x-e.x,o=this.y-e.y;return this.x=r*i-o*s+e.x,this.y=r*s+o*i+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}},ht=class n{constructor(e,t,i,s,r,o,a,l,c){n.prototype.isMatrix3=!0,this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,a,l,c)}set(e,t,i,s,r,o,a,l,c){let h=this.elements;return h[0]=e,h[1]=s,h[2]=a,h[3]=t,h[4]=r,h[5]=l,h[6]=i,h[7]=o,h[8]=c,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],this}extractBasis(e,t,i){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),i.setFromMatrix3Column(this,2),this}setFromMatrix4(e){let t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],a=i[3],l=i[6],c=i[1],h=i[4],f=i[7],u=i[2],d=i[5],m=i[8],_=s[0],p=s[3],g=s[6],M=s[1],y=s[4],b=s[7],I=s[2],A=s[5],T=s[8];return r[0]=o*_+a*M+l*I,r[3]=o*p+a*y+l*A,r[6]=o*g+a*b+l*T,r[1]=c*_+h*M+f*I,r[4]=c*p+h*y+f*A,r[7]=c*g+h*b+f*T,r[2]=u*_+d*M+m*I,r[5]=u*p+d*y+m*A,r[8]=u*g+d*b+m*T,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8];return t*o*h-t*a*c-i*r*h+i*a*l+s*r*c-s*o*l}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8],f=h*o-a*c,u=a*l-h*r,d=c*r-o*l,m=t*f+i*u+s*d;if(m===0)return this.set(0,0,0,0,0,0,0,0,0);let _=1/m;return e[0]=f*_,e[1]=(s*c-h*i)*_,e[2]=(a*i-s*o)*_,e[3]=u*_,e[4]=(h*t-s*l)*_,e[5]=(s*r-a*t)*_,e[6]=d*_,e[7]=(i*l-c*t)*_,e[8]=(o*t-i*r)*_,this}transpose(){let e,t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){let t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,i,s,r,o,a){let l=Math.cos(r),c=Math.sin(r);return this.set(i*l,i*c,-i*(l*o+c*a)+o+e,-s*c,s*l,-s*(-c*o+l*a)+a+t,0,0,1),this}scale(e,t){return this.premultiply(uc.makeScale(e,t)),this}rotate(e){return this.premultiply(uc.makeRotation(-e)),this}translate(e,t){return this.premultiply(uc.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,i,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<9;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<9;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e}clone(){return new this.constructor().fromArray(this.elements)}},uc=new ht;function Dd(n){for(let e=n.length-1;e>=0;--e)if(n[e]>=65535)return!0;return!1}function za(n){return document.createElementNS("http://www.w3.org/1999/xhtml",n)}function vm(){let n=za("canvas");return n.style.display="block",n}var Ef={};function oo(n){n in Ef||(Ef[n]=!0,console.warn(n))}var Sf=new ht().set(.8224621,.177538,0,.0331941,.9668058,0,.0170827,.0723974,.9105199),Tf=new ht().set(1.2249401,-.2249404,0,-.0420569,1.0420571,0,-.0196376,-.0786361,1.0982735),Qo={[Ii]:{transfer:La,primaries:Da,toReference:n=>n,fromReference:n=>n},[kt]:{transfer:St,primaries:Da,toReference:n=>n.convertSRGBToLinear(),fromReference:n=>n.convertLinearToSRGB()},[cl]:{transfer:La,primaries:Ua,toReference:n=>n.applyMatrix3(Tf),fromReference:n=>n.applyMatrix3(Sf)},[zh]:{transfer:St,primaries:Ua,toReference:n=>n.convertSRGBToLinear().applyMatrix3(Tf),fromReference:n=>n.applyMatrix3(Sf).convertLinearToSRGB()}},xm=new Set([Ii,cl]),yt={enabled:!0,_workingColorSpace:Ii,get workingColorSpace(){return this._workingColorSpace},set workingColorSpace(n){if(!xm.has(n))throw new Error(`Unsupported working color space, "${n}".`);this._workingColorSpace=n},convert:function(n,e,t){if(this.enabled===!1||e===t||!e||!t)return n;let i=Qo[e].toReference,s=Qo[t].fromReference;return s(i(n))},fromWorkingColorSpace:function(n,e){return this.convert(n,this._workingColorSpace,e)},toWorkingColorSpace:function(n,e){return this.convert(n,e,this._workingColorSpace)},getPrimaries:function(n){return Qo[n].primaries},getTransfer:function(n){return n===wn?La:Qo[n].transfer}};function dr(n){return n<.04045?n*.0773993808:Math.pow(n*.9478672986+.0521327014,2.4)}function fc(n){return n<.0031308?n*12.92:1.055*Math.pow(n,.41666)-.055}var Xs,Fa=class{static getDataURL(e){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>"u")return e.src;let t;if(e instanceof HTMLCanvasElement)t=e;else{Xs===void 0&&(Xs=za("canvas")),Xs.width=e.width,Xs.height=e.height;let i=Xs.getContext("2d");e instanceof ImageData?i.putImageData(e,0,0):i.drawImage(e,0,0,e.width,e.height),t=Xs}return t.width>2048||t.height>2048?(console.warn("THREE.ImageUtils.getDataURL: Image converted to jpg for performance reasons",e),t.toDataURL("image/jpeg",.6)):t.toDataURL("image/png")}static sRGBToLinear(e){if(typeof HTMLImageElement<"u"&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&e instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&e instanceof ImageBitmap){let t=za("canvas");t.width=e.width,t.height=e.height;let i=t.getContext("2d");i.drawImage(e,0,0,e.width,e.height);let s=i.getImageData(0,0,e.width,e.height),r=s.data;for(let o=0;o<r.length;o++)r[o]=dr(r[o]/255)*255;return i.putImageData(s,0,0),t}else if(e.data){let t=e.data.slice(0);for(let i=0;i<t.length;i++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[i]=Math.floor(dr(t[i]/255)*255):t[i]=dr(t[i]);return{data:t,width:e.width,height:e.height}}else return console.warn("THREE.ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),e}},bm=0,ka=class{constructor(e=null){this.isSource=!0,Object.defineProperty(this,"id",{value:bm++}),this.uuid=fi(),this.data=e,this.version=0}set needsUpdate(e){e===!0&&this.version++}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];let i={uuid:this.uuid,url:""},s=this.data;if(s!==null){let r;if(Array.isArray(s)){r=[];for(let o=0,a=s.length;o<a;o++)s[o].isDataTexture?r.push(dc(s[o].image)):r.push(dc(s[o]))}else r=dc(s);i.url=r}return t||(e.images[this.uuid]=i),i}};function dc(n){return typeof HTMLImageElement<"u"&&n instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&n instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&n instanceof ImageBitmap?Fa.getDataURL(n):n.data?{data:Array.from(n.data),width:n.width,height:n.height,type:n.data.constructor.name}:(console.warn("THREE.Texture: Unable to serialize Texture."),{})}var Mm=0,Vn=class n extends mi{constructor(e=n.DEFAULT_IMAGE,t=n.DEFAULT_MAPPING,i=ti,s=ti,r=Hn,o=uo,a=ni,l=Qi,c=n.DEFAULT_ANISOTROPY,h=wn){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:Mm++}),this.uuid=fi(),this.name="",this.source=new ka(e),this.mipmaps=[],this.mapping=t,this.channel=0,this.wrapS=i,this.wrapT=s,this.magFilter=r,this.minFilter=o,this.anisotropy=c,this.format=a,this.internalFormat=null,this.type=l,this.offset=new $(0,0),this.repeat=new $(1,1),this.center=new $(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new ht,this.generateMipmaps=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,typeof h=="string"?this.colorSpace=h:(oo("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace=h===Ts?kt:wn),this.userData={},this.version=0,this.onUpdate=null,this.isRenderTargetTexture=!1,this.needsPMREMUpdate=!1}get image(){return this.source.data}set image(e=null){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];let i={metadata:{version:4.6,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(i.userData=this.userData),t||(e.textures[this.uuid]=i),i}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(e){if(this.mapping!==Md)return e;if(e.applyMatrix3(this.matrix),e.x<0||e.x>1)switch(this.wrapS){case ho:e.x=e.x-Math.floor(e.x);break;case ti:e.x=e.x<0?0:1;break;case Wc:Math.abs(Math.floor(e.x)%2)===1?e.x=Math.ceil(e.x)-e.x:e.x=e.x-Math.floor(e.x);break}if(e.y<0||e.y>1)switch(this.wrapT){case ho:e.y=e.y-Math.floor(e.y);break;case ti:e.y=e.y<0?0:1;break;case Wc:Math.abs(Math.floor(e.y)%2)===1?e.y=Math.ceil(e.y)-e.y:e.y=e.y-Math.floor(e.y);break}return this.flipY&&(e.y=1-e.y),e}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}get encoding(){return oo("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace===kt?Ts:Pd}set encoding(e){oo("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace=e===Ts?kt:wn}};Vn.DEFAULT_IMAGE=null;Vn.DEFAULT_MAPPING=Md;Vn.DEFAULT_ANISOTROPY=1;var Ut=class n{constructor(e=0,t=0,i=0,s=1){n.prototype.isVector4=!0,this.x=e,this.y=t,this.z=i,this.w=s}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,i,s){return this.x=e,this.y=t,this.z=i,this.w=s,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w!==void 0?e.w:1,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=this.w,o=e.elements;return this.x=o[0]*t+o[4]*i+o[8]*s+o[12]*r,this.y=o[1]*t+o[5]*i+o[9]*s+o[13]*r,this.z=o[2]*t+o[6]*i+o[10]*s+o[14]*r,this.w=o[3]*t+o[7]*i+o[11]*s+o[15]*r,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){this.w=2*Math.acos(e.w);let t=Math.sqrt(1-e.w*e.w);return t<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/t,this.y=e.y/t,this.z=e.z/t),this}setAxisAngleFromRotationMatrix(e){let t,i,s,r,l=e.elements,c=l[0],h=l[4],f=l[8],u=l[1],d=l[5],m=l[9],_=l[2],p=l[6],g=l[10];if(Math.abs(h-u)<.01&&Math.abs(f-_)<.01&&Math.abs(m-p)<.01){if(Math.abs(h+u)<.1&&Math.abs(f+_)<.1&&Math.abs(m+p)<.1&&Math.abs(c+d+g-3)<.1)return this.set(1,0,0,0),this;t=Math.PI;let y=(c+1)/2,b=(d+1)/2,I=(g+1)/2,A=(h+u)/4,T=(f+_)/4,z=(m+p)/4;return y>b&&y>I?y<.01?(i=0,s=.707106781,r=.707106781):(i=Math.sqrt(y),s=A/i,r=T/i):b>I?b<.01?(i=.707106781,s=0,r=.707106781):(s=Math.sqrt(b),i=A/s,r=z/s):I<.01?(i=.707106781,s=.707106781,r=0):(r=Math.sqrt(I),i=T/r,s=z/r),this.set(i,s,r,t),this}let M=Math.sqrt((p-m)*(p-m)+(f-_)*(f-_)+(u-h)*(u-h));return Math.abs(M)<.001&&(M=1),this.x=(p-m)/M,this.y=(f-_)/M,this.z=(u-h)/M,this.w=Math.acos((c+d+g-1)/2),this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this.z=Math.max(e.z,Math.min(t.z,this.z)),this.w=Math.max(e.w,Math.min(t.w,this.w)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this.z=Math.max(e,Math.min(t,this.z)),this.w=Math.max(e,Math.min(t,this.w)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this.w=e.w+(t.w-e.w)*i,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}},Zc=class extends mi{constructor(e=1,t=1,i={}){super(),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=1,this.scissor=new Ut(0,0,e,t),this.scissorTest=!1,this.viewport=new Ut(0,0,e,t);let s={width:e,height:t,depth:1};i.encoding!==void 0&&(oo("THREE.WebGLRenderTarget: option.encoding has been replaced by option.colorSpace."),i.colorSpace=i.encoding===Ts?kt:wn),i=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:Hn,depthBuffer:!0,stencilBuffer:!1,depthTexture:null,samples:0},i),this.texture=new Vn(s,i.mapping,i.wrapS,i.wrapT,i.magFilter,i.minFilter,i.format,i.type,i.anisotropy,i.colorSpace),this.texture.isRenderTargetTexture=!0,this.texture.flipY=!1,this.texture.generateMipmaps=i.generateMipmaps,this.texture.internalFormat=i.internalFormat,this.depthBuffer=i.depthBuffer,this.stencilBuffer=i.stencilBuffer,this.depthTexture=i.depthTexture,this.samples=i.samples}setSize(e,t,i=1){(this.width!==e||this.height!==t||this.depth!==i)&&(this.width=e,this.height=t,this.depth=i,this.texture.image.width=e,this.texture.image.height=t,this.texture.image.depth=i,this.dispose()),this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.texture=e.texture.clone(),this.texture.isRenderTargetTexture=!0;let t=Object.assign({},e.texture.image);return this.texture.source=new ka(t),this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,e.depthTexture!==null&&(this.depthTexture=e.depthTexture.clone()),this.samples=e.samples,this}dispose(){this.dispatchEvent({type:"dispose"})}},sn=class extends Zc{constructor(e=1,t=1,i={}){super(e,t,i),this.isWebGLRenderTarget=!0}},Ba=class extends Vn{constructor(e=null,t=1,i=1,s=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=bn,this.minFilter=bn,this.wrapR=ti,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var Jc=class extends Vn{constructor(e=null,t=1,i=1,s=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=bn,this.minFilter=bn,this.wrapR=ti,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var An=class{constructor(e=0,t=0,i=0,s=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=i,this._w=s}static slerpFlat(e,t,i,s,r,o,a){let l=i[s+0],c=i[s+1],h=i[s+2],f=i[s+3],u=r[o+0],d=r[o+1],m=r[o+2],_=r[o+3];if(a===0){e[t+0]=l,e[t+1]=c,e[t+2]=h,e[t+3]=f;return}if(a===1){e[t+0]=u,e[t+1]=d,e[t+2]=m,e[t+3]=_;return}if(f!==_||l!==u||c!==d||h!==m){let p=1-a,g=l*u+c*d+h*m+f*_,M=g>=0?1:-1,y=1-g*g;if(y>Number.EPSILON){let I=Math.sqrt(y),A=Math.atan2(I,g*M);p=Math.sin(p*A)/I,a=Math.sin(a*A)/I}let b=a*M;if(l=l*p+u*b,c=c*p+d*b,h=h*p+m*b,f=f*p+_*b,p===1-a){let I=1/Math.sqrt(l*l+c*c+h*h+f*f);l*=I,c*=I,h*=I,f*=I}}e[t]=l,e[t+1]=c,e[t+2]=h,e[t+3]=f}static multiplyQuaternionsFlat(e,t,i,s,r,o){let a=i[s],l=i[s+1],c=i[s+2],h=i[s+3],f=r[o],u=r[o+1],d=r[o+2],m=r[o+3];return e[t]=a*m+h*f+l*d-c*u,e[t+1]=l*m+h*u+c*f-a*d,e[t+2]=c*m+h*d+a*u-l*f,e[t+3]=h*m-a*f-l*u-c*d,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,i,s){return this._x=e,this._y=t,this._z=i,this._w=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){let i=e._x,s=e._y,r=e._z,o=e._order,a=Math.cos,l=Math.sin,c=a(i/2),h=a(s/2),f=a(r/2),u=l(i/2),d=l(s/2),m=l(r/2);switch(o){case"XYZ":this._x=u*h*f+c*d*m,this._y=c*d*f-u*h*m,this._z=c*h*m+u*d*f,this._w=c*h*f-u*d*m;break;case"YXZ":this._x=u*h*f+c*d*m,this._y=c*d*f-u*h*m,this._z=c*h*m-u*d*f,this._w=c*h*f+u*d*m;break;case"ZXY":this._x=u*h*f-c*d*m,this._y=c*d*f+u*h*m,this._z=c*h*m+u*d*f,this._w=c*h*f-u*d*m;break;case"ZYX":this._x=u*h*f-c*d*m,this._y=c*d*f+u*h*m,this._z=c*h*m-u*d*f,this._w=c*h*f+u*d*m;break;case"YZX":this._x=u*h*f+c*d*m,this._y=c*d*f+u*h*m,this._z=c*h*m-u*d*f,this._w=c*h*f-u*d*m;break;case"XZY":this._x=u*h*f-c*d*m,this._y=c*d*f-u*h*m,this._z=c*h*m+u*d*f,this._w=c*h*f+u*d*m;break;default:console.warn("THREE.Quaternion: .setFromEuler() encountered an unknown order: "+o)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){let i=t/2,s=Math.sin(i);return this._x=e.x*s,this._y=e.y*s,this._z=e.z*s,this._w=Math.cos(i),this._onChangeCallback(),this}setFromRotationMatrix(e){let t=e.elements,i=t[0],s=t[4],r=t[8],o=t[1],a=t[5],l=t[9],c=t[2],h=t[6],f=t[10],u=i+a+f;if(u>0){let d=.5/Math.sqrt(u+1);this._w=.25/d,this._x=(h-l)*d,this._y=(r-c)*d,this._z=(o-s)*d}else if(i>a&&i>f){let d=2*Math.sqrt(1+i-a-f);this._w=(h-l)/d,this._x=.25*d,this._y=(s+o)/d,this._z=(r+c)/d}else if(a>f){let d=2*Math.sqrt(1+a-i-f);this._w=(r-c)/d,this._x=(s+o)/d,this._y=.25*d,this._z=(l+h)/d}else{let d=2*Math.sqrt(1+f-i-a);this._w=(o-s)/d,this._x=(r+c)/d,this._y=(l+h)/d,this._z=.25*d}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let i=e.dot(t)+1;return i<Number.EPSILON?(i=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=i):(this._x=0,this._y=-e.z,this._z=e.y,this._w=i)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=i),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs(Wt(this.dot(e),-1,1)))}rotateTowards(e,t){let i=this.angleTo(e);if(i===0)return this;let s=Math.min(1,t/i);return this.slerp(e,s),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x=this._x*e,this._y=this._y*e,this._z=this._z*e,this._w=this._w*e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){let i=e._x,s=e._y,r=e._z,o=e._w,a=t._x,l=t._y,c=t._z,h=t._w;return this._x=i*h+o*a+s*c-r*l,this._y=s*h+o*l+r*a-i*c,this._z=r*h+o*c+i*l-s*a,this._w=o*h-i*a-s*l-r*c,this._onChangeCallback(),this}slerp(e,t){if(t===0)return this;if(t===1)return this.copy(e);let i=this._x,s=this._y,r=this._z,o=this._w,a=o*e._w+i*e._x+s*e._y+r*e._z;if(a<0?(this._w=-e._w,this._x=-e._x,this._y=-e._y,this._z=-e._z,a=-a):this.copy(e),a>=1)return this._w=o,this._x=i,this._y=s,this._z=r,this;let l=1-a*a;if(l<=Number.EPSILON){let d=1-t;return this._w=d*o+t*this._w,this._x=d*i+t*this._x,this._y=d*s+t*this._y,this._z=d*r+t*this._z,this.normalize(),this}let c=Math.sqrt(l),h=Math.atan2(c,a),f=Math.sin((1-t)*h)/c,u=Math.sin(t*h)/c;return this._w=o*f+this._w*u,this._x=i*f+this._x*u,this._y=s*f+this._y*u,this._z=r*f+this._z*u,this._onChangeCallback(),this}slerpQuaternions(e,t,i){return this.copy(e).slerp(t,i)}random(){let e=Math.random(),t=Math.sqrt(1-e),i=Math.sqrt(e),s=2*Math.PI*Math.random(),r=2*Math.PI*Math.random();return this.set(t*Math.cos(s),i*Math.sin(r),i*Math.cos(r),t*Math.sin(s))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},x=class n{constructor(e=0,t=0,i=0){n.prototype.isVector3=!0,this.x=e,this.y=t,this.z=i}set(e,t,i){return i===void 0&&(i=this.z),this.x=e,this.y=t,this.z=i,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(wf.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(wf.setFromAxisAngle(e,t))}applyMatrix3(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[3]*i+r[6]*s,this.y=r[1]*t+r[4]*i+r[7]*s,this.z=r[2]*t+r[5]*i+r[8]*s,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=e.elements,o=1/(r[3]*t+r[7]*i+r[11]*s+r[15]);return this.x=(r[0]*t+r[4]*i+r[8]*s+r[12])*o,this.y=(r[1]*t+r[5]*i+r[9]*s+r[13])*o,this.z=(r[2]*t+r[6]*i+r[10]*s+r[14])*o,this}applyQuaternion(e){let t=this.x,i=this.y,s=this.z,r=e.x,o=e.y,a=e.z,l=e.w,c=2*(o*s-a*i),h=2*(a*t-r*s),f=2*(r*i-o*t);return this.x=t+l*c+o*f-a*h,this.y=i+l*h+a*c-r*f,this.z=s+l*f+r*h-o*c,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[4]*i+r[8]*s,this.y=r[1]*t+r[5]*i+r[9]*s,this.z=r[2]*t+r[6]*i+r[10]*s,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this.z=Math.max(e.z,Math.min(t.z,this.z)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this.z=Math.max(e,Math.min(t,this.z)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){let i=e.x,s=e.y,r=e.z,o=t.x,a=t.y,l=t.z;return this.x=s*l-r*a,this.y=r*o-i*l,this.z=i*a-s*o,this}projectOnVector(e){let t=e.lengthSq();if(t===0)return this.set(0,0,0);let i=e.dot(this)/t;return this.copy(e).multiplyScalar(i)}projectOnPlane(e){return pc.copy(this).projectOnVector(e),this.sub(pc)}reflect(e){return this.sub(pc.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(Wt(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y,s=this.z-e.z;return t*t+i*i+s*s}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,i){let s=Math.sin(t)*e;return this.x=s*Math.sin(i),this.y=Math.cos(t)*e,this.z=s*Math.cos(i),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,i){return this.x=e*Math.sin(t),this.y=i,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){let t=this.setFromMatrixColumn(e,0).length(),i=this.setFromMatrixColumn(e,1).length(),s=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=i,this.z=s,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let e=(Math.random()-.5)*2,t=Math.random()*Math.PI*2,i=Math.sqrt(1-e**2);return this.x=i*Math.cos(t),this.y=i*Math.sin(t),this.z=e,this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}},pc=new x,wf=new An,Li=class{constructor(e=new x(1/0,1/0,1/0),t=new x(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t+=3)this.expandByPoint(jn.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,i=e.count;t<i;t++)this.expandByPoint(jn.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){let i=jn.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(i),this.max.copy(e).add(i),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);let i=e.geometry;if(i!==void 0){let r=i.getAttribute("position");if(t===!0&&r!==void 0&&e.isInstancedMesh!==!0)for(let o=0,a=r.count;o<a;o++)e.isMesh===!0?e.getVertexPosition(o,jn):jn.fromBufferAttribute(r,o),jn.applyMatrix4(e.matrixWorld),this.expandByPoint(jn);else e.boundingBox!==void 0?(e.boundingBox===null&&e.computeBoundingBox(),ea.copy(e.boundingBox)):(i.boundingBox===null&&i.computeBoundingBox(),ea.copy(i.boundingBox)),ea.applyMatrix4(e.matrixWorld),this.union(ea)}let s=e.children;for(let r=0,o=s.length;r<o;r++)this.expandByObject(s[r],t);return this}containsPoint(e){return!(e.x<this.min.x||e.x>this.max.x||e.y<this.min.y||e.y>this.max.y||e.z<this.min.z||e.z>this.max.z)}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return!(e.max.x<this.min.x||e.min.x>this.max.x||e.max.y<this.min.y||e.min.y>this.max.y||e.max.z<this.min.z||e.min.z>this.max.z)}intersectsSphere(e){return this.clampPoint(e.center,jn),jn.distanceToSquared(e.center)<=e.radius*e.radius}intersectsPlane(e){let t,i;return e.normal.x>0?(t=e.normal.x*this.min.x,i=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,i=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,i+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,i+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,i+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,i+=e.normal.z*this.min.z),t<=-e.constant&&i>=-e.constant}intersectsTriangle(e){if(this.isEmpty())return!1;this.getCenter(Kr),ta.subVectors(this.max,Kr),qs.subVectors(e.a,Kr),Ys.subVectors(e.b,Kr),Zs.subVectors(e.c,Kr),Gi.subVectors(Ys,qs),Wi.subVectors(Zs,Ys),ms.subVectors(qs,Zs);let t=[0,-Gi.z,Gi.y,0,-Wi.z,Wi.y,0,-ms.z,ms.y,Gi.z,0,-Gi.x,Wi.z,0,-Wi.x,ms.z,0,-ms.x,-Gi.y,Gi.x,0,-Wi.y,Wi.x,0,-ms.y,ms.x,0];return!mc(t,qs,Ys,Zs,ta)||(t=[1,0,0,0,1,0,0,0,1],!mc(t,qs,Ys,Zs,ta))?!1:(na.crossVectors(Gi,Wi),t=[na.x,na.y,na.z],mc(t,qs,Ys,Zs,ta))}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,jn).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize(jn).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()?this:(Si[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),Si[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),Si[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),Si[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),Si[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),Si[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),Si[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),Si[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(Si),this)}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}},Si=[new x,new x,new x,new x,new x,new x,new x,new x],jn=new x,ea=new Li,qs=new x,Ys=new x,Zs=new x,Gi=new x,Wi=new x,ms=new x,Kr=new x,ta=new x,na=new x,gs=new x;function mc(n,e,t,i,s){for(let r=0,o=n.length-3;r<=o;r+=3){gs.fromArray(n,r);let a=s.x*Math.abs(gs.x)+s.y*Math.abs(gs.y)+s.z*Math.abs(gs.z),l=e.dot(gs),c=t.dot(gs),h=i.dot(gs);if(Math.max(-Math.max(l,c,h),Math.min(l,c,h))>a)return!1}return!0}var Em=new Li,$r=new x,gc=new x,_r=class{constructor(e=new x,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){let i=this.center;t!==void 0?i.copy(t):Em.setFromPoints(e).getCenter(i);let s=0;for(let r=0,o=e.length;r<o;r++)s=Math.max(s,i.distanceToSquared(e[r]));return this.radius=Math.sqrt(s),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){let t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){let i=this.center.distanceToSquared(e);return t.copy(e),i>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius=this.radius*e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;$r.subVectors(e,this.center);let t=$r.lengthSq();if(t>this.radius*this.radius){let i=Math.sqrt(t),s=(i-this.radius)*.5;this.center.addScaledVector($r,s/i),this.radius+=s}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(gc.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint($r.copy(e.center).add(gc)),this.expandByPoint($r.copy(e.center).sub(gc))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}},Ti=new x,yc=new x,ia=new x,Xi=new x,_c=new x,sa=new x,vc=new x,ws=class{constructor(e=new x,t=new x(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,Ti)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);let i=t.dot(this.direction);return i<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,i)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){let t=Ti.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):(Ti.copy(this.origin).addScaledVector(this.direction,t),Ti.distanceToSquared(e))}distanceSqToSegment(e,t,i,s){yc.copy(e).add(t).multiplyScalar(.5),ia.copy(t).sub(e).normalize(),Xi.copy(this.origin).sub(yc);let r=e.distanceTo(t)*.5,o=-this.direction.dot(ia),a=Xi.dot(this.direction),l=-Xi.dot(ia),c=Xi.lengthSq(),h=Math.abs(1-o*o),f,u,d,m;if(h>0)if(f=o*l-a,u=o*a-l,m=r*h,f>=0)if(u>=-m)if(u<=m){let _=1/h;f*=_,u*=_,d=f*(f+o*u+2*a)+u*(o*f+u+2*l)+c}else u=r,f=Math.max(0,-(o*u+a)),d=-f*f+u*(u+2*l)+c;else u=-r,f=Math.max(0,-(o*u+a)),d=-f*f+u*(u+2*l)+c;else u<=-m?(f=Math.max(0,-(-o*r+a)),u=f>0?-r:Math.min(Math.max(-r,-l),r),d=-f*f+u*(u+2*l)+c):u<=m?(f=0,u=Math.min(Math.max(-r,-l),r),d=u*(u+2*l)+c):(f=Math.max(0,-(o*r+a)),u=f>0?r:Math.min(Math.max(-r,-l),r),d=-f*f+u*(u+2*l)+c);else u=o>0?-r:r,f=Math.max(0,-(o*u+a)),d=-f*f+u*(u+2*l)+c;return i&&i.copy(this.origin).addScaledVector(this.direction,f),s&&s.copy(yc).addScaledVector(ia,u),d}intersectSphere(e,t){Ti.subVectors(e.center,this.origin);let i=Ti.dot(this.direction),s=Ti.dot(Ti)-i*i,r=e.radius*e.radius;if(s>r)return null;let o=Math.sqrt(r-s),a=i-o,l=i+o;return l<0?null:a<0?this.at(l,t):this.at(a,t)}intersectsSphere(e){return this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){let t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;let i=-(this.origin.dot(e.normal)+e.constant)/t;return i>=0?i:null}intersectPlane(e,t){let i=this.distanceToPlane(e);return i===null?null:this.at(i,t)}intersectsPlane(e){let t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let i,s,r,o,a,l,c=1/this.direction.x,h=1/this.direction.y,f=1/this.direction.z,u=this.origin;return c>=0?(i=(e.min.x-u.x)*c,s=(e.max.x-u.x)*c):(i=(e.max.x-u.x)*c,s=(e.min.x-u.x)*c),h>=0?(r=(e.min.y-u.y)*h,o=(e.max.y-u.y)*h):(r=(e.max.y-u.y)*h,o=(e.min.y-u.y)*h),i>o||r>s||((r>i||isNaN(i))&&(i=r),(o<s||isNaN(s))&&(s=o),f>=0?(a=(e.min.z-u.z)*f,l=(e.max.z-u.z)*f):(a=(e.max.z-u.z)*f,l=(e.min.z-u.z)*f),i>l||a>s)||((a>i||i!==i)&&(i=a),(l<s||s!==s)&&(s=l),s<0)?null:this.at(i>=0?i:s,t)}intersectsBox(e){return this.intersectBox(e,Ti)!==null}intersectTriangle(e,t,i,s,r){_c.subVectors(t,e),sa.subVectors(i,e),vc.crossVectors(_c,sa);let o=this.direction.dot(vc),a;if(o>0){if(s)return null;a=1}else if(o<0)a=-1,o=-o;else return null;Xi.subVectors(this.origin,e);let l=a*this.direction.dot(sa.crossVectors(Xi,sa));if(l<0)return null;let c=a*this.direction.dot(_c.cross(Xi));if(c<0||l+c>o)return null;let h=-a*Xi.dot(vc);return h<0?null:this.at(h/o,r)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},bt=class n{constructor(e,t,i,s,r,o,a,l,c,h,f,u,d,m,_,p){n.prototype.isMatrix4=!0,this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,a,l,c,h,f,u,d,m,_,p)}set(e,t,i,s,r,o,a,l,c,h,f,u,d,m,_,p){let g=this.elements;return g[0]=e,g[4]=t,g[8]=i,g[12]=s,g[1]=r,g[5]=o,g[9]=a,g[13]=l,g[2]=c,g[6]=h,g[10]=f,g[14]=u,g[3]=d,g[7]=m,g[11]=_,g[15]=p,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new n().fromArray(this.elements)}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],t[9]=i[9],t[10]=i[10],t[11]=i[11],t[12]=i[12],t[13]=i[13],t[14]=i[14],t[15]=i[15],this}copyPosition(e){let t=this.elements,i=e.elements;return t[12]=i[12],t[13]=i[13],t[14]=i[14],this}setFromMatrix3(e){let t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,i){return e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),i.setFromMatrixColumn(this,2),this}makeBasis(e,t,i){return this.set(e.x,t.x,i.x,0,e.y,t.y,i.y,0,e.z,t.z,i.z,0,0,0,0,1),this}extractRotation(e){let t=this.elements,i=e.elements,s=1/Js.setFromMatrixColumn(e,0).length(),r=1/Js.setFromMatrixColumn(e,1).length(),o=1/Js.setFromMatrixColumn(e,2).length();return t[0]=i[0]*s,t[1]=i[1]*s,t[2]=i[2]*s,t[3]=0,t[4]=i[4]*r,t[5]=i[5]*r,t[6]=i[6]*r,t[7]=0,t[8]=i[8]*o,t[9]=i[9]*o,t[10]=i[10]*o,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){let t=this.elements,i=e.x,s=e.y,r=e.z,o=Math.cos(i),a=Math.sin(i),l=Math.cos(s),c=Math.sin(s),h=Math.cos(r),f=Math.sin(r);if(e.order==="XYZ"){let u=o*h,d=o*f,m=a*h,_=a*f;t[0]=l*h,t[4]=-l*f,t[8]=c,t[1]=d+m*c,t[5]=u-_*c,t[9]=-a*l,t[2]=_-u*c,t[6]=m+d*c,t[10]=o*l}else if(e.order==="YXZ"){let u=l*h,d=l*f,m=c*h,_=c*f;t[0]=u+_*a,t[4]=m*a-d,t[8]=o*c,t[1]=o*f,t[5]=o*h,t[9]=-a,t[2]=d*a-m,t[6]=_+u*a,t[10]=o*l}else if(e.order==="ZXY"){let u=l*h,d=l*f,m=c*h,_=c*f;t[0]=u-_*a,t[4]=-o*f,t[8]=m+d*a,t[1]=d+m*a,t[5]=o*h,t[9]=_-u*a,t[2]=-o*c,t[6]=a,t[10]=o*l}else if(e.order==="ZYX"){let u=o*h,d=o*f,m=a*h,_=a*f;t[0]=l*h,t[4]=m*c-d,t[8]=u*c+_,t[1]=l*f,t[5]=_*c+u,t[9]=d*c-m,t[2]=-c,t[6]=a*l,t[10]=o*l}else if(e.order==="YZX"){let u=o*l,d=o*c,m=a*l,_=a*c;t[0]=l*h,t[4]=_-u*f,t[8]=m*f+d,t[1]=f,t[5]=o*h,t[9]=-a*h,t[2]=-c*h,t[6]=d*f+m,t[10]=u-_*f}else if(e.order==="XZY"){let u=o*l,d=o*c,m=a*l,_=a*c;t[0]=l*h,t[4]=-f,t[8]=c*h,t[1]=u*f+_,t[5]=o*h,t[9]=d*f-m,t[2]=m*f-d,t[6]=a*h,t[10]=_*f+u}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(Sm,e,Tm)}lookAt(e,t,i){let s=this.elements;return Pn.subVectors(e,t),Pn.lengthSq()===0&&(Pn.z=1),Pn.normalize(),qi.crossVectors(i,Pn),qi.lengthSq()===0&&(Math.abs(i.z)===1?Pn.x+=1e-4:Pn.z+=1e-4,Pn.normalize(),qi.crossVectors(i,Pn)),qi.normalize(),ra.crossVectors(Pn,qi),s[0]=qi.x,s[4]=ra.x,s[8]=Pn.x,s[1]=qi.y,s[5]=ra.y,s[9]=Pn.y,s[2]=qi.z,s[6]=ra.z,s[10]=Pn.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],a=i[4],l=i[8],c=i[12],h=i[1],f=i[5],u=i[9],d=i[13],m=i[2],_=i[6],p=i[10],g=i[14],M=i[3],y=i[7],b=i[11],I=i[15],A=s[0],T=s[4],z=s[8],E=s[12],v=s[1],L=s[5],N=s[9],W=s[13],C=s[2],B=s[6],G=s[10],Y=s[14],Q=s[3],j=s[7],le=s[11],he=s[15];return r[0]=o*A+a*v+l*C+c*Q,r[4]=o*T+a*L+l*B+c*j,r[8]=o*z+a*N+l*G+c*le,r[12]=o*E+a*W+l*Y+c*he,r[1]=h*A+f*v+u*C+d*Q,r[5]=h*T+f*L+u*B+d*j,r[9]=h*z+f*N+u*G+d*le,r[13]=h*E+f*W+u*Y+d*he,r[2]=m*A+_*v+p*C+g*Q,r[6]=m*T+_*L+p*B+g*j,r[10]=m*z+_*N+p*G+g*le,r[14]=m*E+_*W+p*Y+g*he,r[3]=M*A+y*v+b*C+I*Q,r[7]=M*T+y*L+b*B+I*j,r[11]=M*z+y*N+b*G+I*le,r[15]=M*E+y*W+b*Y+I*he,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[4],s=e[8],r=e[12],o=e[1],a=e[5],l=e[9],c=e[13],h=e[2],f=e[6],u=e[10],d=e[14],m=e[3],_=e[7],p=e[11],g=e[15];return m*(+r*l*f-s*c*f-r*a*u+i*c*u+s*a*d-i*l*d)+_*(+t*l*d-t*c*u+r*o*u-s*o*d+s*c*h-r*l*h)+p*(+t*c*f-t*a*d-r*o*f+i*o*d+r*a*h-i*c*h)+g*(-s*a*h-t*l*f+t*a*u+s*o*f-i*o*u+i*l*h)}transpose(){let e=this.elements,t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,i){let s=this.elements;return e.isVector3?(s[12]=e.x,s[13]=e.y,s[14]=e.z):(s[12]=e,s[13]=t,s[14]=i),this}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8],f=e[9],u=e[10],d=e[11],m=e[12],_=e[13],p=e[14],g=e[15],M=f*p*c-_*u*c+_*l*d-a*p*d-f*l*g+a*u*g,y=m*u*c-h*p*c-m*l*d+o*p*d+h*l*g-o*u*g,b=h*_*c-m*f*c+m*a*d-o*_*d-h*a*g+o*f*g,I=m*f*l-h*_*l-m*a*u+o*_*u+h*a*p-o*f*p,A=t*M+i*y+s*b+r*I;if(A===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let T=1/A;return e[0]=M*T,e[1]=(_*u*r-f*p*r-_*s*d+i*p*d+f*s*g-i*u*g)*T,e[2]=(a*p*r-_*l*r+_*s*c-i*p*c-a*s*g+i*l*g)*T,e[3]=(f*l*r-a*u*r-f*s*c+i*u*c+a*s*d-i*l*d)*T,e[4]=y*T,e[5]=(h*p*r-m*u*r+m*s*d-t*p*d-h*s*g+t*u*g)*T,e[6]=(m*l*r-o*p*r-m*s*c+t*p*c+o*s*g-t*l*g)*T,e[7]=(o*u*r-h*l*r+h*s*c-t*u*c-o*s*d+t*l*d)*T,e[8]=b*T,e[9]=(m*f*r-h*_*r-m*i*d+t*_*d+h*i*g-t*f*g)*T,e[10]=(o*_*r-m*a*r+m*i*c-t*_*c-o*i*g+t*a*g)*T,e[11]=(h*a*r-o*f*r-h*i*c+t*f*c+o*i*d-t*a*d)*T,e[12]=I*T,e[13]=(h*_*s-m*f*s+m*i*u-t*_*u-h*i*p+t*f*p)*T,e[14]=(m*a*s-o*_*s-m*i*l+t*_*l+o*i*p-t*a*p)*T,e[15]=(o*f*s-h*a*s+h*i*l-t*f*l-o*i*u+t*a*u)*T,this}scale(e){let t=this.elements,i=e.x,s=e.y,r=e.z;return t[0]*=i,t[4]*=s,t[8]*=r,t[1]*=i,t[5]*=s,t[9]*=r,t[2]*=i,t[6]*=s,t[10]*=r,t[3]*=i,t[7]*=s,t[11]*=r,this}getMaxScaleOnAxis(){let e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],i=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],s=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,i,s))}makeTranslation(e,t,i){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,i,0,0,0,1),this}makeRotationX(e){let t=Math.cos(e),i=Math.sin(e);return this.set(1,0,0,0,0,t,-i,0,0,i,t,0,0,0,0,1),this}makeRotationY(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,0,i,0,0,1,0,0,-i,0,t,0,0,0,0,1),this}makeRotationZ(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,0,i,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){let i=Math.cos(t),s=Math.sin(t),r=1-i,o=e.x,a=e.y,l=e.z,c=r*o,h=r*a;return this.set(c*o+i,c*a-s*l,c*l+s*a,0,c*a+s*l,h*a+i,h*l-s*o,0,c*l-s*a,h*l+s*o,r*l*l+i,0,0,0,0,1),this}makeScale(e,t,i){return this.set(e,0,0,0,0,t,0,0,0,0,i,0,0,0,0,1),this}makeShear(e,t,i,s,r,o){return this.set(1,i,r,0,e,1,o,0,t,s,1,0,0,0,0,1),this}compose(e,t,i){let s=this.elements,r=t._x,o=t._y,a=t._z,l=t._w,c=r+r,h=o+o,f=a+a,u=r*c,d=r*h,m=r*f,_=o*h,p=o*f,g=a*f,M=l*c,y=l*h,b=l*f,I=i.x,A=i.y,T=i.z;return s[0]=(1-(_+g))*I,s[1]=(d+b)*I,s[2]=(m-y)*I,s[3]=0,s[4]=(d-b)*A,s[5]=(1-(u+g))*A,s[6]=(p+M)*A,s[7]=0,s[8]=(m+y)*T,s[9]=(p-M)*T,s[10]=(1-(u+_))*T,s[11]=0,s[12]=e.x,s[13]=e.y,s[14]=e.z,s[15]=1,this}decompose(e,t,i){let s=this.elements,r=Js.set(s[0],s[1],s[2]).length(),o=Js.set(s[4],s[5],s[6]).length(),a=Js.set(s[8],s[9],s[10]).length();this.determinant()<0&&(r=-r),e.x=s[12],e.y=s[13],e.z=s[14],Qn.copy(this);let c=1/r,h=1/o,f=1/a;return Qn.elements[0]*=c,Qn.elements[1]*=c,Qn.elements[2]*=c,Qn.elements[4]*=h,Qn.elements[5]*=h,Qn.elements[6]*=h,Qn.elements[8]*=f,Qn.elements[9]*=f,Qn.elements[10]*=f,t.setFromRotationMatrix(Qn),i.x=r,i.y=o,i.z=a,this}makePerspective(e,t,i,s,r,o,a=Pi){let l=this.elements,c=2*r/(t-e),h=2*r/(i-s),f=(t+e)/(t-e),u=(i+s)/(i-s),d,m;if(a===Pi)d=-(o+r)/(o-r),m=-2*o*r/(o-r);else if(a===Na)d=-o/(o-r),m=-o*r/(o-r);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+a);return l[0]=c,l[4]=0,l[8]=f,l[12]=0,l[1]=0,l[5]=h,l[9]=u,l[13]=0,l[2]=0,l[6]=0,l[10]=d,l[14]=m,l[3]=0,l[7]=0,l[11]=-1,l[15]=0,this}makeOrthographic(e,t,i,s,r,o,a=Pi){let l=this.elements,c=1/(t-e),h=1/(i-s),f=1/(o-r),u=(t+e)*c,d=(i+s)*h,m,_;if(a===Pi)m=(o+r)*f,_=-2*f;else if(a===Na)m=r*f,_=-1*f;else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+a);return l[0]=2*c,l[4]=0,l[8]=0,l[12]=-u,l[1]=0,l[5]=2*h,l[9]=0,l[13]=-d,l[2]=0,l[6]=0,l[10]=_,l[14]=-m,l[3]=0,l[7]=0,l[11]=0,l[15]=1,this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<16;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<16;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e[t+9]=i[9],e[t+10]=i[10],e[t+11]=i[11],e[t+12]=i[12],e[t+13]=i[13],e[t+14]=i[14],e[t+15]=i[15],e}},Js=new x,Qn=new bt,Sm=new x(0,0,0),Tm=new x(1,1,1),qi=new x,ra=new x,Pn=new x,Af=new bt,Rf=new An,Ha=class n{constructor(e=0,t=0,i=0,s=n.DEFAULT_ORDER){this.isEuler=!0,this._x=e,this._y=t,this._z=i,this._order=s}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,i,s=this._order){return this._x=e,this._y=t,this._z=i,this._order=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,i=!0){let s=e.elements,r=s[0],o=s[4],a=s[8],l=s[1],c=s[5],h=s[9],f=s[2],u=s[6],d=s[10];switch(t){case"XYZ":this._y=Math.asin(Wt(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(-h,d),this._z=Math.atan2(-o,r)):(this._x=Math.atan2(u,c),this._z=0);break;case"YXZ":this._x=Math.asin(-Wt(h,-1,1)),Math.abs(h)<.9999999?(this._y=Math.atan2(a,d),this._z=Math.atan2(l,c)):(this._y=Math.atan2(-f,r),this._z=0);break;case"ZXY":this._x=Math.asin(Wt(u,-1,1)),Math.abs(u)<.9999999?(this._y=Math.atan2(-f,d),this._z=Math.atan2(-o,c)):(this._y=0,this._z=Math.atan2(l,r));break;case"ZYX":this._y=Math.asin(-Wt(f,-1,1)),Math.abs(f)<.9999999?(this._x=Math.atan2(u,d),this._z=Math.atan2(l,r)):(this._x=0,this._z=Math.atan2(-o,c));break;case"YZX":this._z=Math.asin(Wt(l,-1,1)),Math.abs(l)<.9999999?(this._x=Math.atan2(-h,c),this._y=Math.atan2(-f,r)):(this._x=0,this._y=Math.atan2(a,d));break;case"XZY":this._z=Math.asin(-Wt(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(u,c),this._y=Math.atan2(a,r)):(this._x=Math.atan2(-h,d),this._y=0);break;default:console.warn("THREE.Euler: .setFromRotationMatrix() encountered an unknown order: "+t)}return this._order=t,i===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,i){return Af.makeRotationFromQuaternion(e),this.setFromRotationMatrix(Af,t,i)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return Rf.setFromEuler(this),this.setFromQuaternion(Rf,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};Ha.DEFAULT_ORDER="XYZ";var po=class{constructor(){this.mask=1}set(e){this.mask=(1<<e|0)>>>0}enable(e){this.mask|=1<<e|0}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e|0}disable(e){this.mask&=~(1<<e|0)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return(this.mask&(1<<e|0))!==0}},wm=0,Cf=new x,Ks=new An,wi=new bt,oa=new x,jr=new x,Am=new x,Rm=new An,Pf=new x(1,0,0),If=new x(0,1,0),Lf=new x(0,0,1),Cm={type:"added"},Pm={type:"removed"},rn=class n extends mi{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:wm++}),this.uuid=fi(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=n.DEFAULT_UP.clone();let e=new x,t=new Ha,i=new An,s=new x(1,1,1);function r(){i.setFromEuler(t,!1)}function o(){t.setFromQuaternion(i,void 0,!1)}t._onChange(r),i._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:e},rotation:{configurable:!0,enumerable:!0,value:t},quaternion:{configurable:!0,enumerable:!0,value:i},scale:{configurable:!0,enumerable:!0,value:s},modelViewMatrix:{value:new bt},normalMatrix:{value:new ht}}),this.matrix=new bt,this.matrixWorld=new bt,this.matrixAutoUpdate=n.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=n.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new po,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.userData={}}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return Ks.setFromAxisAngle(e,t),this.quaternion.multiply(Ks),this}rotateOnWorldAxis(e,t){return Ks.setFromAxisAngle(e,t),this.quaternion.premultiply(Ks),this}rotateX(e){return this.rotateOnAxis(Pf,e)}rotateY(e){return this.rotateOnAxis(If,e)}rotateZ(e){return this.rotateOnAxis(Lf,e)}translateOnAxis(e,t){return Cf.copy(e).applyQuaternion(this.quaternion),this.position.add(Cf.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis(Pf,e)}translateY(e){return this.translateOnAxis(If,e)}translateZ(e){return this.translateOnAxis(Lf,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(wi.copy(this.matrixWorld).invert())}lookAt(e,t,i){e.isVector3?oa.copy(e):oa.set(e,t,i);let s=this.parent;this.updateWorldMatrix(!0,!1),jr.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?wi.lookAt(jr,oa,this.up):wi.lookAt(oa,jr,this.up),this.quaternion.setFromRotationMatrix(wi),s&&(wi.extractRotation(s.matrixWorld),Ks.setFromRotationMatrix(wi),this.quaternion.premultiply(Ks.invert()))}add(e){if(arguments.length>1){for(let t=0;t<arguments.length;t++)this.add(arguments[t]);return this}return e===this?(console.error("THREE.Object3D.add: object can't be added as a child of itself.",e),this):(e&&e.isObject3D?(e.parent!==null&&e.parent.remove(e),e.parent=this,this.children.push(e),e.dispatchEvent(Cm)):console.error("THREE.Object3D.add: object not an instance of THREE.Object3D.",e),this)}remove(e){if(arguments.length>1){for(let i=0;i<arguments.length;i++)this.remove(arguments[i]);return this}let t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(Pm)),this}removeFromParent(){let e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),wi.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),wi.multiply(e.parent.matrixWorld)),e.applyMatrix4(wi),this.add(e),e.updateWorldMatrix(!1,!0),this}getObjectById(e){return this.getObjectByProperty("id",e)}getObjectByName(e){return this.getObjectByProperty("name",e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let i=0,s=this.children.length;i<s;i++){let o=this.children[i].getObjectByProperty(e,t);if(o!==void 0)return o}}getObjectsByProperty(e,t,i=[]){this[e]===t&&i.push(this);let s=this.children;for(let r=0,o=s.length;r<o;r++)s[r].getObjectsByProperty(e,t,i);return i}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(jr,e,Am),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(jr,Rm,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);let t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}traverse(e){e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverseVisible(e)}traverseAncestors(e){let t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale),this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix),this.matrixWorldNeedsUpdate=!1,e=!0);let t=this.children;for(let i=0,s=t.length;i<s;i++){let r=t[i];(r.matrixWorldAutoUpdate===!0||e===!0)&&r.updateMatrixWorld(e)}}updateWorldMatrix(e,t){let i=this.parent;if(e===!0&&i!==null&&i.matrixWorldAutoUpdate===!0&&i.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix),t===!0){let s=this.children;for(let r=0,o=s.length;r<o;r++){let a=s[r];a.matrixWorldAutoUpdate===!0&&a.updateWorldMatrix(!1,!0)}}}toJSON(e){let t=e===void 0||typeof e=="string",i={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},i.metadata={version:4.6,type:"Object",generator:"Object3D.toJSON"});let s={};s.uuid=this.uuid,s.type=this.type,this.name!==""&&(s.name=this.name),this.castShadow===!0&&(s.castShadow=!0),this.receiveShadow===!0&&(s.receiveShadow=!0),this.visible===!1&&(s.visible=!1),this.frustumCulled===!1&&(s.frustumCulled=!1),this.renderOrder!==0&&(s.renderOrder=this.renderOrder),Object.keys(this.userData).length>0&&(s.userData=this.userData),s.layers=this.layers.mask,s.matrix=this.matrix.toArray(),s.up=this.up.toArray(),this.matrixAutoUpdate===!1&&(s.matrixAutoUpdate=!1),this.isInstancedMesh&&(s.type="InstancedMesh",s.count=this.count,s.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(s.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(s.type="BatchedMesh",s.perObjectFrustumCulled=this.perObjectFrustumCulled,s.sortObjects=this.sortObjects,s.drawRanges=this._drawRanges,s.reservedRanges=this._reservedRanges,s.visibility=this._visibility,s.active=this._active,s.bounds=this._bounds.map(a=>({boxInitialized:a.boxInitialized,boxMin:a.box.min.toArray(),boxMax:a.box.max.toArray(),sphereInitialized:a.sphereInitialized,sphereRadius:a.sphere.radius,sphereCenter:a.sphere.center.toArray()})),s.maxGeometryCount=this._maxGeometryCount,s.maxVertexCount=this._maxVertexCount,s.maxIndexCount=this._maxIndexCount,s.geometryInitialized=this._geometryInitialized,s.geometryCount=this._geometryCount,s.matricesTexture=this._matricesTexture.toJSON(e),this.boundingSphere!==null&&(s.boundingSphere={center:s.boundingSphere.center.toArray(),radius:s.boundingSphere.radius}),this.boundingBox!==null&&(s.boundingBox={min:s.boundingBox.min.toArray(),max:s.boundingBox.max.toArray()}));function r(a,l){return a[l.uuid]===void 0&&(a[l.uuid]=l.toJSON(e)),l.uuid}if(this.isScene)this.background&&(this.background.isColor?s.background=this.background.toJSON():this.background.isTexture&&(s.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(s.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){s.geometry=r(e.geometries,this.geometry);let a=this.geometry.parameters;if(a!==void 0&&a.shapes!==void 0){let l=a.shapes;if(Array.isArray(l))for(let c=0,h=l.length;c<h;c++){let f=l[c];r(e.shapes,f)}else r(e.shapes,l)}}if(this.isSkinnedMesh&&(s.bindMode=this.bindMode,s.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(r(e.skeletons,this.skeleton),s.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){let a=[];for(let l=0,c=this.material.length;l<c;l++)a.push(r(e.materials,this.material[l]));s.material=a}else s.material=r(e.materials,this.material);if(this.children.length>0){s.children=[];for(let a=0;a<this.children.length;a++)s.children.push(this.children[a].toJSON(e).object)}if(this.animations.length>0){s.animations=[];for(let a=0;a<this.animations.length;a++){let l=this.animations[a];s.animations.push(r(e.animations,l))}}if(t){let a=o(e.geometries),l=o(e.materials),c=o(e.textures),h=o(e.images),f=o(e.shapes),u=o(e.skeletons),d=o(e.animations),m=o(e.nodes);a.length>0&&(i.geometries=a),l.length>0&&(i.materials=l),c.length>0&&(i.textures=c),h.length>0&&(i.images=h),f.length>0&&(i.shapes=f),u.length>0&&(i.skeletons=u),d.length>0&&(i.animations=d),m.length>0&&(i.nodes=m)}return i.object=s,i;function o(a){let l=[];for(let c in a){let h=a[c];delete h.metadata,l.push(h)}return l}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let i=0;i<e.children.length;i++){let s=e.children[i];this.add(s.clone())}return this}};rn.DEFAULT_UP=new x(0,1,0);rn.DEFAULT_MATRIX_AUTO_UPDATE=!0;rn.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;var ei=new x,Ai=new x,xc=new x,Ri=new x,$s=new x,js=new x,Df=new x,bc=new x,Mc=new x,Ec=new x,aa=!1,Ms=class n{constructor(e=new x,t=new x,i=new x){this.a=e,this.b=t,this.c=i}static getNormal(e,t,i,s){s.subVectors(i,t),ei.subVectors(e,t),s.cross(ei);let r=s.lengthSq();return r>0?s.multiplyScalar(1/Math.sqrt(r)):s.set(0,0,0)}static getBarycoord(e,t,i,s,r){ei.subVectors(s,t),Ai.subVectors(i,t),xc.subVectors(e,t);let o=ei.dot(ei),a=ei.dot(Ai),l=ei.dot(xc),c=Ai.dot(Ai),h=Ai.dot(xc),f=o*c-a*a;if(f===0)return r.set(0,0,0),null;let u=1/f,d=(c*l-a*h)*u,m=(o*h-a*l)*u;return r.set(1-d-m,m,d)}static containsPoint(e,t,i,s){return this.getBarycoord(e,t,i,s,Ri)===null?!1:Ri.x>=0&&Ri.y>=0&&Ri.x+Ri.y<=1}static getUV(e,t,i,s,r,o,a,l){return aa===!1&&(console.warn("THREE.Triangle.getUV() has been renamed to THREE.Triangle.getInterpolation()."),aa=!0),this.getInterpolation(e,t,i,s,r,o,a,l)}static getInterpolation(e,t,i,s,r,o,a,l){return this.getBarycoord(e,t,i,s,Ri)===null?(l.x=0,l.y=0,"z"in l&&(l.z=0),"w"in l&&(l.w=0),null):(l.setScalar(0),l.addScaledVector(r,Ri.x),l.addScaledVector(o,Ri.y),l.addScaledVector(a,Ri.z),l)}static isFrontFacing(e,t,i,s){return ei.subVectors(i,t),Ai.subVectors(e,t),ei.cross(Ai).dot(s)<0}set(e,t,i){return this.a.copy(e),this.b.copy(t),this.c.copy(i),this}setFromPointsAndIndices(e,t,i,s){return this.a.copy(e[t]),this.b.copy(e[i]),this.c.copy(e[s]),this}setFromAttributeAndIndices(e,t,i,s){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,i),this.c.fromBufferAttribute(e,s),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return ei.subVectors(this.c,this.b),Ai.subVectors(this.a,this.b),ei.cross(Ai).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(e){return n.getNormal(this.a,this.b,this.c,e)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(e,t){return n.getBarycoord(e,this.a,this.b,this.c,t)}getUV(e,t,i,s,r){return aa===!1&&(console.warn("THREE.Triangle.getUV() has been renamed to THREE.Triangle.getInterpolation()."),aa=!0),n.getInterpolation(e,this.a,this.b,this.c,t,i,s,r)}getInterpolation(e,t,i,s,r){return n.getInterpolation(e,this.a,this.b,this.c,t,i,s,r)}containsPoint(e){return n.containsPoint(e,this.a,this.b,this.c)}isFrontFacing(e){return n.isFrontFacing(this.a,this.b,this.c,e)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){let i=this.a,s=this.b,r=this.c,o,a;$s.subVectors(s,i),js.subVectors(r,i),bc.subVectors(e,i);let l=$s.dot(bc),c=js.dot(bc);if(l<=0&&c<=0)return t.copy(i);Mc.subVectors(e,s);let h=$s.dot(Mc),f=js.dot(Mc);if(h>=0&&f<=h)return t.copy(s);let u=l*f-h*c;if(u<=0&&l>=0&&h<=0)return o=l/(l-h),t.copy(i).addScaledVector($s,o);Ec.subVectors(e,r);let d=$s.dot(Ec),m=js.dot(Ec);if(m>=0&&d<=m)return t.copy(r);let _=d*c-l*m;if(_<=0&&c>=0&&m<=0)return a=c/(c-m),t.copy(i).addScaledVector(js,a);let p=h*m-d*f;if(p<=0&&f-h>=0&&d-m>=0)return Df.subVectors(r,s),a=(f-h)/(f-h+(d-m)),t.copy(s).addScaledVector(Df,a);let g=1/(p+_+u);return o=_*g,a=u*g,t.copy(i).addScaledVector($s,o).addScaledVector(js,a)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}},Ud={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},Yi={h:0,s:0,l:0},la={h:0,s:0,l:0};function Sc(n,e,t){return t<0&&(t+=1),t>1&&(t-=1),t<1/6?n+(e-n)*6*t:t<1/2?e:t<2/3?n+(e-n)*6*(2/3-t):n}var me=class{constructor(e,t,i){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,i)}set(e,t,i){if(t===void 0&&i===void 0){let s=e;s&&s.isColor?this.copy(s):typeof s=="number"?this.setHex(s):typeof s=="string"&&this.setStyle(s)}else this.setRGB(e,t,i);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=kt){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,yt.toWorkingColorSpace(this,t),this}setRGB(e,t,i,s=yt.workingColorSpace){return this.r=e,this.g=t,this.b=i,yt.toWorkingColorSpace(this,s),this}setHSL(e,t,i,s=yt.workingColorSpace){if(e=Fh(e,1),t=Wt(t,0,1),i=Wt(i,0,1),t===0)this.r=this.g=this.b=i;else{let r=i<=.5?i*(1+t):i+t-i*t,o=2*i-r;this.r=Sc(o,r,e+1/3),this.g=Sc(o,r,e),this.b=Sc(o,r,e-1/3)}return yt.toWorkingColorSpace(this,s),this}setStyle(e,t=kt){function i(r){r!==void 0&&parseFloat(r)<1&&console.warn("THREE.Color: Alpha component of "+e+" will be ignored.")}let s;if(s=/^(\w+)\(([^\)]*)\)/.exec(e)){let r,o=s[1],a=s[2];switch(o){case"rgb":case"rgba":if(r=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setRGB(Math.min(255,parseInt(r[1],10))/255,Math.min(255,parseInt(r[2],10))/255,Math.min(255,parseInt(r[3],10))/255,t);if(r=/^\s*(\d+)\%\s*,\s*(\d+)\%\s*,\s*(\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setRGB(Math.min(100,parseInt(r[1],10))/100,Math.min(100,parseInt(r[2],10))/100,Math.min(100,parseInt(r[3],10))/100,t);break;case"hsl":case"hsla":if(r=/^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\%\s*,\s*(\d*\.?\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setHSL(parseFloat(r[1])/360,parseFloat(r[2])/100,parseFloat(r[3])/100,t);break;default:console.warn("THREE.Color: Unknown color model "+e)}}else if(s=/^\#([A-Fa-f\d]+)$/.exec(e)){let r=s[1],o=r.length;if(o===3)return this.setRGB(parseInt(r.charAt(0),16)/15,parseInt(r.charAt(1),16)/15,parseInt(r.charAt(2),16)/15,t);if(o===6)return this.setHex(parseInt(r,16),t);console.warn("THREE.Color: Invalid hex color "+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=kt){let i=Ud[e.toLowerCase()];return i!==void 0?this.setHex(i,t):console.warn("THREE.Color: Unknown color "+e),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=dr(e.r),this.g=dr(e.g),this.b=dr(e.b),this}copyLinearToSRGB(e){return this.r=fc(e.r),this.g=fc(e.g),this.b=fc(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=kt){return yt.fromWorkingColorSpace(fn.copy(this),e),Math.round(Wt(fn.r*255,0,255))*65536+Math.round(Wt(fn.g*255,0,255))*256+Math.round(Wt(fn.b*255,0,255))}getHexString(e=kt){return("000000"+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=yt.workingColorSpace){yt.fromWorkingColorSpace(fn.copy(this),t);let i=fn.r,s=fn.g,r=fn.b,o=Math.max(i,s,r),a=Math.min(i,s,r),l,c,h=(a+o)/2;if(a===o)l=0,c=0;else{let f=o-a;switch(c=h<=.5?f/(o+a):f/(2-o-a),o){case i:l=(s-r)/f+(s<r?6:0);break;case s:l=(r-i)/f+2;break;case r:l=(i-s)/f+4;break}l/=6}return e.h=l,e.s=c,e.l=h,e}getRGB(e,t=yt.workingColorSpace){return yt.fromWorkingColorSpace(fn.copy(this),t),e.r=fn.r,e.g=fn.g,e.b=fn.b,e}getStyle(e=kt){yt.fromWorkingColorSpace(fn.copy(this),e);let t=fn.r,i=fn.g,s=fn.b;return e!==kt?`color(${e} ${t.toFixed(3)} ${i.toFixed(3)} ${s.toFixed(3)})`:`rgb(${Math.round(t*255)},${Math.round(i*255)},${Math.round(s*255)})`}offsetHSL(e,t,i){return this.getHSL(Yi),this.setHSL(Yi.h+e,Yi.s+t,Yi.l+i)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,i){return this.r=e.r+(t.r-e.r)*i,this.g=e.g+(t.g-e.g)*i,this.b=e.b+(t.b-e.b)*i,this}lerpHSL(e,t){this.getHSL(Yi),e.getHSL(la);let i=ro(Yi.h,la.h,t),s=ro(Yi.s,la.s,t),r=ro(Yi.l,la.l,t);return this.setHSL(i,s,r),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){let t=this.r,i=this.g,s=this.b,r=e.elements;return this.r=r[0]*t+r[3]*i+r[6]*s,this.g=r[1]*t+r[4]*i+r[7]*s,this.b=r[2]*t+r[5]*i+r[8]*s,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},fn=new me;me.NAMES=Ud;var Im=0,gi=class extends mi{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:Im++}),this.uuid=fi(),this.name="",this.type="Material",this.blending=$i,this.side=di,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=Bc,this.blendDst=Hc,this.blendEquation=xs,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new me(0,0,0),this.blendAlpha=0,this.depthFunc=Ca,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=xf,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=Ws,this.stencilZFail=Ws,this.stencilZPass=Ws,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBuild(){}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(let t in e){let i=e[t];if(i===void 0){console.warn(`THREE.Material: parameter '${t}' has value of undefined.`);continue}let s=this[t];if(s===void 0){console.warn(`THREE.Material: '${t}' is not a property of THREE.${this.type}.`);continue}s&&s.isColor?s.set(i):s&&s.isVector3&&i&&i.isVector3?s.copy(i):this[t]=i}}toJSON(e){let t=e===void 0||typeof e=="string";t&&(e={textures:{},images:{}});let i={metadata:{version:4.6,type:"Material",generator:"Material.toJSON"}};i.uuid=this.uuid,i.type=this.type,this.name!==""&&(i.name=this.name),this.color&&this.color.isColor&&(i.color=this.color.getHex()),this.roughness!==void 0&&(i.roughness=this.roughness),this.metalness!==void 0&&(i.metalness=this.metalness),this.sheen!==void 0&&(i.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(i.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(i.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(i.emissive=this.emissive.getHex()),this.emissiveIntensity&&this.emissiveIntensity!==1&&(i.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(i.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(i.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(i.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(i.shininess=this.shininess),this.clearcoat!==void 0&&(i.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(i.clearcoatRoughness=this.clearcoatRoughness),this.clearcoatMap&&this.clearcoatMap.isTexture&&(i.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(i.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(i.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,i.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.iridescence!==void 0&&(i.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(i.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessRange!==void 0&&(i.iridescenceThicknessRange=this.iridescenceThicknessRange),this.iridescenceMap&&this.iridescenceMap.isTexture&&(i.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(i.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(i.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(i.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(i.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(i.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(i.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(i.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(i.lightMap=this.lightMap.toJSON(e).uuid,i.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(i.aoMap=this.aoMap.toJSON(e).uuid,i.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(i.bumpMap=this.bumpMap.toJSON(e).uuid,i.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(i.normalMap=this.normalMap.toJSON(e).uuid,i.normalMapType=this.normalMapType,i.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(i.displacementMap=this.displacementMap.toJSON(e).uuid,i.displacementScale=this.displacementScale,i.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(i.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(i.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(i.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(i.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(i.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(i.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(i.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(i.combine=this.combine)),this.envMapIntensity!==void 0&&(i.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(i.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(i.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(i.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(i.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(i.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(i.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(i.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&this.attenuationDistance!==1/0&&(i.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(i.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(i.size=this.size),this.shadowSide!==null&&(i.shadowSide=this.shadowSide),this.sizeAttenuation!==void 0&&(i.sizeAttenuation=this.sizeAttenuation),this.blending!==$i&&(i.blending=this.blending),this.side!==di&&(i.side=this.side),this.vertexColors===!0&&(i.vertexColors=!0),this.opacity<1&&(i.opacity=this.opacity),this.transparent===!0&&(i.transparent=!0),this.blendSrc!==Bc&&(i.blendSrc=this.blendSrc),this.blendDst!==Hc&&(i.blendDst=this.blendDst),this.blendEquation!==xs&&(i.blendEquation=this.blendEquation),this.blendSrcAlpha!==null&&(i.blendSrcAlpha=this.blendSrcAlpha),this.blendDstAlpha!==null&&(i.blendDstAlpha=this.blendDstAlpha),this.blendEquationAlpha!==null&&(i.blendEquationAlpha=this.blendEquationAlpha),this.blendColor&&this.blendColor.isColor&&(i.blendColor=this.blendColor.getHex()),this.blendAlpha!==0&&(i.blendAlpha=this.blendAlpha),this.depthFunc!==Ca&&(i.depthFunc=this.depthFunc),this.depthTest===!1&&(i.depthTest=this.depthTest),this.depthWrite===!1&&(i.depthWrite=this.depthWrite),this.colorWrite===!1&&(i.colorWrite=this.colorWrite),this.stencilWriteMask!==255&&(i.stencilWriteMask=this.stencilWriteMask),this.stencilFunc!==xf&&(i.stencilFunc=this.stencilFunc),this.stencilRef!==0&&(i.stencilRef=this.stencilRef),this.stencilFuncMask!==255&&(i.stencilFuncMask=this.stencilFuncMask),this.stencilFail!==Ws&&(i.stencilFail=this.stencilFail),this.stencilZFail!==Ws&&(i.stencilZFail=this.stencilZFail),this.stencilZPass!==Ws&&(i.stencilZPass=this.stencilZPass),this.stencilWrite===!0&&(i.stencilWrite=this.stencilWrite),this.rotation!==void 0&&this.rotation!==0&&(i.rotation=this.rotation),this.polygonOffset===!0&&(i.polygonOffset=!0),this.polygonOffsetFactor!==0&&(i.polygonOffsetFactor=this.polygonOffsetFactor),this.polygonOffsetUnits!==0&&(i.polygonOffsetUnits=this.polygonOffsetUnits),this.linewidth!==void 0&&this.linewidth!==1&&(i.linewidth=this.linewidth),this.dashSize!==void 0&&(i.dashSize=this.dashSize),this.gapSize!==void 0&&(i.gapSize=this.gapSize),this.scale!==void 0&&(i.scale=this.scale),this.dithering===!0&&(i.dithering=!0),this.alphaTest>0&&(i.alphaTest=this.alphaTest),this.alphaHash===!0&&(i.alphaHash=!0),this.alphaToCoverage===!0&&(i.alphaToCoverage=!0),this.premultipliedAlpha===!0&&(i.premultipliedAlpha=!0),this.forceSinglePass===!0&&(i.forceSinglePass=!0),this.wireframe===!0&&(i.wireframe=!0),this.wireframeLinewidth>1&&(i.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!=="round"&&(i.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!=="round"&&(i.wireframeLinejoin=this.wireframeLinejoin),this.flatShading===!0&&(i.flatShading=!0),this.visible===!1&&(i.visible=!1),this.toneMapped===!1&&(i.toneMapped=!1),this.fog===!1&&(i.fog=!1),Object.keys(this.userData).length>0&&(i.userData=this.userData);function s(r){let o=[];for(let a in r){let l=r[a];delete l.metadata,o.push(l)}return o}if(t){let r=s(e.textures),o=s(e.images);r.length>0&&(i.textures=r),o.length>0&&(i.images=o)}return i}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;let t=e.clippingPlanes,i=null;if(t!==null){let s=t.length;i=new Array(s);for(let r=0;r!==s;++r)i[r]=t[r].clone()}return this.clippingPlanes=i,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(e){e===!0&&this.version++}},Xt=class extends gi{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new me(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.combine=bd,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}};var Gt=new x,ca=new $,pn=class{constructor(e,t,i=!1){if(Array.isArray(e))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,this.name="",this.array=e,this.itemSize=t,this.count=e!==void 0?e.length/t:0,this.normalized=i,this.usage=Xc,this._updateRange={offset:0,count:-1},this.updateRanges=[],this.gpuType=Ji,this.version=0}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}get updateRange(){return console.warn("THREE.BufferAttribute: updateRange() is deprecated and will be removed in r169. Use addUpdateRange() instead."),this._updateRange}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this}copyAt(e,t,i){e*=this.itemSize,i*=t.itemSize;for(let s=0,r=this.itemSize;s<r;s++)this.array[e+s]=t.array[i+s];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,i=this.count;t<i;t++)ca.fromBufferAttribute(this,t),ca.applyMatrix3(e),this.setXY(t,ca.x,ca.y);else if(this.itemSize===3)for(let t=0,i=this.count;t<i;t++)Gt.fromBufferAttribute(this,t),Gt.applyMatrix3(e),this.setXYZ(t,Gt.x,Gt.y,Gt.z);return this}applyMatrix4(e){for(let t=0,i=this.count;t<i;t++)Gt.fromBufferAttribute(this,t),Gt.applyMatrix4(e),this.setXYZ(t,Gt.x,Gt.y,Gt.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)Gt.fromBufferAttribute(this,t),Gt.applyNormalMatrix(e),this.setXYZ(t,Gt.x,Gt.y,Gt.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)Gt.fromBufferAttribute(this,t),Gt.transformDirection(e),this.setXYZ(t,Gt.x,Gt.y,Gt.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let i=this.array[e*this.itemSize+t];return this.normalized&&(i=hi(i,this.array)),i}setComponent(e,t,i){return this.normalized&&(i=xt(i,this.array)),this.array[e*this.itemSize+t]=i,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=hi(t,this.array)),t}setX(e,t){return this.normalized&&(t=xt(t,this.array)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=hi(t,this.array)),t}setY(e,t){return this.normalized&&(t=xt(t,this.array)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=hi(t,this.array)),t}setZ(e,t){return this.normalized&&(t=xt(t,this.array)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=hi(t,this.array)),t}setW(e,t){return this.normalized&&(t=xt(t,this.array)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,i){return e*=this.itemSize,this.normalized&&(t=xt(t,this.array),i=xt(i,this.array)),this.array[e+0]=t,this.array[e+1]=i,this}setXYZ(e,t,i,s){return e*=this.itemSize,this.normalized&&(t=xt(t,this.array),i=xt(i,this.array),s=xt(s,this.array)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this}setXYZW(e,t,i,s,r){return e*=this.itemSize,this.normalized&&(t=xt(t,this.array),i=xt(i,this.array),s=xt(s,this.array),r=xt(r,this.array)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this.array[e+3]=r,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return this.name!==""&&(e.name=this.name),this.usage!==Xc&&(e.usage=this.usage),e}};var Va=class extends pn{constructor(e,t,i){super(new Uint16Array(e),t,i)}};var Ga=class extends pn{constructor(e,t,i){super(new Uint32Array(e),t,i)}};var je=class extends pn{constructor(e,t,i){super(new Float32Array(e),t,i)}};var Lm=0,Bn=new bt,Tc=new rn,Qs=new x,In=new Li,Qr=new Li,en=new x,Pt=class n extends mi{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:Lm++}),this.uuid=fi(),this.name="",this.type="BufferGeometry",this.index=null,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={}}getIndex(){return this.index}setIndex(e){return Array.isArray(e)?this.index=new(Dd(e)?Ga:Va)(e,1):this.index=e,this}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,i=0){this.groups.push({start:e,count:t,materialIndex:i})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){let t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);let i=this.attributes.normal;if(i!==void 0){let r=new ht().getNormalMatrix(e);i.applyNormalMatrix(r),i.needsUpdate=!0}let s=this.attributes.tangent;return s!==void 0&&(s.transformDirection(e),s.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}applyQuaternion(e){return Bn.makeRotationFromQuaternion(e),this.applyMatrix4(Bn),this}rotateX(e){return Bn.makeRotationX(e),this.applyMatrix4(Bn),this}rotateY(e){return Bn.makeRotationY(e),this.applyMatrix4(Bn),this}rotateZ(e){return Bn.makeRotationZ(e),this.applyMatrix4(Bn),this}translate(e,t,i){return Bn.makeTranslation(e,t,i),this.applyMatrix4(Bn),this}scale(e,t,i){return Bn.makeScale(e,t,i),this.applyMatrix4(Bn),this}lookAt(e){return Tc.lookAt(e),Tc.updateMatrix(),this.applyMatrix4(Tc.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(Qs).negate(),this.translate(Qs.x,Qs.y,Qs.z),this}setFromPoints(e){let t=[];for(let i=0,s=e.length;i<s;i++){let r=e[i];t.push(r.x,r.y,r.z||0)}return this.setAttribute("position",new je(t,3)),this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new Li);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error('THREE.BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box. Alternatively set "mesh.frustumCulled" to "false".',this),this.boundingBox.set(new x(-1/0,-1/0,-1/0),new x(1/0,1/0,1/0));return}if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let i=0,s=t.length;i<s;i++){let r=t[i];In.setFromBufferAttribute(r),this.morphTargetsRelative?(en.addVectors(this.boundingBox.min,In.min),this.boundingBox.expandByPoint(en),en.addVectors(this.boundingBox.max,In.max),this.boundingBox.expandByPoint(en)):(this.boundingBox.expandByPoint(In.min),this.boundingBox.expandByPoint(In.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&console.error('THREE.BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new _r);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error('THREE.BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere. Alternatively set "mesh.frustumCulled" to "false".',this),this.boundingSphere.set(new x,1/0);return}if(e){let i=this.boundingSphere.center;if(In.setFromBufferAttribute(e),t)for(let r=0,o=t.length;r<o;r++){let a=t[r];Qr.setFromBufferAttribute(a),this.morphTargetsRelative?(en.addVectors(In.min,Qr.min),In.expandByPoint(en),en.addVectors(In.max,Qr.max),In.expandByPoint(en)):(In.expandByPoint(Qr.min),In.expandByPoint(Qr.max))}In.getCenter(i);let s=0;for(let r=0,o=e.count;r<o;r++)en.fromBufferAttribute(e,r),s=Math.max(s,i.distanceToSquared(en));if(t)for(let r=0,o=t.length;r<o;r++){let a=t[r],l=this.morphTargetsRelative;for(let c=0,h=a.count;c<h;c++)en.fromBufferAttribute(a,c),l&&(Qs.fromBufferAttribute(e,c),en.add(Qs)),s=Math.max(s,i.distanceToSquared(en))}this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius)&&console.error('THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){let e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){console.error("THREE.BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}let i=e.array,s=t.position.array,r=t.normal.array,o=t.uv.array,a=s.length/3;this.hasAttribute("tangent")===!1&&this.setAttribute("tangent",new pn(new Float32Array(4*a),4));let l=this.getAttribute("tangent").array,c=[],h=[];for(let v=0;v<a;v++)c[v]=new x,h[v]=new x;let f=new x,u=new x,d=new x,m=new $,_=new $,p=new $,g=new x,M=new x;function y(v,L,N){f.fromArray(s,v*3),u.fromArray(s,L*3),d.fromArray(s,N*3),m.fromArray(o,v*2),_.fromArray(o,L*2),p.fromArray(o,N*2),u.sub(f),d.sub(f),_.sub(m),p.sub(m);let W=1/(_.x*p.y-p.x*_.y);isFinite(W)&&(g.copy(u).multiplyScalar(p.y).addScaledVector(d,-_.y).multiplyScalar(W),M.copy(d).multiplyScalar(_.x).addScaledVector(u,-p.x).multiplyScalar(W),c[v].add(g),c[L].add(g),c[N].add(g),h[v].add(M),h[L].add(M),h[N].add(M))}let b=this.groups;b.length===0&&(b=[{start:0,count:i.length}]);for(let v=0,L=b.length;v<L;++v){let N=b[v],W=N.start,C=N.count;for(let B=W,G=W+C;B<G;B+=3)y(i[B+0],i[B+1],i[B+2])}let I=new x,A=new x,T=new x,z=new x;function E(v){T.fromArray(r,v*3),z.copy(T);let L=c[v];I.copy(L),I.sub(T.multiplyScalar(T.dot(L))).normalize(),A.crossVectors(z,L);let W=A.dot(h[v])<0?-1:1;l[v*4]=I.x,l[v*4+1]=I.y,l[v*4+2]=I.z,l[v*4+3]=W}for(let v=0,L=b.length;v<L;++v){let N=b[v],W=N.start,C=N.count;for(let B=W,G=W+C;B<G;B+=3)E(i[B+0]),E(i[B+1]),E(i[B+2])}}computeVertexNormals(){let e=this.index,t=this.getAttribute("position");if(t!==void 0){let i=this.getAttribute("normal");if(i===void 0)i=new pn(new Float32Array(t.count*3),3),this.setAttribute("normal",i);else for(let u=0,d=i.count;u<d;u++)i.setXYZ(u,0,0,0);let s=new x,r=new x,o=new x,a=new x,l=new x,c=new x,h=new x,f=new x;if(e)for(let u=0,d=e.count;u<d;u+=3){let m=e.getX(u+0),_=e.getX(u+1),p=e.getX(u+2);s.fromBufferAttribute(t,m),r.fromBufferAttribute(t,_),o.fromBufferAttribute(t,p),h.subVectors(o,r),f.subVectors(s,r),h.cross(f),a.fromBufferAttribute(i,m),l.fromBufferAttribute(i,_),c.fromBufferAttribute(i,p),a.add(h),l.add(h),c.add(h),i.setXYZ(m,a.x,a.y,a.z),i.setXYZ(_,l.x,l.y,l.z),i.setXYZ(p,c.x,c.y,c.z)}else for(let u=0,d=t.count;u<d;u+=3)s.fromBufferAttribute(t,u+0),r.fromBufferAttribute(t,u+1),o.fromBufferAttribute(t,u+2),h.subVectors(o,r),f.subVectors(s,r),h.cross(f),i.setXYZ(u+0,h.x,h.y,h.z),i.setXYZ(u+1,h.x,h.y,h.z),i.setXYZ(u+2,h.x,h.y,h.z);this.normalizeNormals(),i.needsUpdate=!0}}normalizeNormals(){let e=this.attributes.normal;for(let t=0,i=e.count;t<i;t++)en.fromBufferAttribute(e,t),en.normalize(),e.setXYZ(t,en.x,en.y,en.z)}toNonIndexed(){function e(a,l){let c=a.array,h=a.itemSize,f=a.normalized,u=new c.constructor(l.length*h),d=0,m=0;for(let _=0,p=l.length;_<p;_++){a.isInterleavedBufferAttribute?d=l[_]*a.data.stride+a.offset:d=l[_]*h;for(let g=0;g<h;g++)u[m++]=c[d++]}return new pn(u,h,f)}if(this.index===null)return console.warn("THREE.BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;let t=new n,i=this.index.array,s=this.attributes;for(let a in s){let l=s[a],c=e(l,i);t.setAttribute(a,c)}let r=this.morphAttributes;for(let a in r){let l=[],c=r[a];for(let h=0,f=c.length;h<f;h++){let u=c[h],d=e(u,i);l.push(d)}t.morphAttributes[a]=l}t.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;for(let a=0,l=o.length;a<l;a++){let c=o[a];t.addGroup(c.start,c.count,c.materialIndex)}return t}toJSON(){let e={metadata:{version:4.6,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(e.uuid=this.uuid,e.type=this.type,this.name!==""&&(e.name=this.name),Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0){let l=this.parameters;for(let c in l)l[c]!==void 0&&(e[c]=l[c]);return e}e.data={attributes:{}};let t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});let i=this.attributes;for(let l in i){let c=i[l];e.data.attributes[l]=c.toJSON(e.data)}let s={},r=!1;for(let l in this.morphAttributes){let c=this.morphAttributes[l],h=[];for(let f=0,u=c.length;f<u;f++){let d=c[f];h.push(d.toJSON(e.data))}h.length>0&&(s[l]=h,r=!0)}r&&(e.data.morphAttributes=s,e.data.morphTargetsRelative=this.morphTargetsRelative);let o=this.groups;o.length>0&&(e.data.groups=JSON.parse(JSON.stringify(o)));let a=this.boundingSphere;return a!==null&&(e.data.boundingSphere={center:a.center.toArray(),radius:a.radius}),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let t={};this.name=e.name;let i=e.index;i!==null&&this.setIndex(i.clone(t));let s=e.attributes;for(let c in s){let h=s[c];this.setAttribute(c,h.clone(t))}let r=e.morphAttributes;for(let c in r){let h=[],f=r[c];for(let u=0,d=f.length;u<d;u++)h.push(f[u].clone(t));this.morphAttributes[c]=h}this.morphTargetsRelative=e.morphTargetsRelative;let o=e.groups;for(let c=0,h=o.length;c<h;c++){let f=o[c];this.addGroup(f.start,f.count,f.materialIndex)}let a=e.boundingBox;a!==null&&(this.boundingBox=a.clone());let l=e.boundingSphere;return l!==null&&(this.boundingSphere=l.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this}dispose(){this.dispatchEvent({type:"dispose"})}},Uf=new bt,ys=new ws,ha=new _r,Nf=new x,er=new x,tr=new x,nr=new x,wc=new x,ua=new x,fa=new $,da=new $,pa=new $,Of=new x,zf=new x,Ff=new x,ma=new x,ga=new x,tt=class extends rn{constructor(e=new Pt,t=new Xt){super(),this.isMesh=!0,this.type="Mesh",this.geometry=e,this.material=t,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0&&(this.morphTargetInfluences=e.morphTargetInfluences.slice()),e.morphTargetDictionary!==void 0&&(this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary)),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}getVertexPosition(e,t){let i=this.geometry,s=i.attributes.position,r=i.morphAttributes.position,o=i.morphTargetsRelative;t.fromBufferAttribute(s,e);let a=this.morphTargetInfluences;if(r&&a){ua.set(0,0,0);for(let l=0,c=r.length;l<c;l++){let h=a[l],f=r[l];h!==0&&(wc.fromBufferAttribute(f,e),o?ua.addScaledVector(wc,h):ua.addScaledVector(wc.sub(t),h))}t.add(ua)}return t}raycast(e,t){let i=this.geometry,s=this.material,r=this.matrixWorld;s!==void 0&&(i.boundingSphere===null&&i.computeBoundingSphere(),ha.copy(i.boundingSphere),ha.applyMatrix4(r),ys.copy(e.ray).recast(e.near),!(ha.containsPoint(ys.origin)===!1&&(ys.intersectSphere(ha,Nf)===null||ys.origin.distanceToSquared(Nf)>(e.far-e.near)**2))&&(Uf.copy(r).invert(),ys.copy(e.ray).applyMatrix4(Uf),!(i.boundingBox!==null&&ys.intersectsBox(i.boundingBox)===!1)&&this._computeIntersections(e,t,ys)))}_computeIntersections(e,t,i){let s,r=this.geometry,o=this.material,a=r.index,l=r.attributes.position,c=r.attributes.uv,h=r.attributes.uv1,f=r.attributes.normal,u=r.groups,d=r.drawRange;if(a!==null)if(Array.isArray(o))for(let m=0,_=u.length;m<_;m++){let p=u[m],g=o[p.materialIndex],M=Math.max(p.start,d.start),y=Math.min(a.count,Math.min(p.start+p.count,d.start+d.count));for(let b=M,I=y;b<I;b+=3){let A=a.getX(b),T=a.getX(b+1),z=a.getX(b+2);s=ya(this,g,e,i,c,h,f,A,T,z),s&&(s.faceIndex=Math.floor(b/3),s.face.materialIndex=p.materialIndex,t.push(s))}}else{let m=Math.max(0,d.start),_=Math.min(a.count,d.start+d.count);for(let p=m,g=_;p<g;p+=3){let M=a.getX(p),y=a.getX(p+1),b=a.getX(p+2);s=ya(this,o,e,i,c,h,f,M,y,b),s&&(s.faceIndex=Math.floor(p/3),t.push(s))}}else if(l!==void 0)if(Array.isArray(o))for(let m=0,_=u.length;m<_;m++){let p=u[m],g=o[p.materialIndex],M=Math.max(p.start,d.start),y=Math.min(l.count,Math.min(p.start+p.count,d.start+d.count));for(let b=M,I=y;b<I;b+=3){let A=b,T=b+1,z=b+2;s=ya(this,g,e,i,c,h,f,A,T,z),s&&(s.faceIndex=Math.floor(b/3),s.face.materialIndex=p.materialIndex,t.push(s))}}else{let m=Math.max(0,d.start),_=Math.min(l.count,d.start+d.count);for(let p=m,g=_;p<g;p+=3){let M=p,y=p+1,b=p+2;s=ya(this,o,e,i,c,h,f,M,y,b),s&&(s.faceIndex=Math.floor(p/3),t.push(s))}}}};function Dm(n,e,t,i,s,r,o,a){let l;if(e.side===Yt?l=i.intersectTriangle(o,r,s,!0,a):l=i.intersectTriangle(s,r,o,e.side===di,a),l===null)return null;ga.copy(a),ga.applyMatrix4(n.matrixWorld);let c=t.ray.origin.distanceTo(ga);return c<t.near||c>t.far?null:{distance:c,point:ga.clone(),object:n}}function ya(n,e,t,i,s,r,o,a,l,c){n.getVertexPosition(a,er),n.getVertexPosition(l,tr),n.getVertexPosition(c,nr);let h=Dm(n,e,t,i,er,tr,nr,ma);if(h){s&&(fa.fromBufferAttribute(s,a),da.fromBufferAttribute(s,l),pa.fromBufferAttribute(s,c),h.uv=Ms.getInterpolation(ma,er,tr,nr,fa,da,pa,new $)),r&&(fa.fromBufferAttribute(r,a),da.fromBufferAttribute(r,l),pa.fromBufferAttribute(r,c),h.uv1=Ms.getInterpolation(ma,er,tr,nr,fa,da,pa,new $),h.uv2=h.uv1),o&&(Of.fromBufferAttribute(o,a),zf.fromBufferAttribute(o,l),Ff.fromBufferAttribute(o,c),h.normal=Ms.getInterpolation(ma,er,tr,nr,Of,zf,Ff,new x),h.normal.dot(i.direction)>0&&h.normal.multiplyScalar(-1));let f={a,b:l,c,normal:new x,materialIndex:0};Ms.getNormal(er,tr,nr,f.normal),h.face=f}return h}var Gn=class n extends Pt{constructor(e=1,t=1,i=1,s=1,r=1,o=1){super(),this.type="BoxGeometry",this.parameters={width:e,height:t,depth:i,widthSegments:s,heightSegments:r,depthSegments:o};let a=this;s=Math.floor(s),r=Math.floor(r),o=Math.floor(o);let l=[],c=[],h=[],f=[],u=0,d=0;m("z","y","x",-1,-1,i,t,e,o,r,0),m("z","y","x",1,-1,i,t,-e,o,r,1),m("x","z","y",1,1,e,i,t,s,o,2),m("x","z","y",1,-1,e,i,-t,s,o,3),m("x","y","z",1,-1,e,t,i,s,r,4),m("x","y","z",-1,-1,e,t,-i,s,r,5),this.setIndex(l),this.setAttribute("position",new je(c,3)),this.setAttribute("normal",new je(h,3)),this.setAttribute("uv",new je(f,2));function m(_,p,g,M,y,b,I,A,T,z,E){let v=b/T,L=I/z,N=b/2,W=I/2,C=A/2,B=T+1,G=z+1,Y=0,Q=0,j=new x;for(let le=0;le<G;le++){let he=le*L-W;for(let Ee=0;Ee<B;Ee++){let K=Ee*v-N;j[_]=K*M,j[p]=he*y,j[g]=C,c.push(j.x,j.y,j.z),j[_]=0,j[p]=0,j[g]=A>0?1:-1,h.push(j.x,j.y,j.z),f.push(Ee/T),f.push(1-le/z),Y+=1}}for(let le=0;le<z;le++)for(let he=0;he<T;he++){let Ee=u+he+B*le,K=u+he+B*(le+1),ce=u+(he+1)+B*(le+1),Te=u+(he+1)+B*le;l.push(Ee,K,Te),l.push(K,ce,Te),Q+=6}a.addGroup(d,Q,E),d+=Q,u+=Y}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.depth,e.widthSegments,e.heightSegments,e.depthSegments)}};function vr(n){let e={};for(let t in n){e[t]={};for(let i in n[t]){let s=n[t][i];s&&(s.isColor||s.isMatrix3||s.isMatrix4||s.isVector2||s.isVector3||s.isVector4||s.isTexture||s.isQuaternion)?s.isRenderTargetTexture?(console.warn("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),e[t][i]=null):e[t][i]=s.clone():Array.isArray(s)?e[t][i]=s.slice():e[t][i]=s}}return e}function xn(n){let e={};for(let t=0;t<n.length;t++){let i=vr(n[t]);for(let s in i)e[s]=i[s]}return e}function Um(n){let e=[];for(let t=0;t<n.length;t++)e.push(n[t].clone());return e}function Nd(n){return n.getRenderTarget()===null?n.outputColorSpace:yt.workingColorSpace}var is={clone:vr,merge:xn},Nm=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,Om=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,qt=class extends gi{constructor(e){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=Nm,this.fragmentShader=Om,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={derivatives:!1,fragDepth:!1,drawBuffers:!1,shaderTextureLOD:!1,clipCullDistance:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=vr(e.uniforms),this.uniformsGroups=Um(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this}toJSON(e){let t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(let s in this.uniforms){let o=this.uniforms[s].value;o&&o.isTexture?t.uniforms[s]={type:"t",value:o.toJSON(e).uuid}:o&&o.isColor?t.uniforms[s]={type:"c",value:o.getHex()}:o&&o.isVector2?t.uniforms[s]={type:"v2",value:o.toArray()}:o&&o.isVector3?t.uniforms[s]={type:"v3",value:o.toArray()}:o&&o.isVector4?t.uniforms[s]={type:"v4",value:o.toArray()}:o&&o.isMatrix3?t.uniforms[s]={type:"m3",value:o.toArray()}:o&&o.isMatrix4?t.uniforms[s]={type:"m4",value:o.toArray()}:t.uniforms[s]={value:o}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;let i={};for(let s in this.extensions)this.extensions[s]===!0&&(i[s]=!0);return Object.keys(i).length>0&&(t.extensions=i),t}},Wa=class extends rn{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new bt,this.projectionMatrix=new bt,this.projectionMatrixInverse=new bt,this.coordinateSystem=Pi}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorldInverse.copy(this.matrixWorld).invert()}updateWorldMatrix(e,t){super.updateWorldMatrix(e,t),this.matrixWorldInverse.copy(this.matrixWorld).invert()}clone(){return new this.constructor().copy(this)}},dn=class extends Wa{constructor(e=50,t=1,i=.1,s=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=e,this.zoom=1,this.near=i,this.far=s,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){let t=.5*this.getFilmHeight()/e;this.fov=fo*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){let e=Math.tan(so*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return fo*2*Math.atan(Math.tan(so*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}setViewOffset(e,t,i,s,r,o){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=this.near,t=e*Math.tan(so*.5*this.fov)/this.zoom,i=2*t,s=this.aspect*i,r=-.5*s,o=this.view;if(this.view!==null&&this.view.enabled){let l=o.fullWidth,c=o.fullHeight;r+=o.offsetX*s/l,t-=o.offsetY*i/c,s*=o.width/l,i*=o.height/c}let a=this.filmOffset;a!==0&&(r+=e*a/this.getFilmWidth()),this.projectionMatrix.makePerspective(r,r+s,t,t-i,e,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}},ir=-90,sr=1,Kc=class extends rn{constructor(e,t,i){super(),this.type="CubeCamera",this.renderTarget=i,this.coordinateSystem=null,this.activeMipmapLevel=0;let s=new dn(ir,sr,e,t);s.layers=this.layers,this.add(s);let r=new dn(ir,sr,e,t);r.layers=this.layers,this.add(r);let o=new dn(ir,sr,e,t);o.layers=this.layers,this.add(o);let a=new dn(ir,sr,e,t);a.layers=this.layers,this.add(a);let l=new dn(ir,sr,e,t);l.layers=this.layers,this.add(l);let c=new dn(ir,sr,e,t);c.layers=this.layers,this.add(c)}updateCoordinateSystem(){let e=this.coordinateSystem,t=this.children.concat(),[i,s,r,o,a,l]=t;for(let c of t)this.remove(c);if(e===Pi)i.up.set(0,1,0),i.lookAt(1,0,0),s.up.set(0,1,0),s.lookAt(-1,0,0),r.up.set(0,0,-1),r.lookAt(0,1,0),o.up.set(0,0,1),o.lookAt(0,-1,0),a.up.set(0,1,0),a.lookAt(0,0,1),l.up.set(0,1,0),l.lookAt(0,0,-1);else if(e===Na)i.up.set(0,-1,0),i.lookAt(-1,0,0),s.up.set(0,-1,0),s.lookAt(1,0,0),r.up.set(0,0,1),r.lookAt(0,1,0),o.up.set(0,0,-1),o.lookAt(0,-1,0),a.up.set(0,-1,0),a.lookAt(0,0,1),l.up.set(0,-1,0),l.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+e);for(let c of t)this.add(c),c.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();let{renderTarget:i,activeMipmapLevel:s}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());let[r,o,a,l,c,h]=this.children,f=e.getRenderTarget(),u=e.getActiveCubeFace(),d=e.getActiveMipmapLevel(),m=e.xr.enabled;e.xr.enabled=!1;let _=i.texture.generateMipmaps;i.texture.generateMipmaps=!1,e.setRenderTarget(i,0,s),e.render(t,r),e.setRenderTarget(i,1,s),e.render(t,o),e.setRenderTarget(i,2,s),e.render(t,a),e.setRenderTarget(i,3,s),e.render(t,l),e.setRenderTarget(i,4,s),e.render(t,c),i.texture.generateMipmaps=_,e.setRenderTarget(i,5,s),e.render(t,h),e.setRenderTarget(f,u,d),e.xr.enabled=m,i.texture.needsPMREMUpdate=!0}},Xa=class extends Vn{constructor(e,t,i,s,r,o,a,l,c,h){e=e!==void 0?e:[],t=t!==void 0?t:mr,super(e,t,i,s,r,o,a,l,c,h),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}},$c=class extends sn{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;let i={width:e,height:e,depth:1},s=[i,i,i,i,i,i];t.encoding!==void 0&&(oo("THREE.WebGLCubeRenderTarget: option.encoding has been replaced by option.colorSpace."),t.colorSpace=t.encoding===Ts?kt:wn),this.texture=new Xa(s,t.mapping,t.wrapS,t.wrapT,t.magFilter,t.minFilter,t.format,t.type,t.anisotropy,t.colorSpace),this.texture.isRenderTargetTexture=!0,this.texture.generateMipmaps=t.generateMipmaps!==void 0?t.generateMipmaps:!1,this.texture.minFilter=t.minFilter!==void 0?t.minFilter:Hn}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;let i={uniforms:{tEquirect:{value:null}},vertexShader:`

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
			`},s=new Gn(5,5,5),r=new qt({name:"CubemapFromEquirect",uniforms:vr(i.uniforms),vertexShader:i.vertexShader,fragmentShader:i.fragmentShader,side:Yt,blending:ui});r.uniforms.tEquirect.value=t;let o=new tt(s,r),a=t.minFilter;return t.minFilter===uo&&(t.minFilter=Hn),new Kc(1,10,this).update(e,o),t.minFilter=a,o.geometry.dispose(),o.material.dispose(),this}clear(e,t,i,s){let r=e.getRenderTarget();for(let o=0;o<6;o++)e.setRenderTarget(this,o),e.clear(t,i,s);e.setRenderTarget(r)}},Ac=new x,zm=new x,Fm=new ht,Ln=class{constructor(e=new x(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,i,s){return this.normal.set(e,t,i),this.constant=s,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,i){let s=Ac.subVectors(i,t).cross(zm.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(s,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){let e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t){let i=e.delta(Ac),s=this.normal.dot(i);if(s===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;let r=-(e.start.dot(this.normal)+this.constant)/s;return r<0||r>1?null:t.copy(e.start).addScaledVector(i,r)}intersectsLine(e){let t=this.distanceToPoint(e.start),i=this.distanceToPoint(e.end);return t<0&&i>0||i<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){let i=t||Fm.getNormalMatrix(e),s=this.coplanarPoint(Ac).applyMatrix4(e),r=this.normal.applyMatrix3(i).normalize();return this.constant=-s.dot(r),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}},_s=new _r,_a=new x,mo=class{constructor(e=new Ln,t=new Ln,i=new Ln,s=new Ln,r=new Ln,o=new Ln){this.planes=[e,t,i,s,r,o]}set(e,t,i,s,r,o){let a=this.planes;return a[0].copy(e),a[1].copy(t),a[2].copy(i),a[3].copy(s),a[4].copy(r),a[5].copy(o),this}copy(e){let t=this.planes;for(let i=0;i<6;i++)t[i].copy(e.planes[i]);return this}setFromProjectionMatrix(e,t=Pi){let i=this.planes,s=e.elements,r=s[0],o=s[1],a=s[2],l=s[3],c=s[4],h=s[5],f=s[6],u=s[7],d=s[8],m=s[9],_=s[10],p=s[11],g=s[12],M=s[13],y=s[14],b=s[15];if(i[0].setComponents(l-r,u-c,p-d,b-g).normalize(),i[1].setComponents(l+r,u+c,p+d,b+g).normalize(),i[2].setComponents(l+o,u+h,p+m,b+M).normalize(),i[3].setComponents(l-o,u-h,p-m,b-M).normalize(),i[4].setComponents(l-a,u-f,p-_,b-y).normalize(),t===Pi)i[5].setComponents(l+a,u+f,p+_,b+y).normalize();else if(t===Na)i[5].setComponents(a,f,_,y).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),_s.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{let t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),_s.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(_s)}intersectsSprite(e){return _s.center.set(0,0,0),_s.radius=.7071067811865476,_s.applyMatrix4(e.matrixWorld),this.intersectsSphere(_s)}intersectsSphere(e){let t=this.planes,i=e.center,s=-e.radius;for(let r=0;r<6;r++)if(t[r].distanceToPoint(i)<s)return!1;return!0}intersectsBox(e){let t=this.planes;for(let i=0;i<6;i++){let s=t[i];if(_a.x=s.normal.x>0?e.max.x:e.min.x,_a.y=s.normal.y>0?e.max.y:e.min.y,_a.z=s.normal.z>0?e.max.z:e.min.z,s.distanceToPoint(_a)<0)return!1}return!0}containsPoint(e){let t=this.planes;for(let i=0;i<6;i++)if(t[i].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}};function Od(){let n=null,e=!1,t=null,i=null;function s(r,o){t(r,o),i=n.requestAnimationFrame(s)}return{start:function(){e!==!0&&t!==null&&(i=n.requestAnimationFrame(s),e=!0)},stop:function(){n.cancelAnimationFrame(i),e=!1},setAnimationLoop:function(r){t=r},setContext:function(r){n=r}}}function km(n,e){let t=e.isWebGL2,i=new WeakMap;function s(c,h){let f=c.array,u=c.usage,d=f.byteLength,m=n.createBuffer();n.bindBuffer(h,m),n.bufferData(h,f,u),c.onUploadCallback();let _;if(f instanceof Float32Array)_=n.FLOAT;else if(f instanceof Uint16Array)if(c.isFloat16BufferAttribute)if(t)_=n.HALF_FLOAT;else throw new Error("THREE.WebGLAttributes: Usage of Float16BufferAttribute requires WebGL2.");else _=n.UNSIGNED_SHORT;else if(f instanceof Int16Array)_=n.SHORT;else if(f instanceof Uint32Array)_=n.UNSIGNED_INT;else if(f instanceof Int32Array)_=n.INT;else if(f instanceof Int8Array)_=n.BYTE;else if(f instanceof Uint8Array)_=n.UNSIGNED_BYTE;else if(f instanceof Uint8ClampedArray)_=n.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+f);return{buffer:m,type:_,bytesPerElement:f.BYTES_PER_ELEMENT,version:c.version,size:d}}function r(c,h,f){let u=h.array,d=h._updateRange,m=h.updateRanges;if(n.bindBuffer(f,c),d.count===-1&&m.length===0&&n.bufferSubData(f,0,u),m.length!==0){for(let _=0,p=m.length;_<p;_++){let g=m[_];t?n.bufferSubData(f,g.start*u.BYTES_PER_ELEMENT,u,g.start,g.count):n.bufferSubData(f,g.start*u.BYTES_PER_ELEMENT,u.subarray(g.start,g.start+g.count))}h.clearUpdateRanges()}d.count!==-1&&(t?n.bufferSubData(f,d.offset*u.BYTES_PER_ELEMENT,u,d.offset,d.count):n.bufferSubData(f,d.offset*u.BYTES_PER_ELEMENT,u.subarray(d.offset,d.offset+d.count)),d.count=-1),h.onUploadCallback()}function o(c){return c.isInterleavedBufferAttribute&&(c=c.data),i.get(c)}function a(c){c.isInterleavedBufferAttribute&&(c=c.data);let h=i.get(c);h&&(n.deleteBuffer(h.buffer),i.delete(c))}function l(c,h){if(c.isGLBufferAttribute){let u=i.get(c);(!u||u.version<c.version)&&i.set(c,{buffer:c.buffer,type:c.type,bytesPerElement:c.elementSize,version:c.version});return}c.isInterleavedBufferAttribute&&(c=c.data);let f=i.get(c);if(f===void 0)i.set(c,s(c,h));else if(f.version<c.version){if(f.size!==c.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");r(f.buffer,c,h),f.version=c.version}}return{get:o,remove:a,update:l}}var mn=class n extends Pt{constructor(e=1,t=1,i=1,s=1){super(),this.type="PlaneGeometry",this.parameters={width:e,height:t,widthSegments:i,heightSegments:s};let r=e/2,o=t/2,a=Math.floor(i),l=Math.floor(s),c=a+1,h=l+1,f=e/a,u=t/l,d=[],m=[],_=[],p=[];for(let g=0;g<h;g++){let M=g*u-o;for(let y=0;y<c;y++){let b=y*f-r;m.push(b,-M,0),_.push(0,0,1),p.push(y/a),p.push(1-g/l)}}for(let g=0;g<l;g++)for(let M=0;M<a;M++){let y=M+c*g,b=M+c*(g+1),I=M+1+c*(g+1),A=M+1+c*g;d.push(y,b,A),d.push(b,I,A)}this.setIndex(d),this.setAttribute("position",new je(m,3)),this.setAttribute("normal",new je(_,3)),this.setAttribute("uv",new je(p,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.widthSegments,e.heightSegments)}},Bm=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,Hm=`#ifdef USE_ALPHAHASH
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
#endif`,Vm=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,Gm=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,Wm=`#ifdef USE_ALPHATEST
	if ( diffuseColor.a < alphaTest ) discard;
#endif`,Xm=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,qm=`#ifdef USE_AOMAP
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
#endif`,Ym=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,Zm=`#ifdef USE_BATCHING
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
#endif`,Jm=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( batchId );
#endif`,Km=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,$m=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,jm=`float G_BlinnPhong_Implicit( ) {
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
} // validated`,Qm=`#ifdef USE_IRIDESCENCE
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
#endif`,eg=`#ifdef USE_BUMPMAP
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
#endif`,tg=`#if NUM_CLIPPING_PLANES > 0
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
#endif`,ng=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,ig=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,sg=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,rg=`#if defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#elif defined( USE_COLOR )
	diffuseColor.rgb *= vColor;
#endif`,og=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR )
	varying vec3 vColor;
#endif`,ag=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
	varying vec3 vColor;
#endif`,lg=`#if defined( USE_COLOR_ALPHA )
	vColor = vec4( 1.0 );
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
	vColor = vec3( 1.0 );
#endif
#ifdef USE_COLOR
	vColor *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.xyz *= instanceColor.xyz;
#endif`,cg=`#define PI 3.141592653589793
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
} // validated`,hg=`#ifdef ENVMAP_TYPE_CUBE_UV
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
#endif`,ug=`vec3 transformedNormal = objectNormal;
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
#endif`,fg=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,dg=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,pg=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,mg=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,gg="gl_FragColor = linearToOutputTexel( gl_FragColor );",yg=`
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
}`,_g=`#ifdef USE_ENVMAP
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
#endif`,vg=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform float flipEnvMap;
	#ifdef ENVMAP_TYPE_CUBE
		uniform samplerCube envMap;
	#else
		uniform sampler2D envMap;
	#endif
	
#endif`,xg=`#ifdef USE_ENVMAP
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
#endif`,bg=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,Mg=`#ifdef USE_ENVMAP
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
#endif`,Eg=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,Sg=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,Tg=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,wg=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,Ag=`#ifdef USE_GRADIENTMAP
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
}`,Rg=`#ifdef USE_LIGHTMAP
	vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
	vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
	reflectedLight.indirectDiffuse += lightMapIrradiance;
#endif`,Cg=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,Pg=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,Ig=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,Lg=`uniform bool receiveShadow;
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
#endif`,Dg=`#ifdef USE_ENVMAP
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
#endif`,Ug=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,Ng=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,Og=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,zg=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,Fg=`PhysicalMaterial material;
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
#endif`,kg=`struct PhysicalMaterial {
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
}`,Bg=`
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
#endif`,Hg=`#if defined( RE_IndirectDiffuse )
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
#endif`,Vg=`#if defined( RE_IndirectDiffuse )
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,Gg=`#if defined( USE_LOGDEPTHBUF ) && defined( USE_LOGDEPTHBUF_EXT )
	gl_FragDepthEXT = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,Wg=`#if defined( USE_LOGDEPTHBUF ) && defined( USE_LOGDEPTHBUF_EXT )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,Xg=`#ifdef USE_LOGDEPTHBUF
	#ifdef USE_LOGDEPTHBUF_EXT
		varying float vFragDepth;
		varying float vIsPerspective;
	#else
		uniform float logDepthBufFC;
	#endif
#endif`,qg=`#ifdef USE_LOGDEPTHBUF
	#ifdef USE_LOGDEPTHBUF_EXT
		vFragDepth = 1.0 + gl_Position.w;
		vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
	#else
		if ( isPerspectiveMatrix( projectionMatrix ) ) {
			gl_Position.z = log2( max( EPSILON, gl_Position.w + 1.0 ) ) * logDepthBufFC - 1.0;
			gl_Position.z *= gl_Position.w;
		}
	#endif
#endif`,Yg=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = vec4( mix( pow( sampledDiffuseColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), sampledDiffuseColor.rgb * 0.0773993808, vec3( lessThanEqual( sampledDiffuseColor.rgb, vec3( 0.04045 ) ) ) ), sampledDiffuseColor.w );
	
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,Zg=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,Jg=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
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
#endif`,Kg=`#if defined( USE_POINTS_UV )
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
#endif`,$g=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,jg=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,Qg=`#if defined( USE_MORPHCOLORS ) && defined( MORPHTARGETS_TEXTURE )
	vColor *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,ey=`#ifdef USE_MORPHNORMALS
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
#endif`,ty=`#ifdef USE_MORPHTARGETS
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
#endif`,ny=`#ifdef USE_MORPHTARGETS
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
#endif`,iy=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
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
vec3 nonPerturbedNormal = normal;`,sy=`#ifdef USE_NORMALMAP_OBJECTSPACE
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
#endif`,ry=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,oy=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,ay=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
	#endif
#endif`,ly=`#ifdef USE_NORMALMAP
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
#endif`,cy=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,hy=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,uy=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,fy=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,dy=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,py=`vec3 packNormalToRGB( const in vec3 normal ) {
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
}`,my=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,gy=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,yy=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,_y=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,vy=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,xy=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,by=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,My=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,Ey=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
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
#endif`,Sy=`float getShadowMask() {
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
}`,Ty=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,wy=`#ifdef USE_SKINNING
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
#endif`,Ay=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,Ry=`#ifdef USE_SKINNING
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
#endif`,Cy=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,Py=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,Iy=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,Ly=`#ifndef saturate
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
vec3 CustomToneMapping( vec3 color ) { return color; }`,Dy=`#ifdef USE_TRANSMISSION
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
#endif`,Uy=`#ifdef USE_TRANSMISSION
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
#endif`,Ny=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,Oy=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,zy=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,Fy=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,ky=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,By=`uniform sampler2D t2D;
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
}`,Hy=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,Vy=`#ifdef ENVMAP_TYPE_CUBE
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
}`,Gy=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,Wy=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Xy=`#include <common>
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
}`,qy=`#if DEPTH_PACKING == 3200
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
}`,Yy=`#define DISTANCE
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
}`,Zy=`#define DISTANCE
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
}`,Jy=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,Ky=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,$y=`uniform float scale;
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
}`,jy=`uniform vec3 diffuse;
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
}`,Qy=`#include <common>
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
}`,e_=`uniform vec3 diffuse;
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
}`,t_=`#define LAMBERT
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
}`,n_=`#define LAMBERT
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
}`,i_=`#define MATCAP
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
}`,s_=`#define MATCAP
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
}`,r_=`#define NORMAL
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
}`,o_=`#define NORMAL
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
}`,a_=`#define PHONG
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
}`,l_=`#define PHONG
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
}`,c_=`#define STANDARD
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
}`,h_=`#define STANDARD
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
}`,u_=`#define TOON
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
}`,f_=`#define TOON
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
}`,d_=`uniform float size;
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
}`,p_=`uniform vec3 diffuse;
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
}`,m_=`#include <common>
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
}`,g_=`uniform vec3 color;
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
}`,y_=`uniform float rotation;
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
}`,__=`uniform vec3 diffuse;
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
}`,nt={alphahash_fragment:Bm,alphahash_pars_fragment:Hm,alphamap_fragment:Vm,alphamap_pars_fragment:Gm,alphatest_fragment:Wm,alphatest_pars_fragment:Xm,aomap_fragment:qm,aomap_pars_fragment:Ym,batching_pars_vertex:Zm,batching_vertex:Jm,begin_vertex:Km,beginnormal_vertex:$m,bsdfs:jm,iridescence_fragment:Qm,bumpmap_pars_fragment:eg,clipping_planes_fragment:tg,clipping_planes_pars_fragment:ng,clipping_planes_pars_vertex:ig,clipping_planes_vertex:sg,color_fragment:rg,color_pars_fragment:og,color_pars_vertex:ag,color_vertex:lg,common:cg,cube_uv_reflection_fragment:hg,defaultnormal_vertex:ug,displacementmap_pars_vertex:fg,displacementmap_vertex:dg,emissivemap_fragment:pg,emissivemap_pars_fragment:mg,colorspace_fragment:gg,colorspace_pars_fragment:yg,envmap_fragment:_g,envmap_common_pars_fragment:vg,envmap_pars_fragment:xg,envmap_pars_vertex:bg,envmap_physical_pars_fragment:Dg,envmap_vertex:Mg,fog_vertex:Eg,fog_pars_vertex:Sg,fog_fragment:Tg,fog_pars_fragment:wg,gradientmap_pars_fragment:Ag,lightmap_fragment:Rg,lightmap_pars_fragment:Cg,lights_lambert_fragment:Pg,lights_lambert_pars_fragment:Ig,lights_pars_begin:Lg,lights_toon_fragment:Ug,lights_toon_pars_fragment:Ng,lights_phong_fragment:Og,lights_phong_pars_fragment:zg,lights_physical_fragment:Fg,lights_physical_pars_fragment:kg,lights_fragment_begin:Bg,lights_fragment_maps:Hg,lights_fragment_end:Vg,logdepthbuf_fragment:Gg,logdepthbuf_pars_fragment:Wg,logdepthbuf_pars_vertex:Xg,logdepthbuf_vertex:qg,map_fragment:Yg,map_pars_fragment:Zg,map_particle_fragment:Jg,map_particle_pars_fragment:Kg,metalnessmap_fragment:$g,metalnessmap_pars_fragment:jg,morphcolor_vertex:Qg,morphnormal_vertex:ey,morphtarget_pars_vertex:ty,morphtarget_vertex:ny,normal_fragment_begin:iy,normal_fragment_maps:sy,normal_pars_fragment:ry,normal_pars_vertex:oy,normal_vertex:ay,normalmap_pars_fragment:ly,clearcoat_normal_fragment_begin:cy,clearcoat_normal_fragment_maps:hy,clearcoat_pars_fragment:uy,iridescence_pars_fragment:fy,opaque_fragment:dy,packing:py,premultiplied_alpha_fragment:my,project_vertex:gy,dithering_fragment:yy,dithering_pars_fragment:_y,roughnessmap_fragment:vy,roughnessmap_pars_fragment:xy,shadowmap_pars_fragment:by,shadowmap_pars_vertex:My,shadowmap_vertex:Ey,shadowmask_pars_fragment:Sy,skinbase_vertex:Ty,skinning_pars_vertex:wy,skinning_vertex:Ay,skinnormal_vertex:Ry,specularmap_fragment:Cy,specularmap_pars_fragment:Py,tonemapping_fragment:Iy,tonemapping_pars_fragment:Ly,transmission_fragment:Dy,transmission_pars_fragment:Uy,uv_pars_fragment:Ny,uv_pars_vertex:Oy,uv_vertex:zy,worldpos_vertex:Fy,background_vert:ky,background_frag:By,backgroundCube_vert:Hy,backgroundCube_frag:Vy,cube_vert:Gy,cube_frag:Wy,depth_vert:Xy,depth_frag:qy,distanceRGBA_vert:Yy,distanceRGBA_frag:Zy,equirect_vert:Jy,equirect_frag:Ky,linedashed_vert:$y,linedashed_frag:jy,meshbasic_vert:Qy,meshbasic_frag:e_,meshlambert_vert:t_,meshlambert_frag:n_,meshmatcap_vert:i_,meshmatcap_frag:s_,meshnormal_vert:r_,meshnormal_frag:o_,meshphong_vert:a_,meshphong_frag:l_,meshphysical_vert:c_,meshphysical_frag:h_,meshtoon_vert:u_,meshtoon_frag:f_,points_vert:d_,points_frag:p_,shadow_vert:m_,shadow_frag:g_,sprite_vert:y_,sprite_frag:__},be={common:{diffuse:{value:new me(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new ht},alphaMap:{value:null},alphaMapTransform:{value:new ht},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new ht}},envmap:{envMap:{value:null},flipEnvMap:{value:-1},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new ht}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new ht}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new ht},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new ht},normalScale:{value:new $(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new ht},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new ht}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new ht}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new ht}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new me(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMap:{value:[]},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotShadowMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMap:{value:[]},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null}},points:{diffuse:{value:new me(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new ht},alphaTest:{value:0},uvTransform:{value:new ht}},sprite:{diffuse:{value:new me(16777215)},opacity:{value:1},center:{value:new $(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new ht},alphaMap:{value:null},alphaMapTransform:{value:new ht},alphaTest:{value:0}}},ci={basic:{uniforms:xn([be.common,be.specularmap,be.envmap,be.aomap,be.lightmap,be.fog]),vertexShader:nt.meshbasic_vert,fragmentShader:nt.meshbasic_frag},lambert:{uniforms:xn([be.common,be.specularmap,be.envmap,be.aomap,be.lightmap,be.emissivemap,be.bumpmap,be.normalmap,be.displacementmap,be.fog,be.lights,{emissive:{value:new me(0)}}]),vertexShader:nt.meshlambert_vert,fragmentShader:nt.meshlambert_frag},phong:{uniforms:xn([be.common,be.specularmap,be.envmap,be.aomap,be.lightmap,be.emissivemap,be.bumpmap,be.normalmap,be.displacementmap,be.fog,be.lights,{emissive:{value:new me(0)},specular:{value:new me(1118481)},shininess:{value:30}}]),vertexShader:nt.meshphong_vert,fragmentShader:nt.meshphong_frag},standard:{uniforms:xn([be.common,be.envmap,be.aomap,be.lightmap,be.emissivemap,be.bumpmap,be.normalmap,be.displacementmap,be.roughnessmap,be.metalnessmap,be.fog,be.lights,{emissive:{value:new me(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:nt.meshphysical_vert,fragmentShader:nt.meshphysical_frag},toon:{uniforms:xn([be.common,be.aomap,be.lightmap,be.emissivemap,be.bumpmap,be.normalmap,be.displacementmap,be.gradientmap,be.fog,be.lights,{emissive:{value:new me(0)}}]),vertexShader:nt.meshtoon_vert,fragmentShader:nt.meshtoon_frag},matcap:{uniforms:xn([be.common,be.bumpmap,be.normalmap,be.displacementmap,be.fog,{matcap:{value:null}}]),vertexShader:nt.meshmatcap_vert,fragmentShader:nt.meshmatcap_frag},points:{uniforms:xn([be.points,be.fog]),vertexShader:nt.points_vert,fragmentShader:nt.points_frag},dashed:{uniforms:xn([be.common,be.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:nt.linedashed_vert,fragmentShader:nt.linedashed_frag},depth:{uniforms:xn([be.common,be.displacementmap]),vertexShader:nt.depth_vert,fragmentShader:nt.depth_frag},normal:{uniforms:xn([be.common,be.bumpmap,be.normalmap,be.displacementmap,{opacity:{value:1}}]),vertexShader:nt.meshnormal_vert,fragmentShader:nt.meshnormal_frag},sprite:{uniforms:xn([be.sprite,be.fog]),vertexShader:nt.sprite_vert,fragmentShader:nt.sprite_frag},background:{uniforms:{uvTransform:{value:new ht},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:nt.background_vert,fragmentShader:nt.background_frag},backgroundCube:{uniforms:{envMap:{value:null},flipEnvMap:{value:-1},backgroundBlurriness:{value:0},backgroundIntensity:{value:1}},vertexShader:nt.backgroundCube_vert,fragmentShader:nt.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:nt.cube_vert,fragmentShader:nt.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:nt.equirect_vert,fragmentShader:nt.equirect_frag},distanceRGBA:{uniforms:xn([be.common,be.displacementmap,{referencePosition:{value:new x},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:nt.distanceRGBA_vert,fragmentShader:nt.distanceRGBA_frag},shadow:{uniforms:xn([be.lights,be.fog,{color:{value:new me(0)},opacity:{value:1}}]),vertexShader:nt.shadow_vert,fragmentShader:nt.shadow_frag}};ci.physical={uniforms:xn([ci.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new ht},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new ht},clearcoatNormalScale:{value:new $(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new ht},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new ht},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new ht},sheen:{value:0},sheenColor:{value:new me(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new ht},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new ht},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new ht},transmissionSamplerSize:{value:new $},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new ht},attenuationDistance:{value:0},attenuationColor:{value:new me(0)},specularColor:{value:new me(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new ht},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new ht},anisotropyVector:{value:new $},anisotropyMap:{value:null},anisotropyMapTransform:{value:new ht}}]),vertexShader:nt.meshphysical_vert,fragmentShader:nt.meshphysical_frag};var va={r:0,b:0,g:0};function v_(n,e,t,i,s,r,o){let a=new me(0),l=r===!0?0:1,c,h,f=null,u=0,d=null;function m(p,g){let M=!1,y=g.isScene===!0?g.background:null;y&&y.isTexture&&(y=(g.backgroundBlurriness>0?t:e).get(y)),y===null?_(a,l):y&&y.isColor&&(_(y,1),M=!0);let b=n.xr.getEnvironmentBlendMode();b==="additive"?i.buffers.color.setClear(0,0,0,1,o):b==="alpha-blend"&&i.buffers.color.setClear(0,0,0,0,o),(n.autoClear||M)&&n.clear(n.autoClearColor,n.autoClearDepth,n.autoClearStencil),y&&(y.isCubeTexture||y.mapping===ll)?(h===void 0&&(h=new tt(new Gn(1,1,1),new qt({name:"BackgroundCubeMaterial",uniforms:vr(ci.backgroundCube.uniforms),vertexShader:ci.backgroundCube.vertexShader,fragmentShader:ci.backgroundCube.fragmentShader,side:Yt,depthTest:!1,depthWrite:!1,fog:!1})),h.geometry.deleteAttribute("normal"),h.geometry.deleteAttribute("uv"),h.onBeforeRender=function(I,A,T){this.matrixWorld.copyPosition(T.matrixWorld)},Object.defineProperty(h.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),s.update(h)),h.material.uniforms.envMap.value=y,h.material.uniforms.flipEnvMap.value=y.isCubeTexture&&y.isRenderTargetTexture===!1?-1:1,h.material.uniforms.backgroundBlurriness.value=g.backgroundBlurriness,h.material.uniforms.backgroundIntensity.value=g.backgroundIntensity,h.material.toneMapped=yt.getTransfer(y.colorSpace)!==St,(f!==y||u!==y.version||d!==n.toneMapping)&&(h.material.needsUpdate=!0,f=y,u=y.version,d=n.toneMapping),h.layers.enableAll(),p.unshift(h,h.geometry,h.material,0,0,null)):y&&y.isTexture&&(c===void 0&&(c=new tt(new mn(2,2),new qt({name:"BackgroundMaterial",uniforms:vr(ci.background.uniforms),vertexShader:ci.background.vertexShader,fragmentShader:ci.background.fragmentShader,side:di,depthTest:!1,depthWrite:!1,fog:!1})),c.geometry.deleteAttribute("normal"),Object.defineProperty(c.material,"map",{get:function(){return this.uniforms.t2D.value}}),s.update(c)),c.material.uniforms.t2D.value=y,c.material.uniforms.backgroundIntensity.value=g.backgroundIntensity,c.material.toneMapped=yt.getTransfer(y.colorSpace)!==St,y.matrixAutoUpdate===!0&&y.updateMatrix(),c.material.uniforms.uvTransform.value.copy(y.matrix),(f!==y||u!==y.version||d!==n.toneMapping)&&(c.material.needsUpdate=!0,f=y,u=y.version,d=n.toneMapping),c.layers.enableAll(),p.unshift(c,c.geometry,c.material,0,0,null))}function _(p,g){p.getRGB(va,Nd(n)),i.buffers.color.setClear(va.r,va.g,va.b,g,o)}return{getClearColor:function(){return a},setClearColor:function(p,g=1){a.set(p),l=g,_(a,l)},getClearAlpha:function(){return l},setClearAlpha:function(p){l=p,_(a,l)},render:m}}function x_(n,e,t,i){let s=n.getParameter(n.MAX_VERTEX_ATTRIBS),r=i.isWebGL2?null:e.get("OES_vertex_array_object"),o=i.isWebGL2||r!==null,a={},l=p(null),c=l,h=!1;function f(C,B,G,Y,Q){let j=!1;if(o){let le=_(Y,G,B);c!==le&&(c=le,d(c.object)),j=g(C,Y,G,Q),j&&M(C,Y,G,Q)}else{let le=B.wireframe===!0;(c.geometry!==Y.id||c.program!==G.id||c.wireframe!==le)&&(c.geometry=Y.id,c.program=G.id,c.wireframe=le,j=!0)}Q!==null&&t.update(Q,n.ELEMENT_ARRAY_BUFFER),(j||h)&&(h=!1,z(C,B,G,Y),Q!==null&&n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,t.get(Q).buffer))}function u(){return i.isWebGL2?n.createVertexArray():r.createVertexArrayOES()}function d(C){return i.isWebGL2?n.bindVertexArray(C):r.bindVertexArrayOES(C)}function m(C){return i.isWebGL2?n.deleteVertexArray(C):r.deleteVertexArrayOES(C)}function _(C,B,G){let Y=G.wireframe===!0,Q=a[C.id];Q===void 0&&(Q={},a[C.id]=Q);let j=Q[B.id];j===void 0&&(j={},Q[B.id]=j);let le=j[Y];return le===void 0&&(le=p(u()),j[Y]=le),le}function p(C){let B=[],G=[],Y=[];for(let Q=0;Q<s;Q++)B[Q]=0,G[Q]=0,Y[Q]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:B,enabledAttributes:G,attributeDivisors:Y,object:C,attributes:{},index:null}}function g(C,B,G,Y){let Q=c.attributes,j=B.attributes,le=0,he=G.getAttributes();for(let Ee in he)if(he[Ee].location>=0){let ce=Q[Ee],Te=j[Ee];if(Te===void 0&&(Ee==="instanceMatrix"&&C.instanceMatrix&&(Te=C.instanceMatrix),Ee==="instanceColor"&&C.instanceColor&&(Te=C.instanceColor)),ce===void 0||ce.attribute!==Te||Te&&ce.data!==Te.data)return!0;le++}return c.attributesNum!==le||c.index!==Y}function M(C,B,G,Y){let Q={},j=B.attributes,le=0,he=G.getAttributes();for(let Ee in he)if(he[Ee].location>=0){let ce=j[Ee];ce===void 0&&(Ee==="instanceMatrix"&&C.instanceMatrix&&(ce=C.instanceMatrix),Ee==="instanceColor"&&C.instanceColor&&(ce=C.instanceColor));let Te={};Te.attribute=ce,ce&&ce.data&&(Te.data=ce.data),Q[Ee]=Te,le++}c.attributes=Q,c.attributesNum=le,c.index=Y}function y(){let C=c.newAttributes;for(let B=0,G=C.length;B<G;B++)C[B]=0}function b(C){I(C,0)}function I(C,B){let G=c.newAttributes,Y=c.enabledAttributes,Q=c.attributeDivisors;G[C]=1,Y[C]===0&&(n.enableVertexAttribArray(C),Y[C]=1),Q[C]!==B&&((i.isWebGL2?n:e.get("ANGLE_instanced_arrays"))[i.isWebGL2?"vertexAttribDivisor":"vertexAttribDivisorANGLE"](C,B),Q[C]=B)}function A(){let C=c.newAttributes,B=c.enabledAttributes;for(let G=0,Y=B.length;G<Y;G++)B[G]!==C[G]&&(n.disableVertexAttribArray(G),B[G]=0)}function T(C,B,G,Y,Q,j,le){le===!0?n.vertexAttribIPointer(C,B,G,Q,j):n.vertexAttribPointer(C,B,G,Y,Q,j)}function z(C,B,G,Y){if(i.isWebGL2===!1&&(C.isInstancedMesh||Y.isInstancedBufferGeometry)&&e.get("ANGLE_instanced_arrays")===null)return;y();let Q=Y.attributes,j=G.getAttributes(),le=B.defaultAttributeValues;for(let he in j){let Ee=j[he];if(Ee.location>=0){let K=Q[he];if(K===void 0&&(he==="instanceMatrix"&&C.instanceMatrix&&(K=C.instanceMatrix),he==="instanceColor"&&C.instanceColor&&(K=C.instanceColor)),K!==void 0){let ce=K.normalized,Te=K.itemSize,De=t.get(K);if(De===void 0)continue;let Ce=De.buffer,Be=De.type,Xe=De.bytesPerElement,Ie=i.isWebGL2===!0&&(Be===n.INT||Be===n.UNSIGNED_INT||K.gpuType===Ed);if(K.isInterleavedBufferAttribute){let qe=K.data,O=qe.stride,ge=K.offset;if(qe.isInstancedInterleavedBuffer){for(let ee=0;ee<Ee.locationSize;ee++)I(Ee.location+ee,qe.meshPerAttribute);C.isInstancedMesh!==!0&&Y._maxInstanceCount===void 0&&(Y._maxInstanceCount=qe.meshPerAttribute*qe.count)}else for(let ee=0;ee<Ee.locationSize;ee++)b(Ee.location+ee);n.bindBuffer(n.ARRAY_BUFFER,Ce);for(let ee=0;ee<Ee.locationSize;ee++)T(Ee.location+ee,Te/Ee.locationSize,Be,ce,O*Xe,(ge+Te/Ee.locationSize*ee)*Xe,Ie)}else{if(K.isInstancedBufferAttribute){for(let qe=0;qe<Ee.locationSize;qe++)I(Ee.location+qe,K.meshPerAttribute);C.isInstancedMesh!==!0&&Y._maxInstanceCount===void 0&&(Y._maxInstanceCount=K.meshPerAttribute*K.count)}else for(let qe=0;qe<Ee.locationSize;qe++)b(Ee.location+qe);n.bindBuffer(n.ARRAY_BUFFER,Ce);for(let qe=0;qe<Ee.locationSize;qe++)T(Ee.location+qe,Te/Ee.locationSize,Be,ce,Te*Xe,Te/Ee.locationSize*qe*Xe,Ie)}}else if(le!==void 0){let ce=le[he];if(ce!==void 0)switch(ce.length){case 2:n.vertexAttrib2fv(Ee.location,ce);break;case 3:n.vertexAttrib3fv(Ee.location,ce);break;case 4:n.vertexAttrib4fv(Ee.location,ce);break;default:n.vertexAttrib1fv(Ee.location,ce)}}}}A()}function E(){N();for(let C in a){let B=a[C];for(let G in B){let Y=B[G];for(let Q in Y)m(Y[Q].object),delete Y[Q];delete B[G]}delete a[C]}}function v(C){if(a[C.id]===void 0)return;let B=a[C.id];for(let G in B){let Y=B[G];for(let Q in Y)m(Y[Q].object),delete Y[Q];delete B[G]}delete a[C.id]}function L(C){for(let B in a){let G=a[B];if(G[C.id]===void 0)continue;let Y=G[C.id];for(let Q in Y)m(Y[Q].object),delete Y[Q];delete G[C.id]}}function N(){W(),h=!0,c!==l&&(c=l,d(c.object))}function W(){l.geometry=null,l.program=null,l.wireframe=!1}return{setup:f,reset:N,resetDefaultState:W,dispose:E,releaseStatesOfGeometry:v,releaseStatesOfProgram:L,initAttributes:y,enableAttribute:b,disableUnusedAttributes:A}}function b_(n,e,t,i){let s=i.isWebGL2,r;function o(h){r=h}function a(h,f){n.drawArrays(r,h,f),t.update(f,r,1)}function l(h,f,u){if(u===0)return;let d,m;if(s)d=n,m="drawArraysInstanced";else if(d=e.get("ANGLE_instanced_arrays"),m="drawArraysInstancedANGLE",d===null){console.error("THREE.WebGLBufferRenderer: using THREE.InstancedBufferGeometry but hardware does not support extension ANGLE_instanced_arrays.");return}d[m](r,h,f,u),t.update(f,r,u)}function c(h,f,u){if(u===0)return;let d=e.get("WEBGL_multi_draw");if(d===null)for(let m=0;m<u;m++)this.render(h[m],f[m]);else{d.multiDrawArraysWEBGL(r,h,0,f,0,u);let m=0;for(let _=0;_<u;_++)m+=f[_];t.update(m,r,1)}}this.setMode=o,this.render=a,this.renderInstances=l,this.renderMultiDraw=c}function M_(n,e,t){let i;function s(){if(i!==void 0)return i;if(e.has("EXT_texture_filter_anisotropic")===!0){let T=e.get("EXT_texture_filter_anisotropic");i=n.getParameter(T.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else i=0;return i}function r(T){if(T==="highp"){if(n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.HIGH_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.HIGH_FLOAT).precision>0)return"highp";T="mediump"}return T==="mediump"&&n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.MEDIUM_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let o=typeof WebGL2RenderingContext<"u"&&n.constructor.name==="WebGL2RenderingContext",a=t.precision!==void 0?t.precision:"highp",l=r(a);l!==a&&(console.warn("THREE.WebGLRenderer:",a,"not supported, using",l,"instead."),a=l);let c=o||e.has("WEBGL_draw_buffers"),h=t.logarithmicDepthBuffer===!0,f=n.getParameter(n.MAX_TEXTURE_IMAGE_UNITS),u=n.getParameter(n.MAX_VERTEX_TEXTURE_IMAGE_UNITS),d=n.getParameter(n.MAX_TEXTURE_SIZE),m=n.getParameter(n.MAX_CUBE_MAP_TEXTURE_SIZE),_=n.getParameter(n.MAX_VERTEX_ATTRIBS),p=n.getParameter(n.MAX_VERTEX_UNIFORM_VECTORS),g=n.getParameter(n.MAX_VARYING_VECTORS),M=n.getParameter(n.MAX_FRAGMENT_UNIFORM_VECTORS),y=u>0,b=o||e.has("OES_texture_float"),I=y&&b,A=o?n.getParameter(n.MAX_SAMPLES):0;return{isWebGL2:o,drawBuffers:c,getMaxAnisotropy:s,getMaxPrecision:r,precision:a,logarithmicDepthBuffer:h,maxTextures:f,maxVertexTextures:u,maxTextureSize:d,maxCubemapSize:m,maxAttributes:_,maxVertexUniforms:p,maxVaryings:g,maxFragmentUniforms:M,vertexTextures:y,floatFragmentTextures:b,floatVertexTextures:I,maxSamples:A}}function E_(n){let e=this,t=null,i=0,s=!1,r=!1,o=new Ln,a=new ht,l={value:null,needsUpdate:!1};this.uniform=l,this.numPlanes=0,this.numIntersection=0,this.init=function(f,u){let d=f.length!==0||u||i!==0||s;return s=u,i=f.length,d},this.beginShadows=function(){r=!0,h(null)},this.endShadows=function(){r=!1},this.setGlobalState=function(f,u){t=h(f,u,0)},this.setState=function(f,u,d){let m=f.clippingPlanes,_=f.clipIntersection,p=f.clipShadows,g=n.get(f);if(!s||m===null||m.length===0||r&&!p)r?h(null):c();else{let M=r?0:i,y=M*4,b=g.clippingState||null;l.value=b,b=h(m,u,y,d);for(let I=0;I!==y;++I)b[I]=t[I];g.clippingState=b,this.numIntersection=_?this.numPlanes:0,this.numPlanes+=M}};function c(){l.value!==t&&(l.value=t,l.needsUpdate=i>0),e.numPlanes=i,e.numIntersection=0}function h(f,u,d,m){let _=f!==null?f.length:0,p=null;if(_!==0){if(p=l.value,m!==!0||p===null){let g=d+_*4,M=u.matrixWorldInverse;a.getNormalMatrix(M),(p===null||p.length<g)&&(p=new Float32Array(g));for(let y=0,b=d;y!==_;++y,b+=4)o.copy(f[y]).applyMatrix4(M,a),o.normal.toArray(p,b),p[b+3]=o.constant}l.value=p,l.needsUpdate=!0}return e.numPlanes=_,e.numIntersection=0,p}}function S_(n){let e=new WeakMap;function t(o,a){return a===Vc?o.mapping=mr:a===Gc&&(o.mapping=gr),o}function i(o){if(o&&o.isTexture){let a=o.mapping;if(a===Vc||a===Gc)if(e.has(o)){let l=e.get(o).texture;return t(l,o.mapping)}else{let l=o.image;if(l&&l.height>0){let c=new $c(l.height/2);return c.fromEquirectangularTexture(n,o),e.set(o,c),o.addEventListener("dispose",s),t(c.texture,o.mapping)}else return null}}return o}function s(o){let a=o.target;a.removeEventListener("dispose",s);let l=e.get(a);l!==void 0&&(e.delete(a),l.dispose())}function r(){e=new WeakMap}return{get:i,dispose:r}}var xr=class extends Wa{constructor(e=-1,t=1,i=1,s=-1,r=.1,o=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=i,this.bottom=s,this.near=r,this.far=o,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,i,s,r,o){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),i=(this.right+this.left)/2,s=(this.top+this.bottom)/2,r=i-e,o=i+e,a=s+t,l=s-t;if(this.view!==null&&this.view.enabled){let c=(this.right-this.left)/this.view.fullWidth/this.zoom,h=(this.top-this.bottom)/this.view.fullHeight/this.zoom;r+=c*this.view.offsetX,o=r+c*this.view.width,a-=h*this.view.offsetY,l=a-h*this.view.height}this.projectionMatrix.makeOrthographic(r,o,a,l,this.near,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}},hr=4,kf=[.125,.215,.35,.446,.526,.582],bs=20,Rc=new xr,Bf=new me,Cc=null,Pc=0,Ic=0,vs=(1+Math.sqrt(5))/2,rr=1/vs,Hf=[new x(1,1,1),new x(-1,1,1),new x(1,1,-1),new x(-1,1,-1),new x(0,vs,rr),new x(0,vs,-rr),new x(rr,0,vs),new x(-rr,0,vs),new x(vs,rr,0),new x(-vs,rr,0)],br=class{constructor(e){this._renderer=e,this._pingPongRenderTarget=null,this._lodMax=0,this._cubeSize=0,this._lodPlanes=[],this._sizeLods=[],this._sigmas=[],this._blurMaterial=null,this._cubemapMaterial=null,this._equirectMaterial=null,this._compileMaterial(this._blurMaterial)}fromScene(e,t=0,i=.1,s=100){Cc=this._renderer.getRenderTarget(),Pc=this._renderer.getActiveCubeFace(),Ic=this._renderer.getActiveMipmapLevel(),this._setSize(256);let r=this._allocateTargets();return r.depthBuffer=!0,this._sceneToCubeUV(e,i,s,r),t>0&&this._blur(r,0,0,t),this._applyPMREM(r),this._cleanup(r),r}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=Wf(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=Gf(),this._compileMaterial(this._equirectMaterial))}dispose(){this._dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose()}_setSize(e){this._lodMax=Math.floor(Math.log2(e)),this._cubeSize=Math.pow(2,this._lodMax)}_dispose(){this._blurMaterial!==null&&this._blurMaterial.dispose(),this._pingPongRenderTarget!==null&&this._pingPongRenderTarget.dispose();for(let e=0;e<this._lodPlanes.length;e++)this._lodPlanes[e].dispose()}_cleanup(e){this._renderer.setRenderTarget(Cc,Pc,Ic),e.scissorTest=!1,xa(e,0,0,e.width,e.height)}_fromTexture(e,t){e.mapping===mr||e.mapping===gr?this._setSize(e.image.length===0?16:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4),Cc=this._renderer.getRenderTarget(),Pc=this._renderer.getActiveCubeFace(),Ic=this._renderer.getActiveMipmapLevel();let i=t||this._allocateTargets();return this._textureToCubeUV(e,i),this._applyPMREM(i),this._cleanup(i),i}_allocateTargets(){let e=3*Math.max(this._cubeSize,112),t=4*this._cubeSize,i={magFilter:Hn,minFilter:Hn,generateMipmaps:!1,type:Dn,format:ni,colorSpace:Ii,depthBuffer:!1},s=Vf(e,t,i);if(this._pingPongRenderTarget===null||this._pingPongRenderTarget.width!==e||this._pingPongRenderTarget.height!==t){this._pingPongRenderTarget!==null&&this._dispose(),this._pingPongRenderTarget=Vf(e,t,i);let{_lodMax:r}=this;({sizeLods:this._sizeLods,lodPlanes:this._lodPlanes,sigmas:this._sigmas}=T_(r)),this._blurMaterial=w_(r,e,t)}return s}_compileMaterial(e){let t=new tt(this._lodPlanes[0],e);this._renderer.compile(t,Rc)}_sceneToCubeUV(e,t,i,s){let a=new dn(90,1,t,i),l=[1,-1,1,1,1,1],c=[1,1,1,-1,-1,-1],h=this._renderer,f=h.autoClear,u=h.toneMapping;h.getClearColor(Bf),h.toneMapping=ji,h.autoClear=!1;let d=new Xt({name:"PMREM.Background",side:Yt,depthWrite:!1,depthTest:!1}),m=new tt(new Gn,d),_=!1,p=e.background;p?p.isColor&&(d.color.copy(p),e.background=null,_=!0):(d.color.copy(Bf),_=!0);for(let g=0;g<6;g++){let M=g%3;M===0?(a.up.set(0,l[g],0),a.lookAt(c[g],0,0)):M===1?(a.up.set(0,0,l[g]),a.lookAt(0,c[g],0)):(a.up.set(0,l[g],0),a.lookAt(0,0,c[g]));let y=this._cubeSize;xa(s,M*y,g>2?y:0,y,y),h.setRenderTarget(s),_&&h.render(m,a),h.render(e,a)}m.geometry.dispose(),m.material.dispose(),h.toneMapping=u,h.autoClear=f,e.background=p}_textureToCubeUV(e,t){let i=this._renderer,s=e.mapping===mr||e.mapping===gr;s?(this._cubemapMaterial===null&&(this._cubemapMaterial=Wf()),this._cubemapMaterial.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):this._equirectMaterial===null&&(this._equirectMaterial=Gf());let r=s?this._cubemapMaterial:this._equirectMaterial,o=new tt(this._lodPlanes[0],r),a=r.uniforms;a.envMap.value=e;let l=this._cubeSize;xa(t,0,0,3*l,2*l),i.setRenderTarget(t),i.render(o,Rc)}_applyPMREM(e){let t=this._renderer,i=t.autoClear;t.autoClear=!1;for(let s=1;s<this._lodPlanes.length;s++){let r=Math.sqrt(this._sigmas[s]*this._sigmas[s]-this._sigmas[s-1]*this._sigmas[s-1]),o=Hf[(s-1)%Hf.length];this._blur(e,s-1,s,r,o)}t.autoClear=i}_blur(e,t,i,s,r){let o=this._pingPongRenderTarget;this._halfBlur(e,o,t,i,s,"latitudinal",r),this._halfBlur(o,e,i,i,s,"longitudinal",r)}_halfBlur(e,t,i,s,r,o,a){let l=this._renderer,c=this._blurMaterial;o!=="latitudinal"&&o!=="longitudinal"&&console.error("blur direction must be either latitudinal or longitudinal!");let h=3,f=new tt(this._lodPlanes[s],c),u=c.uniforms,d=this._sizeLods[i]-1,m=isFinite(r)?Math.PI/(2*d):2*Math.PI/(2*bs-1),_=r/m,p=isFinite(r)?1+Math.floor(h*_):bs;p>bs&&console.warn(`sigmaRadians, ${r}, is too large and will clip, as it requested ${p} samples when the maximum is set to ${bs}`);let g=[],M=0;for(let T=0;T<bs;++T){let z=T/_,E=Math.exp(-z*z/2);g.push(E),T===0?M+=E:T<p&&(M+=2*E)}for(let T=0;T<g.length;T++)g[T]=g[T]/M;u.envMap.value=e.texture,u.samples.value=p,u.weights.value=g,u.latitudinal.value=o==="latitudinal",a&&(u.poleAxis.value=a);let{_lodMax:y}=this;u.dTheta.value=m,u.mipInt.value=y-i;let b=this._sizeLods[s],I=3*b*(s>y-hr?s-y+hr:0),A=4*(this._cubeSize-b);xa(t,I,A,3*b,2*b),l.setRenderTarget(t),l.render(f,Rc)}};function T_(n){let e=[],t=[],i=[],s=n,r=n-hr+1+kf.length;for(let o=0;o<r;o++){let a=Math.pow(2,s);t.push(a);let l=1/a;o>n-hr?l=kf[o-n+hr-1]:o===0&&(l=0),i.push(l);let c=1/(a-2),h=-c,f=1+c,u=[h,h,f,h,f,f,h,h,f,f,h,f],d=6,m=6,_=3,p=2,g=1,M=new Float32Array(_*m*d),y=new Float32Array(p*m*d),b=new Float32Array(g*m*d);for(let A=0;A<d;A++){let T=A%3*2/3-1,z=A>2?0:-1,E=[T,z,0,T+2/3,z,0,T+2/3,z+1,0,T,z,0,T+2/3,z+1,0,T,z+1,0];M.set(E,_*m*A),y.set(u,p*m*A);let v=[A,A,A,A,A,A];b.set(v,g*m*A)}let I=new Pt;I.setAttribute("position",new pn(M,_)),I.setAttribute("uv",new pn(y,p)),I.setAttribute("faceIndex",new pn(b,g)),e.push(I),s>hr&&s--}return{lodPlanes:e,sizeLods:t,sigmas:i}}function Vf(n,e,t){let i=new sn(n,e,t);return i.texture.mapping=ll,i.texture.name="PMREM.cubeUv",i.scissorTest=!0,i}function xa(n,e,t,i,s){n.viewport.set(e,t,i,s),n.scissor.set(e,t,i,s)}function w_(n,e,t){let i=new Float32Array(bs),s=new x(0,1,0);return new qt({name:"SphericalGaussianBlur",defines:{n:bs,CUBEUV_TEXEL_WIDTH:1/e,CUBEUV_TEXEL_HEIGHT:1/t,CUBEUV_MAX_MIP:`${n}.0`},uniforms:{envMap:{value:null},samples:{value:1},weights:{value:i},latitudinal:{value:!1},dTheta:{value:0},mipInt:{value:0},poleAxis:{value:s}},vertexShader:kh(),fragmentShader:`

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
		`,blending:ui,depthTest:!1,depthWrite:!1})}function Gf(){return new qt({name:"EquirectangularToCubeUV",uniforms:{envMap:{value:null}},vertexShader:kh(),fragmentShader:`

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
		`,blending:ui,depthTest:!1,depthWrite:!1})}function Wf(){return new qt({name:"CubemapToCubeUV",uniforms:{envMap:{value:null},flipEnvMap:{value:-1}},vertexShader:kh(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			uniform float flipEnvMap;

			varying vec3 vOutputDirection;

			uniform samplerCube envMap;

			void main() {

				gl_FragColor = textureCube( envMap, vec3( flipEnvMap * vOutputDirection.x, vOutputDirection.yz ) );

			}
		`,blending:ui,depthTest:!1,depthWrite:!1})}function kh(){return`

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
	`}function A_(n){let e=new WeakMap,t=null;function i(a){if(a&&a.isTexture){let l=a.mapping,c=l===Vc||l===Gc,h=l===mr||l===gr;if(c||h)if(a.isRenderTargetTexture&&a.needsPMREMUpdate===!0){a.needsPMREMUpdate=!1;let f=e.get(a);return t===null&&(t=new br(n)),f=c?t.fromEquirectangular(a,f):t.fromCubemap(a,f),e.set(a,f),f.texture}else{if(e.has(a))return e.get(a).texture;{let f=a.image;if(c&&f&&f.height>0||h&&f&&s(f)){t===null&&(t=new br(n));let u=c?t.fromEquirectangular(a):t.fromCubemap(a);return e.set(a,u),a.addEventListener("dispose",r),u.texture}else return null}}}return a}function s(a){let l=0,c=6;for(let h=0;h<c;h++)a[h]!==void 0&&l++;return l===c}function r(a){let l=a.target;l.removeEventListener("dispose",r);let c=e.get(l);c!==void 0&&(e.delete(l),c.dispose())}function o(){e=new WeakMap,t!==null&&(t.dispose(),t=null)}return{get:i,dispose:o}}function R_(n){let e={};function t(i){if(e[i]!==void 0)return e[i];let s;switch(i){case"WEBGL_depth_texture":s=n.getExtension("WEBGL_depth_texture")||n.getExtension("MOZ_WEBGL_depth_texture")||n.getExtension("WEBKIT_WEBGL_depth_texture");break;case"EXT_texture_filter_anisotropic":s=n.getExtension("EXT_texture_filter_anisotropic")||n.getExtension("MOZ_EXT_texture_filter_anisotropic")||n.getExtension("WEBKIT_EXT_texture_filter_anisotropic");break;case"WEBGL_compressed_texture_s3tc":s=n.getExtension("WEBGL_compressed_texture_s3tc")||n.getExtension("MOZ_WEBGL_compressed_texture_s3tc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_s3tc");break;case"WEBGL_compressed_texture_pvrtc":s=n.getExtension("WEBGL_compressed_texture_pvrtc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_pvrtc");break;default:s=n.getExtension(i)}return e[i]=s,s}return{has:function(i){return t(i)!==null},init:function(i){i.isWebGL2?(t("EXT_color_buffer_float"),t("WEBGL_clip_cull_distance")):(t("WEBGL_depth_texture"),t("OES_texture_float"),t("OES_texture_half_float"),t("OES_texture_half_float_linear"),t("OES_standard_derivatives"),t("OES_element_index_uint"),t("OES_vertex_array_object"),t("ANGLE_instanced_arrays")),t("OES_texture_float_linear"),t("EXT_color_buffer_half_float"),t("WEBGL_multisampled_render_to_texture")},get:function(i){let s=t(i);return s===null&&console.warn("THREE.WebGLRenderer: "+i+" extension not supported."),s}}}function C_(n,e,t,i){let s={},r=new WeakMap;function o(f){let u=f.target;u.index!==null&&e.remove(u.index);for(let m in u.attributes)e.remove(u.attributes[m]);for(let m in u.morphAttributes){let _=u.morphAttributes[m];for(let p=0,g=_.length;p<g;p++)e.remove(_[p])}u.removeEventListener("dispose",o),delete s[u.id];let d=r.get(u);d&&(e.remove(d),r.delete(u)),i.releaseStatesOfGeometry(u),u.isInstancedBufferGeometry===!0&&delete u._maxInstanceCount,t.memory.geometries--}function a(f,u){return s[u.id]===!0||(u.addEventListener("dispose",o),s[u.id]=!0,t.memory.geometries++),u}function l(f){let u=f.attributes;for(let m in u)e.update(u[m],n.ARRAY_BUFFER);let d=f.morphAttributes;for(let m in d){let _=d[m];for(let p=0,g=_.length;p<g;p++)e.update(_[p],n.ARRAY_BUFFER)}}function c(f){let u=[],d=f.index,m=f.attributes.position,_=0;if(d!==null){let M=d.array;_=d.version;for(let y=0,b=M.length;y<b;y+=3){let I=M[y+0],A=M[y+1],T=M[y+2];u.push(I,A,A,T,T,I)}}else if(m!==void 0){let M=m.array;_=m.version;for(let y=0,b=M.length/3-1;y<b;y+=3){let I=y+0,A=y+1,T=y+2;u.push(I,A,A,T,T,I)}}else return;let p=new(Dd(u)?Ga:Va)(u,1);p.version=_;let g=r.get(f);g&&e.remove(g),r.set(f,p)}function h(f){let u=r.get(f);if(u){let d=f.index;d!==null&&u.version<d.version&&c(f)}else c(f);return r.get(f)}return{get:a,update:l,getWireframeAttribute:h}}function P_(n,e,t,i){let s=i.isWebGL2,r;function o(d){r=d}let a,l;function c(d){a=d.type,l=d.bytesPerElement}function h(d,m){n.drawElements(r,m,a,d*l),t.update(m,r,1)}function f(d,m,_){if(_===0)return;let p,g;if(s)p=n,g="drawElementsInstanced";else if(p=e.get("ANGLE_instanced_arrays"),g="drawElementsInstancedANGLE",p===null){console.error("THREE.WebGLIndexedBufferRenderer: using THREE.InstancedBufferGeometry but hardware does not support extension ANGLE_instanced_arrays.");return}p[g](r,m,a,d*l,_),t.update(m,r,_)}function u(d,m,_){if(_===0)return;let p=e.get("WEBGL_multi_draw");if(p===null)for(let g=0;g<_;g++)this.render(d[g]/l,m[g]);else{p.multiDrawElementsWEBGL(r,m,0,a,d,0,_);let g=0;for(let M=0;M<_;M++)g+=m[M];t.update(g,r,1)}}this.setMode=o,this.setIndex=c,this.render=h,this.renderInstances=f,this.renderMultiDraw=u}function I_(n){let e={geometries:0,textures:0},t={frame:0,calls:0,triangles:0,points:0,lines:0};function i(r,o,a){switch(t.calls++,o){case n.TRIANGLES:t.triangles+=a*(r/3);break;case n.LINES:t.lines+=a*(r/2);break;case n.LINE_STRIP:t.lines+=a*(r-1);break;case n.LINE_LOOP:t.lines+=a*r;break;case n.POINTS:t.points+=a*r;break;default:console.error("THREE.WebGLInfo: Unknown draw mode:",o);break}}function s(){t.calls=0,t.triangles=0,t.points=0,t.lines=0}return{memory:e,render:t,programs:null,autoReset:!0,reset:s,update:i}}function L_(n,e){return n[0]-e[0]}function D_(n,e){return Math.abs(e[1])-Math.abs(n[1])}function U_(n,e,t){let i={},s=new Float32Array(8),r=new WeakMap,o=new Ut,a=[];for(let c=0;c<8;c++)a[c]=[c,0];function l(c,h,f){let u=c.morphTargetInfluences;if(e.isWebGL2===!0){let d=h.morphAttributes.position||h.morphAttributes.normal||h.morphAttributes.color,m=d!==void 0?d.length:0,_=r.get(h);if(_===void 0||_.count!==m){let C=function(){N.dispose(),r.delete(h),h.removeEventListener("dispose",C)};_!==void 0&&_.texture.dispose();let M=h.morphAttributes.position!==void 0,y=h.morphAttributes.normal!==void 0,b=h.morphAttributes.color!==void 0,I=h.morphAttributes.position||[],A=h.morphAttributes.normal||[],T=h.morphAttributes.color||[],z=0;M===!0&&(z=1),y===!0&&(z=2),b===!0&&(z=3);let E=h.attributes.position.count*z,v=1;E>e.maxTextureSize&&(v=Math.ceil(E/e.maxTextureSize),E=e.maxTextureSize);let L=new Float32Array(E*v*4*m),N=new Ba(L,E,v,m);N.type=Ji,N.needsUpdate=!0;let W=z*4;for(let B=0;B<m;B++){let G=I[B],Y=A[B],Q=T[B],j=E*v*4*B;for(let le=0;le<G.count;le++){let he=le*W;M===!0&&(o.fromBufferAttribute(G,le),L[j+he+0]=o.x,L[j+he+1]=o.y,L[j+he+2]=o.z,L[j+he+3]=0),y===!0&&(o.fromBufferAttribute(Y,le),L[j+he+4]=o.x,L[j+he+5]=o.y,L[j+he+6]=o.z,L[j+he+7]=0),b===!0&&(o.fromBufferAttribute(Q,le),L[j+he+8]=o.x,L[j+he+9]=o.y,L[j+he+10]=o.z,L[j+he+11]=Q.itemSize===4?o.w:1)}}_={count:m,texture:N,size:new $(E,v)},r.set(h,_),h.addEventListener("dispose",C)}let p=0;for(let M=0;M<u.length;M++)p+=u[M];let g=h.morphTargetsRelative?1:1-p;f.getUniforms().setValue(n,"morphTargetBaseInfluence",g),f.getUniforms().setValue(n,"morphTargetInfluences",u),f.getUniforms().setValue(n,"morphTargetsTexture",_.texture,t),f.getUniforms().setValue(n,"morphTargetsTextureSize",_.size)}else{let d=u===void 0?0:u.length,m=i[h.id];if(m===void 0||m.length!==d){m=[];for(let y=0;y<d;y++)m[y]=[y,0];i[h.id]=m}for(let y=0;y<d;y++){let b=m[y];b[0]=y,b[1]=u[y]}m.sort(D_);for(let y=0;y<8;y++)y<d&&m[y][1]?(a[y][0]=m[y][0],a[y][1]=m[y][1]):(a[y][0]=Number.MAX_SAFE_INTEGER,a[y][1]=0);a.sort(L_);let _=h.morphAttributes.position,p=h.morphAttributes.normal,g=0;for(let y=0;y<8;y++){let b=a[y],I=b[0],A=b[1];I!==Number.MAX_SAFE_INTEGER&&A?(_&&h.getAttribute("morphTarget"+y)!==_[I]&&h.setAttribute("morphTarget"+y,_[I]),p&&h.getAttribute("morphNormal"+y)!==p[I]&&h.setAttribute("morphNormal"+y,p[I]),s[y]=A,g+=A):(_&&h.hasAttribute("morphTarget"+y)===!0&&h.deleteAttribute("morphTarget"+y),p&&h.hasAttribute("morphNormal"+y)===!0&&h.deleteAttribute("morphNormal"+y),s[y]=0)}let M=h.morphTargetsRelative?1:1-g;f.getUniforms().setValue(n,"morphTargetBaseInfluence",M),f.getUniforms().setValue(n,"morphTargetInfluences",s)}}return{update:l}}function N_(n,e,t,i){let s=new WeakMap;function r(l){let c=i.render.frame,h=l.geometry,f=e.get(l,h);if(s.get(f)!==c&&(e.update(f),s.set(f,c)),l.isInstancedMesh&&(l.hasEventListener("dispose",a)===!1&&l.addEventListener("dispose",a),s.get(l)!==c&&(t.update(l.instanceMatrix,n.ARRAY_BUFFER),l.instanceColor!==null&&t.update(l.instanceColor,n.ARRAY_BUFFER),s.set(l,c))),l.isSkinnedMesh){let u=l.skeleton;s.get(u)!==c&&(u.update(),s.set(u,c))}return f}function o(){s=new WeakMap}function a(l){let c=l.target;c.removeEventListener("dispose",a),t.remove(c.instanceMatrix),c.instanceColor!==null&&t.remove(c.instanceColor)}return{update:r,dispose:o}}var qa=class extends Vn{constructor(e,t,i,s,r,o,a,l,c,h){if(h=h!==void 0?h:Ss,h!==Ss&&h!==yr)throw new Error("DepthTexture format must be either THREE.DepthFormat or THREE.DepthStencilFormat");i===void 0&&h===Ss&&(i=Zi),i===void 0&&h===yr&&(i=Es),super(null,s,r,o,a,l,h,i,c),this.isDepthTexture=!0,this.image={width:e,height:t},this.magFilter=a!==void 0?a:bn,this.minFilter=l!==void 0?l:bn,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.compareFunction=e.compareFunction,this}toJSON(e){let t=super.toJSON(e);return this.compareFunction!==null&&(t.compareFunction=this.compareFunction),t}},zd=new Vn,Fd=new qa(1,1);Fd.compareFunction=Ld;var kd=new Ba,Bd=new Jc,Hd=new Xa,Xf=[],qf=[],Yf=new Float32Array(16),Zf=new Float32Array(9),Jf=new Float32Array(4);function Ar(n,e,t){let i=n[0];if(i<=0||i>0)return n;let s=e*t,r=Xf[s];if(r===void 0&&(r=new Float32Array(s),Xf[s]=r),e!==0){i.toArray(r,0);for(let o=1,a=0;o!==e;++o)a+=t,n[o].toArray(r,a)}return r}function Zt(n,e){if(n.length!==e.length)return!1;for(let t=0,i=n.length;t<i;t++)if(n[t]!==e[t])return!1;return!0}function Jt(n,e){for(let t=0,i=e.length;t<i;t++)n[t]=e[t]}function ul(n,e){let t=qf[e];t===void 0&&(t=new Int32Array(e),qf[e]=t);for(let i=0;i!==e;++i)t[i]=n.allocateTextureUnit();return t}function O_(n,e){let t=this.cache;t[0]!==e&&(n.uniform1f(this.addr,e),t[0]=e)}function z_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2f(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Zt(t,e))return;n.uniform2fv(this.addr,e),Jt(t,e)}}function F_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3f(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else if(e.r!==void 0)(t[0]!==e.r||t[1]!==e.g||t[2]!==e.b)&&(n.uniform3f(this.addr,e.r,e.g,e.b),t[0]=e.r,t[1]=e.g,t[2]=e.b);else{if(Zt(t,e))return;n.uniform3fv(this.addr,e),Jt(t,e)}}function k_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4f(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Zt(t,e))return;n.uniform4fv(this.addr,e),Jt(t,e)}}function B_(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Zt(t,e))return;n.uniformMatrix2fv(this.addr,!1,e),Jt(t,e)}else{if(Zt(t,i))return;Jf.set(i),n.uniformMatrix2fv(this.addr,!1,Jf),Jt(t,i)}}function H_(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Zt(t,e))return;n.uniformMatrix3fv(this.addr,!1,e),Jt(t,e)}else{if(Zt(t,i))return;Zf.set(i),n.uniformMatrix3fv(this.addr,!1,Zf),Jt(t,i)}}function V_(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Zt(t,e))return;n.uniformMatrix4fv(this.addr,!1,e),Jt(t,e)}else{if(Zt(t,i))return;Yf.set(i),n.uniformMatrix4fv(this.addr,!1,Yf),Jt(t,i)}}function G_(n,e){let t=this.cache;t[0]!==e&&(n.uniform1i(this.addr,e),t[0]=e)}function W_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2i(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Zt(t,e))return;n.uniform2iv(this.addr,e),Jt(t,e)}}function X_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3i(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Zt(t,e))return;n.uniform3iv(this.addr,e),Jt(t,e)}}function q_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4i(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Zt(t,e))return;n.uniform4iv(this.addr,e),Jt(t,e)}}function Y_(n,e){let t=this.cache;t[0]!==e&&(n.uniform1ui(this.addr,e),t[0]=e)}function Z_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2ui(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Zt(t,e))return;n.uniform2uiv(this.addr,e),Jt(t,e)}}function J_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3ui(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Zt(t,e))return;n.uniform3uiv(this.addr,e),Jt(t,e)}}function K_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4ui(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Zt(t,e))return;n.uniform4uiv(this.addr,e),Jt(t,e)}}function $_(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s);let r=this.type===n.SAMPLER_2D_SHADOW?Fd:zd;t.setTexture2D(e||r,s)}function j_(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture3D(e||Bd,s)}function Q_(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTextureCube(e||Hd,s)}function e1(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture2DArray(e||kd,s)}function t1(n){switch(n){case 5126:return O_;case 35664:return z_;case 35665:return F_;case 35666:return k_;case 35674:return B_;case 35675:return H_;case 35676:return V_;case 5124:case 35670:return G_;case 35667:case 35671:return W_;case 35668:case 35672:return X_;case 35669:case 35673:return q_;case 5125:return Y_;case 36294:return Z_;case 36295:return J_;case 36296:return K_;case 35678:case 36198:case 36298:case 36306:case 35682:return $_;case 35679:case 36299:case 36307:return j_;case 35680:case 36300:case 36308:case 36293:return Q_;case 36289:case 36303:case 36311:case 36292:return e1}}function n1(n,e){n.uniform1fv(this.addr,e)}function i1(n,e){let t=Ar(e,this.size,2);n.uniform2fv(this.addr,t)}function s1(n,e){let t=Ar(e,this.size,3);n.uniform3fv(this.addr,t)}function r1(n,e){let t=Ar(e,this.size,4);n.uniform4fv(this.addr,t)}function o1(n,e){let t=Ar(e,this.size,4);n.uniformMatrix2fv(this.addr,!1,t)}function a1(n,e){let t=Ar(e,this.size,9);n.uniformMatrix3fv(this.addr,!1,t)}function l1(n,e){let t=Ar(e,this.size,16);n.uniformMatrix4fv(this.addr,!1,t)}function c1(n,e){n.uniform1iv(this.addr,e)}function h1(n,e){n.uniform2iv(this.addr,e)}function u1(n,e){n.uniform3iv(this.addr,e)}function f1(n,e){n.uniform4iv(this.addr,e)}function d1(n,e){n.uniform1uiv(this.addr,e)}function p1(n,e){n.uniform2uiv(this.addr,e)}function m1(n,e){n.uniform3uiv(this.addr,e)}function g1(n,e){n.uniform4uiv(this.addr,e)}function y1(n,e,t){let i=this.cache,s=e.length,r=ul(t,s);Zt(i,r)||(n.uniform1iv(this.addr,r),Jt(i,r));for(let o=0;o!==s;++o)t.setTexture2D(e[o]||zd,r[o])}function _1(n,e,t){let i=this.cache,s=e.length,r=ul(t,s);Zt(i,r)||(n.uniform1iv(this.addr,r),Jt(i,r));for(let o=0;o!==s;++o)t.setTexture3D(e[o]||Bd,r[o])}function v1(n,e,t){let i=this.cache,s=e.length,r=ul(t,s);Zt(i,r)||(n.uniform1iv(this.addr,r),Jt(i,r));for(let o=0;o!==s;++o)t.setTextureCube(e[o]||Hd,r[o])}function x1(n,e,t){let i=this.cache,s=e.length,r=ul(t,s);Zt(i,r)||(n.uniform1iv(this.addr,r),Jt(i,r));for(let o=0;o!==s;++o)t.setTexture2DArray(e[o]||kd,r[o])}function b1(n){switch(n){case 5126:return n1;case 35664:return i1;case 35665:return s1;case 35666:return r1;case 35674:return o1;case 35675:return a1;case 35676:return l1;case 5124:case 35670:return c1;case 35667:case 35671:return h1;case 35668:case 35672:return u1;case 35669:case 35673:return f1;case 5125:return d1;case 36294:return p1;case 36295:return m1;case 36296:return g1;case 35678:case 36198:case 36298:case 36306:case 35682:return y1;case 35679:case 36299:case 36307:return _1;case 35680:case 36300:case 36308:case 36293:return v1;case 36289:case 36303:case 36311:case 36292:return x1}}var jc=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.setValue=t1(t.type)}},Qc=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=b1(t.type)}},eh=class{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,i){let s=this.seq;for(let r=0,o=s.length;r!==o;++r){let a=s[r];a.setValue(e,t[a.id],i)}}},Lc=/(\w+)(\])?(\[|\.)?/g;function Kf(n,e){n.seq.push(e),n.map[e.id]=e}function M1(n,e,t){let i=n.name,s=i.length;for(Lc.lastIndex=0;;){let r=Lc.exec(i),o=Lc.lastIndex,a=r[1],l=r[2]==="]",c=r[3];if(l&&(a=a|0),c===void 0||c==="["&&o+2===s){Kf(t,c===void 0?new jc(a,n,e):new Qc(a,n,e));break}else{let f=t.map[a];f===void 0&&(f=new eh(a),Kf(t,f)),t=f}}}var pr=class{constructor(e,t){this.seq=[],this.map={};let i=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let s=0;s<i;++s){let r=e.getActiveUniform(t,s),o=e.getUniformLocation(t,r.name);M1(r,o,this)}}setValue(e,t,i,s){let r=this.map[t];r!==void 0&&r.setValue(e,i,s)}setOptional(e,t,i){let s=t[i];s!==void 0&&this.setValue(e,i,s)}static upload(e,t,i,s){for(let r=0,o=t.length;r!==o;++r){let a=t[r],l=i[a.id];l.needsUpdate!==!1&&a.setValue(e,l.value,s)}}static seqWithValue(e,t){let i=[];for(let s=0,r=e.length;s!==r;++s){let o=e[s];o.id in t&&i.push(o)}return i}};function $f(n,e,t){let i=n.createShader(e);return n.shaderSource(i,t),n.compileShader(i),i}var E1=37297,S1=0;function T1(n,e){let t=n.split(`
`),i=[],s=Math.max(e-6,0),r=Math.min(e+6,t.length);for(let o=s;o<r;o++){let a=o+1;i.push(`${a===e?">":" "} ${a}: ${t[o]}`)}return i.join(`
`)}function w1(n){let e=yt.getPrimaries(yt.workingColorSpace),t=yt.getPrimaries(n),i;switch(e===t?i="":e===Ua&&t===Da?i="LinearDisplayP3ToLinearSRGB":e===Da&&t===Ua&&(i="LinearSRGBToLinearDisplayP3"),n){case Ii:case cl:return[i,"LinearTransferOETF"];case kt:case zh:return[i,"sRGBTransferOETF"];default:return console.warn("THREE.WebGLProgram: Unsupported color space:",n),[i,"LinearTransferOETF"]}}function jf(n,e,t){let i=n.getShaderParameter(e,n.COMPILE_STATUS),s=n.getShaderInfoLog(e).trim();if(i&&s==="")return"";let r=/ERROR: 0:(\d+)/.exec(s);if(r){let o=parseInt(r[1]);return t.toUpperCase()+`

`+s+`

`+T1(n.getShaderSource(e),o)}else return s}function A1(n,e){let t=w1(e);return`vec4 ${n}( vec4 value ) { return ${t[0]}( ${t[1]}( value ) ); }`}function R1(n,e){let t;switch(e){case Lh:t="Linear";break;case Dh:t="Reinhard";break;case Uh:t="OptimizedCineon";break;case wo:t="ACESFilmic";break;case Nh:t="AgX";break;case k0:t="Custom";break;default:console.warn("THREE.WebGLProgram: Unsupported toneMapping:",e),t="Linear"}return"vec3 "+n+"( vec3 color ) { return "+t+"ToneMapping( color ); }"}function C1(n){return[n.extensionDerivatives||n.envMapCubeUVHeight||n.bumpMap||n.normalMapTangentSpace||n.clearcoatNormalMap||n.flatShading||n.shaderID==="physical"?"#extension GL_OES_standard_derivatives : enable":"",(n.extensionFragDepth||n.logarithmicDepthBuffer)&&n.rendererExtensionFragDepth?"#extension GL_EXT_frag_depth : enable":"",n.extensionDrawBuffers&&n.rendererExtensionDrawBuffers?"#extension GL_EXT_draw_buffers : require":"",(n.extensionShaderTextureLOD||n.envMap||n.transmission)&&n.rendererExtensionShaderTextureLod?"#extension GL_EXT_shader_texture_lod : enable":""].filter(ur).join(`
`)}function P1(n){return[n.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":""].filter(ur).join(`
`)}function I1(n){let e=[];for(let t in n){let i=n[t];i!==!1&&e.push("#define "+t+" "+i)}return e.join(`
`)}function L1(n,e){let t={},i=n.getProgramParameter(e,n.ACTIVE_ATTRIBUTES);for(let s=0;s<i;s++){let r=n.getActiveAttrib(e,s),o=r.name,a=1;r.type===n.FLOAT_MAT2&&(a=2),r.type===n.FLOAT_MAT3&&(a=3),r.type===n.FLOAT_MAT4&&(a=4),t[o]={type:r.type,location:n.getAttribLocation(e,o),locationSize:a}}return t}function ur(n){return n!==""}function Qf(n,e){let t=e.numSpotLightShadows+e.numSpotLightMaps-e.numSpotLightShadowsWithMaps;return n.replace(/NUM_DIR_LIGHTS/g,e.numDirLights).replace(/NUM_SPOT_LIGHTS/g,e.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,e.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,t).replace(/NUM_RECT_AREA_LIGHTS/g,e.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,e.numPointLights).replace(/NUM_HEMI_LIGHTS/g,e.numHemiLights).replace(/NUM_DIR_LIGHT_SHADOWS/g,e.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,e.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,e.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,e.numPointLightShadows)}function ed(n,e){return n.replace(/NUM_CLIPPING_PLANES/g,e.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,e.numClippingPlanes-e.numClipIntersection)}var D1=/^[ \t]*#include +<([\w\d./]+)>/gm;function th(n){return n.replace(D1,N1)}var U1=new Map([["encodings_fragment","colorspace_fragment"],["encodings_pars_fragment","colorspace_pars_fragment"],["output_fragment","opaque_fragment"]]);function N1(n,e){let t=nt[e];if(t===void 0){let i=U1.get(e);if(i!==void 0)t=nt[i],console.warn('THREE.WebGLRenderer: Shader chunk "%s" has been deprecated. Use "%s" instead.',e,i);else throw new Error("Can not resolve #include <"+e+">")}return th(t)}var O1=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function td(n){return n.replace(O1,z1)}function z1(n,e,t,i){let s="";for(let r=parseInt(e);r<parseInt(t);r++)s+=i.replace(/\[\s*i\s*\]/g,"[ "+r+" ]").replace(/UNROLLED_LOOP_INDEX/g,r);return s}function nd(n){let e="precision "+n.precision+` float;
precision `+n.precision+" int;";return n.precision==="highp"?e+=`
#define HIGH_PRECISION`:n.precision==="mediump"?e+=`
#define MEDIUM_PRECISION`:n.precision==="lowp"&&(e+=`
#define LOW_PRECISION`),e}function F1(n){let e="SHADOWMAP_TYPE_BASIC";return n.shadowMapType===xd?e="SHADOWMAP_TYPE_PCF":n.shadowMapType===Ih?e="SHADOWMAP_TYPE_PCF_SOFT":n.shadowMapType===Ci&&(e="SHADOWMAP_TYPE_VSM"),e}function k1(n){let e="ENVMAP_TYPE_CUBE";if(n.envMap)switch(n.envMapMode){case mr:case gr:e="ENVMAP_TYPE_CUBE";break;case ll:e="ENVMAP_TYPE_CUBE_UV";break}return e}function B1(n){let e="ENVMAP_MODE_REFLECTION";if(n.envMap)switch(n.envMapMode){case gr:e="ENVMAP_MODE_REFRACTION";break}return e}function H1(n){let e="ENVMAP_BLENDING_NONE";if(n.envMap)switch(n.combine){case bd:e="ENVMAP_BLENDING_MULTIPLY";break;case z0:e="ENVMAP_BLENDING_MIX";break;case F0:e="ENVMAP_BLENDING_ADD";break}return e}function V1(n){let e=n.envMapCubeUVHeight;if(e===null)return null;let t=Math.log2(e)-2,i=1/e;return{texelWidth:1/(3*Math.max(Math.pow(2,t),7*16)),texelHeight:i,maxMip:t}}function G1(n,e,t,i){let s=n.getContext(),r=t.defines,o=t.vertexShader,a=t.fragmentShader,l=F1(t),c=k1(t),h=B1(t),f=H1(t),u=V1(t),d=t.isWebGL2?"":C1(t),m=P1(t),_=I1(r),p=s.createProgram(),g,M,y=t.glslVersion?"#version "+t.glslVersion+`
`:"";t.isRawShaderMaterial?(g=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,_].filter(ur).join(`
`),g.length>0&&(g+=`
`),M=[d,"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,_].filter(ur).join(`
`),M.length>0&&(M+=`
`)):(g=[nd(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,_,t.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",t.batching?"#define USE_BATCHING":"",t.instancing?"#define USE_INSTANCING":"",t.instancingColor?"#define USE_INSTANCING_COLOR":"",t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+h:"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.displacementMap?"#define USE_DISPLACEMENTMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.mapUv?"#define MAP_UV "+t.mapUv:"",t.alphaMapUv?"#define ALPHAMAP_UV "+t.alphaMapUv:"",t.lightMapUv?"#define LIGHTMAP_UV "+t.lightMapUv:"",t.aoMapUv?"#define AOMAP_UV "+t.aoMapUv:"",t.emissiveMapUv?"#define EMISSIVEMAP_UV "+t.emissiveMapUv:"",t.bumpMapUv?"#define BUMPMAP_UV "+t.bumpMapUv:"",t.normalMapUv?"#define NORMALMAP_UV "+t.normalMapUv:"",t.displacementMapUv?"#define DISPLACEMENTMAP_UV "+t.displacementMapUv:"",t.metalnessMapUv?"#define METALNESSMAP_UV "+t.metalnessMapUv:"",t.roughnessMapUv?"#define ROUGHNESSMAP_UV "+t.roughnessMapUv:"",t.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+t.anisotropyMapUv:"",t.clearcoatMapUv?"#define CLEARCOATMAP_UV "+t.clearcoatMapUv:"",t.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+t.clearcoatNormalMapUv:"",t.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+t.clearcoatRoughnessMapUv:"",t.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+t.iridescenceMapUv:"",t.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+t.iridescenceThicknessMapUv:"",t.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+t.sheenColorMapUv:"",t.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+t.sheenRoughnessMapUv:"",t.specularMapUv?"#define SPECULARMAP_UV "+t.specularMapUv:"",t.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+t.specularColorMapUv:"",t.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+t.specularIntensityMapUv:"",t.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+t.transmissionMapUv:"",t.thicknessMapUv?"#define THICKNESSMAP_UV "+t.thicknessMapUv:"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.flatShading?"#define FLAT_SHADED":"",t.skinning?"#define USE_SKINNING":"",t.morphTargets?"#define USE_MORPHTARGETS":"",t.morphNormals&&t.flatShading===!1?"#define USE_MORPHNORMALS":"",t.morphColors&&t.isWebGL2?"#define USE_MORPHCOLORS":"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_TEXTURE":"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_TEXTURE_STRIDE "+t.morphTextureStride:"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_COUNT "+t.morphTargetsCount:"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.sizeAttenuation?"#define USE_SIZEATTENUATION":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.useLegacyLights?"#define LEGACY_LIGHTS":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",t.logarithmicDepthBuffer&&t.rendererExtensionFragDepth?"#define USE_LOGDEPTHBUF_EXT":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#if ( defined( USE_MORPHTARGETS ) && ! defined( MORPHTARGETS_TEXTURE ) )","	attribute vec3 morphTarget0;","	attribute vec3 morphTarget1;","	attribute vec3 morphTarget2;","	attribute vec3 morphTarget3;","	#ifdef USE_MORPHNORMALS","		attribute vec3 morphNormal0;","		attribute vec3 morphNormal1;","		attribute vec3 morphNormal2;","		attribute vec3 morphNormal3;","	#else","		attribute vec3 morphTarget4;","		attribute vec3 morphTarget5;","		attribute vec3 morphTarget6;","		attribute vec3 morphTarget7;","	#endif","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(ur).join(`
`),M=[d,nd(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,_,t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.matcap?"#define USE_MATCAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+c:"",t.envMap?"#define "+h:"",t.envMap?"#define "+f:"",u?"#define CUBEUV_TEXEL_WIDTH "+u.texelWidth:"",u?"#define CUBEUV_TEXEL_HEIGHT "+u.texelHeight:"",u?"#define CUBEUV_MAX_MIP "+u.maxMip+".0":"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoat?"#define USE_CLEARCOAT":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescence?"#define USE_IRIDESCENCE":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaTest?"#define USE_ALPHATEST":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.sheen?"#define USE_SHEEN":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors||t.instancingColor?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.gradientMap?"#define USE_GRADIENTMAP":"",t.flatShading?"#define FLAT_SHADED":"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.useLegacyLights?"#define LEGACY_LIGHTS":"",t.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",t.logarithmicDepthBuffer&&t.rendererExtensionFragDepth?"#define USE_LOGDEPTHBUF_EXT":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",t.toneMapping!==ji?"#define TONE_MAPPING":"",t.toneMapping!==ji?nt.tonemapping_pars_fragment:"",t.toneMapping!==ji?R1("toneMapping",t.toneMapping):"",t.dithering?"#define DITHERING":"",t.opaque?"#define OPAQUE":"",nt.colorspace_pars_fragment,A1("linearToOutputTexel",t.outputColorSpace),t.useDepthPacking?"#define DEPTH_PACKING "+t.depthPacking:"",`
`].filter(ur).join(`
`)),o=th(o),o=Qf(o,t),o=ed(o,t),a=th(a),a=Qf(a,t),a=ed(a,t),o=td(o),a=td(a),t.isWebGL2&&t.isRawShaderMaterial!==!0&&(y=`#version 300 es
`,g=[m,"precision mediump sampler2DArray;","#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+g,M=["precision mediump sampler2DArray;","#define varying in",t.glslVersion===bf?"":"layout(location = 0) out highp vec4 pc_fragColor;",t.glslVersion===bf?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+M);let b=y+g+o,I=y+M+a,A=$f(s,s.VERTEX_SHADER,b),T=$f(s,s.FRAGMENT_SHADER,I);s.attachShader(p,A),s.attachShader(p,T),t.index0AttributeName!==void 0?s.bindAttribLocation(p,0,t.index0AttributeName):t.morphTargets===!0&&s.bindAttribLocation(p,0,"position"),s.linkProgram(p);function z(N){if(n.debug.checkShaderErrors){let W=s.getProgramInfoLog(p).trim(),C=s.getShaderInfoLog(A).trim(),B=s.getShaderInfoLog(T).trim(),G=!0,Y=!0;if(s.getProgramParameter(p,s.LINK_STATUS)===!1)if(G=!1,typeof n.debug.onShaderError=="function")n.debug.onShaderError(s,p,A,T);else{let Q=jf(s,A,"vertex"),j=jf(s,T,"fragment");console.error("THREE.WebGLProgram: Shader Error "+s.getError()+" - VALIDATE_STATUS "+s.getProgramParameter(p,s.VALIDATE_STATUS)+`

Program Info Log: `+W+`
`+Q+`
`+j)}else W!==""?console.warn("THREE.WebGLProgram: Program Info Log:",W):(C===""||B==="")&&(Y=!1);Y&&(N.diagnostics={runnable:G,programLog:W,vertexShader:{log:C,prefix:g},fragmentShader:{log:B,prefix:M}})}s.deleteShader(A),s.deleteShader(T),E=new pr(s,p),v=L1(s,p)}let E;this.getUniforms=function(){return E===void 0&&z(this),E};let v;this.getAttributes=function(){return v===void 0&&z(this),v};let L=t.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return L===!1&&(L=s.getProgramParameter(p,E1)),L},this.destroy=function(){i.releaseStatesOfProgram(this),s.deleteProgram(p),this.program=void 0},this.type=t.shaderType,this.name=t.shaderName,this.id=S1++,this.cacheKey=e,this.usedTimes=1,this.program=p,this.vertexShader=A,this.fragmentShader=T,this}var W1=0,nh=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e){let t=e.vertexShader,i=e.fragmentShader,s=this._getShaderStage(t),r=this._getShaderStage(i),o=this._getShaderCacheForMaterial(e);return o.has(s)===!1&&(o.add(s),s.usedTimes++),o.has(r)===!1&&(o.add(r),r.usedTimes++),this}remove(e){let t=this.materialCache.get(e);for(let i of t)i.usedTimes--,i.usedTimes===0&&this.shaderCache.delete(i.code);return this.materialCache.delete(e),this}getVertexShaderID(e){return this._getShaderStage(e.vertexShader).id}getFragmentShaderID(e){return this._getShaderStage(e.fragmentShader).id}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){let t=this.materialCache,i=t.get(e);return i===void 0&&(i=new Set,t.set(e,i)),i}_getShaderStage(e){let t=this.shaderCache,i=t.get(e);return i===void 0&&(i=new ih(e),t.set(e,i)),i}},ih=class{constructor(e){this.id=W1++,this.code=e,this.usedTimes=0}};function X1(n,e,t,i,s,r,o){let a=new po,l=new nh,c=[],h=s.isWebGL2,f=s.logarithmicDepthBuffer,u=s.vertexTextures,d=s.precision,m={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distanceRGBA",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function _(E){return E===0?"uv":`uv${E}`}function p(E,v,L,N,W){let C=N.fog,B=W.geometry,G=E.isMeshStandardMaterial?N.environment:null,Y=(E.isMeshStandardMaterial?t:e).get(E.envMap||G),Q=Y&&Y.mapping===ll?Y.image.height:null,j=m[E.type];E.precision!==null&&(d=s.getMaxPrecision(E.precision),d!==E.precision&&console.warn("THREE.WebGLProgram.getParameters:",E.precision,"not supported, using",d,"instead."));let le=B.morphAttributes.position||B.morphAttributes.normal||B.morphAttributes.color,he=le!==void 0?le.length:0,Ee=0;B.morphAttributes.position!==void 0&&(Ee=1),B.morphAttributes.normal!==void 0&&(Ee=2),B.morphAttributes.color!==void 0&&(Ee=3);let K,ce,Te,De;if(j){let yn=ci[j];K=yn.vertexShader,ce=yn.fragmentShader}else K=E.vertexShader,ce=E.fragmentShader,l.update(E),Te=l.getVertexShaderID(E),De=l.getFragmentShaderID(E);let Ce=n.getRenderTarget(),Be=W.isInstancedMesh===!0,Xe=W.isBatchedMesh===!0,Ie=!!E.map,qe=!!E.matcap,O=!!Y,ge=!!E.aoMap,ee=!!E.lightMap,de=!!E.bumpMap,te=!!E.normalMap,Ue=!!E.displacementMap,we=!!E.emissiveMap,R=!!E.metalnessMap,S=!!E.roughnessMap,V=E.anisotropy>0,ue=E.clearcoat>0,re=E.iridescence>0,ie=E.sheen>0,Pe=E.transmission>0,Me=V&&!!E.anisotropyMap,Ae=ue&&!!E.clearcoatMap,Fe=ue&&!!E.clearcoatNormalMap,Je=ue&&!!E.clearcoatRoughnessMap,oe=re&&!!E.iridescenceMap,at=re&&!!E.iridescenceThicknessMap,D=ie&&!!E.sheenColorMap,ae=ie&&!!E.sheenRoughnessMap,xe=!!E.specularMap,pe=!!E.specularColorMap,Ne=!!E.specularIntensityMap,lt=Pe&&!!E.transmissionMap,ft=Pe&&!!E.thicknessMap,rt=!!E.gradientMap,ve=!!E.alphaMap,k=E.alphaTest>0,ye=!!E.alphaHash,_e=!!E.extensions,ke=!!B.attributes.uv1,Oe=!!B.attributes.uv2,pt=!!B.attributes.uv3,mt=ji;return E.toneMapped&&(Ce===null||Ce.isXRRenderTarget===!0)&&(mt=n.toneMapping),{isWebGL2:h,shaderID:j,shaderType:E.type,shaderName:E.name,vertexShader:K,fragmentShader:ce,defines:E.defines,customVertexShaderID:Te,customFragmentShaderID:De,isRawShaderMaterial:E.isRawShaderMaterial===!0,glslVersion:E.glslVersion,precision:d,batching:Xe,instancing:Be,instancingColor:Be&&W.instanceColor!==null,supportsVertexTextures:u,outputColorSpace:Ce===null?n.outputColorSpace:Ce.isXRRenderTarget===!0?Ce.texture.colorSpace:Ii,map:Ie,matcap:qe,envMap:O,envMapMode:O&&Y.mapping,envMapCubeUVHeight:Q,aoMap:ge,lightMap:ee,bumpMap:de,normalMap:te,displacementMap:u&&Ue,emissiveMap:we,normalMapObjectSpace:te&&E.normalMapType===$0,normalMapTangentSpace:te&&E.normalMapType===Id,metalnessMap:R,roughnessMap:S,anisotropy:V,anisotropyMap:Me,clearcoat:ue,clearcoatMap:Ae,clearcoatNormalMap:Fe,clearcoatRoughnessMap:Je,iridescence:re,iridescenceMap:oe,iridescenceThicknessMap:at,sheen:ie,sheenColorMap:D,sheenRoughnessMap:ae,specularMap:xe,specularColorMap:pe,specularIntensityMap:Ne,transmission:Pe,transmissionMap:lt,thicknessMap:ft,gradientMap:rt,opaque:E.transparent===!1&&E.blending===$i,alphaMap:ve,alphaTest:k,alphaHash:ye,combine:E.combine,mapUv:Ie&&_(E.map.channel),aoMapUv:ge&&_(E.aoMap.channel),lightMapUv:ee&&_(E.lightMap.channel),bumpMapUv:de&&_(E.bumpMap.channel),normalMapUv:te&&_(E.normalMap.channel),displacementMapUv:Ue&&_(E.displacementMap.channel),emissiveMapUv:we&&_(E.emissiveMap.channel),metalnessMapUv:R&&_(E.metalnessMap.channel),roughnessMapUv:S&&_(E.roughnessMap.channel),anisotropyMapUv:Me&&_(E.anisotropyMap.channel),clearcoatMapUv:Ae&&_(E.clearcoatMap.channel),clearcoatNormalMapUv:Fe&&_(E.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:Je&&_(E.clearcoatRoughnessMap.channel),iridescenceMapUv:oe&&_(E.iridescenceMap.channel),iridescenceThicknessMapUv:at&&_(E.iridescenceThicknessMap.channel),sheenColorMapUv:D&&_(E.sheenColorMap.channel),sheenRoughnessMapUv:ae&&_(E.sheenRoughnessMap.channel),specularMapUv:xe&&_(E.specularMap.channel),specularColorMapUv:pe&&_(E.specularColorMap.channel),specularIntensityMapUv:Ne&&_(E.specularIntensityMap.channel),transmissionMapUv:lt&&_(E.transmissionMap.channel),thicknessMapUv:ft&&_(E.thicknessMap.channel),alphaMapUv:ve&&_(E.alphaMap.channel),vertexTangents:!!B.attributes.tangent&&(te||V),vertexColors:E.vertexColors,vertexAlphas:E.vertexColors===!0&&!!B.attributes.color&&B.attributes.color.itemSize===4,vertexUv1s:ke,vertexUv2s:Oe,vertexUv3s:pt,pointsUvs:W.isPoints===!0&&!!B.attributes.uv&&(Ie||ve),fog:!!C,useFog:E.fog===!0,fogExp2:C&&C.isFogExp2,flatShading:E.flatShading===!0,sizeAttenuation:E.sizeAttenuation===!0,logarithmicDepthBuffer:f,skinning:W.isSkinnedMesh===!0,morphTargets:B.morphAttributes.position!==void 0,morphNormals:B.morphAttributes.normal!==void 0,morphColors:B.morphAttributes.color!==void 0,morphTargetsCount:he,morphTextureStride:Ee,numDirLights:v.directional.length,numPointLights:v.point.length,numSpotLights:v.spot.length,numSpotLightMaps:v.spotLightMap.length,numRectAreaLights:v.rectArea.length,numHemiLights:v.hemi.length,numDirLightShadows:v.directionalShadowMap.length,numPointLightShadows:v.pointShadowMap.length,numSpotLightShadows:v.spotShadowMap.length,numSpotLightShadowsWithMaps:v.numSpotLightShadowsWithMaps,numLightProbes:v.numLightProbes,numClippingPlanes:o.numPlanes,numClipIntersection:o.numIntersection,dithering:E.dithering,shadowMapEnabled:n.shadowMap.enabled&&L.length>0,shadowMapType:n.shadowMap.type,toneMapping:mt,useLegacyLights:n._useLegacyLights,decodeVideoTexture:Ie&&E.map.isVideoTexture===!0&&yt.getTransfer(E.map.colorSpace)===St,premultipliedAlpha:E.premultipliedAlpha,doubleSided:E.side===dt,flipSided:E.side===Yt,useDepthPacking:E.depthPacking>=0,depthPacking:E.depthPacking||0,index0AttributeName:E.index0AttributeName,extensionDerivatives:_e&&E.extensions.derivatives===!0,extensionFragDepth:_e&&E.extensions.fragDepth===!0,extensionDrawBuffers:_e&&E.extensions.drawBuffers===!0,extensionShaderTextureLOD:_e&&E.extensions.shaderTextureLOD===!0,extensionClipCullDistance:_e&&E.extensions.clipCullDistance&&i.has("WEBGL_clip_cull_distance"),rendererExtensionFragDepth:h||i.has("EXT_frag_depth"),rendererExtensionDrawBuffers:h||i.has("WEBGL_draw_buffers"),rendererExtensionShaderTextureLod:h||i.has("EXT_shader_texture_lod"),rendererExtensionParallelShaderCompile:i.has("KHR_parallel_shader_compile"),customProgramCacheKey:E.customProgramCacheKey()}}function g(E){let v=[];if(E.shaderID?v.push(E.shaderID):(v.push(E.customVertexShaderID),v.push(E.customFragmentShaderID)),E.defines!==void 0)for(let L in E.defines)v.push(L),v.push(E.defines[L]);return E.isRawShaderMaterial===!1&&(M(v,E),y(v,E),v.push(n.outputColorSpace)),v.push(E.customProgramCacheKey),v.join()}function M(E,v){E.push(v.precision),E.push(v.outputColorSpace),E.push(v.envMapMode),E.push(v.envMapCubeUVHeight),E.push(v.mapUv),E.push(v.alphaMapUv),E.push(v.lightMapUv),E.push(v.aoMapUv),E.push(v.bumpMapUv),E.push(v.normalMapUv),E.push(v.displacementMapUv),E.push(v.emissiveMapUv),E.push(v.metalnessMapUv),E.push(v.roughnessMapUv),E.push(v.anisotropyMapUv),E.push(v.clearcoatMapUv),E.push(v.clearcoatNormalMapUv),E.push(v.clearcoatRoughnessMapUv),E.push(v.iridescenceMapUv),E.push(v.iridescenceThicknessMapUv),E.push(v.sheenColorMapUv),E.push(v.sheenRoughnessMapUv),E.push(v.specularMapUv),E.push(v.specularColorMapUv),E.push(v.specularIntensityMapUv),E.push(v.transmissionMapUv),E.push(v.thicknessMapUv),E.push(v.combine),E.push(v.fogExp2),E.push(v.sizeAttenuation),E.push(v.morphTargetsCount),E.push(v.morphAttributeCount),E.push(v.numDirLights),E.push(v.numPointLights),E.push(v.numSpotLights),E.push(v.numSpotLightMaps),E.push(v.numHemiLights),E.push(v.numRectAreaLights),E.push(v.numDirLightShadows),E.push(v.numPointLightShadows),E.push(v.numSpotLightShadows),E.push(v.numSpotLightShadowsWithMaps),E.push(v.numLightProbes),E.push(v.shadowMapType),E.push(v.toneMapping),E.push(v.numClippingPlanes),E.push(v.numClipIntersection),E.push(v.depthPacking)}function y(E,v){a.disableAll(),v.isWebGL2&&a.enable(0),v.supportsVertexTextures&&a.enable(1),v.instancing&&a.enable(2),v.instancingColor&&a.enable(3),v.matcap&&a.enable(4),v.envMap&&a.enable(5),v.normalMapObjectSpace&&a.enable(6),v.normalMapTangentSpace&&a.enable(7),v.clearcoat&&a.enable(8),v.iridescence&&a.enable(9),v.alphaTest&&a.enable(10),v.vertexColors&&a.enable(11),v.vertexAlphas&&a.enable(12),v.vertexUv1s&&a.enable(13),v.vertexUv2s&&a.enable(14),v.vertexUv3s&&a.enable(15),v.vertexTangents&&a.enable(16),v.anisotropy&&a.enable(17),v.alphaHash&&a.enable(18),v.batching&&a.enable(19),E.push(a.mask),a.disableAll(),v.fog&&a.enable(0),v.useFog&&a.enable(1),v.flatShading&&a.enable(2),v.logarithmicDepthBuffer&&a.enable(3),v.skinning&&a.enable(4),v.morphTargets&&a.enable(5),v.morphNormals&&a.enable(6),v.morphColors&&a.enable(7),v.premultipliedAlpha&&a.enable(8),v.shadowMapEnabled&&a.enable(9),v.useLegacyLights&&a.enable(10),v.doubleSided&&a.enable(11),v.flipSided&&a.enable(12),v.useDepthPacking&&a.enable(13),v.dithering&&a.enable(14),v.transmission&&a.enable(15),v.sheen&&a.enable(16),v.opaque&&a.enable(17),v.pointsUvs&&a.enable(18),v.decodeVideoTexture&&a.enable(19),E.push(a.mask)}function b(E){let v=m[E.type],L;if(v){let N=ci[v];L=is.clone(N.uniforms)}else L=E.uniforms;return L}function I(E,v){let L;for(let N=0,W=c.length;N<W;N++){let C=c[N];if(C.cacheKey===v){L=C,++L.usedTimes;break}}return L===void 0&&(L=new G1(n,v,E,r),c.push(L)),L}function A(E){if(--E.usedTimes===0){let v=c.indexOf(E);c[v]=c[c.length-1],c.pop(),E.destroy()}}function T(E){l.remove(E)}function z(){l.dispose()}return{getParameters:p,getProgramCacheKey:g,getUniforms:b,acquireProgram:I,releaseProgram:A,releaseShaderCache:T,programs:c,dispose:z}}function q1(){let n=new WeakMap;function e(r){let o=n.get(r);return o===void 0&&(o={},n.set(r,o)),o}function t(r){n.delete(r)}function i(r,o,a){n.get(r)[o]=a}function s(){n=new WeakMap}return{get:e,remove:t,update:i,dispose:s}}function Y1(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.material.id!==e.material.id?n.material.id-e.material.id:n.z!==e.z?n.z-e.z:n.id-e.id}function id(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.z!==e.z?e.z-n.z:n.id-e.id}function sd(){let n=[],e=0,t=[],i=[],s=[];function r(){e=0,t.length=0,i.length=0,s.length=0}function o(f,u,d,m,_,p){let g=n[e];return g===void 0?(g={id:f.id,object:f,geometry:u,material:d,groupOrder:m,renderOrder:f.renderOrder,z:_,group:p},n[e]=g):(g.id=f.id,g.object=f,g.geometry=u,g.material=d,g.groupOrder=m,g.renderOrder=f.renderOrder,g.z=_,g.group=p),e++,g}function a(f,u,d,m,_,p){let g=o(f,u,d,m,_,p);d.transmission>0?i.push(g):d.transparent===!0?s.push(g):t.push(g)}function l(f,u,d,m,_,p){let g=o(f,u,d,m,_,p);d.transmission>0?i.unshift(g):d.transparent===!0?s.unshift(g):t.unshift(g)}function c(f,u){t.length>1&&t.sort(f||Y1),i.length>1&&i.sort(u||id),s.length>1&&s.sort(u||id)}function h(){for(let f=e,u=n.length;f<u;f++){let d=n[f];if(d.id===null)break;d.id=null,d.object=null,d.geometry=null,d.material=null,d.group=null}}return{opaque:t,transmissive:i,transparent:s,init:r,push:a,unshift:l,finish:h,sort:c}}function Z1(){let n=new WeakMap;function e(i,s){let r=n.get(i),o;return r===void 0?(o=new sd,n.set(i,[o])):s>=r.length?(o=new sd,r.push(o)):o=r[s],o}function t(){n=new WeakMap}return{get:e,dispose:t}}function J1(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"DirectionalLight":t={direction:new x,color:new me};break;case"SpotLight":t={position:new x,direction:new x,color:new me,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":t={position:new x,color:new me,distance:0,decay:0};break;case"HemisphereLight":t={direction:new x,skyColor:new me,groundColor:new me};break;case"RectAreaLight":t={color:new me,position:new x,halfWidth:new x,halfHeight:new x};break}return n[e.id]=t,t}}}function K1(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"DirectionalLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new $};break;case"SpotLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new $};break;case"PointLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new $,shadowCameraNear:1,shadowCameraFar:1e3};break}return n[e.id]=t,t}}}var $1=0;function j1(n,e){return(e.castShadow?2:0)-(n.castShadow?2:0)+(e.map?1:0)-(n.map?1:0)}function Q1(n,e){let t=new J1,i=K1(),s={version:0,hash:{directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let h=0;h<9;h++)s.probe.push(new x);let r=new x,o=new bt,a=new bt;function l(h,f){let u=0,d=0,m=0;for(let N=0;N<9;N++)s.probe[N].set(0,0,0);let _=0,p=0,g=0,M=0,y=0,b=0,I=0,A=0,T=0,z=0,E=0;h.sort(j1);let v=f===!0?Math.PI:1;for(let N=0,W=h.length;N<W;N++){let C=h[N],B=C.color,G=C.intensity,Y=C.distance,Q=C.shadow&&C.shadow.map?C.shadow.map.texture:null;if(C.isAmbientLight)u+=B.r*G*v,d+=B.g*G*v,m+=B.b*G*v;else if(C.isLightProbe){for(let j=0;j<9;j++)s.probe[j].addScaledVector(C.sh.coefficients[j],G);E++}else if(C.isDirectionalLight){let j=t.get(C);if(j.color.copy(C.color).multiplyScalar(C.intensity*v),C.castShadow){let le=C.shadow,he=i.get(C);he.shadowBias=le.bias,he.shadowNormalBias=le.normalBias,he.shadowRadius=le.radius,he.shadowMapSize=le.mapSize,s.directionalShadow[_]=he,s.directionalShadowMap[_]=Q,s.directionalShadowMatrix[_]=C.shadow.matrix,b++}s.directional[_]=j,_++}else if(C.isSpotLight){let j=t.get(C);j.position.setFromMatrixPosition(C.matrixWorld),j.color.copy(B).multiplyScalar(G*v),j.distance=Y,j.coneCos=Math.cos(C.angle),j.penumbraCos=Math.cos(C.angle*(1-C.penumbra)),j.decay=C.decay,s.spot[g]=j;let le=C.shadow;if(C.map&&(s.spotLightMap[T]=C.map,T++,le.updateMatrices(C),C.castShadow&&z++),s.spotLightMatrix[g]=le.matrix,C.castShadow){let he=i.get(C);he.shadowBias=le.bias,he.shadowNormalBias=le.normalBias,he.shadowRadius=le.radius,he.shadowMapSize=le.mapSize,s.spotShadow[g]=he,s.spotShadowMap[g]=Q,A++}g++}else if(C.isRectAreaLight){let j=t.get(C);j.color.copy(B).multiplyScalar(G),j.halfWidth.set(C.width*.5,0,0),j.halfHeight.set(0,C.height*.5,0),s.rectArea[M]=j,M++}else if(C.isPointLight){let j=t.get(C);if(j.color.copy(C.color).multiplyScalar(C.intensity*v),j.distance=C.distance,j.decay=C.decay,C.castShadow){let le=C.shadow,he=i.get(C);he.shadowBias=le.bias,he.shadowNormalBias=le.normalBias,he.shadowRadius=le.radius,he.shadowMapSize=le.mapSize,he.shadowCameraNear=le.camera.near,he.shadowCameraFar=le.camera.far,s.pointShadow[p]=he,s.pointShadowMap[p]=Q,s.pointShadowMatrix[p]=C.shadow.matrix,I++}s.point[p]=j,p++}else if(C.isHemisphereLight){let j=t.get(C);j.skyColor.copy(C.color).multiplyScalar(G*v),j.groundColor.copy(C.groundColor).multiplyScalar(G*v),s.hemi[y]=j,y++}}M>0&&(e.isWebGL2?n.has("OES_texture_float_linear")===!0?(s.rectAreaLTC1=be.LTC_FLOAT_1,s.rectAreaLTC2=be.LTC_FLOAT_2):(s.rectAreaLTC1=be.LTC_HALF_1,s.rectAreaLTC2=be.LTC_HALF_2):n.has("OES_texture_float_linear")===!0?(s.rectAreaLTC1=be.LTC_FLOAT_1,s.rectAreaLTC2=be.LTC_FLOAT_2):n.has("OES_texture_half_float_linear")===!0?(s.rectAreaLTC1=be.LTC_HALF_1,s.rectAreaLTC2=be.LTC_HALF_2):console.error("THREE.WebGLRenderer: Unable to use RectAreaLight. Missing WebGL extensions.")),s.ambient[0]=u,s.ambient[1]=d,s.ambient[2]=m;let L=s.hash;(L.directionalLength!==_||L.pointLength!==p||L.spotLength!==g||L.rectAreaLength!==M||L.hemiLength!==y||L.numDirectionalShadows!==b||L.numPointShadows!==I||L.numSpotShadows!==A||L.numSpotMaps!==T||L.numLightProbes!==E)&&(s.directional.length=_,s.spot.length=g,s.rectArea.length=M,s.point.length=p,s.hemi.length=y,s.directionalShadow.length=b,s.directionalShadowMap.length=b,s.pointShadow.length=I,s.pointShadowMap.length=I,s.spotShadow.length=A,s.spotShadowMap.length=A,s.directionalShadowMatrix.length=b,s.pointShadowMatrix.length=I,s.spotLightMatrix.length=A+T-z,s.spotLightMap.length=T,s.numSpotLightShadowsWithMaps=z,s.numLightProbes=E,L.directionalLength=_,L.pointLength=p,L.spotLength=g,L.rectAreaLength=M,L.hemiLength=y,L.numDirectionalShadows=b,L.numPointShadows=I,L.numSpotShadows=A,L.numSpotMaps=T,L.numLightProbes=E,s.version=$1++)}function c(h,f){let u=0,d=0,m=0,_=0,p=0,g=f.matrixWorldInverse;for(let M=0,y=h.length;M<y;M++){let b=h[M];if(b.isDirectionalLight){let I=s.directional[u];I.direction.setFromMatrixPosition(b.matrixWorld),r.setFromMatrixPosition(b.target.matrixWorld),I.direction.sub(r),I.direction.transformDirection(g),u++}else if(b.isSpotLight){let I=s.spot[m];I.position.setFromMatrixPosition(b.matrixWorld),I.position.applyMatrix4(g),I.direction.setFromMatrixPosition(b.matrixWorld),r.setFromMatrixPosition(b.target.matrixWorld),I.direction.sub(r),I.direction.transformDirection(g),m++}else if(b.isRectAreaLight){let I=s.rectArea[_];I.position.setFromMatrixPosition(b.matrixWorld),I.position.applyMatrix4(g),a.identity(),o.copy(b.matrixWorld),o.premultiply(g),a.extractRotation(o),I.halfWidth.set(b.width*.5,0,0),I.halfHeight.set(0,b.height*.5,0),I.halfWidth.applyMatrix4(a),I.halfHeight.applyMatrix4(a),_++}else if(b.isPointLight){let I=s.point[d];I.position.setFromMatrixPosition(b.matrixWorld),I.position.applyMatrix4(g),d++}else if(b.isHemisphereLight){let I=s.hemi[p];I.direction.setFromMatrixPosition(b.matrixWorld),I.direction.transformDirection(g),p++}}}return{setup:l,setupView:c,state:s}}function rd(n,e){let t=new Q1(n,e),i=[],s=[];function r(){i.length=0,s.length=0}function o(f){i.push(f)}function a(f){s.push(f)}function l(f){t.setup(i,f)}function c(f){t.setupView(i,f)}return{init:r,state:{lightsArray:i,shadowsArray:s,lights:t},setupLights:l,setupLightsView:c,pushLight:o,pushShadow:a}}function ev(n,e){let t=new WeakMap;function i(r,o=0){let a=t.get(r),l;return a===void 0?(l=new rd(n,e),t.set(r,[l])):o>=a.length?(l=new rd(n,e),a.push(l)):l=a[o],l}function s(){t=new WeakMap}return{get:i,dispose:s}}var sh=class extends gi{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=J0,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}},rh=class extends gi{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}},tv=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,nv=`uniform sampler2D shadow_pass;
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
}`;function iv(n,e,t){let i=new mo,s=new $,r=new $,o=new Ut,a=new sh({depthPacking:K0}),l=new rh,c={},h=t.maxTextureSize,f={[di]:Yt,[Yt]:di,[dt]:dt},u=new qt({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new $},radius:{value:4}},vertexShader:tv,fragmentShader:nv}),d=u.clone();d.defines.HORIZONTAL_PASS=1;let m=new Pt;m.setAttribute("position",new pn(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let _=new tt(m,u),p=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=xd;let g=this.type;this.render=function(A,T,z){if(p.enabled===!1||p.autoUpdate===!1&&p.needsUpdate===!1||A.length===0)return;let E=n.getRenderTarget(),v=n.getActiveCubeFace(),L=n.getActiveMipmapLevel(),N=n.state;N.setBlending(ui),N.buffers.color.setClear(1,1,1,1),N.buffers.depth.setTest(!0),N.setScissorTest(!1);let W=g!==Ci&&this.type===Ci,C=g===Ci&&this.type!==Ci;for(let B=0,G=A.length;B<G;B++){let Y=A[B],Q=Y.shadow;if(Q===void 0){console.warn("THREE.WebGLShadowMap:",Y,"has no shadow.");continue}if(Q.autoUpdate===!1&&Q.needsUpdate===!1)continue;s.copy(Q.mapSize);let j=Q.getFrameExtents();if(s.multiply(j),r.copy(Q.mapSize),(s.x>h||s.y>h)&&(s.x>h&&(r.x=Math.floor(h/j.x),s.x=r.x*j.x,Q.mapSize.x=r.x),s.y>h&&(r.y=Math.floor(h/j.y),s.y=r.y*j.y,Q.mapSize.y=r.y)),Q.map===null||W===!0||C===!0){let he=this.type!==Ci?{minFilter:bn,magFilter:bn}:{};Q.map!==null&&Q.map.dispose(),Q.map=new sn(s.x,s.y,he),Q.map.texture.name=Y.name+".shadowMap",Q.camera.updateProjectionMatrix()}n.setRenderTarget(Q.map),n.clear();let le=Q.getViewportCount();for(let he=0;he<le;he++){let Ee=Q.getViewport(he);o.set(r.x*Ee.x,r.y*Ee.y,r.x*Ee.z,r.y*Ee.w),N.viewport(o),Q.updateMatrices(Y,he),i=Q.getFrustum(),b(T,z,Q.camera,Y,this.type)}Q.isPointLightShadow!==!0&&this.type===Ci&&M(Q,z),Q.needsUpdate=!1}g=this.type,p.needsUpdate=!1,n.setRenderTarget(E,v,L)};function M(A,T){let z=e.update(_);u.defines.VSM_SAMPLES!==A.blurSamples&&(u.defines.VSM_SAMPLES=A.blurSamples,d.defines.VSM_SAMPLES=A.blurSamples,u.needsUpdate=!0,d.needsUpdate=!0),A.mapPass===null&&(A.mapPass=new sn(s.x,s.y)),u.uniforms.shadow_pass.value=A.map.texture,u.uniforms.resolution.value=A.mapSize,u.uniforms.radius.value=A.radius,n.setRenderTarget(A.mapPass),n.clear(),n.renderBufferDirect(T,null,z,u,_,null),d.uniforms.shadow_pass.value=A.mapPass.texture,d.uniforms.resolution.value=A.mapSize,d.uniforms.radius.value=A.radius,n.setRenderTarget(A.map),n.clear(),n.renderBufferDirect(T,null,z,d,_,null)}function y(A,T,z,E){let v=null,L=z.isPointLight===!0?A.customDistanceMaterial:A.customDepthMaterial;if(L!==void 0)v=L;else if(v=z.isPointLight===!0?l:a,n.localClippingEnabled&&T.clipShadows===!0&&Array.isArray(T.clippingPlanes)&&T.clippingPlanes.length!==0||T.displacementMap&&T.displacementScale!==0||T.alphaMap&&T.alphaTest>0||T.map&&T.alphaTest>0){let N=v.uuid,W=T.uuid,C=c[N];C===void 0&&(C={},c[N]=C);let B=C[W];B===void 0&&(B=v.clone(),C[W]=B,T.addEventListener("dispose",I)),v=B}if(v.visible=T.visible,v.wireframe=T.wireframe,E===Ci?v.side=T.shadowSide!==null?T.shadowSide:T.side:v.side=T.shadowSide!==null?T.shadowSide:f[T.side],v.alphaMap=T.alphaMap,v.alphaTest=T.alphaTest,v.map=T.map,v.clipShadows=T.clipShadows,v.clippingPlanes=T.clippingPlanes,v.clipIntersection=T.clipIntersection,v.displacementMap=T.displacementMap,v.displacementScale=T.displacementScale,v.displacementBias=T.displacementBias,v.wireframeLinewidth=T.wireframeLinewidth,v.linewidth=T.linewidth,z.isPointLight===!0&&v.isMeshDistanceMaterial===!0){let N=n.properties.get(v);N.light=z}return v}function b(A,T,z,E,v){if(A.visible===!1)return;if(A.layers.test(T.layers)&&(A.isMesh||A.isLine||A.isPoints)&&(A.castShadow||A.receiveShadow&&v===Ci)&&(!A.frustumCulled||i.intersectsObject(A))){A.modelViewMatrix.multiplyMatrices(z.matrixWorldInverse,A.matrixWorld);let W=e.update(A),C=A.material;if(Array.isArray(C)){let B=W.groups;for(let G=0,Y=B.length;G<Y;G++){let Q=B[G],j=C[Q.materialIndex];if(j&&j.visible){let le=y(A,j,E,v);A.onBeforeShadow(n,A,T,z,W,le,Q),n.renderBufferDirect(z,null,W,le,A,Q),A.onAfterShadow(n,A,T,z,W,le,Q)}}}else if(C.visible){let B=y(A,C,E,v);A.onBeforeShadow(n,A,T,z,W,B,null),n.renderBufferDirect(z,null,W,B,A,null),A.onAfterShadow(n,A,T,z,W,B,null)}}let N=A.children;for(let W=0,C=N.length;W<C;W++)b(N[W],T,z,E,v)}function I(A){A.target.removeEventListener("dispose",I);for(let z in c){let E=c[z],v=A.target.uuid;v in E&&(E[v].dispose(),delete E[v])}}}function sv(n,e,t){let i=t.isWebGL2;function s(){let k=!1,ye=new Ut,_e=null,ke=new Ut(0,0,0,0);return{setMask:function(Oe){_e!==Oe&&!k&&(n.colorMask(Oe,Oe,Oe,Oe),_e=Oe)},setLocked:function(Oe){k=Oe},setClear:function(Oe,pt,mt,jt,yn){yn===!0&&(Oe*=jt,pt*=jt,mt*=jt),ye.set(Oe,pt,mt,jt),ke.equals(ye)===!1&&(n.clearColor(Oe,pt,mt,jt),ke.copy(ye))},reset:function(){k=!1,_e=null,ke.set(-1,0,0,0)}}}function r(){let k=!1,ye=null,_e=null,ke=null;return{setTest:function(Oe){Oe?Xe(n.DEPTH_TEST):Ie(n.DEPTH_TEST)},setMask:function(Oe){ye!==Oe&&!k&&(n.depthMask(Oe),ye=Oe)},setFunc:function(Oe){if(_e!==Oe){switch(Oe){case P0:n.depthFunc(n.NEVER);break;case I0:n.depthFunc(n.ALWAYS);break;case L0:n.depthFunc(n.LESS);break;case Ca:n.depthFunc(n.LEQUAL);break;case D0:n.depthFunc(n.EQUAL);break;case U0:n.depthFunc(n.GEQUAL);break;case N0:n.depthFunc(n.GREATER);break;case O0:n.depthFunc(n.NOTEQUAL);break;default:n.depthFunc(n.LEQUAL)}_e=Oe}},setLocked:function(Oe){k=Oe},setClear:function(Oe){ke!==Oe&&(n.clearDepth(Oe),ke=Oe)},reset:function(){k=!1,ye=null,_e=null,ke=null}}}function o(){let k=!1,ye=null,_e=null,ke=null,Oe=null,pt=null,mt=null,jt=null,yn=null;return{setTest:function(Ct){k||(Ct?Xe(n.STENCIL_TEST):Ie(n.STENCIL_TEST))},setMask:function(Ct){ye!==Ct&&!k&&(n.stencilMask(Ct),ye=Ct)},setFunc:function(Ct,_n,li){(_e!==Ct||ke!==_n||Oe!==li)&&(n.stencilFunc(Ct,_n,li),_e=Ct,ke=_n,Oe=li)},setOp:function(Ct,_n,li){(pt!==Ct||mt!==_n||jt!==li)&&(n.stencilOp(Ct,_n,li),pt=Ct,mt=_n,jt=li)},setLocked:function(Ct){k=Ct},setClear:function(Ct){yn!==Ct&&(n.clearStencil(Ct),yn=Ct)},reset:function(){k=!1,ye=null,_e=null,ke=null,Oe=null,pt=null,mt=null,jt=null,yn=null}}}let a=new s,l=new r,c=new o,h=new WeakMap,f=new WeakMap,u={},d={},m=new WeakMap,_=[],p=null,g=!1,M=null,y=null,b=null,I=null,A=null,T=null,z=null,E=new me(0,0,0),v=0,L=!1,N=null,W=null,C=null,B=null,G=null,Y=n.getParameter(n.MAX_COMBINED_TEXTURE_IMAGE_UNITS),Q=!1,j=0,le=n.getParameter(n.VERSION);le.indexOf("WebGL")!==-1?(j=parseFloat(/^WebGL (\d)/.exec(le)[1]),Q=j>=1):le.indexOf("OpenGL ES")!==-1&&(j=parseFloat(/^OpenGL ES (\d)/.exec(le)[1]),Q=j>=2);let he=null,Ee={},K=n.getParameter(n.SCISSOR_BOX),ce=n.getParameter(n.VIEWPORT),Te=new Ut().fromArray(K),De=new Ut().fromArray(ce);function Ce(k,ye,_e,ke){let Oe=new Uint8Array(4),pt=n.createTexture();n.bindTexture(k,pt),n.texParameteri(k,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(k,n.TEXTURE_MAG_FILTER,n.NEAREST);for(let mt=0;mt<_e;mt++)i&&(k===n.TEXTURE_3D||k===n.TEXTURE_2D_ARRAY)?n.texImage3D(ye,0,n.RGBA,1,1,ke,0,n.RGBA,n.UNSIGNED_BYTE,Oe):n.texImage2D(ye+mt,0,n.RGBA,1,1,0,n.RGBA,n.UNSIGNED_BYTE,Oe);return pt}let Be={};Be[n.TEXTURE_2D]=Ce(n.TEXTURE_2D,n.TEXTURE_2D,1),Be[n.TEXTURE_CUBE_MAP]=Ce(n.TEXTURE_CUBE_MAP,n.TEXTURE_CUBE_MAP_POSITIVE_X,6),i&&(Be[n.TEXTURE_2D_ARRAY]=Ce(n.TEXTURE_2D_ARRAY,n.TEXTURE_2D_ARRAY,1,1),Be[n.TEXTURE_3D]=Ce(n.TEXTURE_3D,n.TEXTURE_3D,1,1)),a.setClear(0,0,0,1),l.setClear(1),c.setClear(0),Xe(n.DEPTH_TEST),l.setFunc(Ca),we(!1),R(ku),Xe(n.CULL_FACE),te(ui);function Xe(k){u[k]!==!0&&(n.enable(k),u[k]=!0)}function Ie(k){u[k]!==!1&&(n.disable(k),u[k]=!1)}function qe(k,ye){return d[k]!==ye?(n.bindFramebuffer(k,ye),d[k]=ye,i&&(k===n.DRAW_FRAMEBUFFER&&(d[n.FRAMEBUFFER]=ye),k===n.FRAMEBUFFER&&(d[n.DRAW_FRAMEBUFFER]=ye)),!0):!1}function O(k,ye){let _e=_,ke=!1;if(k)if(_e=m.get(ye),_e===void 0&&(_e=[],m.set(ye,_e)),k.isWebGLMultipleRenderTargets){let Oe=k.texture;if(_e.length!==Oe.length||_e[0]!==n.COLOR_ATTACHMENT0){for(let pt=0,mt=Oe.length;pt<mt;pt++)_e[pt]=n.COLOR_ATTACHMENT0+pt;_e.length=Oe.length,ke=!0}}else _e[0]!==n.COLOR_ATTACHMENT0&&(_e[0]=n.COLOR_ATTACHMENT0,ke=!0);else _e[0]!==n.BACK&&(_e[0]=n.BACK,ke=!0);ke&&(t.isWebGL2?n.drawBuffers(_e):e.get("WEBGL_draw_buffers").drawBuffersWEBGL(_e))}function ge(k){return p!==k?(n.useProgram(k),p=k,!0):!1}let ee={[xs]:n.FUNC_ADD,[m0]:n.FUNC_SUBTRACT,[g0]:n.FUNC_REVERSE_SUBTRACT};if(i)ee[Vu]=n.MIN,ee[Gu]=n.MAX;else{let k=e.get("EXT_blend_minmax");k!==null&&(ee[Vu]=k.MIN_EXT,ee[Gu]=k.MAX_EXT)}let de={[y0]:n.ZERO,[_0]:n.ONE,[v0]:n.SRC_COLOR,[Bc]:n.SRC_ALPHA,[T0]:n.SRC_ALPHA_SATURATE,[E0]:n.DST_COLOR,[b0]:n.DST_ALPHA,[x0]:n.ONE_MINUS_SRC_COLOR,[Hc]:n.ONE_MINUS_SRC_ALPHA,[S0]:n.ONE_MINUS_DST_COLOR,[M0]:n.ONE_MINUS_DST_ALPHA,[w0]:n.CONSTANT_COLOR,[A0]:n.ONE_MINUS_CONSTANT_COLOR,[R0]:n.CONSTANT_ALPHA,[C0]:n.ONE_MINUS_CONSTANT_ALPHA};function te(k,ye,_e,ke,Oe,pt,mt,jt,yn,Ct){if(k===ui){g===!0&&(Ie(n.BLEND),g=!1);return}if(g===!1&&(Xe(n.BLEND),g=!0),k!==p0){if(k!==M||Ct!==L){if((y!==xs||A!==xs)&&(n.blendEquation(n.FUNC_ADD),y=xs,A=xs),Ct)switch(k){case $i:n.blendFuncSeparate(n.ONE,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case pi:n.blendFunc(n.ONE,n.ONE);break;case Bu:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case Hu:n.blendFuncSeparate(n.ZERO,n.SRC_COLOR,n.ZERO,n.SRC_ALPHA);break;default:console.error("THREE.WebGLState: Invalid blending: ",k);break}else switch(k){case $i:n.blendFuncSeparate(n.SRC_ALPHA,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case pi:n.blendFunc(n.SRC_ALPHA,n.ONE);break;case Bu:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case Hu:n.blendFunc(n.ZERO,n.SRC_COLOR);break;default:console.error("THREE.WebGLState: Invalid blending: ",k);break}b=null,I=null,T=null,z=null,E.set(0,0,0),v=0,M=k,L=Ct}return}Oe=Oe||ye,pt=pt||_e,mt=mt||ke,(ye!==y||Oe!==A)&&(n.blendEquationSeparate(ee[ye],ee[Oe]),y=ye,A=Oe),(_e!==b||ke!==I||pt!==T||mt!==z)&&(n.blendFuncSeparate(de[_e],de[ke],de[pt],de[mt]),b=_e,I=ke,T=pt,z=mt),(jt.equals(E)===!1||yn!==v)&&(n.blendColor(jt.r,jt.g,jt.b,yn),E.copy(jt),v=yn),M=k,L=!1}function Ue(k,ye){k.side===dt?Ie(n.CULL_FACE):Xe(n.CULL_FACE);let _e=k.side===Yt;ye&&(_e=!_e),we(_e),k.blending===$i&&k.transparent===!1?te(ui):te(k.blending,k.blendEquation,k.blendSrc,k.blendDst,k.blendEquationAlpha,k.blendSrcAlpha,k.blendDstAlpha,k.blendColor,k.blendAlpha,k.premultipliedAlpha),l.setFunc(k.depthFunc),l.setTest(k.depthTest),l.setMask(k.depthWrite),a.setMask(k.colorWrite);let ke=k.stencilWrite;c.setTest(ke),ke&&(c.setMask(k.stencilWriteMask),c.setFunc(k.stencilFunc,k.stencilRef,k.stencilFuncMask),c.setOp(k.stencilFail,k.stencilZFail,k.stencilZPass)),V(k.polygonOffset,k.polygonOffsetFactor,k.polygonOffsetUnits),k.alphaToCoverage===!0?Xe(n.SAMPLE_ALPHA_TO_COVERAGE):Ie(n.SAMPLE_ALPHA_TO_COVERAGE)}function we(k){N!==k&&(k?n.frontFace(n.CW):n.frontFace(n.CCW),N=k)}function R(k){k!==f0?(Xe(n.CULL_FACE),k!==W&&(k===ku?n.cullFace(n.BACK):k===d0?n.cullFace(n.FRONT):n.cullFace(n.FRONT_AND_BACK))):Ie(n.CULL_FACE),W=k}function S(k){k!==C&&(Q&&n.lineWidth(k),C=k)}function V(k,ye,_e){k?(Xe(n.POLYGON_OFFSET_FILL),(B!==ye||G!==_e)&&(n.polygonOffset(ye,_e),B=ye,G=_e)):Ie(n.POLYGON_OFFSET_FILL)}function ue(k){k?Xe(n.SCISSOR_TEST):Ie(n.SCISSOR_TEST)}function re(k){k===void 0&&(k=n.TEXTURE0+Y-1),he!==k&&(n.activeTexture(k),he=k)}function ie(k,ye,_e){_e===void 0&&(he===null?_e=n.TEXTURE0+Y-1:_e=he);let ke=Ee[_e];ke===void 0&&(ke={type:void 0,texture:void 0},Ee[_e]=ke),(ke.type!==k||ke.texture!==ye)&&(he!==_e&&(n.activeTexture(_e),he=_e),n.bindTexture(k,ye||Be[k]),ke.type=k,ke.texture=ye)}function Pe(){let k=Ee[he];k!==void 0&&k.type!==void 0&&(n.bindTexture(k.type,null),k.type=void 0,k.texture=void 0)}function Me(){try{n.compressedTexImage2D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function Ae(){try{n.compressedTexImage3D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function Fe(){try{n.texSubImage2D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function Je(){try{n.texSubImage3D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function oe(){try{n.compressedTexSubImage2D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function at(){try{n.compressedTexSubImage3D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function D(){try{n.texStorage2D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function ae(){try{n.texStorage3D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function xe(){try{n.texImage2D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function pe(){try{n.texImage3D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function Ne(k){Te.equals(k)===!1&&(n.scissor(k.x,k.y,k.z,k.w),Te.copy(k))}function lt(k){De.equals(k)===!1&&(n.viewport(k.x,k.y,k.z,k.w),De.copy(k))}function ft(k,ye){let _e=f.get(ye);_e===void 0&&(_e=new WeakMap,f.set(ye,_e));let ke=_e.get(k);ke===void 0&&(ke=n.getUniformBlockIndex(ye,k.name),_e.set(k,ke))}function rt(k,ye){let ke=f.get(ye).get(k);h.get(ye)!==ke&&(n.uniformBlockBinding(ye,ke,k.__bindingPointIndex),h.set(ye,ke))}function ve(){n.disable(n.BLEND),n.disable(n.CULL_FACE),n.disable(n.DEPTH_TEST),n.disable(n.POLYGON_OFFSET_FILL),n.disable(n.SCISSOR_TEST),n.disable(n.STENCIL_TEST),n.disable(n.SAMPLE_ALPHA_TO_COVERAGE),n.blendEquation(n.FUNC_ADD),n.blendFunc(n.ONE,n.ZERO),n.blendFuncSeparate(n.ONE,n.ZERO,n.ONE,n.ZERO),n.blendColor(0,0,0,0),n.colorMask(!0,!0,!0,!0),n.clearColor(0,0,0,0),n.depthMask(!0),n.depthFunc(n.LESS),n.clearDepth(1),n.stencilMask(4294967295),n.stencilFunc(n.ALWAYS,0,4294967295),n.stencilOp(n.KEEP,n.KEEP,n.KEEP),n.clearStencil(0),n.cullFace(n.BACK),n.frontFace(n.CCW),n.polygonOffset(0,0),n.activeTexture(n.TEXTURE0),n.bindFramebuffer(n.FRAMEBUFFER,null),i===!0&&(n.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),n.bindFramebuffer(n.READ_FRAMEBUFFER,null)),n.useProgram(null),n.lineWidth(1),n.scissor(0,0,n.canvas.width,n.canvas.height),n.viewport(0,0,n.canvas.width,n.canvas.height),u={},he=null,Ee={},d={},m=new WeakMap,_=[],p=null,g=!1,M=null,y=null,b=null,I=null,A=null,T=null,z=null,E=new me(0,0,0),v=0,L=!1,N=null,W=null,C=null,B=null,G=null,Te.set(0,0,n.canvas.width,n.canvas.height),De.set(0,0,n.canvas.width,n.canvas.height),a.reset(),l.reset(),c.reset()}return{buffers:{color:a,depth:l,stencil:c},enable:Xe,disable:Ie,bindFramebuffer:qe,drawBuffers:O,useProgram:ge,setBlending:te,setMaterial:Ue,setFlipSided:we,setCullFace:R,setLineWidth:S,setPolygonOffset:V,setScissorTest:ue,activeTexture:re,bindTexture:ie,unbindTexture:Pe,compressedTexImage2D:Me,compressedTexImage3D:Ae,texImage2D:xe,texImage3D:pe,updateUBOMapping:ft,uniformBlockBinding:rt,texStorage2D:D,texStorage3D:ae,texSubImage2D:Fe,texSubImage3D:Je,compressedTexSubImage2D:oe,compressedTexSubImage3D:at,scissor:Ne,viewport:lt,reset:ve}}function rv(n,e,t,i,s,r,o){let a=s.isWebGL2,l=e.has("WEBGL_multisampled_render_to_texture")?e.get("WEBGL_multisampled_render_to_texture"):null,c=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),h=new WeakMap,f,u=new WeakMap,d=!1;try{d=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function m(R,S){return d?new OffscreenCanvas(R,S):za("canvas")}function _(R,S,V,ue){let re=1;if((R.width>ue||R.height>ue)&&(re=ue/Math.max(R.width,R.height)),re<1||S===!0)if(typeof HTMLImageElement<"u"&&R instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&R instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&R instanceof ImageBitmap){let ie=S?Oa:Math.floor,Pe=ie(re*R.width),Me=ie(re*R.height);f===void 0&&(f=m(Pe,Me));let Ae=V?m(Pe,Me):f;return Ae.width=Pe,Ae.height=Me,Ae.getContext("2d").drawImage(R,0,0,Pe,Me),console.warn("THREE.WebGLRenderer: Texture has been resized from ("+R.width+"x"+R.height+") to ("+Pe+"x"+Me+")."),Ae}else return"data"in R&&console.warn("THREE.WebGLRenderer: Image in DataTexture is too big ("+R.width+"x"+R.height+")."),R;return R}function p(R){return Yc(R.width)&&Yc(R.height)}function g(R){return a?!1:R.wrapS!==ti||R.wrapT!==ti||R.minFilter!==bn&&R.minFilter!==Hn}function M(R,S){return R.generateMipmaps&&S&&R.minFilter!==bn&&R.minFilter!==Hn}function y(R){n.generateMipmap(R)}function b(R,S,V,ue,re=!1){if(a===!1)return S;if(R!==null){if(n[R]!==void 0)return n[R];console.warn("THREE.WebGLRenderer: Attempt to use non-existing WebGL internal format '"+R+"'")}let ie=S;if(S===n.RED&&(V===n.FLOAT&&(ie=n.R32F),V===n.HALF_FLOAT&&(ie=n.R16F),V===n.UNSIGNED_BYTE&&(ie=n.R8)),S===n.RED_INTEGER&&(V===n.UNSIGNED_BYTE&&(ie=n.R8UI),V===n.UNSIGNED_SHORT&&(ie=n.R16UI),V===n.UNSIGNED_INT&&(ie=n.R32UI),V===n.BYTE&&(ie=n.R8I),V===n.SHORT&&(ie=n.R16I),V===n.INT&&(ie=n.R32I)),S===n.RG&&(V===n.FLOAT&&(ie=n.RG32F),V===n.HALF_FLOAT&&(ie=n.RG16F),V===n.UNSIGNED_BYTE&&(ie=n.RG8)),S===n.RGBA){let Pe=re?La:yt.getTransfer(ue);V===n.FLOAT&&(ie=n.RGBA32F),V===n.HALF_FLOAT&&(ie=n.RGBA16F),V===n.UNSIGNED_BYTE&&(ie=Pe===St?n.SRGB8_ALPHA8:n.RGBA8),V===n.UNSIGNED_SHORT_4_4_4_4&&(ie=n.RGBA4),V===n.UNSIGNED_SHORT_5_5_5_1&&(ie=n.RGB5_A1)}return(ie===n.R16F||ie===n.R32F||ie===n.RG16F||ie===n.RG32F||ie===n.RGBA16F||ie===n.RGBA32F)&&e.get("EXT_color_buffer_float"),ie}function I(R,S,V){return M(R,V)===!0||R.isFramebufferTexture&&R.minFilter!==bn&&R.minFilter!==Hn?Math.log2(Math.max(S.width,S.height))+1:R.mipmaps!==void 0&&R.mipmaps.length>0?R.mipmaps.length:R.isCompressedTexture&&Array.isArray(R.image)?S.mipmaps.length:1}function A(R){return R===bn||R===Wu||R===sc?n.NEAREST:n.LINEAR}function T(R){let S=R.target;S.removeEventListener("dispose",T),E(S),S.isVideoTexture&&h.delete(S)}function z(R){let S=R.target;S.removeEventListener("dispose",z),L(S)}function E(R){let S=i.get(R);if(S.__webglInit===void 0)return;let V=R.source,ue=u.get(V);if(ue){let re=ue[S.__cacheKey];re.usedTimes--,re.usedTimes===0&&v(R),Object.keys(ue).length===0&&u.delete(V)}i.remove(R)}function v(R){let S=i.get(R);n.deleteTexture(S.__webglTexture);let V=R.source,ue=u.get(V);delete ue[S.__cacheKey],o.memory.textures--}function L(R){let S=R.texture,V=i.get(R),ue=i.get(S);if(ue.__webglTexture!==void 0&&(n.deleteTexture(ue.__webglTexture),o.memory.textures--),R.depthTexture&&R.depthTexture.dispose(),R.isWebGLCubeRenderTarget)for(let re=0;re<6;re++){if(Array.isArray(V.__webglFramebuffer[re]))for(let ie=0;ie<V.__webglFramebuffer[re].length;ie++)n.deleteFramebuffer(V.__webglFramebuffer[re][ie]);else n.deleteFramebuffer(V.__webglFramebuffer[re]);V.__webglDepthbuffer&&n.deleteRenderbuffer(V.__webglDepthbuffer[re])}else{if(Array.isArray(V.__webglFramebuffer))for(let re=0;re<V.__webglFramebuffer.length;re++)n.deleteFramebuffer(V.__webglFramebuffer[re]);else n.deleteFramebuffer(V.__webglFramebuffer);if(V.__webglDepthbuffer&&n.deleteRenderbuffer(V.__webglDepthbuffer),V.__webglMultisampledFramebuffer&&n.deleteFramebuffer(V.__webglMultisampledFramebuffer),V.__webglColorRenderbuffer)for(let re=0;re<V.__webglColorRenderbuffer.length;re++)V.__webglColorRenderbuffer[re]&&n.deleteRenderbuffer(V.__webglColorRenderbuffer[re]);V.__webglDepthRenderbuffer&&n.deleteRenderbuffer(V.__webglDepthRenderbuffer)}if(R.isWebGLMultipleRenderTargets)for(let re=0,ie=S.length;re<ie;re++){let Pe=i.get(S[re]);Pe.__webglTexture&&(n.deleteTexture(Pe.__webglTexture),o.memory.textures--),i.remove(S[re])}i.remove(S),i.remove(R)}let N=0;function W(){N=0}function C(){let R=N;return R>=s.maxTextures&&console.warn("THREE.WebGLTextures: Trying to use "+R+" texture units while this GPU supports only "+s.maxTextures),N+=1,R}function B(R){let S=[];return S.push(R.wrapS),S.push(R.wrapT),S.push(R.wrapR||0),S.push(R.magFilter),S.push(R.minFilter),S.push(R.anisotropy),S.push(R.internalFormat),S.push(R.format),S.push(R.type),S.push(R.generateMipmaps),S.push(R.premultiplyAlpha),S.push(R.flipY),S.push(R.unpackAlignment),S.push(R.colorSpace),S.join()}function G(R,S){let V=i.get(R);if(R.isVideoTexture&&Ue(R),R.isRenderTargetTexture===!1&&R.version>0&&V.__version!==R.version){let ue=R.image;if(ue===null)console.warn("THREE.WebGLRenderer: Texture marked for update but no image data found.");else if(ue.complete===!1)console.warn("THREE.WebGLRenderer: Texture marked for update but image is incomplete");else{Te(V,R,S);return}}t.bindTexture(n.TEXTURE_2D,V.__webglTexture,n.TEXTURE0+S)}function Y(R,S){let V=i.get(R);if(R.version>0&&V.__version!==R.version){Te(V,R,S);return}t.bindTexture(n.TEXTURE_2D_ARRAY,V.__webglTexture,n.TEXTURE0+S)}function Q(R,S){let V=i.get(R);if(R.version>0&&V.__version!==R.version){Te(V,R,S);return}t.bindTexture(n.TEXTURE_3D,V.__webglTexture,n.TEXTURE0+S)}function j(R,S){let V=i.get(R);if(R.version>0&&V.__version!==R.version){De(V,R,S);return}t.bindTexture(n.TEXTURE_CUBE_MAP,V.__webglTexture,n.TEXTURE0+S)}let le={[ho]:n.REPEAT,[ti]:n.CLAMP_TO_EDGE,[Wc]:n.MIRRORED_REPEAT},he={[bn]:n.NEAREST,[Wu]:n.NEAREST_MIPMAP_NEAREST,[sc]:n.NEAREST_MIPMAP_LINEAR,[Hn]:n.LINEAR,[B0]:n.LINEAR_MIPMAP_NEAREST,[uo]:n.LINEAR_MIPMAP_LINEAR},Ee={[j0]:n.NEVER,[sm]:n.ALWAYS,[Q0]:n.LESS,[Ld]:n.LEQUAL,[em]:n.EQUAL,[im]:n.GEQUAL,[tm]:n.GREATER,[nm]:n.NOTEQUAL};function K(R,S,V){if(V?(n.texParameteri(R,n.TEXTURE_WRAP_S,le[S.wrapS]),n.texParameteri(R,n.TEXTURE_WRAP_T,le[S.wrapT]),(R===n.TEXTURE_3D||R===n.TEXTURE_2D_ARRAY)&&n.texParameteri(R,n.TEXTURE_WRAP_R,le[S.wrapR]),n.texParameteri(R,n.TEXTURE_MAG_FILTER,he[S.magFilter]),n.texParameteri(R,n.TEXTURE_MIN_FILTER,he[S.minFilter])):(n.texParameteri(R,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(R,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE),(R===n.TEXTURE_3D||R===n.TEXTURE_2D_ARRAY)&&n.texParameteri(R,n.TEXTURE_WRAP_R,n.CLAMP_TO_EDGE),(S.wrapS!==ti||S.wrapT!==ti)&&console.warn("THREE.WebGLRenderer: Texture is not power of two. Texture.wrapS and Texture.wrapT should be set to THREE.ClampToEdgeWrapping."),n.texParameteri(R,n.TEXTURE_MAG_FILTER,A(S.magFilter)),n.texParameteri(R,n.TEXTURE_MIN_FILTER,A(S.minFilter)),S.minFilter!==bn&&S.minFilter!==Hn&&console.warn("THREE.WebGLRenderer: Texture is not power of two. Texture.minFilter should be set to THREE.NearestFilter or THREE.LinearFilter.")),S.compareFunction&&(n.texParameteri(R,n.TEXTURE_COMPARE_MODE,n.COMPARE_REF_TO_TEXTURE),n.texParameteri(R,n.TEXTURE_COMPARE_FUNC,Ee[S.compareFunction])),e.has("EXT_texture_filter_anisotropic")===!0){let ue=e.get("EXT_texture_filter_anisotropic");if(S.magFilter===bn||S.minFilter!==sc&&S.minFilter!==uo||S.type===Ji&&e.has("OES_texture_float_linear")===!1||a===!1&&S.type===Dn&&e.has("OES_texture_half_float_linear")===!1)return;(S.anisotropy>1||i.get(S).__currentAnisotropy)&&(n.texParameterf(R,ue.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(S.anisotropy,s.getMaxAnisotropy())),i.get(S).__currentAnisotropy=S.anisotropy)}}function ce(R,S){let V=!1;R.__webglInit===void 0&&(R.__webglInit=!0,S.addEventListener("dispose",T));let ue=S.source,re=u.get(ue);re===void 0&&(re={},u.set(ue,re));let ie=B(S);if(ie!==R.__cacheKey){re[ie]===void 0&&(re[ie]={texture:n.createTexture(),usedTimes:0},o.memory.textures++,V=!0),re[ie].usedTimes++;let Pe=re[R.__cacheKey];Pe!==void 0&&(re[R.__cacheKey].usedTimes--,Pe.usedTimes===0&&v(S)),R.__cacheKey=ie,R.__webglTexture=re[ie].texture}return V}function Te(R,S,V){let ue=n.TEXTURE_2D;(S.isDataArrayTexture||S.isCompressedArrayTexture)&&(ue=n.TEXTURE_2D_ARRAY),S.isData3DTexture&&(ue=n.TEXTURE_3D);let re=ce(R,S),ie=S.source;t.bindTexture(ue,R.__webglTexture,n.TEXTURE0+V);let Pe=i.get(ie);if(ie.version!==Pe.__version||re===!0){t.activeTexture(n.TEXTURE0+V);let Me=yt.getPrimaries(yt.workingColorSpace),Ae=S.colorSpace===wn?null:yt.getPrimaries(S.colorSpace),Fe=S.colorSpace===wn||Me===Ae?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,S.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,S.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,S.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,Fe);let Je=g(S)&&p(S.image)===!1,oe=_(S.image,Je,!1,s.maxTextureSize);oe=we(S,oe);let at=p(oe)||a,D=r.convert(S.format,S.colorSpace),ae=r.convert(S.type),xe=b(S.internalFormat,D,ae,S.colorSpace,S.isVideoTexture);K(ue,S,at);let pe,Ne=S.mipmaps,lt=a&&S.isVideoTexture!==!0&&xe!==Cd,ft=Pe.__version===void 0||re===!0,rt=I(S,oe,at);if(S.isDepthTexture)xe=n.DEPTH_COMPONENT,a?S.type===Ji?xe=n.DEPTH_COMPONENT32F:S.type===Zi?xe=n.DEPTH_COMPONENT24:S.type===Es?xe=n.DEPTH24_STENCIL8:xe=n.DEPTH_COMPONENT16:S.type===Ji&&console.error("WebGLRenderer: Floating point depth texture requires WebGL2."),S.format===Ss&&xe===n.DEPTH_COMPONENT&&S.type!==Oh&&S.type!==Zi&&(console.warn("THREE.WebGLRenderer: Use UnsignedShortType or UnsignedIntType for DepthFormat DepthTexture."),S.type=Zi,ae=r.convert(S.type)),S.format===yr&&xe===n.DEPTH_COMPONENT&&(xe=n.DEPTH_STENCIL,S.type!==Es&&(console.warn("THREE.WebGLRenderer: Use UnsignedInt248Type for DepthStencilFormat DepthTexture."),S.type=Es,ae=r.convert(S.type))),ft&&(lt?t.texStorage2D(n.TEXTURE_2D,1,xe,oe.width,oe.height):t.texImage2D(n.TEXTURE_2D,0,xe,oe.width,oe.height,0,D,ae,null));else if(S.isDataTexture)if(Ne.length>0&&at){lt&&ft&&t.texStorage2D(n.TEXTURE_2D,rt,xe,Ne[0].width,Ne[0].height);for(let ve=0,k=Ne.length;ve<k;ve++)pe=Ne[ve],lt?t.texSubImage2D(n.TEXTURE_2D,ve,0,0,pe.width,pe.height,D,ae,pe.data):t.texImage2D(n.TEXTURE_2D,ve,xe,pe.width,pe.height,0,D,ae,pe.data);S.generateMipmaps=!1}else lt?(ft&&t.texStorage2D(n.TEXTURE_2D,rt,xe,oe.width,oe.height),t.texSubImage2D(n.TEXTURE_2D,0,0,0,oe.width,oe.height,D,ae,oe.data)):t.texImage2D(n.TEXTURE_2D,0,xe,oe.width,oe.height,0,D,ae,oe.data);else if(S.isCompressedTexture)if(S.isCompressedArrayTexture){lt&&ft&&t.texStorage3D(n.TEXTURE_2D_ARRAY,rt,xe,Ne[0].width,Ne[0].height,oe.depth);for(let ve=0,k=Ne.length;ve<k;ve++)pe=Ne[ve],S.format!==ni?D!==null?lt?t.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,ve,0,0,0,pe.width,pe.height,oe.depth,D,pe.data,0,0):t.compressedTexImage3D(n.TEXTURE_2D_ARRAY,ve,xe,pe.width,pe.height,oe.depth,0,pe.data,0,0):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):lt?t.texSubImage3D(n.TEXTURE_2D_ARRAY,ve,0,0,0,pe.width,pe.height,oe.depth,D,ae,pe.data):t.texImage3D(n.TEXTURE_2D_ARRAY,ve,xe,pe.width,pe.height,oe.depth,0,D,ae,pe.data)}else{lt&&ft&&t.texStorage2D(n.TEXTURE_2D,rt,xe,Ne[0].width,Ne[0].height);for(let ve=0,k=Ne.length;ve<k;ve++)pe=Ne[ve],S.format!==ni?D!==null?lt?t.compressedTexSubImage2D(n.TEXTURE_2D,ve,0,0,pe.width,pe.height,D,pe.data):t.compressedTexImage2D(n.TEXTURE_2D,ve,xe,pe.width,pe.height,0,pe.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):lt?t.texSubImage2D(n.TEXTURE_2D,ve,0,0,pe.width,pe.height,D,ae,pe.data):t.texImage2D(n.TEXTURE_2D,ve,xe,pe.width,pe.height,0,D,ae,pe.data)}else if(S.isDataArrayTexture)lt?(ft&&t.texStorage3D(n.TEXTURE_2D_ARRAY,rt,xe,oe.width,oe.height,oe.depth),t.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,0,oe.width,oe.height,oe.depth,D,ae,oe.data)):t.texImage3D(n.TEXTURE_2D_ARRAY,0,xe,oe.width,oe.height,oe.depth,0,D,ae,oe.data);else if(S.isData3DTexture)lt?(ft&&t.texStorage3D(n.TEXTURE_3D,rt,xe,oe.width,oe.height,oe.depth),t.texSubImage3D(n.TEXTURE_3D,0,0,0,0,oe.width,oe.height,oe.depth,D,ae,oe.data)):t.texImage3D(n.TEXTURE_3D,0,xe,oe.width,oe.height,oe.depth,0,D,ae,oe.data);else if(S.isFramebufferTexture){if(ft)if(lt)t.texStorage2D(n.TEXTURE_2D,rt,xe,oe.width,oe.height);else{let ve=oe.width,k=oe.height;for(let ye=0;ye<rt;ye++)t.texImage2D(n.TEXTURE_2D,ye,xe,ve,k,0,D,ae,null),ve>>=1,k>>=1}}else if(Ne.length>0&&at){lt&&ft&&t.texStorage2D(n.TEXTURE_2D,rt,xe,Ne[0].width,Ne[0].height);for(let ve=0,k=Ne.length;ve<k;ve++)pe=Ne[ve],lt?t.texSubImage2D(n.TEXTURE_2D,ve,0,0,D,ae,pe):t.texImage2D(n.TEXTURE_2D,ve,xe,D,ae,pe);S.generateMipmaps=!1}else lt?(ft&&t.texStorage2D(n.TEXTURE_2D,rt,xe,oe.width,oe.height),t.texSubImage2D(n.TEXTURE_2D,0,0,0,D,ae,oe)):t.texImage2D(n.TEXTURE_2D,0,xe,D,ae,oe);M(S,at)&&y(ue),Pe.__version=ie.version,S.onUpdate&&S.onUpdate(S)}R.__version=S.version}function De(R,S,V){if(S.image.length!==6)return;let ue=ce(R,S),re=S.source;t.bindTexture(n.TEXTURE_CUBE_MAP,R.__webglTexture,n.TEXTURE0+V);let ie=i.get(re);if(re.version!==ie.__version||ue===!0){t.activeTexture(n.TEXTURE0+V);let Pe=yt.getPrimaries(yt.workingColorSpace),Me=S.colorSpace===wn?null:yt.getPrimaries(S.colorSpace),Ae=S.colorSpace===wn||Pe===Me?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,S.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,S.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,S.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,Ae);let Fe=S.isCompressedTexture||S.image[0].isCompressedTexture,Je=S.image[0]&&S.image[0].isDataTexture,oe=[];for(let ve=0;ve<6;ve++)!Fe&&!Je?oe[ve]=_(S.image[ve],!1,!0,s.maxCubemapSize):oe[ve]=Je?S.image[ve].image:S.image[ve],oe[ve]=we(S,oe[ve]);let at=oe[0],D=p(at)||a,ae=r.convert(S.format,S.colorSpace),xe=r.convert(S.type),pe=b(S.internalFormat,ae,xe,S.colorSpace),Ne=a&&S.isVideoTexture!==!0,lt=ie.__version===void 0||ue===!0,ft=I(S,at,D);K(n.TEXTURE_CUBE_MAP,S,D);let rt;if(Fe){Ne&&lt&&t.texStorage2D(n.TEXTURE_CUBE_MAP,ft,pe,at.width,at.height);for(let ve=0;ve<6;ve++){rt=oe[ve].mipmaps;for(let k=0;k<rt.length;k++){let ye=rt[k];S.format!==ni?ae!==null?Ne?t.compressedTexSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ve,k,0,0,ye.width,ye.height,ae,ye.data):t.compressedTexImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ve,k,pe,ye.width,ye.height,0,ye.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ve,k,0,0,ye.width,ye.height,ae,xe,ye.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ve,k,pe,ye.width,ye.height,0,ae,xe,ye.data)}}}else{rt=S.mipmaps,Ne&&lt&&(rt.length>0&&ft++,t.texStorage2D(n.TEXTURE_CUBE_MAP,ft,pe,oe[0].width,oe[0].height));for(let ve=0;ve<6;ve++)if(Je){Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ve,0,0,0,oe[ve].width,oe[ve].height,ae,xe,oe[ve].data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ve,0,pe,oe[ve].width,oe[ve].height,0,ae,xe,oe[ve].data);for(let k=0;k<rt.length;k++){let _e=rt[k].image[ve].image;Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ve,k+1,0,0,_e.width,_e.height,ae,xe,_e.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ve,k+1,pe,_e.width,_e.height,0,ae,xe,_e.data)}}else{Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ve,0,0,0,ae,xe,oe[ve]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ve,0,pe,ae,xe,oe[ve]);for(let k=0;k<rt.length;k++){let ye=rt[k];Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ve,k+1,0,0,ae,xe,ye.image[ve]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ve,k+1,pe,ae,xe,ye.image[ve])}}}M(S,D)&&y(n.TEXTURE_CUBE_MAP),ie.__version=re.version,S.onUpdate&&S.onUpdate(S)}R.__version=S.version}function Ce(R,S,V,ue,re,ie){let Pe=r.convert(V.format,V.colorSpace),Me=r.convert(V.type),Ae=b(V.internalFormat,Pe,Me,V.colorSpace);if(!i.get(S).__hasExternalTextures){let Je=Math.max(1,S.width>>ie),oe=Math.max(1,S.height>>ie);re===n.TEXTURE_3D||re===n.TEXTURE_2D_ARRAY?t.texImage3D(re,ie,Ae,Je,oe,S.depth,0,Pe,Me,null):t.texImage2D(re,ie,Ae,Je,oe,0,Pe,Me,null)}t.bindFramebuffer(n.FRAMEBUFFER,R),te(S)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,ue,re,i.get(V).__webglTexture,0,de(S)):(re===n.TEXTURE_2D||re>=n.TEXTURE_CUBE_MAP_POSITIVE_X&&re<=n.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&n.framebufferTexture2D(n.FRAMEBUFFER,ue,re,i.get(V).__webglTexture,ie),t.bindFramebuffer(n.FRAMEBUFFER,null)}function Be(R,S,V){if(n.bindRenderbuffer(n.RENDERBUFFER,R),S.depthBuffer&&!S.stencilBuffer){let ue=a===!0?n.DEPTH_COMPONENT24:n.DEPTH_COMPONENT16;if(V||te(S)){let re=S.depthTexture;re&&re.isDepthTexture&&(re.type===Ji?ue=n.DEPTH_COMPONENT32F:re.type===Zi&&(ue=n.DEPTH_COMPONENT24));let ie=de(S);te(S)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,ie,ue,S.width,S.height):n.renderbufferStorageMultisample(n.RENDERBUFFER,ie,ue,S.width,S.height)}else n.renderbufferStorage(n.RENDERBUFFER,ue,S.width,S.height);n.framebufferRenderbuffer(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.RENDERBUFFER,R)}else if(S.depthBuffer&&S.stencilBuffer){let ue=de(S);V&&te(S)===!1?n.renderbufferStorageMultisample(n.RENDERBUFFER,ue,n.DEPTH24_STENCIL8,S.width,S.height):te(S)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,ue,n.DEPTH24_STENCIL8,S.width,S.height):n.renderbufferStorage(n.RENDERBUFFER,n.DEPTH_STENCIL,S.width,S.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.RENDERBUFFER,R)}else{let ue=S.isWebGLMultipleRenderTargets===!0?S.texture:[S.texture];for(let re=0;re<ue.length;re++){let ie=ue[re],Pe=r.convert(ie.format,ie.colorSpace),Me=r.convert(ie.type),Ae=b(ie.internalFormat,Pe,Me,ie.colorSpace),Fe=de(S);V&&te(S)===!1?n.renderbufferStorageMultisample(n.RENDERBUFFER,Fe,Ae,S.width,S.height):te(S)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,Fe,Ae,S.width,S.height):n.renderbufferStorage(n.RENDERBUFFER,Ae,S.width,S.height)}}n.bindRenderbuffer(n.RENDERBUFFER,null)}function Xe(R,S){if(S&&S.isWebGLCubeRenderTarget)throw new Error("Depth Texture with cube render targets is not supported");if(t.bindFramebuffer(n.FRAMEBUFFER,R),!(S.depthTexture&&S.depthTexture.isDepthTexture))throw new Error("renderTarget.depthTexture must be an instance of THREE.DepthTexture");(!i.get(S.depthTexture).__webglTexture||S.depthTexture.image.width!==S.width||S.depthTexture.image.height!==S.height)&&(S.depthTexture.image.width=S.width,S.depthTexture.image.height=S.height,S.depthTexture.needsUpdate=!0),G(S.depthTexture,0);let ue=i.get(S.depthTexture).__webglTexture,re=de(S);if(S.depthTexture.format===Ss)te(S)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,ue,0,re):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,ue,0);else if(S.depthTexture.format===yr)te(S)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,ue,0,re):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,ue,0);else throw new Error("Unknown depthTexture format")}function Ie(R){let S=i.get(R),V=R.isWebGLCubeRenderTarget===!0;if(R.depthTexture&&!S.__autoAllocateDepthBuffer){if(V)throw new Error("target.depthTexture not supported in Cube render targets");Xe(S.__webglFramebuffer,R)}else if(V){S.__webglDepthbuffer=[];for(let ue=0;ue<6;ue++)t.bindFramebuffer(n.FRAMEBUFFER,S.__webglFramebuffer[ue]),S.__webglDepthbuffer[ue]=n.createRenderbuffer(),Be(S.__webglDepthbuffer[ue],R,!1)}else t.bindFramebuffer(n.FRAMEBUFFER,S.__webglFramebuffer),S.__webglDepthbuffer=n.createRenderbuffer(),Be(S.__webglDepthbuffer,R,!1);t.bindFramebuffer(n.FRAMEBUFFER,null)}function qe(R,S,V){let ue=i.get(R);S!==void 0&&Ce(ue.__webglFramebuffer,R,R.texture,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,0),V!==void 0&&Ie(R)}function O(R){let S=R.texture,V=i.get(R),ue=i.get(S);R.addEventListener("dispose",z),R.isWebGLMultipleRenderTargets!==!0&&(ue.__webglTexture===void 0&&(ue.__webglTexture=n.createTexture()),ue.__version=S.version,o.memory.textures++);let re=R.isWebGLCubeRenderTarget===!0,ie=R.isWebGLMultipleRenderTargets===!0,Pe=p(R)||a;if(re){V.__webglFramebuffer=[];for(let Me=0;Me<6;Me++)if(a&&S.mipmaps&&S.mipmaps.length>0){V.__webglFramebuffer[Me]=[];for(let Ae=0;Ae<S.mipmaps.length;Ae++)V.__webglFramebuffer[Me][Ae]=n.createFramebuffer()}else V.__webglFramebuffer[Me]=n.createFramebuffer()}else{if(a&&S.mipmaps&&S.mipmaps.length>0){V.__webglFramebuffer=[];for(let Me=0;Me<S.mipmaps.length;Me++)V.__webglFramebuffer[Me]=n.createFramebuffer()}else V.__webglFramebuffer=n.createFramebuffer();if(ie)if(s.drawBuffers){let Me=R.texture;for(let Ae=0,Fe=Me.length;Ae<Fe;Ae++){let Je=i.get(Me[Ae]);Je.__webglTexture===void 0&&(Je.__webglTexture=n.createTexture(),o.memory.textures++)}}else console.warn("THREE.WebGLRenderer: WebGLMultipleRenderTargets can only be used with WebGL2 or WEBGL_draw_buffers extension.");if(a&&R.samples>0&&te(R)===!1){let Me=ie?S:[S];V.__webglMultisampledFramebuffer=n.createFramebuffer(),V.__webglColorRenderbuffer=[],t.bindFramebuffer(n.FRAMEBUFFER,V.__webglMultisampledFramebuffer);for(let Ae=0;Ae<Me.length;Ae++){let Fe=Me[Ae];V.__webglColorRenderbuffer[Ae]=n.createRenderbuffer(),n.bindRenderbuffer(n.RENDERBUFFER,V.__webglColorRenderbuffer[Ae]);let Je=r.convert(Fe.format,Fe.colorSpace),oe=r.convert(Fe.type),at=b(Fe.internalFormat,Je,oe,Fe.colorSpace,R.isXRRenderTarget===!0),D=de(R);n.renderbufferStorageMultisample(n.RENDERBUFFER,D,at,R.width,R.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+Ae,n.RENDERBUFFER,V.__webglColorRenderbuffer[Ae])}n.bindRenderbuffer(n.RENDERBUFFER,null),R.depthBuffer&&(V.__webglDepthRenderbuffer=n.createRenderbuffer(),Be(V.__webglDepthRenderbuffer,R,!0)),t.bindFramebuffer(n.FRAMEBUFFER,null)}}if(re){t.bindTexture(n.TEXTURE_CUBE_MAP,ue.__webglTexture),K(n.TEXTURE_CUBE_MAP,S,Pe);for(let Me=0;Me<6;Me++)if(a&&S.mipmaps&&S.mipmaps.length>0)for(let Ae=0;Ae<S.mipmaps.length;Ae++)Ce(V.__webglFramebuffer[Me][Ae],R,S,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+Me,Ae);else Ce(V.__webglFramebuffer[Me],R,S,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+Me,0);M(S,Pe)&&y(n.TEXTURE_CUBE_MAP),t.unbindTexture()}else if(ie){let Me=R.texture;for(let Ae=0,Fe=Me.length;Ae<Fe;Ae++){let Je=Me[Ae],oe=i.get(Je);t.bindTexture(n.TEXTURE_2D,oe.__webglTexture),K(n.TEXTURE_2D,Je,Pe),Ce(V.__webglFramebuffer,R,Je,n.COLOR_ATTACHMENT0+Ae,n.TEXTURE_2D,0),M(Je,Pe)&&y(n.TEXTURE_2D)}t.unbindTexture()}else{let Me=n.TEXTURE_2D;if((R.isWebGL3DRenderTarget||R.isWebGLArrayRenderTarget)&&(a?Me=R.isWebGL3DRenderTarget?n.TEXTURE_3D:n.TEXTURE_2D_ARRAY:console.error("THREE.WebGLTextures: THREE.Data3DTexture and THREE.DataArrayTexture only supported with WebGL2.")),t.bindTexture(Me,ue.__webglTexture),K(Me,S,Pe),a&&S.mipmaps&&S.mipmaps.length>0)for(let Ae=0;Ae<S.mipmaps.length;Ae++)Ce(V.__webglFramebuffer[Ae],R,S,n.COLOR_ATTACHMENT0,Me,Ae);else Ce(V.__webglFramebuffer,R,S,n.COLOR_ATTACHMENT0,Me,0);M(S,Pe)&&y(Me),t.unbindTexture()}R.depthBuffer&&Ie(R)}function ge(R){let S=p(R)||a,V=R.isWebGLMultipleRenderTargets===!0?R.texture:[R.texture];for(let ue=0,re=V.length;ue<re;ue++){let ie=V[ue];if(M(ie,S)){let Pe=R.isWebGLCubeRenderTarget?n.TEXTURE_CUBE_MAP:n.TEXTURE_2D,Me=i.get(ie).__webglTexture;t.bindTexture(Pe,Me),y(Pe),t.unbindTexture()}}}function ee(R){if(a&&R.samples>0&&te(R)===!1){let S=R.isWebGLMultipleRenderTargets?R.texture:[R.texture],V=R.width,ue=R.height,re=n.COLOR_BUFFER_BIT,ie=[],Pe=R.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,Me=i.get(R),Ae=R.isWebGLMultipleRenderTargets===!0;if(Ae)for(let Fe=0;Fe<S.length;Fe++)t.bindFramebuffer(n.FRAMEBUFFER,Me.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+Fe,n.RENDERBUFFER,null),t.bindFramebuffer(n.FRAMEBUFFER,Me.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+Fe,n.TEXTURE_2D,null,0);t.bindFramebuffer(n.READ_FRAMEBUFFER,Me.__webglMultisampledFramebuffer),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,Me.__webglFramebuffer);for(let Fe=0;Fe<S.length;Fe++){ie.push(n.COLOR_ATTACHMENT0+Fe),R.depthBuffer&&ie.push(Pe);let Je=Me.__ignoreDepthValues!==void 0?Me.__ignoreDepthValues:!1;if(Je===!1&&(R.depthBuffer&&(re|=n.DEPTH_BUFFER_BIT),R.stencilBuffer&&(re|=n.STENCIL_BUFFER_BIT)),Ae&&n.framebufferRenderbuffer(n.READ_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.RENDERBUFFER,Me.__webglColorRenderbuffer[Fe]),Je===!0&&(n.invalidateFramebuffer(n.READ_FRAMEBUFFER,[Pe]),n.invalidateFramebuffer(n.DRAW_FRAMEBUFFER,[Pe])),Ae){let oe=i.get(S[Fe]).__webglTexture;n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,oe,0)}n.blitFramebuffer(0,0,V,ue,0,0,V,ue,re,n.NEAREST),c&&n.invalidateFramebuffer(n.READ_FRAMEBUFFER,ie)}if(t.bindFramebuffer(n.READ_FRAMEBUFFER,null),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),Ae)for(let Fe=0;Fe<S.length;Fe++){t.bindFramebuffer(n.FRAMEBUFFER,Me.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+Fe,n.RENDERBUFFER,Me.__webglColorRenderbuffer[Fe]);let Je=i.get(S[Fe]).__webglTexture;t.bindFramebuffer(n.FRAMEBUFFER,Me.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+Fe,n.TEXTURE_2D,Je,0)}t.bindFramebuffer(n.DRAW_FRAMEBUFFER,Me.__webglMultisampledFramebuffer)}}function de(R){return Math.min(s.maxSamples,R.samples)}function te(R){let S=i.get(R);return a&&R.samples>0&&e.has("WEBGL_multisampled_render_to_texture")===!0&&S.__useRenderToTexture!==!1}function Ue(R){let S=o.render.frame;h.get(R)!==S&&(h.set(R,S),R.update())}function we(R,S){let V=R.colorSpace,ue=R.format,re=R.type;return R.isCompressedTexture===!0||R.isVideoTexture===!0||R.format===qc||V!==Ii&&V!==wn&&(yt.getTransfer(V)===St?a===!1?e.has("EXT_sRGB")===!0&&ue===ni?(R.format=qc,R.minFilter=Hn,R.generateMipmaps=!1):S=Fa.sRGBToLinear(S):(ue!==ni||re!==Qi)&&console.warn("THREE.WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):console.error("THREE.WebGLTextures: Unsupported texture color space:",V)),S}this.allocateTextureUnit=C,this.resetTextureUnits=W,this.setTexture2D=G,this.setTexture2DArray=Y,this.setTexture3D=Q,this.setTextureCube=j,this.rebindTextures=qe,this.setupRenderTarget=O,this.updateRenderTargetMipmap=ge,this.updateMultisampleRenderTarget=ee,this.setupDepthRenderbuffer=Ie,this.setupFrameBufferTexture=Ce,this.useMultisampledRTT=te}function ov(n,e,t){let i=t.isWebGL2;function s(r,o=wn){let a,l=yt.getTransfer(o);if(r===Qi)return n.UNSIGNED_BYTE;if(r===Sd)return n.UNSIGNED_SHORT_4_4_4_4;if(r===Td)return n.UNSIGNED_SHORT_5_5_5_1;if(r===H0)return n.BYTE;if(r===V0)return n.SHORT;if(r===Oh)return n.UNSIGNED_SHORT;if(r===Ed)return n.INT;if(r===Zi)return n.UNSIGNED_INT;if(r===Ji)return n.FLOAT;if(r===Dn)return i?n.HALF_FLOAT:(a=e.get("OES_texture_half_float"),a!==null?a.HALF_FLOAT_OES:null);if(r===G0)return n.ALPHA;if(r===ni)return n.RGBA;if(r===W0)return n.LUMINANCE;if(r===X0)return n.LUMINANCE_ALPHA;if(r===Ss)return n.DEPTH_COMPONENT;if(r===yr)return n.DEPTH_STENCIL;if(r===qc)return a=e.get("EXT_sRGB"),a!==null?a.SRGB_ALPHA_EXT:null;if(r===q0)return n.RED;if(r===wd)return n.RED_INTEGER;if(r===Y0)return n.RG;if(r===Ad)return n.RG_INTEGER;if(r===Rd)return n.RGBA_INTEGER;if(r===rc||r===oc||r===ac||r===lc)if(l===St)if(a=e.get("WEBGL_compressed_texture_s3tc_srgb"),a!==null){if(r===rc)return a.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(r===oc)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(r===ac)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(r===lc)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(a=e.get("WEBGL_compressed_texture_s3tc"),a!==null){if(r===rc)return a.COMPRESSED_RGB_S3TC_DXT1_EXT;if(r===oc)return a.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(r===ac)return a.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(r===lc)return a.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(r===Xu||r===qu||r===Yu||r===Zu)if(a=e.get("WEBGL_compressed_texture_pvrtc"),a!==null){if(r===Xu)return a.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(r===qu)return a.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(r===Yu)return a.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(r===Zu)return a.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(r===Cd)return a=e.get("WEBGL_compressed_texture_etc1"),a!==null?a.COMPRESSED_RGB_ETC1_WEBGL:null;if(r===Ju||r===Ku)if(a=e.get("WEBGL_compressed_texture_etc"),a!==null){if(r===Ju)return l===St?a.COMPRESSED_SRGB8_ETC2:a.COMPRESSED_RGB8_ETC2;if(r===Ku)return l===St?a.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:a.COMPRESSED_RGBA8_ETC2_EAC}else return null;if(r===$u||r===ju||r===Qu||r===ef||r===tf||r===nf||r===sf||r===rf||r===of||r===af||r===lf||r===cf||r===hf||r===uf)if(a=e.get("WEBGL_compressed_texture_astc"),a!==null){if(r===$u)return l===St?a.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:a.COMPRESSED_RGBA_ASTC_4x4_KHR;if(r===ju)return l===St?a.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:a.COMPRESSED_RGBA_ASTC_5x4_KHR;if(r===Qu)return l===St?a.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:a.COMPRESSED_RGBA_ASTC_5x5_KHR;if(r===ef)return l===St?a.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:a.COMPRESSED_RGBA_ASTC_6x5_KHR;if(r===tf)return l===St?a.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:a.COMPRESSED_RGBA_ASTC_6x6_KHR;if(r===nf)return l===St?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:a.COMPRESSED_RGBA_ASTC_8x5_KHR;if(r===sf)return l===St?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:a.COMPRESSED_RGBA_ASTC_8x6_KHR;if(r===rf)return l===St?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:a.COMPRESSED_RGBA_ASTC_8x8_KHR;if(r===of)return l===St?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:a.COMPRESSED_RGBA_ASTC_10x5_KHR;if(r===af)return l===St?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:a.COMPRESSED_RGBA_ASTC_10x6_KHR;if(r===lf)return l===St?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:a.COMPRESSED_RGBA_ASTC_10x8_KHR;if(r===cf)return l===St?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:a.COMPRESSED_RGBA_ASTC_10x10_KHR;if(r===hf)return l===St?a.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:a.COMPRESSED_RGBA_ASTC_12x10_KHR;if(r===uf)return l===St?a.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:a.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(r===cc||r===ff||r===df)if(a=e.get("EXT_texture_compression_bptc"),a!==null){if(r===cc)return l===St?a.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:a.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(r===ff)return a.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(r===df)return a.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(r===Z0||r===pf||r===mf||r===gf)if(a=e.get("EXT_texture_compression_rgtc"),a!==null){if(r===cc)return a.COMPRESSED_RED_RGTC1_EXT;if(r===pf)return a.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(r===mf)return a.COMPRESSED_RED_GREEN_RGTC2_EXT;if(r===gf)return a.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return r===Es?i?n.UNSIGNED_INT_24_8:(a=e.get("WEBGL_depth_texture"),a!==null?a.UNSIGNED_INT_24_8_WEBGL:null):n[r]!==void 0?n[r]:null}return{convert:s}}var oh=class extends dn{constructor(e=[]){super(),this.isArrayCamera=!0,this.cameras=e}},Ki=class extends rn{constructor(){super(),this.isGroup=!0,this.type="Group"}},av={type:"move"},ao=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new Ki,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new Ki,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new x,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new x),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new Ki,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new x,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new x),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){let t=this._hand;if(t)for(let i of e.hand.values())this._getHandJoint(t,i)}return this.dispatchEvent({type:"connected",data:e}),this}disconnect(e){return this.dispatchEvent({type:"disconnected",data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,i){let s=null,r=null,o=null,a=this._targetRay,l=this._grip,c=this._hand;if(e&&t.session.visibilityState!=="visible-blurred"){if(c&&e.hand){o=!0;for(let _ of e.hand.values()){let p=t.getJointPose(_,i),g=this._getHandJoint(c,_);p!==null&&(g.matrix.fromArray(p.transform.matrix),g.matrix.decompose(g.position,g.rotation,g.scale),g.matrixWorldNeedsUpdate=!0,g.jointRadius=p.radius),g.visible=p!==null}let h=c.joints["index-finger-tip"],f=c.joints["thumb-tip"],u=h.position.distanceTo(f.position),d=.02,m=.005;c.inputState.pinching&&u>d+m?(c.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:e.handedness,target:this})):!c.inputState.pinching&&u<=d-m&&(c.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:e.handedness,target:this}))}else l!==null&&e.gripSpace&&(r=t.getPose(e.gripSpace,i),r!==null&&(l.matrix.fromArray(r.transform.matrix),l.matrix.decompose(l.position,l.rotation,l.scale),l.matrixWorldNeedsUpdate=!0,r.linearVelocity?(l.hasLinearVelocity=!0,l.linearVelocity.copy(r.linearVelocity)):l.hasLinearVelocity=!1,r.angularVelocity?(l.hasAngularVelocity=!0,l.angularVelocity.copy(r.angularVelocity)):l.hasAngularVelocity=!1));a!==null&&(s=t.getPose(e.targetRaySpace,i),s===null&&r!==null&&(s=r),s!==null&&(a.matrix.fromArray(s.transform.matrix),a.matrix.decompose(a.position,a.rotation,a.scale),a.matrixWorldNeedsUpdate=!0,s.linearVelocity?(a.hasLinearVelocity=!0,a.linearVelocity.copy(s.linearVelocity)):a.hasLinearVelocity=!1,s.angularVelocity?(a.hasAngularVelocity=!0,a.angularVelocity.copy(s.angularVelocity)):a.hasAngularVelocity=!1,this.dispatchEvent(av)))}return a!==null&&(a.visible=s!==null),l!==null&&(l.visible=r!==null),c!==null&&(c.visible=o!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){let i=new Ki;i.matrixAutoUpdate=!1,i.visible=!1,e.joints[t.jointName]=i,e.add(i)}return e.joints[t.jointName]}},ah=class extends mi{constructor(e,t){super();let i=this,s=null,r=1,o=null,a="local-floor",l=1,c=null,h=null,f=null,u=null,d=null,m=null,_=t.getContextAttributes(),p=null,g=null,M=[],y=[],b=new $,I=null,A=new dn;A.layers.enable(1),A.viewport=new Ut;let T=new dn;T.layers.enable(2),T.viewport=new Ut;let z=[A,T],E=new oh;E.layers.enable(1),E.layers.enable(2);let v=null,L=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(K){let ce=M[K];return ce===void 0&&(ce=new ao,M[K]=ce),ce.getTargetRaySpace()},this.getControllerGrip=function(K){let ce=M[K];return ce===void 0&&(ce=new ao,M[K]=ce),ce.getGripSpace()},this.getHand=function(K){let ce=M[K];return ce===void 0&&(ce=new ao,M[K]=ce),ce.getHandSpace()};function N(K){let ce=y.indexOf(K.inputSource);if(ce===-1)return;let Te=M[ce];Te!==void 0&&(Te.update(K.inputSource,K.frame,c||o),Te.dispatchEvent({type:K.type,data:K.inputSource}))}function W(){s.removeEventListener("select",N),s.removeEventListener("selectstart",N),s.removeEventListener("selectend",N),s.removeEventListener("squeeze",N),s.removeEventListener("squeezestart",N),s.removeEventListener("squeezeend",N),s.removeEventListener("end",W),s.removeEventListener("inputsourceschange",C);for(let K=0;K<M.length;K++){let ce=y[K];ce!==null&&(y[K]=null,M[K].disconnect(ce))}v=null,L=null,e.setRenderTarget(p),d=null,u=null,f=null,s=null,g=null,Ee.stop(),i.isPresenting=!1,e.setPixelRatio(I),e.setSize(b.width,b.height,!1),i.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(K){r=K,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(K){a=K,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return c||o},this.setReferenceSpace=function(K){c=K},this.getBaseLayer=function(){return u!==null?u:d},this.getBinding=function(){return f},this.getFrame=function(){return m},this.getSession=function(){return s},this.setSession=async function(K){if(s=K,s!==null){if(p=e.getRenderTarget(),s.addEventListener("select",N),s.addEventListener("selectstart",N),s.addEventListener("selectend",N),s.addEventListener("squeeze",N),s.addEventListener("squeezestart",N),s.addEventListener("squeezeend",N),s.addEventListener("end",W),s.addEventListener("inputsourceschange",C),_.xrCompatible!==!0&&await t.makeXRCompatible(),I=e.getPixelRatio(),e.getSize(b),s.renderState.layers===void 0||e.capabilities.isWebGL2===!1){let ce={antialias:s.renderState.layers===void 0?_.antialias:!0,alpha:!0,depth:_.depth,stencil:_.stencil,framebufferScaleFactor:r};d=new XRWebGLLayer(s,t,ce),s.updateRenderState({baseLayer:d}),e.setPixelRatio(1),e.setSize(d.framebufferWidth,d.framebufferHeight,!1),g=new sn(d.framebufferWidth,d.framebufferHeight,{format:ni,type:Qi,colorSpace:e.outputColorSpace,stencilBuffer:_.stencil})}else{let ce=null,Te=null,De=null;_.depth&&(De=_.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,ce=_.stencil?yr:Ss,Te=_.stencil?Es:Zi);let Ce={colorFormat:t.RGBA8,depthFormat:De,scaleFactor:r};f=new XRWebGLBinding(s,t),u=f.createProjectionLayer(Ce),s.updateRenderState({layers:[u]}),e.setPixelRatio(1),e.setSize(u.textureWidth,u.textureHeight,!1),g=new sn(u.textureWidth,u.textureHeight,{format:ni,type:Qi,depthTexture:new qa(u.textureWidth,u.textureHeight,Te,void 0,void 0,void 0,void 0,void 0,void 0,ce),stencilBuffer:_.stencil,colorSpace:e.outputColorSpace,samples:_.antialias?4:0});let Be=e.properties.get(g);Be.__ignoreDepthValues=u.ignoreDepthValues}g.isXRRenderTarget=!0,this.setFoveation(l),c=null,o=await s.requestReferenceSpace(a),Ee.setContext(s),Ee.start(),i.isPresenting=!0,i.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(s!==null)return s.environmentBlendMode};function C(K){for(let ce=0;ce<K.removed.length;ce++){let Te=K.removed[ce],De=y.indexOf(Te);De>=0&&(y[De]=null,M[De].disconnect(Te))}for(let ce=0;ce<K.added.length;ce++){let Te=K.added[ce],De=y.indexOf(Te);if(De===-1){for(let Be=0;Be<M.length;Be++)if(Be>=y.length){y.push(Te),De=Be;break}else if(y[Be]===null){y[Be]=Te,De=Be;break}if(De===-1)break}let Ce=M[De];Ce&&Ce.connect(Te)}}let B=new x,G=new x;function Y(K,ce,Te){B.setFromMatrixPosition(ce.matrixWorld),G.setFromMatrixPosition(Te.matrixWorld);let De=B.distanceTo(G),Ce=ce.projectionMatrix.elements,Be=Te.projectionMatrix.elements,Xe=Ce[14]/(Ce[10]-1),Ie=Ce[14]/(Ce[10]+1),qe=(Ce[9]+1)/Ce[5],O=(Ce[9]-1)/Ce[5],ge=(Ce[8]-1)/Ce[0],ee=(Be[8]+1)/Be[0],de=Xe*ge,te=Xe*ee,Ue=De/(-ge+ee),we=Ue*-ge;ce.matrixWorld.decompose(K.position,K.quaternion,K.scale),K.translateX(we),K.translateZ(Ue),K.matrixWorld.compose(K.position,K.quaternion,K.scale),K.matrixWorldInverse.copy(K.matrixWorld).invert();let R=Xe+Ue,S=Ie+Ue,V=de-we,ue=te+(De-we),re=qe*Ie/S*R,ie=O*Ie/S*R;K.projectionMatrix.makePerspective(V,ue,re,ie,R,S),K.projectionMatrixInverse.copy(K.projectionMatrix).invert()}function Q(K,ce){ce===null?K.matrixWorld.copy(K.matrix):K.matrixWorld.multiplyMatrices(ce.matrixWorld,K.matrix),K.matrixWorldInverse.copy(K.matrixWorld).invert()}this.updateCamera=function(K){if(s===null)return;E.near=T.near=A.near=K.near,E.far=T.far=A.far=K.far,(v!==E.near||L!==E.far)&&(s.updateRenderState({depthNear:E.near,depthFar:E.far}),v=E.near,L=E.far);let ce=K.parent,Te=E.cameras;Q(E,ce);for(let De=0;De<Te.length;De++)Q(Te[De],ce);Te.length===2?Y(E,A,T):E.projectionMatrix.copy(A.projectionMatrix),j(K,E,ce)};function j(K,ce,Te){Te===null?K.matrix.copy(ce.matrixWorld):(K.matrix.copy(Te.matrixWorld),K.matrix.invert(),K.matrix.multiply(ce.matrixWorld)),K.matrix.decompose(K.position,K.quaternion,K.scale),K.updateMatrixWorld(!0),K.projectionMatrix.copy(ce.projectionMatrix),K.projectionMatrixInverse.copy(ce.projectionMatrixInverse),K.isPerspectiveCamera&&(K.fov=fo*2*Math.atan(1/K.projectionMatrix.elements[5]),K.zoom=1)}this.getCamera=function(){return E},this.getFoveation=function(){if(!(u===null&&d===null))return l},this.setFoveation=function(K){l=K,u!==null&&(u.fixedFoveation=K),d!==null&&d.fixedFoveation!==void 0&&(d.fixedFoveation=K)};let le=null;function he(K,ce){if(h=ce.getViewerPose(c||o),m=ce,h!==null){let Te=h.views;d!==null&&(e.setRenderTargetFramebuffer(g,d.framebuffer),e.setRenderTarget(g));let De=!1;Te.length!==E.cameras.length&&(E.cameras.length=0,De=!0);for(let Ce=0;Ce<Te.length;Ce++){let Be=Te[Ce],Xe=null;if(d!==null)Xe=d.getViewport(Be);else{let qe=f.getViewSubImage(u,Be);Xe=qe.viewport,Ce===0&&(e.setRenderTargetTextures(g,qe.colorTexture,u.ignoreDepthValues?void 0:qe.depthStencilTexture),e.setRenderTarget(g))}let Ie=z[Ce];Ie===void 0&&(Ie=new dn,Ie.layers.enable(Ce),Ie.viewport=new Ut,z[Ce]=Ie),Ie.matrix.fromArray(Be.transform.matrix),Ie.matrix.decompose(Ie.position,Ie.quaternion,Ie.scale),Ie.projectionMatrix.fromArray(Be.projectionMatrix),Ie.projectionMatrixInverse.copy(Ie.projectionMatrix).invert(),Ie.viewport.set(Xe.x,Xe.y,Xe.width,Xe.height),Ce===0&&(E.matrix.copy(Ie.matrix),E.matrix.decompose(E.position,E.quaternion,E.scale)),De===!0&&E.cameras.push(Ie)}}for(let Te=0;Te<M.length;Te++){let De=y[Te],Ce=M[Te];De!==null&&Ce!==void 0&&Ce.update(De,ce,c||o)}le&&le(K,ce),ce.detectedPlanes&&i.dispatchEvent({type:"planesdetected",data:ce}),m=null}let Ee=new Od;Ee.setAnimationLoop(he),this.setAnimationLoop=function(K){le=K},this.dispose=function(){}}};function lv(n,e){function t(p,g){p.matrixAutoUpdate===!0&&p.updateMatrix(),g.value.copy(p.matrix)}function i(p,g){g.color.getRGB(p.fogColor.value,Nd(n)),g.isFog?(p.fogNear.value=g.near,p.fogFar.value=g.far):g.isFogExp2&&(p.fogDensity.value=g.density)}function s(p,g,M,y,b){g.isMeshBasicMaterial||g.isMeshLambertMaterial?r(p,g):g.isMeshToonMaterial?(r(p,g),f(p,g)):g.isMeshPhongMaterial?(r(p,g),h(p,g)):g.isMeshStandardMaterial?(r(p,g),u(p,g),g.isMeshPhysicalMaterial&&d(p,g,b)):g.isMeshMatcapMaterial?(r(p,g),m(p,g)):g.isMeshDepthMaterial?r(p,g):g.isMeshDistanceMaterial?(r(p,g),_(p,g)):g.isMeshNormalMaterial?r(p,g):g.isLineBasicMaterial?(o(p,g),g.isLineDashedMaterial&&a(p,g)):g.isPointsMaterial?l(p,g,M,y):g.isSpriteMaterial?c(p,g):g.isShadowMaterial?(p.color.value.copy(g.color),p.opacity.value=g.opacity):g.isShaderMaterial&&(g.uniformsNeedUpdate=!1)}function r(p,g){p.opacity.value=g.opacity,g.color&&p.diffuse.value.copy(g.color),g.emissive&&p.emissive.value.copy(g.emissive).multiplyScalar(g.emissiveIntensity),g.map&&(p.map.value=g.map,t(g.map,p.mapTransform)),g.alphaMap&&(p.alphaMap.value=g.alphaMap,t(g.alphaMap,p.alphaMapTransform)),g.bumpMap&&(p.bumpMap.value=g.bumpMap,t(g.bumpMap,p.bumpMapTransform),p.bumpScale.value=g.bumpScale,g.side===Yt&&(p.bumpScale.value*=-1)),g.normalMap&&(p.normalMap.value=g.normalMap,t(g.normalMap,p.normalMapTransform),p.normalScale.value.copy(g.normalScale),g.side===Yt&&p.normalScale.value.negate()),g.displacementMap&&(p.displacementMap.value=g.displacementMap,t(g.displacementMap,p.displacementMapTransform),p.displacementScale.value=g.displacementScale,p.displacementBias.value=g.displacementBias),g.emissiveMap&&(p.emissiveMap.value=g.emissiveMap,t(g.emissiveMap,p.emissiveMapTransform)),g.specularMap&&(p.specularMap.value=g.specularMap,t(g.specularMap,p.specularMapTransform)),g.alphaTest>0&&(p.alphaTest.value=g.alphaTest);let M=e.get(g).envMap;if(M&&(p.envMap.value=M,p.flipEnvMap.value=M.isCubeTexture&&M.isRenderTargetTexture===!1?-1:1,p.reflectivity.value=g.reflectivity,p.ior.value=g.ior,p.refractionRatio.value=g.refractionRatio),g.lightMap){p.lightMap.value=g.lightMap;let y=n._useLegacyLights===!0?Math.PI:1;p.lightMapIntensity.value=g.lightMapIntensity*y,t(g.lightMap,p.lightMapTransform)}g.aoMap&&(p.aoMap.value=g.aoMap,p.aoMapIntensity.value=g.aoMapIntensity,t(g.aoMap,p.aoMapTransform))}function o(p,g){p.diffuse.value.copy(g.color),p.opacity.value=g.opacity,g.map&&(p.map.value=g.map,t(g.map,p.mapTransform))}function a(p,g){p.dashSize.value=g.dashSize,p.totalSize.value=g.dashSize+g.gapSize,p.scale.value=g.scale}function l(p,g,M,y){p.diffuse.value.copy(g.color),p.opacity.value=g.opacity,p.size.value=g.size*M,p.scale.value=y*.5,g.map&&(p.map.value=g.map,t(g.map,p.uvTransform)),g.alphaMap&&(p.alphaMap.value=g.alphaMap,t(g.alphaMap,p.alphaMapTransform)),g.alphaTest>0&&(p.alphaTest.value=g.alphaTest)}function c(p,g){p.diffuse.value.copy(g.color),p.opacity.value=g.opacity,p.rotation.value=g.rotation,g.map&&(p.map.value=g.map,t(g.map,p.mapTransform)),g.alphaMap&&(p.alphaMap.value=g.alphaMap,t(g.alphaMap,p.alphaMapTransform)),g.alphaTest>0&&(p.alphaTest.value=g.alphaTest)}function h(p,g){p.specular.value.copy(g.specular),p.shininess.value=Math.max(g.shininess,1e-4)}function f(p,g){g.gradientMap&&(p.gradientMap.value=g.gradientMap)}function u(p,g){p.metalness.value=g.metalness,g.metalnessMap&&(p.metalnessMap.value=g.metalnessMap,t(g.metalnessMap,p.metalnessMapTransform)),p.roughness.value=g.roughness,g.roughnessMap&&(p.roughnessMap.value=g.roughnessMap,t(g.roughnessMap,p.roughnessMapTransform)),e.get(g).envMap&&(p.envMapIntensity.value=g.envMapIntensity)}function d(p,g,M){p.ior.value=g.ior,g.sheen>0&&(p.sheenColor.value.copy(g.sheenColor).multiplyScalar(g.sheen),p.sheenRoughness.value=g.sheenRoughness,g.sheenColorMap&&(p.sheenColorMap.value=g.sheenColorMap,t(g.sheenColorMap,p.sheenColorMapTransform)),g.sheenRoughnessMap&&(p.sheenRoughnessMap.value=g.sheenRoughnessMap,t(g.sheenRoughnessMap,p.sheenRoughnessMapTransform))),g.clearcoat>0&&(p.clearcoat.value=g.clearcoat,p.clearcoatRoughness.value=g.clearcoatRoughness,g.clearcoatMap&&(p.clearcoatMap.value=g.clearcoatMap,t(g.clearcoatMap,p.clearcoatMapTransform)),g.clearcoatRoughnessMap&&(p.clearcoatRoughnessMap.value=g.clearcoatRoughnessMap,t(g.clearcoatRoughnessMap,p.clearcoatRoughnessMapTransform)),g.clearcoatNormalMap&&(p.clearcoatNormalMap.value=g.clearcoatNormalMap,t(g.clearcoatNormalMap,p.clearcoatNormalMapTransform),p.clearcoatNormalScale.value.copy(g.clearcoatNormalScale),g.side===Yt&&p.clearcoatNormalScale.value.negate())),g.iridescence>0&&(p.iridescence.value=g.iridescence,p.iridescenceIOR.value=g.iridescenceIOR,p.iridescenceThicknessMinimum.value=g.iridescenceThicknessRange[0],p.iridescenceThicknessMaximum.value=g.iridescenceThicknessRange[1],g.iridescenceMap&&(p.iridescenceMap.value=g.iridescenceMap,t(g.iridescenceMap,p.iridescenceMapTransform)),g.iridescenceThicknessMap&&(p.iridescenceThicknessMap.value=g.iridescenceThicknessMap,t(g.iridescenceThicknessMap,p.iridescenceThicknessMapTransform))),g.transmission>0&&(p.transmission.value=g.transmission,p.transmissionSamplerMap.value=M.texture,p.transmissionSamplerSize.value.set(M.width,M.height),g.transmissionMap&&(p.transmissionMap.value=g.transmissionMap,t(g.transmissionMap,p.transmissionMapTransform)),p.thickness.value=g.thickness,g.thicknessMap&&(p.thicknessMap.value=g.thicknessMap,t(g.thicknessMap,p.thicknessMapTransform)),p.attenuationDistance.value=g.attenuationDistance,p.attenuationColor.value.copy(g.attenuationColor)),g.anisotropy>0&&(p.anisotropyVector.value.set(g.anisotropy*Math.cos(g.anisotropyRotation),g.anisotropy*Math.sin(g.anisotropyRotation)),g.anisotropyMap&&(p.anisotropyMap.value=g.anisotropyMap,t(g.anisotropyMap,p.anisotropyMapTransform))),p.specularIntensity.value=g.specularIntensity,p.specularColor.value.copy(g.specularColor),g.specularColorMap&&(p.specularColorMap.value=g.specularColorMap,t(g.specularColorMap,p.specularColorMapTransform)),g.specularIntensityMap&&(p.specularIntensityMap.value=g.specularIntensityMap,t(g.specularIntensityMap,p.specularIntensityMapTransform))}function m(p,g){g.matcap&&(p.matcap.value=g.matcap)}function _(p,g){let M=e.get(g).light;p.referencePosition.value.setFromMatrixPosition(M.matrixWorld),p.nearDistance.value=M.shadow.camera.near,p.farDistance.value=M.shadow.camera.far}return{refreshFogUniforms:i,refreshMaterialUniforms:s}}function cv(n,e,t,i){let s={},r={},o=[],a=t.isWebGL2?n.getParameter(n.MAX_UNIFORM_BUFFER_BINDINGS):0;function l(M,y){let b=y.program;i.uniformBlockBinding(M,b)}function c(M,y){let b=s[M.id];b===void 0&&(m(M),b=h(M),s[M.id]=b,M.addEventListener("dispose",p));let I=y.program;i.updateUBOMapping(M,I);let A=e.render.frame;r[M.id]!==A&&(u(M),r[M.id]=A)}function h(M){let y=f();M.__bindingPointIndex=y;let b=n.createBuffer(),I=M.__size,A=M.usage;return n.bindBuffer(n.UNIFORM_BUFFER,b),n.bufferData(n.UNIFORM_BUFFER,I,A),n.bindBuffer(n.UNIFORM_BUFFER,null),n.bindBufferBase(n.UNIFORM_BUFFER,y,b),b}function f(){for(let M=0;M<a;M++)if(o.indexOf(M)===-1)return o.push(M),M;return console.error("THREE.WebGLRenderer: Maximum number of simultaneously usable uniforms groups reached."),0}function u(M){let y=s[M.id],b=M.uniforms,I=M.__cache;n.bindBuffer(n.UNIFORM_BUFFER,y);for(let A=0,T=b.length;A<T;A++){let z=Array.isArray(b[A])?b[A]:[b[A]];for(let E=0,v=z.length;E<v;E++){let L=z[E];if(d(L,A,E,I)===!0){let N=L.__offset,W=Array.isArray(L.value)?L.value:[L.value],C=0;for(let B=0;B<W.length;B++){let G=W[B],Y=_(G);typeof G=="number"||typeof G=="boolean"?(L.__data[0]=G,n.bufferSubData(n.UNIFORM_BUFFER,N+C,L.__data)):G.isMatrix3?(L.__data[0]=G.elements[0],L.__data[1]=G.elements[1],L.__data[2]=G.elements[2],L.__data[3]=0,L.__data[4]=G.elements[3],L.__data[5]=G.elements[4],L.__data[6]=G.elements[5],L.__data[7]=0,L.__data[8]=G.elements[6],L.__data[9]=G.elements[7],L.__data[10]=G.elements[8],L.__data[11]=0):(G.toArray(L.__data,C),C+=Y.storage/Float32Array.BYTES_PER_ELEMENT)}n.bufferSubData(n.UNIFORM_BUFFER,N,L.__data)}}}n.bindBuffer(n.UNIFORM_BUFFER,null)}function d(M,y,b,I){let A=M.value,T=y+"_"+b;if(I[T]===void 0)return typeof A=="number"||typeof A=="boolean"?I[T]=A:I[T]=A.clone(),!0;{let z=I[T];if(typeof A=="number"||typeof A=="boolean"){if(z!==A)return I[T]=A,!0}else if(z.equals(A)===!1)return z.copy(A),!0}return!1}function m(M){let y=M.uniforms,b=0,I=16;for(let T=0,z=y.length;T<z;T++){let E=Array.isArray(y[T])?y[T]:[y[T]];for(let v=0,L=E.length;v<L;v++){let N=E[v],W=Array.isArray(N.value)?N.value:[N.value];for(let C=0,B=W.length;C<B;C++){let G=W[C],Y=_(G),Q=b%I;Q!==0&&I-Q<Y.boundary&&(b+=I-Q),N.__data=new Float32Array(Y.storage/Float32Array.BYTES_PER_ELEMENT),N.__offset=b,b+=Y.storage}}}let A=b%I;return A>0&&(b+=I-A),M.__size=b,M.__cache={},this}function _(M){let y={boundary:0,storage:0};return typeof M=="number"||typeof M=="boolean"?(y.boundary=4,y.storage=4):M.isVector2?(y.boundary=8,y.storage=8):M.isVector3||M.isColor?(y.boundary=16,y.storage=12):M.isVector4?(y.boundary=16,y.storage=16):M.isMatrix3?(y.boundary=48,y.storage=48):M.isMatrix4?(y.boundary=64,y.storage=64):M.isTexture?console.warn("THREE.WebGLRenderer: Texture samplers can not be part of an uniforms group."):console.warn("THREE.WebGLRenderer: Unsupported uniform value type.",M),y}function p(M){let y=M.target;y.removeEventListener("dispose",p);let b=o.indexOf(y.__bindingPointIndex);o.splice(b,1),n.deleteBuffer(s[y.id]),delete s[y.id],delete r[y.id]}function g(){for(let M in s)n.deleteBuffer(s[M]);o=[],s={},r={}}return{bind:l,update:c,dispose:g}}var go=class{constructor(e={}){let{canvas:t=vm(),context:i=null,depth:s=!0,stencil:r=!0,alpha:o=!1,antialias:a=!1,premultipliedAlpha:l=!0,preserveDrawingBuffer:c=!1,powerPreference:h="default",failIfMajorPerformanceCaveat:f=!1}=e;this.isWebGLRenderer=!0;let u;i!==null?u=i.getContextAttributes().alpha:u=o;let d=new Uint32Array(4),m=new Int32Array(4),_=null,p=null,g=[],M=[];this.domElement=t,this.debug={checkShaderErrors:!0,onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this._outputColorSpace=kt,this._useLegacyLights=!1,this.toneMapping=ji,this.toneMappingExposure=1;let y=this,b=!1,I=0,A=0,T=null,z=-1,E=null,v=new Ut,L=new Ut,N=null,W=new me(0),C=0,B=t.width,G=t.height,Y=1,Q=null,j=null,le=new Ut(0,0,B,G),he=new Ut(0,0,B,G),Ee=!1,K=new mo,ce=!1,Te=!1,De=null,Ce=new bt,Be=new $,Xe=new x,Ie={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0};function qe(){return T===null?Y:1}let O=i;function ge(P,H){for(let q=0;q<P.length;q++){let Z=P[q],X=t.getContext(Z,H);if(X!==null)return X}return null}try{let P={alpha:!0,depth:s,stencil:r,antialias:a,premultipliedAlpha:l,preserveDrawingBuffer:c,powerPreference:h,failIfMajorPerformanceCaveat:f};if("setAttribute"in t&&t.setAttribute("data-engine",`three.js r${Ph}`),t.addEventListener("webglcontextlost",ve,!1),t.addEventListener("webglcontextrestored",k,!1),t.addEventListener("webglcontextcreationerror",ye,!1),O===null){let H=["webgl2","webgl","experimental-webgl"];if(y.isWebGL1Renderer===!0&&H.shift(),O=ge(H,P),O===null)throw ge(H)?new Error("Error creating WebGL context with your selected attributes."):new Error("Error creating WebGL context.")}typeof WebGLRenderingContext<"u"&&O instanceof WebGLRenderingContext&&console.warn("THREE.WebGLRenderer: WebGL 1 support was deprecated in r153 and will be removed in r163."),O.getShaderPrecisionFormat===void 0&&(O.getShaderPrecisionFormat=function(){return{rangeMin:1,rangeMax:1,precision:1}})}catch(P){throw console.error("THREE.WebGLRenderer: "+P.message),P}let ee,de,te,Ue,we,R,S,V,ue,re,ie,Pe,Me,Ae,Fe,Je,oe,at,D,ae,xe,pe,Ne,lt;function ft(){ee=new R_(O),de=new M_(O,ee,e),ee.init(de),pe=new ov(O,ee,de),te=new sv(O,ee,de),Ue=new I_(O),we=new q1,R=new rv(O,ee,te,we,de,pe,Ue),S=new S_(y),V=new A_(y),ue=new km(O,de),Ne=new x_(O,ee,ue,de),re=new C_(O,ue,Ue,Ne),ie=new N_(O,re,ue,Ue),D=new U_(O,de,R),Je=new E_(we),Pe=new X1(y,S,V,ee,de,Ne,Je),Me=new lv(y,we),Ae=new Z1,Fe=new ev(ee,de),at=new v_(y,S,V,te,ie,u,l),oe=new iv(y,ie,de),lt=new cv(O,Ue,de,te),ae=new b_(O,ee,Ue,de),xe=new P_(O,ee,Ue,de),Ue.programs=Pe.programs,y.capabilities=de,y.extensions=ee,y.properties=we,y.renderLists=Ae,y.shadowMap=oe,y.state=te,y.info=Ue}ft();let rt=new ah(y,O);this.xr=rt,this.getContext=function(){return O},this.getContextAttributes=function(){return O.getContextAttributes()},this.forceContextLoss=function(){let P=ee.get("WEBGL_lose_context");P&&P.loseContext()},this.forceContextRestore=function(){let P=ee.get("WEBGL_lose_context");P&&P.restoreContext()},this.getPixelRatio=function(){return Y},this.setPixelRatio=function(P){P!==void 0&&(Y=P,this.setSize(B,G,!1))},this.getSize=function(P){return P.set(B,G)},this.setSize=function(P,H,q=!0){if(rt.isPresenting){console.warn("THREE.WebGLRenderer: Can't change size while VR device is presenting.");return}B=P,G=H,t.width=Math.floor(P*Y),t.height=Math.floor(H*Y),q===!0&&(t.style.width=P+"px",t.style.height=H+"px"),this.setViewport(0,0,P,H)},this.getDrawingBufferSize=function(P){return P.set(B*Y,G*Y).floor()},this.setDrawingBufferSize=function(P,H,q){B=P,G=H,Y=q,t.width=Math.floor(P*q),t.height=Math.floor(H*q),this.setViewport(0,0,P,H)},this.getCurrentViewport=function(P){return P.copy(v)},this.getViewport=function(P){return P.copy(le)},this.setViewport=function(P,H,q,Z){P.isVector4?le.set(P.x,P.y,P.z,P.w):le.set(P,H,q,Z),te.viewport(v.copy(le).multiplyScalar(Y).floor())},this.getScissor=function(P){return P.copy(he)},this.setScissor=function(P,H,q,Z){P.isVector4?he.set(P.x,P.y,P.z,P.w):he.set(P,H,q,Z),te.scissor(L.copy(he).multiplyScalar(Y).floor())},this.getScissorTest=function(){return Ee},this.setScissorTest=function(P){te.setScissorTest(Ee=P)},this.setOpaqueSort=function(P){Q=P},this.setTransparentSort=function(P){j=P},this.getClearColor=function(P){return P.copy(at.getClearColor())},this.setClearColor=function(){at.setClearColor.apply(at,arguments)},this.getClearAlpha=function(){return at.getClearAlpha()},this.setClearAlpha=function(){at.setClearAlpha.apply(at,arguments)},this.clear=function(P=!0,H=!0,q=!0){let Z=0;if(P){let X=!1;if(T!==null){let Re=T.texture.format;X=Re===Rd||Re===Ad||Re===wd}if(X){let Re=T.texture.type,ze=Re===Qi||Re===Zi||Re===Oh||Re===Es||Re===Sd||Re===Td,Ge=at.getClearColor(),Ye=at.getClearAlpha(),ot=Ge.r,$e=Ge.g,et=Ge.b;ze?(d[0]=ot,d[1]=$e,d[2]=et,d[3]=Ye,O.clearBufferuiv(O.COLOR,0,d)):(m[0]=ot,m[1]=$e,m[2]=et,m[3]=Ye,O.clearBufferiv(O.COLOR,0,m))}else Z|=O.COLOR_BUFFER_BIT}H&&(Z|=O.DEPTH_BUFFER_BIT),q&&(Z|=O.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),O.clear(Z)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.dispose=function(){t.removeEventListener("webglcontextlost",ve,!1),t.removeEventListener("webglcontextrestored",k,!1),t.removeEventListener("webglcontextcreationerror",ye,!1),Ae.dispose(),Fe.dispose(),we.dispose(),S.dispose(),V.dispose(),ie.dispose(),Ne.dispose(),lt.dispose(),Pe.dispose(),rt.dispose(),rt.removeEventListener("sessionstart",yn),rt.removeEventListener("sessionend",Ct),De&&(De.dispose(),De=null),_n.stop()};function ve(P){P.preventDefault(),console.log("THREE.WebGLRenderer: Context Lost."),b=!0}function k(){console.log("THREE.WebGLRenderer: Context Restored."),b=!1;let P=Ue.autoReset,H=oe.enabled,q=oe.autoUpdate,Z=oe.needsUpdate,X=oe.type;ft(),Ue.autoReset=P,oe.enabled=H,oe.autoUpdate=q,oe.needsUpdate=Z,oe.type=X}function ye(P){console.error("THREE.WebGLRenderer: A WebGL context could not be created. Reason: ",P.statusMessage)}function _e(P){let H=P.target;H.removeEventListener("dispose",_e),ke(H)}function ke(P){Oe(P),we.remove(P)}function Oe(P){let H=we.get(P).programs;H!==void 0&&(H.forEach(function(q){Pe.releaseProgram(q)}),P.isShaderMaterial&&Pe.releaseShaderCache(P))}this.renderBufferDirect=function(P,H,q,Z,X,Re){H===null&&(H=Ie);let ze=X.isMesh&&X.matrixWorld.determinant()<0,Ge=l0(P,H,q,Z,X);te.setMaterial(Z,ze);let Ye=q.index,ot=1;if(Z.wireframe===!0){if(Ye=re.getWireframeAttribute(q),Ye===void 0)return;ot=2}let $e=q.drawRange,et=q.attributes.position,Ht=$e.start*ot,Cn=($e.start+$e.count)*ot;Re!==null&&(Ht=Math.max(Ht,Re.start*ot),Cn=Math.min(Cn,(Re.start+Re.count)*ot)),Ye!==null?(Ht=Math.max(Ht,0),Cn=Math.min(Cn,Ye.count)):et!=null&&(Ht=Math.max(Ht,0),Cn=Math.min(Cn,et.count));let Qt=Cn-Ht;if(Qt<0||Qt===1/0)return;Ne.setup(X,Z,Ge,q,Ye);let Ei,Nt=ae;if(Ye!==null&&(Ei=ue.get(Ye),Nt=xe,Nt.setIndex(Ei)),X.isMesh)Z.wireframe===!0?(te.setLineWidth(Z.wireframeLinewidth*qe()),Nt.setMode(O.LINES)):Nt.setMode(O.TRIANGLES);else if(X.isLine){let ct=Z.linewidth;ct===void 0&&(ct=1),te.setLineWidth(ct*qe()),X.isLineSegments?Nt.setMode(O.LINES):X.isLineLoop?Nt.setMode(O.LINE_LOOP):Nt.setMode(O.LINE_STRIP)}else X.isPoints?Nt.setMode(O.POINTS):X.isSprite&&Nt.setMode(O.TRIANGLES);if(X.isBatchedMesh)Nt.renderMultiDraw(X._multiDrawStarts,X._multiDrawCounts,X._multiDrawCount);else if(X.isInstancedMesh)Nt.renderInstances(Ht,Qt,X.count);else if(q.isInstancedBufferGeometry){let ct=q._maxInstanceCount!==void 0?q._maxInstanceCount:1/0,ec=Math.min(q.instanceCount,ct);Nt.renderInstances(Ht,Qt,ec)}else Nt.render(Ht,Qt)};function pt(P,H,q){P.transparent===!0&&P.side===dt&&P.forceSinglePass===!1?(P.side=Yt,P.needsUpdate=!0,jo(P,H,q),P.side=di,P.needsUpdate=!0,jo(P,H,q),P.side=dt):jo(P,H,q)}this.compile=function(P,H,q=null){q===null&&(q=P),p=Fe.get(q),p.init(),M.push(p),q.traverseVisible(function(X){X.isLight&&X.layers.test(H.layers)&&(p.pushLight(X),X.castShadow&&p.pushShadow(X))}),P!==q&&P.traverseVisible(function(X){X.isLight&&X.layers.test(H.layers)&&(p.pushLight(X),X.castShadow&&p.pushShadow(X))}),p.setupLights(y._useLegacyLights);let Z=new Set;return P.traverse(function(X){let Re=X.material;if(Re)if(Array.isArray(Re))for(let ze=0;ze<Re.length;ze++){let Ge=Re[ze];pt(Ge,q,X),Z.add(Ge)}else pt(Re,q,X),Z.add(Re)}),M.pop(),p=null,Z},this.compileAsync=function(P,H,q=null){let Z=this.compile(P,H,q);return new Promise(X=>{function Re(){if(Z.forEach(function(ze){we.get(ze).currentProgram.isReady()&&Z.delete(ze)}),Z.size===0){X(P);return}setTimeout(Re,10)}ee.get("KHR_parallel_shader_compile")!==null?Re():setTimeout(Re,10)})};let mt=null;function jt(P){mt&&mt(P)}function yn(){_n.stop()}function Ct(){_n.start()}let _n=new Od;_n.setAnimationLoop(jt),typeof self<"u"&&_n.setContext(self),this.setAnimationLoop=function(P){mt=P,rt.setAnimationLoop(P),P===null?_n.stop():_n.start()},rt.addEventListener("sessionstart",yn),rt.addEventListener("sessionend",Ct),this.render=function(P,H){if(H!==void 0&&H.isCamera!==!0){console.error("THREE.WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(b===!0)return;P.matrixWorldAutoUpdate===!0&&P.updateMatrixWorld(),H.parent===null&&H.matrixWorldAutoUpdate===!0&&H.updateMatrixWorld(),rt.enabled===!0&&rt.isPresenting===!0&&(rt.cameraAutoUpdate===!0&&rt.updateCamera(H),H=rt.getCamera()),P.isScene===!0&&P.onBeforeRender(y,P,H,T),p=Fe.get(P,M.length),p.init(),M.push(p),Ce.multiplyMatrices(H.projectionMatrix,H.matrixWorldInverse),K.setFromProjectionMatrix(Ce),Te=this.localClippingEnabled,ce=Je.init(this.clippingPlanes,Te),_=Ae.get(P,g.length),_.init(),g.push(_),li(P,H,0,y.sortObjects),_.finish(),y.sortObjects===!0&&_.sort(Q,j),this.info.render.frame++,ce===!0&&Je.beginShadows();let q=p.state.shadowsArray;if(oe.render(q,P,H),ce===!0&&Je.endShadows(),this.info.autoReset===!0&&this.info.reset(),at.render(_,P),p.setupLights(y._useLegacyLights),H.isArrayCamera){let Z=H.cameras;for(let X=0,Re=Z.length;X<Re;X++){let ze=Z[X];Du(_,P,ze,ze.viewport)}}else Du(_,P,H);T!==null&&(R.updateMultisampleRenderTarget(T),R.updateRenderTargetMipmap(T)),P.isScene===!0&&P.onAfterRender(y,P,H),Ne.resetDefaultState(),z=-1,E=null,M.pop(),M.length>0?p=M[M.length-1]:p=null,g.pop(),g.length>0?_=g[g.length-1]:_=null};function li(P,H,q,Z){if(P.visible===!1)return;if(P.layers.test(H.layers)){if(P.isGroup)q=P.renderOrder;else if(P.isLOD)P.autoUpdate===!0&&P.update(H);else if(P.isLight)p.pushLight(P),P.castShadow&&p.pushShadow(P);else if(P.isSprite){if(!P.frustumCulled||K.intersectsSprite(P)){Z&&Xe.setFromMatrixPosition(P.matrixWorld).applyMatrix4(Ce);let ze=ie.update(P),Ge=P.material;Ge.visible&&_.push(P,ze,Ge,q,Xe.z,null)}}else if((P.isMesh||P.isLine||P.isPoints)&&(!P.frustumCulled||K.intersectsObject(P))){let ze=ie.update(P),Ge=P.material;if(Z&&(P.boundingSphere!==void 0?(P.boundingSphere===null&&P.computeBoundingSphere(),Xe.copy(P.boundingSphere.center)):(ze.boundingSphere===null&&ze.computeBoundingSphere(),Xe.copy(ze.boundingSphere.center)),Xe.applyMatrix4(P.matrixWorld).applyMatrix4(Ce)),Array.isArray(Ge)){let Ye=ze.groups;for(let ot=0,$e=Ye.length;ot<$e;ot++){let et=Ye[ot],Ht=Ge[et.materialIndex];Ht&&Ht.visible&&_.push(P,ze,Ht,q,Xe.z,et)}}else Ge.visible&&_.push(P,ze,Ge,q,Xe.z,null)}}let Re=P.children;for(let ze=0,Ge=Re.length;ze<Ge;ze++)li(Re[ze],H,q,Z)}function Du(P,H,q,Z){let X=P.opaque,Re=P.transmissive,ze=P.transparent;p.setupLightsView(q),ce===!0&&Je.setGlobalState(y.clippingPlanes,q),Re.length>0&&a0(X,Re,H,q),Z&&te.viewport(v.copy(Z)),X.length>0&&$o(X,H,q),Re.length>0&&$o(Re,H,q),ze.length>0&&$o(ze,H,q),te.buffers.depth.setTest(!0),te.buffers.depth.setMask(!0),te.buffers.color.setMask(!0),te.setPolygonOffset(!1)}function a0(P,H,q,Z){if((q.isScene===!0?q.overrideMaterial:null)!==null)return;let Re=de.isWebGL2;De===null&&(De=new sn(1,1,{generateMipmaps:!0,type:ee.has("EXT_color_buffer_half_float")?Dn:Qi,minFilter:uo,samples:Re?4:0})),y.getDrawingBufferSize(Be),Re?De.setSize(Be.x,Be.y):De.setSize(Oa(Be.x),Oa(Be.y));let ze=y.getRenderTarget();y.setRenderTarget(De),y.getClearColor(W),C=y.getClearAlpha(),C<1&&y.setClearColor(16777215,.5),y.clear();let Ge=y.toneMapping;y.toneMapping=ji,$o(P,q,Z),R.updateMultisampleRenderTarget(De),R.updateRenderTargetMipmap(De);let Ye=!1;for(let ot=0,$e=H.length;ot<$e;ot++){let et=H[ot],Ht=et.object,Cn=et.geometry,Qt=et.material,Ei=et.group;if(Qt.side===dt&&Ht.layers.test(Z.layers)){let Nt=Qt.side;Qt.side=Yt,Qt.needsUpdate=!0,Uu(Ht,q,Z,Cn,Qt,Ei),Qt.side=Nt,Qt.needsUpdate=!0,Ye=!0}}Ye===!0&&(R.updateMultisampleRenderTarget(De),R.updateRenderTargetMipmap(De)),y.setRenderTarget(ze),y.setClearColor(W,C),y.toneMapping=Ge}function $o(P,H,q){let Z=H.isScene===!0?H.overrideMaterial:null;for(let X=0,Re=P.length;X<Re;X++){let ze=P[X],Ge=ze.object,Ye=ze.geometry,ot=Z===null?ze.material:Z,$e=ze.group;Ge.layers.test(q.layers)&&Uu(Ge,H,q,Ye,ot,$e)}}function Uu(P,H,q,Z,X,Re){P.onBeforeRender(y,H,q,Z,X,Re),P.modelViewMatrix.multiplyMatrices(q.matrixWorldInverse,P.matrixWorld),P.normalMatrix.getNormalMatrix(P.modelViewMatrix),X.onBeforeRender(y,H,q,Z,P,Re),X.transparent===!0&&X.side===dt&&X.forceSinglePass===!1?(X.side=Yt,X.needsUpdate=!0,y.renderBufferDirect(q,H,Z,X,P,Re),X.side=di,X.needsUpdate=!0,y.renderBufferDirect(q,H,Z,X,P,Re),X.side=dt):y.renderBufferDirect(q,H,Z,X,P,Re),P.onAfterRender(y,H,q,Z,X,Re)}function jo(P,H,q){H.isScene!==!0&&(H=Ie);let Z=we.get(P),X=p.state.lights,Re=p.state.shadowsArray,ze=X.state.version,Ge=Pe.getParameters(P,X.state,Re,H,q),Ye=Pe.getProgramCacheKey(Ge),ot=Z.programs;Z.environment=P.isMeshStandardMaterial?H.environment:null,Z.fog=H.fog,Z.envMap=(P.isMeshStandardMaterial?V:S).get(P.envMap||Z.environment),ot===void 0&&(P.addEventListener("dispose",_e),ot=new Map,Z.programs=ot);let $e=ot.get(Ye);if($e!==void 0){if(Z.currentProgram===$e&&Z.lightsStateVersion===ze)return Ou(P,Ge),$e}else Ge.uniforms=Pe.getUniforms(P),P.onBuild(q,Ge,y),P.onBeforeCompile(Ge,y),$e=Pe.acquireProgram(Ge,Ye),ot.set(Ye,$e),Z.uniforms=Ge.uniforms;let et=Z.uniforms;return(!P.isShaderMaterial&&!P.isRawShaderMaterial||P.clipping===!0)&&(et.clippingPlanes=Je.uniform),Ou(P,Ge),Z.needsLights=h0(P),Z.lightsStateVersion=ze,Z.needsLights&&(et.ambientLightColor.value=X.state.ambient,et.lightProbe.value=X.state.probe,et.directionalLights.value=X.state.directional,et.directionalLightShadows.value=X.state.directionalShadow,et.spotLights.value=X.state.spot,et.spotLightShadows.value=X.state.spotShadow,et.rectAreaLights.value=X.state.rectArea,et.ltc_1.value=X.state.rectAreaLTC1,et.ltc_2.value=X.state.rectAreaLTC2,et.pointLights.value=X.state.point,et.pointLightShadows.value=X.state.pointShadow,et.hemisphereLights.value=X.state.hemi,et.directionalShadowMap.value=X.state.directionalShadowMap,et.directionalShadowMatrix.value=X.state.directionalShadowMatrix,et.spotShadowMap.value=X.state.spotShadowMap,et.spotLightMatrix.value=X.state.spotLightMatrix,et.spotLightMap.value=X.state.spotLightMap,et.pointShadowMap.value=X.state.pointShadowMap,et.pointShadowMatrix.value=X.state.pointShadowMatrix),Z.currentProgram=$e,Z.uniformsList=null,$e}function Nu(P){if(P.uniformsList===null){let H=P.currentProgram.getUniforms();P.uniformsList=pr.seqWithValue(H.seq,P.uniforms)}return P.uniformsList}function Ou(P,H){let q=we.get(P);q.outputColorSpace=H.outputColorSpace,q.batching=H.batching,q.instancing=H.instancing,q.instancingColor=H.instancingColor,q.skinning=H.skinning,q.morphTargets=H.morphTargets,q.morphNormals=H.morphNormals,q.morphColors=H.morphColors,q.morphTargetsCount=H.morphTargetsCount,q.numClippingPlanes=H.numClippingPlanes,q.numIntersection=H.numClipIntersection,q.vertexAlphas=H.vertexAlphas,q.vertexTangents=H.vertexTangents,q.toneMapping=H.toneMapping}function l0(P,H,q,Z,X){H.isScene!==!0&&(H=Ie),R.resetTextureUnits();let Re=H.fog,ze=Z.isMeshStandardMaterial?H.environment:null,Ge=T===null?y.outputColorSpace:T.isXRRenderTarget===!0?T.texture.colorSpace:Ii,Ye=(Z.isMeshStandardMaterial?V:S).get(Z.envMap||ze),ot=Z.vertexColors===!0&&!!q.attributes.color&&q.attributes.color.itemSize===4,$e=!!q.attributes.tangent&&(!!Z.normalMap||Z.anisotropy>0),et=!!q.morphAttributes.position,Ht=!!q.morphAttributes.normal,Cn=!!q.morphAttributes.color,Qt=ji;Z.toneMapped&&(T===null||T.isXRRenderTarget===!0)&&(Qt=y.toneMapping);let Ei=q.morphAttributes.position||q.morphAttributes.normal||q.morphAttributes.color,Nt=Ei!==void 0?Ei.length:0,ct=we.get(Z),ec=p.state.lights;if(ce===!0&&(Te===!0||P!==E)){let kn=P===E&&Z.id===z;Je.setState(Z,P,kn)}let Ft=!1;Z.version===ct.__version?(ct.needsLights&&ct.lightsStateVersion!==ec.state.version||ct.outputColorSpace!==Ge||X.isBatchedMesh&&ct.batching===!1||!X.isBatchedMesh&&ct.batching===!0||X.isInstancedMesh&&ct.instancing===!1||!X.isInstancedMesh&&ct.instancing===!0||X.isSkinnedMesh&&ct.skinning===!1||!X.isSkinnedMesh&&ct.skinning===!0||X.isInstancedMesh&&ct.instancingColor===!0&&X.instanceColor===null||X.isInstancedMesh&&ct.instancingColor===!1&&X.instanceColor!==null||ct.envMap!==Ye||Z.fog===!0&&ct.fog!==Re||ct.numClippingPlanes!==void 0&&(ct.numClippingPlanes!==Je.numPlanes||ct.numIntersection!==Je.numIntersection)||ct.vertexAlphas!==ot||ct.vertexTangents!==$e||ct.morphTargets!==et||ct.morphNormals!==Ht||ct.morphColors!==Cn||ct.toneMapping!==Qt||de.isWebGL2===!0&&ct.morphTargetsCount!==Nt)&&(Ft=!0):(Ft=!0,ct.__version=Z.version);let ds=ct.currentProgram;Ft===!0&&(ds=jo(Z,H,X));let zu=!1,Jr=!1,tc=!1,hn=ds.getUniforms(),ps=ct.uniforms;if(te.useProgram(ds.program)&&(zu=!0,Jr=!0,tc=!0),Z.id!==z&&(z=Z.id,Jr=!0),zu||E!==P){hn.setValue(O,"projectionMatrix",P.projectionMatrix),hn.setValue(O,"viewMatrix",P.matrixWorldInverse);let kn=hn.map.cameraPosition;kn!==void 0&&kn.setValue(O,Xe.setFromMatrixPosition(P.matrixWorld)),de.logarithmicDepthBuffer&&hn.setValue(O,"logDepthBufFC",2/(Math.log(P.far+1)/Math.LN2)),(Z.isMeshPhongMaterial||Z.isMeshToonMaterial||Z.isMeshLambertMaterial||Z.isMeshBasicMaterial||Z.isMeshStandardMaterial||Z.isShaderMaterial)&&hn.setValue(O,"isOrthographic",P.isOrthographicCamera===!0),E!==P&&(E=P,Jr=!0,tc=!0)}if(X.isSkinnedMesh){hn.setOptional(O,X,"bindMatrix"),hn.setOptional(O,X,"bindMatrixInverse");let kn=X.skeleton;kn&&(de.floatVertexTextures?(kn.boneTexture===null&&kn.computeBoneTexture(),hn.setValue(O,"boneTexture",kn.boneTexture,R)):console.warn("THREE.WebGLRenderer: SkinnedMesh can only be used with WebGL 2. With WebGL 1 OES_texture_float and vertex textures support is required."))}X.isBatchedMesh&&(hn.setOptional(O,X,"batchingTexture"),hn.setValue(O,"batchingTexture",X._matricesTexture,R));let nc=q.morphAttributes;if((nc.position!==void 0||nc.normal!==void 0||nc.color!==void 0&&de.isWebGL2===!0)&&D.update(X,q,ds),(Jr||ct.receiveShadow!==X.receiveShadow)&&(ct.receiveShadow=X.receiveShadow,hn.setValue(O,"receiveShadow",X.receiveShadow)),Z.isMeshGouraudMaterial&&Z.envMap!==null&&(ps.envMap.value=Ye,ps.flipEnvMap.value=Ye.isCubeTexture&&Ye.isRenderTargetTexture===!1?-1:1),Jr&&(hn.setValue(O,"toneMappingExposure",y.toneMappingExposure),ct.needsLights&&c0(ps,tc),Re&&Z.fog===!0&&Me.refreshFogUniforms(ps,Re),Me.refreshMaterialUniforms(ps,Z,Y,G,De),pr.upload(O,Nu(ct),ps,R)),Z.isShaderMaterial&&Z.uniformsNeedUpdate===!0&&(pr.upload(O,Nu(ct),ps,R),Z.uniformsNeedUpdate=!1),Z.isSpriteMaterial&&hn.setValue(O,"center",X.center),hn.setValue(O,"modelViewMatrix",X.modelViewMatrix),hn.setValue(O,"normalMatrix",X.normalMatrix),hn.setValue(O,"modelMatrix",X.matrixWorld),Z.isShaderMaterial||Z.isRawShaderMaterial){let kn=Z.uniformsGroups;for(let ic=0,u0=kn.length;ic<u0;ic++)if(de.isWebGL2){let Fu=kn[ic];lt.update(Fu,ds),lt.bind(Fu,ds)}else console.warn("THREE.WebGLRenderer: Uniform Buffer Objects can only be used with WebGL 2.")}return ds}function c0(P,H){P.ambientLightColor.needsUpdate=H,P.lightProbe.needsUpdate=H,P.directionalLights.needsUpdate=H,P.directionalLightShadows.needsUpdate=H,P.pointLights.needsUpdate=H,P.pointLightShadows.needsUpdate=H,P.spotLights.needsUpdate=H,P.spotLightShadows.needsUpdate=H,P.rectAreaLights.needsUpdate=H,P.hemisphereLights.needsUpdate=H}function h0(P){return P.isMeshLambertMaterial||P.isMeshToonMaterial||P.isMeshPhongMaterial||P.isMeshStandardMaterial||P.isShadowMaterial||P.isShaderMaterial&&P.lights===!0}this.getActiveCubeFace=function(){return I},this.getActiveMipmapLevel=function(){return A},this.getRenderTarget=function(){return T},this.setRenderTargetTextures=function(P,H,q){we.get(P.texture).__webglTexture=H,we.get(P.depthTexture).__webglTexture=q;let Z=we.get(P);Z.__hasExternalTextures=!0,Z.__hasExternalTextures&&(Z.__autoAllocateDepthBuffer=q===void 0,Z.__autoAllocateDepthBuffer||ee.has("WEBGL_multisampled_render_to_texture")===!0&&(console.warn("THREE.WebGLRenderer: Render-to-texture extension was disabled because an external texture was provided"),Z.__useRenderToTexture=!1))},this.setRenderTargetFramebuffer=function(P,H){let q=we.get(P);q.__webglFramebuffer=H,q.__useDefaultFramebuffer=H===void 0},this.setRenderTarget=function(P,H=0,q=0){T=P,I=H,A=q;let Z=!0,X=null,Re=!1,ze=!1;if(P){let Ye=we.get(P);Ye.__useDefaultFramebuffer!==void 0?(te.bindFramebuffer(O.FRAMEBUFFER,null),Z=!1):Ye.__webglFramebuffer===void 0?R.setupRenderTarget(P):Ye.__hasExternalTextures&&R.rebindTextures(P,we.get(P.texture).__webglTexture,we.get(P.depthTexture).__webglTexture);let ot=P.texture;(ot.isData3DTexture||ot.isDataArrayTexture||ot.isCompressedArrayTexture)&&(ze=!0);let $e=we.get(P).__webglFramebuffer;P.isWebGLCubeRenderTarget?(Array.isArray($e[H])?X=$e[H][q]:X=$e[H],Re=!0):de.isWebGL2&&P.samples>0&&R.useMultisampledRTT(P)===!1?X=we.get(P).__webglMultisampledFramebuffer:Array.isArray($e)?X=$e[q]:X=$e,v.copy(P.viewport),L.copy(P.scissor),N=P.scissorTest}else v.copy(le).multiplyScalar(Y).floor(),L.copy(he).multiplyScalar(Y).floor(),N=Ee;if(te.bindFramebuffer(O.FRAMEBUFFER,X)&&de.drawBuffers&&Z&&te.drawBuffers(P,X),te.viewport(v),te.scissor(L),te.setScissorTest(N),Re){let Ye=we.get(P.texture);O.framebufferTexture2D(O.FRAMEBUFFER,O.COLOR_ATTACHMENT0,O.TEXTURE_CUBE_MAP_POSITIVE_X+H,Ye.__webglTexture,q)}else if(ze){let Ye=we.get(P.texture),ot=H||0;O.framebufferTextureLayer(O.FRAMEBUFFER,O.COLOR_ATTACHMENT0,Ye.__webglTexture,q||0,ot)}z=-1},this.readRenderTargetPixels=function(P,H,q,Z,X,Re,ze){if(!(P&&P.isWebGLRenderTarget)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let Ge=we.get(P).__webglFramebuffer;if(P.isWebGLCubeRenderTarget&&ze!==void 0&&(Ge=Ge[ze]),Ge){te.bindFramebuffer(O.FRAMEBUFFER,Ge);try{let Ye=P.texture,ot=Ye.format,$e=Ye.type;if(ot!==ni&&pe.convert(ot)!==O.getParameter(O.IMPLEMENTATION_COLOR_READ_FORMAT)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}let et=$e===Dn&&(ee.has("EXT_color_buffer_half_float")||de.isWebGL2&&ee.has("EXT_color_buffer_float"));if($e!==Qi&&pe.convert($e)!==O.getParameter(O.IMPLEMENTATION_COLOR_READ_TYPE)&&!($e===Ji&&(de.isWebGL2||ee.has("OES_texture_float")||ee.has("WEBGL_color_buffer_float")))&&!et){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}H>=0&&H<=P.width-Z&&q>=0&&q<=P.height-X&&O.readPixels(H,q,Z,X,pe.convert(ot),pe.convert($e),Re)}finally{let Ye=T!==null?we.get(T).__webglFramebuffer:null;te.bindFramebuffer(O.FRAMEBUFFER,Ye)}}},this.copyFramebufferToTexture=function(P,H,q=0){let Z=Math.pow(2,-q),X=Math.floor(H.image.width*Z),Re=Math.floor(H.image.height*Z);R.setTexture2D(H,0),O.copyTexSubImage2D(O.TEXTURE_2D,q,0,0,P.x,P.y,X,Re),te.unbindTexture()},this.copyTextureToTexture=function(P,H,q,Z=0){let X=H.image.width,Re=H.image.height,ze=pe.convert(q.format),Ge=pe.convert(q.type);R.setTexture2D(q,0),O.pixelStorei(O.UNPACK_FLIP_Y_WEBGL,q.flipY),O.pixelStorei(O.UNPACK_PREMULTIPLY_ALPHA_WEBGL,q.premultiplyAlpha),O.pixelStorei(O.UNPACK_ALIGNMENT,q.unpackAlignment),H.isDataTexture?O.texSubImage2D(O.TEXTURE_2D,Z,P.x,P.y,X,Re,ze,Ge,H.image.data):H.isCompressedTexture?O.compressedTexSubImage2D(O.TEXTURE_2D,Z,P.x,P.y,H.mipmaps[0].width,H.mipmaps[0].height,ze,H.mipmaps[0].data):O.texSubImage2D(O.TEXTURE_2D,Z,P.x,P.y,ze,Ge,H.image),Z===0&&q.generateMipmaps&&O.generateMipmap(O.TEXTURE_2D),te.unbindTexture()},this.copyTextureToTexture3D=function(P,H,q,Z,X=0){if(y.isWebGL1Renderer){console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: can only be used with WebGL2.");return}let Re=P.max.x-P.min.x+1,ze=P.max.y-P.min.y+1,Ge=P.max.z-P.min.z+1,Ye=pe.convert(Z.format),ot=pe.convert(Z.type),$e;if(Z.isData3DTexture)R.setTexture3D(Z,0),$e=O.TEXTURE_3D;else if(Z.isDataArrayTexture||Z.isCompressedArrayTexture)R.setTexture2DArray(Z,0),$e=O.TEXTURE_2D_ARRAY;else{console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: only supports THREE.DataTexture3D and THREE.DataTexture2DArray.");return}O.pixelStorei(O.UNPACK_FLIP_Y_WEBGL,Z.flipY),O.pixelStorei(O.UNPACK_PREMULTIPLY_ALPHA_WEBGL,Z.premultiplyAlpha),O.pixelStorei(O.UNPACK_ALIGNMENT,Z.unpackAlignment);let et=O.getParameter(O.UNPACK_ROW_LENGTH),Ht=O.getParameter(O.UNPACK_IMAGE_HEIGHT),Cn=O.getParameter(O.UNPACK_SKIP_PIXELS),Qt=O.getParameter(O.UNPACK_SKIP_ROWS),Ei=O.getParameter(O.UNPACK_SKIP_IMAGES),Nt=q.isCompressedTexture?q.mipmaps[X]:q.image;O.pixelStorei(O.UNPACK_ROW_LENGTH,Nt.width),O.pixelStorei(O.UNPACK_IMAGE_HEIGHT,Nt.height),O.pixelStorei(O.UNPACK_SKIP_PIXELS,P.min.x),O.pixelStorei(O.UNPACK_SKIP_ROWS,P.min.y),O.pixelStorei(O.UNPACK_SKIP_IMAGES,P.min.z),q.isDataTexture||q.isData3DTexture?O.texSubImage3D($e,X,H.x,H.y,H.z,Re,ze,Ge,Ye,ot,Nt.data):q.isCompressedArrayTexture?(console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: untested support for compressed srcTexture."),O.compressedTexSubImage3D($e,X,H.x,H.y,H.z,Re,ze,Ge,Ye,Nt.data)):O.texSubImage3D($e,X,H.x,H.y,H.z,Re,ze,Ge,Ye,ot,Nt),O.pixelStorei(O.UNPACK_ROW_LENGTH,et),O.pixelStorei(O.UNPACK_IMAGE_HEIGHT,Ht),O.pixelStorei(O.UNPACK_SKIP_PIXELS,Cn),O.pixelStorei(O.UNPACK_SKIP_ROWS,Qt),O.pixelStorei(O.UNPACK_SKIP_IMAGES,Ei),X===0&&Z.generateMipmaps&&O.generateMipmap($e),te.unbindTexture()},this.initTexture=function(P){P.isCubeTexture?R.setTextureCube(P,0):P.isData3DTexture?R.setTexture3D(P,0):P.isDataArrayTexture||P.isCompressedArrayTexture?R.setTexture2DArray(P,0):R.setTexture2D(P,0),te.unbindTexture()},this.resetState=function(){I=0,A=0,T=null,te.reset(),Ne.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return Pi}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;let t=this.getContext();t.drawingBufferColorSpace=e===zh?"display-p3":"srgb",t.unpackColorSpace=yt.workingColorSpace===cl?"display-p3":"srgb"}get outputEncoding(){return console.warn("THREE.WebGLRenderer: Property .outputEncoding has been removed. Use .outputColorSpace instead."),this.outputColorSpace===kt?Ts:Pd}set outputEncoding(e){console.warn("THREE.WebGLRenderer: Property .outputEncoding has been removed. Use .outputColorSpace instead."),this.outputColorSpace=e===Ts?kt:Ii}get useLegacyLights(){return console.warn("THREE.WebGLRenderer: The property .useLegacyLights has been deprecated. Migrate your lighting according to the following guide: https://discourse.threejs.org/t/updates-to-lighting-in-three-js-r155/53733."),this._useLegacyLights}set useLegacyLights(e){console.warn("THREE.WebGLRenderer: The property .useLegacyLights has been deprecated. Migrate your lighting according to the following guide: https://discourse.threejs.org/t/updates-to-lighting-in-three-js-r155/53733."),this._useLegacyLights=e}},lh=class extends go{};lh.prototype.isWebGL1Renderer=!0;var Mr=class extends rn{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(e,t){return super.copy(e,t),e.background!==null&&(this.background=e.background.clone()),e.environment!==null&&(this.environment=e.environment.clone()),e.fog!==null&&(this.fog=e.fog.clone()),this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,e.overrideMaterial!==null&&(this.overrideMaterial=e.overrideMaterial.clone()),this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){let t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),this.backgroundBlurriness>0&&(t.object.backgroundBlurriness=this.backgroundBlurriness),this.backgroundIntensity!==1&&(t.object.backgroundIntensity=this.backgroundIntensity),t}},ch=class{constructor(e,t){this.isInterleavedBuffer=!0,this.array=e,this.stride=t,this.count=e!==void 0?e.length/t:0,this.usage=Xc,this._updateRange={offset:0,count:-1},this.updateRanges=[],this.version=0,this.uuid=fi()}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}get updateRange(){return console.warn("THREE.InterleavedBuffer: updateRange() is deprecated and will be removed in r169. Use addUpdateRange() instead."),this._updateRange}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.array=new e.array.constructor(e.array),this.count=e.count,this.stride=e.stride,this.usage=e.usage,this}copyAt(e,t,i){e*=this.stride,i*=t.stride;for(let s=0,r=this.stride;s<r;s++)this.array[e+s]=t.array[i+s];return this}set(e,t=0){return this.array.set(e,t),this}clone(e){e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=fi()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=this.array.slice(0).buffer);let t=new this.array.constructor(e.arrayBuffers[this.array.buffer._uuid]),i=new this.constructor(t,this.stride);return i.setUsage(this.usage),i}onUpload(e){return this.onUploadCallback=e,this}toJSON(e){return e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=fi()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=Array.from(new Uint32Array(this.array.buffer))),{uuid:this.uuid,buffer:this.array.buffer._uuid,type:this.array.constructor.name,stride:this.stride}}},vn=new x,Ya=class n{constructor(e,t,i,s=!1){this.isInterleavedBufferAttribute=!0,this.name="",this.data=e,this.itemSize=t,this.offset=i,this.normalized=s}get count(){return this.data.count}get array(){return this.data.array}set needsUpdate(e){this.data.needsUpdate=e}applyMatrix4(e){for(let t=0,i=this.data.count;t<i;t++)vn.fromBufferAttribute(this,t),vn.applyMatrix4(e),this.setXYZ(t,vn.x,vn.y,vn.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)vn.fromBufferAttribute(this,t),vn.applyNormalMatrix(e),this.setXYZ(t,vn.x,vn.y,vn.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)vn.fromBufferAttribute(this,t),vn.transformDirection(e),this.setXYZ(t,vn.x,vn.y,vn.z);return this}setX(e,t){return this.normalized&&(t=xt(t,this.array)),this.data.array[e*this.data.stride+this.offset]=t,this}setY(e,t){return this.normalized&&(t=xt(t,this.array)),this.data.array[e*this.data.stride+this.offset+1]=t,this}setZ(e,t){return this.normalized&&(t=xt(t,this.array)),this.data.array[e*this.data.stride+this.offset+2]=t,this}setW(e,t){return this.normalized&&(t=xt(t,this.array)),this.data.array[e*this.data.stride+this.offset+3]=t,this}getX(e){let t=this.data.array[e*this.data.stride+this.offset];return this.normalized&&(t=hi(t,this.array)),t}getY(e){let t=this.data.array[e*this.data.stride+this.offset+1];return this.normalized&&(t=hi(t,this.array)),t}getZ(e){let t=this.data.array[e*this.data.stride+this.offset+2];return this.normalized&&(t=hi(t,this.array)),t}getW(e){let t=this.data.array[e*this.data.stride+this.offset+3];return this.normalized&&(t=hi(t,this.array)),t}setXY(e,t,i){return e=e*this.data.stride+this.offset,this.normalized&&(t=xt(t,this.array),i=xt(i,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this}setXYZ(e,t,i,s){return e=e*this.data.stride+this.offset,this.normalized&&(t=xt(t,this.array),i=xt(i,this.array),s=xt(s,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this.data.array[e+2]=s,this}setXYZW(e,t,i,s,r){return e=e*this.data.stride+this.offset,this.normalized&&(t=xt(t,this.array),i=xt(i,this.array),s=xt(s,this.array),r=xt(r,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this.data.array[e+2]=s,this.data.array[e+3]=r,this}clone(e){if(e===void 0){console.log("THREE.InterleavedBufferAttribute.clone(): Cloning an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let i=0;i<this.count;i++){let s=i*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)t.push(this.data.array[s+r])}return new pn(new this.array.constructor(t),this.itemSize,this.normalized)}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.clone(e)),new n(e.interleavedBuffers[this.data.uuid],this.itemSize,this.offset,this.normalized)}toJSON(e){if(e===void 0){console.log("THREE.InterleavedBufferAttribute.toJSON(): Serializing an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let i=0;i<this.count;i++){let s=i*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)t.push(this.data.array[s+r])}return{itemSize:this.itemSize,type:this.array.constructor.name,array:t,normalized:this.normalized}}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.toJSON(e)),{isInterleavedBufferAttribute:!0,itemSize:this.itemSize,data:this.data.uuid,offset:this.offset,normalized:this.normalized}}},As=class extends gi{constructor(e){super(),this.isSpriteMaterial=!0,this.type="SpriteMaterial",this.color=new me(16777215),this.map=null,this.alphaMap=null,this.rotation=0,this.sizeAttenuation=!0,this.transparent=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.alphaMap=e.alphaMap,this.rotation=e.rotation,this.sizeAttenuation=e.sizeAttenuation,this.fog=e.fog,this}},or,eo=new x,ar=new x,lr=new x,cr=new $,to=new $,Vd=new bt,ba=new x,no=new x,Ma=new x,od=new $,Dc=new $,ad=new $,Rs=class extends rn{constructor(e=new As){if(super(),this.isSprite=!0,this.type="Sprite",or===void 0){or=new Pt;let t=new Float32Array([-.5,-.5,0,0,0,.5,-.5,0,1,0,.5,.5,0,1,1,-.5,.5,0,0,1]),i=new ch(t,5);or.setIndex([0,1,2,0,2,3]),or.setAttribute("position",new Ya(i,3,0,!1)),or.setAttribute("uv",new Ya(i,2,3,!1))}this.geometry=or,this.material=e,this.center=new $(.5,.5)}raycast(e,t){e.camera===null&&console.error('THREE.Sprite: "Raycaster.camera" needs to be set in order to raycast against sprites.'),ar.setFromMatrixScale(this.matrixWorld),Vd.copy(e.camera.matrixWorld),this.modelViewMatrix.multiplyMatrices(e.camera.matrixWorldInverse,this.matrixWorld),lr.setFromMatrixPosition(this.modelViewMatrix),e.camera.isPerspectiveCamera&&this.material.sizeAttenuation===!1&&ar.multiplyScalar(-lr.z);let i=this.material.rotation,s,r;i!==0&&(r=Math.cos(i),s=Math.sin(i));let o=this.center;Ea(ba.set(-.5,-.5,0),lr,o,ar,s,r),Ea(no.set(.5,-.5,0),lr,o,ar,s,r),Ea(Ma.set(.5,.5,0),lr,o,ar,s,r),od.set(0,0),Dc.set(1,0),ad.set(1,1);let a=e.ray.intersectTriangle(ba,no,Ma,!1,eo);if(a===null&&(Ea(no.set(-.5,.5,0),lr,o,ar,s,r),Dc.set(0,1),a=e.ray.intersectTriangle(ba,Ma,no,!1,eo),a===null))return;let l=e.ray.origin.distanceTo(eo);l<e.near||l>e.far||t.push({distance:l,point:eo.clone(),uv:Ms.getInterpolation(eo,ba,no,Ma,od,Dc,ad,new $),face:null,object:this})}copy(e,t){return super.copy(e,t),e.center!==void 0&&this.center.copy(e.center),this.material=e.material,this}};function Ea(n,e,t,i,s,r){cr.subVectors(n,t).addScalar(.5).multiply(i),s!==void 0?(to.x=r*cr.x-s*cr.y,to.y=s*cr.x+r*cr.y):to.copy(cr),n.copy(e),n.x+=to.x,n.y+=to.y,n.applyMatrix4(Vd)}var Er=class extends gi{constructor(e){super(),this.isLineBasicMaterial=!0,this.type="LineBasicMaterial",this.color=new me(16777215),this.map=null,this.linewidth=1,this.linecap="round",this.linejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.linewidth=e.linewidth,this.linecap=e.linecap,this.linejoin=e.linejoin,this.fog=e.fog,this}},ld=new x,cd=new x,hd=new bt,Uc=new ws,Sa=new _r,Za=class extends rn{constructor(e=new Pt,t=new Er){super(),this.isLine=!0,this.type="Line",this.geometry=e,this.material=t,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,i=[0];for(let s=1,r=t.count;s<r;s++)ld.fromBufferAttribute(t,s-1),cd.fromBufferAttribute(t,s),i[s]=i[s-1],i[s]+=ld.distanceTo(cd);e.setAttribute("lineDistance",new je(i,1))}else console.warn("THREE.Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}raycast(e,t){let i=this.geometry,s=this.matrixWorld,r=e.params.Line.threshold,o=i.drawRange;if(i.boundingSphere===null&&i.computeBoundingSphere(),Sa.copy(i.boundingSphere),Sa.applyMatrix4(s),Sa.radius+=r,e.ray.intersectsSphere(Sa)===!1)return;hd.copy(s).invert(),Uc.copy(e.ray).applyMatrix4(hd);let a=r/((this.scale.x+this.scale.y+this.scale.z)/3),l=a*a,c=new x,h=new x,f=new x,u=new x,d=this.isLineSegments?2:1,m=i.index,p=i.attributes.position;if(m!==null){let g=Math.max(0,o.start),M=Math.min(m.count,o.start+o.count);for(let y=g,b=M-1;y<b;y+=d){let I=m.getX(y),A=m.getX(y+1);if(c.fromBufferAttribute(p,I),h.fromBufferAttribute(p,A),Uc.distanceSqToSegment(c,h,u,f)>l)continue;u.applyMatrix4(this.matrixWorld);let z=e.ray.origin.distanceTo(u);z<e.near||z>e.far||t.push({distance:z,point:f.clone().applyMatrix4(this.matrixWorld),index:y,face:null,faceIndex:null,object:this})}}else{let g=Math.max(0,o.start),M=Math.min(p.count,o.start+o.count);for(let y=g,b=M-1;y<b;y+=d){if(c.fromBufferAttribute(p,y),h.fromBufferAttribute(p,y+1),Uc.distanceSqToSegment(c,h,u,f)>l)continue;u.applyMatrix4(this.matrixWorld);let A=e.ray.origin.distanceTo(u);A<e.near||A>e.far||t.push({distance:A,point:f.clone().applyMatrix4(this.matrixWorld),index:y,face:null,faceIndex:null,object:this})}}}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}};var Cs=class extends Vn{constructor(e,t,i,s,r,o,a,l,c){super(e,t,i,s,r,o,a,l,c),this.isCanvasTexture=!0,this.needsUpdate=!0}},Wn=class{constructor(){this.type="Curve",this.arcLengthDivisions=200}getPoint(){return console.warn("THREE.Curve: .getPoint() not implemented."),null}getPointAt(e,t){let i=this.getUtoTmapping(e);return this.getPoint(i,t)}getPoints(e=5){let t=[];for(let i=0;i<=e;i++)t.push(this.getPoint(i/e));return t}getSpacedPoints(e=5){let t=[];for(let i=0;i<=e;i++)t.push(this.getPointAt(i/e));return t}getLength(){let e=this.getLengths();return e[e.length-1]}getLengths(e=this.arcLengthDivisions){if(this.cacheArcLengths&&this.cacheArcLengths.length===e+1&&!this.needsUpdate)return this.cacheArcLengths;this.needsUpdate=!1;let t=[],i,s=this.getPoint(0),r=0;t.push(0);for(let o=1;o<=e;o++)i=this.getPoint(o/e),r+=i.distanceTo(s),t.push(r),s=i;return this.cacheArcLengths=t,t}updateArcLengths(){this.needsUpdate=!0,this.getLengths()}getUtoTmapping(e,t){let i=this.getLengths(),s=0,r=i.length,o;t?o=t:o=e*i[r-1];let a=0,l=r-1,c;for(;a<=l;)if(s=Math.floor(a+(l-a)/2),c=i[s]-o,c<0)a=s+1;else if(c>0)l=s-1;else{l=s;break}if(s=l,i[s]===o)return s/(r-1);let h=i[s],u=i[s+1]-h,d=(o-h)/u;return(s+d)/(r-1)}getTangent(e,t){let s=e-1e-4,r=e+1e-4;s<0&&(s=0),r>1&&(r=1);let o=this.getPoint(s),a=this.getPoint(r),l=t||(o.isVector2?new $:new x);return l.copy(a).sub(o).normalize(),l}getTangentAt(e,t){let i=this.getUtoTmapping(e);return this.getTangent(i,t)}computeFrenetFrames(e,t){let i=new x,s=[],r=[],o=[],a=new x,l=new bt;for(let d=0;d<=e;d++){let m=d/e;s[d]=this.getTangentAt(m,new x)}r[0]=new x,o[0]=new x;let c=Number.MAX_VALUE,h=Math.abs(s[0].x),f=Math.abs(s[0].y),u=Math.abs(s[0].z);h<=c&&(c=h,i.set(1,0,0)),f<=c&&(c=f,i.set(0,1,0)),u<=c&&i.set(0,0,1),a.crossVectors(s[0],i).normalize(),r[0].crossVectors(s[0],a),o[0].crossVectors(s[0],r[0]);for(let d=1;d<=e;d++){if(r[d]=r[d-1].clone(),o[d]=o[d-1].clone(),a.crossVectors(s[d-1],s[d]),a.length()>Number.EPSILON){a.normalize();let m=Math.acos(Wt(s[d-1].dot(s[d]),-1,1));r[d].applyMatrix4(l.makeRotationAxis(a,m))}o[d].crossVectors(s[d],r[d])}if(t===!0){let d=Math.acos(Wt(r[0].dot(r[e]),-1,1));d/=e,s[0].dot(a.crossVectors(r[0],r[e]))>0&&(d=-d);for(let m=1;m<=e;m++)r[m].applyMatrix4(l.makeRotationAxis(s[m],d*m)),o[m].crossVectors(s[m],r[m])}return{tangents:s,normals:r,binormals:o}}clone(){return new this.constructor().copy(this)}copy(e){return this.arcLengthDivisions=e.arcLengthDivisions,this}toJSON(){let e={metadata:{version:4.6,type:"Curve",generator:"Curve.toJSON"}};return e.arcLengthDivisions=this.arcLengthDivisions,e.type=this.type,e}fromJSON(e){return this.arcLengthDivisions=e.arcLengthDivisions,this}},yo=class extends Wn{constructor(e=0,t=0,i=1,s=1,r=0,o=Math.PI*2,a=!1,l=0){super(),this.isEllipseCurve=!0,this.type="EllipseCurve",this.aX=e,this.aY=t,this.xRadius=i,this.yRadius=s,this.aStartAngle=r,this.aEndAngle=o,this.aClockwise=a,this.aRotation=l}getPoint(e,t){let i=t||new $,s=Math.PI*2,r=this.aEndAngle-this.aStartAngle,o=Math.abs(r)<Number.EPSILON;for(;r<0;)r+=s;for(;r>s;)r-=s;r<Number.EPSILON&&(o?r=0:r=s),this.aClockwise===!0&&!o&&(r===s?r=-s:r=r-s);let a=this.aStartAngle+e*r,l=this.aX+this.xRadius*Math.cos(a),c=this.aY+this.yRadius*Math.sin(a);if(this.aRotation!==0){let h=Math.cos(this.aRotation),f=Math.sin(this.aRotation),u=l-this.aX,d=c-this.aY;l=u*h-d*f+this.aX,c=u*f+d*h+this.aY}return i.set(l,c)}copy(e){return super.copy(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}toJSON(){let e=super.toJSON();return e.aX=this.aX,e.aY=this.aY,e.xRadius=this.xRadius,e.yRadius=this.yRadius,e.aStartAngle=this.aStartAngle,e.aEndAngle=this.aEndAngle,e.aClockwise=this.aClockwise,e.aRotation=this.aRotation,e}fromJSON(e){return super.fromJSON(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}},hh=class extends yo{constructor(e,t,i,s,r,o){super(e,t,i,i,s,r,o),this.isArcCurve=!0,this.type="ArcCurve"}};function Bh(){let n=0,e=0,t=0,i=0;function s(r,o,a,l){n=r,e=a,t=-3*r+3*o-2*a-l,i=2*r-2*o+a+l}return{initCatmullRom:function(r,o,a,l,c){s(o,a,c*(a-r),c*(l-o))},initNonuniformCatmullRom:function(r,o,a,l,c,h,f){let u=(o-r)/c-(a-r)/(c+h)+(a-o)/h,d=(a-o)/h-(l-o)/(h+f)+(l-a)/f;u*=h,d*=h,s(o,a,u,d)},calc:function(r){let o=r*r,a=o*r;return n+e*r+t*o+i*a}}}var Ta=new x,Nc=new Bh,Oc=new Bh,zc=new Bh,ts=class extends Wn{constructor(e=[],t=!1,i="centripetal",s=.5){super(),this.isCatmullRomCurve3=!0,this.type="CatmullRomCurve3",this.points=e,this.closed=t,this.curveType=i,this.tension=s}getPoint(e,t=new x){let i=t,s=this.points,r=s.length,o=(r-(this.closed?0:1))*e,a=Math.floor(o),l=o-a;this.closed?a+=a>0?0:(Math.floor(Math.abs(a)/r)+1)*r:l===0&&a===r-1&&(a=r-2,l=1);let c,h;this.closed||a>0?c=s[(a-1)%r]:(Ta.subVectors(s[0],s[1]).add(s[0]),c=Ta);let f=s[a%r],u=s[(a+1)%r];if(this.closed||a+2<r?h=s[(a+2)%r]:(Ta.subVectors(s[r-1],s[r-2]).add(s[r-1]),h=Ta),this.curveType==="centripetal"||this.curveType==="chordal"){let d=this.curveType==="chordal"?.5:.25,m=Math.pow(c.distanceToSquared(f),d),_=Math.pow(f.distanceToSquared(u),d),p=Math.pow(u.distanceToSquared(h),d);_<1e-4&&(_=1),m<1e-4&&(m=_),p<1e-4&&(p=_),Nc.initNonuniformCatmullRom(c.x,f.x,u.x,h.x,m,_,p),Oc.initNonuniformCatmullRom(c.y,f.y,u.y,h.y,m,_,p),zc.initNonuniformCatmullRom(c.z,f.z,u.z,h.z,m,_,p)}else this.curveType==="catmullrom"&&(Nc.initCatmullRom(c.x,f.x,u.x,h.x,this.tension),Oc.initCatmullRom(c.y,f.y,u.y,h.y,this.tension),zc.initCatmullRom(c.z,f.z,u.z,h.z,this.tension));return i.set(Nc.calc(l),Oc.calc(l),zc.calc(l)),i}copy(e){super.copy(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(s.clone())}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,i=this.points.length;t<i;t++){let s=this.points[t];e.points.push(s.toArray())}return e.closed=this.closed,e.curveType=this.curveType,e.tension=this.tension,e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(new x().fromArray(s))}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}};function ud(n,e,t,i,s){let r=(i-e)*.5,o=(s-t)*.5,a=n*n,l=n*a;return(2*t-2*i+r+o)*l+(-3*t+3*i-2*r-o)*a+r*n+t}function hv(n,e){let t=1-n;return t*t*e}function uv(n,e){return 2*(1-n)*n*e}function fv(n,e){return n*n*e}function lo(n,e,t,i){return hv(n,e)+uv(n,t)+fv(n,i)}function dv(n,e){let t=1-n;return t*t*t*e}function pv(n,e){let t=1-n;return 3*t*t*n*e}function mv(n,e){return 3*(1-n)*n*n*e}function gv(n,e){return n*n*n*e}function co(n,e,t,i,s){return dv(n,e)+pv(n,t)+mv(n,i)+gv(n,s)}var Ja=class extends Wn{constructor(e=new $,t=new $,i=new $,s=new $){super(),this.isCubicBezierCurve=!0,this.type="CubicBezierCurve",this.v0=e,this.v1=t,this.v2=i,this.v3=s}getPoint(e,t=new $){let i=t,s=this.v0,r=this.v1,o=this.v2,a=this.v3;return i.set(co(e,s.x,r.x,o.x,a.x),co(e,s.y,r.y,o.y,a.y)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},uh=class extends Wn{constructor(e=new x,t=new x,i=new x,s=new x){super(),this.isCubicBezierCurve3=!0,this.type="CubicBezierCurve3",this.v0=e,this.v1=t,this.v2=i,this.v3=s}getPoint(e,t=new x){let i=t,s=this.v0,r=this.v1,o=this.v2,a=this.v3;return i.set(co(e,s.x,r.x,o.x,a.x),co(e,s.y,r.y,o.y,a.y),co(e,s.z,r.z,o.z,a.z)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},Ka=class extends Wn{constructor(e=new $,t=new $){super(),this.isLineCurve=!0,this.type="LineCurve",this.v1=e,this.v2=t}getPoint(e,t=new $){let i=t;return e===1?i.copy(this.v2):(i.copy(this.v2).sub(this.v1),i.multiplyScalar(e).add(this.v1)),i}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new $){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},fh=class extends Wn{constructor(e=new x,t=new x){super(),this.isLineCurve3=!0,this.type="LineCurve3",this.v1=e,this.v2=t}getPoint(e,t=new x){let i=t;return e===1?i.copy(this.v2):(i.copy(this.v2).sub(this.v1),i.multiplyScalar(e).add(this.v1)),i}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new x){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},$a=class extends Wn{constructor(e=new $,t=new $,i=new $){super(),this.isQuadraticBezierCurve=!0,this.type="QuadraticBezierCurve",this.v0=e,this.v1=t,this.v2=i}getPoint(e,t=new $){let i=t,s=this.v0,r=this.v1,o=this.v2;return i.set(lo(e,s.x,r.x,o.x),lo(e,s.y,r.y,o.y)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},ja=class extends Wn{constructor(e=new x,t=new x,i=new x){super(),this.isQuadraticBezierCurve3=!0,this.type="QuadraticBezierCurve3",this.v0=e,this.v1=t,this.v2=i}getPoint(e,t=new x){let i=t,s=this.v0,r=this.v1,o=this.v2;return i.set(lo(e,s.x,r.x,o.x),lo(e,s.y,r.y,o.y),lo(e,s.z,r.z,o.z)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Qa=class extends Wn{constructor(e=[]){super(),this.isSplineCurve=!0,this.type="SplineCurve",this.points=e}getPoint(e,t=new $){let i=t,s=this.points,r=(s.length-1)*e,o=Math.floor(r),a=r-o,l=s[o===0?o:o-1],c=s[o],h=s[o>s.length-2?s.length-1:o+1],f=s[o>s.length-3?s.length-1:o+2];return i.set(ud(a,l.x,c.x,h.x,f.x),ud(a,l.y,c.y,h.y,f.y)),i}copy(e){super.copy(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(s.clone())}return this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,i=this.points.length;t<i;t++){let s=this.points[t];e.points.push(s.toArray())}return e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(new $().fromArray(s))}return this}},el=Object.freeze({__proto__:null,ArcCurve:hh,CatmullRomCurve3:ts,CubicBezierCurve:Ja,CubicBezierCurve3:uh,EllipseCurve:yo,LineCurve:Ka,LineCurve3:fh,QuadraticBezierCurve:$a,QuadraticBezierCurve3:ja,SplineCurve:Qa}),dh=class extends Wn{constructor(){super(),this.type="CurvePath",this.curves=[],this.autoClose=!1}add(e){this.curves.push(e)}closePath(){let e=this.curves[0].getPoint(0),t=this.curves[this.curves.length-1].getPoint(1);if(!e.equals(t)){let i=e.isVector2===!0?"LineCurve":"LineCurve3";this.curves.push(new el[i](t,e))}return this}getPoint(e,t){let i=e*this.getLength(),s=this.getCurveLengths(),r=0;for(;r<s.length;){if(s[r]>=i){let o=s[r]-i,a=this.curves[r],l=a.getLength(),c=l===0?0:1-o/l;return a.getPointAt(c,t)}r++}return null}getLength(){let e=this.getCurveLengths();return e[e.length-1]}updateArcLengths(){this.needsUpdate=!0,this.cacheLengths=null,this.getCurveLengths()}getCurveLengths(){if(this.cacheLengths&&this.cacheLengths.length===this.curves.length)return this.cacheLengths;let e=[],t=0;for(let i=0,s=this.curves.length;i<s;i++)t+=this.curves[i].getLength(),e.push(t);return this.cacheLengths=e,e}getSpacedPoints(e=40){let t=[];for(let i=0;i<=e;i++)t.push(this.getPoint(i/e));return this.autoClose&&t.push(t[0]),t}getPoints(e=12){let t=[],i;for(let s=0,r=this.curves;s<r.length;s++){let o=r[s],a=o.isEllipseCurve?e*2:o.isLineCurve||o.isLineCurve3?1:o.isSplineCurve?e*o.points.length:e,l=o.getPoints(a);for(let c=0;c<l.length;c++){let h=l[c];i&&i.equals(h)||(t.push(h),i=h)}}return this.autoClose&&t.length>1&&!t[t.length-1].equals(t[0])&&t.push(t[0]),t}copy(e){super.copy(e),this.curves=[];for(let t=0,i=e.curves.length;t<i;t++){let s=e.curves[t];this.curves.push(s.clone())}return this.autoClose=e.autoClose,this}toJSON(){let e=super.toJSON();e.autoClose=this.autoClose,e.curves=[];for(let t=0,i=this.curves.length;t<i;t++){let s=this.curves[t];e.curves.push(s.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.autoClose=e.autoClose,this.curves=[];for(let t=0,i=e.curves.length;t<i;t++){let s=e.curves[t];this.curves.push(new el[s.type]().fromJSON(s))}return this}},ns=class extends dh{constructor(e){super(),this.type="Path",this.currentPoint=new $,e&&this.setFromPoints(e)}setFromPoints(e){this.moveTo(e[0].x,e[0].y);for(let t=1,i=e.length;t<i;t++)this.lineTo(e[t].x,e[t].y);return this}moveTo(e,t){return this.currentPoint.set(e,t),this}lineTo(e,t){let i=new Ka(this.currentPoint.clone(),new $(e,t));return this.curves.push(i),this.currentPoint.set(e,t),this}quadraticCurveTo(e,t,i,s){let r=new $a(this.currentPoint.clone(),new $(e,t),new $(i,s));return this.curves.push(r),this.currentPoint.set(i,s),this}bezierCurveTo(e,t,i,s,r,o){let a=new Ja(this.currentPoint.clone(),new $(e,t),new $(i,s),new $(r,o));return this.curves.push(a),this.currentPoint.set(r,o),this}splineThru(e){let t=[this.currentPoint.clone()].concat(e),i=new Qa(t);return this.curves.push(i),this.currentPoint.copy(e[e.length-1]),this}arc(e,t,i,s,r,o){let a=this.currentPoint.x,l=this.currentPoint.y;return this.absarc(e+a,t+l,i,s,r,o),this}absarc(e,t,i,s,r,o){return this.absellipse(e,t,i,i,s,r,o),this}ellipse(e,t,i,s,r,o,a,l){let c=this.currentPoint.x,h=this.currentPoint.y;return this.absellipse(e+c,t+h,i,s,r,o,a,l),this}absellipse(e,t,i,s,r,o,a,l){let c=new yo(e,t,i,s,r,o,a,l);if(this.curves.length>0){let f=c.getPoint(0);f.equals(this.currentPoint)||this.lineTo(f.x,f.y)}this.curves.push(c);let h=c.getPoint(1);return this.currentPoint.copy(h),this}copy(e){return super.copy(e),this.currentPoint.copy(e.currentPoint),this}toJSON(){let e=super.toJSON();return e.currentPoint=this.currentPoint.toArray(),e}fromJSON(e){return super.fromJSON(e),this.currentPoint.fromArray(e.currentPoint),this}},_o=class n extends Pt{constructor(e=[new $(0,-.5),new $(.5,0),new $(0,.5)],t=12,i=0,s=Math.PI*2){super(),this.type="LatheGeometry",this.parameters={points:e,segments:t,phiStart:i,phiLength:s},t=Math.floor(t),s=Wt(s,0,Math.PI*2);let r=[],o=[],a=[],l=[],c=[],h=1/t,f=new x,u=new $,d=new x,m=new x,_=new x,p=0,g=0;for(let M=0;M<=e.length-1;M++)switch(M){case 0:p=e[M+1].x-e[M].x,g=e[M+1].y-e[M].y,d.x=g*1,d.y=-p,d.z=g*0,_.copy(d),d.normalize(),l.push(d.x,d.y,d.z);break;case e.length-1:l.push(_.x,_.y,_.z);break;default:p=e[M+1].x-e[M].x,g=e[M+1].y-e[M].y,d.x=g*1,d.y=-p,d.z=g*0,m.copy(d),d.x+=_.x,d.y+=_.y,d.z+=_.z,d.normalize(),l.push(d.x,d.y,d.z),_.copy(m)}for(let M=0;M<=t;M++){let y=i+M*h*s,b=Math.sin(y),I=Math.cos(y);for(let A=0;A<=e.length-1;A++){f.x=e[A].x*b,f.y=e[A].y,f.z=e[A].x*I,o.push(f.x,f.y,f.z),u.x=M/t,u.y=A/(e.length-1),a.push(u.x,u.y);let T=l[3*A+0]*b,z=l[3*A+1],E=l[3*A+0]*I;c.push(T,z,E)}}for(let M=0;M<t;M++)for(let y=0;y<e.length-1;y++){let b=y+M*e.length,I=b,A=b+e.length,T=b+e.length+1,z=b+1;r.push(I,A,z),r.push(T,z,A)}this.setIndex(r),this.setAttribute("position",new je(o,3)),this.setAttribute("uv",new je(a,2)),this.setAttribute("normal",new je(c,3))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.points,e.segments,e.phiStart,e.phiLength)}},Di=class n extends _o{constructor(e=1,t=1,i=4,s=8){let r=new ns;r.absarc(0,-t/2,e,Math.PI*1.5,0),r.absarc(0,t/2,e,0,Math.PI*.5),super(r.getPoints(i),s),this.type="CapsuleGeometry",this.parameters={radius:e,length:t,capSegments:i,radialSegments:s}}static fromJSON(e){return new n(e.radius,e.length,e.capSegments,e.radialSegments)}},yi=class n extends Pt{constructor(e=1,t=32,i=0,s=Math.PI*2){super(),this.type="CircleGeometry",this.parameters={radius:e,segments:t,thetaStart:i,thetaLength:s},t=Math.max(3,t);let r=[],o=[],a=[],l=[],c=new x,h=new $;o.push(0,0,0),a.push(0,0,1),l.push(.5,.5);for(let f=0,u=3;f<=t;f++,u+=3){let d=i+f/t*s;c.x=e*Math.cos(d),c.y=e*Math.sin(d),o.push(c.x,c.y,c.z),a.push(0,0,1),h.x=(o[u]/e+1)/2,h.y=(o[u+1]/e+1)/2,l.push(h.x,h.y)}for(let f=1;f<=t;f++)r.push(f,f+1,0);this.setIndex(r),this.setAttribute("position",new je(o,3)),this.setAttribute("normal",new je(a,3)),this.setAttribute("uv",new je(l,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.segments,e.thetaStart,e.thetaLength)}},He=class n extends Pt{constructor(e=1,t=1,i=1,s=32,r=1,o=!1,a=0,l=Math.PI*2){super(),this.type="CylinderGeometry",this.parameters={radiusTop:e,radiusBottom:t,height:i,radialSegments:s,heightSegments:r,openEnded:o,thetaStart:a,thetaLength:l};let c=this;s=Math.floor(s),r=Math.floor(r);let h=[],f=[],u=[],d=[],m=0,_=[],p=i/2,g=0;M(),o===!1&&(e>0&&y(!0),t>0&&y(!1)),this.setIndex(h),this.setAttribute("position",new je(f,3)),this.setAttribute("normal",new je(u,3)),this.setAttribute("uv",new je(d,2));function M(){let b=new x,I=new x,A=0,T=(t-e)/i;for(let z=0;z<=r;z++){let E=[],v=z/r,L=v*(t-e)+e;for(let N=0;N<=s;N++){let W=N/s,C=W*l+a,B=Math.sin(C),G=Math.cos(C);I.x=L*B,I.y=-v*i+p,I.z=L*G,f.push(I.x,I.y,I.z),b.set(B,T,G).normalize(),u.push(b.x,b.y,b.z),d.push(W,1-v),E.push(m++)}_.push(E)}for(let z=0;z<s;z++)for(let E=0;E<r;E++){let v=_[E][z],L=_[E+1][z],N=_[E+1][z+1],W=_[E][z+1];h.push(v,L,W),h.push(L,N,W),A+=6}c.addGroup(g,A,0),g+=A}function y(b){let I=m,A=new $,T=new x,z=0,E=b===!0?e:t,v=b===!0?1:-1;for(let N=1;N<=s;N++)f.push(0,p*v,0),u.push(0,v,0),d.push(.5,.5),m++;let L=m;for(let N=0;N<=s;N++){let C=N/s*l+a,B=Math.cos(C),G=Math.sin(C);T.x=E*G,T.y=p*v,T.z=E*B,f.push(T.x,T.y,T.z),u.push(0,v,0),A.x=B*.5+.5,A.y=G*.5*v+.5,d.push(A.x,A.y),m++}for(let N=0;N<s;N++){let W=I+N,C=L+N;b===!0?h.push(C,C+1,W):h.push(C+1,C,W),z+=3}c.addGroup(g,z,b===!0?1:2),g+=z}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radiusTop,e.radiusBottom,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}},Ui=class n extends He{constructor(e=1,t=1,i=32,s=1,r=!1,o=0,a=Math.PI*2){super(0,e,t,i,s,r,o,a),this.type="ConeGeometry",this.parameters={radius:e,height:t,radialSegments:i,heightSegments:s,openEnded:r,thetaStart:o,thetaLength:a}}static fromJSON(e){return new n(e.radius,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}},ph=class n extends Pt{constructor(e=[],t=[],i=1,s=0){super(),this.type="PolyhedronGeometry",this.parameters={vertices:e,indices:t,radius:i,detail:s};let r=[],o=[];a(s),c(i),h(),this.setAttribute("position",new je(r,3)),this.setAttribute("normal",new je(r.slice(),3)),this.setAttribute("uv",new je(o,2)),s===0?this.computeVertexNormals():this.normalizeNormals();function a(M){let y=new x,b=new x,I=new x;for(let A=0;A<t.length;A+=3)d(t[A+0],y),d(t[A+1],b),d(t[A+2],I),l(y,b,I,M)}function l(M,y,b,I){let A=I+1,T=[];for(let z=0;z<=A;z++){T[z]=[];let E=M.clone().lerp(b,z/A),v=y.clone().lerp(b,z/A),L=A-z;for(let N=0;N<=L;N++)N===0&&z===A?T[z][N]=E:T[z][N]=E.clone().lerp(v,N/L)}for(let z=0;z<A;z++)for(let E=0;E<2*(A-z)-1;E++){let v=Math.floor(E/2);E%2===0?(u(T[z][v+1]),u(T[z+1][v]),u(T[z][v])):(u(T[z][v+1]),u(T[z+1][v+1]),u(T[z+1][v]))}}function c(M){let y=new x;for(let b=0;b<r.length;b+=3)y.x=r[b+0],y.y=r[b+1],y.z=r[b+2],y.normalize().multiplyScalar(M),r[b+0]=y.x,r[b+1]=y.y,r[b+2]=y.z}function h(){let M=new x;for(let y=0;y<r.length;y+=3){M.x=r[y+0],M.y=r[y+1],M.z=r[y+2];let b=p(M)/2/Math.PI+.5,I=g(M)/Math.PI+.5;o.push(b,1-I)}m(),f()}function f(){for(let M=0;M<o.length;M+=6){let y=o[M+0],b=o[M+2],I=o[M+4],A=Math.max(y,b,I),T=Math.min(y,b,I);A>.9&&T<.1&&(y<.2&&(o[M+0]+=1),b<.2&&(o[M+2]+=1),I<.2&&(o[M+4]+=1))}}function u(M){r.push(M.x,M.y,M.z)}function d(M,y){let b=M*3;y.x=e[b+0],y.y=e[b+1],y.z=e[b+2]}function m(){let M=new x,y=new x,b=new x,I=new x,A=new $,T=new $,z=new $;for(let E=0,v=0;E<r.length;E+=9,v+=6){M.set(r[E+0],r[E+1],r[E+2]),y.set(r[E+3],r[E+4],r[E+5]),b.set(r[E+6],r[E+7],r[E+8]),A.set(o[v+0],o[v+1]),T.set(o[v+2],o[v+3]),z.set(o[v+4],o[v+5]),I.copy(M).add(y).add(b).divideScalar(3);let L=p(I);_(A,v+0,M,L),_(T,v+2,y,L),_(z,v+4,b,L)}}function _(M,y,b,I){I<0&&M.x===1&&(o[y]=M.x-1),b.x===0&&b.z===0&&(o[y]=I/2/Math.PI+.5)}function p(M){return Math.atan2(M.z,-M.x)}function g(M){return Math.atan2(-M.y,Math.sqrt(M.x*M.x+M.z*M.z))}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.vertices,e.indices,e.radius,e.details)}};var Mn=class extends ns{constructor(e){super(e),this.uuid=fi(),this.type="Shape",this.holes=[]}getPointsHoles(e){let t=[];for(let i=0,s=this.holes.length;i<s;i++)t[i]=this.holes[i].getPoints(e);return t}extractPoints(e){return{shape:this.getPoints(e),holes:this.getPointsHoles(e)}}copy(e){super.copy(e),this.holes=[];for(let t=0,i=e.holes.length;t<i;t++){let s=e.holes[t];this.holes.push(s.clone())}return this}toJSON(){let e=super.toJSON();e.uuid=this.uuid,e.holes=[];for(let t=0,i=this.holes.length;t<i;t++){let s=this.holes[t];e.holes.push(s.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.uuid=e.uuid,this.holes=[];for(let t=0,i=e.holes.length;t<i;t++){let s=e.holes[t];this.holes.push(new ns().fromJSON(s))}return this}},yv={triangulate:function(n,e,t=2){let i=e&&e.length,s=i?e[0]*t:n.length,r=Gd(n,0,s,t,!0),o=[];if(!r||r.next===r.prev)return o;let a,l,c,h,f,u,d;if(i&&(r=Mv(n,e,r,t)),n.length>80*t){a=c=n[0],l=h=n[1];for(let m=t;m<s;m+=t)f=n[m],u=n[m+1],f<a&&(a=f),u<l&&(l=u),f>c&&(c=f),u>h&&(h=u);d=Math.max(c-a,h-l),d=d!==0?32767/d:0}return vo(r,o,t,a,l,d,0),o}};function Gd(n,e,t,i,s){let r,o;if(s===Dv(n,e,t,i)>0)for(r=e;r<t;r+=i)o=fd(r,n[r],n[r+1],o);else for(r=t-i;r>=e;r-=i)o=fd(r,n[r],n[r+1],o);return o&&fl(o,o.next)&&(bo(o),o=o.next),o}function Ps(n,e){if(!n)return n;e||(e=n);let t=n,i;do if(i=!1,!t.steiner&&(fl(t,t.next)||Ot(t.prev,t,t.next)===0)){if(bo(t),t=e=t.prev,t===t.next)break;i=!0}else t=t.next;while(i||t!==e);return e}function vo(n,e,t,i,s,r,o){if(!n)return;!o&&r&&Av(n,i,s,r);let a=n,l,c;for(;n.prev!==n.next;){if(l=n.prev,c=n.next,r?vv(n,i,s,r):_v(n)){e.push(l.i/t|0),e.push(n.i/t|0),e.push(c.i/t|0),bo(n),n=c.next,a=c.next;continue}if(n=c,n===a){o?o===1?(n=xv(Ps(n),e,t),vo(n,e,t,i,s,r,2)):o===2&&bv(n,e,t,i,s,r):vo(Ps(n),e,t,i,s,r,1);break}}}function _v(n){let e=n.prev,t=n,i=n.next;if(Ot(e,t,i)>=0)return!1;let s=e.x,r=t.x,o=i.x,a=e.y,l=t.y,c=i.y,h=s<r?s<o?s:o:r<o?r:o,f=a<l?a<c?a:c:l<c?l:c,u=s>r?s>o?s:o:r>o?r:o,d=a>l?a>c?a:c:l>c?l:c,m=i.next;for(;m!==e;){if(m.x>=h&&m.x<=u&&m.y>=f&&m.y<=d&&fr(s,a,r,l,o,c,m.x,m.y)&&Ot(m.prev,m,m.next)>=0)return!1;m=m.next}return!0}function vv(n,e,t,i){let s=n.prev,r=n,o=n.next;if(Ot(s,r,o)>=0)return!1;let a=s.x,l=r.x,c=o.x,h=s.y,f=r.y,u=o.y,d=a<l?a<c?a:c:l<c?l:c,m=h<f?h<u?h:u:f<u?f:u,_=a>l?a>c?a:c:l>c?l:c,p=h>f?h>u?h:u:f>u?f:u,g=mh(d,m,e,t,i),M=mh(_,p,e,t,i),y=n.prevZ,b=n.nextZ;for(;y&&y.z>=g&&b&&b.z<=M;){if(y.x>=d&&y.x<=_&&y.y>=m&&y.y<=p&&y!==s&&y!==o&&fr(a,h,l,f,c,u,y.x,y.y)&&Ot(y.prev,y,y.next)>=0||(y=y.prevZ,b.x>=d&&b.x<=_&&b.y>=m&&b.y<=p&&b!==s&&b!==o&&fr(a,h,l,f,c,u,b.x,b.y)&&Ot(b.prev,b,b.next)>=0))return!1;b=b.nextZ}for(;y&&y.z>=g;){if(y.x>=d&&y.x<=_&&y.y>=m&&y.y<=p&&y!==s&&y!==o&&fr(a,h,l,f,c,u,y.x,y.y)&&Ot(y.prev,y,y.next)>=0)return!1;y=y.prevZ}for(;b&&b.z<=M;){if(b.x>=d&&b.x<=_&&b.y>=m&&b.y<=p&&b!==s&&b!==o&&fr(a,h,l,f,c,u,b.x,b.y)&&Ot(b.prev,b,b.next)>=0)return!1;b=b.nextZ}return!0}function xv(n,e,t){let i=n;do{let s=i.prev,r=i.next.next;!fl(s,r)&&Wd(s,i,i.next,r)&&xo(s,r)&&xo(r,s)&&(e.push(s.i/t|0),e.push(i.i/t|0),e.push(r.i/t|0),bo(i),bo(i.next),i=n=r),i=i.next}while(i!==n);return Ps(i)}function bv(n,e,t,i,s,r){let o=n;do{let a=o.next.next;for(;a!==o.prev;){if(o.i!==a.i&&Pv(o,a)){let l=Xd(o,a);o=Ps(o,o.next),l=Ps(l,l.next),vo(o,e,t,i,s,r,0),vo(l,e,t,i,s,r,0);return}a=a.next}o=o.next}while(o!==n)}function Mv(n,e,t,i){let s=[],r,o,a,l,c;for(r=0,o=e.length;r<o;r++)a=e[r]*i,l=r<o-1?e[r+1]*i:n.length,c=Gd(n,a,l,i,!1),c===c.next&&(c.steiner=!0),s.push(Cv(c));for(s.sort(Ev),r=0;r<s.length;r++)t=Sv(s[r],t);return t}function Ev(n,e){return n.x-e.x}function Sv(n,e){let t=Tv(n,e);if(!t)return e;let i=Xd(t,n);return Ps(i,i.next),Ps(t,t.next)}function Tv(n,e){let t=e,i=-1/0,s,r=n.x,o=n.y;do{if(o<=t.y&&o>=t.next.y&&t.next.y!==t.y){let u=t.x+(o-t.y)*(t.next.x-t.x)/(t.next.y-t.y);if(u<=r&&u>i&&(i=u,s=t.x<t.next.x?t:t.next,u===r))return s}t=t.next}while(t!==e);if(!s)return null;let a=s,l=s.x,c=s.y,h=1/0,f;t=s;do r>=t.x&&t.x>=l&&r!==t.x&&fr(o<c?r:i,o,l,c,o<c?i:r,o,t.x,t.y)&&(f=Math.abs(o-t.y)/(r-t.x),xo(t,n)&&(f<h||f===h&&(t.x>s.x||t.x===s.x&&wv(s,t)))&&(s=t,h=f)),t=t.next;while(t!==a);return s}function wv(n,e){return Ot(n.prev,n,e.prev)<0&&Ot(e.next,n,n.next)<0}function Av(n,e,t,i){let s=n;do s.z===0&&(s.z=mh(s.x,s.y,e,t,i)),s.prevZ=s.prev,s.nextZ=s.next,s=s.next;while(s!==n);s.prevZ.nextZ=null,s.prevZ=null,Rv(s)}function Rv(n){let e,t,i,s,r,o,a,l,c=1;do{for(t=n,n=null,r=null,o=0;t;){for(o++,i=t,a=0,e=0;e<c&&(a++,i=i.nextZ,!!i);e++);for(l=c;a>0||l>0&&i;)a!==0&&(l===0||!i||t.z<=i.z)?(s=t,t=t.nextZ,a--):(s=i,i=i.nextZ,l--),r?r.nextZ=s:n=s,s.prevZ=r,r=s;t=i}r.nextZ=null,c*=2}while(o>1);return n}function mh(n,e,t,i,s){return n=(n-t)*s|0,e=(e-i)*s|0,n=(n|n<<8)&16711935,n=(n|n<<4)&252645135,n=(n|n<<2)&858993459,n=(n|n<<1)&1431655765,e=(e|e<<8)&16711935,e=(e|e<<4)&252645135,e=(e|e<<2)&858993459,e=(e|e<<1)&1431655765,n|e<<1}function Cv(n){let e=n,t=n;do(e.x<t.x||e.x===t.x&&e.y<t.y)&&(t=e),e=e.next;while(e!==n);return t}function fr(n,e,t,i,s,r,o,a){return(s-o)*(e-a)>=(n-o)*(r-a)&&(n-o)*(i-a)>=(t-o)*(e-a)&&(t-o)*(r-a)>=(s-o)*(i-a)}function Pv(n,e){return n.next.i!==e.i&&n.prev.i!==e.i&&!Iv(n,e)&&(xo(n,e)&&xo(e,n)&&Lv(n,e)&&(Ot(n.prev,n,e.prev)||Ot(n,e.prev,e))||fl(n,e)&&Ot(n.prev,n,n.next)>0&&Ot(e.prev,e,e.next)>0)}function Ot(n,e,t){return(e.y-n.y)*(t.x-e.x)-(e.x-n.x)*(t.y-e.y)}function fl(n,e){return n.x===e.x&&n.y===e.y}function Wd(n,e,t,i){let s=Aa(Ot(n,e,t)),r=Aa(Ot(n,e,i)),o=Aa(Ot(t,i,n)),a=Aa(Ot(t,i,e));return!!(s!==r&&o!==a||s===0&&wa(n,t,e)||r===0&&wa(n,i,e)||o===0&&wa(t,n,i)||a===0&&wa(t,e,i))}function wa(n,e,t){return e.x<=Math.max(n.x,t.x)&&e.x>=Math.min(n.x,t.x)&&e.y<=Math.max(n.y,t.y)&&e.y>=Math.min(n.y,t.y)}function Aa(n){return n>0?1:n<0?-1:0}function Iv(n,e){let t=n;do{if(t.i!==n.i&&t.next.i!==n.i&&t.i!==e.i&&t.next.i!==e.i&&Wd(t,t.next,n,e))return!0;t=t.next}while(t!==n);return!1}function xo(n,e){return Ot(n.prev,n,n.next)<0?Ot(n,e,n.next)>=0&&Ot(n,n.prev,e)>=0:Ot(n,e,n.prev)<0||Ot(n,n.next,e)<0}function Lv(n,e){let t=n,i=!1,s=(n.x+e.x)/2,r=(n.y+e.y)/2;do t.y>r!=t.next.y>r&&t.next.y!==t.y&&s<(t.next.x-t.x)*(r-t.y)/(t.next.y-t.y)+t.x&&(i=!i),t=t.next;while(t!==n);return i}function Xd(n,e){let t=new gh(n.i,n.x,n.y),i=new gh(e.i,e.x,e.y),s=n.next,r=e.prev;return n.next=e,e.prev=n,t.next=s,s.prev=t,i.next=t,t.prev=i,r.next=i,i.prev=r,i}function fd(n,e,t,i){let s=new gh(n,e,t);return i?(s.next=i.next,s.prev=i,i.next.prev=s,i.next=s):(s.prev=s,s.next=s),s}function bo(n){n.next.prev=n.prev,n.prev.next=n.next,n.prevZ&&(n.prevZ.nextZ=n.nextZ),n.nextZ&&(n.nextZ.prevZ=n.prevZ)}function gh(n,e,t){this.i=n,this.x=e,this.y=t,this.prev=null,this.next=null,this.z=0,this.prevZ=null,this.nextZ=null,this.steiner=!1}function Dv(n,e,t,i){let s=0;for(let r=e,o=t-i;r<t;r+=i)s+=(n[o]-n[r])*(n[r+1]+n[o+1]),o=r;return s}var es=class n{static area(e){let t=e.length,i=0;for(let s=t-1,r=0;r<t;s=r++)i+=e[s].x*e[r].y-e[r].x*e[s].y;return i*.5}static isClockWise(e){return n.area(e)<0}static triangulateShape(e,t){let i=[],s=[],r=[];dd(e),pd(i,e);let o=e.length;t.forEach(dd);for(let l=0;l<t.length;l++)s.push(o),o+=t[l].length,pd(i,t[l]);let a=yv.triangulate(i,s);for(let l=0;l<a.length;l+=3)r.push(a.slice(l,l+3));return r}};function dd(n){let e=n.length;e>2&&n[e-1].equals(n[0])&&n.pop()}function pd(n,e){for(let t=0;t<e.length;t++)n.push(e[t].x),n.push(e[t].y)}var _i=class n extends Pt{constructor(e=new Mn([new $(.5,.5),new $(-.5,.5),new $(-.5,-.5),new $(.5,-.5)]),t={}){super(),this.type="ExtrudeGeometry",this.parameters={shapes:e,options:t},e=Array.isArray(e)?e:[e];let i=this,s=[],r=[];for(let a=0,l=e.length;a<l;a++){let c=e[a];o(c)}this.setAttribute("position",new je(s,3)),this.setAttribute("uv",new je(r,2)),this.computeVertexNormals();function o(a){let l=[],c=t.curveSegments!==void 0?t.curveSegments:12,h=t.steps!==void 0?t.steps:1,f=t.depth!==void 0?t.depth:1,u=t.bevelEnabled!==void 0?t.bevelEnabled:!0,d=t.bevelThickness!==void 0?t.bevelThickness:.2,m=t.bevelSize!==void 0?t.bevelSize:d-.1,_=t.bevelOffset!==void 0?t.bevelOffset:0,p=t.bevelSegments!==void 0?t.bevelSegments:3,g=t.extrudePath,M=t.UVGenerator!==void 0?t.UVGenerator:Uv,y,b=!1,I,A,T,z;g&&(y=g.getSpacedPoints(h),b=!0,u=!1,I=g.computeFrenetFrames(h,!1),A=new x,T=new x,z=new x),u||(p=0,d=0,m=0,_=0);let E=a.extractPoints(c),v=E.shape,L=E.holes;if(!es.isClockWise(v)){v=v.reverse();for(let O=0,ge=L.length;O<ge;O++){let ee=L[O];es.isClockWise(ee)&&(L[O]=ee.reverse())}}let W=es.triangulateShape(v,L),C=v;for(let O=0,ge=L.length;O<ge;O++){let ee=L[O];v=v.concat(ee)}function B(O,ge,ee){return ge||console.error("THREE.ExtrudeGeometry: vec does not exist"),O.clone().addScaledVector(ge,ee)}let G=v.length,Y=W.length;function Q(O,ge,ee){let de,te,Ue,we=O.x-ge.x,R=O.y-ge.y,S=ee.x-O.x,V=ee.y-O.y,ue=we*we+R*R,re=we*V-R*S;if(Math.abs(re)>Number.EPSILON){let ie=Math.sqrt(ue),Pe=Math.sqrt(S*S+V*V),Me=ge.x-R/ie,Ae=ge.y+we/ie,Fe=ee.x-V/Pe,Je=ee.y+S/Pe,oe=((Fe-Me)*V-(Je-Ae)*S)/(we*V-R*S);de=Me+we*oe-O.x,te=Ae+R*oe-O.y;let at=de*de+te*te;if(at<=2)return new $(de,te);Ue=Math.sqrt(at/2)}else{let ie=!1;we>Number.EPSILON?S>Number.EPSILON&&(ie=!0):we<-Number.EPSILON?S<-Number.EPSILON&&(ie=!0):Math.sign(R)===Math.sign(V)&&(ie=!0),ie?(de=-R,te=we,Ue=Math.sqrt(ue)):(de=we,te=R,Ue=Math.sqrt(ue/2))}return new $(de/Ue,te/Ue)}let j=[];for(let O=0,ge=C.length,ee=ge-1,de=O+1;O<ge;O++,ee++,de++)ee===ge&&(ee=0),de===ge&&(de=0),j[O]=Q(C[O],C[ee],C[de]);let le=[],he,Ee=j.concat();for(let O=0,ge=L.length;O<ge;O++){let ee=L[O];he=[];for(let de=0,te=ee.length,Ue=te-1,we=de+1;de<te;de++,Ue++,we++)Ue===te&&(Ue=0),we===te&&(we=0),he[de]=Q(ee[de],ee[Ue],ee[we]);le.push(he),Ee=Ee.concat(he)}for(let O=0;O<p;O++){let ge=O/p,ee=d*Math.cos(ge*Math.PI/2),de=m*Math.sin(ge*Math.PI/2)+_;for(let te=0,Ue=C.length;te<Ue;te++){let we=B(C[te],j[te],de);Ce(we.x,we.y,-ee)}for(let te=0,Ue=L.length;te<Ue;te++){let we=L[te];he=le[te];for(let R=0,S=we.length;R<S;R++){let V=B(we[R],he[R],de);Ce(V.x,V.y,-ee)}}}let K=m+_;for(let O=0;O<G;O++){let ge=u?B(v[O],Ee[O],K):v[O];b?(T.copy(I.normals[0]).multiplyScalar(ge.x),A.copy(I.binormals[0]).multiplyScalar(ge.y),z.copy(y[0]).add(T).add(A),Ce(z.x,z.y,z.z)):Ce(ge.x,ge.y,0)}for(let O=1;O<=h;O++)for(let ge=0;ge<G;ge++){let ee=u?B(v[ge],Ee[ge],K):v[ge];b?(T.copy(I.normals[O]).multiplyScalar(ee.x),A.copy(I.binormals[O]).multiplyScalar(ee.y),z.copy(y[O]).add(T).add(A),Ce(z.x,z.y,z.z)):Ce(ee.x,ee.y,f/h*O)}for(let O=p-1;O>=0;O--){let ge=O/p,ee=d*Math.cos(ge*Math.PI/2),de=m*Math.sin(ge*Math.PI/2)+_;for(let te=0,Ue=C.length;te<Ue;te++){let we=B(C[te],j[te],de);Ce(we.x,we.y,f+ee)}for(let te=0,Ue=L.length;te<Ue;te++){let we=L[te];he=le[te];for(let R=0,S=we.length;R<S;R++){let V=B(we[R],he[R],de);b?Ce(V.x,V.y+y[h-1].y,y[h-1].x+ee):Ce(V.x,V.y,f+ee)}}}ce(),Te();function ce(){let O=s.length/3;if(u){let ge=0,ee=G*ge;for(let de=0;de<Y;de++){let te=W[de];Be(te[2]+ee,te[1]+ee,te[0]+ee)}ge=h+p*2,ee=G*ge;for(let de=0;de<Y;de++){let te=W[de];Be(te[0]+ee,te[1]+ee,te[2]+ee)}}else{for(let ge=0;ge<Y;ge++){let ee=W[ge];Be(ee[2],ee[1],ee[0])}for(let ge=0;ge<Y;ge++){let ee=W[ge];Be(ee[0]+G*h,ee[1]+G*h,ee[2]+G*h)}}i.addGroup(O,s.length/3-O,0)}function Te(){let O=s.length/3,ge=0;De(C,ge),ge+=C.length;for(let ee=0,de=L.length;ee<de;ee++){let te=L[ee];De(te,ge),ge+=te.length}i.addGroup(O,s.length/3-O,1)}function De(O,ge){let ee=O.length;for(;--ee>=0;){let de=ee,te=ee-1;te<0&&(te=O.length-1);for(let Ue=0,we=h+p*2;Ue<we;Ue++){let R=G*Ue,S=G*(Ue+1),V=ge+de+R,ue=ge+te+R,re=ge+te+S,ie=ge+de+S;Xe(V,ue,re,ie)}}}function Ce(O,ge,ee){l.push(O),l.push(ge),l.push(ee)}function Be(O,ge,ee){Ie(O),Ie(ge),Ie(ee);let de=s.length/3,te=M.generateTopUV(i,s,de-3,de-2,de-1);qe(te[0]),qe(te[1]),qe(te[2])}function Xe(O,ge,ee,de){Ie(O),Ie(ge),Ie(de),Ie(ge),Ie(ee),Ie(de);let te=s.length/3,Ue=M.generateSideWallUV(i,s,te-6,te-3,te-2,te-1);qe(Ue[0]),qe(Ue[1]),qe(Ue[3]),qe(Ue[1]),qe(Ue[2]),qe(Ue[3])}function Ie(O){s.push(l[O*3+0]),s.push(l[O*3+1]),s.push(l[O*3+2])}function qe(O){r.push(O.x),r.push(O.y)}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON(),t=this.parameters.shapes,i=this.parameters.options;return Nv(t,i,e)}static fromJSON(e,t){let i=[];for(let r=0,o=e.shapes.length;r<o;r++){let a=t[e.shapes[r]];i.push(a)}let s=e.options.extrudePath;return s!==void 0&&(e.options.extrudePath=new el[s.type]().fromJSON(s)),new n(i,e.options)}},Uv={generateTopUV:function(n,e,t,i,s){let r=e[t*3],o=e[t*3+1],a=e[i*3],l=e[i*3+1],c=e[s*3],h=e[s*3+1];return[new $(r,o),new $(a,l),new $(c,h)]},generateSideWallUV:function(n,e,t,i,s,r){let o=e[t*3],a=e[t*3+1],l=e[t*3+2],c=e[i*3],h=e[i*3+1],f=e[i*3+2],u=e[s*3],d=e[s*3+1],m=e[s*3+2],_=e[r*3],p=e[r*3+1],g=e[r*3+2];return Math.abs(a-h)<Math.abs(o-c)?[new $(o,1-l),new $(c,1-f),new $(u,1-m),new $(_,1-g)]:[new $(a,1-l),new $(h,1-f),new $(d,1-m),new $(p,1-g)]}};function Nv(n,e,t){if(t.shapes=[],Array.isArray(n))for(let i=0,s=n.length;i<s;i++){let r=n[i];t.shapes.push(r.uuid)}else t.shapes.push(n.uuid);return t.options=Object.assign({},e),e.extrudePath!==void 0&&(t.options.extrudePath=e.extrudePath.toJSON()),t}var Mo=class n extends ph{constructor(e=1,t=0){let i=[1,0,0,-1,0,0,0,1,0,0,-1,0,0,0,1,0,0,-1],s=[0,2,4,0,4,3,0,3,5,0,5,2,1,2,5,1,5,3,1,3,4,1,4,2];super(i,s,e,t),this.type="OctahedronGeometry",this.parameters={radius:e,detail:t}}static fromJSON(e){return new n(e.radius,e.detail)}},tl=class n extends Pt{constructor(e=.5,t=1,i=32,s=1,r=0,o=Math.PI*2){super(),this.type="RingGeometry",this.parameters={innerRadius:e,outerRadius:t,thetaSegments:i,phiSegments:s,thetaStart:r,thetaLength:o},i=Math.max(3,i),s=Math.max(1,s);let a=[],l=[],c=[],h=[],f=e,u=(t-e)/s,d=new x,m=new $;for(let _=0;_<=s;_++){for(let p=0;p<=i;p++){let g=r+p/i*o;d.x=f*Math.cos(g),d.y=f*Math.sin(g),l.push(d.x,d.y,d.z),c.push(0,0,1),m.x=(d.x/t+1)/2,m.y=(d.y/t+1)/2,h.push(m.x,m.y)}f+=u}for(let _=0;_<s;_++){let p=_*(i+1);for(let g=0;g<i;g++){let M=g+p,y=M,b=M+i+1,I=M+i+2,A=M+1;a.push(y,b,A),a.push(b,I,A)}}this.setIndex(a),this.setAttribute("position",new je(l,3)),this.setAttribute("normal",new je(c,3)),this.setAttribute("uv",new je(h,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.innerRadius,e.outerRadius,e.thetaSegments,e.phiSegments,e.thetaStart,e.thetaLength)}},Eo=class n extends Pt{constructor(e=new Mn([new $(0,.5),new $(-.5,-.5),new $(.5,-.5)]),t=12){super(),this.type="ShapeGeometry",this.parameters={shapes:e,curveSegments:t};let i=[],s=[],r=[],o=[],a=0,l=0;if(Array.isArray(e)===!1)c(e);else for(let h=0;h<e.length;h++)c(e[h]),this.addGroup(a,l,h),a+=l,l=0;this.setIndex(i),this.setAttribute("position",new je(s,3)),this.setAttribute("normal",new je(r,3)),this.setAttribute("uv",new je(o,2));function c(h){let f=s.length/3,u=h.extractPoints(t),d=u.shape,m=u.holes;es.isClockWise(d)===!1&&(d=d.reverse());for(let p=0,g=m.length;p<g;p++){let M=m[p];es.isClockWise(M)===!0&&(m[p]=M.reverse())}let _=es.triangulateShape(d,m);for(let p=0,g=m.length;p<g;p++){let M=m[p];d=d.concat(M)}for(let p=0,g=d.length;p<g;p++){let M=d[p];s.push(M.x,M.y,0),r.push(0,0,1),o.push(M.x,M.y)}for(let p=0,g=_.length;p<g;p++){let M=_[p],y=M[0]+f,b=M[1]+f,I=M[2]+f;i.push(y,b,I),l+=3}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON(),t=this.parameters.shapes;return Ov(t,e)}static fromJSON(e,t){let i=[];for(let s=0,r=e.shapes.length;s<r;s++){let o=t[e.shapes[s]];i.push(o)}return new n(i,e.curveSegments)}};function Ov(n,e){if(e.shapes=[],Array.isArray(n))for(let t=0,i=n.length;t<i;t++){let s=n[t];e.shapes.push(s.uuid)}else e.shapes.push(n.uuid);return e}var it=class n extends Pt{constructor(e=1,t=32,i=16,s=0,r=Math.PI*2,o=0,a=Math.PI){super(),this.type="SphereGeometry",this.parameters={radius:e,widthSegments:t,heightSegments:i,phiStart:s,phiLength:r,thetaStart:o,thetaLength:a},t=Math.max(3,Math.floor(t)),i=Math.max(2,Math.floor(i));let l=Math.min(o+a,Math.PI),c=0,h=[],f=new x,u=new x,d=[],m=[],_=[],p=[];for(let g=0;g<=i;g++){let M=[],y=g/i,b=0;g===0&&o===0?b=.5/t:g===i&&l===Math.PI&&(b=-.5/t);for(let I=0;I<=t;I++){let A=I/t;f.x=-e*Math.cos(s+A*r)*Math.sin(o+y*a),f.y=e*Math.cos(o+y*a),f.z=e*Math.sin(s+A*r)*Math.sin(o+y*a),m.push(f.x,f.y,f.z),u.copy(f).normalize(),_.push(u.x,u.y,u.z),p.push(A+b,1-y),M.push(c++)}h.push(M)}for(let g=0;g<i;g++)for(let M=0;M<t;M++){let y=h[g][M+1],b=h[g][M],I=h[g+1][M],A=h[g+1][M+1];(g!==0||o>0)&&d.push(y,b,A),(g!==i-1||l<Math.PI)&&d.push(b,I,A)}this.setIndex(d),this.setAttribute("position",new je(m,3)),this.setAttribute("normal",new je(_,3)),this.setAttribute("uv",new je(p,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.widthSegments,e.heightSegments,e.phiStart,e.phiLength,e.thetaStart,e.thetaLength)}};var Kt=class n extends Pt{constructor(e=1,t=.4,i=12,s=48,r=Math.PI*2){super(),this.type="TorusGeometry",this.parameters={radius:e,tube:t,radialSegments:i,tubularSegments:s,arc:r},i=Math.floor(i),s=Math.floor(s);let o=[],a=[],l=[],c=[],h=new x,f=new x,u=new x;for(let d=0;d<=i;d++)for(let m=0;m<=s;m++){let _=m/s*r,p=d/i*Math.PI*2;f.x=(e+t*Math.cos(p))*Math.cos(_),f.y=(e+t*Math.cos(p))*Math.sin(_),f.z=t*Math.sin(p),a.push(f.x,f.y,f.z),h.x=e*Math.cos(_),h.y=e*Math.sin(_),u.subVectors(f,h).normalize(),l.push(u.x,u.y,u.z),c.push(m/s),c.push(d/i)}for(let d=1;d<=i;d++)for(let m=1;m<=s;m++){let _=(s+1)*d+m-1,p=(s+1)*(d-1)+m-1,g=(s+1)*(d-1)+m,M=(s+1)*d+m;o.push(_,p,M),o.push(p,g,M)}this.setIndex(o),this.setAttribute("position",new je(a,3)),this.setAttribute("normal",new je(l,3)),this.setAttribute("uv",new je(c,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.tube,e.radialSegments,e.tubularSegments,e.arc)}};var Sr=class n extends Pt{constructor(e=new ja(new x(-1,-1,0),new x(-1,1,0),new x(1,1,0)),t=64,i=1,s=8,r=!1){super(),this.type="TubeGeometry",this.parameters={path:e,tubularSegments:t,radius:i,radialSegments:s,closed:r};let o=e.computeFrenetFrames(t,r);this.tangents=o.tangents,this.normals=o.normals,this.binormals=o.binormals;let a=new x,l=new x,c=new $,h=new x,f=[],u=[],d=[],m=[];_(),this.setIndex(m),this.setAttribute("position",new je(f,3)),this.setAttribute("normal",new je(u,3)),this.setAttribute("uv",new je(d,2));function _(){for(let y=0;y<t;y++)p(y);p(r===!1?t:0),M(),g()}function p(y){h=e.getPointAt(y/t,h);let b=o.normals[y],I=o.binormals[y];for(let A=0;A<=s;A++){let T=A/s*Math.PI*2,z=Math.sin(T),E=-Math.cos(T);l.x=E*b.x+z*I.x,l.y=E*b.y+z*I.y,l.z=E*b.z+z*I.z,l.normalize(),u.push(l.x,l.y,l.z),a.x=h.x+i*l.x,a.y=h.y+i*l.y,a.z=h.z+i*l.z,f.push(a.x,a.y,a.z)}}function g(){for(let y=1;y<=t;y++)for(let b=1;b<=s;b++){let I=(s+1)*(y-1)+(b-1),A=(s+1)*y+(b-1),T=(s+1)*y+b,z=(s+1)*(y-1)+b;m.push(I,A,z),m.push(A,T,z)}}function M(){for(let y=0;y<=t;y++)for(let b=0;b<=s;b++)c.x=y/t,c.y=b/s,d.push(c.x,c.y)}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON();return e.path=this.parameters.path.toJSON(),e}static fromJSON(e){return new n(new el[e.path.type]().fromJSON(e.path),e.tubularSegments,e.radius,e.radialSegments,e.closed)}};var nl=class extends gi{constructor(e){super(),this.isShadowMaterial=!0,this.type="ShadowMaterial",this.color=new me(0),this.transparent=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.fog=e.fog,this}},il=class extends qt{constructor(e){super(e),this.isRawShaderMaterial=!0,this.type="RawShaderMaterial"}},Xn=class extends gi{constructor(e){super(),this.isMeshStandardMaterial=!0,this.defines={STANDARD:""},this.type="MeshStandardMaterial",this.color=new me(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new me(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=Id,this.normalScale=new $(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.defines={STANDARD:""},this.color.copy(e.color),this.roughness=e.roughness,this.metalness=e.metalness,this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.emissive.copy(e.emissive),this.emissiveMap=e.emissiveMap,this.emissiveIntensity=e.emissiveIntensity,this.bumpMap=e.bumpMap,this.bumpScale=e.bumpScale,this.normalMap=e.normalMap,this.normalMapType=e.normalMapType,this.normalScale.copy(e.normalScale),this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.roughnessMap=e.roughnessMap,this.metalnessMap=e.metalnessMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapIntensity=e.envMapIntensity,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.flatShading=e.flatShading,this.fog=e.fog,this}},We=class extends Xn{constructor(e){super(),this.isMeshPhysicalMaterial=!0,this.defines={STANDARD:"",PHYSICAL:""},this.type="MeshPhysicalMaterial",this.anisotropyRotation=0,this.anisotropyMap=null,this.clearcoatMap=null,this.clearcoatRoughness=0,this.clearcoatRoughnessMap=null,this.clearcoatNormalScale=new $(1,1),this.clearcoatNormalMap=null,this.ior=1.5,Object.defineProperty(this,"reflectivity",{get:function(){return Wt(2.5*(this.ior-1)/(this.ior+1),0,1)},set:function(t){this.ior=(1+.4*t)/(1-.4*t)}}),this.iridescenceMap=null,this.iridescenceIOR=1.3,this.iridescenceThicknessRange=[100,400],this.iridescenceThicknessMap=null,this.sheenColor=new me(0),this.sheenColorMap=null,this.sheenRoughness=1,this.sheenRoughnessMap=null,this.transmissionMap=null,this.thickness=0,this.thicknessMap=null,this.attenuationDistance=1/0,this.attenuationColor=new me(1,1,1),this.specularIntensity=1,this.specularIntensityMap=null,this.specularColor=new me(1,1,1),this.specularColorMap=null,this._anisotropy=0,this._clearcoat=0,this._iridescence=0,this._sheen=0,this._transmission=0,this.setValues(e)}get anisotropy(){return this._anisotropy}set anisotropy(e){this._anisotropy>0!=e>0&&this.version++,this._anisotropy=e}get clearcoat(){return this._clearcoat}set clearcoat(e){this._clearcoat>0!=e>0&&this.version++,this._clearcoat=e}get iridescence(){return this._iridescence}set iridescence(e){this._iridescence>0!=e>0&&this.version++,this._iridescence=e}get sheen(){return this._sheen}set sheen(e){this._sheen>0!=e>0&&this.version++,this._sheen=e}get transmission(){return this._transmission}set transmission(e){this._transmission>0!=e>0&&this.version++,this._transmission=e}copy(e){return super.copy(e),this.defines={STANDARD:"",PHYSICAL:""},this.anisotropy=e.anisotropy,this.anisotropyRotation=e.anisotropyRotation,this.anisotropyMap=e.anisotropyMap,this.clearcoat=e.clearcoat,this.clearcoatMap=e.clearcoatMap,this.clearcoatRoughness=e.clearcoatRoughness,this.clearcoatRoughnessMap=e.clearcoatRoughnessMap,this.clearcoatNormalMap=e.clearcoatNormalMap,this.clearcoatNormalScale.copy(e.clearcoatNormalScale),this.ior=e.ior,this.iridescence=e.iridescence,this.iridescenceMap=e.iridescenceMap,this.iridescenceIOR=e.iridescenceIOR,this.iridescenceThicknessRange=[...e.iridescenceThicknessRange],this.iridescenceThicknessMap=e.iridescenceThicknessMap,this.sheen=e.sheen,this.sheenColor.copy(e.sheenColor),this.sheenColorMap=e.sheenColorMap,this.sheenRoughness=e.sheenRoughness,this.sheenRoughnessMap=e.sheenRoughnessMap,this.transmission=e.transmission,this.transmissionMap=e.transmissionMap,this.thickness=e.thickness,this.thicknessMap=e.thicknessMap,this.attenuationDistance=e.attenuationDistance,this.attenuationColor.copy(e.attenuationColor),this.specularIntensity=e.specularIntensity,this.specularIntensityMap=e.specularIntensityMap,this.specularColor.copy(e.specularColor),this.specularColorMap=e.specularColorMap,this}};function Ra(n,e,t){return!n||!t&&n.constructor===e?n:typeof e.BYTES_PER_ELEMENT=="number"?new e(n):Array.prototype.slice.call(n)}function zv(n){return ArrayBuffer.isView(n)&&!(n instanceof DataView)}var Tr=class{constructor(e,t,i,s){this.parameterPositions=e,this._cachedIndex=0,this.resultBuffer=s!==void 0?s:new t.constructor(i),this.sampleValues=t,this.valueSize=i,this.settings=null,this.DefaultSettings_={}}evaluate(e){let t=this.parameterPositions,i=this._cachedIndex,s=t[i],r=t[i-1];n:{e:{let o;t:{i:if(!(e<s)){for(let a=i+2;;){if(s===void 0){if(e<r)break i;return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}if(i===a)break;if(r=s,s=t[++i],e<s)break e}o=t.length;break t}if(!(e>=r)){let a=t[1];e<a&&(i=2,r=a);for(let l=i-2;;){if(r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(i===l)break;if(s=r,r=t[--i-1],e>=r)break e}o=i,i=0;break t}break n}for(;i<o;){let a=i+o>>>1;e<t[a]?o=a:i=a+1}if(s=t[i],r=t[i-1],r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(s===void 0)return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}this._cachedIndex=i,this.intervalChanged_(i,r,s)}return this.interpolate_(i,r,e,s)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(e){let t=this.resultBuffer,i=this.sampleValues,s=this.valueSize,r=e*s;for(let o=0;o!==s;++o)t[o]=i[r+o];return t}interpolate_(){throw new Error("call to abstract method")}intervalChanged_(){}},yh=class extends Tr{constructor(e,t,i,s){super(e,t,i,s),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:yf,endingEnd:yf}}intervalChanged_(e,t,i){let s=this.parameterPositions,r=e-2,o=e+1,a=s[r],l=s[o];if(a===void 0)switch(this.getSettings_().endingStart){case _f:r=e,a=2*t-i;break;case vf:r=s.length-2,a=t+s[r]-s[r+1];break;default:r=e,a=i}if(l===void 0)switch(this.getSettings_().endingEnd){case _f:o=e,l=2*i-t;break;case vf:o=1,l=i+s[1]-s[0];break;default:o=e-1,l=t}let c=(i-t)*.5,h=this.valueSize;this._weightPrev=c/(t-a),this._weightNext=c/(l-i),this._offsetPrev=r*h,this._offsetNext=o*h}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,c=l-a,h=this._offsetPrev,f=this._offsetNext,u=this._weightPrev,d=this._weightNext,m=(i-t)/(s-t),_=m*m,p=_*m,g=-u*p+2*u*_-u*m,M=(1+u)*p+(-1.5-2*u)*_+(-.5+u)*m+1,y=(-1-d)*p+(1.5+d)*_+.5*m,b=d*p-d*_;for(let I=0;I!==a;++I)r[I]=g*o[h+I]+M*o[c+I]+y*o[l+I]+b*o[f+I];return r}},_h=class extends Tr{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,c=l-a,h=(i-t)/(s-t),f=1-h;for(let u=0;u!==a;++u)r[u]=o[c+u]*f+o[l+u]*h;return r}},vh=class extends Tr{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e){return this.copySampleValue_(e-1)}},ii=class{constructor(e,t,i,s){if(e===void 0)throw new Error("THREE.KeyframeTrack: track name is undefined");if(t===void 0||t.length===0)throw new Error("THREE.KeyframeTrack: no keyframes in track named "+e);this.name=e,this.times=Ra(t,this.TimeBufferType),this.values=Ra(i,this.ValueBufferType),this.setInterpolation(s||this.DefaultInterpolation)}static toJSON(e){let t=e.constructor,i;if(t.toJSON!==this.toJSON)i=t.toJSON(e);else{i={name:e.name,times:Ra(e.times,Array),values:Ra(e.values,Array)};let s=e.getInterpolation();s!==e.DefaultInterpolation&&(i.interpolation=s)}return i.type=e.ValueTypeName,i}InterpolantFactoryMethodDiscrete(e){return new vh(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodLinear(e){return new _h(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodSmooth(e){return new yh(this.times,this.values,this.getValueSize(),e)}setInterpolation(e){let t;switch(e){case Pa:t=this.InterpolantFactoryMethodDiscrete;break;case Ia:t=this.InterpolantFactoryMethodLinear;break;case hc:t=this.InterpolantFactoryMethodSmooth;break}if(t===void 0){let i="unsupported interpolation for "+this.ValueTypeName+" keyframe track named "+this.name;if(this.createInterpolant===void 0)if(e!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw new Error(i);return console.warn("THREE.KeyframeTrack:",i),this}return this.createInterpolant=t,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return Pa;case this.InterpolantFactoryMethodLinear:return Ia;case this.InterpolantFactoryMethodSmooth:return hc}}getValueSize(){return this.values.length/this.times.length}shift(e){if(e!==0){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]+=e}return this}scale(e){if(e!==1){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]*=e}return this}trim(e,t){let i=this.times,s=i.length,r=0,o=s-1;for(;r!==s&&i[r]<e;)++r;for(;o!==-1&&i[o]>t;)--o;if(++o,r!==0||o!==s){r>=o&&(o=Math.max(o,1),r=o-1);let a=this.getValueSize();this.times=i.slice(r,o),this.values=this.values.slice(r*a,o*a)}return this}validate(){let e=!0,t=this.getValueSize();t-Math.floor(t)!==0&&(console.error("THREE.KeyframeTrack: Invalid value size in track.",this),e=!1);let i=this.times,s=this.values,r=i.length;r===0&&(console.error("THREE.KeyframeTrack: Track is empty.",this),e=!1);let o=null;for(let a=0;a!==r;a++){let l=i[a];if(typeof l=="number"&&isNaN(l)){console.error("THREE.KeyframeTrack: Time is not a valid number.",this,a,l),e=!1;break}if(o!==null&&o>l){console.error("THREE.KeyframeTrack: Out of order keys.",this,a,l,o),e=!1;break}o=l}if(s!==void 0&&zv(s))for(let a=0,l=s.length;a!==l;++a){let c=s[a];if(isNaN(c)){console.error("THREE.KeyframeTrack: Value is not a valid number.",this,a,c),e=!1;break}}return e}optimize(){let e=this.times.slice(),t=this.values.slice(),i=this.getValueSize(),s=this.getInterpolation()===hc,r=e.length-1,o=1;for(let a=1;a<r;++a){let l=!1,c=e[a],h=e[a+1];if(c!==h&&(a!==1||c!==e[0]))if(s)l=!0;else{let f=a*i,u=f-i,d=f+i;for(let m=0;m!==i;++m){let _=t[f+m];if(_!==t[u+m]||_!==t[d+m]){l=!0;break}}}if(l){if(a!==o){e[o]=e[a];let f=a*i,u=o*i;for(let d=0;d!==i;++d)t[u+d]=t[f+d]}++o}}if(r>0){e[o]=e[r];for(let a=r*i,l=o*i,c=0;c!==i;++c)t[l+c]=t[a+c];++o}return o!==e.length?(this.times=e.slice(0,o),this.values=t.slice(0,o*i)):(this.times=e,this.values=t),this}clone(){let e=this.times.slice(),t=this.values.slice(),i=this.constructor,s=new i(this.name,e,t);return s.createInterpolant=this.createInterpolant,s}};ii.prototype.TimeBufferType=Float32Array;ii.prototype.ValueBufferType=Float32Array;ii.prototype.DefaultInterpolation=Ia;var Is=class extends ii{};Is.prototype.ValueTypeName="bool";Is.prototype.ValueBufferType=Array;Is.prototype.DefaultInterpolation=Pa;Is.prototype.InterpolantFactoryMethodLinear=void 0;Is.prototype.InterpolantFactoryMethodSmooth=void 0;var xh=class extends ii{};xh.prototype.ValueTypeName="color";var bh=class extends ii{};bh.prototype.ValueTypeName="number";var Mh=class extends Tr{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=(i-t)/(s-t),c=e*a;for(let h=c+a;c!==h;c+=4)An.slerpFlat(r,0,o,c-a,o,c,l);return r}},So=class extends ii{InterpolantFactoryMethodLinear(e){return new Mh(this.times,this.values,this.getValueSize(),e)}};So.prototype.ValueTypeName="quaternion";So.prototype.DefaultInterpolation=Ia;So.prototype.InterpolantFactoryMethodSmooth=void 0;var Ls=class extends ii{};Ls.prototype.ValueTypeName="string";Ls.prototype.ValueBufferType=Array;Ls.prototype.DefaultInterpolation=Pa;Ls.prototype.InterpolantFactoryMethodLinear=void 0;Ls.prototype.InterpolantFactoryMethodSmooth=void 0;var Eh=class extends ii{};Eh.prototype.ValueTypeName="vector";var Sh=class{constructor(e,t,i){let s=this,r=!1,o=0,a=0,l,c=[];this.onStart=void 0,this.onLoad=e,this.onProgress=t,this.onError=i,this.itemStart=function(h){a++,r===!1&&s.onStart!==void 0&&s.onStart(h,o,a),r=!0},this.itemEnd=function(h){o++,s.onProgress!==void 0&&s.onProgress(h,o,a),o===a&&(r=!1,s.onLoad!==void 0&&s.onLoad())},this.itemError=function(h){s.onError!==void 0&&s.onError(h)},this.resolveURL=function(h){return l?l(h):h},this.setURLModifier=function(h){return l=h,this},this.addHandler=function(h,f){return c.push(h,f),this},this.removeHandler=function(h){let f=c.indexOf(h);return f!==-1&&c.splice(f,2),this},this.getHandler=function(h){for(let f=0,u=c.length;f<u;f+=2){let d=c[f],m=c[f+1];if(d.global&&(d.lastIndex=0),d.test(h))return m}return null}}},Fv=new Sh,Th=class{constructor(e){this.manager=e!==void 0?e:Fv,this.crossOrigin="anonymous",this.withCredentials=!1,this.path="",this.resourcePath="",this.requestHeader={}}load(){}loadAsync(e,t){let i=this;return new Promise(function(s,r){i.load(e,s,t,r)})}parse(){}setCrossOrigin(e){return this.crossOrigin=e,this}setWithCredentials(e){return this.withCredentials=e,this}setPath(e){return this.path=e,this}setResourcePath(e){return this.resourcePath=e,this}setRequestHeader(e){return this.requestHeader=e,this}};Th.DEFAULT_MATERIAL_NAME="__DEFAULT";var To=class extends rn{constructor(e,t=1){super(),this.isLight=!0,this.type="Light",this.color=new me(e),this.intensity=t}dispose(){}copy(e,t){return super.copy(e,t),this.color.copy(e.color),this.intensity=e.intensity,this}toJSON(e){let t=super.toJSON(e);return t.object.color=this.color.getHex(),t.object.intensity=this.intensity,this.groundColor!==void 0&&(t.object.groundColor=this.groundColor.getHex()),this.distance!==void 0&&(t.object.distance=this.distance),this.angle!==void 0&&(t.object.angle=this.angle),this.decay!==void 0&&(t.object.decay=this.decay),this.penumbra!==void 0&&(t.object.penumbra=this.penumbra),this.shadow!==void 0&&(t.object.shadow=this.shadow.toJSON()),t}},sl=class extends To{constructor(e,t,i){super(e,i),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy(rn.DEFAULT_UP),this.updateMatrix(),this.groundColor=new me(t)}copy(e,t){return super.copy(e,t),this.groundColor.copy(e.groundColor),this}},Fc=new bt,md=new x,gd=new x,rl=class{constructor(e){this.camera=e,this.bias=0,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new $(512,512),this.map=null,this.mapPass=null,this.matrix=new bt,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new mo,this._frameExtents=new $(1,1),this._viewportCount=1,this._viewports=[new Ut(0,0,1,1)]}getViewportCount(){return this._viewportCount}getFrustum(){return this._frustum}updateMatrices(e){let t=this.camera,i=this.matrix;md.setFromMatrixPosition(e.matrixWorld),t.position.copy(md),gd.setFromMatrixPosition(e.target.matrixWorld),t.lookAt(gd),t.updateMatrixWorld(),Fc.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),this._frustum.setFromProjectionMatrix(Fc),i.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),i.multiply(Fc)}getViewport(e){return this._viewports[e]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(e){return this.camera=e.camera.clone(),this.bias=e.bias,this.radius=e.radius,this.mapSize.copy(e.mapSize),this}clone(){return new this.constructor().copy(this)}toJSON(){let e={};return this.bias!==0&&(e.bias=this.bias),this.normalBias!==0&&(e.normalBias=this.normalBias),this.radius!==1&&(e.radius=this.radius),(this.mapSize.x!==512||this.mapSize.y!==512)&&(e.mapSize=this.mapSize.toArray()),e.camera=this.camera.toJSON(!1).object,delete e.camera.matrix,e}};var yd=new bt,io=new x,kc=new x,wh=class extends rl{constructor(){super(new dn(90,1,.5,500)),this.isPointLightShadow=!0,this._frameExtents=new $(4,2),this._viewportCount=6,this._viewports=[new Ut(2,1,1,1),new Ut(0,1,1,1),new Ut(3,1,1,1),new Ut(1,1,1,1),new Ut(3,0,1,1),new Ut(1,0,1,1)],this._cubeDirections=[new x(1,0,0),new x(-1,0,0),new x(0,0,1),new x(0,0,-1),new x(0,1,0),new x(0,-1,0)],this._cubeUps=[new x(0,1,0),new x(0,1,0),new x(0,1,0),new x(0,1,0),new x(0,0,1),new x(0,0,-1)]}updateMatrices(e,t=0){let i=this.camera,s=this.matrix,r=e.distance||i.far;r!==i.far&&(i.far=r,i.updateProjectionMatrix()),io.setFromMatrixPosition(e.matrixWorld),i.position.copy(io),kc.copy(i.position),kc.add(this._cubeDirections[t]),i.up.copy(this._cubeUps[t]),i.lookAt(kc),i.updateMatrixWorld(),s.makeTranslation(-io.x,-io.y,-io.z),yd.multiplyMatrices(i.projectionMatrix,i.matrixWorldInverse),this._frustum.setFromProjectionMatrix(yd)}},Ds=class extends To{constructor(e,t,i=0,s=2){super(e,t),this.isPointLight=!0,this.type="PointLight",this.distance=i,this.decay=s,this.shadow=new wh}get power(){return this.intensity*4*Math.PI}set power(e){this.intensity=e/(4*Math.PI)}dispose(){this.shadow.dispose()}copy(e,t){return super.copy(e,t),this.distance=e.distance,this.decay=e.decay,this.shadow=e.shadow.clone(),this}},Ah=class extends rl{constructor(){super(new xr(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}},wr=class extends To{constructor(e,t){super(e,t),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy(rn.DEFAULT_UP),this.updateMatrix(),this.target=new rn,this.shadow=new Ah}dispose(){this.shadow.dispose()}copy(e){return super.copy(e),this.target=e.target.clone(),this.shadow=e.shadow.clone(),this}};var ol=class{constructor(e=!0){this.autoStart=e,this.startTime=0,this.oldTime=0,this.elapsedTime=0,this.running=!1}start(){this.startTime=_d(),this.oldTime=this.startTime,this.elapsedTime=0,this.running=!0}stop(){this.getElapsedTime(),this.running=!1,this.autoStart=!1}getElapsedTime(){return this.getDelta(),this.elapsedTime}getDelta(){let e=0;if(this.autoStart&&!this.running)return this.start(),0;if(this.running){let t=_d();e=(t-this.oldTime)/1e3,this.oldTime=t,this.elapsedTime+=e}return e}};function _d(){return(typeof performance>"u"?Date:performance).now()}var Hh="\\[\\]\\.:\\/",kv=new RegExp("["+Hh+"]","g"),Vh="[^"+Hh+"]",Bv="[^"+Hh.replace("\\.","")+"]",Hv=/((?:WC+[\/:])*)/.source.replace("WC",Vh),Vv=/(WCOD+)?/.source.replace("WCOD",Bv),Gv=/(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC",Vh),Wv=/\.(WC+)(?:\[(.+)\])?/.source.replace("WC",Vh),Xv=new RegExp("^"+Hv+Vv+Gv+Wv+"$"),qv=["material","materials","bones","map"],Rh=class{constructor(e,t,i){let s=i||Dt.parseTrackName(t);this._targetGroup=e,this._bindings=e.subscribe_(t,s)}getValue(e,t){this.bind();let i=this._targetGroup.nCachedObjects_,s=this._bindings[i];s!==void 0&&s.getValue(e,t)}setValue(e,t){let i=this._bindings;for(let s=this._targetGroup.nCachedObjects_,r=i.length;s!==r;++s)i[s].setValue(e,t)}bind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].bind()}unbind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].unbind()}},Dt=class n{constructor(e,t,i){this.path=t,this.parsedPath=i||n.parseTrackName(t),this.node=n.findNode(e,this.parsedPath.nodeName),this.rootNode=e,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(e,t,i){return e&&e.isAnimationObjectGroup?new n.Composite(e,t,i):new n(e,t,i)}static sanitizeNodeName(e){return e.replace(/\s/g,"_").replace(kv,"")}static parseTrackName(e){let t=Xv.exec(e);if(t===null)throw new Error("PropertyBinding: Cannot parse trackName: "+e);let i={nodeName:t[2],objectName:t[3],objectIndex:t[4],propertyName:t[5],propertyIndex:t[6]},s=i.nodeName&&i.nodeName.lastIndexOf(".");if(s!==void 0&&s!==-1){let r=i.nodeName.substring(s+1);qv.indexOf(r)!==-1&&(i.nodeName=i.nodeName.substring(0,s),i.objectName=r)}if(i.propertyName===null||i.propertyName.length===0)throw new Error("PropertyBinding: can not parse propertyName from trackName: "+e);return i}static findNode(e,t){if(t===void 0||t===""||t==="."||t===-1||t===e.name||t===e.uuid)return e;if(e.skeleton){let i=e.skeleton.getBoneByName(t);if(i!==void 0)return i}if(e.children){let i=function(r){for(let o=0;o<r.length;o++){let a=r[o];if(a.name===t||a.uuid===t)return a;let l=i(a.children);if(l)return l}return null},s=i(e.children);if(s)return s}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(e,t){e[t]=this.targetObject[this.propertyName]}_getValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)e[t++]=i[s]}_getValue_arrayElement(e,t){e[t]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(e,t){this.resolvedProperty.toArray(e,t)}_setValue_direct(e,t){this.targetObject[this.propertyName]=e[t]}_setValue_direct_setNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++]}_setValue_array_setNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(e,t){this.resolvedProperty[this.propertyIndex]=e[t]}_setValue_arrayElement_setNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(e,t){this.resolvedProperty.fromArray(e,t)}_setValue_fromArray_setNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(e,t){this.bind(),this.getValue(e,t)}_setValue_unbound(e,t){this.bind(),this.setValue(e,t)}bind(){let e=this.node,t=this.parsedPath,i=t.objectName,s=t.propertyName,r=t.propertyIndex;if(e||(e=n.findNode(this.rootNode,t.nodeName),this.node=e),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!e){console.warn("THREE.PropertyBinding: No target node found for track: "+this.path+".");return}if(i){let c=t.objectIndex;switch(i){case"materials":if(!e.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.materials){console.error("THREE.PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.",this);return}e=e.material.materials;break;case"bones":if(!e.skeleton){console.error("THREE.PropertyBinding: Can not bind to bones as node does not have a skeleton.",this);return}e=e.skeleton.bones;for(let h=0;h<e.length;h++)if(e[h].name===c){c=h;break}break;case"map":if("map"in e){e=e.map;break}if(!e.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.map){console.error("THREE.PropertyBinding: Can not bind to material.map as node.material does not have a map.",this);return}e=e.material.map;break;default:if(e[i]===void 0){console.error("THREE.PropertyBinding: Can not bind to objectName of node undefined.",this);return}e=e[i]}if(c!==void 0){if(e[c]===void 0){console.error("THREE.PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.",this,e);return}e=e[c]}}let o=e[s];if(o===void 0){let c=t.nodeName;console.error("THREE.PropertyBinding: Trying to update property for track: "+c+"."+s+" but it wasn't found.",e);return}let a=this.Versioning.None;this.targetObject=e,e.needsUpdate!==void 0?a=this.Versioning.NeedsUpdate:e.matrixWorldNeedsUpdate!==void 0&&(a=this.Versioning.MatrixWorldNeedsUpdate);let l=this.BindingType.Direct;if(r!==void 0){if(s==="morphTargetInfluences"){if(!e.geometry){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.",this);return}if(!e.geometry.morphAttributes){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.",this);return}e.morphTargetDictionary[r]!==void 0&&(r=e.morphTargetDictionary[r])}l=this.BindingType.ArrayElement,this.resolvedProperty=o,this.propertyIndex=r}else o.fromArray!==void 0&&o.toArray!==void 0?(l=this.BindingType.HasFromToArray,this.resolvedProperty=o):Array.isArray(o)?(l=this.BindingType.EntireArray,this.resolvedProperty=o):this.propertyName=s;this.getValue=this.GetterByBindingType[l],this.setValue=this.SetterByBindingTypeAndVersioning[l][a]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};Dt.Composite=Rh;Dt.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3};Dt.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2};Dt.prototype.GetterByBindingType=[Dt.prototype._getValue_direct,Dt.prototype._getValue_array,Dt.prototype._getValue_arrayElement,Dt.prototype._getValue_toArray];Dt.prototype.SetterByBindingTypeAndVersioning=[[Dt.prototype._setValue_direct,Dt.prototype._setValue_direct_setNeedsUpdate,Dt.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[Dt.prototype._setValue_array,Dt.prototype._setValue_array_setNeedsUpdate,Dt.prototype._setValue_array_setMatrixWorldNeedsUpdate],[Dt.prototype._setValue_arrayElement,Dt.prototype._setValue_arrayElement_setNeedsUpdate,Dt.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[Dt.prototype._setValue_fromArray,Dt.prototype._setValue_fromArray_setNeedsUpdate,Dt.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var Kx=new Float32Array(1);var al=class{constructor(e,t,i=0,s=1/0){this.ray=new ws(e,t),this.near=i,this.far=s,this.camera=null,this.layers=new po,this.params={Mesh:{},Line:{threshold:1},LOD:{},Points:{threshold:1},Sprite:{}}}set(e,t){this.ray.set(e,t)}setFromCamera(e,t){t.isPerspectiveCamera?(this.ray.origin.setFromMatrixPosition(t.matrixWorld),this.ray.direction.set(e.x,e.y,.5).unproject(t).sub(this.ray.origin).normalize(),this.camera=t):t.isOrthographicCamera?(this.ray.origin.set(e.x,e.y,(t.near+t.far)/(t.near-t.far)).unproject(t),this.ray.direction.set(0,0,-1).transformDirection(t.matrixWorld),this.camera=t):console.error("THREE.Raycaster: Unsupported camera type: "+t.type)}intersectObject(e,t=!0,i=[]){return Ch(e,this,i,t),i.sort(vd),i}intersectObjects(e,t=!0,i=[]){for(let s=0,r=e.length;s<r;s++)Ch(e[s],this,i,t);return i.sort(vd),i}};function vd(n,e){return n.distance-e.distance}function Ch(n,e,t,i){if(n.layers.test(e.layers)&&n.raycast(e,t),i===!0){let s=n.children;for(let r=0,o=s.length;r<o;r++)Ch(s[r],e,t,!0)}}var si=class{constructor(e=1,t=0,i=0){return this.radius=e,this.phi=t,this.theta=i,this}set(e,t,i){return this.radius=e,this.phi=t,this.theta=i,this}copy(e){return this.radius=e.radius,this.phi=e.phi,this.theta=e.theta,this}makeSafe(){return this.phi=Math.max(1e-6,Math.min(Math.PI-1e-6,this.phi)),this}setFromVector3(e){return this.setFromCartesianCoords(e.x,e.y,e.z)}setFromCartesianCoords(e,t,i){return this.radius=Math.sqrt(e*e+t*t+i*i),this.radius===0?(this.theta=0,this.phi=0):(this.theta=Math.atan2(e,i),this.phi=Math.acos(Wt(t/this.radius,-1,1))),this}clone(){return new this.constructor().copy(this)}};typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:Ph}}));typeof window<"u"&&(window.__THREE__?console.warn("WARNING: Multiple instances of Three.js being imported."):window.__THREE__=Ph);var qd={type:"change"},Gh={type:"start"},Yd={type:"end"},dl=new ws,Zd=new Ln,Zv=Math.cos(70*hl.DEG2RAD),pl=class extends mi{constructor(e,t){super(),this.object=e,this.domElement=t,this.domElement.style.touchAction="none",this.enabled=!0,this.target=new x,this.cursor=new x,this.minDistance=0,this.maxDistance=1/0,this.minZoom=0,this.maxZoom=1/0,this.minTargetRadius=0,this.maxTargetRadius=1/0,this.minPolarAngle=0,this.maxPolarAngle=Math.PI,this.minAzimuthAngle=-1/0,this.maxAzimuthAngle=1/0,this.enableDamping=!1,this.dampingFactor=.05,this.enableZoom=!0,this.zoomSpeed=1,this.enableRotate=!0,this.rotateSpeed=1,this.enablePan=!0,this.panSpeed=1,this.screenSpacePanning=!0,this.keyPanSpeed=7,this.zoomToCursor=!1,this.autoRotate=!1,this.autoRotateSpeed=2,this.keys={LEFT:"ArrowLeft",UP:"ArrowUp",RIGHT:"ArrowRight",BOTTOM:"ArrowDown"},this.mouseButtons={LEFT:Us.ROTATE,MIDDLE:Us.DOLLY,RIGHT:Us.PAN},this.touches={ONE:Ns.ROTATE,TWO:Ns.DOLLY_PAN},this.target0=this.target.clone(),this.position0=this.object.position.clone(),this.zoom0=this.object.zoom,this._domElementKeyEvents=null,this.getPolarAngle=function(){return a.phi},this.getAzimuthalAngle=function(){return a.theta},this.getDistance=function(){return this.object.position.distanceTo(this.target)},this.listenToKeyEvents=function(D){D.addEventListener("keydown",ie),this._domElementKeyEvents=D},this.stopListenToKeyEvents=function(){this._domElementKeyEvents.removeEventListener("keydown",ie),this._domElementKeyEvents=null},this.saveState=function(){i.target0.copy(i.target),i.position0.copy(i.object.position),i.zoom0=i.object.zoom},this.reset=function(){i.target.copy(i.target0),i.object.position.copy(i.position0),i.object.zoom=i.zoom0,i.object.updateProjectionMatrix(),i.dispatchEvent(qd),i.update(),r=s.NONE},this.update=function(){let D=new x,ae=new An().setFromUnitVectors(e.up,new x(0,1,0)),xe=ae.clone().invert(),pe=new x,Ne=new An,lt=new x,ft=2*Math.PI;return function(ve=null){let k=i.object.position;D.copy(k).sub(i.target),D.applyQuaternion(ae),a.setFromVector3(D),i.autoRotate&&r===s.NONE&&L(E(ve)),i.enableDamping?(a.theta+=l.theta*i.dampingFactor,a.phi+=l.phi*i.dampingFactor):(a.theta+=l.theta,a.phi+=l.phi);let ye=i.minAzimuthAngle,_e=i.maxAzimuthAngle;isFinite(ye)&&isFinite(_e)&&(ye<-Math.PI?ye+=ft:ye>Math.PI&&(ye-=ft),_e<-Math.PI?_e+=ft:_e>Math.PI&&(_e-=ft),ye<=_e?a.theta=Math.max(ye,Math.min(_e,a.theta)):a.theta=a.theta>(ye+_e)/2?Math.max(ye,a.theta):Math.min(_e,a.theta)),a.phi=Math.max(i.minPolarAngle,Math.min(i.maxPolarAngle,a.phi)),a.makeSafe(),i.enableDamping===!0?i.target.addScaledVector(h,i.dampingFactor):i.target.add(h),i.target.sub(i.cursor),i.target.clampLength(i.minTargetRadius,i.maxTargetRadius),i.target.add(i.cursor),i.zoomToCursor&&A||i.object.isOrthographicCamera?a.radius=j(a.radius):a.radius=j(a.radius*c),D.setFromSpherical(a),D.applyQuaternion(xe),k.copy(i.target).add(D),i.object.lookAt(i.target),i.enableDamping===!0?(l.theta*=1-i.dampingFactor,l.phi*=1-i.dampingFactor,h.multiplyScalar(1-i.dampingFactor)):(l.set(0,0,0),h.set(0,0,0));let ke=!1;if(i.zoomToCursor&&A){let Oe=null;if(i.object.isPerspectiveCamera){let pt=D.length();Oe=j(pt*c);let mt=pt-Oe;i.object.position.addScaledVector(b,mt),i.object.updateMatrixWorld()}else if(i.object.isOrthographicCamera){let pt=new x(I.x,I.y,0);pt.unproject(i.object),i.object.zoom=Math.max(i.minZoom,Math.min(i.maxZoom,i.object.zoom/c)),i.object.updateProjectionMatrix(),ke=!0;let mt=new x(I.x,I.y,0);mt.unproject(i.object),i.object.position.sub(mt).add(pt),i.object.updateMatrixWorld(),Oe=D.length()}else console.warn("WARNING: OrbitControls.js encountered an unknown camera type - zoom to cursor disabled."),i.zoomToCursor=!1;Oe!==null&&(this.screenSpacePanning?i.target.set(0,0,-1).transformDirection(i.object.matrix).multiplyScalar(Oe).add(i.object.position):(dl.origin.copy(i.object.position),dl.direction.set(0,0,-1).transformDirection(i.object.matrix),Math.abs(i.object.up.dot(dl.direction))<Zv?e.lookAt(i.target):(Zd.setFromNormalAndCoplanarPoint(i.object.up,i.target),dl.intersectPlane(Zd,i.target))))}else i.object.isOrthographicCamera&&(i.object.zoom=Math.max(i.minZoom,Math.min(i.maxZoom,i.object.zoom/c)),i.object.updateProjectionMatrix(),ke=!0);return c=1,A=!1,ke||pe.distanceToSquared(i.object.position)>o||8*(1-Ne.dot(i.object.quaternion))>o||lt.distanceToSquared(i.target)>0?(i.dispatchEvent(qd),pe.copy(i.object.position),Ne.copy(i.object.quaternion),lt.copy(i.target),!0):!1}}(),this.dispose=function(){i.domElement.removeEventListener("contextmenu",Ae),i.domElement.removeEventListener("pointerdown",we),i.domElement.removeEventListener("pointercancel",S),i.domElement.removeEventListener("wheel",re),i.domElement.removeEventListener("pointermove",R),i.domElement.removeEventListener("pointerup",S),i._domElementKeyEvents!==null&&(i._domElementKeyEvents.removeEventListener("keydown",ie),i._domElementKeyEvents=null)};let i=this,s={NONE:-1,ROTATE:0,DOLLY:1,PAN:2,TOUCH_ROTATE:3,TOUCH_PAN:4,TOUCH_DOLLY_PAN:5,TOUCH_DOLLY_ROTATE:6},r=s.NONE,o=1e-6,a=new si,l=new si,c=1,h=new x,f=new $,u=new $,d=new $,m=new $,_=new $,p=new $,g=new $,M=new $,y=new $,b=new x,I=new $,A=!1,T=[],z={};function E(D){return D!==null?2*Math.PI/60*i.autoRotateSpeed*D:2*Math.PI/60/60*i.autoRotateSpeed}function v(D){let ae=Math.abs(D)/(100*(window.devicePixelRatio|0));return Math.pow(.95,i.zoomSpeed*ae)}function L(D){l.theta-=D}function N(D){l.phi-=D}let W=function(){let D=new x;return function(xe,pe){D.setFromMatrixColumn(pe,0),D.multiplyScalar(-xe),h.add(D)}}(),C=function(){let D=new x;return function(xe,pe){i.screenSpacePanning===!0?D.setFromMatrixColumn(pe,1):(D.setFromMatrixColumn(pe,0),D.crossVectors(i.object.up,D)),D.multiplyScalar(xe),h.add(D)}}(),B=function(){let D=new x;return function(xe,pe){let Ne=i.domElement;if(i.object.isPerspectiveCamera){let lt=i.object.position;D.copy(lt).sub(i.target);let ft=D.length();ft*=Math.tan(i.object.fov/2*Math.PI/180),W(2*xe*ft/Ne.clientHeight,i.object.matrix),C(2*pe*ft/Ne.clientHeight,i.object.matrix)}else i.object.isOrthographicCamera?(W(xe*(i.object.right-i.object.left)/i.object.zoom/Ne.clientWidth,i.object.matrix),C(pe*(i.object.top-i.object.bottom)/i.object.zoom/Ne.clientHeight,i.object.matrix)):(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - pan disabled."),i.enablePan=!1)}}();function G(D){i.object.isPerspectiveCamera||i.object.isOrthographicCamera?c/=D:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),i.enableZoom=!1)}function Y(D){i.object.isPerspectiveCamera||i.object.isOrthographicCamera?c*=D:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),i.enableZoom=!1)}function Q(D,ae){if(!i.zoomToCursor)return;A=!0;let xe=i.domElement.getBoundingClientRect(),pe=D-xe.left,Ne=ae-xe.top,lt=xe.width,ft=xe.height;I.x=pe/lt*2-1,I.y=-(Ne/ft)*2+1,b.set(I.x,I.y,1).unproject(i.object).sub(i.object.position).normalize()}function j(D){return Math.max(i.minDistance,Math.min(i.maxDistance,D))}function le(D){f.set(D.clientX,D.clientY)}function he(D){Q(D.clientX,D.clientX),g.set(D.clientX,D.clientY)}function Ee(D){m.set(D.clientX,D.clientY)}function K(D){u.set(D.clientX,D.clientY),d.subVectors(u,f).multiplyScalar(i.rotateSpeed);let ae=i.domElement;L(2*Math.PI*d.x/ae.clientHeight),N(2*Math.PI*d.y/ae.clientHeight),f.copy(u),i.update()}function ce(D){M.set(D.clientX,D.clientY),y.subVectors(M,g),y.y>0?G(v(y.y)):y.y<0&&Y(v(y.y)),g.copy(M),i.update()}function Te(D){_.set(D.clientX,D.clientY),p.subVectors(_,m).multiplyScalar(i.panSpeed),B(p.x,p.y),m.copy(_),i.update()}function De(D){Q(D.clientX,D.clientY),D.deltaY<0?Y(v(D.deltaY)):D.deltaY>0&&G(v(D.deltaY)),i.update()}function Ce(D){let ae=!1;switch(D.code){case i.keys.UP:D.ctrlKey||D.metaKey||D.shiftKey?N(2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):B(0,i.keyPanSpeed),ae=!0;break;case i.keys.BOTTOM:D.ctrlKey||D.metaKey||D.shiftKey?N(-2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):B(0,-i.keyPanSpeed),ae=!0;break;case i.keys.LEFT:D.ctrlKey||D.metaKey||D.shiftKey?L(2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):B(i.keyPanSpeed,0),ae=!0;break;case i.keys.RIGHT:D.ctrlKey||D.metaKey||D.shiftKey?L(-2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):B(-i.keyPanSpeed,0),ae=!0;break}ae&&(D.preventDefault(),i.update())}function Be(D){if(T.length===1)f.set(D.pageX,D.pageY);else{let ae=at(D),xe=.5*(D.pageX+ae.x),pe=.5*(D.pageY+ae.y);f.set(xe,pe)}}function Xe(D){if(T.length===1)m.set(D.pageX,D.pageY);else{let ae=at(D),xe=.5*(D.pageX+ae.x),pe=.5*(D.pageY+ae.y);m.set(xe,pe)}}function Ie(D){let ae=at(D),xe=D.pageX-ae.x,pe=D.pageY-ae.y,Ne=Math.sqrt(xe*xe+pe*pe);g.set(0,Ne)}function qe(D){i.enableZoom&&Ie(D),i.enablePan&&Xe(D)}function O(D){i.enableZoom&&Ie(D),i.enableRotate&&Be(D)}function ge(D){if(T.length==1)u.set(D.pageX,D.pageY);else{let xe=at(D),pe=.5*(D.pageX+xe.x),Ne=.5*(D.pageY+xe.y);u.set(pe,Ne)}d.subVectors(u,f).multiplyScalar(i.rotateSpeed);let ae=i.domElement;L(2*Math.PI*d.x/ae.clientHeight),N(2*Math.PI*d.y/ae.clientHeight),f.copy(u)}function ee(D){if(T.length===1)_.set(D.pageX,D.pageY);else{let ae=at(D),xe=.5*(D.pageX+ae.x),pe=.5*(D.pageY+ae.y);_.set(xe,pe)}p.subVectors(_,m).multiplyScalar(i.panSpeed),B(p.x,p.y),m.copy(_)}function de(D){let ae=at(D),xe=D.pageX-ae.x,pe=D.pageY-ae.y,Ne=Math.sqrt(xe*xe+pe*pe);M.set(0,Ne),y.set(0,Math.pow(M.y/g.y,i.zoomSpeed)),G(y.y),g.copy(M);let lt=(D.pageX+ae.x)*.5,ft=(D.pageY+ae.y)*.5;Q(lt,ft)}function te(D){i.enableZoom&&de(D),i.enablePan&&ee(D)}function Ue(D){i.enableZoom&&de(D),i.enableRotate&&ge(D)}function we(D){i.enabled!==!1&&(T.length===0&&(i.domElement.setPointerCapture(D.pointerId),i.domElement.addEventListener("pointermove",R),i.domElement.addEventListener("pointerup",S)),Fe(D),D.pointerType==="touch"?Pe(D):V(D))}function R(D){i.enabled!==!1&&(D.pointerType==="touch"?Me(D):ue(D))}function S(D){Je(D),T.length===0&&(i.domElement.releasePointerCapture(D.pointerId),i.domElement.removeEventListener("pointermove",R),i.domElement.removeEventListener("pointerup",S)),i.dispatchEvent(Yd),r=s.NONE}function V(D){let ae;switch(D.button){case 0:ae=i.mouseButtons.LEFT;break;case 1:ae=i.mouseButtons.MIDDLE;break;case 2:ae=i.mouseButtons.RIGHT;break;default:ae=-1}switch(ae){case Us.DOLLY:if(i.enableZoom===!1)return;he(D),r=s.DOLLY;break;case Us.ROTATE:if(D.ctrlKey||D.metaKey||D.shiftKey){if(i.enablePan===!1)return;Ee(D),r=s.PAN}else{if(i.enableRotate===!1)return;le(D),r=s.ROTATE}break;case Us.PAN:if(D.ctrlKey||D.metaKey||D.shiftKey){if(i.enableRotate===!1)return;le(D),r=s.ROTATE}else{if(i.enablePan===!1)return;Ee(D),r=s.PAN}break;default:r=s.NONE}r!==s.NONE&&i.dispatchEvent(Gh)}function ue(D){switch(r){case s.ROTATE:if(i.enableRotate===!1)return;K(D);break;case s.DOLLY:if(i.enableZoom===!1)return;ce(D);break;case s.PAN:if(i.enablePan===!1)return;Te(D);break}}function re(D){i.enabled===!1||i.enableZoom===!1||r!==s.NONE||(D.preventDefault(),i.dispatchEvent(Gh),De(D),i.dispatchEvent(Yd))}function ie(D){i.enabled===!1||i.enablePan===!1||Ce(D)}function Pe(D){switch(oe(D),T.length){case 1:switch(i.touches.ONE){case Ns.ROTATE:if(i.enableRotate===!1)return;Be(D),r=s.TOUCH_ROTATE;break;case Ns.PAN:if(i.enablePan===!1)return;Xe(D),r=s.TOUCH_PAN;break;default:r=s.NONE}break;case 2:switch(i.touches.TWO){case Ns.DOLLY_PAN:if(i.enableZoom===!1&&i.enablePan===!1)return;qe(D),r=s.TOUCH_DOLLY_PAN;break;case Ns.DOLLY_ROTATE:if(i.enableZoom===!1&&i.enableRotate===!1)return;O(D),r=s.TOUCH_DOLLY_ROTATE;break;default:r=s.NONE}break;default:r=s.NONE}r!==s.NONE&&i.dispatchEvent(Gh)}function Me(D){switch(oe(D),r){case s.TOUCH_ROTATE:if(i.enableRotate===!1)return;ge(D),i.update();break;case s.TOUCH_PAN:if(i.enablePan===!1)return;ee(D),i.update();break;case s.TOUCH_DOLLY_PAN:if(i.enableZoom===!1&&i.enablePan===!1)return;te(D),i.update();break;case s.TOUCH_DOLLY_ROTATE:if(i.enableZoom===!1&&i.enableRotate===!1)return;Ue(D),i.update();break;default:r=s.NONE}}function Ae(D){i.enabled!==!1&&D.preventDefault()}function Fe(D){T.push(D.pointerId)}function Je(D){delete z[D.pointerId];for(let ae=0;ae<T.length;ae++)if(T[ae]==D.pointerId){T.splice(ae,1);return}}function oe(D){let ae=z[D.pointerId];ae===void 0&&(ae=new $,z[D.pointerId]=ae),ae.set(D.pageX,D.pageY)}function at(D){let ae=D.pointerId===T[0]?T[1]:T[0];return z[ae]}i.domElement.addEventListener("contextmenu",Ae),i.domElement.addEventListener("pointerdown",we),i.domElement.addEventListener("pointercancel",S),i.domElement.addEventListener("wheel",re,{passive:!1}),this.update()}};var Ao=new x;function qn(n,e,t,i,s,r){let o=2*Math.PI*s/4,a=Math.max(r-2*s,0),l=Math.PI/4;Ao.copy(e),Ao[i]=0,Ao.normalize();let c=.5*o/(o+a),h=1-Ao.angleTo(n)/l;return Math.sign(Ao[t])===1?h*c:a/(o+a)+c+c*(1-h)}var Ze=class extends Gn{constructor(e=1,t=1,i=1,s=2,r=.1){if(s=s*2+1,r=Math.min(e/2,t/2,i/2,r),super(1,1,1,s,s,s),s===1)return;let o=this.toNonIndexed();this.index=null,this.attributes.position=o.attributes.position,this.attributes.normal=o.attributes.normal,this.attributes.uv=o.attributes.uv;let a=new x,l=new x,c=new x(e,t,i).divideScalar(2).subScalar(r),h=this.attributes.position.array,f=this.attributes.normal.array,u=this.attributes.uv.array,d=h.length/6,m=new x,_=.5/s;for(let p=0,g=0;p<h.length;p+=3,g+=2)switch(a.fromArray(h,p),l.copy(a),l.x-=Math.sign(l.x)*_,l.y-=Math.sign(l.y)*_,l.z-=Math.sign(l.z)*_,l.normalize(),h[p+0]=c.x*Math.sign(a.x)+l.x*r,h[p+1]=c.y*Math.sign(a.y)+l.y*r,h[p+2]=c.z*Math.sign(a.z)+l.z*r,f[p+0]=l.x,f[p+1]=l.y,f[p+2]=l.z,Math.floor(p/d)){case 0:m.set(1,0,0),u[g+0]=qn(m,l,"z","y",r,i),u[g+1]=1-qn(m,l,"y","z",r,t);break;case 1:m.set(-1,0,0),u[g+0]=1-qn(m,l,"z","y",r,i),u[g+1]=1-qn(m,l,"y","z",r,t);break;case 2:m.set(0,1,0),u[g+0]=1-qn(m,l,"x","z",r,e),u[g+1]=qn(m,l,"z","x",r,i);break;case 3:m.set(0,-1,0),u[g+0]=1-qn(m,l,"x","z",r,e),u[g+1]=1-qn(m,l,"z","x",r,i);break;case 4:m.set(0,0,1),u[g+0]=1-qn(m,l,"x","y",r,e),u[g+1]=1-qn(m,l,"y","x",r,t);break;case 5:m.set(0,0,-1),u[g+0]=qn(m,l,"x","y",r,e),u[g+1]=1-qn(m,l,"y","x",r,t);break}}};var ml=class extends Mr{constructor(e=null){super();let t=new Gn;t.deleteAttribute("uv");let i=new Xn({side:Yt}),s=new Xn,r=5;e!==null&&e._useLegacyLights===!1&&(r=900);let o=new Ds(16777215,r,28,2);o.position.set(.418,16.199,.3),this.add(o);let a=new tt(t,i);a.position.set(-.757,13.219,.717),a.scale.set(31.713,28.305,28.591),this.add(a);let l=new tt(t,s);l.position.set(-10.906,2.009,1.846),l.rotation.set(0,-.195,0),l.scale.set(2.328,7.905,4.651),this.add(l);let c=new tt(t,s);c.position.set(-5.607,-.754,-.758),c.rotation.set(0,.994,0),c.scale.set(1.97,1.534,3.955),this.add(c);let h=new tt(t,s);h.position.set(6.167,.857,7.803),h.rotation.set(0,.561,0),h.scale.set(3.927,6.285,3.687),this.add(h);let f=new tt(t,s);f.position.set(-2.017,.018,6.124),f.rotation.set(0,.333,0),f.scale.set(2.002,4.566,2.064),this.add(f);let u=new tt(t,s);u.position.set(2.291,-.756,-2.621),u.rotation.set(0,-.286,0),u.scale.set(1.546,1.552,1.496),this.add(u);let d=new tt(t,s);d.position.set(-2.193,-.369,-5.547),d.rotation.set(0,.516,0),d.scale.set(3.875,3.487,2.986),this.add(d);let m=new tt(t,Rr(50));m.position.set(-16.116,14.37,8.208),m.scale.set(.1,2.428,2.739),this.add(m);let _=new tt(t,Rr(50));_.position.set(-16.109,18.021,-8.207),_.scale.set(.1,2.425,2.751),this.add(_);let p=new tt(t,Rr(17));p.position.set(14.904,12.198,-1.832),p.scale.set(.15,4.265,6.331),this.add(p);let g=new tt(t,Rr(43));g.position.set(-.462,8.89,14.52),g.scale.set(4.38,5.441,.088),this.add(g);let M=new tt(t,Rr(20));M.position.set(3.235,11.486,-12.541),M.scale.set(2.5,2,.1),this.add(M);let y=new tt(t,Rr(100));y.position.set(0,20,0),y.scale.set(1,.1,1),this.add(y)}dispose(){let e=new Set;this.traverse(t=>{t.isMesh&&(e.add(t.geometry),e.add(t.material))});for(let t of e)t.dispose()}};function Rr(n){let e=new Xt;return e.color.setScalar(n),e}var gl={name:"CopyShader",uniforms:{tDiffuse:{value:null},opacity:{value:1}},vertexShader:`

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


		}`};var Un=class{constructor(){this.isPass=!0,this.enabled=!0,this.needsSwap=!0,this.clear=!1,this.renderToScreen=!1}setSize(){}render(){console.error("THREE.Pass: .render() must be implemented in derived pass.")}dispose(){}},Jv=new xr(-1,1,1,-1,0,1),Wh=class extends Pt{constructor(){super(),this.setAttribute("position",new je([-1,3,0,-1,-1,0,3,-1,0],3)),this.setAttribute("uv",new je([0,2,0,0,2,0],2))}},Kv=new Wh,ss=class{constructor(e){this._mesh=new tt(Kv,e)}dispose(){this._mesh.geometry.dispose()}render(e){e.render(this._mesh,Jv)}get material(){return this._mesh.material}set material(e){this._mesh.material=e}};var Cr=class extends Un{constructor(e,t){super(),this.textureID=t!==void 0?t:"tDiffuse",e instanceof qt?(this.uniforms=e.uniforms,this.material=e):e&&(this.uniforms=is.clone(e.uniforms),this.material=new qt({name:e.name!==void 0?e.name:"unspecified",defines:Object.assign({},e.defines),uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader})),this.fsQuad=new ss(this.material)}render(e,t,i){this.uniforms[this.textureID]&&(this.uniforms[this.textureID].value=i.texture),this.fsQuad.material=this.material,this.renderToScreen?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this.fsQuad.render(e))}dispose(){this.material.dispose(),this.fsQuad.dispose()}};var Ro=class extends Un{constructor(e,t){super(),this.scene=e,this.camera=t,this.clear=!0,this.needsSwap=!1,this.inverse=!1}render(e,t,i){let s=e.getContext(),r=e.state;r.buffers.color.setMask(!1),r.buffers.depth.setMask(!1),r.buffers.color.setLocked(!0),r.buffers.depth.setLocked(!0);let o,a;this.inverse?(o=0,a=1):(o=1,a=0),r.buffers.stencil.setTest(!0),r.buffers.stencil.setOp(s.REPLACE,s.REPLACE,s.REPLACE),r.buffers.stencil.setFunc(s.ALWAYS,o,4294967295),r.buffers.stencil.setClear(a),r.buffers.stencil.setLocked(!0),e.setRenderTarget(i),this.clear&&e.clear(),e.render(this.scene,this.camera),e.setRenderTarget(t),this.clear&&e.clear(),e.render(this.scene,this.camera),r.buffers.color.setLocked(!1),r.buffers.depth.setLocked(!1),r.buffers.color.setMask(!0),r.buffers.depth.setMask(!0),r.buffers.stencil.setLocked(!1),r.buffers.stencil.setFunc(s.EQUAL,1,4294967295),r.buffers.stencil.setOp(s.KEEP,s.KEEP,s.KEEP),r.buffers.stencil.setLocked(!0)}},yl=class extends Un{constructor(){super(),this.needsSwap=!1}render(e){e.state.buffers.stencil.setLocked(!1),e.state.buffers.stencil.setTest(!1)}};var Co=class{constructor(e,t){if(this.renderer=e,this._pixelRatio=e.getPixelRatio(),t===void 0){let i=e.getSize(new $);this._width=i.width,this._height=i.height,t=new sn(this._width*this._pixelRatio,this._height*this._pixelRatio,{type:Dn}),t.texture.name="EffectComposer.rt1"}else this._width=t.width,this._height=t.height;this.renderTarget1=t,this.renderTarget2=t.clone(),this.renderTarget2.texture.name="EffectComposer.rt2",this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2,this.renderToScreen=!0,this.passes=[],this.copyPass=new Cr(gl),this.copyPass.material.blending=ui,this.clock=new ol}swapBuffers(){let e=this.readBuffer;this.readBuffer=this.writeBuffer,this.writeBuffer=e}addPass(e){this.passes.push(e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}insertPass(e,t){this.passes.splice(t,0,e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}removePass(e){let t=this.passes.indexOf(e);t!==-1&&this.passes.splice(t,1)}isLastEnabledPass(e){for(let t=e+1;t<this.passes.length;t++)if(this.passes[t].enabled)return!1;return!0}render(e){e===void 0&&(e=this.clock.getDelta());let t=this.renderer.getRenderTarget(),i=!1;for(let s=0,r=this.passes.length;s<r;s++){let o=this.passes[s];if(o.enabled!==!1){if(o.renderToScreen=this.renderToScreen&&this.isLastEnabledPass(s),o.render(this.renderer,this.writeBuffer,this.readBuffer,e,i),o.needsSwap){if(i){let a=this.renderer.getContext(),l=this.renderer.state.buffers.stencil;l.setFunc(a.NOTEQUAL,1,4294967295),this.copyPass.render(this.renderer,this.writeBuffer,this.readBuffer,e),l.setFunc(a.EQUAL,1,4294967295)}this.swapBuffers()}Ro!==void 0&&(o instanceof Ro?i=!0:o instanceof yl&&(i=!1))}}this.renderer.setRenderTarget(t)}reset(e){if(e===void 0){let t=this.renderer.getSize(new $);this._pixelRatio=this.renderer.getPixelRatio(),this._width=t.width,this._height=t.height,e=this.renderTarget1.clone(),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.renderTarget1=e,this.renderTarget2=e.clone(),this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2}setSize(e,t){this._width=e,this._height=t;let i=this._width*this._pixelRatio,s=this._height*this._pixelRatio;this.renderTarget1.setSize(i,s),this.renderTarget2.setSize(i,s);for(let r=0;r<this.passes.length;r++)this.passes[r].setSize(i,s)}setPixelRatio(e){this._pixelRatio=e,this.setSize(this._width,this._height)}dispose(){this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.copyPass.dispose()}};var Po=class extends Un{constructor(e,t,i=null,s=null,r=null){super(),this.scene=e,this.camera=t,this.overrideMaterial=i,this.clearColor=s,this.clearAlpha=r,this.clear=!0,this.clearDepth=!1,this.needsSwap=!1,this._oldClearColor=new me}render(e,t,i){let s=e.autoClear;e.autoClear=!1;let r,o;this.overrideMaterial!==null&&(o=this.scene.overrideMaterial,this.scene.overrideMaterial=this.overrideMaterial),this.clearColor!==null&&(e.getClearColor(this._oldClearColor),e.setClearColor(this.clearColor)),this.clearAlpha!==null&&(r=e.getClearAlpha(),e.setClearAlpha(this.clearAlpha)),this.clearDepth==!0&&e.clearDepth(),e.setRenderTarget(this.renderToScreen?null:i),this.clear===!0&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),e.render(this.scene,this.camera),this.clearColor!==null&&e.setClearColor(this._oldClearColor),this.clearAlpha!==null&&e.setClearAlpha(r),this.overrideMaterial!==null&&(this.scene.overrideMaterial=o),e.autoClear=s}};var Jd={name:"LuminosityHighPassShader",shaderID:"luminosityHighPass",uniforms:{tDiffuse:{value:null},luminosityThreshold:{value:1},smoothWidth:{value:1},defaultColor:{value:new me(0)},defaultOpacity:{value:0}},vertexShader:`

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

		}`};var Pr=class n extends Un{constructor(e,t,i,s){super(),this.strength=t!==void 0?t:1,this.radius=i,this.threshold=s,this.resolution=e!==void 0?new $(e.x,e.y):new $(256,256),this.clearColor=new me(0,0,0),this.renderTargetsHorizontal=[],this.renderTargetsVertical=[],this.nMips=5;let r=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);this.renderTargetBright=new sn(r,o,{type:Dn}),this.renderTargetBright.texture.name="UnrealBloomPass.bright",this.renderTargetBright.texture.generateMipmaps=!1;for(let f=0;f<this.nMips;f++){let u=new sn(r,o,{type:Dn});u.texture.name="UnrealBloomPass.h"+f,u.texture.generateMipmaps=!1,this.renderTargetsHorizontal.push(u);let d=new sn(r,o,{type:Dn});d.texture.name="UnrealBloomPass.v"+f,d.texture.generateMipmaps=!1,this.renderTargetsVertical.push(d),r=Math.round(r/2),o=Math.round(o/2)}let a=Jd;this.highPassUniforms=is.clone(a.uniforms),this.highPassUniforms.luminosityThreshold.value=s,this.highPassUniforms.smoothWidth.value=.01,this.materialHighPassFilter=new qt({uniforms:this.highPassUniforms,vertexShader:a.vertexShader,fragmentShader:a.fragmentShader}),this.separableBlurMaterials=[];let l=[3,5,7,9,11];r=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);for(let f=0;f<this.nMips;f++)this.separableBlurMaterials.push(this.getSeperableBlurMaterial(l[f])),this.separableBlurMaterials[f].uniforms.invSize.value=new $(1/r,1/o),r=Math.round(r/2),o=Math.round(o/2);this.compositeMaterial=this.getCompositeMaterial(this.nMips),this.compositeMaterial.uniforms.blurTexture1.value=this.renderTargetsVertical[0].texture,this.compositeMaterial.uniforms.blurTexture2.value=this.renderTargetsVertical[1].texture,this.compositeMaterial.uniforms.blurTexture3.value=this.renderTargetsVertical[2].texture,this.compositeMaterial.uniforms.blurTexture4.value=this.renderTargetsVertical[3].texture,this.compositeMaterial.uniforms.blurTexture5.value=this.renderTargetsVertical[4].texture,this.compositeMaterial.uniforms.bloomStrength.value=t,this.compositeMaterial.uniforms.bloomRadius.value=.1;let c=[1,.8,.6,.4,.2];this.compositeMaterial.uniforms.bloomFactors.value=c,this.bloomTintColors=[new x(1,1,1),new x(1,1,1),new x(1,1,1),new x(1,1,1),new x(1,1,1)],this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors;let h=gl;this.copyUniforms=is.clone(h.uniforms),this.blendMaterial=new qt({uniforms:this.copyUniforms,vertexShader:h.vertexShader,fragmentShader:h.fragmentShader,blending:pi,depthTest:!1,depthWrite:!1,transparent:!0}),this.enabled=!0,this.needsSwap=!1,this._oldClearColor=new me,this.oldClearAlpha=1,this.basic=new Xt,this.fsQuad=new ss(null)}dispose(){for(let e=0;e<this.renderTargetsHorizontal.length;e++)this.renderTargetsHorizontal[e].dispose();for(let e=0;e<this.renderTargetsVertical.length;e++)this.renderTargetsVertical[e].dispose();this.renderTargetBright.dispose();for(let e=0;e<this.separableBlurMaterials.length;e++)this.separableBlurMaterials[e].dispose();this.compositeMaterial.dispose(),this.blendMaterial.dispose(),this.basic.dispose(),this.fsQuad.dispose()}setSize(e,t){let i=Math.round(e/2),s=Math.round(t/2);this.renderTargetBright.setSize(i,s);for(let r=0;r<this.nMips;r++)this.renderTargetsHorizontal[r].setSize(i,s),this.renderTargetsVertical[r].setSize(i,s),this.separableBlurMaterials[r].uniforms.invSize.value=new $(1/i,1/s),i=Math.round(i/2),s=Math.round(s/2)}render(e,t,i,s,r){e.getClearColor(this._oldClearColor),this.oldClearAlpha=e.getClearAlpha();let o=e.autoClear;e.autoClear=!1,e.setClearColor(this.clearColor,0),r&&e.state.buffers.stencil.setTest(!1),this.renderToScreen&&(this.fsQuad.material=this.basic,this.basic.map=i.texture,e.setRenderTarget(null),e.clear(),this.fsQuad.render(e)),this.highPassUniforms.tDiffuse.value=i.texture,this.highPassUniforms.luminosityThreshold.value=this.threshold,this.fsQuad.material=this.materialHighPassFilter,e.setRenderTarget(this.renderTargetBright),e.clear(),this.fsQuad.render(e);let a=this.renderTargetBright;for(let l=0;l<this.nMips;l++)this.fsQuad.material=this.separableBlurMaterials[l],this.separableBlurMaterials[l].uniforms.colorTexture.value=a.texture,this.separableBlurMaterials[l].uniforms.direction.value=n.BlurDirectionX,e.setRenderTarget(this.renderTargetsHorizontal[l]),e.clear(),this.fsQuad.render(e),this.separableBlurMaterials[l].uniforms.colorTexture.value=this.renderTargetsHorizontal[l].texture,this.separableBlurMaterials[l].uniforms.direction.value=n.BlurDirectionY,e.setRenderTarget(this.renderTargetsVertical[l]),e.clear(),this.fsQuad.render(e),a=this.renderTargetsVertical[l];this.fsQuad.material=this.compositeMaterial,this.compositeMaterial.uniforms.bloomStrength.value=this.strength,this.compositeMaterial.uniforms.bloomRadius.value=this.radius,this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,e.setRenderTarget(this.renderTargetsHorizontal[0]),e.clear(),this.fsQuad.render(e),this.fsQuad.material=this.blendMaterial,this.copyUniforms.tDiffuse.value=this.renderTargetsHorizontal[0].texture,r&&e.state.buffers.stencil.setTest(!0),this.renderToScreen?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(i),this.fsQuad.render(e)),e.setClearColor(this._oldClearColor,this.oldClearAlpha),e.autoClear=o}getSeperableBlurMaterial(e){let t=[];for(let i=0;i<e;i++)t.push(.39894*Math.exp(-.5*i*i/(e*e))/e);return new qt({defines:{KERNEL_RADIUS:e},uniforms:{colorTexture:{value:null},invSize:{value:new $(.5,.5)},direction:{value:new $(.5,.5)},gaussianCoefficients:{value:t}},vertexShader:`varying vec2 vUv;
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
				}`})}getCompositeMaterial(e){return new qt({defines:{NUM_MIPS:e},uniforms:{blurTexture1:{value:null},blurTexture2:{value:null},blurTexture3:{value:null},blurTexture4:{value:null},blurTexture5:{value:null},bloomStrength:{value:1},bloomFactors:{value:null},bloomTintColors:{value:null},bloomRadius:{value:0}},vertexShader:`varying vec2 vUv;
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
				}`})}};Pr.BlurDirectionX=new $(1,0);Pr.BlurDirectionY=new $(0,1);var Kd={name:"OutputShader",uniforms:{tDiffuse:{value:null},toneMappingExposure:{value:1}},vertexShader:`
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

		}`};var _l=class extends Un{constructor(){super();let e=Kd;this.uniforms=is.clone(e.uniforms),this.material=new il({name:e.name,uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader}),this.fsQuad=new ss(this.material),this._outputColorSpace=null,this._toneMapping=null}render(e,t,i){this.uniforms.tDiffuse.value=i.texture,this.uniforms.toneMappingExposure.value=e.toneMappingExposure,(this._outputColorSpace!==e.outputColorSpace||this._toneMapping!==e.toneMapping)&&(this._outputColorSpace=e.outputColorSpace,this._toneMapping=e.toneMapping,this.material.defines={},yt.getTransfer(this._outputColorSpace)===St&&(this.material.defines.SRGB_TRANSFER=""),this._toneMapping===Lh?this.material.defines.LINEAR_TONE_MAPPING="":this._toneMapping===Dh?this.material.defines.REINHARD_TONE_MAPPING="":this._toneMapping===Uh?this.material.defines.CINEON_TONE_MAPPING="":this._toneMapping===wo?this.material.defines.ACES_FILMIC_TONE_MAPPING="":this._toneMapping===Nh&&(this.material.defines.AGX_TONE_MAPPING=""),this.material.needsUpdate=!0),this.renderToScreen===!0?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this.fsQuad.render(e))}dispose(){this.material.dispose(),this.fsQuad.dispose()}};window.__stashBooted=!0;var Ep=n=>document.querySelector(n),Yr=(n,e)=>{let t={type:n,...e||{}};try{window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(t))}catch{}try{typeof window.onStashEvent=="function"&&window.onStashEvent(t)}catch{}};var Vt=(n,e,t)=>Math.max(e,Math.min(t,n)),nn=(n,e,t)=>n+(e-n)*t,wt=(n,e,t,i)=>nn(n,e,1-Math.exp(-t*i)),fe=(n,e)=>n+Math.random()*(e-n),Sl=n=>n[Math.floor(Math.random()*n.length)],Tl=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches,Ll=[{id:"cloud",name:"Cloud",shell:"#eef2f7",shade:"#c3ccd9",price:0},{id:"mint",name:"Mint",shell:"#c6f6dd",shade:"#7fd6ad",price:0},{id:"peach",name:"Peach",shell:"#fed7aa",shade:"#f0a46a",price:0},{id:"blush",name:"Blush",shell:"#fbcfe8",shade:"#e79cc4",price:0},{id:"lilac",name:"Lilac",shell:"#ddd6fe",shade:"#a99bf0",price:0},{id:"sky",name:"Sky",shell:"#bae6fd",shade:"#7cc4ec",price:0},{id:"lemon",name:"Lemon",shell:"#fef08a",shade:"#dcc548",price:0},{id:"coral",name:"Coral",shell:"#fecaca",shade:"#ee8f8f",price:0},{id:"graphite",name:"Graphite",shell:"#64748b",shade:"#3f4b5e",price:120},{id:"cherry",name:"Cherry",shell:"#fb7185",shade:"#be123c",price:150},{id:"ocean",name:"Ocean",shell:"#60a5fa",shade:"#1d4ed8",price:150},{id:"gold",name:"Gold",shell:"#fcd34d",shade:"#c08a0c",price:250,metal:!0},{id:"black",name:"Black",shell:"#23272f",shade:"#121419",price:150,gloss:!0}],Hr=[{id:"green",name:"Green",hex:"#34d399",price:0},{id:"blue",name:"Blue",hex:"#60a5fa",price:0},{id:"pink",name:"Pink",hex:"#f472b6",price:0},{id:"white",name:"White",hex:"#f1f5f9",price:0},{id:"teal",name:"Teal",hex:"#2dd4bf",price:60},{id:"cyan",name:"Cyan",hex:"#22d3ee",price:60},{id:"purple",name:"Purple",hex:"#a78bfa",price:60},{id:"lime",name:"Lime",hex:"#a3e635",price:60}],du=[{id:"dots",name:"Dots",price:0},{id:"big",name:"Big eyes",price:0},{id:"cat",name:"Cat",price:0},{id:"sunny",name:"Sunny",price:0},{id:"robot",name:"Robot",price:0},{id:"calm",name:"Calm",price:0},{id:"wink",name:"Wink",price:80},{id:"smirk",name:"Smirk",price:80},{id:"tongue",name:"Cheeky",price:80},{id:"kawaii",name:"Squee",price:90},{id:"shy",name:"Shy",price:90},{id:"heart",name:"Heart eyes",price:100},{id:"star",name:"Star eyes",price:100},{id:"sparkle",name:"Sparkle",price:120},{id:"pixel",name:"Pixel",price:120},{id:"money",name:"Money eyes",price:150}],Vl=[["hat","Hats"],["top","Tops"],["neck","Neck"],["hand","Hand"],["back","Back"],["bag","Bags"],["glasses","Glasses"],["watch","Watches"]],pu={hat:[{id:"bow",name:"Bow",price:60},{id:"beanie",name:"Beanie",price:80},{id:"cap",name:"Cap",price:100},{id:"bucket",name:"Bucket hat",price:120},{id:"headphones",name:"Headphones",price:150},{id:"crown",name:"Crown",price:600},{id:"party",name:"Party hat",price:70},{id:"beret",name:"Beret",price:90},{id:"chef",name:"Chef hat",price:110},{id:"tophat",name:"Top hat",price:140},{id:"flowercrown",name:"Flower crown",price:160},{id:"foundercap",name:"Founder cap",price:1e5,founder:!0}],top:[{id:"tee",name:"Coin tee",price:60},{id:"stripes",name:"Stripes",price:90},{id:"hawaiian",name:"Hawaiian",price:120},{id:"hoodie",name:"Hoodie",price:150},{id:"varsity",name:"Varsity",price:200},{id:"suit",name:"Suit",price:250},{id:"tiedye",name:"Tie-dye",price:110},{id:"football",name:"Football shirt",price:140},{id:"denim",name:"Denim jacket",price:180},{id:"puffer",name:"Puffer jacket",price:220},{id:"founderjacket",name:"Founder jacket",price:1e5,founder:!0}],neck:[{id:"bowtie",name:"Bow tie",price:50},{id:"scarf",name:"Scarf",price:100},{id:"chain",name:"Gold chain",price:180},{id:"chain67",name:"67 chain",price:67},{id:"bandana",name:"Bandana",price:70},{id:"medal",name:"Gold medal",price:120},{id:"pearls",name:"Pearls",price:160}],hand:[{id:"matcha",name:"Iced matcha",price:90},{id:"boba",name:"Boba tea",price:90},{id:"coin",name:"Gold coin",price:50},{id:"balloon",name:"Balloon",price:70},{id:"receipt",name:"Receipt",price:40},{id:"icecream",name:"Ice cream",price:60},{id:"coffee",name:"Coffee",price:80},{id:"piggy",name:"Piggy bank",price:100},{id:"phone",name:"Phone",price:130}],back:[{id:"backpack",name:"Backpack",price:150},{id:"cape",name:"Cape",price:300},{id:"wings",name:"Wings",price:350},{id:"jetpack",name:"Jetpack",price:400},{id:"skateboard",name:"Skateboard",price:220},{id:"guitar",name:"Guitar",price:280}],bag:[{id:"bumbag",name:"Bum bag",price:90},{id:"crossbody",name:"Crossbody",price:120},{id:"moneysack",name:"Money sack",price:200},{id:"tote",name:"Tote bag",price:100}],glasses:[{id:"round",name:"Round specs",price:90},{id:"star",name:"Star specs",price:120},{id:"shades",name:"Shades",price:150},{id:"visor",name:"Cyber visor",price:200},{id:"hearts",name:"Heart specs",price:110},{id:"goggles",name:"Ski goggles",price:170},{id:"foundershades",name:"Founder shades",price:1e5,founder:!0}],watch:[{id:"sport",name:"Sport",price:80},{id:"classic",name:"Classic",price:120},{id:"smart",name:"Smart",price:150},{id:"diamond",name:"Diamond",price:500},{id:"beads",name:"Bead bracelet",price:60},{id:"fitband",name:"Fitness band",price:160}]},Sp=new Set(["hat","glasses"]),Tp=new Set(["beanie","cap","foundercap","bucket","headphones","tophat","beret","chef"]),wl=["baby","kid","teen","grown"],$v=["ok","low","glitch","critical","dead"];var wp={baby:.84,kid:.88,teen:.96,grown:1.04},Io={shell:"#a8b0bc",shade:"#7c8594"},mu={hat:null,top:null,neck:null,hand:null,back:null,bag:null,glasses:null,watch:null},jv={colour:"cloud",led:"green",face:"dots",wear:{...mu}},J={...jv,wear:{...mu},stage:"baby",life:"ok",mood:"happy"},Fn=()=>wl.includes(J.stage)?J.stage:"baby";var $d=()=>["low","glitch","critical"].includes(J.life),Vr=()=>(Hr.find(n=>n.id===J.led)||Hr[0]).hex,gu=()=>Ll.find(n=>n.id===J.colour)||Ll[0],$n=Ep("#c"),yu=Ep("#stage"),gn;try{gn=new go({canvas:$n,antialias:!0,alpha:!0,powerPreference:"high-performance"})}catch(n){throw Yr("error",{reason:"no_webgl"}),n}gn.setPixelRatio(Math.min(window.devicePixelRatio||1,2));gn.toneMapping=wo;gn.toneMappingExposure=.86;gn.shadowMap.enabled=!0;gn.shadowMap.type=Ih;var _t=new Mr,Qv=new br(gn);_t.environment=Qv.fromScene(new ml,.04).texture;var jd=(n,e,t)=>{let i=document.createElement("canvas");i.width=64,i.height=256;let s=i.getContext("2d"),r=s.createRadialGradient(32,100,0,32,110,190);r.addColorStop(0,n),r.addColorStop(.48,e),r.addColorStop(1,t),s.fillStyle=r,s.fillRect(0,0,64,256);let o=new Cs(i);return o.colorSpace=kt,o},nu={live:jd("#2a3f66","#182644","#0f182b"),dead:jd("#323b4b","#1e2430","#10141b")};_t.background=nu.live;var $t=new dn(34,1,.1,60);$t.position.set(.9,1.3,5);var zn=null,Nn=null,Qd=null,ex=new Xt({color:0}),tx=new Er({color:0}),Xh=new Map,nx=n=>{let e=n.material;return!e||Array.isArray(e)?!1:e===Yl||n.userData.glow?!0:!!(e.emissive&&(e.emissiveIntensity||0)*Math.max(e.emissive.r,e.emissive.g,e.emissive.b)>.9)};try{let n=()=>new sn(1,1,{type:Dn,samples:4});Nn=new Co(gn,n()),Nn.renderToScreen=!1,Nn.addPass(new Po(_t,$t)),Qd=new Pr(new $(256,256),.55,.3,.32),Nn.addPass(Qd);let e=new Cr(new qt({uniforms:{baseTexture:{value:null},bloomTexture:{value:Nn.renderTarget2.texture}},vertexShader:"varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",fragmentShader:"uniform sampler2D baseTexture; uniform sampler2D bloomTexture; varying vec2 vUv; void main() { gl_FragColor = texture2D(baseTexture, vUv) + vec4(texture2D(bloomTexture, vUv).rgb, 0.0); }"}),"baseTexture");e.needsSwap=!0,zn=new Co(gn,n()),zn.addPass(new Po(_t,$t)),zn.addPass(e),zn.addPass(new _l)}catch{zn=null,Nn=null}var Os={frames:0,time:0,checked:!1},Dl=()=>{if(!zn||!Nn){gn.render(_t,$t);return}let n=_t.background;_t.background=null,_t.traverse(e=>{(e.isMesh&&!nx(e)||e.isLine)&&(Xh.set(e,e.material),e.material=e.isLine?tx:ex)}),Nn.render(),Xh.forEach((e,t)=>{t.material=e}),Xh.clear(),_t.background=n,zn.render()},zt=new pl($t,$n);zt.enableDamping=!0;zt.dampingFactor=.08;zt.enablePan=!1;zt.rotateSpeed=.75;zt.zoomSpeed=.8;zt.minPolarAngle=.28;zt.maxPolarAngle=Math.PI*.54;zt.target.set(0,.9,0);var iu=new sl(14543103,1712952,.85);_t.add(iu);var Vi=new wr(16774890,2.3);Vi.position.set(2.4,4.2,3.2);Vi.castShadow=!0;Vi.shadow.mapSize.set(2048,2048);Object.assign(Vi.shadow.camera,{left:-2.2,right:2.2,top:3.2,bottom:-1.2,near:.5,far:14});Vi.shadow.bias=-4e-4;Vi.shadow.normalBias=.025;_t.add(Vi);var Ho=new wr(8246268,1.7);Ho.position.set(-3,2.6,-3.2);_t.add(Ho);var Ap=new wr(12891645,.5);Ap.position.set(-3,1.2,2.5);_t.add(Ap);function st(n,e,t,i={}){let s=document.createElement("canvas");s.width=n,s.height=e;let r=s.getContext("2d");t(r,n,e);let o=new Cs(s);return o.colorSpace=i.linear?wn:kt,o.anisotropy=4,i.repeat&&(o.wrapS=o.wrapT=ho,o.repeat.set(i.repeat[0],i.repeat[1])),o}function Gl(n){return(e,t,i)=>{let s=e.createRadialGradient(t/2,i/2,0,t/2,i/2,t/2);n.forEach(([r,o])=>s.addColorStop(r,o)),e.fillStyle=s,e.fillRect(0,0,t,i)}}var ix=new Xt({map:st(256,256,Gl([[0,"rgba(148,170,210,0.20)"],[.55,"rgba(120,140,180,0.08)"],[1,"rgba(0,0,0,0)"]])),transparent:!0,depthWrite:!1}),Rp=new tt(new yi(2.6,64),ix);Rp.rotation.x=-Math.PI/2;_t.add(Rp);var Cp=new Xt({color:3462041,transparent:!0,opacity:.16,depthWrite:!1}),_u=new tt(new tl(1.62,1.645,96),Cp);_u.rotation.x=-Math.PI/2;_u.position.y=.003;_t.add(_u);var Wl=new tt(new mn(7,7),new nl({opacity:.3}));Wl.rotation.x=-Math.PI/2;Wl.position.y=.002;Wl.receiveShadow=!0;_t.add(Wl);var Xl=new tt(new mn(1.7,1.7),new Xt({map:st(128,128,Gl([[0,"rgba(2,6,14,0.75)"],[.5,"rgba(2,6,14,0.3)"],[1,"rgba(2,6,14,0)"]])),transparent:!0,depthWrite:!1}));Xl.rotation.x=-Math.PI/2;Xl.position.y=.004;_t.add(Xl);var rs=(n,e={})=>new We({color:n,roughness:.42,metalness:0,clearcoat:.6,clearcoatRoughness:.28,...e}),Le={shell:rs("#eef2f7",{sheen:.4,sheenColor:new me("#ffffff"),sheenRoughness:.6}),shade:rs("#c3ccd9",{roughness:.5}),sleeve:rs("#eef2f7"),fore:rs("#eef2f7"),leg:rs("#c3ccd9",{roughness:.5}),dark:rs("#0b1220",{roughness:.25,clearcoat:1}),led:new Xn({color:0,emissive:new me("#34d399"),emissiveIntensity:2.4,roughness:.3}),gold:new We({color:"#f5c542",metalness:1,roughness:.2,clearcoat:.5}),silver:new We({color:"#eef2f7",metalness:1,roughness:.14,clearcoat:.6}),glass:new We({color:"#ffffff",roughness:.05,metalness:0,transparent:!0,opacity:.28,clearcoat:1,side:dt,depthWrite:!1})},qh=new Map,ne=(n,e)=>{let t=n+JSON.stringify(e||{});return qh.has(t)||qh.set(t,rs(n,e)),qh.get(t)},sx=(n,e=2)=>new Xn({color:0,emissive:new me(n),emissiveIntensity:e});function F(n,e,t,i){let s=new tt(n,e);return s.castShadow=!0,s.receiveShadow=!0,i&&(s.userData.part=i),t&&t.add(s),s}var se=(n,e=0,t=0,i=0)=>{let s=new Ki;return s.position.set(e,t,i),n&&n.add(s),s};function Gs(n,e,t,i){let s=n[0]-e,r=n[1]-e,o=n[2]-e,a=Math.max(Math.abs(t)-s,0),l=Math.max(Math.abs(i)-r,0),c=a*a+l*l;return c>=e*e?o:o+Math.sqrt(e*e-c)}function Fs(n,e,t,i,s,r,o,a=44,l=30){let c=new mn(n,e,a,l),h=c.attributes.position;for(let f=0;f<h.count;f++){let u=h.getX(f)+t,d=h.getY(f)+i;h.setXYZ(f,u,d,Gs(s,r,u,d)+o)}return c.computeVertexNormals(),c}var xi=[.64,.54,.5],Kn=.4,vu=[.56,.54,.49],ql=.48,Tn=[.4,.3,.31],ln=.24,ai=.48,Ul=.3,xu=512,Pp=348,Jo=document.createElement("canvas");Jo.width=xu;Jo.height=Pp;var rx=Jo.getContext("2d"),Vo=new Cs(Jo);Vo.colorSpace=kt;Vo.anisotropy=8;var Yl=new We({color:16777215,map:Vo,emissive:16777215,emissiveMap:Vo,emissiveIntensity:1.3,roughness:.16,metalness:0,clearcoat:1,clearcoatRoughness:.05,alphaTest:.5});function an(n,e,t,i,s,r){n.beginPath(),n.moveTo(e+r,t),n.arcTo(e+i,t,e+i,t+s,r),n.arcTo(e+i,t+s,e,t+s,r),n.arcTo(e,t+s,e,t,r),n.arcTo(e,t,e+i,t,r),n.closePath()}function Ko(n,e,t,i){let s=e/xu;n.save(),n.setTransform(1,0,0,1,0,0),n.clearRect(0,0,e,t),an(n,0,0,e,t,t*.44),n.fillStyle=i.expr==="off"?"#070b13":"#0b1220",n.fill(),n.clip();let r=n.createRadialGradient(e*.38,t*.3,4,e*.5,t*.5,e*.62);if(r.addColorStop(0,"rgba(120,160,255,0.06)"),r.addColorStop(1,"rgba(0,0,0,0.3)"),n.fillStyle=r,n.fillRect(0,0,e,t),n.save(),i.crt){let v=Math.max(.015,1-i.crt*1.25),L=i.crt>.8?Math.max(.02,1-(i.crt-.8)*5):1;n.translate(e/2,t/2),n.scale(L,v),n.translate(-e/2,-t/2)}let o=i.col,a=i.glow??1;n.fillStyle=o,n.strokeStyle=o,n.lineCap="round",n.lineJoin="round",n.shadowColor=o,n.shadowBlur=26*s*a;let l=(i.lx||0)*24*s,c=(i.ly||0)*16*s,h=164*s+l,f=348*s+l,u=164*s+c,d=256*s+l,m=250*s+c,_=i.blink||0,p=(v,L,N)=>{n.save(),n.translate(v,L),n.scale(1,Math.max(.1,1-_)),N(),n.restore()},g=(v,L,N)=>{n.beginPath(),n.arc(v,L,N,0,Math.PI*2),n.fill()},M=(v,L,N,W=m)=>{n.lineWidth=N*s,n.beginPath(),n.moveTo(d-v*s,W),n.quadraticCurveTo(d,W+L*s,d+v*s,W),n.stroke()},y=(v,L)=>{n.beginPath(),n.moveTo(d-v*s,m-8*s),n.quadraticCurveTo(d,m+L*s,d+v*s,m-8*s),n.closePath(),n.fill()},b=(v,L,N,W)=>{n.lineWidth=W*s,n.beginPath(),n.arc(v,L+N*.45*s,N*s,Math.PI*1.12,Math.PI*1.88),n.stroke()},I=(v,L,N)=>{n.save(),n.shadowBlur=0,n.fillStyle="rgba(255,255,255,0.92)",g(v*s,L*s,N*s),n.restore()},A=1+(i.chub||0)*.7,T=(v=.42)=>{n.save(),n.shadowBlur=0,n.fillStyle=`rgba(251,113,133,${Math.min(.85,v*(1+(i.chub||0)*.5))})`,n.beginPath(),n.ellipse(90*s+l*.5,240*s+c*.5,34*s*A,18*s*A,0,0,Math.PI*2),n.ellipse(422*s+l*.5,240*s+c*.5,34*s*A,18*s*A,0,0,Math.PI*2),n.fill(),n.restore()},z=v=>{n.save(),n.shadowBlur=0,n.strokeStyle=`rgba(226,232,240,${v})`,n.lineWidth=5*s,n.beginPath(),n.moveTo(430*s,0),n.lineTo(388*s,72*s),n.lineTo(428*s,124*s),n.lineTo(356*s,206*s),n.lineTo(386*s,300*s),n.moveTo(388*s,72*s),n.lineTo(318*s,60*s),n.moveTo(428*s,124*s),n.lineTo(500*s,150*s),n.moveTo(356*s,206*s),n.lineTo(300*s,236*s),n.stroke(),n.restore()};switch(i.expr){case"big":p(h,u,()=>{g(0,0,54*s),I(-16,-18,15)}),p(f,u,()=>{g(0,0,54*s),I(-16,-18,15)}),M(34,28,18,m+10*s),T();break;case"cat":p(h,u,()=>g(0,0,30*s)),p(f,u,()=>g(0,0,30*s)),n.beginPath(),n.moveTo(d-14*s,m-36*s),n.lineTo(d+14*s,m-36*s),n.lineTo(d,m-22*s),n.closePath(),n.fill(),n.lineWidth=15*s,n.beginPath(),n.moveTo(d-52*s,m-4*s),n.quadraticCurveTo(d-26*s,m+32*s,d,m-6*s),n.quadraticCurveTo(d+26*s,m+32*s,d+52*s,m-4*s),n.stroke(),n.lineWidth=7*s,n.beginPath(),n.moveTo(34*s,206*s),n.lineTo(104*s,220*s),n.moveTo(34*s,250*s),n.lineTo(104*s,240*s),n.moveTo(478*s,206*s),n.lineTo(408*s,220*s),n.moveTo(478*s,250*s),n.lineTo(408*s,240*s),n.stroke(),T(.3);break;case"sunny":b(h,u,40,20),b(f,u,40,20),y(62,78),T(.5);break;case"wink":p(h,u,()=>g(0,0,36*s)),n.lineWidth=20*s,n.beginPath(),n.moveTo(f-36*s,u+6*s),n.quadraticCurveTo(f,u-30*s,f+36*s,u+6*s),n.stroke(),M(54,40,20),n.save(),n.shadowBlur=0,n.fillStyle="#fb7185",n.beginPath(),n.ellipse(d+22*s,m+26*s,16*s,13*s,0,0,Math.PI),n.fill(),n.restore(),T();break;case"pixel":{let v=22*s,L=(N,W,C,B)=>n.fillRect(C+N*v-v/2,B+W*v-v/2,v*.9,v*.9);p(h,u,()=>{L(-.5,-.5,0,0),L(.5,-.5,0,0),L(-.5,.5,0,0),L(.5,.5,0,0)}),p(f,u,()=>{L(-.5,-.5,0,0),L(.5,-.5,0,0),L(-.5,.5,0,0),L(.5,.5,0,0)}),[[-3,0],[-2,1],[-1,1],[0,1],[1,1],[2,1],[3,0]].forEach(([N,W])=>L(N,W,d,m-6*s)),n.save(),n.shadowBlur=0,n.fillStyle="rgba(11,18,32,0.55)";for(let N=0;N<e;N+=8*s)n.fillRect(N,0,2*s,t);for(let N=0;N<t;N+=8*s)n.fillRect(0,N,e,2*s);n.restore();break}case"worried":p(h,u+18*s,()=>g(0,0,26*s)),p(f,u+18*s,()=>g(0,0,26*s)),n.lineWidth=15*s,n.beginPath(),n.moveTo(h-44*s,u-36*s),n.lineTo(h+30*s,u-14*s),n.moveTo(f+44*s,u-36*s),n.lineTo(f-30*s,u-14*s),n.stroke(),n.lineWidth=17*s,n.beginPath(),n.moveTo(d-60*s,m+20*s),n.quadraticCurveTo(d-30*s,m-6*s,d,m+12*s),n.quadraticCurveTo(d+30*s,m+30*s,d+60*s,m+6*s),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="#7dd3fc",n.beginPath(),n.moveTo(452*s,56*s),n.quadraticCurveTo(474*s,92*s,452*s,100*s),n.quadraticCurveTo(430*s,92*s,452*s,56*s),n.fill(),n.restore();break;case"cheer":b(h,u,44,24),b(f,u,44,24),y(66,92),T(.55);break;case"squint":n.lineWidth=22*s,[h,f].forEach(v=>{n.beginPath(),n.moveTo(v-36*s,u+18*s),n.lineTo(v,u-16*s),n.lineTo(v+36*s,u+18*s),n.stroke()}),y(60,84),T(.6);break;case"sleepy":[h,f].forEach(v=>{n.beginPath(),n.arc(v,u+4*s,34*s,0,Math.PI),n.closePath(),n.fill(),n.lineWidth=10*s,n.beginPath(),n.moveTo(v-42*s,u+2*s),n.lineTo(v+42*s,u+2*s),n.stroke()}),M(22,6,16,m+8*s);break;case"dizzy":n.lineWidth=11*s,[h,f].forEach((v,L)=>{n.beginPath();for(let N=0;N<Math.PI*4.2;N+=.2){let W=(4+N*6.5)*s,C=N*(L?-1:1)+i.t*6,B=v+Math.cos(C)*W,G=u+Math.sin(C)*W;N===0?n.moveTo(B,G):n.lineTo(B,G)}n.stroke()}),n.lineWidth=15*s,n.beginPath(),n.moveTo(d-56*s,m+10*s);for(let v=1;v<=8;v++)n.lineTo(d-56*s+v*14*s,m+10*s+(v%2?-12:12)*s);n.stroke();break;case"glitch":{p(h,u,()=>g(0,0,34*s)),n.fillRect(f-40*s,u-6*s,80*s,24*s),n.lineWidth=15*s,n.beginPath(),n.moveTo(d-64*s,m+10*s);for(let L=1;L<=6;L++)n.lineTo(d-64*s+L*21.3*s,m+10*s+(L%2?-22:0)*s);n.stroke(),n.shadowBlur=0,n.globalAlpha=.3,n.fillRect(0,70*s,e,16*s),n.fillRect(70*s,284*s,e*.6,10*s),n.globalAlpha=1;let v=3+Math.floor(Math.random()*4);for(let L=0;L<v;L++){let N=Math.random()*t,W=(6+Math.random()*34)*s,C=(Math.random()-.5)*80*s;n.drawImage((Jo===n.canvas,n.canvas),0,N,e,W,C,N,e,W)}for(let L=0;L<6;L++)n.globalAlpha=.22,n.fillRect(Math.random()*e,Math.random()*t,fe(8,60)*s,fe(4,14)*s);n.globalAlpha=1;break}case"critical":n.lineWidth=20*s,[h,f].forEach(v=>{n.beginPath(),n.moveTo(v-30*s,u-30*s),n.lineTo(v+30*s,u+30*s),n.moveTo(v+30*s,u-30*s),n.lineTo(v-30*s,u+30*s),n.stroke()}),n.lineWidth=18*s,n.beginPath(),n.moveTo(d-56*s,m+26*s),n.quadraticCurveTo(d,m-28*s,d+56*s,m+26*s),n.stroke(),z(.85);break;case"off":n.shadowBlur=0,n.strokeStyle="#2b3646",n.lineWidth=14*s,n.beginPath(),n.arc(256*s,176*s,46*s,-Math.PI/2+.65,-Math.PI/2-.65+Math.PI*2),n.stroke(),n.beginPath(),n.moveTo(256*s,112*s),n.lineTo(256*s,172*s),n.stroke(),z(.55);break;case"boot":{n.font=`700 ${78*s}px Fredoka, 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("STASH",e/2,t*.42),n.lineWidth=6*s,an(n,e*.25,t*.62,e*.5,24*s,12*s),n.stroke(),an(n,e*.25+6*s,t*.62+6*s,Math.max(1,(e*.5-12*s)*Vt(i.progress,0,1)),12*s,6*s),n.fill();break}case"charge":{let v=e*.3,L=t*.28,N=e*.36,W=t*.44;n.lineWidth=14*s,an(n,v,L,N,W,22*s),n.stroke(),n.fillRect(v+N+8*s,L+W*.32,18*s,W*.36),an(n,v+18*s,L+18*s,Math.max(1,(N-36*s)*Vt(i.progress,0,1)),W-36*s,10*s),n.fill(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.moveTo(e*.5+6*s,L+26*s),n.lineTo(e*.45,t*.52),n.lineTo(e*.5,t*.52),n.lineTo(e*.48,L+W-26*s),n.lineTo(e*.56,t*.46),n.lineTo(e*.51,t*.46),n.closePath(),n.fill();break}case"robot":p(h,u,()=>{an(n,-36*s,-26*s,72*s,52*s,12*s),n.fill()}),p(f,u,()=>{an(n,-36*s,-26*s,72*s,52*s,12*s),n.fill()}),an(n,d-64*s,m-6*s,128*s,20*s,8*s),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",[-22,0,22].forEach(v=>n.fillRect(d+(v-3)*s,m-8*s,6*s,24*s)),n.restore();break;case"calm":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.arc(v,u-14*s,36*s,Math.PI*.15,Math.PI*.85),n.stroke()}),M(36,22,16,m+4*s),T(.38);break;case"smirk":p(h,u+6*s,()=>g(0,0,32*s)),p(f,u+6*s,()=>g(0,0,32*s)),n.lineWidth=13*s,n.beginPath(),n.moveTo(f-40*s,u-48*s),n.quadraticCurveTo(f,u-74*s,f+42*s,u-52*s),n.stroke(),n.lineWidth=18*s,n.beginPath(),n.moveTo(d-52*s,m+14*s),n.quadraticCurveTo(d+10*s,m+30*s,d+58*s,m-14*s),n.stroke(),T(.3);break;case"tongue":p(h,u,()=>g(0,0,32*s)),n.lineWidth=18*s,n.beginPath(),n.moveTo(f-34*s,u-18*s),n.lineTo(f+30*s,u),n.lineTo(f-34*s,u+18*s),n.stroke(),y(58,62),n.save(),n.shadowBlur=0,n.fillStyle="#fb7185",n.beginPath(),n.ellipse(d+14*s,m+30*s,24*s,26*s,0,0,Math.PI*2),n.fill(),n.strokeStyle="#be123c",n.lineWidth=4*s,n.beginPath(),n.moveTo(d+14*s,m+14*s),n.lineTo(d+14*s,m+38*s),n.stroke(),n.restore(),T(.45);break;case"kawaii":n.lineWidth=20*s,n.beginPath(),n.moveTo(h-32*s,u-30*s),n.lineTo(h+26*s,u),n.lineTo(h-32*s,u+30*s),n.stroke(),n.beginPath(),n.moveTo(f+32*s,u-30*s),n.lineTo(f-26*s,u),n.lineTo(f+32*s,u+30*s),n.stroke(),n.lineWidth=14*s,n.beginPath(),n.moveTo(d-40*s,m),n.quadraticCurveTo(d-20*s,m+30*s,d,m+2*s),n.quadraticCurveTo(d+20*s,m+30*s,d+40*s,m),n.stroke(),T(.7);break;case"shy":p(h-10*s,u+20*s,()=>g(0,0,31*s)),p(f-10*s,u+20*s,()=>g(0,0,31*s)),n.lineWidth=12*s,n.beginPath(),n.moveTo(d-30*s,m+14*s),n.quadraticCurveTo(d-15*s,m+4*s,d,m+14*s),n.quadraticCurveTo(d+15*s,m+24*s,d+30*s,m+14*s),n.stroke(),T(.8),n.save(),n.shadowBlur=0,n.strokeStyle="rgba(251,113,133,0.9)",n.lineWidth=5*s,[70,92,114,398,420,442].forEach(v=>{n.beginPath(),n.moveTo(v*s+l*.5,228*s+c*.5),n.lineTo((v-10)*s+l*.5,252*s+c*.5),n.stroke()}),n.restore();break;case"heart":{let v=(N,W,C)=>{n.beginPath(),n.moveTo(N,W+C*.9),n.bezierCurveTo(N-C*1.6,W-C*.1,N-C*.9,W-C*1.3,N,W-C*.45),n.bezierCurveTo(N+C*.9,W-C*1.3,N+C*1.6,W-C*.1,N,W+C*.9),n.fill()};n.save(),n.fillStyle="#fb7185",n.shadowColor="#fb7185";let L=1+Math.sin((i.t||0)*7)*.06;p(h,u,()=>v(0,0,44*s*L)),p(f,u,()=>v(0,0,44*s*L)),n.restore(),y(54,70);break}case"star":{let v=(N,W,C,B)=>{n.beginPath();for(let G=0;G<10;G++){let Y=G/10*Math.PI*2-Math.PI/2,Q=G%2?B:C;n.lineTo(N+Math.cos(Y)*Q,W+Math.sin(Y)*Q)}n.closePath(),n.fill()};n.save(),n.fillStyle="#fde047",n.shadowColor="#fde047";let L=Math.sin((i.t||0)*3)*.12;[h,f].forEach(N=>p(N,u,()=>{n.rotate(L),v(0,0,52*s,22*s)})),n.restore(),y(60,80),T(.4);break}case"sparkle":p(h,u,()=>{g(0,0,56*s),I(-18,-20,17),I(16,18,8)}),p(f,u,()=>{g(0,0,56*s),I(-18,-20,17),I(16,18,8)}),n.lineWidth=14*s,n.beginPath(),n.arc(d,m+8*s,16*s,0,Math.PI*2),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="rgba(255,255,255,0.9)",[[70,80,12],[450,70,10],[440,270,8]].forEach(([v,L,N])=>{let W=.6+.4*Math.abs(Math.sin((i.t||0)*4+v));n.beginPath(),n.moveTo(v*s,(L-N*1.8*W)*s),n.lineTo((v+N*.4)*s,L*s),n.lineTo(v*s,(L+N*1.8*W)*s),n.lineTo((v-N*.4)*s,L*s),n.closePath(),n.fill(),n.beginPath(),n.moveTo((v-N*1.8*W)*s,L*s),n.lineTo(v*s,(L+N*.4)*s),n.lineTo((v+N*1.8*W)*s,L*s),n.lineTo(v*s,(L-N*.4)*s),n.closePath(),n.fill()}),n.restore(),T(.5);break;case"money":n.save(),n.fillStyle="#fbbf24",n.shadowColor="#fbbf24",n.font=`800 ${128*s}px -apple-system, 'Helvetica Neue', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",[h,f].forEach(v=>p(v,u+6*s,()=>n.fillText("\xA3",0,0))),n.restore(),y(70,86),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.fillRect(d-64*s,m-8*s,128*s,10*s),n.restore();break;case"sip":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.arc(v,u-10*s,34*s,Math.PI*.18,Math.PI*.82),n.stroke()}),n.beginPath(),n.ellipse(d-20*s,m+6*s,15*s,12*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d-20*s,m+6*s,6*s,5*s,0,0,Math.PI*2),n.fill(),n.restore(),T(.6);break;case"content":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.arc(v,u+18*s,36*s,Math.PI*1.15,Math.PI*1.85),n.stroke()}),M(40,26,16,m+4*s),T(.7);break;case"yawn":n.lineWidth=14*s,[h,f].forEach(v=>{n.beginPath(),n.moveTo(v-36*s,u+4*s),n.quadraticCurveTo(v,u+18*s,v+36*s,u+4*s),n.stroke()}),n.beginPath(),n.ellipse(d,m+14*s,30*s,40*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d,m+16*s,19*s,28*s,0,0,Math.PI*2),n.fill(),n.restore();break;case"surprised":p(h,u-6*s,()=>{g(0,0,40*s),I(-12,-14,11)}),p(f,u-6*s,()=>{g(0,0,40*s),I(-12,-14,11)}),n.lineWidth=14*s,n.beginPath(),n.ellipse(d,m+12*s,20*s,26*s,0,0,Math.PI*2),n.stroke();break;case"angry":n.lineWidth=17*s,n.beginPath(),n.moveTo(h-46*s,u-44*s),n.lineTo(h+36*s,u-12*s),n.moveTo(f+46*s,u-44*s),n.lineTo(f-36*s,u-12*s),n.stroke(),[h,f].forEach(v=>{n.beginPath(),n.arc(v,u+8*s,30*s,0,Math.PI),n.closePath(),n.fill()}),n.lineWidth=18*s,n.beginPath(),n.moveTo(d-50*s,m+26*s),n.quadraticCurveTo(d,m-18*s,d+50*s,m+26*s),n.stroke();break;case"pant":n.lineWidth=16*s,[h,f].forEach((v,L)=>{let N=L?-1:1;n.beginPath(),n.moveTo(v-30*s*N,u-16*s),n.lineTo(v+18*s*N,u+4*s),n.lineTo(v-30*s*N,u+22*s),n.stroke()}),n.beginPath(),n.ellipse(d,m+14*s,26*s,22*s+Math.sin((i.t||0)*12)*6*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d,m+16*s,15*s,12*s+Math.sin((i.t||0)*12)*4*s,0,0,Math.PI*2),n.fill(),n.fillStyle="#7dd3fc",n.beginPath(),n.moveTo(452*s,56*s),n.quadraticCurveTo(474*s,92*s,452*s,100*s),n.quadraticCurveTo(430*s,92*s,452*s,56*s),n.fill(),n.restore(),T(.7);break;case"stuffed":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.arc(v,u+18*s,34*s,Math.PI*1.15,Math.PI*1.85),n.stroke()}),n.lineWidth=12*s,n.beginPath(),n.ellipse(d,m+8*s,13*s,15*s,0,0,Math.PI*2),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="rgba(251,113,133,0.75)",n.beginPath(),n.ellipse(96*s,236*s,48*s,30*s,0,0,Math.PI*2),n.ellipse(416*s,236*s,48*s,30*s,0,0,Math.PI*2),n.fill(),n.restore();break;case"buzzed":{let v=Math.sin((i.t||0)*61)*4*s,L=Math.cos((i.t||0)*53)*3*s;[h,f].forEach(N=>{n.lineWidth=12*s,n.beginPath(),n.arc(N+v,u+L,46*s,0,Math.PI*2),n.stroke(),g(N+v*2,u+L*2,13*s)}),n.lineWidth=12*s,n.beginPath();for(let N=0;N<=8;N++){let W=d-56*s+N*14*s,C=m+8*s+(N%2?-9:9)*s;N?n.lineTo(W,C):n.moveTo(W,C)}n.stroke();break}case"strain":{let v=1+Math.sin((i.t||0)*30)*.04;n.lineWidth=21*s,[h,f].forEach((L,N)=>{let W=N?-1:1;n.beginPath(),n.moveTo(L-38*s*W,u-26*s*v),n.lineTo(L+20*s*W,u+2*s),n.lineTo(L-38*s*W,u+28*s*v),n.stroke()}),n.lineWidth=12*s,an(n,d-62*s,m-14*s,124*s,50*s,18*s),n.stroke(),n.save(),n.shadowBlur=0,n.globalAlpha=.9,an(n,d-56*s,m-8*s,112*s,38*s,14*s),n.fill(),n.globalAlpha=1,n.fillStyle="#0b1220",n.fillRect(d-56*s,m+9*s,112*s,4*s),[-28,0,28].forEach(L=>n.fillRect(d+(L-2)*s,m-8*s,4*s,38*s)),n.restore(),T(.85),n.save(),n.shadowBlur=0,n.strokeStyle="rgba(248,113,113,0.9)",n.lineWidth=7*s,[[60,70,-1],[452,70,1]].forEach(([L,N,W])=>{for(let C=0;C<3;C++)n.beginPath(),n.moveTo((L+W*C*4)*s,(N+C*22)*s),n.lineTo((L+W*(26+C*4))*s,(N+C*22-8)*s),n.stroke()}),n.restore();break}case"puff":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.moveTo(v-40*s,u+4*s),n.quadraticCurveTo(v,u-18*s,v+40*s,u+4*s),n.stroke()}),n.lineWidth=14*s,n.beginPath(),n.moveTo(d-22*s,m+10*s),n.lineTo(d+22*s,m+10*s),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="rgba(251,113,133,0.8)",n.beginPath(),n.ellipse(104*s,236*s,56*s,40*s,0,0,Math.PI*2),n.ellipse(408*s,236*s,56*s,40*s,0,0,Math.PI*2),n.fill(),n.strokeStyle=o,n.lineWidth=8*s,n.beginPath(),n.arc(104*s,236*s,56*s,Math.PI*.75,Math.PI*1.25),n.stroke(),n.beginPath(),n.arc(408*s,236*s,56*s,-Math.PI*.25,Math.PI*.25),n.stroke(),n.restore();break;case"focus":[h,f].forEach((v,L)=>{let N=L?-1:1;n.save(),n.beginPath(),n.moveTo(v-50*s,u-12*s-N*10*s),n.lineTo(v+50*s,u-12*s+N*10*s),n.lineTo(v+50*s,u+60*s),n.lineTo(v-50*s,u+60*s),n.closePath(),n.clip(),p(v,u+6*s,()=>g(0,0,34*s)),n.restore(),n.lineWidth=15*s,n.beginPath(),n.moveTo(v-46*s,u-22*s-N*12*s),n.lineTo(v+40*s,u-22*s+N*12*s),n.stroke()}),n.lineWidth=16*s,n.beginPath(),n.moveTo(d-34*s,m+14*s),n.quadraticCurveTo(d,m+6*s,d+34*s,m+14*s),n.stroke(),T(.5);break;case"phew":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.arc(v,u+18*s,36*s,Math.PI*1.15,Math.PI*1.85),n.stroke()}),n.beginPath(),n.ellipse(d,m+14*s,22*s,26*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d,m+16*s,12*s,16*s,0,0,Math.PI*2),n.fill(),n.restore(),T(.75);break;default:p(h,u,()=>g(0,0,36*s)),p(f,u,()=>g(0,0,36*s)),M(52,42,20),T()}if(n.restore(),i.sweat>.05&&i.expr!=="off"){n.save(),n.shadowBlur=0;let v=Math.min(4,1+Math.floor(i.sweat*4));for(let L=0;L<v;L++){let N=L%2?1:-1,W=.32+.11*L,C=((i.t||0)*W+L*.37)%1,B=(256+N*(196+(L>>1)*26))*s,G=(28+C*250)*s,Y=(9+3*i.sweat)*s,Q=Math.min(1,1.6-C*1.6)*Math.min(1,i.sweat*3);n.globalAlpha=Q,n.strokeStyle="rgba(186,230,253,0.35)",n.lineWidth=4*s,n.beginPath(),n.moveTo(B,G-Y*4),n.lineTo(B,G-Y),n.stroke(),n.fillStyle="#7dd3fc",n.beginPath(),n.moveTo(B,G-Y*1.9),n.quadraticCurveTo(B+Y*1.1,G-Y*.2,B,G+Y),n.quadraticCurveTo(B-Y*1.1,G-Y*.2,B,G-Y*1.9),n.fill(),n.fillStyle="rgba(255,255,255,0.9)",n.beginPath(),n.arc(B-Y*.3,G-Y*.1,Y*.28,0,7),n.fill()}n.restore()}i.crt&&(n.save(),n.globalAlpha=Math.min(1,i.crt*2)*(1-Math.max(0,i.crt-.85)*6),n.fillStyle="#e2e8f0",n.fillRect(e*.1,t/2-2*s,e*.8*(i.crt>.8?Math.max(0,1-(i.crt-.8)*5):1),4*s),n.restore()),n.shadowBlur=0;let E=n.createLinearGradient(0,0,e*.55,t*.7);E.addColorStop(0,"rgba(255,255,255,0.07)"),E.addColorStop(.5,"rgba(255,255,255,0)"),n.fillStyle=E,n.fillRect(0,0,e,t),n.fillStyle="rgba(255,255,255,0.022)";for(let v=0;v<t;v+=6*s)n.fillRect(0,v,e,2*s);n.restore()}var Rt=se(_t),On=se(Rt),Fi=.26,bu=se(On,0,Fi,0),Ip=[-1,1].map(n=>{let e=se(bu,n*.14,-Fi,0);F(new Di(.1,.14,6,18),Le.leg,e,"leg").position.y=.2;let t=F(new it(.12,32,20),Le.leg,e,"leg");t.position.set(0,.065,.03),t.scale.set(1,.62,1.25);let i=F(new He(.112,.118,.026,32),ne("#334155",{roughness:.85,clearcoat:0}),e,"leg");return i.position.set(0,.016,.03),i.scale.z=1.25,e}),Lp=se(On);[-1,1].forEach(n=>{let e=F(new it(1,24,16),Le.shade,Lp,"leg");e.position.set(n*.2,.07,.08),e.scale.set(.16,.085,.19)});var gt=se(On),ri=F(new Ze(.8,.6,.62,5,ln),Le.shell,gt,"body");ri.position.y=ai;var Dp=F(new Ze(.805,.2,.625,4,.09),Le.shade,gt,"body");Dp.position.y=.26;Dp.scale.set(1,1,1);var Mu=F(new Ze(.26,.055,.06,2,.025),Le.dark,gt,"slot");Mu.position.set(0,.63,Gs(Tn,ln,0,.63-ai)-.018);var Zl=F(new it(.07,24,16),Le.led,gt,"body");Zl.position.set(0,.44,.305);Zl.scale.z=.45;var At=F(new Ze(.8,.6,.62,6,ln),Le.sleeve,gt,"body");At.position.y=ai;At.scale.set(1.045,1.035,1.06);At.visible=!1;var Al=new Ln(new x(0,1,0),-Ul);gn.localClippingEnabled=!0;var Yh=(()=>{let n=Math.abs(Ul-ai)-(Tn[1]-ln),e=Math.sqrt(ln*ln-n*n),t=(Tn[0]-ln+e)*1.05,i=(Tn[2]-ln+e)*1.066,s=e*1.05,r=new Mn;r.moveTo(-t+s,-i),r.lineTo(t-s,-i),r.absarc(t-s,-i+s,s,-Math.PI/2,0),r.lineTo(t,i-s),r.absarc(t-s,i-s,s,0,Math.PI/2),r.lineTo(-t+s,i),r.absarc(-t+s,i-s,s,Math.PI/2,Math.PI),r.lineTo(-t,-i+s),r.absarc(-t+s,-i+s,s,Math.PI,Math.PI*1.5);let o=r.getSpacedPoints(120).map(l=>new x(l.x,Ul+.006,l.y));o.pop();let a=F(new Sr(new ts(o,!0),160,.018,8,!0),rs("#ffffff",{roughness:.8,clearcoat:.04}),gt,"body");return a.visible=!1,a})();function Up(n){let e=se(On,n*.45,.6,0),t=F(new Di(.074,.12,8,20),Le.sleeve,e,"arm");t.position.y=-.095;let i=se(e,0,-.19,0),s=F(new Di(.068,.1,8,20),Le.fore,i,"arm");s.position.y=-.085;let r=se(i,0,-.13,0),o=se(i,0,-.205,0),a=se(o),l=se(a);l.scale.x=n;let c=F(new it(1,32,22),Le.shade,l,"arm");c.scale.set(.078,.084,.064);let h=F(new it(1,24,16),Le.shade,l,"arm");h.scale.set(.05,.03,.045),h.position.set(.02,.05,-.01);let f=se(l);f.rotation.order="YXZ",[0,1,2].forEach(()=>F(new Pt,Le.shade,f,"arm"));let u=se(l);F(new Di(.024,.036,6,14),Le.shade,u,"arm").position.y=-.026;let d=se(l),m=se(d);m.scale.x=n;let _={g:e,elbow:i,upper:t,fore:s,hand:o,handUp:a,side:l,palm:c,fingers:f,thumb:u,holdIn:d,holdFix:m,wrist:r,s:n,grip:"",upright:0};return oi(_,"open"),_}var Zh=new Map,ox=new Di(.02,.05,6,14);function ep(n,e,t=.022){let i=n.toFixed(3)+":"+e.toFixed(2)+":"+t;return Zh.has(i)||Zh.set(i,new Kt(n,t,12,24,e)),Zh.get(i)}function oi(n,e,t=.09,i={}){let s=[e,t,i.dz,i.dy,i.dt,i.w,i.h,i.rf].join(":");if(n.grip===s)return;n.grip=s;let r=n.fingers,o=n.thumb,a=n.holdIn;r.rotation.set(0,0,0),r.position.set(0,0,0),r.scale.set(1,1,1),o.rotation.set(0,0,0),o.position.set(0,0,0),a.position.set(0,0,0),a.rotation.set(0,0,0);let l=r.children,c=(h,f,u,d,m)=>l.forEach((_,p)=>{_.geometry=ep(h+(m?m[p]:0),f[p],d),_.position.set(0,0,u[p]),_.rotation.set(0,0,0)});if(e==="wrap"){let h=new x(.005,-.005,t+.045+(i.dz||0));c(t+.016,[Math.PI*.8,Math.PI*.86,Math.PI*.72],[-.036,.002,.04],.022,i.rf),r.rotation.set(Math.PI/2,Math.PI*.32,0),r.position.copy(h);let f=Math.PI*.74,u=t+.026+(i.dt||0);o.position.set(h.x+Math.cos(f)*u,h.y+.03,h.z+Math.sin(f)*u),o.rotation.set(.35,0,-.5),a.position.copy(h)}else if(e==="flat"){let h=i.w||.13,f=i.t||.018,u=new x(0,0,.064+f/2+(i.dz||0)),d=f/2+.017;c(d,[Math.PI*1.08,Math.PI*1.12,Math.PI*1.02],[-.036,.002,.04],.02),r.rotation.set(Math.PI/2,Math.PI/2,0),r.position.set(u.x+h/2-d+.022,u.y,u.z),o.position.set(u.x-h/2-.006,u.y+.035,u.z+.004),o.rotation.set(0,0,.18),a.position.copy(u)}else if(e==="cradle"){let h=i.h||.12;c(.05,[Math.PI*.42,Math.PI*.46,Math.PI*.4],[-.034,0,.034],.021),r.rotation.set(Math.PI/2,-Math.PI*.5,0),r.position.set(0,.03,.03),o.position.set(-.06,.05,.02),o.rotation.set(.2,0,.5),a.position.set(0,.084+h,.01)}else if(e==="peace")l.forEach((h,f)=>{f<2?(h.geometry=ox,h.position.set(f?.024:-.022,.118,.012),h.rotation.set(-.12,0,f?-.22:.24)):(h.geometry=ep(.026,Math.PI*1.25,.02),h.position.set(.035,.03,.052),h.rotation.set(0,Math.PI/2,0))}),o.position.set(-.03,.03,.06),o.rotation.set(1,0,-1.4);else if(e==="fist"){let h=new x(0,-.01,.05);c(.026,[Math.PI*1.3,Math.PI*1.35,Math.PI*1.2],[-.032,0,.032],.02),r.rotation.set(Math.PI/2,Math.PI*.42,0),r.position.copy(h),o.position.set(-.045,.035,.07),o.rotation.set(1,0,-1.3),a.position.copy(h)}else e==="pinch"?(c(.04,[Math.PI*.62,Math.PI*.55,Math.PI*.45],[-.026,0,.026],.02),r.rotation.set(0,Math.PI/2,Math.PI*.12),r.position.set(0,.04,.05),o.position.set(-.05,.05,.05),o.rotation.set(.2,0,-2.4),a.position.set(0,.09+(i.dy||0),.06)):(c(.045,[Math.PI*.45,Math.PI*.5,Math.PI*.42],[-.034,0,.034],.021),r.rotation.set(0,0,-Math.PI*.22),r.position.set(.012,-.03,0),o.position.set(-.055,0,.035),o.rotation.set(.4,0,-.75))}var cn=Up(-1),Bt=Up(1),Zn=se(On,0,.74,0),ut=se(Zn,0,.5,0),Jl=F(new Ze(1.28,1.08,1,7,Kn),Le.shell,ut,"head"),Np=F(new Ze(1.12,1.08,.98,7,ql),Le.shell,ut,"head"),Eu=F(Fs(1,.68,0,0,xi,Kn,.004),Yl,ut,"head"),Su=F(Fs(.76,.5,0,-.03,vu,ql,.004),Yl,ut,"head");Eu.castShadow=Su.castShadow=!1;var su=new Xn({color:0,emissive:new me("#34d399"),emissiveIntensity:1.4,roughness:.4}),Kl=[-1,1].map(n=>{let e=F(new it(.135,32,20),Le.shade,ut,"head");e.position.set(n*.655,-.02,0),e.scale.set(.55,1,1);let t=F(new Kt(.075,.012,10,36),su,e,"head");return t.rotation.y=Math.PI/2,t.position.x=n*.118,t.scale.set(1/.55*.55,1,1),t.castShadow=!1,e}),Gr=se(ut,0,.5,0),Oo=F(new He(.026,.032,.28,14),Le.shade,Gr,"antenna");Oo.position.y=.14;var zr=F(new it(.066,24,16),Le.led,Gr,"antenna");zr.position.y=.3;var Op=st(128,128,Gl([[0,"rgba(255,255,255,1)"],[.25,"rgba(255,255,255,0.45)"],[1,"rgba(255,255,255,0)"]])),hs=new Rs(new As({map:Op,color:3462041,transparent:!0,depthWrite:!1,blending:pi,opacity:.9}));hs.scale.setScalar(.5);hs.userData.noHit=!0;zr.add(hs);var Hs=new Rs(hs.material.clone());Hs.scale.setScalar(.42);Hs.userData.noHit=!0;Hs.position.z=.06;Zl.add(Hs);var Go=new Ds(3462041,.9,2.2,2);Go.position.set(0,-.05,.85);ut.add(Go);var zp=se(ut,0,.54,0),zo=se(ut,0,.02,.5),ax=se(ut),Bs=se(gt),tp=se(gt),np=se(gt),bi=se(ut,.27,.12,.42);{let n=[new x(0,0,0),new x(.05,.16,.03),new x(-.02,.34,.05),new x(.07,.52,.04),new x(.16,.66,.02)],e=new ts(n);F(new Sr(e,40,.022,8),ne("#16a34a",{roughness:.6}),bi,"plant");let t=(r,o,a,l)=>{let c=e.getPoint(r),h=F(new it(1,18,12),ne(l,{roughness:.5}),bi,"plant");h.position.copy(c),h.scale.set(.13*a,.045*a,.06*a),h.rotation.set(.2,0,o),h.translateX(.1*a*Math.sign(o))};t(.3,.6,1,"#22c55e"),t(.52,-.7,.9,"#4ade80"),t(.74,.5,.8,"#22c55e");let i=e.getPoint(1),s=se(bi,i.x,i.y,i.z);for(let r=0;r<6;r++){let o=r/6*Math.PI*2,a=F(new it(.055,16,12),ne("#f9a8d4",{roughness:.5,sheen:1,sheenColor:new me("#fff")}),s,"plant");a.position.set(Math.cos(o)*.065,Math.sin(o)*.065,0),a.scale.z=.5}F(new it(.04,16,12),ne("#fde047",{roughness:.6}),s,"plant").position.z=.02,s.rotation.x=-.4}bi.scale.setScalar(.001);bi.visible=!1;var Wo=se(_t);{let n=ne("#22c55e",{roughness:.7,clearcoat:0}),e=ne("#16a34a",{roughness:.7,clearcoat:0});for(let t=0;t<26;t++){let i=fe(0,Math.PI*2),s=fe(.38,1.05),r=se(Wo,Math.cos(i)*s-.15,0,Math.sin(i)*s*.8);for(let o=0;o<3;o++){let a=F(new Ui(.018,fe(.08,.17),5),o%2?n:e,r);a.position.set(fe(-.03,.03),.05,fe(-.03,.03)),a.rotation.z=fe(-.4,.4),a.rotation.x=fe(-.3,.3)}if(t%6===0){let o=F(new it(.022,10,8),ne("#f8fafc"),r);o.position.set(0,.14,0),F(new it(.01,8,6),ne("#fde047"),o).position.z=.016}}}Wo.scale.setScalar(.001);Wo.visible=!1;function vl(n,e,t=512,i=256,s){return st(t,i,(r,o,a)=>{r.fillStyle=n,r.fillRect(0,0,o,a),e&&e(r,o,a)},s?{repeat:s}:{})}var Fp=(n,e,t,i,s="\xA3")=>{n.fillStyle="#fbbf24",n.beginPath(),n.arc(e,t,i,0,7),n.fill(),n.strokeStyle="#b45309",n.lineWidth=i*.12,n.beginPath(),n.arc(e,t,i*.72,0,7),n.stroke(),n.fillStyle="#92400e",n.font=`800 ${i*1.1}px 'DM Sans', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText(s,e,t+i*.06)},lx=(n,e,t)=>{n.fillStyle="#1e3a8a";for(let i=t*.06;i<t;i+=t/5.2)n.fillRect(0,i,e,t/14)},cx=(n,e,t)=>{let i=Xo(7);for(let s=0;s<26;s++){let r=i()*e,o=i()*t,a=10+i()*14;n.fillStyle="#15803d",n.beginPath(),n.ellipse(r+a,o+a*.6,a*.9,a*.35,.6,0,7),n.fill(),n.fillStyle=s%3?"#fde68a":"#fff7ed";for(let l=0;l<5;l++){let c=l/5*Math.PI*2;n.beginPath(),n.arc(r+Math.cos(c)*a*.55,o+Math.sin(c)*a*.55,a*.45,0,7),n.fill()}n.fillStyle="#ea580c",n.beginPath(),n.arc(r,o,a*.28,0,7),n.fill()}};function Xo(n){return()=>{n|=0,n=n+1831565813|0;let e=Math.imul(n^n>>>15,1|n);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296}}var xl="\uFF71\uFF72\uFF73\uFF74\uFF75\uFF76\uFF77\uFF78\uFF79\uFF7A\uFF7B\uFF7C\uFF7D\uFF7E\uFF7F\uFF80\uFF81\uFF82\uFF83\uFF84\uFF85\uFF86\uFF87\uFF88\uFF89\uFF8A\uFF8B\uFF8C\uFF8D\uFF8E\uFF8F\uFF90\uFF91\uFF92\uFF93\uFF94\uFF95\uFF96\uFF97\uFF98\uFF99\uFF9A\uFF9B\uFF9C\uFF9D0123456789\xA3$";function kp(n,e,t,i={}){let s=st(n,e,d=>{d.fillStyle="#000",d.fillRect(0,0,n,e)},i.repeat?{repeat:i.repeat}:{}),r=s.image,o=r.getContext("2d"),a=Math.floor(n/t),l=Math.ceil(e/t),c=Xo(i.seed||17),h=Array.from({length:a},()=>({y:-c()*l,v:.5+c()*.9})),f=0,u=d=>{if(f+=d,f<1/18)return;let m=f;f=0,o.fillStyle=`rgba(0,0,0,${i.fade??.16})`,o.fillRect(0,0,n,e),o.font=`700 ${t*.92}px 'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Noto Sans JP', 'MS Gothic', monospace`,o.textAlign="center",o.textBaseline="middle",h.forEach((_,p)=>{let g=Math.floor(_.y);_.y+=_.v*m*18*(i.speed||1);let M=Math.floor(_.y);if(M<0||M===g)return;let y=p*t+t/2,b=M*t+t/2,I=xl[Math.floor(Math.random()*xl.length)];o.save(),o.translate(y,b-t),o.scale(-1,1),o.fillStyle=i.tail||"#16a34a",o.fillText(I,0,0),o.restore(),o.save(),o.translate(y,b),o.scale(-1,1),o.fillStyle=i.head||"#dcfce7",o.fillText(xl[Math.floor(Math.random()*xl.length)],0,0),o.restore(),M>l+4&&Math.random()<.08&&(_.y=-Math.random()*6,_.v=.5+Math.random()*.9)}),s.needsUpdate=!0};for(let d=0;d<90;d++)u(1/17);return{tex:s,step:u}}var Bp=kp(256,256,16,{seed:1,fade:.14}),Bi={tee:{base:"#10b981",sleeve:"#10b981",hem:"#047857",front:(n,e,t)=>Fp(n,e*.5,t*.46,t*.2)},stripes:{base:"#f8fafc",sleeve:"#f8fafc",hem:"#1e3a8a",all:lx},hawaiian:{base:"#f97316",sleeve:"#f97316",hem:"#c2410c",all:cx,front:(n,e,t)=>{n.fillStyle="rgba(0,0,0,0.12)",n.fillRect(e*.495,0,e*.012,t),n.fillStyle="#fff7ed",[.25,.5,.75].forEach(i=>{n.beginPath(),n.arc(e*.52,t*i,7,0,7),n.fill()})}},hoodie:{base:"#64748b",sleeve:"#64748b",long:!0,hem:"#475569",front:(n,e,t)=>{n.fillStyle="#4b5a70",n.beginPath(),n.moveTo(e*.3,t*.95),n.lineTo(e*.34,t*.55),n.lineTo(e*.66,t*.55),n.lineTo(e*.7,t*.95),n.closePath(),n.fill(),n.strokeStyle="#f1f5f9",n.lineWidth=7,n.lineCap="round",n.beginPath(),n.moveTo(e*.45,0),n.lineTo(e*.44,t*.34),n.moveTo(e*.55,0),n.lineTo(e*.56,t*.3),n.stroke()}},varsity:{base:"#1e3a8a",sleeve:"#f1f5f9",long:!0,hem:"#f8fafc",front:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.42}px Fredoka, 'DM Sans', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("S",e*.32,t*.42),[.2,.42,.64].forEach(i=>{n.beginPath(),n.arc(e*.56,t*i,8,0,7),n.fill()}),n.fillRect(0,t*.86,e,t*.04),n.fillRect(0,t*.93,e,t*.04)},all:(n,e,t)=>{n.fillStyle="#f8fafc",n.fillRect(0,t*.86,e,t*.04),n.fillRect(0,t*.93,e,t*.04)}},puffer:{base:"#0ea5e9",sleeve:"#0ea5e9",long:!0,hem:"#0369a1",puffy:!0,extra:"puffer_collar",all:(n,e,t)=>{for(let i=0;i<t;i+=t/6){let s=n.createLinearGradient(0,i,0,i+t/6);s.addColorStop(0,"rgba(255,255,255,0.18)"),s.addColorStop(.55,"rgba(255,255,255,0)"),s.addColorStop(1,"rgba(0,0,0,0.22)"),n.fillStyle=s,n.fillRect(0,i,e,t/6)}},front:(n,e,t)=>{n.fillStyle="#e2e8f0",n.fillRect(e*.495,0,e*.012,t)}},denim:{base:"#3b6ea5",sleeve:"#3b6ea5",long:!0,hem:"#284f78",all:(n,e,t)=>{n.strokeStyle="rgba(255,255,255,0.08)",n.lineWidth=2;for(let i=-t;i<e;i+=6)n.beginPath(),n.moveTo(i,0),n.lineTo(i+t,t),n.stroke()},front:(n,e,t)=>{n.strokeStyle="#f59e0b",n.setLineDash([6,5]),n.lineWidth=3,[[.28,.25],[.6,.25]].forEach(([i,s])=>{n.strokeRect(e*i,t*s,e*.12,t*.2)}),n.beginPath(),n.moveTo(e*.5,0),n.lineTo(e*.5,t),n.stroke(),n.setLineDash([]),n.fillStyle="#d1d5db",[.2,.45,.7].forEach(i=>{n.beginPath(),n.arc(e*.52,t*i,6,0,7),n.fill()})}},football:{base:"#16a34a",sleeve:"#f8fafc",hem:"#f8fafc",all:(n,e,t)=>{n.fillStyle="#15803d";for(let i=0;i<e;i+=40)n.fillRect(i,0,20,t)},front:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.55}px -apple-system, Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("10",e*.5,t*.5)},back:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.25}px -apple-system, Arial`,n.textAlign="center",n.fillText("STASH",e/2,t*.3),n.font=`800 ${t*.5}px -apple-system, Arial`,n.fillText("10",e/2,t*.75)}},tiedye:{base:"#f472b6",sleeve:"#f472b6",hem:"#be185d",all:(n,e,t)=>{let i=["#f472b6","#fde047","#60a5fa","#a78bfa","#34d399"];for(let s=Math.max(e,t);s>0;s-=18){n.fillStyle=i[Math.floor(s/18)%i.length],n.beginPath();for(let r=0;r<Math.PI*2;r+=.1){let o=s+Math.sin(r*6+s*.05)*10;n.lineTo(e/2+Math.cos(r)*o,t*.45+Math.sin(r)*o*.8)}n.fill()}}},founderjacket:{base:"#15120f",sleeve:"#15120f",long:!0,hem:"#0b0907",extra:"founder_collar",leather:!0,open:.125,all:(n,e,t)=>{let i=Xo(11);for(let s=0;s<2600;s++)n.fillStyle=i()<.5?"rgba(255,255,255,0.035)":"rgba(0,0,0,0.25)",n.fillRect(i()*e,i()*t,1.5,1.5);n.strokeStyle="rgba(255,255,255,0.05)",n.lineWidth=2;for(let s=0;s<9;s++){let r=i()*t,o=i()*e;n.beginPath(),n.moveTo(o,r),n.quadraticCurveTo(o+30,r-6,o+60+i()*40,r+2),n.stroke()}},front:(n,e,t)=>{[-1,1].forEach(i=>{let s=e*(.5+i*.125);n.fillStyle="#0b0907",n.beginPath(),n.moveTo(s,0),n.lineTo(s+i*e*.16,0),n.lineTo(s+i*e*.03,t*.42),n.lineTo(s,t*.46),n.closePath(),n.fill(),n.strokeStyle="rgba(255,255,255,0.12)",n.lineWidth=2,n.beginPath(),n.moveTo(s+i*e*.16,0),n.lineTo(s+i*e*.03,t*.42),n.stroke(),n.strokeStyle="#6b7280",n.lineWidth=3,n.setLineDash([5,4]),n.beginPath(),n.moveTo(s+i*6,t*.46),n.lineTo(s+i*6,t),n.stroke(),n.setLineDash([])}),ki(n,e*.27,t*.62,t*.3,{fg:"#ffffff",dot:"#22c55e"})},back:(n,e,t)=>{ki(n,e/2,t*.42,t*.5,{fg:"#ffffff",dot:"#22c55e"})}},suit:{base:"#111827",sleeve:"#111827",long:!0,hem:"#030712",front:(n,e,t)=>{n.fillStyle="#f8fafc",n.beginPath(),n.moveTo(e*.38,0),n.lineTo(e*.62,0),n.lineTo(e*.5,t*.72),n.closePath(),n.fill(),n.fillStyle="#dc2626",n.beginPath(),n.moveTo(e*.47,t*.04),n.lineTo(e*.53,t*.04),n.lineTo(e*.545,t*.5),n.lineTo(e*.5,t*.62),n.lineTo(e*.455,t*.5),n.closePath(),n.fill(),n.strokeStyle="#374151",n.lineWidth=5,n.beginPath(),n.moveTo(e*.36,0),n.lineTo(e*.48,t*.75),n.moveTo(e*.64,0),n.lineTo(e*.52,t*.75),n.stroke(),n.fillStyle="#4b5563",[.8,.92].forEach(i=>{n.beginPath(),n.arc(e*.5,t*i,7,0,7),n.fill()})}}};var Jh=new Map;function ip(n,e,t){n.save(),n.translate(0,e*.1),n.scale(1,.68),t(),n.restore()}function sp(n,e,t){if(e&&t){n.roughness!==.34&&(n.roughness=.34,n.clearcoat=.55,n.sheen=.08,n.needsUpdate=!0);return}let i=e?.78:.42,s=e?.04:.6,r=e?.22:0;n.roughness===i&&n.sheen===r||(n.roughness=i,n.clearcoat=s,n.sheen=r,n.sheenColor=new me("#ffffff"),n.sheenRoughness=.6,n.needsUpdate=!0)}function Hp(n,e,t=1){let i=n+"@"+t;if(Jh.has(i))return Jh.get(i);let s=(f,u,d)=>{f.save(),f.translate(u/2,0),f.scale(1/t,1),f.translate(-u/2,0),d(),f.restore()},r={roughness:.78,clearcoat:.04,sheen:.22,sheenColor:new me("#ffffff"),sheenRoughness:.6,clippingPlanes:[Al],clipShadows:!0},o=e.all?vl(e.base,e.all,256,256):null,a=new We({color:"#ffffff",map:o||vl(e.base,null,8,8),...r}),l=new We({color:"#ffffff",map:vl(e.base,(f,u,d)=>{e.all&&e.all(f,u,d),e.front&&ip(f,d,()=>s(f,u,()=>e.front(f,u,d)))}),...r}),c=e.back?new We({color:"#ffffff",map:vl(e.base,(f,u,d)=>ip(f,d,()=>s(f,u,()=>e.back(f,u,d)))),...r}):a,h=[a,a,a,a,l,c];return e.leather&&h.forEach(f=>{f.roughness=.34,f.clearcoat=.55,f.clearcoatRoughness=.35,f.sheen=.08}),e.open&&(l.alphaMap=st(256,8,(f,u,d)=>{f.fillStyle="#fff",f.fillRect(0,0,u,d),f.fillStyle="#000",f.fillRect(u*(.5-e.open),0,u*e.open*2,d)}),l.alphaTest=.5,l.side=dt),Jh.set(i,h),h}var Lt=new Map,Vp=[];function Ni(n,e){Vp.push({obj:n,fn:e})}function Rl(n,e,t,i,s=20){return F(new Ui(n,e,s),t,i,"item")}function rp(n,e,t,i=1){let s=se(n);return[-1,1].forEach(r=>{let o=Rl(.13*i,.23*i,ne(e,{roughness:.5}),s);o.position.x=r*.11*i,o.rotation.z=r*Math.PI/2,o.scale.z=.55}),F(new it(.058*i,16,12),ne(t),s,"item"),s}function tn(n,e,t,i,s=!1,r=64){let o=new ts(n,s);return F(new Sr(o,r,e,10,s),t,i,"item")}function Gp(n,e,t,i,s){let r=F(new it(1,40,20,0,Math.PI*2,0,Math.PI/2),i,s,"item");return r.scale.set(n,e,t),r}var op=st(256,32,(n,e,t)=>{n.fillStyle="#000",n.fillRect(0,0,e,t),n.strokeStyle="#fff",n.lineWidth=6;for(let i=0;i<8;i++)n.beginPath(),n.ellipse(i*32+16,t/2,13,9,0,0,7),n.stroke()},{linear:!0,repeat:[18,1]}),on={full:{key:"f",half:xi,r:Kn,screenTop:.34,pods:!1},pods:{key:"p",half:xi,r:Kn,screenTop:.34,pods:!0},baby:{key:"b",half:vu,r:ql,screenTop:.22,pods:!1}},Wp=new x(0,1,0),ap=new x,hx=new x,Fo=n=>e=>us(e,n.half,n.r),Yn=n=>us(hx.set(n.x,n.y-ai,n.z),Tn,ln);function ux(n,e,t,i,s=2){let r=0,o=s;for(let a=0;a<28;a++){let l=(r+o)/2;ap.copy(t).multiplyScalar(l).add(e),n(ap)<i?r=l:o=l}return t.clone().multiplyScalar((r+o)/2).add(e)}function ls(n,e,t,i=0){let s=new x(0,n.half[1]-n.r,0);return ux(Fo(n),s,new x(Math.cos(t)*Math.sin(e),Math.sin(t),Math.cos(t)*Math.cos(e)),i)}function ru(n,e,t,i=0){let s=-1.45,r=Math.PI/2;for(let o=0;o<24;o++){let a=(s+r)/2;ls(n,e,a,i).y<t?s=a:r=a}return(s+r)/2}var Ur=(n,e,t,i=0)=>ls(n,e,ru(n,e,t,i),i);function Fr(n,e,t=.002){let i=new x,s=(r,o,a)=>n(i.set(e.x+r,e.y+o,e.z+a));return new x(s(t,0,0)-s(-t,0,0),s(0,t,0)-s(0,-t,0),s(0,0,t)-s(0,0,-t)).normalize()}function cs(n,e,t){for(let i=0;i<6;i++){let s=n(e)-t;if(Math.abs(s)<1e-4)break;e.addScaledVector(Fr(n,e),-s)}return e}var lp=(n,e)=>(n.quaternion.setFromUnitVectors(Wp,e.clone().normalize()),n),ko=n=>Array.from({length:n},(e,t)=>-Math.PI+2*Math.PI*t/n);function zi(n,e=!0){let t=n[0].length,i=e?t+1:t,s=n.length,r=new Float32Array(i*s*3),o=new Float32Array(i*s*2),a=[];for(let c=0;c<s;c++)for(let h=0;h<i;h++){let f=n[c][h%t],u=c*i+h;r[u*3]=f.x,r[u*3+1]=f.y,r[u*3+2]=f.z,o[u*2]=h/(i-1),o[u*2+1]=c/(s-1)}for(let c=0;c<s-1;c++)for(let h=0;h<i-1;h++){let f=c*i+h,u=f+1,d=f+i,m=d+1;a.push(f,u,d,u,m,d)}let l=new Pt;if(l.setAttribute("position",new pn(r,3)),l.setAttribute("uv",new pn(o,2)),l.setIndex(a),l.computeVertexNormals(),e){let c=l.attributes.normal;for(let h=0;h<s;h++){let f=h*i,u=f+t,d=c.getX(f)+c.getX(u),m=c.getY(f)+c.getY(u),_=c.getZ(f)+c.getZ(u),p=Math.hypot(d,m,_)||1;c.setXYZ(f,d/p,m/p,_/p),c.setXYZ(u,d/p,m/p,_/p)}}return l}function os(n,{yb:e,yt:t=null,off:i=.03,n:s=72,m:r=26}){let o=ko(s),a=typeof i=="function"?i:()=>i,l=o.map(f=>ru(n,f,e(f),a(0,f))),c=o.map(f=>t?ru(n,f,t(f),a(1,f)):Math.PI/2),h=[];for(let f=0;f<=r;f++){let u=f/r;h.push(o.map((d,m)=>ls(n,d,nn(l[m],c[m],u),a(u,d))))}return{geo:zi(h),rings:h,A:o}}function ou(n,e,{w:t,dy:i=()=>0,thick:s=.022,steps:r=7,closeU:o=!0}){let a=n.map((h,f)=>{let u=n[(f-1+n.length)%n.length],d=n[(f+1)%n.length],_=!o&&(f===0||f===n.length-1)?f===0?n[1].clone().sub(h):h.clone().sub(n[f-1]):d.clone().sub(u);return new x(-_.z,0,_.x).normalize()}),l=(h,f)=>n.map((u,d)=>u.clone().addScaledVector(a[d],t(e[d])*h).add(new x(0,i(h,e[d])+f,0))),c=[];for(let h=0;h<=r;h++)c.push(l(h/r,-s/2));for(let h=r;h>=0;h--)c.push(l(h/r,s/2));return c.push(c[0]),zi(c,o)}function ks(n,e,{w:t=.06,t:i=.016,off:s=.022,closed:r=!1,seg:o=90}={}){let l=new ts(e.map(f=>cs(n,f.clone(),s+i/2)),r).getSpacedPoints(o);r&&l.pop();let c=l.length,h=l.map((f,u)=>{let d=cs(n,f.clone(),s+i/2),m=Fr(n,d),_=r||u>0&&u<c-1?l[(u+1)%c].clone().sub(l[(u-1+c)%c]):u===0?l[1].clone().sub(l[0]):l[u].clone().sub(l[u-1]),p=new x().crossVectors(_.normalize(),m).normalize(),g=(M,y)=>d.clone().addScaledVector(p,M*t/2).addScaledVector(m,y*i/2);return[g(1,1),g(1,-1),g(-1,-1),g(-1,1)]});return r&&h.push(h[0]),zi(h,!0)}function Lo(n,e,t,i,s=.01){let r=n.attributes.position;for(let o=0;o<r.count;o++){let a=r.getX(o),l=r.getY(o),c=r.getZ(o),h=Vt(e<0?(c-(t-i))/i:(t+i-c)/i,0,1);r.setZ(o,c+(e*(Gs(Tn,ln,a,l-ai)+s)-t)*Math.pow(h,1.5))}return n.computeVertexNormals(),n}function Kh(n,e,t,i,s=.062){[-1,1].forEach(o=>{let a=[[.2,i,-.33],[.22,.79,-.12],[.22,.79,.12],[.2,.68,.33],[.2,.5,.34],[.27,.3,.29],[.39,.22,.06],[.35,.23,-.2],[.22,t,-.32]].map(([c,h,f])=>new x(o*c,h,f));F(ks(Yn,a,{w:s,t:.016,off:.012}),e,n,"item").userData.underHead=!0,F(new Ze(.075,.034,.016,2,.006),Le.silver,n,"item").position.copy(cs(Yn,new x(o*.2,.44,.34),.032))}),F(ks(Yn,[new x(-.2,.57,.33),new x(0,.57,.34),new x(.2,.57,.33)],{w:.03,t:.012,off:.03,seg:30}),e,n,"item"),F(new Ze(.06,.04,.02,2,.008),ne("#0f172a",{roughness:.4}),n,"item").position.copy(cs(Yn,new x(0,.57,.34),.046))}function ki(n,e,t,i,s={}){let r=(o,a)=>[e+o*i,t+a*i];n.save(),s.bg&&(an(n,e-i/2,t-i/2,i,i,i*.22),n.fillStyle=s.bg,n.fill()),n.fillStyle=s.fg||"#ffffff",n.strokeStyle=s.fg||"#ffffff",n.lineCap="butt",n.lineJoin="round",n.lineWidth=i*.08,n.font=`800 ${i*.66}px 'DM Sans', 'Arial Black', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("$",...r(0,-.08)),n.beginPath(),n.moveTo(...r(-.37,-.04)),n.lineTo(...r(-.17,.16)),n.moveTo(...r(.37,-.04)),n.lineTo(...r(.17,.16)),n.stroke(),n.beginPath(),n.moveTo(...r(-.37,.15)),n.lineTo(...r(0,.35)),n.lineTo(...r(.37,.15)),n.stroke(),n.fillStyle=s.dot||"#22c55e",n.beginPath(),n.arc(...r(.3,-.3),i*.08,0,7),n.fill(),n.restore()}var Xp=(n={})=>st(256,256,(e,t,i)=>{n.fill&&(e.fillStyle=n.fill,e.fillRect(0,0,t,i)),ki(e,t/2,i/2,t*(n.size||.86),n)});function as(n,e,t={}){let i=new tt(t.round?new yi(e/2,40):new mn(e,e),new We({map:Xp(t),transparent:!t.fill&&!t.bg,roughness:t.roughness??.5,clearcoat:t.clearcoat??.3,alphaTest:.05}));return i.userData.part="item",n.add(i),i}function fx(n,e,t=.78,i=1.06){let s=se(null),r=new mn(1,1,12,16),o=r.attributes.position.array.slice(),a=new We({color:n,roughness:.6,sheen:1,sheenColor:new me("#ffffff"),sheenRoughness:.5,side:Yt}),l=new We({color:e,roughness:.55,sheen:1,sheenColor:new me("#ffffff"),sheenRoughness:.5,side:di}),c=F(r,a,s,"item"),h=F(r,l,s,"item");c.userData.underHead=h.userData.underHead=!0,c.castShadow=!0,h.castShadow=!1;let f=r.attributes.position,u=m=>{for(let _=0;_<f.count;_++){let p=o[_*3]+.5,g=o[_*3+1]+.5,M=nn(i,.6,g),y=(p-.5)*M,b=nn(-t,0,g),I=1-g,A=2*p-1,T=-.03-.16*I-.1*(1-A*A)*(.4+I)+Math.sin(m*2.3+g*5+p*3.2)*.03*I+(d.lift||0)*-.25*I*I;f.setXYZ(_,y,b+(d.lift||0)*.12*I*I,T)}f.needsUpdate=!0,r.computeVertexNormals()},d={g:s,shape:u,lift:0};return u(0),s.position.set(0,.79,-.3),Ni(s,m=>{s.visible&&s.parent&&s.parent.visible&&u(m)}),s}var Mi={matcha:{type:"wrap",r:.095,dz:.005,dt:-.01,rf:[0,-.009,-.018],kind:"drink"},boba:{type:"wrap",r:.088,dz:.005,dt:-.01,rf:[0,0,-.009],kind:"drink"},coffee:{type:"wrap",r:.08,dz:.005,dt:-.01,rf:[0,0,-.012],kind:"drink"},icecream:{type:"wrap",r:.052,dz:.005,rf:[0,-.015,-.024],kind:"icecream"},coin:{type:"pinch",dy:.024,kind:"coin"},receipt:{type:"pinch",dy:-.03,kind:"receipt"},balloon:{type:"fist",kind:"balloon"},phone:{type:"flat",w:.13,t:.018,kind:"phone"},piggy:{type:"cradle",h:.122,kind:"piggy"}};function cp(n,e){let t=se(null,0,-n.half[1],0),i=n.screenTop,s=st(1024,256,(p,g,M)=>{p.fillStyle=e.crown,p.fillRect(0,0,g,M),p.fillStyle="rgba(255,255,255,0.05)";for(let y=0;y<M;y+=4)p.fillRect(0,y,g,1);p.strokeStyle=e.seam,p.lineWidth=5;for(let y=0;y<=6;y++)p.beginPath(),p.moveTo(y*g/6,M),p.lineTo(y*g/6,0),p.stroke();p.fillStyle=e.seam;for(let y=0;y<6;y++)p.beginPath(),p.arc((y+.5)*g/6,M*.2,4,0,7),p.fill();(e.backward?[0,g]:[g*.5]).forEach(y=>{p.save(),p.translate(y,M*.6),p.scale(.62,1),ki(p,0,0,M*.48,e.logo),p.restore()}),e.extra&&e.extra(p,g,M)}),r=p=>i+.04-.11*(1-Math.cos(p))/2,o=os(n,{yb:r,off:p=>.026+.018*Math.sin(p*Math.PI)}),a=new We({map:s,roughness:.78,clearcoat:.05,sheen:.4,side:dt});F(o.geo,a,t,"item");let l=ne(e.brim,{roughness:.7,side:dt});F(new it(.036,16,12),l,t,"item").position.copy(ls(n,0,Math.PI/2,.035)),tn(o.rings[0],.012,l,t,!0,144);let c=e.backward?Math.PI:0,h=p=>p-c,f=Array.from({length:41},(p,g)=>c+nn(-1.3,1.3,g/40)),u=f.map(p=>Ur(n,p,r(p)+.01,.04)),d=p=>(e.backward?.3:.36)*Math.pow(Math.max(0,Math.cos(h(p)/1.3*Math.PI/2)),.55)+.004,m=(p,g)=>(e.backward?-.02*p:-.06*p-.03*p*p)-.05*(h(g)/1.3)*(h(g)/1.3)*p,_=F(ou(u,f,{closeU:!1,w:d,dy:m,thick:.024}),l,t,"item");if(_.castShadow=!0,e.edge){let p=f.map((g,M)=>{let y=u[M],b=new x(y.x,0,y.z).normalize();return y.clone().addScaledVector(b,d(g)-.004).add(new x(0,m(1,g)-.006,0))});tn(p,.009,new Xn({color:"#052e16",emissive:new me(e.edge),emissiveIntensity:1.6}),t,!1,80)}return t}var Ir={bow:(n=on.full)=>{let e=se(null,0,-n.half[1],0),t=Ur(n,.95,n.half[1]-.075,.02),i=Fr(Fo(n),t),s=rp(e,"#f472b6","#db2777");return s.position.copy(t).addScaledVector(i,.042),s.quaternion.setFromUnitVectors(new x(0,0,1),i),s.rotateZ(-.4),e},beanie:(n=on.full)=>{let e=se(null,0,-n.half[1],0),t=n.screenTop,i=(u,d,m)=>st(1024,32,(_,p,g)=>{_.fillStyle=u,_.fillRect(0,0,p,g);let M=p/m;for(let y=0;y<m;y++){let b=_.createLinearGradient(y*M,0,(y+1)*M,0);b.addColorStop(0,d),b.addColorStop(.5,u),b.addColorStop(1,d),_.fillStyle=b,_.fillRect(y*M,0,M,g)}}),s=u=>t+.035-.14*(1-Math.cos(u))/2,r=os(n,{yb:s,off:u=>.028+.05*u*u});F(r.geo,new We({map:i("#f97316","#dc5f0c",70),roughness:.95,sheen:1,sheenColor:new me("#fed7aa"),sheenRoughness:.7,side:dt}),e,"item");let o=os(n,{yb:u=>s(u)-.015,yt:u=>s(u)+.12,off:.062,m:6}),a=new We({map:i("#c2410c","#9a3412",90),roughness:.95,sheen:1,sheenColor:new me("#fdba74"),sheenRoughness:.7,side:dt});F(o.geo,a,e,"item"),[o.rings[0],o.rings[o.rings.length-1]].forEach(u=>tn(u,.026,a,e,!0,144));let l=new it(.11,32,24),c=l.attributes.position,h=Xo(3);for(let u=0;u<c.count;u++){let d=1+(h()-.5)*.16;c.setXYZ(u,c.getX(u)*d,c.getY(u)*d,c.getZ(u)*d)}l.computeVertexNormals();let f=ls(n,0,Math.PI/2,.078);return F(l,ne("#fdba74",{roughness:1,clearcoat:0,sheen:1,sheenColor:new me("#fff7ed")}),e,"item").position.copy(f).add(new x(0,.085,0)),e},cap:(n=on.full)=>cp(n,{crown:"#2563eb",seam:"#1e40af",brim:"#1e3a8a",logo:{fg:"#ffffff",dot:"#4ade80"}}),foundercap:(n=on.full)=>cp(n,{crown:"#0d0f12",seam:"#1f2937",brim:"#08090b",logo:{fg:"#ffffff",dot:"#22c55e"},backward:!0,edge:"#22c55e",extra:(e,t,i)=>{e.fillStyle="#050608",e.beginPath(),e.ellipse(t*.5,i,t*.055,i*.3,0,Math.PI,0),e.fill(),e.fillStyle="#374151",an(e,t*.43,i*.84,t*.14,i*.07,6),e.fill(),e.fillStyle="#9ca3af",[.455,.48,.505,.53].forEach(s=>{e.beginPath(),e.arc(t*s,i*.875,3.5,0,7),e.fill()}),e.save(),e.translate(t*.5,i*.52),e.scale(.62,1),ki(e,0,0,i*.42,{fg:"#ffffff",dot:"#22c55e"}),e.restore()}}),bucket:(n=on.full)=>{let e=se(null,0,-n.half[1],0),t=n.screenTop,i=st(512,128,(c,h,f)=>{c.fillStyle="#84cc16",c.fillRect(0,0,h,f),c.fillStyle="rgba(0,0,0,0.07)";for(let u=0;u<h;u+=3)c.fillRect(u,0,1,f);for(let u=0;u<f;u+=3)c.fillRect(0,u,h,1)}),s=new We({map:i,roughness:.85,sheen:.5,side:dt}),r=c=>t+.03-.05*(1-Math.cos(c))/2,o=os(n,{yb:r,off:c=>.034+.03*c});F(o.geo,s,e,"item");let a=os(n,{yb:c=>r(c)+.005,yt:c=>r(c)+.065,off:.05,m:3});F(a.geo,ne("#4d7c0f",{roughness:.7,side:dt}),e,"item");let l=F(ou(o.rings[0],o.A,{w:()=>.21,dy:c=>-.075*c-.025*c*c,thick:.026}),s,e,"item");return l.castShadow=!0,e},headphones:(n=on.full)=>{let e=se(null,0,-n.half[1],0),t=Fo(n),i=-.02,s=n.pods?.745:n.half[0]+.004,r=s+.095,o=ne("#1f2937",{roughness:.38,clearcoat:.6}),a=ne("#f43f5e",{roughness:.7,sheen:.6}),l=[];for(let f=0;f<=20;f++){let u=nn(.22,Math.PI-.22,f/20);l.push(ls(n,u<Math.PI/2?Math.PI/2:-Math.PI/2,u<Math.PI/2?u:Math.PI-u,.05))}F(ks(t,l,{w:.1,t:.04,off:.03,seg:80}),o,e,"item");let c=F(new Di(.032,.34,6,16),a,e,"item");c.rotation.z=Math.PI/2,c.position.copy(ls(n,0,Math.PI/2,.034)),c.scale.set(1,1,1.3);let h=new We({map:Xp({fill:"#1f2937",size:.62}),roughness:.4,clearcoat:.6});return[-1,1].forEach(f=>{let u=l[f>0?0:l.length-1],d=F(new He(.17,.17,.13,40),[o,h,h],e,"item");d.rotation.z=Math.PI/2,d.rotation.x=f>0?0:Math.PI,d.position.set(f*r,i,0);let m=F(new He(.135,.135,.032,32),a,e,"item");m.rotation.z=Math.PI/2,m.position.set(f*(s+.016),i,0),tn([u,new x(f*nn(u.x*f,r,.6),nn(u.y,i+.17,.55),0),new x(f*r,i+.165,0)],.022,Le.silver,e,!1,16)}),e},crown:(n=on.full)=>{let e=se(null,0,-n.half[1],0),t=Le.gold,i=ko(72),s=n.half[1]-.075,r=.16,o=i.map(l=>Ur(n,l,s,.022)),a=(l,c)=>o.map(h=>new x(h.x*l,h.y+c,h.z*l));F(zi([a(1,0),a(1.03,r*.5),a(1.05,r)]),t,e,"item"),F(zi([a(.985,0),a(1.015,r*.5),a(1.035,r)]),ne("#a16207",{roughness:.5,metalness:.6,side:Yt}),e,"item"),tn(a(1.005,.004),.017,t,e,!0,144),tn(a(1.045,r),.015,t,e,!0,144);for(let l=0;l<8;l++){let c=Math.round((l+.5)*72/8)%72,h=a(1.045,r)[c],f=new x(h.x,0,h.z).normalize(),u=se(e);u.position.copy(h),lp(u,Wp.clone().addScaledVector(f,.22));let d=Rl(.05,.16,t,u,4);d.position.y=.075,d.rotation.y=Math.PI/4,F(new it(.026,12,10),t,u,"item").position.y=.165}return[["#ef4444",0],["#3b82f6",.62],["#10b981",-.62]].forEach(([l,c])=>{let h=Math.round((c+Math.PI)/(2*Math.PI)*72)%72,f=a(1.03,r*.48)[h],u=new x(f.x,0,f.z).normalize(),d=F(new Mo(.042),new We({color:l,roughness:.05,metalness:.1,clearcoat:1,emissive:l,emissiveIntensity:.25}),e,"item");d.position.copy(f).addScaledVector(u,.012),d.scale.set(1,1.2,.55),d.lookAt(d.position.clone().add(u))}),e},hoodie_hood:()=>{let n=se(null),e=ne("#64748b",{roughness:.85,clearcoat:0,sheen:.6}),t=[[-.34,.7,.16],[-.36,.76,-.06],[-.22,.79,-.26],[0,.8,-.32],[.22,.79,-.26],[.36,.76,-.06],[.34,.7,.16]].map(([s,r,o])=>cs(Yn,new x(s,r,o),.085));tn(t,.08,e,n,!1,48).userData.underHead=!0;let i=ne("#e2e8f0",{roughness:.8});return[-1,1].forEach(s=>{let r=cs(Yn,new x(s*.1,.7,.33),.04),o=cs(Yn,new x(s*.11,.55,.34),.04);tn([r,r.clone().lerp(o,.5),o],.009,i,n,!1,10),F(new it(.016,10,8),i,n,"item").position.copy(o)}),n},bowtie:()=>{let n=rp(null,"#f43f5e","#be123c",.72);return n.position.set(0,.6,.36),n},scarf:()=>{let n=se(null),e=ne("#10b981",{roughness:.9,clearcoat:0,sheen:1,sheenColor:new me("#a7f3d0")}),t=F(new Kt(.37,.078,16,48),e,n,"item");t.rotation.x=Math.PI/2,t.scale.set(1.06,.84,1),t.position.y=.735;let i=F(new Ze(.14,.34,.05,3,.02),ne("#047857",{roughness:.9,clearcoat:0}),n,"item");return i.position.set(.17,.57,.335),i.rotation.z=.14,n},chain:()=>{let n=se(null),e=[];for(let s=0;s<24;s++){let r=s/24*Math.PI*2,o=Math.max(0,Math.cos(r));e.push(new x(Math.sin(r)*.31,.765-.2*Math.pow(o,1.6),Math.cos(r)*.3+.035))}let t=Le.gold.clone();t.bumpMap=op,t.bumpScale=2,tn(e,.018,t,n,!0,120);let i=F(new He(.068,.068,.022,32),Le.gold,n,"item");return i.rotation.x=Math.PI/2,i.position.set(0,.5,.345),n},chain67:()=>{let n=se(null),e=[];for(let u=0;u<24;u++){let d=u/24*Math.PI*2,m=Math.max(0,Math.cos(d));e.push(new x(Math.sin(d)*.31,.765-.17*Math.pow(m,1.6),Math.cos(d)*.3+.04))}let t=Le.silver.clone();t.bumpMap=op,t.bumpScale=3,tn(e,.022,t,n,!0,120);let i=se(n,0,.6,.35),s=new Mn,r=.24,o=.16,a=.045;s.moveTo(-r/2+a,-o/2),s.lineTo(r/2-a,-o/2),s.quadraticCurveTo(r/2,-o/2,r/2,-o/2+a),s.lineTo(r/2,o/2-a),s.quadraticCurveTo(r/2,o/2,r/2-a,o/2),s.lineTo(-r/2+a,o/2),s.quadraticCurveTo(-r/2,o/2,-r/2,o/2-a),s.lineTo(-r/2,-o/2+a),s.quadraticCurveTo(-r/2,-o/2,-r/2+a,-o/2),F(new _i(s,{depth:.025,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:3}),Le.gold,i,"item").position.set(0,-.11,-.005);let c=st(256,172,(u,d,m)=>{let _=u.createLinearGradient(0,0,0,m);_.addColorStop(0,"#fff3c4"),_.addColorStop(.5,"#f5c542"),_.addColorStop(1,"#b7791f"),u.clearRect(0,0,d,m),u.font=`800 ${m*.82}px 'DM Sans', 'Arial Black', Arial, sans-serif`,u.textAlign="center",u.textBaseline="middle",u.lineWidth=10,u.strokeStyle="#7c4a03",u.strokeText("67",d/2,m*.56),u.fillStyle=_,u.fillText("67",d/2,m*.56),u.fillStyle="#ffffff";for(let p=0;p<22;p++){let g=p/22,M=g<.5?nn(10,d-10,g*2):nn(d-10,10,(g-.5)*2),y=g<.5?9:m-9;u.beginPath(),u.arc(M,y,5,0,7),u.fill()}}),h=new tt(new mn(.235,.158),new We({map:c,transparent:!0,metalness:.7,roughness:.25,emissive:"#ffffff",emissiveMap:c,emissiveIntensity:.35}));h.position.set(0,-.11,.032),h.userData.part="item",i.add(h);let f=F(new Kt(.025,.008,8,16),Le.silver,i,"item");return f.position.y=-.02,Ni(i,u=>{i.rotation.z=Math.sin(u*1.7)*.06}),i.userData.sparkle=!0,n},matcha:()=>{let n=se(null,0,0,0),e=st(64,256,(l,c,h)=>{let f=l.createLinearGradient(0,0,0,h);f.addColorStop(0,"#9bd067"),f.addColorStop(.42,"#7cb342"),f.addColorStop(.55,"#c8dfa6"),f.addColorStop(.62,"#f4f1e6"),f.addColorStop(1,"#f7f4ea"),l.fillStyle=f,l.fillRect(0,0,c,h),l.fillStyle="rgba(124,179,66,0.5)";for(let u=0;u<5;u++)l.beginPath(),l.ellipse(fe(0,c),fe(h*.5,h*.75),fe(6,16),fe(10,26),0,0,7),l.fill()});F(new He(.088,.07,.22,32),new We({map:e,roughness:.25,clearcoat:.5}),n,"item").position.y=0;let t=F(new He(.098,.078,.27,32,1,!0),Le.glass,n,"item");t.position.y=.02,t.castShadow=!1;let i=F(new it(.1,28,12,0,Math.PI*2,0,Math.PI/2),Le.glass,n,"item");i.scale.y=.42,i.position.y=.155,i.castShadow=!1;let s=F(new Kt(.099,.008,8,32),ne("#e2e8f0"),n,"item");s.rotation.x=Math.PI/2,s.position.y=.155;for(let l=0;l<3;l++){let c=F(new Ze(.055,.055,.055,2,.012),new We({color:"#e0f2fe",roughness:.05,transparent:!0,opacity:.55,clearcoat:1}),n,"item");c.position.set(fe(-.03,.03),.075+l*.02,fe(-.03,.03)),c.rotation.set(fe(0,3),fe(0,3),0)}let r=F(new He(.013,.013,.36,12),ne("#34d399",{roughness:.3}),n,"item");r.position.set(.03,.2,0),r.rotation.z=-.18;let o=F(new He(.094,.084,.07,32,1,!0),ne("#f4f1e6",{roughness:.9,clearcoat:0,side:dt}),n,"item");o.position.y=.03;let a=st(128,40,(l,c,h)=>{l.fillStyle="#f4f1e6",l.fillRect(0,0,c,h),l.fillStyle="#4d7c0f",l.beginPath(),l.ellipse(c*.5,h*.5,16,8,-.5,0,7),l.fill(),l.font="700 14px 'DM Sans', Arial",l.fillStyle="#365314",l.textAlign="left",l.fillText("matcha",c*.6,h*.62),l.textAlign="right",l.fillText("matcha",c*.4,h*.62)});return o.material=new We({map:a,roughness:.9,side:dt}),n},boba:()=>{let n=se(null,0,0,0);F(new He(.088,.07,.22,32),ne("#c08457",{roughness:.3}),n,"item");let e=F(new He(.098,.078,.27,32,1,!0),Le.glass,n,"item");e.position.y=.02,e.castShadow=!1;let t=F(new yi(.1,32),new We({color:"#fbcfe8",transparent:!0,opacity:.7,roughness:.1,clearcoat:1}),n,"item");t.rotation.x=-Math.PI/2,t.position.y=.155;let i=ne("#1f1308",{roughness:.15,clearcoat:1});for(let r=0;r<12;r++){let o=r*2.4;F(new it(.019,12,10),i,n,"item").position.set(Math.cos(o)*.045*(r%3?1:.4),-.085+Math.floor(r/6)*.03,Math.sin(o)*.045*(r%3?1:.4))}let s=F(new He(.02,.02,.38,14),ne("#f472b6",{roughness:.3}),n,"item");return s.position.set(.025,.19,0),s.rotation.z=-.16,n},coin:()=>{let n=se(null,0,0,0);n.userData.baseY=.11;let e=st(256,256,(s,r,o)=>{s.fillStyle="#f5c542",s.fillRect(0,0,r,o),Fp(s,r/2,o/2,r*.46)}),t=new We({map:e,metalness:.9,roughness:.25,clearcoat:.6}),i=F(new He(.13,.13,.034,48),[Le.gold,t,t],n,"item");return i.rotation.x=Math.PI/2,n.userData.sparkle=!0,n},balloon:()=>{let n=se(null),e=10,t=.82,i=t/e,s=Array.from({length:e+1},(_,p)=>new x(-.35*(p/e),i*p,.08*(p/e))),r=s.map(_=>_.clone()),o=s.map(()=>new x),a=!1,l=new Pt().setFromPoints(s),c=new Za(l,new Er({color:"#e2e8f0"}));n.add(c);let h=se(n),f=F(new it(.2,40,28),ne("#fb7185",{roughness:.1,clearcoat:1}),h,"item");f.scale.set(1,1.16,1),f.position.y=.23;let u=F(new it(.04,12,10),new Xt({color:"#ffffff",transparent:!0,opacity:.6}),h,"item");u.position.set(-.07,.33,.15),u.scale.set(1,1.6,.4),Rl(.035,.05,ne("#e11d48"),h).position.y=0;let d=new x,m=new x;return Ni(n,(_,p)=>{if(!Hi(n)){a=!1;return}if(n.updateWorldMatrix(!0,!1),n.getWorldPosition(d),!a){for(let T=0;T<=e;T++)o[T].copy(s[T]).applyMatrix4(n.matrixWorld),r[T].copy(o[T]);a=!0}let g=Math.min(p||.016,.033);for(let T=1;T<=e;T++){let z=m.copy(o[T]).sub(r[T]).multiplyScalar(.94);r[T].copy(o[T]);let E=T===e?3.2:.6;o[T].add(z),o[T].y+=E*g*g,o[T].x+=Math.sin(_*1.1+T)*12e-5}o[0].copy(d);for(let T=0;T<6;T++)for(let z=0;z<e;z++){let E=o[z],v=o[z+1];m.copy(v).sub(E);let L=m.length()||1e-6,N=(L-i*Rt.scale.y)/L;z===0?v.addScaledVector(m,-N):(E.addScaledVector(m,.5*N),v.addScaledVector(m,-.5*N))}let M=ut.worldToLocal(o[e].clone().add(new x(0,.23*Rt.scale.y,0))),y=us(M,xi,Kn)-.26;if(y<0){let T=M.clone().addScaledVector(Fr(Fo(on.full),M),-y);o[e].add(ut.localToWorld(T).sub(ut.localToWorld(M.clone())))}Hi(ri)&&[[.23,.27],[0,.07]].forEach(([T,z])=>{let E=ri.worldToLocal(o[e].clone().add(new x(0,T*Rt.scale.y,0))),v=us(E,Tn,ln)-(z+.04)/Math.max(.001,Math.min(gt.scale.x,gt.scale.y,gt.scale.z)*Rt.scale.x);if(v<0){let L=W=>us(W,Tn,ln),N=E.clone().addScaledVector(Fr(L,E),-v);o[e].add(ri.localToWorld(N).sub(ri.localToWorld(E.clone())))}}),Kl.forEach(T=>{if(!Hi(T))return;T.getWorldPosition(m);let z=o[e].clone().add(new x(0,.23*Rt.scale.y,0)),E=z.distanceTo(m),v=(.135+.26)*Rt.scale.y;E<v&&o[e].add(z.sub(m).multiplyScalar((v-E)/Math.max(E,1e-4)))});let b=new bt().copy(n.matrixWorld).invert(),I=l.attributes.position;for(let T=0;T<=e;T++)m.copy(o[T]).applyMatrix4(b),I.setXYZ(T,m.x,m.y,m.z);I.needsUpdate=!0,l.computeBoundingSphere(),m.copy(o[e]).applyMatrix4(b),h.position.copy(m);let A=o[e].clone().sub(o[e-1]).normalize();h.rotation.z=-Math.atan2(A.x,A.y)*.6,h.rotation.x=Math.atan2(A.z,A.y)*.6}),n},backpack:()=>{let n=se(null),e=ne("#f59e0b",{roughness:.62,sheen:.3}),t=ne("#b45309",{roughness:.6}),i=.6,s=.46,r=.24,o=.47,a=-.312,l=new Ze(i,s,r,6,.1);l.translate(0,o,a-r/2),Lo(l,-1,a,r,.008),F(l,e,n,"item");let c=new Ze(.42,.24,.09,4,.04);c.translate(0,o-.07,a-r+.015),F(c,t,n,"item");let h=as(n,.15,{bg:"#78350f",size:.8,roughness:.6});return h.rotation.y=Math.PI,h.position.set(0,o-.06,a-r-.032),tn([new x(-.22,o+.17,a-r+.01),new x(-.1,o+.215,a-r*.55),new x(.1,o+.215,a-r*.55),new x(.22,o+.17,a-r+.01)],.008,t,n,!1,24),F(new Ze(.03,.05,.012,2,.005),Le.silver,n,"item").position.set(.22,o+.15,a-r+0),F(new Kt(.06,.016,8,20,Math.PI),t,n,"item").position.set(0,o+s/2-.01,a-r*.45),Kh(n,ne("#92400e",{roughness:.7}),o-.16,o+.2),n},cape:()=>fx("#8b5cf6","#6d28d9"),wings:()=>{let n=se(null),e=new Mn;e.moveTo(0,0),e.bezierCurveTo(.15,.35,.55,.58,.8,.52),e.quadraticCurveTo(.74,.32,.65,.34),e.quadraticCurveTo(.58,.16,.47,.2),e.quadraticCurveTo(.37,.02,.26,.08),e.quadraticCurveTo(.13,-.08,0,0);let t=new _i(e,{depth:.022,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2});t.translate(0,0,-.011);let i=new We({color:"#e0f2fe",roughness:.25,sheen:1,sheenColor:new me("#bae6fd"),clearcoat:.6,iridescence:.7,transmission:.25,thickness:.05}),s=new Ze(.22,.16,.1,3,.045);s.translate(0,.52,-.36),Lo(s,-1,-.312,.1,.006),F(s,ne("#e0f2fe",{roughness:.35,clearcoat:.6}),n,"item");let r=[-1,1].map(o=>{let a=se(n,o*.07,.5,-.41),l=se(a);l.rotation.set(-.62,0,o*.18);let c=F(t,i,l,"item");return c.scale.x=o,a});return Ni(n,o=>{let a=.28+Math.sin(o*4.2)*.2;r[0].rotation.y=a,r[1].rotation.y=-a}),n},jetpack:()=>{let n=se(null),e=ne("#334155",{roughness:.4,clearcoat:.5}),t=-.312,i=.47,s=new Ze(.5,.4,.09,4,.04);s.translate(0,i,t-.045),Lo(s,-1,t,.09,.006),F(s,e,n,"item");let r=st(512,256,(a,l,c)=>{let h=a.createLinearGradient(0,0,l,0);h.addColorStop(0,"#94a3b8"),h.addColorStop(.5,"#e2e8f0"),h.addColorStop(1,"#94a3b8"),a.fillStyle="#cbd5e1",a.fillRect(0,0,l,c),a.fillStyle="#ef4444",a.fillRect(0,c*.06,l,c*.07),a.fillRect(0,c*.87,l,c*.07),ki(a,l*.5,c*.5,c*.46,{fg:"#0f172a",dot:"#16a34a"})}),o=new We({map:r,metalness:.75,roughness:.28,clearcoat:.6});return[-1,1].forEach(a=>{let l=a*.155,c=t-.09-.075;F(new He(.105,.105,.36,32),o,n,"item").position.set(l,i+.02,c),Gp(.105,.1,.105,ne("#ef4444",{roughness:.3,clearcoat:1}),n).position.set(l,i+.2,c),F(new He(.058,.085,.08,20),e,n,"item").position.set(l,i-.2,c);let h=new tt(new Ui(.07,.3,16),new Xt({color:"#fb923c",transparent:!0,opacity:.85,blending:pi,depthWrite:!1}));h.rotation.x=Math.PI,h.position.set(l,i-.38,c),n.add(h);let f=new tt(new Ui(.035,.18,12),new Xt({color:"#fde68a",transparent:!0,opacity:.95,blending:pi,depthWrite:!1}));f.rotation.x=Math.PI,f.position.set(l,i-.33,c),n.add(f),Ni(h,()=>{let u=.8+Math.random()*.45;h.scale.set(1,u,1),f.scale.set(1,.7+Math.random()*.5,1)})}),Kh(n,ne("#1f2937",{roughness:.6}),i-.14,i+.18),n.userData.hover=!0,n},bumbag:()=>{let n=se(null),e=[];for(let l=0;l<16;l++){let c=l/16*Math.PI*2;e.push(new x(Math.sin(c)*.42,.37,Math.cos(c)*.34))}F(ks(Yn,e,{w:.045,t:.014,off:.01,closed:!0,seg:120}),ne("#1f2937",{roughness:.6}),n,"item");let t=.31,i=new Ze(.34,.17,.12,4,.055);i.translate(0,.35,t+.06),Lo(i,1,t,.12,.012),F(i,ne("#ec4899",{roughness:.5}),n,"item");let s=t+.12+.002;return F(new Gn(.27,.008,.008),ne("#9d174d"),n,"item").position.set(0,.395,s-.01),as(n,.085,{bg:"#ffffff",fg:"#ec4899",dot:"#22c55e",size:.8}).position.set(0,.338,s),F(new Ze(.02,.035,.008,2,.004),Le.silver,n,"item").position.set(.12,.38,s),n},crossbody:()=>{let n=se(null),e=[new x(.3,.8,0),new x(.22,.7,.3),new x(0,.52,.33),new x(-.24,.36,.3),new x(-.42,.3,0),new x(-.24,.38,-.3),new x(.02,.56,-.33),new x(.24,.72,-.28)];F(ks(Yn,e,{w:.04,t:.012,off:.01,closed:!0,seg:120}),ne("#7c2d12",{roughness:.6}),n,"item").userData.underHead=!0;let t=.27,i=new Ze(.25,.2,.08,3,.03);i.translate(-.26,.31,t+.04),Lo(i,1,t,.08,.012),F(i,ne("#a16207",{roughness:.55}),n,"item");let s=Gs(Tn,ln,-.26,.36-ai)+.012+.08,r=F(new Ze(.25,.1,.02,3,.008),ne("#854d0e",{roughness:.55}),n,"item");r.position.set(-.26,.37,s),r.rotation.y=-.35;let o=as(n,.07,{bg:"#fde68a",fg:"#78350f",dot:"#16a34a",size:.8,round:!0});return o.position.set(-.26,.36,s+.012),o.rotation.y=-.35,n},moneysack:()=>{let n=se(null,.85,0,.3),e=[[.001,0],[.12,.01],[.2,.06],[.23,.15],[.2,.25],[.12,.31],[.06,.34],[.08,.38],[.11,.41],[.001,.42]].map(([r,o])=>new $(r,o)),t=st(256,128,(r,o,a)=>{r.fillStyle="#d6b37a",r.fillRect(0,0,o,a),r.fillStyle="#78350f",r.font=`800 ${a*.5}px 'DM Sans', Arial`,r.textAlign="center",r.textBaseline="middle",r.fillText("\xA3",o*.5,a*.58)});F(new _o(e,36,Math.PI),new We({map:t,roughness:.9,sheen:.6}),n,"item").scale.set(1,1,.9);let s=F(new Kt(.065,.015,8,20),ne("#a16207",{roughness:.8}),n,"item");return s.rotation.x=Math.PI/2,s.position.y=.345,n.rotation.set(0,-.6,-.05),n.userData.sparkle=!0,n},round:()=>{let n=se(null),e=ne("#f59e0b",{roughness:.3,metalness:.3});[-1,1].forEach(s=>{F(new Kt(.125,.02,10,36),e,n,"item").position.set(s*.18,0,.05)});let t=F(new He(.014,.014,.11,8),e,n,"item");t.rotation.z=Math.PI/2,t.position.set(0,.03,.05);let i=new We({color:"#fff7ed",transparent:!0,opacity:.12,roughness:0,clearcoat:1});return[-1,1].forEach(s=>{let r=F(new yi(.115,32),i,n,"item");r.position.set(s*.18,0,.05),r.castShadow=!1}),n},star:()=>{let n=se(null),e=new Mn,t=new ns;for(let o=0;o<10;o++){let a=o/10*Math.PI*2+Math.PI/2,l=o%2?.075:.16,c=Math.cos(a)*l,h=Math.sin(a)*l;o?e.lineTo(c,h):e.moveTo(c,h);let f=o%2?.045:.105,u=Math.cos(a)*f,d=Math.sin(a)*f;o?t.lineTo(u,d):t.moveTo(u,d)}e.holes.push(t);let i=new _i(e,{depth:.025,bevelEnabled:!0,bevelThickness:.01,bevelSize:.008,bevelSegments:2}),s=ne("#f472b6",{roughness:.25});[-1,1].forEach(o=>F(i,s,n,"item").position.set(o*.18,0,.03));let r=F(new He(.014,.014,.1,8),s,n,"item");return r.rotation.z=Math.PI/2,r.position.set(0,.02,.045),n},shades:()=>{let n=se(null),e=new Mn,t=.28,i=.19,s=.07;e.moveTo(-t/2+s,-i/2),e.lineTo(t/2-s,-i/2),e.quadraticCurveTo(t/2,-i/2,t/2,-i/2+s),e.lineTo(t/2,i/2),e.lineTo(-t/2,i/2),e.lineTo(-t/2,-i/2+s),e.quadraticCurveTo(-t/2,-i/2,-t/2+s,-i/2);let r=new _i(e,{depth:.02,bevelEnabled:!0,bevelThickness:.012,bevelSize:.012,bevelSegments:3}),o=new We({color:"#0b0f19",roughness:.04,clearcoat:1,transparent:!0,opacity:.9,metalness:.2});return[-1,1].forEach(l=>F(r,o,n,"item").position.set(l*.18,0,.03)),F(new Ze(.62,.035,.03,2,.012),ne("#111827",{roughness:.3}),n,"item").position.set(0,.095,.05),n},visor:()=>{let n=se(null),e=new We({color:"#22d3ee",emissive:"#0891b2",emissiveIntensity:.7,roughness:.05,transparent:!0,opacity:.55,clearcoat:1,side:dt,depthWrite:!1}),t=F(Fs(1.18,.22,0,.02,xi,Kn,.055,40,6),e,n,"item"),i=F(Fs(.92,.18,0,-.016,vu,ql,.05,40,6),e,n,"item");t.castShadow=i.castShadow=!1,n.userData.full=t,n.userData.baby=i;let s=new Xt({color:"#ecfeff"}),r=new tt(Fs(.3,.018,-.3,.07,xi,Kn,.062,10,1),s);return n.add(r),n.userData.full2=r,n},tophat:(n=on.full)=>{let e=se(null,0,-n.half[1],0),t=ne("#111827",{roughness:.4,clearcoat:.5,side:dt}),i=ko(72),s=n.half[1]-.1,r=.5,o=i.map(u=>Ur(n,u,s,.03)),a=(u,d)=>o.map(m=>new x(m.x*u,d,m.z*u)),c=[[0,1],[.12,.98],[.55,.965],[.9,.995],[.98,1]].map(([u,d])=>a(d,s+u*r));c.push(a(.985,s+r),a(.7,s+r),a(.3,s+r),a(0,s+r)),F(zi(c),t,e,"item"),F(zi([a(1.012,s+.012),a(.995,s+.1)]),ne("#dc2626",{roughness:.55,side:dt}),e,"item"),F(new Ze(.085,.06,.02,2,.008),Le.gold,e,"item").position.copy(a(1,s+.056)[36]).add(new x(0,0,.012));let f=F(ou(a(1,s+.004),i,{w:()=>.13,dy:(u,d)=>(.08*Math.pow(Math.sin(d),2)-.012)*u*u,thick:.024}),t,e,"item");return f.castShadow=!0,e},beret:(n=on.full)=>{let e=se(null,0,-n.half[1],0),t=ne("#b91c1c",{roughness:.92,clearcoat:0,sheen:1,sheenColor:new me("#fecaca"),side:dt}),i=h=>n.half[1]-.115+.045*Math.sin(h),s=os(n,{yb:i,yt:h=>i(h)+.045,off:.024,m:3});F(s.geo,t,e,"item");let r=s.rings[s.rings.length-1],o=Math.max(...r.map(h=>h.y)),l=[[1,0],[1.13,.025],[1.23,.06],[1.25,.1],[1.13,.145],[.8,.18],[.42,.198],[0,.205]].map(([h,f],u)=>r.map(d=>new x(d.x*h+.08*(u/7)*h,nn(d.y,o,It(u/3))+f,d.z*h)));return F(zi(l),t,e,"item"),F(new He(.018,.028,.06,10),t,e,"item").position.set(.08,o+.225,0),e},party:(n=on.full)=>{let e=se(null,0,-n.half[1],0),t=st(256,256,(c,h,f)=>{c.fillStyle="#f472b6",c.fillRect(0,0,h,f),c.fillStyle="#fde047";for(let d=-h;d<h*2;d+=46)c.save(),c.translate(d,0),c.rotate(.6),c.fillRect(0,-f,20,f*3),c.restore();c.fillStyle="#60a5fa";let u=Xo(5);for(let d=0;d<26;d++)c.beginPath(),c.arc(u()*h,u()*f,5,0,7),c.fill()}),i=ls(n,Math.PI*.4,.74,0),s=Fr(Fo(n),i),r=se(e);r.position.copy(i).addScaledVector(s,-.018),lp(r,s);let o=F(new Ui(.17,.42,40,1,!0),new We({map:t,roughness:.55,clearcoat:.3,side:dt}),r,"item");o.position.y=.21;let a=F(new it(.055,18,14),ne("#fde047",{roughness:.95,clearcoat:0,sheen:1}),r,"item");a.position.y=.43;let l=F(new Kt(.165,.026,10,40),ne("#ffffff",{roughness:.95,clearcoat:0,sheen:1}),r,"item");return l.rotation.x=Math.PI/2,l.position.y=.03,Ni(a,c=>{a.position.x=Math.sin(c*3)*.008}),e},chef:(n=on.full)=>{let e=se(null,0,-n.half[1],0),t=n.screenTop,i=ne("#f8fafc",{roughness:.9,clearcoat:0,sheen:.8,sheenColor:new me("#ffffff"),side:dt}),s=f=>t+.035-.07*(1-Math.cos(f))/2,r=os(n,{yb:s,yt:f=>s(f)+.15,off:.03,m:6});F(r.geo,i,e,"item");let o=r.rings[r.rings.length-1],a=Math.max(...o.map(f=>f.y)),l=r.A,c=[[1,0],[1.1,.05],[1.2,.15],[1.23,.26],[1.15,.36],[.93,.43],[.56,.47],[.22,.485],[0,.49]],h=c.map(([f,u],d)=>o.map((m,_)=>{let p=1+.05*Math.sin(l[_]*9)*Math.sin(Math.PI*d/(c.length-1));return new x(m.x*f*p,nn(m.y,a,Math.min(1,d/2))+u,m.z*f*p)}));return F(zi(h),i,e,"item"),tn(r.rings[0],.014,ne("#e2e8f0",{roughness:.9}),e,!0,144),e},flowercrown:(n=on.full)=>{let e=se(null,0,-n.half[1],0),t=ko(64),i=t.map(a=>Ur(n,a,n.half[1]-.13,.026)),s=ne("#16a34a",{roughness:.7});tn(i,.02,s,e,!0,128);let r=ne("#22c55e",{roughness:.6});for(let a=2;a<64;a+=5){let l=i[a],c=i[(a+1)%64],h=F(new it(1,12,8),r,e,"item");h.position.copy(l).add(new x(0,.012,0)),h.scale.set(.045,.012,.022),h.lookAt(c.clone().add(new x(0,.04,0)))}let o=["#f9a8d4","#fde047","#ffffff","#c4b5fd","#fb7185","#fde047","#f9a8d4","#ffffff","#c4b5fd"];return o.forEach((a,l)=>{let c=i[Math.round(l*64/o.length)%64],h=new x(c.x,0,c.z).normalize().add(new x(0,.75,0)).normalize(),f=se(e);f.position.copy(c).addScaledVector(h,.012),f.quaternion.setFromUnitVectors(new x(0,0,1),h);for(let u=0;u<5;u++){let d=u/5*Math.PI*2,m=F(new it(.035,12,10),ne(a,{roughness:.5,sheen:1}),f,"item");m.position.set(Math.cos(d)*.038,Math.sin(d)*.038,0),m.scale.z=.45}F(new it(.022,10,8),ne("#f59e0b"),f,"item").position.z=.012}),e},foundershades:()=>{let n=se(null),e=ne("#0b0b0c",{roughness:.25,metalness:.6}),t=new We({color:"#020403",roughness:.05,clearcoat:1,metalness:.3}),i=new We({color:"#020403",roughness:.05,clearcoat:1,metalness:.3,emissive:new me("#ffffff"),emissiveMap:Bp.tex,emissiveIntensity:.9});[-1,1].forEach(r=>{let o=F(new He(1,1,.02,40),t,n,"item");o.rotation.x=Math.PI/2,o.scale.set(.135,1,.085),o.position.set(r*.19,0,.035);let a=F(new yi(1,40),i,n,"item");a.scale.set(.133,.083,1),a.position.set(r*.19,0,.0455);let l=F(new Kt(1,.1,10,48),e,n,"item");l.scale.set(.137,.088,.12),l.position.set(r*.19,0,.046)});let s=F(new He(.008,.008,.12,8),e,n,"item");return s.rotation.z=Math.PI/2,s.position.set(0,.03,.05),n},founder_collar:()=>{let e=F(new Kt(.31,.06,14,40,Math.PI*2-1.1),ne("#15120f",{roughness:.34,clearcoat:.55}),null,"item");return e.rotation.set(Math.PI/2,0,Math.PI/2+.55),e.position.set(0,.77,.01),e.scale.set(1.2,1.05,1),e},puffer_collar:()=>{let n=F(new Kt(.31,.075,16,40),ne("#0ea5e9",{roughness:.4,clearcoat:.7}),null,"item");return n.rotation.x=Math.PI/2,n.position.set(0,.77,.01),n.scale.set(1.2,1.05,1),n},medal:()=>{let n=se(null);[-1,1].forEach(i=>{let s=F(new Ze(.07,.3,.012,2,.004),ne(i<0?"#2563eb":"#dc2626",{roughness:.6}),n,"item");s.position.set(i*.06,.63,.335),s.rotation.z=i*.38});let e=st(256,256,(i,s,r)=>{let o=i.createRadialGradient(s*.4,r*.35,10,s/2,r/2,s/2);o.addColorStop(0,"#fff3c4"),o.addColorStop(.6,"#f5c542"),o.addColorStop(1,"#b7791f"),i.fillStyle=o,i.fillRect(0,0,s,r),i.fillStyle="#7c4a03",i.font=`800 ${r*.55}px -apple-system, Arial, sans-serif`,i.textAlign="center",i.textBaseline="middle",i.fillText("1",s/2,r*.54)}),t=F(new He(.085,.085,.02,40),[Le.gold,new We({map:e,metalness:.8,roughness:.25,clearcoat:.7}),Le.gold],n,"item");return t.rotation.x=Math.PI/2,t.position.set(0,.47,.345),n.userData.sparkle=!0,n},pearls:()=>{let n=se(null),e=new We({color:"#fdf8f2",roughness:.15,clearcoat:1,sheen:1,sheenColor:new me("#fbcfe8"),iridescence:.4});for(let t=0;t<30;t++){let i=t/30*Math.PI*2,s=Math.max(0,Math.cos(i));F(new it(.024,14,10),e,n,"item").position.set(Math.sin(i)*.31,.765-.15*Math.pow(s,1.6),Math.cos(i)*.3+.04)}return n},bandana:()=>{let n=se(null),e=st(256,256,(l,c,h)=>{l.fillStyle="#dc2626",l.fillRect(0,0,c,h),l.fillStyle="#ffffff";for(let f=12;f<h;f+=32)for(let u=f/32%2*16;u<c;u+=32)l.beginPath(),l.arc(u,f,5,0,7),l.fill();l.strokeStyle="#fff",l.lineWidth=4,l.strokeRect(10,10,c-20,h-20)}),t=new Mn;t.moveTo(-.24,0),t.lineTo(.24,0),t.lineTo(0,-.24),t.closePath();let i=new Eo(t,8),s=i.attributes.uv,r=i.attributes.position;for(let l=0;l<r.count;l++){s.setXY(l,r.getX(l)/.48+.5,-r.getY(l)/.24);let c=r.getX(l),h=r.getY(l);r.setZ(l,-.06*(c*c)/.06+.02*(h/-.24))}i.computeVertexNormals();let o=F(i,new We({map:e,roughness:.85,side:dt}),n,"item");o.position.set(0,.74,.34),o.rotation.x=-.18;let a=F(new Kt(.33,.03,10,40),new We({map:e,roughness:.85}),n,"item");return a.rotation.x=Math.PI/2,a.scale.set(1.08,.9,1),a.position.y=.76,n},phone:()=>{let n=se(null),e=F(new Ze(.13,.24,.018,3,.012),ne("#111827",{roughness:.25,clearcoat:1,metalness:.3}),n,"item"),t=document.createElement("canvas");t.width=128,t.height=240;let i=t.getContext("2d"),s=new Cs(t);s.colorSpace=kt;let r=f=>{i.fillStyle="#0b1220",i.fillRect(0,0,128,240),i.fillStyle="#121b2c",i.fillRect(8,14-f%60,112,44),i.fillStyle="#34d399",i.font="700 16px -apple-system, Arial",i.fillText("\xA3128",16,42-f%60),i.strokeStyle="#34d399",i.lineWidth=3,i.beginPath();for(let u=0;u<10;u++)i.lineTo(10+u*12,150-(u*7+Math.sin(u+f*.05)*6)-f%60*.3);i.stroke();for(let u=0;u<4;u++)i.fillStyle="#18233a",i.fillRect(8,168+u*22-f%22,112,16);s.needsUpdate=!0};r(0),n.userData.drawScreen=r;let o=document.createElement("canvas");o.width=192,o.height=130;let a=o.getContext("2d");n.userData.selfie=(f,u)=>{if(f==="flash"){i.fillStyle="#ffffff",i.fillRect(0,0,128,240),s.needsUpdate=!0;return}if((f==="view"||!n.userData.took)&&(Ko(a,192,130,{expr:f==="view"?"big":"wink",col:Vr(),glow:.9,t:u}),n.userData.took=f!=="view"),i.fillStyle="#0b1220",i.fillRect(0,0,128,240),f==="view"){let d=i.createLinearGradient(0,0,0,240);d.addColorStop(0,"#1e3a5f"),d.addColorStop(1,"#0f172a"),i.fillStyle=d,i.fillRect(0,20,128,170),i.fillStyle="#e2e8f0",an(i,16,52,96,90,30),i.fill(),i.drawImage(o,22,64,84,57),i.strokeStyle="rgba(255,255,255,0.5)",i.lineWidth=1;for(let m=1;m<3;m++)i.beginPath(),i.moveTo(m*128/3,20),i.lineTo(m*128/3,190),i.stroke(),i.beginPath(),i.moveTo(0,20+m*170/3),i.lineTo(128,20+m*170/3),i.stroke();i.fillStyle="#ffffff",i.beginPath(),i.arc(64,214,14,0,7),i.fill(),i.strokeStyle="#0b1220",i.lineWidth=3,i.beginPath(),i.arc(64,214,10,0,7),i.stroke()}else{i.fillStyle="#111827",i.fillRect(0,0,128,240),i.fillStyle="#f8fafc",an(i,12,38,104,140,6),i.fill();let d=i.createLinearGradient(0,46,0,136);d.addColorStop(0,"#38bdf8"),d.addColorStop(1,"#a78bfa"),i.fillStyle=d,i.fillRect(20,46,88,90),i.fillStyle="#e2e8f0",an(i,30,58,68,64,22),i.fill(),i.drawImage(o,34,68,60,41),i.fillStyle="#0f172a",i.font="700 13px -apple-system, Arial",i.textAlign="center",i.fillText("me + my stash",64,160),i.fillStyle="#fb7185",i.font="700 22px -apple-system, Arial",i.fillText("\u2665 1",64,206)}s.needsUpdate=!0};let l=new tt(new mn(.115,.215),new Xt({map:s}));l.position.z=-.0095,l.rotation.y=Math.PI,n.add(l),l.userData.part="item";let c=F(new He(.012,.012,.006,16),ne("#334155",{roughness:.1}),n,"item");return c.rotation.x=Math.PI/2,c.position.set(-.035,.09,.011),as(n,.05,{size:.9,fg:"#e2e8f0",dot:"#34d399"}).position.set(0,-.01,.0095),n},icecream:()=>{let n=se(null),e=st(128,128,(a,l,c)=>{a.fillStyle="#d6a061",a.fillRect(0,0,l,c),a.strokeStyle="#a16207",a.lineWidth=4;for(let h=-l;h<l*2;h+=18)a.beginPath(),a.moveTo(h,0),a.lineTo(h+c,c),a.moveTo(h,c),a.lineTo(h+c,0),a.stroke()},{repeat:[2,1]}),t=F(new Ui(.055,.18,28,1,!0),new We({map:e,roughness:.8,side:dt}),n,"item");t.rotation.x=Math.PI,t.position.y=-.03;let i=F(new it(.065,28,20),ne("#f9a8d4",{roughness:.6,clearcoat:.3}),n,"item");i.position.y=.085,i.scale.y=.92;let s=F(new it(.058,28,20),ne("#a7f3d0",{roughness:.6,clearcoat:.3}),n,"item");s.position.y=.17,s.scale.y=.9;let r=F(new it(.02,16,12),ne("#dc2626",{roughness:.15,clearcoat:1}),n,"item");r.position.y=.235;let o=F(new it(.014,10,8),ne("#f9a8d4",{roughness:.5}),n,"item");return o.position.set(.05,.05,.02),o.scale.y=1.6,Ni(o,a=>{let l=a*.25%1;o.position.y=.06-l*.07,o.scale.setScalar(l<.9?1:.001),o.scale.y=l<.9?1.6:.001}),n.userData.scoops=[i,s],n},piggy:()=>{let n=se(null),e=ne("#f9a8d4",{roughness:.3,clearcoat:.8}),t=ne("#db2777",{roughness:.4});F(new it(.11,32,24),e,n,"item").scale.set(1,.88,1.3);let s=F(new He(.04,.045,.03,24),e,n,"item");s.rotation.x=Math.PI/2,s.position.z=.15,[-1,1].forEach(o=>{F(new it(.008,8,6),t,n,"item").position.set(o*.014,0,.166);let a=Rl(.03,.05,e,n,12);a.position.set(o*.06,.09,.07),a.rotation.z=-o*.4,[-1,1].forEach(l=>{F(new He(.02,.018,.04,12),e,n,"item").position.set(o*.06,-.09,l*.07)})}),[-1,1].forEach(o=>{F(new it(.01,8,6),ne("#111827"),n,"item").position.set(o*.04,.035,.125)});let r=F(new Ze(.05,.008,.014,1,.003),ne("#111827"),n,"item");return r.position.y=.097,tn([new x(0,.01,-.14),new x(.02,.04,-.17),new x(-.01,.06,-.17),new x(.01,.05,-.155)],.006,e,n,!1,20),n.rotation.y=.5,n.scale.setScalar(1.15),n},coffee:()=>{let n=se(null),e=F(new He(.075,.058,.2,32,1,!0),ne("#f8fafc",{roughness:.75,side:dt}),n,"item"),t=st(256,64,(o,a,l)=>{o.fillStyle="#92400e",o.fillRect(0,0,a,l),o.fillStyle="#fde68a",o.font="800 30px -apple-system, Arial",o.textAlign="center",o.textBaseline="middle",o.fillText("\u2605 STASH \u2605",a/2,l/2+2)}),i=F(new He(.073,.066,.075,32,1,!0),new We({map:t,roughness:.9,side:dt}),n,"item");i.position.y=-.005,i.scale.setScalar(1.015);let s=F(new He(.08,.08,.025,32),ne("#1f2937",{roughness:.4}),n,"item");s.position.y=.112;let r=F(new He(.068,.078,.02,32),ne("#334155",{roughness:.4}),n,"item");return r.position.y=.13,F(new He(.075,.075,.004,32),ne("#3f2a1d"),n,"item").position.y=.098,n.userData.steam=!0,n},receipt:()=>{let n=se(null),e=st(128,512,(r,o,a)=>{r.fillStyle="#fafaf9",r.fillRect(0,0,o,a),r.fillStyle="#78716c",r.font="700 14px Menlo, monospace",r.fillText("STASH MART",18,26);for(let l=0;l<16;l++)r.fillRect(12,50+l*24,40+Math.random()*30,5),r.fillRect(o-40,50+l*24,26,5);r.fillStyle="#111827",r.font="800 16px Menlo, monospace",r.fillText("TOTAL \xA312",14,a-30)}),t=new mn(.12,.36,1,24),i=t.attributes.position;for(let r=0;r<i.count;r++){let o=i.getY(r);i.setZ(r,Math.max(0,-o-.05)*Math.max(0,-o-.05)*1.6)}t.computeVertexNormals();let s=F(t,new We({map:e,roughness:.95,side:dt}),n,"item");return s.position.y=-.17,s.castShadow=!0,n.userData.strip=s,n},guitar:()=>{let n=se(null),e=ne("#c2763a",{roughness:.45,clearcoat:.9}),t=ne("#3f2a1d",{roughness:.5}),i=new Mn;i.absarc(0,-.12,.16,0,Math.PI*2,!1);let s=new Mn;s.absarc(0,.1,.12,0,Math.PI*2,!1);let r=new _i(i,{depth:.07,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2,curveSegments:32}),o=new _i(s,{depth:.07,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2,curveSegments:32}),a=se(n,.2,.36,-.335);a.rotation.x=-.34;let l=se(a);l.rotation.set(0,Math.PI,.66),l.scale.setScalar(1.25),F(r,e,l,"item"),F(o,e,l,"item"),F(new yi(.045,24),ne("#1c1008"),l,"item").position.set(0,0,.081),F(new Ze(.09,.02,.012,2,.004),t,l,"item").position.set(0,-.16,.083),as(l,.07,{bg:"#0f172a",size:.82,round:!0}).position.set(.075,-.2,.0805),F(new Ze(.05,.42,.03,2,.01),t,l,"item").position.set(0,.42,.05),F(new Ze(.07,.1,.03,2,.01),t,l,"item").position.set(0,.67,.05);for(let _=0;_<4;_++)F(new He(.0025,.0025,.62,4),Le.silver,l,"item").position.set(-.012+_*.008,.25,.083);let m=ne("#111827",{roughness:.6});return F(ks(Yn,[new x(.34,.3,-.22),new x(.4,.3,.05),new x(.24,.4,.3),new x(0,.55,.32),new x(-.22,.7,.28),new x(-.3,.8,0),new x(-.22,.72,-.28),new x(-.12,.66,-.31)],{w:.05,t:.014,off:.012}),m,n,"item").userData.underHead=!0,n},skateboard:()=>{let n=se(null),e=st(1024,256,(a,l,c)=>{let h=a.createLinearGradient(0,0,l,0);h.addColorStop(0,"#22d3ee"),h.addColorStop(.5,"#a78bfa"),h.addColorStop(1,"#f472b6"),a.fillStyle=h,a.fillRect(0,0,l,c),ki(a,l*.3,c*.5,c*.78,{fg:"#0f172a",dot:"#fde047"}),a.fillStyle="#0f172a",a.font=`800 ${c*.42}px 'DM Sans', 'Arial Black', Arial, sans-serif`,a.textAlign="left",a.textBaseline="middle",a.fillText("STASH",l*.42,c*.54)}),t=se(n,0,.45,-.37);t.rotation.z=.12;let i=new Ze(.96,.26,.026,5,.012),s=i.attributes.position;for(let a=0;a<s.count;a++){let l=s.getX(a),c=Math.max(0,Math.abs(l)-.36)/.12;s.setZ(a,s.getZ(a)+c*c*.05)}i.computeVertexNormals();let r=ne("#111827",{roughness:.95,clearcoat:0}),o=ne("#1f2937");return F(i,[o,o,o,o,r,new We({map:e,roughness:.4,clearcoat:.6})],t,"item"),[-1,1].forEach(a=>{F(new Ze(.03,.17,.03,2,.008),Le.silver,t,"item").position.set(a*.3,0,-.03),[-1,1].forEach(c=>{F(new He(.032,.032,.032,20),ne("#fde68a",{roughness:.5}),t,"item").position.set(a*.3,c*.095,-.052)})}),Kh(n,ne("#111827",{roughness:.6}),.32,.6),n},tote:()=>{let n=se(null),e=st(256,288,(l,c,h)=>{l.fillStyle="#f5f0e6",l.fillRect(0,0,c,h),l.fillStyle="rgba(0,0,0,0.04)";for(let f=0;f<c;f+=3)l.fillRect(f,0,1,h);ki(l,c/2,h*.4,c*.5,{bg:"#0f172a",fg:"#ffffff",dot:"#22c55e"}),l.fillStyle="#0f172a",l.font=`800 ${h*.13}px 'DM Sans', 'Arial Black', Arial, sans-serif`,l.textAlign="center",l.textBaseline="middle",l.fillText("STASH",c/2,h*.8)}),t=ne("#ece4d4",{roughness:.95}),i=new We({map:e,roughness:.95}),s=F(new Ze(.26,.29,.06,3,.02),[t,t,t,t,i,i],n,"item");s.position.set(.42,.33,-.37),s.rotation.set(0,.62,.04),s.updateMatrix();let r=new x(-.1,.13,0).applyMatrix4(s.matrix),o=new x(.1,.13,0).applyMatrix4(s.matrix),a=[[.34,.58,-.24],[.3,.66,-.13],[.2,.8,-.02],[.27,.68,-.27],[.35,.58,-.31]].map(([l,c,h])=>cs(Yn,new x(l,c,h),.02));return F(ks(Yn,a,{w:.034,t:.012,off:.012,seg:50}),t,n,"item").userData.underHead=!0,tn([r,r.clone().lerp(a[0],.5).add(new x(0,.02,0)),a[0]],.012,t,n,!1,12),tn([o,o.clone().lerp(a[4],.5).add(new x(0,.02,0)),a[4]],.012,t,n,!1,12),n},hearts:()=>{let n=se(null),e=new Mn;e.moveTo(0,-.09),e.bezierCurveTo(-.17,0,-.11,.12,0,.05),e.bezierCurveTo(.11,.12,.17,0,0,-.09);let t=new ns;t.moveTo(0,-.065),t.bezierCurveTo(-.13,0,-.085,.09,0,.03),t.bezierCurveTo(.085,.09,.13,0,0,-.065),e.holes.push(t);let i=new _i(e,{depth:.02,bevelEnabled:!0,bevelThickness:.008,bevelSize:.006,bevelSegments:2,curveSegments:18}),s=ne("#ef4444",{roughness:.25}),r=new Mn(t.getPoints(24)),o=new We({color:"#fb7185",transparent:!0,opacity:.45,roughness:.05,clearcoat:1});[-1,1].forEach(l=>{F(i,s,n,"item").position.set(l*.18,0,.03);let c=F(new Eo(r),o,n,"item");c.position.set(l*.18,0,.04),c.castShadow=!1});let a=F(new He(.012,.012,.12,8),s,n,"item");return a.rotation.z=Math.PI/2,a.position.set(0,.03,.045),n},goggles:()=>{let n=se(null),e=st(256,64,(r,o,a)=>{let l=r.createLinearGradient(0,0,o,a);l.addColorStop(0,"#f97316"),l.addColorStop(.5,"#facc15"),l.addColorStop(1,"#a855f7"),r.fillStyle=l,r.fillRect(0,0,o,a),r.fillStyle="rgba(255,255,255,0.35)",r.fillRect(o*.1,a*.15,o*.25,a*.12)}),t=F(Fs(1,.28,0,.06,xi,Kn,.045,40,8),ne("#111827",{roughness:.4}),n,"item"),i=F(Fs(.9,.2,0,.06,xi,Kn,.06,40,8),new We({map:e,roughness:.05,metalness:.4,clearcoat:1}),n,"item");t.castShadow=i.castShadow=!1;let s=ko(72).map(r=>Ur(on.full,r,.15,.04));return tn(s,.035,ne("#2563eb",{roughness:.7}),n,!0,144),n.userData.onHead=!0,n},fitband:()=>{let n=se(null),e=st(256,32,(r,o,a)=>{r.fillStyle="#1f2937",r.fillRect(0,0,o,a),r.strokeStyle="#374151",r.lineWidth=2;for(let l=0;l<o;l+=6)r.beginPath(),r.moveTo(l,0),r.lineTo(l+3,a),r.stroke()},{repeat:[3,1]}),t=F(new Kt(.084,.024,12,40),new We({map:e,roughness:.95,sheen:.6}),n,"item");t.rotation.x=Math.PI/2,t.scale.set(1,1,1.25),F(new Ze(.075,.032,.05,3,.012),ne("#0b0f19",{roughness:.3,clearcoat:1}),n,"item").position.set(0,0,.1);let s=F(new mn(.014,.014),sx("#34d399",2.2),n,"item");return s.position.set(.024,.017,.1),s.rotation.x=-Math.PI/2,Ni(s,r=>{s.material.emissiveIntensity=1+Math.max(0,Math.sin(r*7.5))*2.5}),n},beads:()=>{let n=se(null),e=["#f472b6","#fde047","#60a5fa","#34d399","#a78bfa","#fb923c"];for(let i=0;i<14;i++){let s=i/14*Math.PI*2;F(new it(.022,14,10),ne(e[i%e.length],{roughness:.2,clearcoat:1}),n,"item").position.set(Math.cos(s)*.088,0,Math.sin(s)*.088)}return F(new Ze(.04,.04,.03,2,.008),ne("#ffffff",{roughness:.3}),n,"item").position.set(0,0,.1),n},sport:()=>bl("#a3e635","#0b1220"),classic:()=>bl("#92400e","#fde68a",!0),smart:()=>bl("#111827","led"),diamond:()=>bl("#e5e7eb","gem")};function bl(n,e,t){let i=se(null),s=F(new Kt(.084,.026,10,30),ne(n,{roughness:.4,metalness:n==="#e5e7eb"?.9:0}),i,"item");s.rotation.x=Math.PI/2;let r=se(i,0,0,.095);if(e==="led"){let o=F(new Ze(.1,.1,.03,2,.02),ne("#111827"),r,"item"),a=F(new mn(.075,.075),Le.led,r,"item");a.position.z=.017}else if(e==="gem"){F(new He(.05,.05,.03,24),Le.silver,r,"item").rotation.x=Math.PI/2;let o=F(new Mo(.045),new We({color:"#e0f2fe",roughness:0,metalness:0,clearcoat:1,emissive:"#7dd3fc",emissiveIntensity:.4}),r,"item");o.position.z=.03,i.userData.sparkle=!0}else{let o=F(new He(.055,.055,.03,28),t?Le.gold:ne("#1f2937"),r,"item");o.rotation.x=Math.PI/2;let a=F(new yi(.045,28),ne(e,{roughness:.3}),r,"item");a.position.z=.016}return i}var Tu=n=>n==="baby"?on.baby:n==="teen"||n==="grown"?on.pods:on.full;function wu(n,e,t=Fn()){if(n!=="hat")return e;let i=Tu(t).key;return e+"@"+(i==="p"&&e!=="headphones"?"f":i)}function Ml(n,e){if(!Lt.has(n)){let t=e();Lt.set(n,t)}return Lt.get(n)}function $h(n,e){n.parent!==e&&e.add(n)}var Jn={shell:new me("#eef2f7"),shade:new me("#c3ccd9")};function Wr(){let n=Fn(),e=n==="baby",t=d=>!e||Sp.has(d);Lt.forEach(d=>{d.visible=!1}),At.visible=!1,Yh.visible=!1;for(let[d]of Vl){let m=J.wear[d];if(!m||!Ir[m]||!t(d)||d==="top")continue;let _={hat:zp,glasses:zo,neck:Bs,hand:cn.holdFix,back:tp,bag:np,watch:Bt.wrist}[d],p=d==="hat"?Ml(wu(d,m,n),()=>Ir[m](Tu(n))):Ml(m,Ir[m]);$h(p,m==="visor"||m==="goggles"?ax:_),m==="goggles"&&(p.scale.setScalar(e?.86:1),p.position.set(0,e?-.05:0,e?-.02:0)),p.visible=!0,m==="visor"&&(p.userData.full.visible=!e,p.userData.full2.visible=!e,p.userData.baby.visible=e)}let i=t("hand")?J.wear.hand:null,s=i&&Mi[i]||{type:"open"};oi(cn,s.type,s.r,s),oi(Bt,"open"),J._held=i;let r=null,o=!1,a=!e&&Bi[J.wear.top]?J.wear.top:null;if(a){let d=Bi[a];if(At.material=Hp("t:"+a,d,At.userData.aspect||1),At.visible=!0,r=d.sleeve,o=!!d.long,Yh.material.color.set(d.hem||jl(d.base,"#000000",.3)),Yh.visible=!d.open,a==="hoodie"){let m=Ml("hoodie_hood",Ir.hoodie_hood);$h(m,gt),m.visible=!0}if(d.extra&&Ir[d.extra]){let m=Ml(d.extra,Ir[d.extra]);$h(m,gt),m.visible=!0}At.scale.set(d.puffy?1.08:1.045,d.puffy?1.05:1.035,d.puffy?1.1:1.06)}Bs.position.z=At.visible?.035:0,Bs.scale.set(At.visible?1.06:1,1,1),[np,tp].forEach(d=>d.scale.set(At.visible?At.scale.x*1.01:1,1,At.visible?At.scale.z*1.01:1));let l=gu();Le.shell.metalness=l.metal?.65:0,Le.shell.roughness=l.metal?.25:l.gloss?.3:.42,Le.shell.clearcoat=l.gloss?1:.6,Le.shell.sheen=l.gloss?.15:.4,Jn.shell.set(l.shell),Jn.shade.set(l.shade),Jn.sleeve=new me(r||l.shell),Jn.fore=new me(o?r:l.shell),Jn.longSleeve=o;let c=!!(a&&Bi[a].leather);sp(Le.sleeve,!!r,c),sp(Le.fore,o,c);let h=r?1.13:1,f=o?1.1:1;J._armK={k:h,k2:f},[cn,Bt].forEach(d=>{d.upper.scale.set(h,1,h),d.fore.scale.set(f,1,f)}),Jn.leg=new me(l.shade);let u=t("hat")?J.wear.hat:null;J._antennaHidden=!!(u&&Tp.has(u)),J._hover=!e&&J.wear.back==="jetpack",Br.visible=u==="foundercap",dx(),px()}function dx(){let n=Fn(),e=n==="baby";Np.visible=Su.visible=e,Jl.visible=Eu.visible=!e,gt.visible=!e,bu.visible=!e,Lp.visible=e,cn.g.visible=Bt.g.visible=!e,Kl.forEach(t=>{t.visible=n==="teen"||n==="grown"}),Gr.visible=!J._antennaHidden&&n!=="kid",e?(Oo.scale.y=.45,Oo.position.y=.063,zr.position.y=.15,zr.scale.setScalar(.75)):(Oo.scale.y=1,Oo.position.y=.14,zr.position.y=.3,zr.scale.setScalar(1)),hs.visible=n==="grown"&&J.life!=="dead",Zl.visible=n==="grown"&&(!At.visible||!!(Bi[J.wear.top]&&Bi[J.wear.top].open)),Zn.position.y=e?.1:.74,ut.position.y=e?.54:.5,e?(zo.position.set(0,-.016,.47),zo.scale.setScalar(.76)):(zo.position.set(0,.02,.5),zo.scale.setScalar(1)),Go.position.z=e?.8:.85,bi.position.set(e?.2:.27,e?.08:.12,e?.4:.42)}function px(){let n=Vl.map(([e])=>J.wear[e]).filter(Boolean).map(e=>{var t;return(t=Object.values(pu).flat().find(i=>i.id===e))==null?void 0:t.name}).filter(Boolean);$n.setAttribute("aria-label",`Stash, ${J.stage}, ${gu().name} shell${n.length?", wearing "+n.join(", "):""}`)}var Zr={glow:Op,heart:st(128,128,(n,e)=>{n.fillStyle="#fb7185",n.shadowColor="#fb7185",n.shadowBlur=16,n.beginPath(),n.moveTo(e/2,e*.82),n.bezierCurveTo(e*.1,e*.55,e*.12,e*.18,e/2,e*.34),n.bezierCurveTo(e*.88,e*.18,e*.9,e*.55,e/2,e*.82),n.fill()}),spark:st(64,64,Gl([[0,"rgba(255,255,240,1)"],[.2,"rgba(253,224,71,0.9)"],[.55,"rgba(251,146,60,0.25)"],[1,"rgba(251,146,60,0)"]])),star:st(128,128,(n,e)=>{let t=n.createRadialGradient(e/2,e/2,0,e/2,e/2,e/2);t.addColorStop(0,"rgba(255,255,255,1)"),t.addColorStop(1,"rgba(255,255,255,0)"),n.fillStyle=t,n.beginPath(),n.moveTo(e/2,0),n.quadraticCurveTo(e*.55,e*.45,e,e/2),n.quadraticCurveTo(e*.55,e*.55,e/2,e),n.quadraticCurveTo(e*.45,e*.55,0,e/2),n.quadraticCurveTo(e*.45,e*.45,e/2,0),n.fill()}),z:st(128,128,(n,e)=>{n.fillStyle="#cbd5e1",n.font=`600 ${e*.8}px Fredoka, 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("z",e/2,e/2)}),plus:st(256,128,(n,e,t)=>{n.font=`800 ${t*.62}px 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.lineWidth=10,n.strokeStyle="rgba(4,20,14,0.85)",n.strokeText("+10",e/2,t/2),n.fillStyle="#fbbf24",n.fillText("+10",e/2,t/2)})};Zr.drop=st(64,96,(n,e,t)=>{let i=n.createLinearGradient(0,t*.2,0,t);i.addColorStop(0,"#e0f2fe"),i.addColorStop(1,"#38bdf8"),n.fillStyle=i,n.beginPath(),n.moveTo(e/2,t*.04),n.bezierCurveTo(e*.62,t*.3,e*.94,t*.5,e*.94,t*.68),n.arc(e/2,t*.68,e*.44,0,Math.PI),n.bezierCurveTo(e*.06,t*.5,e*.38,t*.3,e/2,t*.04),n.fill(),n.strokeStyle="rgba(14,116,144,0.55)",n.lineWidth=3,n.stroke(),n.fillStyle="rgba(255,255,255,0.95)",n.beginPath(),n.ellipse(e*.36,t*.66,e*.1,t*.09,-.5,0,7),n.fill()});Zr.note=st(128,128,(n,e)=>{n.fillStyle="#ffffff",n.beginPath(),n.ellipse(e*.38,e*.72,e*.16,e*.12,-.4,0,7),n.fill(),n.fillRect(e*.5,e*.18,e*.07,e*.55),n.beginPath(),n.moveTo(e*.57,e*.18),n.quadraticCurveTo(e*.85,e*.3,e*.78,e*.48),n.lineTo(e*.57,e*.34),n.fill()});var kr=[];function Et(n,e,t={}){if(kr.length>170)return;let i=new As({map:Zr[n],color:t.color||16777215,transparent:!0,depthWrite:!1,blending:t.add?pi:$i}),s=new Rs(i);s.position.copy(e);let r=t.size||.15;s.scale.set(r*(t.aspect||1),r,1),_t.add(s),kr.push({s,v:(t.v||new x).clone(),g:t.g??0,life:t.life||1,age:0,size:r,aspect:t.aspect||1,grow:t.grow||0,drag:t.drag||0,wob:t.wob||0,ph:Math.random()*6,align:!!t.align,splash:!!t.splash})}function mx(n){for(let e=kr.length-1;e>=0;e--){let t=kr[e];if(t.age+=n,t.age>=t.life){_t.remove(t.s),t.s.material.dispose(),kr.splice(e,1);continue}if(t.v.y-=t.g*n,t.drag&&t.v.multiplyScalar(1-t.drag*n),t.s.position.addScaledVector(t.v,n),t.wob&&(t.s.position.x+=Math.sin(t.age*6+t.ph)*t.wob*n),t.align&&(t.s.material.rotation=Math.atan2(t.v.x,-t.v.y)),t.splash&&t.s.position.y<.015){let r=t.s.position.clone().setY(.02);for(let o=0;o<3;o++)Et("glow",r,{v:new x(fe(-.25,.25),fe(.25,.5),fe(-.1,.25)),g:3,size:.022,life:.32,color:8246268,add:!0});_t.remove(t.s),t.s.material.dispose(),kr.splice(e,1);continue}let i=t.age/t.life;t.s.material.opacity=i<.15?i/.15:1-Math.pow((i-.15)/.85,2);let s=t.size*(1+t.grow*t.age);t.s.scale.set(s*t.aspect,s,1)}}var Cl=[],gx=new He(.07,.07,.018,28);function $l(n,e=1,t=1){for(let i=0;i<e;i++){let s=new tt(gx,Le.gold);s.castShadow=!0,s.position.copy(n),_t.add(s),Cl.push({m:s,v:new x(fe(-.5,.5)*t,fe(2,2.8),fe(.4,.9)),w:new x(fe(4,9),fe(-3,3),fe(-2,2)),age:0,bounced:0})}}function yx(n){for(let e=Cl.length-1;e>=0;e--){let t=Cl[e];if(t.age+=n,t.v.y-=6.5*n,t.m.position.addScaledVector(t.v,n),t.m.rotation.x+=t.w.x*n,t.m.rotation.y+=t.w.y*n,t.m.position.y<.01&&(t.m.position.y=.01,t.bounced<2?(t.v.y=-t.v.y*.4,t.v.x*=.6,t.v.z*=.6,t.bounced++):(t.v.set(0,0,0),t.w.multiplyScalar(.9))),t.age>2.2){let i=Math.max(0,1-(t.age-2.2)/.5);t.m.scale.setScalar(i),i<=0&&(_t.remove(t.m),Cl.splice(e,1))}}}var Do=null,Pl=!0,hp=!1;function qp(){if(!Pl)return null;if(!Do)try{Do=new(window.AudioContext||window.webkitAudioContext)}catch{return null}return Do.state==="suspended"&&Do.resume(),Do}function Ke(n,e,t={}){let i=qp();if(!i)return;let s=i.currentTime+(t.delay||0),r=i.createOscillator(),o=i.createGain();r.type=t.type||"sine",r.frequency.setValueAtTime(n,s),t.slide&&r.frequency.exponentialRampToValueAtTime(Math.max(30,n*t.slide),s+e),o.gain.setValueAtTime(1e-4,s),o.gain.exponentialRampToValueAtTime(t.vol||.1,s+(t.attack||.01)),o.gain.exponentialRampToValueAtTime(1e-4,s+e),r.connect(o).connect(i.destination),r.start(s),r.stop(s+e+.05)}var Se={boop(){Ke(520,.16,{slide:1.7}),Ke(780,.14,{delay:.07,slide:1.35,vol:.08})},coin(){Ke(988,.08,{type:"square",vol:.04}),Ke(1319,.28,{type:"square",vol:.04,delay:.07})},up(){[523,659,784,1047].forEach((n,e)=>Ke(n,.22,{type:"triangle",vol:.09,delay:e*.08}))},sad(){[392,349,311,262].forEach((n,e)=>Ke(n,.42,{type:"triangle",vol:.07,delay:e*.3}))},zap(){Ke(160,.22,{type:"sawtooth",vol:.035,slide:.45}),Ke(900,.06,{type:"square",vol:.025,delay:.05})},bleep(){Ke(1200,.08,{type:"square",vol:.035}),Ke(1600,.09,{type:"square",vol:.035,delay:.09})},pick(){Ke(660,.08,{type:"triangle",vol:.06}),Ke(990,.08,{type:"triangle",vol:.05,delay:.05})},off(){Ke(440,1,{vol:.09,slide:.12})},boot(){[262,392,523,784].forEach((n,e)=>Ke(n,.2,{vol:.08,delay:.2+e*.13}))},charge(){Ke(200,1.2,{type:"sawtooth",vol:.03,slide:4.5})},snore(){Ke(130,.7,{vol:.05,slide:.8,attack:.2})},grr(){Ke(110,.32,{type:"sawtooth",vol:.05,slide:.8}),Ke(140,.22,{type:"sawtooth",vol:.035,delay:.12,slide:.7})},thudStep(){Ke(85,.12,{type:"sine",vol:.09,slide:.7})},puff(){[0,.35,.7].forEach(n=>Ke(240,.16,{type:"triangle",vol:.035,delay:n,slide:.6}))},thud(){Ke(70,.18,{type:"sine",vol:.12,slide:.6})},burp(){Ke(120,.26,{type:"sawtooth",vol:.05,slide:.65}),Ke(95,.18,{type:"triangle",vol:.05,delay:.1,slide:.8})},chomp(){Ke(260,.05,{type:"square",vol:.03}),Ke(200,.06,{type:"square",vol:.025,delay:.06})},ding(){Ke(1568,.12,{type:"sine",vol:.03}),Ke(2093,.16,{type:"sine",vol:.025,delay:.08})},lift(){Ke(330,.1,{type:"triangle",vol:.05,slide:1.4})},shutter(){Ke(2600,.025,{type:"square",vol:.05}),Ke(900,.05,{type:"square",vol:.045,delay:.05,slide:.6})},giggle(){[700,820,700,900].forEach((n,e)=>Ke(n,.07,{type:"triangle",vol:.06,delay:e*.075}))},whoosh(){Ke(300,.5,{type:"sine",vol:.05,slide:3})},slurp(){Ke(520,.07,{type:"triangle",vol:.025,slide:1.4})},ahh(){Ke(392,.35,{type:"sine",vol:.05,slide:.8})},beat(){Ke(90,.12,{type:"sine",vol:.08}),Ke(90,.12,{type:"sine",vol:.06,delay:.18})},yawn(){Ke(330,.9,{type:"sine",vol:.05,slide:.55,attack:.25})},note(){Ke(Sl([523,587,659,784]),.14,{type:"triangle",vol:.04})},step(){Ke(140,.05,{type:"sine",vol:.03})},purr(){for(let n=0;n<6;n++)Ke(110+n%2*8,.12,{type:"sine",vol:.04,delay:n*.1})}};function Yp(){hp||(hp=!0,qp())}var w={t:0,blink:0,nextBlink:2,look:new $,lookTarget:new $,lastPointer:-10,nextWander:1,squint:0,dizzy:0,taps:[],spin:0,bounceY:0,bounceV:0,scale:wp.grown,scaleV:0,crt:0,crtOn:!1,boot:0,charge:0,plant:0,plantWiggle:0,deadAt:-1,lean:0,flicker:1,nextZ:0,nextSpark:0,nextCheer:0,hoverY:0,glitchJit:0,sparkle:0,flash:0,surprise:0,idleFace:null,idleFaceT:0,nextIdle:7,wave:0,paused:!1},_x=["lz","lx","lez","lex","rz","rx","rez","rex"],vi={lz:-.38,lx:0,lez:.18,lex:-.1,rz:.38,rx:0,rez:-.18,rex:-.1},jh={},up="";function Zp(n){let e=$n.getBoundingClientRect(),t=(n.clientX-e.left)/e.width*2-1,i=-((n.clientY-e.top)/e.height)*2+1;w.lookTarget.set(Vt(t*1.2,-1,1),Vt((i-.15)*1.2,-1,1)),w.lastPointer=w.t}var Lr={down:{lz:-.38,lx:0,lez:.18,lex:-.1,rz:.38,rx:0,rez:-.18,rex:-.1},wave:{rz:1.32,rx:0,rez:1.3,rex:0,swing:.32},hold:{lz:-.5,lx:-.2,lez:.08,lex:-1.25},holdLow:{lz:-.5,lx:-.08,lez:.08,lex:-.9},cheer:{lz:-2,lx:0,lez:-.4,lex:0,rz:2,rx:0,rez:.4,rex:0,swing:.14},hips:{lz:-.95,lx:.12,lez:1.75,lex:.25,rz:.95,rx:.12,rez:-1.75,rex:.25},worried:{lz:-.25,lx:-.6,lez:.5,lex:-.7,rz:.25,rx:-.6,rez:-.5,rex:-.7},low:{lz:-.36,lx:.06,lez:.14,lex:0,rz:.36,rx:.06,rez:-.14,rex:0},critical:{lz:-.38,lx:0,lez:.16,lex:-.05,rz:.6,rx:.12,rez:-.25,rex:0},dead:{lz:-.4,lx:.12,lez:.12,lex:0,rz:.46,rx:.15,rez:-.06,rex:0}};function Jp(n){let e=Fn(),t=J.life,i=!!J.wear.hand&&e!=="baby"&&t!=="dead",s=a=>({...Lr[a]}),r={...s("down"),lean:0,headZ:0,headX:0},o=t==="dead"||t==="critical"||t==="glitch"||t==="low";if(t==="dead")r={...s("dead"),lean:-.24,headZ:-.1,headX:.34};else if(t==="critical")r={...s("critical"),lean:-.085,headZ:-.06+Math.sin(n*9)*.01,headX:.12};else if(t==="glitch")r={...s("down"),lean:0,headZ:0,headX:.05},Math.random()<.04&&(w.glitchJit=fe(-.06,.06)),r.headZ+=w.glitchJit;else if(t==="low")r={...s("low"),lean:0,headZ:.05*Math.sin(n*.8),headX:.16};else if(J.mood==="cheer"){let a=Math.sin(n*9)*Lr.cheer.swing;r={...s("cheer"),lean:0,headZ:Math.sin(n*4.5)*.05,headX:-.06},r.lz-=a,r.lez+=a,r.rz+=a,r.rez-=a}else if(J.mood==="worried")r={...s("worried"),lean:0,headZ:Math.sin(n*13)*.012,headX:.06};else if(J.mood==="angry")r={...s("hips"),lean:0,headZ:Math.sin(n*1.6)*.025,headX:.09};else if(e==="teen"||e==="grown"){let a=Lr.wave;r.rz=a.rz,r.rx=a.rx,r.rez=a.rez+Math.sin(n*7.5)*a.swing,r.rex=a.rex}if(i&&Object.assign(r,t==="low"||t==="critical"?Lr.holdLow:Lr.hold),w.wave>0&&!o){let a=Lr.wave;r.rz=a.rz,r.rx=a.rx,r.rez=a.rez+Math.sin(n*15)*(a.swing+.06),r.rex=a.rex}return!o&&e!=="baby"&&Px(r,n),r}function vx(n){let e=J.life,t=Vr(),i=J.face,s=1;if(w.crt>0&&w.crtOn)return{expr:"critical",col:"#f87171",glow:1,crt:w.crt,t:n};if(w.boot>0)return{expr:"boot",col:t,glow:1,progress:1-w.boot/1.9,t:n};if(w.charge>0)return{expr:"charge",col:"#34d399",glow:1.2,progress:1-w.charge/1.5,t:n};if(e==="dead")return{expr:"off",col:"#334155",glow:0,t:n};if(w.dizzy>0)return{expr:"dizzy",col:t,glow:1,t:n};if(e==="critical")return{expr:"critical",col:"#f87171",glow:w.flicker,t:n};if(e==="glitch")return{expr:"glitch",col:"#fbbf24",glow:1,t:Math.floor(n*14)};if(w.squint>0)return{expr:"squint",col:t,glow:1.15,t:n,lx:w.look.x,ly:w.look.y};if(w.surprise>0)return{expr:"surprised",col:t,glow:1.1,t:n,lx:w.look.x,ly:w.look.y};if(U.face&&e==="ok")return{expr:U.face,col:t,glow:1.1,blink:U.face==="sip"||U.face==="content"||U.face==="yawn"?0:w.blink,lx:w.look.x,ly:w.look.y,t:n};if(e==="low")return{expr:"sleepy",col:jl(t,"#0b1220",.45),glow:.5,lx:w.look.x*.4,ly:w.look.y*.4,t:n};J.mood==="worried"?(i="worried",t="#fbbf24"):J.mood==="angry"?(i="angry",t="#fb923c"):J.mood==="cheer"?i="cheer":w.idleFace&&w.idleFaceT>0&&(i=w.idleFace);let r=i==="heart"||i==="star"||i==="sparkle"?Math.floor(n*20)/20:n;return{expr:i,col:t,glow:s,blink:w.blink,lx:w.look.x,ly:w.look.y,t:r}}function jl(n,e,t){return"#"+new me(n).lerp(new me(e),t).getHexString()}function Qh(){let n=J.life;return n==="dead"?"#000000":n==="critical"?"#f87171":n==="glitch"||J.mood==="worried"&&n!=="low"?"#fbbf24":J.mood==="angry"&&n==="ok"?"#fb923c":n==="ok"&&Mt.party>.3?jl(Vr(),"#"+new me().setHSL(w.t*.35%1,.9,.6).getHexString(),Math.min(1,Mt.party)):Vr()}function Sn(n,e){let t=new x;ut.getWorldPosition(t);for(let i=0;i<e;i++)Et(n,t.clone().add(new x(fe(-.7,.7),fe(-.6,.6),fe(.2,.6))),{v:new x(fe(-.6,.6),fe(.2,1.2),fe(0,.5)),size:fe(.08,.2),life:fe(.7,1.3),add:!0,color:n==="star"?16708551:16777215})}function au(n,e){let t=J.stage,i=J.life,s=wl.includes(n.stage)?n.stage:t,r=$v.includes(n.life)?n.life:i,o=["happy","worried","cheer","angry"].includes(n.mood)?n.mood:J.mood;if(J.stage=s,J.life=r,J.mood=r==="dead"?"happy":o,w.crt=0,w.crtOn=!1,e){r==="dead"&&(w.plant=1,w.deadAt=-10),Wr();return}i==="dead"&&r!=="dead"?(w.plant=Math.min(w.plant,.4),w.boot=1.9,Se.boot(),w.scaleV+=1.4,setTimeout(()=>Sn("star",14),1900)):r==="dead"&&i!=="dead"?(w.crtOn=!0,w.crt=1e-4,w.deadAt=w.t,Se.off(),setTimeout(()=>Se.sad(),900)):r==="ok"&&i!=="ok"?(w.charge=1.5,Se.charge(),setTimeout(()=>{Se.up(),Sn("star",16),Nl(4)},1500)):r!==i&&(r==="low"?Se.snore():r==="glitch"?Se.zap():r==="critical"&&(Se.zap(),setTimeout(()=>Se.zap(),180))),wl.indexOf(s)>wl.indexOf(t)&&(w.scaleV+=1.6,Sn("star",18),Se.up(),setTimeout(()=>Nl(3),300)),o==="cheer"&&r!=="dead"&&(Se.up(),Sn("star",10)),Wr()}function Nl(n){let e=new x;Mu.getWorldPosition(e),Fn()==="baby"&&ut.getWorldPosition(e),$l(e,n)}function Kp(n){let e=new x;ut.getWorldPosition(e);let t=st(256,128,(i,s,r)=>{i.font=`800 ${r*.56}px -apple-system, 'Helvetica Neue', Arial, sans-serif`,i.textAlign="center",i.textBaseline="middle",i.lineWidth=10,i.strokeStyle="rgba(4,20,14,0.85)",i.strokeText(n,s/2,r/2),i.fillStyle="#fbbf24",i.fillText(n,s/2,r/2)});Zr._plus=t,Et("_plus",e.add(new x(0,.7,.4)),{v:new x(0,.6,0),size:.34,aspect:2,life:1.6})}var U={name:null,t:0,dur:0,rightUpright:0,fired:{},lastBeat:-1},It=n=>(n=Vt(n,0,1),n*n*(3-2*n));var Tt=(n,e=.18,t=.2)=>n<e?It(n/e):n>1-t?It((1-n)/t):1;function eu(n,e,t=.36,i=.14){if(n<0)return{k:0,rising:!1,top:!1,n:-1};let s=Math.floor(n/e),r=n/e%1;return{k:r<t?It(r/t):r<t+i?1:1-It((r-t-i)/(1-t-i)),rising:r<t,top:r>=t&&r<t+i,n:s}}function Uo(n,e,t,i){let s=Vt((e-t)/(i-t),0,1),r=It(s/.12),o=Math.sin(s*Math.PI*9)*Math.max(0,1-s*1.6)*r;U.headY=o*.42,n.headZ+=o*.08,n.headX+=.06*r-.12*It((s-.6)/.3),U.effort=0,U.strain=0,U.face=s<.55?"strain":"phew",U.once("fling",s>.06)&&(Oi(4,1.5),Se.whoosh()),U.once("fling2",s>.22)&&Oi(3,1.2),U.once("ahh",s>.6)&&(Se.ahh(),ut.getWorldPosition(Ve),Et("glow",Ve.clone().add(new x(0,-.2,.62)),{v:new x(0,.25,.25),size:.18,grow:1.8,life:1.1,color:14870768}))}var fp=()=>-.8-.45*Mt.round-(J.wear.bag==="bumbag"?.35:0)-(J.wear.top&&Bi[J.wear.top]&&Bi[J.wear.top].puffy?.15:0),dp=n=>{if(!J._held)return n;let e={...n};return["lz","lx","lez","lex"].forEach(t=>delete e[t]),e},Qe=(n,e,t)=>{for(let i in e)typeof e[i]=="number"&&typeof n[i]=="number"&&(n[i]=nn(n[i],e[i],t))};var Ql={sip:{dur:3.2,pose:(n,e)=>{let t=Tt(n,.22,.22);Qe(e,{lz:-.14,lx:-1.55,lez:.44,lex:-.5,headX:.18,headZ:.08,lean:.03},t),U.headY=-.42*t,U.item={rz:-.2*t,rx:.12*t},U.face=n>.24&&n<.78?"sip":n>=.78?"content":null,n>.3&&n<.74&&U.beat(.13)&&Ux()},end:()=>{Sn("star",5),Se.ahh()}},flip:{dur:1.7,pose:(n,e)=>{let t=n<.16?It(n/.16):n<.24?1-It((n-.16)/.08):0;Qe(e,{lex:-1.25+.35*t,lx:-.2+.15*t},1);let i=Vt((n-.22)/.6,0,1);U.item={x:-.35*Math.sin(i*Math.PI),y:Math.sin(i*Math.PI)*.72,rx:i*Math.PI*8},w.lookTarget.set(-.4,.2+Math.sin(i*Math.PI)*.8),w.lastPointer=w.t,U.face=i>0&&i<1?"surprised":n>=.82?"squint":null,U.once("toss",n>.22)&&Se.coin(),U.once("catch",n>.82)&&(Se.coin(),w.bounceV+=.6)}},tug:{dur:1.9,pose:(n,e)=>{let t=Math.sin(n*Math.PI*3)*Tt(n,.1,.25);Qe(e,{lex:-1.25+.4*t,lx:-.2+.2*t},1),w.lookTarget.set(-.6,.9),w.lastPointer=w.t,U.face="sunny"}},wrist:{dur:2.6,pose:(n,e)=>{let t=Tt(n,.22,.22);if(Qe(e,{rz:.32,rx:-1.25,rez:-.9,rex:-.55,headX:.22,headZ:-.05},t),U.headY=.36*t,t>.5&&(w.lookTarget.set(.75,-.7),w.lastPointer=w.t),U.face=n>.25&&n<.8?J.wear.watch==="fitband"?"calm":"big":null,U.once("read",n>.35))if(J.wear.watch==="fitband"){let i=new x;Bt.wrist.getWorldPosition(i),Et("heart",i.add(new x(0,.1,.1)),{v:new x(0,.5,0),size:.12,life:1.2}),Kp(`${68+Math.floor(Math.random()*14)} bpm`),Se.beat()}else w.flash=.6,Se.bleep()}},stretch:{dur:2.8,pose:(n,e)=>{let t=Tt(n,.3,.3),i=!!J._held;Qe(e,i?{rz:2.2,rx:0,rez:.25,rex:0,headX:-.18,lean:0}:{lz:-2.2,lx:0,lez:-.25,lex:0,rz:2.2,rx:0,rez:.25,rex:0,headX:-.18},t),U.face=n>.2&&n<.75?"yawn":null,U.once("yawn",n>.2)&&Se.yawn()}},dance:{dur:4.4,pose:(n,e,t)=>{let i=Tt(n,.1,.12),s=Math.sin(t*9),r=!J._held;Qe(e,{rz:1.6+s*.5,rx:0,rez:.7-s*.5,rex:0,headZ:s*.12,lean:s*.05},i),r&&Qe(e,{lz:-1.6+s*.5,lx:0,lez:-.7-s*.5,lex:0},i),U.bob=Math.abs(s)*.06*i,U.sway=Math.sin(t*4.5)*.35*i,U.face="sunny",U.beat(.42)&&(ut.getWorldPosition(Ve),Et("note",Ve.clone().add(new x(fe(-.6,.6),.4,.3)),{v:new x(fe(-.2,.2),.6,0),size:.16,life:1.4,wob:.6,color:11006928}),Se.note())}},admire:{dur:2.2,pose:(n,e)=>{let t=Tt(n,.35,.2);J._held||Qe(e,{lz:-.95,lx:0,lez:1.25,lex:.15},t),Qe(e,{rz:.95,rx:0,rez:-1.25,rex:.15,headX:-.08},t),U.face="squint"}},pet:{dur:1.4,pose:(n,e,t)=>{let i=Tt(n,.15,.3),s=J._held?-1:1;Qe(e,{headZ:s*(.14+Math.sin(t*11)*.04),headX:.12},i),U.face="content",U.beat(.32)&&(ut.getWorldPosition(Ve),Et("heart",Ve.clone().add(new x(fe(-.4,.4),.55,.3)),{v:new x(0,.6,.1),size:.12,life:1.1,wob:.4}))}},scroll:{dur:3.4,pose:(n,e)=>{let t=Tt(n,.2,.2);Qe(e,{lz:-.12,lx:-1.15,lez:.6,lex:-.85,headX:.3,headZ:.04},t),U.headY=-.3*t,U.item={ry:Math.PI*t,rx:-.35*t,rz:.25*t},w.lookTarget.set(-.4,-.7),w.lastPointer=w.t,U.face=n>.2&&n<.62?"big":n>=.62&&n<.85?"squint":null;let i=Lt.get("phone");i&&i.userData.drawScreen&&U.beat(.08)&&i.userData.drawScreen(U.t*40),U.once("giggle",n>.62)&&Se.giggle()}},selfie:{dur:4.6,pose:(n,e,t)=>{let i=Tt(n,.14,.16),s=It((n-.6)/.12);Qe(e,{lz:-.6,lx:-2.39,lez:.08,lex:-.08,headX:-.1,headZ:-.1,rz:1.2,rx:-.3,rez:1.6,rex:-.25},i*(1-s)),Qe(e,{lz:-.3,lx:-1.3,lez:.35,lex:-.5,headX:.04,headZ:-.08},i*s),U.headY=-.32*i*(1-s),U.item={rx:-.3*i*(1-s),ry:(-2*(1-s)+Math.PI*s)*i},U.rightUpright=i*(1-s),oi(Bt,n>.1&&n<.6?"peace":"open");let r=Lt.get("phone");r&&r.userData.selfie&&U.beat(.06)&&r.userData.selfie(n<.5?"view":n<.56?"flash":"photo",t),U.face=n<.16?null:n<.48?"big":n<.6?"wink":n<.9?"heart":null,U.once("shutter",n>.5)&&Lx(),U.once("photo",n>.535)&&Dx(),U.once("giggle",n>.72)&&Se.giggle()},end:()=>{let n=Lt.get("phone");n&&(n.userData.took=!1,n.userData.drawScreen&&n.userData.drawScreen(0))}},munch:{dur:4.4,pose:(n,e)=>{let t=Tt(n,.14,.18),i=n<.64,s=It((n-.66)/.1)*t;Qe(e,{rz:.2,rx:-1.72,rez:-.5,rex:-.62,headX:.24,headZ:-.08},t*(i?1:0)),Qe(e,{rz:.42,rx:fp(),rez:-.7,rex:-.35,headX:.04},s),i&&(e.rex+=Math.sin(U.t*20)*.04*t),U.rightUpright=i?t:0,U.once("grab",n>.05)&&(oi(Bt,"pinch",.09,{dy:.035}),zs.scale.setScalar(1),zs.visible=!0);let r=Math.floor(U.t/.42);if(n>.24&&i&&U.once("bite"+r,!0)){Se.chomp(),zs.scale.multiplyScalar(.85),zs.getWorldPosition(Ve);for(let o=0;o<3;o++)Et("glow",Ve.clone(),{v:new x(fe(-.3,.3),fe(0,.3),fe(.1,.4)),g:1.6,size:.025,life:.7,color:16096779})}U.once("gone",n>.64)&&(zs.visible=!1,oi(Bt,"open")),U.once("burp",n>.84)&&(Se.burp(),w.puff=1,ut.getWorldPosition(Ve),Et("glow",Ve.clone().add(new x(0,-.1,.6)),{v:new x(0,.3,.2),size:.16,grow:1.6,life:1,color:14870768})),U.face=n<.2?"big":i?"kawaii":"stuffed"},cleanup:()=>{zs.visible&&(zs.visible=!1,oi(Bt,"open"))}},flex:{dur:2.4,pose:(n,e)=>{let t=Tt(n,.2,.25);Qe(e,dp({lz:-1.3,lx:-.25,lez:-1.75,lex:-.2,rz:1.3,rx:-.25,rez:1.75,rex:-.2,headX:-.06}),t),U.rightUpright=t,U.face=n>.18&&n<.86?"smirk":null,U.once("pow",n>.32)&&(Se.up(),Sn("star",8),w.bounceV+=.6)}},gym:{dur:9.4,pose:(n,e)=>{let t=Tt(n,.07,.1),i=U.t-.75,s=n>.075&&n<.7?1:0;U.once("kit",n>.05)&&Nr(!0,"gym");let r=1.2,o=eu(i,r),a=eu(i-r/2,r),l=It((n-.38)/.24),c=o.k*s,h=a.k*s,f=It((n-.7)/.04)*(1-It((n-.86)/.05)),u=It((n-.87)/.05)*t,d=1-Math.max(f,u),m=1.62-.16*Mt.buff;Qe(e,{lz:-.48,lx:-.12-.42*c,lez:.14,lex:-.2-m*c,rz:.48,rx:-.12-.42*h,rez:-.14,rex:-.2-m*h,headX:.02-.08*l*Math.max(c,h),headZ:(h-c)*.06},t*d),Qe(e,{lz:-.5,lx:.12,lez:.1,lex:0,rz:.5,rx:.12,rez:-.1,rex:0},f),Qe(e,{lz:-1.3,lx:-.25,lez:-1.75,lex:-.2,rz:1.3,rx:-.25,rez:1.75,rex:-.2,headX:-.06},u),U.rightUpright=0,U.freeHands=!0,U.bob=(-.015*(c+h)-.02*l*Math.max(c,h))*t,e.lean+=(h-c)*.04*l;let _=s&&(o.top&&o.n>=0||a.top&&a.n>=0);U.effort=s?.55+.45*l:0,U.strain=_?.4+.6*l:0,s&&i>0&&U.once("L"+o.n,o.top)&&(Se.lift(),o.n>1&&Oi(1+(l>.5?1:0))),s&&i>0&&U.once("R"+a.n,a.top)&&(Se.lift(),a.n>1&&l>.3&&Oi(1)),U.once("drop",n>.74)&&(Xr.forEach(p=>{p.visible=!1}),Se.thud(),w.bounceV-=.4),n>=.74&&n<.86?Uo(e,n,.74,.86):U.face=n<.075?"calm":s?_?"strain":l>.55?"puff":"focus":"smirk",U.once("pow",n>.9)&&(Se.up(),Sn("star",10),w.bounceV+=.7)},cleanup:()=>No()},bench:{dur:9.6,pose:(n,e)=>{let t=Tt(n,.1,.1);U.once("kit",n>.01)&&Nr(!0,"bench");let i=It((n-.06)/.08)*(1-It((n-.8)/.08));Object.assign(U,{freeHands:!0,tilt:-.95*i,legTilt:(-.5+.95*i)*t,floorY:Bo,headFree:!0,liftK:t,facing:-.5*t});let s=U.t-1.5,r=eu(s,1.45,.34,.16),o=n>.15&&n<.76?1:0,a=o?r.k:0,l=It((n-.42)/.24),c={lz:-1.05,lx:-.62,lez:0,lex:-.98,rz:1.05,rx:-.62,rez:0,rex:-.98},h={lz:-.3,lx:-1.32,lez:0,lex:-.02,rz:.3,rx:-1.32,rez:0,rex:-.02},f={};for(let d in c)f[d]=nn(c[d],h[d],a);Qe(e,{...f,headX:.3,headZ:0,lean:0},i),U.headY=0;let u=o&&r.top&&r.n>=0;U.effort=o?.6+.4*l:0,U.strain=u?.5+.5*l:o&&r.rising?.25:0,U.legKick=o?Math.sin(U.t*9)*.06*l:0,n>=.8&&n<.92?Uo(e,n,.8,.92):U.face=n<.12?null:n<.8?u||r.rising&&a>.45?"strain":l>.5?"puff":"focus":"smirk",o&&s>0&&U.once("rep"+r.n,r.top)&&(Se.lift(),r.n>=1&&Oi(1+(l>.5?1:0))),U.once("pow",n>.93)&&(Se.up(),Sn("star",8),w.bounceV+=.5)},cleanup:()=>No()},pilates:{dur:11.5,pose:(n,e,t)=>{let i=Tt(n,.08,.1);U.once("kit",n>.01)&&Nr(!0,"pilates");let s=0,r=0,o=-.75;if(n<.52){let a=Math.max(0,U.t-.8)*1.45,l=(1-Math.cos(a))/2,c=Math.sin(a)<0;s=nn(.3,-1.3,l)*It(n/.08),Qe(e,{lz:-.3,lx:-1.35,lez:.1,lex:-.1,rz:.3,rx:-1.35,rez:-.1,rex:-.1,headX:.22+.12*(1-l)},i),U.face=l>.6?"focus":c&&l<.5?"strain":"focus",U.strain=c&&l<.45?.6:0,U.effort=.6,U.headY=.35*It(-s)}else if(n<.84){s=-1.15,r=-.7;let a=Math.sin(t*16)*.16;Qe(e,{lz:-.22,lx:.22+a,lez:.05,lex:0,rz:.22,rx:.22+a,rez:-.05,rex:0,headX:.36},i),U.face=Math.floor(U.t/1.1)%2?"puff":"strain",U.strain=.55,U.effort=1,U.headY=.4,U.beat(.9)&&Oi(1)}else Qe(e,{lz:-1.15,rz:1.15,lez:.3,rez:-.3,headX:-.05},i),U.effort=0,U.strain=0,U.headY=0,n<.93?Uo(e,n,.84,.93):U.face="content";Object.assign(U,{freeHands:!0,tilt:s*i,legTilt:(-Math.PI/2-s+r)*i,floorY:.025,headFree:!1,liftK:i,facing:o*i}),U.once("breathe",n>.6)&&Se.puff()},cleanup:()=>No()},treadmill:{dur:8.6,pose:(n,e,t)=>{let i=Tt(n,.1,.12),s=Mt.round;U.once("hop",n>.005)&&(w.bounceV+=1.5),U.once("kit",n>.02)&&Nr(!0,"treadmill");let r=Vt(t-(U.lastT??t),0,.1);U.lastT=t;let o=i*(n<.76?1:1-.75*It((n-.76)/.08));U.step=(U.step||0)+12*(1-.3*s)*r*o;let a=Math.sin(U.step),l=It((n-.35)/.3);Object.assign(U,{freeHands:!0,facing:1*i,stepAmp:.6*o,tilt:.12*o}),U.bob=.105*i+Math.abs(a)*.03*o,Qe(e,{lz:-.4,lx:a*.75*o,lez:.15,lex:-1.3,rz:.4,rx:-a*.75*o,rez:-.15,rex:-1.3,headX:.06+.08*l,headZ:a*.04*o},i),Vs.userData.speed=1.6*o,U.effort=n<.8?.5+.5*l:0,U.strain=0,n>=.82&&n<.94?Uo(e,n,.82,.94):U.face=n<.12?null:n<.35?"focus":n<.82?Math.floor(U.t/1.6)%3===2?"puff":"pant":"content";let c=Math.floor(U.step/Math.PI);n>.08&&n<.92&&U.once("s"+c,!0)&&(Se.step(),c%5===4&&n<.8&&Oi(1+(l>.5?1:0)))},cleanup:()=>{Vs.userData.speed=1.6,No()}},jacks:{dur:6.4,pose:(n,e)=>{let t=Tt(n,.08,.12),i=n<.8?1:0;U.once("kit",n>.01)&&Nr(!0,"jacks"),U.freeHands=!0;let s=(1-Math.cos(U.t*Math.PI*2/.62))/2*t*i;Qe(e,{lz:-.38-1.22*s,lez:.2+.35*s,lx:0,lex:0,rz:.38+1.22*s,rez:-.2-.35*s,rx:0,rex:0,headX:-.04*s},t),U.legSpread=s;let r=Math.floor(U.t/.62),o=It((n-.3)/.3);i&&n>.05&&U.once("j"+r,!0)&&(w.bounceV+=.9*(1-.4*Mt.round),Se.step(),r%3===2&&Oi(1+(o>.6?1:0),1.1)),U.effort=i?.5+.5*o:0,n>=.8&&n<.93?Uo(e,n,.8,.93):U.face=n<.3?"kawaii":n<.55?"focus":n<.8?"pant":"content"},cleanup:()=>No()},belly:{dur:2.6,pose:(n,e,t)=>{let i=Tt(n,.2,.25),s=!!J._held,r=fp();Qe(e,{rz:.42,rx:r,rez:-.7+Math.sin(t*9)*.1,rex:-.35,headX:.12},i),s||Qe(e,{lz:-.42,lx:r,lez:.7-Math.sin(t*9)*.1,lex:-.35},i),U.face=n>.15&&n<.85?"stuffed":null,U.once("burp",n>.6)&&Math.random()<.6&&Se.burp()}},stomp:{dur:1.8,pose:(n,e,t)=>{let i=Tt(n,.1,.25);Qe(e,dp({lz:-.66,lx:.08,lez:.32,lex:-.12,rz:.66,rx:.08,rez:-.32,rex:-.12,headX:.12,headZ:Math.sin(t*14)*.05}),i),U.face="angry",U.once("hop",n>.12)&&(w.bounceV+=1.2),U.once("thud",n>.42)&&(Se.thud(),Se.grr(),ut.getWorldPosition(Ve),[-1,1].forEach(s=>{for(let r=0;r<3;r++)Et("glow",Ve.clone().add(new x(s*.62,.3,0)),{v:new x(s*fe(.2,.5),fe(.4,.8),0),size:.13,grow:1.5,life:1,color:14870768})}))}},buzz:{dur:1.8,pose:(n,e,t)=>{let i=Tt(n,.1,.2);Qe(e,{headZ:Math.sin(t*38)*.06,headX:-.04},i),Rt.position.x+=Math.sin(t*70)*.012*i,w.lookTarget.set(Math.sin(t*9)*.8,.1),w.lastPointer=w.t,U.face="buzzed",U.once("zip",n>.1)&&Ke(880,.25,{type:"square",vol:.025,slide:1.6})}},swat:{dur:1.6,pose:(n,e)=>{let t=Tt(n,.15,.3),i=Math.sin(Vt(n/.5,0,1)*Math.PI);if(Qe(e,{rz:1.5+i*.4,rx:-.3,rez:.5+i*.8,rex:0,headZ:-.06},t),U.face=n<.4?"worried":"squint",U.once("hit",n>.3)){let s=jp.find(r=>r.s.visible);s&&(s.pop=1.4,Se.ding(),Et("spark",s.s.position.clone(),{size:.12,life:.4,add:!0}))}}},lick:{dur:3,pose:(n,e,t)=>{let i=Tt(n,.22,.22);Qe(e,{lz:-.14,lx:-1.56,lez:.44,lex:-.52,headX:.16,headZ:.06},i),U.headY=-.4*i,U.item={rz:-.3*i},U.face=n>.24&&n<.8?"tongue":n>=.8?"content":null;let s=Lt.get("icecream");s&&s.userData.scoops.forEach((r,o)=>{r.scale.x=r.scale.z=1+Math.max(0,Math.sin(t*9+o))*.06*i}),n>.3&&n<.76&&U.beat(.35)&&Se.slurp()}},shake:{dur:2,pose:(n,e,t)=>{let i=Tt(n,.15,.25),s=Math.sin(t*28)*i;if(Qe(e,{lez:.08+.25*s,lex:-1.1+.12*s,lx:-.35,headZ:-.12*i},1),U.item={rz:.3*s},w.lookTarget.set(-.5,-.3),w.lastPointer=w.t,U.face=n>.15&&n<.7?"big":n>=.7?"money":null,n>.15&&n<.7&&U.beat(.11)&&Se.coin(),U.once("pop",n>.72)){let r=Lt.get("piggy");r&&(r.getWorldPosition(Ve),$l(Ve.clone().add(new x(0,.1,0)),1,.5))}}},read:{dur:3.4,pose:(n,e)=>{let t=Tt(n,.2,.2);Qe(e,{lz:-.2,lx:-1.2,lez:.5,lex:-.7,headX:.25},t),U.headY=-.25*t,U.item={rx:-.25*t};let i=Lt.get("receipt");i&&(i.userData.strip.scale.y=1+.6*It((n-.1)/.4)*t),w.lookTarget.set(-.35+Math.sin(n*30)*.12,-.7+n*.3),w.lastPointer=w.t,U.face=n>.2&&n<.55?"big":n>=.55&&n<.72?"surprised":n>=.72?"content":null}},sit:{dur:7,pose:(n,e,t)=>{let i=Tt(n,.14,.14);U.bob=-.17*i,U.legX=-1.35*i,Qe(e,{lez:.3,lex:-.2,rez:-.3,rex:-.2},J._held?0:i),Qe(e,{lz:J._held?e.lz:-.62,rz:.62,lean:Math.sin(t*.9)*.03,headX:.04+Math.sin(t*.5)*.04},i),U.face=n>.2&&n<.85?"calm":null,U.once("plop",n>.13)&&(Se.step(),w.bounceV+=.3)}},nod:{dur:3.4,pose:(n,e)=>{let t=It(n/.7)*(n<.72?1:0),i=n>=.72?Tt((n-.72)/.28,.1,.5):0,s=!!J._held;Qe(e,{headX:(s?.34:.45)*t-.12*i,headZ:.12*t,lean:.04*t},1),s&&Qe(e,{lz:-.66,lx:.08,lez:.1,lex:-.55},t),U.face=n<.72?"sleepy":"surprised",U.once("jolt",n>.72)&&(w.bounceV+=1,Se.bleep()),n<.7&&U.beat(1.1)&&(ut.getWorldPosition(Ve),Et("z",Ve.clone().add(new x(.55,.45,.1)),{v:new x(.12,.35,0),size:.16,life:1.8,grow:.4,wob:.3}))}},hello:{dur:1.8,pose:(n,e,t)=>{let i=Tt(n,.15,.25);Qe(e,{rz:1.4,rx:0,rez:1.25+Math.sin(t*16)*.35,rex:0,headZ:-.08},i),U.face="sunny",U.once("hop",n>.1)&&(w.bounceV+=1.3,Se.boop())}},walk:{dur:6,pose:(n,e,t)=>{let i=Mt.round,s=Mt.jitter,r=Mt.buff,o=Tt(n,.1,.14),a=i>.45&&n>.42&&n<.6,l=i>.45?(n<.42?n:n<.6?.42:n-.18)/.82:n,c=Math.sin(l*Math.PI*2)*.5*(1-.3*i),h=Math.cos(l*Math.PI*2),f=10*(1-.42*i)*(1+.55*s);U.walkX=c*o,U.facing=a?0:Math.atan2(h,.35)*.9*o*(h===0?0:1);let u=Vt(t-(U.lastT??t),0,.1);U.lastT=t,a||(U.step=(U.step||0)+f*u);let d=U.step,m=a?0:(.42*(1-.38*i)+.08*r)*o;U.stepAmp=m;let _=Math.sin(d);e.lean+=_*(.035+.13*i)*o*(a?0:1),U.bob=-Math.abs(_)*(.012+.04*i)*o*(a?0:1)+(s>.3?Math.abs(Math.sin(d*2))*.02*s*o:0);let p=.32*i;Qe(e,{lz:-.38-p+_*.25*(1-.5*i),rz:.38+p+_*.25*(1-.5*i)},J._held?0:o),J._held||Qe(e,{lx:_*(.45+.2*r)*(1-.4*i)},o),Qe(e,{rx:-_*(.45+.2*r)*(1-.4*i),headX:-.07*r+.08*i},o),a?(Qe(e,{headX:.18,rz:.42,rx:-.75,rez:-.7,rex:-.35},o),U.face="pant",U.once("puff",!0)&&(Se.puff(),Oi())):U.face=s>.5?"buzzed":r>.5?"smirk":null;let g=Math.floor(d/Math.PI);!a&&U.once("step"+g,!0)&&(i>.35?Se.thudStep():Se.step(),i>.5&&(w.bounceV-=.15))}}};J.body={round:0,jitter:0,bags:0,pings:0,party:0,buff:0};var Mt={round:0,jitter:0,party:0,buff:0};function lu(n,e){if(!n||typeof n!="object")return;let t=(i,s=1)=>typeof i=="number"&&Number.isFinite(i)?Vt(i,0,s):0;J.body={round:t(n.round),jitter:t(n.jitter),bags:Math.round(t(n.bags,3)),pings:Math.round(t(n.pings,5)),party:t(n.party),buff:t(n.buff)},e&&Object.assign(Mt,{round:J.body.round,jitter:J.body.jitter,party:J.body.party,buff:J.body.buff})}var xx=se(_t),bx=[[.62,.58,-.45],[-.6,.66,.4],[.94,-.14,-.9]],Mx=bx.map(([n,e,t],i)=>{let s=se(xx,n,0,e);s.rotation.y=t;let r=["#f472b6","#fbbf24","#60a5fa"][i],o=ne(r,{roughness:.85,clearcoat:0}),a=F(new Ze(.22,.26,.11,2,.012),o,s,"item");a.position.y=.13;let l=F(new Ze(.225,.03,.115,2,.008),ne(jl(r,"#000000",.18),{roughness:.8}),s,"item");return l.position.y=.25,F(new Kt(.055,.008,6,20,Math.PI),ne("#f8fafc",{roughness:.9}),s,"item").position.set(0,.26,0),as(s,.1,{bg:"#ffffff",fg:r,dot:"#22c55e",size:.78}).position.set(0,.13,.0565),s.scale.setScalar(.001),s.visible=!1,s}),Ex=st(128,128,(n,e)=>{n.fillStyle="#ef4444",n.beginPath(),n.arc(e/2,e/2,e*.42,0,7),n.fill(),n.fillStyle="#ffffff",n.beginPath(),n.moveTo(e*.32,e*.62),n.quadraticCurveTo(e*.32,e*.3,e/2,e*.3),n.quadraticCurveTo(e*.68,e*.3,e*.68,e*.62),n.lineTo(e*.74,e*.68),n.lineTo(e*.26,e*.68),n.closePath(),n.fill(),n.beginPath(),n.arc(e/2,e*.74,e*.06,0,7),n.fill()}),Au=se(gt,0,.36,Gs(Tn,ln,0,.36-ai)-.004);Au.visible=!1;var $p=F(new it(.024,16,12),Le.shade,Au,"body");$p.scale.set(1,1.3,.35);var jp=Array.from({length:5},(n,e)=>{let t=new Rs(new As({map:Ex,transparent:!0,depthWrite:!1}));return t.userData.noHit=!0,t.scale.setScalar(.001),t.visible=!1,_t.add(t),{s:t,pop:0,k:0,ph:e*1.7}});function Sx(){let n=se(null),e=ne("#334155",{roughness:.35,metalness:.6});return F(new He(.018,.018,.29,12),Le.silver,n,"item"),[-1,1].forEach(t=>{let i=F(new He(.056,.056,.04,24),e,n,"item");i.position.y=t*.132}),n.visible=!1,n}var Xr=[cn,Bt].map(n=>{let e=Sx();return e.rotation.x=Math.PI/2,n.holdFix.add(e),e}),Il=(()=>{let n=se(null);return n.visible=!1,n})();zp.add(Il);var pp="";function mp(n){let e=Tu(Fn());if(n&&pp!==e.key){Il.clear();let t=os(e,{yb:()=>e.screenTop+.02,yt:()=>e.screenTop+.1,off:.03,m:4}),i=F(t.geo,ne("#ef4444",{roughness:.9,clearcoat:0,side:dt}),Il,"item");i.position.y=-e.half[1],pp=e.key}Il.visible=n}var zs=(()=>{let n=se(null),e=ne("#f59e0b",{roughness:.55}),t=F(new He(.068,.062,.03,24),e,n,"item");t.position.y=-.04;let i=F(new He(.072,.072,.026,24),ne("#78350f",{roughness:.8}),n,"item");i.position.y=-.013;let s=F(new Gn(.11,.006,.11),ne("#facc15",{roughness:.5}),n,"item");s.position.y=.003,s.rotation.y=.4;let r=F(new He(.076,.07,.008,18),ne("#22c55e",{roughness:.6}),n,"item");r.position.y=.011;let o=Gp(.07,.05,.07,e,n);o.position.y=.015;for(let a=0;a<7;a++){let l=a/7*Math.PI*2,c=F(new it(.005,6,4),ne("#fef3c7"),n,"item");c.position.set(Math.cos(l)*.035,.055,Math.sin(l)*.035),c.scale.set(1.6,.6,1)}return n.visible=!1,Bt.holdFix.add(n),n})(),El=new x;function gp(n){n.updateWorldMatrix(!0,!1);let e=n.geometry.attributes.position,t=9;for(let i=0;i<e.count;i+=3)El.fromBufferAttribute(e,i).applyMatrix4(n.matrixWorld),Rt.worldToLocal(El),El.y<t&&(t=El.y);return t}function Tx(n,e,t){let i=gt.scale.y,s=gt.scale.z,r=Math.cos(n),o=Math.sin(n),a=ln*Math.min(i,s),l=Tn[1]*i,c=Tn[2]*s,h=Fi+(ai*i-Fi)*r-((l-a)*Math.abs(r)+(c-a)*Math.abs(o)+a),f=n+Zn.rotation.x,u=Math.cos(f),d=Math.sin(f),m=Zn.position.y-Fi,p=Fi+m*r+ut.position.y*u-((xi[1]-Kn)*Math.abs(u)+(xi[2]-Kn)*Math.abs(d)+Kn);return t?Math.max(e-h,.01-p):e-Math.min(h,p)}var fs=se(Rt),Bo=.17,Qp=ne("#111827",{roughness:.7}),cu=ne("#334155",{roughness:.4,metalness:.5}),Ru=(()=>{let n=se(fs);return F(new Ze(.5,.07,.56,3,.03),Qp,n,"item").position.set(0,Bo-.035,-.24),[[-.16,-.02],[.16,-.02],[-.16,-.46],[.16,-.46]].forEach(([s,r])=>{F(new He(.02,.02,Bo-.07,10),cu,n,"item").position.set(s,(Bo-.07)/2,r)}),F(new Ze(.46,.03,.06,2,.012),cu,n,"item").position.set(0,.015,-.46),as(n,.06,{bg:"#22c55e",size:.8}).position.set(0,Bo-.035,.041),n.visible=!1,n})(),Ol=(()=>{let n=se(On),e=F(new Ze(.5,.48,.07,3,.03),Qp,n,"item");return e.position.z=-.035,F(new He(.018,.018,.4,10),cu,n,"item").position.set(0,-.06,-.09),n.visible=!1,n})(),qo=(()=>{let n=se(fs),e=ne("#1f2937",{roughness:.35,metalness:.6}),t=F(new He(.016,.016,1,12),Le.silver,n,"item");t.rotation.z=Math.PI/2;let i=[-1,1].map(s=>{let r=se(n);return[0,.05].forEach((o,a)=>{let l=F(new He(a?.11:.15,a?.11:.15,.04,28),e,r,"item");l.rotation.z=Math.PI/2,l.position.x=s*o}),r});return n.userData.fit=(s,r)=>{let o=s.distanceTo(r);n.position.copy(s).add(r).multiplyScalar(.5),t.scale.y=o+.5,i[0].position.x=-(o/2+.12),i[1].position.x=o/2+.12,n.quaternion.setFromUnitVectors(new x(1,0,0),r.clone().sub(s).normalize())},n.visible=!1,n})(),Cu=(()=>{let n=se(fs);F(new Ze(1,.025,2.1,2,.012),ne("#a78bfa",{roughness:.9,clearcoat:0}),n,"item").position.set(0,.0125,-.55);let t=as(n,.16,{fg:"#ffffff",dot:"#22c55e",size:.85});return t.rotation.x=-Math.PI/2,t.position.set(0,.026,.38),n.visible=!1,n})(),Vs=(()=>{let n=se(fs),e=ne("#334155",{roughness:.4,metalness:.4}),t=st(64,256,(l,c,h)=>{l.fillStyle="#111827",l.fillRect(0,0,c,h),l.fillStyle="#1f2937";for(let f=0;f<h;f+=16)l.fillRect(0,f,c,6)},{repeat:[1,4]});F(new Ze(.86,.1,1.5,3,.04),e,n,"item").position.set(0,.05,.05);let s=F(new mn(.7,1.4),new Xn({map:t,roughness:.9}),n,"item");s.rotation.x=-Math.PI/2,s.position.set(0,.102,.05),[-1,1].forEach(l=>{tn([new x(l*.4,.1,.66),new x(l*.43,.75,.74),new x(l*.86,.78,.5),new x(l*.88,.78,.15)],.022,Le.silver,n,!1,30)});let r=st(256,128,(l,c,h)=>{l.fillStyle="#0b1220",l.fillRect(0,0,c,h),ki(l,46,h/2,64,{}),l.fillStyle="#34d399",l.font="700 40px -apple-system, Arial",l.fillText("2.4 km",92,64),l.fillStyle="#94a3b8",l.font="600 24px -apple-system, Arial",l.fillText("keep going!",92,98)}),o=F(new Ze(.5,.2,.08,3,.03),e,n,"item");o.position.set(0,.62,.8),o.rotation.x=.5;let a=new tt(new mn(.42,.16),new Xt({map:r}));return a.position.set(0,.62+.02,.8-.048),a.rotation.set(.5,Math.PI,0),a.userData.part="item",n.add(a),Ni(n,(l,c)=>{n.visible&&(t.offset.y-=(c||.016)*(n.userData.speed??1.6))}),n.userData.base=new x(1.22,1,1.12),n.scale.copy(n.userData.base),n.visible=!1,n})();Ru.name="bench";Ol.name="backrest";qo.name="barbell";Cu.name="mat";Vs.name="treadmill";Xr.forEach((n,e)=>{n.name="dumbbell"+e});var zl={gym:[],bench:[Ru,Ol,qo],pilates:[Cu],treadmill:[Vs],jacks:[]},Br=(()=>{let n=kp(512,256,16,{seed:5,fade:.12,speed:1.2,repeat:[3,1]}),e=st(4,128,(i,s,r)=>{let o=i.createLinearGradient(0,0,0,r);o.addColorStop(0,"#000"),o.addColorStop(.12,"#fff"),o.addColorStop(.7,"#aaa"),o.addColorStop(1,"#000"),i.fillStyle=o,i.fillRect(0,0,s,r)}),t=new tt(new He(.98,1.08,1.7,64,1,!0,.7,Math.PI*2-1.4),new Xt({map:n.tex,alphaMap:e,color:"#4ade80",transparent:!0,opacity:.75,blending:pi,depthWrite:!1,side:dt}));return t.position.y=.85,t.userData.noHit=!0,t.userData.glow=!0,t.castShadow=!1,t.visible=!1,Rt.add(t),t.userData.step=n.step,t})();var wx=new bt,Ax=new bt,Rx=new bt;function Cx(n,e){let t=J.life,i=t!=="dead",s=Fn(),r=s==="baby",o=J.body;Mt.round=wt(Mt.round,i?o.round:o.round*.6,1.4,n),Mt.jitter=wt(Mt.jitter,i&&t==="ok"?o.jitter:0,2,n),Mt.party=wt(Mt.party,i&&t==="ok"?o.party:0,2,n),Mt.buff=wt(Mt.buff,o.buff,1.4,n);let a=Mt.round,l=w.puff||0,c=1+Vt(-w.bounceV*.012,-.03,.05)*a,h=(1+.72*a+.06*l)*c,f=1+.86*a+.1*l;r||gt.scale.set(h,gt.scale.y*(1+.1*a),f);let u=At.visible?At.scale.x:1,d=(.45+.31*a+.025*l)*u+.05*Mt.buff;cn.g.position.x=-d,Bt.g.position.x=d,w.legSpread=wt(w.legSpread||0,U.legSpread||0,14,n),Ip.forEach((b,I)=>{let A=I?1:-1;b.position.x=A*(.14+.13*a+.15*w.legSpread),b.rotation.z=A*.32*w.legSpread,b.scale.set(1+.5*a,1-.14*a,1+.4*a),b.rotation.y=A*.32*a}),Au.visible=!r&&a>.2&&!At.visible,$p.scale.setScalar(Vt((a-.2)*2,.001,1));let m=new x(gt.scale.x*Bs.scale.x,gt.scale.y*Bs.scale.y,gt.scale.z*Bs.scale.z),_=1+.12*a,p=J.wear.neck&&Lt.get(J.wear.neck);if(p&&p.visible){let b=A=>A.isMesh&&(A.geometry.type==="TorusGeometry"||A.geometry.type==="TubeGeometry");(p.position.z>.15?[p]:p.children.filter(A=>!b(A))).forEach(A=>{A.userData.base||(A.updateMatrix(),A.userData.base={p:A.position.clone(),q:A.quaternion.clone(),s:A.scale.clone()},A.matrixAutoUpdate=!1);let T=A.userData.base,z=T.p.z;if(T.p.z>.15&&p!==A){let E=Gs(Tn,ln,T.p.x*Bs.scale.x,T.p.y-ai);z=E+(T.p.z-E)/m.z}else if(p===A){let E=Gs(Tn,ln,T.p.x,T.p.y-ai);z=E+(T.p.z-E)/m.z}A.matrix.makeTranslation(T.p.x,T.p.y,z).multiply(wx.makeScale(1/m.x,1/m.y,1/m.z)).multiply(Rx.makeRotationFromQuaternion(T.q)).multiply(Ax.makeScale(T.s.x*_,T.s.y*_,T.s.z*_)),A.matrixWorldNeedsUpdate=!0})}["puffer_collar"].forEach(b=>{let I=Lt.get(b);if(!I||!I.visible)return;I.userData.baseScale||(I.userData.baseScale=I.scale.clone());let A=I.userData.baseScale,T=1+.3*a;I.scale.set(A.x*T/gt.scale.x,A.y,A.z*T/gt.scale.z)});let g=!r&&At.visible&&Bi[J.wear.top]?J.wear.top:null;if(g){let b=Math.round(gt.scale.x/gt.scale.y*5)/5;b!==At.userData.aspect&&(At.userData.aspect=b,At.material=Hp("t:"+g,Bi[g],b))}let M=(1+.6*Mt.buff)*(1+.28*a);[cn,Bt].forEach(b=>{let I=J._armK||{k:1,k2:1};b.upper.scale.set(I.k*M,1,I.k*M);let A=(1+.32*Mt.buff)*(1+.22*a);b.fore.scale.set(I.k2*A,1,I.k2*A)});{let b=J._armK||{k:1,k2:1},I=b.k2*(1+.32*Mt.buff)*(1+.22*a);Xr.forEach(T=>T.scale.set(1,1+.9*(I-1),1));let A=J.wear.watch&&Lt.get(J.wear.watch);A&&A.scale.set(I,1,I)}let y=Mt.jitter;if(y>.01&&(Rt.position.x+=Math.sin(e*57)*.008*y,Zn.rotation.z+=Math.sin(e*43)*.022*y,i&&e>(w.nextZap||0)&&(w.nextZap=e+fe(1.2,2.6)/Math.max(.3,y),Et("spark",Ve.clone().add(new x(fe(-.5,.5),.75*w.scale,fe(0,.3))),{v:new x(fe(-.4,.4),.5,0),size:.09,life:.4,add:!0}))),Mx.forEach((b,I)=>{let A=i&&I<o.bags&&!w.kit,T=wt(b.scale.x,A?1:.001,6,n);b.scale.setScalar(T),b.visible=T>.01}),ut.getWorldPosition(Ve),jp.forEach((b,I)=>{let A=i&&I<o.pings;if(b.k=wt(b.k,A?1:0,5,n),b.s.visible=b.k>.02,!b.s.visible)return;let T=Math.max(1,o.pings),z=e*.55+I/T*Math.PI*2;A&&Math.random()<n*.12&&(b.pop=1,I===0&&Se.ding()),b.pop=Math.max(0,b.pop-n*3),b.s.position.set(Ve.x+Math.cos(z)*.98*w.scale,Ve.y+(.38+Math.sin(e*2.2+b.ph)*.06)*w.scale,Ve.z+Math.sin(z)*.62*w.scale+.05),b.s.scale.setScalar((.22+b.pop*.09+Math.sin(e*9+b.ph)*.006)*b.k*w.scale)}),Mt.party>.3&&i&&e>(w.nextConfetti||0)){w.nextConfetti=e+fe(4,7);for(let b=0;b<10;b++)Et("glow",Ve.clone().add(new x(fe(-.6,.6),.9,fe(0,.4))),{v:new x(fe(-.3,.3),fe(-.2,.3),fe(-.1,.2)),g:.8,size:.05,life:1.6,add:!0,color:new me().setHSL(Math.random(),.9,.6).getHex()})}if(J.mood==="angry"&&i&&t==="ok"&&e>(w.nextSteam2||0)){w.nextSteam2=e+.45;let b=Math.random()<.5?-1:1;Et("glow",Ve.clone().add(new x(b*.62*w.scale,.3*w.scale,0)),{v:new x(b*.25,.5,0),size:.12,grow:1.4,life:.9,color:14870768,wob:.2})}if(w.puff=Math.max(0,l-n*.6),qo.visible){let b=new x,I=new x;cn.holdIn.getWorldPosition(b),Bt.holdIn.getWorldPosition(I),fs.worldToLocal(b),fs.worldToLocal(I),qo.userData.fit(b,I)}}var e0={tilt:0,legTilt:0,floorY:null,headFree:!1,freeHands:!1,legSpread:0,liftK:1,effort:0,strain:0,legKick:0},hu={sip:"drink",flip:"coin",tug:"balloon",scroll:"phone",selfie:"phone",lick:"icecream",shake:"piggy",read:"receipt"};function En(n,e){let t=Ql[n];return!t||hu[n]&&!(J._held&&Mi[J._held]&&Mi[J._held].kind===hu[n])||U.name&&!e?!1:(U.name&&t0(!0),Object.assign(U,{name:n,t:0,dur:t.dur,face:null,headY:null,item:null,rightUpright:0,bob:0,sway:0,walkX:0,facing:0,step:0,stepAmp:0,legX:0,fired:{},lastBeat:-1,lastT:void 0,...e0}),!0)}function t0(n){let e=Ql[U.name];e&&e.end&&!n&&e.end(),e&&e.cleanup&&e.cleanup(),Object.assign(U,{name:null,face:null,headY:null,item:null,rightUpright:0,bob:0,sway:0,walkX:0,facing:0,stepAmp:0,legX:0,...e0}),oi(Bt,"open")}U.once=(n,e)=>!e||U.fired[n]?!1:(U.fired[n]=!0,!0);U.beat=n=>{let e=Math.floor(U.t/n);return e===U.lastBeat?!1:(U.lastBeat=e,!0)};function Px(n,e){U.name&&Ql[U.name].pose(Vt(U.t/U.dur,0,1),n,e)}function yp(){let n=new Date().getHours(),t=n>=22||n<6?["nod","nod","stretch","sit"]:["stretch","walk","dance","sit"],i=J._held&&Mi[J._held]?Mi[J._held].kind:null;i&&t.push(...Array(3).fill({drink:"sip",coin:"flip",balloon:"tug",phone:"scroll",icecream:"lick",piggy:"shake",receipt:"read"}[i]).filter(Boolean)),i==="phone"&&t.push("selfie","selfie"),J.wear.watch&&t.push("wrist","wrist");let s=J.body||{};return s.round>.3&&t.push("belly","belly","munch"),s.party>.3&&t.push("dance","dance"),s.jitter>.3&&t.push("buzz","buzz"),s.pings>0&&t.push("swat"),s.buff>.3&&t.push("flex","flex"),t}function Nr(n,e="gym"){let t=J._held&&Lt.get(J._held);if(Object.values(zl).flat().forEach(i=>{i.visible=!1}),n){t&&(t.visible=!1),["hat","back","bag"].forEach(s=>{let r=J.wear[s],o=r&&Lt.get(wu(s,r));o&&(o.visible=!1)}),J._hover=!1,Gr.visible=Fn()!=="kid",Br.visible=!1;let i=e==="pilates"||e==="jacks"?"open":"fist";oi(cn,i),oi(Bt,i),Xr.forEach(s=>{s.visible=e==="gym"}),(zl[e]||[]).forEach(s=>{s.visible=!0,s.userData.pop=s.parent===fs&&s!==qo?0:1}),mp(!0),w.kit=e}else Xr.forEach(i=>{i.visible=!1}),mp(!1),w.kit=null,Wr()}var No=()=>{w.kit&&Nr(!1)};function Oi(n=2,e=1){if(J.life!=="ok")return;let t=new x;ut.getWorldPosition(t);for(let i=0;i<n;i++){let s=Math.random()<.5?-1:1,r=Math.random()<.3;Ve.set(r?fe(-.4,.4):s*.64,r?.5:fe(.05,.38),fe(.05,.4)),ut.localToWorld(Ve);let o=Ve.clone().sub(t).setY(0).normalize();Et("drop",Ve.clone(),{v:o.multiplyScalar(fe(.5,.9)*e).add(new x(0,fe(.6,1.1)*e,fe(0,.3))),g:4.2,size:fe(.055,.075)*w.scale,life:1.6,aspect:.66,align:!0,splash:!0})}}function Ix(){let n=Math.random()<.5?-1:1;Ve.set(n*.66,fe(-.15,.3),fe(-.1,.35)),ut.localToWorld(Ve),Et("drop",Ve.clone(),{v:new x(n*.08,-.15,.04),g:3.2,size:fe(.045,.06)*w.scale,life:1.5,aspect:.66,align:!0,splash:!0})}var Pu=new Ds(16777215,0,2.6,2);_t.add(Pu);function Lx(){let n=Lt.get("phone");if(!n)return;n.getWorldPosition(Ve),Pu.position.copy(Ve),w.camFlash=1,Se.shutter(),Et("glow",Ve.clone(),{size:.9,life:.28,add:!0,color:16777215});for(let t=0;t<6;t++)Et("spark",Ve.clone(),{v:new x(fe(-.6,.6),fe(-.3,.6),fe(0,.5)),size:.06,life:.45,add:!0,drag:3});let e=document.createElement("canvas");e.width=192,e.height=130,Ko(e.getContext("2d"),192,130,{expr:"wink",col:Vr(),glow:.9,t:w.t}),Zr._photo=st(220,260,(t,i,s)=>{t.fillStyle="#f8fafc",an(t,0,0,i,s,10),t.fill();let r=t.createLinearGradient(0,14,0,196);r.addColorStop(0,"#38bdf8"),r.addColorStop(1,"#a78bfa"),t.fillStyle=r,t.fillRect(14,14,i-28,182),t.fillStyle="#e2e8f0",an(t,40,44,i-80,120,40),t.fill(),t.drawImage(e,50,62,i-100,82),t.fillStyle="#0f172a",t.font="700 22px -apple-system, Arial",t.textAlign="center",t.fillText("me + my stash",i/2,232)})}function Dx(){let n=Lt.get("phone");!n||!Zr._photo||(n.getWorldPosition(Ve),Et("_photo",Ve.clone().add(new x(0,.1,.1)),{v:new x(.12,.42,.2),size:.34,aspect:220/260,life:2.2,drag:1.2,wob:.12}))}function Ux(){let n=J._held&&Lt.get(J._held);n&&(n.getWorldPosition(Ve),Et("glow",Ve.clone().add(new x(fe(-.03,.03),.16,.02)),{v:new x(0,.25,0),size:.03,life:.6,add:!0,color:16777215}),Se.slurp())}var Fl=new al,kl=new $,Or=null,Rn=null;$n.addEventListener("pointerdown",n=>{Or={x:n.clientX,y:n.clientY,t:performance.now()},Yp(),Zp(n);let e=Nx(n);Rn=e&&e.part==="head"&&J.life==="ok"?{x:n.clientX,y:n.clientY,dist:0}:null,Rn&&(zt.enabled=!1)});$n.addEventListener("pointermove",n=>{Zp(n),Rn&&(Rn.dist+=Math.hypot(n.clientX-Rn.x,n.clientY-Rn.y),Rn.x=n.clientX,Rn.y=n.clientY,Rn.dist>60&&(Rn.dist=0,U.name!=="pet"?(En("pet",!0),Se.purr(),Yr("tap",{part:"pat"})):U.t=Math.min(U.t,.4)))});var n0=n=>{Or&&!(Rn!=null&&Rn.dist)&&Math.hypot(n.clientX-Or.x,n.clientY-Or.y)<10&&performance.now()-Or.t<450&&Ox(n),Or=null,Rn=null,zt.enabled=!0};$n.addEventListener("pointerup",n0);$n.addEventListener("pointercancel",n0);function Nx(n){let e=$n.getBoundingClientRect();kl.set((n.clientX-e.left)/e.width*2-1,-((n.clientY-e.top)/e.height)*2+1),Fl.setFromCamera(kl,$t);let t=Fl.intersectObject(Rt,!0).filter(r=>!r.object.userData.noHit&&!r.object.isSprite&&!r.object.isLine&&Hi(r.object));if(!t.length)return null;let i=t[0].object,s=null;for(;i&&!s;)s=i.userData.part,i=i.parent;return{part:s||"body",point:t[0].point,object:t[0].object}}function Hi(n){for(;n;){if(!n.visible)return!1;n=n.parent}return!0}function Ox(n){let e=$n.getBoundingClientRect();kl.set((n.clientX-e.left)/e.width*2-1,-((n.clientY-e.top)/e.height)*2+1),Fl.setFromCamera(kl,$t);let t=Fl.intersectObject(Rt,!0).filter(r=>!r.object.userData.noHit&&!r.object.isSprite&&!r.object.isLine&&Hi(r.object));if(!t.length)return;let i=t[0].object,s=null;for(;i&&!s;)s=i.userData.part,i=i.parent;zx(s||"body",t[0].point)}function zx(n,e){let t=J.life;Yr("tap",{part:n});let i=w.t;if(w.taps=w.taps.filter(r=>i-r<2.2),w.taps.push(i),t==="dead"){w.plantWiggle=1,Ke(220,.4,{vol:.05,slide:.8});return}if(w.taps.length>=5&&t!=="critical"){w.taps=[],w.spin=1,w.dizzy=1.8,Se.whoosh(),setTimeout(()=>Se.giggle(),500);return}if(t==="critical"){i0(10),Se.zap(),w.bounceV+=.6;return}if(t==="glitch"){w.glitchJit=fe(-.2,.2),Se.zap();return}if(t==="low"){w.squint=.6,Se.snore();return}if(n==="antenna"){w.flash=1,Se.bleep(),Sn("star",6);return}if(n==="slot"||n==="body"&&e.y<.9){let r=new x;Mu.getWorldPosition(r),$l(r,1,.6),Et("plus",r.clone().add(new x(0,.15,.2)),{v:new x(0,.7,0),size:.24,aspect:2,life:1.1}),Se.coin(),w.bounceV+=.9;return}if(n==="arm"){if(J.wear.watch&&e.x>0&&En("wrist",!0))return;w.wave=1.2,Se.giggle();return}if(n==="item"){let r=J._held&&Mi[J._held]?Mi[J._held].kind:null,o={drink:"sip",coin:"flip",balloon:"tug",phone:"selfie",icecream:"lick",piggy:"shake",receipt:"read"}[r];if(r==="phone"&&(o=(w.phoneTaps=(w.phoneTaps||0)+1)%2?"selfie":"scroll"),o&&Fx(e)&&En(o,!0))return;w.bounceV+=.8,Se.pick(),Sn("star",5);return}if(n==="plant"){w.bounceV+=.8,Se.pick(),Sn("star",5);return}w.squint=1.1,w.bounceV+=1.5,Se.boop();let s=new x;ut.getWorldPosition(s);for(let r=0;r<5;r++)Et("heart",s.clone().add(new x(fe(-.5,.5),fe(.1,.5),.5)),{v:new x(fe(-.3,.3),fe(.7,1.2),.1),size:fe(.1,.17),life:fe(1,1.5),wob:.4})}function Fx(n){let e=J._held&&Lt.get(J._held);return e?(e.getWorldPosition(Ve),Ve.distanceTo(n)<.45):!1}function i0(n){let e=new x;Kl[1].getWorldPosition(e);for(let t=0;t<n;t++)Et("spark",e.clone().add(new x(.06,.05,.05)),{v:new x(fe(.2,1.4),fe(.4,1.6),fe(-.4,.6)),g:4,size:fe(.04,.09),life:fe(.35,.7),add:!0})}var Ve=new x,_p=new An,kx=new An,Bl=performance.now(),vp=!0,Hl=0;function Iu(n){let e=Math.min(.05,(n-Bl)/1e3);Bl=n,w.t+=e,s0(e),qx(e),zt.update(),Dl(),!Os.checked&&w.t>1&&(Os.frames++,Os.time+=e,Os.time>2.5&&(Os.checked=!0,Os.time/Os.frames>.024&&(zn=null,Nn=null,gn.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5)),Lu()))),vp&&(vp=!1,Yr("ready",{ms:Math.round(performance.now())})),Hl=w.paused?0:requestAnimationFrame(Iu)}function s0(n){let e=w.t,t=J.life,i=Fn(t);if(["squint","dizzy","spin","boot","charge","wave","flash","plantWiggle","surprise","idleFaceT"].forEach(C=>{w[C]>0&&(w[C]=Math.max(0,w[C]-n*(C==="spin"?1.25:C==="flash"?2.5:1)))}),w.crtOn&&(w.crt=Math.min(1,w.crt+n/.9),w.crt>=1&&(w.crtOn=!1,w.crt=0)),w.nextBlink-=n,w.nextBlink<=0&&(w.blinkT=.16,w.nextBlink=fe(2,5.2),Math.random()<.2&&(w.nextBlink=.25)),w.blinkT>0?(w.blinkT-=n,w.blink=Math.sin(Vt(1-w.blinkT/.16,0,1)*Math.PI)):w.blink=0,w.nextIdle-=n,w.nextIdle<=0){if(w.nextIdle=fe(8,15),t==="ok"&&J.mood==="angry"&&!Tl&&i!=="baby"&&!U.name)En(Math.random()<.6?"stomp":Sl(yp()));else if(t==="ok"&&J.mood==="happy"&&!Tl){let C=Math.random();i!=="baby"&&!U.name&&C<.55?En(Sl(yp())):C<.66?w.squint=.9:C<.8?(w.idleFace=Sl(["calm","smirk","tongue","kawaii"].filter(B=>B!==J.face)),w.idleFaceT=1.4):C<.9&&i!=="baby"?w.wave=1.1:(w.surprise=.7,w.bounceV+=.7)}}e-w.lastPointer>3&&(w.nextWander-=n,w.nextWander<=0&&(w.lookTarget.set(fe(-.7,.7),fe(-.4,.5)),w.nextWander=fe(1.6,3.6)));let s=t!=="dead";w.look.x=wt(w.look.x,s?w.lookTarget.x:0,6,n),w.look.y=wt(w.look.y,s?w.lookTarget.y:0,6,n);let r=wp[i];w.scaleV+=(r-w.scale)*120*n,w.scaleV*=Math.exp(-9*n),w.scale+=w.scaleV*n,w.bounceV+=-w.bounceY*160*n,w.bounceV*=Math.exp(-7*n),w.bounceY+=w.bounceV*n;let o=J.mood==="cheer"&&t!=="dead"&&!$d()?Math.abs(Math.sin(e*4.5))*.12:0,a=J._hover&&t!=="dead"?.16+Math.sin(e*2.2)*.05:0;w.hoverY=wt(w.hoverY,a,3,n);let l=Mt.round,c=Math.sin(e*(t==="low"?1.2:2.1-.7*l))*(Tl?.004:.012+.018*l),h=1-Vt(w.bounceV*.02,-.06,.06);Rt.scale.set(w.scale/Math.sqrt(h),w.scale*h,w.scale/Math.sqrt(h)),Rt.position.y=Math.max(0,w.bounceY)+o+w.hoverY,Rt.rotation.y=(w.spin>0?(1-w.spin)*Math.PI*2:0)+(w.facing||0),gt.scale.y=1+c,Zn.position.y=(i==="baby"?.1:.74-.07*l)+c*.6,U.name&&(U.t+=n,(U.t>=U.dur||t!=="ok")&&t0(t!=="ok"));let f=U.name&&U.effort||0;w.sweat=Vt((w.sweat||0)+(f?f*.2:t==="ok"?-.045:-.3)*n,0,1),t==="ok"&&i!=="baby"&&w.sweat>.12&&Math.random()<n*w.sweat*2.4&&Ix(),t==="ok"&&i!=="baby"&&w.sweat>.5&&f>.7&&e>(w.nextHeat||0)&&(w.nextHeat=e+fe(.5,1.1),ut.getWorldPosition(Ve),Et("glow",Ve.clone().add(new x(fe(-.4,.4),.6*w.scale,fe(-.1,.2))),{v:new x(fe(-.05,.05),.45,0),size:.1,grow:1.6,life:1.1,wob:.25,color:14870768}));let u=Jp(e),d=t==="dead"?4:12.5,m=.9;_x.forEach(C=>{let B=(jh[C]||0)+(d*d*(u[C]-vi[C])-2*m*d*(jh[C]||0))*n;jh[C]=B,vi[C]+=B*n});let _=U.strain?Math.sin(e*43)*.03*U.strain:0;cn.g.rotation.set(vi.lx+_,0,vi.lz),cn.elbow.rotation.set(vi.lex-_,0,vi.lez),Bt.g.rotation.set(vi.rx-_,0,vi.rz),Bt.elbow.rotation.set(vi.rex+_,0,vi.rez),[cn,Bt].forEach(C=>{let B=C===cn?J._held&&i!=="baby"&&t!=="dead"&&!U.freeHands?1:0:U.rightUpright||0;C.upright=wt(C.upright,B,10,n),_p.copy(C.g.quaternion).multiply(C.elbow.quaternion).invert(),C.handUp.quaternion.copy(kx).slerp(_p,C.upright)}),At.visible&&(Al.normal.set(0,1,0),Al.constant=-Ul,Al.applyMatrix4(gt.matrixWorld));let p=t==="ok"&&!U.name?Math.sin(e*.7)*.018:0;w.lean=wt(w.lean,u.lean+p,t==="dead"?1.6:5,n),On.rotation.z=w.lean;let g=t==="dead"?1.6:7;Zn.rotation.z=wt(Zn.rotation.z,u.headZ,g,n)+(U.strain?Math.sin(e*37)*.012*U.strain:0),Zn.rotation.x=wt(Zn.rotation.x,u.headX+(s?-w.look.y*.12:0),g,n),ut.rotation.y=wt(ut.rotation.y,U.headY!==null&&U.headY!==void 0?U.headY:s?w.look.x*.28:0,6,n),w.walkX=wt(w.walkX||0,U.walkX||0,4,n),w.facing=wt(w.facing||0,U.facing||0,5,n),Rt.position.x=w.walkX,Rt.position.y+=w.bob=wt(w.bob||0,U.bob||0,6,n),Vs.visible&&(Rt.position.y=Math.max(Rt.position.y,.104*Vs.scale.y*Rt.scale.y)),w.legX=wt(w.legX||0,U.legX||0,6,n),Ip.forEach((C,B)=>{C.rotation.x=Math.sin((U.step||0)+B*Math.PI)*(U.stepAmp||0)+w.legX+(U.legKick||0)*(B?-1:1)}),On.rotation.y=U.sway||0,w.tilt=wt(w.tilt||0,U.tilt||0,4.5,n),w.legTilt=wt(w.legTilt||0,U.legTilt||0,4.5,n),On.rotation.x=w.tilt,bu.rotation.x=w.legTilt;let M=U.floorY!==void 0&&U.floorY!==null?Tx(w.tilt,U.floorY,U.headFree)*(U.liftK??1):0;if(w.lift=wt(w.lift||0,M,7,n),On.position.set(0,Fi-Fi*Math.cos(w.tilt)+w.lift,-Fi*Math.sin(w.tilt)),U.floorY!==void 0&&U.floorY!==null){let C=gp(ri),B=gp(Jl),G=U.liftK??1,Y=U.headFree?Math.max(U.floorY*G+.004-C,.012-B):U.floorY*G+.004-Math.min(C,B);Y>0&&(On.position.y+=Y,w.lift+=Y)}Cx(n,e),Ol.visible&&Ol.position.set(0,.5*gt.scale.y,-(Tn[2]*gt.scale.z*(At.visible?At.scale.z:1)+.006));for(let C of[Ru,Cu,Vs]){if(!C.visible||(C.userData.pop??1)>=1)continue;C.userData.pop=Math.min(1,C.userData.pop+n*2.6);let B=C.userData.pop,G=1+2.2*Math.pow(B-1,3)+1.2*Math.pow(B-1,2),Y=C.userData.base||Ve.set(1,1,1);C.scale.set(Y.x,Y.y*Math.max(.001,G),Y.z)}let y=J._held&&Lt.get(J._held);if(y){let C=U.item||{};y.position.set(C.x||0,(y.userData.baseY||0)+(C.y||0),C.z||0),y.rotation.set(C.rx||0,C.ry||0,C.rz||0)}{let C=Zn.rotation.z+On.rotation.z,B=Zn.rotation.x,G=Rt.position.y,Y=w.antPrev?{z:C-w.antPrev.z,x:B-w.antPrev.x,y:G-w.antPrev.y}:{z:0,x:0,y:0};w.antPrev={z:C,x:B,y:G},w.antV=w.antV||{z:0,x:0},w.ant=w.ant||{z:0,x:0};let Q=t==="dead"?-.9:Math.sin(e*3)*.03,j=0;w.antV.z+=-Y.z*40+(Q-w.ant.z)*120*n,w.antV.x+=-Y.x*40-Y.y*12+(j-w.ant.x)*120*n,w.antV.z*=Math.exp(-6*n),w.antV.x*=Math.exp(-6*n),w.ant.z=Vt(w.ant.z+w.antV.z*n,-1,1),w.ant.x=Vt(w.ant.x+w.antV.x*n,-.6,.6),Gr.rotation.z=w.ant.z,Gr.rotation.x=w.ant.x}Eu.position.x=Su.position.x=t==="glitch"&&Math.random()<.15?fe(-.01,.01):0;let b=t==="dead",I=b?Bx.set(Io.shell):Jn.shell;Le.shell.color.lerp(I,1-Math.exp(-4*n)),Le.shade.color.lerp(b?Hx.set(Io.shade):Jn.shade,1-Math.exp(-4*n)),Le.sleeve.color.lerp(b&&!At.visible?Vx.set(Io.shell):Jn.sleeve,1-Math.exp(-6*n)),Le.fore.color.lerp(b&&!(At.visible&&Jn.longSleeve)?Wx.set(Io.shell):Jn.fore,1-Math.exp(-6*n)),Le.leg.color.lerp(b?Gx.set(Io.shade):Jn.leg,1-Math.exp(-6*n));let A=Qh();Dr.set(A),w.camFlash>0&&(w.camFlash=Math.max(0,w.camFlash-n*4.5)),Pu.intensity=(w.camFlash||0)*9,gn.toneMappingExposure=.86+(w.camFlash||0)*.55;let T=i==="grown"?2.6:1.6;t==="low"&&(T=.8),b&&(T=0),w.flash>0&&(T+=w.flash*6),t==="critical"&&(Math.random()<.08?w.flicker=fe(.15,1):w.flicker=wt(w.flicker,1,4,n),T*=w.flicker),Le.led.emissive.copy(Dr),Le.led.emissiveIntensity=T,su.emissive.copy(Dr),su.emissiveIntensity=b?0:T*.55,hs.material.color.copy(Dr),hs.material.opacity=(t==="low"?.4:.9)+w.flash*.6,hs.scale.setScalar(.5+Math.sin(e*3)*.04+w.flash*.5),Hs.material.color.copy(Dr),Hs.material.opacity=b?0:.7,Hs.visible=!b,Go.color.copy(Dr),Go.intensity=b?0:(t==="low"?.35:.9)*(t==="critical"?w.flicker:1),Yl.emissiveIntensity=b?.6:t==="low"?.85:1.3;let z=vx(e);z.chub=Math.round(Mt.round*10)/10,z.sweat=t==="ok"&&i!=="baby"?Math.round(w.sweat*10)/10:0;let E=[z.chub,z.expr,z.col,(z.glow||0).toFixed(2),Math.round((z.lx||0)*30),Math.round((z.ly||0)*30),Math.round((z.blink||0)*12),z.crt?z.crt.toFixed(3):0,z.progress?z.progress.toFixed(2):0,z.expr==="glitch"||z.expr==="dizzy"||z.expr==="buzzed"||z.expr==="pant"||z.expr==="strain"||z.sweat>.05?z.t.toFixed(2):0,z.sweat,z.mask||"",z.fangs?1:0].join("|");E!==up&&(up=E,Ko(rx,xu,Pp,z),Vo.needsUpdate=!0);let v=b&&e-w.deadAt>1.4?1:0;w.plant=wt(w.plant,v,v?1.3:4,n),bi.visible=w.plant>.01,Wo.visible=bi.visible;let L=w.plant<1?1-Math.pow(1-w.plant,3):1;if(bi.scale.setScalar(Math.max(.001,L*(i==="baby"?.75:1))),bi.rotation.z=Math.sin(e*1.4)*.05+Math.sin(e*18)*.12*w.plantWiggle,Wo.scale.setScalar(Math.max(.001,L)),t==="low"&&e>w.nextZ&&(w.nextZ=e+1.3,ut.getWorldPosition(Ve),Et("z",Ve.clone().add(new x(.55,.45,.1)),{v:new x(.12,.35,0),size:.18,life:2.2,grow:.4,wob:.3})),t==="critical"&&e>w.nextSpark&&(w.nextSpark=e+fe(.4,1.4),i0(6),Math.random()<.4&&Se.zap()),J.mood==="cheer"&&!$d()&&t!=="dead"&&e>w.nextCheer&&(w.nextCheer=e+.9,ut.getWorldPosition(Ve),$l(Ve.clone().add(new x(0,.6,0)),1,1.4)),J._held==="coffee"&&e>(w.nextSteam||0)){w.nextSteam=e+.5;let C=Lt.get("coffee");C&&Hi(C)&&(C.getWorldPosition(Ve),Et("glow",Ve.clone().add(new x(fe(-.02,.02),.17,0)),{v:new x(fe(-.03,.03),.18,0),size:.07,life:1.8,grow:1.2,wob:.2,color:13358561}))}w.sparkle-=n,w.sparkle<=0&&(w.sparkle=.35,Lt.forEach(C=>{if(C.visible&&C.userData.sparkle&&Hi(C)){let B=new Li().setFromObject(C);B.isEmpty()||Et("star",new x(fe(B.min.x,B.max.x),fe(B.min.y,B.max.y),B.max.z+.02),{size:fe(.05,.1),life:.5,add:!0})}}));let N=gu().id==="black"&&!b;iu.intensity=wt(iu.intensity,b?.6:.85,3,n),Ho.color.lerp(b?xp.set("#94a3b8"):xp.set("#7dd3fc"),1-Math.exp(-3*n)),Ho.intensity=wt(Ho.intensity,N?2.6:1.7,3,n),Vi.intensity=wt(Vi.intensity,b?1.7:2.3,3,n),Cp.color.lerp(b?bp.set("#64748b"):bp.set(Qh()==="#000000"?"#34d399":Qh()),1-Math.exp(-3*n)),yu.classList.toggle("dead",b),_t.background=b?nu.dead:nu.live,Xl.scale.setScalar(w.scale*(1-Math.min(.5,Rt.position.y))),Vp.forEach(C=>C.fn(e,n));let W=J.wear;W.glasses==="foundershades"&&!b&&Bp.step(n),Br.visible=W.hat==="foundercap"&&!b&&!w.kit,Br.visible&&(Br.userData.step(n),Br.material.opacity=(t==="ok"?.7:.3)*(.92+Math.sin(e*2.3)*.08)),mx(n),yx(n)}var Bx=new me,Hx=new me,Vx=new me,Gx=new me,xp=new me,bp=new me,Wx=new me,Dr=new me,Yo=5;function Lu(){let n=yu.getBoundingClientRect(),e=Math.max(1,n.width),t=Math.max(1,n.height);gn.setSize(e,t,!1),$t.aspect=e/t;let i=Math.tan(hl.degToRad($t.fov/2)),s=1.9/i,r=1.25/(i*$t.aspect),o=Math.max(s,r),a=$t.position.clone().sub(zt.target),l=a.length();a.setLength(l*(o/Yo)),$t.position.copy(zt.target).add(a),Yo=o,zt.minDistance=o*.5,zt.maxDistance=o*1.7,$t.updateProjectionMatrix(),zn&&(zn.setPixelRatio(gn.getPixelRatio()),zn.setSize(e,t)),Nn&&(Nn.setPixelRatio(gn.getPixelRatio()),Nn.setSize(e,t)),w.paused&&Dl()}new ResizeObserver(Lu).observe(yu);var Xx={hat:"head",glasses:"head",top:"body",neck:"body",bag:"body",hand:"body",watch:"body",back:"back"},vt={on:!1,t:0,fromT:new x,toT:new x,from:new si,to:new si};function Zo(n){if(r0=n||"all",qr=0,Tl)return;Fn(J.life)==="baby"&&n!=="all"&&(n="head");let t=new x,i=new si().setFromVector3($t.position.clone().sub(zt.target)),s=1,r=Math.abs(i.theta)>1.1?.3*Math.sign(i.theta||1):i.theta,o=1.42;n==="head"?(ut.getWorldPosition(t),t.y+=.04,s=.64):n==="body"?(ri.getWorldPosition(t),t.y+=.08,s=.56,o=1.4):n==="back"?(ri.getWorldPosition(t),t.y+=.26,s=.86,r=2.45,o=1.32):(t.set(0,.9,0),r=.18,o=1.45),vt.fromT.copy(zt.target),vt.toT.copy(t),vt.from.copy(i),vt.to.set(Yo*s,o,r);let a=vt.to.theta-vt.from.theta;for(;a>Math.PI;)a-=Math.PI*2;for(;a<-Math.PI;)a+=Math.PI*2;vt.to.theta=vt.from.theta+a,vt.t=0,vt.on=!0}function qx(n){if(qr&&w.t>qr&&Zo(r0),!vt.on)return;vt.t=Math.min(1,vt.t+n/.9);let e=vt.t<.5?2*vt.t*vt.t:1-Math.pow(-2*vt.t+2,2)/2;zt.target.lerpVectors(vt.fromT,vt.toT,e);let t=new si(nn(vt.from.radius,vt.to.radius,e),nn(vt.from.phi,vt.to.phi,e),nn(vt.from.theta,vt.to.theta,e));$t.position.copy(zt.target).add(new x().setFromSpherical(t)),vt.t>=1&&(vt.on=!1)}var r0="all",qr=0;$n.addEventListener("pointerdown",()=>{vt.on=!1,qr=0});$n.addEventListener("pointerup",()=>{qr=w.t+5});function us(n,e,t){let i=Math.abs(n.x)-(e[0]-t),s=Math.abs(n.y)-(e[1]-t),r=Math.abs(n.z)-(e[2]-t),o=Math.max(i,0),a=Math.max(s,0),l=Math.max(r,0);return Math.sqrt(o*o+a*a+l*l)+Math.min(Math.max(i,Math.max(s,r)),0)-t}var tu=(n,e,t)=>Math.hypot(n.x,n.y-Vt(n.y,-t/2,t/2),n.z)-e;function Yx(n=["hand"],e={}){_t.updateMatrixWorld(!0);let t=[];if(e.hand){let c=cn,h=f=>u=>(u.length()-1)*Math.min(f.x,f.y,f.z);t.push({name:"palm",m:c.palm,sdf:h(c.palm.scale)}),c.fingers.children.forEach((f,u)=>{let{radius:d,tube:m,arc:_}=f.geometry.parameters;t.push({name:"finger"+u,m:f,sdf:p=>{let g=Math.atan2(p.y,p.x);return g<0&&(g+=Math.PI*2),g<=_?Math.hypot(Math.hypot(p.x,p.y)-d,p.z)-m:Math.min(Math.hypot(p.x-d,p.y,p.z),Math.hypot(p.x-d*Math.cos(_),p.y-d*Math.sin(_),p.z))-m}})}),t.push({name:"thumb",m:c.thumb.children[0],sdf:f=>tu(f,.024,.036)})}e.arms&&[cn,Bt].forEach((c,h)=>{t.push({name:"upper"+h,m:c.upper,sdf:f=>tu(f,.074,.12)}),t.push({name:"fore"+h,m:c.fore,sdf:f=>tu(f,.068,.1)})}),Fn()==="baby"?t.push({name:"head",m:Np,sdf:c=>us(c,[.56,.54,.49],.48)}):(t.push({name:"head",m:Jl,sdf:c=>us(c,[.64,.54,.5],.4)}),t.push({name:"body",m:ri,sdf:c=>us(c,[.4,.3,.31],.24)}),Kl.forEach((c,h)=>{Hi(c)&&t.push({name:"pod"+h,m:c,sdf:f=>f.length()-.135})}));let s=[],r=new bt,o=new x,a={},l=n.map(c=>{let h=J.wear[c],f=wu(c,h);return h&&Lt.has(f)?[h,Lt.get(f)]:null}).filter(Boolean).concat((e.objects||[]).map((c,h)=>[c.name||"object"+h,c]));for(let[c,h]of l){if(!Hi(h))continue;let f=null;h.traverse(u=>{if(!u.isMesh||!u.visible||!u.geometry||!u.geometry.attributes.position)return;let d=u.geometry.attributes.position;for(let m of t)if(!(u.userData.underHead&&m.name==="head")){r.copy(m.m.matrixWorld).invert();for(let _=0;_<d.count;_+=2){o.fromBufferAttribute(d,_).applyMatrix4(u.matrixWorld).applyMatrix4(r);let p=m.sdf(o);p<-(e.tol??.004)&&(!f||p<f.depth)&&(f={item:c,part:m.name,depth:+p.toFixed(3)}),e.gaps&&p<(a[m.name]??9)&&(a[m.name]=p)}}}),f&&s.push(f)}return e.gaps?{out:s,gaps:Object.fromEntries(Object.entries(a).map(([c,h])=>[c,+h.toFixed(3)]))}:s}function Zx(n,e=1/30){for(let t=0;t<n;t+=e)w.t+=e,s0(e)}function uu(n,e={}){if(!n||typeof n!="object")return;let t=JSON.stringify({c:J.colour,l:J.led,f:J.face,w:J.wear});if(Ll.some(s=>s.id===n.colour)&&(J.colour=n.colour),Hr.some(s=>s.id===n.led)&&(J.led=n.led),du.some(s=>s.id===n.face)&&(J.face=n.face),n.wear&&typeof n.wear=="object"){let s={...mu};for(let[r]of Vl){let o=n.wear[r];o&&(pu[r]||[]).some(a=>a.id===o)&&(s[r]=o)}J.wear=s}let i=t!==JSON.stringify({c:J.colour,l:J.led,f:J.face,w:J.wear});if(Wr(),i&&!e.quiet){if(w.bounceV+=.8,Sn("star",6),Se.pick(),e.slot&&setTimeout(()=>Zo(Xx[e.slot]||"all"),60),e.slot&&J.wear[e.slot]&&J.life==="ok"&&Fn()!=="baby"){let s=e.slot==="hand"&&Mi[J.wear.hand]?Mi[J.wear.hand].kind:null,r={drink:"sip",coin:"flip",balloon:"tug",phone:"selfie",icecream:"lick",piggy:"shake",receipt:"read"}[s];setTimeout(()=>En(r||(e.slot==="watch"?"wrist":"admire"),!0),700)}J.wear.back==="jetpack"&&e.slot==="back"&&Se.whoosh(),e.kind==="led"&&(w.flash=1),e.kind==="face"&&(w.squint=0,w.idleFaceT=0)}}var Mp={buy:()=>{Se.coin(),setTimeout(()=>Se.up(),120),Sn("star",18),w.bounceV+=1.4,w.spin=1,Nl(3)},earn:n=>{Se.coin(),Nl(Math.min(6,Math.max(1,Math.round((n&&n.points||10)/10)))),n&&n.points&&Kp("+"+n.points),w.bounceV+=1,w.squint=.8},cheer:()=>{let n=J.mood;J.mood="cheer",Se.up(),Sn("star",12),setTimeout(()=>{J.mood==="cheer"&&(J.mood=n==="cheer"?"happy":n)},2600)},wave:()=>{w.wave=1.4,Se.giggle()},spin:()=>{w.spin=1,w.dizzy=1.4,Se.whoosh(),setTimeout(()=>Se.giggle(),500)},surprise:()=>{w.spin=1,Sn("star",14),Se.up(),w.bounceV+=1.3},dance:()=>En("dance",!0),cross:()=>En("stomp",!0),munch:()=>En("munch",!0),buzz:()=>En("buzz",!0),flex:()=>En("flex",!0),gym:n=>En(n&&n.workout&&zl[n.workout]?n.workout:"gym",!0),bags:()=>{w.bounceV+=.6,Se.thud()},act:n=>n&&En(n.action,!0),shake:()=>{w.bounceV+=.5,Ke(300,.12,{type:"triangle",vol:.05,slide:.7})}};function fu(n){if(!(!n||typeof n!="object"))switch(n.type){case"init":n.body&&lu(n.body,!0),typeof n.sound=="boolean"&&(Pl=n.sound),n.status&&au(n.status,!0),uu(n.look,{quiet:!0}),n.focus&&Zo(n.focus);break;case"look":uu(n.look,n);break;case"status":au(n.status||{},!!n.quiet);break;case"body":lu(n.body,!!n.quiet);break;case"focus":Zo(n.kind||"all");break;case"fx":Mp[n.name]&&Mp[n.name](n);break;case"sound":Pl=!!n.on,Pl&&Se.pick();break;case"pause":if(n.on)w.paused=!0,w.pausedAt=performance.now();else if(w.paused){w.paused=!1;let e=performance.now()-(w.pausedAt||0);Bl=performance.now(),Hl||(Hl=requestAnimationFrame(Iu)),e>8e3&&J.life==="ok"&&Fn()!=="baby"&&setTimeout(()=>En("hello",!0),400)}break;case"touch":Yp();break;case"faceThumbs":{let e=(Hr.find(r=>r.id===n.led)||Hr[0]).hex,t={},i=document.createElement("canvas");i.width=192,i.height=130;let s=i.getContext("2d");for(let r of du)Ko(s,i.width,i.height,{expr:r.id,col:e,glow:.9,t:1.3}),t[r.id]=i.toDataURL("image/png");Yr("faceThumbs",{led:n.led,thumbs:t});break}default:}}var o0=n=>{let e=n&&n.data;if(typeof e=="string")try{e=JSON.parse(e)}catch{return}fu(e)};window.addEventListener("message",o0);document.addEventListener("message",o0);window.StashScene={handle:fu,catalogue:{SHELLS:Ll,LEDS:Hr,FACES:du,SLOTS:Vl,ITEMS:pu,BABY_OK:Sp,HIDES_ANTENNA:Tp},drawFace:Ko,ledHex:Vr,state:J,debug:{clipReport:Yx,simulate:Zx,anim:w,setStatus:au,setLookFromHost:uu,focusOn:Zo,built:Lt,act:U,startAction:n=>En(n,!0),render:()=>Dl(),ACTIONS:Ql,GRIPS:Mi,NEEDS:hu,gymProps:fs,WORKOUT_KIT:zl,dumbbells:Xr,headShell:Jl,body:ri,torso:On,root:Rt,setBody:lu,bodyNow:Mt,armL:cn,armR:Bt,setGrip:oi,applyLook:Wr,poseTarget:Jp,bloom:n=>(n||(zn=null,Nn=null),!!zn),pause:n=>fu({type:"pause",on:!!n}),cam:()=>({pos:$t.position.toArray().map(n=>+n.toFixed(2)),target:zt.target.toArray().map(n=>+n.toFixed(2)),baseDist:Yo,min:zt.minDistance}),camAt:(n="all",e=1,t=.25,i=1.4)=>{let s={handL:cn.hand,handR:Bt.hand,head:ut,body:ri,all:Rt}[n]||Rt;qr=0,vt.on=!1,zt.minDistance=.05,_t.updateMatrixWorld(!0);let r=new x;s.getWorldPosition(r),n==="all"&&r.set(0,.9,0),zt.target.copy(r),$t.position.copy(r).add(new x().setFromSpherical(new si(Yo*e,i,t))),$t.lookAt(r),$t.updateMatrixWorld(),Dl()}}};var Jx=()=>{Wr(),Lu(),Hl=requestAnimationFrame(n=>{Bl=n,Iu(n)})};Jx();Yr("booted");})();
