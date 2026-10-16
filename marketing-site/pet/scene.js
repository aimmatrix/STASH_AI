/* GENERATED from stash-pet/scene.js (f36d64cbc487638b). Do not edit. */
"use strict";(()=>{var sh="160",_s={LEFT:0,MIDDLE:1,RIGHT:2,ROTATE:0,DOLLY:1,PAN:2},ys={ROTATE:0,PAN:1,DOLLY_PAN:2,DOLLY_ROTATE:3},Ep=0,lu=1,Sp=2;var Gf=1,rh=2,mi=3,ei=0,Ot=1,ft=2;var jn=0,Fi=1,_i=2,cu=3,hu=4,Tp=5,rs=100,wp=101,Ap=102,uu=103,fu=104,Rp=200,Cp=201,Pp=202,Ip=203,pc=204,mc=205,Lp=206,Dp=207,Up=208,Np=209,Op=210,Fp=211,zp=212,Bp=213,kp=214,Hp=0,Vp=1,Gp=2,ua=3,Wp=4,Xp=5,qp=6,Yp=7,Wf=0,Zp=1,Jp=2,zi=0,oh=1,ah=2,lh=3,no=4,$p=5,ch=6;var Xf=300,js=301,Qs=302,gc=303,_c=304,Wa=306,Hr=1e3,Gn=1001,yc=1002,cn=1003,du=1004;var Ll=1005;var In=1006,Kp=1007;var Vr=1008;var Bi=1009,jp=1010,Qp=1011,hh=1012,qf=1013,Ui=1014,Ni=1015,En=1016,Yf=1017,Zf=1018,ls=1020,e0=1021,Wn=1023,t0=1024,n0=1025,cs=1026,er=1027,i0=1028,Jf=1029,s0=1030,$f=1031,Kf=1033,Dl=33776,Ul=33777,Nl=33778,Ol=33779,pu=35840,mu=35841,gu=35842,_u=35843,jf=36196,yu=37492,vu=37496,xu=37808,Mu=37809,bu=37810,Eu=37811,Su=37812,Tu=37813,wu=37814,Au=37815,Ru=37816,Cu=37817,Pu=37818,Iu=37819,Lu=37820,Du=37821,Fl=36492,Uu=36494,Nu=36495,r0=36283,Ou=36284,Fu=36285,zu=36286;var fa=2300,da=2301,zl=2302,Bu=2400,ku=2401,Hu=2402;var Qf=3e3,hs=3001,o0=3200,a0=3201,ed=0,l0=1,fn="",Pt="srgb",yi="srgb-linear",uh="display-p3",Xa="display-p3-linear",pa="linear",_t="srgb",ma="rec709",ga="p3";var As=7680;var Vu=519,c0=512,h0=513,u0=514,td=515,f0=516,d0=517,p0=518,m0=519,vc=35044;var Gu="300 es",xc=1035,gi=2e3,_a=2001,ti=class{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});let i=this._listeners;i[e]===void 0&&(i[e]=[]),i[e].indexOf(t)===-1&&i[e].push(t)}hasEventListener(e,t){if(this._listeners===void 0)return!1;let i=this._listeners;return i[e]!==void 0&&i[e].indexOf(t)!==-1}removeEventListener(e,t){if(this._listeners===void 0)return;let s=this._listeners[e];if(s!==void 0){let r=s.indexOf(t);r!==-1&&s.splice(r,1)}}dispatchEvent(e){if(this._listeners===void 0)return;let i=this._listeners[e.type];if(i!==void 0){e.target=this;let s=i.slice(0);for(let r=0,o=s.length;r<o;r++)s[r].call(this,e);e.target=null}}},$t=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"],Wu=1234567,Nr=Math.PI/180,Gr=180/Math.PI;function Qn(){let n=Math.random()*4294967295|0,e=Math.random()*4294967295|0,t=Math.random()*4294967295|0,i=Math.random()*4294967295|0;return($t[n&255]+$t[n>>8&255]+$t[n>>16&255]+$t[n>>24&255]+"-"+$t[e&255]+$t[e>>8&255]+"-"+$t[e>>16&15|64]+$t[e>>24&255]+"-"+$t[t&63|128]+$t[t>>8&255]+"-"+$t[t>>16&255]+$t[t>>24&255]+$t[i&255]+$t[i>>8&255]+$t[i>>16&255]+$t[i>>24&255]).toLowerCase()}function Dt(n,e,t){return Math.max(e,Math.min(t,n))}function fh(n,e){return(n%e+e)%e}function g0(n,e,t,i,s){return i+(n-e)*(s-i)/(t-e)}function _0(n,e,t){return n!==e?(t-n)/(e-n):0}function Or(n,e,t){return(1-t)*n+t*e}function y0(n,e,t,i){return Or(n,e,1-Math.exp(-t*i))}function v0(n,e=1){return e-Math.abs(fh(n,e*2)-e)}function x0(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*(3-2*n))}function M0(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*n*(n*(n*6-15)+10))}function b0(n,e){return n+Math.floor(Math.random()*(e-n+1))}function E0(n,e){return n+Math.random()*(e-n)}function S0(n){return n*(.5-Math.random())}function T0(n){n!==void 0&&(Wu=n);let e=Wu+=1831565813;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}function w0(n){return n*Nr}function A0(n){return n*Gr}function Mc(n){return(n&n-1)===0&&n!==0}function R0(n){return Math.pow(2,Math.ceil(Math.log(n)/Math.LN2))}function ya(n){return Math.pow(2,Math.floor(Math.log(n)/Math.LN2))}function C0(n,e,t,i,s){let r=Math.cos,o=Math.sin,a=r(t/2),l=o(t/2),h=r((e+i)/2),c=o((e+i)/2),f=r((e-i)/2),u=o((e-i)/2),d=r((i-e)/2),g=o((i-e)/2);switch(s){case"XYX":n.set(a*c,l*f,l*u,a*h);break;case"YZY":n.set(l*u,a*c,l*f,a*h);break;case"ZXZ":n.set(l*f,l*u,a*c,a*h);break;case"XZX":n.set(a*c,l*g,l*d,a*h);break;case"YXY":n.set(l*d,a*c,l*g,a*h);break;case"ZYZ":n.set(l*g,l*d,a*c,a*h);break;default:console.warn("THREE.MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: "+s)}}function Kn(n,e){switch(e.constructor){case Float32Array:return n;case Uint32Array:return n/4294967295;case Uint16Array:return n/65535;case Uint8Array:return n/255;case Int32Array:return Math.max(n/2147483647,-1);case Int16Array:return Math.max(n/32767,-1);case Int8Array:return Math.max(n/127,-1);default:throw new Error("Invalid component type.")}}function mt(n,e){switch(e.constructor){case Float32Array:return n;case Uint32Array:return Math.round(n*4294967295);case Uint16Array:return Math.round(n*65535);case Uint8Array:return Math.round(n*255);case Int32Array:return Math.round(n*2147483647);case Int16Array:return Math.round(n*32767);case Int8Array:return Math.round(n*127);default:throw new Error("Invalid component type.")}}var qa={DEG2RAD:Nr,RAD2DEG:Gr,generateUUID:Qn,clamp:Dt,euclideanModulo:fh,mapLinear:g0,inverseLerp:_0,lerp:Or,damp:y0,pingpong:v0,smoothstep:x0,smootherstep:M0,randInt:b0,randFloat:E0,randFloatSpread:S0,seededRandom:T0,degToRad:w0,radToDeg:A0,isPowerOfTwo:Mc,ceilPowerOfTwo:R0,floorPowerOfTwo:ya,setQuaternionFromProperEuler:C0,normalize:mt,denormalize:Kn},Y=class n{constructor(e=0,t=0){n.prototype.isVector2=!0,this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){let t=this.x,i=this.y,s=e.elements;return this.x=s[0]*t+s[3]*i+s[6],this.y=s[1]*t+s[4]*i+s[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(Dt(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y;return t*t+i*i}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){let i=Math.cos(t),s=Math.sin(t),r=this.x-e.x,o=this.y-e.y;return this.x=r*i-o*s+e.x,this.y=r*s+o*i+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}},it=class n{constructor(e,t,i,s,r,o,a,l,h){n.prototype.isMatrix3=!0,this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,a,l,h)}set(e,t,i,s,r,o,a,l,h){let c=this.elements;return c[0]=e,c[1]=s,c[2]=a,c[3]=t,c[4]=r,c[5]=l,c[6]=i,c[7]=o,c[8]=h,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],this}extractBasis(e,t,i){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),i.setFromMatrix3Column(this,2),this}setFromMatrix4(e){let t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],a=i[3],l=i[6],h=i[1],c=i[4],f=i[7],u=i[2],d=i[5],g=i[8],_=s[0],m=s[3],p=s[6],x=s[1],y=s[4],S=s[7],P=s[2],A=s[5],R=s[8];return r[0]=o*_+a*x+l*P,r[3]=o*m+a*y+l*A,r[6]=o*p+a*S+l*R,r[1]=h*_+c*x+f*P,r[4]=h*m+c*y+f*A,r[7]=h*p+c*S+f*R,r[2]=u*_+d*x+g*P,r[5]=u*m+d*y+g*A,r[8]=u*p+d*S+g*R,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],h=e[7],c=e[8];return t*o*c-t*a*h-i*r*c+i*a*l+s*r*h-s*o*l}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],h=e[7],c=e[8],f=c*o-a*h,u=a*l-c*r,d=h*r-o*l,g=t*f+i*u+s*d;if(g===0)return this.set(0,0,0,0,0,0,0,0,0);let _=1/g;return e[0]=f*_,e[1]=(s*h-c*i)*_,e[2]=(a*i-s*o)*_,e[3]=u*_,e[4]=(c*t-s*l)*_,e[5]=(s*r-a*t)*_,e[6]=d*_,e[7]=(i*l-h*t)*_,e[8]=(o*t-i*r)*_,this}transpose(){let e,t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){let t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,i,s,r,o,a){let l=Math.cos(r),h=Math.sin(r);return this.set(i*l,i*h,-i*(l*o+h*a)+o+e,-s*h,s*l,-s*(-h*o+l*a)+a+t,0,0,1),this}scale(e,t){return this.premultiply(Bl.makeScale(e,t)),this}rotate(e){return this.premultiply(Bl.makeRotation(-e)),this}translate(e,t){return this.premultiply(Bl.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,i,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<9;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<9;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e}clone(){return new this.constructor().fromArray(this.elements)}},Bl=new it;function nd(n){for(let e=n.length-1;e>=0;--e)if(n[e]>=65535)return!0;return!1}function va(n){return document.createElementNS("http://www.w3.org/1999/xhtml",n)}function P0(){let n=va("canvas");return n.style.display="block",n}var Xu={};function Fr(n){n in Xu||(Xu[n]=!0,console.warn(n))}var qu=new it().set(.8224621,.177538,0,.0331941,.9668058,0,.0170827,.0723974,.9105199),Yu=new it().set(1.2249401,-.2249404,0,-.0420569,1.0420571,0,-.0196376,-.0786361,1.0982735),No={[yi]:{transfer:pa,primaries:ma,toReference:n=>n,fromReference:n=>n},[Pt]:{transfer:_t,primaries:ma,toReference:n=>n.convertSRGBToLinear(),fromReference:n=>n.convertLinearToSRGB()},[Xa]:{transfer:pa,primaries:ga,toReference:n=>n.applyMatrix3(Yu),fromReference:n=>n.applyMatrix3(qu)},[uh]:{transfer:_t,primaries:ga,toReference:n=>n.convertSRGBToLinear().applyMatrix3(Yu),fromReference:n=>n.applyMatrix3(qu).convertLinearToSRGB()}},I0=new Set([yi,Xa]),ut={enabled:!0,_workingColorSpace:yi,get workingColorSpace(){return this._workingColorSpace},set workingColorSpace(n){if(!I0.has(n))throw new Error(`Unsupported working color space, "${n}".`);this._workingColorSpace=n},convert:function(n,e,t){if(this.enabled===!1||e===t||!e||!t)return n;let i=No[e].toReference,s=No[t].fromReference;return s(i(n))},fromWorkingColorSpace:function(n,e){return this.convert(n,this._workingColorSpace,e)},toWorkingColorSpace:function(n,e){return this.convert(n,e,this._workingColorSpace)},getPrimaries:function(n){return No[n].primaries},getTransfer:function(n){return n===fn?pa:No[n].transfer}};function $s(n){return n<.04045?n*.0773993808:Math.pow(n*.9478672986+.0521327014,2.4)}function kl(n){return n<.0031308?n*12.92:1.055*Math.pow(n,.41666)-.055}var Rs,xa=class{static getDataURL(e){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>"u")return e.src;let t;if(e instanceof HTMLCanvasElement)t=e;else{Rs===void 0&&(Rs=va("canvas")),Rs.width=e.width,Rs.height=e.height;let i=Rs.getContext("2d");e instanceof ImageData?i.putImageData(e,0,0):i.drawImage(e,0,0,e.width,e.height),t=Rs}return t.width>2048||t.height>2048?(console.warn("THREE.ImageUtils.getDataURL: Image converted to jpg for performance reasons",e),t.toDataURL("image/jpeg",.6)):t.toDataURL("image/png")}static sRGBToLinear(e){if(typeof HTMLImageElement<"u"&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&e instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&e instanceof ImageBitmap){let t=va("canvas");t.width=e.width,t.height=e.height;let i=t.getContext("2d");i.drawImage(e,0,0,e.width,e.height);let s=i.getImageData(0,0,e.width,e.height),r=s.data;for(let o=0;o<r.length;o++)r[o]=$s(r[o]/255)*255;return i.putImageData(s,0,0),t}else if(e.data){let t=e.data.slice(0);for(let i=0;i<t.length;i++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[i]=Math.floor($s(t[i]/255)*255):t[i]=$s(t[i]);return{data:t,width:e.width,height:e.height}}else return console.warn("THREE.ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),e}},L0=0,Ma=class{constructor(e=null){this.isSource=!0,Object.defineProperty(this,"id",{value:L0++}),this.uuid=Qn(),this.data=e,this.version=0}set needsUpdate(e){e===!0&&this.version++}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];let i={uuid:this.uuid,url:""},s=this.data;if(s!==null){let r;if(Array.isArray(s)){r=[];for(let o=0,a=s.length;o<a;o++)s[o].isDataTexture?r.push(Hl(s[o].image)):r.push(Hl(s[o]))}else r=Hl(s);i.url=r}return t||(e.images[this.uuid]=i),i}};function Hl(n){return typeof HTMLImageElement<"u"&&n instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&n instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&n instanceof ImageBitmap?xa.getDataURL(n):n.data?{data:Array.from(n.data),width:n.width,height:n.height,type:n.data.constructor.name}:(console.warn("THREE.Texture: Unable to serialize Texture."),{})}var D0=0,Ln=class n extends ti{constructor(e=n.DEFAULT_IMAGE,t=n.DEFAULT_MAPPING,i=Gn,s=Gn,r=In,o=Vr,a=Wn,l=Bi,h=n.DEFAULT_ANISOTROPY,c=fn){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:D0++}),this.uuid=Qn(),this.name="",this.source=new Ma(e),this.mipmaps=[],this.mapping=t,this.channel=0,this.wrapS=i,this.wrapT=s,this.magFilter=r,this.minFilter=o,this.anisotropy=h,this.format=a,this.internalFormat=null,this.type=l,this.offset=new Y(0,0),this.repeat=new Y(1,1),this.center=new Y(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new it,this.generateMipmaps=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,typeof c=="string"?this.colorSpace=c:(Fr("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace=c===hs?Pt:fn),this.userData={},this.version=0,this.onUpdate=null,this.isRenderTargetTexture=!1,this.needsPMREMUpdate=!1}get image(){return this.source.data}set image(e=null){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];let i={metadata:{version:4.6,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(i.userData=this.userData),t||(e.textures[this.uuid]=i),i}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(e){if(this.mapping!==Xf)return e;if(e.applyMatrix3(this.matrix),e.x<0||e.x>1)switch(this.wrapS){case Hr:e.x=e.x-Math.floor(e.x);break;case Gn:e.x=e.x<0?0:1;break;case yc:Math.abs(Math.floor(e.x)%2)===1?e.x=Math.ceil(e.x)-e.x:e.x=e.x-Math.floor(e.x);break}if(e.y<0||e.y>1)switch(this.wrapT){case Hr:e.y=e.y-Math.floor(e.y);break;case Gn:e.y=e.y<0?0:1;break;case yc:Math.abs(Math.floor(e.y)%2)===1?e.y=Math.ceil(e.y)-e.y:e.y=e.y-Math.floor(e.y);break}return this.flipY&&(e.y=1-e.y),e}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}get encoding(){return Fr("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace===Pt?hs:Qf}set encoding(e){Fr("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace=e===hs?Pt:fn}};Ln.DEFAULT_IMAGE=null;Ln.DEFAULT_MAPPING=Xf;Ln.DEFAULT_ANISOTROPY=1;var Et=class n{constructor(e=0,t=0,i=0,s=1){n.prototype.isVector4=!0,this.x=e,this.y=t,this.z=i,this.w=s}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,i,s){return this.x=e,this.y=t,this.z=i,this.w=s,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w!==void 0?e.w:1,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=this.w,o=e.elements;return this.x=o[0]*t+o[4]*i+o[8]*s+o[12]*r,this.y=o[1]*t+o[5]*i+o[9]*s+o[13]*r,this.z=o[2]*t+o[6]*i+o[10]*s+o[14]*r,this.w=o[3]*t+o[7]*i+o[11]*s+o[15]*r,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){this.w=2*Math.acos(e.w);let t=Math.sqrt(1-e.w*e.w);return t<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/t,this.y=e.y/t,this.z=e.z/t),this}setAxisAngleFromRotationMatrix(e){let t,i,s,r,l=e.elements,h=l[0],c=l[4],f=l[8],u=l[1],d=l[5],g=l[9],_=l[2],m=l[6],p=l[10];if(Math.abs(c-u)<.01&&Math.abs(f-_)<.01&&Math.abs(g-m)<.01){if(Math.abs(c+u)<.1&&Math.abs(f+_)<.1&&Math.abs(g+m)<.1&&Math.abs(h+d+p-3)<.1)return this.set(1,0,0,0),this;t=Math.PI;let y=(h+1)/2,S=(d+1)/2,P=(p+1)/2,A=(c+u)/4,R=(f+_)/4,D=(g+m)/4;return y>S&&y>P?y<.01?(i=0,s=.707106781,r=.707106781):(i=Math.sqrt(y),s=A/i,r=R/i):S>P?S<.01?(i=.707106781,s=0,r=.707106781):(s=Math.sqrt(S),i=A/s,r=D/s):P<.01?(i=.707106781,s=.707106781,r=0):(r=Math.sqrt(P),i=R/r,s=D/r),this.set(i,s,r,t),this}let x=Math.sqrt((m-g)*(m-g)+(f-_)*(f-_)+(u-c)*(u-c));return Math.abs(x)<.001&&(x=1),this.x=(m-g)/x,this.y=(f-_)/x,this.z=(u-c)/x,this.w=Math.acos((h+d+p-1)/2),this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this.z=Math.max(e.z,Math.min(t.z,this.z)),this.w=Math.max(e.w,Math.min(t.w,this.w)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this.z=Math.max(e,Math.min(t,this.z)),this.w=Math.max(e,Math.min(t,this.w)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this.w=e.w+(t.w-e.w)*i,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}},bc=class extends ti{constructor(e=1,t=1,i={}){super(),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=1,this.scissor=new Et(0,0,e,t),this.scissorTest=!1,this.viewport=new Et(0,0,e,t);let s={width:e,height:t,depth:1};i.encoding!==void 0&&(Fr("THREE.WebGLRenderTarget: option.encoding has been replaced by option.colorSpace."),i.colorSpace=i.encoding===hs?Pt:fn),i=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:In,depthBuffer:!0,stencilBuffer:!1,depthTexture:null,samples:0},i),this.texture=new Ln(s,i.mapping,i.wrapS,i.wrapT,i.magFilter,i.minFilter,i.format,i.type,i.anisotropy,i.colorSpace),this.texture.isRenderTargetTexture=!0,this.texture.flipY=!1,this.texture.generateMipmaps=i.generateMipmaps,this.texture.internalFormat=i.internalFormat,this.depthBuffer=i.depthBuffer,this.stencilBuffer=i.stencilBuffer,this.depthTexture=i.depthTexture,this.samples=i.samples}setSize(e,t,i=1){(this.width!==e||this.height!==t||this.depth!==i)&&(this.width=e,this.height=t,this.depth=i,this.texture.image.width=e,this.texture.image.height=t,this.texture.image.depth=i,this.dispose()),this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.texture=e.texture.clone(),this.texture.isRenderTargetTexture=!0;let t=Object.assign({},e.texture.image);return this.texture.source=new Ma(t),this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,e.depthTexture!==null&&(this.depthTexture=e.depthTexture.clone()),this.samples=e.samples,this}dispose(){this.dispatchEvent({type:"dispose"})}},qt=class extends bc{constructor(e=1,t=1,i={}){super(e,t,i),this.isWebGLRenderTarget=!0}},ba=class extends Ln{constructor(e=null,t=1,i=1,s=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=cn,this.minFilter=cn,this.wrapR=Gn,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var Ec=class extends Ln{constructor(e=null,t=1,i=1,s=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=cn,this.minFilter=cn,this.wrapR=Gn,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var dn=class{constructor(e=0,t=0,i=0,s=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=i,this._w=s}static slerpFlat(e,t,i,s,r,o,a){let l=i[s+0],h=i[s+1],c=i[s+2],f=i[s+3],u=r[o+0],d=r[o+1],g=r[o+2],_=r[o+3];if(a===0){e[t+0]=l,e[t+1]=h,e[t+2]=c,e[t+3]=f;return}if(a===1){e[t+0]=u,e[t+1]=d,e[t+2]=g,e[t+3]=_;return}if(f!==_||l!==u||h!==d||c!==g){let m=1-a,p=l*u+h*d+c*g+f*_,x=p>=0?1:-1,y=1-p*p;if(y>Number.EPSILON){let P=Math.sqrt(y),A=Math.atan2(P,p*x);m=Math.sin(m*A)/P,a=Math.sin(a*A)/P}let S=a*x;if(l=l*m+u*S,h=h*m+d*S,c=c*m+g*S,f=f*m+_*S,m===1-a){let P=1/Math.sqrt(l*l+h*h+c*c+f*f);l*=P,h*=P,c*=P,f*=P}}e[t]=l,e[t+1]=h,e[t+2]=c,e[t+3]=f}static multiplyQuaternionsFlat(e,t,i,s,r,o){let a=i[s],l=i[s+1],h=i[s+2],c=i[s+3],f=r[o],u=r[o+1],d=r[o+2],g=r[o+3];return e[t]=a*g+c*f+l*d-h*u,e[t+1]=l*g+c*u+h*f-a*d,e[t+2]=h*g+c*d+a*u-l*f,e[t+3]=c*g-a*f-l*u-h*d,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,i,s){return this._x=e,this._y=t,this._z=i,this._w=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){let i=e._x,s=e._y,r=e._z,o=e._order,a=Math.cos,l=Math.sin,h=a(i/2),c=a(s/2),f=a(r/2),u=l(i/2),d=l(s/2),g=l(r/2);switch(o){case"XYZ":this._x=u*c*f+h*d*g,this._y=h*d*f-u*c*g,this._z=h*c*g+u*d*f,this._w=h*c*f-u*d*g;break;case"YXZ":this._x=u*c*f+h*d*g,this._y=h*d*f-u*c*g,this._z=h*c*g-u*d*f,this._w=h*c*f+u*d*g;break;case"ZXY":this._x=u*c*f-h*d*g,this._y=h*d*f+u*c*g,this._z=h*c*g+u*d*f,this._w=h*c*f-u*d*g;break;case"ZYX":this._x=u*c*f-h*d*g,this._y=h*d*f+u*c*g,this._z=h*c*g-u*d*f,this._w=h*c*f+u*d*g;break;case"YZX":this._x=u*c*f+h*d*g,this._y=h*d*f+u*c*g,this._z=h*c*g-u*d*f,this._w=h*c*f-u*d*g;break;case"XZY":this._x=u*c*f-h*d*g,this._y=h*d*f-u*c*g,this._z=h*c*g+u*d*f,this._w=h*c*f+u*d*g;break;default:console.warn("THREE.Quaternion: .setFromEuler() encountered an unknown order: "+o)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){let i=t/2,s=Math.sin(i);return this._x=e.x*s,this._y=e.y*s,this._z=e.z*s,this._w=Math.cos(i),this._onChangeCallback(),this}setFromRotationMatrix(e){let t=e.elements,i=t[0],s=t[4],r=t[8],o=t[1],a=t[5],l=t[9],h=t[2],c=t[6],f=t[10],u=i+a+f;if(u>0){let d=.5/Math.sqrt(u+1);this._w=.25/d,this._x=(c-l)*d,this._y=(r-h)*d,this._z=(o-s)*d}else if(i>a&&i>f){let d=2*Math.sqrt(1+i-a-f);this._w=(c-l)/d,this._x=.25*d,this._y=(s+o)/d,this._z=(r+h)/d}else if(a>f){let d=2*Math.sqrt(1+a-i-f);this._w=(r-h)/d,this._x=(s+o)/d,this._y=.25*d,this._z=(l+c)/d}else{let d=2*Math.sqrt(1+f-i-a);this._w=(o-s)/d,this._x=(r+h)/d,this._y=(l+c)/d,this._z=.25*d}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let i=e.dot(t)+1;return i<Number.EPSILON?(i=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=i):(this._x=0,this._y=-e.z,this._z=e.y,this._w=i)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=i),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs(Dt(this.dot(e),-1,1)))}rotateTowards(e,t){let i=this.angleTo(e);if(i===0)return this;let s=Math.min(1,t/i);return this.slerp(e,s),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x=this._x*e,this._y=this._y*e,this._z=this._z*e,this._w=this._w*e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){let i=e._x,s=e._y,r=e._z,o=e._w,a=t._x,l=t._y,h=t._z,c=t._w;return this._x=i*c+o*a+s*h-r*l,this._y=s*c+o*l+r*a-i*h,this._z=r*c+o*h+i*l-s*a,this._w=o*c-i*a-s*l-r*h,this._onChangeCallback(),this}slerp(e,t){if(t===0)return this;if(t===1)return this.copy(e);let i=this._x,s=this._y,r=this._z,o=this._w,a=o*e._w+i*e._x+s*e._y+r*e._z;if(a<0?(this._w=-e._w,this._x=-e._x,this._y=-e._y,this._z=-e._z,a=-a):this.copy(e),a>=1)return this._w=o,this._x=i,this._y=s,this._z=r,this;let l=1-a*a;if(l<=Number.EPSILON){let d=1-t;return this._w=d*o+t*this._w,this._x=d*i+t*this._x,this._y=d*s+t*this._y,this._z=d*r+t*this._z,this.normalize(),this}let h=Math.sqrt(l),c=Math.atan2(h,a),f=Math.sin((1-t)*c)/h,u=Math.sin(t*c)/h;return this._w=o*f+this._w*u,this._x=i*f+this._x*u,this._y=s*f+this._y*u,this._z=r*f+this._z*u,this._onChangeCallback(),this}slerpQuaternions(e,t,i){return this.copy(e).slerp(t,i)}random(){let e=Math.random(),t=Math.sqrt(1-e),i=Math.sqrt(e),s=2*Math.PI*Math.random(),r=2*Math.PI*Math.random();return this.set(t*Math.cos(s),i*Math.sin(r),i*Math.cos(r),t*Math.sin(s))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},M=class n{constructor(e=0,t=0,i=0){n.prototype.isVector3=!0,this.x=e,this.y=t,this.z=i}set(e,t,i){return i===void 0&&(i=this.z),this.x=e,this.y=t,this.z=i,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(Zu.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(Zu.setFromAxisAngle(e,t))}applyMatrix3(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[3]*i+r[6]*s,this.y=r[1]*t+r[4]*i+r[7]*s,this.z=r[2]*t+r[5]*i+r[8]*s,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=e.elements,o=1/(r[3]*t+r[7]*i+r[11]*s+r[15]);return this.x=(r[0]*t+r[4]*i+r[8]*s+r[12])*o,this.y=(r[1]*t+r[5]*i+r[9]*s+r[13])*o,this.z=(r[2]*t+r[6]*i+r[10]*s+r[14])*o,this}applyQuaternion(e){let t=this.x,i=this.y,s=this.z,r=e.x,o=e.y,a=e.z,l=e.w,h=2*(o*s-a*i),c=2*(a*t-r*s),f=2*(r*i-o*t);return this.x=t+l*h+o*f-a*c,this.y=i+l*c+a*h-r*f,this.z=s+l*f+r*c-o*h,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[4]*i+r[8]*s,this.y=r[1]*t+r[5]*i+r[9]*s,this.z=r[2]*t+r[6]*i+r[10]*s,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this.z=Math.max(e.z,Math.min(t.z,this.z)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this.z=Math.max(e,Math.min(t,this.z)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){let i=e.x,s=e.y,r=e.z,o=t.x,a=t.y,l=t.z;return this.x=s*l-r*a,this.y=r*o-i*l,this.z=i*a-s*o,this}projectOnVector(e){let t=e.lengthSq();if(t===0)return this.set(0,0,0);let i=e.dot(this)/t;return this.copy(e).multiplyScalar(i)}projectOnPlane(e){return Vl.copy(this).projectOnVector(e),this.sub(Vl)}reflect(e){return this.sub(Vl.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(Dt(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y,s=this.z-e.z;return t*t+i*i+s*s}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,i){let s=Math.sin(t)*e;return this.x=s*Math.sin(i),this.y=Math.cos(t)*e,this.z=s*Math.cos(i),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,i){return this.x=e*Math.sin(t),this.y=i,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){let t=this.setFromMatrixColumn(e,0).length(),i=this.setFromMatrixColumn(e,1).length(),s=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=i,this.z=s,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let e=(Math.random()-.5)*2,t=Math.random()*Math.PI*2,i=Math.sqrt(1-e**2);return this.x=i*Math.cos(t),this.y=i*Math.sin(t),this.z=e,this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}},Vl=new M,Zu=new dn,vi=class{constructor(e=new M(1/0,1/0,1/0),t=new M(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t+=3)this.expandByPoint(kn.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,i=e.count;t<i;t++)this.expandByPoint(kn.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){let i=kn.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(i),this.max.copy(e).add(i),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);let i=e.geometry;if(i!==void 0){let r=i.getAttribute("position");if(t===!0&&r!==void 0&&e.isInstancedMesh!==!0)for(let o=0,a=r.count;o<a;o++)e.isMesh===!0?e.getVertexPosition(o,kn):kn.fromBufferAttribute(r,o),kn.applyMatrix4(e.matrixWorld),this.expandByPoint(kn);else e.boundingBox!==void 0?(e.boundingBox===null&&e.computeBoundingBox(),Oo.copy(e.boundingBox)):(i.boundingBox===null&&i.computeBoundingBox(),Oo.copy(i.boundingBox)),Oo.applyMatrix4(e.matrixWorld),this.union(Oo)}let s=e.children;for(let r=0,o=s.length;r<o;r++)this.expandByObject(s[r],t);return this}containsPoint(e){return!(e.x<this.min.x||e.x>this.max.x||e.y<this.min.y||e.y>this.max.y||e.z<this.min.z||e.z>this.max.z)}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return!(e.max.x<this.min.x||e.min.x>this.max.x||e.max.y<this.min.y||e.min.y>this.max.y||e.max.z<this.min.z||e.min.z>this.max.z)}intersectsSphere(e){return this.clampPoint(e.center,kn),kn.distanceToSquared(e.center)<=e.radius*e.radius}intersectsPlane(e){let t,i;return e.normal.x>0?(t=e.normal.x*this.min.x,i=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,i=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,i+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,i+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,i+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,i+=e.normal.z*this.min.z),t<=-e.constant&&i>=-e.constant}intersectsTriangle(e){if(this.isEmpty())return!1;this.getCenter(Ar),Fo.subVectors(this.max,Ar),Cs.subVectors(e.a,Ar),Ps.subVectors(e.b,Ar),Is.subVectors(e.c,Ar),Ci.subVectors(Ps,Cs),Pi.subVectors(Is,Ps),es.subVectors(Cs,Is);let t=[0,-Ci.z,Ci.y,0,-Pi.z,Pi.y,0,-es.z,es.y,Ci.z,0,-Ci.x,Pi.z,0,-Pi.x,es.z,0,-es.x,-Ci.y,Ci.x,0,-Pi.y,Pi.x,0,-es.y,es.x,0];return!Gl(t,Cs,Ps,Is,Fo)||(t=[1,0,0,0,1,0,0,0,1],!Gl(t,Cs,Ps,Is,Fo))?!1:(zo.crossVectors(Ci,Pi),t=[zo.x,zo.y,zo.z],Gl(t,Cs,Ps,Is,Fo))}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,kn).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize(kn).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()?this:(hi[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),hi[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),hi[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),hi[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),hi[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),hi[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),hi[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),hi[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(hi),this)}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}},hi=[new M,new M,new M,new M,new M,new M,new M,new M],kn=new M,Oo=new vi,Cs=new M,Ps=new M,Is=new M,Ci=new M,Pi=new M,es=new M,Ar=new M,Fo=new M,zo=new M,ts=new M;function Gl(n,e,t,i,s){for(let r=0,o=n.length-3;r<=o;r+=3){ts.fromArray(n,r);let a=s.x*Math.abs(ts.x)+s.y*Math.abs(ts.y)+s.z*Math.abs(ts.z),l=e.dot(ts),h=t.dot(ts),c=i.dot(ts);if(Math.max(-Math.max(l,h,c),Math.min(l,h,c))>a)return!1}return!0}var U0=new vi,Rr=new M,Wl=new M,tr=class{constructor(e=new M,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){let i=this.center;t!==void 0?i.copy(t):U0.setFromPoints(e).getCenter(i);let s=0;for(let r=0,o=e.length;r<o;r++)s=Math.max(s,i.distanceToSquared(e[r]));return this.radius=Math.sqrt(s),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){let t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){let i=this.center.distanceToSquared(e);return t.copy(e),i>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius=this.radius*e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;Rr.subVectors(e,this.center);let t=Rr.lengthSq();if(t>this.radius*this.radius){let i=Math.sqrt(t),s=(i-this.radius)*.5;this.center.addScaledVector(Rr,s/i),this.radius+=s}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(Wl.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint(Rr.copy(e.center).add(Wl)),this.expandByPoint(Rr.copy(e.center).sub(Wl))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}},ui=new M,Xl=new M,Bo=new M,Ii=new M,ql=new M,ko=new M,Yl=new M,us=class{constructor(e=new M,t=new M(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,ui)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);let i=t.dot(this.direction);return i<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,i)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){let t=ui.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):(ui.copy(this.origin).addScaledVector(this.direction,t),ui.distanceToSquared(e))}distanceSqToSegment(e,t,i,s){Xl.copy(e).add(t).multiplyScalar(.5),Bo.copy(t).sub(e).normalize(),Ii.copy(this.origin).sub(Xl);let r=e.distanceTo(t)*.5,o=-this.direction.dot(Bo),a=Ii.dot(this.direction),l=-Ii.dot(Bo),h=Ii.lengthSq(),c=Math.abs(1-o*o),f,u,d,g;if(c>0)if(f=o*l-a,u=o*a-l,g=r*c,f>=0)if(u>=-g)if(u<=g){let _=1/c;f*=_,u*=_,d=f*(f+o*u+2*a)+u*(o*f+u+2*l)+h}else u=r,f=Math.max(0,-(o*u+a)),d=-f*f+u*(u+2*l)+h;else u=-r,f=Math.max(0,-(o*u+a)),d=-f*f+u*(u+2*l)+h;else u<=-g?(f=Math.max(0,-(-o*r+a)),u=f>0?-r:Math.min(Math.max(-r,-l),r),d=-f*f+u*(u+2*l)+h):u<=g?(f=0,u=Math.min(Math.max(-r,-l),r),d=u*(u+2*l)+h):(f=Math.max(0,-(o*r+a)),u=f>0?r:Math.min(Math.max(-r,-l),r),d=-f*f+u*(u+2*l)+h);else u=o>0?-r:r,f=Math.max(0,-(o*u+a)),d=-f*f+u*(u+2*l)+h;return i&&i.copy(this.origin).addScaledVector(this.direction,f),s&&s.copy(Xl).addScaledVector(Bo,u),d}intersectSphere(e,t){ui.subVectors(e.center,this.origin);let i=ui.dot(this.direction),s=ui.dot(ui)-i*i,r=e.radius*e.radius;if(s>r)return null;let o=Math.sqrt(r-s),a=i-o,l=i+o;return l<0?null:a<0?this.at(l,t):this.at(a,t)}intersectsSphere(e){return this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){let t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;let i=-(this.origin.dot(e.normal)+e.constant)/t;return i>=0?i:null}intersectPlane(e,t){let i=this.distanceToPlane(e);return i===null?null:this.at(i,t)}intersectsPlane(e){let t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let i,s,r,o,a,l,h=1/this.direction.x,c=1/this.direction.y,f=1/this.direction.z,u=this.origin;return h>=0?(i=(e.min.x-u.x)*h,s=(e.max.x-u.x)*h):(i=(e.max.x-u.x)*h,s=(e.min.x-u.x)*h),c>=0?(r=(e.min.y-u.y)*c,o=(e.max.y-u.y)*c):(r=(e.max.y-u.y)*c,o=(e.min.y-u.y)*c),i>o||r>s||((r>i||isNaN(i))&&(i=r),(o<s||isNaN(s))&&(s=o),f>=0?(a=(e.min.z-u.z)*f,l=(e.max.z-u.z)*f):(a=(e.max.z-u.z)*f,l=(e.min.z-u.z)*f),i>l||a>s)||((a>i||i!==i)&&(i=a),(l<s||s!==s)&&(s=l),s<0)?null:this.at(i>=0?i:s,t)}intersectsBox(e){return this.intersectBox(e,ui)!==null}intersectTriangle(e,t,i,s,r){ql.subVectors(t,e),ko.subVectors(i,e),Yl.crossVectors(ql,ko);let o=this.direction.dot(Yl),a;if(o>0){if(s)return null;a=1}else if(o<0)a=-1,o=-o;else return null;Ii.subVectors(this.origin,e);let l=a*this.direction.dot(ko.crossVectors(Ii,ko));if(l<0)return null;let h=a*this.direction.dot(ql.cross(Ii));if(h<0||l+h>o)return null;let c=-a*Ii.dot(Yl);return c<0?null:this.at(c/o,r)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},xt=class n{constructor(e,t,i,s,r,o,a,l,h,c,f,u,d,g,_,m){n.prototype.isMatrix4=!0,this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,a,l,h,c,f,u,d,g,_,m)}set(e,t,i,s,r,o,a,l,h,c,f,u,d,g,_,m){let p=this.elements;return p[0]=e,p[4]=t,p[8]=i,p[12]=s,p[1]=r,p[5]=o,p[9]=a,p[13]=l,p[2]=h,p[6]=c,p[10]=f,p[14]=u,p[3]=d,p[7]=g,p[11]=_,p[15]=m,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new n().fromArray(this.elements)}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],t[9]=i[9],t[10]=i[10],t[11]=i[11],t[12]=i[12],t[13]=i[13],t[14]=i[14],t[15]=i[15],this}copyPosition(e){let t=this.elements,i=e.elements;return t[12]=i[12],t[13]=i[13],t[14]=i[14],this}setFromMatrix3(e){let t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,i){return e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),i.setFromMatrixColumn(this,2),this}makeBasis(e,t,i){return this.set(e.x,t.x,i.x,0,e.y,t.y,i.y,0,e.z,t.z,i.z,0,0,0,0,1),this}extractRotation(e){let t=this.elements,i=e.elements,s=1/Ls.setFromMatrixColumn(e,0).length(),r=1/Ls.setFromMatrixColumn(e,1).length(),o=1/Ls.setFromMatrixColumn(e,2).length();return t[0]=i[0]*s,t[1]=i[1]*s,t[2]=i[2]*s,t[3]=0,t[4]=i[4]*r,t[5]=i[5]*r,t[6]=i[6]*r,t[7]=0,t[8]=i[8]*o,t[9]=i[9]*o,t[10]=i[10]*o,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){let t=this.elements,i=e.x,s=e.y,r=e.z,o=Math.cos(i),a=Math.sin(i),l=Math.cos(s),h=Math.sin(s),c=Math.cos(r),f=Math.sin(r);if(e.order==="XYZ"){let u=o*c,d=o*f,g=a*c,_=a*f;t[0]=l*c,t[4]=-l*f,t[8]=h,t[1]=d+g*h,t[5]=u-_*h,t[9]=-a*l,t[2]=_-u*h,t[6]=g+d*h,t[10]=o*l}else if(e.order==="YXZ"){let u=l*c,d=l*f,g=h*c,_=h*f;t[0]=u+_*a,t[4]=g*a-d,t[8]=o*h,t[1]=o*f,t[5]=o*c,t[9]=-a,t[2]=d*a-g,t[6]=_+u*a,t[10]=o*l}else if(e.order==="ZXY"){let u=l*c,d=l*f,g=h*c,_=h*f;t[0]=u-_*a,t[4]=-o*f,t[8]=g+d*a,t[1]=d+g*a,t[5]=o*c,t[9]=_-u*a,t[2]=-o*h,t[6]=a,t[10]=o*l}else if(e.order==="ZYX"){let u=o*c,d=o*f,g=a*c,_=a*f;t[0]=l*c,t[4]=g*h-d,t[8]=u*h+_,t[1]=l*f,t[5]=_*h+u,t[9]=d*h-g,t[2]=-h,t[6]=a*l,t[10]=o*l}else if(e.order==="YZX"){let u=o*l,d=o*h,g=a*l,_=a*h;t[0]=l*c,t[4]=_-u*f,t[8]=g*f+d,t[1]=f,t[5]=o*c,t[9]=-a*c,t[2]=-h*c,t[6]=d*f+g,t[10]=u-_*f}else if(e.order==="XZY"){let u=o*l,d=o*h,g=a*l,_=a*h;t[0]=l*c,t[4]=-f,t[8]=h*c,t[1]=u*f+_,t[5]=o*c,t[9]=d*f-g,t[2]=g*f-d,t[6]=a*c,t[10]=_*f+u}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(N0,e,O0)}lookAt(e,t,i){let s=this.elements;return xn.subVectors(e,t),xn.lengthSq()===0&&(xn.z=1),xn.normalize(),Li.crossVectors(i,xn),Li.lengthSq()===0&&(Math.abs(i.z)===1?xn.x+=1e-4:xn.z+=1e-4,xn.normalize(),Li.crossVectors(i,xn)),Li.normalize(),Ho.crossVectors(xn,Li),s[0]=Li.x,s[4]=Ho.x,s[8]=xn.x,s[1]=Li.y,s[5]=Ho.y,s[9]=xn.y,s[2]=Li.z,s[6]=Ho.z,s[10]=xn.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],a=i[4],l=i[8],h=i[12],c=i[1],f=i[5],u=i[9],d=i[13],g=i[2],_=i[6],m=i[10],p=i[14],x=i[3],y=i[7],S=i[11],P=i[15],A=s[0],R=s[4],D=s[8],v=s[12],b=s[1],L=s[5],z=s[9],J=s[13],N=s[2],B=s[6],W=s[10],Q=s[14],j=s[3],Z=s[7],re=s[11],ae=s[15];return r[0]=o*A+a*b+l*N+h*j,r[4]=o*R+a*L+l*B+h*Z,r[8]=o*D+a*z+l*W+h*re,r[12]=o*v+a*J+l*Q+h*ae,r[1]=c*A+f*b+u*N+d*j,r[5]=c*R+f*L+u*B+d*Z,r[9]=c*D+f*z+u*W+d*re,r[13]=c*v+f*J+u*Q+d*ae,r[2]=g*A+_*b+m*N+p*j,r[6]=g*R+_*L+m*B+p*Z,r[10]=g*D+_*z+m*W+p*re,r[14]=g*v+_*J+m*Q+p*ae,r[3]=x*A+y*b+S*N+P*j,r[7]=x*R+y*L+S*B+P*Z,r[11]=x*D+y*z+S*W+P*re,r[15]=x*v+y*J+S*Q+P*ae,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[4],s=e[8],r=e[12],o=e[1],a=e[5],l=e[9],h=e[13],c=e[2],f=e[6],u=e[10],d=e[14],g=e[3],_=e[7],m=e[11],p=e[15];return g*(+r*l*f-s*h*f-r*a*u+i*h*u+s*a*d-i*l*d)+_*(+t*l*d-t*h*u+r*o*u-s*o*d+s*h*c-r*l*c)+m*(+t*h*f-t*a*d-r*o*f+i*o*d+r*a*c-i*h*c)+p*(-s*a*c-t*l*f+t*a*u+s*o*f-i*o*u+i*l*c)}transpose(){let e=this.elements,t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,i){let s=this.elements;return e.isVector3?(s[12]=e.x,s[13]=e.y,s[14]=e.z):(s[12]=e,s[13]=t,s[14]=i),this}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],h=e[7],c=e[8],f=e[9],u=e[10],d=e[11],g=e[12],_=e[13],m=e[14],p=e[15],x=f*m*h-_*u*h+_*l*d-a*m*d-f*l*p+a*u*p,y=g*u*h-c*m*h-g*l*d+o*m*d+c*l*p-o*u*p,S=c*_*h-g*f*h+g*a*d-o*_*d-c*a*p+o*f*p,P=g*f*l-c*_*l-g*a*u+o*_*u+c*a*m-o*f*m,A=t*x+i*y+s*S+r*P;if(A===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let R=1/A;return e[0]=x*R,e[1]=(_*u*r-f*m*r-_*s*d+i*m*d+f*s*p-i*u*p)*R,e[2]=(a*m*r-_*l*r+_*s*h-i*m*h-a*s*p+i*l*p)*R,e[3]=(f*l*r-a*u*r-f*s*h+i*u*h+a*s*d-i*l*d)*R,e[4]=y*R,e[5]=(c*m*r-g*u*r+g*s*d-t*m*d-c*s*p+t*u*p)*R,e[6]=(g*l*r-o*m*r-g*s*h+t*m*h+o*s*p-t*l*p)*R,e[7]=(o*u*r-c*l*r+c*s*h-t*u*h-o*s*d+t*l*d)*R,e[8]=S*R,e[9]=(g*f*r-c*_*r-g*i*d+t*_*d+c*i*p-t*f*p)*R,e[10]=(o*_*r-g*a*r+g*i*h-t*_*h-o*i*p+t*a*p)*R,e[11]=(c*a*r-o*f*r-c*i*h+t*f*h+o*i*d-t*a*d)*R,e[12]=P*R,e[13]=(c*_*s-g*f*s+g*i*u-t*_*u-c*i*m+t*f*m)*R,e[14]=(g*a*s-o*_*s-g*i*l+t*_*l+o*i*m-t*a*m)*R,e[15]=(o*f*s-c*a*s+c*i*l-t*f*l-o*i*u+t*a*u)*R,this}scale(e){let t=this.elements,i=e.x,s=e.y,r=e.z;return t[0]*=i,t[4]*=s,t[8]*=r,t[1]*=i,t[5]*=s,t[9]*=r,t[2]*=i,t[6]*=s,t[10]*=r,t[3]*=i,t[7]*=s,t[11]*=r,this}getMaxScaleOnAxis(){let e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],i=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],s=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,i,s))}makeTranslation(e,t,i){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,i,0,0,0,1),this}makeRotationX(e){let t=Math.cos(e),i=Math.sin(e);return this.set(1,0,0,0,0,t,-i,0,0,i,t,0,0,0,0,1),this}makeRotationY(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,0,i,0,0,1,0,0,-i,0,t,0,0,0,0,1),this}makeRotationZ(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,0,i,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){let i=Math.cos(t),s=Math.sin(t),r=1-i,o=e.x,a=e.y,l=e.z,h=r*o,c=r*a;return this.set(h*o+i,h*a-s*l,h*l+s*a,0,h*a+s*l,c*a+i,c*l-s*o,0,h*l-s*a,c*l+s*o,r*l*l+i,0,0,0,0,1),this}makeScale(e,t,i){return this.set(e,0,0,0,0,t,0,0,0,0,i,0,0,0,0,1),this}makeShear(e,t,i,s,r,o){return this.set(1,i,r,0,e,1,o,0,t,s,1,0,0,0,0,1),this}compose(e,t,i){let s=this.elements,r=t._x,o=t._y,a=t._z,l=t._w,h=r+r,c=o+o,f=a+a,u=r*h,d=r*c,g=r*f,_=o*c,m=o*f,p=a*f,x=l*h,y=l*c,S=l*f,P=i.x,A=i.y,R=i.z;return s[0]=(1-(_+p))*P,s[1]=(d+S)*P,s[2]=(g-y)*P,s[3]=0,s[4]=(d-S)*A,s[5]=(1-(u+p))*A,s[6]=(m+x)*A,s[7]=0,s[8]=(g+y)*R,s[9]=(m-x)*R,s[10]=(1-(u+_))*R,s[11]=0,s[12]=e.x,s[13]=e.y,s[14]=e.z,s[15]=1,this}decompose(e,t,i){let s=this.elements,r=Ls.set(s[0],s[1],s[2]).length(),o=Ls.set(s[4],s[5],s[6]).length(),a=Ls.set(s[8],s[9],s[10]).length();this.determinant()<0&&(r=-r),e.x=s[12],e.y=s[13],e.z=s[14],Hn.copy(this);let h=1/r,c=1/o,f=1/a;return Hn.elements[0]*=h,Hn.elements[1]*=h,Hn.elements[2]*=h,Hn.elements[4]*=c,Hn.elements[5]*=c,Hn.elements[6]*=c,Hn.elements[8]*=f,Hn.elements[9]*=f,Hn.elements[10]*=f,t.setFromRotationMatrix(Hn),i.x=r,i.y=o,i.z=a,this}makePerspective(e,t,i,s,r,o,a=gi){let l=this.elements,h=2*r/(t-e),c=2*r/(i-s),f=(t+e)/(t-e),u=(i+s)/(i-s),d,g;if(a===gi)d=-(o+r)/(o-r),g=-2*o*r/(o-r);else if(a===_a)d=-o/(o-r),g=-o*r/(o-r);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+a);return l[0]=h,l[4]=0,l[8]=f,l[12]=0,l[1]=0,l[5]=c,l[9]=u,l[13]=0,l[2]=0,l[6]=0,l[10]=d,l[14]=g,l[3]=0,l[7]=0,l[11]=-1,l[15]=0,this}makeOrthographic(e,t,i,s,r,o,a=gi){let l=this.elements,h=1/(t-e),c=1/(i-s),f=1/(o-r),u=(t+e)*h,d=(i+s)*c,g,_;if(a===gi)g=(o+r)*f,_=-2*f;else if(a===_a)g=r*f,_=-1*f;else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+a);return l[0]=2*h,l[4]=0,l[8]=0,l[12]=-u,l[1]=0,l[5]=2*c,l[9]=0,l[13]=-d,l[2]=0,l[6]=0,l[10]=_,l[14]=-g,l[3]=0,l[7]=0,l[11]=0,l[15]=1,this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<16;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<16;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e[t+9]=i[9],e[t+10]=i[10],e[t+11]=i[11],e[t+12]=i[12],e[t+13]=i[13],e[t+14]=i[14],e[t+15]=i[15],e}},Ls=new M,Hn=new xt,N0=new M(0,0,0),O0=new M(1,1,1),Li=new M,Ho=new M,xn=new M,Ju=new xt,$u=new dn,Ea=class n{constructor(e=0,t=0,i=0,s=n.DEFAULT_ORDER){this.isEuler=!0,this._x=e,this._y=t,this._z=i,this._order=s}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,i,s=this._order){return this._x=e,this._y=t,this._z=i,this._order=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,i=!0){let s=e.elements,r=s[0],o=s[4],a=s[8],l=s[1],h=s[5],c=s[9],f=s[2],u=s[6],d=s[10];switch(t){case"XYZ":this._y=Math.asin(Dt(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(-c,d),this._z=Math.atan2(-o,r)):(this._x=Math.atan2(u,h),this._z=0);break;case"YXZ":this._x=Math.asin(-Dt(c,-1,1)),Math.abs(c)<.9999999?(this._y=Math.atan2(a,d),this._z=Math.atan2(l,h)):(this._y=Math.atan2(-f,r),this._z=0);break;case"ZXY":this._x=Math.asin(Dt(u,-1,1)),Math.abs(u)<.9999999?(this._y=Math.atan2(-f,d),this._z=Math.atan2(-o,h)):(this._y=0,this._z=Math.atan2(l,r));break;case"ZYX":this._y=Math.asin(-Dt(f,-1,1)),Math.abs(f)<.9999999?(this._x=Math.atan2(u,d),this._z=Math.atan2(l,r)):(this._x=0,this._z=Math.atan2(-o,h));break;case"YZX":this._z=Math.asin(Dt(l,-1,1)),Math.abs(l)<.9999999?(this._x=Math.atan2(-c,h),this._y=Math.atan2(-f,r)):(this._x=0,this._y=Math.atan2(a,d));break;case"XZY":this._z=Math.asin(-Dt(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(u,h),this._y=Math.atan2(a,r)):(this._x=Math.atan2(-c,d),this._y=0);break;default:console.warn("THREE.Euler: .setFromRotationMatrix() encountered an unknown order: "+t)}return this._order=t,i===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,i){return Ju.makeRotationFromQuaternion(e),this.setFromRotationMatrix(Ju,t,i)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return $u.setFromEuler(this),this.setFromQuaternion($u,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};Ea.DEFAULT_ORDER="XYZ";var Wr=class{constructor(){this.mask=1}set(e){this.mask=(1<<e|0)>>>0}enable(e){this.mask|=1<<e|0}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e|0}disable(e){this.mask&=~(1<<e|0)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return(this.mask&(1<<e|0))!==0}},F0=0,Ku=new M,Ds=new dn,fi=new xt,Vo=new M,Cr=new M,z0=new M,B0=new dn,ju=new M(1,0,0),Qu=new M(0,1,0),ef=new M(0,0,1),k0={type:"added"},H0={type:"removed"},Yt=class n extends ti{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:F0++}),this.uuid=Qn(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=n.DEFAULT_UP.clone();let e=new M,t=new Ea,i=new dn,s=new M(1,1,1);function r(){i.setFromEuler(t,!1)}function o(){t.setFromQuaternion(i,void 0,!1)}t._onChange(r),i._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:e},rotation:{configurable:!0,enumerable:!0,value:t},quaternion:{configurable:!0,enumerable:!0,value:i},scale:{configurable:!0,enumerable:!0,value:s},modelViewMatrix:{value:new xt},normalMatrix:{value:new it}}),this.matrix=new xt,this.matrixWorld=new xt,this.matrixAutoUpdate=n.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=n.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new Wr,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.userData={}}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return Ds.setFromAxisAngle(e,t),this.quaternion.multiply(Ds),this}rotateOnWorldAxis(e,t){return Ds.setFromAxisAngle(e,t),this.quaternion.premultiply(Ds),this}rotateX(e){return this.rotateOnAxis(ju,e)}rotateY(e){return this.rotateOnAxis(Qu,e)}rotateZ(e){return this.rotateOnAxis(ef,e)}translateOnAxis(e,t){return Ku.copy(e).applyQuaternion(this.quaternion),this.position.add(Ku.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis(ju,e)}translateY(e){return this.translateOnAxis(Qu,e)}translateZ(e){return this.translateOnAxis(ef,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(fi.copy(this.matrixWorld).invert())}lookAt(e,t,i){e.isVector3?Vo.copy(e):Vo.set(e,t,i);let s=this.parent;this.updateWorldMatrix(!0,!1),Cr.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?fi.lookAt(Cr,Vo,this.up):fi.lookAt(Vo,Cr,this.up),this.quaternion.setFromRotationMatrix(fi),s&&(fi.extractRotation(s.matrixWorld),Ds.setFromRotationMatrix(fi),this.quaternion.premultiply(Ds.invert()))}add(e){if(arguments.length>1){for(let t=0;t<arguments.length;t++)this.add(arguments[t]);return this}return e===this?(console.error("THREE.Object3D.add: object can't be added as a child of itself.",e),this):(e&&e.isObject3D?(e.parent!==null&&e.parent.remove(e),e.parent=this,this.children.push(e),e.dispatchEvent(k0)):console.error("THREE.Object3D.add: object not an instance of THREE.Object3D.",e),this)}remove(e){if(arguments.length>1){for(let i=0;i<arguments.length;i++)this.remove(arguments[i]);return this}let t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(H0)),this}removeFromParent(){let e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),fi.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),fi.multiply(e.parent.matrixWorld)),e.applyMatrix4(fi),this.add(e),e.updateWorldMatrix(!1,!0),this}getObjectById(e){return this.getObjectByProperty("id",e)}getObjectByName(e){return this.getObjectByProperty("name",e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let i=0,s=this.children.length;i<s;i++){let o=this.children[i].getObjectByProperty(e,t);if(o!==void 0)return o}}getObjectsByProperty(e,t,i=[]){this[e]===t&&i.push(this);let s=this.children;for(let r=0,o=s.length;r<o;r++)s[r].getObjectsByProperty(e,t,i);return i}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(Cr,e,z0),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(Cr,B0,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);let t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}traverse(e){e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverseVisible(e)}traverseAncestors(e){let t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale),this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix),this.matrixWorldNeedsUpdate=!1,e=!0);let t=this.children;for(let i=0,s=t.length;i<s;i++){let r=t[i];(r.matrixWorldAutoUpdate===!0||e===!0)&&r.updateMatrixWorld(e)}}updateWorldMatrix(e,t){let i=this.parent;if(e===!0&&i!==null&&i.matrixWorldAutoUpdate===!0&&i.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix),t===!0){let s=this.children;for(let r=0,o=s.length;r<o;r++){let a=s[r];a.matrixWorldAutoUpdate===!0&&a.updateWorldMatrix(!1,!0)}}}toJSON(e){let t=e===void 0||typeof e=="string",i={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},i.metadata={version:4.6,type:"Object",generator:"Object3D.toJSON"});let s={};s.uuid=this.uuid,s.type=this.type,this.name!==""&&(s.name=this.name),this.castShadow===!0&&(s.castShadow=!0),this.receiveShadow===!0&&(s.receiveShadow=!0),this.visible===!1&&(s.visible=!1),this.frustumCulled===!1&&(s.frustumCulled=!1),this.renderOrder!==0&&(s.renderOrder=this.renderOrder),Object.keys(this.userData).length>0&&(s.userData=this.userData),s.layers=this.layers.mask,s.matrix=this.matrix.toArray(),s.up=this.up.toArray(),this.matrixAutoUpdate===!1&&(s.matrixAutoUpdate=!1),this.isInstancedMesh&&(s.type="InstancedMesh",s.count=this.count,s.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(s.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(s.type="BatchedMesh",s.perObjectFrustumCulled=this.perObjectFrustumCulled,s.sortObjects=this.sortObjects,s.drawRanges=this._drawRanges,s.reservedRanges=this._reservedRanges,s.visibility=this._visibility,s.active=this._active,s.bounds=this._bounds.map(a=>({boxInitialized:a.boxInitialized,boxMin:a.box.min.toArray(),boxMax:a.box.max.toArray(),sphereInitialized:a.sphereInitialized,sphereRadius:a.sphere.radius,sphereCenter:a.sphere.center.toArray()})),s.maxGeometryCount=this._maxGeometryCount,s.maxVertexCount=this._maxVertexCount,s.maxIndexCount=this._maxIndexCount,s.geometryInitialized=this._geometryInitialized,s.geometryCount=this._geometryCount,s.matricesTexture=this._matricesTexture.toJSON(e),this.boundingSphere!==null&&(s.boundingSphere={center:s.boundingSphere.center.toArray(),radius:s.boundingSphere.radius}),this.boundingBox!==null&&(s.boundingBox={min:s.boundingBox.min.toArray(),max:s.boundingBox.max.toArray()}));function r(a,l){return a[l.uuid]===void 0&&(a[l.uuid]=l.toJSON(e)),l.uuid}if(this.isScene)this.background&&(this.background.isColor?s.background=this.background.toJSON():this.background.isTexture&&(s.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(s.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){s.geometry=r(e.geometries,this.geometry);let a=this.geometry.parameters;if(a!==void 0&&a.shapes!==void 0){let l=a.shapes;if(Array.isArray(l))for(let h=0,c=l.length;h<c;h++){let f=l[h];r(e.shapes,f)}else r(e.shapes,l)}}if(this.isSkinnedMesh&&(s.bindMode=this.bindMode,s.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(r(e.skeletons,this.skeleton),s.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){let a=[];for(let l=0,h=this.material.length;l<h;l++)a.push(r(e.materials,this.material[l]));s.material=a}else s.material=r(e.materials,this.material);if(this.children.length>0){s.children=[];for(let a=0;a<this.children.length;a++)s.children.push(this.children[a].toJSON(e).object)}if(this.animations.length>0){s.animations=[];for(let a=0;a<this.animations.length;a++){let l=this.animations[a];s.animations.push(r(e.animations,l))}}if(t){let a=o(e.geometries),l=o(e.materials),h=o(e.textures),c=o(e.images),f=o(e.shapes),u=o(e.skeletons),d=o(e.animations),g=o(e.nodes);a.length>0&&(i.geometries=a),l.length>0&&(i.materials=l),h.length>0&&(i.textures=h),c.length>0&&(i.images=c),f.length>0&&(i.shapes=f),u.length>0&&(i.skeletons=u),d.length>0&&(i.animations=d),g.length>0&&(i.nodes=g)}return i.object=s,i;function o(a){let l=[];for(let h in a){let c=a[h];delete c.metadata,l.push(c)}return l}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let i=0;i<e.children.length;i++){let s=e.children[i];this.add(s.clone())}return this}};Yt.DEFAULT_UP=new M(0,1,0);Yt.DEFAULT_MATRIX_AUTO_UPDATE=!0;Yt.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;var Vn=new M,di=new M,Zl=new M,pi=new M,Us=new M,Ns=new M,tf=new M,Jl=new M,$l=new M,Kl=new M,Go=!1,as=class n{constructor(e=new M,t=new M,i=new M){this.a=e,this.b=t,this.c=i}static getNormal(e,t,i,s){s.subVectors(i,t),Vn.subVectors(e,t),s.cross(Vn);let r=s.lengthSq();return r>0?s.multiplyScalar(1/Math.sqrt(r)):s.set(0,0,0)}static getBarycoord(e,t,i,s,r){Vn.subVectors(s,t),di.subVectors(i,t),Zl.subVectors(e,t);let o=Vn.dot(Vn),a=Vn.dot(di),l=Vn.dot(Zl),h=di.dot(di),c=di.dot(Zl),f=o*h-a*a;if(f===0)return r.set(0,0,0),null;let u=1/f,d=(h*l-a*c)*u,g=(o*c-a*l)*u;return r.set(1-d-g,g,d)}static containsPoint(e,t,i,s){return this.getBarycoord(e,t,i,s,pi)===null?!1:pi.x>=0&&pi.y>=0&&pi.x+pi.y<=1}static getUV(e,t,i,s,r,o,a,l){return Go===!1&&(console.warn("THREE.Triangle.getUV() has been renamed to THREE.Triangle.getInterpolation()."),Go=!0),this.getInterpolation(e,t,i,s,r,o,a,l)}static getInterpolation(e,t,i,s,r,o,a,l){return this.getBarycoord(e,t,i,s,pi)===null?(l.x=0,l.y=0,"z"in l&&(l.z=0),"w"in l&&(l.w=0),null):(l.setScalar(0),l.addScaledVector(r,pi.x),l.addScaledVector(o,pi.y),l.addScaledVector(a,pi.z),l)}static isFrontFacing(e,t,i,s){return Vn.subVectors(i,t),di.subVectors(e,t),Vn.cross(di).dot(s)<0}set(e,t,i){return this.a.copy(e),this.b.copy(t),this.c.copy(i),this}setFromPointsAndIndices(e,t,i,s){return this.a.copy(e[t]),this.b.copy(e[i]),this.c.copy(e[s]),this}setFromAttributeAndIndices(e,t,i,s){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,i),this.c.fromBufferAttribute(e,s),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return Vn.subVectors(this.c,this.b),di.subVectors(this.a,this.b),Vn.cross(di).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(e){return n.getNormal(this.a,this.b,this.c,e)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(e,t){return n.getBarycoord(e,this.a,this.b,this.c,t)}getUV(e,t,i,s,r){return Go===!1&&(console.warn("THREE.Triangle.getUV() has been renamed to THREE.Triangle.getInterpolation()."),Go=!0),n.getInterpolation(e,this.a,this.b,this.c,t,i,s,r)}getInterpolation(e,t,i,s,r){return n.getInterpolation(e,this.a,this.b,this.c,t,i,s,r)}containsPoint(e){return n.containsPoint(e,this.a,this.b,this.c)}isFrontFacing(e){return n.isFrontFacing(this.a,this.b,this.c,e)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){let i=this.a,s=this.b,r=this.c,o,a;Us.subVectors(s,i),Ns.subVectors(r,i),Jl.subVectors(e,i);let l=Us.dot(Jl),h=Ns.dot(Jl);if(l<=0&&h<=0)return t.copy(i);$l.subVectors(e,s);let c=Us.dot($l),f=Ns.dot($l);if(c>=0&&f<=c)return t.copy(s);let u=l*f-c*h;if(u<=0&&l>=0&&c<=0)return o=l/(l-c),t.copy(i).addScaledVector(Us,o);Kl.subVectors(e,r);let d=Us.dot(Kl),g=Ns.dot(Kl);if(g>=0&&d<=g)return t.copy(r);let _=d*h-l*g;if(_<=0&&h>=0&&g<=0)return a=h/(h-g),t.copy(i).addScaledVector(Ns,a);let m=c*g-d*f;if(m<=0&&f-c>=0&&d-g>=0)return tf.subVectors(r,s),a=(f-c)/(f-c+(d-g)),t.copy(s).addScaledVector(tf,a);let p=1/(m+_+u);return o=_*p,a=u*p,t.copy(i).addScaledVector(Us,o).addScaledVector(Ns,a)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}},id={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},Di={h:0,s:0,l:0},Wo={h:0,s:0,l:0};function jl(n,e,t){return t<0&&(t+=1),t>1&&(t-=1),t<1/6?n+(e-n)*6*t:t<1/2?e:t<2/3?n+(e-n)*6*(2/3-t):n}var ve=class{constructor(e,t,i){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,i)}set(e,t,i){if(t===void 0&&i===void 0){let s=e;s&&s.isColor?this.copy(s):typeof s=="number"?this.setHex(s):typeof s=="string"&&this.setStyle(s)}else this.setRGB(e,t,i);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=Pt){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,ut.toWorkingColorSpace(this,t),this}setRGB(e,t,i,s=ut.workingColorSpace){return this.r=e,this.g=t,this.b=i,ut.toWorkingColorSpace(this,s),this}setHSL(e,t,i,s=ut.workingColorSpace){if(e=fh(e,1),t=Dt(t,0,1),i=Dt(i,0,1),t===0)this.r=this.g=this.b=i;else{let r=i<=.5?i*(1+t):i+t-i*t,o=2*i-r;this.r=jl(o,r,e+1/3),this.g=jl(o,r,e),this.b=jl(o,r,e-1/3)}return ut.toWorkingColorSpace(this,s),this}setStyle(e,t=Pt){function i(r){r!==void 0&&parseFloat(r)<1&&console.warn("THREE.Color: Alpha component of "+e+" will be ignored.")}let s;if(s=/^(\w+)\(([^\)]*)\)/.exec(e)){let r,o=s[1],a=s[2];switch(o){case"rgb":case"rgba":if(r=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setRGB(Math.min(255,parseInt(r[1],10))/255,Math.min(255,parseInt(r[2],10))/255,Math.min(255,parseInt(r[3],10))/255,t);if(r=/^\s*(\d+)\%\s*,\s*(\d+)\%\s*,\s*(\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setRGB(Math.min(100,parseInt(r[1],10))/100,Math.min(100,parseInt(r[2],10))/100,Math.min(100,parseInt(r[3],10))/100,t);break;case"hsl":case"hsla":if(r=/^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\%\s*,\s*(\d*\.?\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setHSL(parseFloat(r[1])/360,parseFloat(r[2])/100,parseFloat(r[3])/100,t);break;default:console.warn("THREE.Color: Unknown color model "+e)}}else if(s=/^\#([A-Fa-f\d]+)$/.exec(e)){let r=s[1],o=r.length;if(o===3)return this.setRGB(parseInt(r.charAt(0),16)/15,parseInt(r.charAt(1),16)/15,parseInt(r.charAt(2),16)/15,t);if(o===6)return this.setHex(parseInt(r,16),t);console.warn("THREE.Color: Invalid hex color "+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=Pt){let i=id[e.toLowerCase()];return i!==void 0?this.setHex(i,t):console.warn("THREE.Color: Unknown color "+e),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=$s(e.r),this.g=$s(e.g),this.b=$s(e.b),this}copyLinearToSRGB(e){return this.r=kl(e.r),this.g=kl(e.g),this.b=kl(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=Pt){return ut.fromWorkingColorSpace(Kt.copy(this),e),Math.round(Dt(Kt.r*255,0,255))*65536+Math.round(Dt(Kt.g*255,0,255))*256+Math.round(Dt(Kt.b*255,0,255))}getHexString(e=Pt){return("000000"+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=ut.workingColorSpace){ut.fromWorkingColorSpace(Kt.copy(this),t);let i=Kt.r,s=Kt.g,r=Kt.b,o=Math.max(i,s,r),a=Math.min(i,s,r),l,h,c=(a+o)/2;if(a===o)l=0,h=0;else{let f=o-a;switch(h=c<=.5?f/(o+a):f/(2-o-a),o){case i:l=(s-r)/f+(s<r?6:0);break;case s:l=(r-i)/f+2;break;case r:l=(i-s)/f+4;break}l/=6}return e.h=l,e.s=h,e.l=c,e}getRGB(e,t=ut.workingColorSpace){return ut.fromWorkingColorSpace(Kt.copy(this),t),e.r=Kt.r,e.g=Kt.g,e.b=Kt.b,e}getStyle(e=Pt){ut.fromWorkingColorSpace(Kt.copy(this),e);let t=Kt.r,i=Kt.g,s=Kt.b;return e!==Pt?`color(${e} ${t.toFixed(3)} ${i.toFixed(3)} ${s.toFixed(3)})`:`rgb(${Math.round(t*255)},${Math.round(i*255)},${Math.round(s*255)})`}offsetHSL(e,t,i){return this.getHSL(Di),this.setHSL(Di.h+e,Di.s+t,Di.l+i)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,i){return this.r=e.r+(t.r-e.r)*i,this.g=e.g+(t.g-e.g)*i,this.b=e.b+(t.b-e.b)*i,this}lerpHSL(e,t){this.getHSL(Di),e.getHSL(Wo);let i=Or(Di.h,Wo.h,t),s=Or(Di.s,Wo.s,t),r=Or(Di.l,Wo.l,t);return this.setHSL(i,s,r),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){let t=this.r,i=this.g,s=this.b,r=e.elements;return this.r=r[0]*t+r[3]*i+r[6]*s,this.g=r[1]*t+r[4]*i+r[7]*s,this.b=r[2]*t+r[5]*i+r[8]*s,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},Kt=new ve;ve.NAMES=id;var V0=0,ni=class extends ti{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:V0++}),this.uuid=Qn(),this.name="",this.type="Material",this.blending=Fi,this.side=ei,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=pc,this.blendDst=mc,this.blendEquation=rs,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new ve(0,0,0),this.blendAlpha=0,this.depthFunc=ua,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=Vu,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=As,this.stencilZFail=As,this.stencilZPass=As,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBuild(){}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(let t in e){let i=e[t];if(i===void 0){console.warn(`THREE.Material: parameter '${t}' has value of undefined.`);continue}let s=this[t];if(s===void 0){console.warn(`THREE.Material: '${t}' is not a property of THREE.${this.type}.`);continue}s&&s.isColor?s.set(i):s&&s.isVector3&&i&&i.isVector3?s.copy(i):this[t]=i}}toJSON(e){let t=e===void 0||typeof e=="string";t&&(e={textures:{},images:{}});let i={metadata:{version:4.6,type:"Material",generator:"Material.toJSON"}};i.uuid=this.uuid,i.type=this.type,this.name!==""&&(i.name=this.name),this.color&&this.color.isColor&&(i.color=this.color.getHex()),this.roughness!==void 0&&(i.roughness=this.roughness),this.metalness!==void 0&&(i.metalness=this.metalness),this.sheen!==void 0&&(i.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(i.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(i.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(i.emissive=this.emissive.getHex()),this.emissiveIntensity&&this.emissiveIntensity!==1&&(i.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(i.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(i.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(i.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(i.shininess=this.shininess),this.clearcoat!==void 0&&(i.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(i.clearcoatRoughness=this.clearcoatRoughness),this.clearcoatMap&&this.clearcoatMap.isTexture&&(i.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(i.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(i.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,i.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.iridescence!==void 0&&(i.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(i.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessRange!==void 0&&(i.iridescenceThicknessRange=this.iridescenceThicknessRange),this.iridescenceMap&&this.iridescenceMap.isTexture&&(i.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(i.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(i.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(i.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(i.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(i.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(i.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(i.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(i.lightMap=this.lightMap.toJSON(e).uuid,i.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(i.aoMap=this.aoMap.toJSON(e).uuid,i.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(i.bumpMap=this.bumpMap.toJSON(e).uuid,i.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(i.normalMap=this.normalMap.toJSON(e).uuid,i.normalMapType=this.normalMapType,i.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(i.displacementMap=this.displacementMap.toJSON(e).uuid,i.displacementScale=this.displacementScale,i.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(i.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(i.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(i.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(i.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(i.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(i.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(i.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(i.combine=this.combine)),this.envMapIntensity!==void 0&&(i.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(i.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(i.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(i.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(i.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(i.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(i.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(i.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&this.attenuationDistance!==1/0&&(i.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(i.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(i.size=this.size),this.shadowSide!==null&&(i.shadowSide=this.shadowSide),this.sizeAttenuation!==void 0&&(i.sizeAttenuation=this.sizeAttenuation),this.blending!==Fi&&(i.blending=this.blending),this.side!==ei&&(i.side=this.side),this.vertexColors===!0&&(i.vertexColors=!0),this.opacity<1&&(i.opacity=this.opacity),this.transparent===!0&&(i.transparent=!0),this.blendSrc!==pc&&(i.blendSrc=this.blendSrc),this.blendDst!==mc&&(i.blendDst=this.blendDst),this.blendEquation!==rs&&(i.blendEquation=this.blendEquation),this.blendSrcAlpha!==null&&(i.blendSrcAlpha=this.blendSrcAlpha),this.blendDstAlpha!==null&&(i.blendDstAlpha=this.blendDstAlpha),this.blendEquationAlpha!==null&&(i.blendEquationAlpha=this.blendEquationAlpha),this.blendColor&&this.blendColor.isColor&&(i.blendColor=this.blendColor.getHex()),this.blendAlpha!==0&&(i.blendAlpha=this.blendAlpha),this.depthFunc!==ua&&(i.depthFunc=this.depthFunc),this.depthTest===!1&&(i.depthTest=this.depthTest),this.depthWrite===!1&&(i.depthWrite=this.depthWrite),this.colorWrite===!1&&(i.colorWrite=this.colorWrite),this.stencilWriteMask!==255&&(i.stencilWriteMask=this.stencilWriteMask),this.stencilFunc!==Vu&&(i.stencilFunc=this.stencilFunc),this.stencilRef!==0&&(i.stencilRef=this.stencilRef),this.stencilFuncMask!==255&&(i.stencilFuncMask=this.stencilFuncMask),this.stencilFail!==As&&(i.stencilFail=this.stencilFail),this.stencilZFail!==As&&(i.stencilZFail=this.stencilZFail),this.stencilZPass!==As&&(i.stencilZPass=this.stencilZPass),this.stencilWrite===!0&&(i.stencilWrite=this.stencilWrite),this.rotation!==void 0&&this.rotation!==0&&(i.rotation=this.rotation),this.polygonOffset===!0&&(i.polygonOffset=!0),this.polygonOffsetFactor!==0&&(i.polygonOffsetFactor=this.polygonOffsetFactor),this.polygonOffsetUnits!==0&&(i.polygonOffsetUnits=this.polygonOffsetUnits),this.linewidth!==void 0&&this.linewidth!==1&&(i.linewidth=this.linewidth),this.dashSize!==void 0&&(i.dashSize=this.dashSize),this.gapSize!==void 0&&(i.gapSize=this.gapSize),this.scale!==void 0&&(i.scale=this.scale),this.dithering===!0&&(i.dithering=!0),this.alphaTest>0&&(i.alphaTest=this.alphaTest),this.alphaHash===!0&&(i.alphaHash=!0),this.alphaToCoverage===!0&&(i.alphaToCoverage=!0),this.premultipliedAlpha===!0&&(i.premultipliedAlpha=!0),this.forceSinglePass===!0&&(i.forceSinglePass=!0),this.wireframe===!0&&(i.wireframe=!0),this.wireframeLinewidth>1&&(i.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!=="round"&&(i.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!=="round"&&(i.wireframeLinejoin=this.wireframeLinejoin),this.flatShading===!0&&(i.flatShading=!0),this.visible===!1&&(i.visible=!1),this.toneMapped===!1&&(i.toneMapped=!1),this.fog===!1&&(i.fog=!1),Object.keys(this.userData).length>0&&(i.userData=this.userData);function s(r){let o=[];for(let a in r){let l=r[a];delete l.metadata,o.push(l)}return o}if(t){let r=s(e.textures),o=s(e.images);r.length>0&&(i.textures=r),o.length>0&&(i.images=o)}return i}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;let t=e.clippingPlanes,i=null;if(t!==null){let s=t.length;i=new Array(s);for(let r=0;r!==s;++r)i[r]=t[r].clone()}return this.clippingPlanes=i,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(e){e===!0&&this.version++}},Gt=class extends ni{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new ve(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.combine=Wf,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}};var Lt=new M,Xo=new Y,Qt=class{constructor(e,t,i=!1){if(Array.isArray(e))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,this.name="",this.array=e,this.itemSize=t,this.count=e!==void 0?e.length/t:0,this.normalized=i,this.usage=vc,this._updateRange={offset:0,count:-1},this.updateRanges=[],this.gpuType=Ni,this.version=0}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}get updateRange(){return console.warn("THREE.BufferAttribute: updateRange() is deprecated and will be removed in r169. Use addUpdateRange() instead."),this._updateRange}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this}copyAt(e,t,i){e*=this.itemSize,i*=t.itemSize;for(let s=0,r=this.itemSize;s<r;s++)this.array[e+s]=t.array[i+s];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,i=this.count;t<i;t++)Xo.fromBufferAttribute(this,t),Xo.applyMatrix3(e),this.setXY(t,Xo.x,Xo.y);else if(this.itemSize===3)for(let t=0,i=this.count;t<i;t++)Lt.fromBufferAttribute(this,t),Lt.applyMatrix3(e),this.setXYZ(t,Lt.x,Lt.y,Lt.z);return this}applyMatrix4(e){for(let t=0,i=this.count;t<i;t++)Lt.fromBufferAttribute(this,t),Lt.applyMatrix4(e),this.setXYZ(t,Lt.x,Lt.y,Lt.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)Lt.fromBufferAttribute(this,t),Lt.applyNormalMatrix(e),this.setXYZ(t,Lt.x,Lt.y,Lt.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)Lt.fromBufferAttribute(this,t),Lt.transformDirection(e),this.setXYZ(t,Lt.x,Lt.y,Lt.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let i=this.array[e*this.itemSize+t];return this.normalized&&(i=Kn(i,this.array)),i}setComponent(e,t,i){return this.normalized&&(i=mt(i,this.array)),this.array[e*this.itemSize+t]=i,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=Kn(t,this.array)),t}setX(e,t){return this.normalized&&(t=mt(t,this.array)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=Kn(t,this.array)),t}setY(e,t){return this.normalized&&(t=mt(t,this.array)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=Kn(t,this.array)),t}setZ(e,t){return this.normalized&&(t=mt(t,this.array)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=Kn(t,this.array)),t}setW(e,t){return this.normalized&&(t=mt(t,this.array)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,i){return e*=this.itemSize,this.normalized&&(t=mt(t,this.array),i=mt(i,this.array)),this.array[e+0]=t,this.array[e+1]=i,this}setXYZ(e,t,i,s){return e*=this.itemSize,this.normalized&&(t=mt(t,this.array),i=mt(i,this.array),s=mt(s,this.array)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this}setXYZW(e,t,i,s,r){return e*=this.itemSize,this.normalized&&(t=mt(t,this.array),i=mt(i,this.array),s=mt(s,this.array),r=mt(r,this.array)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this.array[e+3]=r,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return this.name!==""&&(e.name=this.name),this.usage!==vc&&(e.usage=this.usage),e}};var Sa=class extends Qt{constructor(e,t,i){super(new Uint16Array(e),t,i)}};var Ta=class extends Qt{constructor(e,t,i){super(new Uint32Array(e),t,i)}};var Ze=class extends Qt{constructor(e,t,i){super(new Float32Array(e),t,i)}};var G0=0,Pn=new xt,Ql=new Yt,Os=new M,Mn=new vi,Pr=new vi,Vt=new M,Mt=class n extends ti{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:G0++}),this.uuid=Qn(),this.name="",this.type="BufferGeometry",this.index=null,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={}}getIndex(){return this.index}setIndex(e){return Array.isArray(e)?this.index=new(nd(e)?Ta:Sa)(e,1):this.index=e,this}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,i=0){this.groups.push({start:e,count:t,materialIndex:i})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){let t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);let i=this.attributes.normal;if(i!==void 0){let r=new it().getNormalMatrix(e);i.applyNormalMatrix(r),i.needsUpdate=!0}let s=this.attributes.tangent;return s!==void 0&&(s.transformDirection(e),s.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}applyQuaternion(e){return Pn.makeRotationFromQuaternion(e),this.applyMatrix4(Pn),this}rotateX(e){return Pn.makeRotationX(e),this.applyMatrix4(Pn),this}rotateY(e){return Pn.makeRotationY(e),this.applyMatrix4(Pn),this}rotateZ(e){return Pn.makeRotationZ(e),this.applyMatrix4(Pn),this}translate(e,t,i){return Pn.makeTranslation(e,t,i),this.applyMatrix4(Pn),this}scale(e,t,i){return Pn.makeScale(e,t,i),this.applyMatrix4(Pn),this}lookAt(e){return Ql.lookAt(e),Ql.updateMatrix(),this.applyMatrix4(Ql.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(Os).negate(),this.translate(Os.x,Os.y,Os.z),this}setFromPoints(e){let t=[];for(let i=0,s=e.length;i<s;i++){let r=e[i];t.push(r.x,r.y,r.z||0)}return this.setAttribute("position",new Ze(t,3)),this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new vi);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error('THREE.BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box. Alternatively set "mesh.frustumCulled" to "false".',this),this.boundingBox.set(new M(-1/0,-1/0,-1/0),new M(1/0,1/0,1/0));return}if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let i=0,s=t.length;i<s;i++){let r=t[i];Mn.setFromBufferAttribute(r),this.morphTargetsRelative?(Vt.addVectors(this.boundingBox.min,Mn.min),this.boundingBox.expandByPoint(Vt),Vt.addVectors(this.boundingBox.max,Mn.max),this.boundingBox.expandByPoint(Vt)):(this.boundingBox.expandByPoint(Mn.min),this.boundingBox.expandByPoint(Mn.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&console.error('THREE.BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new tr);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error('THREE.BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere. Alternatively set "mesh.frustumCulled" to "false".',this),this.boundingSphere.set(new M,1/0);return}if(e){let i=this.boundingSphere.center;if(Mn.setFromBufferAttribute(e),t)for(let r=0,o=t.length;r<o;r++){let a=t[r];Pr.setFromBufferAttribute(a),this.morphTargetsRelative?(Vt.addVectors(Mn.min,Pr.min),Mn.expandByPoint(Vt),Vt.addVectors(Mn.max,Pr.max),Mn.expandByPoint(Vt)):(Mn.expandByPoint(Pr.min),Mn.expandByPoint(Pr.max))}Mn.getCenter(i);let s=0;for(let r=0,o=e.count;r<o;r++)Vt.fromBufferAttribute(e,r),s=Math.max(s,i.distanceToSquared(Vt));if(t)for(let r=0,o=t.length;r<o;r++){let a=t[r],l=this.morphTargetsRelative;for(let h=0,c=a.count;h<c;h++)Vt.fromBufferAttribute(a,h),l&&(Os.fromBufferAttribute(e,h),Vt.add(Os)),s=Math.max(s,i.distanceToSquared(Vt))}this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius)&&console.error('THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){let e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){console.error("THREE.BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}let i=e.array,s=t.position.array,r=t.normal.array,o=t.uv.array,a=s.length/3;this.hasAttribute("tangent")===!1&&this.setAttribute("tangent",new Qt(new Float32Array(4*a),4));let l=this.getAttribute("tangent").array,h=[],c=[];for(let b=0;b<a;b++)h[b]=new M,c[b]=new M;let f=new M,u=new M,d=new M,g=new Y,_=new Y,m=new Y,p=new M,x=new M;function y(b,L,z){f.fromArray(s,b*3),u.fromArray(s,L*3),d.fromArray(s,z*3),g.fromArray(o,b*2),_.fromArray(o,L*2),m.fromArray(o,z*2),u.sub(f),d.sub(f),_.sub(g),m.sub(g);let J=1/(_.x*m.y-m.x*_.y);isFinite(J)&&(p.copy(u).multiplyScalar(m.y).addScaledVector(d,-_.y).multiplyScalar(J),x.copy(d).multiplyScalar(_.x).addScaledVector(u,-m.x).multiplyScalar(J),h[b].add(p),h[L].add(p),h[z].add(p),c[b].add(x),c[L].add(x),c[z].add(x))}let S=this.groups;S.length===0&&(S=[{start:0,count:i.length}]);for(let b=0,L=S.length;b<L;++b){let z=S[b],J=z.start,N=z.count;for(let B=J,W=J+N;B<W;B+=3)y(i[B+0],i[B+1],i[B+2])}let P=new M,A=new M,R=new M,D=new M;function v(b){R.fromArray(r,b*3),D.copy(R);let L=h[b];P.copy(L),P.sub(R.multiplyScalar(R.dot(L))).normalize(),A.crossVectors(D,L);let J=A.dot(c[b])<0?-1:1;l[b*4]=P.x,l[b*4+1]=P.y,l[b*4+2]=P.z,l[b*4+3]=J}for(let b=0,L=S.length;b<L;++b){let z=S[b],J=z.start,N=z.count;for(let B=J,W=J+N;B<W;B+=3)v(i[B+0]),v(i[B+1]),v(i[B+2])}}computeVertexNormals(){let e=this.index,t=this.getAttribute("position");if(t!==void 0){let i=this.getAttribute("normal");if(i===void 0)i=new Qt(new Float32Array(t.count*3),3),this.setAttribute("normal",i);else for(let u=0,d=i.count;u<d;u++)i.setXYZ(u,0,0,0);let s=new M,r=new M,o=new M,a=new M,l=new M,h=new M,c=new M,f=new M;if(e)for(let u=0,d=e.count;u<d;u+=3){let g=e.getX(u+0),_=e.getX(u+1),m=e.getX(u+2);s.fromBufferAttribute(t,g),r.fromBufferAttribute(t,_),o.fromBufferAttribute(t,m),c.subVectors(o,r),f.subVectors(s,r),c.cross(f),a.fromBufferAttribute(i,g),l.fromBufferAttribute(i,_),h.fromBufferAttribute(i,m),a.add(c),l.add(c),h.add(c),i.setXYZ(g,a.x,a.y,a.z),i.setXYZ(_,l.x,l.y,l.z),i.setXYZ(m,h.x,h.y,h.z)}else for(let u=0,d=t.count;u<d;u+=3)s.fromBufferAttribute(t,u+0),r.fromBufferAttribute(t,u+1),o.fromBufferAttribute(t,u+2),c.subVectors(o,r),f.subVectors(s,r),c.cross(f),i.setXYZ(u+0,c.x,c.y,c.z),i.setXYZ(u+1,c.x,c.y,c.z),i.setXYZ(u+2,c.x,c.y,c.z);this.normalizeNormals(),i.needsUpdate=!0}}normalizeNormals(){let e=this.attributes.normal;for(let t=0,i=e.count;t<i;t++)Vt.fromBufferAttribute(e,t),Vt.normalize(),e.setXYZ(t,Vt.x,Vt.y,Vt.z)}toNonIndexed(){function e(a,l){let h=a.array,c=a.itemSize,f=a.normalized,u=new h.constructor(l.length*c),d=0,g=0;for(let _=0,m=l.length;_<m;_++){a.isInterleavedBufferAttribute?d=l[_]*a.data.stride+a.offset:d=l[_]*c;for(let p=0;p<c;p++)u[g++]=h[d++]}return new Qt(u,c,f)}if(this.index===null)return console.warn("THREE.BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;let t=new n,i=this.index.array,s=this.attributes;for(let a in s){let l=s[a],h=e(l,i);t.setAttribute(a,h)}let r=this.morphAttributes;for(let a in r){let l=[],h=r[a];for(let c=0,f=h.length;c<f;c++){let u=h[c],d=e(u,i);l.push(d)}t.morphAttributes[a]=l}t.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;for(let a=0,l=o.length;a<l;a++){let h=o[a];t.addGroup(h.start,h.count,h.materialIndex)}return t}toJSON(){let e={metadata:{version:4.6,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(e.uuid=this.uuid,e.type=this.type,this.name!==""&&(e.name=this.name),Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0){let l=this.parameters;for(let h in l)l[h]!==void 0&&(e[h]=l[h]);return e}e.data={attributes:{}};let t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});let i=this.attributes;for(let l in i){let h=i[l];e.data.attributes[l]=h.toJSON(e.data)}let s={},r=!1;for(let l in this.morphAttributes){let h=this.morphAttributes[l],c=[];for(let f=0,u=h.length;f<u;f++){let d=h[f];c.push(d.toJSON(e.data))}c.length>0&&(s[l]=c,r=!0)}r&&(e.data.morphAttributes=s,e.data.morphTargetsRelative=this.morphTargetsRelative);let o=this.groups;o.length>0&&(e.data.groups=JSON.parse(JSON.stringify(o)));let a=this.boundingSphere;return a!==null&&(e.data.boundingSphere={center:a.center.toArray(),radius:a.radius}),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let t={};this.name=e.name;let i=e.index;i!==null&&this.setIndex(i.clone(t));let s=e.attributes;for(let h in s){let c=s[h];this.setAttribute(h,c.clone(t))}let r=e.morphAttributes;for(let h in r){let c=[],f=r[h];for(let u=0,d=f.length;u<d;u++)c.push(f[u].clone(t));this.morphAttributes[h]=c}this.morphTargetsRelative=e.morphTargetsRelative;let o=e.groups;for(let h=0,c=o.length;h<c;h++){let f=o[h];this.addGroup(f.start,f.count,f.materialIndex)}let a=e.boundingBox;a!==null&&(this.boundingBox=a.clone());let l=e.boundingSphere;return l!==null&&(this.boundingSphere=l.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this}dispose(){this.dispatchEvent({type:"dispose"})}},nf=new xt,ns=new us,qo=new tr,sf=new M,Fs=new M,zs=new M,Bs=new M,ec=new M,Yo=new M,Zo=new Y,Jo=new Y,$o=new Y,rf=new M,of=new M,af=new M,Ko=new M,jo=new M,Qe=class extends Yt{constructor(e=new Mt,t=new Gt){super(),this.isMesh=!0,this.type="Mesh",this.geometry=e,this.material=t,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0&&(this.morphTargetInfluences=e.morphTargetInfluences.slice()),e.morphTargetDictionary!==void 0&&(this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary)),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}getVertexPosition(e,t){let i=this.geometry,s=i.attributes.position,r=i.morphAttributes.position,o=i.morphTargetsRelative;t.fromBufferAttribute(s,e);let a=this.morphTargetInfluences;if(r&&a){Yo.set(0,0,0);for(let l=0,h=r.length;l<h;l++){let c=a[l],f=r[l];c!==0&&(ec.fromBufferAttribute(f,e),o?Yo.addScaledVector(ec,c):Yo.addScaledVector(ec.sub(t),c))}t.add(Yo)}return t}raycast(e,t){let i=this.geometry,s=this.material,r=this.matrixWorld;s!==void 0&&(i.boundingSphere===null&&i.computeBoundingSphere(),qo.copy(i.boundingSphere),qo.applyMatrix4(r),ns.copy(e.ray).recast(e.near),!(qo.containsPoint(ns.origin)===!1&&(ns.intersectSphere(qo,sf)===null||ns.origin.distanceToSquared(sf)>(e.far-e.near)**2))&&(nf.copy(r).invert(),ns.copy(e.ray).applyMatrix4(nf),!(i.boundingBox!==null&&ns.intersectsBox(i.boundingBox)===!1)&&this._computeIntersections(e,t,ns)))}_computeIntersections(e,t,i){let s,r=this.geometry,o=this.material,a=r.index,l=r.attributes.position,h=r.attributes.uv,c=r.attributes.uv1,f=r.attributes.normal,u=r.groups,d=r.drawRange;if(a!==null)if(Array.isArray(o))for(let g=0,_=u.length;g<_;g++){let m=u[g],p=o[m.materialIndex],x=Math.max(m.start,d.start),y=Math.min(a.count,Math.min(m.start+m.count,d.start+d.count));for(let S=x,P=y;S<P;S+=3){let A=a.getX(S),R=a.getX(S+1),D=a.getX(S+2);s=Qo(this,p,e,i,h,c,f,A,R,D),s&&(s.faceIndex=Math.floor(S/3),s.face.materialIndex=m.materialIndex,t.push(s))}}else{let g=Math.max(0,d.start),_=Math.min(a.count,d.start+d.count);for(let m=g,p=_;m<p;m+=3){let x=a.getX(m),y=a.getX(m+1),S=a.getX(m+2);s=Qo(this,o,e,i,h,c,f,x,y,S),s&&(s.faceIndex=Math.floor(m/3),t.push(s))}}else if(l!==void 0)if(Array.isArray(o))for(let g=0,_=u.length;g<_;g++){let m=u[g],p=o[m.materialIndex],x=Math.max(m.start,d.start),y=Math.min(l.count,Math.min(m.start+m.count,d.start+d.count));for(let S=x,P=y;S<P;S+=3){let A=S,R=S+1,D=S+2;s=Qo(this,p,e,i,h,c,f,A,R,D),s&&(s.faceIndex=Math.floor(S/3),s.face.materialIndex=m.materialIndex,t.push(s))}}else{let g=Math.max(0,d.start),_=Math.min(l.count,d.start+d.count);for(let m=g,p=_;m<p;m+=3){let x=m,y=m+1,S=m+2;s=Qo(this,o,e,i,h,c,f,x,y,S),s&&(s.faceIndex=Math.floor(m/3),t.push(s))}}}};function W0(n,e,t,i,s,r,o,a){let l;if(e.side===Ot?l=i.intersectTriangle(o,r,s,!0,a):l=i.intersectTriangle(s,r,o,e.side===ei,a),l===null)return null;jo.copy(a),jo.applyMatrix4(n.matrixWorld);let h=t.ray.origin.distanceTo(jo);return h<t.near||h>t.far?null:{distance:h,point:jo.clone(),object:n}}function Qo(n,e,t,i,s,r,o,a,l,h){n.getVertexPosition(a,Fs),n.getVertexPosition(l,zs),n.getVertexPosition(h,Bs);let c=W0(n,e,t,i,Fs,zs,Bs,Ko);if(c){s&&(Zo.fromBufferAttribute(s,a),Jo.fromBufferAttribute(s,l),$o.fromBufferAttribute(s,h),c.uv=as.getInterpolation(Ko,Fs,zs,Bs,Zo,Jo,$o,new Y)),r&&(Zo.fromBufferAttribute(r,a),Jo.fromBufferAttribute(r,l),$o.fromBufferAttribute(r,h),c.uv1=as.getInterpolation(Ko,Fs,zs,Bs,Zo,Jo,$o,new Y),c.uv2=c.uv1),o&&(rf.fromBufferAttribute(o,a),of.fromBufferAttribute(o,l),af.fromBufferAttribute(o,h),c.normal=as.getInterpolation(Ko,Fs,zs,Bs,rf,of,af,new M),c.normal.dot(i.direction)>0&&c.normal.multiplyScalar(-1));let f={a,b:l,c:h,normal:new M,materialIndex:0};as.getNormal(Fs,zs,Bs,f.normal),c.face=f}return c}var Xn=class n extends Mt{constructor(e=1,t=1,i=1,s=1,r=1,o=1){super(),this.type="BoxGeometry",this.parameters={width:e,height:t,depth:i,widthSegments:s,heightSegments:r,depthSegments:o};let a=this;s=Math.floor(s),r=Math.floor(r),o=Math.floor(o);let l=[],h=[],c=[],f=[],u=0,d=0;g("z","y","x",-1,-1,i,t,e,o,r,0),g("z","y","x",1,-1,i,t,-e,o,r,1),g("x","z","y",1,1,e,i,t,s,o,2),g("x","z","y",1,-1,e,i,-t,s,o,3),g("x","y","z",1,-1,e,t,i,s,r,4),g("x","y","z",-1,-1,e,t,-i,s,r,5),this.setIndex(l),this.setAttribute("position",new Ze(h,3)),this.setAttribute("normal",new Ze(c,3)),this.setAttribute("uv",new Ze(f,2));function g(_,m,p,x,y,S,P,A,R,D,v){let b=S/R,L=P/D,z=S/2,J=P/2,N=A/2,B=R+1,W=D+1,Q=0,j=0,Z=new M;for(let re=0;re<W;re++){let ae=re*L-J;for(let be=0;be<B;be++){let q=be*b-z;Z[_]=q*x,Z[m]=ae*y,Z[p]=N,h.push(Z.x,Z.y,Z.z),Z[_]=0,Z[m]=0,Z[p]=A>0?1:-1,c.push(Z.x,Z.y,Z.z),f.push(be/R),f.push(1-re/D),Q+=1}}for(let re=0;re<D;re++)for(let ae=0;ae<R;ae++){let be=u+ae+B*re,q=u+ae+B*(re+1),oe=u+(ae+1)+B*(re+1),Ee=u+(ae+1)+B*re;l.push(be,q,Ee),l.push(q,oe,Ee),j+=6}a.addGroup(d,j,v),d+=j,u+=Q}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.depth,e.widthSegments,e.heightSegments,e.depthSegments)}};function nr(n){let e={};for(let t in n){e[t]={};for(let i in n[t]){let s=n[t][i];s&&(s.isColor||s.isMatrix3||s.isMatrix4||s.isVector2||s.isVector3||s.isVector4||s.isTexture||s.isQuaternion)?s.isRenderTargetTexture?(console.warn("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),e[t][i]=null):e[t][i]=s.clone():Array.isArray(s)?e[t][i]=s.slice():e[t][i]=s}}return e}function ln(n){let e={};for(let t=0;t<n.length;t++){let i=nr(n[t]);for(let s in i)e[s]=i[s]}return e}function X0(n){let e=[];for(let t=0;t<n.length;t++)e.push(n[t].clone());return e}function sd(n){return n.getRenderTarget()===null?n.outputColorSpace:ut.workingColorSpace}var Gi={clone:nr,merge:ln},q0=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,Y0=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,Ut=class extends ni{constructor(e){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=q0,this.fragmentShader=Y0,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={derivatives:!1,fragDepth:!1,drawBuffers:!1,shaderTextureLOD:!1,clipCullDistance:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=nr(e.uniforms),this.uniformsGroups=X0(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this}toJSON(e){let t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(let s in this.uniforms){let o=this.uniforms[s].value;o&&o.isTexture?t.uniforms[s]={type:"t",value:o.toJSON(e).uuid}:o&&o.isColor?t.uniforms[s]={type:"c",value:o.getHex()}:o&&o.isVector2?t.uniforms[s]={type:"v2",value:o.toArray()}:o&&o.isVector3?t.uniforms[s]={type:"v3",value:o.toArray()}:o&&o.isVector4?t.uniforms[s]={type:"v4",value:o.toArray()}:o&&o.isMatrix3?t.uniforms[s]={type:"m3",value:o.toArray()}:o&&o.isMatrix4?t.uniforms[s]={type:"m4",value:o.toArray()}:t.uniforms[s]={value:o}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;let i={};for(let s in this.extensions)this.extensions[s]===!0&&(i[s]=!0);return Object.keys(i).length>0&&(t.extensions=i),t}},wa=class extends Yt{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new xt,this.projectionMatrix=new xt,this.projectionMatrixInverse=new xt,this.coordinateSystem=gi}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorldInverse.copy(this.matrixWorld).invert()}updateWorldMatrix(e,t){super.updateWorldMatrix(e,t),this.matrixWorldInverse.copy(this.matrixWorld).invert()}clone(){return new this.constructor().copy(this)}},jt=class extends wa{constructor(e=50,t=1,i=.1,s=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=e,this.zoom=1,this.near=i,this.far=s,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){let t=.5*this.getFilmHeight()/e;this.fov=Gr*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){let e=Math.tan(Nr*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return Gr*2*Math.atan(Math.tan(Nr*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}setViewOffset(e,t,i,s,r,o){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=this.near,t=e*Math.tan(Nr*.5*this.fov)/this.zoom,i=2*t,s=this.aspect*i,r=-.5*s,o=this.view;if(this.view!==null&&this.view.enabled){let l=o.fullWidth,h=o.fullHeight;r+=o.offsetX*s/l,t-=o.offsetY*i/h,s*=o.width/l,i*=o.height/h}let a=this.filmOffset;a!==0&&(r+=e*a/this.getFilmWidth()),this.projectionMatrix.makePerspective(r,r+s,t,t-i,e,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}},ks=-90,Hs=1,Sc=class extends Yt{constructor(e,t,i){super(),this.type="CubeCamera",this.renderTarget=i,this.coordinateSystem=null,this.activeMipmapLevel=0;let s=new jt(ks,Hs,e,t);s.layers=this.layers,this.add(s);let r=new jt(ks,Hs,e,t);r.layers=this.layers,this.add(r);let o=new jt(ks,Hs,e,t);o.layers=this.layers,this.add(o);let a=new jt(ks,Hs,e,t);a.layers=this.layers,this.add(a);let l=new jt(ks,Hs,e,t);l.layers=this.layers,this.add(l);let h=new jt(ks,Hs,e,t);h.layers=this.layers,this.add(h)}updateCoordinateSystem(){let e=this.coordinateSystem,t=this.children.concat(),[i,s,r,o,a,l]=t;for(let h of t)this.remove(h);if(e===gi)i.up.set(0,1,0),i.lookAt(1,0,0),s.up.set(0,1,0),s.lookAt(-1,0,0),r.up.set(0,0,-1),r.lookAt(0,1,0),o.up.set(0,0,1),o.lookAt(0,-1,0),a.up.set(0,1,0),a.lookAt(0,0,1),l.up.set(0,1,0),l.lookAt(0,0,-1);else if(e===_a)i.up.set(0,-1,0),i.lookAt(-1,0,0),s.up.set(0,-1,0),s.lookAt(1,0,0),r.up.set(0,0,1),r.lookAt(0,1,0),o.up.set(0,0,-1),o.lookAt(0,-1,0),a.up.set(0,-1,0),a.lookAt(0,0,1),l.up.set(0,-1,0),l.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+e);for(let h of t)this.add(h),h.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();let{renderTarget:i,activeMipmapLevel:s}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());let[r,o,a,l,h,c]=this.children,f=e.getRenderTarget(),u=e.getActiveCubeFace(),d=e.getActiveMipmapLevel(),g=e.xr.enabled;e.xr.enabled=!1;let _=i.texture.generateMipmaps;i.texture.generateMipmaps=!1,e.setRenderTarget(i,0,s),e.render(t,r),e.setRenderTarget(i,1,s),e.render(t,o),e.setRenderTarget(i,2,s),e.render(t,a),e.setRenderTarget(i,3,s),e.render(t,l),e.setRenderTarget(i,4,s),e.render(t,h),i.texture.generateMipmaps=_,e.setRenderTarget(i,5,s),e.render(t,c),e.setRenderTarget(f,u,d),e.xr.enabled=g,i.texture.needsPMREMUpdate=!0}},Aa=class extends Ln{constructor(e,t,i,s,r,o,a,l,h,c){e=e!==void 0?e:[],t=t!==void 0?t:js,super(e,t,i,s,r,o,a,l,h,c),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}},Tc=class extends qt{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;let i={width:e,height:e,depth:1},s=[i,i,i,i,i,i];t.encoding!==void 0&&(Fr("THREE.WebGLCubeRenderTarget: option.encoding has been replaced by option.colorSpace."),t.colorSpace=t.encoding===hs?Pt:fn),this.texture=new Aa(s,t.mapping,t.wrapS,t.wrapT,t.magFilter,t.minFilter,t.format,t.type,t.anisotropy,t.colorSpace),this.texture.isRenderTargetTexture=!0,this.texture.generateMipmaps=t.generateMipmaps!==void 0?t.generateMipmaps:!1,this.texture.minFilter=t.minFilter!==void 0?t.minFilter:In}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;let i={uniforms:{tEquirect:{value:null}},vertexShader:`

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
			`},s=new Xn(5,5,5),r=new Ut({name:"CubemapFromEquirect",uniforms:nr(i.uniforms),vertexShader:i.vertexShader,fragmentShader:i.fragmentShader,side:Ot,blending:jn});r.uniforms.tEquirect.value=t;let o=new Qe(s,r),a=t.minFilter;return t.minFilter===Vr&&(t.minFilter=In),new Sc(1,10,this).update(e,o),t.minFilter=a,o.geometry.dispose(),o.material.dispose(),this}clear(e,t,i,s){let r=e.getRenderTarget();for(let o=0;o<6;o++)e.setRenderTarget(this,o),e.clear(t,i,s);e.setRenderTarget(r)}},tc=new M,Z0=new M,J0=new it,bn=class{constructor(e=new M(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,i,s){return this.normal.set(e,t,i),this.constant=s,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,i){let s=tc.subVectors(i,t).cross(Z0.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(s,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){let e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t){let i=e.delta(tc),s=this.normal.dot(i);if(s===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;let r=-(e.start.dot(this.normal)+this.constant)/s;return r<0||r>1?null:t.copy(e.start).addScaledVector(i,r)}intersectsLine(e){let t=this.distanceToPoint(e.start),i=this.distanceToPoint(e.end);return t<0&&i>0||i<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){let i=t||J0.getNormalMatrix(e),s=this.coplanarPoint(tc).applyMatrix4(e),r=this.normal.applyMatrix3(i).normalize();return this.constant=-s.dot(r),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}},is=new tr,ea=new M,Xr=class{constructor(e=new bn,t=new bn,i=new bn,s=new bn,r=new bn,o=new bn){this.planes=[e,t,i,s,r,o]}set(e,t,i,s,r,o){let a=this.planes;return a[0].copy(e),a[1].copy(t),a[2].copy(i),a[3].copy(s),a[4].copy(r),a[5].copy(o),this}copy(e){let t=this.planes;for(let i=0;i<6;i++)t[i].copy(e.planes[i]);return this}setFromProjectionMatrix(e,t=gi){let i=this.planes,s=e.elements,r=s[0],o=s[1],a=s[2],l=s[3],h=s[4],c=s[5],f=s[6],u=s[7],d=s[8],g=s[9],_=s[10],m=s[11],p=s[12],x=s[13],y=s[14],S=s[15];if(i[0].setComponents(l-r,u-h,m-d,S-p).normalize(),i[1].setComponents(l+r,u+h,m+d,S+p).normalize(),i[2].setComponents(l+o,u+c,m+g,S+x).normalize(),i[3].setComponents(l-o,u-c,m-g,S-x).normalize(),i[4].setComponents(l-a,u-f,m-_,S-y).normalize(),t===gi)i[5].setComponents(l+a,u+f,m+_,S+y).normalize();else if(t===_a)i[5].setComponents(a,f,_,y).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),is.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{let t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),is.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(is)}intersectsSprite(e){return is.center.set(0,0,0),is.radius=.7071067811865476,is.applyMatrix4(e.matrixWorld),this.intersectsSphere(is)}intersectsSphere(e){let t=this.planes,i=e.center,s=-e.radius;for(let r=0;r<6;r++)if(t[r].distanceToPoint(i)<s)return!1;return!0}intersectsBox(e){let t=this.planes;for(let i=0;i<6;i++){let s=t[i];if(ea.x=s.normal.x>0?e.max.x:e.min.x,ea.y=s.normal.y>0?e.max.y:e.min.y,ea.z=s.normal.z>0?e.max.z:e.min.z,s.distanceToPoint(ea)<0)return!1}return!0}containsPoint(e){let t=this.planes;for(let i=0;i<6;i++)if(t[i].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}};function rd(){let n=null,e=!1,t=null,i=null;function s(r,o){t(r,o),i=n.requestAnimationFrame(s)}return{start:function(){e!==!0&&t!==null&&(i=n.requestAnimationFrame(s),e=!0)},stop:function(){n.cancelAnimationFrame(i),e=!1},setAnimationLoop:function(r){t=r},setContext:function(r){n=r}}}function $0(n,e){let t=e.isWebGL2,i=new WeakMap;function s(h,c){let f=h.array,u=h.usage,d=f.byteLength,g=n.createBuffer();n.bindBuffer(c,g),n.bufferData(c,f,u),h.onUploadCallback();let _;if(f instanceof Float32Array)_=n.FLOAT;else if(f instanceof Uint16Array)if(h.isFloat16BufferAttribute)if(t)_=n.HALF_FLOAT;else throw new Error("THREE.WebGLAttributes: Usage of Float16BufferAttribute requires WebGL2.");else _=n.UNSIGNED_SHORT;else if(f instanceof Int16Array)_=n.SHORT;else if(f instanceof Uint32Array)_=n.UNSIGNED_INT;else if(f instanceof Int32Array)_=n.INT;else if(f instanceof Int8Array)_=n.BYTE;else if(f instanceof Uint8Array)_=n.UNSIGNED_BYTE;else if(f instanceof Uint8ClampedArray)_=n.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+f);return{buffer:g,type:_,bytesPerElement:f.BYTES_PER_ELEMENT,version:h.version,size:d}}function r(h,c,f){let u=c.array,d=c._updateRange,g=c.updateRanges;if(n.bindBuffer(f,h),d.count===-1&&g.length===0&&n.bufferSubData(f,0,u),g.length!==0){for(let _=0,m=g.length;_<m;_++){let p=g[_];t?n.bufferSubData(f,p.start*u.BYTES_PER_ELEMENT,u,p.start,p.count):n.bufferSubData(f,p.start*u.BYTES_PER_ELEMENT,u.subarray(p.start,p.start+p.count))}c.clearUpdateRanges()}d.count!==-1&&(t?n.bufferSubData(f,d.offset*u.BYTES_PER_ELEMENT,u,d.offset,d.count):n.bufferSubData(f,d.offset*u.BYTES_PER_ELEMENT,u.subarray(d.offset,d.offset+d.count)),d.count=-1),c.onUploadCallback()}function o(h){return h.isInterleavedBufferAttribute&&(h=h.data),i.get(h)}function a(h){h.isInterleavedBufferAttribute&&(h=h.data);let c=i.get(h);c&&(n.deleteBuffer(c.buffer),i.delete(h))}function l(h,c){if(h.isGLBufferAttribute){let u=i.get(h);(!u||u.version<h.version)&&i.set(h,{buffer:h.buffer,type:h.type,bytesPerElement:h.elementSize,version:h.version});return}h.isInterleavedBufferAttribute&&(h=h.data);let f=i.get(h);if(f===void 0)i.set(h,s(h,c));else if(f.version<h.version){if(f.size!==h.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");r(f.buffer,h,c),f.version=h.version}}return{get:o,remove:a,update:l}}var pn=class n extends Mt{constructor(e=1,t=1,i=1,s=1){super(),this.type="PlaneGeometry",this.parameters={width:e,height:t,widthSegments:i,heightSegments:s};let r=e/2,o=t/2,a=Math.floor(i),l=Math.floor(s),h=a+1,c=l+1,f=e/a,u=t/l,d=[],g=[],_=[],m=[];for(let p=0;p<c;p++){let x=p*u-o;for(let y=0;y<h;y++){let S=y*f-r;g.push(S,-x,0),_.push(0,0,1),m.push(y/a),m.push(1-p/l)}}for(let p=0;p<l;p++)for(let x=0;x<a;x++){let y=x+h*p,S=x+h*(p+1),P=x+1+h*(p+1),A=x+1+h*p;d.push(y,S,A),d.push(S,P,A)}this.setIndex(d),this.setAttribute("position",new Ze(g,3)),this.setAttribute("normal",new Ze(_,3)),this.setAttribute("uv",new Ze(m,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.widthSegments,e.heightSegments)}},K0=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,j0=`#ifdef USE_ALPHAHASH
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
#endif`,Q0=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,em=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,tm=`#ifdef USE_ALPHATEST
	if ( diffuseColor.a < alphaTest ) discard;
#endif`,nm=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,im=`#ifdef USE_AOMAP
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
#endif`,sm=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,rm=`#ifdef USE_BATCHING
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
#endif`,om=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( batchId );
#endif`,am=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,lm=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,cm=`float G_BlinnPhong_Implicit( ) {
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
} // validated`,hm=`#ifdef USE_IRIDESCENCE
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
#endif`,um=`#ifdef USE_BUMPMAP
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
#endif`,fm=`#if NUM_CLIPPING_PLANES > 0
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
#endif`,dm=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,pm=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,mm=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,gm=`#if defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#elif defined( USE_COLOR )
	diffuseColor.rgb *= vColor;
#endif`,_m=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR )
	varying vec3 vColor;
#endif`,ym=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
	varying vec3 vColor;
#endif`,vm=`#if defined( USE_COLOR_ALPHA )
	vColor = vec4( 1.0 );
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
	vColor = vec3( 1.0 );
#endif
#ifdef USE_COLOR
	vColor *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.xyz *= instanceColor.xyz;
#endif`,xm=`#define PI 3.141592653589793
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
} // validated`,Mm=`#ifdef ENVMAP_TYPE_CUBE_UV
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
#endif`,bm=`vec3 transformedNormal = objectNormal;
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
#endif`,Em=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,Sm=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,Tm=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,wm=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,Am="gl_FragColor = linearToOutputTexel( gl_FragColor );",Rm=`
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
}`,Cm=`#ifdef USE_ENVMAP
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
#endif`,Pm=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform float flipEnvMap;
	#ifdef ENVMAP_TYPE_CUBE
		uniform samplerCube envMap;
	#else
		uniform sampler2D envMap;
	#endif
	
#endif`,Im=`#ifdef USE_ENVMAP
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
#endif`,Lm=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,Dm=`#ifdef USE_ENVMAP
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
#endif`,Um=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,Nm=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,Om=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,Fm=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,zm=`#ifdef USE_GRADIENTMAP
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
}`,Bm=`#ifdef USE_LIGHTMAP
	vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
	vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
	reflectedLight.indirectDiffuse += lightMapIrradiance;
#endif`,km=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,Hm=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,Vm=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,Gm=`uniform bool receiveShadow;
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
#endif`,Wm=`#ifdef USE_ENVMAP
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
#endif`,Xm=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,qm=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,Ym=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,Zm=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,Jm=`PhysicalMaterial material;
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
#endif`,$m=`struct PhysicalMaterial {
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
}`,Km=`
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
#endif`,jm=`#if defined( RE_IndirectDiffuse )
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
#endif`,Qm=`#if defined( RE_IndirectDiffuse )
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,eg=`#if defined( USE_LOGDEPTHBUF ) && defined( USE_LOGDEPTHBUF_EXT )
	gl_FragDepthEXT = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,tg=`#if defined( USE_LOGDEPTHBUF ) && defined( USE_LOGDEPTHBUF_EXT )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,ng=`#ifdef USE_LOGDEPTHBUF
	#ifdef USE_LOGDEPTHBUF_EXT
		varying float vFragDepth;
		varying float vIsPerspective;
	#else
		uniform float logDepthBufFC;
	#endif
#endif`,ig=`#ifdef USE_LOGDEPTHBUF
	#ifdef USE_LOGDEPTHBUF_EXT
		vFragDepth = 1.0 + gl_Position.w;
		vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
	#else
		if ( isPerspectiveMatrix( projectionMatrix ) ) {
			gl_Position.z = log2( max( EPSILON, gl_Position.w + 1.0 ) ) * logDepthBufFC - 1.0;
			gl_Position.z *= gl_Position.w;
		}
	#endif
#endif`,sg=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = vec4( mix( pow( sampledDiffuseColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), sampledDiffuseColor.rgb * 0.0773993808, vec3( lessThanEqual( sampledDiffuseColor.rgb, vec3( 0.04045 ) ) ) ), sampledDiffuseColor.w );
	
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,rg=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,og=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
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
#endif`,ag=`#if defined( USE_POINTS_UV )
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
#endif`,lg=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,cg=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,hg=`#if defined( USE_MORPHCOLORS ) && defined( MORPHTARGETS_TEXTURE )
	vColor *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,ug=`#ifdef USE_MORPHNORMALS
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
#endif`,fg=`#ifdef USE_MORPHTARGETS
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
#endif`,dg=`#ifdef USE_MORPHTARGETS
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
#endif`,pg=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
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
vec3 nonPerturbedNormal = normal;`,mg=`#ifdef USE_NORMALMAP_OBJECTSPACE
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
#endif`,gg=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,_g=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,yg=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
	#endif
#endif`,vg=`#ifdef USE_NORMALMAP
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
#endif`,xg=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,Mg=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,bg=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,Eg=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,Sg=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,Tg=`vec3 packNormalToRGB( const in vec3 normal ) {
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
}`,wg=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,Ag=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,Rg=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,Cg=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,Pg=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,Ig=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,Lg=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,Dg=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,Ug=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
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
#endif`,Ng=`float getShadowMask() {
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
}`,Og=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,Fg=`#ifdef USE_SKINNING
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
#endif`,zg=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,Bg=`#ifdef USE_SKINNING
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
#endif`,kg=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,Hg=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,Vg=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,Gg=`#ifndef saturate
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
vec3 CustomToneMapping( vec3 color ) { return color; }`,Wg=`#ifdef USE_TRANSMISSION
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
#endif`,Xg=`#ifdef USE_TRANSMISSION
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
#endif`,qg=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,Yg=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,Zg=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,Jg=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,$g=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,Kg=`uniform sampler2D t2D;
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
}`,jg=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,Qg=`#ifdef ENVMAP_TYPE_CUBE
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
}`,e_=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,t_=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,n_=`#include <common>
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
}`,i_=`#if DEPTH_PACKING == 3200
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
}`,s_=`#define DISTANCE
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
}`,r_=`#define DISTANCE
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
}`,o_=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,a_=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,l_=`uniform float scale;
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
}`,c_=`uniform vec3 diffuse;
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
}`,h_=`#include <common>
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
}`,u_=`uniform vec3 diffuse;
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
}`,f_=`#define LAMBERT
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
}`,d_=`#define LAMBERT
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
}`,p_=`#define MATCAP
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
}`,m_=`#define MATCAP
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
}`,g_=`#define NORMAL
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
}`,__=`#define NORMAL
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
}`,y_=`#define PHONG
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
}`,v_=`#define PHONG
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
}`,x_=`#define STANDARD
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
}`,M_=`#define STANDARD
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
}`,b_=`#define TOON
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
}`,E_=`#define TOON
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
}`,S_=`uniform float size;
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
}`,T_=`uniform vec3 diffuse;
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
}`,w_=`#include <common>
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
}`,A_=`uniform vec3 color;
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
}`,R_=`uniform float rotation;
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
}`,C_=`uniform vec3 diffuse;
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
}`,$e={alphahash_fragment:K0,alphahash_pars_fragment:j0,alphamap_fragment:Q0,alphamap_pars_fragment:em,alphatest_fragment:tm,alphatest_pars_fragment:nm,aomap_fragment:im,aomap_pars_fragment:sm,batching_pars_vertex:rm,batching_vertex:om,begin_vertex:am,beginnormal_vertex:lm,bsdfs:cm,iridescence_fragment:hm,bumpmap_pars_fragment:um,clipping_planes_fragment:fm,clipping_planes_pars_fragment:dm,clipping_planes_pars_vertex:pm,clipping_planes_vertex:mm,color_fragment:gm,color_pars_fragment:_m,color_pars_vertex:ym,color_vertex:vm,common:xm,cube_uv_reflection_fragment:Mm,defaultnormal_vertex:bm,displacementmap_pars_vertex:Em,displacementmap_vertex:Sm,emissivemap_fragment:Tm,emissivemap_pars_fragment:wm,colorspace_fragment:Am,colorspace_pars_fragment:Rm,envmap_fragment:Cm,envmap_common_pars_fragment:Pm,envmap_pars_fragment:Im,envmap_pars_vertex:Lm,envmap_physical_pars_fragment:Wm,envmap_vertex:Dm,fog_vertex:Um,fog_pars_vertex:Nm,fog_fragment:Om,fog_pars_fragment:Fm,gradientmap_pars_fragment:zm,lightmap_fragment:Bm,lightmap_pars_fragment:km,lights_lambert_fragment:Hm,lights_lambert_pars_fragment:Vm,lights_pars_begin:Gm,lights_toon_fragment:Xm,lights_toon_pars_fragment:qm,lights_phong_fragment:Ym,lights_phong_pars_fragment:Zm,lights_physical_fragment:Jm,lights_physical_pars_fragment:$m,lights_fragment_begin:Km,lights_fragment_maps:jm,lights_fragment_end:Qm,logdepthbuf_fragment:eg,logdepthbuf_pars_fragment:tg,logdepthbuf_pars_vertex:ng,logdepthbuf_vertex:ig,map_fragment:sg,map_pars_fragment:rg,map_particle_fragment:og,map_particle_pars_fragment:ag,metalnessmap_fragment:lg,metalnessmap_pars_fragment:cg,morphcolor_vertex:hg,morphnormal_vertex:ug,morphtarget_pars_vertex:fg,morphtarget_vertex:dg,normal_fragment_begin:pg,normal_fragment_maps:mg,normal_pars_fragment:gg,normal_pars_vertex:_g,normal_vertex:yg,normalmap_pars_fragment:vg,clearcoat_normal_fragment_begin:xg,clearcoat_normal_fragment_maps:Mg,clearcoat_pars_fragment:bg,iridescence_pars_fragment:Eg,opaque_fragment:Sg,packing:Tg,premultiplied_alpha_fragment:wg,project_vertex:Ag,dithering_fragment:Rg,dithering_pars_fragment:Cg,roughnessmap_fragment:Pg,roughnessmap_pars_fragment:Ig,shadowmap_pars_fragment:Lg,shadowmap_pars_vertex:Dg,shadowmap_vertex:Ug,shadowmask_pars_fragment:Ng,skinbase_vertex:Og,skinning_pars_vertex:Fg,skinning_vertex:zg,skinnormal_vertex:Bg,specularmap_fragment:kg,specularmap_pars_fragment:Hg,tonemapping_fragment:Vg,tonemapping_pars_fragment:Gg,transmission_fragment:Wg,transmission_pars_fragment:Xg,uv_pars_fragment:qg,uv_pars_vertex:Yg,uv_vertex:Zg,worldpos_vertex:Jg,background_vert:$g,background_frag:Kg,backgroundCube_vert:jg,backgroundCube_frag:Qg,cube_vert:e_,cube_frag:t_,depth_vert:n_,depth_frag:i_,distanceRGBA_vert:s_,distanceRGBA_frag:r_,equirect_vert:o_,equirect_frag:a_,linedashed_vert:l_,linedashed_frag:c_,meshbasic_vert:h_,meshbasic_frag:u_,meshlambert_vert:f_,meshlambert_frag:d_,meshmatcap_vert:p_,meshmatcap_frag:m_,meshnormal_vert:g_,meshnormal_frag:__,meshphong_vert:y_,meshphong_frag:v_,meshphysical_vert:x_,meshphysical_frag:M_,meshtoon_vert:b_,meshtoon_frag:E_,points_vert:S_,points_frag:T_,shadow_vert:w_,shadow_frag:A_,sprite_vert:R_,sprite_frag:C_},xe={common:{diffuse:{value:new ve(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new it},alphaMap:{value:null},alphaMapTransform:{value:new it},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new it}},envmap:{envMap:{value:null},flipEnvMap:{value:-1},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new it}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new it}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new it},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new it},normalScale:{value:new Y(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new it},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new it}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new it}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new it}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new ve(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMap:{value:[]},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotShadowMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMap:{value:[]},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null}},points:{diffuse:{value:new ve(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new it},alphaTest:{value:0},uvTransform:{value:new it}},sprite:{diffuse:{value:new ve(16777215)},opacity:{value:1},center:{value:new Y(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new it},alphaMap:{value:null},alphaMapTransform:{value:new it},alphaTest:{value:0}}},$n={basic:{uniforms:ln([xe.common,xe.specularmap,xe.envmap,xe.aomap,xe.lightmap,xe.fog]),vertexShader:$e.meshbasic_vert,fragmentShader:$e.meshbasic_frag},lambert:{uniforms:ln([xe.common,xe.specularmap,xe.envmap,xe.aomap,xe.lightmap,xe.emissivemap,xe.bumpmap,xe.normalmap,xe.displacementmap,xe.fog,xe.lights,{emissive:{value:new ve(0)}}]),vertexShader:$e.meshlambert_vert,fragmentShader:$e.meshlambert_frag},phong:{uniforms:ln([xe.common,xe.specularmap,xe.envmap,xe.aomap,xe.lightmap,xe.emissivemap,xe.bumpmap,xe.normalmap,xe.displacementmap,xe.fog,xe.lights,{emissive:{value:new ve(0)},specular:{value:new ve(1118481)},shininess:{value:30}}]),vertexShader:$e.meshphong_vert,fragmentShader:$e.meshphong_frag},standard:{uniforms:ln([xe.common,xe.envmap,xe.aomap,xe.lightmap,xe.emissivemap,xe.bumpmap,xe.normalmap,xe.displacementmap,xe.roughnessmap,xe.metalnessmap,xe.fog,xe.lights,{emissive:{value:new ve(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:$e.meshphysical_vert,fragmentShader:$e.meshphysical_frag},toon:{uniforms:ln([xe.common,xe.aomap,xe.lightmap,xe.emissivemap,xe.bumpmap,xe.normalmap,xe.displacementmap,xe.gradientmap,xe.fog,xe.lights,{emissive:{value:new ve(0)}}]),vertexShader:$e.meshtoon_vert,fragmentShader:$e.meshtoon_frag},matcap:{uniforms:ln([xe.common,xe.bumpmap,xe.normalmap,xe.displacementmap,xe.fog,{matcap:{value:null}}]),vertexShader:$e.meshmatcap_vert,fragmentShader:$e.meshmatcap_frag},points:{uniforms:ln([xe.points,xe.fog]),vertexShader:$e.points_vert,fragmentShader:$e.points_frag},dashed:{uniforms:ln([xe.common,xe.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:$e.linedashed_vert,fragmentShader:$e.linedashed_frag},depth:{uniforms:ln([xe.common,xe.displacementmap]),vertexShader:$e.depth_vert,fragmentShader:$e.depth_frag},normal:{uniforms:ln([xe.common,xe.bumpmap,xe.normalmap,xe.displacementmap,{opacity:{value:1}}]),vertexShader:$e.meshnormal_vert,fragmentShader:$e.meshnormal_frag},sprite:{uniforms:ln([xe.sprite,xe.fog]),vertexShader:$e.sprite_vert,fragmentShader:$e.sprite_frag},background:{uniforms:{uvTransform:{value:new it},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:$e.background_vert,fragmentShader:$e.background_frag},backgroundCube:{uniforms:{envMap:{value:null},flipEnvMap:{value:-1},backgroundBlurriness:{value:0},backgroundIntensity:{value:1}},vertexShader:$e.backgroundCube_vert,fragmentShader:$e.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:$e.cube_vert,fragmentShader:$e.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:$e.equirect_vert,fragmentShader:$e.equirect_frag},distanceRGBA:{uniforms:ln([xe.common,xe.displacementmap,{referencePosition:{value:new M},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:$e.distanceRGBA_vert,fragmentShader:$e.distanceRGBA_frag},shadow:{uniforms:ln([xe.lights,xe.fog,{color:{value:new ve(0)},opacity:{value:1}}]),vertexShader:$e.shadow_vert,fragmentShader:$e.shadow_frag}};$n.physical={uniforms:ln([$n.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new it},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new it},clearcoatNormalScale:{value:new Y(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new it},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new it},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new it},sheen:{value:0},sheenColor:{value:new ve(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new it},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new it},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new it},transmissionSamplerSize:{value:new Y},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new it},attenuationDistance:{value:0},attenuationColor:{value:new ve(0)},specularColor:{value:new ve(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new it},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new it},anisotropyVector:{value:new Y},anisotropyMap:{value:null},anisotropyMapTransform:{value:new it}}]),vertexShader:$e.meshphysical_vert,fragmentShader:$e.meshphysical_frag};var ta={r:0,b:0,g:0};function P_(n,e,t,i,s,r,o){let a=new ve(0),l=r===!0?0:1,h,c,f=null,u=0,d=null;function g(m,p){let x=!1,y=p.isScene===!0?p.background:null;y&&y.isTexture&&(y=(p.backgroundBlurriness>0?t:e).get(y)),y===null?_(a,l):y&&y.isColor&&(_(y,1),x=!0);let S=n.xr.getEnvironmentBlendMode();S==="additive"?i.buffers.color.setClear(0,0,0,1,o):S==="alpha-blend"&&i.buffers.color.setClear(0,0,0,0,o),(n.autoClear||x)&&n.clear(n.autoClearColor,n.autoClearDepth,n.autoClearStencil),y&&(y.isCubeTexture||y.mapping===Wa)?(c===void 0&&(c=new Qe(new Xn(1,1,1),new Ut({name:"BackgroundCubeMaterial",uniforms:nr($n.backgroundCube.uniforms),vertexShader:$n.backgroundCube.vertexShader,fragmentShader:$n.backgroundCube.fragmentShader,side:Ot,depthTest:!1,depthWrite:!1,fog:!1})),c.geometry.deleteAttribute("normal"),c.geometry.deleteAttribute("uv"),c.onBeforeRender=function(P,A,R){this.matrixWorld.copyPosition(R.matrixWorld)},Object.defineProperty(c.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),s.update(c)),c.material.uniforms.envMap.value=y,c.material.uniforms.flipEnvMap.value=y.isCubeTexture&&y.isRenderTargetTexture===!1?-1:1,c.material.uniforms.backgroundBlurriness.value=p.backgroundBlurriness,c.material.uniforms.backgroundIntensity.value=p.backgroundIntensity,c.material.toneMapped=ut.getTransfer(y.colorSpace)!==_t,(f!==y||u!==y.version||d!==n.toneMapping)&&(c.material.needsUpdate=!0,f=y,u=y.version,d=n.toneMapping),c.layers.enableAll(),m.unshift(c,c.geometry,c.material,0,0,null)):y&&y.isTexture&&(h===void 0&&(h=new Qe(new pn(2,2),new Ut({name:"BackgroundMaterial",uniforms:nr($n.background.uniforms),vertexShader:$n.background.vertexShader,fragmentShader:$n.background.fragmentShader,side:ei,depthTest:!1,depthWrite:!1,fog:!1})),h.geometry.deleteAttribute("normal"),Object.defineProperty(h.material,"map",{get:function(){return this.uniforms.t2D.value}}),s.update(h)),h.material.uniforms.t2D.value=y,h.material.uniforms.backgroundIntensity.value=p.backgroundIntensity,h.material.toneMapped=ut.getTransfer(y.colorSpace)!==_t,y.matrixAutoUpdate===!0&&y.updateMatrix(),h.material.uniforms.uvTransform.value.copy(y.matrix),(f!==y||u!==y.version||d!==n.toneMapping)&&(h.material.needsUpdate=!0,f=y,u=y.version,d=n.toneMapping),h.layers.enableAll(),m.unshift(h,h.geometry,h.material,0,0,null))}function _(m,p){m.getRGB(ta,sd(n)),i.buffers.color.setClear(ta.r,ta.g,ta.b,p,o)}return{getClearColor:function(){return a},setClearColor:function(m,p=1){a.set(m),l=p,_(a,l)},getClearAlpha:function(){return l},setClearAlpha:function(m){l=m,_(a,l)},render:g}}function I_(n,e,t,i){let s=n.getParameter(n.MAX_VERTEX_ATTRIBS),r=i.isWebGL2?null:e.get("OES_vertex_array_object"),o=i.isWebGL2||r!==null,a={},l=m(null),h=l,c=!1;function f(N,B,W,Q,j){let Z=!1;if(o){let re=_(Q,W,B);h!==re&&(h=re,d(h.object)),Z=p(N,Q,W,j),Z&&x(N,Q,W,j)}else{let re=B.wireframe===!0;(h.geometry!==Q.id||h.program!==W.id||h.wireframe!==re)&&(h.geometry=Q.id,h.program=W.id,h.wireframe=re,Z=!0)}j!==null&&t.update(j,n.ELEMENT_ARRAY_BUFFER),(Z||c)&&(c=!1,D(N,B,W,Q),j!==null&&n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,t.get(j).buffer))}function u(){return i.isWebGL2?n.createVertexArray():r.createVertexArrayOES()}function d(N){return i.isWebGL2?n.bindVertexArray(N):r.bindVertexArrayOES(N)}function g(N){return i.isWebGL2?n.deleteVertexArray(N):r.deleteVertexArrayOES(N)}function _(N,B,W){let Q=W.wireframe===!0,j=a[N.id];j===void 0&&(j={},a[N.id]=j);let Z=j[B.id];Z===void 0&&(Z={},j[B.id]=Z);let re=Z[Q];return re===void 0&&(re=m(u()),Z[Q]=re),re}function m(N){let B=[],W=[],Q=[];for(let j=0;j<s;j++)B[j]=0,W[j]=0,Q[j]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:B,enabledAttributes:W,attributeDivisors:Q,object:N,attributes:{},index:null}}function p(N,B,W,Q){let j=h.attributes,Z=B.attributes,re=0,ae=W.getAttributes();for(let be in ae)if(ae[be].location>=0){let oe=j[be],Ee=Z[be];if(Ee===void 0&&(be==="instanceMatrix"&&N.instanceMatrix&&(Ee=N.instanceMatrix),be==="instanceColor"&&N.instanceColor&&(Ee=N.instanceColor)),oe===void 0||oe.attribute!==Ee||Ee&&oe.data!==Ee.data)return!0;re++}return h.attributesNum!==re||h.index!==Q}function x(N,B,W,Q){let j={},Z=B.attributes,re=0,ae=W.getAttributes();for(let be in ae)if(ae[be].location>=0){let oe=Z[be];oe===void 0&&(be==="instanceMatrix"&&N.instanceMatrix&&(oe=N.instanceMatrix),be==="instanceColor"&&N.instanceColor&&(oe=N.instanceColor));let Ee={};Ee.attribute=oe,oe&&oe.data&&(Ee.data=oe.data),j[be]=Ee,re++}h.attributes=j,h.attributesNum=re,h.index=Q}function y(){let N=h.newAttributes;for(let B=0,W=N.length;B<W;B++)N[B]=0}function S(N){P(N,0)}function P(N,B){let W=h.newAttributes,Q=h.enabledAttributes,j=h.attributeDivisors;W[N]=1,Q[N]===0&&(n.enableVertexAttribArray(N),Q[N]=1),j[N]!==B&&((i.isWebGL2?n:e.get("ANGLE_instanced_arrays"))[i.isWebGL2?"vertexAttribDivisor":"vertexAttribDivisorANGLE"](N,B),j[N]=B)}function A(){let N=h.newAttributes,B=h.enabledAttributes;for(let W=0,Q=B.length;W<Q;W++)B[W]!==N[W]&&(n.disableVertexAttribArray(W),B[W]=0)}function R(N,B,W,Q,j,Z,re){re===!0?n.vertexAttribIPointer(N,B,W,j,Z):n.vertexAttribPointer(N,B,W,Q,j,Z)}function D(N,B,W,Q){if(i.isWebGL2===!1&&(N.isInstancedMesh||Q.isInstancedBufferGeometry)&&e.get("ANGLE_instanced_arrays")===null)return;y();let j=Q.attributes,Z=W.getAttributes(),re=B.defaultAttributeValues;for(let ae in Z){let be=Z[ae];if(be.location>=0){let q=j[ae];if(q===void 0&&(ae==="instanceMatrix"&&N.instanceMatrix&&(q=N.instanceMatrix),ae==="instanceColor"&&N.instanceColor&&(q=N.instanceColor)),q!==void 0){let oe=q.normalized,Ee=q.itemSize,Ie=t.get(q);if(Ie===void 0)continue;let Ae=Ie.buffer,ke=Ie.type,Ge=Ie.bytesPerElement,Pe=i.isWebGL2===!0&&(ke===n.INT||ke===n.UNSIGNED_INT||q.gpuType===qf);if(q.isInterleavedBufferAttribute){let We=q.data,U=We.stride,pe=q.offset;if(We.isInstancedInterleavedBuffer){for(let $=0;$<be.locationSize;$++)P(be.location+$,We.meshPerAttribute);N.isInstancedMesh!==!0&&Q._maxInstanceCount===void 0&&(Q._maxInstanceCount=We.meshPerAttribute*We.count)}else for(let $=0;$<be.locationSize;$++)S(be.location+$);n.bindBuffer(n.ARRAY_BUFFER,Ae);for(let $=0;$<be.locationSize;$++)R(be.location+$,Ee/be.locationSize,ke,oe,U*Ge,(pe+Ee/be.locationSize*$)*Ge,Pe)}else{if(q.isInstancedBufferAttribute){for(let We=0;We<be.locationSize;We++)P(be.location+We,q.meshPerAttribute);N.isInstancedMesh!==!0&&Q._maxInstanceCount===void 0&&(Q._maxInstanceCount=q.meshPerAttribute*q.count)}else for(let We=0;We<be.locationSize;We++)S(be.location+We);n.bindBuffer(n.ARRAY_BUFFER,Ae);for(let We=0;We<be.locationSize;We++)R(be.location+We,Ee/be.locationSize,ke,oe,Ee*Ge,Ee/be.locationSize*We*Ge,Pe)}}else if(re!==void 0){let oe=re[ae];if(oe!==void 0)switch(oe.length){case 2:n.vertexAttrib2fv(be.location,oe);break;case 3:n.vertexAttrib3fv(be.location,oe);break;case 4:n.vertexAttrib4fv(be.location,oe);break;default:n.vertexAttrib1fv(be.location,oe)}}}}A()}function v(){z();for(let N in a){let B=a[N];for(let W in B){let Q=B[W];for(let j in Q)g(Q[j].object),delete Q[j];delete B[W]}delete a[N]}}function b(N){if(a[N.id]===void 0)return;let B=a[N.id];for(let W in B){let Q=B[W];for(let j in Q)g(Q[j].object),delete Q[j];delete B[W]}delete a[N.id]}function L(N){for(let B in a){let W=a[B];if(W[N.id]===void 0)continue;let Q=W[N.id];for(let j in Q)g(Q[j].object),delete Q[j];delete W[N.id]}}function z(){J(),c=!0,h!==l&&(h=l,d(h.object))}function J(){l.geometry=null,l.program=null,l.wireframe=!1}return{setup:f,reset:z,resetDefaultState:J,dispose:v,releaseStatesOfGeometry:b,releaseStatesOfProgram:L,initAttributes:y,enableAttribute:S,disableUnusedAttributes:A}}function L_(n,e,t,i){let s=i.isWebGL2,r;function o(c){r=c}function a(c,f){n.drawArrays(r,c,f),t.update(f,r,1)}function l(c,f,u){if(u===0)return;let d,g;if(s)d=n,g="drawArraysInstanced";else if(d=e.get("ANGLE_instanced_arrays"),g="drawArraysInstancedANGLE",d===null){console.error("THREE.WebGLBufferRenderer: using THREE.InstancedBufferGeometry but hardware does not support extension ANGLE_instanced_arrays.");return}d[g](r,c,f,u),t.update(f,r,u)}function h(c,f,u){if(u===0)return;let d=e.get("WEBGL_multi_draw");if(d===null)for(let g=0;g<u;g++)this.render(c[g],f[g]);else{d.multiDrawArraysWEBGL(r,c,0,f,0,u);let g=0;for(let _=0;_<u;_++)g+=f[_];t.update(g,r,1)}}this.setMode=o,this.render=a,this.renderInstances=l,this.renderMultiDraw=h}function D_(n,e,t){let i;function s(){if(i!==void 0)return i;if(e.has("EXT_texture_filter_anisotropic")===!0){let R=e.get("EXT_texture_filter_anisotropic");i=n.getParameter(R.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else i=0;return i}function r(R){if(R==="highp"){if(n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.HIGH_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.HIGH_FLOAT).precision>0)return"highp";R="mediump"}return R==="mediump"&&n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.MEDIUM_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let o=typeof WebGL2RenderingContext<"u"&&n.constructor.name==="WebGL2RenderingContext",a=t.precision!==void 0?t.precision:"highp",l=r(a);l!==a&&(console.warn("THREE.WebGLRenderer:",a,"not supported, using",l,"instead."),a=l);let h=o||e.has("WEBGL_draw_buffers"),c=t.logarithmicDepthBuffer===!0,f=n.getParameter(n.MAX_TEXTURE_IMAGE_UNITS),u=n.getParameter(n.MAX_VERTEX_TEXTURE_IMAGE_UNITS),d=n.getParameter(n.MAX_TEXTURE_SIZE),g=n.getParameter(n.MAX_CUBE_MAP_TEXTURE_SIZE),_=n.getParameter(n.MAX_VERTEX_ATTRIBS),m=n.getParameter(n.MAX_VERTEX_UNIFORM_VECTORS),p=n.getParameter(n.MAX_VARYING_VECTORS),x=n.getParameter(n.MAX_FRAGMENT_UNIFORM_VECTORS),y=u>0,S=o||e.has("OES_texture_float"),P=y&&S,A=o?n.getParameter(n.MAX_SAMPLES):0;return{isWebGL2:o,drawBuffers:h,getMaxAnisotropy:s,getMaxPrecision:r,precision:a,logarithmicDepthBuffer:c,maxTextures:f,maxVertexTextures:u,maxTextureSize:d,maxCubemapSize:g,maxAttributes:_,maxVertexUniforms:m,maxVaryings:p,maxFragmentUniforms:x,vertexTextures:y,floatFragmentTextures:S,floatVertexTextures:P,maxSamples:A}}function U_(n){let e=this,t=null,i=0,s=!1,r=!1,o=new bn,a=new it,l={value:null,needsUpdate:!1};this.uniform=l,this.numPlanes=0,this.numIntersection=0,this.init=function(f,u){let d=f.length!==0||u||i!==0||s;return s=u,i=f.length,d},this.beginShadows=function(){r=!0,c(null)},this.endShadows=function(){r=!1},this.setGlobalState=function(f,u){t=c(f,u,0)},this.setState=function(f,u,d){let g=f.clippingPlanes,_=f.clipIntersection,m=f.clipShadows,p=n.get(f);if(!s||g===null||g.length===0||r&&!m)r?c(null):h();else{let x=r?0:i,y=x*4,S=p.clippingState||null;l.value=S,S=c(g,u,y,d);for(let P=0;P!==y;++P)S[P]=t[P];p.clippingState=S,this.numIntersection=_?this.numPlanes:0,this.numPlanes+=x}};function h(){l.value!==t&&(l.value=t,l.needsUpdate=i>0),e.numPlanes=i,e.numIntersection=0}function c(f,u,d,g){let _=f!==null?f.length:0,m=null;if(_!==0){if(m=l.value,g!==!0||m===null){let p=d+_*4,x=u.matrixWorldInverse;a.getNormalMatrix(x),(m===null||m.length<p)&&(m=new Float32Array(p));for(let y=0,S=d;y!==_;++y,S+=4)o.copy(f[y]).applyMatrix4(x,a),o.normal.toArray(m,S),m[S+3]=o.constant}l.value=m,l.needsUpdate=!0}return e.numPlanes=_,e.numIntersection=0,m}}function N_(n){let e=new WeakMap;function t(o,a){return a===gc?o.mapping=js:a===_c&&(o.mapping=Qs),o}function i(o){if(o&&o.isTexture){let a=o.mapping;if(a===gc||a===_c)if(e.has(o)){let l=e.get(o).texture;return t(l,o.mapping)}else{let l=o.image;if(l&&l.height>0){let h=new Tc(l.height/2);return h.fromEquirectangularTexture(n,o),e.set(o,h),o.addEventListener("dispose",s),t(h.texture,o.mapping)}else return null}}return o}function s(o){let a=o.target;a.removeEventListener("dispose",s);let l=e.get(a);l!==void 0&&(e.delete(a),l.dispose())}function r(){e=new WeakMap}return{get:i,dispose:r}}var ir=class extends wa{constructor(e=-1,t=1,i=1,s=-1,r=.1,o=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=i,this.bottom=s,this.near=r,this.far=o,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,i,s,r,o){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),i=(this.right+this.left)/2,s=(this.top+this.bottom)/2,r=i-e,o=i+e,a=s+t,l=s-t;if(this.view!==null&&this.view.enabled){let h=(this.right-this.left)/this.view.fullWidth/this.zoom,c=(this.top-this.bottom)/this.view.fullHeight/this.zoom;r+=h*this.view.offsetX,o=r+h*this.view.width,a-=c*this.view.offsetY,l=a-c*this.view.height}this.projectionMatrix.makeOrthographic(r,o,a,l,this.near,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}},Ys=4,lf=[.125,.215,.35,.446,.526,.582],os=20,nc=new ir,cf=new ve,ic=null,sc=0,rc=0,ss=(1+Math.sqrt(5))/2,Vs=1/ss,hf=[new M(1,1,1),new M(-1,1,1),new M(1,1,-1),new M(-1,1,-1),new M(0,ss,Vs),new M(0,ss,-Vs),new M(Vs,0,ss),new M(-Vs,0,ss),new M(ss,Vs,0),new M(-ss,Vs,0)],sr=class{constructor(e){this._renderer=e,this._pingPongRenderTarget=null,this._lodMax=0,this._cubeSize=0,this._lodPlanes=[],this._sizeLods=[],this._sigmas=[],this._blurMaterial=null,this._cubemapMaterial=null,this._equirectMaterial=null,this._compileMaterial(this._blurMaterial)}fromScene(e,t=0,i=.1,s=100){ic=this._renderer.getRenderTarget(),sc=this._renderer.getActiveCubeFace(),rc=this._renderer.getActiveMipmapLevel(),this._setSize(256);let r=this._allocateTargets();return r.depthBuffer=!0,this._sceneToCubeUV(e,i,s,r),t>0&&this._blur(r,0,0,t),this._applyPMREM(r),this._cleanup(r),r}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=df(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=ff(),this._compileMaterial(this._equirectMaterial))}dispose(){this._dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose()}_setSize(e){this._lodMax=Math.floor(Math.log2(e)),this._cubeSize=Math.pow(2,this._lodMax)}_dispose(){this._blurMaterial!==null&&this._blurMaterial.dispose(),this._pingPongRenderTarget!==null&&this._pingPongRenderTarget.dispose();for(let e=0;e<this._lodPlanes.length;e++)this._lodPlanes[e].dispose()}_cleanup(e){this._renderer.setRenderTarget(ic,sc,rc),e.scissorTest=!1,na(e,0,0,e.width,e.height)}_fromTexture(e,t){e.mapping===js||e.mapping===Qs?this._setSize(e.image.length===0?16:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4),ic=this._renderer.getRenderTarget(),sc=this._renderer.getActiveCubeFace(),rc=this._renderer.getActiveMipmapLevel();let i=t||this._allocateTargets();return this._textureToCubeUV(e,i),this._applyPMREM(i),this._cleanup(i),i}_allocateTargets(){let e=3*Math.max(this._cubeSize,112),t=4*this._cubeSize,i={magFilter:In,minFilter:In,generateMipmaps:!1,type:En,format:Wn,colorSpace:yi,depthBuffer:!1},s=uf(e,t,i);if(this._pingPongRenderTarget===null||this._pingPongRenderTarget.width!==e||this._pingPongRenderTarget.height!==t){this._pingPongRenderTarget!==null&&this._dispose(),this._pingPongRenderTarget=uf(e,t,i);let{_lodMax:r}=this;({sizeLods:this._sizeLods,lodPlanes:this._lodPlanes,sigmas:this._sigmas}=O_(r)),this._blurMaterial=F_(r,e,t)}return s}_compileMaterial(e){let t=new Qe(this._lodPlanes[0],e);this._renderer.compile(t,nc)}_sceneToCubeUV(e,t,i,s){let a=new jt(90,1,t,i),l=[1,-1,1,1,1,1],h=[1,1,1,-1,-1,-1],c=this._renderer,f=c.autoClear,u=c.toneMapping;c.getClearColor(cf),c.toneMapping=zi,c.autoClear=!1;let d=new Gt({name:"PMREM.Background",side:Ot,depthWrite:!1,depthTest:!1}),g=new Qe(new Xn,d),_=!1,m=e.background;m?m.isColor&&(d.color.copy(m),e.background=null,_=!0):(d.color.copy(cf),_=!0);for(let p=0;p<6;p++){let x=p%3;x===0?(a.up.set(0,l[p],0),a.lookAt(h[p],0,0)):x===1?(a.up.set(0,0,l[p]),a.lookAt(0,h[p],0)):(a.up.set(0,l[p],0),a.lookAt(0,0,h[p]));let y=this._cubeSize;na(s,x*y,p>2?y:0,y,y),c.setRenderTarget(s),_&&c.render(g,a),c.render(e,a)}g.geometry.dispose(),g.material.dispose(),c.toneMapping=u,c.autoClear=f,e.background=m}_textureToCubeUV(e,t){let i=this._renderer,s=e.mapping===js||e.mapping===Qs;s?(this._cubemapMaterial===null&&(this._cubemapMaterial=df()),this._cubemapMaterial.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):this._equirectMaterial===null&&(this._equirectMaterial=ff());let r=s?this._cubemapMaterial:this._equirectMaterial,o=new Qe(this._lodPlanes[0],r),a=r.uniforms;a.envMap.value=e;let l=this._cubeSize;na(t,0,0,3*l,2*l),i.setRenderTarget(t),i.render(o,nc)}_applyPMREM(e){let t=this._renderer,i=t.autoClear;t.autoClear=!1;for(let s=1;s<this._lodPlanes.length;s++){let r=Math.sqrt(this._sigmas[s]*this._sigmas[s]-this._sigmas[s-1]*this._sigmas[s-1]),o=hf[(s-1)%hf.length];this._blur(e,s-1,s,r,o)}t.autoClear=i}_blur(e,t,i,s,r){let o=this._pingPongRenderTarget;this._halfBlur(e,o,t,i,s,"latitudinal",r),this._halfBlur(o,e,i,i,s,"longitudinal",r)}_halfBlur(e,t,i,s,r,o,a){let l=this._renderer,h=this._blurMaterial;o!=="latitudinal"&&o!=="longitudinal"&&console.error("blur direction must be either latitudinal or longitudinal!");let c=3,f=new Qe(this._lodPlanes[s],h),u=h.uniforms,d=this._sizeLods[i]-1,g=isFinite(r)?Math.PI/(2*d):2*Math.PI/(2*os-1),_=r/g,m=isFinite(r)?1+Math.floor(c*_):os;m>os&&console.warn(`sigmaRadians, ${r}, is too large and will clip, as it requested ${m} samples when the maximum is set to ${os}`);let p=[],x=0;for(let R=0;R<os;++R){let D=R/_,v=Math.exp(-D*D/2);p.push(v),R===0?x+=v:R<m&&(x+=2*v)}for(let R=0;R<p.length;R++)p[R]=p[R]/x;u.envMap.value=e.texture,u.samples.value=m,u.weights.value=p,u.latitudinal.value=o==="latitudinal",a&&(u.poleAxis.value=a);let{_lodMax:y}=this;u.dTheta.value=g,u.mipInt.value=y-i;let S=this._sizeLods[s],P=3*S*(s>y-Ys?s-y+Ys:0),A=4*(this._cubeSize-S);na(t,P,A,3*S,2*S),l.setRenderTarget(t),l.render(f,nc)}};function O_(n){let e=[],t=[],i=[],s=n,r=n-Ys+1+lf.length;for(let o=0;o<r;o++){let a=Math.pow(2,s);t.push(a);let l=1/a;o>n-Ys?l=lf[o-n+Ys-1]:o===0&&(l=0),i.push(l);let h=1/(a-2),c=-h,f=1+h,u=[c,c,f,c,f,f,c,c,f,f,c,f],d=6,g=6,_=3,m=2,p=1,x=new Float32Array(_*g*d),y=new Float32Array(m*g*d),S=new Float32Array(p*g*d);for(let A=0;A<d;A++){let R=A%3*2/3-1,D=A>2?0:-1,v=[R,D,0,R+2/3,D,0,R+2/3,D+1,0,R,D,0,R+2/3,D+1,0,R,D+1,0];x.set(v,_*g*A),y.set(u,m*g*A);let b=[A,A,A,A,A,A];S.set(b,p*g*A)}let P=new Mt;P.setAttribute("position",new Qt(x,_)),P.setAttribute("uv",new Qt(y,m)),P.setAttribute("faceIndex",new Qt(S,p)),e.push(P),s>Ys&&s--}return{lodPlanes:e,sizeLods:t,sigmas:i}}function uf(n,e,t){let i=new qt(n,e,t);return i.texture.mapping=Wa,i.texture.name="PMREM.cubeUv",i.scissorTest=!0,i}function na(n,e,t,i,s){n.viewport.set(e,t,i,s),n.scissor.set(e,t,i,s)}function F_(n,e,t){let i=new Float32Array(os),s=new M(0,1,0);return new Ut({name:"SphericalGaussianBlur",defines:{n:os,CUBEUV_TEXEL_WIDTH:1/e,CUBEUV_TEXEL_HEIGHT:1/t,CUBEUV_MAX_MIP:`${n}.0`},uniforms:{envMap:{value:null},samples:{value:1},weights:{value:i},latitudinal:{value:!1},dTheta:{value:0},mipInt:{value:0},poleAxis:{value:s}},vertexShader:dh(),fragmentShader:`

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
		`,blending:jn,depthTest:!1,depthWrite:!1})}function ff(){return new Ut({name:"EquirectangularToCubeUV",uniforms:{envMap:{value:null}},vertexShader:dh(),fragmentShader:`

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
		`,blending:jn,depthTest:!1,depthWrite:!1})}function df(){return new Ut({name:"CubemapToCubeUV",uniforms:{envMap:{value:null},flipEnvMap:{value:-1}},vertexShader:dh(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			uniform float flipEnvMap;

			varying vec3 vOutputDirection;

			uniform samplerCube envMap;

			void main() {

				gl_FragColor = textureCube( envMap, vec3( flipEnvMap * vOutputDirection.x, vOutputDirection.yz ) );

			}
		`,blending:jn,depthTest:!1,depthWrite:!1})}function dh(){return`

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
	`}function z_(n){let e=new WeakMap,t=null;function i(a){if(a&&a.isTexture){let l=a.mapping,h=l===gc||l===_c,c=l===js||l===Qs;if(h||c)if(a.isRenderTargetTexture&&a.needsPMREMUpdate===!0){a.needsPMREMUpdate=!1;let f=e.get(a);return t===null&&(t=new sr(n)),f=h?t.fromEquirectangular(a,f):t.fromCubemap(a,f),e.set(a,f),f.texture}else{if(e.has(a))return e.get(a).texture;{let f=a.image;if(h&&f&&f.height>0||c&&f&&s(f)){t===null&&(t=new sr(n));let u=h?t.fromEquirectangular(a):t.fromCubemap(a);return e.set(a,u),a.addEventListener("dispose",r),u.texture}else return null}}}return a}function s(a){let l=0,h=6;for(let c=0;c<h;c++)a[c]!==void 0&&l++;return l===h}function r(a){let l=a.target;l.removeEventListener("dispose",r);let h=e.get(l);h!==void 0&&(e.delete(l),h.dispose())}function o(){e=new WeakMap,t!==null&&(t.dispose(),t=null)}return{get:i,dispose:o}}function B_(n){let e={};function t(i){if(e[i]!==void 0)return e[i];let s;switch(i){case"WEBGL_depth_texture":s=n.getExtension("WEBGL_depth_texture")||n.getExtension("MOZ_WEBGL_depth_texture")||n.getExtension("WEBKIT_WEBGL_depth_texture");break;case"EXT_texture_filter_anisotropic":s=n.getExtension("EXT_texture_filter_anisotropic")||n.getExtension("MOZ_EXT_texture_filter_anisotropic")||n.getExtension("WEBKIT_EXT_texture_filter_anisotropic");break;case"WEBGL_compressed_texture_s3tc":s=n.getExtension("WEBGL_compressed_texture_s3tc")||n.getExtension("MOZ_WEBGL_compressed_texture_s3tc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_s3tc");break;case"WEBGL_compressed_texture_pvrtc":s=n.getExtension("WEBGL_compressed_texture_pvrtc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_pvrtc");break;default:s=n.getExtension(i)}return e[i]=s,s}return{has:function(i){return t(i)!==null},init:function(i){i.isWebGL2?(t("EXT_color_buffer_float"),t("WEBGL_clip_cull_distance")):(t("WEBGL_depth_texture"),t("OES_texture_float"),t("OES_texture_half_float"),t("OES_texture_half_float_linear"),t("OES_standard_derivatives"),t("OES_element_index_uint"),t("OES_vertex_array_object"),t("ANGLE_instanced_arrays")),t("OES_texture_float_linear"),t("EXT_color_buffer_half_float"),t("WEBGL_multisampled_render_to_texture")},get:function(i){let s=t(i);return s===null&&console.warn("THREE.WebGLRenderer: "+i+" extension not supported."),s}}}function k_(n,e,t,i){let s={},r=new WeakMap;function o(f){let u=f.target;u.index!==null&&e.remove(u.index);for(let g in u.attributes)e.remove(u.attributes[g]);for(let g in u.morphAttributes){let _=u.morphAttributes[g];for(let m=0,p=_.length;m<p;m++)e.remove(_[m])}u.removeEventListener("dispose",o),delete s[u.id];let d=r.get(u);d&&(e.remove(d),r.delete(u)),i.releaseStatesOfGeometry(u),u.isInstancedBufferGeometry===!0&&delete u._maxInstanceCount,t.memory.geometries--}function a(f,u){return s[u.id]===!0||(u.addEventListener("dispose",o),s[u.id]=!0,t.memory.geometries++),u}function l(f){let u=f.attributes;for(let g in u)e.update(u[g],n.ARRAY_BUFFER);let d=f.morphAttributes;for(let g in d){let _=d[g];for(let m=0,p=_.length;m<p;m++)e.update(_[m],n.ARRAY_BUFFER)}}function h(f){let u=[],d=f.index,g=f.attributes.position,_=0;if(d!==null){let x=d.array;_=d.version;for(let y=0,S=x.length;y<S;y+=3){let P=x[y+0],A=x[y+1],R=x[y+2];u.push(P,A,A,R,R,P)}}else if(g!==void 0){let x=g.array;_=g.version;for(let y=0,S=x.length/3-1;y<S;y+=3){let P=y+0,A=y+1,R=y+2;u.push(P,A,A,R,R,P)}}else return;let m=new(nd(u)?Ta:Sa)(u,1);m.version=_;let p=r.get(f);p&&e.remove(p),r.set(f,m)}function c(f){let u=r.get(f);if(u){let d=f.index;d!==null&&u.version<d.version&&h(f)}else h(f);return r.get(f)}return{get:a,update:l,getWireframeAttribute:c}}function H_(n,e,t,i){let s=i.isWebGL2,r;function o(d){r=d}let a,l;function h(d){a=d.type,l=d.bytesPerElement}function c(d,g){n.drawElements(r,g,a,d*l),t.update(g,r,1)}function f(d,g,_){if(_===0)return;let m,p;if(s)m=n,p="drawElementsInstanced";else if(m=e.get("ANGLE_instanced_arrays"),p="drawElementsInstancedANGLE",m===null){console.error("THREE.WebGLIndexedBufferRenderer: using THREE.InstancedBufferGeometry but hardware does not support extension ANGLE_instanced_arrays.");return}m[p](r,g,a,d*l,_),t.update(g,r,_)}function u(d,g,_){if(_===0)return;let m=e.get("WEBGL_multi_draw");if(m===null)for(let p=0;p<_;p++)this.render(d[p]/l,g[p]);else{m.multiDrawElementsWEBGL(r,g,0,a,d,0,_);let p=0;for(let x=0;x<_;x++)p+=g[x];t.update(p,r,1)}}this.setMode=o,this.setIndex=h,this.render=c,this.renderInstances=f,this.renderMultiDraw=u}function V_(n){let e={geometries:0,textures:0},t={frame:0,calls:0,triangles:0,points:0,lines:0};function i(r,o,a){switch(t.calls++,o){case n.TRIANGLES:t.triangles+=a*(r/3);break;case n.LINES:t.lines+=a*(r/2);break;case n.LINE_STRIP:t.lines+=a*(r-1);break;case n.LINE_LOOP:t.lines+=a*r;break;case n.POINTS:t.points+=a*r;break;default:console.error("THREE.WebGLInfo: Unknown draw mode:",o);break}}function s(){t.calls=0,t.triangles=0,t.points=0,t.lines=0}return{memory:e,render:t,programs:null,autoReset:!0,reset:s,update:i}}function G_(n,e){return n[0]-e[0]}function W_(n,e){return Math.abs(e[1])-Math.abs(n[1])}function X_(n,e,t){let i={},s=new Float32Array(8),r=new WeakMap,o=new Et,a=[];for(let h=0;h<8;h++)a[h]=[h,0];function l(h,c,f){let u=h.morphTargetInfluences;if(e.isWebGL2===!0){let d=c.morphAttributes.position||c.morphAttributes.normal||c.morphAttributes.color,g=d!==void 0?d.length:0,_=r.get(c);if(_===void 0||_.count!==g){let N=function(){z.dispose(),r.delete(c),c.removeEventListener("dispose",N)};_!==void 0&&_.texture.dispose();let x=c.morphAttributes.position!==void 0,y=c.morphAttributes.normal!==void 0,S=c.morphAttributes.color!==void 0,P=c.morphAttributes.position||[],A=c.morphAttributes.normal||[],R=c.morphAttributes.color||[],D=0;x===!0&&(D=1),y===!0&&(D=2),S===!0&&(D=3);let v=c.attributes.position.count*D,b=1;v>e.maxTextureSize&&(b=Math.ceil(v/e.maxTextureSize),v=e.maxTextureSize);let L=new Float32Array(v*b*4*g),z=new ba(L,v,b,g);z.type=Ni,z.needsUpdate=!0;let J=D*4;for(let B=0;B<g;B++){let W=P[B],Q=A[B],j=R[B],Z=v*b*4*B;for(let re=0;re<W.count;re++){let ae=re*J;x===!0&&(o.fromBufferAttribute(W,re),L[Z+ae+0]=o.x,L[Z+ae+1]=o.y,L[Z+ae+2]=o.z,L[Z+ae+3]=0),y===!0&&(o.fromBufferAttribute(Q,re),L[Z+ae+4]=o.x,L[Z+ae+5]=o.y,L[Z+ae+6]=o.z,L[Z+ae+7]=0),S===!0&&(o.fromBufferAttribute(j,re),L[Z+ae+8]=o.x,L[Z+ae+9]=o.y,L[Z+ae+10]=o.z,L[Z+ae+11]=j.itemSize===4?o.w:1)}}_={count:g,texture:z,size:new Y(v,b)},r.set(c,_),c.addEventListener("dispose",N)}let m=0;for(let x=0;x<u.length;x++)m+=u[x];let p=c.morphTargetsRelative?1:1-m;f.getUniforms().setValue(n,"morphTargetBaseInfluence",p),f.getUniforms().setValue(n,"morphTargetInfluences",u),f.getUniforms().setValue(n,"morphTargetsTexture",_.texture,t),f.getUniforms().setValue(n,"morphTargetsTextureSize",_.size)}else{let d=u===void 0?0:u.length,g=i[c.id];if(g===void 0||g.length!==d){g=[];for(let y=0;y<d;y++)g[y]=[y,0];i[c.id]=g}for(let y=0;y<d;y++){let S=g[y];S[0]=y,S[1]=u[y]}g.sort(W_);for(let y=0;y<8;y++)y<d&&g[y][1]?(a[y][0]=g[y][0],a[y][1]=g[y][1]):(a[y][0]=Number.MAX_SAFE_INTEGER,a[y][1]=0);a.sort(G_);let _=c.morphAttributes.position,m=c.morphAttributes.normal,p=0;for(let y=0;y<8;y++){let S=a[y],P=S[0],A=S[1];P!==Number.MAX_SAFE_INTEGER&&A?(_&&c.getAttribute("morphTarget"+y)!==_[P]&&c.setAttribute("morphTarget"+y,_[P]),m&&c.getAttribute("morphNormal"+y)!==m[P]&&c.setAttribute("morphNormal"+y,m[P]),s[y]=A,p+=A):(_&&c.hasAttribute("morphTarget"+y)===!0&&c.deleteAttribute("morphTarget"+y),m&&c.hasAttribute("morphNormal"+y)===!0&&c.deleteAttribute("morphNormal"+y),s[y]=0)}let x=c.morphTargetsRelative?1:1-p;f.getUniforms().setValue(n,"morphTargetBaseInfluence",x),f.getUniforms().setValue(n,"morphTargetInfluences",s)}}return{update:l}}function q_(n,e,t,i){let s=new WeakMap;function r(l){let h=i.render.frame,c=l.geometry,f=e.get(l,c);if(s.get(f)!==h&&(e.update(f),s.set(f,h)),l.isInstancedMesh&&(l.hasEventListener("dispose",a)===!1&&l.addEventListener("dispose",a),s.get(l)!==h&&(t.update(l.instanceMatrix,n.ARRAY_BUFFER),l.instanceColor!==null&&t.update(l.instanceColor,n.ARRAY_BUFFER),s.set(l,h))),l.isSkinnedMesh){let u=l.skeleton;s.get(u)!==h&&(u.update(),s.set(u,h))}return f}function o(){s=new WeakMap}function a(l){let h=l.target;h.removeEventListener("dispose",a),t.remove(h.instanceMatrix),h.instanceColor!==null&&t.remove(h.instanceColor)}return{update:r,dispose:o}}var Ra=class extends Ln{constructor(e,t,i,s,r,o,a,l,h,c){if(c=c!==void 0?c:cs,c!==cs&&c!==er)throw new Error("DepthTexture format must be either THREE.DepthFormat or THREE.DepthStencilFormat");i===void 0&&c===cs&&(i=Ui),i===void 0&&c===er&&(i=ls),super(null,s,r,o,a,l,c,i,h),this.isDepthTexture=!0,this.image={width:e,height:t},this.magFilter=a!==void 0?a:cn,this.minFilter=l!==void 0?l:cn,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.compareFunction=e.compareFunction,this}toJSON(e){let t=super.toJSON(e);return this.compareFunction!==null&&(t.compareFunction=this.compareFunction),t}},od=new Ln,ad=new Ra(1,1);ad.compareFunction=td;var ld=new ba,cd=new Ec,hd=new Aa,pf=[],mf=[],gf=new Float32Array(16),_f=new Float32Array(9),yf=new Float32Array(4);function fr(n,e,t){let i=n[0];if(i<=0||i>0)return n;let s=e*t,r=pf[s];if(r===void 0&&(r=new Float32Array(s),pf[s]=r),e!==0){i.toArray(r,0);for(let o=1,a=0;o!==e;++o)a+=t,n[o].toArray(r,a)}return r}function Ft(n,e){if(n.length!==e.length)return!1;for(let t=0,i=n.length;t<i;t++)if(n[t]!==e[t])return!1;return!0}function zt(n,e){for(let t=0,i=e.length;t<i;t++)n[t]=e[t]}function Ya(n,e){let t=mf[e];t===void 0&&(t=new Int32Array(e),mf[e]=t);for(let i=0;i!==e;++i)t[i]=n.allocateTextureUnit();return t}function Y_(n,e){let t=this.cache;t[0]!==e&&(n.uniform1f(this.addr,e),t[0]=e)}function Z_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2f(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Ft(t,e))return;n.uniform2fv(this.addr,e),zt(t,e)}}function J_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3f(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else if(e.r!==void 0)(t[0]!==e.r||t[1]!==e.g||t[2]!==e.b)&&(n.uniform3f(this.addr,e.r,e.g,e.b),t[0]=e.r,t[1]=e.g,t[2]=e.b);else{if(Ft(t,e))return;n.uniform3fv(this.addr,e),zt(t,e)}}function $_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4f(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Ft(t,e))return;n.uniform4fv(this.addr,e),zt(t,e)}}function K_(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Ft(t,e))return;n.uniformMatrix2fv(this.addr,!1,e),zt(t,e)}else{if(Ft(t,i))return;yf.set(i),n.uniformMatrix2fv(this.addr,!1,yf),zt(t,i)}}function j_(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Ft(t,e))return;n.uniformMatrix3fv(this.addr,!1,e),zt(t,e)}else{if(Ft(t,i))return;_f.set(i),n.uniformMatrix3fv(this.addr,!1,_f),zt(t,i)}}function Q_(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Ft(t,e))return;n.uniformMatrix4fv(this.addr,!1,e),zt(t,e)}else{if(Ft(t,i))return;gf.set(i),n.uniformMatrix4fv(this.addr,!1,gf),zt(t,i)}}function ey(n,e){let t=this.cache;t[0]!==e&&(n.uniform1i(this.addr,e),t[0]=e)}function ty(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2i(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Ft(t,e))return;n.uniform2iv(this.addr,e),zt(t,e)}}function ny(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3i(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Ft(t,e))return;n.uniform3iv(this.addr,e),zt(t,e)}}function iy(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4i(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Ft(t,e))return;n.uniform4iv(this.addr,e),zt(t,e)}}function sy(n,e){let t=this.cache;t[0]!==e&&(n.uniform1ui(this.addr,e),t[0]=e)}function ry(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2ui(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Ft(t,e))return;n.uniform2uiv(this.addr,e),zt(t,e)}}function oy(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3ui(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Ft(t,e))return;n.uniform3uiv(this.addr,e),zt(t,e)}}function ay(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4ui(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Ft(t,e))return;n.uniform4uiv(this.addr,e),zt(t,e)}}function ly(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s);let r=this.type===n.SAMPLER_2D_SHADOW?ad:od;t.setTexture2D(e||r,s)}function cy(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture3D(e||cd,s)}function hy(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTextureCube(e||hd,s)}function uy(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture2DArray(e||ld,s)}function fy(n){switch(n){case 5126:return Y_;case 35664:return Z_;case 35665:return J_;case 35666:return $_;case 35674:return K_;case 35675:return j_;case 35676:return Q_;case 5124:case 35670:return ey;case 35667:case 35671:return ty;case 35668:case 35672:return ny;case 35669:case 35673:return iy;case 5125:return sy;case 36294:return ry;case 36295:return oy;case 36296:return ay;case 35678:case 36198:case 36298:case 36306:case 35682:return ly;case 35679:case 36299:case 36307:return cy;case 35680:case 36300:case 36308:case 36293:return hy;case 36289:case 36303:case 36311:case 36292:return uy}}function dy(n,e){n.uniform1fv(this.addr,e)}function py(n,e){let t=fr(e,this.size,2);n.uniform2fv(this.addr,t)}function my(n,e){let t=fr(e,this.size,3);n.uniform3fv(this.addr,t)}function gy(n,e){let t=fr(e,this.size,4);n.uniform4fv(this.addr,t)}function _y(n,e){let t=fr(e,this.size,4);n.uniformMatrix2fv(this.addr,!1,t)}function yy(n,e){let t=fr(e,this.size,9);n.uniformMatrix3fv(this.addr,!1,t)}function vy(n,e){let t=fr(e,this.size,16);n.uniformMatrix4fv(this.addr,!1,t)}function xy(n,e){n.uniform1iv(this.addr,e)}function My(n,e){n.uniform2iv(this.addr,e)}function by(n,e){n.uniform3iv(this.addr,e)}function Ey(n,e){n.uniform4iv(this.addr,e)}function Sy(n,e){n.uniform1uiv(this.addr,e)}function Ty(n,e){n.uniform2uiv(this.addr,e)}function wy(n,e){n.uniform3uiv(this.addr,e)}function Ay(n,e){n.uniform4uiv(this.addr,e)}function Ry(n,e,t){let i=this.cache,s=e.length,r=Ya(t,s);Ft(i,r)||(n.uniform1iv(this.addr,r),zt(i,r));for(let o=0;o!==s;++o)t.setTexture2D(e[o]||od,r[o])}function Cy(n,e,t){let i=this.cache,s=e.length,r=Ya(t,s);Ft(i,r)||(n.uniform1iv(this.addr,r),zt(i,r));for(let o=0;o!==s;++o)t.setTexture3D(e[o]||cd,r[o])}function Py(n,e,t){let i=this.cache,s=e.length,r=Ya(t,s);Ft(i,r)||(n.uniform1iv(this.addr,r),zt(i,r));for(let o=0;o!==s;++o)t.setTextureCube(e[o]||hd,r[o])}function Iy(n,e,t){let i=this.cache,s=e.length,r=Ya(t,s);Ft(i,r)||(n.uniform1iv(this.addr,r),zt(i,r));for(let o=0;o!==s;++o)t.setTexture2DArray(e[o]||ld,r[o])}function Ly(n){switch(n){case 5126:return dy;case 35664:return py;case 35665:return my;case 35666:return gy;case 35674:return _y;case 35675:return yy;case 35676:return vy;case 5124:case 35670:return xy;case 35667:case 35671:return My;case 35668:case 35672:return by;case 35669:case 35673:return Ey;case 5125:return Sy;case 36294:return Ty;case 36295:return wy;case 36296:return Ay;case 35678:case 36198:case 36298:case 36306:case 35682:return Ry;case 35679:case 36299:case 36307:return Cy;case 35680:case 36300:case 36308:case 36293:return Py;case 36289:case 36303:case 36311:case 36292:return Iy}}var wc=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.setValue=fy(t.type)}},Ac=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=Ly(t.type)}},Rc=class{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,i){let s=this.seq;for(let r=0,o=s.length;r!==o;++r){let a=s[r];a.setValue(e,t[a.id],i)}}},oc=/(\w+)(\])?(\[|\.)?/g;function vf(n,e){n.seq.push(e),n.map[e.id]=e}function Dy(n,e,t){let i=n.name,s=i.length;for(oc.lastIndex=0;;){let r=oc.exec(i),o=oc.lastIndex,a=r[1],l=r[2]==="]",h=r[3];if(l&&(a=a|0),h===void 0||h==="["&&o+2===s){vf(t,h===void 0?new wc(a,n,e):new Ac(a,n,e));break}else{let f=t.map[a];f===void 0&&(f=new Rc(a),vf(t,f)),t=f}}}var Ks=class{constructor(e,t){this.seq=[],this.map={};let i=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let s=0;s<i;++s){let r=e.getActiveUniform(t,s),o=e.getUniformLocation(t,r.name);Dy(r,o,this)}}setValue(e,t,i,s){let r=this.map[t];r!==void 0&&r.setValue(e,i,s)}setOptional(e,t,i){let s=t[i];s!==void 0&&this.setValue(e,i,s)}static upload(e,t,i,s){for(let r=0,o=t.length;r!==o;++r){let a=t[r],l=i[a.id];l.needsUpdate!==!1&&a.setValue(e,l.value,s)}}static seqWithValue(e,t){let i=[];for(let s=0,r=e.length;s!==r;++s){let o=e[s];o.id in t&&i.push(o)}return i}};function xf(n,e,t){let i=n.createShader(e);return n.shaderSource(i,t),n.compileShader(i),i}var Uy=37297,Ny=0;function Oy(n,e){let t=n.split(`
`),i=[],s=Math.max(e-6,0),r=Math.min(e+6,t.length);for(let o=s;o<r;o++){let a=o+1;i.push(`${a===e?">":" "} ${a}: ${t[o]}`)}return i.join(`
`)}function Fy(n){let e=ut.getPrimaries(ut.workingColorSpace),t=ut.getPrimaries(n),i;switch(e===t?i="":e===ga&&t===ma?i="LinearDisplayP3ToLinearSRGB":e===ma&&t===ga&&(i="LinearSRGBToLinearDisplayP3"),n){case yi:case Xa:return[i,"LinearTransferOETF"];case Pt:case uh:return[i,"sRGBTransferOETF"];default:return console.warn("THREE.WebGLProgram: Unsupported color space:",n),[i,"LinearTransferOETF"]}}function Mf(n,e,t){let i=n.getShaderParameter(e,n.COMPILE_STATUS),s=n.getShaderInfoLog(e).trim();if(i&&s==="")return"";let r=/ERROR: 0:(\d+)/.exec(s);if(r){let o=parseInt(r[1]);return t.toUpperCase()+`

`+s+`

`+Oy(n.getShaderSource(e),o)}else return s}function zy(n,e){let t=Fy(e);return`vec4 ${n}( vec4 value ) { return ${t[0]}( ${t[1]}( value ) ); }`}function By(n,e){let t;switch(e){case oh:t="Linear";break;case ah:t="Reinhard";break;case lh:t="OptimizedCineon";break;case no:t="ACESFilmic";break;case ch:t="AgX";break;case $p:t="Custom";break;default:console.warn("THREE.WebGLProgram: Unsupported toneMapping:",e),t="Linear"}return"vec3 "+n+"( vec3 color ) { return "+t+"ToneMapping( color ); }"}function ky(n){return[n.extensionDerivatives||n.envMapCubeUVHeight||n.bumpMap||n.normalMapTangentSpace||n.clearcoatNormalMap||n.flatShading||n.shaderID==="physical"?"#extension GL_OES_standard_derivatives : enable":"",(n.extensionFragDepth||n.logarithmicDepthBuffer)&&n.rendererExtensionFragDepth?"#extension GL_EXT_frag_depth : enable":"",n.extensionDrawBuffers&&n.rendererExtensionDrawBuffers?"#extension GL_EXT_draw_buffers : require":"",(n.extensionShaderTextureLOD||n.envMap||n.transmission)&&n.rendererExtensionShaderTextureLod?"#extension GL_EXT_shader_texture_lod : enable":""].filter(Zs).join(`
`)}function Hy(n){return[n.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":""].filter(Zs).join(`
`)}function Vy(n){let e=[];for(let t in n){let i=n[t];i!==!1&&e.push("#define "+t+" "+i)}return e.join(`
`)}function Gy(n,e){let t={},i=n.getProgramParameter(e,n.ACTIVE_ATTRIBUTES);for(let s=0;s<i;s++){let r=n.getActiveAttrib(e,s),o=r.name,a=1;r.type===n.FLOAT_MAT2&&(a=2),r.type===n.FLOAT_MAT3&&(a=3),r.type===n.FLOAT_MAT4&&(a=4),t[o]={type:r.type,location:n.getAttribLocation(e,o),locationSize:a}}return t}function Zs(n){return n!==""}function bf(n,e){let t=e.numSpotLightShadows+e.numSpotLightMaps-e.numSpotLightShadowsWithMaps;return n.replace(/NUM_DIR_LIGHTS/g,e.numDirLights).replace(/NUM_SPOT_LIGHTS/g,e.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,e.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,t).replace(/NUM_RECT_AREA_LIGHTS/g,e.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,e.numPointLights).replace(/NUM_HEMI_LIGHTS/g,e.numHemiLights).replace(/NUM_DIR_LIGHT_SHADOWS/g,e.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,e.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,e.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,e.numPointLightShadows)}function Ef(n,e){return n.replace(/NUM_CLIPPING_PLANES/g,e.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,e.numClippingPlanes-e.numClipIntersection)}var Wy=/^[ \t]*#include +<([\w\d./]+)>/gm;function Cc(n){return n.replace(Wy,qy)}var Xy=new Map([["encodings_fragment","colorspace_fragment"],["encodings_pars_fragment","colorspace_pars_fragment"],["output_fragment","opaque_fragment"]]);function qy(n,e){let t=$e[e];if(t===void 0){let i=Xy.get(e);if(i!==void 0)t=$e[i],console.warn('THREE.WebGLRenderer: Shader chunk "%s" has been deprecated. Use "%s" instead.',e,i);else throw new Error("Can not resolve #include <"+e+">")}return Cc(t)}var Yy=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function Sf(n){return n.replace(Yy,Zy)}function Zy(n,e,t,i){let s="";for(let r=parseInt(e);r<parseInt(t);r++)s+=i.replace(/\[\s*i\s*\]/g,"[ "+r+" ]").replace(/UNROLLED_LOOP_INDEX/g,r);return s}function Tf(n){let e="precision "+n.precision+` float;
precision `+n.precision+" int;";return n.precision==="highp"?e+=`
#define HIGH_PRECISION`:n.precision==="mediump"?e+=`
#define MEDIUM_PRECISION`:n.precision==="lowp"&&(e+=`
#define LOW_PRECISION`),e}function Jy(n){let e="SHADOWMAP_TYPE_BASIC";return n.shadowMapType===Gf?e="SHADOWMAP_TYPE_PCF":n.shadowMapType===rh?e="SHADOWMAP_TYPE_PCF_SOFT":n.shadowMapType===mi&&(e="SHADOWMAP_TYPE_VSM"),e}function $y(n){let e="ENVMAP_TYPE_CUBE";if(n.envMap)switch(n.envMapMode){case js:case Qs:e="ENVMAP_TYPE_CUBE";break;case Wa:e="ENVMAP_TYPE_CUBE_UV";break}return e}function Ky(n){let e="ENVMAP_MODE_REFLECTION";if(n.envMap)switch(n.envMapMode){case Qs:e="ENVMAP_MODE_REFRACTION";break}return e}function jy(n){let e="ENVMAP_BLENDING_NONE";if(n.envMap)switch(n.combine){case Wf:e="ENVMAP_BLENDING_MULTIPLY";break;case Zp:e="ENVMAP_BLENDING_MIX";break;case Jp:e="ENVMAP_BLENDING_ADD";break}return e}function Qy(n){let e=n.envMapCubeUVHeight;if(e===null)return null;let t=Math.log2(e)-2,i=1/e;return{texelWidth:1/(3*Math.max(Math.pow(2,t),7*16)),texelHeight:i,maxMip:t}}function ev(n,e,t,i){let s=n.getContext(),r=t.defines,o=t.vertexShader,a=t.fragmentShader,l=Jy(t),h=$y(t),c=Ky(t),f=jy(t),u=Qy(t),d=t.isWebGL2?"":ky(t),g=Hy(t),_=Vy(r),m=s.createProgram(),p,x,y=t.glslVersion?"#version "+t.glslVersion+`
`:"";t.isRawShaderMaterial?(p=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,_].filter(Zs).join(`
`),p.length>0&&(p+=`
`),x=[d,"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,_].filter(Zs).join(`
`),x.length>0&&(x+=`
`)):(p=[Tf(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,_,t.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",t.batching?"#define USE_BATCHING":"",t.instancing?"#define USE_INSTANCING":"",t.instancingColor?"#define USE_INSTANCING_COLOR":"",t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+c:"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.displacementMap?"#define USE_DISPLACEMENTMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.mapUv?"#define MAP_UV "+t.mapUv:"",t.alphaMapUv?"#define ALPHAMAP_UV "+t.alphaMapUv:"",t.lightMapUv?"#define LIGHTMAP_UV "+t.lightMapUv:"",t.aoMapUv?"#define AOMAP_UV "+t.aoMapUv:"",t.emissiveMapUv?"#define EMISSIVEMAP_UV "+t.emissiveMapUv:"",t.bumpMapUv?"#define BUMPMAP_UV "+t.bumpMapUv:"",t.normalMapUv?"#define NORMALMAP_UV "+t.normalMapUv:"",t.displacementMapUv?"#define DISPLACEMENTMAP_UV "+t.displacementMapUv:"",t.metalnessMapUv?"#define METALNESSMAP_UV "+t.metalnessMapUv:"",t.roughnessMapUv?"#define ROUGHNESSMAP_UV "+t.roughnessMapUv:"",t.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+t.anisotropyMapUv:"",t.clearcoatMapUv?"#define CLEARCOATMAP_UV "+t.clearcoatMapUv:"",t.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+t.clearcoatNormalMapUv:"",t.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+t.clearcoatRoughnessMapUv:"",t.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+t.iridescenceMapUv:"",t.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+t.iridescenceThicknessMapUv:"",t.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+t.sheenColorMapUv:"",t.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+t.sheenRoughnessMapUv:"",t.specularMapUv?"#define SPECULARMAP_UV "+t.specularMapUv:"",t.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+t.specularColorMapUv:"",t.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+t.specularIntensityMapUv:"",t.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+t.transmissionMapUv:"",t.thicknessMapUv?"#define THICKNESSMAP_UV "+t.thicknessMapUv:"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.flatShading?"#define FLAT_SHADED":"",t.skinning?"#define USE_SKINNING":"",t.morphTargets?"#define USE_MORPHTARGETS":"",t.morphNormals&&t.flatShading===!1?"#define USE_MORPHNORMALS":"",t.morphColors&&t.isWebGL2?"#define USE_MORPHCOLORS":"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_TEXTURE":"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_TEXTURE_STRIDE "+t.morphTextureStride:"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_COUNT "+t.morphTargetsCount:"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.sizeAttenuation?"#define USE_SIZEATTENUATION":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.useLegacyLights?"#define LEGACY_LIGHTS":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",t.logarithmicDepthBuffer&&t.rendererExtensionFragDepth?"#define USE_LOGDEPTHBUF_EXT":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#if ( defined( USE_MORPHTARGETS ) && ! defined( MORPHTARGETS_TEXTURE ) )","	attribute vec3 morphTarget0;","	attribute vec3 morphTarget1;","	attribute vec3 morphTarget2;","	attribute vec3 morphTarget3;","	#ifdef USE_MORPHNORMALS","		attribute vec3 morphNormal0;","		attribute vec3 morphNormal1;","		attribute vec3 morphNormal2;","		attribute vec3 morphNormal3;","	#else","		attribute vec3 morphTarget4;","		attribute vec3 morphTarget5;","		attribute vec3 morphTarget6;","		attribute vec3 morphTarget7;","	#endif","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(Zs).join(`
`),x=[d,Tf(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,_,t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.matcap?"#define USE_MATCAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+h:"",t.envMap?"#define "+c:"",t.envMap?"#define "+f:"",u?"#define CUBEUV_TEXEL_WIDTH "+u.texelWidth:"",u?"#define CUBEUV_TEXEL_HEIGHT "+u.texelHeight:"",u?"#define CUBEUV_MAX_MIP "+u.maxMip+".0":"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoat?"#define USE_CLEARCOAT":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescence?"#define USE_IRIDESCENCE":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaTest?"#define USE_ALPHATEST":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.sheen?"#define USE_SHEEN":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors||t.instancingColor?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.gradientMap?"#define USE_GRADIENTMAP":"",t.flatShading?"#define FLAT_SHADED":"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.useLegacyLights?"#define LEGACY_LIGHTS":"",t.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",t.logarithmicDepthBuffer&&t.rendererExtensionFragDepth?"#define USE_LOGDEPTHBUF_EXT":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",t.toneMapping!==zi?"#define TONE_MAPPING":"",t.toneMapping!==zi?$e.tonemapping_pars_fragment:"",t.toneMapping!==zi?By("toneMapping",t.toneMapping):"",t.dithering?"#define DITHERING":"",t.opaque?"#define OPAQUE":"",$e.colorspace_pars_fragment,zy("linearToOutputTexel",t.outputColorSpace),t.useDepthPacking?"#define DEPTH_PACKING "+t.depthPacking:"",`
`].filter(Zs).join(`
`)),o=Cc(o),o=bf(o,t),o=Ef(o,t),a=Cc(a),a=bf(a,t),a=Ef(a,t),o=Sf(o),a=Sf(a),t.isWebGL2&&t.isRawShaderMaterial!==!0&&(y=`#version 300 es
`,p=[g,"precision mediump sampler2DArray;","#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+p,x=["precision mediump sampler2DArray;","#define varying in",t.glslVersion===Gu?"":"layout(location = 0) out highp vec4 pc_fragColor;",t.glslVersion===Gu?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+x);let S=y+p+o,P=y+x+a,A=xf(s,s.VERTEX_SHADER,S),R=xf(s,s.FRAGMENT_SHADER,P);s.attachShader(m,A),s.attachShader(m,R),t.index0AttributeName!==void 0?s.bindAttribLocation(m,0,t.index0AttributeName):t.morphTargets===!0&&s.bindAttribLocation(m,0,"position"),s.linkProgram(m);function D(z){if(n.debug.checkShaderErrors){let J=s.getProgramInfoLog(m).trim(),N=s.getShaderInfoLog(A).trim(),B=s.getShaderInfoLog(R).trim(),W=!0,Q=!0;if(s.getProgramParameter(m,s.LINK_STATUS)===!1)if(W=!1,typeof n.debug.onShaderError=="function")n.debug.onShaderError(s,m,A,R);else{let j=Mf(s,A,"vertex"),Z=Mf(s,R,"fragment");console.error("THREE.WebGLProgram: Shader Error "+s.getError()+" - VALIDATE_STATUS "+s.getProgramParameter(m,s.VALIDATE_STATUS)+`

Program Info Log: `+J+`
`+j+`
`+Z)}else J!==""?console.warn("THREE.WebGLProgram: Program Info Log:",J):(N===""||B==="")&&(Q=!1);Q&&(z.diagnostics={runnable:W,programLog:J,vertexShader:{log:N,prefix:p},fragmentShader:{log:B,prefix:x}})}s.deleteShader(A),s.deleteShader(R),v=new Ks(s,m),b=Gy(s,m)}let v;this.getUniforms=function(){return v===void 0&&D(this),v};let b;this.getAttributes=function(){return b===void 0&&D(this),b};let L=t.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return L===!1&&(L=s.getProgramParameter(m,Uy)),L},this.destroy=function(){i.releaseStatesOfProgram(this),s.deleteProgram(m),this.program=void 0},this.type=t.shaderType,this.name=t.shaderName,this.id=Ny++,this.cacheKey=e,this.usedTimes=1,this.program=m,this.vertexShader=A,this.fragmentShader=R,this}var tv=0,Pc=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e){let t=e.vertexShader,i=e.fragmentShader,s=this._getShaderStage(t),r=this._getShaderStage(i),o=this._getShaderCacheForMaterial(e);return o.has(s)===!1&&(o.add(s),s.usedTimes++),o.has(r)===!1&&(o.add(r),r.usedTimes++),this}remove(e){let t=this.materialCache.get(e);for(let i of t)i.usedTimes--,i.usedTimes===0&&this.shaderCache.delete(i.code);return this.materialCache.delete(e),this}getVertexShaderID(e){return this._getShaderStage(e.vertexShader).id}getFragmentShaderID(e){return this._getShaderStage(e.fragmentShader).id}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){let t=this.materialCache,i=t.get(e);return i===void 0&&(i=new Set,t.set(e,i)),i}_getShaderStage(e){let t=this.shaderCache,i=t.get(e);return i===void 0&&(i=new Ic(e),t.set(e,i)),i}},Ic=class{constructor(e){this.id=tv++,this.code=e,this.usedTimes=0}};function nv(n,e,t,i,s,r,o){let a=new Wr,l=new Pc,h=[],c=s.isWebGL2,f=s.logarithmicDepthBuffer,u=s.vertexTextures,d=s.precision,g={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distanceRGBA",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function _(v){return v===0?"uv":`uv${v}`}function m(v,b,L,z,J){let N=z.fog,B=J.geometry,W=v.isMeshStandardMaterial?z.environment:null,Q=(v.isMeshStandardMaterial?t:e).get(v.envMap||W),j=Q&&Q.mapping===Wa?Q.image.height:null,Z=g[v.type];v.precision!==null&&(d=s.getMaxPrecision(v.precision),d!==v.precision&&console.warn("THREE.WebGLProgram.getParameters:",v.precision,"not supported, using",d,"instead."));let re=B.morphAttributes.position||B.morphAttributes.normal||B.morphAttributes.color,ae=re!==void 0?re.length:0,be=0;B.morphAttributes.position!==void 0&&(be=1),B.morphAttributes.normal!==void 0&&(be=2),B.morphAttributes.color!==void 0&&(be=3);let q,oe,Ee,Ie;if(Z){let rn=$n[Z];q=rn.vertexShader,oe=rn.fragmentShader}else q=v.vertexShader,oe=v.fragmentShader,l.update(v),Ee=l.getVertexShaderID(v),Ie=l.getFragmentShaderID(v);let Ae=n.getRenderTarget(),ke=J.isInstancedMesh===!0,Ge=J.isBatchedMesh===!0,Pe=!!v.map,We=!!v.matcap,U=!!Q,pe=!!v.aoMap,$=!!v.lightMap,ue=!!v.bumpMap,K=!!v.normalMap,Le=!!v.displacementMap,Se=!!v.emissiveMap,T=!!v.metalnessMap,E=!!v.roughnessMap,H=v.anisotropy>0,le=v.clearcoat>0,ne=v.iridescence>0,ee=v.sheen>0,Ce=v.transmission>0,Me=H&&!!v.anisotropyMap,Te=le&&!!v.clearcoatMap,ze=le&&!!v.clearcoatNormalMap,qe=le&&!!v.clearcoatRoughnessMap,ie=ne&&!!v.iridescenceMap,et=ne&&!!v.iridescenceThicknessMap,I=ee&&!!v.sheenColorMap,se=ee&&!!v.sheenRoughnessMap,ye=!!v.specularMap,fe=!!v.specularColorMap,De=!!v.specularIntensityMap,tt=Ce&&!!v.transmissionMap,at=Ce&&!!v.thicknessMap,Ke=!!v.gradientMap,_e=!!v.alphaMap,O=v.alphaTest>0,me=!!v.alphaHash,ge=!!v.extensions,Be=!!B.attributes.uv1,Ue=!!B.attributes.uv2,ct=!!B.attributes.uv3,ht=zi;return v.toneMapped&&(Ae===null||Ae.isXRRenderTarget===!0)&&(ht=n.toneMapping),{isWebGL2:c,shaderID:Z,shaderType:v.type,shaderName:v.name,vertexShader:q,fragmentShader:oe,defines:v.defines,customVertexShaderID:Ee,customFragmentShaderID:Ie,isRawShaderMaterial:v.isRawShaderMaterial===!0,glslVersion:v.glslVersion,precision:d,batching:Ge,instancing:ke,instancingColor:ke&&J.instanceColor!==null,supportsVertexTextures:u,outputColorSpace:Ae===null?n.outputColorSpace:Ae.isXRRenderTarget===!0?Ae.texture.colorSpace:yi,map:Pe,matcap:We,envMap:U,envMapMode:U&&Q.mapping,envMapCubeUVHeight:j,aoMap:pe,lightMap:$,bumpMap:ue,normalMap:K,displacementMap:u&&Le,emissiveMap:Se,normalMapObjectSpace:K&&v.normalMapType===l0,normalMapTangentSpace:K&&v.normalMapType===ed,metalnessMap:T,roughnessMap:E,anisotropy:H,anisotropyMap:Me,clearcoat:le,clearcoatMap:Te,clearcoatNormalMap:ze,clearcoatRoughnessMap:qe,iridescence:ne,iridescenceMap:ie,iridescenceThicknessMap:et,sheen:ee,sheenColorMap:I,sheenRoughnessMap:se,specularMap:ye,specularColorMap:fe,specularIntensityMap:De,transmission:Ce,transmissionMap:tt,thicknessMap:at,gradientMap:Ke,opaque:v.transparent===!1&&v.blending===Fi,alphaMap:_e,alphaTest:O,alphaHash:me,combine:v.combine,mapUv:Pe&&_(v.map.channel),aoMapUv:pe&&_(v.aoMap.channel),lightMapUv:$&&_(v.lightMap.channel),bumpMapUv:ue&&_(v.bumpMap.channel),normalMapUv:K&&_(v.normalMap.channel),displacementMapUv:Le&&_(v.displacementMap.channel),emissiveMapUv:Se&&_(v.emissiveMap.channel),metalnessMapUv:T&&_(v.metalnessMap.channel),roughnessMapUv:E&&_(v.roughnessMap.channel),anisotropyMapUv:Me&&_(v.anisotropyMap.channel),clearcoatMapUv:Te&&_(v.clearcoatMap.channel),clearcoatNormalMapUv:ze&&_(v.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:qe&&_(v.clearcoatRoughnessMap.channel),iridescenceMapUv:ie&&_(v.iridescenceMap.channel),iridescenceThicknessMapUv:et&&_(v.iridescenceThicknessMap.channel),sheenColorMapUv:I&&_(v.sheenColorMap.channel),sheenRoughnessMapUv:se&&_(v.sheenRoughnessMap.channel),specularMapUv:ye&&_(v.specularMap.channel),specularColorMapUv:fe&&_(v.specularColorMap.channel),specularIntensityMapUv:De&&_(v.specularIntensityMap.channel),transmissionMapUv:tt&&_(v.transmissionMap.channel),thicknessMapUv:at&&_(v.thicknessMap.channel),alphaMapUv:_e&&_(v.alphaMap.channel),vertexTangents:!!B.attributes.tangent&&(K||H),vertexColors:v.vertexColors,vertexAlphas:v.vertexColors===!0&&!!B.attributes.color&&B.attributes.color.itemSize===4,vertexUv1s:Be,vertexUv2s:Ue,vertexUv3s:ct,pointsUvs:J.isPoints===!0&&!!B.attributes.uv&&(Pe||_e),fog:!!N,useFog:v.fog===!0,fogExp2:N&&N.isFogExp2,flatShading:v.flatShading===!0,sizeAttenuation:v.sizeAttenuation===!0,logarithmicDepthBuffer:f,skinning:J.isSkinnedMesh===!0,morphTargets:B.morphAttributes.position!==void 0,morphNormals:B.morphAttributes.normal!==void 0,morphColors:B.morphAttributes.color!==void 0,morphTargetsCount:ae,morphTextureStride:be,numDirLights:b.directional.length,numPointLights:b.point.length,numSpotLights:b.spot.length,numSpotLightMaps:b.spotLightMap.length,numRectAreaLights:b.rectArea.length,numHemiLights:b.hemi.length,numDirLightShadows:b.directionalShadowMap.length,numPointLightShadows:b.pointShadowMap.length,numSpotLightShadows:b.spotShadowMap.length,numSpotLightShadowsWithMaps:b.numSpotLightShadowsWithMaps,numLightProbes:b.numLightProbes,numClippingPlanes:o.numPlanes,numClipIntersection:o.numIntersection,dithering:v.dithering,shadowMapEnabled:n.shadowMap.enabled&&L.length>0,shadowMapType:n.shadowMap.type,toneMapping:ht,useLegacyLights:n._useLegacyLights,decodeVideoTexture:Pe&&v.map.isVideoTexture===!0&&ut.getTransfer(v.map.colorSpace)===_t,premultipliedAlpha:v.premultipliedAlpha,doubleSided:v.side===ft,flipSided:v.side===Ot,useDepthPacking:v.depthPacking>=0,depthPacking:v.depthPacking||0,index0AttributeName:v.index0AttributeName,extensionDerivatives:ge&&v.extensions.derivatives===!0,extensionFragDepth:ge&&v.extensions.fragDepth===!0,extensionDrawBuffers:ge&&v.extensions.drawBuffers===!0,extensionShaderTextureLOD:ge&&v.extensions.shaderTextureLOD===!0,extensionClipCullDistance:ge&&v.extensions.clipCullDistance&&i.has("WEBGL_clip_cull_distance"),rendererExtensionFragDepth:c||i.has("EXT_frag_depth"),rendererExtensionDrawBuffers:c||i.has("WEBGL_draw_buffers"),rendererExtensionShaderTextureLod:c||i.has("EXT_shader_texture_lod"),rendererExtensionParallelShaderCompile:i.has("KHR_parallel_shader_compile"),customProgramCacheKey:v.customProgramCacheKey()}}function p(v){let b=[];if(v.shaderID?b.push(v.shaderID):(b.push(v.customVertexShaderID),b.push(v.customFragmentShaderID)),v.defines!==void 0)for(let L in v.defines)b.push(L),b.push(v.defines[L]);return v.isRawShaderMaterial===!1&&(x(b,v),y(b,v),b.push(n.outputColorSpace)),b.push(v.customProgramCacheKey),b.join()}function x(v,b){v.push(b.precision),v.push(b.outputColorSpace),v.push(b.envMapMode),v.push(b.envMapCubeUVHeight),v.push(b.mapUv),v.push(b.alphaMapUv),v.push(b.lightMapUv),v.push(b.aoMapUv),v.push(b.bumpMapUv),v.push(b.normalMapUv),v.push(b.displacementMapUv),v.push(b.emissiveMapUv),v.push(b.metalnessMapUv),v.push(b.roughnessMapUv),v.push(b.anisotropyMapUv),v.push(b.clearcoatMapUv),v.push(b.clearcoatNormalMapUv),v.push(b.clearcoatRoughnessMapUv),v.push(b.iridescenceMapUv),v.push(b.iridescenceThicknessMapUv),v.push(b.sheenColorMapUv),v.push(b.sheenRoughnessMapUv),v.push(b.specularMapUv),v.push(b.specularColorMapUv),v.push(b.specularIntensityMapUv),v.push(b.transmissionMapUv),v.push(b.thicknessMapUv),v.push(b.combine),v.push(b.fogExp2),v.push(b.sizeAttenuation),v.push(b.morphTargetsCount),v.push(b.morphAttributeCount),v.push(b.numDirLights),v.push(b.numPointLights),v.push(b.numSpotLights),v.push(b.numSpotLightMaps),v.push(b.numHemiLights),v.push(b.numRectAreaLights),v.push(b.numDirLightShadows),v.push(b.numPointLightShadows),v.push(b.numSpotLightShadows),v.push(b.numSpotLightShadowsWithMaps),v.push(b.numLightProbes),v.push(b.shadowMapType),v.push(b.toneMapping),v.push(b.numClippingPlanes),v.push(b.numClipIntersection),v.push(b.depthPacking)}function y(v,b){a.disableAll(),b.isWebGL2&&a.enable(0),b.supportsVertexTextures&&a.enable(1),b.instancing&&a.enable(2),b.instancingColor&&a.enable(3),b.matcap&&a.enable(4),b.envMap&&a.enable(5),b.normalMapObjectSpace&&a.enable(6),b.normalMapTangentSpace&&a.enable(7),b.clearcoat&&a.enable(8),b.iridescence&&a.enable(9),b.alphaTest&&a.enable(10),b.vertexColors&&a.enable(11),b.vertexAlphas&&a.enable(12),b.vertexUv1s&&a.enable(13),b.vertexUv2s&&a.enable(14),b.vertexUv3s&&a.enable(15),b.vertexTangents&&a.enable(16),b.anisotropy&&a.enable(17),b.alphaHash&&a.enable(18),b.batching&&a.enable(19),v.push(a.mask),a.disableAll(),b.fog&&a.enable(0),b.useFog&&a.enable(1),b.flatShading&&a.enable(2),b.logarithmicDepthBuffer&&a.enable(3),b.skinning&&a.enable(4),b.morphTargets&&a.enable(5),b.morphNormals&&a.enable(6),b.morphColors&&a.enable(7),b.premultipliedAlpha&&a.enable(8),b.shadowMapEnabled&&a.enable(9),b.useLegacyLights&&a.enable(10),b.doubleSided&&a.enable(11),b.flipSided&&a.enable(12),b.useDepthPacking&&a.enable(13),b.dithering&&a.enable(14),b.transmission&&a.enable(15),b.sheen&&a.enable(16),b.opaque&&a.enable(17),b.pointsUvs&&a.enable(18),b.decodeVideoTexture&&a.enable(19),v.push(a.mask)}function S(v){let b=g[v.type],L;if(b){let z=$n[b];L=Gi.clone(z.uniforms)}else L=v.uniforms;return L}function P(v,b){let L;for(let z=0,J=h.length;z<J;z++){let N=h[z];if(N.cacheKey===b){L=N,++L.usedTimes;break}}return L===void 0&&(L=new ev(n,b,v,r),h.push(L)),L}function A(v){if(--v.usedTimes===0){let b=h.indexOf(v);h[b]=h[h.length-1],h.pop(),v.destroy()}}function R(v){l.remove(v)}function D(){l.dispose()}return{getParameters:m,getProgramCacheKey:p,getUniforms:S,acquireProgram:P,releaseProgram:A,releaseShaderCache:R,programs:h,dispose:D}}function iv(){let n=new WeakMap;function e(r){let o=n.get(r);return o===void 0&&(o={},n.set(r,o)),o}function t(r){n.delete(r)}function i(r,o,a){n.get(r)[o]=a}function s(){n=new WeakMap}return{get:e,remove:t,update:i,dispose:s}}function sv(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.material.id!==e.material.id?n.material.id-e.material.id:n.z!==e.z?n.z-e.z:n.id-e.id}function wf(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.z!==e.z?e.z-n.z:n.id-e.id}function Af(){let n=[],e=0,t=[],i=[],s=[];function r(){e=0,t.length=0,i.length=0,s.length=0}function o(f,u,d,g,_,m){let p=n[e];return p===void 0?(p={id:f.id,object:f,geometry:u,material:d,groupOrder:g,renderOrder:f.renderOrder,z:_,group:m},n[e]=p):(p.id=f.id,p.object=f,p.geometry=u,p.material=d,p.groupOrder=g,p.renderOrder=f.renderOrder,p.z=_,p.group=m),e++,p}function a(f,u,d,g,_,m){let p=o(f,u,d,g,_,m);d.transmission>0?i.push(p):d.transparent===!0?s.push(p):t.push(p)}function l(f,u,d,g,_,m){let p=o(f,u,d,g,_,m);d.transmission>0?i.unshift(p):d.transparent===!0?s.unshift(p):t.unshift(p)}function h(f,u){t.length>1&&t.sort(f||sv),i.length>1&&i.sort(u||wf),s.length>1&&s.sort(u||wf)}function c(){for(let f=e,u=n.length;f<u;f++){let d=n[f];if(d.id===null)break;d.id=null,d.object=null,d.geometry=null,d.material=null,d.group=null}}return{opaque:t,transmissive:i,transparent:s,init:r,push:a,unshift:l,finish:c,sort:h}}function rv(){let n=new WeakMap;function e(i,s){let r=n.get(i),o;return r===void 0?(o=new Af,n.set(i,[o])):s>=r.length?(o=new Af,r.push(o)):o=r[s],o}function t(){n=new WeakMap}return{get:e,dispose:t}}function ov(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"DirectionalLight":t={direction:new M,color:new ve};break;case"SpotLight":t={position:new M,direction:new M,color:new ve,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":t={position:new M,color:new ve,distance:0,decay:0};break;case"HemisphereLight":t={direction:new M,skyColor:new ve,groundColor:new ve};break;case"RectAreaLight":t={color:new ve,position:new M,halfWidth:new M,halfHeight:new M};break}return n[e.id]=t,t}}}function av(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"DirectionalLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Y};break;case"SpotLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Y};break;case"PointLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Y,shadowCameraNear:1,shadowCameraFar:1e3};break}return n[e.id]=t,t}}}var lv=0;function cv(n,e){return(e.castShadow?2:0)-(n.castShadow?2:0)+(e.map?1:0)-(n.map?1:0)}function hv(n,e){let t=new ov,i=av(),s={version:0,hash:{directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let c=0;c<9;c++)s.probe.push(new M);let r=new M,o=new xt,a=new xt;function l(c,f){let u=0,d=0,g=0;for(let z=0;z<9;z++)s.probe[z].set(0,0,0);let _=0,m=0,p=0,x=0,y=0,S=0,P=0,A=0,R=0,D=0,v=0;c.sort(cv);let b=f===!0?Math.PI:1;for(let z=0,J=c.length;z<J;z++){let N=c[z],B=N.color,W=N.intensity,Q=N.distance,j=N.shadow&&N.shadow.map?N.shadow.map.texture:null;if(N.isAmbientLight)u+=B.r*W*b,d+=B.g*W*b,g+=B.b*W*b;else if(N.isLightProbe){for(let Z=0;Z<9;Z++)s.probe[Z].addScaledVector(N.sh.coefficients[Z],W);v++}else if(N.isDirectionalLight){let Z=t.get(N);if(Z.color.copy(N.color).multiplyScalar(N.intensity*b),N.castShadow){let re=N.shadow,ae=i.get(N);ae.shadowBias=re.bias,ae.shadowNormalBias=re.normalBias,ae.shadowRadius=re.radius,ae.shadowMapSize=re.mapSize,s.directionalShadow[_]=ae,s.directionalShadowMap[_]=j,s.directionalShadowMatrix[_]=N.shadow.matrix,S++}s.directional[_]=Z,_++}else if(N.isSpotLight){let Z=t.get(N);Z.position.setFromMatrixPosition(N.matrixWorld),Z.color.copy(B).multiplyScalar(W*b),Z.distance=Q,Z.coneCos=Math.cos(N.angle),Z.penumbraCos=Math.cos(N.angle*(1-N.penumbra)),Z.decay=N.decay,s.spot[p]=Z;let re=N.shadow;if(N.map&&(s.spotLightMap[R]=N.map,R++,re.updateMatrices(N),N.castShadow&&D++),s.spotLightMatrix[p]=re.matrix,N.castShadow){let ae=i.get(N);ae.shadowBias=re.bias,ae.shadowNormalBias=re.normalBias,ae.shadowRadius=re.radius,ae.shadowMapSize=re.mapSize,s.spotShadow[p]=ae,s.spotShadowMap[p]=j,A++}p++}else if(N.isRectAreaLight){let Z=t.get(N);Z.color.copy(B).multiplyScalar(W),Z.halfWidth.set(N.width*.5,0,0),Z.halfHeight.set(0,N.height*.5,0),s.rectArea[x]=Z,x++}else if(N.isPointLight){let Z=t.get(N);if(Z.color.copy(N.color).multiplyScalar(N.intensity*b),Z.distance=N.distance,Z.decay=N.decay,N.castShadow){let re=N.shadow,ae=i.get(N);ae.shadowBias=re.bias,ae.shadowNormalBias=re.normalBias,ae.shadowRadius=re.radius,ae.shadowMapSize=re.mapSize,ae.shadowCameraNear=re.camera.near,ae.shadowCameraFar=re.camera.far,s.pointShadow[m]=ae,s.pointShadowMap[m]=j,s.pointShadowMatrix[m]=N.shadow.matrix,P++}s.point[m]=Z,m++}else if(N.isHemisphereLight){let Z=t.get(N);Z.skyColor.copy(N.color).multiplyScalar(W*b),Z.groundColor.copy(N.groundColor).multiplyScalar(W*b),s.hemi[y]=Z,y++}}x>0&&(e.isWebGL2?n.has("OES_texture_float_linear")===!0?(s.rectAreaLTC1=xe.LTC_FLOAT_1,s.rectAreaLTC2=xe.LTC_FLOAT_2):(s.rectAreaLTC1=xe.LTC_HALF_1,s.rectAreaLTC2=xe.LTC_HALF_2):n.has("OES_texture_float_linear")===!0?(s.rectAreaLTC1=xe.LTC_FLOAT_1,s.rectAreaLTC2=xe.LTC_FLOAT_2):n.has("OES_texture_half_float_linear")===!0?(s.rectAreaLTC1=xe.LTC_HALF_1,s.rectAreaLTC2=xe.LTC_HALF_2):console.error("THREE.WebGLRenderer: Unable to use RectAreaLight. Missing WebGL extensions.")),s.ambient[0]=u,s.ambient[1]=d,s.ambient[2]=g;let L=s.hash;(L.directionalLength!==_||L.pointLength!==m||L.spotLength!==p||L.rectAreaLength!==x||L.hemiLength!==y||L.numDirectionalShadows!==S||L.numPointShadows!==P||L.numSpotShadows!==A||L.numSpotMaps!==R||L.numLightProbes!==v)&&(s.directional.length=_,s.spot.length=p,s.rectArea.length=x,s.point.length=m,s.hemi.length=y,s.directionalShadow.length=S,s.directionalShadowMap.length=S,s.pointShadow.length=P,s.pointShadowMap.length=P,s.spotShadow.length=A,s.spotShadowMap.length=A,s.directionalShadowMatrix.length=S,s.pointShadowMatrix.length=P,s.spotLightMatrix.length=A+R-D,s.spotLightMap.length=R,s.numSpotLightShadowsWithMaps=D,s.numLightProbes=v,L.directionalLength=_,L.pointLength=m,L.spotLength=p,L.rectAreaLength=x,L.hemiLength=y,L.numDirectionalShadows=S,L.numPointShadows=P,L.numSpotShadows=A,L.numSpotMaps=R,L.numLightProbes=v,s.version=lv++)}function h(c,f){let u=0,d=0,g=0,_=0,m=0,p=f.matrixWorldInverse;for(let x=0,y=c.length;x<y;x++){let S=c[x];if(S.isDirectionalLight){let P=s.directional[u];P.direction.setFromMatrixPosition(S.matrixWorld),r.setFromMatrixPosition(S.target.matrixWorld),P.direction.sub(r),P.direction.transformDirection(p),u++}else if(S.isSpotLight){let P=s.spot[g];P.position.setFromMatrixPosition(S.matrixWorld),P.position.applyMatrix4(p),P.direction.setFromMatrixPosition(S.matrixWorld),r.setFromMatrixPosition(S.target.matrixWorld),P.direction.sub(r),P.direction.transformDirection(p),g++}else if(S.isRectAreaLight){let P=s.rectArea[_];P.position.setFromMatrixPosition(S.matrixWorld),P.position.applyMatrix4(p),a.identity(),o.copy(S.matrixWorld),o.premultiply(p),a.extractRotation(o),P.halfWidth.set(S.width*.5,0,0),P.halfHeight.set(0,S.height*.5,0),P.halfWidth.applyMatrix4(a),P.halfHeight.applyMatrix4(a),_++}else if(S.isPointLight){let P=s.point[d];P.position.setFromMatrixPosition(S.matrixWorld),P.position.applyMatrix4(p),d++}else if(S.isHemisphereLight){let P=s.hemi[m];P.direction.setFromMatrixPosition(S.matrixWorld),P.direction.transformDirection(p),m++}}}return{setup:l,setupView:h,state:s}}function Rf(n,e){let t=new hv(n,e),i=[],s=[];function r(){i.length=0,s.length=0}function o(f){i.push(f)}function a(f){s.push(f)}function l(f){t.setup(i,f)}function h(f){t.setupView(i,f)}return{init:r,state:{lightsArray:i,shadowsArray:s,lights:t},setupLights:l,setupLightsView:h,pushLight:o,pushShadow:a}}function uv(n,e){let t=new WeakMap;function i(r,o=0){let a=t.get(r),l;return a===void 0?(l=new Rf(n,e),t.set(r,[l])):o>=a.length?(l=new Rf(n,e),a.push(l)):l=a[o],l}function s(){t=new WeakMap}return{get:i,dispose:s}}var Lc=class extends ni{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=o0,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}},Dc=class extends ni{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}},fv=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,dv=`uniform sampler2D shadow_pass;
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
}`;function pv(n,e,t){let i=new Xr,s=new Y,r=new Y,o=new Et,a=new Lc({depthPacking:a0}),l=new Dc,h={},c=t.maxTextureSize,f={[ei]:Ot,[Ot]:ei,[ft]:ft},u=new Ut({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new Y},radius:{value:4}},vertexShader:fv,fragmentShader:dv}),d=u.clone();d.defines.HORIZONTAL_PASS=1;let g=new Mt;g.setAttribute("position",new Qt(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let _=new Qe(g,u),m=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=Gf;let p=this.type;this.render=function(A,R,D){if(m.enabled===!1||m.autoUpdate===!1&&m.needsUpdate===!1||A.length===0)return;let v=n.getRenderTarget(),b=n.getActiveCubeFace(),L=n.getActiveMipmapLevel(),z=n.state;z.setBlending(jn),z.buffers.color.setClear(1,1,1,1),z.buffers.depth.setTest(!0),z.setScissorTest(!1);let J=p!==mi&&this.type===mi,N=p===mi&&this.type!==mi;for(let B=0,W=A.length;B<W;B++){let Q=A[B],j=Q.shadow;if(j===void 0){console.warn("THREE.WebGLShadowMap:",Q,"has no shadow.");continue}if(j.autoUpdate===!1&&j.needsUpdate===!1)continue;s.copy(j.mapSize);let Z=j.getFrameExtents();if(s.multiply(Z),r.copy(j.mapSize),(s.x>c||s.y>c)&&(s.x>c&&(r.x=Math.floor(c/Z.x),s.x=r.x*Z.x,j.mapSize.x=r.x),s.y>c&&(r.y=Math.floor(c/Z.y),s.y=r.y*Z.y,j.mapSize.y=r.y)),j.map===null||J===!0||N===!0){let ae=this.type!==mi?{minFilter:cn,magFilter:cn}:{};j.map!==null&&j.map.dispose(),j.map=new qt(s.x,s.y,ae),j.map.texture.name=Q.name+".shadowMap",j.camera.updateProjectionMatrix()}n.setRenderTarget(j.map),n.clear();let re=j.getViewportCount();for(let ae=0;ae<re;ae++){let be=j.getViewport(ae);o.set(r.x*be.x,r.y*be.y,r.x*be.z,r.y*be.w),z.viewport(o),j.updateMatrices(Q,ae),i=j.getFrustum(),S(R,D,j.camera,Q,this.type)}j.isPointLightShadow!==!0&&this.type===mi&&x(j,D),j.needsUpdate=!1}p=this.type,m.needsUpdate=!1,n.setRenderTarget(v,b,L)};function x(A,R){let D=e.update(_);u.defines.VSM_SAMPLES!==A.blurSamples&&(u.defines.VSM_SAMPLES=A.blurSamples,d.defines.VSM_SAMPLES=A.blurSamples,u.needsUpdate=!0,d.needsUpdate=!0),A.mapPass===null&&(A.mapPass=new qt(s.x,s.y)),u.uniforms.shadow_pass.value=A.map.texture,u.uniforms.resolution.value=A.mapSize,u.uniforms.radius.value=A.radius,n.setRenderTarget(A.mapPass),n.clear(),n.renderBufferDirect(R,null,D,u,_,null),d.uniforms.shadow_pass.value=A.mapPass.texture,d.uniforms.resolution.value=A.mapSize,d.uniforms.radius.value=A.radius,n.setRenderTarget(A.map),n.clear(),n.renderBufferDirect(R,null,D,d,_,null)}function y(A,R,D,v){let b=null,L=D.isPointLight===!0?A.customDistanceMaterial:A.customDepthMaterial;if(L!==void 0)b=L;else if(b=D.isPointLight===!0?l:a,n.localClippingEnabled&&R.clipShadows===!0&&Array.isArray(R.clippingPlanes)&&R.clippingPlanes.length!==0||R.displacementMap&&R.displacementScale!==0||R.alphaMap&&R.alphaTest>0||R.map&&R.alphaTest>0){let z=b.uuid,J=R.uuid,N=h[z];N===void 0&&(N={},h[z]=N);let B=N[J];B===void 0&&(B=b.clone(),N[J]=B,R.addEventListener("dispose",P)),b=B}if(b.visible=R.visible,b.wireframe=R.wireframe,v===mi?b.side=R.shadowSide!==null?R.shadowSide:R.side:b.side=R.shadowSide!==null?R.shadowSide:f[R.side],b.alphaMap=R.alphaMap,b.alphaTest=R.alphaTest,b.map=R.map,b.clipShadows=R.clipShadows,b.clippingPlanes=R.clippingPlanes,b.clipIntersection=R.clipIntersection,b.displacementMap=R.displacementMap,b.displacementScale=R.displacementScale,b.displacementBias=R.displacementBias,b.wireframeLinewidth=R.wireframeLinewidth,b.linewidth=R.linewidth,D.isPointLight===!0&&b.isMeshDistanceMaterial===!0){let z=n.properties.get(b);z.light=D}return b}function S(A,R,D,v,b){if(A.visible===!1)return;if(A.layers.test(R.layers)&&(A.isMesh||A.isLine||A.isPoints)&&(A.castShadow||A.receiveShadow&&b===mi)&&(!A.frustumCulled||i.intersectsObject(A))){A.modelViewMatrix.multiplyMatrices(D.matrixWorldInverse,A.matrixWorld);let J=e.update(A),N=A.material;if(Array.isArray(N)){let B=J.groups;for(let W=0,Q=B.length;W<Q;W++){let j=B[W],Z=N[j.materialIndex];if(Z&&Z.visible){let re=y(A,Z,v,b);A.onBeforeShadow(n,A,R,D,J,re,j),n.renderBufferDirect(D,null,J,re,A,j),A.onAfterShadow(n,A,R,D,J,re,j)}}}else if(N.visible){let B=y(A,N,v,b);A.onBeforeShadow(n,A,R,D,J,B,null),n.renderBufferDirect(D,null,J,B,A,null),A.onAfterShadow(n,A,R,D,J,B,null)}}let z=A.children;for(let J=0,N=z.length;J<N;J++)S(z[J],R,D,v,b)}function P(A){A.target.removeEventListener("dispose",P);for(let D in h){let v=h[D],b=A.target.uuid;b in v&&(v[b].dispose(),delete v[b])}}}function mv(n,e,t){let i=t.isWebGL2;function s(){let O=!1,me=new Et,ge=null,Be=new Et(0,0,0,0);return{setMask:function(Ue){ge!==Ue&&!O&&(n.colorMask(Ue,Ue,Ue,Ue),ge=Ue)},setLocked:function(Ue){O=Ue},setClear:function(Ue,ct,ht,kt,rn){rn===!0&&(Ue*=kt,ct*=kt,ht*=kt),me.set(Ue,ct,ht,kt),Be.equals(me)===!1&&(n.clearColor(Ue,ct,ht,kt),Be.copy(me))},reset:function(){O=!1,ge=null,Be.set(-1,0,0,0)}}}function r(){let O=!1,me=null,ge=null,Be=null;return{setTest:function(Ue){Ue?Ge(n.DEPTH_TEST):Pe(n.DEPTH_TEST)},setMask:function(Ue){me!==Ue&&!O&&(n.depthMask(Ue),me=Ue)},setFunc:function(Ue){if(ge!==Ue){switch(Ue){case Hp:n.depthFunc(n.NEVER);break;case Vp:n.depthFunc(n.ALWAYS);break;case Gp:n.depthFunc(n.LESS);break;case ua:n.depthFunc(n.LEQUAL);break;case Wp:n.depthFunc(n.EQUAL);break;case Xp:n.depthFunc(n.GEQUAL);break;case qp:n.depthFunc(n.GREATER);break;case Yp:n.depthFunc(n.NOTEQUAL);break;default:n.depthFunc(n.LEQUAL)}ge=Ue}},setLocked:function(Ue){O=Ue},setClear:function(Ue){Be!==Ue&&(n.clearDepth(Ue),Be=Ue)},reset:function(){O=!1,me=null,ge=null,Be=null}}}function o(){let O=!1,me=null,ge=null,Be=null,Ue=null,ct=null,ht=null,kt=null,rn=null;return{setTest:function(vt){O||(vt?Ge(n.STENCIL_TEST):Pe(n.STENCIL_TEST))},setMask:function(vt){me!==vt&&!O&&(n.stencilMask(vt),me=vt)},setFunc:function(vt,on,Jn){(ge!==vt||Be!==on||Ue!==Jn)&&(n.stencilFunc(vt,on,Jn),ge=vt,Be=on,Ue=Jn)},setOp:function(vt,on,Jn){(ct!==vt||ht!==on||kt!==Jn)&&(n.stencilOp(vt,on,Jn),ct=vt,ht=on,kt=Jn)},setLocked:function(vt){O=vt},setClear:function(vt){rn!==vt&&(n.clearStencil(vt),rn=vt)},reset:function(){O=!1,me=null,ge=null,Be=null,Ue=null,ct=null,ht=null,kt=null,rn=null}}}let a=new s,l=new r,h=new o,c=new WeakMap,f=new WeakMap,u={},d={},g=new WeakMap,_=[],m=null,p=!1,x=null,y=null,S=null,P=null,A=null,R=null,D=null,v=new ve(0,0,0),b=0,L=!1,z=null,J=null,N=null,B=null,W=null,Q=n.getParameter(n.MAX_COMBINED_TEXTURE_IMAGE_UNITS),j=!1,Z=0,re=n.getParameter(n.VERSION);re.indexOf("WebGL")!==-1?(Z=parseFloat(/^WebGL (\d)/.exec(re)[1]),j=Z>=1):re.indexOf("OpenGL ES")!==-1&&(Z=parseFloat(/^OpenGL ES (\d)/.exec(re)[1]),j=Z>=2);let ae=null,be={},q=n.getParameter(n.SCISSOR_BOX),oe=n.getParameter(n.VIEWPORT),Ee=new Et().fromArray(q),Ie=new Et().fromArray(oe);function Ae(O,me,ge,Be){let Ue=new Uint8Array(4),ct=n.createTexture();n.bindTexture(O,ct),n.texParameteri(O,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(O,n.TEXTURE_MAG_FILTER,n.NEAREST);for(let ht=0;ht<ge;ht++)i&&(O===n.TEXTURE_3D||O===n.TEXTURE_2D_ARRAY)?n.texImage3D(me,0,n.RGBA,1,1,Be,0,n.RGBA,n.UNSIGNED_BYTE,Ue):n.texImage2D(me+ht,0,n.RGBA,1,1,0,n.RGBA,n.UNSIGNED_BYTE,Ue);return ct}let ke={};ke[n.TEXTURE_2D]=Ae(n.TEXTURE_2D,n.TEXTURE_2D,1),ke[n.TEXTURE_CUBE_MAP]=Ae(n.TEXTURE_CUBE_MAP,n.TEXTURE_CUBE_MAP_POSITIVE_X,6),i&&(ke[n.TEXTURE_2D_ARRAY]=Ae(n.TEXTURE_2D_ARRAY,n.TEXTURE_2D_ARRAY,1,1),ke[n.TEXTURE_3D]=Ae(n.TEXTURE_3D,n.TEXTURE_3D,1,1)),a.setClear(0,0,0,1),l.setClear(1),h.setClear(0),Ge(n.DEPTH_TEST),l.setFunc(ua),Se(!1),T(lu),Ge(n.CULL_FACE),K(jn);function Ge(O){u[O]!==!0&&(n.enable(O),u[O]=!0)}function Pe(O){u[O]!==!1&&(n.disable(O),u[O]=!1)}function We(O,me){return d[O]!==me?(n.bindFramebuffer(O,me),d[O]=me,i&&(O===n.DRAW_FRAMEBUFFER&&(d[n.FRAMEBUFFER]=me),O===n.FRAMEBUFFER&&(d[n.DRAW_FRAMEBUFFER]=me)),!0):!1}function U(O,me){let ge=_,Be=!1;if(O)if(ge=g.get(me),ge===void 0&&(ge=[],g.set(me,ge)),O.isWebGLMultipleRenderTargets){let Ue=O.texture;if(ge.length!==Ue.length||ge[0]!==n.COLOR_ATTACHMENT0){for(let ct=0,ht=Ue.length;ct<ht;ct++)ge[ct]=n.COLOR_ATTACHMENT0+ct;ge.length=Ue.length,Be=!0}}else ge[0]!==n.COLOR_ATTACHMENT0&&(ge[0]=n.COLOR_ATTACHMENT0,Be=!0);else ge[0]!==n.BACK&&(ge[0]=n.BACK,Be=!0);Be&&(t.isWebGL2?n.drawBuffers(ge):e.get("WEBGL_draw_buffers").drawBuffersWEBGL(ge))}function pe(O){return m!==O?(n.useProgram(O),m=O,!0):!1}let $={[rs]:n.FUNC_ADD,[wp]:n.FUNC_SUBTRACT,[Ap]:n.FUNC_REVERSE_SUBTRACT};if(i)$[uu]=n.MIN,$[fu]=n.MAX;else{let O=e.get("EXT_blend_minmax");O!==null&&($[uu]=O.MIN_EXT,$[fu]=O.MAX_EXT)}let ue={[Rp]:n.ZERO,[Cp]:n.ONE,[Pp]:n.SRC_COLOR,[pc]:n.SRC_ALPHA,[Op]:n.SRC_ALPHA_SATURATE,[Up]:n.DST_COLOR,[Lp]:n.DST_ALPHA,[Ip]:n.ONE_MINUS_SRC_COLOR,[mc]:n.ONE_MINUS_SRC_ALPHA,[Np]:n.ONE_MINUS_DST_COLOR,[Dp]:n.ONE_MINUS_DST_ALPHA,[Fp]:n.CONSTANT_COLOR,[zp]:n.ONE_MINUS_CONSTANT_COLOR,[Bp]:n.CONSTANT_ALPHA,[kp]:n.ONE_MINUS_CONSTANT_ALPHA};function K(O,me,ge,Be,Ue,ct,ht,kt,rn,vt){if(O===jn){p===!0&&(Pe(n.BLEND),p=!1);return}if(p===!1&&(Ge(n.BLEND),p=!0),O!==Tp){if(O!==x||vt!==L){if((y!==rs||A!==rs)&&(n.blendEquation(n.FUNC_ADD),y=rs,A=rs),vt)switch(O){case Fi:n.blendFuncSeparate(n.ONE,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case _i:n.blendFunc(n.ONE,n.ONE);break;case cu:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case hu:n.blendFuncSeparate(n.ZERO,n.SRC_COLOR,n.ZERO,n.SRC_ALPHA);break;default:console.error("THREE.WebGLState: Invalid blending: ",O);break}else switch(O){case Fi:n.blendFuncSeparate(n.SRC_ALPHA,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case _i:n.blendFunc(n.SRC_ALPHA,n.ONE);break;case cu:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case hu:n.blendFunc(n.ZERO,n.SRC_COLOR);break;default:console.error("THREE.WebGLState: Invalid blending: ",O);break}S=null,P=null,R=null,D=null,v.set(0,0,0),b=0,x=O,L=vt}return}Ue=Ue||me,ct=ct||ge,ht=ht||Be,(me!==y||Ue!==A)&&(n.blendEquationSeparate($[me],$[Ue]),y=me,A=Ue),(ge!==S||Be!==P||ct!==R||ht!==D)&&(n.blendFuncSeparate(ue[ge],ue[Be],ue[ct],ue[ht]),S=ge,P=Be,R=ct,D=ht),(kt.equals(v)===!1||rn!==b)&&(n.blendColor(kt.r,kt.g,kt.b,rn),v.copy(kt),b=rn),x=O,L=!1}function Le(O,me){O.side===ft?Pe(n.CULL_FACE):Ge(n.CULL_FACE);let ge=O.side===Ot;me&&(ge=!ge),Se(ge),O.blending===Fi&&O.transparent===!1?K(jn):K(O.blending,O.blendEquation,O.blendSrc,O.blendDst,O.blendEquationAlpha,O.blendSrcAlpha,O.blendDstAlpha,O.blendColor,O.blendAlpha,O.premultipliedAlpha),l.setFunc(O.depthFunc),l.setTest(O.depthTest),l.setMask(O.depthWrite),a.setMask(O.colorWrite);let Be=O.stencilWrite;h.setTest(Be),Be&&(h.setMask(O.stencilWriteMask),h.setFunc(O.stencilFunc,O.stencilRef,O.stencilFuncMask),h.setOp(O.stencilFail,O.stencilZFail,O.stencilZPass)),H(O.polygonOffset,O.polygonOffsetFactor,O.polygonOffsetUnits),O.alphaToCoverage===!0?Ge(n.SAMPLE_ALPHA_TO_COVERAGE):Pe(n.SAMPLE_ALPHA_TO_COVERAGE)}function Se(O){z!==O&&(O?n.frontFace(n.CW):n.frontFace(n.CCW),z=O)}function T(O){O!==Ep?(Ge(n.CULL_FACE),O!==J&&(O===lu?n.cullFace(n.BACK):O===Sp?n.cullFace(n.FRONT):n.cullFace(n.FRONT_AND_BACK))):Pe(n.CULL_FACE),J=O}function E(O){O!==N&&(j&&n.lineWidth(O),N=O)}function H(O,me,ge){O?(Ge(n.POLYGON_OFFSET_FILL),(B!==me||W!==ge)&&(n.polygonOffset(me,ge),B=me,W=ge)):Pe(n.POLYGON_OFFSET_FILL)}function le(O){O?Ge(n.SCISSOR_TEST):Pe(n.SCISSOR_TEST)}function ne(O){O===void 0&&(O=n.TEXTURE0+Q-1),ae!==O&&(n.activeTexture(O),ae=O)}function ee(O,me,ge){ge===void 0&&(ae===null?ge=n.TEXTURE0+Q-1:ge=ae);let Be=be[ge];Be===void 0&&(Be={type:void 0,texture:void 0},be[ge]=Be),(Be.type!==O||Be.texture!==me)&&(ae!==ge&&(n.activeTexture(ge),ae=ge),n.bindTexture(O,me||ke[O]),Be.type=O,Be.texture=me)}function Ce(){let O=be[ae];O!==void 0&&O.type!==void 0&&(n.bindTexture(O.type,null),O.type=void 0,O.texture=void 0)}function Me(){try{n.compressedTexImage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function Te(){try{n.compressedTexImage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function ze(){try{n.texSubImage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function qe(){try{n.texSubImage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function ie(){try{n.compressedTexSubImage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function et(){try{n.compressedTexSubImage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function I(){try{n.texStorage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function se(){try{n.texStorage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function ye(){try{n.texImage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function fe(){try{n.texImage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function De(O){Ee.equals(O)===!1&&(n.scissor(O.x,O.y,O.z,O.w),Ee.copy(O))}function tt(O){Ie.equals(O)===!1&&(n.viewport(O.x,O.y,O.z,O.w),Ie.copy(O))}function at(O,me){let ge=f.get(me);ge===void 0&&(ge=new WeakMap,f.set(me,ge));let Be=ge.get(O);Be===void 0&&(Be=n.getUniformBlockIndex(me,O.name),ge.set(O,Be))}function Ke(O,me){let Be=f.get(me).get(O);c.get(me)!==Be&&(n.uniformBlockBinding(me,Be,O.__bindingPointIndex),c.set(me,Be))}function _e(){n.disable(n.BLEND),n.disable(n.CULL_FACE),n.disable(n.DEPTH_TEST),n.disable(n.POLYGON_OFFSET_FILL),n.disable(n.SCISSOR_TEST),n.disable(n.STENCIL_TEST),n.disable(n.SAMPLE_ALPHA_TO_COVERAGE),n.blendEquation(n.FUNC_ADD),n.blendFunc(n.ONE,n.ZERO),n.blendFuncSeparate(n.ONE,n.ZERO,n.ONE,n.ZERO),n.blendColor(0,0,0,0),n.colorMask(!0,!0,!0,!0),n.clearColor(0,0,0,0),n.depthMask(!0),n.depthFunc(n.LESS),n.clearDepth(1),n.stencilMask(4294967295),n.stencilFunc(n.ALWAYS,0,4294967295),n.stencilOp(n.KEEP,n.KEEP,n.KEEP),n.clearStencil(0),n.cullFace(n.BACK),n.frontFace(n.CCW),n.polygonOffset(0,0),n.activeTexture(n.TEXTURE0),n.bindFramebuffer(n.FRAMEBUFFER,null),i===!0&&(n.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),n.bindFramebuffer(n.READ_FRAMEBUFFER,null)),n.useProgram(null),n.lineWidth(1),n.scissor(0,0,n.canvas.width,n.canvas.height),n.viewport(0,0,n.canvas.width,n.canvas.height),u={},ae=null,be={},d={},g=new WeakMap,_=[],m=null,p=!1,x=null,y=null,S=null,P=null,A=null,R=null,D=null,v=new ve(0,0,0),b=0,L=!1,z=null,J=null,N=null,B=null,W=null,Ee.set(0,0,n.canvas.width,n.canvas.height),Ie.set(0,0,n.canvas.width,n.canvas.height),a.reset(),l.reset(),h.reset()}return{buffers:{color:a,depth:l,stencil:h},enable:Ge,disable:Pe,bindFramebuffer:We,drawBuffers:U,useProgram:pe,setBlending:K,setMaterial:Le,setFlipSided:Se,setCullFace:T,setLineWidth:E,setPolygonOffset:H,setScissorTest:le,activeTexture:ne,bindTexture:ee,unbindTexture:Ce,compressedTexImage2D:Me,compressedTexImage3D:Te,texImage2D:ye,texImage3D:fe,updateUBOMapping:at,uniformBlockBinding:Ke,texStorage2D:I,texStorage3D:se,texSubImage2D:ze,texSubImage3D:qe,compressedTexSubImage2D:ie,compressedTexSubImage3D:et,scissor:De,viewport:tt,reset:_e}}function gv(n,e,t,i,s,r,o){let a=s.isWebGL2,l=e.has("WEBGL_multisampled_render_to_texture")?e.get("WEBGL_multisampled_render_to_texture"):null,h=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),c=new WeakMap,f,u=new WeakMap,d=!1;try{d=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function g(T,E){return d?new OffscreenCanvas(T,E):va("canvas")}function _(T,E,H,le){let ne=1;if((T.width>le||T.height>le)&&(ne=le/Math.max(T.width,T.height)),ne<1||E===!0)if(typeof HTMLImageElement<"u"&&T instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&T instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&T instanceof ImageBitmap){let ee=E?ya:Math.floor,Ce=ee(ne*T.width),Me=ee(ne*T.height);f===void 0&&(f=g(Ce,Me));let Te=H?g(Ce,Me):f;return Te.width=Ce,Te.height=Me,Te.getContext("2d").drawImage(T,0,0,Ce,Me),console.warn("THREE.WebGLRenderer: Texture has been resized from ("+T.width+"x"+T.height+") to ("+Ce+"x"+Me+")."),Te}else return"data"in T&&console.warn("THREE.WebGLRenderer: Image in DataTexture is too big ("+T.width+"x"+T.height+")."),T;return T}function m(T){return Mc(T.width)&&Mc(T.height)}function p(T){return a?!1:T.wrapS!==Gn||T.wrapT!==Gn||T.minFilter!==cn&&T.minFilter!==In}function x(T,E){return T.generateMipmaps&&E&&T.minFilter!==cn&&T.minFilter!==In}function y(T){n.generateMipmap(T)}function S(T,E,H,le,ne=!1){if(a===!1)return E;if(T!==null){if(n[T]!==void 0)return n[T];console.warn("THREE.WebGLRenderer: Attempt to use non-existing WebGL internal format '"+T+"'")}let ee=E;if(E===n.RED&&(H===n.FLOAT&&(ee=n.R32F),H===n.HALF_FLOAT&&(ee=n.R16F),H===n.UNSIGNED_BYTE&&(ee=n.R8)),E===n.RED_INTEGER&&(H===n.UNSIGNED_BYTE&&(ee=n.R8UI),H===n.UNSIGNED_SHORT&&(ee=n.R16UI),H===n.UNSIGNED_INT&&(ee=n.R32UI),H===n.BYTE&&(ee=n.R8I),H===n.SHORT&&(ee=n.R16I),H===n.INT&&(ee=n.R32I)),E===n.RG&&(H===n.FLOAT&&(ee=n.RG32F),H===n.HALF_FLOAT&&(ee=n.RG16F),H===n.UNSIGNED_BYTE&&(ee=n.RG8)),E===n.RGBA){let Ce=ne?pa:ut.getTransfer(le);H===n.FLOAT&&(ee=n.RGBA32F),H===n.HALF_FLOAT&&(ee=n.RGBA16F),H===n.UNSIGNED_BYTE&&(ee=Ce===_t?n.SRGB8_ALPHA8:n.RGBA8),H===n.UNSIGNED_SHORT_4_4_4_4&&(ee=n.RGBA4),H===n.UNSIGNED_SHORT_5_5_5_1&&(ee=n.RGB5_A1)}return(ee===n.R16F||ee===n.R32F||ee===n.RG16F||ee===n.RG32F||ee===n.RGBA16F||ee===n.RGBA32F)&&e.get("EXT_color_buffer_float"),ee}function P(T,E,H){return x(T,H)===!0||T.isFramebufferTexture&&T.minFilter!==cn&&T.minFilter!==In?Math.log2(Math.max(E.width,E.height))+1:T.mipmaps!==void 0&&T.mipmaps.length>0?T.mipmaps.length:T.isCompressedTexture&&Array.isArray(T.image)?E.mipmaps.length:1}function A(T){return T===cn||T===du||T===Ll?n.NEAREST:n.LINEAR}function R(T){let E=T.target;E.removeEventListener("dispose",R),v(E),E.isVideoTexture&&c.delete(E)}function D(T){let E=T.target;E.removeEventListener("dispose",D),L(E)}function v(T){let E=i.get(T);if(E.__webglInit===void 0)return;let H=T.source,le=u.get(H);if(le){let ne=le[E.__cacheKey];ne.usedTimes--,ne.usedTimes===0&&b(T),Object.keys(le).length===0&&u.delete(H)}i.remove(T)}function b(T){let E=i.get(T);n.deleteTexture(E.__webglTexture);let H=T.source,le=u.get(H);delete le[E.__cacheKey],o.memory.textures--}function L(T){let E=T.texture,H=i.get(T),le=i.get(E);if(le.__webglTexture!==void 0&&(n.deleteTexture(le.__webglTexture),o.memory.textures--),T.depthTexture&&T.depthTexture.dispose(),T.isWebGLCubeRenderTarget)for(let ne=0;ne<6;ne++){if(Array.isArray(H.__webglFramebuffer[ne]))for(let ee=0;ee<H.__webglFramebuffer[ne].length;ee++)n.deleteFramebuffer(H.__webglFramebuffer[ne][ee]);else n.deleteFramebuffer(H.__webglFramebuffer[ne]);H.__webglDepthbuffer&&n.deleteRenderbuffer(H.__webglDepthbuffer[ne])}else{if(Array.isArray(H.__webglFramebuffer))for(let ne=0;ne<H.__webglFramebuffer.length;ne++)n.deleteFramebuffer(H.__webglFramebuffer[ne]);else n.deleteFramebuffer(H.__webglFramebuffer);if(H.__webglDepthbuffer&&n.deleteRenderbuffer(H.__webglDepthbuffer),H.__webglMultisampledFramebuffer&&n.deleteFramebuffer(H.__webglMultisampledFramebuffer),H.__webglColorRenderbuffer)for(let ne=0;ne<H.__webglColorRenderbuffer.length;ne++)H.__webglColorRenderbuffer[ne]&&n.deleteRenderbuffer(H.__webglColorRenderbuffer[ne]);H.__webglDepthRenderbuffer&&n.deleteRenderbuffer(H.__webglDepthRenderbuffer)}if(T.isWebGLMultipleRenderTargets)for(let ne=0,ee=E.length;ne<ee;ne++){let Ce=i.get(E[ne]);Ce.__webglTexture&&(n.deleteTexture(Ce.__webglTexture),o.memory.textures--),i.remove(E[ne])}i.remove(E),i.remove(T)}let z=0;function J(){z=0}function N(){let T=z;return T>=s.maxTextures&&console.warn("THREE.WebGLTextures: Trying to use "+T+" texture units while this GPU supports only "+s.maxTextures),z+=1,T}function B(T){let E=[];return E.push(T.wrapS),E.push(T.wrapT),E.push(T.wrapR||0),E.push(T.magFilter),E.push(T.minFilter),E.push(T.anisotropy),E.push(T.internalFormat),E.push(T.format),E.push(T.type),E.push(T.generateMipmaps),E.push(T.premultiplyAlpha),E.push(T.flipY),E.push(T.unpackAlignment),E.push(T.colorSpace),E.join()}function W(T,E){let H=i.get(T);if(T.isVideoTexture&&Le(T),T.isRenderTargetTexture===!1&&T.version>0&&H.__version!==T.version){let le=T.image;if(le===null)console.warn("THREE.WebGLRenderer: Texture marked for update but no image data found.");else if(le.complete===!1)console.warn("THREE.WebGLRenderer: Texture marked for update but image is incomplete");else{Ee(H,T,E);return}}t.bindTexture(n.TEXTURE_2D,H.__webglTexture,n.TEXTURE0+E)}function Q(T,E){let H=i.get(T);if(T.version>0&&H.__version!==T.version){Ee(H,T,E);return}t.bindTexture(n.TEXTURE_2D_ARRAY,H.__webglTexture,n.TEXTURE0+E)}function j(T,E){let H=i.get(T);if(T.version>0&&H.__version!==T.version){Ee(H,T,E);return}t.bindTexture(n.TEXTURE_3D,H.__webglTexture,n.TEXTURE0+E)}function Z(T,E){let H=i.get(T);if(T.version>0&&H.__version!==T.version){Ie(H,T,E);return}t.bindTexture(n.TEXTURE_CUBE_MAP,H.__webglTexture,n.TEXTURE0+E)}let re={[Hr]:n.REPEAT,[Gn]:n.CLAMP_TO_EDGE,[yc]:n.MIRRORED_REPEAT},ae={[cn]:n.NEAREST,[du]:n.NEAREST_MIPMAP_NEAREST,[Ll]:n.NEAREST_MIPMAP_LINEAR,[In]:n.LINEAR,[Kp]:n.LINEAR_MIPMAP_NEAREST,[Vr]:n.LINEAR_MIPMAP_LINEAR},be={[c0]:n.NEVER,[m0]:n.ALWAYS,[h0]:n.LESS,[td]:n.LEQUAL,[u0]:n.EQUAL,[p0]:n.GEQUAL,[f0]:n.GREATER,[d0]:n.NOTEQUAL};function q(T,E,H){if(H?(n.texParameteri(T,n.TEXTURE_WRAP_S,re[E.wrapS]),n.texParameteri(T,n.TEXTURE_WRAP_T,re[E.wrapT]),(T===n.TEXTURE_3D||T===n.TEXTURE_2D_ARRAY)&&n.texParameteri(T,n.TEXTURE_WRAP_R,re[E.wrapR]),n.texParameteri(T,n.TEXTURE_MAG_FILTER,ae[E.magFilter]),n.texParameteri(T,n.TEXTURE_MIN_FILTER,ae[E.minFilter])):(n.texParameteri(T,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(T,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE),(T===n.TEXTURE_3D||T===n.TEXTURE_2D_ARRAY)&&n.texParameteri(T,n.TEXTURE_WRAP_R,n.CLAMP_TO_EDGE),(E.wrapS!==Gn||E.wrapT!==Gn)&&console.warn("THREE.WebGLRenderer: Texture is not power of two. Texture.wrapS and Texture.wrapT should be set to THREE.ClampToEdgeWrapping."),n.texParameteri(T,n.TEXTURE_MAG_FILTER,A(E.magFilter)),n.texParameteri(T,n.TEXTURE_MIN_FILTER,A(E.minFilter)),E.minFilter!==cn&&E.minFilter!==In&&console.warn("THREE.WebGLRenderer: Texture is not power of two. Texture.minFilter should be set to THREE.NearestFilter or THREE.LinearFilter.")),E.compareFunction&&(n.texParameteri(T,n.TEXTURE_COMPARE_MODE,n.COMPARE_REF_TO_TEXTURE),n.texParameteri(T,n.TEXTURE_COMPARE_FUNC,be[E.compareFunction])),e.has("EXT_texture_filter_anisotropic")===!0){let le=e.get("EXT_texture_filter_anisotropic");if(E.magFilter===cn||E.minFilter!==Ll&&E.minFilter!==Vr||E.type===Ni&&e.has("OES_texture_float_linear")===!1||a===!1&&E.type===En&&e.has("OES_texture_half_float_linear")===!1)return;(E.anisotropy>1||i.get(E).__currentAnisotropy)&&(n.texParameterf(T,le.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(E.anisotropy,s.getMaxAnisotropy())),i.get(E).__currentAnisotropy=E.anisotropy)}}function oe(T,E){let H=!1;T.__webglInit===void 0&&(T.__webglInit=!0,E.addEventListener("dispose",R));let le=E.source,ne=u.get(le);ne===void 0&&(ne={},u.set(le,ne));let ee=B(E);if(ee!==T.__cacheKey){ne[ee]===void 0&&(ne[ee]={texture:n.createTexture(),usedTimes:0},o.memory.textures++,H=!0),ne[ee].usedTimes++;let Ce=ne[T.__cacheKey];Ce!==void 0&&(ne[T.__cacheKey].usedTimes--,Ce.usedTimes===0&&b(E)),T.__cacheKey=ee,T.__webglTexture=ne[ee].texture}return H}function Ee(T,E,H){let le=n.TEXTURE_2D;(E.isDataArrayTexture||E.isCompressedArrayTexture)&&(le=n.TEXTURE_2D_ARRAY),E.isData3DTexture&&(le=n.TEXTURE_3D);let ne=oe(T,E),ee=E.source;t.bindTexture(le,T.__webglTexture,n.TEXTURE0+H);let Ce=i.get(ee);if(ee.version!==Ce.__version||ne===!0){t.activeTexture(n.TEXTURE0+H);let Me=ut.getPrimaries(ut.workingColorSpace),Te=E.colorSpace===fn?null:ut.getPrimaries(E.colorSpace),ze=E.colorSpace===fn||Me===Te?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,E.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,E.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,E.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,ze);let qe=p(E)&&m(E.image)===!1,ie=_(E.image,qe,!1,s.maxTextureSize);ie=Se(E,ie);let et=m(ie)||a,I=r.convert(E.format,E.colorSpace),se=r.convert(E.type),ye=S(E.internalFormat,I,se,E.colorSpace,E.isVideoTexture);q(le,E,et);let fe,De=E.mipmaps,tt=a&&E.isVideoTexture!==!0&&ye!==jf,at=Ce.__version===void 0||ne===!0,Ke=P(E,ie,et);if(E.isDepthTexture)ye=n.DEPTH_COMPONENT,a?E.type===Ni?ye=n.DEPTH_COMPONENT32F:E.type===Ui?ye=n.DEPTH_COMPONENT24:E.type===ls?ye=n.DEPTH24_STENCIL8:ye=n.DEPTH_COMPONENT16:E.type===Ni&&console.error("WebGLRenderer: Floating point depth texture requires WebGL2."),E.format===cs&&ye===n.DEPTH_COMPONENT&&E.type!==hh&&E.type!==Ui&&(console.warn("THREE.WebGLRenderer: Use UnsignedShortType or UnsignedIntType for DepthFormat DepthTexture."),E.type=Ui,se=r.convert(E.type)),E.format===er&&ye===n.DEPTH_COMPONENT&&(ye=n.DEPTH_STENCIL,E.type!==ls&&(console.warn("THREE.WebGLRenderer: Use UnsignedInt248Type for DepthStencilFormat DepthTexture."),E.type=ls,se=r.convert(E.type))),at&&(tt?t.texStorage2D(n.TEXTURE_2D,1,ye,ie.width,ie.height):t.texImage2D(n.TEXTURE_2D,0,ye,ie.width,ie.height,0,I,se,null));else if(E.isDataTexture)if(De.length>0&&et){tt&&at&&t.texStorage2D(n.TEXTURE_2D,Ke,ye,De[0].width,De[0].height);for(let _e=0,O=De.length;_e<O;_e++)fe=De[_e],tt?t.texSubImage2D(n.TEXTURE_2D,_e,0,0,fe.width,fe.height,I,se,fe.data):t.texImage2D(n.TEXTURE_2D,_e,ye,fe.width,fe.height,0,I,se,fe.data);E.generateMipmaps=!1}else tt?(at&&t.texStorage2D(n.TEXTURE_2D,Ke,ye,ie.width,ie.height),t.texSubImage2D(n.TEXTURE_2D,0,0,0,ie.width,ie.height,I,se,ie.data)):t.texImage2D(n.TEXTURE_2D,0,ye,ie.width,ie.height,0,I,se,ie.data);else if(E.isCompressedTexture)if(E.isCompressedArrayTexture){tt&&at&&t.texStorage3D(n.TEXTURE_2D_ARRAY,Ke,ye,De[0].width,De[0].height,ie.depth);for(let _e=0,O=De.length;_e<O;_e++)fe=De[_e],E.format!==Wn?I!==null?tt?t.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,_e,0,0,0,fe.width,fe.height,ie.depth,I,fe.data,0,0):t.compressedTexImage3D(n.TEXTURE_2D_ARRAY,_e,ye,fe.width,fe.height,ie.depth,0,fe.data,0,0):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):tt?t.texSubImage3D(n.TEXTURE_2D_ARRAY,_e,0,0,0,fe.width,fe.height,ie.depth,I,se,fe.data):t.texImage3D(n.TEXTURE_2D_ARRAY,_e,ye,fe.width,fe.height,ie.depth,0,I,se,fe.data)}else{tt&&at&&t.texStorage2D(n.TEXTURE_2D,Ke,ye,De[0].width,De[0].height);for(let _e=0,O=De.length;_e<O;_e++)fe=De[_e],E.format!==Wn?I!==null?tt?t.compressedTexSubImage2D(n.TEXTURE_2D,_e,0,0,fe.width,fe.height,I,fe.data):t.compressedTexImage2D(n.TEXTURE_2D,_e,ye,fe.width,fe.height,0,fe.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):tt?t.texSubImage2D(n.TEXTURE_2D,_e,0,0,fe.width,fe.height,I,se,fe.data):t.texImage2D(n.TEXTURE_2D,_e,ye,fe.width,fe.height,0,I,se,fe.data)}else if(E.isDataArrayTexture)tt?(at&&t.texStorage3D(n.TEXTURE_2D_ARRAY,Ke,ye,ie.width,ie.height,ie.depth),t.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,0,ie.width,ie.height,ie.depth,I,se,ie.data)):t.texImage3D(n.TEXTURE_2D_ARRAY,0,ye,ie.width,ie.height,ie.depth,0,I,se,ie.data);else if(E.isData3DTexture)tt?(at&&t.texStorage3D(n.TEXTURE_3D,Ke,ye,ie.width,ie.height,ie.depth),t.texSubImage3D(n.TEXTURE_3D,0,0,0,0,ie.width,ie.height,ie.depth,I,se,ie.data)):t.texImage3D(n.TEXTURE_3D,0,ye,ie.width,ie.height,ie.depth,0,I,se,ie.data);else if(E.isFramebufferTexture){if(at)if(tt)t.texStorage2D(n.TEXTURE_2D,Ke,ye,ie.width,ie.height);else{let _e=ie.width,O=ie.height;for(let me=0;me<Ke;me++)t.texImage2D(n.TEXTURE_2D,me,ye,_e,O,0,I,se,null),_e>>=1,O>>=1}}else if(De.length>0&&et){tt&&at&&t.texStorage2D(n.TEXTURE_2D,Ke,ye,De[0].width,De[0].height);for(let _e=0,O=De.length;_e<O;_e++)fe=De[_e],tt?t.texSubImage2D(n.TEXTURE_2D,_e,0,0,I,se,fe):t.texImage2D(n.TEXTURE_2D,_e,ye,I,se,fe);E.generateMipmaps=!1}else tt?(at&&t.texStorage2D(n.TEXTURE_2D,Ke,ye,ie.width,ie.height),t.texSubImage2D(n.TEXTURE_2D,0,0,0,I,se,ie)):t.texImage2D(n.TEXTURE_2D,0,ye,I,se,ie);x(E,et)&&y(le),Ce.__version=ee.version,E.onUpdate&&E.onUpdate(E)}T.__version=E.version}function Ie(T,E,H){if(E.image.length!==6)return;let le=oe(T,E),ne=E.source;t.bindTexture(n.TEXTURE_CUBE_MAP,T.__webglTexture,n.TEXTURE0+H);let ee=i.get(ne);if(ne.version!==ee.__version||le===!0){t.activeTexture(n.TEXTURE0+H);let Ce=ut.getPrimaries(ut.workingColorSpace),Me=E.colorSpace===fn?null:ut.getPrimaries(E.colorSpace),Te=E.colorSpace===fn||Ce===Me?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,E.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,E.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,E.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,Te);let ze=E.isCompressedTexture||E.image[0].isCompressedTexture,qe=E.image[0]&&E.image[0].isDataTexture,ie=[];for(let _e=0;_e<6;_e++)!ze&&!qe?ie[_e]=_(E.image[_e],!1,!0,s.maxCubemapSize):ie[_e]=qe?E.image[_e].image:E.image[_e],ie[_e]=Se(E,ie[_e]);let et=ie[0],I=m(et)||a,se=r.convert(E.format,E.colorSpace),ye=r.convert(E.type),fe=S(E.internalFormat,se,ye,E.colorSpace),De=a&&E.isVideoTexture!==!0,tt=ee.__version===void 0||le===!0,at=P(E,et,I);q(n.TEXTURE_CUBE_MAP,E,I);let Ke;if(ze){De&&tt&&t.texStorage2D(n.TEXTURE_CUBE_MAP,at,fe,et.width,et.height);for(let _e=0;_e<6;_e++){Ke=ie[_e].mipmaps;for(let O=0;O<Ke.length;O++){let me=Ke[O];E.format!==Wn?se!==null?De?t.compressedTexSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,O,0,0,me.width,me.height,se,me.data):t.compressedTexImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,O,fe,me.width,me.height,0,me.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):De?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,O,0,0,me.width,me.height,se,ye,me.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,O,fe,me.width,me.height,0,se,ye,me.data)}}}else{Ke=E.mipmaps,De&&tt&&(Ke.length>0&&at++,t.texStorage2D(n.TEXTURE_CUBE_MAP,at,fe,ie[0].width,ie[0].height));for(let _e=0;_e<6;_e++)if(qe){De?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,0,0,0,ie[_e].width,ie[_e].height,se,ye,ie[_e].data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,0,fe,ie[_e].width,ie[_e].height,0,se,ye,ie[_e].data);for(let O=0;O<Ke.length;O++){let ge=Ke[O].image[_e].image;De?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,O+1,0,0,ge.width,ge.height,se,ye,ge.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,O+1,fe,ge.width,ge.height,0,se,ye,ge.data)}}else{De?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,0,0,0,se,ye,ie[_e]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,0,fe,se,ye,ie[_e]);for(let O=0;O<Ke.length;O++){let me=Ke[O];De?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,O+1,0,0,se,ye,me.image[_e]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,O+1,fe,se,ye,me.image[_e])}}}x(E,I)&&y(n.TEXTURE_CUBE_MAP),ee.__version=ne.version,E.onUpdate&&E.onUpdate(E)}T.__version=E.version}function Ae(T,E,H,le,ne,ee){let Ce=r.convert(H.format,H.colorSpace),Me=r.convert(H.type),Te=S(H.internalFormat,Ce,Me,H.colorSpace);if(!i.get(E).__hasExternalTextures){let qe=Math.max(1,E.width>>ee),ie=Math.max(1,E.height>>ee);ne===n.TEXTURE_3D||ne===n.TEXTURE_2D_ARRAY?t.texImage3D(ne,ee,Te,qe,ie,E.depth,0,Ce,Me,null):t.texImage2D(ne,ee,Te,qe,ie,0,Ce,Me,null)}t.bindFramebuffer(n.FRAMEBUFFER,T),K(E)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,le,ne,i.get(H).__webglTexture,0,ue(E)):(ne===n.TEXTURE_2D||ne>=n.TEXTURE_CUBE_MAP_POSITIVE_X&&ne<=n.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&n.framebufferTexture2D(n.FRAMEBUFFER,le,ne,i.get(H).__webglTexture,ee),t.bindFramebuffer(n.FRAMEBUFFER,null)}function ke(T,E,H){if(n.bindRenderbuffer(n.RENDERBUFFER,T),E.depthBuffer&&!E.stencilBuffer){let le=a===!0?n.DEPTH_COMPONENT24:n.DEPTH_COMPONENT16;if(H||K(E)){let ne=E.depthTexture;ne&&ne.isDepthTexture&&(ne.type===Ni?le=n.DEPTH_COMPONENT32F:ne.type===Ui&&(le=n.DEPTH_COMPONENT24));let ee=ue(E);K(E)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,ee,le,E.width,E.height):n.renderbufferStorageMultisample(n.RENDERBUFFER,ee,le,E.width,E.height)}else n.renderbufferStorage(n.RENDERBUFFER,le,E.width,E.height);n.framebufferRenderbuffer(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.RENDERBUFFER,T)}else if(E.depthBuffer&&E.stencilBuffer){let le=ue(E);H&&K(E)===!1?n.renderbufferStorageMultisample(n.RENDERBUFFER,le,n.DEPTH24_STENCIL8,E.width,E.height):K(E)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,le,n.DEPTH24_STENCIL8,E.width,E.height):n.renderbufferStorage(n.RENDERBUFFER,n.DEPTH_STENCIL,E.width,E.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.RENDERBUFFER,T)}else{let le=E.isWebGLMultipleRenderTargets===!0?E.texture:[E.texture];for(let ne=0;ne<le.length;ne++){let ee=le[ne],Ce=r.convert(ee.format,ee.colorSpace),Me=r.convert(ee.type),Te=S(ee.internalFormat,Ce,Me,ee.colorSpace),ze=ue(E);H&&K(E)===!1?n.renderbufferStorageMultisample(n.RENDERBUFFER,ze,Te,E.width,E.height):K(E)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,ze,Te,E.width,E.height):n.renderbufferStorage(n.RENDERBUFFER,Te,E.width,E.height)}}n.bindRenderbuffer(n.RENDERBUFFER,null)}function Ge(T,E){if(E&&E.isWebGLCubeRenderTarget)throw new Error("Depth Texture with cube render targets is not supported");if(t.bindFramebuffer(n.FRAMEBUFFER,T),!(E.depthTexture&&E.depthTexture.isDepthTexture))throw new Error("renderTarget.depthTexture must be an instance of THREE.DepthTexture");(!i.get(E.depthTexture).__webglTexture||E.depthTexture.image.width!==E.width||E.depthTexture.image.height!==E.height)&&(E.depthTexture.image.width=E.width,E.depthTexture.image.height=E.height,E.depthTexture.needsUpdate=!0),W(E.depthTexture,0);let le=i.get(E.depthTexture).__webglTexture,ne=ue(E);if(E.depthTexture.format===cs)K(E)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,le,0,ne):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,le,0);else if(E.depthTexture.format===er)K(E)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,le,0,ne):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,le,0);else throw new Error("Unknown depthTexture format")}function Pe(T){let E=i.get(T),H=T.isWebGLCubeRenderTarget===!0;if(T.depthTexture&&!E.__autoAllocateDepthBuffer){if(H)throw new Error("target.depthTexture not supported in Cube render targets");Ge(E.__webglFramebuffer,T)}else if(H){E.__webglDepthbuffer=[];for(let le=0;le<6;le++)t.bindFramebuffer(n.FRAMEBUFFER,E.__webglFramebuffer[le]),E.__webglDepthbuffer[le]=n.createRenderbuffer(),ke(E.__webglDepthbuffer[le],T,!1)}else t.bindFramebuffer(n.FRAMEBUFFER,E.__webglFramebuffer),E.__webglDepthbuffer=n.createRenderbuffer(),ke(E.__webglDepthbuffer,T,!1);t.bindFramebuffer(n.FRAMEBUFFER,null)}function We(T,E,H){let le=i.get(T);E!==void 0&&Ae(le.__webglFramebuffer,T,T.texture,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,0),H!==void 0&&Pe(T)}function U(T){let E=T.texture,H=i.get(T),le=i.get(E);T.addEventListener("dispose",D),T.isWebGLMultipleRenderTargets!==!0&&(le.__webglTexture===void 0&&(le.__webglTexture=n.createTexture()),le.__version=E.version,o.memory.textures++);let ne=T.isWebGLCubeRenderTarget===!0,ee=T.isWebGLMultipleRenderTargets===!0,Ce=m(T)||a;if(ne){H.__webglFramebuffer=[];for(let Me=0;Me<6;Me++)if(a&&E.mipmaps&&E.mipmaps.length>0){H.__webglFramebuffer[Me]=[];for(let Te=0;Te<E.mipmaps.length;Te++)H.__webglFramebuffer[Me][Te]=n.createFramebuffer()}else H.__webglFramebuffer[Me]=n.createFramebuffer()}else{if(a&&E.mipmaps&&E.mipmaps.length>0){H.__webglFramebuffer=[];for(let Me=0;Me<E.mipmaps.length;Me++)H.__webglFramebuffer[Me]=n.createFramebuffer()}else H.__webglFramebuffer=n.createFramebuffer();if(ee)if(s.drawBuffers){let Me=T.texture;for(let Te=0,ze=Me.length;Te<ze;Te++){let qe=i.get(Me[Te]);qe.__webglTexture===void 0&&(qe.__webglTexture=n.createTexture(),o.memory.textures++)}}else console.warn("THREE.WebGLRenderer: WebGLMultipleRenderTargets can only be used with WebGL2 or WEBGL_draw_buffers extension.");if(a&&T.samples>0&&K(T)===!1){let Me=ee?E:[E];H.__webglMultisampledFramebuffer=n.createFramebuffer(),H.__webglColorRenderbuffer=[],t.bindFramebuffer(n.FRAMEBUFFER,H.__webglMultisampledFramebuffer);for(let Te=0;Te<Me.length;Te++){let ze=Me[Te];H.__webglColorRenderbuffer[Te]=n.createRenderbuffer(),n.bindRenderbuffer(n.RENDERBUFFER,H.__webglColorRenderbuffer[Te]);let qe=r.convert(ze.format,ze.colorSpace),ie=r.convert(ze.type),et=S(ze.internalFormat,qe,ie,ze.colorSpace,T.isXRRenderTarget===!0),I=ue(T);n.renderbufferStorageMultisample(n.RENDERBUFFER,I,et,T.width,T.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+Te,n.RENDERBUFFER,H.__webglColorRenderbuffer[Te])}n.bindRenderbuffer(n.RENDERBUFFER,null),T.depthBuffer&&(H.__webglDepthRenderbuffer=n.createRenderbuffer(),ke(H.__webglDepthRenderbuffer,T,!0)),t.bindFramebuffer(n.FRAMEBUFFER,null)}}if(ne){t.bindTexture(n.TEXTURE_CUBE_MAP,le.__webglTexture),q(n.TEXTURE_CUBE_MAP,E,Ce);for(let Me=0;Me<6;Me++)if(a&&E.mipmaps&&E.mipmaps.length>0)for(let Te=0;Te<E.mipmaps.length;Te++)Ae(H.__webglFramebuffer[Me][Te],T,E,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+Me,Te);else Ae(H.__webglFramebuffer[Me],T,E,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+Me,0);x(E,Ce)&&y(n.TEXTURE_CUBE_MAP),t.unbindTexture()}else if(ee){let Me=T.texture;for(let Te=0,ze=Me.length;Te<ze;Te++){let qe=Me[Te],ie=i.get(qe);t.bindTexture(n.TEXTURE_2D,ie.__webglTexture),q(n.TEXTURE_2D,qe,Ce),Ae(H.__webglFramebuffer,T,qe,n.COLOR_ATTACHMENT0+Te,n.TEXTURE_2D,0),x(qe,Ce)&&y(n.TEXTURE_2D)}t.unbindTexture()}else{let Me=n.TEXTURE_2D;if((T.isWebGL3DRenderTarget||T.isWebGLArrayRenderTarget)&&(a?Me=T.isWebGL3DRenderTarget?n.TEXTURE_3D:n.TEXTURE_2D_ARRAY:console.error("THREE.WebGLTextures: THREE.Data3DTexture and THREE.DataArrayTexture only supported with WebGL2.")),t.bindTexture(Me,le.__webglTexture),q(Me,E,Ce),a&&E.mipmaps&&E.mipmaps.length>0)for(let Te=0;Te<E.mipmaps.length;Te++)Ae(H.__webglFramebuffer[Te],T,E,n.COLOR_ATTACHMENT0,Me,Te);else Ae(H.__webglFramebuffer,T,E,n.COLOR_ATTACHMENT0,Me,0);x(E,Ce)&&y(Me),t.unbindTexture()}T.depthBuffer&&Pe(T)}function pe(T){let E=m(T)||a,H=T.isWebGLMultipleRenderTargets===!0?T.texture:[T.texture];for(let le=0,ne=H.length;le<ne;le++){let ee=H[le];if(x(ee,E)){let Ce=T.isWebGLCubeRenderTarget?n.TEXTURE_CUBE_MAP:n.TEXTURE_2D,Me=i.get(ee).__webglTexture;t.bindTexture(Ce,Me),y(Ce),t.unbindTexture()}}}function $(T){if(a&&T.samples>0&&K(T)===!1){let E=T.isWebGLMultipleRenderTargets?T.texture:[T.texture],H=T.width,le=T.height,ne=n.COLOR_BUFFER_BIT,ee=[],Ce=T.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,Me=i.get(T),Te=T.isWebGLMultipleRenderTargets===!0;if(Te)for(let ze=0;ze<E.length;ze++)t.bindFramebuffer(n.FRAMEBUFFER,Me.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+ze,n.RENDERBUFFER,null),t.bindFramebuffer(n.FRAMEBUFFER,Me.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+ze,n.TEXTURE_2D,null,0);t.bindFramebuffer(n.READ_FRAMEBUFFER,Me.__webglMultisampledFramebuffer),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,Me.__webglFramebuffer);for(let ze=0;ze<E.length;ze++){ee.push(n.COLOR_ATTACHMENT0+ze),T.depthBuffer&&ee.push(Ce);let qe=Me.__ignoreDepthValues!==void 0?Me.__ignoreDepthValues:!1;if(qe===!1&&(T.depthBuffer&&(ne|=n.DEPTH_BUFFER_BIT),T.stencilBuffer&&(ne|=n.STENCIL_BUFFER_BIT)),Te&&n.framebufferRenderbuffer(n.READ_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.RENDERBUFFER,Me.__webglColorRenderbuffer[ze]),qe===!0&&(n.invalidateFramebuffer(n.READ_FRAMEBUFFER,[Ce]),n.invalidateFramebuffer(n.DRAW_FRAMEBUFFER,[Ce])),Te){let ie=i.get(E[ze]).__webglTexture;n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,ie,0)}n.blitFramebuffer(0,0,H,le,0,0,H,le,ne,n.NEAREST),h&&n.invalidateFramebuffer(n.READ_FRAMEBUFFER,ee)}if(t.bindFramebuffer(n.READ_FRAMEBUFFER,null),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),Te)for(let ze=0;ze<E.length;ze++){t.bindFramebuffer(n.FRAMEBUFFER,Me.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+ze,n.RENDERBUFFER,Me.__webglColorRenderbuffer[ze]);let qe=i.get(E[ze]).__webglTexture;t.bindFramebuffer(n.FRAMEBUFFER,Me.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+ze,n.TEXTURE_2D,qe,0)}t.bindFramebuffer(n.DRAW_FRAMEBUFFER,Me.__webglMultisampledFramebuffer)}}function ue(T){return Math.min(s.maxSamples,T.samples)}function K(T){let E=i.get(T);return a&&T.samples>0&&e.has("WEBGL_multisampled_render_to_texture")===!0&&E.__useRenderToTexture!==!1}function Le(T){let E=o.render.frame;c.get(T)!==E&&(c.set(T,E),T.update())}function Se(T,E){let H=T.colorSpace,le=T.format,ne=T.type;return T.isCompressedTexture===!0||T.isVideoTexture===!0||T.format===xc||H!==yi&&H!==fn&&(ut.getTransfer(H)===_t?a===!1?e.has("EXT_sRGB")===!0&&le===Wn?(T.format=xc,T.minFilter=In,T.generateMipmaps=!1):E=xa.sRGBToLinear(E):(le!==Wn||ne!==Bi)&&console.warn("THREE.WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):console.error("THREE.WebGLTextures: Unsupported texture color space:",H)),E}this.allocateTextureUnit=N,this.resetTextureUnits=J,this.setTexture2D=W,this.setTexture2DArray=Q,this.setTexture3D=j,this.setTextureCube=Z,this.rebindTextures=We,this.setupRenderTarget=U,this.updateRenderTargetMipmap=pe,this.updateMultisampleRenderTarget=$,this.setupDepthRenderbuffer=Pe,this.setupFrameBufferTexture=Ae,this.useMultisampledRTT=K}function _v(n,e,t){let i=t.isWebGL2;function s(r,o=fn){let a,l=ut.getTransfer(o);if(r===Bi)return n.UNSIGNED_BYTE;if(r===Yf)return n.UNSIGNED_SHORT_4_4_4_4;if(r===Zf)return n.UNSIGNED_SHORT_5_5_5_1;if(r===jp)return n.BYTE;if(r===Qp)return n.SHORT;if(r===hh)return n.UNSIGNED_SHORT;if(r===qf)return n.INT;if(r===Ui)return n.UNSIGNED_INT;if(r===Ni)return n.FLOAT;if(r===En)return i?n.HALF_FLOAT:(a=e.get("OES_texture_half_float"),a!==null?a.HALF_FLOAT_OES:null);if(r===e0)return n.ALPHA;if(r===Wn)return n.RGBA;if(r===t0)return n.LUMINANCE;if(r===n0)return n.LUMINANCE_ALPHA;if(r===cs)return n.DEPTH_COMPONENT;if(r===er)return n.DEPTH_STENCIL;if(r===xc)return a=e.get("EXT_sRGB"),a!==null?a.SRGB_ALPHA_EXT:null;if(r===i0)return n.RED;if(r===Jf)return n.RED_INTEGER;if(r===s0)return n.RG;if(r===$f)return n.RG_INTEGER;if(r===Kf)return n.RGBA_INTEGER;if(r===Dl||r===Ul||r===Nl||r===Ol)if(l===_t)if(a=e.get("WEBGL_compressed_texture_s3tc_srgb"),a!==null){if(r===Dl)return a.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(r===Ul)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(r===Nl)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(r===Ol)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(a=e.get("WEBGL_compressed_texture_s3tc"),a!==null){if(r===Dl)return a.COMPRESSED_RGB_S3TC_DXT1_EXT;if(r===Ul)return a.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(r===Nl)return a.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(r===Ol)return a.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(r===pu||r===mu||r===gu||r===_u)if(a=e.get("WEBGL_compressed_texture_pvrtc"),a!==null){if(r===pu)return a.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(r===mu)return a.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(r===gu)return a.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(r===_u)return a.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(r===jf)return a=e.get("WEBGL_compressed_texture_etc1"),a!==null?a.COMPRESSED_RGB_ETC1_WEBGL:null;if(r===yu||r===vu)if(a=e.get("WEBGL_compressed_texture_etc"),a!==null){if(r===yu)return l===_t?a.COMPRESSED_SRGB8_ETC2:a.COMPRESSED_RGB8_ETC2;if(r===vu)return l===_t?a.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:a.COMPRESSED_RGBA8_ETC2_EAC}else return null;if(r===xu||r===Mu||r===bu||r===Eu||r===Su||r===Tu||r===wu||r===Au||r===Ru||r===Cu||r===Pu||r===Iu||r===Lu||r===Du)if(a=e.get("WEBGL_compressed_texture_astc"),a!==null){if(r===xu)return l===_t?a.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:a.COMPRESSED_RGBA_ASTC_4x4_KHR;if(r===Mu)return l===_t?a.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:a.COMPRESSED_RGBA_ASTC_5x4_KHR;if(r===bu)return l===_t?a.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:a.COMPRESSED_RGBA_ASTC_5x5_KHR;if(r===Eu)return l===_t?a.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:a.COMPRESSED_RGBA_ASTC_6x5_KHR;if(r===Su)return l===_t?a.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:a.COMPRESSED_RGBA_ASTC_6x6_KHR;if(r===Tu)return l===_t?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:a.COMPRESSED_RGBA_ASTC_8x5_KHR;if(r===wu)return l===_t?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:a.COMPRESSED_RGBA_ASTC_8x6_KHR;if(r===Au)return l===_t?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:a.COMPRESSED_RGBA_ASTC_8x8_KHR;if(r===Ru)return l===_t?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:a.COMPRESSED_RGBA_ASTC_10x5_KHR;if(r===Cu)return l===_t?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:a.COMPRESSED_RGBA_ASTC_10x6_KHR;if(r===Pu)return l===_t?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:a.COMPRESSED_RGBA_ASTC_10x8_KHR;if(r===Iu)return l===_t?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:a.COMPRESSED_RGBA_ASTC_10x10_KHR;if(r===Lu)return l===_t?a.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:a.COMPRESSED_RGBA_ASTC_12x10_KHR;if(r===Du)return l===_t?a.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:a.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(r===Fl||r===Uu||r===Nu)if(a=e.get("EXT_texture_compression_bptc"),a!==null){if(r===Fl)return l===_t?a.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:a.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(r===Uu)return a.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(r===Nu)return a.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(r===r0||r===Ou||r===Fu||r===zu)if(a=e.get("EXT_texture_compression_rgtc"),a!==null){if(r===Fl)return a.COMPRESSED_RED_RGTC1_EXT;if(r===Ou)return a.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(r===Fu)return a.COMPRESSED_RED_GREEN_RGTC2_EXT;if(r===zu)return a.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return r===ls?i?n.UNSIGNED_INT_24_8:(a=e.get("WEBGL_depth_texture"),a!==null?a.UNSIGNED_INT_24_8_WEBGL:null):n[r]!==void 0?n[r]:null}return{convert:s}}var Uc=class extends jt{constructor(e=[]){super(),this.isArrayCamera=!0,this.cameras=e}},Oi=class extends Yt{constructor(){super(),this.isGroup=!0,this.type="Group"}},yv={type:"move"},zr=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new Oi,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new Oi,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new M,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new M),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new Oi,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new M,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new M),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){let t=this._hand;if(t)for(let i of e.hand.values())this._getHandJoint(t,i)}return this.dispatchEvent({type:"connected",data:e}),this}disconnect(e){return this.dispatchEvent({type:"disconnected",data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,i){let s=null,r=null,o=null,a=this._targetRay,l=this._grip,h=this._hand;if(e&&t.session.visibilityState!=="visible-blurred"){if(h&&e.hand){o=!0;for(let _ of e.hand.values()){let m=t.getJointPose(_,i),p=this._getHandJoint(h,_);m!==null&&(p.matrix.fromArray(m.transform.matrix),p.matrix.decompose(p.position,p.rotation,p.scale),p.matrixWorldNeedsUpdate=!0,p.jointRadius=m.radius),p.visible=m!==null}let c=h.joints["index-finger-tip"],f=h.joints["thumb-tip"],u=c.position.distanceTo(f.position),d=.02,g=.005;h.inputState.pinching&&u>d+g?(h.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:e.handedness,target:this})):!h.inputState.pinching&&u<=d-g&&(h.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:e.handedness,target:this}))}else l!==null&&e.gripSpace&&(r=t.getPose(e.gripSpace,i),r!==null&&(l.matrix.fromArray(r.transform.matrix),l.matrix.decompose(l.position,l.rotation,l.scale),l.matrixWorldNeedsUpdate=!0,r.linearVelocity?(l.hasLinearVelocity=!0,l.linearVelocity.copy(r.linearVelocity)):l.hasLinearVelocity=!1,r.angularVelocity?(l.hasAngularVelocity=!0,l.angularVelocity.copy(r.angularVelocity)):l.hasAngularVelocity=!1));a!==null&&(s=t.getPose(e.targetRaySpace,i),s===null&&r!==null&&(s=r),s!==null&&(a.matrix.fromArray(s.transform.matrix),a.matrix.decompose(a.position,a.rotation,a.scale),a.matrixWorldNeedsUpdate=!0,s.linearVelocity?(a.hasLinearVelocity=!0,a.linearVelocity.copy(s.linearVelocity)):a.hasLinearVelocity=!1,s.angularVelocity?(a.hasAngularVelocity=!0,a.angularVelocity.copy(s.angularVelocity)):a.hasAngularVelocity=!1,this.dispatchEvent(yv)))}return a!==null&&(a.visible=s!==null),l!==null&&(l.visible=r!==null),h!==null&&(h.visible=o!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){let i=new Oi;i.matrixAutoUpdate=!1,i.visible=!1,e.joints[t.jointName]=i,e.add(i)}return e.joints[t.jointName]}},Nc=class extends ti{constructor(e,t){super();let i=this,s=null,r=1,o=null,a="local-floor",l=1,h=null,c=null,f=null,u=null,d=null,g=null,_=t.getContextAttributes(),m=null,p=null,x=[],y=[],S=new Y,P=null,A=new jt;A.layers.enable(1),A.viewport=new Et;let R=new jt;R.layers.enable(2),R.viewport=new Et;let D=[A,R],v=new Uc;v.layers.enable(1),v.layers.enable(2);let b=null,L=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(q){let oe=x[q];return oe===void 0&&(oe=new zr,x[q]=oe),oe.getTargetRaySpace()},this.getControllerGrip=function(q){let oe=x[q];return oe===void 0&&(oe=new zr,x[q]=oe),oe.getGripSpace()},this.getHand=function(q){let oe=x[q];return oe===void 0&&(oe=new zr,x[q]=oe),oe.getHandSpace()};function z(q){let oe=y.indexOf(q.inputSource);if(oe===-1)return;let Ee=x[oe];Ee!==void 0&&(Ee.update(q.inputSource,q.frame,h||o),Ee.dispatchEvent({type:q.type,data:q.inputSource}))}function J(){s.removeEventListener("select",z),s.removeEventListener("selectstart",z),s.removeEventListener("selectend",z),s.removeEventListener("squeeze",z),s.removeEventListener("squeezestart",z),s.removeEventListener("squeezeend",z),s.removeEventListener("end",J),s.removeEventListener("inputsourceschange",N);for(let q=0;q<x.length;q++){let oe=y[q];oe!==null&&(y[q]=null,x[q].disconnect(oe))}b=null,L=null,e.setRenderTarget(m),d=null,u=null,f=null,s=null,p=null,be.stop(),i.isPresenting=!1,e.setPixelRatio(P),e.setSize(S.width,S.height,!1),i.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(q){r=q,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(q){a=q,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return h||o},this.setReferenceSpace=function(q){h=q},this.getBaseLayer=function(){return u!==null?u:d},this.getBinding=function(){return f},this.getFrame=function(){return g},this.getSession=function(){return s},this.setSession=async function(q){if(s=q,s!==null){if(m=e.getRenderTarget(),s.addEventListener("select",z),s.addEventListener("selectstart",z),s.addEventListener("selectend",z),s.addEventListener("squeeze",z),s.addEventListener("squeezestart",z),s.addEventListener("squeezeend",z),s.addEventListener("end",J),s.addEventListener("inputsourceschange",N),_.xrCompatible!==!0&&await t.makeXRCompatible(),P=e.getPixelRatio(),e.getSize(S),s.renderState.layers===void 0||e.capabilities.isWebGL2===!1){let oe={antialias:s.renderState.layers===void 0?_.antialias:!0,alpha:!0,depth:_.depth,stencil:_.stencil,framebufferScaleFactor:r};d=new XRWebGLLayer(s,t,oe),s.updateRenderState({baseLayer:d}),e.setPixelRatio(1),e.setSize(d.framebufferWidth,d.framebufferHeight,!1),p=new qt(d.framebufferWidth,d.framebufferHeight,{format:Wn,type:Bi,colorSpace:e.outputColorSpace,stencilBuffer:_.stencil})}else{let oe=null,Ee=null,Ie=null;_.depth&&(Ie=_.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,oe=_.stencil?er:cs,Ee=_.stencil?ls:Ui);let Ae={colorFormat:t.RGBA8,depthFormat:Ie,scaleFactor:r};f=new XRWebGLBinding(s,t),u=f.createProjectionLayer(Ae),s.updateRenderState({layers:[u]}),e.setPixelRatio(1),e.setSize(u.textureWidth,u.textureHeight,!1),p=new qt(u.textureWidth,u.textureHeight,{format:Wn,type:Bi,depthTexture:new Ra(u.textureWidth,u.textureHeight,Ee,void 0,void 0,void 0,void 0,void 0,void 0,oe),stencilBuffer:_.stencil,colorSpace:e.outputColorSpace,samples:_.antialias?4:0});let ke=e.properties.get(p);ke.__ignoreDepthValues=u.ignoreDepthValues}p.isXRRenderTarget=!0,this.setFoveation(l),h=null,o=await s.requestReferenceSpace(a),be.setContext(s),be.start(),i.isPresenting=!0,i.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(s!==null)return s.environmentBlendMode};function N(q){for(let oe=0;oe<q.removed.length;oe++){let Ee=q.removed[oe],Ie=y.indexOf(Ee);Ie>=0&&(y[Ie]=null,x[Ie].disconnect(Ee))}for(let oe=0;oe<q.added.length;oe++){let Ee=q.added[oe],Ie=y.indexOf(Ee);if(Ie===-1){for(let ke=0;ke<x.length;ke++)if(ke>=y.length){y.push(Ee),Ie=ke;break}else if(y[ke]===null){y[ke]=Ee,Ie=ke;break}if(Ie===-1)break}let Ae=x[Ie];Ae&&Ae.connect(Ee)}}let B=new M,W=new M;function Q(q,oe,Ee){B.setFromMatrixPosition(oe.matrixWorld),W.setFromMatrixPosition(Ee.matrixWorld);let Ie=B.distanceTo(W),Ae=oe.projectionMatrix.elements,ke=Ee.projectionMatrix.elements,Ge=Ae[14]/(Ae[10]-1),Pe=Ae[14]/(Ae[10]+1),We=(Ae[9]+1)/Ae[5],U=(Ae[9]-1)/Ae[5],pe=(Ae[8]-1)/Ae[0],$=(ke[8]+1)/ke[0],ue=Ge*pe,K=Ge*$,Le=Ie/(-pe+$),Se=Le*-pe;oe.matrixWorld.decompose(q.position,q.quaternion,q.scale),q.translateX(Se),q.translateZ(Le),q.matrixWorld.compose(q.position,q.quaternion,q.scale),q.matrixWorldInverse.copy(q.matrixWorld).invert();let T=Ge+Le,E=Pe+Le,H=ue-Se,le=K+(Ie-Se),ne=We*Pe/E*T,ee=U*Pe/E*T;q.projectionMatrix.makePerspective(H,le,ne,ee,T,E),q.projectionMatrixInverse.copy(q.projectionMatrix).invert()}function j(q,oe){oe===null?q.matrixWorld.copy(q.matrix):q.matrixWorld.multiplyMatrices(oe.matrixWorld,q.matrix),q.matrixWorldInverse.copy(q.matrixWorld).invert()}this.updateCamera=function(q){if(s===null)return;v.near=R.near=A.near=q.near,v.far=R.far=A.far=q.far,(b!==v.near||L!==v.far)&&(s.updateRenderState({depthNear:v.near,depthFar:v.far}),b=v.near,L=v.far);let oe=q.parent,Ee=v.cameras;j(v,oe);for(let Ie=0;Ie<Ee.length;Ie++)j(Ee[Ie],oe);Ee.length===2?Q(v,A,R):v.projectionMatrix.copy(A.projectionMatrix),Z(q,v,oe)};function Z(q,oe,Ee){Ee===null?q.matrix.copy(oe.matrixWorld):(q.matrix.copy(Ee.matrixWorld),q.matrix.invert(),q.matrix.multiply(oe.matrixWorld)),q.matrix.decompose(q.position,q.quaternion,q.scale),q.updateMatrixWorld(!0),q.projectionMatrix.copy(oe.projectionMatrix),q.projectionMatrixInverse.copy(oe.projectionMatrixInverse),q.isPerspectiveCamera&&(q.fov=Gr*2*Math.atan(1/q.projectionMatrix.elements[5]),q.zoom=1)}this.getCamera=function(){return v},this.getFoveation=function(){if(!(u===null&&d===null))return l},this.setFoveation=function(q){l=q,u!==null&&(u.fixedFoveation=q),d!==null&&d.fixedFoveation!==void 0&&(d.fixedFoveation=q)};let re=null;function ae(q,oe){if(c=oe.getViewerPose(h||o),g=oe,c!==null){let Ee=c.views;d!==null&&(e.setRenderTargetFramebuffer(p,d.framebuffer),e.setRenderTarget(p));let Ie=!1;Ee.length!==v.cameras.length&&(v.cameras.length=0,Ie=!0);for(let Ae=0;Ae<Ee.length;Ae++){let ke=Ee[Ae],Ge=null;if(d!==null)Ge=d.getViewport(ke);else{let We=f.getViewSubImage(u,ke);Ge=We.viewport,Ae===0&&(e.setRenderTargetTextures(p,We.colorTexture,u.ignoreDepthValues?void 0:We.depthStencilTexture),e.setRenderTarget(p))}let Pe=D[Ae];Pe===void 0&&(Pe=new jt,Pe.layers.enable(Ae),Pe.viewport=new Et,D[Ae]=Pe),Pe.matrix.fromArray(ke.transform.matrix),Pe.matrix.decompose(Pe.position,Pe.quaternion,Pe.scale),Pe.projectionMatrix.fromArray(ke.projectionMatrix),Pe.projectionMatrixInverse.copy(Pe.projectionMatrix).invert(),Pe.viewport.set(Ge.x,Ge.y,Ge.width,Ge.height),Ae===0&&(v.matrix.copy(Pe.matrix),v.matrix.decompose(v.position,v.quaternion,v.scale)),Ie===!0&&v.cameras.push(Pe)}}for(let Ee=0;Ee<x.length;Ee++){let Ie=y[Ee],Ae=x[Ee];Ie!==null&&Ae!==void 0&&Ae.update(Ie,oe,h||o)}re&&re(q,oe),oe.detectedPlanes&&i.dispatchEvent({type:"planesdetected",data:oe}),g=null}let be=new rd;be.setAnimationLoop(ae),this.setAnimationLoop=function(q){re=q},this.dispose=function(){}}};function vv(n,e){function t(m,p){m.matrixAutoUpdate===!0&&m.updateMatrix(),p.value.copy(m.matrix)}function i(m,p){p.color.getRGB(m.fogColor.value,sd(n)),p.isFog?(m.fogNear.value=p.near,m.fogFar.value=p.far):p.isFogExp2&&(m.fogDensity.value=p.density)}function s(m,p,x,y,S){p.isMeshBasicMaterial||p.isMeshLambertMaterial?r(m,p):p.isMeshToonMaterial?(r(m,p),f(m,p)):p.isMeshPhongMaterial?(r(m,p),c(m,p)):p.isMeshStandardMaterial?(r(m,p),u(m,p),p.isMeshPhysicalMaterial&&d(m,p,S)):p.isMeshMatcapMaterial?(r(m,p),g(m,p)):p.isMeshDepthMaterial?r(m,p):p.isMeshDistanceMaterial?(r(m,p),_(m,p)):p.isMeshNormalMaterial?r(m,p):p.isLineBasicMaterial?(o(m,p),p.isLineDashedMaterial&&a(m,p)):p.isPointsMaterial?l(m,p,x,y):p.isSpriteMaterial?h(m,p):p.isShadowMaterial?(m.color.value.copy(p.color),m.opacity.value=p.opacity):p.isShaderMaterial&&(p.uniformsNeedUpdate=!1)}function r(m,p){m.opacity.value=p.opacity,p.color&&m.diffuse.value.copy(p.color),p.emissive&&m.emissive.value.copy(p.emissive).multiplyScalar(p.emissiveIntensity),p.map&&(m.map.value=p.map,t(p.map,m.mapTransform)),p.alphaMap&&(m.alphaMap.value=p.alphaMap,t(p.alphaMap,m.alphaMapTransform)),p.bumpMap&&(m.bumpMap.value=p.bumpMap,t(p.bumpMap,m.bumpMapTransform),m.bumpScale.value=p.bumpScale,p.side===Ot&&(m.bumpScale.value*=-1)),p.normalMap&&(m.normalMap.value=p.normalMap,t(p.normalMap,m.normalMapTransform),m.normalScale.value.copy(p.normalScale),p.side===Ot&&m.normalScale.value.negate()),p.displacementMap&&(m.displacementMap.value=p.displacementMap,t(p.displacementMap,m.displacementMapTransform),m.displacementScale.value=p.displacementScale,m.displacementBias.value=p.displacementBias),p.emissiveMap&&(m.emissiveMap.value=p.emissiveMap,t(p.emissiveMap,m.emissiveMapTransform)),p.specularMap&&(m.specularMap.value=p.specularMap,t(p.specularMap,m.specularMapTransform)),p.alphaTest>0&&(m.alphaTest.value=p.alphaTest);let x=e.get(p).envMap;if(x&&(m.envMap.value=x,m.flipEnvMap.value=x.isCubeTexture&&x.isRenderTargetTexture===!1?-1:1,m.reflectivity.value=p.reflectivity,m.ior.value=p.ior,m.refractionRatio.value=p.refractionRatio),p.lightMap){m.lightMap.value=p.lightMap;let y=n._useLegacyLights===!0?Math.PI:1;m.lightMapIntensity.value=p.lightMapIntensity*y,t(p.lightMap,m.lightMapTransform)}p.aoMap&&(m.aoMap.value=p.aoMap,m.aoMapIntensity.value=p.aoMapIntensity,t(p.aoMap,m.aoMapTransform))}function o(m,p){m.diffuse.value.copy(p.color),m.opacity.value=p.opacity,p.map&&(m.map.value=p.map,t(p.map,m.mapTransform))}function a(m,p){m.dashSize.value=p.dashSize,m.totalSize.value=p.dashSize+p.gapSize,m.scale.value=p.scale}function l(m,p,x,y){m.diffuse.value.copy(p.color),m.opacity.value=p.opacity,m.size.value=p.size*x,m.scale.value=y*.5,p.map&&(m.map.value=p.map,t(p.map,m.uvTransform)),p.alphaMap&&(m.alphaMap.value=p.alphaMap,t(p.alphaMap,m.alphaMapTransform)),p.alphaTest>0&&(m.alphaTest.value=p.alphaTest)}function h(m,p){m.diffuse.value.copy(p.color),m.opacity.value=p.opacity,m.rotation.value=p.rotation,p.map&&(m.map.value=p.map,t(p.map,m.mapTransform)),p.alphaMap&&(m.alphaMap.value=p.alphaMap,t(p.alphaMap,m.alphaMapTransform)),p.alphaTest>0&&(m.alphaTest.value=p.alphaTest)}function c(m,p){m.specular.value.copy(p.specular),m.shininess.value=Math.max(p.shininess,1e-4)}function f(m,p){p.gradientMap&&(m.gradientMap.value=p.gradientMap)}function u(m,p){m.metalness.value=p.metalness,p.metalnessMap&&(m.metalnessMap.value=p.metalnessMap,t(p.metalnessMap,m.metalnessMapTransform)),m.roughness.value=p.roughness,p.roughnessMap&&(m.roughnessMap.value=p.roughnessMap,t(p.roughnessMap,m.roughnessMapTransform)),e.get(p).envMap&&(m.envMapIntensity.value=p.envMapIntensity)}function d(m,p,x){m.ior.value=p.ior,p.sheen>0&&(m.sheenColor.value.copy(p.sheenColor).multiplyScalar(p.sheen),m.sheenRoughness.value=p.sheenRoughness,p.sheenColorMap&&(m.sheenColorMap.value=p.sheenColorMap,t(p.sheenColorMap,m.sheenColorMapTransform)),p.sheenRoughnessMap&&(m.sheenRoughnessMap.value=p.sheenRoughnessMap,t(p.sheenRoughnessMap,m.sheenRoughnessMapTransform))),p.clearcoat>0&&(m.clearcoat.value=p.clearcoat,m.clearcoatRoughness.value=p.clearcoatRoughness,p.clearcoatMap&&(m.clearcoatMap.value=p.clearcoatMap,t(p.clearcoatMap,m.clearcoatMapTransform)),p.clearcoatRoughnessMap&&(m.clearcoatRoughnessMap.value=p.clearcoatRoughnessMap,t(p.clearcoatRoughnessMap,m.clearcoatRoughnessMapTransform)),p.clearcoatNormalMap&&(m.clearcoatNormalMap.value=p.clearcoatNormalMap,t(p.clearcoatNormalMap,m.clearcoatNormalMapTransform),m.clearcoatNormalScale.value.copy(p.clearcoatNormalScale),p.side===Ot&&m.clearcoatNormalScale.value.negate())),p.iridescence>0&&(m.iridescence.value=p.iridescence,m.iridescenceIOR.value=p.iridescenceIOR,m.iridescenceThicknessMinimum.value=p.iridescenceThicknessRange[0],m.iridescenceThicknessMaximum.value=p.iridescenceThicknessRange[1],p.iridescenceMap&&(m.iridescenceMap.value=p.iridescenceMap,t(p.iridescenceMap,m.iridescenceMapTransform)),p.iridescenceThicknessMap&&(m.iridescenceThicknessMap.value=p.iridescenceThicknessMap,t(p.iridescenceThicknessMap,m.iridescenceThicknessMapTransform))),p.transmission>0&&(m.transmission.value=p.transmission,m.transmissionSamplerMap.value=x.texture,m.transmissionSamplerSize.value.set(x.width,x.height),p.transmissionMap&&(m.transmissionMap.value=p.transmissionMap,t(p.transmissionMap,m.transmissionMapTransform)),m.thickness.value=p.thickness,p.thicknessMap&&(m.thicknessMap.value=p.thicknessMap,t(p.thicknessMap,m.thicknessMapTransform)),m.attenuationDistance.value=p.attenuationDistance,m.attenuationColor.value.copy(p.attenuationColor)),p.anisotropy>0&&(m.anisotropyVector.value.set(p.anisotropy*Math.cos(p.anisotropyRotation),p.anisotropy*Math.sin(p.anisotropyRotation)),p.anisotropyMap&&(m.anisotropyMap.value=p.anisotropyMap,t(p.anisotropyMap,m.anisotropyMapTransform))),m.specularIntensity.value=p.specularIntensity,m.specularColor.value.copy(p.specularColor),p.specularColorMap&&(m.specularColorMap.value=p.specularColorMap,t(p.specularColorMap,m.specularColorMapTransform)),p.specularIntensityMap&&(m.specularIntensityMap.value=p.specularIntensityMap,t(p.specularIntensityMap,m.specularIntensityMapTransform))}function g(m,p){p.matcap&&(m.matcap.value=p.matcap)}function _(m,p){let x=e.get(p).light;m.referencePosition.value.setFromMatrixPosition(x.matrixWorld),m.nearDistance.value=x.shadow.camera.near,m.farDistance.value=x.shadow.camera.far}return{refreshFogUniforms:i,refreshMaterialUniforms:s}}function xv(n,e,t,i){let s={},r={},o=[],a=t.isWebGL2?n.getParameter(n.MAX_UNIFORM_BUFFER_BINDINGS):0;function l(x,y){let S=y.program;i.uniformBlockBinding(x,S)}function h(x,y){let S=s[x.id];S===void 0&&(g(x),S=c(x),s[x.id]=S,x.addEventListener("dispose",m));let P=y.program;i.updateUBOMapping(x,P);let A=e.render.frame;r[x.id]!==A&&(u(x),r[x.id]=A)}function c(x){let y=f();x.__bindingPointIndex=y;let S=n.createBuffer(),P=x.__size,A=x.usage;return n.bindBuffer(n.UNIFORM_BUFFER,S),n.bufferData(n.UNIFORM_BUFFER,P,A),n.bindBuffer(n.UNIFORM_BUFFER,null),n.bindBufferBase(n.UNIFORM_BUFFER,y,S),S}function f(){for(let x=0;x<a;x++)if(o.indexOf(x)===-1)return o.push(x),x;return console.error("THREE.WebGLRenderer: Maximum number of simultaneously usable uniforms groups reached."),0}function u(x){let y=s[x.id],S=x.uniforms,P=x.__cache;n.bindBuffer(n.UNIFORM_BUFFER,y);for(let A=0,R=S.length;A<R;A++){let D=Array.isArray(S[A])?S[A]:[S[A]];for(let v=0,b=D.length;v<b;v++){let L=D[v];if(d(L,A,v,P)===!0){let z=L.__offset,J=Array.isArray(L.value)?L.value:[L.value],N=0;for(let B=0;B<J.length;B++){let W=J[B],Q=_(W);typeof W=="number"||typeof W=="boolean"?(L.__data[0]=W,n.bufferSubData(n.UNIFORM_BUFFER,z+N,L.__data)):W.isMatrix3?(L.__data[0]=W.elements[0],L.__data[1]=W.elements[1],L.__data[2]=W.elements[2],L.__data[3]=0,L.__data[4]=W.elements[3],L.__data[5]=W.elements[4],L.__data[6]=W.elements[5],L.__data[7]=0,L.__data[8]=W.elements[6],L.__data[9]=W.elements[7],L.__data[10]=W.elements[8],L.__data[11]=0):(W.toArray(L.__data,N),N+=Q.storage/Float32Array.BYTES_PER_ELEMENT)}n.bufferSubData(n.UNIFORM_BUFFER,z,L.__data)}}}n.bindBuffer(n.UNIFORM_BUFFER,null)}function d(x,y,S,P){let A=x.value,R=y+"_"+S;if(P[R]===void 0)return typeof A=="number"||typeof A=="boolean"?P[R]=A:P[R]=A.clone(),!0;{let D=P[R];if(typeof A=="number"||typeof A=="boolean"){if(D!==A)return P[R]=A,!0}else if(D.equals(A)===!1)return D.copy(A),!0}return!1}function g(x){let y=x.uniforms,S=0,P=16;for(let R=0,D=y.length;R<D;R++){let v=Array.isArray(y[R])?y[R]:[y[R]];for(let b=0,L=v.length;b<L;b++){let z=v[b],J=Array.isArray(z.value)?z.value:[z.value];for(let N=0,B=J.length;N<B;N++){let W=J[N],Q=_(W),j=S%P;j!==0&&P-j<Q.boundary&&(S+=P-j),z.__data=new Float32Array(Q.storage/Float32Array.BYTES_PER_ELEMENT),z.__offset=S,S+=Q.storage}}}let A=S%P;return A>0&&(S+=P-A),x.__size=S,x.__cache={},this}function _(x){let y={boundary:0,storage:0};return typeof x=="number"||typeof x=="boolean"?(y.boundary=4,y.storage=4):x.isVector2?(y.boundary=8,y.storage=8):x.isVector3||x.isColor?(y.boundary=16,y.storage=12):x.isVector4?(y.boundary=16,y.storage=16):x.isMatrix3?(y.boundary=48,y.storage=48):x.isMatrix4?(y.boundary=64,y.storage=64):x.isTexture?console.warn("THREE.WebGLRenderer: Texture samplers can not be part of an uniforms group."):console.warn("THREE.WebGLRenderer: Unsupported uniform value type.",x),y}function m(x){let y=x.target;y.removeEventListener("dispose",m);let S=o.indexOf(y.__bindingPointIndex);o.splice(S,1),n.deleteBuffer(s[y.id]),delete s[y.id],delete r[y.id]}function p(){for(let x in s)n.deleteBuffer(s[x]);o=[],s={},r={}}return{bind:l,update:h,dispose:p}}var qr=class{constructor(e={}){let{canvas:t=P0(),context:i=null,depth:s=!0,stencil:r=!0,alpha:o=!1,antialias:a=!1,premultipliedAlpha:l=!0,preserveDrawingBuffer:h=!1,powerPreference:c="default",failIfMajorPerformanceCaveat:f=!1}=e;this.isWebGLRenderer=!0;let u;i!==null?u=i.getContextAttributes().alpha:u=o;let d=new Uint32Array(4),g=new Int32Array(4),_=null,m=null,p=[],x=[];this.domElement=t,this.debug={checkShaderErrors:!0,onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this._outputColorSpace=Pt,this._useLegacyLights=!1,this.toneMapping=zi,this.toneMappingExposure=1;let y=this,S=!1,P=0,A=0,R=null,D=-1,v=null,b=new Et,L=new Et,z=null,J=new ve(0),N=0,B=t.width,W=t.height,Q=1,j=null,Z=null,re=new Et(0,0,B,W),ae=new Et(0,0,B,W),be=!1,q=new Xr,oe=!1,Ee=!1,Ie=null,Ae=new xt,ke=new Y,Ge=new M,Pe={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0};function We(){return R===null?Q:1}let U=i;function pe(w,k){for(let G=0;G<w.length;G++){let X=w[G],V=t.getContext(X,k);if(V!==null)return V}return null}try{let w={alpha:!0,depth:s,stencil:r,antialias:a,premultipliedAlpha:l,preserveDrawingBuffer:h,powerPreference:c,failIfMajorPerformanceCaveat:f};if("setAttribute"in t&&t.setAttribute("data-engine",`three.js r${sh}`),t.addEventListener("webglcontextlost",_e,!1),t.addEventListener("webglcontextrestored",O,!1),t.addEventListener("webglcontextcreationerror",me,!1),U===null){let k=["webgl2","webgl","experimental-webgl"];if(y.isWebGL1Renderer===!0&&k.shift(),U=pe(k,w),U===null)throw pe(k)?new Error("Error creating WebGL context with your selected attributes."):new Error("Error creating WebGL context.")}typeof WebGLRenderingContext<"u"&&U instanceof WebGLRenderingContext&&console.warn("THREE.WebGLRenderer: WebGL 1 support was deprecated in r153 and will be removed in r163."),U.getShaderPrecisionFormat===void 0&&(U.getShaderPrecisionFormat=function(){return{rangeMin:1,rangeMax:1,precision:1}})}catch(w){throw console.error("THREE.WebGLRenderer: "+w.message),w}let $,ue,K,Le,Se,T,E,H,le,ne,ee,Ce,Me,Te,ze,qe,ie,et,I,se,ye,fe,De,tt;function at(){$=new B_(U),ue=new D_(U,$,e),$.init(ue),fe=new _v(U,$,ue),K=new mv(U,$,ue),Le=new V_(U),Se=new iv,T=new gv(U,$,K,Se,ue,fe,Le),E=new N_(y),H=new z_(y),le=new $0(U,ue),De=new I_(U,$,le,ue),ne=new k_(U,le,Le,De),ee=new q_(U,ne,le,Le),I=new X_(U,ue,T),qe=new U_(Se),Ce=new nv(y,E,H,$,ue,De,qe),Me=new vv(y,Se),Te=new rv,ze=new uv($,ue),et=new P_(y,E,H,K,ee,u,l),ie=new pv(y,ee,ue),tt=new xv(U,Le,ue,K),se=new L_(U,$,Le,ue),ye=new H_(U,$,Le,ue),Le.programs=Ce.programs,y.capabilities=ue,y.extensions=$,y.properties=Se,y.renderLists=Te,y.shadowMap=ie,y.state=K,y.info=Le}at();let Ke=new Nc(y,U);this.xr=Ke,this.getContext=function(){return U},this.getContextAttributes=function(){return U.getContextAttributes()},this.forceContextLoss=function(){let w=$.get("WEBGL_lose_context");w&&w.loseContext()},this.forceContextRestore=function(){let w=$.get("WEBGL_lose_context");w&&w.restoreContext()},this.getPixelRatio=function(){return Q},this.setPixelRatio=function(w){w!==void 0&&(Q=w,this.setSize(B,W,!1))},this.getSize=function(w){return w.set(B,W)},this.setSize=function(w,k,G=!0){if(Ke.isPresenting){console.warn("THREE.WebGLRenderer: Can't change size while VR device is presenting.");return}B=w,W=k,t.width=Math.floor(w*Q),t.height=Math.floor(k*Q),G===!0&&(t.style.width=w+"px",t.style.height=k+"px"),this.setViewport(0,0,w,k)},this.getDrawingBufferSize=function(w){return w.set(B*Q,W*Q).floor()},this.setDrawingBufferSize=function(w,k,G){B=w,W=k,Q=G,t.width=Math.floor(w*G),t.height=Math.floor(k*G),this.setViewport(0,0,w,k)},this.getCurrentViewport=function(w){return w.copy(b)},this.getViewport=function(w){return w.copy(re)},this.setViewport=function(w,k,G,X){w.isVector4?re.set(w.x,w.y,w.z,w.w):re.set(w,k,G,X),K.viewport(b.copy(re).multiplyScalar(Q).floor())},this.getScissor=function(w){return w.copy(ae)},this.setScissor=function(w,k,G,X){w.isVector4?ae.set(w.x,w.y,w.z,w.w):ae.set(w,k,G,X),K.scissor(L.copy(ae).multiplyScalar(Q).floor())},this.getScissorTest=function(){return be},this.setScissorTest=function(w){K.setScissorTest(be=w)},this.setOpaqueSort=function(w){j=w},this.setTransparentSort=function(w){Z=w},this.getClearColor=function(w){return w.copy(et.getClearColor())},this.setClearColor=function(){et.setClearColor.apply(et,arguments)},this.getClearAlpha=function(){return et.getClearAlpha()},this.setClearAlpha=function(){et.setClearAlpha.apply(et,arguments)},this.clear=function(w=!0,k=!0,G=!0){let X=0;if(w){let V=!1;if(R!==null){let we=R.texture.format;V=we===Kf||we===$f||we===Jf}if(V){let we=R.texture.type,Ne=we===Bi||we===Ui||we===hh||we===ls||we===Yf||we===Zf,He=et.getClearColor(),Xe=et.getClearAlpha(),je=He.r,Ye=He.g,Je=He.b;Ne?(d[0]=je,d[1]=Ye,d[2]=Je,d[3]=Xe,U.clearBufferuiv(U.COLOR,0,d)):(g[0]=je,g[1]=Ye,g[2]=Je,g[3]=Xe,U.clearBufferiv(U.COLOR,0,g))}else X|=U.COLOR_BUFFER_BIT}k&&(X|=U.DEPTH_BUFFER_BIT),G&&(X|=U.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),U.clear(X)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.dispose=function(){t.removeEventListener("webglcontextlost",_e,!1),t.removeEventListener("webglcontextrestored",O,!1),t.removeEventListener("webglcontextcreationerror",me,!1),Te.dispose(),ze.dispose(),Se.dispose(),E.dispose(),H.dispose(),ee.dispose(),De.dispose(),tt.dispose(),Ce.dispose(),Ke.dispose(),Ke.removeEventListener("sessionstart",rn),Ke.removeEventListener("sessionend",vt),Ie&&(Ie.dispose(),Ie=null),on.stop()};function _e(w){w.preventDefault(),console.log("THREE.WebGLRenderer: Context Lost."),S=!0}function O(){console.log("THREE.WebGLRenderer: Context Restored."),S=!1;let w=Le.autoReset,k=ie.enabled,G=ie.autoUpdate,X=ie.needsUpdate,V=ie.type;at(),Le.autoReset=w,ie.enabled=k,ie.autoUpdate=G,ie.needsUpdate=X,ie.type=V}function me(w){console.error("THREE.WebGLRenderer: A WebGL context could not be created. Reason: ",w.statusMessage)}function ge(w){let k=w.target;k.removeEventListener("dispose",ge),Be(k)}function Be(w){Ue(w),Se.remove(w)}function Ue(w){let k=Se.get(w).programs;k!==void 0&&(k.forEach(function(G){Ce.releaseProgram(G)}),w.isShaderMaterial&&Ce.releaseShaderCache(w))}this.renderBufferDirect=function(w,k,G,X,V,we){k===null&&(k=Pe);let Ne=V.isMesh&&V.matrixWorld.determinant()<0,He=vp(w,k,G,X,V);K.setMaterial(X,Ne);let Xe=G.index,je=1;if(X.wireframe===!0){if(Xe=ne.getWireframeAttribute(G),Xe===void 0)return;je=2}let Ye=G.drawRange,Je=G.attributes.position,It=Ye.start*je,vn=(Ye.start+Ye.count)*je;we!==null&&(It=Math.max(It,we.start*je),vn=Math.min(vn,(we.start+we.count)*je)),Xe!==null?(It=Math.max(It,0),vn=Math.min(vn,Xe.count)):Je!=null&&(It=Math.max(It,0),vn=Math.min(vn,Je.count));let Ht=vn-It;if(Ht<0||Ht===1/0)return;De.setup(V,X,He,G,Xe);let ci,wt=se;if(Xe!==null&&(ci=le.get(Xe),wt=ye,wt.setIndex(ci)),V.isMesh)X.wireframe===!0?(K.setLineWidth(X.wireframeLinewidth*We()),wt.setMode(U.LINES)):wt.setMode(U.TRIANGLES);else if(V.isLine){let nt=X.linewidth;nt===void 0&&(nt=1),K.setLineWidth(nt*We()),V.isLineSegments?wt.setMode(U.LINES):V.isLineLoop?wt.setMode(U.LINE_LOOP):wt.setMode(U.LINE_STRIP)}else V.isPoints?wt.setMode(U.POINTS):V.isSprite&&wt.setMode(U.TRIANGLES);if(V.isBatchedMesh)wt.renderMultiDraw(V._multiDrawStarts,V._multiDrawCounts,V._multiDrawCount);else if(V.isInstancedMesh)wt.renderInstances(It,Ht,V.count);else if(G.isInstancedBufferGeometry){let nt=G._maxInstanceCount!==void 0?G._maxInstanceCount:1/0,Rl=Math.min(G.instanceCount,nt);wt.renderInstances(It,Ht,Rl)}else wt.render(It,Ht)};function ct(w,k,G){w.transparent===!0&&w.side===ft&&w.forceSinglePass===!1?(w.side=Ot,w.needsUpdate=!0,Uo(w,k,G),w.side=ei,w.needsUpdate=!0,Uo(w,k,G),w.side=ft):Uo(w,k,G)}this.compile=function(w,k,G=null){G===null&&(G=w),m=ze.get(G),m.init(),x.push(m),G.traverseVisible(function(V){V.isLight&&V.layers.test(k.layers)&&(m.pushLight(V),V.castShadow&&m.pushShadow(V))}),w!==G&&w.traverseVisible(function(V){V.isLight&&V.layers.test(k.layers)&&(m.pushLight(V),V.castShadow&&m.pushShadow(V))}),m.setupLights(y._useLegacyLights);let X=new Set;return w.traverse(function(V){let we=V.material;if(we)if(Array.isArray(we))for(let Ne=0;Ne<we.length;Ne++){let He=we[Ne];ct(He,G,V),X.add(He)}else ct(we,G,V),X.add(we)}),x.pop(),m=null,X},this.compileAsync=function(w,k,G=null){let X=this.compile(w,k,G);return new Promise(V=>{function we(){if(X.forEach(function(Ne){Se.get(Ne).currentProgram.isReady()&&X.delete(Ne)}),X.size===0){V(w);return}setTimeout(we,10)}$.get("KHR_parallel_shader_compile")!==null?we():setTimeout(we,10)})};let ht=null;function kt(w){ht&&ht(w)}function rn(){on.stop()}function vt(){on.start()}let on=new rd;on.setAnimationLoop(kt),typeof self<"u"&&on.setContext(self),this.setAnimationLoop=function(w){ht=w,Ke.setAnimationLoop(w),w===null?on.stop():on.start()},Ke.addEventListener("sessionstart",rn),Ke.addEventListener("sessionend",vt),this.render=function(w,k){if(k!==void 0&&k.isCamera!==!0){console.error("THREE.WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(S===!0)return;w.matrixWorldAutoUpdate===!0&&w.updateMatrixWorld(),k.parent===null&&k.matrixWorldAutoUpdate===!0&&k.updateMatrixWorld(),Ke.enabled===!0&&Ke.isPresenting===!0&&(Ke.cameraAutoUpdate===!0&&Ke.updateCamera(k),k=Ke.getCamera()),w.isScene===!0&&w.onBeforeRender(y,w,k,R),m=ze.get(w,x.length),m.init(),x.push(m),Ae.multiplyMatrices(k.projectionMatrix,k.matrixWorldInverse),q.setFromProjectionMatrix(Ae),Ee=this.localClippingEnabled,oe=qe.init(this.clippingPlanes,Ee),_=Te.get(w,p.length),_.init(),p.push(_),Jn(w,k,0,y.sortObjects),_.finish(),y.sortObjects===!0&&_.sort(j,Z),this.info.render.frame++,oe===!0&&qe.beginShadows();let G=m.state.shadowsArray;if(ie.render(G,w,k),oe===!0&&qe.endShadows(),this.info.autoReset===!0&&this.info.reset(),et.render(_,w),m.setupLights(y._useLegacyLights),k.isArrayCamera){let X=k.cameras;for(let V=0,we=X.length;V<we;V++){let Ne=X[V];nu(_,w,Ne,Ne.viewport)}}else nu(_,w,k);R!==null&&(T.updateMultisampleRenderTarget(R),T.updateRenderTargetMipmap(R)),w.isScene===!0&&w.onAfterRender(y,w,k),De.resetDefaultState(),D=-1,v=null,x.pop(),x.length>0?m=x[x.length-1]:m=null,p.pop(),p.length>0?_=p[p.length-1]:_=null};function Jn(w,k,G,X){if(w.visible===!1)return;if(w.layers.test(k.layers)){if(w.isGroup)G=w.renderOrder;else if(w.isLOD)w.autoUpdate===!0&&w.update(k);else if(w.isLight)m.pushLight(w),w.castShadow&&m.pushShadow(w);else if(w.isSprite){if(!w.frustumCulled||q.intersectsSprite(w)){X&&Ge.setFromMatrixPosition(w.matrixWorld).applyMatrix4(Ae);let Ne=ee.update(w),He=w.material;He.visible&&_.push(w,Ne,He,G,Ge.z,null)}}else if((w.isMesh||w.isLine||w.isPoints)&&(!w.frustumCulled||q.intersectsObject(w))){let Ne=ee.update(w),He=w.material;if(X&&(w.boundingSphere!==void 0?(w.boundingSphere===null&&w.computeBoundingSphere(),Ge.copy(w.boundingSphere.center)):(Ne.boundingSphere===null&&Ne.computeBoundingSphere(),Ge.copy(Ne.boundingSphere.center)),Ge.applyMatrix4(w.matrixWorld).applyMatrix4(Ae)),Array.isArray(He)){let Xe=Ne.groups;for(let je=0,Ye=Xe.length;je<Ye;je++){let Je=Xe[je],It=He[Je.materialIndex];It&&It.visible&&_.push(w,Ne,It,G,Ge.z,Je)}}else He.visible&&_.push(w,Ne,He,G,Ge.z,null)}}let we=w.children;for(let Ne=0,He=we.length;Ne<He;Ne++)Jn(we[Ne],k,G,X)}function nu(w,k,G,X){let V=w.opaque,we=w.transmissive,Ne=w.transparent;m.setupLightsView(G),oe===!0&&qe.setGlobalState(y.clippingPlanes,G),we.length>0&&yp(V,we,k,G),X&&K.viewport(b.copy(X)),V.length>0&&Do(V,k,G),we.length>0&&Do(we,k,G),Ne.length>0&&Do(Ne,k,G),K.buffers.depth.setTest(!0),K.buffers.depth.setMask(!0),K.buffers.color.setMask(!0),K.setPolygonOffset(!1)}function yp(w,k,G,X){if((G.isScene===!0?G.overrideMaterial:null)!==null)return;let we=ue.isWebGL2;Ie===null&&(Ie=new qt(1,1,{generateMipmaps:!0,type:$.has("EXT_color_buffer_half_float")?En:Bi,minFilter:Vr,samples:we?4:0})),y.getDrawingBufferSize(ke),we?Ie.setSize(ke.x,ke.y):Ie.setSize(ya(ke.x),ya(ke.y));let Ne=y.getRenderTarget();y.setRenderTarget(Ie),y.getClearColor(J),N=y.getClearAlpha(),N<1&&y.setClearColor(16777215,.5),y.clear();let He=y.toneMapping;y.toneMapping=zi,Do(w,G,X),T.updateMultisampleRenderTarget(Ie),T.updateRenderTargetMipmap(Ie);let Xe=!1;for(let je=0,Ye=k.length;je<Ye;je++){let Je=k[je],It=Je.object,vn=Je.geometry,Ht=Je.material,ci=Je.group;if(Ht.side===ft&&It.layers.test(X.layers)){let wt=Ht.side;Ht.side=Ot,Ht.needsUpdate=!0,iu(It,G,X,vn,Ht,ci),Ht.side=wt,Ht.needsUpdate=!0,Xe=!0}}Xe===!0&&(T.updateMultisampleRenderTarget(Ie),T.updateRenderTargetMipmap(Ie)),y.setRenderTarget(Ne),y.setClearColor(J,N),y.toneMapping=He}function Do(w,k,G){let X=k.isScene===!0?k.overrideMaterial:null;for(let V=0,we=w.length;V<we;V++){let Ne=w[V],He=Ne.object,Xe=Ne.geometry,je=X===null?Ne.material:X,Ye=Ne.group;He.layers.test(G.layers)&&iu(He,k,G,Xe,je,Ye)}}function iu(w,k,G,X,V,we){w.onBeforeRender(y,k,G,X,V,we),w.modelViewMatrix.multiplyMatrices(G.matrixWorldInverse,w.matrixWorld),w.normalMatrix.getNormalMatrix(w.modelViewMatrix),V.onBeforeRender(y,k,G,X,w,we),V.transparent===!0&&V.side===ft&&V.forceSinglePass===!1?(V.side=Ot,V.needsUpdate=!0,y.renderBufferDirect(G,k,X,V,w,we),V.side=ei,V.needsUpdate=!0,y.renderBufferDirect(G,k,X,V,w,we),V.side=ft):y.renderBufferDirect(G,k,X,V,w,we),w.onAfterRender(y,k,G,X,V,we)}function Uo(w,k,G){k.isScene!==!0&&(k=Pe);let X=Se.get(w),V=m.state.lights,we=m.state.shadowsArray,Ne=V.state.version,He=Ce.getParameters(w,V.state,we,k,G),Xe=Ce.getProgramCacheKey(He),je=X.programs;X.environment=w.isMeshStandardMaterial?k.environment:null,X.fog=k.fog,X.envMap=(w.isMeshStandardMaterial?H:E).get(w.envMap||X.environment),je===void 0&&(w.addEventListener("dispose",ge),je=new Map,X.programs=je);let Ye=je.get(Xe);if(Ye!==void 0){if(X.currentProgram===Ye&&X.lightsStateVersion===Ne)return ru(w,He),Ye}else He.uniforms=Ce.getUniforms(w),w.onBuild(G,He,y),w.onBeforeCompile(He,y),Ye=Ce.acquireProgram(He,Xe),je.set(Xe,Ye),X.uniforms=He.uniforms;let Je=X.uniforms;return(!w.isShaderMaterial&&!w.isRawShaderMaterial||w.clipping===!0)&&(Je.clippingPlanes=qe.uniform),ru(w,He),X.needsLights=Mp(w),X.lightsStateVersion=Ne,X.needsLights&&(Je.ambientLightColor.value=V.state.ambient,Je.lightProbe.value=V.state.probe,Je.directionalLights.value=V.state.directional,Je.directionalLightShadows.value=V.state.directionalShadow,Je.spotLights.value=V.state.spot,Je.spotLightShadows.value=V.state.spotShadow,Je.rectAreaLights.value=V.state.rectArea,Je.ltc_1.value=V.state.rectAreaLTC1,Je.ltc_2.value=V.state.rectAreaLTC2,Je.pointLights.value=V.state.point,Je.pointLightShadows.value=V.state.pointShadow,Je.hemisphereLights.value=V.state.hemi,Je.directionalShadowMap.value=V.state.directionalShadowMap,Je.directionalShadowMatrix.value=V.state.directionalShadowMatrix,Je.spotShadowMap.value=V.state.spotShadowMap,Je.spotLightMatrix.value=V.state.spotLightMatrix,Je.spotLightMap.value=V.state.spotLightMap,Je.pointShadowMap.value=V.state.pointShadowMap,Je.pointShadowMatrix.value=V.state.pointShadowMatrix),X.currentProgram=Ye,X.uniformsList=null,Ye}function su(w){if(w.uniformsList===null){let k=w.currentProgram.getUniforms();w.uniformsList=Ks.seqWithValue(k.seq,w.uniforms)}return w.uniformsList}function ru(w,k){let G=Se.get(w);G.outputColorSpace=k.outputColorSpace,G.batching=k.batching,G.instancing=k.instancing,G.instancingColor=k.instancingColor,G.skinning=k.skinning,G.morphTargets=k.morphTargets,G.morphNormals=k.morphNormals,G.morphColors=k.morphColors,G.morphTargetsCount=k.morphTargetsCount,G.numClippingPlanes=k.numClippingPlanes,G.numIntersection=k.numClipIntersection,G.vertexAlphas=k.vertexAlphas,G.vertexTangents=k.vertexTangents,G.toneMapping=k.toneMapping}function vp(w,k,G,X,V){k.isScene!==!0&&(k=Pe),T.resetTextureUnits();let we=k.fog,Ne=X.isMeshStandardMaterial?k.environment:null,He=R===null?y.outputColorSpace:R.isXRRenderTarget===!0?R.texture.colorSpace:yi,Xe=(X.isMeshStandardMaterial?H:E).get(X.envMap||Ne),je=X.vertexColors===!0&&!!G.attributes.color&&G.attributes.color.itemSize===4,Ye=!!G.attributes.tangent&&(!!X.normalMap||X.anisotropy>0),Je=!!G.morphAttributes.position,It=!!G.morphAttributes.normal,vn=!!G.morphAttributes.color,Ht=zi;X.toneMapped&&(R===null||R.isXRRenderTarget===!0)&&(Ht=y.toneMapping);let ci=G.morphAttributes.position||G.morphAttributes.normal||G.morphAttributes.color,wt=ci!==void 0?ci.length:0,nt=Se.get(X),Rl=m.state.lights;if(oe===!0&&(Ee===!0||w!==v)){let Cn=w===v&&X.id===D;qe.setState(X,w,Cn)}let Ct=!1;X.version===nt.__version?(nt.needsLights&&nt.lightsStateVersion!==Rl.state.version||nt.outputColorSpace!==He||V.isBatchedMesh&&nt.batching===!1||!V.isBatchedMesh&&nt.batching===!0||V.isInstancedMesh&&nt.instancing===!1||!V.isInstancedMesh&&nt.instancing===!0||V.isSkinnedMesh&&nt.skinning===!1||!V.isSkinnedMesh&&nt.skinning===!0||V.isInstancedMesh&&nt.instancingColor===!0&&V.instanceColor===null||V.isInstancedMesh&&nt.instancingColor===!1&&V.instanceColor!==null||nt.envMap!==Xe||X.fog===!0&&nt.fog!==we||nt.numClippingPlanes!==void 0&&(nt.numClippingPlanes!==qe.numPlanes||nt.numIntersection!==qe.numIntersection)||nt.vertexAlphas!==je||nt.vertexTangents!==Ye||nt.morphTargets!==Je||nt.morphNormals!==It||nt.morphColors!==vn||nt.toneMapping!==Ht||ue.isWebGL2===!0&&nt.morphTargetsCount!==wt)&&(Ct=!0):(Ct=!0,nt.__version=X.version);let ji=nt.currentProgram;Ct===!0&&(ji=Uo(X,k,V));let ou=!1,wr=!1,Cl=!1,Jt=ji.getUniforms(),Qi=nt.uniforms;if(K.useProgram(ji.program)&&(ou=!0,wr=!0,Cl=!0),X.id!==D&&(D=X.id,wr=!0),ou||v!==w){Jt.setValue(U,"projectionMatrix",w.projectionMatrix),Jt.setValue(U,"viewMatrix",w.matrixWorldInverse);let Cn=Jt.map.cameraPosition;Cn!==void 0&&Cn.setValue(U,Ge.setFromMatrixPosition(w.matrixWorld)),ue.logarithmicDepthBuffer&&Jt.setValue(U,"logDepthBufFC",2/(Math.log(w.far+1)/Math.LN2)),(X.isMeshPhongMaterial||X.isMeshToonMaterial||X.isMeshLambertMaterial||X.isMeshBasicMaterial||X.isMeshStandardMaterial||X.isShaderMaterial)&&Jt.setValue(U,"isOrthographic",w.isOrthographicCamera===!0),v!==w&&(v=w,wr=!0,Cl=!0)}if(V.isSkinnedMesh){Jt.setOptional(U,V,"bindMatrix"),Jt.setOptional(U,V,"bindMatrixInverse");let Cn=V.skeleton;Cn&&(ue.floatVertexTextures?(Cn.boneTexture===null&&Cn.computeBoneTexture(),Jt.setValue(U,"boneTexture",Cn.boneTexture,T)):console.warn("THREE.WebGLRenderer: SkinnedMesh can only be used with WebGL 2. With WebGL 1 OES_texture_float and vertex textures support is required."))}V.isBatchedMesh&&(Jt.setOptional(U,V,"batchingTexture"),Jt.setValue(U,"batchingTexture",V._matricesTexture,T));let Pl=G.morphAttributes;if((Pl.position!==void 0||Pl.normal!==void 0||Pl.color!==void 0&&ue.isWebGL2===!0)&&I.update(V,G,ji),(wr||nt.receiveShadow!==V.receiveShadow)&&(nt.receiveShadow=V.receiveShadow,Jt.setValue(U,"receiveShadow",V.receiveShadow)),X.isMeshGouraudMaterial&&X.envMap!==null&&(Qi.envMap.value=Xe,Qi.flipEnvMap.value=Xe.isCubeTexture&&Xe.isRenderTargetTexture===!1?-1:1),wr&&(Jt.setValue(U,"toneMappingExposure",y.toneMappingExposure),nt.needsLights&&xp(Qi,Cl),we&&X.fog===!0&&Me.refreshFogUniforms(Qi,we),Me.refreshMaterialUniforms(Qi,X,Q,W,Ie),Ks.upload(U,su(nt),Qi,T)),X.isShaderMaterial&&X.uniformsNeedUpdate===!0&&(Ks.upload(U,su(nt),Qi,T),X.uniformsNeedUpdate=!1),X.isSpriteMaterial&&Jt.setValue(U,"center",V.center),Jt.setValue(U,"modelViewMatrix",V.modelViewMatrix),Jt.setValue(U,"normalMatrix",V.normalMatrix),Jt.setValue(U,"modelMatrix",V.matrixWorld),X.isShaderMaterial||X.isRawShaderMaterial){let Cn=X.uniformsGroups;for(let Il=0,bp=Cn.length;Il<bp;Il++)if(ue.isWebGL2){let au=Cn[Il];tt.update(au,ji),tt.bind(au,ji)}else console.warn("THREE.WebGLRenderer: Uniform Buffer Objects can only be used with WebGL 2.")}return ji}function xp(w,k){w.ambientLightColor.needsUpdate=k,w.lightProbe.needsUpdate=k,w.directionalLights.needsUpdate=k,w.directionalLightShadows.needsUpdate=k,w.pointLights.needsUpdate=k,w.pointLightShadows.needsUpdate=k,w.spotLights.needsUpdate=k,w.spotLightShadows.needsUpdate=k,w.rectAreaLights.needsUpdate=k,w.hemisphereLights.needsUpdate=k}function Mp(w){return w.isMeshLambertMaterial||w.isMeshToonMaterial||w.isMeshPhongMaterial||w.isMeshStandardMaterial||w.isShadowMaterial||w.isShaderMaterial&&w.lights===!0}this.getActiveCubeFace=function(){return P},this.getActiveMipmapLevel=function(){return A},this.getRenderTarget=function(){return R},this.setRenderTargetTextures=function(w,k,G){Se.get(w.texture).__webglTexture=k,Se.get(w.depthTexture).__webglTexture=G;let X=Se.get(w);X.__hasExternalTextures=!0,X.__hasExternalTextures&&(X.__autoAllocateDepthBuffer=G===void 0,X.__autoAllocateDepthBuffer||$.has("WEBGL_multisampled_render_to_texture")===!0&&(console.warn("THREE.WebGLRenderer: Render-to-texture extension was disabled because an external texture was provided"),X.__useRenderToTexture=!1))},this.setRenderTargetFramebuffer=function(w,k){let G=Se.get(w);G.__webglFramebuffer=k,G.__useDefaultFramebuffer=k===void 0},this.setRenderTarget=function(w,k=0,G=0){R=w,P=k,A=G;let X=!0,V=null,we=!1,Ne=!1;if(w){let Xe=Se.get(w);Xe.__useDefaultFramebuffer!==void 0?(K.bindFramebuffer(U.FRAMEBUFFER,null),X=!1):Xe.__webglFramebuffer===void 0?T.setupRenderTarget(w):Xe.__hasExternalTextures&&T.rebindTextures(w,Se.get(w.texture).__webglTexture,Se.get(w.depthTexture).__webglTexture);let je=w.texture;(je.isData3DTexture||je.isDataArrayTexture||je.isCompressedArrayTexture)&&(Ne=!0);let Ye=Se.get(w).__webglFramebuffer;w.isWebGLCubeRenderTarget?(Array.isArray(Ye[k])?V=Ye[k][G]:V=Ye[k],we=!0):ue.isWebGL2&&w.samples>0&&T.useMultisampledRTT(w)===!1?V=Se.get(w).__webglMultisampledFramebuffer:Array.isArray(Ye)?V=Ye[G]:V=Ye,b.copy(w.viewport),L.copy(w.scissor),z=w.scissorTest}else b.copy(re).multiplyScalar(Q).floor(),L.copy(ae).multiplyScalar(Q).floor(),z=be;if(K.bindFramebuffer(U.FRAMEBUFFER,V)&&ue.drawBuffers&&X&&K.drawBuffers(w,V),K.viewport(b),K.scissor(L),K.setScissorTest(z),we){let Xe=Se.get(w.texture);U.framebufferTexture2D(U.FRAMEBUFFER,U.COLOR_ATTACHMENT0,U.TEXTURE_CUBE_MAP_POSITIVE_X+k,Xe.__webglTexture,G)}else if(Ne){let Xe=Se.get(w.texture),je=k||0;U.framebufferTextureLayer(U.FRAMEBUFFER,U.COLOR_ATTACHMENT0,Xe.__webglTexture,G||0,je)}D=-1},this.readRenderTargetPixels=function(w,k,G,X,V,we,Ne){if(!(w&&w.isWebGLRenderTarget)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let He=Se.get(w).__webglFramebuffer;if(w.isWebGLCubeRenderTarget&&Ne!==void 0&&(He=He[Ne]),He){K.bindFramebuffer(U.FRAMEBUFFER,He);try{let Xe=w.texture,je=Xe.format,Ye=Xe.type;if(je!==Wn&&fe.convert(je)!==U.getParameter(U.IMPLEMENTATION_COLOR_READ_FORMAT)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}let Je=Ye===En&&($.has("EXT_color_buffer_half_float")||ue.isWebGL2&&$.has("EXT_color_buffer_float"));if(Ye!==Bi&&fe.convert(Ye)!==U.getParameter(U.IMPLEMENTATION_COLOR_READ_TYPE)&&!(Ye===Ni&&(ue.isWebGL2||$.has("OES_texture_float")||$.has("WEBGL_color_buffer_float")))&&!Je){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}k>=0&&k<=w.width-X&&G>=0&&G<=w.height-V&&U.readPixels(k,G,X,V,fe.convert(je),fe.convert(Ye),we)}finally{let Xe=R!==null?Se.get(R).__webglFramebuffer:null;K.bindFramebuffer(U.FRAMEBUFFER,Xe)}}},this.copyFramebufferToTexture=function(w,k,G=0){let X=Math.pow(2,-G),V=Math.floor(k.image.width*X),we=Math.floor(k.image.height*X);T.setTexture2D(k,0),U.copyTexSubImage2D(U.TEXTURE_2D,G,0,0,w.x,w.y,V,we),K.unbindTexture()},this.copyTextureToTexture=function(w,k,G,X=0){let V=k.image.width,we=k.image.height,Ne=fe.convert(G.format),He=fe.convert(G.type);T.setTexture2D(G,0),U.pixelStorei(U.UNPACK_FLIP_Y_WEBGL,G.flipY),U.pixelStorei(U.UNPACK_PREMULTIPLY_ALPHA_WEBGL,G.premultiplyAlpha),U.pixelStorei(U.UNPACK_ALIGNMENT,G.unpackAlignment),k.isDataTexture?U.texSubImage2D(U.TEXTURE_2D,X,w.x,w.y,V,we,Ne,He,k.image.data):k.isCompressedTexture?U.compressedTexSubImage2D(U.TEXTURE_2D,X,w.x,w.y,k.mipmaps[0].width,k.mipmaps[0].height,Ne,k.mipmaps[0].data):U.texSubImage2D(U.TEXTURE_2D,X,w.x,w.y,Ne,He,k.image),X===0&&G.generateMipmaps&&U.generateMipmap(U.TEXTURE_2D),K.unbindTexture()},this.copyTextureToTexture3D=function(w,k,G,X,V=0){if(y.isWebGL1Renderer){console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: can only be used with WebGL2.");return}let we=w.max.x-w.min.x+1,Ne=w.max.y-w.min.y+1,He=w.max.z-w.min.z+1,Xe=fe.convert(X.format),je=fe.convert(X.type),Ye;if(X.isData3DTexture)T.setTexture3D(X,0),Ye=U.TEXTURE_3D;else if(X.isDataArrayTexture||X.isCompressedArrayTexture)T.setTexture2DArray(X,0),Ye=U.TEXTURE_2D_ARRAY;else{console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: only supports THREE.DataTexture3D and THREE.DataTexture2DArray.");return}U.pixelStorei(U.UNPACK_FLIP_Y_WEBGL,X.flipY),U.pixelStorei(U.UNPACK_PREMULTIPLY_ALPHA_WEBGL,X.premultiplyAlpha),U.pixelStorei(U.UNPACK_ALIGNMENT,X.unpackAlignment);let Je=U.getParameter(U.UNPACK_ROW_LENGTH),It=U.getParameter(U.UNPACK_IMAGE_HEIGHT),vn=U.getParameter(U.UNPACK_SKIP_PIXELS),Ht=U.getParameter(U.UNPACK_SKIP_ROWS),ci=U.getParameter(U.UNPACK_SKIP_IMAGES),wt=G.isCompressedTexture?G.mipmaps[V]:G.image;U.pixelStorei(U.UNPACK_ROW_LENGTH,wt.width),U.pixelStorei(U.UNPACK_IMAGE_HEIGHT,wt.height),U.pixelStorei(U.UNPACK_SKIP_PIXELS,w.min.x),U.pixelStorei(U.UNPACK_SKIP_ROWS,w.min.y),U.pixelStorei(U.UNPACK_SKIP_IMAGES,w.min.z),G.isDataTexture||G.isData3DTexture?U.texSubImage3D(Ye,V,k.x,k.y,k.z,we,Ne,He,Xe,je,wt.data):G.isCompressedArrayTexture?(console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: untested support for compressed srcTexture."),U.compressedTexSubImage3D(Ye,V,k.x,k.y,k.z,we,Ne,He,Xe,wt.data)):U.texSubImage3D(Ye,V,k.x,k.y,k.z,we,Ne,He,Xe,je,wt),U.pixelStorei(U.UNPACK_ROW_LENGTH,Je),U.pixelStorei(U.UNPACK_IMAGE_HEIGHT,It),U.pixelStorei(U.UNPACK_SKIP_PIXELS,vn),U.pixelStorei(U.UNPACK_SKIP_ROWS,Ht),U.pixelStorei(U.UNPACK_SKIP_IMAGES,ci),V===0&&X.generateMipmaps&&U.generateMipmap(Ye),K.unbindTexture()},this.initTexture=function(w){w.isCubeTexture?T.setTextureCube(w,0):w.isData3DTexture?T.setTexture3D(w,0):w.isDataArrayTexture||w.isCompressedArrayTexture?T.setTexture2DArray(w,0):T.setTexture2D(w,0),K.unbindTexture()},this.resetState=function(){P=0,A=0,R=null,K.reset(),De.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return gi}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;let t=this.getContext();t.drawingBufferColorSpace=e===uh?"display-p3":"srgb",t.unpackColorSpace=ut.workingColorSpace===Xa?"display-p3":"srgb"}get outputEncoding(){return console.warn("THREE.WebGLRenderer: Property .outputEncoding has been removed. Use .outputColorSpace instead."),this.outputColorSpace===Pt?hs:Qf}set outputEncoding(e){console.warn("THREE.WebGLRenderer: Property .outputEncoding has been removed. Use .outputColorSpace instead."),this.outputColorSpace=e===hs?Pt:yi}get useLegacyLights(){return console.warn("THREE.WebGLRenderer: The property .useLegacyLights has been deprecated. Migrate your lighting according to the following guide: https://discourse.threejs.org/t/updates-to-lighting-in-three-js-r155/53733."),this._useLegacyLights}set useLegacyLights(e){console.warn("THREE.WebGLRenderer: The property .useLegacyLights has been deprecated. Migrate your lighting according to the following guide: https://discourse.threejs.org/t/updates-to-lighting-in-three-js-r155/53733."),this._useLegacyLights=e}},Oc=class extends qr{};Oc.prototype.isWebGL1Renderer=!0;var rr=class extends Yt{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(e,t){return super.copy(e,t),e.background!==null&&(this.background=e.background.clone()),e.environment!==null&&(this.environment=e.environment.clone()),e.fog!==null&&(this.fog=e.fog.clone()),this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,e.overrideMaterial!==null&&(this.overrideMaterial=e.overrideMaterial.clone()),this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){let t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),this.backgroundBlurriness>0&&(t.object.backgroundBlurriness=this.backgroundBlurriness),this.backgroundIntensity!==1&&(t.object.backgroundIntensity=this.backgroundIntensity),t}},Fc=class{constructor(e,t){this.isInterleavedBuffer=!0,this.array=e,this.stride=t,this.count=e!==void 0?e.length/t:0,this.usage=vc,this._updateRange={offset:0,count:-1},this.updateRanges=[],this.version=0,this.uuid=Qn()}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}get updateRange(){return console.warn("THREE.InterleavedBuffer: updateRange() is deprecated and will be removed in r169. Use addUpdateRange() instead."),this._updateRange}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.array=new e.array.constructor(e.array),this.count=e.count,this.stride=e.stride,this.usage=e.usage,this}copyAt(e,t,i){e*=this.stride,i*=t.stride;for(let s=0,r=this.stride;s<r;s++)this.array[e+s]=t.array[i+s];return this}set(e,t=0){return this.array.set(e,t),this}clone(e){e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=Qn()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=this.array.slice(0).buffer);let t=new this.array.constructor(e.arrayBuffers[this.array.buffer._uuid]),i=new this.constructor(t,this.stride);return i.setUsage(this.usage),i}onUpload(e){return this.onUploadCallback=e,this}toJSON(e){return e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=Qn()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=Array.from(new Uint32Array(this.array.buffer))),{uuid:this.uuid,buffer:this.array.buffer._uuid,type:this.array.constructor.name,stride:this.stride}}},an=new M,Ca=class n{constructor(e,t,i,s=!1){this.isInterleavedBufferAttribute=!0,this.name="",this.data=e,this.itemSize=t,this.offset=i,this.normalized=s}get count(){return this.data.count}get array(){return this.data.array}set needsUpdate(e){this.data.needsUpdate=e}applyMatrix4(e){for(let t=0,i=this.data.count;t<i;t++)an.fromBufferAttribute(this,t),an.applyMatrix4(e),this.setXYZ(t,an.x,an.y,an.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)an.fromBufferAttribute(this,t),an.applyNormalMatrix(e),this.setXYZ(t,an.x,an.y,an.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)an.fromBufferAttribute(this,t),an.transformDirection(e),this.setXYZ(t,an.x,an.y,an.z);return this}setX(e,t){return this.normalized&&(t=mt(t,this.array)),this.data.array[e*this.data.stride+this.offset]=t,this}setY(e,t){return this.normalized&&(t=mt(t,this.array)),this.data.array[e*this.data.stride+this.offset+1]=t,this}setZ(e,t){return this.normalized&&(t=mt(t,this.array)),this.data.array[e*this.data.stride+this.offset+2]=t,this}setW(e,t){return this.normalized&&(t=mt(t,this.array)),this.data.array[e*this.data.stride+this.offset+3]=t,this}getX(e){let t=this.data.array[e*this.data.stride+this.offset];return this.normalized&&(t=Kn(t,this.array)),t}getY(e){let t=this.data.array[e*this.data.stride+this.offset+1];return this.normalized&&(t=Kn(t,this.array)),t}getZ(e){let t=this.data.array[e*this.data.stride+this.offset+2];return this.normalized&&(t=Kn(t,this.array)),t}getW(e){let t=this.data.array[e*this.data.stride+this.offset+3];return this.normalized&&(t=Kn(t,this.array)),t}setXY(e,t,i){return e=e*this.data.stride+this.offset,this.normalized&&(t=mt(t,this.array),i=mt(i,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this}setXYZ(e,t,i,s){return e=e*this.data.stride+this.offset,this.normalized&&(t=mt(t,this.array),i=mt(i,this.array),s=mt(s,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this.data.array[e+2]=s,this}setXYZW(e,t,i,s,r){return e=e*this.data.stride+this.offset,this.normalized&&(t=mt(t,this.array),i=mt(i,this.array),s=mt(s,this.array),r=mt(r,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this.data.array[e+2]=s,this.data.array[e+3]=r,this}clone(e){if(e===void 0){console.log("THREE.InterleavedBufferAttribute.clone(): Cloning an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let i=0;i<this.count;i++){let s=i*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)t.push(this.data.array[s+r])}return new Qt(new this.array.constructor(t),this.itemSize,this.normalized)}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.clone(e)),new n(e.interleavedBuffers[this.data.uuid],this.itemSize,this.offset,this.normalized)}toJSON(e){if(e===void 0){console.log("THREE.InterleavedBufferAttribute.toJSON(): Serializing an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let i=0;i<this.count;i++){let s=i*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)t.push(this.data.array[s+r])}return{itemSize:this.itemSize,type:this.array.constructor.name,array:t,normalized:this.normalized}}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.toJSON(e)),{isInterleavedBufferAttribute:!0,itemSize:this.itemSize,data:this.data.uuid,offset:this.offset,normalized:this.normalized}}},or=class extends ni{constructor(e){super(),this.isSpriteMaterial=!0,this.type="SpriteMaterial",this.color=new ve(16777215),this.map=null,this.alphaMap=null,this.rotation=0,this.sizeAttenuation=!0,this.transparent=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.alphaMap=e.alphaMap,this.rotation=e.rotation,this.sizeAttenuation=e.sizeAttenuation,this.fog=e.fog,this}},Gs,Ir=new M,Ws=new M,Xs=new M,qs=new Y,Lr=new Y,ud=new xt,ia=new M,Dr=new M,sa=new M,Cf=new Y,ac=new Y,Pf=new Y,ar=class extends Yt{constructor(e=new or){if(super(),this.isSprite=!0,this.type="Sprite",Gs===void 0){Gs=new Mt;let t=new Float32Array([-.5,-.5,0,0,0,.5,-.5,0,1,0,.5,.5,0,1,1,-.5,.5,0,0,1]),i=new Fc(t,5);Gs.setIndex([0,1,2,0,2,3]),Gs.setAttribute("position",new Ca(i,3,0,!1)),Gs.setAttribute("uv",new Ca(i,2,3,!1))}this.geometry=Gs,this.material=e,this.center=new Y(.5,.5)}raycast(e,t){e.camera===null&&console.error('THREE.Sprite: "Raycaster.camera" needs to be set in order to raycast against sprites.'),Ws.setFromMatrixScale(this.matrixWorld),ud.copy(e.camera.matrixWorld),this.modelViewMatrix.multiplyMatrices(e.camera.matrixWorldInverse,this.matrixWorld),Xs.setFromMatrixPosition(this.modelViewMatrix),e.camera.isPerspectiveCamera&&this.material.sizeAttenuation===!1&&Ws.multiplyScalar(-Xs.z);let i=this.material.rotation,s,r;i!==0&&(r=Math.cos(i),s=Math.sin(i));let o=this.center;ra(ia.set(-.5,-.5,0),Xs,o,Ws,s,r),ra(Dr.set(.5,-.5,0),Xs,o,Ws,s,r),ra(sa.set(.5,.5,0),Xs,o,Ws,s,r),Cf.set(0,0),ac.set(1,0),Pf.set(1,1);let a=e.ray.intersectTriangle(ia,Dr,sa,!1,Ir);if(a===null&&(ra(Dr.set(-.5,.5,0),Xs,o,Ws,s,r),ac.set(0,1),a=e.ray.intersectTriangle(ia,sa,Dr,!1,Ir),a===null))return;let l=e.ray.origin.distanceTo(Ir);l<e.near||l>e.far||t.push({distance:l,point:Ir.clone(),uv:as.getInterpolation(Ir,ia,Dr,sa,Cf,ac,Pf,new Y),face:null,object:this})}copy(e,t){return super.copy(e,t),e.center!==void 0&&this.center.copy(e.center),this.material=e.material,this}};function ra(n,e,t,i,s,r){qs.subVectors(n,t).addScalar(.5).multiply(i),s!==void 0?(Lr.x=r*qs.x-s*qs.y,Lr.y=s*qs.x+r*qs.y):Lr.copy(qs),n.copy(e),n.x+=Lr.x,n.y+=Lr.y,n.applyMatrix4(ud)}var lr=class extends ni{constructor(e){super(),this.isLineBasicMaterial=!0,this.type="LineBasicMaterial",this.color=new ve(16777215),this.map=null,this.linewidth=1,this.linecap="round",this.linejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.linewidth=e.linewidth,this.linecap=e.linecap,this.linejoin=e.linejoin,this.fog=e.fog,this}},If=new M,Lf=new M,Df=new xt,lc=new us,oa=new tr,Pa=class extends Yt{constructor(e=new Mt,t=new lr){super(),this.isLine=!0,this.type="Line",this.geometry=e,this.material=t,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,i=[0];for(let s=1,r=t.count;s<r;s++)If.fromBufferAttribute(t,s-1),Lf.fromBufferAttribute(t,s),i[s]=i[s-1],i[s]+=If.distanceTo(Lf);e.setAttribute("lineDistance",new Ze(i,1))}else console.warn("THREE.Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}raycast(e,t){let i=this.geometry,s=this.matrixWorld,r=e.params.Line.threshold,o=i.drawRange;if(i.boundingSphere===null&&i.computeBoundingSphere(),oa.copy(i.boundingSphere),oa.applyMatrix4(s),oa.radius+=r,e.ray.intersectsSphere(oa)===!1)return;Df.copy(s).invert(),lc.copy(e.ray).applyMatrix4(Df);let a=r/((this.scale.x+this.scale.y+this.scale.z)/3),l=a*a,h=new M,c=new M,f=new M,u=new M,d=this.isLineSegments?2:1,g=i.index,m=i.attributes.position;if(g!==null){let p=Math.max(0,o.start),x=Math.min(g.count,o.start+o.count);for(let y=p,S=x-1;y<S;y+=d){let P=g.getX(y),A=g.getX(y+1);if(h.fromBufferAttribute(m,P),c.fromBufferAttribute(m,A),lc.distanceSqToSegment(h,c,u,f)>l)continue;u.applyMatrix4(this.matrixWorld);let D=e.ray.origin.distanceTo(u);D<e.near||D>e.far||t.push({distance:D,point:f.clone().applyMatrix4(this.matrixWorld),index:y,face:null,faceIndex:null,object:this})}}else{let p=Math.max(0,o.start),x=Math.min(m.count,o.start+o.count);for(let y=p,S=x-1;y<S;y+=d){if(h.fromBufferAttribute(m,y),c.fromBufferAttribute(m,y+1),lc.distanceSqToSegment(h,c,u,f)>l)continue;u.applyMatrix4(this.matrixWorld);let A=e.ray.origin.distanceTo(u);A<e.near||A>e.far||t.push({distance:A,point:f.clone().applyMatrix4(this.matrixWorld),index:y,face:null,faceIndex:null,object:this})}}}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}};var fs=class extends Ln{constructor(e,t,i,s,r,o,a,l,h){super(e,t,i,s,r,o,a,l,h),this.isCanvasTexture=!0,this.needsUpdate=!0}},Dn=class{constructor(){this.type="Curve",this.arcLengthDivisions=200}getPoint(){return console.warn("THREE.Curve: .getPoint() not implemented."),null}getPointAt(e,t){let i=this.getUtoTmapping(e);return this.getPoint(i,t)}getPoints(e=5){let t=[];for(let i=0;i<=e;i++)t.push(this.getPoint(i/e));return t}getSpacedPoints(e=5){let t=[];for(let i=0;i<=e;i++)t.push(this.getPointAt(i/e));return t}getLength(){let e=this.getLengths();return e[e.length-1]}getLengths(e=this.arcLengthDivisions){if(this.cacheArcLengths&&this.cacheArcLengths.length===e+1&&!this.needsUpdate)return this.cacheArcLengths;this.needsUpdate=!1;let t=[],i,s=this.getPoint(0),r=0;t.push(0);for(let o=1;o<=e;o++)i=this.getPoint(o/e),r+=i.distanceTo(s),t.push(r),s=i;return this.cacheArcLengths=t,t}updateArcLengths(){this.needsUpdate=!0,this.getLengths()}getUtoTmapping(e,t){let i=this.getLengths(),s=0,r=i.length,o;t?o=t:o=e*i[r-1];let a=0,l=r-1,h;for(;a<=l;)if(s=Math.floor(a+(l-a)/2),h=i[s]-o,h<0)a=s+1;else if(h>0)l=s-1;else{l=s;break}if(s=l,i[s]===o)return s/(r-1);let c=i[s],u=i[s+1]-c,d=(o-c)/u;return(s+d)/(r-1)}getTangent(e,t){let s=e-1e-4,r=e+1e-4;s<0&&(s=0),r>1&&(r=1);let o=this.getPoint(s),a=this.getPoint(r),l=t||(o.isVector2?new Y:new M);return l.copy(a).sub(o).normalize(),l}getTangentAt(e,t){let i=this.getUtoTmapping(e);return this.getTangent(i,t)}computeFrenetFrames(e,t){let i=new M,s=[],r=[],o=[],a=new M,l=new xt;for(let d=0;d<=e;d++){let g=d/e;s[d]=this.getTangentAt(g,new M)}r[0]=new M,o[0]=new M;let h=Number.MAX_VALUE,c=Math.abs(s[0].x),f=Math.abs(s[0].y),u=Math.abs(s[0].z);c<=h&&(h=c,i.set(1,0,0)),f<=h&&(h=f,i.set(0,1,0)),u<=h&&i.set(0,0,1),a.crossVectors(s[0],i).normalize(),r[0].crossVectors(s[0],a),o[0].crossVectors(s[0],r[0]);for(let d=1;d<=e;d++){if(r[d]=r[d-1].clone(),o[d]=o[d-1].clone(),a.crossVectors(s[d-1],s[d]),a.length()>Number.EPSILON){a.normalize();let g=Math.acos(Dt(s[d-1].dot(s[d]),-1,1));r[d].applyMatrix4(l.makeRotationAxis(a,g))}o[d].crossVectors(s[d],r[d])}if(t===!0){let d=Math.acos(Dt(r[0].dot(r[e]),-1,1));d/=e,s[0].dot(a.crossVectors(r[0],r[e]))>0&&(d=-d);for(let g=1;g<=e;g++)r[g].applyMatrix4(l.makeRotationAxis(s[g],d*g)),o[g].crossVectors(s[g],r[g])}return{tangents:s,normals:r,binormals:o}}clone(){return new this.constructor().copy(this)}copy(e){return this.arcLengthDivisions=e.arcLengthDivisions,this}toJSON(){let e={metadata:{version:4.6,type:"Curve",generator:"Curve.toJSON"}};return e.arcLengthDivisions=this.arcLengthDivisions,e.type=this.type,e}fromJSON(e){return this.arcLengthDivisions=e.arcLengthDivisions,this}},Yr=class extends Dn{constructor(e=0,t=0,i=1,s=1,r=0,o=Math.PI*2,a=!1,l=0){super(),this.isEllipseCurve=!0,this.type="EllipseCurve",this.aX=e,this.aY=t,this.xRadius=i,this.yRadius=s,this.aStartAngle=r,this.aEndAngle=o,this.aClockwise=a,this.aRotation=l}getPoint(e,t){let i=t||new Y,s=Math.PI*2,r=this.aEndAngle-this.aStartAngle,o=Math.abs(r)<Number.EPSILON;for(;r<0;)r+=s;for(;r>s;)r-=s;r<Number.EPSILON&&(o?r=0:r=s),this.aClockwise===!0&&!o&&(r===s?r=-s:r=r-s);let a=this.aStartAngle+e*r,l=this.aX+this.xRadius*Math.cos(a),h=this.aY+this.yRadius*Math.sin(a);if(this.aRotation!==0){let c=Math.cos(this.aRotation),f=Math.sin(this.aRotation),u=l-this.aX,d=h-this.aY;l=u*c-d*f+this.aX,h=u*f+d*c+this.aY}return i.set(l,h)}copy(e){return super.copy(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}toJSON(){let e=super.toJSON();return e.aX=this.aX,e.aY=this.aY,e.xRadius=this.xRadius,e.yRadius=this.yRadius,e.aStartAngle=this.aStartAngle,e.aEndAngle=this.aEndAngle,e.aClockwise=this.aClockwise,e.aRotation=this.aRotation,e}fromJSON(e){return super.fromJSON(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}},zc=class extends Yr{constructor(e,t,i,s,r,o){super(e,t,i,i,s,r,o),this.isArcCurve=!0,this.type="ArcCurve"}};function ph(){let n=0,e=0,t=0,i=0;function s(r,o,a,l){n=r,e=a,t=-3*r+3*o-2*a-l,i=2*r-2*o+a+l}return{initCatmullRom:function(r,o,a,l,h){s(o,a,h*(a-r),h*(l-o))},initNonuniformCatmullRom:function(r,o,a,l,h,c,f){let u=(o-r)/h-(a-r)/(h+c)+(a-o)/c,d=(a-o)/c-(l-o)/(c+f)+(l-a)/f;u*=c,d*=c,s(o,a,u,d)},calc:function(r){let o=r*r,a=o*r;return n+e*r+t*o+i*a}}}var aa=new M,cc=new ph,hc=new ph,uc=new ph,Hi=class extends Dn{constructor(e=[],t=!1,i="centripetal",s=.5){super(),this.isCatmullRomCurve3=!0,this.type="CatmullRomCurve3",this.points=e,this.closed=t,this.curveType=i,this.tension=s}getPoint(e,t=new M){let i=t,s=this.points,r=s.length,o=(r-(this.closed?0:1))*e,a=Math.floor(o),l=o-a;this.closed?a+=a>0?0:(Math.floor(Math.abs(a)/r)+1)*r:l===0&&a===r-1&&(a=r-2,l=1);let h,c;this.closed||a>0?h=s[(a-1)%r]:(aa.subVectors(s[0],s[1]).add(s[0]),h=aa);let f=s[a%r],u=s[(a+1)%r];if(this.closed||a+2<r?c=s[(a+2)%r]:(aa.subVectors(s[r-1],s[r-2]).add(s[r-1]),c=aa),this.curveType==="centripetal"||this.curveType==="chordal"){let d=this.curveType==="chordal"?.5:.25,g=Math.pow(h.distanceToSquared(f),d),_=Math.pow(f.distanceToSquared(u),d),m=Math.pow(u.distanceToSquared(c),d);_<1e-4&&(_=1),g<1e-4&&(g=_),m<1e-4&&(m=_),cc.initNonuniformCatmullRom(h.x,f.x,u.x,c.x,g,_,m),hc.initNonuniformCatmullRom(h.y,f.y,u.y,c.y,g,_,m),uc.initNonuniformCatmullRom(h.z,f.z,u.z,c.z,g,_,m)}else this.curveType==="catmullrom"&&(cc.initCatmullRom(h.x,f.x,u.x,c.x,this.tension),hc.initCatmullRom(h.y,f.y,u.y,c.y,this.tension),uc.initCatmullRom(h.z,f.z,u.z,c.z,this.tension));return i.set(cc.calc(l),hc.calc(l),uc.calc(l)),i}copy(e){super.copy(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(s.clone())}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,i=this.points.length;t<i;t++){let s=this.points[t];e.points.push(s.toArray())}return e.closed=this.closed,e.curveType=this.curveType,e.tension=this.tension,e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(new M().fromArray(s))}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}};function Uf(n,e,t,i,s){let r=(i-e)*.5,o=(s-t)*.5,a=n*n,l=n*a;return(2*t-2*i+r+o)*l+(-3*t+3*i-2*r-o)*a+r*n+t}function Mv(n,e){let t=1-n;return t*t*e}function bv(n,e){return 2*(1-n)*n*e}function Ev(n,e){return n*n*e}function Br(n,e,t,i){return Mv(n,e)+bv(n,t)+Ev(n,i)}function Sv(n,e){let t=1-n;return t*t*t*e}function Tv(n,e){let t=1-n;return 3*t*t*n*e}function wv(n,e){return 3*(1-n)*n*n*e}function Av(n,e){return n*n*n*e}function kr(n,e,t,i,s){return Sv(n,e)+Tv(n,t)+wv(n,i)+Av(n,s)}var Ia=class extends Dn{constructor(e=new Y,t=new Y,i=new Y,s=new Y){super(),this.isCubicBezierCurve=!0,this.type="CubicBezierCurve",this.v0=e,this.v1=t,this.v2=i,this.v3=s}getPoint(e,t=new Y){let i=t,s=this.v0,r=this.v1,o=this.v2,a=this.v3;return i.set(kr(e,s.x,r.x,o.x,a.x),kr(e,s.y,r.y,o.y,a.y)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},Bc=class extends Dn{constructor(e=new M,t=new M,i=new M,s=new M){super(),this.isCubicBezierCurve3=!0,this.type="CubicBezierCurve3",this.v0=e,this.v1=t,this.v2=i,this.v3=s}getPoint(e,t=new M){let i=t,s=this.v0,r=this.v1,o=this.v2,a=this.v3;return i.set(kr(e,s.x,r.x,o.x,a.x),kr(e,s.y,r.y,o.y,a.y),kr(e,s.z,r.z,o.z,a.z)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},La=class extends Dn{constructor(e=new Y,t=new Y){super(),this.isLineCurve=!0,this.type="LineCurve",this.v1=e,this.v2=t}getPoint(e,t=new Y){let i=t;return e===1?i.copy(this.v2):(i.copy(this.v2).sub(this.v1),i.multiplyScalar(e).add(this.v1)),i}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new Y){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},kc=class extends Dn{constructor(e=new M,t=new M){super(),this.isLineCurve3=!0,this.type="LineCurve3",this.v1=e,this.v2=t}getPoint(e,t=new M){let i=t;return e===1?i.copy(this.v2):(i.copy(this.v2).sub(this.v1),i.multiplyScalar(e).add(this.v1)),i}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new M){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Da=class extends Dn{constructor(e=new Y,t=new Y,i=new Y){super(),this.isQuadraticBezierCurve=!0,this.type="QuadraticBezierCurve",this.v0=e,this.v1=t,this.v2=i}getPoint(e,t=new Y){let i=t,s=this.v0,r=this.v1,o=this.v2;return i.set(Br(e,s.x,r.x,o.x),Br(e,s.y,r.y,o.y)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Ua=class extends Dn{constructor(e=new M,t=new M,i=new M){super(),this.isQuadraticBezierCurve3=!0,this.type="QuadraticBezierCurve3",this.v0=e,this.v1=t,this.v2=i}getPoint(e,t=new M){let i=t,s=this.v0,r=this.v1,o=this.v2;return i.set(Br(e,s.x,r.x,o.x),Br(e,s.y,r.y,o.y),Br(e,s.z,r.z,o.z)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Na=class extends Dn{constructor(e=[]){super(),this.isSplineCurve=!0,this.type="SplineCurve",this.points=e}getPoint(e,t=new Y){let i=t,s=this.points,r=(s.length-1)*e,o=Math.floor(r),a=r-o,l=s[o===0?o:o-1],h=s[o],c=s[o>s.length-2?s.length-1:o+1],f=s[o>s.length-3?s.length-1:o+2];return i.set(Uf(a,l.x,h.x,c.x,f.x),Uf(a,l.y,h.y,c.y,f.y)),i}copy(e){super.copy(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(s.clone())}return this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,i=this.points.length;t<i;t++){let s=this.points[t];e.points.push(s.toArray())}return e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(new Y().fromArray(s))}return this}},Oa=Object.freeze({__proto__:null,ArcCurve:zc,CatmullRomCurve3:Hi,CubicBezierCurve:Ia,CubicBezierCurve3:Bc,EllipseCurve:Yr,LineCurve:La,LineCurve3:kc,QuadraticBezierCurve:Da,QuadraticBezierCurve3:Ua,SplineCurve:Na}),Hc=class extends Dn{constructor(){super(),this.type="CurvePath",this.curves=[],this.autoClose=!1}add(e){this.curves.push(e)}closePath(){let e=this.curves[0].getPoint(0),t=this.curves[this.curves.length-1].getPoint(1);if(!e.equals(t)){let i=e.isVector2===!0?"LineCurve":"LineCurve3";this.curves.push(new Oa[i](t,e))}return this}getPoint(e,t){let i=e*this.getLength(),s=this.getCurveLengths(),r=0;for(;r<s.length;){if(s[r]>=i){let o=s[r]-i,a=this.curves[r],l=a.getLength(),h=l===0?0:1-o/l;return a.getPointAt(h,t)}r++}return null}getLength(){let e=this.getCurveLengths();return e[e.length-1]}updateArcLengths(){this.needsUpdate=!0,this.cacheLengths=null,this.getCurveLengths()}getCurveLengths(){if(this.cacheLengths&&this.cacheLengths.length===this.curves.length)return this.cacheLengths;let e=[],t=0;for(let i=0,s=this.curves.length;i<s;i++)t+=this.curves[i].getLength(),e.push(t);return this.cacheLengths=e,e}getSpacedPoints(e=40){let t=[];for(let i=0;i<=e;i++)t.push(this.getPoint(i/e));return this.autoClose&&t.push(t[0]),t}getPoints(e=12){let t=[],i;for(let s=0,r=this.curves;s<r.length;s++){let o=r[s],a=o.isEllipseCurve?e*2:o.isLineCurve||o.isLineCurve3?1:o.isSplineCurve?e*o.points.length:e,l=o.getPoints(a);for(let h=0;h<l.length;h++){let c=l[h];i&&i.equals(c)||(t.push(c),i=c)}}return this.autoClose&&t.length>1&&!t[t.length-1].equals(t[0])&&t.push(t[0]),t}copy(e){super.copy(e),this.curves=[];for(let t=0,i=e.curves.length;t<i;t++){let s=e.curves[t];this.curves.push(s.clone())}return this.autoClose=e.autoClose,this}toJSON(){let e=super.toJSON();e.autoClose=this.autoClose,e.curves=[];for(let t=0,i=this.curves.length;t<i;t++){let s=this.curves[t];e.curves.push(s.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.autoClose=e.autoClose,this.curves=[];for(let t=0,i=e.curves.length;t<i;t++){let s=e.curves[t];this.curves.push(new Oa[s.type]().fromJSON(s))}return this}},Vi=class extends Hc{constructor(e){super(),this.type="Path",this.currentPoint=new Y,e&&this.setFromPoints(e)}setFromPoints(e){this.moveTo(e[0].x,e[0].y);for(let t=1,i=e.length;t<i;t++)this.lineTo(e[t].x,e[t].y);return this}moveTo(e,t){return this.currentPoint.set(e,t),this}lineTo(e,t){let i=new La(this.currentPoint.clone(),new Y(e,t));return this.curves.push(i),this.currentPoint.set(e,t),this}quadraticCurveTo(e,t,i,s){let r=new Da(this.currentPoint.clone(),new Y(e,t),new Y(i,s));return this.curves.push(r),this.currentPoint.set(i,s),this}bezierCurveTo(e,t,i,s,r,o){let a=new Ia(this.currentPoint.clone(),new Y(e,t),new Y(i,s),new Y(r,o));return this.curves.push(a),this.currentPoint.set(r,o),this}splineThru(e){let t=[this.currentPoint.clone()].concat(e),i=new Na(t);return this.curves.push(i),this.currentPoint.copy(e[e.length-1]),this}arc(e,t,i,s,r,o){let a=this.currentPoint.x,l=this.currentPoint.y;return this.absarc(e+a,t+l,i,s,r,o),this}absarc(e,t,i,s,r,o){return this.absellipse(e,t,i,i,s,r,o),this}ellipse(e,t,i,s,r,o,a,l){let h=this.currentPoint.x,c=this.currentPoint.y;return this.absellipse(e+h,t+c,i,s,r,o,a,l),this}absellipse(e,t,i,s,r,o,a,l){let h=new Yr(e,t,i,s,r,o,a,l);if(this.curves.length>0){let f=h.getPoint(0);f.equals(this.currentPoint)||this.lineTo(f.x,f.y)}this.curves.push(h);let c=h.getPoint(1);return this.currentPoint.copy(c),this}copy(e){return super.copy(e),this.currentPoint.copy(e.currentPoint),this}toJSON(){let e=super.toJSON();return e.currentPoint=this.currentPoint.toArray(),e}fromJSON(e){return super.fromJSON(e),this.currentPoint.fromArray(e.currentPoint),this}},Zr=class n extends Mt{constructor(e=[new Y(0,-.5),new Y(.5,0),new Y(0,.5)],t=12,i=0,s=Math.PI*2){super(),this.type="LatheGeometry",this.parameters={points:e,segments:t,phiStart:i,phiLength:s},t=Math.floor(t),s=Dt(s,0,Math.PI*2);let r=[],o=[],a=[],l=[],h=[],c=1/t,f=new M,u=new Y,d=new M,g=new M,_=new M,m=0,p=0;for(let x=0;x<=e.length-1;x++)switch(x){case 0:m=e[x+1].x-e[x].x,p=e[x+1].y-e[x].y,d.x=p*1,d.y=-m,d.z=p*0,_.copy(d),d.normalize(),l.push(d.x,d.y,d.z);break;case e.length-1:l.push(_.x,_.y,_.z);break;default:m=e[x+1].x-e[x].x,p=e[x+1].y-e[x].y,d.x=p*1,d.y=-m,d.z=p*0,g.copy(d),d.x+=_.x,d.y+=_.y,d.z+=_.z,d.normalize(),l.push(d.x,d.y,d.z),_.copy(g)}for(let x=0;x<=t;x++){let y=i+x*c*s,S=Math.sin(y),P=Math.cos(y);for(let A=0;A<=e.length-1;A++){f.x=e[A].x*S,f.y=e[A].y,f.z=e[A].x*P,o.push(f.x,f.y,f.z),u.x=x/t,u.y=A/(e.length-1),a.push(u.x,u.y);let R=l[3*A+0]*S,D=l[3*A+1],v=l[3*A+0]*P;h.push(R,D,v)}}for(let x=0;x<t;x++)for(let y=0;y<e.length-1;y++){let S=y+x*e.length,P=S,A=S+e.length,R=S+e.length+1,D=S+1;r.push(P,A,D),r.push(R,D,A)}this.setIndex(r),this.setAttribute("position",new Ze(o,3)),this.setAttribute("uv",new Ze(a,2)),this.setAttribute("normal",new Ze(h,3))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.points,e.segments,e.phiStart,e.phiLength)}},xi=class n extends Zr{constructor(e=1,t=1,i=4,s=8){let r=new Vi;r.absarc(0,-t/2,e,Math.PI*1.5,0),r.absarc(0,t/2,e,0,Math.PI*.5),super(r.getPoints(i),s),this.type="CapsuleGeometry",this.parameters={radius:e,length:t,capSegments:i,radialSegments:s}}static fromJSON(e){return new n(e.radius,e.length,e.capSegments,e.radialSegments)}},Mi=class n extends Mt{constructor(e=1,t=32,i=0,s=Math.PI*2){super(),this.type="CircleGeometry",this.parameters={radius:e,segments:t,thetaStart:i,thetaLength:s},t=Math.max(3,t);let r=[],o=[],a=[],l=[],h=new M,c=new Y;o.push(0,0,0),a.push(0,0,1),l.push(.5,.5);for(let f=0,u=3;f<=t;f++,u+=3){let d=i+f/t*s;h.x=e*Math.cos(d),h.y=e*Math.sin(d),o.push(h.x,h.y,h.z),a.push(0,0,1),c.x=(o[u]/e+1)/2,c.y=(o[u+1]/e+1)/2,l.push(c.x,c.y)}for(let f=1;f<=t;f++)r.push(f,f+1,0);this.setIndex(r),this.setAttribute("position",new Ze(o,3)),this.setAttribute("normal",new Ze(a,3)),this.setAttribute("uv",new Ze(l,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.segments,e.thetaStart,e.thetaLength)}},st=class n extends Mt{constructor(e=1,t=1,i=1,s=32,r=1,o=!1,a=0,l=Math.PI*2){super(),this.type="CylinderGeometry",this.parameters={radiusTop:e,radiusBottom:t,height:i,radialSegments:s,heightSegments:r,openEnded:o,thetaStart:a,thetaLength:l};let h=this;s=Math.floor(s),r=Math.floor(r);let c=[],f=[],u=[],d=[],g=0,_=[],m=i/2,p=0;x(),o===!1&&(e>0&&y(!0),t>0&&y(!1)),this.setIndex(c),this.setAttribute("position",new Ze(f,3)),this.setAttribute("normal",new Ze(u,3)),this.setAttribute("uv",new Ze(d,2));function x(){let S=new M,P=new M,A=0,R=(t-e)/i;for(let D=0;D<=r;D++){let v=[],b=D/r,L=b*(t-e)+e;for(let z=0;z<=s;z++){let J=z/s,N=J*l+a,B=Math.sin(N),W=Math.cos(N);P.x=L*B,P.y=-b*i+m,P.z=L*W,f.push(P.x,P.y,P.z),S.set(B,R,W).normalize(),u.push(S.x,S.y,S.z),d.push(J,1-b),v.push(g++)}_.push(v)}for(let D=0;D<s;D++)for(let v=0;v<r;v++){let b=_[v][D],L=_[v+1][D],z=_[v+1][D+1],J=_[v][D+1];c.push(b,L,J),c.push(L,z,J),A+=6}h.addGroup(p,A,0),p+=A}function y(S){let P=g,A=new Y,R=new M,D=0,v=S===!0?e:t,b=S===!0?1:-1;for(let z=1;z<=s;z++)f.push(0,m*b,0),u.push(0,b,0),d.push(.5,.5),g++;let L=g;for(let z=0;z<=s;z++){let N=z/s*l+a,B=Math.cos(N),W=Math.sin(N);R.x=v*W,R.y=m*b,R.z=v*B,f.push(R.x,R.y,R.z),u.push(0,b,0),A.x=B*.5+.5,A.y=W*.5*b+.5,d.push(A.x,A.y),g++}for(let z=0;z<s;z++){let J=P+z,N=L+z;S===!0?c.push(N,N+1,J):c.push(N+1,N,J),D+=3}h.addGroup(p,D,S===!0?1:2),p+=D}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radiusTop,e.radiusBottom,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}},bi=class n extends st{constructor(e=1,t=1,i=32,s=1,r=!1,o=0,a=Math.PI*2){super(0,e,t,i,s,r,o,a),this.type="ConeGeometry",this.parameters={radius:e,height:t,radialSegments:i,heightSegments:s,openEnded:r,thetaStart:o,thetaLength:a}}static fromJSON(e){return new n(e.radius,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}},Vc=class n extends Mt{constructor(e=[],t=[],i=1,s=0){super(),this.type="PolyhedronGeometry",this.parameters={vertices:e,indices:t,radius:i,detail:s};let r=[],o=[];a(s),h(i),c(),this.setAttribute("position",new Ze(r,3)),this.setAttribute("normal",new Ze(r.slice(),3)),this.setAttribute("uv",new Ze(o,2)),s===0?this.computeVertexNormals():this.normalizeNormals();function a(x){let y=new M,S=new M,P=new M;for(let A=0;A<t.length;A+=3)d(t[A+0],y),d(t[A+1],S),d(t[A+2],P),l(y,S,P,x)}function l(x,y,S,P){let A=P+1,R=[];for(let D=0;D<=A;D++){R[D]=[];let v=x.clone().lerp(S,D/A),b=y.clone().lerp(S,D/A),L=A-D;for(let z=0;z<=L;z++)z===0&&D===A?R[D][z]=v:R[D][z]=v.clone().lerp(b,z/L)}for(let D=0;D<A;D++)for(let v=0;v<2*(A-D)-1;v++){let b=Math.floor(v/2);v%2===0?(u(R[D][b+1]),u(R[D+1][b]),u(R[D][b])):(u(R[D][b+1]),u(R[D+1][b+1]),u(R[D+1][b]))}}function h(x){let y=new M;for(let S=0;S<r.length;S+=3)y.x=r[S+0],y.y=r[S+1],y.z=r[S+2],y.normalize().multiplyScalar(x),r[S+0]=y.x,r[S+1]=y.y,r[S+2]=y.z}function c(){let x=new M;for(let y=0;y<r.length;y+=3){x.x=r[y+0],x.y=r[y+1],x.z=r[y+2];let S=m(x)/2/Math.PI+.5,P=p(x)/Math.PI+.5;o.push(S,1-P)}g(),f()}function f(){for(let x=0;x<o.length;x+=6){let y=o[x+0],S=o[x+2],P=o[x+4],A=Math.max(y,S,P),R=Math.min(y,S,P);A>.9&&R<.1&&(y<.2&&(o[x+0]+=1),S<.2&&(o[x+2]+=1),P<.2&&(o[x+4]+=1))}}function u(x){r.push(x.x,x.y,x.z)}function d(x,y){let S=x*3;y.x=e[S+0],y.y=e[S+1],y.z=e[S+2]}function g(){let x=new M,y=new M,S=new M,P=new M,A=new Y,R=new Y,D=new Y;for(let v=0,b=0;v<r.length;v+=9,b+=6){x.set(r[v+0],r[v+1],r[v+2]),y.set(r[v+3],r[v+4],r[v+5]),S.set(r[v+6],r[v+7],r[v+8]),A.set(o[b+0],o[b+1]),R.set(o[b+2],o[b+3]),D.set(o[b+4],o[b+5]),P.copy(x).add(y).add(S).divideScalar(3);let L=m(P);_(A,b+0,x,L),_(R,b+2,y,L),_(D,b+4,S,L)}}function _(x,y,S,P){P<0&&x.x===1&&(o[y]=x.x-1),S.x===0&&S.z===0&&(o[y]=P/2/Math.PI+.5)}function m(x){return Math.atan2(x.z,-x.x)}function p(x){return Math.atan2(-x.y,Math.sqrt(x.x*x.x+x.z*x.z))}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.vertices,e.indices,e.radius,e.details)}};var hn=class extends Vi{constructor(e){super(e),this.uuid=Qn(),this.type="Shape",this.holes=[]}getPointsHoles(e){let t=[];for(let i=0,s=this.holes.length;i<s;i++)t[i]=this.holes[i].getPoints(e);return t}extractPoints(e){return{shape:this.getPoints(e),holes:this.getPointsHoles(e)}}copy(e){super.copy(e),this.holes=[];for(let t=0,i=e.holes.length;t<i;t++){let s=e.holes[t];this.holes.push(s.clone())}return this}toJSON(){let e=super.toJSON();e.uuid=this.uuid,e.holes=[];for(let t=0,i=this.holes.length;t<i;t++){let s=this.holes[t];e.holes.push(s.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.uuid=e.uuid,this.holes=[];for(let t=0,i=e.holes.length;t<i;t++){let s=e.holes[t];this.holes.push(new Vi().fromJSON(s))}return this}},Rv={triangulate:function(n,e,t=2){let i=e&&e.length,s=i?e[0]*t:n.length,r=fd(n,0,s,t,!0),o=[];if(!r||r.next===r.prev)return o;let a,l,h,c,f,u,d;if(i&&(r=Dv(n,e,r,t)),n.length>80*t){a=h=n[0],l=c=n[1];for(let g=t;g<s;g+=t)f=n[g],u=n[g+1],f<a&&(a=f),u<l&&(l=u),f>h&&(h=f),u>c&&(c=u);d=Math.max(h-a,c-l),d=d!==0?32767/d:0}return Jr(r,o,t,a,l,d,0),o}};function fd(n,e,t,i,s){let r,o;if(s===Wv(n,e,t,i)>0)for(r=e;r<t;r+=i)o=Nf(r,n[r],n[r+1],o);else for(r=t-i;r>=e;r-=i)o=Nf(r,n[r],n[r+1],o);return o&&Za(o,o.next)&&(Kr(o),o=o.next),o}function ds(n,e){if(!n)return n;e||(e=n);let t=n,i;do if(i=!1,!t.steiner&&(Za(t,t.next)||At(t.prev,t,t.next)===0)){if(Kr(t),t=e=t.prev,t===t.next)break;i=!0}else t=t.next;while(i||t!==e);return e}function Jr(n,e,t,i,s,r,o){if(!n)return;!o&&r&&zv(n,i,s,r);let a=n,l,h;for(;n.prev!==n.next;){if(l=n.prev,h=n.next,r?Pv(n,i,s,r):Cv(n)){e.push(l.i/t|0),e.push(n.i/t|0),e.push(h.i/t|0),Kr(n),n=h.next,a=h.next;continue}if(n=h,n===a){o?o===1?(n=Iv(ds(n),e,t),Jr(n,e,t,i,s,r,2)):o===2&&Lv(n,e,t,i,s,r):Jr(ds(n),e,t,i,s,r,1);break}}}function Cv(n){let e=n.prev,t=n,i=n.next;if(At(e,t,i)>=0)return!1;let s=e.x,r=t.x,o=i.x,a=e.y,l=t.y,h=i.y,c=s<r?s<o?s:o:r<o?r:o,f=a<l?a<h?a:h:l<h?l:h,u=s>r?s>o?s:o:r>o?r:o,d=a>l?a>h?a:h:l>h?l:h,g=i.next;for(;g!==e;){if(g.x>=c&&g.x<=u&&g.y>=f&&g.y<=d&&Js(s,a,r,l,o,h,g.x,g.y)&&At(g.prev,g,g.next)>=0)return!1;g=g.next}return!0}function Pv(n,e,t,i){let s=n.prev,r=n,o=n.next;if(At(s,r,o)>=0)return!1;let a=s.x,l=r.x,h=o.x,c=s.y,f=r.y,u=o.y,d=a<l?a<h?a:h:l<h?l:h,g=c<f?c<u?c:u:f<u?f:u,_=a>l?a>h?a:h:l>h?l:h,m=c>f?c>u?c:u:f>u?f:u,p=Gc(d,g,e,t,i),x=Gc(_,m,e,t,i),y=n.prevZ,S=n.nextZ;for(;y&&y.z>=p&&S&&S.z<=x;){if(y.x>=d&&y.x<=_&&y.y>=g&&y.y<=m&&y!==s&&y!==o&&Js(a,c,l,f,h,u,y.x,y.y)&&At(y.prev,y,y.next)>=0||(y=y.prevZ,S.x>=d&&S.x<=_&&S.y>=g&&S.y<=m&&S!==s&&S!==o&&Js(a,c,l,f,h,u,S.x,S.y)&&At(S.prev,S,S.next)>=0))return!1;S=S.nextZ}for(;y&&y.z>=p;){if(y.x>=d&&y.x<=_&&y.y>=g&&y.y<=m&&y!==s&&y!==o&&Js(a,c,l,f,h,u,y.x,y.y)&&At(y.prev,y,y.next)>=0)return!1;y=y.prevZ}for(;S&&S.z<=x;){if(S.x>=d&&S.x<=_&&S.y>=g&&S.y<=m&&S!==s&&S!==o&&Js(a,c,l,f,h,u,S.x,S.y)&&At(S.prev,S,S.next)>=0)return!1;S=S.nextZ}return!0}function Iv(n,e,t){let i=n;do{let s=i.prev,r=i.next.next;!Za(s,r)&&dd(s,i,i.next,r)&&$r(s,r)&&$r(r,s)&&(e.push(s.i/t|0),e.push(i.i/t|0),e.push(r.i/t|0),Kr(i),Kr(i.next),i=n=r),i=i.next}while(i!==n);return ds(i)}function Lv(n,e,t,i,s,r){let o=n;do{let a=o.next.next;for(;a!==o.prev;){if(o.i!==a.i&&Hv(o,a)){let l=pd(o,a);o=ds(o,o.next),l=ds(l,l.next),Jr(o,e,t,i,s,r,0),Jr(l,e,t,i,s,r,0);return}a=a.next}o=o.next}while(o!==n)}function Dv(n,e,t,i){let s=[],r,o,a,l,h;for(r=0,o=e.length;r<o;r++)a=e[r]*i,l=r<o-1?e[r+1]*i:n.length,h=fd(n,a,l,i,!1),h===h.next&&(h.steiner=!0),s.push(kv(h));for(s.sort(Uv),r=0;r<s.length;r++)t=Nv(s[r],t);return t}function Uv(n,e){return n.x-e.x}function Nv(n,e){let t=Ov(n,e);if(!t)return e;let i=pd(t,n);return ds(i,i.next),ds(t,t.next)}function Ov(n,e){let t=e,i=-1/0,s,r=n.x,o=n.y;do{if(o<=t.y&&o>=t.next.y&&t.next.y!==t.y){let u=t.x+(o-t.y)*(t.next.x-t.x)/(t.next.y-t.y);if(u<=r&&u>i&&(i=u,s=t.x<t.next.x?t:t.next,u===r))return s}t=t.next}while(t!==e);if(!s)return null;let a=s,l=s.x,h=s.y,c=1/0,f;t=s;do r>=t.x&&t.x>=l&&r!==t.x&&Js(o<h?r:i,o,l,h,o<h?i:r,o,t.x,t.y)&&(f=Math.abs(o-t.y)/(r-t.x),$r(t,n)&&(f<c||f===c&&(t.x>s.x||t.x===s.x&&Fv(s,t)))&&(s=t,c=f)),t=t.next;while(t!==a);return s}function Fv(n,e){return At(n.prev,n,e.prev)<0&&At(e.next,n,n.next)<0}function zv(n,e,t,i){let s=n;do s.z===0&&(s.z=Gc(s.x,s.y,e,t,i)),s.prevZ=s.prev,s.nextZ=s.next,s=s.next;while(s!==n);s.prevZ.nextZ=null,s.prevZ=null,Bv(s)}function Bv(n){let e,t,i,s,r,o,a,l,h=1;do{for(t=n,n=null,r=null,o=0;t;){for(o++,i=t,a=0,e=0;e<h&&(a++,i=i.nextZ,!!i);e++);for(l=h;a>0||l>0&&i;)a!==0&&(l===0||!i||t.z<=i.z)?(s=t,t=t.nextZ,a--):(s=i,i=i.nextZ,l--),r?r.nextZ=s:n=s,s.prevZ=r,r=s;t=i}r.nextZ=null,h*=2}while(o>1);return n}function Gc(n,e,t,i,s){return n=(n-t)*s|0,e=(e-i)*s|0,n=(n|n<<8)&16711935,n=(n|n<<4)&252645135,n=(n|n<<2)&858993459,n=(n|n<<1)&1431655765,e=(e|e<<8)&16711935,e=(e|e<<4)&252645135,e=(e|e<<2)&858993459,e=(e|e<<1)&1431655765,n|e<<1}function kv(n){let e=n,t=n;do(e.x<t.x||e.x===t.x&&e.y<t.y)&&(t=e),e=e.next;while(e!==n);return t}function Js(n,e,t,i,s,r,o,a){return(s-o)*(e-a)>=(n-o)*(r-a)&&(n-o)*(i-a)>=(t-o)*(e-a)&&(t-o)*(r-a)>=(s-o)*(i-a)}function Hv(n,e){return n.next.i!==e.i&&n.prev.i!==e.i&&!Vv(n,e)&&($r(n,e)&&$r(e,n)&&Gv(n,e)&&(At(n.prev,n,e.prev)||At(n,e.prev,e))||Za(n,e)&&At(n.prev,n,n.next)>0&&At(e.prev,e,e.next)>0)}function At(n,e,t){return(e.y-n.y)*(t.x-e.x)-(e.x-n.x)*(t.y-e.y)}function Za(n,e){return n.x===e.x&&n.y===e.y}function dd(n,e,t,i){let s=ca(At(n,e,t)),r=ca(At(n,e,i)),o=ca(At(t,i,n)),a=ca(At(t,i,e));return!!(s!==r&&o!==a||s===0&&la(n,t,e)||r===0&&la(n,i,e)||o===0&&la(t,n,i)||a===0&&la(t,e,i))}function la(n,e,t){return e.x<=Math.max(n.x,t.x)&&e.x>=Math.min(n.x,t.x)&&e.y<=Math.max(n.y,t.y)&&e.y>=Math.min(n.y,t.y)}function ca(n){return n>0?1:n<0?-1:0}function Vv(n,e){let t=n;do{if(t.i!==n.i&&t.next.i!==n.i&&t.i!==e.i&&t.next.i!==e.i&&dd(t,t.next,n,e))return!0;t=t.next}while(t!==n);return!1}function $r(n,e){return At(n.prev,n,n.next)<0?At(n,e,n.next)>=0&&At(n,n.prev,e)>=0:At(n,e,n.prev)<0||At(n,n.next,e)<0}function Gv(n,e){let t=n,i=!1,s=(n.x+e.x)/2,r=(n.y+e.y)/2;do t.y>r!=t.next.y>r&&t.next.y!==t.y&&s<(t.next.x-t.x)*(r-t.y)/(t.next.y-t.y)+t.x&&(i=!i),t=t.next;while(t!==n);return i}function pd(n,e){let t=new Wc(n.i,n.x,n.y),i=new Wc(e.i,e.x,e.y),s=n.next,r=e.prev;return n.next=e,e.prev=n,t.next=s,s.prev=t,i.next=t,t.prev=i,r.next=i,i.prev=r,i}function Nf(n,e,t,i){let s=new Wc(n,e,t);return i?(s.next=i.next,s.prev=i,i.next.prev=s,i.next=s):(s.prev=s,s.next=s),s}function Kr(n){n.next.prev=n.prev,n.prev.next=n.next,n.prevZ&&(n.prevZ.nextZ=n.nextZ),n.nextZ&&(n.nextZ.prevZ=n.prevZ)}function Wc(n,e,t){this.i=n,this.x=e,this.y=t,this.prev=null,this.next=null,this.z=0,this.prevZ=null,this.nextZ=null,this.steiner=!1}function Wv(n,e,t,i){let s=0;for(let r=e,o=t-i;r<t;r+=i)s+=(n[o]-n[r])*(n[r+1]+n[o+1]),o=r;return s}var ki=class n{static area(e){let t=e.length,i=0;for(let s=t-1,r=0;r<t;s=r++)i+=e[s].x*e[r].y-e[r].x*e[s].y;return i*.5}static isClockWise(e){return n.area(e)<0}static triangulateShape(e,t){let i=[],s=[],r=[];Of(e),Ff(i,e);let o=e.length;t.forEach(Of);for(let l=0;l<t.length;l++)s.push(o),o+=t[l].length,Ff(i,t[l]);let a=Rv.triangulate(i,s);for(let l=0;l<a.length;l+=3)r.push(a.slice(l,l+3));return r}};function Of(n){let e=n.length;e>2&&n[e-1].equals(n[0])&&n.pop()}function Ff(n,e){for(let t=0;t<e.length;t++)n.push(e[t].x),n.push(e[t].y)}var ii=class n extends Mt{constructor(e=new hn([new Y(.5,.5),new Y(-.5,.5),new Y(-.5,-.5),new Y(.5,-.5)]),t={}){super(),this.type="ExtrudeGeometry",this.parameters={shapes:e,options:t},e=Array.isArray(e)?e:[e];let i=this,s=[],r=[];for(let a=0,l=e.length;a<l;a++){let h=e[a];o(h)}this.setAttribute("position",new Ze(s,3)),this.setAttribute("uv",new Ze(r,2)),this.computeVertexNormals();function o(a){let l=[],h=t.curveSegments!==void 0?t.curveSegments:12,c=t.steps!==void 0?t.steps:1,f=t.depth!==void 0?t.depth:1,u=t.bevelEnabled!==void 0?t.bevelEnabled:!0,d=t.bevelThickness!==void 0?t.bevelThickness:.2,g=t.bevelSize!==void 0?t.bevelSize:d-.1,_=t.bevelOffset!==void 0?t.bevelOffset:0,m=t.bevelSegments!==void 0?t.bevelSegments:3,p=t.extrudePath,x=t.UVGenerator!==void 0?t.UVGenerator:Xv,y,S=!1,P,A,R,D;p&&(y=p.getSpacedPoints(c),S=!0,u=!1,P=p.computeFrenetFrames(c,!1),A=new M,R=new M,D=new M),u||(m=0,d=0,g=0,_=0);let v=a.extractPoints(h),b=v.shape,L=v.holes;if(!ki.isClockWise(b)){b=b.reverse();for(let U=0,pe=L.length;U<pe;U++){let $=L[U];ki.isClockWise($)&&(L[U]=$.reverse())}}let J=ki.triangulateShape(b,L),N=b;for(let U=0,pe=L.length;U<pe;U++){let $=L[U];b=b.concat($)}function B(U,pe,$){return pe||console.error("THREE.ExtrudeGeometry: vec does not exist"),U.clone().addScaledVector(pe,$)}let W=b.length,Q=J.length;function j(U,pe,$){let ue,K,Le,Se=U.x-pe.x,T=U.y-pe.y,E=$.x-U.x,H=$.y-U.y,le=Se*Se+T*T,ne=Se*H-T*E;if(Math.abs(ne)>Number.EPSILON){let ee=Math.sqrt(le),Ce=Math.sqrt(E*E+H*H),Me=pe.x-T/ee,Te=pe.y+Se/ee,ze=$.x-H/Ce,qe=$.y+E/Ce,ie=((ze-Me)*H-(qe-Te)*E)/(Se*H-T*E);ue=Me+Se*ie-U.x,K=Te+T*ie-U.y;let et=ue*ue+K*K;if(et<=2)return new Y(ue,K);Le=Math.sqrt(et/2)}else{let ee=!1;Se>Number.EPSILON?E>Number.EPSILON&&(ee=!0):Se<-Number.EPSILON?E<-Number.EPSILON&&(ee=!0):Math.sign(T)===Math.sign(H)&&(ee=!0),ee?(ue=-T,K=Se,Le=Math.sqrt(le)):(ue=Se,K=T,Le=Math.sqrt(le/2))}return new Y(ue/Le,K/Le)}let Z=[];for(let U=0,pe=N.length,$=pe-1,ue=U+1;U<pe;U++,$++,ue++)$===pe&&($=0),ue===pe&&(ue=0),Z[U]=j(N[U],N[$],N[ue]);let re=[],ae,be=Z.concat();for(let U=0,pe=L.length;U<pe;U++){let $=L[U];ae=[];for(let ue=0,K=$.length,Le=K-1,Se=ue+1;ue<K;ue++,Le++,Se++)Le===K&&(Le=0),Se===K&&(Se=0),ae[ue]=j($[ue],$[Le],$[Se]);re.push(ae),be=be.concat(ae)}for(let U=0;U<m;U++){let pe=U/m,$=d*Math.cos(pe*Math.PI/2),ue=g*Math.sin(pe*Math.PI/2)+_;for(let K=0,Le=N.length;K<Le;K++){let Se=B(N[K],Z[K],ue);Ae(Se.x,Se.y,-$)}for(let K=0,Le=L.length;K<Le;K++){let Se=L[K];ae=re[K];for(let T=0,E=Se.length;T<E;T++){let H=B(Se[T],ae[T],ue);Ae(H.x,H.y,-$)}}}let q=g+_;for(let U=0;U<W;U++){let pe=u?B(b[U],be[U],q):b[U];S?(R.copy(P.normals[0]).multiplyScalar(pe.x),A.copy(P.binormals[0]).multiplyScalar(pe.y),D.copy(y[0]).add(R).add(A),Ae(D.x,D.y,D.z)):Ae(pe.x,pe.y,0)}for(let U=1;U<=c;U++)for(let pe=0;pe<W;pe++){let $=u?B(b[pe],be[pe],q):b[pe];S?(R.copy(P.normals[U]).multiplyScalar($.x),A.copy(P.binormals[U]).multiplyScalar($.y),D.copy(y[U]).add(R).add(A),Ae(D.x,D.y,D.z)):Ae($.x,$.y,f/c*U)}for(let U=m-1;U>=0;U--){let pe=U/m,$=d*Math.cos(pe*Math.PI/2),ue=g*Math.sin(pe*Math.PI/2)+_;for(let K=0,Le=N.length;K<Le;K++){let Se=B(N[K],Z[K],ue);Ae(Se.x,Se.y,f+$)}for(let K=0,Le=L.length;K<Le;K++){let Se=L[K];ae=re[K];for(let T=0,E=Se.length;T<E;T++){let H=B(Se[T],ae[T],ue);S?Ae(H.x,H.y+y[c-1].y,y[c-1].x+$):Ae(H.x,H.y,f+$)}}}oe(),Ee();function oe(){let U=s.length/3;if(u){let pe=0,$=W*pe;for(let ue=0;ue<Q;ue++){let K=J[ue];ke(K[2]+$,K[1]+$,K[0]+$)}pe=c+m*2,$=W*pe;for(let ue=0;ue<Q;ue++){let K=J[ue];ke(K[0]+$,K[1]+$,K[2]+$)}}else{for(let pe=0;pe<Q;pe++){let $=J[pe];ke($[2],$[1],$[0])}for(let pe=0;pe<Q;pe++){let $=J[pe];ke($[0]+W*c,$[1]+W*c,$[2]+W*c)}}i.addGroup(U,s.length/3-U,0)}function Ee(){let U=s.length/3,pe=0;Ie(N,pe),pe+=N.length;for(let $=0,ue=L.length;$<ue;$++){let K=L[$];Ie(K,pe),pe+=K.length}i.addGroup(U,s.length/3-U,1)}function Ie(U,pe){let $=U.length;for(;--$>=0;){let ue=$,K=$-1;K<0&&(K=U.length-1);for(let Le=0,Se=c+m*2;Le<Se;Le++){let T=W*Le,E=W*(Le+1),H=pe+ue+T,le=pe+K+T,ne=pe+K+E,ee=pe+ue+E;Ge(H,le,ne,ee)}}}function Ae(U,pe,$){l.push(U),l.push(pe),l.push($)}function ke(U,pe,$){Pe(U),Pe(pe),Pe($);let ue=s.length/3,K=x.generateTopUV(i,s,ue-3,ue-2,ue-1);We(K[0]),We(K[1]),We(K[2])}function Ge(U,pe,$,ue){Pe(U),Pe(pe),Pe(ue),Pe(pe),Pe($),Pe(ue);let K=s.length/3,Le=x.generateSideWallUV(i,s,K-6,K-3,K-2,K-1);We(Le[0]),We(Le[1]),We(Le[3]),We(Le[1]),We(Le[2]),We(Le[3])}function Pe(U){s.push(l[U*3+0]),s.push(l[U*3+1]),s.push(l[U*3+2])}function We(U){r.push(U.x),r.push(U.y)}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON(),t=this.parameters.shapes,i=this.parameters.options;return qv(t,i,e)}static fromJSON(e,t){let i=[];for(let r=0,o=e.shapes.length;r<o;r++){let a=t[e.shapes[r]];i.push(a)}let s=e.options.extrudePath;return s!==void 0&&(e.options.extrudePath=new Oa[s.type]().fromJSON(s)),new n(i,e.options)}},Xv={generateTopUV:function(n,e,t,i,s){let r=e[t*3],o=e[t*3+1],a=e[i*3],l=e[i*3+1],h=e[s*3],c=e[s*3+1];return[new Y(r,o),new Y(a,l),new Y(h,c)]},generateSideWallUV:function(n,e,t,i,s,r){let o=e[t*3],a=e[t*3+1],l=e[t*3+2],h=e[i*3],c=e[i*3+1],f=e[i*3+2],u=e[s*3],d=e[s*3+1],g=e[s*3+2],_=e[r*3],m=e[r*3+1],p=e[r*3+2];return Math.abs(a-c)<Math.abs(o-h)?[new Y(o,1-l),new Y(h,1-f),new Y(u,1-g),new Y(_,1-p)]:[new Y(a,1-l),new Y(c,1-f),new Y(d,1-g),new Y(m,1-p)]}};function qv(n,e,t){if(t.shapes=[],Array.isArray(n))for(let i=0,s=n.length;i<s;i++){let r=n[i];t.shapes.push(r.uuid)}else t.shapes.push(n.uuid);return t.options=Object.assign({},e),e.extrudePath!==void 0&&(t.options.extrudePath=e.extrudePath.toJSON()),t}var jr=class n extends Vc{constructor(e=1,t=0){let i=[1,0,0,-1,0,0,0,1,0,0,-1,0,0,0,1,0,0,-1],s=[0,2,4,0,4,3,0,3,5,0,5,2,1,2,5,1,5,3,1,3,4,1,4,2];super(i,s,e,t),this.type="OctahedronGeometry",this.parameters={radius:e,detail:t}}static fromJSON(e){return new n(e.radius,e.detail)}},Fa=class n extends Mt{constructor(e=.5,t=1,i=32,s=1,r=0,o=Math.PI*2){super(),this.type="RingGeometry",this.parameters={innerRadius:e,outerRadius:t,thetaSegments:i,phiSegments:s,thetaStart:r,thetaLength:o},i=Math.max(3,i),s=Math.max(1,s);let a=[],l=[],h=[],c=[],f=e,u=(t-e)/s,d=new M,g=new Y;for(let _=0;_<=s;_++){for(let m=0;m<=i;m++){let p=r+m/i*o;d.x=f*Math.cos(p),d.y=f*Math.sin(p),l.push(d.x,d.y,d.z),h.push(0,0,1),g.x=(d.x/t+1)/2,g.y=(d.y/t+1)/2,c.push(g.x,g.y)}f+=u}for(let _=0;_<s;_++){let m=_*(i+1);for(let p=0;p<i;p++){let x=p+m,y=x,S=x+i+1,P=x+i+2,A=x+1;a.push(y,S,A),a.push(S,P,A)}}this.setIndex(a),this.setAttribute("position",new Ze(l,3)),this.setAttribute("normal",new Ze(h,3)),this.setAttribute("uv",new Ze(c,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.innerRadius,e.outerRadius,e.thetaSegments,e.phiSegments,e.thetaStart,e.thetaLength)}},Qr=class n extends Mt{constructor(e=new hn([new Y(0,.5),new Y(-.5,-.5),new Y(.5,-.5)]),t=12){super(),this.type="ShapeGeometry",this.parameters={shapes:e,curveSegments:t};let i=[],s=[],r=[],o=[],a=0,l=0;if(Array.isArray(e)===!1)h(e);else for(let c=0;c<e.length;c++)h(e[c]),this.addGroup(a,l,c),a+=l,l=0;this.setIndex(i),this.setAttribute("position",new Ze(s,3)),this.setAttribute("normal",new Ze(r,3)),this.setAttribute("uv",new Ze(o,2));function h(c){let f=s.length/3,u=c.extractPoints(t),d=u.shape,g=u.holes;ki.isClockWise(d)===!1&&(d=d.reverse());for(let m=0,p=g.length;m<p;m++){let x=g[m];ki.isClockWise(x)===!0&&(g[m]=x.reverse())}let _=ki.triangulateShape(d,g);for(let m=0,p=g.length;m<p;m++){let x=g[m];d=d.concat(x)}for(let m=0,p=d.length;m<p;m++){let x=d[m];s.push(x.x,x.y,0),r.push(0,0,1),o.push(x.x,x.y)}for(let m=0,p=_.length;m<p;m++){let x=_[m],y=x[0]+f,S=x[1]+f,P=x[2]+f;i.push(y,S,P),l+=3}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON(),t=this.parameters.shapes;return Yv(t,e)}static fromJSON(e,t){let i=[];for(let s=0,r=e.shapes.length;s<r;s++){let o=t[e.shapes[s]];i.push(o)}return new n(i,e.curveSegments)}};function Yv(n,e){if(e.shapes=[],Array.isArray(n))for(let t=0,i=n.length;t<i;t++){let s=n[t];e.shapes.push(s.uuid)}else e.shapes.push(n.uuid);return e}var rt=class n extends Mt{constructor(e=1,t=32,i=16,s=0,r=Math.PI*2,o=0,a=Math.PI){super(),this.type="SphereGeometry",this.parameters={radius:e,widthSegments:t,heightSegments:i,phiStart:s,phiLength:r,thetaStart:o,thetaLength:a},t=Math.max(3,Math.floor(t)),i=Math.max(2,Math.floor(i));let l=Math.min(o+a,Math.PI),h=0,c=[],f=new M,u=new M,d=[],g=[],_=[],m=[];for(let p=0;p<=i;p++){let x=[],y=p/i,S=0;p===0&&o===0?S=.5/t:p===i&&l===Math.PI&&(S=-.5/t);for(let P=0;P<=t;P++){let A=P/t;f.x=-e*Math.cos(s+A*r)*Math.sin(o+y*a),f.y=e*Math.cos(o+y*a),f.z=e*Math.sin(s+A*r)*Math.sin(o+y*a),g.push(f.x,f.y,f.z),u.copy(f).normalize(),_.push(u.x,u.y,u.z),m.push(A+S,1-y),x.push(h++)}c.push(x)}for(let p=0;p<i;p++)for(let x=0;x<t;x++){let y=c[p][x+1],S=c[p][x],P=c[p+1][x],A=c[p+1][x+1];(p!==0||o>0)&&d.push(y,S,A),(p!==i-1||l<Math.PI)&&d.push(S,P,A)}this.setIndex(d),this.setAttribute("position",new Ze(g,3)),this.setAttribute("normal",new Ze(_,3)),this.setAttribute("uv",new Ze(m,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.widthSegments,e.heightSegments,e.phiStart,e.phiLength,e.thetaStart,e.thetaLength)}};var Wt=class n extends Mt{constructor(e=1,t=.4,i=12,s=48,r=Math.PI*2){super(),this.type="TorusGeometry",this.parameters={radius:e,tube:t,radialSegments:i,tubularSegments:s,arc:r},i=Math.floor(i),s=Math.floor(s);let o=[],a=[],l=[],h=[],c=new M,f=new M,u=new M;for(let d=0;d<=i;d++)for(let g=0;g<=s;g++){let _=g/s*r,m=d/i*Math.PI*2;f.x=(e+t*Math.cos(m))*Math.cos(_),f.y=(e+t*Math.cos(m))*Math.sin(_),f.z=t*Math.sin(m),a.push(f.x,f.y,f.z),c.x=e*Math.cos(_),c.y=e*Math.sin(_),u.subVectors(f,c).normalize(),l.push(u.x,u.y,u.z),h.push(g/s),h.push(d/i)}for(let d=1;d<=i;d++)for(let g=1;g<=s;g++){let _=(s+1)*d+g-1,m=(s+1)*(d-1)+g-1,p=(s+1)*(d-1)+g,x=(s+1)*d+g;o.push(_,m,x),o.push(m,p,x)}this.setIndex(o),this.setAttribute("position",new Ze(a,3)),this.setAttribute("normal",new Ze(l,3)),this.setAttribute("uv",new Ze(h,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.tube,e.radialSegments,e.tubularSegments,e.arc)}};var cr=class n extends Mt{constructor(e=new Ua(new M(-1,-1,0),new M(-1,1,0),new M(1,1,0)),t=64,i=1,s=8,r=!1){super(),this.type="TubeGeometry",this.parameters={path:e,tubularSegments:t,radius:i,radialSegments:s,closed:r};let o=e.computeFrenetFrames(t,r);this.tangents=o.tangents,this.normals=o.normals,this.binormals=o.binormals;let a=new M,l=new M,h=new Y,c=new M,f=[],u=[],d=[],g=[];_(),this.setIndex(g),this.setAttribute("position",new Ze(f,3)),this.setAttribute("normal",new Ze(u,3)),this.setAttribute("uv",new Ze(d,2));function _(){for(let y=0;y<t;y++)m(y);m(r===!1?t:0),x(),p()}function m(y){c=e.getPointAt(y/t,c);let S=o.normals[y],P=o.binormals[y];for(let A=0;A<=s;A++){let R=A/s*Math.PI*2,D=Math.sin(R),v=-Math.cos(R);l.x=v*S.x+D*P.x,l.y=v*S.y+D*P.y,l.z=v*S.z+D*P.z,l.normalize(),u.push(l.x,l.y,l.z),a.x=c.x+i*l.x,a.y=c.y+i*l.y,a.z=c.z+i*l.z,f.push(a.x,a.y,a.z)}}function p(){for(let y=1;y<=t;y++)for(let S=1;S<=s;S++){let P=(s+1)*(y-1)+(S-1),A=(s+1)*y+(S-1),R=(s+1)*y+S,D=(s+1)*(y-1)+S;g.push(P,A,D),g.push(A,R,D)}}function x(){for(let y=0;y<=t;y++)for(let S=0;S<=s;S++)h.x=y/t,h.y=S/s,d.push(h.x,h.y)}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON();return e.path=this.parameters.path.toJSON(),e}static fromJSON(e){return new n(new Oa[e.path.type]().fromJSON(e.path),e.tubularSegments,e.radius,e.radialSegments,e.closed)}};var za=class extends ni{constructor(e){super(),this.isShadowMaterial=!0,this.type="ShadowMaterial",this.color=new ve(0),this.transparent=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.fog=e.fog,this}},Ba=class extends Ut{constructor(e){super(e),this.isRawShaderMaterial=!0,this.type="RawShaderMaterial"}},si=class extends ni{constructor(e){super(),this.isMeshStandardMaterial=!0,this.defines={STANDARD:""},this.type="MeshStandardMaterial",this.color=new ve(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new ve(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=ed,this.normalScale=new Y(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.defines={STANDARD:""},this.color.copy(e.color),this.roughness=e.roughness,this.metalness=e.metalness,this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.emissive.copy(e.emissive),this.emissiveMap=e.emissiveMap,this.emissiveIntensity=e.emissiveIntensity,this.bumpMap=e.bumpMap,this.bumpScale=e.bumpScale,this.normalMap=e.normalMap,this.normalMapType=e.normalMapType,this.normalScale.copy(e.normalScale),this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.roughnessMap=e.roughnessMap,this.metalnessMap=e.metalnessMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapIntensity=e.envMapIntensity,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.flatShading=e.flatShading,this.fog=e.fog,this}},Ve=class extends si{constructor(e){super(),this.isMeshPhysicalMaterial=!0,this.defines={STANDARD:"",PHYSICAL:""},this.type="MeshPhysicalMaterial",this.anisotropyRotation=0,this.anisotropyMap=null,this.clearcoatMap=null,this.clearcoatRoughness=0,this.clearcoatRoughnessMap=null,this.clearcoatNormalScale=new Y(1,1),this.clearcoatNormalMap=null,this.ior=1.5,Object.defineProperty(this,"reflectivity",{get:function(){return Dt(2.5*(this.ior-1)/(this.ior+1),0,1)},set:function(t){this.ior=(1+.4*t)/(1-.4*t)}}),this.iridescenceMap=null,this.iridescenceIOR=1.3,this.iridescenceThicknessRange=[100,400],this.iridescenceThicknessMap=null,this.sheenColor=new ve(0),this.sheenColorMap=null,this.sheenRoughness=1,this.sheenRoughnessMap=null,this.transmissionMap=null,this.thickness=0,this.thicknessMap=null,this.attenuationDistance=1/0,this.attenuationColor=new ve(1,1,1),this.specularIntensity=1,this.specularIntensityMap=null,this.specularColor=new ve(1,1,1),this.specularColorMap=null,this._anisotropy=0,this._clearcoat=0,this._iridescence=0,this._sheen=0,this._transmission=0,this.setValues(e)}get anisotropy(){return this._anisotropy}set anisotropy(e){this._anisotropy>0!=e>0&&this.version++,this._anisotropy=e}get clearcoat(){return this._clearcoat}set clearcoat(e){this._clearcoat>0!=e>0&&this.version++,this._clearcoat=e}get iridescence(){return this._iridescence}set iridescence(e){this._iridescence>0!=e>0&&this.version++,this._iridescence=e}get sheen(){return this._sheen}set sheen(e){this._sheen>0!=e>0&&this.version++,this._sheen=e}get transmission(){return this._transmission}set transmission(e){this._transmission>0!=e>0&&this.version++,this._transmission=e}copy(e){return super.copy(e),this.defines={STANDARD:"",PHYSICAL:""},this.anisotropy=e.anisotropy,this.anisotropyRotation=e.anisotropyRotation,this.anisotropyMap=e.anisotropyMap,this.clearcoat=e.clearcoat,this.clearcoatMap=e.clearcoatMap,this.clearcoatRoughness=e.clearcoatRoughness,this.clearcoatRoughnessMap=e.clearcoatRoughnessMap,this.clearcoatNormalMap=e.clearcoatNormalMap,this.clearcoatNormalScale.copy(e.clearcoatNormalScale),this.ior=e.ior,this.iridescence=e.iridescence,this.iridescenceMap=e.iridescenceMap,this.iridescenceIOR=e.iridescenceIOR,this.iridescenceThicknessRange=[...e.iridescenceThicknessRange],this.iridescenceThicknessMap=e.iridescenceThicknessMap,this.sheen=e.sheen,this.sheenColor.copy(e.sheenColor),this.sheenColorMap=e.sheenColorMap,this.sheenRoughness=e.sheenRoughness,this.sheenRoughnessMap=e.sheenRoughnessMap,this.transmission=e.transmission,this.transmissionMap=e.transmissionMap,this.thickness=e.thickness,this.thicknessMap=e.thicknessMap,this.attenuationDistance=e.attenuationDistance,this.attenuationColor.copy(e.attenuationColor),this.specularIntensity=e.specularIntensity,this.specularIntensityMap=e.specularIntensityMap,this.specularColor.copy(e.specularColor),this.specularColorMap=e.specularColorMap,this}};function ha(n,e,t){return!n||!t&&n.constructor===e?n:typeof e.BYTES_PER_ELEMENT=="number"?new e(n):Array.prototype.slice.call(n)}function Zv(n){return ArrayBuffer.isView(n)&&!(n instanceof DataView)}var hr=class{constructor(e,t,i,s){this.parameterPositions=e,this._cachedIndex=0,this.resultBuffer=s!==void 0?s:new t.constructor(i),this.sampleValues=t,this.valueSize=i,this.settings=null,this.DefaultSettings_={}}evaluate(e){let t=this.parameterPositions,i=this._cachedIndex,s=t[i],r=t[i-1];n:{e:{let o;t:{i:if(!(e<s)){for(let a=i+2;;){if(s===void 0){if(e<r)break i;return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}if(i===a)break;if(r=s,s=t[++i],e<s)break e}o=t.length;break t}if(!(e>=r)){let a=t[1];e<a&&(i=2,r=a);for(let l=i-2;;){if(r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(i===l)break;if(s=r,r=t[--i-1],e>=r)break e}o=i,i=0;break t}break n}for(;i<o;){let a=i+o>>>1;e<t[a]?o=a:i=a+1}if(s=t[i],r=t[i-1],r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(s===void 0)return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}this._cachedIndex=i,this.intervalChanged_(i,r,s)}return this.interpolate_(i,r,e,s)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(e){let t=this.resultBuffer,i=this.sampleValues,s=this.valueSize,r=e*s;for(let o=0;o!==s;++o)t[o]=i[r+o];return t}interpolate_(){throw new Error("call to abstract method")}intervalChanged_(){}},Xc=class extends hr{constructor(e,t,i,s){super(e,t,i,s),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:Bu,endingEnd:Bu}}intervalChanged_(e,t,i){let s=this.parameterPositions,r=e-2,o=e+1,a=s[r],l=s[o];if(a===void 0)switch(this.getSettings_().endingStart){case ku:r=e,a=2*t-i;break;case Hu:r=s.length-2,a=t+s[r]-s[r+1];break;default:r=e,a=i}if(l===void 0)switch(this.getSettings_().endingEnd){case ku:o=e,l=2*i-t;break;case Hu:o=1,l=i+s[1]-s[0];break;default:o=e-1,l=t}let h=(i-t)*.5,c=this.valueSize;this._weightPrev=h/(t-a),this._weightNext=h/(l-i),this._offsetPrev=r*c,this._offsetNext=o*c}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,h=l-a,c=this._offsetPrev,f=this._offsetNext,u=this._weightPrev,d=this._weightNext,g=(i-t)/(s-t),_=g*g,m=_*g,p=-u*m+2*u*_-u*g,x=(1+u)*m+(-1.5-2*u)*_+(-.5+u)*g+1,y=(-1-d)*m+(1.5+d)*_+.5*g,S=d*m-d*_;for(let P=0;P!==a;++P)r[P]=p*o[c+P]+x*o[h+P]+y*o[l+P]+S*o[f+P];return r}},qc=class extends hr{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,h=l-a,c=(i-t)/(s-t),f=1-c;for(let u=0;u!==a;++u)r[u]=o[h+u]*f+o[l+u]*c;return r}},Yc=class extends hr{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e){return this.copySampleValue_(e-1)}},qn=class{constructor(e,t,i,s){if(e===void 0)throw new Error("THREE.KeyframeTrack: track name is undefined");if(t===void 0||t.length===0)throw new Error("THREE.KeyframeTrack: no keyframes in track named "+e);this.name=e,this.times=ha(t,this.TimeBufferType),this.values=ha(i,this.ValueBufferType),this.setInterpolation(s||this.DefaultInterpolation)}static toJSON(e){let t=e.constructor,i;if(t.toJSON!==this.toJSON)i=t.toJSON(e);else{i={name:e.name,times:ha(e.times,Array),values:ha(e.values,Array)};let s=e.getInterpolation();s!==e.DefaultInterpolation&&(i.interpolation=s)}return i.type=e.ValueTypeName,i}InterpolantFactoryMethodDiscrete(e){return new Yc(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodLinear(e){return new qc(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodSmooth(e){return new Xc(this.times,this.values,this.getValueSize(),e)}setInterpolation(e){let t;switch(e){case fa:t=this.InterpolantFactoryMethodDiscrete;break;case da:t=this.InterpolantFactoryMethodLinear;break;case zl:t=this.InterpolantFactoryMethodSmooth;break}if(t===void 0){let i="unsupported interpolation for "+this.ValueTypeName+" keyframe track named "+this.name;if(this.createInterpolant===void 0)if(e!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw new Error(i);return console.warn("THREE.KeyframeTrack:",i),this}return this.createInterpolant=t,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return fa;case this.InterpolantFactoryMethodLinear:return da;case this.InterpolantFactoryMethodSmooth:return zl}}getValueSize(){return this.values.length/this.times.length}shift(e){if(e!==0){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]+=e}return this}scale(e){if(e!==1){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]*=e}return this}trim(e,t){let i=this.times,s=i.length,r=0,o=s-1;for(;r!==s&&i[r]<e;)++r;for(;o!==-1&&i[o]>t;)--o;if(++o,r!==0||o!==s){r>=o&&(o=Math.max(o,1),r=o-1);let a=this.getValueSize();this.times=i.slice(r,o),this.values=this.values.slice(r*a,o*a)}return this}validate(){let e=!0,t=this.getValueSize();t-Math.floor(t)!==0&&(console.error("THREE.KeyframeTrack: Invalid value size in track.",this),e=!1);let i=this.times,s=this.values,r=i.length;r===0&&(console.error("THREE.KeyframeTrack: Track is empty.",this),e=!1);let o=null;for(let a=0;a!==r;a++){let l=i[a];if(typeof l=="number"&&isNaN(l)){console.error("THREE.KeyframeTrack: Time is not a valid number.",this,a,l),e=!1;break}if(o!==null&&o>l){console.error("THREE.KeyframeTrack: Out of order keys.",this,a,l,o),e=!1;break}o=l}if(s!==void 0&&Zv(s))for(let a=0,l=s.length;a!==l;++a){let h=s[a];if(isNaN(h)){console.error("THREE.KeyframeTrack: Value is not a valid number.",this,a,h),e=!1;break}}return e}optimize(){let e=this.times.slice(),t=this.values.slice(),i=this.getValueSize(),s=this.getInterpolation()===zl,r=e.length-1,o=1;for(let a=1;a<r;++a){let l=!1,h=e[a],c=e[a+1];if(h!==c&&(a!==1||h!==e[0]))if(s)l=!0;else{let f=a*i,u=f-i,d=f+i;for(let g=0;g!==i;++g){let _=t[f+g];if(_!==t[u+g]||_!==t[d+g]){l=!0;break}}}if(l){if(a!==o){e[o]=e[a];let f=a*i,u=o*i;for(let d=0;d!==i;++d)t[u+d]=t[f+d]}++o}}if(r>0){e[o]=e[r];for(let a=r*i,l=o*i,h=0;h!==i;++h)t[l+h]=t[a+h];++o}return o!==e.length?(this.times=e.slice(0,o),this.values=t.slice(0,o*i)):(this.times=e,this.values=t),this}clone(){let e=this.times.slice(),t=this.values.slice(),i=this.constructor,s=new i(this.name,e,t);return s.createInterpolant=this.createInterpolant,s}};qn.prototype.TimeBufferType=Float32Array;qn.prototype.ValueBufferType=Float32Array;qn.prototype.DefaultInterpolation=da;var ps=class extends qn{};ps.prototype.ValueTypeName="bool";ps.prototype.ValueBufferType=Array;ps.prototype.DefaultInterpolation=fa;ps.prototype.InterpolantFactoryMethodLinear=void 0;ps.prototype.InterpolantFactoryMethodSmooth=void 0;var Zc=class extends qn{};Zc.prototype.ValueTypeName="color";var Jc=class extends qn{};Jc.prototype.ValueTypeName="number";var $c=class extends hr{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=(i-t)/(s-t),h=e*a;for(let c=h+a;h!==c;h+=4)dn.slerpFlat(r,0,o,h-a,o,h,l);return r}},eo=class extends qn{InterpolantFactoryMethodLinear(e){return new $c(this.times,this.values,this.getValueSize(),e)}};eo.prototype.ValueTypeName="quaternion";eo.prototype.DefaultInterpolation=da;eo.prototype.InterpolantFactoryMethodSmooth=void 0;var ms=class extends qn{};ms.prototype.ValueTypeName="string";ms.prototype.ValueBufferType=Array;ms.prototype.DefaultInterpolation=fa;ms.prototype.InterpolantFactoryMethodLinear=void 0;ms.prototype.InterpolantFactoryMethodSmooth=void 0;var Kc=class extends qn{};Kc.prototype.ValueTypeName="vector";var jc=class{constructor(e,t,i){let s=this,r=!1,o=0,a=0,l,h=[];this.onStart=void 0,this.onLoad=e,this.onProgress=t,this.onError=i,this.itemStart=function(c){a++,r===!1&&s.onStart!==void 0&&s.onStart(c,o,a),r=!0},this.itemEnd=function(c){o++,s.onProgress!==void 0&&s.onProgress(c,o,a),o===a&&(r=!1,s.onLoad!==void 0&&s.onLoad())},this.itemError=function(c){s.onError!==void 0&&s.onError(c)},this.resolveURL=function(c){return l?l(c):c},this.setURLModifier=function(c){return l=c,this},this.addHandler=function(c,f){return h.push(c,f),this},this.removeHandler=function(c){let f=h.indexOf(c);return f!==-1&&h.splice(f,2),this},this.getHandler=function(c){for(let f=0,u=h.length;f<u;f+=2){let d=h[f],g=h[f+1];if(d.global&&(d.lastIndex=0),d.test(c))return g}return null}}},Jv=new jc,Qc=class{constructor(e){this.manager=e!==void 0?e:Jv,this.crossOrigin="anonymous",this.withCredentials=!1,this.path="",this.resourcePath="",this.requestHeader={}}load(){}loadAsync(e,t){let i=this;return new Promise(function(s,r){i.load(e,s,t,r)})}parse(){}setCrossOrigin(e){return this.crossOrigin=e,this}setWithCredentials(e){return this.withCredentials=e,this}setPath(e){return this.path=e,this}setResourcePath(e){return this.resourcePath=e,this}setRequestHeader(e){return this.requestHeader=e,this}};Qc.DEFAULT_MATERIAL_NAME="__DEFAULT";var to=class extends Yt{constructor(e,t=1){super(),this.isLight=!0,this.type="Light",this.color=new ve(e),this.intensity=t}dispose(){}copy(e,t){return super.copy(e,t),this.color.copy(e.color),this.intensity=e.intensity,this}toJSON(e){let t=super.toJSON(e);return t.object.color=this.color.getHex(),t.object.intensity=this.intensity,this.groundColor!==void 0&&(t.object.groundColor=this.groundColor.getHex()),this.distance!==void 0&&(t.object.distance=this.distance),this.angle!==void 0&&(t.object.angle=this.angle),this.decay!==void 0&&(t.object.decay=this.decay),this.penumbra!==void 0&&(t.object.penumbra=this.penumbra),this.shadow!==void 0&&(t.object.shadow=this.shadow.toJSON()),t}},ka=class extends to{constructor(e,t,i){super(e,i),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy(Yt.DEFAULT_UP),this.updateMatrix(),this.groundColor=new ve(t)}copy(e,t){return super.copy(e,t),this.groundColor.copy(e.groundColor),this}},fc=new xt,zf=new M,Bf=new M,Ha=class{constructor(e){this.camera=e,this.bias=0,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new Y(512,512),this.map=null,this.mapPass=null,this.matrix=new xt,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new Xr,this._frameExtents=new Y(1,1),this._viewportCount=1,this._viewports=[new Et(0,0,1,1)]}getViewportCount(){return this._viewportCount}getFrustum(){return this._frustum}updateMatrices(e){let t=this.camera,i=this.matrix;zf.setFromMatrixPosition(e.matrixWorld),t.position.copy(zf),Bf.setFromMatrixPosition(e.target.matrixWorld),t.lookAt(Bf),t.updateMatrixWorld(),fc.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),this._frustum.setFromProjectionMatrix(fc),i.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),i.multiply(fc)}getViewport(e){return this._viewports[e]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(e){return this.camera=e.camera.clone(),this.bias=e.bias,this.radius=e.radius,this.mapSize.copy(e.mapSize),this}clone(){return new this.constructor().copy(this)}toJSON(){let e={};return this.bias!==0&&(e.bias=this.bias),this.normalBias!==0&&(e.normalBias=this.normalBias),this.radius!==1&&(e.radius=this.radius),(this.mapSize.x!==512||this.mapSize.y!==512)&&(e.mapSize=this.mapSize.toArray()),e.camera=this.camera.toJSON(!1).object,delete e.camera.matrix,e}};var kf=new xt,Ur=new M,dc=new M,eh=class extends Ha{constructor(){super(new jt(90,1,.5,500)),this.isPointLightShadow=!0,this._frameExtents=new Y(4,2),this._viewportCount=6,this._viewports=[new Et(2,1,1,1),new Et(0,1,1,1),new Et(3,1,1,1),new Et(1,1,1,1),new Et(3,0,1,1),new Et(1,0,1,1)],this._cubeDirections=[new M(1,0,0),new M(-1,0,0),new M(0,0,1),new M(0,0,-1),new M(0,1,0),new M(0,-1,0)],this._cubeUps=[new M(0,1,0),new M(0,1,0),new M(0,1,0),new M(0,1,0),new M(0,0,1),new M(0,0,-1)]}updateMatrices(e,t=0){let i=this.camera,s=this.matrix,r=e.distance||i.far;r!==i.far&&(i.far=r,i.updateProjectionMatrix()),Ur.setFromMatrixPosition(e.matrixWorld),i.position.copy(Ur),dc.copy(i.position),dc.add(this._cubeDirections[t]),i.up.copy(this._cubeUps[t]),i.lookAt(dc),i.updateMatrixWorld(),s.makeTranslation(-Ur.x,-Ur.y,-Ur.z),kf.multiplyMatrices(i.projectionMatrix,i.matrixWorldInverse),this._frustum.setFromProjectionMatrix(kf)}},gs=class extends to{constructor(e,t,i=0,s=2){super(e,t),this.isPointLight=!0,this.type="PointLight",this.distance=i,this.decay=s,this.shadow=new eh}get power(){return this.intensity*4*Math.PI}set power(e){this.intensity=e/(4*Math.PI)}dispose(){this.shadow.dispose()}copy(e,t){return super.copy(e,t),this.distance=e.distance,this.decay=e.decay,this.shadow=e.shadow.clone(),this}},th=class extends Ha{constructor(){super(new ir(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}},ur=class extends to{constructor(e,t){super(e,t),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy(Yt.DEFAULT_UP),this.updateMatrix(),this.target=new Yt,this.shadow=new th}dispose(){this.shadow.dispose()}copy(e){return super.copy(e),this.target=e.target.clone(),this.shadow=e.shadow.clone(),this}};var Va=class{constructor(e=!0){this.autoStart=e,this.startTime=0,this.oldTime=0,this.elapsedTime=0,this.running=!1}start(){this.startTime=Hf(),this.oldTime=this.startTime,this.elapsedTime=0,this.running=!0}stop(){this.getElapsedTime(),this.running=!1,this.autoStart=!1}getElapsedTime(){return this.getDelta(),this.elapsedTime}getDelta(){let e=0;if(this.autoStart&&!this.running)return this.start(),0;if(this.running){let t=Hf();e=(t-this.oldTime)/1e3,this.oldTime=t,this.elapsedTime+=e}return e}};function Hf(){return(typeof performance>"u"?Date:performance).now()}var mh="\\[\\]\\.:\\/",$v=new RegExp("["+mh+"]","g"),gh="[^"+mh+"]",Kv="[^"+mh.replace("\\.","")+"]",jv=/((?:WC+[\/:])*)/.source.replace("WC",gh),Qv=/(WCOD+)?/.source.replace("WCOD",Kv),ex=/(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC",gh),tx=/\.(WC+)(?:\[(.+)\])?/.source.replace("WC",gh),nx=new RegExp("^"+jv+Qv+ex+tx+"$"),ix=["material","materials","bones","map"],nh=class{constructor(e,t,i){let s=i||bt.parseTrackName(t);this._targetGroup=e,this._bindings=e.subscribe_(t,s)}getValue(e,t){this.bind();let i=this._targetGroup.nCachedObjects_,s=this._bindings[i];s!==void 0&&s.getValue(e,t)}setValue(e,t){let i=this._bindings;for(let s=this._targetGroup.nCachedObjects_,r=i.length;s!==r;++s)i[s].setValue(e,t)}bind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].bind()}unbind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].unbind()}},bt=class n{constructor(e,t,i){this.path=t,this.parsedPath=i||n.parseTrackName(t),this.node=n.findNode(e,this.parsedPath.nodeName),this.rootNode=e,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(e,t,i){return e&&e.isAnimationObjectGroup?new n.Composite(e,t,i):new n(e,t,i)}static sanitizeNodeName(e){return e.replace(/\s/g,"_").replace($v,"")}static parseTrackName(e){let t=nx.exec(e);if(t===null)throw new Error("PropertyBinding: Cannot parse trackName: "+e);let i={nodeName:t[2],objectName:t[3],objectIndex:t[4],propertyName:t[5],propertyIndex:t[6]},s=i.nodeName&&i.nodeName.lastIndexOf(".");if(s!==void 0&&s!==-1){let r=i.nodeName.substring(s+1);ix.indexOf(r)!==-1&&(i.nodeName=i.nodeName.substring(0,s),i.objectName=r)}if(i.propertyName===null||i.propertyName.length===0)throw new Error("PropertyBinding: can not parse propertyName from trackName: "+e);return i}static findNode(e,t){if(t===void 0||t===""||t==="."||t===-1||t===e.name||t===e.uuid)return e;if(e.skeleton){let i=e.skeleton.getBoneByName(t);if(i!==void 0)return i}if(e.children){let i=function(r){for(let o=0;o<r.length;o++){let a=r[o];if(a.name===t||a.uuid===t)return a;let l=i(a.children);if(l)return l}return null},s=i(e.children);if(s)return s}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(e,t){e[t]=this.targetObject[this.propertyName]}_getValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)e[t++]=i[s]}_getValue_arrayElement(e,t){e[t]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(e,t){this.resolvedProperty.toArray(e,t)}_setValue_direct(e,t){this.targetObject[this.propertyName]=e[t]}_setValue_direct_setNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++]}_setValue_array_setNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(e,t){this.resolvedProperty[this.propertyIndex]=e[t]}_setValue_arrayElement_setNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(e,t){this.resolvedProperty.fromArray(e,t)}_setValue_fromArray_setNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(e,t){this.bind(),this.getValue(e,t)}_setValue_unbound(e,t){this.bind(),this.setValue(e,t)}bind(){let e=this.node,t=this.parsedPath,i=t.objectName,s=t.propertyName,r=t.propertyIndex;if(e||(e=n.findNode(this.rootNode,t.nodeName),this.node=e),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!e){console.warn("THREE.PropertyBinding: No target node found for track: "+this.path+".");return}if(i){let h=t.objectIndex;switch(i){case"materials":if(!e.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.materials){console.error("THREE.PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.",this);return}e=e.material.materials;break;case"bones":if(!e.skeleton){console.error("THREE.PropertyBinding: Can not bind to bones as node does not have a skeleton.",this);return}e=e.skeleton.bones;for(let c=0;c<e.length;c++)if(e[c].name===h){h=c;break}break;case"map":if("map"in e){e=e.map;break}if(!e.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.map){console.error("THREE.PropertyBinding: Can not bind to material.map as node.material does not have a map.",this);return}e=e.material.map;break;default:if(e[i]===void 0){console.error("THREE.PropertyBinding: Can not bind to objectName of node undefined.",this);return}e=e[i]}if(h!==void 0){if(e[h]===void 0){console.error("THREE.PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.",this,e);return}e=e[h]}}let o=e[s];if(o===void 0){let h=t.nodeName;console.error("THREE.PropertyBinding: Trying to update property for track: "+h+"."+s+" but it wasn't found.",e);return}let a=this.Versioning.None;this.targetObject=e,e.needsUpdate!==void 0?a=this.Versioning.NeedsUpdate:e.matrixWorldNeedsUpdate!==void 0&&(a=this.Versioning.MatrixWorldNeedsUpdate);let l=this.BindingType.Direct;if(r!==void 0){if(s==="morphTargetInfluences"){if(!e.geometry){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.",this);return}if(!e.geometry.morphAttributes){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.",this);return}e.morphTargetDictionary[r]!==void 0&&(r=e.morphTargetDictionary[r])}l=this.BindingType.ArrayElement,this.resolvedProperty=o,this.propertyIndex=r}else o.fromArray!==void 0&&o.toArray!==void 0?(l=this.BindingType.HasFromToArray,this.resolvedProperty=o):Array.isArray(o)?(l=this.BindingType.EntireArray,this.resolvedProperty=o):this.propertyName=s;this.getValue=this.GetterByBindingType[l],this.setValue=this.SetterByBindingTypeAndVersioning[l][a]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};bt.Composite=nh;bt.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3};bt.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2};bt.prototype.GetterByBindingType=[bt.prototype._getValue_direct,bt.prototype._getValue_array,bt.prototype._getValue_arrayElement,bt.prototype._getValue_toArray];bt.prototype.SetterByBindingTypeAndVersioning=[[bt.prototype._setValue_direct,bt.prototype._setValue_direct_setNeedsUpdate,bt.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[bt.prototype._setValue_array,bt.prototype._setValue_array_setNeedsUpdate,bt.prototype._setValue_array_setMatrixWorldNeedsUpdate],[bt.prototype._setValue_arrayElement,bt.prototype._setValue_arrayElement_setNeedsUpdate,bt.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[bt.prototype._setValue_fromArray,bt.prototype._setValue_fromArray_setNeedsUpdate,bt.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var n1=new Float32Array(1);var Ga=class{constructor(e,t,i=0,s=1/0){this.ray=new us(e,t),this.near=i,this.far=s,this.camera=null,this.layers=new Wr,this.params={Mesh:{},Line:{threshold:1},LOD:{},Points:{threshold:1},Sprite:{}}}set(e,t){this.ray.set(e,t)}setFromCamera(e,t){t.isPerspectiveCamera?(this.ray.origin.setFromMatrixPosition(t.matrixWorld),this.ray.direction.set(e.x,e.y,.5).unproject(t).sub(this.ray.origin).normalize(),this.camera=t):t.isOrthographicCamera?(this.ray.origin.set(e.x,e.y,(t.near+t.far)/(t.near-t.far)).unproject(t),this.ray.direction.set(0,0,-1).transformDirection(t.matrixWorld),this.camera=t):console.error("THREE.Raycaster: Unsupported camera type: "+t.type)}intersectObject(e,t=!0,i=[]){return ih(e,this,i,t),i.sort(Vf),i}intersectObjects(e,t=!0,i=[]){for(let s=0,r=e.length;s<r;s++)ih(e[s],this,i,t);return i.sort(Vf),i}};function Vf(n,e){return n.distance-e.distance}function ih(n,e,t,i){if(n.layers.test(e.layers)&&n.raycast(e,t),i===!0){let s=n.children;for(let r=0,o=s.length;r<o;r++)ih(s[r],e,t,!0)}}var Yn=class{constructor(e=1,t=0,i=0){return this.radius=e,this.phi=t,this.theta=i,this}set(e,t,i){return this.radius=e,this.phi=t,this.theta=i,this}copy(e){return this.radius=e.radius,this.phi=e.phi,this.theta=e.theta,this}makeSafe(){return this.phi=Math.max(1e-6,Math.min(Math.PI-1e-6,this.phi)),this}setFromVector3(e){return this.setFromCartesianCoords(e.x,e.y,e.z)}setFromCartesianCoords(e,t,i){return this.radius=Math.sqrt(e*e+t*t+i*i),this.radius===0?(this.theta=0,this.phi=0):(this.theta=Math.atan2(e,i),this.phi=Math.acos(Dt(t/this.radius,-1,1))),this}clone(){return new this.constructor().copy(this)}};typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:sh}}));typeof window<"u"&&(window.__THREE__?console.warn("WARNING: Multiple instances of Three.js being imported."):window.__THREE__=sh);var md={type:"change"},_h={type:"start"},gd={type:"end"},Ja=new us,_d=new bn,rx=Math.cos(70*qa.DEG2RAD),$a=class extends ti{constructor(e,t){super(),this.object=e,this.domElement=t,this.domElement.style.touchAction="none",this.enabled=!0,this.target=new M,this.cursor=new M,this.minDistance=0,this.maxDistance=1/0,this.minZoom=0,this.maxZoom=1/0,this.minTargetRadius=0,this.maxTargetRadius=1/0,this.minPolarAngle=0,this.maxPolarAngle=Math.PI,this.minAzimuthAngle=-1/0,this.maxAzimuthAngle=1/0,this.enableDamping=!1,this.dampingFactor=.05,this.enableZoom=!0,this.zoomSpeed=1,this.enableRotate=!0,this.rotateSpeed=1,this.enablePan=!0,this.panSpeed=1,this.screenSpacePanning=!0,this.keyPanSpeed=7,this.zoomToCursor=!1,this.autoRotate=!1,this.autoRotateSpeed=2,this.keys={LEFT:"ArrowLeft",UP:"ArrowUp",RIGHT:"ArrowRight",BOTTOM:"ArrowDown"},this.mouseButtons={LEFT:_s.ROTATE,MIDDLE:_s.DOLLY,RIGHT:_s.PAN},this.touches={ONE:ys.ROTATE,TWO:ys.DOLLY_PAN},this.target0=this.target.clone(),this.position0=this.object.position.clone(),this.zoom0=this.object.zoom,this._domElementKeyEvents=null,this.getPolarAngle=function(){return a.phi},this.getAzimuthalAngle=function(){return a.theta},this.getDistance=function(){return this.object.position.distanceTo(this.target)},this.listenToKeyEvents=function(I){I.addEventListener("keydown",ee),this._domElementKeyEvents=I},this.stopListenToKeyEvents=function(){this._domElementKeyEvents.removeEventListener("keydown",ee),this._domElementKeyEvents=null},this.saveState=function(){i.target0.copy(i.target),i.position0.copy(i.object.position),i.zoom0=i.object.zoom},this.reset=function(){i.target.copy(i.target0),i.object.position.copy(i.position0),i.object.zoom=i.zoom0,i.object.updateProjectionMatrix(),i.dispatchEvent(md),i.update(),r=s.NONE},this.update=function(){let I=new M,se=new dn().setFromUnitVectors(e.up,new M(0,1,0)),ye=se.clone().invert(),fe=new M,De=new dn,tt=new M,at=2*Math.PI;return function(_e=null){let O=i.object.position;I.copy(O).sub(i.target),I.applyQuaternion(se),a.setFromVector3(I),i.autoRotate&&r===s.NONE&&L(v(_e)),i.enableDamping?(a.theta+=l.theta*i.dampingFactor,a.phi+=l.phi*i.dampingFactor):(a.theta+=l.theta,a.phi+=l.phi);let me=i.minAzimuthAngle,ge=i.maxAzimuthAngle;isFinite(me)&&isFinite(ge)&&(me<-Math.PI?me+=at:me>Math.PI&&(me-=at),ge<-Math.PI?ge+=at:ge>Math.PI&&(ge-=at),me<=ge?a.theta=Math.max(me,Math.min(ge,a.theta)):a.theta=a.theta>(me+ge)/2?Math.max(me,a.theta):Math.min(ge,a.theta)),a.phi=Math.max(i.minPolarAngle,Math.min(i.maxPolarAngle,a.phi)),a.makeSafe(),i.enableDamping===!0?i.target.addScaledVector(c,i.dampingFactor):i.target.add(c),i.target.sub(i.cursor),i.target.clampLength(i.minTargetRadius,i.maxTargetRadius),i.target.add(i.cursor),i.zoomToCursor&&A||i.object.isOrthographicCamera?a.radius=Z(a.radius):a.radius=Z(a.radius*h),I.setFromSpherical(a),I.applyQuaternion(ye),O.copy(i.target).add(I),i.object.lookAt(i.target),i.enableDamping===!0?(l.theta*=1-i.dampingFactor,l.phi*=1-i.dampingFactor,c.multiplyScalar(1-i.dampingFactor)):(l.set(0,0,0),c.set(0,0,0));let Be=!1;if(i.zoomToCursor&&A){let Ue=null;if(i.object.isPerspectiveCamera){let ct=I.length();Ue=Z(ct*h);let ht=ct-Ue;i.object.position.addScaledVector(S,ht),i.object.updateMatrixWorld()}else if(i.object.isOrthographicCamera){let ct=new M(P.x,P.y,0);ct.unproject(i.object),i.object.zoom=Math.max(i.minZoom,Math.min(i.maxZoom,i.object.zoom/h)),i.object.updateProjectionMatrix(),Be=!0;let ht=new M(P.x,P.y,0);ht.unproject(i.object),i.object.position.sub(ht).add(ct),i.object.updateMatrixWorld(),Ue=I.length()}else console.warn("WARNING: OrbitControls.js encountered an unknown camera type - zoom to cursor disabled."),i.zoomToCursor=!1;Ue!==null&&(this.screenSpacePanning?i.target.set(0,0,-1).transformDirection(i.object.matrix).multiplyScalar(Ue).add(i.object.position):(Ja.origin.copy(i.object.position),Ja.direction.set(0,0,-1).transformDirection(i.object.matrix),Math.abs(i.object.up.dot(Ja.direction))<rx?e.lookAt(i.target):(_d.setFromNormalAndCoplanarPoint(i.object.up,i.target),Ja.intersectPlane(_d,i.target))))}else i.object.isOrthographicCamera&&(i.object.zoom=Math.max(i.minZoom,Math.min(i.maxZoom,i.object.zoom/h)),i.object.updateProjectionMatrix(),Be=!0);return h=1,A=!1,Be||fe.distanceToSquared(i.object.position)>o||8*(1-De.dot(i.object.quaternion))>o||tt.distanceToSquared(i.target)>0?(i.dispatchEvent(md),fe.copy(i.object.position),De.copy(i.object.quaternion),tt.copy(i.target),!0):!1}}(),this.dispose=function(){i.domElement.removeEventListener("contextmenu",Te),i.domElement.removeEventListener("pointerdown",Se),i.domElement.removeEventListener("pointercancel",E),i.domElement.removeEventListener("wheel",ne),i.domElement.removeEventListener("pointermove",T),i.domElement.removeEventListener("pointerup",E),i._domElementKeyEvents!==null&&(i._domElementKeyEvents.removeEventListener("keydown",ee),i._domElementKeyEvents=null)};let i=this,s={NONE:-1,ROTATE:0,DOLLY:1,PAN:2,TOUCH_ROTATE:3,TOUCH_PAN:4,TOUCH_DOLLY_PAN:5,TOUCH_DOLLY_ROTATE:6},r=s.NONE,o=1e-6,a=new Yn,l=new Yn,h=1,c=new M,f=new Y,u=new Y,d=new Y,g=new Y,_=new Y,m=new Y,p=new Y,x=new Y,y=new Y,S=new M,P=new Y,A=!1,R=[],D={};function v(I){return I!==null?2*Math.PI/60*i.autoRotateSpeed*I:2*Math.PI/60/60*i.autoRotateSpeed}function b(I){let se=Math.abs(I)/(100*(window.devicePixelRatio|0));return Math.pow(.95,i.zoomSpeed*se)}function L(I){l.theta-=I}function z(I){l.phi-=I}let J=function(){let I=new M;return function(ye,fe){I.setFromMatrixColumn(fe,0),I.multiplyScalar(-ye),c.add(I)}}(),N=function(){let I=new M;return function(ye,fe){i.screenSpacePanning===!0?I.setFromMatrixColumn(fe,1):(I.setFromMatrixColumn(fe,0),I.crossVectors(i.object.up,I)),I.multiplyScalar(ye),c.add(I)}}(),B=function(){let I=new M;return function(ye,fe){let De=i.domElement;if(i.object.isPerspectiveCamera){let tt=i.object.position;I.copy(tt).sub(i.target);let at=I.length();at*=Math.tan(i.object.fov/2*Math.PI/180),J(2*ye*at/De.clientHeight,i.object.matrix),N(2*fe*at/De.clientHeight,i.object.matrix)}else i.object.isOrthographicCamera?(J(ye*(i.object.right-i.object.left)/i.object.zoom/De.clientWidth,i.object.matrix),N(fe*(i.object.top-i.object.bottom)/i.object.zoom/De.clientHeight,i.object.matrix)):(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - pan disabled."),i.enablePan=!1)}}();function W(I){i.object.isPerspectiveCamera||i.object.isOrthographicCamera?h/=I:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),i.enableZoom=!1)}function Q(I){i.object.isPerspectiveCamera||i.object.isOrthographicCamera?h*=I:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),i.enableZoom=!1)}function j(I,se){if(!i.zoomToCursor)return;A=!0;let ye=i.domElement.getBoundingClientRect(),fe=I-ye.left,De=se-ye.top,tt=ye.width,at=ye.height;P.x=fe/tt*2-1,P.y=-(De/at)*2+1,S.set(P.x,P.y,1).unproject(i.object).sub(i.object.position).normalize()}function Z(I){return Math.max(i.minDistance,Math.min(i.maxDistance,I))}function re(I){f.set(I.clientX,I.clientY)}function ae(I){j(I.clientX,I.clientX),p.set(I.clientX,I.clientY)}function be(I){g.set(I.clientX,I.clientY)}function q(I){u.set(I.clientX,I.clientY),d.subVectors(u,f).multiplyScalar(i.rotateSpeed);let se=i.domElement;L(2*Math.PI*d.x/se.clientHeight),z(2*Math.PI*d.y/se.clientHeight),f.copy(u),i.update()}function oe(I){x.set(I.clientX,I.clientY),y.subVectors(x,p),y.y>0?W(b(y.y)):y.y<0&&Q(b(y.y)),p.copy(x),i.update()}function Ee(I){_.set(I.clientX,I.clientY),m.subVectors(_,g).multiplyScalar(i.panSpeed),B(m.x,m.y),g.copy(_),i.update()}function Ie(I){j(I.clientX,I.clientY),I.deltaY<0?Q(b(I.deltaY)):I.deltaY>0&&W(b(I.deltaY)),i.update()}function Ae(I){let se=!1;switch(I.code){case i.keys.UP:I.ctrlKey||I.metaKey||I.shiftKey?z(2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):B(0,i.keyPanSpeed),se=!0;break;case i.keys.BOTTOM:I.ctrlKey||I.metaKey||I.shiftKey?z(-2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):B(0,-i.keyPanSpeed),se=!0;break;case i.keys.LEFT:I.ctrlKey||I.metaKey||I.shiftKey?L(2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):B(i.keyPanSpeed,0),se=!0;break;case i.keys.RIGHT:I.ctrlKey||I.metaKey||I.shiftKey?L(-2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):B(-i.keyPanSpeed,0),se=!0;break}se&&(I.preventDefault(),i.update())}function ke(I){if(R.length===1)f.set(I.pageX,I.pageY);else{let se=et(I),ye=.5*(I.pageX+se.x),fe=.5*(I.pageY+se.y);f.set(ye,fe)}}function Ge(I){if(R.length===1)g.set(I.pageX,I.pageY);else{let se=et(I),ye=.5*(I.pageX+se.x),fe=.5*(I.pageY+se.y);g.set(ye,fe)}}function Pe(I){let se=et(I),ye=I.pageX-se.x,fe=I.pageY-se.y,De=Math.sqrt(ye*ye+fe*fe);p.set(0,De)}function We(I){i.enableZoom&&Pe(I),i.enablePan&&Ge(I)}function U(I){i.enableZoom&&Pe(I),i.enableRotate&&ke(I)}function pe(I){if(R.length==1)u.set(I.pageX,I.pageY);else{let ye=et(I),fe=.5*(I.pageX+ye.x),De=.5*(I.pageY+ye.y);u.set(fe,De)}d.subVectors(u,f).multiplyScalar(i.rotateSpeed);let se=i.domElement;L(2*Math.PI*d.x/se.clientHeight),z(2*Math.PI*d.y/se.clientHeight),f.copy(u)}function $(I){if(R.length===1)_.set(I.pageX,I.pageY);else{let se=et(I),ye=.5*(I.pageX+se.x),fe=.5*(I.pageY+se.y);_.set(ye,fe)}m.subVectors(_,g).multiplyScalar(i.panSpeed),B(m.x,m.y),g.copy(_)}function ue(I){let se=et(I),ye=I.pageX-se.x,fe=I.pageY-se.y,De=Math.sqrt(ye*ye+fe*fe);x.set(0,De),y.set(0,Math.pow(x.y/p.y,i.zoomSpeed)),W(y.y),p.copy(x);let tt=(I.pageX+se.x)*.5,at=(I.pageY+se.y)*.5;j(tt,at)}function K(I){i.enableZoom&&ue(I),i.enablePan&&$(I)}function Le(I){i.enableZoom&&ue(I),i.enableRotate&&pe(I)}function Se(I){i.enabled!==!1&&(R.length===0&&(i.domElement.setPointerCapture(I.pointerId),i.domElement.addEventListener("pointermove",T),i.domElement.addEventListener("pointerup",E)),ze(I),I.pointerType==="touch"?Ce(I):H(I))}function T(I){i.enabled!==!1&&(I.pointerType==="touch"?Me(I):le(I))}function E(I){qe(I),R.length===0&&(i.domElement.releasePointerCapture(I.pointerId),i.domElement.removeEventListener("pointermove",T),i.domElement.removeEventListener("pointerup",E)),i.dispatchEvent(gd),r=s.NONE}function H(I){let se;switch(I.button){case 0:se=i.mouseButtons.LEFT;break;case 1:se=i.mouseButtons.MIDDLE;break;case 2:se=i.mouseButtons.RIGHT;break;default:se=-1}switch(se){case _s.DOLLY:if(i.enableZoom===!1)return;ae(I),r=s.DOLLY;break;case _s.ROTATE:if(I.ctrlKey||I.metaKey||I.shiftKey){if(i.enablePan===!1)return;be(I),r=s.PAN}else{if(i.enableRotate===!1)return;re(I),r=s.ROTATE}break;case _s.PAN:if(I.ctrlKey||I.metaKey||I.shiftKey){if(i.enableRotate===!1)return;re(I),r=s.ROTATE}else{if(i.enablePan===!1)return;be(I),r=s.PAN}break;default:r=s.NONE}r!==s.NONE&&i.dispatchEvent(_h)}function le(I){switch(r){case s.ROTATE:if(i.enableRotate===!1)return;q(I);break;case s.DOLLY:if(i.enableZoom===!1)return;oe(I);break;case s.PAN:if(i.enablePan===!1)return;Ee(I);break}}function ne(I){i.enabled===!1||i.enableZoom===!1||r!==s.NONE||(I.preventDefault(),i.dispatchEvent(_h),Ie(I),i.dispatchEvent(gd))}function ee(I){i.enabled===!1||i.enablePan===!1||Ae(I)}function Ce(I){switch(ie(I),R.length){case 1:switch(i.touches.ONE){case ys.ROTATE:if(i.enableRotate===!1)return;ke(I),r=s.TOUCH_ROTATE;break;case ys.PAN:if(i.enablePan===!1)return;Ge(I),r=s.TOUCH_PAN;break;default:r=s.NONE}break;case 2:switch(i.touches.TWO){case ys.DOLLY_PAN:if(i.enableZoom===!1&&i.enablePan===!1)return;We(I),r=s.TOUCH_DOLLY_PAN;break;case ys.DOLLY_ROTATE:if(i.enableZoom===!1&&i.enableRotate===!1)return;U(I),r=s.TOUCH_DOLLY_ROTATE;break;default:r=s.NONE}break;default:r=s.NONE}r!==s.NONE&&i.dispatchEvent(_h)}function Me(I){switch(ie(I),r){case s.TOUCH_ROTATE:if(i.enableRotate===!1)return;pe(I),i.update();break;case s.TOUCH_PAN:if(i.enablePan===!1)return;$(I),i.update();break;case s.TOUCH_DOLLY_PAN:if(i.enableZoom===!1&&i.enablePan===!1)return;K(I),i.update();break;case s.TOUCH_DOLLY_ROTATE:if(i.enableZoom===!1&&i.enableRotate===!1)return;Le(I),i.update();break;default:r=s.NONE}}function Te(I){i.enabled!==!1&&I.preventDefault()}function ze(I){R.push(I.pointerId)}function qe(I){delete D[I.pointerId];for(let se=0;se<R.length;se++)if(R[se]==I.pointerId){R.splice(se,1);return}}function ie(I){let se=D[I.pointerId];se===void 0&&(se=new Y,D[I.pointerId]=se),se.set(I.pageX,I.pageY)}function et(I){let se=I.pointerId===R[0]?R[1]:R[0];return D[se]}i.domElement.addEventListener("contextmenu",Te),i.domElement.addEventListener("pointerdown",Se),i.domElement.addEventListener("pointercancel",E),i.domElement.addEventListener("wheel",ne,{passive:!1}),this.update()}};var io=new M;function Un(n,e,t,i,s,r){let o=2*Math.PI*s/4,a=Math.max(r-2*s,0),l=Math.PI/4;io.copy(e),io[i]=0,io.normalize();let h=.5*o/(o+a),c=1-io.angleTo(n)/l;return Math.sign(io[t])===1?c*h:a/(o+a)+h+h*(1-c)}var ot=class extends Xn{constructor(e=1,t=1,i=1,s=2,r=.1){if(s=s*2+1,r=Math.min(e/2,t/2,i/2,r),super(1,1,1,s,s,s),s===1)return;let o=this.toNonIndexed();this.index=null,this.attributes.position=o.attributes.position,this.attributes.normal=o.attributes.normal,this.attributes.uv=o.attributes.uv;let a=new M,l=new M,h=new M(e,t,i).divideScalar(2).subScalar(r),c=this.attributes.position.array,f=this.attributes.normal.array,u=this.attributes.uv.array,d=c.length/6,g=new M,_=.5/s;for(let m=0,p=0;m<c.length;m+=3,p+=2)switch(a.fromArray(c,m),l.copy(a),l.x-=Math.sign(l.x)*_,l.y-=Math.sign(l.y)*_,l.z-=Math.sign(l.z)*_,l.normalize(),c[m+0]=h.x*Math.sign(a.x)+l.x*r,c[m+1]=h.y*Math.sign(a.y)+l.y*r,c[m+2]=h.z*Math.sign(a.z)+l.z*r,f[m+0]=l.x,f[m+1]=l.y,f[m+2]=l.z,Math.floor(m/d)){case 0:g.set(1,0,0),u[p+0]=Un(g,l,"z","y",r,i),u[p+1]=1-Un(g,l,"y","z",r,t);break;case 1:g.set(-1,0,0),u[p+0]=1-Un(g,l,"z","y",r,i),u[p+1]=1-Un(g,l,"y","z",r,t);break;case 2:g.set(0,1,0),u[p+0]=1-Un(g,l,"x","z",r,e),u[p+1]=Un(g,l,"z","x",r,i);break;case 3:g.set(0,-1,0),u[p+0]=1-Un(g,l,"x","z",r,e),u[p+1]=1-Un(g,l,"z","x",r,i);break;case 4:g.set(0,0,1),u[p+0]=1-Un(g,l,"x","y",r,e),u[p+1]=1-Un(g,l,"y","x",r,t);break;case 5:g.set(0,0,-1),u[p+0]=Un(g,l,"x","y",r,e),u[p+1]=1-Un(g,l,"y","x",r,t);break}}};var Ka=class extends rr{constructor(e=null){super();let t=new Xn;t.deleteAttribute("uv");let i=new si({side:Ot}),s=new si,r=5;e!==null&&e._useLegacyLights===!1&&(r=900);let o=new gs(16777215,r,28,2);o.position.set(.418,16.199,.3),this.add(o);let a=new Qe(t,i);a.position.set(-.757,13.219,.717),a.scale.set(31.713,28.305,28.591),this.add(a);let l=new Qe(t,s);l.position.set(-10.906,2.009,1.846),l.rotation.set(0,-.195,0),l.scale.set(2.328,7.905,4.651),this.add(l);let h=new Qe(t,s);h.position.set(-5.607,-.754,-.758),h.rotation.set(0,.994,0),h.scale.set(1.97,1.534,3.955),this.add(h);let c=new Qe(t,s);c.position.set(6.167,.857,7.803),c.rotation.set(0,.561,0),c.scale.set(3.927,6.285,3.687),this.add(c);let f=new Qe(t,s);f.position.set(-2.017,.018,6.124),f.rotation.set(0,.333,0),f.scale.set(2.002,4.566,2.064),this.add(f);let u=new Qe(t,s);u.position.set(2.291,-.756,-2.621),u.rotation.set(0,-.286,0),u.scale.set(1.546,1.552,1.496),this.add(u);let d=new Qe(t,s);d.position.set(-2.193,-.369,-5.547),d.rotation.set(0,.516,0),d.scale.set(3.875,3.487,2.986),this.add(d);let g=new Qe(t,dr(50));g.position.set(-16.116,14.37,8.208),g.scale.set(.1,2.428,2.739),this.add(g);let _=new Qe(t,dr(50));_.position.set(-16.109,18.021,-8.207),_.scale.set(.1,2.425,2.751),this.add(_);let m=new Qe(t,dr(17));m.position.set(14.904,12.198,-1.832),m.scale.set(.15,4.265,6.331),this.add(m);let p=new Qe(t,dr(43));p.position.set(-.462,8.89,14.52),p.scale.set(4.38,5.441,.088),this.add(p);let x=new Qe(t,dr(20));x.position.set(3.235,11.486,-12.541),x.scale.set(2.5,2,.1),this.add(x);let y=new Qe(t,dr(100));y.position.set(0,20,0),y.scale.set(1,.1,1),this.add(y)}dispose(){let e=new Set;this.traverse(t=>{t.isMesh&&(e.add(t.geometry),e.add(t.material))});for(let t of e)t.dispose()}};function dr(n){let e=new Gt;return e.color.setScalar(n),e}var ja={name:"CopyShader",uniforms:{tDiffuse:{value:null},opacity:{value:1}},vertexShader:`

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


		}`};var Sn=class{constructor(){this.isPass=!0,this.enabled=!0,this.needsSwap=!0,this.clear=!1,this.renderToScreen=!1}setSize(){}render(){console.error("THREE.Pass: .render() must be implemented in derived pass.")}dispose(){}},ox=new ir(-1,1,1,-1,0,1),yh=class extends Mt{constructor(){super(),this.setAttribute("position",new Ze([-1,3,0,-1,-1,0,3,-1,0],3)),this.setAttribute("uv",new Ze([0,2,0,0,2,0],2))}},ax=new yh,Wi=class{constructor(e){this._mesh=new Qe(ax,e)}dispose(){this._mesh.geometry.dispose()}render(e){e.render(this._mesh,ox)}get material(){return this._mesh.material}set material(e){this._mesh.material=e}};var pr=class extends Sn{constructor(e,t){super(),this.textureID=t!==void 0?t:"tDiffuse",e instanceof Ut?(this.uniforms=e.uniforms,this.material=e):e&&(this.uniforms=Gi.clone(e.uniforms),this.material=new Ut({name:e.name!==void 0?e.name:"unspecified",defines:Object.assign({},e.defines),uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader})),this.fsQuad=new Wi(this.material)}render(e,t,i){this.uniforms[this.textureID]&&(this.uniforms[this.textureID].value=i.texture),this.fsQuad.material=this.material,this.renderToScreen?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this.fsQuad.render(e))}dispose(){this.material.dispose(),this.fsQuad.dispose()}};var so=class extends Sn{constructor(e,t){super(),this.scene=e,this.camera=t,this.clear=!0,this.needsSwap=!1,this.inverse=!1}render(e,t,i){let s=e.getContext(),r=e.state;r.buffers.color.setMask(!1),r.buffers.depth.setMask(!1),r.buffers.color.setLocked(!0),r.buffers.depth.setLocked(!0);let o,a;this.inverse?(o=0,a=1):(o=1,a=0),r.buffers.stencil.setTest(!0),r.buffers.stencil.setOp(s.REPLACE,s.REPLACE,s.REPLACE),r.buffers.stencil.setFunc(s.ALWAYS,o,4294967295),r.buffers.stencil.setClear(a),r.buffers.stencil.setLocked(!0),e.setRenderTarget(i),this.clear&&e.clear(),e.render(this.scene,this.camera),e.setRenderTarget(t),this.clear&&e.clear(),e.render(this.scene,this.camera),r.buffers.color.setLocked(!1),r.buffers.depth.setLocked(!1),r.buffers.color.setMask(!0),r.buffers.depth.setMask(!0),r.buffers.stencil.setLocked(!1),r.buffers.stencil.setFunc(s.EQUAL,1,4294967295),r.buffers.stencil.setOp(s.KEEP,s.KEEP,s.KEEP),r.buffers.stencil.setLocked(!0)}},Qa=class extends Sn{constructor(){super(),this.needsSwap=!1}render(e){e.state.buffers.stencil.setLocked(!1),e.state.buffers.stencil.setTest(!1)}};var ro=class{constructor(e,t){if(this.renderer=e,this._pixelRatio=e.getPixelRatio(),t===void 0){let i=e.getSize(new Y);this._width=i.width,this._height=i.height,t=new qt(this._width*this._pixelRatio,this._height*this._pixelRatio,{type:En}),t.texture.name="EffectComposer.rt1"}else this._width=t.width,this._height=t.height;this.renderTarget1=t,this.renderTarget2=t.clone(),this.renderTarget2.texture.name="EffectComposer.rt2",this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2,this.renderToScreen=!0,this.passes=[],this.copyPass=new pr(ja),this.copyPass.material.blending=jn,this.clock=new Va}swapBuffers(){let e=this.readBuffer;this.readBuffer=this.writeBuffer,this.writeBuffer=e}addPass(e){this.passes.push(e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}insertPass(e,t){this.passes.splice(t,0,e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}removePass(e){let t=this.passes.indexOf(e);t!==-1&&this.passes.splice(t,1)}isLastEnabledPass(e){for(let t=e+1;t<this.passes.length;t++)if(this.passes[t].enabled)return!1;return!0}render(e){e===void 0&&(e=this.clock.getDelta());let t=this.renderer.getRenderTarget(),i=!1;for(let s=0,r=this.passes.length;s<r;s++){let o=this.passes[s];if(o.enabled!==!1){if(o.renderToScreen=this.renderToScreen&&this.isLastEnabledPass(s),o.render(this.renderer,this.writeBuffer,this.readBuffer,e,i),o.needsSwap){if(i){let a=this.renderer.getContext(),l=this.renderer.state.buffers.stencil;l.setFunc(a.NOTEQUAL,1,4294967295),this.copyPass.render(this.renderer,this.writeBuffer,this.readBuffer,e),l.setFunc(a.EQUAL,1,4294967295)}this.swapBuffers()}so!==void 0&&(o instanceof so?i=!0:o instanceof Qa&&(i=!1))}}this.renderer.setRenderTarget(t)}reset(e){if(e===void 0){let t=this.renderer.getSize(new Y);this._pixelRatio=this.renderer.getPixelRatio(),this._width=t.width,this._height=t.height,e=this.renderTarget1.clone(),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.renderTarget1=e,this.renderTarget2=e.clone(),this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2}setSize(e,t){this._width=e,this._height=t;let i=this._width*this._pixelRatio,s=this._height*this._pixelRatio;this.renderTarget1.setSize(i,s),this.renderTarget2.setSize(i,s);for(let r=0;r<this.passes.length;r++)this.passes[r].setSize(i,s)}setPixelRatio(e){this._pixelRatio=e,this.setSize(this._width,this._height)}dispose(){this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.copyPass.dispose()}};var oo=class extends Sn{constructor(e,t,i=null,s=null,r=null){super(),this.scene=e,this.camera=t,this.overrideMaterial=i,this.clearColor=s,this.clearAlpha=r,this.clear=!0,this.clearDepth=!1,this.needsSwap=!1,this._oldClearColor=new ve}render(e,t,i){let s=e.autoClear;e.autoClear=!1;let r,o;this.overrideMaterial!==null&&(o=this.scene.overrideMaterial,this.scene.overrideMaterial=this.overrideMaterial),this.clearColor!==null&&(e.getClearColor(this._oldClearColor),e.setClearColor(this.clearColor)),this.clearAlpha!==null&&(r=e.getClearAlpha(),e.setClearAlpha(this.clearAlpha)),this.clearDepth==!0&&e.clearDepth(),e.setRenderTarget(this.renderToScreen?null:i),this.clear===!0&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),e.render(this.scene,this.camera),this.clearColor!==null&&e.setClearColor(this._oldClearColor),this.clearAlpha!==null&&e.setClearAlpha(r),this.overrideMaterial!==null&&(this.scene.overrideMaterial=o),e.autoClear=s}};var yd={name:"LuminosityHighPassShader",shaderID:"luminosityHighPass",uniforms:{tDiffuse:{value:null},luminosityThreshold:{value:1},smoothWidth:{value:1},defaultColor:{value:new ve(0)},defaultOpacity:{value:0}},vertexShader:`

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

		}`};var mr=class n extends Sn{constructor(e,t,i,s){super(),this.strength=t!==void 0?t:1,this.radius=i,this.threshold=s,this.resolution=e!==void 0?new Y(e.x,e.y):new Y(256,256),this.clearColor=new ve(0,0,0),this.renderTargetsHorizontal=[],this.renderTargetsVertical=[],this.nMips=5;let r=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);this.renderTargetBright=new qt(r,o,{type:En}),this.renderTargetBright.texture.name="UnrealBloomPass.bright",this.renderTargetBright.texture.generateMipmaps=!1;for(let f=0;f<this.nMips;f++){let u=new qt(r,o,{type:En});u.texture.name="UnrealBloomPass.h"+f,u.texture.generateMipmaps=!1,this.renderTargetsHorizontal.push(u);let d=new qt(r,o,{type:En});d.texture.name="UnrealBloomPass.v"+f,d.texture.generateMipmaps=!1,this.renderTargetsVertical.push(d),r=Math.round(r/2),o=Math.round(o/2)}let a=yd;this.highPassUniforms=Gi.clone(a.uniforms),this.highPassUniforms.luminosityThreshold.value=s,this.highPassUniforms.smoothWidth.value=.01,this.materialHighPassFilter=new Ut({uniforms:this.highPassUniforms,vertexShader:a.vertexShader,fragmentShader:a.fragmentShader}),this.separableBlurMaterials=[];let l=[3,5,7,9,11];r=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);for(let f=0;f<this.nMips;f++)this.separableBlurMaterials.push(this.getSeperableBlurMaterial(l[f])),this.separableBlurMaterials[f].uniforms.invSize.value=new Y(1/r,1/o),r=Math.round(r/2),o=Math.round(o/2);this.compositeMaterial=this.getCompositeMaterial(this.nMips),this.compositeMaterial.uniforms.blurTexture1.value=this.renderTargetsVertical[0].texture,this.compositeMaterial.uniforms.blurTexture2.value=this.renderTargetsVertical[1].texture,this.compositeMaterial.uniforms.blurTexture3.value=this.renderTargetsVertical[2].texture,this.compositeMaterial.uniforms.blurTexture4.value=this.renderTargetsVertical[3].texture,this.compositeMaterial.uniforms.blurTexture5.value=this.renderTargetsVertical[4].texture,this.compositeMaterial.uniforms.bloomStrength.value=t,this.compositeMaterial.uniforms.bloomRadius.value=.1;let h=[1,.8,.6,.4,.2];this.compositeMaterial.uniforms.bloomFactors.value=h,this.bloomTintColors=[new M(1,1,1),new M(1,1,1),new M(1,1,1),new M(1,1,1),new M(1,1,1)],this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors;let c=ja;this.copyUniforms=Gi.clone(c.uniforms),this.blendMaterial=new Ut({uniforms:this.copyUniforms,vertexShader:c.vertexShader,fragmentShader:c.fragmentShader,blending:_i,depthTest:!1,depthWrite:!1,transparent:!0}),this.enabled=!0,this.needsSwap=!1,this._oldClearColor=new ve,this.oldClearAlpha=1,this.basic=new Gt,this.fsQuad=new Wi(null)}dispose(){for(let e=0;e<this.renderTargetsHorizontal.length;e++)this.renderTargetsHorizontal[e].dispose();for(let e=0;e<this.renderTargetsVertical.length;e++)this.renderTargetsVertical[e].dispose();this.renderTargetBright.dispose();for(let e=0;e<this.separableBlurMaterials.length;e++)this.separableBlurMaterials[e].dispose();this.compositeMaterial.dispose(),this.blendMaterial.dispose(),this.basic.dispose(),this.fsQuad.dispose()}setSize(e,t){let i=Math.round(e/2),s=Math.round(t/2);this.renderTargetBright.setSize(i,s);for(let r=0;r<this.nMips;r++)this.renderTargetsHorizontal[r].setSize(i,s),this.renderTargetsVertical[r].setSize(i,s),this.separableBlurMaterials[r].uniforms.invSize.value=new Y(1/i,1/s),i=Math.round(i/2),s=Math.round(s/2)}render(e,t,i,s,r){e.getClearColor(this._oldClearColor),this.oldClearAlpha=e.getClearAlpha();let o=e.autoClear;e.autoClear=!1,e.setClearColor(this.clearColor,0),r&&e.state.buffers.stencil.setTest(!1),this.renderToScreen&&(this.fsQuad.material=this.basic,this.basic.map=i.texture,e.setRenderTarget(null),e.clear(),this.fsQuad.render(e)),this.highPassUniforms.tDiffuse.value=i.texture,this.highPassUniforms.luminosityThreshold.value=this.threshold,this.fsQuad.material=this.materialHighPassFilter,e.setRenderTarget(this.renderTargetBright),e.clear(),this.fsQuad.render(e);let a=this.renderTargetBright;for(let l=0;l<this.nMips;l++)this.fsQuad.material=this.separableBlurMaterials[l],this.separableBlurMaterials[l].uniforms.colorTexture.value=a.texture,this.separableBlurMaterials[l].uniforms.direction.value=n.BlurDirectionX,e.setRenderTarget(this.renderTargetsHorizontal[l]),e.clear(),this.fsQuad.render(e),this.separableBlurMaterials[l].uniforms.colorTexture.value=this.renderTargetsHorizontal[l].texture,this.separableBlurMaterials[l].uniforms.direction.value=n.BlurDirectionY,e.setRenderTarget(this.renderTargetsVertical[l]),e.clear(),this.fsQuad.render(e),a=this.renderTargetsVertical[l];this.fsQuad.material=this.compositeMaterial,this.compositeMaterial.uniforms.bloomStrength.value=this.strength,this.compositeMaterial.uniforms.bloomRadius.value=this.radius,this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,e.setRenderTarget(this.renderTargetsHorizontal[0]),e.clear(),this.fsQuad.render(e),this.fsQuad.material=this.blendMaterial,this.copyUniforms.tDiffuse.value=this.renderTargetsHorizontal[0].texture,r&&e.state.buffers.stencil.setTest(!0),this.renderToScreen?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(i),this.fsQuad.render(e)),e.setClearColor(this._oldClearColor,this.oldClearAlpha),e.autoClear=o}getSeperableBlurMaterial(e){let t=[];for(let i=0;i<e;i++)t.push(.39894*Math.exp(-.5*i*i/(e*e))/e);return new Ut({defines:{KERNEL_RADIUS:e},uniforms:{colorTexture:{value:null},invSize:{value:new Y(.5,.5)},direction:{value:new Y(.5,.5)},gaussianCoefficients:{value:t}},vertexShader:`varying vec2 vUv;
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
				}`})}getCompositeMaterial(e){return new Ut({defines:{NUM_MIPS:e},uniforms:{blurTexture1:{value:null},blurTexture2:{value:null},blurTexture3:{value:null},blurTexture4:{value:null},blurTexture5:{value:null},bloomStrength:{value:1},bloomFactors:{value:null},bloomTintColors:{value:null},bloomRadius:{value:0}},vertexShader:`varying vec2 vUv;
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
				}`})}};mr.BlurDirectionX=new Y(1,0);mr.BlurDirectionY=new Y(0,1);var vd={name:"OutputShader",uniforms:{tDiffuse:{value:null},toneMappingExposure:{value:1}},vertexShader:`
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

		}`};var el=class extends Sn{constructor(){super();let e=vd;this.uniforms=Gi.clone(e.uniforms),this.material=new Ba({name:e.name,uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader}),this.fsQuad=new Wi(this.material),this._outputColorSpace=null,this._toneMapping=null}render(e,t,i){this.uniforms.tDiffuse.value=i.texture,this.uniforms.toneMappingExposure.value=e.toneMappingExposure,(this._outputColorSpace!==e.outputColorSpace||this._toneMapping!==e.toneMapping)&&(this._outputColorSpace=e.outputColorSpace,this._toneMapping=e.toneMapping,this.material.defines={},ut.getTransfer(this._outputColorSpace)===_t&&(this.material.defines.SRGB_TRANSFER=""),this._toneMapping===oh?this.material.defines.LINEAR_TONE_MAPPING="":this._toneMapping===ah?this.material.defines.REINHARD_TONE_MAPPING="":this._toneMapping===lh?this.material.defines.CINEON_TONE_MAPPING="":this._toneMapping===no?this.material.defines.ACES_FILMIC_TONE_MAPPING="":this._toneMapping===ch&&(this.material.defines.AGX_TONE_MAPPING=""),this.material.needsUpdate=!0),this.renderToScreen===!0?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this.fsQuad.render(e))}dispose(){this.material.dispose(),this.fsQuad.dispose()}};window.__stashBooted=!0;var kd=n=>document.querySelector(n),Tr=(n,e)=>{let t={type:n,...e||{}};try{window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(t))}catch{}try{typeof window.onStashEvent=="function"&&window.onStashEvent(t)}catch{}};var Rn=(n,e,t)=>Math.max(e,Math.min(t,n)),tn=(n,e,t)=>n+(e-n)*t,Xt=(n,e,t,i)=>tn(n,e,1-Math.exp(-t*i)),Re=(n,e)=>n+Math.random()*(e-n),Ph=n=>n[Math.floor(Math.random()*n.length)],Ih=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches,hl=[{id:"cloud",name:"Cloud",shell:"#eef2f7",shade:"#c3ccd9",price:0},{id:"mint",name:"Mint",shell:"#c6f6dd",shade:"#7fd6ad",price:0},{id:"peach",name:"Peach",shell:"#fed7aa",shade:"#f0a46a",price:0},{id:"blush",name:"Blush",shell:"#fbcfe8",shade:"#e79cc4",price:0},{id:"lilac",name:"Lilac",shell:"#ddd6fe",shade:"#a99bf0",price:0},{id:"sky",name:"Sky",shell:"#bae6fd",shade:"#7cc4ec",price:0},{id:"lemon",name:"Lemon",shell:"#fef08a",shade:"#dcc548",price:0},{id:"coral",name:"Coral",shell:"#fecaca",shade:"#ee8f8f",price:0},{id:"graphite",name:"Graphite",shell:"#64748b",shade:"#3f4b5e",price:120},{id:"cherry",name:"Cherry",shell:"#fb7185",shade:"#be123c",price:150},{id:"ocean",name:"Ocean",shell:"#60a5fa",shade:"#1d4ed8",price:150},{id:"gold",name:"Gold",shell:"#fcd34d",shade:"#c08a0c",price:250,metal:!0},{id:"black",name:"Black",shell:"#23272f",shade:"#121419",price:150,gloss:!0}],br=[{id:"green",name:"Green",hex:"#34d399",price:0},{id:"blue",name:"Blue",hex:"#60a5fa",price:0},{id:"pink",name:"Pink",hex:"#f472b6",price:0},{id:"white",name:"White",hex:"#f1f5f9",price:0},{id:"teal",name:"Teal",hex:"#2dd4bf",price:60},{id:"cyan",name:"Cyan",hex:"#22d3ee",price:60},{id:"purple",name:"Purple",hex:"#a78bfa",price:60},{id:"lime",name:"Lime",hex:"#a3e635",price:60}],Hh=[{id:"dots",name:"Dots",price:0},{id:"big",name:"Big eyes",price:0},{id:"cat",name:"Cat",price:0},{id:"sunny",name:"Sunny",price:0},{id:"robot",name:"Robot",price:0},{id:"calm",name:"Calm",price:0},{id:"wink",name:"Wink",price:80},{id:"smirk",name:"Smirk",price:80},{id:"tongue",name:"Cheeky",price:80},{id:"kawaii",name:"Squee",price:90},{id:"shy",name:"Shy",price:90},{id:"heart",name:"Heart eyes",price:100},{id:"star",name:"Star eyes",price:100},{id:"sparkle",name:"Sparkle",price:120},{id:"pixel",name:"Pixel",price:120},{id:"money",name:"Money eyes",price:150}],yl=[["hat","Hats"],["top","Tops"],["neck","Neck"],["hand","Hand"],["back","Back"],["bag","Bags"],["glasses","Glasses"],["watch","Watches"]],Vh={hat:[{id:"bow",name:"Bow",price:60},{id:"beanie",name:"Beanie",price:80},{id:"cap",name:"Cap",price:100},{id:"bucket",name:"Bucket hat",price:120},{id:"headphones",name:"Headphones",price:150},{id:"crown",name:"Crown",price:600},{id:"party",name:"Party hat",price:70},{id:"beret",name:"Beret",price:90},{id:"chef",name:"Chef hat",price:110},{id:"tophat",name:"Top hat",price:140},{id:"flowercrown",name:"Flower crown",price:160}],top:[{id:"tee",name:"Coin tee",price:60},{id:"stripes",name:"Stripes",price:90},{id:"hawaiian",name:"Hawaiian",price:120},{id:"hoodie",name:"Hoodie",price:150},{id:"varsity",name:"Varsity",price:200},{id:"suit",name:"Suit",price:250},{id:"tiedye",name:"Tie-dye",price:110},{id:"football",name:"Football shirt",price:140},{id:"denim",name:"Denim jacket",price:180},{id:"puffer",name:"Puffer jacket",price:220}],neck:[{id:"bowtie",name:"Bow tie",price:50},{id:"scarf",name:"Scarf",price:100},{id:"chain",name:"Gold chain",price:180},{id:"chain67",name:"67 chain",price:67},{id:"bandana",name:"Bandana",price:70},{id:"medal",name:"Gold medal",price:120},{id:"pearls",name:"Pearls",price:160}],hand:[{id:"matcha",name:"Iced matcha",price:90},{id:"boba",name:"Boba tea",price:90},{id:"coin",name:"Gold coin",price:50},{id:"balloon",name:"Balloon",price:70},{id:"receipt",name:"Receipt",price:40},{id:"icecream",name:"Ice cream",price:60},{id:"coffee",name:"Coffee",price:80},{id:"piggy",name:"Piggy bank",price:100},{id:"phone",name:"Phone",price:130}],back:[{id:"backpack",name:"Backpack",price:150},{id:"cape",name:"Cape",price:300},{id:"wings",name:"Wings",price:350},{id:"jetpack",name:"Jetpack",price:400},{id:"skateboard",name:"Skateboard",price:220},{id:"guitar",name:"Guitar",price:280}],bag:[{id:"bumbag",name:"Bum bag",price:90},{id:"crossbody",name:"Crossbody",price:120},{id:"moneysack",name:"Money sack",price:200},{id:"tote",name:"Tote bag",price:100}],glasses:[{id:"round",name:"Round specs",price:90},{id:"star",name:"Star specs",price:120},{id:"shades",name:"Shades",price:150},{id:"visor",name:"Cyber visor",price:200},{id:"hearts",name:"Heart specs",price:110},{id:"goggles",name:"Ski goggles",price:170}],watch:[{id:"sport",name:"Sport",price:80},{id:"classic",name:"Classic",price:120},{id:"smart",name:"Smart",price:150},{id:"diamond",name:"Diamond",price:500},{id:"beads",name:"Bead bracelet",price:60},{id:"fitband",name:"Fitness band",price:160}]},Hd=new Set(["hat","glasses"]),Vd=new Set(["beanie","cap","bucket","headphones","tophat","beret","chef"]),sl=["baby","kid","teen","grown"],lx=["ok","low","glitch","critical","dead"];var Gd={baby:.84,kid:.88,teen:.96,grown:1.04},ao={shell:"#a8b0bc",shade:"#7c8594"},Gh={hat:null,top:null,neck:null,hand:null,back:null,bag:null,glasses:null,watch:null},cx={colour:"cloud",led:"green",face:"dots",wear:{...Gh}},ce={...cx,wear:{...Gh},stage:"baby",life:"ok",mood:"happy"},li=()=>sl.includes(ce.stage)?ce.stage:"baby";var xd=()=>["low","glitch","critical"].includes(ce.life),Co=()=>(br.find(n=>n.id===ce.led)||br[0]).hex,Wh=()=>hl.find(n=>n.id===ce.colour)||hl[0],Bn=kd("#c"),Xh=kd("#stage"),sn;try{sn=new qr({canvas:Bn,antialias:!0,alpha:!0,powerPreference:"high-performance"})}catch(n){throw Tr("error",{reason:"no_webgl"}),n}sn.setPixelRatio(Math.min(window.devicePixelRatio||1,2));sn.toneMapping=no;sn.toneMappingExposure=.86;sn.shadowMap.enabled=!0;sn.shadowMap.type=rh;var yt=new rr,hx=new sr(sn);yt.environment=hx.fromScene(new Ka,.04).texture;var Md=(n,e,t)=>{let i=document.createElement("canvas");i.width=64,i.height=256;let s=i.getContext("2d"),r=s.createRadialGradient(32,100,0,32,110,190);r.addColorStop(0,n),r.addColorStop(.48,e),r.addColorStop(1,t),s.fillStyle=r,s.fillRect(0,0,64,256);let o=new fs(i);return o.colorSpace=Pt,o},Lh={live:Md("#2a3f66","#182644","#0f182b"),dead:Md("#323b4b","#1e2430","#10141b")};yt.background=Lh.live;var Bt=new jt(34,1,.1,60);Bt.position.set(.9,1.3,5);var An=null,wn=null,bd=null,ux=new Gt({color:0}),fx=new lr({color:0}),vh=new Map,dx=n=>{let e=n.material;return!e||Array.isArray(e)?!1:e===Sl?!0:!!(e.emissive&&(e.emissiveIntensity||0)*Math.max(e.emissive.r,e.emissive.g,e.emissive.b)>.9)};try{let n=()=>new qt(1,1,{type:En,samples:4});wn=new ro(sn,n()),wn.renderToScreen=!1,wn.addPass(new oo(yt,Bt)),bd=new mr(new Y(256,256),.55,.3,.32),wn.addPass(bd);let e=new pr(new Ut({uniforms:{baseTexture:{value:null},bloomTexture:{value:wn.renderTarget2.texture}},vertexShader:"varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",fragmentShader:"uniform sampler2D baseTexture; uniform sampler2D bloomTexture; varying vec2 vUv; void main() { gl_FragColor = texture2D(baseTexture, vUv) + vec4(texture2D(bloomTexture, vUv).rgb, 0.0); }"}),"baseTexture");e.needsSwap=!0,An=new ro(sn,n()),An.addPass(new oo(yt,Bt)),An.addPass(e),An.addPass(new el)}catch{An=null,wn=null}var vs={frames:0,time:0,checked:!1},ul=()=>{if(!An||!wn){sn.render(yt,Bt);return}let n=yt.background;yt.background=null,yt.traverse(e=>{(e.isMesh&&!dx(e)||e.isLine)&&(vh.set(e,e.material),e.material=e.isLine?fx:ux)}),wn.render(),vh.forEach((e,t)=>{t.material=e}),vh.clear(),yt.background=n,An.render()},Rt=new $a(Bt,Bn);Rt.enableDamping=!0;Rt.dampingFactor=.08;Rt.enablePan=!1;Rt.rotateSpeed=.75;Rt.zoomSpeed=.8;Rt.minPolarAngle=.28;Rt.maxPolarAngle=Math.PI*.54;Rt.target.set(0,.9,0);var Dh=new ka(14543103,1712952,.85);yt.add(Dh);var Ai=new ur(16774890,2.3);Ai.position.set(2.4,4.2,3.2);Ai.castShadow=!0;Ai.shadow.mapSize.set(2048,2048);Object.assign(Ai.shadow.camera,{left:-2.2,right:2.2,top:3.2,bottom:-1.2,near:.5,far:14});Ai.shadow.bias=-4e-4;Ai.shadow.normalBias=.025;yt.add(Ai);var _o=new ur(8246268,1.7);_o.position.set(-3,2.6,-3.2);yt.add(_o);var Wd=new ur(12891645,.5);Wd.position.set(-3,1.2,2.5);yt.add(Wd);function lt(n,e,t,i={}){let s=document.createElement("canvas");s.width=n,s.height=e;let r=s.getContext("2d");t(r,n,e);let o=new fs(s);return o.colorSpace=i.linear?fn:Pt,o.anisotropy=4,i.repeat&&(o.wrapS=o.wrapT=Hr,o.repeat.set(i.repeat[0],i.repeat[1])),o}function vl(n){return(e,t,i)=>{let s=e.createRadialGradient(t/2,i/2,0,t/2,i/2,t/2);n.forEach(([r,o])=>s.addColorStop(r,o)),e.fillStyle=s,e.fillRect(0,0,t,i)}}var px=new Gt({map:lt(256,256,vl([[0,"rgba(148,170,210,0.20)"],[.55,"rgba(120,140,180,0.08)"],[1,"rgba(0,0,0,0)"]])),transparent:!0,depthWrite:!1}),Xd=new Qe(new Mi(2.6,64),px);Xd.rotation.x=-Math.PI/2;yt.add(Xd);var qd=new Gt({color:3462041,transparent:!0,opacity:.16,depthWrite:!1}),qh=new Qe(new Fa(1.62,1.645,96),qd);qh.rotation.x=-Math.PI/2;qh.position.y=.003;yt.add(qh);var xl=new Qe(new pn(7,7),new za({opacity:.3}));xl.rotation.x=-Math.PI/2;xl.position.y=.002;xl.receiveShadow=!0;yt.add(xl);var Ml=new Qe(new pn(1.7,1.7),new Gt({map:lt(128,128,vl([[0,"rgba(2,6,14,0.75)"],[.5,"rgba(2,6,14,0.3)"],[1,"rgba(2,6,14,0)"]])),transparent:!0,depthWrite:!1}));Ml.rotation.x=-Math.PI/2;Ml.position.y=.004;yt.add(Ml);var qi=(n,e={})=>new Ve({color:n,roughness:.42,metalness:0,clearcoat:.6,clearcoatRoughness:.28,...e}),Oe={shell:qi("#eef2f7",{sheen:.4,sheenColor:new ve("#ffffff"),sheenRoughness:.6}),shade:qi("#c3ccd9",{roughness:.5}),sleeve:qi("#eef2f7"),fore:qi("#eef2f7"),leg:qi("#c3ccd9",{roughness:.5}),dark:qi("#0b1220",{roughness:.25,clearcoat:1}),led:new si({color:0,emissive:new ve("#34d399"),emissiveIntensity:2.4,roughness:.3}),gold:new Ve({color:"#f5c542",metalness:1,roughness:.2,clearcoat:.5}),silver:new Ve({color:"#eef2f7",metalness:1,roughness:.14,clearcoat:.6}),glass:new Ve({color:"#ffffff",roughness:.05,metalness:0,transparent:!0,opacity:.28,clearcoat:1,side:ft,depthWrite:!1})},xh=new Map,he=(n,e)=>{let t=n+JSON.stringify(e||{});return xh.has(t)||xh.set(t,qi(n,e)),xh.get(t)},mx=(n,e=2)=>new si({color:0,emissive:new ve(n),emissiveIntensity:e});function F(n,e,t,i){let s=new Qe(n,e);return s.castShadow=!0,s.receiveShadow=!0,i&&(s.userData.part=i),t&&t.add(s),s}var de=(n,e=0,t=0,i=0)=>{let s=new Oi;return s.position.set(e,t,i),n&&n.add(s),s};function bl(n,e,t,i){let s=n[0]-e,r=n[1]-e,o=n[2]-e,a=Math.max(Math.abs(t)-s,0),l=Math.max(Math.abs(i)-r,0),h=a*a+l*l;return h>=e*e?o:o+Math.sqrt(e*e-h)}function Ms(n,e,t,i,s,r,o,a=44,l=30){let h=new pn(n,e,a,l),c=h.attributes.position;for(let f=0;f<c.count;f++){let u=c.getX(f)+t,d=c.getY(f)+i;c.setXYZ(f,u,d,bl(s,r,u,d)+o)}return h.computeVertexNormals(),h}var Yi=[.64,.54,.5],Ti=.4,Yh=[.56,.54,.49],El=.48,Es=[.4,.3,.31],Zn=.24,ws=.48,fl=.3,Zh=512,Yd=348,Po=document.createElement("canvas");Po.width=Zh;Po.height=Yd;var gx=Po.getContext("2d"),xo=new fs(Po);xo.colorSpace=Pt;xo.anisotropy=8;var Sl=new Ve({color:16777215,map:xo,emissive:16777215,emissiveMap:xo,emissiveIntensity:1.3,roughness:.16,metalness:0,clearcoat:1,clearcoatRoughness:.05,alphaTest:.5});function mn(n,e,t,i,s,r){n.beginPath(),n.moveTo(e+r,t),n.arcTo(e+i,t,e+i,t+s,r),n.arcTo(e+i,t+s,e,t+s,r),n.arcTo(e,t+s,e,t,r),n.arcTo(e,t,e+i,t,r),n.closePath()}function Io(n,e,t,i){let s=e/Zh;n.save(),n.setTransform(1,0,0,1,0,0),n.clearRect(0,0,e,t),mn(n,0,0,e,t,t*.44),n.fillStyle=i.expr==="off"?"#070b13":"#0b1220",n.fill(),n.clip();let r=n.createRadialGradient(e*.38,t*.3,4,e*.5,t*.5,e*.62);if(r.addColorStop(0,"rgba(120,160,255,0.06)"),r.addColorStop(1,"rgba(0,0,0,0.3)"),n.fillStyle=r,n.fillRect(0,0,e,t),n.save(),i.crt){let v=Math.max(.015,1-i.crt*1.25),b=i.crt>.8?Math.max(.02,1-(i.crt-.8)*5):1;n.translate(e/2,t/2),n.scale(b,v),n.translate(-e/2,-t/2)}let o=i.col,a=i.glow??1;n.fillStyle=o,n.strokeStyle=o,n.lineCap="round",n.lineJoin="round",n.shadowColor=o,n.shadowBlur=26*s*a;let l=(i.lx||0)*24*s,h=(i.ly||0)*16*s,c=164*s+l,f=348*s+l,u=164*s+h,d=256*s+l,g=250*s+h,_=i.blink||0,m=(v,b,L)=>{n.save(),n.translate(v,b),n.scale(1,Math.max(.1,1-_)),L(),n.restore()},p=(v,b,L)=>{n.beginPath(),n.arc(v,b,L,0,Math.PI*2),n.fill()},x=(v,b,L,z=g)=>{n.lineWidth=L*s,n.beginPath(),n.moveTo(d-v*s,z),n.quadraticCurveTo(d,z+b*s,d+v*s,z),n.stroke()},y=(v,b)=>{n.beginPath(),n.moveTo(d-v*s,g-8*s),n.quadraticCurveTo(d,g+b*s,d+v*s,g-8*s),n.closePath(),n.fill()},S=(v,b,L,z)=>{n.lineWidth=z*s,n.beginPath(),n.arc(v,b+L*.45*s,L*s,Math.PI*1.12,Math.PI*1.88),n.stroke()},P=(v,b,L)=>{n.save(),n.shadowBlur=0,n.fillStyle="rgba(255,255,255,0.92)",p(v*s,b*s,L*s),n.restore()},A=(v=.42)=>{n.save(),n.shadowBlur=0,n.fillStyle=`rgba(251,113,133,${v})`,n.beginPath(),n.ellipse(90*s+l*.5,240*s+h*.5,34*s,18*s,0,0,Math.PI*2),n.ellipse(422*s+l*.5,240*s+h*.5,34*s,18*s,0,0,Math.PI*2),n.fill(),n.restore()},R=v=>{n.save(),n.shadowBlur=0,n.strokeStyle=`rgba(226,232,240,${v})`,n.lineWidth=5*s,n.beginPath(),n.moveTo(430*s,0),n.lineTo(388*s,72*s),n.lineTo(428*s,124*s),n.lineTo(356*s,206*s),n.lineTo(386*s,300*s),n.moveTo(388*s,72*s),n.lineTo(318*s,60*s),n.moveTo(428*s,124*s),n.lineTo(500*s,150*s),n.moveTo(356*s,206*s),n.lineTo(300*s,236*s),n.stroke(),n.restore()};switch(i.expr){case"big":m(c,u,()=>{p(0,0,54*s),P(-16,-18,15)}),m(f,u,()=>{p(0,0,54*s),P(-16,-18,15)}),x(34,28,18,g+10*s),A();break;case"cat":m(c,u,()=>p(0,0,30*s)),m(f,u,()=>p(0,0,30*s)),n.beginPath(),n.moveTo(d-14*s,g-36*s),n.lineTo(d+14*s,g-36*s),n.lineTo(d,g-22*s),n.closePath(),n.fill(),n.lineWidth=15*s,n.beginPath(),n.moveTo(d-52*s,g-4*s),n.quadraticCurveTo(d-26*s,g+32*s,d,g-6*s),n.quadraticCurveTo(d+26*s,g+32*s,d+52*s,g-4*s),n.stroke(),n.lineWidth=7*s,n.beginPath(),n.moveTo(34*s,206*s),n.lineTo(104*s,220*s),n.moveTo(34*s,250*s),n.lineTo(104*s,240*s),n.moveTo(478*s,206*s),n.lineTo(408*s,220*s),n.moveTo(478*s,250*s),n.lineTo(408*s,240*s),n.stroke(),A(.3);break;case"sunny":S(c,u,40,20),S(f,u,40,20),y(62,78),A(.5);break;case"wink":m(c,u,()=>p(0,0,36*s)),n.lineWidth=20*s,n.beginPath(),n.moveTo(f-36*s,u+6*s),n.quadraticCurveTo(f,u-30*s,f+36*s,u+6*s),n.stroke(),x(54,40,20),n.save(),n.shadowBlur=0,n.fillStyle="#fb7185",n.beginPath(),n.ellipse(d+22*s,g+26*s,16*s,13*s,0,0,Math.PI),n.fill(),n.restore(),A();break;case"pixel":{let v=22*s,b=(L,z,J,N)=>n.fillRect(J+L*v-v/2,N+z*v-v/2,v*.9,v*.9);m(c,u,()=>{b(-.5,-.5,0,0),b(.5,-.5,0,0),b(-.5,.5,0,0),b(.5,.5,0,0)}),m(f,u,()=>{b(-.5,-.5,0,0),b(.5,-.5,0,0),b(-.5,.5,0,0),b(.5,.5,0,0)}),[[-3,0],[-2,1],[-1,1],[0,1],[1,1],[2,1],[3,0]].forEach(([L,z])=>b(L,z,d,g-6*s)),n.save(),n.shadowBlur=0,n.fillStyle="rgba(11,18,32,0.55)";for(let L=0;L<e;L+=8*s)n.fillRect(L,0,2*s,t);for(let L=0;L<t;L+=8*s)n.fillRect(0,L,e,2*s);n.restore();break}case"worried":m(c,u+18*s,()=>p(0,0,26*s)),m(f,u+18*s,()=>p(0,0,26*s)),n.lineWidth=15*s,n.beginPath(),n.moveTo(c-44*s,u-36*s),n.lineTo(c+30*s,u-14*s),n.moveTo(f+44*s,u-36*s),n.lineTo(f-30*s,u-14*s),n.stroke(),n.lineWidth=17*s,n.beginPath(),n.moveTo(d-60*s,g+20*s),n.quadraticCurveTo(d-30*s,g-6*s,d,g+12*s),n.quadraticCurveTo(d+30*s,g+30*s,d+60*s,g+6*s),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="#7dd3fc",n.beginPath(),n.moveTo(452*s,56*s),n.quadraticCurveTo(474*s,92*s,452*s,100*s),n.quadraticCurveTo(430*s,92*s,452*s,56*s),n.fill(),n.restore();break;case"cheer":S(c,u,44,24),S(f,u,44,24),y(66,92),A(.55);break;case"squint":n.lineWidth=22*s,[c,f].forEach(v=>{n.beginPath(),n.moveTo(v-36*s,u+18*s),n.lineTo(v,u-16*s),n.lineTo(v+36*s,u+18*s),n.stroke()}),y(60,84),A(.6);break;case"sleepy":[c,f].forEach(v=>{n.beginPath(),n.arc(v,u+4*s,34*s,0,Math.PI),n.closePath(),n.fill(),n.lineWidth=10*s,n.beginPath(),n.moveTo(v-42*s,u+2*s),n.lineTo(v+42*s,u+2*s),n.stroke()}),x(22,6,16,g+8*s);break;case"dizzy":n.lineWidth=11*s,[c,f].forEach((v,b)=>{n.beginPath();for(let L=0;L<Math.PI*4.2;L+=.2){let z=(4+L*6.5)*s,J=L*(b?-1:1)+i.t*6,N=v+Math.cos(J)*z,B=u+Math.sin(J)*z;L===0?n.moveTo(N,B):n.lineTo(N,B)}n.stroke()}),n.lineWidth=15*s,n.beginPath(),n.moveTo(d-56*s,g+10*s);for(let v=1;v<=8;v++)n.lineTo(d-56*s+v*14*s,g+10*s+(v%2?-12:12)*s);n.stroke();break;case"glitch":{m(c,u,()=>p(0,0,34*s)),n.fillRect(f-40*s,u-6*s,80*s,24*s),n.lineWidth=15*s,n.beginPath(),n.moveTo(d-64*s,g+10*s);for(let b=1;b<=6;b++)n.lineTo(d-64*s+b*21.3*s,g+10*s+(b%2?-22:0)*s);n.stroke(),n.shadowBlur=0,n.globalAlpha=.3,n.fillRect(0,70*s,e,16*s),n.fillRect(70*s,284*s,e*.6,10*s),n.globalAlpha=1;let v=3+Math.floor(Math.random()*4);for(let b=0;b<v;b++){let L=Math.random()*t,z=(6+Math.random()*34)*s,J=(Math.random()-.5)*80*s;n.drawImage((Po===n.canvas,n.canvas),0,L,e,z,J,L,e,z)}for(let b=0;b<6;b++)n.globalAlpha=.22,n.fillRect(Math.random()*e,Math.random()*t,Re(8,60)*s,Re(4,14)*s);n.globalAlpha=1;break}case"critical":n.lineWidth=20*s,[c,f].forEach(v=>{n.beginPath(),n.moveTo(v-30*s,u-30*s),n.lineTo(v+30*s,u+30*s),n.moveTo(v+30*s,u-30*s),n.lineTo(v-30*s,u+30*s),n.stroke()}),n.lineWidth=18*s,n.beginPath(),n.moveTo(d-56*s,g+26*s),n.quadraticCurveTo(d,g-28*s,d+56*s,g+26*s),n.stroke(),R(.85);break;case"off":n.shadowBlur=0,n.strokeStyle="#2b3646",n.lineWidth=14*s,n.beginPath(),n.arc(256*s,176*s,46*s,-Math.PI/2+.65,-Math.PI/2-.65+Math.PI*2),n.stroke(),n.beginPath(),n.moveTo(256*s,112*s),n.lineTo(256*s,172*s),n.stroke(),R(.55);break;case"boot":{n.font=`700 ${78*s}px Fredoka, 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("STASH",e/2,t*.42),n.lineWidth=6*s,mn(n,e*.25,t*.62,e*.5,24*s,12*s),n.stroke(),mn(n,e*.25+6*s,t*.62+6*s,Math.max(1,(e*.5-12*s)*Rn(i.progress,0,1)),12*s,6*s),n.fill();break}case"charge":{let v=e*.3,b=t*.28,L=e*.36,z=t*.44;n.lineWidth=14*s,mn(n,v,b,L,z,22*s),n.stroke(),n.fillRect(v+L+8*s,b+z*.32,18*s,z*.36),mn(n,v+18*s,b+18*s,Math.max(1,(L-36*s)*Rn(i.progress,0,1)),z-36*s,10*s),n.fill(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.moveTo(e*.5+6*s,b+26*s),n.lineTo(e*.45,t*.52),n.lineTo(e*.5,t*.52),n.lineTo(e*.48,b+z-26*s),n.lineTo(e*.56,t*.46),n.lineTo(e*.51,t*.46),n.closePath(),n.fill();break}case"robot":m(c,u,()=>{mn(n,-36*s,-26*s,72*s,52*s,12*s),n.fill()}),m(f,u,()=>{mn(n,-36*s,-26*s,72*s,52*s,12*s),n.fill()}),mn(n,d-64*s,g-6*s,128*s,20*s,8*s),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",[-22,0,22].forEach(v=>n.fillRect(d+(v-3)*s,g-8*s,6*s,24*s)),n.restore();break;case"calm":n.lineWidth=18*s,[c,f].forEach(v=>{n.beginPath(),n.arc(v,u-14*s,36*s,Math.PI*.15,Math.PI*.85),n.stroke()}),x(36,22,16,g+4*s),A(.38);break;case"smirk":m(c,u+6*s,()=>p(0,0,32*s)),m(f,u+6*s,()=>p(0,0,32*s)),n.lineWidth=13*s,n.beginPath(),n.moveTo(f-40*s,u-48*s),n.quadraticCurveTo(f,u-74*s,f+42*s,u-52*s),n.stroke(),n.lineWidth=18*s,n.beginPath(),n.moveTo(d-52*s,g+14*s),n.quadraticCurveTo(d+10*s,g+30*s,d+58*s,g-14*s),n.stroke(),A(.3);break;case"tongue":m(c,u,()=>p(0,0,32*s)),n.lineWidth=18*s,n.beginPath(),n.moveTo(f-34*s,u-18*s),n.lineTo(f+30*s,u),n.lineTo(f-34*s,u+18*s),n.stroke(),y(58,62),n.save(),n.shadowBlur=0,n.fillStyle="#fb7185",n.beginPath(),n.ellipse(d+14*s,g+30*s,24*s,26*s,0,0,Math.PI*2),n.fill(),n.strokeStyle="#be123c",n.lineWidth=4*s,n.beginPath(),n.moveTo(d+14*s,g+14*s),n.lineTo(d+14*s,g+38*s),n.stroke(),n.restore(),A(.45);break;case"kawaii":n.lineWidth=20*s,n.beginPath(),n.moveTo(c-32*s,u-30*s),n.lineTo(c+26*s,u),n.lineTo(c-32*s,u+30*s),n.stroke(),n.beginPath(),n.moveTo(f+32*s,u-30*s),n.lineTo(f-26*s,u),n.lineTo(f+32*s,u+30*s),n.stroke(),n.lineWidth=14*s,n.beginPath(),n.moveTo(d-40*s,g),n.quadraticCurveTo(d-20*s,g+30*s,d,g+2*s),n.quadraticCurveTo(d+20*s,g+30*s,d+40*s,g),n.stroke(),A(.7);break;case"shy":m(c-10*s,u+20*s,()=>p(0,0,31*s)),m(f-10*s,u+20*s,()=>p(0,0,31*s)),n.lineWidth=12*s,n.beginPath(),n.moveTo(d-30*s,g+14*s),n.quadraticCurveTo(d-15*s,g+4*s,d,g+14*s),n.quadraticCurveTo(d+15*s,g+24*s,d+30*s,g+14*s),n.stroke(),A(.8),n.save(),n.shadowBlur=0,n.strokeStyle="rgba(251,113,133,0.9)",n.lineWidth=5*s,[70,92,114,398,420,442].forEach(v=>{n.beginPath(),n.moveTo(v*s+l*.5,228*s+h*.5),n.lineTo((v-10)*s+l*.5,252*s+h*.5),n.stroke()}),n.restore();break;case"heart":{let v=(L,z,J)=>{n.beginPath(),n.moveTo(L,z+J*.9),n.bezierCurveTo(L-J*1.6,z-J*.1,L-J*.9,z-J*1.3,L,z-J*.45),n.bezierCurveTo(L+J*.9,z-J*1.3,L+J*1.6,z-J*.1,L,z+J*.9),n.fill()};n.save(),n.fillStyle="#fb7185",n.shadowColor="#fb7185";let b=1+Math.sin((i.t||0)*7)*.06;m(c,u,()=>v(0,0,44*s*b)),m(f,u,()=>v(0,0,44*s*b)),n.restore(),y(54,70);break}case"star":{let v=(L,z,J,N)=>{n.beginPath();for(let B=0;B<10;B++){let W=B/10*Math.PI*2-Math.PI/2,Q=B%2?N:J;n.lineTo(L+Math.cos(W)*Q,z+Math.sin(W)*Q)}n.closePath(),n.fill()};n.save(),n.fillStyle="#fde047",n.shadowColor="#fde047";let b=Math.sin((i.t||0)*3)*.12;[c,f].forEach(L=>m(L,u,()=>{n.rotate(b),v(0,0,52*s,22*s)})),n.restore(),y(60,80),A(.4);break}case"sparkle":m(c,u,()=>{p(0,0,56*s),P(-18,-20,17),P(16,18,8)}),m(f,u,()=>{p(0,0,56*s),P(-18,-20,17),P(16,18,8)}),n.lineWidth=14*s,n.beginPath(),n.arc(d,g+8*s,16*s,0,Math.PI*2),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="rgba(255,255,255,0.9)",[[70,80,12],[450,70,10],[440,270,8]].forEach(([v,b,L])=>{let z=.6+.4*Math.abs(Math.sin((i.t||0)*4+v));n.beginPath(),n.moveTo(v*s,(b-L*1.8*z)*s),n.lineTo((v+L*.4)*s,b*s),n.lineTo(v*s,(b+L*1.8*z)*s),n.lineTo((v-L*.4)*s,b*s),n.closePath(),n.fill(),n.beginPath(),n.moveTo((v-L*1.8*z)*s,b*s),n.lineTo(v*s,(b+L*.4)*s),n.lineTo((v+L*1.8*z)*s,b*s),n.lineTo(v*s,(b-L*.4)*s),n.closePath(),n.fill()}),n.restore(),A(.5);break;case"money":n.save(),n.fillStyle="#fbbf24",n.shadowColor="#fbbf24",n.font=`800 ${128*s}px -apple-system, 'Helvetica Neue', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",[c,f].forEach(v=>m(v,u+6*s,()=>n.fillText("\xA3",0,0))),n.restore(),y(70,86),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.fillRect(d-64*s,g-8*s,128*s,10*s),n.restore();break;case"sip":n.lineWidth=18*s,[c,f].forEach(v=>{n.beginPath(),n.arc(v,u-10*s,34*s,Math.PI*.18,Math.PI*.82),n.stroke()}),n.beginPath(),n.ellipse(d-20*s,g+6*s,15*s,12*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d-20*s,g+6*s,6*s,5*s,0,0,Math.PI*2),n.fill(),n.restore(),A(.6);break;case"content":n.lineWidth=18*s,[c,f].forEach(v=>{n.beginPath(),n.arc(v,u+18*s,36*s,Math.PI*1.15,Math.PI*1.85),n.stroke()}),x(40,26,16,g+4*s),A(.7);break;case"yawn":n.lineWidth=14*s,[c,f].forEach(v=>{n.beginPath(),n.moveTo(v-36*s,u+4*s),n.quadraticCurveTo(v,u+18*s,v+36*s,u+4*s),n.stroke()}),n.beginPath(),n.ellipse(d,g+14*s,30*s,40*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d,g+16*s,19*s,28*s,0,0,Math.PI*2),n.fill(),n.restore();break;case"surprised":m(c,u-6*s,()=>{p(0,0,40*s),P(-12,-14,11)}),m(f,u-6*s,()=>{p(0,0,40*s),P(-12,-14,11)}),n.lineWidth=14*s,n.beginPath(),n.ellipse(d,g+12*s,20*s,26*s,0,0,Math.PI*2),n.stroke();break;default:m(c,u,()=>p(0,0,36*s)),m(f,u,()=>p(0,0,36*s)),x(52,42,20),A()}n.restore(),i.crt&&(n.save(),n.globalAlpha=Math.min(1,i.crt*2)*(1-Math.max(0,i.crt-.85)*6),n.fillStyle="#e2e8f0",n.fillRect(e*.1,t/2-2*s,e*.8*(i.crt>.8?Math.max(0,1-(i.crt-.8)*5):1),4*s),n.restore()),n.shadowBlur=0;let D=n.createLinearGradient(0,0,e*.55,t*.7);D.addColorStop(0,"rgba(255,255,255,0.07)"),D.addColorStop(.5,"rgba(255,255,255,0)"),n.fillStyle=D,n.fillRect(0,0,e,t),n.fillStyle="rgba(255,255,255,0.022)";for(let v=0;v<t;v+=6*s)n.fillRect(0,v,e,2*s);n.restore()}var _n=de(yt),$i=de(_n),Zd=de($i),_x=[-1,1].map(n=>{let e=de(Zd,n*.14,0,0);F(new xi(.1,.14,6,18),Oe.leg,e,"leg").position.y=.2;let t=F(new rt(.12,32,20),Oe.leg,e,"leg");t.position.set(0,.065,.03),t.scale.set(1,.62,1.25);let i=F(new st(.112,.118,.026,32),he("#334155",{roughness:.85,clearcoat:0}),e,"leg");return i.position.set(0,.016,.03),i.scale.z=1.25,e}),Jd=de($i);[-1,1].forEach(n=>{let e=F(new rt(1,24,16),Oe.shade,Jd,"leg");e.position.set(n*.2,.07,.08),e.scale.set(.16,.085,.19)});var yn=de($i),Mo=F(new ot(.8,.6,.62,5,Zn),Oe.shell,yn,"body");Mo.position.y=ws;var $d=F(new ot(.805,.2,.625,4,.09),Oe.shade,yn,"body");$d.position.y=.26;$d.scale.set(1,1,1);var Jh=F(new ot(.26,.055,.06,2,.025),Oe.dark,yn,"slot");Jh.position.set(0,.63,bl(Es,Zn,0,.63-ws)-.018);var Tl=F(new rt(.07,24,16),Oe.led,yn,"body");Tl.position.set(0,.44,.305);Tl.scale.z=.45;var Zt=F(new ot(.8,.6,.62,6,Zn),Oe.sleeve,yn,"body");Zt.position.y=ws;Zt.scale.set(1.045,1.035,1.06);Zt.visible=!1;var rl=new bn(new M(0,1,0),-fl);sn.localClippingEnabled=!0;var Mh=(()=>{let n=Math.abs(fl-ws)-(Es[1]-Zn),e=Math.sqrt(Zn*Zn-n*n),t=(Es[0]-Zn+e)*1.05,i=(Es[2]-Zn+e)*1.066,s=e*1.05,r=new hn;r.moveTo(-t+s,-i),r.lineTo(t-s,-i),r.absarc(t-s,-i+s,s,-Math.PI/2,0),r.lineTo(t,i-s),r.absarc(t-s,i-s,s,0,Math.PI/2),r.lineTo(-t+s,i),r.absarc(-t+s,i-s,s,Math.PI/2,Math.PI),r.lineTo(-t,-i+s),r.absarc(-t+s,-i+s,s,Math.PI,Math.PI*1.5);let o=r.getSpacedPoints(120).map(l=>new M(l.x,fl+.006,l.y));o.pop();let a=F(new cr(new Hi(o,!0),160,.018,8,!0),qi("#ffffff",{roughness:.8,clearcoat:.04}),yn,"body");return a.visible=!1,a})();function Kd(n){let e=de($i,n*.45,.6,0),t=F(new xi(.074,.12,8,20),Oe.sleeve,e,"arm");t.position.y=-.095;let i=de(e,0,-.19,0),s=F(new xi(.068,.1,8,20),Oe.fore,i,"arm");s.position.y=-.085;let r=de(i,0,-.13,0),o=de(i,0,-.205,0),a=de(o),l=de(a);l.scale.x=n;let h=F(new rt(1,32,22),Oe.shade,l,"arm");h.scale.set(.078,.084,.064);let c=F(new rt(1,24,16),Oe.shade,l,"arm");c.scale.set(.05,.03,.045),c.position.set(.02,.05,-.01);let f=de(l);f.rotation.order="YXZ",[0,1,2].forEach(()=>F(new Mt,Oe.shade,f,"arm"));let u=de(l);F(new xi(.024,.036,6,14),Oe.shade,u,"arm").position.y=-.026;let d=de(l),g=de(d);g.scale.x=n;let _={g:e,elbow:i,upper:t,fore:s,hand:o,handUp:a,side:l,palm:h,fingers:f,thumb:u,holdIn:d,holdFix:g,wrist:r,s:n,grip:"",upright:0};return Er(_,"open"),_}var bh=new Map,yx=new xi(.02,.05,6,14);function Ed(n,e,t=.022){let i=n.toFixed(3)+":"+e.toFixed(2)+":"+t;return bh.has(i)||bh.set(i,new Wt(n,t,12,24,e)),bh.get(i)}function Er(n,e,t=.09,i={}){let s=[e,t,i.dz,i.dy,i.dt,i.w,i.h,i.rf].join(":");if(n.grip===s)return;n.grip=s;let r=n.fingers,o=n.thumb,a=n.holdIn;r.rotation.set(0,0,0),r.position.set(0,0,0),r.scale.set(1,1,1),o.rotation.set(0,0,0),o.position.set(0,0,0),a.position.set(0,0,0),a.rotation.set(0,0,0);let l=r.children,h=(c,f,u,d,g)=>l.forEach((_,m)=>{_.geometry=Ed(c+(g?g[m]:0),f[m],d),_.position.set(0,0,u[m]),_.rotation.set(0,0,0)});if(e==="wrap"){let c=new M(.005,-.005,t+.045+(i.dz||0));h(t+.016,[Math.PI*.8,Math.PI*.86,Math.PI*.72],[-.036,.002,.04],.022,i.rf),r.rotation.set(Math.PI/2,Math.PI*.32,0),r.position.copy(c);let f=Math.PI*.74,u=t+.026+(i.dt||0);o.position.set(c.x+Math.cos(f)*u,c.y+.03,c.z+Math.sin(f)*u),o.rotation.set(.35,0,-.5),a.position.copy(c)}else if(e==="flat"){let c=i.w||.13,f=i.t||.018,u=new M(0,0,.064+f/2+(i.dz||0)),d=f/2+.017;h(d,[Math.PI*1.08,Math.PI*1.12,Math.PI*1.02],[-.036,.002,.04],.02),r.rotation.set(Math.PI/2,Math.PI/2,0),r.position.set(u.x+c/2-d+.022,u.y,u.z),o.position.set(u.x-c/2-.006,u.y+.035,u.z+.004),o.rotation.set(0,0,.18),a.position.copy(u)}else if(e==="cradle"){let c=i.h||.12;h(.05,[Math.PI*.42,Math.PI*.46,Math.PI*.4],[-.034,0,.034],.021),r.rotation.set(Math.PI/2,-Math.PI*.5,0),r.position.set(0,.03,.03),o.position.set(-.06,.05,.02),o.rotation.set(.2,0,.5),a.position.set(0,.084+c,.01)}else if(e==="peace")l.forEach((c,f)=>{f<2?(c.geometry=yx,c.position.set(f?.024:-.022,.118,.012),c.rotation.set(-.12,0,f?-.22:.24)):(c.geometry=Ed(.026,Math.PI*1.25,.02),c.position.set(.035,.03,.052),c.rotation.set(0,Math.PI/2,0))}),o.position.set(-.03,.03,.06),o.rotation.set(1,0,-1.4);else if(e==="fist"){let c=new M(0,-.01,.05);h(.026,[Math.PI*1.3,Math.PI*1.35,Math.PI*1.2],[-.032,0,.032],.02),r.rotation.set(Math.PI/2,Math.PI*.42,0),r.position.copy(c),o.position.set(-.045,.035,.07),o.rotation.set(1,0,-1.3),a.position.copy(c)}else e==="pinch"?(h(.04,[Math.PI*.62,Math.PI*.55,Math.PI*.45],[-.026,0,.026],.02),r.rotation.set(0,Math.PI/2,Math.PI*.12),r.position.set(0,.04,.05),o.position.set(-.05,.05,.05),o.rotation.set(.2,0,-2.4),a.position.set(0,.09+(i.dy||0),.06)):(h(.045,[Math.PI*.45,Math.PI*.5,Math.PI*.42],[-.034,0,.034],.021),r.rotation.set(0,0,-Math.PI*.22),r.position.set(.012,-.03,0),o.position.set(-.055,0,.035),o.rotation.set(.4,0,-.75))}var On=Kd(-1),zn=Kd(1),Ei=de($i,0,.74,0),gt=de(Ei,0,.5,0),jd=F(new ot(1.28,1.08,1,7,Ti),Oe.shell,gt,"head"),Qd=F(new ot(1.12,1.08,.98,7,El),Oe.shell,gt,"head"),$h=F(Ms(1,.68,0,0,Yi,Ti,.004),Sl,gt,"head"),Kh=F(Ms(.76,.5,0,-.03,Yh,El,.004),Sl,gt,"head");$h.castShadow=Kh.castShadow=!1;var Uh=new si({color:0,emissive:new ve("#34d399"),emissiveIntensity:1.4,roughness:.4}),jh=[-1,1].map(n=>{let e=F(new rt(.135,32,20),Oe.shade,gt,"head");e.position.set(n*.655,-.02,0),e.scale.set(.55,1,1);let t=F(new Wt(.075,.012,10,36),Uh,e,"head");return t.rotation.y=Math.PI/2,t.position.x=n*.118,t.scale.set(1/.55*.55,1,1),t.castShadow=!1,e}),bo=de(gt,0,.5,0),fo=F(new st(.026,.032,.28,14),Oe.shade,bo,"antenna");fo.position.y=.14;var xr=F(new rt(.066,24,16),Oe.led,bo,"antenna");xr.position.y=.3;var ep=lt(128,128,vl([[0,"rgba(255,255,255,1)"],[.25,"rgba(255,255,255,0.45)"],[1,"rgba(255,255,255,0)"]])),Ki=new ar(new or({map:ep,color:3462041,transparent:!0,depthWrite:!1,blending:_i,opacity:.9}));Ki.scale.setScalar(.5);Ki.userData.noHit=!0;xr.add(Ki);var Ss=new ar(Ki.material.clone());Ss.scale.setScalar(.42);Ss.userData.noHit=!0;Ss.position.z=.06;Tl.add(Ss);var Eo=new gs(3462041,.9,2.2,2);Eo.position.set(0,-.05,.85);gt.add(Eo);var vx=de(gt,0,.54,0),po=de(gt,0,.02,.5),xx=de(gt),Eh=de(yn),Sd=de(yn),Td=de(yn),oi=de(gt,.27,.12,.42);{let n=[new M(0,0,0),new M(.05,.16,.03),new M(-.02,.34,.05),new M(.07,.52,.04),new M(.16,.66,.02)],e=new Hi(n);F(new cr(e,40,.022,8),he("#16a34a",{roughness:.6}),oi,"plant");let t=(r,o,a,l)=>{let h=e.getPoint(r),c=F(new rt(1,18,12),he(l,{roughness:.5}),oi,"plant");c.position.copy(h),c.scale.set(.13*a,.045*a,.06*a),c.rotation.set(.2,0,o),c.translateX(.1*a*Math.sign(o))};t(.3,.6,1,"#22c55e"),t(.52,-.7,.9,"#4ade80"),t(.74,.5,.8,"#22c55e");let i=e.getPoint(1),s=de(oi,i.x,i.y,i.z);for(let r=0;r<6;r++){let o=r/6*Math.PI*2,a=F(new rt(.055,16,12),he("#f9a8d4",{roughness:.5,sheen:1,sheenColor:new ve("#fff")}),s,"plant");a.position.set(Math.cos(o)*.065,Math.sin(o)*.065,0),a.scale.z=.5}F(new rt(.04,16,12),he("#fde047",{roughness:.6}),s,"plant").position.z=.02,s.rotation.x=-.4}oi.scale.setScalar(.001);oi.visible=!1;var So=de(yt);{let n=he("#22c55e",{roughness:.7,clearcoat:0}),e=he("#16a34a",{roughness:.7,clearcoat:0});for(let t=0;t<26;t++){let i=Re(0,Math.PI*2),s=Re(.38,1.05),r=de(So,Math.cos(i)*s-.15,0,Math.sin(i)*s*.8);for(let o=0;o<3;o++){let a=F(new bi(.018,Re(.08,.17),5),o%2?n:e,r);a.position.set(Re(-.03,.03),.05,Re(-.03,.03)),a.rotation.z=Re(-.4,.4),a.rotation.x=Re(-.3,.3)}if(t%6===0){let o=F(new rt(.022,10,8),he("#f8fafc"),r);o.position.set(0,.14,0),F(new rt(.01,8,6),he("#fde047"),o).position.z=.016}}}So.scale.setScalar(.001);So.visible=!1;function tl(n,e,t=512,i=256,s){return lt(t,i,(r,o,a)=>{r.fillStyle=n,r.fillRect(0,0,o,a),e&&e(r,o,a)},s?{repeat:s}:{})}var tp=(n,e,t,i,s="\xA3")=>{n.fillStyle="#fbbf24",n.beginPath(),n.arc(e,t,i,0,7),n.fill(),n.strokeStyle="#b45309",n.lineWidth=i*.12,n.beginPath(),n.arc(e,t,i*.72,0,7),n.stroke(),n.fillStyle="#92400e",n.font=`800 ${i*1.1}px 'DM Sans', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText(s,e,t+i*.06)},Mx=(n,e,t)=>{n.fillStyle="#1e3a8a";for(let i=t*.06;i<t;i+=t/5.2)n.fillRect(0,i,e,t/14)},bx=(n,e,t)=>{let i=Nh(7);for(let s=0;s<26;s++){let r=i()*e,o=i()*t,a=10+i()*14;n.fillStyle="#15803d",n.beginPath(),n.ellipse(r+a,o+a*.6,a*.9,a*.35,.6,0,7),n.fill(),n.fillStyle=s%3?"#fde68a":"#fff7ed";for(let l=0;l<5;l++){let h=l/5*Math.PI*2;n.beginPath(),n.arc(r+Math.cos(h)*a*.55,o+Math.sin(h)*a*.55,a*.45,0,7),n.fill()}n.fillStyle="#ea580c",n.beginPath(),n.arc(r,o,a*.28,0,7),n.fill()}};function Nh(n){return()=>{n|=0,n=n+1831565813|0;let e=Math.imul(n^n>>>15,1|n);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296}}var wd={tee:{base:"#10b981",sleeve:"#10b981",hem:"#047857",front:(n,e,t)=>tp(n,e*.5,t*.46,t*.2)},stripes:{base:"#f8fafc",sleeve:"#f8fafc",hem:"#1e3a8a",all:Mx},hawaiian:{base:"#f97316",sleeve:"#f97316",hem:"#c2410c",all:bx,front:(n,e,t)=>{n.fillStyle="rgba(0,0,0,0.12)",n.fillRect(e*.495,0,e*.012,t),n.fillStyle="#fff7ed",[.25,.5,.75].forEach(i=>{n.beginPath(),n.arc(e*.52,t*i,7,0,7),n.fill()})}},hoodie:{base:"#64748b",sleeve:"#64748b",long:!0,hem:"#475569",front:(n,e,t)=>{n.fillStyle="#4b5a70",n.beginPath(),n.moveTo(e*.3,t*.95),n.lineTo(e*.34,t*.55),n.lineTo(e*.66,t*.55),n.lineTo(e*.7,t*.95),n.closePath(),n.fill(),n.strokeStyle="#f1f5f9",n.lineWidth=7,n.lineCap="round",n.beginPath(),n.moveTo(e*.45,0),n.lineTo(e*.44,t*.34),n.moveTo(e*.55,0),n.lineTo(e*.56,t*.3),n.stroke()}},varsity:{base:"#1e3a8a",sleeve:"#f1f5f9",long:!0,hem:"#f8fafc",front:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.42}px Fredoka, 'DM Sans', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("S",e*.32,t*.42),[.2,.42,.64].forEach(i=>{n.beginPath(),n.arc(e*.56,t*i,8,0,7),n.fill()}),n.fillRect(0,t*.86,e,t*.04),n.fillRect(0,t*.93,e,t*.04)},all:(n,e,t)=>{n.fillStyle="#f8fafc",n.fillRect(0,t*.86,e,t*.04),n.fillRect(0,t*.93,e,t*.04)}},puffer:{base:"#0ea5e9",sleeve:"#0ea5e9",long:!0,hem:"#0369a1",puffy:!0,extra:"puffer_collar",all:(n,e,t)=>{for(let i=0;i<t;i+=t/6){let s=n.createLinearGradient(0,i,0,i+t/6);s.addColorStop(0,"rgba(255,255,255,0.18)"),s.addColorStop(.55,"rgba(255,255,255,0)"),s.addColorStop(1,"rgba(0,0,0,0.22)"),n.fillStyle=s,n.fillRect(0,i,e,t/6)}},front:(n,e,t)=>{n.fillStyle="#e2e8f0",n.fillRect(e*.495,0,e*.012,t)}},denim:{base:"#3b6ea5",sleeve:"#3b6ea5",long:!0,hem:"#284f78",all:(n,e,t)=>{n.strokeStyle="rgba(255,255,255,0.08)",n.lineWidth=2;for(let i=-t;i<e;i+=6)n.beginPath(),n.moveTo(i,0),n.lineTo(i+t,t),n.stroke()},front:(n,e,t)=>{n.strokeStyle="#f59e0b",n.setLineDash([6,5]),n.lineWidth=3,[[.28,.25],[.6,.25]].forEach(([i,s])=>{n.strokeRect(e*i,t*s,e*.12,t*.2)}),n.beginPath(),n.moveTo(e*.5,0),n.lineTo(e*.5,t),n.stroke(),n.setLineDash([]),n.fillStyle="#d1d5db",[.2,.45,.7].forEach(i=>{n.beginPath(),n.arc(e*.52,t*i,6,0,7),n.fill()})}},football:{base:"#16a34a",sleeve:"#f8fafc",hem:"#f8fafc",all:(n,e,t)=>{n.fillStyle="#15803d";for(let i=0;i<e;i+=40)n.fillRect(i,0,20,t)},front:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.55}px -apple-system, Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("10",e*.5,t*.5)},back:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.25}px -apple-system, Arial`,n.textAlign="center",n.fillText("STASH",e/2,t*.3),n.font=`800 ${t*.5}px -apple-system, Arial`,n.fillText("10",e/2,t*.75)}},tiedye:{base:"#f472b6",sleeve:"#f472b6",hem:"#be185d",all:(n,e,t)=>{let i=["#f472b6","#fde047","#60a5fa","#a78bfa","#34d399"];for(let s=Math.max(e,t);s>0;s-=18){n.fillStyle=i[Math.floor(s/18)%i.length],n.beginPath();for(let r=0;r<Math.PI*2;r+=.1){let o=s+Math.sin(r*6+s*.05)*10;n.lineTo(e/2+Math.cos(r)*o,t*.45+Math.sin(r)*o*.8)}n.fill()}}},suit:{base:"#111827",sleeve:"#111827",long:!0,hem:"#030712",front:(n,e,t)=>{n.fillStyle="#f8fafc",n.beginPath(),n.moveTo(e*.38,0),n.lineTo(e*.62,0),n.lineTo(e*.5,t*.72),n.closePath(),n.fill(),n.fillStyle="#dc2626",n.beginPath(),n.moveTo(e*.47,t*.04),n.lineTo(e*.53,t*.04),n.lineTo(e*.545,t*.5),n.lineTo(e*.5,t*.62),n.lineTo(e*.455,t*.5),n.closePath(),n.fill(),n.strokeStyle="#374151",n.lineWidth=5,n.beginPath(),n.moveTo(e*.36,0),n.lineTo(e*.48,t*.75),n.moveTo(e*.64,0),n.lineTo(e*.52,t*.75),n.stroke(),n.fillStyle="#4b5563",[.8,.92].forEach(i=>{n.beginPath(),n.arc(e*.5,t*i,7,0,7),n.fill()})}}};var Sh=new Map;function Ad(n,e,t){n.save(),n.translate(0,e*.1),n.scale(1,.68),t(),n.restore()}function Rd(n,e){let t=e?.78:.42,i=e?.04:.6,s=e?.22:0;n.roughness===t&&n.sheen===s||(n.roughness=t,n.clearcoat=i,n.sheen=s,n.sheenColor=new ve("#ffffff"),n.sheenRoughness=.6,n.needsUpdate=!0)}function Ex(n,e){if(Sh.has(n))return Sh.get(n);let t={roughness:.78,clearcoat:.04,sheen:.22,sheenColor:new ve("#ffffff"),sheenRoughness:.6,clippingPlanes:[rl],clipShadows:!0},i=e.all?tl(e.base,e.all,256,256):null,s=new Ve({color:"#ffffff",map:i||tl(e.base,null,8,8),...t}),r=new Ve({color:"#ffffff",map:tl(e.base,(l,h,c)=>{e.all&&e.all(l,h,c),e.front&&Ad(l,c,()=>e.front(l,h,c))}),...t}),o=e.back?new Ve({color:"#ffffff",map:tl(e.base,(l,h,c)=>Ad(l,c,()=>e.back(l,h,c))),...t}):s,a=[s,s,s,s,r,o];return Sh.set(n,a),a}var Nt=new Map,np=[];function Xi(n,e){np.push({obj:n,fn:e})}function ol(n,e,t,i,s=20){return F(new bi(n,e,s),t,i,"item")}function Cd(n,e,t,i=1){let s=de(n);return[-1,1].forEach(r=>{let o=ol(.13*i,.23*i,he(e,{roughness:.5}),s);o.position.x=r*.11*i,o.rotation.z=r*Math.PI/2,o.scale.z=.55}),F(new rt(.058*i,16,12),he(t),s,"item"),s}function Tn(n,e,t,i,s=!1,r=64){let o=new Hi(n,s);return F(new cr(o,r,e,10,s),t,i,"item")}function Sx(n,e,t,i,s){let r=F(new rt(1,40,20,0,Math.PI*2,0,Math.PI/2),i,s,"item");return r.scale.set(n,e,t),r}var Pd=lt(256,32,(n,e,t)=>{n.fillStyle="#000",n.fillRect(0,0,e,t),n.strokeStyle="#fff",n.lineWidth=6;for(let i=0;i<8;i++)n.beginPath(),n.ellipse(i*32+16,t/2,13,9,0,0,7),n.stroke()},{linear:!0,repeat:[18,1]}),un={full:{key:"f",half:Yi,r:Ti,screenTop:.34,pods:!1},pods:{key:"p",half:Yi,r:Ti,screenTop:.34,pods:!0},baby:{key:"b",half:Yh,r:El,screenTop:.22,pods:!1}},ip=new M(0,1,0),Id=new M,Tx=new M,mo=n=>e=>Mr(e,n.half,n.r),wi=n=>Mr(Tx.set(n.x,n.y-ws,n.z),Es,Zn);function wx(n,e,t,i,s=2){let r=0,o=s;for(let a=0;a<28;a++){let l=(r+o)/2;Id.copy(t).multiplyScalar(l).add(e),n(Id)<i?r=l:o=l}return t.clone().multiplyScalar((r+o)/2).add(e)}function Zi(n,e,t,i=0){let s=new M(0,n.half[1]-n.r,0);return wx(mo(n),s,new M(Math.cos(t)*Math.sin(e),Math.sin(t),Math.cos(t)*Math.cos(e)),i)}function Oh(n,e,t,i=0){let s=-1.45,r=Math.PI/2;for(let o=0;o<24;o++){let a=(s+r)/2;Zi(n,e,a,i).y<t?s=a:r=a}return(s+r)/2}var lo=(n,e,t,i=0)=>Zi(n,e,Oh(n,e,t,i),i);function yo(n,e,t=.002){let i=new M,s=(r,o,a)=>n(i.set(e.x+r,e.y+o,e.z+a));return new M(s(t,0,0)-s(-t,0,0),s(0,t,0)-s(0,-t,0),s(0,0,t)-s(0,0,-t)).normalize()}function To(n,e,t){for(let i=0;i<6;i++){let s=n(e)-t;if(Math.abs(s)<1e-4)break;e.addScaledVector(yo(n,e),-s)}return e}var Ld=(n,e)=>(n.quaternion.setFromUnitVectors(ip,e.clone().normalize()),n),al=n=>Array.from({length:n},(e,t)=>-Math.PI+2*Math.PI*t/n);function Si(n,e=!0){let t=n[0].length,i=e?t+1:t,s=n.length,r=new Float32Array(i*s*3),o=new Float32Array(i*s*2),a=[];for(let h=0;h<s;h++)for(let c=0;c<i;c++){let f=n[h][c%t],u=h*i+c;r[u*3]=f.x,r[u*3+1]=f.y,r[u*3+2]=f.z,o[u*2]=c/(i-1),o[u*2+1]=h/(s-1)}for(let h=0;h<s-1;h++)for(let c=0;c<i-1;c++){let f=h*i+c,u=f+1,d=f+i,g=d+1;a.push(f,u,d,u,g,d)}let l=new Mt;if(l.setAttribute("position",new Qt(r,3)),l.setAttribute("uv",new Qt(o,2)),l.setIndex(a),l.computeVertexNormals(),e){let h=l.attributes.normal;for(let c=0;c<s;c++){let f=c*i,u=f+t,d=h.getX(f)+h.getX(u),g=h.getY(f)+h.getY(u),_=h.getZ(f)+h.getZ(u),m=Math.hypot(d,g,_)||1;h.setXYZ(f,d/m,g/m,_/m),h.setXYZ(u,d/m,g/m,_/m)}}return l}function xs(n,{yb:e,yt:t=null,off:i=.03,n:s=72,m:r=26}){let o=al(s),a=typeof i=="function"?i:()=>i,l=o.map(f=>Oh(n,f,e(f),a(0,f))),h=o.map(f=>t?Oh(n,f,t(f),a(1,f)):Math.PI/2),c=[];for(let f=0;f<=r;f++){let u=f/r;c.push(o.map((d,g)=>Zi(n,d,tn(l[g],h[g],u),a(u,d))))}return{geo:Si(c),rings:c,A:o}}function Th(n,e,{w:t,dy:i=()=>0,thick:s=.022,steps:r=7,closeU:o=!0}){let a=n.map((c,f)=>{let u=n[(f-1+n.length)%n.length],d=n[(f+1)%n.length],_=!o&&(f===0||f===n.length-1)?f===0?n[1].clone().sub(c):c.clone().sub(n[f-1]):d.clone().sub(u);return new M(-_.z,0,_.x).normalize()}),l=(c,f)=>n.map((u,d)=>u.clone().addScaledVector(a[d],t(e[d])*c).add(new M(0,i(c,e[d])+f,0))),h=[];for(let c=0;c<=r;c++)h.push(l(c/r,-s/2));for(let c=r;c>=0;c--)h.push(l(c/r,s/2));return h.push(h[0]),Si(h,o)}function bs(n,e,{w:t=.06,t:i=.016,off:s=.022,closed:r=!1,seg:o=90}={}){let l=new Hi(e.map(f=>To(n,f.clone(),s+i/2)),r).getSpacedPoints(o);r&&l.pop();let h=l.length,c=l.map((f,u)=>{let d=To(n,f.clone(),s+i/2),g=yo(n,d),_=r||u>0&&u<h-1?l[(u+1)%h].clone().sub(l[(u-1+h)%h]):u===0?l[1].clone().sub(l[0]):l[u].clone().sub(l[u-1]),m=new M().crossVectors(_.normalize(),g).normalize(),p=(x,y)=>d.clone().addScaledVector(m,x*t/2).addScaledVector(g,y*i/2);return[p(1,1),p(1,-1),p(-1,-1),p(-1,1)]});return r&&c.push(c[0]),Si(c,!0)}function co(n,e,t,i,s=.01){let r=n.attributes.position;for(let o=0;o<r.count;o++){let a=r.getX(o),l=r.getY(o),h=r.getZ(o),c=Rn(e<0?(h-(t-i))/i:(t+i-h)/i,0,1);r.setZ(o,h+(e*(bl(Es,Zn,a,l-ws)+s)-t)*Math.pow(c,1.5))}return n.computeVertexNormals(),n}function wh(n,e,t,i,s=.062){[-1,1].forEach(o=>{let a=[[.2,i,-.33],[.22,.79,-.12],[.22,.79,.12],[.2,.68,.33],[.2,.5,.34],[.27,.3,.29],[.39,.22,.06],[.35,.23,-.2],[.22,t,-.32]].map(([h,c,f])=>new M(o*h,c,f));F(bs(wi,a,{w:s,t:.016,off:.012}),e,n,"item").userData.underHead=!0,F(new ot(.075,.034,.016,2,.006),Oe.silver,n,"item").position.copy(To(wi,new M(o*.2,.44,.34),.032))}),F(bs(wi,[new M(-.2,.57,.33),new M(0,.57,.34),new M(.2,.57,.33)],{w:.03,t:.012,off:.03,seg:30}),e,n,"item"),F(new ot(.06,.04,.02,2,.008),he("#0f172a",{roughness:.4}),n,"item").position.copy(To(wi,new M(0,.57,.34),.046))}function go(n,e,t,i,s={}){let r=(o,a)=>[e+o*i,t+a*i];n.save(),s.bg&&(mn(n,e-i/2,t-i/2,i,i,i*.22),n.fillStyle=s.bg,n.fill()),n.fillStyle=s.fg||"#ffffff",n.strokeStyle=s.fg||"#ffffff",n.lineCap="butt",n.lineJoin="round",n.lineWidth=i*.08,n.font=`800 ${i*.66}px 'DM Sans', 'Arial Black', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("$",...r(0,-.08)),n.beginPath(),n.moveTo(...r(-.37,-.04)),n.lineTo(...r(-.17,.16)),n.moveTo(...r(.37,-.04)),n.lineTo(...r(.17,.16)),n.stroke(),n.beginPath(),n.moveTo(...r(-.37,.15)),n.lineTo(...r(0,.35)),n.lineTo(...r(.37,.15)),n.stroke(),n.fillStyle=s.dot||"#22c55e",n.beginPath(),n.arc(...r(.3,-.3),i*.08,0,7),n.fill(),n.restore()}var sp=(n={})=>lt(256,256,(e,t,i)=>{n.fill&&(e.fillStyle=n.fill,e.fillRect(0,0,t,i)),go(e,t/2,i/2,t*(n.size||.86),n)});function ho(n,e,t={}){let i=new Qe(t.round?new Mi(e/2,40):new pn(e,e),new Ve({map:sp(t),transparent:!t.fill&&!t.bg,roughness:t.roughness??.5,clearcoat:t.clearcoat??.3,alphaTest:.05}));return i.userData.part="item",n.add(i),i}function Ax(n,e,t=.78,i=1.06){let s=de(null),r=new pn(1,1,12,16),o=r.attributes.position.array.slice(),a=new Ve({color:n,roughness:.6,sheen:1,sheenColor:new ve("#ffffff"),sheenRoughness:.5,side:Ot}),l=new Ve({color:e,roughness:.55,sheen:1,sheenColor:new ve("#ffffff"),sheenRoughness:.5,side:ei}),h=F(r,a,s,"item"),c=F(r,l,s,"item");h.userData.underHead=c.userData.underHead=!0,h.castShadow=!0,c.castShadow=!1;let f=r.attributes.position,u=g=>{for(let _=0;_<f.count;_++){let m=o[_*3]+.5,p=o[_*3+1]+.5,x=tn(i,.6,p),y=(m-.5)*x,S=tn(-t,0,p),P=1-p,A=2*m-1,R=-.03-.16*P-.1*(1-A*A)*(.4+P)+Math.sin(g*2.3+p*5+m*3.2)*.03*P+(d.lift||0)*-.25*P*P;f.setXYZ(_,y,S+(d.lift||0)*.12*P*P,R)}f.needsUpdate=!0,r.computeVertexNormals()},d={g:s,shape:u,lift:0};return u(0),s.position.set(0,.79,-.3),Xi(s,g=>{s.visible&&s.parent&&s.parent.visible&&u(g)}),s}var ai={matcha:{type:"wrap",r:.095,dz:.005,dt:-.01,rf:[0,-.009,-.018],kind:"drink"},boba:{type:"wrap",r:.088,dz:.005,dt:-.01,rf:[0,0,-.009],kind:"drink"},coffee:{type:"wrap",r:.08,dz:.005,dt:-.01,rf:[0,0,-.012],kind:"drink"},icecream:{type:"wrap",r:.052,dz:.005,rf:[0,-.015,-.024],kind:"icecream"},coin:{type:"pinch",dy:.024,kind:"coin"},receipt:{type:"pinch",dy:-.03,kind:"receipt"},balloon:{type:"fist",kind:"balloon"},phone:{type:"flat",w:.13,t:.018,kind:"phone"},piggy:{type:"cradle",h:.122,kind:"piggy"}},gr={bow:(n=un.full)=>{let e=de(null,0,-n.half[1],0),t=lo(n,.95,n.half[1]-.075,.02),i=yo(mo(n),t),s=Cd(e,"#f472b6","#db2777");return s.position.copy(t).addScaledVector(i,.042),s.quaternion.setFromUnitVectors(new M(0,0,1),i),s.rotateZ(-.4),e},beanie:(n=un.full)=>{let e=de(null,0,-n.half[1],0),t=n.screenTop,i=(u,d,g)=>lt(1024,32,(_,m,p)=>{_.fillStyle=u,_.fillRect(0,0,m,p);let x=m/g;for(let y=0;y<g;y++){let S=_.createLinearGradient(y*x,0,(y+1)*x,0);S.addColorStop(0,d),S.addColorStop(.5,u),S.addColorStop(1,d),_.fillStyle=S,_.fillRect(y*x,0,x,p)}}),s=u=>t+.035-.14*(1-Math.cos(u))/2,r=xs(n,{yb:s,off:u=>.028+.05*u*u});F(r.geo,new Ve({map:i("#f97316","#dc5f0c",70),roughness:.95,sheen:1,sheenColor:new ve("#fed7aa"),sheenRoughness:.7,side:ft}),e,"item");let o=xs(n,{yb:u=>s(u)-.015,yt:u=>s(u)+.12,off:.062,m:6}),a=new Ve({map:i("#c2410c","#9a3412",90),roughness:.95,sheen:1,sheenColor:new ve("#fdba74"),sheenRoughness:.7,side:ft});F(o.geo,a,e,"item"),[o.rings[0],o.rings[o.rings.length-1]].forEach(u=>Tn(u,.026,a,e,!0,144));let l=new rt(.11,32,24),h=l.attributes.position,c=Nh(3);for(let u=0;u<h.count;u++){let d=1+(c()-.5)*.16;h.setXYZ(u,h.getX(u)*d,h.getY(u)*d,h.getZ(u)*d)}l.computeVertexNormals();let f=Zi(n,0,Math.PI/2,.078);return F(l,he("#fdba74",{roughness:1,clearcoat:0,sheen:1,sheenColor:new ve("#fff7ed")}),e,"item").position.copy(f).add(new M(0,.085,0)),e},cap:(n=un.full)=>{let e=de(null,0,-n.half[1],0),t=n.screenTop,i=lt(1024,256,(c,f,u)=>{c.fillStyle="#2563eb",c.fillRect(0,0,f,u),c.fillStyle="rgba(255,255,255,0.05)";for(let d=0;d<u;d+=4)c.fillRect(0,d,f,1);c.strokeStyle="#1e40af",c.lineWidth=5;for(let d=0;d<=6;d++)c.beginPath(),c.moveTo(d*f/6,u),c.lineTo(d*f/6,0),c.stroke();c.fillStyle="#1e40af";for(let d=0;d<6;d++)c.beginPath(),c.arc((d+.5)*f/6,u*.2,4,0,7),c.fill();c.save(),c.translate(f*.5,u*.6),c.scale(.62,1),go(c,0,0,u*.48,{fg:"#ffffff",dot:"#4ade80"}),c.restore()}),s=c=>t+.04-.11*(1-Math.cos(c))/2,r=xs(n,{yb:s,off:c=>.026+.018*Math.sin(c*Math.PI)});F(r.geo,new Ve({map:i,roughness:.78,clearcoat:.05,sheen:.4,side:ft}),e,"item");let o=he("#1e3a8a",{roughness:.7,side:ft});F(new rt(.036,16,12),o,e,"item").position.copy(Zi(n,0,Math.PI/2,.035)),Tn(r.rings[0],.012,o,e,!0,144);let a=Array.from({length:41},(c,f)=>tn(-1.3,1.3,f/40)),l=a.map(c=>lo(n,c,s(c)+.01,.04)),h=F(Th(l,a,{closeU:!1,w:c=>.36*Math.pow(Math.max(0,Math.cos(c/1.3*Math.PI/2)),.55)+.004,dy:(c,f)=>-.06*c-.03*c*c-.05*(f/1.3)*(f/1.3)*c,thick:.024}),o,e,"item");return h.castShadow=!0,e},bucket:(n=un.full)=>{let e=de(null,0,-n.half[1],0),t=n.screenTop,i=lt(512,128,(h,c,f)=>{h.fillStyle="#84cc16",h.fillRect(0,0,c,f),h.fillStyle="rgba(0,0,0,0.07)";for(let u=0;u<c;u+=3)h.fillRect(u,0,1,f);for(let u=0;u<f;u+=3)h.fillRect(0,u,c,1)}),s=new Ve({map:i,roughness:.85,sheen:.5,side:ft}),r=h=>t+.03-.05*(1-Math.cos(h))/2,o=xs(n,{yb:r,off:h=>.034+.03*h});F(o.geo,s,e,"item");let a=xs(n,{yb:h=>r(h)+.005,yt:h=>r(h)+.065,off:.05,m:3});F(a.geo,he("#4d7c0f",{roughness:.7,side:ft}),e,"item");let l=F(Th(o.rings[0],o.A,{w:()=>.21,dy:h=>-.075*h-.025*h*h,thick:.026}),s,e,"item");return l.castShadow=!0,e},headphones:(n=un.full)=>{let e=de(null,0,-n.half[1],0),t=mo(n),i=-.02,s=n.pods?.745:n.half[0]+.004,r=s+.095,o=he("#1f2937",{roughness:.38,clearcoat:.6}),a=he("#f43f5e",{roughness:.7,sheen:.6}),l=[];for(let f=0;f<=20;f++){let u=tn(.22,Math.PI-.22,f/20);l.push(Zi(n,u<Math.PI/2?Math.PI/2:-Math.PI/2,u<Math.PI/2?u:Math.PI-u,.05))}F(bs(t,l,{w:.1,t:.04,off:.03,seg:80}),o,e,"item");let h=F(new xi(.032,.34,6,16),a,e,"item");h.rotation.z=Math.PI/2,h.position.copy(Zi(n,0,Math.PI/2,.034)),h.scale.set(1,1,1.3);let c=new Ve({map:sp({fill:"#1f2937",size:.62}),roughness:.4,clearcoat:.6});return[-1,1].forEach(f=>{let u=l[f>0?0:l.length-1],d=F(new st(.17,.17,.13,40),[o,c,c],e,"item");d.rotation.z=Math.PI/2,d.rotation.x=f>0?0:Math.PI,d.position.set(f*r,i,0);let g=F(new st(.135,.135,.032,32),a,e,"item");g.rotation.z=Math.PI/2,g.position.set(f*(s+.016),i,0),Tn([u,new M(f*tn(u.x*f,r,.6),tn(u.y,i+.17,.55),0),new M(f*r,i+.165,0)],.022,Oe.silver,e,!1,16)}),e},crown:(n=un.full)=>{let e=de(null,0,-n.half[1],0),t=Oe.gold,i=al(72),s=n.half[1]-.075,r=.16,o=i.map(l=>lo(n,l,s,.022)),a=(l,h)=>o.map(c=>new M(c.x*l,c.y+h,c.z*l));F(Si([a(1,0),a(1.03,r*.5),a(1.05,r)]),t,e,"item"),F(Si([a(.985,0),a(1.015,r*.5),a(1.035,r)]),he("#a16207",{roughness:.5,metalness:.6,side:Ot}),e,"item"),Tn(a(1.005,.004),.017,t,e,!0,144),Tn(a(1.045,r),.015,t,e,!0,144);for(let l=0;l<8;l++){let h=Math.round((l+.5)*72/8)%72,c=a(1.045,r)[h],f=new M(c.x,0,c.z).normalize(),u=de(e);u.position.copy(c),Ld(u,ip.clone().addScaledVector(f,.22));let d=ol(.05,.16,t,u,4);d.position.y=.075,d.rotation.y=Math.PI/4,F(new rt(.026,12,10),t,u,"item").position.y=.165}return[["#ef4444",0],["#3b82f6",.62],["#10b981",-.62]].forEach(([l,h])=>{let c=Math.round((h+Math.PI)/(2*Math.PI)*72)%72,f=a(1.03,r*.48)[c],u=new M(f.x,0,f.z).normalize(),d=F(new jr(.042),new Ve({color:l,roughness:.05,metalness:.1,clearcoat:1,emissive:l,emissiveIntensity:.25}),e,"item");d.position.copy(f).addScaledVector(u,.012),d.scale.set(1,1.2,.55),d.lookAt(d.position.clone().add(u))}),e},hoodie_hood:()=>{let n=F(new Wt(.3,.1,14,36),he("#64748b",{roughness:.85,clearcoat:0,sheen:.6}),null,"item");return n.rotation.x=Math.PI/2-.25,n.position.set(0,.79,-.08),n.scale.set(1.15,1,.9),n},bowtie:()=>{let n=Cd(null,"#f43f5e","#be123c",.72);return n.position.set(0,.6,.36),n},scarf:()=>{let n=de(null),e=he("#10b981",{roughness:.9,clearcoat:0,sheen:1,sheenColor:new ve("#a7f3d0")}),t=F(new Wt(.37,.078,16,48),e,n,"item");t.rotation.x=Math.PI/2,t.scale.set(1.06,.84,1),t.position.y=.735;let i=F(new ot(.14,.34,.05,3,.02),he("#047857",{roughness:.9,clearcoat:0}),n,"item");return i.position.set(.17,.57,.335),i.rotation.z=.14,n},chain:()=>{let n=de(null),e=[];for(let s=0;s<24;s++){let r=s/24*Math.PI*2,o=Math.max(0,Math.cos(r));e.push(new M(Math.sin(r)*.31,.765-.2*Math.pow(o,1.6),Math.cos(r)*.3+.035))}let t=Oe.gold.clone();t.bumpMap=Pd,t.bumpScale=2,Tn(e,.018,t,n,!0,120);let i=F(new st(.068,.068,.022,32),Oe.gold,n,"item");return i.rotation.x=Math.PI/2,i.position.set(0,.5,.345),n},chain67:()=>{let n=de(null),e=[];for(let u=0;u<24;u++){let d=u/24*Math.PI*2,g=Math.max(0,Math.cos(d));e.push(new M(Math.sin(d)*.31,.765-.17*Math.pow(g,1.6),Math.cos(d)*.3+.04))}let t=Oe.silver.clone();t.bumpMap=Pd,t.bumpScale=3,Tn(e,.022,t,n,!0,120);let i=de(n,0,.6,.35),s=new hn,r=.24,o=.16,a=.045;s.moveTo(-r/2+a,-o/2),s.lineTo(r/2-a,-o/2),s.quadraticCurveTo(r/2,-o/2,r/2,-o/2+a),s.lineTo(r/2,o/2-a),s.quadraticCurveTo(r/2,o/2,r/2-a,o/2),s.lineTo(-r/2+a,o/2),s.quadraticCurveTo(-r/2,o/2,-r/2,o/2-a),s.lineTo(-r/2,-o/2+a),s.quadraticCurveTo(-r/2,-o/2,-r/2+a,-o/2),F(new ii(s,{depth:.025,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:3}),Oe.gold,i,"item").position.set(0,-.11,-.005);let h=lt(256,172,(u,d,g)=>{let _=u.createLinearGradient(0,0,0,g);_.addColorStop(0,"#fff3c4"),_.addColorStop(.5,"#f5c542"),_.addColorStop(1,"#b7791f"),u.clearRect(0,0,d,g),u.font=`800 ${g*.82}px 'DM Sans', 'Arial Black', Arial, sans-serif`,u.textAlign="center",u.textBaseline="middle",u.lineWidth=10,u.strokeStyle="#7c4a03",u.strokeText("67",d/2,g*.56),u.fillStyle=_,u.fillText("67",d/2,g*.56),u.fillStyle="#ffffff";for(let m=0;m<22;m++){let p=m/22,x=p<.5?tn(10,d-10,p*2):tn(d-10,10,(p-.5)*2),y=p<.5?9:g-9;u.beginPath(),u.arc(x,y,5,0,7),u.fill()}}),c=new Qe(new pn(.235,.158),new Ve({map:h,transparent:!0,metalness:.7,roughness:.25,emissive:"#ffffff",emissiveMap:h,emissiveIntensity:.35}));c.position.set(0,-.11,.032),c.userData.part="item",i.add(c);let f=F(new Wt(.025,.008,8,16),Oe.silver,i,"item");return f.position.y=-.02,Xi(i,u=>{i.rotation.z=Math.sin(u*1.7)*.06}),i.userData.sparkle=!0,n},matcha:()=>{let n=de(null,0,0,0),e=lt(64,256,(l,h,c)=>{let f=l.createLinearGradient(0,0,0,c);f.addColorStop(0,"#9bd067"),f.addColorStop(.42,"#7cb342"),f.addColorStop(.55,"#c8dfa6"),f.addColorStop(.62,"#f4f1e6"),f.addColorStop(1,"#f7f4ea"),l.fillStyle=f,l.fillRect(0,0,h,c),l.fillStyle="rgba(124,179,66,0.5)";for(let u=0;u<5;u++)l.beginPath(),l.ellipse(Re(0,h),Re(c*.5,c*.75),Re(6,16),Re(10,26),0,0,7),l.fill()});F(new st(.088,.07,.22,32),new Ve({map:e,roughness:.25,clearcoat:.5}),n,"item").position.y=0;let t=F(new st(.098,.078,.27,32,1,!0),Oe.glass,n,"item");t.position.y=.02,t.castShadow=!1;let i=F(new rt(.1,28,12,0,Math.PI*2,0,Math.PI/2),Oe.glass,n,"item");i.scale.y=.42,i.position.y=.155,i.castShadow=!1;let s=F(new Wt(.099,.008,8,32),he("#e2e8f0"),n,"item");s.rotation.x=Math.PI/2,s.position.y=.155;for(let l=0;l<3;l++){let h=F(new ot(.055,.055,.055,2,.012),new Ve({color:"#e0f2fe",roughness:.05,transparent:!0,opacity:.55,clearcoat:1}),n,"item");h.position.set(Re(-.03,.03),.075+l*.02,Re(-.03,.03)),h.rotation.set(Re(0,3),Re(0,3),0)}let r=F(new st(.013,.013,.36,12),he("#34d399",{roughness:.3}),n,"item");r.position.set(.03,.2,0),r.rotation.z=-.18;let o=F(new st(.094,.084,.07,32,1,!0),he("#f4f1e6",{roughness:.9,clearcoat:0,side:ft}),n,"item");o.position.y=.03;let a=lt(128,40,(l,h,c)=>{l.fillStyle="#f4f1e6",l.fillRect(0,0,h,c),l.fillStyle="#4d7c0f",l.beginPath(),l.ellipse(h*.5,c*.5,16,8,-.5,0,7),l.fill(),l.font="700 14px 'DM Sans', Arial",l.fillStyle="#365314",l.textAlign="left",l.fillText("matcha",h*.6,c*.62),l.textAlign="right",l.fillText("matcha",h*.4,c*.62)});return o.material=new Ve({map:a,roughness:.9,side:ft}),n},boba:()=>{let n=de(null,0,0,0);F(new st(.088,.07,.22,32),he("#c08457",{roughness:.3}),n,"item");let e=F(new st(.098,.078,.27,32,1,!0),Oe.glass,n,"item");e.position.y=.02,e.castShadow=!1;let t=F(new Mi(.1,32),new Ve({color:"#fbcfe8",transparent:!0,opacity:.7,roughness:.1,clearcoat:1}),n,"item");t.rotation.x=-Math.PI/2,t.position.y=.155;let i=he("#1f1308",{roughness:.15,clearcoat:1});for(let r=0;r<12;r++){let o=r*2.4;F(new rt(.019,12,10),i,n,"item").position.set(Math.cos(o)*.045*(r%3?1:.4),-.085+Math.floor(r/6)*.03,Math.sin(o)*.045*(r%3?1:.4))}let s=F(new st(.02,.02,.38,14),he("#f472b6",{roughness:.3}),n,"item");return s.position.set(.025,.19,0),s.rotation.z=-.16,n},coin:()=>{let n=de(null,0,0,0);n.userData.baseY=.11;let e=lt(256,256,(s,r,o)=>{s.fillStyle="#f5c542",s.fillRect(0,0,r,o),tp(s,r/2,o/2,r*.46)}),t=new Ve({map:e,metalness:.9,roughness:.25,clearcoat:.6}),i=F(new st(.13,.13,.034,48),[Oe.gold,t,t],n,"item");return i.rotation.x=Math.PI/2,n.userData.sparkle=!0,n},balloon:()=>{let n=de(null),e=10,t=.82,i=t/e,s=Array.from({length:e+1},(_,m)=>new M(-.35*(m/e),i*m,.08*(m/e))),r=s.map(_=>_.clone()),o=s.map(()=>new M),a=!1,l=new Mt().setFromPoints(s),h=new Pa(l,new lr({color:"#e2e8f0"}));n.add(h);let c=de(n),f=F(new rt(.2,40,28),he("#fb7185",{roughness:.1,clearcoat:1}),c,"item");f.scale.set(1,1.16,1),f.position.y=.23;let u=F(new rt(.04,12,10),new Gt({color:"#ffffff",transparent:!0,opacity:.6}),c,"item");u.position.set(-.07,.33,.15),u.scale.set(1,1.6,.4),ol(.035,.05,he("#e11d48"),c).position.y=0;let d=new M,g=new M;return Xi(n,(_,m)=>{if(!Ts(n)){a=!1;return}if(n.updateWorldMatrix(!0,!1),n.getWorldPosition(d),!a){for(let R=0;R<=e;R++)o[R].copy(s[R]).applyMatrix4(n.matrixWorld),r[R].copy(o[R]);a=!0}let p=Math.min(m||.016,.033);for(let R=1;R<=e;R++){let D=g.copy(o[R]).sub(r[R]).multiplyScalar(.94);r[R].copy(o[R]);let v=R===e?3.2:.6;o[R].add(D),o[R].y+=v*p*p,o[R].x+=Math.sin(_*1.1+R)*12e-5}o[0].copy(d);for(let R=0;R<6;R++)for(let D=0;D<e;D++){let v=o[D],b=o[D+1];g.copy(b).sub(v);let L=g.length()||1e-6,z=(L-i*_n.scale.y)/L;D===0?b.addScaledVector(g,-z):(v.addScaledVector(g,.5*z),b.addScaledVector(g,-.5*z))}let x=gt.worldToLocal(o[e].clone().add(new M(0,.23*_n.scale.y,0))),y=Mr(x,Yi,Ti)-.26;if(y<0){let R=x.clone().addScaledVector(yo(mo(un.full),x),-y);o[e].add(gt.localToWorld(R).sub(gt.localToWorld(x.clone())))}let S=new xt().copy(n.matrixWorld).invert(),P=l.attributes.position;for(let R=0;R<=e;R++)g.copy(o[R]).applyMatrix4(S),P.setXYZ(R,g.x,g.y,g.z);P.needsUpdate=!0,l.computeBoundingSphere(),g.copy(o[e]).applyMatrix4(S),c.position.copy(g);let A=o[e].clone().sub(o[e-1]).normalize();c.rotation.z=-Math.atan2(A.x,A.y)*.6,c.rotation.x=Math.atan2(A.z,A.y)*.6}),n},backpack:()=>{let n=de(null),e=he("#f59e0b",{roughness:.62,sheen:.3}),t=he("#b45309",{roughness:.6}),i=.6,s=.46,r=.24,o=.47,a=-.312,l=new ot(i,s,r,6,.1);l.translate(0,o,a-r/2),co(l,-1,a,r,.008),F(l,e,n,"item");let h=new ot(.42,.24,.09,4,.04);h.translate(0,o-.07,a-r+.015),F(h,t,n,"item");let c=ho(n,.15,{bg:"#78350f",size:.8,roughness:.6});return c.rotation.y=Math.PI,c.position.set(0,o-.06,a-r-.032),Tn([new M(-.22,o+.17,a-r+.01),new M(-.1,o+.215,a-r*.55),new M(.1,o+.215,a-r*.55),new M(.22,o+.17,a-r+.01)],.008,t,n,!1,24),F(new ot(.03,.05,.012,2,.005),Oe.silver,n,"item").position.set(.22,o+.15,a-r+0),F(new Wt(.06,.016,8,20,Math.PI),t,n,"item").position.set(0,o+s/2-.01,a-r*.45),wh(n,he("#92400e",{roughness:.7}),o-.16,o+.2),n},cape:()=>Ax("#8b5cf6","#6d28d9"),wings:()=>{let n=de(null),e=new hn;e.moveTo(0,0),e.bezierCurveTo(.15,.35,.55,.58,.8,.52),e.quadraticCurveTo(.74,.32,.65,.34),e.quadraticCurveTo(.58,.16,.47,.2),e.quadraticCurveTo(.37,.02,.26,.08),e.quadraticCurveTo(.13,-.08,0,0);let t=new ii(e,{depth:.022,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2});t.translate(0,0,-.011);let i=new Ve({color:"#e0f2fe",roughness:.25,sheen:1,sheenColor:new ve("#bae6fd"),clearcoat:.6,iridescence:.7,transmission:.25,thickness:.05}),s=new ot(.22,.16,.1,3,.045);s.translate(0,.52,-.36),co(s,-1,-.312,.1,.006),F(s,he("#e0f2fe",{roughness:.35,clearcoat:.6}),n,"item");let r=[-1,1].map(o=>{let a=de(n,o*.07,.5,-.41),l=de(a);l.rotation.set(-.62,0,o*.18);let h=F(t,i,l,"item");return h.scale.x=o,a});return Xi(n,o=>{let a=.28+Math.sin(o*4.2)*.2;r[0].rotation.y=a,r[1].rotation.y=-a}),n},jetpack:()=>{let n=de(null),e=he("#334155",{roughness:.4,clearcoat:.5}),t=-.312,i=.47,s=new ot(.5,.4,.09,4,.04);s.translate(0,i,t-.045),co(s,-1,t,.09,.006),F(s,e,n,"item");let r=lt(512,256,(a,l,h)=>{let c=a.createLinearGradient(0,0,l,0);c.addColorStop(0,"#94a3b8"),c.addColorStop(.5,"#e2e8f0"),c.addColorStop(1,"#94a3b8"),a.fillStyle="#cbd5e1",a.fillRect(0,0,l,h),a.fillStyle="#ef4444",a.fillRect(0,h*.06,l,h*.07),a.fillRect(0,h*.87,l,h*.07),go(a,l*.5,h*.5,h*.46,{fg:"#0f172a",dot:"#16a34a"})}),o=new Ve({map:r,metalness:.75,roughness:.28,clearcoat:.6});return[-1,1].forEach(a=>{let l=a*.155,h=t-.09-.075;F(new st(.105,.105,.36,32),o,n,"item").position.set(l,i+.02,h),Sx(.105,.1,.105,he("#ef4444",{roughness:.3,clearcoat:1}),n).position.set(l,i+.2,h),F(new st(.058,.085,.08,20),e,n,"item").position.set(l,i-.2,h);let c=new Qe(new bi(.07,.3,16),new Gt({color:"#fb923c",transparent:!0,opacity:.85,blending:_i,depthWrite:!1}));c.rotation.x=Math.PI,c.position.set(l,i-.38,h),n.add(c);let f=new Qe(new bi(.035,.18,12),new Gt({color:"#fde68a",transparent:!0,opacity:.95,blending:_i,depthWrite:!1}));f.rotation.x=Math.PI,f.position.set(l,i-.33,h),n.add(f),Xi(c,()=>{let u=.8+Math.random()*.45;c.scale.set(1,u,1),f.scale.set(1,.7+Math.random()*.5,1)})}),wh(n,he("#1f2937",{roughness:.6}),i-.14,i+.18),n.userData.hover=!0,n},bumbag:()=>{let n=de(null),e=[];for(let l=0;l<16;l++){let h=l/16*Math.PI*2;e.push(new M(Math.sin(h)*.42,.37,Math.cos(h)*.34))}F(bs(wi,e,{w:.045,t:.014,off:.01,closed:!0,seg:120}),he("#1f2937",{roughness:.6}),n,"item");let t=.31,i=new ot(.34,.17,.12,4,.055);i.translate(0,.35,t+.06),co(i,1,t,.12,.012),F(i,he("#ec4899",{roughness:.5}),n,"item");let s=t+.12+.002;return F(new Xn(.27,.008,.008),he("#9d174d"),n,"item").position.set(0,.395,s-.01),ho(n,.085,{bg:"#ffffff",fg:"#ec4899",dot:"#22c55e",size:.8}).position.set(0,.338,s),F(new ot(.02,.035,.008,2,.004),Oe.silver,n,"item").position.set(.12,.38,s),n},crossbody:()=>{let n=de(null),e=[new M(.3,.8,0),new M(.22,.7,.3),new M(0,.52,.33),new M(-.24,.36,.3),new M(-.42,.3,0),new M(-.24,.38,-.3),new M(.02,.56,-.33),new M(.24,.72,-.28)];F(bs(wi,e,{w:.04,t:.012,off:.01,closed:!0,seg:120}),he("#7c2d12",{roughness:.6}),n,"item").userData.underHead=!0;let t=.27,i=new ot(.25,.2,.08,3,.03);i.translate(-.26,.31,t+.04),co(i,1,t,.08,.012),F(i,he("#a16207",{roughness:.55}),n,"item");let s=bl(Es,Zn,-.26,.36-ws)+.012+.08,r=F(new ot(.25,.1,.02,3,.008),he("#854d0e",{roughness:.55}),n,"item");r.position.set(-.26,.37,s),r.rotation.y=-.35;let o=ho(n,.07,{bg:"#fde68a",fg:"#78350f",dot:"#16a34a",size:.8,round:!0});return o.position.set(-.26,.36,s+.012),o.rotation.y=-.35,n},moneysack:()=>{let n=de(null,.85,0,.3),e=[[.001,0],[.12,.01],[.2,.06],[.23,.15],[.2,.25],[.12,.31],[.06,.34],[.08,.38],[.11,.41],[.001,.42]].map(([r,o])=>new Y(r,o)),t=lt(256,128,(r,o,a)=>{r.fillStyle="#d6b37a",r.fillRect(0,0,o,a),r.fillStyle="#78350f",r.font=`800 ${a*.5}px 'DM Sans', Arial`,r.textAlign="center",r.textBaseline="middle",r.fillText("\xA3",o*.5,a*.58)});F(new Zr(e,36,Math.PI),new Ve({map:t,roughness:.9,sheen:.6}),n,"item").scale.set(1,1,.9);let s=F(new Wt(.065,.015,8,20),he("#a16207",{roughness:.8}),n,"item");return s.rotation.x=Math.PI/2,s.position.y=.345,n.rotation.set(0,-.6,-.05),n.userData.sparkle=!0,n},round:()=>{let n=de(null),e=he("#f59e0b",{roughness:.3,metalness:.3});[-1,1].forEach(s=>{F(new Wt(.125,.02,10,36),e,n,"item").position.set(s*.18,0,.05)});let t=F(new st(.014,.014,.11,8),e,n,"item");t.rotation.z=Math.PI/2,t.position.set(0,.03,.05);let i=new Ve({color:"#fff7ed",transparent:!0,opacity:.12,roughness:0,clearcoat:1});return[-1,1].forEach(s=>{let r=F(new Mi(.115,32),i,n,"item");r.position.set(s*.18,0,.05),r.castShadow=!1}),n},star:()=>{let n=de(null),e=new hn,t=new Vi;for(let o=0;o<10;o++){let a=o/10*Math.PI*2+Math.PI/2,l=o%2?.075:.16,h=Math.cos(a)*l,c=Math.sin(a)*l;o?e.lineTo(h,c):e.moveTo(h,c);let f=o%2?.045:.105,u=Math.cos(a)*f,d=Math.sin(a)*f;o?t.lineTo(u,d):t.moveTo(u,d)}e.holes.push(t);let i=new ii(e,{depth:.025,bevelEnabled:!0,bevelThickness:.01,bevelSize:.008,bevelSegments:2}),s=he("#f472b6",{roughness:.25});[-1,1].forEach(o=>F(i,s,n,"item").position.set(o*.18,0,.03));let r=F(new st(.014,.014,.1,8),s,n,"item");return r.rotation.z=Math.PI/2,r.position.set(0,.02,.045),n},shades:()=>{let n=de(null),e=new hn,t=.28,i=.19,s=.07;e.moveTo(-t/2+s,-i/2),e.lineTo(t/2-s,-i/2),e.quadraticCurveTo(t/2,-i/2,t/2,-i/2+s),e.lineTo(t/2,i/2),e.lineTo(-t/2,i/2),e.lineTo(-t/2,-i/2+s),e.quadraticCurveTo(-t/2,-i/2,-t/2+s,-i/2);let r=new ii(e,{depth:.02,bevelEnabled:!0,bevelThickness:.012,bevelSize:.012,bevelSegments:3}),o=new Ve({color:"#0b0f19",roughness:.04,clearcoat:1,transparent:!0,opacity:.9,metalness:.2});return[-1,1].forEach(l=>F(r,o,n,"item").position.set(l*.18,0,.03)),F(new ot(.62,.035,.03,2,.012),he("#111827",{roughness:.3}),n,"item").position.set(0,.095,.05),n},visor:()=>{let n=de(null),e=new Ve({color:"#22d3ee",emissive:"#0891b2",emissiveIntensity:.7,roughness:.05,transparent:!0,opacity:.55,clearcoat:1,side:ft,depthWrite:!1}),t=F(Ms(1.18,.22,0,.02,Yi,Ti,.055,40,6),e,n,"item"),i=F(Ms(.92,.18,0,-.016,Yh,El,.05,40,6),e,n,"item");t.castShadow=i.castShadow=!1,n.userData.full=t,n.userData.baby=i;let s=new Gt({color:"#ecfeff"}),r=new Qe(Ms(.3,.018,-.3,.07,Yi,Ti,.062,10,1),s);return n.add(r),n.userData.full2=r,n},tophat:(n=un.full)=>{let e=de(null,0,-n.half[1],0),t=he("#111827",{roughness:.4,clearcoat:.5,side:ft}),i=al(72),s=n.half[1]-.1,r=.5,o=i.map(u=>lo(n,u,s,.03)),a=(u,d)=>o.map(g=>new M(g.x*u,d,g.z*u)),h=[[0,1],[.12,.98],[.55,.965],[.9,.995],[.98,1]].map(([u,d])=>a(d,s+u*r));h.push(a(.985,s+r),a(.7,s+r),a(.3,s+r),a(0,s+r)),F(Si(h),t,e,"item"),F(Si([a(1.012,s+.012),a(.995,s+.1)]),he("#dc2626",{roughness:.55,side:ft}),e,"item"),F(new ot(.085,.06,.02,2,.008),Oe.gold,e,"item").position.copy(a(1,s+.056)[36]).add(new M(0,0,.012));let f=F(Th(a(1,s+.004),i,{w:()=>.13,dy:(u,d)=>(.08*Math.pow(Math.sin(d),2)-.012)*u*u,thick:.024}),t,e,"item");return f.castShadow=!0,e},beret:(n=un.full)=>{let e=de(null,0,-n.half[1],0),t=he("#b91c1c",{roughness:.92,clearcoat:0,sheen:1,sheenColor:new ve("#fecaca"),side:ft}),i=c=>n.half[1]-.115+.045*Math.sin(c),s=xs(n,{yb:i,yt:c=>i(c)+.045,off:.024,m:3});F(s.geo,t,e,"item");let r=s.rings[s.rings.length-1],o=Math.max(...r.map(c=>c.y)),l=[[1,0],[1.13,.025],[1.23,.06],[1.25,.1],[1.13,.145],[.8,.18],[.42,.198],[0,.205]].map(([c,f],u)=>r.map(d=>new M(d.x*c+.08*(u/7)*c,tn(d.y,o,Ji(u/3))+f,d.z*c)));return F(Si(l),t,e,"item"),F(new st(.018,.028,.06,10),t,e,"item").position.set(.08,o+.225,0),e},party:(n=un.full)=>{let e=de(null,0,-n.half[1],0),t=lt(256,256,(h,c,f)=>{h.fillStyle="#f472b6",h.fillRect(0,0,c,f),h.fillStyle="#fde047";for(let d=-c;d<c*2;d+=46)h.save(),h.translate(d,0),h.rotate(.6),h.fillRect(0,-f,20,f*3),h.restore();h.fillStyle="#60a5fa";let u=Nh(5);for(let d=0;d<26;d++)h.beginPath(),h.arc(u()*c,u()*f,5,0,7),h.fill()}),i=Zi(n,Math.PI*.4,.74,0),s=yo(mo(n),i),r=de(e);r.position.copy(i).addScaledVector(s,-.018),Ld(r,s);let o=F(new bi(.17,.42,40,1,!0),new Ve({map:t,roughness:.55,clearcoat:.3,side:ft}),r,"item");o.position.y=.21;let a=F(new rt(.055,18,14),he("#fde047",{roughness:.95,clearcoat:0,sheen:1}),r,"item");a.position.y=.43;let l=F(new Wt(.165,.026,10,40),he("#ffffff",{roughness:.95,clearcoat:0,sheen:1}),r,"item");return l.rotation.x=Math.PI/2,l.position.y=.03,Xi(a,h=>{a.position.x=Math.sin(h*3)*.008}),e},chef:(n=un.full)=>{let e=de(null,0,-n.half[1],0),t=n.screenTop,i=he("#f8fafc",{roughness:.9,clearcoat:0,sheen:.8,sheenColor:new ve("#ffffff"),side:ft}),s=f=>t+.035-.07*(1-Math.cos(f))/2,r=xs(n,{yb:s,yt:f=>s(f)+.15,off:.03,m:6});F(r.geo,i,e,"item");let o=r.rings[r.rings.length-1],a=Math.max(...o.map(f=>f.y)),l=r.A,h=[[1,0],[1.1,.05],[1.2,.15],[1.23,.26],[1.15,.36],[.93,.43],[.56,.47],[.22,.485],[0,.49]],c=h.map(([f,u],d)=>o.map((g,_)=>{let m=1+.05*Math.sin(l[_]*9)*Math.sin(Math.PI*d/(h.length-1));return new M(g.x*f*m,tn(g.y,a,Math.min(1,d/2))+u,g.z*f*m)}));return F(Si(c),i,e,"item"),Tn(r.rings[0],.014,he("#e2e8f0",{roughness:.9}),e,!0,144),e},flowercrown:(n=un.full)=>{let e=de(null,0,-n.half[1],0),t=al(64),i=t.map(a=>lo(n,a,n.half[1]-.13,.026)),s=he("#16a34a",{roughness:.7});Tn(i,.02,s,e,!0,128);let r=he("#22c55e",{roughness:.6});for(let a=2;a<64;a+=5){let l=i[a],h=i[(a+1)%64],c=F(new rt(1,12,8),r,e,"item");c.position.copy(l).add(new M(0,.012,0)),c.scale.set(.045,.012,.022),c.lookAt(h.clone().add(new M(0,.04,0)))}let o=["#f9a8d4","#fde047","#ffffff","#c4b5fd","#fb7185","#fde047","#f9a8d4","#ffffff","#c4b5fd"];return o.forEach((a,l)=>{let h=i[Math.round(l*64/o.length)%64],c=new M(h.x,0,h.z).normalize().add(new M(0,.75,0)).normalize(),f=de(e);f.position.copy(h).addScaledVector(c,.012),f.quaternion.setFromUnitVectors(new M(0,0,1),c);for(let u=0;u<5;u++){let d=u/5*Math.PI*2,g=F(new rt(.035,12,10),he(a,{roughness:.5,sheen:1}),f,"item");g.position.set(Math.cos(d)*.038,Math.sin(d)*.038,0),g.scale.z=.45}F(new rt(.022,10,8),he("#f59e0b"),f,"item").position.z=.012}),e},puffer_collar:()=>{let n=F(new Wt(.31,.075,16,40),he("#0ea5e9",{roughness:.4,clearcoat:.7}),null,"item");return n.rotation.x=Math.PI/2,n.position.set(0,.77,.01),n.scale.set(1.2,1.05,1),n},medal:()=>{let n=de(null);[-1,1].forEach(i=>{let s=F(new ot(.07,.3,.012,2,.004),he(i<0?"#2563eb":"#dc2626",{roughness:.6}),n,"item");s.position.set(i*.06,.63,.335),s.rotation.z=i*.38});let e=lt(256,256,(i,s,r)=>{let o=i.createRadialGradient(s*.4,r*.35,10,s/2,r/2,s/2);o.addColorStop(0,"#fff3c4"),o.addColorStop(.6,"#f5c542"),o.addColorStop(1,"#b7791f"),i.fillStyle=o,i.fillRect(0,0,s,r),i.fillStyle="#7c4a03",i.font=`800 ${r*.55}px -apple-system, Arial, sans-serif`,i.textAlign="center",i.textBaseline="middle",i.fillText("1",s/2,r*.54)}),t=F(new st(.085,.085,.02,40),[Oe.gold,new Ve({map:e,metalness:.8,roughness:.25,clearcoat:.7}),Oe.gold],n,"item");return t.rotation.x=Math.PI/2,t.position.set(0,.47,.345),n.userData.sparkle=!0,n},pearls:()=>{let n=de(null),e=new Ve({color:"#fdf8f2",roughness:.15,clearcoat:1,sheen:1,sheenColor:new ve("#fbcfe8"),iridescence:.4});for(let t=0;t<30;t++){let i=t/30*Math.PI*2,s=Math.max(0,Math.cos(i));F(new rt(.024,14,10),e,n,"item").position.set(Math.sin(i)*.31,.765-.15*Math.pow(s,1.6),Math.cos(i)*.3+.04)}return n},bandana:()=>{let n=de(null),e=lt(256,256,(l,h,c)=>{l.fillStyle="#dc2626",l.fillRect(0,0,h,c),l.fillStyle="#ffffff";for(let f=12;f<c;f+=32)for(let u=f/32%2*16;u<h;u+=32)l.beginPath(),l.arc(u,f,5,0,7),l.fill();l.strokeStyle="#fff",l.lineWidth=4,l.strokeRect(10,10,h-20,c-20)}),t=new hn;t.moveTo(-.24,0),t.lineTo(.24,0),t.lineTo(0,-.24),t.closePath();let i=new Qr(t,8),s=i.attributes.uv,r=i.attributes.position;for(let l=0;l<r.count;l++){s.setXY(l,r.getX(l)/.48+.5,-r.getY(l)/.24);let h=r.getX(l),c=r.getY(l);r.setZ(l,-.06*(h*h)/.06+.02*(c/-.24))}i.computeVertexNormals();let o=F(i,new Ve({map:e,roughness:.85,side:ft}),n,"item");o.position.set(0,.74,.34),o.rotation.x=-.18;let a=F(new Wt(.33,.03,10,40),new Ve({map:e,roughness:.85}),n,"item");return a.rotation.x=Math.PI/2,a.scale.set(1.08,.9,1),a.position.y=.76,n},phone:()=>{let n=de(null),e=F(new ot(.13,.24,.018,3,.012),he("#111827",{roughness:.25,clearcoat:1,metalness:.3}),n,"item"),t=document.createElement("canvas");t.width=128,t.height=240;let i=t.getContext("2d"),s=new fs(t);s.colorSpace=Pt;let r=f=>{i.fillStyle="#0b1220",i.fillRect(0,0,128,240),i.fillStyle="#121b2c",i.fillRect(8,14-f%60,112,44),i.fillStyle="#34d399",i.font="700 16px -apple-system, Arial",i.fillText("\xA3128",16,42-f%60),i.strokeStyle="#34d399",i.lineWidth=3,i.beginPath();for(let u=0;u<10;u++)i.lineTo(10+u*12,150-(u*7+Math.sin(u+f*.05)*6)-f%60*.3);i.stroke();for(let u=0;u<4;u++)i.fillStyle="#18233a",i.fillRect(8,168+u*22-f%22,112,16);s.needsUpdate=!0};r(0),n.userData.drawScreen=r;let o=document.createElement("canvas");o.width=192,o.height=130;let a=o.getContext("2d");n.userData.selfie=(f,u)=>{if(f==="flash"){i.fillStyle="#ffffff",i.fillRect(0,0,128,240),s.needsUpdate=!0;return}if((f==="view"||!n.userData.took)&&(Io(a,192,130,{expr:f==="view"?"big":"wink",col:Co(),glow:.9,t:u}),n.userData.took=f!=="view"),i.fillStyle="#0b1220",i.fillRect(0,0,128,240),f==="view"){let d=i.createLinearGradient(0,0,0,240);d.addColorStop(0,"#1e3a5f"),d.addColorStop(1,"#0f172a"),i.fillStyle=d,i.fillRect(0,20,128,170),i.fillStyle="#e2e8f0",mn(i,16,52,96,90,30),i.fill(),i.drawImage(o,22,64,84,57),i.strokeStyle="rgba(255,255,255,0.5)",i.lineWidth=1;for(let g=1;g<3;g++)i.beginPath(),i.moveTo(g*128/3,20),i.lineTo(g*128/3,190),i.stroke(),i.beginPath(),i.moveTo(0,20+g*170/3),i.lineTo(128,20+g*170/3),i.stroke();i.fillStyle="#ffffff",i.beginPath(),i.arc(64,214,14,0,7),i.fill(),i.strokeStyle="#0b1220",i.lineWidth=3,i.beginPath(),i.arc(64,214,10,0,7),i.stroke()}else{i.fillStyle="#111827",i.fillRect(0,0,128,240),i.fillStyle="#f8fafc",mn(i,12,38,104,140,6),i.fill();let d=i.createLinearGradient(0,46,0,136);d.addColorStop(0,"#38bdf8"),d.addColorStop(1,"#a78bfa"),i.fillStyle=d,i.fillRect(20,46,88,90),i.fillStyle="#e2e8f0",mn(i,30,58,68,64,22),i.fill(),i.drawImage(o,34,68,60,41),i.fillStyle="#0f172a",i.font="700 13px -apple-system, Arial",i.textAlign="center",i.fillText("me + my stash",64,160),i.fillStyle="#fb7185",i.font="700 22px -apple-system, Arial",i.fillText("\u2665 1",64,206)}s.needsUpdate=!0};let l=new Qe(new pn(.115,.215),new Gt({map:s}));l.position.z=-.0095,l.rotation.y=Math.PI,n.add(l),l.userData.part="item";let h=F(new st(.012,.012,.006,16),he("#334155",{roughness:.1}),n,"item");return h.rotation.x=Math.PI/2,h.position.set(-.035,.09,.011),ho(n,.05,{size:.9,fg:"#e2e8f0",dot:"#34d399"}).position.set(0,-.01,.0095),n},icecream:()=>{let n=de(null),e=lt(128,128,(a,l,h)=>{a.fillStyle="#d6a061",a.fillRect(0,0,l,h),a.strokeStyle="#a16207",a.lineWidth=4;for(let c=-l;c<l*2;c+=18)a.beginPath(),a.moveTo(c,0),a.lineTo(c+h,h),a.moveTo(c,h),a.lineTo(c+h,0),a.stroke()},{repeat:[2,1]}),t=F(new bi(.055,.18,28,1,!0),new Ve({map:e,roughness:.8,side:ft}),n,"item");t.rotation.x=Math.PI,t.position.y=-.03;let i=F(new rt(.065,28,20),he("#f9a8d4",{roughness:.6,clearcoat:.3}),n,"item");i.position.y=.085,i.scale.y=.92;let s=F(new rt(.058,28,20),he("#a7f3d0",{roughness:.6,clearcoat:.3}),n,"item");s.position.y=.17,s.scale.y=.9;let r=F(new rt(.02,16,12),he("#dc2626",{roughness:.15,clearcoat:1}),n,"item");r.position.y=.235;let o=F(new rt(.014,10,8),he("#f9a8d4",{roughness:.5}),n,"item");return o.position.set(.05,.05,.02),o.scale.y=1.6,Xi(o,a=>{let l=a*.25%1;o.position.y=.06-l*.07,o.scale.setScalar(l<.9?1:.001),o.scale.y=l<.9?1.6:.001}),n.userData.scoops=[i,s],n},piggy:()=>{let n=de(null),e=he("#f9a8d4",{roughness:.3,clearcoat:.8}),t=he("#db2777",{roughness:.4});F(new rt(.11,32,24),e,n,"item").scale.set(1,.88,1.3);let s=F(new st(.04,.045,.03,24),e,n,"item");s.rotation.x=Math.PI/2,s.position.z=.15,[-1,1].forEach(o=>{F(new rt(.008,8,6),t,n,"item").position.set(o*.014,0,.166);let a=ol(.03,.05,e,n,12);a.position.set(o*.06,.09,.07),a.rotation.z=-o*.4,[-1,1].forEach(l=>{F(new st(.02,.018,.04,12),e,n,"item").position.set(o*.06,-.09,l*.07)})}),[-1,1].forEach(o=>{F(new rt(.01,8,6),he("#111827"),n,"item").position.set(o*.04,.035,.125)});let r=F(new ot(.05,.008,.014,1,.003),he("#111827"),n,"item");return r.position.y=.097,Tn([new M(0,.01,-.14),new M(.02,.04,-.17),new M(-.01,.06,-.17),new M(.01,.05,-.155)],.006,e,n,!1,20),n.rotation.y=.5,n.scale.setScalar(1.15),n},coffee:()=>{let n=de(null),e=F(new st(.075,.058,.2,32,1,!0),he("#f8fafc",{roughness:.75,side:ft}),n,"item"),t=lt(256,64,(o,a,l)=>{o.fillStyle="#92400e",o.fillRect(0,0,a,l),o.fillStyle="#fde68a",o.font="800 30px -apple-system, Arial",o.textAlign="center",o.textBaseline="middle",o.fillText("\u2605 STASH \u2605",a/2,l/2+2)}),i=F(new st(.073,.066,.075,32,1,!0),new Ve({map:t,roughness:.9,side:ft}),n,"item");i.position.y=-.005,i.scale.setScalar(1.015);let s=F(new st(.08,.08,.025,32),he("#1f2937",{roughness:.4}),n,"item");s.position.y=.112;let r=F(new st(.068,.078,.02,32),he("#334155",{roughness:.4}),n,"item");return r.position.y=.13,F(new st(.075,.075,.004,32),he("#3f2a1d"),n,"item").position.y=.098,n.userData.steam=!0,n},receipt:()=>{let n=de(null),e=lt(128,512,(r,o,a)=>{r.fillStyle="#fafaf9",r.fillRect(0,0,o,a),r.fillStyle="#78716c",r.font="700 14px Menlo, monospace",r.fillText("STASH MART",18,26);for(let l=0;l<16;l++)r.fillRect(12,50+l*24,40+Math.random()*30,5),r.fillRect(o-40,50+l*24,26,5);r.fillStyle="#111827",r.font="800 16px Menlo, monospace",r.fillText("TOTAL \xA312",14,a-30)}),t=new pn(.12,.36,1,24),i=t.attributes.position;for(let r=0;r<i.count;r++){let o=i.getY(r);i.setZ(r,Math.max(0,-o-.05)*Math.max(0,-o-.05)*1.6)}t.computeVertexNormals();let s=F(t,new Ve({map:e,roughness:.95,side:ft}),n,"item");return s.position.y=-.17,s.castShadow=!0,n.userData.strip=s,n},guitar:()=>{let n=de(null),e=he("#c2763a",{roughness:.45,clearcoat:.9}),t=he("#3f2a1d",{roughness:.5}),i=new hn;i.absarc(0,-.12,.16,0,Math.PI*2,!1);let s=new hn;s.absarc(0,.1,.12,0,Math.PI*2,!1);let r=new ii(i,{depth:.07,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2,curveSegments:32}),o=new ii(s,{depth:.07,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2,curveSegments:32}),a=de(n,.2,.36,-.335);a.rotation.x=-.34;let l=de(a);l.rotation.set(0,Math.PI,.66),l.scale.setScalar(1.25),F(r,e,l,"item"),F(o,e,l,"item"),F(new Mi(.045,24),he("#1c1008"),l,"item").position.set(0,0,.081),F(new ot(.09,.02,.012,2,.004),t,l,"item").position.set(0,-.16,.083),ho(l,.07,{bg:"#0f172a",size:.82,round:!0}).position.set(.075,-.2,.0805),F(new ot(.05,.42,.03,2,.01),t,l,"item").position.set(0,.42,.05),F(new ot(.07,.1,.03,2,.01),t,l,"item").position.set(0,.67,.05);for(let _=0;_<4;_++)F(new st(.0025,.0025,.62,4),Oe.silver,l,"item").position.set(-.012+_*.008,.25,.083);let g=he("#111827",{roughness:.6});return F(bs(wi,[new M(.34,.3,-.22),new M(.4,.3,.05),new M(.24,.4,.3),new M(0,.55,.32),new M(-.22,.7,.28),new M(-.3,.8,0),new M(-.22,.72,-.28),new M(-.12,.66,-.31)],{w:.05,t:.014,off:.012}),g,n,"item").userData.underHead=!0,n},skateboard:()=>{let n=de(null),e=lt(1024,256,(a,l,h)=>{let c=a.createLinearGradient(0,0,l,0);c.addColorStop(0,"#22d3ee"),c.addColorStop(.5,"#a78bfa"),c.addColorStop(1,"#f472b6"),a.fillStyle=c,a.fillRect(0,0,l,h),go(a,l*.3,h*.5,h*.78,{fg:"#0f172a",dot:"#fde047"}),a.fillStyle="#0f172a",a.font=`800 ${h*.42}px 'DM Sans', 'Arial Black', Arial, sans-serif`,a.textAlign="left",a.textBaseline="middle",a.fillText("STASH",l*.42,h*.54)}),t=de(n,0,.45,-.37);t.rotation.z=.12;let i=new ot(.96,.26,.026,5,.012),s=i.attributes.position;for(let a=0;a<s.count;a++){let l=s.getX(a),h=Math.max(0,Math.abs(l)-.36)/.12;s.setZ(a,s.getZ(a)+h*h*.05)}i.computeVertexNormals();let r=he("#111827",{roughness:.95,clearcoat:0}),o=he("#1f2937");return F(i,[o,o,o,o,r,new Ve({map:e,roughness:.4,clearcoat:.6})],t,"item"),[-1,1].forEach(a=>{F(new ot(.03,.17,.03,2,.008),Oe.silver,t,"item").position.set(a*.3,0,-.03),[-1,1].forEach(h=>{F(new st(.032,.032,.032,20),he("#fde68a",{roughness:.5}),t,"item").position.set(a*.3,h*.095,-.052)})}),wh(n,he("#111827",{roughness:.6}),.32,.6),n},tote:()=>{let n=de(null),e=lt(256,288,(l,h,c)=>{l.fillStyle="#f5f0e6",l.fillRect(0,0,h,c),l.fillStyle="rgba(0,0,0,0.04)";for(let f=0;f<h;f+=3)l.fillRect(f,0,1,c);go(l,h/2,c*.4,h*.5,{bg:"#0f172a",fg:"#ffffff",dot:"#22c55e"}),l.fillStyle="#0f172a",l.font=`800 ${c*.13}px 'DM Sans', 'Arial Black', Arial, sans-serif`,l.textAlign="center",l.textBaseline="middle",l.fillText("STASH",h/2,c*.8)}),t=he("#ece4d4",{roughness:.95}),i=new Ve({map:e,roughness:.95}),s=F(new ot(.26,.29,.06,3,.02),[t,t,t,t,i,i],n,"item");s.position.set(.42,.33,-.37),s.rotation.set(0,.62,.04),s.updateMatrix();let r=new M(-.1,.13,0).applyMatrix4(s.matrix),o=new M(.1,.13,0).applyMatrix4(s.matrix),a=[[.34,.58,-.24],[.3,.66,-.13],[.2,.8,-.02],[.27,.68,-.27],[.35,.58,-.31]].map(([l,h,c])=>To(wi,new M(l,h,c),.02));return F(bs(wi,a,{w:.034,t:.012,off:.012,seg:50}),t,n,"item").userData.underHead=!0,Tn([r,r.clone().lerp(a[0],.5).add(new M(0,.02,0)),a[0]],.012,t,n,!1,12),Tn([o,o.clone().lerp(a[4],.5).add(new M(0,.02,0)),a[4]],.012,t,n,!1,12),n},hearts:()=>{let n=de(null),e=new hn;e.moveTo(0,-.09),e.bezierCurveTo(-.17,0,-.11,.12,0,.05),e.bezierCurveTo(.11,.12,.17,0,0,-.09);let t=new Vi;t.moveTo(0,-.065),t.bezierCurveTo(-.13,0,-.085,.09,0,.03),t.bezierCurveTo(.085,.09,.13,0,0,-.065),e.holes.push(t);let i=new ii(e,{depth:.02,bevelEnabled:!0,bevelThickness:.008,bevelSize:.006,bevelSegments:2,curveSegments:18}),s=he("#ef4444",{roughness:.25}),r=new hn(t.getPoints(24)),o=new Ve({color:"#fb7185",transparent:!0,opacity:.45,roughness:.05,clearcoat:1});[-1,1].forEach(l=>{F(i,s,n,"item").position.set(l*.18,0,.03);let h=F(new Qr(r),o,n,"item");h.position.set(l*.18,0,.04),h.castShadow=!1});let a=F(new st(.012,.012,.12,8),s,n,"item");return a.rotation.z=Math.PI/2,a.position.set(0,.03,.045),n},goggles:()=>{let n=de(null),e=lt(256,64,(r,o,a)=>{let l=r.createLinearGradient(0,0,o,a);l.addColorStop(0,"#f97316"),l.addColorStop(.5,"#facc15"),l.addColorStop(1,"#a855f7"),r.fillStyle=l,r.fillRect(0,0,o,a),r.fillStyle="rgba(255,255,255,0.35)",r.fillRect(o*.1,a*.15,o*.25,a*.12)}),t=F(Ms(1,.28,0,.06,Yi,Ti,.045,40,8),he("#111827",{roughness:.4}),n,"item"),i=F(Ms(.9,.2,0,.06,Yi,Ti,.06,40,8),new Ve({map:e,roughness:.05,metalness:.4,clearcoat:1}),n,"item");t.castShadow=i.castShadow=!1;let s=F(new Wt(.67,.035,10,64),he("#2563eb",{roughness:.7}),n,"item");return s.rotation.x=Math.PI/2,s.scale.set(1,.79,1),s.position.set(0,.06,0),n.userData.onHead=!0,n},fitband:()=>{let n=de(null),e=lt(256,32,(r,o,a)=>{r.fillStyle="#1f2937",r.fillRect(0,0,o,a),r.strokeStyle="#374151",r.lineWidth=2;for(let l=0;l<o;l+=6)r.beginPath(),r.moveTo(l,0),r.lineTo(l+3,a),r.stroke()},{repeat:[3,1]}),t=F(new Wt(.084,.024,12,40),new Ve({map:e,roughness:.95,sheen:.6}),n,"item");t.rotation.x=Math.PI/2,t.scale.set(1,1,1.25),F(new ot(.075,.032,.05,3,.012),he("#0b0f19",{roughness:.3,clearcoat:1}),n,"item").position.set(0,0,.1);let s=F(new pn(.014,.014),mx("#34d399",2.2),n,"item");return s.position.set(.024,.017,.1),s.rotation.x=-Math.PI/2,Xi(s,r=>{s.material.emissiveIntensity=1+Math.max(0,Math.sin(r*7.5))*2.5}),n},beads:()=>{let n=de(null),e=["#f472b6","#fde047","#60a5fa","#34d399","#a78bfa","#fb923c"];for(let i=0;i<14;i++){let s=i/14*Math.PI*2;F(new rt(.022,14,10),he(e[i%e.length],{roughness:.2,clearcoat:1}),n,"item").position.set(Math.cos(s)*.088,0,Math.sin(s)*.088)}return F(new ot(.04,.04,.03,2,.008),he("#ffffff",{roughness:.3}),n,"item").position.set(0,0,.1),n},sport:()=>nl("#a3e635","#0b1220"),classic:()=>nl("#92400e","#fde68a",!0),smart:()=>nl("#111827","led"),diamond:()=>nl("#e5e7eb","gem")};function nl(n,e,t){let i=de(null),s=F(new Wt(.084,.026,10,30),he(n,{roughness:.4,metalness:n==="#e5e7eb"?.9:0}),i,"item");s.rotation.x=Math.PI/2;let r=de(i,0,0,.095);if(e==="led"){let o=F(new ot(.1,.1,.03,2,.02),he("#111827"),r,"item"),a=F(new pn(.075,.075),Oe.led,r,"item");a.position.z=.017}else if(e==="gem"){F(new st(.05,.05,.03,24),Oe.silver,r,"item").rotation.x=Math.PI/2;let o=F(new jr(.045),new Ve({color:"#e0f2fe",roughness:0,metalness:0,clearcoat:1,emissive:"#7dd3fc",emissiveIntensity:.4}),r,"item");o.position.z=.03,i.userData.sparkle=!0}else{let o=F(new st(.055,.055,.03,28),t?Oe.gold:he("#1f2937"),r,"item");o.rotation.x=Math.PI/2;let a=F(new Mi(.045,28),he(e,{roughness:.3}),r,"item");a.position.z=.016}return i}var rp=n=>n==="baby"?un.baby:n==="teen"||n==="grown"?un.pods:un.full;function op(n,e,t=li()){if(n!=="hat")return e;let i=rp(t).key;return e+"@"+(i==="p"&&e!=="headphones"?"f":i)}function il(n,e){if(!Nt.has(n)){let t=e();Nt.set(n,t)}return Nt.get(n)}function Ah(n,e){n.parent!==e&&e.add(n)}var Nn={shell:new ve("#eef2f7"),shade:new ve("#c3ccd9")};function wo(){let n=li(),e=n==="baby",t=c=>!e||Hd.has(c);Nt.forEach(c=>{c.visible=!1}),Zt.visible=!1,Mh.visible=!1;for(let[c]of yl){let f=ce.wear[c];if(!f||!gr[f]||!t(c)||c==="top")continue;let u={hat:vx,glasses:po,neck:Eh,hand:On.holdFix,back:Sd,bag:Td,watch:zn.wrist}[c],d=c==="hat"?il(op(c,f,n),()=>gr[f](rp(n))):il(f,gr[f]);Ah(d,f==="visor"||f==="goggles"?xx:u),f==="goggles"&&(d.scale.setScalar(e?.86:1),d.position.set(0,e?-.05:0,e?-.02:0)),d.visible=!0,f==="visor"&&(d.userData.full.visible=!e,d.userData.full2.visible=!e,d.userData.baby.visible=e)}let i=t("hand")?ce.wear.hand:null,s=i&&ai[i]||{type:"open"};Er(On,s.type,s.r,s),Er(zn,"open"),ce._held=i;let r=null,o=!1,a=!e&&wd[ce.wear.top]?ce.wear.top:null;if(a){let c=wd[a];if(Zt.material=Ex("t:"+a,c),Zt.visible=!0,r=c.sleeve,o=!!c.long,Mh.material.color.set(c.hem||hp(c.base,"#000000",.3)),Mh.visible=!0,a==="hoodie"){let f=il("hoodie_hood",gr.hoodie_hood);Ah(f,yn),f.visible=!0}if(c.extra&&gr[c.extra]){let f=il(c.extra,gr[c.extra]);Ah(f,yn),f.visible=!0}Zt.scale.set(c.puffy?1.08:1.045,c.puffy?1.05:1.035,c.puffy?1.1:1.06)}Eh.position.z=Zt.visible?.035:0,Eh.scale.set(Zt.visible?1.06:1,1,1),[Td,Sd].forEach(c=>c.scale.set(Zt.visible?Zt.scale.x*1.01:1,1,Zt.visible?Zt.scale.z*1.01:1));let l=Wh();Oe.shell.metalness=l.metal?.65:0,Oe.shell.roughness=l.metal?.25:l.gloss?.3:.42,Oe.shell.clearcoat=l.gloss?1:.6,Oe.shell.sheen=l.gloss?.15:.4,Nn.shell.set(l.shell),Nn.shade.set(l.shade),Nn.sleeve=new ve(r||l.shell),Nn.fore=new ve(o?r:l.shell),Nn.longSleeve=o,Rd(Oe.sleeve,!!r),Rd(Oe.fore,o),[On,zn].forEach(c=>{let f=r?1.13:1,u=o?1.1:1;c.upper.scale.set(f,1,f),c.fore.scale.set(u,1,u)}),Nn.leg=new ve(l.shade);let h=t("hat")?ce.wear.hat:null;ce._antennaHidden=!!(h&&Vd.has(h)),ce._hover=!e&&ce.wear.back==="jetpack",Rx(),Cx()}function Rx(){let n=li(),e=n==="baby";Qd.visible=Kh.visible=e,jd.visible=$h.visible=!e,yn.visible=!e,Zd.visible=!e,Jd.visible=e,On.g.visible=zn.g.visible=!e,jh.forEach(t=>{t.visible=n==="teen"||n==="grown"}),bo.visible=!ce._antennaHidden&&n!=="kid",e?(fo.scale.y=.45,fo.position.y=.063,xr.position.y=.15,xr.scale.setScalar(.75)):(fo.scale.y=1,fo.position.y=.14,xr.position.y=.3,xr.scale.setScalar(1)),Ki.visible=n==="grown"&&ce.life!=="dead",Tl.visible=n==="grown"&&!Zt.visible,Ei.position.y=e?.1:.74,gt.position.y=e?.54:.5,e?(po.position.set(0,-.016,.47),po.scale.setScalar(.76)):(po.position.set(0,.02,.5),po.scale.setScalar(1)),Eo.position.z=e?.8:.85,oi.position.set(e?.2:.27,e?.08:.12,e?.4:.42)}function Cx(){let n=yl.map(([e])=>ce.wear[e]).filter(Boolean).map(e=>{var t;return(t=Object.values(Vh).flat().find(i=>i.id===e))==null?void 0:t.name}).filter(Boolean);Bn.setAttribute("aria-label",`Stash, ${ce.stage}, ${Wh().name} shell${n.length?", wearing "+n.join(", "):""}`)}var Lo={glow:ep,heart:lt(128,128,(n,e)=>{n.fillStyle="#fb7185",n.shadowColor="#fb7185",n.shadowBlur=16,n.beginPath(),n.moveTo(e/2,e*.82),n.bezierCurveTo(e*.1,e*.55,e*.12,e*.18,e/2,e*.34),n.bezierCurveTo(e*.88,e*.18,e*.9,e*.55,e/2,e*.82),n.fill()}),spark:lt(64,64,vl([[0,"rgba(255,255,240,1)"],[.2,"rgba(253,224,71,0.9)"],[.55,"rgba(251,146,60,0.25)"],[1,"rgba(251,146,60,0)"]])),star:lt(128,128,(n,e)=>{let t=n.createRadialGradient(e/2,e/2,0,e/2,e/2,e/2);t.addColorStop(0,"rgba(255,255,255,1)"),t.addColorStop(1,"rgba(255,255,255,0)"),n.fillStyle=t,n.beginPath(),n.moveTo(e/2,0),n.quadraticCurveTo(e*.55,e*.45,e,e/2),n.quadraticCurveTo(e*.55,e*.55,e/2,e),n.quadraticCurveTo(e*.45,e*.55,0,e/2),n.quadraticCurveTo(e*.45,e*.45,e/2,0),n.fill()}),z:lt(128,128,(n,e)=>{n.fillStyle="#cbd5e1",n.font=`600 ${e*.8}px Fredoka, 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("z",e/2,e/2)}),plus:lt(256,128,(n,e,t)=>{n.font=`800 ${t*.62}px 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.lineWidth=10,n.strokeStyle="rgba(4,20,14,0.85)",n.strokeText("+10",e/2,t/2),n.fillStyle="#fbbf24",n.fillText("+10",e/2,t/2)})};Lo.note=lt(128,128,(n,e)=>{n.fillStyle="#ffffff",n.beginPath(),n.ellipse(e*.38,e*.72,e*.16,e*.12,-.4,0,7),n.fill(),n.fillRect(e*.5,e*.18,e*.07,e*.55),n.beginPath(),n.moveTo(e*.57,e*.18),n.quadraticCurveTo(e*.85,e*.3,e*.78,e*.48),n.lineTo(e*.57,e*.34),n.fill()});var vo=[];function nn(n,e,t={}){if(vo.length>170)return;let i=new or({map:Lo[n],color:t.color||16777215,transparent:!0,depthWrite:!1,blending:t.add?_i:Fi}),s=new ar(i);s.position.copy(e);let r=t.size||.15;s.scale.set(r*(t.aspect||1),r,1),yt.add(s),vo.push({s,v:(t.v||new M).clone(),g:t.g??0,life:t.life||1,age:0,size:r,aspect:t.aspect||1,grow:t.grow||0,drag:t.drag||0,wob:t.wob||0,ph:Math.random()*6})}function Px(n){for(let e=vo.length-1;e>=0;e--){let t=vo[e];if(t.age+=n,t.age>=t.life){yt.remove(t.s),t.s.material.dispose(),vo.splice(e,1);continue}t.v.y-=t.g*n,t.drag&&t.v.multiplyScalar(1-t.drag*n),t.s.position.addScaledVector(t.v,n),t.wob&&(t.s.position.x+=Math.sin(t.age*6+t.ph)*t.wob*n);let i=t.age/t.life;t.s.material.opacity=i<.15?i/.15:1-Math.pow((i-.15)/.85,2);let s=t.size*(1+t.grow*t.age);t.s.scale.set(s*t.aspect,s,1)}}var ll=[],Ix=new st(.07,.07,.018,28);function wl(n,e=1,t=1){for(let i=0;i<e;i++){let s=new Qe(Ix,Oe.gold);s.castShadow=!0,s.position.copy(n),yt.add(s),ll.push({m:s,v:new M(Re(-.5,.5)*t,Re(2,2.8),Re(.4,.9)),w:new M(Re(4,9),Re(-3,3),Re(-2,2)),age:0,bounced:0})}}function Lx(n){for(let e=ll.length-1;e>=0;e--){let t=ll[e];if(t.age+=n,t.v.y-=6.5*n,t.m.position.addScaledVector(t.v,n),t.m.rotation.x+=t.w.x*n,t.m.rotation.y+=t.w.y*n,t.m.position.y<.01&&(t.m.position.y=.01,t.bounced<2?(t.v.y=-t.v.y*.4,t.v.x*=.6,t.v.z*=.6,t.bounced++):(t.v.set(0,0,0),t.w.multiplyScalar(.9))),t.age>2.2){let i=Math.max(0,1-(t.age-2.2)/.5);t.m.scale.setScalar(i),i<=0&&(yt.remove(t.m),ll.splice(e,1))}}}var uo=null,cl=!0,Dd=!1;function ap(){if(!cl)return null;if(!uo)try{uo=new(window.AudioContext||window.webkitAudioContext)}catch{return null}return uo.state==="suspended"&&uo.resume(),uo}function dt(n,e,t={}){let i=ap();if(!i)return;let s=i.currentTime+(t.delay||0),r=i.createOscillator(),o=i.createGain();r.type=t.type||"sine",r.frequency.setValueAtTime(n,s),t.slide&&r.frequency.exponentialRampToValueAtTime(Math.max(30,n*t.slide),s+e),o.gain.setValueAtTime(1e-4,s),o.gain.exponentialRampToValueAtTime(t.vol||.1,s+(t.attack||.01)),o.gain.exponentialRampToValueAtTime(1e-4,s+e),r.connect(o).connect(i.destination),r.start(s),r.stop(s+e+.05)}var Fe={boop(){dt(520,.16,{slide:1.7}),dt(780,.14,{delay:.07,slide:1.35,vol:.08})},coin(){dt(988,.08,{type:"square",vol:.04}),dt(1319,.28,{type:"square",vol:.04,delay:.07})},up(){[523,659,784,1047].forEach((n,e)=>dt(n,.22,{type:"triangle",vol:.09,delay:e*.08}))},sad(){[392,349,311,262].forEach((n,e)=>dt(n,.42,{type:"triangle",vol:.07,delay:e*.3}))},zap(){dt(160,.22,{type:"sawtooth",vol:.035,slide:.45}),dt(900,.06,{type:"square",vol:.025,delay:.05})},bleep(){dt(1200,.08,{type:"square",vol:.035}),dt(1600,.09,{type:"square",vol:.035,delay:.09})},pick(){dt(660,.08,{type:"triangle",vol:.06}),dt(990,.08,{type:"triangle",vol:.05,delay:.05})},off(){dt(440,1,{vol:.09,slide:.12})},boot(){[262,392,523,784].forEach((n,e)=>dt(n,.2,{vol:.08,delay:.2+e*.13}))},charge(){dt(200,1.2,{type:"sawtooth",vol:.03,slide:4.5})},snore(){dt(130,.7,{vol:.05,slide:.8,attack:.2})},shutter(){dt(2600,.025,{type:"square",vol:.05}),dt(900,.05,{type:"square",vol:.045,delay:.05,slide:.6})},giggle(){[700,820,700,900].forEach((n,e)=>dt(n,.07,{type:"triangle",vol:.06,delay:e*.075}))},whoosh(){dt(300,.5,{type:"sine",vol:.05,slide:3})},slurp(){dt(520,.07,{type:"triangle",vol:.025,slide:1.4})},ahh(){dt(392,.35,{type:"sine",vol:.05,slide:.8})},beat(){dt(90,.12,{type:"sine",vol:.08}),dt(90,.12,{type:"sine",vol:.06,delay:.18})},yawn(){dt(330,.9,{type:"sine",vol:.05,slide:.55,attack:.25})},note(){dt(Ph([523,587,659,784]),.14,{type:"triangle",vol:.04})},step(){dt(140,.05,{type:"sine",vol:.03})},purr(){for(let n=0;n<6;n++)dt(110+n%2*8,.12,{type:"sine",vol:.04,delay:n*.1})}};function lp(){Dd||(Dd=!0,ap())}var C={t:0,blink:0,nextBlink:2,look:new Y,lookTarget:new Y,lastPointer:-10,nextWander:1,squint:0,dizzy:0,taps:[],spin:0,bounceY:0,bounceV:0,scale:Gd.grown,scaleV:0,crt:0,crtOn:!1,boot:0,charge:0,plant:0,plantWiggle:0,deadAt:-1,lean:0,flicker:1,nextZ:0,nextSpark:0,nextCheer:0,hoverY:0,glitchJit:0,sparkle:0,flash:0,surprise:0,idleFace:null,idleFaceT:0,nextIdle:7,wave:0,paused:!1},Dx=["lz","lx","lez","lex","rz","rx","rez","rex"],ri={lz:-.38,lx:0,lez:.18,lex:-.1,rz:.38,rx:0,rez:-.18,rex:-.1},Ud="";function cp(n){let e=Bn.getBoundingClientRect(),t=(n.clientX-e.left)/e.width*2-1,i=-((n.clientY-e.top)/e.height)*2+1;C.lookTarget.set(Rn(t*1.2,-1,1),Rn((i-.15)*1.2,-1,1)),C.lastPointer=C.t}var _r={down:{lz:-.38,lx:0,lez:.18,lex:-.1,rz:.38,rx:0,rez:-.18,rex:-.1},wave:{rz:1.32,rx:0,rez:1.3,rex:0,swing:.32},hold:{lz:-.5,lx:-.2,lez:.08,lex:-1.25},holdLow:{lz:-.5,lx:-.08,lez:.08,lex:-.9},cheer:{lz:-2,lx:0,lez:-.4,lex:0,rz:2,rx:0,rez:.4,rex:0,swing:.14},worried:{lz:-.25,lx:-.6,lez:.5,lex:-.7,rz:.25,rx:-.6,rez:-.5,rex:-.7},low:{lz:-.36,lx:.06,lez:.14,lex:0,rz:.36,rx:.06,rez:-.14,rex:0},critical:{lz:-.38,lx:0,lez:.16,lex:-.05,rz:.6,rx:.12,rez:-.25,rex:0},dead:{lz:-.4,lx:.12,lez:.12,lex:0,rz:.46,rx:.15,rez:-.06,rex:0}};function Ux(n){let e=li(),t=ce.life,i=!!ce.wear.hand&&e!=="baby"&&t!=="dead",s=a=>({..._r[a]}),r={...s("down"),lean:0,headZ:0,headX:0},o=t==="dead"||t==="critical"||t==="glitch"||t==="low";if(t==="dead")r={...s("dead"),lean:-.24,headZ:-.1,headX:.34};else if(t==="critical")r={...s("critical"),lean:-.085,headZ:-.06+Math.sin(n*9)*.01,headX:.12};else if(t==="glitch")r={...s("down"),lean:0,headZ:0,headX:.05},Math.random()<.04&&(C.glitchJit=Re(-.06,.06)),r.headZ+=C.glitchJit;else if(t==="low")r={...s("low"),lean:0,headZ:.05*Math.sin(n*.8),headX:.16};else if(ce.mood==="cheer"){let a=Math.sin(n*9)*_r.cheer.swing;r={...s("cheer"),lean:0,headZ:Math.sin(n*4.5)*.05,headX:-.06},r.lz-=a,r.lez+=a,r.rz+=a,r.rez-=a}else if(ce.mood==="worried")r={...s("worried"),lean:0,headZ:Math.sin(n*13)*.012,headX:.06};else if(e==="teen"||e==="grown"){let a=_r.wave;r.rz=a.rz,r.rx=a.rx,r.rez=a.rez+Math.sin(n*7.5)*a.swing,r.rex=a.rex}if(i&&Object.assign(r,t==="low"||t==="critical"?_r.holdLow:_r.hold),C.wave>0&&!o){let a=_r.wave;r.rz=a.rz,r.rx=a.rx,r.rez=a.rez+Math.sin(n*15)*(a.swing+.06),r.rex=a.rex}return!o&&e!=="baby"&&Ox(r,n),r}function Nx(n){let e=ce.life,t=Co(),i=ce.face,s=1;if(C.crt>0&&C.crtOn)return{expr:"critical",col:"#f87171",glow:1,crt:C.crt,t:n};if(C.boot>0)return{expr:"boot",col:t,glow:1,progress:1-C.boot/1.9,t:n};if(C.charge>0)return{expr:"charge",col:"#34d399",glow:1.2,progress:1-C.charge/1.5,t:n};if(e==="dead")return{expr:"off",col:"#334155",glow:0,t:n};if(C.dizzy>0)return{expr:"dizzy",col:t,glow:1,t:n};if(e==="critical")return{expr:"critical",col:"#f87171",glow:C.flicker,t:n};if(e==="glitch")return{expr:"glitch",col:"#fbbf24",glow:1,t:Math.floor(n*14)};if(C.squint>0)return{expr:"squint",col:t,glow:1.15,t:n,lx:C.look.x,ly:C.look.y};if(C.surprise>0)return{expr:"surprised",col:t,glow:1.1,t:n,lx:C.look.x,ly:C.look.y};if(te.face&&e==="ok")return{expr:te.face,col:t,glow:1.1,blink:te.face==="sip"||te.face==="content"||te.face==="yawn"?0:C.blink,lx:C.look.x,ly:C.look.y,t:n};if(e==="low")return{expr:"sleepy",col:hp(t,"#0b1220",.45),glow:.5,lx:C.look.x*.4,ly:C.look.y*.4,t:n};ce.mood==="worried"?(i="worried",t="#fbbf24"):ce.mood==="cheer"?i="cheer":C.idleFace&&C.idleFaceT>0&&(i=C.idleFace);let r=i==="heart"||i==="star"||i==="sparkle"?Math.floor(n*20)/20:n;return{expr:i,col:t,glow:s,blink:C.blink,lx:C.look.x,ly:C.look.y,t:r}}function hp(n,e,t){return"#"+new ve(n).lerp(new ve(e),t).getHexString()}function Rh(){let n=ce.life;return n==="dead"?"#000000":n==="critical"?"#f87171":n==="glitch"||ce.mood==="worried"&&n!=="low"?"#fbbf24":Co()}function Fn(n,e){let t=new M;gt.getWorldPosition(t);for(let i=0;i<e;i++)nn(n,t.clone().add(new M(Re(-.7,.7),Re(-.6,.6),Re(.2,.6))),{v:new M(Re(-.6,.6),Re(.2,1.2),Re(0,.5)),size:Re(.08,.2),life:Re(.7,1.3),add:!0,color:n==="star"?16708551:16777215})}function Fh(n,e){let t=ce.stage,i=ce.life,s=sl.includes(n.stage)?n.stage:t,r=lx.includes(n.life)?n.life:i,o=["happy","worried","cheer"].includes(n.mood)?n.mood:ce.mood;if(ce.stage=s,ce.life=r,ce.mood=r==="dead"?"happy":o,C.crt=0,C.crtOn=!1,e){r==="dead"&&(C.plant=1,C.deadAt=-10),wo();return}i==="dead"&&r!=="dead"?(C.plant=Math.min(C.plant,.4),C.boot=1.9,Fe.boot(),C.scaleV+=1.4,setTimeout(()=>Fn("star",14),1900)):r==="dead"&&i!=="dead"?(C.crtOn=!0,C.crt=1e-4,C.deadAt=C.t,Fe.off(),setTimeout(()=>Fe.sad(),900)):r==="ok"&&i!=="ok"?(C.charge=1.5,Fe.charge(),setTimeout(()=>{Fe.up(),Fn("star",16),dl(4)},1500)):r!==i&&(r==="low"?Fe.snore():r==="glitch"?Fe.zap():r==="critical"&&(Fe.zap(),setTimeout(()=>Fe.zap(),180))),sl.indexOf(s)>sl.indexOf(t)&&(C.scaleV+=1.6,Fn("star",18),Fe.up(),setTimeout(()=>dl(3),300)),o==="cheer"&&r!=="dead"&&(Fe.up(),Fn("star",10)),wo()}function dl(n){let e=new M;Jh.getWorldPosition(e),li()==="baby"&&gt.getWorldPosition(e),wl(e,n)}function up(n){let e=new M;gt.getWorldPosition(e);let t=lt(256,128,(i,s,r)=>{i.font=`800 ${r*.56}px -apple-system, 'Helvetica Neue', Arial, sans-serif`,i.textAlign="center",i.textBaseline="middle",i.lineWidth=10,i.strokeStyle="rgba(4,20,14,0.85)",i.strokeText(n,s/2,r/2),i.fillStyle="#fbbf24",i.fillText(n,s/2,r/2)});Lo._plus=t,nn("_plus",e.add(new M(0,.7,.4)),{v:new M(0,.6,0),size:.34,aspect:2,life:1.6})}var te={name:null,t:0,dur:0,rightUpright:0,fired:{},lastBeat:-1},Ji=n=>(n=Rn(n,0,1),n*n*(3-2*n));var en=(n,e=.18,t=.2)=>n<e?Ji(n/e):n>1-t?Ji((1-n)/t):1,St=(n,e,t)=>{for(let i in e)typeof e[i]=="number"&&typeof n[i]=="number"&&(n[i]=tn(n[i],e[i],t))};var Al={sip:{dur:3.2,pose:(n,e)=>{let t=en(n,.22,.22);St(e,{lz:-.14,lx:-1.55,lez:.44,lex:-.5,headX:.18,headZ:.08,lean:.03},t),te.headY=-.42*t,te.item={rz:-.2*t,rx:.12*t},te.face=n>.24&&n<.78?"sip":n>=.78?"content":null,n>.3&&n<.74&&te.beat(.13)&&kx()},end:()=>{Fn("star",5),Fe.ahh()}},flip:{dur:1.7,pose:(n,e)=>{let t=n<.16?Ji(n/.16):n<.24?1-Ji((n-.16)/.08):0;St(e,{lex:-1.25+.35*t,lx:-.2+.15*t},1);let i=Rn((n-.22)/.6,0,1);te.item={x:-.35*Math.sin(i*Math.PI),y:Math.sin(i*Math.PI)*.72,rx:i*Math.PI*8},C.lookTarget.set(-.4,.2+Math.sin(i*Math.PI)*.8),C.lastPointer=C.t,te.face=i>0&&i<1?"surprised":n>=.82?"squint":null,te.once("toss",n>.22)&&Fe.coin(),te.once("catch",n>.82)&&(Fe.coin(),C.bounceV+=.6)}},tug:{dur:1.9,pose:(n,e)=>{let t=Math.sin(n*Math.PI*3)*en(n,.1,.25);St(e,{lex:-1.25+.4*t,lx:-.2+.2*t},1),C.lookTarget.set(-.6,.9),C.lastPointer=C.t,te.face="sunny"}},wrist:{dur:2.6,pose:(n,e)=>{let t=en(n,.22,.22);if(St(e,{rz:.32,rx:-1.25,rez:-.9,rex:-.55,headX:.22,headZ:-.05},t),te.headY=.36*t,t>.5&&(C.lookTarget.set(.75,-.7),C.lastPointer=C.t),te.face=n>.25&&n<.8?ce.wear.watch==="fitband"?"calm":"big":null,te.once("read",n>.35))if(ce.wear.watch==="fitband"){let i=new M;zn.wrist.getWorldPosition(i),nn("heart",i.add(new M(0,.1,.1)),{v:new M(0,.5,0),size:.12,life:1.2}),up(`${68+Math.floor(Math.random()*14)} bpm`),Fe.beat()}else C.flash=.6,Fe.bleep()}},stretch:{dur:2.8,pose:(n,e)=>{let t=en(n,.3,.3),i=!!ce._held;St(e,i?{rz:2.2,rx:0,rez:.25,rex:0,headX:-.18,lean:0}:{lz:-2.2,lx:0,lez:-.25,lex:0,rz:2.2,rx:0,rez:.25,rex:0,headX:-.18},t),te.face=n>.2&&n<.75?"yawn":null,te.once("yawn",n>.2)&&Fe.yawn()}},dance:{dur:4.4,pose:(n,e,t)=>{let i=en(n,.1,.12),s=Math.sin(t*9),r=!ce._held;St(e,{rz:1.6+s*.5,rx:0,rez:.7-s*.5,rex:0,headZ:s*.12,lean:s*.05},i),r&&St(e,{lz:-1.6+s*.5,lx:0,lez:-.7-s*.5,lex:0},i),te.bob=Math.abs(s)*.06*i,te.sway=Math.sin(t*4.5)*.35*i,te.face="sunny",te.beat(.42)&&(gt.getWorldPosition(Tt),nn("note",Tt.clone().add(new M(Re(-.6,.6),.4,.3)),{v:new M(Re(-.2,.2),.6,0),size:.16,life:1.4,wob:.6,color:11006928}),Fe.note())}},admire:{dur:2.2,pose:(n,e)=>{let t=en(n,.35,.2);ce._held||St(e,{lz:-.95,lx:0,lez:1.25,lex:.15},t),St(e,{rz:.95,rx:0,rez:-1.25,rex:.15,headX:-.08},t),te.face="squint"}},pet:{dur:1.4,pose:(n,e,t)=>{let i=en(n,.15,.3),s=ce._held?-1:1;St(e,{headZ:s*(.14+Math.sin(t*11)*.04),headX:.12},i),te.face="content",te.beat(.32)&&(gt.getWorldPosition(Tt),nn("heart",Tt.clone().add(new M(Re(-.4,.4),.55,.3)),{v:new M(0,.6,.1),size:.12,life:1.1,wob:.4}))}},scroll:{dur:3.4,pose:(n,e)=>{let t=en(n,.2,.2);St(e,{lz:-.12,lx:-1.15,lez:.6,lex:-.85,headX:.3,headZ:.04},t),te.headY=-.3*t,te.item={ry:Math.PI*t,rx:-.35*t,rz:.25*t},C.lookTarget.set(-.4,-.7),C.lastPointer=C.t,te.face=n>.2&&n<.62?"big":n>=.62&&n<.85?"squint":null;let i=Nt.get("phone");i&&i.userData.drawScreen&&te.beat(.08)&&i.userData.drawScreen(te.t*40),te.once("giggle",n>.62)&&Fe.giggle()}},selfie:{dur:4.6,pose:(n,e,t)=>{let i=en(n,.14,.16),s=Ji((n-.6)/.12);St(e,{lz:-.6,lx:-2.39,lez:.08,lex:-.08,headX:-.1,headZ:-.1,rz:1.2,rx:-.3,rez:1.6,rex:-.25},i*(1-s)),St(e,{lz:-.3,lx:-1.3,lez:.35,lex:-.5,headX:.04,headZ:-.08},i*s),te.headY=-.32*i*(1-s),te.item={rx:-.3*i*(1-s),ry:(-2*(1-s)+Math.PI*s)*i},te.rightUpright=i*(1-s),Er(zn,n>.1&&n<.6?"peace":"open");let r=Nt.get("phone");r&&r.userData.selfie&&te.beat(.06)&&r.userData.selfie(n<.5?"view":n<.56?"flash":"photo",t),te.face=n<.16?null:n<.48?"big":n<.6?"wink":n<.9?"heart":null,te.once("shutter",n>.5)&&zx(),te.once("photo",n>.535)&&Bx(),te.once("giggle",n>.72)&&Fe.giggle()},end:()=>{let n=Nt.get("phone");n&&(n.userData.took=!1,n.userData.drawScreen&&n.userData.drawScreen(0))}},lick:{dur:3,pose:(n,e,t)=>{let i=en(n,.22,.22);St(e,{lz:-.14,lx:-1.56,lez:.44,lex:-.52,headX:.16,headZ:.06},i),te.headY=-.4*i,te.item={rz:-.3*i},te.face=n>.24&&n<.8?"tongue":n>=.8?"content":null;let s=Nt.get("icecream");s&&s.userData.scoops.forEach((r,o)=>{r.scale.x=r.scale.z=1+Math.max(0,Math.sin(t*9+o))*.06*i}),n>.3&&n<.76&&te.beat(.35)&&Fe.slurp()}},shake:{dur:2,pose:(n,e,t)=>{let i=en(n,.15,.25),s=Math.sin(t*28)*i;if(St(e,{lez:.08+.25*s,lex:-1.1+.12*s,lx:-.35,headZ:-.12*i},1),te.item={rz:.3*s},C.lookTarget.set(-.5,-.3),C.lastPointer=C.t,te.face=n>.15&&n<.7?"big":n>=.7?"money":null,n>.15&&n<.7&&te.beat(.11)&&Fe.coin(),te.once("pop",n>.72)){let r=Nt.get("piggy");r&&(r.getWorldPosition(Tt),wl(Tt.clone().add(new M(0,.1,0)),1,.5))}}},read:{dur:3.4,pose:(n,e)=>{let t=en(n,.2,.2);St(e,{lz:-.2,lx:-1.2,lez:.5,lex:-.7,headX:.25},t),te.headY=-.25*t,te.item={rx:-.25*t};let i=Nt.get("receipt");i&&(i.userData.strip.scale.y=1+.6*Ji((n-.1)/.4)*t),C.lookTarget.set(-.35+Math.sin(n*30)*.12,-.7+n*.3),C.lastPointer=C.t,te.face=n>.2&&n<.55?"big":n>=.55&&n<.72?"surprised":n>=.72?"content":null}},sit:{dur:7,pose:(n,e,t)=>{let i=en(n,.14,.14);te.bob=-.17*i,te.legX=-1.35*i,St(e,{lez:.3,lex:-.2,rez:-.3,rex:-.2},ce._held?0:i),St(e,{lz:ce._held?e.lz:-.62,rz:.62,lean:Math.sin(t*.9)*.03,headX:.04+Math.sin(t*.5)*.04},i),te.face=n>.2&&n<.85?"calm":null,te.once("plop",n>.13)&&(Fe.step(),C.bounceV+=.3)}},nod:{dur:3.4,pose:(n,e)=>{let t=Ji(n/.7)*(n<.72?1:0),i=n>=.72?en((n-.72)/.28,.1,.5):0,s=!!ce._held;St(e,{headX:(s?.34:.45)*t-.12*i,headZ:.12*t,lean:.04*t},1),s&&St(e,{lz:-.66,lx:.08,lez:.1,lex:-.55},t),te.face=n<.72?"sleepy":"surprised",te.once("jolt",n>.72)&&(C.bounceV+=1,Fe.bleep()),n<.7&&te.beat(1.1)&&(gt.getWorldPosition(Tt),nn("z",Tt.clone().add(new M(.55,.45,.1)),{v:new M(.12,.35,0),size:.16,life:1.8,grow:.4,wob:.3}))}},hello:{dur:1.8,pose:(n,e,t)=>{let i=en(n,.15,.25);St(e,{rz:1.4,rx:0,rez:1.25+Math.sin(t*16)*.35,rex:0,headZ:-.08},i),te.face="sunny",te.once("hop",n>.1)&&(C.bounceV+=1.3,Fe.boop())}},walk:{dur:6,pose:(n,e,t)=>{let i=en(n,.1,.14),s=Math.sin(n*Math.PI*2)*.5,r=Math.cos(n*Math.PI*2);te.walkX=s*i,te.facing=Math.atan2(r,.35)*.9*i*(r===0?0:1),te.step=t*10,te.stepAmp=.42*i,St(e,{lz:-.38+Math.sin(t*10)*.25,rz:.38+Math.sin(t*10)*.25},ce._held?0:i),ce._held||St(e,{lx:Math.sin(t*10)*.45},i),St(e,{rx:-Math.sin(t*10)*.45},i),te.beat(.31)&&Fe.step()}}},zh={sip:"drink",flip:"coin",tug:"balloon",scroll:"phone",selfie:"phone",lick:"icecream",shake:"piggy",read:"receipt"};function Ri(n,e){let t=Al[n];return!t||zh[n]&&!(ce._held&&ai[ce._held]&&ai[ce._held].kind===zh[n])||te.name&&!e?!1:(te.name&&fp(!0),Object.assign(te,{name:n,t:0,dur:t.dur,face:null,headY:null,item:null,rightUpright:0,bob:0,sway:0,walkX:0,facing:0,step:0,stepAmp:0,legX:0,fired:{},lastBeat:-1}),!0)}function fp(n){let e=Al[te.name];e&&e.end&&!n&&e.end(),Object.assign(te,{name:null,face:null,headY:null,item:null,rightUpright:0,bob:0,sway:0,walkX:0,facing:0,stepAmp:0,legX:0}),Er(zn,"open")}te.once=(n,e)=>!e||te.fired[n]?!1:(te.fired[n]=!0,!0);te.beat=n=>{let e=Math.floor(te.t/n);return e===te.lastBeat?!1:(te.lastBeat=e,!0)};function Ox(n,e){te.name&&Al[te.name].pose(Rn(te.t/te.dur,0,1),n,e)}function Fx(){let n=new Date().getHours(),t=n>=22||n<6?["nod","nod","stretch","sit"]:["stretch","walk","dance","sit"],i=ce._held&&ai[ce._held]?ai[ce._held].kind:null;return i&&t.push(...Array(3).fill({drink:"sip",coin:"flip",balloon:"tug",phone:"scroll",icecream:"lick",piggy:"shake",receipt:"read"}[i]).filter(Boolean)),i==="phone"&&t.push("selfie","selfie"),ce.wear.watch&&t.push("wrist","wrist"),t}var Qh=new gs(16777215,0,2.6,2);yt.add(Qh);function zx(){let n=Nt.get("phone");if(!n)return;n.getWorldPosition(Tt),Qh.position.copy(Tt),C.camFlash=1,Fe.shutter(),nn("glow",Tt.clone(),{size:.9,life:.28,add:!0,color:16777215});for(let t=0;t<6;t++)nn("spark",Tt.clone(),{v:new M(Re(-.6,.6),Re(-.3,.6),Re(0,.5)),size:.06,life:.45,add:!0,drag:3});let e=document.createElement("canvas");e.width=192,e.height=130,Io(e.getContext("2d"),192,130,{expr:"wink",col:Co(),glow:.9,t:C.t}),Lo._photo=lt(220,260,(t,i,s)=>{t.fillStyle="#f8fafc",mn(t,0,0,i,s,10),t.fill();let r=t.createLinearGradient(0,14,0,196);r.addColorStop(0,"#38bdf8"),r.addColorStop(1,"#a78bfa"),t.fillStyle=r,t.fillRect(14,14,i-28,182),t.fillStyle="#e2e8f0",mn(t,40,44,i-80,120,40),t.fill(),t.drawImage(e,50,62,i-100,82),t.fillStyle="#0f172a",t.font="700 22px -apple-system, Arial",t.textAlign="center",t.fillText("me + my stash",i/2,232)})}function Bx(){let n=Nt.get("phone");!n||!Lo._photo||(n.getWorldPosition(Tt),nn("_photo",Tt.clone().add(new M(0,.1,.1)),{v:new M(.12,.42,.2),size:.34,aspect:220/260,life:2.2,drag:1.2,wob:.12}))}function kx(){let n=ce._held&&Nt.get(ce._held);n&&(n.getWorldPosition(Tt),nn("glow",Tt.clone().add(new M(Re(-.03,.03),.16,.02)),{v:new M(0,.25,0),size:.03,life:.6,add:!0,color:16777215}),Fe.slurp())}var pl=new Ga,ml=new Y,vr=null,gn=null;Bn.addEventListener("pointerdown",n=>{vr={x:n.clientX,y:n.clientY,t:performance.now()},lp(),cp(n);let e=Hx(n);gn=e&&e.part==="head"&&ce.life==="ok"?{x:n.clientX,y:n.clientY,dist:0}:null,gn&&(Rt.enabled=!1)});Bn.addEventListener("pointermove",n=>{cp(n),gn&&(gn.dist+=Math.hypot(n.clientX-gn.x,n.clientY-gn.y),gn.x=n.clientX,gn.y=n.clientY,gn.dist>60&&(gn.dist=0,te.name!=="pet"?(Ri("pet",!0),Fe.purr(),Tr("tap",{part:"pat"})):te.t=Math.min(te.t,.4)))});var dp=n=>{vr&&!(gn!=null&&gn.dist)&&Math.hypot(n.clientX-vr.x,n.clientY-vr.y)<10&&performance.now()-vr.t<450&&Vx(n),vr=null,gn=null,Rt.enabled=!0};Bn.addEventListener("pointerup",dp);Bn.addEventListener("pointercancel",dp);function Hx(n){let e=Bn.getBoundingClientRect();ml.set((n.clientX-e.left)/e.width*2-1,-((n.clientY-e.top)/e.height)*2+1),pl.setFromCamera(ml,Bt);let t=pl.intersectObject(_n,!0).filter(r=>!r.object.userData.noHit&&!r.object.isSprite&&!r.object.isLine&&Ts(r.object));if(!t.length)return null;let i=t[0].object,s=null;for(;i&&!s;)s=i.userData.part,i=i.parent;return{part:s||"body",point:t[0].point,object:t[0].object}}function Ts(n){for(;n;){if(!n.visible)return!1;n=n.parent}return!0}function Vx(n){let e=Bn.getBoundingClientRect();ml.set((n.clientX-e.left)/e.width*2-1,-((n.clientY-e.top)/e.height)*2+1),pl.setFromCamera(ml,Bt);let t=pl.intersectObject(_n,!0).filter(r=>!r.object.userData.noHit&&!r.object.isSprite&&!r.object.isLine&&Ts(r.object));if(!t.length)return;let i=t[0].object,s=null;for(;i&&!s;)s=i.userData.part,i=i.parent;Gx(s||"body",t[0].point)}function Gx(n,e){let t=ce.life;Tr("tap",{part:n});let i=C.t;if(C.taps=C.taps.filter(r=>i-r<2.2),C.taps.push(i),t==="dead"){C.plantWiggle=1,dt(220,.4,{vol:.05,slide:.8});return}if(C.taps.length>=5&&t!=="critical"){C.taps=[],C.spin=1,C.dizzy=1.8,Fe.whoosh(),setTimeout(()=>Fe.giggle(),500);return}if(t==="critical"){pp(10),Fe.zap(),C.bounceV+=.6;return}if(t==="glitch"){C.glitchJit=Re(-.2,.2),Fe.zap();return}if(t==="low"){C.squint=.6,Fe.snore();return}if(n==="antenna"){C.flash=1,Fe.bleep(),Fn("star",6);return}if(n==="slot"||n==="body"&&e.y<.9){let r=new M;Jh.getWorldPosition(r),wl(r,1,.6),nn("plus",r.clone().add(new M(0,.15,.2)),{v:new M(0,.7,0),size:.24,aspect:2,life:1.1}),Fe.coin(),C.bounceV+=.9;return}if(n==="arm"){if(ce.wear.watch&&e.x>0&&Ri("wrist",!0))return;C.wave=1.2,Fe.giggle();return}if(n==="item"){let r=ce._held&&ai[ce._held]?ai[ce._held].kind:null,o={drink:"sip",coin:"flip",balloon:"tug",phone:"selfie",icecream:"lick",piggy:"shake",receipt:"read"}[r];if(r==="phone"&&(o=(C.phoneTaps=(C.phoneTaps||0)+1)%2?"selfie":"scroll"),o&&Wx(e)&&Ri(o,!0))return;C.bounceV+=.8,Fe.pick(),Fn("star",5);return}if(n==="plant"){C.bounceV+=.8,Fe.pick(),Fn("star",5);return}C.squint=1.1,C.bounceV+=1.5,Fe.boop();let s=new M;gt.getWorldPosition(s);for(let r=0;r<5;r++)nn("heart",s.clone().add(new M(Re(-.5,.5),Re(.1,.5),.5)),{v:new M(Re(-.3,.3),Re(.7,1.2),.1),size:Re(.1,.17),life:Re(1,1.5),wob:.4})}function Wx(n){let e=ce._held&&Nt.get(ce._held);return e?(e.getWorldPosition(Tt),Tt.distanceTo(n)<.45):!1}function pp(n){let e=new M;jh[1].getWorldPosition(e);for(let t=0;t<n;t++)nn("spark",e.clone().add(new M(.06,.05,.05)),{v:new M(Re(.2,1.4),Re(.4,1.6),Re(-.4,.6)),g:4,size:Re(.04,.09),life:Re(.35,.7),add:!0})}var Tt=new M,Nd=new dn,Xx=new dn,gl=performance.now(),Od=!0,_l=0;function eu(n){let e=Math.min(.05,(n-gl)/1e3);gl=n,C.t+=e,mp(e),jx(e),Rt.update(),ul(),!vs.checked&&C.t>1&&(vs.frames++,vs.time+=e,vs.time>2.5&&(vs.checked=!0,vs.time/vs.frames>.024&&(An=null,wn=null,sn.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5)),tu()))),Od&&(Od=!1,Tr("ready",{ms:Math.round(performance.now())})),_l=C.paused?0:requestAnimationFrame(eu)}function mp(n){let e=C.t,t=ce.life,i=li(t);if(["squint","dizzy","spin","boot","charge","wave","flash","plantWiggle","surprise","idleFaceT"].forEach(D=>{C[D]>0&&(C[D]=Math.max(0,C[D]-n*(D==="spin"?1.25:D==="flash"?2.5:1)))}),C.crtOn&&(C.crt=Math.min(1,C.crt+n/.9),C.crt>=1&&(C.crtOn=!1,C.crt=0)),C.nextBlink-=n,C.nextBlink<=0&&(C.blinkT=.16,C.nextBlink=Re(2,5.2),Math.random()<.2&&(C.nextBlink=.25)),C.blinkT>0?(C.blinkT-=n,C.blink=Math.sin(Rn(1-C.blinkT/.16,0,1)*Math.PI)):C.blink=0,C.nextIdle-=n,C.nextIdle<=0&&(C.nextIdle=Re(8,15),t==="ok"&&ce.mood==="happy"&&!Ih)){let D=Math.random();i!=="baby"&&!te.name&&D<.55?Ri(Ph(Fx())):D<.66?C.squint=.9:D<.8?(C.idleFace=Ph(["calm","smirk","tongue","kawaii"].filter(v=>v!==ce.face)),C.idleFaceT=1.4):D<.9&&i!=="baby"?C.wave=1.1:(C.surprise=.7,C.bounceV+=.7)}e-C.lastPointer>3&&(C.nextWander-=n,C.nextWander<=0&&(C.lookTarget.set(Re(-.7,.7),Re(-.4,.5)),C.nextWander=Re(1.6,3.6)));let s=t!=="dead";C.look.x=Xt(C.look.x,s?C.lookTarget.x:0,6,n),C.look.y=Xt(C.look.y,s?C.lookTarget.y:0,6,n);let r=Gd[i];C.scaleV+=(r-C.scale)*120*n,C.scaleV*=Math.exp(-9*n),C.scale+=C.scaleV*n,C.bounceV+=-C.bounceY*160*n,C.bounceV*=Math.exp(-7*n),C.bounceY+=C.bounceV*n;let o=ce.mood==="cheer"&&t!=="dead"&&!xd()?Math.abs(Math.sin(e*4.5))*.12:0,a=ce._hover&&t!=="dead"?.16+Math.sin(e*2.2)*.05:0;C.hoverY=Xt(C.hoverY,a,3,n);let l=Math.sin(e*(t==="low"?1.2:2.1))*(Ih?.004:.012),h=1-Rn(C.bounceV*.02,-.06,.06);_n.scale.set(C.scale/Math.sqrt(h),C.scale*h,C.scale/Math.sqrt(h)),_n.position.y=Math.max(0,C.bounceY)+o+C.hoverY,_n.rotation.y=(C.spin>0?(1-C.spin)*Math.PI*2:0)+(C.facing||0),yn.scale.y=1+l,Ei.position.y=(i==="baby"?.1:.74)+l*.6,te.name&&(te.t+=n,(te.t>=te.dur||t!=="ok")&&fp(t!=="ok"));let c=Ux(e),f=t==="dead"?2.5:9;Dx.forEach(D=>{ri[D]=Xt(ri[D],c[D],f,n)}),On.g.rotation.set(ri.lx,0,ri.lz),On.elbow.rotation.set(ri.lex,0,ri.lez),zn.g.rotation.set(ri.rx,0,ri.rz),zn.elbow.rotation.set(ri.rex,0,ri.rez),[On,zn].forEach(D=>{let v=D===On?ce._held&&i!=="baby"&&t!=="dead"?1:0:te.rightUpright||0;D.upright=Xt(D.upright,v,10,n),Nd.copy(D.g.quaternion).multiply(D.elbow.quaternion).invert(),D.handUp.quaternion.copy(Xx).slerp(Nd,D.upright)}),Zt.visible&&(rl.normal.set(0,1,0),rl.constant=-fl,rl.applyMatrix4(yn.matrixWorld));let u=t==="ok"&&!te.name?Math.sin(e*.7)*.018:0;C.lean=Xt(C.lean,c.lean+u,t==="dead"?1.6:5,n),$i.rotation.z=C.lean;let d=t==="dead"?1.6:7;Ei.rotation.z=Xt(Ei.rotation.z,c.headZ,d,n),Ei.rotation.x=Xt(Ei.rotation.x,c.headX+(s?-C.look.y*.12:0),d,n),gt.rotation.y=Xt(gt.rotation.y,te.headY!==null&&te.headY!==void 0?te.headY:s?C.look.x*.28:0,6,n),C.walkX=Xt(C.walkX||0,te.walkX||0,4,n),C.facing=Xt(C.facing||0,te.facing||0,5,n),_n.position.x=C.walkX,_n.position.y+=C.bob=Xt(C.bob||0,te.bob||0,6,n),C.legX=Xt(C.legX||0,te.legX||0,6,n),_x.forEach((D,v)=>{D.rotation.x=Math.sin((te.step||0)+v*Math.PI)*(te.stepAmp||0)+C.legX}),$i.rotation.y=te.sway||0;let g=ce._held&&Nt.get(ce._held);if(g){let D=te.item||{};g.position.set(D.x||0,(g.userData.baseY||0)+(D.y||0),D.z||0),g.rotation.set(D.rx||0,D.ry||0,D.rz||0)}{let D=Ei.rotation.z+$i.rotation.z,v=Ei.rotation.x,b=_n.position.y,L=C.antPrev?{z:D-C.antPrev.z,x:v-C.antPrev.x,y:b-C.antPrev.y}:{z:0,x:0,y:0};C.antPrev={z:D,x:v,y:b},C.antV=C.antV||{z:0,x:0},C.ant=C.ant||{z:0,x:0};let z=t==="dead"?-.9:Math.sin(e*3)*.03,J=0;C.antV.z+=-L.z*40+(z-C.ant.z)*120*n,C.antV.x+=-L.x*40-L.y*12+(J-C.ant.x)*120*n,C.antV.z*=Math.exp(-6*n),C.antV.x*=Math.exp(-6*n),C.ant.z=Rn(C.ant.z+C.antV.z*n,-1,1),C.ant.x=Rn(C.ant.x+C.antV.x*n,-.6,.6),bo.rotation.z=C.ant.z,bo.rotation.x=C.ant.x}$h.position.x=Kh.position.x=t==="glitch"&&Math.random()<.15?Re(-.01,.01):0;let _=t==="dead",m=_?qx.set(ao.shell):Nn.shell;Oe.shell.color.lerp(m,1-Math.exp(-4*n)),Oe.shade.color.lerp(_?Yx.set(ao.shade):Nn.shade,1-Math.exp(-4*n)),Oe.sleeve.color.lerp(_&&!Zt.visible?Zx.set(ao.shell):Nn.sleeve,1-Math.exp(-6*n)),Oe.fore.color.lerp(_&&!(Zt.visible&&Nn.longSleeve)?$x.set(ao.shell):Nn.fore,1-Math.exp(-6*n)),Oe.leg.color.lerp(_?Jx.set(ao.shade):Nn.leg,1-Math.exp(-6*n));let p=Rh();yr.set(p),C.camFlash>0&&(C.camFlash=Math.max(0,C.camFlash-n*4.5)),Qh.intensity=(C.camFlash||0)*9,sn.toneMappingExposure=.86+(C.camFlash||0)*.55;let x=i==="grown"?2.6:1.6;t==="low"&&(x=.8),_&&(x=0),C.flash>0&&(x+=C.flash*6),t==="critical"&&(Math.random()<.08?C.flicker=Re(.15,1):C.flicker=Xt(C.flicker,1,4,n),x*=C.flicker),Oe.led.emissive.copy(yr),Oe.led.emissiveIntensity=x,Uh.emissive.copy(yr),Uh.emissiveIntensity=_?0:x*.55,Ki.material.color.copy(yr),Ki.material.opacity=(t==="low"?.4:.9)+C.flash*.6,Ki.scale.setScalar(.5+Math.sin(e*3)*.04+C.flash*.5),Ss.material.color.copy(yr),Ss.material.opacity=_?0:.7,Ss.visible=!_,Eo.color.copy(yr),Eo.intensity=_?0:(t==="low"?.35:.9)*(t==="critical"?C.flicker:1),Sl.emissiveIntensity=_?.6:t==="low"?.85:1.3;let y=Nx(e),S=[y.expr,y.col,(y.glow||0).toFixed(2),Math.round((y.lx||0)*30),Math.round((y.ly||0)*30),Math.round((y.blink||0)*12),y.crt?y.crt.toFixed(3):0,y.progress?y.progress.toFixed(2):0,y.expr==="glitch"||y.expr==="dizzy"?y.t.toFixed(2):0,y.mask||"",y.fangs?1:0].join("|");S!==Ud&&(Ud=S,Io(gx,Zh,Yd,y),xo.needsUpdate=!0);let P=_&&e-C.deadAt>1.4?1:0;C.plant=Xt(C.plant,P,P?1.3:4,n),oi.visible=C.plant>.01,So.visible=oi.visible;let A=C.plant<1?1-Math.pow(1-C.plant,3):1;if(oi.scale.setScalar(Math.max(.001,A*(i==="baby"?.75:1))),oi.rotation.z=Math.sin(e*1.4)*.05+Math.sin(e*18)*.12*C.plantWiggle,So.scale.setScalar(Math.max(.001,A)),t==="low"&&e>C.nextZ&&(C.nextZ=e+1.3,gt.getWorldPosition(Tt),nn("z",Tt.clone().add(new M(.55,.45,.1)),{v:new M(.12,.35,0),size:.18,life:2.2,grow:.4,wob:.3})),t==="critical"&&e>C.nextSpark&&(C.nextSpark=e+Re(.4,1.4),pp(6),Math.random()<.4&&Fe.zap()),ce.mood==="cheer"&&!xd()&&t!=="dead"&&e>C.nextCheer&&(C.nextCheer=e+.9,gt.getWorldPosition(Tt),wl(Tt.clone().add(new M(0,.6,0)),1,1.4)),ce._held==="coffee"&&e>(C.nextSteam||0)){C.nextSteam=e+.5;let D=Nt.get("coffee");D&&Ts(D)&&(D.getWorldPosition(Tt),nn("glow",Tt.clone().add(new M(Re(-.02,.02),.17,0)),{v:new M(Re(-.03,.03),.18,0),size:.07,life:1.8,grow:1.2,wob:.2,color:13358561}))}C.sparkle-=n,C.sparkle<=0&&(C.sparkle=.35,Nt.forEach(D=>{if(D.visible&&D.userData.sparkle&&Ts(D)){let v=new vi().setFromObject(D);v.isEmpty()||nn("star",new M(Re(v.min.x,v.max.x),Re(v.min.y,v.max.y),v.max.z+.02),{size:Re(.05,.1),life:.5,add:!0})}}));let R=Wh().id==="black"&&!_;Dh.intensity=Xt(Dh.intensity,_?.6:.85,3,n),_o.color.lerp(_?Fd.set("#94a3b8"):Fd.set("#7dd3fc"),1-Math.exp(-3*n)),_o.intensity=Xt(_o.intensity,R?2.6:1.7,3,n),Ai.intensity=Xt(Ai.intensity,_?1.7:2.3,3,n),qd.color.lerp(_?zd.set("#64748b"):zd.set(Rh()==="#000000"?"#34d399":Rh()),1-Math.exp(-3*n)),Xh.classList.toggle("dead",_),yt.background=_?Lh.dead:Lh.live,Ml.scale.setScalar(C.scale*(1-Math.min(.5,_n.position.y))),np.forEach(D=>D.fn(e,n)),Px(n),Lx(n)}var qx=new ve,Yx=new ve,Zx=new ve,Jx=new ve,Fd=new ve,zd=new ve,$x=new ve,yr=new ve,Ao=5;function tu(){let n=Xh.getBoundingClientRect(),e=Math.max(1,n.width),t=Math.max(1,n.height);sn.setSize(e,t,!1),Bt.aspect=e/t;let i=Math.tan(qa.degToRad(Bt.fov/2)),s=1.9/i,r=1.25/(i*Bt.aspect),o=Math.max(s,r),a=Bt.position.clone().sub(Rt.target),l=a.length();a.setLength(l*(o/Ao)),Bt.position.copy(Rt.target).add(a),Ao=o,Rt.minDistance=o*.5,Rt.maxDistance=o*1.7,Bt.updateProjectionMatrix(),An&&(An.setPixelRatio(sn.getPixelRatio()),An.setSize(e,t)),wn&&(wn.setPixelRatio(sn.getPixelRatio()),wn.setSize(e,t)),C.paused&&ul()}new ResizeObserver(tu).observe(Xh);var Kx={hat:"head",glasses:"head",top:"body",neck:"body",bag:"body",hand:"body",watch:"body",back:"back"},pt={on:!1,t:0,fromT:new M,toT:new M,from:new Yn,to:new Yn};function Ro(n){if(gp=n||"all",Sr=0,Ih)return;li(ce.life)==="baby"&&n!=="all"&&(n="head");let t=new M,i=new Yn().setFromVector3(Bt.position.clone().sub(Rt.target)),s=1,r=Math.abs(i.theta)>1.1?.3*Math.sign(i.theta||1):i.theta,o=1.42;n==="head"?(gt.getWorldPosition(t),t.y+=.04,s=.64):n==="body"?(Mo.getWorldPosition(t),t.y+=.08,s=.56,o=1.4):n==="back"?(Mo.getWorldPosition(t),t.y+=.26,s=.86,r=2.45,o=1.32):(t.set(0,.9,0),r=.18,o=1.45),pt.fromT.copy(Rt.target),pt.toT.copy(t),pt.from.copy(i),pt.to.set(Ao*s,o,r);let a=pt.to.theta-pt.from.theta;for(;a>Math.PI;)a-=Math.PI*2;for(;a<-Math.PI;)a+=Math.PI*2;pt.to.theta=pt.from.theta+a,pt.t=0,pt.on=!0}function jx(n){if(Sr&&C.t>Sr&&Ro(gp),!pt.on)return;pt.t=Math.min(1,pt.t+n/.9);let e=pt.t<.5?2*pt.t*pt.t:1-Math.pow(-2*pt.t+2,2)/2;Rt.target.lerpVectors(pt.fromT,pt.toT,e);let t=new Yn(tn(pt.from.radius,pt.to.radius,e),tn(pt.from.phi,pt.to.phi,e),tn(pt.from.theta,pt.to.theta,e));Bt.position.copy(Rt.target).add(new M().setFromSpherical(t)),pt.t>=1&&(pt.on=!1)}var gp="all",Sr=0;Bn.addEventListener("pointerdown",()=>{pt.on=!1,Sr=0});Bn.addEventListener("pointerup",()=>{Sr=C.t+5});function Mr(n,e,t){let i=Math.abs(n.x)-(e[0]-t),s=Math.abs(n.y)-(e[1]-t),r=Math.abs(n.z)-(e[2]-t),o=Math.max(i,0),a=Math.max(s,0),l=Math.max(r,0);return Math.sqrt(o*o+a*a+l*l)+Math.min(Math.max(i,Math.max(s,r)),0)-t}var Ch=(n,e,t)=>Math.hypot(n.x,n.y-Rn(n.y,-t/2,t/2),n.z)-e;function Qx(n=["hand"],e={}){yt.updateMatrixWorld(!0);let t=[];if(e.hand){let l=On,h=c=>f=>(f.length()-1)*Math.min(c.x,c.y,c.z);t.push({name:"palm",m:l.palm,sdf:h(l.palm.scale)}),l.fingers.children.forEach((c,f)=>{let{radius:u,tube:d,arc:g}=c.geometry.parameters;t.push({name:"finger"+f,m:c,sdf:_=>{let m=Math.atan2(_.y,_.x);return m<0&&(m+=Math.PI*2),m<=g?Math.hypot(Math.hypot(_.x,_.y)-u,_.z)-d:Math.min(Math.hypot(_.x-u,_.y,_.z),Math.hypot(_.x-u*Math.cos(g),_.y-u*Math.sin(g),_.z))-d}})}),t.push({name:"thumb",m:l.thumb.children[0],sdf:c=>Ch(c,.024,.036)})}e.arms&&[On,zn].forEach((l,h)=>{t.push({name:"upper"+h,m:l.upper,sdf:c=>Ch(c,.074,.12)}),t.push({name:"fore"+h,m:l.fore,sdf:c=>Ch(c,.068,.1)})}),li()==="baby"?t.push({name:"head",m:Qd,sdf:l=>Mr(l,[.56,.54,.49],.48)}):(t.push({name:"head",m:jd,sdf:l=>Mr(l,[.64,.54,.5],.4)}),t.push({name:"body",m:Mo,sdf:l=>Mr(l,[.4,.3,.31],.24)}),jh.forEach((l,h)=>{Ts(l)&&t.push({name:"pod"+h,m:l,sdf:c=>c.length()-.135})}));let s=[],r=new xt,o=new M,a={};for(let l of n){let h=ce.wear[l],c=op(l,h);if(!h||!Nt.has(c))continue;let f=Nt.get(c);if(!Ts(f))continue;let u=null;f.traverse(d=>{if(!d.isMesh||!d.visible||!d.geometry||!d.geometry.attributes.position)return;let g=d.geometry.attributes.position;for(let _ of t)if(!(d.userData.underHead&&_.name==="head")){r.copy(_.m.matrixWorld).invert();for(let m=0;m<g.count;m+=2){o.fromBufferAttribute(g,m).applyMatrix4(d.matrixWorld).applyMatrix4(r);let p=_.sdf(o);p<-(e.tol??.004)&&(!u||p<u.depth)&&(u={item:h,part:_.name,depth:+p.toFixed(3)}),e.gaps&&p<(a[_.name]??9)&&(a[_.name]=p)}}}),u&&s.push(u)}return e.gaps?{out:s,gaps:Object.fromEntries(Object.entries(a).map(([l,h])=>[l,+h.toFixed(3)]))}:s}function e1(n,e=1/30){for(let t=0;t<n;t+=e)C.t+=e,mp(e)}function Bh(n,e={}){if(!n||typeof n!="object")return;let t=JSON.stringify({c:ce.colour,l:ce.led,f:ce.face,w:ce.wear});if(hl.some(s=>s.id===n.colour)&&(ce.colour=n.colour),br.some(s=>s.id===n.led)&&(ce.led=n.led),Hh.some(s=>s.id===n.face)&&(ce.face=n.face),n.wear&&typeof n.wear=="object"){let s={...Gh};for(let[r]of yl){let o=n.wear[r];o&&(Vh[r]||[]).some(a=>a.id===o)&&(s[r]=o)}ce.wear=s}let i=t!==JSON.stringify({c:ce.colour,l:ce.led,f:ce.face,w:ce.wear});if(wo(),i&&!e.quiet){if(C.bounceV+=.8,Fn("star",6),Fe.pick(),e.slot&&setTimeout(()=>Ro(Kx[e.slot]||"all"),60),e.slot&&ce.wear[e.slot]&&ce.life==="ok"&&li()!=="baby"){let s=e.slot==="hand"&&ai[ce.wear.hand]?ai[ce.wear.hand].kind:null,r={drink:"sip",coin:"flip",balloon:"tug",phone:"selfie",icecream:"lick",piggy:"shake",receipt:"read"}[s];setTimeout(()=>Ri(r||(e.slot==="watch"?"wrist":"admire"),!0),700)}ce.wear.back==="jetpack"&&e.slot==="back"&&Fe.whoosh(),e.kind==="led"&&(C.flash=1),e.kind==="face"&&(C.squint=0,C.idleFaceT=0)}}var Bd={buy:()=>{Fe.coin(),setTimeout(()=>Fe.up(),120),Fn("star",18),C.bounceV+=1.4,C.spin=1,dl(3)},earn:n=>{Fe.coin(),dl(Math.min(6,Math.max(1,Math.round((n&&n.points||10)/10)))),n&&n.points&&up("+"+n.points),C.bounceV+=1,C.squint=.8},cheer:()=>{let n=ce.mood;ce.mood="cheer",Fe.up(),Fn("star",12),setTimeout(()=>{ce.mood==="cheer"&&(ce.mood=n==="cheer"?"happy":n)},2600)},wave:()=>{C.wave=1.4,Fe.giggle()},spin:()=>{C.spin=1,C.dizzy=1.4,Fe.whoosh(),setTimeout(()=>Fe.giggle(),500)},surprise:()=>{C.spin=1,Fn("star",14),Fe.up(),C.bounceV+=1.3},dance:()=>Ri("dance",!0),act:n=>n&&Ri(n.action,!0),shake:()=>{C.bounceV+=.5,dt(300,.12,{type:"triangle",vol:.05,slide:.7})}};function kh(n){if(!(!n||typeof n!="object"))switch(n.type){case"init":typeof n.sound=="boolean"&&(cl=n.sound),n.status&&Fh(n.status,!0),Bh(n.look,{quiet:!0}),n.focus&&Ro(n.focus);break;case"look":Bh(n.look,n);break;case"status":Fh(n.status||{},!!n.quiet);break;case"focus":Ro(n.kind||"all");break;case"fx":Bd[n.name]&&Bd[n.name](n);break;case"sound":cl=!!n.on,cl&&Fe.pick();break;case"pause":if(n.on)C.paused=!0,C.pausedAt=performance.now();else if(C.paused){C.paused=!1;let e=performance.now()-(C.pausedAt||0);gl=performance.now(),_l||(_l=requestAnimationFrame(eu)),e>8e3&&ce.life==="ok"&&li()!=="baby"&&setTimeout(()=>Ri("hello",!0),400)}break;case"touch":lp();break;case"faceThumbs":{let e=(br.find(r=>r.id===n.led)||br[0]).hex,t={},i=document.createElement("canvas");i.width=192,i.height=130;let s=i.getContext("2d");for(let r of Hh)Io(s,i.width,i.height,{expr:r.id,col:e,glow:.9,t:1.3}),t[r.id]=i.toDataURL("image/png");Tr("faceThumbs",{led:n.led,thumbs:t});break}default:}}var _p=n=>{let e=n&&n.data;if(typeof e=="string")try{e=JSON.parse(e)}catch{return}kh(e)};window.addEventListener("message",_p);document.addEventListener("message",_p);window.StashScene={handle:kh,catalogue:{SHELLS:hl,LEDS:br,FACES:Hh,SLOTS:yl,ITEMS:Vh,BABY_OK:Hd,HIDES_ANTENNA:Vd},drawFace:Io,ledHex:Co,state:ce,debug:{clipReport:Qx,simulate:e1,setStatus:Fh,setLookFromHost:Bh,focusOn:Ro,built:Nt,act:te,startAction:n=>Ri(n,!0),render:()=>ul(),ACTIONS:Al,GRIPS:ai,NEEDS:zh,armL:On,setGrip:Er,applyLook:wo,bloom:n=>(n||(An=null,wn=null),!!An),pause:n=>kh({type:"pause",on:!!n}),cam:()=>({pos:Bt.position.toArray().map(n=>+n.toFixed(2)),target:Rt.target.toArray().map(n=>+n.toFixed(2)),baseDist:Ao,min:Rt.minDistance}),camAt:(n="all",e=1,t=.25,i=1.4)=>{let s={handL:On.hand,handR:zn.hand,head:gt,body:Mo,all:_n}[n]||_n;Sr=0,pt.on=!1,Rt.minDistance=.05,yt.updateMatrixWorld(!0);let r=new M;s.getWorldPosition(r),n==="all"&&r.set(0,.9,0),Rt.target.copy(r),Bt.position.copy(r).add(new M().setFromSpherical(new Yn(Ao*e,i,t))),Bt.lookAt(r),Bt.updateMatrixWorld(),ul()}}};var t1=()=>{wo(),tu(),_l=requestAnimationFrame(n=>{gl=n,eu(n)})};t1();Tr("booted");})();
