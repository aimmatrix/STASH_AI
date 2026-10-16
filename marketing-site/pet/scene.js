/* GENERATED from stash-pet/scene.js (cb1c735622801897). Do not edit. */
"use strict";(()=>{var Oc="160",ls={LEFT:0,MIDDLE:1,RIGHT:2,ROTATE:0,DOLLY:1,PAN:2},cs={ROTATE:0,PAN:1,DOLLY_PAN:2,DOLLY_ROTATE:3},$f=0,Hh=1,Kf=2;var Md=1,Fc=2,oi=3,Zn=0,Nt=1,Ut=2;var qn=0,Ai=1,li=2,Vh=3,Gh=4,jf=5,Ji=100,Qf=101,ep=102,Wh=103,Xh=104,tp=200,np=201,ip=202,sp=203,ql=204,Yl=205,rp=206,op=207,ap=208,lp=209,cp=210,hp=211,up=212,dp=213,fp=214,pp=0,mp=1,gp=2,Wo=3,_p=4,yp=5,vp=6,xp=7,bd=0,Mp=1,bp=2,Ri=0,zc=1,Bc=2,kc=3,Wr=4,Ep=5,Hc=6;var Ed=300,ks=301,Hs=302,Zl=303,Jl=304,Ea=306,Cr=1e3,On=1001,$l=1002,rn=1003,qh=1004;var hl=1005;var wn=1006,Sp=1007;var Pr=1008;var Ci=1009,Tp=1010,wp=1011,Vc=1012,Sd=1013,Si=1014,Ti=1015,yn=1016,Td=1017,wd=1018,ji=1020,Ap=1021,Fn=1023,Rp=1024,Cp=1025,Qi=1026,Vs=1027,Pp=1028,Ad=1029,Ip=1030,Rd=1031,Cd=1033,ul=33776,dl=33777,fl=33778,pl=33779,Yh=35840,Zh=35841,Jh=35842,$h=35843,Pd=36196,Kh=37492,jh=37496,Qh=37808,eu=37809,tu=37810,nu=37811,iu=37812,su=37813,ru=37814,ou=37815,au=37816,lu=37817,cu=37818,hu=37819,uu=37820,du=37821,ml=36492,fu=36494,pu=36495,Lp=36283,mu=36284,gu=36285,_u=36286;var Xo=2300,qo=2301,gl=2302,yu=2400,vu=2401,xu=2402;var Id=3e3,es=3001,Dp=3200,Up=3201,Ld=0,Np=1,ln="",At="srgb",ci="srgb-linear",Gc="display-p3",Sa="display-p3-linear",Yo="linear",mt="srgb",Zo="rec709",Jo="p3";var ms=7680;var Mu=519,Op=512,Fp=513,zp=514,Dd=515,Bp=516,kp=517,Hp=518,Vp=519,Kl=35044;var bu="300 es",jl=1035,ai=2e3,$o=2001,Jn=class{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});let i=this._listeners;i[e]===void 0&&(i[e]=[]),i[e].indexOf(t)===-1&&i[e].push(t)}hasEventListener(e,t){if(this._listeners===void 0)return!1;let i=this._listeners;return i[e]!==void 0&&i[e].indexOf(t)!==-1}removeEventListener(e,t){if(this._listeners===void 0)return;let s=this._listeners[e];if(s!==void 0){let r=s.indexOf(t);r!==-1&&s.splice(r,1)}}dispatchEvent(e){if(this._listeners===void 0)return;let i=this._listeners[e.type];if(i!==void 0){e.target=this;let s=i.slice(0);for(let r=0,o=s.length;r<o;r++)s[r].call(this,e);e.target=null}}},Zt=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"],Eu=1234567,Er=Math.PI/180,Ir=180/Math.PI;function Yn(){let n=Math.random()*4294967295|0,e=Math.random()*4294967295|0,t=Math.random()*4294967295|0,i=Math.random()*4294967295|0;return(Zt[n&255]+Zt[n>>8&255]+Zt[n>>16&255]+Zt[n>>24&255]+"-"+Zt[e&255]+Zt[e>>8&255]+"-"+Zt[e>>16&15|64]+Zt[e>>24&255]+"-"+Zt[t&63|128]+Zt[t>>8&255]+"-"+Zt[t>>16&255]+Zt[t>>24&255]+Zt[i&255]+Zt[i>>8&255]+Zt[i>>16&255]+Zt[i>>24&255]).toLowerCase()}function Lt(n,e,t){return Math.max(e,Math.min(t,n))}function Wc(n,e){return(n%e+e)%e}function Gp(n,e,t,i,s){return i+(n-e)*(s-i)/(t-e)}function Wp(n,e,t){return n!==e?(t-n)/(e-n):0}function Sr(n,e,t){return(1-t)*n+t*e}function Xp(n,e,t,i){return Sr(n,e,1-Math.exp(-t*i))}function qp(n,e=1){return e-Math.abs(Wc(n,e*2)-e)}function Yp(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*(3-2*n))}function Zp(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*n*(n*(n*6-15)+10))}function Jp(n,e){return n+Math.floor(Math.random()*(e-n+1))}function $p(n,e){return n+Math.random()*(e-n)}function Kp(n){return n*(.5-Math.random())}function jp(n){n!==void 0&&(Eu=n);let e=Eu+=1831565813;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}function Qp(n){return n*Er}function e0(n){return n*Ir}function Ql(n){return(n&n-1)===0&&n!==0}function t0(n){return Math.pow(2,Math.ceil(Math.log(n)/Math.LN2))}function Ko(n){return Math.pow(2,Math.floor(Math.log(n)/Math.LN2))}function n0(n,e,t,i,s){let r=Math.cos,o=Math.sin,a=r(t/2),l=o(t/2),c=r((e+i)/2),h=o((e+i)/2),d=r((e-i)/2),u=o((e-i)/2),f=r((i-e)/2),g=o((i-e)/2);switch(s){case"XYX":n.set(a*h,l*d,l*u,a*c);break;case"YZY":n.set(l*u,a*h,l*d,a*c);break;case"ZXZ":n.set(l*d,l*u,a*h,a*c);break;case"XZX":n.set(a*h,l*g,l*f,a*c);break;case"YXY":n.set(l*f,a*h,l*g,a*c);break;case"ZYZ":n.set(l*g,l*f,a*h,a*c);break;default:console.warn("THREE.MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: "+s)}}function Xn(n,e){switch(e.constructor){case Float32Array:return n;case Uint32Array:return n/4294967295;case Uint16Array:return n/65535;case Uint8Array:return n/255;case Int32Array:return Math.max(n/2147483647,-1);case Int16Array:return Math.max(n/32767,-1);case Int8Array:return Math.max(n/127,-1);default:throw new Error("Invalid component type.")}}function dt(n,e){switch(e.constructor){case Float32Array:return n;case Uint32Array:return Math.round(n*4294967295);case Uint16Array:return Math.round(n*65535);case Uint8Array:return Math.round(n*255);case Int32Array:return Math.round(n*2147483647);case Int16Array:return Math.round(n*32767);case Int8Array:return Math.round(n*127);default:throw new Error("Invalid component type.")}}var Ta={DEG2RAD:Er,RAD2DEG:Ir,generateUUID:Yn,clamp:Lt,euclideanModulo:Wc,mapLinear:Gp,inverseLerp:Wp,lerp:Sr,damp:Xp,pingpong:qp,smoothstep:Yp,smootherstep:Zp,randInt:Jp,randFloat:$p,randFloatSpread:Kp,seededRandom:jp,degToRad:Qp,radToDeg:e0,isPowerOfTwo:Ql,ceilPowerOfTwo:t0,floorPowerOfTwo:Ko,setQuaternionFromProperEuler:n0,normalize:dt,denormalize:Xn},Y=class n{constructor(e=0,t=0){n.prototype.isVector2=!0,this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){let t=this.x,i=this.y,s=e.elements;return this.x=s[0]*t+s[3]*i+s[6],this.y=s[1]*t+s[4]*i+s[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(Lt(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y;return t*t+i*i}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){let i=Math.cos(t),s=Math.sin(t),r=this.x-e.x,o=this.y-e.y;return this.x=r*i-o*s+e.x,this.y=r*s+o*i+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}},it=class n{constructor(e,t,i,s,r,o,a,l,c){n.prototype.isMatrix3=!0,this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,a,l,c)}set(e,t,i,s,r,o,a,l,c){let h=this.elements;return h[0]=e,h[1]=s,h[2]=a,h[3]=t,h[4]=r,h[5]=l,h[6]=i,h[7]=o,h[8]=c,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],this}extractBasis(e,t,i){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),i.setFromMatrix3Column(this,2),this}setFromMatrix4(e){let t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],a=i[3],l=i[6],c=i[1],h=i[4],d=i[7],u=i[2],f=i[5],g=i[8],v=s[0],m=s[3],p=s[6],x=s[1],_=s[4],S=s[7],C=s[2],A=s[5],R=s[8];return r[0]=o*v+a*x+l*C,r[3]=o*m+a*_+l*A,r[6]=o*p+a*S+l*R,r[1]=c*v+h*x+d*C,r[4]=c*m+h*_+d*A,r[7]=c*p+h*S+d*R,r[2]=u*v+f*x+g*C,r[5]=u*m+f*_+g*A,r[8]=u*p+f*S+g*R,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8];return t*o*h-t*a*c-i*r*h+i*a*l+s*r*c-s*o*l}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8],d=h*o-a*c,u=a*l-h*r,f=c*r-o*l,g=t*d+i*u+s*f;if(g===0)return this.set(0,0,0,0,0,0,0,0,0);let v=1/g;return e[0]=d*v,e[1]=(s*c-h*i)*v,e[2]=(a*i-s*o)*v,e[3]=u*v,e[4]=(h*t-s*l)*v,e[5]=(s*r-a*t)*v,e[6]=f*v,e[7]=(i*l-c*t)*v,e[8]=(o*t-i*r)*v,this}transpose(){let e,t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){let t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,i,s,r,o,a){let l=Math.cos(r),c=Math.sin(r);return this.set(i*l,i*c,-i*(l*o+c*a)+o+e,-s*c,s*l,-s*(-c*o+l*a)+a+t,0,0,1),this}scale(e,t){return this.premultiply(_l.makeScale(e,t)),this}rotate(e){return this.premultiply(_l.makeRotation(-e)),this}translate(e,t){return this.premultiply(_l.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,i,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<9;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<9;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e}clone(){return new this.constructor().fromArray(this.elements)}},_l=new it;function Ud(n){for(let e=n.length-1;e>=0;--e)if(n[e]>=65535)return!0;return!1}function jo(n){return document.createElementNS("http://www.w3.org/1999/xhtml",n)}function i0(){let n=jo("canvas");return n.style.display="block",n}var Su={};function Tr(n){n in Su||(Su[n]=!0,console.warn(n))}var Tu=new it().set(.8224621,.177538,0,.0331941,.9668058,0,.0170827,.0723974,.9105199),wu=new it().set(1.2249401,-.2249404,0,-.0420569,1.0420571,0,-.0196376,-.0786361,1.0982735),po={[ci]:{transfer:Yo,primaries:Zo,toReference:n=>n,fromReference:n=>n},[At]:{transfer:mt,primaries:Zo,toReference:n=>n.convertSRGBToLinear(),fromReference:n=>n.convertLinearToSRGB()},[Sa]:{transfer:Yo,primaries:Jo,toReference:n=>n.applyMatrix3(wu),fromReference:n=>n.applyMatrix3(Tu)},[Gc]:{transfer:mt,primaries:Jo,toReference:n=>n.convertSRGBToLinear().applyMatrix3(wu),fromReference:n=>n.applyMatrix3(Tu).convertLinearToSRGB()}},s0=new Set([ci,Sa]),ht={enabled:!0,_workingColorSpace:ci,get workingColorSpace(){return this._workingColorSpace},set workingColorSpace(n){if(!s0.has(n))throw new Error(`Unsupported working color space, "${n}".`);this._workingColorSpace=n},convert:function(n,e,t){if(this.enabled===!1||e===t||!e||!t)return n;let i=po[e].toReference,s=po[t].fromReference;return s(i(n))},fromWorkingColorSpace:function(n,e){return this.convert(n,this._workingColorSpace,e)},toWorkingColorSpace:function(n,e){return this.convert(n,e,this._workingColorSpace)},getPrimaries:function(n){return po[n].primaries},getTransfer:function(n){return n===ln?Yo:po[n].transfer}};function zs(n){return n<.04045?n*.0773993808:Math.pow(n*.9478672986+.0521327014,2.4)}function yl(n){return n<.0031308?n*12.92:1.055*Math.pow(n,.41666)-.055}var gs,Qo=class{static getDataURL(e){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>"u")return e.src;let t;if(e instanceof HTMLCanvasElement)t=e;else{gs===void 0&&(gs=jo("canvas")),gs.width=e.width,gs.height=e.height;let i=gs.getContext("2d");e instanceof ImageData?i.putImageData(e,0,0):i.drawImage(e,0,0,e.width,e.height),t=gs}return t.width>2048||t.height>2048?(console.warn("THREE.ImageUtils.getDataURL: Image converted to jpg for performance reasons",e),t.toDataURL("image/jpeg",.6)):t.toDataURL("image/png")}static sRGBToLinear(e){if(typeof HTMLImageElement<"u"&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&e instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&e instanceof ImageBitmap){let t=jo("canvas");t.width=e.width,t.height=e.height;let i=t.getContext("2d");i.drawImage(e,0,0,e.width,e.height);let s=i.getImageData(0,0,e.width,e.height),r=s.data;for(let o=0;o<r.length;o++)r[o]=zs(r[o]/255)*255;return i.putImageData(s,0,0),t}else if(e.data){let t=e.data.slice(0);for(let i=0;i<t.length;i++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[i]=Math.floor(zs(t[i]/255)*255):t[i]=zs(t[i]);return{data:t,width:e.width,height:e.height}}else return console.warn("THREE.ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),e}},r0=0,ea=class{constructor(e=null){this.isSource=!0,Object.defineProperty(this,"id",{value:r0++}),this.uuid=Yn(),this.data=e,this.version=0}set needsUpdate(e){e===!0&&this.version++}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];let i={uuid:this.uuid,url:""},s=this.data;if(s!==null){let r;if(Array.isArray(s)){r=[];for(let o=0,a=s.length;o<a;o++)s[o].isDataTexture?r.push(vl(s[o].image)):r.push(vl(s[o]))}else r=vl(s);i.url=r}return t||(e.images[this.uuid]=i),i}};function vl(n){return typeof HTMLImageElement<"u"&&n instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&n instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&n instanceof ImageBitmap?Qo.getDataURL(n):n.data?{data:Array.from(n.data),width:n.width,height:n.height,type:n.data.constructor.name}:(console.warn("THREE.Texture: Unable to serialize Texture."),{})}var o0=0,An=class n extends Jn{constructor(e=n.DEFAULT_IMAGE,t=n.DEFAULT_MAPPING,i=On,s=On,r=wn,o=Pr,a=Fn,l=Ci,c=n.DEFAULT_ANISOTROPY,h=ln){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:o0++}),this.uuid=Yn(),this.name="",this.source=new ea(e),this.mipmaps=[],this.mapping=t,this.channel=0,this.wrapS=i,this.wrapT=s,this.magFilter=r,this.minFilter=o,this.anisotropy=c,this.format=a,this.internalFormat=null,this.type=l,this.offset=new Y(0,0),this.repeat=new Y(1,1),this.center=new Y(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new it,this.generateMipmaps=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,typeof h=="string"?this.colorSpace=h:(Tr("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace=h===es?At:ln),this.userData={},this.version=0,this.onUpdate=null,this.isRenderTargetTexture=!1,this.needsPMREMUpdate=!1}get image(){return this.source.data}set image(e=null){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];let i={metadata:{version:4.6,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(i.userData=this.userData),t||(e.textures[this.uuid]=i),i}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(e){if(this.mapping!==Ed)return e;if(e.applyMatrix3(this.matrix),e.x<0||e.x>1)switch(this.wrapS){case Cr:e.x=e.x-Math.floor(e.x);break;case On:e.x=e.x<0?0:1;break;case $l:Math.abs(Math.floor(e.x)%2)===1?e.x=Math.ceil(e.x)-e.x:e.x=e.x-Math.floor(e.x);break}if(e.y<0||e.y>1)switch(this.wrapT){case Cr:e.y=e.y-Math.floor(e.y);break;case On:e.y=e.y<0?0:1;break;case $l:Math.abs(Math.floor(e.y)%2)===1?e.y=Math.ceil(e.y)-e.y:e.y=e.y-Math.floor(e.y);break}return this.flipY&&(e.y=1-e.y),e}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}get encoding(){return Tr("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace===At?es:Id}set encoding(e){Tr("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace=e===es?At:ln}};An.DEFAULT_IMAGE=null;An.DEFAULT_MAPPING=Ed;An.DEFAULT_ANISOTROPY=1;var Mt=class n{constructor(e=0,t=0,i=0,s=1){n.prototype.isVector4=!0,this.x=e,this.y=t,this.z=i,this.w=s}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,i,s){return this.x=e,this.y=t,this.z=i,this.w=s,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w!==void 0?e.w:1,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=this.w,o=e.elements;return this.x=o[0]*t+o[4]*i+o[8]*s+o[12]*r,this.y=o[1]*t+o[5]*i+o[9]*s+o[13]*r,this.z=o[2]*t+o[6]*i+o[10]*s+o[14]*r,this.w=o[3]*t+o[7]*i+o[11]*s+o[15]*r,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){this.w=2*Math.acos(e.w);let t=Math.sqrt(1-e.w*e.w);return t<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/t,this.y=e.y/t,this.z=e.z/t),this}setAxisAngleFromRotationMatrix(e){let t,i,s,r,l=e.elements,c=l[0],h=l[4],d=l[8],u=l[1],f=l[5],g=l[9],v=l[2],m=l[6],p=l[10];if(Math.abs(h-u)<.01&&Math.abs(d-v)<.01&&Math.abs(g-m)<.01){if(Math.abs(h+u)<.1&&Math.abs(d+v)<.1&&Math.abs(g+m)<.1&&Math.abs(c+f+p-3)<.1)return this.set(1,0,0,0),this;t=Math.PI;let _=(c+1)/2,S=(f+1)/2,C=(p+1)/2,A=(h+u)/4,R=(d+v)/4,I=(g+m)/4;return _>S&&_>C?_<.01?(i=0,s=.707106781,r=.707106781):(i=Math.sqrt(_),s=A/i,r=R/i):S>C?S<.01?(i=.707106781,s=0,r=.707106781):(s=Math.sqrt(S),i=A/s,r=I/s):C<.01?(i=.707106781,s=.707106781,r=0):(r=Math.sqrt(C),i=R/r,s=I/r),this.set(i,s,r,t),this}let x=Math.sqrt((m-g)*(m-g)+(d-v)*(d-v)+(u-h)*(u-h));return Math.abs(x)<.001&&(x=1),this.x=(m-g)/x,this.y=(d-v)/x,this.z=(u-h)/x,this.w=Math.acos((c+f+p-1)/2),this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this.z=Math.max(e.z,Math.min(t.z,this.z)),this.w=Math.max(e.w,Math.min(t.w,this.w)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this.z=Math.max(e,Math.min(t,this.z)),this.w=Math.max(e,Math.min(t,this.w)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this.w=e.w+(t.w-e.w)*i,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}},ec=class extends Jn{constructor(e=1,t=1,i={}){super(),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=1,this.scissor=new Mt(0,0,e,t),this.scissorTest=!1,this.viewport=new Mt(0,0,e,t);let s={width:e,height:t,depth:1};i.encoding!==void 0&&(Tr("THREE.WebGLRenderTarget: option.encoding has been replaced by option.colorSpace."),i.colorSpace=i.encoding===es?At:ln),i=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:wn,depthBuffer:!0,stencilBuffer:!1,depthTexture:null,samples:0},i),this.texture=new An(s,i.mapping,i.wrapS,i.wrapT,i.magFilter,i.minFilter,i.format,i.type,i.anisotropy,i.colorSpace),this.texture.isRenderTargetTexture=!0,this.texture.flipY=!1,this.texture.generateMipmaps=i.generateMipmaps,this.texture.internalFormat=i.internalFormat,this.depthBuffer=i.depthBuffer,this.stencilBuffer=i.stencilBuffer,this.depthTexture=i.depthTexture,this.samples=i.samples}setSize(e,t,i=1){(this.width!==e||this.height!==t||this.depth!==i)&&(this.width=e,this.height=t,this.depth=i,this.texture.image.width=e,this.texture.image.height=t,this.texture.image.depth=i,this.dispose()),this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.texture=e.texture.clone(),this.texture.isRenderTargetTexture=!0;let t=Object.assign({},e.texture.image);return this.texture.source=new ea(t),this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,e.depthTexture!==null&&(this.depthTexture=e.depthTexture.clone()),this.samples=e.samples,this}dispose(){this.dispatchEvent({type:"dispose"})}},Xt=class extends ec{constructor(e=1,t=1,i={}){super(e,t,i),this.isWebGLRenderTarget=!0}},ta=class extends An{constructor(e=null,t=1,i=1,s=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=rn,this.minFilter=rn,this.wrapR=On,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var tc=class extends An{constructor(e=null,t=1,i=1,s=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=rn,this.minFilter=rn,this.wrapR=On,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var cn=class{constructor(e=0,t=0,i=0,s=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=i,this._w=s}static slerpFlat(e,t,i,s,r,o,a){let l=i[s+0],c=i[s+1],h=i[s+2],d=i[s+3],u=r[o+0],f=r[o+1],g=r[o+2],v=r[o+3];if(a===0){e[t+0]=l,e[t+1]=c,e[t+2]=h,e[t+3]=d;return}if(a===1){e[t+0]=u,e[t+1]=f,e[t+2]=g,e[t+3]=v;return}if(d!==v||l!==u||c!==f||h!==g){let m=1-a,p=l*u+c*f+h*g+d*v,x=p>=0?1:-1,_=1-p*p;if(_>Number.EPSILON){let C=Math.sqrt(_),A=Math.atan2(C,p*x);m=Math.sin(m*A)/C,a=Math.sin(a*A)/C}let S=a*x;if(l=l*m+u*S,c=c*m+f*S,h=h*m+g*S,d=d*m+v*S,m===1-a){let C=1/Math.sqrt(l*l+c*c+h*h+d*d);l*=C,c*=C,h*=C,d*=C}}e[t]=l,e[t+1]=c,e[t+2]=h,e[t+3]=d}static multiplyQuaternionsFlat(e,t,i,s,r,o){let a=i[s],l=i[s+1],c=i[s+2],h=i[s+3],d=r[o],u=r[o+1],f=r[o+2],g=r[o+3];return e[t]=a*g+h*d+l*f-c*u,e[t+1]=l*g+h*u+c*d-a*f,e[t+2]=c*g+h*f+a*u-l*d,e[t+3]=h*g-a*d-l*u-c*f,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,i,s){return this._x=e,this._y=t,this._z=i,this._w=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){let i=e._x,s=e._y,r=e._z,o=e._order,a=Math.cos,l=Math.sin,c=a(i/2),h=a(s/2),d=a(r/2),u=l(i/2),f=l(s/2),g=l(r/2);switch(o){case"XYZ":this._x=u*h*d+c*f*g,this._y=c*f*d-u*h*g,this._z=c*h*g+u*f*d,this._w=c*h*d-u*f*g;break;case"YXZ":this._x=u*h*d+c*f*g,this._y=c*f*d-u*h*g,this._z=c*h*g-u*f*d,this._w=c*h*d+u*f*g;break;case"ZXY":this._x=u*h*d-c*f*g,this._y=c*f*d+u*h*g,this._z=c*h*g+u*f*d,this._w=c*h*d-u*f*g;break;case"ZYX":this._x=u*h*d-c*f*g,this._y=c*f*d+u*h*g,this._z=c*h*g-u*f*d,this._w=c*h*d+u*f*g;break;case"YZX":this._x=u*h*d+c*f*g,this._y=c*f*d+u*h*g,this._z=c*h*g-u*f*d,this._w=c*h*d-u*f*g;break;case"XZY":this._x=u*h*d-c*f*g,this._y=c*f*d-u*h*g,this._z=c*h*g+u*f*d,this._w=c*h*d+u*f*g;break;default:console.warn("THREE.Quaternion: .setFromEuler() encountered an unknown order: "+o)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){let i=t/2,s=Math.sin(i);return this._x=e.x*s,this._y=e.y*s,this._z=e.z*s,this._w=Math.cos(i),this._onChangeCallback(),this}setFromRotationMatrix(e){let t=e.elements,i=t[0],s=t[4],r=t[8],o=t[1],a=t[5],l=t[9],c=t[2],h=t[6],d=t[10],u=i+a+d;if(u>0){let f=.5/Math.sqrt(u+1);this._w=.25/f,this._x=(h-l)*f,this._y=(r-c)*f,this._z=(o-s)*f}else if(i>a&&i>d){let f=2*Math.sqrt(1+i-a-d);this._w=(h-l)/f,this._x=.25*f,this._y=(s+o)/f,this._z=(r+c)/f}else if(a>d){let f=2*Math.sqrt(1+a-i-d);this._w=(r-c)/f,this._x=(s+o)/f,this._y=.25*f,this._z=(l+h)/f}else{let f=2*Math.sqrt(1+d-i-a);this._w=(o-s)/f,this._x=(r+c)/f,this._y=(l+h)/f,this._z=.25*f}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let i=e.dot(t)+1;return i<Number.EPSILON?(i=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=i):(this._x=0,this._y=-e.z,this._z=e.y,this._w=i)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=i),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs(Lt(this.dot(e),-1,1)))}rotateTowards(e,t){let i=this.angleTo(e);if(i===0)return this;let s=Math.min(1,t/i);return this.slerp(e,s),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x=this._x*e,this._y=this._y*e,this._z=this._z*e,this._w=this._w*e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){let i=e._x,s=e._y,r=e._z,o=e._w,a=t._x,l=t._y,c=t._z,h=t._w;return this._x=i*h+o*a+s*c-r*l,this._y=s*h+o*l+r*a-i*c,this._z=r*h+o*c+i*l-s*a,this._w=o*h-i*a-s*l-r*c,this._onChangeCallback(),this}slerp(e,t){if(t===0)return this;if(t===1)return this.copy(e);let i=this._x,s=this._y,r=this._z,o=this._w,a=o*e._w+i*e._x+s*e._y+r*e._z;if(a<0?(this._w=-e._w,this._x=-e._x,this._y=-e._y,this._z=-e._z,a=-a):this.copy(e),a>=1)return this._w=o,this._x=i,this._y=s,this._z=r,this;let l=1-a*a;if(l<=Number.EPSILON){let f=1-t;return this._w=f*o+t*this._w,this._x=f*i+t*this._x,this._y=f*s+t*this._y,this._z=f*r+t*this._z,this.normalize(),this}let c=Math.sqrt(l),h=Math.atan2(c,a),d=Math.sin((1-t)*h)/c,u=Math.sin(t*h)/c;return this._w=o*d+this._w*u,this._x=i*d+this._x*u,this._y=s*d+this._y*u,this._z=r*d+this._z*u,this._onChangeCallback(),this}slerpQuaternions(e,t,i){return this.copy(e).slerp(t,i)}random(){let e=Math.random(),t=Math.sqrt(1-e),i=Math.sqrt(e),s=2*Math.PI*Math.random(),r=2*Math.PI*Math.random();return this.set(t*Math.cos(s),i*Math.sin(r),i*Math.cos(r),t*Math.sin(s))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},b=class n{constructor(e=0,t=0,i=0){n.prototype.isVector3=!0,this.x=e,this.y=t,this.z=i}set(e,t,i){return i===void 0&&(i=this.z),this.x=e,this.y=t,this.z=i,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(Au.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(Au.setFromAxisAngle(e,t))}applyMatrix3(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[3]*i+r[6]*s,this.y=r[1]*t+r[4]*i+r[7]*s,this.z=r[2]*t+r[5]*i+r[8]*s,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=e.elements,o=1/(r[3]*t+r[7]*i+r[11]*s+r[15]);return this.x=(r[0]*t+r[4]*i+r[8]*s+r[12])*o,this.y=(r[1]*t+r[5]*i+r[9]*s+r[13])*o,this.z=(r[2]*t+r[6]*i+r[10]*s+r[14])*o,this}applyQuaternion(e){let t=this.x,i=this.y,s=this.z,r=e.x,o=e.y,a=e.z,l=e.w,c=2*(o*s-a*i),h=2*(a*t-r*s),d=2*(r*i-o*t);return this.x=t+l*c+o*d-a*h,this.y=i+l*h+a*c-r*d,this.z=s+l*d+r*h-o*c,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[4]*i+r[8]*s,this.y=r[1]*t+r[5]*i+r[9]*s,this.z=r[2]*t+r[6]*i+r[10]*s,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this.z=Math.max(e.z,Math.min(t.z,this.z)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this.z=Math.max(e,Math.min(t,this.z)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){let i=e.x,s=e.y,r=e.z,o=t.x,a=t.y,l=t.z;return this.x=s*l-r*a,this.y=r*o-i*l,this.z=i*a-s*o,this}projectOnVector(e){let t=e.lengthSq();if(t===0)return this.set(0,0,0);let i=e.dot(this)/t;return this.copy(e).multiplyScalar(i)}projectOnPlane(e){return xl.copy(this).projectOnVector(e),this.sub(xl)}reflect(e){return this.sub(xl.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(Lt(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y,s=this.z-e.z;return t*t+i*i+s*s}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,i){let s=Math.sin(t)*e;return this.x=s*Math.sin(i),this.y=Math.cos(t)*e,this.z=s*Math.cos(i),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,i){return this.x=e*Math.sin(t),this.y=i,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){let t=this.setFromMatrixColumn(e,0).length(),i=this.setFromMatrixColumn(e,1).length(),s=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=i,this.z=s,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let e=(Math.random()-.5)*2,t=Math.random()*Math.PI*2,i=Math.sqrt(1-e**2);return this.x=i*Math.cos(t),this.y=i*Math.sin(t),this.z=e,this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}},xl=new b,Au=new cn,hi=class{constructor(e=new b(1/0,1/0,1/0),t=new b(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t+=3)this.expandByPoint(Dn.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,i=e.count;t<i;t++)this.expandByPoint(Dn.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){let i=Dn.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(i),this.max.copy(e).add(i),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);let i=e.geometry;if(i!==void 0){let r=i.getAttribute("position");if(t===!0&&r!==void 0&&e.isInstancedMesh!==!0)for(let o=0,a=r.count;o<a;o++)e.isMesh===!0?e.getVertexPosition(o,Dn):Dn.fromBufferAttribute(r,o),Dn.applyMatrix4(e.matrixWorld),this.expandByPoint(Dn);else e.boundingBox!==void 0?(e.boundingBox===null&&e.computeBoundingBox(),mo.copy(e.boundingBox)):(i.boundingBox===null&&i.computeBoundingBox(),mo.copy(i.boundingBox)),mo.applyMatrix4(e.matrixWorld),this.union(mo)}let s=e.children;for(let r=0,o=s.length;r<o;r++)this.expandByObject(s[r],t);return this}containsPoint(e){return!(e.x<this.min.x||e.x>this.max.x||e.y<this.min.y||e.y>this.max.y||e.z<this.min.z||e.z>this.max.z)}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return!(e.max.x<this.min.x||e.min.x>this.max.x||e.max.y<this.min.y||e.min.y>this.max.y||e.max.z<this.min.z||e.min.z>this.max.z)}intersectsSphere(e){return this.clampPoint(e.center,Dn),Dn.distanceToSquared(e.center)<=e.radius*e.radius}intersectsPlane(e){let t,i;return e.normal.x>0?(t=e.normal.x*this.min.x,i=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,i=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,i+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,i+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,i+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,i+=e.normal.z*this.min.z),t<=-e.constant&&i>=-e.constant}intersectsTriangle(e){if(this.isEmpty())return!1;this.getCenter(mr),go.subVectors(this.max,mr),_s.subVectors(e.a,mr),ys.subVectors(e.b,mr),vs.subVectors(e.c,mr),vi.subVectors(ys,_s),xi.subVectors(vs,ys),Wi.subVectors(_s,vs);let t=[0,-vi.z,vi.y,0,-xi.z,xi.y,0,-Wi.z,Wi.y,vi.z,0,-vi.x,xi.z,0,-xi.x,Wi.z,0,-Wi.x,-vi.y,vi.x,0,-xi.y,xi.x,0,-Wi.y,Wi.x,0];return!Ml(t,_s,ys,vs,go)||(t=[1,0,0,0,1,0,0,0,1],!Ml(t,_s,ys,vs,go))?!1:(_o.crossVectors(vi,xi),t=[_o.x,_o.y,_o.z],Ml(t,_s,ys,vs,go))}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,Dn).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize(Dn).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()?this:(ti[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),ti[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),ti[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),ti[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),ti[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),ti[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),ti[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),ti[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(ti),this)}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}},ti=[new b,new b,new b,new b,new b,new b,new b,new b],Dn=new b,mo=new hi,_s=new b,ys=new b,vs=new b,vi=new b,xi=new b,Wi=new b,mr=new b,go=new b,_o=new b,Xi=new b;function Ml(n,e,t,i,s){for(let r=0,o=n.length-3;r<=o;r+=3){Xi.fromArray(n,r);let a=s.x*Math.abs(Xi.x)+s.y*Math.abs(Xi.y)+s.z*Math.abs(Xi.z),l=e.dot(Xi),c=t.dot(Xi),h=i.dot(Xi);if(Math.max(-Math.max(l,c,h),Math.min(l,c,h))>a)return!1}return!0}var a0=new hi,gr=new b,bl=new b,Gs=class{constructor(e=new b,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){let i=this.center;t!==void 0?i.copy(t):a0.setFromPoints(e).getCenter(i);let s=0;for(let r=0,o=e.length;r<o;r++)s=Math.max(s,i.distanceToSquared(e[r]));return this.radius=Math.sqrt(s),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){let t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){let i=this.center.distanceToSquared(e);return t.copy(e),i>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius=this.radius*e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;gr.subVectors(e,this.center);let t=gr.lengthSq();if(t>this.radius*this.radius){let i=Math.sqrt(t),s=(i-this.radius)*.5;this.center.addScaledVector(gr,s/i),this.radius+=s}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(bl.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint(gr.copy(e.center).add(bl)),this.expandByPoint(gr.copy(e.center).sub(bl))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}},ni=new b,El=new b,yo=new b,Mi=new b,Sl=new b,vo=new b,Tl=new b,ts=class{constructor(e=new b,t=new b(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,ni)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);let i=t.dot(this.direction);return i<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,i)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){let t=ni.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):(ni.copy(this.origin).addScaledVector(this.direction,t),ni.distanceToSquared(e))}distanceSqToSegment(e,t,i,s){El.copy(e).add(t).multiplyScalar(.5),yo.copy(t).sub(e).normalize(),Mi.copy(this.origin).sub(El);let r=e.distanceTo(t)*.5,o=-this.direction.dot(yo),a=Mi.dot(this.direction),l=-Mi.dot(yo),c=Mi.lengthSq(),h=Math.abs(1-o*o),d,u,f,g;if(h>0)if(d=o*l-a,u=o*a-l,g=r*h,d>=0)if(u>=-g)if(u<=g){let v=1/h;d*=v,u*=v,f=d*(d+o*u+2*a)+u*(o*d+u+2*l)+c}else u=r,d=Math.max(0,-(o*u+a)),f=-d*d+u*(u+2*l)+c;else u=-r,d=Math.max(0,-(o*u+a)),f=-d*d+u*(u+2*l)+c;else u<=-g?(d=Math.max(0,-(-o*r+a)),u=d>0?-r:Math.min(Math.max(-r,-l),r),f=-d*d+u*(u+2*l)+c):u<=g?(d=0,u=Math.min(Math.max(-r,-l),r),f=u*(u+2*l)+c):(d=Math.max(0,-(o*r+a)),u=d>0?r:Math.min(Math.max(-r,-l),r),f=-d*d+u*(u+2*l)+c);else u=o>0?-r:r,d=Math.max(0,-(o*u+a)),f=-d*d+u*(u+2*l)+c;return i&&i.copy(this.origin).addScaledVector(this.direction,d),s&&s.copy(El).addScaledVector(yo,u),f}intersectSphere(e,t){ni.subVectors(e.center,this.origin);let i=ni.dot(this.direction),s=ni.dot(ni)-i*i,r=e.radius*e.radius;if(s>r)return null;let o=Math.sqrt(r-s),a=i-o,l=i+o;return l<0?null:a<0?this.at(l,t):this.at(a,t)}intersectsSphere(e){return this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){let t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;let i=-(this.origin.dot(e.normal)+e.constant)/t;return i>=0?i:null}intersectPlane(e,t){let i=this.distanceToPlane(e);return i===null?null:this.at(i,t)}intersectsPlane(e){let t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let i,s,r,o,a,l,c=1/this.direction.x,h=1/this.direction.y,d=1/this.direction.z,u=this.origin;return c>=0?(i=(e.min.x-u.x)*c,s=(e.max.x-u.x)*c):(i=(e.max.x-u.x)*c,s=(e.min.x-u.x)*c),h>=0?(r=(e.min.y-u.y)*h,o=(e.max.y-u.y)*h):(r=(e.max.y-u.y)*h,o=(e.min.y-u.y)*h),i>o||r>s||((r>i||isNaN(i))&&(i=r),(o<s||isNaN(s))&&(s=o),d>=0?(a=(e.min.z-u.z)*d,l=(e.max.z-u.z)*d):(a=(e.max.z-u.z)*d,l=(e.min.z-u.z)*d),i>l||a>s)||((a>i||i!==i)&&(i=a),(l<s||s!==s)&&(s=l),s<0)?null:this.at(i>=0?i:s,t)}intersectsBox(e){return this.intersectBox(e,ni)!==null}intersectTriangle(e,t,i,s,r){Sl.subVectors(t,e),vo.subVectors(i,e),Tl.crossVectors(Sl,vo);let o=this.direction.dot(Tl),a;if(o>0){if(s)return null;a=1}else if(o<0)a=-1,o=-o;else return null;Mi.subVectors(this.origin,e);let l=a*this.direction.dot(vo.crossVectors(Mi,vo));if(l<0)return null;let c=a*this.direction.dot(Sl.cross(Mi));if(c<0||l+c>o)return null;let h=-a*Mi.dot(Tl);return h<0?null:this.at(h/o,r)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},vt=class n{constructor(e,t,i,s,r,o,a,l,c,h,d,u,f,g,v,m){n.prototype.isMatrix4=!0,this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,a,l,c,h,d,u,f,g,v,m)}set(e,t,i,s,r,o,a,l,c,h,d,u,f,g,v,m){let p=this.elements;return p[0]=e,p[4]=t,p[8]=i,p[12]=s,p[1]=r,p[5]=o,p[9]=a,p[13]=l,p[2]=c,p[6]=h,p[10]=d,p[14]=u,p[3]=f,p[7]=g,p[11]=v,p[15]=m,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new n().fromArray(this.elements)}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],t[9]=i[9],t[10]=i[10],t[11]=i[11],t[12]=i[12],t[13]=i[13],t[14]=i[14],t[15]=i[15],this}copyPosition(e){let t=this.elements,i=e.elements;return t[12]=i[12],t[13]=i[13],t[14]=i[14],this}setFromMatrix3(e){let t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,i){return e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),i.setFromMatrixColumn(this,2),this}makeBasis(e,t,i){return this.set(e.x,t.x,i.x,0,e.y,t.y,i.y,0,e.z,t.z,i.z,0,0,0,0,1),this}extractRotation(e){let t=this.elements,i=e.elements,s=1/xs.setFromMatrixColumn(e,0).length(),r=1/xs.setFromMatrixColumn(e,1).length(),o=1/xs.setFromMatrixColumn(e,2).length();return t[0]=i[0]*s,t[1]=i[1]*s,t[2]=i[2]*s,t[3]=0,t[4]=i[4]*r,t[5]=i[5]*r,t[6]=i[6]*r,t[7]=0,t[8]=i[8]*o,t[9]=i[9]*o,t[10]=i[10]*o,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){let t=this.elements,i=e.x,s=e.y,r=e.z,o=Math.cos(i),a=Math.sin(i),l=Math.cos(s),c=Math.sin(s),h=Math.cos(r),d=Math.sin(r);if(e.order==="XYZ"){let u=o*h,f=o*d,g=a*h,v=a*d;t[0]=l*h,t[4]=-l*d,t[8]=c,t[1]=f+g*c,t[5]=u-v*c,t[9]=-a*l,t[2]=v-u*c,t[6]=g+f*c,t[10]=o*l}else if(e.order==="YXZ"){let u=l*h,f=l*d,g=c*h,v=c*d;t[0]=u+v*a,t[4]=g*a-f,t[8]=o*c,t[1]=o*d,t[5]=o*h,t[9]=-a,t[2]=f*a-g,t[6]=v+u*a,t[10]=o*l}else if(e.order==="ZXY"){let u=l*h,f=l*d,g=c*h,v=c*d;t[0]=u-v*a,t[4]=-o*d,t[8]=g+f*a,t[1]=f+g*a,t[5]=o*h,t[9]=v-u*a,t[2]=-o*c,t[6]=a,t[10]=o*l}else if(e.order==="ZYX"){let u=o*h,f=o*d,g=a*h,v=a*d;t[0]=l*h,t[4]=g*c-f,t[8]=u*c+v,t[1]=l*d,t[5]=v*c+u,t[9]=f*c-g,t[2]=-c,t[6]=a*l,t[10]=o*l}else if(e.order==="YZX"){let u=o*l,f=o*c,g=a*l,v=a*c;t[0]=l*h,t[4]=v-u*d,t[8]=g*d+f,t[1]=d,t[5]=o*h,t[9]=-a*h,t[2]=-c*h,t[6]=f*d+g,t[10]=u-v*d}else if(e.order==="XZY"){let u=o*l,f=o*c,g=a*l,v=a*c;t[0]=l*h,t[4]=-d,t[8]=c*h,t[1]=u*d+v,t[5]=o*h,t[9]=f*d-g,t[2]=g*d-f,t[6]=a*h,t[10]=v*d+u}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(l0,e,c0)}lookAt(e,t,i){let s=this.elements;return pn.subVectors(e,t),pn.lengthSq()===0&&(pn.z=1),pn.normalize(),bi.crossVectors(i,pn),bi.lengthSq()===0&&(Math.abs(i.z)===1?pn.x+=1e-4:pn.z+=1e-4,pn.normalize(),bi.crossVectors(i,pn)),bi.normalize(),xo.crossVectors(pn,bi),s[0]=bi.x,s[4]=xo.x,s[8]=pn.x,s[1]=bi.y,s[5]=xo.y,s[9]=pn.y,s[2]=bi.z,s[6]=xo.z,s[10]=pn.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],a=i[4],l=i[8],c=i[12],h=i[1],d=i[5],u=i[9],f=i[13],g=i[2],v=i[6],m=i[10],p=i[14],x=i[3],_=i[7],S=i[11],C=i[15],A=s[0],R=s[4],I=s[8],y=s[12],M=s[1],D=s[5],F=s[9],Z=s[13],N=s[2],B=s[6],W=s[10],Q=s[14],j=s[3],J=s[7],re=s[11],ae=s[15];return r[0]=o*A+a*M+l*N+c*j,r[4]=o*R+a*D+l*B+c*J,r[8]=o*I+a*F+l*W+c*re,r[12]=o*y+a*Z+l*Q+c*ae,r[1]=h*A+d*M+u*N+f*j,r[5]=h*R+d*D+u*B+f*J,r[9]=h*I+d*F+u*W+f*re,r[13]=h*y+d*Z+u*Q+f*ae,r[2]=g*A+v*M+m*N+p*j,r[6]=g*R+v*D+m*B+p*J,r[10]=g*I+v*F+m*W+p*re,r[14]=g*y+v*Z+m*Q+p*ae,r[3]=x*A+_*M+S*N+C*j,r[7]=x*R+_*D+S*B+C*J,r[11]=x*I+_*F+S*W+C*re,r[15]=x*y+_*Z+S*Q+C*ae,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[4],s=e[8],r=e[12],o=e[1],a=e[5],l=e[9],c=e[13],h=e[2],d=e[6],u=e[10],f=e[14],g=e[3],v=e[7],m=e[11],p=e[15];return g*(+r*l*d-s*c*d-r*a*u+i*c*u+s*a*f-i*l*f)+v*(+t*l*f-t*c*u+r*o*u-s*o*f+s*c*h-r*l*h)+m*(+t*c*d-t*a*f-r*o*d+i*o*f+r*a*h-i*c*h)+p*(-s*a*h-t*l*d+t*a*u+s*o*d-i*o*u+i*l*h)}transpose(){let e=this.elements,t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,i){let s=this.elements;return e.isVector3?(s[12]=e.x,s[13]=e.y,s[14]=e.z):(s[12]=e,s[13]=t,s[14]=i),this}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8],d=e[9],u=e[10],f=e[11],g=e[12],v=e[13],m=e[14],p=e[15],x=d*m*c-v*u*c+v*l*f-a*m*f-d*l*p+a*u*p,_=g*u*c-h*m*c-g*l*f+o*m*f+h*l*p-o*u*p,S=h*v*c-g*d*c+g*a*f-o*v*f-h*a*p+o*d*p,C=g*d*l-h*v*l-g*a*u+o*v*u+h*a*m-o*d*m,A=t*x+i*_+s*S+r*C;if(A===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let R=1/A;return e[0]=x*R,e[1]=(v*u*r-d*m*r-v*s*f+i*m*f+d*s*p-i*u*p)*R,e[2]=(a*m*r-v*l*r+v*s*c-i*m*c-a*s*p+i*l*p)*R,e[3]=(d*l*r-a*u*r-d*s*c+i*u*c+a*s*f-i*l*f)*R,e[4]=_*R,e[5]=(h*m*r-g*u*r+g*s*f-t*m*f-h*s*p+t*u*p)*R,e[6]=(g*l*r-o*m*r-g*s*c+t*m*c+o*s*p-t*l*p)*R,e[7]=(o*u*r-h*l*r+h*s*c-t*u*c-o*s*f+t*l*f)*R,e[8]=S*R,e[9]=(g*d*r-h*v*r-g*i*f+t*v*f+h*i*p-t*d*p)*R,e[10]=(o*v*r-g*a*r+g*i*c-t*v*c-o*i*p+t*a*p)*R,e[11]=(h*a*r-o*d*r-h*i*c+t*d*c+o*i*f-t*a*f)*R,e[12]=C*R,e[13]=(h*v*s-g*d*s+g*i*u-t*v*u-h*i*m+t*d*m)*R,e[14]=(g*a*s-o*v*s-g*i*l+t*v*l+o*i*m-t*a*m)*R,e[15]=(o*d*s-h*a*s+h*i*l-t*d*l-o*i*u+t*a*u)*R,this}scale(e){let t=this.elements,i=e.x,s=e.y,r=e.z;return t[0]*=i,t[4]*=s,t[8]*=r,t[1]*=i,t[5]*=s,t[9]*=r,t[2]*=i,t[6]*=s,t[10]*=r,t[3]*=i,t[7]*=s,t[11]*=r,this}getMaxScaleOnAxis(){let e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],i=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],s=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,i,s))}makeTranslation(e,t,i){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,i,0,0,0,1),this}makeRotationX(e){let t=Math.cos(e),i=Math.sin(e);return this.set(1,0,0,0,0,t,-i,0,0,i,t,0,0,0,0,1),this}makeRotationY(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,0,i,0,0,1,0,0,-i,0,t,0,0,0,0,1),this}makeRotationZ(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,0,i,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){let i=Math.cos(t),s=Math.sin(t),r=1-i,o=e.x,a=e.y,l=e.z,c=r*o,h=r*a;return this.set(c*o+i,c*a-s*l,c*l+s*a,0,c*a+s*l,h*a+i,h*l-s*o,0,c*l-s*a,h*l+s*o,r*l*l+i,0,0,0,0,1),this}makeScale(e,t,i){return this.set(e,0,0,0,0,t,0,0,0,0,i,0,0,0,0,1),this}makeShear(e,t,i,s,r,o){return this.set(1,i,r,0,e,1,o,0,t,s,1,0,0,0,0,1),this}compose(e,t,i){let s=this.elements,r=t._x,o=t._y,a=t._z,l=t._w,c=r+r,h=o+o,d=a+a,u=r*c,f=r*h,g=r*d,v=o*h,m=o*d,p=a*d,x=l*c,_=l*h,S=l*d,C=i.x,A=i.y,R=i.z;return s[0]=(1-(v+p))*C,s[1]=(f+S)*C,s[2]=(g-_)*C,s[3]=0,s[4]=(f-S)*A,s[5]=(1-(u+p))*A,s[6]=(m+x)*A,s[7]=0,s[8]=(g+_)*R,s[9]=(m-x)*R,s[10]=(1-(u+v))*R,s[11]=0,s[12]=e.x,s[13]=e.y,s[14]=e.z,s[15]=1,this}decompose(e,t,i){let s=this.elements,r=xs.set(s[0],s[1],s[2]).length(),o=xs.set(s[4],s[5],s[6]).length(),a=xs.set(s[8],s[9],s[10]).length();this.determinant()<0&&(r=-r),e.x=s[12],e.y=s[13],e.z=s[14],Un.copy(this);let c=1/r,h=1/o,d=1/a;return Un.elements[0]*=c,Un.elements[1]*=c,Un.elements[2]*=c,Un.elements[4]*=h,Un.elements[5]*=h,Un.elements[6]*=h,Un.elements[8]*=d,Un.elements[9]*=d,Un.elements[10]*=d,t.setFromRotationMatrix(Un),i.x=r,i.y=o,i.z=a,this}makePerspective(e,t,i,s,r,o,a=ai){let l=this.elements,c=2*r/(t-e),h=2*r/(i-s),d=(t+e)/(t-e),u=(i+s)/(i-s),f,g;if(a===ai)f=-(o+r)/(o-r),g=-2*o*r/(o-r);else if(a===$o)f=-o/(o-r),g=-o*r/(o-r);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+a);return l[0]=c,l[4]=0,l[8]=d,l[12]=0,l[1]=0,l[5]=h,l[9]=u,l[13]=0,l[2]=0,l[6]=0,l[10]=f,l[14]=g,l[3]=0,l[7]=0,l[11]=-1,l[15]=0,this}makeOrthographic(e,t,i,s,r,o,a=ai){let l=this.elements,c=1/(t-e),h=1/(i-s),d=1/(o-r),u=(t+e)*c,f=(i+s)*h,g,v;if(a===ai)g=(o+r)*d,v=-2*d;else if(a===$o)g=r*d,v=-1*d;else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+a);return l[0]=2*c,l[4]=0,l[8]=0,l[12]=-u,l[1]=0,l[5]=2*h,l[9]=0,l[13]=-f,l[2]=0,l[6]=0,l[10]=v,l[14]=-g,l[3]=0,l[7]=0,l[11]=0,l[15]=1,this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<16;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<16;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e[t+9]=i[9],e[t+10]=i[10],e[t+11]=i[11],e[t+12]=i[12],e[t+13]=i[13],e[t+14]=i[14],e[t+15]=i[15],e}},xs=new b,Un=new vt,l0=new b(0,0,0),c0=new b(1,1,1),bi=new b,xo=new b,pn=new b,Ru=new vt,Cu=new cn,na=class n{constructor(e=0,t=0,i=0,s=n.DEFAULT_ORDER){this.isEuler=!0,this._x=e,this._y=t,this._z=i,this._order=s}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,i,s=this._order){return this._x=e,this._y=t,this._z=i,this._order=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,i=!0){let s=e.elements,r=s[0],o=s[4],a=s[8],l=s[1],c=s[5],h=s[9],d=s[2],u=s[6],f=s[10];switch(t){case"XYZ":this._y=Math.asin(Lt(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(-h,f),this._z=Math.atan2(-o,r)):(this._x=Math.atan2(u,c),this._z=0);break;case"YXZ":this._x=Math.asin(-Lt(h,-1,1)),Math.abs(h)<.9999999?(this._y=Math.atan2(a,f),this._z=Math.atan2(l,c)):(this._y=Math.atan2(-d,r),this._z=0);break;case"ZXY":this._x=Math.asin(Lt(u,-1,1)),Math.abs(u)<.9999999?(this._y=Math.atan2(-d,f),this._z=Math.atan2(-o,c)):(this._y=0,this._z=Math.atan2(l,r));break;case"ZYX":this._y=Math.asin(-Lt(d,-1,1)),Math.abs(d)<.9999999?(this._x=Math.atan2(u,f),this._z=Math.atan2(l,r)):(this._x=0,this._z=Math.atan2(-o,c));break;case"YZX":this._z=Math.asin(Lt(l,-1,1)),Math.abs(l)<.9999999?(this._x=Math.atan2(-h,c),this._y=Math.atan2(-d,r)):(this._x=0,this._y=Math.atan2(a,f));break;case"XZY":this._z=Math.asin(-Lt(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(u,c),this._y=Math.atan2(a,r)):(this._x=Math.atan2(-h,f),this._y=0);break;default:console.warn("THREE.Euler: .setFromRotationMatrix() encountered an unknown order: "+t)}return this._order=t,i===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,i){return Ru.makeRotationFromQuaternion(e),this.setFromRotationMatrix(Ru,t,i)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return Cu.setFromEuler(this),this.setFromQuaternion(Cu,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};na.DEFAULT_ORDER="XYZ";var Lr=class{constructor(){this.mask=1}set(e){this.mask=(1<<e|0)>>>0}enable(e){this.mask|=1<<e|0}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e|0}disable(e){this.mask&=~(1<<e|0)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return(this.mask&(1<<e|0))!==0}},h0=0,Pu=new b,Ms=new cn,ii=new vt,Mo=new b,_r=new b,u0=new b,d0=new cn,Iu=new b(1,0,0),Lu=new b(0,1,0),Du=new b(0,0,1),f0={type:"added"},p0={type:"removed"},qt=class n extends Jn{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:h0++}),this.uuid=Yn(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=n.DEFAULT_UP.clone();let e=new b,t=new na,i=new cn,s=new b(1,1,1);function r(){i.setFromEuler(t,!1)}function o(){t.setFromQuaternion(i,void 0,!1)}t._onChange(r),i._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:e},rotation:{configurable:!0,enumerable:!0,value:t},quaternion:{configurable:!0,enumerable:!0,value:i},scale:{configurable:!0,enumerable:!0,value:s},modelViewMatrix:{value:new vt},normalMatrix:{value:new it}}),this.matrix=new vt,this.matrixWorld=new vt,this.matrixAutoUpdate=n.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=n.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new Lr,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.userData={}}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return Ms.setFromAxisAngle(e,t),this.quaternion.multiply(Ms),this}rotateOnWorldAxis(e,t){return Ms.setFromAxisAngle(e,t),this.quaternion.premultiply(Ms),this}rotateX(e){return this.rotateOnAxis(Iu,e)}rotateY(e){return this.rotateOnAxis(Lu,e)}rotateZ(e){return this.rotateOnAxis(Du,e)}translateOnAxis(e,t){return Pu.copy(e).applyQuaternion(this.quaternion),this.position.add(Pu.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis(Iu,e)}translateY(e){return this.translateOnAxis(Lu,e)}translateZ(e){return this.translateOnAxis(Du,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(ii.copy(this.matrixWorld).invert())}lookAt(e,t,i){e.isVector3?Mo.copy(e):Mo.set(e,t,i);let s=this.parent;this.updateWorldMatrix(!0,!1),_r.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?ii.lookAt(_r,Mo,this.up):ii.lookAt(Mo,_r,this.up),this.quaternion.setFromRotationMatrix(ii),s&&(ii.extractRotation(s.matrixWorld),Ms.setFromRotationMatrix(ii),this.quaternion.premultiply(Ms.invert()))}add(e){if(arguments.length>1){for(let t=0;t<arguments.length;t++)this.add(arguments[t]);return this}return e===this?(console.error("THREE.Object3D.add: object can't be added as a child of itself.",e),this):(e&&e.isObject3D?(e.parent!==null&&e.parent.remove(e),e.parent=this,this.children.push(e),e.dispatchEvent(f0)):console.error("THREE.Object3D.add: object not an instance of THREE.Object3D.",e),this)}remove(e){if(arguments.length>1){for(let i=0;i<arguments.length;i++)this.remove(arguments[i]);return this}let t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(p0)),this}removeFromParent(){let e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),ii.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),ii.multiply(e.parent.matrixWorld)),e.applyMatrix4(ii),this.add(e),e.updateWorldMatrix(!1,!0),this}getObjectById(e){return this.getObjectByProperty("id",e)}getObjectByName(e){return this.getObjectByProperty("name",e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let i=0,s=this.children.length;i<s;i++){let o=this.children[i].getObjectByProperty(e,t);if(o!==void 0)return o}}getObjectsByProperty(e,t,i=[]){this[e]===t&&i.push(this);let s=this.children;for(let r=0,o=s.length;r<o;r++)s[r].getObjectsByProperty(e,t,i);return i}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(_r,e,u0),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(_r,d0,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);let t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}traverse(e){e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverseVisible(e)}traverseAncestors(e){let t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale),this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix),this.matrixWorldNeedsUpdate=!1,e=!0);let t=this.children;for(let i=0,s=t.length;i<s;i++){let r=t[i];(r.matrixWorldAutoUpdate===!0||e===!0)&&r.updateMatrixWorld(e)}}updateWorldMatrix(e,t){let i=this.parent;if(e===!0&&i!==null&&i.matrixWorldAutoUpdate===!0&&i.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix),t===!0){let s=this.children;for(let r=0,o=s.length;r<o;r++){let a=s[r];a.matrixWorldAutoUpdate===!0&&a.updateWorldMatrix(!1,!0)}}}toJSON(e){let t=e===void 0||typeof e=="string",i={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},i.metadata={version:4.6,type:"Object",generator:"Object3D.toJSON"});let s={};s.uuid=this.uuid,s.type=this.type,this.name!==""&&(s.name=this.name),this.castShadow===!0&&(s.castShadow=!0),this.receiveShadow===!0&&(s.receiveShadow=!0),this.visible===!1&&(s.visible=!1),this.frustumCulled===!1&&(s.frustumCulled=!1),this.renderOrder!==0&&(s.renderOrder=this.renderOrder),Object.keys(this.userData).length>0&&(s.userData=this.userData),s.layers=this.layers.mask,s.matrix=this.matrix.toArray(),s.up=this.up.toArray(),this.matrixAutoUpdate===!1&&(s.matrixAutoUpdate=!1),this.isInstancedMesh&&(s.type="InstancedMesh",s.count=this.count,s.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(s.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(s.type="BatchedMesh",s.perObjectFrustumCulled=this.perObjectFrustumCulled,s.sortObjects=this.sortObjects,s.drawRanges=this._drawRanges,s.reservedRanges=this._reservedRanges,s.visibility=this._visibility,s.active=this._active,s.bounds=this._bounds.map(a=>({boxInitialized:a.boxInitialized,boxMin:a.box.min.toArray(),boxMax:a.box.max.toArray(),sphereInitialized:a.sphereInitialized,sphereRadius:a.sphere.radius,sphereCenter:a.sphere.center.toArray()})),s.maxGeometryCount=this._maxGeometryCount,s.maxVertexCount=this._maxVertexCount,s.maxIndexCount=this._maxIndexCount,s.geometryInitialized=this._geometryInitialized,s.geometryCount=this._geometryCount,s.matricesTexture=this._matricesTexture.toJSON(e),this.boundingSphere!==null&&(s.boundingSphere={center:s.boundingSphere.center.toArray(),radius:s.boundingSphere.radius}),this.boundingBox!==null&&(s.boundingBox={min:s.boundingBox.min.toArray(),max:s.boundingBox.max.toArray()}));function r(a,l){return a[l.uuid]===void 0&&(a[l.uuid]=l.toJSON(e)),l.uuid}if(this.isScene)this.background&&(this.background.isColor?s.background=this.background.toJSON():this.background.isTexture&&(s.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(s.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){s.geometry=r(e.geometries,this.geometry);let a=this.geometry.parameters;if(a!==void 0&&a.shapes!==void 0){let l=a.shapes;if(Array.isArray(l))for(let c=0,h=l.length;c<h;c++){let d=l[c];r(e.shapes,d)}else r(e.shapes,l)}}if(this.isSkinnedMesh&&(s.bindMode=this.bindMode,s.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(r(e.skeletons,this.skeleton),s.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){let a=[];for(let l=0,c=this.material.length;l<c;l++)a.push(r(e.materials,this.material[l]));s.material=a}else s.material=r(e.materials,this.material);if(this.children.length>0){s.children=[];for(let a=0;a<this.children.length;a++)s.children.push(this.children[a].toJSON(e).object)}if(this.animations.length>0){s.animations=[];for(let a=0;a<this.animations.length;a++){let l=this.animations[a];s.animations.push(r(e.animations,l))}}if(t){let a=o(e.geometries),l=o(e.materials),c=o(e.textures),h=o(e.images),d=o(e.shapes),u=o(e.skeletons),f=o(e.animations),g=o(e.nodes);a.length>0&&(i.geometries=a),l.length>0&&(i.materials=l),c.length>0&&(i.textures=c),h.length>0&&(i.images=h),d.length>0&&(i.shapes=d),u.length>0&&(i.skeletons=u),f.length>0&&(i.animations=f),g.length>0&&(i.nodes=g)}return i.object=s,i;function o(a){let l=[];for(let c in a){let h=a[c];delete h.metadata,l.push(h)}return l}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let i=0;i<e.children.length;i++){let s=e.children[i];this.add(s.clone())}return this}};qt.DEFAULT_UP=new b(0,1,0);qt.DEFAULT_MATRIX_AUTO_UPDATE=!0;qt.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;var Nn=new b,si=new b,wl=new b,ri=new b,bs=new b,Es=new b,Uu=new b,Al=new b,Rl=new b,Cl=new b,bo=!1,Ki=class n{constructor(e=new b,t=new b,i=new b){this.a=e,this.b=t,this.c=i}static getNormal(e,t,i,s){s.subVectors(i,t),Nn.subVectors(e,t),s.cross(Nn);let r=s.lengthSq();return r>0?s.multiplyScalar(1/Math.sqrt(r)):s.set(0,0,0)}static getBarycoord(e,t,i,s,r){Nn.subVectors(s,t),si.subVectors(i,t),wl.subVectors(e,t);let o=Nn.dot(Nn),a=Nn.dot(si),l=Nn.dot(wl),c=si.dot(si),h=si.dot(wl),d=o*c-a*a;if(d===0)return r.set(0,0,0),null;let u=1/d,f=(c*l-a*h)*u,g=(o*h-a*l)*u;return r.set(1-f-g,g,f)}static containsPoint(e,t,i,s){return this.getBarycoord(e,t,i,s,ri)===null?!1:ri.x>=0&&ri.y>=0&&ri.x+ri.y<=1}static getUV(e,t,i,s,r,o,a,l){return bo===!1&&(console.warn("THREE.Triangle.getUV() has been renamed to THREE.Triangle.getInterpolation()."),bo=!0),this.getInterpolation(e,t,i,s,r,o,a,l)}static getInterpolation(e,t,i,s,r,o,a,l){return this.getBarycoord(e,t,i,s,ri)===null?(l.x=0,l.y=0,"z"in l&&(l.z=0),"w"in l&&(l.w=0),null):(l.setScalar(0),l.addScaledVector(r,ri.x),l.addScaledVector(o,ri.y),l.addScaledVector(a,ri.z),l)}static isFrontFacing(e,t,i,s){return Nn.subVectors(i,t),si.subVectors(e,t),Nn.cross(si).dot(s)<0}set(e,t,i){return this.a.copy(e),this.b.copy(t),this.c.copy(i),this}setFromPointsAndIndices(e,t,i,s){return this.a.copy(e[t]),this.b.copy(e[i]),this.c.copy(e[s]),this}setFromAttributeAndIndices(e,t,i,s){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,i),this.c.fromBufferAttribute(e,s),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return Nn.subVectors(this.c,this.b),si.subVectors(this.a,this.b),Nn.cross(si).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(e){return n.getNormal(this.a,this.b,this.c,e)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(e,t){return n.getBarycoord(e,this.a,this.b,this.c,t)}getUV(e,t,i,s,r){return bo===!1&&(console.warn("THREE.Triangle.getUV() has been renamed to THREE.Triangle.getInterpolation()."),bo=!0),n.getInterpolation(e,this.a,this.b,this.c,t,i,s,r)}getInterpolation(e,t,i,s,r){return n.getInterpolation(e,this.a,this.b,this.c,t,i,s,r)}containsPoint(e){return n.containsPoint(e,this.a,this.b,this.c)}isFrontFacing(e){return n.isFrontFacing(this.a,this.b,this.c,e)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){let i=this.a,s=this.b,r=this.c,o,a;bs.subVectors(s,i),Es.subVectors(r,i),Al.subVectors(e,i);let l=bs.dot(Al),c=Es.dot(Al);if(l<=0&&c<=0)return t.copy(i);Rl.subVectors(e,s);let h=bs.dot(Rl),d=Es.dot(Rl);if(h>=0&&d<=h)return t.copy(s);let u=l*d-h*c;if(u<=0&&l>=0&&h<=0)return o=l/(l-h),t.copy(i).addScaledVector(bs,o);Cl.subVectors(e,r);let f=bs.dot(Cl),g=Es.dot(Cl);if(g>=0&&f<=g)return t.copy(r);let v=f*c-l*g;if(v<=0&&c>=0&&g<=0)return a=c/(c-g),t.copy(i).addScaledVector(Es,a);let m=h*g-f*d;if(m<=0&&d-h>=0&&f-g>=0)return Uu.subVectors(r,s),a=(d-h)/(d-h+(f-g)),t.copy(s).addScaledVector(Uu,a);let p=1/(m+v+u);return o=v*p,a=u*p,t.copy(i).addScaledVector(bs,o).addScaledVector(Es,a)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}},Nd={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},Ei={h:0,s:0,l:0},Eo={h:0,s:0,l:0};function Pl(n,e,t){return t<0&&(t+=1),t>1&&(t-=1),t<1/6?n+(e-n)*6*t:t<1/2?e:t<2/3?n+(e-n)*6*(2/3-t):n}var xe=class{constructor(e,t,i){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,i)}set(e,t,i){if(t===void 0&&i===void 0){let s=e;s&&s.isColor?this.copy(s):typeof s=="number"?this.setHex(s):typeof s=="string"&&this.setStyle(s)}else this.setRGB(e,t,i);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=At){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,ht.toWorkingColorSpace(this,t),this}setRGB(e,t,i,s=ht.workingColorSpace){return this.r=e,this.g=t,this.b=i,ht.toWorkingColorSpace(this,s),this}setHSL(e,t,i,s=ht.workingColorSpace){if(e=Wc(e,1),t=Lt(t,0,1),i=Lt(i,0,1),t===0)this.r=this.g=this.b=i;else{let r=i<=.5?i*(1+t):i+t-i*t,o=2*i-r;this.r=Pl(o,r,e+1/3),this.g=Pl(o,r,e),this.b=Pl(o,r,e-1/3)}return ht.toWorkingColorSpace(this,s),this}setStyle(e,t=At){function i(r){r!==void 0&&parseFloat(r)<1&&console.warn("THREE.Color: Alpha component of "+e+" will be ignored.")}let s;if(s=/^(\w+)\(([^\)]*)\)/.exec(e)){let r,o=s[1],a=s[2];switch(o){case"rgb":case"rgba":if(r=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setRGB(Math.min(255,parseInt(r[1],10))/255,Math.min(255,parseInt(r[2],10))/255,Math.min(255,parseInt(r[3],10))/255,t);if(r=/^\s*(\d+)\%\s*,\s*(\d+)\%\s*,\s*(\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setRGB(Math.min(100,parseInt(r[1],10))/100,Math.min(100,parseInt(r[2],10))/100,Math.min(100,parseInt(r[3],10))/100,t);break;case"hsl":case"hsla":if(r=/^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\%\s*,\s*(\d*\.?\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setHSL(parseFloat(r[1])/360,parseFloat(r[2])/100,parseFloat(r[3])/100,t);break;default:console.warn("THREE.Color: Unknown color model "+e)}}else if(s=/^\#([A-Fa-f\d]+)$/.exec(e)){let r=s[1],o=r.length;if(o===3)return this.setRGB(parseInt(r.charAt(0),16)/15,parseInt(r.charAt(1),16)/15,parseInt(r.charAt(2),16)/15,t);if(o===6)return this.setHex(parseInt(r,16),t);console.warn("THREE.Color: Invalid hex color "+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=At){let i=Nd[e.toLowerCase()];return i!==void 0?this.setHex(i,t):console.warn("THREE.Color: Unknown color "+e),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=zs(e.r),this.g=zs(e.g),this.b=zs(e.b),this}copyLinearToSRGB(e){return this.r=yl(e.r),this.g=yl(e.g),this.b=yl(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=At){return ht.fromWorkingColorSpace(Jt.copy(this),e),Math.round(Lt(Jt.r*255,0,255))*65536+Math.round(Lt(Jt.g*255,0,255))*256+Math.round(Lt(Jt.b*255,0,255))}getHexString(e=At){return("000000"+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=ht.workingColorSpace){ht.fromWorkingColorSpace(Jt.copy(this),t);let i=Jt.r,s=Jt.g,r=Jt.b,o=Math.max(i,s,r),a=Math.min(i,s,r),l,c,h=(a+o)/2;if(a===o)l=0,c=0;else{let d=o-a;switch(c=h<=.5?d/(o+a):d/(2-o-a),o){case i:l=(s-r)/d+(s<r?6:0);break;case s:l=(r-i)/d+2;break;case r:l=(i-s)/d+4;break}l/=6}return e.h=l,e.s=c,e.l=h,e}getRGB(e,t=ht.workingColorSpace){return ht.fromWorkingColorSpace(Jt.copy(this),t),e.r=Jt.r,e.g=Jt.g,e.b=Jt.b,e}getStyle(e=At){ht.fromWorkingColorSpace(Jt.copy(this),e);let t=Jt.r,i=Jt.g,s=Jt.b;return e!==At?`color(${e} ${t.toFixed(3)} ${i.toFixed(3)} ${s.toFixed(3)})`:`rgb(${Math.round(t*255)},${Math.round(i*255)},${Math.round(s*255)})`}offsetHSL(e,t,i){return this.getHSL(Ei),this.setHSL(Ei.h+e,Ei.s+t,Ei.l+i)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,i){return this.r=e.r+(t.r-e.r)*i,this.g=e.g+(t.g-e.g)*i,this.b=e.b+(t.b-e.b)*i,this}lerpHSL(e,t){this.getHSL(Ei),e.getHSL(Eo);let i=Sr(Ei.h,Eo.h,t),s=Sr(Ei.s,Eo.s,t),r=Sr(Ei.l,Eo.l,t);return this.setHSL(i,s,r),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){let t=this.r,i=this.g,s=this.b,r=e.elements;return this.r=r[0]*t+r[3]*i+r[6]*s,this.g=r[1]*t+r[4]*i+r[7]*s,this.b=r[2]*t+r[5]*i+r[8]*s,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},Jt=new xe;xe.NAMES=Nd;var m0=0,$n=class extends Jn{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:m0++}),this.uuid=Yn(),this.name="",this.type="Material",this.blending=Ai,this.side=Zn,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=ql,this.blendDst=Yl,this.blendEquation=Ji,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new xe(0,0,0),this.blendAlpha=0,this.depthFunc=Wo,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=Mu,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=ms,this.stencilZFail=ms,this.stencilZPass=ms,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBuild(){}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(let t in e){let i=e[t];if(i===void 0){console.warn(`THREE.Material: parameter '${t}' has value of undefined.`);continue}let s=this[t];if(s===void 0){console.warn(`THREE.Material: '${t}' is not a property of THREE.${this.type}.`);continue}s&&s.isColor?s.set(i):s&&s.isVector3&&i&&i.isVector3?s.copy(i):this[t]=i}}toJSON(e){let t=e===void 0||typeof e=="string";t&&(e={textures:{},images:{}});let i={metadata:{version:4.6,type:"Material",generator:"Material.toJSON"}};i.uuid=this.uuid,i.type=this.type,this.name!==""&&(i.name=this.name),this.color&&this.color.isColor&&(i.color=this.color.getHex()),this.roughness!==void 0&&(i.roughness=this.roughness),this.metalness!==void 0&&(i.metalness=this.metalness),this.sheen!==void 0&&(i.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(i.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(i.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(i.emissive=this.emissive.getHex()),this.emissiveIntensity&&this.emissiveIntensity!==1&&(i.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(i.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(i.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(i.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(i.shininess=this.shininess),this.clearcoat!==void 0&&(i.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(i.clearcoatRoughness=this.clearcoatRoughness),this.clearcoatMap&&this.clearcoatMap.isTexture&&(i.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(i.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(i.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,i.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.iridescence!==void 0&&(i.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(i.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessRange!==void 0&&(i.iridescenceThicknessRange=this.iridescenceThicknessRange),this.iridescenceMap&&this.iridescenceMap.isTexture&&(i.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(i.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(i.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(i.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(i.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(i.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(i.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(i.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(i.lightMap=this.lightMap.toJSON(e).uuid,i.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(i.aoMap=this.aoMap.toJSON(e).uuid,i.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(i.bumpMap=this.bumpMap.toJSON(e).uuid,i.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(i.normalMap=this.normalMap.toJSON(e).uuid,i.normalMapType=this.normalMapType,i.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(i.displacementMap=this.displacementMap.toJSON(e).uuid,i.displacementScale=this.displacementScale,i.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(i.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(i.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(i.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(i.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(i.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(i.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(i.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(i.combine=this.combine)),this.envMapIntensity!==void 0&&(i.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(i.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(i.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(i.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(i.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(i.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(i.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(i.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&this.attenuationDistance!==1/0&&(i.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(i.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(i.size=this.size),this.shadowSide!==null&&(i.shadowSide=this.shadowSide),this.sizeAttenuation!==void 0&&(i.sizeAttenuation=this.sizeAttenuation),this.blending!==Ai&&(i.blending=this.blending),this.side!==Zn&&(i.side=this.side),this.vertexColors===!0&&(i.vertexColors=!0),this.opacity<1&&(i.opacity=this.opacity),this.transparent===!0&&(i.transparent=!0),this.blendSrc!==ql&&(i.blendSrc=this.blendSrc),this.blendDst!==Yl&&(i.blendDst=this.blendDst),this.blendEquation!==Ji&&(i.blendEquation=this.blendEquation),this.blendSrcAlpha!==null&&(i.blendSrcAlpha=this.blendSrcAlpha),this.blendDstAlpha!==null&&(i.blendDstAlpha=this.blendDstAlpha),this.blendEquationAlpha!==null&&(i.blendEquationAlpha=this.blendEquationAlpha),this.blendColor&&this.blendColor.isColor&&(i.blendColor=this.blendColor.getHex()),this.blendAlpha!==0&&(i.blendAlpha=this.blendAlpha),this.depthFunc!==Wo&&(i.depthFunc=this.depthFunc),this.depthTest===!1&&(i.depthTest=this.depthTest),this.depthWrite===!1&&(i.depthWrite=this.depthWrite),this.colorWrite===!1&&(i.colorWrite=this.colorWrite),this.stencilWriteMask!==255&&(i.stencilWriteMask=this.stencilWriteMask),this.stencilFunc!==Mu&&(i.stencilFunc=this.stencilFunc),this.stencilRef!==0&&(i.stencilRef=this.stencilRef),this.stencilFuncMask!==255&&(i.stencilFuncMask=this.stencilFuncMask),this.stencilFail!==ms&&(i.stencilFail=this.stencilFail),this.stencilZFail!==ms&&(i.stencilZFail=this.stencilZFail),this.stencilZPass!==ms&&(i.stencilZPass=this.stencilZPass),this.stencilWrite===!0&&(i.stencilWrite=this.stencilWrite),this.rotation!==void 0&&this.rotation!==0&&(i.rotation=this.rotation),this.polygonOffset===!0&&(i.polygonOffset=!0),this.polygonOffsetFactor!==0&&(i.polygonOffsetFactor=this.polygonOffsetFactor),this.polygonOffsetUnits!==0&&(i.polygonOffsetUnits=this.polygonOffsetUnits),this.linewidth!==void 0&&this.linewidth!==1&&(i.linewidth=this.linewidth),this.dashSize!==void 0&&(i.dashSize=this.dashSize),this.gapSize!==void 0&&(i.gapSize=this.gapSize),this.scale!==void 0&&(i.scale=this.scale),this.dithering===!0&&(i.dithering=!0),this.alphaTest>0&&(i.alphaTest=this.alphaTest),this.alphaHash===!0&&(i.alphaHash=!0),this.alphaToCoverage===!0&&(i.alphaToCoverage=!0),this.premultipliedAlpha===!0&&(i.premultipliedAlpha=!0),this.forceSinglePass===!0&&(i.forceSinglePass=!0),this.wireframe===!0&&(i.wireframe=!0),this.wireframeLinewidth>1&&(i.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!=="round"&&(i.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!=="round"&&(i.wireframeLinejoin=this.wireframeLinejoin),this.flatShading===!0&&(i.flatShading=!0),this.visible===!1&&(i.visible=!1),this.toneMapped===!1&&(i.toneMapped=!1),this.fog===!1&&(i.fog=!1),Object.keys(this.userData).length>0&&(i.userData=this.userData);function s(r){let o=[];for(let a in r){let l=r[a];delete l.metadata,o.push(l)}return o}if(t){let r=s(e.textures),o=s(e.images);r.length>0&&(i.textures=r),o.length>0&&(i.images=o)}return i}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;let t=e.clippingPlanes,i=null;if(t!==null){let s=t.length;i=new Array(s);for(let r=0;r!==s;++r)i[r]=t[r].clone()}return this.clippingPlanes=i,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(e){e===!0&&this.version++}},Vt=class extends $n{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new xe(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.combine=bd,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}};var It=new b,So=new Y,_n=class{constructor(e,t,i=!1){if(Array.isArray(e))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,this.name="",this.array=e,this.itemSize=t,this.count=e!==void 0?e.length/t:0,this.normalized=i,this.usage=Kl,this._updateRange={offset:0,count:-1},this.updateRanges=[],this.gpuType=Ti,this.version=0}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}get updateRange(){return console.warn("THREE.BufferAttribute: updateRange() is deprecated and will be removed in r169. Use addUpdateRange() instead."),this._updateRange}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this}copyAt(e,t,i){e*=this.itemSize,i*=t.itemSize;for(let s=0,r=this.itemSize;s<r;s++)this.array[e+s]=t.array[i+s];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,i=this.count;t<i;t++)So.fromBufferAttribute(this,t),So.applyMatrix3(e),this.setXY(t,So.x,So.y);else if(this.itemSize===3)for(let t=0,i=this.count;t<i;t++)It.fromBufferAttribute(this,t),It.applyMatrix3(e),this.setXYZ(t,It.x,It.y,It.z);return this}applyMatrix4(e){for(let t=0,i=this.count;t<i;t++)It.fromBufferAttribute(this,t),It.applyMatrix4(e),this.setXYZ(t,It.x,It.y,It.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)It.fromBufferAttribute(this,t),It.applyNormalMatrix(e),this.setXYZ(t,It.x,It.y,It.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)It.fromBufferAttribute(this,t),It.transformDirection(e),this.setXYZ(t,It.x,It.y,It.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let i=this.array[e*this.itemSize+t];return this.normalized&&(i=Xn(i,this.array)),i}setComponent(e,t,i){return this.normalized&&(i=dt(i,this.array)),this.array[e*this.itemSize+t]=i,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=Xn(t,this.array)),t}setX(e,t){return this.normalized&&(t=dt(t,this.array)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=Xn(t,this.array)),t}setY(e,t){return this.normalized&&(t=dt(t,this.array)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=Xn(t,this.array)),t}setZ(e,t){return this.normalized&&(t=dt(t,this.array)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=Xn(t,this.array)),t}setW(e,t){return this.normalized&&(t=dt(t,this.array)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,i){return e*=this.itemSize,this.normalized&&(t=dt(t,this.array),i=dt(i,this.array)),this.array[e+0]=t,this.array[e+1]=i,this}setXYZ(e,t,i,s){return e*=this.itemSize,this.normalized&&(t=dt(t,this.array),i=dt(i,this.array),s=dt(s,this.array)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this}setXYZW(e,t,i,s,r){return e*=this.itemSize,this.normalized&&(t=dt(t,this.array),i=dt(i,this.array),s=dt(s,this.array),r=dt(r,this.array)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this.array[e+3]=r,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return this.name!==""&&(e.name=this.name),this.usage!==Kl&&(e.usage=this.usage),e}};var ia=class extends _n{constructor(e,t,i){super(new Uint16Array(e),t,i)}};var sa=class extends _n{constructor(e,t,i){super(new Uint32Array(e),t,i)}};var Ze=class extends _n{constructor(e,t,i){super(new Float32Array(e),t,i)}};var g0=0,Tn=new vt,Il=new qt,Ss=new b,mn=new hi,yr=new hi,Ht=new b,bt=class n extends Jn{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:g0++}),this.uuid=Yn(),this.name="",this.type="BufferGeometry",this.index=null,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={}}getIndex(){return this.index}setIndex(e){return Array.isArray(e)?this.index=new(Ud(e)?sa:ia)(e,1):this.index=e,this}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,i=0){this.groups.push({start:e,count:t,materialIndex:i})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){let t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);let i=this.attributes.normal;if(i!==void 0){let r=new it().getNormalMatrix(e);i.applyNormalMatrix(r),i.needsUpdate=!0}let s=this.attributes.tangent;return s!==void 0&&(s.transformDirection(e),s.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}applyQuaternion(e){return Tn.makeRotationFromQuaternion(e),this.applyMatrix4(Tn),this}rotateX(e){return Tn.makeRotationX(e),this.applyMatrix4(Tn),this}rotateY(e){return Tn.makeRotationY(e),this.applyMatrix4(Tn),this}rotateZ(e){return Tn.makeRotationZ(e),this.applyMatrix4(Tn),this}translate(e,t,i){return Tn.makeTranslation(e,t,i),this.applyMatrix4(Tn),this}scale(e,t,i){return Tn.makeScale(e,t,i),this.applyMatrix4(Tn),this}lookAt(e){return Il.lookAt(e),Il.updateMatrix(),this.applyMatrix4(Il.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(Ss).negate(),this.translate(Ss.x,Ss.y,Ss.z),this}setFromPoints(e){let t=[];for(let i=0,s=e.length;i<s;i++){let r=e[i];t.push(r.x,r.y,r.z||0)}return this.setAttribute("position",new Ze(t,3)),this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new hi);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error('THREE.BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box. Alternatively set "mesh.frustumCulled" to "false".',this),this.boundingBox.set(new b(-1/0,-1/0,-1/0),new b(1/0,1/0,1/0));return}if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let i=0,s=t.length;i<s;i++){let r=t[i];mn.setFromBufferAttribute(r),this.morphTargetsRelative?(Ht.addVectors(this.boundingBox.min,mn.min),this.boundingBox.expandByPoint(Ht),Ht.addVectors(this.boundingBox.max,mn.max),this.boundingBox.expandByPoint(Ht)):(this.boundingBox.expandByPoint(mn.min),this.boundingBox.expandByPoint(mn.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&console.error('THREE.BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new Gs);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error('THREE.BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere. Alternatively set "mesh.frustumCulled" to "false".',this),this.boundingSphere.set(new b,1/0);return}if(e){let i=this.boundingSphere.center;if(mn.setFromBufferAttribute(e),t)for(let r=0,o=t.length;r<o;r++){let a=t[r];yr.setFromBufferAttribute(a),this.morphTargetsRelative?(Ht.addVectors(mn.min,yr.min),mn.expandByPoint(Ht),Ht.addVectors(mn.max,yr.max),mn.expandByPoint(Ht)):(mn.expandByPoint(yr.min),mn.expandByPoint(yr.max))}mn.getCenter(i);let s=0;for(let r=0,o=e.count;r<o;r++)Ht.fromBufferAttribute(e,r),s=Math.max(s,i.distanceToSquared(Ht));if(t)for(let r=0,o=t.length;r<o;r++){let a=t[r],l=this.morphTargetsRelative;for(let c=0,h=a.count;c<h;c++)Ht.fromBufferAttribute(a,c),l&&(Ss.fromBufferAttribute(e,c),Ht.add(Ss)),s=Math.max(s,i.distanceToSquared(Ht))}this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius)&&console.error('THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){let e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){console.error("THREE.BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}let i=e.array,s=t.position.array,r=t.normal.array,o=t.uv.array,a=s.length/3;this.hasAttribute("tangent")===!1&&this.setAttribute("tangent",new _n(new Float32Array(4*a),4));let l=this.getAttribute("tangent").array,c=[],h=[];for(let M=0;M<a;M++)c[M]=new b,h[M]=new b;let d=new b,u=new b,f=new b,g=new Y,v=new Y,m=new Y,p=new b,x=new b;function _(M,D,F){d.fromArray(s,M*3),u.fromArray(s,D*3),f.fromArray(s,F*3),g.fromArray(o,M*2),v.fromArray(o,D*2),m.fromArray(o,F*2),u.sub(d),f.sub(d),v.sub(g),m.sub(g);let Z=1/(v.x*m.y-m.x*v.y);isFinite(Z)&&(p.copy(u).multiplyScalar(m.y).addScaledVector(f,-v.y).multiplyScalar(Z),x.copy(f).multiplyScalar(v.x).addScaledVector(u,-m.x).multiplyScalar(Z),c[M].add(p),c[D].add(p),c[F].add(p),h[M].add(x),h[D].add(x),h[F].add(x))}let S=this.groups;S.length===0&&(S=[{start:0,count:i.length}]);for(let M=0,D=S.length;M<D;++M){let F=S[M],Z=F.start,N=F.count;for(let B=Z,W=Z+N;B<W;B+=3)_(i[B+0],i[B+1],i[B+2])}let C=new b,A=new b,R=new b,I=new b;function y(M){R.fromArray(r,M*3),I.copy(R);let D=c[M];C.copy(D),C.sub(R.multiplyScalar(R.dot(D))).normalize(),A.crossVectors(I,D);let Z=A.dot(h[M])<0?-1:1;l[M*4]=C.x,l[M*4+1]=C.y,l[M*4+2]=C.z,l[M*4+3]=Z}for(let M=0,D=S.length;M<D;++M){let F=S[M],Z=F.start,N=F.count;for(let B=Z,W=Z+N;B<W;B+=3)y(i[B+0]),y(i[B+1]),y(i[B+2])}}computeVertexNormals(){let e=this.index,t=this.getAttribute("position");if(t!==void 0){let i=this.getAttribute("normal");if(i===void 0)i=new _n(new Float32Array(t.count*3),3),this.setAttribute("normal",i);else for(let u=0,f=i.count;u<f;u++)i.setXYZ(u,0,0,0);let s=new b,r=new b,o=new b,a=new b,l=new b,c=new b,h=new b,d=new b;if(e)for(let u=0,f=e.count;u<f;u+=3){let g=e.getX(u+0),v=e.getX(u+1),m=e.getX(u+2);s.fromBufferAttribute(t,g),r.fromBufferAttribute(t,v),o.fromBufferAttribute(t,m),h.subVectors(o,r),d.subVectors(s,r),h.cross(d),a.fromBufferAttribute(i,g),l.fromBufferAttribute(i,v),c.fromBufferAttribute(i,m),a.add(h),l.add(h),c.add(h),i.setXYZ(g,a.x,a.y,a.z),i.setXYZ(v,l.x,l.y,l.z),i.setXYZ(m,c.x,c.y,c.z)}else for(let u=0,f=t.count;u<f;u+=3)s.fromBufferAttribute(t,u+0),r.fromBufferAttribute(t,u+1),o.fromBufferAttribute(t,u+2),h.subVectors(o,r),d.subVectors(s,r),h.cross(d),i.setXYZ(u+0,h.x,h.y,h.z),i.setXYZ(u+1,h.x,h.y,h.z),i.setXYZ(u+2,h.x,h.y,h.z);this.normalizeNormals(),i.needsUpdate=!0}}normalizeNormals(){let e=this.attributes.normal;for(let t=0,i=e.count;t<i;t++)Ht.fromBufferAttribute(e,t),Ht.normalize(),e.setXYZ(t,Ht.x,Ht.y,Ht.z)}toNonIndexed(){function e(a,l){let c=a.array,h=a.itemSize,d=a.normalized,u=new c.constructor(l.length*h),f=0,g=0;for(let v=0,m=l.length;v<m;v++){a.isInterleavedBufferAttribute?f=l[v]*a.data.stride+a.offset:f=l[v]*h;for(let p=0;p<h;p++)u[g++]=c[f++]}return new _n(u,h,d)}if(this.index===null)return console.warn("THREE.BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;let t=new n,i=this.index.array,s=this.attributes;for(let a in s){let l=s[a],c=e(l,i);t.setAttribute(a,c)}let r=this.morphAttributes;for(let a in r){let l=[],c=r[a];for(let h=0,d=c.length;h<d;h++){let u=c[h],f=e(u,i);l.push(f)}t.morphAttributes[a]=l}t.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;for(let a=0,l=o.length;a<l;a++){let c=o[a];t.addGroup(c.start,c.count,c.materialIndex)}return t}toJSON(){let e={metadata:{version:4.6,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(e.uuid=this.uuid,e.type=this.type,this.name!==""&&(e.name=this.name),Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0){let l=this.parameters;for(let c in l)l[c]!==void 0&&(e[c]=l[c]);return e}e.data={attributes:{}};let t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});let i=this.attributes;for(let l in i){let c=i[l];e.data.attributes[l]=c.toJSON(e.data)}let s={},r=!1;for(let l in this.morphAttributes){let c=this.morphAttributes[l],h=[];for(let d=0,u=c.length;d<u;d++){let f=c[d];h.push(f.toJSON(e.data))}h.length>0&&(s[l]=h,r=!0)}r&&(e.data.morphAttributes=s,e.data.morphTargetsRelative=this.morphTargetsRelative);let o=this.groups;o.length>0&&(e.data.groups=JSON.parse(JSON.stringify(o)));let a=this.boundingSphere;return a!==null&&(e.data.boundingSphere={center:a.center.toArray(),radius:a.radius}),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let t={};this.name=e.name;let i=e.index;i!==null&&this.setIndex(i.clone(t));let s=e.attributes;for(let c in s){let h=s[c];this.setAttribute(c,h.clone(t))}let r=e.morphAttributes;for(let c in r){let h=[],d=r[c];for(let u=0,f=d.length;u<f;u++)h.push(d[u].clone(t));this.morphAttributes[c]=h}this.morphTargetsRelative=e.morphTargetsRelative;let o=e.groups;for(let c=0,h=o.length;c<h;c++){let d=o[c];this.addGroup(d.start,d.count,d.materialIndex)}let a=e.boundingBox;a!==null&&(this.boundingBox=a.clone());let l=e.boundingSphere;return l!==null&&(this.boundingSphere=l.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this}dispose(){this.dispatchEvent({type:"dispose"})}},Nu=new vt,qi=new ts,To=new Gs,Ou=new b,Ts=new b,ws=new b,As=new b,Ll=new b,wo=new b,Ao=new Y,Ro=new Y,Co=new Y,Fu=new b,zu=new b,Bu=new b,Po=new b,Io=new b,st=class extends qt{constructor(e=new bt,t=new Vt){super(),this.isMesh=!0,this.type="Mesh",this.geometry=e,this.material=t,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0&&(this.morphTargetInfluences=e.morphTargetInfluences.slice()),e.morphTargetDictionary!==void 0&&(this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary)),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}getVertexPosition(e,t){let i=this.geometry,s=i.attributes.position,r=i.morphAttributes.position,o=i.morphTargetsRelative;t.fromBufferAttribute(s,e);let a=this.morphTargetInfluences;if(r&&a){wo.set(0,0,0);for(let l=0,c=r.length;l<c;l++){let h=a[l],d=r[l];h!==0&&(Ll.fromBufferAttribute(d,e),o?wo.addScaledVector(Ll,h):wo.addScaledVector(Ll.sub(t),h))}t.add(wo)}return t}raycast(e,t){let i=this.geometry,s=this.material,r=this.matrixWorld;s!==void 0&&(i.boundingSphere===null&&i.computeBoundingSphere(),To.copy(i.boundingSphere),To.applyMatrix4(r),qi.copy(e.ray).recast(e.near),!(To.containsPoint(qi.origin)===!1&&(qi.intersectSphere(To,Ou)===null||qi.origin.distanceToSquared(Ou)>(e.far-e.near)**2))&&(Nu.copy(r).invert(),qi.copy(e.ray).applyMatrix4(Nu),!(i.boundingBox!==null&&qi.intersectsBox(i.boundingBox)===!1)&&this._computeIntersections(e,t,qi)))}_computeIntersections(e,t,i){let s,r=this.geometry,o=this.material,a=r.index,l=r.attributes.position,c=r.attributes.uv,h=r.attributes.uv1,d=r.attributes.normal,u=r.groups,f=r.drawRange;if(a!==null)if(Array.isArray(o))for(let g=0,v=u.length;g<v;g++){let m=u[g],p=o[m.materialIndex],x=Math.max(m.start,f.start),_=Math.min(a.count,Math.min(m.start+m.count,f.start+f.count));for(let S=x,C=_;S<C;S+=3){let A=a.getX(S),R=a.getX(S+1),I=a.getX(S+2);s=Lo(this,p,e,i,c,h,d,A,R,I),s&&(s.faceIndex=Math.floor(S/3),s.face.materialIndex=m.materialIndex,t.push(s))}}else{let g=Math.max(0,f.start),v=Math.min(a.count,f.start+f.count);for(let m=g,p=v;m<p;m+=3){let x=a.getX(m),_=a.getX(m+1),S=a.getX(m+2);s=Lo(this,o,e,i,c,h,d,x,_,S),s&&(s.faceIndex=Math.floor(m/3),t.push(s))}}else if(l!==void 0)if(Array.isArray(o))for(let g=0,v=u.length;g<v;g++){let m=u[g],p=o[m.materialIndex],x=Math.max(m.start,f.start),_=Math.min(l.count,Math.min(m.start+m.count,f.start+f.count));for(let S=x,C=_;S<C;S+=3){let A=S,R=S+1,I=S+2;s=Lo(this,p,e,i,c,h,d,A,R,I),s&&(s.faceIndex=Math.floor(S/3),s.face.materialIndex=m.materialIndex,t.push(s))}}else{let g=Math.max(0,f.start),v=Math.min(l.count,f.start+f.count);for(let m=g,p=v;m<p;m+=3){let x=m,_=m+1,S=m+2;s=Lo(this,o,e,i,c,h,d,x,_,S),s&&(s.faceIndex=Math.floor(m/3),t.push(s))}}}};function _0(n,e,t,i,s,r,o,a){let l;if(e.side===Nt?l=i.intersectTriangle(o,r,s,!0,a):l=i.intersectTriangle(s,r,o,e.side===Zn,a),l===null)return null;Io.copy(a),Io.applyMatrix4(n.matrixWorld);let c=t.ray.origin.distanceTo(Io);return c<t.near||c>t.far?null:{distance:c,point:Io.clone(),object:n}}function Lo(n,e,t,i,s,r,o,a,l,c){n.getVertexPosition(a,Ts),n.getVertexPosition(l,ws),n.getVertexPosition(c,As);let h=_0(n,e,t,i,Ts,ws,As,Po);if(h){s&&(Ao.fromBufferAttribute(s,a),Ro.fromBufferAttribute(s,l),Co.fromBufferAttribute(s,c),h.uv=Ki.getInterpolation(Po,Ts,ws,As,Ao,Ro,Co,new Y)),r&&(Ao.fromBufferAttribute(r,a),Ro.fromBufferAttribute(r,l),Co.fromBufferAttribute(r,c),h.uv1=Ki.getInterpolation(Po,Ts,ws,As,Ao,Ro,Co,new Y),h.uv2=h.uv1),o&&(Fu.fromBufferAttribute(o,a),zu.fromBufferAttribute(o,l),Bu.fromBufferAttribute(o,c),h.normal=Ki.getInterpolation(Po,Ts,ws,As,Fu,zu,Bu,new b),h.normal.dot(i.direction)>0&&h.normal.multiplyScalar(-1));let d={a,b:l,c,normal:new b,materialIndex:0};Ki.getNormal(Ts,ws,As,d.normal),h.face=d}return h}var zn=class n extends bt{constructor(e=1,t=1,i=1,s=1,r=1,o=1){super(),this.type="BoxGeometry",this.parameters={width:e,height:t,depth:i,widthSegments:s,heightSegments:r,depthSegments:o};let a=this;s=Math.floor(s),r=Math.floor(r),o=Math.floor(o);let l=[],c=[],h=[],d=[],u=0,f=0;g("z","y","x",-1,-1,i,t,e,o,r,0),g("z","y","x",1,-1,i,t,-e,o,r,1),g("x","z","y",1,1,e,i,t,s,o,2),g("x","z","y",1,-1,e,i,-t,s,o,3),g("x","y","z",1,-1,e,t,i,s,r,4),g("x","y","z",-1,-1,e,t,-i,s,r,5),this.setIndex(l),this.setAttribute("position",new Ze(c,3)),this.setAttribute("normal",new Ze(h,3)),this.setAttribute("uv",new Ze(d,2));function g(v,m,p,x,_,S,C,A,R,I,y){let M=S/R,D=C/I,F=S/2,Z=C/2,N=A/2,B=R+1,W=I+1,Q=0,j=0,J=new b;for(let re=0;re<W;re++){let ae=re*D-Z;for(let be=0;be<B;be++){let q=be*M-F;J[v]=q*x,J[m]=ae*_,J[p]=N,c.push(J.x,J.y,J.z),J[v]=0,J[m]=0,J[p]=A>0?1:-1,h.push(J.x,J.y,J.z),d.push(be/R),d.push(1-re/I),Q+=1}}for(let re=0;re<I;re++)for(let ae=0;ae<R;ae++){let be=u+ae+B*re,q=u+ae+B*(re+1),oe=u+(ae+1)+B*(re+1),Ee=u+(ae+1)+B*re;l.push(be,q,Ee),l.push(q,oe,Ee),j+=6}a.addGroup(f,j,y),f+=j,u+=Q}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.depth,e.widthSegments,e.heightSegments,e.depthSegments)}};function Ws(n){let e={};for(let t in n){e[t]={};for(let i in n[t]){let s=n[t][i];s&&(s.isColor||s.isMatrix3||s.isMatrix4||s.isVector2||s.isVector3||s.isVector4||s.isTexture||s.isQuaternion)?s.isRenderTargetTexture?(console.warn("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),e[t][i]=null):e[t][i]=s.clone():Array.isArray(s)?e[t][i]=s.slice():e[t][i]=s}}return e}function sn(n){let e={};for(let t=0;t<n.length;t++){let i=Ws(n[t]);for(let s in i)e[s]=i[s]}return e}function y0(n){let e=[];for(let t=0;t<n.length;t++)e.push(n[t].clone());return e}function Od(n){return n.getRenderTarget()===null?n.outputColorSpace:ht.workingColorSpace}var Di={clone:Ws,merge:sn},v0=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,x0=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,Dt=class extends $n{constructor(e){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=v0,this.fragmentShader=x0,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={derivatives:!1,fragDepth:!1,drawBuffers:!1,shaderTextureLOD:!1,clipCullDistance:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=Ws(e.uniforms),this.uniformsGroups=y0(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this}toJSON(e){let t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(let s in this.uniforms){let o=this.uniforms[s].value;o&&o.isTexture?t.uniforms[s]={type:"t",value:o.toJSON(e).uuid}:o&&o.isColor?t.uniforms[s]={type:"c",value:o.getHex()}:o&&o.isVector2?t.uniforms[s]={type:"v2",value:o.toArray()}:o&&o.isVector3?t.uniforms[s]={type:"v3",value:o.toArray()}:o&&o.isVector4?t.uniforms[s]={type:"v4",value:o.toArray()}:o&&o.isMatrix3?t.uniforms[s]={type:"m3",value:o.toArray()}:o&&o.isMatrix4?t.uniforms[s]={type:"m4",value:o.toArray()}:t.uniforms[s]={value:o}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;let i={};for(let s in this.extensions)this.extensions[s]===!0&&(i[s]=!0);return Object.keys(i).length>0&&(t.extensions=i),t}},ra=class extends qt{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new vt,this.projectionMatrix=new vt,this.projectionMatrixInverse=new vt,this.coordinateSystem=ai}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorldInverse.copy(this.matrixWorld).invert()}updateWorldMatrix(e,t){super.updateWorldMatrix(e,t),this.matrixWorldInverse.copy(this.matrixWorld).invert()}clone(){return new this.constructor().copy(this)}},$t=class extends ra{constructor(e=50,t=1,i=.1,s=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=e,this.zoom=1,this.near=i,this.far=s,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){let t=.5*this.getFilmHeight()/e;this.fov=Ir*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){let e=Math.tan(Er*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return Ir*2*Math.atan(Math.tan(Er*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}setViewOffset(e,t,i,s,r,o){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=this.near,t=e*Math.tan(Er*.5*this.fov)/this.zoom,i=2*t,s=this.aspect*i,r=-.5*s,o=this.view;if(this.view!==null&&this.view.enabled){let l=o.fullWidth,c=o.fullHeight;r+=o.offsetX*s/l,t-=o.offsetY*i/c,s*=o.width/l,i*=o.height/c}let a=this.filmOffset;a!==0&&(r+=e*a/this.getFilmWidth()),this.projectionMatrix.makePerspective(r,r+s,t,t-i,e,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}},Rs=-90,Cs=1,nc=class extends qt{constructor(e,t,i){super(),this.type="CubeCamera",this.renderTarget=i,this.coordinateSystem=null,this.activeMipmapLevel=0;let s=new $t(Rs,Cs,e,t);s.layers=this.layers,this.add(s);let r=new $t(Rs,Cs,e,t);r.layers=this.layers,this.add(r);let o=new $t(Rs,Cs,e,t);o.layers=this.layers,this.add(o);let a=new $t(Rs,Cs,e,t);a.layers=this.layers,this.add(a);let l=new $t(Rs,Cs,e,t);l.layers=this.layers,this.add(l);let c=new $t(Rs,Cs,e,t);c.layers=this.layers,this.add(c)}updateCoordinateSystem(){let e=this.coordinateSystem,t=this.children.concat(),[i,s,r,o,a,l]=t;for(let c of t)this.remove(c);if(e===ai)i.up.set(0,1,0),i.lookAt(1,0,0),s.up.set(0,1,0),s.lookAt(-1,0,0),r.up.set(0,0,-1),r.lookAt(0,1,0),o.up.set(0,0,1),o.lookAt(0,-1,0),a.up.set(0,1,0),a.lookAt(0,0,1),l.up.set(0,1,0),l.lookAt(0,0,-1);else if(e===$o)i.up.set(0,-1,0),i.lookAt(-1,0,0),s.up.set(0,-1,0),s.lookAt(1,0,0),r.up.set(0,0,1),r.lookAt(0,1,0),o.up.set(0,0,-1),o.lookAt(0,-1,0),a.up.set(0,-1,0),a.lookAt(0,0,1),l.up.set(0,-1,0),l.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+e);for(let c of t)this.add(c),c.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();let{renderTarget:i,activeMipmapLevel:s}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());let[r,o,a,l,c,h]=this.children,d=e.getRenderTarget(),u=e.getActiveCubeFace(),f=e.getActiveMipmapLevel(),g=e.xr.enabled;e.xr.enabled=!1;let v=i.texture.generateMipmaps;i.texture.generateMipmaps=!1,e.setRenderTarget(i,0,s),e.render(t,r),e.setRenderTarget(i,1,s),e.render(t,o),e.setRenderTarget(i,2,s),e.render(t,a),e.setRenderTarget(i,3,s),e.render(t,l),e.setRenderTarget(i,4,s),e.render(t,c),i.texture.generateMipmaps=v,e.setRenderTarget(i,5,s),e.render(t,h),e.setRenderTarget(d,u,f),e.xr.enabled=g,i.texture.needsPMREMUpdate=!0}},oa=class extends An{constructor(e,t,i,s,r,o,a,l,c,h){e=e!==void 0?e:[],t=t!==void 0?t:ks,super(e,t,i,s,r,o,a,l,c,h),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}},ic=class extends Xt{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;let i={width:e,height:e,depth:1},s=[i,i,i,i,i,i];t.encoding!==void 0&&(Tr("THREE.WebGLCubeRenderTarget: option.encoding has been replaced by option.colorSpace."),t.colorSpace=t.encoding===es?At:ln),this.texture=new oa(s,t.mapping,t.wrapS,t.wrapT,t.magFilter,t.minFilter,t.format,t.type,t.anisotropy,t.colorSpace),this.texture.isRenderTargetTexture=!0,this.texture.generateMipmaps=t.generateMipmaps!==void 0?t.generateMipmaps:!1,this.texture.minFilter=t.minFilter!==void 0?t.minFilter:wn}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;let i={uniforms:{tEquirect:{value:null}},vertexShader:`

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
			`},s=new zn(5,5,5),r=new Dt({name:"CubemapFromEquirect",uniforms:Ws(i.uniforms),vertexShader:i.vertexShader,fragmentShader:i.fragmentShader,side:Nt,blending:qn});r.uniforms.tEquirect.value=t;let o=new st(s,r),a=t.minFilter;return t.minFilter===Pr&&(t.minFilter=wn),new nc(1,10,this).update(e,o),t.minFilter=a,o.geometry.dispose(),o.material.dispose(),this}clear(e,t,i,s){let r=e.getRenderTarget();for(let o=0;o<6;o++)e.setRenderTarget(this,o),e.clear(t,i,s);e.setRenderTarget(r)}},Dl=new b,M0=new b,b0=new it,gn=class{constructor(e=new b(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,i,s){return this.normal.set(e,t,i),this.constant=s,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,i){let s=Dl.subVectors(i,t).cross(M0.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(s,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){let e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t){let i=e.delta(Dl),s=this.normal.dot(i);if(s===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;let r=-(e.start.dot(this.normal)+this.constant)/s;return r<0||r>1?null:t.copy(e.start).addScaledVector(i,r)}intersectsLine(e){let t=this.distanceToPoint(e.start),i=this.distanceToPoint(e.end);return t<0&&i>0||i<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){let i=t||b0.getNormalMatrix(e),s=this.coplanarPoint(Dl).applyMatrix4(e),r=this.normal.applyMatrix3(i).normalize();return this.constant=-s.dot(r),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}},Yi=new Gs,Do=new b,Dr=class{constructor(e=new gn,t=new gn,i=new gn,s=new gn,r=new gn,o=new gn){this.planes=[e,t,i,s,r,o]}set(e,t,i,s,r,o){let a=this.planes;return a[0].copy(e),a[1].copy(t),a[2].copy(i),a[3].copy(s),a[4].copy(r),a[5].copy(o),this}copy(e){let t=this.planes;for(let i=0;i<6;i++)t[i].copy(e.planes[i]);return this}setFromProjectionMatrix(e,t=ai){let i=this.planes,s=e.elements,r=s[0],o=s[1],a=s[2],l=s[3],c=s[4],h=s[5],d=s[6],u=s[7],f=s[8],g=s[9],v=s[10],m=s[11],p=s[12],x=s[13],_=s[14],S=s[15];if(i[0].setComponents(l-r,u-c,m-f,S-p).normalize(),i[1].setComponents(l+r,u+c,m+f,S+p).normalize(),i[2].setComponents(l+o,u+h,m+g,S+x).normalize(),i[3].setComponents(l-o,u-h,m-g,S-x).normalize(),i[4].setComponents(l-a,u-d,m-v,S-_).normalize(),t===ai)i[5].setComponents(l+a,u+d,m+v,S+_).normalize();else if(t===$o)i[5].setComponents(a,d,v,_).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),Yi.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{let t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),Yi.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(Yi)}intersectsSprite(e){return Yi.center.set(0,0,0),Yi.radius=.7071067811865476,Yi.applyMatrix4(e.matrixWorld),this.intersectsSphere(Yi)}intersectsSphere(e){let t=this.planes,i=e.center,s=-e.radius;for(let r=0;r<6;r++)if(t[r].distanceToPoint(i)<s)return!1;return!0}intersectsBox(e){let t=this.planes;for(let i=0;i<6;i++){let s=t[i];if(Do.x=s.normal.x>0?e.max.x:e.min.x,Do.y=s.normal.y>0?e.max.y:e.min.y,Do.z=s.normal.z>0?e.max.z:e.min.z,s.distanceToPoint(Do)<0)return!1}return!0}containsPoint(e){let t=this.planes;for(let i=0;i<6;i++)if(t[i].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}};function Fd(){let n=null,e=!1,t=null,i=null;function s(r,o){t(r,o),i=n.requestAnimationFrame(s)}return{start:function(){e!==!0&&t!==null&&(i=n.requestAnimationFrame(s),e=!0)},stop:function(){n.cancelAnimationFrame(i),e=!1},setAnimationLoop:function(r){t=r},setContext:function(r){n=r}}}function E0(n,e){let t=e.isWebGL2,i=new WeakMap;function s(c,h){let d=c.array,u=c.usage,f=d.byteLength,g=n.createBuffer();n.bindBuffer(h,g),n.bufferData(h,d,u),c.onUploadCallback();let v;if(d instanceof Float32Array)v=n.FLOAT;else if(d instanceof Uint16Array)if(c.isFloat16BufferAttribute)if(t)v=n.HALF_FLOAT;else throw new Error("THREE.WebGLAttributes: Usage of Float16BufferAttribute requires WebGL2.");else v=n.UNSIGNED_SHORT;else if(d instanceof Int16Array)v=n.SHORT;else if(d instanceof Uint32Array)v=n.UNSIGNED_INT;else if(d instanceof Int32Array)v=n.INT;else if(d instanceof Int8Array)v=n.BYTE;else if(d instanceof Uint8Array)v=n.UNSIGNED_BYTE;else if(d instanceof Uint8ClampedArray)v=n.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+d);return{buffer:g,type:v,bytesPerElement:d.BYTES_PER_ELEMENT,version:c.version,size:f}}function r(c,h,d){let u=h.array,f=h._updateRange,g=h.updateRanges;if(n.bindBuffer(d,c),f.count===-1&&g.length===0&&n.bufferSubData(d,0,u),g.length!==0){for(let v=0,m=g.length;v<m;v++){let p=g[v];t?n.bufferSubData(d,p.start*u.BYTES_PER_ELEMENT,u,p.start,p.count):n.bufferSubData(d,p.start*u.BYTES_PER_ELEMENT,u.subarray(p.start,p.start+p.count))}h.clearUpdateRanges()}f.count!==-1&&(t?n.bufferSubData(d,f.offset*u.BYTES_PER_ELEMENT,u,f.offset,f.count):n.bufferSubData(d,f.offset*u.BYTES_PER_ELEMENT,u.subarray(f.offset,f.offset+f.count)),f.count=-1),h.onUploadCallback()}function o(c){return c.isInterleavedBufferAttribute&&(c=c.data),i.get(c)}function a(c){c.isInterleavedBufferAttribute&&(c=c.data);let h=i.get(c);h&&(n.deleteBuffer(h.buffer),i.delete(c))}function l(c,h){if(c.isGLBufferAttribute){let u=i.get(c);(!u||u.version<c.version)&&i.set(c,{buffer:c.buffer,type:c.type,bytesPerElement:c.elementSize,version:c.version});return}c.isInterleavedBufferAttribute&&(c=c.data);let d=i.get(c);if(d===void 0)i.set(c,s(c,h));else if(d.version<c.version){if(d.size!==c.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");r(d.buffer,c,h),d.version=c.version}}return{get:o,remove:a,update:l}}var vn=class n extends bt{constructor(e=1,t=1,i=1,s=1){super(),this.type="PlaneGeometry",this.parameters={width:e,height:t,widthSegments:i,heightSegments:s};let r=e/2,o=t/2,a=Math.floor(i),l=Math.floor(s),c=a+1,h=l+1,d=e/a,u=t/l,f=[],g=[],v=[],m=[];for(let p=0;p<h;p++){let x=p*u-o;for(let _=0;_<c;_++){let S=_*d-r;g.push(S,-x,0),v.push(0,0,1),m.push(_/a),m.push(1-p/l)}}for(let p=0;p<l;p++)for(let x=0;x<a;x++){let _=x+c*p,S=x+c*(p+1),C=x+1+c*(p+1),A=x+1+c*p;f.push(_,S,A),f.push(S,C,A)}this.setIndex(f),this.setAttribute("position",new Ze(g,3)),this.setAttribute("normal",new Ze(v,3)),this.setAttribute("uv",new Ze(m,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.widthSegments,e.heightSegments)}},S0=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,T0=`#ifdef USE_ALPHAHASH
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
#endif`,w0=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,A0=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,R0=`#ifdef USE_ALPHATEST
	if ( diffuseColor.a < alphaTest ) discard;
#endif`,C0=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,P0=`#ifdef USE_AOMAP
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
#endif`,I0=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,L0=`#ifdef USE_BATCHING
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
#endif`,D0=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( batchId );
#endif`,U0=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,N0=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,O0=`float G_BlinnPhong_Implicit( ) {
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
} // validated`,F0=`#ifdef USE_IRIDESCENCE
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
#endif`,z0=`#ifdef USE_BUMPMAP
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
#endif`,B0=`#if NUM_CLIPPING_PLANES > 0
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
#endif`,k0=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,H0=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,V0=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,G0=`#if defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#elif defined( USE_COLOR )
	diffuseColor.rgb *= vColor;
#endif`,W0=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR )
	varying vec3 vColor;
#endif`,X0=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
	varying vec3 vColor;
#endif`,q0=`#if defined( USE_COLOR_ALPHA )
	vColor = vec4( 1.0 );
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
	vColor = vec3( 1.0 );
#endif
#ifdef USE_COLOR
	vColor *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.xyz *= instanceColor.xyz;
#endif`,Y0=`#define PI 3.141592653589793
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
} // validated`,Z0=`#ifdef ENVMAP_TYPE_CUBE_UV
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
#endif`,J0=`vec3 transformedNormal = objectNormal;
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
#endif`,$0=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,K0=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,j0=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,Q0=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,em="gl_FragColor = linearToOutputTexel( gl_FragColor );",tm=`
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
}`,nm=`#ifdef USE_ENVMAP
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
#endif`,im=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform float flipEnvMap;
	#ifdef ENVMAP_TYPE_CUBE
		uniform samplerCube envMap;
	#else
		uniform sampler2D envMap;
	#endif
	
#endif`,sm=`#ifdef USE_ENVMAP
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
#endif`,rm=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,om=`#ifdef USE_ENVMAP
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
#endif`,am=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,lm=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,cm=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,hm=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,um=`#ifdef USE_GRADIENTMAP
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
}`,dm=`#ifdef USE_LIGHTMAP
	vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
	vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
	reflectedLight.indirectDiffuse += lightMapIrradiance;
#endif`,fm=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,pm=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,mm=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,gm=`uniform bool receiveShadow;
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
#endif`,_m=`#ifdef USE_ENVMAP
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
#endif`,ym=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,vm=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,xm=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,Mm=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,bm=`PhysicalMaterial material;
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
#endif`,Em=`struct PhysicalMaterial {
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
}`,Sm=`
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
#endif`,Tm=`#if defined( RE_IndirectDiffuse )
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
#endif`,wm=`#if defined( RE_IndirectDiffuse )
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,Am=`#if defined( USE_LOGDEPTHBUF ) && defined( USE_LOGDEPTHBUF_EXT )
	gl_FragDepthEXT = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,Rm=`#if defined( USE_LOGDEPTHBUF ) && defined( USE_LOGDEPTHBUF_EXT )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,Cm=`#ifdef USE_LOGDEPTHBUF
	#ifdef USE_LOGDEPTHBUF_EXT
		varying float vFragDepth;
		varying float vIsPerspective;
	#else
		uniform float logDepthBufFC;
	#endif
#endif`,Pm=`#ifdef USE_LOGDEPTHBUF
	#ifdef USE_LOGDEPTHBUF_EXT
		vFragDepth = 1.0 + gl_Position.w;
		vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
	#else
		if ( isPerspectiveMatrix( projectionMatrix ) ) {
			gl_Position.z = log2( max( EPSILON, gl_Position.w + 1.0 ) ) * logDepthBufFC - 1.0;
			gl_Position.z *= gl_Position.w;
		}
	#endif
#endif`,Im=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = vec4( mix( pow( sampledDiffuseColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), sampledDiffuseColor.rgb * 0.0773993808, vec3( lessThanEqual( sampledDiffuseColor.rgb, vec3( 0.04045 ) ) ) ), sampledDiffuseColor.w );
	
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,Lm=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,Dm=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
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
#endif`,Um=`#if defined( USE_POINTS_UV )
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
#endif`,Nm=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,Om=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,Fm=`#if defined( USE_MORPHCOLORS ) && defined( MORPHTARGETS_TEXTURE )
	vColor *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,zm=`#ifdef USE_MORPHNORMALS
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
#endif`,Bm=`#ifdef USE_MORPHTARGETS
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
#endif`,km=`#ifdef USE_MORPHTARGETS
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
#endif`,Hm=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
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
vec3 nonPerturbedNormal = normal;`,Vm=`#ifdef USE_NORMALMAP_OBJECTSPACE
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
#endif`,Gm=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,Wm=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,Xm=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
	#endif
#endif`,qm=`#ifdef USE_NORMALMAP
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
#endif`,Ym=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,Zm=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,Jm=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,$m=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,Km=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,jm=`vec3 packNormalToRGB( const in vec3 normal ) {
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
}`,Qm=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,eg=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,tg=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,ng=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,ig=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,sg=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,rg=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,og=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,ag=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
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
#endif`,lg=`float getShadowMask() {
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
}`,cg=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,hg=`#ifdef USE_SKINNING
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
#endif`,ug=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,dg=`#ifdef USE_SKINNING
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
#endif`,fg=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,pg=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,mg=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,gg=`#ifndef saturate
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
vec3 CustomToneMapping( vec3 color ) { return color; }`,_g=`#ifdef USE_TRANSMISSION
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
#endif`,yg=`#ifdef USE_TRANSMISSION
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
#endif`,vg=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,xg=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,Mg=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,bg=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,Eg=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,Sg=`uniform sampler2D t2D;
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
}`,Tg=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,wg=`#ifdef ENVMAP_TYPE_CUBE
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
}`,Ag=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,Rg=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Cg=`#include <common>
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
}`,Pg=`#if DEPTH_PACKING == 3200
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
}`,Ig=`#define DISTANCE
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
}`,Lg=`#define DISTANCE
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
}`,Dg=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,Ug=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Ng=`uniform float scale;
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
}`,Og=`uniform vec3 diffuse;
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
}`,Fg=`#include <common>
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
}`,zg=`uniform vec3 diffuse;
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
}`,Bg=`#define LAMBERT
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
}`,kg=`#define LAMBERT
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
}`,Hg=`#define MATCAP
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
}`,Vg=`#define MATCAP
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
}`,Gg=`#define NORMAL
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
}`,Wg=`#define NORMAL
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
}`,Xg=`#define PHONG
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
}`,qg=`#define PHONG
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
}`,Yg=`#define STANDARD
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
}`,Zg=`#define STANDARD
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
}`,Jg=`#define TOON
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
}`,$g=`#define TOON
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
}`,Kg=`uniform float size;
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
}`,jg=`uniform vec3 diffuse;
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
}`,Qg=`#include <common>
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
}`,e_=`uniform vec3 color;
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
}`,t_=`uniform float rotation;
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
}`,n_=`uniform vec3 diffuse;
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
}`,$e={alphahash_fragment:S0,alphahash_pars_fragment:T0,alphamap_fragment:w0,alphamap_pars_fragment:A0,alphatest_fragment:R0,alphatest_pars_fragment:C0,aomap_fragment:P0,aomap_pars_fragment:I0,batching_pars_vertex:L0,batching_vertex:D0,begin_vertex:U0,beginnormal_vertex:N0,bsdfs:O0,iridescence_fragment:F0,bumpmap_pars_fragment:z0,clipping_planes_fragment:B0,clipping_planes_pars_fragment:k0,clipping_planes_pars_vertex:H0,clipping_planes_vertex:V0,color_fragment:G0,color_pars_fragment:W0,color_pars_vertex:X0,color_vertex:q0,common:Y0,cube_uv_reflection_fragment:Z0,defaultnormal_vertex:J0,displacementmap_pars_vertex:$0,displacementmap_vertex:K0,emissivemap_fragment:j0,emissivemap_pars_fragment:Q0,colorspace_fragment:em,colorspace_pars_fragment:tm,envmap_fragment:nm,envmap_common_pars_fragment:im,envmap_pars_fragment:sm,envmap_pars_vertex:rm,envmap_physical_pars_fragment:_m,envmap_vertex:om,fog_vertex:am,fog_pars_vertex:lm,fog_fragment:cm,fog_pars_fragment:hm,gradientmap_pars_fragment:um,lightmap_fragment:dm,lightmap_pars_fragment:fm,lights_lambert_fragment:pm,lights_lambert_pars_fragment:mm,lights_pars_begin:gm,lights_toon_fragment:ym,lights_toon_pars_fragment:vm,lights_phong_fragment:xm,lights_phong_pars_fragment:Mm,lights_physical_fragment:bm,lights_physical_pars_fragment:Em,lights_fragment_begin:Sm,lights_fragment_maps:Tm,lights_fragment_end:wm,logdepthbuf_fragment:Am,logdepthbuf_pars_fragment:Rm,logdepthbuf_pars_vertex:Cm,logdepthbuf_vertex:Pm,map_fragment:Im,map_pars_fragment:Lm,map_particle_fragment:Dm,map_particle_pars_fragment:Um,metalnessmap_fragment:Nm,metalnessmap_pars_fragment:Om,morphcolor_vertex:Fm,morphnormal_vertex:zm,morphtarget_pars_vertex:Bm,morphtarget_vertex:km,normal_fragment_begin:Hm,normal_fragment_maps:Vm,normal_pars_fragment:Gm,normal_pars_vertex:Wm,normal_vertex:Xm,normalmap_pars_fragment:qm,clearcoat_normal_fragment_begin:Ym,clearcoat_normal_fragment_maps:Zm,clearcoat_pars_fragment:Jm,iridescence_pars_fragment:$m,opaque_fragment:Km,packing:jm,premultiplied_alpha_fragment:Qm,project_vertex:eg,dithering_fragment:tg,dithering_pars_fragment:ng,roughnessmap_fragment:ig,roughnessmap_pars_fragment:sg,shadowmap_pars_fragment:rg,shadowmap_pars_vertex:og,shadowmap_vertex:ag,shadowmask_pars_fragment:lg,skinbase_vertex:cg,skinning_pars_vertex:hg,skinning_vertex:ug,skinnormal_vertex:dg,specularmap_fragment:fg,specularmap_pars_fragment:pg,tonemapping_fragment:mg,tonemapping_pars_fragment:gg,transmission_fragment:_g,transmission_pars_fragment:yg,uv_pars_fragment:vg,uv_pars_vertex:xg,uv_vertex:Mg,worldpos_vertex:bg,background_vert:Eg,background_frag:Sg,backgroundCube_vert:Tg,backgroundCube_frag:wg,cube_vert:Ag,cube_frag:Rg,depth_vert:Cg,depth_frag:Pg,distanceRGBA_vert:Ig,distanceRGBA_frag:Lg,equirect_vert:Dg,equirect_frag:Ug,linedashed_vert:Ng,linedashed_frag:Og,meshbasic_vert:Fg,meshbasic_frag:zg,meshlambert_vert:Bg,meshlambert_frag:kg,meshmatcap_vert:Hg,meshmatcap_frag:Vg,meshnormal_vert:Gg,meshnormal_frag:Wg,meshphong_vert:Xg,meshphong_frag:qg,meshphysical_vert:Yg,meshphysical_frag:Zg,meshtoon_vert:Jg,meshtoon_frag:$g,points_vert:Kg,points_frag:jg,shadow_vert:Qg,shadow_frag:e_,sprite_vert:t_,sprite_frag:n_},ve={common:{diffuse:{value:new xe(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new it},alphaMap:{value:null},alphaMapTransform:{value:new it},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new it}},envmap:{envMap:{value:null},flipEnvMap:{value:-1},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new it}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new it}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new it},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new it},normalScale:{value:new Y(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new it},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new it}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new it}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new it}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new xe(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMap:{value:[]},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotShadowMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMap:{value:[]},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null}},points:{diffuse:{value:new xe(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new it},alphaTest:{value:0},uvTransform:{value:new it}},sprite:{diffuse:{value:new xe(16777215)},opacity:{value:1},center:{value:new Y(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new it},alphaMap:{value:null},alphaMapTransform:{value:new it},alphaTest:{value:0}}},Wn={basic:{uniforms:sn([ve.common,ve.specularmap,ve.envmap,ve.aomap,ve.lightmap,ve.fog]),vertexShader:$e.meshbasic_vert,fragmentShader:$e.meshbasic_frag},lambert:{uniforms:sn([ve.common,ve.specularmap,ve.envmap,ve.aomap,ve.lightmap,ve.emissivemap,ve.bumpmap,ve.normalmap,ve.displacementmap,ve.fog,ve.lights,{emissive:{value:new xe(0)}}]),vertexShader:$e.meshlambert_vert,fragmentShader:$e.meshlambert_frag},phong:{uniforms:sn([ve.common,ve.specularmap,ve.envmap,ve.aomap,ve.lightmap,ve.emissivemap,ve.bumpmap,ve.normalmap,ve.displacementmap,ve.fog,ve.lights,{emissive:{value:new xe(0)},specular:{value:new xe(1118481)},shininess:{value:30}}]),vertexShader:$e.meshphong_vert,fragmentShader:$e.meshphong_frag},standard:{uniforms:sn([ve.common,ve.envmap,ve.aomap,ve.lightmap,ve.emissivemap,ve.bumpmap,ve.normalmap,ve.displacementmap,ve.roughnessmap,ve.metalnessmap,ve.fog,ve.lights,{emissive:{value:new xe(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:$e.meshphysical_vert,fragmentShader:$e.meshphysical_frag},toon:{uniforms:sn([ve.common,ve.aomap,ve.lightmap,ve.emissivemap,ve.bumpmap,ve.normalmap,ve.displacementmap,ve.gradientmap,ve.fog,ve.lights,{emissive:{value:new xe(0)}}]),vertexShader:$e.meshtoon_vert,fragmentShader:$e.meshtoon_frag},matcap:{uniforms:sn([ve.common,ve.bumpmap,ve.normalmap,ve.displacementmap,ve.fog,{matcap:{value:null}}]),vertexShader:$e.meshmatcap_vert,fragmentShader:$e.meshmatcap_frag},points:{uniforms:sn([ve.points,ve.fog]),vertexShader:$e.points_vert,fragmentShader:$e.points_frag},dashed:{uniforms:sn([ve.common,ve.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:$e.linedashed_vert,fragmentShader:$e.linedashed_frag},depth:{uniforms:sn([ve.common,ve.displacementmap]),vertexShader:$e.depth_vert,fragmentShader:$e.depth_frag},normal:{uniforms:sn([ve.common,ve.bumpmap,ve.normalmap,ve.displacementmap,{opacity:{value:1}}]),vertexShader:$e.meshnormal_vert,fragmentShader:$e.meshnormal_frag},sprite:{uniforms:sn([ve.sprite,ve.fog]),vertexShader:$e.sprite_vert,fragmentShader:$e.sprite_frag},background:{uniforms:{uvTransform:{value:new it},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:$e.background_vert,fragmentShader:$e.background_frag},backgroundCube:{uniforms:{envMap:{value:null},flipEnvMap:{value:-1},backgroundBlurriness:{value:0},backgroundIntensity:{value:1}},vertexShader:$e.backgroundCube_vert,fragmentShader:$e.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:$e.cube_vert,fragmentShader:$e.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:$e.equirect_vert,fragmentShader:$e.equirect_frag},distanceRGBA:{uniforms:sn([ve.common,ve.displacementmap,{referencePosition:{value:new b},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:$e.distanceRGBA_vert,fragmentShader:$e.distanceRGBA_frag},shadow:{uniforms:sn([ve.lights,ve.fog,{color:{value:new xe(0)},opacity:{value:1}}]),vertexShader:$e.shadow_vert,fragmentShader:$e.shadow_frag}};Wn.physical={uniforms:sn([Wn.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new it},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new it},clearcoatNormalScale:{value:new Y(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new it},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new it},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new it},sheen:{value:0},sheenColor:{value:new xe(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new it},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new it},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new it},transmissionSamplerSize:{value:new Y},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new it},attenuationDistance:{value:0},attenuationColor:{value:new xe(0)},specularColor:{value:new xe(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new it},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new it},anisotropyVector:{value:new Y},anisotropyMap:{value:null},anisotropyMapTransform:{value:new it}}]),vertexShader:$e.meshphysical_vert,fragmentShader:$e.meshphysical_frag};var Uo={r:0,b:0,g:0};function i_(n,e,t,i,s,r,o){let a=new xe(0),l=r===!0?0:1,c,h,d=null,u=0,f=null;function g(m,p){let x=!1,_=p.isScene===!0?p.background:null;_&&_.isTexture&&(_=(p.backgroundBlurriness>0?t:e).get(_)),_===null?v(a,l):_&&_.isColor&&(v(_,1),x=!0);let S=n.xr.getEnvironmentBlendMode();S==="additive"?i.buffers.color.setClear(0,0,0,1,o):S==="alpha-blend"&&i.buffers.color.setClear(0,0,0,0,o),(n.autoClear||x)&&n.clear(n.autoClearColor,n.autoClearDepth,n.autoClearStencil),_&&(_.isCubeTexture||_.mapping===Ea)?(h===void 0&&(h=new st(new zn(1,1,1),new Dt({name:"BackgroundCubeMaterial",uniforms:Ws(Wn.backgroundCube.uniforms),vertexShader:Wn.backgroundCube.vertexShader,fragmentShader:Wn.backgroundCube.fragmentShader,side:Nt,depthTest:!1,depthWrite:!1,fog:!1})),h.geometry.deleteAttribute("normal"),h.geometry.deleteAttribute("uv"),h.onBeforeRender=function(C,A,R){this.matrixWorld.copyPosition(R.matrixWorld)},Object.defineProperty(h.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),s.update(h)),h.material.uniforms.envMap.value=_,h.material.uniforms.flipEnvMap.value=_.isCubeTexture&&_.isRenderTargetTexture===!1?-1:1,h.material.uniforms.backgroundBlurriness.value=p.backgroundBlurriness,h.material.uniforms.backgroundIntensity.value=p.backgroundIntensity,h.material.toneMapped=ht.getTransfer(_.colorSpace)!==mt,(d!==_||u!==_.version||f!==n.toneMapping)&&(h.material.needsUpdate=!0,d=_,u=_.version,f=n.toneMapping),h.layers.enableAll(),m.unshift(h,h.geometry,h.material,0,0,null)):_&&_.isTexture&&(c===void 0&&(c=new st(new vn(2,2),new Dt({name:"BackgroundMaterial",uniforms:Ws(Wn.background.uniforms),vertexShader:Wn.background.vertexShader,fragmentShader:Wn.background.fragmentShader,side:Zn,depthTest:!1,depthWrite:!1,fog:!1})),c.geometry.deleteAttribute("normal"),Object.defineProperty(c.material,"map",{get:function(){return this.uniforms.t2D.value}}),s.update(c)),c.material.uniforms.t2D.value=_,c.material.uniforms.backgroundIntensity.value=p.backgroundIntensity,c.material.toneMapped=ht.getTransfer(_.colorSpace)!==mt,_.matrixAutoUpdate===!0&&_.updateMatrix(),c.material.uniforms.uvTransform.value.copy(_.matrix),(d!==_||u!==_.version||f!==n.toneMapping)&&(c.material.needsUpdate=!0,d=_,u=_.version,f=n.toneMapping),c.layers.enableAll(),m.unshift(c,c.geometry,c.material,0,0,null))}function v(m,p){m.getRGB(Uo,Od(n)),i.buffers.color.setClear(Uo.r,Uo.g,Uo.b,p,o)}return{getClearColor:function(){return a},setClearColor:function(m,p=1){a.set(m),l=p,v(a,l)},getClearAlpha:function(){return l},setClearAlpha:function(m){l=m,v(a,l)},render:g}}function s_(n,e,t,i){let s=n.getParameter(n.MAX_VERTEX_ATTRIBS),r=i.isWebGL2?null:e.get("OES_vertex_array_object"),o=i.isWebGL2||r!==null,a={},l=m(null),c=l,h=!1;function d(N,B,W,Q,j){let J=!1;if(o){let re=v(Q,W,B);c!==re&&(c=re,f(c.object)),J=p(N,Q,W,j),J&&x(N,Q,W,j)}else{let re=B.wireframe===!0;(c.geometry!==Q.id||c.program!==W.id||c.wireframe!==re)&&(c.geometry=Q.id,c.program=W.id,c.wireframe=re,J=!0)}j!==null&&t.update(j,n.ELEMENT_ARRAY_BUFFER),(J||h)&&(h=!1,I(N,B,W,Q),j!==null&&n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,t.get(j).buffer))}function u(){return i.isWebGL2?n.createVertexArray():r.createVertexArrayOES()}function f(N){return i.isWebGL2?n.bindVertexArray(N):r.bindVertexArrayOES(N)}function g(N){return i.isWebGL2?n.deleteVertexArray(N):r.deleteVertexArrayOES(N)}function v(N,B,W){let Q=W.wireframe===!0,j=a[N.id];j===void 0&&(j={},a[N.id]=j);let J=j[B.id];J===void 0&&(J={},j[B.id]=J);let re=J[Q];return re===void 0&&(re=m(u()),J[Q]=re),re}function m(N){let B=[],W=[],Q=[];for(let j=0;j<s;j++)B[j]=0,W[j]=0,Q[j]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:B,enabledAttributes:W,attributeDivisors:Q,object:N,attributes:{},index:null}}function p(N,B,W,Q){let j=c.attributes,J=B.attributes,re=0,ae=W.getAttributes();for(let be in ae)if(ae[be].location>=0){let oe=j[be],Ee=J[be];if(Ee===void 0&&(be==="instanceMatrix"&&N.instanceMatrix&&(Ee=N.instanceMatrix),be==="instanceColor"&&N.instanceColor&&(Ee=N.instanceColor)),oe===void 0||oe.attribute!==Ee||Ee&&oe.data!==Ee.data)return!0;re++}return c.attributesNum!==re||c.index!==Q}function x(N,B,W,Q){let j={},J=B.attributes,re=0,ae=W.getAttributes();for(let be in ae)if(ae[be].location>=0){let oe=J[be];oe===void 0&&(be==="instanceMatrix"&&N.instanceMatrix&&(oe=N.instanceMatrix),be==="instanceColor"&&N.instanceColor&&(oe=N.instanceColor));let Ee={};Ee.attribute=oe,oe&&oe.data&&(Ee.data=oe.data),j[be]=Ee,re++}c.attributes=j,c.attributesNum=re,c.index=Q}function _(){let N=c.newAttributes;for(let B=0,W=N.length;B<W;B++)N[B]=0}function S(N){C(N,0)}function C(N,B){let W=c.newAttributes,Q=c.enabledAttributes,j=c.attributeDivisors;W[N]=1,Q[N]===0&&(n.enableVertexAttribArray(N),Q[N]=1),j[N]!==B&&((i.isWebGL2?n:e.get("ANGLE_instanced_arrays"))[i.isWebGL2?"vertexAttribDivisor":"vertexAttribDivisorANGLE"](N,B),j[N]=B)}function A(){let N=c.newAttributes,B=c.enabledAttributes;for(let W=0,Q=B.length;W<Q;W++)B[W]!==N[W]&&(n.disableVertexAttribArray(W),B[W]=0)}function R(N,B,W,Q,j,J,re){re===!0?n.vertexAttribIPointer(N,B,W,j,J):n.vertexAttribPointer(N,B,W,Q,j,J)}function I(N,B,W,Q){if(i.isWebGL2===!1&&(N.isInstancedMesh||Q.isInstancedBufferGeometry)&&e.get("ANGLE_instanced_arrays")===null)return;_();let j=Q.attributes,J=W.getAttributes(),re=B.defaultAttributeValues;for(let ae in J){let be=J[ae];if(be.location>=0){let q=j[ae];if(q===void 0&&(ae==="instanceMatrix"&&N.instanceMatrix&&(q=N.instanceMatrix),ae==="instanceColor"&&N.instanceColor&&(q=N.instanceColor)),q!==void 0){let oe=q.normalized,Ee=q.itemSize,Ie=t.get(q);if(Ie===void 0)continue;let Ae=Ie.buffer,ke=Ie.type,Ge=Ie.bytesPerElement,Pe=i.isWebGL2===!0&&(ke===n.INT||ke===n.UNSIGNED_INT||q.gpuType===Sd);if(q.isInterleavedBufferAttribute){let We=q.data,U=We.stride,fe=q.offset;if(We.isInstancedInterleavedBuffer){for(let $=0;$<be.locationSize;$++)C(be.location+$,We.meshPerAttribute);N.isInstancedMesh!==!0&&Q._maxInstanceCount===void 0&&(Q._maxInstanceCount=We.meshPerAttribute*We.count)}else for(let $=0;$<be.locationSize;$++)S(be.location+$);n.bindBuffer(n.ARRAY_BUFFER,Ae);for(let $=0;$<be.locationSize;$++)R(be.location+$,Ee/be.locationSize,ke,oe,U*Ge,(fe+Ee/be.locationSize*$)*Ge,Pe)}else{if(q.isInstancedBufferAttribute){for(let We=0;We<be.locationSize;We++)C(be.location+We,q.meshPerAttribute);N.isInstancedMesh!==!0&&Q._maxInstanceCount===void 0&&(Q._maxInstanceCount=q.meshPerAttribute*q.count)}else for(let We=0;We<be.locationSize;We++)S(be.location+We);n.bindBuffer(n.ARRAY_BUFFER,Ae);for(let We=0;We<be.locationSize;We++)R(be.location+We,Ee/be.locationSize,ke,oe,Ee*Ge,Ee/be.locationSize*We*Ge,Pe)}}else if(re!==void 0){let oe=re[ae];if(oe!==void 0)switch(oe.length){case 2:n.vertexAttrib2fv(be.location,oe);break;case 3:n.vertexAttrib3fv(be.location,oe);break;case 4:n.vertexAttrib4fv(be.location,oe);break;default:n.vertexAttrib1fv(be.location,oe)}}}}A()}function y(){F();for(let N in a){let B=a[N];for(let W in B){let Q=B[W];for(let j in Q)g(Q[j].object),delete Q[j];delete B[W]}delete a[N]}}function M(N){if(a[N.id]===void 0)return;let B=a[N.id];for(let W in B){let Q=B[W];for(let j in Q)g(Q[j].object),delete Q[j];delete B[W]}delete a[N.id]}function D(N){for(let B in a){let W=a[B];if(W[N.id]===void 0)continue;let Q=W[N.id];for(let j in Q)g(Q[j].object),delete Q[j];delete W[N.id]}}function F(){Z(),h=!0,c!==l&&(c=l,f(c.object))}function Z(){l.geometry=null,l.program=null,l.wireframe=!1}return{setup:d,reset:F,resetDefaultState:Z,dispose:y,releaseStatesOfGeometry:M,releaseStatesOfProgram:D,initAttributes:_,enableAttribute:S,disableUnusedAttributes:A}}function r_(n,e,t,i){let s=i.isWebGL2,r;function o(h){r=h}function a(h,d){n.drawArrays(r,h,d),t.update(d,r,1)}function l(h,d,u){if(u===0)return;let f,g;if(s)f=n,g="drawArraysInstanced";else if(f=e.get("ANGLE_instanced_arrays"),g="drawArraysInstancedANGLE",f===null){console.error("THREE.WebGLBufferRenderer: using THREE.InstancedBufferGeometry but hardware does not support extension ANGLE_instanced_arrays.");return}f[g](r,h,d,u),t.update(d,r,u)}function c(h,d,u){if(u===0)return;let f=e.get("WEBGL_multi_draw");if(f===null)for(let g=0;g<u;g++)this.render(h[g],d[g]);else{f.multiDrawArraysWEBGL(r,h,0,d,0,u);let g=0;for(let v=0;v<u;v++)g+=d[v];t.update(g,r,1)}}this.setMode=o,this.render=a,this.renderInstances=l,this.renderMultiDraw=c}function o_(n,e,t){let i;function s(){if(i!==void 0)return i;if(e.has("EXT_texture_filter_anisotropic")===!0){let R=e.get("EXT_texture_filter_anisotropic");i=n.getParameter(R.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else i=0;return i}function r(R){if(R==="highp"){if(n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.HIGH_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.HIGH_FLOAT).precision>0)return"highp";R="mediump"}return R==="mediump"&&n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.MEDIUM_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let o=typeof WebGL2RenderingContext<"u"&&n.constructor.name==="WebGL2RenderingContext",a=t.precision!==void 0?t.precision:"highp",l=r(a);l!==a&&(console.warn("THREE.WebGLRenderer:",a,"not supported, using",l,"instead."),a=l);let c=o||e.has("WEBGL_draw_buffers"),h=t.logarithmicDepthBuffer===!0,d=n.getParameter(n.MAX_TEXTURE_IMAGE_UNITS),u=n.getParameter(n.MAX_VERTEX_TEXTURE_IMAGE_UNITS),f=n.getParameter(n.MAX_TEXTURE_SIZE),g=n.getParameter(n.MAX_CUBE_MAP_TEXTURE_SIZE),v=n.getParameter(n.MAX_VERTEX_ATTRIBS),m=n.getParameter(n.MAX_VERTEX_UNIFORM_VECTORS),p=n.getParameter(n.MAX_VARYING_VECTORS),x=n.getParameter(n.MAX_FRAGMENT_UNIFORM_VECTORS),_=u>0,S=o||e.has("OES_texture_float"),C=_&&S,A=o?n.getParameter(n.MAX_SAMPLES):0;return{isWebGL2:o,drawBuffers:c,getMaxAnisotropy:s,getMaxPrecision:r,precision:a,logarithmicDepthBuffer:h,maxTextures:d,maxVertexTextures:u,maxTextureSize:f,maxCubemapSize:g,maxAttributes:v,maxVertexUniforms:m,maxVaryings:p,maxFragmentUniforms:x,vertexTextures:_,floatFragmentTextures:S,floatVertexTextures:C,maxSamples:A}}function a_(n){let e=this,t=null,i=0,s=!1,r=!1,o=new gn,a=new it,l={value:null,needsUpdate:!1};this.uniform=l,this.numPlanes=0,this.numIntersection=0,this.init=function(d,u){let f=d.length!==0||u||i!==0||s;return s=u,i=d.length,f},this.beginShadows=function(){r=!0,h(null)},this.endShadows=function(){r=!1},this.setGlobalState=function(d,u){t=h(d,u,0)},this.setState=function(d,u,f){let g=d.clippingPlanes,v=d.clipIntersection,m=d.clipShadows,p=n.get(d);if(!s||g===null||g.length===0||r&&!m)r?h(null):c();else{let x=r?0:i,_=x*4,S=p.clippingState||null;l.value=S,S=h(g,u,_,f);for(let C=0;C!==_;++C)S[C]=t[C];p.clippingState=S,this.numIntersection=v?this.numPlanes:0,this.numPlanes+=x}};function c(){l.value!==t&&(l.value=t,l.needsUpdate=i>0),e.numPlanes=i,e.numIntersection=0}function h(d,u,f,g){let v=d!==null?d.length:0,m=null;if(v!==0){if(m=l.value,g!==!0||m===null){let p=f+v*4,x=u.matrixWorldInverse;a.getNormalMatrix(x),(m===null||m.length<p)&&(m=new Float32Array(p));for(let _=0,S=f;_!==v;++_,S+=4)o.copy(d[_]).applyMatrix4(x,a),o.normal.toArray(m,S),m[S+3]=o.constant}l.value=m,l.needsUpdate=!0}return e.numPlanes=v,e.numIntersection=0,m}}function l_(n){let e=new WeakMap;function t(o,a){return a===Zl?o.mapping=ks:a===Jl&&(o.mapping=Hs),o}function i(o){if(o&&o.isTexture){let a=o.mapping;if(a===Zl||a===Jl)if(e.has(o)){let l=e.get(o).texture;return t(l,o.mapping)}else{let l=o.image;if(l&&l.height>0){let c=new ic(l.height/2);return c.fromEquirectangularTexture(n,o),e.set(o,c),o.addEventListener("dispose",s),t(c.texture,o.mapping)}else return null}}return o}function s(o){let a=o.target;a.removeEventListener("dispose",s);let l=e.get(a);l!==void 0&&(e.delete(a),l.dispose())}function r(){e=new WeakMap}return{get:i,dispose:r}}var Xs=class extends ra{constructor(e=-1,t=1,i=1,s=-1,r=.1,o=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=i,this.bottom=s,this.near=r,this.far=o,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,i,s,r,o){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),i=(this.right+this.left)/2,s=(this.top+this.bottom)/2,r=i-e,o=i+e,a=s+t,l=s-t;if(this.view!==null&&this.view.enabled){let c=(this.right-this.left)/this.view.fullWidth/this.zoom,h=(this.top-this.bottom)/this.view.fullHeight/this.zoom;r+=c*this.view.offsetX,o=r+c*this.view.width,a-=h*this.view.offsetY,l=a-h*this.view.height}this.projectionMatrix.makeOrthographic(r,o,a,l,this.near,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}},Ns=4,ku=[.125,.215,.35,.446,.526,.582],$i=20,Ul=new Xs,Hu=new xe,Nl=null,Ol=0,Fl=0,Zi=(1+Math.sqrt(5))/2,Ps=1/Zi,Vu=[new b(1,1,1),new b(-1,1,1),new b(1,1,-1),new b(-1,1,-1),new b(0,Zi,Ps),new b(0,Zi,-Ps),new b(Ps,0,Zi),new b(-Ps,0,Zi),new b(Zi,Ps,0),new b(-Zi,Ps,0)],qs=class{constructor(e){this._renderer=e,this._pingPongRenderTarget=null,this._lodMax=0,this._cubeSize=0,this._lodPlanes=[],this._sizeLods=[],this._sigmas=[],this._blurMaterial=null,this._cubemapMaterial=null,this._equirectMaterial=null,this._compileMaterial(this._blurMaterial)}fromScene(e,t=0,i=.1,s=100){Nl=this._renderer.getRenderTarget(),Ol=this._renderer.getActiveCubeFace(),Fl=this._renderer.getActiveMipmapLevel(),this._setSize(256);let r=this._allocateTargets();return r.depthBuffer=!0,this._sceneToCubeUV(e,i,s,r),t>0&&this._blur(r,0,0,t),this._applyPMREM(r),this._cleanup(r),r}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=Xu(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=Wu(),this._compileMaterial(this._equirectMaterial))}dispose(){this._dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose()}_setSize(e){this._lodMax=Math.floor(Math.log2(e)),this._cubeSize=Math.pow(2,this._lodMax)}_dispose(){this._blurMaterial!==null&&this._blurMaterial.dispose(),this._pingPongRenderTarget!==null&&this._pingPongRenderTarget.dispose();for(let e=0;e<this._lodPlanes.length;e++)this._lodPlanes[e].dispose()}_cleanup(e){this._renderer.setRenderTarget(Nl,Ol,Fl),e.scissorTest=!1,No(e,0,0,e.width,e.height)}_fromTexture(e,t){e.mapping===ks||e.mapping===Hs?this._setSize(e.image.length===0?16:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4),Nl=this._renderer.getRenderTarget(),Ol=this._renderer.getActiveCubeFace(),Fl=this._renderer.getActiveMipmapLevel();let i=t||this._allocateTargets();return this._textureToCubeUV(e,i),this._applyPMREM(i),this._cleanup(i),i}_allocateTargets(){let e=3*Math.max(this._cubeSize,112),t=4*this._cubeSize,i={magFilter:wn,minFilter:wn,generateMipmaps:!1,type:yn,format:Fn,colorSpace:ci,depthBuffer:!1},s=Gu(e,t,i);if(this._pingPongRenderTarget===null||this._pingPongRenderTarget.width!==e||this._pingPongRenderTarget.height!==t){this._pingPongRenderTarget!==null&&this._dispose(),this._pingPongRenderTarget=Gu(e,t,i);let{_lodMax:r}=this;({sizeLods:this._sizeLods,lodPlanes:this._lodPlanes,sigmas:this._sigmas}=c_(r)),this._blurMaterial=h_(r,e,t)}return s}_compileMaterial(e){let t=new st(this._lodPlanes[0],e);this._renderer.compile(t,Ul)}_sceneToCubeUV(e,t,i,s){let a=new $t(90,1,t,i),l=[1,-1,1,1,1,1],c=[1,1,1,-1,-1,-1],h=this._renderer,d=h.autoClear,u=h.toneMapping;h.getClearColor(Hu),h.toneMapping=Ri,h.autoClear=!1;let f=new Vt({name:"PMREM.Background",side:Nt,depthWrite:!1,depthTest:!1}),g=new st(new zn,f),v=!1,m=e.background;m?m.isColor&&(f.color.copy(m),e.background=null,v=!0):(f.color.copy(Hu),v=!0);for(let p=0;p<6;p++){let x=p%3;x===0?(a.up.set(0,l[p],0),a.lookAt(c[p],0,0)):x===1?(a.up.set(0,0,l[p]),a.lookAt(0,c[p],0)):(a.up.set(0,l[p],0),a.lookAt(0,0,c[p]));let _=this._cubeSize;No(s,x*_,p>2?_:0,_,_),h.setRenderTarget(s),v&&h.render(g,a),h.render(e,a)}g.geometry.dispose(),g.material.dispose(),h.toneMapping=u,h.autoClear=d,e.background=m}_textureToCubeUV(e,t){let i=this._renderer,s=e.mapping===ks||e.mapping===Hs;s?(this._cubemapMaterial===null&&(this._cubemapMaterial=Xu()),this._cubemapMaterial.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):this._equirectMaterial===null&&(this._equirectMaterial=Wu());let r=s?this._cubemapMaterial:this._equirectMaterial,o=new st(this._lodPlanes[0],r),a=r.uniforms;a.envMap.value=e;let l=this._cubeSize;No(t,0,0,3*l,2*l),i.setRenderTarget(t),i.render(o,Ul)}_applyPMREM(e){let t=this._renderer,i=t.autoClear;t.autoClear=!1;for(let s=1;s<this._lodPlanes.length;s++){let r=Math.sqrt(this._sigmas[s]*this._sigmas[s]-this._sigmas[s-1]*this._sigmas[s-1]),o=Vu[(s-1)%Vu.length];this._blur(e,s-1,s,r,o)}t.autoClear=i}_blur(e,t,i,s,r){let o=this._pingPongRenderTarget;this._halfBlur(e,o,t,i,s,"latitudinal",r),this._halfBlur(o,e,i,i,s,"longitudinal",r)}_halfBlur(e,t,i,s,r,o,a){let l=this._renderer,c=this._blurMaterial;o!=="latitudinal"&&o!=="longitudinal"&&console.error("blur direction must be either latitudinal or longitudinal!");let h=3,d=new st(this._lodPlanes[s],c),u=c.uniforms,f=this._sizeLods[i]-1,g=isFinite(r)?Math.PI/(2*f):2*Math.PI/(2*$i-1),v=r/g,m=isFinite(r)?1+Math.floor(h*v):$i;m>$i&&console.warn(`sigmaRadians, ${r}, is too large and will clip, as it requested ${m} samples when the maximum is set to ${$i}`);let p=[],x=0;for(let R=0;R<$i;++R){let I=R/v,y=Math.exp(-I*I/2);p.push(y),R===0?x+=y:R<m&&(x+=2*y)}for(let R=0;R<p.length;R++)p[R]=p[R]/x;u.envMap.value=e.texture,u.samples.value=m,u.weights.value=p,u.latitudinal.value=o==="latitudinal",a&&(u.poleAxis.value=a);let{_lodMax:_}=this;u.dTheta.value=g,u.mipInt.value=_-i;let S=this._sizeLods[s],C=3*S*(s>_-Ns?s-_+Ns:0),A=4*(this._cubeSize-S);No(t,C,A,3*S,2*S),l.setRenderTarget(t),l.render(d,Ul)}};function c_(n){let e=[],t=[],i=[],s=n,r=n-Ns+1+ku.length;for(let o=0;o<r;o++){let a=Math.pow(2,s);t.push(a);let l=1/a;o>n-Ns?l=ku[o-n+Ns-1]:o===0&&(l=0),i.push(l);let c=1/(a-2),h=-c,d=1+c,u=[h,h,d,h,d,d,h,h,d,d,h,d],f=6,g=6,v=3,m=2,p=1,x=new Float32Array(v*g*f),_=new Float32Array(m*g*f),S=new Float32Array(p*g*f);for(let A=0;A<f;A++){let R=A%3*2/3-1,I=A>2?0:-1,y=[R,I,0,R+2/3,I,0,R+2/3,I+1,0,R,I,0,R+2/3,I+1,0,R,I+1,0];x.set(y,v*g*A),_.set(u,m*g*A);let M=[A,A,A,A,A,A];S.set(M,p*g*A)}let C=new bt;C.setAttribute("position",new _n(x,v)),C.setAttribute("uv",new _n(_,m)),C.setAttribute("faceIndex",new _n(S,p)),e.push(C),s>Ns&&s--}return{lodPlanes:e,sizeLods:t,sigmas:i}}function Gu(n,e,t){let i=new Xt(n,e,t);return i.texture.mapping=Ea,i.texture.name="PMREM.cubeUv",i.scissorTest=!0,i}function No(n,e,t,i,s){n.viewport.set(e,t,i,s),n.scissor.set(e,t,i,s)}function h_(n,e,t){let i=new Float32Array($i),s=new b(0,1,0);return new Dt({name:"SphericalGaussianBlur",defines:{n:$i,CUBEUV_TEXEL_WIDTH:1/e,CUBEUV_TEXEL_HEIGHT:1/t,CUBEUV_MAX_MIP:`${n}.0`},uniforms:{envMap:{value:null},samples:{value:1},weights:{value:i},latitudinal:{value:!1},dTheta:{value:0},mipInt:{value:0},poleAxis:{value:s}},vertexShader:Xc(),fragmentShader:`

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
		`,blending:qn,depthTest:!1,depthWrite:!1})}function Wu(){return new Dt({name:"EquirectangularToCubeUV",uniforms:{envMap:{value:null}},vertexShader:Xc(),fragmentShader:`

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
		`,blending:qn,depthTest:!1,depthWrite:!1})}function Xu(){return new Dt({name:"CubemapToCubeUV",uniforms:{envMap:{value:null},flipEnvMap:{value:-1}},vertexShader:Xc(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			uniform float flipEnvMap;

			varying vec3 vOutputDirection;

			uniform samplerCube envMap;

			void main() {

				gl_FragColor = textureCube( envMap, vec3( flipEnvMap * vOutputDirection.x, vOutputDirection.yz ) );

			}
		`,blending:qn,depthTest:!1,depthWrite:!1})}function Xc(){return`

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
	`}function u_(n){let e=new WeakMap,t=null;function i(a){if(a&&a.isTexture){let l=a.mapping,c=l===Zl||l===Jl,h=l===ks||l===Hs;if(c||h)if(a.isRenderTargetTexture&&a.needsPMREMUpdate===!0){a.needsPMREMUpdate=!1;let d=e.get(a);return t===null&&(t=new qs(n)),d=c?t.fromEquirectangular(a,d):t.fromCubemap(a,d),e.set(a,d),d.texture}else{if(e.has(a))return e.get(a).texture;{let d=a.image;if(c&&d&&d.height>0||h&&d&&s(d)){t===null&&(t=new qs(n));let u=c?t.fromEquirectangular(a):t.fromCubemap(a);return e.set(a,u),a.addEventListener("dispose",r),u.texture}else return null}}}return a}function s(a){let l=0,c=6;for(let h=0;h<c;h++)a[h]!==void 0&&l++;return l===c}function r(a){let l=a.target;l.removeEventListener("dispose",r);let c=e.get(l);c!==void 0&&(e.delete(l),c.dispose())}function o(){e=new WeakMap,t!==null&&(t.dispose(),t=null)}return{get:i,dispose:o}}function d_(n){let e={};function t(i){if(e[i]!==void 0)return e[i];let s;switch(i){case"WEBGL_depth_texture":s=n.getExtension("WEBGL_depth_texture")||n.getExtension("MOZ_WEBGL_depth_texture")||n.getExtension("WEBKIT_WEBGL_depth_texture");break;case"EXT_texture_filter_anisotropic":s=n.getExtension("EXT_texture_filter_anisotropic")||n.getExtension("MOZ_EXT_texture_filter_anisotropic")||n.getExtension("WEBKIT_EXT_texture_filter_anisotropic");break;case"WEBGL_compressed_texture_s3tc":s=n.getExtension("WEBGL_compressed_texture_s3tc")||n.getExtension("MOZ_WEBGL_compressed_texture_s3tc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_s3tc");break;case"WEBGL_compressed_texture_pvrtc":s=n.getExtension("WEBGL_compressed_texture_pvrtc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_pvrtc");break;default:s=n.getExtension(i)}return e[i]=s,s}return{has:function(i){return t(i)!==null},init:function(i){i.isWebGL2?(t("EXT_color_buffer_float"),t("WEBGL_clip_cull_distance")):(t("WEBGL_depth_texture"),t("OES_texture_float"),t("OES_texture_half_float"),t("OES_texture_half_float_linear"),t("OES_standard_derivatives"),t("OES_element_index_uint"),t("OES_vertex_array_object"),t("ANGLE_instanced_arrays")),t("OES_texture_float_linear"),t("EXT_color_buffer_half_float"),t("WEBGL_multisampled_render_to_texture")},get:function(i){let s=t(i);return s===null&&console.warn("THREE.WebGLRenderer: "+i+" extension not supported."),s}}}function f_(n,e,t,i){let s={},r=new WeakMap;function o(d){let u=d.target;u.index!==null&&e.remove(u.index);for(let g in u.attributes)e.remove(u.attributes[g]);for(let g in u.morphAttributes){let v=u.morphAttributes[g];for(let m=0,p=v.length;m<p;m++)e.remove(v[m])}u.removeEventListener("dispose",o),delete s[u.id];let f=r.get(u);f&&(e.remove(f),r.delete(u)),i.releaseStatesOfGeometry(u),u.isInstancedBufferGeometry===!0&&delete u._maxInstanceCount,t.memory.geometries--}function a(d,u){return s[u.id]===!0||(u.addEventListener("dispose",o),s[u.id]=!0,t.memory.geometries++),u}function l(d){let u=d.attributes;for(let g in u)e.update(u[g],n.ARRAY_BUFFER);let f=d.morphAttributes;for(let g in f){let v=f[g];for(let m=0,p=v.length;m<p;m++)e.update(v[m],n.ARRAY_BUFFER)}}function c(d){let u=[],f=d.index,g=d.attributes.position,v=0;if(f!==null){let x=f.array;v=f.version;for(let _=0,S=x.length;_<S;_+=3){let C=x[_+0],A=x[_+1],R=x[_+2];u.push(C,A,A,R,R,C)}}else if(g!==void 0){let x=g.array;v=g.version;for(let _=0,S=x.length/3-1;_<S;_+=3){let C=_+0,A=_+1,R=_+2;u.push(C,A,A,R,R,C)}}else return;let m=new(Ud(u)?sa:ia)(u,1);m.version=v;let p=r.get(d);p&&e.remove(p),r.set(d,m)}function h(d){let u=r.get(d);if(u){let f=d.index;f!==null&&u.version<f.version&&c(d)}else c(d);return r.get(d)}return{get:a,update:l,getWireframeAttribute:h}}function p_(n,e,t,i){let s=i.isWebGL2,r;function o(f){r=f}let a,l;function c(f){a=f.type,l=f.bytesPerElement}function h(f,g){n.drawElements(r,g,a,f*l),t.update(g,r,1)}function d(f,g,v){if(v===0)return;let m,p;if(s)m=n,p="drawElementsInstanced";else if(m=e.get("ANGLE_instanced_arrays"),p="drawElementsInstancedANGLE",m===null){console.error("THREE.WebGLIndexedBufferRenderer: using THREE.InstancedBufferGeometry but hardware does not support extension ANGLE_instanced_arrays.");return}m[p](r,g,a,f*l,v),t.update(g,r,v)}function u(f,g,v){if(v===0)return;let m=e.get("WEBGL_multi_draw");if(m===null)for(let p=0;p<v;p++)this.render(f[p]/l,g[p]);else{m.multiDrawElementsWEBGL(r,g,0,a,f,0,v);let p=0;for(let x=0;x<v;x++)p+=g[x];t.update(p,r,1)}}this.setMode=o,this.setIndex=c,this.render=h,this.renderInstances=d,this.renderMultiDraw=u}function m_(n){let e={geometries:0,textures:0},t={frame:0,calls:0,triangles:0,points:0,lines:0};function i(r,o,a){switch(t.calls++,o){case n.TRIANGLES:t.triangles+=a*(r/3);break;case n.LINES:t.lines+=a*(r/2);break;case n.LINE_STRIP:t.lines+=a*(r-1);break;case n.LINE_LOOP:t.lines+=a*r;break;case n.POINTS:t.points+=a*r;break;default:console.error("THREE.WebGLInfo: Unknown draw mode:",o);break}}function s(){t.calls=0,t.triangles=0,t.points=0,t.lines=0}return{memory:e,render:t,programs:null,autoReset:!0,reset:s,update:i}}function g_(n,e){return n[0]-e[0]}function __(n,e){return Math.abs(e[1])-Math.abs(n[1])}function y_(n,e,t){let i={},s=new Float32Array(8),r=new WeakMap,o=new Mt,a=[];for(let c=0;c<8;c++)a[c]=[c,0];function l(c,h,d){let u=c.morphTargetInfluences;if(e.isWebGL2===!0){let f=h.morphAttributes.position||h.morphAttributes.normal||h.morphAttributes.color,g=f!==void 0?f.length:0,v=r.get(h);if(v===void 0||v.count!==g){let N=function(){F.dispose(),r.delete(h),h.removeEventListener("dispose",N)};v!==void 0&&v.texture.dispose();let x=h.morphAttributes.position!==void 0,_=h.morphAttributes.normal!==void 0,S=h.morphAttributes.color!==void 0,C=h.morphAttributes.position||[],A=h.morphAttributes.normal||[],R=h.morphAttributes.color||[],I=0;x===!0&&(I=1),_===!0&&(I=2),S===!0&&(I=3);let y=h.attributes.position.count*I,M=1;y>e.maxTextureSize&&(M=Math.ceil(y/e.maxTextureSize),y=e.maxTextureSize);let D=new Float32Array(y*M*4*g),F=new ta(D,y,M,g);F.type=Ti,F.needsUpdate=!0;let Z=I*4;for(let B=0;B<g;B++){let W=C[B],Q=A[B],j=R[B],J=y*M*4*B;for(let re=0;re<W.count;re++){let ae=re*Z;x===!0&&(o.fromBufferAttribute(W,re),D[J+ae+0]=o.x,D[J+ae+1]=o.y,D[J+ae+2]=o.z,D[J+ae+3]=0),_===!0&&(o.fromBufferAttribute(Q,re),D[J+ae+4]=o.x,D[J+ae+5]=o.y,D[J+ae+6]=o.z,D[J+ae+7]=0),S===!0&&(o.fromBufferAttribute(j,re),D[J+ae+8]=o.x,D[J+ae+9]=o.y,D[J+ae+10]=o.z,D[J+ae+11]=j.itemSize===4?o.w:1)}}v={count:g,texture:F,size:new Y(y,M)},r.set(h,v),h.addEventListener("dispose",N)}let m=0;for(let x=0;x<u.length;x++)m+=u[x];let p=h.morphTargetsRelative?1:1-m;d.getUniforms().setValue(n,"morphTargetBaseInfluence",p),d.getUniforms().setValue(n,"morphTargetInfluences",u),d.getUniforms().setValue(n,"morphTargetsTexture",v.texture,t),d.getUniforms().setValue(n,"morphTargetsTextureSize",v.size)}else{let f=u===void 0?0:u.length,g=i[h.id];if(g===void 0||g.length!==f){g=[];for(let _=0;_<f;_++)g[_]=[_,0];i[h.id]=g}for(let _=0;_<f;_++){let S=g[_];S[0]=_,S[1]=u[_]}g.sort(__);for(let _=0;_<8;_++)_<f&&g[_][1]?(a[_][0]=g[_][0],a[_][1]=g[_][1]):(a[_][0]=Number.MAX_SAFE_INTEGER,a[_][1]=0);a.sort(g_);let v=h.morphAttributes.position,m=h.morphAttributes.normal,p=0;for(let _=0;_<8;_++){let S=a[_],C=S[0],A=S[1];C!==Number.MAX_SAFE_INTEGER&&A?(v&&h.getAttribute("morphTarget"+_)!==v[C]&&h.setAttribute("morphTarget"+_,v[C]),m&&h.getAttribute("morphNormal"+_)!==m[C]&&h.setAttribute("morphNormal"+_,m[C]),s[_]=A,p+=A):(v&&h.hasAttribute("morphTarget"+_)===!0&&h.deleteAttribute("morphTarget"+_),m&&h.hasAttribute("morphNormal"+_)===!0&&h.deleteAttribute("morphNormal"+_),s[_]=0)}let x=h.morphTargetsRelative?1:1-p;d.getUniforms().setValue(n,"morphTargetBaseInfluence",x),d.getUniforms().setValue(n,"morphTargetInfluences",s)}}return{update:l}}function v_(n,e,t,i){let s=new WeakMap;function r(l){let c=i.render.frame,h=l.geometry,d=e.get(l,h);if(s.get(d)!==c&&(e.update(d),s.set(d,c)),l.isInstancedMesh&&(l.hasEventListener("dispose",a)===!1&&l.addEventListener("dispose",a),s.get(l)!==c&&(t.update(l.instanceMatrix,n.ARRAY_BUFFER),l.instanceColor!==null&&t.update(l.instanceColor,n.ARRAY_BUFFER),s.set(l,c))),l.isSkinnedMesh){let u=l.skeleton;s.get(u)!==c&&(u.update(),s.set(u,c))}return d}function o(){s=new WeakMap}function a(l){let c=l.target;c.removeEventListener("dispose",a),t.remove(c.instanceMatrix),c.instanceColor!==null&&t.remove(c.instanceColor)}return{update:r,dispose:o}}var aa=class extends An{constructor(e,t,i,s,r,o,a,l,c,h){if(h=h!==void 0?h:Qi,h!==Qi&&h!==Vs)throw new Error("DepthTexture format must be either THREE.DepthFormat or THREE.DepthStencilFormat");i===void 0&&h===Qi&&(i=Si),i===void 0&&h===Vs&&(i=ji),super(null,s,r,o,a,l,h,i,c),this.isDepthTexture=!0,this.image={width:e,height:t},this.magFilter=a!==void 0?a:rn,this.minFilter=l!==void 0?l:rn,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.compareFunction=e.compareFunction,this}toJSON(e){let t=super.toJSON(e);return this.compareFunction!==null&&(t.compareFunction=this.compareFunction),t}},zd=new An,Bd=new aa(1,1);Bd.compareFunction=Dd;var kd=new ta,Hd=new tc,Vd=new oa,qu=[],Yu=[],Zu=new Float32Array(16),Ju=new Float32Array(9),$u=new Float32Array(4);function tr(n,e,t){let i=n[0];if(i<=0||i>0)return n;let s=e*t,r=qu[s];if(r===void 0&&(r=new Float32Array(s),qu[s]=r),e!==0){i.toArray(r,0);for(let o=1,a=0;o!==e;++o)a+=t,n[o].toArray(r,a)}return r}function Ot(n,e){if(n.length!==e.length)return!1;for(let t=0,i=n.length;t<i;t++)if(n[t]!==e[t])return!1;return!0}function Ft(n,e){for(let t=0,i=e.length;t<i;t++)n[t]=e[t]}function wa(n,e){let t=Yu[e];t===void 0&&(t=new Int32Array(e),Yu[e]=t);for(let i=0;i!==e;++i)t[i]=n.allocateTextureUnit();return t}function x_(n,e){let t=this.cache;t[0]!==e&&(n.uniform1f(this.addr,e),t[0]=e)}function M_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2f(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Ot(t,e))return;n.uniform2fv(this.addr,e),Ft(t,e)}}function b_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3f(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else if(e.r!==void 0)(t[0]!==e.r||t[1]!==e.g||t[2]!==e.b)&&(n.uniform3f(this.addr,e.r,e.g,e.b),t[0]=e.r,t[1]=e.g,t[2]=e.b);else{if(Ot(t,e))return;n.uniform3fv(this.addr,e),Ft(t,e)}}function E_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4f(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Ot(t,e))return;n.uniform4fv(this.addr,e),Ft(t,e)}}function S_(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Ot(t,e))return;n.uniformMatrix2fv(this.addr,!1,e),Ft(t,e)}else{if(Ot(t,i))return;$u.set(i),n.uniformMatrix2fv(this.addr,!1,$u),Ft(t,i)}}function T_(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Ot(t,e))return;n.uniformMatrix3fv(this.addr,!1,e),Ft(t,e)}else{if(Ot(t,i))return;Ju.set(i),n.uniformMatrix3fv(this.addr,!1,Ju),Ft(t,i)}}function w_(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Ot(t,e))return;n.uniformMatrix4fv(this.addr,!1,e),Ft(t,e)}else{if(Ot(t,i))return;Zu.set(i),n.uniformMatrix4fv(this.addr,!1,Zu),Ft(t,i)}}function A_(n,e){let t=this.cache;t[0]!==e&&(n.uniform1i(this.addr,e),t[0]=e)}function R_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2i(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Ot(t,e))return;n.uniform2iv(this.addr,e),Ft(t,e)}}function C_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3i(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Ot(t,e))return;n.uniform3iv(this.addr,e),Ft(t,e)}}function P_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4i(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Ot(t,e))return;n.uniform4iv(this.addr,e),Ft(t,e)}}function I_(n,e){let t=this.cache;t[0]!==e&&(n.uniform1ui(this.addr,e),t[0]=e)}function L_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2ui(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Ot(t,e))return;n.uniform2uiv(this.addr,e),Ft(t,e)}}function D_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3ui(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Ot(t,e))return;n.uniform3uiv(this.addr,e),Ft(t,e)}}function U_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4ui(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Ot(t,e))return;n.uniform4uiv(this.addr,e),Ft(t,e)}}function N_(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s);let r=this.type===n.SAMPLER_2D_SHADOW?Bd:zd;t.setTexture2D(e||r,s)}function O_(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture3D(e||Hd,s)}function F_(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTextureCube(e||Vd,s)}function z_(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture2DArray(e||kd,s)}function B_(n){switch(n){case 5126:return x_;case 35664:return M_;case 35665:return b_;case 35666:return E_;case 35674:return S_;case 35675:return T_;case 35676:return w_;case 5124:case 35670:return A_;case 35667:case 35671:return R_;case 35668:case 35672:return C_;case 35669:case 35673:return P_;case 5125:return I_;case 36294:return L_;case 36295:return D_;case 36296:return U_;case 35678:case 36198:case 36298:case 36306:case 35682:return N_;case 35679:case 36299:case 36307:return O_;case 35680:case 36300:case 36308:case 36293:return F_;case 36289:case 36303:case 36311:case 36292:return z_}}function k_(n,e){n.uniform1fv(this.addr,e)}function H_(n,e){let t=tr(e,this.size,2);n.uniform2fv(this.addr,t)}function V_(n,e){let t=tr(e,this.size,3);n.uniform3fv(this.addr,t)}function G_(n,e){let t=tr(e,this.size,4);n.uniform4fv(this.addr,t)}function W_(n,e){let t=tr(e,this.size,4);n.uniformMatrix2fv(this.addr,!1,t)}function X_(n,e){let t=tr(e,this.size,9);n.uniformMatrix3fv(this.addr,!1,t)}function q_(n,e){let t=tr(e,this.size,16);n.uniformMatrix4fv(this.addr,!1,t)}function Y_(n,e){n.uniform1iv(this.addr,e)}function Z_(n,e){n.uniform2iv(this.addr,e)}function J_(n,e){n.uniform3iv(this.addr,e)}function $_(n,e){n.uniform4iv(this.addr,e)}function K_(n,e){n.uniform1uiv(this.addr,e)}function j_(n,e){n.uniform2uiv(this.addr,e)}function Q_(n,e){n.uniform3uiv(this.addr,e)}function ey(n,e){n.uniform4uiv(this.addr,e)}function ty(n,e,t){let i=this.cache,s=e.length,r=wa(t,s);Ot(i,r)||(n.uniform1iv(this.addr,r),Ft(i,r));for(let o=0;o!==s;++o)t.setTexture2D(e[o]||zd,r[o])}function ny(n,e,t){let i=this.cache,s=e.length,r=wa(t,s);Ot(i,r)||(n.uniform1iv(this.addr,r),Ft(i,r));for(let o=0;o!==s;++o)t.setTexture3D(e[o]||Hd,r[o])}function iy(n,e,t){let i=this.cache,s=e.length,r=wa(t,s);Ot(i,r)||(n.uniform1iv(this.addr,r),Ft(i,r));for(let o=0;o!==s;++o)t.setTextureCube(e[o]||Vd,r[o])}function sy(n,e,t){let i=this.cache,s=e.length,r=wa(t,s);Ot(i,r)||(n.uniform1iv(this.addr,r),Ft(i,r));for(let o=0;o!==s;++o)t.setTexture2DArray(e[o]||kd,r[o])}function ry(n){switch(n){case 5126:return k_;case 35664:return H_;case 35665:return V_;case 35666:return G_;case 35674:return W_;case 35675:return X_;case 35676:return q_;case 5124:case 35670:return Y_;case 35667:case 35671:return Z_;case 35668:case 35672:return J_;case 35669:case 35673:return $_;case 5125:return K_;case 36294:return j_;case 36295:return Q_;case 36296:return ey;case 35678:case 36198:case 36298:case 36306:case 35682:return ty;case 35679:case 36299:case 36307:return ny;case 35680:case 36300:case 36308:case 36293:return iy;case 36289:case 36303:case 36311:case 36292:return sy}}var sc=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.setValue=B_(t.type)}},rc=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=ry(t.type)}},oc=class{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,i){let s=this.seq;for(let r=0,o=s.length;r!==o;++r){let a=s[r];a.setValue(e,t[a.id],i)}}},zl=/(\w+)(\])?(\[|\.)?/g;function Ku(n,e){n.seq.push(e),n.map[e.id]=e}function oy(n,e,t){let i=n.name,s=i.length;for(zl.lastIndex=0;;){let r=zl.exec(i),o=zl.lastIndex,a=r[1],l=r[2]==="]",c=r[3];if(l&&(a=a|0),c===void 0||c==="["&&o+2===s){Ku(t,c===void 0?new sc(a,n,e):new rc(a,n,e));break}else{let d=t.map[a];d===void 0&&(d=new oc(a),Ku(t,d)),t=d}}}var Bs=class{constructor(e,t){this.seq=[],this.map={};let i=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let s=0;s<i;++s){let r=e.getActiveUniform(t,s),o=e.getUniformLocation(t,r.name);oy(r,o,this)}}setValue(e,t,i,s){let r=this.map[t];r!==void 0&&r.setValue(e,i,s)}setOptional(e,t,i){let s=t[i];s!==void 0&&this.setValue(e,i,s)}static upload(e,t,i,s){for(let r=0,o=t.length;r!==o;++r){let a=t[r],l=i[a.id];l.needsUpdate!==!1&&a.setValue(e,l.value,s)}}static seqWithValue(e,t){let i=[];for(let s=0,r=e.length;s!==r;++s){let o=e[s];o.id in t&&i.push(o)}return i}};function ju(n,e,t){let i=n.createShader(e);return n.shaderSource(i,t),n.compileShader(i),i}var ay=37297,ly=0;function cy(n,e){let t=n.split(`
`),i=[],s=Math.max(e-6,0),r=Math.min(e+6,t.length);for(let o=s;o<r;o++){let a=o+1;i.push(`${a===e?">":" "} ${a}: ${t[o]}`)}return i.join(`
`)}function hy(n){let e=ht.getPrimaries(ht.workingColorSpace),t=ht.getPrimaries(n),i;switch(e===t?i="":e===Jo&&t===Zo?i="LinearDisplayP3ToLinearSRGB":e===Zo&&t===Jo&&(i="LinearSRGBToLinearDisplayP3"),n){case ci:case Sa:return[i,"LinearTransferOETF"];case At:case Gc:return[i,"sRGBTransferOETF"];default:return console.warn("THREE.WebGLProgram: Unsupported color space:",n),[i,"LinearTransferOETF"]}}function Qu(n,e,t){let i=n.getShaderParameter(e,n.COMPILE_STATUS),s=n.getShaderInfoLog(e).trim();if(i&&s==="")return"";let r=/ERROR: 0:(\d+)/.exec(s);if(r){let o=parseInt(r[1]);return t.toUpperCase()+`

`+s+`

`+cy(n.getShaderSource(e),o)}else return s}function uy(n,e){let t=hy(e);return`vec4 ${n}( vec4 value ) { return ${t[0]}( ${t[1]}( value ) ); }`}function dy(n,e){let t;switch(e){case zc:t="Linear";break;case Bc:t="Reinhard";break;case kc:t="OptimizedCineon";break;case Wr:t="ACESFilmic";break;case Hc:t="AgX";break;case Ep:t="Custom";break;default:console.warn("THREE.WebGLProgram: Unsupported toneMapping:",e),t="Linear"}return"vec3 "+n+"( vec3 color ) { return "+t+"ToneMapping( color ); }"}function fy(n){return[n.extensionDerivatives||n.envMapCubeUVHeight||n.bumpMap||n.normalMapTangentSpace||n.clearcoatNormalMap||n.flatShading||n.shaderID==="physical"?"#extension GL_OES_standard_derivatives : enable":"",(n.extensionFragDepth||n.logarithmicDepthBuffer)&&n.rendererExtensionFragDepth?"#extension GL_EXT_frag_depth : enable":"",n.extensionDrawBuffers&&n.rendererExtensionDrawBuffers?"#extension GL_EXT_draw_buffers : require":"",(n.extensionShaderTextureLOD||n.envMap||n.transmission)&&n.rendererExtensionShaderTextureLod?"#extension GL_EXT_shader_texture_lod : enable":""].filter(Os).join(`
`)}function py(n){return[n.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":""].filter(Os).join(`
`)}function my(n){let e=[];for(let t in n){let i=n[t];i!==!1&&e.push("#define "+t+" "+i)}return e.join(`
`)}function gy(n,e){let t={},i=n.getProgramParameter(e,n.ACTIVE_ATTRIBUTES);for(let s=0;s<i;s++){let r=n.getActiveAttrib(e,s),o=r.name,a=1;r.type===n.FLOAT_MAT2&&(a=2),r.type===n.FLOAT_MAT3&&(a=3),r.type===n.FLOAT_MAT4&&(a=4),t[o]={type:r.type,location:n.getAttribLocation(e,o),locationSize:a}}return t}function Os(n){return n!==""}function ed(n,e){let t=e.numSpotLightShadows+e.numSpotLightMaps-e.numSpotLightShadowsWithMaps;return n.replace(/NUM_DIR_LIGHTS/g,e.numDirLights).replace(/NUM_SPOT_LIGHTS/g,e.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,e.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,t).replace(/NUM_RECT_AREA_LIGHTS/g,e.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,e.numPointLights).replace(/NUM_HEMI_LIGHTS/g,e.numHemiLights).replace(/NUM_DIR_LIGHT_SHADOWS/g,e.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,e.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,e.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,e.numPointLightShadows)}function td(n,e){return n.replace(/NUM_CLIPPING_PLANES/g,e.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,e.numClippingPlanes-e.numClipIntersection)}var _y=/^[ \t]*#include +<([\w\d./]+)>/gm;function ac(n){return n.replace(_y,vy)}var yy=new Map([["encodings_fragment","colorspace_fragment"],["encodings_pars_fragment","colorspace_pars_fragment"],["output_fragment","opaque_fragment"]]);function vy(n,e){let t=$e[e];if(t===void 0){let i=yy.get(e);if(i!==void 0)t=$e[i],console.warn('THREE.WebGLRenderer: Shader chunk "%s" has been deprecated. Use "%s" instead.',e,i);else throw new Error("Can not resolve #include <"+e+">")}return ac(t)}var xy=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function nd(n){return n.replace(xy,My)}function My(n,e,t,i){let s="";for(let r=parseInt(e);r<parseInt(t);r++)s+=i.replace(/\[\s*i\s*\]/g,"[ "+r+" ]").replace(/UNROLLED_LOOP_INDEX/g,r);return s}function id(n){let e="precision "+n.precision+` float;
precision `+n.precision+" int;";return n.precision==="highp"?e+=`
#define HIGH_PRECISION`:n.precision==="mediump"?e+=`
#define MEDIUM_PRECISION`:n.precision==="lowp"&&(e+=`
#define LOW_PRECISION`),e}function by(n){let e="SHADOWMAP_TYPE_BASIC";return n.shadowMapType===Md?e="SHADOWMAP_TYPE_PCF":n.shadowMapType===Fc?e="SHADOWMAP_TYPE_PCF_SOFT":n.shadowMapType===oi&&(e="SHADOWMAP_TYPE_VSM"),e}function Ey(n){let e="ENVMAP_TYPE_CUBE";if(n.envMap)switch(n.envMapMode){case ks:case Hs:e="ENVMAP_TYPE_CUBE";break;case Ea:e="ENVMAP_TYPE_CUBE_UV";break}return e}function Sy(n){let e="ENVMAP_MODE_REFLECTION";if(n.envMap)switch(n.envMapMode){case Hs:e="ENVMAP_MODE_REFRACTION";break}return e}function Ty(n){let e="ENVMAP_BLENDING_NONE";if(n.envMap)switch(n.combine){case bd:e="ENVMAP_BLENDING_MULTIPLY";break;case Mp:e="ENVMAP_BLENDING_MIX";break;case bp:e="ENVMAP_BLENDING_ADD";break}return e}function wy(n){let e=n.envMapCubeUVHeight;if(e===null)return null;let t=Math.log2(e)-2,i=1/e;return{texelWidth:1/(3*Math.max(Math.pow(2,t),7*16)),texelHeight:i,maxMip:t}}function Ay(n,e,t,i){let s=n.getContext(),r=t.defines,o=t.vertexShader,a=t.fragmentShader,l=by(t),c=Ey(t),h=Sy(t),d=Ty(t),u=wy(t),f=t.isWebGL2?"":fy(t),g=py(t),v=my(r),m=s.createProgram(),p,x,_=t.glslVersion?"#version "+t.glslVersion+`
`:"";t.isRawShaderMaterial?(p=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,v].filter(Os).join(`
`),p.length>0&&(p+=`
`),x=[f,"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,v].filter(Os).join(`
`),x.length>0&&(x+=`
`)):(p=[id(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,v,t.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",t.batching?"#define USE_BATCHING":"",t.instancing?"#define USE_INSTANCING":"",t.instancingColor?"#define USE_INSTANCING_COLOR":"",t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+h:"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.displacementMap?"#define USE_DISPLACEMENTMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.mapUv?"#define MAP_UV "+t.mapUv:"",t.alphaMapUv?"#define ALPHAMAP_UV "+t.alphaMapUv:"",t.lightMapUv?"#define LIGHTMAP_UV "+t.lightMapUv:"",t.aoMapUv?"#define AOMAP_UV "+t.aoMapUv:"",t.emissiveMapUv?"#define EMISSIVEMAP_UV "+t.emissiveMapUv:"",t.bumpMapUv?"#define BUMPMAP_UV "+t.bumpMapUv:"",t.normalMapUv?"#define NORMALMAP_UV "+t.normalMapUv:"",t.displacementMapUv?"#define DISPLACEMENTMAP_UV "+t.displacementMapUv:"",t.metalnessMapUv?"#define METALNESSMAP_UV "+t.metalnessMapUv:"",t.roughnessMapUv?"#define ROUGHNESSMAP_UV "+t.roughnessMapUv:"",t.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+t.anisotropyMapUv:"",t.clearcoatMapUv?"#define CLEARCOATMAP_UV "+t.clearcoatMapUv:"",t.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+t.clearcoatNormalMapUv:"",t.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+t.clearcoatRoughnessMapUv:"",t.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+t.iridescenceMapUv:"",t.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+t.iridescenceThicknessMapUv:"",t.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+t.sheenColorMapUv:"",t.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+t.sheenRoughnessMapUv:"",t.specularMapUv?"#define SPECULARMAP_UV "+t.specularMapUv:"",t.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+t.specularColorMapUv:"",t.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+t.specularIntensityMapUv:"",t.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+t.transmissionMapUv:"",t.thicknessMapUv?"#define THICKNESSMAP_UV "+t.thicknessMapUv:"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.flatShading?"#define FLAT_SHADED":"",t.skinning?"#define USE_SKINNING":"",t.morphTargets?"#define USE_MORPHTARGETS":"",t.morphNormals&&t.flatShading===!1?"#define USE_MORPHNORMALS":"",t.morphColors&&t.isWebGL2?"#define USE_MORPHCOLORS":"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_TEXTURE":"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_TEXTURE_STRIDE "+t.morphTextureStride:"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_COUNT "+t.morphTargetsCount:"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.sizeAttenuation?"#define USE_SIZEATTENUATION":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.useLegacyLights?"#define LEGACY_LIGHTS":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",t.logarithmicDepthBuffer&&t.rendererExtensionFragDepth?"#define USE_LOGDEPTHBUF_EXT":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#if ( defined( USE_MORPHTARGETS ) && ! defined( MORPHTARGETS_TEXTURE ) )","	attribute vec3 morphTarget0;","	attribute vec3 morphTarget1;","	attribute vec3 morphTarget2;","	attribute vec3 morphTarget3;","	#ifdef USE_MORPHNORMALS","		attribute vec3 morphNormal0;","		attribute vec3 morphNormal1;","		attribute vec3 morphNormal2;","		attribute vec3 morphNormal3;","	#else","		attribute vec3 morphTarget4;","		attribute vec3 morphTarget5;","		attribute vec3 morphTarget6;","		attribute vec3 morphTarget7;","	#endif","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(Os).join(`
`),x=[f,id(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,v,t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.matcap?"#define USE_MATCAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+c:"",t.envMap?"#define "+h:"",t.envMap?"#define "+d:"",u?"#define CUBEUV_TEXEL_WIDTH "+u.texelWidth:"",u?"#define CUBEUV_TEXEL_HEIGHT "+u.texelHeight:"",u?"#define CUBEUV_MAX_MIP "+u.maxMip+".0":"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoat?"#define USE_CLEARCOAT":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescence?"#define USE_IRIDESCENCE":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaTest?"#define USE_ALPHATEST":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.sheen?"#define USE_SHEEN":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors||t.instancingColor?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.gradientMap?"#define USE_GRADIENTMAP":"",t.flatShading?"#define FLAT_SHADED":"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.useLegacyLights?"#define LEGACY_LIGHTS":"",t.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",t.logarithmicDepthBuffer&&t.rendererExtensionFragDepth?"#define USE_LOGDEPTHBUF_EXT":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",t.toneMapping!==Ri?"#define TONE_MAPPING":"",t.toneMapping!==Ri?$e.tonemapping_pars_fragment:"",t.toneMapping!==Ri?dy("toneMapping",t.toneMapping):"",t.dithering?"#define DITHERING":"",t.opaque?"#define OPAQUE":"",$e.colorspace_pars_fragment,uy("linearToOutputTexel",t.outputColorSpace),t.useDepthPacking?"#define DEPTH_PACKING "+t.depthPacking:"",`
`].filter(Os).join(`
`)),o=ac(o),o=ed(o,t),o=td(o,t),a=ac(a),a=ed(a,t),a=td(a,t),o=nd(o),a=nd(a),t.isWebGL2&&t.isRawShaderMaterial!==!0&&(_=`#version 300 es
`,p=[g,"precision mediump sampler2DArray;","#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+p,x=["precision mediump sampler2DArray;","#define varying in",t.glslVersion===bu?"":"layout(location = 0) out highp vec4 pc_fragColor;",t.glslVersion===bu?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+x);let S=_+p+o,C=_+x+a,A=ju(s,s.VERTEX_SHADER,S),R=ju(s,s.FRAGMENT_SHADER,C);s.attachShader(m,A),s.attachShader(m,R),t.index0AttributeName!==void 0?s.bindAttribLocation(m,0,t.index0AttributeName):t.morphTargets===!0&&s.bindAttribLocation(m,0,"position"),s.linkProgram(m);function I(F){if(n.debug.checkShaderErrors){let Z=s.getProgramInfoLog(m).trim(),N=s.getShaderInfoLog(A).trim(),B=s.getShaderInfoLog(R).trim(),W=!0,Q=!0;if(s.getProgramParameter(m,s.LINK_STATUS)===!1)if(W=!1,typeof n.debug.onShaderError=="function")n.debug.onShaderError(s,m,A,R);else{let j=Qu(s,A,"vertex"),J=Qu(s,R,"fragment");console.error("THREE.WebGLProgram: Shader Error "+s.getError()+" - VALIDATE_STATUS "+s.getProgramParameter(m,s.VALIDATE_STATUS)+`

Program Info Log: `+Z+`
`+j+`
`+J)}else Z!==""?console.warn("THREE.WebGLProgram: Program Info Log:",Z):(N===""||B==="")&&(Q=!1);Q&&(F.diagnostics={runnable:W,programLog:Z,vertexShader:{log:N,prefix:p},fragmentShader:{log:B,prefix:x}})}s.deleteShader(A),s.deleteShader(R),y=new Bs(s,m),M=gy(s,m)}let y;this.getUniforms=function(){return y===void 0&&I(this),y};let M;this.getAttributes=function(){return M===void 0&&I(this),M};let D=t.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return D===!1&&(D=s.getProgramParameter(m,ay)),D},this.destroy=function(){i.releaseStatesOfProgram(this),s.deleteProgram(m),this.program=void 0},this.type=t.shaderType,this.name=t.shaderName,this.id=ly++,this.cacheKey=e,this.usedTimes=1,this.program=m,this.vertexShader=A,this.fragmentShader=R,this}var Ry=0,lc=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e){let t=e.vertexShader,i=e.fragmentShader,s=this._getShaderStage(t),r=this._getShaderStage(i),o=this._getShaderCacheForMaterial(e);return o.has(s)===!1&&(o.add(s),s.usedTimes++),o.has(r)===!1&&(o.add(r),r.usedTimes++),this}remove(e){let t=this.materialCache.get(e);for(let i of t)i.usedTimes--,i.usedTimes===0&&this.shaderCache.delete(i.code);return this.materialCache.delete(e),this}getVertexShaderID(e){return this._getShaderStage(e.vertexShader).id}getFragmentShaderID(e){return this._getShaderStage(e.fragmentShader).id}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){let t=this.materialCache,i=t.get(e);return i===void 0&&(i=new Set,t.set(e,i)),i}_getShaderStage(e){let t=this.shaderCache,i=t.get(e);return i===void 0&&(i=new cc(e),t.set(e,i)),i}},cc=class{constructor(e){this.id=Ry++,this.code=e,this.usedTimes=0}};function Cy(n,e,t,i,s,r,o){let a=new Lr,l=new lc,c=[],h=s.isWebGL2,d=s.logarithmicDepthBuffer,u=s.vertexTextures,f=s.precision,g={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distanceRGBA",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function v(y){return y===0?"uv":`uv${y}`}function m(y,M,D,F,Z){let N=F.fog,B=Z.geometry,W=y.isMeshStandardMaterial?F.environment:null,Q=(y.isMeshStandardMaterial?t:e).get(y.envMap||W),j=Q&&Q.mapping===Ea?Q.image.height:null,J=g[y.type];y.precision!==null&&(f=s.getMaxPrecision(y.precision),f!==y.precision&&console.warn("THREE.WebGLProgram.getParameters:",y.precision,"not supported, using",f,"instead."));let re=B.morphAttributes.position||B.morphAttributes.normal||B.morphAttributes.color,ae=re!==void 0?re.length:0,be=0;B.morphAttributes.position!==void 0&&(be=1),B.morphAttributes.normal!==void 0&&(be=2),B.morphAttributes.color!==void 0&&(be=3);let q,oe,Ee,Ie;if(J){let en=Wn[J];q=en.vertexShader,oe=en.fragmentShader}else q=y.vertexShader,oe=y.fragmentShader,l.update(y),Ee=l.getVertexShaderID(y),Ie=l.getFragmentShaderID(y);let Ae=n.getRenderTarget(),ke=Z.isInstancedMesh===!0,Ge=Z.isBatchedMesh===!0,Pe=!!y.map,We=!!y.matcap,U=!!Q,fe=!!y.aoMap,$=!!y.lightMap,ue=!!y.bumpMap,K=!!y.normalMap,Le=!!y.displacementMap,Se=!!y.emissiveMap,T=!!y.metalnessMap,E=!!y.roughnessMap,H=y.anisotropy>0,le=y.clearcoat>0,ne=y.iridescence>0,ee=y.sheen>0,Ce=y.transmission>0,Me=H&&!!y.anisotropyMap,Te=le&&!!y.clearcoatMap,Fe=le&&!!y.clearcoatNormalMap,qe=le&&!!y.clearcoatRoughnessMap,ie=ne&&!!y.iridescenceMap,et=ne&&!!y.iridescenceThicknessMap,L=ee&&!!y.sheenColorMap,se=ee&&!!y.sheenRoughnessMap,ye=!!y.specularMap,de=!!y.specularColorMap,De=!!y.specularIntensityMap,tt=Ce&&!!y.transmissionMap,ot=Ce&&!!y.thicknessMap,je=!!y.gradientMap,ge=!!y.alphaMap,O=y.alphaTest>0,pe=!!y.alphaHash,me=!!y.extensions,ze=!!B.attributes.uv1,Ue=!!B.attributes.uv2,at=!!B.attributes.uv3,lt=Ri;return y.toneMapped&&(Ae===null||Ae.isXRRenderTarget===!0)&&(lt=n.toneMapping),{isWebGL2:h,shaderID:J,shaderType:y.type,shaderName:y.name,vertexShader:q,fragmentShader:oe,defines:y.defines,customVertexShaderID:Ee,customFragmentShaderID:Ie,isRawShaderMaterial:y.isRawShaderMaterial===!0,glslVersion:y.glslVersion,precision:f,batching:Ge,instancing:ke,instancingColor:ke&&Z.instanceColor!==null,supportsVertexTextures:u,outputColorSpace:Ae===null?n.outputColorSpace:Ae.isXRRenderTarget===!0?Ae.texture.colorSpace:ci,map:Pe,matcap:We,envMap:U,envMapMode:U&&Q.mapping,envMapCubeUVHeight:j,aoMap:fe,lightMap:$,bumpMap:ue,normalMap:K,displacementMap:u&&Le,emissiveMap:Se,normalMapObjectSpace:K&&y.normalMapType===Np,normalMapTangentSpace:K&&y.normalMapType===Ld,metalnessMap:T,roughnessMap:E,anisotropy:H,anisotropyMap:Me,clearcoat:le,clearcoatMap:Te,clearcoatNormalMap:Fe,clearcoatRoughnessMap:qe,iridescence:ne,iridescenceMap:ie,iridescenceThicknessMap:et,sheen:ee,sheenColorMap:L,sheenRoughnessMap:se,specularMap:ye,specularColorMap:de,specularIntensityMap:De,transmission:Ce,transmissionMap:tt,thicknessMap:ot,gradientMap:je,opaque:y.transparent===!1&&y.blending===Ai,alphaMap:ge,alphaTest:O,alphaHash:pe,combine:y.combine,mapUv:Pe&&v(y.map.channel),aoMapUv:fe&&v(y.aoMap.channel),lightMapUv:$&&v(y.lightMap.channel),bumpMapUv:ue&&v(y.bumpMap.channel),normalMapUv:K&&v(y.normalMap.channel),displacementMapUv:Le&&v(y.displacementMap.channel),emissiveMapUv:Se&&v(y.emissiveMap.channel),metalnessMapUv:T&&v(y.metalnessMap.channel),roughnessMapUv:E&&v(y.roughnessMap.channel),anisotropyMapUv:Me&&v(y.anisotropyMap.channel),clearcoatMapUv:Te&&v(y.clearcoatMap.channel),clearcoatNormalMapUv:Fe&&v(y.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:qe&&v(y.clearcoatRoughnessMap.channel),iridescenceMapUv:ie&&v(y.iridescenceMap.channel),iridescenceThicknessMapUv:et&&v(y.iridescenceThicknessMap.channel),sheenColorMapUv:L&&v(y.sheenColorMap.channel),sheenRoughnessMapUv:se&&v(y.sheenRoughnessMap.channel),specularMapUv:ye&&v(y.specularMap.channel),specularColorMapUv:de&&v(y.specularColorMap.channel),specularIntensityMapUv:De&&v(y.specularIntensityMap.channel),transmissionMapUv:tt&&v(y.transmissionMap.channel),thicknessMapUv:ot&&v(y.thicknessMap.channel),alphaMapUv:ge&&v(y.alphaMap.channel),vertexTangents:!!B.attributes.tangent&&(K||H),vertexColors:y.vertexColors,vertexAlphas:y.vertexColors===!0&&!!B.attributes.color&&B.attributes.color.itemSize===4,vertexUv1s:ze,vertexUv2s:Ue,vertexUv3s:at,pointsUvs:Z.isPoints===!0&&!!B.attributes.uv&&(Pe||ge),fog:!!N,useFog:y.fog===!0,fogExp2:N&&N.isFogExp2,flatShading:y.flatShading===!0,sizeAttenuation:y.sizeAttenuation===!0,logarithmicDepthBuffer:d,skinning:Z.isSkinnedMesh===!0,morphTargets:B.morphAttributes.position!==void 0,morphNormals:B.morphAttributes.normal!==void 0,morphColors:B.morphAttributes.color!==void 0,morphTargetsCount:ae,morphTextureStride:be,numDirLights:M.directional.length,numPointLights:M.point.length,numSpotLights:M.spot.length,numSpotLightMaps:M.spotLightMap.length,numRectAreaLights:M.rectArea.length,numHemiLights:M.hemi.length,numDirLightShadows:M.directionalShadowMap.length,numPointLightShadows:M.pointShadowMap.length,numSpotLightShadows:M.spotShadowMap.length,numSpotLightShadowsWithMaps:M.numSpotLightShadowsWithMaps,numLightProbes:M.numLightProbes,numClippingPlanes:o.numPlanes,numClipIntersection:o.numIntersection,dithering:y.dithering,shadowMapEnabled:n.shadowMap.enabled&&D.length>0,shadowMapType:n.shadowMap.type,toneMapping:lt,useLegacyLights:n._useLegacyLights,decodeVideoTexture:Pe&&y.map.isVideoTexture===!0&&ht.getTransfer(y.map.colorSpace)===mt,premultipliedAlpha:y.premultipliedAlpha,doubleSided:y.side===Ut,flipSided:y.side===Nt,useDepthPacking:y.depthPacking>=0,depthPacking:y.depthPacking||0,index0AttributeName:y.index0AttributeName,extensionDerivatives:me&&y.extensions.derivatives===!0,extensionFragDepth:me&&y.extensions.fragDepth===!0,extensionDrawBuffers:me&&y.extensions.drawBuffers===!0,extensionShaderTextureLOD:me&&y.extensions.shaderTextureLOD===!0,extensionClipCullDistance:me&&y.extensions.clipCullDistance&&i.has("WEBGL_clip_cull_distance"),rendererExtensionFragDepth:h||i.has("EXT_frag_depth"),rendererExtensionDrawBuffers:h||i.has("WEBGL_draw_buffers"),rendererExtensionShaderTextureLod:h||i.has("EXT_shader_texture_lod"),rendererExtensionParallelShaderCompile:i.has("KHR_parallel_shader_compile"),customProgramCacheKey:y.customProgramCacheKey()}}function p(y){let M=[];if(y.shaderID?M.push(y.shaderID):(M.push(y.customVertexShaderID),M.push(y.customFragmentShaderID)),y.defines!==void 0)for(let D in y.defines)M.push(D),M.push(y.defines[D]);return y.isRawShaderMaterial===!1&&(x(M,y),_(M,y),M.push(n.outputColorSpace)),M.push(y.customProgramCacheKey),M.join()}function x(y,M){y.push(M.precision),y.push(M.outputColorSpace),y.push(M.envMapMode),y.push(M.envMapCubeUVHeight),y.push(M.mapUv),y.push(M.alphaMapUv),y.push(M.lightMapUv),y.push(M.aoMapUv),y.push(M.bumpMapUv),y.push(M.normalMapUv),y.push(M.displacementMapUv),y.push(M.emissiveMapUv),y.push(M.metalnessMapUv),y.push(M.roughnessMapUv),y.push(M.anisotropyMapUv),y.push(M.clearcoatMapUv),y.push(M.clearcoatNormalMapUv),y.push(M.clearcoatRoughnessMapUv),y.push(M.iridescenceMapUv),y.push(M.iridescenceThicknessMapUv),y.push(M.sheenColorMapUv),y.push(M.sheenRoughnessMapUv),y.push(M.specularMapUv),y.push(M.specularColorMapUv),y.push(M.specularIntensityMapUv),y.push(M.transmissionMapUv),y.push(M.thicknessMapUv),y.push(M.combine),y.push(M.fogExp2),y.push(M.sizeAttenuation),y.push(M.morphTargetsCount),y.push(M.morphAttributeCount),y.push(M.numDirLights),y.push(M.numPointLights),y.push(M.numSpotLights),y.push(M.numSpotLightMaps),y.push(M.numHemiLights),y.push(M.numRectAreaLights),y.push(M.numDirLightShadows),y.push(M.numPointLightShadows),y.push(M.numSpotLightShadows),y.push(M.numSpotLightShadowsWithMaps),y.push(M.numLightProbes),y.push(M.shadowMapType),y.push(M.toneMapping),y.push(M.numClippingPlanes),y.push(M.numClipIntersection),y.push(M.depthPacking)}function _(y,M){a.disableAll(),M.isWebGL2&&a.enable(0),M.supportsVertexTextures&&a.enable(1),M.instancing&&a.enable(2),M.instancingColor&&a.enable(3),M.matcap&&a.enable(4),M.envMap&&a.enable(5),M.normalMapObjectSpace&&a.enable(6),M.normalMapTangentSpace&&a.enable(7),M.clearcoat&&a.enable(8),M.iridescence&&a.enable(9),M.alphaTest&&a.enable(10),M.vertexColors&&a.enable(11),M.vertexAlphas&&a.enable(12),M.vertexUv1s&&a.enable(13),M.vertexUv2s&&a.enable(14),M.vertexUv3s&&a.enable(15),M.vertexTangents&&a.enable(16),M.anisotropy&&a.enable(17),M.alphaHash&&a.enable(18),M.batching&&a.enable(19),y.push(a.mask),a.disableAll(),M.fog&&a.enable(0),M.useFog&&a.enable(1),M.flatShading&&a.enable(2),M.logarithmicDepthBuffer&&a.enable(3),M.skinning&&a.enable(4),M.morphTargets&&a.enable(5),M.morphNormals&&a.enable(6),M.morphColors&&a.enable(7),M.premultipliedAlpha&&a.enable(8),M.shadowMapEnabled&&a.enable(9),M.useLegacyLights&&a.enable(10),M.doubleSided&&a.enable(11),M.flipSided&&a.enable(12),M.useDepthPacking&&a.enable(13),M.dithering&&a.enable(14),M.transmission&&a.enable(15),M.sheen&&a.enable(16),M.opaque&&a.enable(17),M.pointsUvs&&a.enable(18),M.decodeVideoTexture&&a.enable(19),y.push(a.mask)}function S(y){let M=g[y.type],D;if(M){let F=Wn[M];D=Di.clone(F.uniforms)}else D=y.uniforms;return D}function C(y,M){let D;for(let F=0,Z=c.length;F<Z;F++){let N=c[F];if(N.cacheKey===M){D=N,++D.usedTimes;break}}return D===void 0&&(D=new Ay(n,M,y,r),c.push(D)),D}function A(y){if(--y.usedTimes===0){let M=c.indexOf(y);c[M]=c[c.length-1],c.pop(),y.destroy()}}function R(y){l.remove(y)}function I(){l.dispose()}return{getParameters:m,getProgramCacheKey:p,getUniforms:S,acquireProgram:C,releaseProgram:A,releaseShaderCache:R,programs:c,dispose:I}}function Py(){let n=new WeakMap;function e(r){let o=n.get(r);return o===void 0&&(o={},n.set(r,o)),o}function t(r){n.delete(r)}function i(r,o,a){n.get(r)[o]=a}function s(){n=new WeakMap}return{get:e,remove:t,update:i,dispose:s}}function Iy(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.material.id!==e.material.id?n.material.id-e.material.id:n.z!==e.z?n.z-e.z:n.id-e.id}function sd(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.z!==e.z?e.z-n.z:n.id-e.id}function rd(){let n=[],e=0,t=[],i=[],s=[];function r(){e=0,t.length=0,i.length=0,s.length=0}function o(d,u,f,g,v,m){let p=n[e];return p===void 0?(p={id:d.id,object:d,geometry:u,material:f,groupOrder:g,renderOrder:d.renderOrder,z:v,group:m},n[e]=p):(p.id=d.id,p.object=d,p.geometry=u,p.material=f,p.groupOrder=g,p.renderOrder=d.renderOrder,p.z=v,p.group=m),e++,p}function a(d,u,f,g,v,m){let p=o(d,u,f,g,v,m);f.transmission>0?i.push(p):f.transparent===!0?s.push(p):t.push(p)}function l(d,u,f,g,v,m){let p=o(d,u,f,g,v,m);f.transmission>0?i.unshift(p):f.transparent===!0?s.unshift(p):t.unshift(p)}function c(d,u){t.length>1&&t.sort(d||Iy),i.length>1&&i.sort(u||sd),s.length>1&&s.sort(u||sd)}function h(){for(let d=e,u=n.length;d<u;d++){let f=n[d];if(f.id===null)break;f.id=null,f.object=null,f.geometry=null,f.material=null,f.group=null}}return{opaque:t,transmissive:i,transparent:s,init:r,push:a,unshift:l,finish:h,sort:c}}function Ly(){let n=new WeakMap;function e(i,s){let r=n.get(i),o;return r===void 0?(o=new rd,n.set(i,[o])):s>=r.length?(o=new rd,r.push(o)):o=r[s],o}function t(){n=new WeakMap}return{get:e,dispose:t}}function Dy(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"DirectionalLight":t={direction:new b,color:new xe};break;case"SpotLight":t={position:new b,direction:new b,color:new xe,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":t={position:new b,color:new xe,distance:0,decay:0};break;case"HemisphereLight":t={direction:new b,skyColor:new xe,groundColor:new xe};break;case"RectAreaLight":t={color:new xe,position:new b,halfWidth:new b,halfHeight:new b};break}return n[e.id]=t,t}}}function Uy(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"DirectionalLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Y};break;case"SpotLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Y};break;case"PointLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Y,shadowCameraNear:1,shadowCameraFar:1e3};break}return n[e.id]=t,t}}}var Ny=0;function Oy(n,e){return(e.castShadow?2:0)-(n.castShadow?2:0)+(e.map?1:0)-(n.map?1:0)}function Fy(n,e){let t=new Dy,i=Uy(),s={version:0,hash:{directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let h=0;h<9;h++)s.probe.push(new b);let r=new b,o=new vt,a=new vt;function l(h,d){let u=0,f=0,g=0;for(let F=0;F<9;F++)s.probe[F].set(0,0,0);let v=0,m=0,p=0,x=0,_=0,S=0,C=0,A=0,R=0,I=0,y=0;h.sort(Oy);let M=d===!0?Math.PI:1;for(let F=0,Z=h.length;F<Z;F++){let N=h[F],B=N.color,W=N.intensity,Q=N.distance,j=N.shadow&&N.shadow.map?N.shadow.map.texture:null;if(N.isAmbientLight)u+=B.r*W*M,f+=B.g*W*M,g+=B.b*W*M;else if(N.isLightProbe){for(let J=0;J<9;J++)s.probe[J].addScaledVector(N.sh.coefficients[J],W);y++}else if(N.isDirectionalLight){let J=t.get(N);if(J.color.copy(N.color).multiplyScalar(N.intensity*M),N.castShadow){let re=N.shadow,ae=i.get(N);ae.shadowBias=re.bias,ae.shadowNormalBias=re.normalBias,ae.shadowRadius=re.radius,ae.shadowMapSize=re.mapSize,s.directionalShadow[v]=ae,s.directionalShadowMap[v]=j,s.directionalShadowMatrix[v]=N.shadow.matrix,S++}s.directional[v]=J,v++}else if(N.isSpotLight){let J=t.get(N);J.position.setFromMatrixPosition(N.matrixWorld),J.color.copy(B).multiplyScalar(W*M),J.distance=Q,J.coneCos=Math.cos(N.angle),J.penumbraCos=Math.cos(N.angle*(1-N.penumbra)),J.decay=N.decay,s.spot[p]=J;let re=N.shadow;if(N.map&&(s.spotLightMap[R]=N.map,R++,re.updateMatrices(N),N.castShadow&&I++),s.spotLightMatrix[p]=re.matrix,N.castShadow){let ae=i.get(N);ae.shadowBias=re.bias,ae.shadowNormalBias=re.normalBias,ae.shadowRadius=re.radius,ae.shadowMapSize=re.mapSize,s.spotShadow[p]=ae,s.spotShadowMap[p]=j,A++}p++}else if(N.isRectAreaLight){let J=t.get(N);J.color.copy(B).multiplyScalar(W),J.halfWidth.set(N.width*.5,0,0),J.halfHeight.set(0,N.height*.5,0),s.rectArea[x]=J,x++}else if(N.isPointLight){let J=t.get(N);if(J.color.copy(N.color).multiplyScalar(N.intensity*M),J.distance=N.distance,J.decay=N.decay,N.castShadow){let re=N.shadow,ae=i.get(N);ae.shadowBias=re.bias,ae.shadowNormalBias=re.normalBias,ae.shadowRadius=re.radius,ae.shadowMapSize=re.mapSize,ae.shadowCameraNear=re.camera.near,ae.shadowCameraFar=re.camera.far,s.pointShadow[m]=ae,s.pointShadowMap[m]=j,s.pointShadowMatrix[m]=N.shadow.matrix,C++}s.point[m]=J,m++}else if(N.isHemisphereLight){let J=t.get(N);J.skyColor.copy(N.color).multiplyScalar(W*M),J.groundColor.copy(N.groundColor).multiplyScalar(W*M),s.hemi[_]=J,_++}}x>0&&(e.isWebGL2?n.has("OES_texture_float_linear")===!0?(s.rectAreaLTC1=ve.LTC_FLOAT_1,s.rectAreaLTC2=ve.LTC_FLOAT_2):(s.rectAreaLTC1=ve.LTC_HALF_1,s.rectAreaLTC2=ve.LTC_HALF_2):n.has("OES_texture_float_linear")===!0?(s.rectAreaLTC1=ve.LTC_FLOAT_1,s.rectAreaLTC2=ve.LTC_FLOAT_2):n.has("OES_texture_half_float_linear")===!0?(s.rectAreaLTC1=ve.LTC_HALF_1,s.rectAreaLTC2=ve.LTC_HALF_2):console.error("THREE.WebGLRenderer: Unable to use RectAreaLight. Missing WebGL extensions.")),s.ambient[0]=u,s.ambient[1]=f,s.ambient[2]=g;let D=s.hash;(D.directionalLength!==v||D.pointLength!==m||D.spotLength!==p||D.rectAreaLength!==x||D.hemiLength!==_||D.numDirectionalShadows!==S||D.numPointShadows!==C||D.numSpotShadows!==A||D.numSpotMaps!==R||D.numLightProbes!==y)&&(s.directional.length=v,s.spot.length=p,s.rectArea.length=x,s.point.length=m,s.hemi.length=_,s.directionalShadow.length=S,s.directionalShadowMap.length=S,s.pointShadow.length=C,s.pointShadowMap.length=C,s.spotShadow.length=A,s.spotShadowMap.length=A,s.directionalShadowMatrix.length=S,s.pointShadowMatrix.length=C,s.spotLightMatrix.length=A+R-I,s.spotLightMap.length=R,s.numSpotLightShadowsWithMaps=I,s.numLightProbes=y,D.directionalLength=v,D.pointLength=m,D.spotLength=p,D.rectAreaLength=x,D.hemiLength=_,D.numDirectionalShadows=S,D.numPointShadows=C,D.numSpotShadows=A,D.numSpotMaps=R,D.numLightProbes=y,s.version=Ny++)}function c(h,d){let u=0,f=0,g=0,v=0,m=0,p=d.matrixWorldInverse;for(let x=0,_=h.length;x<_;x++){let S=h[x];if(S.isDirectionalLight){let C=s.directional[u];C.direction.setFromMatrixPosition(S.matrixWorld),r.setFromMatrixPosition(S.target.matrixWorld),C.direction.sub(r),C.direction.transformDirection(p),u++}else if(S.isSpotLight){let C=s.spot[g];C.position.setFromMatrixPosition(S.matrixWorld),C.position.applyMatrix4(p),C.direction.setFromMatrixPosition(S.matrixWorld),r.setFromMatrixPosition(S.target.matrixWorld),C.direction.sub(r),C.direction.transformDirection(p),g++}else if(S.isRectAreaLight){let C=s.rectArea[v];C.position.setFromMatrixPosition(S.matrixWorld),C.position.applyMatrix4(p),a.identity(),o.copy(S.matrixWorld),o.premultiply(p),a.extractRotation(o),C.halfWidth.set(S.width*.5,0,0),C.halfHeight.set(0,S.height*.5,0),C.halfWidth.applyMatrix4(a),C.halfHeight.applyMatrix4(a),v++}else if(S.isPointLight){let C=s.point[f];C.position.setFromMatrixPosition(S.matrixWorld),C.position.applyMatrix4(p),f++}else if(S.isHemisphereLight){let C=s.hemi[m];C.direction.setFromMatrixPosition(S.matrixWorld),C.direction.transformDirection(p),m++}}}return{setup:l,setupView:c,state:s}}function od(n,e){let t=new Fy(n,e),i=[],s=[];function r(){i.length=0,s.length=0}function o(d){i.push(d)}function a(d){s.push(d)}function l(d){t.setup(i,d)}function c(d){t.setupView(i,d)}return{init:r,state:{lightsArray:i,shadowsArray:s,lights:t},setupLights:l,setupLightsView:c,pushLight:o,pushShadow:a}}function zy(n,e){let t=new WeakMap;function i(r,o=0){let a=t.get(r),l;return a===void 0?(l=new od(n,e),t.set(r,[l])):o>=a.length?(l=new od(n,e),a.push(l)):l=a[o],l}function s(){t=new WeakMap}return{get:i,dispose:s}}var hc=class extends $n{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=Dp,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}},uc=class extends $n{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}},By=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,ky=`uniform sampler2D shadow_pass;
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
}`;function Hy(n,e,t){let i=new Dr,s=new Y,r=new Y,o=new Mt,a=new hc({depthPacking:Up}),l=new uc,c={},h=t.maxTextureSize,d={[Zn]:Nt,[Nt]:Zn,[Ut]:Ut},u=new Dt({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new Y},radius:{value:4}},vertexShader:By,fragmentShader:ky}),f=u.clone();f.defines.HORIZONTAL_PASS=1;let g=new bt;g.setAttribute("position",new _n(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let v=new st(g,u),m=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=Md;let p=this.type;this.render=function(A,R,I){if(m.enabled===!1||m.autoUpdate===!1&&m.needsUpdate===!1||A.length===0)return;let y=n.getRenderTarget(),M=n.getActiveCubeFace(),D=n.getActiveMipmapLevel(),F=n.state;F.setBlending(qn),F.buffers.color.setClear(1,1,1,1),F.buffers.depth.setTest(!0),F.setScissorTest(!1);let Z=p!==oi&&this.type===oi,N=p===oi&&this.type!==oi;for(let B=0,W=A.length;B<W;B++){let Q=A[B],j=Q.shadow;if(j===void 0){console.warn("THREE.WebGLShadowMap:",Q,"has no shadow.");continue}if(j.autoUpdate===!1&&j.needsUpdate===!1)continue;s.copy(j.mapSize);let J=j.getFrameExtents();if(s.multiply(J),r.copy(j.mapSize),(s.x>h||s.y>h)&&(s.x>h&&(r.x=Math.floor(h/J.x),s.x=r.x*J.x,j.mapSize.x=r.x),s.y>h&&(r.y=Math.floor(h/J.y),s.y=r.y*J.y,j.mapSize.y=r.y)),j.map===null||Z===!0||N===!0){let ae=this.type!==oi?{minFilter:rn,magFilter:rn}:{};j.map!==null&&j.map.dispose(),j.map=new Xt(s.x,s.y,ae),j.map.texture.name=Q.name+".shadowMap",j.camera.updateProjectionMatrix()}n.setRenderTarget(j.map),n.clear();let re=j.getViewportCount();for(let ae=0;ae<re;ae++){let be=j.getViewport(ae);o.set(r.x*be.x,r.y*be.y,r.x*be.z,r.y*be.w),F.viewport(o),j.updateMatrices(Q,ae),i=j.getFrustum(),S(R,I,j.camera,Q,this.type)}j.isPointLightShadow!==!0&&this.type===oi&&x(j,I),j.needsUpdate=!1}p=this.type,m.needsUpdate=!1,n.setRenderTarget(y,M,D)};function x(A,R){let I=e.update(v);u.defines.VSM_SAMPLES!==A.blurSamples&&(u.defines.VSM_SAMPLES=A.blurSamples,f.defines.VSM_SAMPLES=A.blurSamples,u.needsUpdate=!0,f.needsUpdate=!0),A.mapPass===null&&(A.mapPass=new Xt(s.x,s.y)),u.uniforms.shadow_pass.value=A.map.texture,u.uniforms.resolution.value=A.mapSize,u.uniforms.radius.value=A.radius,n.setRenderTarget(A.mapPass),n.clear(),n.renderBufferDirect(R,null,I,u,v,null),f.uniforms.shadow_pass.value=A.mapPass.texture,f.uniforms.resolution.value=A.mapSize,f.uniforms.radius.value=A.radius,n.setRenderTarget(A.map),n.clear(),n.renderBufferDirect(R,null,I,f,v,null)}function _(A,R,I,y){let M=null,D=I.isPointLight===!0?A.customDistanceMaterial:A.customDepthMaterial;if(D!==void 0)M=D;else if(M=I.isPointLight===!0?l:a,n.localClippingEnabled&&R.clipShadows===!0&&Array.isArray(R.clippingPlanes)&&R.clippingPlanes.length!==0||R.displacementMap&&R.displacementScale!==0||R.alphaMap&&R.alphaTest>0||R.map&&R.alphaTest>0){let F=M.uuid,Z=R.uuid,N=c[F];N===void 0&&(N={},c[F]=N);let B=N[Z];B===void 0&&(B=M.clone(),N[Z]=B,R.addEventListener("dispose",C)),M=B}if(M.visible=R.visible,M.wireframe=R.wireframe,y===oi?M.side=R.shadowSide!==null?R.shadowSide:R.side:M.side=R.shadowSide!==null?R.shadowSide:d[R.side],M.alphaMap=R.alphaMap,M.alphaTest=R.alphaTest,M.map=R.map,M.clipShadows=R.clipShadows,M.clippingPlanes=R.clippingPlanes,M.clipIntersection=R.clipIntersection,M.displacementMap=R.displacementMap,M.displacementScale=R.displacementScale,M.displacementBias=R.displacementBias,M.wireframeLinewidth=R.wireframeLinewidth,M.linewidth=R.linewidth,I.isPointLight===!0&&M.isMeshDistanceMaterial===!0){let F=n.properties.get(M);F.light=I}return M}function S(A,R,I,y,M){if(A.visible===!1)return;if(A.layers.test(R.layers)&&(A.isMesh||A.isLine||A.isPoints)&&(A.castShadow||A.receiveShadow&&M===oi)&&(!A.frustumCulled||i.intersectsObject(A))){A.modelViewMatrix.multiplyMatrices(I.matrixWorldInverse,A.matrixWorld);let Z=e.update(A),N=A.material;if(Array.isArray(N)){let B=Z.groups;for(let W=0,Q=B.length;W<Q;W++){let j=B[W],J=N[j.materialIndex];if(J&&J.visible){let re=_(A,J,y,M);A.onBeforeShadow(n,A,R,I,Z,re,j),n.renderBufferDirect(I,null,Z,re,A,j),A.onAfterShadow(n,A,R,I,Z,re,j)}}}else if(N.visible){let B=_(A,N,y,M);A.onBeforeShadow(n,A,R,I,Z,B,null),n.renderBufferDirect(I,null,Z,B,A,null),A.onAfterShadow(n,A,R,I,Z,B,null)}}let F=A.children;for(let Z=0,N=F.length;Z<N;Z++)S(F[Z],R,I,y,M)}function C(A){A.target.removeEventListener("dispose",C);for(let I in c){let y=c[I],M=A.target.uuid;M in y&&(y[M].dispose(),delete y[M])}}}function Vy(n,e,t){let i=t.isWebGL2;function s(){let O=!1,pe=new Mt,me=null,ze=new Mt(0,0,0,0);return{setMask:function(Ue){me!==Ue&&!O&&(n.colorMask(Ue,Ue,Ue,Ue),me=Ue)},setLocked:function(Ue){O=Ue},setClear:function(Ue,at,lt,Bt,en){en===!0&&(Ue*=Bt,at*=Bt,lt*=Bt),pe.set(Ue,at,lt,Bt),ze.equals(pe)===!1&&(n.clearColor(Ue,at,lt,Bt),ze.copy(pe))},reset:function(){O=!1,me=null,ze.set(-1,0,0,0)}}}function r(){let O=!1,pe=null,me=null,ze=null;return{setTest:function(Ue){Ue?Ge(n.DEPTH_TEST):Pe(n.DEPTH_TEST)},setMask:function(Ue){pe!==Ue&&!O&&(n.depthMask(Ue),pe=Ue)},setFunc:function(Ue){if(me!==Ue){switch(Ue){case pp:n.depthFunc(n.NEVER);break;case mp:n.depthFunc(n.ALWAYS);break;case gp:n.depthFunc(n.LESS);break;case Wo:n.depthFunc(n.LEQUAL);break;case _p:n.depthFunc(n.EQUAL);break;case yp:n.depthFunc(n.GEQUAL);break;case vp:n.depthFunc(n.GREATER);break;case xp:n.depthFunc(n.NOTEQUAL);break;default:n.depthFunc(n.LEQUAL)}me=Ue}},setLocked:function(Ue){O=Ue},setClear:function(Ue){ze!==Ue&&(n.clearDepth(Ue),ze=Ue)},reset:function(){O=!1,pe=null,me=null,ze=null}}}function o(){let O=!1,pe=null,me=null,ze=null,Ue=null,at=null,lt=null,Bt=null,en=null;return{setTest:function(gt){O||(gt?Ge(n.STENCIL_TEST):Pe(n.STENCIL_TEST))},setMask:function(gt){pe!==gt&&!O&&(n.stencilMask(gt),pe=gt)},setFunc:function(gt,tn,Gn){(me!==gt||ze!==tn||Ue!==Gn)&&(n.stencilFunc(gt,tn,Gn),me=gt,ze=tn,Ue=Gn)},setOp:function(gt,tn,Gn){(at!==gt||lt!==tn||Bt!==Gn)&&(n.stencilOp(gt,tn,Gn),at=gt,lt=tn,Bt=Gn)},setLocked:function(gt){O=gt},setClear:function(gt){en!==gt&&(n.clearStencil(gt),en=gt)},reset:function(){O=!1,pe=null,me=null,ze=null,Ue=null,at=null,lt=null,Bt=null,en=null}}}let a=new s,l=new r,c=new o,h=new WeakMap,d=new WeakMap,u={},f={},g=new WeakMap,v=[],m=null,p=!1,x=null,_=null,S=null,C=null,A=null,R=null,I=null,y=new xe(0,0,0),M=0,D=!1,F=null,Z=null,N=null,B=null,W=null,Q=n.getParameter(n.MAX_COMBINED_TEXTURE_IMAGE_UNITS),j=!1,J=0,re=n.getParameter(n.VERSION);re.indexOf("WebGL")!==-1?(J=parseFloat(/^WebGL (\d)/.exec(re)[1]),j=J>=1):re.indexOf("OpenGL ES")!==-1&&(J=parseFloat(/^OpenGL ES (\d)/.exec(re)[1]),j=J>=2);let ae=null,be={},q=n.getParameter(n.SCISSOR_BOX),oe=n.getParameter(n.VIEWPORT),Ee=new Mt().fromArray(q),Ie=new Mt().fromArray(oe);function Ae(O,pe,me,ze){let Ue=new Uint8Array(4),at=n.createTexture();n.bindTexture(O,at),n.texParameteri(O,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(O,n.TEXTURE_MAG_FILTER,n.NEAREST);for(let lt=0;lt<me;lt++)i&&(O===n.TEXTURE_3D||O===n.TEXTURE_2D_ARRAY)?n.texImage3D(pe,0,n.RGBA,1,1,ze,0,n.RGBA,n.UNSIGNED_BYTE,Ue):n.texImage2D(pe+lt,0,n.RGBA,1,1,0,n.RGBA,n.UNSIGNED_BYTE,Ue);return at}let ke={};ke[n.TEXTURE_2D]=Ae(n.TEXTURE_2D,n.TEXTURE_2D,1),ke[n.TEXTURE_CUBE_MAP]=Ae(n.TEXTURE_CUBE_MAP,n.TEXTURE_CUBE_MAP_POSITIVE_X,6),i&&(ke[n.TEXTURE_2D_ARRAY]=Ae(n.TEXTURE_2D_ARRAY,n.TEXTURE_2D_ARRAY,1,1),ke[n.TEXTURE_3D]=Ae(n.TEXTURE_3D,n.TEXTURE_3D,1,1)),a.setClear(0,0,0,1),l.setClear(1),c.setClear(0),Ge(n.DEPTH_TEST),l.setFunc(Wo),Se(!1),T(Hh),Ge(n.CULL_FACE),K(qn);function Ge(O){u[O]!==!0&&(n.enable(O),u[O]=!0)}function Pe(O){u[O]!==!1&&(n.disable(O),u[O]=!1)}function We(O,pe){return f[O]!==pe?(n.bindFramebuffer(O,pe),f[O]=pe,i&&(O===n.DRAW_FRAMEBUFFER&&(f[n.FRAMEBUFFER]=pe),O===n.FRAMEBUFFER&&(f[n.DRAW_FRAMEBUFFER]=pe)),!0):!1}function U(O,pe){let me=v,ze=!1;if(O)if(me=g.get(pe),me===void 0&&(me=[],g.set(pe,me)),O.isWebGLMultipleRenderTargets){let Ue=O.texture;if(me.length!==Ue.length||me[0]!==n.COLOR_ATTACHMENT0){for(let at=0,lt=Ue.length;at<lt;at++)me[at]=n.COLOR_ATTACHMENT0+at;me.length=Ue.length,ze=!0}}else me[0]!==n.COLOR_ATTACHMENT0&&(me[0]=n.COLOR_ATTACHMENT0,ze=!0);else me[0]!==n.BACK&&(me[0]=n.BACK,ze=!0);ze&&(t.isWebGL2?n.drawBuffers(me):e.get("WEBGL_draw_buffers").drawBuffersWEBGL(me))}function fe(O){return m!==O?(n.useProgram(O),m=O,!0):!1}let $={[Ji]:n.FUNC_ADD,[Qf]:n.FUNC_SUBTRACT,[ep]:n.FUNC_REVERSE_SUBTRACT};if(i)$[Wh]=n.MIN,$[Xh]=n.MAX;else{let O=e.get("EXT_blend_minmax");O!==null&&($[Wh]=O.MIN_EXT,$[Xh]=O.MAX_EXT)}let ue={[tp]:n.ZERO,[np]:n.ONE,[ip]:n.SRC_COLOR,[ql]:n.SRC_ALPHA,[cp]:n.SRC_ALPHA_SATURATE,[ap]:n.DST_COLOR,[rp]:n.DST_ALPHA,[sp]:n.ONE_MINUS_SRC_COLOR,[Yl]:n.ONE_MINUS_SRC_ALPHA,[lp]:n.ONE_MINUS_DST_COLOR,[op]:n.ONE_MINUS_DST_ALPHA,[hp]:n.CONSTANT_COLOR,[up]:n.ONE_MINUS_CONSTANT_COLOR,[dp]:n.CONSTANT_ALPHA,[fp]:n.ONE_MINUS_CONSTANT_ALPHA};function K(O,pe,me,ze,Ue,at,lt,Bt,en,gt){if(O===qn){p===!0&&(Pe(n.BLEND),p=!1);return}if(p===!1&&(Ge(n.BLEND),p=!0),O!==jf){if(O!==x||gt!==D){if((_!==Ji||A!==Ji)&&(n.blendEquation(n.FUNC_ADD),_=Ji,A=Ji),gt)switch(O){case Ai:n.blendFuncSeparate(n.ONE,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case li:n.blendFunc(n.ONE,n.ONE);break;case Vh:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case Gh:n.blendFuncSeparate(n.ZERO,n.SRC_COLOR,n.ZERO,n.SRC_ALPHA);break;default:console.error("THREE.WebGLState: Invalid blending: ",O);break}else switch(O){case Ai:n.blendFuncSeparate(n.SRC_ALPHA,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case li:n.blendFunc(n.SRC_ALPHA,n.ONE);break;case Vh:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case Gh:n.blendFunc(n.ZERO,n.SRC_COLOR);break;default:console.error("THREE.WebGLState: Invalid blending: ",O);break}S=null,C=null,R=null,I=null,y.set(0,0,0),M=0,x=O,D=gt}return}Ue=Ue||pe,at=at||me,lt=lt||ze,(pe!==_||Ue!==A)&&(n.blendEquationSeparate($[pe],$[Ue]),_=pe,A=Ue),(me!==S||ze!==C||at!==R||lt!==I)&&(n.blendFuncSeparate(ue[me],ue[ze],ue[at],ue[lt]),S=me,C=ze,R=at,I=lt),(Bt.equals(y)===!1||en!==M)&&(n.blendColor(Bt.r,Bt.g,Bt.b,en),y.copy(Bt),M=en),x=O,D=!1}function Le(O,pe){O.side===Ut?Pe(n.CULL_FACE):Ge(n.CULL_FACE);let me=O.side===Nt;pe&&(me=!me),Se(me),O.blending===Ai&&O.transparent===!1?K(qn):K(O.blending,O.blendEquation,O.blendSrc,O.blendDst,O.blendEquationAlpha,O.blendSrcAlpha,O.blendDstAlpha,O.blendColor,O.blendAlpha,O.premultipliedAlpha),l.setFunc(O.depthFunc),l.setTest(O.depthTest),l.setMask(O.depthWrite),a.setMask(O.colorWrite);let ze=O.stencilWrite;c.setTest(ze),ze&&(c.setMask(O.stencilWriteMask),c.setFunc(O.stencilFunc,O.stencilRef,O.stencilFuncMask),c.setOp(O.stencilFail,O.stencilZFail,O.stencilZPass)),H(O.polygonOffset,O.polygonOffsetFactor,O.polygonOffsetUnits),O.alphaToCoverage===!0?Ge(n.SAMPLE_ALPHA_TO_COVERAGE):Pe(n.SAMPLE_ALPHA_TO_COVERAGE)}function Se(O){F!==O&&(O?n.frontFace(n.CW):n.frontFace(n.CCW),F=O)}function T(O){O!==$f?(Ge(n.CULL_FACE),O!==Z&&(O===Hh?n.cullFace(n.BACK):O===Kf?n.cullFace(n.FRONT):n.cullFace(n.FRONT_AND_BACK))):Pe(n.CULL_FACE),Z=O}function E(O){O!==N&&(j&&n.lineWidth(O),N=O)}function H(O,pe,me){O?(Ge(n.POLYGON_OFFSET_FILL),(B!==pe||W!==me)&&(n.polygonOffset(pe,me),B=pe,W=me)):Pe(n.POLYGON_OFFSET_FILL)}function le(O){O?Ge(n.SCISSOR_TEST):Pe(n.SCISSOR_TEST)}function ne(O){O===void 0&&(O=n.TEXTURE0+Q-1),ae!==O&&(n.activeTexture(O),ae=O)}function ee(O,pe,me){me===void 0&&(ae===null?me=n.TEXTURE0+Q-1:me=ae);let ze=be[me];ze===void 0&&(ze={type:void 0,texture:void 0},be[me]=ze),(ze.type!==O||ze.texture!==pe)&&(ae!==me&&(n.activeTexture(me),ae=me),n.bindTexture(O,pe||ke[O]),ze.type=O,ze.texture=pe)}function Ce(){let O=be[ae];O!==void 0&&O.type!==void 0&&(n.bindTexture(O.type,null),O.type=void 0,O.texture=void 0)}function Me(){try{n.compressedTexImage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function Te(){try{n.compressedTexImage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function Fe(){try{n.texSubImage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function qe(){try{n.texSubImage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function ie(){try{n.compressedTexSubImage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function et(){try{n.compressedTexSubImage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function L(){try{n.texStorage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function se(){try{n.texStorage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function ye(){try{n.texImage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function de(){try{n.texImage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function De(O){Ee.equals(O)===!1&&(n.scissor(O.x,O.y,O.z,O.w),Ee.copy(O))}function tt(O){Ie.equals(O)===!1&&(n.viewport(O.x,O.y,O.z,O.w),Ie.copy(O))}function ot(O,pe){let me=d.get(pe);me===void 0&&(me=new WeakMap,d.set(pe,me));let ze=me.get(O);ze===void 0&&(ze=n.getUniformBlockIndex(pe,O.name),me.set(O,ze))}function je(O,pe){let ze=d.get(pe).get(O);h.get(pe)!==ze&&(n.uniformBlockBinding(pe,ze,O.__bindingPointIndex),h.set(pe,ze))}function ge(){n.disable(n.BLEND),n.disable(n.CULL_FACE),n.disable(n.DEPTH_TEST),n.disable(n.POLYGON_OFFSET_FILL),n.disable(n.SCISSOR_TEST),n.disable(n.STENCIL_TEST),n.disable(n.SAMPLE_ALPHA_TO_COVERAGE),n.blendEquation(n.FUNC_ADD),n.blendFunc(n.ONE,n.ZERO),n.blendFuncSeparate(n.ONE,n.ZERO,n.ONE,n.ZERO),n.blendColor(0,0,0,0),n.colorMask(!0,!0,!0,!0),n.clearColor(0,0,0,0),n.depthMask(!0),n.depthFunc(n.LESS),n.clearDepth(1),n.stencilMask(4294967295),n.stencilFunc(n.ALWAYS,0,4294967295),n.stencilOp(n.KEEP,n.KEEP,n.KEEP),n.clearStencil(0),n.cullFace(n.BACK),n.frontFace(n.CCW),n.polygonOffset(0,0),n.activeTexture(n.TEXTURE0),n.bindFramebuffer(n.FRAMEBUFFER,null),i===!0&&(n.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),n.bindFramebuffer(n.READ_FRAMEBUFFER,null)),n.useProgram(null),n.lineWidth(1),n.scissor(0,0,n.canvas.width,n.canvas.height),n.viewport(0,0,n.canvas.width,n.canvas.height),u={},ae=null,be={},f={},g=new WeakMap,v=[],m=null,p=!1,x=null,_=null,S=null,C=null,A=null,R=null,I=null,y=new xe(0,0,0),M=0,D=!1,F=null,Z=null,N=null,B=null,W=null,Ee.set(0,0,n.canvas.width,n.canvas.height),Ie.set(0,0,n.canvas.width,n.canvas.height),a.reset(),l.reset(),c.reset()}return{buffers:{color:a,depth:l,stencil:c},enable:Ge,disable:Pe,bindFramebuffer:We,drawBuffers:U,useProgram:fe,setBlending:K,setMaterial:Le,setFlipSided:Se,setCullFace:T,setLineWidth:E,setPolygonOffset:H,setScissorTest:le,activeTexture:ne,bindTexture:ee,unbindTexture:Ce,compressedTexImage2D:Me,compressedTexImage3D:Te,texImage2D:ye,texImage3D:de,updateUBOMapping:ot,uniformBlockBinding:je,texStorage2D:L,texStorage3D:se,texSubImage2D:Fe,texSubImage3D:qe,compressedTexSubImage2D:ie,compressedTexSubImage3D:et,scissor:De,viewport:tt,reset:ge}}function Gy(n,e,t,i,s,r,o){let a=s.isWebGL2,l=e.has("WEBGL_multisampled_render_to_texture")?e.get("WEBGL_multisampled_render_to_texture"):null,c=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),h=new WeakMap,d,u=new WeakMap,f=!1;try{f=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function g(T,E){return f?new OffscreenCanvas(T,E):jo("canvas")}function v(T,E,H,le){let ne=1;if((T.width>le||T.height>le)&&(ne=le/Math.max(T.width,T.height)),ne<1||E===!0)if(typeof HTMLImageElement<"u"&&T instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&T instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&T instanceof ImageBitmap){let ee=E?Ko:Math.floor,Ce=ee(ne*T.width),Me=ee(ne*T.height);d===void 0&&(d=g(Ce,Me));let Te=H?g(Ce,Me):d;return Te.width=Ce,Te.height=Me,Te.getContext("2d").drawImage(T,0,0,Ce,Me),console.warn("THREE.WebGLRenderer: Texture has been resized from ("+T.width+"x"+T.height+") to ("+Ce+"x"+Me+")."),Te}else return"data"in T&&console.warn("THREE.WebGLRenderer: Image in DataTexture is too big ("+T.width+"x"+T.height+")."),T;return T}function m(T){return Ql(T.width)&&Ql(T.height)}function p(T){return a?!1:T.wrapS!==On||T.wrapT!==On||T.minFilter!==rn&&T.minFilter!==wn}function x(T,E){return T.generateMipmaps&&E&&T.minFilter!==rn&&T.minFilter!==wn}function _(T){n.generateMipmap(T)}function S(T,E,H,le,ne=!1){if(a===!1)return E;if(T!==null){if(n[T]!==void 0)return n[T];console.warn("THREE.WebGLRenderer: Attempt to use non-existing WebGL internal format '"+T+"'")}let ee=E;if(E===n.RED&&(H===n.FLOAT&&(ee=n.R32F),H===n.HALF_FLOAT&&(ee=n.R16F),H===n.UNSIGNED_BYTE&&(ee=n.R8)),E===n.RED_INTEGER&&(H===n.UNSIGNED_BYTE&&(ee=n.R8UI),H===n.UNSIGNED_SHORT&&(ee=n.R16UI),H===n.UNSIGNED_INT&&(ee=n.R32UI),H===n.BYTE&&(ee=n.R8I),H===n.SHORT&&(ee=n.R16I),H===n.INT&&(ee=n.R32I)),E===n.RG&&(H===n.FLOAT&&(ee=n.RG32F),H===n.HALF_FLOAT&&(ee=n.RG16F),H===n.UNSIGNED_BYTE&&(ee=n.RG8)),E===n.RGBA){let Ce=ne?Yo:ht.getTransfer(le);H===n.FLOAT&&(ee=n.RGBA32F),H===n.HALF_FLOAT&&(ee=n.RGBA16F),H===n.UNSIGNED_BYTE&&(ee=Ce===mt?n.SRGB8_ALPHA8:n.RGBA8),H===n.UNSIGNED_SHORT_4_4_4_4&&(ee=n.RGBA4),H===n.UNSIGNED_SHORT_5_5_5_1&&(ee=n.RGB5_A1)}return(ee===n.R16F||ee===n.R32F||ee===n.RG16F||ee===n.RG32F||ee===n.RGBA16F||ee===n.RGBA32F)&&e.get("EXT_color_buffer_float"),ee}function C(T,E,H){return x(T,H)===!0||T.isFramebufferTexture&&T.minFilter!==rn&&T.minFilter!==wn?Math.log2(Math.max(E.width,E.height))+1:T.mipmaps!==void 0&&T.mipmaps.length>0?T.mipmaps.length:T.isCompressedTexture&&Array.isArray(T.image)?E.mipmaps.length:1}function A(T){return T===rn||T===qh||T===hl?n.NEAREST:n.LINEAR}function R(T){let E=T.target;E.removeEventListener("dispose",R),y(E),E.isVideoTexture&&h.delete(E)}function I(T){let E=T.target;E.removeEventListener("dispose",I),D(E)}function y(T){let E=i.get(T);if(E.__webglInit===void 0)return;let H=T.source,le=u.get(H);if(le){let ne=le[E.__cacheKey];ne.usedTimes--,ne.usedTimes===0&&M(T),Object.keys(le).length===0&&u.delete(H)}i.remove(T)}function M(T){let E=i.get(T);n.deleteTexture(E.__webglTexture);let H=T.source,le=u.get(H);delete le[E.__cacheKey],o.memory.textures--}function D(T){let E=T.texture,H=i.get(T),le=i.get(E);if(le.__webglTexture!==void 0&&(n.deleteTexture(le.__webglTexture),o.memory.textures--),T.depthTexture&&T.depthTexture.dispose(),T.isWebGLCubeRenderTarget)for(let ne=0;ne<6;ne++){if(Array.isArray(H.__webglFramebuffer[ne]))for(let ee=0;ee<H.__webglFramebuffer[ne].length;ee++)n.deleteFramebuffer(H.__webglFramebuffer[ne][ee]);else n.deleteFramebuffer(H.__webglFramebuffer[ne]);H.__webglDepthbuffer&&n.deleteRenderbuffer(H.__webglDepthbuffer[ne])}else{if(Array.isArray(H.__webglFramebuffer))for(let ne=0;ne<H.__webglFramebuffer.length;ne++)n.deleteFramebuffer(H.__webglFramebuffer[ne]);else n.deleteFramebuffer(H.__webglFramebuffer);if(H.__webglDepthbuffer&&n.deleteRenderbuffer(H.__webglDepthbuffer),H.__webglMultisampledFramebuffer&&n.deleteFramebuffer(H.__webglMultisampledFramebuffer),H.__webglColorRenderbuffer)for(let ne=0;ne<H.__webglColorRenderbuffer.length;ne++)H.__webglColorRenderbuffer[ne]&&n.deleteRenderbuffer(H.__webglColorRenderbuffer[ne]);H.__webglDepthRenderbuffer&&n.deleteRenderbuffer(H.__webglDepthRenderbuffer)}if(T.isWebGLMultipleRenderTargets)for(let ne=0,ee=E.length;ne<ee;ne++){let Ce=i.get(E[ne]);Ce.__webglTexture&&(n.deleteTexture(Ce.__webglTexture),o.memory.textures--),i.remove(E[ne])}i.remove(E),i.remove(T)}let F=0;function Z(){F=0}function N(){let T=F;return T>=s.maxTextures&&console.warn("THREE.WebGLTextures: Trying to use "+T+" texture units while this GPU supports only "+s.maxTextures),F+=1,T}function B(T){let E=[];return E.push(T.wrapS),E.push(T.wrapT),E.push(T.wrapR||0),E.push(T.magFilter),E.push(T.minFilter),E.push(T.anisotropy),E.push(T.internalFormat),E.push(T.format),E.push(T.type),E.push(T.generateMipmaps),E.push(T.premultiplyAlpha),E.push(T.flipY),E.push(T.unpackAlignment),E.push(T.colorSpace),E.join()}function W(T,E){let H=i.get(T);if(T.isVideoTexture&&Le(T),T.isRenderTargetTexture===!1&&T.version>0&&H.__version!==T.version){let le=T.image;if(le===null)console.warn("THREE.WebGLRenderer: Texture marked for update but no image data found.");else if(le.complete===!1)console.warn("THREE.WebGLRenderer: Texture marked for update but image is incomplete");else{Ee(H,T,E);return}}t.bindTexture(n.TEXTURE_2D,H.__webglTexture,n.TEXTURE0+E)}function Q(T,E){let H=i.get(T);if(T.version>0&&H.__version!==T.version){Ee(H,T,E);return}t.bindTexture(n.TEXTURE_2D_ARRAY,H.__webglTexture,n.TEXTURE0+E)}function j(T,E){let H=i.get(T);if(T.version>0&&H.__version!==T.version){Ee(H,T,E);return}t.bindTexture(n.TEXTURE_3D,H.__webglTexture,n.TEXTURE0+E)}function J(T,E){let H=i.get(T);if(T.version>0&&H.__version!==T.version){Ie(H,T,E);return}t.bindTexture(n.TEXTURE_CUBE_MAP,H.__webglTexture,n.TEXTURE0+E)}let re={[Cr]:n.REPEAT,[On]:n.CLAMP_TO_EDGE,[$l]:n.MIRRORED_REPEAT},ae={[rn]:n.NEAREST,[qh]:n.NEAREST_MIPMAP_NEAREST,[hl]:n.NEAREST_MIPMAP_LINEAR,[wn]:n.LINEAR,[Sp]:n.LINEAR_MIPMAP_NEAREST,[Pr]:n.LINEAR_MIPMAP_LINEAR},be={[Op]:n.NEVER,[Vp]:n.ALWAYS,[Fp]:n.LESS,[Dd]:n.LEQUAL,[zp]:n.EQUAL,[Hp]:n.GEQUAL,[Bp]:n.GREATER,[kp]:n.NOTEQUAL};function q(T,E,H){if(H?(n.texParameteri(T,n.TEXTURE_WRAP_S,re[E.wrapS]),n.texParameteri(T,n.TEXTURE_WRAP_T,re[E.wrapT]),(T===n.TEXTURE_3D||T===n.TEXTURE_2D_ARRAY)&&n.texParameteri(T,n.TEXTURE_WRAP_R,re[E.wrapR]),n.texParameteri(T,n.TEXTURE_MAG_FILTER,ae[E.magFilter]),n.texParameteri(T,n.TEXTURE_MIN_FILTER,ae[E.minFilter])):(n.texParameteri(T,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(T,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE),(T===n.TEXTURE_3D||T===n.TEXTURE_2D_ARRAY)&&n.texParameteri(T,n.TEXTURE_WRAP_R,n.CLAMP_TO_EDGE),(E.wrapS!==On||E.wrapT!==On)&&console.warn("THREE.WebGLRenderer: Texture is not power of two. Texture.wrapS and Texture.wrapT should be set to THREE.ClampToEdgeWrapping."),n.texParameteri(T,n.TEXTURE_MAG_FILTER,A(E.magFilter)),n.texParameteri(T,n.TEXTURE_MIN_FILTER,A(E.minFilter)),E.minFilter!==rn&&E.minFilter!==wn&&console.warn("THREE.WebGLRenderer: Texture is not power of two. Texture.minFilter should be set to THREE.NearestFilter or THREE.LinearFilter.")),E.compareFunction&&(n.texParameteri(T,n.TEXTURE_COMPARE_MODE,n.COMPARE_REF_TO_TEXTURE),n.texParameteri(T,n.TEXTURE_COMPARE_FUNC,be[E.compareFunction])),e.has("EXT_texture_filter_anisotropic")===!0){let le=e.get("EXT_texture_filter_anisotropic");if(E.magFilter===rn||E.minFilter!==hl&&E.minFilter!==Pr||E.type===Ti&&e.has("OES_texture_float_linear")===!1||a===!1&&E.type===yn&&e.has("OES_texture_half_float_linear")===!1)return;(E.anisotropy>1||i.get(E).__currentAnisotropy)&&(n.texParameterf(T,le.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(E.anisotropy,s.getMaxAnisotropy())),i.get(E).__currentAnisotropy=E.anisotropy)}}function oe(T,E){let H=!1;T.__webglInit===void 0&&(T.__webglInit=!0,E.addEventListener("dispose",R));let le=E.source,ne=u.get(le);ne===void 0&&(ne={},u.set(le,ne));let ee=B(E);if(ee!==T.__cacheKey){ne[ee]===void 0&&(ne[ee]={texture:n.createTexture(),usedTimes:0},o.memory.textures++,H=!0),ne[ee].usedTimes++;let Ce=ne[T.__cacheKey];Ce!==void 0&&(ne[T.__cacheKey].usedTimes--,Ce.usedTimes===0&&M(E)),T.__cacheKey=ee,T.__webglTexture=ne[ee].texture}return H}function Ee(T,E,H){let le=n.TEXTURE_2D;(E.isDataArrayTexture||E.isCompressedArrayTexture)&&(le=n.TEXTURE_2D_ARRAY),E.isData3DTexture&&(le=n.TEXTURE_3D);let ne=oe(T,E),ee=E.source;t.bindTexture(le,T.__webglTexture,n.TEXTURE0+H);let Ce=i.get(ee);if(ee.version!==Ce.__version||ne===!0){t.activeTexture(n.TEXTURE0+H);let Me=ht.getPrimaries(ht.workingColorSpace),Te=E.colorSpace===ln?null:ht.getPrimaries(E.colorSpace),Fe=E.colorSpace===ln||Me===Te?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,E.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,E.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,E.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,Fe);let qe=p(E)&&m(E.image)===!1,ie=v(E.image,qe,!1,s.maxTextureSize);ie=Se(E,ie);let et=m(ie)||a,L=r.convert(E.format,E.colorSpace),se=r.convert(E.type),ye=S(E.internalFormat,L,se,E.colorSpace,E.isVideoTexture);q(le,E,et);let de,De=E.mipmaps,tt=a&&E.isVideoTexture!==!0&&ye!==Pd,ot=Ce.__version===void 0||ne===!0,je=C(E,ie,et);if(E.isDepthTexture)ye=n.DEPTH_COMPONENT,a?E.type===Ti?ye=n.DEPTH_COMPONENT32F:E.type===Si?ye=n.DEPTH_COMPONENT24:E.type===ji?ye=n.DEPTH24_STENCIL8:ye=n.DEPTH_COMPONENT16:E.type===Ti&&console.error("WebGLRenderer: Floating point depth texture requires WebGL2."),E.format===Qi&&ye===n.DEPTH_COMPONENT&&E.type!==Vc&&E.type!==Si&&(console.warn("THREE.WebGLRenderer: Use UnsignedShortType or UnsignedIntType for DepthFormat DepthTexture."),E.type=Si,se=r.convert(E.type)),E.format===Vs&&ye===n.DEPTH_COMPONENT&&(ye=n.DEPTH_STENCIL,E.type!==ji&&(console.warn("THREE.WebGLRenderer: Use UnsignedInt248Type for DepthStencilFormat DepthTexture."),E.type=ji,se=r.convert(E.type))),ot&&(tt?t.texStorage2D(n.TEXTURE_2D,1,ye,ie.width,ie.height):t.texImage2D(n.TEXTURE_2D,0,ye,ie.width,ie.height,0,L,se,null));else if(E.isDataTexture)if(De.length>0&&et){tt&&ot&&t.texStorage2D(n.TEXTURE_2D,je,ye,De[0].width,De[0].height);for(let ge=0,O=De.length;ge<O;ge++)de=De[ge],tt?t.texSubImage2D(n.TEXTURE_2D,ge,0,0,de.width,de.height,L,se,de.data):t.texImage2D(n.TEXTURE_2D,ge,ye,de.width,de.height,0,L,se,de.data);E.generateMipmaps=!1}else tt?(ot&&t.texStorage2D(n.TEXTURE_2D,je,ye,ie.width,ie.height),t.texSubImage2D(n.TEXTURE_2D,0,0,0,ie.width,ie.height,L,se,ie.data)):t.texImage2D(n.TEXTURE_2D,0,ye,ie.width,ie.height,0,L,se,ie.data);else if(E.isCompressedTexture)if(E.isCompressedArrayTexture){tt&&ot&&t.texStorage3D(n.TEXTURE_2D_ARRAY,je,ye,De[0].width,De[0].height,ie.depth);for(let ge=0,O=De.length;ge<O;ge++)de=De[ge],E.format!==Fn?L!==null?tt?t.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,ge,0,0,0,de.width,de.height,ie.depth,L,de.data,0,0):t.compressedTexImage3D(n.TEXTURE_2D_ARRAY,ge,ye,de.width,de.height,ie.depth,0,de.data,0,0):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):tt?t.texSubImage3D(n.TEXTURE_2D_ARRAY,ge,0,0,0,de.width,de.height,ie.depth,L,se,de.data):t.texImage3D(n.TEXTURE_2D_ARRAY,ge,ye,de.width,de.height,ie.depth,0,L,se,de.data)}else{tt&&ot&&t.texStorage2D(n.TEXTURE_2D,je,ye,De[0].width,De[0].height);for(let ge=0,O=De.length;ge<O;ge++)de=De[ge],E.format!==Fn?L!==null?tt?t.compressedTexSubImage2D(n.TEXTURE_2D,ge,0,0,de.width,de.height,L,de.data):t.compressedTexImage2D(n.TEXTURE_2D,ge,ye,de.width,de.height,0,de.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):tt?t.texSubImage2D(n.TEXTURE_2D,ge,0,0,de.width,de.height,L,se,de.data):t.texImage2D(n.TEXTURE_2D,ge,ye,de.width,de.height,0,L,se,de.data)}else if(E.isDataArrayTexture)tt?(ot&&t.texStorage3D(n.TEXTURE_2D_ARRAY,je,ye,ie.width,ie.height,ie.depth),t.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,0,ie.width,ie.height,ie.depth,L,se,ie.data)):t.texImage3D(n.TEXTURE_2D_ARRAY,0,ye,ie.width,ie.height,ie.depth,0,L,se,ie.data);else if(E.isData3DTexture)tt?(ot&&t.texStorage3D(n.TEXTURE_3D,je,ye,ie.width,ie.height,ie.depth),t.texSubImage3D(n.TEXTURE_3D,0,0,0,0,ie.width,ie.height,ie.depth,L,se,ie.data)):t.texImage3D(n.TEXTURE_3D,0,ye,ie.width,ie.height,ie.depth,0,L,se,ie.data);else if(E.isFramebufferTexture){if(ot)if(tt)t.texStorage2D(n.TEXTURE_2D,je,ye,ie.width,ie.height);else{let ge=ie.width,O=ie.height;for(let pe=0;pe<je;pe++)t.texImage2D(n.TEXTURE_2D,pe,ye,ge,O,0,L,se,null),ge>>=1,O>>=1}}else if(De.length>0&&et){tt&&ot&&t.texStorage2D(n.TEXTURE_2D,je,ye,De[0].width,De[0].height);for(let ge=0,O=De.length;ge<O;ge++)de=De[ge],tt?t.texSubImage2D(n.TEXTURE_2D,ge,0,0,L,se,de):t.texImage2D(n.TEXTURE_2D,ge,ye,L,se,de);E.generateMipmaps=!1}else tt?(ot&&t.texStorage2D(n.TEXTURE_2D,je,ye,ie.width,ie.height),t.texSubImage2D(n.TEXTURE_2D,0,0,0,L,se,ie)):t.texImage2D(n.TEXTURE_2D,0,ye,L,se,ie);x(E,et)&&_(le),Ce.__version=ee.version,E.onUpdate&&E.onUpdate(E)}T.__version=E.version}function Ie(T,E,H){if(E.image.length!==6)return;let le=oe(T,E),ne=E.source;t.bindTexture(n.TEXTURE_CUBE_MAP,T.__webglTexture,n.TEXTURE0+H);let ee=i.get(ne);if(ne.version!==ee.__version||le===!0){t.activeTexture(n.TEXTURE0+H);let Ce=ht.getPrimaries(ht.workingColorSpace),Me=E.colorSpace===ln?null:ht.getPrimaries(E.colorSpace),Te=E.colorSpace===ln||Ce===Me?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,E.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,E.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,E.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,Te);let Fe=E.isCompressedTexture||E.image[0].isCompressedTexture,qe=E.image[0]&&E.image[0].isDataTexture,ie=[];for(let ge=0;ge<6;ge++)!Fe&&!qe?ie[ge]=v(E.image[ge],!1,!0,s.maxCubemapSize):ie[ge]=qe?E.image[ge].image:E.image[ge],ie[ge]=Se(E,ie[ge]);let et=ie[0],L=m(et)||a,se=r.convert(E.format,E.colorSpace),ye=r.convert(E.type),de=S(E.internalFormat,se,ye,E.colorSpace),De=a&&E.isVideoTexture!==!0,tt=ee.__version===void 0||le===!0,ot=C(E,et,L);q(n.TEXTURE_CUBE_MAP,E,L);let je;if(Fe){De&&tt&&t.texStorage2D(n.TEXTURE_CUBE_MAP,ot,de,et.width,et.height);for(let ge=0;ge<6;ge++){je=ie[ge].mipmaps;for(let O=0;O<je.length;O++){let pe=je[O];E.format!==Fn?se!==null?De?t.compressedTexSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ge,O,0,0,pe.width,pe.height,se,pe.data):t.compressedTexImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ge,O,de,pe.width,pe.height,0,pe.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):De?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ge,O,0,0,pe.width,pe.height,se,ye,pe.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ge,O,de,pe.width,pe.height,0,se,ye,pe.data)}}}else{je=E.mipmaps,De&&tt&&(je.length>0&&ot++,t.texStorage2D(n.TEXTURE_CUBE_MAP,ot,de,ie[0].width,ie[0].height));for(let ge=0;ge<6;ge++)if(qe){De?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ge,0,0,0,ie[ge].width,ie[ge].height,se,ye,ie[ge].data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ge,0,de,ie[ge].width,ie[ge].height,0,se,ye,ie[ge].data);for(let O=0;O<je.length;O++){let me=je[O].image[ge].image;De?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ge,O+1,0,0,me.width,me.height,se,ye,me.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ge,O+1,de,me.width,me.height,0,se,ye,me.data)}}else{De?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ge,0,0,0,se,ye,ie[ge]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ge,0,de,se,ye,ie[ge]);for(let O=0;O<je.length;O++){let pe=je[O];De?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ge,O+1,0,0,se,ye,pe.image[ge]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ge,O+1,de,se,ye,pe.image[ge])}}}x(E,L)&&_(n.TEXTURE_CUBE_MAP),ee.__version=ne.version,E.onUpdate&&E.onUpdate(E)}T.__version=E.version}function Ae(T,E,H,le,ne,ee){let Ce=r.convert(H.format,H.colorSpace),Me=r.convert(H.type),Te=S(H.internalFormat,Ce,Me,H.colorSpace);if(!i.get(E).__hasExternalTextures){let qe=Math.max(1,E.width>>ee),ie=Math.max(1,E.height>>ee);ne===n.TEXTURE_3D||ne===n.TEXTURE_2D_ARRAY?t.texImage3D(ne,ee,Te,qe,ie,E.depth,0,Ce,Me,null):t.texImage2D(ne,ee,Te,qe,ie,0,Ce,Me,null)}t.bindFramebuffer(n.FRAMEBUFFER,T),K(E)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,le,ne,i.get(H).__webglTexture,0,ue(E)):(ne===n.TEXTURE_2D||ne>=n.TEXTURE_CUBE_MAP_POSITIVE_X&&ne<=n.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&n.framebufferTexture2D(n.FRAMEBUFFER,le,ne,i.get(H).__webglTexture,ee),t.bindFramebuffer(n.FRAMEBUFFER,null)}function ke(T,E,H){if(n.bindRenderbuffer(n.RENDERBUFFER,T),E.depthBuffer&&!E.stencilBuffer){let le=a===!0?n.DEPTH_COMPONENT24:n.DEPTH_COMPONENT16;if(H||K(E)){let ne=E.depthTexture;ne&&ne.isDepthTexture&&(ne.type===Ti?le=n.DEPTH_COMPONENT32F:ne.type===Si&&(le=n.DEPTH_COMPONENT24));let ee=ue(E);K(E)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,ee,le,E.width,E.height):n.renderbufferStorageMultisample(n.RENDERBUFFER,ee,le,E.width,E.height)}else n.renderbufferStorage(n.RENDERBUFFER,le,E.width,E.height);n.framebufferRenderbuffer(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.RENDERBUFFER,T)}else if(E.depthBuffer&&E.stencilBuffer){let le=ue(E);H&&K(E)===!1?n.renderbufferStorageMultisample(n.RENDERBUFFER,le,n.DEPTH24_STENCIL8,E.width,E.height):K(E)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,le,n.DEPTH24_STENCIL8,E.width,E.height):n.renderbufferStorage(n.RENDERBUFFER,n.DEPTH_STENCIL,E.width,E.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.RENDERBUFFER,T)}else{let le=E.isWebGLMultipleRenderTargets===!0?E.texture:[E.texture];for(let ne=0;ne<le.length;ne++){let ee=le[ne],Ce=r.convert(ee.format,ee.colorSpace),Me=r.convert(ee.type),Te=S(ee.internalFormat,Ce,Me,ee.colorSpace),Fe=ue(E);H&&K(E)===!1?n.renderbufferStorageMultisample(n.RENDERBUFFER,Fe,Te,E.width,E.height):K(E)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,Fe,Te,E.width,E.height):n.renderbufferStorage(n.RENDERBUFFER,Te,E.width,E.height)}}n.bindRenderbuffer(n.RENDERBUFFER,null)}function Ge(T,E){if(E&&E.isWebGLCubeRenderTarget)throw new Error("Depth Texture with cube render targets is not supported");if(t.bindFramebuffer(n.FRAMEBUFFER,T),!(E.depthTexture&&E.depthTexture.isDepthTexture))throw new Error("renderTarget.depthTexture must be an instance of THREE.DepthTexture");(!i.get(E.depthTexture).__webglTexture||E.depthTexture.image.width!==E.width||E.depthTexture.image.height!==E.height)&&(E.depthTexture.image.width=E.width,E.depthTexture.image.height=E.height,E.depthTexture.needsUpdate=!0),W(E.depthTexture,0);let le=i.get(E.depthTexture).__webglTexture,ne=ue(E);if(E.depthTexture.format===Qi)K(E)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,le,0,ne):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,le,0);else if(E.depthTexture.format===Vs)K(E)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,le,0,ne):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,le,0);else throw new Error("Unknown depthTexture format")}function Pe(T){let E=i.get(T),H=T.isWebGLCubeRenderTarget===!0;if(T.depthTexture&&!E.__autoAllocateDepthBuffer){if(H)throw new Error("target.depthTexture not supported in Cube render targets");Ge(E.__webglFramebuffer,T)}else if(H){E.__webglDepthbuffer=[];for(let le=0;le<6;le++)t.bindFramebuffer(n.FRAMEBUFFER,E.__webglFramebuffer[le]),E.__webglDepthbuffer[le]=n.createRenderbuffer(),ke(E.__webglDepthbuffer[le],T,!1)}else t.bindFramebuffer(n.FRAMEBUFFER,E.__webglFramebuffer),E.__webglDepthbuffer=n.createRenderbuffer(),ke(E.__webglDepthbuffer,T,!1);t.bindFramebuffer(n.FRAMEBUFFER,null)}function We(T,E,H){let le=i.get(T);E!==void 0&&Ae(le.__webglFramebuffer,T,T.texture,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,0),H!==void 0&&Pe(T)}function U(T){let E=T.texture,H=i.get(T),le=i.get(E);T.addEventListener("dispose",I),T.isWebGLMultipleRenderTargets!==!0&&(le.__webglTexture===void 0&&(le.__webglTexture=n.createTexture()),le.__version=E.version,o.memory.textures++);let ne=T.isWebGLCubeRenderTarget===!0,ee=T.isWebGLMultipleRenderTargets===!0,Ce=m(T)||a;if(ne){H.__webglFramebuffer=[];for(let Me=0;Me<6;Me++)if(a&&E.mipmaps&&E.mipmaps.length>0){H.__webglFramebuffer[Me]=[];for(let Te=0;Te<E.mipmaps.length;Te++)H.__webglFramebuffer[Me][Te]=n.createFramebuffer()}else H.__webglFramebuffer[Me]=n.createFramebuffer()}else{if(a&&E.mipmaps&&E.mipmaps.length>0){H.__webglFramebuffer=[];for(let Me=0;Me<E.mipmaps.length;Me++)H.__webglFramebuffer[Me]=n.createFramebuffer()}else H.__webglFramebuffer=n.createFramebuffer();if(ee)if(s.drawBuffers){let Me=T.texture;for(let Te=0,Fe=Me.length;Te<Fe;Te++){let qe=i.get(Me[Te]);qe.__webglTexture===void 0&&(qe.__webglTexture=n.createTexture(),o.memory.textures++)}}else console.warn("THREE.WebGLRenderer: WebGLMultipleRenderTargets can only be used with WebGL2 or WEBGL_draw_buffers extension.");if(a&&T.samples>0&&K(T)===!1){let Me=ee?E:[E];H.__webglMultisampledFramebuffer=n.createFramebuffer(),H.__webglColorRenderbuffer=[],t.bindFramebuffer(n.FRAMEBUFFER,H.__webglMultisampledFramebuffer);for(let Te=0;Te<Me.length;Te++){let Fe=Me[Te];H.__webglColorRenderbuffer[Te]=n.createRenderbuffer(),n.bindRenderbuffer(n.RENDERBUFFER,H.__webglColorRenderbuffer[Te]);let qe=r.convert(Fe.format,Fe.colorSpace),ie=r.convert(Fe.type),et=S(Fe.internalFormat,qe,ie,Fe.colorSpace,T.isXRRenderTarget===!0),L=ue(T);n.renderbufferStorageMultisample(n.RENDERBUFFER,L,et,T.width,T.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+Te,n.RENDERBUFFER,H.__webglColorRenderbuffer[Te])}n.bindRenderbuffer(n.RENDERBUFFER,null),T.depthBuffer&&(H.__webglDepthRenderbuffer=n.createRenderbuffer(),ke(H.__webglDepthRenderbuffer,T,!0)),t.bindFramebuffer(n.FRAMEBUFFER,null)}}if(ne){t.bindTexture(n.TEXTURE_CUBE_MAP,le.__webglTexture),q(n.TEXTURE_CUBE_MAP,E,Ce);for(let Me=0;Me<6;Me++)if(a&&E.mipmaps&&E.mipmaps.length>0)for(let Te=0;Te<E.mipmaps.length;Te++)Ae(H.__webglFramebuffer[Me][Te],T,E,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+Me,Te);else Ae(H.__webglFramebuffer[Me],T,E,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+Me,0);x(E,Ce)&&_(n.TEXTURE_CUBE_MAP),t.unbindTexture()}else if(ee){let Me=T.texture;for(let Te=0,Fe=Me.length;Te<Fe;Te++){let qe=Me[Te],ie=i.get(qe);t.bindTexture(n.TEXTURE_2D,ie.__webglTexture),q(n.TEXTURE_2D,qe,Ce),Ae(H.__webglFramebuffer,T,qe,n.COLOR_ATTACHMENT0+Te,n.TEXTURE_2D,0),x(qe,Ce)&&_(n.TEXTURE_2D)}t.unbindTexture()}else{let Me=n.TEXTURE_2D;if((T.isWebGL3DRenderTarget||T.isWebGLArrayRenderTarget)&&(a?Me=T.isWebGL3DRenderTarget?n.TEXTURE_3D:n.TEXTURE_2D_ARRAY:console.error("THREE.WebGLTextures: THREE.Data3DTexture and THREE.DataArrayTexture only supported with WebGL2.")),t.bindTexture(Me,le.__webglTexture),q(Me,E,Ce),a&&E.mipmaps&&E.mipmaps.length>0)for(let Te=0;Te<E.mipmaps.length;Te++)Ae(H.__webglFramebuffer[Te],T,E,n.COLOR_ATTACHMENT0,Me,Te);else Ae(H.__webglFramebuffer,T,E,n.COLOR_ATTACHMENT0,Me,0);x(E,Ce)&&_(Me),t.unbindTexture()}T.depthBuffer&&Pe(T)}function fe(T){let E=m(T)||a,H=T.isWebGLMultipleRenderTargets===!0?T.texture:[T.texture];for(let le=0,ne=H.length;le<ne;le++){let ee=H[le];if(x(ee,E)){let Ce=T.isWebGLCubeRenderTarget?n.TEXTURE_CUBE_MAP:n.TEXTURE_2D,Me=i.get(ee).__webglTexture;t.bindTexture(Ce,Me),_(Ce),t.unbindTexture()}}}function $(T){if(a&&T.samples>0&&K(T)===!1){let E=T.isWebGLMultipleRenderTargets?T.texture:[T.texture],H=T.width,le=T.height,ne=n.COLOR_BUFFER_BIT,ee=[],Ce=T.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,Me=i.get(T),Te=T.isWebGLMultipleRenderTargets===!0;if(Te)for(let Fe=0;Fe<E.length;Fe++)t.bindFramebuffer(n.FRAMEBUFFER,Me.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+Fe,n.RENDERBUFFER,null),t.bindFramebuffer(n.FRAMEBUFFER,Me.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+Fe,n.TEXTURE_2D,null,0);t.bindFramebuffer(n.READ_FRAMEBUFFER,Me.__webglMultisampledFramebuffer),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,Me.__webglFramebuffer);for(let Fe=0;Fe<E.length;Fe++){ee.push(n.COLOR_ATTACHMENT0+Fe),T.depthBuffer&&ee.push(Ce);let qe=Me.__ignoreDepthValues!==void 0?Me.__ignoreDepthValues:!1;if(qe===!1&&(T.depthBuffer&&(ne|=n.DEPTH_BUFFER_BIT),T.stencilBuffer&&(ne|=n.STENCIL_BUFFER_BIT)),Te&&n.framebufferRenderbuffer(n.READ_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.RENDERBUFFER,Me.__webglColorRenderbuffer[Fe]),qe===!0&&(n.invalidateFramebuffer(n.READ_FRAMEBUFFER,[Ce]),n.invalidateFramebuffer(n.DRAW_FRAMEBUFFER,[Ce])),Te){let ie=i.get(E[Fe]).__webglTexture;n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,ie,0)}n.blitFramebuffer(0,0,H,le,0,0,H,le,ne,n.NEAREST),c&&n.invalidateFramebuffer(n.READ_FRAMEBUFFER,ee)}if(t.bindFramebuffer(n.READ_FRAMEBUFFER,null),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),Te)for(let Fe=0;Fe<E.length;Fe++){t.bindFramebuffer(n.FRAMEBUFFER,Me.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+Fe,n.RENDERBUFFER,Me.__webglColorRenderbuffer[Fe]);let qe=i.get(E[Fe]).__webglTexture;t.bindFramebuffer(n.FRAMEBUFFER,Me.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+Fe,n.TEXTURE_2D,qe,0)}t.bindFramebuffer(n.DRAW_FRAMEBUFFER,Me.__webglMultisampledFramebuffer)}}function ue(T){return Math.min(s.maxSamples,T.samples)}function K(T){let E=i.get(T);return a&&T.samples>0&&e.has("WEBGL_multisampled_render_to_texture")===!0&&E.__useRenderToTexture!==!1}function Le(T){let E=o.render.frame;h.get(T)!==E&&(h.set(T,E),T.update())}function Se(T,E){let H=T.colorSpace,le=T.format,ne=T.type;return T.isCompressedTexture===!0||T.isVideoTexture===!0||T.format===jl||H!==ci&&H!==ln&&(ht.getTransfer(H)===mt?a===!1?e.has("EXT_sRGB")===!0&&le===Fn?(T.format=jl,T.minFilter=wn,T.generateMipmaps=!1):E=Qo.sRGBToLinear(E):(le!==Fn||ne!==Ci)&&console.warn("THREE.WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):console.error("THREE.WebGLTextures: Unsupported texture color space:",H)),E}this.allocateTextureUnit=N,this.resetTextureUnits=Z,this.setTexture2D=W,this.setTexture2DArray=Q,this.setTexture3D=j,this.setTextureCube=J,this.rebindTextures=We,this.setupRenderTarget=U,this.updateRenderTargetMipmap=fe,this.updateMultisampleRenderTarget=$,this.setupDepthRenderbuffer=Pe,this.setupFrameBufferTexture=Ae,this.useMultisampledRTT=K}function Wy(n,e,t){let i=t.isWebGL2;function s(r,o=ln){let a,l=ht.getTransfer(o);if(r===Ci)return n.UNSIGNED_BYTE;if(r===Td)return n.UNSIGNED_SHORT_4_4_4_4;if(r===wd)return n.UNSIGNED_SHORT_5_5_5_1;if(r===Tp)return n.BYTE;if(r===wp)return n.SHORT;if(r===Vc)return n.UNSIGNED_SHORT;if(r===Sd)return n.INT;if(r===Si)return n.UNSIGNED_INT;if(r===Ti)return n.FLOAT;if(r===yn)return i?n.HALF_FLOAT:(a=e.get("OES_texture_half_float"),a!==null?a.HALF_FLOAT_OES:null);if(r===Ap)return n.ALPHA;if(r===Fn)return n.RGBA;if(r===Rp)return n.LUMINANCE;if(r===Cp)return n.LUMINANCE_ALPHA;if(r===Qi)return n.DEPTH_COMPONENT;if(r===Vs)return n.DEPTH_STENCIL;if(r===jl)return a=e.get("EXT_sRGB"),a!==null?a.SRGB_ALPHA_EXT:null;if(r===Pp)return n.RED;if(r===Ad)return n.RED_INTEGER;if(r===Ip)return n.RG;if(r===Rd)return n.RG_INTEGER;if(r===Cd)return n.RGBA_INTEGER;if(r===ul||r===dl||r===fl||r===pl)if(l===mt)if(a=e.get("WEBGL_compressed_texture_s3tc_srgb"),a!==null){if(r===ul)return a.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(r===dl)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(r===fl)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(r===pl)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(a=e.get("WEBGL_compressed_texture_s3tc"),a!==null){if(r===ul)return a.COMPRESSED_RGB_S3TC_DXT1_EXT;if(r===dl)return a.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(r===fl)return a.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(r===pl)return a.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(r===Yh||r===Zh||r===Jh||r===$h)if(a=e.get("WEBGL_compressed_texture_pvrtc"),a!==null){if(r===Yh)return a.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(r===Zh)return a.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(r===Jh)return a.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(r===$h)return a.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(r===Pd)return a=e.get("WEBGL_compressed_texture_etc1"),a!==null?a.COMPRESSED_RGB_ETC1_WEBGL:null;if(r===Kh||r===jh)if(a=e.get("WEBGL_compressed_texture_etc"),a!==null){if(r===Kh)return l===mt?a.COMPRESSED_SRGB8_ETC2:a.COMPRESSED_RGB8_ETC2;if(r===jh)return l===mt?a.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:a.COMPRESSED_RGBA8_ETC2_EAC}else return null;if(r===Qh||r===eu||r===tu||r===nu||r===iu||r===su||r===ru||r===ou||r===au||r===lu||r===cu||r===hu||r===uu||r===du)if(a=e.get("WEBGL_compressed_texture_astc"),a!==null){if(r===Qh)return l===mt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:a.COMPRESSED_RGBA_ASTC_4x4_KHR;if(r===eu)return l===mt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:a.COMPRESSED_RGBA_ASTC_5x4_KHR;if(r===tu)return l===mt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:a.COMPRESSED_RGBA_ASTC_5x5_KHR;if(r===nu)return l===mt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:a.COMPRESSED_RGBA_ASTC_6x5_KHR;if(r===iu)return l===mt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:a.COMPRESSED_RGBA_ASTC_6x6_KHR;if(r===su)return l===mt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:a.COMPRESSED_RGBA_ASTC_8x5_KHR;if(r===ru)return l===mt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:a.COMPRESSED_RGBA_ASTC_8x6_KHR;if(r===ou)return l===mt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:a.COMPRESSED_RGBA_ASTC_8x8_KHR;if(r===au)return l===mt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:a.COMPRESSED_RGBA_ASTC_10x5_KHR;if(r===lu)return l===mt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:a.COMPRESSED_RGBA_ASTC_10x6_KHR;if(r===cu)return l===mt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:a.COMPRESSED_RGBA_ASTC_10x8_KHR;if(r===hu)return l===mt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:a.COMPRESSED_RGBA_ASTC_10x10_KHR;if(r===uu)return l===mt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:a.COMPRESSED_RGBA_ASTC_12x10_KHR;if(r===du)return l===mt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:a.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(r===ml||r===fu||r===pu)if(a=e.get("EXT_texture_compression_bptc"),a!==null){if(r===ml)return l===mt?a.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:a.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(r===fu)return a.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(r===pu)return a.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(r===Lp||r===mu||r===gu||r===_u)if(a=e.get("EXT_texture_compression_rgtc"),a!==null){if(r===ml)return a.COMPRESSED_RED_RGTC1_EXT;if(r===mu)return a.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(r===gu)return a.COMPRESSED_RED_GREEN_RGTC2_EXT;if(r===_u)return a.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return r===ji?i?n.UNSIGNED_INT_24_8:(a=e.get("WEBGL_depth_texture"),a!==null?a.UNSIGNED_INT_24_8_WEBGL:null):n[r]!==void 0?n[r]:null}return{convert:s}}var dc=class extends $t{constructor(e=[]){super(),this.isArrayCamera=!0,this.cameras=e}},wi=class extends qt{constructor(){super(),this.isGroup=!0,this.type="Group"}},Xy={type:"move"},wr=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new wi,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new wi,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new b,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new b),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new wi,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new b,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new b),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){let t=this._hand;if(t)for(let i of e.hand.values())this._getHandJoint(t,i)}return this.dispatchEvent({type:"connected",data:e}),this}disconnect(e){return this.dispatchEvent({type:"disconnected",data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,i){let s=null,r=null,o=null,a=this._targetRay,l=this._grip,c=this._hand;if(e&&t.session.visibilityState!=="visible-blurred"){if(c&&e.hand){o=!0;for(let v of e.hand.values()){let m=t.getJointPose(v,i),p=this._getHandJoint(c,v);m!==null&&(p.matrix.fromArray(m.transform.matrix),p.matrix.decompose(p.position,p.rotation,p.scale),p.matrixWorldNeedsUpdate=!0,p.jointRadius=m.radius),p.visible=m!==null}let h=c.joints["index-finger-tip"],d=c.joints["thumb-tip"],u=h.position.distanceTo(d.position),f=.02,g=.005;c.inputState.pinching&&u>f+g?(c.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:e.handedness,target:this})):!c.inputState.pinching&&u<=f-g&&(c.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:e.handedness,target:this}))}else l!==null&&e.gripSpace&&(r=t.getPose(e.gripSpace,i),r!==null&&(l.matrix.fromArray(r.transform.matrix),l.matrix.decompose(l.position,l.rotation,l.scale),l.matrixWorldNeedsUpdate=!0,r.linearVelocity?(l.hasLinearVelocity=!0,l.linearVelocity.copy(r.linearVelocity)):l.hasLinearVelocity=!1,r.angularVelocity?(l.hasAngularVelocity=!0,l.angularVelocity.copy(r.angularVelocity)):l.hasAngularVelocity=!1));a!==null&&(s=t.getPose(e.targetRaySpace,i),s===null&&r!==null&&(s=r),s!==null&&(a.matrix.fromArray(s.transform.matrix),a.matrix.decompose(a.position,a.rotation,a.scale),a.matrixWorldNeedsUpdate=!0,s.linearVelocity?(a.hasLinearVelocity=!0,a.linearVelocity.copy(s.linearVelocity)):a.hasLinearVelocity=!1,s.angularVelocity?(a.hasAngularVelocity=!0,a.angularVelocity.copy(s.angularVelocity)):a.hasAngularVelocity=!1,this.dispatchEvent(Xy)))}return a!==null&&(a.visible=s!==null),l!==null&&(l.visible=r!==null),c!==null&&(c.visible=o!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){let i=new wi;i.matrixAutoUpdate=!1,i.visible=!1,e.joints[t.jointName]=i,e.add(i)}return e.joints[t.jointName]}},fc=class extends Jn{constructor(e,t){super();let i=this,s=null,r=1,o=null,a="local-floor",l=1,c=null,h=null,d=null,u=null,f=null,g=null,v=t.getContextAttributes(),m=null,p=null,x=[],_=[],S=new Y,C=null,A=new $t;A.layers.enable(1),A.viewport=new Mt;let R=new $t;R.layers.enable(2),R.viewport=new Mt;let I=[A,R],y=new dc;y.layers.enable(1),y.layers.enable(2);let M=null,D=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(q){let oe=x[q];return oe===void 0&&(oe=new wr,x[q]=oe),oe.getTargetRaySpace()},this.getControllerGrip=function(q){let oe=x[q];return oe===void 0&&(oe=new wr,x[q]=oe),oe.getGripSpace()},this.getHand=function(q){let oe=x[q];return oe===void 0&&(oe=new wr,x[q]=oe),oe.getHandSpace()};function F(q){let oe=_.indexOf(q.inputSource);if(oe===-1)return;let Ee=x[oe];Ee!==void 0&&(Ee.update(q.inputSource,q.frame,c||o),Ee.dispatchEvent({type:q.type,data:q.inputSource}))}function Z(){s.removeEventListener("select",F),s.removeEventListener("selectstart",F),s.removeEventListener("selectend",F),s.removeEventListener("squeeze",F),s.removeEventListener("squeezestart",F),s.removeEventListener("squeezeend",F),s.removeEventListener("end",Z),s.removeEventListener("inputsourceschange",N);for(let q=0;q<x.length;q++){let oe=_[q];oe!==null&&(_[q]=null,x[q].disconnect(oe))}M=null,D=null,e.setRenderTarget(m),f=null,u=null,d=null,s=null,p=null,be.stop(),i.isPresenting=!1,e.setPixelRatio(C),e.setSize(S.width,S.height,!1),i.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(q){r=q,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(q){a=q,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return c||o},this.setReferenceSpace=function(q){c=q},this.getBaseLayer=function(){return u!==null?u:f},this.getBinding=function(){return d},this.getFrame=function(){return g},this.getSession=function(){return s},this.setSession=async function(q){if(s=q,s!==null){if(m=e.getRenderTarget(),s.addEventListener("select",F),s.addEventListener("selectstart",F),s.addEventListener("selectend",F),s.addEventListener("squeeze",F),s.addEventListener("squeezestart",F),s.addEventListener("squeezeend",F),s.addEventListener("end",Z),s.addEventListener("inputsourceschange",N),v.xrCompatible!==!0&&await t.makeXRCompatible(),C=e.getPixelRatio(),e.getSize(S),s.renderState.layers===void 0||e.capabilities.isWebGL2===!1){let oe={antialias:s.renderState.layers===void 0?v.antialias:!0,alpha:!0,depth:v.depth,stencil:v.stencil,framebufferScaleFactor:r};f=new XRWebGLLayer(s,t,oe),s.updateRenderState({baseLayer:f}),e.setPixelRatio(1),e.setSize(f.framebufferWidth,f.framebufferHeight,!1),p=new Xt(f.framebufferWidth,f.framebufferHeight,{format:Fn,type:Ci,colorSpace:e.outputColorSpace,stencilBuffer:v.stencil})}else{let oe=null,Ee=null,Ie=null;v.depth&&(Ie=v.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,oe=v.stencil?Vs:Qi,Ee=v.stencil?ji:Si);let Ae={colorFormat:t.RGBA8,depthFormat:Ie,scaleFactor:r};d=new XRWebGLBinding(s,t),u=d.createProjectionLayer(Ae),s.updateRenderState({layers:[u]}),e.setPixelRatio(1),e.setSize(u.textureWidth,u.textureHeight,!1),p=new Xt(u.textureWidth,u.textureHeight,{format:Fn,type:Ci,depthTexture:new aa(u.textureWidth,u.textureHeight,Ee,void 0,void 0,void 0,void 0,void 0,void 0,oe),stencilBuffer:v.stencil,colorSpace:e.outputColorSpace,samples:v.antialias?4:0});let ke=e.properties.get(p);ke.__ignoreDepthValues=u.ignoreDepthValues}p.isXRRenderTarget=!0,this.setFoveation(l),c=null,o=await s.requestReferenceSpace(a),be.setContext(s),be.start(),i.isPresenting=!0,i.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(s!==null)return s.environmentBlendMode};function N(q){for(let oe=0;oe<q.removed.length;oe++){let Ee=q.removed[oe],Ie=_.indexOf(Ee);Ie>=0&&(_[Ie]=null,x[Ie].disconnect(Ee))}for(let oe=0;oe<q.added.length;oe++){let Ee=q.added[oe],Ie=_.indexOf(Ee);if(Ie===-1){for(let ke=0;ke<x.length;ke++)if(ke>=_.length){_.push(Ee),Ie=ke;break}else if(_[ke]===null){_[ke]=Ee,Ie=ke;break}if(Ie===-1)break}let Ae=x[Ie];Ae&&Ae.connect(Ee)}}let B=new b,W=new b;function Q(q,oe,Ee){B.setFromMatrixPosition(oe.matrixWorld),W.setFromMatrixPosition(Ee.matrixWorld);let Ie=B.distanceTo(W),Ae=oe.projectionMatrix.elements,ke=Ee.projectionMatrix.elements,Ge=Ae[14]/(Ae[10]-1),Pe=Ae[14]/(Ae[10]+1),We=(Ae[9]+1)/Ae[5],U=(Ae[9]-1)/Ae[5],fe=(Ae[8]-1)/Ae[0],$=(ke[8]+1)/ke[0],ue=Ge*fe,K=Ge*$,Le=Ie/(-fe+$),Se=Le*-fe;oe.matrixWorld.decompose(q.position,q.quaternion,q.scale),q.translateX(Se),q.translateZ(Le),q.matrixWorld.compose(q.position,q.quaternion,q.scale),q.matrixWorldInverse.copy(q.matrixWorld).invert();let T=Ge+Le,E=Pe+Le,H=ue-Se,le=K+(Ie-Se),ne=We*Pe/E*T,ee=U*Pe/E*T;q.projectionMatrix.makePerspective(H,le,ne,ee,T,E),q.projectionMatrixInverse.copy(q.projectionMatrix).invert()}function j(q,oe){oe===null?q.matrixWorld.copy(q.matrix):q.matrixWorld.multiplyMatrices(oe.matrixWorld,q.matrix),q.matrixWorldInverse.copy(q.matrixWorld).invert()}this.updateCamera=function(q){if(s===null)return;y.near=R.near=A.near=q.near,y.far=R.far=A.far=q.far,(M!==y.near||D!==y.far)&&(s.updateRenderState({depthNear:y.near,depthFar:y.far}),M=y.near,D=y.far);let oe=q.parent,Ee=y.cameras;j(y,oe);for(let Ie=0;Ie<Ee.length;Ie++)j(Ee[Ie],oe);Ee.length===2?Q(y,A,R):y.projectionMatrix.copy(A.projectionMatrix),J(q,y,oe)};function J(q,oe,Ee){Ee===null?q.matrix.copy(oe.matrixWorld):(q.matrix.copy(Ee.matrixWorld),q.matrix.invert(),q.matrix.multiply(oe.matrixWorld)),q.matrix.decompose(q.position,q.quaternion,q.scale),q.updateMatrixWorld(!0),q.projectionMatrix.copy(oe.projectionMatrix),q.projectionMatrixInverse.copy(oe.projectionMatrixInverse),q.isPerspectiveCamera&&(q.fov=Ir*2*Math.atan(1/q.projectionMatrix.elements[5]),q.zoom=1)}this.getCamera=function(){return y},this.getFoveation=function(){if(!(u===null&&f===null))return l},this.setFoveation=function(q){l=q,u!==null&&(u.fixedFoveation=q),f!==null&&f.fixedFoveation!==void 0&&(f.fixedFoveation=q)};let re=null;function ae(q,oe){if(h=oe.getViewerPose(c||o),g=oe,h!==null){let Ee=h.views;f!==null&&(e.setRenderTargetFramebuffer(p,f.framebuffer),e.setRenderTarget(p));let Ie=!1;Ee.length!==y.cameras.length&&(y.cameras.length=0,Ie=!0);for(let Ae=0;Ae<Ee.length;Ae++){let ke=Ee[Ae],Ge=null;if(f!==null)Ge=f.getViewport(ke);else{let We=d.getViewSubImage(u,ke);Ge=We.viewport,Ae===0&&(e.setRenderTargetTextures(p,We.colorTexture,u.ignoreDepthValues?void 0:We.depthStencilTexture),e.setRenderTarget(p))}let Pe=I[Ae];Pe===void 0&&(Pe=new $t,Pe.layers.enable(Ae),Pe.viewport=new Mt,I[Ae]=Pe),Pe.matrix.fromArray(ke.transform.matrix),Pe.matrix.decompose(Pe.position,Pe.quaternion,Pe.scale),Pe.projectionMatrix.fromArray(ke.projectionMatrix),Pe.projectionMatrixInverse.copy(Pe.projectionMatrix).invert(),Pe.viewport.set(Ge.x,Ge.y,Ge.width,Ge.height),Ae===0&&(y.matrix.copy(Pe.matrix),y.matrix.decompose(y.position,y.quaternion,y.scale)),Ie===!0&&y.cameras.push(Pe)}}for(let Ee=0;Ee<x.length;Ee++){let Ie=_[Ee],Ae=x[Ee];Ie!==null&&Ae!==void 0&&Ae.update(Ie,oe,c||o)}re&&re(q,oe),oe.detectedPlanes&&i.dispatchEvent({type:"planesdetected",data:oe}),g=null}let be=new Fd;be.setAnimationLoop(ae),this.setAnimationLoop=function(q){re=q},this.dispose=function(){}}};function qy(n,e){function t(m,p){m.matrixAutoUpdate===!0&&m.updateMatrix(),p.value.copy(m.matrix)}function i(m,p){p.color.getRGB(m.fogColor.value,Od(n)),p.isFog?(m.fogNear.value=p.near,m.fogFar.value=p.far):p.isFogExp2&&(m.fogDensity.value=p.density)}function s(m,p,x,_,S){p.isMeshBasicMaterial||p.isMeshLambertMaterial?r(m,p):p.isMeshToonMaterial?(r(m,p),d(m,p)):p.isMeshPhongMaterial?(r(m,p),h(m,p)):p.isMeshStandardMaterial?(r(m,p),u(m,p),p.isMeshPhysicalMaterial&&f(m,p,S)):p.isMeshMatcapMaterial?(r(m,p),g(m,p)):p.isMeshDepthMaterial?r(m,p):p.isMeshDistanceMaterial?(r(m,p),v(m,p)):p.isMeshNormalMaterial?r(m,p):p.isLineBasicMaterial?(o(m,p),p.isLineDashedMaterial&&a(m,p)):p.isPointsMaterial?l(m,p,x,_):p.isSpriteMaterial?c(m,p):p.isShadowMaterial?(m.color.value.copy(p.color),m.opacity.value=p.opacity):p.isShaderMaterial&&(p.uniformsNeedUpdate=!1)}function r(m,p){m.opacity.value=p.opacity,p.color&&m.diffuse.value.copy(p.color),p.emissive&&m.emissive.value.copy(p.emissive).multiplyScalar(p.emissiveIntensity),p.map&&(m.map.value=p.map,t(p.map,m.mapTransform)),p.alphaMap&&(m.alphaMap.value=p.alphaMap,t(p.alphaMap,m.alphaMapTransform)),p.bumpMap&&(m.bumpMap.value=p.bumpMap,t(p.bumpMap,m.bumpMapTransform),m.bumpScale.value=p.bumpScale,p.side===Nt&&(m.bumpScale.value*=-1)),p.normalMap&&(m.normalMap.value=p.normalMap,t(p.normalMap,m.normalMapTransform),m.normalScale.value.copy(p.normalScale),p.side===Nt&&m.normalScale.value.negate()),p.displacementMap&&(m.displacementMap.value=p.displacementMap,t(p.displacementMap,m.displacementMapTransform),m.displacementScale.value=p.displacementScale,m.displacementBias.value=p.displacementBias),p.emissiveMap&&(m.emissiveMap.value=p.emissiveMap,t(p.emissiveMap,m.emissiveMapTransform)),p.specularMap&&(m.specularMap.value=p.specularMap,t(p.specularMap,m.specularMapTransform)),p.alphaTest>0&&(m.alphaTest.value=p.alphaTest);let x=e.get(p).envMap;if(x&&(m.envMap.value=x,m.flipEnvMap.value=x.isCubeTexture&&x.isRenderTargetTexture===!1?-1:1,m.reflectivity.value=p.reflectivity,m.ior.value=p.ior,m.refractionRatio.value=p.refractionRatio),p.lightMap){m.lightMap.value=p.lightMap;let _=n._useLegacyLights===!0?Math.PI:1;m.lightMapIntensity.value=p.lightMapIntensity*_,t(p.lightMap,m.lightMapTransform)}p.aoMap&&(m.aoMap.value=p.aoMap,m.aoMapIntensity.value=p.aoMapIntensity,t(p.aoMap,m.aoMapTransform))}function o(m,p){m.diffuse.value.copy(p.color),m.opacity.value=p.opacity,p.map&&(m.map.value=p.map,t(p.map,m.mapTransform))}function a(m,p){m.dashSize.value=p.dashSize,m.totalSize.value=p.dashSize+p.gapSize,m.scale.value=p.scale}function l(m,p,x,_){m.diffuse.value.copy(p.color),m.opacity.value=p.opacity,m.size.value=p.size*x,m.scale.value=_*.5,p.map&&(m.map.value=p.map,t(p.map,m.uvTransform)),p.alphaMap&&(m.alphaMap.value=p.alphaMap,t(p.alphaMap,m.alphaMapTransform)),p.alphaTest>0&&(m.alphaTest.value=p.alphaTest)}function c(m,p){m.diffuse.value.copy(p.color),m.opacity.value=p.opacity,m.rotation.value=p.rotation,p.map&&(m.map.value=p.map,t(p.map,m.mapTransform)),p.alphaMap&&(m.alphaMap.value=p.alphaMap,t(p.alphaMap,m.alphaMapTransform)),p.alphaTest>0&&(m.alphaTest.value=p.alphaTest)}function h(m,p){m.specular.value.copy(p.specular),m.shininess.value=Math.max(p.shininess,1e-4)}function d(m,p){p.gradientMap&&(m.gradientMap.value=p.gradientMap)}function u(m,p){m.metalness.value=p.metalness,p.metalnessMap&&(m.metalnessMap.value=p.metalnessMap,t(p.metalnessMap,m.metalnessMapTransform)),m.roughness.value=p.roughness,p.roughnessMap&&(m.roughnessMap.value=p.roughnessMap,t(p.roughnessMap,m.roughnessMapTransform)),e.get(p).envMap&&(m.envMapIntensity.value=p.envMapIntensity)}function f(m,p,x){m.ior.value=p.ior,p.sheen>0&&(m.sheenColor.value.copy(p.sheenColor).multiplyScalar(p.sheen),m.sheenRoughness.value=p.sheenRoughness,p.sheenColorMap&&(m.sheenColorMap.value=p.sheenColorMap,t(p.sheenColorMap,m.sheenColorMapTransform)),p.sheenRoughnessMap&&(m.sheenRoughnessMap.value=p.sheenRoughnessMap,t(p.sheenRoughnessMap,m.sheenRoughnessMapTransform))),p.clearcoat>0&&(m.clearcoat.value=p.clearcoat,m.clearcoatRoughness.value=p.clearcoatRoughness,p.clearcoatMap&&(m.clearcoatMap.value=p.clearcoatMap,t(p.clearcoatMap,m.clearcoatMapTransform)),p.clearcoatRoughnessMap&&(m.clearcoatRoughnessMap.value=p.clearcoatRoughnessMap,t(p.clearcoatRoughnessMap,m.clearcoatRoughnessMapTransform)),p.clearcoatNormalMap&&(m.clearcoatNormalMap.value=p.clearcoatNormalMap,t(p.clearcoatNormalMap,m.clearcoatNormalMapTransform),m.clearcoatNormalScale.value.copy(p.clearcoatNormalScale),p.side===Nt&&m.clearcoatNormalScale.value.negate())),p.iridescence>0&&(m.iridescence.value=p.iridescence,m.iridescenceIOR.value=p.iridescenceIOR,m.iridescenceThicknessMinimum.value=p.iridescenceThicknessRange[0],m.iridescenceThicknessMaximum.value=p.iridescenceThicknessRange[1],p.iridescenceMap&&(m.iridescenceMap.value=p.iridescenceMap,t(p.iridescenceMap,m.iridescenceMapTransform)),p.iridescenceThicknessMap&&(m.iridescenceThicknessMap.value=p.iridescenceThicknessMap,t(p.iridescenceThicknessMap,m.iridescenceThicknessMapTransform))),p.transmission>0&&(m.transmission.value=p.transmission,m.transmissionSamplerMap.value=x.texture,m.transmissionSamplerSize.value.set(x.width,x.height),p.transmissionMap&&(m.transmissionMap.value=p.transmissionMap,t(p.transmissionMap,m.transmissionMapTransform)),m.thickness.value=p.thickness,p.thicknessMap&&(m.thicknessMap.value=p.thicknessMap,t(p.thicknessMap,m.thicknessMapTransform)),m.attenuationDistance.value=p.attenuationDistance,m.attenuationColor.value.copy(p.attenuationColor)),p.anisotropy>0&&(m.anisotropyVector.value.set(p.anisotropy*Math.cos(p.anisotropyRotation),p.anisotropy*Math.sin(p.anisotropyRotation)),p.anisotropyMap&&(m.anisotropyMap.value=p.anisotropyMap,t(p.anisotropyMap,m.anisotropyMapTransform))),m.specularIntensity.value=p.specularIntensity,m.specularColor.value.copy(p.specularColor),p.specularColorMap&&(m.specularColorMap.value=p.specularColorMap,t(p.specularColorMap,m.specularColorMapTransform)),p.specularIntensityMap&&(m.specularIntensityMap.value=p.specularIntensityMap,t(p.specularIntensityMap,m.specularIntensityMapTransform))}function g(m,p){p.matcap&&(m.matcap.value=p.matcap)}function v(m,p){let x=e.get(p).light;m.referencePosition.value.setFromMatrixPosition(x.matrixWorld),m.nearDistance.value=x.shadow.camera.near,m.farDistance.value=x.shadow.camera.far}return{refreshFogUniforms:i,refreshMaterialUniforms:s}}function Yy(n,e,t,i){let s={},r={},o=[],a=t.isWebGL2?n.getParameter(n.MAX_UNIFORM_BUFFER_BINDINGS):0;function l(x,_){let S=_.program;i.uniformBlockBinding(x,S)}function c(x,_){let S=s[x.id];S===void 0&&(g(x),S=h(x),s[x.id]=S,x.addEventListener("dispose",m));let C=_.program;i.updateUBOMapping(x,C);let A=e.render.frame;r[x.id]!==A&&(u(x),r[x.id]=A)}function h(x){let _=d();x.__bindingPointIndex=_;let S=n.createBuffer(),C=x.__size,A=x.usage;return n.bindBuffer(n.UNIFORM_BUFFER,S),n.bufferData(n.UNIFORM_BUFFER,C,A),n.bindBuffer(n.UNIFORM_BUFFER,null),n.bindBufferBase(n.UNIFORM_BUFFER,_,S),S}function d(){for(let x=0;x<a;x++)if(o.indexOf(x)===-1)return o.push(x),x;return console.error("THREE.WebGLRenderer: Maximum number of simultaneously usable uniforms groups reached."),0}function u(x){let _=s[x.id],S=x.uniforms,C=x.__cache;n.bindBuffer(n.UNIFORM_BUFFER,_);for(let A=0,R=S.length;A<R;A++){let I=Array.isArray(S[A])?S[A]:[S[A]];for(let y=0,M=I.length;y<M;y++){let D=I[y];if(f(D,A,y,C)===!0){let F=D.__offset,Z=Array.isArray(D.value)?D.value:[D.value],N=0;for(let B=0;B<Z.length;B++){let W=Z[B],Q=v(W);typeof W=="number"||typeof W=="boolean"?(D.__data[0]=W,n.bufferSubData(n.UNIFORM_BUFFER,F+N,D.__data)):W.isMatrix3?(D.__data[0]=W.elements[0],D.__data[1]=W.elements[1],D.__data[2]=W.elements[2],D.__data[3]=0,D.__data[4]=W.elements[3],D.__data[5]=W.elements[4],D.__data[6]=W.elements[5],D.__data[7]=0,D.__data[8]=W.elements[6],D.__data[9]=W.elements[7],D.__data[10]=W.elements[8],D.__data[11]=0):(W.toArray(D.__data,N),N+=Q.storage/Float32Array.BYTES_PER_ELEMENT)}n.bufferSubData(n.UNIFORM_BUFFER,F,D.__data)}}}n.bindBuffer(n.UNIFORM_BUFFER,null)}function f(x,_,S,C){let A=x.value,R=_+"_"+S;if(C[R]===void 0)return typeof A=="number"||typeof A=="boolean"?C[R]=A:C[R]=A.clone(),!0;{let I=C[R];if(typeof A=="number"||typeof A=="boolean"){if(I!==A)return C[R]=A,!0}else if(I.equals(A)===!1)return I.copy(A),!0}return!1}function g(x){let _=x.uniforms,S=0,C=16;for(let R=0,I=_.length;R<I;R++){let y=Array.isArray(_[R])?_[R]:[_[R]];for(let M=0,D=y.length;M<D;M++){let F=y[M],Z=Array.isArray(F.value)?F.value:[F.value];for(let N=0,B=Z.length;N<B;N++){let W=Z[N],Q=v(W),j=S%C;j!==0&&C-j<Q.boundary&&(S+=C-j),F.__data=new Float32Array(Q.storage/Float32Array.BYTES_PER_ELEMENT),F.__offset=S,S+=Q.storage}}}let A=S%C;return A>0&&(S+=C-A),x.__size=S,x.__cache={},this}function v(x){let _={boundary:0,storage:0};return typeof x=="number"||typeof x=="boolean"?(_.boundary=4,_.storage=4):x.isVector2?(_.boundary=8,_.storage=8):x.isVector3||x.isColor?(_.boundary=16,_.storage=12):x.isVector4?(_.boundary=16,_.storage=16):x.isMatrix3?(_.boundary=48,_.storage=48):x.isMatrix4?(_.boundary=64,_.storage=64):x.isTexture?console.warn("THREE.WebGLRenderer: Texture samplers can not be part of an uniforms group."):console.warn("THREE.WebGLRenderer: Unsupported uniform value type.",x),_}function m(x){let _=x.target;_.removeEventListener("dispose",m);let S=o.indexOf(_.__bindingPointIndex);o.splice(S,1),n.deleteBuffer(s[_.id]),delete s[_.id],delete r[_.id]}function p(){for(let x in s)n.deleteBuffer(s[x]);o=[],s={},r={}}return{bind:l,update:c,dispose:p}}var Ur=class{constructor(e={}){let{canvas:t=i0(),context:i=null,depth:s=!0,stencil:r=!0,alpha:o=!1,antialias:a=!1,premultipliedAlpha:l=!0,preserveDrawingBuffer:c=!1,powerPreference:h="default",failIfMajorPerformanceCaveat:d=!1}=e;this.isWebGLRenderer=!0;let u;i!==null?u=i.getContextAttributes().alpha:u=o;let f=new Uint32Array(4),g=new Int32Array(4),v=null,m=null,p=[],x=[];this.domElement=t,this.debug={checkShaderErrors:!0,onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this._outputColorSpace=At,this._useLegacyLights=!1,this.toneMapping=Ri,this.toneMappingExposure=1;let _=this,S=!1,C=0,A=0,R=null,I=-1,y=null,M=new Mt,D=new Mt,F=null,Z=new xe(0),N=0,B=t.width,W=t.height,Q=1,j=null,J=null,re=new Mt(0,0,B,W),ae=new Mt(0,0,B,W),be=!1,q=new Dr,oe=!1,Ee=!1,Ie=null,Ae=new vt,ke=new Y,Ge=new b,Pe={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0};function We(){return R===null?Q:1}let U=i;function fe(w,k){for(let G=0;G<w.length;G++){let X=w[G],V=t.getContext(X,k);if(V!==null)return V}return null}try{let w={alpha:!0,depth:s,stencil:r,antialias:a,premultipliedAlpha:l,preserveDrawingBuffer:c,powerPreference:h,failIfMajorPerformanceCaveat:d};if("setAttribute"in t&&t.setAttribute("data-engine",`three.js r${Oc}`),t.addEventListener("webglcontextlost",ge,!1),t.addEventListener("webglcontextrestored",O,!1),t.addEventListener("webglcontextcreationerror",pe,!1),U===null){let k=["webgl2","webgl","experimental-webgl"];if(_.isWebGL1Renderer===!0&&k.shift(),U=fe(k,w),U===null)throw fe(k)?new Error("Error creating WebGL context with your selected attributes."):new Error("Error creating WebGL context.")}typeof WebGLRenderingContext<"u"&&U instanceof WebGLRenderingContext&&console.warn("THREE.WebGLRenderer: WebGL 1 support was deprecated in r153 and will be removed in r163."),U.getShaderPrecisionFormat===void 0&&(U.getShaderPrecisionFormat=function(){return{rangeMin:1,rangeMax:1,precision:1}})}catch(w){throw console.error("THREE.WebGLRenderer: "+w.message),w}let $,ue,K,Le,Se,T,E,H,le,ne,ee,Ce,Me,Te,Fe,qe,ie,et,L,se,ye,de,De,tt;function ot(){$=new d_(U),ue=new o_(U,$,e),$.init(ue),de=new Wy(U,$,ue),K=new Vy(U,$,ue),Le=new m_(U),Se=new Py,T=new Gy(U,$,K,Se,ue,de,Le),E=new l_(_),H=new u_(_),le=new E0(U,ue),De=new s_(U,$,le,ue),ne=new f_(U,le,Le,De),ee=new v_(U,ne,le,Le),L=new y_(U,ue,T),qe=new a_(Se),Ce=new Cy(_,E,H,$,ue,De,qe),Me=new qy(_,Se),Te=new Ly,Fe=new zy($,ue),et=new i_(_,E,H,K,ee,u,l),ie=new Hy(_,ee,ue),tt=new Yy(U,Le,ue,K),se=new r_(U,$,Le,ue),ye=new p_(U,$,Le,ue),Le.programs=Ce.programs,_.capabilities=ue,_.extensions=$,_.properties=Se,_.renderLists=Te,_.shadowMap=ie,_.state=K,_.info=Le}ot();let je=new fc(_,U);this.xr=je,this.getContext=function(){return U},this.getContextAttributes=function(){return U.getContextAttributes()},this.forceContextLoss=function(){let w=$.get("WEBGL_lose_context");w&&w.loseContext()},this.forceContextRestore=function(){let w=$.get("WEBGL_lose_context");w&&w.restoreContext()},this.getPixelRatio=function(){return Q},this.setPixelRatio=function(w){w!==void 0&&(Q=w,this.setSize(B,W,!1))},this.getSize=function(w){return w.set(B,W)},this.setSize=function(w,k,G=!0){if(je.isPresenting){console.warn("THREE.WebGLRenderer: Can't change size while VR device is presenting.");return}B=w,W=k,t.width=Math.floor(w*Q),t.height=Math.floor(k*Q),G===!0&&(t.style.width=w+"px",t.style.height=k+"px"),this.setViewport(0,0,w,k)},this.getDrawingBufferSize=function(w){return w.set(B*Q,W*Q).floor()},this.setDrawingBufferSize=function(w,k,G){B=w,W=k,Q=G,t.width=Math.floor(w*G),t.height=Math.floor(k*G),this.setViewport(0,0,w,k)},this.getCurrentViewport=function(w){return w.copy(M)},this.getViewport=function(w){return w.copy(re)},this.setViewport=function(w,k,G,X){w.isVector4?re.set(w.x,w.y,w.z,w.w):re.set(w,k,G,X),K.viewport(M.copy(re).multiplyScalar(Q).floor())},this.getScissor=function(w){return w.copy(ae)},this.setScissor=function(w,k,G,X){w.isVector4?ae.set(w.x,w.y,w.z,w.w):ae.set(w,k,G,X),K.scissor(D.copy(ae).multiplyScalar(Q).floor())},this.getScissorTest=function(){return be},this.setScissorTest=function(w){K.setScissorTest(be=w)},this.setOpaqueSort=function(w){j=w},this.setTransparentSort=function(w){J=w},this.getClearColor=function(w){return w.copy(et.getClearColor())},this.setClearColor=function(){et.setClearColor.apply(et,arguments)},this.getClearAlpha=function(){return et.getClearAlpha()},this.setClearAlpha=function(){et.setClearAlpha.apply(et,arguments)},this.clear=function(w=!0,k=!0,G=!0){let X=0;if(w){let V=!1;if(R!==null){let we=R.texture.format;V=we===Cd||we===Rd||we===Ad}if(V){let we=R.texture.type,Ne=we===Ci||we===Si||we===Vc||we===ji||we===Td||we===wd,He=et.getClearColor(),Xe=et.getClearAlpha(),Qe=He.r,Ye=He.g,Je=He.b;Ne?(f[0]=Qe,f[1]=Ye,f[2]=Je,f[3]=Xe,U.clearBufferuiv(U.COLOR,0,f)):(g[0]=Qe,g[1]=Ye,g[2]=Je,g[3]=Xe,U.clearBufferiv(U.COLOR,0,g))}else X|=U.COLOR_BUFFER_BIT}k&&(X|=U.DEPTH_BUFFER_BIT),G&&(X|=U.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),U.clear(X)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.dispose=function(){t.removeEventListener("webglcontextlost",ge,!1),t.removeEventListener("webglcontextrestored",O,!1),t.removeEventListener("webglcontextcreationerror",pe,!1),Te.dispose(),Fe.dispose(),Se.dispose(),E.dispose(),H.dispose(),ee.dispose(),De.dispose(),tt.dispose(),Ce.dispose(),je.dispose(),je.removeEventListener("sessionstart",en),je.removeEventListener("sessionend",gt),Ie&&(Ie.dispose(),Ie=null),tn.stop()};function ge(w){w.preventDefault(),console.log("THREE.WebGLRenderer: Context Lost."),S=!0}function O(){console.log("THREE.WebGLRenderer: Context Restored."),S=!1;let w=Le.autoReset,k=ie.enabled,G=ie.autoUpdate,X=ie.needsUpdate,V=ie.type;ot(),Le.autoReset=w,ie.enabled=k,ie.autoUpdate=G,ie.needsUpdate=X,ie.type=V}function pe(w){console.error("THREE.WebGLRenderer: A WebGL context could not be created. Reason: ",w.statusMessage)}function me(w){let k=w.target;k.removeEventListener("dispose",me),ze(k)}function ze(w){Ue(w),Se.remove(w)}function Ue(w){let k=Se.get(w).programs;k!==void 0&&(k.forEach(function(G){Ce.releaseProgram(G)}),w.isShaderMaterial&&Ce.releaseShaderCache(w))}this.renderBufferDirect=function(w,k,G,X,V,we){k===null&&(k=Pe);let Ne=V.isMesh&&V.matrixWorld.determinant()<0,He=qf(w,k,G,X,V);K.setMaterial(X,Ne);let Xe=G.index,Qe=1;if(X.wireframe===!0){if(Xe=ne.getWireframeAttribute(G),Xe===void 0)return;Qe=2}let Ye=G.drawRange,Je=G.attributes.position,Ct=Ye.start*Qe,fn=(Ye.start+Ye.count)*Qe;we!==null&&(Ct=Math.max(Ct,we.start*Qe),fn=Math.min(fn,(we.start+we.count)*Qe)),Xe!==null?(Ct=Math.max(Ct,0),fn=Math.min(fn,Xe.count)):Je!=null&&(Ct=Math.max(Ct,0),fn=Math.min(fn,Je.count));let kt=fn-Ct;if(kt<0||kt===1/0)return;De.setup(V,X,He,G,Xe);let ei,Et=se;if(Xe!==null&&(ei=le.get(Xe),Et=ye,Et.setIndex(ei)),V.isMesh)X.wireframe===!0?(K.setLineWidth(X.wireframeLinewidth*We()),Et.setMode(U.LINES)):Et.setMode(U.TRIANGLES);else if(V.isLine){let nt=X.linewidth;nt===void 0&&(nt=1),K.setLineWidth(nt*We()),V.isLineSegments?Et.setMode(U.LINES):V.isLineLoop?Et.setMode(U.LINE_LOOP):Et.setMode(U.LINE_STRIP)}else V.isPoints?Et.setMode(U.POINTS):V.isSprite&&Et.setMode(U.TRIANGLES);if(V.isBatchedMesh)Et.renderMultiDraw(V._multiDrawStarts,V._multiDrawCounts,V._multiDrawCount);else if(V.isInstancedMesh)Et.renderInstances(Ct,kt,V.count);else if(G.isInstancedBufferGeometry){let nt=G._maxInstanceCount!==void 0?G._maxInstanceCount:1/0,ol=Math.min(G.instanceCount,nt);Et.renderInstances(Ct,kt,ol)}else Et.render(Ct,kt)};function at(w,k,G){w.transparent===!0&&w.side===Ut&&w.forceSinglePass===!1?(w.side=Nt,w.needsUpdate=!0,fo(w,k,G),w.side=Zn,w.needsUpdate=!0,fo(w,k,G),w.side=Ut):fo(w,k,G)}this.compile=function(w,k,G=null){G===null&&(G=w),m=Fe.get(G),m.init(),x.push(m),G.traverseVisible(function(V){V.isLight&&V.layers.test(k.layers)&&(m.pushLight(V),V.castShadow&&m.pushShadow(V))}),w!==G&&w.traverseVisible(function(V){V.isLight&&V.layers.test(k.layers)&&(m.pushLight(V),V.castShadow&&m.pushShadow(V))}),m.setupLights(_._useLegacyLights);let X=new Set;return w.traverse(function(V){let we=V.material;if(we)if(Array.isArray(we))for(let Ne=0;Ne<we.length;Ne++){let He=we[Ne];at(He,G,V),X.add(He)}else at(we,G,V),X.add(we)}),x.pop(),m=null,X},this.compileAsync=function(w,k,G=null){let X=this.compile(w,k,G);return new Promise(V=>{function we(){if(X.forEach(function(Ne){Se.get(Ne).currentProgram.isReady()&&X.delete(Ne)}),X.size===0){V(w);return}setTimeout(we,10)}$.get("KHR_parallel_shader_compile")!==null?we():setTimeout(we,10)})};let lt=null;function Bt(w){lt&&lt(w)}function en(){tn.stop()}function gt(){tn.start()}let tn=new Fd;tn.setAnimationLoop(Bt),typeof self<"u"&&tn.setContext(self),this.setAnimationLoop=function(w){lt=w,je.setAnimationLoop(w),w===null?tn.stop():tn.start()},je.addEventListener("sessionstart",en),je.addEventListener("sessionend",gt),this.render=function(w,k){if(k!==void 0&&k.isCamera!==!0){console.error("THREE.WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(S===!0)return;w.matrixWorldAutoUpdate===!0&&w.updateMatrixWorld(),k.parent===null&&k.matrixWorldAutoUpdate===!0&&k.updateMatrixWorld(),je.enabled===!0&&je.isPresenting===!0&&(je.cameraAutoUpdate===!0&&je.updateCamera(k),k=je.getCamera()),w.isScene===!0&&w.onBeforeRender(_,w,k,R),m=Fe.get(w,x.length),m.init(),x.push(m),Ae.multiplyMatrices(k.projectionMatrix,k.matrixWorldInverse),q.setFromProjectionMatrix(Ae),Ee=this.localClippingEnabled,oe=qe.init(this.clippingPlanes,Ee),v=Te.get(w,p.length),v.init(),p.push(v),Gn(w,k,0,_.sortObjects),v.finish(),_.sortObjects===!0&&v.sort(j,J),this.info.render.frame++,oe===!0&&qe.beginShadows();let G=m.state.shadowsArray;if(ie.render(G,w,k),oe===!0&&qe.endShadows(),this.info.autoReset===!0&&this.info.reset(),et.render(v,w),m.setupLights(_._useLegacyLights),k.isArrayCamera){let X=k.cameras;for(let V=0,we=X.length;V<we;V++){let Ne=X[V];Nh(v,w,Ne,Ne.viewport)}}else Nh(v,w,k);R!==null&&(T.updateMultisampleRenderTarget(R),T.updateRenderTargetMipmap(R)),w.isScene===!0&&w.onAfterRender(_,w,k),De.resetDefaultState(),I=-1,y=null,x.pop(),x.length>0?m=x[x.length-1]:m=null,p.pop(),p.length>0?v=p[p.length-1]:v=null};function Gn(w,k,G,X){if(w.visible===!1)return;if(w.layers.test(k.layers)){if(w.isGroup)G=w.renderOrder;else if(w.isLOD)w.autoUpdate===!0&&w.update(k);else if(w.isLight)m.pushLight(w),w.castShadow&&m.pushShadow(w);else if(w.isSprite){if(!w.frustumCulled||q.intersectsSprite(w)){X&&Ge.setFromMatrixPosition(w.matrixWorld).applyMatrix4(Ae);let Ne=ee.update(w),He=w.material;He.visible&&v.push(w,Ne,He,G,Ge.z,null)}}else if((w.isMesh||w.isLine||w.isPoints)&&(!w.frustumCulled||q.intersectsObject(w))){let Ne=ee.update(w),He=w.material;if(X&&(w.boundingSphere!==void 0?(w.boundingSphere===null&&w.computeBoundingSphere(),Ge.copy(w.boundingSphere.center)):(Ne.boundingSphere===null&&Ne.computeBoundingSphere(),Ge.copy(Ne.boundingSphere.center)),Ge.applyMatrix4(w.matrixWorld).applyMatrix4(Ae)),Array.isArray(He)){let Xe=Ne.groups;for(let Qe=0,Ye=Xe.length;Qe<Ye;Qe++){let Je=Xe[Qe],Ct=He[Je.materialIndex];Ct&&Ct.visible&&v.push(w,Ne,Ct,G,Ge.z,Je)}}else He.visible&&v.push(w,Ne,He,G,Ge.z,null)}}let we=w.children;for(let Ne=0,He=we.length;Ne<He;Ne++)Gn(we[Ne],k,G,X)}function Nh(w,k,G,X){let V=w.opaque,we=w.transmissive,Ne=w.transparent;m.setupLightsView(G),oe===!0&&qe.setGlobalState(_.clippingPlanes,G),we.length>0&&Xf(V,we,k,G),X&&K.viewport(M.copy(X)),V.length>0&&uo(V,k,G),we.length>0&&uo(we,k,G),Ne.length>0&&uo(Ne,k,G),K.buffers.depth.setTest(!0),K.buffers.depth.setMask(!0),K.buffers.color.setMask(!0),K.setPolygonOffset(!1)}function Xf(w,k,G,X){if((G.isScene===!0?G.overrideMaterial:null)!==null)return;let we=ue.isWebGL2;Ie===null&&(Ie=new Xt(1,1,{generateMipmaps:!0,type:$.has("EXT_color_buffer_half_float")?yn:Ci,minFilter:Pr,samples:we?4:0})),_.getDrawingBufferSize(ke),we?Ie.setSize(ke.x,ke.y):Ie.setSize(Ko(ke.x),Ko(ke.y));let Ne=_.getRenderTarget();_.setRenderTarget(Ie),_.getClearColor(Z),N=_.getClearAlpha(),N<1&&_.setClearColor(16777215,.5),_.clear();let He=_.toneMapping;_.toneMapping=Ri,uo(w,G,X),T.updateMultisampleRenderTarget(Ie),T.updateRenderTargetMipmap(Ie);let Xe=!1;for(let Qe=0,Ye=k.length;Qe<Ye;Qe++){let Je=k[Qe],Ct=Je.object,fn=Je.geometry,kt=Je.material,ei=Je.group;if(kt.side===Ut&&Ct.layers.test(X.layers)){let Et=kt.side;kt.side=Nt,kt.needsUpdate=!0,Oh(Ct,G,X,fn,kt,ei),kt.side=Et,kt.needsUpdate=!0,Xe=!0}}Xe===!0&&(T.updateMultisampleRenderTarget(Ie),T.updateRenderTargetMipmap(Ie)),_.setRenderTarget(Ne),_.setClearColor(Z,N),_.toneMapping=He}function uo(w,k,G){let X=k.isScene===!0?k.overrideMaterial:null;for(let V=0,we=w.length;V<we;V++){let Ne=w[V],He=Ne.object,Xe=Ne.geometry,Qe=X===null?Ne.material:X,Ye=Ne.group;He.layers.test(G.layers)&&Oh(He,k,G,Xe,Qe,Ye)}}function Oh(w,k,G,X,V,we){w.onBeforeRender(_,k,G,X,V,we),w.modelViewMatrix.multiplyMatrices(G.matrixWorldInverse,w.matrixWorld),w.normalMatrix.getNormalMatrix(w.modelViewMatrix),V.onBeforeRender(_,k,G,X,w,we),V.transparent===!0&&V.side===Ut&&V.forceSinglePass===!1?(V.side=Nt,V.needsUpdate=!0,_.renderBufferDirect(G,k,X,V,w,we),V.side=Zn,V.needsUpdate=!0,_.renderBufferDirect(G,k,X,V,w,we),V.side=Ut):_.renderBufferDirect(G,k,X,V,w,we),w.onAfterRender(_,k,G,X,V,we)}function fo(w,k,G){k.isScene!==!0&&(k=Pe);let X=Se.get(w),V=m.state.lights,we=m.state.shadowsArray,Ne=V.state.version,He=Ce.getParameters(w,V.state,we,k,G),Xe=Ce.getProgramCacheKey(He),Qe=X.programs;X.environment=w.isMeshStandardMaterial?k.environment:null,X.fog=k.fog,X.envMap=(w.isMeshStandardMaterial?H:E).get(w.envMap||X.environment),Qe===void 0&&(w.addEventListener("dispose",me),Qe=new Map,X.programs=Qe);let Ye=Qe.get(Xe);if(Ye!==void 0){if(X.currentProgram===Ye&&X.lightsStateVersion===Ne)return zh(w,He),Ye}else He.uniforms=Ce.getUniforms(w),w.onBuild(G,He,_),w.onBeforeCompile(He,_),Ye=Ce.acquireProgram(He,Xe),Qe.set(Xe,Ye),X.uniforms=He.uniforms;let Je=X.uniforms;return(!w.isShaderMaterial&&!w.isRawShaderMaterial||w.clipping===!0)&&(Je.clippingPlanes=qe.uniform),zh(w,He),X.needsLights=Zf(w),X.lightsStateVersion=Ne,X.needsLights&&(Je.ambientLightColor.value=V.state.ambient,Je.lightProbe.value=V.state.probe,Je.directionalLights.value=V.state.directional,Je.directionalLightShadows.value=V.state.directionalShadow,Je.spotLights.value=V.state.spot,Je.spotLightShadows.value=V.state.spotShadow,Je.rectAreaLights.value=V.state.rectArea,Je.ltc_1.value=V.state.rectAreaLTC1,Je.ltc_2.value=V.state.rectAreaLTC2,Je.pointLights.value=V.state.point,Je.pointLightShadows.value=V.state.pointShadow,Je.hemisphereLights.value=V.state.hemi,Je.directionalShadowMap.value=V.state.directionalShadowMap,Je.directionalShadowMatrix.value=V.state.directionalShadowMatrix,Je.spotShadowMap.value=V.state.spotShadowMap,Je.spotLightMatrix.value=V.state.spotLightMatrix,Je.spotLightMap.value=V.state.spotLightMap,Je.pointShadowMap.value=V.state.pointShadowMap,Je.pointShadowMatrix.value=V.state.pointShadowMatrix),X.currentProgram=Ye,X.uniformsList=null,Ye}function Fh(w){if(w.uniformsList===null){let k=w.currentProgram.getUniforms();w.uniformsList=Bs.seqWithValue(k.seq,w.uniforms)}return w.uniformsList}function zh(w,k){let G=Se.get(w);G.outputColorSpace=k.outputColorSpace,G.batching=k.batching,G.instancing=k.instancing,G.instancingColor=k.instancingColor,G.skinning=k.skinning,G.morphTargets=k.morphTargets,G.morphNormals=k.morphNormals,G.morphColors=k.morphColors,G.morphTargetsCount=k.morphTargetsCount,G.numClippingPlanes=k.numClippingPlanes,G.numIntersection=k.numClipIntersection,G.vertexAlphas=k.vertexAlphas,G.vertexTangents=k.vertexTangents,G.toneMapping=k.toneMapping}function qf(w,k,G,X,V){k.isScene!==!0&&(k=Pe),T.resetTextureUnits();let we=k.fog,Ne=X.isMeshStandardMaterial?k.environment:null,He=R===null?_.outputColorSpace:R.isXRRenderTarget===!0?R.texture.colorSpace:ci,Xe=(X.isMeshStandardMaterial?H:E).get(X.envMap||Ne),Qe=X.vertexColors===!0&&!!G.attributes.color&&G.attributes.color.itemSize===4,Ye=!!G.attributes.tangent&&(!!X.normalMap||X.anisotropy>0),Je=!!G.morphAttributes.position,Ct=!!G.morphAttributes.normal,fn=!!G.morphAttributes.color,kt=Ri;X.toneMapped&&(R===null||R.isXRRenderTarget===!0)&&(kt=_.toneMapping);let ei=G.morphAttributes.position||G.morphAttributes.normal||G.morphAttributes.color,Et=ei!==void 0?ei.length:0,nt=Se.get(X),ol=m.state.lights;if(oe===!0&&(Ee===!0||w!==y)){let Sn=w===y&&X.id===I;qe.setState(X,w,Sn)}let wt=!1;X.version===nt.__version?(nt.needsLights&&nt.lightsStateVersion!==ol.state.version||nt.outputColorSpace!==He||V.isBatchedMesh&&nt.batching===!1||!V.isBatchedMesh&&nt.batching===!0||V.isInstancedMesh&&nt.instancing===!1||!V.isInstancedMesh&&nt.instancing===!0||V.isSkinnedMesh&&nt.skinning===!1||!V.isSkinnedMesh&&nt.skinning===!0||V.isInstancedMesh&&nt.instancingColor===!0&&V.instanceColor===null||V.isInstancedMesh&&nt.instancingColor===!1&&V.instanceColor!==null||nt.envMap!==Xe||X.fog===!0&&nt.fog!==we||nt.numClippingPlanes!==void 0&&(nt.numClippingPlanes!==qe.numPlanes||nt.numIntersection!==qe.numIntersection)||nt.vertexAlphas!==Qe||nt.vertexTangents!==Ye||nt.morphTargets!==Je||nt.morphNormals!==Ct||nt.morphColors!==fn||nt.toneMapping!==kt||ue.isWebGL2===!0&&nt.morphTargetsCount!==Et)&&(wt=!0):(wt=!0,nt.__version=X.version);let Vi=nt.currentProgram;wt===!0&&(Vi=fo(X,k,V));let Bh=!1,pr=!1,al=!1,Yt=Vi.getUniforms(),Gi=nt.uniforms;if(K.useProgram(Vi.program)&&(Bh=!0,pr=!0,al=!0),X.id!==I&&(I=X.id,pr=!0),Bh||y!==w){Yt.setValue(U,"projectionMatrix",w.projectionMatrix),Yt.setValue(U,"viewMatrix",w.matrixWorldInverse);let Sn=Yt.map.cameraPosition;Sn!==void 0&&Sn.setValue(U,Ge.setFromMatrixPosition(w.matrixWorld)),ue.logarithmicDepthBuffer&&Yt.setValue(U,"logDepthBufFC",2/(Math.log(w.far+1)/Math.LN2)),(X.isMeshPhongMaterial||X.isMeshToonMaterial||X.isMeshLambertMaterial||X.isMeshBasicMaterial||X.isMeshStandardMaterial||X.isShaderMaterial)&&Yt.setValue(U,"isOrthographic",w.isOrthographicCamera===!0),y!==w&&(y=w,pr=!0,al=!0)}if(V.isSkinnedMesh){Yt.setOptional(U,V,"bindMatrix"),Yt.setOptional(U,V,"bindMatrixInverse");let Sn=V.skeleton;Sn&&(ue.floatVertexTextures?(Sn.boneTexture===null&&Sn.computeBoneTexture(),Yt.setValue(U,"boneTexture",Sn.boneTexture,T)):console.warn("THREE.WebGLRenderer: SkinnedMesh can only be used with WebGL 2. With WebGL 1 OES_texture_float and vertex textures support is required."))}V.isBatchedMesh&&(Yt.setOptional(U,V,"batchingTexture"),Yt.setValue(U,"batchingTexture",V._matricesTexture,T));let ll=G.morphAttributes;if((ll.position!==void 0||ll.normal!==void 0||ll.color!==void 0&&ue.isWebGL2===!0)&&L.update(V,G,Vi),(pr||nt.receiveShadow!==V.receiveShadow)&&(nt.receiveShadow=V.receiveShadow,Yt.setValue(U,"receiveShadow",V.receiveShadow)),X.isMeshGouraudMaterial&&X.envMap!==null&&(Gi.envMap.value=Xe,Gi.flipEnvMap.value=Xe.isCubeTexture&&Xe.isRenderTargetTexture===!1?-1:1),pr&&(Yt.setValue(U,"toneMappingExposure",_.toneMappingExposure),nt.needsLights&&Yf(Gi,al),we&&X.fog===!0&&Me.refreshFogUniforms(Gi,we),Me.refreshMaterialUniforms(Gi,X,Q,W,Ie),Bs.upload(U,Fh(nt),Gi,T)),X.isShaderMaterial&&X.uniformsNeedUpdate===!0&&(Bs.upload(U,Fh(nt),Gi,T),X.uniformsNeedUpdate=!1),X.isSpriteMaterial&&Yt.setValue(U,"center",V.center),Yt.setValue(U,"modelViewMatrix",V.modelViewMatrix),Yt.setValue(U,"normalMatrix",V.normalMatrix),Yt.setValue(U,"modelMatrix",V.matrixWorld),X.isShaderMaterial||X.isRawShaderMaterial){let Sn=X.uniformsGroups;for(let cl=0,Jf=Sn.length;cl<Jf;cl++)if(ue.isWebGL2){let kh=Sn[cl];tt.update(kh,Vi),tt.bind(kh,Vi)}else console.warn("THREE.WebGLRenderer: Uniform Buffer Objects can only be used with WebGL 2.")}return Vi}function Yf(w,k){w.ambientLightColor.needsUpdate=k,w.lightProbe.needsUpdate=k,w.directionalLights.needsUpdate=k,w.directionalLightShadows.needsUpdate=k,w.pointLights.needsUpdate=k,w.pointLightShadows.needsUpdate=k,w.spotLights.needsUpdate=k,w.spotLightShadows.needsUpdate=k,w.rectAreaLights.needsUpdate=k,w.hemisphereLights.needsUpdate=k}function Zf(w){return w.isMeshLambertMaterial||w.isMeshToonMaterial||w.isMeshPhongMaterial||w.isMeshStandardMaterial||w.isShadowMaterial||w.isShaderMaterial&&w.lights===!0}this.getActiveCubeFace=function(){return C},this.getActiveMipmapLevel=function(){return A},this.getRenderTarget=function(){return R},this.setRenderTargetTextures=function(w,k,G){Se.get(w.texture).__webglTexture=k,Se.get(w.depthTexture).__webglTexture=G;let X=Se.get(w);X.__hasExternalTextures=!0,X.__hasExternalTextures&&(X.__autoAllocateDepthBuffer=G===void 0,X.__autoAllocateDepthBuffer||$.has("WEBGL_multisampled_render_to_texture")===!0&&(console.warn("THREE.WebGLRenderer: Render-to-texture extension was disabled because an external texture was provided"),X.__useRenderToTexture=!1))},this.setRenderTargetFramebuffer=function(w,k){let G=Se.get(w);G.__webglFramebuffer=k,G.__useDefaultFramebuffer=k===void 0},this.setRenderTarget=function(w,k=0,G=0){R=w,C=k,A=G;let X=!0,V=null,we=!1,Ne=!1;if(w){let Xe=Se.get(w);Xe.__useDefaultFramebuffer!==void 0?(K.bindFramebuffer(U.FRAMEBUFFER,null),X=!1):Xe.__webglFramebuffer===void 0?T.setupRenderTarget(w):Xe.__hasExternalTextures&&T.rebindTextures(w,Se.get(w.texture).__webglTexture,Se.get(w.depthTexture).__webglTexture);let Qe=w.texture;(Qe.isData3DTexture||Qe.isDataArrayTexture||Qe.isCompressedArrayTexture)&&(Ne=!0);let Ye=Se.get(w).__webglFramebuffer;w.isWebGLCubeRenderTarget?(Array.isArray(Ye[k])?V=Ye[k][G]:V=Ye[k],we=!0):ue.isWebGL2&&w.samples>0&&T.useMultisampledRTT(w)===!1?V=Se.get(w).__webglMultisampledFramebuffer:Array.isArray(Ye)?V=Ye[G]:V=Ye,M.copy(w.viewport),D.copy(w.scissor),F=w.scissorTest}else M.copy(re).multiplyScalar(Q).floor(),D.copy(ae).multiplyScalar(Q).floor(),F=be;if(K.bindFramebuffer(U.FRAMEBUFFER,V)&&ue.drawBuffers&&X&&K.drawBuffers(w,V),K.viewport(M),K.scissor(D),K.setScissorTest(F),we){let Xe=Se.get(w.texture);U.framebufferTexture2D(U.FRAMEBUFFER,U.COLOR_ATTACHMENT0,U.TEXTURE_CUBE_MAP_POSITIVE_X+k,Xe.__webglTexture,G)}else if(Ne){let Xe=Se.get(w.texture),Qe=k||0;U.framebufferTextureLayer(U.FRAMEBUFFER,U.COLOR_ATTACHMENT0,Xe.__webglTexture,G||0,Qe)}I=-1},this.readRenderTargetPixels=function(w,k,G,X,V,we,Ne){if(!(w&&w.isWebGLRenderTarget)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let He=Se.get(w).__webglFramebuffer;if(w.isWebGLCubeRenderTarget&&Ne!==void 0&&(He=He[Ne]),He){K.bindFramebuffer(U.FRAMEBUFFER,He);try{let Xe=w.texture,Qe=Xe.format,Ye=Xe.type;if(Qe!==Fn&&de.convert(Qe)!==U.getParameter(U.IMPLEMENTATION_COLOR_READ_FORMAT)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}let Je=Ye===yn&&($.has("EXT_color_buffer_half_float")||ue.isWebGL2&&$.has("EXT_color_buffer_float"));if(Ye!==Ci&&de.convert(Ye)!==U.getParameter(U.IMPLEMENTATION_COLOR_READ_TYPE)&&!(Ye===Ti&&(ue.isWebGL2||$.has("OES_texture_float")||$.has("WEBGL_color_buffer_float")))&&!Je){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}k>=0&&k<=w.width-X&&G>=0&&G<=w.height-V&&U.readPixels(k,G,X,V,de.convert(Qe),de.convert(Ye),we)}finally{let Xe=R!==null?Se.get(R).__webglFramebuffer:null;K.bindFramebuffer(U.FRAMEBUFFER,Xe)}}},this.copyFramebufferToTexture=function(w,k,G=0){let X=Math.pow(2,-G),V=Math.floor(k.image.width*X),we=Math.floor(k.image.height*X);T.setTexture2D(k,0),U.copyTexSubImage2D(U.TEXTURE_2D,G,0,0,w.x,w.y,V,we),K.unbindTexture()},this.copyTextureToTexture=function(w,k,G,X=0){let V=k.image.width,we=k.image.height,Ne=de.convert(G.format),He=de.convert(G.type);T.setTexture2D(G,0),U.pixelStorei(U.UNPACK_FLIP_Y_WEBGL,G.flipY),U.pixelStorei(U.UNPACK_PREMULTIPLY_ALPHA_WEBGL,G.premultiplyAlpha),U.pixelStorei(U.UNPACK_ALIGNMENT,G.unpackAlignment),k.isDataTexture?U.texSubImage2D(U.TEXTURE_2D,X,w.x,w.y,V,we,Ne,He,k.image.data):k.isCompressedTexture?U.compressedTexSubImage2D(U.TEXTURE_2D,X,w.x,w.y,k.mipmaps[0].width,k.mipmaps[0].height,Ne,k.mipmaps[0].data):U.texSubImage2D(U.TEXTURE_2D,X,w.x,w.y,Ne,He,k.image),X===0&&G.generateMipmaps&&U.generateMipmap(U.TEXTURE_2D),K.unbindTexture()},this.copyTextureToTexture3D=function(w,k,G,X,V=0){if(_.isWebGL1Renderer){console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: can only be used with WebGL2.");return}let we=w.max.x-w.min.x+1,Ne=w.max.y-w.min.y+1,He=w.max.z-w.min.z+1,Xe=de.convert(X.format),Qe=de.convert(X.type),Ye;if(X.isData3DTexture)T.setTexture3D(X,0),Ye=U.TEXTURE_3D;else if(X.isDataArrayTexture||X.isCompressedArrayTexture)T.setTexture2DArray(X,0),Ye=U.TEXTURE_2D_ARRAY;else{console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: only supports THREE.DataTexture3D and THREE.DataTexture2DArray.");return}U.pixelStorei(U.UNPACK_FLIP_Y_WEBGL,X.flipY),U.pixelStorei(U.UNPACK_PREMULTIPLY_ALPHA_WEBGL,X.premultiplyAlpha),U.pixelStorei(U.UNPACK_ALIGNMENT,X.unpackAlignment);let Je=U.getParameter(U.UNPACK_ROW_LENGTH),Ct=U.getParameter(U.UNPACK_IMAGE_HEIGHT),fn=U.getParameter(U.UNPACK_SKIP_PIXELS),kt=U.getParameter(U.UNPACK_SKIP_ROWS),ei=U.getParameter(U.UNPACK_SKIP_IMAGES),Et=G.isCompressedTexture?G.mipmaps[V]:G.image;U.pixelStorei(U.UNPACK_ROW_LENGTH,Et.width),U.pixelStorei(U.UNPACK_IMAGE_HEIGHT,Et.height),U.pixelStorei(U.UNPACK_SKIP_PIXELS,w.min.x),U.pixelStorei(U.UNPACK_SKIP_ROWS,w.min.y),U.pixelStorei(U.UNPACK_SKIP_IMAGES,w.min.z),G.isDataTexture||G.isData3DTexture?U.texSubImage3D(Ye,V,k.x,k.y,k.z,we,Ne,He,Xe,Qe,Et.data):G.isCompressedArrayTexture?(console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: untested support for compressed srcTexture."),U.compressedTexSubImage3D(Ye,V,k.x,k.y,k.z,we,Ne,He,Xe,Et.data)):U.texSubImage3D(Ye,V,k.x,k.y,k.z,we,Ne,He,Xe,Qe,Et),U.pixelStorei(U.UNPACK_ROW_LENGTH,Je),U.pixelStorei(U.UNPACK_IMAGE_HEIGHT,Ct),U.pixelStorei(U.UNPACK_SKIP_PIXELS,fn),U.pixelStorei(U.UNPACK_SKIP_ROWS,kt),U.pixelStorei(U.UNPACK_SKIP_IMAGES,ei),V===0&&X.generateMipmaps&&U.generateMipmap(Ye),K.unbindTexture()},this.initTexture=function(w){w.isCubeTexture?T.setTextureCube(w,0):w.isData3DTexture?T.setTexture3D(w,0):w.isDataArrayTexture||w.isCompressedArrayTexture?T.setTexture2DArray(w,0):T.setTexture2D(w,0),K.unbindTexture()},this.resetState=function(){C=0,A=0,R=null,K.reset(),De.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return ai}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;let t=this.getContext();t.drawingBufferColorSpace=e===Gc?"display-p3":"srgb",t.unpackColorSpace=ht.workingColorSpace===Sa?"display-p3":"srgb"}get outputEncoding(){return console.warn("THREE.WebGLRenderer: Property .outputEncoding has been removed. Use .outputColorSpace instead."),this.outputColorSpace===At?es:Id}set outputEncoding(e){console.warn("THREE.WebGLRenderer: Property .outputEncoding has been removed. Use .outputColorSpace instead."),this.outputColorSpace=e===es?At:ci}get useLegacyLights(){return console.warn("THREE.WebGLRenderer: The property .useLegacyLights has been deprecated. Migrate your lighting according to the following guide: https://discourse.threejs.org/t/updates-to-lighting-in-three-js-r155/53733."),this._useLegacyLights}set useLegacyLights(e){console.warn("THREE.WebGLRenderer: The property .useLegacyLights has been deprecated. Migrate your lighting according to the following guide: https://discourse.threejs.org/t/updates-to-lighting-in-three-js-r155/53733."),this._useLegacyLights=e}},pc=class extends Ur{};pc.prototype.isWebGL1Renderer=!0;var Ys=class extends qt{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(e,t){return super.copy(e,t),e.background!==null&&(this.background=e.background.clone()),e.environment!==null&&(this.environment=e.environment.clone()),e.fog!==null&&(this.fog=e.fog.clone()),this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,e.overrideMaterial!==null&&(this.overrideMaterial=e.overrideMaterial.clone()),this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){let t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),this.backgroundBlurriness>0&&(t.object.backgroundBlurriness=this.backgroundBlurriness),this.backgroundIntensity!==1&&(t.object.backgroundIntensity=this.backgroundIntensity),t}},mc=class{constructor(e,t){this.isInterleavedBuffer=!0,this.array=e,this.stride=t,this.count=e!==void 0?e.length/t:0,this.usage=Kl,this._updateRange={offset:0,count:-1},this.updateRanges=[],this.version=0,this.uuid=Yn()}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}get updateRange(){return console.warn("THREE.InterleavedBuffer: updateRange() is deprecated and will be removed in r169. Use addUpdateRange() instead."),this._updateRange}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.array=new e.array.constructor(e.array),this.count=e.count,this.stride=e.stride,this.usage=e.usage,this}copyAt(e,t,i){e*=this.stride,i*=t.stride;for(let s=0,r=this.stride;s<r;s++)this.array[e+s]=t.array[i+s];return this}set(e,t=0){return this.array.set(e,t),this}clone(e){e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=Yn()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=this.array.slice(0).buffer);let t=new this.array.constructor(e.arrayBuffers[this.array.buffer._uuid]),i=new this.constructor(t,this.stride);return i.setUsage(this.usage),i}onUpload(e){return this.onUploadCallback=e,this}toJSON(e){return e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=Yn()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=Array.from(new Uint32Array(this.array.buffer))),{uuid:this.uuid,buffer:this.array.buffer._uuid,type:this.array.constructor.name,stride:this.stride}}},nn=new b,la=class n{constructor(e,t,i,s=!1){this.isInterleavedBufferAttribute=!0,this.name="",this.data=e,this.itemSize=t,this.offset=i,this.normalized=s}get count(){return this.data.count}get array(){return this.data.array}set needsUpdate(e){this.data.needsUpdate=e}applyMatrix4(e){for(let t=0,i=this.data.count;t<i;t++)nn.fromBufferAttribute(this,t),nn.applyMatrix4(e),this.setXYZ(t,nn.x,nn.y,nn.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)nn.fromBufferAttribute(this,t),nn.applyNormalMatrix(e),this.setXYZ(t,nn.x,nn.y,nn.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)nn.fromBufferAttribute(this,t),nn.transformDirection(e),this.setXYZ(t,nn.x,nn.y,nn.z);return this}setX(e,t){return this.normalized&&(t=dt(t,this.array)),this.data.array[e*this.data.stride+this.offset]=t,this}setY(e,t){return this.normalized&&(t=dt(t,this.array)),this.data.array[e*this.data.stride+this.offset+1]=t,this}setZ(e,t){return this.normalized&&(t=dt(t,this.array)),this.data.array[e*this.data.stride+this.offset+2]=t,this}setW(e,t){return this.normalized&&(t=dt(t,this.array)),this.data.array[e*this.data.stride+this.offset+3]=t,this}getX(e){let t=this.data.array[e*this.data.stride+this.offset];return this.normalized&&(t=Xn(t,this.array)),t}getY(e){let t=this.data.array[e*this.data.stride+this.offset+1];return this.normalized&&(t=Xn(t,this.array)),t}getZ(e){let t=this.data.array[e*this.data.stride+this.offset+2];return this.normalized&&(t=Xn(t,this.array)),t}getW(e){let t=this.data.array[e*this.data.stride+this.offset+3];return this.normalized&&(t=Xn(t,this.array)),t}setXY(e,t,i){return e=e*this.data.stride+this.offset,this.normalized&&(t=dt(t,this.array),i=dt(i,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this}setXYZ(e,t,i,s){return e=e*this.data.stride+this.offset,this.normalized&&(t=dt(t,this.array),i=dt(i,this.array),s=dt(s,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this.data.array[e+2]=s,this}setXYZW(e,t,i,s,r){return e=e*this.data.stride+this.offset,this.normalized&&(t=dt(t,this.array),i=dt(i,this.array),s=dt(s,this.array),r=dt(r,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this.data.array[e+2]=s,this.data.array[e+3]=r,this}clone(e){if(e===void 0){console.log("THREE.InterleavedBufferAttribute.clone(): Cloning an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let i=0;i<this.count;i++){let s=i*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)t.push(this.data.array[s+r])}return new _n(new this.array.constructor(t),this.itemSize,this.normalized)}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.clone(e)),new n(e.interleavedBuffers[this.data.uuid],this.itemSize,this.offset,this.normalized)}toJSON(e){if(e===void 0){console.log("THREE.InterleavedBufferAttribute.toJSON(): Serializing an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let i=0;i<this.count;i++){let s=i*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)t.push(this.data.array[s+r])}return{itemSize:this.itemSize,type:this.array.constructor.name,array:t,normalized:this.normalized}}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.toJSON(e)),{isInterleavedBufferAttribute:!0,itemSize:this.itemSize,data:this.data.uuid,offset:this.offset,normalized:this.normalized}}},Zs=class extends $n{constructor(e){super(),this.isSpriteMaterial=!0,this.type="SpriteMaterial",this.color=new xe(16777215),this.map=null,this.alphaMap=null,this.rotation=0,this.sizeAttenuation=!0,this.transparent=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.alphaMap=e.alphaMap,this.rotation=e.rotation,this.sizeAttenuation=e.sizeAttenuation,this.fog=e.fog,this}},Is,vr=new b,Ls=new b,Ds=new b,Us=new Y,xr=new Y,Gd=new vt,Oo=new b,Mr=new b,Fo=new b,ad=new Y,Bl=new Y,ld=new Y,Js=class extends qt{constructor(e=new Zs){if(super(),this.isSprite=!0,this.type="Sprite",Is===void 0){Is=new bt;let t=new Float32Array([-.5,-.5,0,0,0,.5,-.5,0,1,0,.5,.5,0,1,1,-.5,.5,0,0,1]),i=new mc(t,5);Is.setIndex([0,1,2,0,2,3]),Is.setAttribute("position",new la(i,3,0,!1)),Is.setAttribute("uv",new la(i,2,3,!1))}this.geometry=Is,this.material=e,this.center=new Y(.5,.5)}raycast(e,t){e.camera===null&&console.error('THREE.Sprite: "Raycaster.camera" needs to be set in order to raycast against sprites.'),Ls.setFromMatrixScale(this.matrixWorld),Gd.copy(e.camera.matrixWorld),this.modelViewMatrix.multiplyMatrices(e.camera.matrixWorldInverse,this.matrixWorld),Ds.setFromMatrixPosition(this.modelViewMatrix),e.camera.isPerspectiveCamera&&this.material.sizeAttenuation===!1&&Ls.multiplyScalar(-Ds.z);let i=this.material.rotation,s,r;i!==0&&(r=Math.cos(i),s=Math.sin(i));let o=this.center;zo(Oo.set(-.5,-.5,0),Ds,o,Ls,s,r),zo(Mr.set(.5,-.5,0),Ds,o,Ls,s,r),zo(Fo.set(.5,.5,0),Ds,o,Ls,s,r),ad.set(0,0),Bl.set(1,0),ld.set(1,1);let a=e.ray.intersectTriangle(Oo,Mr,Fo,!1,vr);if(a===null&&(zo(Mr.set(-.5,.5,0),Ds,o,Ls,s,r),Bl.set(0,1),a=e.ray.intersectTriangle(Oo,Fo,Mr,!1,vr),a===null))return;let l=e.ray.origin.distanceTo(vr);l<e.near||l>e.far||t.push({distance:l,point:vr.clone(),uv:Ki.getInterpolation(vr,Oo,Mr,Fo,ad,Bl,ld,new Y),face:null,object:this})}copy(e,t){return super.copy(e,t),e.center!==void 0&&this.center.copy(e.center),this.material=e.material,this}};function zo(n,e,t,i,s,r){Us.subVectors(n,t).addScalar(.5).multiply(i),s!==void 0?(xr.x=r*Us.x-s*Us.y,xr.y=s*Us.x+r*Us.y):xr.copy(Us),n.copy(e),n.x+=xr.x,n.y+=xr.y,n.applyMatrix4(Gd)}var $s=class extends $n{constructor(e){super(),this.isLineBasicMaterial=!0,this.type="LineBasicMaterial",this.color=new xe(16777215),this.map=null,this.linewidth=1,this.linecap="round",this.linejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.linewidth=e.linewidth,this.linecap=e.linecap,this.linejoin=e.linejoin,this.fog=e.fog,this}},cd=new b,hd=new b,ud=new vt,kl=new ts,Bo=new Gs,ca=class extends qt{constructor(e=new bt,t=new $s){super(),this.isLine=!0,this.type="Line",this.geometry=e,this.material=t,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,i=[0];for(let s=1,r=t.count;s<r;s++)cd.fromBufferAttribute(t,s-1),hd.fromBufferAttribute(t,s),i[s]=i[s-1],i[s]+=cd.distanceTo(hd);e.setAttribute("lineDistance",new Ze(i,1))}else console.warn("THREE.Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}raycast(e,t){let i=this.geometry,s=this.matrixWorld,r=e.params.Line.threshold,o=i.drawRange;if(i.boundingSphere===null&&i.computeBoundingSphere(),Bo.copy(i.boundingSphere),Bo.applyMatrix4(s),Bo.radius+=r,e.ray.intersectsSphere(Bo)===!1)return;ud.copy(s).invert(),kl.copy(e.ray).applyMatrix4(ud);let a=r/((this.scale.x+this.scale.y+this.scale.z)/3),l=a*a,c=new b,h=new b,d=new b,u=new b,f=this.isLineSegments?2:1,g=i.index,m=i.attributes.position;if(g!==null){let p=Math.max(0,o.start),x=Math.min(g.count,o.start+o.count);for(let _=p,S=x-1;_<S;_+=f){let C=g.getX(_),A=g.getX(_+1);if(c.fromBufferAttribute(m,C),h.fromBufferAttribute(m,A),kl.distanceSqToSegment(c,h,u,d)>l)continue;u.applyMatrix4(this.matrixWorld);let I=e.ray.origin.distanceTo(u);I<e.near||I>e.far||t.push({distance:I,point:d.clone().applyMatrix4(this.matrixWorld),index:_,face:null,faceIndex:null,object:this})}}else{let p=Math.max(0,o.start),x=Math.min(m.count,o.start+o.count);for(let _=p,S=x-1;_<S;_+=f){if(c.fromBufferAttribute(m,_),h.fromBufferAttribute(m,_+1),kl.distanceSqToSegment(c,h,u,d)>l)continue;u.applyMatrix4(this.matrixWorld);let A=e.ray.origin.distanceTo(u);A<e.near||A>e.far||t.push({distance:A,point:d.clone().applyMatrix4(this.matrixWorld),index:_,face:null,faceIndex:null,object:this})}}}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}};var ns=class extends An{constructor(e,t,i,s,r,o,a,l,c){super(e,t,i,s,r,o,a,l,c),this.isCanvasTexture=!0,this.needsUpdate=!0}},Rn=class{constructor(){this.type="Curve",this.arcLengthDivisions=200}getPoint(){return console.warn("THREE.Curve: .getPoint() not implemented."),null}getPointAt(e,t){let i=this.getUtoTmapping(e);return this.getPoint(i,t)}getPoints(e=5){let t=[];for(let i=0;i<=e;i++)t.push(this.getPoint(i/e));return t}getSpacedPoints(e=5){let t=[];for(let i=0;i<=e;i++)t.push(this.getPointAt(i/e));return t}getLength(){let e=this.getLengths();return e[e.length-1]}getLengths(e=this.arcLengthDivisions){if(this.cacheArcLengths&&this.cacheArcLengths.length===e+1&&!this.needsUpdate)return this.cacheArcLengths;this.needsUpdate=!1;let t=[],i,s=this.getPoint(0),r=0;t.push(0);for(let o=1;o<=e;o++)i=this.getPoint(o/e),r+=i.distanceTo(s),t.push(r),s=i;return this.cacheArcLengths=t,t}updateArcLengths(){this.needsUpdate=!0,this.getLengths()}getUtoTmapping(e,t){let i=this.getLengths(),s=0,r=i.length,o;t?o=t:o=e*i[r-1];let a=0,l=r-1,c;for(;a<=l;)if(s=Math.floor(a+(l-a)/2),c=i[s]-o,c<0)a=s+1;else if(c>0)l=s-1;else{l=s;break}if(s=l,i[s]===o)return s/(r-1);let h=i[s],u=i[s+1]-h,f=(o-h)/u;return(s+f)/(r-1)}getTangent(e,t){let s=e-1e-4,r=e+1e-4;s<0&&(s=0),r>1&&(r=1);let o=this.getPoint(s),a=this.getPoint(r),l=t||(o.isVector2?new Y:new b);return l.copy(a).sub(o).normalize(),l}getTangentAt(e,t){let i=this.getUtoTmapping(e);return this.getTangent(i,t)}computeFrenetFrames(e,t){let i=new b,s=[],r=[],o=[],a=new b,l=new vt;for(let f=0;f<=e;f++){let g=f/e;s[f]=this.getTangentAt(g,new b)}r[0]=new b,o[0]=new b;let c=Number.MAX_VALUE,h=Math.abs(s[0].x),d=Math.abs(s[0].y),u=Math.abs(s[0].z);h<=c&&(c=h,i.set(1,0,0)),d<=c&&(c=d,i.set(0,1,0)),u<=c&&i.set(0,0,1),a.crossVectors(s[0],i).normalize(),r[0].crossVectors(s[0],a),o[0].crossVectors(s[0],r[0]);for(let f=1;f<=e;f++){if(r[f]=r[f-1].clone(),o[f]=o[f-1].clone(),a.crossVectors(s[f-1],s[f]),a.length()>Number.EPSILON){a.normalize();let g=Math.acos(Lt(s[f-1].dot(s[f]),-1,1));r[f].applyMatrix4(l.makeRotationAxis(a,g))}o[f].crossVectors(s[f],r[f])}if(t===!0){let f=Math.acos(Lt(r[0].dot(r[e]),-1,1));f/=e,s[0].dot(a.crossVectors(r[0],r[e]))>0&&(f=-f);for(let g=1;g<=e;g++)r[g].applyMatrix4(l.makeRotationAxis(s[g],f*g)),o[g].crossVectors(s[g],r[g])}return{tangents:s,normals:r,binormals:o}}clone(){return new this.constructor().copy(this)}copy(e){return this.arcLengthDivisions=e.arcLengthDivisions,this}toJSON(){let e={metadata:{version:4.6,type:"Curve",generator:"Curve.toJSON"}};return e.arcLengthDivisions=this.arcLengthDivisions,e.type=this.type,e}fromJSON(e){return this.arcLengthDivisions=e.arcLengthDivisions,this}},Nr=class extends Rn{constructor(e=0,t=0,i=1,s=1,r=0,o=Math.PI*2,a=!1,l=0){super(),this.isEllipseCurve=!0,this.type="EllipseCurve",this.aX=e,this.aY=t,this.xRadius=i,this.yRadius=s,this.aStartAngle=r,this.aEndAngle=o,this.aClockwise=a,this.aRotation=l}getPoint(e,t){let i=t||new Y,s=Math.PI*2,r=this.aEndAngle-this.aStartAngle,o=Math.abs(r)<Number.EPSILON;for(;r<0;)r+=s;for(;r>s;)r-=s;r<Number.EPSILON&&(o?r=0:r=s),this.aClockwise===!0&&!o&&(r===s?r=-s:r=r-s);let a=this.aStartAngle+e*r,l=this.aX+this.xRadius*Math.cos(a),c=this.aY+this.yRadius*Math.sin(a);if(this.aRotation!==0){let h=Math.cos(this.aRotation),d=Math.sin(this.aRotation),u=l-this.aX,f=c-this.aY;l=u*h-f*d+this.aX,c=u*d+f*h+this.aY}return i.set(l,c)}copy(e){return super.copy(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}toJSON(){let e=super.toJSON();return e.aX=this.aX,e.aY=this.aY,e.xRadius=this.xRadius,e.yRadius=this.yRadius,e.aStartAngle=this.aStartAngle,e.aEndAngle=this.aEndAngle,e.aClockwise=this.aClockwise,e.aRotation=this.aRotation,e}fromJSON(e){return super.fromJSON(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}},gc=class extends Nr{constructor(e,t,i,s,r,o){super(e,t,i,i,s,r,o),this.isArcCurve=!0,this.type="ArcCurve"}};function qc(){let n=0,e=0,t=0,i=0;function s(r,o,a,l){n=r,e=a,t=-3*r+3*o-2*a-l,i=2*r-2*o+a+l}return{initCatmullRom:function(r,o,a,l,c){s(o,a,c*(a-r),c*(l-o))},initNonuniformCatmullRom:function(r,o,a,l,c,h,d){let u=(o-r)/c-(a-r)/(c+h)+(a-o)/h,f=(a-o)/h-(l-o)/(h+d)+(l-a)/d;u*=h,f*=h,s(o,a,u,f)},calc:function(r){let o=r*r,a=o*r;return n+e*r+t*o+i*a}}}var ko=new b,Hl=new qc,Vl=new qc,Gl=new qc,is=class extends Rn{constructor(e=[],t=!1,i="centripetal",s=.5){super(),this.isCatmullRomCurve3=!0,this.type="CatmullRomCurve3",this.points=e,this.closed=t,this.curveType=i,this.tension=s}getPoint(e,t=new b){let i=t,s=this.points,r=s.length,o=(r-(this.closed?0:1))*e,a=Math.floor(o),l=o-a;this.closed?a+=a>0?0:(Math.floor(Math.abs(a)/r)+1)*r:l===0&&a===r-1&&(a=r-2,l=1);let c,h;this.closed||a>0?c=s[(a-1)%r]:(ko.subVectors(s[0],s[1]).add(s[0]),c=ko);let d=s[a%r],u=s[(a+1)%r];if(this.closed||a+2<r?h=s[(a+2)%r]:(ko.subVectors(s[r-1],s[r-2]).add(s[r-1]),h=ko),this.curveType==="centripetal"||this.curveType==="chordal"){let f=this.curveType==="chordal"?.5:.25,g=Math.pow(c.distanceToSquared(d),f),v=Math.pow(d.distanceToSquared(u),f),m=Math.pow(u.distanceToSquared(h),f);v<1e-4&&(v=1),g<1e-4&&(g=v),m<1e-4&&(m=v),Hl.initNonuniformCatmullRom(c.x,d.x,u.x,h.x,g,v,m),Vl.initNonuniformCatmullRom(c.y,d.y,u.y,h.y,g,v,m),Gl.initNonuniformCatmullRom(c.z,d.z,u.z,h.z,g,v,m)}else this.curveType==="catmullrom"&&(Hl.initCatmullRom(c.x,d.x,u.x,h.x,this.tension),Vl.initCatmullRom(c.y,d.y,u.y,h.y,this.tension),Gl.initCatmullRom(c.z,d.z,u.z,h.z,this.tension));return i.set(Hl.calc(l),Vl.calc(l),Gl.calc(l)),i}copy(e){super.copy(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(s.clone())}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,i=this.points.length;t<i;t++){let s=this.points[t];e.points.push(s.toArray())}return e.closed=this.closed,e.curveType=this.curveType,e.tension=this.tension,e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(new b().fromArray(s))}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}};function dd(n,e,t,i,s){let r=(i-e)*.5,o=(s-t)*.5,a=n*n,l=n*a;return(2*t-2*i+r+o)*l+(-3*t+3*i-2*r-o)*a+r*n+t}function Zy(n,e){let t=1-n;return t*t*e}function Jy(n,e){return 2*(1-n)*n*e}function $y(n,e){return n*n*e}function Ar(n,e,t,i){return Zy(n,e)+Jy(n,t)+$y(n,i)}function Ky(n,e){let t=1-n;return t*t*t*e}function jy(n,e){let t=1-n;return 3*t*t*n*e}function Qy(n,e){return 3*(1-n)*n*n*e}function ev(n,e){return n*n*n*e}function Rr(n,e,t,i,s){return Ky(n,e)+jy(n,t)+Qy(n,i)+ev(n,s)}var ha=class extends Rn{constructor(e=new Y,t=new Y,i=new Y,s=new Y){super(),this.isCubicBezierCurve=!0,this.type="CubicBezierCurve",this.v0=e,this.v1=t,this.v2=i,this.v3=s}getPoint(e,t=new Y){let i=t,s=this.v0,r=this.v1,o=this.v2,a=this.v3;return i.set(Rr(e,s.x,r.x,o.x,a.x),Rr(e,s.y,r.y,o.y,a.y)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},_c=class extends Rn{constructor(e=new b,t=new b,i=new b,s=new b){super(),this.isCubicBezierCurve3=!0,this.type="CubicBezierCurve3",this.v0=e,this.v1=t,this.v2=i,this.v3=s}getPoint(e,t=new b){let i=t,s=this.v0,r=this.v1,o=this.v2,a=this.v3;return i.set(Rr(e,s.x,r.x,o.x,a.x),Rr(e,s.y,r.y,o.y,a.y),Rr(e,s.z,r.z,o.z,a.z)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},ua=class extends Rn{constructor(e=new Y,t=new Y){super(),this.isLineCurve=!0,this.type="LineCurve",this.v1=e,this.v2=t}getPoint(e,t=new Y){let i=t;return e===1?i.copy(this.v2):(i.copy(this.v2).sub(this.v1),i.multiplyScalar(e).add(this.v1)),i}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new Y){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},yc=class extends Rn{constructor(e=new b,t=new b){super(),this.isLineCurve3=!0,this.type="LineCurve3",this.v1=e,this.v2=t}getPoint(e,t=new b){let i=t;return e===1?i.copy(this.v2):(i.copy(this.v2).sub(this.v1),i.multiplyScalar(e).add(this.v1)),i}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new b){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},da=class extends Rn{constructor(e=new Y,t=new Y,i=new Y){super(),this.isQuadraticBezierCurve=!0,this.type="QuadraticBezierCurve",this.v0=e,this.v1=t,this.v2=i}getPoint(e,t=new Y){let i=t,s=this.v0,r=this.v1,o=this.v2;return i.set(Ar(e,s.x,r.x,o.x),Ar(e,s.y,r.y,o.y)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},fa=class extends Rn{constructor(e=new b,t=new b,i=new b){super(),this.isQuadraticBezierCurve3=!0,this.type="QuadraticBezierCurve3",this.v0=e,this.v1=t,this.v2=i}getPoint(e,t=new b){let i=t,s=this.v0,r=this.v1,o=this.v2;return i.set(Ar(e,s.x,r.x,o.x),Ar(e,s.y,r.y,o.y),Ar(e,s.z,r.z,o.z)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},pa=class extends Rn{constructor(e=[]){super(),this.isSplineCurve=!0,this.type="SplineCurve",this.points=e}getPoint(e,t=new Y){let i=t,s=this.points,r=(s.length-1)*e,o=Math.floor(r),a=r-o,l=s[o===0?o:o-1],c=s[o],h=s[o>s.length-2?s.length-1:o+1],d=s[o>s.length-3?s.length-1:o+2];return i.set(dd(a,l.x,c.x,h.x,d.x),dd(a,l.y,c.y,h.y,d.y)),i}copy(e){super.copy(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(s.clone())}return this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,i=this.points.length;t<i;t++){let s=this.points[t];e.points.push(s.toArray())}return e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(new Y().fromArray(s))}return this}},ma=Object.freeze({__proto__:null,ArcCurve:gc,CatmullRomCurve3:is,CubicBezierCurve:ha,CubicBezierCurve3:_c,EllipseCurve:Nr,LineCurve:ua,LineCurve3:yc,QuadraticBezierCurve:da,QuadraticBezierCurve3:fa,SplineCurve:pa}),vc=class extends Rn{constructor(){super(),this.type="CurvePath",this.curves=[],this.autoClose=!1}add(e){this.curves.push(e)}closePath(){let e=this.curves[0].getPoint(0),t=this.curves[this.curves.length-1].getPoint(1);if(!e.equals(t)){let i=e.isVector2===!0?"LineCurve":"LineCurve3";this.curves.push(new ma[i](t,e))}return this}getPoint(e,t){let i=e*this.getLength(),s=this.getCurveLengths(),r=0;for(;r<s.length;){if(s[r]>=i){let o=s[r]-i,a=this.curves[r],l=a.getLength(),c=l===0?0:1-o/l;return a.getPointAt(c,t)}r++}return null}getLength(){let e=this.getCurveLengths();return e[e.length-1]}updateArcLengths(){this.needsUpdate=!0,this.cacheLengths=null,this.getCurveLengths()}getCurveLengths(){if(this.cacheLengths&&this.cacheLengths.length===this.curves.length)return this.cacheLengths;let e=[],t=0;for(let i=0,s=this.curves.length;i<s;i++)t+=this.curves[i].getLength(),e.push(t);return this.cacheLengths=e,e}getSpacedPoints(e=40){let t=[];for(let i=0;i<=e;i++)t.push(this.getPoint(i/e));return this.autoClose&&t.push(t[0]),t}getPoints(e=12){let t=[],i;for(let s=0,r=this.curves;s<r.length;s++){let o=r[s],a=o.isEllipseCurve?e*2:o.isLineCurve||o.isLineCurve3?1:o.isSplineCurve?e*o.points.length:e,l=o.getPoints(a);for(let c=0;c<l.length;c++){let h=l[c];i&&i.equals(h)||(t.push(h),i=h)}}return this.autoClose&&t.length>1&&!t[t.length-1].equals(t[0])&&t.push(t[0]),t}copy(e){super.copy(e),this.curves=[];for(let t=0,i=e.curves.length;t<i;t++){let s=e.curves[t];this.curves.push(s.clone())}return this.autoClose=e.autoClose,this}toJSON(){let e=super.toJSON();e.autoClose=this.autoClose,e.curves=[];for(let t=0,i=this.curves.length;t<i;t++){let s=this.curves[t];e.curves.push(s.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.autoClose=e.autoClose,this.curves=[];for(let t=0,i=e.curves.length;t<i;t++){let s=e.curves[t];this.curves.push(new ma[s.type]().fromJSON(s))}return this}},Ii=class extends vc{constructor(e){super(),this.type="Path",this.currentPoint=new Y,e&&this.setFromPoints(e)}setFromPoints(e){this.moveTo(e[0].x,e[0].y);for(let t=1,i=e.length;t<i;t++)this.lineTo(e[t].x,e[t].y);return this}moveTo(e,t){return this.currentPoint.set(e,t),this}lineTo(e,t){let i=new ua(this.currentPoint.clone(),new Y(e,t));return this.curves.push(i),this.currentPoint.set(e,t),this}quadraticCurveTo(e,t,i,s){let r=new da(this.currentPoint.clone(),new Y(e,t),new Y(i,s));return this.curves.push(r),this.currentPoint.set(i,s),this}bezierCurveTo(e,t,i,s,r,o){let a=new ha(this.currentPoint.clone(),new Y(e,t),new Y(i,s),new Y(r,o));return this.curves.push(a),this.currentPoint.set(r,o),this}splineThru(e){let t=[this.currentPoint.clone()].concat(e),i=new pa(t);return this.curves.push(i),this.currentPoint.copy(e[e.length-1]),this}arc(e,t,i,s,r,o){let a=this.currentPoint.x,l=this.currentPoint.y;return this.absarc(e+a,t+l,i,s,r,o),this}absarc(e,t,i,s,r,o){return this.absellipse(e,t,i,i,s,r,o),this}ellipse(e,t,i,s,r,o,a,l){let c=this.currentPoint.x,h=this.currentPoint.y;return this.absellipse(e+c,t+h,i,s,r,o,a,l),this}absellipse(e,t,i,s,r,o,a,l){let c=new Nr(e,t,i,s,r,o,a,l);if(this.curves.length>0){let d=c.getPoint(0);d.equals(this.currentPoint)||this.lineTo(d.x,d.y)}this.curves.push(c);let h=c.getPoint(1);return this.currentPoint.copy(h),this}copy(e){return super.copy(e),this.currentPoint.copy(e.currentPoint),this}toJSON(){let e=super.toJSON();return e.currentPoint=this.currentPoint.toArray(),e}fromJSON(e){return super.fromJSON(e),this.currentPoint.fromArray(e.currentPoint),this}},Or=class n extends bt{constructor(e=[new Y(0,-.5),new Y(.5,0),new Y(0,.5)],t=12,i=0,s=Math.PI*2){super(),this.type="LatheGeometry",this.parameters={points:e,segments:t,phiStart:i,phiLength:s},t=Math.floor(t),s=Lt(s,0,Math.PI*2);let r=[],o=[],a=[],l=[],c=[],h=1/t,d=new b,u=new Y,f=new b,g=new b,v=new b,m=0,p=0;for(let x=0;x<=e.length-1;x++)switch(x){case 0:m=e[x+1].x-e[x].x,p=e[x+1].y-e[x].y,f.x=p*1,f.y=-m,f.z=p*0,v.copy(f),f.normalize(),l.push(f.x,f.y,f.z);break;case e.length-1:l.push(v.x,v.y,v.z);break;default:m=e[x+1].x-e[x].x,p=e[x+1].y-e[x].y,f.x=p*1,f.y=-m,f.z=p*0,g.copy(f),f.x+=v.x,f.y+=v.y,f.z+=v.z,f.normalize(),l.push(f.x,f.y,f.z),v.copy(g)}for(let x=0;x<=t;x++){let _=i+x*h*s,S=Math.sin(_),C=Math.cos(_);for(let A=0;A<=e.length-1;A++){d.x=e[A].x*S,d.y=e[A].y,d.z=e[A].x*C,o.push(d.x,d.y,d.z),u.x=x/t,u.y=A/(e.length-1),a.push(u.x,u.y);let R=l[3*A+0]*S,I=l[3*A+1],y=l[3*A+0]*C;c.push(R,I,y)}}for(let x=0;x<t;x++)for(let _=0;_<e.length-1;_++){let S=_+x*e.length,C=S,A=S+e.length,R=S+e.length+1,I=S+1;r.push(C,A,I),r.push(R,I,A)}this.setIndex(r),this.setAttribute("position",new Ze(o,3)),this.setAttribute("uv",new Ze(a,2)),this.setAttribute("normal",new Ze(c,3))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.points,e.segments,e.phiStart,e.phiLength)}},ss=class n extends Or{constructor(e=1,t=1,i=4,s=8){let r=new Ii;r.absarc(0,-t/2,e,Math.PI*1.5,0),r.absarc(0,t/2,e,0,Math.PI*.5),super(r.getPoints(i),s),this.type="CapsuleGeometry",this.parameters={radius:e,length:t,capSegments:i,radialSegments:s}}static fromJSON(e){return new n(e.radius,e.length,e.capSegments,e.radialSegments)}},Li=class n extends bt{constructor(e=1,t=32,i=0,s=Math.PI*2){super(),this.type="CircleGeometry",this.parameters={radius:e,segments:t,thetaStart:i,thetaLength:s},t=Math.max(3,t);let r=[],o=[],a=[],l=[],c=new b,h=new Y;o.push(0,0,0),a.push(0,0,1),l.push(.5,.5);for(let d=0,u=3;d<=t;d++,u+=3){let f=i+d/t*s;c.x=e*Math.cos(f),c.y=e*Math.sin(f),o.push(c.x,c.y,c.z),a.push(0,0,1),h.x=(o[u]/e+1)/2,h.y=(o[u+1]/e+1)/2,l.push(h.x,h.y)}for(let d=1;d<=t;d++)r.push(d,d+1,0);this.setIndex(r),this.setAttribute("position",new Ze(o,3)),this.setAttribute("normal",new Ze(a,3)),this.setAttribute("uv",new Ze(l,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.segments,e.thetaStart,e.thetaLength)}},Ve=class n extends bt{constructor(e=1,t=1,i=1,s=32,r=1,o=!1,a=0,l=Math.PI*2){super(),this.type="CylinderGeometry",this.parameters={radiusTop:e,radiusBottom:t,height:i,radialSegments:s,heightSegments:r,openEnded:o,thetaStart:a,thetaLength:l};let c=this;s=Math.floor(s),r=Math.floor(r);let h=[],d=[],u=[],f=[],g=0,v=[],m=i/2,p=0;x(),o===!1&&(e>0&&_(!0),t>0&&_(!1)),this.setIndex(h),this.setAttribute("position",new Ze(d,3)),this.setAttribute("normal",new Ze(u,3)),this.setAttribute("uv",new Ze(f,2));function x(){let S=new b,C=new b,A=0,R=(t-e)/i;for(let I=0;I<=r;I++){let y=[],M=I/r,D=M*(t-e)+e;for(let F=0;F<=s;F++){let Z=F/s,N=Z*l+a,B=Math.sin(N),W=Math.cos(N);C.x=D*B,C.y=-M*i+m,C.z=D*W,d.push(C.x,C.y,C.z),S.set(B,R,W).normalize(),u.push(S.x,S.y,S.z),f.push(Z,1-M),y.push(g++)}v.push(y)}for(let I=0;I<s;I++)for(let y=0;y<r;y++){let M=v[y][I],D=v[y+1][I],F=v[y+1][I+1],Z=v[y][I+1];h.push(M,D,Z),h.push(D,F,Z),A+=6}c.addGroup(p,A,0),p+=A}function _(S){let C=g,A=new Y,R=new b,I=0,y=S===!0?e:t,M=S===!0?1:-1;for(let F=1;F<=s;F++)d.push(0,m*M,0),u.push(0,M,0),f.push(.5,.5),g++;let D=g;for(let F=0;F<=s;F++){let N=F/s*l+a,B=Math.cos(N),W=Math.sin(N);R.x=y*W,R.y=m*M,R.z=y*B,d.push(R.x,R.y,R.z),u.push(0,M,0),A.x=B*.5+.5,A.y=W*.5*M+.5,f.push(A.x,A.y),g++}for(let F=0;F<s;F++){let Z=C+F,N=D+F;S===!0?h.push(N,N+1,Z):h.push(N+1,N,Z),I+=3}c.addGroup(p,I,S===!0?1:2),p+=I}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radiusTop,e.radiusBottom,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}},ui=class n extends Ve{constructor(e=1,t=1,i=32,s=1,r=!1,o=0,a=Math.PI*2){super(0,e,t,i,s,r,o,a),this.type="ConeGeometry",this.parameters={radius:e,height:t,radialSegments:i,heightSegments:s,openEnded:r,thetaStart:o,thetaLength:a}}static fromJSON(e){return new n(e.radius,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}},xc=class n extends bt{constructor(e=[],t=[],i=1,s=0){super(),this.type="PolyhedronGeometry",this.parameters={vertices:e,indices:t,radius:i,detail:s};let r=[],o=[];a(s),c(i),h(),this.setAttribute("position",new Ze(r,3)),this.setAttribute("normal",new Ze(r.slice(),3)),this.setAttribute("uv",new Ze(o,2)),s===0?this.computeVertexNormals():this.normalizeNormals();function a(x){let _=new b,S=new b,C=new b;for(let A=0;A<t.length;A+=3)f(t[A+0],_),f(t[A+1],S),f(t[A+2],C),l(_,S,C,x)}function l(x,_,S,C){let A=C+1,R=[];for(let I=0;I<=A;I++){R[I]=[];let y=x.clone().lerp(S,I/A),M=_.clone().lerp(S,I/A),D=A-I;for(let F=0;F<=D;F++)F===0&&I===A?R[I][F]=y:R[I][F]=y.clone().lerp(M,F/D)}for(let I=0;I<A;I++)for(let y=0;y<2*(A-I)-1;y++){let M=Math.floor(y/2);y%2===0?(u(R[I][M+1]),u(R[I+1][M]),u(R[I][M])):(u(R[I][M+1]),u(R[I+1][M+1]),u(R[I+1][M]))}}function c(x){let _=new b;for(let S=0;S<r.length;S+=3)_.x=r[S+0],_.y=r[S+1],_.z=r[S+2],_.normalize().multiplyScalar(x),r[S+0]=_.x,r[S+1]=_.y,r[S+2]=_.z}function h(){let x=new b;for(let _=0;_<r.length;_+=3){x.x=r[_+0],x.y=r[_+1],x.z=r[_+2];let S=m(x)/2/Math.PI+.5,C=p(x)/Math.PI+.5;o.push(S,1-C)}g(),d()}function d(){for(let x=0;x<o.length;x+=6){let _=o[x+0],S=o[x+2],C=o[x+4],A=Math.max(_,S,C),R=Math.min(_,S,C);A>.9&&R<.1&&(_<.2&&(o[x+0]+=1),S<.2&&(o[x+2]+=1),C<.2&&(o[x+4]+=1))}}function u(x){r.push(x.x,x.y,x.z)}function f(x,_){let S=x*3;_.x=e[S+0],_.y=e[S+1],_.z=e[S+2]}function g(){let x=new b,_=new b,S=new b,C=new b,A=new Y,R=new Y,I=new Y;for(let y=0,M=0;y<r.length;y+=9,M+=6){x.set(r[y+0],r[y+1],r[y+2]),_.set(r[y+3],r[y+4],r[y+5]),S.set(r[y+6],r[y+7],r[y+8]),A.set(o[M+0],o[M+1]),R.set(o[M+2],o[M+3]),I.set(o[M+4],o[M+5]),C.copy(x).add(_).add(S).divideScalar(3);let D=m(C);v(A,M+0,x,D),v(R,M+2,_,D),v(I,M+4,S,D)}}function v(x,_,S,C){C<0&&x.x===1&&(o[_]=x.x-1),S.x===0&&S.z===0&&(o[_]=C/2/Math.PI+.5)}function m(x){return Math.atan2(x.z,-x.x)}function p(x){return Math.atan2(-x.y,Math.sqrt(x.x*x.x+x.z*x.z))}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.vertices,e.indices,e.radius,e.details)}};var Kt=class extends Ii{constructor(e){super(e),this.uuid=Yn(),this.type="Shape",this.holes=[]}getPointsHoles(e){let t=[];for(let i=0,s=this.holes.length;i<s;i++)t[i]=this.holes[i].getPoints(e);return t}extractPoints(e){return{shape:this.getPoints(e),holes:this.getPointsHoles(e)}}copy(e){super.copy(e),this.holes=[];for(let t=0,i=e.holes.length;t<i;t++){let s=e.holes[t];this.holes.push(s.clone())}return this}toJSON(){let e=super.toJSON();e.uuid=this.uuid,e.holes=[];for(let t=0,i=this.holes.length;t<i;t++){let s=this.holes[t];e.holes.push(s.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.uuid=e.uuid,this.holes=[];for(let t=0,i=e.holes.length;t<i;t++){let s=e.holes[t];this.holes.push(new Ii().fromJSON(s))}return this}},tv={triangulate:function(n,e,t=2){let i=e&&e.length,s=i?e[0]*t:n.length,r=Wd(n,0,s,t,!0),o=[];if(!r||r.next===r.prev)return o;let a,l,c,h,d,u,f;if(i&&(r=ov(n,e,r,t)),n.length>80*t){a=c=n[0],l=h=n[1];for(let g=t;g<s;g+=t)d=n[g],u=n[g+1],d<a&&(a=d),u<l&&(l=u),d>c&&(c=d),u>h&&(h=u);f=Math.max(c-a,h-l),f=f!==0?32767/f:0}return Fr(r,o,t,a,l,f,0),o}};function Wd(n,e,t,i,s){let r,o;if(s===_v(n,e,t,i)>0)for(r=e;r<t;r+=i)o=fd(r,n[r],n[r+1],o);else for(r=t-i;r>=e;r-=i)o=fd(r,n[r],n[r+1],o);return o&&Aa(o,o.next)&&(Br(o),o=o.next),o}function rs(n,e){if(!n)return n;e||(e=n);let t=n,i;do if(i=!1,!t.steiner&&(Aa(t,t.next)||St(t.prev,t,t.next)===0)){if(Br(t),t=e=t.prev,t===t.next)break;i=!0}else t=t.next;while(i||t!==e);return e}function Fr(n,e,t,i,s,r,o){if(!n)return;!o&&r&&uv(n,i,s,r);let a=n,l,c;for(;n.prev!==n.next;){if(l=n.prev,c=n.next,r?iv(n,i,s,r):nv(n)){e.push(l.i/t|0),e.push(n.i/t|0),e.push(c.i/t|0),Br(n),n=c.next,a=c.next;continue}if(n=c,n===a){o?o===1?(n=sv(rs(n),e,t),Fr(n,e,t,i,s,r,2)):o===2&&rv(n,e,t,i,s,r):Fr(rs(n),e,t,i,s,r,1);break}}}function nv(n){let e=n.prev,t=n,i=n.next;if(St(e,t,i)>=0)return!1;let s=e.x,r=t.x,o=i.x,a=e.y,l=t.y,c=i.y,h=s<r?s<o?s:o:r<o?r:o,d=a<l?a<c?a:c:l<c?l:c,u=s>r?s>o?s:o:r>o?r:o,f=a>l?a>c?a:c:l>c?l:c,g=i.next;for(;g!==e;){if(g.x>=h&&g.x<=u&&g.y>=d&&g.y<=f&&Fs(s,a,r,l,o,c,g.x,g.y)&&St(g.prev,g,g.next)>=0)return!1;g=g.next}return!0}function iv(n,e,t,i){let s=n.prev,r=n,o=n.next;if(St(s,r,o)>=0)return!1;let a=s.x,l=r.x,c=o.x,h=s.y,d=r.y,u=o.y,f=a<l?a<c?a:c:l<c?l:c,g=h<d?h<u?h:u:d<u?d:u,v=a>l?a>c?a:c:l>c?l:c,m=h>d?h>u?h:u:d>u?d:u,p=Mc(f,g,e,t,i),x=Mc(v,m,e,t,i),_=n.prevZ,S=n.nextZ;for(;_&&_.z>=p&&S&&S.z<=x;){if(_.x>=f&&_.x<=v&&_.y>=g&&_.y<=m&&_!==s&&_!==o&&Fs(a,h,l,d,c,u,_.x,_.y)&&St(_.prev,_,_.next)>=0||(_=_.prevZ,S.x>=f&&S.x<=v&&S.y>=g&&S.y<=m&&S!==s&&S!==o&&Fs(a,h,l,d,c,u,S.x,S.y)&&St(S.prev,S,S.next)>=0))return!1;S=S.nextZ}for(;_&&_.z>=p;){if(_.x>=f&&_.x<=v&&_.y>=g&&_.y<=m&&_!==s&&_!==o&&Fs(a,h,l,d,c,u,_.x,_.y)&&St(_.prev,_,_.next)>=0)return!1;_=_.prevZ}for(;S&&S.z<=x;){if(S.x>=f&&S.x<=v&&S.y>=g&&S.y<=m&&S!==s&&S!==o&&Fs(a,h,l,d,c,u,S.x,S.y)&&St(S.prev,S,S.next)>=0)return!1;S=S.nextZ}return!0}function sv(n,e,t){let i=n;do{let s=i.prev,r=i.next.next;!Aa(s,r)&&Xd(s,i,i.next,r)&&zr(s,r)&&zr(r,s)&&(e.push(s.i/t|0),e.push(i.i/t|0),e.push(r.i/t|0),Br(i),Br(i.next),i=n=r),i=i.next}while(i!==n);return rs(i)}function rv(n,e,t,i,s,r){let o=n;do{let a=o.next.next;for(;a!==o.prev;){if(o.i!==a.i&&pv(o,a)){let l=qd(o,a);o=rs(o,o.next),l=rs(l,l.next),Fr(o,e,t,i,s,r,0),Fr(l,e,t,i,s,r,0);return}a=a.next}o=o.next}while(o!==n)}function ov(n,e,t,i){let s=[],r,o,a,l,c;for(r=0,o=e.length;r<o;r++)a=e[r]*i,l=r<o-1?e[r+1]*i:n.length,c=Wd(n,a,l,i,!1),c===c.next&&(c.steiner=!0),s.push(fv(c));for(s.sort(av),r=0;r<s.length;r++)t=lv(s[r],t);return t}function av(n,e){return n.x-e.x}function lv(n,e){let t=cv(n,e);if(!t)return e;let i=qd(t,n);return rs(i,i.next),rs(t,t.next)}function cv(n,e){let t=e,i=-1/0,s,r=n.x,o=n.y;do{if(o<=t.y&&o>=t.next.y&&t.next.y!==t.y){let u=t.x+(o-t.y)*(t.next.x-t.x)/(t.next.y-t.y);if(u<=r&&u>i&&(i=u,s=t.x<t.next.x?t:t.next,u===r))return s}t=t.next}while(t!==e);if(!s)return null;let a=s,l=s.x,c=s.y,h=1/0,d;t=s;do r>=t.x&&t.x>=l&&r!==t.x&&Fs(o<c?r:i,o,l,c,o<c?i:r,o,t.x,t.y)&&(d=Math.abs(o-t.y)/(r-t.x),zr(t,n)&&(d<h||d===h&&(t.x>s.x||t.x===s.x&&hv(s,t)))&&(s=t,h=d)),t=t.next;while(t!==a);return s}function hv(n,e){return St(n.prev,n,e.prev)<0&&St(e.next,n,n.next)<0}function uv(n,e,t,i){let s=n;do s.z===0&&(s.z=Mc(s.x,s.y,e,t,i)),s.prevZ=s.prev,s.nextZ=s.next,s=s.next;while(s!==n);s.prevZ.nextZ=null,s.prevZ=null,dv(s)}function dv(n){let e,t,i,s,r,o,a,l,c=1;do{for(t=n,n=null,r=null,o=0;t;){for(o++,i=t,a=0,e=0;e<c&&(a++,i=i.nextZ,!!i);e++);for(l=c;a>0||l>0&&i;)a!==0&&(l===0||!i||t.z<=i.z)?(s=t,t=t.nextZ,a--):(s=i,i=i.nextZ,l--),r?r.nextZ=s:n=s,s.prevZ=r,r=s;t=i}r.nextZ=null,c*=2}while(o>1);return n}function Mc(n,e,t,i,s){return n=(n-t)*s|0,e=(e-i)*s|0,n=(n|n<<8)&16711935,n=(n|n<<4)&252645135,n=(n|n<<2)&858993459,n=(n|n<<1)&1431655765,e=(e|e<<8)&16711935,e=(e|e<<4)&252645135,e=(e|e<<2)&858993459,e=(e|e<<1)&1431655765,n|e<<1}function fv(n){let e=n,t=n;do(e.x<t.x||e.x===t.x&&e.y<t.y)&&(t=e),e=e.next;while(e!==n);return t}function Fs(n,e,t,i,s,r,o,a){return(s-o)*(e-a)>=(n-o)*(r-a)&&(n-o)*(i-a)>=(t-o)*(e-a)&&(t-o)*(r-a)>=(s-o)*(i-a)}function pv(n,e){return n.next.i!==e.i&&n.prev.i!==e.i&&!mv(n,e)&&(zr(n,e)&&zr(e,n)&&gv(n,e)&&(St(n.prev,n,e.prev)||St(n,e.prev,e))||Aa(n,e)&&St(n.prev,n,n.next)>0&&St(e.prev,e,e.next)>0)}function St(n,e,t){return(e.y-n.y)*(t.x-e.x)-(e.x-n.x)*(t.y-e.y)}function Aa(n,e){return n.x===e.x&&n.y===e.y}function Xd(n,e,t,i){let s=Vo(St(n,e,t)),r=Vo(St(n,e,i)),o=Vo(St(t,i,n)),a=Vo(St(t,i,e));return!!(s!==r&&o!==a||s===0&&Ho(n,t,e)||r===0&&Ho(n,i,e)||o===0&&Ho(t,n,i)||a===0&&Ho(t,e,i))}function Ho(n,e,t){return e.x<=Math.max(n.x,t.x)&&e.x>=Math.min(n.x,t.x)&&e.y<=Math.max(n.y,t.y)&&e.y>=Math.min(n.y,t.y)}function Vo(n){return n>0?1:n<0?-1:0}function mv(n,e){let t=n;do{if(t.i!==n.i&&t.next.i!==n.i&&t.i!==e.i&&t.next.i!==e.i&&Xd(t,t.next,n,e))return!0;t=t.next}while(t!==n);return!1}function zr(n,e){return St(n.prev,n,n.next)<0?St(n,e,n.next)>=0&&St(n,n.prev,e)>=0:St(n,e,n.prev)<0||St(n,n.next,e)<0}function gv(n,e){let t=n,i=!1,s=(n.x+e.x)/2,r=(n.y+e.y)/2;do t.y>r!=t.next.y>r&&t.next.y!==t.y&&s<(t.next.x-t.x)*(r-t.y)/(t.next.y-t.y)+t.x&&(i=!i),t=t.next;while(t!==n);return i}function qd(n,e){let t=new bc(n.i,n.x,n.y),i=new bc(e.i,e.x,e.y),s=n.next,r=e.prev;return n.next=e,e.prev=n,t.next=s,s.prev=t,i.next=t,t.prev=i,r.next=i,i.prev=r,i}function fd(n,e,t,i){let s=new bc(n,e,t);return i?(s.next=i.next,s.prev=i,i.next.prev=s,i.next=s):(s.prev=s,s.next=s),s}function Br(n){n.next.prev=n.prev,n.prev.next=n.next,n.prevZ&&(n.prevZ.nextZ=n.nextZ),n.nextZ&&(n.nextZ.prevZ=n.prevZ)}function bc(n,e,t){this.i=n,this.x=e,this.y=t,this.prev=null,this.next=null,this.z=0,this.prevZ=null,this.nextZ=null,this.steiner=!1}function _v(n,e,t,i){let s=0;for(let r=e,o=t-i;r<t;r+=i)s+=(n[o]-n[r])*(n[r+1]+n[o+1]),o=r;return s}var Pi=class n{static area(e){let t=e.length,i=0;for(let s=t-1,r=0;r<t;s=r++)i+=e[s].x*e[r].y-e[r].x*e[s].y;return i*.5}static isClockWise(e){return n.area(e)<0}static triangulateShape(e,t){let i=[],s=[],r=[];pd(e),md(i,e);let o=e.length;t.forEach(pd);for(let l=0;l<t.length;l++)s.push(o),o+=t[l].length,md(i,t[l]);let a=tv.triangulate(i,s);for(let l=0;l<a.length;l+=3)r.push(a.slice(l,l+3));return r}};function pd(n){let e=n.length;e>2&&n[e-1].equals(n[0])&&n.pop()}function md(n,e){for(let t=0;t<e.length;t++)n.push(e[t].x),n.push(e[t].y)}var Bn=class n extends bt{constructor(e=new Kt([new Y(.5,.5),new Y(-.5,.5),new Y(-.5,-.5),new Y(.5,-.5)]),t={}){super(),this.type="ExtrudeGeometry",this.parameters={shapes:e,options:t},e=Array.isArray(e)?e:[e];let i=this,s=[],r=[];for(let a=0,l=e.length;a<l;a++){let c=e[a];o(c)}this.setAttribute("position",new Ze(s,3)),this.setAttribute("uv",new Ze(r,2)),this.computeVertexNormals();function o(a){let l=[],c=t.curveSegments!==void 0?t.curveSegments:12,h=t.steps!==void 0?t.steps:1,d=t.depth!==void 0?t.depth:1,u=t.bevelEnabled!==void 0?t.bevelEnabled:!0,f=t.bevelThickness!==void 0?t.bevelThickness:.2,g=t.bevelSize!==void 0?t.bevelSize:f-.1,v=t.bevelOffset!==void 0?t.bevelOffset:0,m=t.bevelSegments!==void 0?t.bevelSegments:3,p=t.extrudePath,x=t.UVGenerator!==void 0?t.UVGenerator:yv,_,S=!1,C,A,R,I;p&&(_=p.getSpacedPoints(h),S=!0,u=!1,C=p.computeFrenetFrames(h,!1),A=new b,R=new b,I=new b),u||(m=0,f=0,g=0,v=0);let y=a.extractPoints(c),M=y.shape,D=y.holes;if(!Pi.isClockWise(M)){M=M.reverse();for(let U=0,fe=D.length;U<fe;U++){let $=D[U];Pi.isClockWise($)&&(D[U]=$.reverse())}}let Z=Pi.triangulateShape(M,D),N=M;for(let U=0,fe=D.length;U<fe;U++){let $=D[U];M=M.concat($)}function B(U,fe,$){return fe||console.error("THREE.ExtrudeGeometry: vec does not exist"),U.clone().addScaledVector(fe,$)}let W=M.length,Q=Z.length;function j(U,fe,$){let ue,K,Le,Se=U.x-fe.x,T=U.y-fe.y,E=$.x-U.x,H=$.y-U.y,le=Se*Se+T*T,ne=Se*H-T*E;if(Math.abs(ne)>Number.EPSILON){let ee=Math.sqrt(le),Ce=Math.sqrt(E*E+H*H),Me=fe.x-T/ee,Te=fe.y+Se/ee,Fe=$.x-H/Ce,qe=$.y+E/Ce,ie=((Fe-Me)*H-(qe-Te)*E)/(Se*H-T*E);ue=Me+Se*ie-U.x,K=Te+T*ie-U.y;let et=ue*ue+K*K;if(et<=2)return new Y(ue,K);Le=Math.sqrt(et/2)}else{let ee=!1;Se>Number.EPSILON?E>Number.EPSILON&&(ee=!0):Se<-Number.EPSILON?E<-Number.EPSILON&&(ee=!0):Math.sign(T)===Math.sign(H)&&(ee=!0),ee?(ue=-T,K=Se,Le=Math.sqrt(le)):(ue=Se,K=T,Le=Math.sqrt(le/2))}return new Y(ue/Le,K/Le)}let J=[];for(let U=0,fe=N.length,$=fe-1,ue=U+1;U<fe;U++,$++,ue++)$===fe&&($=0),ue===fe&&(ue=0),J[U]=j(N[U],N[$],N[ue]);let re=[],ae,be=J.concat();for(let U=0,fe=D.length;U<fe;U++){let $=D[U];ae=[];for(let ue=0,K=$.length,Le=K-1,Se=ue+1;ue<K;ue++,Le++,Se++)Le===K&&(Le=0),Se===K&&(Se=0),ae[ue]=j($[ue],$[Le],$[Se]);re.push(ae),be=be.concat(ae)}for(let U=0;U<m;U++){let fe=U/m,$=f*Math.cos(fe*Math.PI/2),ue=g*Math.sin(fe*Math.PI/2)+v;for(let K=0,Le=N.length;K<Le;K++){let Se=B(N[K],J[K],ue);Ae(Se.x,Se.y,-$)}for(let K=0,Le=D.length;K<Le;K++){let Se=D[K];ae=re[K];for(let T=0,E=Se.length;T<E;T++){let H=B(Se[T],ae[T],ue);Ae(H.x,H.y,-$)}}}let q=g+v;for(let U=0;U<W;U++){let fe=u?B(M[U],be[U],q):M[U];S?(R.copy(C.normals[0]).multiplyScalar(fe.x),A.copy(C.binormals[0]).multiplyScalar(fe.y),I.copy(_[0]).add(R).add(A),Ae(I.x,I.y,I.z)):Ae(fe.x,fe.y,0)}for(let U=1;U<=h;U++)for(let fe=0;fe<W;fe++){let $=u?B(M[fe],be[fe],q):M[fe];S?(R.copy(C.normals[U]).multiplyScalar($.x),A.copy(C.binormals[U]).multiplyScalar($.y),I.copy(_[U]).add(R).add(A),Ae(I.x,I.y,I.z)):Ae($.x,$.y,d/h*U)}for(let U=m-1;U>=0;U--){let fe=U/m,$=f*Math.cos(fe*Math.PI/2),ue=g*Math.sin(fe*Math.PI/2)+v;for(let K=0,Le=N.length;K<Le;K++){let Se=B(N[K],J[K],ue);Ae(Se.x,Se.y,d+$)}for(let K=0,Le=D.length;K<Le;K++){let Se=D[K];ae=re[K];for(let T=0,E=Se.length;T<E;T++){let H=B(Se[T],ae[T],ue);S?Ae(H.x,H.y+_[h-1].y,_[h-1].x+$):Ae(H.x,H.y,d+$)}}}oe(),Ee();function oe(){let U=s.length/3;if(u){let fe=0,$=W*fe;for(let ue=0;ue<Q;ue++){let K=Z[ue];ke(K[2]+$,K[1]+$,K[0]+$)}fe=h+m*2,$=W*fe;for(let ue=0;ue<Q;ue++){let K=Z[ue];ke(K[0]+$,K[1]+$,K[2]+$)}}else{for(let fe=0;fe<Q;fe++){let $=Z[fe];ke($[2],$[1],$[0])}for(let fe=0;fe<Q;fe++){let $=Z[fe];ke($[0]+W*h,$[1]+W*h,$[2]+W*h)}}i.addGroup(U,s.length/3-U,0)}function Ee(){let U=s.length/3,fe=0;Ie(N,fe),fe+=N.length;for(let $=0,ue=D.length;$<ue;$++){let K=D[$];Ie(K,fe),fe+=K.length}i.addGroup(U,s.length/3-U,1)}function Ie(U,fe){let $=U.length;for(;--$>=0;){let ue=$,K=$-1;K<0&&(K=U.length-1);for(let Le=0,Se=h+m*2;Le<Se;Le++){let T=W*Le,E=W*(Le+1),H=fe+ue+T,le=fe+K+T,ne=fe+K+E,ee=fe+ue+E;Ge(H,le,ne,ee)}}}function Ae(U,fe,$){l.push(U),l.push(fe),l.push($)}function ke(U,fe,$){Pe(U),Pe(fe),Pe($);let ue=s.length/3,K=x.generateTopUV(i,s,ue-3,ue-2,ue-1);We(K[0]),We(K[1]),We(K[2])}function Ge(U,fe,$,ue){Pe(U),Pe(fe),Pe(ue),Pe(fe),Pe($),Pe(ue);let K=s.length/3,Le=x.generateSideWallUV(i,s,K-6,K-3,K-2,K-1);We(Le[0]),We(Le[1]),We(Le[3]),We(Le[1]),We(Le[2]),We(Le[3])}function Pe(U){s.push(l[U*3+0]),s.push(l[U*3+1]),s.push(l[U*3+2])}function We(U){r.push(U.x),r.push(U.y)}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON(),t=this.parameters.shapes,i=this.parameters.options;return vv(t,i,e)}static fromJSON(e,t){let i=[];for(let r=0,o=e.shapes.length;r<o;r++){let a=t[e.shapes[r]];i.push(a)}let s=e.options.extrudePath;return s!==void 0&&(e.options.extrudePath=new ma[s.type]().fromJSON(s)),new n(i,e.options)}},yv={generateTopUV:function(n,e,t,i,s){let r=e[t*3],o=e[t*3+1],a=e[i*3],l=e[i*3+1],c=e[s*3],h=e[s*3+1];return[new Y(r,o),new Y(a,l),new Y(c,h)]},generateSideWallUV:function(n,e,t,i,s,r){let o=e[t*3],a=e[t*3+1],l=e[t*3+2],c=e[i*3],h=e[i*3+1],d=e[i*3+2],u=e[s*3],f=e[s*3+1],g=e[s*3+2],v=e[r*3],m=e[r*3+1],p=e[r*3+2];return Math.abs(a-h)<Math.abs(o-c)?[new Y(o,1-l),new Y(c,1-d),new Y(u,1-g),new Y(v,1-p)]:[new Y(a,1-l),new Y(h,1-d),new Y(f,1-g),new Y(m,1-p)]}};function vv(n,e,t){if(t.shapes=[],Array.isArray(n))for(let i=0,s=n.length;i<s;i++){let r=n[i];t.shapes.push(r.uuid)}else t.shapes.push(n.uuid);return t.options=Object.assign({},e),e.extrudePath!==void 0&&(t.options.extrudePath=e.extrudePath.toJSON()),t}var kr=class n extends xc{constructor(e=1,t=0){let i=[1,0,0,-1,0,0,0,1,0,0,-1,0,0,0,1,0,0,-1],s=[0,2,4,0,4,3,0,3,5,0,5,2,1,2,5,1,5,3,1,3,4,1,4,2];super(i,s,e,t),this.type="OctahedronGeometry",this.parameters={radius:e,detail:t}}static fromJSON(e){return new n(e.radius,e.detail)}},ga=class n extends bt{constructor(e=.5,t=1,i=32,s=1,r=0,o=Math.PI*2){super(),this.type="RingGeometry",this.parameters={innerRadius:e,outerRadius:t,thetaSegments:i,phiSegments:s,thetaStart:r,thetaLength:o},i=Math.max(3,i),s=Math.max(1,s);let a=[],l=[],c=[],h=[],d=e,u=(t-e)/s,f=new b,g=new Y;for(let v=0;v<=s;v++){for(let m=0;m<=i;m++){let p=r+m/i*o;f.x=d*Math.cos(p),f.y=d*Math.sin(p),l.push(f.x,f.y,f.z),c.push(0,0,1),g.x=(f.x/t+1)/2,g.y=(f.y/t+1)/2,h.push(g.x,g.y)}d+=u}for(let v=0;v<s;v++){let m=v*(i+1);for(let p=0;p<i;p++){let x=p+m,_=x,S=x+i+1,C=x+i+2,A=x+1;a.push(_,S,A),a.push(S,C,A)}}this.setIndex(a),this.setAttribute("position",new Ze(l,3)),this.setAttribute("normal",new Ze(c,3)),this.setAttribute("uv",new Ze(h,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.innerRadius,e.outerRadius,e.thetaSegments,e.phiSegments,e.thetaStart,e.thetaLength)}},Hr=class n extends bt{constructor(e=new Kt([new Y(0,.5),new Y(-.5,-.5),new Y(.5,-.5)]),t=12){super(),this.type="ShapeGeometry",this.parameters={shapes:e,curveSegments:t};let i=[],s=[],r=[],o=[],a=0,l=0;if(Array.isArray(e)===!1)c(e);else for(let h=0;h<e.length;h++)c(e[h]),this.addGroup(a,l,h),a+=l,l=0;this.setIndex(i),this.setAttribute("position",new Ze(s,3)),this.setAttribute("normal",new Ze(r,3)),this.setAttribute("uv",new Ze(o,2));function c(h){let d=s.length/3,u=h.extractPoints(t),f=u.shape,g=u.holes;Pi.isClockWise(f)===!1&&(f=f.reverse());for(let m=0,p=g.length;m<p;m++){let x=g[m];Pi.isClockWise(x)===!0&&(g[m]=x.reverse())}let v=Pi.triangulateShape(f,g);for(let m=0,p=g.length;m<p;m++){let x=g[m];f=f.concat(x)}for(let m=0,p=f.length;m<p;m++){let x=f[m];s.push(x.x,x.y,0),r.push(0,0,1),o.push(x.x,x.y)}for(let m=0,p=v.length;m<p;m++){let x=v[m],_=x[0]+d,S=x[1]+d,C=x[2]+d;i.push(_,S,C),l+=3}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON(),t=this.parameters.shapes;return xv(t,e)}static fromJSON(e,t){let i=[];for(let s=0,r=e.shapes.length;s<r;s++){let o=t[e.shapes[s]];i.push(o)}return new n(i,e.curveSegments)}};function xv(n,e){if(e.shapes=[],Array.isArray(n))for(let t=0,i=n.length;t<i;t++){let s=n[t];e.shapes.push(s.uuid)}else e.shapes.push(n.uuid);return e}var rt=class n extends bt{constructor(e=1,t=32,i=16,s=0,r=Math.PI*2,o=0,a=Math.PI){super(),this.type="SphereGeometry",this.parameters={radius:e,widthSegments:t,heightSegments:i,phiStart:s,phiLength:r,thetaStart:o,thetaLength:a},t=Math.max(3,Math.floor(t)),i=Math.max(2,Math.floor(i));let l=Math.min(o+a,Math.PI),c=0,h=[],d=new b,u=new b,f=[],g=[],v=[],m=[];for(let p=0;p<=i;p++){let x=[],_=p/i,S=0;p===0&&o===0?S=.5/t:p===i&&l===Math.PI&&(S=-.5/t);for(let C=0;C<=t;C++){let A=C/t;d.x=-e*Math.cos(s+A*r)*Math.sin(o+_*a),d.y=e*Math.cos(o+_*a),d.z=e*Math.sin(s+A*r)*Math.sin(o+_*a),g.push(d.x,d.y,d.z),u.copy(d).normalize(),v.push(u.x,u.y,u.z),m.push(A+S,1-_),x.push(c++)}h.push(x)}for(let p=0;p<i;p++)for(let x=0;x<t;x++){let _=h[p][x+1],S=h[p][x],C=h[p+1][x],A=h[p+1][x+1];(p!==0||o>0)&&f.push(_,S,A),(p!==i-1||l<Math.PI)&&f.push(S,C,A)}this.setIndex(f),this.setAttribute("position",new Ze(g,3)),this.setAttribute("normal",new Ze(v,3)),this.setAttribute("uv",new Ze(m,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.widthSegments,e.heightSegments,e.phiStart,e.phiLength,e.thetaStart,e.thetaLength)}};var Rt=class n extends bt{constructor(e=1,t=.4,i=12,s=48,r=Math.PI*2){super(),this.type="TorusGeometry",this.parameters={radius:e,tube:t,radialSegments:i,tubularSegments:s,arc:r},i=Math.floor(i),s=Math.floor(s);let o=[],a=[],l=[],c=[],h=new b,d=new b,u=new b;for(let f=0;f<=i;f++)for(let g=0;g<=s;g++){let v=g/s*r,m=f/i*Math.PI*2;d.x=(e+t*Math.cos(m))*Math.cos(v),d.y=(e+t*Math.cos(m))*Math.sin(v),d.z=t*Math.sin(m),a.push(d.x,d.y,d.z),h.x=e*Math.cos(v),h.y=e*Math.sin(v),u.subVectors(d,h).normalize(),l.push(u.x,u.y,u.z),c.push(g/s),c.push(f/i)}for(let f=1;f<=i;f++)for(let g=1;g<=s;g++){let v=(s+1)*f+g-1,m=(s+1)*(f-1)+g-1,p=(s+1)*(f-1)+g,x=(s+1)*f+g;o.push(v,m,x),o.push(m,p,x)}this.setIndex(o),this.setAttribute("position",new Ze(a,3)),this.setAttribute("normal",new Ze(l,3)),this.setAttribute("uv",new Ze(c,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.tube,e.radialSegments,e.tubularSegments,e.arc)}};var Ks=class n extends bt{constructor(e=new fa(new b(-1,-1,0),new b(-1,1,0),new b(1,1,0)),t=64,i=1,s=8,r=!1){super(),this.type="TubeGeometry",this.parameters={path:e,tubularSegments:t,radius:i,radialSegments:s,closed:r};let o=e.computeFrenetFrames(t,r);this.tangents=o.tangents,this.normals=o.normals,this.binormals=o.binormals;let a=new b,l=new b,c=new Y,h=new b,d=[],u=[],f=[],g=[];v(),this.setIndex(g),this.setAttribute("position",new Ze(d,3)),this.setAttribute("normal",new Ze(u,3)),this.setAttribute("uv",new Ze(f,2));function v(){for(let _=0;_<t;_++)m(_);m(r===!1?t:0),x(),p()}function m(_){h=e.getPointAt(_/t,h);let S=o.normals[_],C=o.binormals[_];for(let A=0;A<=s;A++){let R=A/s*Math.PI*2,I=Math.sin(R),y=-Math.cos(R);l.x=y*S.x+I*C.x,l.y=y*S.y+I*C.y,l.z=y*S.z+I*C.z,l.normalize(),u.push(l.x,l.y,l.z),a.x=h.x+i*l.x,a.y=h.y+i*l.y,a.z=h.z+i*l.z,d.push(a.x,a.y,a.z)}}function p(){for(let _=1;_<=t;_++)for(let S=1;S<=s;S++){let C=(s+1)*(_-1)+(S-1),A=(s+1)*_+(S-1),R=(s+1)*_+S,I=(s+1)*(_-1)+S;g.push(C,A,I),g.push(A,R,I)}}function x(){for(let _=0;_<=t;_++)for(let S=0;S<=s;S++)c.x=_/t,c.y=S/s,f.push(c.x,c.y)}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON();return e.path=this.parameters.path.toJSON(),e}static fromJSON(e){return new n(new ma[e.path.type]().fromJSON(e.path),e.tubularSegments,e.radius,e.radialSegments,e.closed)}};var _a=class extends $n{constructor(e){super(),this.isShadowMaterial=!0,this.type="ShadowMaterial",this.color=new xe(0),this.transparent=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.fog=e.fog,this}},ya=class extends Dt{constructor(e){super(e),this.isRawShaderMaterial=!0,this.type="RawShaderMaterial"}},Kn=class extends $n{constructor(e){super(),this.isMeshStandardMaterial=!0,this.defines={STANDARD:""},this.type="MeshStandardMaterial",this.color=new xe(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new xe(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=Ld,this.normalScale=new Y(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.defines={STANDARD:""},this.color.copy(e.color),this.roughness=e.roughness,this.metalness=e.metalness,this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.emissive.copy(e.emissive),this.emissiveMap=e.emissiveMap,this.emissiveIntensity=e.emissiveIntensity,this.bumpMap=e.bumpMap,this.bumpScale=e.bumpScale,this.normalMap=e.normalMap,this.normalMapType=e.normalMapType,this.normalScale.copy(e.normalScale),this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.roughnessMap=e.roughnessMap,this.metalnessMap=e.metalnessMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapIntensity=e.envMapIntensity,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.flatShading=e.flatShading,this.fog=e.fog,this}},Ke=class extends Kn{constructor(e){super(),this.isMeshPhysicalMaterial=!0,this.defines={STANDARD:"",PHYSICAL:""},this.type="MeshPhysicalMaterial",this.anisotropyRotation=0,this.anisotropyMap=null,this.clearcoatMap=null,this.clearcoatRoughness=0,this.clearcoatRoughnessMap=null,this.clearcoatNormalScale=new Y(1,1),this.clearcoatNormalMap=null,this.ior=1.5,Object.defineProperty(this,"reflectivity",{get:function(){return Lt(2.5*(this.ior-1)/(this.ior+1),0,1)},set:function(t){this.ior=(1+.4*t)/(1-.4*t)}}),this.iridescenceMap=null,this.iridescenceIOR=1.3,this.iridescenceThicknessRange=[100,400],this.iridescenceThicknessMap=null,this.sheenColor=new xe(0),this.sheenColorMap=null,this.sheenRoughness=1,this.sheenRoughnessMap=null,this.transmissionMap=null,this.thickness=0,this.thicknessMap=null,this.attenuationDistance=1/0,this.attenuationColor=new xe(1,1,1),this.specularIntensity=1,this.specularIntensityMap=null,this.specularColor=new xe(1,1,1),this.specularColorMap=null,this._anisotropy=0,this._clearcoat=0,this._iridescence=0,this._sheen=0,this._transmission=0,this.setValues(e)}get anisotropy(){return this._anisotropy}set anisotropy(e){this._anisotropy>0!=e>0&&this.version++,this._anisotropy=e}get clearcoat(){return this._clearcoat}set clearcoat(e){this._clearcoat>0!=e>0&&this.version++,this._clearcoat=e}get iridescence(){return this._iridescence}set iridescence(e){this._iridescence>0!=e>0&&this.version++,this._iridescence=e}get sheen(){return this._sheen}set sheen(e){this._sheen>0!=e>0&&this.version++,this._sheen=e}get transmission(){return this._transmission}set transmission(e){this._transmission>0!=e>0&&this.version++,this._transmission=e}copy(e){return super.copy(e),this.defines={STANDARD:"",PHYSICAL:""},this.anisotropy=e.anisotropy,this.anisotropyRotation=e.anisotropyRotation,this.anisotropyMap=e.anisotropyMap,this.clearcoat=e.clearcoat,this.clearcoatMap=e.clearcoatMap,this.clearcoatRoughness=e.clearcoatRoughness,this.clearcoatRoughnessMap=e.clearcoatRoughnessMap,this.clearcoatNormalMap=e.clearcoatNormalMap,this.clearcoatNormalScale.copy(e.clearcoatNormalScale),this.ior=e.ior,this.iridescence=e.iridescence,this.iridescenceMap=e.iridescenceMap,this.iridescenceIOR=e.iridescenceIOR,this.iridescenceThicknessRange=[...e.iridescenceThicknessRange],this.iridescenceThicknessMap=e.iridescenceThicknessMap,this.sheen=e.sheen,this.sheenColor.copy(e.sheenColor),this.sheenColorMap=e.sheenColorMap,this.sheenRoughness=e.sheenRoughness,this.sheenRoughnessMap=e.sheenRoughnessMap,this.transmission=e.transmission,this.transmissionMap=e.transmissionMap,this.thickness=e.thickness,this.thicknessMap=e.thicknessMap,this.attenuationDistance=e.attenuationDistance,this.attenuationColor.copy(e.attenuationColor),this.specularIntensity=e.specularIntensity,this.specularIntensityMap=e.specularIntensityMap,this.specularColor.copy(e.specularColor),this.specularColorMap=e.specularColorMap,this}};function Go(n,e,t){return!n||!t&&n.constructor===e?n:typeof e.BYTES_PER_ELEMENT=="number"?new e(n):Array.prototype.slice.call(n)}function Mv(n){return ArrayBuffer.isView(n)&&!(n instanceof DataView)}var js=class{constructor(e,t,i,s){this.parameterPositions=e,this._cachedIndex=0,this.resultBuffer=s!==void 0?s:new t.constructor(i),this.sampleValues=t,this.valueSize=i,this.settings=null,this.DefaultSettings_={}}evaluate(e){let t=this.parameterPositions,i=this._cachedIndex,s=t[i],r=t[i-1];n:{e:{let o;t:{i:if(!(e<s)){for(let a=i+2;;){if(s===void 0){if(e<r)break i;return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}if(i===a)break;if(r=s,s=t[++i],e<s)break e}o=t.length;break t}if(!(e>=r)){let a=t[1];e<a&&(i=2,r=a);for(let l=i-2;;){if(r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(i===l)break;if(s=r,r=t[--i-1],e>=r)break e}o=i,i=0;break t}break n}for(;i<o;){let a=i+o>>>1;e<t[a]?o=a:i=a+1}if(s=t[i],r=t[i-1],r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(s===void 0)return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}this._cachedIndex=i,this.intervalChanged_(i,r,s)}return this.interpolate_(i,r,e,s)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(e){let t=this.resultBuffer,i=this.sampleValues,s=this.valueSize,r=e*s;for(let o=0;o!==s;++o)t[o]=i[r+o];return t}interpolate_(){throw new Error("call to abstract method")}intervalChanged_(){}},Ec=class extends js{constructor(e,t,i,s){super(e,t,i,s),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:yu,endingEnd:yu}}intervalChanged_(e,t,i){let s=this.parameterPositions,r=e-2,o=e+1,a=s[r],l=s[o];if(a===void 0)switch(this.getSettings_().endingStart){case vu:r=e,a=2*t-i;break;case xu:r=s.length-2,a=t+s[r]-s[r+1];break;default:r=e,a=i}if(l===void 0)switch(this.getSettings_().endingEnd){case vu:o=e,l=2*i-t;break;case xu:o=1,l=i+s[1]-s[0];break;default:o=e-1,l=t}let c=(i-t)*.5,h=this.valueSize;this._weightPrev=c/(t-a),this._weightNext=c/(l-i),this._offsetPrev=r*h,this._offsetNext=o*h}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,c=l-a,h=this._offsetPrev,d=this._offsetNext,u=this._weightPrev,f=this._weightNext,g=(i-t)/(s-t),v=g*g,m=v*g,p=-u*m+2*u*v-u*g,x=(1+u)*m+(-1.5-2*u)*v+(-.5+u)*g+1,_=(-1-f)*m+(1.5+f)*v+.5*g,S=f*m-f*v;for(let C=0;C!==a;++C)r[C]=p*o[h+C]+x*o[c+C]+_*o[l+C]+S*o[d+C];return r}},Sc=class extends js{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,c=l-a,h=(i-t)/(s-t),d=1-h;for(let u=0;u!==a;++u)r[u]=o[c+u]*d+o[l+u]*h;return r}},Tc=class extends js{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e){return this.copySampleValue_(e-1)}},kn=class{constructor(e,t,i,s){if(e===void 0)throw new Error("THREE.KeyframeTrack: track name is undefined");if(t===void 0||t.length===0)throw new Error("THREE.KeyframeTrack: no keyframes in track named "+e);this.name=e,this.times=Go(t,this.TimeBufferType),this.values=Go(i,this.ValueBufferType),this.setInterpolation(s||this.DefaultInterpolation)}static toJSON(e){let t=e.constructor,i;if(t.toJSON!==this.toJSON)i=t.toJSON(e);else{i={name:e.name,times:Go(e.times,Array),values:Go(e.values,Array)};let s=e.getInterpolation();s!==e.DefaultInterpolation&&(i.interpolation=s)}return i.type=e.ValueTypeName,i}InterpolantFactoryMethodDiscrete(e){return new Tc(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodLinear(e){return new Sc(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodSmooth(e){return new Ec(this.times,this.values,this.getValueSize(),e)}setInterpolation(e){let t;switch(e){case Xo:t=this.InterpolantFactoryMethodDiscrete;break;case qo:t=this.InterpolantFactoryMethodLinear;break;case gl:t=this.InterpolantFactoryMethodSmooth;break}if(t===void 0){let i="unsupported interpolation for "+this.ValueTypeName+" keyframe track named "+this.name;if(this.createInterpolant===void 0)if(e!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw new Error(i);return console.warn("THREE.KeyframeTrack:",i),this}return this.createInterpolant=t,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return Xo;case this.InterpolantFactoryMethodLinear:return qo;case this.InterpolantFactoryMethodSmooth:return gl}}getValueSize(){return this.values.length/this.times.length}shift(e){if(e!==0){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]+=e}return this}scale(e){if(e!==1){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]*=e}return this}trim(e,t){let i=this.times,s=i.length,r=0,o=s-1;for(;r!==s&&i[r]<e;)++r;for(;o!==-1&&i[o]>t;)--o;if(++o,r!==0||o!==s){r>=o&&(o=Math.max(o,1),r=o-1);let a=this.getValueSize();this.times=i.slice(r,o),this.values=this.values.slice(r*a,o*a)}return this}validate(){let e=!0,t=this.getValueSize();t-Math.floor(t)!==0&&(console.error("THREE.KeyframeTrack: Invalid value size in track.",this),e=!1);let i=this.times,s=this.values,r=i.length;r===0&&(console.error("THREE.KeyframeTrack: Track is empty.",this),e=!1);let o=null;for(let a=0;a!==r;a++){let l=i[a];if(typeof l=="number"&&isNaN(l)){console.error("THREE.KeyframeTrack: Time is not a valid number.",this,a,l),e=!1;break}if(o!==null&&o>l){console.error("THREE.KeyframeTrack: Out of order keys.",this,a,l,o),e=!1;break}o=l}if(s!==void 0&&Mv(s))for(let a=0,l=s.length;a!==l;++a){let c=s[a];if(isNaN(c)){console.error("THREE.KeyframeTrack: Value is not a valid number.",this,a,c),e=!1;break}}return e}optimize(){let e=this.times.slice(),t=this.values.slice(),i=this.getValueSize(),s=this.getInterpolation()===gl,r=e.length-1,o=1;for(let a=1;a<r;++a){let l=!1,c=e[a],h=e[a+1];if(c!==h&&(a!==1||c!==e[0]))if(s)l=!0;else{let d=a*i,u=d-i,f=d+i;for(let g=0;g!==i;++g){let v=t[d+g];if(v!==t[u+g]||v!==t[f+g]){l=!0;break}}}if(l){if(a!==o){e[o]=e[a];let d=a*i,u=o*i;for(let f=0;f!==i;++f)t[u+f]=t[d+f]}++o}}if(r>0){e[o]=e[r];for(let a=r*i,l=o*i,c=0;c!==i;++c)t[l+c]=t[a+c];++o}return o!==e.length?(this.times=e.slice(0,o),this.values=t.slice(0,o*i)):(this.times=e,this.values=t),this}clone(){let e=this.times.slice(),t=this.values.slice(),i=this.constructor,s=new i(this.name,e,t);return s.createInterpolant=this.createInterpolant,s}};kn.prototype.TimeBufferType=Float32Array;kn.prototype.ValueBufferType=Float32Array;kn.prototype.DefaultInterpolation=qo;var os=class extends kn{};os.prototype.ValueTypeName="bool";os.prototype.ValueBufferType=Array;os.prototype.DefaultInterpolation=Xo;os.prototype.InterpolantFactoryMethodLinear=void 0;os.prototype.InterpolantFactoryMethodSmooth=void 0;var wc=class extends kn{};wc.prototype.ValueTypeName="color";var Ac=class extends kn{};Ac.prototype.ValueTypeName="number";var Rc=class extends js{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=(i-t)/(s-t),c=e*a;for(let h=c+a;c!==h;c+=4)cn.slerpFlat(r,0,o,c-a,o,c,l);return r}},Vr=class extends kn{InterpolantFactoryMethodLinear(e){return new Rc(this.times,this.values,this.getValueSize(),e)}};Vr.prototype.ValueTypeName="quaternion";Vr.prototype.DefaultInterpolation=qo;Vr.prototype.InterpolantFactoryMethodSmooth=void 0;var as=class extends kn{};as.prototype.ValueTypeName="string";as.prototype.ValueBufferType=Array;as.prototype.DefaultInterpolation=Xo;as.prototype.InterpolantFactoryMethodLinear=void 0;as.prototype.InterpolantFactoryMethodSmooth=void 0;var Cc=class extends kn{};Cc.prototype.ValueTypeName="vector";var Pc=class{constructor(e,t,i){let s=this,r=!1,o=0,a=0,l,c=[];this.onStart=void 0,this.onLoad=e,this.onProgress=t,this.onError=i,this.itemStart=function(h){a++,r===!1&&s.onStart!==void 0&&s.onStart(h,o,a),r=!0},this.itemEnd=function(h){o++,s.onProgress!==void 0&&s.onProgress(h,o,a),o===a&&(r=!1,s.onLoad!==void 0&&s.onLoad())},this.itemError=function(h){s.onError!==void 0&&s.onError(h)},this.resolveURL=function(h){return l?l(h):h},this.setURLModifier=function(h){return l=h,this},this.addHandler=function(h,d){return c.push(h,d),this},this.removeHandler=function(h){let d=c.indexOf(h);return d!==-1&&c.splice(d,2),this},this.getHandler=function(h){for(let d=0,u=c.length;d<u;d+=2){let f=c[d],g=c[d+1];if(f.global&&(f.lastIndex=0),f.test(h))return g}return null}}},bv=new Pc,Ic=class{constructor(e){this.manager=e!==void 0?e:bv,this.crossOrigin="anonymous",this.withCredentials=!1,this.path="",this.resourcePath="",this.requestHeader={}}load(){}loadAsync(e,t){let i=this;return new Promise(function(s,r){i.load(e,s,t,r)})}parse(){}setCrossOrigin(e){return this.crossOrigin=e,this}setWithCredentials(e){return this.withCredentials=e,this}setPath(e){return this.path=e,this}setResourcePath(e){return this.resourcePath=e,this}setRequestHeader(e){return this.requestHeader=e,this}};Ic.DEFAULT_MATERIAL_NAME="__DEFAULT";var Gr=class extends qt{constructor(e,t=1){super(),this.isLight=!0,this.type="Light",this.color=new xe(e),this.intensity=t}dispose(){}copy(e,t){return super.copy(e,t),this.color.copy(e.color),this.intensity=e.intensity,this}toJSON(e){let t=super.toJSON(e);return t.object.color=this.color.getHex(),t.object.intensity=this.intensity,this.groundColor!==void 0&&(t.object.groundColor=this.groundColor.getHex()),this.distance!==void 0&&(t.object.distance=this.distance),this.angle!==void 0&&(t.object.angle=this.angle),this.decay!==void 0&&(t.object.decay=this.decay),this.penumbra!==void 0&&(t.object.penumbra=this.penumbra),this.shadow!==void 0&&(t.object.shadow=this.shadow.toJSON()),t}},va=class extends Gr{constructor(e,t,i){super(e,i),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy(qt.DEFAULT_UP),this.updateMatrix(),this.groundColor=new xe(t)}copy(e,t){return super.copy(e,t),this.groundColor.copy(e.groundColor),this}},Wl=new vt,gd=new b,_d=new b,xa=class{constructor(e){this.camera=e,this.bias=0,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new Y(512,512),this.map=null,this.mapPass=null,this.matrix=new vt,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new Dr,this._frameExtents=new Y(1,1),this._viewportCount=1,this._viewports=[new Mt(0,0,1,1)]}getViewportCount(){return this._viewportCount}getFrustum(){return this._frustum}updateMatrices(e){let t=this.camera,i=this.matrix;gd.setFromMatrixPosition(e.matrixWorld),t.position.copy(gd),_d.setFromMatrixPosition(e.target.matrixWorld),t.lookAt(_d),t.updateMatrixWorld(),Wl.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),this._frustum.setFromProjectionMatrix(Wl),i.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),i.multiply(Wl)}getViewport(e){return this._viewports[e]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(e){return this.camera=e.camera.clone(),this.bias=e.bias,this.radius=e.radius,this.mapSize.copy(e.mapSize),this}clone(){return new this.constructor().copy(this)}toJSON(){let e={};return this.bias!==0&&(e.bias=this.bias),this.normalBias!==0&&(e.normalBias=this.normalBias),this.radius!==1&&(e.radius=this.radius),(this.mapSize.x!==512||this.mapSize.y!==512)&&(e.mapSize=this.mapSize.toArray()),e.camera=this.camera.toJSON(!1).object,delete e.camera.matrix,e}};var yd=new vt,br=new b,Xl=new b,Lc=class extends xa{constructor(){super(new $t(90,1,.5,500)),this.isPointLightShadow=!0,this._frameExtents=new Y(4,2),this._viewportCount=6,this._viewports=[new Mt(2,1,1,1),new Mt(0,1,1,1),new Mt(3,1,1,1),new Mt(1,1,1,1),new Mt(3,0,1,1),new Mt(1,0,1,1)],this._cubeDirections=[new b(1,0,0),new b(-1,0,0),new b(0,0,1),new b(0,0,-1),new b(0,1,0),new b(0,-1,0)],this._cubeUps=[new b(0,1,0),new b(0,1,0),new b(0,1,0),new b(0,1,0),new b(0,0,1),new b(0,0,-1)]}updateMatrices(e,t=0){let i=this.camera,s=this.matrix,r=e.distance||i.far;r!==i.far&&(i.far=r,i.updateProjectionMatrix()),br.setFromMatrixPosition(e.matrixWorld),i.position.copy(br),Xl.copy(i.position),Xl.add(this._cubeDirections[t]),i.up.copy(this._cubeUps[t]),i.lookAt(Xl),i.updateMatrixWorld(),s.makeTranslation(-br.x,-br.y,-br.z),yd.multiplyMatrices(i.projectionMatrix,i.matrixWorldInverse),this._frustum.setFromProjectionMatrix(yd)}},Qs=class extends Gr{constructor(e,t,i=0,s=2){super(e,t),this.isPointLight=!0,this.type="PointLight",this.distance=i,this.decay=s,this.shadow=new Lc}get power(){return this.intensity*4*Math.PI}set power(e){this.intensity=e/(4*Math.PI)}dispose(){this.shadow.dispose()}copy(e,t){return super.copy(e,t),this.distance=e.distance,this.decay=e.decay,this.shadow=e.shadow.clone(),this}},Dc=class extends xa{constructor(){super(new Xs(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}},er=class extends Gr{constructor(e,t){super(e,t),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy(qt.DEFAULT_UP),this.updateMatrix(),this.target=new qt,this.shadow=new Dc}dispose(){this.shadow.dispose()}copy(e){return super.copy(e),this.target=e.target.clone(),this.shadow=e.shadow.clone(),this}};var Ma=class{constructor(e=!0){this.autoStart=e,this.startTime=0,this.oldTime=0,this.elapsedTime=0,this.running=!1}start(){this.startTime=vd(),this.oldTime=this.startTime,this.elapsedTime=0,this.running=!0}stop(){this.getElapsedTime(),this.running=!1,this.autoStart=!1}getElapsedTime(){return this.getDelta(),this.elapsedTime}getDelta(){let e=0;if(this.autoStart&&!this.running)return this.start(),0;if(this.running){let t=vd();e=(t-this.oldTime)/1e3,this.oldTime=t,this.elapsedTime+=e}return e}};function vd(){return(typeof performance>"u"?Date:performance).now()}var Yc="\\[\\]\\.:\\/",Ev=new RegExp("["+Yc+"]","g"),Zc="[^"+Yc+"]",Sv="[^"+Yc.replace("\\.","")+"]",Tv=/((?:WC+[\/:])*)/.source.replace("WC",Zc),wv=/(WCOD+)?/.source.replace("WCOD",Sv),Av=/(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC",Zc),Rv=/\.(WC+)(?:\[(.+)\])?/.source.replace("WC",Zc),Cv=new RegExp("^"+Tv+wv+Av+Rv+"$"),Pv=["material","materials","bones","map"],Uc=class{constructor(e,t,i){let s=i||xt.parseTrackName(t);this._targetGroup=e,this._bindings=e.subscribe_(t,s)}getValue(e,t){this.bind();let i=this._targetGroup.nCachedObjects_,s=this._bindings[i];s!==void 0&&s.getValue(e,t)}setValue(e,t){let i=this._bindings;for(let s=this._targetGroup.nCachedObjects_,r=i.length;s!==r;++s)i[s].setValue(e,t)}bind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].bind()}unbind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].unbind()}},xt=class n{constructor(e,t,i){this.path=t,this.parsedPath=i||n.parseTrackName(t),this.node=n.findNode(e,this.parsedPath.nodeName),this.rootNode=e,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(e,t,i){return e&&e.isAnimationObjectGroup?new n.Composite(e,t,i):new n(e,t,i)}static sanitizeNodeName(e){return e.replace(/\s/g,"_").replace(Ev,"")}static parseTrackName(e){let t=Cv.exec(e);if(t===null)throw new Error("PropertyBinding: Cannot parse trackName: "+e);let i={nodeName:t[2],objectName:t[3],objectIndex:t[4],propertyName:t[5],propertyIndex:t[6]},s=i.nodeName&&i.nodeName.lastIndexOf(".");if(s!==void 0&&s!==-1){let r=i.nodeName.substring(s+1);Pv.indexOf(r)!==-1&&(i.nodeName=i.nodeName.substring(0,s),i.objectName=r)}if(i.propertyName===null||i.propertyName.length===0)throw new Error("PropertyBinding: can not parse propertyName from trackName: "+e);return i}static findNode(e,t){if(t===void 0||t===""||t==="."||t===-1||t===e.name||t===e.uuid)return e;if(e.skeleton){let i=e.skeleton.getBoneByName(t);if(i!==void 0)return i}if(e.children){let i=function(r){for(let o=0;o<r.length;o++){let a=r[o];if(a.name===t||a.uuid===t)return a;let l=i(a.children);if(l)return l}return null},s=i(e.children);if(s)return s}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(e,t){e[t]=this.targetObject[this.propertyName]}_getValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)e[t++]=i[s]}_getValue_arrayElement(e,t){e[t]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(e,t){this.resolvedProperty.toArray(e,t)}_setValue_direct(e,t){this.targetObject[this.propertyName]=e[t]}_setValue_direct_setNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++]}_setValue_array_setNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(e,t){this.resolvedProperty[this.propertyIndex]=e[t]}_setValue_arrayElement_setNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(e,t){this.resolvedProperty.fromArray(e,t)}_setValue_fromArray_setNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(e,t){this.bind(),this.getValue(e,t)}_setValue_unbound(e,t){this.bind(),this.setValue(e,t)}bind(){let e=this.node,t=this.parsedPath,i=t.objectName,s=t.propertyName,r=t.propertyIndex;if(e||(e=n.findNode(this.rootNode,t.nodeName),this.node=e),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!e){console.warn("THREE.PropertyBinding: No target node found for track: "+this.path+".");return}if(i){let c=t.objectIndex;switch(i){case"materials":if(!e.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.materials){console.error("THREE.PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.",this);return}e=e.material.materials;break;case"bones":if(!e.skeleton){console.error("THREE.PropertyBinding: Can not bind to bones as node does not have a skeleton.",this);return}e=e.skeleton.bones;for(let h=0;h<e.length;h++)if(e[h].name===c){c=h;break}break;case"map":if("map"in e){e=e.map;break}if(!e.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.map){console.error("THREE.PropertyBinding: Can not bind to material.map as node.material does not have a map.",this);return}e=e.material.map;break;default:if(e[i]===void 0){console.error("THREE.PropertyBinding: Can not bind to objectName of node undefined.",this);return}e=e[i]}if(c!==void 0){if(e[c]===void 0){console.error("THREE.PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.",this,e);return}e=e[c]}}let o=e[s];if(o===void 0){let c=t.nodeName;console.error("THREE.PropertyBinding: Trying to update property for track: "+c+"."+s+" but it wasn't found.",e);return}let a=this.Versioning.None;this.targetObject=e,e.needsUpdate!==void 0?a=this.Versioning.NeedsUpdate:e.matrixWorldNeedsUpdate!==void 0&&(a=this.Versioning.MatrixWorldNeedsUpdate);let l=this.BindingType.Direct;if(r!==void 0){if(s==="morphTargetInfluences"){if(!e.geometry){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.",this);return}if(!e.geometry.morphAttributes){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.",this);return}e.morphTargetDictionary[r]!==void 0&&(r=e.morphTargetDictionary[r])}l=this.BindingType.ArrayElement,this.resolvedProperty=o,this.propertyIndex=r}else o.fromArray!==void 0&&o.toArray!==void 0?(l=this.BindingType.HasFromToArray,this.resolvedProperty=o):Array.isArray(o)?(l=this.BindingType.EntireArray,this.resolvedProperty=o):this.propertyName=s;this.getValue=this.GetterByBindingType[l],this.setValue=this.SetterByBindingTypeAndVersioning[l][a]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};xt.Composite=Uc;xt.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3};xt.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2};xt.prototype.GetterByBindingType=[xt.prototype._getValue_direct,xt.prototype._getValue_array,xt.prototype._getValue_arrayElement,xt.prototype._getValue_toArray];xt.prototype.SetterByBindingTypeAndVersioning=[[xt.prototype._setValue_direct,xt.prototype._setValue_direct_setNeedsUpdate,xt.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[xt.prototype._setValue_array,xt.prototype._setValue_array_setNeedsUpdate,xt.prototype._setValue_array_setMatrixWorldNeedsUpdate],[xt.prototype._setValue_arrayElement,xt.prototype._setValue_arrayElement_setNeedsUpdate,xt.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[xt.prototype._setValue_fromArray,xt.prototype._setValue_fromArray_setNeedsUpdate,xt.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var Tx=new Float32Array(1);var ba=class{constructor(e,t,i=0,s=1/0){this.ray=new ts(e,t),this.near=i,this.far=s,this.camera=null,this.layers=new Lr,this.params={Mesh:{},Line:{threshold:1},LOD:{},Points:{threshold:1},Sprite:{}}}set(e,t){this.ray.set(e,t)}setFromCamera(e,t){t.isPerspectiveCamera?(this.ray.origin.setFromMatrixPosition(t.matrixWorld),this.ray.direction.set(e.x,e.y,.5).unproject(t).sub(this.ray.origin).normalize(),this.camera=t):t.isOrthographicCamera?(this.ray.origin.set(e.x,e.y,(t.near+t.far)/(t.near-t.far)).unproject(t),this.ray.direction.set(0,0,-1).transformDirection(t.matrixWorld),this.camera=t):console.error("THREE.Raycaster: Unsupported camera type: "+t.type)}intersectObject(e,t=!0,i=[]){return Nc(e,this,i,t),i.sort(xd),i}intersectObjects(e,t=!0,i=[]){for(let s=0,r=e.length;s<r;s++)Nc(e[s],this,i,t);return i.sort(xd),i}};function xd(n,e){return n.distance-e.distance}function Nc(n,e,t,i){if(n.layers.test(e.layers)&&n.raycast(e,t),i===!0){let s=n.children;for(let r=0,o=s.length;r<o;r++)Nc(s[r],e,t,!0)}}var Hn=class{constructor(e=1,t=0,i=0){return this.radius=e,this.phi=t,this.theta=i,this}set(e,t,i){return this.radius=e,this.phi=t,this.theta=i,this}copy(e){return this.radius=e.radius,this.phi=e.phi,this.theta=e.theta,this}makeSafe(){return this.phi=Math.max(1e-6,Math.min(Math.PI-1e-6,this.phi)),this}setFromVector3(e){return this.setFromCartesianCoords(e.x,e.y,e.z)}setFromCartesianCoords(e,t,i){return this.radius=Math.sqrt(e*e+t*t+i*i),this.radius===0?(this.theta=0,this.phi=0):(this.theta=Math.atan2(e,i),this.phi=Math.acos(Lt(t/this.radius,-1,1))),this}clone(){return new this.constructor().copy(this)}};typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:Oc}}));typeof window<"u"&&(window.__THREE__?console.warn("WARNING: Multiple instances of Three.js being imported."):window.__THREE__=Oc);var Yd={type:"change"},Jc={type:"start"},Zd={type:"end"},Ra=new ts,Jd=new gn,Lv=Math.cos(70*Ta.DEG2RAD),Ca=class extends Jn{constructor(e,t){super(),this.object=e,this.domElement=t,this.domElement.style.touchAction="none",this.enabled=!0,this.target=new b,this.cursor=new b,this.minDistance=0,this.maxDistance=1/0,this.minZoom=0,this.maxZoom=1/0,this.minTargetRadius=0,this.maxTargetRadius=1/0,this.minPolarAngle=0,this.maxPolarAngle=Math.PI,this.minAzimuthAngle=-1/0,this.maxAzimuthAngle=1/0,this.enableDamping=!1,this.dampingFactor=.05,this.enableZoom=!0,this.zoomSpeed=1,this.enableRotate=!0,this.rotateSpeed=1,this.enablePan=!0,this.panSpeed=1,this.screenSpacePanning=!0,this.keyPanSpeed=7,this.zoomToCursor=!1,this.autoRotate=!1,this.autoRotateSpeed=2,this.keys={LEFT:"ArrowLeft",UP:"ArrowUp",RIGHT:"ArrowRight",BOTTOM:"ArrowDown"},this.mouseButtons={LEFT:ls.ROTATE,MIDDLE:ls.DOLLY,RIGHT:ls.PAN},this.touches={ONE:cs.ROTATE,TWO:cs.DOLLY_PAN},this.target0=this.target.clone(),this.position0=this.object.position.clone(),this.zoom0=this.object.zoom,this._domElementKeyEvents=null,this.getPolarAngle=function(){return a.phi},this.getAzimuthalAngle=function(){return a.theta},this.getDistance=function(){return this.object.position.distanceTo(this.target)},this.listenToKeyEvents=function(L){L.addEventListener("keydown",ee),this._domElementKeyEvents=L},this.stopListenToKeyEvents=function(){this._domElementKeyEvents.removeEventListener("keydown",ee),this._domElementKeyEvents=null},this.saveState=function(){i.target0.copy(i.target),i.position0.copy(i.object.position),i.zoom0=i.object.zoom},this.reset=function(){i.target.copy(i.target0),i.object.position.copy(i.position0),i.object.zoom=i.zoom0,i.object.updateProjectionMatrix(),i.dispatchEvent(Yd),i.update(),r=s.NONE},this.update=function(){let L=new b,se=new cn().setFromUnitVectors(e.up,new b(0,1,0)),ye=se.clone().invert(),de=new b,De=new cn,tt=new b,ot=2*Math.PI;return function(ge=null){let O=i.object.position;L.copy(O).sub(i.target),L.applyQuaternion(se),a.setFromVector3(L),i.autoRotate&&r===s.NONE&&D(y(ge)),i.enableDamping?(a.theta+=l.theta*i.dampingFactor,a.phi+=l.phi*i.dampingFactor):(a.theta+=l.theta,a.phi+=l.phi);let pe=i.minAzimuthAngle,me=i.maxAzimuthAngle;isFinite(pe)&&isFinite(me)&&(pe<-Math.PI?pe+=ot:pe>Math.PI&&(pe-=ot),me<-Math.PI?me+=ot:me>Math.PI&&(me-=ot),pe<=me?a.theta=Math.max(pe,Math.min(me,a.theta)):a.theta=a.theta>(pe+me)/2?Math.max(pe,a.theta):Math.min(me,a.theta)),a.phi=Math.max(i.minPolarAngle,Math.min(i.maxPolarAngle,a.phi)),a.makeSafe(),i.enableDamping===!0?i.target.addScaledVector(h,i.dampingFactor):i.target.add(h),i.target.sub(i.cursor),i.target.clampLength(i.minTargetRadius,i.maxTargetRadius),i.target.add(i.cursor),i.zoomToCursor&&A||i.object.isOrthographicCamera?a.radius=J(a.radius):a.radius=J(a.radius*c),L.setFromSpherical(a),L.applyQuaternion(ye),O.copy(i.target).add(L),i.object.lookAt(i.target),i.enableDamping===!0?(l.theta*=1-i.dampingFactor,l.phi*=1-i.dampingFactor,h.multiplyScalar(1-i.dampingFactor)):(l.set(0,0,0),h.set(0,0,0));let ze=!1;if(i.zoomToCursor&&A){let Ue=null;if(i.object.isPerspectiveCamera){let at=L.length();Ue=J(at*c);let lt=at-Ue;i.object.position.addScaledVector(S,lt),i.object.updateMatrixWorld()}else if(i.object.isOrthographicCamera){let at=new b(C.x,C.y,0);at.unproject(i.object),i.object.zoom=Math.max(i.minZoom,Math.min(i.maxZoom,i.object.zoom/c)),i.object.updateProjectionMatrix(),ze=!0;let lt=new b(C.x,C.y,0);lt.unproject(i.object),i.object.position.sub(lt).add(at),i.object.updateMatrixWorld(),Ue=L.length()}else console.warn("WARNING: OrbitControls.js encountered an unknown camera type - zoom to cursor disabled."),i.zoomToCursor=!1;Ue!==null&&(this.screenSpacePanning?i.target.set(0,0,-1).transformDirection(i.object.matrix).multiplyScalar(Ue).add(i.object.position):(Ra.origin.copy(i.object.position),Ra.direction.set(0,0,-1).transformDirection(i.object.matrix),Math.abs(i.object.up.dot(Ra.direction))<Lv?e.lookAt(i.target):(Jd.setFromNormalAndCoplanarPoint(i.object.up,i.target),Ra.intersectPlane(Jd,i.target))))}else i.object.isOrthographicCamera&&(i.object.zoom=Math.max(i.minZoom,Math.min(i.maxZoom,i.object.zoom/c)),i.object.updateProjectionMatrix(),ze=!0);return c=1,A=!1,ze||de.distanceToSquared(i.object.position)>o||8*(1-De.dot(i.object.quaternion))>o||tt.distanceToSquared(i.target)>0?(i.dispatchEvent(Yd),de.copy(i.object.position),De.copy(i.object.quaternion),tt.copy(i.target),!0):!1}}(),this.dispose=function(){i.domElement.removeEventListener("contextmenu",Te),i.domElement.removeEventListener("pointerdown",Se),i.domElement.removeEventListener("pointercancel",E),i.domElement.removeEventListener("wheel",ne),i.domElement.removeEventListener("pointermove",T),i.domElement.removeEventListener("pointerup",E),i._domElementKeyEvents!==null&&(i._domElementKeyEvents.removeEventListener("keydown",ee),i._domElementKeyEvents=null)};let i=this,s={NONE:-1,ROTATE:0,DOLLY:1,PAN:2,TOUCH_ROTATE:3,TOUCH_PAN:4,TOUCH_DOLLY_PAN:5,TOUCH_DOLLY_ROTATE:6},r=s.NONE,o=1e-6,a=new Hn,l=new Hn,c=1,h=new b,d=new Y,u=new Y,f=new Y,g=new Y,v=new Y,m=new Y,p=new Y,x=new Y,_=new Y,S=new b,C=new Y,A=!1,R=[],I={};function y(L){return L!==null?2*Math.PI/60*i.autoRotateSpeed*L:2*Math.PI/60/60*i.autoRotateSpeed}function M(L){let se=Math.abs(L)/(100*(window.devicePixelRatio|0));return Math.pow(.95,i.zoomSpeed*se)}function D(L){l.theta-=L}function F(L){l.phi-=L}let Z=function(){let L=new b;return function(ye,de){L.setFromMatrixColumn(de,0),L.multiplyScalar(-ye),h.add(L)}}(),N=function(){let L=new b;return function(ye,de){i.screenSpacePanning===!0?L.setFromMatrixColumn(de,1):(L.setFromMatrixColumn(de,0),L.crossVectors(i.object.up,L)),L.multiplyScalar(ye),h.add(L)}}(),B=function(){let L=new b;return function(ye,de){let De=i.domElement;if(i.object.isPerspectiveCamera){let tt=i.object.position;L.copy(tt).sub(i.target);let ot=L.length();ot*=Math.tan(i.object.fov/2*Math.PI/180),Z(2*ye*ot/De.clientHeight,i.object.matrix),N(2*de*ot/De.clientHeight,i.object.matrix)}else i.object.isOrthographicCamera?(Z(ye*(i.object.right-i.object.left)/i.object.zoom/De.clientWidth,i.object.matrix),N(de*(i.object.top-i.object.bottom)/i.object.zoom/De.clientHeight,i.object.matrix)):(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - pan disabled."),i.enablePan=!1)}}();function W(L){i.object.isPerspectiveCamera||i.object.isOrthographicCamera?c/=L:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),i.enableZoom=!1)}function Q(L){i.object.isPerspectiveCamera||i.object.isOrthographicCamera?c*=L:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),i.enableZoom=!1)}function j(L,se){if(!i.zoomToCursor)return;A=!0;let ye=i.domElement.getBoundingClientRect(),de=L-ye.left,De=se-ye.top,tt=ye.width,ot=ye.height;C.x=de/tt*2-1,C.y=-(De/ot)*2+1,S.set(C.x,C.y,1).unproject(i.object).sub(i.object.position).normalize()}function J(L){return Math.max(i.minDistance,Math.min(i.maxDistance,L))}function re(L){d.set(L.clientX,L.clientY)}function ae(L){j(L.clientX,L.clientX),p.set(L.clientX,L.clientY)}function be(L){g.set(L.clientX,L.clientY)}function q(L){u.set(L.clientX,L.clientY),f.subVectors(u,d).multiplyScalar(i.rotateSpeed);let se=i.domElement;D(2*Math.PI*f.x/se.clientHeight),F(2*Math.PI*f.y/se.clientHeight),d.copy(u),i.update()}function oe(L){x.set(L.clientX,L.clientY),_.subVectors(x,p),_.y>0?W(M(_.y)):_.y<0&&Q(M(_.y)),p.copy(x),i.update()}function Ee(L){v.set(L.clientX,L.clientY),m.subVectors(v,g).multiplyScalar(i.panSpeed),B(m.x,m.y),g.copy(v),i.update()}function Ie(L){j(L.clientX,L.clientY),L.deltaY<0?Q(M(L.deltaY)):L.deltaY>0&&W(M(L.deltaY)),i.update()}function Ae(L){let se=!1;switch(L.code){case i.keys.UP:L.ctrlKey||L.metaKey||L.shiftKey?F(2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):B(0,i.keyPanSpeed),se=!0;break;case i.keys.BOTTOM:L.ctrlKey||L.metaKey||L.shiftKey?F(-2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):B(0,-i.keyPanSpeed),se=!0;break;case i.keys.LEFT:L.ctrlKey||L.metaKey||L.shiftKey?D(2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):B(i.keyPanSpeed,0),se=!0;break;case i.keys.RIGHT:L.ctrlKey||L.metaKey||L.shiftKey?D(-2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):B(-i.keyPanSpeed,0),se=!0;break}se&&(L.preventDefault(),i.update())}function ke(L){if(R.length===1)d.set(L.pageX,L.pageY);else{let se=et(L),ye=.5*(L.pageX+se.x),de=.5*(L.pageY+se.y);d.set(ye,de)}}function Ge(L){if(R.length===1)g.set(L.pageX,L.pageY);else{let se=et(L),ye=.5*(L.pageX+se.x),de=.5*(L.pageY+se.y);g.set(ye,de)}}function Pe(L){let se=et(L),ye=L.pageX-se.x,de=L.pageY-se.y,De=Math.sqrt(ye*ye+de*de);p.set(0,De)}function We(L){i.enableZoom&&Pe(L),i.enablePan&&Ge(L)}function U(L){i.enableZoom&&Pe(L),i.enableRotate&&ke(L)}function fe(L){if(R.length==1)u.set(L.pageX,L.pageY);else{let ye=et(L),de=.5*(L.pageX+ye.x),De=.5*(L.pageY+ye.y);u.set(de,De)}f.subVectors(u,d).multiplyScalar(i.rotateSpeed);let se=i.domElement;D(2*Math.PI*f.x/se.clientHeight),F(2*Math.PI*f.y/se.clientHeight),d.copy(u)}function $(L){if(R.length===1)v.set(L.pageX,L.pageY);else{let se=et(L),ye=.5*(L.pageX+se.x),de=.5*(L.pageY+se.y);v.set(ye,de)}m.subVectors(v,g).multiplyScalar(i.panSpeed),B(m.x,m.y),g.copy(v)}function ue(L){let se=et(L),ye=L.pageX-se.x,de=L.pageY-se.y,De=Math.sqrt(ye*ye+de*de);x.set(0,De),_.set(0,Math.pow(x.y/p.y,i.zoomSpeed)),W(_.y),p.copy(x);let tt=(L.pageX+se.x)*.5,ot=(L.pageY+se.y)*.5;j(tt,ot)}function K(L){i.enableZoom&&ue(L),i.enablePan&&$(L)}function Le(L){i.enableZoom&&ue(L),i.enableRotate&&fe(L)}function Se(L){i.enabled!==!1&&(R.length===0&&(i.domElement.setPointerCapture(L.pointerId),i.domElement.addEventListener("pointermove",T),i.domElement.addEventListener("pointerup",E)),Fe(L),L.pointerType==="touch"?Ce(L):H(L))}function T(L){i.enabled!==!1&&(L.pointerType==="touch"?Me(L):le(L))}function E(L){qe(L),R.length===0&&(i.domElement.releasePointerCapture(L.pointerId),i.domElement.removeEventListener("pointermove",T),i.domElement.removeEventListener("pointerup",E)),i.dispatchEvent(Zd),r=s.NONE}function H(L){let se;switch(L.button){case 0:se=i.mouseButtons.LEFT;break;case 1:se=i.mouseButtons.MIDDLE;break;case 2:se=i.mouseButtons.RIGHT;break;default:se=-1}switch(se){case ls.DOLLY:if(i.enableZoom===!1)return;ae(L),r=s.DOLLY;break;case ls.ROTATE:if(L.ctrlKey||L.metaKey||L.shiftKey){if(i.enablePan===!1)return;be(L),r=s.PAN}else{if(i.enableRotate===!1)return;re(L),r=s.ROTATE}break;case ls.PAN:if(L.ctrlKey||L.metaKey||L.shiftKey){if(i.enableRotate===!1)return;re(L),r=s.ROTATE}else{if(i.enablePan===!1)return;be(L),r=s.PAN}break;default:r=s.NONE}r!==s.NONE&&i.dispatchEvent(Jc)}function le(L){switch(r){case s.ROTATE:if(i.enableRotate===!1)return;q(L);break;case s.DOLLY:if(i.enableZoom===!1)return;oe(L);break;case s.PAN:if(i.enablePan===!1)return;Ee(L);break}}function ne(L){i.enabled===!1||i.enableZoom===!1||r!==s.NONE||(L.preventDefault(),i.dispatchEvent(Jc),Ie(L),i.dispatchEvent(Zd))}function ee(L){i.enabled===!1||i.enablePan===!1||Ae(L)}function Ce(L){switch(ie(L),R.length){case 1:switch(i.touches.ONE){case cs.ROTATE:if(i.enableRotate===!1)return;ke(L),r=s.TOUCH_ROTATE;break;case cs.PAN:if(i.enablePan===!1)return;Ge(L),r=s.TOUCH_PAN;break;default:r=s.NONE}break;case 2:switch(i.touches.TWO){case cs.DOLLY_PAN:if(i.enableZoom===!1&&i.enablePan===!1)return;We(L),r=s.TOUCH_DOLLY_PAN;break;case cs.DOLLY_ROTATE:if(i.enableZoom===!1&&i.enableRotate===!1)return;U(L),r=s.TOUCH_DOLLY_ROTATE;break;default:r=s.NONE}break;default:r=s.NONE}r!==s.NONE&&i.dispatchEvent(Jc)}function Me(L){switch(ie(L),r){case s.TOUCH_ROTATE:if(i.enableRotate===!1)return;fe(L),i.update();break;case s.TOUCH_PAN:if(i.enablePan===!1)return;$(L),i.update();break;case s.TOUCH_DOLLY_PAN:if(i.enableZoom===!1&&i.enablePan===!1)return;K(L),i.update();break;case s.TOUCH_DOLLY_ROTATE:if(i.enableZoom===!1&&i.enableRotate===!1)return;Le(L),i.update();break;default:r=s.NONE}}function Te(L){i.enabled!==!1&&L.preventDefault()}function Fe(L){R.push(L.pointerId)}function qe(L){delete I[L.pointerId];for(let se=0;se<R.length;se++)if(R[se]==L.pointerId){R.splice(se,1);return}}function ie(L){let se=I[L.pointerId];se===void 0&&(se=new Y,I[L.pointerId]=se),se.set(L.pageX,L.pageY)}function et(L){let se=L.pointerId===R[0]?R[1]:R[0];return I[se]}i.domElement.addEventListener("contextmenu",Te),i.domElement.addEventListener("pointerdown",Se),i.domElement.addEventListener("pointercancel",E),i.domElement.addEventListener("wheel",ne,{passive:!1}),this.update()}};var Xr=new b;function Cn(n,e,t,i,s,r){let o=2*Math.PI*s/4,a=Math.max(r-2*s,0),l=Math.PI/4;Xr.copy(e),Xr[i]=0,Xr.normalize();let c=.5*o/(o+a),h=1-Xr.angleTo(n)/l;return Math.sign(Xr[t])===1?h*c:a/(o+a)+c+c*(1-h)}var ct=class extends zn{constructor(e=1,t=1,i=1,s=2,r=.1){if(s=s*2+1,r=Math.min(e/2,t/2,i/2,r),super(1,1,1,s,s,s),s===1)return;let o=this.toNonIndexed();this.index=null,this.attributes.position=o.attributes.position,this.attributes.normal=o.attributes.normal,this.attributes.uv=o.attributes.uv;let a=new b,l=new b,c=new b(e,t,i).divideScalar(2).subScalar(r),h=this.attributes.position.array,d=this.attributes.normal.array,u=this.attributes.uv.array,f=h.length/6,g=new b,v=.5/s;for(let m=0,p=0;m<h.length;m+=3,p+=2)switch(a.fromArray(h,m),l.copy(a),l.x-=Math.sign(l.x)*v,l.y-=Math.sign(l.y)*v,l.z-=Math.sign(l.z)*v,l.normalize(),h[m+0]=c.x*Math.sign(a.x)+l.x*r,h[m+1]=c.y*Math.sign(a.y)+l.y*r,h[m+2]=c.z*Math.sign(a.z)+l.z*r,d[m+0]=l.x,d[m+1]=l.y,d[m+2]=l.z,Math.floor(m/f)){case 0:g.set(1,0,0),u[p+0]=Cn(g,l,"z","y",r,i),u[p+1]=1-Cn(g,l,"y","z",r,t);break;case 1:g.set(-1,0,0),u[p+0]=1-Cn(g,l,"z","y",r,i),u[p+1]=1-Cn(g,l,"y","z",r,t);break;case 2:g.set(0,1,0),u[p+0]=1-Cn(g,l,"x","z",r,e),u[p+1]=Cn(g,l,"z","x",r,i);break;case 3:g.set(0,-1,0),u[p+0]=1-Cn(g,l,"x","z",r,e),u[p+1]=1-Cn(g,l,"z","x",r,i);break;case 4:g.set(0,0,1),u[p+0]=1-Cn(g,l,"x","y",r,e),u[p+1]=1-Cn(g,l,"y","x",r,t);break;case 5:g.set(0,0,-1),u[p+0]=Cn(g,l,"x","y",r,e),u[p+1]=1-Cn(g,l,"y","x",r,t);break}}};var Pa=class extends Ys{constructor(e=null){super();let t=new zn;t.deleteAttribute("uv");let i=new Kn({side:Nt}),s=new Kn,r=5;e!==null&&e._useLegacyLights===!1&&(r=900);let o=new Qs(16777215,r,28,2);o.position.set(.418,16.199,.3),this.add(o);let a=new st(t,i);a.position.set(-.757,13.219,.717),a.scale.set(31.713,28.305,28.591),this.add(a);let l=new st(t,s);l.position.set(-10.906,2.009,1.846),l.rotation.set(0,-.195,0),l.scale.set(2.328,7.905,4.651),this.add(l);let c=new st(t,s);c.position.set(-5.607,-.754,-.758),c.rotation.set(0,.994,0),c.scale.set(1.97,1.534,3.955),this.add(c);let h=new st(t,s);h.position.set(6.167,.857,7.803),h.rotation.set(0,.561,0),h.scale.set(3.927,6.285,3.687),this.add(h);let d=new st(t,s);d.position.set(-2.017,.018,6.124),d.rotation.set(0,.333,0),d.scale.set(2.002,4.566,2.064),this.add(d);let u=new st(t,s);u.position.set(2.291,-.756,-2.621),u.rotation.set(0,-.286,0),u.scale.set(1.546,1.552,1.496),this.add(u);let f=new st(t,s);f.position.set(-2.193,-.369,-5.547),f.rotation.set(0,.516,0),f.scale.set(3.875,3.487,2.986),this.add(f);let g=new st(t,nr(50));g.position.set(-16.116,14.37,8.208),g.scale.set(.1,2.428,2.739),this.add(g);let v=new st(t,nr(50));v.position.set(-16.109,18.021,-8.207),v.scale.set(.1,2.425,2.751),this.add(v);let m=new st(t,nr(17));m.position.set(14.904,12.198,-1.832),m.scale.set(.15,4.265,6.331),this.add(m);let p=new st(t,nr(43));p.position.set(-.462,8.89,14.52),p.scale.set(4.38,5.441,.088),this.add(p);let x=new st(t,nr(20));x.position.set(3.235,11.486,-12.541),x.scale.set(2.5,2,.1),this.add(x);let _=new st(t,nr(100));_.position.set(0,20,0),_.scale.set(1,.1,1),this.add(_)}dispose(){let e=new Set;this.traverse(t=>{t.isMesh&&(e.add(t.geometry),e.add(t.material))});for(let t of e)t.dispose()}};function nr(n){let e=new Vt;return e.color.setScalar(n),e}var Ia={name:"CopyShader",uniforms:{tDiffuse:{value:null},opacity:{value:1}},vertexShader:`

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


		}`};var xn=class{constructor(){this.isPass=!0,this.enabled=!0,this.needsSwap=!0,this.clear=!1,this.renderToScreen=!1}setSize(){}render(){console.error("THREE.Pass: .render() must be implemented in derived pass.")}dispose(){}},Dv=new Xs(-1,1,1,-1,0,1),$c=class extends bt{constructor(){super(),this.setAttribute("position",new Ze([-1,3,0,-1,-1,0,3,-1,0],3)),this.setAttribute("uv",new Ze([0,2,0,0,2,0],2))}},Uv=new $c,Ui=class{constructor(e){this._mesh=new st(Uv,e)}dispose(){this._mesh.geometry.dispose()}render(e){e.render(this._mesh,Dv)}get material(){return this._mesh.material}set material(e){this._mesh.material=e}};var ir=class extends xn{constructor(e,t){super(),this.textureID=t!==void 0?t:"tDiffuse",e instanceof Dt?(this.uniforms=e.uniforms,this.material=e):e&&(this.uniforms=Di.clone(e.uniforms),this.material=new Dt({name:e.name!==void 0?e.name:"unspecified",defines:Object.assign({},e.defines),uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader})),this.fsQuad=new Ui(this.material)}render(e,t,i){this.uniforms[this.textureID]&&(this.uniforms[this.textureID].value=i.texture),this.fsQuad.material=this.material,this.renderToScreen?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this.fsQuad.render(e))}dispose(){this.material.dispose(),this.fsQuad.dispose()}};var qr=class extends xn{constructor(e,t){super(),this.scene=e,this.camera=t,this.clear=!0,this.needsSwap=!1,this.inverse=!1}render(e,t,i){let s=e.getContext(),r=e.state;r.buffers.color.setMask(!1),r.buffers.depth.setMask(!1),r.buffers.color.setLocked(!0),r.buffers.depth.setLocked(!0);let o,a;this.inverse?(o=0,a=1):(o=1,a=0),r.buffers.stencil.setTest(!0),r.buffers.stencil.setOp(s.REPLACE,s.REPLACE,s.REPLACE),r.buffers.stencil.setFunc(s.ALWAYS,o,4294967295),r.buffers.stencil.setClear(a),r.buffers.stencil.setLocked(!0),e.setRenderTarget(i),this.clear&&e.clear(),e.render(this.scene,this.camera),e.setRenderTarget(t),this.clear&&e.clear(),e.render(this.scene,this.camera),r.buffers.color.setLocked(!1),r.buffers.depth.setLocked(!1),r.buffers.color.setMask(!0),r.buffers.depth.setMask(!0),r.buffers.stencil.setLocked(!1),r.buffers.stencil.setFunc(s.EQUAL,1,4294967295),r.buffers.stencil.setOp(s.KEEP,s.KEEP,s.KEEP),r.buffers.stencil.setLocked(!0)}},La=class extends xn{constructor(){super(),this.needsSwap=!1}render(e){e.state.buffers.stencil.setLocked(!1),e.state.buffers.stencil.setTest(!1)}};var Yr=class{constructor(e,t){if(this.renderer=e,this._pixelRatio=e.getPixelRatio(),t===void 0){let i=e.getSize(new Y);this._width=i.width,this._height=i.height,t=new Xt(this._width*this._pixelRatio,this._height*this._pixelRatio,{type:yn}),t.texture.name="EffectComposer.rt1"}else this._width=t.width,this._height=t.height;this.renderTarget1=t,this.renderTarget2=t.clone(),this.renderTarget2.texture.name="EffectComposer.rt2",this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2,this.renderToScreen=!0,this.passes=[],this.copyPass=new ir(Ia),this.copyPass.material.blending=qn,this.clock=new Ma}swapBuffers(){let e=this.readBuffer;this.readBuffer=this.writeBuffer,this.writeBuffer=e}addPass(e){this.passes.push(e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}insertPass(e,t){this.passes.splice(t,0,e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}removePass(e){let t=this.passes.indexOf(e);t!==-1&&this.passes.splice(t,1)}isLastEnabledPass(e){for(let t=e+1;t<this.passes.length;t++)if(this.passes[t].enabled)return!1;return!0}render(e){e===void 0&&(e=this.clock.getDelta());let t=this.renderer.getRenderTarget(),i=!1;for(let s=0,r=this.passes.length;s<r;s++){let o=this.passes[s];if(o.enabled!==!1){if(o.renderToScreen=this.renderToScreen&&this.isLastEnabledPass(s),o.render(this.renderer,this.writeBuffer,this.readBuffer,e,i),o.needsSwap){if(i){let a=this.renderer.getContext(),l=this.renderer.state.buffers.stencil;l.setFunc(a.NOTEQUAL,1,4294967295),this.copyPass.render(this.renderer,this.writeBuffer,this.readBuffer,e),l.setFunc(a.EQUAL,1,4294967295)}this.swapBuffers()}qr!==void 0&&(o instanceof qr?i=!0:o instanceof La&&(i=!1))}}this.renderer.setRenderTarget(t)}reset(e){if(e===void 0){let t=this.renderer.getSize(new Y);this._pixelRatio=this.renderer.getPixelRatio(),this._width=t.width,this._height=t.height,e=this.renderTarget1.clone(),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.renderTarget1=e,this.renderTarget2=e.clone(),this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2}setSize(e,t){this._width=e,this._height=t;let i=this._width*this._pixelRatio,s=this._height*this._pixelRatio;this.renderTarget1.setSize(i,s),this.renderTarget2.setSize(i,s);for(let r=0;r<this.passes.length;r++)this.passes[r].setSize(i,s)}setPixelRatio(e){this._pixelRatio=e,this.setSize(this._width,this._height)}dispose(){this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.copyPass.dispose()}};var Zr=class extends xn{constructor(e,t,i=null,s=null,r=null){super(),this.scene=e,this.camera=t,this.overrideMaterial=i,this.clearColor=s,this.clearAlpha=r,this.clear=!0,this.clearDepth=!1,this.needsSwap=!1,this._oldClearColor=new xe}render(e,t,i){let s=e.autoClear;e.autoClear=!1;let r,o;this.overrideMaterial!==null&&(o=this.scene.overrideMaterial,this.scene.overrideMaterial=this.overrideMaterial),this.clearColor!==null&&(e.getClearColor(this._oldClearColor),e.setClearColor(this.clearColor)),this.clearAlpha!==null&&(r=e.getClearAlpha(),e.setClearAlpha(this.clearAlpha)),this.clearDepth==!0&&e.clearDepth(),e.setRenderTarget(this.renderToScreen?null:i),this.clear===!0&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),e.render(this.scene,this.camera),this.clearColor!==null&&e.setClearColor(this._oldClearColor),this.clearAlpha!==null&&e.setClearAlpha(r),this.overrideMaterial!==null&&(this.scene.overrideMaterial=o),e.autoClear=s}};var $d={name:"LuminosityHighPassShader",shaderID:"luminosityHighPass",uniforms:{tDiffuse:{value:null},luminosityThreshold:{value:1},smoothWidth:{value:1},defaultColor:{value:new xe(0)},defaultOpacity:{value:0}},vertexShader:`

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

		}`};var sr=class n extends xn{constructor(e,t,i,s){super(),this.strength=t!==void 0?t:1,this.radius=i,this.threshold=s,this.resolution=e!==void 0?new Y(e.x,e.y):new Y(256,256),this.clearColor=new xe(0,0,0),this.renderTargetsHorizontal=[],this.renderTargetsVertical=[],this.nMips=5;let r=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);this.renderTargetBright=new Xt(r,o,{type:yn}),this.renderTargetBright.texture.name="UnrealBloomPass.bright",this.renderTargetBright.texture.generateMipmaps=!1;for(let d=0;d<this.nMips;d++){let u=new Xt(r,o,{type:yn});u.texture.name="UnrealBloomPass.h"+d,u.texture.generateMipmaps=!1,this.renderTargetsHorizontal.push(u);let f=new Xt(r,o,{type:yn});f.texture.name="UnrealBloomPass.v"+d,f.texture.generateMipmaps=!1,this.renderTargetsVertical.push(f),r=Math.round(r/2),o=Math.round(o/2)}let a=$d;this.highPassUniforms=Di.clone(a.uniforms),this.highPassUniforms.luminosityThreshold.value=s,this.highPassUniforms.smoothWidth.value=.01,this.materialHighPassFilter=new Dt({uniforms:this.highPassUniforms,vertexShader:a.vertexShader,fragmentShader:a.fragmentShader}),this.separableBlurMaterials=[];let l=[3,5,7,9,11];r=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);for(let d=0;d<this.nMips;d++)this.separableBlurMaterials.push(this.getSeperableBlurMaterial(l[d])),this.separableBlurMaterials[d].uniforms.invSize.value=new Y(1/r,1/o),r=Math.round(r/2),o=Math.round(o/2);this.compositeMaterial=this.getCompositeMaterial(this.nMips),this.compositeMaterial.uniforms.blurTexture1.value=this.renderTargetsVertical[0].texture,this.compositeMaterial.uniforms.blurTexture2.value=this.renderTargetsVertical[1].texture,this.compositeMaterial.uniforms.blurTexture3.value=this.renderTargetsVertical[2].texture,this.compositeMaterial.uniforms.blurTexture4.value=this.renderTargetsVertical[3].texture,this.compositeMaterial.uniforms.blurTexture5.value=this.renderTargetsVertical[4].texture,this.compositeMaterial.uniforms.bloomStrength.value=t,this.compositeMaterial.uniforms.bloomRadius.value=.1;let c=[1,.8,.6,.4,.2];this.compositeMaterial.uniforms.bloomFactors.value=c,this.bloomTintColors=[new b(1,1,1),new b(1,1,1),new b(1,1,1),new b(1,1,1),new b(1,1,1)],this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors;let h=Ia;this.copyUniforms=Di.clone(h.uniforms),this.blendMaterial=new Dt({uniforms:this.copyUniforms,vertexShader:h.vertexShader,fragmentShader:h.fragmentShader,blending:li,depthTest:!1,depthWrite:!1,transparent:!0}),this.enabled=!0,this.needsSwap=!1,this._oldClearColor=new xe,this.oldClearAlpha=1,this.basic=new Vt,this.fsQuad=new Ui(null)}dispose(){for(let e=0;e<this.renderTargetsHorizontal.length;e++)this.renderTargetsHorizontal[e].dispose();for(let e=0;e<this.renderTargetsVertical.length;e++)this.renderTargetsVertical[e].dispose();this.renderTargetBright.dispose();for(let e=0;e<this.separableBlurMaterials.length;e++)this.separableBlurMaterials[e].dispose();this.compositeMaterial.dispose(),this.blendMaterial.dispose(),this.basic.dispose(),this.fsQuad.dispose()}setSize(e,t){let i=Math.round(e/2),s=Math.round(t/2);this.renderTargetBright.setSize(i,s);for(let r=0;r<this.nMips;r++)this.renderTargetsHorizontal[r].setSize(i,s),this.renderTargetsVertical[r].setSize(i,s),this.separableBlurMaterials[r].uniforms.invSize.value=new Y(1/i,1/s),i=Math.round(i/2),s=Math.round(s/2)}render(e,t,i,s,r){e.getClearColor(this._oldClearColor),this.oldClearAlpha=e.getClearAlpha();let o=e.autoClear;e.autoClear=!1,e.setClearColor(this.clearColor,0),r&&e.state.buffers.stencil.setTest(!1),this.renderToScreen&&(this.fsQuad.material=this.basic,this.basic.map=i.texture,e.setRenderTarget(null),e.clear(),this.fsQuad.render(e)),this.highPassUniforms.tDiffuse.value=i.texture,this.highPassUniforms.luminosityThreshold.value=this.threshold,this.fsQuad.material=this.materialHighPassFilter,e.setRenderTarget(this.renderTargetBright),e.clear(),this.fsQuad.render(e);let a=this.renderTargetBright;for(let l=0;l<this.nMips;l++)this.fsQuad.material=this.separableBlurMaterials[l],this.separableBlurMaterials[l].uniforms.colorTexture.value=a.texture,this.separableBlurMaterials[l].uniforms.direction.value=n.BlurDirectionX,e.setRenderTarget(this.renderTargetsHorizontal[l]),e.clear(),this.fsQuad.render(e),this.separableBlurMaterials[l].uniforms.colorTexture.value=this.renderTargetsHorizontal[l].texture,this.separableBlurMaterials[l].uniforms.direction.value=n.BlurDirectionY,e.setRenderTarget(this.renderTargetsVertical[l]),e.clear(),this.fsQuad.render(e),a=this.renderTargetsVertical[l];this.fsQuad.material=this.compositeMaterial,this.compositeMaterial.uniforms.bloomStrength.value=this.strength,this.compositeMaterial.uniforms.bloomRadius.value=this.radius,this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,e.setRenderTarget(this.renderTargetsHorizontal[0]),e.clear(),this.fsQuad.render(e),this.fsQuad.material=this.blendMaterial,this.copyUniforms.tDiffuse.value=this.renderTargetsHorizontal[0].texture,r&&e.state.buffers.stencil.setTest(!0),this.renderToScreen?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(i),this.fsQuad.render(e)),e.setClearColor(this._oldClearColor,this.oldClearAlpha),e.autoClear=o}getSeperableBlurMaterial(e){let t=[];for(let i=0;i<e;i++)t.push(.39894*Math.exp(-.5*i*i/(e*e))/e);return new Dt({defines:{KERNEL_RADIUS:e},uniforms:{colorTexture:{value:null},invSize:{value:new Y(.5,.5)},direction:{value:new Y(.5,.5)},gaussianCoefficients:{value:t}},vertexShader:`varying vec2 vUv;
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
				}`})}getCompositeMaterial(e){return new Dt({defines:{NUM_MIPS:e},uniforms:{blurTexture1:{value:null},blurTexture2:{value:null},blurTexture3:{value:null},blurTexture4:{value:null},blurTexture5:{value:null},bloomStrength:{value:1},bloomFactors:{value:null},bloomTintColors:{value:null},bloomRadius:{value:0}},vertexShader:`varying vec2 vUv;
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
				}`})}};sr.BlurDirectionX=new Y(1,0);sr.BlurDirectionY=new Y(0,1);var Kd={name:"OutputShader",uniforms:{tDiffuse:{value:null},toneMappingExposure:{value:1}},vertexShader:`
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

		}`};var Da=class extends xn{constructor(){super();let e=Kd;this.uniforms=Di.clone(e.uniforms),this.material=new ya({name:e.name,uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader}),this.fsQuad=new Ui(this.material),this._outputColorSpace=null,this._toneMapping=null}render(e,t,i){this.uniforms.tDiffuse.value=i.texture,this.uniforms.toneMappingExposure.value=e.toneMappingExposure,(this._outputColorSpace!==e.outputColorSpace||this._toneMapping!==e.toneMapping)&&(this._outputColorSpace=e.outputColorSpace,this._toneMapping=e.toneMapping,this.material.defines={},ht.getTransfer(this._outputColorSpace)===mt&&(this.material.defines.SRGB_TRANSFER=""),this._toneMapping===zc?this.material.defines.LINEAR_TONE_MAPPING="":this._toneMapping===Bc?this.material.defines.REINHARD_TONE_MAPPING="":this._toneMapping===kc?this.material.defines.CINEON_TONE_MAPPING="":this._toneMapping===Wr?this.material.defines.ACES_FILMIC_TONE_MAPPING="":this._toneMapping===Hc&&(this.material.defines.AGX_TONE_MAPPING=""),this.material.needsUpdate=!0),this.renderToScreen===!0?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this.fsQuad.render(e))}dispose(){this.material.dispose(),this.fsQuad.dispose()}};window.__stashBooted=!0;var pf=n=>document.querySelector(n),fr=(n,e)=>{let t={type:n,...e||{}};try{window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(t))}catch{}try{typeof window.onStashEvent=="function"&&window.onStashEvent(t)}catch{}};var Vn=(n,e,t)=>Math.max(e,Math.min(t,n)),pi=(n,e,t)=>n+(e-n)*t,Gt=(n,e,t,i)=>pi(n,e,1-Math.exp(-t*i)),Re=(n,e)=>n+Math.random()*(e-n),ch=n=>n[Math.floor(Math.random()*n.length)],hh=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches,Va=[{id:"cloud",name:"Cloud",shell:"#eef2f7",shade:"#c3ccd9",price:0},{id:"mint",name:"Mint",shell:"#c6f6dd",shade:"#7fd6ad",price:0},{id:"peach",name:"Peach",shell:"#fed7aa",shade:"#f0a46a",price:0},{id:"blush",name:"Blush",shell:"#fbcfe8",shade:"#e79cc4",price:0},{id:"lilac",name:"Lilac",shell:"#ddd6fe",shade:"#a99bf0",price:0},{id:"sky",name:"Sky",shell:"#bae6fd",shade:"#7cc4ec",price:0},{id:"lemon",name:"Lemon",shell:"#fef08a",shade:"#dcc548",price:0},{id:"coral",name:"Coral",shell:"#fecaca",shade:"#ee8f8f",price:0},{id:"graphite",name:"Graphite",shell:"#64748b",shade:"#3f4b5e",price:120},{id:"cherry",name:"Cherry",shell:"#fb7185",shade:"#be123c",price:150},{id:"ocean",name:"Ocean",shell:"#60a5fa",shade:"#1d4ed8",price:150},{id:"gold",name:"Gold",shell:"#fcd34d",shade:"#c08a0c",price:250,metal:!0},{id:"black",name:"Black",shell:"#23272f",shade:"#121419",price:150,gloss:!0}],ur=[{id:"green",name:"Green",hex:"#34d399",price:0},{id:"blue",name:"Blue",hex:"#60a5fa",price:0},{id:"pink",name:"Pink",hex:"#f472b6",price:0},{id:"white",name:"White",hex:"#f1f5f9",price:0},{id:"teal",name:"Teal",hex:"#2dd4bf",price:60},{id:"cyan",name:"Cyan",hex:"#22d3ee",price:60},{id:"purple",name:"Purple",hex:"#a78bfa",price:60},{id:"lime",name:"Lime",hex:"#a3e635",price:60}],yh=[{id:"dots",name:"Dots",price:0},{id:"big",name:"Big eyes",price:0},{id:"cat",name:"Cat",price:0},{id:"sunny",name:"Sunny",price:0},{id:"robot",name:"Robot",price:0},{id:"calm",name:"Calm",price:0},{id:"wink",name:"Wink",price:80},{id:"smirk",name:"Smirk",price:80},{id:"tongue",name:"Cheeky",price:80},{id:"kawaii",name:"Squee",price:90},{id:"shy",name:"Shy",price:90},{id:"heart",name:"Heart eyes",price:100},{id:"star",name:"Star eyes",price:100},{id:"sparkle",name:"Sparkle",price:120},{id:"pixel",name:"Pixel",price:120},{id:"money",name:"Money eyes",price:150}],Ka=[["hat","Hats"],["top","Tops"],["neck","Neck"],["hand","Hand"],["back","Back"],["bag","Bags"],["glasses","Glasses"],["watch","Watches"]],vh={hat:[{id:"bow",name:"Bow",price:60},{id:"beanie",name:"Beanie",price:80},{id:"cap",name:"Cap",price:100},{id:"bucket",name:"Bucket hat",price:120},{id:"headphones",name:"Headphones",price:150},{id:"crown",name:"Crown",price:600},{id:"party",name:"Party hat",price:70},{id:"beret",name:"Beret",price:90},{id:"chef",name:"Chef hat",price:110},{id:"tophat",name:"Top hat",price:140},{id:"flowercrown",name:"Flower crown",price:160}],top:[{id:"tee",name:"Coin tee",price:60},{id:"stripes",name:"Stripes",price:90},{id:"hawaiian",name:"Hawaiian",price:120},{id:"hoodie",name:"Hoodie",price:150},{id:"varsity",name:"Varsity",price:200},{id:"suit",name:"Suit",price:250},{id:"tiedye",name:"Tie-dye",price:110},{id:"football",name:"Football shirt",price:140},{id:"denim",name:"Denim jacket",price:180},{id:"puffer",name:"Puffer jacket",price:220}],neck:[{id:"bowtie",name:"Bow tie",price:50},{id:"scarf",name:"Scarf",price:100},{id:"chain",name:"Gold chain",price:180},{id:"chain67",name:"67 chain",price:67},{id:"bandana",name:"Bandana",price:70},{id:"medal",name:"Gold medal",price:120},{id:"pearls",name:"Pearls",price:160}],hand:[{id:"matcha",name:"Iced matcha",price:90},{id:"boba",name:"Boba tea",price:90},{id:"coin",name:"Gold coin",price:50},{id:"balloon",name:"Balloon",price:70},{id:"receipt",name:"Receipt",price:40},{id:"icecream",name:"Ice cream",price:60},{id:"coffee",name:"Coffee",price:80},{id:"piggy",name:"Piggy bank",price:100},{id:"phone",name:"Phone",price:130}],back:[{id:"backpack",name:"Backpack",price:150},{id:"cape",name:"Cape",price:300},{id:"wings",name:"Wings",price:350},{id:"jetpack",name:"Jetpack",price:400},{id:"skateboard",name:"Skateboard",price:220},{id:"guitar",name:"Guitar",price:280}],bag:[{id:"bumbag",name:"Bum bag",price:90},{id:"crossbody",name:"Crossbody",price:120},{id:"moneysack",name:"Money sack",price:200},{id:"tote",name:"Tote bag",price:100}],glasses:[{id:"round",name:"Round specs",price:90},{id:"star",name:"Star specs",price:120},{id:"shades",name:"Shades",price:150},{id:"visor",name:"Cyber visor",price:200},{id:"hearts",name:"Heart specs",price:110},{id:"goggles",name:"Ski goggles",price:170}],watch:[{id:"sport",name:"Sport",price:80},{id:"classic",name:"Classic",price:120},{id:"smart",name:"Smart",price:150},{id:"diamond",name:"Diamond",price:500},{id:"beads",name:"Bead bracelet",price:60},{id:"fitband",name:"Fitness band",price:160}]},mf=new Set(["hat","glasses"]),gf=new Set(["beanie","cap","bucket","crown","headphones","tophat","beret","chef"]),Oa=["baby","kid","teen","grown"],Nv=["ok","low","glitch","critical","dead"];var _f={baby:.84,kid:.88,teen:.96,grown:1.04},Jr={shell:"#a8b0bc",shade:"#7c8594"},xh={hat:null,top:null,neck:null,hand:null,back:null,bag:null,glasses:null,watch:null},Ov={colour:"cloud",led:"green",face:"dots",wear:{...xh}},he={...Ov,wear:{...xh},stage:"baby",life:"ok",mood:"happy"},yi=()=>Oa.includes(he.stage)?he.stage:"baby";var jd=()=>["low","glitch","critical"].includes(he.life),Mh=()=>(ur.find(n=>n.id===he.led)||ur[0]).hex,bh=()=>Va.find(n=>n.id===he.colour)||Va[0],Ln=pf("#c"),Eh=pf("#stage"),an;try{an=new Ur({canvas:Ln,antialias:!0,alpha:!0,powerPreference:"high-performance"})}catch(n){throw fr("error",{reason:"no_webgl"}),n}an.setPixelRatio(Math.min(window.devicePixelRatio||1,2));an.toneMapping=Wr;an.toneMappingExposure=.86;an.shadowMap.enabled=!0;an.shadowMap.type=Fc;var _t=new Ys,Fv=new qs(an);_t.environment=Fv.fromScene(new Pa,.04).texture;var Qd=(n,e,t)=>{let i=document.createElement("canvas");i.width=64,i.height=256;let s=i.getContext("2d"),r=s.createRadialGradient(32,100,0,32,110,190);r.addColorStop(0,n),r.addColorStop(.48,e),r.addColorStop(1,t),s.fillStyle=r,s.fillRect(0,0,64,256);let o=new ns(i);return o.colorSpace=At,o},uh={live:Qd("#2a3f66","#182644","#0f182b"),dead:Qd("#323b4b","#1e2430","#10141b")};_t.background=uh.live;var zt=new $t(34,1,.1,60);zt.position.set(.9,1.3,5);var bn=null,Mn=null,ef=null,zv=new Vt({color:0}),Bv=new $s({color:0}),Kc=new Map,kv=n=>{let e=n.material;return!e||Array.isArray(e)?!1:e===nl?!0:!!(e.emissive&&(e.emissiveIntensity||0)*Math.max(e.emissive.r,e.emissive.g,e.emissive.b)>.9)};try{let n=()=>new Xt(1,1,{type:yn,samples:4});Mn=new Yr(an,n()),Mn.renderToScreen=!1,Mn.addPass(new Zr(_t,zt)),ef=new sr(new Y(256,256),.55,.3,.32),Mn.addPass(ef);let e=new ir(new Dt({uniforms:{baseTexture:{value:null},bloomTexture:{value:Mn.renderTarget2.texture}},vertexShader:"varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",fragmentShader:"uniform sampler2D baseTexture; uniform sampler2D bloomTexture; varying vec2 vUv; void main() { gl_FragColor = texture2D(baseTexture, vUv) + vec4(texture2D(bloomTexture, vUv).rgb, 0.0); }"}),"baseTexture");e.needsSwap=!0,bn=new Yr(an,n()),bn.addPass(new Zr(_t,zt)),bn.addPass(e),bn.addPass(new Da)}catch{bn=null,Mn=null}var hs={frames:0,time:0,checked:!1},Ga=()=>{if(!bn||!Mn){an.render(_t,zt);return}let n=_t.background;_t.background=null,_t.traverse(e=>{(e.isMesh&&!kv(e)||e.isLine)&&(Kc.set(e,e.material),e.material=e.isLine?Bv:zv)}),Mn.render(),Kc.forEach((e,t)=>{t.material=e}),Kc.clear(),_t.background=n,bn.render()},Tt=new Ca(zt,Ln);Tt.enableDamping=!0;Tt.dampingFactor=.08;Tt.enablePan=!1;Tt.rotateSpeed=.75;Tt.zoomSpeed=.8;Tt.minPolarAngle=.28;Tt.maxPolarAngle=Math.PI*.54;Tt.target.set(0,.9,0);var dh=new va(14543103,1712952,.85);_t.add(dh);var gi=new er(16774890,2.3);gi.position.set(2.4,4.2,3.2);gi.castShadow=!0;gi.shadow.mapSize.set(2048,2048);Object.assign(gi.shadow.camera,{left:-2.2,right:2.2,top:3.2,bottom:-1.2,near:.5,far:14});gi.shadow.bias=-4e-4;gi.shadow.normalBias=.025;_t.add(gi);var to=new er(8246268,1.7);to.position.set(-3,2.6,-3.2);_t.add(to);var yf=new er(12891645,.5);yf.position.set(-3,1.2,2.5);_t.add(yf);function pt(n,e,t,i={}){let s=document.createElement("canvas");s.width=n,s.height=e;let r=s.getContext("2d");t(r,n,e);let o=new ns(s);return o.colorSpace=i.linear?ln:At,o.anisotropy=4,i.repeat&&(o.wrapS=o.wrapT=Cr,o.repeat.set(i.repeat[0],i.repeat[1])),o}function ja(n){return(e,t,i)=>{let s=e.createRadialGradient(t/2,i/2,0,t/2,i/2,t/2);n.forEach(([r,o])=>s.addColorStop(r,o)),e.fillStyle=s,e.fillRect(0,0,t,i)}}var Hv=new Vt({map:pt(256,256,ja([[0,"rgba(148,170,210,0.20)"],[.55,"rgba(120,140,180,0.08)"],[1,"rgba(0,0,0,0)"]])),transparent:!0,depthWrite:!1}),vf=new st(new Li(2.6,64),Hv);vf.rotation.x=-Math.PI/2;_t.add(vf);var xf=new Vt({color:3462041,transparent:!0,opacity:.16,depthWrite:!1}),Sh=new st(new ga(1.62,1.645,96),xf);Sh.rotation.x=-Math.PI/2;Sh.position.y=.003;_t.add(Sh);var Qa=new st(new vn(7,7),new _a({opacity:.3}));Qa.rotation.x=-Math.PI/2;Qa.position.y=.002;Qa.receiveShadow=!0;_t.add(Qa);var el=new st(new vn(1.7,1.7),new Vt({map:pt(128,128,ja([[0,"rgba(2,6,14,0.75)"],[.5,"rgba(2,6,14,0.3)"],[1,"rgba(2,6,14,0)"]])),transparent:!0,depthWrite:!1}));el.rotation.x=-Math.PI/2;el.position.y=.004;_t.add(el);var zi=(n,e={})=>new Ke({color:n,roughness:.42,metalness:0,clearcoat:.6,clearcoatRoughness:.28,...e}),Oe={shell:zi("#eef2f7",{sheen:.4,sheenColor:new xe("#ffffff"),sheenRoughness:.6}),shade:zi("#c3ccd9",{roughness:.5}),sleeve:zi("#eef2f7"),fore:zi("#eef2f7"),leg:zi("#c3ccd9",{roughness:.5}),dark:zi("#0b1220",{roughness:.25,clearcoat:1}),led:new Kn({color:0,emissive:new xe("#34d399"),emissiveIntensity:2.4,roughness:.3}),gold:new Ke({color:"#f5c542",metalness:1,roughness:.2,clearcoat:.5}),silver:new Ke({color:"#eef2f7",metalness:1,roughness:.14,clearcoat:.6}),glass:new Ke({color:"#ffffff",roughness:.05,metalness:0,transparent:!0,opacity:.28,clearcoat:1,side:Ut,depthWrite:!1})},jc=new Map,te=(n,e)=>{let t=n+JSON.stringify(e||{});return jc.has(t)||jc.set(t,zi(n,e)),jc.get(t)},Vv=(n,e=2)=>new Kn({color:0,emissive:new xe(n),emissiveIntensity:e});function z(n,e,t,i){let s=new st(n,e);return s.castShadow=!0,s.receiveShadow=!0,i&&(s.userData.part=i),t&&t.add(s),s}var _e=(n,e=0,t=0,i=0)=>{let s=new wi;return s.position.set(e,t,i),n&&n.add(s),s};function Mf(n,e,t,i){let s=n[0]-e,r=n[1]-e,o=n[2]-e,a=Math.max(Math.abs(t)-s,0),l=Math.max(Math.abs(i)-r,0),c=a*a+l*l;return c>=e*e?o:o+Math.sqrt(e*e-c)}function us(n,e,t,i,s,r,o,a=44,l=30){let c=new vn(n,e,a,l),h=c.attributes.position;for(let d=0;d<h.count;d++){let u=h.getX(d)+t,f=h.getY(d)+i;h.setXYZ(d,u,f,Mf(s,r,u,f)+o)}return c.computeVertexNormals(),c}var jr=[.64,.54,.5],lr=.4,bf=[.56,.54,.49],Th=.48,Fa=[.4,.3,.31],Bi=.24,tl=.48,Wa=.3,wh=512,Ef=348,ho=document.createElement("canvas");ho.width=wh;ho.height=Ef;var Gv=ho.getContext("2d"),io=new ns(ho);io.colorSpace=At;io.anisotropy=8;var nl=new Ke({color:16777215,map:io,emissive:16777215,emissiveMap:io,emissiveIntensity:1.3,roughness:.16,metalness:0,clearcoat:1,clearcoatRoughness:.05,alphaTest:.5});function Ni(n,e,t,i,s,r){n.beginPath(),n.moveTo(e+r,t),n.arcTo(e+i,t,e+i,t+s,r),n.arcTo(e+i,t+s,e,t+s,r),n.arcTo(e,t+s,e,t,r),n.arcTo(e,t,e+i,t,r),n.closePath()}function Ah(n,e,t,i){let s=e/wh;n.save(),n.setTransform(1,0,0,1,0,0),n.clearRect(0,0,e,t),Ni(n,0,0,e,t,t*.44),n.fillStyle=i.expr==="off"?"#070b13":"#0b1220",n.fill(),n.clip();let r=n.createRadialGradient(e*.38,t*.3,4,e*.5,t*.5,e*.62);if(r.addColorStop(0,"rgba(120,160,255,0.06)"),r.addColorStop(1,"rgba(0,0,0,0.3)"),n.fillStyle=r,n.fillRect(0,0,e,t),n.save(),i.crt){let y=Math.max(.015,1-i.crt*1.25),M=i.crt>.8?Math.max(.02,1-(i.crt-.8)*5):1;n.translate(e/2,t/2),n.scale(M,y),n.translate(-e/2,-t/2)}let o=i.col,a=i.glow??1;n.fillStyle=o,n.strokeStyle=o,n.lineCap="round",n.lineJoin="round",n.shadowColor=o,n.shadowBlur=26*s*a;let l=(i.lx||0)*24*s,c=(i.ly||0)*16*s,h=164*s+l,d=348*s+l,u=164*s+c,f=256*s+l,g=250*s+c,v=i.blink||0,m=(y,M,D)=>{n.save(),n.translate(y,M),n.scale(1,Math.max(.1,1-v)),D(),n.restore()},p=(y,M,D)=>{n.beginPath(),n.arc(y,M,D,0,Math.PI*2),n.fill()},x=(y,M,D,F=g)=>{n.lineWidth=D*s,n.beginPath(),n.moveTo(f-y*s,F),n.quadraticCurveTo(f,F+M*s,f+y*s,F),n.stroke()},_=(y,M)=>{n.beginPath(),n.moveTo(f-y*s,g-8*s),n.quadraticCurveTo(f,g+M*s,f+y*s,g-8*s),n.closePath(),n.fill()},S=(y,M,D,F)=>{n.lineWidth=F*s,n.beginPath(),n.arc(y,M+D*.45*s,D*s,Math.PI*1.12,Math.PI*1.88),n.stroke()},C=(y,M,D)=>{n.save(),n.shadowBlur=0,n.fillStyle="rgba(255,255,255,0.92)",p(y*s,M*s,D*s),n.restore()},A=(y=.42)=>{n.save(),n.shadowBlur=0,n.fillStyle=`rgba(251,113,133,${y})`,n.beginPath(),n.ellipse(90*s+l*.5,240*s+c*.5,34*s,18*s,0,0,Math.PI*2),n.ellipse(422*s+l*.5,240*s+c*.5,34*s,18*s,0,0,Math.PI*2),n.fill(),n.restore()},R=y=>{n.save(),n.shadowBlur=0,n.strokeStyle=`rgba(226,232,240,${y})`,n.lineWidth=5*s,n.beginPath(),n.moveTo(430*s,0),n.lineTo(388*s,72*s),n.lineTo(428*s,124*s),n.lineTo(356*s,206*s),n.lineTo(386*s,300*s),n.moveTo(388*s,72*s),n.lineTo(318*s,60*s),n.moveTo(428*s,124*s),n.lineTo(500*s,150*s),n.moveTo(356*s,206*s),n.lineTo(300*s,236*s),n.stroke(),n.restore()};switch(i.expr){case"big":m(h,u,()=>{p(0,0,54*s),C(-16,-18,15)}),m(d,u,()=>{p(0,0,54*s),C(-16,-18,15)}),x(34,28,18,g+10*s),A();break;case"cat":m(h,u,()=>p(0,0,30*s)),m(d,u,()=>p(0,0,30*s)),n.beginPath(),n.moveTo(f-14*s,g-36*s),n.lineTo(f+14*s,g-36*s),n.lineTo(f,g-22*s),n.closePath(),n.fill(),n.lineWidth=15*s,n.beginPath(),n.moveTo(f-52*s,g-4*s),n.quadraticCurveTo(f-26*s,g+32*s,f,g-6*s),n.quadraticCurveTo(f+26*s,g+32*s,f+52*s,g-4*s),n.stroke(),n.lineWidth=7*s,n.beginPath(),n.moveTo(34*s,206*s),n.lineTo(104*s,220*s),n.moveTo(34*s,250*s),n.lineTo(104*s,240*s),n.moveTo(478*s,206*s),n.lineTo(408*s,220*s),n.moveTo(478*s,250*s),n.lineTo(408*s,240*s),n.stroke(),A(.3);break;case"sunny":S(h,u,40,20),S(d,u,40,20),_(62,78),A(.5);break;case"wink":m(h,u,()=>p(0,0,36*s)),n.lineWidth=20*s,n.beginPath(),n.moveTo(d-36*s,u+6*s),n.quadraticCurveTo(d,u-30*s,d+36*s,u+6*s),n.stroke(),x(54,40,20),n.save(),n.shadowBlur=0,n.fillStyle="#fb7185",n.beginPath(),n.ellipse(f+22*s,g+26*s,16*s,13*s,0,0,Math.PI),n.fill(),n.restore(),A();break;case"pixel":{let y=22*s,M=(D,F,Z,N)=>n.fillRect(Z+D*y-y/2,N+F*y-y/2,y*.9,y*.9);m(h,u,()=>{M(-.5,-.5,0,0),M(.5,-.5,0,0),M(-.5,.5,0,0),M(.5,.5,0,0)}),m(d,u,()=>{M(-.5,-.5,0,0),M(.5,-.5,0,0),M(-.5,.5,0,0),M(.5,.5,0,0)}),[[-3,0],[-2,1],[-1,1],[0,1],[1,1],[2,1],[3,0]].forEach(([D,F])=>M(D,F,f,g-6*s)),n.save(),n.shadowBlur=0,n.fillStyle="rgba(11,18,32,0.55)";for(let D=0;D<e;D+=8*s)n.fillRect(D,0,2*s,t);for(let D=0;D<t;D+=8*s)n.fillRect(0,D,e,2*s);n.restore();break}case"worried":m(h,u+18*s,()=>p(0,0,26*s)),m(d,u+18*s,()=>p(0,0,26*s)),n.lineWidth=15*s,n.beginPath(),n.moveTo(h-44*s,u-36*s),n.lineTo(h+30*s,u-14*s),n.moveTo(d+44*s,u-36*s),n.lineTo(d-30*s,u-14*s),n.stroke(),n.lineWidth=17*s,n.beginPath(),n.moveTo(f-60*s,g+20*s),n.quadraticCurveTo(f-30*s,g-6*s,f,g+12*s),n.quadraticCurveTo(f+30*s,g+30*s,f+60*s,g+6*s),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="#7dd3fc",n.beginPath(),n.moveTo(452*s,56*s),n.quadraticCurveTo(474*s,92*s,452*s,100*s),n.quadraticCurveTo(430*s,92*s,452*s,56*s),n.fill(),n.restore();break;case"cheer":S(h,u,44,24),S(d,u,44,24),_(66,92),A(.55);break;case"squint":n.lineWidth=22*s,[h,d].forEach(y=>{n.beginPath(),n.moveTo(y-36*s,u+18*s),n.lineTo(y,u-16*s),n.lineTo(y+36*s,u+18*s),n.stroke()}),_(60,84),A(.6);break;case"sleepy":[h,d].forEach(y=>{n.beginPath(),n.arc(y,u+4*s,34*s,0,Math.PI),n.closePath(),n.fill(),n.lineWidth=10*s,n.beginPath(),n.moveTo(y-42*s,u+2*s),n.lineTo(y+42*s,u+2*s),n.stroke()}),x(22,6,16,g+8*s);break;case"dizzy":n.lineWidth=11*s,[h,d].forEach((y,M)=>{n.beginPath();for(let D=0;D<Math.PI*4.2;D+=.2){let F=(4+D*6.5)*s,Z=D*(M?-1:1)+i.t*6,N=y+Math.cos(Z)*F,B=u+Math.sin(Z)*F;D===0?n.moveTo(N,B):n.lineTo(N,B)}n.stroke()}),n.lineWidth=15*s,n.beginPath(),n.moveTo(f-56*s,g+10*s);for(let y=1;y<=8;y++)n.lineTo(f-56*s+y*14*s,g+10*s+(y%2?-12:12)*s);n.stroke();break;case"glitch":{m(h,u,()=>p(0,0,34*s)),n.fillRect(d-40*s,u-6*s,80*s,24*s),n.lineWidth=15*s,n.beginPath(),n.moveTo(f-64*s,g+10*s);for(let M=1;M<=6;M++)n.lineTo(f-64*s+M*21.3*s,g+10*s+(M%2?-22:0)*s);n.stroke(),n.shadowBlur=0,n.globalAlpha=.3,n.fillRect(0,70*s,e,16*s),n.fillRect(70*s,284*s,e*.6,10*s),n.globalAlpha=1;let y=3+Math.floor(Math.random()*4);for(let M=0;M<y;M++){let D=Math.random()*t,F=(6+Math.random()*34)*s,Z=(Math.random()-.5)*80*s;n.drawImage((ho===n.canvas,n.canvas),0,D,e,F,Z,D,e,F)}for(let M=0;M<6;M++)n.globalAlpha=.22,n.fillRect(Math.random()*e,Math.random()*t,Re(8,60)*s,Re(4,14)*s);n.globalAlpha=1;break}case"critical":n.lineWidth=20*s,[h,d].forEach(y=>{n.beginPath(),n.moveTo(y-30*s,u-30*s),n.lineTo(y+30*s,u+30*s),n.moveTo(y+30*s,u-30*s),n.lineTo(y-30*s,u+30*s),n.stroke()}),n.lineWidth=18*s,n.beginPath(),n.moveTo(f-56*s,g+26*s),n.quadraticCurveTo(f,g-28*s,f+56*s,g+26*s),n.stroke(),R(.85);break;case"off":n.shadowBlur=0,n.strokeStyle="#2b3646",n.lineWidth=14*s,n.beginPath(),n.arc(256*s,176*s,46*s,-Math.PI/2+.65,-Math.PI/2-.65+Math.PI*2),n.stroke(),n.beginPath(),n.moveTo(256*s,112*s),n.lineTo(256*s,172*s),n.stroke(),R(.55);break;case"boot":{n.font=`700 ${78*s}px Fredoka, 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("STASH",e/2,t*.42),n.lineWidth=6*s,Ni(n,e*.25,t*.62,e*.5,24*s,12*s),n.stroke(),Ni(n,e*.25+6*s,t*.62+6*s,Math.max(1,(e*.5-12*s)*Vn(i.progress,0,1)),12*s,6*s),n.fill();break}case"charge":{let y=e*.3,M=t*.28,D=e*.36,F=t*.44;n.lineWidth=14*s,Ni(n,y,M,D,F,22*s),n.stroke(),n.fillRect(y+D+8*s,M+F*.32,18*s,F*.36),Ni(n,y+18*s,M+18*s,Math.max(1,(D-36*s)*Vn(i.progress,0,1)),F-36*s,10*s),n.fill(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.moveTo(e*.5+6*s,M+26*s),n.lineTo(e*.45,t*.52),n.lineTo(e*.5,t*.52),n.lineTo(e*.48,M+F-26*s),n.lineTo(e*.56,t*.46),n.lineTo(e*.51,t*.46),n.closePath(),n.fill();break}case"robot":m(h,u,()=>{Ni(n,-36*s,-26*s,72*s,52*s,12*s),n.fill()}),m(d,u,()=>{Ni(n,-36*s,-26*s,72*s,52*s,12*s),n.fill()}),Ni(n,f-64*s,g-6*s,128*s,20*s,8*s),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",[-22,0,22].forEach(y=>n.fillRect(f+(y-3)*s,g-8*s,6*s,24*s)),n.restore();break;case"calm":n.lineWidth=18*s,[h,d].forEach(y=>{n.beginPath(),n.arc(y,u-14*s,36*s,Math.PI*.15,Math.PI*.85),n.stroke()}),x(36,22,16,g+4*s),A(.38);break;case"smirk":m(h,u+6*s,()=>p(0,0,32*s)),m(d,u+6*s,()=>p(0,0,32*s)),n.lineWidth=13*s,n.beginPath(),n.moveTo(d-40*s,u-48*s),n.quadraticCurveTo(d,u-74*s,d+42*s,u-52*s),n.stroke(),n.lineWidth=18*s,n.beginPath(),n.moveTo(f-52*s,g+14*s),n.quadraticCurveTo(f+10*s,g+30*s,f+58*s,g-14*s),n.stroke(),A(.3);break;case"tongue":m(h,u,()=>p(0,0,32*s)),n.lineWidth=18*s,n.beginPath(),n.moveTo(d-34*s,u-18*s),n.lineTo(d+30*s,u),n.lineTo(d-34*s,u+18*s),n.stroke(),_(58,62),n.save(),n.shadowBlur=0,n.fillStyle="#fb7185",n.beginPath(),n.ellipse(f+14*s,g+30*s,24*s,26*s,0,0,Math.PI*2),n.fill(),n.strokeStyle="#be123c",n.lineWidth=4*s,n.beginPath(),n.moveTo(f+14*s,g+14*s),n.lineTo(f+14*s,g+38*s),n.stroke(),n.restore(),A(.45);break;case"kawaii":n.lineWidth=20*s,n.beginPath(),n.moveTo(h-32*s,u-30*s),n.lineTo(h+26*s,u),n.lineTo(h-32*s,u+30*s),n.stroke(),n.beginPath(),n.moveTo(d+32*s,u-30*s),n.lineTo(d-26*s,u),n.lineTo(d+32*s,u+30*s),n.stroke(),n.lineWidth=14*s,n.beginPath(),n.moveTo(f-40*s,g),n.quadraticCurveTo(f-20*s,g+30*s,f,g+2*s),n.quadraticCurveTo(f+20*s,g+30*s,f+40*s,g),n.stroke(),A(.7);break;case"shy":m(h-10*s,u+20*s,()=>p(0,0,31*s)),m(d-10*s,u+20*s,()=>p(0,0,31*s)),n.lineWidth=12*s,n.beginPath(),n.moveTo(f-30*s,g+14*s),n.quadraticCurveTo(f-15*s,g+4*s,f,g+14*s),n.quadraticCurveTo(f+15*s,g+24*s,f+30*s,g+14*s),n.stroke(),A(.8),n.save(),n.shadowBlur=0,n.strokeStyle="rgba(251,113,133,0.9)",n.lineWidth=5*s,[70,92,114,398,420,442].forEach(y=>{n.beginPath(),n.moveTo(y*s+l*.5,228*s+c*.5),n.lineTo((y-10)*s+l*.5,252*s+c*.5),n.stroke()}),n.restore();break;case"heart":{let y=(D,F,Z)=>{n.beginPath(),n.moveTo(D,F+Z*.9),n.bezierCurveTo(D-Z*1.6,F-Z*.1,D-Z*.9,F-Z*1.3,D,F-Z*.45),n.bezierCurveTo(D+Z*.9,F-Z*1.3,D+Z*1.6,F-Z*.1,D,F+Z*.9),n.fill()};n.save(),n.fillStyle="#fb7185",n.shadowColor="#fb7185";let M=1+Math.sin((i.t||0)*7)*.06;m(h,u,()=>y(0,0,44*s*M)),m(d,u,()=>y(0,0,44*s*M)),n.restore(),_(54,70);break}case"star":{let y=(D,F,Z,N)=>{n.beginPath();for(let B=0;B<10;B++){let W=B/10*Math.PI*2-Math.PI/2,Q=B%2?N:Z;n.lineTo(D+Math.cos(W)*Q,F+Math.sin(W)*Q)}n.closePath(),n.fill()};n.save(),n.fillStyle="#fde047",n.shadowColor="#fde047";let M=Math.sin((i.t||0)*3)*.12;[h,d].forEach(D=>m(D,u,()=>{n.rotate(M),y(0,0,52*s,22*s)})),n.restore(),_(60,80),A(.4);break}case"sparkle":m(h,u,()=>{p(0,0,56*s),C(-18,-20,17),C(16,18,8)}),m(d,u,()=>{p(0,0,56*s),C(-18,-20,17),C(16,18,8)}),n.lineWidth=14*s,n.beginPath(),n.arc(f,g+8*s,16*s,0,Math.PI*2),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="rgba(255,255,255,0.9)",[[70,80,12],[450,70,10],[440,270,8]].forEach(([y,M,D])=>{let F=.6+.4*Math.abs(Math.sin((i.t||0)*4+y));n.beginPath(),n.moveTo(y*s,(M-D*1.8*F)*s),n.lineTo((y+D*.4)*s,M*s),n.lineTo(y*s,(M+D*1.8*F)*s),n.lineTo((y-D*.4)*s,M*s),n.closePath(),n.fill(),n.beginPath(),n.moveTo((y-D*1.8*F)*s,M*s),n.lineTo(y*s,(M+D*.4)*s),n.lineTo((y+D*1.8*F)*s,M*s),n.lineTo(y*s,(M-D*.4)*s),n.closePath(),n.fill()}),n.restore(),A(.5);break;case"money":n.save(),n.fillStyle="#fbbf24",n.shadowColor="#fbbf24",n.font=`800 ${128*s}px -apple-system, 'Helvetica Neue', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",[h,d].forEach(y=>m(y,u+6*s,()=>n.fillText("\xA3",0,0))),n.restore(),_(70,86),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.fillRect(f-64*s,g-8*s,128*s,10*s),n.restore();break;case"sip":n.lineWidth=18*s,[h,d].forEach(y=>{n.beginPath(),n.arc(y,u-10*s,34*s,Math.PI*.18,Math.PI*.82),n.stroke()}),n.beginPath(),n.ellipse(f-20*s,g+6*s,15*s,12*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(f-20*s,g+6*s,6*s,5*s,0,0,Math.PI*2),n.fill(),n.restore(),A(.6);break;case"content":n.lineWidth=18*s,[h,d].forEach(y=>{n.beginPath(),n.arc(y,u+18*s,36*s,Math.PI*1.15,Math.PI*1.85),n.stroke()}),x(40,26,16,g+4*s),A(.7);break;case"yawn":n.lineWidth=14*s,[h,d].forEach(y=>{n.beginPath(),n.moveTo(y-36*s,u+4*s),n.quadraticCurveTo(y,u+18*s,y+36*s,u+4*s),n.stroke()}),n.beginPath(),n.ellipse(f,g+14*s,30*s,40*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(f,g+16*s,19*s,28*s,0,0,Math.PI*2),n.fill(),n.restore();break;case"surprised":m(h,u-6*s,()=>{p(0,0,40*s),C(-12,-14,11)}),m(d,u-6*s,()=>{p(0,0,40*s),C(-12,-14,11)}),n.lineWidth=14*s,n.beginPath(),n.ellipse(f,g+12*s,20*s,26*s,0,0,Math.PI*2),n.stroke();break;default:m(h,u,()=>p(0,0,36*s)),m(d,u,()=>p(0,0,36*s)),x(52,42,20),A()}n.restore(),i.crt&&(n.save(),n.globalAlpha=Math.min(1,i.crt*2)*(1-Math.max(0,i.crt-.85)*6),n.fillStyle="#e2e8f0",n.fillRect(e*.1,t/2-2*s,e*.8*(i.crt>.8?Math.max(0,1-(i.crt-.8)*5):1),4*s),n.restore()),n.shadowBlur=0;let I=n.createLinearGradient(0,0,e*.55,t*.7);I.addColorStop(0,"rgba(255,255,255,0.07)"),I.addColorStop(.5,"rgba(255,255,255,0)"),n.fillStyle=I,n.fillRect(0,0,e,t),n.fillStyle="rgba(255,255,255,0.022)";for(let y=0;y<t;y+=6*s)n.fillRect(0,y,e,2*s);n.restore()}var un=_e(_t),ki=_e(un),Sf=_e(ki),Wv=[-1,1].map(n=>{let e=_e(Sf,n*.14,0,0);z(new ss(.1,.14,6,18),Oe.leg,e,"leg").position.y=.2;let t=z(new rt(.12,32,20),Oe.leg,e,"leg");t.position.set(0,.065,.03),t.scale.set(1,.62,1.25);let i=z(new Ve(.112,.118,.026,32),te("#334155",{roughness:.85,clearcoat:0}),e,"leg");return i.position.set(0,.016,.03),i.scale.z=1.25,e}),Tf=_e(ki);[-1,1].forEach(n=>{let e=z(new rt(1,24,16),Oe.shade,Tf,"leg");e.position.set(n*.2,.07,.08),e.scale.set(.16,.085,.19)});var dn=_e(ki),so=z(new ct(.8,.6,.62,5,Bi),Oe.shell,dn,"body");so.position.y=tl;var wf=z(new ct(.805,.2,.625,4,.09),Oe.shade,dn,"body");wf.position.y=.26;wf.scale.set(1,1,1);var Rh=z(new ct(.26,.055,.06,2,.025),Oe.dark,dn,"slot");Rh.position.set(0,.63,Mf(Fa,Bi,0,.63-tl)-.018);var il=z(new rt(.07,24,16),Oe.led,dn,"body");il.position.set(0,.44,.305);il.scale.z=.45;var jt=z(new ct(.8,.6,.62,6,Bi),Oe.sleeve,dn,"body");jt.position.y=tl;jt.scale.set(1.045,1.035,1.06);jt.visible=!1;var za=new gn(new b(0,1,0),-Wa);an.localClippingEnabled=!0;var Qc=(()=>{let n=Math.abs(Wa-tl)-(Fa[1]-Bi),e=Math.sqrt(Bi*Bi-n*n),t=(Fa[0]-Bi+e)*1.05,i=(Fa[2]-Bi+e)*1.066,s=e*1.05,r=new Kt;r.moveTo(-t+s,-i),r.lineTo(t-s,-i),r.absarc(t-s,-i+s,s,-Math.PI/2,0),r.lineTo(t,i-s),r.absarc(t-s,i-s,s,0,Math.PI/2),r.lineTo(-t+s,i),r.absarc(-t+s,i-s,s,Math.PI/2,Math.PI),r.lineTo(-t,-i+s),r.absarc(-t+s,-i+s,s,Math.PI,Math.PI*1.5);let o=r.getSpacedPoints(120).map(l=>new b(l.x,Wa+.006,l.y));o.pop();let a=z(new Ks(new is(o,!0),160,.018,8,!0),zi("#ffffff",{roughness:.8,clearcoat:.04}),dn,"body");return a.visible=!1,a})();function Af(n){let e=_e(ki,n*.45,.6,0),t=z(new ss(.074,.12,8,20),Oe.sleeve,e,"arm");t.position.y=-.095;let i=_e(e,0,-.19,0),s=z(new ss(.068,.1,8,20),Oe.fore,i,"arm");s.position.y=-.085;let r=_e(i,0,-.13,0),o=_e(i,0,-.205,0),a=_e(o),l=_e(a);l.scale.x=n;let c=z(new rt(1,32,22),Oe.shade,l,"arm");c.scale.set(.078,.084,.064);let h=z(new rt(1,24,16),Oe.shade,l,"arm");h.scale.set(.05,.03,.045),h.position.set(.02,.05,-.01);let d=_e(l);d.rotation.order="YXZ",[0,1,2].forEach(()=>z(new bt,Oe.shade,d,"arm"));let u=_e(l);z(new ss(.024,.036,6,14),Oe.shade,u,"arm").position.y=-.026;let f=_e(l),g=_e(f);g.scale.x=n;let v={g:e,elbow:i,upper:t,fore:s,hand:o,handUp:a,side:l,palm:c,fingers:d,thumb:u,holdIn:f,holdFix:g,wrist:r,s:n,grip:"",upright:0};return fh(v,"open"),v}var eh=new Map;function Xv(n,e,t=.022){let i=n.toFixed(3)+":"+e.toFixed(2)+":"+t;return eh.has(i)||eh.set(i,new Rt(n,t,12,24,e)),eh.get(i)}function fh(n,e,t=.09){let i=e+":"+t;if(n.grip===i)return;n.grip=i;let s=n.fingers,r=n.thumb,o=n.holdIn;s.rotation.set(0,0,0),s.position.set(0,0,0),s.scale.set(1,1,1),r.rotation.set(0,0,0),r.position.set(0,0,0),o.position.set(0,0,0),o.rotation.set(0,0,0);let a=s.children,l=(c,h,d,u)=>a.forEach((f,g)=>{f.geometry=Xv(c,h[g],u),f.position.set(0,0,d[g]),f.rotation.set(0,0,0)});if(e==="wrap"){let c=new b(.005,-.005,t+.045);l(t+.016,[Math.PI*.8,Math.PI*.86,Math.PI*.72],[-.036,.002,.04],.022),s.rotation.set(Math.PI/2,Math.PI*.32,0),s.position.copy(c);let h=Math.PI*.74;r.position.set(c.x+Math.cos(h)*(t+.016),c.y+.03,c.z+Math.sin(h)*(t+.016)*.55),r.rotation.set(.35,0,-.5),o.position.copy(c)}else if(e==="fist"){let c=new b(0,-.01,.05);l(.026,[Math.PI*1.3,Math.PI*1.35,Math.PI*1.2],[-.032,0,.032],.02),s.rotation.set(Math.PI/2,Math.PI*.42,0),s.position.copy(c),r.position.set(-.045,.035,.07),r.rotation.set(1,0,-1.3),o.position.copy(c)}else e==="pinch"?(l(.04,[Math.PI*.62,Math.PI*.55,Math.PI*.45],[-.026,0,.026],.02),s.rotation.set(0,Math.PI/2,Math.PI*.12),s.position.set(0,.04,.05),r.position.set(-.05,.05,.05),r.rotation.set(.2,0,-2.4),o.position.set(0,.09,.06)):(l(.045,[Math.PI*.45,Math.PI*.5,Math.PI*.42],[-.034,0,.034],.021),s.rotation.set(0,0,-Math.PI*.22),s.position.set(.012,-.03,0),r.position.set(-.055,0,.035),r.rotation.set(.4,0,-.75))}var fi=Af(-1),mi=Af(1),di=_e(ki,0,.74,0),yt=_e(di,0,.5,0),Rf=z(new ct(1.28,1.08,1,7,lr),Oe.shell,yt,"head"),Cf=z(new ct(1.12,1.08,.98,7,Th),Oe.shell,yt,"head"),Ch=z(us(1,.68,0,0,jr,lr,.004),nl,yt,"head"),Ph=z(us(.76,.5,0,-.03,bf,Th,.004),nl,yt,"head");Ch.castShadow=Ph.castShadow=!1;var ph=new Kn({color:0,emissive:new xe("#34d399"),emissiveIntensity:1.4,roughness:.4}),Ih=[-1,1].map(n=>{let e=z(new rt(.135,32,20),Oe.shade,yt,"head");e.position.set(n*.655,-.02,0),e.scale.set(.55,1,1);let t=z(new Rt(.075,.012,10,36),ph,e,"head");return t.rotation.y=Math.PI/2,t.position.x=n*.118,t.scale.set(1/.55*.55,1,1),t.castShadow=!1,e}),ro=_e(yt,0,.5,0),Qr=z(new Ve(.026,.032,.28,14),Oe.shade,ro,"antenna");Qr.position.y=.14;var cr=z(new rt(.066,24,16),Oe.led,ro,"antenna");cr.position.y=.3;var Pf=pt(128,128,ja([[0,"rgba(255,255,255,1)"],[.25,"rgba(255,255,255,0.45)"],[1,"rgba(255,255,255,0)"]])),Hi=new Js(new Zs({map:Pf,color:3462041,transparent:!0,depthWrite:!1,blending:li,opacity:.9}));Hi.scale.setScalar(.5);Hi.userData.noHit=!0;cr.add(Hi);var ds=new Js(Hi.material.clone());ds.scale.setScalar(.42);ds.userData.noHit=!0;ds.position.z=.06;il.add(ds);var oo=new Qs(3462041,.9,2.2,2);oo.position.set(0,-.05,.85);yt.add(oo);var If=_e(yt,0,.54,0),eo=_e(yt,0,.02,.5),qv=_e(yt),th=_e(dn),Yv=_e(dn),nh=_e(dn),Qn=_e(yt,.27,.12,.42);{let n=[new b(0,0,0),new b(.05,.16,.03),new b(-.02,.34,.05),new b(.07,.52,.04),new b(.16,.66,.02)],e=new is(n);z(new Ks(e,40,.022,8),te("#16a34a",{roughness:.6}),Qn,"plant");let t=(r,o,a,l)=>{let c=e.getPoint(r),h=z(new rt(1,18,12),te(l,{roughness:.5}),Qn,"plant");h.position.copy(c),h.scale.set(.13*a,.045*a,.06*a),h.rotation.set(.2,0,o),h.translateX(.1*a*Math.sign(o))};t(.3,.6,1,"#22c55e"),t(.52,-.7,.9,"#4ade80"),t(.74,.5,.8,"#22c55e");let i=e.getPoint(1),s=_e(Qn,i.x,i.y,i.z);for(let r=0;r<6;r++){let o=r/6*Math.PI*2,a=z(new rt(.055,16,12),te("#f9a8d4",{roughness:.5,sheen:1,sheenColor:new xe("#fff")}),s,"plant");a.position.set(Math.cos(o)*.065,Math.sin(o)*.065,0),a.scale.z=.5}z(new rt(.04,16,12),te("#fde047",{roughness:.6}),s,"plant").position.z=.02,s.rotation.x=-.4}Qn.scale.setScalar(.001);Qn.visible=!1;var ao=_e(_t);{let n=te("#22c55e",{roughness:.7,clearcoat:0}),e=te("#16a34a",{roughness:.7,clearcoat:0});for(let t=0;t<26;t++){let i=Re(0,Math.PI*2),s=Re(.38,1.05),r=_e(ao,Math.cos(i)*s-.15,0,Math.sin(i)*s*.8);for(let o=0;o<3;o++){let a=z(new ui(.018,Re(.08,.17),5),o%2?n:e,r);a.position.set(Re(-.03,.03),.05,Re(-.03,.03)),a.rotation.z=Re(-.4,.4),a.rotation.x=Re(-.3,.3)}if(t%6===0){let o=z(new rt(.022,10,8),te("#f8fafc"),r);o.position.set(0,.14,0),z(new rt(.01,8,6),te("#fde047"),o).position.z=.016}}}ao.scale.setScalar(.001);ao.visible=!1;function Ua(n,e,t=512,i=256,s){return pt(t,i,(r,o,a)=>{r.fillStyle=n,r.fillRect(0,0,o,a),e&&e(r,o,a)},s?{repeat:s}:{})}var Lf=(n,e,t,i,s="\xA3")=>{n.fillStyle="#fbbf24",n.beginPath(),n.arc(e,t,i,0,7),n.fill(),n.strokeStyle="#b45309",n.lineWidth=i*.12,n.beginPath(),n.arc(e,t,i*.72,0,7),n.stroke(),n.fillStyle="#92400e",n.font=`800 ${i*1.1}px 'DM Sans', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText(s,e,t+i*.06)},Zv=(n,e,t)=>{n.fillStyle="#1e3a8a";for(let i=t*.06;i<t;i+=t/5.2)n.fillRect(0,i,e,t/14)},Jv=(n,e,t)=>{let i=$v(7);for(let s=0;s<26;s++){let r=i()*e,o=i()*t,a=10+i()*14;n.fillStyle="#15803d",n.beginPath(),n.ellipse(r+a,o+a*.6,a*.9,a*.35,.6,0,7),n.fill(),n.fillStyle=s%3?"#fde68a":"#fff7ed";for(let l=0;l<5;l++){let c=l/5*Math.PI*2;n.beginPath(),n.arc(r+Math.cos(c)*a*.55,o+Math.sin(c)*a*.55,a*.45,0,7),n.fill()}n.fillStyle="#ea580c",n.beginPath(),n.arc(r,o,a*.28,0,7),n.fill()}};function $v(n){return()=>{n|=0,n=n+1831565813|0;let e=Math.imul(n^n>>>15,1|n);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296}}var tf={tee:{base:"#10b981",sleeve:"#10b981",hem:"#047857",front:(n,e,t)=>Lf(n,e*.5,t*.46,t*.2)},stripes:{base:"#f8fafc",sleeve:"#f8fafc",hem:"#1e3a8a",all:Zv},hawaiian:{base:"#f97316",sleeve:"#f97316",hem:"#c2410c",all:Jv,front:(n,e,t)=>{n.fillStyle="rgba(0,0,0,0.12)",n.fillRect(e*.495,0,e*.012,t),n.fillStyle="#fff7ed",[.25,.5,.75].forEach(i=>{n.beginPath(),n.arc(e*.52,t*i,7,0,7),n.fill()})}},hoodie:{base:"#64748b",sleeve:"#64748b",long:!0,hem:"#475569",front:(n,e,t)=>{n.fillStyle="#4b5a70",n.beginPath(),n.moveTo(e*.3,t*.95),n.lineTo(e*.34,t*.55),n.lineTo(e*.66,t*.55),n.lineTo(e*.7,t*.95),n.closePath(),n.fill(),n.strokeStyle="#f1f5f9",n.lineWidth=7,n.lineCap="round",n.beginPath(),n.moveTo(e*.45,0),n.lineTo(e*.44,t*.34),n.moveTo(e*.55,0),n.lineTo(e*.56,t*.3),n.stroke()}},varsity:{base:"#1e3a8a",sleeve:"#f1f5f9",long:!0,hem:"#f8fafc",front:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.42}px Fredoka, 'DM Sans', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("S",e*.32,t*.42),[.2,.42,.64].forEach(i=>{n.beginPath(),n.arc(e*.56,t*i,8,0,7),n.fill()}),n.fillRect(0,t*.86,e,t*.04),n.fillRect(0,t*.93,e,t*.04)},all:(n,e,t)=>{n.fillStyle="#f8fafc",n.fillRect(0,t*.86,e,t*.04),n.fillRect(0,t*.93,e,t*.04)}},puffer:{base:"#0ea5e9",sleeve:"#0ea5e9",long:!0,hem:"#0369a1",puffy:!0,extra:"puffer_collar",all:(n,e,t)=>{for(let i=0;i<t;i+=t/6){let s=n.createLinearGradient(0,i,0,i+t/6);s.addColorStop(0,"rgba(255,255,255,0.18)"),s.addColorStop(.55,"rgba(255,255,255,0)"),s.addColorStop(1,"rgba(0,0,0,0.22)"),n.fillStyle=s,n.fillRect(0,i,e,t/6)}},front:(n,e,t)=>{n.fillStyle="#e2e8f0",n.fillRect(e*.495,0,e*.012,t)}},denim:{base:"#3b6ea5",sleeve:"#3b6ea5",long:!0,hem:"#284f78",all:(n,e,t)=>{n.strokeStyle="rgba(255,255,255,0.08)",n.lineWidth=2;for(let i=-t;i<e;i+=6)n.beginPath(),n.moveTo(i,0),n.lineTo(i+t,t),n.stroke()},front:(n,e,t)=>{n.strokeStyle="#f59e0b",n.setLineDash([6,5]),n.lineWidth=3,[[.28,.25],[.6,.25]].forEach(([i,s])=>{n.strokeRect(e*i,t*s,e*.12,t*.2)}),n.beginPath(),n.moveTo(e*.5,0),n.lineTo(e*.5,t),n.stroke(),n.setLineDash([]),n.fillStyle="#d1d5db",[.2,.45,.7].forEach(i=>{n.beginPath(),n.arc(e*.52,t*i,6,0,7),n.fill()})}},football:{base:"#16a34a",sleeve:"#f8fafc",hem:"#f8fafc",all:(n,e,t)=>{n.fillStyle="#15803d";for(let i=0;i<e;i+=40)n.fillRect(i,0,20,t)},front:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.55}px -apple-system, Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("10",e*.5,t*.5)},back:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.25}px -apple-system, Arial`,n.textAlign="center",n.fillText("STASH",e/2,t*.3),n.font=`800 ${t*.5}px -apple-system, Arial`,n.fillText("10",e/2,t*.75)}},tiedye:{base:"#f472b6",sleeve:"#f472b6",hem:"#be185d",all:(n,e,t)=>{let i=["#f472b6","#fde047","#60a5fa","#a78bfa","#34d399"];for(let s=Math.max(e,t);s>0;s-=18){n.fillStyle=i[Math.floor(s/18)%i.length],n.beginPath();for(let r=0;r<Math.PI*2;r+=.1){let o=s+Math.sin(r*6+s*.05)*10;n.lineTo(e/2+Math.cos(r)*o,t*.45+Math.sin(r)*o*.8)}n.fill()}}},suit:{base:"#111827",sleeve:"#111827",long:!0,hem:"#030712",front:(n,e,t)=>{n.fillStyle="#f8fafc",n.beginPath(),n.moveTo(e*.38,0),n.lineTo(e*.62,0),n.lineTo(e*.5,t*.72),n.closePath(),n.fill(),n.fillStyle="#dc2626",n.beginPath(),n.moveTo(e*.47,t*.04),n.lineTo(e*.53,t*.04),n.lineTo(e*.545,t*.5),n.lineTo(e*.5,t*.62),n.lineTo(e*.455,t*.5),n.closePath(),n.fill(),n.strokeStyle="#374151",n.lineWidth=5,n.beginPath(),n.moveTo(e*.36,0),n.lineTo(e*.48,t*.75),n.moveTo(e*.64,0),n.lineTo(e*.52,t*.75),n.stroke(),n.fillStyle="#4b5563",[.8,.92].forEach(i=>{n.beginPath(),n.arc(e*.5,t*i,7,0,7),n.fill()})}}};var ih=new Map;function nf(n,e,t){n.save(),n.translate(0,e*.1),n.scale(1,.68),t(),n.restore()}function sf(n,e){let t=e?.78:.42,i=e?.04:.6,s=e?.22:0;n.roughness===t&&n.sheen===s||(n.roughness=t,n.clearcoat=i,n.sheen=s,n.sheenColor=new xe("#ffffff"),n.sheenRoughness=.6,n.needsUpdate=!0)}function Kv(n,e){if(ih.has(n))return ih.get(n);let t={roughness:.78,clearcoat:.04,sheen:.22,sheenColor:new xe("#ffffff"),sheenRoughness:.6,clippingPlanes:[za],clipShadows:!0},i=e.all?Ua(e.base,e.all,256,256):null,s=new Ke({color:"#ffffff",map:i||Ua(e.base,null,8,8),...t}),r=new Ke({color:"#ffffff",map:Ua(e.base,(l,c,h)=>{e.all&&e.all(l,c,h),e.front&&nf(l,h,()=>e.front(l,c,h))}),...t}),o=e.back?new Ke({color:"#ffffff",map:Ua(e.base,(l,c,h)=>nf(l,h,()=>e.back(l,c,h))),...t}):s,a=[s,s,s,s,r,o];return ih.set(n,a),a}var Qt=new Map,Df=[];function Fi(n,e){Df.push({obj:n,fn:e})}function Ba(n,e,t,i,s=20){return z(new ui(n,e,s),t,i,"item")}function rf(n,e,t,i=1){let s=_e(n);return[-1,1].forEach(r=>{let o=Ba(.13*i,.23*i,te(e,{roughness:.5}),s);o.position.x=r*.11*i,o.rotation.z=r*Math.PI/2,o.scale.z=.55}),z(new rt(.058*i,16,12),te(t),s,"item"),s}function Oi(n,e,t,i,s=!1,r=64){let o=new is(n,s);return z(new Ks(o,r,e,10,s),t,i,"item")}function sh(n,e,t,i,s){let r=z(new rt(1,40,20,0,Math.PI*2,0,Math.PI/2),i,s,"item");return r.scale.set(n,e,t),r}var of=pt(256,32,(n,e,t)=>{n.fillStyle="#000",n.fillRect(0,0,e,t),n.strokeStyle="#fff",n.lineWidth=6;for(let i=0;i<8;i++)n.beginPath(),n.ellipse(i*32+16,t/2,13,9,0,0,7),n.stroke()},{linear:!0,repeat:[18,1]});function jv(n,e,t=.78,i=1.06){let s=_e(null),r=new vn(1,1,12,16),o=r.attributes.position.array.slice(),a=new Ke({color:n,roughness:.6,sheen:1,sheenColor:new xe("#ffffff"),sheenRoughness:.5,side:Nt}),l=new Ke({color:e,roughness:.55,sheen:1,sheenColor:new xe("#ffffff"),sheenRoughness:.5,side:Zn}),c=z(r,a,s,"item"),h=z(r,l,s,"item");c.castShadow=!0,h.castShadow=!1;let d=r.attributes.position,u=g=>{for(let v=0;v<d.count;v++){let m=o[v*3]+.5,p=o[v*3+1]+.5,x=pi(i,.6,p),_=(m-.5)*x,S=pi(-t,0,p),C=1-p,A=2*m-1,R=-.03-.16*C-.1*(1-A*A)*(.4+C)+Math.sin(g*2.3+p*5+m*3.2)*.03*C+(f.lift||0)*-.25*C*C;d.setXYZ(v,_,S+(f.lift||0)*.12*C*C,R)}d.needsUpdate=!0,r.computeVertexNormals()},f={g:s,shape:u,lift:0};return u(0),s.position.set(0,.79,-.3),Fi(s,g=>{s.visible&&s.parent&&s.parent.visible&&u(g)}),s}var fs={matcha:{type:"wrap",r:.088,kind:"drink"},boba:{type:"wrap",r:.088,kind:"drink"},coin:{type:"pinch",kind:"coin"},balloon:{type:"fist",kind:"balloon"},coffee:{type:"wrap",r:.07,kind:"drink"},phone:{type:"wrap",r:.035,kind:"phone"},icecream:{type:"wrap",r:.045,kind:"icecream"},piggy:{type:"wrap",r:.16,kind:"piggy"},receipt:{type:"pinch",kind:"receipt"}},$r={bow:()=>{let n=rf(null,"#f472b6","#db2777");return n.position.set(.36,-.05,.12),n.rotation.set(0,-.2,-.32),n},beanie:()=>{let n=_e(null),e=te("#f97316",{roughness:.85,clearcoat:0,sheen:1,sheenColor:new xe("#fed7aa")});sh(.63,.58,.5,e,n).position.y=-.21;let t=z(new Ve(1,1,.16,48),te("#c2410c",{roughness:.85,clearcoat:0}),n,"item");return t.scale.set(.648,1,.52),t.position.y=-.2,z(new rt(.1,18,14),te("#fdba74",{roughness:.95,clearcoat:0,sheen:1}),n,"item").position.y=.4,n},cap:()=>{let n=_e(null),e=te("#2563eb",{roughness:.75,clearcoat:.1,sheen:.4}),t=te("#1e3a8a",{roughness:.7}),i=pt(512,128,(c,h,d)=>{c.fillStyle="#2563eb",c.fillRect(0,0,h,d),c.fillStyle="#1e40af";for(let u=0;u<6;u++)c.fillRect(u*h/6-2,0,4,d);c.fillStyle="rgba(255,255,255,0.06)";for(let u=0;u<d;u+=4)c.fillRect(0,u,h,1)}),s=sh(.6,.44,.5,new Ke({map:i,roughness:.75,clearcoat:.1,sheen:.4}),n);s.position.y=-.2,z(new rt(.035,14,10),t,n,"item").position.y=.245;let r=new Kt;r.moveTo(-.42,0),r.quadraticCurveTo(0,.05,.42,0),r.quadraticCurveTo(.3,.36,0,.4),r.quadraticCurveTo(-.3,.36,-.42,0);let o=new Bn(r,{depth:.022,bevelEnabled:!0,bevelThickness:.006,bevelSize:.006,bevelSegments:2,curveSegments:24}),a=o.attributes.position;for(let c=0;c<a.count;c++){let h=a.getX(c);a.setZ(c,a.getZ(c)-h*h*.35)}o.computeVertexNormals();let l=z(o,t,n,"item");return l.rotation.x=Math.PI/2-.08,l.position.set(0,-.19,.3),[.2,-.2].forEach(c=>{let h=z(new Rt(.014,.004,6,12),t,n,"item");h.position.set(c,.12,.28),h.lookAt(new b(c*3,.5,1.5))}),n},bucket:()=>{let n=_e(null),e=te("#84cc16",{roughness:.8,clearcoat:0}),t=z(new Ve(.42,.6,.34,48),e,n,"item");t.scale.z=.82,t.position.y=-.03;let i=z(new Ve(.86,.86,.03,56),te("#4d7c0f",{roughness:.8,clearcoat:0}),n,"item");return i.scale.z=.8,i.position.y=-.18,n.rotation.z=.06,n},headphones:()=>{let n=_e(null,0,-.56,0),e=z(new Rt(.71,.045,12,48,Math.PI),te("#1f2937",{roughness:.4}),n,"item");return e.scale.z=1.4,[-1,1].forEach(t=>{let i=z(new Ve(.17,.17,.13,32),te("#1f2937",{roughness:.35}),n,"item");i.rotation.z=Math.PI/2,i.position.x=t*.71;let s=z(new Ve(.125,.125,.03,28),te("#f43f5e",{roughness:.5}),n,"item");s.rotation.z=Math.PI/2,s.position.x=t*.79}),n},crown:()=>{let n=_e(null,0,-.02,0),e=Oe.gold,t=z(new Ve(.34,.37,.17,40,1,!0),e,n,"item");t.material=e,t.position.y=.08,t.scale.z=.86;let i=z(new Ve(.335,.365,.168,40,1,!0),te("#b45309",{side:Nt}),n,"item");i.position.y=.08,i.scale.z=.86;for(let s=0;s<7;s++){let r=s/7*Math.PI*2;Ba(.065,.17,e,n,4).position.set(Math.sin(r)*.34,.24,Math.cos(r)*.34*.86),z(new rt(.03,12,10),e,n,"item").position.set(Math.sin(r)*.34,.33,Math.cos(r)*.34*.86)}return[["#ef4444",0],["#3b82f6",.9],["#10b981",-.9]].forEach(([s,r])=>{z(new kr(.045),new Ke({color:s,roughness:.05,metalness:.1,clearcoat:1,emissive:s,emissiveIntensity:.25}),n,"item").position.set(Math.sin(r)*.37,.08,Math.cos(r)*.37*.86+.01)}),n},hoodie_hood:()=>{let n=z(new Rt(.3,.1,14,36),te("#64748b",{roughness:.85,clearcoat:0,sheen:.6}),null,"item");return n.rotation.x=Math.PI/2-.25,n.position.set(0,.79,-.08),n.scale.set(1.15,1,.9),n},bowtie:()=>{let n=rf(null,"#f43f5e","#be123c",.72);return n.position.set(0,.6,.36),n},scarf:()=>{let n=_e(null),e=te("#10b981",{roughness:.9,clearcoat:0,sheen:1,sheenColor:new xe("#a7f3d0")}),t=z(new Rt(.37,.078,16,48),e,n,"item");t.rotation.x=Math.PI/2,t.scale.set(1.06,.84,1),t.position.y=.735;let i=z(new ct(.14,.34,.05,3,.02),te("#047857",{roughness:.9,clearcoat:0}),n,"item");return i.position.set(.17,.57,.335),i.rotation.z=.14,n},chain:()=>{let n=_e(null),e=[];for(let s=0;s<24;s++){let r=s/24*Math.PI*2,o=Math.max(0,Math.cos(r));e.push(new b(Math.sin(r)*.31,.765-.2*Math.pow(o,1.6),Math.cos(r)*.3+.035))}let t=Oe.gold.clone();t.bumpMap=of,t.bumpScale=2,Oi(e,.018,t,n,!0,120);let i=z(new Ve(.068,.068,.022,32),Oe.gold,n,"item");return i.rotation.x=Math.PI/2,i.position.set(0,.5,.345),n},chain67:()=>{let n=_e(null),e=[];for(let u=0;u<24;u++){let f=u/24*Math.PI*2,g=Math.max(0,Math.cos(f));e.push(new b(Math.sin(f)*.31,.765-.17*Math.pow(g,1.6),Math.cos(f)*.3+.04))}let t=Oe.silver.clone();t.bumpMap=of,t.bumpScale=3,Oi(e,.022,t,n,!0,120);let i=_e(n,0,.6,.35),s=new Kt,r=.24,o=.16,a=.045;s.moveTo(-r/2+a,-o/2),s.lineTo(r/2-a,-o/2),s.quadraticCurveTo(r/2,-o/2,r/2,-o/2+a),s.lineTo(r/2,o/2-a),s.quadraticCurveTo(r/2,o/2,r/2-a,o/2),s.lineTo(-r/2+a,o/2),s.quadraticCurveTo(-r/2,o/2,-r/2,o/2-a),s.lineTo(-r/2,-o/2+a),s.quadraticCurveTo(-r/2,-o/2,-r/2+a,-o/2),z(new Bn(s,{depth:.025,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:3}),Oe.gold,i,"item").position.set(0,-.11,-.005);let c=pt(256,172,(u,f,g)=>{let v=u.createLinearGradient(0,0,0,g);v.addColorStop(0,"#fff3c4"),v.addColorStop(.5,"#f5c542"),v.addColorStop(1,"#b7791f"),u.clearRect(0,0,f,g),u.font=`800 ${g*.82}px 'DM Sans', 'Arial Black', Arial, sans-serif`,u.textAlign="center",u.textBaseline="middle",u.lineWidth=10,u.strokeStyle="#7c4a03",u.strokeText("67",f/2,g*.56),u.fillStyle=v,u.fillText("67",f/2,g*.56),u.fillStyle="#ffffff";for(let m=0;m<22;m++){let p=m/22,x=p<.5?pi(10,f-10,p*2):pi(f-10,10,(p-.5)*2),_=p<.5?9:g-9;u.beginPath(),u.arc(x,_,5,0,7),u.fill()}}),h=new st(new vn(.235,.158),new Ke({map:c,transparent:!0,metalness:.7,roughness:.25,emissive:"#ffffff",emissiveMap:c,emissiveIntensity:.35}));h.position.set(0,-.11,.032),h.userData.part="item",i.add(h);let d=z(new Rt(.025,.008,8,16),Oe.silver,i,"item");return d.position.y=-.02,Fi(i,u=>{i.rotation.z=Math.sin(u*1.7)*.06}),i.userData.sparkle=!0,n},matcha:()=>{let n=_e(null,0,0,0),e=pt(64,256,(l,c,h)=>{let d=l.createLinearGradient(0,0,0,h);d.addColorStop(0,"#9bd067"),d.addColorStop(.42,"#7cb342"),d.addColorStop(.55,"#c8dfa6"),d.addColorStop(.62,"#f4f1e6"),d.addColorStop(1,"#f7f4ea"),l.fillStyle=d,l.fillRect(0,0,c,h),l.fillStyle="rgba(124,179,66,0.5)";for(let u=0;u<5;u++)l.beginPath(),l.ellipse(Re(0,c),Re(h*.5,h*.75),Re(6,16),Re(10,26),0,0,7),l.fill()});z(new Ve(.088,.07,.22,32),new Ke({map:e,roughness:.25,clearcoat:.5}),n,"item").position.y=0;let t=z(new Ve(.098,.078,.27,32,1,!0),Oe.glass,n,"item");t.position.y=.02,t.castShadow=!1;let i=z(new rt(.1,28,12,0,Math.PI*2,0,Math.PI/2),Oe.glass,n,"item");i.scale.y=.42,i.position.y=.155,i.castShadow=!1;let s=z(new Rt(.099,.008,8,32),te("#e2e8f0"),n,"item");s.rotation.x=Math.PI/2,s.position.y=.155;for(let l=0;l<3;l++){let c=z(new ct(.055,.055,.055,2,.012),new Ke({color:"#e0f2fe",roughness:.05,transparent:!0,opacity:.55,clearcoat:1}),n,"item");c.position.set(Re(-.03,.03),.075+l*.02,Re(-.03,.03)),c.rotation.set(Re(0,3),Re(0,3),0)}let r=z(new Ve(.013,.013,.36,12),te("#34d399",{roughness:.3}),n,"item");r.position.set(.03,.2,0),r.rotation.z=-.18;let o=z(new Ve(.094,.084,.07,32,1,!0),te("#f4f1e6",{roughness:.9,clearcoat:0,side:Ut}),n,"item");o.position.y=.03;let a=pt(128,40,(l,c,h)=>{l.fillStyle="#f4f1e6",l.fillRect(0,0,c,h),l.fillStyle="#4d7c0f",l.beginPath(),l.ellipse(c*.5,h*.5,16,8,-.5,0,7),l.fill(),l.font="700 14px 'DM Sans', Arial",l.fillStyle="#365314",l.textAlign="left",l.fillText("matcha",c*.6,h*.62),l.textAlign="right",l.fillText("matcha",c*.4,h*.62)});return o.material=new Ke({map:a,roughness:.9,side:Ut}),n},boba:()=>{let n=_e(null,0,0,0);z(new Ve(.088,.07,.22,32),te("#c08457",{roughness:.3}),n,"item");let e=z(new Ve(.098,.078,.27,32,1,!0),Oe.glass,n,"item");e.position.y=.02,e.castShadow=!1;let t=z(new Li(.1,32),new Ke({color:"#fbcfe8",transparent:!0,opacity:.7,roughness:.1,clearcoat:1}),n,"item");t.rotation.x=-Math.PI/2,t.position.y=.155;let i=te("#1f1308",{roughness:.15,clearcoat:1});for(let r=0;r<12;r++){let o=r*2.4;z(new rt(.019,12,10),i,n,"item").position.set(Math.cos(o)*.045*(r%3?1:.4),-.085+Math.floor(r/6)*.03,Math.sin(o)*.045*(r%3?1:.4))}let s=z(new Ve(.02,.02,.38,14),te("#f472b6",{roughness:.3}),n,"item");return s.position.set(.025,.19,0),s.rotation.z=-.16,n},coin:()=>{let n=_e(null,0,0,0);n.userData.baseY=.11;let e=pt(256,256,(s,r,o)=>{s.fillStyle="#f5c542",s.fillRect(0,0,r,o),Lf(s,r/2,o/2,r*.46)}),t=new Ke({map:e,metalness:.9,roughness:.25,clearcoat:.6}),i=z(new Ve(.13,.13,.034,48),[Oe.gold,t,t],n,"item");return i.rotation.x=Math.PI/2,n.userData.sparkle=!0,n},balloon:()=>{let n=_e(null),e=10,t=.82,i=t/e,s=Array.from({length:e+1},(v,m)=>new b(-.35*(m/e),i*m,.08*(m/e))),r=s.map(v=>v.clone()),o=s.map(()=>new b),a=!1,l=new bt().setFromPoints(s),c=new ca(l,new $s({color:"#e2e8f0"}));n.add(c);let h=_e(n),d=z(new rt(.2,40,28),te("#fb7185",{roughness:.1,clearcoat:1}),h,"item");d.scale.set(1,1.16,1),d.position.y=.23;let u=z(new rt(.04,12,10),new Vt({color:"#ffffff",transparent:!0,opacity:.6}),h,"item");u.position.set(-.07,.33,.15),u.scale.set(1,1.6,.4),Ba(.035,.05,te("#e11d48"),h).position.y=0;let f=new b,g=new b;return Fi(n,(v,m)=>{if(!ps(n)){a=!1;return}if(n.updateWorldMatrix(!0,!1),n.getWorldPosition(f),!a){for(let I=0;I<=e;I++)o[I].copy(s[I]).applyMatrix4(n.matrixWorld),r[I].copy(o[I]);a=!0}let p=Math.min(m||.016,.033);for(let I=1;I<=e;I++){let y=g.copy(o[I]).sub(r[I]).multiplyScalar(.94);r[I].copy(o[I]);let M=I===e?3.2:.6;o[I].add(y),o[I].y+=M*p*p,o[I].x+=Math.sin(v*1.1+I)*12e-5}o[0].copy(f);for(let I=0;I<6;I++)for(let y=0;y<e;y++){let M=o[y],D=o[y+1];g.copy(D).sub(M);let F=g.length()||1e-6,Z=(F-i*un.scale.y)/F;y===0?D.addScaledVector(g,-Z):(M.addScaledVector(g,.5*Z),D.addScaledVector(g,-.5*Z))}yt.getWorldPosition(g);let x=o[e].clone().sub(g),_=x.length(),S=.95*un.scale.y;_<S&&o[e].add(x.multiplyScalar((S-_)/Math.max(_,1e-4)));let C=new vt().copy(n.matrixWorld).invert(),A=l.attributes.position;for(let I=0;I<=e;I++)g.copy(o[I]).applyMatrix4(C),A.setXYZ(I,g.x,g.y,g.z);A.needsUpdate=!0,l.computeBoundingSphere(),g.copy(o[e]).applyMatrix4(C),h.position.copy(g);let R=o[e].clone().sub(o[e-1]).normalize();h.rotation.z=-Math.atan2(R.x,R.y)*.6,h.rotation.x=Math.atan2(R.z,R.y)*.6}),n},backpack:()=>{let n=_e(null),e=te("#f59e0b",{roughness:.6});z(new ct(.56,.5,.22,4,.09),e,n,"item").position.set(0,.5,-.4),z(new ct(.38,.2,.07,3,.03),te("#b45309",{roughness:.6}),n,"item").position.set(0,.38,-.52);let t=te("#92400e",{roughness:.6});return[-1,1].forEach(i=>Oi([new b(i*.18,.32,-.3),new b(i*.2,.74,-.24),new b(i*.2,.8,.05),new b(i*.19,.64,.33),new b(i*.19,.36,.33)],.024,t,n)),n},cape:()=>jv("#8b5cf6","#6d28d9"),wings:()=>{let n=_e(null),e=new Kt;e.moveTo(0,0),e.bezierCurveTo(.15,.35,.55,.58,.8,.52),e.quadraticCurveTo(.74,.32,.65,.34),e.quadraticCurveTo(.58,.16,.47,.2),e.quadraticCurveTo(.37,.02,.26,.08),e.quadraticCurveTo(.13,-.08,0,0);let t=new Bn(e,{depth:.025,bevelEnabled:!0,bevelThickness:.012,bevelSize:.012,bevelSegments:2}),i=new Ke({color:"#e0f2fe",roughness:.3,sheen:1,sheenColor:new xe("#bae6fd"),clearcoat:.6,iridescence:.6}),s=[-1,1].map(r=>{let o=_e(n,r*.08,.24,-.44),a=z(t,i,o,"item");return a.scale.x=r,o});return z(new ct(.2,.16,.16,3,.05),te("#e0f2fe",{roughness:.35}),n,"item").position.set(0,.28,-.37),Fi(n,r=>{let o=.2+Math.sin(r*5)*.24;s[0].rotation.y=o,s[1].rotation.y=-o}),n},jetpack:()=>{let n=_e(null),e=Oe.silver;return[-1,1].forEach(t=>{z(new Ve(.105,.105,.42,28),e,n,"item").position.set(t*.14,.52,-.45),sh(.105,.11,.105,te("#ef4444",{roughness:.3}),n).position.set(t*.14,.73,-.45),z(new Ve(.06,.085,.08,20),te("#334155",{roughness:.4}),n,"item").position.set(t*.14,.27,-.45);let i=new st(new ui(.07,.3,16),new Vt({color:"#fb923c",transparent:!0,opacity:.85,blending:li,depthWrite:!1}));i.rotation.x=Math.PI,i.position.set(t*.14,.1,-.45),n.add(i);let s=new st(new ui(.035,.18,12),new Vt({color:"#fde68a",transparent:!0,opacity:.95,blending:li,depthWrite:!1}));s.rotation.x=Math.PI,s.position.set(t*.14,.15,-.45),n.add(s),Fi(i,()=>{let r=.8+Math.random()*.45;i.scale.set(1,r,1),s.scale.set(1,.7+Math.random()*.5,1)})}),z(new ct(.5,.09,.07,2,.03),te("#334155"),n,"item").position.set(0,.6,-.36),n.position.set(0,-.09,-.02),n.userData.hover=!0,n},bumbag:()=>{let n=_e(null),e=z(new Rt(.42,.022,8,56),te("#1f2937",{roughness:.6}),n,"item");return e.rotation.x=Math.PI/2,e.scale.set(1.04,.85,1),e.position.y=.34,z(new ct(.32,.15,.12,3,.05),te("#ec4899",{roughness:.5}),n,"item").position.set(0,.33,.35),z(new zn(.26,.01,.01),te("#1f2937"),n,"item").position.set(0,.37,.41),n},crossbody:()=>{let n=_e(null);Oi([new b(.3,.8,.12),new b(.14,.66,.335),new b(-.1,.48,.345),new b(-.34,.31,.27),new b(-.43,.3,0),new b(-.34,.33,-.27),new b(-.1,.5,-.345),new b(.15,.67,-.335),new b(.31,.8,-.12),new b(.34,.83,0)],.02,te("#7c2d12",{roughness:.6}),n,!0,90);let e=z(new ct(.25,.2,.08,3,.03),te("#a16207",{roughness:.55}),n,"item");e.position.set(-.42,.27,.15),e.rotation.y=-.6;let t=z(new ct(.25,.09,.085,3,.03),te("#854d0e",{roughness:.55}),e,"item");return t.position.y=.065,n},moneysack:()=>{let n=_e(null,.66,-0,.12),e=[[.001,0],[.12,.01],[.2,.06],[.23,.15],[.2,.25],[.12,.31],[.06,.34],[.08,.38],[.11,.41],[.001,.42]].map(([r,o])=>new Y(r,o)),t=pt(256,128,(r,o,a)=>{r.fillStyle="#d6b37a",r.fillRect(0,0,o,a),r.fillStyle="#78350f",r.font=`800 ${a*.5}px 'DM Sans', Arial`,r.textAlign="center",r.textBaseline="middle",r.fillText("\xA3",o*.5,a*.58)});z(new Or(e,36,Math.PI),new Ke({map:t,roughness:.9,sheen:.6}),n,"item").scale.set(1,1,.9);let s=z(new Rt(.065,.015,8,20),te("#a16207",{roughness:.8}),n,"item");return s.rotation.x=Math.PI/2,s.position.y=.345,n.rotation.set(0,-.6,-.05),n.userData.sparkle=!0,n},round:()=>{let n=_e(null),e=te("#f59e0b",{roughness:.3,metalness:.3});[-1,1].forEach(s=>{z(new Rt(.125,.02,10,36),e,n,"item").position.set(s*.18,0,.05)});let t=z(new Ve(.014,.014,.11,8),e,n,"item");t.rotation.z=Math.PI/2,t.position.set(0,.03,.05);let i=new Ke({color:"#fff7ed",transparent:!0,opacity:.12,roughness:0,clearcoat:1});return[-1,1].forEach(s=>{let r=z(new Li(.115,32),i,n,"item");r.position.set(s*.18,0,.05),r.castShadow=!1}),n},star:()=>{let n=_e(null),e=new Kt,t=new Ii;for(let o=0;o<10;o++){let a=o/10*Math.PI*2+Math.PI/2,l=o%2?.075:.16,c=Math.cos(a)*l,h=Math.sin(a)*l;o?e.lineTo(c,h):e.moveTo(c,h);let d=o%2?.045:.105,u=Math.cos(a)*d,f=Math.sin(a)*d;o?t.lineTo(u,f):t.moveTo(u,f)}e.holes.push(t);let i=new Bn(e,{depth:.025,bevelEnabled:!0,bevelThickness:.01,bevelSize:.008,bevelSegments:2}),s=te("#f472b6",{roughness:.25});[-1,1].forEach(o=>z(i,s,n,"item").position.set(o*.18,0,.03));let r=z(new Ve(.014,.014,.1,8),s,n,"item");return r.rotation.z=Math.PI/2,r.position.set(0,.02,.045),n},shades:()=>{let n=_e(null),e=new Kt,t=.28,i=.19,s=.07;e.moveTo(-t/2+s,-i/2),e.lineTo(t/2-s,-i/2),e.quadraticCurveTo(t/2,-i/2,t/2,-i/2+s),e.lineTo(t/2,i/2),e.lineTo(-t/2,i/2),e.lineTo(-t/2,-i/2+s),e.quadraticCurveTo(-t/2,-i/2,-t/2+s,-i/2);let r=new Bn(e,{depth:.02,bevelEnabled:!0,bevelThickness:.012,bevelSize:.012,bevelSegments:3}),o=new Ke({color:"#0b0f19",roughness:.04,clearcoat:1,transparent:!0,opacity:.9,metalness:.2});return[-1,1].forEach(l=>z(r,o,n,"item").position.set(l*.18,0,.03)),z(new ct(.62,.035,.03,2,.012),te("#111827",{roughness:.3}),n,"item").position.set(0,.095,.05),n},visor:()=>{let n=_e(null),e=new Ke({color:"#22d3ee",emissive:"#0891b2",emissiveIntensity:.7,roughness:.05,transparent:!0,opacity:.55,clearcoat:1,side:Ut,depthWrite:!1}),t=z(us(1.18,.22,0,.02,jr,lr,.055,40,6),e,n,"item"),i=z(us(.92,.18,0,-.016,bf,Th,.05,40,6),e,n,"item");t.castShadow=i.castShadow=!1,n.userData.full=t,n.userData.baby=i;let s=new Vt({color:"#ecfeff"}),r=new st(us(.3,.018,-.3,.07,jr,lr,.062,10,1),s);return n.add(r),n.userData.full2=r,n},tophat:()=>{let n=_e(null),e=te("#111827",{roughness:.38,clearcoat:.5}),t=z(new Ve(.5,.5,.03,56),e,n,"item");t.scale.z=.82,t.position.y=-.13;let i=z(new Ve(.33,.35,.5,48),e,n,"item");i.scale.z=.82,i.position.y=.13;let s=z(new Ve(.33,.33,.02,48),te("#1f2937",{roughness:.3,clearcoat:.8}),n,"item");s.scale.z=.82,s.position.y=.385;let r=z(new Ve(.355,.36,.08,48,1,!0),te("#dc2626",{roughness:.55}),n,"item");return r.scale.z=.83,r.position.y=-.07,z(new ct(.08,.06,.02,2,.008),Oe.gold,n,"item").position.set(0,-.07,.3),n.rotation.z=-.07,n},beret:()=>{let n=_e(null),e=te("#b91c1c",{roughness:.92,clearcoat:0,sheen:1,sheenColor:new xe("#fecaca")}),t=z(new rt(.5,48,24),e,n,"item");t.scale.set(1.04,.3,.88),t.position.set(.06,-.02,0);let i=z(new Rt(.4,.035,12,48),e,n,"item");return i.rotation.x=Math.PI/2,i.scale.set(1.12,.9,1),i.position.y=-.1,z(new Ve(.02,.03,.07,10),e,n,"item").position.set(.06,.15,0),n.rotation.z=-.22,n},party:()=>{let n=_e(null,.27,-.06,.02),e=pt(256,256,(r,o,a)=>{r.fillStyle="#f472b6",r.fillRect(0,0,o,a),r.fillStyle="#fde047";for(let l=-o;l<o*2;l+=46)r.save(),r.translate(l,0),r.rotate(.6),r.fillRect(0,-a,20,a*3),r.restore();r.fillStyle="#60a5fa";for(let l=0;l<26;l++)r.beginPath(),r.arc(Math.random()*o,Math.random()*a,5,0,7),r.fill()}),t=z(new ui(.2,.46,40),new Ke({map:e,roughness:.55,clearcoat:.3}),n,"item");t.position.y=.2;let i=z(new rt(.06,18,14),te("#fde047",{roughness:.95,clearcoat:0,sheen:1}),n,"item");i.position.y=.45;let s=z(new Rt(.2,.025,10,36),te("#ffffff",{roughness:.9,clearcoat:0}),n,"item");return s.rotation.x=Math.PI/2,s.position.y=-.02,n.rotation.z=-.32,Fi(i,r=>{i.position.x=Math.sin(r*3)*.008}),n},chef:()=>{let n=_e(null),e=te("#f8fafc",{roughness:.9,clearcoat:0,sheen:.8,sheenColor:new xe("#ffffff")}),t=z(new Ve(.47,.52,.2,48,1,!0),e,n,"item");t.scale.z=.84,t.position.y=-.06;let i=z(new Ve(.47,.47,.02,48),e,n,"item");return i.scale.z=.84,i.position.y=.04,[[0,.22,0,.26],[.24,.16,.05,.21],[-.24,.16,.04,.21],[.06,.16,.24,.2],[-.06,.16,-.22,.2],[0,.34,0,.18]].forEach(([s,r,o,a])=>{z(new rt(a,28,18),e,n,"item").position.set(s,r,o*.82)}),n},flowercrown:()=>{let n=_e(null,0,-.1,0),e=z(new Rt(.47,.022,10,64),te("#16a34a",{roughness:.7}),n,"item");e.rotation.x=Math.PI/2,e.scale.set(1,.82,1);let t=["#f9a8d4","#fde047","#ffffff","#c4b5fd","#fb7185","#fde047","#f9a8d4","#ffffff","#c4b5fd"];return t.forEach((i,s)=>{let r=s/t.length*Math.PI*2,o=_e(n,Math.sin(r)*.47,.02,Math.cos(r)*.47*.82);o.lookAt(new b(Math.sin(r)*2,.6,Math.cos(r)*2));for(let a=0;a<5;a++){let l=a/5*Math.PI*2,c=z(new rt(.035,12,10),te(i,{roughness:.5,sheen:1}),o,"item");c.position.set(Math.cos(l)*.038,Math.sin(l)*.038,0),c.scale.z=.45}z(new rt(.022,10,8),te("#f59e0b"),o,"item").position.z=.012}),n},puffer_collar:()=>{let n=z(new Rt(.31,.075,16,40),te("#0ea5e9",{roughness:.4,clearcoat:.7}),null,"item");return n.rotation.x=Math.PI/2,n.position.set(0,.77,.01),n.scale.set(1.2,1.05,1),n},medal:()=>{let n=_e(null);[-1,1].forEach(i=>{let s=z(new ct(.07,.3,.012,2,.004),te(i<0?"#2563eb":"#dc2626",{roughness:.6}),n,"item");s.position.set(i*.06,.63,.335),s.rotation.z=i*.38});let e=pt(256,256,(i,s,r)=>{let o=i.createRadialGradient(s*.4,r*.35,10,s/2,r/2,s/2);o.addColorStop(0,"#fff3c4"),o.addColorStop(.6,"#f5c542"),o.addColorStop(1,"#b7791f"),i.fillStyle=o,i.fillRect(0,0,s,r),i.fillStyle="#7c4a03",i.font=`800 ${r*.55}px -apple-system, Arial, sans-serif`,i.textAlign="center",i.textBaseline="middle",i.fillText("1",s/2,r*.54)}),t=z(new Ve(.085,.085,.02,40),[Oe.gold,new Ke({map:e,metalness:.8,roughness:.25,clearcoat:.7}),Oe.gold],n,"item");return t.rotation.x=Math.PI/2,t.position.set(0,.47,.345),n.userData.sparkle=!0,n},pearls:()=>{let n=_e(null),e=new Ke({color:"#fdf8f2",roughness:.15,clearcoat:1,sheen:1,sheenColor:new xe("#fbcfe8"),iridescence:.4});for(let t=0;t<30;t++){let i=t/30*Math.PI*2,s=Math.max(0,Math.cos(i));z(new rt(.024,14,10),e,n,"item").position.set(Math.sin(i)*.31,.765-.15*Math.pow(s,1.6),Math.cos(i)*.3+.04)}return n},bandana:()=>{let n=_e(null),e=pt(256,256,(l,c,h)=>{l.fillStyle="#dc2626",l.fillRect(0,0,c,h),l.fillStyle="#ffffff";for(let d=12;d<h;d+=32)for(let u=d/32%2*16;u<c;u+=32)l.beginPath(),l.arc(u,d,5,0,7),l.fill();l.strokeStyle="#fff",l.lineWidth=4,l.strokeRect(10,10,c-20,h-20)}),t=new Kt;t.moveTo(-.24,0),t.lineTo(.24,0),t.lineTo(0,-.24),t.closePath();let i=new Hr(t,8),s=i.attributes.uv,r=i.attributes.position;for(let l=0;l<r.count;l++){s.setXY(l,r.getX(l)/.48+.5,-r.getY(l)/.24);let c=r.getX(l),h=r.getY(l);r.setZ(l,-.06*(c*c)/.06+.02*(h/-.24))}i.computeVertexNormals();let o=z(i,new Ke({map:e,roughness:.85,side:Ut}),n,"item");o.position.set(0,.74,.34),o.rotation.x=-.18;let a=z(new Rt(.33,.03,10,40),new Ke({map:e,roughness:.85}),n,"item");return a.rotation.x=Math.PI/2,a.scale.set(1.08,.9,1),a.position.y=.76,n},phone:()=>{let n=_e(null),e=z(new ct(.13,.24,.018,3,.012),te("#111827",{roughness:.25,clearcoat:1,metalness:.3}),n,"item"),t=document.createElement("canvas");t.width=128,t.height=240;let i=t.getContext("2d"),s=new ns(t);s.colorSpace=At;let r=l=>{i.fillStyle="#0b1220",i.fillRect(0,0,128,240),i.fillStyle="#121b2c",i.fillRect(8,14-l%60,112,44),i.fillStyle="#34d399",i.font="700 16px -apple-system, Arial",i.fillText("\xA3128",16,42-l%60),i.strokeStyle="#34d399",i.lineWidth=3,i.beginPath();for(let c=0;c<10;c++)i.lineTo(10+c*12,150-(c*7+Math.sin(c+l*.05)*6)-l%60*.3);i.stroke();for(let c=0;c<4;c++)i.fillStyle="#18233a",i.fillRect(8,168+c*22-l%22,112,16);s.needsUpdate=!0};r(0),n.userData.drawScreen=r;let o=new st(new vn(.115,.215),new Vt({map:s}));o.position.z=-.0095,o.rotation.y=Math.PI,n.add(o),o.userData.part="item";let a=z(new Ve(.012,.012,.006,16),te("#334155",{roughness:.1}),n,"item");return a.rotation.x=Math.PI/2,a.position.set(-.035,.09,.011),n},icecream:()=>{let n=_e(null),e=pt(128,128,(a,l,c)=>{a.fillStyle="#d6a061",a.fillRect(0,0,l,c),a.strokeStyle="#a16207",a.lineWidth=4;for(let h=-l;h<l*2;h+=18)a.beginPath(),a.moveTo(h,0),a.lineTo(h+c,c),a.moveTo(h,c),a.lineTo(h+c,0),a.stroke()},{repeat:[2,1]}),t=z(new ui(.055,.18,28,1,!0),new Ke({map:e,roughness:.8,side:Ut}),n,"item");t.rotation.x=Math.PI,t.position.y=-.03;let i=z(new rt(.065,28,20),te("#f9a8d4",{roughness:.6,clearcoat:.3}),n,"item");i.position.y=.085,i.scale.y=.92;let s=z(new rt(.058,28,20),te("#a7f3d0",{roughness:.6,clearcoat:.3}),n,"item");s.position.y=.17,s.scale.y=.9;let r=z(new rt(.02,16,12),te("#dc2626",{roughness:.15,clearcoat:1}),n,"item");r.position.y=.235;let o=z(new rt(.014,10,8),te("#f9a8d4",{roughness:.5}),n,"item");return o.position.set(.05,.05,.02),o.scale.y=1.6,Fi(o,a=>{let l=a*.25%1;o.position.y=.06-l*.07,o.scale.setScalar(l<.9?1:.001),o.scale.y=l<.9?1.6:.001}),n.userData.scoops=[i,s],n},piggy:()=>{let n=_e(null),e=te("#f9a8d4",{roughness:.3,clearcoat:.8}),t=te("#db2777",{roughness:.4});z(new rt(.11,32,24),e,n,"item").scale.set(1,.88,1.3);let s=z(new Ve(.04,.045,.03,24),e,n,"item");s.rotation.x=Math.PI/2,s.position.z=.15,[-1,1].forEach(o=>{z(new rt(.008,8,6),t,n,"item").position.set(o*.014,0,.166);let a=Ba(.03,.05,e,n,12);a.position.set(o*.06,.09,.07),a.rotation.z=-o*.4,[-1,1].forEach(l=>{z(new Ve(.02,.018,.04,12),e,n,"item").position.set(o*.06,-.09,l*.07)})}),[-1,1].forEach(o=>{z(new rt(.01,8,6),te("#111827"),n,"item").position.set(o*.04,.035,.125)});let r=z(new ct(.05,.008,.014,1,.003),te("#111827"),n,"item");return r.position.y=.097,Oi([new b(0,.01,-.14),new b(.02,.04,-.17),new b(-.01,.06,-.17),new b(.01,.05,-.155)],.006,e,n,!1,20),n.rotation.y=.5,n.scale.setScalar(1.35),n},coffee:()=>{let n=_e(null),e=z(new Ve(.075,.058,.2,32,1,!0),te("#f8fafc",{roughness:.75,side:Ut}),n,"item"),t=pt(256,64,(o,a,l)=>{o.fillStyle="#92400e",o.fillRect(0,0,a,l),o.fillStyle="#fde68a",o.font="800 30px -apple-system, Arial",o.textAlign="center",o.textBaseline="middle",o.fillText("\u2605 STASH \u2605",a/2,l/2+2)}),i=z(new Ve(.073,.066,.075,32,1,!0),new Ke({map:t,roughness:.9,side:Ut}),n,"item");i.position.y=-.005,i.scale.setScalar(1.015);let s=z(new Ve(.08,.08,.025,32),te("#1f2937",{roughness:.4}),n,"item");s.position.y=.112;let r=z(new Ve(.068,.078,.02,32),te("#334155",{roughness:.4}),n,"item");return r.position.y=.13,z(new Ve(.075,.075,.004,32),te("#3f2a1d"),n,"item").position.y=.098,n.userData.steam=!0,n},receipt:()=>{let n=_e(null),e=pt(128,512,(r,o,a)=>{r.fillStyle="#fafaf9",r.fillRect(0,0,o,a),r.fillStyle="#78716c",r.font="700 14px Menlo, monospace",r.fillText("STASH MART",18,26);for(let l=0;l<16;l++)r.fillRect(12,50+l*24,40+Math.random()*30,5),r.fillRect(o-40,50+l*24,26,5);r.fillStyle="#111827",r.font="800 16px Menlo, monospace",r.fillText("TOTAL \xA312",14,a-30)}),t=new vn(.12,.36,1,24),i=t.attributes.position;for(let r=0;r<i.count;r++){let o=i.getY(r);i.setZ(r,Math.max(0,-o-.05)*Math.max(0,-o-.05)*1.6)}t.computeVertexNormals();let s=z(t,new Ke({map:e,roughness:.95,side:Ut}),n,"item");return s.position.y=-.17,s.castShadow=!0,n.userData.strip=s,n},guitar:()=>{let n=_e(null),e=te("#c2763a",{roughness:.45,clearcoat:.9}),t=te("#3f2a1d",{roughness:.5}),i=new Kt;i.absarc(0,-.12,.16,0,Math.PI*2,!1);let s=new Kt;s.absarc(0,.1,.12,0,Math.PI*2,!1);let r=new Bn(i,{depth:.07,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2,curveSegments:32}),o=new Bn(s,{depth:.07,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2,curveSegments:32}),a=_e(n,.06,.5,-.36);a.rotation.set(0,Math.PI,.62),a.scale.setScalar(1.4),z(r,e,a,"item"),z(o,e,a,"item"),z(new Li(.045,24),te("#1c1008"),a,"item").position.set(0,0,.081),z(new ct(.05,.42,.03,2,.01),t,a,"item").position.set(0,.42,.05),z(new ct(.07,.1,.03,2,.01),t,a,"item").position.set(0,.67,.05);for(let d=0;d<4;d++)z(new Ve(.0025,.0025,.62,4),Oe.silver,a,"item").position.set(-.012+d*.008,.25,.083);return Oi([new b(.3,.2,-.3),new b(.38,.45,0),new b(.2,.7,.33),new b(-.15,.82,.25),new b(-.32,.82,-.05),new b(-.25,.85,-.3)],.018,te("#111827",{roughness:.6}),n,!1,60),n},skateboard:()=>{let n=_e(null),e=pt(128,512,(s,r,o)=>{let a=s.createLinearGradient(0,0,0,o);a.addColorStop(0,"#22d3ee"),a.addColorStop(.5,"#a78bfa"),a.addColorStop(1,"#f472b6"),s.fillStyle=a,s.fillRect(0,0,r,o),s.fillStyle="#fde047",s.font="800 44px -apple-system, Arial",s.save(),s.translate(r*.62,o*.5),s.rotate(-Math.PI/2),s.textAlign="center",s.fillText("STASH",0,0),s.restore()}),t=_e(n,0,.52,-.42);t.rotation.set(-.08,0,.12);let i=z(new ct(.24,.74,.025,4,.012),[te("#1f2937"),te("#1f2937"),te("#1f2937"),te("#1f2937"),te("#111827",{roughness:.95}),new Ke({map:e,roughness:.4,clearcoat:.6})],t,"item");return[-1,1].forEach(s=>{z(new ct(.16,.03,.03,2,.008),Oe.silver,t,"item").position.set(0,s*.24,-.03),[-1,1].forEach(o=>{let a=z(new Ve(.03,.03,.03,20),te("#fde68a",{roughness:.5}),t,"item");a.rotation.z=Math.PI/2,a.position.set(o*.09,s*.24,-.05)})}),[-1,1].forEach(s=>Oi([new b(s*.19,.3,-.36),new b(s*.2,.74,-.25),new b(s*.2,.8,.05),new b(s*.19,.62,.33),new b(s*.19,.36,.33)],.02,te("#111827",{roughness:.6}),n)),n},tote:()=>{let n=_e(null),e=pt(256,256,(i,s,r)=>{i.fillStyle="#f5f0e6",i.fillRect(0,0,s,r),i.fillStyle="#10b981",i.font="800 54px -apple-system, Arial",i.textAlign="center",i.textBaseline="middle",i.fillText("STASH",s/2,r*.48),i.font="600 22px -apple-system, Arial",i.fillText("saved it.",s/2,r*.68)}),t=z(new ct(.26,.28,.06,3,.02),[te("#ece4d4",{roughness:.95}),te("#ece4d4",{roughness:.95}),te("#ece4d4",{roughness:.95}),te("#ece4d4",{roughness:.95}),new Ke({map:e,roughness:.95}),te("#ece4d4",{roughness:.95})],n,"item");return t.position.set(.5,.3,.1),t.rotation.set(0,.55,.05),Oi([new b(.46,.43,.2),new b(.4,.7,.24),new b(.36,.82,.05),new b(.4,.72,-.18),new b(.52,.43,0)],.014,te("#ece4d4",{roughness:.95}),n,!1,40),n},hearts:()=>{let n=_e(null),e=new Kt;e.moveTo(0,-.09),e.bezierCurveTo(-.17,0,-.11,.12,0,.05),e.bezierCurveTo(.11,.12,.17,0,0,-.09);let t=new Ii;t.moveTo(0,-.065),t.bezierCurveTo(-.13,0,-.085,.09,0,.03),t.bezierCurveTo(.085,.09,.13,0,0,-.065),e.holes.push(t);let i=new Bn(e,{depth:.02,bevelEnabled:!0,bevelThickness:.008,bevelSize:.006,bevelSegments:2,curveSegments:18}),s=te("#ef4444",{roughness:.25}),r=new Kt(t.getPoints(24)),o=new Ke({color:"#fb7185",transparent:!0,opacity:.45,roughness:.05,clearcoat:1});[-1,1].forEach(l=>{z(i,s,n,"item").position.set(l*.18,0,.03);let c=z(new Hr(r),o,n,"item");c.position.set(l*.18,0,.04),c.castShadow=!1});let a=z(new Ve(.012,.012,.12,8),s,n,"item");return a.rotation.z=Math.PI/2,a.position.set(0,.03,.045),n},goggles:()=>{let n=_e(null),e=pt(256,64,(r,o,a)=>{let l=r.createLinearGradient(0,0,o,a);l.addColorStop(0,"#f97316"),l.addColorStop(.5,"#facc15"),l.addColorStop(1,"#a855f7"),r.fillStyle=l,r.fillRect(0,0,o,a),r.fillStyle="rgba(255,255,255,0.35)",r.fillRect(o*.1,a*.15,o*.25,a*.12)}),t=z(us(1,.28,0,.06,jr,lr,.045,40,8),te("#111827",{roughness:.4}),n,"item"),i=z(us(.9,.2,0,.06,jr,lr,.06,40,8),new Ke({map:e,roughness:.05,metalness:.4,clearcoat:1}),n,"item");t.castShadow=i.castShadow=!1;let s=z(new Rt(.67,.035,10,64),te("#2563eb",{roughness:.7}),n,"item");return s.rotation.x=Math.PI/2,s.scale.set(1,.79,1),s.position.set(0,.06,0),n.userData.onHead=!0,n},fitband:()=>{let n=_e(null),e=pt(256,32,(r,o,a)=>{r.fillStyle="#1f2937",r.fillRect(0,0,o,a),r.strokeStyle="#374151",r.lineWidth=2;for(let l=0;l<o;l+=6)r.beginPath(),r.moveTo(l,0),r.lineTo(l+3,a),r.stroke()},{repeat:[3,1]}),t=z(new Rt(.084,.024,12,40),new Ke({map:e,roughness:.95,sheen:.6}),n,"item");t.rotation.x=Math.PI/2,t.scale.set(1,1,1.25),z(new ct(.075,.032,.05,3,.012),te("#0b0f19",{roughness:.3,clearcoat:1}),n,"item").position.set(0,0,.1);let s=z(new vn(.014,.014),Vv("#34d399",2.2),n,"item");return s.position.set(.024,.017,.1),s.rotation.x=-Math.PI/2,Fi(s,r=>{s.material.emissiveIntensity=1+Math.max(0,Math.sin(r*7.5))*2.5}),n},beads:()=>{let n=_e(null),e=["#f472b6","#fde047","#60a5fa","#34d399","#a78bfa","#fb923c"];for(let i=0;i<14;i++){let s=i/14*Math.PI*2;z(new rt(.022,14,10),te(e[i%e.length],{roughness:.2,clearcoat:1}),n,"item").position.set(Math.cos(s)*.088,0,Math.sin(s)*.088)}return z(new ct(.04,.04,.03,2,.008),te("#ffffff",{roughness:.3}),n,"item").position.set(0,0,.1),n},sport:()=>Na("#a3e635","#0b1220"),classic:()=>Na("#92400e","#fde68a",!0),smart:()=>Na("#111827","led"),diamond:()=>Na("#e5e7eb","gem")};function Na(n,e,t){let i=_e(null),s=z(new Rt(.084,.026,10,30),te(n,{roughness:.4,metalness:n==="#e5e7eb"?.9:0}),i,"item");s.rotation.x=Math.PI/2;let r=_e(i,0,0,.095);if(e==="led"){let o=z(new ct(.1,.1,.03,2,.02),te("#111827"),r,"item"),a=z(new vn(.075,.075),Oe.led,r,"item");a.position.z=.017}else if(e==="gem"){z(new Ve(.05,.05,.03,24),Oe.silver,r,"item").rotation.x=Math.PI/2;let o=z(new kr(.045),new Ke({color:"#e0f2fe",roughness:0,metalness:0,clearcoat:1,emissive:"#7dd3fc",emissiveIntensity:.4}),r,"item");o.position.z=.03,i.userData.sparkle=!0}else{let o=z(new Ve(.055,.055,.03,28),t?Oe.gold:te("#1f2937"),r,"item");o.rotation.x=Math.PI/2;let a=z(new Li(.045,28),te(e,{roughness:.3}),r,"item");a.position.z=.016}return i}function rh(n,e){if(!Qt.has(n)){let t=e();Qt.set(n,t)}return Qt.get(n)}function oh(n,e){n.parent!==e&&e.add(n)}var Pn={shell:new xe("#eef2f7"),shade:new xe("#c3ccd9")};function Xa(){let n=yi(),e=n==="baby",t=h=>!e||mf.has(h);Qt.forEach(h=>{h.visible=!1}),jt.visible=!1,Qc.visible=!1;for(let[h]of Ka){let d=he.wear[h];if(!d||!$r[d]||!t(h)||h==="top")continue;let u={hat:If,glasses:eo,neck:th,hand:fi.holdFix,back:Yv,bag:nh,watch:mi.wrist}[h],f=rh(d,$r[d]);oh(f,d==="visor"||d==="goggles"?qv:u),d==="goggles"&&(f.scale.setScalar(e?.86:1),f.position.set(0,e?-.05:0,e?-.02:0)),f.visible=!0,d==="visor"&&(f.userData.full.visible=!e,f.userData.full2.visible=!e,f.userData.baby.visible=e)}let i=t("hand")?he.wear.hand:null,s=i&&fs[i]||{type:"open"};fh(fi,s.type,s.r),fh(mi,"open"),he._held=i;let r=null,o=!1,a=!e&&tf[he.wear.top]?he.wear.top:null;if(a){let h=tf[a];if(jt.material=Kv("t:"+a,h),jt.visible=!0,r=h.sleeve,o=!!h.long,Qc.material.color.set(h.hem||Ff(h.base,"#000000",.3)),Qc.visible=!0,a==="hoodie"){let d=rh("hoodie_hood",$r.hoodie_hood);oh(d,dn),d.visible=!0}if(h.extra&&$r[h.extra]){let d=rh(h.extra,$r[h.extra]);oh(d,dn),d.visible=!0}jt.scale.set(h.puffy?1.08:1.045,h.puffy?1.05:1.035,h.puffy?1.1:1.06)}th.position.z=jt.visible?.035:0,th.scale.set(jt.visible?1.06:1,1,1),nh.position.z=jt.visible?.03:0,nh.scale.set(jt.visible?1.05:1,1,jt.visible?1.08:1);let l=bh();Oe.shell.metalness=l.metal?.65:0,Oe.shell.roughness=l.metal?.25:l.gloss?.3:.42,Oe.shell.clearcoat=l.gloss?1:.6,Oe.shell.sheen=l.gloss?.15:.4,Pn.shell.set(l.shell),Pn.shade.set(l.shade),Pn.sleeve=new xe(r||l.shell),Pn.fore=new xe(o?r:l.shell),Pn.longSleeve=o,sf(Oe.sleeve,!!r),sf(Oe.fore,o),[fi,mi].forEach(h=>{let d=r?1.13:1,u=o?1.1:1;h.upper.scale.set(d,1,d),h.fore.scale.set(u,1,u)}),Pn.leg=new xe(l.shade);let c=t("hat")?he.wear.hat:null;he._antennaHidden=!!(c&&gf.has(c)),he._hover=!e&&he.wear.back==="jetpack",Qv(),ex()}function Qv(){let n=yi(),e=n==="baby";Cf.visible=Ph.visible=e,Rf.visible=Ch.visible=!e,dn.visible=!e,Sf.visible=!e,Tf.visible=e,fi.g.visible=mi.g.visible=!e,Ih.forEach(t=>{t.visible=n==="teen"||n==="grown"}),ro.visible=!he._antennaHidden&&n!=="kid",e?(Qr.scale.y=.45,Qr.position.y=.063,cr.position.y=.15,cr.scale.setScalar(.75)):(Qr.scale.y=1,Qr.position.y=.14,cr.position.y=.3,cr.scale.setScalar(1)),Hi.visible=n==="grown"&&he.life!=="dead",il.visible=n==="grown"&&!jt.visible,di.position.y=e?.1:.74,yt.position.y=e?.54:.5,If.scale.setScalar(e?.88:1),e?(eo.position.set(0,-.016,.47),eo.scale.setScalar(.76)):(eo.position.set(0,.02,.5),eo.scale.setScalar(1)),oo.position.z=e?.8:.85,Qn.position.set(e?.2:.27,e?.08:.12,e?.4:.42)}function ex(){let n=Ka.map(([e])=>he.wear[e]).filter(Boolean).map(e=>{var t;return(t=Object.values(vh).flat().find(i=>i.id===e))==null?void 0:t.name}).filter(Boolean);Ln.setAttribute("aria-label",`Stash, ${he.stage}, ${bh().name} shell${n.length?", wearing "+n.join(", "):""}`)}var Lh={glow:Pf,heart:pt(128,128,(n,e)=>{n.fillStyle="#fb7185",n.shadowColor="#fb7185",n.shadowBlur=16,n.beginPath(),n.moveTo(e/2,e*.82),n.bezierCurveTo(e*.1,e*.55,e*.12,e*.18,e/2,e*.34),n.bezierCurveTo(e*.88,e*.18,e*.9,e*.55,e/2,e*.82),n.fill()}),spark:pt(64,64,ja([[0,"rgba(255,255,240,1)"],[.2,"rgba(253,224,71,0.9)"],[.55,"rgba(251,146,60,0.25)"],[1,"rgba(251,146,60,0)"]])),star:pt(128,128,(n,e)=>{let t=n.createRadialGradient(e/2,e/2,0,e/2,e/2,e/2);t.addColorStop(0,"rgba(255,255,255,1)"),t.addColorStop(1,"rgba(255,255,255,0)"),n.fillStyle=t,n.beginPath(),n.moveTo(e/2,0),n.quadraticCurveTo(e*.55,e*.45,e,e/2),n.quadraticCurveTo(e*.55,e*.55,e/2,e),n.quadraticCurveTo(e*.45,e*.55,0,e/2),n.quadraticCurveTo(e*.45,e*.45,e/2,0),n.fill()}),z:pt(128,128,(n,e)=>{n.fillStyle="#cbd5e1",n.font=`600 ${e*.8}px Fredoka, 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("z",e/2,e/2)}),plus:pt(256,128,(n,e,t)=>{n.font=`800 ${t*.62}px 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.lineWidth=10,n.strokeStyle="rgba(4,20,14,0.85)",n.strokeText("+10",e/2,t/2),n.fillStyle="#fbbf24",n.fillText("+10",e/2,t/2)})};Lh.note=pt(128,128,(n,e)=>{n.fillStyle="#ffffff",n.beginPath(),n.ellipse(e*.38,e*.72,e*.16,e*.12,-.4,0,7),n.fill(),n.fillRect(e*.5,e*.18,e*.07,e*.55),n.beginPath(),n.moveTo(e*.57,e*.18),n.quadraticCurveTo(e*.85,e*.3,e*.78,e*.48),n.lineTo(e*.57,e*.34),n.fill()});var no=[];function En(n,e,t={}){if(no.length>170)return;let i=new Zs({map:Lh[n],color:t.color||16777215,transparent:!0,depthWrite:!1,blending:t.add?li:Ai}),s=new Js(i);s.position.copy(e);let r=t.size||.15;s.scale.set(r*(t.aspect||1),r,1),_t.add(s),no.push({s,v:(t.v||new b).clone(),g:t.g??0,life:t.life||1,age:0,size:r,aspect:t.aspect||1,grow:t.grow||0,drag:t.drag||0,wob:t.wob||0,ph:Math.random()*6})}function tx(n){for(let e=no.length-1;e>=0;e--){let t=no[e];if(t.age+=n,t.age>=t.life){_t.remove(t.s),t.s.material.dispose(),no.splice(e,1);continue}t.v.y-=t.g*n,t.drag&&t.v.multiplyScalar(1-t.drag*n),t.s.position.addScaledVector(t.v,n),t.wob&&(t.s.position.x+=Math.sin(t.age*6+t.ph)*t.wob*n);let i=t.age/t.life;t.s.material.opacity=i<.15?i/.15:1-Math.pow((i-.15)/.85,2);let s=t.size*(1+t.grow*t.age);t.s.scale.set(s*t.aspect,s,1)}}var ka=[],nx=new Ve(.07,.07,.018,28);function sl(n,e=1,t=1){for(let i=0;i<e;i++){let s=new st(nx,Oe.gold);s.castShadow=!0,s.position.copy(n),_t.add(s),ka.push({m:s,v:new b(Re(-.5,.5)*t,Re(2,2.8),Re(.4,.9)),w:new b(Re(4,9),Re(-3,3),Re(-2,2)),age:0,bounced:0})}}function ix(n){for(let e=ka.length-1;e>=0;e--){let t=ka[e];if(t.age+=n,t.v.y-=6.5*n,t.m.position.addScaledVector(t.v,n),t.m.rotation.x+=t.w.x*n,t.m.rotation.y+=t.w.y*n,t.m.position.y<.01&&(t.m.position.y=.01,t.bounced<2?(t.v.y=-t.v.y*.4,t.v.x*=.6,t.v.z*=.6,t.bounced++):(t.v.set(0,0,0),t.w.multiplyScalar(.9))),t.age>2.2){let i=Math.max(0,1-(t.age-2.2)/.5);t.m.scale.setScalar(i),i<=0&&(_t.remove(t.m),ka.splice(e,1))}}}var Kr=null,Ha=!0,af=!1;function Uf(){if(!Ha)return null;if(!Kr)try{Kr=new(window.AudioContext||window.webkitAudioContext)}catch{return null}return Kr.state==="suspended"&&Kr.resume(),Kr}function ft(n,e,t={}){let i=Uf();if(!i)return;let s=i.currentTime+(t.delay||0),r=i.createOscillator(),o=i.createGain();r.type=t.type||"sine",r.frequency.setValueAtTime(n,s),t.slide&&r.frequency.exponentialRampToValueAtTime(Math.max(30,n*t.slide),s+e),o.gain.setValueAtTime(1e-4,s),o.gain.exponentialRampToValueAtTime(t.vol||.1,s+(t.attack||.01)),o.gain.exponentialRampToValueAtTime(1e-4,s+e),r.connect(o).connect(i.destination),r.start(s),r.stop(s+e+.05)}var Be={boop(){ft(520,.16,{slide:1.7}),ft(780,.14,{delay:.07,slide:1.35,vol:.08})},coin(){ft(988,.08,{type:"square",vol:.04}),ft(1319,.28,{type:"square",vol:.04,delay:.07})},up(){[523,659,784,1047].forEach((n,e)=>ft(n,.22,{type:"triangle",vol:.09,delay:e*.08}))},sad(){[392,349,311,262].forEach((n,e)=>ft(n,.42,{type:"triangle",vol:.07,delay:e*.3}))},zap(){ft(160,.22,{type:"sawtooth",vol:.035,slide:.45}),ft(900,.06,{type:"square",vol:.025,delay:.05})},bleep(){ft(1200,.08,{type:"square",vol:.035}),ft(1600,.09,{type:"square",vol:.035,delay:.09})},pick(){ft(660,.08,{type:"triangle",vol:.06}),ft(990,.08,{type:"triangle",vol:.05,delay:.05})},off(){ft(440,1,{vol:.09,slide:.12})},boot(){[262,392,523,784].forEach((n,e)=>ft(n,.2,{vol:.08,delay:.2+e*.13}))},charge(){ft(200,1.2,{type:"sawtooth",vol:.03,slide:4.5})},snore(){ft(130,.7,{vol:.05,slide:.8,attack:.2})},giggle(){[700,820,700,900].forEach((n,e)=>ft(n,.07,{type:"triangle",vol:.06,delay:e*.075}))},whoosh(){ft(300,.5,{type:"sine",vol:.05,slide:3})},slurp(){ft(520,.07,{type:"triangle",vol:.025,slide:1.4})},ahh(){ft(392,.35,{type:"sine",vol:.05,slide:.8})},beat(){ft(90,.12,{type:"sine",vol:.08}),ft(90,.12,{type:"sine",vol:.06,delay:.18})},yawn(){ft(330,.9,{type:"sine",vol:.05,slide:.55,attack:.25})},note(){ft(ch([523,587,659,784]),.14,{type:"triangle",vol:.04})},step(){ft(140,.05,{type:"sine",vol:.03})},purr(){for(let n=0;n<6;n++)ft(110+n%2*8,.12,{type:"sine",vol:.04,delay:n*.1})}};function Nf(){af||(af=!0,Uf())}var P={t:0,blink:0,nextBlink:2,look:new Y,lookTarget:new Y,lastPointer:-10,nextWander:1,squint:0,dizzy:0,taps:[],spin:0,bounceY:0,bounceV:0,scale:_f.grown,scaleV:0,crt:0,crtOn:!1,boot:0,charge:0,plant:0,plantWiggle:0,deadAt:-1,lean:0,flicker:1,nextZ:0,nextSpark:0,nextCheer:0,hoverY:0,glitchJit:0,sparkle:0,flash:0,surprise:0,idleFace:null,idleFaceT:0,nextIdle:7,wave:0,paused:!1},sx=["lz","lx","lez","lex","rz","rx","rez","rex"],jn={lz:-.38,lx:0,lez:.18,lex:-.1,rz:.38,rx:0,rez:-.18,rex:-.1},lf="";function Of(n){let e=Ln.getBoundingClientRect(),t=(n.clientX-e.left)/e.width*2-1,i=-((n.clientY-e.top)/e.height)*2+1;P.lookTarget.set(Vn(t*1.2,-1,1),Vn((i-.15)*1.2,-1,1)),P.lastPointer=P.t}var rr={down:{lz:-.38,lx:0,lez:.18,lex:-.1,rz:.38,rx:0,rez:-.18,rex:-.1},wave:{rz:1.32,rx:0,rez:1.3,rex:0,swing:.32},hold:{lz:-.5,lx:-.2,lez:.08,lex:-1.25},holdLow:{lz:-.5,lx:-.08,lez:.08,lex:-.9},cheer:{lz:-2,lx:0,lez:-.4,lex:0,rz:2,rx:0,rez:.4,rex:0,swing:.14},worried:{lz:-.25,lx:-.6,lez:.5,lex:-.7,rz:.25,rx:-.6,rez:-.5,rex:-.7},low:{lz:-.36,lx:.06,lez:.14,lex:0,rz:.36,rx:.06,rez:-.14,rex:0},critical:{lz:-.38,lx:0,lez:.16,lex:-.05,rz:.6,rx:.12,rez:-.25,rex:0},dead:{lz:-.4,lx:.12,lez:.12,lex:0,rz:.46,rx:.15,rez:-.06,rex:0}};function rx(n){let e=yi(),t=he.life,i=!!he.wear.hand&&e!=="baby"&&t!=="dead",s=a=>({...rr[a]}),r={...s("down"),lean:0,headZ:0,headX:0},o=t==="dead"||t==="critical"||t==="glitch"||t==="low";if(t==="dead")r={...s("dead"),lean:-.24,headZ:-.1,headX:.34};else if(t==="critical")r={...s("critical"),lean:-.085,headZ:-.06+Math.sin(n*9)*.01,headX:.12};else if(t==="glitch")r={...s("down"),lean:0,headZ:0,headX:.05},Math.random()<.04&&(P.glitchJit=Re(-.06,.06)),r.headZ+=P.glitchJit;else if(t==="low")r={...s("low"),lean:0,headZ:.05*Math.sin(n*.8),headX:.16};else if(he.mood==="cheer"){let a=Math.sin(n*9)*rr.cheer.swing;r={...s("cheer"),lean:0,headZ:Math.sin(n*4.5)*.05,headX:-.06},r.lz-=a,r.lez+=a,r.rz+=a,r.rez-=a}else if(he.mood==="worried")r={...s("worried"),lean:0,headZ:Math.sin(n*13)*.012,headX:.06};else if(e==="teen"||e==="grown"){let a=rr.wave;r.rz=a.rz,r.rx=a.rx,r.rez=a.rez+Math.sin(n*7.5)*a.swing,r.rex=a.rex}if(i&&Object.assign(r,t==="low"||t==="critical"?rr.holdLow:rr.hold),P.wave>0&&!o){let a=rr.wave;r.rz=a.rz,r.rx=a.rx,r.rez=a.rez+Math.sin(n*15)*(a.swing+.06),r.rex=a.rex}return!o&&e!=="baby"&&ax(r,n),r}function ox(n){let e=he.life,t=Mh(),i=he.face,s=1;if(P.crt>0&&P.crtOn)return{expr:"critical",col:"#f87171",glow:1,crt:P.crt,t:n};if(P.boot>0)return{expr:"boot",col:t,glow:1,progress:1-P.boot/1.9,t:n};if(P.charge>0)return{expr:"charge",col:"#34d399",glow:1.2,progress:1-P.charge/1.5,t:n};if(e==="dead")return{expr:"off",col:"#334155",glow:0,t:n};if(P.dizzy>0)return{expr:"dizzy",col:t,glow:1,t:n};if(e==="critical")return{expr:"critical",col:"#f87171",glow:P.flicker,t:n};if(e==="glitch")return{expr:"glitch",col:"#fbbf24",glow:1,t:Math.floor(n*14)};if(P.squint>0)return{expr:"squint",col:t,glow:1.15,t:n,lx:P.look.x,ly:P.look.y};if(P.surprise>0)return{expr:"surprised",col:t,glow:1.1,t:n,lx:P.look.x,ly:P.look.y};if(ce.face&&e==="ok")return{expr:ce.face,col:t,glow:1.1,blink:ce.face==="sip"||ce.face==="content"||ce.face==="yawn"?0:P.blink,lx:P.look.x,ly:P.look.y,t:n};if(e==="low")return{expr:"sleepy",col:Ff(t,"#0b1220",.45),glow:.5,lx:P.look.x*.4,ly:P.look.y*.4,t:n};he.mood==="worried"?(i="worried",t="#fbbf24"):he.mood==="cheer"?i="cheer":P.idleFace&&P.idleFaceT>0&&(i=P.idleFace);let r=i==="heart"||i==="star"||i==="sparkle"?Math.floor(n*20)/20:n;return{expr:i,col:t,glow:s,blink:P.blink,lx:P.look.x,ly:P.look.y,t:r}}function Ff(n,e,t){return"#"+new xe(n).lerp(new xe(e),t).getHexString()}function ah(){let n=he.life;return n==="dead"?"#000000":n==="critical"?"#f87171":n==="glitch"||he.mood==="worried"&&n!=="low"?"#fbbf24":Mh()}function In(n,e){let t=new b;yt.getWorldPosition(t);for(let i=0;i<e;i++)En(n,t.clone().add(new b(Re(-.7,.7),Re(-.6,.6),Re(.2,.6))),{v:new b(Re(-.6,.6),Re(.2,1.2),Re(0,.5)),size:Re(.08,.2),life:Re(.7,1.3),add:!0,color:n==="star"?16708551:16777215})}function mh(n,e){let t=he.stage,i=he.life,s=Oa.includes(n.stage)?n.stage:t,r=Nv.includes(n.life)?n.life:i,o=["happy","worried","cheer"].includes(n.mood)?n.mood:he.mood;if(he.stage=s,he.life=r,he.mood=r==="dead"?"happy":o,P.crt=0,P.crtOn=!1,e){r==="dead"&&(P.plant=1,P.deadAt=-10),Xa();return}i==="dead"&&r!=="dead"?(P.plant=Math.min(P.plant,.4),P.boot=1.9,Be.boot(),P.scaleV+=1.4,setTimeout(()=>In("star",14),1900)):r==="dead"&&i!=="dead"?(P.crtOn=!0,P.crt=1e-4,P.deadAt=P.t,Be.off(),setTimeout(()=>Be.sad(),900)):r==="ok"&&i!=="ok"?(P.charge=1.5,Be.charge(),setTimeout(()=>{Be.up(),In("star",16),qa(4)},1500)):r!==i&&(r==="low"?Be.snore():r==="glitch"?Be.zap():r==="critical"&&(Be.zap(),setTimeout(()=>Be.zap(),180))),Oa.indexOf(s)>Oa.indexOf(t)&&(P.scaleV+=1.6,In("star",18),Be.up(),setTimeout(()=>qa(3),300)),o==="cheer"&&r!=="dead"&&(Be.up(),In("star",10)),Xa()}function qa(n){let e=new b;Rh.getWorldPosition(e),yi()==="baby"&&yt.getWorldPosition(e),sl(e,n)}function zf(n){let e=new b;yt.getWorldPosition(e);let t=pt(256,128,(i,s,r)=>{i.font=`800 ${r*.56}px -apple-system, 'Helvetica Neue', Arial, sans-serif`,i.textAlign="center",i.textBaseline="middle",i.lineWidth=10,i.strokeStyle="rgba(4,20,14,0.85)",i.strokeText(n,s/2,r/2),i.fillStyle="#fbbf24",i.fillText(n,s/2,r/2)});Lh._plus=t,En("_plus",e.add(new b(0,.7,.4)),{v:new b(0,.6,0),size:.34,aspect:2,life:1.6})}var ce={name:null,t:0,dur:0,rightUpright:0,fired:{},lastBeat:-1},hr=n=>(n=Vn(n,0,1),n*n*(3-2*n));var on=(n,e=.18,t=.2)=>n<e?hr(n/e):n>1-t?hr((1-n)/t):1,Pt=(n,e,t)=>{for(let i in e)typeof e[i]=="number"&&typeof n[i]=="number"&&(n[i]=pi(n[i],e[i],t))};var rl={sip:{dur:3.2,pose:(n,e)=>{let t=on(n,.22,.22);Pt(e,{lz:-.14,lx:-1.55,lez:.44,lex:-.5,headX:.18,headZ:.08,lean:.03},t),ce.headY=-.42*t,ce.item={rz:-.2*t,rx:.12*t},ce.face=n>.24&&n<.78?"sip":n>=.78?"content":null,n>.3&&n<.74&&ce.beat(.13)&&cx()},end:()=>{In("star",5),Be.ahh()}},flip:{dur:1.7,pose:(n,e)=>{let t=n<.16?hr(n/.16):n<.24?1-hr((n-.16)/.08):0;Pt(e,{lex:-1.25+.35*t,lx:-.2+.15*t},1);let i=Vn((n-.22)/.6,0,1);ce.item={x:-.35*Math.sin(i*Math.PI),y:Math.sin(i*Math.PI)*.72,rx:i*Math.PI*8},P.lookTarget.set(-.4,.2+Math.sin(i*Math.PI)*.8),P.lastPointer=P.t,ce.face=i>0&&i<1?"surprised":n>=.82?"squint":null,ce.once("toss",n>.22)&&Be.coin(),ce.once("catch",n>.82)&&(Be.coin(),P.bounceV+=.6)}},tug:{dur:1.9,pose:(n,e)=>{let t=Math.sin(n*Math.PI*3)*on(n,.1,.25);Pt(e,{lex:-1.25+.4*t,lx:-.2+.2*t},1),P.lookTarget.set(-.6,.9),P.lastPointer=P.t,ce.face="sunny"}},wrist:{dur:2.6,pose:(n,e)=>{let t=on(n,.22,.22);if(Pt(e,{rz:.32,rx:-1.25,rez:-.9,rex:-.55,headX:.22,headZ:-.05},t),ce.headY=.36*t,t>.5&&(P.lookTarget.set(.75,-.7),P.lastPointer=P.t),ce.face=n>.25&&n<.8?he.wear.watch==="fitband"?"calm":"big":null,ce.once("read",n>.35))if(he.wear.watch==="fitband"){let i=new b;mi.wrist.getWorldPosition(i),En("heart",i.add(new b(0,.1,.1)),{v:new b(0,.5,0),size:.12,life:1.2}),zf(`${68+Math.floor(Math.random()*14)} bpm`),Be.beat()}else P.flash=.6,Be.bleep()}},stretch:{dur:2.8,pose:(n,e)=>{let t=on(n,.3,.3),i=!!he._held;Pt(e,i?{rz:2.2,rx:0,rez:.25,rex:0,headX:-.18,lean:0}:{lz:-2.2,lx:0,lez:-.25,lex:0,rz:2.2,rx:0,rez:.25,rex:0,headX:-.18},t),ce.face=n>.2&&n<.75?"yawn":null,ce.once("yawn",n>.2)&&Be.yawn()}},dance:{dur:4.4,pose:(n,e,t)=>{let i=on(n,.1,.12),s=Math.sin(t*9),r=!he._held;Pt(e,{rz:1.6+s*.5,rx:0,rez:.7-s*.5,rex:0,headZ:s*.12,lean:s*.05},i),r&&Pt(e,{lz:-1.6+s*.5,lx:0,lez:-.7-s*.5,lex:0},i),ce.bob=Math.abs(s)*.06*i,ce.sway=Math.sin(t*4.5)*.35*i,ce.face="sunny",ce.beat(.42)&&(yt.getWorldPosition(Wt),En("note",Wt.clone().add(new b(Re(-.6,.6),.4,.3)),{v:new b(Re(-.2,.2),.6,0),size:.16,life:1.4,wob:.6,color:11006928}),Be.note())}},admire:{dur:2.2,pose:(n,e)=>{let t=on(n,.35,.2);he._held||Pt(e,{lz:-.95,lx:0,lez:1.25,lex:.15},t),Pt(e,{rz:.95,rx:0,rez:-1.25,rex:.15,headX:-.08},t),ce.face="squint"}},pet:{dur:1.4,pose:(n,e,t)=>{let i=on(n,.15,.3);Pt(e,{headZ:.14+Math.sin(t*11)*.04,headX:.12},i),ce.face="content",ce.beat(.32)&&(yt.getWorldPosition(Wt),En("heart",Wt.clone().add(new b(Re(-.4,.4),.55,.3)),{v:new b(0,.6,.1),size:.12,life:1.1,wob:.4}))}},scroll:{dur:3.4,pose:(n,e)=>{let t=on(n,.2,.2);Pt(e,{lz:-.12,lx:-1.15,lez:.6,lex:-.85,headX:.3,headZ:.04},t),ce.headY=-.3*t,ce.item={ry:Math.PI*t,rx:-.35*t,rz:.25*t},P.lookTarget.set(-.4,-.7),P.lastPointer=P.t,ce.face=n>.2&&n<.62?"big":n>=.62&&n<.85?"squint":null;let i=Qt.get("phone");i&&i.userData.drawScreen&&ce.beat(.08)&&i.userData.drawScreen(ce.t*40),ce.once("giggle",n>.62)&&Be.giggle()}},lick:{dur:3,pose:(n,e,t)=>{let i=on(n,.22,.22);Pt(e,{lz:-.14,lx:-1.56,lez:.44,lex:-.52,headX:.16,headZ:.06},i),ce.headY=-.4*i,ce.item={rz:-.3*i},ce.face=n>.24&&n<.8?"tongue":n>=.8?"content":null;let s=Qt.get("icecream");s&&s.userData.scoops.forEach((r,o)=>{r.scale.x=r.scale.z=1+Math.max(0,Math.sin(t*9+o))*.06*i}),n>.3&&n<.76&&ce.beat(.35)&&Be.slurp()}},shake:{dur:2,pose:(n,e,t)=>{let i=on(n,.15,.25),s=Math.sin(t*28)*i;if(Pt(e,{lez:.08+.25*s,lex:-1.1+.12*s,lx:-.35,headZ:-.12*i},1),ce.item={rz:.3*s},P.lookTarget.set(-.5,-.3),P.lastPointer=P.t,ce.face=n>.15&&n<.7?"big":n>=.7?"money":null,n>.15&&n<.7&&ce.beat(.11)&&Be.coin(),ce.once("pop",n>.72)){let r=Qt.get("piggy");r&&(r.getWorldPosition(Wt),sl(Wt.clone().add(new b(0,.1,0)),1,.5))}}},read:{dur:3.4,pose:(n,e)=>{let t=on(n,.2,.2);Pt(e,{lz:-.2,lx:-1.2,lez:.5,lex:-.7,headX:.25},t),ce.headY=-.25*t,ce.item={rx:-.25*t};let i=Qt.get("receipt");i&&(i.userData.strip.scale.y=1+.6*hr((n-.1)/.4)*t),P.lookTarget.set(-.35+Math.sin(n*30)*.12,-.7+n*.3),P.lastPointer=P.t,ce.face=n>.2&&n<.55?"big":n>=.55&&n<.72?"surprised":n>=.72?"content":null}},sit:{dur:7,pose:(n,e,t)=>{let i=on(n,.14,.14);ce.bob=-.17*i,ce.legX=-1.35*i,Pt(e,{lez:.3,lex:-.2,rez:-.3,rex:-.2},he._held?0:i),Pt(e,{lz:he._held?e.lz:-.62,rz:.62,lean:Math.sin(t*.9)*.03,headX:.04+Math.sin(t*.5)*.04},i),ce.face=n>.2&&n<.85?"calm":null,ce.once("plop",n>.13)&&(Be.step(),P.bounceV+=.3)}},nod:{dur:3.4,pose:(n,e)=>{let t=hr(n/.7)*(n<.72?1:0),i=n>=.72?on((n-.72)/.28,.1,.5):0;Pt(e,{headX:.45*t-.12*i,headZ:.12*t,lean:.04*t},1),ce.face=n<.72?"sleepy":"surprised",ce.once("jolt",n>.72)&&(P.bounceV+=1,Be.bleep()),n<.7&&ce.beat(1.1)&&(yt.getWorldPosition(Wt),En("z",Wt.clone().add(new b(.55,.45,.1)),{v:new b(.12,.35,0),size:.16,life:1.8,grow:.4,wob:.3}))}},hello:{dur:1.8,pose:(n,e,t)=>{let i=on(n,.15,.25);Pt(e,{rz:1.4,rx:0,rez:1.25+Math.sin(t*16)*.35,rex:0,headZ:-.08},i),ce.face="sunny",ce.once("hop",n>.1)&&(P.bounceV+=1.3,Be.boop())}},walk:{dur:6,pose:(n,e,t)=>{let i=on(n,.1,.14),s=Math.sin(n*Math.PI*2)*.5,r=Math.cos(n*Math.PI*2);ce.walkX=s*i,ce.facing=Math.atan2(r,.35)*.9*i*(r===0?0:1),ce.step=t*10,ce.stepAmp=.42*i,Pt(e,{lz:-.38+Math.sin(t*10)*.25,rz:.38+Math.sin(t*10)*.25},he._held?0:i),he._held||Pt(e,{lx:Math.sin(t*10)*.45},i),Pt(e,{rx:-Math.sin(t*10)*.45},i),ce.beat(.31)&&Be.step()}}};function _i(n,e){let t=rl[n];return!t||ce.name&&!e?!1:(ce.name&&Bf(!0),Object.assign(ce,{name:n,t:0,dur:t.dur,face:null,headY:null,item:null,rightUpright:0,bob:0,sway:0,walkX:0,facing:0,step:0,stepAmp:0,legX:0,fired:{},lastBeat:-1}),!0)}function Bf(n){let e=rl[ce.name];e&&e.end&&!n&&e.end(),Object.assign(ce,{name:null,face:null,headY:null,item:null,rightUpright:0,bob:0,sway:0,walkX:0,facing:0,stepAmp:0,legX:0})}ce.once=(n,e)=>!e||ce.fired[n]?!1:(ce.fired[n]=!0,!0);ce.beat=n=>{let e=Math.floor(ce.t/n);return e===ce.lastBeat?!1:(ce.lastBeat=e,!0)};function ax(n,e){ce.name&&rl[ce.name].pose(Vn(ce.t/ce.dur,0,1),n,e)}function lx(){let n=new Date().getHours(),t=n>=22||n<6?["nod","nod","stretch","sit"]:["stretch","walk","dance","sit"],i=he._held&&fs[he._held]?fs[he._held].kind:null;return i&&t.push(...Array(3).fill({drink:"sip",coin:"flip",balloon:"tug",phone:"scroll",icecream:"lick",piggy:"shake",receipt:"read"}[i]).filter(Boolean)),he.wear.watch&&t.push("wrist","wrist"),t}function cx(){let n=he._held&&Qt.get(he._held);n&&(n.getWorldPosition(Wt),En("glow",Wt.clone().add(new b(Re(-.03,.03),.16,.02)),{v:new b(0,.25,0),size:.03,life:.6,add:!0,color:16777215}),Be.slurp())}var Ya=new ba,Za=new Y,ar=null,hn=null;Ln.addEventListener("pointerdown",n=>{ar={x:n.clientX,y:n.clientY,t:performance.now()},Nf(),Of(n);let e=hx(n);hn=e&&e.part==="head"&&he.life==="ok"?{x:n.clientX,y:n.clientY,dist:0}:null,hn&&(Tt.enabled=!1)});Ln.addEventListener("pointermove",n=>{Of(n),hn&&(hn.dist+=Math.hypot(n.clientX-hn.x,n.clientY-hn.y),hn.x=n.clientX,hn.y=n.clientY,hn.dist>60&&(hn.dist=0,ce.name!=="pet"?(_i("pet",!0),Be.purr(),fr("tap",{part:"pat"})):ce.t=Math.min(ce.t,.4)))});var kf=n=>{ar&&!(hn!=null&&hn.dist)&&Math.hypot(n.clientX-ar.x,n.clientY-ar.y)<10&&performance.now()-ar.t<450&&ux(n),ar=null,hn=null,Tt.enabled=!0};Ln.addEventListener("pointerup",kf);Ln.addEventListener("pointercancel",kf);function hx(n){let e=Ln.getBoundingClientRect();Za.set((n.clientX-e.left)/e.width*2-1,-((n.clientY-e.top)/e.height)*2+1),Ya.setFromCamera(Za,zt);let t=Ya.intersectObject(un,!0).filter(r=>!r.object.userData.noHit&&!r.object.isSprite&&!r.object.isLine&&ps(r.object));if(!t.length)return null;let i=t[0].object,s=null;for(;i&&!s;)s=i.userData.part,i=i.parent;return{part:s||"body",point:t[0].point,object:t[0].object}}function ps(n){for(;n;){if(!n.visible)return!1;n=n.parent}return!0}function ux(n){let e=Ln.getBoundingClientRect();Za.set((n.clientX-e.left)/e.width*2-1,-((n.clientY-e.top)/e.height)*2+1),Ya.setFromCamera(Za,zt);let t=Ya.intersectObject(un,!0).filter(r=>!r.object.userData.noHit&&!r.object.isSprite&&!r.object.isLine&&ps(r.object));if(!t.length)return;let i=t[0].object,s=null;for(;i&&!s;)s=i.userData.part,i=i.parent;dx(s||"body",t[0].point)}function dx(n,e){let t=he.life;fr("tap",{part:n});let i=P.t;if(P.taps=P.taps.filter(r=>i-r<2.2),P.taps.push(i),t==="dead"){P.plantWiggle=1,ft(220,.4,{vol:.05,slide:.8});return}if(P.taps.length>=5&&t!=="critical"){P.taps=[],P.spin=1,P.dizzy=1.8,Be.whoosh(),setTimeout(()=>Be.giggle(),500);return}if(t==="critical"){Hf(10),Be.zap(),P.bounceV+=.6;return}if(t==="glitch"){P.glitchJit=Re(-.2,.2),Be.zap();return}if(t==="low"){P.squint=.6,Be.snore();return}if(n==="antenna"){P.flash=1,Be.bleep(),In("star",6);return}if(n==="slot"||n==="body"&&e.y<.9){let r=new b;Rh.getWorldPosition(r),sl(r,1,.6),En("plus",r.clone().add(new b(0,.15,.2)),{v:new b(0,.7,0),size:.24,aspect:2,life:1.1}),Be.coin(),P.bounceV+=.9;return}if(n==="arm"){if(he.wear.watch&&e.x>0&&_i("wrist",!0))return;P.wave=1.2,Be.giggle();return}if(n==="item"){let r=he._held&&fs[he._held]?fs[he._held].kind:null,o={drink:"sip",coin:"flip",balloon:"tug",phone:"scroll",icecream:"lick",piggy:"shake",receipt:"read"}[r];if(o&&fx(e)&&_i(o,!0))return;P.bounceV+=.8,Be.pick(),In("star",5);return}if(n==="plant"){P.bounceV+=.8,Be.pick(),In("star",5);return}P.squint=1.1,P.bounceV+=1.5,Be.boop();let s=new b;yt.getWorldPosition(s);for(let r=0;r<5;r++)En("heart",s.clone().add(new b(Re(-.5,.5),Re(.1,.5),.5)),{v:new b(Re(-.3,.3),Re(.7,1.2),.1),size:Re(.1,.17),life:Re(1,1.5),wob:.4})}function fx(n){let e=he._held&&Qt.get(he._held);return e?(e.getWorldPosition(Wt),Wt.distanceTo(n)<.45):!1}function Hf(n){let e=new b;Ih[1].getWorldPosition(e);for(let t=0;t<n;t++)En("spark",e.clone().add(new b(.06,.05,.05)),{v:new b(Re(.2,1.4),Re(.4,1.6),Re(-.4,.6)),g:4,size:Re(.04,.09),life:Re(.35,.7),add:!0})}var Wt=new b,cf=new cn,px=new cn,Ja=performance.now(),hf=!0,$a=0;function Dh(n){let e=Math.min(.05,(n-Ja)/1e3);Ja=n,P.t+=e,Vf(e),Mx(e),Tt.update(),Ga(),!hs.checked&&P.t>1&&(hs.frames++,hs.time+=e,hs.time>2.5&&(hs.checked=!0,hs.time/hs.frames>.024&&(bn=null,Mn=null,an.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5)),Uh()))),hf&&(hf=!1,fr("ready",{ms:Math.round(performance.now())})),$a=P.paused?0:requestAnimationFrame(Dh)}function Vf(n){let e=P.t,t=he.life,i=yi(t);if(["squint","dizzy","spin","boot","charge","wave","flash","plantWiggle","surprise","idleFaceT"].forEach(I=>{P[I]>0&&(P[I]=Math.max(0,P[I]-n*(I==="spin"?1.25:I==="flash"?2.5:1)))}),P.crtOn&&(P.crt=Math.min(1,P.crt+n/.9),P.crt>=1&&(P.crtOn=!1,P.crt=0)),P.nextBlink-=n,P.nextBlink<=0&&(P.blinkT=.16,P.nextBlink=Re(2,5.2),Math.random()<.2&&(P.nextBlink=.25)),P.blinkT>0?(P.blinkT-=n,P.blink=Math.sin(Vn(1-P.blinkT/.16,0,1)*Math.PI)):P.blink=0,P.nextIdle-=n,P.nextIdle<=0&&(P.nextIdle=Re(8,15),t==="ok"&&he.mood==="happy"&&!hh)){let I=Math.random();i!=="baby"&&!ce.name&&I<.55?_i(ch(lx())):I<.66?P.squint=.9:I<.8?(P.idleFace=ch(["calm","smirk","tongue","kawaii"].filter(y=>y!==he.face)),P.idleFaceT=1.4):I<.9&&i!=="baby"?P.wave=1.1:(P.surprise=.7,P.bounceV+=.7)}e-P.lastPointer>3&&(P.nextWander-=n,P.nextWander<=0&&(P.lookTarget.set(Re(-.7,.7),Re(-.4,.5)),P.nextWander=Re(1.6,3.6)));let s=t!=="dead";P.look.x=Gt(P.look.x,s?P.lookTarget.x:0,6,n),P.look.y=Gt(P.look.y,s?P.lookTarget.y:0,6,n);let r=_f[i];P.scaleV+=(r-P.scale)*120*n,P.scaleV*=Math.exp(-9*n),P.scale+=P.scaleV*n,P.bounceV+=-P.bounceY*160*n,P.bounceV*=Math.exp(-7*n),P.bounceY+=P.bounceV*n;let o=he.mood==="cheer"&&t!=="dead"&&!jd()?Math.abs(Math.sin(e*4.5))*.12:0,a=he._hover&&t!=="dead"?.16+Math.sin(e*2.2)*.05:0;P.hoverY=Gt(P.hoverY,a,3,n);let l=Math.sin(e*(t==="low"?1.2:2.1))*(hh?.004:.012),c=1-Vn(P.bounceV*.02,-.06,.06);un.scale.set(P.scale/Math.sqrt(c),P.scale*c,P.scale/Math.sqrt(c)),un.position.y=Math.max(0,P.bounceY)+o+P.hoverY,un.rotation.y=(P.spin>0?(1-P.spin)*Math.PI*2:0)+(P.facing||0),dn.scale.y=1+l,di.position.y=(i==="baby"?.1:.74)+l*.6,ce.name&&(ce.t+=n,(ce.t>=ce.dur||t!=="ok")&&Bf(t!=="ok"));let h=rx(e),d=t==="dead"?2.5:9;sx.forEach(I=>{jn[I]=Gt(jn[I],h[I],d,n)}),fi.g.rotation.set(jn.lx,0,jn.lz),fi.elbow.rotation.set(jn.lex,0,jn.lez),mi.g.rotation.set(jn.rx,0,jn.rz),mi.elbow.rotation.set(jn.rex,0,jn.rez),[fi,mi].forEach(I=>{let y=I===fi?he._held&&i!=="baby"&&t!=="dead"?1:0:ce.rightUpright||0;I.upright=Gt(I.upright,y,10,n),cf.copy(I.g.quaternion).multiply(I.elbow.quaternion).invert(),I.handUp.quaternion.copy(px).slerp(cf,I.upright)}),jt.visible&&(za.normal.set(0,1,0),za.constant=-Wa,za.applyMatrix4(dn.matrixWorld));let u=t==="ok"&&!ce.name?Math.sin(e*.7)*.018:0;P.lean=Gt(P.lean,h.lean+u,t==="dead"?1.6:5,n),ki.rotation.z=P.lean;let f=t==="dead"?1.6:7;di.rotation.z=Gt(di.rotation.z,h.headZ,f,n),di.rotation.x=Gt(di.rotation.x,h.headX+(s?-P.look.y*.12:0),f,n),yt.rotation.y=Gt(yt.rotation.y,ce.headY!==null&&ce.headY!==void 0?ce.headY:s?P.look.x*.28:0,6,n),P.walkX=Gt(P.walkX||0,ce.walkX||0,4,n),P.facing=Gt(P.facing||0,ce.facing||0,5,n),un.position.x=P.walkX,un.position.y+=P.bob=Gt(P.bob||0,ce.bob||0,6,n),P.legX=Gt(P.legX||0,ce.legX||0,6,n),Wv.forEach((I,y)=>{I.rotation.x=Math.sin((ce.step||0)+y*Math.PI)*(ce.stepAmp||0)+P.legX}),ki.rotation.y=ce.sway||0;let g=he._held&&Qt.get(he._held);if(g){let I=ce.item||{};g.position.set(I.x||0,(g.userData.baseY||0)+(I.y||0),I.z||0),g.rotation.set(I.rx||0,I.ry||0,I.rz||0)}{let I=di.rotation.z+ki.rotation.z,y=di.rotation.x,M=un.position.y,D=P.antPrev?{z:I-P.antPrev.z,x:y-P.antPrev.x,y:M-P.antPrev.y}:{z:0,x:0,y:0};P.antPrev={z:I,x:y,y:M},P.antV=P.antV||{z:0,x:0},P.ant=P.ant||{z:0,x:0};let F=t==="dead"?-.9:Math.sin(e*3)*.03,Z=0;P.antV.z+=-D.z*40+(F-P.ant.z)*120*n,P.antV.x+=-D.x*40-D.y*12+(Z-P.ant.x)*120*n,P.antV.z*=Math.exp(-6*n),P.antV.x*=Math.exp(-6*n),P.ant.z=Vn(P.ant.z+P.antV.z*n,-1,1),P.ant.x=Vn(P.ant.x+P.antV.x*n,-.6,.6),ro.rotation.z=P.ant.z,ro.rotation.x=P.ant.x}Ch.position.x=Ph.position.x=t==="glitch"&&Math.random()<.15?Re(-.01,.01):0;let v=t==="dead",m=v?mx.set(Jr.shell):Pn.shell;Oe.shell.color.lerp(m,1-Math.exp(-4*n)),Oe.shade.color.lerp(v?gx.set(Jr.shade):Pn.shade,1-Math.exp(-4*n)),Oe.sleeve.color.lerp(v&&!jt.visible?_x.set(Jr.shell):Pn.sleeve,1-Math.exp(-6*n)),Oe.fore.color.lerp(v&&!(jt.visible&&Pn.longSleeve)?vx.set(Jr.shell):Pn.fore,1-Math.exp(-6*n)),Oe.leg.color.lerp(v?yx.set(Jr.shade):Pn.leg,1-Math.exp(-6*n));let p=ah();or.set(p);let x=i==="grown"?2.6:1.6;t==="low"&&(x=.8),v&&(x=0),P.flash>0&&(x+=P.flash*6),t==="critical"&&(Math.random()<.08?P.flicker=Re(.15,1):P.flicker=Gt(P.flicker,1,4,n),x*=P.flicker),Oe.led.emissive.copy(or),Oe.led.emissiveIntensity=x,ph.emissive.copy(or),ph.emissiveIntensity=v?0:x*.55,Hi.material.color.copy(or),Hi.material.opacity=(t==="low"?.4:.9)+P.flash*.6,Hi.scale.setScalar(.5+Math.sin(e*3)*.04+P.flash*.5),ds.material.color.copy(or),ds.material.opacity=v?0:.7,ds.visible=!v,oo.color.copy(or),oo.intensity=v?0:(t==="low"?.35:.9)*(t==="critical"?P.flicker:1),nl.emissiveIntensity=v?.6:t==="low"?.85:1.3;let _=ox(e),S=[_.expr,_.col,(_.glow||0).toFixed(2),Math.round((_.lx||0)*30),Math.round((_.ly||0)*30),Math.round((_.blink||0)*12),_.crt?_.crt.toFixed(3):0,_.progress?_.progress.toFixed(2):0,_.expr==="glitch"||_.expr==="dizzy"?_.t.toFixed(2):0,_.mask||"",_.fangs?1:0].join("|");S!==lf&&(lf=S,Ah(Gv,wh,Ef,_),io.needsUpdate=!0);let C=v&&e-P.deadAt>1.4?1:0;P.plant=Gt(P.plant,C,C?1.3:4,n),Qn.visible=P.plant>.01,ao.visible=Qn.visible;let A=P.plant<1?1-Math.pow(1-P.plant,3):1;if(Qn.scale.setScalar(Math.max(.001,A*(i==="baby"?.75:1))),Qn.rotation.z=Math.sin(e*1.4)*.05+Math.sin(e*18)*.12*P.plantWiggle,ao.scale.setScalar(Math.max(.001,A)),t==="low"&&e>P.nextZ&&(P.nextZ=e+1.3,yt.getWorldPosition(Wt),En("z",Wt.clone().add(new b(.55,.45,.1)),{v:new b(.12,.35,0),size:.18,life:2.2,grow:.4,wob:.3})),t==="critical"&&e>P.nextSpark&&(P.nextSpark=e+Re(.4,1.4),Hf(6),Math.random()<.4&&Be.zap()),he.mood==="cheer"&&!jd()&&t!=="dead"&&e>P.nextCheer&&(P.nextCheer=e+.9,yt.getWorldPosition(Wt),sl(Wt.clone().add(new b(0,.6,0)),1,1.4)),he._held==="coffee"&&e>(P.nextSteam||0)){P.nextSteam=e+.5;let I=Qt.get("coffee");I&&ps(I)&&(I.getWorldPosition(Wt),En("glow",Wt.clone().add(new b(Re(-.02,.02),.17,0)),{v:new b(Re(-.03,.03),.18,0),size:.07,life:1.8,grow:1.2,wob:.2,color:13358561}))}P.sparkle-=n,P.sparkle<=0&&(P.sparkle=.35,Qt.forEach(I=>{if(I.visible&&I.userData.sparkle&&ps(I)){let y=new hi().setFromObject(I);y.isEmpty()||En("star",new b(Re(y.min.x,y.max.x),Re(y.min.y,y.max.y),y.max.z+.02),{size:Re(.05,.1),life:.5,add:!0})}}));let R=bh().id==="black"&&!v;dh.intensity=Gt(dh.intensity,v?.6:.85,3,n),to.color.lerp(v?uf.set("#94a3b8"):uf.set("#7dd3fc"),1-Math.exp(-3*n)),to.intensity=Gt(to.intensity,R?2.6:1.7,3,n),gi.intensity=Gt(gi.intensity,v?1.7:2.3,3,n),xf.color.lerp(v?df.set("#64748b"):df.set(ah()==="#000000"?"#34d399":ah()),1-Math.exp(-3*n)),Eh.classList.toggle("dead",v),_t.background=v?uh.dead:uh.live,el.scale.setScalar(P.scale*(1-Math.min(.5,un.position.y))),Df.forEach(I=>I.fn(e,n)),tx(n),ix(n)}var mx=new xe,gx=new xe,_x=new xe,yx=new xe,uf=new xe,df=new xe,vx=new xe,or=new xe,lo=5;function Uh(){let n=Eh.getBoundingClientRect(),e=Math.max(1,n.width),t=Math.max(1,n.height);an.setSize(e,t,!1),zt.aspect=e/t;let i=Math.tan(Ta.degToRad(zt.fov/2)),s=1.9/i,r=1.25/(i*zt.aspect),o=Math.max(s,r),a=zt.position.clone().sub(Tt.target),l=a.length();a.setLength(l*(o/lo)),zt.position.copy(Tt.target).add(a),lo=o,Tt.minDistance=o*.5,Tt.maxDistance=o*1.7,zt.updateProjectionMatrix(),bn&&(bn.setPixelRatio(an.getPixelRatio()),bn.setSize(e,t)),Mn&&(Mn.setPixelRatio(an.getPixelRatio()),Mn.setSize(e,t)),P.paused&&Ga()}new ResizeObserver(Uh).observe(Eh);var xx={hat:"head",glasses:"head",top:"body",neck:"body",bag:"body",hand:"body",watch:"body",back:"back"},ut={on:!1,t:0,fromT:new b,toT:new b,from:new Hn,to:new Hn};function co(n){if(Gf=n||"all",dr=0,hh)return;yi(he.life)==="baby"&&n!=="all"&&(n="head");let t=new b,i=new Hn().setFromVector3(zt.position.clone().sub(Tt.target)),s=1,r=Math.abs(i.theta)>1.1?.3*Math.sign(i.theta||1):i.theta,o=1.42;n==="head"?(yt.getWorldPosition(t),t.y+=.04,s=.64):n==="body"?(so.getWorldPosition(t),t.y+=.08,s=.56,o=1.4):n==="back"?(so.getWorldPosition(t),t.y+=.26,s=.86,r=2.45,o=1.32):(t.set(0,.9,0),r=.18,o=1.45),ut.fromT.copy(Tt.target),ut.toT.copy(t),ut.from.copy(i),ut.to.set(lo*s,o,r);let a=ut.to.theta-ut.from.theta;for(;a>Math.PI;)a-=Math.PI*2;for(;a<-Math.PI;)a+=Math.PI*2;ut.to.theta=ut.from.theta+a,ut.t=0,ut.on=!0}function Mx(n){if(dr&&P.t>dr&&co(Gf),!ut.on)return;ut.t=Math.min(1,ut.t+n/.9);let e=ut.t<.5?2*ut.t*ut.t:1-Math.pow(-2*ut.t+2,2)/2;Tt.target.lerpVectors(ut.fromT,ut.toT,e);let t=new Hn(pi(ut.from.radius,ut.to.radius,e),pi(ut.from.phi,ut.to.phi,e),pi(ut.from.theta,ut.to.theta,e));zt.position.copy(Tt.target).add(new b().setFromSpherical(t)),ut.t>=1&&(ut.on=!1)}var Gf="all",dr=0;Ln.addEventListener("pointerdown",()=>{ut.on=!1,dr=0});Ln.addEventListener("pointerup",()=>{dr=P.t+5});function lh(n,e,t){let i=Math.abs(n.x)-(e[0]-t),s=Math.abs(n.y)-(e[1]-t),r=Math.abs(n.z)-(e[2]-t),o=Math.max(i,0),a=Math.max(s,0),l=Math.max(r,0);return Math.sqrt(o*o+a*a+l*l)+Math.min(Math.max(i,Math.max(s,r)),0)-t}function bx(n=["hand"]){_t.updateMatrixWorld(!0);let e=[];yi()==="baby"?e.push({name:"head",m:Cf,sdf:o=>lh(o,[.56,.54,.49],.48)}):(e.push({name:"head",m:Rf,sdf:o=>lh(o,[.64,.54,.5],.4)}),e.push({name:"body",m:so,sdf:o=>lh(o,[.4,.3,.31],.24)}),Ih.forEach((o,a)=>{ps(o)&&e.push({name:"pod"+a,m:o,sdf:l=>l.length()-.135})}));let i=[],s=new vt,r=new b;for(let o of n){let a=he.wear[o];if(!a||!Qt.has(a))continue;let l=Qt.get(a);if(!ps(l))continue;let c=null;l.traverse(h=>{if(!h.isMesh||!h.visible||!h.geometry||!h.geometry.attributes.position)return;let d=h.geometry.attributes.position;for(let u of e){s.copy(u.m.matrixWorld).invert();for(let f=0;f<d.count;f+=2){r.fromBufferAttribute(d,f).applyMatrix4(h.matrixWorld).applyMatrix4(s);let g=u.sdf(r);g<-.004&&(!c||g<c.depth)&&(c={item:a,part:u.name,depth:+g.toFixed(3)})}}}),c&&i.push(c)}return i}function Ex(n,e=1/30){for(let t=0;t<n;t+=e)P.t+=e,Vf(e)}function gh(n,e={}){if(!n||typeof n!="object")return;let t=JSON.stringify({c:he.colour,l:he.led,f:he.face,w:he.wear});if(Va.some(s=>s.id===n.colour)&&(he.colour=n.colour),ur.some(s=>s.id===n.led)&&(he.led=n.led),yh.some(s=>s.id===n.face)&&(he.face=n.face),n.wear&&typeof n.wear=="object"){let s={...xh};for(let[r]of Ka){let o=n.wear[r];o&&(vh[r]||[]).some(a=>a.id===o)&&(s[r]=o)}he.wear=s}let i=t!==JSON.stringify({c:he.colour,l:he.led,f:he.face,w:he.wear});if(Xa(),i&&!e.quiet){if(P.bounceV+=.8,In("star",6),Be.pick(),e.slot&&setTimeout(()=>co(xx[e.slot]||"all"),60),e.slot&&he.wear[e.slot]&&he.life==="ok"&&yi()!=="baby"){let s=e.slot==="hand"&&fs[he.wear.hand]?fs[he.wear.hand].kind:null,r={drink:"sip",coin:"flip",balloon:"tug",phone:"scroll",icecream:"lick",piggy:"shake",receipt:"read"}[s];setTimeout(()=>_i(r||(e.slot==="watch"?"wrist":"admire"),!0),700)}he.wear.back==="jetpack"&&e.slot==="back"&&Be.whoosh(),e.kind==="led"&&(P.flash=1),e.kind==="face"&&(P.squint=0,P.idleFaceT=0)}}var ff={buy:()=>{Be.coin(),setTimeout(()=>Be.up(),120),In("star",18),P.bounceV+=1.4,P.spin=1,qa(3)},earn:n=>{Be.coin(),qa(Math.min(6,Math.max(1,Math.round((n&&n.points||10)/10)))),n&&n.points&&zf("+"+n.points),P.bounceV+=1,P.squint=.8},cheer:()=>{let n=he.mood;he.mood="cheer",Be.up(),In("star",12),setTimeout(()=>{he.mood==="cheer"&&(he.mood=n==="cheer"?"happy":n)},2600)},wave:()=>{P.wave=1.4,Be.giggle()},spin:()=>{P.spin=1,P.dizzy=1.4,Be.whoosh(),setTimeout(()=>Be.giggle(),500)},surprise:()=>{P.spin=1,In("star",14),Be.up(),P.bounceV+=1.3},dance:()=>_i("dance",!0),act:n=>n&&_i(n.action,!0),shake:()=>{P.bounceV+=.5,ft(300,.12,{type:"triangle",vol:.05,slide:.7})}};function _h(n){if(!(!n||typeof n!="object"))switch(n.type){case"init":typeof n.sound=="boolean"&&(Ha=n.sound),n.status&&mh(n.status,!0),gh(n.look,{quiet:!0}),n.focus&&co(n.focus);break;case"look":gh(n.look,n);break;case"status":mh(n.status||{},!!n.quiet);break;case"focus":co(n.kind||"all");break;case"fx":ff[n.name]&&ff[n.name](n);break;case"sound":Ha=!!n.on,Ha&&Be.pick();break;case"pause":if(n.on)P.paused=!0,P.pausedAt=performance.now();else if(P.paused){P.paused=!1;let e=performance.now()-(P.pausedAt||0);Ja=performance.now(),$a||($a=requestAnimationFrame(Dh)),e>8e3&&he.life==="ok"&&yi()!=="baby"&&setTimeout(()=>_i("hello",!0),400)}break;case"touch":Nf();break;case"faceThumbs":{let e=(ur.find(r=>r.id===n.led)||ur[0]).hex,t={},i=document.createElement("canvas");i.width=192,i.height=130;let s=i.getContext("2d");for(let r of yh)Ah(s,i.width,i.height,{expr:r.id,col:e,glow:.9,t:1.3}),t[r.id]=i.toDataURL("image/png");fr("faceThumbs",{led:n.led,thumbs:t});break}default:}}var Wf=n=>{let e=n&&n.data;if(typeof e=="string")try{e=JSON.parse(e)}catch{return}_h(e)};window.addEventListener("message",Wf);document.addEventListener("message",Wf);window.StashScene={handle:_h,catalogue:{SHELLS:Va,LEDS:ur,FACES:yh,SLOTS:Ka,ITEMS:vh,BABY_OK:mf,HIDES_ANTENNA:gf},drawFace:Ah,ledHex:Mh,state:he,debug:{clipReport:bx,simulate:Ex,setStatus:mh,setLookFromHost:gh,focusOn:co,built:Qt,act:ce,startAction:n=>_i(n,!0),render:()=>Ga(),ACTIONS:rl,bloom:n=>(n||(bn=null,Mn=null),!!bn),pause:n=>_h({type:"pause",on:!!n}),cam:()=>({pos:zt.position.toArray().map(n=>+n.toFixed(2)),target:Tt.target.toArray().map(n=>+n.toFixed(2)),baseDist:lo,min:Tt.minDistance}),camAt:(n="all",e=1,t=.25,i=1.4)=>{let s={handL:fi.hand,handR:mi.hand,head:yt,body:so,all:un}[n]||un;dr=0,ut.on=!1,Tt.minDistance=.05,_t.updateMatrixWorld(!0);let r=new b;s.getWorldPosition(r),n==="all"&&r.set(0,.9,0),Tt.target.copy(r),zt.position.copy(r).add(new b().setFromSpherical(new Hn(lo*e,i,t))),zt.lookAt(r),zt.updateMatrixWorld(),Ga()}}};var Sx=()=>{Xa(),Uh(),$a=requestAnimationFrame(n=>{Ja=n,Dh(n)})};Sx();fr("booted");})();
