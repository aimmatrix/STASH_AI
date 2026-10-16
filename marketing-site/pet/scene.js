/* GENERATED from stash-pet/scene.js (b43fb435c6839bc3). Do not edit. */
"use strict";(()=>{var uh="160",bs={LEFT:0,MIDDLE:1,RIGHT:2,ROTATE:0,DOLLY:1,PAN:2},Es={ROTATE:0,PAN:1,DOLLY_PAN:2,DOLLY_ROTATE:3},Bp=0,yu=1,kp=2;var jf=1,fh=2,xi=3,si=0,Ht=1,mt=2;var ni=0,ki=1,bi=2,_u=3,vu=4,Hp=5,ls=100,Vp=101,Gp=102,xu=103,Mu=104,Wp=200,Xp=201,qp=202,Yp=203,Mc=204,bc=205,Zp=206,Jp=207,$p=208,Kp=209,jp=210,Qp=211,e0=212,t0=213,n0=214,i0=0,s0=1,r0=2,da=3,o0=4,a0=5,l0=6,c0=7,Qf=0,h0=1,u0=2,Hi=0,dh=1,ph=2,mh=3,ao=4,f0=5,gh=6;var ed=300,ir=301,sr=302,Ec=303,Sc=304,qa=306,qr=1e3,Yn=1001,Tc=1002,mn=1003,bu=1004;var Bl=1005;var On=1006,d0=1007;var Yr=1008;var Vi=1009,p0=1010,m0=1011,yh=1012,td=1013,Fi=1014,zi=1015,Cn=1016,nd=1017,id=1018,us=1020,g0=1021,Zn=1023,y0=1024,_0=1025,fs=1026,rr=1027,v0=1028,sd=1029,x0=1030,rd=1031,od=1033,kl=33776,Hl=33777,Vl=33778,Gl=33779,Eu=35840,Su=35841,Tu=35842,wu=35843,ad=36196,Au=37492,Ru=37496,Cu=37808,Pu=37809,Iu=37810,Lu=37811,Du=37812,Uu=37813,Nu=37814,Ou=37815,Fu=37816,zu=37817,Bu=37818,ku=37819,Hu=37820,Vu=37821,Wl=36492,Gu=36494,Wu=36495,M0=36283,Xu=36284,qu=36285,Yu=36286;var pa=2300,ma=2301,Xl=2302,Zu=2400,Ju=2401,$u=2402;var ld=3e3,ds=3001,b0=3200,E0=3201,cd=0,S0=1,vn="",Dt="srgb",Ei="srgb-linear",_h="display-p3",Ya="display-p3-linear",ga="linear",xt="srgb",ya="rec709",_a="p3";var Ls=7680;var Ku=519,T0=512,w0=513,A0=514,hd=515,R0=516,C0=517,P0=518,I0=519,wc=35044;var ju="300 es",Ac=1035,Mi=2e3,va=2001,ri=class{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});let i=this._listeners;i[e]===void 0&&(i[e]=[]),i[e].indexOf(t)===-1&&i[e].push(t)}hasEventListener(e,t){if(this._listeners===void 0)return!1;let i=this._listeners;return i[e]!==void 0&&i[e].indexOf(t)!==-1}removeEventListener(e,t){if(this._listeners===void 0)return;let s=this._listeners[e];if(s!==void 0){let r=s.indexOf(t);r!==-1&&s.splice(r,1)}}dispatchEvent(e){if(this._listeners===void 0)return;let i=this._listeners[e.type];if(i!==void 0){e.target=this;let s=i.slice(0);for(let r=0,o=s.length;r<o;r++)s[r].call(this,e);e.target=null}}},en=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"],Qu=1234567,kr=Math.PI/180,Zr=180/Math.PI;function ii(){let n=Math.random()*4294967295|0,e=Math.random()*4294967295|0,t=Math.random()*4294967295|0,i=Math.random()*4294967295|0;return(en[n&255]+en[n>>8&255]+en[n>>16&255]+en[n>>24&255]+"-"+en[e&255]+en[e>>8&255]+"-"+en[e>>16&15|64]+en[e>>24&255]+"-"+en[t&63|128]+en[t>>8&255]+"-"+en[t>>16&255]+en[t>>24&255]+en[i&255]+en[i>>8&255]+en[i>>16&255]+en[i>>24&255]).toLowerCase()}function Bt(n,e,t){return Math.max(e,Math.min(t,n))}function vh(n,e){return(n%e+e)%e}function L0(n,e,t,i,s){return i+(n-e)*(s-i)/(t-e)}function D0(n,e,t){return n!==e?(t-n)/(e-n):0}function Hr(n,e,t){return(1-t)*n+t*e}function U0(n,e,t,i){return Hr(n,e,1-Math.exp(-t*i))}function N0(n,e=1){return e-Math.abs(vh(n,e*2)-e)}function O0(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*(3-2*n))}function F0(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*n*(n*(n*6-15)+10))}function z0(n,e){return n+Math.floor(Math.random()*(e-n+1))}function B0(n,e){return n+Math.random()*(e-n)}function k0(n){return n*(.5-Math.random())}function H0(n){n!==void 0&&(Qu=n);let e=Qu+=1831565813;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}function V0(n){return n*kr}function G0(n){return n*Zr}function Rc(n){return(n&n-1)===0&&n!==0}function W0(n){return Math.pow(2,Math.ceil(Math.log(n)/Math.LN2))}function xa(n){return Math.pow(2,Math.floor(Math.log(n)/Math.LN2))}function X0(n,e,t,i,s){let r=Math.cos,o=Math.sin,a=r(t/2),l=o(t/2),c=r((e+i)/2),h=o((e+i)/2),f=r((e-i)/2),u=o((e-i)/2),d=r((i-e)/2),g=o((i-e)/2);switch(s){case"XYX":n.set(a*h,l*f,l*u,a*c);break;case"YZY":n.set(l*u,a*h,l*f,a*c);break;case"ZXZ":n.set(l*f,l*u,a*h,a*c);break;case"XZX":n.set(a*h,l*g,l*d,a*c);break;case"YXY":n.set(l*d,a*h,l*g,a*c);break;case"ZYZ":n.set(l*g,l*d,a*h,a*c);break;default:console.warn("THREE.MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: "+s)}}function ti(n,e){switch(e.constructor){case Float32Array:return n;case Uint32Array:return n/4294967295;case Uint16Array:return n/65535;case Uint8Array:return n/255;case Int32Array:return Math.max(n/2147483647,-1);case Int16Array:return Math.max(n/32767,-1);case Int8Array:return Math.max(n/127,-1);default:throw new Error("Invalid component type.")}}function vt(n,e){switch(e.constructor){case Float32Array:return n;case Uint32Array:return Math.round(n*4294967295);case Uint16Array:return Math.round(n*65535);case Uint8Array:return Math.round(n*255);case Int32Array:return Math.round(n*2147483647);case Int16Array:return Math.round(n*32767);case Int8Array:return Math.round(n*127);default:throw new Error("Invalid component type.")}}var Za={DEG2RAD:kr,RAD2DEG:Zr,generateUUID:ii,clamp:Bt,euclideanModulo:vh,mapLinear:L0,inverseLerp:D0,lerp:Hr,damp:U0,pingpong:N0,smoothstep:O0,smootherstep:F0,randInt:z0,randFloat:B0,randFloatSpread:k0,seededRandom:H0,degToRad:V0,radToDeg:G0,isPowerOfTwo:Rc,ceilPowerOfTwo:W0,floorPowerOfTwo:xa,setQuaternionFromProperEuler:X0,normalize:vt,denormalize:ti},J=class n{constructor(e=0,t=0){n.prototype.isVector2=!0,this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){let t=this.x,i=this.y,s=e.elements;return this.x=s[0]*t+s[3]*i+s[6],this.y=s[1]*t+s[4]*i+s[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(Bt(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y;return t*t+i*i}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){let i=Math.cos(t),s=Math.sin(t),r=this.x-e.x,o=this.y-e.y;return this.x=r*i-o*s+e.x,this.y=r*s+o*i+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}},ot=class n{constructor(e,t,i,s,r,o,a,l,c){n.prototype.isMatrix3=!0,this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,a,l,c)}set(e,t,i,s,r,o,a,l,c){let h=this.elements;return h[0]=e,h[1]=s,h[2]=a,h[3]=t,h[4]=r,h[5]=l,h[6]=i,h[7]=o,h[8]=c,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],this}extractBasis(e,t,i){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),i.setFromMatrix3Column(this,2),this}setFromMatrix4(e){let t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],a=i[3],l=i[6],c=i[1],h=i[4],f=i[7],u=i[2],d=i[5],g=i[8],y=s[0],m=s[3],p=s[6],M=s[1],_=s[4],S=s[7],P=s[2],C=s[5],w=s[8];return r[0]=o*y+a*M+l*P,r[3]=o*m+a*_+l*C,r[6]=o*p+a*S+l*w,r[1]=c*y+h*M+f*P,r[4]=c*m+h*_+f*C,r[7]=c*p+h*S+f*w,r[2]=u*y+d*M+g*P,r[5]=u*m+d*_+g*C,r[8]=u*p+d*S+g*w,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8];return t*o*h-t*a*c-i*r*h+i*a*l+s*r*c-s*o*l}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8],f=h*o-a*c,u=a*l-h*r,d=c*r-o*l,g=t*f+i*u+s*d;if(g===0)return this.set(0,0,0,0,0,0,0,0,0);let y=1/g;return e[0]=f*y,e[1]=(s*c-h*i)*y,e[2]=(a*i-s*o)*y,e[3]=u*y,e[4]=(h*t-s*l)*y,e[5]=(s*r-a*t)*y,e[6]=d*y,e[7]=(i*l-c*t)*y,e[8]=(o*t-i*r)*y,this}transpose(){let e,t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){let t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,i,s,r,o,a){let l=Math.cos(r),c=Math.sin(r);return this.set(i*l,i*c,-i*(l*o+c*a)+o+e,-s*c,s*l,-s*(-c*o+l*a)+a+t,0,0,1),this}scale(e,t){return this.premultiply(ql.makeScale(e,t)),this}rotate(e){return this.premultiply(ql.makeRotation(-e)),this}translate(e,t){return this.premultiply(ql.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,i,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<9;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<9;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e}clone(){return new this.constructor().fromArray(this.elements)}},ql=new ot;function ud(n){for(let e=n.length-1;e>=0;--e)if(n[e]>=65535)return!0;return!1}function Ma(n){return document.createElementNS("http://www.w3.org/1999/xhtml",n)}function q0(){let n=Ma("canvas");return n.style.display="block",n}var ef={};function Vr(n){n in ef||(ef[n]=!0,console.warn(n))}var tf=new ot().set(.8224621,.177538,0,.0331941,.9668058,0,.0170827,.0723974,.9105199),nf=new ot().set(1.2249401,-.2249404,0,-.0420569,1.0420571,0,-.0196376,-.0786361,1.0982735),Fo={[Ei]:{transfer:ga,primaries:ya,toReference:n=>n,fromReference:n=>n},[Dt]:{transfer:xt,primaries:ya,toReference:n=>n.convertSRGBToLinear(),fromReference:n=>n.convertLinearToSRGB()},[Ya]:{transfer:ga,primaries:_a,toReference:n=>n.applyMatrix3(nf),fromReference:n=>n.applyMatrix3(tf)},[_h]:{transfer:xt,primaries:_a,toReference:n=>n.convertSRGBToLinear().applyMatrix3(nf),fromReference:n=>n.applyMatrix3(tf).convertLinearToSRGB()}},Y0=new Set([Ei,Ya]),gt={enabled:!0,_workingColorSpace:Ei,get workingColorSpace(){return this._workingColorSpace},set workingColorSpace(n){if(!Y0.has(n))throw new Error(`Unsupported working color space, "${n}".`);this._workingColorSpace=n},convert:function(n,e,t){if(this.enabled===!1||e===t||!e||!t)return n;let i=Fo[e].toReference,s=Fo[t].fromReference;return s(i(n))},fromWorkingColorSpace:function(n,e){return this.convert(n,this._workingColorSpace,e)},toWorkingColorSpace:function(n,e){return this.convert(n,e,this._workingColorSpace)},getPrimaries:function(n){return Fo[n].primaries},getTransfer:function(n){return n===vn?ga:Fo[n].transfer}};function tr(n){return n<.04045?n*.0773993808:Math.pow(n*.9478672986+.0521327014,2.4)}function Yl(n){return n<.0031308?n*12.92:1.055*Math.pow(n,.41666)-.055}var Ds,ba=class{static getDataURL(e){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>"u")return e.src;let t;if(e instanceof HTMLCanvasElement)t=e;else{Ds===void 0&&(Ds=Ma("canvas")),Ds.width=e.width,Ds.height=e.height;let i=Ds.getContext("2d");e instanceof ImageData?i.putImageData(e,0,0):i.drawImage(e,0,0,e.width,e.height),t=Ds}return t.width>2048||t.height>2048?(console.warn("THREE.ImageUtils.getDataURL: Image converted to jpg for performance reasons",e),t.toDataURL("image/jpeg",.6)):t.toDataURL("image/png")}static sRGBToLinear(e){if(typeof HTMLImageElement<"u"&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&e instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&e instanceof ImageBitmap){let t=Ma("canvas");t.width=e.width,t.height=e.height;let i=t.getContext("2d");i.drawImage(e,0,0,e.width,e.height);let s=i.getImageData(0,0,e.width,e.height),r=s.data;for(let o=0;o<r.length;o++)r[o]=tr(r[o]/255)*255;return i.putImageData(s,0,0),t}else if(e.data){let t=e.data.slice(0);for(let i=0;i<t.length;i++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[i]=Math.floor(tr(t[i]/255)*255):t[i]=tr(t[i]);return{data:t,width:e.width,height:e.height}}else return console.warn("THREE.ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),e}},Z0=0,Ea=class{constructor(e=null){this.isSource=!0,Object.defineProperty(this,"id",{value:Z0++}),this.uuid=ii(),this.data=e,this.version=0}set needsUpdate(e){e===!0&&this.version++}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];let i={uuid:this.uuid,url:""},s=this.data;if(s!==null){let r;if(Array.isArray(s)){r=[];for(let o=0,a=s.length;o<a;o++)s[o].isDataTexture?r.push(Zl(s[o].image)):r.push(Zl(s[o]))}else r=Zl(s);i.url=r}return t||(e.images[this.uuid]=i),i}};function Zl(n){return typeof HTMLImageElement<"u"&&n instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&n instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&n instanceof ImageBitmap?ba.getDataURL(n):n.data?{data:Array.from(n.data),width:n.width,height:n.height,type:n.data.constructor.name}:(console.warn("THREE.Texture: Unable to serialize Texture."),{})}var J0=0,Fn=class n extends ri{constructor(e=n.DEFAULT_IMAGE,t=n.DEFAULT_MAPPING,i=Yn,s=Yn,r=On,o=Yr,a=Zn,l=Vi,c=n.DEFAULT_ANISOTROPY,h=vn){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:J0++}),this.uuid=ii(),this.name="",this.source=new Ea(e),this.mipmaps=[],this.mapping=t,this.channel=0,this.wrapS=i,this.wrapT=s,this.magFilter=r,this.minFilter=o,this.anisotropy=c,this.format=a,this.internalFormat=null,this.type=l,this.offset=new J(0,0),this.repeat=new J(1,1),this.center=new J(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new ot,this.generateMipmaps=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,typeof h=="string"?this.colorSpace=h:(Vr("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace=h===ds?Dt:vn),this.userData={},this.version=0,this.onUpdate=null,this.isRenderTargetTexture=!1,this.needsPMREMUpdate=!1}get image(){return this.source.data}set image(e=null){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];let i={metadata:{version:4.6,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(i.userData=this.userData),t||(e.textures[this.uuid]=i),i}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(e){if(this.mapping!==ed)return e;if(e.applyMatrix3(this.matrix),e.x<0||e.x>1)switch(this.wrapS){case qr:e.x=e.x-Math.floor(e.x);break;case Yn:e.x=e.x<0?0:1;break;case Tc:Math.abs(Math.floor(e.x)%2)===1?e.x=Math.ceil(e.x)-e.x:e.x=e.x-Math.floor(e.x);break}if(e.y<0||e.y>1)switch(this.wrapT){case qr:e.y=e.y-Math.floor(e.y);break;case Yn:e.y=e.y<0?0:1;break;case Tc:Math.abs(Math.floor(e.y)%2)===1?e.y=Math.ceil(e.y)-e.y:e.y=e.y-Math.floor(e.y);break}return this.flipY&&(e.y=1-e.y),e}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}get encoding(){return Vr("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace===Dt?ds:ld}set encoding(e){Vr("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace=e===ds?Dt:vn}};Fn.DEFAULT_IMAGE=null;Fn.DEFAULT_MAPPING=ed;Fn.DEFAULT_ANISOTROPY=1;var Tt=class n{constructor(e=0,t=0,i=0,s=1){n.prototype.isVector4=!0,this.x=e,this.y=t,this.z=i,this.w=s}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,i,s){return this.x=e,this.y=t,this.z=i,this.w=s,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w!==void 0?e.w:1,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=this.w,o=e.elements;return this.x=o[0]*t+o[4]*i+o[8]*s+o[12]*r,this.y=o[1]*t+o[5]*i+o[9]*s+o[13]*r,this.z=o[2]*t+o[6]*i+o[10]*s+o[14]*r,this.w=o[3]*t+o[7]*i+o[11]*s+o[15]*r,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){this.w=2*Math.acos(e.w);let t=Math.sqrt(1-e.w*e.w);return t<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/t,this.y=e.y/t,this.z=e.z/t),this}setAxisAngleFromRotationMatrix(e){let t,i,s,r,l=e.elements,c=l[0],h=l[4],f=l[8],u=l[1],d=l[5],g=l[9],y=l[2],m=l[6],p=l[10];if(Math.abs(h-u)<.01&&Math.abs(f-y)<.01&&Math.abs(g-m)<.01){if(Math.abs(h+u)<.1&&Math.abs(f+y)<.1&&Math.abs(g+m)<.1&&Math.abs(c+d+p-3)<.1)return this.set(1,0,0,0),this;t=Math.PI;let _=(c+1)/2,S=(d+1)/2,P=(p+1)/2,C=(h+u)/4,w=(f+y)/4,D=(g+m)/4;return _>S&&_>P?_<.01?(i=0,s=.707106781,r=.707106781):(i=Math.sqrt(_),s=C/i,r=w/i):S>P?S<.01?(i=.707106781,s=0,r=.707106781):(s=Math.sqrt(S),i=C/s,r=D/s):P<.01?(i=.707106781,s=.707106781,r=0):(r=Math.sqrt(P),i=w/r,s=D/r),this.set(i,s,r,t),this}let M=Math.sqrt((m-g)*(m-g)+(f-y)*(f-y)+(u-h)*(u-h));return Math.abs(M)<.001&&(M=1),this.x=(m-g)/M,this.y=(f-y)/M,this.z=(u-h)/M,this.w=Math.acos((c+d+p-1)/2),this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this.z=Math.max(e.z,Math.min(t.z,this.z)),this.w=Math.max(e.w,Math.min(t.w,this.w)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this.z=Math.max(e,Math.min(t,this.z)),this.w=Math.max(e,Math.min(t,this.w)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this.w=e.w+(t.w-e.w)*i,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}},Cc=class extends ri{constructor(e=1,t=1,i={}){super(),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=1,this.scissor=new Tt(0,0,e,t),this.scissorTest=!1,this.viewport=new Tt(0,0,e,t);let s={width:e,height:t,depth:1};i.encoding!==void 0&&(Vr("THREE.WebGLRenderTarget: option.encoding has been replaced by option.colorSpace."),i.colorSpace=i.encoding===ds?Dt:vn),i=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:On,depthBuffer:!0,stencilBuffer:!1,depthTexture:null,samples:0},i),this.texture=new Fn(s,i.mapping,i.wrapS,i.wrapT,i.magFilter,i.minFilter,i.format,i.type,i.anisotropy,i.colorSpace),this.texture.isRenderTargetTexture=!0,this.texture.flipY=!1,this.texture.generateMipmaps=i.generateMipmaps,this.texture.internalFormat=i.internalFormat,this.depthBuffer=i.depthBuffer,this.stencilBuffer=i.stencilBuffer,this.depthTexture=i.depthTexture,this.samples=i.samples}setSize(e,t,i=1){(this.width!==e||this.height!==t||this.depth!==i)&&(this.width=e,this.height=t,this.depth=i,this.texture.image.width=e,this.texture.image.height=t,this.texture.image.depth=i,this.dispose()),this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.texture=e.texture.clone(),this.texture.isRenderTargetTexture=!0;let t=Object.assign({},e.texture.image);return this.texture.source=new Ea(t),this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,e.depthTexture!==null&&(this.depthTexture=e.depthTexture.clone()),this.samples=e.samples,this}dispose(){this.dispatchEvent({type:"dispose"})}},Kt=class extends Cc{constructor(e=1,t=1,i={}){super(e,t,i),this.isWebGLRenderTarget=!0}},Sa=class extends Fn{constructor(e=null,t=1,i=1,s=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=mn,this.minFilter=mn,this.wrapR=Yn,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var Pc=class extends Fn{constructor(e=null,t=1,i=1,s=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=mn,this.minFilter=mn,this.wrapR=Yn,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var xn=class{constructor(e=0,t=0,i=0,s=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=i,this._w=s}static slerpFlat(e,t,i,s,r,o,a){let l=i[s+0],c=i[s+1],h=i[s+2],f=i[s+3],u=r[o+0],d=r[o+1],g=r[o+2],y=r[o+3];if(a===0){e[t+0]=l,e[t+1]=c,e[t+2]=h,e[t+3]=f;return}if(a===1){e[t+0]=u,e[t+1]=d,e[t+2]=g,e[t+3]=y;return}if(f!==y||l!==u||c!==d||h!==g){let m=1-a,p=l*u+c*d+h*g+f*y,M=p>=0?1:-1,_=1-p*p;if(_>Number.EPSILON){let P=Math.sqrt(_),C=Math.atan2(P,p*M);m=Math.sin(m*C)/P,a=Math.sin(a*C)/P}let S=a*M;if(l=l*m+u*S,c=c*m+d*S,h=h*m+g*S,f=f*m+y*S,m===1-a){let P=1/Math.sqrt(l*l+c*c+h*h+f*f);l*=P,c*=P,h*=P,f*=P}}e[t]=l,e[t+1]=c,e[t+2]=h,e[t+3]=f}static multiplyQuaternionsFlat(e,t,i,s,r,o){let a=i[s],l=i[s+1],c=i[s+2],h=i[s+3],f=r[o],u=r[o+1],d=r[o+2],g=r[o+3];return e[t]=a*g+h*f+l*d-c*u,e[t+1]=l*g+h*u+c*f-a*d,e[t+2]=c*g+h*d+a*u-l*f,e[t+3]=h*g-a*f-l*u-c*d,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,i,s){return this._x=e,this._y=t,this._z=i,this._w=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){let i=e._x,s=e._y,r=e._z,o=e._order,a=Math.cos,l=Math.sin,c=a(i/2),h=a(s/2),f=a(r/2),u=l(i/2),d=l(s/2),g=l(r/2);switch(o){case"XYZ":this._x=u*h*f+c*d*g,this._y=c*d*f-u*h*g,this._z=c*h*g+u*d*f,this._w=c*h*f-u*d*g;break;case"YXZ":this._x=u*h*f+c*d*g,this._y=c*d*f-u*h*g,this._z=c*h*g-u*d*f,this._w=c*h*f+u*d*g;break;case"ZXY":this._x=u*h*f-c*d*g,this._y=c*d*f+u*h*g,this._z=c*h*g+u*d*f,this._w=c*h*f-u*d*g;break;case"ZYX":this._x=u*h*f-c*d*g,this._y=c*d*f+u*h*g,this._z=c*h*g-u*d*f,this._w=c*h*f+u*d*g;break;case"YZX":this._x=u*h*f+c*d*g,this._y=c*d*f+u*h*g,this._z=c*h*g-u*d*f,this._w=c*h*f-u*d*g;break;case"XZY":this._x=u*h*f-c*d*g,this._y=c*d*f-u*h*g,this._z=c*h*g+u*d*f,this._w=c*h*f+u*d*g;break;default:console.warn("THREE.Quaternion: .setFromEuler() encountered an unknown order: "+o)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){let i=t/2,s=Math.sin(i);return this._x=e.x*s,this._y=e.y*s,this._z=e.z*s,this._w=Math.cos(i),this._onChangeCallback(),this}setFromRotationMatrix(e){let t=e.elements,i=t[0],s=t[4],r=t[8],o=t[1],a=t[5],l=t[9],c=t[2],h=t[6],f=t[10],u=i+a+f;if(u>0){let d=.5/Math.sqrt(u+1);this._w=.25/d,this._x=(h-l)*d,this._y=(r-c)*d,this._z=(o-s)*d}else if(i>a&&i>f){let d=2*Math.sqrt(1+i-a-f);this._w=(h-l)/d,this._x=.25*d,this._y=(s+o)/d,this._z=(r+c)/d}else if(a>f){let d=2*Math.sqrt(1+a-i-f);this._w=(r-c)/d,this._x=(s+o)/d,this._y=.25*d,this._z=(l+h)/d}else{let d=2*Math.sqrt(1+f-i-a);this._w=(o-s)/d,this._x=(r+c)/d,this._y=(l+h)/d,this._z=.25*d}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let i=e.dot(t)+1;return i<Number.EPSILON?(i=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=i):(this._x=0,this._y=-e.z,this._z=e.y,this._w=i)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=i),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs(Bt(this.dot(e),-1,1)))}rotateTowards(e,t){let i=this.angleTo(e);if(i===0)return this;let s=Math.min(1,t/i);return this.slerp(e,s),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x=this._x*e,this._y=this._y*e,this._z=this._z*e,this._w=this._w*e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){let i=e._x,s=e._y,r=e._z,o=e._w,a=t._x,l=t._y,c=t._z,h=t._w;return this._x=i*h+o*a+s*c-r*l,this._y=s*h+o*l+r*a-i*c,this._z=r*h+o*c+i*l-s*a,this._w=o*h-i*a-s*l-r*c,this._onChangeCallback(),this}slerp(e,t){if(t===0)return this;if(t===1)return this.copy(e);let i=this._x,s=this._y,r=this._z,o=this._w,a=o*e._w+i*e._x+s*e._y+r*e._z;if(a<0?(this._w=-e._w,this._x=-e._x,this._y=-e._y,this._z=-e._z,a=-a):this.copy(e),a>=1)return this._w=o,this._x=i,this._y=s,this._z=r,this;let l=1-a*a;if(l<=Number.EPSILON){let d=1-t;return this._w=d*o+t*this._w,this._x=d*i+t*this._x,this._y=d*s+t*this._y,this._z=d*r+t*this._z,this.normalize(),this}let c=Math.sqrt(l),h=Math.atan2(c,a),f=Math.sin((1-t)*h)/c,u=Math.sin(t*h)/c;return this._w=o*f+this._w*u,this._x=i*f+this._x*u,this._y=s*f+this._y*u,this._z=r*f+this._z*u,this._onChangeCallback(),this}slerpQuaternions(e,t,i){return this.copy(e).slerp(t,i)}random(){let e=Math.random(),t=Math.sqrt(1-e),i=Math.sqrt(e),s=2*Math.PI*Math.random(),r=2*Math.PI*Math.random();return this.set(t*Math.cos(s),i*Math.sin(r),i*Math.cos(r),t*Math.sin(s))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},x=class n{constructor(e=0,t=0,i=0){n.prototype.isVector3=!0,this.x=e,this.y=t,this.z=i}set(e,t,i){return i===void 0&&(i=this.z),this.x=e,this.y=t,this.z=i,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(sf.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(sf.setFromAxisAngle(e,t))}applyMatrix3(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[3]*i+r[6]*s,this.y=r[1]*t+r[4]*i+r[7]*s,this.z=r[2]*t+r[5]*i+r[8]*s,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=e.elements,o=1/(r[3]*t+r[7]*i+r[11]*s+r[15]);return this.x=(r[0]*t+r[4]*i+r[8]*s+r[12])*o,this.y=(r[1]*t+r[5]*i+r[9]*s+r[13])*o,this.z=(r[2]*t+r[6]*i+r[10]*s+r[14])*o,this}applyQuaternion(e){let t=this.x,i=this.y,s=this.z,r=e.x,o=e.y,a=e.z,l=e.w,c=2*(o*s-a*i),h=2*(a*t-r*s),f=2*(r*i-o*t);return this.x=t+l*c+o*f-a*h,this.y=i+l*h+a*c-r*f,this.z=s+l*f+r*h-o*c,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[4]*i+r[8]*s,this.y=r[1]*t+r[5]*i+r[9]*s,this.z=r[2]*t+r[6]*i+r[10]*s,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this.z=Math.max(e.z,Math.min(t.z,this.z)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this.z=Math.max(e,Math.min(t,this.z)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){let i=e.x,s=e.y,r=e.z,o=t.x,a=t.y,l=t.z;return this.x=s*l-r*a,this.y=r*o-i*l,this.z=i*a-s*o,this}projectOnVector(e){let t=e.lengthSq();if(t===0)return this.set(0,0,0);let i=e.dot(this)/t;return this.copy(e).multiplyScalar(i)}projectOnPlane(e){return Jl.copy(this).projectOnVector(e),this.sub(Jl)}reflect(e){return this.sub(Jl.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(Bt(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y,s=this.z-e.z;return t*t+i*i+s*s}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,i){let s=Math.sin(t)*e;return this.x=s*Math.sin(i),this.y=Math.cos(t)*e,this.z=s*Math.cos(i),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,i){return this.x=e*Math.sin(t),this.y=i,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){let t=this.setFromMatrixColumn(e,0).length(),i=this.setFromMatrixColumn(e,1).length(),s=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=i,this.z=s,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let e=(Math.random()-.5)*2,t=Math.random()*Math.PI*2,i=Math.sqrt(1-e**2);return this.x=i*Math.cos(t),this.y=i*Math.sin(t),this.z=e,this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}},Jl=new x,sf=new xn,Si=class{constructor(e=new x(1/0,1/0,1/0),t=new x(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t+=3)this.expandByPoint(Wn.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,i=e.count;t<i;t++)this.expandByPoint(Wn.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){let i=Wn.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(i),this.max.copy(e).add(i),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);let i=e.geometry;if(i!==void 0){let r=i.getAttribute("position");if(t===!0&&r!==void 0&&e.isInstancedMesh!==!0)for(let o=0,a=r.count;o<a;o++)e.isMesh===!0?e.getVertexPosition(o,Wn):Wn.fromBufferAttribute(r,o),Wn.applyMatrix4(e.matrixWorld),this.expandByPoint(Wn);else e.boundingBox!==void 0?(e.boundingBox===null&&e.computeBoundingBox(),zo.copy(e.boundingBox)):(i.boundingBox===null&&i.computeBoundingBox(),zo.copy(i.boundingBox)),zo.applyMatrix4(e.matrixWorld),this.union(zo)}let s=e.children;for(let r=0,o=s.length;r<o;r++)this.expandByObject(s[r],t);return this}containsPoint(e){return!(e.x<this.min.x||e.x>this.max.x||e.y<this.min.y||e.y>this.max.y||e.z<this.min.z||e.z>this.max.z)}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return!(e.max.x<this.min.x||e.min.x>this.max.x||e.max.y<this.min.y||e.min.y>this.max.y||e.max.z<this.min.z||e.min.z>this.max.z)}intersectsSphere(e){return this.clampPoint(e.center,Wn),Wn.distanceToSquared(e.center)<=e.radius*e.radius}intersectsPlane(e){let t,i;return e.normal.x>0?(t=e.normal.x*this.min.x,i=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,i=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,i+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,i+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,i+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,i+=e.normal.z*this.min.z),t<=-e.constant&&i>=-e.constant}intersectsTriangle(e){if(this.isEmpty())return!1;this.getCenter(Lr),Bo.subVectors(this.max,Lr),Us.subVectors(e.a,Lr),Ns.subVectors(e.b,Lr),Os.subVectors(e.c,Lr),Li.subVectors(Ns,Us),Di.subVectors(Os,Ns),is.subVectors(Us,Os);let t=[0,-Li.z,Li.y,0,-Di.z,Di.y,0,-is.z,is.y,Li.z,0,-Li.x,Di.z,0,-Di.x,is.z,0,-is.x,-Li.y,Li.x,0,-Di.y,Di.x,0,-is.y,is.x,0];return!$l(t,Us,Ns,Os,Bo)||(t=[1,0,0,0,1,0,0,0,1],!$l(t,Us,Ns,Os,Bo))?!1:(ko.crossVectors(Li,Di),t=[ko.x,ko.y,ko.z],$l(t,Us,Ns,Os,Bo))}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,Wn).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize(Wn).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()?this:(mi[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),mi[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),mi[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),mi[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),mi[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),mi[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),mi[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),mi[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(mi),this)}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}},mi=[new x,new x,new x,new x,new x,new x,new x,new x],Wn=new x,zo=new Si,Us=new x,Ns=new x,Os=new x,Li=new x,Di=new x,is=new x,Lr=new x,Bo=new x,ko=new x,ss=new x;function $l(n,e,t,i,s){for(let r=0,o=n.length-3;r<=o;r+=3){ss.fromArray(n,r);let a=s.x*Math.abs(ss.x)+s.y*Math.abs(ss.y)+s.z*Math.abs(ss.z),l=e.dot(ss),c=t.dot(ss),h=i.dot(ss);if(Math.max(-Math.max(l,c,h),Math.min(l,c,h))>a)return!1}return!0}var $0=new Si,Dr=new x,Kl=new x,or=class{constructor(e=new x,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){let i=this.center;t!==void 0?i.copy(t):$0.setFromPoints(e).getCenter(i);let s=0;for(let r=0,o=e.length;r<o;r++)s=Math.max(s,i.distanceToSquared(e[r]));return this.radius=Math.sqrt(s),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){let t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){let i=this.center.distanceToSquared(e);return t.copy(e),i>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius=this.radius*e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;Dr.subVectors(e,this.center);let t=Dr.lengthSq();if(t>this.radius*this.radius){let i=Math.sqrt(t),s=(i-this.radius)*.5;this.center.addScaledVector(Dr,s/i),this.radius+=s}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(Kl.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint(Dr.copy(e.center).add(Kl)),this.expandByPoint(Dr.copy(e.center).sub(Kl))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}},gi=new x,jl=new x,Ho=new x,Ui=new x,Ql=new x,Vo=new x,ec=new x,ps=class{constructor(e=new x,t=new x(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,gi)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);let i=t.dot(this.direction);return i<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,i)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){let t=gi.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):(gi.copy(this.origin).addScaledVector(this.direction,t),gi.distanceToSquared(e))}distanceSqToSegment(e,t,i,s){jl.copy(e).add(t).multiplyScalar(.5),Ho.copy(t).sub(e).normalize(),Ui.copy(this.origin).sub(jl);let r=e.distanceTo(t)*.5,o=-this.direction.dot(Ho),a=Ui.dot(this.direction),l=-Ui.dot(Ho),c=Ui.lengthSq(),h=Math.abs(1-o*o),f,u,d,g;if(h>0)if(f=o*l-a,u=o*a-l,g=r*h,f>=0)if(u>=-g)if(u<=g){let y=1/h;f*=y,u*=y,d=f*(f+o*u+2*a)+u*(o*f+u+2*l)+c}else u=r,f=Math.max(0,-(o*u+a)),d=-f*f+u*(u+2*l)+c;else u=-r,f=Math.max(0,-(o*u+a)),d=-f*f+u*(u+2*l)+c;else u<=-g?(f=Math.max(0,-(-o*r+a)),u=f>0?-r:Math.min(Math.max(-r,-l),r),d=-f*f+u*(u+2*l)+c):u<=g?(f=0,u=Math.min(Math.max(-r,-l),r),d=u*(u+2*l)+c):(f=Math.max(0,-(o*r+a)),u=f>0?r:Math.min(Math.max(-r,-l),r),d=-f*f+u*(u+2*l)+c);else u=o>0?-r:r,f=Math.max(0,-(o*u+a)),d=-f*f+u*(u+2*l)+c;return i&&i.copy(this.origin).addScaledVector(this.direction,f),s&&s.copy(jl).addScaledVector(Ho,u),d}intersectSphere(e,t){gi.subVectors(e.center,this.origin);let i=gi.dot(this.direction),s=gi.dot(gi)-i*i,r=e.radius*e.radius;if(s>r)return null;let o=Math.sqrt(r-s),a=i-o,l=i+o;return l<0?null:a<0?this.at(l,t):this.at(a,t)}intersectsSphere(e){return this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){let t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;let i=-(this.origin.dot(e.normal)+e.constant)/t;return i>=0?i:null}intersectPlane(e,t){let i=this.distanceToPlane(e);return i===null?null:this.at(i,t)}intersectsPlane(e){let t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let i,s,r,o,a,l,c=1/this.direction.x,h=1/this.direction.y,f=1/this.direction.z,u=this.origin;return c>=0?(i=(e.min.x-u.x)*c,s=(e.max.x-u.x)*c):(i=(e.max.x-u.x)*c,s=(e.min.x-u.x)*c),h>=0?(r=(e.min.y-u.y)*h,o=(e.max.y-u.y)*h):(r=(e.max.y-u.y)*h,o=(e.min.y-u.y)*h),i>o||r>s||((r>i||isNaN(i))&&(i=r),(o<s||isNaN(s))&&(s=o),f>=0?(a=(e.min.z-u.z)*f,l=(e.max.z-u.z)*f):(a=(e.max.z-u.z)*f,l=(e.min.z-u.z)*f),i>l||a>s)||((a>i||i!==i)&&(i=a),(l<s||s!==s)&&(s=l),s<0)?null:this.at(i>=0?i:s,t)}intersectsBox(e){return this.intersectBox(e,gi)!==null}intersectTriangle(e,t,i,s,r){Ql.subVectors(t,e),Vo.subVectors(i,e),ec.crossVectors(Ql,Vo);let o=this.direction.dot(ec),a;if(o>0){if(s)return null;a=1}else if(o<0)a=-1,o=-o;else return null;Ui.subVectors(this.origin,e);let l=a*this.direction.dot(Vo.crossVectors(Ui,Vo));if(l<0)return null;let c=a*this.direction.dot(Ql.cross(Ui));if(c<0||l+c>o)return null;let h=-a*Ui.dot(ec);return h<0?null:this.at(h/o,r)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},bt=class n{constructor(e,t,i,s,r,o,a,l,c,h,f,u,d,g,y,m){n.prototype.isMatrix4=!0,this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,a,l,c,h,f,u,d,g,y,m)}set(e,t,i,s,r,o,a,l,c,h,f,u,d,g,y,m){let p=this.elements;return p[0]=e,p[4]=t,p[8]=i,p[12]=s,p[1]=r,p[5]=o,p[9]=a,p[13]=l,p[2]=c,p[6]=h,p[10]=f,p[14]=u,p[3]=d,p[7]=g,p[11]=y,p[15]=m,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new n().fromArray(this.elements)}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],t[9]=i[9],t[10]=i[10],t[11]=i[11],t[12]=i[12],t[13]=i[13],t[14]=i[14],t[15]=i[15],this}copyPosition(e){let t=this.elements,i=e.elements;return t[12]=i[12],t[13]=i[13],t[14]=i[14],this}setFromMatrix3(e){let t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,i){return e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),i.setFromMatrixColumn(this,2),this}makeBasis(e,t,i){return this.set(e.x,t.x,i.x,0,e.y,t.y,i.y,0,e.z,t.z,i.z,0,0,0,0,1),this}extractRotation(e){let t=this.elements,i=e.elements,s=1/Fs.setFromMatrixColumn(e,0).length(),r=1/Fs.setFromMatrixColumn(e,1).length(),o=1/Fs.setFromMatrixColumn(e,2).length();return t[0]=i[0]*s,t[1]=i[1]*s,t[2]=i[2]*s,t[3]=0,t[4]=i[4]*r,t[5]=i[5]*r,t[6]=i[6]*r,t[7]=0,t[8]=i[8]*o,t[9]=i[9]*o,t[10]=i[10]*o,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){let t=this.elements,i=e.x,s=e.y,r=e.z,o=Math.cos(i),a=Math.sin(i),l=Math.cos(s),c=Math.sin(s),h=Math.cos(r),f=Math.sin(r);if(e.order==="XYZ"){let u=o*h,d=o*f,g=a*h,y=a*f;t[0]=l*h,t[4]=-l*f,t[8]=c,t[1]=d+g*c,t[5]=u-y*c,t[9]=-a*l,t[2]=y-u*c,t[6]=g+d*c,t[10]=o*l}else if(e.order==="YXZ"){let u=l*h,d=l*f,g=c*h,y=c*f;t[0]=u+y*a,t[4]=g*a-d,t[8]=o*c,t[1]=o*f,t[5]=o*h,t[9]=-a,t[2]=d*a-g,t[6]=y+u*a,t[10]=o*l}else if(e.order==="ZXY"){let u=l*h,d=l*f,g=c*h,y=c*f;t[0]=u-y*a,t[4]=-o*f,t[8]=g+d*a,t[1]=d+g*a,t[5]=o*h,t[9]=y-u*a,t[2]=-o*c,t[6]=a,t[10]=o*l}else if(e.order==="ZYX"){let u=o*h,d=o*f,g=a*h,y=a*f;t[0]=l*h,t[4]=g*c-d,t[8]=u*c+y,t[1]=l*f,t[5]=y*c+u,t[9]=d*c-g,t[2]=-c,t[6]=a*l,t[10]=o*l}else if(e.order==="YZX"){let u=o*l,d=o*c,g=a*l,y=a*c;t[0]=l*h,t[4]=y-u*f,t[8]=g*f+d,t[1]=f,t[5]=o*h,t[9]=-a*h,t[2]=-c*h,t[6]=d*f+g,t[10]=u-y*f}else if(e.order==="XZY"){let u=o*l,d=o*c,g=a*l,y=a*c;t[0]=l*h,t[4]=-f,t[8]=c*h,t[1]=u*f+y,t[5]=o*h,t[9]=d*f-g,t[2]=g*f-d,t[6]=a*h,t[10]=y*f+u}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(K0,e,j0)}lookAt(e,t,i){let s=this.elements;return wn.subVectors(e,t),wn.lengthSq()===0&&(wn.z=1),wn.normalize(),Ni.crossVectors(i,wn),Ni.lengthSq()===0&&(Math.abs(i.z)===1?wn.x+=1e-4:wn.z+=1e-4,wn.normalize(),Ni.crossVectors(i,wn)),Ni.normalize(),Go.crossVectors(wn,Ni),s[0]=Ni.x,s[4]=Go.x,s[8]=wn.x,s[1]=Ni.y,s[5]=Go.y,s[9]=wn.y,s[2]=Ni.z,s[6]=Go.z,s[10]=wn.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],a=i[4],l=i[8],c=i[12],h=i[1],f=i[5],u=i[9],d=i[13],g=i[2],y=i[6],m=i[10],p=i[14],M=i[3],_=i[7],S=i[11],P=i[15],C=s[0],w=s[4],D=s[8],b=s[12],v=s[1],L=s[5],F=s[9],X=s[13],U=s[2],B=s[6],G=s[10],te=s[14],ee=s[3],K=s[7],ae=s[11],ce=s[15];return r[0]=o*C+a*v+l*U+c*ee,r[4]=o*w+a*L+l*B+c*K,r[8]=o*D+a*F+l*G+c*ae,r[12]=o*b+a*X+l*te+c*ce,r[1]=h*C+f*v+u*U+d*ee,r[5]=h*w+f*L+u*B+d*K,r[9]=h*D+f*F+u*G+d*ae,r[13]=h*b+f*X+u*te+d*ce,r[2]=g*C+y*v+m*U+p*ee,r[6]=g*w+y*L+m*B+p*K,r[10]=g*D+y*F+m*G+p*ae,r[14]=g*b+y*X+m*te+p*ce,r[3]=M*C+_*v+S*U+P*ee,r[7]=M*w+_*L+S*B+P*K,r[11]=M*D+_*F+S*G+P*ae,r[15]=M*b+_*X+S*te+P*ce,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[4],s=e[8],r=e[12],o=e[1],a=e[5],l=e[9],c=e[13],h=e[2],f=e[6],u=e[10],d=e[14],g=e[3],y=e[7],m=e[11],p=e[15];return g*(+r*l*f-s*c*f-r*a*u+i*c*u+s*a*d-i*l*d)+y*(+t*l*d-t*c*u+r*o*u-s*o*d+s*c*h-r*l*h)+m*(+t*c*f-t*a*d-r*o*f+i*o*d+r*a*h-i*c*h)+p*(-s*a*h-t*l*f+t*a*u+s*o*f-i*o*u+i*l*h)}transpose(){let e=this.elements,t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,i){let s=this.elements;return e.isVector3?(s[12]=e.x,s[13]=e.y,s[14]=e.z):(s[12]=e,s[13]=t,s[14]=i),this}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8],f=e[9],u=e[10],d=e[11],g=e[12],y=e[13],m=e[14],p=e[15],M=f*m*c-y*u*c+y*l*d-a*m*d-f*l*p+a*u*p,_=g*u*c-h*m*c-g*l*d+o*m*d+h*l*p-o*u*p,S=h*y*c-g*f*c+g*a*d-o*y*d-h*a*p+o*f*p,P=g*f*l-h*y*l-g*a*u+o*y*u+h*a*m-o*f*m,C=t*M+i*_+s*S+r*P;if(C===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let w=1/C;return e[0]=M*w,e[1]=(y*u*r-f*m*r-y*s*d+i*m*d+f*s*p-i*u*p)*w,e[2]=(a*m*r-y*l*r+y*s*c-i*m*c-a*s*p+i*l*p)*w,e[3]=(f*l*r-a*u*r-f*s*c+i*u*c+a*s*d-i*l*d)*w,e[4]=_*w,e[5]=(h*m*r-g*u*r+g*s*d-t*m*d-h*s*p+t*u*p)*w,e[6]=(g*l*r-o*m*r-g*s*c+t*m*c+o*s*p-t*l*p)*w,e[7]=(o*u*r-h*l*r+h*s*c-t*u*c-o*s*d+t*l*d)*w,e[8]=S*w,e[9]=(g*f*r-h*y*r-g*i*d+t*y*d+h*i*p-t*f*p)*w,e[10]=(o*y*r-g*a*r+g*i*c-t*y*c-o*i*p+t*a*p)*w,e[11]=(h*a*r-o*f*r-h*i*c+t*f*c+o*i*d-t*a*d)*w,e[12]=P*w,e[13]=(h*y*s-g*f*s+g*i*u-t*y*u-h*i*m+t*f*m)*w,e[14]=(g*a*s-o*y*s-g*i*l+t*y*l+o*i*m-t*a*m)*w,e[15]=(o*f*s-h*a*s+h*i*l-t*f*l-o*i*u+t*a*u)*w,this}scale(e){let t=this.elements,i=e.x,s=e.y,r=e.z;return t[0]*=i,t[4]*=s,t[8]*=r,t[1]*=i,t[5]*=s,t[9]*=r,t[2]*=i,t[6]*=s,t[10]*=r,t[3]*=i,t[7]*=s,t[11]*=r,this}getMaxScaleOnAxis(){let e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],i=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],s=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,i,s))}makeTranslation(e,t,i){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,i,0,0,0,1),this}makeRotationX(e){let t=Math.cos(e),i=Math.sin(e);return this.set(1,0,0,0,0,t,-i,0,0,i,t,0,0,0,0,1),this}makeRotationY(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,0,i,0,0,1,0,0,-i,0,t,0,0,0,0,1),this}makeRotationZ(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,0,i,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){let i=Math.cos(t),s=Math.sin(t),r=1-i,o=e.x,a=e.y,l=e.z,c=r*o,h=r*a;return this.set(c*o+i,c*a-s*l,c*l+s*a,0,c*a+s*l,h*a+i,h*l-s*o,0,c*l-s*a,h*l+s*o,r*l*l+i,0,0,0,0,1),this}makeScale(e,t,i){return this.set(e,0,0,0,0,t,0,0,0,0,i,0,0,0,0,1),this}makeShear(e,t,i,s,r,o){return this.set(1,i,r,0,e,1,o,0,t,s,1,0,0,0,0,1),this}compose(e,t,i){let s=this.elements,r=t._x,o=t._y,a=t._z,l=t._w,c=r+r,h=o+o,f=a+a,u=r*c,d=r*h,g=r*f,y=o*h,m=o*f,p=a*f,M=l*c,_=l*h,S=l*f,P=i.x,C=i.y,w=i.z;return s[0]=(1-(y+p))*P,s[1]=(d+S)*P,s[2]=(g-_)*P,s[3]=0,s[4]=(d-S)*C,s[5]=(1-(u+p))*C,s[6]=(m+M)*C,s[7]=0,s[8]=(g+_)*w,s[9]=(m-M)*w,s[10]=(1-(u+y))*w,s[11]=0,s[12]=e.x,s[13]=e.y,s[14]=e.z,s[15]=1,this}decompose(e,t,i){let s=this.elements,r=Fs.set(s[0],s[1],s[2]).length(),o=Fs.set(s[4],s[5],s[6]).length(),a=Fs.set(s[8],s[9],s[10]).length();this.determinant()<0&&(r=-r),e.x=s[12],e.y=s[13],e.z=s[14],Xn.copy(this);let c=1/r,h=1/o,f=1/a;return Xn.elements[0]*=c,Xn.elements[1]*=c,Xn.elements[2]*=c,Xn.elements[4]*=h,Xn.elements[5]*=h,Xn.elements[6]*=h,Xn.elements[8]*=f,Xn.elements[9]*=f,Xn.elements[10]*=f,t.setFromRotationMatrix(Xn),i.x=r,i.y=o,i.z=a,this}makePerspective(e,t,i,s,r,o,a=Mi){let l=this.elements,c=2*r/(t-e),h=2*r/(i-s),f=(t+e)/(t-e),u=(i+s)/(i-s),d,g;if(a===Mi)d=-(o+r)/(o-r),g=-2*o*r/(o-r);else if(a===va)d=-o/(o-r),g=-o*r/(o-r);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+a);return l[0]=c,l[4]=0,l[8]=f,l[12]=0,l[1]=0,l[5]=h,l[9]=u,l[13]=0,l[2]=0,l[6]=0,l[10]=d,l[14]=g,l[3]=0,l[7]=0,l[11]=-1,l[15]=0,this}makeOrthographic(e,t,i,s,r,o,a=Mi){let l=this.elements,c=1/(t-e),h=1/(i-s),f=1/(o-r),u=(t+e)*c,d=(i+s)*h,g,y;if(a===Mi)g=(o+r)*f,y=-2*f;else if(a===va)g=r*f,y=-1*f;else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+a);return l[0]=2*c,l[4]=0,l[8]=0,l[12]=-u,l[1]=0,l[5]=2*h,l[9]=0,l[13]=-d,l[2]=0,l[6]=0,l[10]=y,l[14]=-g,l[3]=0,l[7]=0,l[11]=0,l[15]=1,this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<16;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<16;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e[t+9]=i[9],e[t+10]=i[10],e[t+11]=i[11],e[t+12]=i[12],e[t+13]=i[13],e[t+14]=i[14],e[t+15]=i[15],e}},Fs=new x,Xn=new bt,K0=new x(0,0,0),j0=new x(1,1,1),Ni=new x,Go=new x,wn=new x,rf=new bt,of=new xn,Ta=class n{constructor(e=0,t=0,i=0,s=n.DEFAULT_ORDER){this.isEuler=!0,this._x=e,this._y=t,this._z=i,this._order=s}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,i,s=this._order){return this._x=e,this._y=t,this._z=i,this._order=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,i=!0){let s=e.elements,r=s[0],o=s[4],a=s[8],l=s[1],c=s[5],h=s[9],f=s[2],u=s[6],d=s[10];switch(t){case"XYZ":this._y=Math.asin(Bt(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(-h,d),this._z=Math.atan2(-o,r)):(this._x=Math.atan2(u,c),this._z=0);break;case"YXZ":this._x=Math.asin(-Bt(h,-1,1)),Math.abs(h)<.9999999?(this._y=Math.atan2(a,d),this._z=Math.atan2(l,c)):(this._y=Math.atan2(-f,r),this._z=0);break;case"ZXY":this._x=Math.asin(Bt(u,-1,1)),Math.abs(u)<.9999999?(this._y=Math.atan2(-f,d),this._z=Math.atan2(-o,c)):(this._y=0,this._z=Math.atan2(l,r));break;case"ZYX":this._y=Math.asin(-Bt(f,-1,1)),Math.abs(f)<.9999999?(this._x=Math.atan2(u,d),this._z=Math.atan2(l,r)):(this._x=0,this._z=Math.atan2(-o,c));break;case"YZX":this._z=Math.asin(Bt(l,-1,1)),Math.abs(l)<.9999999?(this._x=Math.atan2(-h,c),this._y=Math.atan2(-f,r)):(this._x=0,this._y=Math.atan2(a,d));break;case"XZY":this._z=Math.asin(-Bt(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(u,c),this._y=Math.atan2(a,r)):(this._x=Math.atan2(-h,d),this._y=0);break;default:console.warn("THREE.Euler: .setFromRotationMatrix() encountered an unknown order: "+t)}return this._order=t,i===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,i){return rf.makeRotationFromQuaternion(e),this.setFromRotationMatrix(rf,t,i)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return of.setFromEuler(this),this.setFromQuaternion(of,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};Ta.DEFAULT_ORDER="XYZ";var Jr=class{constructor(){this.mask=1}set(e){this.mask=(1<<e|0)>>>0}enable(e){this.mask|=1<<e|0}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e|0}disable(e){this.mask&=~(1<<e|0)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return(this.mask&(1<<e|0))!==0}},Q0=0,af=new x,zs=new xn,yi=new bt,Wo=new x,Ur=new x,em=new x,tm=new xn,lf=new x(1,0,0),cf=new x(0,1,0),hf=new x(0,0,1),nm={type:"added"},im={type:"removed"},jt=class n extends ri{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:Q0++}),this.uuid=ii(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=n.DEFAULT_UP.clone();let e=new x,t=new Ta,i=new xn,s=new x(1,1,1);function r(){i.setFromEuler(t,!1)}function o(){t.setFromQuaternion(i,void 0,!1)}t._onChange(r),i._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:e},rotation:{configurable:!0,enumerable:!0,value:t},quaternion:{configurable:!0,enumerable:!0,value:i},scale:{configurable:!0,enumerable:!0,value:s},modelViewMatrix:{value:new bt},normalMatrix:{value:new ot}}),this.matrix=new bt,this.matrixWorld=new bt,this.matrixAutoUpdate=n.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=n.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new Jr,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.userData={}}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return zs.setFromAxisAngle(e,t),this.quaternion.multiply(zs),this}rotateOnWorldAxis(e,t){return zs.setFromAxisAngle(e,t),this.quaternion.premultiply(zs),this}rotateX(e){return this.rotateOnAxis(lf,e)}rotateY(e){return this.rotateOnAxis(cf,e)}rotateZ(e){return this.rotateOnAxis(hf,e)}translateOnAxis(e,t){return af.copy(e).applyQuaternion(this.quaternion),this.position.add(af.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis(lf,e)}translateY(e){return this.translateOnAxis(cf,e)}translateZ(e){return this.translateOnAxis(hf,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(yi.copy(this.matrixWorld).invert())}lookAt(e,t,i){e.isVector3?Wo.copy(e):Wo.set(e,t,i);let s=this.parent;this.updateWorldMatrix(!0,!1),Ur.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?yi.lookAt(Ur,Wo,this.up):yi.lookAt(Wo,Ur,this.up),this.quaternion.setFromRotationMatrix(yi),s&&(yi.extractRotation(s.matrixWorld),zs.setFromRotationMatrix(yi),this.quaternion.premultiply(zs.invert()))}add(e){if(arguments.length>1){for(let t=0;t<arguments.length;t++)this.add(arguments[t]);return this}return e===this?(console.error("THREE.Object3D.add: object can't be added as a child of itself.",e),this):(e&&e.isObject3D?(e.parent!==null&&e.parent.remove(e),e.parent=this,this.children.push(e),e.dispatchEvent(nm)):console.error("THREE.Object3D.add: object not an instance of THREE.Object3D.",e),this)}remove(e){if(arguments.length>1){for(let i=0;i<arguments.length;i++)this.remove(arguments[i]);return this}let t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(im)),this}removeFromParent(){let e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),yi.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),yi.multiply(e.parent.matrixWorld)),e.applyMatrix4(yi),this.add(e),e.updateWorldMatrix(!1,!0),this}getObjectById(e){return this.getObjectByProperty("id",e)}getObjectByName(e){return this.getObjectByProperty("name",e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let i=0,s=this.children.length;i<s;i++){let o=this.children[i].getObjectByProperty(e,t);if(o!==void 0)return o}}getObjectsByProperty(e,t,i=[]){this[e]===t&&i.push(this);let s=this.children;for(let r=0,o=s.length;r<o;r++)s[r].getObjectsByProperty(e,t,i);return i}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(Ur,e,em),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(Ur,tm,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);let t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}traverse(e){e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverseVisible(e)}traverseAncestors(e){let t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale),this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix),this.matrixWorldNeedsUpdate=!1,e=!0);let t=this.children;for(let i=0,s=t.length;i<s;i++){let r=t[i];(r.matrixWorldAutoUpdate===!0||e===!0)&&r.updateMatrixWorld(e)}}updateWorldMatrix(e,t){let i=this.parent;if(e===!0&&i!==null&&i.matrixWorldAutoUpdate===!0&&i.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix),t===!0){let s=this.children;for(let r=0,o=s.length;r<o;r++){let a=s[r];a.matrixWorldAutoUpdate===!0&&a.updateWorldMatrix(!1,!0)}}}toJSON(e){let t=e===void 0||typeof e=="string",i={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},i.metadata={version:4.6,type:"Object",generator:"Object3D.toJSON"});let s={};s.uuid=this.uuid,s.type=this.type,this.name!==""&&(s.name=this.name),this.castShadow===!0&&(s.castShadow=!0),this.receiveShadow===!0&&(s.receiveShadow=!0),this.visible===!1&&(s.visible=!1),this.frustumCulled===!1&&(s.frustumCulled=!1),this.renderOrder!==0&&(s.renderOrder=this.renderOrder),Object.keys(this.userData).length>0&&(s.userData=this.userData),s.layers=this.layers.mask,s.matrix=this.matrix.toArray(),s.up=this.up.toArray(),this.matrixAutoUpdate===!1&&(s.matrixAutoUpdate=!1),this.isInstancedMesh&&(s.type="InstancedMesh",s.count=this.count,s.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(s.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(s.type="BatchedMesh",s.perObjectFrustumCulled=this.perObjectFrustumCulled,s.sortObjects=this.sortObjects,s.drawRanges=this._drawRanges,s.reservedRanges=this._reservedRanges,s.visibility=this._visibility,s.active=this._active,s.bounds=this._bounds.map(a=>({boxInitialized:a.boxInitialized,boxMin:a.box.min.toArray(),boxMax:a.box.max.toArray(),sphereInitialized:a.sphereInitialized,sphereRadius:a.sphere.radius,sphereCenter:a.sphere.center.toArray()})),s.maxGeometryCount=this._maxGeometryCount,s.maxVertexCount=this._maxVertexCount,s.maxIndexCount=this._maxIndexCount,s.geometryInitialized=this._geometryInitialized,s.geometryCount=this._geometryCount,s.matricesTexture=this._matricesTexture.toJSON(e),this.boundingSphere!==null&&(s.boundingSphere={center:s.boundingSphere.center.toArray(),radius:s.boundingSphere.radius}),this.boundingBox!==null&&(s.boundingBox={min:s.boundingBox.min.toArray(),max:s.boundingBox.max.toArray()}));function r(a,l){return a[l.uuid]===void 0&&(a[l.uuid]=l.toJSON(e)),l.uuid}if(this.isScene)this.background&&(this.background.isColor?s.background=this.background.toJSON():this.background.isTexture&&(s.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(s.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){s.geometry=r(e.geometries,this.geometry);let a=this.geometry.parameters;if(a!==void 0&&a.shapes!==void 0){let l=a.shapes;if(Array.isArray(l))for(let c=0,h=l.length;c<h;c++){let f=l[c];r(e.shapes,f)}else r(e.shapes,l)}}if(this.isSkinnedMesh&&(s.bindMode=this.bindMode,s.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(r(e.skeletons,this.skeleton),s.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){let a=[];for(let l=0,c=this.material.length;l<c;l++)a.push(r(e.materials,this.material[l]));s.material=a}else s.material=r(e.materials,this.material);if(this.children.length>0){s.children=[];for(let a=0;a<this.children.length;a++)s.children.push(this.children[a].toJSON(e).object)}if(this.animations.length>0){s.animations=[];for(let a=0;a<this.animations.length;a++){let l=this.animations[a];s.animations.push(r(e.animations,l))}}if(t){let a=o(e.geometries),l=o(e.materials),c=o(e.textures),h=o(e.images),f=o(e.shapes),u=o(e.skeletons),d=o(e.animations),g=o(e.nodes);a.length>0&&(i.geometries=a),l.length>0&&(i.materials=l),c.length>0&&(i.textures=c),h.length>0&&(i.images=h),f.length>0&&(i.shapes=f),u.length>0&&(i.skeletons=u),d.length>0&&(i.animations=d),g.length>0&&(i.nodes=g)}return i.object=s,i;function o(a){let l=[];for(let c in a){let h=a[c];delete h.metadata,l.push(h)}return l}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let i=0;i<e.children.length;i++){let s=e.children[i];this.add(s.clone())}return this}};jt.DEFAULT_UP=new x(0,1,0);jt.DEFAULT_MATRIX_AUTO_UPDATE=!0;jt.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;var qn=new x,_i=new x,tc=new x,vi=new x,Bs=new x,ks=new x,uf=new x,nc=new x,ic=new x,sc=new x,Xo=!1,hs=class n{constructor(e=new x,t=new x,i=new x){this.a=e,this.b=t,this.c=i}static getNormal(e,t,i,s){s.subVectors(i,t),qn.subVectors(e,t),s.cross(qn);let r=s.lengthSq();return r>0?s.multiplyScalar(1/Math.sqrt(r)):s.set(0,0,0)}static getBarycoord(e,t,i,s,r){qn.subVectors(s,t),_i.subVectors(i,t),tc.subVectors(e,t);let o=qn.dot(qn),a=qn.dot(_i),l=qn.dot(tc),c=_i.dot(_i),h=_i.dot(tc),f=o*c-a*a;if(f===0)return r.set(0,0,0),null;let u=1/f,d=(c*l-a*h)*u,g=(o*h-a*l)*u;return r.set(1-d-g,g,d)}static containsPoint(e,t,i,s){return this.getBarycoord(e,t,i,s,vi)===null?!1:vi.x>=0&&vi.y>=0&&vi.x+vi.y<=1}static getUV(e,t,i,s,r,o,a,l){return Xo===!1&&(console.warn("THREE.Triangle.getUV() has been renamed to THREE.Triangle.getInterpolation()."),Xo=!0),this.getInterpolation(e,t,i,s,r,o,a,l)}static getInterpolation(e,t,i,s,r,o,a,l){return this.getBarycoord(e,t,i,s,vi)===null?(l.x=0,l.y=0,"z"in l&&(l.z=0),"w"in l&&(l.w=0),null):(l.setScalar(0),l.addScaledVector(r,vi.x),l.addScaledVector(o,vi.y),l.addScaledVector(a,vi.z),l)}static isFrontFacing(e,t,i,s){return qn.subVectors(i,t),_i.subVectors(e,t),qn.cross(_i).dot(s)<0}set(e,t,i){return this.a.copy(e),this.b.copy(t),this.c.copy(i),this}setFromPointsAndIndices(e,t,i,s){return this.a.copy(e[t]),this.b.copy(e[i]),this.c.copy(e[s]),this}setFromAttributeAndIndices(e,t,i,s){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,i),this.c.fromBufferAttribute(e,s),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return qn.subVectors(this.c,this.b),_i.subVectors(this.a,this.b),qn.cross(_i).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(e){return n.getNormal(this.a,this.b,this.c,e)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(e,t){return n.getBarycoord(e,this.a,this.b,this.c,t)}getUV(e,t,i,s,r){return Xo===!1&&(console.warn("THREE.Triangle.getUV() has been renamed to THREE.Triangle.getInterpolation()."),Xo=!0),n.getInterpolation(e,this.a,this.b,this.c,t,i,s,r)}getInterpolation(e,t,i,s,r){return n.getInterpolation(e,this.a,this.b,this.c,t,i,s,r)}containsPoint(e){return n.containsPoint(e,this.a,this.b,this.c)}isFrontFacing(e){return n.isFrontFacing(this.a,this.b,this.c,e)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){let i=this.a,s=this.b,r=this.c,o,a;Bs.subVectors(s,i),ks.subVectors(r,i),nc.subVectors(e,i);let l=Bs.dot(nc),c=ks.dot(nc);if(l<=0&&c<=0)return t.copy(i);ic.subVectors(e,s);let h=Bs.dot(ic),f=ks.dot(ic);if(h>=0&&f<=h)return t.copy(s);let u=l*f-h*c;if(u<=0&&l>=0&&h<=0)return o=l/(l-h),t.copy(i).addScaledVector(Bs,o);sc.subVectors(e,r);let d=Bs.dot(sc),g=ks.dot(sc);if(g>=0&&d<=g)return t.copy(r);let y=d*c-l*g;if(y<=0&&c>=0&&g<=0)return a=c/(c-g),t.copy(i).addScaledVector(ks,a);let m=h*g-d*f;if(m<=0&&f-h>=0&&d-g>=0)return uf.subVectors(r,s),a=(f-h)/(f-h+(d-g)),t.copy(s).addScaledVector(uf,a);let p=1/(m+y+u);return o=y*p,a=u*p,t.copy(i).addScaledVector(Bs,o).addScaledVector(ks,a)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}},fd={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},Oi={h:0,s:0,l:0},qo={h:0,s:0,l:0};function rc(n,e,t){return t<0&&(t+=1),t>1&&(t-=1),t<1/6?n+(e-n)*6*t:t<1/2?e:t<2/3?n+(e-n)*6*(2/3-t):n}var ye=class{constructor(e,t,i){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,i)}set(e,t,i){if(t===void 0&&i===void 0){let s=e;s&&s.isColor?this.copy(s):typeof s=="number"?this.setHex(s):typeof s=="string"&&this.setStyle(s)}else this.setRGB(e,t,i);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=Dt){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,gt.toWorkingColorSpace(this,t),this}setRGB(e,t,i,s=gt.workingColorSpace){return this.r=e,this.g=t,this.b=i,gt.toWorkingColorSpace(this,s),this}setHSL(e,t,i,s=gt.workingColorSpace){if(e=vh(e,1),t=Bt(t,0,1),i=Bt(i,0,1),t===0)this.r=this.g=this.b=i;else{let r=i<=.5?i*(1+t):i+t-i*t,o=2*i-r;this.r=rc(o,r,e+1/3),this.g=rc(o,r,e),this.b=rc(o,r,e-1/3)}return gt.toWorkingColorSpace(this,s),this}setStyle(e,t=Dt){function i(r){r!==void 0&&parseFloat(r)<1&&console.warn("THREE.Color: Alpha component of "+e+" will be ignored.")}let s;if(s=/^(\w+)\(([^\)]*)\)/.exec(e)){let r,o=s[1],a=s[2];switch(o){case"rgb":case"rgba":if(r=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setRGB(Math.min(255,parseInt(r[1],10))/255,Math.min(255,parseInt(r[2],10))/255,Math.min(255,parseInt(r[3],10))/255,t);if(r=/^\s*(\d+)\%\s*,\s*(\d+)\%\s*,\s*(\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setRGB(Math.min(100,parseInt(r[1],10))/100,Math.min(100,parseInt(r[2],10))/100,Math.min(100,parseInt(r[3],10))/100,t);break;case"hsl":case"hsla":if(r=/^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\%\s*,\s*(\d*\.?\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setHSL(parseFloat(r[1])/360,parseFloat(r[2])/100,parseFloat(r[3])/100,t);break;default:console.warn("THREE.Color: Unknown color model "+e)}}else if(s=/^\#([A-Fa-f\d]+)$/.exec(e)){let r=s[1],o=r.length;if(o===3)return this.setRGB(parseInt(r.charAt(0),16)/15,parseInt(r.charAt(1),16)/15,parseInt(r.charAt(2),16)/15,t);if(o===6)return this.setHex(parseInt(r,16),t);console.warn("THREE.Color: Invalid hex color "+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=Dt){let i=fd[e.toLowerCase()];return i!==void 0?this.setHex(i,t):console.warn("THREE.Color: Unknown color "+e),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=tr(e.r),this.g=tr(e.g),this.b=tr(e.b),this}copyLinearToSRGB(e){return this.r=Yl(e.r),this.g=Yl(e.g),this.b=Yl(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=Dt){return gt.fromWorkingColorSpace(tn.copy(this),e),Math.round(Bt(tn.r*255,0,255))*65536+Math.round(Bt(tn.g*255,0,255))*256+Math.round(Bt(tn.b*255,0,255))}getHexString(e=Dt){return("000000"+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=gt.workingColorSpace){gt.fromWorkingColorSpace(tn.copy(this),t);let i=tn.r,s=tn.g,r=tn.b,o=Math.max(i,s,r),a=Math.min(i,s,r),l,c,h=(a+o)/2;if(a===o)l=0,c=0;else{let f=o-a;switch(c=h<=.5?f/(o+a):f/(2-o-a),o){case i:l=(s-r)/f+(s<r?6:0);break;case s:l=(r-i)/f+2;break;case r:l=(i-s)/f+4;break}l/=6}return e.h=l,e.s=c,e.l=h,e}getRGB(e,t=gt.workingColorSpace){return gt.fromWorkingColorSpace(tn.copy(this),t),e.r=tn.r,e.g=tn.g,e.b=tn.b,e}getStyle(e=Dt){gt.fromWorkingColorSpace(tn.copy(this),e);let t=tn.r,i=tn.g,s=tn.b;return e!==Dt?`color(${e} ${t.toFixed(3)} ${i.toFixed(3)} ${s.toFixed(3)})`:`rgb(${Math.round(t*255)},${Math.round(i*255)},${Math.round(s*255)})`}offsetHSL(e,t,i){return this.getHSL(Oi),this.setHSL(Oi.h+e,Oi.s+t,Oi.l+i)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,i){return this.r=e.r+(t.r-e.r)*i,this.g=e.g+(t.g-e.g)*i,this.b=e.b+(t.b-e.b)*i,this}lerpHSL(e,t){this.getHSL(Oi),e.getHSL(qo);let i=Hr(Oi.h,qo.h,t),s=Hr(Oi.s,qo.s,t),r=Hr(Oi.l,qo.l,t);return this.setHSL(i,s,r),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){let t=this.r,i=this.g,s=this.b,r=e.elements;return this.r=r[0]*t+r[3]*i+r[6]*s,this.g=r[1]*t+r[4]*i+r[7]*s,this.b=r[2]*t+r[5]*i+r[8]*s,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},tn=new ye;ye.NAMES=fd;var sm=0,oi=class extends ri{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:sm++}),this.uuid=ii(),this.name="",this.type="Material",this.blending=ki,this.side=si,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=Mc,this.blendDst=bc,this.blendEquation=ls,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new ye(0,0,0),this.blendAlpha=0,this.depthFunc=da,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=Ku,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=Ls,this.stencilZFail=Ls,this.stencilZPass=Ls,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBuild(){}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(let t in e){let i=e[t];if(i===void 0){console.warn(`THREE.Material: parameter '${t}' has value of undefined.`);continue}let s=this[t];if(s===void 0){console.warn(`THREE.Material: '${t}' is not a property of THREE.${this.type}.`);continue}s&&s.isColor?s.set(i):s&&s.isVector3&&i&&i.isVector3?s.copy(i):this[t]=i}}toJSON(e){let t=e===void 0||typeof e=="string";t&&(e={textures:{},images:{}});let i={metadata:{version:4.6,type:"Material",generator:"Material.toJSON"}};i.uuid=this.uuid,i.type=this.type,this.name!==""&&(i.name=this.name),this.color&&this.color.isColor&&(i.color=this.color.getHex()),this.roughness!==void 0&&(i.roughness=this.roughness),this.metalness!==void 0&&(i.metalness=this.metalness),this.sheen!==void 0&&(i.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(i.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(i.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(i.emissive=this.emissive.getHex()),this.emissiveIntensity&&this.emissiveIntensity!==1&&(i.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(i.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(i.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(i.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(i.shininess=this.shininess),this.clearcoat!==void 0&&(i.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(i.clearcoatRoughness=this.clearcoatRoughness),this.clearcoatMap&&this.clearcoatMap.isTexture&&(i.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(i.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(i.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,i.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.iridescence!==void 0&&(i.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(i.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessRange!==void 0&&(i.iridescenceThicknessRange=this.iridescenceThicknessRange),this.iridescenceMap&&this.iridescenceMap.isTexture&&(i.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(i.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(i.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(i.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(i.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(i.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(i.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(i.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(i.lightMap=this.lightMap.toJSON(e).uuid,i.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(i.aoMap=this.aoMap.toJSON(e).uuid,i.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(i.bumpMap=this.bumpMap.toJSON(e).uuid,i.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(i.normalMap=this.normalMap.toJSON(e).uuid,i.normalMapType=this.normalMapType,i.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(i.displacementMap=this.displacementMap.toJSON(e).uuid,i.displacementScale=this.displacementScale,i.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(i.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(i.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(i.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(i.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(i.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(i.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(i.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(i.combine=this.combine)),this.envMapIntensity!==void 0&&(i.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(i.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(i.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(i.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(i.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(i.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(i.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(i.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&this.attenuationDistance!==1/0&&(i.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(i.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(i.size=this.size),this.shadowSide!==null&&(i.shadowSide=this.shadowSide),this.sizeAttenuation!==void 0&&(i.sizeAttenuation=this.sizeAttenuation),this.blending!==ki&&(i.blending=this.blending),this.side!==si&&(i.side=this.side),this.vertexColors===!0&&(i.vertexColors=!0),this.opacity<1&&(i.opacity=this.opacity),this.transparent===!0&&(i.transparent=!0),this.blendSrc!==Mc&&(i.blendSrc=this.blendSrc),this.blendDst!==bc&&(i.blendDst=this.blendDst),this.blendEquation!==ls&&(i.blendEquation=this.blendEquation),this.blendSrcAlpha!==null&&(i.blendSrcAlpha=this.blendSrcAlpha),this.blendDstAlpha!==null&&(i.blendDstAlpha=this.blendDstAlpha),this.blendEquationAlpha!==null&&(i.blendEquationAlpha=this.blendEquationAlpha),this.blendColor&&this.blendColor.isColor&&(i.blendColor=this.blendColor.getHex()),this.blendAlpha!==0&&(i.blendAlpha=this.blendAlpha),this.depthFunc!==da&&(i.depthFunc=this.depthFunc),this.depthTest===!1&&(i.depthTest=this.depthTest),this.depthWrite===!1&&(i.depthWrite=this.depthWrite),this.colorWrite===!1&&(i.colorWrite=this.colorWrite),this.stencilWriteMask!==255&&(i.stencilWriteMask=this.stencilWriteMask),this.stencilFunc!==Ku&&(i.stencilFunc=this.stencilFunc),this.stencilRef!==0&&(i.stencilRef=this.stencilRef),this.stencilFuncMask!==255&&(i.stencilFuncMask=this.stencilFuncMask),this.stencilFail!==Ls&&(i.stencilFail=this.stencilFail),this.stencilZFail!==Ls&&(i.stencilZFail=this.stencilZFail),this.stencilZPass!==Ls&&(i.stencilZPass=this.stencilZPass),this.stencilWrite===!0&&(i.stencilWrite=this.stencilWrite),this.rotation!==void 0&&this.rotation!==0&&(i.rotation=this.rotation),this.polygonOffset===!0&&(i.polygonOffset=!0),this.polygonOffsetFactor!==0&&(i.polygonOffsetFactor=this.polygonOffsetFactor),this.polygonOffsetUnits!==0&&(i.polygonOffsetUnits=this.polygonOffsetUnits),this.linewidth!==void 0&&this.linewidth!==1&&(i.linewidth=this.linewidth),this.dashSize!==void 0&&(i.dashSize=this.dashSize),this.gapSize!==void 0&&(i.gapSize=this.gapSize),this.scale!==void 0&&(i.scale=this.scale),this.dithering===!0&&(i.dithering=!0),this.alphaTest>0&&(i.alphaTest=this.alphaTest),this.alphaHash===!0&&(i.alphaHash=!0),this.alphaToCoverage===!0&&(i.alphaToCoverage=!0),this.premultipliedAlpha===!0&&(i.premultipliedAlpha=!0),this.forceSinglePass===!0&&(i.forceSinglePass=!0),this.wireframe===!0&&(i.wireframe=!0),this.wireframeLinewidth>1&&(i.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!=="round"&&(i.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!=="round"&&(i.wireframeLinejoin=this.wireframeLinejoin),this.flatShading===!0&&(i.flatShading=!0),this.visible===!1&&(i.visible=!1),this.toneMapped===!1&&(i.toneMapped=!1),this.fog===!1&&(i.fog=!1),Object.keys(this.userData).length>0&&(i.userData=this.userData);function s(r){let o=[];for(let a in r){let l=r[a];delete l.metadata,o.push(l)}return o}if(t){let r=s(e.textures),o=s(e.images);r.length>0&&(i.textures=r),o.length>0&&(i.images=o)}return i}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;let t=e.clippingPlanes,i=null;if(t!==null){let s=t.length;i=new Array(s);for(let r=0;r!==s;++r)i[r]=t[r].clone()}return this.clippingPlanes=i,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(e){e===!0&&this.version++}},$t=class extends oi{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new ye(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.combine=Qf,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}};var zt=new x,Yo=new J,sn=class{constructor(e,t,i=!1){if(Array.isArray(e))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,this.name="",this.array=e,this.itemSize=t,this.count=e!==void 0?e.length/t:0,this.normalized=i,this.usage=wc,this._updateRange={offset:0,count:-1},this.updateRanges=[],this.gpuType=zi,this.version=0}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}get updateRange(){return console.warn("THREE.BufferAttribute: updateRange() is deprecated and will be removed in r169. Use addUpdateRange() instead."),this._updateRange}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this}copyAt(e,t,i){e*=this.itemSize,i*=t.itemSize;for(let s=0,r=this.itemSize;s<r;s++)this.array[e+s]=t.array[i+s];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,i=this.count;t<i;t++)Yo.fromBufferAttribute(this,t),Yo.applyMatrix3(e),this.setXY(t,Yo.x,Yo.y);else if(this.itemSize===3)for(let t=0,i=this.count;t<i;t++)zt.fromBufferAttribute(this,t),zt.applyMatrix3(e),this.setXYZ(t,zt.x,zt.y,zt.z);return this}applyMatrix4(e){for(let t=0,i=this.count;t<i;t++)zt.fromBufferAttribute(this,t),zt.applyMatrix4(e),this.setXYZ(t,zt.x,zt.y,zt.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)zt.fromBufferAttribute(this,t),zt.applyNormalMatrix(e),this.setXYZ(t,zt.x,zt.y,zt.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)zt.fromBufferAttribute(this,t),zt.transformDirection(e),this.setXYZ(t,zt.x,zt.y,zt.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let i=this.array[e*this.itemSize+t];return this.normalized&&(i=ti(i,this.array)),i}setComponent(e,t,i){return this.normalized&&(i=vt(i,this.array)),this.array[e*this.itemSize+t]=i,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=ti(t,this.array)),t}setX(e,t){return this.normalized&&(t=vt(t,this.array)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=ti(t,this.array)),t}setY(e,t){return this.normalized&&(t=vt(t,this.array)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=ti(t,this.array)),t}setZ(e,t){return this.normalized&&(t=vt(t,this.array)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=ti(t,this.array)),t}setW(e,t){return this.normalized&&(t=vt(t,this.array)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,i){return e*=this.itemSize,this.normalized&&(t=vt(t,this.array),i=vt(i,this.array)),this.array[e+0]=t,this.array[e+1]=i,this}setXYZ(e,t,i,s){return e*=this.itemSize,this.normalized&&(t=vt(t,this.array),i=vt(i,this.array),s=vt(s,this.array)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this}setXYZW(e,t,i,s,r){return e*=this.itemSize,this.normalized&&(t=vt(t,this.array),i=vt(i,this.array),s=vt(s,this.array),r=vt(r,this.array)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this.array[e+3]=r,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return this.name!==""&&(e.name=this.name),this.usage!==wc&&(e.usage=this.usage),e}};var wa=class extends sn{constructor(e,t,i){super(new Uint16Array(e),t,i)}};var Aa=class extends sn{constructor(e,t,i){super(new Uint32Array(e),t,i)}};var Ze=class extends sn{constructor(e,t,i){super(new Float32Array(e),t,i)}};var rm=0,Nn=new bt,oc=new jt,Hs=new x,An=new Si,Nr=new Si,Jt=new x,Et=class n extends ri{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:rm++}),this.uuid=ii(),this.name="",this.type="BufferGeometry",this.index=null,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={}}getIndex(){return this.index}setIndex(e){return Array.isArray(e)?this.index=new(ud(e)?Aa:wa)(e,1):this.index=e,this}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,i=0){this.groups.push({start:e,count:t,materialIndex:i})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){let t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);let i=this.attributes.normal;if(i!==void 0){let r=new ot().getNormalMatrix(e);i.applyNormalMatrix(r),i.needsUpdate=!0}let s=this.attributes.tangent;return s!==void 0&&(s.transformDirection(e),s.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}applyQuaternion(e){return Nn.makeRotationFromQuaternion(e),this.applyMatrix4(Nn),this}rotateX(e){return Nn.makeRotationX(e),this.applyMatrix4(Nn),this}rotateY(e){return Nn.makeRotationY(e),this.applyMatrix4(Nn),this}rotateZ(e){return Nn.makeRotationZ(e),this.applyMatrix4(Nn),this}translate(e,t,i){return Nn.makeTranslation(e,t,i),this.applyMatrix4(Nn),this}scale(e,t,i){return Nn.makeScale(e,t,i),this.applyMatrix4(Nn),this}lookAt(e){return oc.lookAt(e),oc.updateMatrix(),this.applyMatrix4(oc.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(Hs).negate(),this.translate(Hs.x,Hs.y,Hs.z),this}setFromPoints(e){let t=[];for(let i=0,s=e.length;i<s;i++){let r=e[i];t.push(r.x,r.y,r.z||0)}return this.setAttribute("position",new Ze(t,3)),this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new Si);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error('THREE.BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box. Alternatively set "mesh.frustumCulled" to "false".',this),this.boundingBox.set(new x(-1/0,-1/0,-1/0),new x(1/0,1/0,1/0));return}if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let i=0,s=t.length;i<s;i++){let r=t[i];An.setFromBufferAttribute(r),this.morphTargetsRelative?(Jt.addVectors(this.boundingBox.min,An.min),this.boundingBox.expandByPoint(Jt),Jt.addVectors(this.boundingBox.max,An.max),this.boundingBox.expandByPoint(Jt)):(this.boundingBox.expandByPoint(An.min),this.boundingBox.expandByPoint(An.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&console.error('THREE.BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new or);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error('THREE.BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere. Alternatively set "mesh.frustumCulled" to "false".',this),this.boundingSphere.set(new x,1/0);return}if(e){let i=this.boundingSphere.center;if(An.setFromBufferAttribute(e),t)for(let r=0,o=t.length;r<o;r++){let a=t[r];Nr.setFromBufferAttribute(a),this.morphTargetsRelative?(Jt.addVectors(An.min,Nr.min),An.expandByPoint(Jt),Jt.addVectors(An.max,Nr.max),An.expandByPoint(Jt)):(An.expandByPoint(Nr.min),An.expandByPoint(Nr.max))}An.getCenter(i);let s=0;for(let r=0,o=e.count;r<o;r++)Jt.fromBufferAttribute(e,r),s=Math.max(s,i.distanceToSquared(Jt));if(t)for(let r=0,o=t.length;r<o;r++){let a=t[r],l=this.morphTargetsRelative;for(let c=0,h=a.count;c<h;c++)Jt.fromBufferAttribute(a,c),l&&(Hs.fromBufferAttribute(e,c),Jt.add(Hs)),s=Math.max(s,i.distanceToSquared(Jt))}this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius)&&console.error('THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){let e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){console.error("THREE.BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}let i=e.array,s=t.position.array,r=t.normal.array,o=t.uv.array,a=s.length/3;this.hasAttribute("tangent")===!1&&this.setAttribute("tangent",new sn(new Float32Array(4*a),4));let l=this.getAttribute("tangent").array,c=[],h=[];for(let v=0;v<a;v++)c[v]=new x,h[v]=new x;let f=new x,u=new x,d=new x,g=new J,y=new J,m=new J,p=new x,M=new x;function _(v,L,F){f.fromArray(s,v*3),u.fromArray(s,L*3),d.fromArray(s,F*3),g.fromArray(o,v*2),y.fromArray(o,L*2),m.fromArray(o,F*2),u.sub(f),d.sub(f),y.sub(g),m.sub(g);let X=1/(y.x*m.y-m.x*y.y);isFinite(X)&&(p.copy(u).multiplyScalar(m.y).addScaledVector(d,-y.y).multiplyScalar(X),M.copy(d).multiplyScalar(y.x).addScaledVector(u,-m.x).multiplyScalar(X),c[v].add(p),c[L].add(p),c[F].add(p),h[v].add(M),h[L].add(M),h[F].add(M))}let S=this.groups;S.length===0&&(S=[{start:0,count:i.length}]);for(let v=0,L=S.length;v<L;++v){let F=S[v],X=F.start,U=F.count;for(let B=X,G=X+U;B<G;B+=3)_(i[B+0],i[B+1],i[B+2])}let P=new x,C=new x,w=new x,D=new x;function b(v){w.fromArray(r,v*3),D.copy(w);let L=c[v];P.copy(L),P.sub(w.multiplyScalar(w.dot(L))).normalize(),C.crossVectors(D,L);let X=C.dot(h[v])<0?-1:1;l[v*4]=P.x,l[v*4+1]=P.y,l[v*4+2]=P.z,l[v*4+3]=X}for(let v=0,L=S.length;v<L;++v){let F=S[v],X=F.start,U=F.count;for(let B=X,G=X+U;B<G;B+=3)b(i[B+0]),b(i[B+1]),b(i[B+2])}}computeVertexNormals(){let e=this.index,t=this.getAttribute("position");if(t!==void 0){let i=this.getAttribute("normal");if(i===void 0)i=new sn(new Float32Array(t.count*3),3),this.setAttribute("normal",i);else for(let u=0,d=i.count;u<d;u++)i.setXYZ(u,0,0,0);let s=new x,r=new x,o=new x,a=new x,l=new x,c=new x,h=new x,f=new x;if(e)for(let u=0,d=e.count;u<d;u+=3){let g=e.getX(u+0),y=e.getX(u+1),m=e.getX(u+2);s.fromBufferAttribute(t,g),r.fromBufferAttribute(t,y),o.fromBufferAttribute(t,m),h.subVectors(o,r),f.subVectors(s,r),h.cross(f),a.fromBufferAttribute(i,g),l.fromBufferAttribute(i,y),c.fromBufferAttribute(i,m),a.add(h),l.add(h),c.add(h),i.setXYZ(g,a.x,a.y,a.z),i.setXYZ(y,l.x,l.y,l.z),i.setXYZ(m,c.x,c.y,c.z)}else for(let u=0,d=t.count;u<d;u+=3)s.fromBufferAttribute(t,u+0),r.fromBufferAttribute(t,u+1),o.fromBufferAttribute(t,u+2),h.subVectors(o,r),f.subVectors(s,r),h.cross(f),i.setXYZ(u+0,h.x,h.y,h.z),i.setXYZ(u+1,h.x,h.y,h.z),i.setXYZ(u+2,h.x,h.y,h.z);this.normalizeNormals(),i.needsUpdate=!0}}normalizeNormals(){let e=this.attributes.normal;for(let t=0,i=e.count;t<i;t++)Jt.fromBufferAttribute(e,t),Jt.normalize(),e.setXYZ(t,Jt.x,Jt.y,Jt.z)}toNonIndexed(){function e(a,l){let c=a.array,h=a.itemSize,f=a.normalized,u=new c.constructor(l.length*h),d=0,g=0;for(let y=0,m=l.length;y<m;y++){a.isInterleavedBufferAttribute?d=l[y]*a.data.stride+a.offset:d=l[y]*h;for(let p=0;p<h;p++)u[g++]=c[d++]}return new sn(u,h,f)}if(this.index===null)return console.warn("THREE.BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;let t=new n,i=this.index.array,s=this.attributes;for(let a in s){let l=s[a],c=e(l,i);t.setAttribute(a,c)}let r=this.morphAttributes;for(let a in r){let l=[],c=r[a];for(let h=0,f=c.length;h<f;h++){let u=c[h],d=e(u,i);l.push(d)}t.morphAttributes[a]=l}t.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;for(let a=0,l=o.length;a<l;a++){let c=o[a];t.addGroup(c.start,c.count,c.materialIndex)}return t}toJSON(){let e={metadata:{version:4.6,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(e.uuid=this.uuid,e.type=this.type,this.name!==""&&(e.name=this.name),Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0){let l=this.parameters;for(let c in l)l[c]!==void 0&&(e[c]=l[c]);return e}e.data={attributes:{}};let t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});let i=this.attributes;for(let l in i){let c=i[l];e.data.attributes[l]=c.toJSON(e.data)}let s={},r=!1;for(let l in this.morphAttributes){let c=this.morphAttributes[l],h=[];for(let f=0,u=c.length;f<u;f++){let d=c[f];h.push(d.toJSON(e.data))}h.length>0&&(s[l]=h,r=!0)}r&&(e.data.morphAttributes=s,e.data.morphTargetsRelative=this.morphTargetsRelative);let o=this.groups;o.length>0&&(e.data.groups=JSON.parse(JSON.stringify(o)));let a=this.boundingSphere;return a!==null&&(e.data.boundingSphere={center:a.center.toArray(),radius:a.radius}),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let t={};this.name=e.name;let i=e.index;i!==null&&this.setIndex(i.clone(t));let s=e.attributes;for(let c in s){let h=s[c];this.setAttribute(c,h.clone(t))}let r=e.morphAttributes;for(let c in r){let h=[],f=r[c];for(let u=0,d=f.length;u<d;u++)h.push(f[u].clone(t));this.morphAttributes[c]=h}this.morphTargetsRelative=e.morphTargetsRelative;let o=e.groups;for(let c=0,h=o.length;c<h;c++){let f=o[c];this.addGroup(f.start,f.count,f.materialIndex)}let a=e.boundingBox;a!==null&&(this.boundingBox=a.clone());let l=e.boundingSphere;return l!==null&&(this.boundingSphere=l.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this}dispose(){this.dispatchEvent({type:"dispose"})}},ff=new bt,rs=new ps,Zo=new or,df=new x,Vs=new x,Gs=new x,Ws=new x,ac=new x,Jo=new x,$o=new J,Ko=new J,jo=new J,pf=new x,mf=new x,gf=new x,Qo=new x,ea=new x,tt=class extends jt{constructor(e=new Et,t=new $t){super(),this.isMesh=!0,this.type="Mesh",this.geometry=e,this.material=t,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0&&(this.morphTargetInfluences=e.morphTargetInfluences.slice()),e.morphTargetDictionary!==void 0&&(this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary)),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}getVertexPosition(e,t){let i=this.geometry,s=i.attributes.position,r=i.morphAttributes.position,o=i.morphTargetsRelative;t.fromBufferAttribute(s,e);let a=this.morphTargetInfluences;if(r&&a){Jo.set(0,0,0);for(let l=0,c=r.length;l<c;l++){let h=a[l],f=r[l];h!==0&&(ac.fromBufferAttribute(f,e),o?Jo.addScaledVector(ac,h):Jo.addScaledVector(ac.sub(t),h))}t.add(Jo)}return t}raycast(e,t){let i=this.geometry,s=this.material,r=this.matrixWorld;s!==void 0&&(i.boundingSphere===null&&i.computeBoundingSphere(),Zo.copy(i.boundingSphere),Zo.applyMatrix4(r),rs.copy(e.ray).recast(e.near),!(Zo.containsPoint(rs.origin)===!1&&(rs.intersectSphere(Zo,df)===null||rs.origin.distanceToSquared(df)>(e.far-e.near)**2))&&(ff.copy(r).invert(),rs.copy(e.ray).applyMatrix4(ff),!(i.boundingBox!==null&&rs.intersectsBox(i.boundingBox)===!1)&&this._computeIntersections(e,t,rs)))}_computeIntersections(e,t,i){let s,r=this.geometry,o=this.material,a=r.index,l=r.attributes.position,c=r.attributes.uv,h=r.attributes.uv1,f=r.attributes.normal,u=r.groups,d=r.drawRange;if(a!==null)if(Array.isArray(o))for(let g=0,y=u.length;g<y;g++){let m=u[g],p=o[m.materialIndex],M=Math.max(m.start,d.start),_=Math.min(a.count,Math.min(m.start+m.count,d.start+d.count));for(let S=M,P=_;S<P;S+=3){let C=a.getX(S),w=a.getX(S+1),D=a.getX(S+2);s=ta(this,p,e,i,c,h,f,C,w,D),s&&(s.faceIndex=Math.floor(S/3),s.face.materialIndex=m.materialIndex,t.push(s))}}else{let g=Math.max(0,d.start),y=Math.min(a.count,d.start+d.count);for(let m=g,p=y;m<p;m+=3){let M=a.getX(m),_=a.getX(m+1),S=a.getX(m+2);s=ta(this,o,e,i,c,h,f,M,_,S),s&&(s.faceIndex=Math.floor(m/3),t.push(s))}}else if(l!==void 0)if(Array.isArray(o))for(let g=0,y=u.length;g<y;g++){let m=u[g],p=o[m.materialIndex],M=Math.max(m.start,d.start),_=Math.min(l.count,Math.min(m.start+m.count,d.start+d.count));for(let S=M,P=_;S<P;S+=3){let C=S,w=S+1,D=S+2;s=ta(this,p,e,i,c,h,f,C,w,D),s&&(s.faceIndex=Math.floor(S/3),s.face.materialIndex=m.materialIndex,t.push(s))}}else{let g=Math.max(0,d.start),y=Math.min(l.count,d.start+d.count);for(let m=g,p=y;m<p;m+=3){let M=m,_=m+1,S=m+2;s=ta(this,o,e,i,c,h,f,M,_,S),s&&(s.faceIndex=Math.floor(m/3),t.push(s))}}}};function om(n,e,t,i,s,r,o,a){let l;if(e.side===Ht?l=i.intersectTriangle(o,r,s,!0,a):l=i.intersectTriangle(s,r,o,e.side===si,a),l===null)return null;ea.copy(a),ea.applyMatrix4(n.matrixWorld);let c=t.ray.origin.distanceTo(ea);return c<t.near||c>t.far?null:{distance:c,point:ea.clone(),object:n}}function ta(n,e,t,i,s,r,o,a,l,c){n.getVertexPosition(a,Vs),n.getVertexPosition(l,Gs),n.getVertexPosition(c,Ws);let h=om(n,e,t,i,Vs,Gs,Ws,Qo);if(h){s&&($o.fromBufferAttribute(s,a),Ko.fromBufferAttribute(s,l),jo.fromBufferAttribute(s,c),h.uv=hs.getInterpolation(Qo,Vs,Gs,Ws,$o,Ko,jo,new J)),r&&($o.fromBufferAttribute(r,a),Ko.fromBufferAttribute(r,l),jo.fromBufferAttribute(r,c),h.uv1=hs.getInterpolation(Qo,Vs,Gs,Ws,$o,Ko,jo,new J),h.uv2=h.uv1),o&&(pf.fromBufferAttribute(o,a),mf.fromBufferAttribute(o,l),gf.fromBufferAttribute(o,c),h.normal=hs.getInterpolation(Qo,Vs,Gs,Ws,pf,mf,gf,new x),h.normal.dot(i.direction)>0&&h.normal.multiplyScalar(-1));let f={a,b:l,c,normal:new x,materialIndex:0};hs.getNormal(Vs,Gs,Ws,f.normal),h.face=f}return h}var zn=class n extends Et{constructor(e=1,t=1,i=1,s=1,r=1,o=1){super(),this.type="BoxGeometry",this.parameters={width:e,height:t,depth:i,widthSegments:s,heightSegments:r,depthSegments:o};let a=this;s=Math.floor(s),r=Math.floor(r),o=Math.floor(o);let l=[],c=[],h=[],f=[],u=0,d=0;g("z","y","x",-1,-1,i,t,e,o,r,0),g("z","y","x",1,-1,i,t,-e,o,r,1),g("x","z","y",1,1,e,i,t,s,o,2),g("x","z","y",1,-1,e,i,-t,s,o,3),g("x","y","z",1,-1,e,t,i,s,r,4),g("x","y","z",-1,-1,e,t,-i,s,r,5),this.setIndex(l),this.setAttribute("position",new Ze(c,3)),this.setAttribute("normal",new Ze(h,3)),this.setAttribute("uv",new Ze(f,2));function g(y,m,p,M,_,S,P,C,w,D,b){let v=S/w,L=P/D,F=S/2,X=P/2,U=C/2,B=w+1,G=D+1,te=0,ee=0,K=new x;for(let ae=0;ae<G;ae++){let ce=ae*L-X;for(let Ee=0;Ee<B;Ee++){let Z=Ee*v-F;K[y]=Z*M,K[m]=ce*_,K[p]=U,c.push(K.x,K.y,K.z),K[y]=0,K[m]=0,K[p]=C>0?1:-1,h.push(K.x,K.y,K.z),f.push(Ee/w),f.push(1-ae/D),te+=1}}for(let ae=0;ae<D;ae++)for(let ce=0;ce<w;ce++){let Ee=u+ce+B*ae,Z=u+ce+B*(ae+1),le=u+(ce+1)+B*(ae+1),Se=u+(ce+1)+B*ae;l.push(Ee,Z,Se),l.push(Z,le,Se),ee+=6}a.addGroup(d,ee,b),d+=ee,u+=te}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.depth,e.widthSegments,e.heightSegments,e.depthSegments)}};function ar(n){let e={};for(let t in n){e[t]={};for(let i in n[t]){let s=n[t][i];s&&(s.isColor||s.isMatrix3||s.isMatrix4||s.isVector2||s.isVector3||s.isVector4||s.isTexture||s.isQuaternion)?s.isRenderTargetTexture?(console.warn("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),e[t][i]=null):e[t][i]=s.clone():Array.isArray(s)?e[t][i]=s.slice():e[t][i]=s}}return e}function pn(n){let e={};for(let t=0;t<n.length;t++){let i=ar(n[t]);for(let s in i)e[s]=i[s]}return e}function am(n){let e=[];for(let t=0;t<n.length;t++)e.push(n[t].clone());return e}function dd(n){return n.getRenderTarget()===null?n.outputColorSpace:gt.workingColorSpace}var qi={clone:ar,merge:pn},lm=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,cm=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,kt=class extends oi{constructor(e){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=lm,this.fragmentShader=cm,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={derivatives:!1,fragDepth:!1,drawBuffers:!1,shaderTextureLOD:!1,clipCullDistance:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=ar(e.uniforms),this.uniformsGroups=am(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this}toJSON(e){let t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(let s in this.uniforms){let o=this.uniforms[s].value;o&&o.isTexture?t.uniforms[s]={type:"t",value:o.toJSON(e).uuid}:o&&o.isColor?t.uniforms[s]={type:"c",value:o.getHex()}:o&&o.isVector2?t.uniforms[s]={type:"v2",value:o.toArray()}:o&&o.isVector3?t.uniforms[s]={type:"v3",value:o.toArray()}:o&&o.isVector4?t.uniforms[s]={type:"v4",value:o.toArray()}:o&&o.isMatrix3?t.uniforms[s]={type:"m3",value:o.toArray()}:o&&o.isMatrix4?t.uniforms[s]={type:"m4",value:o.toArray()}:t.uniforms[s]={value:o}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;let i={};for(let s in this.extensions)this.extensions[s]===!0&&(i[s]=!0);return Object.keys(i).length>0&&(t.extensions=i),t}},Ra=class extends jt{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new bt,this.projectionMatrix=new bt,this.projectionMatrixInverse=new bt,this.coordinateSystem=Mi}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorldInverse.copy(this.matrixWorld).invert()}updateWorldMatrix(e,t){super.updateWorldMatrix(e,t),this.matrixWorldInverse.copy(this.matrixWorld).invert()}clone(){return new this.constructor().copy(this)}},nn=class extends Ra{constructor(e=50,t=1,i=.1,s=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=e,this.zoom=1,this.near=i,this.far=s,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){let t=.5*this.getFilmHeight()/e;this.fov=Zr*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){let e=Math.tan(kr*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return Zr*2*Math.atan(Math.tan(kr*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}setViewOffset(e,t,i,s,r,o){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=this.near,t=e*Math.tan(kr*.5*this.fov)/this.zoom,i=2*t,s=this.aspect*i,r=-.5*s,o=this.view;if(this.view!==null&&this.view.enabled){let l=o.fullWidth,c=o.fullHeight;r+=o.offsetX*s/l,t-=o.offsetY*i/c,s*=o.width/l,i*=o.height/c}let a=this.filmOffset;a!==0&&(r+=e*a/this.getFilmWidth()),this.projectionMatrix.makePerspective(r,r+s,t,t-i,e,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}},Xs=-90,qs=1,Ic=class extends jt{constructor(e,t,i){super(),this.type="CubeCamera",this.renderTarget=i,this.coordinateSystem=null,this.activeMipmapLevel=0;let s=new nn(Xs,qs,e,t);s.layers=this.layers,this.add(s);let r=new nn(Xs,qs,e,t);r.layers=this.layers,this.add(r);let o=new nn(Xs,qs,e,t);o.layers=this.layers,this.add(o);let a=new nn(Xs,qs,e,t);a.layers=this.layers,this.add(a);let l=new nn(Xs,qs,e,t);l.layers=this.layers,this.add(l);let c=new nn(Xs,qs,e,t);c.layers=this.layers,this.add(c)}updateCoordinateSystem(){let e=this.coordinateSystem,t=this.children.concat(),[i,s,r,o,a,l]=t;for(let c of t)this.remove(c);if(e===Mi)i.up.set(0,1,0),i.lookAt(1,0,0),s.up.set(0,1,0),s.lookAt(-1,0,0),r.up.set(0,0,-1),r.lookAt(0,1,0),o.up.set(0,0,1),o.lookAt(0,-1,0),a.up.set(0,1,0),a.lookAt(0,0,1),l.up.set(0,1,0),l.lookAt(0,0,-1);else if(e===va)i.up.set(0,-1,0),i.lookAt(-1,0,0),s.up.set(0,-1,0),s.lookAt(1,0,0),r.up.set(0,0,1),r.lookAt(0,1,0),o.up.set(0,0,-1),o.lookAt(0,-1,0),a.up.set(0,-1,0),a.lookAt(0,0,1),l.up.set(0,-1,0),l.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+e);for(let c of t)this.add(c),c.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();let{renderTarget:i,activeMipmapLevel:s}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());let[r,o,a,l,c,h]=this.children,f=e.getRenderTarget(),u=e.getActiveCubeFace(),d=e.getActiveMipmapLevel(),g=e.xr.enabled;e.xr.enabled=!1;let y=i.texture.generateMipmaps;i.texture.generateMipmaps=!1,e.setRenderTarget(i,0,s),e.render(t,r),e.setRenderTarget(i,1,s),e.render(t,o),e.setRenderTarget(i,2,s),e.render(t,a),e.setRenderTarget(i,3,s),e.render(t,l),e.setRenderTarget(i,4,s),e.render(t,c),i.texture.generateMipmaps=y,e.setRenderTarget(i,5,s),e.render(t,h),e.setRenderTarget(f,u,d),e.xr.enabled=g,i.texture.needsPMREMUpdate=!0}},Ca=class extends Fn{constructor(e,t,i,s,r,o,a,l,c,h){e=e!==void 0?e:[],t=t!==void 0?t:ir,super(e,t,i,s,r,o,a,l,c,h),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}},Lc=class extends Kt{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;let i={width:e,height:e,depth:1},s=[i,i,i,i,i,i];t.encoding!==void 0&&(Vr("THREE.WebGLCubeRenderTarget: option.encoding has been replaced by option.colorSpace."),t.colorSpace=t.encoding===ds?Dt:vn),this.texture=new Ca(s,t.mapping,t.wrapS,t.wrapT,t.magFilter,t.minFilter,t.format,t.type,t.anisotropy,t.colorSpace),this.texture.isRenderTargetTexture=!0,this.texture.generateMipmaps=t.generateMipmaps!==void 0?t.generateMipmaps:!1,this.texture.minFilter=t.minFilter!==void 0?t.minFilter:On}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;let i={uniforms:{tEquirect:{value:null}},vertexShader:`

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
			`},s=new zn(5,5,5),r=new kt({name:"CubemapFromEquirect",uniforms:ar(i.uniforms),vertexShader:i.vertexShader,fragmentShader:i.fragmentShader,side:Ht,blending:ni});r.uniforms.tEquirect.value=t;let o=new tt(s,r),a=t.minFilter;return t.minFilter===Yr&&(t.minFilter=On),new Ic(1,10,this).update(e,o),t.minFilter=a,o.geometry.dispose(),o.material.dispose(),this}clear(e,t,i,s){let r=e.getRenderTarget();for(let o=0;o<6;o++)e.setRenderTarget(this,o),e.clear(t,i,s);e.setRenderTarget(r)}},lc=new x,hm=new x,um=new ot,Rn=class{constructor(e=new x(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,i,s){return this.normal.set(e,t,i),this.constant=s,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,i){let s=lc.subVectors(i,t).cross(hm.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(s,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){let e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t){let i=e.delta(lc),s=this.normal.dot(i);if(s===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;let r=-(e.start.dot(this.normal)+this.constant)/s;return r<0||r>1?null:t.copy(e.start).addScaledVector(i,r)}intersectsLine(e){let t=this.distanceToPoint(e.start),i=this.distanceToPoint(e.end);return t<0&&i>0||i<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){let i=t||um.getNormalMatrix(e),s=this.coplanarPoint(lc).applyMatrix4(e),r=this.normal.applyMatrix3(i).normalize();return this.constant=-s.dot(r),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}},os=new or,na=new x,$r=class{constructor(e=new Rn,t=new Rn,i=new Rn,s=new Rn,r=new Rn,o=new Rn){this.planes=[e,t,i,s,r,o]}set(e,t,i,s,r,o){let a=this.planes;return a[0].copy(e),a[1].copy(t),a[2].copy(i),a[3].copy(s),a[4].copy(r),a[5].copy(o),this}copy(e){let t=this.planes;for(let i=0;i<6;i++)t[i].copy(e.planes[i]);return this}setFromProjectionMatrix(e,t=Mi){let i=this.planes,s=e.elements,r=s[0],o=s[1],a=s[2],l=s[3],c=s[4],h=s[5],f=s[6],u=s[7],d=s[8],g=s[9],y=s[10],m=s[11],p=s[12],M=s[13],_=s[14],S=s[15];if(i[0].setComponents(l-r,u-c,m-d,S-p).normalize(),i[1].setComponents(l+r,u+c,m+d,S+p).normalize(),i[2].setComponents(l+o,u+h,m+g,S+M).normalize(),i[3].setComponents(l-o,u-h,m-g,S-M).normalize(),i[4].setComponents(l-a,u-f,m-y,S-_).normalize(),t===Mi)i[5].setComponents(l+a,u+f,m+y,S+_).normalize();else if(t===va)i[5].setComponents(a,f,y,_).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),os.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{let t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),os.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(os)}intersectsSprite(e){return os.center.set(0,0,0),os.radius=.7071067811865476,os.applyMatrix4(e.matrixWorld),this.intersectsSphere(os)}intersectsSphere(e){let t=this.planes,i=e.center,s=-e.radius;for(let r=0;r<6;r++)if(t[r].distanceToPoint(i)<s)return!1;return!0}intersectsBox(e){let t=this.planes;for(let i=0;i<6;i++){let s=t[i];if(na.x=s.normal.x>0?e.max.x:e.min.x,na.y=s.normal.y>0?e.max.y:e.min.y,na.z=s.normal.z>0?e.max.z:e.min.z,s.distanceToPoint(na)<0)return!1}return!0}containsPoint(e){let t=this.planes;for(let i=0;i<6;i++)if(t[i].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}};function pd(){let n=null,e=!1,t=null,i=null;function s(r,o){t(r,o),i=n.requestAnimationFrame(s)}return{start:function(){e!==!0&&t!==null&&(i=n.requestAnimationFrame(s),e=!0)},stop:function(){n.cancelAnimationFrame(i),e=!1},setAnimationLoop:function(r){t=r},setContext:function(r){n=r}}}function fm(n,e){let t=e.isWebGL2,i=new WeakMap;function s(c,h){let f=c.array,u=c.usage,d=f.byteLength,g=n.createBuffer();n.bindBuffer(h,g),n.bufferData(h,f,u),c.onUploadCallback();let y;if(f instanceof Float32Array)y=n.FLOAT;else if(f instanceof Uint16Array)if(c.isFloat16BufferAttribute)if(t)y=n.HALF_FLOAT;else throw new Error("THREE.WebGLAttributes: Usage of Float16BufferAttribute requires WebGL2.");else y=n.UNSIGNED_SHORT;else if(f instanceof Int16Array)y=n.SHORT;else if(f instanceof Uint32Array)y=n.UNSIGNED_INT;else if(f instanceof Int32Array)y=n.INT;else if(f instanceof Int8Array)y=n.BYTE;else if(f instanceof Uint8Array)y=n.UNSIGNED_BYTE;else if(f instanceof Uint8ClampedArray)y=n.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+f);return{buffer:g,type:y,bytesPerElement:f.BYTES_PER_ELEMENT,version:c.version,size:d}}function r(c,h,f){let u=h.array,d=h._updateRange,g=h.updateRanges;if(n.bindBuffer(f,c),d.count===-1&&g.length===0&&n.bufferSubData(f,0,u),g.length!==0){for(let y=0,m=g.length;y<m;y++){let p=g[y];t?n.bufferSubData(f,p.start*u.BYTES_PER_ELEMENT,u,p.start,p.count):n.bufferSubData(f,p.start*u.BYTES_PER_ELEMENT,u.subarray(p.start,p.start+p.count))}h.clearUpdateRanges()}d.count!==-1&&(t?n.bufferSubData(f,d.offset*u.BYTES_PER_ELEMENT,u,d.offset,d.count):n.bufferSubData(f,d.offset*u.BYTES_PER_ELEMENT,u.subarray(d.offset,d.offset+d.count)),d.count=-1),h.onUploadCallback()}function o(c){return c.isInterleavedBufferAttribute&&(c=c.data),i.get(c)}function a(c){c.isInterleavedBufferAttribute&&(c=c.data);let h=i.get(c);h&&(n.deleteBuffer(h.buffer),i.delete(c))}function l(c,h){if(c.isGLBufferAttribute){let u=i.get(c);(!u||u.version<c.version)&&i.set(c,{buffer:c.buffer,type:c.type,bytesPerElement:c.elementSize,version:c.version});return}c.isInterleavedBufferAttribute&&(c=c.data);let f=i.get(c);if(f===void 0)i.set(c,s(c,h));else if(f.version<c.version){if(f.size!==c.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");r(f.buffer,c,h),f.version=c.version}}return{get:o,remove:a,update:l}}var Mn=class n extends Et{constructor(e=1,t=1,i=1,s=1){super(),this.type="PlaneGeometry",this.parameters={width:e,height:t,widthSegments:i,heightSegments:s};let r=e/2,o=t/2,a=Math.floor(i),l=Math.floor(s),c=a+1,h=l+1,f=e/a,u=t/l,d=[],g=[],y=[],m=[];for(let p=0;p<h;p++){let M=p*u-o;for(let _=0;_<c;_++){let S=_*f-r;g.push(S,-M,0),y.push(0,0,1),m.push(_/a),m.push(1-p/l)}}for(let p=0;p<l;p++)for(let M=0;M<a;M++){let _=M+c*p,S=M+c*(p+1),P=M+1+c*(p+1),C=M+1+c*p;d.push(_,S,C),d.push(S,P,C)}this.setIndex(d),this.setAttribute("position",new Ze(g,3)),this.setAttribute("normal",new Ze(y,3)),this.setAttribute("uv",new Ze(m,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.widthSegments,e.heightSegments)}},dm=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,pm=`#ifdef USE_ALPHAHASH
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
#endif`,mm=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,gm=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,ym=`#ifdef USE_ALPHATEST
	if ( diffuseColor.a < alphaTest ) discard;
#endif`,_m=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,vm=`#ifdef USE_AOMAP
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
#endif`,xm=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,Mm=`#ifdef USE_BATCHING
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
#endif`,bm=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( batchId );
#endif`,Em=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,Sm=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,Tm=`float G_BlinnPhong_Implicit( ) {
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
} // validated`,wm=`#ifdef USE_IRIDESCENCE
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
#endif`,Am=`#ifdef USE_BUMPMAP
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
#endif`,Rm=`#if NUM_CLIPPING_PLANES > 0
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
#endif`,Cm=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,Pm=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,Im=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,Lm=`#if defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#elif defined( USE_COLOR )
	diffuseColor.rgb *= vColor;
#endif`,Dm=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR )
	varying vec3 vColor;
#endif`,Um=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
	varying vec3 vColor;
#endif`,Nm=`#if defined( USE_COLOR_ALPHA )
	vColor = vec4( 1.0 );
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
	vColor = vec3( 1.0 );
#endif
#ifdef USE_COLOR
	vColor *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.xyz *= instanceColor.xyz;
#endif`,Om=`#define PI 3.141592653589793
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
} // validated`,Fm=`#ifdef ENVMAP_TYPE_CUBE_UV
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
#endif`,zm=`vec3 transformedNormal = objectNormal;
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
#endif`,Bm=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,km=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,Hm=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,Vm=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,Gm="gl_FragColor = linearToOutputTexel( gl_FragColor );",Wm=`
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
}`,Xm=`#ifdef USE_ENVMAP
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
#endif`,qm=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform float flipEnvMap;
	#ifdef ENVMAP_TYPE_CUBE
		uniform samplerCube envMap;
	#else
		uniform sampler2D envMap;
	#endif
	
#endif`,Ym=`#ifdef USE_ENVMAP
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
#endif`,Zm=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,Jm=`#ifdef USE_ENVMAP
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
#endif`,$m=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,Km=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,jm=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,Qm=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,eg=`#ifdef USE_GRADIENTMAP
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
}`,tg=`#ifdef USE_LIGHTMAP
	vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
	vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
	reflectedLight.indirectDiffuse += lightMapIrradiance;
#endif`,ng=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,ig=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,sg=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,rg=`uniform bool receiveShadow;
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
#endif`,og=`#ifdef USE_ENVMAP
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
#endif`,ag=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,lg=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,cg=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,hg=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,ug=`PhysicalMaterial material;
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
#endif`,fg=`struct PhysicalMaterial {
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
}`,dg=`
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
#endif`,pg=`#if defined( RE_IndirectDiffuse )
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
#endif`,mg=`#if defined( RE_IndirectDiffuse )
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,gg=`#if defined( USE_LOGDEPTHBUF ) && defined( USE_LOGDEPTHBUF_EXT )
	gl_FragDepthEXT = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,yg=`#if defined( USE_LOGDEPTHBUF ) && defined( USE_LOGDEPTHBUF_EXT )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,_g=`#ifdef USE_LOGDEPTHBUF
	#ifdef USE_LOGDEPTHBUF_EXT
		varying float vFragDepth;
		varying float vIsPerspective;
	#else
		uniform float logDepthBufFC;
	#endif
#endif`,vg=`#ifdef USE_LOGDEPTHBUF
	#ifdef USE_LOGDEPTHBUF_EXT
		vFragDepth = 1.0 + gl_Position.w;
		vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
	#else
		if ( isPerspectiveMatrix( projectionMatrix ) ) {
			gl_Position.z = log2( max( EPSILON, gl_Position.w + 1.0 ) ) * logDepthBufFC - 1.0;
			gl_Position.z *= gl_Position.w;
		}
	#endif
#endif`,xg=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = vec4( mix( pow( sampledDiffuseColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), sampledDiffuseColor.rgb * 0.0773993808, vec3( lessThanEqual( sampledDiffuseColor.rgb, vec3( 0.04045 ) ) ) ), sampledDiffuseColor.w );
	
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,Mg=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,bg=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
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
#endif`,Eg=`#if defined( USE_POINTS_UV )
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
#endif`,Sg=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,Tg=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,wg=`#if defined( USE_MORPHCOLORS ) && defined( MORPHTARGETS_TEXTURE )
	vColor *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,Ag=`#ifdef USE_MORPHNORMALS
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
#endif`,Rg=`#ifdef USE_MORPHTARGETS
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
#endif`,Cg=`#ifdef USE_MORPHTARGETS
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
#endif`,Pg=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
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
vec3 nonPerturbedNormal = normal;`,Ig=`#ifdef USE_NORMALMAP_OBJECTSPACE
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
#endif`,Lg=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,Dg=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,Ug=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
	#endif
#endif`,Ng=`#ifdef USE_NORMALMAP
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
#endif`,Og=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,Fg=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,zg=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,Bg=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,kg=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,Hg=`vec3 packNormalToRGB( const in vec3 normal ) {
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
}`,Vg=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,Gg=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,Wg=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,Xg=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,qg=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,Yg=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,Zg=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,Jg=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,$g=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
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
#endif`,Kg=`float getShadowMask() {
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
}`,jg=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,Qg=`#ifdef USE_SKINNING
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
#endif`,ey=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,ty=`#ifdef USE_SKINNING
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
#endif`,ny=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,iy=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,sy=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,ry=`#ifndef saturate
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
vec3 CustomToneMapping( vec3 color ) { return color; }`,oy=`#ifdef USE_TRANSMISSION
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
#endif`,ay=`#ifdef USE_TRANSMISSION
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
#endif`,ly=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,cy=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,hy=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,uy=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,fy=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,dy=`uniform sampler2D t2D;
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
}`,py=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,my=`#ifdef ENVMAP_TYPE_CUBE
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
}`,gy=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,yy=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,_y=`#include <common>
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
}`,vy=`#if DEPTH_PACKING == 3200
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
}`,xy=`#define DISTANCE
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
}`,My=`#define DISTANCE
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
}`,by=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,Ey=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Sy=`uniform float scale;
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
}`,Ty=`uniform vec3 diffuse;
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
}`,wy=`#include <common>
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
}`,Ay=`uniform vec3 diffuse;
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
}`,Ry=`#define LAMBERT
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
}`,Cy=`#define LAMBERT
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
}`,Py=`#define MATCAP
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
}`,Iy=`#define MATCAP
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
}`,Ly=`#define NORMAL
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
}`,Dy=`#define NORMAL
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
}`,Uy=`#define PHONG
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
}`,Ny=`#define PHONG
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
}`,Oy=`#define STANDARD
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
}`,Fy=`#define STANDARD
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
}`,zy=`#define TOON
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
}`,By=`#define TOON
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
}`,ky=`uniform float size;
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
}`,Hy=`uniform vec3 diffuse;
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
}`,Vy=`#include <common>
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
}`,Gy=`uniform vec3 color;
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
}`,Wy=`uniform float rotation;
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
}`,Xy=`uniform vec3 diffuse;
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
}`,je={alphahash_fragment:dm,alphahash_pars_fragment:pm,alphamap_fragment:mm,alphamap_pars_fragment:gm,alphatest_fragment:ym,alphatest_pars_fragment:_m,aomap_fragment:vm,aomap_pars_fragment:xm,batching_pars_vertex:Mm,batching_vertex:bm,begin_vertex:Em,beginnormal_vertex:Sm,bsdfs:Tm,iridescence_fragment:wm,bumpmap_pars_fragment:Am,clipping_planes_fragment:Rm,clipping_planes_pars_fragment:Cm,clipping_planes_pars_vertex:Pm,clipping_planes_vertex:Im,color_fragment:Lm,color_pars_fragment:Dm,color_pars_vertex:Um,color_vertex:Nm,common:Om,cube_uv_reflection_fragment:Fm,defaultnormal_vertex:zm,displacementmap_pars_vertex:Bm,displacementmap_vertex:km,emissivemap_fragment:Hm,emissivemap_pars_fragment:Vm,colorspace_fragment:Gm,colorspace_pars_fragment:Wm,envmap_fragment:Xm,envmap_common_pars_fragment:qm,envmap_pars_fragment:Ym,envmap_pars_vertex:Zm,envmap_physical_pars_fragment:og,envmap_vertex:Jm,fog_vertex:$m,fog_pars_vertex:Km,fog_fragment:jm,fog_pars_fragment:Qm,gradientmap_pars_fragment:eg,lightmap_fragment:tg,lightmap_pars_fragment:ng,lights_lambert_fragment:ig,lights_lambert_pars_fragment:sg,lights_pars_begin:rg,lights_toon_fragment:ag,lights_toon_pars_fragment:lg,lights_phong_fragment:cg,lights_phong_pars_fragment:hg,lights_physical_fragment:ug,lights_physical_pars_fragment:fg,lights_fragment_begin:dg,lights_fragment_maps:pg,lights_fragment_end:mg,logdepthbuf_fragment:gg,logdepthbuf_pars_fragment:yg,logdepthbuf_pars_vertex:_g,logdepthbuf_vertex:vg,map_fragment:xg,map_pars_fragment:Mg,map_particle_fragment:bg,map_particle_pars_fragment:Eg,metalnessmap_fragment:Sg,metalnessmap_pars_fragment:Tg,morphcolor_vertex:wg,morphnormal_vertex:Ag,morphtarget_pars_vertex:Rg,morphtarget_vertex:Cg,normal_fragment_begin:Pg,normal_fragment_maps:Ig,normal_pars_fragment:Lg,normal_pars_vertex:Dg,normal_vertex:Ug,normalmap_pars_fragment:Ng,clearcoat_normal_fragment_begin:Og,clearcoat_normal_fragment_maps:Fg,clearcoat_pars_fragment:zg,iridescence_pars_fragment:Bg,opaque_fragment:kg,packing:Hg,premultiplied_alpha_fragment:Vg,project_vertex:Gg,dithering_fragment:Wg,dithering_pars_fragment:Xg,roughnessmap_fragment:qg,roughnessmap_pars_fragment:Yg,shadowmap_pars_fragment:Zg,shadowmap_pars_vertex:Jg,shadowmap_vertex:$g,shadowmask_pars_fragment:Kg,skinbase_vertex:jg,skinning_pars_vertex:Qg,skinning_vertex:ey,skinnormal_vertex:ty,specularmap_fragment:ny,specularmap_pars_fragment:iy,tonemapping_fragment:sy,tonemapping_pars_fragment:ry,transmission_fragment:oy,transmission_pars_fragment:ay,uv_pars_fragment:ly,uv_pars_vertex:cy,uv_vertex:hy,worldpos_vertex:uy,background_vert:fy,background_frag:dy,backgroundCube_vert:py,backgroundCube_frag:my,cube_vert:gy,cube_frag:yy,depth_vert:_y,depth_frag:vy,distanceRGBA_vert:xy,distanceRGBA_frag:My,equirect_vert:by,equirect_frag:Ey,linedashed_vert:Sy,linedashed_frag:Ty,meshbasic_vert:wy,meshbasic_frag:Ay,meshlambert_vert:Ry,meshlambert_frag:Cy,meshmatcap_vert:Py,meshmatcap_frag:Iy,meshnormal_vert:Ly,meshnormal_frag:Dy,meshphong_vert:Uy,meshphong_frag:Ny,meshphysical_vert:Oy,meshphysical_frag:Fy,meshtoon_vert:zy,meshtoon_frag:By,points_vert:ky,points_frag:Hy,shadow_vert:Vy,shadow_frag:Gy,sprite_vert:Wy,sprite_frag:Xy},xe={common:{diffuse:{value:new ye(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new ot},alphaMap:{value:null},alphaMapTransform:{value:new ot},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new ot}},envmap:{envMap:{value:null},flipEnvMap:{value:-1},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new ot}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new ot}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new ot},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new ot},normalScale:{value:new J(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new ot},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new ot}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new ot}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new ot}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new ye(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMap:{value:[]},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotShadowMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMap:{value:[]},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null}},points:{diffuse:{value:new ye(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new ot},alphaTest:{value:0},uvTransform:{value:new ot}},sprite:{diffuse:{value:new ye(16777215)},opacity:{value:1},center:{value:new J(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new ot},alphaMap:{value:null},alphaMapTransform:{value:new ot},alphaTest:{value:0}}},ei={basic:{uniforms:pn([xe.common,xe.specularmap,xe.envmap,xe.aomap,xe.lightmap,xe.fog]),vertexShader:je.meshbasic_vert,fragmentShader:je.meshbasic_frag},lambert:{uniforms:pn([xe.common,xe.specularmap,xe.envmap,xe.aomap,xe.lightmap,xe.emissivemap,xe.bumpmap,xe.normalmap,xe.displacementmap,xe.fog,xe.lights,{emissive:{value:new ye(0)}}]),vertexShader:je.meshlambert_vert,fragmentShader:je.meshlambert_frag},phong:{uniforms:pn([xe.common,xe.specularmap,xe.envmap,xe.aomap,xe.lightmap,xe.emissivemap,xe.bumpmap,xe.normalmap,xe.displacementmap,xe.fog,xe.lights,{emissive:{value:new ye(0)},specular:{value:new ye(1118481)},shininess:{value:30}}]),vertexShader:je.meshphong_vert,fragmentShader:je.meshphong_frag},standard:{uniforms:pn([xe.common,xe.envmap,xe.aomap,xe.lightmap,xe.emissivemap,xe.bumpmap,xe.normalmap,xe.displacementmap,xe.roughnessmap,xe.metalnessmap,xe.fog,xe.lights,{emissive:{value:new ye(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:je.meshphysical_vert,fragmentShader:je.meshphysical_frag},toon:{uniforms:pn([xe.common,xe.aomap,xe.lightmap,xe.emissivemap,xe.bumpmap,xe.normalmap,xe.displacementmap,xe.gradientmap,xe.fog,xe.lights,{emissive:{value:new ye(0)}}]),vertexShader:je.meshtoon_vert,fragmentShader:je.meshtoon_frag},matcap:{uniforms:pn([xe.common,xe.bumpmap,xe.normalmap,xe.displacementmap,xe.fog,{matcap:{value:null}}]),vertexShader:je.meshmatcap_vert,fragmentShader:je.meshmatcap_frag},points:{uniforms:pn([xe.points,xe.fog]),vertexShader:je.points_vert,fragmentShader:je.points_frag},dashed:{uniforms:pn([xe.common,xe.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:je.linedashed_vert,fragmentShader:je.linedashed_frag},depth:{uniforms:pn([xe.common,xe.displacementmap]),vertexShader:je.depth_vert,fragmentShader:je.depth_frag},normal:{uniforms:pn([xe.common,xe.bumpmap,xe.normalmap,xe.displacementmap,{opacity:{value:1}}]),vertexShader:je.meshnormal_vert,fragmentShader:je.meshnormal_frag},sprite:{uniforms:pn([xe.sprite,xe.fog]),vertexShader:je.sprite_vert,fragmentShader:je.sprite_frag},background:{uniforms:{uvTransform:{value:new ot},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:je.background_vert,fragmentShader:je.background_frag},backgroundCube:{uniforms:{envMap:{value:null},flipEnvMap:{value:-1},backgroundBlurriness:{value:0},backgroundIntensity:{value:1}},vertexShader:je.backgroundCube_vert,fragmentShader:je.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:je.cube_vert,fragmentShader:je.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:je.equirect_vert,fragmentShader:je.equirect_frag},distanceRGBA:{uniforms:pn([xe.common,xe.displacementmap,{referencePosition:{value:new x},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:je.distanceRGBA_vert,fragmentShader:je.distanceRGBA_frag},shadow:{uniforms:pn([xe.lights,xe.fog,{color:{value:new ye(0)},opacity:{value:1}}]),vertexShader:je.shadow_vert,fragmentShader:je.shadow_frag}};ei.physical={uniforms:pn([ei.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new ot},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new ot},clearcoatNormalScale:{value:new J(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new ot},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new ot},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new ot},sheen:{value:0},sheenColor:{value:new ye(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new ot},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new ot},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new ot},transmissionSamplerSize:{value:new J},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new ot},attenuationDistance:{value:0},attenuationColor:{value:new ye(0)},specularColor:{value:new ye(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new ot},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new ot},anisotropyVector:{value:new J},anisotropyMap:{value:null},anisotropyMapTransform:{value:new ot}}]),vertexShader:je.meshphysical_vert,fragmentShader:je.meshphysical_frag};var ia={r:0,b:0,g:0};function qy(n,e,t,i,s,r,o){let a=new ye(0),l=r===!0?0:1,c,h,f=null,u=0,d=null;function g(m,p){let M=!1,_=p.isScene===!0?p.background:null;_&&_.isTexture&&(_=(p.backgroundBlurriness>0?t:e).get(_)),_===null?y(a,l):_&&_.isColor&&(y(_,1),M=!0);let S=n.xr.getEnvironmentBlendMode();S==="additive"?i.buffers.color.setClear(0,0,0,1,o):S==="alpha-blend"&&i.buffers.color.setClear(0,0,0,0,o),(n.autoClear||M)&&n.clear(n.autoClearColor,n.autoClearDepth,n.autoClearStencil),_&&(_.isCubeTexture||_.mapping===qa)?(h===void 0&&(h=new tt(new zn(1,1,1),new kt({name:"BackgroundCubeMaterial",uniforms:ar(ei.backgroundCube.uniforms),vertexShader:ei.backgroundCube.vertexShader,fragmentShader:ei.backgroundCube.fragmentShader,side:Ht,depthTest:!1,depthWrite:!1,fog:!1})),h.geometry.deleteAttribute("normal"),h.geometry.deleteAttribute("uv"),h.onBeforeRender=function(P,C,w){this.matrixWorld.copyPosition(w.matrixWorld)},Object.defineProperty(h.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),s.update(h)),h.material.uniforms.envMap.value=_,h.material.uniforms.flipEnvMap.value=_.isCubeTexture&&_.isRenderTargetTexture===!1?-1:1,h.material.uniforms.backgroundBlurriness.value=p.backgroundBlurriness,h.material.uniforms.backgroundIntensity.value=p.backgroundIntensity,h.material.toneMapped=gt.getTransfer(_.colorSpace)!==xt,(f!==_||u!==_.version||d!==n.toneMapping)&&(h.material.needsUpdate=!0,f=_,u=_.version,d=n.toneMapping),h.layers.enableAll(),m.unshift(h,h.geometry,h.material,0,0,null)):_&&_.isTexture&&(c===void 0&&(c=new tt(new Mn(2,2),new kt({name:"BackgroundMaterial",uniforms:ar(ei.background.uniforms),vertexShader:ei.background.vertexShader,fragmentShader:ei.background.fragmentShader,side:si,depthTest:!1,depthWrite:!1,fog:!1})),c.geometry.deleteAttribute("normal"),Object.defineProperty(c.material,"map",{get:function(){return this.uniforms.t2D.value}}),s.update(c)),c.material.uniforms.t2D.value=_,c.material.uniforms.backgroundIntensity.value=p.backgroundIntensity,c.material.toneMapped=gt.getTransfer(_.colorSpace)!==xt,_.matrixAutoUpdate===!0&&_.updateMatrix(),c.material.uniforms.uvTransform.value.copy(_.matrix),(f!==_||u!==_.version||d!==n.toneMapping)&&(c.material.needsUpdate=!0,f=_,u=_.version,d=n.toneMapping),c.layers.enableAll(),m.unshift(c,c.geometry,c.material,0,0,null))}function y(m,p){m.getRGB(ia,dd(n)),i.buffers.color.setClear(ia.r,ia.g,ia.b,p,o)}return{getClearColor:function(){return a},setClearColor:function(m,p=1){a.set(m),l=p,y(a,l)},getClearAlpha:function(){return l},setClearAlpha:function(m){l=m,y(a,l)},render:g}}function Yy(n,e,t,i){let s=n.getParameter(n.MAX_VERTEX_ATTRIBS),r=i.isWebGL2?null:e.get("OES_vertex_array_object"),o=i.isWebGL2||r!==null,a={},l=m(null),c=l,h=!1;function f(U,B,G,te,ee){let K=!1;if(o){let ae=y(te,G,B);c!==ae&&(c=ae,d(c.object)),K=p(U,te,G,ee),K&&M(U,te,G,ee)}else{let ae=B.wireframe===!0;(c.geometry!==te.id||c.program!==G.id||c.wireframe!==ae)&&(c.geometry=te.id,c.program=G.id,c.wireframe=ae,K=!0)}ee!==null&&t.update(ee,n.ELEMENT_ARRAY_BUFFER),(K||h)&&(h=!1,D(U,B,G,te),ee!==null&&n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,t.get(ee).buffer))}function u(){return i.isWebGL2?n.createVertexArray():r.createVertexArrayOES()}function d(U){return i.isWebGL2?n.bindVertexArray(U):r.bindVertexArrayOES(U)}function g(U){return i.isWebGL2?n.deleteVertexArray(U):r.deleteVertexArrayOES(U)}function y(U,B,G){let te=G.wireframe===!0,ee=a[U.id];ee===void 0&&(ee={},a[U.id]=ee);let K=ee[B.id];K===void 0&&(K={},ee[B.id]=K);let ae=K[te];return ae===void 0&&(ae=m(u()),K[te]=ae),ae}function m(U){let B=[],G=[],te=[];for(let ee=0;ee<s;ee++)B[ee]=0,G[ee]=0,te[ee]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:B,enabledAttributes:G,attributeDivisors:te,object:U,attributes:{},index:null}}function p(U,B,G,te){let ee=c.attributes,K=B.attributes,ae=0,ce=G.getAttributes();for(let Ee in ce)if(ce[Ee].location>=0){let le=ee[Ee],Se=K[Ee];if(Se===void 0&&(Ee==="instanceMatrix"&&U.instanceMatrix&&(Se=U.instanceMatrix),Ee==="instanceColor"&&U.instanceColor&&(Se=U.instanceColor)),le===void 0||le.attribute!==Se||Se&&le.data!==Se.data)return!0;ae++}return c.attributesNum!==ae||c.index!==te}function M(U,B,G,te){let ee={},K=B.attributes,ae=0,ce=G.getAttributes();for(let Ee in ce)if(ce[Ee].location>=0){let le=K[Ee];le===void 0&&(Ee==="instanceMatrix"&&U.instanceMatrix&&(le=U.instanceMatrix),Ee==="instanceColor"&&U.instanceColor&&(le=U.instanceColor));let Se={};Se.attribute=le,le&&le.data&&(Se.data=le.data),ee[Ee]=Se,ae++}c.attributes=ee,c.attributesNum=ae,c.index=te}function _(){let U=c.newAttributes;for(let B=0,G=U.length;B<G;B++)U[B]=0}function S(U){P(U,0)}function P(U,B){let G=c.newAttributes,te=c.enabledAttributes,ee=c.attributeDivisors;G[U]=1,te[U]===0&&(n.enableVertexAttribArray(U),te[U]=1),ee[U]!==B&&((i.isWebGL2?n:e.get("ANGLE_instanced_arrays"))[i.isWebGL2?"vertexAttribDivisor":"vertexAttribDivisorANGLE"](U,B),ee[U]=B)}function C(){let U=c.newAttributes,B=c.enabledAttributes;for(let G=0,te=B.length;G<te;G++)B[G]!==U[G]&&(n.disableVertexAttribArray(G),B[G]=0)}function w(U,B,G,te,ee,K,ae){ae===!0?n.vertexAttribIPointer(U,B,G,ee,K):n.vertexAttribPointer(U,B,G,te,ee,K)}function D(U,B,G,te){if(i.isWebGL2===!1&&(U.isInstancedMesh||te.isInstancedBufferGeometry)&&e.get("ANGLE_instanced_arrays")===null)return;_();let ee=te.attributes,K=G.getAttributes(),ae=B.defaultAttributeValues;for(let ce in K){let Ee=K[ce];if(Ee.location>=0){let Z=ee[ce];if(Z===void 0&&(ce==="instanceMatrix"&&U.instanceMatrix&&(Z=U.instanceMatrix),ce==="instanceColor"&&U.instanceColor&&(Z=U.instanceColor)),Z!==void 0){let le=Z.normalized,Se=Z.itemSize,Le=t.get(Z);if(Le===void 0)continue;let Re=Le.buffer,ke=Le.type,Ge=Le.bytesPerElement,Ie=i.isWebGL2===!0&&(ke===n.INT||ke===n.UNSIGNED_INT||Z.gpuType===td);if(Z.isInterleavedBufferAttribute){let We=Z.data,N=We.stride,pe=Z.offset;if(We.isInstancedInterleavedBuffer){for(let j=0;j<Ee.locationSize;j++)P(Ee.location+j,We.meshPerAttribute);U.isInstancedMesh!==!0&&te._maxInstanceCount===void 0&&(te._maxInstanceCount=We.meshPerAttribute*We.count)}else for(let j=0;j<Ee.locationSize;j++)S(Ee.location+j);n.bindBuffer(n.ARRAY_BUFFER,Re);for(let j=0;j<Ee.locationSize;j++)w(Ee.location+j,Se/Ee.locationSize,ke,le,N*Ge,(pe+Se/Ee.locationSize*j)*Ge,Ie)}else{if(Z.isInstancedBufferAttribute){for(let We=0;We<Ee.locationSize;We++)P(Ee.location+We,Z.meshPerAttribute);U.isInstancedMesh!==!0&&te._maxInstanceCount===void 0&&(te._maxInstanceCount=Z.meshPerAttribute*Z.count)}else for(let We=0;We<Ee.locationSize;We++)S(Ee.location+We);n.bindBuffer(n.ARRAY_BUFFER,Re);for(let We=0;We<Ee.locationSize;We++)w(Ee.location+We,Se/Ee.locationSize,ke,le,Se*Ge,Se/Ee.locationSize*We*Ge,Ie)}}else if(ae!==void 0){let le=ae[ce];if(le!==void 0)switch(le.length){case 2:n.vertexAttrib2fv(Ee.location,le);break;case 3:n.vertexAttrib3fv(Ee.location,le);break;case 4:n.vertexAttrib4fv(Ee.location,le);break;default:n.vertexAttrib1fv(Ee.location,le)}}}}C()}function b(){F();for(let U in a){let B=a[U];for(let G in B){let te=B[G];for(let ee in te)g(te[ee].object),delete te[ee];delete B[G]}delete a[U]}}function v(U){if(a[U.id]===void 0)return;let B=a[U.id];for(let G in B){let te=B[G];for(let ee in te)g(te[ee].object),delete te[ee];delete B[G]}delete a[U.id]}function L(U){for(let B in a){let G=a[B];if(G[U.id]===void 0)continue;let te=G[U.id];for(let ee in te)g(te[ee].object),delete te[ee];delete G[U.id]}}function F(){X(),h=!0,c!==l&&(c=l,d(c.object))}function X(){l.geometry=null,l.program=null,l.wireframe=!1}return{setup:f,reset:F,resetDefaultState:X,dispose:b,releaseStatesOfGeometry:v,releaseStatesOfProgram:L,initAttributes:_,enableAttribute:S,disableUnusedAttributes:C}}function Zy(n,e,t,i){let s=i.isWebGL2,r;function o(h){r=h}function a(h,f){n.drawArrays(r,h,f),t.update(f,r,1)}function l(h,f,u){if(u===0)return;let d,g;if(s)d=n,g="drawArraysInstanced";else if(d=e.get("ANGLE_instanced_arrays"),g="drawArraysInstancedANGLE",d===null){console.error("THREE.WebGLBufferRenderer: using THREE.InstancedBufferGeometry but hardware does not support extension ANGLE_instanced_arrays.");return}d[g](r,h,f,u),t.update(f,r,u)}function c(h,f,u){if(u===0)return;let d=e.get("WEBGL_multi_draw");if(d===null)for(let g=0;g<u;g++)this.render(h[g],f[g]);else{d.multiDrawArraysWEBGL(r,h,0,f,0,u);let g=0;for(let y=0;y<u;y++)g+=f[y];t.update(g,r,1)}}this.setMode=o,this.render=a,this.renderInstances=l,this.renderMultiDraw=c}function Jy(n,e,t){let i;function s(){if(i!==void 0)return i;if(e.has("EXT_texture_filter_anisotropic")===!0){let w=e.get("EXT_texture_filter_anisotropic");i=n.getParameter(w.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else i=0;return i}function r(w){if(w==="highp"){if(n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.HIGH_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.HIGH_FLOAT).precision>0)return"highp";w="mediump"}return w==="mediump"&&n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.MEDIUM_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let o=typeof WebGL2RenderingContext<"u"&&n.constructor.name==="WebGL2RenderingContext",a=t.precision!==void 0?t.precision:"highp",l=r(a);l!==a&&(console.warn("THREE.WebGLRenderer:",a,"not supported, using",l,"instead."),a=l);let c=o||e.has("WEBGL_draw_buffers"),h=t.logarithmicDepthBuffer===!0,f=n.getParameter(n.MAX_TEXTURE_IMAGE_UNITS),u=n.getParameter(n.MAX_VERTEX_TEXTURE_IMAGE_UNITS),d=n.getParameter(n.MAX_TEXTURE_SIZE),g=n.getParameter(n.MAX_CUBE_MAP_TEXTURE_SIZE),y=n.getParameter(n.MAX_VERTEX_ATTRIBS),m=n.getParameter(n.MAX_VERTEX_UNIFORM_VECTORS),p=n.getParameter(n.MAX_VARYING_VECTORS),M=n.getParameter(n.MAX_FRAGMENT_UNIFORM_VECTORS),_=u>0,S=o||e.has("OES_texture_float"),P=_&&S,C=o?n.getParameter(n.MAX_SAMPLES):0;return{isWebGL2:o,drawBuffers:c,getMaxAnisotropy:s,getMaxPrecision:r,precision:a,logarithmicDepthBuffer:h,maxTextures:f,maxVertexTextures:u,maxTextureSize:d,maxCubemapSize:g,maxAttributes:y,maxVertexUniforms:m,maxVaryings:p,maxFragmentUniforms:M,vertexTextures:_,floatFragmentTextures:S,floatVertexTextures:P,maxSamples:C}}function $y(n){let e=this,t=null,i=0,s=!1,r=!1,o=new Rn,a=new ot,l={value:null,needsUpdate:!1};this.uniform=l,this.numPlanes=0,this.numIntersection=0,this.init=function(f,u){let d=f.length!==0||u||i!==0||s;return s=u,i=f.length,d},this.beginShadows=function(){r=!0,h(null)},this.endShadows=function(){r=!1},this.setGlobalState=function(f,u){t=h(f,u,0)},this.setState=function(f,u,d){let g=f.clippingPlanes,y=f.clipIntersection,m=f.clipShadows,p=n.get(f);if(!s||g===null||g.length===0||r&&!m)r?h(null):c();else{let M=r?0:i,_=M*4,S=p.clippingState||null;l.value=S,S=h(g,u,_,d);for(let P=0;P!==_;++P)S[P]=t[P];p.clippingState=S,this.numIntersection=y?this.numPlanes:0,this.numPlanes+=M}};function c(){l.value!==t&&(l.value=t,l.needsUpdate=i>0),e.numPlanes=i,e.numIntersection=0}function h(f,u,d,g){let y=f!==null?f.length:0,m=null;if(y!==0){if(m=l.value,g!==!0||m===null){let p=d+y*4,M=u.matrixWorldInverse;a.getNormalMatrix(M),(m===null||m.length<p)&&(m=new Float32Array(p));for(let _=0,S=d;_!==y;++_,S+=4)o.copy(f[_]).applyMatrix4(M,a),o.normal.toArray(m,S),m[S+3]=o.constant}l.value=m,l.needsUpdate=!0}return e.numPlanes=y,e.numIntersection=0,m}}function Ky(n){let e=new WeakMap;function t(o,a){return a===Ec?o.mapping=ir:a===Sc&&(o.mapping=sr),o}function i(o){if(o&&o.isTexture){let a=o.mapping;if(a===Ec||a===Sc)if(e.has(o)){let l=e.get(o).texture;return t(l,o.mapping)}else{let l=o.image;if(l&&l.height>0){let c=new Lc(l.height/2);return c.fromEquirectangularTexture(n,o),e.set(o,c),o.addEventListener("dispose",s),t(c.texture,o.mapping)}else return null}}return o}function s(o){let a=o.target;a.removeEventListener("dispose",s);let l=e.get(a);l!==void 0&&(e.delete(a),l.dispose())}function r(){e=new WeakMap}return{get:i,dispose:r}}var lr=class extends Ra{constructor(e=-1,t=1,i=1,s=-1,r=.1,o=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=i,this.bottom=s,this.near=r,this.far=o,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,i,s,r,o){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),i=(this.right+this.left)/2,s=(this.top+this.bottom)/2,r=i-e,o=i+e,a=s+t,l=s-t;if(this.view!==null&&this.view.enabled){let c=(this.right-this.left)/this.view.fullWidth/this.zoom,h=(this.top-this.bottom)/this.view.fullHeight/this.zoom;r+=c*this.view.offsetX,o=r+c*this.view.width,a-=h*this.view.offsetY,l=a-h*this.view.height}this.projectionMatrix.makeOrthographic(r,o,a,l,this.near,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}},js=4,yf=[.125,.215,.35,.446,.526,.582],cs=20,cc=new lr,_f=new ye,hc=null,uc=0,fc=0,as=(1+Math.sqrt(5))/2,Ys=1/as,vf=[new x(1,1,1),new x(-1,1,1),new x(1,1,-1),new x(-1,1,-1),new x(0,as,Ys),new x(0,as,-Ys),new x(Ys,0,as),new x(-Ys,0,as),new x(as,Ys,0),new x(-as,Ys,0)],cr=class{constructor(e){this._renderer=e,this._pingPongRenderTarget=null,this._lodMax=0,this._cubeSize=0,this._lodPlanes=[],this._sizeLods=[],this._sigmas=[],this._blurMaterial=null,this._cubemapMaterial=null,this._equirectMaterial=null,this._compileMaterial(this._blurMaterial)}fromScene(e,t=0,i=.1,s=100){hc=this._renderer.getRenderTarget(),uc=this._renderer.getActiveCubeFace(),fc=this._renderer.getActiveMipmapLevel(),this._setSize(256);let r=this._allocateTargets();return r.depthBuffer=!0,this._sceneToCubeUV(e,i,s,r),t>0&&this._blur(r,0,0,t),this._applyPMREM(r),this._cleanup(r),r}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=bf(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=Mf(),this._compileMaterial(this._equirectMaterial))}dispose(){this._dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose()}_setSize(e){this._lodMax=Math.floor(Math.log2(e)),this._cubeSize=Math.pow(2,this._lodMax)}_dispose(){this._blurMaterial!==null&&this._blurMaterial.dispose(),this._pingPongRenderTarget!==null&&this._pingPongRenderTarget.dispose();for(let e=0;e<this._lodPlanes.length;e++)this._lodPlanes[e].dispose()}_cleanup(e){this._renderer.setRenderTarget(hc,uc,fc),e.scissorTest=!1,sa(e,0,0,e.width,e.height)}_fromTexture(e,t){e.mapping===ir||e.mapping===sr?this._setSize(e.image.length===0?16:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4),hc=this._renderer.getRenderTarget(),uc=this._renderer.getActiveCubeFace(),fc=this._renderer.getActiveMipmapLevel();let i=t||this._allocateTargets();return this._textureToCubeUV(e,i),this._applyPMREM(i),this._cleanup(i),i}_allocateTargets(){let e=3*Math.max(this._cubeSize,112),t=4*this._cubeSize,i={magFilter:On,minFilter:On,generateMipmaps:!1,type:Cn,format:Zn,colorSpace:Ei,depthBuffer:!1},s=xf(e,t,i);if(this._pingPongRenderTarget===null||this._pingPongRenderTarget.width!==e||this._pingPongRenderTarget.height!==t){this._pingPongRenderTarget!==null&&this._dispose(),this._pingPongRenderTarget=xf(e,t,i);let{_lodMax:r}=this;({sizeLods:this._sizeLods,lodPlanes:this._lodPlanes,sigmas:this._sigmas}=jy(r)),this._blurMaterial=Qy(r,e,t)}return s}_compileMaterial(e){let t=new tt(this._lodPlanes[0],e);this._renderer.compile(t,cc)}_sceneToCubeUV(e,t,i,s){let a=new nn(90,1,t,i),l=[1,-1,1,1,1,1],c=[1,1,1,-1,-1,-1],h=this._renderer,f=h.autoClear,u=h.toneMapping;h.getClearColor(_f),h.toneMapping=Hi,h.autoClear=!1;let d=new $t({name:"PMREM.Background",side:Ht,depthWrite:!1,depthTest:!1}),g=new tt(new zn,d),y=!1,m=e.background;m?m.isColor&&(d.color.copy(m),e.background=null,y=!0):(d.color.copy(_f),y=!0);for(let p=0;p<6;p++){let M=p%3;M===0?(a.up.set(0,l[p],0),a.lookAt(c[p],0,0)):M===1?(a.up.set(0,0,l[p]),a.lookAt(0,c[p],0)):(a.up.set(0,l[p],0),a.lookAt(0,0,c[p]));let _=this._cubeSize;sa(s,M*_,p>2?_:0,_,_),h.setRenderTarget(s),y&&h.render(g,a),h.render(e,a)}g.geometry.dispose(),g.material.dispose(),h.toneMapping=u,h.autoClear=f,e.background=m}_textureToCubeUV(e,t){let i=this._renderer,s=e.mapping===ir||e.mapping===sr;s?(this._cubemapMaterial===null&&(this._cubemapMaterial=bf()),this._cubemapMaterial.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):this._equirectMaterial===null&&(this._equirectMaterial=Mf());let r=s?this._cubemapMaterial:this._equirectMaterial,o=new tt(this._lodPlanes[0],r),a=r.uniforms;a.envMap.value=e;let l=this._cubeSize;sa(t,0,0,3*l,2*l),i.setRenderTarget(t),i.render(o,cc)}_applyPMREM(e){let t=this._renderer,i=t.autoClear;t.autoClear=!1;for(let s=1;s<this._lodPlanes.length;s++){let r=Math.sqrt(this._sigmas[s]*this._sigmas[s]-this._sigmas[s-1]*this._sigmas[s-1]),o=vf[(s-1)%vf.length];this._blur(e,s-1,s,r,o)}t.autoClear=i}_blur(e,t,i,s,r){let o=this._pingPongRenderTarget;this._halfBlur(e,o,t,i,s,"latitudinal",r),this._halfBlur(o,e,i,i,s,"longitudinal",r)}_halfBlur(e,t,i,s,r,o,a){let l=this._renderer,c=this._blurMaterial;o!=="latitudinal"&&o!=="longitudinal"&&console.error("blur direction must be either latitudinal or longitudinal!");let h=3,f=new tt(this._lodPlanes[s],c),u=c.uniforms,d=this._sizeLods[i]-1,g=isFinite(r)?Math.PI/(2*d):2*Math.PI/(2*cs-1),y=r/g,m=isFinite(r)?1+Math.floor(h*y):cs;m>cs&&console.warn(`sigmaRadians, ${r}, is too large and will clip, as it requested ${m} samples when the maximum is set to ${cs}`);let p=[],M=0;for(let w=0;w<cs;++w){let D=w/y,b=Math.exp(-D*D/2);p.push(b),w===0?M+=b:w<m&&(M+=2*b)}for(let w=0;w<p.length;w++)p[w]=p[w]/M;u.envMap.value=e.texture,u.samples.value=m,u.weights.value=p,u.latitudinal.value=o==="latitudinal",a&&(u.poleAxis.value=a);let{_lodMax:_}=this;u.dTheta.value=g,u.mipInt.value=_-i;let S=this._sizeLods[s],P=3*S*(s>_-js?s-_+js:0),C=4*(this._cubeSize-S);sa(t,P,C,3*S,2*S),l.setRenderTarget(t),l.render(f,cc)}};function jy(n){let e=[],t=[],i=[],s=n,r=n-js+1+yf.length;for(let o=0;o<r;o++){let a=Math.pow(2,s);t.push(a);let l=1/a;o>n-js?l=yf[o-n+js-1]:o===0&&(l=0),i.push(l);let c=1/(a-2),h=-c,f=1+c,u=[h,h,f,h,f,f,h,h,f,f,h,f],d=6,g=6,y=3,m=2,p=1,M=new Float32Array(y*g*d),_=new Float32Array(m*g*d),S=new Float32Array(p*g*d);for(let C=0;C<d;C++){let w=C%3*2/3-1,D=C>2?0:-1,b=[w,D,0,w+2/3,D,0,w+2/3,D+1,0,w,D,0,w+2/3,D+1,0,w,D+1,0];M.set(b,y*g*C),_.set(u,m*g*C);let v=[C,C,C,C,C,C];S.set(v,p*g*C)}let P=new Et;P.setAttribute("position",new sn(M,y)),P.setAttribute("uv",new sn(_,m)),P.setAttribute("faceIndex",new sn(S,p)),e.push(P),s>js&&s--}return{lodPlanes:e,sizeLods:t,sigmas:i}}function xf(n,e,t){let i=new Kt(n,e,t);return i.texture.mapping=qa,i.texture.name="PMREM.cubeUv",i.scissorTest=!0,i}function sa(n,e,t,i,s){n.viewport.set(e,t,i,s),n.scissor.set(e,t,i,s)}function Qy(n,e,t){let i=new Float32Array(cs),s=new x(0,1,0);return new kt({name:"SphericalGaussianBlur",defines:{n:cs,CUBEUV_TEXEL_WIDTH:1/e,CUBEUV_TEXEL_HEIGHT:1/t,CUBEUV_MAX_MIP:`${n}.0`},uniforms:{envMap:{value:null},samples:{value:1},weights:{value:i},latitudinal:{value:!1},dTheta:{value:0},mipInt:{value:0},poleAxis:{value:s}},vertexShader:xh(),fragmentShader:`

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
		`,blending:ni,depthTest:!1,depthWrite:!1})}function Mf(){return new kt({name:"EquirectangularToCubeUV",uniforms:{envMap:{value:null}},vertexShader:xh(),fragmentShader:`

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
		`,blending:ni,depthTest:!1,depthWrite:!1})}function bf(){return new kt({name:"CubemapToCubeUV",uniforms:{envMap:{value:null},flipEnvMap:{value:-1}},vertexShader:xh(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			uniform float flipEnvMap;

			varying vec3 vOutputDirection;

			uniform samplerCube envMap;

			void main() {

				gl_FragColor = textureCube( envMap, vec3( flipEnvMap * vOutputDirection.x, vOutputDirection.yz ) );

			}
		`,blending:ni,depthTest:!1,depthWrite:!1})}function xh(){return`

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
	`}function e_(n){let e=new WeakMap,t=null;function i(a){if(a&&a.isTexture){let l=a.mapping,c=l===Ec||l===Sc,h=l===ir||l===sr;if(c||h)if(a.isRenderTargetTexture&&a.needsPMREMUpdate===!0){a.needsPMREMUpdate=!1;let f=e.get(a);return t===null&&(t=new cr(n)),f=c?t.fromEquirectangular(a,f):t.fromCubemap(a,f),e.set(a,f),f.texture}else{if(e.has(a))return e.get(a).texture;{let f=a.image;if(c&&f&&f.height>0||h&&f&&s(f)){t===null&&(t=new cr(n));let u=c?t.fromEquirectangular(a):t.fromCubemap(a);return e.set(a,u),a.addEventListener("dispose",r),u.texture}else return null}}}return a}function s(a){let l=0,c=6;for(let h=0;h<c;h++)a[h]!==void 0&&l++;return l===c}function r(a){let l=a.target;l.removeEventListener("dispose",r);let c=e.get(l);c!==void 0&&(e.delete(l),c.dispose())}function o(){e=new WeakMap,t!==null&&(t.dispose(),t=null)}return{get:i,dispose:o}}function t_(n){let e={};function t(i){if(e[i]!==void 0)return e[i];let s;switch(i){case"WEBGL_depth_texture":s=n.getExtension("WEBGL_depth_texture")||n.getExtension("MOZ_WEBGL_depth_texture")||n.getExtension("WEBKIT_WEBGL_depth_texture");break;case"EXT_texture_filter_anisotropic":s=n.getExtension("EXT_texture_filter_anisotropic")||n.getExtension("MOZ_EXT_texture_filter_anisotropic")||n.getExtension("WEBKIT_EXT_texture_filter_anisotropic");break;case"WEBGL_compressed_texture_s3tc":s=n.getExtension("WEBGL_compressed_texture_s3tc")||n.getExtension("MOZ_WEBGL_compressed_texture_s3tc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_s3tc");break;case"WEBGL_compressed_texture_pvrtc":s=n.getExtension("WEBGL_compressed_texture_pvrtc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_pvrtc");break;default:s=n.getExtension(i)}return e[i]=s,s}return{has:function(i){return t(i)!==null},init:function(i){i.isWebGL2?(t("EXT_color_buffer_float"),t("WEBGL_clip_cull_distance")):(t("WEBGL_depth_texture"),t("OES_texture_float"),t("OES_texture_half_float"),t("OES_texture_half_float_linear"),t("OES_standard_derivatives"),t("OES_element_index_uint"),t("OES_vertex_array_object"),t("ANGLE_instanced_arrays")),t("OES_texture_float_linear"),t("EXT_color_buffer_half_float"),t("WEBGL_multisampled_render_to_texture")},get:function(i){let s=t(i);return s===null&&console.warn("THREE.WebGLRenderer: "+i+" extension not supported."),s}}}function n_(n,e,t,i){let s={},r=new WeakMap;function o(f){let u=f.target;u.index!==null&&e.remove(u.index);for(let g in u.attributes)e.remove(u.attributes[g]);for(let g in u.morphAttributes){let y=u.morphAttributes[g];for(let m=0,p=y.length;m<p;m++)e.remove(y[m])}u.removeEventListener("dispose",o),delete s[u.id];let d=r.get(u);d&&(e.remove(d),r.delete(u)),i.releaseStatesOfGeometry(u),u.isInstancedBufferGeometry===!0&&delete u._maxInstanceCount,t.memory.geometries--}function a(f,u){return s[u.id]===!0||(u.addEventListener("dispose",o),s[u.id]=!0,t.memory.geometries++),u}function l(f){let u=f.attributes;for(let g in u)e.update(u[g],n.ARRAY_BUFFER);let d=f.morphAttributes;for(let g in d){let y=d[g];for(let m=0,p=y.length;m<p;m++)e.update(y[m],n.ARRAY_BUFFER)}}function c(f){let u=[],d=f.index,g=f.attributes.position,y=0;if(d!==null){let M=d.array;y=d.version;for(let _=0,S=M.length;_<S;_+=3){let P=M[_+0],C=M[_+1],w=M[_+2];u.push(P,C,C,w,w,P)}}else if(g!==void 0){let M=g.array;y=g.version;for(let _=0,S=M.length/3-1;_<S;_+=3){let P=_+0,C=_+1,w=_+2;u.push(P,C,C,w,w,P)}}else return;let m=new(ud(u)?Aa:wa)(u,1);m.version=y;let p=r.get(f);p&&e.remove(p),r.set(f,m)}function h(f){let u=r.get(f);if(u){let d=f.index;d!==null&&u.version<d.version&&c(f)}else c(f);return r.get(f)}return{get:a,update:l,getWireframeAttribute:h}}function i_(n,e,t,i){let s=i.isWebGL2,r;function o(d){r=d}let a,l;function c(d){a=d.type,l=d.bytesPerElement}function h(d,g){n.drawElements(r,g,a,d*l),t.update(g,r,1)}function f(d,g,y){if(y===0)return;let m,p;if(s)m=n,p="drawElementsInstanced";else if(m=e.get("ANGLE_instanced_arrays"),p="drawElementsInstancedANGLE",m===null){console.error("THREE.WebGLIndexedBufferRenderer: using THREE.InstancedBufferGeometry but hardware does not support extension ANGLE_instanced_arrays.");return}m[p](r,g,a,d*l,y),t.update(g,r,y)}function u(d,g,y){if(y===0)return;let m=e.get("WEBGL_multi_draw");if(m===null)for(let p=0;p<y;p++)this.render(d[p]/l,g[p]);else{m.multiDrawElementsWEBGL(r,g,0,a,d,0,y);let p=0;for(let M=0;M<y;M++)p+=g[M];t.update(p,r,1)}}this.setMode=o,this.setIndex=c,this.render=h,this.renderInstances=f,this.renderMultiDraw=u}function s_(n){let e={geometries:0,textures:0},t={frame:0,calls:0,triangles:0,points:0,lines:0};function i(r,o,a){switch(t.calls++,o){case n.TRIANGLES:t.triangles+=a*(r/3);break;case n.LINES:t.lines+=a*(r/2);break;case n.LINE_STRIP:t.lines+=a*(r-1);break;case n.LINE_LOOP:t.lines+=a*r;break;case n.POINTS:t.points+=a*r;break;default:console.error("THREE.WebGLInfo: Unknown draw mode:",o);break}}function s(){t.calls=0,t.triangles=0,t.points=0,t.lines=0}return{memory:e,render:t,programs:null,autoReset:!0,reset:s,update:i}}function r_(n,e){return n[0]-e[0]}function o_(n,e){return Math.abs(e[1])-Math.abs(n[1])}function a_(n,e,t){let i={},s=new Float32Array(8),r=new WeakMap,o=new Tt,a=[];for(let c=0;c<8;c++)a[c]=[c,0];function l(c,h,f){let u=c.morphTargetInfluences;if(e.isWebGL2===!0){let d=h.morphAttributes.position||h.morphAttributes.normal||h.morphAttributes.color,g=d!==void 0?d.length:0,y=r.get(h);if(y===void 0||y.count!==g){let U=function(){F.dispose(),r.delete(h),h.removeEventListener("dispose",U)};y!==void 0&&y.texture.dispose();let M=h.morphAttributes.position!==void 0,_=h.morphAttributes.normal!==void 0,S=h.morphAttributes.color!==void 0,P=h.morphAttributes.position||[],C=h.morphAttributes.normal||[],w=h.morphAttributes.color||[],D=0;M===!0&&(D=1),_===!0&&(D=2),S===!0&&(D=3);let b=h.attributes.position.count*D,v=1;b>e.maxTextureSize&&(v=Math.ceil(b/e.maxTextureSize),b=e.maxTextureSize);let L=new Float32Array(b*v*4*g),F=new Sa(L,b,v,g);F.type=zi,F.needsUpdate=!0;let X=D*4;for(let B=0;B<g;B++){let G=P[B],te=C[B],ee=w[B],K=b*v*4*B;for(let ae=0;ae<G.count;ae++){let ce=ae*X;M===!0&&(o.fromBufferAttribute(G,ae),L[K+ce+0]=o.x,L[K+ce+1]=o.y,L[K+ce+2]=o.z,L[K+ce+3]=0),_===!0&&(o.fromBufferAttribute(te,ae),L[K+ce+4]=o.x,L[K+ce+5]=o.y,L[K+ce+6]=o.z,L[K+ce+7]=0),S===!0&&(o.fromBufferAttribute(ee,ae),L[K+ce+8]=o.x,L[K+ce+9]=o.y,L[K+ce+10]=o.z,L[K+ce+11]=ee.itemSize===4?o.w:1)}}y={count:g,texture:F,size:new J(b,v)},r.set(h,y),h.addEventListener("dispose",U)}let m=0;for(let M=0;M<u.length;M++)m+=u[M];let p=h.morphTargetsRelative?1:1-m;f.getUniforms().setValue(n,"morphTargetBaseInfluence",p),f.getUniforms().setValue(n,"morphTargetInfluences",u),f.getUniforms().setValue(n,"morphTargetsTexture",y.texture,t),f.getUniforms().setValue(n,"morphTargetsTextureSize",y.size)}else{let d=u===void 0?0:u.length,g=i[h.id];if(g===void 0||g.length!==d){g=[];for(let _=0;_<d;_++)g[_]=[_,0];i[h.id]=g}for(let _=0;_<d;_++){let S=g[_];S[0]=_,S[1]=u[_]}g.sort(o_);for(let _=0;_<8;_++)_<d&&g[_][1]?(a[_][0]=g[_][0],a[_][1]=g[_][1]):(a[_][0]=Number.MAX_SAFE_INTEGER,a[_][1]=0);a.sort(r_);let y=h.morphAttributes.position,m=h.morphAttributes.normal,p=0;for(let _=0;_<8;_++){let S=a[_],P=S[0],C=S[1];P!==Number.MAX_SAFE_INTEGER&&C?(y&&h.getAttribute("morphTarget"+_)!==y[P]&&h.setAttribute("morphTarget"+_,y[P]),m&&h.getAttribute("morphNormal"+_)!==m[P]&&h.setAttribute("morphNormal"+_,m[P]),s[_]=C,p+=C):(y&&h.hasAttribute("morphTarget"+_)===!0&&h.deleteAttribute("morphTarget"+_),m&&h.hasAttribute("morphNormal"+_)===!0&&h.deleteAttribute("morphNormal"+_),s[_]=0)}let M=h.morphTargetsRelative?1:1-p;f.getUniforms().setValue(n,"morphTargetBaseInfluence",M),f.getUniforms().setValue(n,"morphTargetInfluences",s)}}return{update:l}}function l_(n,e,t,i){let s=new WeakMap;function r(l){let c=i.render.frame,h=l.geometry,f=e.get(l,h);if(s.get(f)!==c&&(e.update(f),s.set(f,c)),l.isInstancedMesh&&(l.hasEventListener("dispose",a)===!1&&l.addEventListener("dispose",a),s.get(l)!==c&&(t.update(l.instanceMatrix,n.ARRAY_BUFFER),l.instanceColor!==null&&t.update(l.instanceColor,n.ARRAY_BUFFER),s.set(l,c))),l.isSkinnedMesh){let u=l.skeleton;s.get(u)!==c&&(u.update(),s.set(u,c))}return f}function o(){s=new WeakMap}function a(l){let c=l.target;c.removeEventListener("dispose",a),t.remove(c.instanceMatrix),c.instanceColor!==null&&t.remove(c.instanceColor)}return{update:r,dispose:o}}var Pa=class extends Fn{constructor(e,t,i,s,r,o,a,l,c,h){if(h=h!==void 0?h:fs,h!==fs&&h!==rr)throw new Error("DepthTexture format must be either THREE.DepthFormat or THREE.DepthStencilFormat");i===void 0&&h===fs&&(i=Fi),i===void 0&&h===rr&&(i=us),super(null,s,r,o,a,l,h,i,c),this.isDepthTexture=!0,this.image={width:e,height:t},this.magFilter=a!==void 0?a:mn,this.minFilter=l!==void 0?l:mn,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.compareFunction=e.compareFunction,this}toJSON(e){let t=super.toJSON(e);return this.compareFunction!==null&&(t.compareFunction=this.compareFunction),t}},md=new Fn,gd=new Pa(1,1);gd.compareFunction=hd;var yd=new Sa,_d=new Pc,vd=new Ca,Ef=[],Sf=[],Tf=new Float32Array(16),wf=new Float32Array(9),Af=new Float32Array(4);function mr(n,e,t){let i=n[0];if(i<=0||i>0)return n;let s=e*t,r=Ef[s];if(r===void 0&&(r=new Float32Array(s),Ef[s]=r),e!==0){i.toArray(r,0);for(let o=1,a=0;o!==e;++o)a+=t,n[o].toArray(r,a)}return r}function Vt(n,e){if(n.length!==e.length)return!1;for(let t=0,i=n.length;t<i;t++)if(n[t]!==e[t])return!1;return!0}function Gt(n,e){for(let t=0,i=e.length;t<i;t++)n[t]=e[t]}function Ja(n,e){let t=Sf[e];t===void 0&&(t=new Int32Array(e),Sf[e]=t);for(let i=0;i!==e;++i)t[i]=n.allocateTextureUnit();return t}function c_(n,e){let t=this.cache;t[0]!==e&&(n.uniform1f(this.addr,e),t[0]=e)}function h_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2f(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Vt(t,e))return;n.uniform2fv(this.addr,e),Gt(t,e)}}function u_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3f(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else if(e.r!==void 0)(t[0]!==e.r||t[1]!==e.g||t[2]!==e.b)&&(n.uniform3f(this.addr,e.r,e.g,e.b),t[0]=e.r,t[1]=e.g,t[2]=e.b);else{if(Vt(t,e))return;n.uniform3fv(this.addr,e),Gt(t,e)}}function f_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4f(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Vt(t,e))return;n.uniform4fv(this.addr,e),Gt(t,e)}}function d_(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Vt(t,e))return;n.uniformMatrix2fv(this.addr,!1,e),Gt(t,e)}else{if(Vt(t,i))return;Af.set(i),n.uniformMatrix2fv(this.addr,!1,Af),Gt(t,i)}}function p_(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Vt(t,e))return;n.uniformMatrix3fv(this.addr,!1,e),Gt(t,e)}else{if(Vt(t,i))return;wf.set(i),n.uniformMatrix3fv(this.addr,!1,wf),Gt(t,i)}}function m_(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Vt(t,e))return;n.uniformMatrix4fv(this.addr,!1,e),Gt(t,e)}else{if(Vt(t,i))return;Tf.set(i),n.uniformMatrix4fv(this.addr,!1,Tf),Gt(t,i)}}function g_(n,e){let t=this.cache;t[0]!==e&&(n.uniform1i(this.addr,e),t[0]=e)}function y_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2i(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Vt(t,e))return;n.uniform2iv(this.addr,e),Gt(t,e)}}function __(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3i(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Vt(t,e))return;n.uniform3iv(this.addr,e),Gt(t,e)}}function v_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4i(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Vt(t,e))return;n.uniform4iv(this.addr,e),Gt(t,e)}}function x_(n,e){let t=this.cache;t[0]!==e&&(n.uniform1ui(this.addr,e),t[0]=e)}function M_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2ui(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Vt(t,e))return;n.uniform2uiv(this.addr,e),Gt(t,e)}}function b_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3ui(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Vt(t,e))return;n.uniform3uiv(this.addr,e),Gt(t,e)}}function E_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4ui(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Vt(t,e))return;n.uniform4uiv(this.addr,e),Gt(t,e)}}function S_(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s);let r=this.type===n.SAMPLER_2D_SHADOW?gd:md;t.setTexture2D(e||r,s)}function T_(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture3D(e||_d,s)}function w_(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTextureCube(e||vd,s)}function A_(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture2DArray(e||yd,s)}function R_(n){switch(n){case 5126:return c_;case 35664:return h_;case 35665:return u_;case 35666:return f_;case 35674:return d_;case 35675:return p_;case 35676:return m_;case 5124:case 35670:return g_;case 35667:case 35671:return y_;case 35668:case 35672:return __;case 35669:case 35673:return v_;case 5125:return x_;case 36294:return M_;case 36295:return b_;case 36296:return E_;case 35678:case 36198:case 36298:case 36306:case 35682:return S_;case 35679:case 36299:case 36307:return T_;case 35680:case 36300:case 36308:case 36293:return w_;case 36289:case 36303:case 36311:case 36292:return A_}}function C_(n,e){n.uniform1fv(this.addr,e)}function P_(n,e){let t=mr(e,this.size,2);n.uniform2fv(this.addr,t)}function I_(n,e){let t=mr(e,this.size,3);n.uniform3fv(this.addr,t)}function L_(n,e){let t=mr(e,this.size,4);n.uniform4fv(this.addr,t)}function D_(n,e){let t=mr(e,this.size,4);n.uniformMatrix2fv(this.addr,!1,t)}function U_(n,e){let t=mr(e,this.size,9);n.uniformMatrix3fv(this.addr,!1,t)}function N_(n,e){let t=mr(e,this.size,16);n.uniformMatrix4fv(this.addr,!1,t)}function O_(n,e){n.uniform1iv(this.addr,e)}function F_(n,e){n.uniform2iv(this.addr,e)}function z_(n,e){n.uniform3iv(this.addr,e)}function B_(n,e){n.uniform4iv(this.addr,e)}function k_(n,e){n.uniform1uiv(this.addr,e)}function H_(n,e){n.uniform2uiv(this.addr,e)}function V_(n,e){n.uniform3uiv(this.addr,e)}function G_(n,e){n.uniform4uiv(this.addr,e)}function W_(n,e,t){let i=this.cache,s=e.length,r=Ja(t,s);Vt(i,r)||(n.uniform1iv(this.addr,r),Gt(i,r));for(let o=0;o!==s;++o)t.setTexture2D(e[o]||md,r[o])}function X_(n,e,t){let i=this.cache,s=e.length,r=Ja(t,s);Vt(i,r)||(n.uniform1iv(this.addr,r),Gt(i,r));for(let o=0;o!==s;++o)t.setTexture3D(e[o]||_d,r[o])}function q_(n,e,t){let i=this.cache,s=e.length,r=Ja(t,s);Vt(i,r)||(n.uniform1iv(this.addr,r),Gt(i,r));for(let o=0;o!==s;++o)t.setTextureCube(e[o]||vd,r[o])}function Y_(n,e,t){let i=this.cache,s=e.length,r=Ja(t,s);Vt(i,r)||(n.uniform1iv(this.addr,r),Gt(i,r));for(let o=0;o!==s;++o)t.setTexture2DArray(e[o]||yd,r[o])}function Z_(n){switch(n){case 5126:return C_;case 35664:return P_;case 35665:return I_;case 35666:return L_;case 35674:return D_;case 35675:return U_;case 35676:return N_;case 5124:case 35670:return O_;case 35667:case 35671:return F_;case 35668:case 35672:return z_;case 35669:case 35673:return B_;case 5125:return k_;case 36294:return H_;case 36295:return V_;case 36296:return G_;case 35678:case 36198:case 36298:case 36306:case 35682:return W_;case 35679:case 36299:case 36307:return X_;case 35680:case 36300:case 36308:case 36293:return q_;case 36289:case 36303:case 36311:case 36292:return Y_}}var Dc=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.setValue=R_(t.type)}},Uc=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=Z_(t.type)}},Nc=class{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,i){let s=this.seq;for(let r=0,o=s.length;r!==o;++r){let a=s[r];a.setValue(e,t[a.id],i)}}},dc=/(\w+)(\])?(\[|\.)?/g;function Rf(n,e){n.seq.push(e),n.map[e.id]=e}function J_(n,e,t){let i=n.name,s=i.length;for(dc.lastIndex=0;;){let r=dc.exec(i),o=dc.lastIndex,a=r[1],l=r[2]==="]",c=r[3];if(l&&(a=a|0),c===void 0||c==="["&&o+2===s){Rf(t,c===void 0?new Dc(a,n,e):new Uc(a,n,e));break}else{let f=t.map[a];f===void 0&&(f=new Nc(a),Rf(t,f)),t=f}}}var nr=class{constructor(e,t){this.seq=[],this.map={};let i=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let s=0;s<i;++s){let r=e.getActiveUniform(t,s),o=e.getUniformLocation(t,r.name);J_(r,o,this)}}setValue(e,t,i,s){let r=this.map[t];r!==void 0&&r.setValue(e,i,s)}setOptional(e,t,i){let s=t[i];s!==void 0&&this.setValue(e,i,s)}static upload(e,t,i,s){for(let r=0,o=t.length;r!==o;++r){let a=t[r],l=i[a.id];l.needsUpdate!==!1&&a.setValue(e,l.value,s)}}static seqWithValue(e,t){let i=[];for(let s=0,r=e.length;s!==r;++s){let o=e[s];o.id in t&&i.push(o)}return i}};function Cf(n,e,t){let i=n.createShader(e);return n.shaderSource(i,t),n.compileShader(i),i}var $_=37297,K_=0;function j_(n,e){let t=n.split(`
`),i=[],s=Math.max(e-6,0),r=Math.min(e+6,t.length);for(let o=s;o<r;o++){let a=o+1;i.push(`${a===e?">":" "} ${a}: ${t[o]}`)}return i.join(`
`)}function Q_(n){let e=gt.getPrimaries(gt.workingColorSpace),t=gt.getPrimaries(n),i;switch(e===t?i="":e===_a&&t===ya?i="LinearDisplayP3ToLinearSRGB":e===ya&&t===_a&&(i="LinearSRGBToLinearDisplayP3"),n){case Ei:case Ya:return[i,"LinearTransferOETF"];case Dt:case _h:return[i,"sRGBTransferOETF"];default:return console.warn("THREE.WebGLProgram: Unsupported color space:",n),[i,"LinearTransferOETF"]}}function Pf(n,e,t){let i=n.getShaderParameter(e,n.COMPILE_STATUS),s=n.getShaderInfoLog(e).trim();if(i&&s==="")return"";let r=/ERROR: 0:(\d+)/.exec(s);if(r){let o=parseInt(r[1]);return t.toUpperCase()+`

`+s+`

`+j_(n.getShaderSource(e),o)}else return s}function ev(n,e){let t=Q_(e);return`vec4 ${n}( vec4 value ) { return ${t[0]}( ${t[1]}( value ) ); }`}function tv(n,e){let t;switch(e){case dh:t="Linear";break;case ph:t="Reinhard";break;case mh:t="OptimizedCineon";break;case ao:t="ACESFilmic";break;case gh:t="AgX";break;case f0:t="Custom";break;default:console.warn("THREE.WebGLProgram: Unsupported toneMapping:",e),t="Linear"}return"vec3 "+n+"( vec3 color ) { return "+t+"ToneMapping( color ); }"}function nv(n){return[n.extensionDerivatives||n.envMapCubeUVHeight||n.bumpMap||n.normalMapTangentSpace||n.clearcoatNormalMap||n.flatShading||n.shaderID==="physical"?"#extension GL_OES_standard_derivatives : enable":"",(n.extensionFragDepth||n.logarithmicDepthBuffer)&&n.rendererExtensionFragDepth?"#extension GL_EXT_frag_depth : enable":"",n.extensionDrawBuffers&&n.rendererExtensionDrawBuffers?"#extension GL_EXT_draw_buffers : require":"",(n.extensionShaderTextureLOD||n.envMap||n.transmission)&&n.rendererExtensionShaderTextureLod?"#extension GL_EXT_shader_texture_lod : enable":""].filter(Qs).join(`
`)}function iv(n){return[n.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":""].filter(Qs).join(`
`)}function sv(n){let e=[];for(let t in n){let i=n[t];i!==!1&&e.push("#define "+t+" "+i)}return e.join(`
`)}function rv(n,e){let t={},i=n.getProgramParameter(e,n.ACTIVE_ATTRIBUTES);for(let s=0;s<i;s++){let r=n.getActiveAttrib(e,s),o=r.name,a=1;r.type===n.FLOAT_MAT2&&(a=2),r.type===n.FLOAT_MAT3&&(a=3),r.type===n.FLOAT_MAT4&&(a=4),t[o]={type:r.type,location:n.getAttribLocation(e,o),locationSize:a}}return t}function Qs(n){return n!==""}function If(n,e){let t=e.numSpotLightShadows+e.numSpotLightMaps-e.numSpotLightShadowsWithMaps;return n.replace(/NUM_DIR_LIGHTS/g,e.numDirLights).replace(/NUM_SPOT_LIGHTS/g,e.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,e.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,t).replace(/NUM_RECT_AREA_LIGHTS/g,e.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,e.numPointLights).replace(/NUM_HEMI_LIGHTS/g,e.numHemiLights).replace(/NUM_DIR_LIGHT_SHADOWS/g,e.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,e.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,e.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,e.numPointLightShadows)}function Lf(n,e){return n.replace(/NUM_CLIPPING_PLANES/g,e.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,e.numClippingPlanes-e.numClipIntersection)}var ov=/^[ \t]*#include +<([\w\d./]+)>/gm;function Oc(n){return n.replace(ov,lv)}var av=new Map([["encodings_fragment","colorspace_fragment"],["encodings_pars_fragment","colorspace_pars_fragment"],["output_fragment","opaque_fragment"]]);function lv(n,e){let t=je[e];if(t===void 0){let i=av.get(e);if(i!==void 0)t=je[i],console.warn('THREE.WebGLRenderer: Shader chunk "%s" has been deprecated. Use "%s" instead.',e,i);else throw new Error("Can not resolve #include <"+e+">")}return Oc(t)}var cv=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function Df(n){return n.replace(cv,hv)}function hv(n,e,t,i){let s="";for(let r=parseInt(e);r<parseInt(t);r++)s+=i.replace(/\[\s*i\s*\]/g,"[ "+r+" ]").replace(/UNROLLED_LOOP_INDEX/g,r);return s}function Uf(n){let e="precision "+n.precision+` float;
precision `+n.precision+" int;";return n.precision==="highp"?e+=`
#define HIGH_PRECISION`:n.precision==="mediump"?e+=`
#define MEDIUM_PRECISION`:n.precision==="lowp"&&(e+=`
#define LOW_PRECISION`),e}function uv(n){let e="SHADOWMAP_TYPE_BASIC";return n.shadowMapType===jf?e="SHADOWMAP_TYPE_PCF":n.shadowMapType===fh?e="SHADOWMAP_TYPE_PCF_SOFT":n.shadowMapType===xi&&(e="SHADOWMAP_TYPE_VSM"),e}function fv(n){let e="ENVMAP_TYPE_CUBE";if(n.envMap)switch(n.envMapMode){case ir:case sr:e="ENVMAP_TYPE_CUBE";break;case qa:e="ENVMAP_TYPE_CUBE_UV";break}return e}function dv(n){let e="ENVMAP_MODE_REFLECTION";if(n.envMap)switch(n.envMapMode){case sr:e="ENVMAP_MODE_REFRACTION";break}return e}function pv(n){let e="ENVMAP_BLENDING_NONE";if(n.envMap)switch(n.combine){case Qf:e="ENVMAP_BLENDING_MULTIPLY";break;case h0:e="ENVMAP_BLENDING_MIX";break;case u0:e="ENVMAP_BLENDING_ADD";break}return e}function mv(n){let e=n.envMapCubeUVHeight;if(e===null)return null;let t=Math.log2(e)-2,i=1/e;return{texelWidth:1/(3*Math.max(Math.pow(2,t),7*16)),texelHeight:i,maxMip:t}}function gv(n,e,t,i){let s=n.getContext(),r=t.defines,o=t.vertexShader,a=t.fragmentShader,l=uv(t),c=fv(t),h=dv(t),f=pv(t),u=mv(t),d=t.isWebGL2?"":nv(t),g=iv(t),y=sv(r),m=s.createProgram(),p,M,_=t.glslVersion?"#version "+t.glslVersion+`
`:"";t.isRawShaderMaterial?(p=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,y].filter(Qs).join(`
`),p.length>0&&(p+=`
`),M=[d,"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,y].filter(Qs).join(`
`),M.length>0&&(M+=`
`)):(p=[Uf(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,y,t.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",t.batching?"#define USE_BATCHING":"",t.instancing?"#define USE_INSTANCING":"",t.instancingColor?"#define USE_INSTANCING_COLOR":"",t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+h:"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.displacementMap?"#define USE_DISPLACEMENTMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.mapUv?"#define MAP_UV "+t.mapUv:"",t.alphaMapUv?"#define ALPHAMAP_UV "+t.alphaMapUv:"",t.lightMapUv?"#define LIGHTMAP_UV "+t.lightMapUv:"",t.aoMapUv?"#define AOMAP_UV "+t.aoMapUv:"",t.emissiveMapUv?"#define EMISSIVEMAP_UV "+t.emissiveMapUv:"",t.bumpMapUv?"#define BUMPMAP_UV "+t.bumpMapUv:"",t.normalMapUv?"#define NORMALMAP_UV "+t.normalMapUv:"",t.displacementMapUv?"#define DISPLACEMENTMAP_UV "+t.displacementMapUv:"",t.metalnessMapUv?"#define METALNESSMAP_UV "+t.metalnessMapUv:"",t.roughnessMapUv?"#define ROUGHNESSMAP_UV "+t.roughnessMapUv:"",t.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+t.anisotropyMapUv:"",t.clearcoatMapUv?"#define CLEARCOATMAP_UV "+t.clearcoatMapUv:"",t.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+t.clearcoatNormalMapUv:"",t.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+t.clearcoatRoughnessMapUv:"",t.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+t.iridescenceMapUv:"",t.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+t.iridescenceThicknessMapUv:"",t.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+t.sheenColorMapUv:"",t.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+t.sheenRoughnessMapUv:"",t.specularMapUv?"#define SPECULARMAP_UV "+t.specularMapUv:"",t.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+t.specularColorMapUv:"",t.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+t.specularIntensityMapUv:"",t.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+t.transmissionMapUv:"",t.thicknessMapUv?"#define THICKNESSMAP_UV "+t.thicknessMapUv:"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.flatShading?"#define FLAT_SHADED":"",t.skinning?"#define USE_SKINNING":"",t.morphTargets?"#define USE_MORPHTARGETS":"",t.morphNormals&&t.flatShading===!1?"#define USE_MORPHNORMALS":"",t.morphColors&&t.isWebGL2?"#define USE_MORPHCOLORS":"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_TEXTURE":"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_TEXTURE_STRIDE "+t.morphTextureStride:"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_COUNT "+t.morphTargetsCount:"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.sizeAttenuation?"#define USE_SIZEATTENUATION":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.useLegacyLights?"#define LEGACY_LIGHTS":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",t.logarithmicDepthBuffer&&t.rendererExtensionFragDepth?"#define USE_LOGDEPTHBUF_EXT":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#if ( defined( USE_MORPHTARGETS ) && ! defined( MORPHTARGETS_TEXTURE ) )","	attribute vec3 morphTarget0;","	attribute vec3 morphTarget1;","	attribute vec3 morphTarget2;","	attribute vec3 morphTarget3;","	#ifdef USE_MORPHNORMALS","		attribute vec3 morphNormal0;","		attribute vec3 morphNormal1;","		attribute vec3 morphNormal2;","		attribute vec3 morphNormal3;","	#else","		attribute vec3 morphTarget4;","		attribute vec3 morphTarget5;","		attribute vec3 morphTarget6;","		attribute vec3 morphTarget7;","	#endif","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(Qs).join(`
`),M=[d,Uf(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,y,t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.matcap?"#define USE_MATCAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+c:"",t.envMap?"#define "+h:"",t.envMap?"#define "+f:"",u?"#define CUBEUV_TEXEL_WIDTH "+u.texelWidth:"",u?"#define CUBEUV_TEXEL_HEIGHT "+u.texelHeight:"",u?"#define CUBEUV_MAX_MIP "+u.maxMip+".0":"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoat?"#define USE_CLEARCOAT":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescence?"#define USE_IRIDESCENCE":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaTest?"#define USE_ALPHATEST":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.sheen?"#define USE_SHEEN":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors||t.instancingColor?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.gradientMap?"#define USE_GRADIENTMAP":"",t.flatShading?"#define FLAT_SHADED":"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.useLegacyLights?"#define LEGACY_LIGHTS":"",t.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",t.logarithmicDepthBuffer&&t.rendererExtensionFragDepth?"#define USE_LOGDEPTHBUF_EXT":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",t.toneMapping!==Hi?"#define TONE_MAPPING":"",t.toneMapping!==Hi?je.tonemapping_pars_fragment:"",t.toneMapping!==Hi?tv("toneMapping",t.toneMapping):"",t.dithering?"#define DITHERING":"",t.opaque?"#define OPAQUE":"",je.colorspace_pars_fragment,ev("linearToOutputTexel",t.outputColorSpace),t.useDepthPacking?"#define DEPTH_PACKING "+t.depthPacking:"",`
`].filter(Qs).join(`
`)),o=Oc(o),o=If(o,t),o=Lf(o,t),a=Oc(a),a=If(a,t),a=Lf(a,t),o=Df(o),a=Df(a),t.isWebGL2&&t.isRawShaderMaterial!==!0&&(_=`#version 300 es
`,p=[g,"precision mediump sampler2DArray;","#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+p,M=["precision mediump sampler2DArray;","#define varying in",t.glslVersion===ju?"":"layout(location = 0) out highp vec4 pc_fragColor;",t.glslVersion===ju?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+M);let S=_+p+o,P=_+M+a,C=Cf(s,s.VERTEX_SHADER,S),w=Cf(s,s.FRAGMENT_SHADER,P);s.attachShader(m,C),s.attachShader(m,w),t.index0AttributeName!==void 0?s.bindAttribLocation(m,0,t.index0AttributeName):t.morphTargets===!0&&s.bindAttribLocation(m,0,"position"),s.linkProgram(m);function D(F){if(n.debug.checkShaderErrors){let X=s.getProgramInfoLog(m).trim(),U=s.getShaderInfoLog(C).trim(),B=s.getShaderInfoLog(w).trim(),G=!0,te=!0;if(s.getProgramParameter(m,s.LINK_STATUS)===!1)if(G=!1,typeof n.debug.onShaderError=="function")n.debug.onShaderError(s,m,C,w);else{let ee=Pf(s,C,"vertex"),K=Pf(s,w,"fragment");console.error("THREE.WebGLProgram: Shader Error "+s.getError()+" - VALIDATE_STATUS "+s.getProgramParameter(m,s.VALIDATE_STATUS)+`

Program Info Log: `+X+`
`+ee+`
`+K)}else X!==""?console.warn("THREE.WebGLProgram: Program Info Log:",X):(U===""||B==="")&&(te=!1);te&&(F.diagnostics={runnable:G,programLog:X,vertexShader:{log:U,prefix:p},fragmentShader:{log:B,prefix:M}})}s.deleteShader(C),s.deleteShader(w),b=new nr(s,m),v=rv(s,m)}let b;this.getUniforms=function(){return b===void 0&&D(this),b};let v;this.getAttributes=function(){return v===void 0&&D(this),v};let L=t.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return L===!1&&(L=s.getProgramParameter(m,$_)),L},this.destroy=function(){i.releaseStatesOfProgram(this),s.deleteProgram(m),this.program=void 0},this.type=t.shaderType,this.name=t.shaderName,this.id=K_++,this.cacheKey=e,this.usedTimes=1,this.program=m,this.vertexShader=C,this.fragmentShader=w,this}var yv=0,Fc=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e){let t=e.vertexShader,i=e.fragmentShader,s=this._getShaderStage(t),r=this._getShaderStage(i),o=this._getShaderCacheForMaterial(e);return o.has(s)===!1&&(o.add(s),s.usedTimes++),o.has(r)===!1&&(o.add(r),r.usedTimes++),this}remove(e){let t=this.materialCache.get(e);for(let i of t)i.usedTimes--,i.usedTimes===0&&this.shaderCache.delete(i.code);return this.materialCache.delete(e),this}getVertexShaderID(e){return this._getShaderStage(e.vertexShader).id}getFragmentShaderID(e){return this._getShaderStage(e.fragmentShader).id}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){let t=this.materialCache,i=t.get(e);return i===void 0&&(i=new Set,t.set(e,i)),i}_getShaderStage(e){let t=this.shaderCache,i=t.get(e);return i===void 0&&(i=new zc(e),t.set(e,i)),i}},zc=class{constructor(e){this.id=yv++,this.code=e,this.usedTimes=0}};function _v(n,e,t,i,s,r,o){let a=new Jr,l=new Fc,c=[],h=s.isWebGL2,f=s.logarithmicDepthBuffer,u=s.vertexTextures,d=s.precision,g={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distanceRGBA",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function y(b){return b===0?"uv":`uv${b}`}function m(b,v,L,F,X){let U=F.fog,B=X.geometry,G=b.isMeshStandardMaterial?F.environment:null,te=(b.isMeshStandardMaterial?t:e).get(b.envMap||G),ee=te&&te.mapping===qa?te.image.height:null,K=g[b.type];b.precision!==null&&(d=s.getMaxPrecision(b.precision),d!==b.precision&&console.warn("THREE.WebGLProgram.getParameters:",b.precision,"not supported, using",d,"instead."));let ae=B.morphAttributes.position||B.morphAttributes.normal||B.morphAttributes.color,ce=ae!==void 0?ae.length:0,Ee=0;B.morphAttributes.position!==void 0&&(Ee=1),B.morphAttributes.normal!==void 0&&(Ee=2),B.morphAttributes.color!==void 0&&(Ee=3);let Z,le,Se,Le;if(K){let un=ei[K];Z=un.vertexShader,le=un.fragmentShader}else Z=b.vertexShader,le=b.fragmentShader,l.update(b),Se=l.getVertexShaderID(b),Le=l.getFragmentShaderID(b);let Re=n.getRenderTarget(),ke=X.isInstancedMesh===!0,Ge=X.isBatchedMesh===!0,Ie=!!b.map,We=!!b.matcap,N=!!te,pe=!!b.aoMap,j=!!b.lightMap,fe=!!b.bumpMap,Q=!!b.normalMap,De=!!b.displacementMap,Te=!!b.emissiveMap,T=!!b.metalnessMap,E=!!b.roughnessMap,H=b.anisotropy>0,he=b.clearcoat>0,se=b.iridescence>0,ne=b.sheen>0,Pe=b.transmission>0,be=H&&!!b.anisotropyMap,we=he&&!!b.clearcoatMap,ze=he&&!!b.clearcoatNormalMap,qe=he&&!!b.clearcoatRoughnessMap,re=se&&!!b.iridescenceMap,it=se&&!!b.iridescenceThicknessMap,I=ne&&!!b.sheenColorMap,oe=ne&&!!b.sheenRoughnessMap,ve=!!b.specularMap,de=!!b.specularColorMap,Ue=!!b.specularIntensityMap,st=Pe&&!!b.transmissionMap,ct=Pe&&!!b.thicknessMap,Qe=!!b.gradientMap,_e=!!b.alphaMap,O=b.alphaTest>0,me=!!b.alphaHash,ge=!!b.extensions,Be=!!B.attributes.uv1,Oe=!!B.attributes.uv2,ft=!!B.attributes.uv3,pt=Hi;return b.toneMapped&&(Re===null||Re.isXRRenderTarget===!0)&&(pt=n.toneMapping),{isWebGL2:h,shaderID:K,shaderType:b.type,shaderName:b.name,vertexShader:Z,fragmentShader:le,defines:b.defines,customVertexShaderID:Se,customFragmentShaderID:Le,isRawShaderMaterial:b.isRawShaderMaterial===!0,glslVersion:b.glslVersion,precision:d,batching:Ge,instancing:ke,instancingColor:ke&&X.instanceColor!==null,supportsVertexTextures:u,outputColorSpace:Re===null?n.outputColorSpace:Re.isXRRenderTarget===!0?Re.texture.colorSpace:Ei,map:Ie,matcap:We,envMap:N,envMapMode:N&&te.mapping,envMapCubeUVHeight:ee,aoMap:pe,lightMap:j,bumpMap:fe,normalMap:Q,displacementMap:u&&De,emissiveMap:Te,normalMapObjectSpace:Q&&b.normalMapType===S0,normalMapTangentSpace:Q&&b.normalMapType===cd,metalnessMap:T,roughnessMap:E,anisotropy:H,anisotropyMap:be,clearcoat:he,clearcoatMap:we,clearcoatNormalMap:ze,clearcoatRoughnessMap:qe,iridescence:se,iridescenceMap:re,iridescenceThicknessMap:it,sheen:ne,sheenColorMap:I,sheenRoughnessMap:oe,specularMap:ve,specularColorMap:de,specularIntensityMap:Ue,transmission:Pe,transmissionMap:st,thicknessMap:ct,gradientMap:Qe,opaque:b.transparent===!1&&b.blending===ki,alphaMap:_e,alphaTest:O,alphaHash:me,combine:b.combine,mapUv:Ie&&y(b.map.channel),aoMapUv:pe&&y(b.aoMap.channel),lightMapUv:j&&y(b.lightMap.channel),bumpMapUv:fe&&y(b.bumpMap.channel),normalMapUv:Q&&y(b.normalMap.channel),displacementMapUv:De&&y(b.displacementMap.channel),emissiveMapUv:Te&&y(b.emissiveMap.channel),metalnessMapUv:T&&y(b.metalnessMap.channel),roughnessMapUv:E&&y(b.roughnessMap.channel),anisotropyMapUv:be&&y(b.anisotropyMap.channel),clearcoatMapUv:we&&y(b.clearcoatMap.channel),clearcoatNormalMapUv:ze&&y(b.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:qe&&y(b.clearcoatRoughnessMap.channel),iridescenceMapUv:re&&y(b.iridescenceMap.channel),iridescenceThicknessMapUv:it&&y(b.iridescenceThicknessMap.channel),sheenColorMapUv:I&&y(b.sheenColorMap.channel),sheenRoughnessMapUv:oe&&y(b.sheenRoughnessMap.channel),specularMapUv:ve&&y(b.specularMap.channel),specularColorMapUv:de&&y(b.specularColorMap.channel),specularIntensityMapUv:Ue&&y(b.specularIntensityMap.channel),transmissionMapUv:st&&y(b.transmissionMap.channel),thicknessMapUv:ct&&y(b.thicknessMap.channel),alphaMapUv:_e&&y(b.alphaMap.channel),vertexTangents:!!B.attributes.tangent&&(Q||H),vertexColors:b.vertexColors,vertexAlphas:b.vertexColors===!0&&!!B.attributes.color&&B.attributes.color.itemSize===4,vertexUv1s:Be,vertexUv2s:Oe,vertexUv3s:ft,pointsUvs:X.isPoints===!0&&!!B.attributes.uv&&(Ie||_e),fog:!!U,useFog:b.fog===!0,fogExp2:U&&U.isFogExp2,flatShading:b.flatShading===!0,sizeAttenuation:b.sizeAttenuation===!0,logarithmicDepthBuffer:f,skinning:X.isSkinnedMesh===!0,morphTargets:B.morphAttributes.position!==void 0,morphNormals:B.morphAttributes.normal!==void 0,morphColors:B.morphAttributes.color!==void 0,morphTargetsCount:ce,morphTextureStride:Ee,numDirLights:v.directional.length,numPointLights:v.point.length,numSpotLights:v.spot.length,numSpotLightMaps:v.spotLightMap.length,numRectAreaLights:v.rectArea.length,numHemiLights:v.hemi.length,numDirLightShadows:v.directionalShadowMap.length,numPointLightShadows:v.pointShadowMap.length,numSpotLightShadows:v.spotShadowMap.length,numSpotLightShadowsWithMaps:v.numSpotLightShadowsWithMaps,numLightProbes:v.numLightProbes,numClippingPlanes:o.numPlanes,numClipIntersection:o.numIntersection,dithering:b.dithering,shadowMapEnabled:n.shadowMap.enabled&&L.length>0,shadowMapType:n.shadowMap.type,toneMapping:pt,useLegacyLights:n._useLegacyLights,decodeVideoTexture:Ie&&b.map.isVideoTexture===!0&&gt.getTransfer(b.map.colorSpace)===xt,premultipliedAlpha:b.premultipliedAlpha,doubleSided:b.side===mt,flipSided:b.side===Ht,useDepthPacking:b.depthPacking>=0,depthPacking:b.depthPacking||0,index0AttributeName:b.index0AttributeName,extensionDerivatives:ge&&b.extensions.derivatives===!0,extensionFragDepth:ge&&b.extensions.fragDepth===!0,extensionDrawBuffers:ge&&b.extensions.drawBuffers===!0,extensionShaderTextureLOD:ge&&b.extensions.shaderTextureLOD===!0,extensionClipCullDistance:ge&&b.extensions.clipCullDistance&&i.has("WEBGL_clip_cull_distance"),rendererExtensionFragDepth:h||i.has("EXT_frag_depth"),rendererExtensionDrawBuffers:h||i.has("WEBGL_draw_buffers"),rendererExtensionShaderTextureLod:h||i.has("EXT_shader_texture_lod"),rendererExtensionParallelShaderCompile:i.has("KHR_parallel_shader_compile"),customProgramCacheKey:b.customProgramCacheKey()}}function p(b){let v=[];if(b.shaderID?v.push(b.shaderID):(v.push(b.customVertexShaderID),v.push(b.customFragmentShaderID)),b.defines!==void 0)for(let L in b.defines)v.push(L),v.push(b.defines[L]);return b.isRawShaderMaterial===!1&&(M(v,b),_(v,b),v.push(n.outputColorSpace)),v.push(b.customProgramCacheKey),v.join()}function M(b,v){b.push(v.precision),b.push(v.outputColorSpace),b.push(v.envMapMode),b.push(v.envMapCubeUVHeight),b.push(v.mapUv),b.push(v.alphaMapUv),b.push(v.lightMapUv),b.push(v.aoMapUv),b.push(v.bumpMapUv),b.push(v.normalMapUv),b.push(v.displacementMapUv),b.push(v.emissiveMapUv),b.push(v.metalnessMapUv),b.push(v.roughnessMapUv),b.push(v.anisotropyMapUv),b.push(v.clearcoatMapUv),b.push(v.clearcoatNormalMapUv),b.push(v.clearcoatRoughnessMapUv),b.push(v.iridescenceMapUv),b.push(v.iridescenceThicknessMapUv),b.push(v.sheenColorMapUv),b.push(v.sheenRoughnessMapUv),b.push(v.specularMapUv),b.push(v.specularColorMapUv),b.push(v.specularIntensityMapUv),b.push(v.transmissionMapUv),b.push(v.thicknessMapUv),b.push(v.combine),b.push(v.fogExp2),b.push(v.sizeAttenuation),b.push(v.morphTargetsCount),b.push(v.morphAttributeCount),b.push(v.numDirLights),b.push(v.numPointLights),b.push(v.numSpotLights),b.push(v.numSpotLightMaps),b.push(v.numHemiLights),b.push(v.numRectAreaLights),b.push(v.numDirLightShadows),b.push(v.numPointLightShadows),b.push(v.numSpotLightShadows),b.push(v.numSpotLightShadowsWithMaps),b.push(v.numLightProbes),b.push(v.shadowMapType),b.push(v.toneMapping),b.push(v.numClippingPlanes),b.push(v.numClipIntersection),b.push(v.depthPacking)}function _(b,v){a.disableAll(),v.isWebGL2&&a.enable(0),v.supportsVertexTextures&&a.enable(1),v.instancing&&a.enable(2),v.instancingColor&&a.enable(3),v.matcap&&a.enable(4),v.envMap&&a.enable(5),v.normalMapObjectSpace&&a.enable(6),v.normalMapTangentSpace&&a.enable(7),v.clearcoat&&a.enable(8),v.iridescence&&a.enable(9),v.alphaTest&&a.enable(10),v.vertexColors&&a.enable(11),v.vertexAlphas&&a.enable(12),v.vertexUv1s&&a.enable(13),v.vertexUv2s&&a.enable(14),v.vertexUv3s&&a.enable(15),v.vertexTangents&&a.enable(16),v.anisotropy&&a.enable(17),v.alphaHash&&a.enable(18),v.batching&&a.enable(19),b.push(a.mask),a.disableAll(),v.fog&&a.enable(0),v.useFog&&a.enable(1),v.flatShading&&a.enable(2),v.logarithmicDepthBuffer&&a.enable(3),v.skinning&&a.enable(4),v.morphTargets&&a.enable(5),v.morphNormals&&a.enable(6),v.morphColors&&a.enable(7),v.premultipliedAlpha&&a.enable(8),v.shadowMapEnabled&&a.enable(9),v.useLegacyLights&&a.enable(10),v.doubleSided&&a.enable(11),v.flipSided&&a.enable(12),v.useDepthPacking&&a.enable(13),v.dithering&&a.enable(14),v.transmission&&a.enable(15),v.sheen&&a.enable(16),v.opaque&&a.enable(17),v.pointsUvs&&a.enable(18),v.decodeVideoTexture&&a.enable(19),b.push(a.mask)}function S(b){let v=g[b.type],L;if(v){let F=ei[v];L=qi.clone(F.uniforms)}else L=b.uniforms;return L}function P(b,v){let L;for(let F=0,X=c.length;F<X;F++){let U=c[F];if(U.cacheKey===v){L=U,++L.usedTimes;break}}return L===void 0&&(L=new gv(n,v,b,r),c.push(L)),L}function C(b){if(--b.usedTimes===0){let v=c.indexOf(b);c[v]=c[c.length-1],c.pop(),b.destroy()}}function w(b){l.remove(b)}function D(){l.dispose()}return{getParameters:m,getProgramCacheKey:p,getUniforms:S,acquireProgram:P,releaseProgram:C,releaseShaderCache:w,programs:c,dispose:D}}function vv(){let n=new WeakMap;function e(r){let o=n.get(r);return o===void 0&&(o={},n.set(r,o)),o}function t(r){n.delete(r)}function i(r,o,a){n.get(r)[o]=a}function s(){n=new WeakMap}return{get:e,remove:t,update:i,dispose:s}}function xv(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.material.id!==e.material.id?n.material.id-e.material.id:n.z!==e.z?n.z-e.z:n.id-e.id}function Nf(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.z!==e.z?e.z-n.z:n.id-e.id}function Of(){let n=[],e=0,t=[],i=[],s=[];function r(){e=0,t.length=0,i.length=0,s.length=0}function o(f,u,d,g,y,m){let p=n[e];return p===void 0?(p={id:f.id,object:f,geometry:u,material:d,groupOrder:g,renderOrder:f.renderOrder,z:y,group:m},n[e]=p):(p.id=f.id,p.object=f,p.geometry=u,p.material=d,p.groupOrder=g,p.renderOrder=f.renderOrder,p.z=y,p.group=m),e++,p}function a(f,u,d,g,y,m){let p=o(f,u,d,g,y,m);d.transmission>0?i.push(p):d.transparent===!0?s.push(p):t.push(p)}function l(f,u,d,g,y,m){let p=o(f,u,d,g,y,m);d.transmission>0?i.unshift(p):d.transparent===!0?s.unshift(p):t.unshift(p)}function c(f,u){t.length>1&&t.sort(f||xv),i.length>1&&i.sort(u||Nf),s.length>1&&s.sort(u||Nf)}function h(){for(let f=e,u=n.length;f<u;f++){let d=n[f];if(d.id===null)break;d.id=null,d.object=null,d.geometry=null,d.material=null,d.group=null}}return{opaque:t,transmissive:i,transparent:s,init:r,push:a,unshift:l,finish:h,sort:c}}function Mv(){let n=new WeakMap;function e(i,s){let r=n.get(i),o;return r===void 0?(o=new Of,n.set(i,[o])):s>=r.length?(o=new Of,r.push(o)):o=r[s],o}function t(){n=new WeakMap}return{get:e,dispose:t}}function bv(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"DirectionalLight":t={direction:new x,color:new ye};break;case"SpotLight":t={position:new x,direction:new x,color:new ye,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":t={position:new x,color:new ye,distance:0,decay:0};break;case"HemisphereLight":t={direction:new x,skyColor:new ye,groundColor:new ye};break;case"RectAreaLight":t={color:new ye,position:new x,halfWidth:new x,halfHeight:new x};break}return n[e.id]=t,t}}}function Ev(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"DirectionalLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new J};break;case"SpotLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new J};break;case"PointLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new J,shadowCameraNear:1,shadowCameraFar:1e3};break}return n[e.id]=t,t}}}var Sv=0;function Tv(n,e){return(e.castShadow?2:0)-(n.castShadow?2:0)+(e.map?1:0)-(n.map?1:0)}function wv(n,e){let t=new bv,i=Ev(),s={version:0,hash:{directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let h=0;h<9;h++)s.probe.push(new x);let r=new x,o=new bt,a=new bt;function l(h,f){let u=0,d=0,g=0;for(let F=0;F<9;F++)s.probe[F].set(0,0,0);let y=0,m=0,p=0,M=0,_=0,S=0,P=0,C=0,w=0,D=0,b=0;h.sort(Tv);let v=f===!0?Math.PI:1;for(let F=0,X=h.length;F<X;F++){let U=h[F],B=U.color,G=U.intensity,te=U.distance,ee=U.shadow&&U.shadow.map?U.shadow.map.texture:null;if(U.isAmbientLight)u+=B.r*G*v,d+=B.g*G*v,g+=B.b*G*v;else if(U.isLightProbe){for(let K=0;K<9;K++)s.probe[K].addScaledVector(U.sh.coefficients[K],G);b++}else if(U.isDirectionalLight){let K=t.get(U);if(K.color.copy(U.color).multiplyScalar(U.intensity*v),U.castShadow){let ae=U.shadow,ce=i.get(U);ce.shadowBias=ae.bias,ce.shadowNormalBias=ae.normalBias,ce.shadowRadius=ae.radius,ce.shadowMapSize=ae.mapSize,s.directionalShadow[y]=ce,s.directionalShadowMap[y]=ee,s.directionalShadowMatrix[y]=U.shadow.matrix,S++}s.directional[y]=K,y++}else if(U.isSpotLight){let K=t.get(U);K.position.setFromMatrixPosition(U.matrixWorld),K.color.copy(B).multiplyScalar(G*v),K.distance=te,K.coneCos=Math.cos(U.angle),K.penumbraCos=Math.cos(U.angle*(1-U.penumbra)),K.decay=U.decay,s.spot[p]=K;let ae=U.shadow;if(U.map&&(s.spotLightMap[w]=U.map,w++,ae.updateMatrices(U),U.castShadow&&D++),s.spotLightMatrix[p]=ae.matrix,U.castShadow){let ce=i.get(U);ce.shadowBias=ae.bias,ce.shadowNormalBias=ae.normalBias,ce.shadowRadius=ae.radius,ce.shadowMapSize=ae.mapSize,s.spotShadow[p]=ce,s.spotShadowMap[p]=ee,C++}p++}else if(U.isRectAreaLight){let K=t.get(U);K.color.copy(B).multiplyScalar(G),K.halfWidth.set(U.width*.5,0,0),K.halfHeight.set(0,U.height*.5,0),s.rectArea[M]=K,M++}else if(U.isPointLight){let K=t.get(U);if(K.color.copy(U.color).multiplyScalar(U.intensity*v),K.distance=U.distance,K.decay=U.decay,U.castShadow){let ae=U.shadow,ce=i.get(U);ce.shadowBias=ae.bias,ce.shadowNormalBias=ae.normalBias,ce.shadowRadius=ae.radius,ce.shadowMapSize=ae.mapSize,ce.shadowCameraNear=ae.camera.near,ce.shadowCameraFar=ae.camera.far,s.pointShadow[m]=ce,s.pointShadowMap[m]=ee,s.pointShadowMatrix[m]=U.shadow.matrix,P++}s.point[m]=K,m++}else if(U.isHemisphereLight){let K=t.get(U);K.skyColor.copy(U.color).multiplyScalar(G*v),K.groundColor.copy(U.groundColor).multiplyScalar(G*v),s.hemi[_]=K,_++}}M>0&&(e.isWebGL2?n.has("OES_texture_float_linear")===!0?(s.rectAreaLTC1=xe.LTC_FLOAT_1,s.rectAreaLTC2=xe.LTC_FLOAT_2):(s.rectAreaLTC1=xe.LTC_HALF_1,s.rectAreaLTC2=xe.LTC_HALF_2):n.has("OES_texture_float_linear")===!0?(s.rectAreaLTC1=xe.LTC_FLOAT_1,s.rectAreaLTC2=xe.LTC_FLOAT_2):n.has("OES_texture_half_float_linear")===!0?(s.rectAreaLTC1=xe.LTC_HALF_1,s.rectAreaLTC2=xe.LTC_HALF_2):console.error("THREE.WebGLRenderer: Unable to use RectAreaLight. Missing WebGL extensions.")),s.ambient[0]=u,s.ambient[1]=d,s.ambient[2]=g;let L=s.hash;(L.directionalLength!==y||L.pointLength!==m||L.spotLength!==p||L.rectAreaLength!==M||L.hemiLength!==_||L.numDirectionalShadows!==S||L.numPointShadows!==P||L.numSpotShadows!==C||L.numSpotMaps!==w||L.numLightProbes!==b)&&(s.directional.length=y,s.spot.length=p,s.rectArea.length=M,s.point.length=m,s.hemi.length=_,s.directionalShadow.length=S,s.directionalShadowMap.length=S,s.pointShadow.length=P,s.pointShadowMap.length=P,s.spotShadow.length=C,s.spotShadowMap.length=C,s.directionalShadowMatrix.length=S,s.pointShadowMatrix.length=P,s.spotLightMatrix.length=C+w-D,s.spotLightMap.length=w,s.numSpotLightShadowsWithMaps=D,s.numLightProbes=b,L.directionalLength=y,L.pointLength=m,L.spotLength=p,L.rectAreaLength=M,L.hemiLength=_,L.numDirectionalShadows=S,L.numPointShadows=P,L.numSpotShadows=C,L.numSpotMaps=w,L.numLightProbes=b,s.version=Sv++)}function c(h,f){let u=0,d=0,g=0,y=0,m=0,p=f.matrixWorldInverse;for(let M=0,_=h.length;M<_;M++){let S=h[M];if(S.isDirectionalLight){let P=s.directional[u];P.direction.setFromMatrixPosition(S.matrixWorld),r.setFromMatrixPosition(S.target.matrixWorld),P.direction.sub(r),P.direction.transformDirection(p),u++}else if(S.isSpotLight){let P=s.spot[g];P.position.setFromMatrixPosition(S.matrixWorld),P.position.applyMatrix4(p),P.direction.setFromMatrixPosition(S.matrixWorld),r.setFromMatrixPosition(S.target.matrixWorld),P.direction.sub(r),P.direction.transformDirection(p),g++}else if(S.isRectAreaLight){let P=s.rectArea[y];P.position.setFromMatrixPosition(S.matrixWorld),P.position.applyMatrix4(p),a.identity(),o.copy(S.matrixWorld),o.premultiply(p),a.extractRotation(o),P.halfWidth.set(S.width*.5,0,0),P.halfHeight.set(0,S.height*.5,0),P.halfWidth.applyMatrix4(a),P.halfHeight.applyMatrix4(a),y++}else if(S.isPointLight){let P=s.point[d];P.position.setFromMatrixPosition(S.matrixWorld),P.position.applyMatrix4(p),d++}else if(S.isHemisphereLight){let P=s.hemi[m];P.direction.setFromMatrixPosition(S.matrixWorld),P.direction.transformDirection(p),m++}}}return{setup:l,setupView:c,state:s}}function Ff(n,e){let t=new wv(n,e),i=[],s=[];function r(){i.length=0,s.length=0}function o(f){i.push(f)}function a(f){s.push(f)}function l(f){t.setup(i,f)}function c(f){t.setupView(i,f)}return{init:r,state:{lightsArray:i,shadowsArray:s,lights:t},setupLights:l,setupLightsView:c,pushLight:o,pushShadow:a}}function Av(n,e){let t=new WeakMap;function i(r,o=0){let a=t.get(r),l;return a===void 0?(l=new Ff(n,e),t.set(r,[l])):o>=a.length?(l=new Ff(n,e),a.push(l)):l=a[o],l}function s(){t=new WeakMap}return{get:i,dispose:s}}var Bc=class extends oi{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=b0,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}},kc=class extends oi{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}},Rv=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,Cv=`uniform sampler2D shadow_pass;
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
}`;function Pv(n,e,t){let i=new $r,s=new J,r=new J,o=new Tt,a=new Bc({depthPacking:E0}),l=new kc,c={},h=t.maxTextureSize,f={[si]:Ht,[Ht]:si,[mt]:mt},u=new kt({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new J},radius:{value:4}},vertexShader:Rv,fragmentShader:Cv}),d=u.clone();d.defines.HORIZONTAL_PASS=1;let g=new Et;g.setAttribute("position",new sn(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let y=new tt(g,u),m=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=jf;let p=this.type;this.render=function(C,w,D){if(m.enabled===!1||m.autoUpdate===!1&&m.needsUpdate===!1||C.length===0)return;let b=n.getRenderTarget(),v=n.getActiveCubeFace(),L=n.getActiveMipmapLevel(),F=n.state;F.setBlending(ni),F.buffers.color.setClear(1,1,1,1),F.buffers.depth.setTest(!0),F.setScissorTest(!1);let X=p!==xi&&this.type===xi,U=p===xi&&this.type!==xi;for(let B=0,G=C.length;B<G;B++){let te=C[B],ee=te.shadow;if(ee===void 0){console.warn("THREE.WebGLShadowMap:",te,"has no shadow.");continue}if(ee.autoUpdate===!1&&ee.needsUpdate===!1)continue;s.copy(ee.mapSize);let K=ee.getFrameExtents();if(s.multiply(K),r.copy(ee.mapSize),(s.x>h||s.y>h)&&(s.x>h&&(r.x=Math.floor(h/K.x),s.x=r.x*K.x,ee.mapSize.x=r.x),s.y>h&&(r.y=Math.floor(h/K.y),s.y=r.y*K.y,ee.mapSize.y=r.y)),ee.map===null||X===!0||U===!0){let ce=this.type!==xi?{minFilter:mn,magFilter:mn}:{};ee.map!==null&&ee.map.dispose(),ee.map=new Kt(s.x,s.y,ce),ee.map.texture.name=te.name+".shadowMap",ee.camera.updateProjectionMatrix()}n.setRenderTarget(ee.map),n.clear();let ae=ee.getViewportCount();for(let ce=0;ce<ae;ce++){let Ee=ee.getViewport(ce);o.set(r.x*Ee.x,r.y*Ee.y,r.x*Ee.z,r.y*Ee.w),F.viewport(o),ee.updateMatrices(te,ce),i=ee.getFrustum(),S(w,D,ee.camera,te,this.type)}ee.isPointLightShadow!==!0&&this.type===xi&&M(ee,D),ee.needsUpdate=!1}p=this.type,m.needsUpdate=!1,n.setRenderTarget(b,v,L)};function M(C,w){let D=e.update(y);u.defines.VSM_SAMPLES!==C.blurSamples&&(u.defines.VSM_SAMPLES=C.blurSamples,d.defines.VSM_SAMPLES=C.blurSamples,u.needsUpdate=!0,d.needsUpdate=!0),C.mapPass===null&&(C.mapPass=new Kt(s.x,s.y)),u.uniforms.shadow_pass.value=C.map.texture,u.uniforms.resolution.value=C.mapSize,u.uniforms.radius.value=C.radius,n.setRenderTarget(C.mapPass),n.clear(),n.renderBufferDirect(w,null,D,u,y,null),d.uniforms.shadow_pass.value=C.mapPass.texture,d.uniforms.resolution.value=C.mapSize,d.uniforms.radius.value=C.radius,n.setRenderTarget(C.map),n.clear(),n.renderBufferDirect(w,null,D,d,y,null)}function _(C,w,D,b){let v=null,L=D.isPointLight===!0?C.customDistanceMaterial:C.customDepthMaterial;if(L!==void 0)v=L;else if(v=D.isPointLight===!0?l:a,n.localClippingEnabled&&w.clipShadows===!0&&Array.isArray(w.clippingPlanes)&&w.clippingPlanes.length!==0||w.displacementMap&&w.displacementScale!==0||w.alphaMap&&w.alphaTest>0||w.map&&w.alphaTest>0){let F=v.uuid,X=w.uuid,U=c[F];U===void 0&&(U={},c[F]=U);let B=U[X];B===void 0&&(B=v.clone(),U[X]=B,w.addEventListener("dispose",P)),v=B}if(v.visible=w.visible,v.wireframe=w.wireframe,b===xi?v.side=w.shadowSide!==null?w.shadowSide:w.side:v.side=w.shadowSide!==null?w.shadowSide:f[w.side],v.alphaMap=w.alphaMap,v.alphaTest=w.alphaTest,v.map=w.map,v.clipShadows=w.clipShadows,v.clippingPlanes=w.clippingPlanes,v.clipIntersection=w.clipIntersection,v.displacementMap=w.displacementMap,v.displacementScale=w.displacementScale,v.displacementBias=w.displacementBias,v.wireframeLinewidth=w.wireframeLinewidth,v.linewidth=w.linewidth,D.isPointLight===!0&&v.isMeshDistanceMaterial===!0){let F=n.properties.get(v);F.light=D}return v}function S(C,w,D,b,v){if(C.visible===!1)return;if(C.layers.test(w.layers)&&(C.isMesh||C.isLine||C.isPoints)&&(C.castShadow||C.receiveShadow&&v===xi)&&(!C.frustumCulled||i.intersectsObject(C))){C.modelViewMatrix.multiplyMatrices(D.matrixWorldInverse,C.matrixWorld);let X=e.update(C),U=C.material;if(Array.isArray(U)){let B=X.groups;for(let G=0,te=B.length;G<te;G++){let ee=B[G],K=U[ee.materialIndex];if(K&&K.visible){let ae=_(C,K,b,v);C.onBeforeShadow(n,C,w,D,X,ae,ee),n.renderBufferDirect(D,null,X,ae,C,ee),C.onAfterShadow(n,C,w,D,X,ae,ee)}}}else if(U.visible){let B=_(C,U,b,v);C.onBeforeShadow(n,C,w,D,X,B,null),n.renderBufferDirect(D,null,X,B,C,null),C.onAfterShadow(n,C,w,D,X,B,null)}}let F=C.children;for(let X=0,U=F.length;X<U;X++)S(F[X],w,D,b,v)}function P(C){C.target.removeEventListener("dispose",P);for(let D in c){let b=c[D],v=C.target.uuid;v in b&&(b[v].dispose(),delete b[v])}}}function Iv(n,e,t){let i=t.isWebGL2;function s(){let O=!1,me=new Tt,ge=null,Be=new Tt(0,0,0,0);return{setMask:function(Oe){ge!==Oe&&!O&&(n.colorMask(Oe,Oe,Oe,Oe),ge=Oe)},setLocked:function(Oe){O=Oe},setClear:function(Oe,ft,pt,Yt,un){un===!0&&(Oe*=Yt,ft*=Yt,pt*=Yt),me.set(Oe,ft,pt,Yt),Be.equals(me)===!1&&(n.clearColor(Oe,ft,pt,Yt),Be.copy(me))},reset:function(){O=!1,ge=null,Be.set(-1,0,0,0)}}}function r(){let O=!1,me=null,ge=null,Be=null;return{setTest:function(Oe){Oe?Ge(n.DEPTH_TEST):Ie(n.DEPTH_TEST)},setMask:function(Oe){me!==Oe&&!O&&(n.depthMask(Oe),me=Oe)},setFunc:function(Oe){if(ge!==Oe){switch(Oe){case i0:n.depthFunc(n.NEVER);break;case s0:n.depthFunc(n.ALWAYS);break;case r0:n.depthFunc(n.LESS);break;case da:n.depthFunc(n.LEQUAL);break;case o0:n.depthFunc(n.EQUAL);break;case a0:n.depthFunc(n.GEQUAL);break;case l0:n.depthFunc(n.GREATER);break;case c0:n.depthFunc(n.NOTEQUAL);break;default:n.depthFunc(n.LEQUAL)}ge=Oe}},setLocked:function(Oe){O=Oe},setClear:function(Oe){Be!==Oe&&(n.clearDepth(Oe),Be=Oe)},reset:function(){O=!1,me=null,ge=null,Be=null}}}function o(){let O=!1,me=null,ge=null,Be=null,Oe=null,ft=null,pt=null,Yt=null,un=null;return{setTest:function(Mt){O||(Mt?Ge(n.STENCIL_TEST):Ie(n.STENCIL_TEST))},setMask:function(Mt){me!==Mt&&!O&&(n.stencilMask(Mt),me=Mt)},setFunc:function(Mt,fn,Qn){(ge!==Mt||Be!==fn||Oe!==Qn)&&(n.stencilFunc(Mt,fn,Qn),ge=Mt,Be=fn,Oe=Qn)},setOp:function(Mt,fn,Qn){(ft!==Mt||pt!==fn||Yt!==Qn)&&(n.stencilOp(Mt,fn,Qn),ft=Mt,pt=fn,Yt=Qn)},setLocked:function(Mt){O=Mt},setClear:function(Mt){un!==Mt&&(n.clearStencil(Mt),un=Mt)},reset:function(){O=!1,me=null,ge=null,Be=null,Oe=null,ft=null,pt=null,Yt=null,un=null}}}let a=new s,l=new r,c=new o,h=new WeakMap,f=new WeakMap,u={},d={},g=new WeakMap,y=[],m=null,p=!1,M=null,_=null,S=null,P=null,C=null,w=null,D=null,b=new ye(0,0,0),v=0,L=!1,F=null,X=null,U=null,B=null,G=null,te=n.getParameter(n.MAX_COMBINED_TEXTURE_IMAGE_UNITS),ee=!1,K=0,ae=n.getParameter(n.VERSION);ae.indexOf("WebGL")!==-1?(K=parseFloat(/^WebGL (\d)/.exec(ae)[1]),ee=K>=1):ae.indexOf("OpenGL ES")!==-1&&(K=parseFloat(/^OpenGL ES (\d)/.exec(ae)[1]),ee=K>=2);let ce=null,Ee={},Z=n.getParameter(n.SCISSOR_BOX),le=n.getParameter(n.VIEWPORT),Se=new Tt().fromArray(Z),Le=new Tt().fromArray(le);function Re(O,me,ge,Be){let Oe=new Uint8Array(4),ft=n.createTexture();n.bindTexture(O,ft),n.texParameteri(O,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(O,n.TEXTURE_MAG_FILTER,n.NEAREST);for(let pt=0;pt<ge;pt++)i&&(O===n.TEXTURE_3D||O===n.TEXTURE_2D_ARRAY)?n.texImage3D(me,0,n.RGBA,1,1,Be,0,n.RGBA,n.UNSIGNED_BYTE,Oe):n.texImage2D(me+pt,0,n.RGBA,1,1,0,n.RGBA,n.UNSIGNED_BYTE,Oe);return ft}let ke={};ke[n.TEXTURE_2D]=Re(n.TEXTURE_2D,n.TEXTURE_2D,1),ke[n.TEXTURE_CUBE_MAP]=Re(n.TEXTURE_CUBE_MAP,n.TEXTURE_CUBE_MAP_POSITIVE_X,6),i&&(ke[n.TEXTURE_2D_ARRAY]=Re(n.TEXTURE_2D_ARRAY,n.TEXTURE_2D_ARRAY,1,1),ke[n.TEXTURE_3D]=Re(n.TEXTURE_3D,n.TEXTURE_3D,1,1)),a.setClear(0,0,0,1),l.setClear(1),c.setClear(0),Ge(n.DEPTH_TEST),l.setFunc(da),Te(!1),T(yu),Ge(n.CULL_FACE),Q(ni);function Ge(O){u[O]!==!0&&(n.enable(O),u[O]=!0)}function Ie(O){u[O]!==!1&&(n.disable(O),u[O]=!1)}function We(O,me){return d[O]!==me?(n.bindFramebuffer(O,me),d[O]=me,i&&(O===n.DRAW_FRAMEBUFFER&&(d[n.FRAMEBUFFER]=me),O===n.FRAMEBUFFER&&(d[n.DRAW_FRAMEBUFFER]=me)),!0):!1}function N(O,me){let ge=y,Be=!1;if(O)if(ge=g.get(me),ge===void 0&&(ge=[],g.set(me,ge)),O.isWebGLMultipleRenderTargets){let Oe=O.texture;if(ge.length!==Oe.length||ge[0]!==n.COLOR_ATTACHMENT0){for(let ft=0,pt=Oe.length;ft<pt;ft++)ge[ft]=n.COLOR_ATTACHMENT0+ft;ge.length=Oe.length,Be=!0}}else ge[0]!==n.COLOR_ATTACHMENT0&&(ge[0]=n.COLOR_ATTACHMENT0,Be=!0);else ge[0]!==n.BACK&&(ge[0]=n.BACK,Be=!0);Be&&(t.isWebGL2?n.drawBuffers(ge):e.get("WEBGL_draw_buffers").drawBuffersWEBGL(ge))}function pe(O){return m!==O?(n.useProgram(O),m=O,!0):!1}let j={[ls]:n.FUNC_ADD,[Vp]:n.FUNC_SUBTRACT,[Gp]:n.FUNC_REVERSE_SUBTRACT};if(i)j[xu]=n.MIN,j[Mu]=n.MAX;else{let O=e.get("EXT_blend_minmax");O!==null&&(j[xu]=O.MIN_EXT,j[Mu]=O.MAX_EXT)}let fe={[Wp]:n.ZERO,[Xp]:n.ONE,[qp]:n.SRC_COLOR,[Mc]:n.SRC_ALPHA,[jp]:n.SRC_ALPHA_SATURATE,[$p]:n.DST_COLOR,[Zp]:n.DST_ALPHA,[Yp]:n.ONE_MINUS_SRC_COLOR,[bc]:n.ONE_MINUS_SRC_ALPHA,[Kp]:n.ONE_MINUS_DST_COLOR,[Jp]:n.ONE_MINUS_DST_ALPHA,[Qp]:n.CONSTANT_COLOR,[e0]:n.ONE_MINUS_CONSTANT_COLOR,[t0]:n.CONSTANT_ALPHA,[n0]:n.ONE_MINUS_CONSTANT_ALPHA};function Q(O,me,ge,Be,Oe,ft,pt,Yt,un,Mt){if(O===ni){p===!0&&(Ie(n.BLEND),p=!1);return}if(p===!1&&(Ge(n.BLEND),p=!0),O!==Hp){if(O!==M||Mt!==L){if((_!==ls||C!==ls)&&(n.blendEquation(n.FUNC_ADD),_=ls,C=ls),Mt)switch(O){case ki:n.blendFuncSeparate(n.ONE,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case bi:n.blendFunc(n.ONE,n.ONE);break;case _u:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case vu:n.blendFuncSeparate(n.ZERO,n.SRC_COLOR,n.ZERO,n.SRC_ALPHA);break;default:console.error("THREE.WebGLState: Invalid blending: ",O);break}else switch(O){case ki:n.blendFuncSeparate(n.SRC_ALPHA,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case bi:n.blendFunc(n.SRC_ALPHA,n.ONE);break;case _u:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case vu:n.blendFunc(n.ZERO,n.SRC_COLOR);break;default:console.error("THREE.WebGLState: Invalid blending: ",O);break}S=null,P=null,w=null,D=null,b.set(0,0,0),v=0,M=O,L=Mt}return}Oe=Oe||me,ft=ft||ge,pt=pt||Be,(me!==_||Oe!==C)&&(n.blendEquationSeparate(j[me],j[Oe]),_=me,C=Oe),(ge!==S||Be!==P||ft!==w||pt!==D)&&(n.blendFuncSeparate(fe[ge],fe[Be],fe[ft],fe[pt]),S=ge,P=Be,w=ft,D=pt),(Yt.equals(b)===!1||un!==v)&&(n.blendColor(Yt.r,Yt.g,Yt.b,un),b.copy(Yt),v=un),M=O,L=!1}function De(O,me){O.side===mt?Ie(n.CULL_FACE):Ge(n.CULL_FACE);let ge=O.side===Ht;me&&(ge=!ge),Te(ge),O.blending===ki&&O.transparent===!1?Q(ni):Q(O.blending,O.blendEquation,O.blendSrc,O.blendDst,O.blendEquationAlpha,O.blendSrcAlpha,O.blendDstAlpha,O.blendColor,O.blendAlpha,O.premultipliedAlpha),l.setFunc(O.depthFunc),l.setTest(O.depthTest),l.setMask(O.depthWrite),a.setMask(O.colorWrite);let Be=O.stencilWrite;c.setTest(Be),Be&&(c.setMask(O.stencilWriteMask),c.setFunc(O.stencilFunc,O.stencilRef,O.stencilFuncMask),c.setOp(O.stencilFail,O.stencilZFail,O.stencilZPass)),H(O.polygonOffset,O.polygonOffsetFactor,O.polygonOffsetUnits),O.alphaToCoverage===!0?Ge(n.SAMPLE_ALPHA_TO_COVERAGE):Ie(n.SAMPLE_ALPHA_TO_COVERAGE)}function Te(O){F!==O&&(O?n.frontFace(n.CW):n.frontFace(n.CCW),F=O)}function T(O){O!==Bp?(Ge(n.CULL_FACE),O!==X&&(O===yu?n.cullFace(n.BACK):O===kp?n.cullFace(n.FRONT):n.cullFace(n.FRONT_AND_BACK))):Ie(n.CULL_FACE),X=O}function E(O){O!==U&&(ee&&n.lineWidth(O),U=O)}function H(O,me,ge){O?(Ge(n.POLYGON_OFFSET_FILL),(B!==me||G!==ge)&&(n.polygonOffset(me,ge),B=me,G=ge)):Ie(n.POLYGON_OFFSET_FILL)}function he(O){O?Ge(n.SCISSOR_TEST):Ie(n.SCISSOR_TEST)}function se(O){O===void 0&&(O=n.TEXTURE0+te-1),ce!==O&&(n.activeTexture(O),ce=O)}function ne(O,me,ge){ge===void 0&&(ce===null?ge=n.TEXTURE0+te-1:ge=ce);let Be=Ee[ge];Be===void 0&&(Be={type:void 0,texture:void 0},Ee[ge]=Be),(Be.type!==O||Be.texture!==me)&&(ce!==ge&&(n.activeTexture(ge),ce=ge),n.bindTexture(O,me||ke[O]),Be.type=O,Be.texture=me)}function Pe(){let O=Ee[ce];O!==void 0&&O.type!==void 0&&(n.bindTexture(O.type,null),O.type=void 0,O.texture=void 0)}function be(){try{n.compressedTexImage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function we(){try{n.compressedTexImage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function ze(){try{n.texSubImage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function qe(){try{n.texSubImage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function re(){try{n.compressedTexSubImage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function it(){try{n.compressedTexSubImage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function I(){try{n.texStorage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function oe(){try{n.texStorage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function ve(){try{n.texImage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function de(){try{n.texImage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function Ue(O){Se.equals(O)===!1&&(n.scissor(O.x,O.y,O.z,O.w),Se.copy(O))}function st(O){Le.equals(O)===!1&&(n.viewport(O.x,O.y,O.z,O.w),Le.copy(O))}function ct(O,me){let ge=f.get(me);ge===void 0&&(ge=new WeakMap,f.set(me,ge));let Be=ge.get(O);Be===void 0&&(Be=n.getUniformBlockIndex(me,O.name),ge.set(O,Be))}function Qe(O,me){let Be=f.get(me).get(O);h.get(me)!==Be&&(n.uniformBlockBinding(me,Be,O.__bindingPointIndex),h.set(me,Be))}function _e(){n.disable(n.BLEND),n.disable(n.CULL_FACE),n.disable(n.DEPTH_TEST),n.disable(n.POLYGON_OFFSET_FILL),n.disable(n.SCISSOR_TEST),n.disable(n.STENCIL_TEST),n.disable(n.SAMPLE_ALPHA_TO_COVERAGE),n.blendEquation(n.FUNC_ADD),n.blendFunc(n.ONE,n.ZERO),n.blendFuncSeparate(n.ONE,n.ZERO,n.ONE,n.ZERO),n.blendColor(0,0,0,0),n.colorMask(!0,!0,!0,!0),n.clearColor(0,0,0,0),n.depthMask(!0),n.depthFunc(n.LESS),n.clearDepth(1),n.stencilMask(4294967295),n.stencilFunc(n.ALWAYS,0,4294967295),n.stencilOp(n.KEEP,n.KEEP,n.KEEP),n.clearStencil(0),n.cullFace(n.BACK),n.frontFace(n.CCW),n.polygonOffset(0,0),n.activeTexture(n.TEXTURE0),n.bindFramebuffer(n.FRAMEBUFFER,null),i===!0&&(n.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),n.bindFramebuffer(n.READ_FRAMEBUFFER,null)),n.useProgram(null),n.lineWidth(1),n.scissor(0,0,n.canvas.width,n.canvas.height),n.viewport(0,0,n.canvas.width,n.canvas.height),u={},ce=null,Ee={},d={},g=new WeakMap,y=[],m=null,p=!1,M=null,_=null,S=null,P=null,C=null,w=null,D=null,b=new ye(0,0,0),v=0,L=!1,F=null,X=null,U=null,B=null,G=null,Se.set(0,0,n.canvas.width,n.canvas.height),Le.set(0,0,n.canvas.width,n.canvas.height),a.reset(),l.reset(),c.reset()}return{buffers:{color:a,depth:l,stencil:c},enable:Ge,disable:Ie,bindFramebuffer:We,drawBuffers:N,useProgram:pe,setBlending:Q,setMaterial:De,setFlipSided:Te,setCullFace:T,setLineWidth:E,setPolygonOffset:H,setScissorTest:he,activeTexture:se,bindTexture:ne,unbindTexture:Pe,compressedTexImage2D:be,compressedTexImage3D:we,texImage2D:ve,texImage3D:de,updateUBOMapping:ct,uniformBlockBinding:Qe,texStorage2D:I,texStorage3D:oe,texSubImage2D:ze,texSubImage3D:qe,compressedTexSubImage2D:re,compressedTexSubImage3D:it,scissor:Ue,viewport:st,reset:_e}}function Lv(n,e,t,i,s,r,o){let a=s.isWebGL2,l=e.has("WEBGL_multisampled_render_to_texture")?e.get("WEBGL_multisampled_render_to_texture"):null,c=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),h=new WeakMap,f,u=new WeakMap,d=!1;try{d=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function g(T,E){return d?new OffscreenCanvas(T,E):Ma("canvas")}function y(T,E,H,he){let se=1;if((T.width>he||T.height>he)&&(se=he/Math.max(T.width,T.height)),se<1||E===!0)if(typeof HTMLImageElement<"u"&&T instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&T instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&T instanceof ImageBitmap){let ne=E?xa:Math.floor,Pe=ne(se*T.width),be=ne(se*T.height);f===void 0&&(f=g(Pe,be));let we=H?g(Pe,be):f;return we.width=Pe,we.height=be,we.getContext("2d").drawImage(T,0,0,Pe,be),console.warn("THREE.WebGLRenderer: Texture has been resized from ("+T.width+"x"+T.height+") to ("+Pe+"x"+be+")."),we}else return"data"in T&&console.warn("THREE.WebGLRenderer: Image in DataTexture is too big ("+T.width+"x"+T.height+")."),T;return T}function m(T){return Rc(T.width)&&Rc(T.height)}function p(T){return a?!1:T.wrapS!==Yn||T.wrapT!==Yn||T.minFilter!==mn&&T.minFilter!==On}function M(T,E){return T.generateMipmaps&&E&&T.minFilter!==mn&&T.minFilter!==On}function _(T){n.generateMipmap(T)}function S(T,E,H,he,se=!1){if(a===!1)return E;if(T!==null){if(n[T]!==void 0)return n[T];console.warn("THREE.WebGLRenderer: Attempt to use non-existing WebGL internal format '"+T+"'")}let ne=E;if(E===n.RED&&(H===n.FLOAT&&(ne=n.R32F),H===n.HALF_FLOAT&&(ne=n.R16F),H===n.UNSIGNED_BYTE&&(ne=n.R8)),E===n.RED_INTEGER&&(H===n.UNSIGNED_BYTE&&(ne=n.R8UI),H===n.UNSIGNED_SHORT&&(ne=n.R16UI),H===n.UNSIGNED_INT&&(ne=n.R32UI),H===n.BYTE&&(ne=n.R8I),H===n.SHORT&&(ne=n.R16I),H===n.INT&&(ne=n.R32I)),E===n.RG&&(H===n.FLOAT&&(ne=n.RG32F),H===n.HALF_FLOAT&&(ne=n.RG16F),H===n.UNSIGNED_BYTE&&(ne=n.RG8)),E===n.RGBA){let Pe=se?ga:gt.getTransfer(he);H===n.FLOAT&&(ne=n.RGBA32F),H===n.HALF_FLOAT&&(ne=n.RGBA16F),H===n.UNSIGNED_BYTE&&(ne=Pe===xt?n.SRGB8_ALPHA8:n.RGBA8),H===n.UNSIGNED_SHORT_4_4_4_4&&(ne=n.RGBA4),H===n.UNSIGNED_SHORT_5_5_5_1&&(ne=n.RGB5_A1)}return(ne===n.R16F||ne===n.R32F||ne===n.RG16F||ne===n.RG32F||ne===n.RGBA16F||ne===n.RGBA32F)&&e.get("EXT_color_buffer_float"),ne}function P(T,E,H){return M(T,H)===!0||T.isFramebufferTexture&&T.minFilter!==mn&&T.minFilter!==On?Math.log2(Math.max(E.width,E.height))+1:T.mipmaps!==void 0&&T.mipmaps.length>0?T.mipmaps.length:T.isCompressedTexture&&Array.isArray(T.image)?E.mipmaps.length:1}function C(T){return T===mn||T===bu||T===Bl?n.NEAREST:n.LINEAR}function w(T){let E=T.target;E.removeEventListener("dispose",w),b(E),E.isVideoTexture&&h.delete(E)}function D(T){let E=T.target;E.removeEventListener("dispose",D),L(E)}function b(T){let E=i.get(T);if(E.__webglInit===void 0)return;let H=T.source,he=u.get(H);if(he){let se=he[E.__cacheKey];se.usedTimes--,se.usedTimes===0&&v(T),Object.keys(he).length===0&&u.delete(H)}i.remove(T)}function v(T){let E=i.get(T);n.deleteTexture(E.__webglTexture);let H=T.source,he=u.get(H);delete he[E.__cacheKey],o.memory.textures--}function L(T){let E=T.texture,H=i.get(T),he=i.get(E);if(he.__webglTexture!==void 0&&(n.deleteTexture(he.__webglTexture),o.memory.textures--),T.depthTexture&&T.depthTexture.dispose(),T.isWebGLCubeRenderTarget)for(let se=0;se<6;se++){if(Array.isArray(H.__webglFramebuffer[se]))for(let ne=0;ne<H.__webglFramebuffer[se].length;ne++)n.deleteFramebuffer(H.__webglFramebuffer[se][ne]);else n.deleteFramebuffer(H.__webglFramebuffer[se]);H.__webglDepthbuffer&&n.deleteRenderbuffer(H.__webglDepthbuffer[se])}else{if(Array.isArray(H.__webglFramebuffer))for(let se=0;se<H.__webglFramebuffer.length;se++)n.deleteFramebuffer(H.__webglFramebuffer[se]);else n.deleteFramebuffer(H.__webglFramebuffer);if(H.__webglDepthbuffer&&n.deleteRenderbuffer(H.__webglDepthbuffer),H.__webglMultisampledFramebuffer&&n.deleteFramebuffer(H.__webglMultisampledFramebuffer),H.__webglColorRenderbuffer)for(let se=0;se<H.__webglColorRenderbuffer.length;se++)H.__webglColorRenderbuffer[se]&&n.deleteRenderbuffer(H.__webglColorRenderbuffer[se]);H.__webglDepthRenderbuffer&&n.deleteRenderbuffer(H.__webglDepthRenderbuffer)}if(T.isWebGLMultipleRenderTargets)for(let se=0,ne=E.length;se<ne;se++){let Pe=i.get(E[se]);Pe.__webglTexture&&(n.deleteTexture(Pe.__webglTexture),o.memory.textures--),i.remove(E[se])}i.remove(E),i.remove(T)}let F=0;function X(){F=0}function U(){let T=F;return T>=s.maxTextures&&console.warn("THREE.WebGLTextures: Trying to use "+T+" texture units while this GPU supports only "+s.maxTextures),F+=1,T}function B(T){let E=[];return E.push(T.wrapS),E.push(T.wrapT),E.push(T.wrapR||0),E.push(T.magFilter),E.push(T.minFilter),E.push(T.anisotropy),E.push(T.internalFormat),E.push(T.format),E.push(T.type),E.push(T.generateMipmaps),E.push(T.premultiplyAlpha),E.push(T.flipY),E.push(T.unpackAlignment),E.push(T.colorSpace),E.join()}function G(T,E){let H=i.get(T);if(T.isVideoTexture&&De(T),T.isRenderTargetTexture===!1&&T.version>0&&H.__version!==T.version){let he=T.image;if(he===null)console.warn("THREE.WebGLRenderer: Texture marked for update but no image data found.");else if(he.complete===!1)console.warn("THREE.WebGLRenderer: Texture marked for update but image is incomplete");else{Se(H,T,E);return}}t.bindTexture(n.TEXTURE_2D,H.__webglTexture,n.TEXTURE0+E)}function te(T,E){let H=i.get(T);if(T.version>0&&H.__version!==T.version){Se(H,T,E);return}t.bindTexture(n.TEXTURE_2D_ARRAY,H.__webglTexture,n.TEXTURE0+E)}function ee(T,E){let H=i.get(T);if(T.version>0&&H.__version!==T.version){Se(H,T,E);return}t.bindTexture(n.TEXTURE_3D,H.__webglTexture,n.TEXTURE0+E)}function K(T,E){let H=i.get(T);if(T.version>0&&H.__version!==T.version){Le(H,T,E);return}t.bindTexture(n.TEXTURE_CUBE_MAP,H.__webglTexture,n.TEXTURE0+E)}let ae={[qr]:n.REPEAT,[Yn]:n.CLAMP_TO_EDGE,[Tc]:n.MIRRORED_REPEAT},ce={[mn]:n.NEAREST,[bu]:n.NEAREST_MIPMAP_NEAREST,[Bl]:n.NEAREST_MIPMAP_LINEAR,[On]:n.LINEAR,[d0]:n.LINEAR_MIPMAP_NEAREST,[Yr]:n.LINEAR_MIPMAP_LINEAR},Ee={[T0]:n.NEVER,[I0]:n.ALWAYS,[w0]:n.LESS,[hd]:n.LEQUAL,[A0]:n.EQUAL,[P0]:n.GEQUAL,[R0]:n.GREATER,[C0]:n.NOTEQUAL};function Z(T,E,H){if(H?(n.texParameteri(T,n.TEXTURE_WRAP_S,ae[E.wrapS]),n.texParameteri(T,n.TEXTURE_WRAP_T,ae[E.wrapT]),(T===n.TEXTURE_3D||T===n.TEXTURE_2D_ARRAY)&&n.texParameteri(T,n.TEXTURE_WRAP_R,ae[E.wrapR]),n.texParameteri(T,n.TEXTURE_MAG_FILTER,ce[E.magFilter]),n.texParameteri(T,n.TEXTURE_MIN_FILTER,ce[E.minFilter])):(n.texParameteri(T,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(T,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE),(T===n.TEXTURE_3D||T===n.TEXTURE_2D_ARRAY)&&n.texParameteri(T,n.TEXTURE_WRAP_R,n.CLAMP_TO_EDGE),(E.wrapS!==Yn||E.wrapT!==Yn)&&console.warn("THREE.WebGLRenderer: Texture is not power of two. Texture.wrapS and Texture.wrapT should be set to THREE.ClampToEdgeWrapping."),n.texParameteri(T,n.TEXTURE_MAG_FILTER,C(E.magFilter)),n.texParameteri(T,n.TEXTURE_MIN_FILTER,C(E.minFilter)),E.minFilter!==mn&&E.minFilter!==On&&console.warn("THREE.WebGLRenderer: Texture is not power of two. Texture.minFilter should be set to THREE.NearestFilter or THREE.LinearFilter.")),E.compareFunction&&(n.texParameteri(T,n.TEXTURE_COMPARE_MODE,n.COMPARE_REF_TO_TEXTURE),n.texParameteri(T,n.TEXTURE_COMPARE_FUNC,Ee[E.compareFunction])),e.has("EXT_texture_filter_anisotropic")===!0){let he=e.get("EXT_texture_filter_anisotropic");if(E.magFilter===mn||E.minFilter!==Bl&&E.minFilter!==Yr||E.type===zi&&e.has("OES_texture_float_linear")===!1||a===!1&&E.type===Cn&&e.has("OES_texture_half_float_linear")===!1)return;(E.anisotropy>1||i.get(E).__currentAnisotropy)&&(n.texParameterf(T,he.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(E.anisotropy,s.getMaxAnisotropy())),i.get(E).__currentAnisotropy=E.anisotropy)}}function le(T,E){let H=!1;T.__webglInit===void 0&&(T.__webglInit=!0,E.addEventListener("dispose",w));let he=E.source,se=u.get(he);se===void 0&&(se={},u.set(he,se));let ne=B(E);if(ne!==T.__cacheKey){se[ne]===void 0&&(se[ne]={texture:n.createTexture(),usedTimes:0},o.memory.textures++,H=!0),se[ne].usedTimes++;let Pe=se[T.__cacheKey];Pe!==void 0&&(se[T.__cacheKey].usedTimes--,Pe.usedTimes===0&&v(E)),T.__cacheKey=ne,T.__webglTexture=se[ne].texture}return H}function Se(T,E,H){let he=n.TEXTURE_2D;(E.isDataArrayTexture||E.isCompressedArrayTexture)&&(he=n.TEXTURE_2D_ARRAY),E.isData3DTexture&&(he=n.TEXTURE_3D);let se=le(T,E),ne=E.source;t.bindTexture(he,T.__webglTexture,n.TEXTURE0+H);let Pe=i.get(ne);if(ne.version!==Pe.__version||se===!0){t.activeTexture(n.TEXTURE0+H);let be=gt.getPrimaries(gt.workingColorSpace),we=E.colorSpace===vn?null:gt.getPrimaries(E.colorSpace),ze=E.colorSpace===vn||be===we?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,E.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,E.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,E.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,ze);let qe=p(E)&&m(E.image)===!1,re=y(E.image,qe,!1,s.maxTextureSize);re=Te(E,re);let it=m(re)||a,I=r.convert(E.format,E.colorSpace),oe=r.convert(E.type),ve=S(E.internalFormat,I,oe,E.colorSpace,E.isVideoTexture);Z(he,E,it);let de,Ue=E.mipmaps,st=a&&E.isVideoTexture!==!0&&ve!==ad,ct=Pe.__version===void 0||se===!0,Qe=P(E,re,it);if(E.isDepthTexture)ve=n.DEPTH_COMPONENT,a?E.type===zi?ve=n.DEPTH_COMPONENT32F:E.type===Fi?ve=n.DEPTH_COMPONENT24:E.type===us?ve=n.DEPTH24_STENCIL8:ve=n.DEPTH_COMPONENT16:E.type===zi&&console.error("WebGLRenderer: Floating point depth texture requires WebGL2."),E.format===fs&&ve===n.DEPTH_COMPONENT&&E.type!==yh&&E.type!==Fi&&(console.warn("THREE.WebGLRenderer: Use UnsignedShortType or UnsignedIntType for DepthFormat DepthTexture."),E.type=Fi,oe=r.convert(E.type)),E.format===rr&&ve===n.DEPTH_COMPONENT&&(ve=n.DEPTH_STENCIL,E.type!==us&&(console.warn("THREE.WebGLRenderer: Use UnsignedInt248Type for DepthStencilFormat DepthTexture."),E.type=us,oe=r.convert(E.type))),ct&&(st?t.texStorage2D(n.TEXTURE_2D,1,ve,re.width,re.height):t.texImage2D(n.TEXTURE_2D,0,ve,re.width,re.height,0,I,oe,null));else if(E.isDataTexture)if(Ue.length>0&&it){st&&ct&&t.texStorage2D(n.TEXTURE_2D,Qe,ve,Ue[0].width,Ue[0].height);for(let _e=0,O=Ue.length;_e<O;_e++)de=Ue[_e],st?t.texSubImage2D(n.TEXTURE_2D,_e,0,0,de.width,de.height,I,oe,de.data):t.texImage2D(n.TEXTURE_2D,_e,ve,de.width,de.height,0,I,oe,de.data);E.generateMipmaps=!1}else st?(ct&&t.texStorage2D(n.TEXTURE_2D,Qe,ve,re.width,re.height),t.texSubImage2D(n.TEXTURE_2D,0,0,0,re.width,re.height,I,oe,re.data)):t.texImage2D(n.TEXTURE_2D,0,ve,re.width,re.height,0,I,oe,re.data);else if(E.isCompressedTexture)if(E.isCompressedArrayTexture){st&&ct&&t.texStorage3D(n.TEXTURE_2D_ARRAY,Qe,ve,Ue[0].width,Ue[0].height,re.depth);for(let _e=0,O=Ue.length;_e<O;_e++)de=Ue[_e],E.format!==Zn?I!==null?st?t.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,_e,0,0,0,de.width,de.height,re.depth,I,de.data,0,0):t.compressedTexImage3D(n.TEXTURE_2D_ARRAY,_e,ve,de.width,de.height,re.depth,0,de.data,0,0):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):st?t.texSubImage3D(n.TEXTURE_2D_ARRAY,_e,0,0,0,de.width,de.height,re.depth,I,oe,de.data):t.texImage3D(n.TEXTURE_2D_ARRAY,_e,ve,de.width,de.height,re.depth,0,I,oe,de.data)}else{st&&ct&&t.texStorage2D(n.TEXTURE_2D,Qe,ve,Ue[0].width,Ue[0].height);for(let _e=0,O=Ue.length;_e<O;_e++)de=Ue[_e],E.format!==Zn?I!==null?st?t.compressedTexSubImage2D(n.TEXTURE_2D,_e,0,0,de.width,de.height,I,de.data):t.compressedTexImage2D(n.TEXTURE_2D,_e,ve,de.width,de.height,0,de.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):st?t.texSubImage2D(n.TEXTURE_2D,_e,0,0,de.width,de.height,I,oe,de.data):t.texImage2D(n.TEXTURE_2D,_e,ve,de.width,de.height,0,I,oe,de.data)}else if(E.isDataArrayTexture)st?(ct&&t.texStorage3D(n.TEXTURE_2D_ARRAY,Qe,ve,re.width,re.height,re.depth),t.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,0,re.width,re.height,re.depth,I,oe,re.data)):t.texImage3D(n.TEXTURE_2D_ARRAY,0,ve,re.width,re.height,re.depth,0,I,oe,re.data);else if(E.isData3DTexture)st?(ct&&t.texStorage3D(n.TEXTURE_3D,Qe,ve,re.width,re.height,re.depth),t.texSubImage3D(n.TEXTURE_3D,0,0,0,0,re.width,re.height,re.depth,I,oe,re.data)):t.texImage3D(n.TEXTURE_3D,0,ve,re.width,re.height,re.depth,0,I,oe,re.data);else if(E.isFramebufferTexture){if(ct)if(st)t.texStorage2D(n.TEXTURE_2D,Qe,ve,re.width,re.height);else{let _e=re.width,O=re.height;for(let me=0;me<Qe;me++)t.texImage2D(n.TEXTURE_2D,me,ve,_e,O,0,I,oe,null),_e>>=1,O>>=1}}else if(Ue.length>0&&it){st&&ct&&t.texStorage2D(n.TEXTURE_2D,Qe,ve,Ue[0].width,Ue[0].height);for(let _e=0,O=Ue.length;_e<O;_e++)de=Ue[_e],st?t.texSubImage2D(n.TEXTURE_2D,_e,0,0,I,oe,de):t.texImage2D(n.TEXTURE_2D,_e,ve,I,oe,de);E.generateMipmaps=!1}else st?(ct&&t.texStorage2D(n.TEXTURE_2D,Qe,ve,re.width,re.height),t.texSubImage2D(n.TEXTURE_2D,0,0,0,I,oe,re)):t.texImage2D(n.TEXTURE_2D,0,ve,I,oe,re);M(E,it)&&_(he),Pe.__version=ne.version,E.onUpdate&&E.onUpdate(E)}T.__version=E.version}function Le(T,E,H){if(E.image.length!==6)return;let he=le(T,E),se=E.source;t.bindTexture(n.TEXTURE_CUBE_MAP,T.__webglTexture,n.TEXTURE0+H);let ne=i.get(se);if(se.version!==ne.__version||he===!0){t.activeTexture(n.TEXTURE0+H);let Pe=gt.getPrimaries(gt.workingColorSpace),be=E.colorSpace===vn?null:gt.getPrimaries(E.colorSpace),we=E.colorSpace===vn||Pe===be?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,E.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,E.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,E.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,we);let ze=E.isCompressedTexture||E.image[0].isCompressedTexture,qe=E.image[0]&&E.image[0].isDataTexture,re=[];for(let _e=0;_e<6;_e++)!ze&&!qe?re[_e]=y(E.image[_e],!1,!0,s.maxCubemapSize):re[_e]=qe?E.image[_e].image:E.image[_e],re[_e]=Te(E,re[_e]);let it=re[0],I=m(it)||a,oe=r.convert(E.format,E.colorSpace),ve=r.convert(E.type),de=S(E.internalFormat,oe,ve,E.colorSpace),Ue=a&&E.isVideoTexture!==!0,st=ne.__version===void 0||he===!0,ct=P(E,it,I);Z(n.TEXTURE_CUBE_MAP,E,I);let Qe;if(ze){Ue&&st&&t.texStorage2D(n.TEXTURE_CUBE_MAP,ct,de,it.width,it.height);for(let _e=0;_e<6;_e++){Qe=re[_e].mipmaps;for(let O=0;O<Qe.length;O++){let me=Qe[O];E.format!==Zn?oe!==null?Ue?t.compressedTexSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,O,0,0,me.width,me.height,oe,me.data):t.compressedTexImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,O,de,me.width,me.height,0,me.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):Ue?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,O,0,0,me.width,me.height,oe,ve,me.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,O,de,me.width,me.height,0,oe,ve,me.data)}}}else{Qe=E.mipmaps,Ue&&st&&(Qe.length>0&&ct++,t.texStorage2D(n.TEXTURE_CUBE_MAP,ct,de,re[0].width,re[0].height));for(let _e=0;_e<6;_e++)if(qe){Ue?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,0,0,0,re[_e].width,re[_e].height,oe,ve,re[_e].data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,0,de,re[_e].width,re[_e].height,0,oe,ve,re[_e].data);for(let O=0;O<Qe.length;O++){let ge=Qe[O].image[_e].image;Ue?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,O+1,0,0,ge.width,ge.height,oe,ve,ge.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,O+1,de,ge.width,ge.height,0,oe,ve,ge.data)}}else{Ue?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,0,0,0,oe,ve,re[_e]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,0,de,oe,ve,re[_e]);for(let O=0;O<Qe.length;O++){let me=Qe[O];Ue?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,O+1,0,0,oe,ve,me.image[_e]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+_e,O+1,de,oe,ve,me.image[_e])}}}M(E,I)&&_(n.TEXTURE_CUBE_MAP),ne.__version=se.version,E.onUpdate&&E.onUpdate(E)}T.__version=E.version}function Re(T,E,H,he,se,ne){let Pe=r.convert(H.format,H.colorSpace),be=r.convert(H.type),we=S(H.internalFormat,Pe,be,H.colorSpace);if(!i.get(E).__hasExternalTextures){let qe=Math.max(1,E.width>>ne),re=Math.max(1,E.height>>ne);se===n.TEXTURE_3D||se===n.TEXTURE_2D_ARRAY?t.texImage3D(se,ne,we,qe,re,E.depth,0,Pe,be,null):t.texImage2D(se,ne,we,qe,re,0,Pe,be,null)}t.bindFramebuffer(n.FRAMEBUFFER,T),Q(E)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,he,se,i.get(H).__webglTexture,0,fe(E)):(se===n.TEXTURE_2D||se>=n.TEXTURE_CUBE_MAP_POSITIVE_X&&se<=n.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&n.framebufferTexture2D(n.FRAMEBUFFER,he,se,i.get(H).__webglTexture,ne),t.bindFramebuffer(n.FRAMEBUFFER,null)}function ke(T,E,H){if(n.bindRenderbuffer(n.RENDERBUFFER,T),E.depthBuffer&&!E.stencilBuffer){let he=a===!0?n.DEPTH_COMPONENT24:n.DEPTH_COMPONENT16;if(H||Q(E)){let se=E.depthTexture;se&&se.isDepthTexture&&(se.type===zi?he=n.DEPTH_COMPONENT32F:se.type===Fi&&(he=n.DEPTH_COMPONENT24));let ne=fe(E);Q(E)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,ne,he,E.width,E.height):n.renderbufferStorageMultisample(n.RENDERBUFFER,ne,he,E.width,E.height)}else n.renderbufferStorage(n.RENDERBUFFER,he,E.width,E.height);n.framebufferRenderbuffer(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.RENDERBUFFER,T)}else if(E.depthBuffer&&E.stencilBuffer){let he=fe(E);H&&Q(E)===!1?n.renderbufferStorageMultisample(n.RENDERBUFFER,he,n.DEPTH24_STENCIL8,E.width,E.height):Q(E)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,he,n.DEPTH24_STENCIL8,E.width,E.height):n.renderbufferStorage(n.RENDERBUFFER,n.DEPTH_STENCIL,E.width,E.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.RENDERBUFFER,T)}else{let he=E.isWebGLMultipleRenderTargets===!0?E.texture:[E.texture];for(let se=0;se<he.length;se++){let ne=he[se],Pe=r.convert(ne.format,ne.colorSpace),be=r.convert(ne.type),we=S(ne.internalFormat,Pe,be,ne.colorSpace),ze=fe(E);H&&Q(E)===!1?n.renderbufferStorageMultisample(n.RENDERBUFFER,ze,we,E.width,E.height):Q(E)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,ze,we,E.width,E.height):n.renderbufferStorage(n.RENDERBUFFER,we,E.width,E.height)}}n.bindRenderbuffer(n.RENDERBUFFER,null)}function Ge(T,E){if(E&&E.isWebGLCubeRenderTarget)throw new Error("Depth Texture with cube render targets is not supported");if(t.bindFramebuffer(n.FRAMEBUFFER,T),!(E.depthTexture&&E.depthTexture.isDepthTexture))throw new Error("renderTarget.depthTexture must be an instance of THREE.DepthTexture");(!i.get(E.depthTexture).__webglTexture||E.depthTexture.image.width!==E.width||E.depthTexture.image.height!==E.height)&&(E.depthTexture.image.width=E.width,E.depthTexture.image.height=E.height,E.depthTexture.needsUpdate=!0),G(E.depthTexture,0);let he=i.get(E.depthTexture).__webglTexture,se=fe(E);if(E.depthTexture.format===fs)Q(E)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,he,0,se):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,he,0);else if(E.depthTexture.format===rr)Q(E)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,he,0,se):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,he,0);else throw new Error("Unknown depthTexture format")}function Ie(T){let E=i.get(T),H=T.isWebGLCubeRenderTarget===!0;if(T.depthTexture&&!E.__autoAllocateDepthBuffer){if(H)throw new Error("target.depthTexture not supported in Cube render targets");Ge(E.__webglFramebuffer,T)}else if(H){E.__webglDepthbuffer=[];for(let he=0;he<6;he++)t.bindFramebuffer(n.FRAMEBUFFER,E.__webglFramebuffer[he]),E.__webglDepthbuffer[he]=n.createRenderbuffer(),ke(E.__webglDepthbuffer[he],T,!1)}else t.bindFramebuffer(n.FRAMEBUFFER,E.__webglFramebuffer),E.__webglDepthbuffer=n.createRenderbuffer(),ke(E.__webglDepthbuffer,T,!1);t.bindFramebuffer(n.FRAMEBUFFER,null)}function We(T,E,H){let he=i.get(T);E!==void 0&&Re(he.__webglFramebuffer,T,T.texture,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,0),H!==void 0&&Ie(T)}function N(T){let E=T.texture,H=i.get(T),he=i.get(E);T.addEventListener("dispose",D),T.isWebGLMultipleRenderTargets!==!0&&(he.__webglTexture===void 0&&(he.__webglTexture=n.createTexture()),he.__version=E.version,o.memory.textures++);let se=T.isWebGLCubeRenderTarget===!0,ne=T.isWebGLMultipleRenderTargets===!0,Pe=m(T)||a;if(se){H.__webglFramebuffer=[];for(let be=0;be<6;be++)if(a&&E.mipmaps&&E.mipmaps.length>0){H.__webglFramebuffer[be]=[];for(let we=0;we<E.mipmaps.length;we++)H.__webglFramebuffer[be][we]=n.createFramebuffer()}else H.__webglFramebuffer[be]=n.createFramebuffer()}else{if(a&&E.mipmaps&&E.mipmaps.length>0){H.__webglFramebuffer=[];for(let be=0;be<E.mipmaps.length;be++)H.__webglFramebuffer[be]=n.createFramebuffer()}else H.__webglFramebuffer=n.createFramebuffer();if(ne)if(s.drawBuffers){let be=T.texture;for(let we=0,ze=be.length;we<ze;we++){let qe=i.get(be[we]);qe.__webglTexture===void 0&&(qe.__webglTexture=n.createTexture(),o.memory.textures++)}}else console.warn("THREE.WebGLRenderer: WebGLMultipleRenderTargets can only be used with WebGL2 or WEBGL_draw_buffers extension.");if(a&&T.samples>0&&Q(T)===!1){let be=ne?E:[E];H.__webglMultisampledFramebuffer=n.createFramebuffer(),H.__webglColorRenderbuffer=[],t.bindFramebuffer(n.FRAMEBUFFER,H.__webglMultisampledFramebuffer);for(let we=0;we<be.length;we++){let ze=be[we];H.__webglColorRenderbuffer[we]=n.createRenderbuffer(),n.bindRenderbuffer(n.RENDERBUFFER,H.__webglColorRenderbuffer[we]);let qe=r.convert(ze.format,ze.colorSpace),re=r.convert(ze.type),it=S(ze.internalFormat,qe,re,ze.colorSpace,T.isXRRenderTarget===!0),I=fe(T);n.renderbufferStorageMultisample(n.RENDERBUFFER,I,it,T.width,T.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+we,n.RENDERBUFFER,H.__webglColorRenderbuffer[we])}n.bindRenderbuffer(n.RENDERBUFFER,null),T.depthBuffer&&(H.__webglDepthRenderbuffer=n.createRenderbuffer(),ke(H.__webglDepthRenderbuffer,T,!0)),t.bindFramebuffer(n.FRAMEBUFFER,null)}}if(se){t.bindTexture(n.TEXTURE_CUBE_MAP,he.__webglTexture),Z(n.TEXTURE_CUBE_MAP,E,Pe);for(let be=0;be<6;be++)if(a&&E.mipmaps&&E.mipmaps.length>0)for(let we=0;we<E.mipmaps.length;we++)Re(H.__webglFramebuffer[be][we],T,E,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+be,we);else Re(H.__webglFramebuffer[be],T,E,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+be,0);M(E,Pe)&&_(n.TEXTURE_CUBE_MAP),t.unbindTexture()}else if(ne){let be=T.texture;for(let we=0,ze=be.length;we<ze;we++){let qe=be[we],re=i.get(qe);t.bindTexture(n.TEXTURE_2D,re.__webglTexture),Z(n.TEXTURE_2D,qe,Pe),Re(H.__webglFramebuffer,T,qe,n.COLOR_ATTACHMENT0+we,n.TEXTURE_2D,0),M(qe,Pe)&&_(n.TEXTURE_2D)}t.unbindTexture()}else{let be=n.TEXTURE_2D;if((T.isWebGL3DRenderTarget||T.isWebGLArrayRenderTarget)&&(a?be=T.isWebGL3DRenderTarget?n.TEXTURE_3D:n.TEXTURE_2D_ARRAY:console.error("THREE.WebGLTextures: THREE.Data3DTexture and THREE.DataArrayTexture only supported with WebGL2.")),t.bindTexture(be,he.__webglTexture),Z(be,E,Pe),a&&E.mipmaps&&E.mipmaps.length>0)for(let we=0;we<E.mipmaps.length;we++)Re(H.__webglFramebuffer[we],T,E,n.COLOR_ATTACHMENT0,be,we);else Re(H.__webglFramebuffer,T,E,n.COLOR_ATTACHMENT0,be,0);M(E,Pe)&&_(be),t.unbindTexture()}T.depthBuffer&&Ie(T)}function pe(T){let E=m(T)||a,H=T.isWebGLMultipleRenderTargets===!0?T.texture:[T.texture];for(let he=0,se=H.length;he<se;he++){let ne=H[he];if(M(ne,E)){let Pe=T.isWebGLCubeRenderTarget?n.TEXTURE_CUBE_MAP:n.TEXTURE_2D,be=i.get(ne).__webglTexture;t.bindTexture(Pe,be),_(Pe),t.unbindTexture()}}}function j(T){if(a&&T.samples>0&&Q(T)===!1){let E=T.isWebGLMultipleRenderTargets?T.texture:[T.texture],H=T.width,he=T.height,se=n.COLOR_BUFFER_BIT,ne=[],Pe=T.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,be=i.get(T),we=T.isWebGLMultipleRenderTargets===!0;if(we)for(let ze=0;ze<E.length;ze++)t.bindFramebuffer(n.FRAMEBUFFER,be.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+ze,n.RENDERBUFFER,null),t.bindFramebuffer(n.FRAMEBUFFER,be.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+ze,n.TEXTURE_2D,null,0);t.bindFramebuffer(n.READ_FRAMEBUFFER,be.__webglMultisampledFramebuffer),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,be.__webglFramebuffer);for(let ze=0;ze<E.length;ze++){ne.push(n.COLOR_ATTACHMENT0+ze),T.depthBuffer&&ne.push(Pe);let qe=be.__ignoreDepthValues!==void 0?be.__ignoreDepthValues:!1;if(qe===!1&&(T.depthBuffer&&(se|=n.DEPTH_BUFFER_BIT),T.stencilBuffer&&(se|=n.STENCIL_BUFFER_BIT)),we&&n.framebufferRenderbuffer(n.READ_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.RENDERBUFFER,be.__webglColorRenderbuffer[ze]),qe===!0&&(n.invalidateFramebuffer(n.READ_FRAMEBUFFER,[Pe]),n.invalidateFramebuffer(n.DRAW_FRAMEBUFFER,[Pe])),we){let re=i.get(E[ze]).__webglTexture;n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,re,0)}n.blitFramebuffer(0,0,H,he,0,0,H,he,se,n.NEAREST),c&&n.invalidateFramebuffer(n.READ_FRAMEBUFFER,ne)}if(t.bindFramebuffer(n.READ_FRAMEBUFFER,null),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),we)for(let ze=0;ze<E.length;ze++){t.bindFramebuffer(n.FRAMEBUFFER,be.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+ze,n.RENDERBUFFER,be.__webglColorRenderbuffer[ze]);let qe=i.get(E[ze]).__webglTexture;t.bindFramebuffer(n.FRAMEBUFFER,be.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+ze,n.TEXTURE_2D,qe,0)}t.bindFramebuffer(n.DRAW_FRAMEBUFFER,be.__webglMultisampledFramebuffer)}}function fe(T){return Math.min(s.maxSamples,T.samples)}function Q(T){let E=i.get(T);return a&&T.samples>0&&e.has("WEBGL_multisampled_render_to_texture")===!0&&E.__useRenderToTexture!==!1}function De(T){let E=o.render.frame;h.get(T)!==E&&(h.set(T,E),T.update())}function Te(T,E){let H=T.colorSpace,he=T.format,se=T.type;return T.isCompressedTexture===!0||T.isVideoTexture===!0||T.format===Ac||H!==Ei&&H!==vn&&(gt.getTransfer(H)===xt?a===!1?e.has("EXT_sRGB")===!0&&he===Zn?(T.format=Ac,T.minFilter=On,T.generateMipmaps=!1):E=ba.sRGBToLinear(E):(he!==Zn||se!==Vi)&&console.warn("THREE.WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):console.error("THREE.WebGLTextures: Unsupported texture color space:",H)),E}this.allocateTextureUnit=U,this.resetTextureUnits=X,this.setTexture2D=G,this.setTexture2DArray=te,this.setTexture3D=ee,this.setTextureCube=K,this.rebindTextures=We,this.setupRenderTarget=N,this.updateRenderTargetMipmap=pe,this.updateMultisampleRenderTarget=j,this.setupDepthRenderbuffer=Ie,this.setupFrameBufferTexture=Re,this.useMultisampledRTT=Q}function Dv(n,e,t){let i=t.isWebGL2;function s(r,o=vn){let a,l=gt.getTransfer(o);if(r===Vi)return n.UNSIGNED_BYTE;if(r===nd)return n.UNSIGNED_SHORT_4_4_4_4;if(r===id)return n.UNSIGNED_SHORT_5_5_5_1;if(r===p0)return n.BYTE;if(r===m0)return n.SHORT;if(r===yh)return n.UNSIGNED_SHORT;if(r===td)return n.INT;if(r===Fi)return n.UNSIGNED_INT;if(r===zi)return n.FLOAT;if(r===Cn)return i?n.HALF_FLOAT:(a=e.get("OES_texture_half_float"),a!==null?a.HALF_FLOAT_OES:null);if(r===g0)return n.ALPHA;if(r===Zn)return n.RGBA;if(r===y0)return n.LUMINANCE;if(r===_0)return n.LUMINANCE_ALPHA;if(r===fs)return n.DEPTH_COMPONENT;if(r===rr)return n.DEPTH_STENCIL;if(r===Ac)return a=e.get("EXT_sRGB"),a!==null?a.SRGB_ALPHA_EXT:null;if(r===v0)return n.RED;if(r===sd)return n.RED_INTEGER;if(r===x0)return n.RG;if(r===rd)return n.RG_INTEGER;if(r===od)return n.RGBA_INTEGER;if(r===kl||r===Hl||r===Vl||r===Gl)if(l===xt)if(a=e.get("WEBGL_compressed_texture_s3tc_srgb"),a!==null){if(r===kl)return a.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(r===Hl)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(r===Vl)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(r===Gl)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(a=e.get("WEBGL_compressed_texture_s3tc"),a!==null){if(r===kl)return a.COMPRESSED_RGB_S3TC_DXT1_EXT;if(r===Hl)return a.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(r===Vl)return a.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(r===Gl)return a.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(r===Eu||r===Su||r===Tu||r===wu)if(a=e.get("WEBGL_compressed_texture_pvrtc"),a!==null){if(r===Eu)return a.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(r===Su)return a.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(r===Tu)return a.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(r===wu)return a.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(r===ad)return a=e.get("WEBGL_compressed_texture_etc1"),a!==null?a.COMPRESSED_RGB_ETC1_WEBGL:null;if(r===Au||r===Ru)if(a=e.get("WEBGL_compressed_texture_etc"),a!==null){if(r===Au)return l===xt?a.COMPRESSED_SRGB8_ETC2:a.COMPRESSED_RGB8_ETC2;if(r===Ru)return l===xt?a.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:a.COMPRESSED_RGBA8_ETC2_EAC}else return null;if(r===Cu||r===Pu||r===Iu||r===Lu||r===Du||r===Uu||r===Nu||r===Ou||r===Fu||r===zu||r===Bu||r===ku||r===Hu||r===Vu)if(a=e.get("WEBGL_compressed_texture_astc"),a!==null){if(r===Cu)return l===xt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:a.COMPRESSED_RGBA_ASTC_4x4_KHR;if(r===Pu)return l===xt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:a.COMPRESSED_RGBA_ASTC_5x4_KHR;if(r===Iu)return l===xt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:a.COMPRESSED_RGBA_ASTC_5x5_KHR;if(r===Lu)return l===xt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:a.COMPRESSED_RGBA_ASTC_6x5_KHR;if(r===Du)return l===xt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:a.COMPRESSED_RGBA_ASTC_6x6_KHR;if(r===Uu)return l===xt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:a.COMPRESSED_RGBA_ASTC_8x5_KHR;if(r===Nu)return l===xt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:a.COMPRESSED_RGBA_ASTC_8x6_KHR;if(r===Ou)return l===xt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:a.COMPRESSED_RGBA_ASTC_8x8_KHR;if(r===Fu)return l===xt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:a.COMPRESSED_RGBA_ASTC_10x5_KHR;if(r===zu)return l===xt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:a.COMPRESSED_RGBA_ASTC_10x6_KHR;if(r===Bu)return l===xt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:a.COMPRESSED_RGBA_ASTC_10x8_KHR;if(r===ku)return l===xt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:a.COMPRESSED_RGBA_ASTC_10x10_KHR;if(r===Hu)return l===xt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:a.COMPRESSED_RGBA_ASTC_12x10_KHR;if(r===Vu)return l===xt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:a.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(r===Wl||r===Gu||r===Wu)if(a=e.get("EXT_texture_compression_bptc"),a!==null){if(r===Wl)return l===xt?a.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:a.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(r===Gu)return a.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(r===Wu)return a.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(r===M0||r===Xu||r===qu||r===Yu)if(a=e.get("EXT_texture_compression_rgtc"),a!==null){if(r===Wl)return a.COMPRESSED_RED_RGTC1_EXT;if(r===Xu)return a.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(r===qu)return a.COMPRESSED_RED_GREEN_RGTC2_EXT;if(r===Yu)return a.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return r===us?i?n.UNSIGNED_INT_24_8:(a=e.get("WEBGL_depth_texture"),a!==null?a.UNSIGNED_INT_24_8_WEBGL:null):n[r]!==void 0?n[r]:null}return{convert:s}}var Hc=class extends nn{constructor(e=[]){super(),this.isArrayCamera=!0,this.cameras=e}},Bi=class extends jt{constructor(){super(),this.isGroup=!0,this.type="Group"}},Uv={type:"move"},Gr=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new Bi,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new Bi,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new x,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new x),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new Bi,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new x,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new x),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){let t=this._hand;if(t)for(let i of e.hand.values())this._getHandJoint(t,i)}return this.dispatchEvent({type:"connected",data:e}),this}disconnect(e){return this.dispatchEvent({type:"disconnected",data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,i){let s=null,r=null,o=null,a=this._targetRay,l=this._grip,c=this._hand;if(e&&t.session.visibilityState!=="visible-blurred"){if(c&&e.hand){o=!0;for(let y of e.hand.values()){let m=t.getJointPose(y,i),p=this._getHandJoint(c,y);m!==null&&(p.matrix.fromArray(m.transform.matrix),p.matrix.decompose(p.position,p.rotation,p.scale),p.matrixWorldNeedsUpdate=!0,p.jointRadius=m.radius),p.visible=m!==null}let h=c.joints["index-finger-tip"],f=c.joints["thumb-tip"],u=h.position.distanceTo(f.position),d=.02,g=.005;c.inputState.pinching&&u>d+g?(c.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:e.handedness,target:this})):!c.inputState.pinching&&u<=d-g&&(c.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:e.handedness,target:this}))}else l!==null&&e.gripSpace&&(r=t.getPose(e.gripSpace,i),r!==null&&(l.matrix.fromArray(r.transform.matrix),l.matrix.decompose(l.position,l.rotation,l.scale),l.matrixWorldNeedsUpdate=!0,r.linearVelocity?(l.hasLinearVelocity=!0,l.linearVelocity.copy(r.linearVelocity)):l.hasLinearVelocity=!1,r.angularVelocity?(l.hasAngularVelocity=!0,l.angularVelocity.copy(r.angularVelocity)):l.hasAngularVelocity=!1));a!==null&&(s=t.getPose(e.targetRaySpace,i),s===null&&r!==null&&(s=r),s!==null&&(a.matrix.fromArray(s.transform.matrix),a.matrix.decompose(a.position,a.rotation,a.scale),a.matrixWorldNeedsUpdate=!0,s.linearVelocity?(a.hasLinearVelocity=!0,a.linearVelocity.copy(s.linearVelocity)):a.hasLinearVelocity=!1,s.angularVelocity?(a.hasAngularVelocity=!0,a.angularVelocity.copy(s.angularVelocity)):a.hasAngularVelocity=!1,this.dispatchEvent(Uv)))}return a!==null&&(a.visible=s!==null),l!==null&&(l.visible=r!==null),c!==null&&(c.visible=o!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){let i=new Bi;i.matrixAutoUpdate=!1,i.visible=!1,e.joints[t.jointName]=i,e.add(i)}return e.joints[t.jointName]}},Vc=class extends ri{constructor(e,t){super();let i=this,s=null,r=1,o=null,a="local-floor",l=1,c=null,h=null,f=null,u=null,d=null,g=null,y=t.getContextAttributes(),m=null,p=null,M=[],_=[],S=new J,P=null,C=new nn;C.layers.enable(1),C.viewport=new Tt;let w=new nn;w.layers.enable(2),w.viewport=new Tt;let D=[C,w],b=new Hc;b.layers.enable(1),b.layers.enable(2);let v=null,L=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(Z){let le=M[Z];return le===void 0&&(le=new Gr,M[Z]=le),le.getTargetRaySpace()},this.getControllerGrip=function(Z){let le=M[Z];return le===void 0&&(le=new Gr,M[Z]=le),le.getGripSpace()},this.getHand=function(Z){let le=M[Z];return le===void 0&&(le=new Gr,M[Z]=le),le.getHandSpace()};function F(Z){let le=_.indexOf(Z.inputSource);if(le===-1)return;let Se=M[le];Se!==void 0&&(Se.update(Z.inputSource,Z.frame,c||o),Se.dispatchEvent({type:Z.type,data:Z.inputSource}))}function X(){s.removeEventListener("select",F),s.removeEventListener("selectstart",F),s.removeEventListener("selectend",F),s.removeEventListener("squeeze",F),s.removeEventListener("squeezestart",F),s.removeEventListener("squeezeend",F),s.removeEventListener("end",X),s.removeEventListener("inputsourceschange",U);for(let Z=0;Z<M.length;Z++){let le=_[Z];le!==null&&(_[Z]=null,M[Z].disconnect(le))}v=null,L=null,e.setRenderTarget(m),d=null,u=null,f=null,s=null,p=null,Ee.stop(),i.isPresenting=!1,e.setPixelRatio(P),e.setSize(S.width,S.height,!1),i.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(Z){r=Z,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(Z){a=Z,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return c||o},this.setReferenceSpace=function(Z){c=Z},this.getBaseLayer=function(){return u!==null?u:d},this.getBinding=function(){return f},this.getFrame=function(){return g},this.getSession=function(){return s},this.setSession=async function(Z){if(s=Z,s!==null){if(m=e.getRenderTarget(),s.addEventListener("select",F),s.addEventListener("selectstart",F),s.addEventListener("selectend",F),s.addEventListener("squeeze",F),s.addEventListener("squeezestart",F),s.addEventListener("squeezeend",F),s.addEventListener("end",X),s.addEventListener("inputsourceschange",U),y.xrCompatible!==!0&&await t.makeXRCompatible(),P=e.getPixelRatio(),e.getSize(S),s.renderState.layers===void 0||e.capabilities.isWebGL2===!1){let le={antialias:s.renderState.layers===void 0?y.antialias:!0,alpha:!0,depth:y.depth,stencil:y.stencil,framebufferScaleFactor:r};d=new XRWebGLLayer(s,t,le),s.updateRenderState({baseLayer:d}),e.setPixelRatio(1),e.setSize(d.framebufferWidth,d.framebufferHeight,!1),p=new Kt(d.framebufferWidth,d.framebufferHeight,{format:Zn,type:Vi,colorSpace:e.outputColorSpace,stencilBuffer:y.stencil})}else{let le=null,Se=null,Le=null;y.depth&&(Le=y.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,le=y.stencil?rr:fs,Se=y.stencil?us:Fi);let Re={colorFormat:t.RGBA8,depthFormat:Le,scaleFactor:r};f=new XRWebGLBinding(s,t),u=f.createProjectionLayer(Re),s.updateRenderState({layers:[u]}),e.setPixelRatio(1),e.setSize(u.textureWidth,u.textureHeight,!1),p=new Kt(u.textureWidth,u.textureHeight,{format:Zn,type:Vi,depthTexture:new Pa(u.textureWidth,u.textureHeight,Se,void 0,void 0,void 0,void 0,void 0,void 0,le),stencilBuffer:y.stencil,colorSpace:e.outputColorSpace,samples:y.antialias?4:0});let ke=e.properties.get(p);ke.__ignoreDepthValues=u.ignoreDepthValues}p.isXRRenderTarget=!0,this.setFoveation(l),c=null,o=await s.requestReferenceSpace(a),Ee.setContext(s),Ee.start(),i.isPresenting=!0,i.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(s!==null)return s.environmentBlendMode};function U(Z){for(let le=0;le<Z.removed.length;le++){let Se=Z.removed[le],Le=_.indexOf(Se);Le>=0&&(_[Le]=null,M[Le].disconnect(Se))}for(let le=0;le<Z.added.length;le++){let Se=Z.added[le],Le=_.indexOf(Se);if(Le===-1){for(let ke=0;ke<M.length;ke++)if(ke>=_.length){_.push(Se),Le=ke;break}else if(_[ke]===null){_[ke]=Se,Le=ke;break}if(Le===-1)break}let Re=M[Le];Re&&Re.connect(Se)}}let B=new x,G=new x;function te(Z,le,Se){B.setFromMatrixPosition(le.matrixWorld),G.setFromMatrixPosition(Se.matrixWorld);let Le=B.distanceTo(G),Re=le.projectionMatrix.elements,ke=Se.projectionMatrix.elements,Ge=Re[14]/(Re[10]-1),Ie=Re[14]/(Re[10]+1),We=(Re[9]+1)/Re[5],N=(Re[9]-1)/Re[5],pe=(Re[8]-1)/Re[0],j=(ke[8]+1)/ke[0],fe=Ge*pe,Q=Ge*j,De=Le/(-pe+j),Te=De*-pe;le.matrixWorld.decompose(Z.position,Z.quaternion,Z.scale),Z.translateX(Te),Z.translateZ(De),Z.matrixWorld.compose(Z.position,Z.quaternion,Z.scale),Z.matrixWorldInverse.copy(Z.matrixWorld).invert();let T=Ge+De,E=Ie+De,H=fe-Te,he=Q+(Le-Te),se=We*Ie/E*T,ne=N*Ie/E*T;Z.projectionMatrix.makePerspective(H,he,se,ne,T,E),Z.projectionMatrixInverse.copy(Z.projectionMatrix).invert()}function ee(Z,le){le===null?Z.matrixWorld.copy(Z.matrix):Z.matrixWorld.multiplyMatrices(le.matrixWorld,Z.matrix),Z.matrixWorldInverse.copy(Z.matrixWorld).invert()}this.updateCamera=function(Z){if(s===null)return;b.near=w.near=C.near=Z.near,b.far=w.far=C.far=Z.far,(v!==b.near||L!==b.far)&&(s.updateRenderState({depthNear:b.near,depthFar:b.far}),v=b.near,L=b.far);let le=Z.parent,Se=b.cameras;ee(b,le);for(let Le=0;Le<Se.length;Le++)ee(Se[Le],le);Se.length===2?te(b,C,w):b.projectionMatrix.copy(C.projectionMatrix),K(Z,b,le)};function K(Z,le,Se){Se===null?Z.matrix.copy(le.matrixWorld):(Z.matrix.copy(Se.matrixWorld),Z.matrix.invert(),Z.matrix.multiply(le.matrixWorld)),Z.matrix.decompose(Z.position,Z.quaternion,Z.scale),Z.updateMatrixWorld(!0),Z.projectionMatrix.copy(le.projectionMatrix),Z.projectionMatrixInverse.copy(le.projectionMatrixInverse),Z.isPerspectiveCamera&&(Z.fov=Zr*2*Math.atan(1/Z.projectionMatrix.elements[5]),Z.zoom=1)}this.getCamera=function(){return b},this.getFoveation=function(){if(!(u===null&&d===null))return l},this.setFoveation=function(Z){l=Z,u!==null&&(u.fixedFoveation=Z),d!==null&&d.fixedFoveation!==void 0&&(d.fixedFoveation=Z)};let ae=null;function ce(Z,le){if(h=le.getViewerPose(c||o),g=le,h!==null){let Se=h.views;d!==null&&(e.setRenderTargetFramebuffer(p,d.framebuffer),e.setRenderTarget(p));let Le=!1;Se.length!==b.cameras.length&&(b.cameras.length=0,Le=!0);for(let Re=0;Re<Se.length;Re++){let ke=Se[Re],Ge=null;if(d!==null)Ge=d.getViewport(ke);else{let We=f.getViewSubImage(u,ke);Ge=We.viewport,Re===0&&(e.setRenderTargetTextures(p,We.colorTexture,u.ignoreDepthValues?void 0:We.depthStencilTexture),e.setRenderTarget(p))}let Ie=D[Re];Ie===void 0&&(Ie=new nn,Ie.layers.enable(Re),Ie.viewport=new Tt,D[Re]=Ie),Ie.matrix.fromArray(ke.transform.matrix),Ie.matrix.decompose(Ie.position,Ie.quaternion,Ie.scale),Ie.projectionMatrix.fromArray(ke.projectionMatrix),Ie.projectionMatrixInverse.copy(Ie.projectionMatrix).invert(),Ie.viewport.set(Ge.x,Ge.y,Ge.width,Ge.height),Re===0&&(b.matrix.copy(Ie.matrix),b.matrix.decompose(b.position,b.quaternion,b.scale)),Le===!0&&b.cameras.push(Ie)}}for(let Se=0;Se<M.length;Se++){let Le=_[Se],Re=M[Se];Le!==null&&Re!==void 0&&Re.update(Le,le,c||o)}ae&&ae(Z,le),le.detectedPlanes&&i.dispatchEvent({type:"planesdetected",data:le}),g=null}let Ee=new pd;Ee.setAnimationLoop(ce),this.setAnimationLoop=function(Z){ae=Z},this.dispose=function(){}}};function Nv(n,e){function t(m,p){m.matrixAutoUpdate===!0&&m.updateMatrix(),p.value.copy(m.matrix)}function i(m,p){p.color.getRGB(m.fogColor.value,dd(n)),p.isFog?(m.fogNear.value=p.near,m.fogFar.value=p.far):p.isFogExp2&&(m.fogDensity.value=p.density)}function s(m,p,M,_,S){p.isMeshBasicMaterial||p.isMeshLambertMaterial?r(m,p):p.isMeshToonMaterial?(r(m,p),f(m,p)):p.isMeshPhongMaterial?(r(m,p),h(m,p)):p.isMeshStandardMaterial?(r(m,p),u(m,p),p.isMeshPhysicalMaterial&&d(m,p,S)):p.isMeshMatcapMaterial?(r(m,p),g(m,p)):p.isMeshDepthMaterial?r(m,p):p.isMeshDistanceMaterial?(r(m,p),y(m,p)):p.isMeshNormalMaterial?r(m,p):p.isLineBasicMaterial?(o(m,p),p.isLineDashedMaterial&&a(m,p)):p.isPointsMaterial?l(m,p,M,_):p.isSpriteMaterial?c(m,p):p.isShadowMaterial?(m.color.value.copy(p.color),m.opacity.value=p.opacity):p.isShaderMaterial&&(p.uniformsNeedUpdate=!1)}function r(m,p){m.opacity.value=p.opacity,p.color&&m.diffuse.value.copy(p.color),p.emissive&&m.emissive.value.copy(p.emissive).multiplyScalar(p.emissiveIntensity),p.map&&(m.map.value=p.map,t(p.map,m.mapTransform)),p.alphaMap&&(m.alphaMap.value=p.alphaMap,t(p.alphaMap,m.alphaMapTransform)),p.bumpMap&&(m.bumpMap.value=p.bumpMap,t(p.bumpMap,m.bumpMapTransform),m.bumpScale.value=p.bumpScale,p.side===Ht&&(m.bumpScale.value*=-1)),p.normalMap&&(m.normalMap.value=p.normalMap,t(p.normalMap,m.normalMapTransform),m.normalScale.value.copy(p.normalScale),p.side===Ht&&m.normalScale.value.negate()),p.displacementMap&&(m.displacementMap.value=p.displacementMap,t(p.displacementMap,m.displacementMapTransform),m.displacementScale.value=p.displacementScale,m.displacementBias.value=p.displacementBias),p.emissiveMap&&(m.emissiveMap.value=p.emissiveMap,t(p.emissiveMap,m.emissiveMapTransform)),p.specularMap&&(m.specularMap.value=p.specularMap,t(p.specularMap,m.specularMapTransform)),p.alphaTest>0&&(m.alphaTest.value=p.alphaTest);let M=e.get(p).envMap;if(M&&(m.envMap.value=M,m.flipEnvMap.value=M.isCubeTexture&&M.isRenderTargetTexture===!1?-1:1,m.reflectivity.value=p.reflectivity,m.ior.value=p.ior,m.refractionRatio.value=p.refractionRatio),p.lightMap){m.lightMap.value=p.lightMap;let _=n._useLegacyLights===!0?Math.PI:1;m.lightMapIntensity.value=p.lightMapIntensity*_,t(p.lightMap,m.lightMapTransform)}p.aoMap&&(m.aoMap.value=p.aoMap,m.aoMapIntensity.value=p.aoMapIntensity,t(p.aoMap,m.aoMapTransform))}function o(m,p){m.diffuse.value.copy(p.color),m.opacity.value=p.opacity,p.map&&(m.map.value=p.map,t(p.map,m.mapTransform))}function a(m,p){m.dashSize.value=p.dashSize,m.totalSize.value=p.dashSize+p.gapSize,m.scale.value=p.scale}function l(m,p,M,_){m.diffuse.value.copy(p.color),m.opacity.value=p.opacity,m.size.value=p.size*M,m.scale.value=_*.5,p.map&&(m.map.value=p.map,t(p.map,m.uvTransform)),p.alphaMap&&(m.alphaMap.value=p.alphaMap,t(p.alphaMap,m.alphaMapTransform)),p.alphaTest>0&&(m.alphaTest.value=p.alphaTest)}function c(m,p){m.diffuse.value.copy(p.color),m.opacity.value=p.opacity,m.rotation.value=p.rotation,p.map&&(m.map.value=p.map,t(p.map,m.mapTransform)),p.alphaMap&&(m.alphaMap.value=p.alphaMap,t(p.alphaMap,m.alphaMapTransform)),p.alphaTest>0&&(m.alphaTest.value=p.alphaTest)}function h(m,p){m.specular.value.copy(p.specular),m.shininess.value=Math.max(p.shininess,1e-4)}function f(m,p){p.gradientMap&&(m.gradientMap.value=p.gradientMap)}function u(m,p){m.metalness.value=p.metalness,p.metalnessMap&&(m.metalnessMap.value=p.metalnessMap,t(p.metalnessMap,m.metalnessMapTransform)),m.roughness.value=p.roughness,p.roughnessMap&&(m.roughnessMap.value=p.roughnessMap,t(p.roughnessMap,m.roughnessMapTransform)),e.get(p).envMap&&(m.envMapIntensity.value=p.envMapIntensity)}function d(m,p,M){m.ior.value=p.ior,p.sheen>0&&(m.sheenColor.value.copy(p.sheenColor).multiplyScalar(p.sheen),m.sheenRoughness.value=p.sheenRoughness,p.sheenColorMap&&(m.sheenColorMap.value=p.sheenColorMap,t(p.sheenColorMap,m.sheenColorMapTransform)),p.sheenRoughnessMap&&(m.sheenRoughnessMap.value=p.sheenRoughnessMap,t(p.sheenRoughnessMap,m.sheenRoughnessMapTransform))),p.clearcoat>0&&(m.clearcoat.value=p.clearcoat,m.clearcoatRoughness.value=p.clearcoatRoughness,p.clearcoatMap&&(m.clearcoatMap.value=p.clearcoatMap,t(p.clearcoatMap,m.clearcoatMapTransform)),p.clearcoatRoughnessMap&&(m.clearcoatRoughnessMap.value=p.clearcoatRoughnessMap,t(p.clearcoatRoughnessMap,m.clearcoatRoughnessMapTransform)),p.clearcoatNormalMap&&(m.clearcoatNormalMap.value=p.clearcoatNormalMap,t(p.clearcoatNormalMap,m.clearcoatNormalMapTransform),m.clearcoatNormalScale.value.copy(p.clearcoatNormalScale),p.side===Ht&&m.clearcoatNormalScale.value.negate())),p.iridescence>0&&(m.iridescence.value=p.iridescence,m.iridescenceIOR.value=p.iridescenceIOR,m.iridescenceThicknessMinimum.value=p.iridescenceThicknessRange[0],m.iridescenceThicknessMaximum.value=p.iridescenceThicknessRange[1],p.iridescenceMap&&(m.iridescenceMap.value=p.iridescenceMap,t(p.iridescenceMap,m.iridescenceMapTransform)),p.iridescenceThicknessMap&&(m.iridescenceThicknessMap.value=p.iridescenceThicknessMap,t(p.iridescenceThicknessMap,m.iridescenceThicknessMapTransform))),p.transmission>0&&(m.transmission.value=p.transmission,m.transmissionSamplerMap.value=M.texture,m.transmissionSamplerSize.value.set(M.width,M.height),p.transmissionMap&&(m.transmissionMap.value=p.transmissionMap,t(p.transmissionMap,m.transmissionMapTransform)),m.thickness.value=p.thickness,p.thicknessMap&&(m.thicknessMap.value=p.thicknessMap,t(p.thicknessMap,m.thicknessMapTransform)),m.attenuationDistance.value=p.attenuationDistance,m.attenuationColor.value.copy(p.attenuationColor)),p.anisotropy>0&&(m.anisotropyVector.value.set(p.anisotropy*Math.cos(p.anisotropyRotation),p.anisotropy*Math.sin(p.anisotropyRotation)),p.anisotropyMap&&(m.anisotropyMap.value=p.anisotropyMap,t(p.anisotropyMap,m.anisotropyMapTransform))),m.specularIntensity.value=p.specularIntensity,m.specularColor.value.copy(p.specularColor),p.specularColorMap&&(m.specularColorMap.value=p.specularColorMap,t(p.specularColorMap,m.specularColorMapTransform)),p.specularIntensityMap&&(m.specularIntensityMap.value=p.specularIntensityMap,t(p.specularIntensityMap,m.specularIntensityMapTransform))}function g(m,p){p.matcap&&(m.matcap.value=p.matcap)}function y(m,p){let M=e.get(p).light;m.referencePosition.value.setFromMatrixPosition(M.matrixWorld),m.nearDistance.value=M.shadow.camera.near,m.farDistance.value=M.shadow.camera.far}return{refreshFogUniforms:i,refreshMaterialUniforms:s}}function Ov(n,e,t,i){let s={},r={},o=[],a=t.isWebGL2?n.getParameter(n.MAX_UNIFORM_BUFFER_BINDINGS):0;function l(M,_){let S=_.program;i.uniformBlockBinding(M,S)}function c(M,_){let S=s[M.id];S===void 0&&(g(M),S=h(M),s[M.id]=S,M.addEventListener("dispose",m));let P=_.program;i.updateUBOMapping(M,P);let C=e.render.frame;r[M.id]!==C&&(u(M),r[M.id]=C)}function h(M){let _=f();M.__bindingPointIndex=_;let S=n.createBuffer(),P=M.__size,C=M.usage;return n.bindBuffer(n.UNIFORM_BUFFER,S),n.bufferData(n.UNIFORM_BUFFER,P,C),n.bindBuffer(n.UNIFORM_BUFFER,null),n.bindBufferBase(n.UNIFORM_BUFFER,_,S),S}function f(){for(let M=0;M<a;M++)if(o.indexOf(M)===-1)return o.push(M),M;return console.error("THREE.WebGLRenderer: Maximum number of simultaneously usable uniforms groups reached."),0}function u(M){let _=s[M.id],S=M.uniforms,P=M.__cache;n.bindBuffer(n.UNIFORM_BUFFER,_);for(let C=0,w=S.length;C<w;C++){let D=Array.isArray(S[C])?S[C]:[S[C]];for(let b=0,v=D.length;b<v;b++){let L=D[b];if(d(L,C,b,P)===!0){let F=L.__offset,X=Array.isArray(L.value)?L.value:[L.value],U=0;for(let B=0;B<X.length;B++){let G=X[B],te=y(G);typeof G=="number"||typeof G=="boolean"?(L.__data[0]=G,n.bufferSubData(n.UNIFORM_BUFFER,F+U,L.__data)):G.isMatrix3?(L.__data[0]=G.elements[0],L.__data[1]=G.elements[1],L.__data[2]=G.elements[2],L.__data[3]=0,L.__data[4]=G.elements[3],L.__data[5]=G.elements[4],L.__data[6]=G.elements[5],L.__data[7]=0,L.__data[8]=G.elements[6],L.__data[9]=G.elements[7],L.__data[10]=G.elements[8],L.__data[11]=0):(G.toArray(L.__data,U),U+=te.storage/Float32Array.BYTES_PER_ELEMENT)}n.bufferSubData(n.UNIFORM_BUFFER,F,L.__data)}}}n.bindBuffer(n.UNIFORM_BUFFER,null)}function d(M,_,S,P){let C=M.value,w=_+"_"+S;if(P[w]===void 0)return typeof C=="number"||typeof C=="boolean"?P[w]=C:P[w]=C.clone(),!0;{let D=P[w];if(typeof C=="number"||typeof C=="boolean"){if(D!==C)return P[w]=C,!0}else if(D.equals(C)===!1)return D.copy(C),!0}return!1}function g(M){let _=M.uniforms,S=0,P=16;for(let w=0,D=_.length;w<D;w++){let b=Array.isArray(_[w])?_[w]:[_[w]];for(let v=0,L=b.length;v<L;v++){let F=b[v],X=Array.isArray(F.value)?F.value:[F.value];for(let U=0,B=X.length;U<B;U++){let G=X[U],te=y(G),ee=S%P;ee!==0&&P-ee<te.boundary&&(S+=P-ee),F.__data=new Float32Array(te.storage/Float32Array.BYTES_PER_ELEMENT),F.__offset=S,S+=te.storage}}}let C=S%P;return C>0&&(S+=P-C),M.__size=S,M.__cache={},this}function y(M){let _={boundary:0,storage:0};return typeof M=="number"||typeof M=="boolean"?(_.boundary=4,_.storage=4):M.isVector2?(_.boundary=8,_.storage=8):M.isVector3||M.isColor?(_.boundary=16,_.storage=12):M.isVector4?(_.boundary=16,_.storage=16):M.isMatrix3?(_.boundary=48,_.storage=48):M.isMatrix4?(_.boundary=64,_.storage=64):M.isTexture?console.warn("THREE.WebGLRenderer: Texture samplers can not be part of an uniforms group."):console.warn("THREE.WebGLRenderer: Unsupported uniform value type.",M),_}function m(M){let _=M.target;_.removeEventListener("dispose",m);let S=o.indexOf(_.__bindingPointIndex);o.splice(S,1),n.deleteBuffer(s[_.id]),delete s[_.id],delete r[_.id]}function p(){for(let M in s)n.deleteBuffer(s[M]);o=[],s={},r={}}return{bind:l,update:c,dispose:p}}var Kr=class{constructor(e={}){let{canvas:t=q0(),context:i=null,depth:s=!0,stencil:r=!0,alpha:o=!1,antialias:a=!1,premultipliedAlpha:l=!0,preserveDrawingBuffer:c=!1,powerPreference:h="default",failIfMajorPerformanceCaveat:f=!1}=e;this.isWebGLRenderer=!0;let u;i!==null?u=i.getContextAttributes().alpha:u=o;let d=new Uint32Array(4),g=new Int32Array(4),y=null,m=null,p=[],M=[];this.domElement=t,this.debug={checkShaderErrors:!0,onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this._outputColorSpace=Dt,this._useLegacyLights=!1,this.toneMapping=Hi,this.toneMappingExposure=1;let _=this,S=!1,P=0,C=0,w=null,D=-1,b=null,v=new Tt,L=new Tt,F=null,X=new ye(0),U=0,B=t.width,G=t.height,te=1,ee=null,K=null,ae=new Tt(0,0,B,G),ce=new Tt(0,0,B,G),Ee=!1,Z=new $r,le=!1,Se=!1,Le=null,Re=new bt,ke=new J,Ge=new x,Ie={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0};function We(){return w===null?te:1}let N=i;function pe(A,k){for(let W=0;W<A.length;W++){let q=A[W],V=t.getContext(q,k);if(V!==null)return V}return null}try{let A={alpha:!0,depth:s,stencil:r,antialias:a,premultipliedAlpha:l,preserveDrawingBuffer:c,powerPreference:h,failIfMajorPerformanceCaveat:f};if("setAttribute"in t&&t.setAttribute("data-engine",`three.js r${uh}`),t.addEventListener("webglcontextlost",_e,!1),t.addEventListener("webglcontextrestored",O,!1),t.addEventListener("webglcontextcreationerror",me,!1),N===null){let k=["webgl2","webgl","experimental-webgl"];if(_.isWebGL1Renderer===!0&&k.shift(),N=pe(k,A),N===null)throw pe(k)?new Error("Error creating WebGL context with your selected attributes."):new Error("Error creating WebGL context.")}typeof WebGLRenderingContext<"u"&&N instanceof WebGLRenderingContext&&console.warn("THREE.WebGLRenderer: WebGL 1 support was deprecated in r153 and will be removed in r163."),N.getShaderPrecisionFormat===void 0&&(N.getShaderPrecisionFormat=function(){return{rangeMin:1,rangeMax:1,precision:1}})}catch(A){throw console.error("THREE.WebGLRenderer: "+A.message),A}let j,fe,Q,De,Te,T,E,H,he,se,ne,Pe,be,we,ze,qe,re,it,I,oe,ve,de,Ue,st;function ct(){j=new t_(N),fe=new Jy(N,j,e),j.init(fe),de=new Dv(N,j,fe),Q=new Iv(N,j,fe),De=new s_(N),Te=new vv,T=new Lv(N,j,Q,Te,fe,de,De),E=new Ky(_),H=new e_(_),he=new fm(N,fe),Ue=new Yy(N,j,he,fe),se=new n_(N,he,De,Ue),ne=new l_(N,se,he,De),I=new a_(N,fe,T),qe=new $y(Te),Pe=new _v(_,E,H,j,fe,Ue,qe),be=new Nv(_,Te),we=new Mv,ze=new Av(j,fe),it=new qy(_,E,H,Q,ne,u,l),re=new Pv(_,ne,fe),st=new Ov(N,De,fe,Q),oe=new Zy(N,j,De,fe),ve=new i_(N,j,De,fe),De.programs=Pe.programs,_.capabilities=fe,_.extensions=j,_.properties=Te,_.renderLists=we,_.shadowMap=re,_.state=Q,_.info=De}ct();let Qe=new Vc(_,N);this.xr=Qe,this.getContext=function(){return N},this.getContextAttributes=function(){return N.getContextAttributes()},this.forceContextLoss=function(){let A=j.get("WEBGL_lose_context");A&&A.loseContext()},this.forceContextRestore=function(){let A=j.get("WEBGL_lose_context");A&&A.restoreContext()},this.getPixelRatio=function(){return te},this.setPixelRatio=function(A){A!==void 0&&(te=A,this.setSize(B,G,!1))},this.getSize=function(A){return A.set(B,G)},this.setSize=function(A,k,W=!0){if(Qe.isPresenting){console.warn("THREE.WebGLRenderer: Can't change size while VR device is presenting.");return}B=A,G=k,t.width=Math.floor(A*te),t.height=Math.floor(k*te),W===!0&&(t.style.width=A+"px",t.style.height=k+"px"),this.setViewport(0,0,A,k)},this.getDrawingBufferSize=function(A){return A.set(B*te,G*te).floor()},this.setDrawingBufferSize=function(A,k,W){B=A,G=k,te=W,t.width=Math.floor(A*W),t.height=Math.floor(k*W),this.setViewport(0,0,A,k)},this.getCurrentViewport=function(A){return A.copy(v)},this.getViewport=function(A){return A.copy(ae)},this.setViewport=function(A,k,W,q){A.isVector4?ae.set(A.x,A.y,A.z,A.w):ae.set(A,k,W,q),Q.viewport(v.copy(ae).multiplyScalar(te).floor())},this.getScissor=function(A){return A.copy(ce)},this.setScissor=function(A,k,W,q){A.isVector4?ce.set(A.x,A.y,A.z,A.w):ce.set(A,k,W,q),Q.scissor(L.copy(ce).multiplyScalar(te).floor())},this.getScissorTest=function(){return Ee},this.setScissorTest=function(A){Q.setScissorTest(Ee=A)},this.setOpaqueSort=function(A){ee=A},this.setTransparentSort=function(A){K=A},this.getClearColor=function(A){return A.copy(it.getClearColor())},this.setClearColor=function(){it.setClearColor.apply(it,arguments)},this.getClearAlpha=function(){return it.getClearAlpha()},this.setClearAlpha=function(){it.setClearAlpha.apply(it,arguments)},this.clear=function(A=!0,k=!0,W=!0){let q=0;if(A){let V=!1;if(w!==null){let Ae=w.texture.format;V=Ae===od||Ae===rd||Ae===sd}if(V){let Ae=w.texture.type,Fe=Ae===Vi||Ae===Fi||Ae===yh||Ae===us||Ae===nd||Ae===id,He=it.getClearColor(),Xe=it.getClearAlpha(),et=He.r,Ye=He.g,$e=He.b;Fe?(d[0]=et,d[1]=Ye,d[2]=$e,d[3]=Xe,N.clearBufferuiv(N.COLOR,0,d)):(g[0]=et,g[1]=Ye,g[2]=$e,g[3]=Xe,N.clearBufferiv(N.COLOR,0,g))}else q|=N.COLOR_BUFFER_BIT}k&&(q|=N.DEPTH_BUFFER_BIT),W&&(q|=N.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),N.clear(q)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.dispose=function(){t.removeEventListener("webglcontextlost",_e,!1),t.removeEventListener("webglcontextrestored",O,!1),t.removeEventListener("webglcontextcreationerror",me,!1),we.dispose(),ze.dispose(),Te.dispose(),E.dispose(),H.dispose(),ne.dispose(),Ue.dispose(),st.dispose(),Pe.dispose(),Qe.dispose(),Qe.removeEventListener("sessionstart",un),Qe.removeEventListener("sessionend",Mt),Le&&(Le.dispose(),Le=null),fn.stop()};function _e(A){A.preventDefault(),console.log("THREE.WebGLRenderer: Context Lost."),S=!0}function O(){console.log("THREE.WebGLRenderer: Context Restored."),S=!1;let A=De.autoReset,k=re.enabled,W=re.autoUpdate,q=re.needsUpdate,V=re.type;ct(),De.autoReset=A,re.enabled=k,re.autoUpdate=W,re.needsUpdate=q,re.type=V}function me(A){console.error("THREE.WebGLRenderer: A WebGL context could not be created. Reason: ",A.statusMessage)}function ge(A){let k=A.target;k.removeEventListener("dispose",ge),Be(k)}function Be(A){Oe(A),Te.remove(A)}function Oe(A){let k=Te.get(A).programs;k!==void 0&&(k.forEach(function(W){Pe.releaseProgram(W)}),A.isShaderMaterial&&Pe.releaseShaderCache(A))}this.renderBufferDirect=function(A,k,W,q,V,Ae){k===null&&(k=Ie);let Fe=V.isMesh&&V.matrixWorld.determinant()<0,He=Np(A,k,W,q,V);Q.setMaterial(q,Fe);let Xe=W.index,et=1;if(q.wireframe===!0){if(Xe=se.getWireframeAttribute(W),Xe===void 0)return;et=2}let Ye=W.drawRange,$e=W.attributes.position,Ut=Ye.start*et,Tn=(Ye.start+Ye.count)*et;Ae!==null&&(Ut=Math.max(Ut,Ae.start*et),Tn=Math.min(Tn,(Ae.start+Ae.count)*et)),Xe!==null?(Ut=Math.max(Ut,0),Tn=Math.min(Tn,Xe.count)):$e!=null&&(Ut=Math.max(Ut,0),Tn=Math.min(Tn,$e.count));let Zt=Tn-Ut;if(Zt<0||Zt===1/0)return;Ue.setup(V,q,He,W,Xe);let pi,Rt=oe;if(Xe!==null&&(pi=he.get(Xe),Rt=ve,Rt.setIndex(pi)),V.isMesh)q.wireframe===!0?(Q.setLineWidth(q.wireframeLinewidth*We()),Rt.setMode(N.LINES)):Rt.setMode(N.TRIANGLES);else if(V.isLine){let rt=q.linewidth;rt===void 0&&(rt=1),Q.setLineWidth(rt*We()),V.isLineSegments?Rt.setMode(N.LINES):V.isLineLoop?Rt.setMode(N.LINE_LOOP):Rt.setMode(N.LINE_STRIP)}else V.isPoints?Rt.setMode(N.POINTS):V.isSprite&&Rt.setMode(N.TRIANGLES);if(V.isBatchedMesh)Rt.renderMultiDraw(V._multiDrawStarts,V._multiDrawCounts,V._multiDrawCount);else if(V.isInstancedMesh)Rt.renderInstances(Ut,Zt,V.count);else if(W.isInstancedBufferGeometry){let rt=W._maxInstanceCount!==void 0?W._maxInstanceCount:1/0,Nl=Math.min(W.instanceCount,rt);Rt.renderInstances(Ut,Zt,Nl)}else Rt.render(Ut,Zt)};function ft(A,k,W){A.transparent===!0&&A.side===mt&&A.forceSinglePass===!1?(A.side=Ht,A.needsUpdate=!0,Oo(A,k,W),A.side=si,A.needsUpdate=!0,Oo(A,k,W),A.side=mt):Oo(A,k,W)}this.compile=function(A,k,W=null){W===null&&(W=A),m=ze.get(W),m.init(),M.push(m),W.traverseVisible(function(V){V.isLight&&V.layers.test(k.layers)&&(m.pushLight(V),V.castShadow&&m.pushShadow(V))}),A!==W&&A.traverseVisible(function(V){V.isLight&&V.layers.test(k.layers)&&(m.pushLight(V),V.castShadow&&m.pushShadow(V))}),m.setupLights(_._useLegacyLights);let q=new Set;return A.traverse(function(V){let Ae=V.material;if(Ae)if(Array.isArray(Ae))for(let Fe=0;Fe<Ae.length;Fe++){let He=Ae[Fe];ft(He,W,V),q.add(He)}else ft(Ae,W,V),q.add(Ae)}),M.pop(),m=null,q},this.compileAsync=function(A,k,W=null){let q=this.compile(A,k,W);return new Promise(V=>{function Ae(){if(q.forEach(function(Fe){Te.get(Fe).currentProgram.isReady()&&q.delete(Fe)}),q.size===0){V(A);return}setTimeout(Ae,10)}j.get("KHR_parallel_shader_compile")!==null?Ae():setTimeout(Ae,10)})};let pt=null;function Yt(A){pt&&pt(A)}function un(){fn.stop()}function Mt(){fn.start()}let fn=new pd;fn.setAnimationLoop(Yt),typeof self<"u"&&fn.setContext(self),this.setAnimationLoop=function(A){pt=A,Qe.setAnimationLoop(A),A===null?fn.stop():fn.start()},Qe.addEventListener("sessionstart",un),Qe.addEventListener("sessionend",Mt),this.render=function(A,k){if(k!==void 0&&k.isCamera!==!0){console.error("THREE.WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(S===!0)return;A.matrixWorldAutoUpdate===!0&&A.updateMatrixWorld(),k.parent===null&&k.matrixWorldAutoUpdate===!0&&k.updateMatrixWorld(),Qe.enabled===!0&&Qe.isPresenting===!0&&(Qe.cameraAutoUpdate===!0&&Qe.updateCamera(k),k=Qe.getCamera()),A.isScene===!0&&A.onBeforeRender(_,A,k,w),m=ze.get(A,M.length),m.init(),M.push(m),Re.multiplyMatrices(k.projectionMatrix,k.matrixWorldInverse),Z.setFromProjectionMatrix(Re),Se=this.localClippingEnabled,le=qe.init(this.clippingPlanes,Se),y=we.get(A,p.length),y.init(),p.push(y),Qn(A,k,0,_.sortObjects),y.finish(),_.sortObjects===!0&&y.sort(ee,K),this.info.render.frame++,le===!0&&qe.beginShadows();let W=m.state.shadowsArray;if(re.render(W,A,k),le===!0&&qe.endShadows(),this.info.autoReset===!0&&this.info.reset(),it.render(y,A),m.setupLights(_._useLegacyLights),k.isArrayCamera){let q=k.cameras;for(let V=0,Ae=q.length;V<Ae;V++){let Fe=q[V];uu(y,A,Fe,Fe.viewport)}}else uu(y,A,k);w!==null&&(T.updateMultisampleRenderTarget(w),T.updateRenderTargetMipmap(w)),A.isScene===!0&&A.onAfterRender(_,A,k),Ue.resetDefaultState(),D=-1,b=null,M.pop(),M.length>0?m=M[M.length-1]:m=null,p.pop(),p.length>0?y=p[p.length-1]:y=null};function Qn(A,k,W,q){if(A.visible===!1)return;if(A.layers.test(k.layers)){if(A.isGroup)W=A.renderOrder;else if(A.isLOD)A.autoUpdate===!0&&A.update(k);else if(A.isLight)m.pushLight(A),A.castShadow&&m.pushShadow(A);else if(A.isSprite){if(!A.frustumCulled||Z.intersectsSprite(A)){q&&Ge.setFromMatrixPosition(A.matrixWorld).applyMatrix4(Re);let Fe=ne.update(A),He=A.material;He.visible&&y.push(A,Fe,He,W,Ge.z,null)}}else if((A.isMesh||A.isLine||A.isPoints)&&(!A.frustumCulled||Z.intersectsObject(A))){let Fe=ne.update(A),He=A.material;if(q&&(A.boundingSphere!==void 0?(A.boundingSphere===null&&A.computeBoundingSphere(),Ge.copy(A.boundingSphere.center)):(Fe.boundingSphere===null&&Fe.computeBoundingSphere(),Ge.copy(Fe.boundingSphere.center)),Ge.applyMatrix4(A.matrixWorld).applyMatrix4(Re)),Array.isArray(He)){let Xe=Fe.groups;for(let et=0,Ye=Xe.length;et<Ye;et++){let $e=Xe[et],Ut=He[$e.materialIndex];Ut&&Ut.visible&&y.push(A,Fe,Ut,W,Ge.z,$e)}}else He.visible&&y.push(A,Fe,He,W,Ge.z,null)}}let Ae=A.children;for(let Fe=0,He=Ae.length;Fe<He;Fe++)Qn(Ae[Fe],k,W,q)}function uu(A,k,W,q){let V=A.opaque,Ae=A.transmissive,Fe=A.transparent;m.setupLightsView(W),le===!0&&qe.setGlobalState(_.clippingPlanes,W),Ae.length>0&&Up(V,Ae,k,W),q&&Q.viewport(v.copy(q)),V.length>0&&No(V,k,W),Ae.length>0&&No(Ae,k,W),Fe.length>0&&No(Fe,k,W),Q.buffers.depth.setTest(!0),Q.buffers.depth.setMask(!0),Q.buffers.color.setMask(!0),Q.setPolygonOffset(!1)}function Up(A,k,W,q){if((W.isScene===!0?W.overrideMaterial:null)!==null)return;let Ae=fe.isWebGL2;Le===null&&(Le=new Kt(1,1,{generateMipmaps:!0,type:j.has("EXT_color_buffer_half_float")?Cn:Vi,minFilter:Yr,samples:Ae?4:0})),_.getDrawingBufferSize(ke),Ae?Le.setSize(ke.x,ke.y):Le.setSize(xa(ke.x),xa(ke.y));let Fe=_.getRenderTarget();_.setRenderTarget(Le),_.getClearColor(X),U=_.getClearAlpha(),U<1&&_.setClearColor(16777215,.5),_.clear();let He=_.toneMapping;_.toneMapping=Hi,No(A,W,q),T.updateMultisampleRenderTarget(Le),T.updateRenderTargetMipmap(Le);let Xe=!1;for(let et=0,Ye=k.length;et<Ye;et++){let $e=k[et],Ut=$e.object,Tn=$e.geometry,Zt=$e.material,pi=$e.group;if(Zt.side===mt&&Ut.layers.test(q.layers)){let Rt=Zt.side;Zt.side=Ht,Zt.needsUpdate=!0,fu(Ut,W,q,Tn,Zt,pi),Zt.side=Rt,Zt.needsUpdate=!0,Xe=!0}}Xe===!0&&(T.updateMultisampleRenderTarget(Le),T.updateRenderTargetMipmap(Le)),_.setRenderTarget(Fe),_.setClearColor(X,U),_.toneMapping=He}function No(A,k,W){let q=k.isScene===!0?k.overrideMaterial:null;for(let V=0,Ae=A.length;V<Ae;V++){let Fe=A[V],He=Fe.object,Xe=Fe.geometry,et=q===null?Fe.material:q,Ye=Fe.group;He.layers.test(W.layers)&&fu(He,k,W,Xe,et,Ye)}}function fu(A,k,W,q,V,Ae){A.onBeforeRender(_,k,W,q,V,Ae),A.modelViewMatrix.multiplyMatrices(W.matrixWorldInverse,A.matrixWorld),A.normalMatrix.getNormalMatrix(A.modelViewMatrix),V.onBeforeRender(_,k,W,q,A,Ae),V.transparent===!0&&V.side===mt&&V.forceSinglePass===!1?(V.side=Ht,V.needsUpdate=!0,_.renderBufferDirect(W,k,q,V,A,Ae),V.side=si,V.needsUpdate=!0,_.renderBufferDirect(W,k,q,V,A,Ae),V.side=mt):_.renderBufferDirect(W,k,q,V,A,Ae),A.onAfterRender(_,k,W,q,V,Ae)}function Oo(A,k,W){k.isScene!==!0&&(k=Ie);let q=Te.get(A),V=m.state.lights,Ae=m.state.shadowsArray,Fe=V.state.version,He=Pe.getParameters(A,V.state,Ae,k,W),Xe=Pe.getProgramCacheKey(He),et=q.programs;q.environment=A.isMeshStandardMaterial?k.environment:null,q.fog=k.fog,q.envMap=(A.isMeshStandardMaterial?H:E).get(A.envMap||q.environment),et===void 0&&(A.addEventListener("dispose",ge),et=new Map,q.programs=et);let Ye=et.get(Xe);if(Ye!==void 0){if(q.currentProgram===Ye&&q.lightsStateVersion===Fe)return pu(A,He),Ye}else He.uniforms=Pe.getUniforms(A),A.onBuild(W,He,_),A.onBeforeCompile(He,_),Ye=Pe.acquireProgram(He,Xe),et.set(Xe,Ye),q.uniforms=He.uniforms;let $e=q.uniforms;return(!A.isShaderMaterial&&!A.isRawShaderMaterial||A.clipping===!0)&&($e.clippingPlanes=qe.uniform),pu(A,He),q.needsLights=Fp(A),q.lightsStateVersion=Fe,q.needsLights&&($e.ambientLightColor.value=V.state.ambient,$e.lightProbe.value=V.state.probe,$e.directionalLights.value=V.state.directional,$e.directionalLightShadows.value=V.state.directionalShadow,$e.spotLights.value=V.state.spot,$e.spotLightShadows.value=V.state.spotShadow,$e.rectAreaLights.value=V.state.rectArea,$e.ltc_1.value=V.state.rectAreaLTC1,$e.ltc_2.value=V.state.rectAreaLTC2,$e.pointLights.value=V.state.point,$e.pointLightShadows.value=V.state.pointShadow,$e.hemisphereLights.value=V.state.hemi,$e.directionalShadowMap.value=V.state.directionalShadowMap,$e.directionalShadowMatrix.value=V.state.directionalShadowMatrix,$e.spotShadowMap.value=V.state.spotShadowMap,$e.spotLightMatrix.value=V.state.spotLightMatrix,$e.spotLightMap.value=V.state.spotLightMap,$e.pointShadowMap.value=V.state.pointShadowMap,$e.pointShadowMatrix.value=V.state.pointShadowMatrix),q.currentProgram=Ye,q.uniformsList=null,Ye}function du(A){if(A.uniformsList===null){let k=A.currentProgram.getUniforms();A.uniformsList=nr.seqWithValue(k.seq,A.uniforms)}return A.uniformsList}function pu(A,k){let W=Te.get(A);W.outputColorSpace=k.outputColorSpace,W.batching=k.batching,W.instancing=k.instancing,W.instancingColor=k.instancingColor,W.skinning=k.skinning,W.morphTargets=k.morphTargets,W.morphNormals=k.morphNormals,W.morphColors=k.morphColors,W.morphTargetsCount=k.morphTargetsCount,W.numClippingPlanes=k.numClippingPlanes,W.numIntersection=k.numClipIntersection,W.vertexAlphas=k.vertexAlphas,W.vertexTangents=k.vertexTangents,W.toneMapping=k.toneMapping}function Np(A,k,W,q,V){k.isScene!==!0&&(k=Ie),T.resetTextureUnits();let Ae=k.fog,Fe=q.isMeshStandardMaterial?k.environment:null,He=w===null?_.outputColorSpace:w.isXRRenderTarget===!0?w.texture.colorSpace:Ei,Xe=(q.isMeshStandardMaterial?H:E).get(q.envMap||Fe),et=q.vertexColors===!0&&!!W.attributes.color&&W.attributes.color.itemSize===4,Ye=!!W.attributes.tangent&&(!!q.normalMap||q.anisotropy>0),$e=!!W.morphAttributes.position,Ut=!!W.morphAttributes.normal,Tn=!!W.morphAttributes.color,Zt=Hi;q.toneMapped&&(w===null||w.isXRRenderTarget===!0)&&(Zt=_.toneMapping);let pi=W.morphAttributes.position||W.morphAttributes.normal||W.morphAttributes.color,Rt=pi!==void 0?pi.length:0,rt=Te.get(q),Nl=m.state.lights;if(le===!0&&(Se===!0||A!==b)){let Un=A===b&&q.id===D;qe.setState(q,A,Un)}let Lt=!1;q.version===rt.__version?(rt.needsLights&&rt.lightsStateVersion!==Nl.state.version||rt.outputColorSpace!==He||V.isBatchedMesh&&rt.batching===!1||!V.isBatchedMesh&&rt.batching===!0||V.isInstancedMesh&&rt.instancing===!1||!V.isInstancedMesh&&rt.instancing===!0||V.isSkinnedMesh&&rt.skinning===!1||!V.isSkinnedMesh&&rt.skinning===!0||V.isInstancedMesh&&rt.instancingColor===!0&&V.instanceColor===null||V.isInstancedMesh&&rt.instancingColor===!1&&V.instanceColor!==null||rt.envMap!==Xe||q.fog===!0&&rt.fog!==Ae||rt.numClippingPlanes!==void 0&&(rt.numClippingPlanes!==qe.numPlanes||rt.numIntersection!==qe.numIntersection)||rt.vertexAlphas!==et||rt.vertexTangents!==Ye||rt.morphTargets!==$e||rt.morphNormals!==Ut||rt.morphColors!==Tn||rt.toneMapping!==Zt||fe.isWebGL2===!0&&rt.morphTargetsCount!==Rt)&&(Lt=!0):(Lt=!0,rt.__version=q.version);let ts=rt.currentProgram;Lt===!0&&(ts=Oo(q,k,V));let mu=!1,Ir=!1,Ol=!1,Qt=ts.getUniforms(),ns=rt.uniforms;if(Q.useProgram(ts.program)&&(mu=!0,Ir=!0,Ol=!0),q.id!==D&&(D=q.id,Ir=!0),mu||b!==A){Qt.setValue(N,"projectionMatrix",A.projectionMatrix),Qt.setValue(N,"viewMatrix",A.matrixWorldInverse);let Un=Qt.map.cameraPosition;Un!==void 0&&Un.setValue(N,Ge.setFromMatrixPosition(A.matrixWorld)),fe.logarithmicDepthBuffer&&Qt.setValue(N,"logDepthBufFC",2/(Math.log(A.far+1)/Math.LN2)),(q.isMeshPhongMaterial||q.isMeshToonMaterial||q.isMeshLambertMaterial||q.isMeshBasicMaterial||q.isMeshStandardMaterial||q.isShaderMaterial)&&Qt.setValue(N,"isOrthographic",A.isOrthographicCamera===!0),b!==A&&(b=A,Ir=!0,Ol=!0)}if(V.isSkinnedMesh){Qt.setOptional(N,V,"bindMatrix"),Qt.setOptional(N,V,"bindMatrixInverse");let Un=V.skeleton;Un&&(fe.floatVertexTextures?(Un.boneTexture===null&&Un.computeBoneTexture(),Qt.setValue(N,"boneTexture",Un.boneTexture,T)):console.warn("THREE.WebGLRenderer: SkinnedMesh can only be used with WebGL 2. With WebGL 1 OES_texture_float and vertex textures support is required."))}V.isBatchedMesh&&(Qt.setOptional(N,V,"batchingTexture"),Qt.setValue(N,"batchingTexture",V._matricesTexture,T));let Fl=W.morphAttributes;if((Fl.position!==void 0||Fl.normal!==void 0||Fl.color!==void 0&&fe.isWebGL2===!0)&&I.update(V,W,ts),(Ir||rt.receiveShadow!==V.receiveShadow)&&(rt.receiveShadow=V.receiveShadow,Qt.setValue(N,"receiveShadow",V.receiveShadow)),q.isMeshGouraudMaterial&&q.envMap!==null&&(ns.envMap.value=Xe,ns.flipEnvMap.value=Xe.isCubeTexture&&Xe.isRenderTargetTexture===!1?-1:1),Ir&&(Qt.setValue(N,"toneMappingExposure",_.toneMappingExposure),rt.needsLights&&Op(ns,Ol),Ae&&q.fog===!0&&be.refreshFogUniforms(ns,Ae),be.refreshMaterialUniforms(ns,q,te,G,Le),nr.upload(N,du(rt),ns,T)),q.isShaderMaterial&&q.uniformsNeedUpdate===!0&&(nr.upload(N,du(rt),ns,T),q.uniformsNeedUpdate=!1),q.isSpriteMaterial&&Qt.setValue(N,"center",V.center),Qt.setValue(N,"modelViewMatrix",V.modelViewMatrix),Qt.setValue(N,"normalMatrix",V.normalMatrix),Qt.setValue(N,"modelMatrix",V.matrixWorld),q.isShaderMaterial||q.isRawShaderMaterial){let Un=q.uniformsGroups;for(let zl=0,zp=Un.length;zl<zp;zl++)if(fe.isWebGL2){let gu=Un[zl];st.update(gu,ts),st.bind(gu,ts)}else console.warn("THREE.WebGLRenderer: Uniform Buffer Objects can only be used with WebGL 2.")}return ts}function Op(A,k){A.ambientLightColor.needsUpdate=k,A.lightProbe.needsUpdate=k,A.directionalLights.needsUpdate=k,A.directionalLightShadows.needsUpdate=k,A.pointLights.needsUpdate=k,A.pointLightShadows.needsUpdate=k,A.spotLights.needsUpdate=k,A.spotLightShadows.needsUpdate=k,A.rectAreaLights.needsUpdate=k,A.hemisphereLights.needsUpdate=k}function Fp(A){return A.isMeshLambertMaterial||A.isMeshToonMaterial||A.isMeshPhongMaterial||A.isMeshStandardMaterial||A.isShadowMaterial||A.isShaderMaterial&&A.lights===!0}this.getActiveCubeFace=function(){return P},this.getActiveMipmapLevel=function(){return C},this.getRenderTarget=function(){return w},this.setRenderTargetTextures=function(A,k,W){Te.get(A.texture).__webglTexture=k,Te.get(A.depthTexture).__webglTexture=W;let q=Te.get(A);q.__hasExternalTextures=!0,q.__hasExternalTextures&&(q.__autoAllocateDepthBuffer=W===void 0,q.__autoAllocateDepthBuffer||j.has("WEBGL_multisampled_render_to_texture")===!0&&(console.warn("THREE.WebGLRenderer: Render-to-texture extension was disabled because an external texture was provided"),q.__useRenderToTexture=!1))},this.setRenderTargetFramebuffer=function(A,k){let W=Te.get(A);W.__webglFramebuffer=k,W.__useDefaultFramebuffer=k===void 0},this.setRenderTarget=function(A,k=0,W=0){w=A,P=k,C=W;let q=!0,V=null,Ae=!1,Fe=!1;if(A){let Xe=Te.get(A);Xe.__useDefaultFramebuffer!==void 0?(Q.bindFramebuffer(N.FRAMEBUFFER,null),q=!1):Xe.__webglFramebuffer===void 0?T.setupRenderTarget(A):Xe.__hasExternalTextures&&T.rebindTextures(A,Te.get(A.texture).__webglTexture,Te.get(A.depthTexture).__webglTexture);let et=A.texture;(et.isData3DTexture||et.isDataArrayTexture||et.isCompressedArrayTexture)&&(Fe=!0);let Ye=Te.get(A).__webglFramebuffer;A.isWebGLCubeRenderTarget?(Array.isArray(Ye[k])?V=Ye[k][W]:V=Ye[k],Ae=!0):fe.isWebGL2&&A.samples>0&&T.useMultisampledRTT(A)===!1?V=Te.get(A).__webglMultisampledFramebuffer:Array.isArray(Ye)?V=Ye[W]:V=Ye,v.copy(A.viewport),L.copy(A.scissor),F=A.scissorTest}else v.copy(ae).multiplyScalar(te).floor(),L.copy(ce).multiplyScalar(te).floor(),F=Ee;if(Q.bindFramebuffer(N.FRAMEBUFFER,V)&&fe.drawBuffers&&q&&Q.drawBuffers(A,V),Q.viewport(v),Q.scissor(L),Q.setScissorTest(F),Ae){let Xe=Te.get(A.texture);N.framebufferTexture2D(N.FRAMEBUFFER,N.COLOR_ATTACHMENT0,N.TEXTURE_CUBE_MAP_POSITIVE_X+k,Xe.__webglTexture,W)}else if(Fe){let Xe=Te.get(A.texture),et=k||0;N.framebufferTextureLayer(N.FRAMEBUFFER,N.COLOR_ATTACHMENT0,Xe.__webglTexture,W||0,et)}D=-1},this.readRenderTargetPixels=function(A,k,W,q,V,Ae,Fe){if(!(A&&A.isWebGLRenderTarget)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let He=Te.get(A).__webglFramebuffer;if(A.isWebGLCubeRenderTarget&&Fe!==void 0&&(He=He[Fe]),He){Q.bindFramebuffer(N.FRAMEBUFFER,He);try{let Xe=A.texture,et=Xe.format,Ye=Xe.type;if(et!==Zn&&de.convert(et)!==N.getParameter(N.IMPLEMENTATION_COLOR_READ_FORMAT)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}let $e=Ye===Cn&&(j.has("EXT_color_buffer_half_float")||fe.isWebGL2&&j.has("EXT_color_buffer_float"));if(Ye!==Vi&&de.convert(Ye)!==N.getParameter(N.IMPLEMENTATION_COLOR_READ_TYPE)&&!(Ye===zi&&(fe.isWebGL2||j.has("OES_texture_float")||j.has("WEBGL_color_buffer_float")))&&!$e){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}k>=0&&k<=A.width-q&&W>=0&&W<=A.height-V&&N.readPixels(k,W,q,V,de.convert(et),de.convert(Ye),Ae)}finally{let Xe=w!==null?Te.get(w).__webglFramebuffer:null;Q.bindFramebuffer(N.FRAMEBUFFER,Xe)}}},this.copyFramebufferToTexture=function(A,k,W=0){let q=Math.pow(2,-W),V=Math.floor(k.image.width*q),Ae=Math.floor(k.image.height*q);T.setTexture2D(k,0),N.copyTexSubImage2D(N.TEXTURE_2D,W,0,0,A.x,A.y,V,Ae),Q.unbindTexture()},this.copyTextureToTexture=function(A,k,W,q=0){let V=k.image.width,Ae=k.image.height,Fe=de.convert(W.format),He=de.convert(W.type);T.setTexture2D(W,0),N.pixelStorei(N.UNPACK_FLIP_Y_WEBGL,W.flipY),N.pixelStorei(N.UNPACK_PREMULTIPLY_ALPHA_WEBGL,W.premultiplyAlpha),N.pixelStorei(N.UNPACK_ALIGNMENT,W.unpackAlignment),k.isDataTexture?N.texSubImage2D(N.TEXTURE_2D,q,A.x,A.y,V,Ae,Fe,He,k.image.data):k.isCompressedTexture?N.compressedTexSubImage2D(N.TEXTURE_2D,q,A.x,A.y,k.mipmaps[0].width,k.mipmaps[0].height,Fe,k.mipmaps[0].data):N.texSubImage2D(N.TEXTURE_2D,q,A.x,A.y,Fe,He,k.image),q===0&&W.generateMipmaps&&N.generateMipmap(N.TEXTURE_2D),Q.unbindTexture()},this.copyTextureToTexture3D=function(A,k,W,q,V=0){if(_.isWebGL1Renderer){console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: can only be used with WebGL2.");return}let Ae=A.max.x-A.min.x+1,Fe=A.max.y-A.min.y+1,He=A.max.z-A.min.z+1,Xe=de.convert(q.format),et=de.convert(q.type),Ye;if(q.isData3DTexture)T.setTexture3D(q,0),Ye=N.TEXTURE_3D;else if(q.isDataArrayTexture||q.isCompressedArrayTexture)T.setTexture2DArray(q,0),Ye=N.TEXTURE_2D_ARRAY;else{console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: only supports THREE.DataTexture3D and THREE.DataTexture2DArray.");return}N.pixelStorei(N.UNPACK_FLIP_Y_WEBGL,q.flipY),N.pixelStorei(N.UNPACK_PREMULTIPLY_ALPHA_WEBGL,q.premultiplyAlpha),N.pixelStorei(N.UNPACK_ALIGNMENT,q.unpackAlignment);let $e=N.getParameter(N.UNPACK_ROW_LENGTH),Ut=N.getParameter(N.UNPACK_IMAGE_HEIGHT),Tn=N.getParameter(N.UNPACK_SKIP_PIXELS),Zt=N.getParameter(N.UNPACK_SKIP_ROWS),pi=N.getParameter(N.UNPACK_SKIP_IMAGES),Rt=W.isCompressedTexture?W.mipmaps[V]:W.image;N.pixelStorei(N.UNPACK_ROW_LENGTH,Rt.width),N.pixelStorei(N.UNPACK_IMAGE_HEIGHT,Rt.height),N.pixelStorei(N.UNPACK_SKIP_PIXELS,A.min.x),N.pixelStorei(N.UNPACK_SKIP_ROWS,A.min.y),N.pixelStorei(N.UNPACK_SKIP_IMAGES,A.min.z),W.isDataTexture||W.isData3DTexture?N.texSubImage3D(Ye,V,k.x,k.y,k.z,Ae,Fe,He,Xe,et,Rt.data):W.isCompressedArrayTexture?(console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: untested support for compressed srcTexture."),N.compressedTexSubImage3D(Ye,V,k.x,k.y,k.z,Ae,Fe,He,Xe,Rt.data)):N.texSubImage3D(Ye,V,k.x,k.y,k.z,Ae,Fe,He,Xe,et,Rt),N.pixelStorei(N.UNPACK_ROW_LENGTH,$e),N.pixelStorei(N.UNPACK_IMAGE_HEIGHT,Ut),N.pixelStorei(N.UNPACK_SKIP_PIXELS,Tn),N.pixelStorei(N.UNPACK_SKIP_ROWS,Zt),N.pixelStorei(N.UNPACK_SKIP_IMAGES,pi),V===0&&q.generateMipmaps&&N.generateMipmap(Ye),Q.unbindTexture()},this.initTexture=function(A){A.isCubeTexture?T.setTextureCube(A,0):A.isData3DTexture?T.setTexture3D(A,0):A.isDataArrayTexture||A.isCompressedArrayTexture?T.setTexture2DArray(A,0):T.setTexture2D(A,0),Q.unbindTexture()},this.resetState=function(){P=0,C=0,w=null,Q.reset(),Ue.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return Mi}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;let t=this.getContext();t.drawingBufferColorSpace=e===_h?"display-p3":"srgb",t.unpackColorSpace=gt.workingColorSpace===Ya?"display-p3":"srgb"}get outputEncoding(){return console.warn("THREE.WebGLRenderer: Property .outputEncoding has been removed. Use .outputColorSpace instead."),this.outputColorSpace===Dt?ds:ld}set outputEncoding(e){console.warn("THREE.WebGLRenderer: Property .outputEncoding has been removed. Use .outputColorSpace instead."),this.outputColorSpace=e===ds?Dt:Ei}get useLegacyLights(){return console.warn("THREE.WebGLRenderer: The property .useLegacyLights has been deprecated. Migrate your lighting according to the following guide: https://discourse.threejs.org/t/updates-to-lighting-in-three-js-r155/53733."),this._useLegacyLights}set useLegacyLights(e){console.warn("THREE.WebGLRenderer: The property .useLegacyLights has been deprecated. Migrate your lighting according to the following guide: https://discourse.threejs.org/t/updates-to-lighting-in-three-js-r155/53733."),this._useLegacyLights=e}},Gc=class extends Kr{};Gc.prototype.isWebGL1Renderer=!0;var hr=class extends jt{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(e,t){return super.copy(e,t),e.background!==null&&(this.background=e.background.clone()),e.environment!==null&&(this.environment=e.environment.clone()),e.fog!==null&&(this.fog=e.fog.clone()),this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,e.overrideMaterial!==null&&(this.overrideMaterial=e.overrideMaterial.clone()),this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){let t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),this.backgroundBlurriness>0&&(t.object.backgroundBlurriness=this.backgroundBlurriness),this.backgroundIntensity!==1&&(t.object.backgroundIntensity=this.backgroundIntensity),t}},Wc=class{constructor(e,t){this.isInterleavedBuffer=!0,this.array=e,this.stride=t,this.count=e!==void 0?e.length/t:0,this.usage=wc,this._updateRange={offset:0,count:-1},this.updateRanges=[],this.version=0,this.uuid=ii()}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}get updateRange(){return console.warn("THREE.InterleavedBuffer: updateRange() is deprecated and will be removed in r169. Use addUpdateRange() instead."),this._updateRange}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.array=new e.array.constructor(e.array),this.count=e.count,this.stride=e.stride,this.usage=e.usage,this}copyAt(e,t,i){e*=this.stride,i*=t.stride;for(let s=0,r=this.stride;s<r;s++)this.array[e+s]=t.array[i+s];return this}set(e,t=0){return this.array.set(e,t),this}clone(e){e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=ii()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=this.array.slice(0).buffer);let t=new this.array.constructor(e.arrayBuffers[this.array.buffer._uuid]),i=new this.constructor(t,this.stride);return i.setUsage(this.usage),i}onUpload(e){return this.onUploadCallback=e,this}toJSON(e){return e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=ii()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=Array.from(new Uint32Array(this.array.buffer))),{uuid:this.uuid,buffer:this.array.buffer._uuid,type:this.array.constructor.name,stride:this.stride}}},dn=new x,Ia=class n{constructor(e,t,i,s=!1){this.isInterleavedBufferAttribute=!0,this.name="",this.data=e,this.itemSize=t,this.offset=i,this.normalized=s}get count(){return this.data.count}get array(){return this.data.array}set needsUpdate(e){this.data.needsUpdate=e}applyMatrix4(e){for(let t=0,i=this.data.count;t<i;t++)dn.fromBufferAttribute(this,t),dn.applyMatrix4(e),this.setXYZ(t,dn.x,dn.y,dn.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)dn.fromBufferAttribute(this,t),dn.applyNormalMatrix(e),this.setXYZ(t,dn.x,dn.y,dn.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)dn.fromBufferAttribute(this,t),dn.transformDirection(e),this.setXYZ(t,dn.x,dn.y,dn.z);return this}setX(e,t){return this.normalized&&(t=vt(t,this.array)),this.data.array[e*this.data.stride+this.offset]=t,this}setY(e,t){return this.normalized&&(t=vt(t,this.array)),this.data.array[e*this.data.stride+this.offset+1]=t,this}setZ(e,t){return this.normalized&&(t=vt(t,this.array)),this.data.array[e*this.data.stride+this.offset+2]=t,this}setW(e,t){return this.normalized&&(t=vt(t,this.array)),this.data.array[e*this.data.stride+this.offset+3]=t,this}getX(e){let t=this.data.array[e*this.data.stride+this.offset];return this.normalized&&(t=ti(t,this.array)),t}getY(e){let t=this.data.array[e*this.data.stride+this.offset+1];return this.normalized&&(t=ti(t,this.array)),t}getZ(e){let t=this.data.array[e*this.data.stride+this.offset+2];return this.normalized&&(t=ti(t,this.array)),t}getW(e){let t=this.data.array[e*this.data.stride+this.offset+3];return this.normalized&&(t=ti(t,this.array)),t}setXY(e,t,i){return e=e*this.data.stride+this.offset,this.normalized&&(t=vt(t,this.array),i=vt(i,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this}setXYZ(e,t,i,s){return e=e*this.data.stride+this.offset,this.normalized&&(t=vt(t,this.array),i=vt(i,this.array),s=vt(s,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this.data.array[e+2]=s,this}setXYZW(e,t,i,s,r){return e=e*this.data.stride+this.offset,this.normalized&&(t=vt(t,this.array),i=vt(i,this.array),s=vt(s,this.array),r=vt(r,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this.data.array[e+2]=s,this.data.array[e+3]=r,this}clone(e){if(e===void 0){console.log("THREE.InterleavedBufferAttribute.clone(): Cloning an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let i=0;i<this.count;i++){let s=i*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)t.push(this.data.array[s+r])}return new sn(new this.array.constructor(t),this.itemSize,this.normalized)}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.clone(e)),new n(e.interleavedBuffers[this.data.uuid],this.itemSize,this.offset,this.normalized)}toJSON(e){if(e===void 0){console.log("THREE.InterleavedBufferAttribute.toJSON(): Serializing an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let i=0;i<this.count;i++){let s=i*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)t.push(this.data.array[s+r])}return{itemSize:this.itemSize,type:this.array.constructor.name,array:t,normalized:this.normalized}}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.toJSON(e)),{isInterleavedBufferAttribute:!0,itemSize:this.itemSize,data:this.data.uuid,offset:this.offset,normalized:this.normalized}}},ms=class extends oi{constructor(e){super(),this.isSpriteMaterial=!0,this.type="SpriteMaterial",this.color=new ye(16777215),this.map=null,this.alphaMap=null,this.rotation=0,this.sizeAttenuation=!0,this.transparent=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.alphaMap=e.alphaMap,this.rotation=e.rotation,this.sizeAttenuation=e.sizeAttenuation,this.fog=e.fog,this}},Zs,Or=new x,Js=new x,$s=new x,Ks=new J,Fr=new J,xd=new bt,ra=new x,zr=new x,oa=new x,zf=new J,pc=new J,Bf=new J,gs=class extends jt{constructor(e=new ms){if(super(),this.isSprite=!0,this.type="Sprite",Zs===void 0){Zs=new Et;let t=new Float32Array([-.5,-.5,0,0,0,.5,-.5,0,1,0,.5,.5,0,1,1,-.5,.5,0,0,1]),i=new Wc(t,5);Zs.setIndex([0,1,2,0,2,3]),Zs.setAttribute("position",new Ia(i,3,0,!1)),Zs.setAttribute("uv",new Ia(i,2,3,!1))}this.geometry=Zs,this.material=e,this.center=new J(.5,.5)}raycast(e,t){e.camera===null&&console.error('THREE.Sprite: "Raycaster.camera" needs to be set in order to raycast against sprites.'),Js.setFromMatrixScale(this.matrixWorld),xd.copy(e.camera.matrixWorld),this.modelViewMatrix.multiplyMatrices(e.camera.matrixWorldInverse,this.matrixWorld),$s.setFromMatrixPosition(this.modelViewMatrix),e.camera.isPerspectiveCamera&&this.material.sizeAttenuation===!1&&Js.multiplyScalar(-$s.z);let i=this.material.rotation,s,r;i!==0&&(r=Math.cos(i),s=Math.sin(i));let o=this.center;aa(ra.set(-.5,-.5,0),$s,o,Js,s,r),aa(zr.set(.5,-.5,0),$s,o,Js,s,r),aa(oa.set(.5,.5,0),$s,o,Js,s,r),zf.set(0,0),pc.set(1,0),Bf.set(1,1);let a=e.ray.intersectTriangle(ra,zr,oa,!1,Or);if(a===null&&(aa(zr.set(-.5,.5,0),$s,o,Js,s,r),pc.set(0,1),a=e.ray.intersectTriangle(ra,oa,zr,!1,Or),a===null))return;let l=e.ray.origin.distanceTo(Or);l<e.near||l>e.far||t.push({distance:l,point:Or.clone(),uv:hs.getInterpolation(Or,ra,zr,oa,zf,pc,Bf,new J),face:null,object:this})}copy(e,t){return super.copy(e,t),e.center!==void 0&&this.center.copy(e.center),this.material=e.material,this}};function aa(n,e,t,i,s,r){Ks.subVectors(n,t).addScalar(.5).multiply(i),s!==void 0?(Fr.x=r*Ks.x-s*Ks.y,Fr.y=s*Ks.x+r*Ks.y):Fr.copy(Ks),n.copy(e),n.x+=Fr.x,n.y+=Fr.y,n.applyMatrix4(xd)}var ur=class extends oi{constructor(e){super(),this.isLineBasicMaterial=!0,this.type="LineBasicMaterial",this.color=new ye(16777215),this.map=null,this.linewidth=1,this.linecap="round",this.linejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.linewidth=e.linewidth,this.linecap=e.linecap,this.linejoin=e.linejoin,this.fog=e.fog,this}},kf=new x,Hf=new x,Vf=new bt,mc=new ps,la=new or,La=class extends jt{constructor(e=new Et,t=new ur){super(),this.isLine=!0,this.type="Line",this.geometry=e,this.material=t,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,i=[0];for(let s=1,r=t.count;s<r;s++)kf.fromBufferAttribute(t,s-1),Hf.fromBufferAttribute(t,s),i[s]=i[s-1],i[s]+=kf.distanceTo(Hf);e.setAttribute("lineDistance",new Ze(i,1))}else console.warn("THREE.Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}raycast(e,t){let i=this.geometry,s=this.matrixWorld,r=e.params.Line.threshold,o=i.drawRange;if(i.boundingSphere===null&&i.computeBoundingSphere(),la.copy(i.boundingSphere),la.applyMatrix4(s),la.radius+=r,e.ray.intersectsSphere(la)===!1)return;Vf.copy(s).invert(),mc.copy(e.ray).applyMatrix4(Vf);let a=r/((this.scale.x+this.scale.y+this.scale.z)/3),l=a*a,c=new x,h=new x,f=new x,u=new x,d=this.isLineSegments?2:1,g=i.index,m=i.attributes.position;if(g!==null){let p=Math.max(0,o.start),M=Math.min(g.count,o.start+o.count);for(let _=p,S=M-1;_<S;_+=d){let P=g.getX(_),C=g.getX(_+1);if(c.fromBufferAttribute(m,P),h.fromBufferAttribute(m,C),mc.distanceSqToSegment(c,h,u,f)>l)continue;u.applyMatrix4(this.matrixWorld);let D=e.ray.origin.distanceTo(u);D<e.near||D>e.far||t.push({distance:D,point:f.clone().applyMatrix4(this.matrixWorld),index:_,face:null,faceIndex:null,object:this})}}else{let p=Math.max(0,o.start),M=Math.min(m.count,o.start+o.count);for(let _=p,S=M-1;_<S;_+=d){if(c.fromBufferAttribute(m,_),h.fromBufferAttribute(m,_+1),mc.distanceSqToSegment(c,h,u,f)>l)continue;u.applyMatrix4(this.matrixWorld);let C=e.ray.origin.distanceTo(u);C<e.near||C>e.far||t.push({distance:C,point:f.clone().applyMatrix4(this.matrixWorld),index:_,face:null,faceIndex:null,object:this})}}}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}};var ys=class extends Fn{constructor(e,t,i,s,r,o,a,l,c){super(e,t,i,s,r,o,a,l,c),this.isCanvasTexture=!0,this.needsUpdate=!0}},Bn=class{constructor(){this.type="Curve",this.arcLengthDivisions=200}getPoint(){return console.warn("THREE.Curve: .getPoint() not implemented."),null}getPointAt(e,t){let i=this.getUtoTmapping(e);return this.getPoint(i,t)}getPoints(e=5){let t=[];for(let i=0;i<=e;i++)t.push(this.getPoint(i/e));return t}getSpacedPoints(e=5){let t=[];for(let i=0;i<=e;i++)t.push(this.getPointAt(i/e));return t}getLength(){let e=this.getLengths();return e[e.length-1]}getLengths(e=this.arcLengthDivisions){if(this.cacheArcLengths&&this.cacheArcLengths.length===e+1&&!this.needsUpdate)return this.cacheArcLengths;this.needsUpdate=!1;let t=[],i,s=this.getPoint(0),r=0;t.push(0);for(let o=1;o<=e;o++)i=this.getPoint(o/e),r+=i.distanceTo(s),t.push(r),s=i;return this.cacheArcLengths=t,t}updateArcLengths(){this.needsUpdate=!0,this.getLengths()}getUtoTmapping(e,t){let i=this.getLengths(),s=0,r=i.length,o;t?o=t:o=e*i[r-1];let a=0,l=r-1,c;for(;a<=l;)if(s=Math.floor(a+(l-a)/2),c=i[s]-o,c<0)a=s+1;else if(c>0)l=s-1;else{l=s;break}if(s=l,i[s]===o)return s/(r-1);let h=i[s],u=i[s+1]-h,d=(o-h)/u;return(s+d)/(r-1)}getTangent(e,t){let s=e-1e-4,r=e+1e-4;s<0&&(s=0),r>1&&(r=1);let o=this.getPoint(s),a=this.getPoint(r),l=t||(o.isVector2?new J:new x);return l.copy(a).sub(o).normalize(),l}getTangentAt(e,t){let i=this.getUtoTmapping(e);return this.getTangent(i,t)}computeFrenetFrames(e,t){let i=new x,s=[],r=[],o=[],a=new x,l=new bt;for(let d=0;d<=e;d++){let g=d/e;s[d]=this.getTangentAt(g,new x)}r[0]=new x,o[0]=new x;let c=Number.MAX_VALUE,h=Math.abs(s[0].x),f=Math.abs(s[0].y),u=Math.abs(s[0].z);h<=c&&(c=h,i.set(1,0,0)),f<=c&&(c=f,i.set(0,1,0)),u<=c&&i.set(0,0,1),a.crossVectors(s[0],i).normalize(),r[0].crossVectors(s[0],a),o[0].crossVectors(s[0],r[0]);for(let d=1;d<=e;d++){if(r[d]=r[d-1].clone(),o[d]=o[d-1].clone(),a.crossVectors(s[d-1],s[d]),a.length()>Number.EPSILON){a.normalize();let g=Math.acos(Bt(s[d-1].dot(s[d]),-1,1));r[d].applyMatrix4(l.makeRotationAxis(a,g))}o[d].crossVectors(s[d],r[d])}if(t===!0){let d=Math.acos(Bt(r[0].dot(r[e]),-1,1));d/=e,s[0].dot(a.crossVectors(r[0],r[e]))>0&&(d=-d);for(let g=1;g<=e;g++)r[g].applyMatrix4(l.makeRotationAxis(s[g],d*g)),o[g].crossVectors(s[g],r[g])}return{tangents:s,normals:r,binormals:o}}clone(){return new this.constructor().copy(this)}copy(e){return this.arcLengthDivisions=e.arcLengthDivisions,this}toJSON(){let e={metadata:{version:4.6,type:"Curve",generator:"Curve.toJSON"}};return e.arcLengthDivisions=this.arcLengthDivisions,e.type=this.type,e}fromJSON(e){return this.arcLengthDivisions=e.arcLengthDivisions,this}},jr=class extends Bn{constructor(e=0,t=0,i=1,s=1,r=0,o=Math.PI*2,a=!1,l=0){super(),this.isEllipseCurve=!0,this.type="EllipseCurve",this.aX=e,this.aY=t,this.xRadius=i,this.yRadius=s,this.aStartAngle=r,this.aEndAngle=o,this.aClockwise=a,this.aRotation=l}getPoint(e,t){let i=t||new J,s=Math.PI*2,r=this.aEndAngle-this.aStartAngle,o=Math.abs(r)<Number.EPSILON;for(;r<0;)r+=s;for(;r>s;)r-=s;r<Number.EPSILON&&(o?r=0:r=s),this.aClockwise===!0&&!o&&(r===s?r=-s:r=r-s);let a=this.aStartAngle+e*r,l=this.aX+this.xRadius*Math.cos(a),c=this.aY+this.yRadius*Math.sin(a);if(this.aRotation!==0){let h=Math.cos(this.aRotation),f=Math.sin(this.aRotation),u=l-this.aX,d=c-this.aY;l=u*h-d*f+this.aX,c=u*f+d*h+this.aY}return i.set(l,c)}copy(e){return super.copy(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}toJSON(){let e=super.toJSON();return e.aX=this.aX,e.aY=this.aY,e.xRadius=this.xRadius,e.yRadius=this.yRadius,e.aStartAngle=this.aStartAngle,e.aEndAngle=this.aEndAngle,e.aClockwise=this.aClockwise,e.aRotation=this.aRotation,e}fromJSON(e){return super.fromJSON(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}},Xc=class extends jr{constructor(e,t,i,s,r,o){super(e,t,i,i,s,r,o),this.isArcCurve=!0,this.type="ArcCurve"}};function Mh(){let n=0,e=0,t=0,i=0;function s(r,o,a,l){n=r,e=a,t=-3*r+3*o-2*a-l,i=2*r-2*o+a+l}return{initCatmullRom:function(r,o,a,l,c){s(o,a,c*(a-r),c*(l-o))},initNonuniformCatmullRom:function(r,o,a,l,c,h,f){let u=(o-r)/c-(a-r)/(c+h)+(a-o)/h,d=(a-o)/h-(l-o)/(h+f)+(l-a)/f;u*=h,d*=h,s(o,a,u,d)},calc:function(r){let o=r*r,a=o*r;return n+e*r+t*o+i*a}}}var ca=new x,gc=new Mh,yc=new Mh,_c=new Mh,Wi=class extends Bn{constructor(e=[],t=!1,i="centripetal",s=.5){super(),this.isCatmullRomCurve3=!0,this.type="CatmullRomCurve3",this.points=e,this.closed=t,this.curveType=i,this.tension=s}getPoint(e,t=new x){let i=t,s=this.points,r=s.length,o=(r-(this.closed?0:1))*e,a=Math.floor(o),l=o-a;this.closed?a+=a>0?0:(Math.floor(Math.abs(a)/r)+1)*r:l===0&&a===r-1&&(a=r-2,l=1);let c,h;this.closed||a>0?c=s[(a-1)%r]:(ca.subVectors(s[0],s[1]).add(s[0]),c=ca);let f=s[a%r],u=s[(a+1)%r];if(this.closed||a+2<r?h=s[(a+2)%r]:(ca.subVectors(s[r-1],s[r-2]).add(s[r-1]),h=ca),this.curveType==="centripetal"||this.curveType==="chordal"){let d=this.curveType==="chordal"?.5:.25,g=Math.pow(c.distanceToSquared(f),d),y=Math.pow(f.distanceToSquared(u),d),m=Math.pow(u.distanceToSquared(h),d);y<1e-4&&(y=1),g<1e-4&&(g=y),m<1e-4&&(m=y),gc.initNonuniformCatmullRom(c.x,f.x,u.x,h.x,g,y,m),yc.initNonuniformCatmullRom(c.y,f.y,u.y,h.y,g,y,m),_c.initNonuniformCatmullRom(c.z,f.z,u.z,h.z,g,y,m)}else this.curveType==="catmullrom"&&(gc.initCatmullRom(c.x,f.x,u.x,h.x,this.tension),yc.initCatmullRom(c.y,f.y,u.y,h.y,this.tension),_c.initCatmullRom(c.z,f.z,u.z,h.z,this.tension));return i.set(gc.calc(l),yc.calc(l),_c.calc(l)),i}copy(e){super.copy(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(s.clone())}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,i=this.points.length;t<i;t++){let s=this.points[t];e.points.push(s.toArray())}return e.closed=this.closed,e.curveType=this.curveType,e.tension=this.tension,e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(new x().fromArray(s))}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}};function Gf(n,e,t,i,s){let r=(i-e)*.5,o=(s-t)*.5,a=n*n,l=n*a;return(2*t-2*i+r+o)*l+(-3*t+3*i-2*r-o)*a+r*n+t}function Fv(n,e){let t=1-n;return t*t*e}function zv(n,e){return 2*(1-n)*n*e}function Bv(n,e){return n*n*e}function Wr(n,e,t,i){return Fv(n,e)+zv(n,t)+Bv(n,i)}function kv(n,e){let t=1-n;return t*t*t*e}function Hv(n,e){let t=1-n;return 3*t*t*n*e}function Vv(n,e){return 3*(1-n)*n*n*e}function Gv(n,e){return n*n*n*e}function Xr(n,e,t,i,s){return kv(n,e)+Hv(n,t)+Vv(n,i)+Gv(n,s)}var Da=class extends Bn{constructor(e=new J,t=new J,i=new J,s=new J){super(),this.isCubicBezierCurve=!0,this.type="CubicBezierCurve",this.v0=e,this.v1=t,this.v2=i,this.v3=s}getPoint(e,t=new J){let i=t,s=this.v0,r=this.v1,o=this.v2,a=this.v3;return i.set(Xr(e,s.x,r.x,o.x,a.x),Xr(e,s.y,r.y,o.y,a.y)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},qc=class extends Bn{constructor(e=new x,t=new x,i=new x,s=new x){super(),this.isCubicBezierCurve3=!0,this.type="CubicBezierCurve3",this.v0=e,this.v1=t,this.v2=i,this.v3=s}getPoint(e,t=new x){let i=t,s=this.v0,r=this.v1,o=this.v2,a=this.v3;return i.set(Xr(e,s.x,r.x,o.x,a.x),Xr(e,s.y,r.y,o.y,a.y),Xr(e,s.z,r.z,o.z,a.z)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},Ua=class extends Bn{constructor(e=new J,t=new J){super(),this.isLineCurve=!0,this.type="LineCurve",this.v1=e,this.v2=t}getPoint(e,t=new J){let i=t;return e===1?i.copy(this.v2):(i.copy(this.v2).sub(this.v1),i.multiplyScalar(e).add(this.v1)),i}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new J){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Yc=class extends Bn{constructor(e=new x,t=new x){super(),this.isLineCurve3=!0,this.type="LineCurve3",this.v1=e,this.v2=t}getPoint(e,t=new x){let i=t;return e===1?i.copy(this.v2):(i.copy(this.v2).sub(this.v1),i.multiplyScalar(e).add(this.v1)),i}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new x){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Na=class extends Bn{constructor(e=new J,t=new J,i=new J){super(),this.isQuadraticBezierCurve=!0,this.type="QuadraticBezierCurve",this.v0=e,this.v1=t,this.v2=i}getPoint(e,t=new J){let i=t,s=this.v0,r=this.v1,o=this.v2;return i.set(Wr(e,s.x,r.x,o.x),Wr(e,s.y,r.y,o.y)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Oa=class extends Bn{constructor(e=new x,t=new x,i=new x){super(),this.isQuadraticBezierCurve3=!0,this.type="QuadraticBezierCurve3",this.v0=e,this.v1=t,this.v2=i}getPoint(e,t=new x){let i=t,s=this.v0,r=this.v1,o=this.v2;return i.set(Wr(e,s.x,r.x,o.x),Wr(e,s.y,r.y,o.y),Wr(e,s.z,r.z,o.z)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Fa=class extends Bn{constructor(e=[]){super(),this.isSplineCurve=!0,this.type="SplineCurve",this.points=e}getPoint(e,t=new J){let i=t,s=this.points,r=(s.length-1)*e,o=Math.floor(r),a=r-o,l=s[o===0?o:o-1],c=s[o],h=s[o>s.length-2?s.length-1:o+1],f=s[o>s.length-3?s.length-1:o+2];return i.set(Gf(a,l.x,c.x,h.x,f.x),Gf(a,l.y,c.y,h.y,f.y)),i}copy(e){super.copy(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(s.clone())}return this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,i=this.points.length;t<i;t++){let s=this.points[t];e.points.push(s.toArray())}return e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(new J().fromArray(s))}return this}},za=Object.freeze({__proto__:null,ArcCurve:Xc,CatmullRomCurve3:Wi,CubicBezierCurve:Da,CubicBezierCurve3:qc,EllipseCurve:jr,LineCurve:Ua,LineCurve3:Yc,QuadraticBezierCurve:Na,QuadraticBezierCurve3:Oa,SplineCurve:Fa}),Zc=class extends Bn{constructor(){super(),this.type="CurvePath",this.curves=[],this.autoClose=!1}add(e){this.curves.push(e)}closePath(){let e=this.curves[0].getPoint(0),t=this.curves[this.curves.length-1].getPoint(1);if(!e.equals(t)){let i=e.isVector2===!0?"LineCurve":"LineCurve3";this.curves.push(new za[i](t,e))}return this}getPoint(e,t){let i=e*this.getLength(),s=this.getCurveLengths(),r=0;for(;r<s.length;){if(s[r]>=i){let o=s[r]-i,a=this.curves[r],l=a.getLength(),c=l===0?0:1-o/l;return a.getPointAt(c,t)}r++}return null}getLength(){let e=this.getCurveLengths();return e[e.length-1]}updateArcLengths(){this.needsUpdate=!0,this.cacheLengths=null,this.getCurveLengths()}getCurveLengths(){if(this.cacheLengths&&this.cacheLengths.length===this.curves.length)return this.cacheLengths;let e=[],t=0;for(let i=0,s=this.curves.length;i<s;i++)t+=this.curves[i].getLength(),e.push(t);return this.cacheLengths=e,e}getSpacedPoints(e=40){let t=[];for(let i=0;i<=e;i++)t.push(this.getPoint(i/e));return this.autoClose&&t.push(t[0]),t}getPoints(e=12){let t=[],i;for(let s=0,r=this.curves;s<r.length;s++){let o=r[s],a=o.isEllipseCurve?e*2:o.isLineCurve||o.isLineCurve3?1:o.isSplineCurve?e*o.points.length:e,l=o.getPoints(a);for(let c=0;c<l.length;c++){let h=l[c];i&&i.equals(h)||(t.push(h),i=h)}}return this.autoClose&&t.length>1&&!t[t.length-1].equals(t[0])&&t.push(t[0]),t}copy(e){super.copy(e),this.curves=[];for(let t=0,i=e.curves.length;t<i;t++){let s=e.curves[t];this.curves.push(s.clone())}return this.autoClose=e.autoClose,this}toJSON(){let e=super.toJSON();e.autoClose=this.autoClose,e.curves=[];for(let t=0,i=this.curves.length;t<i;t++){let s=this.curves[t];e.curves.push(s.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.autoClose=e.autoClose,this.curves=[];for(let t=0,i=e.curves.length;t<i;t++){let s=e.curves[t];this.curves.push(new za[s.type]().fromJSON(s))}return this}},Xi=class extends Zc{constructor(e){super(),this.type="Path",this.currentPoint=new J,e&&this.setFromPoints(e)}setFromPoints(e){this.moveTo(e[0].x,e[0].y);for(let t=1,i=e.length;t<i;t++)this.lineTo(e[t].x,e[t].y);return this}moveTo(e,t){return this.currentPoint.set(e,t),this}lineTo(e,t){let i=new Ua(this.currentPoint.clone(),new J(e,t));return this.curves.push(i),this.currentPoint.set(e,t),this}quadraticCurveTo(e,t,i,s){let r=new Na(this.currentPoint.clone(),new J(e,t),new J(i,s));return this.curves.push(r),this.currentPoint.set(i,s),this}bezierCurveTo(e,t,i,s,r,o){let a=new Da(this.currentPoint.clone(),new J(e,t),new J(i,s),new J(r,o));return this.curves.push(a),this.currentPoint.set(r,o),this}splineThru(e){let t=[this.currentPoint.clone()].concat(e),i=new Fa(t);return this.curves.push(i),this.currentPoint.copy(e[e.length-1]),this}arc(e,t,i,s,r,o){let a=this.currentPoint.x,l=this.currentPoint.y;return this.absarc(e+a,t+l,i,s,r,o),this}absarc(e,t,i,s,r,o){return this.absellipse(e,t,i,i,s,r,o),this}ellipse(e,t,i,s,r,o,a,l){let c=this.currentPoint.x,h=this.currentPoint.y;return this.absellipse(e+c,t+h,i,s,r,o,a,l),this}absellipse(e,t,i,s,r,o,a,l){let c=new jr(e,t,i,s,r,o,a,l);if(this.curves.length>0){let f=c.getPoint(0);f.equals(this.currentPoint)||this.lineTo(f.x,f.y)}this.curves.push(c);let h=c.getPoint(1);return this.currentPoint.copy(h),this}copy(e){return super.copy(e),this.currentPoint.copy(e.currentPoint),this}toJSON(){let e=super.toJSON();return e.currentPoint=this.currentPoint.toArray(),e}fromJSON(e){return super.fromJSON(e),this.currentPoint.fromArray(e.currentPoint),this}},Qr=class n extends Et{constructor(e=[new J(0,-.5),new J(.5,0),new J(0,.5)],t=12,i=0,s=Math.PI*2){super(),this.type="LatheGeometry",this.parameters={points:e,segments:t,phiStart:i,phiLength:s},t=Math.floor(t),s=Bt(s,0,Math.PI*2);let r=[],o=[],a=[],l=[],c=[],h=1/t,f=new x,u=new J,d=new x,g=new x,y=new x,m=0,p=0;for(let M=0;M<=e.length-1;M++)switch(M){case 0:m=e[M+1].x-e[M].x,p=e[M+1].y-e[M].y,d.x=p*1,d.y=-m,d.z=p*0,y.copy(d),d.normalize(),l.push(d.x,d.y,d.z);break;case e.length-1:l.push(y.x,y.y,y.z);break;default:m=e[M+1].x-e[M].x,p=e[M+1].y-e[M].y,d.x=p*1,d.y=-m,d.z=p*0,g.copy(d),d.x+=y.x,d.y+=y.y,d.z+=y.z,d.normalize(),l.push(d.x,d.y,d.z),y.copy(g)}for(let M=0;M<=t;M++){let _=i+M*h*s,S=Math.sin(_),P=Math.cos(_);for(let C=0;C<=e.length-1;C++){f.x=e[C].x*S,f.y=e[C].y,f.z=e[C].x*P,o.push(f.x,f.y,f.z),u.x=M/t,u.y=C/(e.length-1),a.push(u.x,u.y);let w=l[3*C+0]*S,D=l[3*C+1],b=l[3*C+0]*P;c.push(w,D,b)}}for(let M=0;M<t;M++)for(let _=0;_<e.length-1;_++){let S=_+M*e.length,P=S,C=S+e.length,w=S+e.length+1,D=S+1;r.push(P,C,D),r.push(w,D,C)}this.setIndex(r),this.setAttribute("position",new Ze(o,3)),this.setAttribute("uv",new Ze(a,2)),this.setAttribute("normal",new Ze(c,3))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.points,e.segments,e.phiStart,e.phiLength)}},Ti=class n extends Qr{constructor(e=1,t=1,i=4,s=8){let r=new Xi;r.absarc(0,-t/2,e,Math.PI*1.5,0),r.absarc(0,t/2,e,0,Math.PI*.5),super(r.getPoints(i),s),this.type="CapsuleGeometry",this.parameters={radius:e,length:t,capSegments:i,radialSegments:s}}static fromJSON(e){return new n(e.radius,e.length,e.capSegments,e.radialSegments)}},wi=class n extends Et{constructor(e=1,t=32,i=0,s=Math.PI*2){super(),this.type="CircleGeometry",this.parameters={radius:e,segments:t,thetaStart:i,thetaLength:s},t=Math.max(3,t);let r=[],o=[],a=[],l=[],c=new x,h=new J;o.push(0,0,0),a.push(0,0,1),l.push(.5,.5);for(let f=0,u=3;f<=t;f++,u+=3){let d=i+f/t*s;c.x=e*Math.cos(d),c.y=e*Math.sin(d),o.push(c.x,c.y,c.z),a.push(0,0,1),h.x=(o[u]/e+1)/2,h.y=(o[u+1]/e+1)/2,l.push(h.x,h.y)}for(let f=1;f<=t;f++)r.push(f,f+1,0);this.setIndex(r),this.setAttribute("position",new Ze(o,3)),this.setAttribute("normal",new Ze(a,3)),this.setAttribute("uv",new Ze(l,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.segments,e.thetaStart,e.thetaLength)}},Je=class n extends Et{constructor(e=1,t=1,i=1,s=32,r=1,o=!1,a=0,l=Math.PI*2){super(),this.type="CylinderGeometry",this.parameters={radiusTop:e,radiusBottom:t,height:i,radialSegments:s,heightSegments:r,openEnded:o,thetaStart:a,thetaLength:l};let c=this;s=Math.floor(s),r=Math.floor(r);let h=[],f=[],u=[],d=[],g=0,y=[],m=i/2,p=0;M(),o===!1&&(e>0&&_(!0),t>0&&_(!1)),this.setIndex(h),this.setAttribute("position",new Ze(f,3)),this.setAttribute("normal",new Ze(u,3)),this.setAttribute("uv",new Ze(d,2));function M(){let S=new x,P=new x,C=0,w=(t-e)/i;for(let D=0;D<=r;D++){let b=[],v=D/r,L=v*(t-e)+e;for(let F=0;F<=s;F++){let X=F/s,U=X*l+a,B=Math.sin(U),G=Math.cos(U);P.x=L*B,P.y=-v*i+m,P.z=L*G,f.push(P.x,P.y,P.z),S.set(B,w,G).normalize(),u.push(S.x,S.y,S.z),d.push(X,1-v),b.push(g++)}y.push(b)}for(let D=0;D<s;D++)for(let b=0;b<r;b++){let v=y[b][D],L=y[b+1][D],F=y[b+1][D+1],X=y[b][D+1];h.push(v,L,X),h.push(L,F,X),C+=6}c.addGroup(p,C,0),p+=C}function _(S){let P=g,C=new J,w=new x,D=0,b=S===!0?e:t,v=S===!0?1:-1;for(let F=1;F<=s;F++)f.push(0,m*v,0),u.push(0,v,0),d.push(.5,.5),g++;let L=g;for(let F=0;F<=s;F++){let U=F/s*l+a,B=Math.cos(U),G=Math.sin(U);w.x=b*G,w.y=m*v,w.z=b*B,f.push(w.x,w.y,w.z),u.push(0,v,0),C.x=B*.5+.5,C.y=G*.5*v+.5,d.push(C.x,C.y),g++}for(let F=0;F<s;F++){let X=P+F,U=L+F;S===!0?h.push(U,U+1,X):h.push(U+1,U,X),D+=3}c.addGroup(p,D,S===!0?1:2),p+=D}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radiusTop,e.radiusBottom,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}},Ai=class n extends Je{constructor(e=1,t=1,i=32,s=1,r=!1,o=0,a=Math.PI*2){super(0,e,t,i,s,r,o,a),this.type="ConeGeometry",this.parameters={radius:e,height:t,radialSegments:i,heightSegments:s,openEnded:r,thetaStart:o,thetaLength:a}}static fromJSON(e){return new n(e.radius,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}},Jc=class n extends Et{constructor(e=[],t=[],i=1,s=0){super(),this.type="PolyhedronGeometry",this.parameters={vertices:e,indices:t,radius:i,detail:s};let r=[],o=[];a(s),c(i),h(),this.setAttribute("position",new Ze(r,3)),this.setAttribute("normal",new Ze(r.slice(),3)),this.setAttribute("uv",new Ze(o,2)),s===0?this.computeVertexNormals():this.normalizeNormals();function a(M){let _=new x,S=new x,P=new x;for(let C=0;C<t.length;C+=3)d(t[C+0],_),d(t[C+1],S),d(t[C+2],P),l(_,S,P,M)}function l(M,_,S,P){let C=P+1,w=[];for(let D=0;D<=C;D++){w[D]=[];let b=M.clone().lerp(S,D/C),v=_.clone().lerp(S,D/C),L=C-D;for(let F=0;F<=L;F++)F===0&&D===C?w[D][F]=b:w[D][F]=b.clone().lerp(v,F/L)}for(let D=0;D<C;D++)for(let b=0;b<2*(C-D)-1;b++){let v=Math.floor(b/2);b%2===0?(u(w[D][v+1]),u(w[D+1][v]),u(w[D][v])):(u(w[D][v+1]),u(w[D+1][v+1]),u(w[D+1][v]))}}function c(M){let _=new x;for(let S=0;S<r.length;S+=3)_.x=r[S+0],_.y=r[S+1],_.z=r[S+2],_.normalize().multiplyScalar(M),r[S+0]=_.x,r[S+1]=_.y,r[S+2]=_.z}function h(){let M=new x;for(let _=0;_<r.length;_+=3){M.x=r[_+0],M.y=r[_+1],M.z=r[_+2];let S=m(M)/2/Math.PI+.5,P=p(M)/Math.PI+.5;o.push(S,1-P)}g(),f()}function f(){for(let M=0;M<o.length;M+=6){let _=o[M+0],S=o[M+2],P=o[M+4],C=Math.max(_,S,P),w=Math.min(_,S,P);C>.9&&w<.1&&(_<.2&&(o[M+0]+=1),S<.2&&(o[M+2]+=1),P<.2&&(o[M+4]+=1))}}function u(M){r.push(M.x,M.y,M.z)}function d(M,_){let S=M*3;_.x=e[S+0],_.y=e[S+1],_.z=e[S+2]}function g(){let M=new x,_=new x,S=new x,P=new x,C=new J,w=new J,D=new J;for(let b=0,v=0;b<r.length;b+=9,v+=6){M.set(r[b+0],r[b+1],r[b+2]),_.set(r[b+3],r[b+4],r[b+5]),S.set(r[b+6],r[b+7],r[b+8]),C.set(o[v+0],o[v+1]),w.set(o[v+2],o[v+3]),D.set(o[v+4],o[v+5]),P.copy(M).add(_).add(S).divideScalar(3);let L=m(P);y(C,v+0,M,L),y(w,v+2,_,L),y(D,v+4,S,L)}}function y(M,_,S,P){P<0&&M.x===1&&(o[_]=M.x-1),S.x===0&&S.z===0&&(o[_]=P/2/Math.PI+.5)}function m(M){return Math.atan2(M.z,-M.x)}function p(M){return Math.atan2(-M.y,Math.sqrt(M.x*M.x+M.z*M.z))}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.vertices,e.indices,e.radius,e.details)}};var gn=class extends Xi{constructor(e){super(e),this.uuid=ii(),this.type="Shape",this.holes=[]}getPointsHoles(e){let t=[];for(let i=0,s=this.holes.length;i<s;i++)t[i]=this.holes[i].getPoints(e);return t}extractPoints(e){return{shape:this.getPoints(e),holes:this.getPointsHoles(e)}}copy(e){super.copy(e),this.holes=[];for(let t=0,i=e.holes.length;t<i;t++){let s=e.holes[t];this.holes.push(s.clone())}return this}toJSON(){let e=super.toJSON();e.uuid=this.uuid,e.holes=[];for(let t=0,i=this.holes.length;t<i;t++){let s=this.holes[t];e.holes.push(s.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.uuid=e.uuid,this.holes=[];for(let t=0,i=e.holes.length;t<i;t++){let s=e.holes[t];this.holes.push(new Xi().fromJSON(s))}return this}},Wv={triangulate:function(n,e,t=2){let i=e&&e.length,s=i?e[0]*t:n.length,r=Md(n,0,s,t,!0),o=[];if(!r||r.next===r.prev)return o;let a,l,c,h,f,u,d;if(i&&(r=Jv(n,e,r,t)),n.length>80*t){a=c=n[0],l=h=n[1];for(let g=t;g<s;g+=t)f=n[g],u=n[g+1],f<a&&(a=f),u<l&&(l=u),f>c&&(c=f),u>h&&(h=u);d=Math.max(c-a,h-l),d=d!==0?32767/d:0}return eo(r,o,t,a,l,d,0),o}};function Md(n,e,t,i,s){let r,o;if(s===ox(n,e,t,i)>0)for(r=e;r<t;r+=i)o=Wf(r,n[r],n[r+1],o);else for(r=t-i;r>=e;r-=i)o=Wf(r,n[r],n[r+1],o);return o&&$a(o,o.next)&&(no(o),o=o.next),o}function _s(n,e){if(!n)return n;e||(e=n);let t=n,i;do if(i=!1,!t.steiner&&($a(t,t.next)||Ct(t.prev,t,t.next)===0)){if(no(t),t=e=t.prev,t===t.next)break;i=!0}else t=t.next;while(i||t!==e);return e}function eo(n,e,t,i,s,r,o){if(!n)return;!o&&r&&ex(n,i,s,r);let a=n,l,c;for(;n.prev!==n.next;){if(l=n.prev,c=n.next,r?qv(n,i,s,r):Xv(n)){e.push(l.i/t|0),e.push(n.i/t|0),e.push(c.i/t|0),no(n),n=c.next,a=c.next;continue}if(n=c,n===a){o?o===1?(n=Yv(_s(n),e,t),eo(n,e,t,i,s,r,2)):o===2&&Zv(n,e,t,i,s,r):eo(_s(n),e,t,i,s,r,1);break}}}function Xv(n){let e=n.prev,t=n,i=n.next;if(Ct(e,t,i)>=0)return!1;let s=e.x,r=t.x,o=i.x,a=e.y,l=t.y,c=i.y,h=s<r?s<o?s:o:r<o?r:o,f=a<l?a<c?a:c:l<c?l:c,u=s>r?s>o?s:o:r>o?r:o,d=a>l?a>c?a:c:l>c?l:c,g=i.next;for(;g!==e;){if(g.x>=h&&g.x<=u&&g.y>=f&&g.y<=d&&er(s,a,r,l,o,c,g.x,g.y)&&Ct(g.prev,g,g.next)>=0)return!1;g=g.next}return!0}function qv(n,e,t,i){let s=n.prev,r=n,o=n.next;if(Ct(s,r,o)>=0)return!1;let a=s.x,l=r.x,c=o.x,h=s.y,f=r.y,u=o.y,d=a<l?a<c?a:c:l<c?l:c,g=h<f?h<u?h:u:f<u?f:u,y=a>l?a>c?a:c:l>c?l:c,m=h>f?h>u?h:u:f>u?f:u,p=$c(d,g,e,t,i),M=$c(y,m,e,t,i),_=n.prevZ,S=n.nextZ;for(;_&&_.z>=p&&S&&S.z<=M;){if(_.x>=d&&_.x<=y&&_.y>=g&&_.y<=m&&_!==s&&_!==o&&er(a,h,l,f,c,u,_.x,_.y)&&Ct(_.prev,_,_.next)>=0||(_=_.prevZ,S.x>=d&&S.x<=y&&S.y>=g&&S.y<=m&&S!==s&&S!==o&&er(a,h,l,f,c,u,S.x,S.y)&&Ct(S.prev,S,S.next)>=0))return!1;S=S.nextZ}for(;_&&_.z>=p;){if(_.x>=d&&_.x<=y&&_.y>=g&&_.y<=m&&_!==s&&_!==o&&er(a,h,l,f,c,u,_.x,_.y)&&Ct(_.prev,_,_.next)>=0)return!1;_=_.prevZ}for(;S&&S.z<=M;){if(S.x>=d&&S.x<=y&&S.y>=g&&S.y<=m&&S!==s&&S!==o&&er(a,h,l,f,c,u,S.x,S.y)&&Ct(S.prev,S,S.next)>=0)return!1;S=S.nextZ}return!0}function Yv(n,e,t){let i=n;do{let s=i.prev,r=i.next.next;!$a(s,r)&&bd(s,i,i.next,r)&&to(s,r)&&to(r,s)&&(e.push(s.i/t|0),e.push(i.i/t|0),e.push(r.i/t|0),no(i),no(i.next),i=n=r),i=i.next}while(i!==n);return _s(i)}function Zv(n,e,t,i,s,r){let o=n;do{let a=o.next.next;for(;a!==o.prev;){if(o.i!==a.i&&ix(o,a)){let l=Ed(o,a);o=_s(o,o.next),l=_s(l,l.next),eo(o,e,t,i,s,r,0),eo(l,e,t,i,s,r,0);return}a=a.next}o=o.next}while(o!==n)}function Jv(n,e,t,i){let s=[],r,o,a,l,c;for(r=0,o=e.length;r<o;r++)a=e[r]*i,l=r<o-1?e[r+1]*i:n.length,c=Md(n,a,l,i,!1),c===c.next&&(c.steiner=!0),s.push(nx(c));for(s.sort($v),r=0;r<s.length;r++)t=Kv(s[r],t);return t}function $v(n,e){return n.x-e.x}function Kv(n,e){let t=jv(n,e);if(!t)return e;let i=Ed(t,n);return _s(i,i.next),_s(t,t.next)}function jv(n,e){let t=e,i=-1/0,s,r=n.x,o=n.y;do{if(o<=t.y&&o>=t.next.y&&t.next.y!==t.y){let u=t.x+(o-t.y)*(t.next.x-t.x)/(t.next.y-t.y);if(u<=r&&u>i&&(i=u,s=t.x<t.next.x?t:t.next,u===r))return s}t=t.next}while(t!==e);if(!s)return null;let a=s,l=s.x,c=s.y,h=1/0,f;t=s;do r>=t.x&&t.x>=l&&r!==t.x&&er(o<c?r:i,o,l,c,o<c?i:r,o,t.x,t.y)&&(f=Math.abs(o-t.y)/(r-t.x),to(t,n)&&(f<h||f===h&&(t.x>s.x||t.x===s.x&&Qv(s,t)))&&(s=t,h=f)),t=t.next;while(t!==a);return s}function Qv(n,e){return Ct(n.prev,n,e.prev)<0&&Ct(e.next,n,n.next)<0}function ex(n,e,t,i){let s=n;do s.z===0&&(s.z=$c(s.x,s.y,e,t,i)),s.prevZ=s.prev,s.nextZ=s.next,s=s.next;while(s!==n);s.prevZ.nextZ=null,s.prevZ=null,tx(s)}function tx(n){let e,t,i,s,r,o,a,l,c=1;do{for(t=n,n=null,r=null,o=0;t;){for(o++,i=t,a=0,e=0;e<c&&(a++,i=i.nextZ,!!i);e++);for(l=c;a>0||l>0&&i;)a!==0&&(l===0||!i||t.z<=i.z)?(s=t,t=t.nextZ,a--):(s=i,i=i.nextZ,l--),r?r.nextZ=s:n=s,s.prevZ=r,r=s;t=i}r.nextZ=null,c*=2}while(o>1);return n}function $c(n,e,t,i,s){return n=(n-t)*s|0,e=(e-i)*s|0,n=(n|n<<8)&16711935,n=(n|n<<4)&252645135,n=(n|n<<2)&858993459,n=(n|n<<1)&1431655765,e=(e|e<<8)&16711935,e=(e|e<<4)&252645135,e=(e|e<<2)&858993459,e=(e|e<<1)&1431655765,n|e<<1}function nx(n){let e=n,t=n;do(e.x<t.x||e.x===t.x&&e.y<t.y)&&(t=e),e=e.next;while(e!==n);return t}function er(n,e,t,i,s,r,o,a){return(s-o)*(e-a)>=(n-o)*(r-a)&&(n-o)*(i-a)>=(t-o)*(e-a)&&(t-o)*(r-a)>=(s-o)*(i-a)}function ix(n,e){return n.next.i!==e.i&&n.prev.i!==e.i&&!sx(n,e)&&(to(n,e)&&to(e,n)&&rx(n,e)&&(Ct(n.prev,n,e.prev)||Ct(n,e.prev,e))||$a(n,e)&&Ct(n.prev,n,n.next)>0&&Ct(e.prev,e,e.next)>0)}function Ct(n,e,t){return(e.y-n.y)*(t.x-e.x)-(e.x-n.x)*(t.y-e.y)}function $a(n,e){return n.x===e.x&&n.y===e.y}function bd(n,e,t,i){let s=ua(Ct(n,e,t)),r=ua(Ct(n,e,i)),o=ua(Ct(t,i,n)),a=ua(Ct(t,i,e));return!!(s!==r&&o!==a||s===0&&ha(n,t,e)||r===0&&ha(n,i,e)||o===0&&ha(t,n,i)||a===0&&ha(t,e,i))}function ha(n,e,t){return e.x<=Math.max(n.x,t.x)&&e.x>=Math.min(n.x,t.x)&&e.y<=Math.max(n.y,t.y)&&e.y>=Math.min(n.y,t.y)}function ua(n){return n>0?1:n<0?-1:0}function sx(n,e){let t=n;do{if(t.i!==n.i&&t.next.i!==n.i&&t.i!==e.i&&t.next.i!==e.i&&bd(t,t.next,n,e))return!0;t=t.next}while(t!==n);return!1}function to(n,e){return Ct(n.prev,n,n.next)<0?Ct(n,e,n.next)>=0&&Ct(n,n.prev,e)>=0:Ct(n,e,n.prev)<0||Ct(n,n.next,e)<0}function rx(n,e){let t=n,i=!1,s=(n.x+e.x)/2,r=(n.y+e.y)/2;do t.y>r!=t.next.y>r&&t.next.y!==t.y&&s<(t.next.x-t.x)*(r-t.y)/(t.next.y-t.y)+t.x&&(i=!i),t=t.next;while(t!==n);return i}function Ed(n,e){let t=new Kc(n.i,n.x,n.y),i=new Kc(e.i,e.x,e.y),s=n.next,r=e.prev;return n.next=e,e.prev=n,t.next=s,s.prev=t,i.next=t,t.prev=i,r.next=i,i.prev=r,i}function Wf(n,e,t,i){let s=new Kc(n,e,t);return i?(s.next=i.next,s.prev=i,i.next.prev=s,i.next=s):(s.prev=s,s.next=s),s}function no(n){n.next.prev=n.prev,n.prev.next=n.next,n.prevZ&&(n.prevZ.nextZ=n.nextZ),n.nextZ&&(n.nextZ.prevZ=n.prevZ)}function Kc(n,e,t){this.i=n,this.x=e,this.y=t,this.prev=null,this.next=null,this.z=0,this.prevZ=null,this.nextZ=null,this.steiner=!1}function ox(n,e,t,i){let s=0;for(let r=e,o=t-i;r<t;r+=i)s+=(n[o]-n[r])*(n[r+1]+n[o+1]),o=r;return s}var Gi=class n{static area(e){let t=e.length,i=0;for(let s=t-1,r=0;r<t;s=r++)i+=e[s].x*e[r].y-e[r].x*e[s].y;return i*.5}static isClockWise(e){return n.area(e)<0}static triangulateShape(e,t){let i=[],s=[],r=[];Xf(e),qf(i,e);let o=e.length;t.forEach(Xf);for(let l=0;l<t.length;l++)s.push(o),o+=t[l].length,qf(i,t[l]);let a=Wv.triangulate(i,s);for(let l=0;l<a.length;l+=3)r.push(a.slice(l,l+3));return r}};function Xf(n){let e=n.length;e>2&&n[e-1].equals(n[0])&&n.pop()}function qf(n,e){for(let t=0;t<e.length;t++)n.push(e[t].x),n.push(e[t].y)}var ai=class n extends Et{constructor(e=new gn([new J(.5,.5),new J(-.5,.5),new J(-.5,-.5),new J(.5,-.5)]),t={}){super(),this.type="ExtrudeGeometry",this.parameters={shapes:e,options:t},e=Array.isArray(e)?e:[e];let i=this,s=[],r=[];for(let a=0,l=e.length;a<l;a++){let c=e[a];o(c)}this.setAttribute("position",new Ze(s,3)),this.setAttribute("uv",new Ze(r,2)),this.computeVertexNormals();function o(a){let l=[],c=t.curveSegments!==void 0?t.curveSegments:12,h=t.steps!==void 0?t.steps:1,f=t.depth!==void 0?t.depth:1,u=t.bevelEnabled!==void 0?t.bevelEnabled:!0,d=t.bevelThickness!==void 0?t.bevelThickness:.2,g=t.bevelSize!==void 0?t.bevelSize:d-.1,y=t.bevelOffset!==void 0?t.bevelOffset:0,m=t.bevelSegments!==void 0?t.bevelSegments:3,p=t.extrudePath,M=t.UVGenerator!==void 0?t.UVGenerator:ax,_,S=!1,P,C,w,D;p&&(_=p.getSpacedPoints(h),S=!0,u=!1,P=p.computeFrenetFrames(h,!1),C=new x,w=new x,D=new x),u||(m=0,d=0,g=0,y=0);let b=a.extractPoints(c),v=b.shape,L=b.holes;if(!Gi.isClockWise(v)){v=v.reverse();for(let N=0,pe=L.length;N<pe;N++){let j=L[N];Gi.isClockWise(j)&&(L[N]=j.reverse())}}let X=Gi.triangulateShape(v,L),U=v;for(let N=0,pe=L.length;N<pe;N++){let j=L[N];v=v.concat(j)}function B(N,pe,j){return pe||console.error("THREE.ExtrudeGeometry: vec does not exist"),N.clone().addScaledVector(pe,j)}let G=v.length,te=X.length;function ee(N,pe,j){let fe,Q,De,Te=N.x-pe.x,T=N.y-pe.y,E=j.x-N.x,H=j.y-N.y,he=Te*Te+T*T,se=Te*H-T*E;if(Math.abs(se)>Number.EPSILON){let ne=Math.sqrt(he),Pe=Math.sqrt(E*E+H*H),be=pe.x-T/ne,we=pe.y+Te/ne,ze=j.x-H/Pe,qe=j.y+E/Pe,re=((ze-be)*H-(qe-we)*E)/(Te*H-T*E);fe=be+Te*re-N.x,Q=we+T*re-N.y;let it=fe*fe+Q*Q;if(it<=2)return new J(fe,Q);De=Math.sqrt(it/2)}else{let ne=!1;Te>Number.EPSILON?E>Number.EPSILON&&(ne=!0):Te<-Number.EPSILON?E<-Number.EPSILON&&(ne=!0):Math.sign(T)===Math.sign(H)&&(ne=!0),ne?(fe=-T,Q=Te,De=Math.sqrt(he)):(fe=Te,Q=T,De=Math.sqrt(he/2))}return new J(fe/De,Q/De)}let K=[];for(let N=0,pe=U.length,j=pe-1,fe=N+1;N<pe;N++,j++,fe++)j===pe&&(j=0),fe===pe&&(fe=0),K[N]=ee(U[N],U[j],U[fe]);let ae=[],ce,Ee=K.concat();for(let N=0,pe=L.length;N<pe;N++){let j=L[N];ce=[];for(let fe=0,Q=j.length,De=Q-1,Te=fe+1;fe<Q;fe++,De++,Te++)De===Q&&(De=0),Te===Q&&(Te=0),ce[fe]=ee(j[fe],j[De],j[Te]);ae.push(ce),Ee=Ee.concat(ce)}for(let N=0;N<m;N++){let pe=N/m,j=d*Math.cos(pe*Math.PI/2),fe=g*Math.sin(pe*Math.PI/2)+y;for(let Q=0,De=U.length;Q<De;Q++){let Te=B(U[Q],K[Q],fe);Re(Te.x,Te.y,-j)}for(let Q=0,De=L.length;Q<De;Q++){let Te=L[Q];ce=ae[Q];for(let T=0,E=Te.length;T<E;T++){let H=B(Te[T],ce[T],fe);Re(H.x,H.y,-j)}}}let Z=g+y;for(let N=0;N<G;N++){let pe=u?B(v[N],Ee[N],Z):v[N];S?(w.copy(P.normals[0]).multiplyScalar(pe.x),C.copy(P.binormals[0]).multiplyScalar(pe.y),D.copy(_[0]).add(w).add(C),Re(D.x,D.y,D.z)):Re(pe.x,pe.y,0)}for(let N=1;N<=h;N++)for(let pe=0;pe<G;pe++){let j=u?B(v[pe],Ee[pe],Z):v[pe];S?(w.copy(P.normals[N]).multiplyScalar(j.x),C.copy(P.binormals[N]).multiplyScalar(j.y),D.copy(_[N]).add(w).add(C),Re(D.x,D.y,D.z)):Re(j.x,j.y,f/h*N)}for(let N=m-1;N>=0;N--){let pe=N/m,j=d*Math.cos(pe*Math.PI/2),fe=g*Math.sin(pe*Math.PI/2)+y;for(let Q=0,De=U.length;Q<De;Q++){let Te=B(U[Q],K[Q],fe);Re(Te.x,Te.y,f+j)}for(let Q=0,De=L.length;Q<De;Q++){let Te=L[Q];ce=ae[Q];for(let T=0,E=Te.length;T<E;T++){let H=B(Te[T],ce[T],fe);S?Re(H.x,H.y+_[h-1].y,_[h-1].x+j):Re(H.x,H.y,f+j)}}}le(),Se();function le(){let N=s.length/3;if(u){let pe=0,j=G*pe;for(let fe=0;fe<te;fe++){let Q=X[fe];ke(Q[2]+j,Q[1]+j,Q[0]+j)}pe=h+m*2,j=G*pe;for(let fe=0;fe<te;fe++){let Q=X[fe];ke(Q[0]+j,Q[1]+j,Q[2]+j)}}else{for(let pe=0;pe<te;pe++){let j=X[pe];ke(j[2],j[1],j[0])}for(let pe=0;pe<te;pe++){let j=X[pe];ke(j[0]+G*h,j[1]+G*h,j[2]+G*h)}}i.addGroup(N,s.length/3-N,0)}function Se(){let N=s.length/3,pe=0;Le(U,pe),pe+=U.length;for(let j=0,fe=L.length;j<fe;j++){let Q=L[j];Le(Q,pe),pe+=Q.length}i.addGroup(N,s.length/3-N,1)}function Le(N,pe){let j=N.length;for(;--j>=0;){let fe=j,Q=j-1;Q<0&&(Q=N.length-1);for(let De=0,Te=h+m*2;De<Te;De++){let T=G*De,E=G*(De+1),H=pe+fe+T,he=pe+Q+T,se=pe+Q+E,ne=pe+fe+E;Ge(H,he,se,ne)}}}function Re(N,pe,j){l.push(N),l.push(pe),l.push(j)}function ke(N,pe,j){Ie(N),Ie(pe),Ie(j);let fe=s.length/3,Q=M.generateTopUV(i,s,fe-3,fe-2,fe-1);We(Q[0]),We(Q[1]),We(Q[2])}function Ge(N,pe,j,fe){Ie(N),Ie(pe),Ie(fe),Ie(pe),Ie(j),Ie(fe);let Q=s.length/3,De=M.generateSideWallUV(i,s,Q-6,Q-3,Q-2,Q-1);We(De[0]),We(De[1]),We(De[3]),We(De[1]),We(De[2]),We(De[3])}function Ie(N){s.push(l[N*3+0]),s.push(l[N*3+1]),s.push(l[N*3+2])}function We(N){r.push(N.x),r.push(N.y)}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON(),t=this.parameters.shapes,i=this.parameters.options;return lx(t,i,e)}static fromJSON(e,t){let i=[];for(let r=0,o=e.shapes.length;r<o;r++){let a=t[e.shapes[r]];i.push(a)}let s=e.options.extrudePath;return s!==void 0&&(e.options.extrudePath=new za[s.type]().fromJSON(s)),new n(i,e.options)}},ax={generateTopUV:function(n,e,t,i,s){let r=e[t*3],o=e[t*3+1],a=e[i*3],l=e[i*3+1],c=e[s*3],h=e[s*3+1];return[new J(r,o),new J(a,l),new J(c,h)]},generateSideWallUV:function(n,e,t,i,s,r){let o=e[t*3],a=e[t*3+1],l=e[t*3+2],c=e[i*3],h=e[i*3+1],f=e[i*3+2],u=e[s*3],d=e[s*3+1],g=e[s*3+2],y=e[r*3],m=e[r*3+1],p=e[r*3+2];return Math.abs(a-h)<Math.abs(o-c)?[new J(o,1-l),new J(c,1-f),new J(u,1-g),new J(y,1-p)]:[new J(a,1-l),new J(h,1-f),new J(d,1-g),new J(m,1-p)]}};function lx(n,e,t){if(t.shapes=[],Array.isArray(n))for(let i=0,s=n.length;i<s;i++){let r=n[i];t.shapes.push(r.uuid)}else t.shapes.push(n.uuid);return t.options=Object.assign({},e),e.extrudePath!==void 0&&(t.options.extrudePath=e.extrudePath.toJSON()),t}var io=class n extends Jc{constructor(e=1,t=0){let i=[1,0,0,-1,0,0,0,1,0,0,-1,0,0,0,1,0,0,-1],s=[0,2,4,0,4,3,0,3,5,0,5,2,1,2,5,1,5,3,1,3,4,1,4,2];super(i,s,e,t),this.type="OctahedronGeometry",this.parameters={radius:e,detail:t}}static fromJSON(e){return new n(e.radius,e.detail)}},Ba=class n extends Et{constructor(e=.5,t=1,i=32,s=1,r=0,o=Math.PI*2){super(),this.type="RingGeometry",this.parameters={innerRadius:e,outerRadius:t,thetaSegments:i,phiSegments:s,thetaStart:r,thetaLength:o},i=Math.max(3,i),s=Math.max(1,s);let a=[],l=[],c=[],h=[],f=e,u=(t-e)/s,d=new x,g=new J;for(let y=0;y<=s;y++){for(let m=0;m<=i;m++){let p=r+m/i*o;d.x=f*Math.cos(p),d.y=f*Math.sin(p),l.push(d.x,d.y,d.z),c.push(0,0,1),g.x=(d.x/t+1)/2,g.y=(d.y/t+1)/2,h.push(g.x,g.y)}f+=u}for(let y=0;y<s;y++){let m=y*(i+1);for(let p=0;p<i;p++){let M=p+m,_=M,S=M+i+1,P=M+i+2,C=M+1;a.push(_,S,C),a.push(S,P,C)}}this.setIndex(a),this.setAttribute("position",new Ze(l,3)),this.setAttribute("normal",new Ze(c,3)),this.setAttribute("uv",new Ze(h,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.innerRadius,e.outerRadius,e.thetaSegments,e.phiSegments,e.thetaStart,e.thetaLength)}},so=class n extends Et{constructor(e=new gn([new J(0,.5),new J(-.5,-.5),new J(.5,-.5)]),t=12){super(),this.type="ShapeGeometry",this.parameters={shapes:e,curveSegments:t};let i=[],s=[],r=[],o=[],a=0,l=0;if(Array.isArray(e)===!1)c(e);else for(let h=0;h<e.length;h++)c(e[h]),this.addGroup(a,l,h),a+=l,l=0;this.setIndex(i),this.setAttribute("position",new Ze(s,3)),this.setAttribute("normal",new Ze(r,3)),this.setAttribute("uv",new Ze(o,2));function c(h){let f=s.length/3,u=h.extractPoints(t),d=u.shape,g=u.holes;Gi.isClockWise(d)===!1&&(d=d.reverse());for(let m=0,p=g.length;m<p;m++){let M=g[m];Gi.isClockWise(M)===!0&&(g[m]=M.reverse())}let y=Gi.triangulateShape(d,g);for(let m=0,p=g.length;m<p;m++){let M=g[m];d=d.concat(M)}for(let m=0,p=d.length;m<p;m++){let M=d[m];s.push(M.x,M.y,0),r.push(0,0,1),o.push(M.x,M.y)}for(let m=0,p=y.length;m<p;m++){let M=y[m],_=M[0]+f,S=M[1]+f,P=M[2]+f;i.push(_,S,P),l+=3}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON(),t=this.parameters.shapes;return cx(t,e)}static fromJSON(e,t){let i=[];for(let s=0,r=e.shapes.length;s<r;s++){let o=t[e.shapes[s]];i.push(o)}return new n(i,e.curveSegments)}};function cx(n,e){if(e.shapes=[],Array.isArray(n))for(let t=0,i=n.length;t<i;t++){let s=n[t];e.shapes.push(s.uuid)}else e.shapes.push(n.uuid);return e}var at=class n extends Et{constructor(e=1,t=32,i=16,s=0,r=Math.PI*2,o=0,a=Math.PI){super(),this.type="SphereGeometry",this.parameters={radius:e,widthSegments:t,heightSegments:i,phiStart:s,phiLength:r,thetaStart:o,thetaLength:a},t=Math.max(3,Math.floor(t)),i=Math.max(2,Math.floor(i));let l=Math.min(o+a,Math.PI),c=0,h=[],f=new x,u=new x,d=[],g=[],y=[],m=[];for(let p=0;p<=i;p++){let M=[],_=p/i,S=0;p===0&&o===0?S=.5/t:p===i&&l===Math.PI&&(S=-.5/t);for(let P=0;P<=t;P++){let C=P/t;f.x=-e*Math.cos(s+C*r)*Math.sin(o+_*a),f.y=e*Math.cos(o+_*a),f.z=e*Math.sin(s+C*r)*Math.sin(o+_*a),g.push(f.x,f.y,f.z),u.copy(f).normalize(),y.push(u.x,u.y,u.z),m.push(C+S,1-_),M.push(c++)}h.push(M)}for(let p=0;p<i;p++)for(let M=0;M<t;M++){let _=h[p][M+1],S=h[p][M],P=h[p+1][M],C=h[p+1][M+1];(p!==0||o>0)&&d.push(_,S,C),(p!==i-1||l<Math.PI)&&d.push(S,P,C)}this.setIndex(d),this.setAttribute("position",new Ze(g,3)),this.setAttribute("normal",new Ze(y,3)),this.setAttribute("uv",new Ze(m,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.widthSegments,e.heightSegments,e.phiStart,e.phiLength,e.thetaStart,e.thetaLength)}};var Wt=class n extends Et{constructor(e=1,t=.4,i=12,s=48,r=Math.PI*2){super(),this.type="TorusGeometry",this.parameters={radius:e,tube:t,radialSegments:i,tubularSegments:s,arc:r},i=Math.floor(i),s=Math.floor(s);let o=[],a=[],l=[],c=[],h=new x,f=new x,u=new x;for(let d=0;d<=i;d++)for(let g=0;g<=s;g++){let y=g/s*r,m=d/i*Math.PI*2;f.x=(e+t*Math.cos(m))*Math.cos(y),f.y=(e+t*Math.cos(m))*Math.sin(y),f.z=t*Math.sin(m),a.push(f.x,f.y,f.z),h.x=e*Math.cos(y),h.y=e*Math.sin(y),u.subVectors(f,h).normalize(),l.push(u.x,u.y,u.z),c.push(g/s),c.push(d/i)}for(let d=1;d<=i;d++)for(let g=1;g<=s;g++){let y=(s+1)*d+g-1,m=(s+1)*(d-1)+g-1,p=(s+1)*(d-1)+g,M=(s+1)*d+g;o.push(y,m,M),o.push(m,p,M)}this.setIndex(o),this.setAttribute("position",new Ze(a,3)),this.setAttribute("normal",new Ze(l,3)),this.setAttribute("uv",new Ze(c,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.tube,e.radialSegments,e.tubularSegments,e.arc)}};var fr=class n extends Et{constructor(e=new Oa(new x(-1,-1,0),new x(-1,1,0),new x(1,1,0)),t=64,i=1,s=8,r=!1){super(),this.type="TubeGeometry",this.parameters={path:e,tubularSegments:t,radius:i,radialSegments:s,closed:r};let o=e.computeFrenetFrames(t,r);this.tangents=o.tangents,this.normals=o.normals,this.binormals=o.binormals;let a=new x,l=new x,c=new J,h=new x,f=[],u=[],d=[],g=[];y(),this.setIndex(g),this.setAttribute("position",new Ze(f,3)),this.setAttribute("normal",new Ze(u,3)),this.setAttribute("uv",new Ze(d,2));function y(){for(let _=0;_<t;_++)m(_);m(r===!1?t:0),M(),p()}function m(_){h=e.getPointAt(_/t,h);let S=o.normals[_],P=o.binormals[_];for(let C=0;C<=s;C++){let w=C/s*Math.PI*2,D=Math.sin(w),b=-Math.cos(w);l.x=b*S.x+D*P.x,l.y=b*S.y+D*P.y,l.z=b*S.z+D*P.z,l.normalize(),u.push(l.x,l.y,l.z),a.x=h.x+i*l.x,a.y=h.y+i*l.y,a.z=h.z+i*l.z,f.push(a.x,a.y,a.z)}}function p(){for(let _=1;_<=t;_++)for(let S=1;S<=s;S++){let P=(s+1)*(_-1)+(S-1),C=(s+1)*_+(S-1),w=(s+1)*_+S,D=(s+1)*(_-1)+S;g.push(P,C,D),g.push(C,w,D)}}function M(){for(let _=0;_<=t;_++)for(let S=0;S<=s;S++)c.x=_/t,c.y=S/s,d.push(c.x,c.y)}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON();return e.path=this.parameters.path.toJSON(),e}static fromJSON(e){return new n(new za[e.path.type]().fromJSON(e.path),e.tubularSegments,e.radius,e.radialSegments,e.closed)}};var ka=class extends oi{constructor(e){super(),this.isShadowMaterial=!0,this.type="ShadowMaterial",this.color=new ye(0),this.transparent=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.fog=e.fog,this}},Ha=class extends kt{constructor(e){super(e),this.isRawShaderMaterial=!0,this.type="RawShaderMaterial"}},li=class extends oi{constructor(e){super(),this.isMeshStandardMaterial=!0,this.defines={STANDARD:""},this.type="MeshStandardMaterial",this.color=new ye(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new ye(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=cd,this.normalScale=new J(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.defines={STANDARD:""},this.color.copy(e.color),this.roughness=e.roughness,this.metalness=e.metalness,this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.emissive.copy(e.emissive),this.emissiveMap=e.emissiveMap,this.emissiveIntensity=e.emissiveIntensity,this.bumpMap=e.bumpMap,this.bumpScale=e.bumpScale,this.normalMap=e.normalMap,this.normalMapType=e.normalMapType,this.normalScale.copy(e.normalScale),this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.roughnessMap=e.roughnessMap,this.metalnessMap=e.metalnessMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapIntensity=e.envMapIntensity,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.flatShading=e.flatShading,this.fog=e.fog,this}},Ve=class extends li{constructor(e){super(),this.isMeshPhysicalMaterial=!0,this.defines={STANDARD:"",PHYSICAL:""},this.type="MeshPhysicalMaterial",this.anisotropyRotation=0,this.anisotropyMap=null,this.clearcoatMap=null,this.clearcoatRoughness=0,this.clearcoatRoughnessMap=null,this.clearcoatNormalScale=new J(1,1),this.clearcoatNormalMap=null,this.ior=1.5,Object.defineProperty(this,"reflectivity",{get:function(){return Bt(2.5*(this.ior-1)/(this.ior+1),0,1)},set:function(t){this.ior=(1+.4*t)/(1-.4*t)}}),this.iridescenceMap=null,this.iridescenceIOR=1.3,this.iridescenceThicknessRange=[100,400],this.iridescenceThicknessMap=null,this.sheenColor=new ye(0),this.sheenColorMap=null,this.sheenRoughness=1,this.sheenRoughnessMap=null,this.transmissionMap=null,this.thickness=0,this.thicknessMap=null,this.attenuationDistance=1/0,this.attenuationColor=new ye(1,1,1),this.specularIntensity=1,this.specularIntensityMap=null,this.specularColor=new ye(1,1,1),this.specularColorMap=null,this._anisotropy=0,this._clearcoat=0,this._iridescence=0,this._sheen=0,this._transmission=0,this.setValues(e)}get anisotropy(){return this._anisotropy}set anisotropy(e){this._anisotropy>0!=e>0&&this.version++,this._anisotropy=e}get clearcoat(){return this._clearcoat}set clearcoat(e){this._clearcoat>0!=e>0&&this.version++,this._clearcoat=e}get iridescence(){return this._iridescence}set iridescence(e){this._iridescence>0!=e>0&&this.version++,this._iridescence=e}get sheen(){return this._sheen}set sheen(e){this._sheen>0!=e>0&&this.version++,this._sheen=e}get transmission(){return this._transmission}set transmission(e){this._transmission>0!=e>0&&this.version++,this._transmission=e}copy(e){return super.copy(e),this.defines={STANDARD:"",PHYSICAL:""},this.anisotropy=e.anisotropy,this.anisotropyRotation=e.anisotropyRotation,this.anisotropyMap=e.anisotropyMap,this.clearcoat=e.clearcoat,this.clearcoatMap=e.clearcoatMap,this.clearcoatRoughness=e.clearcoatRoughness,this.clearcoatRoughnessMap=e.clearcoatRoughnessMap,this.clearcoatNormalMap=e.clearcoatNormalMap,this.clearcoatNormalScale.copy(e.clearcoatNormalScale),this.ior=e.ior,this.iridescence=e.iridescence,this.iridescenceMap=e.iridescenceMap,this.iridescenceIOR=e.iridescenceIOR,this.iridescenceThicknessRange=[...e.iridescenceThicknessRange],this.iridescenceThicknessMap=e.iridescenceThicknessMap,this.sheen=e.sheen,this.sheenColor.copy(e.sheenColor),this.sheenColorMap=e.sheenColorMap,this.sheenRoughness=e.sheenRoughness,this.sheenRoughnessMap=e.sheenRoughnessMap,this.transmission=e.transmission,this.transmissionMap=e.transmissionMap,this.thickness=e.thickness,this.thicknessMap=e.thicknessMap,this.attenuationDistance=e.attenuationDistance,this.attenuationColor.copy(e.attenuationColor),this.specularIntensity=e.specularIntensity,this.specularIntensityMap=e.specularIntensityMap,this.specularColor.copy(e.specularColor),this.specularColorMap=e.specularColorMap,this}};function fa(n,e,t){return!n||!t&&n.constructor===e?n:typeof e.BYTES_PER_ELEMENT=="number"?new e(n):Array.prototype.slice.call(n)}function hx(n){return ArrayBuffer.isView(n)&&!(n instanceof DataView)}var dr=class{constructor(e,t,i,s){this.parameterPositions=e,this._cachedIndex=0,this.resultBuffer=s!==void 0?s:new t.constructor(i),this.sampleValues=t,this.valueSize=i,this.settings=null,this.DefaultSettings_={}}evaluate(e){let t=this.parameterPositions,i=this._cachedIndex,s=t[i],r=t[i-1];n:{e:{let o;t:{i:if(!(e<s)){for(let a=i+2;;){if(s===void 0){if(e<r)break i;return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}if(i===a)break;if(r=s,s=t[++i],e<s)break e}o=t.length;break t}if(!(e>=r)){let a=t[1];e<a&&(i=2,r=a);for(let l=i-2;;){if(r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(i===l)break;if(s=r,r=t[--i-1],e>=r)break e}o=i,i=0;break t}break n}for(;i<o;){let a=i+o>>>1;e<t[a]?o=a:i=a+1}if(s=t[i],r=t[i-1],r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(s===void 0)return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}this._cachedIndex=i,this.intervalChanged_(i,r,s)}return this.interpolate_(i,r,e,s)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(e){let t=this.resultBuffer,i=this.sampleValues,s=this.valueSize,r=e*s;for(let o=0;o!==s;++o)t[o]=i[r+o];return t}interpolate_(){throw new Error("call to abstract method")}intervalChanged_(){}},jc=class extends dr{constructor(e,t,i,s){super(e,t,i,s),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:Zu,endingEnd:Zu}}intervalChanged_(e,t,i){let s=this.parameterPositions,r=e-2,o=e+1,a=s[r],l=s[o];if(a===void 0)switch(this.getSettings_().endingStart){case Ju:r=e,a=2*t-i;break;case $u:r=s.length-2,a=t+s[r]-s[r+1];break;default:r=e,a=i}if(l===void 0)switch(this.getSettings_().endingEnd){case Ju:o=e,l=2*i-t;break;case $u:o=1,l=i+s[1]-s[0];break;default:o=e-1,l=t}let c=(i-t)*.5,h=this.valueSize;this._weightPrev=c/(t-a),this._weightNext=c/(l-i),this._offsetPrev=r*h,this._offsetNext=o*h}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,c=l-a,h=this._offsetPrev,f=this._offsetNext,u=this._weightPrev,d=this._weightNext,g=(i-t)/(s-t),y=g*g,m=y*g,p=-u*m+2*u*y-u*g,M=(1+u)*m+(-1.5-2*u)*y+(-.5+u)*g+1,_=(-1-d)*m+(1.5+d)*y+.5*g,S=d*m-d*y;for(let P=0;P!==a;++P)r[P]=p*o[h+P]+M*o[c+P]+_*o[l+P]+S*o[f+P];return r}},Qc=class extends dr{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,c=l-a,h=(i-t)/(s-t),f=1-h;for(let u=0;u!==a;++u)r[u]=o[c+u]*f+o[l+u]*h;return r}},eh=class extends dr{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e){return this.copySampleValue_(e-1)}},Jn=class{constructor(e,t,i,s){if(e===void 0)throw new Error("THREE.KeyframeTrack: track name is undefined");if(t===void 0||t.length===0)throw new Error("THREE.KeyframeTrack: no keyframes in track named "+e);this.name=e,this.times=fa(t,this.TimeBufferType),this.values=fa(i,this.ValueBufferType),this.setInterpolation(s||this.DefaultInterpolation)}static toJSON(e){let t=e.constructor,i;if(t.toJSON!==this.toJSON)i=t.toJSON(e);else{i={name:e.name,times:fa(e.times,Array),values:fa(e.values,Array)};let s=e.getInterpolation();s!==e.DefaultInterpolation&&(i.interpolation=s)}return i.type=e.ValueTypeName,i}InterpolantFactoryMethodDiscrete(e){return new eh(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodLinear(e){return new Qc(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodSmooth(e){return new jc(this.times,this.values,this.getValueSize(),e)}setInterpolation(e){let t;switch(e){case pa:t=this.InterpolantFactoryMethodDiscrete;break;case ma:t=this.InterpolantFactoryMethodLinear;break;case Xl:t=this.InterpolantFactoryMethodSmooth;break}if(t===void 0){let i="unsupported interpolation for "+this.ValueTypeName+" keyframe track named "+this.name;if(this.createInterpolant===void 0)if(e!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw new Error(i);return console.warn("THREE.KeyframeTrack:",i),this}return this.createInterpolant=t,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return pa;case this.InterpolantFactoryMethodLinear:return ma;case this.InterpolantFactoryMethodSmooth:return Xl}}getValueSize(){return this.values.length/this.times.length}shift(e){if(e!==0){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]+=e}return this}scale(e){if(e!==1){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]*=e}return this}trim(e,t){let i=this.times,s=i.length,r=0,o=s-1;for(;r!==s&&i[r]<e;)++r;for(;o!==-1&&i[o]>t;)--o;if(++o,r!==0||o!==s){r>=o&&(o=Math.max(o,1),r=o-1);let a=this.getValueSize();this.times=i.slice(r,o),this.values=this.values.slice(r*a,o*a)}return this}validate(){let e=!0,t=this.getValueSize();t-Math.floor(t)!==0&&(console.error("THREE.KeyframeTrack: Invalid value size in track.",this),e=!1);let i=this.times,s=this.values,r=i.length;r===0&&(console.error("THREE.KeyframeTrack: Track is empty.",this),e=!1);let o=null;for(let a=0;a!==r;a++){let l=i[a];if(typeof l=="number"&&isNaN(l)){console.error("THREE.KeyframeTrack: Time is not a valid number.",this,a,l),e=!1;break}if(o!==null&&o>l){console.error("THREE.KeyframeTrack: Out of order keys.",this,a,l,o),e=!1;break}o=l}if(s!==void 0&&hx(s))for(let a=0,l=s.length;a!==l;++a){let c=s[a];if(isNaN(c)){console.error("THREE.KeyframeTrack: Value is not a valid number.",this,a,c),e=!1;break}}return e}optimize(){let e=this.times.slice(),t=this.values.slice(),i=this.getValueSize(),s=this.getInterpolation()===Xl,r=e.length-1,o=1;for(let a=1;a<r;++a){let l=!1,c=e[a],h=e[a+1];if(c!==h&&(a!==1||c!==e[0]))if(s)l=!0;else{let f=a*i,u=f-i,d=f+i;for(let g=0;g!==i;++g){let y=t[f+g];if(y!==t[u+g]||y!==t[d+g]){l=!0;break}}}if(l){if(a!==o){e[o]=e[a];let f=a*i,u=o*i;for(let d=0;d!==i;++d)t[u+d]=t[f+d]}++o}}if(r>0){e[o]=e[r];for(let a=r*i,l=o*i,c=0;c!==i;++c)t[l+c]=t[a+c];++o}return o!==e.length?(this.times=e.slice(0,o),this.values=t.slice(0,o*i)):(this.times=e,this.values=t),this}clone(){let e=this.times.slice(),t=this.values.slice(),i=this.constructor,s=new i(this.name,e,t);return s.createInterpolant=this.createInterpolant,s}};Jn.prototype.TimeBufferType=Float32Array;Jn.prototype.ValueBufferType=Float32Array;Jn.prototype.DefaultInterpolation=ma;var vs=class extends Jn{};vs.prototype.ValueTypeName="bool";vs.prototype.ValueBufferType=Array;vs.prototype.DefaultInterpolation=pa;vs.prototype.InterpolantFactoryMethodLinear=void 0;vs.prototype.InterpolantFactoryMethodSmooth=void 0;var th=class extends Jn{};th.prototype.ValueTypeName="color";var nh=class extends Jn{};nh.prototype.ValueTypeName="number";var ih=class extends dr{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=(i-t)/(s-t),c=e*a;for(let h=c+a;c!==h;c+=4)xn.slerpFlat(r,0,o,c-a,o,c,l);return r}},ro=class extends Jn{InterpolantFactoryMethodLinear(e){return new ih(this.times,this.values,this.getValueSize(),e)}};ro.prototype.ValueTypeName="quaternion";ro.prototype.DefaultInterpolation=ma;ro.prototype.InterpolantFactoryMethodSmooth=void 0;var xs=class extends Jn{};xs.prototype.ValueTypeName="string";xs.prototype.ValueBufferType=Array;xs.prototype.DefaultInterpolation=pa;xs.prototype.InterpolantFactoryMethodLinear=void 0;xs.prototype.InterpolantFactoryMethodSmooth=void 0;var sh=class extends Jn{};sh.prototype.ValueTypeName="vector";var rh=class{constructor(e,t,i){let s=this,r=!1,o=0,a=0,l,c=[];this.onStart=void 0,this.onLoad=e,this.onProgress=t,this.onError=i,this.itemStart=function(h){a++,r===!1&&s.onStart!==void 0&&s.onStart(h,o,a),r=!0},this.itemEnd=function(h){o++,s.onProgress!==void 0&&s.onProgress(h,o,a),o===a&&(r=!1,s.onLoad!==void 0&&s.onLoad())},this.itemError=function(h){s.onError!==void 0&&s.onError(h)},this.resolveURL=function(h){return l?l(h):h},this.setURLModifier=function(h){return l=h,this},this.addHandler=function(h,f){return c.push(h,f),this},this.removeHandler=function(h){let f=c.indexOf(h);return f!==-1&&c.splice(f,2),this},this.getHandler=function(h){for(let f=0,u=c.length;f<u;f+=2){let d=c[f],g=c[f+1];if(d.global&&(d.lastIndex=0),d.test(h))return g}return null}}},ux=new rh,oh=class{constructor(e){this.manager=e!==void 0?e:ux,this.crossOrigin="anonymous",this.withCredentials=!1,this.path="",this.resourcePath="",this.requestHeader={}}load(){}loadAsync(e,t){let i=this;return new Promise(function(s,r){i.load(e,s,t,r)})}parse(){}setCrossOrigin(e){return this.crossOrigin=e,this}setWithCredentials(e){return this.withCredentials=e,this}setPath(e){return this.path=e,this}setResourcePath(e){return this.resourcePath=e,this}setRequestHeader(e){return this.requestHeader=e,this}};oh.DEFAULT_MATERIAL_NAME="__DEFAULT";var oo=class extends jt{constructor(e,t=1){super(),this.isLight=!0,this.type="Light",this.color=new ye(e),this.intensity=t}dispose(){}copy(e,t){return super.copy(e,t),this.color.copy(e.color),this.intensity=e.intensity,this}toJSON(e){let t=super.toJSON(e);return t.object.color=this.color.getHex(),t.object.intensity=this.intensity,this.groundColor!==void 0&&(t.object.groundColor=this.groundColor.getHex()),this.distance!==void 0&&(t.object.distance=this.distance),this.angle!==void 0&&(t.object.angle=this.angle),this.decay!==void 0&&(t.object.decay=this.decay),this.penumbra!==void 0&&(t.object.penumbra=this.penumbra),this.shadow!==void 0&&(t.object.shadow=this.shadow.toJSON()),t}},Va=class extends oo{constructor(e,t,i){super(e,i),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy(jt.DEFAULT_UP),this.updateMatrix(),this.groundColor=new ye(t)}copy(e,t){return super.copy(e,t),this.groundColor.copy(e.groundColor),this}},vc=new bt,Yf=new x,Zf=new x,Ga=class{constructor(e){this.camera=e,this.bias=0,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new J(512,512),this.map=null,this.mapPass=null,this.matrix=new bt,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new $r,this._frameExtents=new J(1,1),this._viewportCount=1,this._viewports=[new Tt(0,0,1,1)]}getViewportCount(){return this._viewportCount}getFrustum(){return this._frustum}updateMatrices(e){let t=this.camera,i=this.matrix;Yf.setFromMatrixPosition(e.matrixWorld),t.position.copy(Yf),Zf.setFromMatrixPosition(e.target.matrixWorld),t.lookAt(Zf),t.updateMatrixWorld(),vc.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),this._frustum.setFromProjectionMatrix(vc),i.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),i.multiply(vc)}getViewport(e){return this._viewports[e]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(e){return this.camera=e.camera.clone(),this.bias=e.bias,this.radius=e.radius,this.mapSize.copy(e.mapSize),this}clone(){return new this.constructor().copy(this)}toJSON(){let e={};return this.bias!==0&&(e.bias=this.bias),this.normalBias!==0&&(e.normalBias=this.normalBias),this.radius!==1&&(e.radius=this.radius),(this.mapSize.x!==512||this.mapSize.y!==512)&&(e.mapSize=this.mapSize.toArray()),e.camera=this.camera.toJSON(!1).object,delete e.camera.matrix,e}};var Jf=new bt,Br=new x,xc=new x,ah=class extends Ga{constructor(){super(new nn(90,1,.5,500)),this.isPointLightShadow=!0,this._frameExtents=new J(4,2),this._viewportCount=6,this._viewports=[new Tt(2,1,1,1),new Tt(0,1,1,1),new Tt(3,1,1,1),new Tt(1,1,1,1),new Tt(3,0,1,1),new Tt(1,0,1,1)],this._cubeDirections=[new x(1,0,0),new x(-1,0,0),new x(0,0,1),new x(0,0,-1),new x(0,1,0),new x(0,-1,0)],this._cubeUps=[new x(0,1,0),new x(0,1,0),new x(0,1,0),new x(0,1,0),new x(0,0,1),new x(0,0,-1)]}updateMatrices(e,t=0){let i=this.camera,s=this.matrix,r=e.distance||i.far;r!==i.far&&(i.far=r,i.updateProjectionMatrix()),Br.setFromMatrixPosition(e.matrixWorld),i.position.copy(Br),xc.copy(i.position),xc.add(this._cubeDirections[t]),i.up.copy(this._cubeUps[t]),i.lookAt(xc),i.updateMatrixWorld(),s.makeTranslation(-Br.x,-Br.y,-Br.z),Jf.multiplyMatrices(i.projectionMatrix,i.matrixWorldInverse),this._frustum.setFromProjectionMatrix(Jf)}},Ms=class extends oo{constructor(e,t,i=0,s=2){super(e,t),this.isPointLight=!0,this.type="PointLight",this.distance=i,this.decay=s,this.shadow=new ah}get power(){return this.intensity*4*Math.PI}set power(e){this.intensity=e/(4*Math.PI)}dispose(){this.shadow.dispose()}copy(e,t){return super.copy(e,t),this.distance=e.distance,this.decay=e.decay,this.shadow=e.shadow.clone(),this}},lh=class extends Ga{constructor(){super(new lr(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}},pr=class extends oo{constructor(e,t){super(e,t),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy(jt.DEFAULT_UP),this.updateMatrix(),this.target=new jt,this.shadow=new lh}dispose(){this.shadow.dispose()}copy(e){return super.copy(e),this.target=e.target.clone(),this.shadow=e.shadow.clone(),this}};var Wa=class{constructor(e=!0){this.autoStart=e,this.startTime=0,this.oldTime=0,this.elapsedTime=0,this.running=!1}start(){this.startTime=$f(),this.oldTime=this.startTime,this.elapsedTime=0,this.running=!0}stop(){this.getElapsedTime(),this.running=!1,this.autoStart=!1}getElapsedTime(){return this.getDelta(),this.elapsedTime}getDelta(){let e=0;if(this.autoStart&&!this.running)return this.start(),0;if(this.running){let t=$f();e=(t-this.oldTime)/1e3,this.oldTime=t,this.elapsedTime+=e}return e}};function $f(){return(typeof performance>"u"?Date:performance).now()}var bh="\\[\\]\\.:\\/",fx=new RegExp("["+bh+"]","g"),Eh="[^"+bh+"]",dx="[^"+bh.replace("\\.","")+"]",px=/((?:WC+[\/:])*)/.source.replace("WC",Eh),mx=/(WCOD+)?/.source.replace("WCOD",dx),gx=/(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC",Eh),yx=/\.(WC+)(?:\[(.+)\])?/.source.replace("WC",Eh),_x=new RegExp("^"+px+mx+gx+yx+"$"),vx=["material","materials","bones","map"],ch=class{constructor(e,t,i){let s=i||St.parseTrackName(t);this._targetGroup=e,this._bindings=e.subscribe_(t,s)}getValue(e,t){this.bind();let i=this._targetGroup.nCachedObjects_,s=this._bindings[i];s!==void 0&&s.getValue(e,t)}setValue(e,t){let i=this._bindings;for(let s=this._targetGroup.nCachedObjects_,r=i.length;s!==r;++s)i[s].setValue(e,t)}bind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].bind()}unbind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].unbind()}},St=class n{constructor(e,t,i){this.path=t,this.parsedPath=i||n.parseTrackName(t),this.node=n.findNode(e,this.parsedPath.nodeName),this.rootNode=e,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(e,t,i){return e&&e.isAnimationObjectGroup?new n.Composite(e,t,i):new n(e,t,i)}static sanitizeNodeName(e){return e.replace(/\s/g,"_").replace(fx,"")}static parseTrackName(e){let t=_x.exec(e);if(t===null)throw new Error("PropertyBinding: Cannot parse trackName: "+e);let i={nodeName:t[2],objectName:t[3],objectIndex:t[4],propertyName:t[5],propertyIndex:t[6]},s=i.nodeName&&i.nodeName.lastIndexOf(".");if(s!==void 0&&s!==-1){let r=i.nodeName.substring(s+1);vx.indexOf(r)!==-1&&(i.nodeName=i.nodeName.substring(0,s),i.objectName=r)}if(i.propertyName===null||i.propertyName.length===0)throw new Error("PropertyBinding: can not parse propertyName from trackName: "+e);return i}static findNode(e,t){if(t===void 0||t===""||t==="."||t===-1||t===e.name||t===e.uuid)return e;if(e.skeleton){let i=e.skeleton.getBoneByName(t);if(i!==void 0)return i}if(e.children){let i=function(r){for(let o=0;o<r.length;o++){let a=r[o];if(a.name===t||a.uuid===t)return a;let l=i(a.children);if(l)return l}return null},s=i(e.children);if(s)return s}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(e,t){e[t]=this.targetObject[this.propertyName]}_getValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)e[t++]=i[s]}_getValue_arrayElement(e,t){e[t]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(e,t){this.resolvedProperty.toArray(e,t)}_setValue_direct(e,t){this.targetObject[this.propertyName]=e[t]}_setValue_direct_setNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++]}_setValue_array_setNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(e,t){this.resolvedProperty[this.propertyIndex]=e[t]}_setValue_arrayElement_setNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(e,t){this.resolvedProperty.fromArray(e,t)}_setValue_fromArray_setNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(e,t){this.bind(),this.getValue(e,t)}_setValue_unbound(e,t){this.bind(),this.setValue(e,t)}bind(){let e=this.node,t=this.parsedPath,i=t.objectName,s=t.propertyName,r=t.propertyIndex;if(e||(e=n.findNode(this.rootNode,t.nodeName),this.node=e),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!e){console.warn("THREE.PropertyBinding: No target node found for track: "+this.path+".");return}if(i){let c=t.objectIndex;switch(i){case"materials":if(!e.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.materials){console.error("THREE.PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.",this);return}e=e.material.materials;break;case"bones":if(!e.skeleton){console.error("THREE.PropertyBinding: Can not bind to bones as node does not have a skeleton.",this);return}e=e.skeleton.bones;for(let h=0;h<e.length;h++)if(e[h].name===c){c=h;break}break;case"map":if("map"in e){e=e.map;break}if(!e.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.map){console.error("THREE.PropertyBinding: Can not bind to material.map as node.material does not have a map.",this);return}e=e.material.map;break;default:if(e[i]===void 0){console.error("THREE.PropertyBinding: Can not bind to objectName of node undefined.",this);return}e=e[i]}if(c!==void 0){if(e[c]===void 0){console.error("THREE.PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.",this,e);return}e=e[c]}}let o=e[s];if(o===void 0){let c=t.nodeName;console.error("THREE.PropertyBinding: Trying to update property for track: "+c+"."+s+" but it wasn't found.",e);return}let a=this.Versioning.None;this.targetObject=e,e.needsUpdate!==void 0?a=this.Versioning.NeedsUpdate:e.matrixWorldNeedsUpdate!==void 0&&(a=this.Versioning.MatrixWorldNeedsUpdate);let l=this.BindingType.Direct;if(r!==void 0){if(s==="morphTargetInfluences"){if(!e.geometry){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.",this);return}if(!e.geometry.morphAttributes){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.",this);return}e.morphTargetDictionary[r]!==void 0&&(r=e.morphTargetDictionary[r])}l=this.BindingType.ArrayElement,this.resolvedProperty=o,this.propertyIndex=r}else o.fromArray!==void 0&&o.toArray!==void 0?(l=this.BindingType.HasFromToArray,this.resolvedProperty=o):Array.isArray(o)?(l=this.BindingType.EntireArray,this.resolvedProperty=o):this.propertyName=s;this.getValue=this.GetterByBindingType[l],this.setValue=this.SetterByBindingTypeAndVersioning[l][a]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};St.Composite=ch;St.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3};St.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2};St.prototype.GetterByBindingType=[St.prototype._getValue_direct,St.prototype._getValue_array,St.prototype._getValue_arrayElement,St.prototype._getValue_toArray];St.prototype.SetterByBindingTypeAndVersioning=[[St.prototype._setValue_direct,St.prototype._setValue_direct_setNeedsUpdate,St.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[St.prototype._setValue_array,St.prototype._setValue_array_setNeedsUpdate,St.prototype._setValue_array_setMatrixWorldNeedsUpdate],[St.prototype._setValue_arrayElement,St.prototype._setValue_arrayElement_setNeedsUpdate,St.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[St.prototype._setValue_fromArray,St.prototype._setValue_fromArray_setNeedsUpdate,St.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var x1=new Float32Array(1);var Xa=class{constructor(e,t,i=0,s=1/0){this.ray=new ps(e,t),this.near=i,this.far=s,this.camera=null,this.layers=new Jr,this.params={Mesh:{},Line:{threshold:1},LOD:{},Points:{threshold:1},Sprite:{}}}set(e,t){this.ray.set(e,t)}setFromCamera(e,t){t.isPerspectiveCamera?(this.ray.origin.setFromMatrixPosition(t.matrixWorld),this.ray.direction.set(e.x,e.y,.5).unproject(t).sub(this.ray.origin).normalize(),this.camera=t):t.isOrthographicCamera?(this.ray.origin.set(e.x,e.y,(t.near+t.far)/(t.near-t.far)).unproject(t),this.ray.direction.set(0,0,-1).transformDirection(t.matrixWorld),this.camera=t):console.error("THREE.Raycaster: Unsupported camera type: "+t.type)}intersectObject(e,t=!0,i=[]){return hh(e,this,i,t),i.sort(Kf),i}intersectObjects(e,t=!0,i=[]){for(let s=0,r=e.length;s<r;s++)hh(e[s],this,i,t);return i.sort(Kf),i}};function Kf(n,e){return n.distance-e.distance}function hh(n,e,t,i){if(n.layers.test(e.layers)&&n.raycast(e,t),i===!0){let s=n.children;for(let r=0,o=s.length;r<o;r++)hh(s[r],e,t,!0)}}var $n=class{constructor(e=1,t=0,i=0){return this.radius=e,this.phi=t,this.theta=i,this}set(e,t,i){return this.radius=e,this.phi=t,this.theta=i,this}copy(e){return this.radius=e.radius,this.phi=e.phi,this.theta=e.theta,this}makeSafe(){return this.phi=Math.max(1e-6,Math.min(Math.PI-1e-6,this.phi)),this}setFromVector3(e){return this.setFromCartesianCoords(e.x,e.y,e.z)}setFromCartesianCoords(e,t,i){return this.radius=Math.sqrt(e*e+t*t+i*i),this.radius===0?(this.theta=0,this.phi=0):(this.theta=Math.atan2(e,i),this.phi=Math.acos(Bt(t/this.radius,-1,1))),this}clone(){return new this.constructor().copy(this)}};typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:uh}}));typeof window<"u"&&(window.__THREE__?console.warn("WARNING: Multiple instances of Three.js being imported."):window.__THREE__=uh);var Sd={type:"change"},Sh={type:"start"},Td={type:"end"},Ka=new ps,wd=new Rn,Mx=Math.cos(70*Za.DEG2RAD),ja=class extends ri{constructor(e,t){super(),this.object=e,this.domElement=t,this.domElement.style.touchAction="none",this.enabled=!0,this.target=new x,this.cursor=new x,this.minDistance=0,this.maxDistance=1/0,this.minZoom=0,this.maxZoom=1/0,this.minTargetRadius=0,this.maxTargetRadius=1/0,this.minPolarAngle=0,this.maxPolarAngle=Math.PI,this.minAzimuthAngle=-1/0,this.maxAzimuthAngle=1/0,this.enableDamping=!1,this.dampingFactor=.05,this.enableZoom=!0,this.zoomSpeed=1,this.enableRotate=!0,this.rotateSpeed=1,this.enablePan=!0,this.panSpeed=1,this.screenSpacePanning=!0,this.keyPanSpeed=7,this.zoomToCursor=!1,this.autoRotate=!1,this.autoRotateSpeed=2,this.keys={LEFT:"ArrowLeft",UP:"ArrowUp",RIGHT:"ArrowRight",BOTTOM:"ArrowDown"},this.mouseButtons={LEFT:bs.ROTATE,MIDDLE:bs.DOLLY,RIGHT:bs.PAN},this.touches={ONE:Es.ROTATE,TWO:Es.DOLLY_PAN},this.target0=this.target.clone(),this.position0=this.object.position.clone(),this.zoom0=this.object.zoom,this._domElementKeyEvents=null,this.getPolarAngle=function(){return a.phi},this.getAzimuthalAngle=function(){return a.theta},this.getDistance=function(){return this.object.position.distanceTo(this.target)},this.listenToKeyEvents=function(I){I.addEventListener("keydown",ne),this._domElementKeyEvents=I},this.stopListenToKeyEvents=function(){this._domElementKeyEvents.removeEventListener("keydown",ne),this._domElementKeyEvents=null},this.saveState=function(){i.target0.copy(i.target),i.position0.copy(i.object.position),i.zoom0=i.object.zoom},this.reset=function(){i.target.copy(i.target0),i.object.position.copy(i.position0),i.object.zoom=i.zoom0,i.object.updateProjectionMatrix(),i.dispatchEvent(Sd),i.update(),r=s.NONE},this.update=function(){let I=new x,oe=new xn().setFromUnitVectors(e.up,new x(0,1,0)),ve=oe.clone().invert(),de=new x,Ue=new xn,st=new x,ct=2*Math.PI;return function(_e=null){let O=i.object.position;I.copy(O).sub(i.target),I.applyQuaternion(oe),a.setFromVector3(I),i.autoRotate&&r===s.NONE&&L(b(_e)),i.enableDamping?(a.theta+=l.theta*i.dampingFactor,a.phi+=l.phi*i.dampingFactor):(a.theta+=l.theta,a.phi+=l.phi);let me=i.minAzimuthAngle,ge=i.maxAzimuthAngle;isFinite(me)&&isFinite(ge)&&(me<-Math.PI?me+=ct:me>Math.PI&&(me-=ct),ge<-Math.PI?ge+=ct:ge>Math.PI&&(ge-=ct),me<=ge?a.theta=Math.max(me,Math.min(ge,a.theta)):a.theta=a.theta>(me+ge)/2?Math.max(me,a.theta):Math.min(ge,a.theta)),a.phi=Math.max(i.minPolarAngle,Math.min(i.maxPolarAngle,a.phi)),a.makeSafe(),i.enableDamping===!0?i.target.addScaledVector(h,i.dampingFactor):i.target.add(h),i.target.sub(i.cursor),i.target.clampLength(i.minTargetRadius,i.maxTargetRadius),i.target.add(i.cursor),i.zoomToCursor&&C||i.object.isOrthographicCamera?a.radius=K(a.radius):a.radius=K(a.radius*c),I.setFromSpherical(a),I.applyQuaternion(ve),O.copy(i.target).add(I),i.object.lookAt(i.target),i.enableDamping===!0?(l.theta*=1-i.dampingFactor,l.phi*=1-i.dampingFactor,h.multiplyScalar(1-i.dampingFactor)):(l.set(0,0,0),h.set(0,0,0));let Be=!1;if(i.zoomToCursor&&C){let Oe=null;if(i.object.isPerspectiveCamera){let ft=I.length();Oe=K(ft*c);let pt=ft-Oe;i.object.position.addScaledVector(S,pt),i.object.updateMatrixWorld()}else if(i.object.isOrthographicCamera){let ft=new x(P.x,P.y,0);ft.unproject(i.object),i.object.zoom=Math.max(i.minZoom,Math.min(i.maxZoom,i.object.zoom/c)),i.object.updateProjectionMatrix(),Be=!0;let pt=new x(P.x,P.y,0);pt.unproject(i.object),i.object.position.sub(pt).add(ft),i.object.updateMatrixWorld(),Oe=I.length()}else console.warn("WARNING: OrbitControls.js encountered an unknown camera type - zoom to cursor disabled."),i.zoomToCursor=!1;Oe!==null&&(this.screenSpacePanning?i.target.set(0,0,-1).transformDirection(i.object.matrix).multiplyScalar(Oe).add(i.object.position):(Ka.origin.copy(i.object.position),Ka.direction.set(0,0,-1).transformDirection(i.object.matrix),Math.abs(i.object.up.dot(Ka.direction))<Mx?e.lookAt(i.target):(wd.setFromNormalAndCoplanarPoint(i.object.up,i.target),Ka.intersectPlane(wd,i.target))))}else i.object.isOrthographicCamera&&(i.object.zoom=Math.max(i.minZoom,Math.min(i.maxZoom,i.object.zoom/c)),i.object.updateProjectionMatrix(),Be=!0);return c=1,C=!1,Be||de.distanceToSquared(i.object.position)>o||8*(1-Ue.dot(i.object.quaternion))>o||st.distanceToSquared(i.target)>0?(i.dispatchEvent(Sd),de.copy(i.object.position),Ue.copy(i.object.quaternion),st.copy(i.target),!0):!1}}(),this.dispose=function(){i.domElement.removeEventListener("contextmenu",we),i.domElement.removeEventListener("pointerdown",Te),i.domElement.removeEventListener("pointercancel",E),i.domElement.removeEventListener("wheel",se),i.domElement.removeEventListener("pointermove",T),i.domElement.removeEventListener("pointerup",E),i._domElementKeyEvents!==null&&(i._domElementKeyEvents.removeEventListener("keydown",ne),i._domElementKeyEvents=null)};let i=this,s={NONE:-1,ROTATE:0,DOLLY:1,PAN:2,TOUCH_ROTATE:3,TOUCH_PAN:4,TOUCH_DOLLY_PAN:5,TOUCH_DOLLY_ROTATE:6},r=s.NONE,o=1e-6,a=new $n,l=new $n,c=1,h=new x,f=new J,u=new J,d=new J,g=new J,y=new J,m=new J,p=new J,M=new J,_=new J,S=new x,P=new J,C=!1,w=[],D={};function b(I){return I!==null?2*Math.PI/60*i.autoRotateSpeed*I:2*Math.PI/60/60*i.autoRotateSpeed}function v(I){let oe=Math.abs(I)/(100*(window.devicePixelRatio|0));return Math.pow(.95,i.zoomSpeed*oe)}function L(I){l.theta-=I}function F(I){l.phi-=I}let X=function(){let I=new x;return function(ve,de){I.setFromMatrixColumn(de,0),I.multiplyScalar(-ve),h.add(I)}}(),U=function(){let I=new x;return function(ve,de){i.screenSpacePanning===!0?I.setFromMatrixColumn(de,1):(I.setFromMatrixColumn(de,0),I.crossVectors(i.object.up,I)),I.multiplyScalar(ve),h.add(I)}}(),B=function(){let I=new x;return function(ve,de){let Ue=i.domElement;if(i.object.isPerspectiveCamera){let st=i.object.position;I.copy(st).sub(i.target);let ct=I.length();ct*=Math.tan(i.object.fov/2*Math.PI/180),X(2*ve*ct/Ue.clientHeight,i.object.matrix),U(2*de*ct/Ue.clientHeight,i.object.matrix)}else i.object.isOrthographicCamera?(X(ve*(i.object.right-i.object.left)/i.object.zoom/Ue.clientWidth,i.object.matrix),U(de*(i.object.top-i.object.bottom)/i.object.zoom/Ue.clientHeight,i.object.matrix)):(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - pan disabled."),i.enablePan=!1)}}();function G(I){i.object.isPerspectiveCamera||i.object.isOrthographicCamera?c/=I:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),i.enableZoom=!1)}function te(I){i.object.isPerspectiveCamera||i.object.isOrthographicCamera?c*=I:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),i.enableZoom=!1)}function ee(I,oe){if(!i.zoomToCursor)return;C=!0;let ve=i.domElement.getBoundingClientRect(),de=I-ve.left,Ue=oe-ve.top,st=ve.width,ct=ve.height;P.x=de/st*2-1,P.y=-(Ue/ct)*2+1,S.set(P.x,P.y,1).unproject(i.object).sub(i.object.position).normalize()}function K(I){return Math.max(i.minDistance,Math.min(i.maxDistance,I))}function ae(I){f.set(I.clientX,I.clientY)}function ce(I){ee(I.clientX,I.clientX),p.set(I.clientX,I.clientY)}function Ee(I){g.set(I.clientX,I.clientY)}function Z(I){u.set(I.clientX,I.clientY),d.subVectors(u,f).multiplyScalar(i.rotateSpeed);let oe=i.domElement;L(2*Math.PI*d.x/oe.clientHeight),F(2*Math.PI*d.y/oe.clientHeight),f.copy(u),i.update()}function le(I){M.set(I.clientX,I.clientY),_.subVectors(M,p),_.y>0?G(v(_.y)):_.y<0&&te(v(_.y)),p.copy(M),i.update()}function Se(I){y.set(I.clientX,I.clientY),m.subVectors(y,g).multiplyScalar(i.panSpeed),B(m.x,m.y),g.copy(y),i.update()}function Le(I){ee(I.clientX,I.clientY),I.deltaY<0?te(v(I.deltaY)):I.deltaY>0&&G(v(I.deltaY)),i.update()}function Re(I){let oe=!1;switch(I.code){case i.keys.UP:I.ctrlKey||I.metaKey||I.shiftKey?F(2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):B(0,i.keyPanSpeed),oe=!0;break;case i.keys.BOTTOM:I.ctrlKey||I.metaKey||I.shiftKey?F(-2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):B(0,-i.keyPanSpeed),oe=!0;break;case i.keys.LEFT:I.ctrlKey||I.metaKey||I.shiftKey?L(2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):B(i.keyPanSpeed,0),oe=!0;break;case i.keys.RIGHT:I.ctrlKey||I.metaKey||I.shiftKey?L(-2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):B(-i.keyPanSpeed,0),oe=!0;break}oe&&(I.preventDefault(),i.update())}function ke(I){if(w.length===1)f.set(I.pageX,I.pageY);else{let oe=it(I),ve=.5*(I.pageX+oe.x),de=.5*(I.pageY+oe.y);f.set(ve,de)}}function Ge(I){if(w.length===1)g.set(I.pageX,I.pageY);else{let oe=it(I),ve=.5*(I.pageX+oe.x),de=.5*(I.pageY+oe.y);g.set(ve,de)}}function Ie(I){let oe=it(I),ve=I.pageX-oe.x,de=I.pageY-oe.y,Ue=Math.sqrt(ve*ve+de*de);p.set(0,Ue)}function We(I){i.enableZoom&&Ie(I),i.enablePan&&Ge(I)}function N(I){i.enableZoom&&Ie(I),i.enableRotate&&ke(I)}function pe(I){if(w.length==1)u.set(I.pageX,I.pageY);else{let ve=it(I),de=.5*(I.pageX+ve.x),Ue=.5*(I.pageY+ve.y);u.set(de,Ue)}d.subVectors(u,f).multiplyScalar(i.rotateSpeed);let oe=i.domElement;L(2*Math.PI*d.x/oe.clientHeight),F(2*Math.PI*d.y/oe.clientHeight),f.copy(u)}function j(I){if(w.length===1)y.set(I.pageX,I.pageY);else{let oe=it(I),ve=.5*(I.pageX+oe.x),de=.5*(I.pageY+oe.y);y.set(ve,de)}m.subVectors(y,g).multiplyScalar(i.panSpeed),B(m.x,m.y),g.copy(y)}function fe(I){let oe=it(I),ve=I.pageX-oe.x,de=I.pageY-oe.y,Ue=Math.sqrt(ve*ve+de*de);M.set(0,Ue),_.set(0,Math.pow(M.y/p.y,i.zoomSpeed)),G(_.y),p.copy(M);let st=(I.pageX+oe.x)*.5,ct=(I.pageY+oe.y)*.5;ee(st,ct)}function Q(I){i.enableZoom&&fe(I),i.enablePan&&j(I)}function De(I){i.enableZoom&&fe(I),i.enableRotate&&pe(I)}function Te(I){i.enabled!==!1&&(w.length===0&&(i.domElement.setPointerCapture(I.pointerId),i.domElement.addEventListener("pointermove",T),i.domElement.addEventListener("pointerup",E)),ze(I),I.pointerType==="touch"?Pe(I):H(I))}function T(I){i.enabled!==!1&&(I.pointerType==="touch"?be(I):he(I))}function E(I){qe(I),w.length===0&&(i.domElement.releasePointerCapture(I.pointerId),i.domElement.removeEventListener("pointermove",T),i.domElement.removeEventListener("pointerup",E)),i.dispatchEvent(Td),r=s.NONE}function H(I){let oe;switch(I.button){case 0:oe=i.mouseButtons.LEFT;break;case 1:oe=i.mouseButtons.MIDDLE;break;case 2:oe=i.mouseButtons.RIGHT;break;default:oe=-1}switch(oe){case bs.DOLLY:if(i.enableZoom===!1)return;ce(I),r=s.DOLLY;break;case bs.ROTATE:if(I.ctrlKey||I.metaKey||I.shiftKey){if(i.enablePan===!1)return;Ee(I),r=s.PAN}else{if(i.enableRotate===!1)return;ae(I),r=s.ROTATE}break;case bs.PAN:if(I.ctrlKey||I.metaKey||I.shiftKey){if(i.enableRotate===!1)return;ae(I),r=s.ROTATE}else{if(i.enablePan===!1)return;Ee(I),r=s.PAN}break;default:r=s.NONE}r!==s.NONE&&i.dispatchEvent(Sh)}function he(I){switch(r){case s.ROTATE:if(i.enableRotate===!1)return;Z(I);break;case s.DOLLY:if(i.enableZoom===!1)return;le(I);break;case s.PAN:if(i.enablePan===!1)return;Se(I);break}}function se(I){i.enabled===!1||i.enableZoom===!1||r!==s.NONE||(I.preventDefault(),i.dispatchEvent(Sh),Le(I),i.dispatchEvent(Td))}function ne(I){i.enabled===!1||i.enablePan===!1||Re(I)}function Pe(I){switch(re(I),w.length){case 1:switch(i.touches.ONE){case Es.ROTATE:if(i.enableRotate===!1)return;ke(I),r=s.TOUCH_ROTATE;break;case Es.PAN:if(i.enablePan===!1)return;Ge(I),r=s.TOUCH_PAN;break;default:r=s.NONE}break;case 2:switch(i.touches.TWO){case Es.DOLLY_PAN:if(i.enableZoom===!1&&i.enablePan===!1)return;We(I),r=s.TOUCH_DOLLY_PAN;break;case Es.DOLLY_ROTATE:if(i.enableZoom===!1&&i.enableRotate===!1)return;N(I),r=s.TOUCH_DOLLY_ROTATE;break;default:r=s.NONE}break;default:r=s.NONE}r!==s.NONE&&i.dispatchEvent(Sh)}function be(I){switch(re(I),r){case s.TOUCH_ROTATE:if(i.enableRotate===!1)return;pe(I),i.update();break;case s.TOUCH_PAN:if(i.enablePan===!1)return;j(I),i.update();break;case s.TOUCH_DOLLY_PAN:if(i.enableZoom===!1&&i.enablePan===!1)return;Q(I),i.update();break;case s.TOUCH_DOLLY_ROTATE:if(i.enableZoom===!1&&i.enableRotate===!1)return;De(I),i.update();break;default:r=s.NONE}}function we(I){i.enabled!==!1&&I.preventDefault()}function ze(I){w.push(I.pointerId)}function qe(I){delete D[I.pointerId];for(let oe=0;oe<w.length;oe++)if(w[oe]==I.pointerId){w.splice(oe,1);return}}function re(I){let oe=D[I.pointerId];oe===void 0&&(oe=new J,D[I.pointerId]=oe),oe.set(I.pageX,I.pageY)}function it(I){let oe=I.pointerId===w[0]?w[1]:w[0];return D[oe]}i.domElement.addEventListener("contextmenu",we),i.domElement.addEventListener("pointerdown",Te),i.domElement.addEventListener("pointercancel",E),i.domElement.addEventListener("wheel",se,{passive:!1}),this.update()}};var lo=new x;function kn(n,e,t,i,s,r){let o=2*Math.PI*s/4,a=Math.max(r-2*s,0),l=Math.PI/4;lo.copy(e),lo[i]=0,lo.normalize();let c=.5*o/(o+a),h=1-lo.angleTo(n)/l;return Math.sign(lo[t])===1?h*c:a/(o+a)+c+c*(1-h)}var lt=class extends zn{constructor(e=1,t=1,i=1,s=2,r=.1){if(s=s*2+1,r=Math.min(e/2,t/2,i/2,r),super(1,1,1,s,s,s),s===1)return;let o=this.toNonIndexed();this.index=null,this.attributes.position=o.attributes.position,this.attributes.normal=o.attributes.normal,this.attributes.uv=o.attributes.uv;let a=new x,l=new x,c=new x(e,t,i).divideScalar(2).subScalar(r),h=this.attributes.position.array,f=this.attributes.normal.array,u=this.attributes.uv.array,d=h.length/6,g=new x,y=.5/s;for(let m=0,p=0;m<h.length;m+=3,p+=2)switch(a.fromArray(h,m),l.copy(a),l.x-=Math.sign(l.x)*y,l.y-=Math.sign(l.y)*y,l.z-=Math.sign(l.z)*y,l.normalize(),h[m+0]=c.x*Math.sign(a.x)+l.x*r,h[m+1]=c.y*Math.sign(a.y)+l.y*r,h[m+2]=c.z*Math.sign(a.z)+l.z*r,f[m+0]=l.x,f[m+1]=l.y,f[m+2]=l.z,Math.floor(m/d)){case 0:g.set(1,0,0),u[p+0]=kn(g,l,"z","y",r,i),u[p+1]=1-kn(g,l,"y","z",r,t);break;case 1:g.set(-1,0,0),u[p+0]=1-kn(g,l,"z","y",r,i),u[p+1]=1-kn(g,l,"y","z",r,t);break;case 2:g.set(0,1,0),u[p+0]=1-kn(g,l,"x","z",r,e),u[p+1]=kn(g,l,"z","x",r,i);break;case 3:g.set(0,-1,0),u[p+0]=1-kn(g,l,"x","z",r,e),u[p+1]=1-kn(g,l,"z","x",r,i);break;case 4:g.set(0,0,1),u[p+0]=1-kn(g,l,"x","y",r,e),u[p+1]=1-kn(g,l,"y","x",r,t);break;case 5:g.set(0,0,-1),u[p+0]=kn(g,l,"x","y",r,e),u[p+1]=1-kn(g,l,"y","x",r,t);break}}};var Qa=class extends hr{constructor(e=null){super();let t=new zn;t.deleteAttribute("uv");let i=new li({side:Ht}),s=new li,r=5;e!==null&&e._useLegacyLights===!1&&(r=900);let o=new Ms(16777215,r,28,2);o.position.set(.418,16.199,.3),this.add(o);let a=new tt(t,i);a.position.set(-.757,13.219,.717),a.scale.set(31.713,28.305,28.591),this.add(a);let l=new tt(t,s);l.position.set(-10.906,2.009,1.846),l.rotation.set(0,-.195,0),l.scale.set(2.328,7.905,4.651),this.add(l);let c=new tt(t,s);c.position.set(-5.607,-.754,-.758),c.rotation.set(0,.994,0),c.scale.set(1.97,1.534,3.955),this.add(c);let h=new tt(t,s);h.position.set(6.167,.857,7.803),h.rotation.set(0,.561,0),h.scale.set(3.927,6.285,3.687),this.add(h);let f=new tt(t,s);f.position.set(-2.017,.018,6.124),f.rotation.set(0,.333,0),f.scale.set(2.002,4.566,2.064),this.add(f);let u=new tt(t,s);u.position.set(2.291,-.756,-2.621),u.rotation.set(0,-.286,0),u.scale.set(1.546,1.552,1.496),this.add(u);let d=new tt(t,s);d.position.set(-2.193,-.369,-5.547),d.rotation.set(0,.516,0),d.scale.set(3.875,3.487,2.986),this.add(d);let g=new tt(t,gr(50));g.position.set(-16.116,14.37,8.208),g.scale.set(.1,2.428,2.739),this.add(g);let y=new tt(t,gr(50));y.position.set(-16.109,18.021,-8.207),y.scale.set(.1,2.425,2.751),this.add(y);let m=new tt(t,gr(17));m.position.set(14.904,12.198,-1.832),m.scale.set(.15,4.265,6.331),this.add(m);let p=new tt(t,gr(43));p.position.set(-.462,8.89,14.52),p.scale.set(4.38,5.441,.088),this.add(p);let M=new tt(t,gr(20));M.position.set(3.235,11.486,-12.541),M.scale.set(2.5,2,.1),this.add(M);let _=new tt(t,gr(100));_.position.set(0,20,0),_.scale.set(1,.1,1),this.add(_)}dispose(){let e=new Set;this.traverse(t=>{t.isMesh&&(e.add(t.geometry),e.add(t.material))});for(let t of e)t.dispose()}};function gr(n){let e=new $t;return e.color.setScalar(n),e}var el={name:"CopyShader",uniforms:{tDiffuse:{value:null},opacity:{value:1}},vertexShader:`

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


		}`};var Pn=class{constructor(){this.isPass=!0,this.enabled=!0,this.needsSwap=!0,this.clear=!1,this.renderToScreen=!1}setSize(){}render(){console.error("THREE.Pass: .render() must be implemented in derived pass.")}dispose(){}},bx=new lr(-1,1,1,-1,0,1),Th=class extends Et{constructor(){super(),this.setAttribute("position",new Ze([-1,3,0,-1,-1,0,3,-1,0],3)),this.setAttribute("uv",new Ze([0,2,0,0,2,0],2))}},Ex=new Th,Yi=class{constructor(e){this._mesh=new tt(Ex,e)}dispose(){this._mesh.geometry.dispose()}render(e){e.render(this._mesh,bx)}get material(){return this._mesh.material}set material(e){this._mesh.material=e}};var yr=class extends Pn{constructor(e,t){super(),this.textureID=t!==void 0?t:"tDiffuse",e instanceof kt?(this.uniforms=e.uniforms,this.material=e):e&&(this.uniforms=qi.clone(e.uniforms),this.material=new kt({name:e.name!==void 0?e.name:"unspecified",defines:Object.assign({},e.defines),uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader})),this.fsQuad=new Yi(this.material)}render(e,t,i){this.uniforms[this.textureID]&&(this.uniforms[this.textureID].value=i.texture),this.fsQuad.material=this.material,this.renderToScreen?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this.fsQuad.render(e))}dispose(){this.material.dispose(),this.fsQuad.dispose()}};var co=class extends Pn{constructor(e,t){super(),this.scene=e,this.camera=t,this.clear=!0,this.needsSwap=!1,this.inverse=!1}render(e,t,i){let s=e.getContext(),r=e.state;r.buffers.color.setMask(!1),r.buffers.depth.setMask(!1),r.buffers.color.setLocked(!0),r.buffers.depth.setLocked(!0);let o,a;this.inverse?(o=0,a=1):(o=1,a=0),r.buffers.stencil.setTest(!0),r.buffers.stencil.setOp(s.REPLACE,s.REPLACE,s.REPLACE),r.buffers.stencil.setFunc(s.ALWAYS,o,4294967295),r.buffers.stencil.setClear(a),r.buffers.stencil.setLocked(!0),e.setRenderTarget(i),this.clear&&e.clear(),e.render(this.scene,this.camera),e.setRenderTarget(t),this.clear&&e.clear(),e.render(this.scene,this.camera),r.buffers.color.setLocked(!1),r.buffers.depth.setLocked(!1),r.buffers.color.setMask(!0),r.buffers.depth.setMask(!0),r.buffers.stencil.setLocked(!1),r.buffers.stencil.setFunc(s.EQUAL,1,4294967295),r.buffers.stencil.setOp(s.KEEP,s.KEEP,s.KEEP),r.buffers.stencil.setLocked(!0)}},tl=class extends Pn{constructor(){super(),this.needsSwap=!1}render(e){e.state.buffers.stencil.setLocked(!1),e.state.buffers.stencil.setTest(!1)}};var ho=class{constructor(e,t){if(this.renderer=e,this._pixelRatio=e.getPixelRatio(),t===void 0){let i=e.getSize(new J);this._width=i.width,this._height=i.height,t=new Kt(this._width*this._pixelRatio,this._height*this._pixelRatio,{type:Cn}),t.texture.name="EffectComposer.rt1"}else this._width=t.width,this._height=t.height;this.renderTarget1=t,this.renderTarget2=t.clone(),this.renderTarget2.texture.name="EffectComposer.rt2",this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2,this.renderToScreen=!0,this.passes=[],this.copyPass=new yr(el),this.copyPass.material.blending=ni,this.clock=new Wa}swapBuffers(){let e=this.readBuffer;this.readBuffer=this.writeBuffer,this.writeBuffer=e}addPass(e){this.passes.push(e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}insertPass(e,t){this.passes.splice(t,0,e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}removePass(e){let t=this.passes.indexOf(e);t!==-1&&this.passes.splice(t,1)}isLastEnabledPass(e){for(let t=e+1;t<this.passes.length;t++)if(this.passes[t].enabled)return!1;return!0}render(e){e===void 0&&(e=this.clock.getDelta());let t=this.renderer.getRenderTarget(),i=!1;for(let s=0,r=this.passes.length;s<r;s++){let o=this.passes[s];if(o.enabled!==!1){if(o.renderToScreen=this.renderToScreen&&this.isLastEnabledPass(s),o.render(this.renderer,this.writeBuffer,this.readBuffer,e,i),o.needsSwap){if(i){let a=this.renderer.getContext(),l=this.renderer.state.buffers.stencil;l.setFunc(a.NOTEQUAL,1,4294967295),this.copyPass.render(this.renderer,this.writeBuffer,this.readBuffer,e),l.setFunc(a.EQUAL,1,4294967295)}this.swapBuffers()}co!==void 0&&(o instanceof co?i=!0:o instanceof tl&&(i=!1))}}this.renderer.setRenderTarget(t)}reset(e){if(e===void 0){let t=this.renderer.getSize(new J);this._pixelRatio=this.renderer.getPixelRatio(),this._width=t.width,this._height=t.height,e=this.renderTarget1.clone(),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.renderTarget1=e,this.renderTarget2=e.clone(),this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2}setSize(e,t){this._width=e,this._height=t;let i=this._width*this._pixelRatio,s=this._height*this._pixelRatio;this.renderTarget1.setSize(i,s),this.renderTarget2.setSize(i,s);for(let r=0;r<this.passes.length;r++)this.passes[r].setSize(i,s)}setPixelRatio(e){this._pixelRatio=e,this.setSize(this._width,this._height)}dispose(){this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.copyPass.dispose()}};var uo=class extends Pn{constructor(e,t,i=null,s=null,r=null){super(),this.scene=e,this.camera=t,this.overrideMaterial=i,this.clearColor=s,this.clearAlpha=r,this.clear=!0,this.clearDepth=!1,this.needsSwap=!1,this._oldClearColor=new ye}render(e,t,i){let s=e.autoClear;e.autoClear=!1;let r,o;this.overrideMaterial!==null&&(o=this.scene.overrideMaterial,this.scene.overrideMaterial=this.overrideMaterial),this.clearColor!==null&&(e.getClearColor(this._oldClearColor),e.setClearColor(this.clearColor)),this.clearAlpha!==null&&(r=e.getClearAlpha(),e.setClearAlpha(this.clearAlpha)),this.clearDepth==!0&&e.clearDepth(),e.setRenderTarget(this.renderToScreen?null:i),this.clear===!0&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),e.render(this.scene,this.camera),this.clearColor!==null&&e.setClearColor(this._oldClearColor),this.clearAlpha!==null&&e.setClearAlpha(r),this.overrideMaterial!==null&&(this.scene.overrideMaterial=o),e.autoClear=s}};var Ad={name:"LuminosityHighPassShader",shaderID:"luminosityHighPass",uniforms:{tDiffuse:{value:null},luminosityThreshold:{value:1},smoothWidth:{value:1},defaultColor:{value:new ye(0)},defaultOpacity:{value:0}},vertexShader:`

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

		}`};var _r=class n extends Pn{constructor(e,t,i,s){super(),this.strength=t!==void 0?t:1,this.radius=i,this.threshold=s,this.resolution=e!==void 0?new J(e.x,e.y):new J(256,256),this.clearColor=new ye(0,0,0),this.renderTargetsHorizontal=[],this.renderTargetsVertical=[],this.nMips=5;let r=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);this.renderTargetBright=new Kt(r,o,{type:Cn}),this.renderTargetBright.texture.name="UnrealBloomPass.bright",this.renderTargetBright.texture.generateMipmaps=!1;for(let f=0;f<this.nMips;f++){let u=new Kt(r,o,{type:Cn});u.texture.name="UnrealBloomPass.h"+f,u.texture.generateMipmaps=!1,this.renderTargetsHorizontal.push(u);let d=new Kt(r,o,{type:Cn});d.texture.name="UnrealBloomPass.v"+f,d.texture.generateMipmaps=!1,this.renderTargetsVertical.push(d),r=Math.round(r/2),o=Math.round(o/2)}let a=Ad;this.highPassUniforms=qi.clone(a.uniforms),this.highPassUniforms.luminosityThreshold.value=s,this.highPassUniforms.smoothWidth.value=.01,this.materialHighPassFilter=new kt({uniforms:this.highPassUniforms,vertexShader:a.vertexShader,fragmentShader:a.fragmentShader}),this.separableBlurMaterials=[];let l=[3,5,7,9,11];r=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);for(let f=0;f<this.nMips;f++)this.separableBlurMaterials.push(this.getSeperableBlurMaterial(l[f])),this.separableBlurMaterials[f].uniforms.invSize.value=new J(1/r,1/o),r=Math.round(r/2),o=Math.round(o/2);this.compositeMaterial=this.getCompositeMaterial(this.nMips),this.compositeMaterial.uniforms.blurTexture1.value=this.renderTargetsVertical[0].texture,this.compositeMaterial.uniforms.blurTexture2.value=this.renderTargetsVertical[1].texture,this.compositeMaterial.uniforms.blurTexture3.value=this.renderTargetsVertical[2].texture,this.compositeMaterial.uniforms.blurTexture4.value=this.renderTargetsVertical[3].texture,this.compositeMaterial.uniforms.blurTexture5.value=this.renderTargetsVertical[4].texture,this.compositeMaterial.uniforms.bloomStrength.value=t,this.compositeMaterial.uniforms.bloomRadius.value=.1;let c=[1,.8,.6,.4,.2];this.compositeMaterial.uniforms.bloomFactors.value=c,this.bloomTintColors=[new x(1,1,1),new x(1,1,1),new x(1,1,1),new x(1,1,1),new x(1,1,1)],this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors;let h=el;this.copyUniforms=qi.clone(h.uniforms),this.blendMaterial=new kt({uniforms:this.copyUniforms,vertexShader:h.vertexShader,fragmentShader:h.fragmentShader,blending:bi,depthTest:!1,depthWrite:!1,transparent:!0}),this.enabled=!0,this.needsSwap=!1,this._oldClearColor=new ye,this.oldClearAlpha=1,this.basic=new $t,this.fsQuad=new Yi(null)}dispose(){for(let e=0;e<this.renderTargetsHorizontal.length;e++)this.renderTargetsHorizontal[e].dispose();for(let e=0;e<this.renderTargetsVertical.length;e++)this.renderTargetsVertical[e].dispose();this.renderTargetBright.dispose();for(let e=0;e<this.separableBlurMaterials.length;e++)this.separableBlurMaterials[e].dispose();this.compositeMaterial.dispose(),this.blendMaterial.dispose(),this.basic.dispose(),this.fsQuad.dispose()}setSize(e,t){let i=Math.round(e/2),s=Math.round(t/2);this.renderTargetBright.setSize(i,s);for(let r=0;r<this.nMips;r++)this.renderTargetsHorizontal[r].setSize(i,s),this.renderTargetsVertical[r].setSize(i,s),this.separableBlurMaterials[r].uniforms.invSize.value=new J(1/i,1/s),i=Math.round(i/2),s=Math.round(s/2)}render(e,t,i,s,r){e.getClearColor(this._oldClearColor),this.oldClearAlpha=e.getClearAlpha();let o=e.autoClear;e.autoClear=!1,e.setClearColor(this.clearColor,0),r&&e.state.buffers.stencil.setTest(!1),this.renderToScreen&&(this.fsQuad.material=this.basic,this.basic.map=i.texture,e.setRenderTarget(null),e.clear(),this.fsQuad.render(e)),this.highPassUniforms.tDiffuse.value=i.texture,this.highPassUniforms.luminosityThreshold.value=this.threshold,this.fsQuad.material=this.materialHighPassFilter,e.setRenderTarget(this.renderTargetBright),e.clear(),this.fsQuad.render(e);let a=this.renderTargetBright;for(let l=0;l<this.nMips;l++)this.fsQuad.material=this.separableBlurMaterials[l],this.separableBlurMaterials[l].uniforms.colorTexture.value=a.texture,this.separableBlurMaterials[l].uniforms.direction.value=n.BlurDirectionX,e.setRenderTarget(this.renderTargetsHorizontal[l]),e.clear(),this.fsQuad.render(e),this.separableBlurMaterials[l].uniforms.colorTexture.value=this.renderTargetsHorizontal[l].texture,this.separableBlurMaterials[l].uniforms.direction.value=n.BlurDirectionY,e.setRenderTarget(this.renderTargetsVertical[l]),e.clear(),this.fsQuad.render(e),a=this.renderTargetsVertical[l];this.fsQuad.material=this.compositeMaterial,this.compositeMaterial.uniforms.bloomStrength.value=this.strength,this.compositeMaterial.uniforms.bloomRadius.value=this.radius,this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,e.setRenderTarget(this.renderTargetsHorizontal[0]),e.clear(),this.fsQuad.render(e),this.fsQuad.material=this.blendMaterial,this.copyUniforms.tDiffuse.value=this.renderTargetsHorizontal[0].texture,r&&e.state.buffers.stencil.setTest(!0),this.renderToScreen?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(i),this.fsQuad.render(e)),e.setClearColor(this._oldClearColor,this.oldClearAlpha),e.autoClear=o}getSeperableBlurMaterial(e){let t=[];for(let i=0;i<e;i++)t.push(.39894*Math.exp(-.5*i*i/(e*e))/e);return new kt({defines:{KERNEL_RADIUS:e},uniforms:{colorTexture:{value:null},invSize:{value:new J(.5,.5)},direction:{value:new J(.5,.5)},gaussianCoefficients:{value:t}},vertexShader:`varying vec2 vUv;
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
				}`})}getCompositeMaterial(e){return new kt({defines:{NUM_MIPS:e},uniforms:{blurTexture1:{value:null},blurTexture2:{value:null},blurTexture3:{value:null},blurTexture4:{value:null},blurTexture5:{value:null},bloomStrength:{value:1},bloomFactors:{value:null},bloomTintColors:{value:null},bloomRadius:{value:0}},vertexShader:`varying vec2 vUv;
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
				}`})}};_r.BlurDirectionX=new J(1,0);_r.BlurDirectionY=new J(0,1);var Rd={name:"OutputShader",uniforms:{tDiffuse:{value:null},toneMappingExposure:{value:1}},vertexShader:`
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

		}`};var nl=class extends Pn{constructor(){super();let e=Rd;this.uniforms=qi.clone(e.uniforms),this.material=new Ha({name:e.name,uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader}),this.fsQuad=new Yi(this.material),this._outputColorSpace=null,this._toneMapping=null}render(e,t,i){this.uniforms.tDiffuse.value=i.texture,this.uniforms.toneMappingExposure.value=e.toneMappingExposure,(this._outputColorSpace!==e.outputColorSpace||this._toneMapping!==e.toneMapping)&&(this._outputColorSpace=e.outputColorSpace,this._toneMapping=e.toneMapping,this.material.defines={},gt.getTransfer(this._outputColorSpace)===xt&&(this.material.defines.SRGB_TRANSFER=""),this._toneMapping===dh?this.material.defines.LINEAR_TONE_MAPPING="":this._toneMapping===ph?this.material.defines.REINHARD_TONE_MAPPING="":this._toneMapping===mh?this.material.defines.CINEON_TONE_MAPPING="":this._toneMapping===ao?this.material.defines.ACES_FILMIC_TONE_MAPPING="":this._toneMapping===gh&&(this.material.defines.AGX_TONE_MAPPING=""),this.material.needsUpdate=!0),this.renderToScreen===!0?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this.fsQuad.render(e))}dispose(){this.material.dispose(),this.fsQuad.dispose()}};window.__stashBooted=!0;var ep=n=>document.querySelector(n),Pr=(n,e)=>{let t={type:n,...e||{}};try{window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(t))}catch{}try{typeof window.onStashEvent=="function"&&window.onStashEvent(t)}catch{}};var an=(n,e,t)=>Math.max(e,Math.min(t,n)),rn=(n,e,t)=>n+(e-n)*t,wt=(n,e,t,i)=>rn(n,e,1-Math.exp(-t*i)),Me=(n,e)=>n+Math.random()*(e-n),ol=n=>n[Math.floor(Math.random()*n.length)],al=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches,ml=[{id:"cloud",name:"Cloud",shell:"#eef2f7",shade:"#c3ccd9",price:0},{id:"mint",name:"Mint",shell:"#c6f6dd",shade:"#7fd6ad",price:0},{id:"peach",name:"Peach",shell:"#fed7aa",shade:"#f0a46a",price:0},{id:"blush",name:"Blush",shell:"#fbcfe8",shade:"#e79cc4",price:0},{id:"lilac",name:"Lilac",shell:"#ddd6fe",shade:"#a99bf0",price:0},{id:"sky",name:"Sky",shell:"#bae6fd",shade:"#7cc4ec",price:0},{id:"lemon",name:"Lemon",shell:"#fef08a",shade:"#dcc548",price:0},{id:"coral",name:"Coral",shell:"#fecaca",shade:"#ee8f8f",price:0},{id:"graphite",name:"Graphite",shell:"#64748b",shade:"#3f4b5e",price:120},{id:"cherry",name:"Cherry",shell:"#fb7185",shade:"#be123c",price:150},{id:"ocean",name:"Ocean",shell:"#60a5fa",shade:"#1d4ed8",price:150},{id:"gold",name:"Gold",shell:"#fcd34d",shade:"#c08a0c",price:250,metal:!0},{id:"black",name:"Black",shell:"#23272f",shade:"#121419",price:150,gloss:!0}],wr=[{id:"green",name:"Green",hex:"#34d399",price:0},{id:"blue",name:"Blue",hex:"#60a5fa",price:0},{id:"pink",name:"Pink",hex:"#f472b6",price:0},{id:"white",name:"White",hex:"#f1f5f9",price:0},{id:"teal",name:"Teal",hex:"#2dd4bf",price:60},{id:"cyan",name:"Cyan",hex:"#22d3ee",price:60},{id:"purple",name:"Purple",hex:"#a78bfa",price:60},{id:"lime",name:"Lime",hex:"#a3e635",price:60}],Zh=[{id:"dots",name:"Dots",price:0},{id:"big",name:"Big eyes",price:0},{id:"cat",name:"Cat",price:0},{id:"sunny",name:"Sunny",price:0},{id:"robot",name:"Robot",price:0},{id:"calm",name:"Calm",price:0},{id:"wink",name:"Wink",price:80},{id:"smirk",name:"Smirk",price:80},{id:"tongue",name:"Cheeky",price:80},{id:"kawaii",name:"Squee",price:90},{id:"shy",name:"Shy",price:90},{id:"heart",name:"Heart eyes",price:100},{id:"star",name:"Star eyes",price:100},{id:"sparkle",name:"Sparkle",price:120},{id:"pixel",name:"Pixel",price:120},{id:"money",name:"Money eyes",price:150}],Sl=[["hat","Hats"],["top","Tops"],["neck","Neck"],["hand","Hand"],["back","Back"],["bag","Bags"],["glasses","Glasses"],["watch","Watches"]],Jh={hat:[{id:"bow",name:"Bow",price:60},{id:"beanie",name:"Beanie",price:80},{id:"cap",name:"Cap",price:100},{id:"bucket",name:"Bucket hat",price:120},{id:"headphones",name:"Headphones",price:150},{id:"crown",name:"Crown",price:600},{id:"party",name:"Party hat",price:70},{id:"beret",name:"Beret",price:90},{id:"chef",name:"Chef hat",price:110},{id:"tophat",name:"Top hat",price:140},{id:"flowercrown",name:"Flower crown",price:160}],top:[{id:"tee",name:"Coin tee",price:60},{id:"stripes",name:"Stripes",price:90},{id:"hawaiian",name:"Hawaiian",price:120},{id:"hoodie",name:"Hoodie",price:150},{id:"varsity",name:"Varsity",price:200},{id:"suit",name:"Suit",price:250},{id:"tiedye",name:"Tie-dye",price:110},{id:"football",name:"Football shirt",price:140},{id:"denim",name:"Denim jacket",price:180},{id:"puffer",name:"Puffer jacket",price:220}],neck:[{id:"bowtie",name:"Bow tie",price:50},{id:"scarf",name:"Scarf",price:100},{id:"chain",name:"Gold chain",price:180},{id:"chain67",name:"67 chain",price:67},{id:"bandana",name:"Bandana",price:70},{id:"medal",name:"Gold medal",price:120},{id:"pearls",name:"Pearls",price:160}],hand:[{id:"matcha",name:"Iced matcha",price:90},{id:"boba",name:"Boba tea",price:90},{id:"coin",name:"Gold coin",price:50},{id:"balloon",name:"Balloon",price:70},{id:"receipt",name:"Receipt",price:40},{id:"icecream",name:"Ice cream",price:60},{id:"coffee",name:"Coffee",price:80},{id:"piggy",name:"Piggy bank",price:100},{id:"phone",name:"Phone",price:130}],back:[{id:"backpack",name:"Backpack",price:150},{id:"cape",name:"Cape",price:300},{id:"wings",name:"Wings",price:350},{id:"jetpack",name:"Jetpack",price:400},{id:"skateboard",name:"Skateboard",price:220},{id:"guitar",name:"Guitar",price:280}],bag:[{id:"bumbag",name:"Bum bag",price:90},{id:"crossbody",name:"Crossbody",price:120},{id:"moneysack",name:"Money sack",price:200},{id:"tote",name:"Tote bag",price:100}],glasses:[{id:"round",name:"Round specs",price:90},{id:"star",name:"Star specs",price:120},{id:"shades",name:"Shades",price:150},{id:"visor",name:"Cyber visor",price:200},{id:"hearts",name:"Heart specs",price:110},{id:"goggles",name:"Ski goggles",price:170}],watch:[{id:"sport",name:"Sport",price:80},{id:"classic",name:"Classic",price:120},{id:"smart",name:"Smart",price:150},{id:"diamond",name:"Diamond",price:500},{id:"beads",name:"Bead bracelet",price:60},{id:"fitband",name:"Fitness band",price:160}]},tp=new Set(["hat","glasses"]),$h=new Set(["beanie","cap","bucket","headphones","tophat","beret","chef"]),ll=["baby","kid","teen","grown"],Sx=["ok","low","glitch","critical","dead"];var np={baby:.84,kid:.88,teen:.96,grown:1.04},fo={shell:"#a8b0bc",shade:"#7c8594"},Kh={hat:null,top:null,neck:null,hand:null,back:null,bag:null,glasses:null,watch:null},Tx={colour:"cloud",led:"green",face:"dots",wear:{...Kh}},$={...Tx,wear:{...Kh},stage:"baby",life:"ok",mood:"happy"},Vn=()=>ll.includes($.stage)?$.stage:"baby";var Cd=()=>["low","glitch","critical"].includes($.life),Ar=()=>(wr.find(n=>n.id===$.led)||wr[0]).hex,jh=()=>ml.find(n=>n.id===$.colour)||ml[0],Gn=ep("#c"),Qh=ep("#stage"),cn;try{cn=new Kr({canvas:Gn,antialias:!0,alpha:!0,powerPreference:"high-performance"})}catch(n){throw Pr("error",{reason:"no_webgl"}),n}cn.setPixelRatio(Math.min(window.devicePixelRatio||1,2));cn.toneMapping=ao;cn.toneMappingExposure=.86;cn.shadowMap.enabled=!0;cn.shadowMap.type=fh;var _t=new hr,wx=new cr(cn);_t.environment=wx.fromScene(new Qa,.04).texture;var Pd=(n,e,t)=>{let i=document.createElement("canvas");i.width=64,i.height=256;let s=i.getContext("2d"),r=s.createRadialGradient(32,100,0,32,110,190);r.addColorStop(0,n),r.addColorStop(.48,e),r.addColorStop(1,t),s.fillStyle=r,s.fillRect(0,0,64,256);let o=new ys(i);return o.colorSpace=Dt,o},Fh={live:Pd("#2a3f66","#182644","#0f182b"),dead:Pd("#323b4b","#1e2430","#10141b")};_t.background=Fh.live;var qt=new nn(34,1,.1,60);qt.position.set(.9,1.3,5);var Dn=null,Ln=null,Id=null,Ax=new $t({color:0}),Rx=new ur({color:0}),wh=new Map,Cx=n=>{let e=n.material;return!e||Array.isArray(e)?!1:e===Pl?!0:!!(e.emissive&&(e.emissiveIntensity||0)*Math.max(e.emissive.r,e.emissive.g,e.emissive.b)>.9)};try{let n=()=>new Kt(1,1,{type:Cn,samples:4});Ln=new ho(cn,n()),Ln.renderToScreen=!1,Ln.addPass(new uo(_t,qt)),Id=new _r(new J(256,256),.55,.3,.32),Ln.addPass(Id);let e=new yr(new kt({uniforms:{baseTexture:{value:null},bloomTexture:{value:Ln.renderTarget2.texture}},vertexShader:"varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",fragmentShader:"uniform sampler2D baseTexture; uniform sampler2D bloomTexture; varying vec2 vUv; void main() { gl_FragColor = texture2D(baseTexture, vUv) + vec4(texture2D(bloomTexture, vUv).rgb, 0.0); }"}),"baseTexture");e.needsSwap=!0,Dn=new ho(cn,n()),Dn.addPass(new uo(_t,qt)),Dn.addPass(e),Dn.addPass(new nl)}catch{Dn=null,Ln=null}var Ss={frames:0,time:0,checked:!1},gl=()=>{if(!Dn||!Ln){cn.render(_t,qt);return}let n=_t.background;_t.background=null,_t.traverse(e=>{(e.isMesh&&!Cx(e)||e.isLine)&&(wh.set(e,e.material),e.material=e.isLine?Rx:Ax)}),Ln.render(),wh.forEach((e,t)=>{t.material=e}),wh.clear(),_t.background=n,Dn.render()},It=new ja(qt,Gn);It.enableDamping=!0;It.dampingFactor=.08;It.enablePan=!1;It.rotateSpeed=.75;It.zoomSpeed=.8;It.minPolarAngle=.28;It.maxPolarAngle=Math.PI*.54;It.target.set(0,.9,0);var zh=new Va(14543103,1712952,.85);_t.add(zh);var Ii=new pr(16774890,2.3);Ii.position.set(2.4,4.2,3.2);Ii.castShadow=!0;Ii.shadow.mapSize.set(2048,2048);Object.assign(Ii.shadow.camera,{left:-2.2,right:2.2,top:3.2,bottom:-1.2,near:.5,far:14});Ii.shadow.bias=-4e-4;Ii.shadow.normalBias=.025;_t.add(Ii);var Mo=new pr(8246268,1.7);Mo.position.set(-3,2.6,-3.2);_t.add(Mo);var ip=new pr(12891645,.5);ip.position.set(-3,1.2,2.5);_t.add(ip);function ut(n,e,t,i={}){let s=document.createElement("canvas");s.width=n,s.height=e;let r=s.getContext("2d");t(r,n,e);let o=new ys(s);return o.colorSpace=i.linear?vn:Dt,o.anisotropy=4,i.repeat&&(o.wrapS=o.wrapT=qr,o.repeat.set(i.repeat[0],i.repeat[1])),o}function Tl(n){return(e,t,i)=>{let s=e.createRadialGradient(t/2,i/2,0,t/2,i/2,t/2);n.forEach(([r,o])=>s.addColorStop(r,o)),e.fillStyle=s,e.fillRect(0,0,t,i)}}var Px=new $t({map:ut(256,256,Tl([[0,"rgba(148,170,210,0.20)"],[.55,"rgba(120,140,180,0.08)"],[1,"rgba(0,0,0,0)"]])),transparent:!0,depthWrite:!1}),sp=new tt(new wi(2.6,64),Px);sp.rotation.x=-Math.PI/2;_t.add(sp);var rp=new $t({color:3462041,transparent:!0,opacity:.16,depthWrite:!1}),eu=new tt(new Ba(1.62,1.645,96),rp);eu.rotation.x=-Math.PI/2;eu.position.y=.003;_t.add(eu);var wl=new tt(new Mn(7,7),new ka({opacity:.3}));wl.rotation.x=-Math.PI/2;wl.position.y=.002;wl.receiveShadow=!0;_t.add(wl);var Al=new tt(new Mn(1.7,1.7),new $t({map:ut(128,128,Tl([[0,"rgba(2,6,14,0.75)"],[.5,"rgba(2,6,14,0.3)"],[1,"rgba(2,6,14,0)"]])),transparent:!0,depthWrite:!1}));Al.rotation.x=-Math.PI/2;Al.position.y=.004;_t.add(Al);var $i=(n,e={})=>new Ve({color:n,roughness:.42,metalness:0,clearcoat:.6,clearcoatRoughness:.28,...e}),Ne={shell:$i("#eef2f7",{sheen:.4,sheenColor:new ye("#ffffff"),sheenRoughness:.6}),shade:$i("#c3ccd9",{roughness:.5}),sleeve:$i("#eef2f7"),fore:$i("#eef2f7"),leg:$i("#c3ccd9",{roughness:.5}),dark:$i("#0b1220",{roughness:.25,clearcoat:1}),led:new li({color:0,emissive:new ye("#34d399"),emissiveIntensity:2.4,roughness:.3}),gold:new Ve({color:"#f5c542",metalness:1,roughness:.2,clearcoat:.5}),silver:new Ve({color:"#eef2f7",metalness:1,roughness:.14,clearcoat:.6}),glass:new Ve({color:"#ffffff",roughness:.05,metalness:0,transparent:!0,opacity:.28,clearcoat:1,side:mt,depthWrite:!1})},Ah=new Map,ie=(n,e)=>{let t=n+JSON.stringify(e||{});return Ah.has(t)||Ah.set(t,$i(n,e)),Ah.get(t)},Ix=(n,e=2)=>new li({color:0,emissive:new ye(n),emissiveIntensity:e});function z(n,e,t,i){let s=new tt(n,e);return s.castShadow=!0,s.receiveShadow=!0,i&&(s.userData.part=i),t&&t.add(s),s}var ue=(n,e=0,t=0,i=0)=>{let s=new Bi;return s.position.set(e,t,i),n&&n.add(s),s};function Rl(n,e,t,i){let s=n[0]-e,r=n[1]-e,o=n[2]-e,a=Math.max(Math.abs(t)-s,0),l=Math.max(Math.abs(i)-r,0),c=a*a+l*l;return c>=e*e?o:o+Math.sqrt(e*e-c)}function ws(n,e,t,i,s,r,o,a=44,l=30){let c=new Mn(n,e,a,l),h=c.attributes.position;for(let f=0;f<h.count;f++){let u=h.getX(f)+t,d=h.getY(f)+i;h.setXYZ(f,u,d,Rl(s,r,u,d)+o)}return c.computeVertexNormals(),c}var Ki=[.64,.54,.5],Ci=.4,tu=[.56,.54,.49],Cl=.48,Rs=[.4,.3,.31],Kn=.24,Is=.48,yl=.3,nu=512,op=348,Lo=document.createElement("canvas");Lo.width=nu;Lo.height=op;var Lx=Lo.getContext("2d"),So=new ys(Lo);So.colorSpace=Dt;So.anisotropy=8;var Pl=new Ve({color:16777215,map:So,emissive:16777215,emissiveMap:So,emissiveIntensity:1.3,roughness:.16,metalness:0,clearcoat:1,clearcoatRoughness:.05,alphaTest:.5});function bn(n,e,t,i,s,r){n.beginPath(),n.moveTo(e+r,t),n.arcTo(e+i,t,e+i,t+s,r),n.arcTo(e+i,t+s,e,t+s,r),n.arcTo(e,t+s,e,t,r),n.arcTo(e,t,e+i,t,r),n.closePath()}function Do(n,e,t,i){let s=e/nu;n.save(),n.setTransform(1,0,0,1,0,0),n.clearRect(0,0,e,t),bn(n,0,0,e,t,t*.44),n.fillStyle=i.expr==="off"?"#070b13":"#0b1220",n.fill(),n.clip();let r=n.createRadialGradient(e*.38,t*.3,4,e*.5,t*.5,e*.62);if(r.addColorStop(0,"rgba(120,160,255,0.06)"),r.addColorStop(1,"rgba(0,0,0,0.3)"),n.fillStyle=r,n.fillRect(0,0,e,t),n.save(),i.crt){let v=Math.max(.015,1-i.crt*1.25),L=i.crt>.8?Math.max(.02,1-(i.crt-.8)*5):1;n.translate(e/2,t/2),n.scale(L,v),n.translate(-e/2,-t/2)}let o=i.col,a=i.glow??1;n.fillStyle=o,n.strokeStyle=o,n.lineCap="round",n.lineJoin="round",n.shadowColor=o,n.shadowBlur=26*s*a;let l=(i.lx||0)*24*s,c=(i.ly||0)*16*s,h=164*s+l,f=348*s+l,u=164*s+c,d=256*s+l,g=250*s+c,y=i.blink||0,m=(v,L,F)=>{n.save(),n.translate(v,L),n.scale(1,Math.max(.1,1-y)),F(),n.restore()},p=(v,L,F)=>{n.beginPath(),n.arc(v,L,F,0,Math.PI*2),n.fill()},M=(v,L,F,X=g)=>{n.lineWidth=F*s,n.beginPath(),n.moveTo(d-v*s,X),n.quadraticCurveTo(d,X+L*s,d+v*s,X),n.stroke()},_=(v,L)=>{n.beginPath(),n.moveTo(d-v*s,g-8*s),n.quadraticCurveTo(d,g+L*s,d+v*s,g-8*s),n.closePath(),n.fill()},S=(v,L,F,X)=>{n.lineWidth=X*s,n.beginPath(),n.arc(v,L+F*.45*s,F*s,Math.PI*1.12,Math.PI*1.88),n.stroke()},P=(v,L,F)=>{n.save(),n.shadowBlur=0,n.fillStyle="rgba(255,255,255,0.92)",p(v*s,L*s,F*s),n.restore()},C=1+(i.chub||0)*.7,w=(v=.42)=>{n.save(),n.shadowBlur=0,n.fillStyle=`rgba(251,113,133,${Math.min(.85,v*(1+(i.chub||0)*.5))})`,n.beginPath(),n.ellipse(90*s+l*.5,240*s+c*.5,34*s*C,18*s*C,0,0,Math.PI*2),n.ellipse(422*s+l*.5,240*s+c*.5,34*s*C,18*s*C,0,0,Math.PI*2),n.fill(),n.restore()},D=v=>{n.save(),n.shadowBlur=0,n.strokeStyle=`rgba(226,232,240,${v})`,n.lineWidth=5*s,n.beginPath(),n.moveTo(430*s,0),n.lineTo(388*s,72*s),n.lineTo(428*s,124*s),n.lineTo(356*s,206*s),n.lineTo(386*s,300*s),n.moveTo(388*s,72*s),n.lineTo(318*s,60*s),n.moveTo(428*s,124*s),n.lineTo(500*s,150*s),n.moveTo(356*s,206*s),n.lineTo(300*s,236*s),n.stroke(),n.restore()};switch(i.expr){case"big":m(h,u,()=>{p(0,0,54*s),P(-16,-18,15)}),m(f,u,()=>{p(0,0,54*s),P(-16,-18,15)}),M(34,28,18,g+10*s),w();break;case"cat":m(h,u,()=>p(0,0,30*s)),m(f,u,()=>p(0,0,30*s)),n.beginPath(),n.moveTo(d-14*s,g-36*s),n.lineTo(d+14*s,g-36*s),n.lineTo(d,g-22*s),n.closePath(),n.fill(),n.lineWidth=15*s,n.beginPath(),n.moveTo(d-52*s,g-4*s),n.quadraticCurveTo(d-26*s,g+32*s,d,g-6*s),n.quadraticCurveTo(d+26*s,g+32*s,d+52*s,g-4*s),n.stroke(),n.lineWidth=7*s,n.beginPath(),n.moveTo(34*s,206*s),n.lineTo(104*s,220*s),n.moveTo(34*s,250*s),n.lineTo(104*s,240*s),n.moveTo(478*s,206*s),n.lineTo(408*s,220*s),n.moveTo(478*s,250*s),n.lineTo(408*s,240*s),n.stroke(),w(.3);break;case"sunny":S(h,u,40,20),S(f,u,40,20),_(62,78),w(.5);break;case"wink":m(h,u,()=>p(0,0,36*s)),n.lineWidth=20*s,n.beginPath(),n.moveTo(f-36*s,u+6*s),n.quadraticCurveTo(f,u-30*s,f+36*s,u+6*s),n.stroke(),M(54,40,20),n.save(),n.shadowBlur=0,n.fillStyle="#fb7185",n.beginPath(),n.ellipse(d+22*s,g+26*s,16*s,13*s,0,0,Math.PI),n.fill(),n.restore(),w();break;case"pixel":{let v=22*s,L=(F,X,U,B)=>n.fillRect(U+F*v-v/2,B+X*v-v/2,v*.9,v*.9);m(h,u,()=>{L(-.5,-.5,0,0),L(.5,-.5,0,0),L(-.5,.5,0,0),L(.5,.5,0,0)}),m(f,u,()=>{L(-.5,-.5,0,0),L(.5,-.5,0,0),L(-.5,.5,0,0),L(.5,.5,0,0)}),[[-3,0],[-2,1],[-1,1],[0,1],[1,1],[2,1],[3,0]].forEach(([F,X])=>L(F,X,d,g-6*s)),n.save(),n.shadowBlur=0,n.fillStyle="rgba(11,18,32,0.55)";for(let F=0;F<e;F+=8*s)n.fillRect(F,0,2*s,t);for(let F=0;F<t;F+=8*s)n.fillRect(0,F,e,2*s);n.restore();break}case"worried":m(h,u+18*s,()=>p(0,0,26*s)),m(f,u+18*s,()=>p(0,0,26*s)),n.lineWidth=15*s,n.beginPath(),n.moveTo(h-44*s,u-36*s),n.lineTo(h+30*s,u-14*s),n.moveTo(f+44*s,u-36*s),n.lineTo(f-30*s,u-14*s),n.stroke(),n.lineWidth=17*s,n.beginPath(),n.moveTo(d-60*s,g+20*s),n.quadraticCurveTo(d-30*s,g-6*s,d,g+12*s),n.quadraticCurveTo(d+30*s,g+30*s,d+60*s,g+6*s),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="#7dd3fc",n.beginPath(),n.moveTo(452*s,56*s),n.quadraticCurveTo(474*s,92*s,452*s,100*s),n.quadraticCurveTo(430*s,92*s,452*s,56*s),n.fill(),n.restore();break;case"cheer":S(h,u,44,24),S(f,u,44,24),_(66,92),w(.55);break;case"squint":n.lineWidth=22*s,[h,f].forEach(v=>{n.beginPath(),n.moveTo(v-36*s,u+18*s),n.lineTo(v,u-16*s),n.lineTo(v+36*s,u+18*s),n.stroke()}),_(60,84),w(.6);break;case"sleepy":[h,f].forEach(v=>{n.beginPath(),n.arc(v,u+4*s,34*s,0,Math.PI),n.closePath(),n.fill(),n.lineWidth=10*s,n.beginPath(),n.moveTo(v-42*s,u+2*s),n.lineTo(v+42*s,u+2*s),n.stroke()}),M(22,6,16,g+8*s);break;case"dizzy":n.lineWidth=11*s,[h,f].forEach((v,L)=>{n.beginPath();for(let F=0;F<Math.PI*4.2;F+=.2){let X=(4+F*6.5)*s,U=F*(L?-1:1)+i.t*6,B=v+Math.cos(U)*X,G=u+Math.sin(U)*X;F===0?n.moveTo(B,G):n.lineTo(B,G)}n.stroke()}),n.lineWidth=15*s,n.beginPath(),n.moveTo(d-56*s,g+10*s);for(let v=1;v<=8;v++)n.lineTo(d-56*s+v*14*s,g+10*s+(v%2?-12:12)*s);n.stroke();break;case"glitch":{m(h,u,()=>p(0,0,34*s)),n.fillRect(f-40*s,u-6*s,80*s,24*s),n.lineWidth=15*s,n.beginPath(),n.moveTo(d-64*s,g+10*s);for(let L=1;L<=6;L++)n.lineTo(d-64*s+L*21.3*s,g+10*s+(L%2?-22:0)*s);n.stroke(),n.shadowBlur=0,n.globalAlpha=.3,n.fillRect(0,70*s,e,16*s),n.fillRect(70*s,284*s,e*.6,10*s),n.globalAlpha=1;let v=3+Math.floor(Math.random()*4);for(let L=0;L<v;L++){let F=Math.random()*t,X=(6+Math.random()*34)*s,U=(Math.random()-.5)*80*s;n.drawImage((Lo===n.canvas,n.canvas),0,F,e,X,U,F,e,X)}for(let L=0;L<6;L++)n.globalAlpha=.22,n.fillRect(Math.random()*e,Math.random()*t,Me(8,60)*s,Me(4,14)*s);n.globalAlpha=1;break}case"critical":n.lineWidth=20*s,[h,f].forEach(v=>{n.beginPath(),n.moveTo(v-30*s,u-30*s),n.lineTo(v+30*s,u+30*s),n.moveTo(v+30*s,u-30*s),n.lineTo(v-30*s,u+30*s),n.stroke()}),n.lineWidth=18*s,n.beginPath(),n.moveTo(d-56*s,g+26*s),n.quadraticCurveTo(d,g-28*s,d+56*s,g+26*s),n.stroke(),D(.85);break;case"off":n.shadowBlur=0,n.strokeStyle="#2b3646",n.lineWidth=14*s,n.beginPath(),n.arc(256*s,176*s,46*s,-Math.PI/2+.65,-Math.PI/2-.65+Math.PI*2),n.stroke(),n.beginPath(),n.moveTo(256*s,112*s),n.lineTo(256*s,172*s),n.stroke(),D(.55);break;case"boot":{n.font=`700 ${78*s}px Fredoka, 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("STASH",e/2,t*.42),n.lineWidth=6*s,bn(n,e*.25,t*.62,e*.5,24*s,12*s),n.stroke(),bn(n,e*.25+6*s,t*.62+6*s,Math.max(1,(e*.5-12*s)*an(i.progress,0,1)),12*s,6*s),n.fill();break}case"charge":{let v=e*.3,L=t*.28,F=e*.36,X=t*.44;n.lineWidth=14*s,bn(n,v,L,F,X,22*s),n.stroke(),n.fillRect(v+F+8*s,L+X*.32,18*s,X*.36),bn(n,v+18*s,L+18*s,Math.max(1,(F-36*s)*an(i.progress,0,1)),X-36*s,10*s),n.fill(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.moveTo(e*.5+6*s,L+26*s),n.lineTo(e*.45,t*.52),n.lineTo(e*.5,t*.52),n.lineTo(e*.48,L+X-26*s),n.lineTo(e*.56,t*.46),n.lineTo(e*.51,t*.46),n.closePath(),n.fill();break}case"robot":m(h,u,()=>{bn(n,-36*s,-26*s,72*s,52*s,12*s),n.fill()}),m(f,u,()=>{bn(n,-36*s,-26*s,72*s,52*s,12*s),n.fill()}),bn(n,d-64*s,g-6*s,128*s,20*s,8*s),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",[-22,0,22].forEach(v=>n.fillRect(d+(v-3)*s,g-8*s,6*s,24*s)),n.restore();break;case"calm":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.arc(v,u-14*s,36*s,Math.PI*.15,Math.PI*.85),n.stroke()}),M(36,22,16,g+4*s),w(.38);break;case"smirk":m(h,u+6*s,()=>p(0,0,32*s)),m(f,u+6*s,()=>p(0,0,32*s)),n.lineWidth=13*s,n.beginPath(),n.moveTo(f-40*s,u-48*s),n.quadraticCurveTo(f,u-74*s,f+42*s,u-52*s),n.stroke(),n.lineWidth=18*s,n.beginPath(),n.moveTo(d-52*s,g+14*s),n.quadraticCurveTo(d+10*s,g+30*s,d+58*s,g-14*s),n.stroke(),w(.3);break;case"tongue":m(h,u,()=>p(0,0,32*s)),n.lineWidth=18*s,n.beginPath(),n.moveTo(f-34*s,u-18*s),n.lineTo(f+30*s,u),n.lineTo(f-34*s,u+18*s),n.stroke(),_(58,62),n.save(),n.shadowBlur=0,n.fillStyle="#fb7185",n.beginPath(),n.ellipse(d+14*s,g+30*s,24*s,26*s,0,0,Math.PI*2),n.fill(),n.strokeStyle="#be123c",n.lineWidth=4*s,n.beginPath(),n.moveTo(d+14*s,g+14*s),n.lineTo(d+14*s,g+38*s),n.stroke(),n.restore(),w(.45);break;case"kawaii":n.lineWidth=20*s,n.beginPath(),n.moveTo(h-32*s,u-30*s),n.lineTo(h+26*s,u),n.lineTo(h-32*s,u+30*s),n.stroke(),n.beginPath(),n.moveTo(f+32*s,u-30*s),n.lineTo(f-26*s,u),n.lineTo(f+32*s,u+30*s),n.stroke(),n.lineWidth=14*s,n.beginPath(),n.moveTo(d-40*s,g),n.quadraticCurveTo(d-20*s,g+30*s,d,g+2*s),n.quadraticCurveTo(d+20*s,g+30*s,d+40*s,g),n.stroke(),w(.7);break;case"shy":m(h-10*s,u+20*s,()=>p(0,0,31*s)),m(f-10*s,u+20*s,()=>p(0,0,31*s)),n.lineWidth=12*s,n.beginPath(),n.moveTo(d-30*s,g+14*s),n.quadraticCurveTo(d-15*s,g+4*s,d,g+14*s),n.quadraticCurveTo(d+15*s,g+24*s,d+30*s,g+14*s),n.stroke(),w(.8),n.save(),n.shadowBlur=0,n.strokeStyle="rgba(251,113,133,0.9)",n.lineWidth=5*s,[70,92,114,398,420,442].forEach(v=>{n.beginPath(),n.moveTo(v*s+l*.5,228*s+c*.5),n.lineTo((v-10)*s+l*.5,252*s+c*.5),n.stroke()}),n.restore();break;case"heart":{let v=(F,X,U)=>{n.beginPath(),n.moveTo(F,X+U*.9),n.bezierCurveTo(F-U*1.6,X-U*.1,F-U*.9,X-U*1.3,F,X-U*.45),n.bezierCurveTo(F+U*.9,X-U*1.3,F+U*1.6,X-U*.1,F,X+U*.9),n.fill()};n.save(),n.fillStyle="#fb7185",n.shadowColor="#fb7185";let L=1+Math.sin((i.t||0)*7)*.06;m(h,u,()=>v(0,0,44*s*L)),m(f,u,()=>v(0,0,44*s*L)),n.restore(),_(54,70);break}case"star":{let v=(F,X,U,B)=>{n.beginPath();for(let G=0;G<10;G++){let te=G/10*Math.PI*2-Math.PI/2,ee=G%2?B:U;n.lineTo(F+Math.cos(te)*ee,X+Math.sin(te)*ee)}n.closePath(),n.fill()};n.save(),n.fillStyle="#fde047",n.shadowColor="#fde047";let L=Math.sin((i.t||0)*3)*.12;[h,f].forEach(F=>m(F,u,()=>{n.rotate(L),v(0,0,52*s,22*s)})),n.restore(),_(60,80),w(.4);break}case"sparkle":m(h,u,()=>{p(0,0,56*s),P(-18,-20,17),P(16,18,8)}),m(f,u,()=>{p(0,0,56*s),P(-18,-20,17),P(16,18,8)}),n.lineWidth=14*s,n.beginPath(),n.arc(d,g+8*s,16*s,0,Math.PI*2),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="rgba(255,255,255,0.9)",[[70,80,12],[450,70,10],[440,270,8]].forEach(([v,L,F])=>{let X=.6+.4*Math.abs(Math.sin((i.t||0)*4+v));n.beginPath(),n.moveTo(v*s,(L-F*1.8*X)*s),n.lineTo((v+F*.4)*s,L*s),n.lineTo(v*s,(L+F*1.8*X)*s),n.lineTo((v-F*.4)*s,L*s),n.closePath(),n.fill(),n.beginPath(),n.moveTo((v-F*1.8*X)*s,L*s),n.lineTo(v*s,(L+F*.4)*s),n.lineTo((v+F*1.8*X)*s,L*s),n.lineTo(v*s,(L-F*.4)*s),n.closePath(),n.fill()}),n.restore(),w(.5);break;case"money":n.save(),n.fillStyle="#fbbf24",n.shadowColor="#fbbf24",n.font=`800 ${128*s}px -apple-system, 'Helvetica Neue', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",[h,f].forEach(v=>m(v,u+6*s,()=>n.fillText("\xA3",0,0))),n.restore(),_(70,86),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.fillRect(d-64*s,g-8*s,128*s,10*s),n.restore();break;case"sip":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.arc(v,u-10*s,34*s,Math.PI*.18,Math.PI*.82),n.stroke()}),n.beginPath(),n.ellipse(d-20*s,g+6*s,15*s,12*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d-20*s,g+6*s,6*s,5*s,0,0,Math.PI*2),n.fill(),n.restore(),w(.6);break;case"content":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.arc(v,u+18*s,36*s,Math.PI*1.15,Math.PI*1.85),n.stroke()}),M(40,26,16,g+4*s),w(.7);break;case"yawn":n.lineWidth=14*s,[h,f].forEach(v=>{n.beginPath(),n.moveTo(v-36*s,u+4*s),n.quadraticCurveTo(v,u+18*s,v+36*s,u+4*s),n.stroke()}),n.beginPath(),n.ellipse(d,g+14*s,30*s,40*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d,g+16*s,19*s,28*s,0,0,Math.PI*2),n.fill(),n.restore();break;case"surprised":m(h,u-6*s,()=>{p(0,0,40*s),P(-12,-14,11)}),m(f,u-6*s,()=>{p(0,0,40*s),P(-12,-14,11)}),n.lineWidth=14*s,n.beginPath(),n.ellipse(d,g+12*s,20*s,26*s,0,0,Math.PI*2),n.stroke();break;case"angry":n.lineWidth=17*s,n.beginPath(),n.moveTo(h-46*s,u-44*s),n.lineTo(h+36*s,u-12*s),n.moveTo(f+46*s,u-44*s),n.lineTo(f-36*s,u-12*s),n.stroke(),[h,f].forEach(v=>{n.beginPath(),n.arc(v,u+8*s,30*s,0,Math.PI),n.closePath(),n.fill()}),n.lineWidth=18*s,n.beginPath(),n.moveTo(d-50*s,g+26*s),n.quadraticCurveTo(d,g-18*s,d+50*s,g+26*s),n.stroke();break;case"stuffed":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.arc(v,u+18*s,34*s,Math.PI*1.15,Math.PI*1.85),n.stroke()}),n.lineWidth=12*s,n.beginPath(),n.ellipse(d,g+8*s,13*s,15*s,0,0,Math.PI*2),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="rgba(251,113,133,0.75)",n.beginPath(),n.ellipse(96*s,236*s,48*s,30*s,0,0,Math.PI*2),n.ellipse(416*s,236*s,48*s,30*s,0,0,Math.PI*2),n.fill(),n.restore();break;case"buzzed":{let v=Math.sin((i.t||0)*61)*4*s,L=Math.cos((i.t||0)*53)*3*s;[h,f].forEach(F=>{n.lineWidth=12*s,n.beginPath(),n.arc(F+v,u+L,46*s,0,Math.PI*2),n.stroke(),p(F+v*2,u+L*2,13*s)}),n.lineWidth=12*s,n.beginPath();for(let F=0;F<=8;F++){let X=d-56*s+F*14*s,U=g+8*s+(F%2?-9:9)*s;F?n.lineTo(X,U):n.moveTo(X,U)}n.stroke();break}default:m(h,u,()=>p(0,0,36*s)),m(f,u,()=>p(0,0,36*s)),M(52,42,20),w()}n.restore(),i.crt&&(n.save(),n.globalAlpha=Math.min(1,i.crt*2)*(1-Math.max(0,i.crt-.85)*6),n.fillStyle="#e2e8f0",n.fillRect(e*.1,t/2-2*s,e*.8*(i.crt>.8?Math.max(0,1-(i.crt-.8)*5):1),4*s),n.restore()),n.shadowBlur=0;let b=n.createLinearGradient(0,0,e*.55,t*.7);b.addColorStop(0,"rgba(255,255,255,0.07)"),b.addColorStop(.5,"rgba(255,255,255,0)"),n.fillStyle=b,n.fillRect(0,0,e,t),n.fillStyle="rgba(255,255,255,0.022)";for(let v=0;v<t;v+=6*s)n.fillRect(0,v,e,2*s);n.restore()}var on=ue(_t),Qi=ue(on),ap=ue(Qi),lp=[-1,1].map(n=>{let e=ue(ap,n*.14,0,0);z(new Ti(.1,.14,6,18),Ne.leg,e,"leg").position.y=.2;let t=z(new at(.12,32,20),Ne.leg,e,"leg");t.position.set(0,.065,.03),t.scale.set(1,.62,1.25);let i=z(new Je(.112,.118,.026,32),ie("#334155",{roughness:.85,clearcoat:0}),e,"leg");return i.position.set(0,.016,.03),i.scale.z=1.25,e}),cp=ue(Qi);[-1,1].forEach(n=>{let e=z(new at(1,24,16),Ne.shade,cp,"leg");e.position.set(n*.2,.07,.08),e.scale.set(.16,.085,.19)});var hn=ue(Qi),To=z(new lt(.8,.6,.62,5,Kn),Ne.shell,hn,"body");To.position.y=Is;var hp=z(new lt(.805,.2,.625,4,.09),Ne.shade,hn,"body");hp.position.y=.26;hp.scale.set(1,1,1);var iu=z(new lt(.26,.055,.06,2,.025),Ne.dark,hn,"slot");iu.position.set(0,.63,Rl(Rs,Kn,0,.63-Is)-.018);var Il=z(new at(.07,24,16),Ne.led,hn,"body");Il.position.set(0,.44,.305);Il.scale.z=.45;var Xt=z(new lt(.8,.6,.62,6,Kn),Ne.sleeve,hn,"body");Xt.position.y=Is;Xt.scale.set(1.045,1.035,1.06);Xt.visible=!1;var cl=new Rn(new x(0,1,0),-yl);cn.localClippingEnabled=!0;var Rh=(()=>{let n=Math.abs(yl-Is)-(Rs[1]-Kn),e=Math.sqrt(Kn*Kn-n*n),t=(Rs[0]-Kn+e)*1.05,i=(Rs[2]-Kn+e)*1.066,s=e*1.05,r=new gn;r.moveTo(-t+s,-i),r.lineTo(t-s,-i),r.absarc(t-s,-i+s,s,-Math.PI/2,0),r.lineTo(t,i-s),r.absarc(t-s,i-s,s,0,Math.PI/2),r.lineTo(-t+s,i),r.absarc(-t+s,i-s,s,Math.PI/2,Math.PI),r.lineTo(-t,-i+s),r.absarc(-t+s,-i+s,s,Math.PI,Math.PI*1.5);let o=r.getSpacedPoints(120).map(l=>new x(l.x,yl+.006,l.y));o.pop();let a=z(new fr(new Wi(o,!0),160,.018,8,!0),$i("#ffffff",{roughness:.8,clearcoat:.04}),hn,"body");return a.visible=!1,a})();function up(n){let e=ue(Qi,n*.45,.6,0),t=z(new Ti(.074,.12,8,20),Ne.sleeve,e,"arm");t.position.y=-.095;let i=ue(e,0,-.19,0),s=z(new Ti(.068,.1,8,20),Ne.fore,i,"arm");s.position.y=-.085;let r=ue(i,0,-.13,0),o=ue(i,0,-.205,0),a=ue(o),l=ue(a);l.scale.x=n;let c=z(new at(1,32,22),Ne.shade,l,"arm");c.scale.set(.078,.084,.064);let h=z(new at(1,24,16),Ne.shade,l,"arm");h.scale.set(.05,.03,.045),h.position.set(.02,.05,-.01);let f=ue(l);f.rotation.order="YXZ",[0,1,2].forEach(()=>z(new Et,Ne.shade,f,"arm"));let u=ue(l);z(new Ti(.024,.036,6,14),Ne.shade,u,"arm").position.y=-.026;let d=ue(l),g=ue(d);g.scale.x=n;let y={g:e,elbow:i,upper:t,fore:s,hand:o,handUp:a,side:l,palm:c,fingers:f,thumb:u,holdIn:d,holdFix:g,wrist:r,s:n,grip:"",upright:0};return jn(y,"open"),y}var Ch=new Map,Dx=new Ti(.02,.05,6,14);function Ld(n,e,t=.022){let i=n.toFixed(3)+":"+e.toFixed(2)+":"+t;return Ch.has(i)||Ch.set(i,new Wt(n,t,12,24,e)),Ch.get(i)}function jn(n,e,t=.09,i={}){let s=[e,t,i.dz,i.dy,i.dt,i.w,i.h,i.rf].join(":");if(n.grip===s)return;n.grip=s;let r=n.fingers,o=n.thumb,a=n.holdIn;r.rotation.set(0,0,0),r.position.set(0,0,0),r.scale.set(1,1,1),o.rotation.set(0,0,0),o.position.set(0,0,0),a.position.set(0,0,0),a.rotation.set(0,0,0);let l=r.children,c=(h,f,u,d,g)=>l.forEach((y,m)=>{y.geometry=Ld(h+(g?g[m]:0),f[m],d),y.position.set(0,0,u[m]),y.rotation.set(0,0,0)});if(e==="wrap"){let h=new x(.005,-.005,t+.045+(i.dz||0));c(t+.016,[Math.PI*.8,Math.PI*.86,Math.PI*.72],[-.036,.002,.04],.022,i.rf),r.rotation.set(Math.PI/2,Math.PI*.32,0),r.position.copy(h);let f=Math.PI*.74,u=t+.026+(i.dt||0);o.position.set(h.x+Math.cos(f)*u,h.y+.03,h.z+Math.sin(f)*u),o.rotation.set(.35,0,-.5),a.position.copy(h)}else if(e==="flat"){let h=i.w||.13,f=i.t||.018,u=new x(0,0,.064+f/2+(i.dz||0)),d=f/2+.017;c(d,[Math.PI*1.08,Math.PI*1.12,Math.PI*1.02],[-.036,.002,.04],.02),r.rotation.set(Math.PI/2,Math.PI/2,0),r.position.set(u.x+h/2-d+.022,u.y,u.z),o.position.set(u.x-h/2-.006,u.y+.035,u.z+.004),o.rotation.set(0,0,.18),a.position.copy(u)}else if(e==="cradle"){let h=i.h||.12;c(.05,[Math.PI*.42,Math.PI*.46,Math.PI*.4],[-.034,0,.034],.021),r.rotation.set(Math.PI/2,-Math.PI*.5,0),r.position.set(0,.03,.03),o.position.set(-.06,.05,.02),o.rotation.set(.2,0,.5),a.position.set(0,.084+h,.01)}else if(e==="peace")l.forEach((h,f)=>{f<2?(h.geometry=Dx,h.position.set(f?.024:-.022,.118,.012),h.rotation.set(-.12,0,f?-.22:.24)):(h.geometry=Ld(.026,Math.PI*1.25,.02),h.position.set(.035,.03,.052),h.rotation.set(0,Math.PI/2,0))}),o.position.set(-.03,.03,.06),o.rotation.set(1,0,-1.4);else if(e==="fist"){let h=new x(0,-.01,.05);c(.026,[Math.PI*1.3,Math.PI*1.35,Math.PI*1.2],[-.032,0,.032],.02),r.rotation.set(Math.PI/2,Math.PI*.42,0),r.position.copy(h),o.position.set(-.045,.035,.07),o.rotation.set(1,0,-1.3),a.position.copy(h)}else e==="pinch"?(c(.04,[Math.PI*.62,Math.PI*.55,Math.PI*.45],[-.026,0,.026],.02),r.rotation.set(0,Math.PI/2,Math.PI*.12),r.position.set(0,.04,.05),o.position.set(-.05,.05,.05),o.rotation.set(.2,0,-2.4),a.position.set(0,.09+(i.dy||0),.06)):(c(.045,[Math.PI*.45,Math.PI*.5,Math.PI*.42],[-.034,0,.034],.021),r.rotation.set(0,0,-Math.PI*.22),r.position.set(.012,-.03,0),o.position.set(-.055,0,.035),o.rotation.set(.4,0,-.75))}var ln=up(-1),Ft=up(1),hi=ue(Qi,0,.74,0),dt=ue(hi,0,.5,0),fp=z(new lt(1.28,1.08,1,7,Ci),Ne.shell,dt,"head"),dp=z(new lt(1.12,1.08,.98,7,Cl),Ne.shell,dt,"head"),su=z(ws(1,.68,0,0,Ki,Ci,.004),Pl,dt,"head"),ru=z(ws(.76,.5,0,-.03,tu,Cl,.004),Pl,dt,"head");su.castShadow=ru.castShadow=!1;var Bh=new li({color:0,emissive:new ye("#34d399"),emissiveIntensity:1.4,roughness:.4}),ou=[-1,1].map(n=>{let e=z(new at(.135,32,20),Ne.shade,dt,"head");e.position.set(n*.655,-.02,0),e.scale.set(.55,1,1);let t=z(new Wt(.075,.012,10,36),Bh,e,"head");return t.rotation.y=Math.PI/2,t.position.x=n*.118,t.scale.set(1/.55*.55,1,1),t.castShadow=!1,e}),wo=ue(dt,0,.5,0),yo=z(new Je(.026,.032,.28,14),Ne.shade,wo,"antenna");yo.position.y=.14;var Sr=z(new at(.066,24,16),Ne.led,wo,"antenna");Sr.position.y=.3;var pp=ut(128,128,Tl([[0,"rgba(255,255,255,1)"],[.25,"rgba(255,255,255,0.45)"],[1,"rgba(255,255,255,0)"]])),es=new gs(new ms({map:pp,color:3462041,transparent:!0,depthWrite:!1,blending:bi,opacity:.9}));es.scale.setScalar(.5);es.userData.noHit=!0;Sr.add(es);var Cs=new gs(es.material.clone());Cs.scale.setScalar(.42);Cs.userData.noHit=!0;Cs.position.z=.06;Il.add(Cs);var Ao=new Ms(3462041,.9,2.2,2);Ao.position.set(0,-.05,.85);dt.add(Ao);var mp=ue(dt,0,.54,0),_o=ue(dt,0,.02,.5),Ux=ue(dt),Ph=ue(hn),Dd=ue(hn),Ud=ue(hn),fi=ue(dt,.27,.12,.42);{let n=[new x(0,0,0),new x(.05,.16,.03),new x(-.02,.34,.05),new x(.07,.52,.04),new x(.16,.66,.02)],e=new Wi(n);z(new fr(e,40,.022,8),ie("#16a34a",{roughness:.6}),fi,"plant");let t=(r,o,a,l)=>{let c=e.getPoint(r),h=z(new at(1,18,12),ie(l,{roughness:.5}),fi,"plant");h.position.copy(c),h.scale.set(.13*a,.045*a,.06*a),h.rotation.set(.2,0,o),h.translateX(.1*a*Math.sign(o))};t(.3,.6,1,"#22c55e"),t(.52,-.7,.9,"#4ade80"),t(.74,.5,.8,"#22c55e");let i=e.getPoint(1),s=ue(fi,i.x,i.y,i.z);for(let r=0;r<6;r++){let o=r/6*Math.PI*2,a=z(new at(.055,16,12),ie("#f9a8d4",{roughness:.5,sheen:1,sheenColor:new ye("#fff")}),s,"plant");a.position.set(Math.cos(o)*.065,Math.sin(o)*.065,0),a.scale.z=.5}z(new at(.04,16,12),ie("#fde047",{roughness:.6}),s,"plant").position.z=.02,s.rotation.x=-.4}fi.scale.setScalar(.001);fi.visible=!1;var Ro=ue(_t);{let n=ie("#22c55e",{roughness:.7,clearcoat:0}),e=ie("#16a34a",{roughness:.7,clearcoat:0});for(let t=0;t<26;t++){let i=Me(0,Math.PI*2),s=Me(.38,1.05),r=ue(Ro,Math.cos(i)*s-.15,0,Math.sin(i)*s*.8);for(let o=0;o<3;o++){let a=z(new Ai(.018,Me(.08,.17),5),o%2?n:e,r);a.position.set(Me(-.03,.03),.05,Me(-.03,.03)),a.rotation.z=Me(-.4,.4),a.rotation.x=Me(-.3,.3)}if(t%6===0){let o=z(new at(.022,10,8),ie("#f8fafc"),r);o.position.set(0,.14,0),z(new at(.01,8,6),ie("#fde047"),o).position.z=.016}}}Ro.scale.setScalar(.001);Ro.visible=!1;function il(n,e,t=512,i=256,s){return ut(t,i,(r,o,a)=>{r.fillStyle=n,r.fillRect(0,0,o,a),e&&e(r,o,a)},s?{repeat:s}:{})}var gp=(n,e,t,i,s="\xA3")=>{n.fillStyle="#fbbf24",n.beginPath(),n.arc(e,t,i,0,7),n.fill(),n.strokeStyle="#b45309",n.lineWidth=i*.12,n.beginPath(),n.arc(e,t,i*.72,0,7),n.stroke(),n.fillStyle="#92400e",n.font=`800 ${i*1.1}px 'DM Sans', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText(s,e,t+i*.06)},Nx=(n,e,t)=>{n.fillStyle="#1e3a8a";for(let i=t*.06;i<t;i+=t/5.2)n.fillRect(0,i,e,t/14)},Ox=(n,e,t)=>{let i=kh(7);for(let s=0;s<26;s++){let r=i()*e,o=i()*t,a=10+i()*14;n.fillStyle="#15803d",n.beginPath(),n.ellipse(r+a,o+a*.6,a*.9,a*.35,.6,0,7),n.fill(),n.fillStyle=s%3?"#fde68a":"#fff7ed";for(let l=0;l<5;l++){let c=l/5*Math.PI*2;n.beginPath(),n.arc(r+Math.cos(c)*a*.55,o+Math.sin(c)*a*.55,a*.45,0,7),n.fill()}n.fillStyle="#ea580c",n.beginPath(),n.arc(r,o,a*.28,0,7),n.fill()}};function kh(n){return()=>{n|=0,n=n+1831565813|0;let e=Math.imul(n^n>>>15,1|n);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296}}var _l={tee:{base:"#10b981",sleeve:"#10b981",hem:"#047857",front:(n,e,t)=>gp(n,e*.5,t*.46,t*.2)},stripes:{base:"#f8fafc",sleeve:"#f8fafc",hem:"#1e3a8a",all:Nx},hawaiian:{base:"#f97316",sleeve:"#f97316",hem:"#c2410c",all:Ox,front:(n,e,t)=>{n.fillStyle="rgba(0,0,0,0.12)",n.fillRect(e*.495,0,e*.012,t),n.fillStyle="#fff7ed",[.25,.5,.75].forEach(i=>{n.beginPath(),n.arc(e*.52,t*i,7,0,7),n.fill()})}},hoodie:{base:"#64748b",sleeve:"#64748b",long:!0,hem:"#475569",front:(n,e,t)=>{n.fillStyle="#4b5a70",n.beginPath(),n.moveTo(e*.3,t*.95),n.lineTo(e*.34,t*.55),n.lineTo(e*.66,t*.55),n.lineTo(e*.7,t*.95),n.closePath(),n.fill(),n.strokeStyle="#f1f5f9",n.lineWidth=7,n.lineCap="round",n.beginPath(),n.moveTo(e*.45,0),n.lineTo(e*.44,t*.34),n.moveTo(e*.55,0),n.lineTo(e*.56,t*.3),n.stroke()}},varsity:{base:"#1e3a8a",sleeve:"#f1f5f9",long:!0,hem:"#f8fafc",front:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.42}px Fredoka, 'DM Sans', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("S",e*.32,t*.42),[.2,.42,.64].forEach(i=>{n.beginPath(),n.arc(e*.56,t*i,8,0,7),n.fill()}),n.fillRect(0,t*.86,e,t*.04),n.fillRect(0,t*.93,e,t*.04)},all:(n,e,t)=>{n.fillStyle="#f8fafc",n.fillRect(0,t*.86,e,t*.04),n.fillRect(0,t*.93,e,t*.04)}},puffer:{base:"#0ea5e9",sleeve:"#0ea5e9",long:!0,hem:"#0369a1",puffy:!0,extra:"puffer_collar",all:(n,e,t)=>{for(let i=0;i<t;i+=t/6){let s=n.createLinearGradient(0,i,0,i+t/6);s.addColorStop(0,"rgba(255,255,255,0.18)"),s.addColorStop(.55,"rgba(255,255,255,0)"),s.addColorStop(1,"rgba(0,0,0,0.22)"),n.fillStyle=s,n.fillRect(0,i,e,t/6)}},front:(n,e,t)=>{n.fillStyle="#e2e8f0",n.fillRect(e*.495,0,e*.012,t)}},denim:{base:"#3b6ea5",sleeve:"#3b6ea5",long:!0,hem:"#284f78",all:(n,e,t)=>{n.strokeStyle="rgba(255,255,255,0.08)",n.lineWidth=2;for(let i=-t;i<e;i+=6)n.beginPath(),n.moveTo(i,0),n.lineTo(i+t,t),n.stroke()},front:(n,e,t)=>{n.strokeStyle="#f59e0b",n.setLineDash([6,5]),n.lineWidth=3,[[.28,.25],[.6,.25]].forEach(([i,s])=>{n.strokeRect(e*i,t*s,e*.12,t*.2)}),n.beginPath(),n.moveTo(e*.5,0),n.lineTo(e*.5,t),n.stroke(),n.setLineDash([]),n.fillStyle="#d1d5db",[.2,.45,.7].forEach(i=>{n.beginPath(),n.arc(e*.52,t*i,6,0,7),n.fill()})}},football:{base:"#16a34a",sleeve:"#f8fafc",hem:"#f8fafc",all:(n,e,t)=>{n.fillStyle="#15803d";for(let i=0;i<e;i+=40)n.fillRect(i,0,20,t)},front:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.55}px -apple-system, Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("10",e*.5,t*.5)},back:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.25}px -apple-system, Arial`,n.textAlign="center",n.fillText("STASH",e/2,t*.3),n.font=`800 ${t*.5}px -apple-system, Arial`,n.fillText("10",e/2,t*.75)}},tiedye:{base:"#f472b6",sleeve:"#f472b6",hem:"#be185d",all:(n,e,t)=>{let i=["#f472b6","#fde047","#60a5fa","#a78bfa","#34d399"];for(let s=Math.max(e,t);s>0;s-=18){n.fillStyle=i[Math.floor(s/18)%i.length],n.beginPath();for(let r=0;r<Math.PI*2;r+=.1){let o=s+Math.sin(r*6+s*.05)*10;n.lineTo(e/2+Math.cos(r)*o,t*.45+Math.sin(r)*o*.8)}n.fill()}}},suit:{base:"#111827",sleeve:"#111827",long:!0,hem:"#030712",front:(n,e,t)=>{n.fillStyle="#f8fafc",n.beginPath(),n.moveTo(e*.38,0),n.lineTo(e*.62,0),n.lineTo(e*.5,t*.72),n.closePath(),n.fill(),n.fillStyle="#dc2626",n.beginPath(),n.moveTo(e*.47,t*.04),n.lineTo(e*.53,t*.04),n.lineTo(e*.545,t*.5),n.lineTo(e*.5,t*.62),n.lineTo(e*.455,t*.5),n.closePath(),n.fill(),n.strokeStyle="#374151",n.lineWidth=5,n.beginPath(),n.moveTo(e*.36,0),n.lineTo(e*.48,t*.75),n.moveTo(e*.64,0),n.lineTo(e*.52,t*.75),n.stroke(),n.fillStyle="#4b5563",[.8,.92].forEach(i=>{n.beginPath(),n.arc(e*.5,t*i,7,0,7),n.fill()})}}};var Ih=new Map;function Nd(n,e,t){n.save(),n.translate(0,e*.1),n.scale(1,.68),t(),n.restore()}function Od(n,e){let t=e?.78:.42,i=e?.04:.6,s=e?.22:0;n.roughness===t&&n.sheen===s||(n.roughness=t,n.clearcoat=i,n.sheen=s,n.sheenColor=new ye("#ffffff"),n.sheenRoughness=.6,n.needsUpdate=!0)}function Fx(n,e){if(Ih.has(n))return Ih.get(n);let t={roughness:.78,clearcoat:.04,sheen:.22,sheenColor:new ye("#ffffff"),sheenRoughness:.6,clippingPlanes:[cl],clipShadows:!0},i=e.all?il(e.base,e.all,256,256):null,s=new Ve({color:"#ffffff",map:i||il(e.base,null,8,8),...t}),r=new Ve({color:"#ffffff",map:il(e.base,(l,c,h)=>{e.all&&e.all(l,c,h),e.front&&Nd(l,h,()=>e.front(l,c,h))}),...t}),o=e.back?new Ve({color:"#ffffff",map:il(e.base,(l,c,h)=>Nd(l,h,()=>e.back(l,c,h))),...t}):s,a=[s,s,s,s,r,o];return Ih.set(n,a),a}var Ot=new Map,yp=[];function Zi(n,e){yp.push({obj:n,fn:e})}function hl(n,e,t,i,s=20){return z(new Ai(n,e,s),t,i,"item")}function Fd(n,e,t,i=1){let s=ue(n);return[-1,1].forEach(r=>{let o=hl(.13*i,.23*i,ie(e,{roughness:.5}),s);o.position.x=r*.11*i,o.rotation.z=r*Math.PI/2,o.scale.z=.55}),z(new at(.058*i,16,12),ie(t),s,"item"),s}function In(n,e,t,i,s=!1,r=64){let o=new Wi(n,s);return z(new fr(o,r,e,10,s),t,i,"item")}function _p(n,e,t,i,s){let r=z(new at(1,40,20,0,Math.PI*2,0,Math.PI/2),i,s,"item");return r.scale.set(n,e,t),r}var zd=ut(256,32,(n,e,t)=>{n.fillStyle="#000",n.fillRect(0,0,e,t),n.strokeStyle="#fff",n.lineWidth=6;for(let i=0;i<8;i++)n.beginPath(),n.ellipse(i*32+16,t/2,13,9,0,0,7),n.stroke()},{linear:!0,repeat:[18,1]}),yn={full:{key:"f",half:Ki,r:Ci,screenTop:.34,pods:!1},pods:{key:"p",half:Ki,r:Ci,screenTop:.34,pods:!0},baby:{key:"b",half:tu,r:Cl,screenTop:.22,pods:!1}},vp=new x(0,1,0),Bd=new x,zx=new x,vo=n=>e=>Tr(e,n.half,n.r),Pi=n=>Tr(zx.set(n.x,n.y-Is,n.z),Rs,Kn);function Bx(n,e,t,i,s=2){let r=0,o=s;for(let a=0;a<28;a++){let l=(r+o)/2;Bd.copy(t).multiplyScalar(l).add(e),n(Bd)<i?r=l:o=l}return t.clone().multiplyScalar((r+o)/2).add(e)}function ji(n,e,t,i=0){let s=new x(0,n.half[1]-n.r,0);return Bx(vo(n),s,new x(Math.cos(t)*Math.sin(e),Math.sin(t),Math.cos(t)*Math.cos(e)),i)}function Hh(n,e,t,i=0){let s=-1.45,r=Math.PI/2;for(let o=0;o<24;o++){let a=(s+r)/2;ji(n,e,a,i).y<t?s=a:r=a}return(s+r)/2}var po=(n,e,t,i=0)=>ji(n,e,Hh(n,e,t,i),i);function bo(n,e,t=.002){let i=new x,s=(r,o,a)=>n(i.set(e.x+r,e.y+o,e.z+a));return new x(s(t,0,0)-s(-t,0,0),s(0,t,0)-s(0,-t,0),s(0,0,t)-s(0,0,-t)).normalize()}function Co(n,e,t){for(let i=0;i<6;i++){let s=n(e)-t;if(Math.abs(s)<1e-4)break;e.addScaledVector(bo(n,e),-s)}return e}var kd=(n,e)=>(n.quaternion.setFromUnitVectors(vp,e.clone().normalize()),n),ul=n=>Array.from({length:n},(e,t)=>-Math.PI+2*Math.PI*t/n);function Ri(n,e=!0){let t=n[0].length,i=e?t+1:t,s=n.length,r=new Float32Array(i*s*3),o=new Float32Array(i*s*2),a=[];for(let c=0;c<s;c++)for(let h=0;h<i;h++){let f=n[c][h%t],u=c*i+h;r[u*3]=f.x,r[u*3+1]=f.y,r[u*3+2]=f.z,o[u*2]=h/(i-1),o[u*2+1]=c/(s-1)}for(let c=0;c<s-1;c++)for(let h=0;h<i-1;h++){let f=c*i+h,u=f+1,d=f+i,g=d+1;a.push(f,u,d,u,g,d)}let l=new Et;if(l.setAttribute("position",new sn(r,3)),l.setAttribute("uv",new sn(o,2)),l.setIndex(a),l.computeVertexNormals(),e){let c=l.attributes.normal;for(let h=0;h<s;h++){let f=h*i,u=f+t,d=c.getX(f)+c.getX(u),g=c.getY(f)+c.getY(u),y=c.getZ(f)+c.getZ(u),m=Math.hypot(d,g,y)||1;c.setXYZ(f,d/m,g/m,y/m),c.setXYZ(u,d/m,g/m,y/m)}}return l}function Ji(n,{yb:e,yt:t=null,off:i=.03,n:s=72,m:r=26}){let o=ul(s),a=typeof i=="function"?i:()=>i,l=o.map(f=>Hh(n,f,e(f),a(0,f))),c=o.map(f=>t?Hh(n,f,t(f),a(1,f)):Math.PI/2),h=[];for(let f=0;f<=r;f++){let u=f/r;h.push(o.map((d,g)=>ji(n,d,rn(l[g],c[g],u),a(u,d))))}return{geo:Ri(h),rings:h,A:o}}function Lh(n,e,{w:t,dy:i=()=>0,thick:s=.022,steps:r=7,closeU:o=!0}){let a=n.map((h,f)=>{let u=n[(f-1+n.length)%n.length],d=n[(f+1)%n.length],y=!o&&(f===0||f===n.length-1)?f===0?n[1].clone().sub(h):h.clone().sub(n[f-1]):d.clone().sub(u);return new x(-y.z,0,y.x).normalize()}),l=(h,f)=>n.map((u,d)=>u.clone().addScaledVector(a[d],t(e[d])*h).add(new x(0,i(h,e[d])+f,0))),c=[];for(let h=0;h<=r;h++)c.push(l(h/r,-s/2));for(let h=r;h>=0;h--)c.push(l(h/r,s/2));return c.push(c[0]),Ri(c,o)}function As(n,e,{w:t=.06,t:i=.016,off:s=.022,closed:r=!1,seg:o=90}={}){let l=new Wi(e.map(f=>Co(n,f.clone(),s+i/2)),r).getSpacedPoints(o);r&&l.pop();let c=l.length,h=l.map((f,u)=>{let d=Co(n,f.clone(),s+i/2),g=bo(n,d),y=r||u>0&&u<c-1?l[(u+1)%c].clone().sub(l[(u-1+c)%c]):u===0?l[1].clone().sub(l[0]):l[u].clone().sub(l[u-1]),m=new x().crossVectors(y.normalize(),g).normalize(),p=(M,_)=>d.clone().addScaledVector(m,M*t/2).addScaledVector(g,_*i/2);return[p(1,1),p(1,-1),p(-1,-1),p(-1,1)]});return r&&h.push(h[0]),Ri(h,!0)}function mo(n,e,t,i,s=.01){let r=n.attributes.position;for(let o=0;o<r.count;o++){let a=r.getX(o),l=r.getY(o),c=r.getZ(o),h=an(e<0?(c-(t-i))/i:(t+i-c)/i,0,1);r.setZ(o,c+(e*(Rl(Rs,Kn,a,l-Is)+s)-t)*Math.pow(h,1.5))}return n.computeVertexNormals(),n}function Dh(n,e,t,i,s=.062){[-1,1].forEach(o=>{let a=[[.2,i,-.33],[.22,.79,-.12],[.22,.79,.12],[.2,.68,.33],[.2,.5,.34],[.27,.3,.29],[.39,.22,.06],[.35,.23,-.2],[.22,t,-.32]].map(([c,h,f])=>new x(o*c,h,f));z(As(Pi,a,{w:s,t:.016,off:.012}),e,n,"item").userData.underHead=!0,z(new lt(.075,.034,.016,2,.006),Ne.silver,n,"item").position.copy(Co(Pi,new x(o*.2,.44,.34),.032))}),z(As(Pi,[new x(-.2,.57,.33),new x(0,.57,.34),new x(.2,.57,.33)],{w:.03,t:.012,off:.03,seg:30}),e,n,"item"),z(new lt(.06,.04,.02,2,.008),ie("#0f172a",{roughness:.4}),n,"item").position.copy(Co(Pi,new x(0,.57,.34),.046))}function xo(n,e,t,i,s={}){let r=(o,a)=>[e+o*i,t+a*i];n.save(),s.bg&&(bn(n,e-i/2,t-i/2,i,i,i*.22),n.fillStyle=s.bg,n.fill()),n.fillStyle=s.fg||"#ffffff",n.strokeStyle=s.fg||"#ffffff",n.lineCap="butt",n.lineJoin="round",n.lineWidth=i*.08,n.font=`800 ${i*.66}px 'DM Sans', 'Arial Black', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("$",...r(0,-.08)),n.beginPath(),n.moveTo(...r(-.37,-.04)),n.lineTo(...r(-.17,.16)),n.moveTo(...r(.37,-.04)),n.lineTo(...r(.17,.16)),n.stroke(),n.beginPath(),n.moveTo(...r(-.37,.15)),n.lineTo(...r(0,.35)),n.lineTo(...r(.37,.15)),n.stroke(),n.fillStyle=s.dot||"#22c55e",n.beginPath(),n.arc(...r(.3,-.3),i*.08,0,7),n.fill(),n.restore()}var xp=(n={})=>ut(256,256,(e,t,i)=>{n.fill&&(e.fillStyle=n.fill,e.fillRect(0,0,t,i)),xo(e,t/2,i/2,t*(n.size||.86),n)});function br(n,e,t={}){let i=new tt(t.round?new wi(e/2,40):new Mn(e,e),new Ve({map:xp(t),transparent:!t.fill&&!t.bg,roughness:t.roughness??.5,clearcoat:t.clearcoat??.3,alphaTest:.05}));return i.userData.part="item",n.add(i),i}function kx(n,e,t=.78,i=1.06){let s=ue(null),r=new Mn(1,1,12,16),o=r.attributes.position.array.slice(),a=new Ve({color:n,roughness:.6,sheen:1,sheenColor:new ye("#ffffff"),sheenRoughness:.5,side:Ht}),l=new Ve({color:e,roughness:.55,sheen:1,sheenColor:new ye("#ffffff"),sheenRoughness:.5,side:si}),c=z(r,a,s,"item"),h=z(r,l,s,"item");c.userData.underHead=h.userData.underHead=!0,c.castShadow=!0,h.castShadow=!1;let f=r.attributes.position,u=g=>{for(let y=0;y<f.count;y++){let m=o[y*3]+.5,p=o[y*3+1]+.5,M=rn(i,.6,p),_=(m-.5)*M,S=rn(-t,0,p),P=1-p,C=2*m-1,w=-.03-.16*P-.1*(1-C*C)*(.4+P)+Math.sin(g*2.3+p*5+m*3.2)*.03*P+(d.lift||0)*-.25*P*P;f.setXYZ(y,_,S+(d.lift||0)*.12*P*P,w)}f.needsUpdate=!0,r.computeVertexNormals()},d={g:s,shape:u,lift:0};return u(0),s.position.set(0,.79,-.3),Zi(s,g=>{s.visible&&s.parent&&s.parent.visible&&u(g)}),s}var di={matcha:{type:"wrap",r:.095,dz:.005,dt:-.01,rf:[0,-.009,-.018],kind:"drink"},boba:{type:"wrap",r:.088,dz:.005,dt:-.01,rf:[0,0,-.009],kind:"drink"},coffee:{type:"wrap",r:.08,dz:.005,dt:-.01,rf:[0,0,-.012],kind:"drink"},icecream:{type:"wrap",r:.052,dz:.005,rf:[0,-.015,-.024],kind:"icecream"},coin:{type:"pinch",dy:.024,kind:"coin"},receipt:{type:"pinch",dy:-.03,kind:"receipt"},balloon:{type:"fist",kind:"balloon"},phone:{type:"flat",w:.13,t:.018,kind:"phone"},piggy:{type:"cradle",h:.122,kind:"piggy"}},vr={bow:(n=yn.full)=>{let e=ue(null,0,-n.half[1],0),t=po(n,.95,n.half[1]-.075,.02),i=bo(vo(n),t),s=Fd(e,"#f472b6","#db2777");return s.position.copy(t).addScaledVector(i,.042),s.quaternion.setFromUnitVectors(new x(0,0,1),i),s.rotateZ(-.4),e},beanie:(n=yn.full)=>{let e=ue(null,0,-n.half[1],0),t=n.screenTop,i=(u,d,g)=>ut(1024,32,(y,m,p)=>{y.fillStyle=u,y.fillRect(0,0,m,p);let M=m/g;for(let _=0;_<g;_++){let S=y.createLinearGradient(_*M,0,(_+1)*M,0);S.addColorStop(0,d),S.addColorStop(.5,u),S.addColorStop(1,d),y.fillStyle=S,y.fillRect(_*M,0,M,p)}}),s=u=>t+.035-.14*(1-Math.cos(u))/2,r=Ji(n,{yb:s,off:u=>.028+.05*u*u});z(r.geo,new Ve({map:i("#f97316","#dc5f0c",70),roughness:.95,sheen:1,sheenColor:new ye("#fed7aa"),sheenRoughness:.7,side:mt}),e,"item");let o=Ji(n,{yb:u=>s(u)-.015,yt:u=>s(u)+.12,off:.062,m:6}),a=new Ve({map:i("#c2410c","#9a3412",90),roughness:.95,sheen:1,sheenColor:new ye("#fdba74"),sheenRoughness:.7,side:mt});z(o.geo,a,e,"item"),[o.rings[0],o.rings[o.rings.length-1]].forEach(u=>In(u,.026,a,e,!0,144));let l=new at(.11,32,24),c=l.attributes.position,h=kh(3);for(let u=0;u<c.count;u++){let d=1+(h()-.5)*.16;c.setXYZ(u,c.getX(u)*d,c.getY(u)*d,c.getZ(u)*d)}l.computeVertexNormals();let f=ji(n,0,Math.PI/2,.078);return z(l,ie("#fdba74",{roughness:1,clearcoat:0,sheen:1,sheenColor:new ye("#fff7ed")}),e,"item").position.copy(f).add(new x(0,.085,0)),e},cap:(n=yn.full)=>{let e=ue(null,0,-n.half[1],0),t=n.screenTop,i=ut(1024,256,(h,f,u)=>{h.fillStyle="#2563eb",h.fillRect(0,0,f,u),h.fillStyle="rgba(255,255,255,0.05)";for(let d=0;d<u;d+=4)h.fillRect(0,d,f,1);h.strokeStyle="#1e40af",h.lineWidth=5;for(let d=0;d<=6;d++)h.beginPath(),h.moveTo(d*f/6,u),h.lineTo(d*f/6,0),h.stroke();h.fillStyle="#1e40af";for(let d=0;d<6;d++)h.beginPath(),h.arc((d+.5)*f/6,u*.2,4,0,7),h.fill();h.save(),h.translate(f*.5,u*.6),h.scale(.62,1),xo(h,0,0,u*.48,{fg:"#ffffff",dot:"#4ade80"}),h.restore()}),s=h=>t+.04-.11*(1-Math.cos(h))/2,r=Ji(n,{yb:s,off:h=>.026+.018*Math.sin(h*Math.PI)});z(r.geo,new Ve({map:i,roughness:.78,clearcoat:.05,sheen:.4,side:mt}),e,"item");let o=ie("#1e3a8a",{roughness:.7,side:mt});z(new at(.036,16,12),o,e,"item").position.copy(ji(n,0,Math.PI/2,.035)),In(r.rings[0],.012,o,e,!0,144);let a=Array.from({length:41},(h,f)=>rn(-1.3,1.3,f/40)),l=a.map(h=>po(n,h,s(h)+.01,.04)),c=z(Lh(l,a,{closeU:!1,w:h=>.36*Math.pow(Math.max(0,Math.cos(h/1.3*Math.PI/2)),.55)+.004,dy:(h,f)=>-.06*h-.03*h*h-.05*(f/1.3)*(f/1.3)*h,thick:.024}),o,e,"item");return c.castShadow=!0,e},bucket:(n=yn.full)=>{let e=ue(null,0,-n.half[1],0),t=n.screenTop,i=ut(512,128,(c,h,f)=>{c.fillStyle="#84cc16",c.fillRect(0,0,h,f),c.fillStyle="rgba(0,0,0,0.07)";for(let u=0;u<h;u+=3)c.fillRect(u,0,1,f);for(let u=0;u<f;u+=3)c.fillRect(0,u,h,1)}),s=new Ve({map:i,roughness:.85,sheen:.5,side:mt}),r=c=>t+.03-.05*(1-Math.cos(c))/2,o=Ji(n,{yb:r,off:c=>.034+.03*c});z(o.geo,s,e,"item");let a=Ji(n,{yb:c=>r(c)+.005,yt:c=>r(c)+.065,off:.05,m:3});z(a.geo,ie("#4d7c0f",{roughness:.7,side:mt}),e,"item");let l=z(Lh(o.rings[0],o.A,{w:()=>.21,dy:c=>-.075*c-.025*c*c,thick:.026}),s,e,"item");return l.castShadow=!0,e},headphones:(n=yn.full)=>{let e=ue(null,0,-n.half[1],0),t=vo(n),i=-.02,s=n.pods?.745:n.half[0]+.004,r=s+.095,o=ie("#1f2937",{roughness:.38,clearcoat:.6}),a=ie("#f43f5e",{roughness:.7,sheen:.6}),l=[];for(let f=0;f<=20;f++){let u=rn(.22,Math.PI-.22,f/20);l.push(ji(n,u<Math.PI/2?Math.PI/2:-Math.PI/2,u<Math.PI/2?u:Math.PI-u,.05))}z(As(t,l,{w:.1,t:.04,off:.03,seg:80}),o,e,"item");let c=z(new Ti(.032,.34,6,16),a,e,"item");c.rotation.z=Math.PI/2,c.position.copy(ji(n,0,Math.PI/2,.034)),c.scale.set(1,1,1.3);let h=new Ve({map:xp({fill:"#1f2937",size:.62}),roughness:.4,clearcoat:.6});return[-1,1].forEach(f=>{let u=l[f>0?0:l.length-1],d=z(new Je(.17,.17,.13,40),[o,h,h],e,"item");d.rotation.z=Math.PI/2,d.rotation.x=f>0?0:Math.PI,d.position.set(f*r,i,0);let g=z(new Je(.135,.135,.032,32),a,e,"item");g.rotation.z=Math.PI/2,g.position.set(f*(s+.016),i,0),In([u,new x(f*rn(u.x*f,r,.6),rn(u.y,i+.17,.55),0),new x(f*r,i+.165,0)],.022,Ne.silver,e,!1,16)}),e},crown:(n=yn.full)=>{let e=ue(null,0,-n.half[1],0),t=Ne.gold,i=ul(72),s=n.half[1]-.075,r=.16,o=i.map(l=>po(n,l,s,.022)),a=(l,c)=>o.map(h=>new x(h.x*l,h.y+c,h.z*l));z(Ri([a(1,0),a(1.03,r*.5),a(1.05,r)]),t,e,"item"),z(Ri([a(.985,0),a(1.015,r*.5),a(1.035,r)]),ie("#a16207",{roughness:.5,metalness:.6,side:Ht}),e,"item"),In(a(1.005,.004),.017,t,e,!0,144),In(a(1.045,r),.015,t,e,!0,144);for(let l=0;l<8;l++){let c=Math.round((l+.5)*72/8)%72,h=a(1.045,r)[c],f=new x(h.x,0,h.z).normalize(),u=ue(e);u.position.copy(h),kd(u,vp.clone().addScaledVector(f,.22));let d=hl(.05,.16,t,u,4);d.position.y=.075,d.rotation.y=Math.PI/4,z(new at(.026,12,10),t,u,"item").position.y=.165}return[["#ef4444",0],["#3b82f6",.62],["#10b981",-.62]].forEach(([l,c])=>{let h=Math.round((c+Math.PI)/(2*Math.PI)*72)%72,f=a(1.03,r*.48)[h],u=new x(f.x,0,f.z).normalize(),d=z(new io(.042),new Ve({color:l,roughness:.05,metalness:.1,clearcoat:1,emissive:l,emissiveIntensity:.25}),e,"item");d.position.copy(f).addScaledVector(u,.012),d.scale.set(1,1.2,.55),d.lookAt(d.position.clone().add(u))}),e},hoodie_hood:()=>{let n=z(new Wt(.3,.1,14,36),ie("#64748b",{roughness:.85,clearcoat:0,sheen:.6}),null,"item");return n.rotation.x=Math.PI/2-.25,n.position.set(0,.79,-.08),n.scale.set(1.15,1,.9),n},bowtie:()=>{let n=Fd(null,"#f43f5e","#be123c",.72);return n.position.set(0,.6,.36),n},scarf:()=>{let n=ue(null),e=ie("#10b981",{roughness:.9,clearcoat:0,sheen:1,sheenColor:new ye("#a7f3d0")}),t=z(new Wt(.37,.078,16,48),e,n,"item");t.rotation.x=Math.PI/2,t.scale.set(1.06,.84,1),t.position.y=.735;let i=z(new lt(.14,.34,.05,3,.02),ie("#047857",{roughness:.9,clearcoat:0}),n,"item");return i.position.set(.17,.57,.335),i.rotation.z=.14,n},chain:()=>{let n=ue(null),e=[];for(let s=0;s<24;s++){let r=s/24*Math.PI*2,o=Math.max(0,Math.cos(r));e.push(new x(Math.sin(r)*.31,.765-.2*Math.pow(o,1.6),Math.cos(r)*.3+.035))}let t=Ne.gold.clone();t.bumpMap=zd,t.bumpScale=2,In(e,.018,t,n,!0,120);let i=z(new Je(.068,.068,.022,32),Ne.gold,n,"item");return i.rotation.x=Math.PI/2,i.position.set(0,.5,.345),n},chain67:()=>{let n=ue(null),e=[];for(let u=0;u<24;u++){let d=u/24*Math.PI*2,g=Math.max(0,Math.cos(d));e.push(new x(Math.sin(d)*.31,.765-.17*Math.pow(g,1.6),Math.cos(d)*.3+.04))}let t=Ne.silver.clone();t.bumpMap=zd,t.bumpScale=3,In(e,.022,t,n,!0,120);let i=ue(n,0,.6,.35),s=new gn,r=.24,o=.16,a=.045;s.moveTo(-r/2+a,-o/2),s.lineTo(r/2-a,-o/2),s.quadraticCurveTo(r/2,-o/2,r/2,-o/2+a),s.lineTo(r/2,o/2-a),s.quadraticCurveTo(r/2,o/2,r/2-a,o/2),s.lineTo(-r/2+a,o/2),s.quadraticCurveTo(-r/2,o/2,-r/2,o/2-a),s.lineTo(-r/2,-o/2+a),s.quadraticCurveTo(-r/2,-o/2,-r/2+a,-o/2),z(new ai(s,{depth:.025,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:3}),Ne.gold,i,"item").position.set(0,-.11,-.005);let c=ut(256,172,(u,d,g)=>{let y=u.createLinearGradient(0,0,0,g);y.addColorStop(0,"#fff3c4"),y.addColorStop(.5,"#f5c542"),y.addColorStop(1,"#b7791f"),u.clearRect(0,0,d,g),u.font=`800 ${g*.82}px 'DM Sans', 'Arial Black', Arial, sans-serif`,u.textAlign="center",u.textBaseline="middle",u.lineWidth=10,u.strokeStyle="#7c4a03",u.strokeText("67",d/2,g*.56),u.fillStyle=y,u.fillText("67",d/2,g*.56),u.fillStyle="#ffffff";for(let m=0;m<22;m++){let p=m/22,M=p<.5?rn(10,d-10,p*2):rn(d-10,10,(p-.5)*2),_=p<.5?9:g-9;u.beginPath(),u.arc(M,_,5,0,7),u.fill()}}),h=new tt(new Mn(.235,.158),new Ve({map:c,transparent:!0,metalness:.7,roughness:.25,emissive:"#ffffff",emissiveMap:c,emissiveIntensity:.35}));h.position.set(0,-.11,.032),h.userData.part="item",i.add(h);let f=z(new Wt(.025,.008,8,16),Ne.silver,i,"item");return f.position.y=-.02,Zi(i,u=>{i.rotation.z=Math.sin(u*1.7)*.06}),i.userData.sparkle=!0,n},matcha:()=>{let n=ue(null,0,0,0),e=ut(64,256,(l,c,h)=>{let f=l.createLinearGradient(0,0,0,h);f.addColorStop(0,"#9bd067"),f.addColorStop(.42,"#7cb342"),f.addColorStop(.55,"#c8dfa6"),f.addColorStop(.62,"#f4f1e6"),f.addColorStop(1,"#f7f4ea"),l.fillStyle=f,l.fillRect(0,0,c,h),l.fillStyle="rgba(124,179,66,0.5)";for(let u=0;u<5;u++)l.beginPath(),l.ellipse(Me(0,c),Me(h*.5,h*.75),Me(6,16),Me(10,26),0,0,7),l.fill()});z(new Je(.088,.07,.22,32),new Ve({map:e,roughness:.25,clearcoat:.5}),n,"item").position.y=0;let t=z(new Je(.098,.078,.27,32,1,!0),Ne.glass,n,"item");t.position.y=.02,t.castShadow=!1;let i=z(new at(.1,28,12,0,Math.PI*2,0,Math.PI/2),Ne.glass,n,"item");i.scale.y=.42,i.position.y=.155,i.castShadow=!1;let s=z(new Wt(.099,.008,8,32),ie("#e2e8f0"),n,"item");s.rotation.x=Math.PI/2,s.position.y=.155;for(let l=0;l<3;l++){let c=z(new lt(.055,.055,.055,2,.012),new Ve({color:"#e0f2fe",roughness:.05,transparent:!0,opacity:.55,clearcoat:1}),n,"item");c.position.set(Me(-.03,.03),.075+l*.02,Me(-.03,.03)),c.rotation.set(Me(0,3),Me(0,3),0)}let r=z(new Je(.013,.013,.36,12),ie("#34d399",{roughness:.3}),n,"item");r.position.set(.03,.2,0),r.rotation.z=-.18;let o=z(new Je(.094,.084,.07,32,1,!0),ie("#f4f1e6",{roughness:.9,clearcoat:0,side:mt}),n,"item");o.position.y=.03;let a=ut(128,40,(l,c,h)=>{l.fillStyle="#f4f1e6",l.fillRect(0,0,c,h),l.fillStyle="#4d7c0f",l.beginPath(),l.ellipse(c*.5,h*.5,16,8,-.5,0,7),l.fill(),l.font="700 14px 'DM Sans', Arial",l.fillStyle="#365314",l.textAlign="left",l.fillText("matcha",c*.6,h*.62),l.textAlign="right",l.fillText("matcha",c*.4,h*.62)});return o.material=new Ve({map:a,roughness:.9,side:mt}),n},boba:()=>{let n=ue(null,0,0,0);z(new Je(.088,.07,.22,32),ie("#c08457",{roughness:.3}),n,"item");let e=z(new Je(.098,.078,.27,32,1,!0),Ne.glass,n,"item");e.position.y=.02,e.castShadow=!1;let t=z(new wi(.1,32),new Ve({color:"#fbcfe8",transparent:!0,opacity:.7,roughness:.1,clearcoat:1}),n,"item");t.rotation.x=-Math.PI/2,t.position.y=.155;let i=ie("#1f1308",{roughness:.15,clearcoat:1});for(let r=0;r<12;r++){let o=r*2.4;z(new at(.019,12,10),i,n,"item").position.set(Math.cos(o)*.045*(r%3?1:.4),-.085+Math.floor(r/6)*.03,Math.sin(o)*.045*(r%3?1:.4))}let s=z(new Je(.02,.02,.38,14),ie("#f472b6",{roughness:.3}),n,"item");return s.position.set(.025,.19,0),s.rotation.z=-.16,n},coin:()=>{let n=ue(null,0,0,0);n.userData.baseY=.11;let e=ut(256,256,(s,r,o)=>{s.fillStyle="#f5c542",s.fillRect(0,0,r,o),gp(s,r/2,o/2,r*.46)}),t=new Ve({map:e,metalness:.9,roughness:.25,clearcoat:.6}),i=z(new Je(.13,.13,.034,48),[Ne.gold,t,t],n,"item");return i.rotation.x=Math.PI/2,n.userData.sparkle=!0,n},balloon:()=>{let n=ue(null),e=10,t=.82,i=t/e,s=Array.from({length:e+1},(y,m)=>new x(-.35*(m/e),i*m,.08*(m/e))),r=s.map(y=>y.clone()),o=s.map(()=>new x),a=!1,l=new Et().setFromPoints(s),c=new La(l,new ur({color:"#e2e8f0"}));n.add(c);let h=ue(n),f=z(new at(.2,40,28),ie("#fb7185",{roughness:.1,clearcoat:1}),h,"item");f.scale.set(1,1.16,1),f.position.y=.23;let u=z(new at(.04,12,10),new $t({color:"#ffffff",transparent:!0,opacity:.6}),h,"item");u.position.set(-.07,.33,.15),u.scale.set(1,1.6,.4),hl(.035,.05,ie("#e11d48"),h).position.y=0;let d=new x,g=new x;return Zi(n,(y,m)=>{if(!Ps(n)){a=!1;return}if(n.updateWorldMatrix(!0,!1),n.getWorldPosition(d),!a){for(let w=0;w<=e;w++)o[w].copy(s[w]).applyMatrix4(n.matrixWorld),r[w].copy(o[w]);a=!0}let p=Math.min(m||.016,.033);for(let w=1;w<=e;w++){let D=g.copy(o[w]).sub(r[w]).multiplyScalar(.94);r[w].copy(o[w]);let b=w===e?3.2:.6;o[w].add(D),o[w].y+=b*p*p,o[w].x+=Math.sin(y*1.1+w)*12e-5}o[0].copy(d);for(let w=0;w<6;w++)for(let D=0;D<e;D++){let b=o[D],v=o[D+1];g.copy(v).sub(b);let L=g.length()||1e-6,F=(L-i*on.scale.y)/L;D===0?v.addScaledVector(g,-F):(b.addScaledVector(g,.5*F),v.addScaledVector(g,-.5*F))}let M=dt.worldToLocal(o[e].clone().add(new x(0,.23*on.scale.y,0))),_=Tr(M,Ki,Ci)-.26;if(_<0){let w=M.clone().addScaledVector(bo(vo(yn.full),M),-_);o[e].add(dt.localToWorld(w).sub(dt.localToWorld(M.clone())))}let S=new bt().copy(n.matrixWorld).invert(),P=l.attributes.position;for(let w=0;w<=e;w++)g.copy(o[w]).applyMatrix4(S),P.setXYZ(w,g.x,g.y,g.z);P.needsUpdate=!0,l.computeBoundingSphere(),g.copy(o[e]).applyMatrix4(S),h.position.copy(g);let C=o[e].clone().sub(o[e-1]).normalize();h.rotation.z=-Math.atan2(C.x,C.y)*.6,h.rotation.x=Math.atan2(C.z,C.y)*.6}),n},backpack:()=>{let n=ue(null),e=ie("#f59e0b",{roughness:.62,sheen:.3}),t=ie("#b45309",{roughness:.6}),i=.6,s=.46,r=.24,o=.47,a=-.312,l=new lt(i,s,r,6,.1);l.translate(0,o,a-r/2),mo(l,-1,a,r,.008),z(l,e,n,"item");let c=new lt(.42,.24,.09,4,.04);c.translate(0,o-.07,a-r+.015),z(c,t,n,"item");let h=br(n,.15,{bg:"#78350f",size:.8,roughness:.6});return h.rotation.y=Math.PI,h.position.set(0,o-.06,a-r-.032),In([new x(-.22,o+.17,a-r+.01),new x(-.1,o+.215,a-r*.55),new x(.1,o+.215,a-r*.55),new x(.22,o+.17,a-r+.01)],.008,t,n,!1,24),z(new lt(.03,.05,.012,2,.005),Ne.silver,n,"item").position.set(.22,o+.15,a-r+0),z(new Wt(.06,.016,8,20,Math.PI),t,n,"item").position.set(0,o+s/2-.01,a-r*.45),Dh(n,ie("#92400e",{roughness:.7}),o-.16,o+.2),n},cape:()=>kx("#8b5cf6","#6d28d9"),wings:()=>{let n=ue(null),e=new gn;e.moveTo(0,0),e.bezierCurveTo(.15,.35,.55,.58,.8,.52),e.quadraticCurveTo(.74,.32,.65,.34),e.quadraticCurveTo(.58,.16,.47,.2),e.quadraticCurveTo(.37,.02,.26,.08),e.quadraticCurveTo(.13,-.08,0,0);let t=new ai(e,{depth:.022,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2});t.translate(0,0,-.011);let i=new Ve({color:"#e0f2fe",roughness:.25,sheen:1,sheenColor:new ye("#bae6fd"),clearcoat:.6,iridescence:.7,transmission:.25,thickness:.05}),s=new lt(.22,.16,.1,3,.045);s.translate(0,.52,-.36),mo(s,-1,-.312,.1,.006),z(s,ie("#e0f2fe",{roughness:.35,clearcoat:.6}),n,"item");let r=[-1,1].map(o=>{let a=ue(n,o*.07,.5,-.41),l=ue(a);l.rotation.set(-.62,0,o*.18);let c=z(t,i,l,"item");return c.scale.x=o,a});return Zi(n,o=>{let a=.28+Math.sin(o*4.2)*.2;r[0].rotation.y=a,r[1].rotation.y=-a}),n},jetpack:()=>{let n=ue(null),e=ie("#334155",{roughness:.4,clearcoat:.5}),t=-.312,i=.47,s=new lt(.5,.4,.09,4,.04);s.translate(0,i,t-.045),mo(s,-1,t,.09,.006),z(s,e,n,"item");let r=ut(512,256,(a,l,c)=>{let h=a.createLinearGradient(0,0,l,0);h.addColorStop(0,"#94a3b8"),h.addColorStop(.5,"#e2e8f0"),h.addColorStop(1,"#94a3b8"),a.fillStyle="#cbd5e1",a.fillRect(0,0,l,c),a.fillStyle="#ef4444",a.fillRect(0,c*.06,l,c*.07),a.fillRect(0,c*.87,l,c*.07),xo(a,l*.5,c*.5,c*.46,{fg:"#0f172a",dot:"#16a34a"})}),o=new Ve({map:r,metalness:.75,roughness:.28,clearcoat:.6});return[-1,1].forEach(a=>{let l=a*.155,c=t-.09-.075;z(new Je(.105,.105,.36,32),o,n,"item").position.set(l,i+.02,c),_p(.105,.1,.105,ie("#ef4444",{roughness:.3,clearcoat:1}),n).position.set(l,i+.2,c),z(new Je(.058,.085,.08,20),e,n,"item").position.set(l,i-.2,c);let h=new tt(new Ai(.07,.3,16),new $t({color:"#fb923c",transparent:!0,opacity:.85,blending:bi,depthWrite:!1}));h.rotation.x=Math.PI,h.position.set(l,i-.38,c),n.add(h);let f=new tt(new Ai(.035,.18,12),new $t({color:"#fde68a",transparent:!0,opacity:.95,blending:bi,depthWrite:!1}));f.rotation.x=Math.PI,f.position.set(l,i-.33,c),n.add(f),Zi(h,()=>{let u=.8+Math.random()*.45;h.scale.set(1,u,1),f.scale.set(1,.7+Math.random()*.5,1)})}),Dh(n,ie("#1f2937",{roughness:.6}),i-.14,i+.18),n.userData.hover=!0,n},bumbag:()=>{let n=ue(null),e=[];for(let l=0;l<16;l++){let c=l/16*Math.PI*2;e.push(new x(Math.sin(c)*.42,.37,Math.cos(c)*.34))}z(As(Pi,e,{w:.045,t:.014,off:.01,closed:!0,seg:120}),ie("#1f2937",{roughness:.6}),n,"item");let t=.31,i=new lt(.34,.17,.12,4,.055);i.translate(0,.35,t+.06),mo(i,1,t,.12,.012),z(i,ie("#ec4899",{roughness:.5}),n,"item");let s=t+.12+.002;return z(new zn(.27,.008,.008),ie("#9d174d"),n,"item").position.set(0,.395,s-.01),br(n,.085,{bg:"#ffffff",fg:"#ec4899",dot:"#22c55e",size:.8}).position.set(0,.338,s),z(new lt(.02,.035,.008,2,.004),Ne.silver,n,"item").position.set(.12,.38,s),n},crossbody:()=>{let n=ue(null),e=[new x(.3,.8,0),new x(.22,.7,.3),new x(0,.52,.33),new x(-.24,.36,.3),new x(-.42,.3,0),new x(-.24,.38,-.3),new x(.02,.56,-.33),new x(.24,.72,-.28)];z(As(Pi,e,{w:.04,t:.012,off:.01,closed:!0,seg:120}),ie("#7c2d12",{roughness:.6}),n,"item").userData.underHead=!0;let t=.27,i=new lt(.25,.2,.08,3,.03);i.translate(-.26,.31,t+.04),mo(i,1,t,.08,.012),z(i,ie("#a16207",{roughness:.55}),n,"item");let s=Rl(Rs,Kn,-.26,.36-Is)+.012+.08,r=z(new lt(.25,.1,.02,3,.008),ie("#854d0e",{roughness:.55}),n,"item");r.position.set(-.26,.37,s),r.rotation.y=-.35;let o=br(n,.07,{bg:"#fde68a",fg:"#78350f",dot:"#16a34a",size:.8,round:!0});return o.position.set(-.26,.36,s+.012),o.rotation.y=-.35,n},moneysack:()=>{let n=ue(null,.85,0,.3),e=[[.001,0],[.12,.01],[.2,.06],[.23,.15],[.2,.25],[.12,.31],[.06,.34],[.08,.38],[.11,.41],[.001,.42]].map(([r,o])=>new J(r,o)),t=ut(256,128,(r,o,a)=>{r.fillStyle="#d6b37a",r.fillRect(0,0,o,a),r.fillStyle="#78350f",r.font=`800 ${a*.5}px 'DM Sans', Arial`,r.textAlign="center",r.textBaseline="middle",r.fillText("\xA3",o*.5,a*.58)});z(new Qr(e,36,Math.PI),new Ve({map:t,roughness:.9,sheen:.6}),n,"item").scale.set(1,1,.9);let s=z(new Wt(.065,.015,8,20),ie("#a16207",{roughness:.8}),n,"item");return s.rotation.x=Math.PI/2,s.position.y=.345,n.rotation.set(0,-.6,-.05),n.userData.sparkle=!0,n},round:()=>{let n=ue(null),e=ie("#f59e0b",{roughness:.3,metalness:.3});[-1,1].forEach(s=>{z(new Wt(.125,.02,10,36),e,n,"item").position.set(s*.18,0,.05)});let t=z(new Je(.014,.014,.11,8),e,n,"item");t.rotation.z=Math.PI/2,t.position.set(0,.03,.05);let i=new Ve({color:"#fff7ed",transparent:!0,opacity:.12,roughness:0,clearcoat:1});return[-1,1].forEach(s=>{let r=z(new wi(.115,32),i,n,"item");r.position.set(s*.18,0,.05),r.castShadow=!1}),n},star:()=>{let n=ue(null),e=new gn,t=new Xi;for(let o=0;o<10;o++){let a=o/10*Math.PI*2+Math.PI/2,l=o%2?.075:.16,c=Math.cos(a)*l,h=Math.sin(a)*l;o?e.lineTo(c,h):e.moveTo(c,h);let f=o%2?.045:.105,u=Math.cos(a)*f,d=Math.sin(a)*f;o?t.lineTo(u,d):t.moveTo(u,d)}e.holes.push(t);let i=new ai(e,{depth:.025,bevelEnabled:!0,bevelThickness:.01,bevelSize:.008,bevelSegments:2}),s=ie("#f472b6",{roughness:.25});[-1,1].forEach(o=>z(i,s,n,"item").position.set(o*.18,0,.03));let r=z(new Je(.014,.014,.1,8),s,n,"item");return r.rotation.z=Math.PI/2,r.position.set(0,.02,.045),n},shades:()=>{let n=ue(null),e=new gn,t=.28,i=.19,s=.07;e.moveTo(-t/2+s,-i/2),e.lineTo(t/2-s,-i/2),e.quadraticCurveTo(t/2,-i/2,t/2,-i/2+s),e.lineTo(t/2,i/2),e.lineTo(-t/2,i/2),e.lineTo(-t/2,-i/2+s),e.quadraticCurveTo(-t/2,-i/2,-t/2+s,-i/2);let r=new ai(e,{depth:.02,bevelEnabled:!0,bevelThickness:.012,bevelSize:.012,bevelSegments:3}),o=new Ve({color:"#0b0f19",roughness:.04,clearcoat:1,transparent:!0,opacity:.9,metalness:.2});return[-1,1].forEach(l=>z(r,o,n,"item").position.set(l*.18,0,.03)),z(new lt(.62,.035,.03,2,.012),ie("#111827",{roughness:.3}),n,"item").position.set(0,.095,.05),n},visor:()=>{let n=ue(null),e=new Ve({color:"#22d3ee",emissive:"#0891b2",emissiveIntensity:.7,roughness:.05,transparent:!0,opacity:.55,clearcoat:1,side:mt,depthWrite:!1}),t=z(ws(1.18,.22,0,.02,Ki,Ci,.055,40,6),e,n,"item"),i=z(ws(.92,.18,0,-.016,tu,Cl,.05,40,6),e,n,"item");t.castShadow=i.castShadow=!1,n.userData.full=t,n.userData.baby=i;let s=new $t({color:"#ecfeff"}),r=new tt(ws(.3,.018,-.3,.07,Ki,Ci,.062,10,1),s);return n.add(r),n.userData.full2=r,n},tophat:(n=yn.full)=>{let e=ue(null,0,-n.half[1],0),t=ie("#111827",{roughness:.4,clearcoat:.5,side:mt}),i=ul(72),s=n.half[1]-.1,r=.5,o=i.map(u=>po(n,u,s,.03)),a=(u,d)=>o.map(g=>new x(g.x*u,d,g.z*u)),c=[[0,1],[.12,.98],[.55,.965],[.9,.995],[.98,1]].map(([u,d])=>a(d,s+u*r));c.push(a(.985,s+r),a(.7,s+r),a(.3,s+r),a(0,s+r)),z(Ri(c),t,e,"item"),z(Ri([a(1.012,s+.012),a(.995,s+.1)]),ie("#dc2626",{roughness:.55,side:mt}),e,"item"),z(new lt(.085,.06,.02,2,.008),Ne.gold,e,"item").position.copy(a(1,s+.056)[36]).add(new x(0,0,.012));let f=z(Lh(a(1,s+.004),i,{w:()=>.13,dy:(u,d)=>(.08*Math.pow(Math.sin(d),2)-.012)*u*u,thick:.024}),t,e,"item");return f.castShadow=!0,e},beret:(n=yn.full)=>{let e=ue(null,0,-n.half[1],0),t=ie("#b91c1c",{roughness:.92,clearcoat:0,sheen:1,sheenColor:new ye("#fecaca"),side:mt}),i=h=>n.half[1]-.115+.045*Math.sin(h),s=Ji(n,{yb:i,yt:h=>i(h)+.045,off:.024,m:3});z(s.geo,t,e,"item");let r=s.rings[s.rings.length-1],o=Math.max(...r.map(h=>h.y)),l=[[1,0],[1.13,.025],[1.23,.06],[1.25,.1],[1.13,.145],[.8,.18],[.42,.198],[0,.205]].map(([h,f],u)=>r.map(d=>new x(d.x*h+.08*(u/7)*h,rn(d.y,o,ui(u/3))+f,d.z*h)));return z(Ri(l),t,e,"item"),z(new Je(.018,.028,.06,10),t,e,"item").position.set(.08,o+.225,0),e},party:(n=yn.full)=>{let e=ue(null,0,-n.half[1],0),t=ut(256,256,(c,h,f)=>{c.fillStyle="#f472b6",c.fillRect(0,0,h,f),c.fillStyle="#fde047";for(let d=-h;d<h*2;d+=46)c.save(),c.translate(d,0),c.rotate(.6),c.fillRect(0,-f,20,f*3),c.restore();c.fillStyle="#60a5fa";let u=kh(5);for(let d=0;d<26;d++)c.beginPath(),c.arc(u()*h,u()*f,5,0,7),c.fill()}),i=ji(n,Math.PI*.4,.74,0),s=bo(vo(n),i),r=ue(e);r.position.copy(i).addScaledVector(s,-.018),kd(r,s);let o=z(new Ai(.17,.42,40,1,!0),new Ve({map:t,roughness:.55,clearcoat:.3,side:mt}),r,"item");o.position.y=.21;let a=z(new at(.055,18,14),ie("#fde047",{roughness:.95,clearcoat:0,sheen:1}),r,"item");a.position.y=.43;let l=z(new Wt(.165,.026,10,40),ie("#ffffff",{roughness:.95,clearcoat:0,sheen:1}),r,"item");return l.rotation.x=Math.PI/2,l.position.y=.03,Zi(a,c=>{a.position.x=Math.sin(c*3)*.008}),e},chef:(n=yn.full)=>{let e=ue(null,0,-n.half[1],0),t=n.screenTop,i=ie("#f8fafc",{roughness:.9,clearcoat:0,sheen:.8,sheenColor:new ye("#ffffff"),side:mt}),s=f=>t+.035-.07*(1-Math.cos(f))/2,r=Ji(n,{yb:s,yt:f=>s(f)+.15,off:.03,m:6});z(r.geo,i,e,"item");let o=r.rings[r.rings.length-1],a=Math.max(...o.map(f=>f.y)),l=r.A,c=[[1,0],[1.1,.05],[1.2,.15],[1.23,.26],[1.15,.36],[.93,.43],[.56,.47],[.22,.485],[0,.49]],h=c.map(([f,u],d)=>o.map((g,y)=>{let m=1+.05*Math.sin(l[y]*9)*Math.sin(Math.PI*d/(c.length-1));return new x(g.x*f*m,rn(g.y,a,Math.min(1,d/2))+u,g.z*f*m)}));return z(Ri(h),i,e,"item"),In(r.rings[0],.014,ie("#e2e8f0",{roughness:.9}),e,!0,144),e},flowercrown:(n=yn.full)=>{let e=ue(null,0,-n.half[1],0),t=ul(64),i=t.map(a=>po(n,a,n.half[1]-.13,.026)),s=ie("#16a34a",{roughness:.7});In(i,.02,s,e,!0,128);let r=ie("#22c55e",{roughness:.6});for(let a=2;a<64;a+=5){let l=i[a],c=i[(a+1)%64],h=z(new at(1,12,8),r,e,"item");h.position.copy(l).add(new x(0,.012,0)),h.scale.set(.045,.012,.022),h.lookAt(c.clone().add(new x(0,.04,0)))}let o=["#f9a8d4","#fde047","#ffffff","#c4b5fd","#fb7185","#fde047","#f9a8d4","#ffffff","#c4b5fd"];return o.forEach((a,l)=>{let c=i[Math.round(l*64/o.length)%64],h=new x(c.x,0,c.z).normalize().add(new x(0,.75,0)).normalize(),f=ue(e);f.position.copy(c).addScaledVector(h,.012),f.quaternion.setFromUnitVectors(new x(0,0,1),h);for(let u=0;u<5;u++){let d=u/5*Math.PI*2,g=z(new at(.035,12,10),ie(a,{roughness:.5,sheen:1}),f,"item");g.position.set(Math.cos(d)*.038,Math.sin(d)*.038,0),g.scale.z=.45}z(new at(.022,10,8),ie("#f59e0b"),f,"item").position.z=.012}),e},puffer_collar:()=>{let n=z(new Wt(.31,.075,16,40),ie("#0ea5e9",{roughness:.4,clearcoat:.7}),null,"item");return n.rotation.x=Math.PI/2,n.position.set(0,.77,.01),n.scale.set(1.2,1.05,1),n},medal:()=>{let n=ue(null);[-1,1].forEach(i=>{let s=z(new lt(.07,.3,.012,2,.004),ie(i<0?"#2563eb":"#dc2626",{roughness:.6}),n,"item");s.position.set(i*.06,.63,.335),s.rotation.z=i*.38});let e=ut(256,256,(i,s,r)=>{let o=i.createRadialGradient(s*.4,r*.35,10,s/2,r/2,s/2);o.addColorStop(0,"#fff3c4"),o.addColorStop(.6,"#f5c542"),o.addColorStop(1,"#b7791f"),i.fillStyle=o,i.fillRect(0,0,s,r),i.fillStyle="#7c4a03",i.font=`800 ${r*.55}px -apple-system, Arial, sans-serif`,i.textAlign="center",i.textBaseline="middle",i.fillText("1",s/2,r*.54)}),t=z(new Je(.085,.085,.02,40),[Ne.gold,new Ve({map:e,metalness:.8,roughness:.25,clearcoat:.7}),Ne.gold],n,"item");return t.rotation.x=Math.PI/2,t.position.set(0,.47,.345),n.userData.sparkle=!0,n},pearls:()=>{let n=ue(null),e=new Ve({color:"#fdf8f2",roughness:.15,clearcoat:1,sheen:1,sheenColor:new ye("#fbcfe8"),iridescence:.4});for(let t=0;t<30;t++){let i=t/30*Math.PI*2,s=Math.max(0,Math.cos(i));z(new at(.024,14,10),e,n,"item").position.set(Math.sin(i)*.31,.765-.15*Math.pow(s,1.6),Math.cos(i)*.3+.04)}return n},bandana:()=>{let n=ue(null),e=ut(256,256,(l,c,h)=>{l.fillStyle="#dc2626",l.fillRect(0,0,c,h),l.fillStyle="#ffffff";for(let f=12;f<h;f+=32)for(let u=f/32%2*16;u<c;u+=32)l.beginPath(),l.arc(u,f,5,0,7),l.fill();l.strokeStyle="#fff",l.lineWidth=4,l.strokeRect(10,10,c-20,h-20)}),t=new gn;t.moveTo(-.24,0),t.lineTo(.24,0),t.lineTo(0,-.24),t.closePath();let i=new so(t,8),s=i.attributes.uv,r=i.attributes.position;for(let l=0;l<r.count;l++){s.setXY(l,r.getX(l)/.48+.5,-r.getY(l)/.24);let c=r.getX(l),h=r.getY(l);r.setZ(l,-.06*(c*c)/.06+.02*(h/-.24))}i.computeVertexNormals();let o=z(i,new Ve({map:e,roughness:.85,side:mt}),n,"item");o.position.set(0,.74,.34),o.rotation.x=-.18;let a=z(new Wt(.33,.03,10,40),new Ve({map:e,roughness:.85}),n,"item");return a.rotation.x=Math.PI/2,a.scale.set(1.08,.9,1),a.position.y=.76,n},phone:()=>{let n=ue(null),e=z(new lt(.13,.24,.018,3,.012),ie("#111827",{roughness:.25,clearcoat:1,metalness:.3}),n,"item"),t=document.createElement("canvas");t.width=128,t.height=240;let i=t.getContext("2d"),s=new ys(t);s.colorSpace=Dt;let r=f=>{i.fillStyle="#0b1220",i.fillRect(0,0,128,240),i.fillStyle="#121b2c",i.fillRect(8,14-f%60,112,44),i.fillStyle="#34d399",i.font="700 16px -apple-system, Arial",i.fillText("\xA3128",16,42-f%60),i.strokeStyle="#34d399",i.lineWidth=3,i.beginPath();for(let u=0;u<10;u++)i.lineTo(10+u*12,150-(u*7+Math.sin(u+f*.05)*6)-f%60*.3);i.stroke();for(let u=0;u<4;u++)i.fillStyle="#18233a",i.fillRect(8,168+u*22-f%22,112,16);s.needsUpdate=!0};r(0),n.userData.drawScreen=r;let o=document.createElement("canvas");o.width=192,o.height=130;let a=o.getContext("2d");n.userData.selfie=(f,u)=>{if(f==="flash"){i.fillStyle="#ffffff",i.fillRect(0,0,128,240),s.needsUpdate=!0;return}if((f==="view"||!n.userData.took)&&(Do(a,192,130,{expr:f==="view"?"big":"wink",col:Ar(),glow:.9,t:u}),n.userData.took=f!=="view"),i.fillStyle="#0b1220",i.fillRect(0,0,128,240),f==="view"){let d=i.createLinearGradient(0,0,0,240);d.addColorStop(0,"#1e3a5f"),d.addColorStop(1,"#0f172a"),i.fillStyle=d,i.fillRect(0,20,128,170),i.fillStyle="#e2e8f0",bn(i,16,52,96,90,30),i.fill(),i.drawImage(o,22,64,84,57),i.strokeStyle="rgba(255,255,255,0.5)",i.lineWidth=1;for(let g=1;g<3;g++)i.beginPath(),i.moveTo(g*128/3,20),i.lineTo(g*128/3,190),i.stroke(),i.beginPath(),i.moveTo(0,20+g*170/3),i.lineTo(128,20+g*170/3),i.stroke();i.fillStyle="#ffffff",i.beginPath(),i.arc(64,214,14,0,7),i.fill(),i.strokeStyle="#0b1220",i.lineWidth=3,i.beginPath(),i.arc(64,214,10,0,7),i.stroke()}else{i.fillStyle="#111827",i.fillRect(0,0,128,240),i.fillStyle="#f8fafc",bn(i,12,38,104,140,6),i.fill();let d=i.createLinearGradient(0,46,0,136);d.addColorStop(0,"#38bdf8"),d.addColorStop(1,"#a78bfa"),i.fillStyle=d,i.fillRect(20,46,88,90),i.fillStyle="#e2e8f0",bn(i,30,58,68,64,22),i.fill(),i.drawImage(o,34,68,60,41),i.fillStyle="#0f172a",i.font="700 13px -apple-system, Arial",i.textAlign="center",i.fillText("me + my stash",64,160),i.fillStyle="#fb7185",i.font="700 22px -apple-system, Arial",i.fillText("\u2665 1",64,206)}s.needsUpdate=!0};let l=new tt(new Mn(.115,.215),new $t({map:s}));l.position.z=-.0095,l.rotation.y=Math.PI,n.add(l),l.userData.part="item";let c=z(new Je(.012,.012,.006,16),ie("#334155",{roughness:.1}),n,"item");return c.rotation.x=Math.PI/2,c.position.set(-.035,.09,.011),br(n,.05,{size:.9,fg:"#e2e8f0",dot:"#34d399"}).position.set(0,-.01,.0095),n},icecream:()=>{let n=ue(null),e=ut(128,128,(a,l,c)=>{a.fillStyle="#d6a061",a.fillRect(0,0,l,c),a.strokeStyle="#a16207",a.lineWidth=4;for(let h=-l;h<l*2;h+=18)a.beginPath(),a.moveTo(h,0),a.lineTo(h+c,c),a.moveTo(h,c),a.lineTo(h+c,0),a.stroke()},{repeat:[2,1]}),t=z(new Ai(.055,.18,28,1,!0),new Ve({map:e,roughness:.8,side:mt}),n,"item");t.rotation.x=Math.PI,t.position.y=-.03;let i=z(new at(.065,28,20),ie("#f9a8d4",{roughness:.6,clearcoat:.3}),n,"item");i.position.y=.085,i.scale.y=.92;let s=z(new at(.058,28,20),ie("#a7f3d0",{roughness:.6,clearcoat:.3}),n,"item");s.position.y=.17,s.scale.y=.9;let r=z(new at(.02,16,12),ie("#dc2626",{roughness:.15,clearcoat:1}),n,"item");r.position.y=.235;let o=z(new at(.014,10,8),ie("#f9a8d4",{roughness:.5}),n,"item");return o.position.set(.05,.05,.02),o.scale.y=1.6,Zi(o,a=>{let l=a*.25%1;o.position.y=.06-l*.07,o.scale.setScalar(l<.9?1:.001),o.scale.y=l<.9?1.6:.001}),n.userData.scoops=[i,s],n},piggy:()=>{let n=ue(null),e=ie("#f9a8d4",{roughness:.3,clearcoat:.8}),t=ie("#db2777",{roughness:.4});z(new at(.11,32,24),e,n,"item").scale.set(1,.88,1.3);let s=z(new Je(.04,.045,.03,24),e,n,"item");s.rotation.x=Math.PI/2,s.position.z=.15,[-1,1].forEach(o=>{z(new at(.008,8,6),t,n,"item").position.set(o*.014,0,.166);let a=hl(.03,.05,e,n,12);a.position.set(o*.06,.09,.07),a.rotation.z=-o*.4,[-1,1].forEach(l=>{z(new Je(.02,.018,.04,12),e,n,"item").position.set(o*.06,-.09,l*.07)})}),[-1,1].forEach(o=>{z(new at(.01,8,6),ie("#111827"),n,"item").position.set(o*.04,.035,.125)});let r=z(new lt(.05,.008,.014,1,.003),ie("#111827"),n,"item");return r.position.y=.097,In([new x(0,.01,-.14),new x(.02,.04,-.17),new x(-.01,.06,-.17),new x(.01,.05,-.155)],.006,e,n,!1,20),n.rotation.y=.5,n.scale.setScalar(1.15),n},coffee:()=>{let n=ue(null),e=z(new Je(.075,.058,.2,32,1,!0),ie("#f8fafc",{roughness:.75,side:mt}),n,"item"),t=ut(256,64,(o,a,l)=>{o.fillStyle="#92400e",o.fillRect(0,0,a,l),o.fillStyle="#fde68a",o.font="800 30px -apple-system, Arial",o.textAlign="center",o.textBaseline="middle",o.fillText("\u2605 STASH \u2605",a/2,l/2+2)}),i=z(new Je(.073,.066,.075,32,1,!0),new Ve({map:t,roughness:.9,side:mt}),n,"item");i.position.y=-.005,i.scale.setScalar(1.015);let s=z(new Je(.08,.08,.025,32),ie("#1f2937",{roughness:.4}),n,"item");s.position.y=.112;let r=z(new Je(.068,.078,.02,32),ie("#334155",{roughness:.4}),n,"item");return r.position.y=.13,z(new Je(.075,.075,.004,32),ie("#3f2a1d"),n,"item").position.y=.098,n.userData.steam=!0,n},receipt:()=>{let n=ue(null),e=ut(128,512,(r,o,a)=>{r.fillStyle="#fafaf9",r.fillRect(0,0,o,a),r.fillStyle="#78716c",r.font="700 14px Menlo, monospace",r.fillText("STASH MART",18,26);for(let l=0;l<16;l++)r.fillRect(12,50+l*24,40+Math.random()*30,5),r.fillRect(o-40,50+l*24,26,5);r.fillStyle="#111827",r.font="800 16px Menlo, monospace",r.fillText("TOTAL \xA312",14,a-30)}),t=new Mn(.12,.36,1,24),i=t.attributes.position;for(let r=0;r<i.count;r++){let o=i.getY(r);i.setZ(r,Math.max(0,-o-.05)*Math.max(0,-o-.05)*1.6)}t.computeVertexNormals();let s=z(t,new Ve({map:e,roughness:.95,side:mt}),n,"item");return s.position.y=-.17,s.castShadow=!0,n.userData.strip=s,n},guitar:()=>{let n=ue(null),e=ie("#c2763a",{roughness:.45,clearcoat:.9}),t=ie("#3f2a1d",{roughness:.5}),i=new gn;i.absarc(0,-.12,.16,0,Math.PI*2,!1);let s=new gn;s.absarc(0,.1,.12,0,Math.PI*2,!1);let r=new ai(i,{depth:.07,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2,curveSegments:32}),o=new ai(s,{depth:.07,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2,curveSegments:32}),a=ue(n,.2,.36,-.335);a.rotation.x=-.34;let l=ue(a);l.rotation.set(0,Math.PI,.66),l.scale.setScalar(1.25),z(r,e,l,"item"),z(o,e,l,"item"),z(new wi(.045,24),ie("#1c1008"),l,"item").position.set(0,0,.081),z(new lt(.09,.02,.012,2,.004),t,l,"item").position.set(0,-.16,.083),br(l,.07,{bg:"#0f172a",size:.82,round:!0}).position.set(.075,-.2,.0805),z(new lt(.05,.42,.03,2,.01),t,l,"item").position.set(0,.42,.05),z(new lt(.07,.1,.03,2,.01),t,l,"item").position.set(0,.67,.05);for(let y=0;y<4;y++)z(new Je(.0025,.0025,.62,4),Ne.silver,l,"item").position.set(-.012+y*.008,.25,.083);let g=ie("#111827",{roughness:.6});return z(As(Pi,[new x(.34,.3,-.22),new x(.4,.3,.05),new x(.24,.4,.3),new x(0,.55,.32),new x(-.22,.7,.28),new x(-.3,.8,0),new x(-.22,.72,-.28),new x(-.12,.66,-.31)],{w:.05,t:.014,off:.012}),g,n,"item").userData.underHead=!0,n},skateboard:()=>{let n=ue(null),e=ut(1024,256,(a,l,c)=>{let h=a.createLinearGradient(0,0,l,0);h.addColorStop(0,"#22d3ee"),h.addColorStop(.5,"#a78bfa"),h.addColorStop(1,"#f472b6"),a.fillStyle=h,a.fillRect(0,0,l,c),xo(a,l*.3,c*.5,c*.78,{fg:"#0f172a",dot:"#fde047"}),a.fillStyle="#0f172a",a.font=`800 ${c*.42}px 'DM Sans', 'Arial Black', Arial, sans-serif`,a.textAlign="left",a.textBaseline="middle",a.fillText("STASH",l*.42,c*.54)}),t=ue(n,0,.45,-.37);t.rotation.z=.12;let i=new lt(.96,.26,.026,5,.012),s=i.attributes.position;for(let a=0;a<s.count;a++){let l=s.getX(a),c=Math.max(0,Math.abs(l)-.36)/.12;s.setZ(a,s.getZ(a)+c*c*.05)}i.computeVertexNormals();let r=ie("#111827",{roughness:.95,clearcoat:0}),o=ie("#1f2937");return z(i,[o,o,o,o,r,new Ve({map:e,roughness:.4,clearcoat:.6})],t,"item"),[-1,1].forEach(a=>{z(new lt(.03,.17,.03,2,.008),Ne.silver,t,"item").position.set(a*.3,0,-.03),[-1,1].forEach(c=>{z(new Je(.032,.032,.032,20),ie("#fde68a",{roughness:.5}),t,"item").position.set(a*.3,c*.095,-.052)})}),Dh(n,ie("#111827",{roughness:.6}),.32,.6),n},tote:()=>{let n=ue(null),e=ut(256,288,(l,c,h)=>{l.fillStyle="#f5f0e6",l.fillRect(0,0,c,h),l.fillStyle="rgba(0,0,0,0.04)";for(let f=0;f<c;f+=3)l.fillRect(f,0,1,h);xo(l,c/2,h*.4,c*.5,{bg:"#0f172a",fg:"#ffffff",dot:"#22c55e"}),l.fillStyle="#0f172a",l.font=`800 ${h*.13}px 'DM Sans', 'Arial Black', Arial, sans-serif`,l.textAlign="center",l.textBaseline="middle",l.fillText("STASH",c/2,h*.8)}),t=ie("#ece4d4",{roughness:.95}),i=new Ve({map:e,roughness:.95}),s=z(new lt(.26,.29,.06,3,.02),[t,t,t,t,i,i],n,"item");s.position.set(.42,.33,-.37),s.rotation.set(0,.62,.04),s.updateMatrix();let r=new x(-.1,.13,0).applyMatrix4(s.matrix),o=new x(.1,.13,0).applyMatrix4(s.matrix),a=[[.34,.58,-.24],[.3,.66,-.13],[.2,.8,-.02],[.27,.68,-.27],[.35,.58,-.31]].map(([l,c,h])=>Co(Pi,new x(l,c,h),.02));return z(As(Pi,a,{w:.034,t:.012,off:.012,seg:50}),t,n,"item").userData.underHead=!0,In([r,r.clone().lerp(a[0],.5).add(new x(0,.02,0)),a[0]],.012,t,n,!1,12),In([o,o.clone().lerp(a[4],.5).add(new x(0,.02,0)),a[4]],.012,t,n,!1,12),n},hearts:()=>{let n=ue(null),e=new gn;e.moveTo(0,-.09),e.bezierCurveTo(-.17,0,-.11,.12,0,.05),e.bezierCurveTo(.11,.12,.17,0,0,-.09);let t=new Xi;t.moveTo(0,-.065),t.bezierCurveTo(-.13,0,-.085,.09,0,.03),t.bezierCurveTo(.085,.09,.13,0,0,-.065),e.holes.push(t);let i=new ai(e,{depth:.02,bevelEnabled:!0,bevelThickness:.008,bevelSize:.006,bevelSegments:2,curveSegments:18}),s=ie("#ef4444",{roughness:.25}),r=new gn(t.getPoints(24)),o=new Ve({color:"#fb7185",transparent:!0,opacity:.45,roughness:.05,clearcoat:1});[-1,1].forEach(l=>{z(i,s,n,"item").position.set(l*.18,0,.03);let c=z(new so(r),o,n,"item");c.position.set(l*.18,0,.04),c.castShadow=!1});let a=z(new Je(.012,.012,.12,8),s,n,"item");return a.rotation.z=Math.PI/2,a.position.set(0,.03,.045),n},goggles:()=>{let n=ue(null),e=ut(256,64,(r,o,a)=>{let l=r.createLinearGradient(0,0,o,a);l.addColorStop(0,"#f97316"),l.addColorStop(.5,"#facc15"),l.addColorStop(1,"#a855f7"),r.fillStyle=l,r.fillRect(0,0,o,a),r.fillStyle="rgba(255,255,255,0.35)",r.fillRect(o*.1,a*.15,o*.25,a*.12)}),t=z(ws(1,.28,0,.06,Ki,Ci,.045,40,8),ie("#111827",{roughness:.4}),n,"item"),i=z(ws(.9,.2,0,.06,Ki,Ci,.06,40,8),new Ve({map:e,roughness:.05,metalness:.4,clearcoat:1}),n,"item");t.castShadow=i.castShadow=!1;let s=z(new Wt(.67,.035,10,64),ie("#2563eb",{roughness:.7}),n,"item");return s.rotation.x=Math.PI/2,s.scale.set(1,.79,1),s.position.set(0,.06,0),n.userData.onHead=!0,n},fitband:()=>{let n=ue(null),e=ut(256,32,(r,o,a)=>{r.fillStyle="#1f2937",r.fillRect(0,0,o,a),r.strokeStyle="#374151",r.lineWidth=2;for(let l=0;l<o;l+=6)r.beginPath(),r.moveTo(l,0),r.lineTo(l+3,a),r.stroke()},{repeat:[3,1]}),t=z(new Wt(.084,.024,12,40),new Ve({map:e,roughness:.95,sheen:.6}),n,"item");t.rotation.x=Math.PI/2,t.scale.set(1,1,1.25),z(new lt(.075,.032,.05,3,.012),ie("#0b0f19",{roughness:.3,clearcoat:1}),n,"item").position.set(0,0,.1);let s=z(new Mn(.014,.014),Ix("#34d399",2.2),n,"item");return s.position.set(.024,.017,.1),s.rotation.x=-Math.PI/2,Zi(s,r=>{s.material.emissiveIntensity=1+Math.max(0,Math.sin(r*7.5))*2.5}),n},beads:()=>{let n=ue(null),e=["#f472b6","#fde047","#60a5fa","#34d399","#a78bfa","#fb923c"];for(let i=0;i<14;i++){let s=i/14*Math.PI*2;z(new at(.022,14,10),ie(e[i%e.length],{roughness:.2,clearcoat:1}),n,"item").position.set(Math.cos(s)*.088,0,Math.sin(s)*.088)}return z(new lt(.04,.04,.03,2,.008),ie("#ffffff",{roughness:.3}),n,"item").position.set(0,0,.1),n},sport:()=>sl("#a3e635","#0b1220"),classic:()=>sl("#92400e","#fde68a",!0),smart:()=>sl("#111827","led"),diamond:()=>sl("#e5e7eb","gem")};function sl(n,e,t){let i=ue(null),s=z(new Wt(.084,.026,10,30),ie(n,{roughness:.4,metalness:n==="#e5e7eb"?.9:0}),i,"item");s.rotation.x=Math.PI/2;let r=ue(i,0,0,.095);if(e==="led"){let o=z(new lt(.1,.1,.03,2,.02),ie("#111827"),r,"item"),a=z(new Mn(.075,.075),Ne.led,r,"item");a.position.z=.017}else if(e==="gem"){z(new Je(.05,.05,.03,24),Ne.silver,r,"item").rotation.x=Math.PI/2;let o=z(new io(.045),new Ve({color:"#e0f2fe",roughness:0,metalness:0,clearcoat:1,emissive:"#7dd3fc",emissiveIntensity:.4}),r,"item");o.position.z=.03,i.userData.sparkle=!0}else{let o=z(new Je(.055,.055,.03,28),t?Ne.gold:ie("#1f2937"),r,"item");o.rotation.x=Math.PI/2;let a=z(new wi(.045,28),ie(e,{roughness:.3}),r,"item");a.position.z=.016}return i}var au=n=>n==="baby"?yn.baby:n==="teen"||n==="grown"?yn.pods:yn.full;function Mp(n,e,t=Vn()){if(n!=="hat")return e;let i=au(t).key;return e+"@"+(i==="p"&&e!=="headphones"?"f":i)}function rl(n,e){if(!Ot.has(n)){let t=e();Ot.set(n,t)}return Ot.get(n)}function Uh(n,e){n.parent!==e&&e.add(n)}var Hn={shell:new ye("#eef2f7"),shade:new ye("#c3ccd9")};function Rr(){let n=Vn(),e=n==="baby",t=u=>!e||tp.has(u);Ot.forEach(u=>{u.visible=!1}),Xt.visible=!1,Rh.visible=!1;for(let[u]of Sl){let d=$.wear[u];if(!d||!vr[d]||!t(u)||u==="top")continue;let g={hat:mp,glasses:_o,neck:Ph,hand:ln.holdFix,back:Dd,bag:Ud,watch:Ft.wrist}[u],y=u==="hat"?rl(Mp(u,d,n),()=>vr[d](au(n))):rl(d,vr[d]);Uh(y,d==="visor"||d==="goggles"?Ux:g),d==="goggles"&&(y.scale.setScalar(e?.86:1),y.position.set(0,e?-.05:0,e?-.02:0)),y.visible=!0,d==="visor"&&(y.userData.full.visible=!e,y.userData.full2.visible=!e,y.userData.baby.visible=e)}let i=t("hand")?$.wear.hand:null,s=i&&di[i]||{type:"open"};jn(ln,s.type,s.r,s),jn(Ft,"open"),$._held=i;let r=null,o=!1,a=!e&&_l[$.wear.top]?$.wear.top:null;if(a){let u=_l[a];if(Xt.material=Fx("t:"+a,u),Xt.visible=!0,r=u.sleeve,o=!!u.long,Rh.material.color.set(u.hem||Dl(u.base,"#000000",.3)),Rh.visible=!0,a==="hoodie"){let d=rl("hoodie_hood",vr.hoodie_hood);Uh(d,hn),d.visible=!0}if(u.extra&&vr[u.extra]){let d=rl(u.extra,vr[u.extra]);Uh(d,hn),d.visible=!0}Xt.scale.set(u.puffy?1.08:1.045,u.puffy?1.05:1.035,u.puffy?1.1:1.06)}Ph.position.z=Xt.visible?.035:0,Ph.scale.set(Xt.visible?1.06:1,1,1),[Ud,Dd].forEach(u=>u.scale.set(Xt.visible?Xt.scale.x*1.01:1,1,Xt.visible?Xt.scale.z*1.01:1));let l=jh();Ne.shell.metalness=l.metal?.65:0,Ne.shell.roughness=l.metal?.25:l.gloss?.3:.42,Ne.shell.clearcoat=l.gloss?1:.6,Ne.shell.sheen=l.gloss?.15:.4,Hn.shell.set(l.shell),Hn.shade.set(l.shade),Hn.sleeve=new ye(r||l.shell),Hn.fore=new ye(o?r:l.shell),Hn.longSleeve=o,Od(Ne.sleeve,!!r),Od(Ne.fore,o);let c=r?1.13:1,h=o?1.1:1;$._armK={k:c,k2:h},[ln,Ft].forEach(u=>{u.upper.scale.set(c,1,c),u.fore.scale.set(h,1,h)}),Hn.leg=new ye(l.shade);let f=t("hat")?$.wear.hat:null;$._antennaHidden=!!(f&&$h.has(f)),$._hover=!e&&$.wear.back==="jetpack",Hx(),Vx()}function Hx(){let n=Vn(),e=n==="baby";dp.visible=ru.visible=e,fp.visible=su.visible=!e,hn.visible=!e,ap.visible=!e,cp.visible=e,ln.g.visible=Ft.g.visible=!e,ou.forEach(t=>{t.visible=n==="teen"||n==="grown"}),wo.visible=!$._antennaHidden&&n!=="kid",e?(yo.scale.y=.45,yo.position.y=.063,Sr.position.y=.15,Sr.scale.setScalar(.75)):(yo.scale.y=1,yo.position.y=.14,Sr.position.y=.3,Sr.scale.setScalar(1)),es.visible=n==="grown"&&$.life!=="dead",Il.visible=n==="grown"&&!Xt.visible,hi.position.y=e?.1:.74,dt.position.y=e?.54:.5,e?(_o.position.set(0,-.016,.47),_o.scale.setScalar(.76)):(_o.position.set(0,.02,.5),_o.scale.setScalar(1)),Ao.position.z=e?.8:.85,fi.position.set(e?.2:.27,e?.08:.12,e?.4:.42)}function Vx(){let n=Sl.map(([e])=>$.wear[e]).filter(Boolean).map(e=>{var t;return(t=Object.values(Jh).flat().find(i=>i.id===e))==null?void 0:t.name}).filter(Boolean);Gn.setAttribute("aria-label",`Stash, ${$.stage}, ${jh().name} shell${n.length?", wearing "+n.join(", "):""}`)}var Uo={glow:pp,heart:ut(128,128,(n,e)=>{n.fillStyle="#fb7185",n.shadowColor="#fb7185",n.shadowBlur=16,n.beginPath(),n.moveTo(e/2,e*.82),n.bezierCurveTo(e*.1,e*.55,e*.12,e*.18,e/2,e*.34),n.bezierCurveTo(e*.88,e*.18,e*.9,e*.55,e/2,e*.82),n.fill()}),spark:ut(64,64,Tl([[0,"rgba(255,255,240,1)"],[.2,"rgba(253,224,71,0.9)"],[.55,"rgba(251,146,60,0.25)"],[1,"rgba(251,146,60,0)"]])),star:ut(128,128,(n,e)=>{let t=n.createRadialGradient(e/2,e/2,0,e/2,e/2,e/2);t.addColorStop(0,"rgba(255,255,255,1)"),t.addColorStop(1,"rgba(255,255,255,0)"),n.fillStyle=t,n.beginPath(),n.moveTo(e/2,0),n.quadraticCurveTo(e*.55,e*.45,e,e/2),n.quadraticCurveTo(e*.55,e*.55,e/2,e),n.quadraticCurveTo(e*.45,e*.55,0,e/2),n.quadraticCurveTo(e*.45,e*.45,e/2,0),n.fill()}),z:ut(128,128,(n,e)=>{n.fillStyle="#cbd5e1",n.font=`600 ${e*.8}px Fredoka, 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("z",e/2,e/2)}),plus:ut(256,128,(n,e,t)=>{n.font=`800 ${t*.62}px 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.lineWidth=10,n.strokeStyle="rgba(4,20,14,0.85)",n.strokeText("+10",e/2,t/2),n.fillStyle="#fbbf24",n.fillText("+10",e/2,t/2)})};Uo.note=ut(128,128,(n,e)=>{n.fillStyle="#ffffff",n.beginPath(),n.ellipse(e*.38,e*.72,e*.16,e*.12,-.4,0,7),n.fill(),n.fillRect(e*.5,e*.18,e*.07,e*.55),n.beginPath(),n.moveTo(e*.57,e*.18),n.quadraticCurveTo(e*.85,e*.3,e*.78,e*.48),n.lineTo(e*.57,e*.34),n.fill()});var Eo=[];function At(n,e,t={}){if(Eo.length>170)return;let i=new ms({map:Uo[n],color:t.color||16777215,transparent:!0,depthWrite:!1,blending:t.add?bi:ki}),s=new gs(i);s.position.copy(e);let r=t.size||.15;s.scale.set(r*(t.aspect||1),r,1),_t.add(s),Eo.push({s,v:(t.v||new x).clone(),g:t.g??0,life:t.life||1,age:0,size:r,aspect:t.aspect||1,grow:t.grow||0,drag:t.drag||0,wob:t.wob||0,ph:Math.random()*6})}function Gx(n){for(let e=Eo.length-1;e>=0;e--){let t=Eo[e];if(t.age+=n,t.age>=t.life){_t.remove(t.s),t.s.material.dispose(),Eo.splice(e,1);continue}t.v.y-=t.g*n,t.drag&&t.v.multiplyScalar(1-t.drag*n),t.s.position.addScaledVector(t.v,n),t.wob&&(t.s.position.x+=Math.sin(t.age*6+t.ph)*t.wob*n);let i=t.age/t.life;t.s.material.opacity=i<.15?i/.15:1-Math.pow((i-.15)/.85,2);let s=t.size*(1+t.grow*t.age);t.s.scale.set(s*t.aspect,s,1)}}var fl=[],Wx=new Je(.07,.07,.018,28);function Ll(n,e=1,t=1){for(let i=0;i<e;i++){let s=new tt(Wx,Ne.gold);s.castShadow=!0,s.position.copy(n),_t.add(s),fl.push({m:s,v:new x(Me(-.5,.5)*t,Me(2,2.8),Me(.4,.9)),w:new x(Me(4,9),Me(-3,3),Me(-2,2)),age:0,bounced:0})}}function Xx(n){for(let e=fl.length-1;e>=0;e--){let t=fl[e];if(t.age+=n,t.v.y-=6.5*n,t.m.position.addScaledVector(t.v,n),t.m.rotation.x+=t.w.x*n,t.m.rotation.y+=t.w.y*n,t.m.position.y<.01&&(t.m.position.y=.01,t.bounced<2?(t.v.y=-t.v.y*.4,t.v.x*=.6,t.v.z*=.6,t.bounced++):(t.v.set(0,0,0),t.w.multiplyScalar(.9))),t.age>2.2){let i=Math.max(0,1-(t.age-2.2)/.5);t.m.scale.setScalar(i),i<=0&&(_t.remove(t.m),fl.splice(e,1))}}}var go=null,dl=!0,Hd=!1;function bp(){if(!dl)return null;if(!go)try{go=new(window.AudioContext||window.webkitAudioContext)}catch{return null}return go.state==="suspended"&&go.resume(),go}function Ke(n,e,t={}){let i=bp();if(!i)return;let s=i.currentTime+(t.delay||0),r=i.createOscillator(),o=i.createGain();r.type=t.type||"sine",r.frequency.setValueAtTime(n,s),t.slide&&r.frequency.exponentialRampToValueAtTime(Math.max(30,n*t.slide),s+e),o.gain.setValueAtTime(1e-4,s),o.gain.exponentialRampToValueAtTime(t.vol||.1,s+(t.attack||.01)),o.gain.exponentialRampToValueAtTime(1e-4,s+e),r.connect(o).connect(i.destination),r.start(s),r.stop(s+e+.05)}var Ce={boop(){Ke(520,.16,{slide:1.7}),Ke(780,.14,{delay:.07,slide:1.35,vol:.08})},coin(){Ke(988,.08,{type:"square",vol:.04}),Ke(1319,.28,{type:"square",vol:.04,delay:.07})},up(){[523,659,784,1047].forEach((n,e)=>Ke(n,.22,{type:"triangle",vol:.09,delay:e*.08}))},sad(){[392,349,311,262].forEach((n,e)=>Ke(n,.42,{type:"triangle",vol:.07,delay:e*.3}))},zap(){Ke(160,.22,{type:"sawtooth",vol:.035,slide:.45}),Ke(900,.06,{type:"square",vol:.025,delay:.05})},bleep(){Ke(1200,.08,{type:"square",vol:.035}),Ke(1600,.09,{type:"square",vol:.035,delay:.09})},pick(){Ke(660,.08,{type:"triangle",vol:.06}),Ke(990,.08,{type:"triangle",vol:.05,delay:.05})},off(){Ke(440,1,{vol:.09,slide:.12})},boot(){[262,392,523,784].forEach((n,e)=>Ke(n,.2,{vol:.08,delay:.2+e*.13}))},charge(){Ke(200,1.2,{type:"sawtooth",vol:.03,slide:4.5})},snore(){Ke(130,.7,{vol:.05,slide:.8,attack:.2})},grr(){Ke(110,.32,{type:"sawtooth",vol:.05,slide:.8}),Ke(140,.22,{type:"sawtooth",vol:.035,delay:.12,slide:.7})},thud(){Ke(70,.18,{type:"sine",vol:.12,slide:.6})},burp(){Ke(120,.26,{type:"sawtooth",vol:.05,slide:.65}),Ke(95,.18,{type:"triangle",vol:.05,delay:.1,slide:.8})},chomp(){Ke(260,.05,{type:"square",vol:.03}),Ke(200,.06,{type:"square",vol:.025,delay:.06})},ding(){Ke(1568,.12,{type:"sine",vol:.03}),Ke(2093,.16,{type:"sine",vol:.025,delay:.08})},lift(){Ke(330,.1,{type:"triangle",vol:.05,slide:1.4})},shutter(){Ke(2600,.025,{type:"square",vol:.05}),Ke(900,.05,{type:"square",vol:.045,delay:.05,slide:.6})},giggle(){[700,820,700,900].forEach((n,e)=>Ke(n,.07,{type:"triangle",vol:.06,delay:e*.075}))},whoosh(){Ke(300,.5,{type:"sine",vol:.05,slide:3})},slurp(){Ke(520,.07,{type:"triangle",vol:.025,slide:1.4})},ahh(){Ke(392,.35,{type:"sine",vol:.05,slide:.8})},beat(){Ke(90,.12,{type:"sine",vol:.08}),Ke(90,.12,{type:"sine",vol:.06,delay:.18})},yawn(){Ke(330,.9,{type:"sine",vol:.05,slide:.55,attack:.25})},note(){Ke(ol([523,587,659,784]),.14,{type:"triangle",vol:.04})},step(){Ke(140,.05,{type:"sine",vol:.03})},purr(){for(let n=0;n<6;n++)Ke(110+n%2*8,.12,{type:"sine",vol:.04,delay:n*.1})}};function Ep(){Hd||(Hd=!0,bp())}var R={t:0,blink:0,nextBlink:2,look:new J,lookTarget:new J,lastPointer:-10,nextWander:1,squint:0,dizzy:0,taps:[],spin:0,bounceY:0,bounceV:0,scale:np.grown,scaleV:0,crt:0,crtOn:!1,boot:0,charge:0,plant:0,plantWiggle:0,deadAt:-1,lean:0,flicker:1,nextZ:0,nextSpark:0,nextCheer:0,hoverY:0,glitchJit:0,sparkle:0,flash:0,surprise:0,idleFace:null,idleFaceT:0,nextIdle:7,wave:0,paused:!1},qx=["lz","lx","lez","lex","rz","rx","rez","rex"],ci={lz:-.38,lx:0,lez:.18,lex:-.1,rz:.38,rx:0,rez:-.18,rex:-.1},Vd="";function Sp(n){let e=Gn.getBoundingClientRect(),t=(n.clientX-e.left)/e.width*2-1,i=-((n.clientY-e.top)/e.height)*2+1;R.lookTarget.set(an(t*1.2,-1,1),an((i-.15)*1.2,-1,1)),R.lastPointer=R.t}var xr={down:{lz:-.38,lx:0,lez:.18,lex:-.1,rz:.38,rx:0,rez:-.18,rex:-.1},wave:{rz:1.32,rx:0,rez:1.3,rex:0,swing:.32},hold:{lz:-.5,lx:-.2,lez:.08,lex:-1.25},holdLow:{lz:-.5,lx:-.08,lez:.08,lex:-.9},cheer:{lz:-2,lx:0,lez:-.4,lex:0,rz:2,rx:0,rez:.4,rex:0,swing:.14},hips:{lz:-.95,lx:.12,lez:1.75,lex:.25,rz:.95,rx:.12,rez:-1.75,rex:.25},worried:{lz:-.25,lx:-.6,lez:.5,lex:-.7,rz:.25,rx:-.6,rez:-.5,rex:-.7},low:{lz:-.36,lx:.06,lez:.14,lex:0,rz:.36,rx:.06,rez:-.14,rex:0},critical:{lz:-.38,lx:0,lez:.16,lex:-.05,rz:.6,rx:.12,rez:-.25,rex:0},dead:{lz:-.4,lx:.12,lez:.12,lex:0,rz:.46,rx:.15,rez:-.06,rex:0}};function Tp(n){let e=Vn(),t=$.life,i=!!$.wear.hand&&e!=="baby"&&t!=="dead",s=a=>({...xr[a]}),r={...s("down"),lean:0,headZ:0,headX:0},o=t==="dead"||t==="critical"||t==="glitch"||t==="low";if(t==="dead")r={...s("dead"),lean:-.24,headZ:-.1,headX:.34};else if(t==="critical")r={...s("critical"),lean:-.085,headZ:-.06+Math.sin(n*9)*.01,headX:.12};else if(t==="glitch")r={...s("down"),lean:0,headZ:0,headX:.05},Math.random()<.04&&(R.glitchJit=Me(-.06,.06)),r.headZ+=R.glitchJit;else if(t==="low")r={...s("low"),lean:0,headZ:.05*Math.sin(n*.8),headX:.16};else if($.mood==="cheer"){let a=Math.sin(n*9)*xr.cheer.swing;r={...s("cheer"),lean:0,headZ:Math.sin(n*4.5)*.05,headX:-.06},r.lz-=a,r.lez+=a,r.rz+=a,r.rez-=a}else if($.mood==="worried")r={...s("worried"),lean:0,headZ:Math.sin(n*13)*.012,headX:.06};else if($.mood==="angry")r={...s("hips"),lean:0,headZ:Math.sin(n*1.6)*.025,headX:.09};else if(e==="teen"||e==="grown"){let a=xr.wave;r.rz=a.rz,r.rx=a.rx,r.rez=a.rez+Math.sin(n*7.5)*a.swing,r.rex=a.rex}if(i&&Object.assign(r,t==="low"||t==="critical"?xr.holdLow:xr.hold),R.wave>0&&!o){let a=xr.wave;r.rz=a.rz,r.rx=a.rx,r.rez=a.rez+Math.sin(n*15)*(a.swing+.06),r.rex=a.rex}return!o&&e!=="baby"&&e1(r,n),r}function Yx(n){let e=$.life,t=Ar(),i=$.face,s=1;if(R.crt>0&&R.crtOn)return{expr:"critical",col:"#f87171",glow:1,crt:R.crt,t:n};if(R.boot>0)return{expr:"boot",col:t,glow:1,progress:1-R.boot/1.9,t:n};if(R.charge>0)return{expr:"charge",col:"#34d399",glow:1.2,progress:1-R.charge/1.5,t:n};if(e==="dead")return{expr:"off",col:"#334155",glow:0,t:n};if(R.dizzy>0)return{expr:"dizzy",col:t,glow:1,t:n};if(e==="critical")return{expr:"critical",col:"#f87171",glow:R.flicker,t:n};if(e==="glitch")return{expr:"glitch",col:"#fbbf24",glow:1,t:Math.floor(n*14)};if(R.squint>0)return{expr:"squint",col:t,glow:1.15,t:n,lx:R.look.x,ly:R.look.y};if(R.surprise>0)return{expr:"surprised",col:t,glow:1.1,t:n,lx:R.look.x,ly:R.look.y};if(Y.face&&e==="ok")return{expr:Y.face,col:t,glow:1.1,blink:Y.face==="sip"||Y.face==="content"||Y.face==="yawn"?0:R.blink,lx:R.look.x,ly:R.look.y,t:n};if(e==="low")return{expr:"sleepy",col:Dl(t,"#0b1220",.45),glow:.5,lx:R.look.x*.4,ly:R.look.y*.4,t:n};$.mood==="worried"?(i="worried",t="#fbbf24"):$.mood==="angry"?(i="angry",t="#fb923c"):$.mood==="cheer"?i="cheer":R.idleFace&&R.idleFaceT>0&&(i=R.idleFace);let r=i==="heart"||i==="star"||i==="sparkle"?Math.floor(n*20)/20:n;return{expr:i,col:t,glow:s,blink:R.blink,lx:R.look.x,ly:R.look.y,t:r}}function Dl(n,e,t){return"#"+new ye(n).lerp(new ye(e),t).getHexString()}function Nh(){let n=$.life;return n==="dead"?"#000000":n==="critical"?"#f87171":n==="glitch"||$.mood==="worried"&&n!=="low"?"#fbbf24":$.mood==="angry"&&n==="ok"?"#fb923c":n==="ok"&&Nt.party>.3?Dl(Ar(),"#"+new ye().setHSL(R.t*.35%1,.9,.6).getHexString(),Math.min(1,Nt.party)):Ar()}function Sn(n,e){let t=new x;dt.getWorldPosition(t);for(let i=0;i<e;i++)At(n,t.clone().add(new x(Me(-.7,.7),Me(-.6,.6),Me(.2,.6))),{v:new x(Me(-.6,.6),Me(.2,1.2),Me(0,.5)),size:Me(.08,.2),life:Me(.7,1.3),add:!0,color:n==="star"?16708551:16777215})}function Vh(n,e){let t=$.stage,i=$.life,s=ll.includes(n.stage)?n.stage:t,r=Sx.includes(n.life)?n.life:i,o=["happy","worried","cheer","angry"].includes(n.mood)?n.mood:$.mood;if($.stage=s,$.life=r,$.mood=r==="dead"?"happy":o,R.crt=0,R.crtOn=!1,e){r==="dead"&&(R.plant=1,R.deadAt=-10),Rr();return}i==="dead"&&r!=="dead"?(R.plant=Math.min(R.plant,.4),R.boot=1.9,Ce.boot(),R.scaleV+=1.4,setTimeout(()=>Sn("star",14),1900)):r==="dead"&&i!=="dead"?(R.crtOn=!0,R.crt=1e-4,R.deadAt=R.t,Ce.off(),setTimeout(()=>Ce.sad(),900)):r==="ok"&&i!=="ok"?(R.charge=1.5,Ce.charge(),setTimeout(()=>{Ce.up(),Sn("star",16),vl(4)},1500)):r!==i&&(r==="low"?Ce.snore():r==="glitch"?Ce.zap():r==="critical"&&(Ce.zap(),setTimeout(()=>Ce.zap(),180))),ll.indexOf(s)>ll.indexOf(t)&&(R.scaleV+=1.6,Sn("star",18),Ce.up(),setTimeout(()=>vl(3),300)),o==="cheer"&&r!=="dead"&&(Ce.up(),Sn("star",10)),Rr()}function vl(n){let e=new x;iu.getWorldPosition(e),Vn()==="baby"&&dt.getWorldPosition(e),Ll(e,n)}function wp(n){let e=new x;dt.getWorldPosition(e);let t=ut(256,128,(i,s,r)=>{i.font=`800 ${r*.56}px -apple-system, 'Helvetica Neue', Arial, sans-serif`,i.textAlign="center",i.textBaseline="middle",i.lineWidth=10,i.strokeStyle="rgba(4,20,14,0.85)",i.strokeText(n,s/2,r/2),i.fillStyle="#fbbf24",i.fillText(n,s/2,r/2)});Uo._plus=t,At("_plus",e.add(new x(0,.7,.4)),{v:new x(0,.6,0),size:.34,aspect:2,life:1.6})}var Y={name:null,t:0,dur:0,rightUpright:0,fired:{},lastBeat:-1},ui=n=>(n=an(n,0,1),n*n*(3-2*n));var Pt=(n,e=.18,t=.2)=>n<e?ui(n/e):n>1-t?ui((1-n)/t):1,Gd=()=>-.8-.45*Nt.round-($.wear.bag==="bumbag"?.35:0)-($.wear.top&&_l[$.wear.top]&&_l[$.wear.top].puffy?.15:0),Wd=n=>{if(!$._held)return n;let e={...n};return["lz","lx","lez","lex"].forEach(t=>delete e[t]),e},ht=(n,e,t)=>{for(let i in e)typeof e[i]=="number"&&typeof n[i]=="number"&&(n[i]=rn(n[i],e[i],t))};var Ul={sip:{dur:3.2,pose:(n,e)=>{let t=Pt(n,.22,.22);ht(e,{lz:-.14,lx:-1.55,lez:.44,lex:-.5,headX:.18,headZ:.08,lean:.03},t),Y.headY=-.42*t,Y.item={rz:-.2*t,rx:.12*t},Y.face=n>.24&&n<.78?"sip":n>=.78?"content":null,n>.3&&n<.74&&Y.beat(.13)&&s1()},end:()=>{Sn("star",5),Ce.ahh()}},flip:{dur:1.7,pose:(n,e)=>{let t=n<.16?ui(n/.16):n<.24?1-ui((n-.16)/.08):0;ht(e,{lex:-1.25+.35*t,lx:-.2+.15*t},1);let i=an((n-.22)/.6,0,1);Y.item={x:-.35*Math.sin(i*Math.PI),y:Math.sin(i*Math.PI)*.72,rx:i*Math.PI*8},R.lookTarget.set(-.4,.2+Math.sin(i*Math.PI)*.8),R.lastPointer=R.t,Y.face=i>0&&i<1?"surprised":n>=.82?"squint":null,Y.once("toss",n>.22)&&Ce.coin(),Y.once("catch",n>.82)&&(Ce.coin(),R.bounceV+=.6)}},tug:{dur:1.9,pose:(n,e)=>{let t=Math.sin(n*Math.PI*3)*Pt(n,.1,.25);ht(e,{lex:-1.25+.4*t,lx:-.2+.2*t},1),R.lookTarget.set(-.6,.9),R.lastPointer=R.t,Y.face="sunny"}},wrist:{dur:2.6,pose:(n,e)=>{let t=Pt(n,.22,.22);if(ht(e,{rz:.32,rx:-1.25,rez:-.9,rex:-.55,headX:.22,headZ:-.05},t),Y.headY=.36*t,t>.5&&(R.lookTarget.set(.75,-.7),R.lastPointer=R.t),Y.face=n>.25&&n<.8?$.wear.watch==="fitband"?"calm":"big":null,Y.once("read",n>.35))if($.wear.watch==="fitband"){let i=new x;Ft.wrist.getWorldPosition(i),At("heart",i.add(new x(0,.1,.1)),{v:new x(0,.5,0),size:.12,life:1.2}),wp(`${68+Math.floor(Math.random()*14)} bpm`),Ce.beat()}else R.flash=.6,Ce.bleep()}},stretch:{dur:2.8,pose:(n,e)=>{let t=Pt(n,.3,.3),i=!!$._held;ht(e,i?{rz:2.2,rx:0,rez:.25,rex:0,headX:-.18,lean:0}:{lz:-2.2,lx:0,lez:-.25,lex:0,rz:2.2,rx:0,rez:.25,rex:0,headX:-.18},t),Y.face=n>.2&&n<.75?"yawn":null,Y.once("yawn",n>.2)&&Ce.yawn()}},dance:{dur:4.4,pose:(n,e,t)=>{let i=Pt(n,.1,.12),s=Math.sin(t*9),r=!$._held;ht(e,{rz:1.6+s*.5,rx:0,rez:.7-s*.5,rex:0,headZ:s*.12,lean:s*.05},i),r&&ht(e,{lz:-1.6+s*.5,lx:0,lez:-.7-s*.5,lex:0},i),Y.bob=Math.abs(s)*.06*i,Y.sway=Math.sin(t*4.5)*.35*i,Y.face="sunny",Y.beat(.42)&&(dt.getWorldPosition(nt),At("note",nt.clone().add(new x(Me(-.6,.6),.4,.3)),{v:new x(Me(-.2,.2),.6,0),size:.16,life:1.4,wob:.6,color:11006928}),Ce.note())}},admire:{dur:2.2,pose:(n,e)=>{let t=Pt(n,.35,.2);$._held||ht(e,{lz:-.95,lx:0,lez:1.25,lex:.15},t),ht(e,{rz:.95,rx:0,rez:-1.25,rex:.15,headX:-.08},t),Y.face="squint"}},pet:{dur:1.4,pose:(n,e,t)=>{let i=Pt(n,.15,.3),s=$._held?-1:1;ht(e,{headZ:s*(.14+Math.sin(t*11)*.04),headX:.12},i),Y.face="content",Y.beat(.32)&&(dt.getWorldPosition(nt),At("heart",nt.clone().add(new x(Me(-.4,.4),.55,.3)),{v:new x(0,.6,.1),size:.12,life:1.1,wob:.4}))}},scroll:{dur:3.4,pose:(n,e)=>{let t=Pt(n,.2,.2);ht(e,{lz:-.12,lx:-1.15,lez:.6,lex:-.85,headX:.3,headZ:.04},t),Y.headY=-.3*t,Y.item={ry:Math.PI*t,rx:-.35*t,rz:.25*t},R.lookTarget.set(-.4,-.7),R.lastPointer=R.t,Y.face=n>.2&&n<.62?"big":n>=.62&&n<.85?"squint":null;let i=Ot.get("phone");i&&i.userData.drawScreen&&Y.beat(.08)&&i.userData.drawScreen(Y.t*40),Y.once("giggle",n>.62)&&Ce.giggle()}},selfie:{dur:4.6,pose:(n,e,t)=>{let i=Pt(n,.14,.16),s=ui((n-.6)/.12);ht(e,{lz:-.6,lx:-2.39,lez:.08,lex:-.08,headX:-.1,headZ:-.1,rz:1.2,rx:-.3,rez:1.6,rex:-.25},i*(1-s)),ht(e,{lz:-.3,lx:-1.3,lez:.35,lex:-.5,headX:.04,headZ:-.08},i*s),Y.headY=-.32*i*(1-s),Y.item={rx:-.3*i*(1-s),ry:(-2*(1-s)+Math.PI*s)*i},Y.rightUpright=i*(1-s),jn(Ft,n>.1&&n<.6?"peace":"open");let r=Ot.get("phone");r&&r.userData.selfie&&Y.beat(.06)&&r.userData.selfie(n<.5?"view":n<.56?"flash":"photo",t),Y.face=n<.16?null:n<.48?"big":n<.6?"wink":n<.9?"heart":null,Y.once("shutter",n>.5)&&n1(),Y.once("photo",n>.535)&&i1(),Y.once("giggle",n>.72)&&Ce.giggle()},end:()=>{let n=Ot.get("phone");n&&(n.userData.took=!1,n.userData.drawScreen&&n.userData.drawScreen(0))}},munch:{dur:4.4,pose:(n,e)=>{let t=Pt(n,.14,.18),i=n<.64,s=ui((n-.66)/.1)*t;ht(e,{rz:.2,rx:-1.72,rez:-.5,rex:-.62,headX:.24,headZ:-.08},t*(i?1:0)),ht(e,{rz:.42,rx:Gd(),rez:-.7,rex:-.35,headX:.04},s),i&&(e.rex+=Math.sin(Y.t*20)*.04*t),Y.rightUpright=i?t:0,Y.once("grab",n>.05)&&(jn(Ft,"pinch",.09,{dy:.035}),Ts.scale.setScalar(1),Ts.visible=!0);let r=Math.floor(Y.t/.42);if(n>.24&&i&&Y.once("bite"+r,!0)){Ce.chomp(),Ts.scale.multiplyScalar(.85),Ts.getWorldPosition(nt);for(let o=0;o<3;o++)At("glow",nt.clone(),{v:new x(Me(-.3,.3),Me(0,.3),Me(.1,.4)),g:1.6,size:.025,life:.7,color:16096779})}Y.once("gone",n>.64)&&(Ts.visible=!1,jn(Ft,"open")),Y.once("burp",n>.84)&&(Ce.burp(),R.puff=1,dt.getWorldPosition(nt),At("glow",nt.clone().add(new x(0,-.1,.6)),{v:new x(0,.3,.2),size:.16,grow:1.6,life:1,color:14870768})),Y.face=n<.2?"big":i?"kawaii":"stuffed"},cleanup:()=>{Ts.visible&&(Ts.visible=!1,jn(Ft,"open"))}},flex:{dur:2.4,pose:(n,e)=>{let t=Pt(n,.2,.25);ht(e,Wd({lz:-1.3,lx:-.25,lez:-1.75,lex:-.2,rz:1.3,rx:-.25,rez:1.75,rex:-.2,headX:-.06}),t),Y.rightUpright=t,Y.face=n>.18&&n<.86?"smirk":null,Y.once("pow",n>.32)&&(Ce.up(),Sn("star",8),R.bounceV+=.6)}},gym:{dur:7,pose:(n,e)=>{let t=Pt(n,.08,.12),i=n<.8?1:0,s=ui((n-.8)/.06)*t,r=Math.sin(Y.t*4.4),o=Math.max(0,r)*i,a=Math.max(0,-r)*i;ht(e,{lz:-.46,lx:-.12-.5*o,lez:.14,lex:-.2-1.75*o,rz:.46,rx:-.12-.5*a,rez:-.14,rex:-.2-1.75*a,headX:.06,headZ:(a-o)*.05},t*(1-s)),ht(e,{lz:-1.3,lx:-.25,lez:-1.75,lex:-.2,rz:1.3,rx:-.25,rez:1.75,rex:-.2,headX:-.06},s),Y.rightUpright=t,Y.bob=-.015*(o+a)*t,Y.once("kit",n>.03)&&Zd(!0);let l=Math.floor(Y.t*4.4/Math.PI);i&&n>.08&&Y.once("rep"+l,!0)&&(Ce.lift(),l%2&&l>2&&t1()),Y.face=n<.3?"calm":n<.8?"squint":"smirk",Y.once("pow",n>.84)&&(Ce.up(),Sn("star",10),R.bounceV+=.7)},cleanup:()=>{Wh[0].visible&&Zd(!1)}},belly:{dur:2.6,pose:(n,e,t)=>{let i=Pt(n,.2,.25),s=!!$._held,r=Gd();ht(e,{rz:.42,rx:r,rez:-.7+Math.sin(t*9)*.1,rex:-.35,headX:.12},i),s||ht(e,{lz:-.42,lx:r,lez:.7-Math.sin(t*9)*.1,lex:-.35},i),Y.face=n>.15&&n<.85?"stuffed":null,Y.once("burp",n>.6)&&Math.random()<.6&&Ce.burp()}},stomp:{dur:1.8,pose:(n,e,t)=>{let i=Pt(n,.1,.25);ht(e,Wd({lz:-.66,lx:.08,lez:.32,lex:-.12,rz:.66,rx:.08,rez:-.32,rex:-.12,headX:.12,headZ:Math.sin(t*14)*.05}),i),Y.face="angry",Y.once("hop",n>.12)&&(R.bounceV+=1.2),Y.once("thud",n>.42)&&(Ce.thud(),Ce.grr(),dt.getWorldPosition(nt),[-1,1].forEach(s=>{for(let r=0;r<3;r++)At("glow",nt.clone().add(new x(s*.62,.3,0)),{v:new x(s*Me(.2,.5),Me(.4,.8),0),size:.13,grow:1.5,life:1,color:14870768})}))}},buzz:{dur:1.8,pose:(n,e,t)=>{let i=Pt(n,.1,.2);ht(e,{headZ:Math.sin(t*38)*.06,headX:-.04},i),on.position.x+=Math.sin(t*70)*.012*i,R.lookTarget.set(Math.sin(t*9)*.8,.1),R.lastPointer=R.t,Y.face="buzzed",Y.once("zip",n>.1)&&Ke(880,.25,{type:"square",vol:.025,slide:1.6})}},swat:{dur:1.6,pose:(n,e)=>{let t=Pt(n,.15,.3),i=Math.sin(an(n/.5,0,1)*Math.PI);if(ht(e,{rz:1.5+i*.4,rx:-.3,rez:.5+i*.8,rex:0,headZ:-.06},t),Y.face=n<.4?"worried":"squint",Y.once("hit",n>.3)){let s=Ap.find(r=>r.s.visible);s&&(s.pop=1.4,Ce.ding(),At("spark",s.s.position.clone(),{size:.12,life:.4,add:!0}))}}},lick:{dur:3,pose:(n,e,t)=>{let i=Pt(n,.22,.22);ht(e,{lz:-.14,lx:-1.56,lez:.44,lex:-.52,headX:.16,headZ:.06},i),Y.headY=-.4*i,Y.item={rz:-.3*i},Y.face=n>.24&&n<.8?"tongue":n>=.8?"content":null;let s=Ot.get("icecream");s&&s.userData.scoops.forEach((r,o)=>{r.scale.x=r.scale.z=1+Math.max(0,Math.sin(t*9+o))*.06*i}),n>.3&&n<.76&&Y.beat(.35)&&Ce.slurp()}},shake:{dur:2,pose:(n,e,t)=>{let i=Pt(n,.15,.25),s=Math.sin(t*28)*i;if(ht(e,{lez:.08+.25*s,lex:-1.1+.12*s,lx:-.35,headZ:-.12*i},1),Y.item={rz:.3*s},R.lookTarget.set(-.5,-.3),R.lastPointer=R.t,Y.face=n>.15&&n<.7?"big":n>=.7?"money":null,n>.15&&n<.7&&Y.beat(.11)&&Ce.coin(),Y.once("pop",n>.72)){let r=Ot.get("piggy");r&&(r.getWorldPosition(nt),Ll(nt.clone().add(new x(0,.1,0)),1,.5))}}},read:{dur:3.4,pose:(n,e)=>{let t=Pt(n,.2,.2);ht(e,{lz:-.2,lx:-1.2,lez:.5,lex:-.7,headX:.25},t),Y.headY=-.25*t,Y.item={rx:-.25*t};let i=Ot.get("receipt");i&&(i.userData.strip.scale.y=1+.6*ui((n-.1)/.4)*t),R.lookTarget.set(-.35+Math.sin(n*30)*.12,-.7+n*.3),R.lastPointer=R.t,Y.face=n>.2&&n<.55?"big":n>=.55&&n<.72?"surprised":n>=.72?"content":null}},sit:{dur:7,pose:(n,e,t)=>{let i=Pt(n,.14,.14);Y.bob=-.17*i,Y.legX=-1.35*i,ht(e,{lez:.3,lex:-.2,rez:-.3,rex:-.2},$._held?0:i),ht(e,{lz:$._held?e.lz:-.62,rz:.62,lean:Math.sin(t*.9)*.03,headX:.04+Math.sin(t*.5)*.04},i),Y.face=n>.2&&n<.85?"calm":null,Y.once("plop",n>.13)&&(Ce.step(),R.bounceV+=.3)}},nod:{dur:3.4,pose:(n,e)=>{let t=ui(n/.7)*(n<.72?1:0),i=n>=.72?Pt((n-.72)/.28,.1,.5):0,s=!!$._held;ht(e,{headX:(s?.34:.45)*t-.12*i,headZ:.12*t,lean:.04*t},1),s&&ht(e,{lz:-.66,lx:.08,lez:.1,lex:-.55},t),Y.face=n<.72?"sleepy":"surprised",Y.once("jolt",n>.72)&&(R.bounceV+=1,Ce.bleep()),n<.7&&Y.beat(1.1)&&(dt.getWorldPosition(nt),At("z",nt.clone().add(new x(.55,.45,.1)),{v:new x(.12,.35,0),size:.16,life:1.8,grow:.4,wob:.3}))}},hello:{dur:1.8,pose:(n,e,t)=>{let i=Pt(n,.15,.25);ht(e,{rz:1.4,rx:0,rez:1.25+Math.sin(t*16)*.35,rex:0,headZ:-.08},i),Y.face="sunny",Y.once("hop",n>.1)&&(R.bounceV+=1.3,Ce.boop())}},walk:{dur:6,pose:(n,e,t)=>{let i=Pt(n,.1,.14),s=Math.sin(n*Math.PI*2)*.5,r=Math.cos(n*Math.PI*2);Y.walkX=s*i,Y.facing=Math.atan2(r,.35)*.9*i*(r===0?0:1),Y.step=t*10,Y.stepAmp=.42*i,ht(e,{lz:-.38+Math.sin(t*10)*.25,rz:.38+Math.sin(t*10)*.25},$._held?0:i),$._held||ht(e,{lx:Math.sin(t*10)*.45},i),ht(e,{rx:-Math.sin(t*10)*.45},i),Y.beat(.31)&&Ce.step()}}};$.body={round:0,jitter:0,bags:0,pings:0,party:0,buff:0};var Nt={round:0,jitter:0,party:0,buff:0};function Gh(n,e){if(!n||typeof n!="object")return;let t=(i,s=1)=>typeof i=="number"&&Number.isFinite(i)?an(i,0,s):0;$.body={round:t(n.round),jitter:t(n.jitter),bags:Math.round(t(n.bags,3)),pings:Math.round(t(n.pings,5)),party:t(n.party),buff:t(n.buff)},e&&Object.assign(Nt,{round:$.body.round,jitter:$.body.jitter,party:$.body.party,buff:$.body.buff})}var Zx=ue(_t),Jx=[[.62,.58,-.45],[-.6,.66,.4],[.94,-.14,-.9]],$x=Jx.map(([n,e,t],i)=>{let s=ue(Zx,n,0,e);s.rotation.y=t;let r=["#f472b6","#fbbf24","#60a5fa"][i],o=ie(r,{roughness:.85,clearcoat:0}),a=z(new lt(.22,.26,.11,2,.012),o,s,"item");a.position.y=.13;let l=z(new lt(.225,.03,.115,2,.008),ie(Dl(r,"#000000",.18),{roughness:.8}),s,"item");return l.position.y=.25,z(new Wt(.055,.008,6,20,Math.PI),ie("#f8fafc",{roughness:.9}),s,"item").position.set(0,.26,0),br(s,.1,{bg:"#ffffff",fg:r,dot:"#22c55e",size:.78}).position.set(0,.13,.0565),s.scale.setScalar(.001),s.visible=!1,s}),Kx=ut(128,128,(n,e)=>{n.fillStyle="#ef4444",n.beginPath(),n.arc(e/2,e/2,e*.42,0,7),n.fill(),n.fillStyle="#ffffff",n.beginPath(),n.moveTo(e*.32,e*.62),n.quadraticCurveTo(e*.32,e*.3,e/2,e*.3),n.quadraticCurveTo(e*.68,e*.3,e*.68,e*.62),n.lineTo(e*.74,e*.68),n.lineTo(e*.26,e*.68),n.closePath(),n.fill(),n.beginPath(),n.arc(e/2,e*.74,e*.06,0,7),n.fill()}),Ap=Array.from({length:5},(n,e)=>{let t=new gs(new ms({map:Kx,transparent:!0,depthWrite:!1}));return t.userData.noHit=!0,t.scale.setScalar(.001),t.visible=!1,_t.add(t),{s:t,pop:0,k:0,ph:e*1.7}});function jx(){let n=ue(null),e=ie("#334155",{roughness:.35,metalness:.6});return z(new Je(.018,.018,.17,12),Ne.silver,n,"item"),[-1,1].forEach(t=>{let i=z(new Je(.062,.062,.04,24),e,n,"item");i.position.y=t*.085}),n.visible=!1,n}var Wh=[ln,Ft].map(n=>{let e=jx();return n.holdFix.add(e),e}),pl=(()=>{let n=ue(null);return n.visible=!1,n})();mp.add(pl);var Xd="";function qd(n){let e=au(Vn());if(n&&Xd!==e.key){pl.clear();let i=Ji(e,{yb:()=>e.screenTop+.02,yt:()=>e.screenTop+.1,off:.03,m:4}),s=z(i.geo,ie("#ef4444",{roughness:.9,clearcoat:0,side:mt}),pl,"item");s.position.y=-e.half[1],Xd=e.key}let t=$.wear.hat;pl.visible=n&&!(t&&($h.has(t)||t==="crown"||t==="flowercrown"))}var Ts=(()=>{let n=ue(null),e=ie("#f59e0b",{roughness:.55}),t=z(new Je(.068,.062,.03,24),e,n,"item");t.position.y=-.04;let i=z(new Je(.072,.072,.026,24),ie("#78350f",{roughness:.8}),n,"item");i.position.y=-.013;let s=z(new zn(.11,.006,.11),ie("#facc15",{roughness:.5}),n,"item");s.position.y=.003,s.rotation.y=.4;let r=z(new Je(.076,.07,.008,18),ie("#22c55e",{roughness:.6}),n,"item");r.position.y=.011;let o=_p(.07,.05,.07,e,n);o.position.y=.015;for(let a=0;a<7;a++){let l=a/7*Math.PI*2,c=z(new at(.005,6,4),ie("#fef3c7"),n,"item");c.position.set(Math.cos(l)*.035,.055,Math.sin(l)*.035),c.scale.set(1.6,.6,1)}return n.visible=!1,Ft.holdFix.add(n),n})();function Qx(n,e){let t=$.life,i=t!=="dead",s=Vn(),r=s==="baby",o=$.body;Nt.round=wt(Nt.round,i?o.round:o.round*.6,1.4,n),Nt.jitter=wt(Nt.jitter,i&&t==="ok"?o.jitter:0,2,n),Nt.party=wt(Nt.party,i&&t==="ok"?o.party:0,2,n),Nt.buff=wt(Nt.buff,o.buff,1.4,n);let a=Nt.round,l=R.puff||0,c=1+an(-R.bounceV*.012,-.03,.05)*a,h=(1+.5*a+.06*l)*c,f=1+.62*a+.1*l;r||hn.scale.set(h,hn.scale.y*(1+.07*a),f);let u=Xt.visible?Xt.scale.x:1,d=(.45+.205*a+.025*l)*u+.05*Nt.buff;ln.g.position.x=-d,Ft.g.position.x=d,lp.forEach((m,p)=>{m.position.x=(p?1:-1)*(.14+.08*a)});let g=1+.6*Nt.buff;[ln,Ft].forEach(m=>{let p=$._armK||{k:1,k2:1};m.upper.scale.set(p.k*g,1,p.k*g),m.fore.scale.set(p.k2*(1+.32*Nt.buff),1,p.k2*(1+.32*Nt.buff))});let y=Nt.jitter;if(y>.01&&(on.position.x+=Math.sin(e*57)*.008*y,hi.rotation.z+=Math.sin(e*43)*.022*y,i&&e>(R.nextZap||0)&&(R.nextZap=e+Me(1.2,2.6)/Math.max(.3,y),At("spark",nt.clone().add(new x(Me(-.5,.5),.75*R.scale,Me(0,.3))),{v:new x(Me(-.4,.4),.5,0),size:.09,life:.4,add:!0}))),$x.forEach((m,p)=>{let M=i&&p<o.bags,_=wt(m.scale.x,M?1:.001,6,n);m.scale.setScalar(_),m.visible=_>.01}),dt.getWorldPosition(nt),Ap.forEach((m,p)=>{let M=i&&p<o.pings;if(m.k=wt(m.k,M?1:0,5,n),m.s.visible=m.k>.02,!m.s.visible)return;let _=Math.max(1,o.pings),S=e*.55+p/_*Math.PI*2;M&&Math.random()<n*.12&&(m.pop=1,p===0&&Ce.ding()),m.pop=Math.max(0,m.pop-n*3),m.s.position.set(nt.x+Math.cos(S)*.98*R.scale,nt.y+(.38+Math.sin(e*2.2+m.ph)*.06)*R.scale,nt.z+Math.sin(S)*.62*R.scale+.05),m.s.scale.setScalar((.22+m.pop*.09+Math.sin(e*9+m.ph)*.006)*m.k*R.scale)}),Nt.party>.3&&i&&e>(R.nextConfetti||0)){R.nextConfetti=e+Me(4,7);for(let m=0;m<10;m++)At("glow",nt.clone().add(new x(Me(-.6,.6),.9,Me(0,.4))),{v:new x(Me(-.3,.3),Me(-.2,.3),Me(-.1,.2)),g:.8,size:.05,life:1.6,add:!0,color:new ye().setHSL(Math.random(),.9,.6).getHex()})}if($.mood==="angry"&&i&&t==="ok"&&e>(R.nextSteam2||0)){R.nextSteam2=e+.45;let m=Math.random()<.5?-1:1;At("glow",nt.clone().add(new x(m*.62*R.scale,.3*R.scale,0)),{v:new x(m*.25,.5,0),size:.12,grow:1.4,life:.9,color:14870768,wob:.2})}R.puff=Math.max(0,l-n*.6)}var Xh={sip:"drink",flip:"coin",tug:"balloon",scroll:"phone",selfie:"phone",lick:"icecream",shake:"piggy",read:"receipt"};function _n(n,e){let t=Ul[n];return!t||Xh[n]&&!($._held&&di[$._held]&&di[$._held].kind===Xh[n])||Y.name&&!e?!1:(Y.name&&Rp(!0),Object.assign(Y,{name:n,t:0,dur:t.dur,face:null,headY:null,item:null,rightUpright:0,bob:0,sway:0,walkX:0,facing:0,step:0,stepAmp:0,legX:0,fired:{},lastBeat:-1}),!0)}function Rp(n){let e=Ul[Y.name];e&&e.end&&!n&&e.end(),e&&e.cleanup&&e.cleanup(),Object.assign(Y,{name:null,face:null,headY:null,item:null,rightUpright:0,bob:0,sway:0,walkX:0,facing:0,stepAmp:0,legX:0}),jn(Ft,"open")}Y.once=(n,e)=>!e||Y.fired[n]?!1:(Y.fired[n]=!0,!0);Y.beat=n=>{let e=Math.floor(Y.t/n);return e===Y.lastBeat?!1:(Y.lastBeat=e,!0)};function e1(n,e){Y.name&&Ul[Y.name].pose(an(Y.t/Y.dur,0,1),n,e)}function Yd(){let n=new Date().getHours(),t=n>=22||n<6?["nod","nod","stretch","sit"]:["stretch","walk","dance","sit"],i=$._held&&di[$._held]?di[$._held].kind:null;i&&t.push(...Array(3).fill({drink:"sip",coin:"flip",balloon:"tug",phone:"scroll",icecream:"lick",piggy:"shake",receipt:"read"}[i]).filter(Boolean)),i==="phone"&&t.push("selfie","selfie"),$.wear.watch&&t.push("wrist","wrist");let s=$.body||{};return s.round>.3&&t.push("belly","belly","munch"),s.party>.3&&t.push("dance","dance"),s.jitter>.3&&t.push("buzz","buzz"),s.pings>0&&t.push("swat"),s.buff>.3&&t.push("flex","flex"),t}function Zd(n){let e=$._held&&Ot.get($._held);n?(e&&(e.visible=!1),jn(ln,"fist"),jn(Ft,"fist"),Wh.forEach(t=>{t.visible=!0}),qd(!0)):(Wh.forEach(t=>{t.visible=!1}),qd(!1),Rr())}function t1(){dt.getWorldPosition(nt);let n=Math.random()<.5?-1:1;At("glow",nt.clone().add(new x(n*.5,.25,.35)),{v:new x(n*.2,.2,.1),g:2.2,size:.05,life:.8,add:!0,color:8246268})}var lu=new Ms(16777215,0,2.6,2);_t.add(lu);function n1(){let n=Ot.get("phone");if(!n)return;n.getWorldPosition(nt),lu.position.copy(nt),R.camFlash=1,Ce.shutter(),At("glow",nt.clone(),{size:.9,life:.28,add:!0,color:16777215});for(let t=0;t<6;t++)At("spark",nt.clone(),{v:new x(Me(-.6,.6),Me(-.3,.6),Me(0,.5)),size:.06,life:.45,add:!0,drag:3});let e=document.createElement("canvas");e.width=192,e.height=130,Do(e.getContext("2d"),192,130,{expr:"wink",col:Ar(),glow:.9,t:R.t}),Uo._photo=ut(220,260,(t,i,s)=>{t.fillStyle="#f8fafc",bn(t,0,0,i,s,10),t.fill();let r=t.createLinearGradient(0,14,0,196);r.addColorStop(0,"#38bdf8"),r.addColorStop(1,"#a78bfa"),t.fillStyle=r,t.fillRect(14,14,i-28,182),t.fillStyle="#e2e8f0",bn(t,40,44,i-80,120,40),t.fill(),t.drawImage(e,50,62,i-100,82),t.fillStyle="#0f172a",t.font="700 22px -apple-system, Arial",t.textAlign="center",t.fillText("me + my stash",i/2,232)})}function i1(){let n=Ot.get("phone");!n||!Uo._photo||(n.getWorldPosition(nt),At("_photo",nt.clone().add(new x(0,.1,.1)),{v:new x(.12,.42,.2),size:.34,aspect:220/260,life:2.2,drag:1.2,wob:.12}))}function s1(){let n=$._held&&Ot.get($._held);n&&(n.getWorldPosition(nt),At("glow",nt.clone().add(new x(Me(-.03,.03),.16,.02)),{v:new x(0,.25,0),size:.03,life:.6,add:!0,color:16777215}),Ce.slurp())}var xl=new Xa,Ml=new J,Er=null,En=null;Gn.addEventListener("pointerdown",n=>{Er={x:n.clientX,y:n.clientY,t:performance.now()},Ep(),Sp(n);let e=r1(n);En=e&&e.part==="head"&&$.life==="ok"?{x:n.clientX,y:n.clientY,dist:0}:null,En&&(It.enabled=!1)});Gn.addEventListener("pointermove",n=>{Sp(n),En&&(En.dist+=Math.hypot(n.clientX-En.x,n.clientY-En.y),En.x=n.clientX,En.y=n.clientY,En.dist>60&&(En.dist=0,Y.name!=="pet"?(_n("pet",!0),Ce.purr(),Pr("tap",{part:"pat"})):Y.t=Math.min(Y.t,.4)))});var Cp=n=>{Er&&!(En!=null&&En.dist)&&Math.hypot(n.clientX-Er.x,n.clientY-Er.y)<10&&performance.now()-Er.t<450&&o1(n),Er=null,En=null,It.enabled=!0};Gn.addEventListener("pointerup",Cp);Gn.addEventListener("pointercancel",Cp);function r1(n){let e=Gn.getBoundingClientRect();Ml.set((n.clientX-e.left)/e.width*2-1,-((n.clientY-e.top)/e.height)*2+1),xl.setFromCamera(Ml,qt);let t=xl.intersectObject(on,!0).filter(r=>!r.object.userData.noHit&&!r.object.isSprite&&!r.object.isLine&&Ps(r.object));if(!t.length)return null;let i=t[0].object,s=null;for(;i&&!s;)s=i.userData.part,i=i.parent;return{part:s||"body",point:t[0].point,object:t[0].object}}function Ps(n){for(;n;){if(!n.visible)return!1;n=n.parent}return!0}function o1(n){let e=Gn.getBoundingClientRect();Ml.set((n.clientX-e.left)/e.width*2-1,-((n.clientY-e.top)/e.height)*2+1),xl.setFromCamera(Ml,qt);let t=xl.intersectObject(on,!0).filter(r=>!r.object.userData.noHit&&!r.object.isSprite&&!r.object.isLine&&Ps(r.object));if(!t.length)return;let i=t[0].object,s=null;for(;i&&!s;)s=i.userData.part,i=i.parent;a1(s||"body",t[0].point)}function a1(n,e){let t=$.life;Pr("tap",{part:n});let i=R.t;if(R.taps=R.taps.filter(r=>i-r<2.2),R.taps.push(i),t==="dead"){R.plantWiggle=1,Ke(220,.4,{vol:.05,slide:.8});return}if(R.taps.length>=5&&t!=="critical"){R.taps=[],R.spin=1,R.dizzy=1.8,Ce.whoosh(),setTimeout(()=>Ce.giggle(),500);return}if(t==="critical"){Pp(10),Ce.zap(),R.bounceV+=.6;return}if(t==="glitch"){R.glitchJit=Me(-.2,.2),Ce.zap();return}if(t==="low"){R.squint=.6,Ce.snore();return}if(n==="antenna"){R.flash=1,Ce.bleep(),Sn("star",6);return}if(n==="slot"||n==="body"&&e.y<.9){let r=new x;iu.getWorldPosition(r),Ll(r,1,.6),At("plus",r.clone().add(new x(0,.15,.2)),{v:new x(0,.7,0),size:.24,aspect:2,life:1.1}),Ce.coin(),R.bounceV+=.9;return}if(n==="arm"){if($.wear.watch&&e.x>0&&_n("wrist",!0))return;R.wave=1.2,Ce.giggle();return}if(n==="item"){let r=$._held&&di[$._held]?di[$._held].kind:null,o={drink:"sip",coin:"flip",balloon:"tug",phone:"selfie",icecream:"lick",piggy:"shake",receipt:"read"}[r];if(r==="phone"&&(o=(R.phoneTaps=(R.phoneTaps||0)+1)%2?"selfie":"scroll"),o&&l1(e)&&_n(o,!0))return;R.bounceV+=.8,Ce.pick(),Sn("star",5);return}if(n==="plant"){R.bounceV+=.8,Ce.pick(),Sn("star",5);return}R.squint=1.1,R.bounceV+=1.5,Ce.boop();let s=new x;dt.getWorldPosition(s);for(let r=0;r<5;r++)At("heart",s.clone().add(new x(Me(-.5,.5),Me(.1,.5),.5)),{v:new x(Me(-.3,.3),Me(.7,1.2),.1),size:Me(.1,.17),life:Me(1,1.5),wob:.4})}function l1(n){let e=$._held&&Ot.get($._held);return e?(e.getWorldPosition(nt),nt.distanceTo(n)<.45):!1}function Pp(n){let e=new x;ou[1].getWorldPosition(e);for(let t=0;t<n;t++)At("spark",e.clone().add(new x(.06,.05,.05)),{v:new x(Me(.2,1.4),Me(.4,1.6),Me(-.4,.6)),g:4,size:Me(.04,.09),life:Me(.35,.7),add:!0})}var nt=new x,Jd=new xn,c1=new xn,bl=performance.now(),$d=!0,El=0;function cu(n){let e=Math.min(.05,(n-bl)/1e3);bl=n,R.t+=e,Ip(e),g1(e),It.update(),gl(),!Ss.checked&&R.t>1&&(Ss.frames++,Ss.time+=e,Ss.time>2.5&&(Ss.checked=!0,Ss.time/Ss.frames>.024&&(Dn=null,Ln=null,cn.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5)),hu()))),$d&&($d=!1,Pr("ready",{ms:Math.round(performance.now())})),El=R.paused?0:requestAnimationFrame(cu)}function Ip(n){let e=R.t,t=$.life,i=Vn(t);if(["squint","dizzy","spin","boot","charge","wave","flash","plantWiggle","surprise","idleFaceT"].forEach(D=>{R[D]>0&&(R[D]=Math.max(0,R[D]-n*(D==="spin"?1.25:D==="flash"?2.5:1)))}),R.crtOn&&(R.crt=Math.min(1,R.crt+n/.9),R.crt>=1&&(R.crtOn=!1,R.crt=0)),R.nextBlink-=n,R.nextBlink<=0&&(R.blinkT=.16,R.nextBlink=Me(2,5.2),Math.random()<.2&&(R.nextBlink=.25)),R.blinkT>0?(R.blinkT-=n,R.blink=Math.sin(an(1-R.blinkT/.16,0,1)*Math.PI)):R.blink=0,R.nextIdle-=n,R.nextIdle<=0){if(R.nextIdle=Me(8,15),t==="ok"&&$.mood==="angry"&&!al&&i!=="baby"&&!Y.name)_n(Math.random()<.6?"stomp":ol(Yd()));else if(t==="ok"&&$.mood==="happy"&&!al){let D=Math.random();i!=="baby"&&!Y.name&&D<.55?_n(ol(Yd())):D<.66?R.squint=.9:D<.8?(R.idleFace=ol(["calm","smirk","tongue","kawaii"].filter(b=>b!==$.face)),R.idleFaceT=1.4):D<.9&&i!=="baby"?R.wave=1.1:(R.surprise=.7,R.bounceV+=.7)}}e-R.lastPointer>3&&(R.nextWander-=n,R.nextWander<=0&&(R.lookTarget.set(Me(-.7,.7),Me(-.4,.5)),R.nextWander=Me(1.6,3.6)));let s=t!=="dead";R.look.x=wt(R.look.x,s?R.lookTarget.x:0,6,n),R.look.y=wt(R.look.y,s?R.lookTarget.y:0,6,n);let r=np[i];R.scaleV+=(r-R.scale)*120*n,R.scaleV*=Math.exp(-9*n),R.scale+=R.scaleV*n,R.bounceV+=-R.bounceY*160*n,R.bounceV*=Math.exp(-7*n),R.bounceY+=R.bounceV*n;let o=$.mood==="cheer"&&t!=="dead"&&!Cd()?Math.abs(Math.sin(e*4.5))*.12:0,a=$._hover&&t!=="dead"?.16+Math.sin(e*2.2)*.05:0;R.hoverY=wt(R.hoverY,a,3,n);let l=Math.sin(e*(t==="low"?1.2:2.1))*(al?.004:.012),c=1-an(R.bounceV*.02,-.06,.06);on.scale.set(R.scale/Math.sqrt(c),R.scale*c,R.scale/Math.sqrt(c)),on.position.y=Math.max(0,R.bounceY)+o+R.hoverY,on.rotation.y=(R.spin>0?(1-R.spin)*Math.PI*2:0)+(R.facing||0),hn.scale.y=1+l,hi.position.y=(i==="baby"?.1:.74)+l*.6,Y.name&&(Y.t+=n,(Y.t>=Y.dur||t!=="ok")&&Rp(t!=="ok"));let h=Tp(e),f=t==="dead"?2.5:9;qx.forEach(D=>{ci[D]=wt(ci[D],h[D],f,n)}),ln.g.rotation.set(ci.lx,0,ci.lz),ln.elbow.rotation.set(ci.lex,0,ci.lez),Ft.g.rotation.set(ci.rx,0,ci.rz),Ft.elbow.rotation.set(ci.rex,0,ci.rez),[ln,Ft].forEach(D=>{let b=D===ln?$._held&&i!=="baby"&&t!=="dead"?1:0:Y.rightUpright||0;D.upright=wt(D.upright,b,10,n),Jd.copy(D.g.quaternion).multiply(D.elbow.quaternion).invert(),D.handUp.quaternion.copy(c1).slerp(Jd,D.upright)}),Xt.visible&&(cl.normal.set(0,1,0),cl.constant=-yl,cl.applyMatrix4(hn.matrixWorld));let u=t==="ok"&&!Y.name?Math.sin(e*.7)*.018:0;R.lean=wt(R.lean,h.lean+u,t==="dead"?1.6:5,n),Qi.rotation.z=R.lean;let d=t==="dead"?1.6:7;hi.rotation.z=wt(hi.rotation.z,h.headZ,d,n),hi.rotation.x=wt(hi.rotation.x,h.headX+(s?-R.look.y*.12:0),d,n),dt.rotation.y=wt(dt.rotation.y,Y.headY!==null&&Y.headY!==void 0?Y.headY:s?R.look.x*.28:0,6,n),R.walkX=wt(R.walkX||0,Y.walkX||0,4,n),R.facing=wt(R.facing||0,Y.facing||0,5,n),on.position.x=R.walkX,on.position.y+=R.bob=wt(R.bob||0,Y.bob||0,6,n),R.legX=wt(R.legX||0,Y.legX||0,6,n),lp.forEach((D,b)=>{D.rotation.x=Math.sin((Y.step||0)+b*Math.PI)*(Y.stepAmp||0)+R.legX}),Qi.rotation.y=Y.sway||0,Qx(n,e);let g=$._held&&Ot.get($._held);if(g){let D=Y.item||{};g.position.set(D.x||0,(g.userData.baseY||0)+(D.y||0),D.z||0),g.rotation.set(D.rx||0,D.ry||0,D.rz||0)}{let D=hi.rotation.z+Qi.rotation.z,b=hi.rotation.x,v=on.position.y,L=R.antPrev?{z:D-R.antPrev.z,x:b-R.antPrev.x,y:v-R.antPrev.y}:{z:0,x:0,y:0};R.antPrev={z:D,x:b,y:v},R.antV=R.antV||{z:0,x:0},R.ant=R.ant||{z:0,x:0};let F=t==="dead"?-.9:Math.sin(e*3)*.03,X=0;R.antV.z+=-L.z*40+(F-R.ant.z)*120*n,R.antV.x+=-L.x*40-L.y*12+(X-R.ant.x)*120*n,R.antV.z*=Math.exp(-6*n),R.antV.x*=Math.exp(-6*n),R.ant.z=an(R.ant.z+R.antV.z*n,-1,1),R.ant.x=an(R.ant.x+R.antV.x*n,-.6,.6),wo.rotation.z=R.ant.z,wo.rotation.x=R.ant.x}su.position.x=ru.position.x=t==="glitch"&&Math.random()<.15?Me(-.01,.01):0;let y=t==="dead",m=y?h1.set(fo.shell):Hn.shell;Ne.shell.color.lerp(m,1-Math.exp(-4*n)),Ne.shade.color.lerp(y?u1.set(fo.shade):Hn.shade,1-Math.exp(-4*n)),Ne.sleeve.color.lerp(y&&!Xt.visible?f1.set(fo.shell):Hn.sleeve,1-Math.exp(-6*n)),Ne.fore.color.lerp(y&&!(Xt.visible&&Hn.longSleeve)?p1.set(fo.shell):Hn.fore,1-Math.exp(-6*n)),Ne.leg.color.lerp(y?d1.set(fo.shade):Hn.leg,1-Math.exp(-6*n));let p=Nh();Mr.set(p),R.camFlash>0&&(R.camFlash=Math.max(0,R.camFlash-n*4.5)),lu.intensity=(R.camFlash||0)*9,cn.toneMappingExposure=.86+(R.camFlash||0)*.55;let M=i==="grown"?2.6:1.6;t==="low"&&(M=.8),y&&(M=0),R.flash>0&&(M+=R.flash*6),t==="critical"&&(Math.random()<.08?R.flicker=Me(.15,1):R.flicker=wt(R.flicker,1,4,n),M*=R.flicker),Ne.led.emissive.copy(Mr),Ne.led.emissiveIntensity=M,Bh.emissive.copy(Mr),Bh.emissiveIntensity=y?0:M*.55,es.material.color.copy(Mr),es.material.opacity=(t==="low"?.4:.9)+R.flash*.6,es.scale.setScalar(.5+Math.sin(e*3)*.04+R.flash*.5),Cs.material.color.copy(Mr),Cs.material.opacity=y?0:.7,Cs.visible=!y,Ao.color.copy(Mr),Ao.intensity=y?0:(t==="low"?.35:.9)*(t==="critical"?R.flicker:1),Pl.emissiveIntensity=y?.6:t==="low"?.85:1.3;let _=Yx(e);_.chub=Math.round(Nt.round*10)/10;let S=[_.chub,_.expr,_.col,(_.glow||0).toFixed(2),Math.round((_.lx||0)*30),Math.round((_.ly||0)*30),Math.round((_.blink||0)*12),_.crt?_.crt.toFixed(3):0,_.progress?_.progress.toFixed(2):0,_.expr==="glitch"||_.expr==="dizzy"||_.expr==="buzzed"?_.t.toFixed(2):0,_.mask||"",_.fangs?1:0].join("|");S!==Vd&&(Vd=S,Do(Lx,nu,op,_),So.needsUpdate=!0);let P=y&&e-R.deadAt>1.4?1:0;R.plant=wt(R.plant,P,P?1.3:4,n),fi.visible=R.plant>.01,Ro.visible=fi.visible;let C=R.plant<1?1-Math.pow(1-R.plant,3):1;if(fi.scale.setScalar(Math.max(.001,C*(i==="baby"?.75:1))),fi.rotation.z=Math.sin(e*1.4)*.05+Math.sin(e*18)*.12*R.plantWiggle,Ro.scale.setScalar(Math.max(.001,C)),t==="low"&&e>R.nextZ&&(R.nextZ=e+1.3,dt.getWorldPosition(nt),At("z",nt.clone().add(new x(.55,.45,.1)),{v:new x(.12,.35,0),size:.18,life:2.2,grow:.4,wob:.3})),t==="critical"&&e>R.nextSpark&&(R.nextSpark=e+Me(.4,1.4),Pp(6),Math.random()<.4&&Ce.zap()),$.mood==="cheer"&&!Cd()&&t!=="dead"&&e>R.nextCheer&&(R.nextCheer=e+.9,dt.getWorldPosition(nt),Ll(nt.clone().add(new x(0,.6,0)),1,1.4)),$._held==="coffee"&&e>(R.nextSteam||0)){R.nextSteam=e+.5;let D=Ot.get("coffee");D&&Ps(D)&&(D.getWorldPosition(nt),At("glow",nt.clone().add(new x(Me(-.02,.02),.17,0)),{v:new x(Me(-.03,.03),.18,0),size:.07,life:1.8,grow:1.2,wob:.2,color:13358561}))}R.sparkle-=n,R.sparkle<=0&&(R.sparkle=.35,Ot.forEach(D=>{if(D.visible&&D.userData.sparkle&&Ps(D)){let b=new Si().setFromObject(D);b.isEmpty()||At("star",new x(Me(b.min.x,b.max.x),Me(b.min.y,b.max.y),b.max.z+.02),{size:Me(.05,.1),life:.5,add:!0})}}));let w=jh().id==="black"&&!y;zh.intensity=wt(zh.intensity,y?.6:.85,3,n),Mo.color.lerp(y?Kd.set("#94a3b8"):Kd.set("#7dd3fc"),1-Math.exp(-3*n)),Mo.intensity=wt(Mo.intensity,w?2.6:1.7,3,n),Ii.intensity=wt(Ii.intensity,y?1.7:2.3,3,n),rp.color.lerp(y?jd.set("#64748b"):jd.set(Nh()==="#000000"?"#34d399":Nh()),1-Math.exp(-3*n)),Qh.classList.toggle("dead",y),_t.background=y?Fh.dead:Fh.live,Al.scale.setScalar(R.scale*(1-Math.min(.5,on.position.y))),yp.forEach(D=>D.fn(e,n)),Gx(n),Xx(n)}var h1=new ye,u1=new ye,f1=new ye,d1=new ye,Kd=new ye,jd=new ye,p1=new ye,Mr=new ye,Po=5;function hu(){let n=Qh.getBoundingClientRect(),e=Math.max(1,n.width),t=Math.max(1,n.height);cn.setSize(e,t,!1),qt.aspect=e/t;let i=Math.tan(Za.degToRad(qt.fov/2)),s=1.9/i,r=1.25/(i*qt.aspect),o=Math.max(s,r),a=qt.position.clone().sub(It.target),l=a.length();a.setLength(l*(o/Po)),qt.position.copy(It.target).add(a),Po=o,It.minDistance=o*.5,It.maxDistance=o*1.7,qt.updateProjectionMatrix(),Dn&&(Dn.setPixelRatio(cn.getPixelRatio()),Dn.setSize(e,t)),Ln&&(Ln.setPixelRatio(cn.getPixelRatio()),Ln.setSize(e,t)),R.paused&&gl()}new ResizeObserver(hu).observe(Qh);var m1={hat:"head",glasses:"head",top:"body",neck:"body",bag:"body",hand:"body",watch:"body",back:"back"},yt={on:!1,t:0,fromT:new x,toT:new x,from:new $n,to:new $n};function Io(n){if(Lp=n||"all",Cr=0,al)return;Vn($.life)==="baby"&&n!=="all"&&(n="head");let t=new x,i=new $n().setFromVector3(qt.position.clone().sub(It.target)),s=1,r=Math.abs(i.theta)>1.1?.3*Math.sign(i.theta||1):i.theta,o=1.42;n==="head"?(dt.getWorldPosition(t),t.y+=.04,s=.64):n==="body"?(To.getWorldPosition(t),t.y+=.08,s=.56,o=1.4):n==="back"?(To.getWorldPosition(t),t.y+=.26,s=.86,r=2.45,o=1.32):(t.set(0,.9,0),r=.18,o=1.45),yt.fromT.copy(It.target),yt.toT.copy(t),yt.from.copy(i),yt.to.set(Po*s,o,r);let a=yt.to.theta-yt.from.theta;for(;a>Math.PI;)a-=Math.PI*2;for(;a<-Math.PI;)a+=Math.PI*2;yt.to.theta=yt.from.theta+a,yt.t=0,yt.on=!0}function g1(n){if(Cr&&R.t>Cr&&Io(Lp),!yt.on)return;yt.t=Math.min(1,yt.t+n/.9);let e=yt.t<.5?2*yt.t*yt.t:1-Math.pow(-2*yt.t+2,2)/2;It.target.lerpVectors(yt.fromT,yt.toT,e);let t=new $n(rn(yt.from.radius,yt.to.radius,e),rn(yt.from.phi,yt.to.phi,e),rn(yt.from.theta,yt.to.theta,e));qt.position.copy(It.target).add(new x().setFromSpherical(t)),yt.t>=1&&(yt.on=!1)}var Lp="all",Cr=0;Gn.addEventListener("pointerdown",()=>{yt.on=!1,Cr=0});Gn.addEventListener("pointerup",()=>{Cr=R.t+5});function Tr(n,e,t){let i=Math.abs(n.x)-(e[0]-t),s=Math.abs(n.y)-(e[1]-t),r=Math.abs(n.z)-(e[2]-t),o=Math.max(i,0),a=Math.max(s,0),l=Math.max(r,0);return Math.sqrt(o*o+a*a+l*l)+Math.min(Math.max(i,Math.max(s,r)),0)-t}var Oh=(n,e,t)=>Math.hypot(n.x,n.y-an(n.y,-t/2,t/2),n.z)-e;function y1(n=["hand"],e={}){_t.updateMatrixWorld(!0);let t=[];if(e.hand){let l=ln,c=h=>f=>(f.length()-1)*Math.min(h.x,h.y,h.z);t.push({name:"palm",m:l.palm,sdf:c(l.palm.scale)}),l.fingers.children.forEach((h,f)=>{let{radius:u,tube:d,arc:g}=h.geometry.parameters;t.push({name:"finger"+f,m:h,sdf:y=>{let m=Math.atan2(y.y,y.x);return m<0&&(m+=Math.PI*2),m<=g?Math.hypot(Math.hypot(y.x,y.y)-u,y.z)-d:Math.min(Math.hypot(y.x-u,y.y,y.z),Math.hypot(y.x-u*Math.cos(g),y.y-u*Math.sin(g),y.z))-d}})}),t.push({name:"thumb",m:l.thumb.children[0],sdf:h=>Oh(h,.024,.036)})}e.arms&&[ln,Ft].forEach((l,c)=>{t.push({name:"upper"+c,m:l.upper,sdf:h=>Oh(h,.074,.12)}),t.push({name:"fore"+c,m:l.fore,sdf:h=>Oh(h,.068,.1)})}),Vn()==="baby"?t.push({name:"head",m:dp,sdf:l=>Tr(l,[.56,.54,.49],.48)}):(t.push({name:"head",m:fp,sdf:l=>Tr(l,[.64,.54,.5],.4)}),t.push({name:"body",m:To,sdf:l=>Tr(l,[.4,.3,.31],.24)}),ou.forEach((l,c)=>{Ps(l)&&t.push({name:"pod"+c,m:l,sdf:h=>h.length()-.135})}));let s=[],r=new bt,o=new x,a={};for(let l of n){let c=$.wear[l],h=Mp(l,c);if(!c||!Ot.has(h))continue;let f=Ot.get(h);if(!Ps(f))continue;let u=null;f.traverse(d=>{if(!d.isMesh||!d.visible||!d.geometry||!d.geometry.attributes.position)return;let g=d.geometry.attributes.position;for(let y of t)if(!(d.userData.underHead&&y.name==="head")){r.copy(y.m.matrixWorld).invert();for(let m=0;m<g.count;m+=2){o.fromBufferAttribute(g,m).applyMatrix4(d.matrixWorld).applyMatrix4(r);let p=y.sdf(o);p<-(e.tol??.004)&&(!u||p<u.depth)&&(u={item:c,part:y.name,depth:+p.toFixed(3)}),e.gaps&&p<(a[y.name]??9)&&(a[y.name]=p)}}}),u&&s.push(u)}return e.gaps?{out:s,gaps:Object.fromEntries(Object.entries(a).map(([l,c])=>[l,+c.toFixed(3)]))}:s}function _1(n,e=1/30){for(let t=0;t<n;t+=e)R.t+=e,Ip(e)}function qh(n,e={}){if(!n||typeof n!="object")return;let t=JSON.stringify({c:$.colour,l:$.led,f:$.face,w:$.wear});if(ml.some(s=>s.id===n.colour)&&($.colour=n.colour),wr.some(s=>s.id===n.led)&&($.led=n.led),Zh.some(s=>s.id===n.face)&&($.face=n.face),n.wear&&typeof n.wear=="object"){let s={...Kh};for(let[r]of Sl){let o=n.wear[r];o&&(Jh[r]||[]).some(a=>a.id===o)&&(s[r]=o)}$.wear=s}let i=t!==JSON.stringify({c:$.colour,l:$.led,f:$.face,w:$.wear});if(Rr(),i&&!e.quiet){if(R.bounceV+=.8,Sn("star",6),Ce.pick(),e.slot&&setTimeout(()=>Io(m1[e.slot]||"all"),60),e.slot&&$.wear[e.slot]&&$.life==="ok"&&Vn()!=="baby"){let s=e.slot==="hand"&&di[$.wear.hand]?di[$.wear.hand].kind:null,r={drink:"sip",coin:"flip",balloon:"tug",phone:"selfie",icecream:"lick",piggy:"shake",receipt:"read"}[s];setTimeout(()=>_n(r||(e.slot==="watch"?"wrist":"admire"),!0),700)}$.wear.back==="jetpack"&&e.slot==="back"&&Ce.whoosh(),e.kind==="led"&&(R.flash=1),e.kind==="face"&&(R.squint=0,R.idleFaceT=0)}}var Qd={buy:()=>{Ce.coin(),setTimeout(()=>Ce.up(),120),Sn("star",18),R.bounceV+=1.4,R.spin=1,vl(3)},earn:n=>{Ce.coin(),vl(Math.min(6,Math.max(1,Math.round((n&&n.points||10)/10)))),n&&n.points&&wp("+"+n.points),R.bounceV+=1,R.squint=.8},cheer:()=>{let n=$.mood;$.mood="cheer",Ce.up(),Sn("star",12),setTimeout(()=>{$.mood==="cheer"&&($.mood=n==="cheer"?"happy":n)},2600)},wave:()=>{R.wave=1.4,Ce.giggle()},spin:()=>{R.spin=1,R.dizzy=1.4,Ce.whoosh(),setTimeout(()=>Ce.giggle(),500)},surprise:()=>{R.spin=1,Sn("star",14),Ce.up(),R.bounceV+=1.3},dance:()=>_n("dance",!0),cross:()=>_n("stomp",!0),munch:()=>_n("munch",!0),buzz:()=>_n("buzz",!0),flex:()=>_n("flex",!0),gym:()=>_n("gym",!0),bags:()=>{R.bounceV+=.6,Ce.thud()},act:n=>n&&_n(n.action,!0),shake:()=>{R.bounceV+=.5,Ke(300,.12,{type:"triangle",vol:.05,slide:.7})}};function Yh(n){if(!(!n||typeof n!="object"))switch(n.type){case"init":n.body&&Gh(n.body,!0),typeof n.sound=="boolean"&&(dl=n.sound),n.status&&Vh(n.status,!0),qh(n.look,{quiet:!0}),n.focus&&Io(n.focus);break;case"look":qh(n.look,n);break;case"status":Vh(n.status||{},!!n.quiet);break;case"body":Gh(n.body,!!n.quiet);break;case"focus":Io(n.kind||"all");break;case"fx":Qd[n.name]&&Qd[n.name](n);break;case"sound":dl=!!n.on,dl&&Ce.pick();break;case"pause":if(n.on)R.paused=!0,R.pausedAt=performance.now();else if(R.paused){R.paused=!1;let e=performance.now()-(R.pausedAt||0);bl=performance.now(),El||(El=requestAnimationFrame(cu)),e>8e3&&$.life==="ok"&&Vn()!=="baby"&&setTimeout(()=>_n("hello",!0),400)}break;case"touch":Ep();break;case"faceThumbs":{let e=(wr.find(r=>r.id===n.led)||wr[0]).hex,t={},i=document.createElement("canvas");i.width=192,i.height=130;let s=i.getContext("2d");for(let r of Zh)Do(s,i.width,i.height,{expr:r.id,col:e,glow:.9,t:1.3}),t[r.id]=i.toDataURL("image/png");Pr("faceThumbs",{led:n.led,thumbs:t});break}default:}}var Dp=n=>{let e=n&&n.data;if(typeof e=="string")try{e=JSON.parse(e)}catch{return}Yh(e)};window.addEventListener("message",Dp);document.addEventListener("message",Dp);window.StashScene={handle:Yh,catalogue:{SHELLS:ml,LEDS:wr,FACES:Zh,SLOTS:Sl,ITEMS:Jh,BABY_OK:tp,HIDES_ANTENNA:$h},drawFace:Do,ledHex:Ar,state:$,debug:{clipReport:y1,simulate:_1,setStatus:Vh,setLookFromHost:qh,focusOn:Io,built:Ot,act:Y,startAction:n=>_n(n,!0),render:()=>gl(),ACTIONS:Ul,GRIPS:di,NEEDS:Xh,setBody:Gh,bodyNow:Nt,armL:ln,armR:Ft,setGrip:jn,applyLook:Rr,poseTarget:Tp,bloom:n=>(n||(Dn=null,Ln=null),!!Dn),pause:n=>Yh({type:"pause",on:!!n}),cam:()=>({pos:qt.position.toArray().map(n=>+n.toFixed(2)),target:It.target.toArray().map(n=>+n.toFixed(2)),baseDist:Po,min:It.minDistance}),camAt:(n="all",e=1,t=.25,i=1.4)=>{let s={handL:ln.hand,handR:Ft.hand,head:dt,body:To,all:on}[n]||on;Cr=0,yt.on=!1,It.minDistance=.05,_t.updateMatrixWorld(!0);let r=new x;s.getWorldPosition(r),n==="all"&&r.set(0,.9,0),It.target.copy(r),qt.position.copy(r).add(new x().setFromSpherical(new $n(Po*e,i,t))),qt.lookAt(r),qt.updateMatrixWorld(),gl()}}};var v1=()=>{Rr(),hu(),El=requestAnimationFrame(n=>{bl=n,cu(n)})};v1();Pr("booted");})();
