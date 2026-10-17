/* GENERATED from stash-pet/scene.js (0d25a070ea85fdb0). Do not edit. */
"use strict";(()=>{var Uh="160",Os={LEFT:0,MIDDLE:1,RIGHT:2,ROTATE:0,DOLLY:1,PAN:2},Fs={ROTATE:0,PAN:1,DOLLY_PAN:2,DOLLY_ROTATE:3},_0=0,Wu=1,v0=2;var Td=1,Nh=2,Di=3,yi=0,Zt=1,mt=2;var mi=0,es=1,_i=2,Xu=3,qu=4,x0=5,Es=100,b0=101,M0=102,Yu=103,Zu=104,E0=200,S0=201,T0=202,w0=203,Wc=204,Xc=205,A0=206,R0=207,C0=208,P0=209,I0=210,L0=211,D0=212,U0=213,N0=214,z0=0,O0=1,F0=2,za=3,k0=4,B0=5,H0=6,V0=7,wd=0,G0=1,W0=2,ts=0,zh=1,Oh=2,Fh=3,Lo=4,X0=5,kh=6;var Ad=300,_r=301,vr=302,qc=303,Yc=304,ml=306,yo=1e3,ni=1001,Zc=1002,Sn=1003,Ju=1004;var lc=1005;var Vn=1006,q0=1007;var _o=1008;var ns=1009,Y0=1010,Z0=1011,Bh=1012,Rd=1013,$i=1014,ji=1015,Nn=1016,Cd=1017,Pd=1018,ws=1020,J0=1021,ii=1023,K0=1024,$0=1025,As=1026,xr=1027,j0=1028,Id=1029,Q0=1030,Ld=1031,Dd=1033,cc=33776,hc=33777,uc=33778,fc=33779,Ku=35840,$u=35841,ju=35842,Qu=35843,Ud=36196,ef=37492,tf=37496,nf=37808,sf=37809,rf=37810,of=37811,af=37812,lf=37813,cf=37814,hf=37815,uf=37816,ff=37817,df=37818,pf=37819,mf=37820,gf=37821,dc=36492,yf=36494,_f=36495,em=36283,vf=36284,xf=36285,bf=36286;var Oa=2300,Fa=2301,pc=2302,Mf=2400,Ef=2401,Sf=2402;var Nd=3e3,Rs=3001,tm=3200,nm=3201,zd=0,im=1,Rn="",Ht="srgb",Ni="srgb-linear",Hh="display-p3",gl="display-p3-linear",ka="linear",Ct="srgb",Ba="rec709",Ha="p3";var Ys=7680;var Tf=519,sm=512,rm=513,om=514,Od=515,am=516,lm=517,cm=518,hm=519,Jc=35044;var wf="300 es",Kc=1035,Ui=2e3,Va=2001,vi=class{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});let i=this._listeners;i[e]===void 0&&(i[e]=[]),i[e].indexOf(t)===-1&&i[e].push(t)}hasEventListener(e,t){if(this._listeners===void 0)return!1;let i=this._listeners;return i[e]!==void 0&&i[e].indexOf(t)!==-1}removeEventListener(e,t){if(this._listeners===void 0)return;let s=this._listeners[e];if(s!==void 0){let r=s.indexOf(t);r!==-1&&s.splice(r,1)}}dispatchEvent(e){if(this._listeners===void 0)return;let i=this._listeners[e.type];if(i!==void 0){e.target=this;let s=i.slice(0);for(let r=0,o=s.length;r<o;r++)s[r].call(this,e);e.target=null}}},dn=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"],Af=1234567,ho=Math.PI/180,vo=180/Math.PI;function gi(){let n=Math.random()*4294967295|0,e=Math.random()*4294967295|0,t=Math.random()*4294967295|0,i=Math.random()*4294967295|0;return(dn[n&255]+dn[n>>8&255]+dn[n>>16&255]+dn[n>>24&255]+"-"+dn[e&255]+dn[e>>8&255]+"-"+dn[e>>16&15|64]+dn[e>>24&255]+"-"+dn[t&63|128]+dn[t>>8&255]+"-"+dn[t>>16&255]+dn[t>>24&255]+dn[i&255]+dn[i>>8&255]+dn[i>>16&255]+dn[i>>24&255]).toLowerCase()}function Xt(n,e,t){return Math.max(e,Math.min(t,n))}function Vh(n,e){return(n%e+e)%e}function um(n,e,t,i,s){return i+(n-e)*(s-i)/(t-e)}function fm(n,e,t){return n!==e?(t-n)/(e-n):0}function uo(n,e,t){return(1-t)*n+t*e}function dm(n,e,t,i){return uo(n,e,1-Math.exp(-t*i))}function pm(n,e=1){return e-Math.abs(Vh(n,e*2)-e)}function mm(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*(3-2*n))}function gm(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*n*(n*(n*6-15)+10))}function ym(n,e){return n+Math.floor(Math.random()*(e-n+1))}function _m(n,e){return n+Math.random()*(e-n)}function vm(n){return n*(.5-Math.random())}function xm(n){n!==void 0&&(Af=n);let e=Af+=1831565813;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}function bm(n){return n*ho}function Mm(n){return n*vo}function $c(n){return(n&n-1)===0&&n!==0}function Em(n){return Math.pow(2,Math.ceil(Math.log(n)/Math.LN2))}function Ga(n){return Math.pow(2,Math.floor(Math.log(n)/Math.LN2))}function Sm(n,e,t,i,s){let r=Math.cos,o=Math.sin,a=r(t/2),l=o(t/2),c=r((e+i)/2),h=o((e+i)/2),f=r((e-i)/2),u=o((e-i)/2),d=r((i-e)/2),g=o((i-e)/2);switch(s){case"XYX":n.set(a*h,l*f,l*u,a*c);break;case"YZY":n.set(l*u,a*h,l*f,a*c);break;case"ZXZ":n.set(l*f,l*u,a*h,a*c);break;case"XZX":n.set(a*h,l*g,l*d,a*c);break;case"YXY":n.set(l*d,a*h,l*g,a*c);break;case"ZYZ":n.set(l*g,l*d,a*h,a*c);break;default:console.warn("THREE.MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: "+s)}}function pi(n,e){switch(e.constructor){case Float32Array:return n;case Uint32Array:return n/4294967295;case Uint16Array:return n/65535;case Uint8Array:return n/255;case Int32Array:return Math.max(n/2147483647,-1);case Int16Array:return Math.max(n/32767,-1);case Int8Array:return Math.max(n/127,-1);default:throw new Error("Invalid component type.")}}function St(n,e){switch(e.constructor){case Float32Array:return n;case Uint32Array:return Math.round(n*4294967295);case Uint16Array:return Math.round(n*65535);case Uint8Array:return Math.round(n*255);case Int32Array:return Math.round(n*2147483647);case Int16Array:return Math.round(n*32767);case Int8Array:return Math.round(n*127);default:throw new Error("Invalid component type.")}}var yl={DEG2RAD:ho,RAD2DEG:vo,generateUUID:gi,clamp:Xt,euclideanModulo:Vh,mapLinear:um,inverseLerp:fm,lerp:uo,damp:dm,pingpong:pm,smoothstep:mm,smootherstep:gm,randInt:ym,randFloat:_m,randFloatSpread:vm,seededRandom:xm,degToRad:bm,radToDeg:Mm,isPowerOfTwo:$c,ceilPowerOfTwo:Em,floorPowerOfTwo:Ga,setQuaternionFromProperEuler:Sm,normalize:St,denormalize:pi},j=class n{constructor(e=0,t=0){n.prototype.isVector2=!0,this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){let t=this.x,i=this.y,s=e.elements;return this.x=s[0]*t+s[3]*i+s[6],this.y=s[1]*t+s[4]*i+s[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(Xt(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y;return t*t+i*i}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){let i=Math.cos(t),s=Math.sin(t),r=this.x-e.x,o=this.y-e.y;return this.x=r*i-o*s+e.x,this.y=r*s+o*i+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}},ht=class n{constructor(e,t,i,s,r,o,a,l,c){n.prototype.isMatrix3=!0,this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,a,l,c)}set(e,t,i,s,r,o,a,l,c){let h=this.elements;return h[0]=e,h[1]=s,h[2]=a,h[3]=t,h[4]=r,h[5]=l,h[6]=i,h[7]=o,h[8]=c,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],this}extractBasis(e,t,i){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),i.setFromMatrix3Column(this,2),this}setFromMatrix4(e){let t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],a=i[3],l=i[6],c=i[1],h=i[4],f=i[7],u=i[2],d=i[5],g=i[8],_=s[0],p=s[3],m=s[6],b=s[1],y=s[4],E=s[7],L=s[2],I=s[5],w=s[8];return r[0]=o*_+a*b+l*L,r[3]=o*p+a*y+l*I,r[6]=o*m+a*E+l*w,r[1]=c*_+h*b+f*L,r[4]=c*p+h*y+f*I,r[7]=c*m+h*E+f*w,r[2]=u*_+d*b+g*L,r[5]=u*p+d*y+g*I,r[8]=u*m+d*E+g*w,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8];return t*o*h-t*a*c-i*r*h+i*a*l+s*r*c-s*o*l}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8],f=h*o-a*c,u=a*l-h*r,d=c*r-o*l,g=t*f+i*u+s*d;if(g===0)return this.set(0,0,0,0,0,0,0,0,0);let _=1/g;return e[0]=f*_,e[1]=(s*c-h*i)*_,e[2]=(a*i-s*o)*_,e[3]=u*_,e[4]=(h*t-s*l)*_,e[5]=(s*r-a*t)*_,e[6]=d*_,e[7]=(i*l-c*t)*_,e[8]=(o*t-i*r)*_,this}transpose(){let e,t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){let t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,i,s,r,o,a){let l=Math.cos(r),c=Math.sin(r);return this.set(i*l,i*c,-i*(l*o+c*a)+o+e,-s*c,s*l,-s*(-c*o+l*a)+a+t,0,0,1),this}scale(e,t){return this.premultiply(mc.makeScale(e,t)),this}rotate(e){return this.premultiply(mc.makeRotation(-e)),this}translate(e,t){return this.premultiply(mc.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,i,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<9;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<9;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e}clone(){return new this.constructor().fromArray(this.elements)}},mc=new ht;function Fd(n){for(let e=n.length-1;e>=0;--e)if(n[e]>=65535)return!0;return!1}function Wa(n){return document.createElementNS("http://www.w3.org/1999/xhtml",n)}function Tm(){let n=Wa("canvas");return n.style.display="block",n}var Rf={};function fo(n){n in Rf||(Rf[n]=!0,console.warn(n))}var Cf=new ht().set(.8224621,.177538,0,.0331941,.9668058,0,.0170827,.0723974,.9105199),Pf=new ht().set(1.2249401,-.2249404,0,-.0420569,1.0420571,0,-.0196376,-.0786361,1.0982735),oa={[Ni]:{transfer:ka,primaries:Ba,toReference:n=>n,fromReference:n=>n},[Ht]:{transfer:Ct,primaries:Ba,toReference:n=>n.convertSRGBToLinear(),fromReference:n=>n.convertLinearToSRGB()},[gl]:{transfer:ka,primaries:Ha,toReference:n=>n.applyMatrix3(Pf),fromReference:n=>n.applyMatrix3(Cf)},[Hh]:{transfer:Ct,primaries:Ha,toReference:n=>n.convertSRGBToLinear().applyMatrix3(Pf),fromReference:n=>n.applyMatrix3(Cf).convertLinearToSRGB()}},wm=new Set([Ni,gl]),vt={enabled:!0,_workingColorSpace:Ni,get workingColorSpace(){return this._workingColorSpace},set workingColorSpace(n){if(!wm.has(n))throw new Error(`Unsupported working color space, "${n}".`);this._workingColorSpace=n},convert:function(n,e,t){if(this.enabled===!1||e===t||!e||!t)return n;let i=oa[e].toReference,s=oa[t].fromReference;return s(i(n))},fromWorkingColorSpace:function(n,e){return this.convert(n,this._workingColorSpace,e)},toWorkingColorSpace:function(n,e){return this.convert(n,e,this._workingColorSpace)},getPrimaries:function(n){return oa[n].primaries},getTransfer:function(n){return n===Rn?ka:oa[n].transfer}};function gr(n){return n<.04045?n*.0773993808:Math.pow(n*.9478672986+.0521327014,2.4)}function gc(n){return n<.0031308?n*12.92:1.055*Math.pow(n,.41666)-.055}var Zs,Xa=class{static getDataURL(e){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>"u")return e.src;let t;if(e instanceof HTMLCanvasElement)t=e;else{Zs===void 0&&(Zs=Wa("canvas")),Zs.width=e.width,Zs.height=e.height;let i=Zs.getContext("2d");e instanceof ImageData?i.putImageData(e,0,0):i.drawImage(e,0,0,e.width,e.height),t=Zs}return t.width>2048||t.height>2048?(console.warn("THREE.ImageUtils.getDataURL: Image converted to jpg for performance reasons",e),t.toDataURL("image/jpeg",.6)):t.toDataURL("image/png")}static sRGBToLinear(e){if(typeof HTMLImageElement<"u"&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&e instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&e instanceof ImageBitmap){let t=Wa("canvas");t.width=e.width,t.height=e.height;let i=t.getContext("2d");i.drawImage(e,0,0,e.width,e.height);let s=i.getImageData(0,0,e.width,e.height),r=s.data;for(let o=0;o<r.length;o++)r[o]=gr(r[o]/255)*255;return i.putImageData(s,0,0),t}else if(e.data){let t=e.data.slice(0);for(let i=0;i<t.length;i++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[i]=Math.floor(gr(t[i]/255)*255):t[i]=gr(t[i]);return{data:t,width:e.width,height:e.height}}else return console.warn("THREE.ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),e}},Am=0,qa=class{constructor(e=null){this.isSource=!0,Object.defineProperty(this,"id",{value:Am++}),this.uuid=gi(),this.data=e,this.version=0}set needsUpdate(e){e===!0&&this.version++}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];let i={uuid:this.uuid,url:""},s=this.data;if(s!==null){let r;if(Array.isArray(s)){r=[];for(let o=0,a=s.length;o<a;o++)s[o].isDataTexture?r.push(yc(s[o].image)):r.push(yc(s[o]))}else r=yc(s);i.url=r}return t||(e.images[this.uuid]=i),i}};function yc(n){return typeof HTMLImageElement<"u"&&n instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&n instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&n instanceof ImageBitmap?Xa.getDataURL(n):n.data?{data:Array.from(n.data),width:n.width,height:n.height,type:n.data.constructor.name}:(console.warn("THREE.Texture: Unable to serialize Texture."),{})}var Rm=0,Gn=class n extends vi{constructor(e=n.DEFAULT_IMAGE,t=n.DEFAULT_MAPPING,i=ni,s=ni,r=Vn,o=_o,a=ii,l=ns,c=n.DEFAULT_ANISOTROPY,h=Rn){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:Rm++}),this.uuid=gi(),this.name="",this.source=new qa(e),this.mipmaps=[],this.mapping=t,this.channel=0,this.wrapS=i,this.wrapT=s,this.magFilter=r,this.minFilter=o,this.anisotropy=c,this.format=a,this.internalFormat=null,this.type=l,this.offset=new j(0,0),this.repeat=new j(1,1),this.center=new j(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new ht,this.generateMipmaps=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,typeof h=="string"?this.colorSpace=h:(fo("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace=h===Rs?Ht:Rn),this.userData={},this.version=0,this.onUpdate=null,this.isRenderTargetTexture=!1,this.needsPMREMUpdate=!1}get image(){return this.source.data}set image(e=null){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];let i={metadata:{version:4.6,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(i.userData=this.userData),t||(e.textures[this.uuid]=i),i}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(e){if(this.mapping!==Ad)return e;if(e.applyMatrix3(this.matrix),e.x<0||e.x>1)switch(this.wrapS){case yo:e.x=e.x-Math.floor(e.x);break;case ni:e.x=e.x<0?0:1;break;case Zc:Math.abs(Math.floor(e.x)%2)===1?e.x=Math.ceil(e.x)-e.x:e.x=e.x-Math.floor(e.x);break}if(e.y<0||e.y>1)switch(this.wrapT){case yo:e.y=e.y-Math.floor(e.y);break;case ni:e.y=e.y<0?0:1;break;case Zc:Math.abs(Math.floor(e.y)%2)===1?e.y=Math.ceil(e.y)-e.y:e.y=e.y-Math.floor(e.y);break}return this.flipY&&(e.y=1-e.y),e}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}get encoding(){return fo("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace===Ht?Rs:Nd}set encoding(e){fo("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace=e===Rs?Ht:Rn}};Gn.DEFAULT_IMAGE=null;Gn.DEFAULT_MAPPING=Ad;Gn.DEFAULT_ANISOTROPY=1;var Nt=class n{constructor(e=0,t=0,i=0,s=1){n.prototype.isVector4=!0,this.x=e,this.y=t,this.z=i,this.w=s}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,i,s){return this.x=e,this.y=t,this.z=i,this.w=s,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w!==void 0?e.w:1,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=this.w,o=e.elements;return this.x=o[0]*t+o[4]*i+o[8]*s+o[12]*r,this.y=o[1]*t+o[5]*i+o[9]*s+o[13]*r,this.z=o[2]*t+o[6]*i+o[10]*s+o[14]*r,this.w=o[3]*t+o[7]*i+o[11]*s+o[15]*r,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){this.w=2*Math.acos(e.w);let t=Math.sqrt(1-e.w*e.w);return t<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/t,this.y=e.y/t,this.z=e.z/t),this}setAxisAngleFromRotationMatrix(e){let t,i,s,r,l=e.elements,c=l[0],h=l[4],f=l[8],u=l[1],d=l[5],g=l[9],_=l[2],p=l[6],m=l[10];if(Math.abs(h-u)<.01&&Math.abs(f-_)<.01&&Math.abs(g-p)<.01){if(Math.abs(h+u)<.1&&Math.abs(f+_)<.1&&Math.abs(g+p)<.1&&Math.abs(c+d+m-3)<.1)return this.set(1,0,0,0),this;t=Math.PI;let y=(c+1)/2,E=(d+1)/2,L=(m+1)/2,I=(h+u)/4,w=(f+_)/4,D=(g+p)/4;return y>E&&y>L?y<.01?(i=0,s=.707106781,r=.707106781):(i=Math.sqrt(y),s=I/i,r=w/i):E>L?E<.01?(i=.707106781,s=0,r=.707106781):(s=Math.sqrt(E),i=I/s,r=D/s):L<.01?(i=.707106781,s=.707106781,r=0):(r=Math.sqrt(L),i=w/r,s=D/r),this.set(i,s,r,t),this}let b=Math.sqrt((p-g)*(p-g)+(f-_)*(f-_)+(u-h)*(u-h));return Math.abs(b)<.001&&(b=1),this.x=(p-g)/b,this.y=(f-_)/b,this.z=(u-h)/b,this.w=Math.acos((c+d+m-1)/2),this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this.z=Math.max(e.z,Math.min(t.z,this.z)),this.w=Math.max(e.w,Math.min(t.w,this.w)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this.z=Math.max(e,Math.min(t,this.z)),this.w=Math.max(e,Math.min(t,this.w)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this.w=e.w+(t.w-e.w)*i,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}},jc=class extends vi{constructor(e=1,t=1,i={}){super(),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=1,this.scissor=new Nt(0,0,e,t),this.scissorTest=!1,this.viewport=new Nt(0,0,e,t);let s={width:e,height:t,depth:1};i.encoding!==void 0&&(fo("THREE.WebGLRenderTarget: option.encoding has been replaced by option.colorSpace."),i.colorSpace=i.encoding===Rs?Ht:Rn),i=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:Vn,depthBuffer:!0,stencilBuffer:!1,depthTexture:null,samples:0},i),this.texture=new Gn(s,i.mapping,i.wrapS,i.wrapT,i.magFilter,i.minFilter,i.format,i.type,i.anisotropy,i.colorSpace),this.texture.isRenderTargetTexture=!0,this.texture.flipY=!1,this.texture.generateMipmaps=i.generateMipmaps,this.texture.internalFormat=i.internalFormat,this.depthBuffer=i.depthBuffer,this.stencilBuffer=i.stencilBuffer,this.depthTexture=i.depthTexture,this.samples=i.samples}setSize(e,t,i=1){(this.width!==e||this.height!==t||this.depth!==i)&&(this.width=e,this.height=t,this.depth=i,this.texture.image.width=e,this.texture.image.height=t,this.texture.image.depth=i,this.dispose()),this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.texture=e.texture.clone(),this.texture.isRenderTargetTexture=!0;let t=Object.assign({},e.texture.image);return this.texture.source=new qa(t),this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,e.depthTexture!==null&&(this.depthTexture=e.depthTexture.clone()),this.samples=e.samples,this}dispose(){this.dispatchEvent({type:"dispose"})}},an=class extends jc{constructor(e=1,t=1,i={}){super(e,t,i),this.isWebGLRenderTarget=!0}},Ya=class extends Gn{constructor(e=null,t=1,i=1,s=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=Sn,this.minFilter=Sn,this.wrapR=ni,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var Qc=class extends Gn{constructor(e=null,t=1,i=1,s=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=Sn,this.minFilter=Sn,this.wrapR=ni,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var ln=class{constructor(e=0,t=0,i=0,s=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=i,this._w=s}static slerpFlat(e,t,i,s,r,o,a){let l=i[s+0],c=i[s+1],h=i[s+2],f=i[s+3],u=r[o+0],d=r[o+1],g=r[o+2],_=r[o+3];if(a===0){e[t+0]=l,e[t+1]=c,e[t+2]=h,e[t+3]=f;return}if(a===1){e[t+0]=u,e[t+1]=d,e[t+2]=g,e[t+3]=_;return}if(f!==_||l!==u||c!==d||h!==g){let p=1-a,m=l*u+c*d+h*g+f*_,b=m>=0?1:-1,y=1-m*m;if(y>Number.EPSILON){let L=Math.sqrt(y),I=Math.atan2(L,m*b);p=Math.sin(p*I)/L,a=Math.sin(a*I)/L}let E=a*b;if(l=l*p+u*E,c=c*p+d*E,h=h*p+g*E,f=f*p+_*E,p===1-a){let L=1/Math.sqrt(l*l+c*c+h*h+f*f);l*=L,c*=L,h*=L,f*=L}}e[t]=l,e[t+1]=c,e[t+2]=h,e[t+3]=f}static multiplyQuaternionsFlat(e,t,i,s,r,o){let a=i[s],l=i[s+1],c=i[s+2],h=i[s+3],f=r[o],u=r[o+1],d=r[o+2],g=r[o+3];return e[t]=a*g+h*f+l*d-c*u,e[t+1]=l*g+h*u+c*f-a*d,e[t+2]=c*g+h*d+a*u-l*f,e[t+3]=h*g-a*f-l*u-c*d,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,i,s){return this._x=e,this._y=t,this._z=i,this._w=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){let i=e._x,s=e._y,r=e._z,o=e._order,a=Math.cos,l=Math.sin,c=a(i/2),h=a(s/2),f=a(r/2),u=l(i/2),d=l(s/2),g=l(r/2);switch(o){case"XYZ":this._x=u*h*f+c*d*g,this._y=c*d*f-u*h*g,this._z=c*h*g+u*d*f,this._w=c*h*f-u*d*g;break;case"YXZ":this._x=u*h*f+c*d*g,this._y=c*d*f-u*h*g,this._z=c*h*g-u*d*f,this._w=c*h*f+u*d*g;break;case"ZXY":this._x=u*h*f-c*d*g,this._y=c*d*f+u*h*g,this._z=c*h*g+u*d*f,this._w=c*h*f-u*d*g;break;case"ZYX":this._x=u*h*f-c*d*g,this._y=c*d*f+u*h*g,this._z=c*h*g-u*d*f,this._w=c*h*f+u*d*g;break;case"YZX":this._x=u*h*f+c*d*g,this._y=c*d*f+u*h*g,this._z=c*h*g-u*d*f,this._w=c*h*f-u*d*g;break;case"XZY":this._x=u*h*f-c*d*g,this._y=c*d*f-u*h*g,this._z=c*h*g+u*d*f,this._w=c*h*f+u*d*g;break;default:console.warn("THREE.Quaternion: .setFromEuler() encountered an unknown order: "+o)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){let i=t/2,s=Math.sin(i);return this._x=e.x*s,this._y=e.y*s,this._z=e.z*s,this._w=Math.cos(i),this._onChangeCallback(),this}setFromRotationMatrix(e){let t=e.elements,i=t[0],s=t[4],r=t[8],o=t[1],a=t[5],l=t[9],c=t[2],h=t[6],f=t[10],u=i+a+f;if(u>0){let d=.5/Math.sqrt(u+1);this._w=.25/d,this._x=(h-l)*d,this._y=(r-c)*d,this._z=(o-s)*d}else if(i>a&&i>f){let d=2*Math.sqrt(1+i-a-f);this._w=(h-l)/d,this._x=.25*d,this._y=(s+o)/d,this._z=(r+c)/d}else if(a>f){let d=2*Math.sqrt(1+a-i-f);this._w=(r-c)/d,this._x=(s+o)/d,this._y=.25*d,this._z=(l+h)/d}else{let d=2*Math.sqrt(1+f-i-a);this._w=(o-s)/d,this._x=(r+c)/d,this._y=(l+h)/d,this._z=.25*d}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let i=e.dot(t)+1;return i<Number.EPSILON?(i=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=i):(this._x=0,this._y=-e.z,this._z=e.y,this._w=i)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=i),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs(Xt(this.dot(e),-1,1)))}rotateTowards(e,t){let i=this.angleTo(e);if(i===0)return this;let s=Math.min(1,t/i);return this.slerp(e,s),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x=this._x*e,this._y=this._y*e,this._z=this._z*e,this._w=this._w*e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){let i=e._x,s=e._y,r=e._z,o=e._w,a=t._x,l=t._y,c=t._z,h=t._w;return this._x=i*h+o*a+s*c-r*l,this._y=s*h+o*l+r*a-i*c,this._z=r*h+o*c+i*l-s*a,this._w=o*h-i*a-s*l-r*c,this._onChangeCallback(),this}slerp(e,t){if(t===0)return this;if(t===1)return this.copy(e);let i=this._x,s=this._y,r=this._z,o=this._w,a=o*e._w+i*e._x+s*e._y+r*e._z;if(a<0?(this._w=-e._w,this._x=-e._x,this._y=-e._y,this._z=-e._z,a=-a):this.copy(e),a>=1)return this._w=o,this._x=i,this._y=s,this._z=r,this;let l=1-a*a;if(l<=Number.EPSILON){let d=1-t;return this._w=d*o+t*this._w,this._x=d*i+t*this._x,this._y=d*s+t*this._y,this._z=d*r+t*this._z,this.normalize(),this}let c=Math.sqrt(l),h=Math.atan2(c,a),f=Math.sin((1-t)*h)/c,u=Math.sin(t*h)/c;return this._w=o*f+this._w*u,this._x=i*f+this._x*u,this._y=s*f+this._y*u,this._z=r*f+this._z*u,this._onChangeCallback(),this}slerpQuaternions(e,t,i){return this.copy(e).slerp(t,i)}random(){let e=Math.random(),t=Math.sqrt(1-e),i=Math.sqrt(e),s=2*Math.PI*Math.random(),r=2*Math.PI*Math.random();return this.set(t*Math.cos(s),i*Math.sin(r),i*Math.cos(r),t*Math.sin(s))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},x=class n{constructor(e=0,t=0,i=0){n.prototype.isVector3=!0,this.x=e,this.y=t,this.z=i}set(e,t,i){return i===void 0&&(i=this.z),this.x=e,this.y=t,this.z=i,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(If.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(If.setFromAxisAngle(e,t))}applyMatrix3(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[3]*i+r[6]*s,this.y=r[1]*t+r[4]*i+r[7]*s,this.z=r[2]*t+r[5]*i+r[8]*s,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=e.elements,o=1/(r[3]*t+r[7]*i+r[11]*s+r[15]);return this.x=(r[0]*t+r[4]*i+r[8]*s+r[12])*o,this.y=(r[1]*t+r[5]*i+r[9]*s+r[13])*o,this.z=(r[2]*t+r[6]*i+r[10]*s+r[14])*o,this}applyQuaternion(e){let t=this.x,i=this.y,s=this.z,r=e.x,o=e.y,a=e.z,l=e.w,c=2*(o*s-a*i),h=2*(a*t-r*s),f=2*(r*i-o*t);return this.x=t+l*c+o*f-a*h,this.y=i+l*h+a*c-r*f,this.z=s+l*f+r*h-o*c,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[4]*i+r[8]*s,this.y=r[1]*t+r[5]*i+r[9]*s,this.z=r[2]*t+r[6]*i+r[10]*s,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this.z=Math.max(e.z,Math.min(t.z,this.z)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this.z=Math.max(e,Math.min(t,this.z)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){let i=e.x,s=e.y,r=e.z,o=t.x,a=t.y,l=t.z;return this.x=s*l-r*a,this.y=r*o-i*l,this.z=i*a-s*o,this}projectOnVector(e){let t=e.lengthSq();if(t===0)return this.set(0,0,0);let i=e.dot(this)/t;return this.copy(e).multiplyScalar(i)}projectOnPlane(e){return _c.copy(this).projectOnVector(e),this.sub(_c)}reflect(e){return this.sub(_c.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(Xt(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y,s=this.z-e.z;return t*t+i*i+s*s}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,i){let s=Math.sin(t)*e;return this.x=s*Math.sin(i),this.y=Math.cos(t)*e,this.z=s*Math.cos(i),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,i){return this.x=e*Math.sin(t),this.y=i,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){let t=this.setFromMatrixColumn(e,0).length(),i=this.setFromMatrixColumn(e,1).length(),s=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=i,this.z=s,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let e=(Math.random()-.5)*2,t=Math.random()*Math.PI*2,i=Math.sqrt(1-e**2);return this.x=i*Math.cos(t),this.y=i*Math.sin(t),this.z=e,this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}},_c=new x,If=new ln,zi=class{constructor(e=new x(1/0,1/0,1/0),t=new x(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t+=3)this.expandByPoint(Qn.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,i=e.count;t<i;t++)this.expandByPoint(Qn.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){let i=Qn.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(i),this.max.copy(e).add(i),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);let i=e.geometry;if(i!==void 0){let r=i.getAttribute("position");if(t===!0&&r!==void 0&&e.isInstancedMesh!==!0)for(let o=0,a=r.count;o<a;o++)e.isMesh===!0?e.getVertexPosition(o,Qn):Qn.fromBufferAttribute(r,o),Qn.applyMatrix4(e.matrixWorld),this.expandByPoint(Qn);else e.boundingBox!==void 0?(e.boundingBox===null&&e.computeBoundingBox(),aa.copy(e.boundingBox)):(i.boundingBox===null&&i.computeBoundingBox(),aa.copy(i.boundingBox)),aa.applyMatrix4(e.matrixWorld),this.union(aa)}let s=e.children;for(let r=0,o=s.length;r<o;r++)this.expandByObject(s[r],t);return this}containsPoint(e){return!(e.x<this.min.x||e.x>this.max.x||e.y<this.min.y||e.y>this.max.y||e.z<this.min.z||e.z>this.max.z)}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return!(e.max.x<this.min.x||e.min.x>this.max.x||e.max.y<this.min.y||e.min.y>this.max.y||e.max.z<this.min.z||e.min.z>this.max.z)}intersectsSphere(e){return this.clampPoint(e.center,Qn),Qn.distanceToSquared(e.center)<=e.radius*e.radius}intersectsPlane(e){let t,i;return e.normal.x>0?(t=e.normal.x*this.min.x,i=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,i=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,i+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,i+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,i+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,i+=e.normal.z*this.min.z),t<=-e.constant&&i>=-e.constant}intersectsTriangle(e){if(this.isEmpty())return!1;this.getCenter(no),la.subVectors(this.max,no),Js.subVectors(e.a,no),Ks.subVectors(e.b,no),$s.subVectors(e.c,no),qi.subVectors(Ks,Js),Yi.subVectors($s,Ks),_s.subVectors(Js,$s);let t=[0,-qi.z,qi.y,0,-Yi.z,Yi.y,0,-_s.z,_s.y,qi.z,0,-qi.x,Yi.z,0,-Yi.x,_s.z,0,-_s.x,-qi.y,qi.x,0,-Yi.y,Yi.x,0,-_s.y,_s.x,0];return!vc(t,Js,Ks,$s,la)||(t=[1,0,0,0,1,0,0,0,1],!vc(t,Js,Ks,$s,la))?!1:(ca.crossVectors(qi,Yi),t=[ca.x,ca.y,ca.z],vc(t,Js,Ks,$s,la))}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,Qn).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize(Qn).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()?this:(Ri[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),Ri[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),Ri[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),Ri[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),Ri[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),Ri[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),Ri[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),Ri[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(Ri),this)}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}},Ri=[new x,new x,new x,new x,new x,new x,new x,new x],Qn=new x,aa=new zi,Js=new x,Ks=new x,$s=new x,qi=new x,Yi=new x,_s=new x,no=new x,la=new x,ca=new x,vs=new x;function vc(n,e,t,i,s){for(let r=0,o=n.length-3;r<=o;r+=3){vs.fromArray(n,r);let a=s.x*Math.abs(vs.x)+s.y*Math.abs(vs.y)+s.z*Math.abs(vs.z),l=e.dot(vs),c=t.dot(vs),h=i.dot(vs);if(Math.max(-Math.max(l,c,h),Math.min(l,c,h))>a)return!1}return!0}var Cm=new zi,io=new x,xc=new x,br=class{constructor(e=new x,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){let i=this.center;t!==void 0?i.copy(t):Cm.setFromPoints(e).getCenter(i);let s=0;for(let r=0,o=e.length;r<o;r++)s=Math.max(s,i.distanceToSquared(e[r]));return this.radius=Math.sqrt(s),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){let t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){let i=this.center.distanceToSquared(e);return t.copy(e),i>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius=this.radius*e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;io.subVectors(e,this.center);let t=io.lengthSq();if(t>this.radius*this.radius){let i=Math.sqrt(t),s=(i-this.radius)*.5;this.center.addScaledVector(io,s/i),this.radius+=s}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(xc.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint(io.copy(e.center).add(xc)),this.expandByPoint(io.copy(e.center).sub(xc))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}},Ci=new x,bc=new x,ha=new x,Zi=new x,Mc=new x,ua=new x,Ec=new x,Cs=class{constructor(e=new x,t=new x(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,Ci)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);let i=t.dot(this.direction);return i<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,i)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){let t=Ci.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):(Ci.copy(this.origin).addScaledVector(this.direction,t),Ci.distanceToSquared(e))}distanceSqToSegment(e,t,i,s){bc.copy(e).add(t).multiplyScalar(.5),ha.copy(t).sub(e).normalize(),Zi.copy(this.origin).sub(bc);let r=e.distanceTo(t)*.5,o=-this.direction.dot(ha),a=Zi.dot(this.direction),l=-Zi.dot(ha),c=Zi.lengthSq(),h=Math.abs(1-o*o),f,u,d,g;if(h>0)if(f=o*l-a,u=o*a-l,g=r*h,f>=0)if(u>=-g)if(u<=g){let _=1/h;f*=_,u*=_,d=f*(f+o*u+2*a)+u*(o*f+u+2*l)+c}else u=r,f=Math.max(0,-(o*u+a)),d=-f*f+u*(u+2*l)+c;else u=-r,f=Math.max(0,-(o*u+a)),d=-f*f+u*(u+2*l)+c;else u<=-g?(f=Math.max(0,-(-o*r+a)),u=f>0?-r:Math.min(Math.max(-r,-l),r),d=-f*f+u*(u+2*l)+c):u<=g?(f=0,u=Math.min(Math.max(-r,-l),r),d=u*(u+2*l)+c):(f=Math.max(0,-(o*r+a)),u=f>0?r:Math.min(Math.max(-r,-l),r),d=-f*f+u*(u+2*l)+c);else u=o>0?-r:r,f=Math.max(0,-(o*u+a)),d=-f*f+u*(u+2*l)+c;return i&&i.copy(this.origin).addScaledVector(this.direction,f),s&&s.copy(bc).addScaledVector(ha,u),d}intersectSphere(e,t){Ci.subVectors(e.center,this.origin);let i=Ci.dot(this.direction),s=Ci.dot(Ci)-i*i,r=e.radius*e.radius;if(s>r)return null;let o=Math.sqrt(r-s),a=i-o,l=i+o;return l<0?null:a<0?this.at(l,t):this.at(a,t)}intersectsSphere(e){return this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){let t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;let i=-(this.origin.dot(e.normal)+e.constant)/t;return i>=0?i:null}intersectPlane(e,t){let i=this.distanceToPlane(e);return i===null?null:this.at(i,t)}intersectsPlane(e){let t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let i,s,r,o,a,l,c=1/this.direction.x,h=1/this.direction.y,f=1/this.direction.z,u=this.origin;return c>=0?(i=(e.min.x-u.x)*c,s=(e.max.x-u.x)*c):(i=(e.max.x-u.x)*c,s=(e.min.x-u.x)*c),h>=0?(r=(e.min.y-u.y)*h,o=(e.max.y-u.y)*h):(r=(e.max.y-u.y)*h,o=(e.min.y-u.y)*h),i>o||r>s||((r>i||isNaN(i))&&(i=r),(o<s||isNaN(s))&&(s=o),f>=0?(a=(e.min.z-u.z)*f,l=(e.max.z-u.z)*f):(a=(e.max.z-u.z)*f,l=(e.min.z-u.z)*f),i>l||a>s)||((a>i||i!==i)&&(i=a),(l<s||s!==s)&&(s=l),s<0)?null:this.at(i>=0?i:s,t)}intersectsBox(e){return this.intersectBox(e,Ci)!==null}intersectTriangle(e,t,i,s,r){Mc.subVectors(t,e),ua.subVectors(i,e),Ec.crossVectors(Mc,ua);let o=this.direction.dot(Ec),a;if(o>0){if(s)return null;a=1}else if(o<0)a=-1,o=-o;else return null;Zi.subVectors(this.origin,e);let l=a*this.direction.dot(ua.crossVectors(Zi,ua));if(l<0)return null;let c=a*this.direction.dot(Mc.cross(Zi));if(c<0||l+c>o)return null;let h=-a*Zi.dot(Ec);return h<0?null:this.at(h/o,r)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},Tt=class n{constructor(e,t,i,s,r,o,a,l,c,h,f,u,d,g,_,p){n.prototype.isMatrix4=!0,this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,a,l,c,h,f,u,d,g,_,p)}set(e,t,i,s,r,o,a,l,c,h,f,u,d,g,_,p){let m=this.elements;return m[0]=e,m[4]=t,m[8]=i,m[12]=s,m[1]=r,m[5]=o,m[9]=a,m[13]=l,m[2]=c,m[6]=h,m[10]=f,m[14]=u,m[3]=d,m[7]=g,m[11]=_,m[15]=p,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new n().fromArray(this.elements)}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],t[9]=i[9],t[10]=i[10],t[11]=i[11],t[12]=i[12],t[13]=i[13],t[14]=i[14],t[15]=i[15],this}copyPosition(e){let t=this.elements,i=e.elements;return t[12]=i[12],t[13]=i[13],t[14]=i[14],this}setFromMatrix3(e){let t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,i){return e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),i.setFromMatrixColumn(this,2),this}makeBasis(e,t,i){return this.set(e.x,t.x,i.x,0,e.y,t.y,i.y,0,e.z,t.z,i.z,0,0,0,0,1),this}extractRotation(e){let t=this.elements,i=e.elements,s=1/js.setFromMatrixColumn(e,0).length(),r=1/js.setFromMatrixColumn(e,1).length(),o=1/js.setFromMatrixColumn(e,2).length();return t[0]=i[0]*s,t[1]=i[1]*s,t[2]=i[2]*s,t[3]=0,t[4]=i[4]*r,t[5]=i[5]*r,t[6]=i[6]*r,t[7]=0,t[8]=i[8]*o,t[9]=i[9]*o,t[10]=i[10]*o,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){let t=this.elements,i=e.x,s=e.y,r=e.z,o=Math.cos(i),a=Math.sin(i),l=Math.cos(s),c=Math.sin(s),h=Math.cos(r),f=Math.sin(r);if(e.order==="XYZ"){let u=o*h,d=o*f,g=a*h,_=a*f;t[0]=l*h,t[4]=-l*f,t[8]=c,t[1]=d+g*c,t[5]=u-_*c,t[9]=-a*l,t[2]=_-u*c,t[6]=g+d*c,t[10]=o*l}else if(e.order==="YXZ"){let u=l*h,d=l*f,g=c*h,_=c*f;t[0]=u+_*a,t[4]=g*a-d,t[8]=o*c,t[1]=o*f,t[5]=o*h,t[9]=-a,t[2]=d*a-g,t[6]=_+u*a,t[10]=o*l}else if(e.order==="ZXY"){let u=l*h,d=l*f,g=c*h,_=c*f;t[0]=u-_*a,t[4]=-o*f,t[8]=g+d*a,t[1]=d+g*a,t[5]=o*h,t[9]=_-u*a,t[2]=-o*c,t[6]=a,t[10]=o*l}else if(e.order==="ZYX"){let u=o*h,d=o*f,g=a*h,_=a*f;t[0]=l*h,t[4]=g*c-d,t[8]=u*c+_,t[1]=l*f,t[5]=_*c+u,t[9]=d*c-g,t[2]=-c,t[6]=a*l,t[10]=o*l}else if(e.order==="YZX"){let u=o*l,d=o*c,g=a*l,_=a*c;t[0]=l*h,t[4]=_-u*f,t[8]=g*f+d,t[1]=f,t[5]=o*h,t[9]=-a*h,t[2]=-c*h,t[6]=d*f+g,t[10]=u-_*f}else if(e.order==="XZY"){let u=o*l,d=o*c,g=a*l,_=a*c;t[0]=l*h,t[4]=-f,t[8]=c*h,t[1]=u*f+_,t[5]=o*h,t[9]=d*f-g,t[2]=g*f-d,t[6]=a*h,t[10]=_*f+u}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(Pm,e,Im)}lookAt(e,t,i){let s=this.elements;return Ln.subVectors(e,t),Ln.lengthSq()===0&&(Ln.z=1),Ln.normalize(),Ji.crossVectors(i,Ln),Ji.lengthSq()===0&&(Math.abs(i.z)===1?Ln.x+=1e-4:Ln.z+=1e-4,Ln.normalize(),Ji.crossVectors(i,Ln)),Ji.normalize(),fa.crossVectors(Ln,Ji),s[0]=Ji.x,s[4]=fa.x,s[8]=Ln.x,s[1]=Ji.y,s[5]=fa.y,s[9]=Ln.y,s[2]=Ji.z,s[6]=fa.z,s[10]=Ln.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],a=i[4],l=i[8],c=i[12],h=i[1],f=i[5],u=i[9],d=i[13],g=i[2],_=i[6],p=i[10],m=i[14],b=i[3],y=i[7],E=i[11],L=i[15],I=s[0],w=s[4],D=s[8],M=s[12],v=s[1],P=s[5],z=s[9],W=s[13],A=s[2],B=s[6],H=s[10],Y=s[14],Q=s[3],$=s[7],se=s[11],oe=s[15];return r[0]=o*I+a*v+l*A+c*Q,r[4]=o*w+a*P+l*B+c*$,r[8]=o*D+a*z+l*H+c*se,r[12]=o*M+a*W+l*Y+c*oe,r[1]=h*I+f*v+u*A+d*Q,r[5]=h*w+f*P+u*B+d*$,r[9]=h*D+f*z+u*H+d*se,r[13]=h*M+f*W+u*Y+d*oe,r[2]=g*I+_*v+p*A+m*Q,r[6]=g*w+_*P+p*B+m*$,r[10]=g*D+_*z+p*H+m*se,r[14]=g*M+_*W+p*Y+m*oe,r[3]=b*I+y*v+E*A+L*Q,r[7]=b*w+y*P+E*B+L*$,r[11]=b*D+y*z+E*H+L*se,r[15]=b*M+y*W+E*Y+L*oe,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[4],s=e[8],r=e[12],o=e[1],a=e[5],l=e[9],c=e[13],h=e[2],f=e[6],u=e[10],d=e[14],g=e[3],_=e[7],p=e[11],m=e[15];return g*(+r*l*f-s*c*f-r*a*u+i*c*u+s*a*d-i*l*d)+_*(+t*l*d-t*c*u+r*o*u-s*o*d+s*c*h-r*l*h)+p*(+t*c*f-t*a*d-r*o*f+i*o*d+r*a*h-i*c*h)+m*(-s*a*h-t*l*f+t*a*u+s*o*f-i*o*u+i*l*h)}transpose(){let e=this.elements,t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,i){let s=this.elements;return e.isVector3?(s[12]=e.x,s[13]=e.y,s[14]=e.z):(s[12]=e,s[13]=t,s[14]=i),this}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8],f=e[9],u=e[10],d=e[11],g=e[12],_=e[13],p=e[14],m=e[15],b=f*p*c-_*u*c+_*l*d-a*p*d-f*l*m+a*u*m,y=g*u*c-h*p*c-g*l*d+o*p*d+h*l*m-o*u*m,E=h*_*c-g*f*c+g*a*d-o*_*d-h*a*m+o*f*m,L=g*f*l-h*_*l-g*a*u+o*_*u+h*a*p-o*f*p,I=t*b+i*y+s*E+r*L;if(I===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let w=1/I;return e[0]=b*w,e[1]=(_*u*r-f*p*r-_*s*d+i*p*d+f*s*m-i*u*m)*w,e[2]=(a*p*r-_*l*r+_*s*c-i*p*c-a*s*m+i*l*m)*w,e[3]=(f*l*r-a*u*r-f*s*c+i*u*c+a*s*d-i*l*d)*w,e[4]=y*w,e[5]=(h*p*r-g*u*r+g*s*d-t*p*d-h*s*m+t*u*m)*w,e[6]=(g*l*r-o*p*r-g*s*c+t*p*c+o*s*m-t*l*m)*w,e[7]=(o*u*r-h*l*r+h*s*c-t*u*c-o*s*d+t*l*d)*w,e[8]=E*w,e[9]=(g*f*r-h*_*r-g*i*d+t*_*d+h*i*m-t*f*m)*w,e[10]=(o*_*r-g*a*r+g*i*c-t*_*c-o*i*m+t*a*m)*w,e[11]=(h*a*r-o*f*r-h*i*c+t*f*c+o*i*d-t*a*d)*w,e[12]=L*w,e[13]=(h*_*s-g*f*s+g*i*u-t*_*u-h*i*p+t*f*p)*w,e[14]=(g*a*s-o*_*s-g*i*l+t*_*l+o*i*p-t*a*p)*w,e[15]=(o*f*s-h*a*s+h*i*l-t*f*l-o*i*u+t*a*u)*w,this}scale(e){let t=this.elements,i=e.x,s=e.y,r=e.z;return t[0]*=i,t[4]*=s,t[8]*=r,t[1]*=i,t[5]*=s,t[9]*=r,t[2]*=i,t[6]*=s,t[10]*=r,t[3]*=i,t[7]*=s,t[11]*=r,this}getMaxScaleOnAxis(){let e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],i=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],s=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,i,s))}makeTranslation(e,t,i){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,i,0,0,0,1),this}makeRotationX(e){let t=Math.cos(e),i=Math.sin(e);return this.set(1,0,0,0,0,t,-i,0,0,i,t,0,0,0,0,1),this}makeRotationY(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,0,i,0,0,1,0,0,-i,0,t,0,0,0,0,1),this}makeRotationZ(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,0,i,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){let i=Math.cos(t),s=Math.sin(t),r=1-i,o=e.x,a=e.y,l=e.z,c=r*o,h=r*a;return this.set(c*o+i,c*a-s*l,c*l+s*a,0,c*a+s*l,h*a+i,h*l-s*o,0,c*l-s*a,h*l+s*o,r*l*l+i,0,0,0,0,1),this}makeScale(e,t,i){return this.set(e,0,0,0,0,t,0,0,0,0,i,0,0,0,0,1),this}makeShear(e,t,i,s,r,o){return this.set(1,i,r,0,e,1,o,0,t,s,1,0,0,0,0,1),this}compose(e,t,i){let s=this.elements,r=t._x,o=t._y,a=t._z,l=t._w,c=r+r,h=o+o,f=a+a,u=r*c,d=r*h,g=r*f,_=o*h,p=o*f,m=a*f,b=l*c,y=l*h,E=l*f,L=i.x,I=i.y,w=i.z;return s[0]=(1-(_+m))*L,s[1]=(d+E)*L,s[2]=(g-y)*L,s[3]=0,s[4]=(d-E)*I,s[5]=(1-(u+m))*I,s[6]=(p+b)*I,s[7]=0,s[8]=(g+y)*w,s[9]=(p-b)*w,s[10]=(1-(u+_))*w,s[11]=0,s[12]=e.x,s[13]=e.y,s[14]=e.z,s[15]=1,this}decompose(e,t,i){let s=this.elements,r=js.set(s[0],s[1],s[2]).length(),o=js.set(s[4],s[5],s[6]).length(),a=js.set(s[8],s[9],s[10]).length();this.determinant()<0&&(r=-r),e.x=s[12],e.y=s[13],e.z=s[14],ei.copy(this);let c=1/r,h=1/o,f=1/a;return ei.elements[0]*=c,ei.elements[1]*=c,ei.elements[2]*=c,ei.elements[4]*=h,ei.elements[5]*=h,ei.elements[6]*=h,ei.elements[8]*=f,ei.elements[9]*=f,ei.elements[10]*=f,t.setFromRotationMatrix(ei),i.x=r,i.y=o,i.z=a,this}makePerspective(e,t,i,s,r,o,a=Ui){let l=this.elements,c=2*r/(t-e),h=2*r/(i-s),f=(t+e)/(t-e),u=(i+s)/(i-s),d,g;if(a===Ui)d=-(o+r)/(o-r),g=-2*o*r/(o-r);else if(a===Va)d=-o/(o-r),g=-o*r/(o-r);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+a);return l[0]=c,l[4]=0,l[8]=f,l[12]=0,l[1]=0,l[5]=h,l[9]=u,l[13]=0,l[2]=0,l[6]=0,l[10]=d,l[14]=g,l[3]=0,l[7]=0,l[11]=-1,l[15]=0,this}makeOrthographic(e,t,i,s,r,o,a=Ui){let l=this.elements,c=1/(t-e),h=1/(i-s),f=1/(o-r),u=(t+e)*c,d=(i+s)*h,g,_;if(a===Ui)g=(o+r)*f,_=-2*f;else if(a===Va)g=r*f,_=-1*f;else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+a);return l[0]=2*c,l[4]=0,l[8]=0,l[12]=-u,l[1]=0,l[5]=2*h,l[9]=0,l[13]=-d,l[2]=0,l[6]=0,l[10]=_,l[14]=-g,l[3]=0,l[7]=0,l[11]=0,l[15]=1,this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<16;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<16;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e[t+9]=i[9],e[t+10]=i[10],e[t+11]=i[11],e[t+12]=i[12],e[t+13]=i[13],e[t+14]=i[14],e[t+15]=i[15],e}},js=new x,ei=new Tt,Pm=new x(0,0,0),Im=new x(1,1,1),Ji=new x,fa=new x,Ln=new x,Lf=new Tt,Df=new ln,Za=class n{constructor(e=0,t=0,i=0,s=n.DEFAULT_ORDER){this.isEuler=!0,this._x=e,this._y=t,this._z=i,this._order=s}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,i,s=this._order){return this._x=e,this._y=t,this._z=i,this._order=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,i=!0){let s=e.elements,r=s[0],o=s[4],a=s[8],l=s[1],c=s[5],h=s[9],f=s[2],u=s[6],d=s[10];switch(t){case"XYZ":this._y=Math.asin(Xt(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(-h,d),this._z=Math.atan2(-o,r)):(this._x=Math.atan2(u,c),this._z=0);break;case"YXZ":this._x=Math.asin(-Xt(h,-1,1)),Math.abs(h)<.9999999?(this._y=Math.atan2(a,d),this._z=Math.atan2(l,c)):(this._y=Math.atan2(-f,r),this._z=0);break;case"ZXY":this._x=Math.asin(Xt(u,-1,1)),Math.abs(u)<.9999999?(this._y=Math.atan2(-f,d),this._z=Math.atan2(-o,c)):(this._y=0,this._z=Math.atan2(l,r));break;case"ZYX":this._y=Math.asin(-Xt(f,-1,1)),Math.abs(f)<.9999999?(this._x=Math.atan2(u,d),this._z=Math.atan2(l,r)):(this._x=0,this._z=Math.atan2(-o,c));break;case"YZX":this._z=Math.asin(Xt(l,-1,1)),Math.abs(l)<.9999999?(this._x=Math.atan2(-h,c),this._y=Math.atan2(-f,r)):(this._x=0,this._y=Math.atan2(a,d));break;case"XZY":this._z=Math.asin(-Xt(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(u,c),this._y=Math.atan2(a,r)):(this._x=Math.atan2(-h,d),this._y=0);break;default:console.warn("THREE.Euler: .setFromRotationMatrix() encountered an unknown order: "+t)}return this._order=t,i===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,i){return Lf.makeRotationFromQuaternion(e),this.setFromRotationMatrix(Lf,t,i)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return Df.setFromEuler(this),this.setFromQuaternion(Df,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};Za.DEFAULT_ORDER="XYZ";var xo=class{constructor(){this.mask=1}set(e){this.mask=(1<<e|0)>>>0}enable(e){this.mask|=1<<e|0}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e|0}disable(e){this.mask&=~(1<<e|0)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return(this.mask&(1<<e|0))!==0}},Lm=0,Uf=new x,Qs=new ln,Pi=new Tt,da=new x,so=new x,Dm=new x,Um=new ln,Nf=new x(1,0,0),zf=new x(0,1,0),Of=new x(0,0,1),Nm={type:"added"},zm={type:"removed"},cn=class n extends vi{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:Lm++}),this.uuid=gi(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=n.DEFAULT_UP.clone();let e=new x,t=new Za,i=new ln,s=new x(1,1,1);function r(){i.setFromEuler(t,!1)}function o(){t.setFromQuaternion(i,void 0,!1)}t._onChange(r),i._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:e},rotation:{configurable:!0,enumerable:!0,value:t},quaternion:{configurable:!0,enumerable:!0,value:i},scale:{configurable:!0,enumerable:!0,value:s},modelViewMatrix:{value:new Tt},normalMatrix:{value:new ht}}),this.matrix=new Tt,this.matrixWorld=new Tt,this.matrixAutoUpdate=n.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=n.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new xo,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.userData={}}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return Qs.setFromAxisAngle(e,t),this.quaternion.multiply(Qs),this}rotateOnWorldAxis(e,t){return Qs.setFromAxisAngle(e,t),this.quaternion.premultiply(Qs),this}rotateX(e){return this.rotateOnAxis(Nf,e)}rotateY(e){return this.rotateOnAxis(zf,e)}rotateZ(e){return this.rotateOnAxis(Of,e)}translateOnAxis(e,t){return Uf.copy(e).applyQuaternion(this.quaternion),this.position.add(Uf.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis(Nf,e)}translateY(e){return this.translateOnAxis(zf,e)}translateZ(e){return this.translateOnAxis(Of,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(Pi.copy(this.matrixWorld).invert())}lookAt(e,t,i){e.isVector3?da.copy(e):da.set(e,t,i);let s=this.parent;this.updateWorldMatrix(!0,!1),so.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?Pi.lookAt(so,da,this.up):Pi.lookAt(da,so,this.up),this.quaternion.setFromRotationMatrix(Pi),s&&(Pi.extractRotation(s.matrixWorld),Qs.setFromRotationMatrix(Pi),this.quaternion.premultiply(Qs.invert()))}add(e){if(arguments.length>1){for(let t=0;t<arguments.length;t++)this.add(arguments[t]);return this}return e===this?(console.error("THREE.Object3D.add: object can't be added as a child of itself.",e),this):(e&&e.isObject3D?(e.parent!==null&&e.parent.remove(e),e.parent=this,this.children.push(e),e.dispatchEvent(Nm)):console.error("THREE.Object3D.add: object not an instance of THREE.Object3D.",e),this)}remove(e){if(arguments.length>1){for(let i=0;i<arguments.length;i++)this.remove(arguments[i]);return this}let t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(zm)),this}removeFromParent(){let e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),Pi.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),Pi.multiply(e.parent.matrixWorld)),e.applyMatrix4(Pi),this.add(e),e.updateWorldMatrix(!1,!0),this}getObjectById(e){return this.getObjectByProperty("id",e)}getObjectByName(e){return this.getObjectByProperty("name",e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let i=0,s=this.children.length;i<s;i++){let o=this.children[i].getObjectByProperty(e,t);if(o!==void 0)return o}}getObjectsByProperty(e,t,i=[]){this[e]===t&&i.push(this);let s=this.children;for(let r=0,o=s.length;r<o;r++)s[r].getObjectsByProperty(e,t,i);return i}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(so,e,Dm),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(so,Um,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);let t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}traverse(e){e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverseVisible(e)}traverseAncestors(e){let t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale),this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix),this.matrixWorldNeedsUpdate=!1,e=!0);let t=this.children;for(let i=0,s=t.length;i<s;i++){let r=t[i];(r.matrixWorldAutoUpdate===!0||e===!0)&&r.updateMatrixWorld(e)}}updateWorldMatrix(e,t){let i=this.parent;if(e===!0&&i!==null&&i.matrixWorldAutoUpdate===!0&&i.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix),t===!0){let s=this.children;for(let r=0,o=s.length;r<o;r++){let a=s[r];a.matrixWorldAutoUpdate===!0&&a.updateWorldMatrix(!1,!0)}}}toJSON(e){let t=e===void 0||typeof e=="string",i={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},i.metadata={version:4.6,type:"Object",generator:"Object3D.toJSON"});let s={};s.uuid=this.uuid,s.type=this.type,this.name!==""&&(s.name=this.name),this.castShadow===!0&&(s.castShadow=!0),this.receiveShadow===!0&&(s.receiveShadow=!0),this.visible===!1&&(s.visible=!1),this.frustumCulled===!1&&(s.frustumCulled=!1),this.renderOrder!==0&&(s.renderOrder=this.renderOrder),Object.keys(this.userData).length>0&&(s.userData=this.userData),s.layers=this.layers.mask,s.matrix=this.matrix.toArray(),s.up=this.up.toArray(),this.matrixAutoUpdate===!1&&(s.matrixAutoUpdate=!1),this.isInstancedMesh&&(s.type="InstancedMesh",s.count=this.count,s.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(s.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(s.type="BatchedMesh",s.perObjectFrustumCulled=this.perObjectFrustumCulled,s.sortObjects=this.sortObjects,s.drawRanges=this._drawRanges,s.reservedRanges=this._reservedRanges,s.visibility=this._visibility,s.active=this._active,s.bounds=this._bounds.map(a=>({boxInitialized:a.boxInitialized,boxMin:a.box.min.toArray(),boxMax:a.box.max.toArray(),sphereInitialized:a.sphereInitialized,sphereRadius:a.sphere.radius,sphereCenter:a.sphere.center.toArray()})),s.maxGeometryCount=this._maxGeometryCount,s.maxVertexCount=this._maxVertexCount,s.maxIndexCount=this._maxIndexCount,s.geometryInitialized=this._geometryInitialized,s.geometryCount=this._geometryCount,s.matricesTexture=this._matricesTexture.toJSON(e),this.boundingSphere!==null&&(s.boundingSphere={center:s.boundingSphere.center.toArray(),radius:s.boundingSphere.radius}),this.boundingBox!==null&&(s.boundingBox={min:s.boundingBox.min.toArray(),max:s.boundingBox.max.toArray()}));function r(a,l){return a[l.uuid]===void 0&&(a[l.uuid]=l.toJSON(e)),l.uuid}if(this.isScene)this.background&&(this.background.isColor?s.background=this.background.toJSON():this.background.isTexture&&(s.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(s.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){s.geometry=r(e.geometries,this.geometry);let a=this.geometry.parameters;if(a!==void 0&&a.shapes!==void 0){let l=a.shapes;if(Array.isArray(l))for(let c=0,h=l.length;c<h;c++){let f=l[c];r(e.shapes,f)}else r(e.shapes,l)}}if(this.isSkinnedMesh&&(s.bindMode=this.bindMode,s.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(r(e.skeletons,this.skeleton),s.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){let a=[];for(let l=0,c=this.material.length;l<c;l++)a.push(r(e.materials,this.material[l]));s.material=a}else s.material=r(e.materials,this.material);if(this.children.length>0){s.children=[];for(let a=0;a<this.children.length;a++)s.children.push(this.children[a].toJSON(e).object)}if(this.animations.length>0){s.animations=[];for(let a=0;a<this.animations.length;a++){let l=this.animations[a];s.animations.push(r(e.animations,l))}}if(t){let a=o(e.geometries),l=o(e.materials),c=o(e.textures),h=o(e.images),f=o(e.shapes),u=o(e.skeletons),d=o(e.animations),g=o(e.nodes);a.length>0&&(i.geometries=a),l.length>0&&(i.materials=l),c.length>0&&(i.textures=c),h.length>0&&(i.images=h),f.length>0&&(i.shapes=f),u.length>0&&(i.skeletons=u),d.length>0&&(i.animations=d),g.length>0&&(i.nodes=g)}return i.object=s,i;function o(a){let l=[];for(let c in a){let h=a[c];delete h.metadata,l.push(h)}return l}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let i=0;i<e.children.length;i++){let s=e.children[i];this.add(s.clone())}return this}};cn.DEFAULT_UP=new x(0,1,0);cn.DEFAULT_MATRIX_AUTO_UPDATE=!0;cn.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;var ti=new x,Ii=new x,Sc=new x,Li=new x,er=new x,tr=new x,Ff=new x,Tc=new x,wc=new x,Ac=new x,pa=!1,Ts=class n{constructor(e=new x,t=new x,i=new x){this.a=e,this.b=t,this.c=i}static getNormal(e,t,i,s){s.subVectors(i,t),ti.subVectors(e,t),s.cross(ti);let r=s.lengthSq();return r>0?s.multiplyScalar(1/Math.sqrt(r)):s.set(0,0,0)}static getBarycoord(e,t,i,s,r){ti.subVectors(s,t),Ii.subVectors(i,t),Sc.subVectors(e,t);let o=ti.dot(ti),a=ti.dot(Ii),l=ti.dot(Sc),c=Ii.dot(Ii),h=Ii.dot(Sc),f=o*c-a*a;if(f===0)return r.set(0,0,0),null;let u=1/f,d=(c*l-a*h)*u,g=(o*h-a*l)*u;return r.set(1-d-g,g,d)}static containsPoint(e,t,i,s){return this.getBarycoord(e,t,i,s,Li)===null?!1:Li.x>=0&&Li.y>=0&&Li.x+Li.y<=1}static getUV(e,t,i,s,r,o,a,l){return pa===!1&&(console.warn("THREE.Triangle.getUV() has been renamed to THREE.Triangle.getInterpolation()."),pa=!0),this.getInterpolation(e,t,i,s,r,o,a,l)}static getInterpolation(e,t,i,s,r,o,a,l){return this.getBarycoord(e,t,i,s,Li)===null?(l.x=0,l.y=0,"z"in l&&(l.z=0),"w"in l&&(l.w=0),null):(l.setScalar(0),l.addScaledVector(r,Li.x),l.addScaledVector(o,Li.y),l.addScaledVector(a,Li.z),l)}static isFrontFacing(e,t,i,s){return ti.subVectors(i,t),Ii.subVectors(e,t),ti.cross(Ii).dot(s)<0}set(e,t,i){return this.a.copy(e),this.b.copy(t),this.c.copy(i),this}setFromPointsAndIndices(e,t,i,s){return this.a.copy(e[t]),this.b.copy(e[i]),this.c.copy(e[s]),this}setFromAttributeAndIndices(e,t,i,s){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,i),this.c.fromBufferAttribute(e,s),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return ti.subVectors(this.c,this.b),Ii.subVectors(this.a,this.b),ti.cross(Ii).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(e){return n.getNormal(this.a,this.b,this.c,e)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(e,t){return n.getBarycoord(e,this.a,this.b,this.c,t)}getUV(e,t,i,s,r){return pa===!1&&(console.warn("THREE.Triangle.getUV() has been renamed to THREE.Triangle.getInterpolation()."),pa=!0),n.getInterpolation(e,this.a,this.b,this.c,t,i,s,r)}getInterpolation(e,t,i,s,r){return n.getInterpolation(e,this.a,this.b,this.c,t,i,s,r)}containsPoint(e){return n.containsPoint(e,this.a,this.b,this.c)}isFrontFacing(e){return n.isFrontFacing(this.a,this.b,this.c,e)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){let i=this.a,s=this.b,r=this.c,o,a;er.subVectors(s,i),tr.subVectors(r,i),Tc.subVectors(e,i);let l=er.dot(Tc),c=tr.dot(Tc);if(l<=0&&c<=0)return t.copy(i);wc.subVectors(e,s);let h=er.dot(wc),f=tr.dot(wc);if(h>=0&&f<=h)return t.copy(s);let u=l*f-h*c;if(u<=0&&l>=0&&h<=0)return o=l/(l-h),t.copy(i).addScaledVector(er,o);Ac.subVectors(e,r);let d=er.dot(Ac),g=tr.dot(Ac);if(g>=0&&d<=g)return t.copy(r);let _=d*c-l*g;if(_<=0&&c>=0&&g<=0)return a=c/(c-g),t.copy(i).addScaledVector(tr,a);let p=h*g-d*f;if(p<=0&&f-h>=0&&d-g>=0)return Ff.subVectors(r,s),a=(f-h)/(f-h+(d-g)),t.copy(s).addScaledVector(Ff,a);let m=1/(p+_+u);return o=_*m,a=u*m,t.copy(i).addScaledVector(er,o).addScaledVector(tr,a)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}},kd={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},Ki={h:0,s:0,l:0},ma={h:0,s:0,l:0};function Rc(n,e,t){return t<0&&(t+=1),t>1&&(t-=1),t<1/6?n+(e-n)*6*t:t<1/2?e:t<2/3?n+(e-n)*6*(2/3-t):n}var ge=class{constructor(e,t,i){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,i)}set(e,t,i){if(t===void 0&&i===void 0){let s=e;s&&s.isColor?this.copy(s):typeof s=="number"?this.setHex(s):typeof s=="string"&&this.setStyle(s)}else this.setRGB(e,t,i);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=Ht){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,vt.toWorkingColorSpace(this,t),this}setRGB(e,t,i,s=vt.workingColorSpace){return this.r=e,this.g=t,this.b=i,vt.toWorkingColorSpace(this,s),this}setHSL(e,t,i,s=vt.workingColorSpace){if(e=Vh(e,1),t=Xt(t,0,1),i=Xt(i,0,1),t===0)this.r=this.g=this.b=i;else{let r=i<=.5?i*(1+t):i+t-i*t,o=2*i-r;this.r=Rc(o,r,e+1/3),this.g=Rc(o,r,e),this.b=Rc(o,r,e-1/3)}return vt.toWorkingColorSpace(this,s),this}setStyle(e,t=Ht){function i(r){r!==void 0&&parseFloat(r)<1&&console.warn("THREE.Color: Alpha component of "+e+" will be ignored.")}let s;if(s=/^(\w+)\(([^\)]*)\)/.exec(e)){let r,o=s[1],a=s[2];switch(o){case"rgb":case"rgba":if(r=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setRGB(Math.min(255,parseInt(r[1],10))/255,Math.min(255,parseInt(r[2],10))/255,Math.min(255,parseInt(r[3],10))/255,t);if(r=/^\s*(\d+)\%\s*,\s*(\d+)\%\s*,\s*(\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setRGB(Math.min(100,parseInt(r[1],10))/100,Math.min(100,parseInt(r[2],10))/100,Math.min(100,parseInt(r[3],10))/100,t);break;case"hsl":case"hsla":if(r=/^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\%\s*,\s*(\d*\.?\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setHSL(parseFloat(r[1])/360,parseFloat(r[2])/100,parseFloat(r[3])/100,t);break;default:console.warn("THREE.Color: Unknown color model "+e)}}else if(s=/^\#([A-Fa-f\d]+)$/.exec(e)){let r=s[1],o=r.length;if(o===3)return this.setRGB(parseInt(r.charAt(0),16)/15,parseInt(r.charAt(1),16)/15,parseInt(r.charAt(2),16)/15,t);if(o===6)return this.setHex(parseInt(r,16),t);console.warn("THREE.Color: Invalid hex color "+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=Ht){let i=kd[e.toLowerCase()];return i!==void 0?this.setHex(i,t):console.warn("THREE.Color: Unknown color "+e),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=gr(e.r),this.g=gr(e.g),this.b=gr(e.b),this}copyLinearToSRGB(e){return this.r=gc(e.r),this.g=gc(e.g),this.b=gc(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=Ht){return vt.fromWorkingColorSpace(pn.copy(this),e),Math.round(Xt(pn.r*255,0,255))*65536+Math.round(Xt(pn.g*255,0,255))*256+Math.round(Xt(pn.b*255,0,255))}getHexString(e=Ht){return("000000"+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=vt.workingColorSpace){vt.fromWorkingColorSpace(pn.copy(this),t);let i=pn.r,s=pn.g,r=pn.b,o=Math.max(i,s,r),a=Math.min(i,s,r),l,c,h=(a+o)/2;if(a===o)l=0,c=0;else{let f=o-a;switch(c=h<=.5?f/(o+a):f/(2-o-a),o){case i:l=(s-r)/f+(s<r?6:0);break;case s:l=(r-i)/f+2;break;case r:l=(i-s)/f+4;break}l/=6}return e.h=l,e.s=c,e.l=h,e}getRGB(e,t=vt.workingColorSpace){return vt.fromWorkingColorSpace(pn.copy(this),t),e.r=pn.r,e.g=pn.g,e.b=pn.b,e}getStyle(e=Ht){vt.fromWorkingColorSpace(pn.copy(this),e);let t=pn.r,i=pn.g,s=pn.b;return e!==Ht?`color(${e} ${t.toFixed(3)} ${i.toFixed(3)} ${s.toFixed(3)})`:`rgb(${Math.round(t*255)},${Math.round(i*255)},${Math.round(s*255)})`}offsetHSL(e,t,i){return this.getHSL(Ki),this.setHSL(Ki.h+e,Ki.s+t,Ki.l+i)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,i){return this.r=e.r+(t.r-e.r)*i,this.g=e.g+(t.g-e.g)*i,this.b=e.b+(t.b-e.b)*i,this}lerpHSL(e,t){this.getHSL(Ki),e.getHSL(ma);let i=uo(Ki.h,ma.h,t),s=uo(Ki.s,ma.s,t),r=uo(Ki.l,ma.l,t);return this.setHSL(i,s,r),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){let t=this.r,i=this.g,s=this.b,r=e.elements;return this.r=r[0]*t+r[3]*i+r[6]*s,this.g=r[1]*t+r[4]*i+r[7]*s,this.b=r[2]*t+r[5]*i+r[8]*s,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},pn=new ge;ge.NAMES=kd;var Om=0,xi=class extends vi{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:Om++}),this.uuid=gi(),this.name="",this.type="Material",this.blending=es,this.side=yi,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=Wc,this.blendDst=Xc,this.blendEquation=Es,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new ge(0,0,0),this.blendAlpha=0,this.depthFunc=za,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=Tf,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=Ys,this.stencilZFail=Ys,this.stencilZPass=Ys,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBuild(){}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(let t in e){let i=e[t];if(i===void 0){console.warn(`THREE.Material: parameter '${t}' has value of undefined.`);continue}let s=this[t];if(s===void 0){console.warn(`THREE.Material: '${t}' is not a property of THREE.${this.type}.`);continue}s&&s.isColor?s.set(i):s&&s.isVector3&&i&&i.isVector3?s.copy(i):this[t]=i}}toJSON(e){let t=e===void 0||typeof e=="string";t&&(e={textures:{},images:{}});let i={metadata:{version:4.6,type:"Material",generator:"Material.toJSON"}};i.uuid=this.uuid,i.type=this.type,this.name!==""&&(i.name=this.name),this.color&&this.color.isColor&&(i.color=this.color.getHex()),this.roughness!==void 0&&(i.roughness=this.roughness),this.metalness!==void 0&&(i.metalness=this.metalness),this.sheen!==void 0&&(i.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(i.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(i.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(i.emissive=this.emissive.getHex()),this.emissiveIntensity&&this.emissiveIntensity!==1&&(i.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(i.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(i.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(i.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(i.shininess=this.shininess),this.clearcoat!==void 0&&(i.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(i.clearcoatRoughness=this.clearcoatRoughness),this.clearcoatMap&&this.clearcoatMap.isTexture&&(i.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(i.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(i.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,i.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.iridescence!==void 0&&(i.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(i.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessRange!==void 0&&(i.iridescenceThicknessRange=this.iridescenceThicknessRange),this.iridescenceMap&&this.iridescenceMap.isTexture&&(i.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(i.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(i.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(i.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(i.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(i.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(i.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(i.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(i.lightMap=this.lightMap.toJSON(e).uuid,i.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(i.aoMap=this.aoMap.toJSON(e).uuid,i.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(i.bumpMap=this.bumpMap.toJSON(e).uuid,i.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(i.normalMap=this.normalMap.toJSON(e).uuid,i.normalMapType=this.normalMapType,i.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(i.displacementMap=this.displacementMap.toJSON(e).uuid,i.displacementScale=this.displacementScale,i.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(i.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(i.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(i.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(i.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(i.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(i.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(i.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(i.combine=this.combine)),this.envMapIntensity!==void 0&&(i.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(i.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(i.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(i.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(i.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(i.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(i.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(i.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&this.attenuationDistance!==1/0&&(i.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(i.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(i.size=this.size),this.shadowSide!==null&&(i.shadowSide=this.shadowSide),this.sizeAttenuation!==void 0&&(i.sizeAttenuation=this.sizeAttenuation),this.blending!==es&&(i.blending=this.blending),this.side!==yi&&(i.side=this.side),this.vertexColors===!0&&(i.vertexColors=!0),this.opacity<1&&(i.opacity=this.opacity),this.transparent===!0&&(i.transparent=!0),this.blendSrc!==Wc&&(i.blendSrc=this.blendSrc),this.blendDst!==Xc&&(i.blendDst=this.blendDst),this.blendEquation!==Es&&(i.blendEquation=this.blendEquation),this.blendSrcAlpha!==null&&(i.blendSrcAlpha=this.blendSrcAlpha),this.blendDstAlpha!==null&&(i.blendDstAlpha=this.blendDstAlpha),this.blendEquationAlpha!==null&&(i.blendEquationAlpha=this.blendEquationAlpha),this.blendColor&&this.blendColor.isColor&&(i.blendColor=this.blendColor.getHex()),this.blendAlpha!==0&&(i.blendAlpha=this.blendAlpha),this.depthFunc!==za&&(i.depthFunc=this.depthFunc),this.depthTest===!1&&(i.depthTest=this.depthTest),this.depthWrite===!1&&(i.depthWrite=this.depthWrite),this.colorWrite===!1&&(i.colorWrite=this.colorWrite),this.stencilWriteMask!==255&&(i.stencilWriteMask=this.stencilWriteMask),this.stencilFunc!==Tf&&(i.stencilFunc=this.stencilFunc),this.stencilRef!==0&&(i.stencilRef=this.stencilRef),this.stencilFuncMask!==255&&(i.stencilFuncMask=this.stencilFuncMask),this.stencilFail!==Ys&&(i.stencilFail=this.stencilFail),this.stencilZFail!==Ys&&(i.stencilZFail=this.stencilZFail),this.stencilZPass!==Ys&&(i.stencilZPass=this.stencilZPass),this.stencilWrite===!0&&(i.stencilWrite=this.stencilWrite),this.rotation!==void 0&&this.rotation!==0&&(i.rotation=this.rotation),this.polygonOffset===!0&&(i.polygonOffset=!0),this.polygonOffsetFactor!==0&&(i.polygonOffsetFactor=this.polygonOffsetFactor),this.polygonOffsetUnits!==0&&(i.polygonOffsetUnits=this.polygonOffsetUnits),this.linewidth!==void 0&&this.linewidth!==1&&(i.linewidth=this.linewidth),this.dashSize!==void 0&&(i.dashSize=this.dashSize),this.gapSize!==void 0&&(i.gapSize=this.gapSize),this.scale!==void 0&&(i.scale=this.scale),this.dithering===!0&&(i.dithering=!0),this.alphaTest>0&&(i.alphaTest=this.alphaTest),this.alphaHash===!0&&(i.alphaHash=!0),this.alphaToCoverage===!0&&(i.alphaToCoverage=!0),this.premultipliedAlpha===!0&&(i.premultipliedAlpha=!0),this.forceSinglePass===!0&&(i.forceSinglePass=!0),this.wireframe===!0&&(i.wireframe=!0),this.wireframeLinewidth>1&&(i.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!=="round"&&(i.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!=="round"&&(i.wireframeLinejoin=this.wireframeLinejoin),this.flatShading===!0&&(i.flatShading=!0),this.visible===!1&&(i.visible=!1),this.toneMapped===!1&&(i.toneMapped=!1),this.fog===!1&&(i.fog=!1),Object.keys(this.userData).length>0&&(i.userData=this.userData);function s(r){let o=[];for(let a in r){let l=r[a];delete l.metadata,o.push(l)}return o}if(t){let r=s(e.textures),o=s(e.images);r.length>0&&(i.textures=r),o.length>0&&(i.images=o)}return i}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;let t=e.clippingPlanes,i=null;if(t!==null){let s=t.length;i=new Array(s);for(let r=0;r!==s;++r)i[r]=t[r].clone()}return this.clippingPlanes=i,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(e){e===!0&&this.version++}},qt=class extends xi{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new ge(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.combine=wd,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}};var Wt=new x,ga=new j,gn=class{constructor(e,t,i=!1){if(Array.isArray(e))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,this.name="",this.array=e,this.itemSize=t,this.count=e!==void 0?e.length/t:0,this.normalized=i,this.usage=Jc,this._updateRange={offset:0,count:-1},this.updateRanges=[],this.gpuType=ji,this.version=0}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}get updateRange(){return console.warn("THREE.BufferAttribute: updateRange() is deprecated and will be removed in r169. Use addUpdateRange() instead."),this._updateRange}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this}copyAt(e,t,i){e*=this.itemSize,i*=t.itemSize;for(let s=0,r=this.itemSize;s<r;s++)this.array[e+s]=t.array[i+s];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,i=this.count;t<i;t++)ga.fromBufferAttribute(this,t),ga.applyMatrix3(e),this.setXY(t,ga.x,ga.y);else if(this.itemSize===3)for(let t=0,i=this.count;t<i;t++)Wt.fromBufferAttribute(this,t),Wt.applyMatrix3(e),this.setXYZ(t,Wt.x,Wt.y,Wt.z);return this}applyMatrix4(e){for(let t=0,i=this.count;t<i;t++)Wt.fromBufferAttribute(this,t),Wt.applyMatrix4(e),this.setXYZ(t,Wt.x,Wt.y,Wt.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)Wt.fromBufferAttribute(this,t),Wt.applyNormalMatrix(e),this.setXYZ(t,Wt.x,Wt.y,Wt.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)Wt.fromBufferAttribute(this,t),Wt.transformDirection(e),this.setXYZ(t,Wt.x,Wt.y,Wt.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let i=this.array[e*this.itemSize+t];return this.normalized&&(i=pi(i,this.array)),i}setComponent(e,t,i){return this.normalized&&(i=St(i,this.array)),this.array[e*this.itemSize+t]=i,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=pi(t,this.array)),t}setX(e,t){return this.normalized&&(t=St(t,this.array)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=pi(t,this.array)),t}setY(e,t){return this.normalized&&(t=St(t,this.array)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=pi(t,this.array)),t}setZ(e,t){return this.normalized&&(t=St(t,this.array)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=pi(t,this.array)),t}setW(e,t){return this.normalized&&(t=St(t,this.array)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,i){return e*=this.itemSize,this.normalized&&(t=St(t,this.array),i=St(i,this.array)),this.array[e+0]=t,this.array[e+1]=i,this}setXYZ(e,t,i,s){return e*=this.itemSize,this.normalized&&(t=St(t,this.array),i=St(i,this.array),s=St(s,this.array)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this}setXYZW(e,t,i,s,r){return e*=this.itemSize,this.normalized&&(t=St(t,this.array),i=St(i,this.array),s=St(s,this.array),r=St(r,this.array)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this.array[e+3]=r,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return this.name!==""&&(e.name=this.name),this.usage!==Jc&&(e.usage=this.usage),e}};var Ja=class extends gn{constructor(e,t,i){super(new Uint16Array(e),t,i)}};var Ka=class extends gn{constructor(e,t,i){super(new Uint32Array(e),t,i)}};var je=class extends gn{constructor(e,t,i){super(new Float32Array(e),t,i)}};var Fm=0,Hn=new Tt,Cc=new cn,nr=new x,Dn=new zi,ro=new zi,tn=new x,Lt=class n extends vi{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:Fm++}),this.uuid=gi(),this.name="",this.type="BufferGeometry",this.index=null,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={}}getIndex(){return this.index}setIndex(e){return Array.isArray(e)?this.index=new(Fd(e)?Ka:Ja)(e,1):this.index=e,this}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,i=0){this.groups.push({start:e,count:t,materialIndex:i})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){let t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);let i=this.attributes.normal;if(i!==void 0){let r=new ht().getNormalMatrix(e);i.applyNormalMatrix(r),i.needsUpdate=!0}let s=this.attributes.tangent;return s!==void 0&&(s.transformDirection(e),s.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}applyQuaternion(e){return Hn.makeRotationFromQuaternion(e),this.applyMatrix4(Hn),this}rotateX(e){return Hn.makeRotationX(e),this.applyMatrix4(Hn),this}rotateY(e){return Hn.makeRotationY(e),this.applyMatrix4(Hn),this}rotateZ(e){return Hn.makeRotationZ(e),this.applyMatrix4(Hn),this}translate(e,t,i){return Hn.makeTranslation(e,t,i),this.applyMatrix4(Hn),this}scale(e,t,i){return Hn.makeScale(e,t,i),this.applyMatrix4(Hn),this}lookAt(e){return Cc.lookAt(e),Cc.updateMatrix(),this.applyMatrix4(Cc.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(nr).negate(),this.translate(nr.x,nr.y,nr.z),this}setFromPoints(e){let t=[];for(let i=0,s=e.length;i<s;i++){let r=e[i];t.push(r.x,r.y,r.z||0)}return this.setAttribute("position",new je(t,3)),this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new zi);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error('THREE.BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box. Alternatively set "mesh.frustumCulled" to "false".',this),this.boundingBox.set(new x(-1/0,-1/0,-1/0),new x(1/0,1/0,1/0));return}if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let i=0,s=t.length;i<s;i++){let r=t[i];Dn.setFromBufferAttribute(r),this.morphTargetsRelative?(tn.addVectors(this.boundingBox.min,Dn.min),this.boundingBox.expandByPoint(tn),tn.addVectors(this.boundingBox.max,Dn.max),this.boundingBox.expandByPoint(tn)):(this.boundingBox.expandByPoint(Dn.min),this.boundingBox.expandByPoint(Dn.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&console.error('THREE.BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new br);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error('THREE.BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere. Alternatively set "mesh.frustumCulled" to "false".',this),this.boundingSphere.set(new x,1/0);return}if(e){let i=this.boundingSphere.center;if(Dn.setFromBufferAttribute(e),t)for(let r=0,o=t.length;r<o;r++){let a=t[r];ro.setFromBufferAttribute(a),this.morphTargetsRelative?(tn.addVectors(Dn.min,ro.min),Dn.expandByPoint(tn),tn.addVectors(Dn.max,ro.max),Dn.expandByPoint(tn)):(Dn.expandByPoint(ro.min),Dn.expandByPoint(ro.max))}Dn.getCenter(i);let s=0;for(let r=0,o=e.count;r<o;r++)tn.fromBufferAttribute(e,r),s=Math.max(s,i.distanceToSquared(tn));if(t)for(let r=0,o=t.length;r<o;r++){let a=t[r],l=this.morphTargetsRelative;for(let c=0,h=a.count;c<h;c++)tn.fromBufferAttribute(a,c),l&&(nr.fromBufferAttribute(e,c),tn.add(nr)),s=Math.max(s,i.distanceToSquared(tn))}this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius)&&console.error('THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){let e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){console.error("THREE.BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}let i=e.array,s=t.position.array,r=t.normal.array,o=t.uv.array,a=s.length/3;this.hasAttribute("tangent")===!1&&this.setAttribute("tangent",new gn(new Float32Array(4*a),4));let l=this.getAttribute("tangent").array,c=[],h=[];for(let v=0;v<a;v++)c[v]=new x,h[v]=new x;let f=new x,u=new x,d=new x,g=new j,_=new j,p=new j,m=new x,b=new x;function y(v,P,z){f.fromArray(s,v*3),u.fromArray(s,P*3),d.fromArray(s,z*3),g.fromArray(o,v*2),_.fromArray(o,P*2),p.fromArray(o,z*2),u.sub(f),d.sub(f),_.sub(g),p.sub(g);let W=1/(_.x*p.y-p.x*_.y);isFinite(W)&&(m.copy(u).multiplyScalar(p.y).addScaledVector(d,-_.y).multiplyScalar(W),b.copy(d).multiplyScalar(_.x).addScaledVector(u,-p.x).multiplyScalar(W),c[v].add(m),c[P].add(m),c[z].add(m),h[v].add(b),h[P].add(b),h[z].add(b))}let E=this.groups;E.length===0&&(E=[{start:0,count:i.length}]);for(let v=0,P=E.length;v<P;++v){let z=E[v],W=z.start,A=z.count;for(let B=W,H=W+A;B<H;B+=3)y(i[B+0],i[B+1],i[B+2])}let L=new x,I=new x,w=new x,D=new x;function M(v){w.fromArray(r,v*3),D.copy(w);let P=c[v];L.copy(P),L.sub(w.multiplyScalar(w.dot(P))).normalize(),I.crossVectors(D,P);let W=I.dot(h[v])<0?-1:1;l[v*4]=L.x,l[v*4+1]=L.y,l[v*4+2]=L.z,l[v*4+3]=W}for(let v=0,P=E.length;v<P;++v){let z=E[v],W=z.start,A=z.count;for(let B=W,H=W+A;B<H;B+=3)M(i[B+0]),M(i[B+1]),M(i[B+2])}}computeVertexNormals(){let e=this.index,t=this.getAttribute("position");if(t!==void 0){let i=this.getAttribute("normal");if(i===void 0)i=new gn(new Float32Array(t.count*3),3),this.setAttribute("normal",i);else for(let u=0,d=i.count;u<d;u++)i.setXYZ(u,0,0,0);let s=new x,r=new x,o=new x,a=new x,l=new x,c=new x,h=new x,f=new x;if(e)for(let u=0,d=e.count;u<d;u+=3){let g=e.getX(u+0),_=e.getX(u+1),p=e.getX(u+2);s.fromBufferAttribute(t,g),r.fromBufferAttribute(t,_),o.fromBufferAttribute(t,p),h.subVectors(o,r),f.subVectors(s,r),h.cross(f),a.fromBufferAttribute(i,g),l.fromBufferAttribute(i,_),c.fromBufferAttribute(i,p),a.add(h),l.add(h),c.add(h),i.setXYZ(g,a.x,a.y,a.z),i.setXYZ(_,l.x,l.y,l.z),i.setXYZ(p,c.x,c.y,c.z)}else for(let u=0,d=t.count;u<d;u+=3)s.fromBufferAttribute(t,u+0),r.fromBufferAttribute(t,u+1),o.fromBufferAttribute(t,u+2),h.subVectors(o,r),f.subVectors(s,r),h.cross(f),i.setXYZ(u+0,h.x,h.y,h.z),i.setXYZ(u+1,h.x,h.y,h.z),i.setXYZ(u+2,h.x,h.y,h.z);this.normalizeNormals(),i.needsUpdate=!0}}normalizeNormals(){let e=this.attributes.normal;for(let t=0,i=e.count;t<i;t++)tn.fromBufferAttribute(e,t),tn.normalize(),e.setXYZ(t,tn.x,tn.y,tn.z)}toNonIndexed(){function e(a,l){let c=a.array,h=a.itemSize,f=a.normalized,u=new c.constructor(l.length*h),d=0,g=0;for(let _=0,p=l.length;_<p;_++){a.isInterleavedBufferAttribute?d=l[_]*a.data.stride+a.offset:d=l[_]*h;for(let m=0;m<h;m++)u[g++]=c[d++]}return new gn(u,h,f)}if(this.index===null)return console.warn("THREE.BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;let t=new n,i=this.index.array,s=this.attributes;for(let a in s){let l=s[a],c=e(l,i);t.setAttribute(a,c)}let r=this.morphAttributes;for(let a in r){let l=[],c=r[a];for(let h=0,f=c.length;h<f;h++){let u=c[h],d=e(u,i);l.push(d)}t.morphAttributes[a]=l}t.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;for(let a=0,l=o.length;a<l;a++){let c=o[a];t.addGroup(c.start,c.count,c.materialIndex)}return t}toJSON(){let e={metadata:{version:4.6,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(e.uuid=this.uuid,e.type=this.type,this.name!==""&&(e.name=this.name),Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0){let l=this.parameters;for(let c in l)l[c]!==void 0&&(e[c]=l[c]);return e}e.data={attributes:{}};let t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});let i=this.attributes;for(let l in i){let c=i[l];e.data.attributes[l]=c.toJSON(e.data)}let s={},r=!1;for(let l in this.morphAttributes){let c=this.morphAttributes[l],h=[];for(let f=0,u=c.length;f<u;f++){let d=c[f];h.push(d.toJSON(e.data))}h.length>0&&(s[l]=h,r=!0)}r&&(e.data.morphAttributes=s,e.data.morphTargetsRelative=this.morphTargetsRelative);let o=this.groups;o.length>0&&(e.data.groups=JSON.parse(JSON.stringify(o)));let a=this.boundingSphere;return a!==null&&(e.data.boundingSphere={center:a.center.toArray(),radius:a.radius}),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let t={};this.name=e.name;let i=e.index;i!==null&&this.setIndex(i.clone(t));let s=e.attributes;for(let c in s){let h=s[c];this.setAttribute(c,h.clone(t))}let r=e.morphAttributes;for(let c in r){let h=[],f=r[c];for(let u=0,d=f.length;u<d;u++)h.push(f[u].clone(t));this.morphAttributes[c]=h}this.morphTargetsRelative=e.morphTargetsRelative;let o=e.groups;for(let c=0,h=o.length;c<h;c++){let f=o[c];this.addGroup(f.start,f.count,f.materialIndex)}let a=e.boundingBox;a!==null&&(this.boundingBox=a.clone());let l=e.boundingSphere;return l!==null&&(this.boundingSphere=l.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this}dispose(){this.dispatchEvent({type:"dispose"})}},kf=new Tt,xs=new Cs,ya=new br,Bf=new x,ir=new x,sr=new x,rr=new x,Pc=new x,_a=new x,va=new j,xa=new j,ba=new j,Hf=new x,Vf=new x,Gf=new x,Ma=new x,Ea=new x,tt=class extends cn{constructor(e=new Lt,t=new qt){super(),this.isMesh=!0,this.type="Mesh",this.geometry=e,this.material=t,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0&&(this.morphTargetInfluences=e.morphTargetInfluences.slice()),e.morphTargetDictionary!==void 0&&(this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary)),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}getVertexPosition(e,t){let i=this.geometry,s=i.attributes.position,r=i.morphAttributes.position,o=i.morphTargetsRelative;t.fromBufferAttribute(s,e);let a=this.morphTargetInfluences;if(r&&a){_a.set(0,0,0);for(let l=0,c=r.length;l<c;l++){let h=a[l],f=r[l];h!==0&&(Pc.fromBufferAttribute(f,e),o?_a.addScaledVector(Pc,h):_a.addScaledVector(Pc.sub(t),h))}t.add(_a)}return t}raycast(e,t){let i=this.geometry,s=this.material,r=this.matrixWorld;s!==void 0&&(i.boundingSphere===null&&i.computeBoundingSphere(),ya.copy(i.boundingSphere),ya.applyMatrix4(r),xs.copy(e.ray).recast(e.near),!(ya.containsPoint(xs.origin)===!1&&(xs.intersectSphere(ya,Bf)===null||xs.origin.distanceToSquared(Bf)>(e.far-e.near)**2))&&(kf.copy(r).invert(),xs.copy(e.ray).applyMatrix4(kf),!(i.boundingBox!==null&&xs.intersectsBox(i.boundingBox)===!1)&&this._computeIntersections(e,t,xs)))}_computeIntersections(e,t,i){let s,r=this.geometry,o=this.material,a=r.index,l=r.attributes.position,c=r.attributes.uv,h=r.attributes.uv1,f=r.attributes.normal,u=r.groups,d=r.drawRange;if(a!==null)if(Array.isArray(o))for(let g=0,_=u.length;g<_;g++){let p=u[g],m=o[p.materialIndex],b=Math.max(p.start,d.start),y=Math.min(a.count,Math.min(p.start+p.count,d.start+d.count));for(let E=b,L=y;E<L;E+=3){let I=a.getX(E),w=a.getX(E+1),D=a.getX(E+2);s=Sa(this,m,e,i,c,h,f,I,w,D),s&&(s.faceIndex=Math.floor(E/3),s.face.materialIndex=p.materialIndex,t.push(s))}}else{let g=Math.max(0,d.start),_=Math.min(a.count,d.start+d.count);for(let p=g,m=_;p<m;p+=3){let b=a.getX(p),y=a.getX(p+1),E=a.getX(p+2);s=Sa(this,o,e,i,c,h,f,b,y,E),s&&(s.faceIndex=Math.floor(p/3),t.push(s))}}else if(l!==void 0)if(Array.isArray(o))for(let g=0,_=u.length;g<_;g++){let p=u[g],m=o[p.materialIndex],b=Math.max(p.start,d.start),y=Math.min(l.count,Math.min(p.start+p.count,d.start+d.count));for(let E=b,L=y;E<L;E+=3){let I=E,w=E+1,D=E+2;s=Sa(this,m,e,i,c,h,f,I,w,D),s&&(s.faceIndex=Math.floor(E/3),s.face.materialIndex=p.materialIndex,t.push(s))}}else{let g=Math.max(0,d.start),_=Math.min(l.count,d.start+d.count);for(let p=g,m=_;p<m;p+=3){let b=p,y=p+1,E=p+2;s=Sa(this,o,e,i,c,h,f,b,y,E),s&&(s.faceIndex=Math.floor(p/3),t.push(s))}}}};function km(n,e,t,i,s,r,o,a){let l;if(e.side===Zt?l=i.intersectTriangle(o,r,s,!0,a):l=i.intersectTriangle(s,r,o,e.side===yi,a),l===null)return null;Ea.copy(a),Ea.applyMatrix4(n.matrixWorld);let c=t.ray.origin.distanceTo(Ea);return c<t.near||c>t.far?null:{distance:c,point:Ea.clone(),object:n}}function Sa(n,e,t,i,s,r,o,a,l,c){n.getVertexPosition(a,ir),n.getVertexPosition(l,sr),n.getVertexPosition(c,rr);let h=km(n,e,t,i,ir,sr,rr,Ma);if(h){s&&(va.fromBufferAttribute(s,a),xa.fromBufferAttribute(s,l),ba.fromBufferAttribute(s,c),h.uv=Ts.getInterpolation(Ma,ir,sr,rr,va,xa,ba,new j)),r&&(va.fromBufferAttribute(r,a),xa.fromBufferAttribute(r,l),ba.fromBufferAttribute(r,c),h.uv1=Ts.getInterpolation(Ma,ir,sr,rr,va,xa,ba,new j),h.uv2=h.uv1),o&&(Hf.fromBufferAttribute(o,a),Vf.fromBufferAttribute(o,l),Gf.fromBufferAttribute(o,c),h.normal=Ts.getInterpolation(Ma,ir,sr,rr,Hf,Vf,Gf,new x),h.normal.dot(i.direction)>0&&h.normal.multiplyScalar(-1));let f={a,b:l,c,normal:new x,materialIndex:0};Ts.getNormal(ir,sr,rr,f.normal),h.face=f}return h}var Wn=class n extends Lt{constructor(e=1,t=1,i=1,s=1,r=1,o=1){super(),this.type="BoxGeometry",this.parameters={width:e,height:t,depth:i,widthSegments:s,heightSegments:r,depthSegments:o};let a=this;s=Math.floor(s),r=Math.floor(r),o=Math.floor(o);let l=[],c=[],h=[],f=[],u=0,d=0;g("z","y","x",-1,-1,i,t,e,o,r,0),g("z","y","x",1,-1,i,t,-e,o,r,1),g("x","z","y",1,1,e,i,t,s,o,2),g("x","z","y",1,-1,e,i,-t,s,o,3),g("x","y","z",1,-1,e,t,i,s,r,4),g("x","y","z",-1,-1,e,t,-i,s,r,5),this.setIndex(l),this.setAttribute("position",new je(c,3)),this.setAttribute("normal",new je(h,3)),this.setAttribute("uv",new je(f,2));function g(_,p,m,b,y,E,L,I,w,D,M){let v=E/w,P=L/D,z=E/2,W=L/2,A=I/2,B=w+1,H=D+1,Y=0,Q=0,$=new x;for(let se=0;se<H;se++){let oe=se*P-W;for(let pe=0;pe<B;pe++){let q=pe*v-z;$[_]=q*b,$[p]=oe*y,$[m]=A,c.push($.x,$.y,$.z),$[_]=0,$[p]=0,$[m]=I>0?1:-1,h.push($.x,$.y,$.z),f.push(pe/w),f.push(1-se/D),Y+=1}}for(let se=0;se<D;se++)for(let oe=0;oe<w;oe++){let pe=u+oe+B*se,q=u+oe+B*(se+1),ne=u+(oe+1)+B*(se+1),Me=u+(oe+1)+B*se;l.push(pe,q,Me),l.push(q,ne,Me),Q+=6}a.addGroup(d,Q,M),d+=Q,u+=Y}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.depth,e.widthSegments,e.heightSegments,e.depthSegments)}};function Mr(n){let e={};for(let t in n){e[t]={};for(let i in n[t]){let s=n[t][i];s&&(s.isColor||s.isMatrix3||s.isMatrix4||s.isVector2||s.isVector3||s.isVector4||s.isTexture||s.isQuaternion)?s.isRenderTargetTexture?(console.warn("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),e[t][i]=null):e[t][i]=s.clone():Array.isArray(s)?e[t][i]=s.slice():e[t][i]=s}}return e}function En(n){let e={};for(let t=0;t<n.length;t++){let i=Mr(n[t]);for(let s in i)e[s]=i[s]}return e}function Bm(n){let e=[];for(let t=0;t<n.length;t++)e.push(n[t].clone());return e}function Bd(n){return n.getRenderTarget()===null?n.outputColorSpace:vt.workingColorSpace}var os={clone:Mr,merge:En},Hm=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,Vm=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,Yt=class extends xi{constructor(e){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=Hm,this.fragmentShader=Vm,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={derivatives:!1,fragDepth:!1,drawBuffers:!1,shaderTextureLOD:!1,clipCullDistance:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=Mr(e.uniforms),this.uniformsGroups=Bm(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this}toJSON(e){let t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(let s in this.uniforms){let o=this.uniforms[s].value;o&&o.isTexture?t.uniforms[s]={type:"t",value:o.toJSON(e).uuid}:o&&o.isColor?t.uniforms[s]={type:"c",value:o.getHex()}:o&&o.isVector2?t.uniforms[s]={type:"v2",value:o.toArray()}:o&&o.isVector3?t.uniforms[s]={type:"v3",value:o.toArray()}:o&&o.isVector4?t.uniforms[s]={type:"v4",value:o.toArray()}:o&&o.isMatrix3?t.uniforms[s]={type:"m3",value:o.toArray()}:o&&o.isMatrix4?t.uniforms[s]={type:"m4",value:o.toArray()}:t.uniforms[s]={value:o}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;let i={};for(let s in this.extensions)this.extensions[s]===!0&&(i[s]=!0);return Object.keys(i).length>0&&(t.extensions=i),t}},$a=class extends cn{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new Tt,this.projectionMatrix=new Tt,this.projectionMatrixInverse=new Tt,this.coordinateSystem=Ui}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorldInverse.copy(this.matrixWorld).invert()}updateWorldMatrix(e,t){super.updateWorldMatrix(e,t),this.matrixWorldInverse.copy(this.matrixWorld).invert()}clone(){return new this.constructor().copy(this)}},mn=class extends $a{constructor(e=50,t=1,i=.1,s=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=e,this.zoom=1,this.near=i,this.far=s,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){let t=.5*this.getFilmHeight()/e;this.fov=vo*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){let e=Math.tan(ho*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return vo*2*Math.atan(Math.tan(ho*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}setViewOffset(e,t,i,s,r,o){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=this.near,t=e*Math.tan(ho*.5*this.fov)/this.zoom,i=2*t,s=this.aspect*i,r=-.5*s,o=this.view;if(this.view!==null&&this.view.enabled){let l=o.fullWidth,c=o.fullHeight;r+=o.offsetX*s/l,t-=o.offsetY*i/c,s*=o.width/l,i*=o.height/c}let a=this.filmOffset;a!==0&&(r+=e*a/this.getFilmWidth()),this.projectionMatrix.makePerspective(r,r+s,t,t-i,e,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}},or=-90,ar=1,eh=class extends cn{constructor(e,t,i){super(),this.type="CubeCamera",this.renderTarget=i,this.coordinateSystem=null,this.activeMipmapLevel=0;let s=new mn(or,ar,e,t);s.layers=this.layers,this.add(s);let r=new mn(or,ar,e,t);r.layers=this.layers,this.add(r);let o=new mn(or,ar,e,t);o.layers=this.layers,this.add(o);let a=new mn(or,ar,e,t);a.layers=this.layers,this.add(a);let l=new mn(or,ar,e,t);l.layers=this.layers,this.add(l);let c=new mn(or,ar,e,t);c.layers=this.layers,this.add(c)}updateCoordinateSystem(){let e=this.coordinateSystem,t=this.children.concat(),[i,s,r,o,a,l]=t;for(let c of t)this.remove(c);if(e===Ui)i.up.set(0,1,0),i.lookAt(1,0,0),s.up.set(0,1,0),s.lookAt(-1,0,0),r.up.set(0,0,-1),r.lookAt(0,1,0),o.up.set(0,0,1),o.lookAt(0,-1,0),a.up.set(0,1,0),a.lookAt(0,0,1),l.up.set(0,1,0),l.lookAt(0,0,-1);else if(e===Va)i.up.set(0,-1,0),i.lookAt(-1,0,0),s.up.set(0,-1,0),s.lookAt(1,0,0),r.up.set(0,0,1),r.lookAt(0,1,0),o.up.set(0,0,-1),o.lookAt(0,-1,0),a.up.set(0,-1,0),a.lookAt(0,0,1),l.up.set(0,-1,0),l.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+e);for(let c of t)this.add(c),c.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();let{renderTarget:i,activeMipmapLevel:s}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());let[r,o,a,l,c,h]=this.children,f=e.getRenderTarget(),u=e.getActiveCubeFace(),d=e.getActiveMipmapLevel(),g=e.xr.enabled;e.xr.enabled=!1;let _=i.texture.generateMipmaps;i.texture.generateMipmaps=!1,e.setRenderTarget(i,0,s),e.render(t,r),e.setRenderTarget(i,1,s),e.render(t,o),e.setRenderTarget(i,2,s),e.render(t,a),e.setRenderTarget(i,3,s),e.render(t,l),e.setRenderTarget(i,4,s),e.render(t,c),i.texture.generateMipmaps=_,e.setRenderTarget(i,5,s),e.render(t,h),e.setRenderTarget(f,u,d),e.xr.enabled=g,i.texture.needsPMREMUpdate=!0}},ja=class extends Gn{constructor(e,t,i,s,r,o,a,l,c,h){e=e!==void 0?e:[],t=t!==void 0?t:_r,super(e,t,i,s,r,o,a,l,c,h),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}},th=class extends an{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;let i={width:e,height:e,depth:1},s=[i,i,i,i,i,i];t.encoding!==void 0&&(fo("THREE.WebGLCubeRenderTarget: option.encoding has been replaced by option.colorSpace."),t.colorSpace=t.encoding===Rs?Ht:Rn),this.texture=new ja(s,t.mapping,t.wrapS,t.wrapT,t.magFilter,t.minFilter,t.format,t.type,t.anisotropy,t.colorSpace),this.texture.isRenderTargetTexture=!0,this.texture.generateMipmaps=t.generateMipmaps!==void 0?t.generateMipmaps:!1,this.texture.minFilter=t.minFilter!==void 0?t.minFilter:Vn}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;let i={uniforms:{tEquirect:{value:null}},vertexShader:`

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
			`},s=new Wn(5,5,5),r=new Yt({name:"CubemapFromEquirect",uniforms:Mr(i.uniforms),vertexShader:i.vertexShader,fragmentShader:i.fragmentShader,side:Zt,blending:mi});r.uniforms.tEquirect.value=t;let o=new tt(s,r),a=t.minFilter;return t.minFilter===_o&&(t.minFilter=Vn),new eh(1,10,this).update(e,o),t.minFilter=a,o.geometry.dispose(),o.material.dispose(),this}clear(e,t,i,s){let r=e.getRenderTarget();for(let o=0;o<6;o++)e.setRenderTarget(this,o),e.clear(t,i,s);e.setRenderTarget(r)}},Ic=new x,Gm=new x,Wm=new ht,Un=class{constructor(e=new x(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,i,s){return this.normal.set(e,t,i),this.constant=s,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,i){let s=Ic.subVectors(i,t).cross(Gm.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(s,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){let e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t){let i=e.delta(Ic),s=this.normal.dot(i);if(s===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;let r=-(e.start.dot(this.normal)+this.constant)/s;return r<0||r>1?null:t.copy(e.start).addScaledVector(i,r)}intersectsLine(e){let t=this.distanceToPoint(e.start),i=this.distanceToPoint(e.end);return t<0&&i>0||i<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){let i=t||Wm.getNormalMatrix(e),s=this.coplanarPoint(Ic).applyMatrix4(e),r=this.normal.applyMatrix3(i).normalize();return this.constant=-s.dot(r),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}},bs=new br,Ta=new x,bo=class{constructor(e=new Un,t=new Un,i=new Un,s=new Un,r=new Un,o=new Un){this.planes=[e,t,i,s,r,o]}set(e,t,i,s,r,o){let a=this.planes;return a[0].copy(e),a[1].copy(t),a[2].copy(i),a[3].copy(s),a[4].copy(r),a[5].copy(o),this}copy(e){let t=this.planes;for(let i=0;i<6;i++)t[i].copy(e.planes[i]);return this}setFromProjectionMatrix(e,t=Ui){let i=this.planes,s=e.elements,r=s[0],o=s[1],a=s[2],l=s[3],c=s[4],h=s[5],f=s[6],u=s[7],d=s[8],g=s[9],_=s[10],p=s[11],m=s[12],b=s[13],y=s[14],E=s[15];if(i[0].setComponents(l-r,u-c,p-d,E-m).normalize(),i[1].setComponents(l+r,u+c,p+d,E+m).normalize(),i[2].setComponents(l+o,u+h,p+g,E+b).normalize(),i[3].setComponents(l-o,u-h,p-g,E-b).normalize(),i[4].setComponents(l-a,u-f,p-_,E-y).normalize(),t===Ui)i[5].setComponents(l+a,u+f,p+_,E+y).normalize();else if(t===Va)i[5].setComponents(a,f,_,y).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),bs.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{let t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),bs.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(bs)}intersectsSprite(e){return bs.center.set(0,0,0),bs.radius=.7071067811865476,bs.applyMatrix4(e.matrixWorld),this.intersectsSphere(bs)}intersectsSphere(e){let t=this.planes,i=e.center,s=-e.radius;for(let r=0;r<6;r++)if(t[r].distanceToPoint(i)<s)return!1;return!0}intersectsBox(e){let t=this.planes;for(let i=0;i<6;i++){let s=t[i];if(Ta.x=s.normal.x>0?e.max.x:e.min.x,Ta.y=s.normal.y>0?e.max.y:e.min.y,Ta.z=s.normal.z>0?e.max.z:e.min.z,s.distanceToPoint(Ta)<0)return!1}return!0}containsPoint(e){let t=this.planes;for(let i=0;i<6;i++)if(t[i].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}};function Hd(){let n=null,e=!1,t=null,i=null;function s(r,o){t(r,o),i=n.requestAnimationFrame(s)}return{start:function(){e!==!0&&t!==null&&(i=n.requestAnimationFrame(s),e=!0)},stop:function(){n.cancelAnimationFrame(i),e=!1},setAnimationLoop:function(r){t=r},setContext:function(r){n=r}}}function Xm(n,e){let t=e.isWebGL2,i=new WeakMap;function s(c,h){let f=c.array,u=c.usage,d=f.byteLength,g=n.createBuffer();n.bindBuffer(h,g),n.bufferData(h,f,u),c.onUploadCallback();let _;if(f instanceof Float32Array)_=n.FLOAT;else if(f instanceof Uint16Array)if(c.isFloat16BufferAttribute)if(t)_=n.HALF_FLOAT;else throw new Error("THREE.WebGLAttributes: Usage of Float16BufferAttribute requires WebGL2.");else _=n.UNSIGNED_SHORT;else if(f instanceof Int16Array)_=n.SHORT;else if(f instanceof Uint32Array)_=n.UNSIGNED_INT;else if(f instanceof Int32Array)_=n.INT;else if(f instanceof Int8Array)_=n.BYTE;else if(f instanceof Uint8Array)_=n.UNSIGNED_BYTE;else if(f instanceof Uint8ClampedArray)_=n.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+f);return{buffer:g,type:_,bytesPerElement:f.BYTES_PER_ELEMENT,version:c.version,size:d}}function r(c,h,f){let u=h.array,d=h._updateRange,g=h.updateRanges;if(n.bindBuffer(f,c),d.count===-1&&g.length===0&&n.bufferSubData(f,0,u),g.length!==0){for(let _=0,p=g.length;_<p;_++){let m=g[_];t?n.bufferSubData(f,m.start*u.BYTES_PER_ELEMENT,u,m.start,m.count):n.bufferSubData(f,m.start*u.BYTES_PER_ELEMENT,u.subarray(m.start,m.start+m.count))}h.clearUpdateRanges()}d.count!==-1&&(t?n.bufferSubData(f,d.offset*u.BYTES_PER_ELEMENT,u,d.offset,d.count):n.bufferSubData(f,d.offset*u.BYTES_PER_ELEMENT,u.subarray(d.offset,d.offset+d.count)),d.count=-1),h.onUploadCallback()}function o(c){return c.isInterleavedBufferAttribute&&(c=c.data),i.get(c)}function a(c){c.isInterleavedBufferAttribute&&(c=c.data);let h=i.get(c);h&&(n.deleteBuffer(h.buffer),i.delete(c))}function l(c,h){if(c.isGLBufferAttribute){let u=i.get(c);(!u||u.version<c.version)&&i.set(c,{buffer:c.buffer,type:c.type,bytesPerElement:c.elementSize,version:c.version});return}c.isInterleavedBufferAttribute&&(c=c.data);let f=i.get(c);if(f===void 0)i.set(c,s(c,h));else if(f.version<c.version){if(f.size!==c.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");r(f.buffer,c,h),f.version=c.version}}return{get:o,remove:a,update:l}}var yn=class n extends Lt{constructor(e=1,t=1,i=1,s=1){super(),this.type="PlaneGeometry",this.parameters={width:e,height:t,widthSegments:i,heightSegments:s};let r=e/2,o=t/2,a=Math.floor(i),l=Math.floor(s),c=a+1,h=l+1,f=e/a,u=t/l,d=[],g=[],_=[],p=[];for(let m=0;m<h;m++){let b=m*u-o;for(let y=0;y<c;y++){let E=y*f-r;g.push(E,-b,0),_.push(0,0,1),p.push(y/a),p.push(1-m/l)}}for(let m=0;m<l;m++)for(let b=0;b<a;b++){let y=b+c*m,E=b+c*(m+1),L=b+1+c*(m+1),I=b+1+c*m;d.push(y,E,I),d.push(E,L,I)}this.setIndex(d),this.setAttribute("position",new je(g,3)),this.setAttribute("normal",new je(_,3)),this.setAttribute("uv",new je(p,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.widthSegments,e.heightSegments)}},qm=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,Ym=`#ifdef USE_ALPHAHASH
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
#endif`,Zm=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,Jm=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,Km=`#ifdef USE_ALPHATEST
	if ( diffuseColor.a < alphaTest ) discard;
#endif`,$m=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,jm=`#ifdef USE_AOMAP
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
#endif`,Qm=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,eg=`#ifdef USE_BATCHING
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
#endif`,tg=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( batchId );
#endif`,ng=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,ig=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,sg=`float G_BlinnPhong_Implicit( ) {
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
} // validated`,rg=`#ifdef USE_IRIDESCENCE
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
#endif`,og=`#ifdef USE_BUMPMAP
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
#endif`,ag=`#if NUM_CLIPPING_PLANES > 0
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
#endif`,lg=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,cg=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,hg=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,ug=`#if defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#elif defined( USE_COLOR )
	diffuseColor.rgb *= vColor;
#endif`,fg=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR )
	varying vec3 vColor;
#endif`,dg=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
	varying vec3 vColor;
#endif`,pg=`#if defined( USE_COLOR_ALPHA )
	vColor = vec4( 1.0 );
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
	vColor = vec3( 1.0 );
#endif
#ifdef USE_COLOR
	vColor *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.xyz *= instanceColor.xyz;
#endif`,mg=`#define PI 3.141592653589793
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
} // validated`,gg=`#ifdef ENVMAP_TYPE_CUBE_UV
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
#endif`,yg=`vec3 transformedNormal = objectNormal;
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
#endif`,_g=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,vg=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,xg=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,bg=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,Mg="gl_FragColor = linearToOutputTexel( gl_FragColor );",Eg=`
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
}`,Sg=`#ifdef USE_ENVMAP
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
#endif`,Tg=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform float flipEnvMap;
	#ifdef ENVMAP_TYPE_CUBE
		uniform samplerCube envMap;
	#else
		uniform sampler2D envMap;
	#endif
	
#endif`,wg=`#ifdef USE_ENVMAP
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
#endif`,Ag=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,Rg=`#ifdef USE_ENVMAP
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
#endif`,Cg=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,Pg=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,Ig=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,Lg=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,Dg=`#ifdef USE_GRADIENTMAP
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
}`,Ug=`#ifdef USE_LIGHTMAP
	vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
	vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
	reflectedLight.indirectDiffuse += lightMapIrradiance;
#endif`,Ng=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,zg=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,Og=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,Fg=`uniform bool receiveShadow;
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
#endif`,kg=`#ifdef USE_ENVMAP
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
#endif`,Bg=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,Hg=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,Vg=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,Gg=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,Wg=`PhysicalMaterial material;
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
#endif`,Xg=`struct PhysicalMaterial {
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
}`,qg=`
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
#endif`,Yg=`#if defined( RE_IndirectDiffuse )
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
#endif`,Zg=`#if defined( RE_IndirectDiffuse )
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,Jg=`#if defined( USE_LOGDEPTHBUF ) && defined( USE_LOGDEPTHBUF_EXT )
	gl_FragDepthEXT = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,Kg=`#if defined( USE_LOGDEPTHBUF ) && defined( USE_LOGDEPTHBUF_EXT )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,$g=`#ifdef USE_LOGDEPTHBUF
	#ifdef USE_LOGDEPTHBUF_EXT
		varying float vFragDepth;
		varying float vIsPerspective;
	#else
		uniform float logDepthBufFC;
	#endif
#endif`,jg=`#ifdef USE_LOGDEPTHBUF
	#ifdef USE_LOGDEPTHBUF_EXT
		vFragDepth = 1.0 + gl_Position.w;
		vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
	#else
		if ( isPerspectiveMatrix( projectionMatrix ) ) {
			gl_Position.z = log2( max( EPSILON, gl_Position.w + 1.0 ) ) * logDepthBufFC - 1.0;
			gl_Position.z *= gl_Position.w;
		}
	#endif
#endif`,Qg=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = vec4( mix( pow( sampledDiffuseColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), sampledDiffuseColor.rgb * 0.0773993808, vec3( lessThanEqual( sampledDiffuseColor.rgb, vec3( 0.04045 ) ) ) ), sampledDiffuseColor.w );
	
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,ey=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,ty=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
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
#endif`,ny=`#if defined( USE_POINTS_UV )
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
#endif`,iy=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,sy=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,ry=`#if defined( USE_MORPHCOLORS ) && defined( MORPHTARGETS_TEXTURE )
	vColor *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,oy=`#ifdef USE_MORPHNORMALS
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
#endif`,ay=`#ifdef USE_MORPHTARGETS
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
#endif`,ly=`#ifdef USE_MORPHTARGETS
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
#endif`,cy=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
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
vec3 nonPerturbedNormal = normal;`,hy=`#ifdef USE_NORMALMAP_OBJECTSPACE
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
#endif`,uy=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,fy=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,dy=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
	#endif
#endif`,py=`#ifdef USE_NORMALMAP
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
#endif`,my=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,gy=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,yy=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,_y=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,vy=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,xy=`vec3 packNormalToRGB( const in vec3 normal ) {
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
}`,by=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,My=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,Ey=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,Sy=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,Ty=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,wy=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,Ay=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,Ry=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,Cy=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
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
#endif`,Py=`float getShadowMask() {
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
}`,Iy=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,Ly=`#ifdef USE_SKINNING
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
#endif`,Dy=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,Uy=`#ifdef USE_SKINNING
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
#endif`,Ny=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,zy=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,Oy=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,Fy=`#ifndef saturate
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
vec3 CustomToneMapping( vec3 color ) { return color; }`,ky=`#ifdef USE_TRANSMISSION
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
#endif`,By=`#ifdef USE_TRANSMISSION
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
#endif`,Hy=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,Vy=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,Gy=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,Wy=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,Xy=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,qy=`uniform sampler2D t2D;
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
}`,Yy=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,Zy=`#ifdef ENVMAP_TYPE_CUBE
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
}`,Jy=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,Ky=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,$y=`#include <common>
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
}`,jy=`#if DEPTH_PACKING == 3200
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
}`,Qy=`#define DISTANCE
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
}`,e_=`#define DISTANCE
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
}`,t_=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,n_=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,i_=`uniform float scale;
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
}`,s_=`uniform vec3 diffuse;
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
}`,r_=`#include <common>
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
}`,o_=`uniform vec3 diffuse;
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
}`,a_=`#define LAMBERT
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
}`,l_=`#define LAMBERT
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
}`,c_=`#define MATCAP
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
}`,h_=`#define MATCAP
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
}`,u_=`#define NORMAL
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
}`,f_=`#define NORMAL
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
}`,d_=`#define PHONG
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
}`,p_=`#define PHONG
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
}`,m_=`#define STANDARD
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
}`,g_=`#define STANDARD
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
}`,y_=`#define TOON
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
}`,__=`#define TOON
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
}`,v_=`uniform float size;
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
}`,x_=`uniform vec3 diffuse;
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
}`,b_=`#include <common>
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
}`,M_=`uniform vec3 color;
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
}`,E_=`uniform float rotation;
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
}`,S_=`uniform vec3 diffuse;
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
}`,nt={alphahash_fragment:qm,alphahash_pars_fragment:Ym,alphamap_fragment:Zm,alphamap_pars_fragment:Jm,alphatest_fragment:Km,alphatest_pars_fragment:$m,aomap_fragment:jm,aomap_pars_fragment:Qm,batching_pars_vertex:eg,batching_vertex:tg,begin_vertex:ng,beginnormal_vertex:ig,bsdfs:sg,iridescence_fragment:rg,bumpmap_pars_fragment:og,clipping_planes_fragment:ag,clipping_planes_pars_fragment:lg,clipping_planes_pars_vertex:cg,clipping_planes_vertex:hg,color_fragment:ug,color_pars_fragment:fg,color_pars_vertex:dg,color_vertex:pg,common:mg,cube_uv_reflection_fragment:gg,defaultnormal_vertex:yg,displacementmap_pars_vertex:_g,displacementmap_vertex:vg,emissivemap_fragment:xg,emissivemap_pars_fragment:bg,colorspace_fragment:Mg,colorspace_pars_fragment:Eg,envmap_fragment:Sg,envmap_common_pars_fragment:Tg,envmap_pars_fragment:wg,envmap_pars_vertex:Ag,envmap_physical_pars_fragment:kg,envmap_vertex:Rg,fog_vertex:Cg,fog_pars_vertex:Pg,fog_fragment:Ig,fog_pars_fragment:Lg,gradientmap_pars_fragment:Dg,lightmap_fragment:Ug,lightmap_pars_fragment:Ng,lights_lambert_fragment:zg,lights_lambert_pars_fragment:Og,lights_pars_begin:Fg,lights_toon_fragment:Bg,lights_toon_pars_fragment:Hg,lights_phong_fragment:Vg,lights_phong_pars_fragment:Gg,lights_physical_fragment:Wg,lights_physical_pars_fragment:Xg,lights_fragment_begin:qg,lights_fragment_maps:Yg,lights_fragment_end:Zg,logdepthbuf_fragment:Jg,logdepthbuf_pars_fragment:Kg,logdepthbuf_pars_vertex:$g,logdepthbuf_vertex:jg,map_fragment:Qg,map_pars_fragment:ey,map_particle_fragment:ty,map_particle_pars_fragment:ny,metalnessmap_fragment:iy,metalnessmap_pars_fragment:sy,morphcolor_vertex:ry,morphnormal_vertex:oy,morphtarget_pars_vertex:ay,morphtarget_vertex:ly,normal_fragment_begin:cy,normal_fragment_maps:hy,normal_pars_fragment:uy,normal_pars_vertex:fy,normal_vertex:dy,normalmap_pars_fragment:py,clearcoat_normal_fragment_begin:my,clearcoat_normal_fragment_maps:gy,clearcoat_pars_fragment:yy,iridescence_pars_fragment:_y,opaque_fragment:vy,packing:xy,premultiplied_alpha_fragment:by,project_vertex:My,dithering_fragment:Ey,dithering_pars_fragment:Sy,roughnessmap_fragment:Ty,roughnessmap_pars_fragment:wy,shadowmap_pars_fragment:Ay,shadowmap_pars_vertex:Ry,shadowmap_vertex:Cy,shadowmask_pars_fragment:Py,skinbase_vertex:Iy,skinning_pars_vertex:Ly,skinning_vertex:Dy,skinnormal_vertex:Uy,specularmap_fragment:Ny,specularmap_pars_fragment:zy,tonemapping_fragment:Oy,tonemapping_pars_fragment:Fy,transmission_fragment:ky,transmission_pars_fragment:By,uv_pars_fragment:Hy,uv_pars_vertex:Vy,uv_vertex:Gy,worldpos_vertex:Wy,background_vert:Xy,background_frag:qy,backgroundCube_vert:Yy,backgroundCube_frag:Zy,cube_vert:Jy,cube_frag:Ky,depth_vert:$y,depth_frag:jy,distanceRGBA_vert:Qy,distanceRGBA_frag:e_,equirect_vert:t_,equirect_frag:n_,linedashed_vert:i_,linedashed_frag:s_,meshbasic_vert:r_,meshbasic_frag:o_,meshlambert_vert:a_,meshlambert_frag:l_,meshmatcap_vert:c_,meshmatcap_frag:h_,meshnormal_vert:u_,meshnormal_frag:f_,meshphong_vert:d_,meshphong_frag:p_,meshphysical_vert:m_,meshphysical_frag:g_,meshtoon_vert:y_,meshtoon_frag:__,points_vert:v_,points_frag:x_,shadow_vert:b_,shadow_frag:M_,sprite_vert:E_,sprite_frag:S_},Ee={common:{diffuse:{value:new ge(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new ht},alphaMap:{value:null},alphaMapTransform:{value:new ht},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new ht}},envmap:{envMap:{value:null},flipEnvMap:{value:-1},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new ht}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new ht}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new ht},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new ht},normalScale:{value:new j(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new ht},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new ht}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new ht}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new ht}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new ge(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMap:{value:[]},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotShadowMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMap:{value:[]},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null}},points:{diffuse:{value:new ge(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new ht},alphaTest:{value:0},uvTransform:{value:new ht}},sprite:{diffuse:{value:new ge(16777215)},opacity:{value:1},center:{value:new j(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new ht},alphaMap:{value:null},alphaMapTransform:{value:new ht},alphaTest:{value:0}}},di={basic:{uniforms:En([Ee.common,Ee.specularmap,Ee.envmap,Ee.aomap,Ee.lightmap,Ee.fog]),vertexShader:nt.meshbasic_vert,fragmentShader:nt.meshbasic_frag},lambert:{uniforms:En([Ee.common,Ee.specularmap,Ee.envmap,Ee.aomap,Ee.lightmap,Ee.emissivemap,Ee.bumpmap,Ee.normalmap,Ee.displacementmap,Ee.fog,Ee.lights,{emissive:{value:new ge(0)}}]),vertexShader:nt.meshlambert_vert,fragmentShader:nt.meshlambert_frag},phong:{uniforms:En([Ee.common,Ee.specularmap,Ee.envmap,Ee.aomap,Ee.lightmap,Ee.emissivemap,Ee.bumpmap,Ee.normalmap,Ee.displacementmap,Ee.fog,Ee.lights,{emissive:{value:new ge(0)},specular:{value:new ge(1118481)},shininess:{value:30}}]),vertexShader:nt.meshphong_vert,fragmentShader:nt.meshphong_frag},standard:{uniforms:En([Ee.common,Ee.envmap,Ee.aomap,Ee.lightmap,Ee.emissivemap,Ee.bumpmap,Ee.normalmap,Ee.displacementmap,Ee.roughnessmap,Ee.metalnessmap,Ee.fog,Ee.lights,{emissive:{value:new ge(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:nt.meshphysical_vert,fragmentShader:nt.meshphysical_frag},toon:{uniforms:En([Ee.common,Ee.aomap,Ee.lightmap,Ee.emissivemap,Ee.bumpmap,Ee.normalmap,Ee.displacementmap,Ee.gradientmap,Ee.fog,Ee.lights,{emissive:{value:new ge(0)}}]),vertexShader:nt.meshtoon_vert,fragmentShader:nt.meshtoon_frag},matcap:{uniforms:En([Ee.common,Ee.bumpmap,Ee.normalmap,Ee.displacementmap,Ee.fog,{matcap:{value:null}}]),vertexShader:nt.meshmatcap_vert,fragmentShader:nt.meshmatcap_frag},points:{uniforms:En([Ee.points,Ee.fog]),vertexShader:nt.points_vert,fragmentShader:nt.points_frag},dashed:{uniforms:En([Ee.common,Ee.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:nt.linedashed_vert,fragmentShader:nt.linedashed_frag},depth:{uniforms:En([Ee.common,Ee.displacementmap]),vertexShader:nt.depth_vert,fragmentShader:nt.depth_frag},normal:{uniforms:En([Ee.common,Ee.bumpmap,Ee.normalmap,Ee.displacementmap,{opacity:{value:1}}]),vertexShader:nt.meshnormal_vert,fragmentShader:nt.meshnormal_frag},sprite:{uniforms:En([Ee.sprite,Ee.fog]),vertexShader:nt.sprite_vert,fragmentShader:nt.sprite_frag},background:{uniforms:{uvTransform:{value:new ht},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:nt.background_vert,fragmentShader:nt.background_frag},backgroundCube:{uniforms:{envMap:{value:null},flipEnvMap:{value:-1},backgroundBlurriness:{value:0},backgroundIntensity:{value:1}},vertexShader:nt.backgroundCube_vert,fragmentShader:nt.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:nt.cube_vert,fragmentShader:nt.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:nt.equirect_vert,fragmentShader:nt.equirect_frag},distanceRGBA:{uniforms:En([Ee.common,Ee.displacementmap,{referencePosition:{value:new x},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:nt.distanceRGBA_vert,fragmentShader:nt.distanceRGBA_frag},shadow:{uniforms:En([Ee.lights,Ee.fog,{color:{value:new ge(0)},opacity:{value:1}}]),vertexShader:nt.shadow_vert,fragmentShader:nt.shadow_frag}};di.physical={uniforms:En([di.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new ht},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new ht},clearcoatNormalScale:{value:new j(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new ht},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new ht},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new ht},sheen:{value:0},sheenColor:{value:new ge(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new ht},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new ht},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new ht},transmissionSamplerSize:{value:new j},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new ht},attenuationDistance:{value:0},attenuationColor:{value:new ge(0)},specularColor:{value:new ge(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new ht},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new ht},anisotropyVector:{value:new j},anisotropyMap:{value:null},anisotropyMapTransform:{value:new ht}}]),vertexShader:nt.meshphysical_vert,fragmentShader:nt.meshphysical_frag};var wa={r:0,b:0,g:0};function T_(n,e,t,i,s,r,o){let a=new ge(0),l=r===!0?0:1,c,h,f=null,u=0,d=null;function g(p,m){let b=!1,y=m.isScene===!0?m.background:null;y&&y.isTexture&&(y=(m.backgroundBlurriness>0?t:e).get(y)),y===null?_(a,l):y&&y.isColor&&(_(y,1),b=!0);let E=n.xr.getEnvironmentBlendMode();E==="additive"?i.buffers.color.setClear(0,0,0,1,o):E==="alpha-blend"&&i.buffers.color.setClear(0,0,0,0,o),(n.autoClear||b)&&n.clear(n.autoClearColor,n.autoClearDepth,n.autoClearStencil),y&&(y.isCubeTexture||y.mapping===ml)?(h===void 0&&(h=new tt(new Wn(1,1,1),new Yt({name:"BackgroundCubeMaterial",uniforms:Mr(di.backgroundCube.uniforms),vertexShader:di.backgroundCube.vertexShader,fragmentShader:di.backgroundCube.fragmentShader,side:Zt,depthTest:!1,depthWrite:!1,fog:!1})),h.geometry.deleteAttribute("normal"),h.geometry.deleteAttribute("uv"),h.onBeforeRender=function(L,I,w){this.matrixWorld.copyPosition(w.matrixWorld)},Object.defineProperty(h.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),s.update(h)),h.material.uniforms.envMap.value=y,h.material.uniforms.flipEnvMap.value=y.isCubeTexture&&y.isRenderTargetTexture===!1?-1:1,h.material.uniforms.backgroundBlurriness.value=m.backgroundBlurriness,h.material.uniforms.backgroundIntensity.value=m.backgroundIntensity,h.material.toneMapped=vt.getTransfer(y.colorSpace)!==Ct,(f!==y||u!==y.version||d!==n.toneMapping)&&(h.material.needsUpdate=!0,f=y,u=y.version,d=n.toneMapping),h.layers.enableAll(),p.unshift(h,h.geometry,h.material,0,0,null)):y&&y.isTexture&&(c===void 0&&(c=new tt(new yn(2,2),new Yt({name:"BackgroundMaterial",uniforms:Mr(di.background.uniforms),vertexShader:di.background.vertexShader,fragmentShader:di.background.fragmentShader,side:yi,depthTest:!1,depthWrite:!1,fog:!1})),c.geometry.deleteAttribute("normal"),Object.defineProperty(c.material,"map",{get:function(){return this.uniforms.t2D.value}}),s.update(c)),c.material.uniforms.t2D.value=y,c.material.uniforms.backgroundIntensity.value=m.backgroundIntensity,c.material.toneMapped=vt.getTransfer(y.colorSpace)!==Ct,y.matrixAutoUpdate===!0&&y.updateMatrix(),c.material.uniforms.uvTransform.value.copy(y.matrix),(f!==y||u!==y.version||d!==n.toneMapping)&&(c.material.needsUpdate=!0,f=y,u=y.version,d=n.toneMapping),c.layers.enableAll(),p.unshift(c,c.geometry,c.material,0,0,null))}function _(p,m){p.getRGB(wa,Bd(n)),i.buffers.color.setClear(wa.r,wa.g,wa.b,m,o)}return{getClearColor:function(){return a},setClearColor:function(p,m=1){a.set(p),l=m,_(a,l)},getClearAlpha:function(){return l},setClearAlpha:function(p){l=p,_(a,l)},render:g}}function w_(n,e,t,i){let s=n.getParameter(n.MAX_VERTEX_ATTRIBS),r=i.isWebGL2?null:e.get("OES_vertex_array_object"),o=i.isWebGL2||r!==null,a={},l=p(null),c=l,h=!1;function f(A,B,H,Y,Q){let $=!1;if(o){let se=_(Y,H,B);c!==se&&(c=se,d(c.object)),$=m(A,Y,H,Q),$&&b(A,Y,H,Q)}else{let se=B.wireframe===!0;(c.geometry!==Y.id||c.program!==H.id||c.wireframe!==se)&&(c.geometry=Y.id,c.program=H.id,c.wireframe=se,$=!0)}Q!==null&&t.update(Q,n.ELEMENT_ARRAY_BUFFER),($||h)&&(h=!1,D(A,B,H,Y),Q!==null&&n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,t.get(Q).buffer))}function u(){return i.isWebGL2?n.createVertexArray():r.createVertexArrayOES()}function d(A){return i.isWebGL2?n.bindVertexArray(A):r.bindVertexArrayOES(A)}function g(A){return i.isWebGL2?n.deleteVertexArray(A):r.deleteVertexArrayOES(A)}function _(A,B,H){let Y=H.wireframe===!0,Q=a[A.id];Q===void 0&&(Q={},a[A.id]=Q);let $=Q[B.id];$===void 0&&($={},Q[B.id]=$);let se=$[Y];return se===void 0&&(se=p(u()),$[Y]=se),se}function p(A){let B=[],H=[],Y=[];for(let Q=0;Q<s;Q++)B[Q]=0,H[Q]=0,Y[Q]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:B,enabledAttributes:H,attributeDivisors:Y,object:A,attributes:{},index:null}}function m(A,B,H,Y){let Q=c.attributes,$=B.attributes,se=0,oe=H.getAttributes();for(let pe in oe)if(oe[pe].location>=0){let ne=Q[pe],Me=$[pe];if(Me===void 0&&(pe==="instanceMatrix"&&A.instanceMatrix&&(Me=A.instanceMatrix),pe==="instanceColor"&&A.instanceColor&&(Me=A.instanceColor)),ne===void 0||ne.attribute!==Me||Me&&ne.data!==Me.data)return!0;se++}return c.attributesNum!==se||c.index!==Y}function b(A,B,H,Y){let Q={},$=B.attributes,se=0,oe=H.getAttributes();for(let pe in oe)if(oe[pe].location>=0){let ne=$[pe];ne===void 0&&(pe==="instanceMatrix"&&A.instanceMatrix&&(ne=A.instanceMatrix),pe==="instanceColor"&&A.instanceColor&&(ne=A.instanceColor));let Me={};Me.attribute=ne,ne&&ne.data&&(Me.data=ne.data),Q[pe]=Me,se++}c.attributes=Q,c.attributesNum=se,c.index=Y}function y(){let A=c.newAttributes;for(let B=0,H=A.length;B<H;B++)A[B]=0}function E(A){L(A,0)}function L(A,B){let H=c.newAttributes,Y=c.enabledAttributes,Q=c.attributeDivisors;H[A]=1,Y[A]===0&&(n.enableVertexAttribArray(A),Y[A]=1),Q[A]!==B&&((i.isWebGL2?n:e.get("ANGLE_instanced_arrays"))[i.isWebGL2?"vertexAttribDivisor":"vertexAttribDivisorANGLE"](A,B),Q[A]=B)}function I(){let A=c.newAttributes,B=c.enabledAttributes;for(let H=0,Y=B.length;H<Y;H++)B[H]!==A[H]&&(n.disableVertexAttribArray(H),B[H]=0)}function w(A,B,H,Y,Q,$,se){se===!0?n.vertexAttribIPointer(A,B,H,Q,$):n.vertexAttribPointer(A,B,H,Y,Q,$)}function D(A,B,H,Y){if(i.isWebGL2===!1&&(A.isInstancedMesh||Y.isInstancedBufferGeometry)&&e.get("ANGLE_instanced_arrays")===null)return;y();let Q=Y.attributes,$=H.getAttributes(),se=B.defaultAttributeValues;for(let oe in $){let pe=$[oe];if(pe.location>=0){let q=Q[oe];if(q===void 0&&(oe==="instanceMatrix"&&A.instanceMatrix&&(q=A.instanceMatrix),oe==="instanceColor"&&A.instanceColor&&(q=A.instanceColor)),q!==void 0){let ne=q.normalized,Me=q.itemSize,Re=t.get(q);if(Re===void 0)continue;let Ae=Re.buffer,Be=Re.type,Xe=Re.bytesPerElement,Le=i.isWebGL2===!0&&(Be===n.INT||Be===n.UNSIGNED_INT||q.gpuType===Rd);if(q.isInterleavedBufferAttribute){let qe=q.data,O=qe.stride,ye=q.offset;if(qe.isInstancedInterleavedBuffer){for(let ee=0;ee<pe.locationSize;ee++)L(pe.location+ee,qe.meshPerAttribute);A.isInstancedMesh!==!0&&Y._maxInstanceCount===void 0&&(Y._maxInstanceCount=qe.meshPerAttribute*qe.count)}else for(let ee=0;ee<pe.locationSize;ee++)E(pe.location+ee);n.bindBuffer(n.ARRAY_BUFFER,Ae);for(let ee=0;ee<pe.locationSize;ee++)w(pe.location+ee,Me/pe.locationSize,Be,ne,O*Xe,(ye+Me/pe.locationSize*ee)*Xe,Le)}else{if(q.isInstancedBufferAttribute){for(let qe=0;qe<pe.locationSize;qe++)L(pe.location+qe,q.meshPerAttribute);A.isInstancedMesh!==!0&&Y._maxInstanceCount===void 0&&(Y._maxInstanceCount=q.meshPerAttribute*q.count)}else for(let qe=0;qe<pe.locationSize;qe++)E(pe.location+qe);n.bindBuffer(n.ARRAY_BUFFER,Ae);for(let qe=0;qe<pe.locationSize;qe++)w(pe.location+qe,Me/pe.locationSize,Be,ne,Me*Xe,Me/pe.locationSize*qe*Xe,Le)}}else if(se!==void 0){let ne=se[oe];if(ne!==void 0)switch(ne.length){case 2:n.vertexAttrib2fv(pe.location,ne);break;case 3:n.vertexAttrib3fv(pe.location,ne);break;case 4:n.vertexAttrib4fv(pe.location,ne);break;default:n.vertexAttrib1fv(pe.location,ne)}}}}I()}function M(){z();for(let A in a){let B=a[A];for(let H in B){let Y=B[H];for(let Q in Y)g(Y[Q].object),delete Y[Q];delete B[H]}delete a[A]}}function v(A){if(a[A.id]===void 0)return;let B=a[A.id];for(let H in B){let Y=B[H];for(let Q in Y)g(Y[Q].object),delete Y[Q];delete B[H]}delete a[A.id]}function P(A){for(let B in a){let H=a[B];if(H[A.id]===void 0)continue;let Y=H[A.id];for(let Q in Y)g(Y[Q].object),delete Y[Q];delete H[A.id]}}function z(){W(),h=!0,c!==l&&(c=l,d(c.object))}function W(){l.geometry=null,l.program=null,l.wireframe=!1}return{setup:f,reset:z,resetDefaultState:W,dispose:M,releaseStatesOfGeometry:v,releaseStatesOfProgram:P,initAttributes:y,enableAttribute:E,disableUnusedAttributes:I}}function A_(n,e,t,i){let s=i.isWebGL2,r;function o(h){r=h}function a(h,f){n.drawArrays(r,h,f),t.update(f,r,1)}function l(h,f,u){if(u===0)return;let d,g;if(s)d=n,g="drawArraysInstanced";else if(d=e.get("ANGLE_instanced_arrays"),g="drawArraysInstancedANGLE",d===null){console.error("THREE.WebGLBufferRenderer: using THREE.InstancedBufferGeometry but hardware does not support extension ANGLE_instanced_arrays.");return}d[g](r,h,f,u),t.update(f,r,u)}function c(h,f,u){if(u===0)return;let d=e.get("WEBGL_multi_draw");if(d===null)for(let g=0;g<u;g++)this.render(h[g],f[g]);else{d.multiDrawArraysWEBGL(r,h,0,f,0,u);let g=0;for(let _=0;_<u;_++)g+=f[_];t.update(g,r,1)}}this.setMode=o,this.render=a,this.renderInstances=l,this.renderMultiDraw=c}function R_(n,e,t){let i;function s(){if(i!==void 0)return i;if(e.has("EXT_texture_filter_anisotropic")===!0){let w=e.get("EXT_texture_filter_anisotropic");i=n.getParameter(w.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else i=0;return i}function r(w){if(w==="highp"){if(n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.HIGH_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.HIGH_FLOAT).precision>0)return"highp";w="mediump"}return w==="mediump"&&n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.MEDIUM_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let o=typeof WebGL2RenderingContext<"u"&&n.constructor.name==="WebGL2RenderingContext",a=t.precision!==void 0?t.precision:"highp",l=r(a);l!==a&&(console.warn("THREE.WebGLRenderer:",a,"not supported, using",l,"instead."),a=l);let c=o||e.has("WEBGL_draw_buffers"),h=t.logarithmicDepthBuffer===!0,f=n.getParameter(n.MAX_TEXTURE_IMAGE_UNITS),u=n.getParameter(n.MAX_VERTEX_TEXTURE_IMAGE_UNITS),d=n.getParameter(n.MAX_TEXTURE_SIZE),g=n.getParameter(n.MAX_CUBE_MAP_TEXTURE_SIZE),_=n.getParameter(n.MAX_VERTEX_ATTRIBS),p=n.getParameter(n.MAX_VERTEX_UNIFORM_VECTORS),m=n.getParameter(n.MAX_VARYING_VECTORS),b=n.getParameter(n.MAX_FRAGMENT_UNIFORM_VECTORS),y=u>0,E=o||e.has("OES_texture_float"),L=y&&E,I=o?n.getParameter(n.MAX_SAMPLES):0;return{isWebGL2:o,drawBuffers:c,getMaxAnisotropy:s,getMaxPrecision:r,precision:a,logarithmicDepthBuffer:h,maxTextures:f,maxVertexTextures:u,maxTextureSize:d,maxCubemapSize:g,maxAttributes:_,maxVertexUniforms:p,maxVaryings:m,maxFragmentUniforms:b,vertexTextures:y,floatFragmentTextures:E,floatVertexTextures:L,maxSamples:I}}function C_(n){let e=this,t=null,i=0,s=!1,r=!1,o=new Un,a=new ht,l={value:null,needsUpdate:!1};this.uniform=l,this.numPlanes=0,this.numIntersection=0,this.init=function(f,u){let d=f.length!==0||u||i!==0||s;return s=u,i=f.length,d},this.beginShadows=function(){r=!0,h(null)},this.endShadows=function(){r=!1},this.setGlobalState=function(f,u){t=h(f,u,0)},this.setState=function(f,u,d){let g=f.clippingPlanes,_=f.clipIntersection,p=f.clipShadows,m=n.get(f);if(!s||g===null||g.length===0||r&&!p)r?h(null):c();else{let b=r?0:i,y=b*4,E=m.clippingState||null;l.value=E,E=h(g,u,y,d);for(let L=0;L!==y;++L)E[L]=t[L];m.clippingState=E,this.numIntersection=_?this.numPlanes:0,this.numPlanes+=b}};function c(){l.value!==t&&(l.value=t,l.needsUpdate=i>0),e.numPlanes=i,e.numIntersection=0}function h(f,u,d,g){let _=f!==null?f.length:0,p=null;if(_!==0){if(p=l.value,g!==!0||p===null){let m=d+_*4,b=u.matrixWorldInverse;a.getNormalMatrix(b),(p===null||p.length<m)&&(p=new Float32Array(m));for(let y=0,E=d;y!==_;++y,E+=4)o.copy(f[y]).applyMatrix4(b,a),o.normal.toArray(p,E),p[E+3]=o.constant}l.value=p,l.needsUpdate=!0}return e.numPlanes=_,e.numIntersection=0,p}}function P_(n){let e=new WeakMap;function t(o,a){return a===qc?o.mapping=_r:a===Yc&&(o.mapping=vr),o}function i(o){if(o&&o.isTexture){let a=o.mapping;if(a===qc||a===Yc)if(e.has(o)){let l=e.get(o).texture;return t(l,o.mapping)}else{let l=o.image;if(l&&l.height>0){let c=new th(l.height/2);return c.fromEquirectangularTexture(n,o),e.set(o,c),o.addEventListener("dispose",s),t(c.texture,o.mapping)}else return null}}return o}function s(o){let a=o.target;a.removeEventListener("dispose",s);let l=e.get(a);l!==void 0&&(e.delete(a),l.dispose())}function r(){e=new WeakMap}return{get:i,dispose:r}}var Er=class extends $a{constructor(e=-1,t=1,i=1,s=-1,r=.1,o=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=i,this.bottom=s,this.near=r,this.far=o,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,i,s,r,o){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),i=(this.right+this.left)/2,s=(this.top+this.bottom)/2,r=i-e,o=i+e,a=s+t,l=s-t;if(this.view!==null&&this.view.enabled){let c=(this.right-this.left)/this.view.fullWidth/this.zoom,h=(this.top-this.bottom)/this.view.fullHeight/this.zoom;r+=c*this.view.offsetX,o=r+c*this.view.width,a-=h*this.view.offsetY,l=a-h*this.view.height}this.projectionMatrix.makeOrthographic(r,o,a,l,this.near,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}},dr=4,Wf=[.125,.215,.35,.446,.526,.582],Ss=20,Lc=new Er,Xf=new ge,Dc=null,Uc=0,Nc=0,Ms=(1+Math.sqrt(5))/2,lr=1/Ms,qf=[new x(1,1,1),new x(-1,1,1),new x(1,1,-1),new x(-1,1,-1),new x(0,Ms,lr),new x(0,Ms,-lr),new x(lr,0,Ms),new x(-lr,0,Ms),new x(Ms,lr,0),new x(-Ms,lr,0)],Sr=class{constructor(e){this._renderer=e,this._pingPongRenderTarget=null,this._lodMax=0,this._cubeSize=0,this._lodPlanes=[],this._sizeLods=[],this._sigmas=[],this._blurMaterial=null,this._cubemapMaterial=null,this._equirectMaterial=null,this._compileMaterial(this._blurMaterial)}fromScene(e,t=0,i=.1,s=100){Dc=this._renderer.getRenderTarget(),Uc=this._renderer.getActiveCubeFace(),Nc=this._renderer.getActiveMipmapLevel(),this._setSize(256);let r=this._allocateTargets();return r.depthBuffer=!0,this._sceneToCubeUV(e,i,s,r),t>0&&this._blur(r,0,0,t),this._applyPMREM(r),this._cleanup(r),r}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=Jf(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=Zf(),this._compileMaterial(this._equirectMaterial))}dispose(){this._dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose()}_setSize(e){this._lodMax=Math.floor(Math.log2(e)),this._cubeSize=Math.pow(2,this._lodMax)}_dispose(){this._blurMaterial!==null&&this._blurMaterial.dispose(),this._pingPongRenderTarget!==null&&this._pingPongRenderTarget.dispose();for(let e=0;e<this._lodPlanes.length;e++)this._lodPlanes[e].dispose()}_cleanup(e){this._renderer.setRenderTarget(Dc,Uc,Nc),e.scissorTest=!1,Aa(e,0,0,e.width,e.height)}_fromTexture(e,t){e.mapping===_r||e.mapping===vr?this._setSize(e.image.length===0?16:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4),Dc=this._renderer.getRenderTarget(),Uc=this._renderer.getActiveCubeFace(),Nc=this._renderer.getActiveMipmapLevel();let i=t||this._allocateTargets();return this._textureToCubeUV(e,i),this._applyPMREM(i),this._cleanup(i),i}_allocateTargets(){let e=3*Math.max(this._cubeSize,112),t=4*this._cubeSize,i={magFilter:Vn,minFilter:Vn,generateMipmaps:!1,type:Nn,format:ii,colorSpace:Ni,depthBuffer:!1},s=Yf(e,t,i);if(this._pingPongRenderTarget===null||this._pingPongRenderTarget.width!==e||this._pingPongRenderTarget.height!==t){this._pingPongRenderTarget!==null&&this._dispose(),this._pingPongRenderTarget=Yf(e,t,i);let{_lodMax:r}=this;({sizeLods:this._sizeLods,lodPlanes:this._lodPlanes,sigmas:this._sigmas}=I_(r)),this._blurMaterial=L_(r,e,t)}return s}_compileMaterial(e){let t=new tt(this._lodPlanes[0],e);this._renderer.compile(t,Lc)}_sceneToCubeUV(e,t,i,s){let a=new mn(90,1,t,i),l=[1,-1,1,1,1,1],c=[1,1,1,-1,-1,-1],h=this._renderer,f=h.autoClear,u=h.toneMapping;h.getClearColor(Xf),h.toneMapping=ts,h.autoClear=!1;let d=new qt({name:"PMREM.Background",side:Zt,depthWrite:!1,depthTest:!1}),g=new tt(new Wn,d),_=!1,p=e.background;p?p.isColor&&(d.color.copy(p),e.background=null,_=!0):(d.color.copy(Xf),_=!0);for(let m=0;m<6;m++){let b=m%3;b===0?(a.up.set(0,l[m],0),a.lookAt(c[m],0,0)):b===1?(a.up.set(0,0,l[m]),a.lookAt(0,c[m],0)):(a.up.set(0,l[m],0),a.lookAt(0,0,c[m]));let y=this._cubeSize;Aa(s,b*y,m>2?y:0,y,y),h.setRenderTarget(s),_&&h.render(g,a),h.render(e,a)}g.geometry.dispose(),g.material.dispose(),h.toneMapping=u,h.autoClear=f,e.background=p}_textureToCubeUV(e,t){let i=this._renderer,s=e.mapping===_r||e.mapping===vr;s?(this._cubemapMaterial===null&&(this._cubemapMaterial=Jf()),this._cubemapMaterial.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):this._equirectMaterial===null&&(this._equirectMaterial=Zf());let r=s?this._cubemapMaterial:this._equirectMaterial,o=new tt(this._lodPlanes[0],r),a=r.uniforms;a.envMap.value=e;let l=this._cubeSize;Aa(t,0,0,3*l,2*l),i.setRenderTarget(t),i.render(o,Lc)}_applyPMREM(e){let t=this._renderer,i=t.autoClear;t.autoClear=!1;for(let s=1;s<this._lodPlanes.length;s++){let r=Math.sqrt(this._sigmas[s]*this._sigmas[s]-this._sigmas[s-1]*this._sigmas[s-1]),o=qf[(s-1)%qf.length];this._blur(e,s-1,s,r,o)}t.autoClear=i}_blur(e,t,i,s,r){let o=this._pingPongRenderTarget;this._halfBlur(e,o,t,i,s,"latitudinal",r),this._halfBlur(o,e,i,i,s,"longitudinal",r)}_halfBlur(e,t,i,s,r,o,a){let l=this._renderer,c=this._blurMaterial;o!=="latitudinal"&&o!=="longitudinal"&&console.error("blur direction must be either latitudinal or longitudinal!");let h=3,f=new tt(this._lodPlanes[s],c),u=c.uniforms,d=this._sizeLods[i]-1,g=isFinite(r)?Math.PI/(2*d):2*Math.PI/(2*Ss-1),_=r/g,p=isFinite(r)?1+Math.floor(h*_):Ss;p>Ss&&console.warn(`sigmaRadians, ${r}, is too large and will clip, as it requested ${p} samples when the maximum is set to ${Ss}`);let m=[],b=0;for(let w=0;w<Ss;++w){let D=w/_,M=Math.exp(-D*D/2);m.push(M),w===0?b+=M:w<p&&(b+=2*M)}for(let w=0;w<m.length;w++)m[w]=m[w]/b;u.envMap.value=e.texture,u.samples.value=p,u.weights.value=m,u.latitudinal.value=o==="latitudinal",a&&(u.poleAxis.value=a);let{_lodMax:y}=this;u.dTheta.value=g,u.mipInt.value=y-i;let E=this._sizeLods[s],L=3*E*(s>y-dr?s-y+dr:0),I=4*(this._cubeSize-E);Aa(t,L,I,3*E,2*E),l.setRenderTarget(t),l.render(f,Lc)}};function I_(n){let e=[],t=[],i=[],s=n,r=n-dr+1+Wf.length;for(let o=0;o<r;o++){let a=Math.pow(2,s);t.push(a);let l=1/a;o>n-dr?l=Wf[o-n+dr-1]:o===0&&(l=0),i.push(l);let c=1/(a-2),h=-c,f=1+c,u=[h,h,f,h,f,f,h,h,f,f,h,f],d=6,g=6,_=3,p=2,m=1,b=new Float32Array(_*g*d),y=new Float32Array(p*g*d),E=new Float32Array(m*g*d);for(let I=0;I<d;I++){let w=I%3*2/3-1,D=I>2?0:-1,M=[w,D,0,w+2/3,D,0,w+2/3,D+1,0,w,D,0,w+2/3,D+1,0,w,D+1,0];b.set(M,_*g*I),y.set(u,p*g*I);let v=[I,I,I,I,I,I];E.set(v,m*g*I)}let L=new Lt;L.setAttribute("position",new gn(b,_)),L.setAttribute("uv",new gn(y,p)),L.setAttribute("faceIndex",new gn(E,m)),e.push(L),s>dr&&s--}return{lodPlanes:e,sizeLods:t,sigmas:i}}function Yf(n,e,t){let i=new an(n,e,t);return i.texture.mapping=ml,i.texture.name="PMREM.cubeUv",i.scissorTest=!0,i}function Aa(n,e,t,i,s){n.viewport.set(e,t,i,s),n.scissor.set(e,t,i,s)}function L_(n,e,t){let i=new Float32Array(Ss),s=new x(0,1,0);return new Yt({name:"SphericalGaussianBlur",defines:{n:Ss,CUBEUV_TEXEL_WIDTH:1/e,CUBEUV_TEXEL_HEIGHT:1/t,CUBEUV_MAX_MIP:`${n}.0`},uniforms:{envMap:{value:null},samples:{value:1},weights:{value:i},latitudinal:{value:!1},dTheta:{value:0},mipInt:{value:0},poleAxis:{value:s}},vertexShader:Gh(),fragmentShader:`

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
		`,blending:mi,depthTest:!1,depthWrite:!1})}function Zf(){return new Yt({name:"EquirectangularToCubeUV",uniforms:{envMap:{value:null}},vertexShader:Gh(),fragmentShader:`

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
		`,blending:mi,depthTest:!1,depthWrite:!1})}function Jf(){return new Yt({name:"CubemapToCubeUV",uniforms:{envMap:{value:null},flipEnvMap:{value:-1}},vertexShader:Gh(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			uniform float flipEnvMap;

			varying vec3 vOutputDirection;

			uniform samplerCube envMap;

			void main() {

				gl_FragColor = textureCube( envMap, vec3( flipEnvMap * vOutputDirection.x, vOutputDirection.yz ) );

			}
		`,blending:mi,depthTest:!1,depthWrite:!1})}function Gh(){return`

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
	`}function D_(n){let e=new WeakMap,t=null;function i(a){if(a&&a.isTexture){let l=a.mapping,c=l===qc||l===Yc,h=l===_r||l===vr;if(c||h)if(a.isRenderTargetTexture&&a.needsPMREMUpdate===!0){a.needsPMREMUpdate=!1;let f=e.get(a);return t===null&&(t=new Sr(n)),f=c?t.fromEquirectangular(a,f):t.fromCubemap(a,f),e.set(a,f),f.texture}else{if(e.has(a))return e.get(a).texture;{let f=a.image;if(c&&f&&f.height>0||h&&f&&s(f)){t===null&&(t=new Sr(n));let u=c?t.fromEquirectangular(a):t.fromCubemap(a);return e.set(a,u),a.addEventListener("dispose",r),u.texture}else return null}}}return a}function s(a){let l=0,c=6;for(let h=0;h<c;h++)a[h]!==void 0&&l++;return l===c}function r(a){let l=a.target;l.removeEventListener("dispose",r);let c=e.get(l);c!==void 0&&(e.delete(l),c.dispose())}function o(){e=new WeakMap,t!==null&&(t.dispose(),t=null)}return{get:i,dispose:o}}function U_(n){let e={};function t(i){if(e[i]!==void 0)return e[i];let s;switch(i){case"WEBGL_depth_texture":s=n.getExtension("WEBGL_depth_texture")||n.getExtension("MOZ_WEBGL_depth_texture")||n.getExtension("WEBKIT_WEBGL_depth_texture");break;case"EXT_texture_filter_anisotropic":s=n.getExtension("EXT_texture_filter_anisotropic")||n.getExtension("MOZ_EXT_texture_filter_anisotropic")||n.getExtension("WEBKIT_EXT_texture_filter_anisotropic");break;case"WEBGL_compressed_texture_s3tc":s=n.getExtension("WEBGL_compressed_texture_s3tc")||n.getExtension("MOZ_WEBGL_compressed_texture_s3tc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_s3tc");break;case"WEBGL_compressed_texture_pvrtc":s=n.getExtension("WEBGL_compressed_texture_pvrtc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_pvrtc");break;default:s=n.getExtension(i)}return e[i]=s,s}return{has:function(i){return t(i)!==null},init:function(i){i.isWebGL2?(t("EXT_color_buffer_float"),t("WEBGL_clip_cull_distance")):(t("WEBGL_depth_texture"),t("OES_texture_float"),t("OES_texture_half_float"),t("OES_texture_half_float_linear"),t("OES_standard_derivatives"),t("OES_element_index_uint"),t("OES_vertex_array_object"),t("ANGLE_instanced_arrays")),t("OES_texture_float_linear"),t("EXT_color_buffer_half_float"),t("WEBGL_multisampled_render_to_texture")},get:function(i){let s=t(i);return s===null&&console.warn("THREE.WebGLRenderer: "+i+" extension not supported."),s}}}function N_(n,e,t,i){let s={},r=new WeakMap;function o(f){let u=f.target;u.index!==null&&e.remove(u.index);for(let g in u.attributes)e.remove(u.attributes[g]);for(let g in u.morphAttributes){let _=u.morphAttributes[g];for(let p=0,m=_.length;p<m;p++)e.remove(_[p])}u.removeEventListener("dispose",o),delete s[u.id];let d=r.get(u);d&&(e.remove(d),r.delete(u)),i.releaseStatesOfGeometry(u),u.isInstancedBufferGeometry===!0&&delete u._maxInstanceCount,t.memory.geometries--}function a(f,u){return s[u.id]===!0||(u.addEventListener("dispose",o),s[u.id]=!0,t.memory.geometries++),u}function l(f){let u=f.attributes;for(let g in u)e.update(u[g],n.ARRAY_BUFFER);let d=f.morphAttributes;for(let g in d){let _=d[g];for(let p=0,m=_.length;p<m;p++)e.update(_[p],n.ARRAY_BUFFER)}}function c(f){let u=[],d=f.index,g=f.attributes.position,_=0;if(d!==null){let b=d.array;_=d.version;for(let y=0,E=b.length;y<E;y+=3){let L=b[y+0],I=b[y+1],w=b[y+2];u.push(L,I,I,w,w,L)}}else if(g!==void 0){let b=g.array;_=g.version;for(let y=0,E=b.length/3-1;y<E;y+=3){let L=y+0,I=y+1,w=y+2;u.push(L,I,I,w,w,L)}}else return;let p=new(Fd(u)?Ka:Ja)(u,1);p.version=_;let m=r.get(f);m&&e.remove(m),r.set(f,p)}function h(f){let u=r.get(f);if(u){let d=f.index;d!==null&&u.version<d.version&&c(f)}else c(f);return r.get(f)}return{get:a,update:l,getWireframeAttribute:h}}function z_(n,e,t,i){let s=i.isWebGL2,r;function o(d){r=d}let a,l;function c(d){a=d.type,l=d.bytesPerElement}function h(d,g){n.drawElements(r,g,a,d*l),t.update(g,r,1)}function f(d,g,_){if(_===0)return;let p,m;if(s)p=n,m="drawElementsInstanced";else if(p=e.get("ANGLE_instanced_arrays"),m="drawElementsInstancedANGLE",p===null){console.error("THREE.WebGLIndexedBufferRenderer: using THREE.InstancedBufferGeometry but hardware does not support extension ANGLE_instanced_arrays.");return}p[m](r,g,a,d*l,_),t.update(g,r,_)}function u(d,g,_){if(_===0)return;let p=e.get("WEBGL_multi_draw");if(p===null)for(let m=0;m<_;m++)this.render(d[m]/l,g[m]);else{p.multiDrawElementsWEBGL(r,g,0,a,d,0,_);let m=0;for(let b=0;b<_;b++)m+=g[b];t.update(m,r,1)}}this.setMode=o,this.setIndex=c,this.render=h,this.renderInstances=f,this.renderMultiDraw=u}function O_(n){let e={geometries:0,textures:0},t={frame:0,calls:0,triangles:0,points:0,lines:0};function i(r,o,a){switch(t.calls++,o){case n.TRIANGLES:t.triangles+=a*(r/3);break;case n.LINES:t.lines+=a*(r/2);break;case n.LINE_STRIP:t.lines+=a*(r-1);break;case n.LINE_LOOP:t.lines+=a*r;break;case n.POINTS:t.points+=a*r;break;default:console.error("THREE.WebGLInfo: Unknown draw mode:",o);break}}function s(){t.calls=0,t.triangles=0,t.points=0,t.lines=0}return{memory:e,render:t,programs:null,autoReset:!0,reset:s,update:i}}function F_(n,e){return n[0]-e[0]}function k_(n,e){return Math.abs(e[1])-Math.abs(n[1])}function B_(n,e,t){let i={},s=new Float32Array(8),r=new WeakMap,o=new Nt,a=[];for(let c=0;c<8;c++)a[c]=[c,0];function l(c,h,f){let u=c.morphTargetInfluences;if(e.isWebGL2===!0){let d=h.morphAttributes.position||h.morphAttributes.normal||h.morphAttributes.color,g=d!==void 0?d.length:0,_=r.get(h);if(_===void 0||_.count!==g){let A=function(){z.dispose(),r.delete(h),h.removeEventListener("dispose",A)};_!==void 0&&_.texture.dispose();let b=h.morphAttributes.position!==void 0,y=h.morphAttributes.normal!==void 0,E=h.morphAttributes.color!==void 0,L=h.morphAttributes.position||[],I=h.morphAttributes.normal||[],w=h.morphAttributes.color||[],D=0;b===!0&&(D=1),y===!0&&(D=2),E===!0&&(D=3);let M=h.attributes.position.count*D,v=1;M>e.maxTextureSize&&(v=Math.ceil(M/e.maxTextureSize),M=e.maxTextureSize);let P=new Float32Array(M*v*4*g),z=new Ya(P,M,v,g);z.type=ji,z.needsUpdate=!0;let W=D*4;for(let B=0;B<g;B++){let H=L[B],Y=I[B],Q=w[B],$=M*v*4*B;for(let se=0;se<H.count;se++){let oe=se*W;b===!0&&(o.fromBufferAttribute(H,se),P[$+oe+0]=o.x,P[$+oe+1]=o.y,P[$+oe+2]=o.z,P[$+oe+3]=0),y===!0&&(o.fromBufferAttribute(Y,se),P[$+oe+4]=o.x,P[$+oe+5]=o.y,P[$+oe+6]=o.z,P[$+oe+7]=0),E===!0&&(o.fromBufferAttribute(Q,se),P[$+oe+8]=o.x,P[$+oe+9]=o.y,P[$+oe+10]=o.z,P[$+oe+11]=Q.itemSize===4?o.w:1)}}_={count:g,texture:z,size:new j(M,v)},r.set(h,_),h.addEventListener("dispose",A)}let p=0;for(let b=0;b<u.length;b++)p+=u[b];let m=h.morphTargetsRelative?1:1-p;f.getUniforms().setValue(n,"morphTargetBaseInfluence",m),f.getUniforms().setValue(n,"morphTargetInfluences",u),f.getUniforms().setValue(n,"morphTargetsTexture",_.texture,t),f.getUniforms().setValue(n,"morphTargetsTextureSize",_.size)}else{let d=u===void 0?0:u.length,g=i[h.id];if(g===void 0||g.length!==d){g=[];for(let y=0;y<d;y++)g[y]=[y,0];i[h.id]=g}for(let y=0;y<d;y++){let E=g[y];E[0]=y,E[1]=u[y]}g.sort(k_);for(let y=0;y<8;y++)y<d&&g[y][1]?(a[y][0]=g[y][0],a[y][1]=g[y][1]):(a[y][0]=Number.MAX_SAFE_INTEGER,a[y][1]=0);a.sort(F_);let _=h.morphAttributes.position,p=h.morphAttributes.normal,m=0;for(let y=0;y<8;y++){let E=a[y],L=E[0],I=E[1];L!==Number.MAX_SAFE_INTEGER&&I?(_&&h.getAttribute("morphTarget"+y)!==_[L]&&h.setAttribute("morphTarget"+y,_[L]),p&&h.getAttribute("morphNormal"+y)!==p[L]&&h.setAttribute("morphNormal"+y,p[L]),s[y]=I,m+=I):(_&&h.hasAttribute("morphTarget"+y)===!0&&h.deleteAttribute("morphTarget"+y),p&&h.hasAttribute("morphNormal"+y)===!0&&h.deleteAttribute("morphNormal"+y),s[y]=0)}let b=h.morphTargetsRelative?1:1-m;f.getUniforms().setValue(n,"morphTargetBaseInfluence",b),f.getUniforms().setValue(n,"morphTargetInfluences",s)}}return{update:l}}function H_(n,e,t,i){let s=new WeakMap;function r(l){let c=i.render.frame,h=l.geometry,f=e.get(l,h);if(s.get(f)!==c&&(e.update(f),s.set(f,c)),l.isInstancedMesh&&(l.hasEventListener("dispose",a)===!1&&l.addEventListener("dispose",a),s.get(l)!==c&&(t.update(l.instanceMatrix,n.ARRAY_BUFFER),l.instanceColor!==null&&t.update(l.instanceColor,n.ARRAY_BUFFER),s.set(l,c))),l.isSkinnedMesh){let u=l.skeleton;s.get(u)!==c&&(u.update(),s.set(u,c))}return f}function o(){s=new WeakMap}function a(l){let c=l.target;c.removeEventListener("dispose",a),t.remove(c.instanceMatrix),c.instanceColor!==null&&t.remove(c.instanceColor)}return{update:r,dispose:o}}var Qa=class extends Gn{constructor(e,t,i,s,r,o,a,l,c,h){if(h=h!==void 0?h:As,h!==As&&h!==xr)throw new Error("DepthTexture format must be either THREE.DepthFormat or THREE.DepthStencilFormat");i===void 0&&h===As&&(i=$i),i===void 0&&h===xr&&(i=ws),super(null,s,r,o,a,l,h,i,c),this.isDepthTexture=!0,this.image={width:e,height:t},this.magFilter=a!==void 0?a:Sn,this.minFilter=l!==void 0?l:Sn,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.compareFunction=e.compareFunction,this}toJSON(e){let t=super.toJSON(e);return this.compareFunction!==null&&(t.compareFunction=this.compareFunction),t}},Vd=new Gn,Gd=new Qa(1,1);Gd.compareFunction=Od;var Wd=new Ya,Xd=new Qc,qd=new ja,Kf=[],$f=[],jf=new Float32Array(16),Qf=new Float32Array(9),ed=new Float32Array(4);function Pr(n,e,t){let i=n[0];if(i<=0||i>0)return n;let s=e*t,r=Kf[s];if(r===void 0&&(r=new Float32Array(s),Kf[s]=r),e!==0){i.toArray(r,0);for(let o=1,a=0;o!==e;++o)a+=t,n[o].toArray(r,a)}return r}function Jt(n,e){if(n.length!==e.length)return!1;for(let t=0,i=n.length;t<i;t++)if(n[t]!==e[t])return!1;return!0}function Kt(n,e){for(let t=0,i=e.length;t<i;t++)n[t]=e[t]}function _l(n,e){let t=$f[e];t===void 0&&(t=new Int32Array(e),$f[e]=t);for(let i=0;i!==e;++i)t[i]=n.allocateTextureUnit();return t}function V_(n,e){let t=this.cache;t[0]!==e&&(n.uniform1f(this.addr,e),t[0]=e)}function G_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2f(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Jt(t,e))return;n.uniform2fv(this.addr,e),Kt(t,e)}}function W_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3f(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else if(e.r!==void 0)(t[0]!==e.r||t[1]!==e.g||t[2]!==e.b)&&(n.uniform3f(this.addr,e.r,e.g,e.b),t[0]=e.r,t[1]=e.g,t[2]=e.b);else{if(Jt(t,e))return;n.uniform3fv(this.addr,e),Kt(t,e)}}function X_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4f(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Jt(t,e))return;n.uniform4fv(this.addr,e),Kt(t,e)}}function q_(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Jt(t,e))return;n.uniformMatrix2fv(this.addr,!1,e),Kt(t,e)}else{if(Jt(t,i))return;ed.set(i),n.uniformMatrix2fv(this.addr,!1,ed),Kt(t,i)}}function Y_(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Jt(t,e))return;n.uniformMatrix3fv(this.addr,!1,e),Kt(t,e)}else{if(Jt(t,i))return;Qf.set(i),n.uniformMatrix3fv(this.addr,!1,Qf),Kt(t,i)}}function Z_(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Jt(t,e))return;n.uniformMatrix4fv(this.addr,!1,e),Kt(t,e)}else{if(Jt(t,i))return;jf.set(i),n.uniformMatrix4fv(this.addr,!1,jf),Kt(t,i)}}function J_(n,e){let t=this.cache;t[0]!==e&&(n.uniform1i(this.addr,e),t[0]=e)}function K_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2i(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Jt(t,e))return;n.uniform2iv(this.addr,e),Kt(t,e)}}function $_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3i(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Jt(t,e))return;n.uniform3iv(this.addr,e),Kt(t,e)}}function j_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4i(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Jt(t,e))return;n.uniform4iv(this.addr,e),Kt(t,e)}}function Q_(n,e){let t=this.cache;t[0]!==e&&(n.uniform1ui(this.addr,e),t[0]=e)}function e1(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2ui(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Jt(t,e))return;n.uniform2uiv(this.addr,e),Kt(t,e)}}function t1(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3ui(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Jt(t,e))return;n.uniform3uiv(this.addr,e),Kt(t,e)}}function n1(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4ui(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Jt(t,e))return;n.uniform4uiv(this.addr,e),Kt(t,e)}}function i1(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s);let r=this.type===n.SAMPLER_2D_SHADOW?Gd:Vd;t.setTexture2D(e||r,s)}function s1(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture3D(e||Xd,s)}function r1(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTextureCube(e||qd,s)}function o1(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture2DArray(e||Wd,s)}function a1(n){switch(n){case 5126:return V_;case 35664:return G_;case 35665:return W_;case 35666:return X_;case 35674:return q_;case 35675:return Y_;case 35676:return Z_;case 5124:case 35670:return J_;case 35667:case 35671:return K_;case 35668:case 35672:return $_;case 35669:case 35673:return j_;case 5125:return Q_;case 36294:return e1;case 36295:return t1;case 36296:return n1;case 35678:case 36198:case 36298:case 36306:case 35682:return i1;case 35679:case 36299:case 36307:return s1;case 35680:case 36300:case 36308:case 36293:return r1;case 36289:case 36303:case 36311:case 36292:return o1}}function l1(n,e){n.uniform1fv(this.addr,e)}function c1(n,e){let t=Pr(e,this.size,2);n.uniform2fv(this.addr,t)}function h1(n,e){let t=Pr(e,this.size,3);n.uniform3fv(this.addr,t)}function u1(n,e){let t=Pr(e,this.size,4);n.uniform4fv(this.addr,t)}function f1(n,e){let t=Pr(e,this.size,4);n.uniformMatrix2fv(this.addr,!1,t)}function d1(n,e){let t=Pr(e,this.size,9);n.uniformMatrix3fv(this.addr,!1,t)}function p1(n,e){let t=Pr(e,this.size,16);n.uniformMatrix4fv(this.addr,!1,t)}function m1(n,e){n.uniform1iv(this.addr,e)}function g1(n,e){n.uniform2iv(this.addr,e)}function y1(n,e){n.uniform3iv(this.addr,e)}function _1(n,e){n.uniform4iv(this.addr,e)}function v1(n,e){n.uniform1uiv(this.addr,e)}function x1(n,e){n.uniform2uiv(this.addr,e)}function b1(n,e){n.uniform3uiv(this.addr,e)}function M1(n,e){n.uniform4uiv(this.addr,e)}function E1(n,e,t){let i=this.cache,s=e.length,r=_l(t,s);Jt(i,r)||(n.uniform1iv(this.addr,r),Kt(i,r));for(let o=0;o!==s;++o)t.setTexture2D(e[o]||Vd,r[o])}function S1(n,e,t){let i=this.cache,s=e.length,r=_l(t,s);Jt(i,r)||(n.uniform1iv(this.addr,r),Kt(i,r));for(let o=0;o!==s;++o)t.setTexture3D(e[o]||Xd,r[o])}function T1(n,e,t){let i=this.cache,s=e.length,r=_l(t,s);Jt(i,r)||(n.uniform1iv(this.addr,r),Kt(i,r));for(let o=0;o!==s;++o)t.setTextureCube(e[o]||qd,r[o])}function w1(n,e,t){let i=this.cache,s=e.length,r=_l(t,s);Jt(i,r)||(n.uniform1iv(this.addr,r),Kt(i,r));for(let o=0;o!==s;++o)t.setTexture2DArray(e[o]||Wd,r[o])}function A1(n){switch(n){case 5126:return l1;case 35664:return c1;case 35665:return h1;case 35666:return u1;case 35674:return f1;case 35675:return d1;case 35676:return p1;case 5124:case 35670:return m1;case 35667:case 35671:return g1;case 35668:case 35672:return y1;case 35669:case 35673:return _1;case 5125:return v1;case 36294:return x1;case 36295:return b1;case 36296:return M1;case 35678:case 36198:case 36298:case 36306:case 35682:return E1;case 35679:case 36299:case 36307:return S1;case 35680:case 36300:case 36308:case 36293:return T1;case 36289:case 36303:case 36311:case 36292:return w1}}var nh=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.setValue=a1(t.type)}},ih=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=A1(t.type)}},sh=class{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,i){let s=this.seq;for(let r=0,o=s.length;r!==o;++r){let a=s[r];a.setValue(e,t[a.id],i)}}},zc=/(\w+)(\])?(\[|\.)?/g;function td(n,e){n.seq.push(e),n.map[e.id]=e}function R1(n,e,t){let i=n.name,s=i.length;for(zc.lastIndex=0;;){let r=zc.exec(i),o=zc.lastIndex,a=r[1],l=r[2]==="]",c=r[3];if(l&&(a=a|0),c===void 0||c==="["&&o+2===s){td(t,c===void 0?new nh(a,n,e):new ih(a,n,e));break}else{let f=t.map[a];f===void 0&&(f=new sh(a),td(t,f)),t=f}}}var yr=class{constructor(e,t){this.seq=[],this.map={};let i=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let s=0;s<i;++s){let r=e.getActiveUniform(t,s),o=e.getUniformLocation(t,r.name);R1(r,o,this)}}setValue(e,t,i,s){let r=this.map[t];r!==void 0&&r.setValue(e,i,s)}setOptional(e,t,i){let s=t[i];s!==void 0&&this.setValue(e,i,s)}static upload(e,t,i,s){for(let r=0,o=t.length;r!==o;++r){let a=t[r],l=i[a.id];l.needsUpdate!==!1&&a.setValue(e,l.value,s)}}static seqWithValue(e,t){let i=[];for(let s=0,r=e.length;s!==r;++s){let o=e[s];o.id in t&&i.push(o)}return i}};function nd(n,e,t){let i=n.createShader(e);return n.shaderSource(i,t),n.compileShader(i),i}var C1=37297,P1=0;function I1(n,e){let t=n.split(`
`),i=[],s=Math.max(e-6,0),r=Math.min(e+6,t.length);for(let o=s;o<r;o++){let a=o+1;i.push(`${a===e?">":" "} ${a}: ${t[o]}`)}return i.join(`
`)}function L1(n){let e=vt.getPrimaries(vt.workingColorSpace),t=vt.getPrimaries(n),i;switch(e===t?i="":e===Ha&&t===Ba?i="LinearDisplayP3ToLinearSRGB":e===Ba&&t===Ha&&(i="LinearSRGBToLinearDisplayP3"),n){case Ni:case gl:return[i,"LinearTransferOETF"];case Ht:case Hh:return[i,"sRGBTransferOETF"];default:return console.warn("THREE.WebGLProgram: Unsupported color space:",n),[i,"LinearTransferOETF"]}}function id(n,e,t){let i=n.getShaderParameter(e,n.COMPILE_STATUS),s=n.getShaderInfoLog(e).trim();if(i&&s==="")return"";let r=/ERROR: 0:(\d+)/.exec(s);if(r){let o=parseInt(r[1]);return t.toUpperCase()+`

`+s+`

`+I1(n.getShaderSource(e),o)}else return s}function D1(n,e){let t=L1(e);return`vec4 ${n}( vec4 value ) { return ${t[0]}( ${t[1]}( value ) ); }`}function U1(n,e){let t;switch(e){case zh:t="Linear";break;case Oh:t="Reinhard";break;case Fh:t="OptimizedCineon";break;case Lo:t="ACESFilmic";break;case kh:t="AgX";break;case X0:t="Custom";break;default:console.warn("THREE.WebGLProgram: Unsupported toneMapping:",e),t="Linear"}return"vec3 "+n+"( vec3 color ) { return "+t+"ToneMapping( color ); }"}function N1(n){return[n.extensionDerivatives||n.envMapCubeUVHeight||n.bumpMap||n.normalMapTangentSpace||n.clearcoatNormalMap||n.flatShading||n.shaderID==="physical"?"#extension GL_OES_standard_derivatives : enable":"",(n.extensionFragDepth||n.logarithmicDepthBuffer)&&n.rendererExtensionFragDepth?"#extension GL_EXT_frag_depth : enable":"",n.extensionDrawBuffers&&n.rendererExtensionDrawBuffers?"#extension GL_EXT_draw_buffers : require":"",(n.extensionShaderTextureLOD||n.envMap||n.transmission)&&n.rendererExtensionShaderTextureLod?"#extension GL_EXT_shader_texture_lod : enable":""].filter(pr).join(`
`)}function z1(n){return[n.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":""].filter(pr).join(`
`)}function O1(n){let e=[];for(let t in n){let i=n[t];i!==!1&&e.push("#define "+t+" "+i)}return e.join(`
`)}function F1(n,e){let t={},i=n.getProgramParameter(e,n.ACTIVE_ATTRIBUTES);for(let s=0;s<i;s++){let r=n.getActiveAttrib(e,s),o=r.name,a=1;r.type===n.FLOAT_MAT2&&(a=2),r.type===n.FLOAT_MAT3&&(a=3),r.type===n.FLOAT_MAT4&&(a=4),t[o]={type:r.type,location:n.getAttribLocation(e,o),locationSize:a}}return t}function pr(n){return n!==""}function sd(n,e){let t=e.numSpotLightShadows+e.numSpotLightMaps-e.numSpotLightShadowsWithMaps;return n.replace(/NUM_DIR_LIGHTS/g,e.numDirLights).replace(/NUM_SPOT_LIGHTS/g,e.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,e.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,t).replace(/NUM_RECT_AREA_LIGHTS/g,e.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,e.numPointLights).replace(/NUM_HEMI_LIGHTS/g,e.numHemiLights).replace(/NUM_DIR_LIGHT_SHADOWS/g,e.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,e.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,e.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,e.numPointLightShadows)}function rd(n,e){return n.replace(/NUM_CLIPPING_PLANES/g,e.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,e.numClippingPlanes-e.numClipIntersection)}var k1=/^[ \t]*#include +<([\w\d./]+)>/gm;function rh(n){return n.replace(k1,H1)}var B1=new Map([["encodings_fragment","colorspace_fragment"],["encodings_pars_fragment","colorspace_pars_fragment"],["output_fragment","opaque_fragment"]]);function H1(n,e){let t=nt[e];if(t===void 0){let i=B1.get(e);if(i!==void 0)t=nt[i],console.warn('THREE.WebGLRenderer: Shader chunk "%s" has been deprecated. Use "%s" instead.',e,i);else throw new Error("Can not resolve #include <"+e+">")}return rh(t)}var V1=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function od(n){return n.replace(V1,G1)}function G1(n,e,t,i){let s="";for(let r=parseInt(e);r<parseInt(t);r++)s+=i.replace(/\[\s*i\s*\]/g,"[ "+r+" ]").replace(/UNROLLED_LOOP_INDEX/g,r);return s}function ad(n){let e="precision "+n.precision+` float;
precision `+n.precision+" int;";return n.precision==="highp"?e+=`
#define HIGH_PRECISION`:n.precision==="mediump"?e+=`
#define MEDIUM_PRECISION`:n.precision==="lowp"&&(e+=`
#define LOW_PRECISION`),e}function W1(n){let e="SHADOWMAP_TYPE_BASIC";return n.shadowMapType===Td?e="SHADOWMAP_TYPE_PCF":n.shadowMapType===Nh?e="SHADOWMAP_TYPE_PCF_SOFT":n.shadowMapType===Di&&(e="SHADOWMAP_TYPE_VSM"),e}function X1(n){let e="ENVMAP_TYPE_CUBE";if(n.envMap)switch(n.envMapMode){case _r:case vr:e="ENVMAP_TYPE_CUBE";break;case ml:e="ENVMAP_TYPE_CUBE_UV";break}return e}function q1(n){let e="ENVMAP_MODE_REFLECTION";if(n.envMap)switch(n.envMapMode){case vr:e="ENVMAP_MODE_REFRACTION";break}return e}function Y1(n){let e="ENVMAP_BLENDING_NONE";if(n.envMap)switch(n.combine){case wd:e="ENVMAP_BLENDING_MULTIPLY";break;case G0:e="ENVMAP_BLENDING_MIX";break;case W0:e="ENVMAP_BLENDING_ADD";break}return e}function Z1(n){let e=n.envMapCubeUVHeight;if(e===null)return null;let t=Math.log2(e)-2,i=1/e;return{texelWidth:1/(3*Math.max(Math.pow(2,t),7*16)),texelHeight:i,maxMip:t}}function J1(n,e,t,i){let s=n.getContext(),r=t.defines,o=t.vertexShader,a=t.fragmentShader,l=W1(t),c=X1(t),h=q1(t),f=Y1(t),u=Z1(t),d=t.isWebGL2?"":N1(t),g=z1(t),_=O1(r),p=s.createProgram(),m,b,y=t.glslVersion?"#version "+t.glslVersion+`
`:"";t.isRawShaderMaterial?(m=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,_].filter(pr).join(`
`),m.length>0&&(m+=`
`),b=[d,"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,_].filter(pr).join(`
`),b.length>0&&(b+=`
`)):(m=[ad(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,_,t.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",t.batching?"#define USE_BATCHING":"",t.instancing?"#define USE_INSTANCING":"",t.instancingColor?"#define USE_INSTANCING_COLOR":"",t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+h:"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.displacementMap?"#define USE_DISPLACEMENTMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.mapUv?"#define MAP_UV "+t.mapUv:"",t.alphaMapUv?"#define ALPHAMAP_UV "+t.alphaMapUv:"",t.lightMapUv?"#define LIGHTMAP_UV "+t.lightMapUv:"",t.aoMapUv?"#define AOMAP_UV "+t.aoMapUv:"",t.emissiveMapUv?"#define EMISSIVEMAP_UV "+t.emissiveMapUv:"",t.bumpMapUv?"#define BUMPMAP_UV "+t.bumpMapUv:"",t.normalMapUv?"#define NORMALMAP_UV "+t.normalMapUv:"",t.displacementMapUv?"#define DISPLACEMENTMAP_UV "+t.displacementMapUv:"",t.metalnessMapUv?"#define METALNESSMAP_UV "+t.metalnessMapUv:"",t.roughnessMapUv?"#define ROUGHNESSMAP_UV "+t.roughnessMapUv:"",t.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+t.anisotropyMapUv:"",t.clearcoatMapUv?"#define CLEARCOATMAP_UV "+t.clearcoatMapUv:"",t.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+t.clearcoatNormalMapUv:"",t.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+t.clearcoatRoughnessMapUv:"",t.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+t.iridescenceMapUv:"",t.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+t.iridescenceThicknessMapUv:"",t.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+t.sheenColorMapUv:"",t.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+t.sheenRoughnessMapUv:"",t.specularMapUv?"#define SPECULARMAP_UV "+t.specularMapUv:"",t.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+t.specularColorMapUv:"",t.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+t.specularIntensityMapUv:"",t.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+t.transmissionMapUv:"",t.thicknessMapUv?"#define THICKNESSMAP_UV "+t.thicknessMapUv:"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.flatShading?"#define FLAT_SHADED":"",t.skinning?"#define USE_SKINNING":"",t.morphTargets?"#define USE_MORPHTARGETS":"",t.morphNormals&&t.flatShading===!1?"#define USE_MORPHNORMALS":"",t.morphColors&&t.isWebGL2?"#define USE_MORPHCOLORS":"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_TEXTURE":"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_TEXTURE_STRIDE "+t.morphTextureStride:"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_COUNT "+t.morphTargetsCount:"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.sizeAttenuation?"#define USE_SIZEATTENUATION":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.useLegacyLights?"#define LEGACY_LIGHTS":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",t.logarithmicDepthBuffer&&t.rendererExtensionFragDepth?"#define USE_LOGDEPTHBUF_EXT":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#if ( defined( USE_MORPHTARGETS ) && ! defined( MORPHTARGETS_TEXTURE ) )","	attribute vec3 morphTarget0;","	attribute vec3 morphTarget1;","	attribute vec3 morphTarget2;","	attribute vec3 morphTarget3;","	#ifdef USE_MORPHNORMALS","		attribute vec3 morphNormal0;","		attribute vec3 morphNormal1;","		attribute vec3 morphNormal2;","		attribute vec3 morphNormal3;","	#else","		attribute vec3 morphTarget4;","		attribute vec3 morphTarget5;","		attribute vec3 morphTarget6;","		attribute vec3 morphTarget7;","	#endif","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(pr).join(`
`),b=[d,ad(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,_,t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.matcap?"#define USE_MATCAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+c:"",t.envMap?"#define "+h:"",t.envMap?"#define "+f:"",u?"#define CUBEUV_TEXEL_WIDTH "+u.texelWidth:"",u?"#define CUBEUV_TEXEL_HEIGHT "+u.texelHeight:"",u?"#define CUBEUV_MAX_MIP "+u.maxMip+".0":"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoat?"#define USE_CLEARCOAT":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescence?"#define USE_IRIDESCENCE":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaTest?"#define USE_ALPHATEST":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.sheen?"#define USE_SHEEN":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors||t.instancingColor?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.gradientMap?"#define USE_GRADIENTMAP":"",t.flatShading?"#define FLAT_SHADED":"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.useLegacyLights?"#define LEGACY_LIGHTS":"",t.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",t.logarithmicDepthBuffer&&t.rendererExtensionFragDepth?"#define USE_LOGDEPTHBUF_EXT":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",t.toneMapping!==ts?"#define TONE_MAPPING":"",t.toneMapping!==ts?nt.tonemapping_pars_fragment:"",t.toneMapping!==ts?U1("toneMapping",t.toneMapping):"",t.dithering?"#define DITHERING":"",t.opaque?"#define OPAQUE":"",nt.colorspace_pars_fragment,D1("linearToOutputTexel",t.outputColorSpace),t.useDepthPacking?"#define DEPTH_PACKING "+t.depthPacking:"",`
`].filter(pr).join(`
`)),o=rh(o),o=sd(o,t),o=rd(o,t),a=rh(a),a=sd(a,t),a=rd(a,t),o=od(o),a=od(a),t.isWebGL2&&t.isRawShaderMaterial!==!0&&(y=`#version 300 es
`,m=[g,"precision mediump sampler2DArray;","#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+m,b=["precision mediump sampler2DArray;","#define varying in",t.glslVersion===wf?"":"layout(location = 0) out highp vec4 pc_fragColor;",t.glslVersion===wf?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+b);let E=y+m+o,L=y+b+a,I=nd(s,s.VERTEX_SHADER,E),w=nd(s,s.FRAGMENT_SHADER,L);s.attachShader(p,I),s.attachShader(p,w),t.index0AttributeName!==void 0?s.bindAttribLocation(p,0,t.index0AttributeName):t.morphTargets===!0&&s.bindAttribLocation(p,0,"position"),s.linkProgram(p);function D(z){if(n.debug.checkShaderErrors){let W=s.getProgramInfoLog(p).trim(),A=s.getShaderInfoLog(I).trim(),B=s.getShaderInfoLog(w).trim(),H=!0,Y=!0;if(s.getProgramParameter(p,s.LINK_STATUS)===!1)if(H=!1,typeof n.debug.onShaderError=="function")n.debug.onShaderError(s,p,I,w);else{let Q=id(s,I,"vertex"),$=id(s,w,"fragment");console.error("THREE.WebGLProgram: Shader Error "+s.getError()+" - VALIDATE_STATUS "+s.getProgramParameter(p,s.VALIDATE_STATUS)+`

Program Info Log: `+W+`
`+Q+`
`+$)}else W!==""?console.warn("THREE.WebGLProgram: Program Info Log:",W):(A===""||B==="")&&(Y=!1);Y&&(z.diagnostics={runnable:H,programLog:W,vertexShader:{log:A,prefix:m},fragmentShader:{log:B,prefix:b}})}s.deleteShader(I),s.deleteShader(w),M=new yr(s,p),v=F1(s,p)}let M;this.getUniforms=function(){return M===void 0&&D(this),M};let v;this.getAttributes=function(){return v===void 0&&D(this),v};let P=t.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return P===!1&&(P=s.getProgramParameter(p,C1)),P},this.destroy=function(){i.releaseStatesOfProgram(this),s.deleteProgram(p),this.program=void 0},this.type=t.shaderType,this.name=t.shaderName,this.id=P1++,this.cacheKey=e,this.usedTimes=1,this.program=p,this.vertexShader=I,this.fragmentShader=w,this}var K1=0,oh=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e){let t=e.vertexShader,i=e.fragmentShader,s=this._getShaderStage(t),r=this._getShaderStage(i),o=this._getShaderCacheForMaterial(e);return o.has(s)===!1&&(o.add(s),s.usedTimes++),o.has(r)===!1&&(o.add(r),r.usedTimes++),this}remove(e){let t=this.materialCache.get(e);for(let i of t)i.usedTimes--,i.usedTimes===0&&this.shaderCache.delete(i.code);return this.materialCache.delete(e),this}getVertexShaderID(e){return this._getShaderStage(e.vertexShader).id}getFragmentShaderID(e){return this._getShaderStage(e.fragmentShader).id}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){let t=this.materialCache,i=t.get(e);return i===void 0&&(i=new Set,t.set(e,i)),i}_getShaderStage(e){let t=this.shaderCache,i=t.get(e);return i===void 0&&(i=new ah(e),t.set(e,i)),i}},ah=class{constructor(e){this.id=K1++,this.code=e,this.usedTimes=0}};function $1(n,e,t,i,s,r,o){let a=new xo,l=new oh,c=[],h=s.isWebGL2,f=s.logarithmicDepthBuffer,u=s.vertexTextures,d=s.precision,g={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distanceRGBA",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function _(M){return M===0?"uv":`uv${M}`}function p(M,v,P,z,W){let A=z.fog,B=W.geometry,H=M.isMeshStandardMaterial?z.environment:null,Y=(M.isMeshStandardMaterial?t:e).get(M.envMap||H),Q=Y&&Y.mapping===ml?Y.image.height:null,$=g[M.type];M.precision!==null&&(d=s.getMaxPrecision(M.precision),d!==M.precision&&console.warn("THREE.WebGLProgram.getParameters:",M.precision,"not supported, using",d,"instead."));let se=B.morphAttributes.position||B.morphAttributes.normal||B.morphAttributes.color,oe=se!==void 0?se.length:0,pe=0;B.morphAttributes.position!==void 0&&(pe=1),B.morphAttributes.normal!==void 0&&(pe=2),B.morphAttributes.color!==void 0&&(pe=3);let q,ne,Me,Re;if($){let xn=di[$];q=xn.vertexShader,ne=xn.fragmentShader}else q=M.vertexShader,ne=M.fragmentShader,l.update(M),Me=l.getVertexShaderID(M),Re=l.getFragmentShaderID(M);let Ae=n.getRenderTarget(),Be=W.isInstancedMesh===!0,Xe=W.isBatchedMesh===!0,Le=!!M.map,qe=!!M.matcap,O=!!Y,ye=!!M.aoMap,ee=!!M.lightMap,de=!!M.bumpMap,te=!!M.normalMap,Ue=!!M.displacementMap,we=!!M.emissiveMap,R=!!M.metalnessMap,S=!!M.roughnessMap,G=M.anisotropy>0,ue=M.clearcoat>0,le=M.iridescence>0,re=M.sheen>0,Ie=M.transmission>0,Se=G&&!!M.anisotropyMap,Ce=ue&&!!M.clearcoatMap,Fe=ue&&!!M.clearcoatNormalMap,Je=ue&&!!M.clearcoatRoughnessMap,ce=le&&!!M.iridescenceMap,at=le&&!!M.iridescenceThicknessMap,N=re&&!!M.sheenColorMap,he=re&&!!M.sheenRoughnessMap,be=!!M.specularMap,me=!!M.specularColorMap,Ne=!!M.specularIntensityMap,lt=Ie&&!!M.transmissionMap,ft=Ie&&!!M.thicknessMap,st=!!M.gradientMap,xe=!!M.alphaMap,k=M.alphaTest>0,_e=!!M.alphaHash,ve=!!M.extensions,ke=!!B.attributes.uv1,ze=!!B.attributes.uv2,pt=!!B.attributes.uv3,yt=ts;return M.toneMapped&&(Ae===null||Ae.isXRRenderTarget===!0)&&(yt=n.toneMapping),{isWebGL2:h,shaderID:$,shaderType:M.type,shaderName:M.name,vertexShader:q,fragmentShader:ne,defines:M.defines,customVertexShaderID:Me,customFragmentShaderID:Re,isRawShaderMaterial:M.isRawShaderMaterial===!0,glslVersion:M.glslVersion,precision:d,batching:Xe,instancing:Be,instancingColor:Be&&W.instanceColor!==null,supportsVertexTextures:u,outputColorSpace:Ae===null?n.outputColorSpace:Ae.isXRRenderTarget===!0?Ae.texture.colorSpace:Ni,map:Le,matcap:qe,envMap:O,envMapMode:O&&Y.mapping,envMapCubeUVHeight:Q,aoMap:ye,lightMap:ee,bumpMap:de,normalMap:te,displacementMap:u&&Ue,emissiveMap:we,normalMapObjectSpace:te&&M.normalMapType===im,normalMapTangentSpace:te&&M.normalMapType===zd,metalnessMap:R,roughnessMap:S,anisotropy:G,anisotropyMap:Se,clearcoat:ue,clearcoatMap:Ce,clearcoatNormalMap:Fe,clearcoatRoughnessMap:Je,iridescence:le,iridescenceMap:ce,iridescenceThicknessMap:at,sheen:re,sheenColorMap:N,sheenRoughnessMap:he,specularMap:be,specularColorMap:me,specularIntensityMap:Ne,transmission:Ie,transmissionMap:lt,thicknessMap:ft,gradientMap:st,opaque:M.transparent===!1&&M.blending===es,alphaMap:xe,alphaTest:k,alphaHash:_e,combine:M.combine,mapUv:Le&&_(M.map.channel),aoMapUv:ye&&_(M.aoMap.channel),lightMapUv:ee&&_(M.lightMap.channel),bumpMapUv:de&&_(M.bumpMap.channel),normalMapUv:te&&_(M.normalMap.channel),displacementMapUv:Ue&&_(M.displacementMap.channel),emissiveMapUv:we&&_(M.emissiveMap.channel),metalnessMapUv:R&&_(M.metalnessMap.channel),roughnessMapUv:S&&_(M.roughnessMap.channel),anisotropyMapUv:Se&&_(M.anisotropyMap.channel),clearcoatMapUv:Ce&&_(M.clearcoatMap.channel),clearcoatNormalMapUv:Fe&&_(M.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:Je&&_(M.clearcoatRoughnessMap.channel),iridescenceMapUv:ce&&_(M.iridescenceMap.channel),iridescenceThicknessMapUv:at&&_(M.iridescenceThicknessMap.channel),sheenColorMapUv:N&&_(M.sheenColorMap.channel),sheenRoughnessMapUv:he&&_(M.sheenRoughnessMap.channel),specularMapUv:be&&_(M.specularMap.channel),specularColorMapUv:me&&_(M.specularColorMap.channel),specularIntensityMapUv:Ne&&_(M.specularIntensityMap.channel),transmissionMapUv:lt&&_(M.transmissionMap.channel),thicknessMapUv:ft&&_(M.thicknessMap.channel),alphaMapUv:xe&&_(M.alphaMap.channel),vertexTangents:!!B.attributes.tangent&&(te||G),vertexColors:M.vertexColors,vertexAlphas:M.vertexColors===!0&&!!B.attributes.color&&B.attributes.color.itemSize===4,vertexUv1s:ke,vertexUv2s:ze,vertexUv3s:pt,pointsUvs:W.isPoints===!0&&!!B.attributes.uv&&(Le||xe),fog:!!A,useFog:M.fog===!0,fogExp2:A&&A.isFogExp2,flatShading:M.flatShading===!0,sizeAttenuation:M.sizeAttenuation===!0,logarithmicDepthBuffer:f,skinning:W.isSkinnedMesh===!0,morphTargets:B.morphAttributes.position!==void 0,morphNormals:B.morphAttributes.normal!==void 0,morphColors:B.morphAttributes.color!==void 0,morphTargetsCount:oe,morphTextureStride:pe,numDirLights:v.directional.length,numPointLights:v.point.length,numSpotLights:v.spot.length,numSpotLightMaps:v.spotLightMap.length,numRectAreaLights:v.rectArea.length,numHemiLights:v.hemi.length,numDirLightShadows:v.directionalShadowMap.length,numPointLightShadows:v.pointShadowMap.length,numSpotLightShadows:v.spotShadowMap.length,numSpotLightShadowsWithMaps:v.numSpotLightShadowsWithMaps,numLightProbes:v.numLightProbes,numClippingPlanes:o.numPlanes,numClipIntersection:o.numIntersection,dithering:M.dithering,shadowMapEnabled:n.shadowMap.enabled&&P.length>0,shadowMapType:n.shadowMap.type,toneMapping:yt,useLegacyLights:n._useLegacyLights,decodeVideoTexture:Le&&M.map.isVideoTexture===!0&&vt.getTransfer(M.map.colorSpace)===Ct,premultipliedAlpha:M.premultipliedAlpha,doubleSided:M.side===mt,flipSided:M.side===Zt,useDepthPacking:M.depthPacking>=0,depthPacking:M.depthPacking||0,index0AttributeName:M.index0AttributeName,extensionDerivatives:ve&&M.extensions.derivatives===!0,extensionFragDepth:ve&&M.extensions.fragDepth===!0,extensionDrawBuffers:ve&&M.extensions.drawBuffers===!0,extensionShaderTextureLOD:ve&&M.extensions.shaderTextureLOD===!0,extensionClipCullDistance:ve&&M.extensions.clipCullDistance&&i.has("WEBGL_clip_cull_distance"),rendererExtensionFragDepth:h||i.has("EXT_frag_depth"),rendererExtensionDrawBuffers:h||i.has("WEBGL_draw_buffers"),rendererExtensionShaderTextureLod:h||i.has("EXT_shader_texture_lod"),rendererExtensionParallelShaderCompile:i.has("KHR_parallel_shader_compile"),customProgramCacheKey:M.customProgramCacheKey()}}function m(M){let v=[];if(M.shaderID?v.push(M.shaderID):(v.push(M.customVertexShaderID),v.push(M.customFragmentShaderID)),M.defines!==void 0)for(let P in M.defines)v.push(P),v.push(M.defines[P]);return M.isRawShaderMaterial===!1&&(b(v,M),y(v,M),v.push(n.outputColorSpace)),v.push(M.customProgramCacheKey),v.join()}function b(M,v){M.push(v.precision),M.push(v.outputColorSpace),M.push(v.envMapMode),M.push(v.envMapCubeUVHeight),M.push(v.mapUv),M.push(v.alphaMapUv),M.push(v.lightMapUv),M.push(v.aoMapUv),M.push(v.bumpMapUv),M.push(v.normalMapUv),M.push(v.displacementMapUv),M.push(v.emissiveMapUv),M.push(v.metalnessMapUv),M.push(v.roughnessMapUv),M.push(v.anisotropyMapUv),M.push(v.clearcoatMapUv),M.push(v.clearcoatNormalMapUv),M.push(v.clearcoatRoughnessMapUv),M.push(v.iridescenceMapUv),M.push(v.iridescenceThicknessMapUv),M.push(v.sheenColorMapUv),M.push(v.sheenRoughnessMapUv),M.push(v.specularMapUv),M.push(v.specularColorMapUv),M.push(v.specularIntensityMapUv),M.push(v.transmissionMapUv),M.push(v.thicknessMapUv),M.push(v.combine),M.push(v.fogExp2),M.push(v.sizeAttenuation),M.push(v.morphTargetsCount),M.push(v.morphAttributeCount),M.push(v.numDirLights),M.push(v.numPointLights),M.push(v.numSpotLights),M.push(v.numSpotLightMaps),M.push(v.numHemiLights),M.push(v.numRectAreaLights),M.push(v.numDirLightShadows),M.push(v.numPointLightShadows),M.push(v.numSpotLightShadows),M.push(v.numSpotLightShadowsWithMaps),M.push(v.numLightProbes),M.push(v.shadowMapType),M.push(v.toneMapping),M.push(v.numClippingPlanes),M.push(v.numClipIntersection),M.push(v.depthPacking)}function y(M,v){a.disableAll(),v.isWebGL2&&a.enable(0),v.supportsVertexTextures&&a.enable(1),v.instancing&&a.enable(2),v.instancingColor&&a.enable(3),v.matcap&&a.enable(4),v.envMap&&a.enable(5),v.normalMapObjectSpace&&a.enable(6),v.normalMapTangentSpace&&a.enable(7),v.clearcoat&&a.enable(8),v.iridescence&&a.enable(9),v.alphaTest&&a.enable(10),v.vertexColors&&a.enable(11),v.vertexAlphas&&a.enable(12),v.vertexUv1s&&a.enable(13),v.vertexUv2s&&a.enable(14),v.vertexUv3s&&a.enable(15),v.vertexTangents&&a.enable(16),v.anisotropy&&a.enable(17),v.alphaHash&&a.enable(18),v.batching&&a.enable(19),M.push(a.mask),a.disableAll(),v.fog&&a.enable(0),v.useFog&&a.enable(1),v.flatShading&&a.enable(2),v.logarithmicDepthBuffer&&a.enable(3),v.skinning&&a.enable(4),v.morphTargets&&a.enable(5),v.morphNormals&&a.enable(6),v.morphColors&&a.enable(7),v.premultipliedAlpha&&a.enable(8),v.shadowMapEnabled&&a.enable(9),v.useLegacyLights&&a.enable(10),v.doubleSided&&a.enable(11),v.flipSided&&a.enable(12),v.useDepthPacking&&a.enable(13),v.dithering&&a.enable(14),v.transmission&&a.enable(15),v.sheen&&a.enable(16),v.opaque&&a.enable(17),v.pointsUvs&&a.enable(18),v.decodeVideoTexture&&a.enable(19),M.push(a.mask)}function E(M){let v=g[M.type],P;if(v){let z=di[v];P=os.clone(z.uniforms)}else P=M.uniforms;return P}function L(M,v){let P;for(let z=0,W=c.length;z<W;z++){let A=c[z];if(A.cacheKey===v){P=A,++P.usedTimes;break}}return P===void 0&&(P=new J1(n,v,M,r),c.push(P)),P}function I(M){if(--M.usedTimes===0){let v=c.indexOf(M);c[v]=c[c.length-1],c.pop(),M.destroy()}}function w(M){l.remove(M)}function D(){l.dispose()}return{getParameters:p,getProgramCacheKey:m,getUniforms:E,acquireProgram:L,releaseProgram:I,releaseShaderCache:w,programs:c,dispose:D}}function j1(){let n=new WeakMap;function e(r){let o=n.get(r);return o===void 0&&(o={},n.set(r,o)),o}function t(r){n.delete(r)}function i(r,o,a){n.get(r)[o]=a}function s(){n=new WeakMap}return{get:e,remove:t,update:i,dispose:s}}function Q1(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.material.id!==e.material.id?n.material.id-e.material.id:n.z!==e.z?n.z-e.z:n.id-e.id}function ld(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.z!==e.z?e.z-n.z:n.id-e.id}function cd(){let n=[],e=0,t=[],i=[],s=[];function r(){e=0,t.length=0,i.length=0,s.length=0}function o(f,u,d,g,_,p){let m=n[e];return m===void 0?(m={id:f.id,object:f,geometry:u,material:d,groupOrder:g,renderOrder:f.renderOrder,z:_,group:p},n[e]=m):(m.id=f.id,m.object=f,m.geometry=u,m.material=d,m.groupOrder=g,m.renderOrder=f.renderOrder,m.z=_,m.group=p),e++,m}function a(f,u,d,g,_,p){let m=o(f,u,d,g,_,p);d.transmission>0?i.push(m):d.transparent===!0?s.push(m):t.push(m)}function l(f,u,d,g,_,p){let m=o(f,u,d,g,_,p);d.transmission>0?i.unshift(m):d.transparent===!0?s.unshift(m):t.unshift(m)}function c(f,u){t.length>1&&t.sort(f||Q1),i.length>1&&i.sort(u||ld),s.length>1&&s.sort(u||ld)}function h(){for(let f=e,u=n.length;f<u;f++){let d=n[f];if(d.id===null)break;d.id=null,d.object=null,d.geometry=null,d.material=null,d.group=null}}return{opaque:t,transmissive:i,transparent:s,init:r,push:a,unshift:l,finish:h,sort:c}}function ev(){let n=new WeakMap;function e(i,s){let r=n.get(i),o;return r===void 0?(o=new cd,n.set(i,[o])):s>=r.length?(o=new cd,r.push(o)):o=r[s],o}function t(){n=new WeakMap}return{get:e,dispose:t}}function tv(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"DirectionalLight":t={direction:new x,color:new ge};break;case"SpotLight":t={position:new x,direction:new x,color:new ge,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":t={position:new x,color:new ge,distance:0,decay:0};break;case"HemisphereLight":t={direction:new x,skyColor:new ge,groundColor:new ge};break;case"RectAreaLight":t={color:new ge,position:new x,halfWidth:new x,halfHeight:new x};break}return n[e.id]=t,t}}}function nv(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"DirectionalLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new j};break;case"SpotLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new j};break;case"PointLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new j,shadowCameraNear:1,shadowCameraFar:1e3};break}return n[e.id]=t,t}}}var iv=0;function sv(n,e){return(e.castShadow?2:0)-(n.castShadow?2:0)+(e.map?1:0)-(n.map?1:0)}function rv(n,e){let t=new tv,i=nv(),s={version:0,hash:{directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let h=0;h<9;h++)s.probe.push(new x);let r=new x,o=new Tt,a=new Tt;function l(h,f){let u=0,d=0,g=0;for(let z=0;z<9;z++)s.probe[z].set(0,0,0);let _=0,p=0,m=0,b=0,y=0,E=0,L=0,I=0,w=0,D=0,M=0;h.sort(sv);let v=f===!0?Math.PI:1;for(let z=0,W=h.length;z<W;z++){let A=h[z],B=A.color,H=A.intensity,Y=A.distance,Q=A.shadow&&A.shadow.map?A.shadow.map.texture:null;if(A.isAmbientLight)u+=B.r*H*v,d+=B.g*H*v,g+=B.b*H*v;else if(A.isLightProbe){for(let $=0;$<9;$++)s.probe[$].addScaledVector(A.sh.coefficients[$],H);M++}else if(A.isDirectionalLight){let $=t.get(A);if($.color.copy(A.color).multiplyScalar(A.intensity*v),A.castShadow){let se=A.shadow,oe=i.get(A);oe.shadowBias=se.bias,oe.shadowNormalBias=se.normalBias,oe.shadowRadius=se.radius,oe.shadowMapSize=se.mapSize,s.directionalShadow[_]=oe,s.directionalShadowMap[_]=Q,s.directionalShadowMatrix[_]=A.shadow.matrix,E++}s.directional[_]=$,_++}else if(A.isSpotLight){let $=t.get(A);$.position.setFromMatrixPosition(A.matrixWorld),$.color.copy(B).multiplyScalar(H*v),$.distance=Y,$.coneCos=Math.cos(A.angle),$.penumbraCos=Math.cos(A.angle*(1-A.penumbra)),$.decay=A.decay,s.spot[m]=$;let se=A.shadow;if(A.map&&(s.spotLightMap[w]=A.map,w++,se.updateMatrices(A),A.castShadow&&D++),s.spotLightMatrix[m]=se.matrix,A.castShadow){let oe=i.get(A);oe.shadowBias=se.bias,oe.shadowNormalBias=se.normalBias,oe.shadowRadius=se.radius,oe.shadowMapSize=se.mapSize,s.spotShadow[m]=oe,s.spotShadowMap[m]=Q,I++}m++}else if(A.isRectAreaLight){let $=t.get(A);$.color.copy(B).multiplyScalar(H),$.halfWidth.set(A.width*.5,0,0),$.halfHeight.set(0,A.height*.5,0),s.rectArea[b]=$,b++}else if(A.isPointLight){let $=t.get(A);if($.color.copy(A.color).multiplyScalar(A.intensity*v),$.distance=A.distance,$.decay=A.decay,A.castShadow){let se=A.shadow,oe=i.get(A);oe.shadowBias=se.bias,oe.shadowNormalBias=se.normalBias,oe.shadowRadius=se.radius,oe.shadowMapSize=se.mapSize,oe.shadowCameraNear=se.camera.near,oe.shadowCameraFar=se.camera.far,s.pointShadow[p]=oe,s.pointShadowMap[p]=Q,s.pointShadowMatrix[p]=A.shadow.matrix,L++}s.point[p]=$,p++}else if(A.isHemisphereLight){let $=t.get(A);$.skyColor.copy(A.color).multiplyScalar(H*v),$.groundColor.copy(A.groundColor).multiplyScalar(H*v),s.hemi[y]=$,y++}}b>0&&(e.isWebGL2?n.has("OES_texture_float_linear")===!0?(s.rectAreaLTC1=Ee.LTC_FLOAT_1,s.rectAreaLTC2=Ee.LTC_FLOAT_2):(s.rectAreaLTC1=Ee.LTC_HALF_1,s.rectAreaLTC2=Ee.LTC_HALF_2):n.has("OES_texture_float_linear")===!0?(s.rectAreaLTC1=Ee.LTC_FLOAT_1,s.rectAreaLTC2=Ee.LTC_FLOAT_2):n.has("OES_texture_half_float_linear")===!0?(s.rectAreaLTC1=Ee.LTC_HALF_1,s.rectAreaLTC2=Ee.LTC_HALF_2):console.error("THREE.WebGLRenderer: Unable to use RectAreaLight. Missing WebGL extensions.")),s.ambient[0]=u,s.ambient[1]=d,s.ambient[2]=g;let P=s.hash;(P.directionalLength!==_||P.pointLength!==p||P.spotLength!==m||P.rectAreaLength!==b||P.hemiLength!==y||P.numDirectionalShadows!==E||P.numPointShadows!==L||P.numSpotShadows!==I||P.numSpotMaps!==w||P.numLightProbes!==M)&&(s.directional.length=_,s.spot.length=m,s.rectArea.length=b,s.point.length=p,s.hemi.length=y,s.directionalShadow.length=E,s.directionalShadowMap.length=E,s.pointShadow.length=L,s.pointShadowMap.length=L,s.spotShadow.length=I,s.spotShadowMap.length=I,s.directionalShadowMatrix.length=E,s.pointShadowMatrix.length=L,s.spotLightMatrix.length=I+w-D,s.spotLightMap.length=w,s.numSpotLightShadowsWithMaps=D,s.numLightProbes=M,P.directionalLength=_,P.pointLength=p,P.spotLength=m,P.rectAreaLength=b,P.hemiLength=y,P.numDirectionalShadows=E,P.numPointShadows=L,P.numSpotShadows=I,P.numSpotMaps=w,P.numLightProbes=M,s.version=iv++)}function c(h,f){let u=0,d=0,g=0,_=0,p=0,m=f.matrixWorldInverse;for(let b=0,y=h.length;b<y;b++){let E=h[b];if(E.isDirectionalLight){let L=s.directional[u];L.direction.setFromMatrixPosition(E.matrixWorld),r.setFromMatrixPosition(E.target.matrixWorld),L.direction.sub(r),L.direction.transformDirection(m),u++}else if(E.isSpotLight){let L=s.spot[g];L.position.setFromMatrixPosition(E.matrixWorld),L.position.applyMatrix4(m),L.direction.setFromMatrixPosition(E.matrixWorld),r.setFromMatrixPosition(E.target.matrixWorld),L.direction.sub(r),L.direction.transformDirection(m),g++}else if(E.isRectAreaLight){let L=s.rectArea[_];L.position.setFromMatrixPosition(E.matrixWorld),L.position.applyMatrix4(m),a.identity(),o.copy(E.matrixWorld),o.premultiply(m),a.extractRotation(o),L.halfWidth.set(E.width*.5,0,0),L.halfHeight.set(0,E.height*.5,0),L.halfWidth.applyMatrix4(a),L.halfHeight.applyMatrix4(a),_++}else if(E.isPointLight){let L=s.point[d];L.position.setFromMatrixPosition(E.matrixWorld),L.position.applyMatrix4(m),d++}else if(E.isHemisphereLight){let L=s.hemi[p];L.direction.setFromMatrixPosition(E.matrixWorld),L.direction.transformDirection(m),p++}}}return{setup:l,setupView:c,state:s}}function hd(n,e){let t=new rv(n,e),i=[],s=[];function r(){i.length=0,s.length=0}function o(f){i.push(f)}function a(f){s.push(f)}function l(f){t.setup(i,f)}function c(f){t.setupView(i,f)}return{init:r,state:{lightsArray:i,shadowsArray:s,lights:t},setupLights:l,setupLightsView:c,pushLight:o,pushShadow:a}}function ov(n,e){let t=new WeakMap;function i(r,o=0){let a=t.get(r),l;return a===void 0?(l=new hd(n,e),t.set(r,[l])):o>=a.length?(l=new hd(n,e),a.push(l)):l=a[o],l}function s(){t=new WeakMap}return{get:i,dispose:s}}var lh=class extends xi{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=tm,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}},ch=class extends xi{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}},av=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,lv=`uniform sampler2D shadow_pass;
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
}`;function cv(n,e,t){let i=new bo,s=new j,r=new j,o=new Nt,a=new lh({depthPacking:nm}),l=new ch,c={},h=t.maxTextureSize,f={[yi]:Zt,[Zt]:yi,[mt]:mt},u=new Yt({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new j},radius:{value:4}},vertexShader:av,fragmentShader:lv}),d=u.clone();d.defines.HORIZONTAL_PASS=1;let g=new Lt;g.setAttribute("position",new gn(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let _=new tt(g,u),p=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=Td;let m=this.type;this.render=function(I,w,D){if(p.enabled===!1||p.autoUpdate===!1&&p.needsUpdate===!1||I.length===0)return;let M=n.getRenderTarget(),v=n.getActiveCubeFace(),P=n.getActiveMipmapLevel(),z=n.state;z.setBlending(mi),z.buffers.color.setClear(1,1,1,1),z.buffers.depth.setTest(!0),z.setScissorTest(!1);let W=m!==Di&&this.type===Di,A=m===Di&&this.type!==Di;for(let B=0,H=I.length;B<H;B++){let Y=I[B],Q=Y.shadow;if(Q===void 0){console.warn("THREE.WebGLShadowMap:",Y,"has no shadow.");continue}if(Q.autoUpdate===!1&&Q.needsUpdate===!1)continue;s.copy(Q.mapSize);let $=Q.getFrameExtents();if(s.multiply($),r.copy(Q.mapSize),(s.x>h||s.y>h)&&(s.x>h&&(r.x=Math.floor(h/$.x),s.x=r.x*$.x,Q.mapSize.x=r.x),s.y>h&&(r.y=Math.floor(h/$.y),s.y=r.y*$.y,Q.mapSize.y=r.y)),Q.map===null||W===!0||A===!0){let oe=this.type!==Di?{minFilter:Sn,magFilter:Sn}:{};Q.map!==null&&Q.map.dispose(),Q.map=new an(s.x,s.y,oe),Q.map.texture.name=Y.name+".shadowMap",Q.camera.updateProjectionMatrix()}n.setRenderTarget(Q.map),n.clear();let se=Q.getViewportCount();for(let oe=0;oe<se;oe++){let pe=Q.getViewport(oe);o.set(r.x*pe.x,r.y*pe.y,r.x*pe.z,r.y*pe.w),z.viewport(o),Q.updateMatrices(Y,oe),i=Q.getFrustum(),E(w,D,Q.camera,Y,this.type)}Q.isPointLightShadow!==!0&&this.type===Di&&b(Q,D),Q.needsUpdate=!1}m=this.type,p.needsUpdate=!1,n.setRenderTarget(M,v,P)};function b(I,w){let D=e.update(_);u.defines.VSM_SAMPLES!==I.blurSamples&&(u.defines.VSM_SAMPLES=I.blurSamples,d.defines.VSM_SAMPLES=I.blurSamples,u.needsUpdate=!0,d.needsUpdate=!0),I.mapPass===null&&(I.mapPass=new an(s.x,s.y)),u.uniforms.shadow_pass.value=I.map.texture,u.uniforms.resolution.value=I.mapSize,u.uniforms.radius.value=I.radius,n.setRenderTarget(I.mapPass),n.clear(),n.renderBufferDirect(w,null,D,u,_,null),d.uniforms.shadow_pass.value=I.mapPass.texture,d.uniforms.resolution.value=I.mapSize,d.uniforms.radius.value=I.radius,n.setRenderTarget(I.map),n.clear(),n.renderBufferDirect(w,null,D,d,_,null)}function y(I,w,D,M){let v=null,P=D.isPointLight===!0?I.customDistanceMaterial:I.customDepthMaterial;if(P!==void 0)v=P;else if(v=D.isPointLight===!0?l:a,n.localClippingEnabled&&w.clipShadows===!0&&Array.isArray(w.clippingPlanes)&&w.clippingPlanes.length!==0||w.displacementMap&&w.displacementScale!==0||w.alphaMap&&w.alphaTest>0||w.map&&w.alphaTest>0){let z=v.uuid,W=w.uuid,A=c[z];A===void 0&&(A={},c[z]=A);let B=A[W];B===void 0&&(B=v.clone(),A[W]=B,w.addEventListener("dispose",L)),v=B}if(v.visible=w.visible,v.wireframe=w.wireframe,M===Di?v.side=w.shadowSide!==null?w.shadowSide:w.side:v.side=w.shadowSide!==null?w.shadowSide:f[w.side],v.alphaMap=w.alphaMap,v.alphaTest=w.alphaTest,v.map=w.map,v.clipShadows=w.clipShadows,v.clippingPlanes=w.clippingPlanes,v.clipIntersection=w.clipIntersection,v.displacementMap=w.displacementMap,v.displacementScale=w.displacementScale,v.displacementBias=w.displacementBias,v.wireframeLinewidth=w.wireframeLinewidth,v.linewidth=w.linewidth,D.isPointLight===!0&&v.isMeshDistanceMaterial===!0){let z=n.properties.get(v);z.light=D}return v}function E(I,w,D,M,v){if(I.visible===!1)return;if(I.layers.test(w.layers)&&(I.isMesh||I.isLine||I.isPoints)&&(I.castShadow||I.receiveShadow&&v===Di)&&(!I.frustumCulled||i.intersectsObject(I))){I.modelViewMatrix.multiplyMatrices(D.matrixWorldInverse,I.matrixWorld);let W=e.update(I),A=I.material;if(Array.isArray(A)){let B=W.groups;for(let H=0,Y=B.length;H<Y;H++){let Q=B[H],$=A[Q.materialIndex];if($&&$.visible){let se=y(I,$,M,v);I.onBeforeShadow(n,I,w,D,W,se,Q),n.renderBufferDirect(D,null,W,se,I,Q),I.onAfterShadow(n,I,w,D,W,se,Q)}}}else if(A.visible){let B=y(I,A,M,v);I.onBeforeShadow(n,I,w,D,W,B,null),n.renderBufferDirect(D,null,W,B,I,null),I.onAfterShadow(n,I,w,D,W,B,null)}}let z=I.children;for(let W=0,A=z.length;W<A;W++)E(z[W],w,D,M,v)}function L(I){I.target.removeEventListener("dispose",L);for(let D in c){let M=c[D],v=I.target.uuid;v in M&&(M[v].dispose(),delete M[v])}}}function hv(n,e,t){let i=t.isWebGL2;function s(){let k=!1,_e=new Nt,ve=null,ke=new Nt(0,0,0,0);return{setMask:function(ze){ve!==ze&&!k&&(n.colorMask(ze,ze,ze,ze),ve=ze)},setLocked:function(ze){k=ze},setClear:function(ze,pt,yt,Qt,xn){xn===!0&&(ze*=Qt,pt*=Qt,yt*=Qt),_e.set(ze,pt,yt,Qt),ke.equals(_e)===!1&&(n.clearColor(ze,pt,yt,Qt),ke.copy(_e))},reset:function(){k=!1,ve=null,ke.set(-1,0,0,0)}}}function r(){let k=!1,_e=null,ve=null,ke=null;return{setTest:function(ze){ze?Xe(n.DEPTH_TEST):Le(n.DEPTH_TEST)},setMask:function(ze){_e!==ze&&!k&&(n.depthMask(ze),_e=ze)},setFunc:function(ze){if(ve!==ze){switch(ze){case z0:n.depthFunc(n.NEVER);break;case O0:n.depthFunc(n.ALWAYS);break;case F0:n.depthFunc(n.LESS);break;case za:n.depthFunc(n.LEQUAL);break;case k0:n.depthFunc(n.EQUAL);break;case B0:n.depthFunc(n.GEQUAL);break;case H0:n.depthFunc(n.GREATER);break;case V0:n.depthFunc(n.NOTEQUAL);break;default:n.depthFunc(n.LEQUAL)}ve=ze}},setLocked:function(ze){k=ze},setClear:function(ze){ke!==ze&&(n.clearDepth(ze),ke=ze)},reset:function(){k=!1,_e=null,ve=null,ke=null}}}function o(){let k=!1,_e=null,ve=null,ke=null,ze=null,pt=null,yt=null,Qt=null,xn=null;return{setTest:function(It){k||(It?Xe(n.STENCIL_TEST):Le(n.STENCIL_TEST))},setMask:function(It){_e!==It&&!k&&(n.stencilMask(It),_e=It)},setFunc:function(It,bn,fi){(ve!==It||ke!==bn||ze!==fi)&&(n.stencilFunc(It,bn,fi),ve=It,ke=bn,ze=fi)},setOp:function(It,bn,fi){(pt!==It||yt!==bn||Qt!==fi)&&(n.stencilOp(It,bn,fi),pt=It,yt=bn,Qt=fi)},setLocked:function(It){k=It},setClear:function(It){xn!==It&&(n.clearStencil(It),xn=It)},reset:function(){k=!1,_e=null,ve=null,ke=null,ze=null,pt=null,yt=null,Qt=null,xn=null}}}let a=new s,l=new r,c=new o,h=new WeakMap,f=new WeakMap,u={},d={},g=new WeakMap,_=[],p=null,m=!1,b=null,y=null,E=null,L=null,I=null,w=null,D=null,M=new ge(0,0,0),v=0,P=!1,z=null,W=null,A=null,B=null,H=null,Y=n.getParameter(n.MAX_COMBINED_TEXTURE_IMAGE_UNITS),Q=!1,$=0,se=n.getParameter(n.VERSION);se.indexOf("WebGL")!==-1?($=parseFloat(/^WebGL (\d)/.exec(se)[1]),Q=$>=1):se.indexOf("OpenGL ES")!==-1&&($=parseFloat(/^OpenGL ES (\d)/.exec(se)[1]),Q=$>=2);let oe=null,pe={},q=n.getParameter(n.SCISSOR_BOX),ne=n.getParameter(n.VIEWPORT),Me=new Nt().fromArray(q),Re=new Nt().fromArray(ne);function Ae(k,_e,ve,ke){let ze=new Uint8Array(4),pt=n.createTexture();n.bindTexture(k,pt),n.texParameteri(k,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(k,n.TEXTURE_MAG_FILTER,n.NEAREST);for(let yt=0;yt<ve;yt++)i&&(k===n.TEXTURE_3D||k===n.TEXTURE_2D_ARRAY)?n.texImage3D(_e,0,n.RGBA,1,1,ke,0,n.RGBA,n.UNSIGNED_BYTE,ze):n.texImage2D(_e+yt,0,n.RGBA,1,1,0,n.RGBA,n.UNSIGNED_BYTE,ze);return pt}let Be={};Be[n.TEXTURE_2D]=Ae(n.TEXTURE_2D,n.TEXTURE_2D,1),Be[n.TEXTURE_CUBE_MAP]=Ae(n.TEXTURE_CUBE_MAP,n.TEXTURE_CUBE_MAP_POSITIVE_X,6),i&&(Be[n.TEXTURE_2D_ARRAY]=Ae(n.TEXTURE_2D_ARRAY,n.TEXTURE_2D_ARRAY,1,1),Be[n.TEXTURE_3D]=Ae(n.TEXTURE_3D,n.TEXTURE_3D,1,1)),a.setClear(0,0,0,1),l.setClear(1),c.setClear(0),Xe(n.DEPTH_TEST),l.setFunc(za),we(!1),R(Wu),Xe(n.CULL_FACE),te(mi);function Xe(k){u[k]!==!0&&(n.enable(k),u[k]=!0)}function Le(k){u[k]!==!1&&(n.disable(k),u[k]=!1)}function qe(k,_e){return d[k]!==_e?(n.bindFramebuffer(k,_e),d[k]=_e,i&&(k===n.DRAW_FRAMEBUFFER&&(d[n.FRAMEBUFFER]=_e),k===n.FRAMEBUFFER&&(d[n.DRAW_FRAMEBUFFER]=_e)),!0):!1}function O(k,_e){let ve=_,ke=!1;if(k)if(ve=g.get(_e),ve===void 0&&(ve=[],g.set(_e,ve)),k.isWebGLMultipleRenderTargets){let ze=k.texture;if(ve.length!==ze.length||ve[0]!==n.COLOR_ATTACHMENT0){for(let pt=0,yt=ze.length;pt<yt;pt++)ve[pt]=n.COLOR_ATTACHMENT0+pt;ve.length=ze.length,ke=!0}}else ve[0]!==n.COLOR_ATTACHMENT0&&(ve[0]=n.COLOR_ATTACHMENT0,ke=!0);else ve[0]!==n.BACK&&(ve[0]=n.BACK,ke=!0);ke&&(t.isWebGL2?n.drawBuffers(ve):e.get("WEBGL_draw_buffers").drawBuffersWEBGL(ve))}function ye(k){return p!==k?(n.useProgram(k),p=k,!0):!1}let ee={[Es]:n.FUNC_ADD,[b0]:n.FUNC_SUBTRACT,[M0]:n.FUNC_REVERSE_SUBTRACT};if(i)ee[Yu]=n.MIN,ee[Zu]=n.MAX;else{let k=e.get("EXT_blend_minmax");k!==null&&(ee[Yu]=k.MIN_EXT,ee[Zu]=k.MAX_EXT)}let de={[E0]:n.ZERO,[S0]:n.ONE,[T0]:n.SRC_COLOR,[Wc]:n.SRC_ALPHA,[I0]:n.SRC_ALPHA_SATURATE,[C0]:n.DST_COLOR,[A0]:n.DST_ALPHA,[w0]:n.ONE_MINUS_SRC_COLOR,[Xc]:n.ONE_MINUS_SRC_ALPHA,[P0]:n.ONE_MINUS_DST_COLOR,[R0]:n.ONE_MINUS_DST_ALPHA,[L0]:n.CONSTANT_COLOR,[D0]:n.ONE_MINUS_CONSTANT_COLOR,[U0]:n.CONSTANT_ALPHA,[N0]:n.ONE_MINUS_CONSTANT_ALPHA};function te(k,_e,ve,ke,ze,pt,yt,Qt,xn,It){if(k===mi){m===!0&&(Le(n.BLEND),m=!1);return}if(m===!1&&(Xe(n.BLEND),m=!0),k!==x0){if(k!==b||It!==P){if((y!==Es||I!==Es)&&(n.blendEquation(n.FUNC_ADD),y=Es,I=Es),It)switch(k){case es:n.blendFuncSeparate(n.ONE,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case _i:n.blendFunc(n.ONE,n.ONE);break;case Xu:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case qu:n.blendFuncSeparate(n.ZERO,n.SRC_COLOR,n.ZERO,n.SRC_ALPHA);break;default:console.error("THREE.WebGLState: Invalid blending: ",k);break}else switch(k){case es:n.blendFuncSeparate(n.SRC_ALPHA,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case _i:n.blendFunc(n.SRC_ALPHA,n.ONE);break;case Xu:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case qu:n.blendFunc(n.ZERO,n.SRC_COLOR);break;default:console.error("THREE.WebGLState: Invalid blending: ",k);break}E=null,L=null,w=null,D=null,M.set(0,0,0),v=0,b=k,P=It}return}ze=ze||_e,pt=pt||ve,yt=yt||ke,(_e!==y||ze!==I)&&(n.blendEquationSeparate(ee[_e],ee[ze]),y=_e,I=ze),(ve!==E||ke!==L||pt!==w||yt!==D)&&(n.blendFuncSeparate(de[ve],de[ke],de[pt],de[yt]),E=ve,L=ke,w=pt,D=yt),(Qt.equals(M)===!1||xn!==v)&&(n.blendColor(Qt.r,Qt.g,Qt.b,xn),M.copy(Qt),v=xn),b=k,P=!1}function Ue(k,_e){k.side===mt?Le(n.CULL_FACE):Xe(n.CULL_FACE);let ve=k.side===Zt;_e&&(ve=!ve),we(ve),k.blending===es&&k.transparent===!1?te(mi):te(k.blending,k.blendEquation,k.blendSrc,k.blendDst,k.blendEquationAlpha,k.blendSrcAlpha,k.blendDstAlpha,k.blendColor,k.blendAlpha,k.premultipliedAlpha),l.setFunc(k.depthFunc),l.setTest(k.depthTest),l.setMask(k.depthWrite),a.setMask(k.colorWrite);let ke=k.stencilWrite;c.setTest(ke),ke&&(c.setMask(k.stencilWriteMask),c.setFunc(k.stencilFunc,k.stencilRef,k.stencilFuncMask),c.setOp(k.stencilFail,k.stencilZFail,k.stencilZPass)),G(k.polygonOffset,k.polygonOffsetFactor,k.polygonOffsetUnits),k.alphaToCoverage===!0?Xe(n.SAMPLE_ALPHA_TO_COVERAGE):Le(n.SAMPLE_ALPHA_TO_COVERAGE)}function we(k){z!==k&&(k?n.frontFace(n.CW):n.frontFace(n.CCW),z=k)}function R(k){k!==_0?(Xe(n.CULL_FACE),k!==W&&(k===Wu?n.cullFace(n.BACK):k===v0?n.cullFace(n.FRONT):n.cullFace(n.FRONT_AND_BACK))):Le(n.CULL_FACE),W=k}function S(k){k!==A&&(Q&&n.lineWidth(k),A=k)}function G(k,_e,ve){k?(Xe(n.POLYGON_OFFSET_FILL),(B!==_e||H!==ve)&&(n.polygonOffset(_e,ve),B=_e,H=ve)):Le(n.POLYGON_OFFSET_FILL)}function ue(k){k?Xe(n.SCISSOR_TEST):Le(n.SCISSOR_TEST)}function le(k){k===void 0&&(k=n.TEXTURE0+Y-1),oe!==k&&(n.activeTexture(k),oe=k)}function re(k,_e,ve){ve===void 0&&(oe===null?ve=n.TEXTURE0+Y-1:ve=oe);let ke=pe[ve];ke===void 0&&(ke={type:void 0,texture:void 0},pe[ve]=ke),(ke.type!==k||ke.texture!==_e)&&(oe!==ve&&(n.activeTexture(ve),oe=ve),n.bindTexture(k,_e||Be[k]),ke.type=k,ke.texture=_e)}function Ie(){let k=pe[oe];k!==void 0&&k.type!==void 0&&(n.bindTexture(k.type,null),k.type=void 0,k.texture=void 0)}function Se(){try{n.compressedTexImage2D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function Ce(){try{n.compressedTexImage3D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function Fe(){try{n.texSubImage2D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function Je(){try{n.texSubImage3D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function ce(){try{n.compressedTexSubImage2D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function at(){try{n.compressedTexSubImage3D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function N(){try{n.texStorage2D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function he(){try{n.texStorage3D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function be(){try{n.texImage2D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function me(){try{n.texImage3D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function Ne(k){Me.equals(k)===!1&&(n.scissor(k.x,k.y,k.z,k.w),Me.copy(k))}function lt(k){Re.equals(k)===!1&&(n.viewport(k.x,k.y,k.z,k.w),Re.copy(k))}function ft(k,_e){let ve=f.get(_e);ve===void 0&&(ve=new WeakMap,f.set(_e,ve));let ke=ve.get(k);ke===void 0&&(ke=n.getUniformBlockIndex(_e,k.name),ve.set(k,ke))}function st(k,_e){let ke=f.get(_e).get(k);h.get(_e)!==ke&&(n.uniformBlockBinding(_e,ke,k.__bindingPointIndex),h.set(_e,ke))}function xe(){n.disable(n.BLEND),n.disable(n.CULL_FACE),n.disable(n.DEPTH_TEST),n.disable(n.POLYGON_OFFSET_FILL),n.disable(n.SCISSOR_TEST),n.disable(n.STENCIL_TEST),n.disable(n.SAMPLE_ALPHA_TO_COVERAGE),n.blendEquation(n.FUNC_ADD),n.blendFunc(n.ONE,n.ZERO),n.blendFuncSeparate(n.ONE,n.ZERO,n.ONE,n.ZERO),n.blendColor(0,0,0,0),n.colorMask(!0,!0,!0,!0),n.clearColor(0,0,0,0),n.depthMask(!0),n.depthFunc(n.LESS),n.clearDepth(1),n.stencilMask(4294967295),n.stencilFunc(n.ALWAYS,0,4294967295),n.stencilOp(n.KEEP,n.KEEP,n.KEEP),n.clearStencil(0),n.cullFace(n.BACK),n.frontFace(n.CCW),n.polygonOffset(0,0),n.activeTexture(n.TEXTURE0),n.bindFramebuffer(n.FRAMEBUFFER,null),i===!0&&(n.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),n.bindFramebuffer(n.READ_FRAMEBUFFER,null)),n.useProgram(null),n.lineWidth(1),n.scissor(0,0,n.canvas.width,n.canvas.height),n.viewport(0,0,n.canvas.width,n.canvas.height),u={},oe=null,pe={},d={},g=new WeakMap,_=[],p=null,m=!1,b=null,y=null,E=null,L=null,I=null,w=null,D=null,M=new ge(0,0,0),v=0,P=!1,z=null,W=null,A=null,B=null,H=null,Me.set(0,0,n.canvas.width,n.canvas.height),Re.set(0,0,n.canvas.width,n.canvas.height),a.reset(),l.reset(),c.reset()}return{buffers:{color:a,depth:l,stencil:c},enable:Xe,disable:Le,bindFramebuffer:qe,drawBuffers:O,useProgram:ye,setBlending:te,setMaterial:Ue,setFlipSided:we,setCullFace:R,setLineWidth:S,setPolygonOffset:G,setScissorTest:ue,activeTexture:le,bindTexture:re,unbindTexture:Ie,compressedTexImage2D:Se,compressedTexImage3D:Ce,texImage2D:be,texImage3D:me,updateUBOMapping:ft,uniformBlockBinding:st,texStorage2D:N,texStorage3D:he,texSubImage2D:Fe,texSubImage3D:Je,compressedTexSubImage2D:ce,compressedTexSubImage3D:at,scissor:Ne,viewport:lt,reset:xe}}function uv(n,e,t,i,s,r,o){let a=s.isWebGL2,l=e.has("WEBGL_multisampled_render_to_texture")?e.get("WEBGL_multisampled_render_to_texture"):null,c=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),h=new WeakMap,f,u=new WeakMap,d=!1;try{d=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function g(R,S){return d?new OffscreenCanvas(R,S):Wa("canvas")}function _(R,S,G,ue){let le=1;if((R.width>ue||R.height>ue)&&(le=ue/Math.max(R.width,R.height)),le<1||S===!0)if(typeof HTMLImageElement<"u"&&R instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&R instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&R instanceof ImageBitmap){let re=S?Ga:Math.floor,Ie=re(le*R.width),Se=re(le*R.height);f===void 0&&(f=g(Ie,Se));let Ce=G?g(Ie,Se):f;return Ce.width=Ie,Ce.height=Se,Ce.getContext("2d").drawImage(R,0,0,Ie,Se),console.warn("THREE.WebGLRenderer: Texture has been resized from ("+R.width+"x"+R.height+") to ("+Ie+"x"+Se+")."),Ce}else return"data"in R&&console.warn("THREE.WebGLRenderer: Image in DataTexture is too big ("+R.width+"x"+R.height+")."),R;return R}function p(R){return $c(R.width)&&$c(R.height)}function m(R){return a?!1:R.wrapS!==ni||R.wrapT!==ni||R.minFilter!==Sn&&R.minFilter!==Vn}function b(R,S){return R.generateMipmaps&&S&&R.minFilter!==Sn&&R.minFilter!==Vn}function y(R){n.generateMipmap(R)}function E(R,S,G,ue,le=!1){if(a===!1)return S;if(R!==null){if(n[R]!==void 0)return n[R];console.warn("THREE.WebGLRenderer: Attempt to use non-existing WebGL internal format '"+R+"'")}let re=S;if(S===n.RED&&(G===n.FLOAT&&(re=n.R32F),G===n.HALF_FLOAT&&(re=n.R16F),G===n.UNSIGNED_BYTE&&(re=n.R8)),S===n.RED_INTEGER&&(G===n.UNSIGNED_BYTE&&(re=n.R8UI),G===n.UNSIGNED_SHORT&&(re=n.R16UI),G===n.UNSIGNED_INT&&(re=n.R32UI),G===n.BYTE&&(re=n.R8I),G===n.SHORT&&(re=n.R16I),G===n.INT&&(re=n.R32I)),S===n.RG&&(G===n.FLOAT&&(re=n.RG32F),G===n.HALF_FLOAT&&(re=n.RG16F),G===n.UNSIGNED_BYTE&&(re=n.RG8)),S===n.RGBA){let Ie=le?ka:vt.getTransfer(ue);G===n.FLOAT&&(re=n.RGBA32F),G===n.HALF_FLOAT&&(re=n.RGBA16F),G===n.UNSIGNED_BYTE&&(re=Ie===Ct?n.SRGB8_ALPHA8:n.RGBA8),G===n.UNSIGNED_SHORT_4_4_4_4&&(re=n.RGBA4),G===n.UNSIGNED_SHORT_5_5_5_1&&(re=n.RGB5_A1)}return(re===n.R16F||re===n.R32F||re===n.RG16F||re===n.RG32F||re===n.RGBA16F||re===n.RGBA32F)&&e.get("EXT_color_buffer_float"),re}function L(R,S,G){return b(R,G)===!0||R.isFramebufferTexture&&R.minFilter!==Sn&&R.minFilter!==Vn?Math.log2(Math.max(S.width,S.height))+1:R.mipmaps!==void 0&&R.mipmaps.length>0?R.mipmaps.length:R.isCompressedTexture&&Array.isArray(R.image)?S.mipmaps.length:1}function I(R){return R===Sn||R===Ju||R===lc?n.NEAREST:n.LINEAR}function w(R){let S=R.target;S.removeEventListener("dispose",w),M(S),S.isVideoTexture&&h.delete(S)}function D(R){let S=R.target;S.removeEventListener("dispose",D),P(S)}function M(R){let S=i.get(R);if(S.__webglInit===void 0)return;let G=R.source,ue=u.get(G);if(ue){let le=ue[S.__cacheKey];le.usedTimes--,le.usedTimes===0&&v(R),Object.keys(ue).length===0&&u.delete(G)}i.remove(R)}function v(R){let S=i.get(R);n.deleteTexture(S.__webglTexture);let G=R.source,ue=u.get(G);delete ue[S.__cacheKey],o.memory.textures--}function P(R){let S=R.texture,G=i.get(R),ue=i.get(S);if(ue.__webglTexture!==void 0&&(n.deleteTexture(ue.__webglTexture),o.memory.textures--),R.depthTexture&&R.depthTexture.dispose(),R.isWebGLCubeRenderTarget)for(let le=0;le<6;le++){if(Array.isArray(G.__webglFramebuffer[le]))for(let re=0;re<G.__webglFramebuffer[le].length;re++)n.deleteFramebuffer(G.__webglFramebuffer[le][re]);else n.deleteFramebuffer(G.__webglFramebuffer[le]);G.__webglDepthbuffer&&n.deleteRenderbuffer(G.__webglDepthbuffer[le])}else{if(Array.isArray(G.__webglFramebuffer))for(let le=0;le<G.__webglFramebuffer.length;le++)n.deleteFramebuffer(G.__webglFramebuffer[le]);else n.deleteFramebuffer(G.__webglFramebuffer);if(G.__webglDepthbuffer&&n.deleteRenderbuffer(G.__webglDepthbuffer),G.__webglMultisampledFramebuffer&&n.deleteFramebuffer(G.__webglMultisampledFramebuffer),G.__webglColorRenderbuffer)for(let le=0;le<G.__webglColorRenderbuffer.length;le++)G.__webglColorRenderbuffer[le]&&n.deleteRenderbuffer(G.__webglColorRenderbuffer[le]);G.__webglDepthRenderbuffer&&n.deleteRenderbuffer(G.__webglDepthRenderbuffer)}if(R.isWebGLMultipleRenderTargets)for(let le=0,re=S.length;le<re;le++){let Ie=i.get(S[le]);Ie.__webglTexture&&(n.deleteTexture(Ie.__webglTexture),o.memory.textures--),i.remove(S[le])}i.remove(S),i.remove(R)}let z=0;function W(){z=0}function A(){let R=z;return R>=s.maxTextures&&console.warn("THREE.WebGLTextures: Trying to use "+R+" texture units while this GPU supports only "+s.maxTextures),z+=1,R}function B(R){let S=[];return S.push(R.wrapS),S.push(R.wrapT),S.push(R.wrapR||0),S.push(R.magFilter),S.push(R.minFilter),S.push(R.anisotropy),S.push(R.internalFormat),S.push(R.format),S.push(R.type),S.push(R.generateMipmaps),S.push(R.premultiplyAlpha),S.push(R.flipY),S.push(R.unpackAlignment),S.push(R.colorSpace),S.join()}function H(R,S){let G=i.get(R);if(R.isVideoTexture&&Ue(R),R.isRenderTargetTexture===!1&&R.version>0&&G.__version!==R.version){let ue=R.image;if(ue===null)console.warn("THREE.WebGLRenderer: Texture marked for update but no image data found.");else if(ue.complete===!1)console.warn("THREE.WebGLRenderer: Texture marked for update but image is incomplete");else{Me(G,R,S);return}}t.bindTexture(n.TEXTURE_2D,G.__webglTexture,n.TEXTURE0+S)}function Y(R,S){let G=i.get(R);if(R.version>0&&G.__version!==R.version){Me(G,R,S);return}t.bindTexture(n.TEXTURE_2D_ARRAY,G.__webglTexture,n.TEXTURE0+S)}function Q(R,S){let G=i.get(R);if(R.version>0&&G.__version!==R.version){Me(G,R,S);return}t.bindTexture(n.TEXTURE_3D,G.__webglTexture,n.TEXTURE0+S)}function $(R,S){let G=i.get(R);if(R.version>0&&G.__version!==R.version){Re(G,R,S);return}t.bindTexture(n.TEXTURE_CUBE_MAP,G.__webglTexture,n.TEXTURE0+S)}let se={[yo]:n.REPEAT,[ni]:n.CLAMP_TO_EDGE,[Zc]:n.MIRRORED_REPEAT},oe={[Sn]:n.NEAREST,[Ju]:n.NEAREST_MIPMAP_NEAREST,[lc]:n.NEAREST_MIPMAP_LINEAR,[Vn]:n.LINEAR,[q0]:n.LINEAR_MIPMAP_NEAREST,[_o]:n.LINEAR_MIPMAP_LINEAR},pe={[sm]:n.NEVER,[hm]:n.ALWAYS,[rm]:n.LESS,[Od]:n.LEQUAL,[om]:n.EQUAL,[cm]:n.GEQUAL,[am]:n.GREATER,[lm]:n.NOTEQUAL};function q(R,S,G){if(G?(n.texParameteri(R,n.TEXTURE_WRAP_S,se[S.wrapS]),n.texParameteri(R,n.TEXTURE_WRAP_T,se[S.wrapT]),(R===n.TEXTURE_3D||R===n.TEXTURE_2D_ARRAY)&&n.texParameteri(R,n.TEXTURE_WRAP_R,se[S.wrapR]),n.texParameteri(R,n.TEXTURE_MAG_FILTER,oe[S.magFilter]),n.texParameteri(R,n.TEXTURE_MIN_FILTER,oe[S.minFilter])):(n.texParameteri(R,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(R,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE),(R===n.TEXTURE_3D||R===n.TEXTURE_2D_ARRAY)&&n.texParameteri(R,n.TEXTURE_WRAP_R,n.CLAMP_TO_EDGE),(S.wrapS!==ni||S.wrapT!==ni)&&console.warn("THREE.WebGLRenderer: Texture is not power of two. Texture.wrapS and Texture.wrapT should be set to THREE.ClampToEdgeWrapping."),n.texParameteri(R,n.TEXTURE_MAG_FILTER,I(S.magFilter)),n.texParameteri(R,n.TEXTURE_MIN_FILTER,I(S.minFilter)),S.minFilter!==Sn&&S.minFilter!==Vn&&console.warn("THREE.WebGLRenderer: Texture is not power of two. Texture.minFilter should be set to THREE.NearestFilter or THREE.LinearFilter.")),S.compareFunction&&(n.texParameteri(R,n.TEXTURE_COMPARE_MODE,n.COMPARE_REF_TO_TEXTURE),n.texParameteri(R,n.TEXTURE_COMPARE_FUNC,pe[S.compareFunction])),e.has("EXT_texture_filter_anisotropic")===!0){let ue=e.get("EXT_texture_filter_anisotropic");if(S.magFilter===Sn||S.minFilter!==lc&&S.minFilter!==_o||S.type===ji&&e.has("OES_texture_float_linear")===!1||a===!1&&S.type===Nn&&e.has("OES_texture_half_float_linear")===!1)return;(S.anisotropy>1||i.get(S).__currentAnisotropy)&&(n.texParameterf(R,ue.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(S.anisotropy,s.getMaxAnisotropy())),i.get(S).__currentAnisotropy=S.anisotropy)}}function ne(R,S){let G=!1;R.__webglInit===void 0&&(R.__webglInit=!0,S.addEventListener("dispose",w));let ue=S.source,le=u.get(ue);le===void 0&&(le={},u.set(ue,le));let re=B(S);if(re!==R.__cacheKey){le[re]===void 0&&(le[re]={texture:n.createTexture(),usedTimes:0},o.memory.textures++,G=!0),le[re].usedTimes++;let Ie=le[R.__cacheKey];Ie!==void 0&&(le[R.__cacheKey].usedTimes--,Ie.usedTimes===0&&v(S)),R.__cacheKey=re,R.__webglTexture=le[re].texture}return G}function Me(R,S,G){let ue=n.TEXTURE_2D;(S.isDataArrayTexture||S.isCompressedArrayTexture)&&(ue=n.TEXTURE_2D_ARRAY),S.isData3DTexture&&(ue=n.TEXTURE_3D);let le=ne(R,S),re=S.source;t.bindTexture(ue,R.__webglTexture,n.TEXTURE0+G);let Ie=i.get(re);if(re.version!==Ie.__version||le===!0){t.activeTexture(n.TEXTURE0+G);let Se=vt.getPrimaries(vt.workingColorSpace),Ce=S.colorSpace===Rn?null:vt.getPrimaries(S.colorSpace),Fe=S.colorSpace===Rn||Se===Ce?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,S.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,S.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,S.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,Fe);let Je=m(S)&&p(S.image)===!1,ce=_(S.image,Je,!1,s.maxTextureSize);ce=we(S,ce);let at=p(ce)||a,N=r.convert(S.format,S.colorSpace),he=r.convert(S.type),be=E(S.internalFormat,N,he,S.colorSpace,S.isVideoTexture);q(ue,S,at);let me,Ne=S.mipmaps,lt=a&&S.isVideoTexture!==!0&&be!==Ud,ft=Ie.__version===void 0||le===!0,st=L(S,ce,at);if(S.isDepthTexture)be=n.DEPTH_COMPONENT,a?S.type===ji?be=n.DEPTH_COMPONENT32F:S.type===$i?be=n.DEPTH_COMPONENT24:S.type===ws?be=n.DEPTH24_STENCIL8:be=n.DEPTH_COMPONENT16:S.type===ji&&console.error("WebGLRenderer: Floating point depth texture requires WebGL2."),S.format===As&&be===n.DEPTH_COMPONENT&&S.type!==Bh&&S.type!==$i&&(console.warn("THREE.WebGLRenderer: Use UnsignedShortType or UnsignedIntType for DepthFormat DepthTexture."),S.type=$i,he=r.convert(S.type)),S.format===xr&&be===n.DEPTH_COMPONENT&&(be=n.DEPTH_STENCIL,S.type!==ws&&(console.warn("THREE.WebGLRenderer: Use UnsignedInt248Type for DepthStencilFormat DepthTexture."),S.type=ws,he=r.convert(S.type))),ft&&(lt?t.texStorage2D(n.TEXTURE_2D,1,be,ce.width,ce.height):t.texImage2D(n.TEXTURE_2D,0,be,ce.width,ce.height,0,N,he,null));else if(S.isDataTexture)if(Ne.length>0&&at){lt&&ft&&t.texStorage2D(n.TEXTURE_2D,st,be,Ne[0].width,Ne[0].height);for(let xe=0,k=Ne.length;xe<k;xe++)me=Ne[xe],lt?t.texSubImage2D(n.TEXTURE_2D,xe,0,0,me.width,me.height,N,he,me.data):t.texImage2D(n.TEXTURE_2D,xe,be,me.width,me.height,0,N,he,me.data);S.generateMipmaps=!1}else lt?(ft&&t.texStorage2D(n.TEXTURE_2D,st,be,ce.width,ce.height),t.texSubImage2D(n.TEXTURE_2D,0,0,0,ce.width,ce.height,N,he,ce.data)):t.texImage2D(n.TEXTURE_2D,0,be,ce.width,ce.height,0,N,he,ce.data);else if(S.isCompressedTexture)if(S.isCompressedArrayTexture){lt&&ft&&t.texStorage3D(n.TEXTURE_2D_ARRAY,st,be,Ne[0].width,Ne[0].height,ce.depth);for(let xe=0,k=Ne.length;xe<k;xe++)me=Ne[xe],S.format!==ii?N!==null?lt?t.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,xe,0,0,0,me.width,me.height,ce.depth,N,me.data,0,0):t.compressedTexImage3D(n.TEXTURE_2D_ARRAY,xe,be,me.width,me.height,ce.depth,0,me.data,0,0):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):lt?t.texSubImage3D(n.TEXTURE_2D_ARRAY,xe,0,0,0,me.width,me.height,ce.depth,N,he,me.data):t.texImage3D(n.TEXTURE_2D_ARRAY,xe,be,me.width,me.height,ce.depth,0,N,he,me.data)}else{lt&&ft&&t.texStorage2D(n.TEXTURE_2D,st,be,Ne[0].width,Ne[0].height);for(let xe=0,k=Ne.length;xe<k;xe++)me=Ne[xe],S.format!==ii?N!==null?lt?t.compressedTexSubImage2D(n.TEXTURE_2D,xe,0,0,me.width,me.height,N,me.data):t.compressedTexImage2D(n.TEXTURE_2D,xe,be,me.width,me.height,0,me.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):lt?t.texSubImage2D(n.TEXTURE_2D,xe,0,0,me.width,me.height,N,he,me.data):t.texImage2D(n.TEXTURE_2D,xe,be,me.width,me.height,0,N,he,me.data)}else if(S.isDataArrayTexture)lt?(ft&&t.texStorage3D(n.TEXTURE_2D_ARRAY,st,be,ce.width,ce.height,ce.depth),t.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,0,ce.width,ce.height,ce.depth,N,he,ce.data)):t.texImage3D(n.TEXTURE_2D_ARRAY,0,be,ce.width,ce.height,ce.depth,0,N,he,ce.data);else if(S.isData3DTexture)lt?(ft&&t.texStorage3D(n.TEXTURE_3D,st,be,ce.width,ce.height,ce.depth),t.texSubImage3D(n.TEXTURE_3D,0,0,0,0,ce.width,ce.height,ce.depth,N,he,ce.data)):t.texImage3D(n.TEXTURE_3D,0,be,ce.width,ce.height,ce.depth,0,N,he,ce.data);else if(S.isFramebufferTexture){if(ft)if(lt)t.texStorage2D(n.TEXTURE_2D,st,be,ce.width,ce.height);else{let xe=ce.width,k=ce.height;for(let _e=0;_e<st;_e++)t.texImage2D(n.TEXTURE_2D,_e,be,xe,k,0,N,he,null),xe>>=1,k>>=1}}else if(Ne.length>0&&at){lt&&ft&&t.texStorage2D(n.TEXTURE_2D,st,be,Ne[0].width,Ne[0].height);for(let xe=0,k=Ne.length;xe<k;xe++)me=Ne[xe],lt?t.texSubImage2D(n.TEXTURE_2D,xe,0,0,N,he,me):t.texImage2D(n.TEXTURE_2D,xe,be,N,he,me);S.generateMipmaps=!1}else lt?(ft&&t.texStorage2D(n.TEXTURE_2D,st,be,ce.width,ce.height),t.texSubImage2D(n.TEXTURE_2D,0,0,0,N,he,ce)):t.texImage2D(n.TEXTURE_2D,0,be,N,he,ce);b(S,at)&&y(ue),Ie.__version=re.version,S.onUpdate&&S.onUpdate(S)}R.__version=S.version}function Re(R,S,G){if(S.image.length!==6)return;let ue=ne(R,S),le=S.source;t.bindTexture(n.TEXTURE_CUBE_MAP,R.__webglTexture,n.TEXTURE0+G);let re=i.get(le);if(le.version!==re.__version||ue===!0){t.activeTexture(n.TEXTURE0+G);let Ie=vt.getPrimaries(vt.workingColorSpace),Se=S.colorSpace===Rn?null:vt.getPrimaries(S.colorSpace),Ce=S.colorSpace===Rn||Ie===Se?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,S.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,S.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,S.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,Ce);let Fe=S.isCompressedTexture||S.image[0].isCompressedTexture,Je=S.image[0]&&S.image[0].isDataTexture,ce=[];for(let xe=0;xe<6;xe++)!Fe&&!Je?ce[xe]=_(S.image[xe],!1,!0,s.maxCubemapSize):ce[xe]=Je?S.image[xe].image:S.image[xe],ce[xe]=we(S,ce[xe]);let at=ce[0],N=p(at)||a,he=r.convert(S.format,S.colorSpace),be=r.convert(S.type),me=E(S.internalFormat,he,be,S.colorSpace),Ne=a&&S.isVideoTexture!==!0,lt=re.__version===void 0||ue===!0,ft=L(S,at,N);q(n.TEXTURE_CUBE_MAP,S,N);let st;if(Fe){Ne&&lt&&t.texStorage2D(n.TEXTURE_CUBE_MAP,ft,me,at.width,at.height);for(let xe=0;xe<6;xe++){st=ce[xe].mipmaps;for(let k=0;k<st.length;k++){let _e=st[k];S.format!==ii?he!==null?Ne?t.compressedTexSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+xe,k,0,0,_e.width,_e.height,he,_e.data):t.compressedTexImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+xe,k,me,_e.width,_e.height,0,_e.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+xe,k,0,0,_e.width,_e.height,he,be,_e.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+xe,k,me,_e.width,_e.height,0,he,be,_e.data)}}}else{st=S.mipmaps,Ne&&lt&&(st.length>0&&ft++,t.texStorage2D(n.TEXTURE_CUBE_MAP,ft,me,ce[0].width,ce[0].height));for(let xe=0;xe<6;xe++)if(Je){Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+xe,0,0,0,ce[xe].width,ce[xe].height,he,be,ce[xe].data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+xe,0,me,ce[xe].width,ce[xe].height,0,he,be,ce[xe].data);for(let k=0;k<st.length;k++){let ve=st[k].image[xe].image;Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+xe,k+1,0,0,ve.width,ve.height,he,be,ve.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+xe,k+1,me,ve.width,ve.height,0,he,be,ve.data)}}else{Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+xe,0,0,0,he,be,ce[xe]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+xe,0,me,he,be,ce[xe]);for(let k=0;k<st.length;k++){let _e=st[k];Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+xe,k+1,0,0,he,be,_e.image[xe]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+xe,k+1,me,he,be,_e.image[xe])}}}b(S,N)&&y(n.TEXTURE_CUBE_MAP),re.__version=le.version,S.onUpdate&&S.onUpdate(S)}R.__version=S.version}function Ae(R,S,G,ue,le,re){let Ie=r.convert(G.format,G.colorSpace),Se=r.convert(G.type),Ce=E(G.internalFormat,Ie,Se,G.colorSpace);if(!i.get(S).__hasExternalTextures){let Je=Math.max(1,S.width>>re),ce=Math.max(1,S.height>>re);le===n.TEXTURE_3D||le===n.TEXTURE_2D_ARRAY?t.texImage3D(le,re,Ce,Je,ce,S.depth,0,Ie,Se,null):t.texImage2D(le,re,Ce,Je,ce,0,Ie,Se,null)}t.bindFramebuffer(n.FRAMEBUFFER,R),te(S)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,ue,le,i.get(G).__webglTexture,0,de(S)):(le===n.TEXTURE_2D||le>=n.TEXTURE_CUBE_MAP_POSITIVE_X&&le<=n.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&n.framebufferTexture2D(n.FRAMEBUFFER,ue,le,i.get(G).__webglTexture,re),t.bindFramebuffer(n.FRAMEBUFFER,null)}function Be(R,S,G){if(n.bindRenderbuffer(n.RENDERBUFFER,R),S.depthBuffer&&!S.stencilBuffer){let ue=a===!0?n.DEPTH_COMPONENT24:n.DEPTH_COMPONENT16;if(G||te(S)){let le=S.depthTexture;le&&le.isDepthTexture&&(le.type===ji?ue=n.DEPTH_COMPONENT32F:le.type===$i&&(ue=n.DEPTH_COMPONENT24));let re=de(S);te(S)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,re,ue,S.width,S.height):n.renderbufferStorageMultisample(n.RENDERBUFFER,re,ue,S.width,S.height)}else n.renderbufferStorage(n.RENDERBUFFER,ue,S.width,S.height);n.framebufferRenderbuffer(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.RENDERBUFFER,R)}else if(S.depthBuffer&&S.stencilBuffer){let ue=de(S);G&&te(S)===!1?n.renderbufferStorageMultisample(n.RENDERBUFFER,ue,n.DEPTH24_STENCIL8,S.width,S.height):te(S)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,ue,n.DEPTH24_STENCIL8,S.width,S.height):n.renderbufferStorage(n.RENDERBUFFER,n.DEPTH_STENCIL,S.width,S.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.RENDERBUFFER,R)}else{let ue=S.isWebGLMultipleRenderTargets===!0?S.texture:[S.texture];for(let le=0;le<ue.length;le++){let re=ue[le],Ie=r.convert(re.format,re.colorSpace),Se=r.convert(re.type),Ce=E(re.internalFormat,Ie,Se,re.colorSpace),Fe=de(S);G&&te(S)===!1?n.renderbufferStorageMultisample(n.RENDERBUFFER,Fe,Ce,S.width,S.height):te(S)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,Fe,Ce,S.width,S.height):n.renderbufferStorage(n.RENDERBUFFER,Ce,S.width,S.height)}}n.bindRenderbuffer(n.RENDERBUFFER,null)}function Xe(R,S){if(S&&S.isWebGLCubeRenderTarget)throw new Error("Depth Texture with cube render targets is not supported");if(t.bindFramebuffer(n.FRAMEBUFFER,R),!(S.depthTexture&&S.depthTexture.isDepthTexture))throw new Error("renderTarget.depthTexture must be an instance of THREE.DepthTexture");(!i.get(S.depthTexture).__webglTexture||S.depthTexture.image.width!==S.width||S.depthTexture.image.height!==S.height)&&(S.depthTexture.image.width=S.width,S.depthTexture.image.height=S.height,S.depthTexture.needsUpdate=!0),H(S.depthTexture,0);let ue=i.get(S.depthTexture).__webglTexture,le=de(S);if(S.depthTexture.format===As)te(S)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,ue,0,le):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,ue,0);else if(S.depthTexture.format===xr)te(S)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,ue,0,le):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,ue,0);else throw new Error("Unknown depthTexture format")}function Le(R){let S=i.get(R),G=R.isWebGLCubeRenderTarget===!0;if(R.depthTexture&&!S.__autoAllocateDepthBuffer){if(G)throw new Error("target.depthTexture not supported in Cube render targets");Xe(S.__webglFramebuffer,R)}else if(G){S.__webglDepthbuffer=[];for(let ue=0;ue<6;ue++)t.bindFramebuffer(n.FRAMEBUFFER,S.__webglFramebuffer[ue]),S.__webglDepthbuffer[ue]=n.createRenderbuffer(),Be(S.__webglDepthbuffer[ue],R,!1)}else t.bindFramebuffer(n.FRAMEBUFFER,S.__webglFramebuffer),S.__webglDepthbuffer=n.createRenderbuffer(),Be(S.__webglDepthbuffer,R,!1);t.bindFramebuffer(n.FRAMEBUFFER,null)}function qe(R,S,G){let ue=i.get(R);S!==void 0&&Ae(ue.__webglFramebuffer,R,R.texture,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,0),G!==void 0&&Le(R)}function O(R){let S=R.texture,G=i.get(R),ue=i.get(S);R.addEventListener("dispose",D),R.isWebGLMultipleRenderTargets!==!0&&(ue.__webglTexture===void 0&&(ue.__webglTexture=n.createTexture()),ue.__version=S.version,o.memory.textures++);let le=R.isWebGLCubeRenderTarget===!0,re=R.isWebGLMultipleRenderTargets===!0,Ie=p(R)||a;if(le){G.__webglFramebuffer=[];for(let Se=0;Se<6;Se++)if(a&&S.mipmaps&&S.mipmaps.length>0){G.__webglFramebuffer[Se]=[];for(let Ce=0;Ce<S.mipmaps.length;Ce++)G.__webglFramebuffer[Se][Ce]=n.createFramebuffer()}else G.__webglFramebuffer[Se]=n.createFramebuffer()}else{if(a&&S.mipmaps&&S.mipmaps.length>0){G.__webglFramebuffer=[];for(let Se=0;Se<S.mipmaps.length;Se++)G.__webglFramebuffer[Se]=n.createFramebuffer()}else G.__webglFramebuffer=n.createFramebuffer();if(re)if(s.drawBuffers){let Se=R.texture;for(let Ce=0,Fe=Se.length;Ce<Fe;Ce++){let Je=i.get(Se[Ce]);Je.__webglTexture===void 0&&(Je.__webglTexture=n.createTexture(),o.memory.textures++)}}else console.warn("THREE.WebGLRenderer: WebGLMultipleRenderTargets can only be used with WebGL2 or WEBGL_draw_buffers extension.");if(a&&R.samples>0&&te(R)===!1){let Se=re?S:[S];G.__webglMultisampledFramebuffer=n.createFramebuffer(),G.__webglColorRenderbuffer=[],t.bindFramebuffer(n.FRAMEBUFFER,G.__webglMultisampledFramebuffer);for(let Ce=0;Ce<Se.length;Ce++){let Fe=Se[Ce];G.__webglColorRenderbuffer[Ce]=n.createRenderbuffer(),n.bindRenderbuffer(n.RENDERBUFFER,G.__webglColorRenderbuffer[Ce]);let Je=r.convert(Fe.format,Fe.colorSpace),ce=r.convert(Fe.type),at=E(Fe.internalFormat,Je,ce,Fe.colorSpace,R.isXRRenderTarget===!0),N=de(R);n.renderbufferStorageMultisample(n.RENDERBUFFER,N,at,R.width,R.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+Ce,n.RENDERBUFFER,G.__webglColorRenderbuffer[Ce])}n.bindRenderbuffer(n.RENDERBUFFER,null),R.depthBuffer&&(G.__webglDepthRenderbuffer=n.createRenderbuffer(),Be(G.__webglDepthRenderbuffer,R,!0)),t.bindFramebuffer(n.FRAMEBUFFER,null)}}if(le){t.bindTexture(n.TEXTURE_CUBE_MAP,ue.__webglTexture),q(n.TEXTURE_CUBE_MAP,S,Ie);for(let Se=0;Se<6;Se++)if(a&&S.mipmaps&&S.mipmaps.length>0)for(let Ce=0;Ce<S.mipmaps.length;Ce++)Ae(G.__webglFramebuffer[Se][Ce],R,S,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+Se,Ce);else Ae(G.__webglFramebuffer[Se],R,S,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+Se,0);b(S,Ie)&&y(n.TEXTURE_CUBE_MAP),t.unbindTexture()}else if(re){let Se=R.texture;for(let Ce=0,Fe=Se.length;Ce<Fe;Ce++){let Je=Se[Ce],ce=i.get(Je);t.bindTexture(n.TEXTURE_2D,ce.__webglTexture),q(n.TEXTURE_2D,Je,Ie),Ae(G.__webglFramebuffer,R,Je,n.COLOR_ATTACHMENT0+Ce,n.TEXTURE_2D,0),b(Je,Ie)&&y(n.TEXTURE_2D)}t.unbindTexture()}else{let Se=n.TEXTURE_2D;if((R.isWebGL3DRenderTarget||R.isWebGLArrayRenderTarget)&&(a?Se=R.isWebGL3DRenderTarget?n.TEXTURE_3D:n.TEXTURE_2D_ARRAY:console.error("THREE.WebGLTextures: THREE.Data3DTexture and THREE.DataArrayTexture only supported with WebGL2.")),t.bindTexture(Se,ue.__webglTexture),q(Se,S,Ie),a&&S.mipmaps&&S.mipmaps.length>0)for(let Ce=0;Ce<S.mipmaps.length;Ce++)Ae(G.__webglFramebuffer[Ce],R,S,n.COLOR_ATTACHMENT0,Se,Ce);else Ae(G.__webglFramebuffer,R,S,n.COLOR_ATTACHMENT0,Se,0);b(S,Ie)&&y(Se),t.unbindTexture()}R.depthBuffer&&Le(R)}function ye(R){let S=p(R)||a,G=R.isWebGLMultipleRenderTargets===!0?R.texture:[R.texture];for(let ue=0,le=G.length;ue<le;ue++){let re=G[ue];if(b(re,S)){let Ie=R.isWebGLCubeRenderTarget?n.TEXTURE_CUBE_MAP:n.TEXTURE_2D,Se=i.get(re).__webglTexture;t.bindTexture(Ie,Se),y(Ie),t.unbindTexture()}}}function ee(R){if(a&&R.samples>0&&te(R)===!1){let S=R.isWebGLMultipleRenderTargets?R.texture:[R.texture],G=R.width,ue=R.height,le=n.COLOR_BUFFER_BIT,re=[],Ie=R.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,Se=i.get(R),Ce=R.isWebGLMultipleRenderTargets===!0;if(Ce)for(let Fe=0;Fe<S.length;Fe++)t.bindFramebuffer(n.FRAMEBUFFER,Se.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+Fe,n.RENDERBUFFER,null),t.bindFramebuffer(n.FRAMEBUFFER,Se.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+Fe,n.TEXTURE_2D,null,0);t.bindFramebuffer(n.READ_FRAMEBUFFER,Se.__webglMultisampledFramebuffer),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,Se.__webglFramebuffer);for(let Fe=0;Fe<S.length;Fe++){re.push(n.COLOR_ATTACHMENT0+Fe),R.depthBuffer&&re.push(Ie);let Je=Se.__ignoreDepthValues!==void 0?Se.__ignoreDepthValues:!1;if(Je===!1&&(R.depthBuffer&&(le|=n.DEPTH_BUFFER_BIT),R.stencilBuffer&&(le|=n.STENCIL_BUFFER_BIT)),Ce&&n.framebufferRenderbuffer(n.READ_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.RENDERBUFFER,Se.__webglColorRenderbuffer[Fe]),Je===!0&&(n.invalidateFramebuffer(n.READ_FRAMEBUFFER,[Ie]),n.invalidateFramebuffer(n.DRAW_FRAMEBUFFER,[Ie])),Ce){let ce=i.get(S[Fe]).__webglTexture;n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,ce,0)}n.blitFramebuffer(0,0,G,ue,0,0,G,ue,le,n.NEAREST),c&&n.invalidateFramebuffer(n.READ_FRAMEBUFFER,re)}if(t.bindFramebuffer(n.READ_FRAMEBUFFER,null),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),Ce)for(let Fe=0;Fe<S.length;Fe++){t.bindFramebuffer(n.FRAMEBUFFER,Se.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+Fe,n.RENDERBUFFER,Se.__webglColorRenderbuffer[Fe]);let Je=i.get(S[Fe]).__webglTexture;t.bindFramebuffer(n.FRAMEBUFFER,Se.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+Fe,n.TEXTURE_2D,Je,0)}t.bindFramebuffer(n.DRAW_FRAMEBUFFER,Se.__webglMultisampledFramebuffer)}}function de(R){return Math.min(s.maxSamples,R.samples)}function te(R){let S=i.get(R);return a&&R.samples>0&&e.has("WEBGL_multisampled_render_to_texture")===!0&&S.__useRenderToTexture!==!1}function Ue(R){let S=o.render.frame;h.get(R)!==S&&(h.set(R,S),R.update())}function we(R,S){let G=R.colorSpace,ue=R.format,le=R.type;return R.isCompressedTexture===!0||R.isVideoTexture===!0||R.format===Kc||G!==Ni&&G!==Rn&&(vt.getTransfer(G)===Ct?a===!1?e.has("EXT_sRGB")===!0&&ue===ii?(R.format=Kc,R.minFilter=Vn,R.generateMipmaps=!1):S=Xa.sRGBToLinear(S):(ue!==ii||le!==ns)&&console.warn("THREE.WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):console.error("THREE.WebGLTextures: Unsupported texture color space:",G)),S}this.allocateTextureUnit=A,this.resetTextureUnits=W,this.setTexture2D=H,this.setTexture2DArray=Y,this.setTexture3D=Q,this.setTextureCube=$,this.rebindTextures=qe,this.setupRenderTarget=O,this.updateRenderTargetMipmap=ye,this.updateMultisampleRenderTarget=ee,this.setupDepthRenderbuffer=Le,this.setupFrameBufferTexture=Ae,this.useMultisampledRTT=te}function fv(n,e,t){let i=t.isWebGL2;function s(r,o=Rn){let a,l=vt.getTransfer(o);if(r===ns)return n.UNSIGNED_BYTE;if(r===Cd)return n.UNSIGNED_SHORT_4_4_4_4;if(r===Pd)return n.UNSIGNED_SHORT_5_5_5_1;if(r===Y0)return n.BYTE;if(r===Z0)return n.SHORT;if(r===Bh)return n.UNSIGNED_SHORT;if(r===Rd)return n.INT;if(r===$i)return n.UNSIGNED_INT;if(r===ji)return n.FLOAT;if(r===Nn)return i?n.HALF_FLOAT:(a=e.get("OES_texture_half_float"),a!==null?a.HALF_FLOAT_OES:null);if(r===J0)return n.ALPHA;if(r===ii)return n.RGBA;if(r===K0)return n.LUMINANCE;if(r===$0)return n.LUMINANCE_ALPHA;if(r===As)return n.DEPTH_COMPONENT;if(r===xr)return n.DEPTH_STENCIL;if(r===Kc)return a=e.get("EXT_sRGB"),a!==null?a.SRGB_ALPHA_EXT:null;if(r===j0)return n.RED;if(r===Id)return n.RED_INTEGER;if(r===Q0)return n.RG;if(r===Ld)return n.RG_INTEGER;if(r===Dd)return n.RGBA_INTEGER;if(r===cc||r===hc||r===uc||r===fc)if(l===Ct)if(a=e.get("WEBGL_compressed_texture_s3tc_srgb"),a!==null){if(r===cc)return a.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(r===hc)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(r===uc)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(r===fc)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(a=e.get("WEBGL_compressed_texture_s3tc"),a!==null){if(r===cc)return a.COMPRESSED_RGB_S3TC_DXT1_EXT;if(r===hc)return a.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(r===uc)return a.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(r===fc)return a.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(r===Ku||r===$u||r===ju||r===Qu)if(a=e.get("WEBGL_compressed_texture_pvrtc"),a!==null){if(r===Ku)return a.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(r===$u)return a.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(r===ju)return a.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(r===Qu)return a.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(r===Ud)return a=e.get("WEBGL_compressed_texture_etc1"),a!==null?a.COMPRESSED_RGB_ETC1_WEBGL:null;if(r===ef||r===tf)if(a=e.get("WEBGL_compressed_texture_etc"),a!==null){if(r===ef)return l===Ct?a.COMPRESSED_SRGB8_ETC2:a.COMPRESSED_RGB8_ETC2;if(r===tf)return l===Ct?a.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:a.COMPRESSED_RGBA8_ETC2_EAC}else return null;if(r===nf||r===sf||r===rf||r===of||r===af||r===lf||r===cf||r===hf||r===uf||r===ff||r===df||r===pf||r===mf||r===gf)if(a=e.get("WEBGL_compressed_texture_astc"),a!==null){if(r===nf)return l===Ct?a.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:a.COMPRESSED_RGBA_ASTC_4x4_KHR;if(r===sf)return l===Ct?a.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:a.COMPRESSED_RGBA_ASTC_5x4_KHR;if(r===rf)return l===Ct?a.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:a.COMPRESSED_RGBA_ASTC_5x5_KHR;if(r===of)return l===Ct?a.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:a.COMPRESSED_RGBA_ASTC_6x5_KHR;if(r===af)return l===Ct?a.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:a.COMPRESSED_RGBA_ASTC_6x6_KHR;if(r===lf)return l===Ct?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:a.COMPRESSED_RGBA_ASTC_8x5_KHR;if(r===cf)return l===Ct?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:a.COMPRESSED_RGBA_ASTC_8x6_KHR;if(r===hf)return l===Ct?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:a.COMPRESSED_RGBA_ASTC_8x8_KHR;if(r===uf)return l===Ct?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:a.COMPRESSED_RGBA_ASTC_10x5_KHR;if(r===ff)return l===Ct?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:a.COMPRESSED_RGBA_ASTC_10x6_KHR;if(r===df)return l===Ct?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:a.COMPRESSED_RGBA_ASTC_10x8_KHR;if(r===pf)return l===Ct?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:a.COMPRESSED_RGBA_ASTC_10x10_KHR;if(r===mf)return l===Ct?a.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:a.COMPRESSED_RGBA_ASTC_12x10_KHR;if(r===gf)return l===Ct?a.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:a.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(r===dc||r===yf||r===_f)if(a=e.get("EXT_texture_compression_bptc"),a!==null){if(r===dc)return l===Ct?a.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:a.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(r===yf)return a.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(r===_f)return a.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(r===em||r===vf||r===xf||r===bf)if(a=e.get("EXT_texture_compression_rgtc"),a!==null){if(r===dc)return a.COMPRESSED_RED_RGTC1_EXT;if(r===vf)return a.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(r===xf)return a.COMPRESSED_RED_GREEN_RGTC2_EXT;if(r===bf)return a.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return r===ws?i?n.UNSIGNED_INT_24_8:(a=e.get("WEBGL_depth_texture"),a!==null?a.UNSIGNED_INT_24_8_WEBGL:null):n[r]!==void 0?n[r]:null}return{convert:s}}var hh=class extends mn{constructor(e=[]){super(),this.isArrayCamera=!0,this.cameras=e}},Qi=class extends cn{constructor(){super(),this.isGroup=!0,this.type="Group"}},dv={type:"move"},po=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new Qi,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new Qi,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new x,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new x),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new Qi,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new x,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new x),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){let t=this._hand;if(t)for(let i of e.hand.values())this._getHandJoint(t,i)}return this.dispatchEvent({type:"connected",data:e}),this}disconnect(e){return this.dispatchEvent({type:"disconnected",data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,i){let s=null,r=null,o=null,a=this._targetRay,l=this._grip,c=this._hand;if(e&&t.session.visibilityState!=="visible-blurred"){if(c&&e.hand){o=!0;for(let _ of e.hand.values()){let p=t.getJointPose(_,i),m=this._getHandJoint(c,_);p!==null&&(m.matrix.fromArray(p.transform.matrix),m.matrix.decompose(m.position,m.rotation,m.scale),m.matrixWorldNeedsUpdate=!0,m.jointRadius=p.radius),m.visible=p!==null}let h=c.joints["index-finger-tip"],f=c.joints["thumb-tip"],u=h.position.distanceTo(f.position),d=.02,g=.005;c.inputState.pinching&&u>d+g?(c.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:e.handedness,target:this})):!c.inputState.pinching&&u<=d-g&&(c.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:e.handedness,target:this}))}else l!==null&&e.gripSpace&&(r=t.getPose(e.gripSpace,i),r!==null&&(l.matrix.fromArray(r.transform.matrix),l.matrix.decompose(l.position,l.rotation,l.scale),l.matrixWorldNeedsUpdate=!0,r.linearVelocity?(l.hasLinearVelocity=!0,l.linearVelocity.copy(r.linearVelocity)):l.hasLinearVelocity=!1,r.angularVelocity?(l.hasAngularVelocity=!0,l.angularVelocity.copy(r.angularVelocity)):l.hasAngularVelocity=!1));a!==null&&(s=t.getPose(e.targetRaySpace,i),s===null&&r!==null&&(s=r),s!==null&&(a.matrix.fromArray(s.transform.matrix),a.matrix.decompose(a.position,a.rotation,a.scale),a.matrixWorldNeedsUpdate=!0,s.linearVelocity?(a.hasLinearVelocity=!0,a.linearVelocity.copy(s.linearVelocity)):a.hasLinearVelocity=!1,s.angularVelocity?(a.hasAngularVelocity=!0,a.angularVelocity.copy(s.angularVelocity)):a.hasAngularVelocity=!1,this.dispatchEvent(dv)))}return a!==null&&(a.visible=s!==null),l!==null&&(l.visible=r!==null),c!==null&&(c.visible=o!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){let i=new Qi;i.matrixAutoUpdate=!1,i.visible=!1,e.joints[t.jointName]=i,e.add(i)}return e.joints[t.jointName]}},uh=class extends vi{constructor(e,t){super();let i=this,s=null,r=1,o=null,a="local-floor",l=1,c=null,h=null,f=null,u=null,d=null,g=null,_=t.getContextAttributes(),p=null,m=null,b=[],y=[],E=new j,L=null,I=new mn;I.layers.enable(1),I.viewport=new Nt;let w=new mn;w.layers.enable(2),w.viewport=new Nt;let D=[I,w],M=new hh;M.layers.enable(1),M.layers.enable(2);let v=null,P=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(q){let ne=b[q];return ne===void 0&&(ne=new po,b[q]=ne),ne.getTargetRaySpace()},this.getControllerGrip=function(q){let ne=b[q];return ne===void 0&&(ne=new po,b[q]=ne),ne.getGripSpace()},this.getHand=function(q){let ne=b[q];return ne===void 0&&(ne=new po,b[q]=ne),ne.getHandSpace()};function z(q){let ne=y.indexOf(q.inputSource);if(ne===-1)return;let Me=b[ne];Me!==void 0&&(Me.update(q.inputSource,q.frame,c||o),Me.dispatchEvent({type:q.type,data:q.inputSource}))}function W(){s.removeEventListener("select",z),s.removeEventListener("selectstart",z),s.removeEventListener("selectend",z),s.removeEventListener("squeeze",z),s.removeEventListener("squeezestart",z),s.removeEventListener("squeezeend",z),s.removeEventListener("end",W),s.removeEventListener("inputsourceschange",A);for(let q=0;q<b.length;q++){let ne=y[q];ne!==null&&(y[q]=null,b[q].disconnect(ne))}v=null,P=null,e.setRenderTarget(p),d=null,u=null,f=null,s=null,m=null,pe.stop(),i.isPresenting=!1,e.setPixelRatio(L),e.setSize(E.width,E.height,!1),i.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(q){r=q,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(q){a=q,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return c||o},this.setReferenceSpace=function(q){c=q},this.getBaseLayer=function(){return u!==null?u:d},this.getBinding=function(){return f},this.getFrame=function(){return g},this.getSession=function(){return s},this.setSession=async function(q){if(s=q,s!==null){if(p=e.getRenderTarget(),s.addEventListener("select",z),s.addEventListener("selectstart",z),s.addEventListener("selectend",z),s.addEventListener("squeeze",z),s.addEventListener("squeezestart",z),s.addEventListener("squeezeend",z),s.addEventListener("end",W),s.addEventListener("inputsourceschange",A),_.xrCompatible!==!0&&await t.makeXRCompatible(),L=e.getPixelRatio(),e.getSize(E),s.renderState.layers===void 0||e.capabilities.isWebGL2===!1){let ne={antialias:s.renderState.layers===void 0?_.antialias:!0,alpha:!0,depth:_.depth,stencil:_.stencil,framebufferScaleFactor:r};d=new XRWebGLLayer(s,t,ne),s.updateRenderState({baseLayer:d}),e.setPixelRatio(1),e.setSize(d.framebufferWidth,d.framebufferHeight,!1),m=new an(d.framebufferWidth,d.framebufferHeight,{format:ii,type:ns,colorSpace:e.outputColorSpace,stencilBuffer:_.stencil})}else{let ne=null,Me=null,Re=null;_.depth&&(Re=_.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,ne=_.stencil?xr:As,Me=_.stencil?ws:$i);let Ae={colorFormat:t.RGBA8,depthFormat:Re,scaleFactor:r};f=new XRWebGLBinding(s,t),u=f.createProjectionLayer(Ae),s.updateRenderState({layers:[u]}),e.setPixelRatio(1),e.setSize(u.textureWidth,u.textureHeight,!1),m=new an(u.textureWidth,u.textureHeight,{format:ii,type:ns,depthTexture:new Qa(u.textureWidth,u.textureHeight,Me,void 0,void 0,void 0,void 0,void 0,void 0,ne),stencilBuffer:_.stencil,colorSpace:e.outputColorSpace,samples:_.antialias?4:0});let Be=e.properties.get(m);Be.__ignoreDepthValues=u.ignoreDepthValues}m.isXRRenderTarget=!0,this.setFoveation(l),c=null,o=await s.requestReferenceSpace(a),pe.setContext(s),pe.start(),i.isPresenting=!0,i.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(s!==null)return s.environmentBlendMode};function A(q){for(let ne=0;ne<q.removed.length;ne++){let Me=q.removed[ne],Re=y.indexOf(Me);Re>=0&&(y[Re]=null,b[Re].disconnect(Me))}for(let ne=0;ne<q.added.length;ne++){let Me=q.added[ne],Re=y.indexOf(Me);if(Re===-1){for(let Be=0;Be<b.length;Be++)if(Be>=y.length){y.push(Me),Re=Be;break}else if(y[Be]===null){y[Be]=Me,Re=Be;break}if(Re===-1)break}let Ae=b[Re];Ae&&Ae.connect(Me)}}let B=new x,H=new x;function Y(q,ne,Me){B.setFromMatrixPosition(ne.matrixWorld),H.setFromMatrixPosition(Me.matrixWorld);let Re=B.distanceTo(H),Ae=ne.projectionMatrix.elements,Be=Me.projectionMatrix.elements,Xe=Ae[14]/(Ae[10]-1),Le=Ae[14]/(Ae[10]+1),qe=(Ae[9]+1)/Ae[5],O=(Ae[9]-1)/Ae[5],ye=(Ae[8]-1)/Ae[0],ee=(Be[8]+1)/Be[0],de=Xe*ye,te=Xe*ee,Ue=Re/(-ye+ee),we=Ue*-ye;ne.matrixWorld.decompose(q.position,q.quaternion,q.scale),q.translateX(we),q.translateZ(Ue),q.matrixWorld.compose(q.position,q.quaternion,q.scale),q.matrixWorldInverse.copy(q.matrixWorld).invert();let R=Xe+Ue,S=Le+Ue,G=de-we,ue=te+(Re-we),le=qe*Le/S*R,re=O*Le/S*R;q.projectionMatrix.makePerspective(G,ue,le,re,R,S),q.projectionMatrixInverse.copy(q.projectionMatrix).invert()}function Q(q,ne){ne===null?q.matrixWorld.copy(q.matrix):q.matrixWorld.multiplyMatrices(ne.matrixWorld,q.matrix),q.matrixWorldInverse.copy(q.matrixWorld).invert()}this.updateCamera=function(q){if(s===null)return;M.near=w.near=I.near=q.near,M.far=w.far=I.far=q.far,(v!==M.near||P!==M.far)&&(s.updateRenderState({depthNear:M.near,depthFar:M.far}),v=M.near,P=M.far);let ne=q.parent,Me=M.cameras;Q(M,ne);for(let Re=0;Re<Me.length;Re++)Q(Me[Re],ne);Me.length===2?Y(M,I,w):M.projectionMatrix.copy(I.projectionMatrix),$(q,M,ne)};function $(q,ne,Me){Me===null?q.matrix.copy(ne.matrixWorld):(q.matrix.copy(Me.matrixWorld),q.matrix.invert(),q.matrix.multiply(ne.matrixWorld)),q.matrix.decompose(q.position,q.quaternion,q.scale),q.updateMatrixWorld(!0),q.projectionMatrix.copy(ne.projectionMatrix),q.projectionMatrixInverse.copy(ne.projectionMatrixInverse),q.isPerspectiveCamera&&(q.fov=vo*2*Math.atan(1/q.projectionMatrix.elements[5]),q.zoom=1)}this.getCamera=function(){return M},this.getFoveation=function(){if(!(u===null&&d===null))return l},this.setFoveation=function(q){l=q,u!==null&&(u.fixedFoveation=q),d!==null&&d.fixedFoveation!==void 0&&(d.fixedFoveation=q)};let se=null;function oe(q,ne){if(h=ne.getViewerPose(c||o),g=ne,h!==null){let Me=h.views;d!==null&&(e.setRenderTargetFramebuffer(m,d.framebuffer),e.setRenderTarget(m));let Re=!1;Me.length!==M.cameras.length&&(M.cameras.length=0,Re=!0);for(let Ae=0;Ae<Me.length;Ae++){let Be=Me[Ae],Xe=null;if(d!==null)Xe=d.getViewport(Be);else{let qe=f.getViewSubImage(u,Be);Xe=qe.viewport,Ae===0&&(e.setRenderTargetTextures(m,qe.colorTexture,u.ignoreDepthValues?void 0:qe.depthStencilTexture),e.setRenderTarget(m))}let Le=D[Ae];Le===void 0&&(Le=new mn,Le.layers.enable(Ae),Le.viewport=new Nt,D[Ae]=Le),Le.matrix.fromArray(Be.transform.matrix),Le.matrix.decompose(Le.position,Le.quaternion,Le.scale),Le.projectionMatrix.fromArray(Be.projectionMatrix),Le.projectionMatrixInverse.copy(Le.projectionMatrix).invert(),Le.viewport.set(Xe.x,Xe.y,Xe.width,Xe.height),Ae===0&&(M.matrix.copy(Le.matrix),M.matrix.decompose(M.position,M.quaternion,M.scale)),Re===!0&&M.cameras.push(Le)}}for(let Me=0;Me<b.length;Me++){let Re=y[Me],Ae=b[Me];Re!==null&&Ae!==void 0&&Ae.update(Re,ne,c||o)}se&&se(q,ne),ne.detectedPlanes&&i.dispatchEvent({type:"planesdetected",data:ne}),g=null}let pe=new Hd;pe.setAnimationLoop(oe),this.setAnimationLoop=function(q){se=q},this.dispose=function(){}}};function pv(n,e){function t(p,m){p.matrixAutoUpdate===!0&&p.updateMatrix(),m.value.copy(p.matrix)}function i(p,m){m.color.getRGB(p.fogColor.value,Bd(n)),m.isFog?(p.fogNear.value=m.near,p.fogFar.value=m.far):m.isFogExp2&&(p.fogDensity.value=m.density)}function s(p,m,b,y,E){m.isMeshBasicMaterial||m.isMeshLambertMaterial?r(p,m):m.isMeshToonMaterial?(r(p,m),f(p,m)):m.isMeshPhongMaterial?(r(p,m),h(p,m)):m.isMeshStandardMaterial?(r(p,m),u(p,m),m.isMeshPhysicalMaterial&&d(p,m,E)):m.isMeshMatcapMaterial?(r(p,m),g(p,m)):m.isMeshDepthMaterial?r(p,m):m.isMeshDistanceMaterial?(r(p,m),_(p,m)):m.isMeshNormalMaterial?r(p,m):m.isLineBasicMaterial?(o(p,m),m.isLineDashedMaterial&&a(p,m)):m.isPointsMaterial?l(p,m,b,y):m.isSpriteMaterial?c(p,m):m.isShadowMaterial?(p.color.value.copy(m.color),p.opacity.value=m.opacity):m.isShaderMaterial&&(m.uniformsNeedUpdate=!1)}function r(p,m){p.opacity.value=m.opacity,m.color&&p.diffuse.value.copy(m.color),m.emissive&&p.emissive.value.copy(m.emissive).multiplyScalar(m.emissiveIntensity),m.map&&(p.map.value=m.map,t(m.map,p.mapTransform)),m.alphaMap&&(p.alphaMap.value=m.alphaMap,t(m.alphaMap,p.alphaMapTransform)),m.bumpMap&&(p.bumpMap.value=m.bumpMap,t(m.bumpMap,p.bumpMapTransform),p.bumpScale.value=m.bumpScale,m.side===Zt&&(p.bumpScale.value*=-1)),m.normalMap&&(p.normalMap.value=m.normalMap,t(m.normalMap,p.normalMapTransform),p.normalScale.value.copy(m.normalScale),m.side===Zt&&p.normalScale.value.negate()),m.displacementMap&&(p.displacementMap.value=m.displacementMap,t(m.displacementMap,p.displacementMapTransform),p.displacementScale.value=m.displacementScale,p.displacementBias.value=m.displacementBias),m.emissiveMap&&(p.emissiveMap.value=m.emissiveMap,t(m.emissiveMap,p.emissiveMapTransform)),m.specularMap&&(p.specularMap.value=m.specularMap,t(m.specularMap,p.specularMapTransform)),m.alphaTest>0&&(p.alphaTest.value=m.alphaTest);let b=e.get(m).envMap;if(b&&(p.envMap.value=b,p.flipEnvMap.value=b.isCubeTexture&&b.isRenderTargetTexture===!1?-1:1,p.reflectivity.value=m.reflectivity,p.ior.value=m.ior,p.refractionRatio.value=m.refractionRatio),m.lightMap){p.lightMap.value=m.lightMap;let y=n._useLegacyLights===!0?Math.PI:1;p.lightMapIntensity.value=m.lightMapIntensity*y,t(m.lightMap,p.lightMapTransform)}m.aoMap&&(p.aoMap.value=m.aoMap,p.aoMapIntensity.value=m.aoMapIntensity,t(m.aoMap,p.aoMapTransform))}function o(p,m){p.diffuse.value.copy(m.color),p.opacity.value=m.opacity,m.map&&(p.map.value=m.map,t(m.map,p.mapTransform))}function a(p,m){p.dashSize.value=m.dashSize,p.totalSize.value=m.dashSize+m.gapSize,p.scale.value=m.scale}function l(p,m,b,y){p.diffuse.value.copy(m.color),p.opacity.value=m.opacity,p.size.value=m.size*b,p.scale.value=y*.5,m.map&&(p.map.value=m.map,t(m.map,p.uvTransform)),m.alphaMap&&(p.alphaMap.value=m.alphaMap,t(m.alphaMap,p.alphaMapTransform)),m.alphaTest>0&&(p.alphaTest.value=m.alphaTest)}function c(p,m){p.diffuse.value.copy(m.color),p.opacity.value=m.opacity,p.rotation.value=m.rotation,m.map&&(p.map.value=m.map,t(m.map,p.mapTransform)),m.alphaMap&&(p.alphaMap.value=m.alphaMap,t(m.alphaMap,p.alphaMapTransform)),m.alphaTest>0&&(p.alphaTest.value=m.alphaTest)}function h(p,m){p.specular.value.copy(m.specular),p.shininess.value=Math.max(m.shininess,1e-4)}function f(p,m){m.gradientMap&&(p.gradientMap.value=m.gradientMap)}function u(p,m){p.metalness.value=m.metalness,m.metalnessMap&&(p.metalnessMap.value=m.metalnessMap,t(m.metalnessMap,p.metalnessMapTransform)),p.roughness.value=m.roughness,m.roughnessMap&&(p.roughnessMap.value=m.roughnessMap,t(m.roughnessMap,p.roughnessMapTransform)),e.get(m).envMap&&(p.envMapIntensity.value=m.envMapIntensity)}function d(p,m,b){p.ior.value=m.ior,m.sheen>0&&(p.sheenColor.value.copy(m.sheenColor).multiplyScalar(m.sheen),p.sheenRoughness.value=m.sheenRoughness,m.sheenColorMap&&(p.sheenColorMap.value=m.sheenColorMap,t(m.sheenColorMap,p.sheenColorMapTransform)),m.sheenRoughnessMap&&(p.sheenRoughnessMap.value=m.sheenRoughnessMap,t(m.sheenRoughnessMap,p.sheenRoughnessMapTransform))),m.clearcoat>0&&(p.clearcoat.value=m.clearcoat,p.clearcoatRoughness.value=m.clearcoatRoughness,m.clearcoatMap&&(p.clearcoatMap.value=m.clearcoatMap,t(m.clearcoatMap,p.clearcoatMapTransform)),m.clearcoatRoughnessMap&&(p.clearcoatRoughnessMap.value=m.clearcoatRoughnessMap,t(m.clearcoatRoughnessMap,p.clearcoatRoughnessMapTransform)),m.clearcoatNormalMap&&(p.clearcoatNormalMap.value=m.clearcoatNormalMap,t(m.clearcoatNormalMap,p.clearcoatNormalMapTransform),p.clearcoatNormalScale.value.copy(m.clearcoatNormalScale),m.side===Zt&&p.clearcoatNormalScale.value.negate())),m.iridescence>0&&(p.iridescence.value=m.iridescence,p.iridescenceIOR.value=m.iridescenceIOR,p.iridescenceThicknessMinimum.value=m.iridescenceThicknessRange[0],p.iridescenceThicknessMaximum.value=m.iridescenceThicknessRange[1],m.iridescenceMap&&(p.iridescenceMap.value=m.iridescenceMap,t(m.iridescenceMap,p.iridescenceMapTransform)),m.iridescenceThicknessMap&&(p.iridescenceThicknessMap.value=m.iridescenceThicknessMap,t(m.iridescenceThicknessMap,p.iridescenceThicknessMapTransform))),m.transmission>0&&(p.transmission.value=m.transmission,p.transmissionSamplerMap.value=b.texture,p.transmissionSamplerSize.value.set(b.width,b.height),m.transmissionMap&&(p.transmissionMap.value=m.transmissionMap,t(m.transmissionMap,p.transmissionMapTransform)),p.thickness.value=m.thickness,m.thicknessMap&&(p.thicknessMap.value=m.thicknessMap,t(m.thicknessMap,p.thicknessMapTransform)),p.attenuationDistance.value=m.attenuationDistance,p.attenuationColor.value.copy(m.attenuationColor)),m.anisotropy>0&&(p.anisotropyVector.value.set(m.anisotropy*Math.cos(m.anisotropyRotation),m.anisotropy*Math.sin(m.anisotropyRotation)),m.anisotropyMap&&(p.anisotropyMap.value=m.anisotropyMap,t(m.anisotropyMap,p.anisotropyMapTransform))),p.specularIntensity.value=m.specularIntensity,p.specularColor.value.copy(m.specularColor),m.specularColorMap&&(p.specularColorMap.value=m.specularColorMap,t(m.specularColorMap,p.specularColorMapTransform)),m.specularIntensityMap&&(p.specularIntensityMap.value=m.specularIntensityMap,t(m.specularIntensityMap,p.specularIntensityMapTransform))}function g(p,m){m.matcap&&(p.matcap.value=m.matcap)}function _(p,m){let b=e.get(m).light;p.referencePosition.value.setFromMatrixPosition(b.matrixWorld),p.nearDistance.value=b.shadow.camera.near,p.farDistance.value=b.shadow.camera.far}return{refreshFogUniforms:i,refreshMaterialUniforms:s}}function mv(n,e,t,i){let s={},r={},o=[],a=t.isWebGL2?n.getParameter(n.MAX_UNIFORM_BUFFER_BINDINGS):0;function l(b,y){let E=y.program;i.uniformBlockBinding(b,E)}function c(b,y){let E=s[b.id];E===void 0&&(g(b),E=h(b),s[b.id]=E,b.addEventListener("dispose",p));let L=y.program;i.updateUBOMapping(b,L);let I=e.render.frame;r[b.id]!==I&&(u(b),r[b.id]=I)}function h(b){let y=f();b.__bindingPointIndex=y;let E=n.createBuffer(),L=b.__size,I=b.usage;return n.bindBuffer(n.UNIFORM_BUFFER,E),n.bufferData(n.UNIFORM_BUFFER,L,I),n.bindBuffer(n.UNIFORM_BUFFER,null),n.bindBufferBase(n.UNIFORM_BUFFER,y,E),E}function f(){for(let b=0;b<a;b++)if(o.indexOf(b)===-1)return o.push(b),b;return console.error("THREE.WebGLRenderer: Maximum number of simultaneously usable uniforms groups reached."),0}function u(b){let y=s[b.id],E=b.uniforms,L=b.__cache;n.bindBuffer(n.UNIFORM_BUFFER,y);for(let I=0,w=E.length;I<w;I++){let D=Array.isArray(E[I])?E[I]:[E[I]];for(let M=0,v=D.length;M<v;M++){let P=D[M];if(d(P,I,M,L)===!0){let z=P.__offset,W=Array.isArray(P.value)?P.value:[P.value],A=0;for(let B=0;B<W.length;B++){let H=W[B],Y=_(H);typeof H=="number"||typeof H=="boolean"?(P.__data[0]=H,n.bufferSubData(n.UNIFORM_BUFFER,z+A,P.__data)):H.isMatrix3?(P.__data[0]=H.elements[0],P.__data[1]=H.elements[1],P.__data[2]=H.elements[2],P.__data[3]=0,P.__data[4]=H.elements[3],P.__data[5]=H.elements[4],P.__data[6]=H.elements[5],P.__data[7]=0,P.__data[8]=H.elements[6],P.__data[9]=H.elements[7],P.__data[10]=H.elements[8],P.__data[11]=0):(H.toArray(P.__data,A),A+=Y.storage/Float32Array.BYTES_PER_ELEMENT)}n.bufferSubData(n.UNIFORM_BUFFER,z,P.__data)}}}n.bindBuffer(n.UNIFORM_BUFFER,null)}function d(b,y,E,L){let I=b.value,w=y+"_"+E;if(L[w]===void 0)return typeof I=="number"||typeof I=="boolean"?L[w]=I:L[w]=I.clone(),!0;{let D=L[w];if(typeof I=="number"||typeof I=="boolean"){if(D!==I)return L[w]=I,!0}else if(D.equals(I)===!1)return D.copy(I),!0}return!1}function g(b){let y=b.uniforms,E=0,L=16;for(let w=0,D=y.length;w<D;w++){let M=Array.isArray(y[w])?y[w]:[y[w]];for(let v=0,P=M.length;v<P;v++){let z=M[v],W=Array.isArray(z.value)?z.value:[z.value];for(let A=0,B=W.length;A<B;A++){let H=W[A],Y=_(H),Q=E%L;Q!==0&&L-Q<Y.boundary&&(E+=L-Q),z.__data=new Float32Array(Y.storage/Float32Array.BYTES_PER_ELEMENT),z.__offset=E,E+=Y.storage}}}let I=E%L;return I>0&&(E+=L-I),b.__size=E,b.__cache={},this}function _(b){let y={boundary:0,storage:0};return typeof b=="number"||typeof b=="boolean"?(y.boundary=4,y.storage=4):b.isVector2?(y.boundary=8,y.storage=8):b.isVector3||b.isColor?(y.boundary=16,y.storage=12):b.isVector4?(y.boundary=16,y.storage=16):b.isMatrix3?(y.boundary=48,y.storage=48):b.isMatrix4?(y.boundary=64,y.storage=64):b.isTexture?console.warn("THREE.WebGLRenderer: Texture samplers can not be part of an uniforms group."):console.warn("THREE.WebGLRenderer: Unsupported uniform value type.",b),y}function p(b){let y=b.target;y.removeEventListener("dispose",p);let E=o.indexOf(y.__bindingPointIndex);o.splice(E,1),n.deleteBuffer(s[y.id]),delete s[y.id],delete r[y.id]}function m(){for(let b in s)n.deleteBuffer(s[b]);o=[],s={},r={}}return{bind:l,update:c,dispose:m}}var Mo=class{constructor(e={}){let{canvas:t=Tm(),context:i=null,depth:s=!0,stencil:r=!0,alpha:o=!1,antialias:a=!1,premultipliedAlpha:l=!0,preserveDrawingBuffer:c=!1,powerPreference:h="default",failIfMajorPerformanceCaveat:f=!1}=e;this.isWebGLRenderer=!0;let u;i!==null?u=i.getContextAttributes().alpha:u=o;let d=new Uint32Array(4),g=new Int32Array(4),_=null,p=null,m=[],b=[];this.domElement=t,this.debug={checkShaderErrors:!0,onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this._outputColorSpace=Ht,this._useLegacyLights=!1,this.toneMapping=ts,this.toneMappingExposure=1;let y=this,E=!1,L=0,I=0,w=null,D=-1,M=null,v=new Nt,P=new Nt,z=null,W=new ge(0),A=0,B=t.width,H=t.height,Y=1,Q=null,$=null,se=new Nt(0,0,B,H),oe=new Nt(0,0,B,H),pe=!1,q=new bo,ne=!1,Me=!1,Re=null,Ae=new Tt,Be=new j,Xe=new x,Le={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0};function qe(){return w===null?Y:1}let O=i;function ye(C,V){for(let Z=0;Z<C.length;Z++){let J=C[Z],X=t.getContext(J,V);if(X!==null)return X}return null}try{let C={alpha:!0,depth:s,stencil:r,antialias:a,premultipliedAlpha:l,preserveDrawingBuffer:c,powerPreference:h,failIfMajorPerformanceCaveat:f};if("setAttribute"in t&&t.setAttribute("data-engine",`three.js r${Uh}`),t.addEventListener("webglcontextlost",xe,!1),t.addEventListener("webglcontextrestored",k,!1),t.addEventListener("webglcontextcreationerror",_e,!1),O===null){let V=["webgl2","webgl","experimental-webgl"];if(y.isWebGL1Renderer===!0&&V.shift(),O=ye(V,C),O===null)throw ye(V)?new Error("Error creating WebGL context with your selected attributes."):new Error("Error creating WebGL context.")}typeof WebGLRenderingContext<"u"&&O instanceof WebGLRenderingContext&&console.warn("THREE.WebGLRenderer: WebGL 1 support was deprecated in r153 and will be removed in r163."),O.getShaderPrecisionFormat===void 0&&(O.getShaderPrecisionFormat=function(){return{rangeMin:1,rangeMax:1,precision:1}})}catch(C){throw console.error("THREE.WebGLRenderer: "+C.message),C}let ee,de,te,Ue,we,R,S,G,ue,le,re,Ie,Se,Ce,Fe,Je,ce,at,N,he,be,me,Ne,lt;function ft(){ee=new U_(O),de=new R_(O,ee,e),ee.init(de),me=new fv(O,ee,de),te=new hv(O,ee,de),Ue=new O_(O),we=new j1,R=new uv(O,ee,te,we,de,me,Ue),S=new P_(y),G=new D_(y),ue=new Xm(O,de),Ne=new w_(O,ee,ue,de),le=new N_(O,ue,Ue,Ne),re=new H_(O,le,ue,Ue),N=new B_(O,de,R),Je=new C_(we),Ie=new $1(y,S,G,ee,de,Ne,Je),Se=new pv(y,we),Ce=new ev,Fe=new ov(ee,de),at=new T_(y,S,G,te,re,u,l),ce=new cv(y,re,de),lt=new mv(O,Ue,de,te),he=new A_(O,ee,Ue,de),be=new z_(O,ee,Ue,de),Ue.programs=Ie.programs,y.capabilities=de,y.extensions=ee,y.properties=we,y.renderLists=Ce,y.shadowMap=ce,y.state=te,y.info=Ue}ft();let st=new uh(y,O);this.xr=st,this.getContext=function(){return O},this.getContextAttributes=function(){return O.getContextAttributes()},this.forceContextLoss=function(){let C=ee.get("WEBGL_lose_context");C&&C.loseContext()},this.forceContextRestore=function(){let C=ee.get("WEBGL_lose_context");C&&C.restoreContext()},this.getPixelRatio=function(){return Y},this.setPixelRatio=function(C){C!==void 0&&(Y=C,this.setSize(B,H,!1))},this.getSize=function(C){return C.set(B,H)},this.setSize=function(C,V,Z=!0){if(st.isPresenting){console.warn("THREE.WebGLRenderer: Can't change size while VR device is presenting.");return}B=C,H=V,t.width=Math.floor(C*Y),t.height=Math.floor(V*Y),Z===!0&&(t.style.width=C+"px",t.style.height=V+"px"),this.setViewport(0,0,C,V)},this.getDrawingBufferSize=function(C){return C.set(B*Y,H*Y).floor()},this.setDrawingBufferSize=function(C,V,Z){B=C,H=V,Y=Z,t.width=Math.floor(C*Z),t.height=Math.floor(V*Z),this.setViewport(0,0,C,V)},this.getCurrentViewport=function(C){return C.copy(v)},this.getViewport=function(C){return C.copy(se)},this.setViewport=function(C,V,Z,J){C.isVector4?se.set(C.x,C.y,C.z,C.w):se.set(C,V,Z,J),te.viewport(v.copy(se).multiplyScalar(Y).floor())},this.getScissor=function(C){return C.copy(oe)},this.setScissor=function(C,V,Z,J){C.isVector4?oe.set(C.x,C.y,C.z,C.w):oe.set(C,V,Z,J),te.scissor(P.copy(oe).multiplyScalar(Y).floor())},this.getScissorTest=function(){return pe},this.setScissorTest=function(C){te.setScissorTest(pe=C)},this.setOpaqueSort=function(C){Q=C},this.setTransparentSort=function(C){$=C},this.getClearColor=function(C){return C.copy(at.getClearColor())},this.setClearColor=function(){at.setClearColor.apply(at,arguments)},this.getClearAlpha=function(){return at.getClearAlpha()},this.setClearAlpha=function(){at.setClearAlpha.apply(at,arguments)},this.clear=function(C=!0,V=!0,Z=!0){let J=0;if(C){let X=!1;if(w!==null){let Pe=w.texture.format;X=Pe===Dd||Pe===Ld||Pe===Id}if(X){let Pe=w.texture.type,Oe=Pe===ns||Pe===$i||Pe===Bh||Pe===ws||Pe===Cd||Pe===Pd,Ge=at.getClearColor(),Ye=at.getClearAlpha(),rt=Ge.r,$e=Ge.g,et=Ge.b;Oe?(d[0]=rt,d[1]=$e,d[2]=et,d[3]=Ye,O.clearBufferuiv(O.COLOR,0,d)):(g[0]=rt,g[1]=$e,g[2]=et,g[3]=Ye,O.clearBufferiv(O.COLOR,0,g))}else J|=O.COLOR_BUFFER_BIT}V&&(J|=O.DEPTH_BUFFER_BIT),Z&&(J|=O.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),O.clear(J)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.dispose=function(){t.removeEventListener("webglcontextlost",xe,!1),t.removeEventListener("webglcontextrestored",k,!1),t.removeEventListener("webglcontextcreationerror",_e,!1),Ce.dispose(),Fe.dispose(),we.dispose(),S.dispose(),G.dispose(),re.dispose(),Ne.dispose(),lt.dispose(),Ie.dispose(),st.dispose(),st.removeEventListener("sessionstart",xn),st.removeEventListener("sessionend",It),Re&&(Re.dispose(),Re=null),bn.stop()};function xe(C){C.preventDefault(),console.log("THREE.WebGLRenderer: Context Lost."),E=!0}function k(){console.log("THREE.WebGLRenderer: Context Restored."),E=!1;let C=Ue.autoReset,V=ce.enabled,Z=ce.autoUpdate,J=ce.needsUpdate,X=ce.type;ft(),Ue.autoReset=C,ce.enabled=V,ce.autoUpdate=Z,ce.needsUpdate=J,ce.type=X}function _e(C){console.error("THREE.WebGLRenderer: A WebGL context could not be created. Reason: ",C.statusMessage)}function ve(C){let V=C.target;V.removeEventListener("dispose",ve),ke(V)}function ke(C){ze(C),we.remove(C)}function ze(C){let V=we.get(C).programs;V!==void 0&&(V.forEach(function(Z){Ie.releaseProgram(Z)}),C.isShaderMaterial&&Ie.releaseShaderCache(C))}this.renderBufferDirect=function(C,V,Z,J,X,Pe){V===null&&(V=Le);let Oe=X.isMesh&&X.matrixWorld.determinant()<0,Ge=p0(C,V,Z,J,X);te.setMaterial(J,Oe);let Ye=Z.index,rt=1;if(J.wireframe===!0){if(Ye=le.getWireframeAttribute(Z),Ye===void 0)return;rt=2}let $e=Z.drawRange,et=Z.attributes.position,Vt=$e.start*rt,In=($e.start+$e.count)*rt;Pe!==null&&(Vt=Math.max(Vt,Pe.start*rt),In=Math.min(In,(Pe.start+Pe.count)*rt)),Ye!==null?(Vt=Math.max(Vt,0),In=Math.min(In,Ye.count)):et!=null&&(Vt=Math.max(Vt,0),In=Math.min(In,et.count));let en=In-Vt;if(en<0||en===1/0)return;Ne.setup(X,J,Ge,Z,Ye);let Ai,Ot=he;if(Ye!==null&&(Ai=ue.get(Ye),Ot=be,Ot.setIndex(Ai)),X.isMesh)J.wireframe===!0?(te.setLineWidth(J.wireframeLinewidth*qe()),Ot.setMode(O.LINES)):Ot.setMode(O.TRIANGLES);else if(X.isLine){let ct=J.linewidth;ct===void 0&&(ct=1),te.setLineWidth(ct*qe()),X.isLineSegments?Ot.setMode(O.LINES):X.isLineLoop?Ot.setMode(O.LINE_LOOP):Ot.setMode(O.LINE_STRIP)}else X.isPoints?Ot.setMode(O.POINTS):X.isSprite&&Ot.setMode(O.TRIANGLES);if(X.isBatchedMesh)Ot.renderMultiDraw(X._multiDrawStarts,X._multiDrawCounts,X._multiDrawCount);else if(X.isInstancedMesh)Ot.renderInstances(Vt,en,X.count);else if(Z.isInstancedBufferGeometry){let ct=Z._maxInstanceCount!==void 0?Z._maxInstanceCount:1/0,sc=Math.min(Z.instanceCount,ct);Ot.renderInstances(Vt,en,sc)}else Ot.render(Vt,en)};function pt(C,V,Z){C.transparent===!0&&C.side===mt&&C.forceSinglePass===!1?(C.side=Zt,C.needsUpdate=!0,ra(C,V,Z),C.side=yi,C.needsUpdate=!0,ra(C,V,Z),C.side=mt):ra(C,V,Z)}this.compile=function(C,V,Z=null){Z===null&&(Z=C),p=Fe.get(Z),p.init(),b.push(p),Z.traverseVisible(function(X){X.isLight&&X.layers.test(V.layers)&&(p.pushLight(X),X.castShadow&&p.pushShadow(X))}),C!==Z&&C.traverseVisible(function(X){X.isLight&&X.layers.test(V.layers)&&(p.pushLight(X),X.castShadow&&p.pushShadow(X))}),p.setupLights(y._useLegacyLights);let J=new Set;return C.traverse(function(X){let Pe=X.material;if(Pe)if(Array.isArray(Pe))for(let Oe=0;Oe<Pe.length;Oe++){let Ge=Pe[Oe];pt(Ge,Z,X),J.add(Ge)}else pt(Pe,Z,X),J.add(Pe)}),b.pop(),p=null,J},this.compileAsync=function(C,V,Z=null){let J=this.compile(C,V,Z);return new Promise(X=>{function Pe(){if(J.forEach(function(Oe){we.get(Oe).currentProgram.isReady()&&J.delete(Oe)}),J.size===0){X(C);return}setTimeout(Pe,10)}ee.get("KHR_parallel_shader_compile")!==null?Pe():setTimeout(Pe,10)})};let yt=null;function Qt(C){yt&&yt(C)}function xn(){bn.stop()}function It(){bn.start()}let bn=new Hd;bn.setAnimationLoop(Qt),typeof self<"u"&&bn.setContext(self),this.setAnimationLoop=function(C){yt=C,st.setAnimationLoop(C),C===null?bn.stop():bn.start()},st.addEventListener("sessionstart",xn),st.addEventListener("sessionend",It),this.render=function(C,V){if(V!==void 0&&V.isCamera!==!0){console.error("THREE.WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(E===!0)return;C.matrixWorldAutoUpdate===!0&&C.updateMatrixWorld(),V.parent===null&&V.matrixWorldAutoUpdate===!0&&V.updateMatrixWorld(),st.enabled===!0&&st.isPresenting===!0&&(st.cameraAutoUpdate===!0&&st.updateCamera(V),V=st.getCamera()),C.isScene===!0&&C.onBeforeRender(y,C,V,w),p=Fe.get(C,b.length),p.init(),b.push(p),Ae.multiplyMatrices(V.projectionMatrix,V.matrixWorldInverse),q.setFromProjectionMatrix(Ae),Me=this.localClippingEnabled,ne=Je.init(this.clippingPlanes,Me),_=Ce.get(C,m.length),_.init(),m.push(_),fi(C,V,0,y.sortObjects),_.finish(),y.sortObjects===!0&&_.sort(Q,$),this.info.render.frame++,ne===!0&&Je.beginShadows();let Z=p.state.shadowsArray;if(ce.render(Z,C,V),ne===!0&&Je.endShadows(),this.info.autoReset===!0&&this.info.reset(),at.render(_,C),p.setupLights(y._useLegacyLights),V.isArrayCamera){let J=V.cameras;for(let X=0,Pe=J.length;X<Pe;X++){let Oe=J[X];Fu(_,C,Oe,Oe.viewport)}}else Fu(_,C,V);w!==null&&(R.updateMultisampleRenderTarget(w),R.updateRenderTargetMipmap(w)),C.isScene===!0&&C.onAfterRender(y,C,V),Ne.resetDefaultState(),D=-1,M=null,b.pop(),b.length>0?p=b[b.length-1]:p=null,m.pop(),m.length>0?_=m[m.length-1]:_=null};function fi(C,V,Z,J){if(C.visible===!1)return;if(C.layers.test(V.layers)){if(C.isGroup)Z=C.renderOrder;else if(C.isLOD)C.autoUpdate===!0&&C.update(V);else if(C.isLight)p.pushLight(C),C.castShadow&&p.pushShadow(C);else if(C.isSprite){if(!C.frustumCulled||q.intersectsSprite(C)){J&&Xe.setFromMatrixPosition(C.matrixWorld).applyMatrix4(Ae);let Oe=re.update(C),Ge=C.material;Ge.visible&&_.push(C,Oe,Ge,Z,Xe.z,null)}}else if((C.isMesh||C.isLine||C.isPoints)&&(!C.frustumCulled||q.intersectsObject(C))){let Oe=re.update(C),Ge=C.material;if(J&&(C.boundingSphere!==void 0?(C.boundingSphere===null&&C.computeBoundingSphere(),Xe.copy(C.boundingSphere.center)):(Oe.boundingSphere===null&&Oe.computeBoundingSphere(),Xe.copy(Oe.boundingSphere.center)),Xe.applyMatrix4(C.matrixWorld).applyMatrix4(Ae)),Array.isArray(Ge)){let Ye=Oe.groups;for(let rt=0,$e=Ye.length;rt<$e;rt++){let et=Ye[rt],Vt=Ge[et.materialIndex];Vt&&Vt.visible&&_.push(C,Oe,Vt,Z,Xe.z,et)}}else Ge.visible&&_.push(C,Oe,Ge,Z,Xe.z,null)}}let Pe=C.children;for(let Oe=0,Ge=Pe.length;Oe<Ge;Oe++)fi(Pe[Oe],V,Z,J)}function Fu(C,V,Z,J){let X=C.opaque,Pe=C.transmissive,Oe=C.transparent;p.setupLightsView(Z),ne===!0&&Je.setGlobalState(y.clippingPlanes,Z),Pe.length>0&&d0(X,Pe,V,Z),J&&te.viewport(v.copy(J)),X.length>0&&sa(X,V,Z),Pe.length>0&&sa(Pe,V,Z),Oe.length>0&&sa(Oe,V,Z),te.buffers.depth.setTest(!0),te.buffers.depth.setMask(!0),te.buffers.color.setMask(!0),te.setPolygonOffset(!1)}function d0(C,V,Z,J){if((Z.isScene===!0?Z.overrideMaterial:null)!==null)return;let Pe=de.isWebGL2;Re===null&&(Re=new an(1,1,{generateMipmaps:!0,type:ee.has("EXT_color_buffer_half_float")?Nn:ns,minFilter:_o,samples:Pe?4:0})),y.getDrawingBufferSize(Be),Pe?Re.setSize(Be.x,Be.y):Re.setSize(Ga(Be.x),Ga(Be.y));let Oe=y.getRenderTarget();y.setRenderTarget(Re),y.getClearColor(W),A=y.getClearAlpha(),A<1&&y.setClearColor(16777215,.5),y.clear();let Ge=y.toneMapping;y.toneMapping=ts,sa(C,Z,J),R.updateMultisampleRenderTarget(Re),R.updateRenderTargetMipmap(Re);let Ye=!1;for(let rt=0,$e=V.length;rt<$e;rt++){let et=V[rt],Vt=et.object,In=et.geometry,en=et.material,Ai=et.group;if(en.side===mt&&Vt.layers.test(J.layers)){let Ot=en.side;en.side=Zt,en.needsUpdate=!0,ku(Vt,Z,J,In,en,Ai),en.side=Ot,en.needsUpdate=!0,Ye=!0}}Ye===!0&&(R.updateMultisampleRenderTarget(Re),R.updateRenderTargetMipmap(Re)),y.setRenderTarget(Oe),y.setClearColor(W,A),y.toneMapping=Ge}function sa(C,V,Z){let J=V.isScene===!0?V.overrideMaterial:null;for(let X=0,Pe=C.length;X<Pe;X++){let Oe=C[X],Ge=Oe.object,Ye=Oe.geometry,rt=J===null?Oe.material:J,$e=Oe.group;Ge.layers.test(Z.layers)&&ku(Ge,V,Z,Ye,rt,$e)}}function ku(C,V,Z,J,X,Pe){C.onBeforeRender(y,V,Z,J,X,Pe),C.modelViewMatrix.multiplyMatrices(Z.matrixWorldInverse,C.matrixWorld),C.normalMatrix.getNormalMatrix(C.modelViewMatrix),X.onBeforeRender(y,V,Z,J,C,Pe),X.transparent===!0&&X.side===mt&&X.forceSinglePass===!1?(X.side=Zt,X.needsUpdate=!0,y.renderBufferDirect(Z,V,J,X,C,Pe),X.side=yi,X.needsUpdate=!0,y.renderBufferDirect(Z,V,J,X,C,Pe),X.side=mt):y.renderBufferDirect(Z,V,J,X,C,Pe),C.onAfterRender(y,V,Z,J,X,Pe)}function ra(C,V,Z){V.isScene!==!0&&(V=Le);let J=we.get(C),X=p.state.lights,Pe=p.state.shadowsArray,Oe=X.state.version,Ge=Ie.getParameters(C,X.state,Pe,V,Z),Ye=Ie.getProgramCacheKey(Ge),rt=J.programs;J.environment=C.isMeshStandardMaterial?V.environment:null,J.fog=V.fog,J.envMap=(C.isMeshStandardMaterial?G:S).get(C.envMap||J.environment),rt===void 0&&(C.addEventListener("dispose",ve),rt=new Map,J.programs=rt);let $e=rt.get(Ye);if($e!==void 0){if(J.currentProgram===$e&&J.lightsStateVersion===Oe)return Hu(C,Ge),$e}else Ge.uniforms=Ie.getUniforms(C),C.onBuild(Z,Ge,y),C.onBeforeCompile(Ge,y),$e=Ie.acquireProgram(Ge,Ye),rt.set(Ye,$e),J.uniforms=Ge.uniforms;let et=J.uniforms;return(!C.isShaderMaterial&&!C.isRawShaderMaterial||C.clipping===!0)&&(et.clippingPlanes=Je.uniform),Hu(C,Ge),J.needsLights=g0(C),J.lightsStateVersion=Oe,J.needsLights&&(et.ambientLightColor.value=X.state.ambient,et.lightProbe.value=X.state.probe,et.directionalLights.value=X.state.directional,et.directionalLightShadows.value=X.state.directionalShadow,et.spotLights.value=X.state.spot,et.spotLightShadows.value=X.state.spotShadow,et.rectAreaLights.value=X.state.rectArea,et.ltc_1.value=X.state.rectAreaLTC1,et.ltc_2.value=X.state.rectAreaLTC2,et.pointLights.value=X.state.point,et.pointLightShadows.value=X.state.pointShadow,et.hemisphereLights.value=X.state.hemi,et.directionalShadowMap.value=X.state.directionalShadowMap,et.directionalShadowMatrix.value=X.state.directionalShadowMatrix,et.spotShadowMap.value=X.state.spotShadowMap,et.spotLightMatrix.value=X.state.spotLightMatrix,et.spotLightMap.value=X.state.spotLightMap,et.pointShadowMap.value=X.state.pointShadowMap,et.pointShadowMatrix.value=X.state.pointShadowMatrix),J.currentProgram=$e,J.uniformsList=null,$e}function Bu(C){if(C.uniformsList===null){let V=C.currentProgram.getUniforms();C.uniformsList=yr.seqWithValue(V.seq,C.uniforms)}return C.uniformsList}function Hu(C,V){let Z=we.get(C);Z.outputColorSpace=V.outputColorSpace,Z.batching=V.batching,Z.instancing=V.instancing,Z.instancingColor=V.instancingColor,Z.skinning=V.skinning,Z.morphTargets=V.morphTargets,Z.morphNormals=V.morphNormals,Z.morphColors=V.morphColors,Z.morphTargetsCount=V.morphTargetsCount,Z.numClippingPlanes=V.numClippingPlanes,Z.numIntersection=V.numClipIntersection,Z.vertexAlphas=V.vertexAlphas,Z.vertexTangents=V.vertexTangents,Z.toneMapping=V.toneMapping}function p0(C,V,Z,J,X){V.isScene!==!0&&(V=Le),R.resetTextureUnits();let Pe=V.fog,Oe=J.isMeshStandardMaterial?V.environment:null,Ge=w===null?y.outputColorSpace:w.isXRRenderTarget===!0?w.texture.colorSpace:Ni,Ye=(J.isMeshStandardMaterial?G:S).get(J.envMap||Oe),rt=J.vertexColors===!0&&!!Z.attributes.color&&Z.attributes.color.itemSize===4,$e=!!Z.attributes.tangent&&(!!J.normalMap||J.anisotropy>0),et=!!Z.morphAttributes.position,Vt=!!Z.morphAttributes.normal,In=!!Z.morphAttributes.color,en=ts;J.toneMapped&&(w===null||w.isXRRenderTarget===!0)&&(en=y.toneMapping);let Ai=Z.morphAttributes.position||Z.morphAttributes.normal||Z.morphAttributes.color,Ot=Ai!==void 0?Ai.length:0,ct=we.get(J),sc=p.state.lights;if(ne===!0&&(Me===!0||C!==M)){let Bn=C===M&&J.id===D;Je.setState(J,C,Bn)}let Bt=!1;J.version===ct.__version?(ct.needsLights&&ct.lightsStateVersion!==sc.state.version||ct.outputColorSpace!==Ge||X.isBatchedMesh&&ct.batching===!1||!X.isBatchedMesh&&ct.batching===!0||X.isInstancedMesh&&ct.instancing===!1||!X.isInstancedMesh&&ct.instancing===!0||X.isSkinnedMesh&&ct.skinning===!1||!X.isSkinnedMesh&&ct.skinning===!0||X.isInstancedMesh&&ct.instancingColor===!0&&X.instanceColor===null||X.isInstancedMesh&&ct.instancingColor===!1&&X.instanceColor!==null||ct.envMap!==Ye||J.fog===!0&&ct.fog!==Pe||ct.numClippingPlanes!==void 0&&(ct.numClippingPlanes!==Je.numPlanes||ct.numIntersection!==Je.numIntersection)||ct.vertexAlphas!==rt||ct.vertexTangents!==$e||ct.morphTargets!==et||ct.morphNormals!==Vt||ct.morphColors!==In||ct.toneMapping!==en||de.isWebGL2===!0&&ct.morphTargetsCount!==Ot)&&(Bt=!0):(Bt=!0,ct.__version=J.version);let gs=ct.currentProgram;Bt===!0&&(gs=ra(J,V,X));let Vu=!1,to=!1,rc=!1,fn=gs.getUniforms(),ys=ct.uniforms;if(te.useProgram(gs.program)&&(Vu=!0,to=!0,rc=!0),J.id!==D&&(D=J.id,to=!0),Vu||M!==C){fn.setValue(O,"projectionMatrix",C.projectionMatrix),fn.setValue(O,"viewMatrix",C.matrixWorldInverse);let Bn=fn.map.cameraPosition;Bn!==void 0&&Bn.setValue(O,Xe.setFromMatrixPosition(C.matrixWorld)),de.logarithmicDepthBuffer&&fn.setValue(O,"logDepthBufFC",2/(Math.log(C.far+1)/Math.LN2)),(J.isMeshPhongMaterial||J.isMeshToonMaterial||J.isMeshLambertMaterial||J.isMeshBasicMaterial||J.isMeshStandardMaterial||J.isShaderMaterial)&&fn.setValue(O,"isOrthographic",C.isOrthographicCamera===!0),M!==C&&(M=C,to=!0,rc=!0)}if(X.isSkinnedMesh){fn.setOptional(O,X,"bindMatrix"),fn.setOptional(O,X,"bindMatrixInverse");let Bn=X.skeleton;Bn&&(de.floatVertexTextures?(Bn.boneTexture===null&&Bn.computeBoneTexture(),fn.setValue(O,"boneTexture",Bn.boneTexture,R)):console.warn("THREE.WebGLRenderer: SkinnedMesh can only be used with WebGL 2. With WebGL 1 OES_texture_float and vertex textures support is required."))}X.isBatchedMesh&&(fn.setOptional(O,X,"batchingTexture"),fn.setValue(O,"batchingTexture",X._matricesTexture,R));let oc=Z.morphAttributes;if((oc.position!==void 0||oc.normal!==void 0||oc.color!==void 0&&de.isWebGL2===!0)&&N.update(X,Z,gs),(to||ct.receiveShadow!==X.receiveShadow)&&(ct.receiveShadow=X.receiveShadow,fn.setValue(O,"receiveShadow",X.receiveShadow)),J.isMeshGouraudMaterial&&J.envMap!==null&&(ys.envMap.value=Ye,ys.flipEnvMap.value=Ye.isCubeTexture&&Ye.isRenderTargetTexture===!1?-1:1),to&&(fn.setValue(O,"toneMappingExposure",y.toneMappingExposure),ct.needsLights&&m0(ys,rc),Pe&&J.fog===!0&&Se.refreshFogUniforms(ys,Pe),Se.refreshMaterialUniforms(ys,J,Y,H,Re),yr.upload(O,Bu(ct),ys,R)),J.isShaderMaterial&&J.uniformsNeedUpdate===!0&&(yr.upload(O,Bu(ct),ys,R),J.uniformsNeedUpdate=!1),J.isSpriteMaterial&&fn.setValue(O,"center",X.center),fn.setValue(O,"modelViewMatrix",X.modelViewMatrix),fn.setValue(O,"normalMatrix",X.normalMatrix),fn.setValue(O,"modelMatrix",X.matrixWorld),J.isShaderMaterial||J.isRawShaderMaterial){let Bn=J.uniformsGroups;for(let ac=0,y0=Bn.length;ac<y0;ac++)if(de.isWebGL2){let Gu=Bn[ac];lt.update(Gu,gs),lt.bind(Gu,gs)}else console.warn("THREE.WebGLRenderer: Uniform Buffer Objects can only be used with WebGL 2.")}return gs}function m0(C,V){C.ambientLightColor.needsUpdate=V,C.lightProbe.needsUpdate=V,C.directionalLights.needsUpdate=V,C.directionalLightShadows.needsUpdate=V,C.pointLights.needsUpdate=V,C.pointLightShadows.needsUpdate=V,C.spotLights.needsUpdate=V,C.spotLightShadows.needsUpdate=V,C.rectAreaLights.needsUpdate=V,C.hemisphereLights.needsUpdate=V}function g0(C){return C.isMeshLambertMaterial||C.isMeshToonMaterial||C.isMeshPhongMaterial||C.isMeshStandardMaterial||C.isShadowMaterial||C.isShaderMaterial&&C.lights===!0}this.getActiveCubeFace=function(){return L},this.getActiveMipmapLevel=function(){return I},this.getRenderTarget=function(){return w},this.setRenderTargetTextures=function(C,V,Z){we.get(C.texture).__webglTexture=V,we.get(C.depthTexture).__webglTexture=Z;let J=we.get(C);J.__hasExternalTextures=!0,J.__hasExternalTextures&&(J.__autoAllocateDepthBuffer=Z===void 0,J.__autoAllocateDepthBuffer||ee.has("WEBGL_multisampled_render_to_texture")===!0&&(console.warn("THREE.WebGLRenderer: Render-to-texture extension was disabled because an external texture was provided"),J.__useRenderToTexture=!1))},this.setRenderTargetFramebuffer=function(C,V){let Z=we.get(C);Z.__webglFramebuffer=V,Z.__useDefaultFramebuffer=V===void 0},this.setRenderTarget=function(C,V=0,Z=0){w=C,L=V,I=Z;let J=!0,X=null,Pe=!1,Oe=!1;if(C){let Ye=we.get(C);Ye.__useDefaultFramebuffer!==void 0?(te.bindFramebuffer(O.FRAMEBUFFER,null),J=!1):Ye.__webglFramebuffer===void 0?R.setupRenderTarget(C):Ye.__hasExternalTextures&&R.rebindTextures(C,we.get(C.texture).__webglTexture,we.get(C.depthTexture).__webglTexture);let rt=C.texture;(rt.isData3DTexture||rt.isDataArrayTexture||rt.isCompressedArrayTexture)&&(Oe=!0);let $e=we.get(C).__webglFramebuffer;C.isWebGLCubeRenderTarget?(Array.isArray($e[V])?X=$e[V][Z]:X=$e[V],Pe=!0):de.isWebGL2&&C.samples>0&&R.useMultisampledRTT(C)===!1?X=we.get(C).__webglMultisampledFramebuffer:Array.isArray($e)?X=$e[Z]:X=$e,v.copy(C.viewport),P.copy(C.scissor),z=C.scissorTest}else v.copy(se).multiplyScalar(Y).floor(),P.copy(oe).multiplyScalar(Y).floor(),z=pe;if(te.bindFramebuffer(O.FRAMEBUFFER,X)&&de.drawBuffers&&J&&te.drawBuffers(C,X),te.viewport(v),te.scissor(P),te.setScissorTest(z),Pe){let Ye=we.get(C.texture);O.framebufferTexture2D(O.FRAMEBUFFER,O.COLOR_ATTACHMENT0,O.TEXTURE_CUBE_MAP_POSITIVE_X+V,Ye.__webglTexture,Z)}else if(Oe){let Ye=we.get(C.texture),rt=V||0;O.framebufferTextureLayer(O.FRAMEBUFFER,O.COLOR_ATTACHMENT0,Ye.__webglTexture,Z||0,rt)}D=-1},this.readRenderTargetPixels=function(C,V,Z,J,X,Pe,Oe){if(!(C&&C.isWebGLRenderTarget)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let Ge=we.get(C).__webglFramebuffer;if(C.isWebGLCubeRenderTarget&&Oe!==void 0&&(Ge=Ge[Oe]),Ge){te.bindFramebuffer(O.FRAMEBUFFER,Ge);try{let Ye=C.texture,rt=Ye.format,$e=Ye.type;if(rt!==ii&&me.convert(rt)!==O.getParameter(O.IMPLEMENTATION_COLOR_READ_FORMAT)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}let et=$e===Nn&&(ee.has("EXT_color_buffer_half_float")||de.isWebGL2&&ee.has("EXT_color_buffer_float"));if($e!==ns&&me.convert($e)!==O.getParameter(O.IMPLEMENTATION_COLOR_READ_TYPE)&&!($e===ji&&(de.isWebGL2||ee.has("OES_texture_float")||ee.has("WEBGL_color_buffer_float")))&&!et){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}V>=0&&V<=C.width-J&&Z>=0&&Z<=C.height-X&&O.readPixels(V,Z,J,X,me.convert(rt),me.convert($e),Pe)}finally{let Ye=w!==null?we.get(w).__webglFramebuffer:null;te.bindFramebuffer(O.FRAMEBUFFER,Ye)}}},this.copyFramebufferToTexture=function(C,V,Z=0){let J=Math.pow(2,-Z),X=Math.floor(V.image.width*J),Pe=Math.floor(V.image.height*J);R.setTexture2D(V,0),O.copyTexSubImage2D(O.TEXTURE_2D,Z,0,0,C.x,C.y,X,Pe),te.unbindTexture()},this.copyTextureToTexture=function(C,V,Z,J=0){let X=V.image.width,Pe=V.image.height,Oe=me.convert(Z.format),Ge=me.convert(Z.type);R.setTexture2D(Z,0),O.pixelStorei(O.UNPACK_FLIP_Y_WEBGL,Z.flipY),O.pixelStorei(O.UNPACK_PREMULTIPLY_ALPHA_WEBGL,Z.premultiplyAlpha),O.pixelStorei(O.UNPACK_ALIGNMENT,Z.unpackAlignment),V.isDataTexture?O.texSubImage2D(O.TEXTURE_2D,J,C.x,C.y,X,Pe,Oe,Ge,V.image.data):V.isCompressedTexture?O.compressedTexSubImage2D(O.TEXTURE_2D,J,C.x,C.y,V.mipmaps[0].width,V.mipmaps[0].height,Oe,V.mipmaps[0].data):O.texSubImage2D(O.TEXTURE_2D,J,C.x,C.y,Oe,Ge,V.image),J===0&&Z.generateMipmaps&&O.generateMipmap(O.TEXTURE_2D),te.unbindTexture()},this.copyTextureToTexture3D=function(C,V,Z,J,X=0){if(y.isWebGL1Renderer){console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: can only be used with WebGL2.");return}let Pe=C.max.x-C.min.x+1,Oe=C.max.y-C.min.y+1,Ge=C.max.z-C.min.z+1,Ye=me.convert(J.format),rt=me.convert(J.type),$e;if(J.isData3DTexture)R.setTexture3D(J,0),$e=O.TEXTURE_3D;else if(J.isDataArrayTexture||J.isCompressedArrayTexture)R.setTexture2DArray(J,0),$e=O.TEXTURE_2D_ARRAY;else{console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: only supports THREE.DataTexture3D and THREE.DataTexture2DArray.");return}O.pixelStorei(O.UNPACK_FLIP_Y_WEBGL,J.flipY),O.pixelStorei(O.UNPACK_PREMULTIPLY_ALPHA_WEBGL,J.premultiplyAlpha),O.pixelStorei(O.UNPACK_ALIGNMENT,J.unpackAlignment);let et=O.getParameter(O.UNPACK_ROW_LENGTH),Vt=O.getParameter(O.UNPACK_IMAGE_HEIGHT),In=O.getParameter(O.UNPACK_SKIP_PIXELS),en=O.getParameter(O.UNPACK_SKIP_ROWS),Ai=O.getParameter(O.UNPACK_SKIP_IMAGES),Ot=Z.isCompressedTexture?Z.mipmaps[X]:Z.image;O.pixelStorei(O.UNPACK_ROW_LENGTH,Ot.width),O.pixelStorei(O.UNPACK_IMAGE_HEIGHT,Ot.height),O.pixelStorei(O.UNPACK_SKIP_PIXELS,C.min.x),O.pixelStorei(O.UNPACK_SKIP_ROWS,C.min.y),O.pixelStorei(O.UNPACK_SKIP_IMAGES,C.min.z),Z.isDataTexture||Z.isData3DTexture?O.texSubImage3D($e,X,V.x,V.y,V.z,Pe,Oe,Ge,Ye,rt,Ot.data):Z.isCompressedArrayTexture?(console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: untested support for compressed srcTexture."),O.compressedTexSubImage3D($e,X,V.x,V.y,V.z,Pe,Oe,Ge,Ye,Ot.data)):O.texSubImage3D($e,X,V.x,V.y,V.z,Pe,Oe,Ge,Ye,rt,Ot),O.pixelStorei(O.UNPACK_ROW_LENGTH,et),O.pixelStorei(O.UNPACK_IMAGE_HEIGHT,Vt),O.pixelStorei(O.UNPACK_SKIP_PIXELS,In),O.pixelStorei(O.UNPACK_SKIP_ROWS,en),O.pixelStorei(O.UNPACK_SKIP_IMAGES,Ai),X===0&&J.generateMipmaps&&O.generateMipmap($e),te.unbindTexture()},this.initTexture=function(C){C.isCubeTexture?R.setTextureCube(C,0):C.isData3DTexture?R.setTexture3D(C,0):C.isDataArrayTexture||C.isCompressedArrayTexture?R.setTexture2DArray(C,0):R.setTexture2D(C,0),te.unbindTexture()},this.resetState=function(){L=0,I=0,w=null,te.reset(),Ne.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return Ui}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;let t=this.getContext();t.drawingBufferColorSpace=e===Hh?"display-p3":"srgb",t.unpackColorSpace=vt.workingColorSpace===gl?"display-p3":"srgb"}get outputEncoding(){return console.warn("THREE.WebGLRenderer: Property .outputEncoding has been removed. Use .outputColorSpace instead."),this.outputColorSpace===Ht?Rs:Nd}set outputEncoding(e){console.warn("THREE.WebGLRenderer: Property .outputEncoding has been removed. Use .outputColorSpace instead."),this.outputColorSpace=e===Rs?Ht:Ni}get useLegacyLights(){return console.warn("THREE.WebGLRenderer: The property .useLegacyLights has been deprecated. Migrate your lighting according to the following guide: https://discourse.threejs.org/t/updates-to-lighting-in-three-js-r155/53733."),this._useLegacyLights}set useLegacyLights(e){console.warn("THREE.WebGLRenderer: The property .useLegacyLights has been deprecated. Migrate your lighting according to the following guide: https://discourse.threejs.org/t/updates-to-lighting-in-three-js-r155/53733."),this._useLegacyLights=e}},fh=class extends Mo{};fh.prototype.isWebGL1Renderer=!0;var Tr=class extends cn{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(e,t){return super.copy(e,t),e.background!==null&&(this.background=e.background.clone()),e.environment!==null&&(this.environment=e.environment.clone()),e.fog!==null&&(this.fog=e.fog.clone()),this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,e.overrideMaterial!==null&&(this.overrideMaterial=e.overrideMaterial.clone()),this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){let t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),this.backgroundBlurriness>0&&(t.object.backgroundBlurriness=this.backgroundBlurriness),this.backgroundIntensity!==1&&(t.object.backgroundIntensity=this.backgroundIntensity),t}},dh=class{constructor(e,t){this.isInterleavedBuffer=!0,this.array=e,this.stride=t,this.count=e!==void 0?e.length/t:0,this.usage=Jc,this._updateRange={offset:0,count:-1},this.updateRanges=[],this.version=0,this.uuid=gi()}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}get updateRange(){return console.warn("THREE.InterleavedBuffer: updateRange() is deprecated and will be removed in r169. Use addUpdateRange() instead."),this._updateRange}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.array=new e.array.constructor(e.array),this.count=e.count,this.stride=e.stride,this.usage=e.usage,this}copyAt(e,t,i){e*=this.stride,i*=t.stride;for(let s=0,r=this.stride;s<r;s++)this.array[e+s]=t.array[i+s];return this}set(e,t=0){return this.array.set(e,t),this}clone(e){e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=gi()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=this.array.slice(0).buffer);let t=new this.array.constructor(e.arrayBuffers[this.array.buffer._uuid]),i=new this.constructor(t,this.stride);return i.setUsage(this.usage),i}onUpload(e){return this.onUploadCallback=e,this}toJSON(e){return e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=gi()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=Array.from(new Uint32Array(this.array.buffer))),{uuid:this.uuid,buffer:this.array.buffer._uuid,type:this.array.constructor.name,stride:this.stride}}},Mn=new x,el=class n{constructor(e,t,i,s=!1){this.isInterleavedBufferAttribute=!0,this.name="",this.data=e,this.itemSize=t,this.offset=i,this.normalized=s}get count(){return this.data.count}get array(){return this.data.array}set needsUpdate(e){this.data.needsUpdate=e}applyMatrix4(e){for(let t=0,i=this.data.count;t<i;t++)Mn.fromBufferAttribute(this,t),Mn.applyMatrix4(e),this.setXYZ(t,Mn.x,Mn.y,Mn.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)Mn.fromBufferAttribute(this,t),Mn.applyNormalMatrix(e),this.setXYZ(t,Mn.x,Mn.y,Mn.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)Mn.fromBufferAttribute(this,t),Mn.transformDirection(e),this.setXYZ(t,Mn.x,Mn.y,Mn.z);return this}setX(e,t){return this.normalized&&(t=St(t,this.array)),this.data.array[e*this.data.stride+this.offset]=t,this}setY(e,t){return this.normalized&&(t=St(t,this.array)),this.data.array[e*this.data.stride+this.offset+1]=t,this}setZ(e,t){return this.normalized&&(t=St(t,this.array)),this.data.array[e*this.data.stride+this.offset+2]=t,this}setW(e,t){return this.normalized&&(t=St(t,this.array)),this.data.array[e*this.data.stride+this.offset+3]=t,this}getX(e){let t=this.data.array[e*this.data.stride+this.offset];return this.normalized&&(t=pi(t,this.array)),t}getY(e){let t=this.data.array[e*this.data.stride+this.offset+1];return this.normalized&&(t=pi(t,this.array)),t}getZ(e){let t=this.data.array[e*this.data.stride+this.offset+2];return this.normalized&&(t=pi(t,this.array)),t}getW(e){let t=this.data.array[e*this.data.stride+this.offset+3];return this.normalized&&(t=pi(t,this.array)),t}setXY(e,t,i){return e=e*this.data.stride+this.offset,this.normalized&&(t=St(t,this.array),i=St(i,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this}setXYZ(e,t,i,s){return e=e*this.data.stride+this.offset,this.normalized&&(t=St(t,this.array),i=St(i,this.array),s=St(s,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this.data.array[e+2]=s,this}setXYZW(e,t,i,s,r){return e=e*this.data.stride+this.offset,this.normalized&&(t=St(t,this.array),i=St(i,this.array),s=St(s,this.array),r=St(r,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this.data.array[e+2]=s,this.data.array[e+3]=r,this}clone(e){if(e===void 0){console.log("THREE.InterleavedBufferAttribute.clone(): Cloning an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let i=0;i<this.count;i++){let s=i*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)t.push(this.data.array[s+r])}return new gn(new this.array.constructor(t),this.itemSize,this.normalized)}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.clone(e)),new n(e.interleavedBuffers[this.data.uuid],this.itemSize,this.offset,this.normalized)}toJSON(e){if(e===void 0){console.log("THREE.InterleavedBufferAttribute.toJSON(): Serializing an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let i=0;i<this.count;i++){let s=i*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)t.push(this.data.array[s+r])}return{itemSize:this.itemSize,type:this.array.constructor.name,array:t,normalized:this.normalized}}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.toJSON(e)),{isInterleavedBufferAttribute:!0,itemSize:this.itemSize,data:this.data.uuid,offset:this.offset,normalized:this.normalized}}},Ps=class extends xi{constructor(e){super(),this.isSpriteMaterial=!0,this.type="SpriteMaterial",this.color=new ge(16777215),this.map=null,this.alphaMap=null,this.rotation=0,this.sizeAttenuation=!0,this.transparent=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.alphaMap=e.alphaMap,this.rotation=e.rotation,this.sizeAttenuation=e.sizeAttenuation,this.fog=e.fog,this}},cr,oo=new x,hr=new x,ur=new x,fr=new j,ao=new j,Yd=new Tt,Ra=new x,lo=new x,Ca=new x,ud=new j,Oc=new j,fd=new j,Is=class extends cn{constructor(e=new Ps){if(super(),this.isSprite=!0,this.type="Sprite",cr===void 0){cr=new Lt;let t=new Float32Array([-.5,-.5,0,0,0,.5,-.5,0,1,0,.5,.5,0,1,1,-.5,.5,0,0,1]),i=new dh(t,5);cr.setIndex([0,1,2,0,2,3]),cr.setAttribute("position",new el(i,3,0,!1)),cr.setAttribute("uv",new el(i,2,3,!1))}this.geometry=cr,this.material=e,this.center=new j(.5,.5)}raycast(e,t){e.camera===null&&console.error('THREE.Sprite: "Raycaster.camera" needs to be set in order to raycast against sprites.'),hr.setFromMatrixScale(this.matrixWorld),Yd.copy(e.camera.matrixWorld),this.modelViewMatrix.multiplyMatrices(e.camera.matrixWorldInverse,this.matrixWorld),ur.setFromMatrixPosition(this.modelViewMatrix),e.camera.isPerspectiveCamera&&this.material.sizeAttenuation===!1&&hr.multiplyScalar(-ur.z);let i=this.material.rotation,s,r;i!==0&&(r=Math.cos(i),s=Math.sin(i));let o=this.center;Pa(Ra.set(-.5,-.5,0),ur,o,hr,s,r),Pa(lo.set(.5,-.5,0),ur,o,hr,s,r),Pa(Ca.set(.5,.5,0),ur,o,hr,s,r),ud.set(0,0),Oc.set(1,0),fd.set(1,1);let a=e.ray.intersectTriangle(Ra,lo,Ca,!1,oo);if(a===null&&(Pa(lo.set(-.5,.5,0),ur,o,hr,s,r),Oc.set(0,1),a=e.ray.intersectTriangle(Ra,Ca,lo,!1,oo),a===null))return;let l=e.ray.origin.distanceTo(oo);l<e.near||l>e.far||t.push({distance:l,point:oo.clone(),uv:Ts.getInterpolation(oo,Ra,lo,Ca,ud,Oc,fd,new j),face:null,object:this})}copy(e,t){return super.copy(e,t),e.center!==void 0&&this.center.copy(e.center),this.material=e.material,this}};function Pa(n,e,t,i,s,r){fr.subVectors(n,t).addScalar(.5).multiply(i),s!==void 0?(ao.x=r*fr.x-s*fr.y,ao.y=s*fr.x+r*fr.y):ao.copy(fr),n.copy(e),n.x+=ao.x,n.y+=ao.y,n.applyMatrix4(Yd)}var wr=class extends xi{constructor(e){super(),this.isLineBasicMaterial=!0,this.type="LineBasicMaterial",this.color=new ge(16777215),this.map=null,this.linewidth=1,this.linecap="round",this.linejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.linewidth=e.linewidth,this.linecap=e.linecap,this.linejoin=e.linejoin,this.fog=e.fog,this}},dd=new x,pd=new x,md=new Tt,Fc=new Cs,Ia=new br,tl=class extends cn{constructor(e=new Lt,t=new wr){super(),this.isLine=!0,this.type="Line",this.geometry=e,this.material=t,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,i=[0];for(let s=1,r=t.count;s<r;s++)dd.fromBufferAttribute(t,s-1),pd.fromBufferAttribute(t,s),i[s]=i[s-1],i[s]+=dd.distanceTo(pd);e.setAttribute("lineDistance",new je(i,1))}else console.warn("THREE.Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}raycast(e,t){let i=this.geometry,s=this.matrixWorld,r=e.params.Line.threshold,o=i.drawRange;if(i.boundingSphere===null&&i.computeBoundingSphere(),Ia.copy(i.boundingSphere),Ia.applyMatrix4(s),Ia.radius+=r,e.ray.intersectsSphere(Ia)===!1)return;md.copy(s).invert(),Fc.copy(e.ray).applyMatrix4(md);let a=r/((this.scale.x+this.scale.y+this.scale.z)/3),l=a*a,c=new x,h=new x,f=new x,u=new x,d=this.isLineSegments?2:1,g=i.index,p=i.attributes.position;if(g!==null){let m=Math.max(0,o.start),b=Math.min(g.count,o.start+o.count);for(let y=m,E=b-1;y<E;y+=d){let L=g.getX(y),I=g.getX(y+1);if(c.fromBufferAttribute(p,L),h.fromBufferAttribute(p,I),Fc.distanceSqToSegment(c,h,u,f)>l)continue;u.applyMatrix4(this.matrixWorld);let D=e.ray.origin.distanceTo(u);D<e.near||D>e.far||t.push({distance:D,point:f.clone().applyMatrix4(this.matrixWorld),index:y,face:null,faceIndex:null,object:this})}}else{let m=Math.max(0,o.start),b=Math.min(p.count,o.start+o.count);for(let y=m,E=b-1;y<E;y+=d){if(c.fromBufferAttribute(p,y),h.fromBufferAttribute(p,y+1),Fc.distanceSqToSegment(c,h,u,f)>l)continue;u.applyMatrix4(this.matrixWorld);let I=e.ray.origin.distanceTo(u);I<e.near||I>e.far||t.push({distance:I,point:f.clone().applyMatrix4(this.matrixWorld),index:y,face:null,faceIndex:null,object:this})}}}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}};var Ls=class extends Gn{constructor(e,t,i,s,r,o,a,l,c){super(e,t,i,s,r,o,a,l,c),this.isCanvasTexture=!0,this.needsUpdate=!0}},Xn=class{constructor(){this.type="Curve",this.arcLengthDivisions=200}getPoint(){return console.warn("THREE.Curve: .getPoint() not implemented."),null}getPointAt(e,t){let i=this.getUtoTmapping(e);return this.getPoint(i,t)}getPoints(e=5){let t=[];for(let i=0;i<=e;i++)t.push(this.getPoint(i/e));return t}getSpacedPoints(e=5){let t=[];for(let i=0;i<=e;i++)t.push(this.getPointAt(i/e));return t}getLength(){let e=this.getLengths();return e[e.length-1]}getLengths(e=this.arcLengthDivisions){if(this.cacheArcLengths&&this.cacheArcLengths.length===e+1&&!this.needsUpdate)return this.cacheArcLengths;this.needsUpdate=!1;let t=[],i,s=this.getPoint(0),r=0;t.push(0);for(let o=1;o<=e;o++)i=this.getPoint(o/e),r+=i.distanceTo(s),t.push(r),s=i;return this.cacheArcLengths=t,t}updateArcLengths(){this.needsUpdate=!0,this.getLengths()}getUtoTmapping(e,t){let i=this.getLengths(),s=0,r=i.length,o;t?o=t:o=e*i[r-1];let a=0,l=r-1,c;for(;a<=l;)if(s=Math.floor(a+(l-a)/2),c=i[s]-o,c<0)a=s+1;else if(c>0)l=s-1;else{l=s;break}if(s=l,i[s]===o)return s/(r-1);let h=i[s],u=i[s+1]-h,d=(o-h)/u;return(s+d)/(r-1)}getTangent(e,t){let s=e-1e-4,r=e+1e-4;s<0&&(s=0),r>1&&(r=1);let o=this.getPoint(s),a=this.getPoint(r),l=t||(o.isVector2?new j:new x);return l.copy(a).sub(o).normalize(),l}getTangentAt(e,t){let i=this.getUtoTmapping(e);return this.getTangent(i,t)}computeFrenetFrames(e,t){let i=new x,s=[],r=[],o=[],a=new x,l=new Tt;for(let d=0;d<=e;d++){let g=d/e;s[d]=this.getTangentAt(g,new x)}r[0]=new x,o[0]=new x;let c=Number.MAX_VALUE,h=Math.abs(s[0].x),f=Math.abs(s[0].y),u=Math.abs(s[0].z);h<=c&&(c=h,i.set(1,0,0)),f<=c&&(c=f,i.set(0,1,0)),u<=c&&i.set(0,0,1),a.crossVectors(s[0],i).normalize(),r[0].crossVectors(s[0],a),o[0].crossVectors(s[0],r[0]);for(let d=1;d<=e;d++){if(r[d]=r[d-1].clone(),o[d]=o[d-1].clone(),a.crossVectors(s[d-1],s[d]),a.length()>Number.EPSILON){a.normalize();let g=Math.acos(Xt(s[d-1].dot(s[d]),-1,1));r[d].applyMatrix4(l.makeRotationAxis(a,g))}o[d].crossVectors(s[d],r[d])}if(t===!0){let d=Math.acos(Xt(r[0].dot(r[e]),-1,1));d/=e,s[0].dot(a.crossVectors(r[0],r[e]))>0&&(d=-d);for(let g=1;g<=e;g++)r[g].applyMatrix4(l.makeRotationAxis(s[g],d*g)),o[g].crossVectors(s[g],r[g])}return{tangents:s,normals:r,binormals:o}}clone(){return new this.constructor().copy(this)}copy(e){return this.arcLengthDivisions=e.arcLengthDivisions,this}toJSON(){let e={metadata:{version:4.6,type:"Curve",generator:"Curve.toJSON"}};return e.arcLengthDivisions=this.arcLengthDivisions,e.type=this.type,e}fromJSON(e){return this.arcLengthDivisions=e.arcLengthDivisions,this}},Eo=class extends Xn{constructor(e=0,t=0,i=1,s=1,r=0,o=Math.PI*2,a=!1,l=0){super(),this.isEllipseCurve=!0,this.type="EllipseCurve",this.aX=e,this.aY=t,this.xRadius=i,this.yRadius=s,this.aStartAngle=r,this.aEndAngle=o,this.aClockwise=a,this.aRotation=l}getPoint(e,t){let i=t||new j,s=Math.PI*2,r=this.aEndAngle-this.aStartAngle,o=Math.abs(r)<Number.EPSILON;for(;r<0;)r+=s;for(;r>s;)r-=s;r<Number.EPSILON&&(o?r=0:r=s),this.aClockwise===!0&&!o&&(r===s?r=-s:r=r-s);let a=this.aStartAngle+e*r,l=this.aX+this.xRadius*Math.cos(a),c=this.aY+this.yRadius*Math.sin(a);if(this.aRotation!==0){let h=Math.cos(this.aRotation),f=Math.sin(this.aRotation),u=l-this.aX,d=c-this.aY;l=u*h-d*f+this.aX,c=u*f+d*h+this.aY}return i.set(l,c)}copy(e){return super.copy(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}toJSON(){let e=super.toJSON();return e.aX=this.aX,e.aY=this.aY,e.xRadius=this.xRadius,e.yRadius=this.yRadius,e.aStartAngle=this.aStartAngle,e.aEndAngle=this.aEndAngle,e.aClockwise=this.aClockwise,e.aRotation=this.aRotation,e}fromJSON(e){return super.fromJSON(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}},ph=class extends Eo{constructor(e,t,i,s,r,o){super(e,t,i,i,s,r,o),this.isArcCurve=!0,this.type="ArcCurve"}};function Wh(){let n=0,e=0,t=0,i=0;function s(r,o,a,l){n=r,e=a,t=-3*r+3*o-2*a-l,i=2*r-2*o+a+l}return{initCatmullRom:function(r,o,a,l,c){s(o,a,c*(a-r),c*(l-o))},initNonuniformCatmullRom:function(r,o,a,l,c,h,f){let u=(o-r)/c-(a-r)/(c+h)+(a-o)/h,d=(a-o)/h-(l-o)/(h+f)+(l-a)/f;u*=h,d*=h,s(o,a,u,d)},calc:function(r){let o=r*r,a=o*r;return n+e*r+t*o+i*a}}}var La=new x,kc=new Wh,Bc=new Wh,Hc=new Wh,ss=class extends Xn{constructor(e=[],t=!1,i="centripetal",s=.5){super(),this.isCatmullRomCurve3=!0,this.type="CatmullRomCurve3",this.points=e,this.closed=t,this.curveType=i,this.tension=s}getPoint(e,t=new x){let i=t,s=this.points,r=s.length,o=(r-(this.closed?0:1))*e,a=Math.floor(o),l=o-a;this.closed?a+=a>0?0:(Math.floor(Math.abs(a)/r)+1)*r:l===0&&a===r-1&&(a=r-2,l=1);let c,h;this.closed||a>0?c=s[(a-1)%r]:(La.subVectors(s[0],s[1]).add(s[0]),c=La);let f=s[a%r],u=s[(a+1)%r];if(this.closed||a+2<r?h=s[(a+2)%r]:(La.subVectors(s[r-1],s[r-2]).add(s[r-1]),h=La),this.curveType==="centripetal"||this.curveType==="chordal"){let d=this.curveType==="chordal"?.5:.25,g=Math.pow(c.distanceToSquared(f),d),_=Math.pow(f.distanceToSquared(u),d),p=Math.pow(u.distanceToSquared(h),d);_<1e-4&&(_=1),g<1e-4&&(g=_),p<1e-4&&(p=_),kc.initNonuniformCatmullRom(c.x,f.x,u.x,h.x,g,_,p),Bc.initNonuniformCatmullRom(c.y,f.y,u.y,h.y,g,_,p),Hc.initNonuniformCatmullRom(c.z,f.z,u.z,h.z,g,_,p)}else this.curveType==="catmullrom"&&(kc.initCatmullRom(c.x,f.x,u.x,h.x,this.tension),Bc.initCatmullRom(c.y,f.y,u.y,h.y,this.tension),Hc.initCatmullRom(c.z,f.z,u.z,h.z,this.tension));return i.set(kc.calc(l),Bc.calc(l),Hc.calc(l)),i}copy(e){super.copy(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(s.clone())}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,i=this.points.length;t<i;t++){let s=this.points[t];e.points.push(s.toArray())}return e.closed=this.closed,e.curveType=this.curveType,e.tension=this.tension,e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(new x().fromArray(s))}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}};function gd(n,e,t,i,s){let r=(i-e)*.5,o=(s-t)*.5,a=n*n,l=n*a;return(2*t-2*i+r+o)*l+(-3*t+3*i-2*r-o)*a+r*n+t}function gv(n,e){let t=1-n;return t*t*e}function yv(n,e){return 2*(1-n)*n*e}function _v(n,e){return n*n*e}function mo(n,e,t,i){return gv(n,e)+yv(n,t)+_v(n,i)}function vv(n,e){let t=1-n;return t*t*t*e}function xv(n,e){let t=1-n;return 3*t*t*n*e}function bv(n,e){return 3*(1-n)*n*n*e}function Mv(n,e){return n*n*n*e}function go(n,e,t,i,s){return vv(n,e)+xv(n,t)+bv(n,i)+Mv(n,s)}var nl=class extends Xn{constructor(e=new j,t=new j,i=new j,s=new j){super(),this.isCubicBezierCurve=!0,this.type="CubicBezierCurve",this.v0=e,this.v1=t,this.v2=i,this.v3=s}getPoint(e,t=new j){let i=t,s=this.v0,r=this.v1,o=this.v2,a=this.v3;return i.set(go(e,s.x,r.x,o.x,a.x),go(e,s.y,r.y,o.y,a.y)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},mh=class extends Xn{constructor(e=new x,t=new x,i=new x,s=new x){super(),this.isCubicBezierCurve3=!0,this.type="CubicBezierCurve3",this.v0=e,this.v1=t,this.v2=i,this.v3=s}getPoint(e,t=new x){let i=t,s=this.v0,r=this.v1,o=this.v2,a=this.v3;return i.set(go(e,s.x,r.x,o.x,a.x),go(e,s.y,r.y,o.y,a.y),go(e,s.z,r.z,o.z,a.z)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},il=class extends Xn{constructor(e=new j,t=new j){super(),this.isLineCurve=!0,this.type="LineCurve",this.v1=e,this.v2=t}getPoint(e,t=new j){let i=t;return e===1?i.copy(this.v2):(i.copy(this.v2).sub(this.v1),i.multiplyScalar(e).add(this.v1)),i}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new j){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},gh=class extends Xn{constructor(e=new x,t=new x){super(),this.isLineCurve3=!0,this.type="LineCurve3",this.v1=e,this.v2=t}getPoint(e,t=new x){let i=t;return e===1?i.copy(this.v2):(i.copy(this.v2).sub(this.v1),i.multiplyScalar(e).add(this.v1)),i}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new x){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},sl=class extends Xn{constructor(e=new j,t=new j,i=new j){super(),this.isQuadraticBezierCurve=!0,this.type="QuadraticBezierCurve",this.v0=e,this.v1=t,this.v2=i}getPoint(e,t=new j){let i=t,s=this.v0,r=this.v1,o=this.v2;return i.set(mo(e,s.x,r.x,o.x),mo(e,s.y,r.y,o.y)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},rl=class extends Xn{constructor(e=new x,t=new x,i=new x){super(),this.isQuadraticBezierCurve3=!0,this.type="QuadraticBezierCurve3",this.v0=e,this.v1=t,this.v2=i}getPoint(e,t=new x){let i=t,s=this.v0,r=this.v1,o=this.v2;return i.set(mo(e,s.x,r.x,o.x),mo(e,s.y,r.y,o.y),mo(e,s.z,r.z,o.z)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},ol=class extends Xn{constructor(e=[]){super(),this.isSplineCurve=!0,this.type="SplineCurve",this.points=e}getPoint(e,t=new j){let i=t,s=this.points,r=(s.length-1)*e,o=Math.floor(r),a=r-o,l=s[o===0?o:o-1],c=s[o],h=s[o>s.length-2?s.length-1:o+1],f=s[o>s.length-3?s.length-1:o+2];return i.set(gd(a,l.x,c.x,h.x,f.x),gd(a,l.y,c.y,h.y,f.y)),i}copy(e){super.copy(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(s.clone())}return this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,i=this.points.length;t<i;t++){let s=this.points[t];e.points.push(s.toArray())}return e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(new j().fromArray(s))}return this}},al=Object.freeze({__proto__:null,ArcCurve:ph,CatmullRomCurve3:ss,CubicBezierCurve:nl,CubicBezierCurve3:mh,EllipseCurve:Eo,LineCurve:il,LineCurve3:gh,QuadraticBezierCurve:sl,QuadraticBezierCurve3:rl,SplineCurve:ol}),yh=class extends Xn{constructor(){super(),this.type="CurvePath",this.curves=[],this.autoClose=!1}add(e){this.curves.push(e)}closePath(){let e=this.curves[0].getPoint(0),t=this.curves[this.curves.length-1].getPoint(1);if(!e.equals(t)){let i=e.isVector2===!0?"LineCurve":"LineCurve3";this.curves.push(new al[i](t,e))}return this}getPoint(e,t){let i=e*this.getLength(),s=this.getCurveLengths(),r=0;for(;r<s.length;){if(s[r]>=i){let o=s[r]-i,a=this.curves[r],l=a.getLength(),c=l===0?0:1-o/l;return a.getPointAt(c,t)}r++}return null}getLength(){let e=this.getCurveLengths();return e[e.length-1]}updateArcLengths(){this.needsUpdate=!0,this.cacheLengths=null,this.getCurveLengths()}getCurveLengths(){if(this.cacheLengths&&this.cacheLengths.length===this.curves.length)return this.cacheLengths;let e=[],t=0;for(let i=0,s=this.curves.length;i<s;i++)t+=this.curves[i].getLength(),e.push(t);return this.cacheLengths=e,e}getSpacedPoints(e=40){let t=[];for(let i=0;i<=e;i++)t.push(this.getPoint(i/e));return this.autoClose&&t.push(t[0]),t}getPoints(e=12){let t=[],i;for(let s=0,r=this.curves;s<r.length;s++){let o=r[s],a=o.isEllipseCurve?e*2:o.isLineCurve||o.isLineCurve3?1:o.isSplineCurve?e*o.points.length:e,l=o.getPoints(a);for(let c=0;c<l.length;c++){let h=l[c];i&&i.equals(h)||(t.push(h),i=h)}}return this.autoClose&&t.length>1&&!t[t.length-1].equals(t[0])&&t.push(t[0]),t}copy(e){super.copy(e),this.curves=[];for(let t=0,i=e.curves.length;t<i;t++){let s=e.curves[t];this.curves.push(s.clone())}return this.autoClose=e.autoClose,this}toJSON(){let e=super.toJSON();e.autoClose=this.autoClose,e.curves=[];for(let t=0,i=this.curves.length;t<i;t++){let s=this.curves[t];e.curves.push(s.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.autoClose=e.autoClose,this.curves=[];for(let t=0,i=e.curves.length;t<i;t++){let s=e.curves[t];this.curves.push(new al[s.type]().fromJSON(s))}return this}},rs=class extends yh{constructor(e){super(),this.type="Path",this.currentPoint=new j,e&&this.setFromPoints(e)}setFromPoints(e){this.moveTo(e[0].x,e[0].y);for(let t=1,i=e.length;t<i;t++)this.lineTo(e[t].x,e[t].y);return this}moveTo(e,t){return this.currentPoint.set(e,t),this}lineTo(e,t){let i=new il(this.currentPoint.clone(),new j(e,t));return this.curves.push(i),this.currentPoint.set(e,t),this}quadraticCurveTo(e,t,i,s){let r=new sl(this.currentPoint.clone(),new j(e,t),new j(i,s));return this.curves.push(r),this.currentPoint.set(i,s),this}bezierCurveTo(e,t,i,s,r,o){let a=new nl(this.currentPoint.clone(),new j(e,t),new j(i,s),new j(r,o));return this.curves.push(a),this.currentPoint.set(r,o),this}splineThru(e){let t=[this.currentPoint.clone()].concat(e),i=new ol(t);return this.curves.push(i),this.currentPoint.copy(e[e.length-1]),this}arc(e,t,i,s,r,o){let a=this.currentPoint.x,l=this.currentPoint.y;return this.absarc(e+a,t+l,i,s,r,o),this}absarc(e,t,i,s,r,o){return this.absellipse(e,t,i,i,s,r,o),this}ellipse(e,t,i,s,r,o,a,l){let c=this.currentPoint.x,h=this.currentPoint.y;return this.absellipse(e+c,t+h,i,s,r,o,a,l),this}absellipse(e,t,i,s,r,o,a,l){let c=new Eo(e,t,i,s,r,o,a,l);if(this.curves.length>0){let f=c.getPoint(0);f.equals(this.currentPoint)||this.lineTo(f.x,f.y)}this.curves.push(c);let h=c.getPoint(1);return this.currentPoint.copy(h),this}copy(e){return super.copy(e),this.currentPoint.copy(e.currentPoint),this}toJSON(){let e=super.toJSON();return e.currentPoint=this.currentPoint.toArray(),e}fromJSON(e){return super.fromJSON(e),this.currentPoint.fromArray(e.currentPoint),this}},So=class n extends Lt{constructor(e=[new j(0,-.5),new j(.5,0),new j(0,.5)],t=12,i=0,s=Math.PI*2){super(),this.type="LatheGeometry",this.parameters={points:e,segments:t,phiStart:i,phiLength:s},t=Math.floor(t),s=Xt(s,0,Math.PI*2);let r=[],o=[],a=[],l=[],c=[],h=1/t,f=new x,u=new j,d=new x,g=new x,_=new x,p=0,m=0;for(let b=0;b<=e.length-1;b++)switch(b){case 0:p=e[b+1].x-e[b].x,m=e[b+1].y-e[b].y,d.x=m*1,d.y=-p,d.z=m*0,_.copy(d),d.normalize(),l.push(d.x,d.y,d.z);break;case e.length-1:l.push(_.x,_.y,_.z);break;default:p=e[b+1].x-e[b].x,m=e[b+1].y-e[b].y,d.x=m*1,d.y=-p,d.z=m*0,g.copy(d),d.x+=_.x,d.y+=_.y,d.z+=_.z,d.normalize(),l.push(d.x,d.y,d.z),_.copy(g)}for(let b=0;b<=t;b++){let y=i+b*h*s,E=Math.sin(y),L=Math.cos(y);for(let I=0;I<=e.length-1;I++){f.x=e[I].x*E,f.y=e[I].y,f.z=e[I].x*L,o.push(f.x,f.y,f.z),u.x=b/t,u.y=I/(e.length-1),a.push(u.x,u.y);let w=l[3*I+0]*E,D=l[3*I+1],M=l[3*I+0]*L;c.push(w,D,M)}}for(let b=0;b<t;b++)for(let y=0;y<e.length-1;y++){let E=y+b*e.length,L=E,I=E+e.length,w=E+e.length+1,D=E+1;r.push(L,I,D),r.push(w,D,I)}this.setIndex(r),this.setAttribute("position",new je(o,3)),this.setAttribute("uv",new je(a,2)),this.setAttribute("normal",new je(c,3))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.points,e.segments,e.phiStart,e.phiLength)}},Oi=class n extends So{constructor(e=1,t=1,i=4,s=8){let r=new rs;r.absarc(0,-t/2,e,Math.PI*1.5,0),r.absarc(0,t/2,e,0,Math.PI*.5),super(r.getPoints(i),s),this.type="CapsuleGeometry",this.parameters={radius:e,length:t,capSegments:i,radialSegments:s}}static fromJSON(e){return new n(e.radius,e.length,e.capSegments,e.radialSegments)}},bi=class n extends Lt{constructor(e=1,t=32,i=0,s=Math.PI*2){super(),this.type="CircleGeometry",this.parameters={radius:e,segments:t,thetaStart:i,thetaLength:s},t=Math.max(3,t);let r=[],o=[],a=[],l=[],c=new x,h=new j;o.push(0,0,0),a.push(0,0,1),l.push(.5,.5);for(let f=0,u=3;f<=t;f++,u+=3){let d=i+f/t*s;c.x=e*Math.cos(d),c.y=e*Math.sin(d),o.push(c.x,c.y,c.z),a.push(0,0,1),h.x=(o[u]/e+1)/2,h.y=(o[u+1]/e+1)/2,l.push(h.x,h.y)}for(let f=1;f<=t;f++)r.push(f,f+1,0);this.setIndex(r),this.setAttribute("position",new je(o,3)),this.setAttribute("normal",new je(a,3)),this.setAttribute("uv",new je(l,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.segments,e.thetaStart,e.thetaLength)}},He=class n extends Lt{constructor(e=1,t=1,i=1,s=32,r=1,o=!1,a=0,l=Math.PI*2){super(),this.type="CylinderGeometry",this.parameters={radiusTop:e,radiusBottom:t,height:i,radialSegments:s,heightSegments:r,openEnded:o,thetaStart:a,thetaLength:l};let c=this;s=Math.floor(s),r=Math.floor(r);let h=[],f=[],u=[],d=[],g=0,_=[],p=i/2,m=0;b(),o===!1&&(e>0&&y(!0),t>0&&y(!1)),this.setIndex(h),this.setAttribute("position",new je(f,3)),this.setAttribute("normal",new je(u,3)),this.setAttribute("uv",new je(d,2));function b(){let E=new x,L=new x,I=0,w=(t-e)/i;for(let D=0;D<=r;D++){let M=[],v=D/r,P=v*(t-e)+e;for(let z=0;z<=s;z++){let W=z/s,A=W*l+a,B=Math.sin(A),H=Math.cos(A);L.x=P*B,L.y=-v*i+p,L.z=P*H,f.push(L.x,L.y,L.z),E.set(B,w,H).normalize(),u.push(E.x,E.y,E.z),d.push(W,1-v),M.push(g++)}_.push(M)}for(let D=0;D<s;D++)for(let M=0;M<r;M++){let v=_[M][D],P=_[M+1][D],z=_[M+1][D+1],W=_[M][D+1];h.push(v,P,W),h.push(P,z,W),I+=6}c.addGroup(m,I,0),m+=I}function y(E){let L=g,I=new j,w=new x,D=0,M=E===!0?e:t,v=E===!0?1:-1;for(let z=1;z<=s;z++)f.push(0,p*v,0),u.push(0,v,0),d.push(.5,.5),g++;let P=g;for(let z=0;z<=s;z++){let A=z/s*l+a,B=Math.cos(A),H=Math.sin(A);w.x=M*H,w.y=p*v,w.z=M*B,f.push(w.x,w.y,w.z),u.push(0,v,0),I.x=B*.5+.5,I.y=H*.5*v+.5,d.push(I.x,I.y),g++}for(let z=0;z<s;z++){let W=L+z,A=P+z;E===!0?h.push(A,A+1,W):h.push(A+1,A,W),D+=3}c.addGroup(m,D,E===!0?1:2),m+=D}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radiusTop,e.radiusBottom,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}},Fi=class n extends He{constructor(e=1,t=1,i=32,s=1,r=!1,o=0,a=Math.PI*2){super(0,e,t,i,s,r,o,a),this.type="ConeGeometry",this.parameters={radius:e,height:t,radialSegments:i,heightSegments:s,openEnded:r,thetaStart:o,thetaLength:a}}static fromJSON(e){return new n(e.radius,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}},_h=class n extends Lt{constructor(e=[],t=[],i=1,s=0){super(),this.type="PolyhedronGeometry",this.parameters={vertices:e,indices:t,radius:i,detail:s};let r=[],o=[];a(s),c(i),h(),this.setAttribute("position",new je(r,3)),this.setAttribute("normal",new je(r.slice(),3)),this.setAttribute("uv",new je(o,2)),s===0?this.computeVertexNormals():this.normalizeNormals();function a(b){let y=new x,E=new x,L=new x;for(let I=0;I<t.length;I+=3)d(t[I+0],y),d(t[I+1],E),d(t[I+2],L),l(y,E,L,b)}function l(b,y,E,L){let I=L+1,w=[];for(let D=0;D<=I;D++){w[D]=[];let M=b.clone().lerp(E,D/I),v=y.clone().lerp(E,D/I),P=I-D;for(let z=0;z<=P;z++)z===0&&D===I?w[D][z]=M:w[D][z]=M.clone().lerp(v,z/P)}for(let D=0;D<I;D++)for(let M=0;M<2*(I-D)-1;M++){let v=Math.floor(M/2);M%2===0?(u(w[D][v+1]),u(w[D+1][v]),u(w[D][v])):(u(w[D][v+1]),u(w[D+1][v+1]),u(w[D+1][v]))}}function c(b){let y=new x;for(let E=0;E<r.length;E+=3)y.x=r[E+0],y.y=r[E+1],y.z=r[E+2],y.normalize().multiplyScalar(b),r[E+0]=y.x,r[E+1]=y.y,r[E+2]=y.z}function h(){let b=new x;for(let y=0;y<r.length;y+=3){b.x=r[y+0],b.y=r[y+1],b.z=r[y+2];let E=p(b)/2/Math.PI+.5,L=m(b)/Math.PI+.5;o.push(E,1-L)}g(),f()}function f(){for(let b=0;b<o.length;b+=6){let y=o[b+0],E=o[b+2],L=o[b+4],I=Math.max(y,E,L),w=Math.min(y,E,L);I>.9&&w<.1&&(y<.2&&(o[b+0]+=1),E<.2&&(o[b+2]+=1),L<.2&&(o[b+4]+=1))}}function u(b){r.push(b.x,b.y,b.z)}function d(b,y){let E=b*3;y.x=e[E+0],y.y=e[E+1],y.z=e[E+2]}function g(){let b=new x,y=new x,E=new x,L=new x,I=new j,w=new j,D=new j;for(let M=0,v=0;M<r.length;M+=9,v+=6){b.set(r[M+0],r[M+1],r[M+2]),y.set(r[M+3],r[M+4],r[M+5]),E.set(r[M+6],r[M+7],r[M+8]),I.set(o[v+0],o[v+1]),w.set(o[v+2],o[v+3]),D.set(o[v+4],o[v+5]),L.copy(b).add(y).add(E).divideScalar(3);let P=p(L);_(I,v+0,b,P),_(w,v+2,y,P),_(D,v+4,E,P)}}function _(b,y,E,L){L<0&&b.x===1&&(o[y]=b.x-1),E.x===0&&E.z===0&&(o[y]=L/2/Math.PI+.5)}function p(b){return Math.atan2(b.z,-b.x)}function m(b){return Math.atan2(-b.y,Math.sqrt(b.x*b.x+b.z*b.z))}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.vertices,e.indices,e.radius,e.details)}};var Tn=class extends rs{constructor(e){super(e),this.uuid=gi(),this.type="Shape",this.holes=[]}getPointsHoles(e){let t=[];for(let i=0,s=this.holes.length;i<s;i++)t[i]=this.holes[i].getPoints(e);return t}extractPoints(e){return{shape:this.getPoints(e),holes:this.getPointsHoles(e)}}copy(e){super.copy(e),this.holes=[];for(let t=0,i=e.holes.length;t<i;t++){let s=e.holes[t];this.holes.push(s.clone())}return this}toJSON(){let e=super.toJSON();e.uuid=this.uuid,e.holes=[];for(let t=0,i=this.holes.length;t<i;t++){let s=this.holes[t];e.holes.push(s.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.uuid=e.uuid,this.holes=[];for(let t=0,i=e.holes.length;t<i;t++){let s=e.holes[t];this.holes.push(new rs().fromJSON(s))}return this}},Ev={triangulate:function(n,e,t=2){let i=e&&e.length,s=i?e[0]*t:n.length,r=Zd(n,0,s,t,!0),o=[];if(!r||r.next===r.prev)return o;let a,l,c,h,f,u,d;if(i&&(r=Rv(n,e,r,t)),n.length>80*t){a=c=n[0],l=h=n[1];for(let g=t;g<s;g+=t)f=n[g],u=n[g+1],f<a&&(a=f),u<l&&(l=u),f>c&&(c=f),u>h&&(h=u);d=Math.max(c-a,h-l),d=d!==0?32767/d:0}return To(r,o,t,a,l,d,0),o}};function Zd(n,e,t,i,s){let r,o;if(s===kv(n,e,t,i)>0)for(r=e;r<t;r+=i)o=yd(r,n[r],n[r+1],o);else for(r=t-i;r>=e;r-=i)o=yd(r,n[r],n[r+1],o);return o&&vl(o,o.next)&&(Ao(o),o=o.next),o}function Ds(n,e){if(!n)return n;e||(e=n);let t=n,i;do if(i=!1,!t.steiner&&(vl(t,t.next)||Ft(t.prev,t,t.next)===0)){if(Ao(t),t=e=t.prev,t===t.next)break;i=!0}else t=t.next;while(i||t!==e);return e}function To(n,e,t,i,s,r,o){if(!n)return;!o&&r&&Dv(n,i,s,r);let a=n,l,c;for(;n.prev!==n.next;){if(l=n.prev,c=n.next,r?Tv(n,i,s,r):Sv(n)){e.push(l.i/t|0),e.push(n.i/t|0),e.push(c.i/t|0),Ao(n),n=c.next,a=c.next;continue}if(n=c,n===a){o?o===1?(n=wv(Ds(n),e,t),To(n,e,t,i,s,r,2)):o===2&&Av(n,e,t,i,s,r):To(Ds(n),e,t,i,s,r,1);break}}}function Sv(n){let e=n.prev,t=n,i=n.next;if(Ft(e,t,i)>=0)return!1;let s=e.x,r=t.x,o=i.x,a=e.y,l=t.y,c=i.y,h=s<r?s<o?s:o:r<o?r:o,f=a<l?a<c?a:c:l<c?l:c,u=s>r?s>o?s:o:r>o?r:o,d=a>l?a>c?a:c:l>c?l:c,g=i.next;for(;g!==e;){if(g.x>=h&&g.x<=u&&g.y>=f&&g.y<=d&&mr(s,a,r,l,o,c,g.x,g.y)&&Ft(g.prev,g,g.next)>=0)return!1;g=g.next}return!0}function Tv(n,e,t,i){let s=n.prev,r=n,o=n.next;if(Ft(s,r,o)>=0)return!1;let a=s.x,l=r.x,c=o.x,h=s.y,f=r.y,u=o.y,d=a<l?a<c?a:c:l<c?l:c,g=h<f?h<u?h:u:f<u?f:u,_=a>l?a>c?a:c:l>c?l:c,p=h>f?h>u?h:u:f>u?f:u,m=vh(d,g,e,t,i),b=vh(_,p,e,t,i),y=n.prevZ,E=n.nextZ;for(;y&&y.z>=m&&E&&E.z<=b;){if(y.x>=d&&y.x<=_&&y.y>=g&&y.y<=p&&y!==s&&y!==o&&mr(a,h,l,f,c,u,y.x,y.y)&&Ft(y.prev,y,y.next)>=0||(y=y.prevZ,E.x>=d&&E.x<=_&&E.y>=g&&E.y<=p&&E!==s&&E!==o&&mr(a,h,l,f,c,u,E.x,E.y)&&Ft(E.prev,E,E.next)>=0))return!1;E=E.nextZ}for(;y&&y.z>=m;){if(y.x>=d&&y.x<=_&&y.y>=g&&y.y<=p&&y!==s&&y!==o&&mr(a,h,l,f,c,u,y.x,y.y)&&Ft(y.prev,y,y.next)>=0)return!1;y=y.prevZ}for(;E&&E.z<=b;){if(E.x>=d&&E.x<=_&&E.y>=g&&E.y<=p&&E!==s&&E!==o&&mr(a,h,l,f,c,u,E.x,E.y)&&Ft(E.prev,E,E.next)>=0)return!1;E=E.nextZ}return!0}function wv(n,e,t){let i=n;do{let s=i.prev,r=i.next.next;!vl(s,r)&&Jd(s,i,i.next,r)&&wo(s,r)&&wo(r,s)&&(e.push(s.i/t|0),e.push(i.i/t|0),e.push(r.i/t|0),Ao(i),Ao(i.next),i=n=r),i=i.next}while(i!==n);return Ds(i)}function Av(n,e,t,i,s,r){let o=n;do{let a=o.next.next;for(;a!==o.prev;){if(o.i!==a.i&&zv(o,a)){let l=Kd(o,a);o=Ds(o,o.next),l=Ds(l,l.next),To(o,e,t,i,s,r,0),To(l,e,t,i,s,r,0);return}a=a.next}o=o.next}while(o!==n)}function Rv(n,e,t,i){let s=[],r,o,a,l,c;for(r=0,o=e.length;r<o;r++)a=e[r]*i,l=r<o-1?e[r+1]*i:n.length,c=Zd(n,a,l,i,!1),c===c.next&&(c.steiner=!0),s.push(Nv(c));for(s.sort(Cv),r=0;r<s.length;r++)t=Pv(s[r],t);return t}function Cv(n,e){return n.x-e.x}function Pv(n,e){let t=Iv(n,e);if(!t)return e;let i=Kd(t,n);return Ds(i,i.next),Ds(t,t.next)}function Iv(n,e){let t=e,i=-1/0,s,r=n.x,o=n.y;do{if(o<=t.y&&o>=t.next.y&&t.next.y!==t.y){let u=t.x+(o-t.y)*(t.next.x-t.x)/(t.next.y-t.y);if(u<=r&&u>i&&(i=u,s=t.x<t.next.x?t:t.next,u===r))return s}t=t.next}while(t!==e);if(!s)return null;let a=s,l=s.x,c=s.y,h=1/0,f;t=s;do r>=t.x&&t.x>=l&&r!==t.x&&mr(o<c?r:i,o,l,c,o<c?i:r,o,t.x,t.y)&&(f=Math.abs(o-t.y)/(r-t.x),wo(t,n)&&(f<h||f===h&&(t.x>s.x||t.x===s.x&&Lv(s,t)))&&(s=t,h=f)),t=t.next;while(t!==a);return s}function Lv(n,e){return Ft(n.prev,n,e.prev)<0&&Ft(e.next,n,n.next)<0}function Dv(n,e,t,i){let s=n;do s.z===0&&(s.z=vh(s.x,s.y,e,t,i)),s.prevZ=s.prev,s.nextZ=s.next,s=s.next;while(s!==n);s.prevZ.nextZ=null,s.prevZ=null,Uv(s)}function Uv(n){let e,t,i,s,r,o,a,l,c=1;do{for(t=n,n=null,r=null,o=0;t;){for(o++,i=t,a=0,e=0;e<c&&(a++,i=i.nextZ,!!i);e++);for(l=c;a>0||l>0&&i;)a!==0&&(l===0||!i||t.z<=i.z)?(s=t,t=t.nextZ,a--):(s=i,i=i.nextZ,l--),r?r.nextZ=s:n=s,s.prevZ=r,r=s;t=i}r.nextZ=null,c*=2}while(o>1);return n}function vh(n,e,t,i,s){return n=(n-t)*s|0,e=(e-i)*s|0,n=(n|n<<8)&16711935,n=(n|n<<4)&252645135,n=(n|n<<2)&858993459,n=(n|n<<1)&1431655765,e=(e|e<<8)&16711935,e=(e|e<<4)&252645135,e=(e|e<<2)&858993459,e=(e|e<<1)&1431655765,n|e<<1}function Nv(n){let e=n,t=n;do(e.x<t.x||e.x===t.x&&e.y<t.y)&&(t=e),e=e.next;while(e!==n);return t}function mr(n,e,t,i,s,r,o,a){return(s-o)*(e-a)>=(n-o)*(r-a)&&(n-o)*(i-a)>=(t-o)*(e-a)&&(t-o)*(r-a)>=(s-o)*(i-a)}function zv(n,e){return n.next.i!==e.i&&n.prev.i!==e.i&&!Ov(n,e)&&(wo(n,e)&&wo(e,n)&&Fv(n,e)&&(Ft(n.prev,n,e.prev)||Ft(n,e.prev,e))||vl(n,e)&&Ft(n.prev,n,n.next)>0&&Ft(e.prev,e,e.next)>0)}function Ft(n,e,t){return(e.y-n.y)*(t.x-e.x)-(e.x-n.x)*(t.y-e.y)}function vl(n,e){return n.x===e.x&&n.y===e.y}function Jd(n,e,t,i){let s=Ua(Ft(n,e,t)),r=Ua(Ft(n,e,i)),o=Ua(Ft(t,i,n)),a=Ua(Ft(t,i,e));return!!(s!==r&&o!==a||s===0&&Da(n,t,e)||r===0&&Da(n,i,e)||o===0&&Da(t,n,i)||a===0&&Da(t,e,i))}function Da(n,e,t){return e.x<=Math.max(n.x,t.x)&&e.x>=Math.min(n.x,t.x)&&e.y<=Math.max(n.y,t.y)&&e.y>=Math.min(n.y,t.y)}function Ua(n){return n>0?1:n<0?-1:0}function Ov(n,e){let t=n;do{if(t.i!==n.i&&t.next.i!==n.i&&t.i!==e.i&&t.next.i!==e.i&&Jd(t,t.next,n,e))return!0;t=t.next}while(t!==n);return!1}function wo(n,e){return Ft(n.prev,n,n.next)<0?Ft(n,e,n.next)>=0&&Ft(n,n.prev,e)>=0:Ft(n,e,n.prev)<0||Ft(n,n.next,e)<0}function Fv(n,e){let t=n,i=!1,s=(n.x+e.x)/2,r=(n.y+e.y)/2;do t.y>r!=t.next.y>r&&t.next.y!==t.y&&s<(t.next.x-t.x)*(r-t.y)/(t.next.y-t.y)+t.x&&(i=!i),t=t.next;while(t!==n);return i}function Kd(n,e){let t=new xh(n.i,n.x,n.y),i=new xh(e.i,e.x,e.y),s=n.next,r=e.prev;return n.next=e,e.prev=n,t.next=s,s.prev=t,i.next=t,t.prev=i,r.next=i,i.prev=r,i}function yd(n,e,t,i){let s=new xh(n,e,t);return i?(s.next=i.next,s.prev=i,i.next.prev=s,i.next=s):(s.prev=s,s.next=s),s}function Ao(n){n.next.prev=n.prev,n.prev.next=n.next,n.prevZ&&(n.prevZ.nextZ=n.nextZ),n.nextZ&&(n.nextZ.prevZ=n.prevZ)}function xh(n,e,t){this.i=n,this.x=e,this.y=t,this.prev=null,this.next=null,this.z=0,this.prevZ=null,this.nextZ=null,this.steiner=!1}function kv(n,e,t,i){let s=0;for(let r=e,o=t-i;r<t;r+=i)s+=(n[o]-n[r])*(n[r+1]+n[o+1]),o=r;return s}var is=class n{static area(e){let t=e.length,i=0;for(let s=t-1,r=0;r<t;s=r++)i+=e[s].x*e[r].y-e[r].x*e[s].y;return i*.5}static isClockWise(e){return n.area(e)<0}static triangulateShape(e,t){let i=[],s=[],r=[];_d(e),vd(i,e);let o=e.length;t.forEach(_d);for(let l=0;l<t.length;l++)s.push(o),o+=t[l].length,vd(i,t[l]);let a=Ev.triangulate(i,s);for(let l=0;l<a.length;l+=3)r.push(a.slice(l,l+3));return r}};function _d(n){let e=n.length;e>2&&n[e-1].equals(n[0])&&n.pop()}function vd(n,e){for(let t=0;t<e.length;t++)n.push(e[t].x),n.push(e[t].y)}var Mi=class n extends Lt{constructor(e=new Tn([new j(.5,.5),new j(-.5,.5),new j(-.5,-.5),new j(.5,-.5)]),t={}){super(),this.type="ExtrudeGeometry",this.parameters={shapes:e,options:t},e=Array.isArray(e)?e:[e];let i=this,s=[],r=[];for(let a=0,l=e.length;a<l;a++){let c=e[a];o(c)}this.setAttribute("position",new je(s,3)),this.setAttribute("uv",new je(r,2)),this.computeVertexNormals();function o(a){let l=[],c=t.curveSegments!==void 0?t.curveSegments:12,h=t.steps!==void 0?t.steps:1,f=t.depth!==void 0?t.depth:1,u=t.bevelEnabled!==void 0?t.bevelEnabled:!0,d=t.bevelThickness!==void 0?t.bevelThickness:.2,g=t.bevelSize!==void 0?t.bevelSize:d-.1,_=t.bevelOffset!==void 0?t.bevelOffset:0,p=t.bevelSegments!==void 0?t.bevelSegments:3,m=t.extrudePath,b=t.UVGenerator!==void 0?t.UVGenerator:Bv,y,E=!1,L,I,w,D;m&&(y=m.getSpacedPoints(h),E=!0,u=!1,L=m.computeFrenetFrames(h,!1),I=new x,w=new x,D=new x),u||(p=0,d=0,g=0,_=0);let M=a.extractPoints(c),v=M.shape,P=M.holes;if(!is.isClockWise(v)){v=v.reverse();for(let O=0,ye=P.length;O<ye;O++){let ee=P[O];is.isClockWise(ee)&&(P[O]=ee.reverse())}}let W=is.triangulateShape(v,P),A=v;for(let O=0,ye=P.length;O<ye;O++){let ee=P[O];v=v.concat(ee)}function B(O,ye,ee){return ye||console.error("THREE.ExtrudeGeometry: vec does not exist"),O.clone().addScaledVector(ye,ee)}let H=v.length,Y=W.length;function Q(O,ye,ee){let de,te,Ue,we=O.x-ye.x,R=O.y-ye.y,S=ee.x-O.x,G=ee.y-O.y,ue=we*we+R*R,le=we*G-R*S;if(Math.abs(le)>Number.EPSILON){let re=Math.sqrt(ue),Ie=Math.sqrt(S*S+G*G),Se=ye.x-R/re,Ce=ye.y+we/re,Fe=ee.x-G/Ie,Je=ee.y+S/Ie,ce=((Fe-Se)*G-(Je-Ce)*S)/(we*G-R*S);de=Se+we*ce-O.x,te=Ce+R*ce-O.y;let at=de*de+te*te;if(at<=2)return new j(de,te);Ue=Math.sqrt(at/2)}else{let re=!1;we>Number.EPSILON?S>Number.EPSILON&&(re=!0):we<-Number.EPSILON?S<-Number.EPSILON&&(re=!0):Math.sign(R)===Math.sign(G)&&(re=!0),re?(de=-R,te=we,Ue=Math.sqrt(ue)):(de=we,te=R,Ue=Math.sqrt(ue/2))}return new j(de/Ue,te/Ue)}let $=[];for(let O=0,ye=A.length,ee=ye-1,de=O+1;O<ye;O++,ee++,de++)ee===ye&&(ee=0),de===ye&&(de=0),$[O]=Q(A[O],A[ee],A[de]);let se=[],oe,pe=$.concat();for(let O=0,ye=P.length;O<ye;O++){let ee=P[O];oe=[];for(let de=0,te=ee.length,Ue=te-1,we=de+1;de<te;de++,Ue++,we++)Ue===te&&(Ue=0),we===te&&(we=0),oe[de]=Q(ee[de],ee[Ue],ee[we]);se.push(oe),pe=pe.concat(oe)}for(let O=0;O<p;O++){let ye=O/p,ee=d*Math.cos(ye*Math.PI/2),de=g*Math.sin(ye*Math.PI/2)+_;for(let te=0,Ue=A.length;te<Ue;te++){let we=B(A[te],$[te],de);Ae(we.x,we.y,-ee)}for(let te=0,Ue=P.length;te<Ue;te++){let we=P[te];oe=se[te];for(let R=0,S=we.length;R<S;R++){let G=B(we[R],oe[R],de);Ae(G.x,G.y,-ee)}}}let q=g+_;for(let O=0;O<H;O++){let ye=u?B(v[O],pe[O],q):v[O];E?(w.copy(L.normals[0]).multiplyScalar(ye.x),I.copy(L.binormals[0]).multiplyScalar(ye.y),D.copy(y[0]).add(w).add(I),Ae(D.x,D.y,D.z)):Ae(ye.x,ye.y,0)}for(let O=1;O<=h;O++)for(let ye=0;ye<H;ye++){let ee=u?B(v[ye],pe[ye],q):v[ye];E?(w.copy(L.normals[O]).multiplyScalar(ee.x),I.copy(L.binormals[O]).multiplyScalar(ee.y),D.copy(y[O]).add(w).add(I),Ae(D.x,D.y,D.z)):Ae(ee.x,ee.y,f/h*O)}for(let O=p-1;O>=0;O--){let ye=O/p,ee=d*Math.cos(ye*Math.PI/2),de=g*Math.sin(ye*Math.PI/2)+_;for(let te=0,Ue=A.length;te<Ue;te++){let we=B(A[te],$[te],de);Ae(we.x,we.y,f+ee)}for(let te=0,Ue=P.length;te<Ue;te++){let we=P[te];oe=se[te];for(let R=0,S=we.length;R<S;R++){let G=B(we[R],oe[R],de);E?Ae(G.x,G.y+y[h-1].y,y[h-1].x+ee):Ae(G.x,G.y,f+ee)}}}ne(),Me();function ne(){let O=s.length/3;if(u){let ye=0,ee=H*ye;for(let de=0;de<Y;de++){let te=W[de];Be(te[2]+ee,te[1]+ee,te[0]+ee)}ye=h+p*2,ee=H*ye;for(let de=0;de<Y;de++){let te=W[de];Be(te[0]+ee,te[1]+ee,te[2]+ee)}}else{for(let ye=0;ye<Y;ye++){let ee=W[ye];Be(ee[2],ee[1],ee[0])}for(let ye=0;ye<Y;ye++){let ee=W[ye];Be(ee[0]+H*h,ee[1]+H*h,ee[2]+H*h)}}i.addGroup(O,s.length/3-O,0)}function Me(){let O=s.length/3,ye=0;Re(A,ye),ye+=A.length;for(let ee=0,de=P.length;ee<de;ee++){let te=P[ee];Re(te,ye),ye+=te.length}i.addGroup(O,s.length/3-O,1)}function Re(O,ye){let ee=O.length;for(;--ee>=0;){let de=ee,te=ee-1;te<0&&(te=O.length-1);for(let Ue=0,we=h+p*2;Ue<we;Ue++){let R=H*Ue,S=H*(Ue+1),G=ye+de+R,ue=ye+te+R,le=ye+te+S,re=ye+de+S;Xe(G,ue,le,re)}}}function Ae(O,ye,ee){l.push(O),l.push(ye),l.push(ee)}function Be(O,ye,ee){Le(O),Le(ye),Le(ee);let de=s.length/3,te=b.generateTopUV(i,s,de-3,de-2,de-1);qe(te[0]),qe(te[1]),qe(te[2])}function Xe(O,ye,ee,de){Le(O),Le(ye),Le(de),Le(ye),Le(ee),Le(de);let te=s.length/3,Ue=b.generateSideWallUV(i,s,te-6,te-3,te-2,te-1);qe(Ue[0]),qe(Ue[1]),qe(Ue[3]),qe(Ue[1]),qe(Ue[2]),qe(Ue[3])}function Le(O){s.push(l[O*3+0]),s.push(l[O*3+1]),s.push(l[O*3+2])}function qe(O){r.push(O.x),r.push(O.y)}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON(),t=this.parameters.shapes,i=this.parameters.options;return Hv(t,i,e)}static fromJSON(e,t){let i=[];for(let r=0,o=e.shapes.length;r<o;r++){let a=t[e.shapes[r]];i.push(a)}let s=e.options.extrudePath;return s!==void 0&&(e.options.extrudePath=new al[s.type]().fromJSON(s)),new n(i,e.options)}},Bv={generateTopUV:function(n,e,t,i,s){let r=e[t*3],o=e[t*3+1],a=e[i*3],l=e[i*3+1],c=e[s*3],h=e[s*3+1];return[new j(r,o),new j(a,l),new j(c,h)]},generateSideWallUV:function(n,e,t,i,s,r){let o=e[t*3],a=e[t*3+1],l=e[t*3+2],c=e[i*3],h=e[i*3+1],f=e[i*3+2],u=e[s*3],d=e[s*3+1],g=e[s*3+2],_=e[r*3],p=e[r*3+1],m=e[r*3+2];return Math.abs(a-h)<Math.abs(o-c)?[new j(o,1-l),new j(c,1-f),new j(u,1-g),new j(_,1-m)]:[new j(a,1-l),new j(h,1-f),new j(d,1-g),new j(p,1-m)]}};function Hv(n,e,t){if(t.shapes=[],Array.isArray(n))for(let i=0,s=n.length;i<s;i++){let r=n[i];t.shapes.push(r.uuid)}else t.shapes.push(n.uuid);return t.options=Object.assign({},e),e.extrudePath!==void 0&&(t.options.extrudePath=e.extrudePath.toJSON()),t}var Ro=class n extends _h{constructor(e=1,t=0){let i=[1,0,0,-1,0,0,0,1,0,0,-1,0,0,0,1,0,0,-1],s=[0,2,4,0,4,3,0,3,5,0,5,2,1,2,5,1,5,3,1,3,4,1,4,2];super(i,s,e,t),this.type="OctahedronGeometry",this.parameters={radius:e,detail:t}}static fromJSON(e){return new n(e.radius,e.detail)}},ll=class n extends Lt{constructor(e=.5,t=1,i=32,s=1,r=0,o=Math.PI*2){super(),this.type="RingGeometry",this.parameters={innerRadius:e,outerRadius:t,thetaSegments:i,phiSegments:s,thetaStart:r,thetaLength:o},i=Math.max(3,i),s=Math.max(1,s);let a=[],l=[],c=[],h=[],f=e,u=(t-e)/s,d=new x,g=new j;for(let _=0;_<=s;_++){for(let p=0;p<=i;p++){let m=r+p/i*o;d.x=f*Math.cos(m),d.y=f*Math.sin(m),l.push(d.x,d.y,d.z),c.push(0,0,1),g.x=(d.x/t+1)/2,g.y=(d.y/t+1)/2,h.push(g.x,g.y)}f+=u}for(let _=0;_<s;_++){let p=_*(i+1);for(let m=0;m<i;m++){let b=m+p,y=b,E=b+i+1,L=b+i+2,I=b+1;a.push(y,E,I),a.push(E,L,I)}}this.setIndex(a),this.setAttribute("position",new je(l,3)),this.setAttribute("normal",new je(c,3)),this.setAttribute("uv",new je(h,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.innerRadius,e.outerRadius,e.thetaSegments,e.phiSegments,e.thetaStart,e.thetaLength)}},Co=class n extends Lt{constructor(e=new Tn([new j(0,.5),new j(-.5,-.5),new j(.5,-.5)]),t=12){super(),this.type="ShapeGeometry",this.parameters={shapes:e,curveSegments:t};let i=[],s=[],r=[],o=[],a=0,l=0;if(Array.isArray(e)===!1)c(e);else for(let h=0;h<e.length;h++)c(e[h]),this.addGroup(a,l,h),a+=l,l=0;this.setIndex(i),this.setAttribute("position",new je(s,3)),this.setAttribute("normal",new je(r,3)),this.setAttribute("uv",new je(o,2));function c(h){let f=s.length/3,u=h.extractPoints(t),d=u.shape,g=u.holes;is.isClockWise(d)===!1&&(d=d.reverse());for(let p=0,m=g.length;p<m;p++){let b=g[p];is.isClockWise(b)===!0&&(g[p]=b.reverse())}let _=is.triangulateShape(d,g);for(let p=0,m=g.length;p<m;p++){let b=g[p];d=d.concat(b)}for(let p=0,m=d.length;p<m;p++){let b=d[p];s.push(b.x,b.y,0),r.push(0,0,1),o.push(b.x,b.y)}for(let p=0,m=_.length;p<m;p++){let b=_[p],y=b[0]+f,E=b[1]+f,L=b[2]+f;i.push(y,E,L),l+=3}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON(),t=this.parameters.shapes;return Vv(t,e)}static fromJSON(e,t){let i=[];for(let s=0,r=e.shapes.length;s<r;s++){let o=t[e.shapes[s]];i.push(o)}return new n(i,e.curveSegments)}};function Vv(n,e){if(e.shapes=[],Array.isArray(n))for(let t=0,i=n.length;t<i;t++){let s=n[t];e.shapes.push(s.uuid)}else e.shapes.push(n.uuid);return e}var it=class n extends Lt{constructor(e=1,t=32,i=16,s=0,r=Math.PI*2,o=0,a=Math.PI){super(),this.type="SphereGeometry",this.parameters={radius:e,widthSegments:t,heightSegments:i,phiStart:s,phiLength:r,thetaStart:o,thetaLength:a},t=Math.max(3,Math.floor(t)),i=Math.max(2,Math.floor(i));let l=Math.min(o+a,Math.PI),c=0,h=[],f=new x,u=new x,d=[],g=[],_=[],p=[];for(let m=0;m<=i;m++){let b=[],y=m/i,E=0;m===0&&o===0?E=.5/t:m===i&&l===Math.PI&&(E=-.5/t);for(let L=0;L<=t;L++){let I=L/t;f.x=-e*Math.cos(s+I*r)*Math.sin(o+y*a),f.y=e*Math.cos(o+y*a),f.z=e*Math.sin(s+I*r)*Math.sin(o+y*a),g.push(f.x,f.y,f.z),u.copy(f).normalize(),_.push(u.x,u.y,u.z),p.push(I+E,1-y),b.push(c++)}h.push(b)}for(let m=0;m<i;m++)for(let b=0;b<t;b++){let y=h[m][b+1],E=h[m][b],L=h[m+1][b],I=h[m+1][b+1];(m!==0||o>0)&&d.push(y,E,I),(m!==i-1||l<Math.PI)&&d.push(E,L,I)}this.setIndex(d),this.setAttribute("position",new je(g,3)),this.setAttribute("normal",new je(_,3)),this.setAttribute("uv",new je(p,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.widthSegments,e.heightSegments,e.phiStart,e.phiLength,e.thetaStart,e.thetaLength)}};var $t=class n extends Lt{constructor(e=1,t=.4,i=12,s=48,r=Math.PI*2){super(),this.type="TorusGeometry",this.parameters={radius:e,tube:t,radialSegments:i,tubularSegments:s,arc:r},i=Math.floor(i),s=Math.floor(s);let o=[],a=[],l=[],c=[],h=new x,f=new x,u=new x;for(let d=0;d<=i;d++)for(let g=0;g<=s;g++){let _=g/s*r,p=d/i*Math.PI*2;f.x=(e+t*Math.cos(p))*Math.cos(_),f.y=(e+t*Math.cos(p))*Math.sin(_),f.z=t*Math.sin(p),a.push(f.x,f.y,f.z),h.x=e*Math.cos(_),h.y=e*Math.sin(_),u.subVectors(f,h).normalize(),l.push(u.x,u.y,u.z),c.push(g/s),c.push(d/i)}for(let d=1;d<=i;d++)for(let g=1;g<=s;g++){let _=(s+1)*d+g-1,p=(s+1)*(d-1)+g-1,m=(s+1)*(d-1)+g,b=(s+1)*d+g;o.push(_,p,b),o.push(p,m,b)}this.setIndex(o),this.setAttribute("position",new je(a,3)),this.setAttribute("normal",new je(l,3)),this.setAttribute("uv",new je(c,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.tube,e.radialSegments,e.tubularSegments,e.arc)}};var Ar=class n extends Lt{constructor(e=new rl(new x(-1,-1,0),new x(-1,1,0),new x(1,1,0)),t=64,i=1,s=8,r=!1){super(),this.type="TubeGeometry",this.parameters={path:e,tubularSegments:t,radius:i,radialSegments:s,closed:r};let o=e.computeFrenetFrames(t,r);this.tangents=o.tangents,this.normals=o.normals,this.binormals=o.binormals;let a=new x,l=new x,c=new j,h=new x,f=[],u=[],d=[],g=[];_(),this.setIndex(g),this.setAttribute("position",new je(f,3)),this.setAttribute("normal",new je(u,3)),this.setAttribute("uv",new je(d,2));function _(){for(let y=0;y<t;y++)p(y);p(r===!1?t:0),b(),m()}function p(y){h=e.getPointAt(y/t,h);let E=o.normals[y],L=o.binormals[y];for(let I=0;I<=s;I++){let w=I/s*Math.PI*2,D=Math.sin(w),M=-Math.cos(w);l.x=M*E.x+D*L.x,l.y=M*E.y+D*L.y,l.z=M*E.z+D*L.z,l.normalize(),u.push(l.x,l.y,l.z),a.x=h.x+i*l.x,a.y=h.y+i*l.y,a.z=h.z+i*l.z,f.push(a.x,a.y,a.z)}}function m(){for(let y=1;y<=t;y++)for(let E=1;E<=s;E++){let L=(s+1)*(y-1)+(E-1),I=(s+1)*y+(E-1),w=(s+1)*y+E,D=(s+1)*(y-1)+E;g.push(L,I,D),g.push(I,w,D)}}function b(){for(let y=0;y<=t;y++)for(let E=0;E<=s;E++)c.x=y/t,c.y=E/s,d.push(c.x,c.y)}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON();return e.path=this.parameters.path.toJSON(),e}static fromJSON(e){return new n(new al[e.path.type]().fromJSON(e.path),e.tubularSegments,e.radius,e.radialSegments,e.closed)}};var cl=class extends xi{constructor(e){super(),this.isShadowMaterial=!0,this.type="ShadowMaterial",this.color=new ge(0),this.transparent=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.fog=e.fog,this}},hl=class extends Yt{constructor(e){super(e),this.isRawShaderMaterial=!0,this.type="RawShaderMaterial"}},qn=class extends xi{constructor(e){super(),this.isMeshStandardMaterial=!0,this.defines={STANDARD:""},this.type="MeshStandardMaterial",this.color=new ge(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new ge(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=zd,this.normalScale=new j(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.defines={STANDARD:""},this.color.copy(e.color),this.roughness=e.roughness,this.metalness=e.metalness,this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.emissive.copy(e.emissive),this.emissiveMap=e.emissiveMap,this.emissiveIntensity=e.emissiveIntensity,this.bumpMap=e.bumpMap,this.bumpScale=e.bumpScale,this.normalMap=e.normalMap,this.normalMapType=e.normalMapType,this.normalScale.copy(e.normalScale),this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.roughnessMap=e.roughnessMap,this.metalnessMap=e.metalnessMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapIntensity=e.envMapIntensity,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.flatShading=e.flatShading,this.fog=e.fog,this}},We=class extends qn{constructor(e){super(),this.isMeshPhysicalMaterial=!0,this.defines={STANDARD:"",PHYSICAL:""},this.type="MeshPhysicalMaterial",this.anisotropyRotation=0,this.anisotropyMap=null,this.clearcoatMap=null,this.clearcoatRoughness=0,this.clearcoatRoughnessMap=null,this.clearcoatNormalScale=new j(1,1),this.clearcoatNormalMap=null,this.ior=1.5,Object.defineProperty(this,"reflectivity",{get:function(){return Xt(2.5*(this.ior-1)/(this.ior+1),0,1)},set:function(t){this.ior=(1+.4*t)/(1-.4*t)}}),this.iridescenceMap=null,this.iridescenceIOR=1.3,this.iridescenceThicknessRange=[100,400],this.iridescenceThicknessMap=null,this.sheenColor=new ge(0),this.sheenColorMap=null,this.sheenRoughness=1,this.sheenRoughnessMap=null,this.transmissionMap=null,this.thickness=0,this.thicknessMap=null,this.attenuationDistance=1/0,this.attenuationColor=new ge(1,1,1),this.specularIntensity=1,this.specularIntensityMap=null,this.specularColor=new ge(1,1,1),this.specularColorMap=null,this._anisotropy=0,this._clearcoat=0,this._iridescence=0,this._sheen=0,this._transmission=0,this.setValues(e)}get anisotropy(){return this._anisotropy}set anisotropy(e){this._anisotropy>0!=e>0&&this.version++,this._anisotropy=e}get clearcoat(){return this._clearcoat}set clearcoat(e){this._clearcoat>0!=e>0&&this.version++,this._clearcoat=e}get iridescence(){return this._iridescence}set iridescence(e){this._iridescence>0!=e>0&&this.version++,this._iridescence=e}get sheen(){return this._sheen}set sheen(e){this._sheen>0!=e>0&&this.version++,this._sheen=e}get transmission(){return this._transmission}set transmission(e){this._transmission>0!=e>0&&this.version++,this._transmission=e}copy(e){return super.copy(e),this.defines={STANDARD:"",PHYSICAL:""},this.anisotropy=e.anisotropy,this.anisotropyRotation=e.anisotropyRotation,this.anisotropyMap=e.anisotropyMap,this.clearcoat=e.clearcoat,this.clearcoatMap=e.clearcoatMap,this.clearcoatRoughness=e.clearcoatRoughness,this.clearcoatRoughnessMap=e.clearcoatRoughnessMap,this.clearcoatNormalMap=e.clearcoatNormalMap,this.clearcoatNormalScale.copy(e.clearcoatNormalScale),this.ior=e.ior,this.iridescence=e.iridescence,this.iridescenceMap=e.iridescenceMap,this.iridescenceIOR=e.iridescenceIOR,this.iridescenceThicknessRange=[...e.iridescenceThicknessRange],this.iridescenceThicknessMap=e.iridescenceThicknessMap,this.sheen=e.sheen,this.sheenColor.copy(e.sheenColor),this.sheenColorMap=e.sheenColorMap,this.sheenRoughness=e.sheenRoughness,this.sheenRoughnessMap=e.sheenRoughnessMap,this.transmission=e.transmission,this.transmissionMap=e.transmissionMap,this.thickness=e.thickness,this.thicknessMap=e.thicknessMap,this.attenuationDistance=e.attenuationDistance,this.attenuationColor.copy(e.attenuationColor),this.specularIntensity=e.specularIntensity,this.specularIntensityMap=e.specularIntensityMap,this.specularColor.copy(e.specularColor),this.specularColorMap=e.specularColorMap,this}};function Na(n,e,t){return!n||!t&&n.constructor===e?n:typeof e.BYTES_PER_ELEMENT=="number"?new e(n):Array.prototype.slice.call(n)}function Gv(n){return ArrayBuffer.isView(n)&&!(n instanceof DataView)}var Rr=class{constructor(e,t,i,s){this.parameterPositions=e,this._cachedIndex=0,this.resultBuffer=s!==void 0?s:new t.constructor(i),this.sampleValues=t,this.valueSize=i,this.settings=null,this.DefaultSettings_={}}evaluate(e){let t=this.parameterPositions,i=this._cachedIndex,s=t[i],r=t[i-1];n:{e:{let o;t:{i:if(!(e<s)){for(let a=i+2;;){if(s===void 0){if(e<r)break i;return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}if(i===a)break;if(r=s,s=t[++i],e<s)break e}o=t.length;break t}if(!(e>=r)){let a=t[1];e<a&&(i=2,r=a);for(let l=i-2;;){if(r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(i===l)break;if(s=r,r=t[--i-1],e>=r)break e}o=i,i=0;break t}break n}for(;i<o;){let a=i+o>>>1;e<t[a]?o=a:i=a+1}if(s=t[i],r=t[i-1],r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(s===void 0)return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}this._cachedIndex=i,this.intervalChanged_(i,r,s)}return this.interpolate_(i,r,e,s)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(e){let t=this.resultBuffer,i=this.sampleValues,s=this.valueSize,r=e*s;for(let o=0;o!==s;++o)t[o]=i[r+o];return t}interpolate_(){throw new Error("call to abstract method")}intervalChanged_(){}},bh=class extends Rr{constructor(e,t,i,s){super(e,t,i,s),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:Mf,endingEnd:Mf}}intervalChanged_(e,t,i){let s=this.parameterPositions,r=e-2,o=e+1,a=s[r],l=s[o];if(a===void 0)switch(this.getSettings_().endingStart){case Ef:r=e,a=2*t-i;break;case Sf:r=s.length-2,a=t+s[r]-s[r+1];break;default:r=e,a=i}if(l===void 0)switch(this.getSettings_().endingEnd){case Ef:o=e,l=2*i-t;break;case Sf:o=1,l=i+s[1]-s[0];break;default:o=e-1,l=t}let c=(i-t)*.5,h=this.valueSize;this._weightPrev=c/(t-a),this._weightNext=c/(l-i),this._offsetPrev=r*h,this._offsetNext=o*h}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,c=l-a,h=this._offsetPrev,f=this._offsetNext,u=this._weightPrev,d=this._weightNext,g=(i-t)/(s-t),_=g*g,p=_*g,m=-u*p+2*u*_-u*g,b=(1+u)*p+(-1.5-2*u)*_+(-.5+u)*g+1,y=(-1-d)*p+(1.5+d)*_+.5*g,E=d*p-d*_;for(let L=0;L!==a;++L)r[L]=m*o[h+L]+b*o[c+L]+y*o[l+L]+E*o[f+L];return r}},Mh=class extends Rr{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,c=l-a,h=(i-t)/(s-t),f=1-h;for(let u=0;u!==a;++u)r[u]=o[c+u]*f+o[l+u]*h;return r}},Eh=class extends Rr{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e){return this.copySampleValue_(e-1)}},si=class{constructor(e,t,i,s){if(e===void 0)throw new Error("THREE.KeyframeTrack: track name is undefined");if(t===void 0||t.length===0)throw new Error("THREE.KeyframeTrack: no keyframes in track named "+e);this.name=e,this.times=Na(t,this.TimeBufferType),this.values=Na(i,this.ValueBufferType),this.setInterpolation(s||this.DefaultInterpolation)}static toJSON(e){let t=e.constructor,i;if(t.toJSON!==this.toJSON)i=t.toJSON(e);else{i={name:e.name,times:Na(e.times,Array),values:Na(e.values,Array)};let s=e.getInterpolation();s!==e.DefaultInterpolation&&(i.interpolation=s)}return i.type=e.ValueTypeName,i}InterpolantFactoryMethodDiscrete(e){return new Eh(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodLinear(e){return new Mh(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodSmooth(e){return new bh(this.times,this.values,this.getValueSize(),e)}setInterpolation(e){let t;switch(e){case Oa:t=this.InterpolantFactoryMethodDiscrete;break;case Fa:t=this.InterpolantFactoryMethodLinear;break;case pc:t=this.InterpolantFactoryMethodSmooth;break}if(t===void 0){let i="unsupported interpolation for "+this.ValueTypeName+" keyframe track named "+this.name;if(this.createInterpolant===void 0)if(e!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw new Error(i);return console.warn("THREE.KeyframeTrack:",i),this}return this.createInterpolant=t,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return Oa;case this.InterpolantFactoryMethodLinear:return Fa;case this.InterpolantFactoryMethodSmooth:return pc}}getValueSize(){return this.values.length/this.times.length}shift(e){if(e!==0){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]+=e}return this}scale(e){if(e!==1){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]*=e}return this}trim(e,t){let i=this.times,s=i.length,r=0,o=s-1;for(;r!==s&&i[r]<e;)++r;for(;o!==-1&&i[o]>t;)--o;if(++o,r!==0||o!==s){r>=o&&(o=Math.max(o,1),r=o-1);let a=this.getValueSize();this.times=i.slice(r,o),this.values=this.values.slice(r*a,o*a)}return this}validate(){let e=!0,t=this.getValueSize();t-Math.floor(t)!==0&&(console.error("THREE.KeyframeTrack: Invalid value size in track.",this),e=!1);let i=this.times,s=this.values,r=i.length;r===0&&(console.error("THREE.KeyframeTrack: Track is empty.",this),e=!1);let o=null;for(let a=0;a!==r;a++){let l=i[a];if(typeof l=="number"&&isNaN(l)){console.error("THREE.KeyframeTrack: Time is not a valid number.",this,a,l),e=!1;break}if(o!==null&&o>l){console.error("THREE.KeyframeTrack: Out of order keys.",this,a,l,o),e=!1;break}o=l}if(s!==void 0&&Gv(s))for(let a=0,l=s.length;a!==l;++a){let c=s[a];if(isNaN(c)){console.error("THREE.KeyframeTrack: Value is not a valid number.",this,a,c),e=!1;break}}return e}optimize(){let e=this.times.slice(),t=this.values.slice(),i=this.getValueSize(),s=this.getInterpolation()===pc,r=e.length-1,o=1;for(let a=1;a<r;++a){let l=!1,c=e[a],h=e[a+1];if(c!==h&&(a!==1||c!==e[0]))if(s)l=!0;else{let f=a*i,u=f-i,d=f+i;for(let g=0;g!==i;++g){let _=t[f+g];if(_!==t[u+g]||_!==t[d+g]){l=!0;break}}}if(l){if(a!==o){e[o]=e[a];let f=a*i,u=o*i;for(let d=0;d!==i;++d)t[u+d]=t[f+d]}++o}}if(r>0){e[o]=e[r];for(let a=r*i,l=o*i,c=0;c!==i;++c)t[l+c]=t[a+c];++o}return o!==e.length?(this.times=e.slice(0,o),this.values=t.slice(0,o*i)):(this.times=e,this.values=t),this}clone(){let e=this.times.slice(),t=this.values.slice(),i=this.constructor,s=new i(this.name,e,t);return s.createInterpolant=this.createInterpolant,s}};si.prototype.TimeBufferType=Float32Array;si.prototype.ValueBufferType=Float32Array;si.prototype.DefaultInterpolation=Fa;var Us=class extends si{};Us.prototype.ValueTypeName="bool";Us.prototype.ValueBufferType=Array;Us.prototype.DefaultInterpolation=Oa;Us.prototype.InterpolantFactoryMethodLinear=void 0;Us.prototype.InterpolantFactoryMethodSmooth=void 0;var Sh=class extends si{};Sh.prototype.ValueTypeName="color";var Th=class extends si{};Th.prototype.ValueTypeName="number";var wh=class extends Rr{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=(i-t)/(s-t),c=e*a;for(let h=c+a;c!==h;c+=4)ln.slerpFlat(r,0,o,c-a,o,c,l);return r}},Po=class extends si{InterpolantFactoryMethodLinear(e){return new wh(this.times,this.values,this.getValueSize(),e)}};Po.prototype.ValueTypeName="quaternion";Po.prototype.DefaultInterpolation=Fa;Po.prototype.InterpolantFactoryMethodSmooth=void 0;var Ns=class extends si{};Ns.prototype.ValueTypeName="string";Ns.prototype.ValueBufferType=Array;Ns.prototype.DefaultInterpolation=Oa;Ns.prototype.InterpolantFactoryMethodLinear=void 0;Ns.prototype.InterpolantFactoryMethodSmooth=void 0;var Ah=class extends si{};Ah.prototype.ValueTypeName="vector";var Rh=class{constructor(e,t,i){let s=this,r=!1,o=0,a=0,l,c=[];this.onStart=void 0,this.onLoad=e,this.onProgress=t,this.onError=i,this.itemStart=function(h){a++,r===!1&&s.onStart!==void 0&&s.onStart(h,o,a),r=!0},this.itemEnd=function(h){o++,s.onProgress!==void 0&&s.onProgress(h,o,a),o===a&&(r=!1,s.onLoad!==void 0&&s.onLoad())},this.itemError=function(h){s.onError!==void 0&&s.onError(h)},this.resolveURL=function(h){return l?l(h):h},this.setURLModifier=function(h){return l=h,this},this.addHandler=function(h,f){return c.push(h,f),this},this.removeHandler=function(h){let f=c.indexOf(h);return f!==-1&&c.splice(f,2),this},this.getHandler=function(h){for(let f=0,u=c.length;f<u;f+=2){let d=c[f],g=c[f+1];if(d.global&&(d.lastIndex=0),d.test(h))return g}return null}}},Wv=new Rh,Ch=class{constructor(e){this.manager=e!==void 0?e:Wv,this.crossOrigin="anonymous",this.withCredentials=!1,this.path="",this.resourcePath="",this.requestHeader={}}load(){}loadAsync(e,t){let i=this;return new Promise(function(s,r){i.load(e,s,t,r)})}parse(){}setCrossOrigin(e){return this.crossOrigin=e,this}setWithCredentials(e){return this.withCredentials=e,this}setPath(e){return this.path=e,this}setResourcePath(e){return this.resourcePath=e,this}setRequestHeader(e){return this.requestHeader=e,this}};Ch.DEFAULT_MATERIAL_NAME="__DEFAULT";var Io=class extends cn{constructor(e,t=1){super(),this.isLight=!0,this.type="Light",this.color=new ge(e),this.intensity=t}dispose(){}copy(e,t){return super.copy(e,t),this.color.copy(e.color),this.intensity=e.intensity,this}toJSON(e){let t=super.toJSON(e);return t.object.color=this.color.getHex(),t.object.intensity=this.intensity,this.groundColor!==void 0&&(t.object.groundColor=this.groundColor.getHex()),this.distance!==void 0&&(t.object.distance=this.distance),this.angle!==void 0&&(t.object.angle=this.angle),this.decay!==void 0&&(t.object.decay=this.decay),this.penumbra!==void 0&&(t.object.penumbra=this.penumbra),this.shadow!==void 0&&(t.object.shadow=this.shadow.toJSON()),t}},ul=class extends Io{constructor(e,t,i){super(e,i),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy(cn.DEFAULT_UP),this.updateMatrix(),this.groundColor=new ge(t)}copy(e,t){return super.copy(e,t),this.groundColor.copy(e.groundColor),this}},Vc=new Tt,xd=new x,bd=new x,fl=class{constructor(e){this.camera=e,this.bias=0,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new j(512,512),this.map=null,this.mapPass=null,this.matrix=new Tt,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new bo,this._frameExtents=new j(1,1),this._viewportCount=1,this._viewports=[new Nt(0,0,1,1)]}getViewportCount(){return this._viewportCount}getFrustum(){return this._frustum}updateMatrices(e){let t=this.camera,i=this.matrix;xd.setFromMatrixPosition(e.matrixWorld),t.position.copy(xd),bd.setFromMatrixPosition(e.target.matrixWorld),t.lookAt(bd),t.updateMatrixWorld(),Vc.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),this._frustum.setFromProjectionMatrix(Vc),i.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),i.multiply(Vc)}getViewport(e){return this._viewports[e]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(e){return this.camera=e.camera.clone(),this.bias=e.bias,this.radius=e.radius,this.mapSize.copy(e.mapSize),this}clone(){return new this.constructor().copy(this)}toJSON(){let e={};return this.bias!==0&&(e.bias=this.bias),this.normalBias!==0&&(e.normalBias=this.normalBias),this.radius!==1&&(e.radius=this.radius),(this.mapSize.x!==512||this.mapSize.y!==512)&&(e.mapSize=this.mapSize.toArray()),e.camera=this.camera.toJSON(!1).object,delete e.camera.matrix,e}};var Md=new Tt,co=new x,Gc=new x,Ph=class extends fl{constructor(){super(new mn(90,1,.5,500)),this.isPointLightShadow=!0,this._frameExtents=new j(4,2),this._viewportCount=6,this._viewports=[new Nt(2,1,1,1),new Nt(0,1,1,1),new Nt(3,1,1,1),new Nt(1,1,1,1),new Nt(3,0,1,1),new Nt(1,0,1,1)],this._cubeDirections=[new x(1,0,0),new x(-1,0,0),new x(0,0,1),new x(0,0,-1),new x(0,1,0),new x(0,-1,0)],this._cubeUps=[new x(0,1,0),new x(0,1,0),new x(0,1,0),new x(0,1,0),new x(0,0,1),new x(0,0,-1)]}updateMatrices(e,t=0){let i=this.camera,s=this.matrix,r=e.distance||i.far;r!==i.far&&(i.far=r,i.updateProjectionMatrix()),co.setFromMatrixPosition(e.matrixWorld),i.position.copy(co),Gc.copy(i.position),Gc.add(this._cubeDirections[t]),i.up.copy(this._cubeUps[t]),i.lookAt(Gc),i.updateMatrixWorld(),s.makeTranslation(-co.x,-co.y,-co.z),Md.multiplyMatrices(i.projectionMatrix,i.matrixWorldInverse),this._frustum.setFromProjectionMatrix(Md)}},zs=class extends Io{constructor(e,t,i=0,s=2){super(e,t),this.isPointLight=!0,this.type="PointLight",this.distance=i,this.decay=s,this.shadow=new Ph}get power(){return this.intensity*4*Math.PI}set power(e){this.intensity=e/(4*Math.PI)}dispose(){this.shadow.dispose()}copy(e,t){return super.copy(e,t),this.distance=e.distance,this.decay=e.decay,this.shadow=e.shadow.clone(),this}},Ih=class extends fl{constructor(){super(new Er(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}},Cr=class extends Io{constructor(e,t){super(e,t),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy(cn.DEFAULT_UP),this.updateMatrix(),this.target=new cn,this.shadow=new Ih}dispose(){this.shadow.dispose()}copy(e){return super.copy(e),this.target=e.target.clone(),this.shadow=e.shadow.clone(),this}};var dl=class{constructor(e=!0){this.autoStart=e,this.startTime=0,this.oldTime=0,this.elapsedTime=0,this.running=!1}start(){this.startTime=Ed(),this.oldTime=this.startTime,this.elapsedTime=0,this.running=!0}stop(){this.getElapsedTime(),this.running=!1,this.autoStart=!1}getElapsedTime(){return this.getDelta(),this.elapsedTime}getDelta(){let e=0;if(this.autoStart&&!this.running)return this.start(),0;if(this.running){let t=Ed();e=(t-this.oldTime)/1e3,this.oldTime=t,this.elapsedTime+=e}return e}};function Ed(){return(typeof performance>"u"?Date:performance).now()}var Xh="\\[\\]\\.:\\/",Xv=new RegExp("["+Xh+"]","g"),qh="[^"+Xh+"]",qv="[^"+Xh.replace("\\.","")+"]",Yv=/((?:WC+[\/:])*)/.source.replace("WC",qh),Zv=/(WCOD+)?/.source.replace("WCOD",qv),Jv=/(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC",qh),Kv=/\.(WC+)(?:\[(.+)\])?/.source.replace("WC",qh),$v=new RegExp("^"+Yv+Zv+Jv+Kv+"$"),jv=["material","materials","bones","map"],Lh=class{constructor(e,t,i){let s=i||Ut.parseTrackName(t);this._targetGroup=e,this._bindings=e.subscribe_(t,s)}getValue(e,t){this.bind();let i=this._targetGroup.nCachedObjects_,s=this._bindings[i];s!==void 0&&s.getValue(e,t)}setValue(e,t){let i=this._bindings;for(let s=this._targetGroup.nCachedObjects_,r=i.length;s!==r;++s)i[s].setValue(e,t)}bind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].bind()}unbind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].unbind()}},Ut=class n{constructor(e,t,i){this.path=t,this.parsedPath=i||n.parseTrackName(t),this.node=n.findNode(e,this.parsedPath.nodeName),this.rootNode=e,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(e,t,i){return e&&e.isAnimationObjectGroup?new n.Composite(e,t,i):new n(e,t,i)}static sanitizeNodeName(e){return e.replace(/\s/g,"_").replace(Xv,"")}static parseTrackName(e){let t=$v.exec(e);if(t===null)throw new Error("PropertyBinding: Cannot parse trackName: "+e);let i={nodeName:t[2],objectName:t[3],objectIndex:t[4],propertyName:t[5],propertyIndex:t[6]},s=i.nodeName&&i.nodeName.lastIndexOf(".");if(s!==void 0&&s!==-1){let r=i.nodeName.substring(s+1);jv.indexOf(r)!==-1&&(i.nodeName=i.nodeName.substring(0,s),i.objectName=r)}if(i.propertyName===null||i.propertyName.length===0)throw new Error("PropertyBinding: can not parse propertyName from trackName: "+e);return i}static findNode(e,t){if(t===void 0||t===""||t==="."||t===-1||t===e.name||t===e.uuid)return e;if(e.skeleton){let i=e.skeleton.getBoneByName(t);if(i!==void 0)return i}if(e.children){let i=function(r){for(let o=0;o<r.length;o++){let a=r[o];if(a.name===t||a.uuid===t)return a;let l=i(a.children);if(l)return l}return null},s=i(e.children);if(s)return s}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(e,t){e[t]=this.targetObject[this.propertyName]}_getValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)e[t++]=i[s]}_getValue_arrayElement(e,t){e[t]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(e,t){this.resolvedProperty.toArray(e,t)}_setValue_direct(e,t){this.targetObject[this.propertyName]=e[t]}_setValue_direct_setNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++]}_setValue_array_setNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(e,t){this.resolvedProperty[this.propertyIndex]=e[t]}_setValue_arrayElement_setNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(e,t){this.resolvedProperty.fromArray(e,t)}_setValue_fromArray_setNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(e,t){this.bind(),this.getValue(e,t)}_setValue_unbound(e,t){this.bind(),this.setValue(e,t)}bind(){let e=this.node,t=this.parsedPath,i=t.objectName,s=t.propertyName,r=t.propertyIndex;if(e||(e=n.findNode(this.rootNode,t.nodeName),this.node=e),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!e){console.warn("THREE.PropertyBinding: No target node found for track: "+this.path+".");return}if(i){let c=t.objectIndex;switch(i){case"materials":if(!e.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.materials){console.error("THREE.PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.",this);return}e=e.material.materials;break;case"bones":if(!e.skeleton){console.error("THREE.PropertyBinding: Can not bind to bones as node does not have a skeleton.",this);return}e=e.skeleton.bones;for(let h=0;h<e.length;h++)if(e[h].name===c){c=h;break}break;case"map":if("map"in e){e=e.map;break}if(!e.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.map){console.error("THREE.PropertyBinding: Can not bind to material.map as node.material does not have a map.",this);return}e=e.material.map;break;default:if(e[i]===void 0){console.error("THREE.PropertyBinding: Can not bind to objectName of node undefined.",this);return}e=e[i]}if(c!==void 0){if(e[c]===void 0){console.error("THREE.PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.",this,e);return}e=e[c]}}let o=e[s];if(o===void 0){let c=t.nodeName;console.error("THREE.PropertyBinding: Trying to update property for track: "+c+"."+s+" but it wasn't found.",e);return}let a=this.Versioning.None;this.targetObject=e,e.needsUpdate!==void 0?a=this.Versioning.NeedsUpdate:e.matrixWorldNeedsUpdate!==void 0&&(a=this.Versioning.MatrixWorldNeedsUpdate);let l=this.BindingType.Direct;if(r!==void 0){if(s==="morphTargetInfluences"){if(!e.geometry){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.",this);return}if(!e.geometry.morphAttributes){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.",this);return}e.morphTargetDictionary[r]!==void 0&&(r=e.morphTargetDictionary[r])}l=this.BindingType.ArrayElement,this.resolvedProperty=o,this.propertyIndex=r}else o.fromArray!==void 0&&o.toArray!==void 0?(l=this.BindingType.HasFromToArray,this.resolvedProperty=o):Array.isArray(o)?(l=this.BindingType.EntireArray,this.resolvedProperty=o):this.propertyName=s;this.getValue=this.GetterByBindingType[l],this.setValue=this.SetterByBindingTypeAndVersioning[l][a]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};Ut.Composite=Lh;Ut.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3};Ut.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2};Ut.prototype.GetterByBindingType=[Ut.prototype._getValue_direct,Ut.prototype._getValue_array,Ut.prototype._getValue_arrayElement,Ut.prototype._getValue_toArray];Ut.prototype.SetterByBindingTypeAndVersioning=[[Ut.prototype._setValue_direct,Ut.prototype._setValue_direct_setNeedsUpdate,Ut.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[Ut.prototype._setValue_array,Ut.prototype._setValue_array_setNeedsUpdate,Ut.prototype._setValue_array_setMatrixWorldNeedsUpdate],[Ut.prototype._setValue_arrayElement,Ut.prototype._setValue_arrayElement_setNeedsUpdate,Ut.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[Ut.prototype._setValue_fromArray,Ut.prototype._setValue_fromArray_setNeedsUpdate,Ut.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var sb=new Float32Array(1);var pl=class{constructor(e,t,i=0,s=1/0){this.ray=new Cs(e,t),this.near=i,this.far=s,this.camera=null,this.layers=new xo,this.params={Mesh:{},Line:{threshold:1},LOD:{},Points:{threshold:1},Sprite:{}}}set(e,t){this.ray.set(e,t)}setFromCamera(e,t){t.isPerspectiveCamera?(this.ray.origin.setFromMatrixPosition(t.matrixWorld),this.ray.direction.set(e.x,e.y,.5).unproject(t).sub(this.ray.origin).normalize(),this.camera=t):t.isOrthographicCamera?(this.ray.origin.set(e.x,e.y,(t.near+t.far)/(t.near-t.far)).unproject(t),this.ray.direction.set(0,0,-1).transformDirection(t.matrixWorld),this.camera=t):console.error("THREE.Raycaster: Unsupported camera type: "+t.type)}intersectObject(e,t=!0,i=[]){return Dh(e,this,i,t),i.sort(Sd),i}intersectObjects(e,t=!0,i=[]){for(let s=0,r=e.length;s<r;s++)Dh(e[s],this,i,t);return i.sort(Sd),i}};function Sd(n,e){return n.distance-e.distance}function Dh(n,e,t,i){if(n.layers.test(e.layers)&&n.raycast(e,t),i===!0){let s=n.children;for(let r=0,o=s.length;r<o;r++)Dh(s[r],e,t,!0)}}var ri=class{constructor(e=1,t=0,i=0){return this.radius=e,this.phi=t,this.theta=i,this}set(e,t,i){return this.radius=e,this.phi=t,this.theta=i,this}copy(e){return this.radius=e.radius,this.phi=e.phi,this.theta=e.theta,this}makeSafe(){return this.phi=Math.max(1e-6,Math.min(Math.PI-1e-6,this.phi)),this}setFromVector3(e){return this.setFromCartesianCoords(e.x,e.y,e.z)}setFromCartesianCoords(e,t,i){return this.radius=Math.sqrt(e*e+t*t+i*i),this.radius===0?(this.theta=0,this.phi=0):(this.theta=Math.atan2(e,i),this.phi=Math.acos(Xt(t/this.radius,-1,1))),this}clone(){return new this.constructor().copy(this)}};typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:Uh}}));typeof window<"u"&&(window.__THREE__?console.warn("WARNING: Multiple instances of Three.js being imported."):window.__THREE__=Uh);var $d={type:"change"},Yh={type:"start"},jd={type:"end"},xl=new Cs,Qd=new Un,ex=Math.cos(70*yl.DEG2RAD),bl=class extends vi{constructor(e,t){super(),this.object=e,this.domElement=t,this.domElement.style.touchAction="none",this.enabled=!0,this.target=new x,this.cursor=new x,this.minDistance=0,this.maxDistance=1/0,this.minZoom=0,this.maxZoom=1/0,this.minTargetRadius=0,this.maxTargetRadius=1/0,this.minPolarAngle=0,this.maxPolarAngle=Math.PI,this.minAzimuthAngle=-1/0,this.maxAzimuthAngle=1/0,this.enableDamping=!1,this.dampingFactor=.05,this.enableZoom=!0,this.zoomSpeed=1,this.enableRotate=!0,this.rotateSpeed=1,this.enablePan=!0,this.panSpeed=1,this.screenSpacePanning=!0,this.keyPanSpeed=7,this.zoomToCursor=!1,this.autoRotate=!1,this.autoRotateSpeed=2,this.keys={LEFT:"ArrowLeft",UP:"ArrowUp",RIGHT:"ArrowRight",BOTTOM:"ArrowDown"},this.mouseButtons={LEFT:Os.ROTATE,MIDDLE:Os.DOLLY,RIGHT:Os.PAN},this.touches={ONE:Fs.ROTATE,TWO:Fs.DOLLY_PAN},this.target0=this.target.clone(),this.position0=this.object.position.clone(),this.zoom0=this.object.zoom,this._domElementKeyEvents=null,this.getPolarAngle=function(){return a.phi},this.getAzimuthalAngle=function(){return a.theta},this.getDistance=function(){return this.object.position.distanceTo(this.target)},this.listenToKeyEvents=function(N){N.addEventListener("keydown",re),this._domElementKeyEvents=N},this.stopListenToKeyEvents=function(){this._domElementKeyEvents.removeEventListener("keydown",re),this._domElementKeyEvents=null},this.saveState=function(){i.target0.copy(i.target),i.position0.copy(i.object.position),i.zoom0=i.object.zoom},this.reset=function(){i.target.copy(i.target0),i.object.position.copy(i.position0),i.object.zoom=i.zoom0,i.object.updateProjectionMatrix(),i.dispatchEvent($d),i.update(),r=s.NONE},this.update=function(){let N=new x,he=new ln().setFromUnitVectors(e.up,new x(0,1,0)),be=he.clone().invert(),me=new x,Ne=new ln,lt=new x,ft=2*Math.PI;return function(xe=null){let k=i.object.position;N.copy(k).sub(i.target),N.applyQuaternion(he),a.setFromVector3(N),i.autoRotate&&r===s.NONE&&P(M(xe)),i.enableDamping?(a.theta+=l.theta*i.dampingFactor,a.phi+=l.phi*i.dampingFactor):(a.theta+=l.theta,a.phi+=l.phi);let _e=i.minAzimuthAngle,ve=i.maxAzimuthAngle;isFinite(_e)&&isFinite(ve)&&(_e<-Math.PI?_e+=ft:_e>Math.PI&&(_e-=ft),ve<-Math.PI?ve+=ft:ve>Math.PI&&(ve-=ft),_e<=ve?a.theta=Math.max(_e,Math.min(ve,a.theta)):a.theta=a.theta>(_e+ve)/2?Math.max(_e,a.theta):Math.min(ve,a.theta)),a.phi=Math.max(i.minPolarAngle,Math.min(i.maxPolarAngle,a.phi)),a.makeSafe(),i.enableDamping===!0?i.target.addScaledVector(h,i.dampingFactor):i.target.add(h),i.target.sub(i.cursor),i.target.clampLength(i.minTargetRadius,i.maxTargetRadius),i.target.add(i.cursor),i.zoomToCursor&&I||i.object.isOrthographicCamera?a.radius=$(a.radius):a.radius=$(a.radius*c),N.setFromSpherical(a),N.applyQuaternion(be),k.copy(i.target).add(N),i.object.lookAt(i.target),i.enableDamping===!0?(l.theta*=1-i.dampingFactor,l.phi*=1-i.dampingFactor,h.multiplyScalar(1-i.dampingFactor)):(l.set(0,0,0),h.set(0,0,0));let ke=!1;if(i.zoomToCursor&&I){let ze=null;if(i.object.isPerspectiveCamera){let pt=N.length();ze=$(pt*c);let yt=pt-ze;i.object.position.addScaledVector(E,yt),i.object.updateMatrixWorld()}else if(i.object.isOrthographicCamera){let pt=new x(L.x,L.y,0);pt.unproject(i.object),i.object.zoom=Math.max(i.minZoom,Math.min(i.maxZoom,i.object.zoom/c)),i.object.updateProjectionMatrix(),ke=!0;let yt=new x(L.x,L.y,0);yt.unproject(i.object),i.object.position.sub(yt).add(pt),i.object.updateMatrixWorld(),ze=N.length()}else console.warn("WARNING: OrbitControls.js encountered an unknown camera type - zoom to cursor disabled."),i.zoomToCursor=!1;ze!==null&&(this.screenSpacePanning?i.target.set(0,0,-1).transformDirection(i.object.matrix).multiplyScalar(ze).add(i.object.position):(xl.origin.copy(i.object.position),xl.direction.set(0,0,-1).transformDirection(i.object.matrix),Math.abs(i.object.up.dot(xl.direction))<ex?e.lookAt(i.target):(Qd.setFromNormalAndCoplanarPoint(i.object.up,i.target),xl.intersectPlane(Qd,i.target))))}else i.object.isOrthographicCamera&&(i.object.zoom=Math.max(i.minZoom,Math.min(i.maxZoom,i.object.zoom/c)),i.object.updateProjectionMatrix(),ke=!0);return c=1,I=!1,ke||me.distanceToSquared(i.object.position)>o||8*(1-Ne.dot(i.object.quaternion))>o||lt.distanceToSquared(i.target)>0?(i.dispatchEvent($d),me.copy(i.object.position),Ne.copy(i.object.quaternion),lt.copy(i.target),!0):!1}}(),this.dispose=function(){i.domElement.removeEventListener("contextmenu",Ce),i.domElement.removeEventListener("pointerdown",we),i.domElement.removeEventListener("pointercancel",S),i.domElement.removeEventListener("wheel",le),i.domElement.removeEventListener("pointermove",R),i.domElement.removeEventListener("pointerup",S),i._domElementKeyEvents!==null&&(i._domElementKeyEvents.removeEventListener("keydown",re),i._domElementKeyEvents=null)};let i=this,s={NONE:-1,ROTATE:0,DOLLY:1,PAN:2,TOUCH_ROTATE:3,TOUCH_PAN:4,TOUCH_DOLLY_PAN:5,TOUCH_DOLLY_ROTATE:6},r=s.NONE,o=1e-6,a=new ri,l=new ri,c=1,h=new x,f=new j,u=new j,d=new j,g=new j,_=new j,p=new j,m=new j,b=new j,y=new j,E=new x,L=new j,I=!1,w=[],D={};function M(N){return N!==null?2*Math.PI/60*i.autoRotateSpeed*N:2*Math.PI/60/60*i.autoRotateSpeed}function v(N){let he=Math.abs(N)/(100*(window.devicePixelRatio|0));return Math.pow(.95,i.zoomSpeed*he)}function P(N){l.theta-=N}function z(N){l.phi-=N}let W=function(){let N=new x;return function(be,me){N.setFromMatrixColumn(me,0),N.multiplyScalar(-be),h.add(N)}}(),A=function(){let N=new x;return function(be,me){i.screenSpacePanning===!0?N.setFromMatrixColumn(me,1):(N.setFromMatrixColumn(me,0),N.crossVectors(i.object.up,N)),N.multiplyScalar(be),h.add(N)}}(),B=function(){let N=new x;return function(be,me){let Ne=i.domElement;if(i.object.isPerspectiveCamera){let lt=i.object.position;N.copy(lt).sub(i.target);let ft=N.length();ft*=Math.tan(i.object.fov/2*Math.PI/180),W(2*be*ft/Ne.clientHeight,i.object.matrix),A(2*me*ft/Ne.clientHeight,i.object.matrix)}else i.object.isOrthographicCamera?(W(be*(i.object.right-i.object.left)/i.object.zoom/Ne.clientWidth,i.object.matrix),A(me*(i.object.top-i.object.bottom)/i.object.zoom/Ne.clientHeight,i.object.matrix)):(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - pan disabled."),i.enablePan=!1)}}();function H(N){i.object.isPerspectiveCamera||i.object.isOrthographicCamera?c/=N:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),i.enableZoom=!1)}function Y(N){i.object.isPerspectiveCamera||i.object.isOrthographicCamera?c*=N:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),i.enableZoom=!1)}function Q(N,he){if(!i.zoomToCursor)return;I=!0;let be=i.domElement.getBoundingClientRect(),me=N-be.left,Ne=he-be.top,lt=be.width,ft=be.height;L.x=me/lt*2-1,L.y=-(Ne/ft)*2+1,E.set(L.x,L.y,1).unproject(i.object).sub(i.object.position).normalize()}function $(N){return Math.max(i.minDistance,Math.min(i.maxDistance,N))}function se(N){f.set(N.clientX,N.clientY)}function oe(N){Q(N.clientX,N.clientX),m.set(N.clientX,N.clientY)}function pe(N){g.set(N.clientX,N.clientY)}function q(N){u.set(N.clientX,N.clientY),d.subVectors(u,f).multiplyScalar(i.rotateSpeed);let he=i.domElement;P(2*Math.PI*d.x/he.clientHeight),z(2*Math.PI*d.y/he.clientHeight),f.copy(u),i.update()}function ne(N){b.set(N.clientX,N.clientY),y.subVectors(b,m),y.y>0?H(v(y.y)):y.y<0&&Y(v(y.y)),m.copy(b),i.update()}function Me(N){_.set(N.clientX,N.clientY),p.subVectors(_,g).multiplyScalar(i.panSpeed),B(p.x,p.y),g.copy(_),i.update()}function Re(N){Q(N.clientX,N.clientY),N.deltaY<0?Y(v(N.deltaY)):N.deltaY>0&&H(v(N.deltaY)),i.update()}function Ae(N){let he=!1;switch(N.code){case i.keys.UP:N.ctrlKey||N.metaKey||N.shiftKey?z(2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):B(0,i.keyPanSpeed),he=!0;break;case i.keys.BOTTOM:N.ctrlKey||N.metaKey||N.shiftKey?z(-2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):B(0,-i.keyPanSpeed),he=!0;break;case i.keys.LEFT:N.ctrlKey||N.metaKey||N.shiftKey?P(2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):B(i.keyPanSpeed,0),he=!0;break;case i.keys.RIGHT:N.ctrlKey||N.metaKey||N.shiftKey?P(-2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):B(-i.keyPanSpeed,0),he=!0;break}he&&(N.preventDefault(),i.update())}function Be(N){if(w.length===1)f.set(N.pageX,N.pageY);else{let he=at(N),be=.5*(N.pageX+he.x),me=.5*(N.pageY+he.y);f.set(be,me)}}function Xe(N){if(w.length===1)g.set(N.pageX,N.pageY);else{let he=at(N),be=.5*(N.pageX+he.x),me=.5*(N.pageY+he.y);g.set(be,me)}}function Le(N){let he=at(N),be=N.pageX-he.x,me=N.pageY-he.y,Ne=Math.sqrt(be*be+me*me);m.set(0,Ne)}function qe(N){i.enableZoom&&Le(N),i.enablePan&&Xe(N)}function O(N){i.enableZoom&&Le(N),i.enableRotate&&Be(N)}function ye(N){if(w.length==1)u.set(N.pageX,N.pageY);else{let be=at(N),me=.5*(N.pageX+be.x),Ne=.5*(N.pageY+be.y);u.set(me,Ne)}d.subVectors(u,f).multiplyScalar(i.rotateSpeed);let he=i.domElement;P(2*Math.PI*d.x/he.clientHeight),z(2*Math.PI*d.y/he.clientHeight),f.copy(u)}function ee(N){if(w.length===1)_.set(N.pageX,N.pageY);else{let he=at(N),be=.5*(N.pageX+he.x),me=.5*(N.pageY+he.y);_.set(be,me)}p.subVectors(_,g).multiplyScalar(i.panSpeed),B(p.x,p.y),g.copy(_)}function de(N){let he=at(N),be=N.pageX-he.x,me=N.pageY-he.y,Ne=Math.sqrt(be*be+me*me);b.set(0,Ne),y.set(0,Math.pow(b.y/m.y,i.zoomSpeed)),H(y.y),m.copy(b);let lt=(N.pageX+he.x)*.5,ft=(N.pageY+he.y)*.5;Q(lt,ft)}function te(N){i.enableZoom&&de(N),i.enablePan&&ee(N)}function Ue(N){i.enableZoom&&de(N),i.enableRotate&&ye(N)}function we(N){i.enabled!==!1&&(w.length===0&&(i.domElement.setPointerCapture(N.pointerId),i.domElement.addEventListener("pointermove",R),i.domElement.addEventListener("pointerup",S)),Fe(N),N.pointerType==="touch"?Ie(N):G(N))}function R(N){i.enabled!==!1&&(N.pointerType==="touch"?Se(N):ue(N))}function S(N){Je(N),w.length===0&&(i.domElement.releasePointerCapture(N.pointerId),i.domElement.removeEventListener("pointermove",R),i.domElement.removeEventListener("pointerup",S)),i.dispatchEvent(jd),r=s.NONE}function G(N){let he;switch(N.button){case 0:he=i.mouseButtons.LEFT;break;case 1:he=i.mouseButtons.MIDDLE;break;case 2:he=i.mouseButtons.RIGHT;break;default:he=-1}switch(he){case Os.DOLLY:if(i.enableZoom===!1)return;oe(N),r=s.DOLLY;break;case Os.ROTATE:if(N.ctrlKey||N.metaKey||N.shiftKey){if(i.enablePan===!1)return;pe(N),r=s.PAN}else{if(i.enableRotate===!1)return;se(N),r=s.ROTATE}break;case Os.PAN:if(N.ctrlKey||N.metaKey||N.shiftKey){if(i.enableRotate===!1)return;se(N),r=s.ROTATE}else{if(i.enablePan===!1)return;pe(N),r=s.PAN}break;default:r=s.NONE}r!==s.NONE&&i.dispatchEvent(Yh)}function ue(N){switch(r){case s.ROTATE:if(i.enableRotate===!1)return;q(N);break;case s.DOLLY:if(i.enableZoom===!1)return;ne(N);break;case s.PAN:if(i.enablePan===!1)return;Me(N);break}}function le(N){i.enabled===!1||i.enableZoom===!1||r!==s.NONE||(N.preventDefault(),i.dispatchEvent(Yh),Re(N),i.dispatchEvent(jd))}function re(N){i.enabled===!1||i.enablePan===!1||Ae(N)}function Ie(N){switch(ce(N),w.length){case 1:switch(i.touches.ONE){case Fs.ROTATE:if(i.enableRotate===!1)return;Be(N),r=s.TOUCH_ROTATE;break;case Fs.PAN:if(i.enablePan===!1)return;Xe(N),r=s.TOUCH_PAN;break;default:r=s.NONE}break;case 2:switch(i.touches.TWO){case Fs.DOLLY_PAN:if(i.enableZoom===!1&&i.enablePan===!1)return;qe(N),r=s.TOUCH_DOLLY_PAN;break;case Fs.DOLLY_ROTATE:if(i.enableZoom===!1&&i.enableRotate===!1)return;O(N),r=s.TOUCH_DOLLY_ROTATE;break;default:r=s.NONE}break;default:r=s.NONE}r!==s.NONE&&i.dispatchEvent(Yh)}function Se(N){switch(ce(N),r){case s.TOUCH_ROTATE:if(i.enableRotate===!1)return;ye(N),i.update();break;case s.TOUCH_PAN:if(i.enablePan===!1)return;ee(N),i.update();break;case s.TOUCH_DOLLY_PAN:if(i.enableZoom===!1&&i.enablePan===!1)return;te(N),i.update();break;case s.TOUCH_DOLLY_ROTATE:if(i.enableZoom===!1&&i.enableRotate===!1)return;Ue(N),i.update();break;default:r=s.NONE}}function Ce(N){i.enabled!==!1&&N.preventDefault()}function Fe(N){w.push(N.pointerId)}function Je(N){delete D[N.pointerId];for(let he=0;he<w.length;he++)if(w[he]==N.pointerId){w.splice(he,1);return}}function ce(N){let he=D[N.pointerId];he===void 0&&(he=new j,D[N.pointerId]=he),he.set(N.pageX,N.pageY)}function at(N){let he=N.pointerId===w[0]?w[1]:w[0];return D[he]}i.domElement.addEventListener("contextmenu",Ce),i.domElement.addEventListener("pointerdown",we),i.domElement.addEventListener("pointercancel",S),i.domElement.addEventListener("wheel",le,{passive:!1}),this.update()}};var Do=new x;function Yn(n,e,t,i,s,r){let o=2*Math.PI*s/4,a=Math.max(r-2*s,0),l=Math.PI/4;Do.copy(e),Do[i]=0,Do.normalize();let c=.5*o/(o+a),h=1-Do.angleTo(n)/l;return Math.sign(Do[t])===1?h*c:a/(o+a)+c+c*(1-h)}var Ze=class extends Wn{constructor(e=1,t=1,i=1,s=2,r=.1){if(s=s*2+1,r=Math.min(e/2,t/2,i/2,r),super(1,1,1,s,s,s),s===1)return;let o=this.toNonIndexed();this.index=null,this.attributes.position=o.attributes.position,this.attributes.normal=o.attributes.normal,this.attributes.uv=o.attributes.uv;let a=new x,l=new x,c=new x(e,t,i).divideScalar(2).subScalar(r),h=this.attributes.position.array,f=this.attributes.normal.array,u=this.attributes.uv.array,d=h.length/6,g=new x,_=.5/s;for(let p=0,m=0;p<h.length;p+=3,m+=2)switch(a.fromArray(h,p),l.copy(a),l.x-=Math.sign(l.x)*_,l.y-=Math.sign(l.y)*_,l.z-=Math.sign(l.z)*_,l.normalize(),h[p+0]=c.x*Math.sign(a.x)+l.x*r,h[p+1]=c.y*Math.sign(a.y)+l.y*r,h[p+2]=c.z*Math.sign(a.z)+l.z*r,f[p+0]=l.x,f[p+1]=l.y,f[p+2]=l.z,Math.floor(p/d)){case 0:g.set(1,0,0),u[m+0]=Yn(g,l,"z","y",r,i),u[m+1]=1-Yn(g,l,"y","z",r,t);break;case 1:g.set(-1,0,0),u[m+0]=1-Yn(g,l,"z","y",r,i),u[m+1]=1-Yn(g,l,"y","z",r,t);break;case 2:g.set(0,1,0),u[m+0]=1-Yn(g,l,"x","z",r,e),u[m+1]=Yn(g,l,"z","x",r,i);break;case 3:g.set(0,-1,0),u[m+0]=1-Yn(g,l,"x","z",r,e),u[m+1]=1-Yn(g,l,"z","x",r,i);break;case 4:g.set(0,0,1),u[m+0]=1-Yn(g,l,"x","y",r,e),u[m+1]=1-Yn(g,l,"y","x",r,t);break;case 5:g.set(0,0,-1),u[m+0]=Yn(g,l,"x","y",r,e),u[m+1]=1-Yn(g,l,"y","x",r,t);break}}};var Ml=class extends Tr{constructor(e=null){super();let t=new Wn;t.deleteAttribute("uv");let i=new qn({side:Zt}),s=new qn,r=5;e!==null&&e._useLegacyLights===!1&&(r=900);let o=new zs(16777215,r,28,2);o.position.set(.418,16.199,.3),this.add(o);let a=new tt(t,i);a.position.set(-.757,13.219,.717),a.scale.set(31.713,28.305,28.591),this.add(a);let l=new tt(t,s);l.position.set(-10.906,2.009,1.846),l.rotation.set(0,-.195,0),l.scale.set(2.328,7.905,4.651),this.add(l);let c=new tt(t,s);c.position.set(-5.607,-.754,-.758),c.rotation.set(0,.994,0),c.scale.set(1.97,1.534,3.955),this.add(c);let h=new tt(t,s);h.position.set(6.167,.857,7.803),h.rotation.set(0,.561,0),h.scale.set(3.927,6.285,3.687),this.add(h);let f=new tt(t,s);f.position.set(-2.017,.018,6.124),f.rotation.set(0,.333,0),f.scale.set(2.002,4.566,2.064),this.add(f);let u=new tt(t,s);u.position.set(2.291,-.756,-2.621),u.rotation.set(0,-.286,0),u.scale.set(1.546,1.552,1.496),this.add(u);let d=new tt(t,s);d.position.set(-2.193,-.369,-5.547),d.rotation.set(0,.516,0),d.scale.set(3.875,3.487,2.986),this.add(d);let g=new tt(t,Ir(50));g.position.set(-16.116,14.37,8.208),g.scale.set(.1,2.428,2.739),this.add(g);let _=new tt(t,Ir(50));_.position.set(-16.109,18.021,-8.207),_.scale.set(.1,2.425,2.751),this.add(_);let p=new tt(t,Ir(17));p.position.set(14.904,12.198,-1.832),p.scale.set(.15,4.265,6.331),this.add(p);let m=new tt(t,Ir(43));m.position.set(-.462,8.89,14.52),m.scale.set(4.38,5.441,.088),this.add(m);let b=new tt(t,Ir(20));b.position.set(3.235,11.486,-12.541),b.scale.set(2.5,2,.1),this.add(b);let y=new tt(t,Ir(100));y.position.set(0,20,0),y.scale.set(1,.1,1),this.add(y)}dispose(){let e=new Set;this.traverse(t=>{t.isMesh&&(e.add(t.geometry),e.add(t.material))});for(let t of e)t.dispose()}};function Ir(n){let e=new qt;return e.color.setScalar(n),e}var El={name:"CopyShader",uniforms:{tDiffuse:{value:null},opacity:{value:1}},vertexShader:`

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


		}`};var zn=class{constructor(){this.isPass=!0,this.enabled=!0,this.needsSwap=!0,this.clear=!1,this.renderToScreen=!1}setSize(){}render(){console.error("THREE.Pass: .render() must be implemented in derived pass.")}dispose(){}},tx=new Er(-1,1,1,-1,0,1),Zh=class extends Lt{constructor(){super(),this.setAttribute("position",new je([-1,3,0,-1,-1,0,3,-1,0],3)),this.setAttribute("uv",new je([0,2,0,0,2,0],2))}},nx=new Zh,as=class{constructor(e){this._mesh=new tt(nx,e)}dispose(){this._mesh.geometry.dispose()}render(e){e.render(this._mesh,tx)}get material(){return this._mesh.material}set material(e){this._mesh.material=e}};var Lr=class extends zn{constructor(e,t){super(),this.textureID=t!==void 0?t:"tDiffuse",e instanceof Yt?(this.uniforms=e.uniforms,this.material=e):e&&(this.uniforms=os.clone(e.uniforms),this.material=new Yt({name:e.name!==void 0?e.name:"unspecified",defines:Object.assign({},e.defines),uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader})),this.fsQuad=new as(this.material)}render(e,t,i){this.uniforms[this.textureID]&&(this.uniforms[this.textureID].value=i.texture),this.fsQuad.material=this.material,this.renderToScreen?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this.fsQuad.render(e))}dispose(){this.material.dispose(),this.fsQuad.dispose()}};var Uo=class extends zn{constructor(e,t){super(),this.scene=e,this.camera=t,this.clear=!0,this.needsSwap=!1,this.inverse=!1}render(e,t,i){let s=e.getContext(),r=e.state;r.buffers.color.setMask(!1),r.buffers.depth.setMask(!1),r.buffers.color.setLocked(!0),r.buffers.depth.setLocked(!0);let o,a;this.inverse?(o=0,a=1):(o=1,a=0),r.buffers.stencil.setTest(!0),r.buffers.stencil.setOp(s.REPLACE,s.REPLACE,s.REPLACE),r.buffers.stencil.setFunc(s.ALWAYS,o,4294967295),r.buffers.stencil.setClear(a),r.buffers.stencil.setLocked(!0),e.setRenderTarget(i),this.clear&&e.clear(),e.render(this.scene,this.camera),e.setRenderTarget(t),this.clear&&e.clear(),e.render(this.scene,this.camera),r.buffers.color.setLocked(!1),r.buffers.depth.setLocked(!1),r.buffers.color.setMask(!0),r.buffers.depth.setMask(!0),r.buffers.stencil.setLocked(!1),r.buffers.stencil.setFunc(s.EQUAL,1,4294967295),r.buffers.stencil.setOp(s.KEEP,s.KEEP,s.KEEP),r.buffers.stencil.setLocked(!0)}},Sl=class extends zn{constructor(){super(),this.needsSwap=!1}render(e){e.state.buffers.stencil.setLocked(!1),e.state.buffers.stencil.setTest(!1)}};var No=class{constructor(e,t){if(this.renderer=e,this._pixelRatio=e.getPixelRatio(),t===void 0){let i=e.getSize(new j);this._width=i.width,this._height=i.height,t=new an(this._width*this._pixelRatio,this._height*this._pixelRatio,{type:Nn}),t.texture.name="EffectComposer.rt1"}else this._width=t.width,this._height=t.height;this.renderTarget1=t,this.renderTarget2=t.clone(),this.renderTarget2.texture.name="EffectComposer.rt2",this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2,this.renderToScreen=!0,this.passes=[],this.copyPass=new Lr(El),this.copyPass.material.blending=mi,this.clock=new dl}swapBuffers(){let e=this.readBuffer;this.readBuffer=this.writeBuffer,this.writeBuffer=e}addPass(e){this.passes.push(e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}insertPass(e,t){this.passes.splice(t,0,e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}removePass(e){let t=this.passes.indexOf(e);t!==-1&&this.passes.splice(t,1)}isLastEnabledPass(e){for(let t=e+1;t<this.passes.length;t++)if(this.passes[t].enabled)return!1;return!0}render(e){e===void 0&&(e=this.clock.getDelta());let t=this.renderer.getRenderTarget(),i=!1;for(let s=0,r=this.passes.length;s<r;s++){let o=this.passes[s];if(o.enabled!==!1){if(o.renderToScreen=this.renderToScreen&&this.isLastEnabledPass(s),o.render(this.renderer,this.writeBuffer,this.readBuffer,e,i),o.needsSwap){if(i){let a=this.renderer.getContext(),l=this.renderer.state.buffers.stencil;l.setFunc(a.NOTEQUAL,1,4294967295),this.copyPass.render(this.renderer,this.writeBuffer,this.readBuffer,e),l.setFunc(a.EQUAL,1,4294967295)}this.swapBuffers()}Uo!==void 0&&(o instanceof Uo?i=!0:o instanceof Sl&&(i=!1))}}this.renderer.setRenderTarget(t)}reset(e){if(e===void 0){let t=this.renderer.getSize(new j);this._pixelRatio=this.renderer.getPixelRatio(),this._width=t.width,this._height=t.height,e=this.renderTarget1.clone(),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.renderTarget1=e,this.renderTarget2=e.clone(),this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2}setSize(e,t){this._width=e,this._height=t;let i=this._width*this._pixelRatio,s=this._height*this._pixelRatio;this.renderTarget1.setSize(i,s),this.renderTarget2.setSize(i,s);for(let r=0;r<this.passes.length;r++)this.passes[r].setSize(i,s)}setPixelRatio(e){this._pixelRatio=e,this.setSize(this._width,this._height)}dispose(){this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.copyPass.dispose()}};var zo=class extends zn{constructor(e,t,i=null,s=null,r=null){super(),this.scene=e,this.camera=t,this.overrideMaterial=i,this.clearColor=s,this.clearAlpha=r,this.clear=!0,this.clearDepth=!1,this.needsSwap=!1,this._oldClearColor=new ge}render(e,t,i){let s=e.autoClear;e.autoClear=!1;let r,o;this.overrideMaterial!==null&&(o=this.scene.overrideMaterial,this.scene.overrideMaterial=this.overrideMaterial),this.clearColor!==null&&(e.getClearColor(this._oldClearColor),e.setClearColor(this.clearColor)),this.clearAlpha!==null&&(r=e.getClearAlpha(),e.setClearAlpha(this.clearAlpha)),this.clearDepth==!0&&e.clearDepth(),e.setRenderTarget(this.renderToScreen?null:i),this.clear===!0&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),e.render(this.scene,this.camera),this.clearColor!==null&&e.setClearColor(this._oldClearColor),this.clearAlpha!==null&&e.setClearAlpha(r),this.overrideMaterial!==null&&(this.scene.overrideMaterial=o),e.autoClear=s}};var ep={name:"LuminosityHighPassShader",shaderID:"luminosityHighPass",uniforms:{tDiffuse:{value:null},luminosityThreshold:{value:1},smoothWidth:{value:1},defaultColor:{value:new ge(0)},defaultOpacity:{value:0}},vertexShader:`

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

		}`};var Dr=class n extends zn{constructor(e,t,i,s){super(),this.strength=t!==void 0?t:1,this.radius=i,this.threshold=s,this.resolution=e!==void 0?new j(e.x,e.y):new j(256,256),this.clearColor=new ge(0,0,0),this.renderTargetsHorizontal=[],this.renderTargetsVertical=[],this.nMips=5;let r=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);this.renderTargetBright=new an(r,o,{type:Nn}),this.renderTargetBright.texture.name="UnrealBloomPass.bright",this.renderTargetBright.texture.generateMipmaps=!1;for(let f=0;f<this.nMips;f++){let u=new an(r,o,{type:Nn});u.texture.name="UnrealBloomPass.h"+f,u.texture.generateMipmaps=!1,this.renderTargetsHorizontal.push(u);let d=new an(r,o,{type:Nn});d.texture.name="UnrealBloomPass.v"+f,d.texture.generateMipmaps=!1,this.renderTargetsVertical.push(d),r=Math.round(r/2),o=Math.round(o/2)}let a=ep;this.highPassUniforms=os.clone(a.uniforms),this.highPassUniforms.luminosityThreshold.value=s,this.highPassUniforms.smoothWidth.value=.01,this.materialHighPassFilter=new Yt({uniforms:this.highPassUniforms,vertexShader:a.vertexShader,fragmentShader:a.fragmentShader}),this.separableBlurMaterials=[];let l=[3,5,7,9,11];r=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);for(let f=0;f<this.nMips;f++)this.separableBlurMaterials.push(this.getSeperableBlurMaterial(l[f])),this.separableBlurMaterials[f].uniforms.invSize.value=new j(1/r,1/o),r=Math.round(r/2),o=Math.round(o/2);this.compositeMaterial=this.getCompositeMaterial(this.nMips),this.compositeMaterial.uniforms.blurTexture1.value=this.renderTargetsVertical[0].texture,this.compositeMaterial.uniforms.blurTexture2.value=this.renderTargetsVertical[1].texture,this.compositeMaterial.uniforms.blurTexture3.value=this.renderTargetsVertical[2].texture,this.compositeMaterial.uniforms.blurTexture4.value=this.renderTargetsVertical[3].texture,this.compositeMaterial.uniforms.blurTexture5.value=this.renderTargetsVertical[4].texture,this.compositeMaterial.uniforms.bloomStrength.value=t,this.compositeMaterial.uniforms.bloomRadius.value=.1;let c=[1,.8,.6,.4,.2];this.compositeMaterial.uniforms.bloomFactors.value=c,this.bloomTintColors=[new x(1,1,1),new x(1,1,1),new x(1,1,1),new x(1,1,1),new x(1,1,1)],this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors;let h=El;this.copyUniforms=os.clone(h.uniforms),this.blendMaterial=new Yt({uniforms:this.copyUniforms,vertexShader:h.vertexShader,fragmentShader:h.fragmentShader,blending:_i,depthTest:!1,depthWrite:!1,transparent:!0}),this.enabled=!0,this.needsSwap=!1,this._oldClearColor=new ge,this.oldClearAlpha=1,this.basic=new qt,this.fsQuad=new as(null)}dispose(){for(let e=0;e<this.renderTargetsHorizontal.length;e++)this.renderTargetsHorizontal[e].dispose();for(let e=0;e<this.renderTargetsVertical.length;e++)this.renderTargetsVertical[e].dispose();this.renderTargetBright.dispose();for(let e=0;e<this.separableBlurMaterials.length;e++)this.separableBlurMaterials[e].dispose();this.compositeMaterial.dispose(),this.blendMaterial.dispose(),this.basic.dispose(),this.fsQuad.dispose()}setSize(e,t){let i=Math.round(e/2),s=Math.round(t/2);this.renderTargetBright.setSize(i,s);for(let r=0;r<this.nMips;r++)this.renderTargetsHorizontal[r].setSize(i,s),this.renderTargetsVertical[r].setSize(i,s),this.separableBlurMaterials[r].uniforms.invSize.value=new j(1/i,1/s),i=Math.round(i/2),s=Math.round(s/2)}render(e,t,i,s,r){e.getClearColor(this._oldClearColor),this.oldClearAlpha=e.getClearAlpha();let o=e.autoClear;e.autoClear=!1,e.setClearColor(this.clearColor,0),r&&e.state.buffers.stencil.setTest(!1),this.renderToScreen&&(this.fsQuad.material=this.basic,this.basic.map=i.texture,e.setRenderTarget(null),e.clear(),this.fsQuad.render(e)),this.highPassUniforms.tDiffuse.value=i.texture,this.highPassUniforms.luminosityThreshold.value=this.threshold,this.fsQuad.material=this.materialHighPassFilter,e.setRenderTarget(this.renderTargetBright),e.clear(),this.fsQuad.render(e);let a=this.renderTargetBright;for(let l=0;l<this.nMips;l++)this.fsQuad.material=this.separableBlurMaterials[l],this.separableBlurMaterials[l].uniforms.colorTexture.value=a.texture,this.separableBlurMaterials[l].uniforms.direction.value=n.BlurDirectionX,e.setRenderTarget(this.renderTargetsHorizontal[l]),e.clear(),this.fsQuad.render(e),this.separableBlurMaterials[l].uniforms.colorTexture.value=this.renderTargetsHorizontal[l].texture,this.separableBlurMaterials[l].uniforms.direction.value=n.BlurDirectionY,e.setRenderTarget(this.renderTargetsVertical[l]),e.clear(),this.fsQuad.render(e),a=this.renderTargetsVertical[l];this.fsQuad.material=this.compositeMaterial,this.compositeMaterial.uniforms.bloomStrength.value=this.strength,this.compositeMaterial.uniforms.bloomRadius.value=this.radius,this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,e.setRenderTarget(this.renderTargetsHorizontal[0]),e.clear(),this.fsQuad.render(e),this.fsQuad.material=this.blendMaterial,this.copyUniforms.tDiffuse.value=this.renderTargetsHorizontal[0].texture,r&&e.state.buffers.stencil.setTest(!0),this.renderToScreen?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(i),this.fsQuad.render(e)),e.setClearColor(this._oldClearColor,this.oldClearAlpha),e.autoClear=o}getSeperableBlurMaterial(e){let t=[];for(let i=0;i<e;i++)t.push(.39894*Math.exp(-.5*i*i/(e*e))/e);return new Yt({defines:{KERNEL_RADIUS:e},uniforms:{colorTexture:{value:null},invSize:{value:new j(.5,.5)},direction:{value:new j(.5,.5)},gaussianCoefficients:{value:t}},vertexShader:`varying vec2 vUv;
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
				}`})}getCompositeMaterial(e){return new Yt({defines:{NUM_MIPS:e},uniforms:{blurTexture1:{value:null},blurTexture2:{value:null},blurTexture3:{value:null},blurTexture4:{value:null},blurTexture5:{value:null},bloomStrength:{value:1},bloomFactors:{value:null},bloomTintColors:{value:null},bloomRadius:{value:0}},vertexShader:`varying vec2 vUv;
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
				}`})}};Dr.BlurDirectionX=new j(1,0);Dr.BlurDirectionY=new j(0,1);var tp={name:"OutputShader",uniforms:{tDiffuse:{value:null},toneMappingExposure:{value:1}},vertexShader:`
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

		}`};var Tl=class extends zn{constructor(){super();let e=tp;this.uniforms=os.clone(e.uniforms),this.material=new hl({name:e.name,uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader}),this.fsQuad=new as(this.material),this._outputColorSpace=null,this._toneMapping=null}render(e,t,i){this.uniforms.tDiffuse.value=i.texture,this.uniforms.toneMappingExposure.value=e.toneMappingExposure,(this._outputColorSpace!==e.outputColorSpace||this._toneMapping!==e.toneMapping)&&(this._outputColorSpace=e.outputColorSpace,this._toneMapping=e.toneMapping,this.material.defines={},vt.getTransfer(this._outputColorSpace)===Ct&&(this.material.defines.SRGB_TRANSFER=""),this._toneMapping===zh?this.material.defines.LINEAR_TONE_MAPPING="":this._toneMapping===Oh?this.material.defines.REINHARD_TONE_MAPPING="":this._toneMapping===Fh?this.material.defines.CINEON_TONE_MAPPING="":this._toneMapping===Lo?this.material.defines.ACES_FILMIC_TONE_MAPPING="":this._toneMapping===kh&&(this.material.defines.AGX_TONE_MAPPING=""),this.material.needsUpdate=!0),this.renderToScreen===!0?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this.fsQuad.render(e))}dispose(){this.material.dispose(),this.fsQuad.dispose()}};window.__stashBooted=!0;var Cp=n=>document.querySelector(n),ms=(n,e)=>{let t={type:n,...e||{}};try{window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(t))}catch{}try{typeof window.onStashEvent=="function"&&window.onStashEvent(t)}catch{}};var Pt=(n,e,t)=>Math.max(e,Math.min(t,n)),Gt=(n,e,t)=>n+(e-n)*t,At=(n,e,t,i)=>Gt(n,e,1-Math.exp(-t*i)),fe=(n,e)=>n+Math.random()*(e-n),Il=n=>n[Math.floor(Math.random()*n.length)],ds=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches,Ol=[{id:"cloud",name:"Cloud",shell:"#eef2f7",shade:"#c3ccd9",price:0},{id:"mint",name:"Mint",shell:"#c6f6dd",shade:"#7fd6ad",price:0},{id:"peach",name:"Peach",shell:"#fed7aa",shade:"#f0a46a",price:0},{id:"blush",name:"Blush",shell:"#fbcfe8",shade:"#e79cc4",price:0},{id:"lilac",name:"Lilac",shell:"#ddd6fe",shade:"#a99bf0",price:0},{id:"sky",name:"Sky",shell:"#bae6fd",shade:"#7cc4ec",price:0},{id:"lemon",name:"Lemon",shell:"#fef08a",shade:"#dcc548",price:0},{id:"coral",name:"Coral",shell:"#fecaca",shade:"#ee8f8f",price:0},{id:"graphite",name:"Graphite",shell:"#64748b",shade:"#3f4b5e",price:120},{id:"cherry",name:"Cherry",shell:"#fb7185",shade:"#be123c",price:150},{id:"ocean",name:"Ocean",shell:"#60a5fa",shade:"#1d4ed8",price:150},{id:"gold",name:"Gold",shell:"#fcd34d",shade:"#c08a0c",price:250,metal:!0},{id:"black",name:"Black",shell:"#23272f",shade:"#121419",price:150,gloss:!0}],qr=[{id:"green",name:"Green",hex:"#34d399",price:0},{id:"blue",name:"Blue",hex:"#60a5fa",price:0},{id:"pink",name:"Pink",hex:"#f472b6",price:0},{id:"white",name:"White",hex:"#f1f5f9",price:0},{id:"teal",name:"Teal",hex:"#2dd4bf",price:60},{id:"cyan",name:"Cyan",hex:"#22d3ee",price:60},{id:"purple",name:"Purple",hex:"#a78bfa",price:60},{id:"lime",name:"Lime",hex:"#a3e635",price:60}],yu=[{id:"dots",name:"Dots",price:0},{id:"big",name:"Big eyes",price:0},{id:"cat",name:"Cat",price:0},{id:"sunny",name:"Sunny",price:0},{id:"robot",name:"Robot",price:0},{id:"calm",name:"Calm",price:0},{id:"wink",name:"Wink",price:80},{id:"smirk",name:"Smirk",price:80},{id:"tongue",name:"Cheeky",price:80},{id:"kawaii",name:"Squee",price:90},{id:"shy",name:"Shy",price:90},{id:"heart",name:"Heart eyes",price:100},{id:"star",name:"Star eyes",price:100},{id:"sparkle",name:"Sparkle",price:120},{id:"pixel",name:"Pixel",price:120},{id:"money",name:"Money eyes",price:150},{id:"matrix",name:"Glitch code",price:1e5,founder:!0}],ql=[["hat","Hats"],["top","Tops"],["neck","Neck"],["hand","Hand"],["back","Back"],["bag","Bags"],["glasses","Glasses"],["watch","Watches"]],_u={hat:[{id:"bow",name:"Bow",price:60},{id:"beanie",name:"Beanie",price:80},{id:"cap",name:"Cap",price:100},{id:"bucket",name:"Bucket hat",price:120},{id:"headphones",name:"Headphones",price:150},{id:"crown",name:"Crown",price:600},{id:"party",name:"Party hat",price:70},{id:"beret",name:"Beret",price:90},{id:"chef",name:"Chef hat",price:110},{id:"tophat",name:"Top hat",price:140},{id:"flowercrown",name:"Flower crown",price:160},{id:"foundercap",name:"Founder cap",price:1e5,founder:!0}],top:[{id:"tee",name:"Coin tee",price:60},{id:"stripes",name:"Stripes",price:90},{id:"hawaiian",name:"Hawaiian",price:120},{id:"hoodie",name:"Hoodie",price:150},{id:"varsity",name:"Varsity",price:200},{id:"suit",name:"Suit",price:250},{id:"tiedye",name:"Tie-dye",price:110},{id:"football",name:"Football shirt",price:140},{id:"denim",name:"Denim jacket",price:180},{id:"puffer",name:"Puffer jacket",price:220},{id:"founderjacket",name:"Founder jacket",price:1e5,founder:!0}],neck:[{id:"bowtie",name:"Bow tie",price:50},{id:"scarf",name:"Scarf",price:100},{id:"chain",name:"Gold chain",price:180},{id:"chain67",name:"67 chain",price:67},{id:"bandana",name:"Bandana",price:70},{id:"medal",name:"Gold medal",price:120},{id:"pearls",name:"Pearls",price:160}],hand:[{id:"matcha",name:"Iced matcha",price:90},{id:"boba",name:"Boba tea",price:90},{id:"coin",name:"Gold coin",price:50},{id:"balloon",name:"Balloon",price:70},{id:"receipt",name:"Receipt",price:40},{id:"icecream",name:"Ice cream",price:60},{id:"coffee",name:"Coffee",price:80},{id:"piggy",name:"Piggy bank",price:100},{id:"phone",name:"Phone",price:130}],back:[{id:"backpack",name:"Backpack",price:150},{id:"cape",name:"Cape",price:300},{id:"wings",name:"Wings",price:350},{id:"jetpack",name:"Jetpack",price:400},{id:"skateboard",name:"Skateboard",price:220},{id:"guitar",name:"Guitar",price:280}],bag:[{id:"bumbag",name:"Bum bag",price:90},{id:"crossbody",name:"Crossbody",price:120},{id:"moneysack",name:"Money sack",price:200},{id:"tote",name:"Tote bag",price:100}],glasses:[{id:"round",name:"Round specs",price:90},{id:"star",name:"Star specs",price:120},{id:"shades",name:"Shades",price:150},{id:"visor",name:"Cyber visor",price:200},{id:"hearts",name:"Heart specs",price:110},{id:"goggles",name:"Ski goggles",price:170},{id:"foundershades",name:"Founder shades",price:1e5,founder:!0}],watch:[{id:"sport",name:"Sport",price:80},{id:"classic",name:"Classic",price:120},{id:"smart",name:"Smart",price:150},{id:"diamond",name:"Diamond",price:500},{id:"beads",name:"Bead bracelet",price:60},{id:"fitband",name:"Fitness band",price:160}]},Pp=new Set(["hat","glasses"]),Ip=new Set(["beanie","cap","foundercap","bucket","headphones","tophat","beret","chef"]),Ll=["baby","kid","teen","grown"],ix=["ok","low","glitch","critical","dead"];var Lp={baby:.84,kid:.88,teen:.96,grown:1.04},Oo={shell:"#a8b0bc",shade:"#7c8594"},vu={hat:null,top:null,neck:null,hand:null,back:null,bag:null,glasses:null,watch:null},sx={colour:"cloud",led:"green",face:"dots",wear:{...vu}},K={...sx,wear:{...vu},stage:"baby",life:"ok",mood:"happy"},kn=()=>Ll.includes(K.stage)?K.stage:"baby";var np=()=>["low","glitch","critical"].includes(K.life),Yr=()=>(qr.find(n=>n.id===K.led)||qr[0]).hex,xu=()=>Ol.find(n=>n.id===K.colour)||Ol[0],jn=Cp("#c"),bu=Cp("#stage"),vn;try{vn=new Mo({canvas:jn,antialias:!0,alpha:!0,powerPreference:"high-performance"})}catch(n){throw ms("error",{reason:"no_webgl"}),n}vn.setPixelRatio(Math.min(window.devicePixelRatio||1,2));vn.toneMapping=Lo;vn.toneMappingExposure=.86;vn.shadowMap.enabled=!0;vn.shadowMap.type=Nh;var Mt=new Tr,rx=new Sr(vn);Mt.environment=rx.fromScene(new Ml,.04).texture;var ip=(n,e,t)=>{let i=document.createElement("canvas");i.width=64,i.height=256;let s=i.getContext("2d"),r=s.createRadialGradient(32,100,0,32,110,190);r.addColorStop(0,n),r.addColorStop(.48,e),r.addColorStop(1,t),s.fillStyle=r,s.fillRect(0,0,64,256);let o=new Ls(i);return o.colorSpace=Ht,o},ru={live:ip("#2a3f66","#182644","#0f182b"),dead:ip("#323b4b","#1e2430","#10141b")};Mt.background=ru.live;var jt=new mn(34,1,.1,60);jt.position.set(.9,1.3,5);var Fn=null,On=null,sp=null,ox=new qt({color:0}),ax=new wr({color:0}),Jh=new Map,lx=n=>{let e=n.material;return!e||Array.isArray(e)?!1:e===$l||n.userData.glow?!0:!!(e.emissive&&(e.emissiveIntensity||0)*Math.max(e.emissive.r,e.emissive.g,e.emissive.b)>.9)};try{let n=()=>new an(1,1,{type:Nn,samples:4});On=new No(vn,n()),On.renderToScreen=!1,On.addPass(new zo(Mt,jt)),sp=new Dr(new j(256,256),.55,.3,.32),On.addPass(sp);let e=new Lr(new Yt({uniforms:{baseTexture:{value:null},bloomTexture:{value:On.renderTarget2.texture}},vertexShader:"varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",fragmentShader:"uniform sampler2D baseTexture; uniform sampler2D bloomTexture; varying vec2 vUv; void main() { gl_FragColor = texture2D(baseTexture, vUv) + vec4(texture2D(bloomTexture, vUv).rgb, 0.0); }"}),"baseTexture");e.needsSwap=!0,Fn=new No(vn,n()),Fn.addPass(new zo(Mt,jt)),Fn.addPass(e),Fn.addPass(new Tl)}catch{Fn=null,On=null}var ks={frames:0,time:0,checked:!1},Fl=()=>{if(!Fn||!On){vn.render(Mt,jt);return}let n=Mt.background;Mt.background=null,Mt.traverse(e=>{(e.isMesh&&!lx(e)||e.isLine)&&(Jh.set(e,e.material),e.material=e.isLine?ax:ox)}),On.render(),Jh.forEach((e,t)=>{t.material=e}),Jh.clear(),Mt.background=n,Fn.render()},kt=new bl(jt,jn);kt.enableDamping=!0;kt.dampingFactor=.08;kt.enablePan=!1;kt.rotateSpeed=.75;kt.zoomSpeed=.8;kt.minPolarAngle=.28;kt.maxPolarAngle=Math.PI*.54;kt.target.set(0,.9,0);var ou=new ul(14543103,1712952,.85);Mt.add(ou);var Xi=new Cr(16774890,2.3);Xi.position.set(2.4,4.2,3.2);Xi.castShadow=!0;Xi.shadow.mapSize.set(2048,2048);Object.assign(Xi.shadow.camera,{left:-2.2,right:2.2,top:3.2,bottom:-1.2,near:.5,far:14});Xi.shadow.bias=-4e-4;Xi.shadow.normalBias=.025;Mt.add(Xi);var Yo=new Cr(8246268,1.7);Yo.position.set(-3,2.6,-3.2);Mt.add(Yo);var Dp=new Cr(12891645,.5);Dp.position.set(-3,1.2,2.5);Mt.add(Dp);function ot(n,e,t,i={}){let s=document.createElement("canvas");s.width=n,s.height=e;let r=s.getContext("2d");t(r,n,e);let o=new Ls(s);return o.colorSpace=i.linear?Rn:Ht,o.anisotropy=4,i.repeat&&(o.wrapS=o.wrapT=yo,o.repeat.set(i.repeat[0],i.repeat[1])),o}function Yl(n){return(e,t,i)=>{let s=e.createRadialGradient(t/2,i/2,0,t/2,i/2,t/2);n.forEach(([r,o])=>s.addColorStop(r,o)),e.fillStyle=s,e.fillRect(0,0,t,i)}}var cx=new qt({map:ot(256,256,Yl([[0,"rgba(148,170,210,0.20)"],[.55,"rgba(120,140,180,0.08)"],[1,"rgba(0,0,0,0)"]])),transparent:!0,depthWrite:!1}),Up=new tt(new bi(2.6,64),cx);Up.rotation.x=-Math.PI/2;Mt.add(Up);var Np=new qt({color:3462041,transparent:!0,opacity:.16,depthWrite:!1}),Mu=new tt(new ll(1.62,1.645,96),Np);Mu.rotation.x=-Math.PI/2;Mu.position.y=.003;Mt.add(Mu);var Zl=new tt(new yn(7,7),new cl({opacity:.3}));Zl.rotation.x=-Math.PI/2;Zl.position.y=.002;Zl.receiveShadow=!0;Mt.add(Zl);var Jl=new tt(new yn(1.7,1.7),new qt({map:ot(128,128,Yl([[0,"rgba(2,6,14,0.75)"],[.5,"rgba(2,6,14,0.3)"],[1,"rgba(2,6,14,0)"]])),transparent:!0,depthWrite:!1}));Jl.rotation.x=-Math.PI/2;Jl.position.y=.004;Mt.add(Jl);var ls=(n,e={})=>new We({color:n,roughness:.42,metalness:0,clearcoat:.6,clearcoatRoughness:.28,...e}),De={shell:ls("#eef2f7",{sheen:.4,sheenColor:new ge("#ffffff"),sheenRoughness:.6}),shade:ls("#c3ccd9",{roughness:.5}),sleeve:ls("#eef2f7"),fore:ls("#eef2f7"),leg:ls("#c3ccd9",{roughness:.5}),dark:ls("#0b1220",{roughness:.25,clearcoat:1}),led:new qn({color:0,emissive:new ge("#34d399"),emissiveIntensity:2.4,roughness:.3}),gold:new We({color:"#f5c542",metalness:1,roughness:.2,clearcoat:.5}),silver:new We({color:"#eef2f7",metalness:1,roughness:.14,clearcoat:.6}),glass:new We({color:"#ffffff",roughness:.05,metalness:0,transparent:!0,opacity:.28,clearcoat:1,side:mt,depthWrite:!1})},Kh=new Map,ie=(n,e)=>{let t=n+JSON.stringify(e||{});return Kh.has(t)||Kh.set(t,ls(n,e)),Kh.get(t)},hx=(n,e=2)=>new qn({color:0,emissive:new ge(n),emissiveIntensity:e});function F(n,e,t,i){let s=new tt(n,e);return s.castShadow=!0,s.receiveShadow=!0,i&&(s.userData.part=i),t&&t.add(s),s}var ae=(n,e=0,t=0,i=0)=>{let s=new Qi;return s.position.set(e,t,i),n&&n.add(s),s};function qs(n,e,t,i){let s=n[0]-e,r=n[1]-e,o=n[2]-e,a=Math.max(Math.abs(t)-s,0),l=Math.max(Math.abs(i)-r,0),c=a*a+l*l;return c>=e*e?o:o+Math.sqrt(e*e-c)}function Hs(n,e,t,i,s,r,o,a=44,l=30){let c=new yn(n,e,a,l),h=c.attributes.position;for(let f=0;f<h.count;f++){let u=h.getX(f)+t,d=h.getY(f)+i;h.setXYZ(f,u,d,qs(s,r,u,d)+o)}return c.computeVertexNormals(),c}var Ei=[.64,.54,.5],$n=.4,Eu=[.56,.54,.49],Kl=.48,rn=[.4,.3,.31],sn=.24,ui=.48,kl=.3,Su=512,zp=348,ta=document.createElement("canvas");ta.width=Su;ta.height=zp;var ux=ta.getContext("2d"),Jo=new Ls(ta);Jo.colorSpace=Ht;Jo.anisotropy=8;var $l=new We({color:16777215,map:Jo,emissive:16777215,emissiveMap:Jo,emissiveIntensity:1.3,roughness:.16,metalness:0,clearcoat:1,clearcoatRoughness:.05,alphaTest:.5});function un(n,e,t,i,s,r){n.beginPath(),n.moveTo(e+r,t),n.arcTo(e+i,t,e+i,t+s,r),n.arcTo(e+i,t+s,e,t+s,r),n.arcTo(e,t+s,e,t,r),n.arcTo(e,t,e+i,t,r),n.closePath()}function na(n,e,t,i){let s=e/Su;n.save(),n.setTransform(1,0,0,1,0,0),n.clearRect(0,0,e,t),un(n,0,0,e,t,t*.44),n.fillStyle=i.expr==="off"?"#070b13":"#0b1220",n.fill(),n.clip();let r=n.createRadialGradient(e*.38,t*.3,4,e*.5,t*.5,e*.62);if(r.addColorStop(0,"rgba(120,160,255,0.06)"),r.addColorStop(1,"rgba(0,0,0,0.3)"),n.fillStyle=r,n.fillRect(0,0,e,t),n.save(),i.crt){let v=Math.max(.015,1-i.crt*1.25),P=i.crt>.8?Math.max(.02,1-(i.crt-.8)*5):1;n.translate(e/2,t/2),n.scale(P,v),n.translate(-e/2,-t/2)}let o=i.col,a=i.glow??1;n.fillStyle=o,n.strokeStyle=o,n.lineCap="round",n.lineJoin="round",n.shadowColor=o,n.shadowBlur=26*s*a;let l=(i.lx||0)*24*s,c=(i.ly||0)*16*s,h=164*s+l,f=348*s+l,u=164*s+c,d=256*s+l,g=250*s+c,_=i.blink||0,p=(v,P,z)=>{n.save(),n.translate(v,P),n.scale(1,Math.max(.1,1-_)),z(),n.restore()},m=(v,P,z)=>{n.beginPath(),n.arc(v,P,z,0,Math.PI*2),n.fill()},b=(v,P,z,W=g)=>{n.lineWidth=z*s,n.beginPath(),n.moveTo(d-v*s,W),n.quadraticCurveTo(d,W+P*s,d+v*s,W),n.stroke()},y=(v,P)=>{n.beginPath(),n.moveTo(d-v*s,g-8*s),n.quadraticCurveTo(d,g+P*s,d+v*s,g-8*s),n.closePath(),n.fill()},E=(v,P,z,W)=>{n.lineWidth=W*s,n.beginPath(),n.arc(v,P+z*.45*s,z*s,Math.PI*1.12,Math.PI*1.88),n.stroke()},L=(v,P,z)=>{n.save(),n.shadowBlur=0,n.fillStyle="rgba(255,255,255,0.92)",m(v*s,P*s,z*s),n.restore()},I=1+(i.chub||0)*.7,w=(v=.42)=>{n.save(),n.shadowBlur=0,n.fillStyle=`rgba(251,113,133,${Math.min(.85,v*(1+(i.chub||0)*.5))})`,n.beginPath(),n.ellipse(90*s+l*.5,240*s+c*.5,34*s*I,18*s*I,0,0,Math.PI*2),n.ellipse(422*s+l*.5,240*s+c*.5,34*s*I,18*s*I,0,0,Math.PI*2),n.fill(),n.restore()},D=v=>{n.save(),n.shadowBlur=0,n.strokeStyle=`rgba(226,232,240,${v})`,n.lineWidth=5*s,n.beginPath(),n.moveTo(430*s,0),n.lineTo(388*s,72*s),n.lineTo(428*s,124*s),n.lineTo(356*s,206*s),n.lineTo(386*s,300*s),n.moveTo(388*s,72*s),n.lineTo(318*s,60*s),n.moveTo(428*s,124*s),n.lineTo(500*s,150*s),n.moveTo(356*s,206*s),n.lineTo(300*s,236*s),n.stroke(),n.restore()};switch(i.expr){case"big":p(h,u,()=>{m(0,0,54*s),L(-16,-18,15)}),p(f,u,()=>{m(0,0,54*s),L(-16,-18,15)}),b(34,28,18,g+10*s),w();break;case"cat":p(h,u,()=>m(0,0,30*s)),p(f,u,()=>m(0,0,30*s)),n.beginPath(),n.moveTo(d-14*s,g-36*s),n.lineTo(d+14*s,g-36*s),n.lineTo(d,g-22*s),n.closePath(),n.fill(),n.lineWidth=15*s,n.beginPath(),n.moveTo(d-52*s,g-4*s),n.quadraticCurveTo(d-26*s,g+32*s,d,g-6*s),n.quadraticCurveTo(d+26*s,g+32*s,d+52*s,g-4*s),n.stroke(),n.lineWidth=7*s,n.beginPath(),n.moveTo(34*s,206*s),n.lineTo(104*s,220*s),n.moveTo(34*s,250*s),n.lineTo(104*s,240*s),n.moveTo(478*s,206*s),n.lineTo(408*s,220*s),n.moveTo(478*s,250*s),n.lineTo(408*s,240*s),n.stroke(),w(.3);break;case"sunny":E(h,u,40,20),E(f,u,40,20),y(62,78),w(.5);break;case"wink":p(h,u,()=>m(0,0,36*s)),n.lineWidth=20*s,n.beginPath(),n.moveTo(f-36*s,u+6*s),n.quadraticCurveTo(f,u-30*s,f+36*s,u+6*s),n.stroke(),b(54,40,20),n.save(),n.shadowBlur=0,n.fillStyle="#fb7185",n.beginPath(),n.ellipse(d+22*s,g+26*s,16*s,13*s,0,0,Math.PI),n.fill(),n.restore(),w();break;case"pixel":{let v=22*s,P=(z,W,A,B)=>n.fillRect(A+z*v-v/2,B+W*v-v/2,v*.9,v*.9);p(h,u,()=>{P(-.5,-.5,0,0),P(.5,-.5,0,0),P(-.5,.5,0,0),P(.5,.5,0,0)}),p(f,u,()=>{P(-.5,-.5,0,0),P(.5,-.5,0,0),P(-.5,.5,0,0),P(.5,.5,0,0)}),[[-3,0],[-2,1],[-1,1],[0,1],[1,1],[2,1],[3,0]].forEach(([z,W])=>P(z,W,d,g-6*s)),n.save(),n.shadowBlur=0,n.fillStyle="rgba(11,18,32,0.55)";for(let z=0;z<e;z+=8*s)n.fillRect(z,0,2*s,t);for(let z=0;z<t;z+=8*s)n.fillRect(0,z,e,2*s);n.restore();break}case"worried":p(h,u+18*s,()=>m(0,0,26*s)),p(f,u+18*s,()=>m(0,0,26*s)),n.lineWidth=15*s,n.beginPath(),n.moveTo(h-44*s,u-36*s),n.lineTo(h+30*s,u-14*s),n.moveTo(f+44*s,u-36*s),n.lineTo(f-30*s,u-14*s),n.stroke(),n.lineWidth=17*s,n.beginPath(),n.moveTo(d-60*s,g+20*s),n.quadraticCurveTo(d-30*s,g-6*s,d,g+12*s),n.quadraticCurveTo(d+30*s,g+30*s,d+60*s,g+6*s),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="#7dd3fc",n.beginPath(),n.moveTo(452*s,56*s),n.quadraticCurveTo(474*s,92*s,452*s,100*s),n.quadraticCurveTo(430*s,92*s,452*s,56*s),n.fill(),n.restore();break;case"cheer":E(h,u,44,24),E(f,u,44,24),y(66,92),w(.55);break;case"squint":n.lineWidth=22*s,[h,f].forEach(v=>{n.beginPath(),n.moveTo(v-36*s,u+18*s),n.lineTo(v,u-16*s),n.lineTo(v+36*s,u+18*s),n.stroke()}),y(60,84),w(.6);break;case"sleepy":[h,f].forEach(v=>{n.beginPath(),n.arc(v,u+4*s,34*s,0,Math.PI),n.closePath(),n.fill(),n.lineWidth=10*s,n.beginPath(),n.moveTo(v-42*s,u+2*s),n.lineTo(v+42*s,u+2*s),n.stroke()}),b(22,6,16,g+8*s);break;case"dizzy":n.lineWidth=11*s,[h,f].forEach((v,P)=>{n.beginPath();for(let z=0;z<Math.PI*4.2;z+=.2){let W=(4+z*6.5)*s,A=z*(P?-1:1)+i.t*6,B=v+Math.cos(A)*W,H=u+Math.sin(A)*W;z===0?n.moveTo(B,H):n.lineTo(B,H)}n.stroke()}),n.lineWidth=15*s,n.beginPath(),n.moveTo(d-56*s,g+10*s);for(let v=1;v<=8;v++)n.lineTo(d-56*s+v*14*s,g+10*s+(v%2?-12:12)*s);n.stroke();break;case"glitch":{p(h,u,()=>m(0,0,34*s)),n.fillRect(f-40*s,u-6*s,80*s,24*s),n.lineWidth=15*s,n.beginPath(),n.moveTo(d-64*s,g+10*s);for(let P=1;P<=6;P++)n.lineTo(d-64*s+P*21.3*s,g+10*s+(P%2?-22:0)*s);n.stroke(),n.shadowBlur=0,n.globalAlpha=.3,n.fillRect(0,70*s,e,16*s),n.fillRect(70*s,284*s,e*.6,10*s),n.globalAlpha=1;let v=3+Math.floor(Math.random()*4);for(let P=0;P<v;P++){let z=Math.random()*t,W=(6+Math.random()*34)*s,A=(Math.random()-.5)*80*s;n.drawImage((ta===n.canvas,n.canvas),0,z,e,W,A,z,e,W)}for(let P=0;P<6;P++)n.globalAlpha=.22,n.fillRect(Math.random()*e,Math.random()*t,fe(8,60)*s,fe(4,14)*s);n.globalAlpha=1;break}case"critical":n.lineWidth=20*s,[h,f].forEach(v=>{n.beginPath(),n.moveTo(v-30*s,u-30*s),n.lineTo(v+30*s,u+30*s),n.moveTo(v+30*s,u-30*s),n.lineTo(v-30*s,u+30*s),n.stroke()}),n.lineWidth=18*s,n.beginPath(),n.moveTo(d-56*s,g+26*s),n.quadraticCurveTo(d,g-28*s,d+56*s,g+26*s),n.stroke(),D(.85);break;case"off":n.shadowBlur=0,n.strokeStyle="#2b3646",n.lineWidth=14*s,n.beginPath(),n.arc(256*s,176*s,46*s,-Math.PI/2+.65,-Math.PI/2-.65+Math.PI*2),n.stroke(),n.beginPath(),n.moveTo(256*s,112*s),n.lineTo(256*s,172*s),n.stroke(),D(.55);break;case"boot":{n.font=`700 ${78*s}px Fredoka, 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("STASH",e/2,t*.42),n.lineWidth=6*s,un(n,e*.25,t*.62,e*.5,24*s,12*s),n.stroke(),un(n,e*.25+6*s,t*.62+6*s,Math.max(1,(e*.5-12*s)*Pt(i.progress,0,1)),12*s,6*s),n.fill();break}case"charge":{let v=e*.3,P=t*.28,z=e*.36,W=t*.44;n.lineWidth=14*s,un(n,v,P,z,W,22*s),n.stroke(),n.fillRect(v+z+8*s,P+W*.32,18*s,W*.36),un(n,v+18*s,P+18*s,Math.max(1,(z-36*s)*Pt(i.progress,0,1)),W-36*s,10*s),n.fill(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.moveTo(e*.5+6*s,P+26*s),n.lineTo(e*.45,t*.52),n.lineTo(e*.5,t*.52),n.lineTo(e*.48,P+W-26*s),n.lineTo(e*.56,t*.46),n.lineTo(e*.51,t*.46),n.closePath(),n.fill();break}case"robot":p(h,u,()=>{un(n,-36*s,-26*s,72*s,52*s,12*s),n.fill()}),p(f,u,()=>{un(n,-36*s,-26*s,72*s,52*s,12*s),n.fill()}),un(n,d-64*s,g-6*s,128*s,20*s,8*s),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",[-22,0,22].forEach(v=>n.fillRect(d+(v-3)*s,g-8*s,6*s,24*s)),n.restore();break;case"calm":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.arc(v,u-14*s,36*s,Math.PI*.15,Math.PI*.85),n.stroke()}),b(36,22,16,g+4*s),w(.38);break;case"smirk":p(h,u+6*s,()=>m(0,0,32*s)),p(f,u+6*s,()=>m(0,0,32*s)),n.lineWidth=13*s,n.beginPath(),n.moveTo(f-40*s,u-48*s),n.quadraticCurveTo(f,u-74*s,f+42*s,u-52*s),n.stroke(),n.lineWidth=18*s,n.beginPath(),n.moveTo(d-52*s,g+14*s),n.quadraticCurveTo(d+10*s,g+30*s,d+58*s,g-14*s),n.stroke(),w(.3);break;case"tongue":p(h,u,()=>m(0,0,32*s)),n.lineWidth=18*s,n.beginPath(),n.moveTo(f-34*s,u-18*s),n.lineTo(f+30*s,u),n.lineTo(f-34*s,u+18*s),n.stroke(),y(58,62),n.save(),n.shadowBlur=0,n.fillStyle="#fb7185",n.beginPath(),n.ellipse(d+14*s,g+30*s,24*s,26*s,0,0,Math.PI*2),n.fill(),n.strokeStyle="#be123c",n.lineWidth=4*s,n.beginPath(),n.moveTo(d+14*s,g+14*s),n.lineTo(d+14*s,g+38*s),n.stroke(),n.restore(),w(.45);break;case"kawaii":n.lineWidth=20*s,n.beginPath(),n.moveTo(h-32*s,u-30*s),n.lineTo(h+26*s,u),n.lineTo(h-32*s,u+30*s),n.stroke(),n.beginPath(),n.moveTo(f+32*s,u-30*s),n.lineTo(f-26*s,u),n.lineTo(f+32*s,u+30*s),n.stroke(),n.lineWidth=14*s,n.beginPath(),n.moveTo(d-40*s,g),n.quadraticCurveTo(d-20*s,g+30*s,d,g+2*s),n.quadraticCurveTo(d+20*s,g+30*s,d+40*s,g),n.stroke(),w(.7);break;case"shy":p(h-10*s,u+20*s,()=>m(0,0,31*s)),p(f-10*s,u+20*s,()=>m(0,0,31*s)),n.lineWidth=12*s,n.beginPath(),n.moveTo(d-30*s,g+14*s),n.quadraticCurveTo(d-15*s,g+4*s,d,g+14*s),n.quadraticCurveTo(d+15*s,g+24*s,d+30*s,g+14*s),n.stroke(),w(.8),n.save(),n.shadowBlur=0,n.strokeStyle="rgba(251,113,133,0.9)",n.lineWidth=5*s,[70,92,114,398,420,442].forEach(v=>{n.beginPath(),n.moveTo(v*s+l*.5,228*s+c*.5),n.lineTo((v-10)*s+l*.5,252*s+c*.5),n.stroke()}),n.restore();break;case"heart":{let v=(z,W,A)=>{n.beginPath(),n.moveTo(z,W+A*.9),n.bezierCurveTo(z-A*1.6,W-A*.1,z-A*.9,W-A*1.3,z,W-A*.45),n.bezierCurveTo(z+A*.9,W-A*1.3,z+A*1.6,W-A*.1,z,W+A*.9),n.fill()};n.save(),n.fillStyle="#fb7185",n.shadowColor="#fb7185";let P=1+Math.sin((i.t||0)*7)*.06;p(h,u,()=>v(0,0,44*s*P)),p(f,u,()=>v(0,0,44*s*P)),n.restore(),y(54,70);break}case"star":{let v=(z,W,A,B)=>{n.beginPath();for(let H=0;H<10;H++){let Y=H/10*Math.PI*2-Math.PI/2,Q=H%2?B:A;n.lineTo(z+Math.cos(Y)*Q,W+Math.sin(Y)*Q)}n.closePath(),n.fill()};n.save(),n.fillStyle="#fde047",n.shadowColor="#fde047";let P=Math.sin((i.t||0)*3)*.12;[h,f].forEach(z=>p(z,u,()=>{n.rotate(P),v(0,0,52*s,22*s)})),n.restore(),y(60,80),w(.4);break}case"sparkle":p(h,u,()=>{m(0,0,56*s),L(-18,-20,17),L(16,18,8)}),p(f,u,()=>{m(0,0,56*s),L(-18,-20,17),L(16,18,8)}),n.lineWidth=14*s,n.beginPath(),n.arc(d,g+8*s,16*s,0,Math.PI*2),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="rgba(255,255,255,0.9)",[[70,80,12],[450,70,10],[440,270,8]].forEach(([v,P,z])=>{let W=.6+.4*Math.abs(Math.sin((i.t||0)*4+v));n.beginPath(),n.moveTo(v*s,(P-z*1.8*W)*s),n.lineTo((v+z*.4)*s,P*s),n.lineTo(v*s,(P+z*1.8*W)*s),n.lineTo((v-z*.4)*s,P*s),n.closePath(),n.fill(),n.beginPath(),n.moveTo((v-z*1.8*W)*s,P*s),n.lineTo(v*s,(P+z*.4)*s),n.lineTo((v+z*1.8*W)*s,P*s),n.lineTo(v*s,(P-z*.4)*s),n.closePath(),n.fill()}),n.restore(),w(.5);break;case"money":n.save(),n.fillStyle="#fbbf24",n.shadowColor="#fbbf24",n.font=`800 ${128*s}px -apple-system, 'Helvetica Neue', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",[h,f].forEach(v=>p(v,u+6*s,()=>n.fillText("\xA3",0,0))),n.restore(),y(70,86),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.fillRect(d-64*s,g-8*s,128*s,10*s),n.restore();break;case"sip":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.arc(v,u-10*s,34*s,Math.PI*.18,Math.PI*.82),n.stroke()}),n.beginPath(),n.ellipse(d-20*s,g+6*s,15*s,12*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d-20*s,g+6*s,6*s,5*s,0,0,Math.PI*2),n.fill(),n.restore(),w(.6);break;case"content":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.arc(v,u+18*s,36*s,Math.PI*1.15,Math.PI*1.85),n.stroke()}),b(40,26,16,g+4*s),w(.7);break;case"yawn":n.lineWidth=14*s,[h,f].forEach(v=>{n.beginPath(),n.moveTo(v-36*s,u+4*s),n.quadraticCurveTo(v,u+18*s,v+36*s,u+4*s),n.stroke()}),n.beginPath(),n.ellipse(d,g+14*s,30*s,40*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d,g+16*s,19*s,28*s,0,0,Math.PI*2),n.fill(),n.restore();break;case"surprised":p(h,u-6*s,()=>{m(0,0,40*s),L(-12,-14,11)}),p(f,u-6*s,()=>{m(0,0,40*s),L(-12,-14,11)}),n.lineWidth=14*s,n.beginPath(),n.ellipse(d,g+12*s,20*s,26*s,0,0,Math.PI*2),n.stroke();break;case"angry":n.lineWidth=17*s,n.beginPath(),n.moveTo(h-46*s,u-44*s),n.lineTo(h+36*s,u-12*s),n.moveTo(f+46*s,u-44*s),n.lineTo(f-36*s,u-12*s),n.stroke(),[h,f].forEach(v=>{n.beginPath(),n.arc(v,u+8*s,30*s,0,Math.PI),n.closePath(),n.fill()}),n.lineWidth=18*s,n.beginPath(),n.moveTo(d-50*s,g+26*s),n.quadraticCurveTo(d,g-18*s,d+50*s,g+26*s),n.stroke();break;case"pant":n.lineWidth=16*s,[h,f].forEach((v,P)=>{let z=P?-1:1;n.beginPath(),n.moveTo(v-30*s*z,u-16*s),n.lineTo(v+18*s*z,u+4*s),n.lineTo(v-30*s*z,u+22*s),n.stroke()}),n.beginPath(),n.ellipse(d,g+14*s,26*s,22*s+Math.sin((i.t||0)*12)*6*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d,g+16*s,15*s,12*s+Math.sin((i.t||0)*12)*4*s,0,0,Math.PI*2),n.fill(),n.fillStyle="#7dd3fc",n.beginPath(),n.moveTo(452*s,56*s),n.quadraticCurveTo(474*s,92*s,452*s,100*s),n.quadraticCurveTo(430*s,92*s,452*s,56*s),n.fill(),n.restore(),w(.7);break;case"stuffed":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.arc(v,u+18*s,34*s,Math.PI*1.15,Math.PI*1.85),n.stroke()}),n.lineWidth=12*s,n.beginPath(),n.ellipse(d,g+8*s,13*s,15*s,0,0,Math.PI*2),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="rgba(251,113,133,0.75)",n.beginPath(),n.ellipse(96*s,236*s,48*s,30*s,0,0,Math.PI*2),n.ellipse(416*s,236*s,48*s,30*s,0,0,Math.PI*2),n.fill(),n.restore();break;case"buzzed":{let v=Math.sin((i.t||0)*61)*4*s,P=Math.cos((i.t||0)*53)*3*s;[h,f].forEach(z=>{n.lineWidth=12*s,n.beginPath(),n.arc(z+v,u+P,46*s,0,Math.PI*2),n.stroke(),m(z+v*2,u+P*2,13*s)}),n.lineWidth=12*s,n.beginPath();for(let z=0;z<=8;z++){let W=d-56*s+z*14*s,A=g+8*s+(z%2?-9:9)*s;z?n.lineTo(W,A):n.moveTo(W,A)}n.stroke();break}case"matrix":{let v=i.t||0,P=(pe,q)=>{let ne=Math.sin(pe*127.1+q*311.7)*43758.5453;return ne-Math.floor(ne)};n.save(),n.shadowBlur=0,n.font=`700 ${20*s}px 'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Noto Sans JP', monospace`,n.textAlign="center",n.textBaseline="middle";let z=22*s,W=Math.ceil(e/z),A=Math.ceil(t/z)+1,B=Math.floor(v*9);for(let pe=0;pe<W;pe++){let q=5+P(pe,1)*7,ne=5+Math.floor(P(pe,2)*8),Me=(v*q+P(pe,3)*40)%(A+ne);for(let Re=0;Re<ne;Re++){let Ae=Math.floor(Me)-Re;Ae<0||Ae>=A||(n.globalAlpha=Re===0?.7:.42*(1-Re/ne),n.fillStyle=Re===0?"#bbf7d0":"#16a34a",n.save(),n.translate(pe*z+z/2,Ae*z),n.scale(-1,1),n.fillText(Hr[Math.floor(P(pe*31+Ae,B+(Re?0:7))*Hr.length)],0,0),n.restore())}}n.restore(),n.globalAlpha=1;let H=Math.floor(v*6),Y=P(H,9)<.45,Q=P(H,10)<.12,$=Y?(P(H,11)-.5)*(Q?120:44)*s:0,se=Y?(P(H,12)-.5)*(Q?60:22)*s:0,oe=(pe,q,ne)=>{n.save(),n.translate(pe,q),n.fillStyle=ne,n.strokeStyle=ne;let Me=P(H,13)<.2;[h,f].forEach(Re=>p(Re,u,()=>{Me?n.fillRect(-32*s,-32*s,64*s,64*s):m(0,0,36*s)})),b(52,42,20),n.restore()};if(Y&&(n.save(),n.globalCompositeOperation="lighter",n.shadowBlur=0,oe($-9*s,se,"rgba(248,113,113,0.75)"),oe($+9*s,se,"rgba(34,211,238,0.75)"),n.restore()),oe($,se,o),Y){let pe=2+Math.floor(P(H,14)*3);for(let q=0;q<pe;q++){let ne=P(H,20+q)*t,Me=(8+P(H,30+q)*30)*s,Re=(P(H,40+q)-.5)*90*s;n.drawImage(n.canvas,0,ne,e,Me,Re,ne,e,Me)}}break}case"strain":{let v=1+Math.sin((i.t||0)*30)*.04;n.lineWidth=21*s,[h,f].forEach((P,z)=>{let W=z?-1:1;n.beginPath(),n.moveTo(P-38*s*W,u-26*s*v),n.lineTo(P+20*s*W,u+2*s),n.lineTo(P-38*s*W,u+28*s*v),n.stroke()}),n.lineWidth=12*s,un(n,d-62*s,g-14*s,124*s,50*s,18*s),n.stroke(),n.save(),n.shadowBlur=0,n.globalAlpha=.9,un(n,d-56*s,g-8*s,112*s,38*s,14*s),n.fill(),n.globalAlpha=1,n.fillStyle="#0b1220",n.fillRect(d-56*s,g+9*s,112*s,4*s),[-28,0,28].forEach(P=>n.fillRect(d+(P-2)*s,g-8*s,4*s,38*s)),n.restore(),w(.85),n.save(),n.shadowBlur=0,n.strokeStyle="rgba(248,113,113,0.9)",n.lineWidth=7*s,[[60,70,-1],[452,70,1]].forEach(([P,z,W])=>{for(let A=0;A<3;A++)n.beginPath(),n.moveTo((P+W*A*4)*s,(z+A*22)*s),n.lineTo((P+W*(26+A*4))*s,(z+A*22-8)*s),n.stroke()}),n.restore();break}case"puff":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.moveTo(v-40*s,u+4*s),n.quadraticCurveTo(v,u-18*s,v+40*s,u+4*s),n.stroke()}),n.lineWidth=14*s,n.beginPath(),n.moveTo(d-22*s,g+10*s),n.lineTo(d+22*s,g+10*s),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="rgba(251,113,133,0.8)",n.beginPath(),n.ellipse(104*s,236*s,56*s,40*s,0,0,Math.PI*2),n.ellipse(408*s,236*s,56*s,40*s,0,0,Math.PI*2),n.fill(),n.strokeStyle=o,n.lineWidth=8*s,n.beginPath(),n.arc(104*s,236*s,56*s,Math.PI*.75,Math.PI*1.25),n.stroke(),n.beginPath(),n.arc(408*s,236*s,56*s,-Math.PI*.25,Math.PI*.25),n.stroke(),n.restore();break;case"focus":[h,f].forEach((v,P)=>{let z=P?-1:1;n.save(),n.beginPath(),n.moveTo(v-50*s,u-12*s-z*10*s),n.lineTo(v+50*s,u-12*s+z*10*s),n.lineTo(v+50*s,u+60*s),n.lineTo(v-50*s,u+60*s),n.closePath(),n.clip(),p(v,u+6*s,()=>m(0,0,34*s)),n.restore(),n.lineWidth=15*s,n.beginPath(),n.moveTo(v-46*s,u-22*s-z*12*s),n.lineTo(v+40*s,u-22*s+z*12*s),n.stroke()}),n.lineWidth=16*s,n.beginPath(),n.moveTo(d-34*s,g+14*s),n.quadraticCurveTo(d,g+6*s,d+34*s,g+14*s),n.stroke(),w(.5);break;case"phew":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.arc(v,u+18*s,36*s,Math.PI*1.15,Math.PI*1.85),n.stroke()}),n.beginPath(),n.ellipse(d,g+14*s,22*s,26*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d,g+16*s,12*s,16*s,0,0,Math.PI*2),n.fill(),n.restore(),w(.75);break;default:p(h,u,()=>m(0,0,36*s)),p(f,u,()=>m(0,0,36*s)),b(52,42,20),w()}if(n.restore(),i.sweat>.05&&i.expr!=="off"){n.save(),n.shadowBlur=0;let v=Math.min(4,1+Math.floor(i.sweat*4));for(let P=0;P<v;P++){let z=P%2?1:-1,W=.32+.11*P,A=((i.t||0)*W+P*.37)%1,B=(256+z*(196+(P>>1)*26))*s,H=(28+A*250)*s,Y=(9+3*i.sweat)*s,Q=Math.min(1,1.6-A*1.6)*Math.min(1,i.sweat*3);n.globalAlpha=Q,n.strokeStyle="rgba(186,230,253,0.35)",n.lineWidth=4*s,n.beginPath(),n.moveTo(B,H-Y*4),n.lineTo(B,H-Y),n.stroke(),n.fillStyle="#7dd3fc",n.beginPath(),n.moveTo(B,H-Y*1.9),n.quadraticCurveTo(B+Y*1.1,H-Y*.2,B,H+Y),n.quadraticCurveTo(B-Y*1.1,H-Y*.2,B,H-Y*1.9),n.fill(),n.fillStyle="rgba(255,255,255,0.9)",n.beginPath(),n.arc(B-Y*.3,H-Y*.1,Y*.28,0,7),n.fill()}n.restore()}i.crt&&(n.save(),n.globalAlpha=Math.min(1,i.crt*2)*(1-Math.max(0,i.crt-.85)*6),n.fillStyle="#e2e8f0",n.fillRect(e*.1,t/2-2*s,e*.8*(i.crt>.8?Math.max(0,1-(i.crt-.8)*5):1),4*s),n.restore()),n.shadowBlur=0;let M=n.createLinearGradient(0,0,e*.55,t*.7);M.addColorStop(0,"rgba(255,255,255,0.07)"),M.addColorStop(.5,"rgba(255,255,255,0)"),n.fillStyle=M,n.fillRect(0,0,e,t),n.fillStyle="rgba(255,255,255,0.022)";for(let v=0;v<t;v+=6*s)n.fillRect(0,v,e,2*s);n.restore()}var bt=ae(Mt),_n=ae(bt),li=.26,Tu=ae(_n,0,li,0),Xr=[-1,1].map(n=>{let e=ae(Tu,n*.14,-li,0);F(new Oi(.1,.14,6,18),De.leg,e,"leg").position.y=.2;let t=F(new it(.12,32,20),De.leg,e,"leg");t.position.set(0,.065,.03),t.scale.set(1,.62,1.25);let i=F(new He(.112,.118,.026,32),ie("#334155",{roughness:.85,clearcoat:0}),e,"leg");return i.position.set(0,.016,.03),i.scale.z=1.25,e}),Op=ae(_n);[-1,1].forEach(n=>{let e=F(new it(1,24,16),De.shade,Op,"leg");e.position.set(n*.2,.07,.08),e.scale.set(.16,.085,.19)});var gt=ae(_n),ci=F(new Ze(.8,.6,.62,5,sn),De.shell,gt,"body");ci.position.y=ui;var Fp=F(new Ze(.805,.2,.625,4,.09),De.shade,gt,"body");Fp.position.y=.26;Fp.scale.set(1,1,1);var wu=F(new Ze(.26,.055,.06,2,.025),De.dark,gt,"slot");wu.position.set(0,.63,qs(rn,sn,0,.63-ui)-.018);var jl=F(new it(.07,24,16),De.led,gt,"body");jl.position.set(0,.44,.305);jl.scale.z=.45;var dt=F(new Ze(.8,.6,.62,6,sn),De.sleeve,gt,"body");dt.position.y=ui;dt.scale.set(1.045,1.035,1.06);dt.visible=!1;var Zo=new Un(new x(0,1,0),-kl);vn.localClippingEnabled=!0;var $h=(()=>{let n=Math.abs(kl-ui)-(rn[1]-sn),e=Math.sqrt(sn*sn-n*n),t=(rn[0]-sn+e)*1.05,i=(rn[2]-sn+e)*1.066,s=e*1.05,r=new Tn;r.moveTo(-t+s,-i),r.lineTo(t-s,-i),r.absarc(t-s,-i+s,s,-Math.PI/2,0),r.lineTo(t,i-s),r.absarc(t-s,i-s,s,0,Math.PI/2),r.lineTo(-t+s,i),r.absarc(-t+s,i-s,s,Math.PI/2,Math.PI),r.lineTo(-t,-i+s),r.absarc(-t+s,-i+s,s,Math.PI,Math.PI*1.5);let o=r.getSpacedPoints(120).map(l=>new x(l.x,kl+.006,l.y));o.pop();let a=F(new Ar(new ss(o,!0),160,.018,8,!0),ls("#ffffff",{roughness:.8,clearcoat:.04}),gt,"body");return a.visible=!1,a})();function kp(n){let e=ae(_n,n*.45,.6,0),t=F(new Oi(.074,.12,8,20),De.sleeve,e,"arm");t.position.y=-.095;let i=ae(e,0,-.19,0),s=F(new Oi(.068,.1,8,20),De.fore,i,"arm");s.position.y=-.085;let r=ae(i,0,-.13,0),o=ae(i,0,-.205,0),a=ae(o),l=ae(a);l.scale.x=n;let c=F(new it(1,32,22),De.shade,l,"arm");c.scale.set(.078,.084,.064);let h=F(new it(1,24,16),De.shade,l,"arm");h.scale.set(.05,.03,.045),h.position.set(.02,.05,-.01);let f=ae(l);f.rotation.order="YXZ",[0,1,2].forEach(()=>F(new Lt,De.shade,f,"arm"));let u=ae(l);F(new Oi(.024,.036,6,14),De.shade,u,"arm").position.y=-.026;let d=ae(l),g=ae(d);g.scale.x=n;let _={g:e,elbow:i,upper:t,fore:s,hand:o,handUp:a,side:l,palm:c,fingers:f,thumb:u,holdIn:d,holdFix:g,wrist:r,s:n,grip:"",upright:0};return hi(_,"open"),_}var jh=new Map,fx=new Oi(.02,.05,6,14);function rp(n,e,t=.022){let i=n.toFixed(3)+":"+e.toFixed(2)+":"+t;return jh.has(i)||jh.set(i,new $t(n,t,12,24,e)),jh.get(i)}function hi(n,e,t=.09,i={}){let s=[e,t,i.dz,i.dy,i.dt,i.w,i.h,i.rf].join(":");if(n.grip===s)return;n.grip=s;let r=n.fingers,o=n.thumb,a=n.holdIn;r.rotation.set(0,0,0),r.position.set(0,0,0),r.scale.set(1,1,1),o.rotation.set(0,0,0),o.position.set(0,0,0),a.position.set(0,0,0),a.rotation.set(0,0,0);let l=r.children,c=(h,f,u,d,g)=>l.forEach((_,p)=>{_.geometry=rp(h+(g?g[p]:0),f[p],d),_.position.set(0,0,u[p]),_.rotation.set(0,0,0)});if(e==="wrap"){let h=new x(.005,-.005,t+.045+(i.dz||0));c(t+.016,[Math.PI*.8,Math.PI*.86,Math.PI*.72],[-.036,.002,.04],.022,i.rf),r.rotation.set(Math.PI/2,Math.PI*.32,0),r.position.copy(h);let f=Math.PI*.74,u=t+.026+(i.dt||0);o.position.set(h.x+Math.cos(f)*u,h.y+.03,h.z+Math.sin(f)*u),o.rotation.set(.35,0,-.5),a.position.copy(h)}else if(e==="flat"){let h=i.w||.13,f=i.t||.018,u=new x(0,0,.064+f/2+(i.dz||0)),d=f/2+.017;c(d,[Math.PI*1.08,Math.PI*1.12,Math.PI*1.02],[-.036,.002,.04],.02),r.rotation.set(Math.PI/2,Math.PI/2,0),r.position.set(u.x+h/2-d+.022,u.y,u.z),o.position.set(u.x-h/2-.006,u.y+.035,u.z+.004),o.rotation.set(0,0,.18),a.position.copy(u)}else if(e==="cradle"){let h=i.h||.12;c(.05,[Math.PI*.42,Math.PI*.46,Math.PI*.4],[-.034,0,.034],.021),r.rotation.set(Math.PI/2,-Math.PI*.5,0),r.position.set(0,.03,.03),o.position.set(-.06,.05,.02),o.rotation.set(.2,0,.5),a.position.set(0,.084+h,.01)}else if(e==="peace")l.forEach((h,f)=>{f<2?(h.geometry=fx,h.position.set(f?.024:-.022,.118,.012),h.rotation.set(-.12,0,f?-.22:.24)):(h.geometry=rp(.026,Math.PI*1.25,.02),h.position.set(.035,.03,.052),h.rotation.set(0,Math.PI/2,0))}),o.position.set(-.03,.03,.06),o.rotation.set(1,0,-1.4);else if(e==="fist"){let h=new x(0,-.01,.05);c(.026,[Math.PI*1.3,Math.PI*1.35,Math.PI*1.2],[-.032,0,.032],.02),r.rotation.set(Math.PI/2,Math.PI*.42,0),r.position.copy(h),o.position.set(-.045,.035,.07),o.rotation.set(1,0,-1.3),a.position.copy(h)}else e==="pinch"?(c(.04,[Math.PI*.62,Math.PI*.55,Math.PI*.45],[-.026,0,.026],.02),r.rotation.set(0,Math.PI/2,Math.PI*.12),r.position.set(0,.04,.05),o.position.set(-.05,.05,.05),o.rotation.set(.2,0,-2.4),a.position.set(0,.09+(i.dy||0),.06)):(c(.045,[Math.PI*.45,Math.PI*.5,Math.PI*.42],[-.034,0,.034],.021),r.rotation.set(0,0,-Math.PI*.22),r.position.set(.012,-.03,0),o.position.set(-.055,0,.035),o.rotation.set(.4,0,-.75))}var on=kp(-1),zt=kp(1),Jn=ae(_n,0,.74,0),ut=ae(Jn,0,.5,0),Ql=F(new Ze(1.28,1.08,1,7,$n),De.shell,ut,"head"),Bp=F(new Ze(1.12,1.08,.98,7,Kl),De.shell,ut,"head"),Au=F(Hs(1,.68,0,0,Ei,$n,.004),$l,ut,"head"),Ru=F(Hs(.76,.5,0,-.03,Eu,Kl,.004),$l,ut,"head");Au.castShadow=Ru.castShadow=!1;var au=new qn({color:0,emissive:new ge("#34d399"),emissiveIntensity:1.4,roughness:.4}),ec=[-1,1].map(n=>{let e=F(new it(.135,32,20),De.shade,ut,"head");e.position.set(n*.655,-.02,0),e.scale.set(.55,1,1);let t=F(new $t(.075,.012,10,36),au,e,"head");return t.rotation.y=Math.PI/2,t.position.x=n*.118,t.scale.set(1/.55*.55,1,1),t.castShadow=!1,e}),Zr=ae(ut,0,.5,0),Vo=F(new He(.026,.032,.28,14),De.shade,Zr,"antenna");Vo.position.y=.14;var Br=F(new it(.066,24,16),De.led,Zr,"antenna");Br.position.y=.3;var Hp=ot(128,128,Yl([[0,"rgba(255,255,255,1)"],[.25,"rgba(255,255,255,0.45)"],[1,"rgba(255,255,255,0)"]])),ps=new Is(new Ps({map:Hp,color:3462041,transparent:!0,depthWrite:!1,blending:_i,opacity:.9}));ps.scale.setScalar(.5);ps.userData.noHit=!0;Br.add(ps);var Ws=new Is(ps.material.clone());Ws.scale.setScalar(.42);Ws.userData.noHit=!0;Ws.position.z=.06;jl.add(Ws);var Ko=new zs(3462041,.9,2.2,2);Ko.position.set(0,-.05,.85);ut.add(Ko);var Vp=ae(ut,0,.54,0),Go=ae(ut,0,.02,.5),dx=ae(ut),Gs=ae(gt),op=ae(gt),ap=ae(gt),Ti=ae(ut,.27,.12,.42);{let n=[new x(0,0,0),new x(.05,.16,.03),new x(-.02,.34,.05),new x(.07,.52,.04),new x(.16,.66,.02)],e=new ss(n);F(new Ar(e,40,.022,8),ie("#16a34a",{roughness:.6}),Ti,"plant");let t=(r,o,a,l)=>{let c=e.getPoint(r),h=F(new it(1,18,12),ie(l,{roughness:.5}),Ti,"plant");h.position.copy(c),h.scale.set(.13*a,.045*a,.06*a),h.rotation.set(.2,0,o),h.translateX(.1*a*Math.sign(o))};t(.3,.6,1,"#22c55e"),t(.52,-.7,.9,"#4ade80"),t(.74,.5,.8,"#22c55e");let i=e.getPoint(1),s=ae(Ti,i.x,i.y,i.z);for(let r=0;r<6;r++){let o=r/6*Math.PI*2,a=F(new it(.055,16,12),ie("#f9a8d4",{roughness:.5,sheen:1,sheenColor:new ge("#fff")}),s,"plant");a.position.set(Math.cos(o)*.065,Math.sin(o)*.065,0),a.scale.z=.5}F(new it(.04,16,12),ie("#fde047",{roughness:.6}),s,"plant").position.z=.02,s.rotation.x=-.4}Ti.scale.setScalar(.001);Ti.visible=!1;var $o=ae(Mt);{let n=ie("#22c55e",{roughness:.7,clearcoat:0}),e=ie("#16a34a",{roughness:.7,clearcoat:0});for(let t=0;t<26;t++){let i=fe(0,Math.PI*2),s=fe(.38,1.05),r=ae($o,Math.cos(i)*s-.15,0,Math.sin(i)*s*.8);for(let o=0;o<3;o++){let a=F(new Fi(.018,fe(.08,.17),5),o%2?n:e,r);a.position.set(fe(-.03,.03),.05,fe(-.03,.03)),a.rotation.z=fe(-.4,.4),a.rotation.x=fe(-.3,.3)}if(t%6===0){let o=F(new it(.022,10,8),ie("#f8fafc"),r);o.position.set(0,.14,0),F(new it(.01,8,6),ie("#fde047"),o).position.z=.016}}}$o.scale.setScalar(.001);$o.visible=!1;function wl(n,e,t=512,i=256,s){return ot(t,i,(r,o,a)=>{r.fillStyle=n,r.fillRect(0,0,o,a),e&&e(r,o,a)},s?{repeat:s}:{})}var Gp=(n,e,t,i,s="\xA3")=>{n.fillStyle="#fbbf24",n.beginPath(),n.arc(e,t,i,0,7),n.fill(),n.strokeStyle="#b45309",n.lineWidth=i*.12,n.beginPath(),n.arc(e,t,i*.72,0,7),n.stroke(),n.fillStyle="#92400e",n.font=`800 ${i*1.1}px 'DM Sans', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText(s,e,t+i*.06)},px=(n,e,t)=>{n.fillStyle="#1e3a8a";for(let i=t*.06;i<t;i+=t/5.2)n.fillRect(0,i,e,t/14)},mx=(n,e,t)=>{let i=jo(7);for(let s=0;s<26;s++){let r=i()*e,o=i()*t,a=10+i()*14;n.fillStyle="#15803d",n.beginPath(),n.ellipse(r+a,o+a*.6,a*.9,a*.35,.6,0,7),n.fill(),n.fillStyle=s%3?"#fde68a":"#fff7ed";for(let l=0;l<5;l++){let c=l/5*Math.PI*2;n.beginPath(),n.arc(r+Math.cos(c)*a*.55,o+Math.sin(c)*a*.55,a*.45,0,7),n.fill()}n.fillStyle="#ea580c",n.beginPath(),n.arc(r,o,a*.28,0,7),n.fill()}};function jo(n){return()=>{n|=0,n=n+1831565813|0;let e=Math.imul(n^n>>>15,1|n);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296}}var Hr="\uFF71\uFF72\uFF73\uFF74\uFF75\uFF76\uFF77\uFF78\uFF79\uFF7A\uFF7B\uFF7C\uFF7D\uFF7E\uFF7F\uFF80\uFF81\uFF82\uFF83\uFF84\uFF85\uFF86\uFF87\uFF88\uFF89\uFF8A\uFF8B\uFF8C\uFF8D\uFF8E\uFF8F\uFF90\uFF91\uFF92\uFF93\uFF94\uFF95\uFF96\uFF97\uFF98\uFF99\uFF9A\uFF9B\uFF9C\uFF9D0123456789\xA3$";function Wp(n,e,t,i={}){let s=ot(n,e,d=>{d.fillStyle="#000",d.fillRect(0,0,n,e)},i.repeat?{repeat:i.repeat}:{}),r=s.image,o=r.getContext("2d"),a=Math.floor(n/t),l=Math.ceil(e/t),c=jo(i.seed||17),h=Array.from({length:a},()=>({y:-c()*l,v:.5+c()*.9})),f=0,u=d=>{if(f+=d,f<1/18)return;let g=f;f=0,o.fillStyle=`rgba(0,0,0,${i.fade??.16})`,o.fillRect(0,0,n,e),o.font=`700 ${t*.92}px 'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Noto Sans JP', 'MS Gothic', monospace`,o.textAlign="center",o.textBaseline="middle",h.forEach((_,p)=>{let m=Math.floor(_.y);_.y+=_.v*g*18*(i.speed||1);let b=Math.floor(_.y);if(b<0||b===m)return;let y=p*t+t/2,E=b*t+t/2,L=Hr[Math.floor(Math.random()*Hr.length)];o.save(),o.translate(y,E-t),o.scale(-1,1),o.fillStyle=i.tail||"#16a34a",o.fillText(L,0,0),o.restore(),o.save(),o.translate(y,E),o.scale(-1,1),o.fillStyle=i.head||"#dcfce7",o.fillText(Hr[Math.floor(Math.random()*Hr.length)],0,0),o.restore(),b>l+4&&Math.random()<.08&&(_.y=-Math.random()*6,_.v=.5+Math.random()*.9)}),s.needsUpdate=!0};for(let d=0;d<90;d++)u(1/17);return{tex:s,step:u}}var Xp=Wp(256,256,16,{seed:1,fade:.14}),Xs={tee:{base:"#10b981",sleeve:"#10b981",hem:"#047857",front:(n,e,t)=>Gp(n,e*.5,t*.46,t*.2)},stripes:{base:"#f8fafc",sleeve:"#f8fafc",hem:"#1e3a8a",all:px},hawaiian:{base:"#f97316",sleeve:"#f97316",hem:"#c2410c",all:mx,front:(n,e,t)=>{n.fillStyle="rgba(0,0,0,0.12)",n.fillRect(e*.495,0,e*.012,t),n.fillStyle="#fff7ed",[.25,.5,.75].forEach(i=>{n.beginPath(),n.arc(e*.52,t*i,7,0,7),n.fill()})}},hoodie:{base:"#64748b",sleeve:"#64748b",long:!0,hem:"#475569",front:(n,e,t)=>{n.fillStyle="#4b5a70",n.beginPath(),n.moveTo(e*.3,t*.95),n.lineTo(e*.34,t*.55),n.lineTo(e*.66,t*.55),n.lineTo(e*.7,t*.95),n.closePath(),n.fill(),n.strokeStyle="#f1f5f9",n.lineWidth=7,n.lineCap="round",n.beginPath(),n.moveTo(e*.45,0),n.lineTo(e*.44,t*.34),n.moveTo(e*.55,0),n.lineTo(e*.56,t*.3),n.stroke()}},varsity:{base:"#1e3a8a",sleeve:"#f1f5f9",long:!0,hem:"#f8fafc",front:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.42}px Fredoka, 'DM Sans', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("S",e*.32,t*.42),[.2,.42,.64].forEach(i=>{n.beginPath(),n.arc(e*.56,t*i,8,0,7),n.fill()}),n.fillRect(0,t*.86,e,t*.04),n.fillRect(0,t*.93,e,t*.04)},all:(n,e,t)=>{n.fillStyle="#f8fafc",n.fillRect(0,t*.86,e,t*.04),n.fillRect(0,t*.93,e,t*.04)}},puffer:{base:"#0ea5e9",sleeve:"#0ea5e9",long:!0,hem:"#0369a1",puffy:!0,extra:"puffer_collar",all:(n,e,t)=>{for(let i=0;i<t;i+=t/6){let s=n.createLinearGradient(0,i,0,i+t/6);s.addColorStop(0,"rgba(255,255,255,0.18)"),s.addColorStop(.55,"rgba(255,255,255,0)"),s.addColorStop(1,"rgba(0,0,0,0.22)"),n.fillStyle=s,n.fillRect(0,i,e,t/6)}},front:(n,e,t)=>{n.fillStyle="#e2e8f0",n.fillRect(e*.495,0,e*.012,t)}},denim:{base:"#3b6ea5",sleeve:"#3b6ea5",long:!0,hem:"#284f78",all:(n,e,t)=>{n.strokeStyle="rgba(255,255,255,0.08)",n.lineWidth=2;for(let i=-t;i<e;i+=6)n.beginPath(),n.moveTo(i,0),n.lineTo(i+t,t),n.stroke()},front:(n,e,t)=>{n.strokeStyle="#f59e0b",n.setLineDash([6,5]),n.lineWidth=3,[[.28,.25],[.6,.25]].forEach(([i,s])=>{n.strokeRect(e*i,t*s,e*.12,t*.2)}),n.beginPath(),n.moveTo(e*.5,0),n.lineTo(e*.5,t),n.stroke(),n.setLineDash([]),n.fillStyle="#d1d5db",[.2,.45,.7].forEach(i=>{n.beginPath(),n.arc(e*.52,t*i,6,0,7),n.fill()})}},football:{base:"#16a34a",sleeve:"#f8fafc",hem:"#f8fafc",all:(n,e,t)=>{n.fillStyle="#15803d";for(let i=0;i<e;i+=40)n.fillRect(i,0,20,t)},front:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.55}px -apple-system, Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("10",e*.5,t*.5)},back:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.25}px -apple-system, Arial`,n.textAlign="center",n.fillText("STASH",e/2,t*.3),n.font=`800 ${t*.5}px -apple-system, Arial`,n.fillText("10",e/2,t*.75)}},tiedye:{base:"#f472b6",sleeve:"#f472b6",hem:"#be185d",all:(n,e,t)=>{let i=["#f472b6","#fde047","#60a5fa","#a78bfa","#34d399"];for(let s=Math.max(e,t);s>0;s-=18){n.fillStyle=i[Math.floor(s/18)%i.length],n.beginPath();for(let r=0;r<Math.PI*2;r+=.1){let o=s+Math.sin(r*6+s*.05)*10;n.lineTo(e/2+Math.cos(r)*o,t*.45+Math.sin(r)*o*.8)}n.fill()}}},founderjacket:{base:"#6b4226",sleeve:"#6b4226",long:!0,hem:"#4a2c18",extra:"founder_collar",leather:!0,open:.13,all:(n,e,t)=>{let i=jo(11);for(let s=0;s<2600;s++)n.fillStyle=i()<.5?"rgba(255,236,214,0.05)":"rgba(40,20,8,0.28)",n.fillRect(i()*e,i()*t,1.5,1.5);n.strokeStyle="rgba(255,236,214,0.07)",n.lineWidth=2;for(let s=0;s<9;s++){let r=i()*t,o=i()*e;n.beginPath(),n.moveTo(o,r),n.quadraticCurveTo(o+30,r-6,o+60+i()*40,r+2),n.stroke()}},front:(n,e,t)=>{let s=e*.37,r=e*(.5+.13);n.fillStyle="#16181d",n.fillRect(s,-t*.2,r-s,t*1.4),[[s,1],[r,-1]].forEach(([o,a])=>{let l=n.createLinearGradient(o,0,o+a*e*.05,0);l.addColorStop(0,"rgba(0,0,0,0.6)"),l.addColorStop(1,"rgba(0,0,0,0)"),n.fillStyle=l,n.fillRect(Math.min(o,o+a*e*.05),-t*.2,e*.05,t*1.4)}),n.fillStyle="#16181d",n.beginPath(),n.moveTo(s,-t*.2),n.lineTo(e*.5,t*.08),n.lineTo(r,-t*.2),n.closePath(),n.fill(),[-1,1].forEach(o=>{let a=e*(.5+o*.13);n.fillStyle="#4a2c18",n.beginPath(),n.moveTo(a,-t*.2),n.lineTo(a+o*e*.17,-t*.2),n.lineTo(a+o*e*.03,t*.42),n.lineTo(a,t*.46),n.closePath(),n.fill(),n.strokeStyle="rgba(255,236,214,0.22)",n.lineWidth=3,n.beginPath(),n.moveTo(a+o*e*.17,-t*.2),n.lineTo(a+o*e*.03,t*.42),n.lineTo(a,t*.46),n.lineTo(a,t*1.2),n.stroke(),n.strokeStyle="#a8a29e",n.lineWidth=3,n.setLineDash([5,4]),n.beginPath(),n.moveTo(a+o*7,t*.48),n.lineTo(a+o*7,t*1.2),n.stroke(),n.setLineDash([])}),Vi(n,e*.24,t*.62,t*.28,{fg:"#fef3c7",dot:"#22c55e"})},back:(n,e,t)=>{Vi(n,e/2,t*.42,t*.5,{fg:"#fef3c7",dot:"#22c55e"})}},suit:{base:"#111827",sleeve:"#111827",long:!0,hem:"#030712",front:(n,e,t)=>{n.fillStyle="#f8fafc",n.beginPath(),n.moveTo(e*.38,0),n.lineTo(e*.62,0),n.lineTo(e*.5,t*.72),n.closePath(),n.fill(),n.fillStyle="#dc2626",n.beginPath(),n.moveTo(e*.47,t*.04),n.lineTo(e*.53,t*.04),n.lineTo(e*.545,t*.5),n.lineTo(e*.5,t*.62),n.lineTo(e*.455,t*.5),n.closePath(),n.fill(),n.strokeStyle="#374151",n.lineWidth=5,n.beginPath(),n.moveTo(e*.36,0),n.lineTo(e*.48,t*.75),n.moveTo(e*.64,0),n.lineTo(e*.52,t*.75),n.stroke(),n.fillStyle="#4b5563",[.8,.92].forEach(i=>{n.beginPath(),n.arc(e*.5,t*i,7,0,7),n.fill()})}}};var Qh=new Map;function lp(n,e,t){n.save(),n.translate(0,e*.1),n.scale(1,.68),t(),n.restore()}function cp(n,e,t){if(e&&t){n.roughness!==.34&&(n.roughness=.34,n.clearcoat=.55,n.sheen=.08,n.needsUpdate=!0);return}let i=e?.78:.42,s=e?.04:.6,r=e?.22:0;n.roughness===i&&n.sheen===r||(n.roughness=i,n.clearcoat=s,n.sheen=r,n.sheenColor=new ge("#ffffff"),n.sheenRoughness=.6,n.needsUpdate=!0)}function qp(n,e,t=1){let i=n+"@"+t;if(Qh.has(i))return Qh.get(i);let s=(f,u,d)=>{f.save(),f.translate(u/2,0),f.scale(1/t,1),f.translate(-u/2,0),d(),f.restore()},r={roughness:.78,clearcoat:.04,sheen:.22,sheenColor:new ge("#ffffff"),sheenRoughness:.6,clippingPlanes:[Zo],clipShadows:!0},o=e.all?wl(e.base,e.all,256,256):null,a=new We({color:"#ffffff",map:o||wl(e.base,null,8,8),...r}),l=new We({color:"#ffffff",map:wl(e.base,(f,u,d)=>{e.all&&e.all(f,u,d),e.front&&lp(f,d,()=>s(f,u,()=>e.front(f,u,d)))}),...r}),c=e.back?new We({color:"#ffffff",map:wl(e.base,(f,u,d)=>lp(f,d,()=>s(f,u,()=>e.back(f,u,d)))),...r}):a,h=[a,a,a,a,l,c];return e.leather&&h.forEach(f=>{f.roughness=.34,f.clearcoat=.55,f.clearcoatRoughness=.35,f.sheen=.08}),Qh.set(i,h),h}var Dt=new Map,Yp=[];function ki(n,e){Yp.push({obj:n,fn:e})}function Dl(n,e,t,i,s=20){return F(new Fi(n,e,s),t,i,"item")}function hp(n,e,t,i=1){let s=ae(n);return[-1,1].forEach(r=>{let o=Dl(.13*i,.23*i,ie(e,{roughness:.5}),s);o.position.x=r*.11*i,o.rotation.z=r*Math.PI/2,o.scale.z=.55}),F(new it(.058*i,16,12),ie(t),s,"item"),s}function nn(n,e,t,i,s=!1,r=64){let o=new ss(n,s);return F(new Ar(o,r,e,10,s),t,i,"item")}function Zp(n,e,t,i,s){let r=F(new it(1,40,20,0,Math.PI*2,0,Math.PI/2),i,s,"item");return r.scale.set(n,e,t),r}var up=ot(256,32,(n,e,t)=>{n.fillStyle="#000",n.fillRect(0,0,e,t),n.strokeStyle="#fff",n.lineWidth=6;for(let i=0;i<8;i++)n.beginPath(),n.ellipse(i*32+16,t/2,13,9,0,0,7),n.stroke()},{linear:!0,repeat:[18,1]}),hn={full:{key:"f",half:Ei,r:$n,screenTop:.34,pods:!1},pods:{key:"p",half:Ei,r:$n,screenTop:.34,pods:!0},baby:{key:"b",half:Eu,r:Kl,screenTop:.22,pods:!1}},Jp=new x(0,1,0),fp=new x,gx=new x,Wo=n=>e=>Gi(e,n.half,n.r),Zn=n=>Gi(gx.set(n.x,n.y-ui,n.z),rn,sn);function yx(n,e,t,i,s=2){let r=0,o=s;for(let a=0;a<28;a++){let l=(r+o)/2;fp.copy(t).multiplyScalar(l).add(e),n(fp)<i?r=l:o=l}return t.clone().multiplyScalar((r+o)/2).add(e)}function us(n,e,t,i=0){let s=new x(0,n.half[1]-n.r,0);return yx(Wo(n),s,new x(Math.cos(t)*Math.sin(e),Math.sin(t),Math.cos(t)*Math.cos(e)),i)}function lu(n,e,t,i=0){let s=-1.45,r=Math.PI/2;for(let o=0;o<24;o++){let a=(s+r)/2;us(n,e,a,i).y<t?s=a:r=a}return(s+r)/2}var Or=(n,e,t,i=0)=>us(n,e,lu(n,e,t,i),i);function Vr(n,e,t=.002){let i=new x,s=(r,o,a)=>n(i.set(e.x+r,e.y+o,e.z+a));return new x(s(t,0,0)-s(-t,0,0),s(0,t,0)-s(0,-t,0),s(0,0,t)-s(0,0,-t)).normalize()}function fs(n,e,t){for(let i=0;i<6;i++){let s=n(e)-t;if(Math.abs(s)<1e-4)break;e.addScaledVector(Vr(n,e),-s)}return e}var dp=(n,e)=>(n.quaternion.setFromUnitVectors(Jp,e.clone().normalize()),n),Xo=n=>Array.from({length:n},(e,t)=>-Math.PI+2*Math.PI*t/n);function Hi(n,e=!0){let t=n[0].length,i=e?t+1:t,s=n.length,r=new Float32Array(i*s*3),o=new Float32Array(i*s*2),a=[];for(let c=0;c<s;c++)for(let h=0;h<i;h++){let f=n[c][h%t],u=c*i+h;r[u*3]=f.x,r[u*3+1]=f.y,r[u*3+2]=f.z,o[u*2]=h/(i-1),o[u*2+1]=c/(s-1)}for(let c=0;c<s-1;c++)for(let h=0;h<i-1;h++){let f=c*i+h,u=f+1,d=f+i,g=d+1;a.push(f,u,d,u,g,d)}let l=new Lt;if(l.setAttribute("position",new gn(r,3)),l.setAttribute("uv",new gn(o,2)),l.setIndex(a),l.computeVertexNormals(),e){let c=l.attributes.normal;for(let h=0;h<s;h++){let f=h*i,u=f+t,d=c.getX(f)+c.getX(u),g=c.getY(f)+c.getY(u),_=c.getZ(f)+c.getZ(u),p=Math.hypot(d,g,_)||1;c.setXYZ(f,d/p,g/p,_/p),c.setXYZ(u,d/p,g/p,_/p)}}return l}function cs(n,{yb:e,yt:t=null,off:i=.03,n:s=72,m:r=26}){let o=Xo(s),a=typeof i=="function"?i:()=>i,l=o.map(f=>lu(n,f,e(f),a(0,f))),c=o.map(f=>t?lu(n,f,t(f),a(1,f)):Math.PI/2),h=[];for(let f=0;f<=r;f++){let u=f/r;h.push(o.map((d,g)=>us(n,d,Gt(l[g],c[g],u),a(u,d))))}return{geo:Hi(h),rings:h,A:o}}function cu(n,e,{w:t,dy:i=()=>0,thick:s=.022,steps:r=7,closeU:o=!0}){let a=n.map((h,f)=>{let u=n[(f-1+n.length)%n.length],d=n[(f+1)%n.length],_=!o&&(f===0||f===n.length-1)?f===0?n[1].clone().sub(h):h.clone().sub(n[f-1]):d.clone().sub(u);return new x(-_.z,0,_.x).normalize()}),l=(h,f)=>n.map((u,d)=>u.clone().addScaledVector(a[d],t(e[d])*h).add(new x(0,i(h,e[d])+f,0))),c=[];for(let h=0;h<=r;h++)c.push(l(h/r,-s/2));for(let h=r;h>=0;h--)c.push(l(h/r,s/2));return c.push(c[0]),Hi(c,o)}function Vs(n,e,{w:t=.06,t:i=.016,off:s=.022,closed:r=!1,seg:o=90}={}){let l=new ss(e.map(f=>fs(n,f.clone(),s+i/2)),r).getSpacedPoints(o);r&&l.pop();let c=l.length,h=l.map((f,u)=>{let d=fs(n,f.clone(),s+i/2),g=Vr(n,d),_=r||u>0&&u<c-1?l[(u+1)%c].clone().sub(l[(u-1+c)%c]):u===0?l[1].clone().sub(l[0]):l[u].clone().sub(l[u-1]),p=new x().crossVectors(_.normalize(),g).normalize(),m=(b,y)=>d.clone().addScaledVector(p,b*t/2).addScaledVector(g,y*i/2);return[m(1,1),m(1,-1),m(-1,-1),m(-1,1)]});return r&&h.push(h[0]),Hi(h,!0)}function Fo(n,e,t,i,s=.01){let r=n.attributes.position;for(let o=0;o<r.count;o++){let a=r.getX(o),l=r.getY(o),c=r.getZ(o),h=Pt(e<0?(c-(t-i))/i:(t+i-c)/i,0,1);r.setZ(o,c+(e*(qs(rn,sn,a,l-ui)+s)-t)*Math.pow(h,1.5))}return n.computeVertexNormals(),n}function eu(n,e,t,i,s=.062){[-1,1].forEach(o=>{let a=[[.2,i,-.33],[.22,.79,-.12],[.22,.79,.12],[.2,.68,.33],[.2,.5,.34],[.27,.3,.29],[.39,.22,.06],[.35,.23,-.2],[.22,t,-.32]].map(([c,h,f])=>new x(o*c,h,f));F(Vs(Zn,a,{w:s,t:.016,off:.012}),e,n,"item").userData.underHead=!0,F(new Ze(.075,.034,.016,2,.006),De.silver,n,"item").position.copy(fs(Zn,new x(o*.2,.44,.34),.032))}),F(Vs(Zn,[new x(-.2,.57,.33),new x(0,.57,.34),new x(.2,.57,.33)],{w:.03,t:.012,off:.03,seg:30}),e,n,"item"),F(new Ze(.06,.04,.02,2,.008),ie("#0f172a",{roughness:.4}),n,"item").position.copy(fs(Zn,new x(0,.57,.34),.046))}function Vi(n,e,t,i,s={}){let r=(o,a)=>[e+o*i,t+a*i];n.save(),s.bg&&(un(n,e-i/2,t-i/2,i,i,i*.22),n.fillStyle=s.bg,n.fill()),n.fillStyle=s.fg||"#ffffff",n.strokeStyle=s.fg||"#ffffff",n.lineCap="butt",n.lineJoin="round",n.lineWidth=i*.08,n.font=`800 ${i*.66}px 'DM Sans', 'Arial Black', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("$",...r(0,-.08)),n.beginPath(),n.moveTo(...r(-.37,-.04)),n.lineTo(...r(-.17,.16)),n.moveTo(...r(.37,-.04)),n.lineTo(...r(.17,.16)),n.stroke(),n.beginPath(),n.moveTo(...r(-.37,.15)),n.lineTo(...r(0,.35)),n.lineTo(...r(.37,.15)),n.stroke(),n.fillStyle=s.dot||"#22c55e",n.beginPath(),n.arc(...r(.3,-.3),i*.08,0,7),n.fill(),n.restore()}var Kp=(n={})=>ot(256,256,(e,t,i)=>{n.fill&&(e.fillStyle=n.fill,e.fillRect(0,0,t,i)),Vi(e,t/2,i/2,t*(n.size||.86),n)});function hs(n,e,t={}){let i=new tt(t.round?new bi(e/2,40):new yn(e,e),new We({map:Kp(t),transparent:!t.fill&&!t.bg,roughness:t.roughness??.5,clearcoat:t.clearcoat??.3,alphaTest:.05}));return i.userData.part="item",n.add(i),i}function _x(n,e,t=.78,i=1.06){let s=ae(null),r=new yn(1,1,12,16),o=r.attributes.position.array.slice(),a=new We({color:n,roughness:.6,sheen:1,sheenColor:new ge("#ffffff"),sheenRoughness:.5,side:Zt}),l=new We({color:e,roughness:.55,sheen:1,sheenColor:new ge("#ffffff"),sheenRoughness:.5,side:yi}),c=F(r,a,s,"item"),h=F(r,l,s,"item");c.userData.underHead=h.userData.underHead=!0,c.castShadow=!0,h.castShadow=!1;let f=r.attributes.position,u=g=>{for(let _=0;_<f.count;_++){let p=o[_*3]+.5,m=o[_*3+1]+.5,b=Gt(i,.6,m),y=(p-.5)*b,E=Gt(-t,0,m),L=1-m,I=2*p-1,w=-.03-.16*L-.1*(1-I*I)*(.4+L)+Math.sin(g*2.3+m*5+p*3.2)*.03*L+(d.lift||0)*-.25*L*L;f.setXYZ(_,y,E+(d.lift||0)*.12*L*L,w)}f.needsUpdate=!0,r.computeVertexNormals()},d={g:s,shape:u,lift:0};return u(0),s.position.set(0,.79,-.3),ki(s,g=>{s.visible&&s.parent&&s.parent.visible&&u(g)}),s}var wi={matcha:{type:"wrap",r:.095,dz:.005,dt:-.01,rf:[0,-.009,-.018],kind:"drink"},boba:{type:"wrap",r:.088,dz:.005,dt:-.01,rf:[0,0,-.009],kind:"drink"},coffee:{type:"wrap",r:.08,dz:.005,dt:-.01,rf:[0,0,-.012],kind:"drink"},icecream:{type:"wrap",r:.052,dz:.005,rf:[0,-.015,-.024],kind:"icecream"},coin:{type:"pinch",dy:.024,kind:"coin"},receipt:{type:"pinch",dy:-.03,kind:"receipt"},balloon:{type:"fist",kind:"balloon"},phone:{type:"flat",w:.13,t:.018,kind:"phone"},piggy:{type:"cradle",h:.122,kind:"piggy"}};function pp(n,e){let t=ae(null,0,-n.half[1],0),i=n.screenTop,s=ot(1024,256,(p,m,b)=>{p.fillStyle=e.crown,p.fillRect(0,0,m,b),p.fillStyle="rgba(255,255,255,0.05)";for(let y=0;y<b;y+=4)p.fillRect(0,y,m,1);p.strokeStyle=e.seam,p.lineWidth=5;for(let y=0;y<=6;y++)p.beginPath(),p.moveTo(y*m/6,b),p.lineTo(y*m/6,0),p.stroke();p.fillStyle=e.seam;for(let y=0;y<6;y++)p.beginPath(),p.arc((y+.5)*m/6,b*.2,4,0,7),p.fill();(e.backward?[0,m]:[m*.5]).forEach(y=>{p.save(),p.translate(y,b*.6),p.scale(.62,1),Vi(p,0,0,b*.48,e.logo),p.restore()}),e.extra&&e.extra(p,m,b)}),r=p=>i+.04-.11*(1-Math.cos(p))/2,o=cs(n,{yb:r,off:p=>.026+.018*Math.sin(p*Math.PI)}),a=new We({map:s,roughness:.78,clearcoat:.05,sheen:.4,side:mt});F(o.geo,a,t,"item");let l=ie(e.brim,{roughness:.7,side:mt});F(new it(.036,16,12),l,t,"item").position.copy(us(n,0,Math.PI/2,.035)),nn(o.rings[0],.012,l,t,!0,144);let c=e.backward?Math.PI:0,h=p=>p-c,f=Array.from({length:41},(p,m)=>c+Gt(-1.3,1.3,m/40)),u=f.map(p=>Or(n,p,r(p)+.01,.04)),d=p=>(e.backward?.3:.36)*Math.pow(Math.max(0,Math.cos(h(p)/1.3*Math.PI/2)),.55)+.004,g=(p,m)=>(e.backward?-.02*p:-.06*p-.03*p*p)-.05*(h(m)/1.3)*(h(m)/1.3)*p,_=F(cu(u,f,{closeU:!1,w:d,dy:g,thick:.024}),l,t,"item");if(_.castShadow=!0,e.edge){let p=f.map((m,b)=>{let y=u[b],E=new x(y.x,0,y.z).normalize();return y.clone().addScaledVector(E,d(m)-.004).add(new x(0,g(1,m)-.006,0))});nn(p,.009,new qn({color:"#052e16",emissive:new ge(e.edge),emissiveIntensity:1.6}),t,!1,80)}return t}var Ur={bow:(n=hn.full)=>{let e=ae(null,0,-n.half[1],0),t=Or(n,.95,n.half[1]-.075,.02),i=Vr(Wo(n),t),s=hp(e,"#f472b6","#db2777");return s.position.copy(t).addScaledVector(i,.042),s.quaternion.setFromUnitVectors(new x(0,0,1),i),s.rotateZ(-.4),e},beanie:(n=hn.full)=>{let e=ae(null,0,-n.half[1],0),t=n.screenTop,i=(u,d,g)=>ot(1024,32,(_,p,m)=>{_.fillStyle=u,_.fillRect(0,0,p,m);let b=p/g;for(let y=0;y<g;y++){let E=_.createLinearGradient(y*b,0,(y+1)*b,0);E.addColorStop(0,d),E.addColorStop(.5,u),E.addColorStop(1,d),_.fillStyle=E,_.fillRect(y*b,0,b,m)}}),s=u=>t+.035-.14*(1-Math.cos(u))/2,r=cs(n,{yb:s,off:u=>.028+.05*u*u});F(r.geo,new We({map:i("#f97316","#dc5f0c",70),roughness:.95,sheen:1,sheenColor:new ge("#fed7aa"),sheenRoughness:.7,side:mt}),e,"item");let o=cs(n,{yb:u=>s(u)-.015,yt:u=>s(u)+.12,off:.062,m:6}),a=new We({map:i("#c2410c","#9a3412",90),roughness:.95,sheen:1,sheenColor:new ge("#fdba74"),sheenRoughness:.7,side:mt});F(o.geo,a,e,"item"),[o.rings[0],o.rings[o.rings.length-1]].forEach(u=>nn(u,.026,a,e,!0,144));let l=new it(.11,32,24),c=l.attributes.position,h=jo(3);for(let u=0;u<c.count;u++){let d=1+(h()-.5)*.16;c.setXYZ(u,c.getX(u)*d,c.getY(u)*d,c.getZ(u)*d)}l.computeVertexNormals();let f=us(n,0,Math.PI/2,.078);return F(l,ie("#fdba74",{roughness:1,clearcoat:0,sheen:1,sheenColor:new ge("#fff7ed")}),e,"item").position.copy(f).add(new x(0,.085,0)),e},cap:(n=hn.full)=>pp(n,{crown:"#2563eb",seam:"#1e40af",brim:"#1e3a8a",logo:{fg:"#ffffff",dot:"#4ade80"}}),foundercap:(n=hn.full)=>pp(n,{crown:"#0d0f12",seam:"#1f2937",brim:"#08090b",logo:{fg:"#ffffff",dot:"#22c55e"},backward:!0,edge:"#22c55e",extra:(e,t,i)=>{e.fillStyle="#050608",e.beginPath(),e.ellipse(t*.5,i,t*.055,i*.3,0,Math.PI,0),e.fill(),e.fillStyle="#374151",un(e,t*.43,i*.84,t*.14,i*.07,6),e.fill(),e.fillStyle="#9ca3af",[.455,.48,.505,.53].forEach(s=>{e.beginPath(),e.arc(t*s,i*.875,3.5,0,7),e.fill()}),e.save(),e.translate(t*.5,i*.52),e.scale(.62,1),Vi(e,0,0,i*.42,{fg:"#ffffff",dot:"#22c55e"}),e.restore()}}),bucket:(n=hn.full)=>{let e=ae(null,0,-n.half[1],0),t=n.screenTop,i=ot(512,128,(c,h,f)=>{c.fillStyle="#84cc16",c.fillRect(0,0,h,f),c.fillStyle="rgba(0,0,0,0.07)";for(let u=0;u<h;u+=3)c.fillRect(u,0,1,f);for(let u=0;u<f;u+=3)c.fillRect(0,u,h,1)}),s=new We({map:i,roughness:.85,sheen:.5,side:mt}),r=c=>t+.03-.05*(1-Math.cos(c))/2,o=cs(n,{yb:r,off:c=>.034+.03*c});F(o.geo,s,e,"item");let a=cs(n,{yb:c=>r(c)+.005,yt:c=>r(c)+.065,off:.05,m:3});F(a.geo,ie("#4d7c0f",{roughness:.7,side:mt}),e,"item");let l=F(cu(o.rings[0],o.A,{w:()=>.21,dy:c=>-.075*c-.025*c*c,thick:.026}),s,e,"item");return l.castShadow=!0,e},headphones:(n=hn.full)=>{let e=ae(null,0,-n.half[1],0),t=Wo(n),i=-.02,s=n.pods?.745:n.half[0]+.004,r=s+.095,o=ie("#1f2937",{roughness:.38,clearcoat:.6}),a=ie("#f43f5e",{roughness:.7,sheen:.6}),l=[];for(let f=0;f<=20;f++){let u=Gt(.22,Math.PI-.22,f/20);l.push(us(n,u<Math.PI/2?Math.PI/2:-Math.PI/2,u<Math.PI/2?u:Math.PI-u,.05))}F(Vs(t,l,{w:.1,t:.04,off:.03,seg:80}),o,e,"item");let c=F(new Oi(.032,.34,6,16),a,e,"item");c.rotation.z=Math.PI/2,c.position.copy(us(n,0,Math.PI/2,.034)),c.scale.set(1,1,1.3);let h=new We({map:Kp({fill:"#1f2937",size:.62}),roughness:.4,clearcoat:.6});return[-1,1].forEach(f=>{let u=l[f>0?0:l.length-1],d=F(new He(.17,.17,.13,40),[o,h,h],e,"item");d.rotation.z=Math.PI/2,d.rotation.x=f>0?0:Math.PI,d.position.set(f*r,i,0);let g=F(new He(.135,.135,.032,32),a,e,"item");g.rotation.z=Math.PI/2,g.position.set(f*(s+.016),i,0),nn([u,new x(f*Gt(u.x*f,r,.6),Gt(u.y,i+.17,.55),0),new x(f*r,i+.165,0)],.022,De.silver,e,!1,16)}),e},crown:(n=hn.full)=>{let e=ae(null,0,-n.half[1],0),t=De.gold,i=Xo(72),s=n.half[1]-.075,r=.16,o=i.map(l=>Or(n,l,s,.022)),a=(l,c)=>o.map(h=>new x(h.x*l,h.y+c,h.z*l));F(Hi([a(1,0),a(1.03,r*.5),a(1.05,r)]),t,e,"item"),F(Hi([a(.985,0),a(1.015,r*.5),a(1.035,r)]),ie("#a16207",{roughness:.5,metalness:.6,side:Zt}),e,"item"),nn(a(1.005,.004),.017,t,e,!0,144),nn(a(1.045,r),.015,t,e,!0,144);for(let l=0;l<8;l++){let c=Math.round((l+.5)*72/8)%72,h=a(1.045,r)[c],f=new x(h.x,0,h.z).normalize(),u=ae(e);u.position.copy(h),dp(u,Jp.clone().addScaledVector(f,.22));let d=Dl(.05,.16,t,u,4);d.position.y=.075,d.rotation.y=Math.PI/4,F(new it(.026,12,10),t,u,"item").position.y=.165}return[["#ef4444",0],["#3b82f6",.62],["#10b981",-.62]].forEach(([l,c])=>{let h=Math.round((c+Math.PI)/(2*Math.PI)*72)%72,f=a(1.03,r*.48)[h],u=new x(f.x,0,f.z).normalize(),d=F(new Ro(.042),new We({color:l,roughness:.05,metalness:.1,clearcoat:1,emissive:l,emissiveIntensity:.25}),e,"item");d.position.copy(f).addScaledVector(u,.012),d.scale.set(1,1.2,.55),d.lookAt(d.position.clone().add(u))}),e},hoodie_hood:()=>{let n=ae(null),e=ie("#64748b",{roughness:.85,clearcoat:0,sheen:.6}),t=[[-.34,.7,.16],[-.36,.76,-.06],[-.22,.79,-.26],[0,.8,-.32],[.22,.79,-.26],[.36,.76,-.06],[.34,.7,.16]].map(([s,r,o])=>fs(Zn,new x(s,r,o),.085));nn(t,.08,e,n,!1,48).userData.underHead=!0;let i=ie("#e2e8f0",{roughness:.8});return[-1,1].forEach(s=>{let r=fs(Zn,new x(s*.1,.7,.33),.04),o=fs(Zn,new x(s*.11,.55,.34),.04);nn([r,r.clone().lerp(o,.5),o],.009,i,n,!1,10),F(new it(.016,10,8),i,n,"item").position.copy(o)}),n},bowtie:()=>{let n=hp(null,"#f43f5e","#be123c",.72);return n.position.set(0,.6,.36),n},scarf:()=>{let n=ae(null),e=ie("#10b981",{roughness:.9,clearcoat:0,sheen:1,sheenColor:new ge("#a7f3d0")}),t=F(new $t(.37,.078,16,48),e,n,"item");t.rotation.x=Math.PI/2,t.scale.set(1.06,.84,1),t.position.y=.735;let i=F(new Ze(.14,.34,.05,3,.02),ie("#047857",{roughness:.9,clearcoat:0}),n,"item");return i.position.set(.17,.57,.335),i.rotation.z=.14,n},chain:()=>{let n=ae(null),e=[];for(let s=0;s<24;s++){let r=s/24*Math.PI*2,o=Math.max(0,Math.cos(r));e.push(new x(Math.sin(r)*.31,.765-.2*Math.pow(o,1.6),Math.cos(r)*.3+.035))}let t=De.gold.clone();t.bumpMap=up,t.bumpScale=2,nn(e,.018,t,n,!0,120);let i=F(new He(.068,.068,.022,32),De.gold,n,"item");return i.rotation.x=Math.PI/2,i.position.set(0,.5,.345),n},chain67:()=>{let n=ae(null),e=[];for(let u=0;u<24;u++){let d=u/24*Math.PI*2,g=Math.max(0,Math.cos(d));e.push(new x(Math.sin(d)*.31,.765-.17*Math.pow(g,1.6),Math.cos(d)*.3+.04))}let t=De.silver.clone();t.bumpMap=up,t.bumpScale=3,nn(e,.022,t,n,!0,120);let i=ae(n,0,.6,.35),s=new Tn,r=.24,o=.16,a=.045;s.moveTo(-r/2+a,-o/2),s.lineTo(r/2-a,-o/2),s.quadraticCurveTo(r/2,-o/2,r/2,-o/2+a),s.lineTo(r/2,o/2-a),s.quadraticCurveTo(r/2,o/2,r/2-a,o/2),s.lineTo(-r/2+a,o/2),s.quadraticCurveTo(-r/2,o/2,-r/2,o/2-a),s.lineTo(-r/2,-o/2+a),s.quadraticCurveTo(-r/2,-o/2,-r/2+a,-o/2),F(new Mi(s,{depth:.025,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:3}),De.gold,i,"item").position.set(0,-.11,-.005);let c=ot(256,172,(u,d,g)=>{let _=u.createLinearGradient(0,0,0,g);_.addColorStop(0,"#fff3c4"),_.addColorStop(.5,"#f5c542"),_.addColorStop(1,"#b7791f"),u.clearRect(0,0,d,g),u.font=`800 ${g*.82}px 'DM Sans', 'Arial Black', Arial, sans-serif`,u.textAlign="center",u.textBaseline="middle",u.lineWidth=10,u.strokeStyle="#7c4a03",u.strokeText("67",d/2,g*.56),u.fillStyle=_,u.fillText("67",d/2,g*.56),u.fillStyle="#ffffff";for(let p=0;p<22;p++){let m=p/22,b=m<.5?Gt(10,d-10,m*2):Gt(d-10,10,(m-.5)*2),y=m<.5?9:g-9;u.beginPath(),u.arc(b,y,5,0,7),u.fill()}}),h=new tt(new yn(.235,.158),new We({map:c,transparent:!0,metalness:.7,roughness:.25,emissive:"#ffffff",emissiveMap:c,emissiveIntensity:.35}));h.position.set(0,-.11,.032),h.userData.part="item",i.add(h);let f=F(new $t(.025,.008,8,16),De.silver,i,"item");return f.position.y=-.02,ki(i,u=>{i.rotation.z=Math.sin(u*1.7)*.06}),i.userData.sparkle=!0,n},matcha:()=>{let n=ae(null,0,0,0),e=ot(64,256,(l,c,h)=>{let f=l.createLinearGradient(0,0,0,h);f.addColorStop(0,"#9bd067"),f.addColorStop(.42,"#7cb342"),f.addColorStop(.55,"#c8dfa6"),f.addColorStop(.62,"#f4f1e6"),f.addColorStop(1,"#f7f4ea"),l.fillStyle=f,l.fillRect(0,0,c,h),l.fillStyle="rgba(124,179,66,0.5)";for(let u=0;u<5;u++)l.beginPath(),l.ellipse(fe(0,c),fe(h*.5,h*.75),fe(6,16),fe(10,26),0,0,7),l.fill()});F(new He(.088,.07,.22,32),new We({map:e,roughness:.25,clearcoat:.5}),n,"item").position.y=0;let t=F(new He(.098,.078,.27,32,1,!0),De.glass,n,"item");t.position.y=.02,t.castShadow=!1;let i=F(new it(.1,28,12,0,Math.PI*2,0,Math.PI/2),De.glass,n,"item");i.scale.y=.42,i.position.y=.155,i.castShadow=!1;let s=F(new $t(.099,.008,8,32),ie("#e2e8f0"),n,"item");s.rotation.x=Math.PI/2,s.position.y=.155;for(let l=0;l<3;l++){let c=F(new Ze(.055,.055,.055,2,.012),new We({color:"#e0f2fe",roughness:.05,transparent:!0,opacity:.55,clearcoat:1}),n,"item");c.position.set(fe(-.03,.03),.075+l*.02,fe(-.03,.03)),c.rotation.set(fe(0,3),fe(0,3),0)}let r=F(new He(.013,.013,.36,12),ie("#34d399",{roughness:.3}),n,"item");r.position.set(.03,.2,0),r.rotation.z=-.18;let o=F(new He(.094,.084,.07,32,1,!0),ie("#f4f1e6",{roughness:.9,clearcoat:0,side:mt}),n,"item");o.position.y=.03;let a=ot(128,40,(l,c,h)=>{l.fillStyle="#f4f1e6",l.fillRect(0,0,c,h),l.fillStyle="#4d7c0f",l.beginPath(),l.ellipse(c*.5,h*.5,16,8,-.5,0,7),l.fill(),l.font="700 14px 'DM Sans', Arial",l.fillStyle="#365314",l.textAlign="left",l.fillText("matcha",c*.6,h*.62),l.textAlign="right",l.fillText("matcha",c*.4,h*.62)});return o.material=new We({map:a,roughness:.9,side:mt}),n},boba:()=>{let n=ae(null,0,0,0);F(new He(.088,.07,.22,32),ie("#c08457",{roughness:.3}),n,"item");let e=F(new He(.098,.078,.27,32,1,!0),De.glass,n,"item");e.position.y=.02,e.castShadow=!1;let t=F(new bi(.1,32),new We({color:"#fbcfe8",transparent:!0,opacity:.7,roughness:.1,clearcoat:1}),n,"item");t.rotation.x=-Math.PI/2,t.position.y=.155;let i=ie("#1f1308",{roughness:.15,clearcoat:1});for(let r=0;r<12;r++){let o=r*2.4;F(new it(.019,12,10),i,n,"item").position.set(Math.cos(o)*.045*(r%3?1:.4),-.085+Math.floor(r/6)*.03,Math.sin(o)*.045*(r%3?1:.4))}let s=F(new He(.02,.02,.38,14),ie("#f472b6",{roughness:.3}),n,"item");return s.position.set(.025,.19,0),s.rotation.z=-.16,n},coin:()=>{let n=ae(null,0,0,0);n.userData.baseY=.11;let e=ot(256,256,(s,r,o)=>{s.fillStyle="#f5c542",s.fillRect(0,0,r,o),Gp(s,r/2,o/2,r*.46)}),t=new We({map:e,metalness:.9,roughness:.25,clearcoat:.6}),i=F(new He(.13,.13,.034,48),[De.gold,t,t],n,"item");return i.rotation.x=Math.PI/2,n.userData.sparkle=!0,n},balloon:()=>{let n=ae(null),e=10,t=.82,i=t/e,s=Array.from({length:e+1},(_,p)=>new x(-.35*(p/e),i*p,.08*(p/e))),r=s.map(_=>_.clone()),o=s.map(()=>new x),a=!1,l=new Lt().setFromPoints(s),c=new tl(l,new wr({color:"#e2e8f0"}));n.add(c);let h=ae(n),f=F(new it(.2,40,28),ie("#fb7185",{roughness:.1,clearcoat:1}),h,"item");f.scale.set(1,1.16,1),f.position.y=.23;let u=F(new it(.04,12,10),new qt({color:"#ffffff",transparent:!0,opacity:.6}),h,"item");u.position.set(-.07,.33,.15),u.scale.set(1,1.6,.4),Dl(.035,.05,ie("#e11d48"),h).position.y=0;let d=new x,g=new x;return ki(n,(_,p)=>{if(!Wi(n)){a=!1;return}if(n.updateWorldMatrix(!0,!1),n.getWorldPosition(d),!a){for(let w=0;w<=e;w++)o[w].copy(s[w]).applyMatrix4(n.matrixWorld),r[w].copy(o[w]);a=!0}let m=Math.min(p||.016,.033);for(let w=1;w<=e;w++){let D=g.copy(o[w]).sub(r[w]).multiplyScalar(.94);r[w].copy(o[w]);let M=w===e?3.2:.6;o[w].add(D),o[w].y+=M*m*m,o[w].x+=Math.sin(_*1.1+w)*12e-5}o[0].copy(d);for(let w=0;w<6;w++)for(let D=0;D<e;D++){let M=o[D],v=o[D+1];g.copy(v).sub(M);let P=g.length()||1e-6,z=(P-i*bt.scale.y)/P;D===0?v.addScaledVector(g,-z):(M.addScaledVector(g,.5*z),v.addScaledVector(g,-.5*z))}let b=ut.worldToLocal(o[e].clone().add(new x(0,.23*bt.scale.y,0))),y=Gi(b,Ei,$n)-.26;if(y<0){let w=b.clone().addScaledVector(Vr(Wo(hn.full),b),-y);o[e].add(ut.localToWorld(w).sub(ut.localToWorld(b.clone())))}Wi(ci)&&[[.23,.27],[0,.07]].forEach(([w,D])=>{let M=ci.worldToLocal(o[e].clone().add(new x(0,w*bt.scale.y,0))),v=Gi(M,rn,sn)-(D+.04)/Math.max(.001,Math.min(gt.scale.x,gt.scale.y,gt.scale.z)*bt.scale.x);if(v<0){let P=W=>Gi(W,rn,sn),z=M.clone().addScaledVector(Vr(P,M),-v);o[e].add(ci.localToWorld(z).sub(ci.localToWorld(M.clone())))}}),ec.forEach(w=>{if(!Wi(w))return;w.getWorldPosition(g);let D=o[e].clone().add(new x(0,.23*bt.scale.y,0)),M=D.distanceTo(g),v=(.135+.26)*bt.scale.y;M<v&&o[e].add(D.sub(g).multiplyScalar((v-M)/Math.max(M,1e-4)))});let E=new Tt().copy(n.matrixWorld).invert(),L=l.attributes.position;for(let w=0;w<=e;w++)g.copy(o[w]).applyMatrix4(E),L.setXYZ(w,g.x,g.y,g.z);L.needsUpdate=!0,l.computeBoundingSphere(),g.copy(o[e]).applyMatrix4(E),h.position.copy(g);let I=o[e].clone().sub(o[e-1]).normalize();h.rotation.z=-Math.atan2(I.x,I.y)*.6,h.rotation.x=Math.atan2(I.z,I.y)*.6}),n},backpack:()=>{let n=ae(null),e=ie("#f59e0b",{roughness:.62,sheen:.3}),t=ie("#b45309",{roughness:.6}),i=.6,s=.46,r=.24,o=.47,a=-.312,l=new Ze(i,s,r,6,.1);l.translate(0,o,a-r/2),Fo(l,-1,a,r,.008),F(l,e,n,"item");let c=new Ze(.42,.24,.09,4,.04);c.translate(0,o-.07,a-r+.015),F(c,t,n,"item");let h=hs(n,.15,{bg:"#78350f",size:.8,roughness:.6});return h.rotation.y=Math.PI,h.position.set(0,o-.06,a-r-.032),nn([new x(-.22,o+.17,a-r+.01),new x(-.1,o+.215,a-r*.55),new x(.1,o+.215,a-r*.55),new x(.22,o+.17,a-r+.01)],.008,t,n,!1,24),F(new Ze(.03,.05,.012,2,.005),De.silver,n,"item").position.set(.22,o+.15,a-r+0),F(new $t(.06,.016,8,20,Math.PI),t,n,"item").position.set(0,o+s/2-.01,a-r*.45),eu(n,ie("#92400e",{roughness:.7}),o-.16,o+.2),n},cape:()=>_x("#8b5cf6","#6d28d9"),wings:()=>{let n=ae(null),e=new Tn;e.moveTo(0,0),e.bezierCurveTo(.15,.35,.55,.58,.8,.52),e.quadraticCurveTo(.74,.32,.65,.34),e.quadraticCurveTo(.58,.16,.47,.2),e.quadraticCurveTo(.37,.02,.26,.08),e.quadraticCurveTo(.13,-.08,0,0);let t=new Mi(e,{depth:.022,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2});t.translate(0,0,-.011);let i=new We({color:"#e0f2fe",roughness:.25,sheen:1,sheenColor:new ge("#bae6fd"),clearcoat:.6,iridescence:.7,transmission:.25,thickness:.05}),s=new Ze(.22,.16,.1,3,.045);s.translate(0,.52,-.36),Fo(s,-1,-.312,.1,.006),F(s,ie("#e0f2fe",{roughness:.35,clearcoat:.6}),n,"item");let r=[-1,1].map(o=>{let a=ae(n,o*.07,.5,-.41),l=ae(a);l.rotation.set(-.62,0,o*.18);let c=F(t,i,l,"item");return c.scale.x=o,a});return ki(n,o=>{let a=.28+Math.sin(o*4.2)*.2;r[0].rotation.y=a,r[1].rotation.y=-a}),n},jetpack:()=>{let n=ae(null),e=ie("#334155",{roughness:.4,clearcoat:.5}),t=-.312,i=.47,s=new Ze(.5,.4,.09,4,.04);s.translate(0,i,t-.045),Fo(s,-1,t,.09,.006),F(s,e,n,"item");let r=ot(512,256,(a,l,c)=>{let h=a.createLinearGradient(0,0,l,0);h.addColorStop(0,"#94a3b8"),h.addColorStop(.5,"#e2e8f0"),h.addColorStop(1,"#94a3b8"),a.fillStyle="#cbd5e1",a.fillRect(0,0,l,c),a.fillStyle="#ef4444",a.fillRect(0,c*.06,l,c*.07),a.fillRect(0,c*.87,l,c*.07),Vi(a,l*.5,c*.5,c*.46,{fg:"#0f172a",dot:"#16a34a"})}),o=new We({map:r,metalness:.75,roughness:.28,clearcoat:.6});return[-1,1].forEach(a=>{let l=a*.155,c=t-.09-.075;F(new He(.105,.105,.36,32),o,n,"item").position.set(l,i+.02,c),Zp(.105,.1,.105,ie("#ef4444",{roughness:.3,clearcoat:1}),n).position.set(l,i+.2,c),F(new He(.058,.085,.08,20),e,n,"item").position.set(l,i-.2,c);let h=new tt(new Fi(.07,.3,16),new qt({color:"#fb923c",transparent:!0,opacity:.85,blending:_i,depthWrite:!1}));h.rotation.x=Math.PI,h.position.set(l,i-.38,c),n.add(h);let f=new tt(new Fi(.035,.18,12),new qt({color:"#fde68a",transparent:!0,opacity:.95,blending:_i,depthWrite:!1}));f.rotation.x=Math.PI,f.position.set(l,i-.33,c),n.add(f),ki(h,()=>{let u=.8+Math.random()*.45;h.scale.set(1,u,1),f.scale.set(1,.7+Math.random()*.5,1)})}),eu(n,ie("#1f2937",{roughness:.6}),i-.14,i+.18),n.userData.hover=!0,n},bumbag:()=>{let n=ae(null),e=[];for(let l=0;l<16;l++){let c=l/16*Math.PI*2;e.push(new x(Math.sin(c)*.42,.37,Math.cos(c)*.34))}F(Vs(Zn,e,{w:.045,t:.014,off:.01,closed:!0,seg:120}),ie("#1f2937",{roughness:.6}),n,"item");let t=.31,i=new Ze(.34,.17,.12,4,.055);i.translate(0,.35,t+.06),Fo(i,1,t,.12,.012),F(i,ie("#ec4899",{roughness:.5}),n,"item");let s=t+.12+.002;return F(new Wn(.27,.008,.008),ie("#9d174d"),n,"item").position.set(0,.395,s-.01),hs(n,.085,{bg:"#ffffff",fg:"#ec4899",dot:"#22c55e",size:.8}).position.set(0,.338,s),F(new Ze(.02,.035,.008,2,.004),De.silver,n,"item").position.set(.12,.38,s),n},crossbody:()=>{let n=ae(null),e=[new x(.3,.8,0),new x(.22,.7,.3),new x(0,.52,.33),new x(-.24,.36,.3),new x(-.42,.3,0),new x(-.24,.38,-.3),new x(.02,.56,-.33),new x(.24,.72,-.28)];F(Vs(Zn,e,{w:.04,t:.012,off:.01,closed:!0,seg:120}),ie("#7c2d12",{roughness:.6}),n,"item").userData.underHead=!0;let t=.27,i=new Ze(.25,.2,.08,3,.03);i.translate(-.26,.31,t+.04),Fo(i,1,t,.08,.012),F(i,ie("#a16207",{roughness:.55}),n,"item");let s=qs(rn,sn,-.26,.36-ui)+.012+.08,r=F(new Ze(.25,.1,.02,3,.008),ie("#854d0e",{roughness:.55}),n,"item");r.position.set(-.26,.37,s),r.rotation.y=-.35;let o=hs(n,.07,{bg:"#fde68a",fg:"#78350f",dot:"#16a34a",size:.8,round:!0});return o.position.set(-.26,.36,s+.012),o.rotation.y=-.35,n},moneysack:()=>{let n=ae(null,.85,0,.3),e=[[.001,0],[.12,.01],[.2,.06],[.23,.15],[.2,.25],[.12,.31],[.06,.34],[.08,.38],[.11,.41],[.001,.42]].map(([r,o])=>new j(r,o)),t=ot(256,128,(r,o,a)=>{r.fillStyle="#d6b37a",r.fillRect(0,0,o,a),r.fillStyle="#78350f",r.font=`800 ${a*.5}px 'DM Sans', Arial`,r.textAlign="center",r.textBaseline="middle",r.fillText("\xA3",o*.5,a*.58)});F(new So(e,36,Math.PI),new We({map:t,roughness:.9,sheen:.6}),n,"item").scale.set(1,1,.9);let s=F(new $t(.065,.015,8,20),ie("#a16207",{roughness:.8}),n,"item");return s.rotation.x=Math.PI/2,s.position.y=.345,n.rotation.set(0,-.6,-.05),n.userData.sparkle=!0,n},round:()=>{let n=ae(null),e=ie("#f59e0b",{roughness:.3,metalness:.3});[-1,1].forEach(s=>{F(new $t(.125,.02,10,36),e,n,"item").position.set(s*.18,0,.05)});let t=F(new He(.014,.014,.11,8),e,n,"item");t.rotation.z=Math.PI/2,t.position.set(0,.03,.05);let i=new We({color:"#fff7ed",transparent:!0,opacity:.12,roughness:0,clearcoat:1});return[-1,1].forEach(s=>{let r=F(new bi(.115,32),i,n,"item");r.position.set(s*.18,0,.05),r.castShadow=!1}),n},star:()=>{let n=ae(null),e=new Tn,t=new rs;for(let o=0;o<10;o++){let a=o/10*Math.PI*2+Math.PI/2,l=o%2?.075:.16,c=Math.cos(a)*l,h=Math.sin(a)*l;o?e.lineTo(c,h):e.moveTo(c,h);let f=o%2?.045:.105,u=Math.cos(a)*f,d=Math.sin(a)*f;o?t.lineTo(u,d):t.moveTo(u,d)}e.holes.push(t);let i=new Mi(e,{depth:.025,bevelEnabled:!0,bevelThickness:.01,bevelSize:.008,bevelSegments:2}),s=ie("#f472b6",{roughness:.25});[-1,1].forEach(o=>F(i,s,n,"item").position.set(o*.18,0,.03));let r=F(new He(.014,.014,.1,8),s,n,"item");return r.rotation.z=Math.PI/2,r.position.set(0,.02,.045),n},shades:()=>{let n=ae(null),e=new Tn,t=.28,i=.19,s=.07;e.moveTo(-t/2+s,-i/2),e.lineTo(t/2-s,-i/2),e.quadraticCurveTo(t/2,-i/2,t/2,-i/2+s),e.lineTo(t/2,i/2),e.lineTo(-t/2,i/2),e.lineTo(-t/2,-i/2+s),e.quadraticCurveTo(-t/2,-i/2,-t/2+s,-i/2);let r=new Mi(e,{depth:.02,bevelEnabled:!0,bevelThickness:.012,bevelSize:.012,bevelSegments:3}),o=new We({color:"#0b0f19",roughness:.04,clearcoat:1,transparent:!0,opacity:.9,metalness:.2});return[-1,1].forEach(l=>F(r,o,n,"item").position.set(l*.18,0,.03)),F(new Ze(.62,.035,.03,2,.012),ie("#111827",{roughness:.3}),n,"item").position.set(0,.095,.05),n},visor:()=>{let n=ae(null),e=new We({color:"#22d3ee",emissive:"#0891b2",emissiveIntensity:.7,roughness:.05,transparent:!0,opacity:.55,clearcoat:1,side:mt,depthWrite:!1}),t=F(Hs(1.18,.22,0,.02,Ei,$n,.055,40,6),e,n,"item"),i=F(Hs(.92,.18,0,-.016,Eu,Kl,.05,40,6),e,n,"item");t.castShadow=i.castShadow=!1,n.userData.full=t,n.userData.baby=i;let s=new qt({color:"#ecfeff"}),r=new tt(Hs(.3,.018,-.3,.07,Ei,$n,.062,10,1),s);return n.add(r),n.userData.full2=r,n},tophat:(n=hn.full)=>{let e=ae(null,0,-n.half[1],0),t=ie("#111827",{roughness:.4,clearcoat:.5,side:mt}),i=Xo(72),s=n.half[1]-.1,r=.5,o=i.map(u=>Or(n,u,s,.03)),a=(u,d)=>o.map(g=>new x(g.x*u,d,g.z*u)),c=[[0,1],[.12,.98],[.55,.965],[.9,.995],[.98,1]].map(([u,d])=>a(d,s+u*r));c.push(a(.985,s+r),a(.7,s+r),a(.3,s+r),a(0,s+r)),F(Hi(c),t,e,"item"),F(Hi([a(1.012,s+.012),a(.995,s+.1)]),ie("#dc2626",{roughness:.55,side:mt}),e,"item"),F(new Ze(.085,.06,.02,2,.008),De.gold,e,"item").position.copy(a(1,s+.056)[36]).add(new x(0,0,.012));let f=F(cu(a(1,s+.004),i,{w:()=>.13,dy:(u,d)=>(.08*Math.pow(Math.sin(d),2)-.012)*u*u,thick:.024}),t,e,"item");return f.castShadow=!0,e},beret:(n=hn.full)=>{let e=ae(null,0,-n.half[1],0),t=ie("#b91c1c",{roughness:.92,clearcoat:0,sheen:1,sheenColor:new ge("#fecaca"),side:mt}),i=h=>n.half[1]-.115+.045*Math.sin(h),s=cs(n,{yb:i,yt:h=>i(h)+.045,off:.024,m:3});F(s.geo,t,e,"item");let r=s.rings[s.rings.length-1],o=Math.max(...r.map(h=>h.y)),l=[[1,0],[1.13,.025],[1.23,.06],[1.25,.1],[1.13,.145],[.8,.18],[.42,.198],[0,.205]].map(([h,f],u)=>r.map(d=>new x(d.x*h+.08*(u/7)*h,Gt(d.y,o,xt(u/3))+f,d.z*h)));return F(Hi(l),t,e,"item"),F(new He(.018,.028,.06,10),t,e,"item").position.set(.08,o+.225,0),e},party:(n=hn.full)=>{let e=ae(null,0,-n.half[1],0),t=ot(256,256,(c,h,f)=>{c.fillStyle="#f472b6",c.fillRect(0,0,h,f),c.fillStyle="#fde047";for(let d=-h;d<h*2;d+=46)c.save(),c.translate(d,0),c.rotate(.6),c.fillRect(0,-f,20,f*3),c.restore();c.fillStyle="#60a5fa";let u=jo(5);for(let d=0;d<26;d++)c.beginPath(),c.arc(u()*h,u()*f,5,0,7),c.fill()}),i=us(n,Math.PI*.4,.74,0),s=Vr(Wo(n),i),r=ae(e);r.position.copy(i).addScaledVector(s,-.018),dp(r,s);let o=F(new Fi(.17,.42,40,1,!0),new We({map:t,roughness:.55,clearcoat:.3,side:mt}),r,"item");o.position.y=.21;let a=F(new it(.055,18,14),ie("#fde047",{roughness:.95,clearcoat:0,sheen:1}),r,"item");a.position.y=.43;let l=F(new $t(.165,.026,10,40),ie("#ffffff",{roughness:.95,clearcoat:0,sheen:1}),r,"item");return l.rotation.x=Math.PI/2,l.position.y=.03,ki(a,c=>{a.position.x=Math.sin(c*3)*.008}),e},chef:(n=hn.full)=>{let e=ae(null,0,-n.half[1],0),t=n.screenTop,i=ie("#f8fafc",{roughness:.9,clearcoat:0,sheen:.8,sheenColor:new ge("#ffffff"),side:mt}),s=f=>t+.035-.07*(1-Math.cos(f))/2,r=cs(n,{yb:s,yt:f=>s(f)+.15,off:.03,m:6});F(r.geo,i,e,"item");let o=r.rings[r.rings.length-1],a=Math.max(...o.map(f=>f.y)),l=r.A,c=[[1,0],[1.1,.05],[1.2,.15],[1.23,.26],[1.15,.36],[.93,.43],[.56,.47],[.22,.485],[0,.49]],h=c.map(([f,u],d)=>o.map((g,_)=>{let p=1+.05*Math.sin(l[_]*9)*Math.sin(Math.PI*d/(c.length-1));return new x(g.x*f*p,Gt(g.y,a,Math.min(1,d/2))+u,g.z*f*p)}));return F(Hi(h),i,e,"item"),nn(r.rings[0],.014,ie("#e2e8f0",{roughness:.9}),e,!0,144),e},flowercrown:(n=hn.full)=>{let e=ae(null,0,-n.half[1],0),t=Xo(64),i=t.map(a=>Or(n,a,n.half[1]-.13,.026)),s=ie("#16a34a",{roughness:.7});nn(i,.02,s,e,!0,128);let r=ie("#22c55e",{roughness:.6});for(let a=2;a<64;a+=5){let l=i[a],c=i[(a+1)%64],h=F(new it(1,12,8),r,e,"item");h.position.copy(l).add(new x(0,.012,0)),h.scale.set(.045,.012,.022),h.lookAt(c.clone().add(new x(0,.04,0)))}let o=["#f9a8d4","#fde047","#ffffff","#c4b5fd","#fb7185","#fde047","#f9a8d4","#ffffff","#c4b5fd"];return o.forEach((a,l)=>{let c=i[Math.round(l*64/o.length)%64],h=new x(c.x,0,c.z).normalize().add(new x(0,.75,0)).normalize(),f=ae(e);f.position.copy(c).addScaledVector(h,.012),f.quaternion.setFromUnitVectors(new x(0,0,1),h);for(let u=0;u<5;u++){let d=u/5*Math.PI*2,g=F(new it(.035,12,10),ie(a,{roughness:.5,sheen:1}),f,"item");g.position.set(Math.cos(d)*.038,Math.sin(d)*.038,0),g.scale.z=.45}F(new it(.022,10,8),ie("#f59e0b"),f,"item").position.z=.012}),e},foundershades:()=>{let n=ae(null),e=ie("#0b0b0c",{roughness:.25,metalness:.6}),t=new We({color:"#020403",roughness:.05,clearcoat:1,metalness:.3}),i=new We({color:"#020403",roughness:.05,clearcoat:1,metalness:.3,emissive:new ge("#ffffff"),emissiveMap:Xp.tex,emissiveIntensity:.9});[-1,1].forEach(r=>{let o=F(new He(1,1,.02,40),t,n,"item");o.rotation.x=Math.PI/2,o.scale.set(.135,1,.085),o.position.set(r*.19,0,.035);let a=F(new bi(1,40),i,n,"item");a.scale.set(.133,.083,1),a.position.set(r*.19,0,.0455);let l=F(new $t(1,.1,10,48),e,n,"item");l.scale.set(.137,.088,.12),l.position.set(r*.19,0,.046)});let s=F(new He(.008,.008,.12,8),e,n,"item");return s.rotation.z=Math.PI/2,s.position.set(0,.03,.05),n},founder_collar:()=>{let e=F(new $t(.31,.06,14,40,Math.PI*2-1.1),ie("#6b4226",{roughness:.34,clearcoat:.55}),null,"item");return e.rotation.set(Math.PI/2,0,Math.PI/2+.55),e.position.set(0,.77,.01),e.scale.set(1.2,1.05,1),e},puffer_collar:()=>{let n=F(new $t(.31,.075,16,40),ie("#0ea5e9",{roughness:.4,clearcoat:.7}),null,"item");return n.rotation.x=Math.PI/2,n.position.set(0,.77,.01),n.scale.set(1.2,1.05,1),n},medal:()=>{let n=ae(null);[-1,1].forEach(i=>{let s=F(new Ze(.07,.3,.012,2,.004),ie(i<0?"#2563eb":"#dc2626",{roughness:.6}),n,"item");s.position.set(i*.06,.63,.335),s.rotation.z=i*.38});let e=ot(256,256,(i,s,r)=>{let o=i.createRadialGradient(s*.4,r*.35,10,s/2,r/2,s/2);o.addColorStop(0,"#fff3c4"),o.addColorStop(.6,"#f5c542"),o.addColorStop(1,"#b7791f"),i.fillStyle=o,i.fillRect(0,0,s,r),i.fillStyle="#7c4a03",i.font=`800 ${r*.55}px -apple-system, Arial, sans-serif`,i.textAlign="center",i.textBaseline="middle",i.fillText("1",s/2,r*.54)}),t=F(new He(.085,.085,.02,40),[De.gold,new We({map:e,metalness:.8,roughness:.25,clearcoat:.7}),De.gold],n,"item");return t.rotation.x=Math.PI/2,t.position.set(0,.47,.345),n.userData.sparkle=!0,n},pearls:()=>{let n=ae(null),e=new We({color:"#fdf8f2",roughness:.15,clearcoat:1,sheen:1,sheenColor:new ge("#fbcfe8"),iridescence:.4});for(let t=0;t<30;t++){let i=t/30*Math.PI*2,s=Math.max(0,Math.cos(i));F(new it(.024,14,10),e,n,"item").position.set(Math.sin(i)*.31,.765-.15*Math.pow(s,1.6),Math.cos(i)*.3+.04)}return n},bandana:()=>{let n=ae(null),e=ot(256,256,(l,c,h)=>{l.fillStyle="#dc2626",l.fillRect(0,0,c,h),l.fillStyle="#ffffff";for(let f=12;f<h;f+=32)for(let u=f/32%2*16;u<c;u+=32)l.beginPath(),l.arc(u,f,5,0,7),l.fill();l.strokeStyle="#fff",l.lineWidth=4,l.strokeRect(10,10,c-20,h-20)}),t=new Tn;t.moveTo(-.24,0),t.lineTo(.24,0),t.lineTo(0,-.24),t.closePath();let i=new Co(t,8),s=i.attributes.uv,r=i.attributes.position;for(let l=0;l<r.count;l++){s.setXY(l,r.getX(l)/.48+.5,-r.getY(l)/.24);let c=r.getX(l),h=r.getY(l);r.setZ(l,-.06*(c*c)/.06+.02*(h/-.24))}i.computeVertexNormals();let o=F(i,new We({map:e,roughness:.85,side:mt}),n,"item");o.position.set(0,.74,.34),o.rotation.x=-.18;let a=F(new $t(.33,.03,10,40),new We({map:e,roughness:.85}),n,"item");return a.rotation.x=Math.PI/2,a.scale.set(1.08,.9,1),a.position.y=.76,n},phone:()=>{let n=ae(null),e=F(new Ze(.13,.24,.018,3,.012),ie("#111827",{roughness:.25,clearcoat:1,metalness:.3}),n,"item"),t=document.createElement("canvas");t.width=128,t.height=240;let i=t.getContext("2d"),s=new Ls(t);s.colorSpace=Ht;let r=f=>{i.fillStyle="#0b1220",i.fillRect(0,0,128,240),i.fillStyle="#121b2c",i.fillRect(8,14-f%60,112,44),i.fillStyle="#34d399",i.font="700 16px -apple-system, Arial",i.fillText("\xA3128",16,42-f%60),i.strokeStyle="#34d399",i.lineWidth=3,i.beginPath();for(let u=0;u<10;u++)i.lineTo(10+u*12,150-(u*7+Math.sin(u+f*.05)*6)-f%60*.3);i.stroke();for(let u=0;u<4;u++)i.fillStyle="#18233a",i.fillRect(8,168+u*22-f%22,112,16);s.needsUpdate=!0};r(0),n.userData.drawScreen=r;let o=document.createElement("canvas");o.width=192,o.height=130;let a=o.getContext("2d");n.userData.selfie=(f,u)=>{if(f==="flash"){i.fillStyle="#ffffff",i.fillRect(0,0,128,240),s.needsUpdate=!0;return}if((f==="view"||!n.userData.took)&&(na(a,192,130,{expr:f==="view"?"big":"wink",col:Yr(),glow:.9,t:u}),n.userData.took=f!=="view"),i.fillStyle="#0b1220",i.fillRect(0,0,128,240),f==="view"){let d=i.createLinearGradient(0,0,0,240);d.addColorStop(0,"#1e3a5f"),d.addColorStop(1,"#0f172a"),i.fillStyle=d,i.fillRect(0,20,128,170),i.fillStyle="#e2e8f0",un(i,16,52,96,90,30),i.fill(),i.drawImage(o,22,64,84,57),i.strokeStyle="rgba(255,255,255,0.5)",i.lineWidth=1;for(let g=1;g<3;g++)i.beginPath(),i.moveTo(g*128/3,20),i.lineTo(g*128/3,190),i.stroke(),i.beginPath(),i.moveTo(0,20+g*170/3),i.lineTo(128,20+g*170/3),i.stroke();i.fillStyle="#ffffff",i.beginPath(),i.arc(64,214,14,0,7),i.fill(),i.strokeStyle="#0b1220",i.lineWidth=3,i.beginPath(),i.arc(64,214,10,0,7),i.stroke()}else{i.fillStyle="#111827",i.fillRect(0,0,128,240),i.fillStyle="#f8fafc",un(i,12,38,104,140,6),i.fill();let d=i.createLinearGradient(0,46,0,136);d.addColorStop(0,"#38bdf8"),d.addColorStop(1,"#a78bfa"),i.fillStyle=d,i.fillRect(20,46,88,90),i.fillStyle="#e2e8f0",un(i,30,58,68,64,22),i.fill(),i.drawImage(o,34,68,60,41),i.fillStyle="#0f172a",i.font="700 13px -apple-system, Arial",i.textAlign="center",i.fillText("me + my stash",64,160),i.fillStyle="#fb7185",i.font="700 22px -apple-system, Arial",i.fillText("\u2665 1",64,206)}s.needsUpdate=!0};let l=new tt(new yn(.115,.215),new qt({map:s}));l.position.z=-.0095,l.rotation.y=Math.PI,n.add(l),l.userData.part="item";let c=F(new He(.012,.012,.006,16),ie("#334155",{roughness:.1}),n,"item");return c.rotation.x=Math.PI/2,c.position.set(-.035,.09,.011),hs(n,.05,{size:.9,fg:"#e2e8f0",dot:"#34d399"}).position.set(0,-.01,.0095),n},icecream:()=>{let n=ae(null),e=ot(128,128,(a,l,c)=>{a.fillStyle="#d6a061",a.fillRect(0,0,l,c),a.strokeStyle="#a16207",a.lineWidth=4;for(let h=-l;h<l*2;h+=18)a.beginPath(),a.moveTo(h,0),a.lineTo(h+c,c),a.moveTo(h,c),a.lineTo(h+c,0),a.stroke()},{repeat:[2,1]}),t=F(new Fi(.055,.18,28,1,!0),new We({map:e,roughness:.8,side:mt}),n,"item");t.rotation.x=Math.PI,t.position.y=-.03;let i=F(new it(.065,28,20),ie("#f9a8d4",{roughness:.6,clearcoat:.3}),n,"item");i.position.y=.085,i.scale.y=.92;let s=F(new it(.058,28,20),ie("#a7f3d0",{roughness:.6,clearcoat:.3}),n,"item");s.position.y=.17,s.scale.y=.9;let r=F(new it(.02,16,12),ie("#dc2626",{roughness:.15,clearcoat:1}),n,"item");r.position.y=.235;let o=F(new it(.014,10,8),ie("#f9a8d4",{roughness:.5}),n,"item");return o.position.set(.05,.05,.02),o.scale.y=1.6,ki(o,a=>{let l=a*.25%1;o.position.y=.06-l*.07,o.scale.setScalar(l<.9?1:.001),o.scale.y=l<.9?1.6:.001}),n.userData.scoops=[i,s],n},piggy:()=>{let n=ae(null),e=ie("#f9a8d4",{roughness:.3,clearcoat:.8}),t=ie("#db2777",{roughness:.4});F(new it(.11,32,24),e,n,"item").scale.set(1,.88,1.3);let s=F(new He(.04,.045,.03,24),e,n,"item");s.rotation.x=Math.PI/2,s.position.z=.15,[-1,1].forEach(o=>{F(new it(.008,8,6),t,n,"item").position.set(o*.014,0,.166);let a=Dl(.03,.05,e,n,12);a.position.set(o*.06,.09,.07),a.rotation.z=-o*.4,[-1,1].forEach(l=>{F(new He(.02,.018,.04,12),e,n,"item").position.set(o*.06,-.09,l*.07)})}),[-1,1].forEach(o=>{F(new it(.01,8,6),ie("#111827"),n,"item").position.set(o*.04,.035,.125)});let r=F(new Ze(.05,.008,.014,1,.003),ie("#111827"),n,"item");return r.position.y=.097,nn([new x(0,.01,-.14),new x(.02,.04,-.17),new x(-.01,.06,-.17),new x(.01,.05,-.155)],.006,e,n,!1,20),n.rotation.y=.5,n.scale.setScalar(1.15),n},coffee:()=>{let n=ae(null),e=F(new He(.075,.058,.2,32,1,!0),ie("#f8fafc",{roughness:.75,side:mt}),n,"item"),t=ot(256,64,(o,a,l)=>{o.fillStyle="#92400e",o.fillRect(0,0,a,l),o.fillStyle="#fde68a",o.font="800 30px -apple-system, Arial",o.textAlign="center",o.textBaseline="middle",o.fillText("\u2605 STASH \u2605",a/2,l/2+2)}),i=F(new He(.073,.066,.075,32,1,!0),new We({map:t,roughness:.9,side:mt}),n,"item");i.position.y=-.005,i.scale.setScalar(1.015);let s=F(new He(.08,.08,.025,32),ie("#1f2937",{roughness:.4}),n,"item");s.position.y=.112;let r=F(new He(.068,.078,.02,32),ie("#334155",{roughness:.4}),n,"item");return r.position.y=.13,F(new He(.075,.075,.004,32),ie("#3f2a1d"),n,"item").position.y=.098,n.userData.steam=!0,n},receipt:()=>{let n=ae(null),e=ot(128,512,(r,o,a)=>{r.fillStyle="#fafaf9",r.fillRect(0,0,o,a),r.fillStyle="#78716c",r.font="700 14px Menlo, monospace",r.fillText("STASH MART",18,26);for(let l=0;l<16;l++)r.fillRect(12,50+l*24,40+Math.random()*30,5),r.fillRect(o-40,50+l*24,26,5);r.fillStyle="#111827",r.font="800 16px Menlo, monospace",r.fillText("TOTAL \xA312",14,a-30)}),t=new yn(.12,.36,1,24),i=t.attributes.position;for(let r=0;r<i.count;r++){let o=i.getY(r);i.setZ(r,Math.max(0,-o-.05)*Math.max(0,-o-.05)*1.6)}t.computeVertexNormals();let s=F(t,new We({map:e,roughness:.95,side:mt}),n,"item");return s.position.y=-.17,s.castShadow=!0,n.userData.strip=s,n},guitar:()=>{let n=ae(null),e=ie("#c2763a",{roughness:.45,clearcoat:.9}),t=ie("#3f2a1d",{roughness:.5}),i=new Tn;i.absarc(0,-.12,.16,0,Math.PI*2,!1);let s=new Tn;s.absarc(0,.1,.12,0,Math.PI*2,!1);let r=new Mi(i,{depth:.07,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2,curveSegments:32}),o=new Mi(s,{depth:.07,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2,curveSegments:32}),a=ae(n,.2,.36,-.335);a.rotation.x=-.34;let l=ae(a);l.rotation.set(0,Math.PI,.66),l.scale.setScalar(1.25),F(r,e,l,"item"),F(o,e,l,"item"),F(new bi(.045,24),ie("#1c1008"),l,"item").position.set(0,0,.081),F(new Ze(.09,.02,.012,2,.004),t,l,"item").position.set(0,-.16,.083),hs(l,.07,{bg:"#0f172a",size:.82,round:!0}).position.set(.075,-.2,.0805),F(new Ze(.05,.42,.03,2,.01),t,l,"item").position.set(0,.42,.05),F(new Ze(.07,.1,.03,2,.01),t,l,"item").position.set(0,.67,.05);for(let _=0;_<4;_++)F(new He(.0025,.0025,.62,4),De.silver,l,"item").position.set(-.012+_*.008,.25,.083);let g=ie("#111827",{roughness:.6});return F(Vs(Zn,[new x(.34,.3,-.22),new x(.4,.3,.05),new x(.24,.4,.3),new x(0,.55,.32),new x(-.22,.7,.28),new x(-.3,.8,0),new x(-.22,.72,-.28),new x(-.12,.66,-.31)],{w:.05,t:.014,off:.012}),g,n,"item").userData.underHead=!0,n},skateboard:()=>{let n=ae(null),e=ot(1024,256,(a,l,c)=>{let h=a.createLinearGradient(0,0,l,0);h.addColorStop(0,"#22d3ee"),h.addColorStop(.5,"#a78bfa"),h.addColorStop(1,"#f472b6"),a.fillStyle=h,a.fillRect(0,0,l,c),Vi(a,l*.3,c*.5,c*.78,{fg:"#0f172a",dot:"#fde047"}),a.fillStyle="#0f172a",a.font=`800 ${c*.42}px 'DM Sans', 'Arial Black', Arial, sans-serif`,a.textAlign="left",a.textBaseline="middle",a.fillText("STASH",l*.42,c*.54)}),t=ae(n,0,.45,-.37);t.rotation.z=.12;let i=new Ze(.96,.26,.026,5,.012),s=i.attributes.position;for(let a=0;a<s.count;a++){let l=s.getX(a),c=Math.max(0,Math.abs(l)-.36)/.12;s.setZ(a,s.getZ(a)+c*c*.05)}i.computeVertexNormals();let r=ie("#111827",{roughness:.95,clearcoat:0}),o=ie("#1f2937");return F(i,[o,o,o,o,r,new We({map:e,roughness:.4,clearcoat:.6})],t,"item"),[-1,1].forEach(a=>{F(new Ze(.03,.17,.03,2,.008),De.silver,t,"item").position.set(a*.3,0,-.03),[-1,1].forEach(c=>{F(new He(.032,.032,.032,20),ie("#fde68a",{roughness:.5}),t,"item").position.set(a*.3,c*.095,-.052)})}),eu(n,ie("#111827",{roughness:.6}),.32,.6),n},tote:()=>{let n=ae(null),e=ot(256,288,(l,c,h)=>{l.fillStyle="#f5f0e6",l.fillRect(0,0,c,h),l.fillStyle="rgba(0,0,0,0.04)";for(let f=0;f<c;f+=3)l.fillRect(f,0,1,h);Vi(l,c/2,h*.4,c*.5,{bg:"#0f172a",fg:"#ffffff",dot:"#22c55e"}),l.fillStyle="#0f172a",l.font=`800 ${h*.13}px 'DM Sans', 'Arial Black', Arial, sans-serif`,l.textAlign="center",l.textBaseline="middle",l.fillText("STASH",c/2,h*.8)}),t=ie("#ece4d4",{roughness:.95}),i=new We({map:e,roughness:.95}),s=F(new Ze(.26,.29,.06,3,.02),[t,t,t,t,i,i],n,"item");s.position.set(.42,.33,-.37),s.rotation.set(0,.62,.04),s.updateMatrix();let r=new x(-.1,.13,0).applyMatrix4(s.matrix),o=new x(.1,.13,0).applyMatrix4(s.matrix),a=[[.34,.58,-.24],[.3,.66,-.13],[.2,.8,-.02],[.27,.68,-.27],[.35,.58,-.31]].map(([l,c,h])=>fs(Zn,new x(l,c,h),.02));return F(Vs(Zn,a,{w:.034,t:.012,off:.012,seg:50}),t,n,"item").userData.underHead=!0,nn([r,r.clone().lerp(a[0],.5).add(new x(0,.02,0)),a[0]],.012,t,n,!1,12),nn([o,o.clone().lerp(a[4],.5).add(new x(0,.02,0)),a[4]],.012,t,n,!1,12),n},hearts:()=>{let n=ae(null),e=new Tn;e.moveTo(0,-.09),e.bezierCurveTo(-.17,0,-.11,.12,0,.05),e.bezierCurveTo(.11,.12,.17,0,0,-.09);let t=new rs;t.moveTo(0,-.065),t.bezierCurveTo(-.13,0,-.085,.09,0,.03),t.bezierCurveTo(.085,.09,.13,0,0,-.065),e.holes.push(t);let i=new Mi(e,{depth:.02,bevelEnabled:!0,bevelThickness:.008,bevelSize:.006,bevelSegments:2,curveSegments:18}),s=ie("#ef4444",{roughness:.25}),r=new Tn(t.getPoints(24)),o=new We({color:"#fb7185",transparent:!0,opacity:.45,roughness:.05,clearcoat:1});[-1,1].forEach(l=>{F(i,s,n,"item").position.set(l*.18,0,.03);let c=F(new Co(r),o,n,"item");c.position.set(l*.18,0,.04),c.castShadow=!1});let a=F(new He(.012,.012,.12,8),s,n,"item");return a.rotation.z=Math.PI/2,a.position.set(0,.03,.045),n},goggles:()=>{let n=ae(null),e=ot(256,64,(r,o,a)=>{let l=r.createLinearGradient(0,0,o,a);l.addColorStop(0,"#f97316"),l.addColorStop(.5,"#facc15"),l.addColorStop(1,"#a855f7"),r.fillStyle=l,r.fillRect(0,0,o,a),r.fillStyle="rgba(255,255,255,0.35)",r.fillRect(o*.1,a*.15,o*.25,a*.12)}),t=F(Hs(1,.28,0,.06,Ei,$n,.045,40,8),ie("#111827",{roughness:.4}),n,"item"),i=F(Hs(.9,.2,0,.06,Ei,$n,.06,40,8),new We({map:e,roughness:.05,metalness:.4,clearcoat:1}),n,"item");t.castShadow=i.castShadow=!1;let s=Xo(72).map(r=>Or(hn.full,r,.15,.04));return nn(s,.035,ie("#2563eb",{roughness:.7}),n,!0,144),n.userData.onHead=!0,n},fitband:()=>{let n=ae(null),e=ot(256,32,(r,o,a)=>{r.fillStyle="#1f2937",r.fillRect(0,0,o,a),r.strokeStyle="#374151",r.lineWidth=2;for(let l=0;l<o;l+=6)r.beginPath(),r.moveTo(l,0),r.lineTo(l+3,a),r.stroke()},{repeat:[3,1]}),t=F(new $t(.084,.024,12,40),new We({map:e,roughness:.95,sheen:.6}),n,"item");t.rotation.x=Math.PI/2,t.scale.set(1,1,1.25),F(new Ze(.075,.032,.05,3,.012),ie("#0b0f19",{roughness:.3,clearcoat:1}),n,"item").position.set(0,0,.1);let s=F(new yn(.014,.014),hx("#34d399",2.2),n,"item");return s.position.set(.024,.017,.1),s.rotation.x=-Math.PI/2,ki(s,r=>{s.material.emissiveIntensity=1+Math.max(0,Math.sin(r*7.5))*2.5}),n},beads:()=>{let n=ae(null),e=["#f472b6","#fde047","#60a5fa","#34d399","#a78bfa","#fb923c"];for(let i=0;i<14;i++){let s=i/14*Math.PI*2;F(new it(.022,14,10),ie(e[i%e.length],{roughness:.2,clearcoat:1}),n,"item").position.set(Math.cos(s)*.088,0,Math.sin(s)*.088)}return F(new Ze(.04,.04,.03,2,.008),ie("#ffffff",{roughness:.3}),n,"item").position.set(0,0,.1),n},sport:()=>Al("#a3e635","#0b1220"),classic:()=>Al("#92400e","#fde68a",!0),smart:()=>Al("#111827","led"),diamond:()=>Al("#e5e7eb","gem")};function Al(n,e,t){let i=ae(null),s=F(new $t(.084,.026,10,30),ie(n,{roughness:.4,metalness:n==="#e5e7eb"?.9:0}),i,"item");s.rotation.x=Math.PI/2;let r=ae(i,0,0,.095);if(e==="led"){let o=F(new Ze(.1,.1,.03,2,.02),ie("#111827"),r,"item"),a=F(new yn(.075,.075),De.led,r,"item");a.position.z=.017}else if(e==="gem"){F(new He(.05,.05,.03,24),De.silver,r,"item").rotation.x=Math.PI/2;let o=F(new Ro(.045),new We({color:"#e0f2fe",roughness:0,metalness:0,clearcoat:1,emissive:"#7dd3fc",emissiveIntensity:.4}),r,"item");o.position.z=.03,i.userData.sparkle=!0}else{let o=F(new He(.055,.055,.03,28),t?De.gold:ie("#1f2937"),r,"item");o.rotation.x=Math.PI/2;let a=F(new bi(.045,28),ie(e,{roughness:.3}),r,"item");a.position.z=.016}return i}var Cu=n=>n==="baby"?hn.baby:n==="teen"||n==="grown"?hn.pods:hn.full;function Pu(n,e,t=kn()){if(n!=="hat")return e;let i=Cu(t).key;return e+"@"+(i==="p"&&e!=="headphones"?"f":i)}function Rl(n,e){if(!Dt.has(n)){let t=e();Dt.set(n,t)}return Dt.get(n)}function tu(n,e){n.parent!==e&&e.add(n)}var Kn={shell:new ge("#eef2f7"),shade:new ge("#c3ccd9")};function Jr(){let n=kn(),e=n==="baby",t=d=>!e||Pp.has(d);Dt.forEach(d=>{d.visible=!1}),dt.visible=!1,$h.visible=!1;for(let[d]of ql){let g=K.wear[d];if(!g||!Ur[g]||!t(d)||d==="top")continue;let _={hat:Vp,glasses:Go,neck:Gs,hand:on.holdFix,back:op,bag:ap,watch:zt.wrist}[d],p=d==="hat"?Rl(Pu(d,g,n),()=>Ur[g](Cu(n))):Rl(g,Ur[g]);tu(p,g==="visor"||g==="goggles"?dx:_),g==="goggles"&&(p.scale.setScalar(e?.86:1),p.position.set(0,e?-.05:0,e?-.02:0)),p.visible=!0,g==="visor"&&(p.userData.full.visible=!e,p.userData.full2.visible=!e,p.userData.baby.visible=e)}let i=t("hand")?K.wear.hand:null,s=i&&wi[i]||{type:"open"};hi(on,s.type,s.r,s),hi(zt,"open"),K._held=i;let r=null,o=!1,a=!e&&Xs[K.wear.top]?K.wear.top:null;if(a){let d=Xs[a];if(dt.material=qp("t:"+a,d,dt.userData.aspect||1),dt.visible=!0,r=d.sleeve,o=!!d.long,$h.material.color.set(d.hem||nc(d.base,"#000000",.3)),$h.visible=!0,a==="hoodie"){let g=Rl("hoodie_hood",Ur.hoodie_hood);tu(g,gt),g.visible=!0}if(d.extra&&Ur[d.extra]){let g=Rl(d.extra,Ur[d.extra]);tu(g,gt),g.visible=!0}dt.scale.set(d.puffy?1.08:1.045,d.puffy?1.05:1.035,d.puffy?1.1:1.06)}Gs.position.z=dt.visible?.035:0,Gs.scale.set(dt.visible?1.06:1,1,1),[ap,op].forEach(d=>d.scale.set(dt.visible?dt.scale.x*1.01:1,1,dt.visible?dt.scale.z*1.01:1));let l=xu();De.shell.metalness=l.metal?.65:0,De.shell.roughness=l.metal?.25:l.gloss?.3:.42,De.shell.clearcoat=l.gloss?1:.6,De.shell.sheen=l.gloss?.15:.4,Kn.shell.set(l.shell),Kn.shade.set(l.shade),Kn.sleeve=new ge(r||l.shell),Kn.fore=new ge(o?r:l.shell),Kn.longSleeve=o;let c=!!(a&&Xs[a].leather);cp(De.sleeve,!!r,c),cp(De.fore,o,c);let h=r?1.13:1,f=o?1.1:1;K._armK={k:h,k2:f},[on,zt].forEach(d=>{d.upper.scale.set(h,1,h),d.fore.scale.set(f,1,f)}),Kn.leg=new ge(l.shade);let u=t("hat")?K.wear.hat:null;K._antennaHidden=!!(u&&Ip.has(u)),K._hover=!e&&K.wear.back==="jetpack",Wr.visible=u==="foundercap",vx(),xx()}function vx(){let n=kn(),e=n==="baby";Bp.visible=Ru.visible=e,Ql.visible=Au.visible=!e,gt.visible=!e,Tu.visible=!e,Op.visible=e,on.g.visible=zt.g.visible=!e,ec.forEach(t=>{t.visible=n==="teen"||n==="grown"}),Zr.visible=!K._antennaHidden&&n!=="kid",e?(Vo.scale.y=.45,Vo.position.y=.063,Br.position.y=.15,Br.scale.setScalar(.75)):(Vo.scale.y=1,Vo.position.y=.14,Br.position.y=.3,Br.scale.setScalar(1)),ps.visible=n==="grown"&&K.life!=="dead",jl.visible=n==="grown"&&!dt.visible,Jn.position.y=e?.1:.74,ut.position.y=e?.54:.5,e?(Go.position.set(0,-.016,.47),Go.scale.setScalar(.76)):(Go.position.set(0,.02,.5),Go.scale.setScalar(1)),Ko.position.z=e?.8:.85,Ti.position.set(e?.2:.27,e?.08:.12,e?.4:.42)}function xx(){let n=ql.map(([e])=>K.wear[e]).filter(Boolean).map(e=>{var t;return(t=Object.values(_u).flat().find(i=>i.id===e))==null?void 0:t.name}).filter(Boolean);jn.setAttribute("aria-label",`Stash, ${K.stage}, ${xu().name} shell${n.length?", wearing "+n.join(", "):""}`)}var eo={glow:Hp,heart:ot(128,128,(n,e)=>{n.fillStyle="#fb7185",n.shadowColor="#fb7185",n.shadowBlur=16,n.beginPath(),n.moveTo(e/2,e*.82),n.bezierCurveTo(e*.1,e*.55,e*.12,e*.18,e/2,e*.34),n.bezierCurveTo(e*.88,e*.18,e*.9,e*.55,e/2,e*.82),n.fill()}),spark:ot(64,64,Yl([[0,"rgba(255,255,240,1)"],[.2,"rgba(253,224,71,0.9)"],[.55,"rgba(251,146,60,0.25)"],[1,"rgba(251,146,60,0)"]])),star:ot(128,128,(n,e)=>{let t=n.createRadialGradient(e/2,e/2,0,e/2,e/2,e/2);t.addColorStop(0,"rgba(255,255,255,1)"),t.addColorStop(1,"rgba(255,255,255,0)"),n.fillStyle=t,n.beginPath(),n.moveTo(e/2,0),n.quadraticCurveTo(e*.55,e*.45,e,e/2),n.quadraticCurveTo(e*.55,e*.55,e/2,e),n.quadraticCurveTo(e*.45,e*.55,0,e/2),n.quadraticCurveTo(e*.45,e*.45,e/2,0),n.fill()}),z:ot(128,128,(n,e)=>{n.fillStyle="#cbd5e1",n.font=`600 ${e*.8}px Fredoka, 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("z",e/2,e/2)}),plus:ot(256,128,(n,e,t)=>{n.font=`800 ${t*.62}px 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.lineWidth=10,n.strokeStyle="rgba(4,20,14,0.85)",n.strokeText("+10",e/2,t/2),n.fillStyle="#fbbf24",n.fillText("+10",e/2,t/2)})};eo.drop=ot(64,96,(n,e,t)=>{let i=n.createLinearGradient(0,t*.2,0,t);i.addColorStop(0,"#e0f2fe"),i.addColorStop(1,"#38bdf8"),n.fillStyle=i,n.beginPath(),n.moveTo(e/2,t*.04),n.bezierCurveTo(e*.62,t*.3,e*.94,t*.5,e*.94,t*.68),n.arc(e/2,t*.68,e*.44,0,Math.PI),n.bezierCurveTo(e*.06,t*.5,e*.38,t*.3,e/2,t*.04),n.fill(),n.strokeStyle="rgba(14,116,144,0.55)",n.lineWidth=3,n.stroke(),n.fillStyle="rgba(255,255,255,0.95)",n.beginPath(),n.ellipse(e*.36,t*.66,e*.1,t*.09,-.5,0,7),n.fill()});eo.note=ot(128,128,(n,e)=>{n.fillStyle="#ffffff",n.beginPath(),n.ellipse(e*.38,e*.72,e*.16,e*.12,-.4,0,7),n.fill(),n.fillRect(e*.5,e*.18,e*.07,e*.55),n.beginPath(),n.moveTo(e*.57,e*.18),n.quadraticCurveTo(e*.85,e*.3,e*.78,e*.48),n.lineTo(e*.57,e*.34),n.fill()});var Gr=[];function Rt(n,e,t={}){if(Gr.length>170)return;let i=new Ps({map:eo[n],color:t.color||16777215,transparent:!0,depthWrite:!1,blending:t.add?_i:es}),s=new Is(i);s.position.copy(e);let r=t.size||.15;s.scale.set(r*(t.aspect||1),r,1),Mt.add(s),Gr.push({s,v:(t.v||new x).clone(),g:t.g??0,life:t.life||1,age:0,size:r,aspect:t.aspect||1,grow:t.grow||0,drag:t.drag||0,wob:t.wob||0,ph:Math.random()*6,align:!!t.align,splash:!!t.splash})}function bx(n){for(let e=Gr.length-1;e>=0;e--){let t=Gr[e];if(t.age+=n,t.age>=t.life){Mt.remove(t.s),t.s.material.dispose(),Gr.splice(e,1);continue}if(t.v.y-=t.g*n,t.drag&&t.v.multiplyScalar(1-t.drag*n),t.s.position.addScaledVector(t.v,n),t.wob&&(t.s.position.x+=Math.sin(t.age*6+t.ph)*t.wob*n),t.align&&(t.s.material.rotation=Math.atan2(t.v.x,-t.v.y)),t.splash&&t.s.position.y<.015){let r=t.s.position.clone().setY(.02);for(let o=0;o<3;o++)Rt("glow",r,{v:new x(fe(-.25,.25),fe(.25,.5),fe(-.1,.25)),g:3,size:.022,life:.32,color:8246268,add:!0});Mt.remove(t.s),t.s.material.dispose(),Gr.splice(e,1);continue}let i=t.age/t.life;t.s.material.opacity=i<.15?i/.15:1-Math.pow((i-.15)/.85,2);let s=t.size*(1+t.grow*t.age);t.s.scale.set(s*t.aspect,s,1)}}var Ul=[],Mx=new He(.07,.07,.018,28);function tc(n,e=1,t=1){for(let i=0;i<e;i++){let s=new tt(Mx,De.gold);s.castShadow=!0,s.position.copy(n),Mt.add(s),Ul.push({m:s,v:new x(fe(-.5,.5)*t,fe(2,2.8),fe(.4,.9)),w:new x(fe(4,9),fe(-3,3),fe(-2,2)),age:0,bounced:0})}}function Ex(n){for(let e=Ul.length-1;e>=0;e--){let t=Ul[e];if(t.age+=n,t.v.y-=6.5*n,t.m.position.addScaledVector(t.v,n),t.m.rotation.x+=t.w.x*n,t.m.rotation.y+=t.w.y*n,t.m.position.y<.01&&(t.m.position.y=.01,t.bounced<2?(t.v.y=-t.v.y*.4,t.v.x*=.6,t.v.z*=.6,t.bounced++):(t.v.set(0,0,0),t.w.multiplyScalar(.9))),t.age>2.2){let i=Math.max(0,1-(t.age-2.2)/.5);t.m.scale.setScalar(i),i<=0&&(Mt.remove(t.m),Ul.splice(e,1))}}}var ko=null,Nl=!0,mp=!1;function $p(){if(!Nl)return null;if(!ko)try{ko=new(window.AudioContext||window.webkitAudioContext)}catch{return null}return ko.state==="suspended"&&ko.resume(),ko}function Ke(n,e,t={}){let i=$p();if(!i)return;let s=i.currentTime+(t.delay||0),r=i.createOscillator(),o=i.createGain();r.type=t.type||"sine",r.frequency.setValueAtTime(n,s),t.slide&&r.frequency.exponentialRampToValueAtTime(Math.max(30,n*t.slide),s+e),o.gain.setValueAtTime(1e-4,s),o.gain.exponentialRampToValueAtTime(t.vol||.1,s+(t.attack||.01)),o.gain.exponentialRampToValueAtTime(1e-4,s+e),r.connect(o).connect(i.destination),r.start(s),r.stop(s+e+.05)}var Te={boop(){Ke(520,.16,{slide:1.7}),Ke(780,.14,{delay:.07,slide:1.35,vol:.08})},coin(){Ke(988,.08,{type:"square",vol:.04}),Ke(1319,.28,{type:"square",vol:.04,delay:.07})},up(){[523,659,784,1047].forEach((n,e)=>Ke(n,.22,{type:"triangle",vol:.09,delay:e*.08}))},sad(){[392,349,311,262].forEach((n,e)=>Ke(n,.42,{type:"triangle",vol:.07,delay:e*.3}))},zap(){Ke(160,.22,{type:"sawtooth",vol:.035,slide:.45}),Ke(900,.06,{type:"square",vol:.025,delay:.05})},bleep(){Ke(1200,.08,{type:"square",vol:.035}),Ke(1600,.09,{type:"square",vol:.035,delay:.09})},pick(){Ke(660,.08,{type:"triangle",vol:.06}),Ke(990,.08,{type:"triangle",vol:.05,delay:.05})},off(){Ke(440,1,{vol:.09,slide:.12})},boot(){[262,392,523,784].forEach((n,e)=>Ke(n,.2,{vol:.08,delay:.2+e*.13}))},charge(){Ke(200,1.2,{type:"sawtooth",vol:.03,slide:4.5})},snore(){Ke(130,.7,{vol:.05,slide:.8,attack:.2})},grr(){Ke(110,.32,{type:"sawtooth",vol:.05,slide:.8}),Ke(140,.22,{type:"sawtooth",vol:.035,delay:.12,slide:.7})},thudStep(){Ke(85,.12,{type:"sine",vol:.09,slide:.7})},puff(){[0,.35,.7].forEach(n=>Ke(240,.16,{type:"triangle",vol:.035,delay:n,slide:.6}))},thud(){Ke(70,.18,{type:"sine",vol:.12,slide:.6})},burp(){Ke(120,.26,{type:"sawtooth",vol:.05,slide:.65}),Ke(95,.18,{type:"triangle",vol:.05,delay:.1,slide:.8})},chomp(){Ke(260,.05,{type:"square",vol:.03}),Ke(200,.06,{type:"square",vol:.025,delay:.06})},ding(){Ke(1568,.12,{type:"sine",vol:.03}),Ke(2093,.16,{type:"sine",vol:.025,delay:.08})},lift(){Ke(330,.1,{type:"triangle",vol:.05,slide:1.4})},shutter(){Ke(2600,.025,{type:"square",vol:.05}),Ke(900,.05,{type:"square",vol:.045,delay:.05,slide:.6})},giggle(){[700,820,700,900].forEach((n,e)=>Ke(n,.07,{type:"triangle",vol:.06,delay:e*.075}))},whoosh(){Ke(300,.5,{type:"sine",vol:.05,slide:3})},slurp(){Ke(520,.07,{type:"triangle",vol:.025,slide:1.4})},ahh(){Ke(392,.35,{type:"sine",vol:.05,slide:.8})},beat(){Ke(90,.12,{type:"sine",vol:.08}),Ke(90,.12,{type:"sine",vol:.06,delay:.18})},yawn(){Ke(330,.9,{type:"sine",vol:.05,slide:.55,attack:.25})},note(){Ke(Il([523,587,659,784]),.14,{type:"triangle",vol:.04})},step(){Ke(140,.05,{type:"sine",vol:.03})},purr(){for(let n=0;n<6;n++)Ke(110+n%2*8,.12,{type:"sine",vol:.04,delay:n*.1})}};function jp(){mp||(mp=!0,$p())}var T={t:0,blink:0,nextBlink:2,look:new j,lookTarget:new j,lastPointer:-10,nextWander:1,squint:0,dizzy:0,taps:[],spin:0,bounceY:0,bounceV:0,scale:Lp.grown,scaleV:0,crt:0,crtOn:!1,boot:0,charge:0,plant:0,plantWiggle:0,deadAt:-1,lean:0,flicker:1,nextZ:0,nextSpark:0,nextCheer:0,hoverY:0,glitchJit:0,sparkle:0,flash:0,surprise:0,idleFace:null,idleFaceT:0,nextIdle:7,wave:0,paused:!1},gp=["lz","lx","lez","lex","rz","rx","rez","rex"],oi={lz:-.38,lx:0,lez:.18,lex:-.1,rz:.38,rx:0,rez:-.18,rex:-.1},Cl={},yp="";function Qp(n){let e=jn.getBoundingClientRect(),t=(n.clientX-e.left)/e.width*2-1,i=-((n.clientY-e.top)/e.height)*2+1;T.lookTarget.set(Pt(t*1.2,-1,1),Pt((i-.15)*1.2,-1,1)),T.lastPointer=T.t}var Nr={down:{lz:-.38,lx:0,lez:.18,lex:-.1,rz:.38,rx:0,rez:-.18,rex:-.1},wave:{rz:1.32,rx:0,rez:1.3,rex:0,swing:.32},hold:{lz:-.5,lx:-.2,lez:.08,lex:-1.25},holdLow:{lz:-.5,lx:-.08,lez:.08,lex:-.9},cheer:{lz:-2,lx:0,lez:-.4,lex:0,rz:2,rx:0,rez:.4,rex:0,swing:.14},hips:{lz:-.95,lx:.12,lez:1.75,lex:.25,rz:.95,rx:.12,rez:-1.75,rex:.25},worried:{lz:-.25,lx:-.6,lez:.5,lex:-.7,rz:.25,rx:-.6,rez:-.5,rex:-.7},low:{lz:-.36,lx:.06,lez:.14,lex:0,rz:.36,rx:.06,rez:-.14,rex:0},critical:{lz:-.38,lx:0,lez:.16,lex:-.05,rz:.6,rx:.12,rez:-.25,rex:0},dead:{lz:-.4,lx:.12,lez:.12,lex:0,rz:.46,rx:.15,rez:-.06,rex:0}};function e0(n){let e=kn(),t=K.life,i=!!K.wear.hand&&e!=="baby"&&t!=="dead",s=a=>({...Nr[a]}),r={...s("down"),lean:0,headZ:0,headX:0},o=t==="dead"||t==="critical"||t==="glitch"||t==="low";if(t==="dead")r={...s("dead"),lean:-.24,headZ:-.1,headX:.34};else if(t==="critical")r={...s("critical"),lean:-.085,headZ:-.06+Math.sin(n*9)*.01,headX:.12};else if(t==="glitch")r={...s("down"),lean:0,headZ:0,headX:.05},Math.random()<.04&&(T.glitchJit=fe(-.06,.06)),r.headZ+=T.glitchJit;else if(t==="low")r={...s("low"),lean:0,headZ:.05*Math.sin(n*.8),headX:.16};else if(K.mood==="cheer"){let a=Math.sin(n*9)*Nr.cheer.swing;r={...s("cheer"),lean:0,headZ:Math.sin(n*4.5)*.05,headX:-.06},r.lz-=a,r.lez+=a,r.rz+=a,r.rez-=a}else if(K.mood==="worried")r={...s("worried"),lean:0,headZ:Math.sin(n*13)*.012,headX:.06};else if(K.mood==="angry")r={...s("hips"),lean:0,headZ:Math.sin(n*1.6)*.025,headX:.09};else if(e==="teen"||e==="grown"){let a=Nr.wave;r.rz=a.rz,r.rx=a.rx,r.rez=a.rez+Math.sin(n*7.5)*a.swing,r.rex=a.rex}if(i&&Object.assign(r,t==="low"||t==="critical"?Nr.holdLow:Nr.hold),T.wave>0&&!o){let a=Nr.wave;r.rz=a.rz,r.rx=a.rx,r.rez=a.rez+Math.sin(n*15)*(a.swing+.06),r.rex=a.rex}return!o&&e!=="baby"&&Fx(r,n),r}function t0(n){let e=K.life,t=Yr(),i=K.face,s=1;if(T.crt>0&&T.crtOn)return{expr:"critical",col:"#f87171",glow:1,crt:T.crt,t:n};if(T.boot>0)return{expr:"boot",col:t,glow:1,progress:1-T.boot/1.9,t:n};if(T.charge>0)return{expr:"charge",col:"#34d399",glow:1.2,progress:1-T.charge/1.5,t:n};if(e==="dead")return{expr:"off",col:"#334155",glow:0,t:n};if(Pn&&(e==="ok"||e==="low")){let o=Pn.to>Pn.from,a=Pn.t;return{expr:ds?o?"surprised":"content":a<1.2?o?"big":"focus":a<3.6?o?"surprised":"cheer":o?"shy":"content",col:t,glow:1.1,blink:0,lx:0,ly:o&&a<1.2&&!ds?.3:0,t:n}}if(T.dizzy>0)return{expr:"dizzy",col:t,glow:1,t:n};if(e==="critical")return{expr:"critical",col:"#f87171",glow:T.flicker,t:n};if(e==="glitch")return{expr:"glitch",col:"#fbbf24",glow:1,t:Math.floor(n*14)};if(T.squint>0)return{expr:"squint",col:t,glow:1.15,t:n,lx:T.look.x,ly:T.look.y};if(T.surprise>0)return{expr:"surprised",col:t,glow:1.1,t:n,lx:T.look.x,ly:T.look.y};if(U.face&&e==="ok")return{expr:U.face,col:t,glow:1.1,blink:U.face==="sip"||U.face==="content"||U.face==="yawn"?0:T.blink,lx:T.look.x,ly:T.look.y,t:n};if(e==="low")return{expr:"sleepy",col:nc(t,"#0b1220",.45),glow:.5,lx:T.look.x*.4,ly:T.look.y*.4,t:n};K.mood==="worried"?(i="worried",t="#fbbf24"):K.mood==="angry"?(i="angry",t="#fb923c"):K.mood==="cheer"?i="cheer":T.idleFace&&T.idleFaceT>0&&(i=T.idleFace);let r=i==="heart"||i==="star"||i==="sparkle"||i==="matrix"?Math.floor(n*20)/20:n;return{expr:i,col:t,glow:s,blink:T.blink,lx:T.look.x,ly:T.look.y,t:r}}function nc(n,e,t){return"#"+new ge(n).lerp(new ge(e),t).getHexString()}function nu(){let n=K.life;return n==="dead"?"#000000":n==="critical"?"#f87171":n==="glitch"||K.mood==="worried"&&n!=="low"?"#fbbf24":K.mood==="angry"&&n==="ok"?"#fb923c":n==="ok"&&_t.party>.3?nc(Yr(),"#"+new ge().setHSL(T.t*.35%1,.9,.6).getHexString(),Math.min(1,_t.party)):Yr()}function An(n,e){let t=new x;ut.getWorldPosition(t);for(let i=0;i<e;i++)Rt(n,t.clone().add(new x(fe(-.7,.7),fe(-.6,.6),fe(.2,.6))),{v:new x(fe(-.6,.6),fe(.2,1.2),fe(0,.5)),size:fe(.08,.2),life:fe(.7,1.3),add:!0,color:n==="star"?16708551:16777215})}function hu(n,e){let t=K.stage,i=K.life,s=Ll.includes(n.stage)?n.stage:t,r=ix.includes(n.life)?n.life:i,o=["happy","worried","cheer","angry"].includes(n.mood)?n.mood:K.mood;if(K.stage=s,K.life=r,K.mood=r==="dead"?"happy":o,T.crt=0,T.crtOn=!1,e){r==="dead"&&(T.plant=1,T.deadAt=-10),Jr();return}i==="dead"&&r!=="dead"?(T.plant=Math.min(T.plant,.4),T.boot=1.9,Te.boot(),T.scaleV+=1.4,setTimeout(()=>An("star",14),1900)):r==="dead"&&i!=="dead"?(T.crtOn=!0,T.crt=1e-4,T.deadAt=T.t,Te.off(),setTimeout(()=>Te.sad(),900)):r==="ok"&&i!=="ok"?(T.charge=1.5,Te.charge(),setTimeout(()=>{Te.up(),An("star",16),Bl(4)},1500)):r!==i&&(r==="low"?Te.snore():r==="glitch"?Te.zap():r==="critical"&&(Te.zap(),setTimeout(()=>Te.zap(),180))),Ll.indexOf(s)>Ll.indexOf(t)&&(T.scaleV+=1.6,An("star",18),Te.up(),setTimeout(()=>Bl(3),300)),o==="cheer"&&r!=="dead"&&(Te.up(),An("star",10)),Jr()}function Bl(n){let e=new x;wu.getWorldPosition(e),kn()==="baby"&&ut.getWorldPosition(e),tc(e,n)}function n0(n){let e=new x;ut.getWorldPosition(e);let t=ot(256,128,(i,s,r)=>{i.font=`800 ${r*.56}px -apple-system, 'Helvetica Neue', Arial, sans-serif`,i.textAlign="center",i.textBaseline="middle",i.lineWidth=10,i.strokeStyle="rgba(4,20,14,0.85)",i.strokeText(n,s/2,r/2),i.fillStyle="#fbbf24",i.fillText(n,s/2,r/2)});eo._plus=t,Rt("_plus",e.add(new x(0,.7,.4)),{v:new x(0,.6,0),size:.34,aspect:2,life:1.6})}var U={name:null,t:0,dur:0,rightUpright:0,fired:{},lastBeat:-1},xt=n=>(n=Pt(n,0,1),n*n*(3-2*n));var wt=(n,e=.18,t=.2)=>n<e?xt(n/e):n>1-t?xt((1-n)/t):1;function iu(n,e,t=.36,i=.14){if(n<0)return{k:0,rising:!1,top:!1,n:-1};let s=Math.floor(n/e),r=n/e%1;return{k:r<t?xt(r/t):r<t+i?1:1-xt((r-t-i)/(1-t-i)),rising:r<t,top:r>=t&&r<t+i,n:s}}function Bo(n,e,t,i){let s=Pt((e-t)/(i-t),0,1),r=xt(s/.12),o=Math.sin(s*Math.PI*9)*Math.max(0,1-s*1.6)*r;U.headY=o*.42,n.headZ+=o*.08,n.headX+=.06*r-.12*xt((s-.6)/.3),U.effort=0,U.strain=0,U.face=s<.55?"strain":"phew",U.once("fling",s>.06)&&(Bi(4,1.5),Te.whoosh()),U.once("fling2",s>.22)&&Bi(3,1.2),U.once("ahh",s>.6)&&(Te.ahh(),ut.getWorldPosition(Ve),Rt("glow",Ve.clone().add(new x(0,-.2,.62)),{v:new x(0,.25,.25),size:.18,grow:1.8,life:1.1,color:14870768}))}var _p=()=>-.8-.45*_t.round-(K.wear.bag==="bumbag"?.35:0)-(K.wear.top&&Xs[K.wear.top]&&Xs[K.wear.top].puffy?.15:0),vp=n=>{if(!K._held)return n;let e={...n};return["lz","lx","lez","lex"].forEach(t=>delete e[t]),e},Qe=(n,e,t)=>{for(let i in e)typeof e[i]=="number"&&typeof n[i]=="number"&&(n[i]=Gt(n[i],e[i],t))};var ic={sip:{dur:3.2,pose:(n,e)=>{let t=wt(n,.22,.22);Qe(e,{lz:-.14,lx:-1.55,lez:.44,lex:-.5,headX:.18,headZ:.08,lean:.03},t),U.headY=-.42*t,U.item={rz:-.2*t,rx:.12*t},U.face=n>.24&&n<.78?"sip":n>=.78?"content":null,n>.3&&n<.74&&U.beat(.13)&&Vx()},end:()=>{An("star",5),Te.ahh()}},flip:{dur:1.7,pose:(n,e)=>{let t=n<.16?xt(n/.16):n<.24?1-xt((n-.16)/.08):0;Qe(e,{lex:-1.25+.35*t,lx:-.2+.15*t},1);let i=Pt((n-.22)/.6,0,1);U.item={x:-.35*Math.sin(i*Math.PI),y:Math.sin(i*Math.PI)*.72,rx:i*Math.PI*8},T.lookTarget.set(-.4,.2+Math.sin(i*Math.PI)*.8),T.lastPointer=T.t,U.face=i>0&&i<1?"surprised":n>=.82?"squint":null,U.once("toss",n>.22)&&Te.coin(),U.once("catch",n>.82)&&(Te.coin(),T.bounceV+=.6)}},tug:{dur:1.9,pose:(n,e)=>{let t=Math.sin(n*Math.PI*3)*wt(n,.1,.25);Qe(e,{lex:-1.25+.4*t,lx:-.2+.2*t},1),T.lookTarget.set(-.6,.9),T.lastPointer=T.t,U.face="sunny"}},wrist:{dur:2.6,pose:(n,e)=>{let t=wt(n,.22,.22);if(Qe(e,{rz:.32,rx:-1.25,rez:-.9,rex:-.55,headX:.22,headZ:-.05},t),U.headY=.36*t,t>.5&&(T.lookTarget.set(.75,-.7),T.lastPointer=T.t),U.face=n>.25&&n<.8?K.wear.watch==="fitband"?"calm":"big":null,U.once("read",n>.35))if(K.wear.watch==="fitband"){let i=new x;zt.wrist.getWorldPosition(i),Rt("heart",i.add(new x(0,.1,.1)),{v:new x(0,.5,0),size:.12,life:1.2}),n0(`${68+Math.floor(Math.random()*14)} bpm`),Te.beat()}else T.flash=.6,Te.bleep()}},stretch:{dur:2.8,pose:(n,e)=>{let t=wt(n,.3,.3),i=!!K._held;Qe(e,i?{rz:2.2,rx:0,rez:.25,rex:0,headX:-.18,lean:0}:{lz:-2.2,lx:0,lez:-.25,lex:0,rz:2.2,rx:0,rez:.25,rex:0,headX:-.18},t),U.face=n>.2&&n<.75?"yawn":null,U.once("yawn",n>.2)&&Te.yawn()}},dance:{dur:4.4,pose:(n,e,t)=>{let i=wt(n,.1,.12),s=Math.sin(t*9),r=!K._held;Qe(e,{rz:1.6+s*.5,rx:0,rez:.7-s*.5,rex:0,headZ:s*.12,lean:s*.05},i),r&&Qe(e,{lz:-1.6+s*.5,lx:0,lez:-.7-s*.5,lex:0},i),U.bob=Math.abs(s)*.06*i,U.sway=Math.sin(t*4.5)*.35*i,U.face="sunny",U.beat(.42)&&(ut.getWorldPosition(Ve),Rt("note",Ve.clone().add(new x(fe(-.6,.6),.4,.3)),{v:new x(fe(-.2,.2),.6,0),size:.16,life:1.4,wob:.6,color:11006928}),Te.note())}},admire:{dur:2.2,pose:(n,e)=>{let t=wt(n,.35,.2);K._held||Qe(e,{lz:-.95,lx:0,lez:1.25,lex:.15},t),Qe(e,{rz:.95,rx:0,rez:-1.25,rex:.15,headX:-.08},t),U.face="squint"}},pet:{dur:1.4,pose:(n,e,t)=>{let i=wt(n,.15,.3),s=K._held?-1:1;Qe(e,{headZ:s*(.14+Math.sin(t*11)*.04),headX:.12},i),U.face="content",U.beat(.32)&&(ut.getWorldPosition(Ve),Rt("heart",Ve.clone().add(new x(fe(-.4,.4),.55,.3)),{v:new x(0,.6,.1),size:.12,life:1.1,wob:.4}))}},scroll:{dur:3.4,pose:(n,e)=>{let t=wt(n,.2,.2);Qe(e,{lz:-.12,lx:-1.15,lez:.6,lex:-.85,headX:.3,headZ:.04},t),U.headY=-.3*t,U.item={ry:Math.PI*t,rx:-.35*t,rz:.25*t},T.lookTarget.set(-.4,-.7),T.lastPointer=T.t,U.face=n>.2&&n<.62?"big":n>=.62&&n<.85?"squint":null;let i=Dt.get("phone");i&&i.userData.drawScreen&&U.beat(.08)&&i.userData.drawScreen(U.t*40),U.once("giggle",n>.62)&&Te.giggle()}},selfie:{dur:4.6,pose:(n,e,t)=>{let i=wt(n,.14,.16),s=xt((n-.6)/.12);Qe(e,{lz:-.6,lx:-2.39,lez:.08,lex:-.08,headX:-.1,headZ:-.1,rz:1.2,rx:-.3,rez:1.6,rex:-.25},i*(1-s)),Qe(e,{lz:-.3,lx:-1.3,lez:.35,lex:-.5,headX:.04,headZ:-.08},i*s),U.headY=-.32*i*(1-s),U.item={rx:-.3*i*(1-s),ry:(-2*(1-s)+Math.PI*s)*i},U.rightUpright=i*(1-s),hi(zt,n>.1&&n<.6?"peace":"open");let r=Dt.get("phone");r&&r.userData.selfie&&U.beat(.06)&&r.userData.selfie(n<.5?"view":n<.56?"flash":"photo",t),U.face=n<.16?null:n<.48?"big":n<.6?"wink":n<.9?"heart":null,U.once("shutter",n>.5)&&Bx(),U.once("photo",n>.535)&&Hx(),U.once("giggle",n>.72)&&Te.giggle()},end:()=>{let n=Dt.get("phone");n&&(n.userData.took=!1,n.userData.drawScreen&&n.userData.drawScreen(0))}},munch:{dur:4.4,pose:(n,e)=>{let t=wt(n,.14,.18),i=n<.64,s=xt((n-.66)/.1)*t;Qe(e,{rz:.2,rx:-1.72,rez:-.5,rex:-.62,headX:.24,headZ:-.08},t*(i?1:0)),Qe(e,{rz:.42,rx:_p(),rez:-.7,rex:-.35,headX:.04},s),i&&(e.rex+=Math.sin(U.t*20)*.04*t),U.rightUpright=i?t:0,U.once("grab",n>.05)&&(hi(zt,"pinch",.09,{dy:.035}),Bs.scale.setScalar(1),Bs.visible=!0);let r=Math.floor(U.t/.42);if(n>.24&&i&&U.once("bite"+r,!0)){Te.chomp(),Bs.scale.multiplyScalar(.85),Bs.getWorldPosition(Ve);for(let o=0;o<3;o++)Rt("glow",Ve.clone(),{v:new x(fe(-.3,.3),fe(0,.3),fe(.1,.4)),g:1.6,size:.025,life:.7,color:16096779})}U.once("gone",n>.64)&&(Bs.visible=!1,hi(zt,"open")),U.once("burp",n>.84)&&(Te.burp(),T.puff=1,ut.getWorldPosition(Ve),Rt("glow",Ve.clone().add(new x(0,-.1,.6)),{v:new x(0,.3,.2),size:.16,grow:1.6,life:1,color:14870768})),U.face=n<.2?"big":i?"kawaii":"stuffed"},cleanup:()=>{Bs.visible&&(Bs.visible=!1,hi(zt,"open"))}},flex:{dur:2.4,pose:(n,e)=>{let t=wt(n,.2,.25);Qe(e,vp({lz:-1.3,lx:-.25,lez:-1.75,lex:-.2,rz:1.3,rx:-.25,rez:1.75,rex:-.2,headX:-.06}),t),U.rightUpright=t,U.face=n>.18&&n<.86?"smirk":null,U.once("pow",n>.32)&&(Te.up(),An("star",8),T.bounceV+=.6)}},gym:{dur:9.4,pose:(n,e)=>{let t=wt(n,.07,.1),i=U.t-.75,s=n>.075&&n<.7?1:0;U.once("kit",n>.05)&&Fr(!0,"gym");let r=1.2,o=iu(i,r),a=iu(i-r/2,r),l=xt((n-.38)/.24),c=o.k*s,h=a.k*s,f=xt((n-.7)/.04)*(1-xt((n-.86)/.05)),u=xt((n-.87)/.05)*t,d=1-Math.max(f,u),g=1.62-.16*_t.buff;Qe(e,{lz:-.48,lx:-.12-.42*c,lez:.14,lex:-.2-g*c,rz:.48,rx:-.12-.42*h,rez:-.14,rex:-.2-g*h,headX:.02-.08*l*Math.max(c,h),headZ:(h-c)*.06},t*d),Qe(e,{lz:-.5,lx:.12,lez:.1,lex:0,rz:.5,rx:.12,rez:-.1,rex:0},f),Qe(e,{lz:-1.3,lx:-.25,lez:-1.75,lex:-.2,rz:1.3,rx:-.25,rez:1.75,rex:-.2,headX:-.06},u),U.rightUpright=0,U.freeHands=!0,U.bob=(-.015*(c+h)-.02*l*Math.max(c,h))*t,e.lean+=(h-c)*.04*l;let _=s&&(o.top&&o.n>=0||a.top&&a.n>=0);U.effort=s?.55+.45*l:0,U.strain=_?.4+.6*l:0,s&&i>0&&U.once("L"+o.n,o.top)&&(Te.lift(),o.n>1&&Bi(1+(l>.5?1:0))),s&&i>0&&U.once("R"+a.n,a.top)&&(Te.lift(),a.n>1&&l>.3&&Bi(1)),U.once("drop",n>.74)&&(Kr.forEach(p=>{p.visible=!1}),Te.thud(),T.bounceV-=.4),n>=.74&&n<.86?Bo(e,n,.74,.86):U.face=n<.075?"calm":s?_?"strain":l>.55?"puff":"focus":"smirk",U.once("pow",n>.9)&&(Te.up(),An("star",10),T.bounceV+=.7)},cleanup:()=>Ho()},bench:{dur:9.6,pose:(n,e)=>{let t=wt(n,.1,.1);U.once("kit",n>.01)&&Fr(!0,"bench"),U.benchPress=n>.14&&n<.79;let i=xt((n-.06)/.08)*(1-xt((n-.8)/.08));Object.assign(U,{freeHands:!0,tilt:-.95*i,legTilt:(-.5+.95*i)*t,floorY:qo,headFree:!0,liftK:t,facing:-.5*t});let s=U.t-1.5,r=iu(s,1.45,.34,.16),o=n>.15&&n<.76?1:0,a=o?r.k:0,l=xt((n-.42)/.24),c={lz:-1.05,lx:-.62,lez:0,lex:-.98,rz:1.05,rx:-.62,rez:0,rex:-.98},h={lz:-.3,lx:-1.32,lez:0,lex:-.02,rz:.3,rx:-1.32,rez:0,rex:-.02};U.press=a;let f={};for(let d in c)f[d]=Gt(c[d],h[d],a);Qe(e,{...f,headX:.3,headZ:0,lean:0},i),U.headY=0;let u=o&&r.top&&r.n>=0;U.effort=o?.6+.4*l:0,U.strain=u?.5+.5*l:o&&r.rising?.25:0,U.legKick=o?Math.sin(U.t*9)*.06*l:0,n>=.8&&n<.92?Bo(e,n,.8,.92):U.face=n<.12?null:n<.8?u||r.rising&&a>.45?"strain":l>.5?"puff":"focus":"smirk",o&&s>0&&U.once("rep"+r.n,r.top)&&(Te.lift(),r.n>=1&&Bi(1+(l>.5?1:0))),U.once("pow",n>.93)&&(Te.up(),An("star",8),T.bounceV+=.5)},cleanup:()=>Ho()},pilates:{dur:11.5,pose:(n,e,t)=>{let i=wt(n,.08,.1);U.once("kit",n>.01)&&Fr(!0,"pilates");let s=0,r=0,o=-.75;if(n<.52){let a=Math.max(0,U.t-.8)*1.45,l=(1-Math.cos(a))/2,c=Math.sin(a)<0;s=Gt(.3,-1.3,l)*xt(n/.08),Qe(e,{lz:-.3,lx:-1.35,lez:.1,lex:-.1,rz:.3,rx:-1.35,rez:-.1,rex:-.1,headX:.22+.12*(1-l)},i),U.face=l>.6?"focus":c&&l<.5?"strain":"focus",U.strain=c&&l<.45?.6:0,U.effort=.6,U.headY=.35*xt(-s)}else if(n<.84){s=-1.15,r=-.7;let a=Math.sin(t*16)*.16;Qe(e,{lz:-.22,lx:.22+a,lez:.05,lex:0,rz:.22,rx:.22+a,rez:-.05,rex:0,headX:.36},i),U.face=Math.floor(U.t/1.1)%2?"puff":"strain",U.strain=.55,U.effort=1,U.headY=.4,U.beat(.9)&&Bi(1)}else Qe(e,{lz:-1.15,rz:1.15,lez:.3,rez:-.3,headX:-.05},i),U.effort=0,U.strain=0,U.headY=0,n<.93?Bo(e,n,.84,.93):U.face="content";Object.assign(U,{freeHands:!0,tilt:s*i,legTilt:(-Math.PI/2-s+r)*i,floorY:.025,headFree:!1,liftK:i,facing:o*i}),U.once("breathe",n>.6)&&Te.puff()},cleanup:()=>Ho()},treadmill:{dur:8.6,pose:(n,e,t)=>{let i=wt(n,.1,.12),s=_t.round;U.once("kit",n>.02)&&Fr(!0,"treadmill");let r=Pt(t-(U.lastT??t),0,.1);U.lastT=t;let o=i*(n<.76?1:1-.75*xt((n-.76)/.08));U.step=(U.step||0)+12*(1-.3*s)*r*o;let a=Math.sin(U.step),l=xt((n-.35)/.3);Object.assign(U,{freeHands:!0,facing:1*i,stepAmp:.6*o,tilt:.12*o}),U.runPace=o,U.bob=0,Qe(e,{lz:-.4,lx:a*.75*o,lez:.15,lex:-1.3,rz:.4,rx:-a*.75*o,rez:-.15,rex:-1.3,headX:.06+.08*l,headZ:a*.04*o},i),Si.userData.speed=1.6*o,U.effort=n<.8?.5+.5*l:0,U.strain=0,n>=.82&&n<.94?Bo(e,n,.82,.94):U.face=n<.12?null:n<.35?"focus":n<.82?Math.floor(U.t/1.6)%3===2?"puff":"pant":"content";let c=Math.floor(U.step/Math.PI);n>.08&&n<.92&&U.once("s"+c,!0)&&(Te.step(),c%5===4&&n<.8&&Bi(1+(l>.5?1:0)))},cleanup:()=>{Si.userData.speed=1.6,Ho()}},jacks:{dur:6.4,pose:(n,e)=>{let t=wt(n,.08,.12),i=r0(U.t),s=i.active;U.once("kit",n>.01)&&Fr(!0,"jacks"),U.freeHands=!0;let r=i.spread;Qe(e,{lz:-.38-1.45*r,lez:.12,lx:0,lex:0,rz:.38+1.45*r,rez:-.12,rx:0,rex:0,headX:-.04*r},t),U.legSpread=r,U.jumpHeight=i.height;let o=xt((n-.3)/.3);i.landing>0&&U.once("land"+i.landing,!0)&&(Te.step(),i.landing%3===0&&Bi(1+(o>.6?1:0),1.1)),U.effort=s?.5+.5*o:0,n>=.8&&n<.93?Bo(e,n,.8,.93):U.face=n<.3?"kawaii":n<.55?"focus":n<.8?"pant":"content"},cleanup:()=>Ho()},belly:{dur:2.6,pose:(n,e,t)=>{let i=wt(n,.2,.25),s=!!K._held,r=_p();Qe(e,{rz:.42,rx:r,rez:-.7+Math.sin(t*9)*.1,rex:-.35,headX:.12},i),s||Qe(e,{lz:-.42,lx:r,lez:.7-Math.sin(t*9)*.1,lex:-.35},i),U.face=n>.15&&n<.85?"stuffed":null,U.once("burp",n>.6)&&Math.random()<.6&&Te.burp()}},stomp:{dur:1.8,pose:(n,e,t)=>{let i=wt(n,.1,.25);Qe(e,vp({lz:-.66,lx:.08,lez:.32,lex:-.12,rz:.66,rx:.08,rez:-.32,rex:-.12,headX:.12,headZ:Math.sin(t*14)*.05}),i),U.face="angry",U.once("hop",n>.12)&&(T.bounceV+=1.2),U.once("thud",n>.42)&&(Te.thud(),Te.grr(),ut.getWorldPosition(Ve),[-1,1].forEach(s=>{for(let r=0;r<3;r++)Rt("glow",Ve.clone().add(new x(s*.62,.3,0)),{v:new x(s*fe(.2,.5),fe(.4,.8),0),size:.13,grow:1.5,life:1,color:14870768})}))}},buzz:{dur:1.8,pose:(n,e,t)=>{let i=wt(n,.1,.2);Qe(e,{headZ:Math.sin(t*38)*.06,headX:-.04},i),bt.position.x+=Math.sin(t*70)*.012*i,T.lookTarget.set(Math.sin(t*9)*.8,.1),T.lastPointer=T.t,U.face="buzzed",U.once("zip",n>.1)&&Ke(880,.25,{type:"square",vol:.025,slide:1.6})}},swat:{dur:1.6,pose:(n,e)=>{let t=wt(n,.15,.3),i=Math.sin(Pt(n/.5,0,1)*Math.PI);if(Qe(e,{rz:1.5+i*.4,rx:-.3,rez:.5+i*.8,rex:0,headZ:-.06},t),U.face=n<.4?"worried":"squint",U.once("hit",n>.3)){let s=s0.find(r=>r.s.visible);s&&(s.pop=1.4,Te.ding(),Rt("spark",s.s.position.clone(),{size:.12,life:.4,add:!0}))}}},lick:{dur:3,pose:(n,e,t)=>{let i=wt(n,.22,.22);Qe(e,{lz:-.14,lx:-1.56,lez:.44,lex:-.52,headX:.16,headZ:.06},i),U.headY=-.4*i,U.item={rz:-.3*i},U.face=n>.24&&n<.8?"tongue":n>=.8?"content":null;let s=Dt.get("icecream");s&&s.userData.scoops.forEach((r,o)=>{r.scale.x=r.scale.z=1+Math.max(0,Math.sin(t*9+o))*.06*i}),n>.3&&n<.76&&U.beat(.35)&&Te.slurp()}},shake:{dur:2,pose:(n,e,t)=>{let i=wt(n,.15,.25),s=Math.sin(t*28)*i;if(Qe(e,{lez:.08+.25*s,lex:-1.1+.12*s,lx:-.35,headZ:-.12*i},1),U.item={rz:.3*s},T.lookTarget.set(-.5,-.3),T.lastPointer=T.t,U.face=n>.15&&n<.7?"big":n>=.7?"money":null,n>.15&&n<.7&&U.beat(.11)&&Te.coin(),U.once("pop",n>.72)){let r=Dt.get("piggy");r&&(r.getWorldPosition(Ve),tc(Ve.clone().add(new x(0,.1,0)),1,.5))}}},read:{dur:3.4,pose:(n,e)=>{let t=wt(n,.2,.2);Qe(e,{lz:-.2,lx:-1.2,lez:.5,lex:-.7,headX:.25},t),U.headY=-.25*t,U.item={rx:-.25*t};let i=Dt.get("receipt");i&&(i.userData.strip.scale.y=1+.6*xt((n-.1)/.4)*t),T.lookTarget.set(-.35+Math.sin(n*30)*.12,-.7+n*.3),T.lastPointer=T.t,U.face=n>.2&&n<.55?"big":n>=.55&&n<.72?"surprised":n>=.72?"content":null}},sit:{dur:7,pose:(n,e,t)=>{let i=wt(n,.14,.14);U.bob=-.17*i,U.legX=-1.35*i,Qe(e,{lez:.3,lex:-.2,rez:-.3,rex:-.2},K._held?0:i),Qe(e,{lz:K._held?e.lz:-.62,rz:.62,lean:Math.sin(t*.9)*.03,headX:.04+Math.sin(t*.5)*.04},i),U.face=n>.2&&n<.85?"calm":null,U.once("plop",n>.13)&&(Te.step(),T.bounceV+=.3)}},nod:{dur:3.4,pose:(n,e)=>{let t=xt(n/.7)*(n<.72?1:0),i=n>=.72?wt((n-.72)/.28,.1,.5):0,s=!!K._held;Qe(e,{headX:(s?.34:.45)*t-.12*i,headZ:.12*t,lean:.04*t},1),s&&Qe(e,{lz:-.66,lx:.08,lez:.1,lex:-.55},t),U.face=n<.72?"sleepy":"surprised",U.once("jolt",n>.72)&&(T.bounceV+=1,Te.bleep()),n<.7&&U.beat(1.1)&&(ut.getWorldPosition(Ve),Rt("z",Ve.clone().add(new x(.55,.45,.1)),{v:new x(.12,.35,0),size:.16,life:1.8,grow:.4,wob:.3}))}},hello:{dur:1.8,pose:(n,e,t)=>{let i=wt(n,.15,.25);Qe(e,{rz:1.4,rx:0,rez:1.25+Math.sin(t*16)*.35,rex:0,headZ:-.08},i),U.face="sunny",U.once("hop",n>.1)&&(T.bounceV+=1.3,Te.boop())}},walk:{dur:6,pose:(n,e,t)=>{let i=_t.round,s=_t.jitter,r=_t.buff,o=wt(n,.1,.14),a=i>.45&&n>.42&&n<.6,l=i>.45?(n<.42?n:n<.6?.42:n-.18)/.82:n,c=Math.sin(l*Math.PI*2)*.5*(1-.3*i),h=Math.cos(l*Math.PI*2),f=10*(1-.42*i)*(1+.55*s);U.walkX=c*o,U.facing=a?0:Math.atan2(h,.35)*.9*o*(h===0?0:1);let u=Pt(t-(U.lastT??t),0,.1);U.lastT=t,a||(U.step=(U.step||0)+f*u);let d=U.step,g=a?0:(.42*(1-.38*i)+.08*r)*o;U.stepAmp=g;let _=Math.sin(d);e.lean+=_*(.035+.13*i)*o*(a?0:1),U.bob=-Math.abs(_)*(.012+.04*i)*o*(a?0:1)+(s>.3?Math.abs(Math.sin(d*2))*.02*s*o:0);let p=.32*i;Qe(e,{lz:-.38-p+_*.25*(1-.5*i),rz:.38+p+_*.25*(1-.5*i)},K._held?0:o),K._held||Qe(e,{lx:_*(.45+.2*r)*(1-.4*i)},o),Qe(e,{rx:-_*(.45+.2*r)*(1-.4*i),headX:-.07*r+.08*i},o),a?(Qe(e,{headX:.18,rz:.42,rx:-.75,rez:-.7,rex:-.35},o),U.face="pant",U.once("puff",!0)&&(Te.puff(),Bi())):U.face=s>.5?"buzzed":r>.5?"smirk":null;let m=Math.floor(d/Math.PI);!a&&U.once("step"+m,!0)&&(i>.35?Te.thudStep():Te.step(),i>.5&&(T.bounceV-=.15))}}};K.body={round:0,jitter:0,bags:0,pings:0,party:0,buff:0};var _t={round:0,jitter:0,party:0,buff:0},Pn=null;function Sx(n){if((Pn==null?void 0:Pn.id)===n.id)return;Uu(!0),jr("all");let e=Pt(Number(n.from)||0,0,1),t=Pt(Number(n.to)||0,0,1);_t.round=e,K.body.round=t,Pn={id:n.id,from:e,to:t,t:0},T.nextIdle=8}function Tx(n){if(!Pn)return!1;let e=Pn;e.t+=n;let t=Pt((e.t-1.2)/2.4,0,1);return _t.round=ds?e.t<1.2?e.from:e.to:Gt(e.from,e.to,t*t*(3-2*t)),e.t>=4.2&&(_t.round=e.to,Pn=null,ms("sizeComplete",{id:e.id})),!0}function uu(n,e){if(!n||typeof n!="object")return;let t=(i,s=1)=>typeof i=="number"&&Number.isFinite(i)?Pt(i,0,s):0;K.body={round:t(n.round),jitter:t(n.jitter),bags:Math.round(t(n.bags,3)),pings:Math.round(t(n.pings,5)),party:t(n.party),buff:t(n.buff)},e&&Object.assign(_t,{round:K.body.round,jitter:K.body.jitter,party:K.body.party,buff:K.body.buff})}var wx=ae(Mt),Ax=[[.62,.58,-.45],[-.6,.66,.4],[.94,-.14,-.9]],Rx=Ax.map(([n,e,t],i)=>{let s=ae(wx,n,0,e);s.rotation.y=t;let r=["#f472b6","#fbbf24","#60a5fa"][i],o=ie(r,{roughness:.85,clearcoat:0}),a=F(new Ze(.22,.26,.11,2,.012),o,s,"item");a.position.y=.13;let l=F(new Ze(.225,.03,.115,2,.008),ie(nc(r,"#000000",.18),{roughness:.8}),s,"item");return l.position.y=.25,F(new $t(.055,.008,6,20,Math.PI),ie("#f8fafc",{roughness:.9}),s,"item").position.set(0,.26,0),hs(s,.1,{bg:"#ffffff",fg:r,dot:"#22c55e",size:.78}).position.set(0,.13,.0565),s.scale.setScalar(.001),s.visible=!1,s}),Cx=ot(128,128,(n,e)=>{n.fillStyle="#ef4444",n.beginPath(),n.arc(e/2,e/2,e*.42,0,7),n.fill(),n.fillStyle="#ffffff",n.beginPath(),n.moveTo(e*.32,e*.62),n.quadraticCurveTo(e*.32,e*.3,e/2,e*.3),n.quadraticCurveTo(e*.68,e*.3,e*.68,e*.62),n.lineTo(e*.74,e*.68),n.lineTo(e*.26,e*.68),n.closePath(),n.fill(),n.beginPath(),n.arc(e/2,e*.74,e*.06,0,7),n.fill()}),Iu=ae(gt,0,.36,qs(rn,sn,0,.36-ui)-.004);Iu.visible=!1;var i0=F(new it(.024,16,12),De.shade,Iu,"body");i0.scale.set(1,1.3,.35);var s0=Array.from({length:5},(n,e)=>{let t=new Is(new Ps({map:Cx,transparent:!0,depthWrite:!1}));return t.userData.noHit=!0,t.scale.setScalar(.001),t.visible=!1,Mt.add(t),{s:t,pop:0,k:0,ph:e*1.7}});function Px(){let n=ae(null),e=ie("#334155",{roughness:.35,metalness:.6});return F(new He(.018,.018,.29,12),De.silver,n,"item"),[-1,1].forEach(t=>{let i=F(new He(.056,.056,.04,24),e,n,"item");i.position.y=t*.132}),n.visible=!1,n}var Kr=[on,zt].map(n=>{let e=Px();return e.rotation.x=Math.PI/2,n.holdFix.add(e),e}),zl=(()=>{let n=ae(null);return n.visible=!1,n})();Vp.add(zl);var xp="";function bp(n){let e=Cu(kn());if(n&&xp!==e.key){zl.clear();let t=cs(e,{yb:()=>e.screenTop+.02,yt:()=>e.screenTop+.1,off:.03,m:4}),i=F(t.geo,ie("#ef4444",{roughness:.9,clearcoat:0,side:mt}),zl,"item");i.position.y=-e.half[1],xp=e.key}zl.visible=n}var Bs=(()=>{let n=ae(null),e=ie("#f59e0b",{roughness:.55}),t=F(new He(.068,.062,.03,24),e,n,"item");t.position.y=-.04;let i=F(new He(.072,.072,.026,24),ie("#78350f",{roughness:.8}),n,"item");i.position.y=-.013;let s=F(new Wn(.11,.006,.11),ie("#facc15",{roughness:.5}),n,"item");s.position.y=.003,s.rotation.y=.4;let r=F(new He(.076,.07,.008,18),ie("#22c55e",{roughness:.6}),n,"item");r.position.y=.011;let o=Zp(.07,.05,.07,e,n);o.position.y=.015;for(let a=0;a<7;a++){let l=a/7*Math.PI*2,c=F(new it(.005,6,4),ie("#fef3c7"),n,"item");c.position.set(Math.cos(l)*.035,.055,Math.sin(l)*.035),c.scale.set(1.6,.6,1)}return n.visible=!1,zt.holdFix.add(n),n})();function r0(n){let s=Pt(n-.48,0,4.4),r=Math.min(9,Math.floor(s/.44)),o=(s-r*.44)/.44,a=Pt((o-.2)/.8,0,1),c=r%2===0?xt(a):1-xt(a);return{active:n>=.48&&n<.48+.44*10,spread:c,height:.24*4*a*(1-a),landing:Math.min(10,Math.floor(s/.44))}}var Pl=new x;function Qo(n,e=3){n.updateWorldMatrix(!0,!1);let t=n.geometry.attributes.position,i=9;for(let s=0;s<t.count;s+=e)Pl.fromBufferAttribute(t,s).applyMatrix4(n.matrixWorld),bt.worldToLocal(Pl),Pl.y<i&&(i=Pl.y);return i}function Ix(n,e,t){let i=gt.scale.y,s=gt.scale.z,r=Math.cos(n),o=Math.sin(n),a=sn*Math.min(i,s),l=rn[1]*i,c=rn[2]*s,h=li+(ui*i-li)*r-((l-a)*Math.abs(r)+(c-a)*Math.abs(o)+a),f=n+Jn.rotation.x,u=Math.cos(f),d=Math.sin(f),g=Jn.position.y-li,p=li+g*r+ut.position.y*u-((Ei[1]-$n)*Math.abs(u)+(Ei[2]-$n)*Math.abs(d)+$n);return t?Math.max(e-h,.01-p):e-Math.min(h,p)}var ia=ae(bt),qo=.17,o0=ie("#111827",{roughness:.7}),fu=ie("#334155",{roughness:.4,metalness:.5}),Lu=(()=>{let n=ae(ia);return F(new Ze(.5,.07,.56,3,.03),o0,n,"item").position.set(0,qo-.035,-.24),[[-.16,-.02],[.16,-.02],[-.16,-.46],[.16,-.46]].forEach(([s,r])=>{F(new He(.02,.02,qo-.07,10),fu,n,"item").position.set(s,(qo-.07)/2,r)}),F(new Ze(.46,.03,.06,2,.012),fu,n,"item").position.set(0,.015,-.46),hs(n,.06,{bg:"#22c55e",size:.8}).position.set(0,qo-.035,.041),n.visible=!1,n})(),Hl=(()=>{let n=ae(_n),e=F(new Ze(.5,.48,.07,3,.03),o0,n,"item");return e.position.z=-.035,F(new He(.018,.018,.4,10),fu,n,"item").position.set(0,-.06,-.09),n.visible=!1,n})(),ai=(()=>{let n=ae(_n),e=ie("#1f2937",{roughness:.35,metalness:.6}),t=F(new He(.016,.016,1,12),De.silver,n,"item");t.rotation.z=Math.PI/2;let i=[-1,1].map(s=>{let r=ae(n);return[0,.05].forEach((o,a)=>{let l=F(new He(a?.11:.15,a?.11:.15,.04,28),e,r,"item");l.rotation.z=Math.PI/2,l.position.x=s*o}),r});return n.userData.fit=s=>{n.userData.halfGrip=s,t.scale.y=s*2+.5,i[0].position.x=-s-.14,i[1].position.x=s+.14},n.visible=!1,n})(),Du=(()=>{let n=ae(ia);F(new Ze(1,.025,2.1,2,.012),ie("#a78bfa",{roughness:.9,clearcoat:0}),n,"item").position.set(0,.0125,-.55);let t=hs(n,.16,{fg:"#ffffff",dot:"#22c55e",size:.85});return t.rotation.x=-Math.PI/2,t.position.set(0,.026,.38),n.visible=!1,n})(),Si=(()=>{let n=ae(ia),e=ie("#334155",{roughness:.4,metalness:.4}),t=ot(64,256,(l,c,h)=>{l.fillStyle="#111827",l.fillRect(0,0,c,h),l.fillStyle="#1f2937";for(let f=0;f<h;f+=16)l.fillRect(0,f,c,6)},{repeat:[1,4]});F(new Ze(.86,.1,1.5,3,.04),e,n,"item").position.set(0,.05,.05);let s=F(new yn(.7,1.4),new qn({map:t,roughness:.9}),n,"item");s.rotation.x=-Math.PI/2,s.position.set(0,.102,.05),[-1,1].forEach(l=>{nn([new x(l*.4,.1,.66),new x(l*.43,.75,.74),new x(l*.86,.78,.5),new x(l*.88,.78,.15)],.022,De.silver,n,!1,30)});let r=ot(256,128,(l,c,h)=>{l.fillStyle="#0b1220",l.fillRect(0,0,c,h),Vi(l,46,h/2,64,{}),l.fillStyle="#34d399",l.font="700 40px -apple-system, Arial",l.fillText("2.4 km",92,64),l.fillStyle="#94a3b8",l.font="600 24px -apple-system, Arial",l.fillText("keep going!",92,98)}),o=F(new Ze(.5,.2,.08,3,.03),e,n,"item");o.position.set(0,.62,.8),o.rotation.x=.5;let a=new tt(new yn(.42,.16),new qt({map:r}));return a.position.set(0,.62+.02,.8-.048),a.rotation.set(.5,Math.PI,0),a.userData.part="item",n.add(a),ki(n,(l,c)=>{n.visible&&(t.offset.y-=(c||.016)*(n.userData.speed??1.6))}),n.userData.base=new x(1.22,1,1.12),n.scale.copy(n.userData.base),n.userData.beltY=.102,n.visible=!1,n})();Lu.name="bench";Hl.name="backrest";ai.name="barbell";Du.name="mat";Si.name="treadmill";Kr.forEach((n,e)=>{n.name="dumbbell"+e});var $r={gym:[],bench:[Lu,Hl,ai],pilates:[Du],treadmill:[Si],jacks:[]},Wr=(()=>{let n=Wp(512,256,16,{seed:5,fade:.12,speed:1.2,repeat:[3,1]}),e=ot(4,128,(i,s,r)=>{let o=i.createLinearGradient(0,0,0,r);o.addColorStop(0,"#000"),o.addColorStop(.12,"#fff"),o.addColorStop(.7,"#aaa"),o.addColorStop(1,"#000"),i.fillStyle=o,i.fillRect(0,0,s,r)}),t=new tt(new He(.98,1.08,1.7,64,1,!0,.7,Math.PI*2-1.4),new qt({map:n.tex,alphaMap:e,color:"#4ade80",transparent:!0,opacity:.75,blending:_i,depthWrite:!1,side:mt}));return t.position.y=.85,t.userData.noHit=!0,t.userData.glow=!0,t.castShadow=!1,t.visible=!1,bt.add(t),t.userData.step=n.step,t})();var Lx=new Tt,Dx=new Tt,Ux=new Tt;function Nx(n,e){var w;let t=K.life,i=t!=="dead",s=kn(),r=s==="baby",o=K.body;Tx(n)||(_t.round=At(_t.round,i?o.round:o.round*.6,1.4,n)),_t.jitter=At(_t.jitter,i&&t==="ok"?o.jitter:0,2,n),_t.party=At(_t.party,i&&t==="ok"?o.party:0,2,n),_t.buff=At(_t.buff,o.buff,1.4,n);let a=_t.round,l=T.puff||0,c=1+Pt(-T.bounceV*.012,-.03,.05)*a,h=(1+.72*a+.06*l)*c,f=1+.86*a+.1*l;r||gt.scale.set(h,gt.scale.y*(1+.1*a),f);let u=dt.visible?dt.scale.x:1,d=.074*(((w=K._armK)==null?void 0:w.k)||1)*(1+.6*_t.buff)*(1+.28*a),g=Math.max((.45+.31*a+.025*l)*u+.05*_t.buff,rn[0]*h*u+d*.7+.018);on.g.position.x=-g,zt.g.position.x=g;let _=rn[2]*f*(dt.visible?dt.scale.z:1),p=U.name==="bench"?Math.max(0,_-.17)*wt(U.t/U.dur,.12,.12):0;[on,zt].forEach(D=>{D.g.position.z=p}),T.legSpread=U.name==="jacks"?U.legSpread:At(T.legSpread||0,U.legSpread||0,14,n),Xr.forEach((D,M)=>{let v=M?1:-1;D.position.x=v*(.14+.13*a+.15*T.legSpread),D.rotation.z=v*.32*T.legSpread,D.scale.set(1+.5*a,1-.14*a,1+.4*a),D.rotation.y=v*.32*a}),Iu.visible=!r&&a>.2&&!dt.visible,i0.scale.setScalar(Pt((a-.2)*2,.001,1));let m=new x(gt.scale.x*Gs.scale.x,gt.scale.y*Gs.scale.y,gt.scale.z*Gs.scale.z),b=1+.12*a,y=K.wear.neck&&Dt.get(K.wear.neck);if(y&&y.visible){let D=v=>v.isMesh&&(v.geometry.type==="TorusGeometry"||v.geometry.type==="TubeGeometry");(y.position.z>.15?[y]:y.children.filter(v=>!D(v))).forEach(v=>{v.userData.base||(v.updateMatrix(),v.userData.base={p:v.position.clone(),q:v.quaternion.clone(),s:v.scale.clone()},v.matrixAutoUpdate=!1);let P=v.userData.base,z=P.p.z;if(P.p.z>.15&&y!==v){let W=qs(rn,sn,P.p.x*Gs.scale.x,P.p.y-ui);z=W+(P.p.z-W)/m.z}else if(y===v){let W=qs(rn,sn,P.p.x,P.p.y-ui);z=W+(P.p.z-W)/m.z}v.matrix.makeTranslation(P.p.x,P.p.y,z).multiply(Lx.makeScale(1/m.x,1/m.y,1/m.z)).multiply(Ux.makeRotationFromQuaternion(P.q)).multiply(Dx.makeScale(P.s.x*b,P.s.y*b,P.s.z*b)),v.matrixWorldNeedsUpdate=!0})}["puffer_collar"].forEach(D=>{let M=Dt.get(D);if(!M||!M.visible)return;M.userData.baseScale||(M.userData.baseScale=M.scale.clone());let v=M.userData.baseScale,P=1+.3*a;M.scale.set(v.x*P/gt.scale.x,v.y,v.z*P/gt.scale.z)});let E=!r&&dt.visible&&Xs[K.wear.top]?K.wear.top:null;if(E){let D=Math.round(gt.scale.x/gt.scale.y*5)/5;D!==dt.userData.aspect&&(dt.userData.aspect=D,dt.material=qp("t:"+E,Xs[E],D))}let L=(1+.6*_t.buff)*(1+.28*a);[on,zt].forEach(D=>{let M=K._armK||{k:1,k2:1};D.upper.scale.set(M.k*L,1,M.k*L);let v=(1+.32*_t.buff)*(1+.22*a);D.fore.scale.set(M.k2*v,1,M.k2*v)});{let D=K._armK||{k:1,k2:1},M=D.k2*(1+.32*_t.buff)*(1+.22*a);Kr.forEach(P=>P.scale.set(1,1+.9*(M-1),1));let v=K.wear.watch&&Dt.get(K.wear.watch);v&&v.scale.set(M,1,M)}let I=_t.jitter;if(I>.01&&(bt.position.x+=Math.sin(e*57)*.008*I,Jn.rotation.z+=Math.sin(e*43)*.022*I,i&&e>(T.nextZap||0)&&(T.nextZap=e+fe(1.2,2.6)/Math.max(.3,I),Rt("spark",Ve.clone().add(new x(fe(-.5,.5),.75*T.scale,fe(0,.3))),{v:new x(fe(-.4,.4),.5,0),size:.09,life:.4,add:!0}))),Rx.forEach((D,M)=>{let v=i&&M<o.bags&&!T.kit,P=At(D.scale.x,v?1:.001,6,n);D.scale.setScalar(P),D.visible=P>.01}),ut.getWorldPosition(Ve),s0.forEach((D,M)=>{let v=i&&M<o.pings;if(D.k=At(D.k,v?1:0,5,n),D.s.visible=D.k>.02,!D.s.visible)return;let P=Math.max(1,o.pings),z=e*.55+M/P*Math.PI*2;v&&Math.random()<n*.12&&(D.pop=1,M===0&&Te.ding()),D.pop=Math.max(0,D.pop-n*3),D.s.position.set(Ve.x+Math.cos(z)*.98*T.scale,Ve.y+(.38+Math.sin(e*2.2+D.ph)*.06)*T.scale,Ve.z+Math.sin(z)*.62*T.scale+.05),D.s.scale.setScalar((.22+D.pop*.09+Math.sin(e*9+D.ph)*.006)*D.k*T.scale)}),_t.party>.3&&i&&e>(T.nextConfetti||0)){T.nextConfetti=e+fe(4,7);for(let D=0;D<10;D++)Rt("glow",Ve.clone().add(new x(fe(-.6,.6),.9,fe(0,.4))),{v:new x(fe(-.3,.3),fe(-.2,.3),fe(-.1,.2)),g:.8,size:.05,life:1.6,add:!0,color:new ge().setHSL(Math.random(),.9,.6).getHex()})}if(K.mood==="angry"&&i&&t==="ok"&&e>(T.nextSteam2||0)){T.nextSteam2=e+.45;let D=Math.random()<.5?-1:1;Rt("glow",Ve.clone().add(new x(D*.62*T.scale,.3*T.scale,0)),{v:new x(D*.25,.5,0),size:.12,grow:1.4,life:.9,color:14870768,wob:.2})}T.puff=Math.max(0,l-n*.6),zx(n,_)}var Mp=new x(0,-1,0);function zx(n,e){if(T.kit!=="bench")return;let t=!!U.benchPress,i=xt((U.t/U.dur-.14)/.04)*(1-xt((U.t/U.dur-.75)/.04));if(T.press=At(T.press||0,U.press||0,12,n),ai.visible=t&&i>.98,!t)return;let s=T.press,r=ai.userData.halfGrip;ai.position.set(0,.48+.12*s,e+.11+.09*s),ai.quaternion.identity(),[on,zt].forEach(o=>{let a=new ln().setFromAxisAngle(new x(0,1,0),o.s*Math.PI/2),l=o.holdIn.position.clone();l.x*=o.s,l.applyQuaternion(a);let c=new x(o.s*r,ai.position.y,ai.position.z).sub(l),h=c.clone().sub(o.g.position),f=h.length(),u=.19,d=.205,g=Pt(f,.016,u+d-.001),_=h.normalize(),p=(u*u-d*d+g*g)/(2*g),m=Math.sqrt(Math.max(0,u*u-p*p)),b=new x(o.s,0,0).addScaledVector(_,-o.s*_.x).normalize(),y=o.g.position.clone().addScaledVector(_,p).addScaledVector(b,m),E=new ln().setFromUnitVectors(Mp,y.clone().sub(o.g.position).normalize()),L=new ln().setFromUnitVectors(Mp,c.clone().sub(y).normalize());o.g.quaternion.slerp(E,i),o.elbow.quaternion.slerp(E.clone().invert().multiply(L),i),o.handUp.quaternion.slerp(L.clone().invert().multiply(a),i)})}function du(n){return Math.min(Qo(n.children[1],1),Qo(n.children[2],1))}function Ox(){if(U.name==="treadmill"&&Si.visible){Si.position.y=-bt.position.y/bt.scale.y;let n=Si.position.y+Si.userData.beltY*Si.scale.y,e=U.runPace||0,t=[];Xr.forEach((i,s)=>{let r=((U.step/(Math.PI*2)+s*.5)%1+1)%1,o=r>=.5,a=o?(r-.5)*2:r*2,l=.15*e,c=o?Gt(-l,l,xt(a)):Gt(l,-l,a);i.position.z=c,i.rotation.x=-Math.atan2(c,li)*.55,t[s]=o?Math.sin(a*Math.PI)*.12*e:0}),_n.position.y+=n+.025*e,Xr.forEach((i,s)=>{let r=du(i),o=n+.004+t[s],a=bt.worldToLocal(i.parent.localToWorld(new x)),l=bt.worldToLocal(i.parent.localToWorld(new x(0,1,0)));i.position.y+=(o-r)/(l.y-a.y)})}else if(U.name==="jacks"){bt.position.y=(U.jumpHeight||0)*bt.scale.y;let n=Math.min(...Xr.map(du));_n.position.y+=.004-n}}var a0={tilt:0,legTilt:0,floorY:null,headFree:!1,freeHands:!1,legSpread:0,liftK:1,effort:0,strain:0,legKick:0,benchPress:!1,press:0,runPace:0,jumpHeight:0},pu={sip:"drink",flip:"coin",tug:"balloon",scroll:"phone",selfie:"phone",lick:"icecream",shake:"piggy",read:"receipt"};function wn(n,e){let t=ic[n];return!t||Pn||pu[n]&&!(K._held&&wi[K._held]&&wi[K._held].kind===pu[n])||U.name&&!e?!1:(U.name&&Uu(!0),Object.assign(U,{name:n,t:0,dur:t.dur,face:null,headY:null,item:null,rightUpright:0,bob:0,sway:0,walkX:0,facing:0,step:0,stepAmp:0,legX:0,fired:{},lastBeat:-1,lastT:void 0,...a0}),!0)}function Uu(n){let e=U.name,t=ic[U.name];t&&t.end&&!n&&t.end(),t&&t.cleanup&&t.cleanup(),Object.assign(U,{name:null,face:null,headY:null,item:null,rightUpright:0,bob:0,sway:0,walkX:0,facing:0,stepAmp:0,legX:0,...a0}),hi(zt,"open"),$r[e]&&ms("workoutComplete",{completed:!n,workout:e})}U.once=(n,e)=>!e||U.fired[n]?!1:(U.fired[n]=!0,!0);U.beat=n=>{let e=Math.floor(U.t/n);return e===U.lastBeat?!1:(U.lastBeat=e,!0)};function Fx(n,e){U.name&&ic[U.name].pose(Pt(U.t/U.dur,0,1),n,e)}function Ep(){let n=new Date().getHours(),t=n>=22||n<6?["nod","nod","stretch","sit"]:["stretch","walk","dance","sit"],i=K._held&&wi[K._held]?wi[K._held].kind:null;i&&t.push(...Array(3).fill({drink:"sip",coin:"flip",balloon:"tug",phone:"scroll",icecream:"lick",piggy:"shake",receipt:"read"}[i]).filter(Boolean)),i==="phone"&&t.push("selfie","selfie"),K.wear.watch&&t.push("wrist","wrist");let s=K.body||{};return s.round>.3&&t.push("belly","belly","munch"),s.party>.3&&t.push("dance","dance"),s.jitter>.3&&t.push("buzz","buzz"),s.pings>0&&t.push("swat"),s.buff>.3&&t.push("flex","flex"),t}function Fr(n,e="gym"){let t=K._held&&Dt.get(K._held);if(Object.values($r).flat().forEach(i=>{i.visible=!1}),n){t&&(t.visible=!1),["hat","back","bag"].forEach(s=>{let r=K.wear[s],o=r&&Dt.get(Pu(s,r));o&&(o.visible=!1)}),K._hover=!1,Zr.visible=kn()!=="kid",Wr.visible=!1;let i=e==="pilates"||e==="jacks"?"open":"fist";hi(on,i),hi(zt,i),Kr.forEach(s=>{s.visible=e==="gym"}),($r[e]||[]).forEach(s=>{s.visible=!0,s.userData.pop=s.parent===ia&&s!==ai?0:1}),e==="bench"&&(ai.userData.fit(Math.abs(zt.g.position.x)+.05),ai.visible=!1,T.press=0),bp(!0),T.kit=e}else Kr.forEach(i=>{i.visible=!1}),bp(!1),T.kit=null,Jr()}var Ho=()=>{T.kit&&Fr(!1)};function Bi(n=2,e=1){if(K.life!=="ok")return;let t=new x;ut.getWorldPosition(t);for(let i=0;i<n;i++){let s=Math.random()<.5?-1:1,r=Math.random()<.3;Ve.set(r?fe(-.4,.4):s*.64,r?.5:fe(.05,.38),fe(.05,.4)),ut.localToWorld(Ve);let o=Ve.clone().sub(t).setY(0).normalize();Rt("drop",Ve.clone(),{v:o.multiplyScalar(fe(.5,.9)*e).add(new x(0,fe(.6,1.1)*e,fe(0,.3))),g:4.2,size:fe(.055,.075)*T.scale,life:1.6,aspect:.66,align:!0,splash:!0})}}function kx(){let n=Math.random()<.5?-1:1;Ve.set(n*.66,fe(-.15,.3),fe(-.1,.35)),ut.localToWorld(Ve),Rt("drop",Ve.clone(),{v:new x(n*.08,-.15,.04),g:3.2,size:fe(.045,.06)*T.scale,life:1.5,aspect:.66,align:!0,splash:!0})}var Nu=new zs(16777215,0,2.6,2);Mt.add(Nu);function Bx(){let n=Dt.get("phone");if(!n)return;n.getWorldPosition(Ve),Nu.position.copy(Ve),T.camFlash=1,Te.shutter(),Rt("glow",Ve.clone(),{size:.9,life:.28,add:!0,color:16777215});for(let t=0;t<6;t++)Rt("spark",Ve.clone(),{v:new x(fe(-.6,.6),fe(-.3,.6),fe(0,.5)),size:.06,life:.45,add:!0,drag:3});let e=document.createElement("canvas");e.width=192,e.height=130,na(e.getContext("2d"),192,130,{expr:"wink",col:Yr(),glow:.9,t:T.t}),eo._photo=ot(220,260,(t,i,s)=>{t.fillStyle="#f8fafc",un(t,0,0,i,s,10),t.fill();let r=t.createLinearGradient(0,14,0,196);r.addColorStop(0,"#38bdf8"),r.addColorStop(1,"#a78bfa"),t.fillStyle=r,t.fillRect(14,14,i-28,182),t.fillStyle="#e2e8f0",un(t,40,44,i-80,120,40),t.fill(),t.drawImage(e,50,62,i-100,82),t.fillStyle="#0f172a",t.font="700 22px -apple-system, Arial",t.textAlign="center",t.fillText("me + my stash",i/2,232)})}function Hx(){let n=Dt.get("phone");!n||!eo._photo||(n.getWorldPosition(Ve),Rt("_photo",Ve.clone().add(new x(0,.1,.1)),{v:new x(.12,.42,.2),size:.34,aspect:220/260,life:2.2,drag:1.2,wob:.12}))}function Vx(){let n=K._held&&Dt.get(K._held);n&&(n.getWorldPosition(Ve),Rt("glow",Ve.clone().add(new x(fe(-.03,.03),.16,.02)),{v:new x(0,.25,0),size:.03,life:.6,add:!0,color:16777215}),Te.slurp())}var Vl=new pl,Gl=new j,kr=null,Cn=null;jn.addEventListener("pointerdown",n=>{kr={x:n.clientX,y:n.clientY,t:performance.now()},jp(),Qp(n);let e=Gx(n);Cn=e&&e.part==="head"&&K.life==="ok"?{x:n.clientX,y:n.clientY,dist:0}:null,Cn&&(kt.enabled=!1)});jn.addEventListener("pointermove",n=>{Qp(n),Cn&&(Cn.dist+=Math.hypot(n.clientX-Cn.x,n.clientY-Cn.y),Cn.x=n.clientX,Cn.y=n.clientY,Cn.dist>60&&(Cn.dist=0,U.name!=="pet"?(wn("pet",!0),Te.purr(),ms("tap",{part:"pat"})):U.t=Math.min(U.t,.4)))});var l0=n=>{kr&&!(Cn!=null&&Cn.dist)&&Math.hypot(n.clientX-kr.x,n.clientY-kr.y)<10&&performance.now()-kr.t<450&&Wx(n),kr=null,Cn=null,kt.enabled=!0};jn.addEventListener("pointerup",l0);jn.addEventListener("pointercancel",l0);function Gx(n){let e=jn.getBoundingClientRect();Gl.set((n.clientX-e.left)/e.width*2-1,-((n.clientY-e.top)/e.height)*2+1),Vl.setFromCamera(Gl,jt);let t=Vl.intersectObject(bt,!0).filter(r=>!r.object.userData.noHit&&!r.object.isSprite&&!r.object.isLine&&Wi(r.object));if(!t.length)return null;let i=t[0].object,s=null;for(;i&&!s;)s=i.userData.part,i=i.parent;return{part:s||"body",point:t[0].point,object:t[0].object}}function Wi(n){for(;n;){if(!n.visible)return!1;n=n.parent}return!0}function Wx(n){let e=jn.getBoundingClientRect();Gl.set((n.clientX-e.left)/e.width*2-1,-((n.clientY-e.top)/e.height)*2+1),Vl.setFromCamera(Gl,jt);let t=Vl.intersectObject(bt,!0).filter(r=>!r.object.userData.noHit&&!r.object.isSprite&&!r.object.isLine&&Wi(r.object));if(!t.length)return;let i=t[0].object,s=null;for(;i&&!s;)s=i.userData.part,i=i.parent;Xx(s||"body",t[0].point)}function Xx(n,e){let t=K.life;ms("tap",{part:n});let i=T.t;if(T.taps=T.taps.filter(r=>i-r<2.2),T.taps.push(i),t==="dead"){T.plantWiggle=1,Ke(220,.4,{vol:.05,slide:.8});return}if(T.taps.length>=5&&t!=="critical"){T.taps=[],T.spin=1,T.dizzy=1.8,Te.whoosh(),setTimeout(()=>Te.giggle(),500);return}if(t==="critical"){c0(10),Te.zap(),T.bounceV+=.6;return}if(t==="glitch"){T.glitchJit=fe(-.2,.2),Te.zap();return}if(t==="low"){T.squint=.6,Te.snore();return}if(n==="antenna"){T.flash=1,Te.bleep(),An("star",6);return}if(n==="slot"||n==="body"&&e.y<.9){let r=new x;wu.getWorldPosition(r),tc(r,1,.6),Rt("plus",r.clone().add(new x(0,.15,.2)),{v:new x(0,.7,0),size:.24,aspect:2,life:1.1}),Te.coin(),T.bounceV+=.9;return}if(n==="arm"){if(K.wear.watch&&e.x>0&&wn("wrist",!0))return;T.wave=1.2,Te.giggle();return}if(n==="item"){let r=K._held&&wi[K._held]?wi[K._held].kind:null,o={drink:"sip",coin:"flip",balloon:"tug",phone:"selfie",icecream:"lick",piggy:"shake",receipt:"read"}[r];if(r==="phone"&&(o=(T.phoneTaps=(T.phoneTaps||0)+1)%2?"selfie":"scroll"),o&&qx(e)&&wn(o,!0))return;T.bounceV+=.8,Te.pick(),An("star",5);return}if(n==="plant"){T.bounceV+=.8,Te.pick(),An("star",5);return}T.squint=1.1,T.bounceV+=1.5,Te.boop();let s=new x;ut.getWorldPosition(s);for(let r=0;r<5;r++)Rt("heart",s.clone().add(new x(fe(-.5,.5),fe(.1,.5),.5)),{v:new x(fe(-.3,.3),fe(.7,1.2),.1),size:fe(.1,.17),life:fe(1,1.5),wob:.4})}function qx(n){let e=K._held&&Dt.get(K._held);return e?(e.getWorldPosition(Ve),Ve.distanceTo(n)<.45):!1}function c0(n){let e=new x;ec[1].getWorldPosition(e);for(let t=0;t<n;t++)Rt("spark",e.clone().add(new x(.06,.05,.05)),{v:new x(fe(.2,1.4),fe(.4,1.6),fe(-.4,.6)),g:4,size:fe(.04,.09),life:fe(.35,.7),add:!0})}var Ve=new x,Sp=new ln,Yx=new ln,Wl=performance.now(),Tp=!0,Xl=0;function zu(n){let e=Math.min(.05,(n-Wl)/1e3);Wl=n,T.t+=e,h0(e),eb(e),kt.update(),Fl(),!ks.checked&&T.t>1&&(ks.frames++,ks.time+=e,ks.time>2.5&&(ks.checked=!0,ks.time/ks.frames>.024&&(Fn=null,On=null,vn.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5)),Ou()))),Tp&&(Tp=!1,ms("ready",{ms:Math.round(performance.now())})),Xl=T.paused?0:requestAnimationFrame(zu)}function h0(n){let e=T.t,t=K.life,i=kn(t);if(["squint","dizzy","spin","boot","charge","wave","flash","plantWiggle","surprise","idleFaceT"].forEach(A=>{T[A]>0&&(T[A]=Math.max(0,T[A]-n*(A==="spin"?1.25:A==="flash"?2.5:1)))}),T.crtOn&&(T.crt=Math.min(1,T.crt+n/.9),T.crt>=1&&(T.crtOn=!1,T.crt=0)),T.nextBlink-=n,T.nextBlink<=0&&(T.blinkT=.16,T.nextBlink=fe(2,5.2),Math.random()<.2&&(T.nextBlink=.25)),T.blinkT>0?(T.blinkT-=n,T.blink=Math.sin(Pt(1-T.blinkT/.16,0,1)*Math.PI)):T.blink=0,T.nextIdle-=n,T.nextIdle<=0){if(T.nextIdle=fe(8,15),t==="ok"&&K.mood==="angry"&&!ds&&i!=="baby"&&!U.name)wn(Math.random()<.6?"stomp":Il(Ep()));else if(t==="ok"&&K.mood==="happy"&&!ds){let A=Math.random();i!=="baby"&&!U.name&&A<.55?wn(Il(Ep())):A<.66?T.squint=.9:A<.8?(T.idleFace=Il(["calm","smirk","tongue","kawaii"].filter(B=>B!==K.face)),T.idleFaceT=1.4):A<.9&&i!=="baby"?T.wave=1.1:(T.surprise=.7,T.bounceV+=.7)}}e-T.lastPointer>3&&(T.nextWander-=n,T.nextWander<=0&&(T.lookTarget.set(fe(-.7,.7),fe(-.4,.5)),T.nextWander=fe(1.6,3.6)));let s=t!=="dead";T.look.x=At(T.look.x,s?T.lookTarget.x:0,6,n),T.look.y=At(T.look.y,s?T.lookTarget.y:0,6,n);let r=Lp[i];T.scaleV+=(r-T.scale)*120*n,T.scaleV*=Math.exp(-9*n),T.scale+=T.scaleV*n,T.bounceV+=-T.bounceY*160*n,T.bounceV*=Math.exp(-7*n),T.bounceY+=T.bounceV*n;let o=K.mood==="cheer"&&t!=="dead"&&!np()?Math.abs(Math.sin(e*4.5))*.12:0,a=K._hover&&t!=="dead"?.16+Math.sin(e*2.2)*.05:0;T.hoverY=At(T.hoverY,a,3,n);let l=_t.round,c=Math.sin(e*(t==="low"?1.2:2.1-.7*l))*(ds?.004:.012+.018*l),h=U.name&&$r[U.name]?1:1-Pt(T.bounceV*.02,-.06,.06);bt.scale.set(T.scale/Math.sqrt(h),T.scale*h,T.scale/Math.sqrt(h)),bt.position.y=Math.max(0,T.bounceY)+o+T.hoverY,bt.rotation.y=(T.spin>0?(1-T.spin)*Math.PI*2:0)+(T.facing||0),gt.scale.y=1+c,Jn.position.y=(i==="baby"?.1:.74-.07*l)+c*.6,U.name&&(U.t+=n,(U.t>=U.dur||t!=="ok")&&Uu(t!=="ok"));let f=U.name&&U.effort||0;T.sweat=Pt((T.sweat||0)+(f?f*.2:t==="ok"?-.045:-.3)*n,0,1),t==="ok"&&i!=="baby"&&T.sweat>.12&&Math.random()<n*T.sweat*2.4&&kx(),t==="ok"&&i!=="baby"&&T.sweat>.5&&f>.7&&e>(T.nextHeat||0)&&(T.nextHeat=e+fe(.5,1.1),ut.getWorldPosition(Ve),Rt("glow",Ve.clone().add(new x(fe(-.4,.4),.6*T.scale,fe(-.1,.2))),{v:new x(fe(-.05,.05),.45,0),size:.1,grow:1.6,life:1.1,wob:.25,color:14870768}));let u=e0(e),d=t==="dead"?4:12.5,g=.9;gp.forEach(A=>{let B=(Cl[A]||0)+(d*d*(u[A]-oi[A])-2*g*d*(Cl[A]||0))*n;Cl[A]=B,oi[A]+=B*n}),U.name==="jacks"&&gp.forEach(A=>{oi[A]=u[A],Cl[A]=0});let _=U.strain?Math.sin(e*43)*.03*U.strain:0;on.g.rotation.set(oi.lx+_,0,oi.lz),on.elbow.rotation.set(oi.lex-_,0,oi.lez),zt.g.rotation.set(oi.rx-_,0,oi.rz),zt.elbow.rotation.set(oi.rex+_,0,oi.rez),[on,zt].forEach(A=>{let B=A===on?K._held&&i!=="baby"&&t!=="dead"&&!U.freeHands?1:0:U.rightUpright||0;A.upright=At(A.upright,B,10,n),Sp.copy(A.g.quaternion).multiply(A.elbow.quaternion).invert(),A.handUp.quaternion.copy(Yx).slerp(Sp,A.upright)});let p=t==="ok"&&!U.name?Math.sin(e*.7)*.018:0;T.lean=At(T.lean,u.lean+p,t==="dead"?1.6:5,n),_n.rotation.z=T.lean;let m=t==="dead"?1.6:7;Jn.rotation.z=At(Jn.rotation.z,u.headZ,m,n)+(U.strain?Math.sin(e*37)*.012*U.strain:0),Jn.rotation.x=At(Jn.rotation.x,u.headX+(s?-T.look.y*.12:0),m,n),ut.rotation.y=At(ut.rotation.y,U.headY!==null&&U.headY!==void 0?U.headY:s?T.look.x*.28:0,6,n),T.walkX=At(T.walkX||0,U.walkX||0,4,n),T.facing=At(T.facing||0,U.facing||0,5,n),bt.position.x=T.walkX,bt.position.y+=T.bob=At(T.bob||0,U.bob||0,6,n),T.legX=At(T.legX||0,U.legX||0,6,n),Xr.forEach((A,B)=>{A.position.y=-li,A.position.z=0,A.rotation.x=Math.sin((U.step||0)+B*Math.PI)*(U.stepAmp||0)+T.legX+(U.legKick||0)*(B?-1:1)}),_n.rotation.y=U.sway||0,T.tilt=At(T.tilt||0,U.tilt||0,4.5,n),T.legTilt=At(T.legTilt||0,U.legTilt||0,4.5,n),_n.rotation.x=T.tilt,Tu.rotation.x=T.legTilt;let b=U.floorY!==void 0&&U.floorY!==null?Ix(T.tilt,U.floorY,U.headFree)*(U.liftK??1):0;if(T.lift=At(T.lift||0,b,7,n),_n.position.set(0,li-li*Math.cos(T.tilt)+T.lift,-li*Math.sin(T.tilt)),U.floorY!==void 0&&U.floorY!==null){let A=Qo(dt.visible?dt:ci),B=Qo(Ql),H=U.liftK??1,Y=U.headFree?Math.max(U.floorY*H+.004-A,.012-B):U.floorY*H+.004-Math.min(A,B);Y>0&&(_n.position.y+=Y,T.lift+=Y)}Nx(n,e),Hl.visible&&Hl.position.set(0,.5*gt.scale.y,-(rn[2]*gt.scale.z*(dt.visible?dt.scale.z:1)+.006));for(let A of[Lu,Du,Si]){if(!A.visible||(A.userData.pop??1)>=1)continue;A.userData.pop=Math.min(1,A.userData.pop+n*2.6);let B=A.userData.pop,H=1+2.2*Math.pow(B-1,3)+1.2*Math.pow(B-1,2),Y=A.userData.base||Ve.set(1,1,1);A.scale.set(Y.x,Y.y*Math.max(.001,H),Y.z)}Ox(),dt.visible&&(gt.updateWorldMatrix(!0,!1),Zo.normal.set(0,1,0),Zo.constant=-kl,Zo.applyMatrix4(gt.matrixWorld));let y=K._held&&Dt.get(K._held);if(y){let A=U.item||{};y.position.set(A.x||0,(y.userData.baseY||0)+(A.y||0),A.z||0),y.rotation.set(A.rx||0,A.ry||0,A.rz||0)}{let A=Jn.rotation.z+_n.rotation.z,B=Jn.rotation.x,H=bt.position.y,Y=T.antPrev?{z:A-T.antPrev.z,x:B-T.antPrev.x,y:H-T.antPrev.y}:{z:0,x:0,y:0};T.antPrev={z:A,x:B,y:H},T.antV=T.antV||{z:0,x:0},T.ant=T.ant||{z:0,x:0};let Q=t==="dead"?-.9:Math.sin(e*3)*.03,$=0;T.antV.z+=-Y.z*40+(Q-T.ant.z)*120*n,T.antV.x+=-Y.x*40-Y.y*12+($-T.ant.x)*120*n,T.antV.z*=Math.exp(-6*n),T.antV.x*=Math.exp(-6*n),T.ant.z=Pt(T.ant.z+T.antV.z*n,-1,1),T.ant.x=Pt(T.ant.x+T.antV.x*n,-.6,.6),Zr.rotation.z=T.ant.z,Zr.rotation.x=T.ant.x}Au.position.x=Ru.position.x=t==="glitch"&&Math.random()<.15?fe(-.01,.01):0;let E=t==="dead",L=E?Zx.set(Oo.shell):Kn.shell;De.shell.color.lerp(L,1-Math.exp(-4*n)),De.shade.color.lerp(E?Jx.set(Oo.shade):Kn.shade,1-Math.exp(-4*n)),De.sleeve.color.lerp(E&&!dt.visible?Kx.set(Oo.shell):Kn.sleeve,1-Math.exp(-6*n)),De.fore.color.lerp(E&&!(dt.visible&&Kn.longSleeve)?jx.set(Oo.shell):Kn.fore,1-Math.exp(-6*n)),De.leg.color.lerp(E?$x.set(Oo.shade):Kn.leg,1-Math.exp(-6*n));let I=nu();zr.set(I),T.camFlash>0&&(T.camFlash=Math.max(0,T.camFlash-n*4.5)),Nu.intensity=(T.camFlash||0)*9,vn.toneMappingExposure=.86+(T.camFlash||0)*.55;let w=i==="grown"?2.6:1.6;t==="low"&&(w=.8),E&&(w=0),T.flash>0&&(w+=T.flash*6),t==="critical"&&(Math.random()<.08?T.flicker=fe(.15,1):T.flicker=At(T.flicker,1,4,n),w*=T.flicker),De.led.emissive.copy(zr),De.led.emissiveIntensity=w,au.emissive.copy(zr),au.emissiveIntensity=E?0:w*.55,ps.material.color.copy(zr),ps.material.opacity=(t==="low"?.4:.9)+T.flash*.6,ps.scale.setScalar(.5+Math.sin(e*3)*.04+T.flash*.5),Ws.material.color.copy(zr),Ws.material.opacity=E?0:.7,Ws.visible=!E,Ko.color.copy(zr),Ko.intensity=E?0:(t==="low"?.35:.9)*(t==="critical"?T.flicker:1),$l.emissiveIntensity=E?.6:t==="low"?.85:1.3;let D=t0(e);D.chub=Math.round(_t.round*10)/10,D.sweat=t==="ok"&&i!=="baby"?Math.round(T.sweat*10)/10:0;let M=[D.chub,D.expr,D.col,(D.glow||0).toFixed(2),Math.round((D.lx||0)*30),Math.round((D.ly||0)*30),Math.round((D.blink||0)*12),D.crt?D.crt.toFixed(3):0,D.progress?D.progress.toFixed(2):0,D.expr==="glitch"||D.expr==="dizzy"||D.expr==="buzzed"||D.expr==="pant"||D.expr==="strain"||D.expr==="matrix"||D.sweat>.05?D.t.toFixed(2):0,D.sweat,D.mask||"",D.fangs?1:0].join("|");M!==yp&&(yp=M,na(ux,Su,zp,D),Jo.needsUpdate=!0);let v=E&&e-T.deadAt>1.4?1:0;T.plant=At(T.plant,v,v?1.3:4,n),Ti.visible=T.plant>.01,$o.visible=Ti.visible;let P=T.plant<1?1-Math.pow(1-T.plant,3):1;if(Ti.scale.setScalar(Math.max(.001,P*(i==="baby"?.75:1))),Ti.rotation.z=Math.sin(e*1.4)*.05+Math.sin(e*18)*.12*T.plantWiggle,$o.scale.setScalar(Math.max(.001,P)),t==="low"&&e>T.nextZ&&(T.nextZ=e+1.3,ut.getWorldPosition(Ve),Rt("z",Ve.clone().add(new x(.55,.45,.1)),{v:new x(.12,.35,0),size:.18,life:2.2,grow:.4,wob:.3})),t==="critical"&&e>T.nextSpark&&(T.nextSpark=e+fe(.4,1.4),c0(6),Math.random()<.4&&Te.zap()),K.mood==="cheer"&&!np()&&t!=="dead"&&e>T.nextCheer&&(T.nextCheer=e+.9,ut.getWorldPosition(Ve),tc(Ve.clone().add(new x(0,.6,0)),1,1.4)),K._held==="coffee"&&e>(T.nextSteam||0)){T.nextSteam=e+.5;let A=Dt.get("coffee");A&&Wi(A)&&(A.getWorldPosition(Ve),Rt("glow",Ve.clone().add(new x(fe(-.02,.02),.17,0)),{v:new x(fe(-.03,.03),.18,0),size:.07,life:1.8,grow:1.2,wob:.2,color:13358561}))}T.sparkle-=n,T.sparkle<=0&&(T.sparkle=.35,Dt.forEach(A=>{if(A.visible&&A.userData.sparkle&&Wi(A)){let B=new zi().setFromObject(A);B.isEmpty()||Rt("star",new x(fe(B.min.x,B.max.x),fe(B.min.y,B.max.y),B.max.z+.02),{size:fe(.05,.1),life:.5,add:!0})}}));let z=xu().id==="black"&&!E;ou.intensity=At(ou.intensity,E?.6:.85,3,n),Yo.color.lerp(E?wp.set("#94a3b8"):wp.set("#7dd3fc"),1-Math.exp(-3*n)),Yo.intensity=At(Yo.intensity,z?2.6:1.7,3,n),Xi.intensity=At(Xi.intensity,E?1.7:2.3,3,n),Np.color.lerp(E?Ap.set("#64748b"):Ap.set(nu()==="#000000"?"#34d399":nu()),1-Math.exp(-3*n)),bu.classList.toggle("dead",E),Mt.background=E?ru.dead:ru.live,Jl.scale.setScalar(T.scale*(1-Math.min(.5,bt.position.y))),Yp.forEach(A=>A.fn(e,n));let W=K.wear;W.glasses==="foundershades"&&!E&&Xp.step(n),Wr.visible=W.hat==="foundercap"&&!E&&!T.kit,Wr.visible&&(Wr.userData.step(n),Wr.material.opacity=(t==="ok"?.7:.3)*(.92+Math.sin(e*2.3)*.08)),bx(n),Ex(n)}var Zx=new ge,Jx=new ge,Kx=new ge,$x=new ge,wp=new ge,Ap=new ge,jx=new ge,zr=new ge,ea=5;function Ou(){let n=bu.getBoundingClientRect(),e=Math.max(1,n.width),t=Math.max(1,n.height);vn.setSize(e,t,!1),jt.aspect=e/t;let i=Math.tan(yl.degToRad(jt.fov/2)),s=1.9/i,r=1.25/(i*jt.aspect),o=Math.max(s,r),a=jt.position.clone().sub(kt.target),l=a.length();a.setLength(l*(o/ea)),jt.position.copy(kt.target).add(a),ea=o,kt.minDistance=o*.5,kt.maxDistance=o*1.7,jt.updateProjectionMatrix(),Fn&&(Fn.setPixelRatio(vn.getPixelRatio()),Fn.setSize(e,t)),On&&(On.setPixelRatio(vn.getPixelRatio()),On.setSize(e,t)),T.paused&&Fl()}new ResizeObserver(Ou).observe(bu);var Qx={hat:"head",glasses:"head",top:"body",neck:"body",bag:"body",hand:"body",watch:"body",back:"back"},Et={on:!1,t:0,fromT:new x,toT:new x,from:new ri,to:new ri};function jr(n){if(u0=n||"all",Qr=0,ds)return;kn(K.life)==="baby"&&n!=="all"&&(n="head");let t=new x,i=new ri().setFromVector3(jt.position.clone().sub(kt.target)),s=1,r=Math.abs(i.theta)>1.1?.3*Math.sign(i.theta||1):i.theta,o=1.42;n==="head"?(ut.getWorldPosition(t),t.y+=.04,s=.64):n==="body"?(ci.getWorldPosition(t),t.y+=.08,s=.56,o=1.4):n==="back"?(ci.getWorldPosition(t),t.y+=.26,s=.86,r=2.45,o=1.32):(t.set(0,.9,0),r=.18,o=1.45),Et.fromT.copy(kt.target),Et.toT.copy(t),Et.from.copy(i),Et.to.set(ea*s,o,r);let a=Et.to.theta-Et.from.theta;for(;a>Math.PI;)a-=Math.PI*2;for(;a<-Math.PI;)a+=Math.PI*2;Et.to.theta=Et.from.theta+a,Et.t=0,Et.on=!0}function eb(n){if(Qr&&T.t>Qr&&jr(u0),!Et.on)return;Et.t=Math.min(1,Et.t+n/.9);let e=Et.t<.5?2*Et.t*Et.t:1-Math.pow(-2*Et.t+2,2)/2;kt.target.lerpVectors(Et.fromT,Et.toT,e);let t=new ri(Gt(Et.from.radius,Et.to.radius,e),Gt(Et.from.phi,Et.to.phi,e),Gt(Et.from.theta,Et.to.theta,e));jt.position.copy(kt.target).add(new x().setFromSpherical(t)),Et.t>=1&&(Et.on=!1)}var u0="all",Qr=0;jn.addEventListener("pointerdown",()=>{Et.on=!1,Qr=0});jn.addEventListener("pointerup",()=>{Qr=T.t+5});function Gi(n,e,t){let i=Math.abs(n.x)-(e[0]-t),s=Math.abs(n.y)-(e[1]-t),r=Math.abs(n.z)-(e[2]-t),o=Math.max(i,0),a=Math.max(s,0),l=Math.max(r,0);return Math.sqrt(o*o+a*a+l*l)+Math.min(Math.max(i,Math.max(s,r)),0)-t}var su=(n,e,t)=>Math.hypot(n.x,n.y-Pt(n.y,-t/2,t/2),n.z)-e;function tb(n=["hand"],e={}){Mt.updateMatrixWorld(!0);let t=[];if(e.hand){let c=on,h=f=>u=>(u.length()-1)*Math.min(f.x,f.y,f.z);t.push({name:"palm",m:c.palm,sdf:h(c.palm.scale)}),c.fingers.children.forEach((f,u)=>{let{radius:d,tube:g,arc:_}=f.geometry.parameters;t.push({name:"finger"+u,m:f,sdf:p=>{let m=Math.atan2(p.y,p.x);return m<0&&(m+=Math.PI*2),m<=_?Math.hypot(Math.hypot(p.x,p.y)-d,p.z)-g:Math.min(Math.hypot(p.x-d,p.y,p.z),Math.hypot(p.x-d*Math.cos(_),p.y-d*Math.sin(_),p.z))-g}})}),t.push({name:"thumb",m:c.thumb.children[0],sdf:f=>su(f,.024,.036)})}e.arms&&[on,zt].forEach((c,h)=>{t.push({name:"upper"+h,m:c.upper,sdf:f=>su(f,.074,.12)}),t.push({name:"fore"+h,m:c.fore,sdf:f=>su(f,.068,.1)})}),kn()==="baby"?t.push({name:"head",m:Bp,sdf:c=>Gi(c,[.56,.54,.49],.48)}):(t.push({name:"head",m:Ql,sdf:c=>Gi(c,[.64,.54,.5],.4)}),t.push({name:"body",m:ci,sdf:c=>Gi(c,[.4,.3,.31],.24)}),e.clothes&&dt.visible&&t.push({name:"shirt",m:dt,sdf:c=>Gi(c,rn,sn)}),ec.forEach((c,h)=>{Wi(c)&&t.push({name:"pod"+h,m:c,sdf:f=>f.length()-.135})}));let s=[],r=new Tt,o=new x,a={},l=n.map(c=>{let h=K.wear[c],f=Pu(c,h);return h&&Dt.has(f)?[h,Dt.get(f)]:null}).filter(Boolean).concat((e.objects||[]).map((c,h)=>[c.name||"object"+h,c]));for(let[c,h]of l){if(!Wi(h))continue;let f=null;h.traverse(u=>{if(!u.isMesh||!u.visible||!u.geometry||!u.geometry.attributes.position)return;let d=u.geometry.attributes.position;for(let g of t)if(!(u.userData.underHead&&g.name==="head")){r.copy(g.m.matrixWorld).invert();for(let _=0;_<d.count;_+=2){o.fromBufferAttribute(d,_).applyMatrix4(u.matrixWorld).applyMatrix4(r);let p=g.sdf(o);p<-(e.tol??.004)&&(!f||p<f.depth)&&(f={item:c,part:g.name,depth:+p.toFixed(3)}),e.gaps&&p<(a[g.name]??9)&&(a[g.name]=p)}}}),f&&s.push(f)}return e.gaps?{out:s,gaps:Object.fromEntries(Object.entries(a).map(([c,h])=>[c,+h.toFixed(3)]))}:s}function nb(n,e=1/30){for(let t=0;t<n;t+=e)T.t+=e,h0(e)}function mu(n,e={}){if(!n||typeof n!="object")return;let t=JSON.stringify({c:K.colour,l:K.led,f:K.face,w:K.wear});if(Ol.some(s=>s.id===n.colour)&&(K.colour=n.colour),qr.some(s=>s.id===n.led)&&(K.led=n.led),yu.some(s=>s.id===n.face)&&(K.face=n.face),n.wear&&typeof n.wear=="object"){let s={...vu};for(let[r]of ql){let o=n.wear[r];o&&(_u[r]||[]).some(a=>a.id===o)&&(s[r]=o)}K.wear=s}let i=t!==JSON.stringify({c:K.colour,l:K.led,f:K.face,w:K.wear});if(Jr(),i&&!e.quiet){if(T.bounceV+=.8,An("star",6),Te.pick(),e.slot&&setTimeout(()=>jr(Qx[e.slot]||"all"),60),e.slot&&K.wear[e.slot]&&K.life==="ok"&&kn()!=="baby"){let s=e.slot==="hand"&&wi[K.wear.hand]?wi[K.wear.hand].kind:null,r={drink:"sip",coin:"flip",balloon:"tug",phone:"selfie",icecream:"lick",piggy:"shake",receipt:"read"}[s];setTimeout(()=>wn(r||(e.slot==="watch"?"wrist":"admire"),!0),700)}K.wear.back==="jetpack"&&e.slot==="back"&&Te.whoosh(),e.kind==="led"&&(T.flash=1),e.kind==="face"&&(T.squint=0,T.idleFaceT=0)}}var Rp={buy:()=>{Te.coin(),setTimeout(()=>Te.up(),120),An("star",18),T.bounceV+=1.4,T.spin=1,Bl(3)},earn:n=>{Te.coin(),Bl(Math.min(6,Math.max(1,Math.round((n&&n.points||10)/10)))),n&&n.points&&n0("+"+n.points),T.bounceV+=1,T.squint=.8},cheer:()=>{let n=K.mood;K.mood="cheer",Te.up(),An("star",12),setTimeout(()=>{K.mood==="cheer"&&(K.mood=n==="cheer"?"happy":n)},2600)},wave:()=>{T.wave=1.4,Te.giggle()},spin:()=>{T.spin=1,T.dizzy=1.4,Te.whoosh(),setTimeout(()=>Te.giggle(),500)},surprise:()=>{T.spin=1,An("star",14),Te.up(),T.bounceV+=1.3},dance:()=>wn("dance",!0),cross:()=>wn("stomp",!0),munch:()=>wn("munch",!0),buzz:()=>wn("buzz",!0),flex:()=>wn("flex",!0),gym:n=>wn(n&&n.workout&&$r[n.workout]?n.workout:"gym",!0),bags:()=>{T.bounceV+=.6,Te.thud()},act:n=>n&&wn(n.action,!0),shake:()=>{T.bounceV+=.5,Ke(300,.12,{type:"triangle",vol:.05,slide:.7})}};function gu(n){if(!(!n||typeof n!="object"))switch(n.type){case"init":Pn=null,n.body&&uu(n.body,!0),typeof n.sound=="boolean"&&(Nl=n.sound),n.status&&hu(n.status,!0),mu(n.look,{quiet:!0}),n.focus&&jr(n.focus);break;case"look":mu(n.look,n);break;case"status":hu(n.status||{},!!n.quiet);break;case"body":uu(n.body,!!n.quiet);break;case"sizeReveal":Sx(n);break;case"reducedMotion":ds=!!n.on;break;case"focus":jr(n.kind||"all");break;case"fx":!Pn&&Rp[n.name]&&Rp[n.name](n);break;case"sound":Nl=!!n.on,Nl&&Te.pick();break;case"pause":if(n.on)T.paused=!0,T.pausedAt=performance.now();else if(T.paused){T.paused=!1;let e=performance.now()-(T.pausedAt||0);Wl=performance.now(),Xl||(Xl=requestAnimationFrame(zu)),e>8e3&&K.life==="ok"&&kn()!=="baby"&&setTimeout(()=>wn("hello",!0),400)}break;case"touch":jp();break;case"faceThumbs":{let e=(qr.find(r=>r.id===n.led)||qr[0]).hex,t={},i=document.createElement("canvas");i.width=192,i.height=130;let s=i.getContext("2d");for(let r of yu)na(s,i.width,i.height,{expr:r.id,col:e,glow:.9,t:1.3}),t[r.id]=i.toDataURL("image/png");ms("faceThumbs",{led:n.led,thumbs:t});break}default:}}var f0=n=>{let e=n&&n.data;if(typeof e=="string")try{e=JSON.parse(e)}catch{return}gu(e)};window.addEventListener("message",f0);document.addEventListener("message",f0);window.StashScene={handle:gu,catalogue:{SHELLS:Ol,LEDS:qr,FACES:yu,SLOTS:ql,ITEMS:_u,BABY_OK:Pp,HIDES_ANTENNA:Ip},drawFace:na,ledHex:Yr,state:K,debug:{clipReport:tb,simulate:nb,anim:T,faceParams:t0,setStatus:hu,setLookFromHost:mu,focusOn:jr,built:Dt,act:U,startAction:n=>wn(n,!0),render:()=>Fl(),ACTIONS:ic,GRIPS:wi,NEEDS:pu,gymProps:ia,WORKOUT_KIT:$r,dumbbells:Kr,headShell:Ql,body:ci,shirt:dt,hemPlane:Zo,torso:_n,root:bt,legs:Xr,lowestY:Qo,footY:du,jackMotion:r0,setBody:uu,bodyNow:_t,armL:on,armR:zt,setGrip:hi,applyLook:Jr,poseTarget:e0,bloom:n=>(n||(Fn=null,On=null),!!Fn),pause:n=>gu({type:"pause",on:!!n}),cam:()=>({pos:jt.position.toArray().map(n=>+n.toFixed(2)),target:kt.target.toArray().map(n=>+n.toFixed(2)),baseDist:ea,min:kt.minDistance}),camAt:(n="all",e=1,t=.25,i=1.4)=>{let s={handL:on.hand,handR:zt.hand,head:ut,body:ci,all:bt}[n]||bt;Qr=0,Et.on=!1,kt.minDistance=.05,Mt.updateMatrixWorld(!0);let r=new x;s.getWorldPosition(r),n==="all"&&r.set(0,.9,0),kt.target.copy(r),jt.position.copy(r).add(new x().setFromSpherical(new ri(ea*e,i,t))),jt.lookAt(r),jt.updateMatrixWorld(),Fl()}}};var ib=()=>{Jr(),Ou(),Xl=requestAnimationFrame(n=>{Wl=n,zu(n)})};ib();ms("booted");})();
