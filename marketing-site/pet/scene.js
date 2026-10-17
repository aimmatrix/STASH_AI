/* GENERATED from stash-pet/scene.js (87b0766d375437d5). Do not edit. */
"use strict";(()=>{var tu="160",qs={LEFT:0,MIDDLE:1,RIGHT:2,ROTATE:0,DOLLY:1,PAN:2},Ys={ROTATE:0,PAN:1,DOLLY_PAN:2,DOLLY_ROTATE:3},K0=0,df=1,$0=2;var Yd=1,nu=2,Hi=3,Ti=0,jt=1,gt=2;var Ei=0,us=1,wi=2,pf=3,mf=4,j0=5,Ls=100,Q0=101,em=102,gf=103,yf=104,tm=200,nm=201,im=202,sm=203,uh=204,fh=205,rm=206,om=207,am=208,lm=209,cm=210,hm=211,um=212,fm=213,dm=214,pm=0,mm=1,gm=2,$a=3,ym=4,_m=5,vm=6,xm=7,Zd=0,bm=1,Mm=2,fs=0,iu=1,su=2,ru=3,Yo=4,Em=5,ou=6;var Jd=300,Ur=301,Nr=302,dh=303,ph=304,Pl=306,Lo=1e3,hi=1001,mh=1002,Pn=1003,_f=1004;var Cc=1005;var jn=1006,Sm=1007;var Do=1008;var ds=1009,Tm=1010,wm=1011,au=1012,Kd=1013,ls=1014,cs=1015,Vn=1016,$d=1017,jd=1018,Ns=1020,Am=1021,ui=1023,Rm=1024,Cm=1025,zs=1026,zr=1027,Pm=1028,Qd=1029,Im=1030,ep=1031,tp=1033,Pc=33776,Ic=33777,Lc=33778,Dc=33779,vf=35840,xf=35841,bf=35842,Mf=35843,np=36196,Ef=37492,Sf=37496,Tf=37808,wf=37809,Af=37810,Rf=37811,Cf=37812,Pf=37813,If=37814,Lf=37815,Df=37816,Uf=37817,Nf=37818,zf=37819,Of=37820,Ff=37821,Uc=36492,kf=36494,Bf=36495,Lm=36283,Hf=36284,Vf=36285,Gf=36286;var ja=2300,Qa=2301,Nc=2302,Wf=2400,Xf=2401,qf=2402;var ip=3e3,Os=3001,Dm=3200,Um=3201,sp=0,Nm=1,Dn="",Ht="srgb",Gi="srgb-linear",lu="display-p3",Il="display-p3-linear",el="linear",Pt="srgb",tl="rec709",nl="p3";var cr=7680;var Yf=519,zm=512,Om=513,Fm=514,rp=515,km=516,Bm=517,Hm=518,Vm=519,gh=35044;var Zf="300 es",yh=1035,Vi=2e3,il=2001,Ai=class{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});let i=this._listeners;i[e]===void 0&&(i[e]=[]),i[e].indexOf(t)===-1&&i[e].push(t)}hasEventListener(e,t){if(this._listeners===void 0)return!1;let i=this._listeners;return i[e]!==void 0&&i[e].indexOf(t)!==-1}removeEventListener(e,t){if(this._listeners===void 0)return;let s=this._listeners[e];if(s!==void 0){let r=s.indexOf(t);r!==-1&&s.splice(r,1)}}dispatchEvent(e){if(this._listeners===void 0)return;let i=this._listeners[e.type];if(i!==void 0){e.target=this;let s=i.slice(0);for(let r=0,o=s.length;r<o;r++)s[r].call(this,e);e.target=null}}},_n=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"],Jf=1234567,wo=Math.PI/180,Uo=180/Math.PI;function Si(){let n=Math.random()*4294967295|0,e=Math.random()*4294967295|0,t=Math.random()*4294967295|0,i=Math.random()*4294967295|0;return(_n[n&255]+_n[n>>8&255]+_n[n>>16&255]+_n[n>>24&255]+"-"+_n[e&255]+_n[e>>8&255]+"-"+_n[e>>16&15|64]+_n[e>>24&255]+"-"+_n[t&63|128]+_n[t>>8&255]+"-"+_n[t>>16&255]+_n[t>>24&255]+_n[i&255]+_n[i>>8&255]+_n[i>>16&255]+_n[i>>24&255]).toLowerCase()}function Yt(n,e,t){return Math.max(e,Math.min(t,n))}function cu(n,e){return(n%e+e)%e}function Gm(n,e,t,i,s){return i+(n-e)*(s-i)/(t-e)}function Wm(n,e,t){return n!==e?(t-n)/(e-n):0}function Ao(n,e,t){return(1-t)*n+t*e}function Xm(n,e,t,i){return Ao(n,e,1-Math.exp(-t*i))}function qm(n,e=1){return e-Math.abs(cu(n,e*2)-e)}function Ym(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*(3-2*n))}function Zm(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*n*(n*(n*6-15)+10))}function Jm(n,e){return n+Math.floor(Math.random()*(e-n+1))}function Km(n,e){return n+Math.random()*(e-n)}function $m(n){return n*(.5-Math.random())}function jm(n){n!==void 0&&(Jf=n);let e=Jf+=1831565813;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}function Qm(n){return n*wo}function eg(n){return n*Uo}function _h(n){return(n&n-1)===0&&n!==0}function tg(n){return Math.pow(2,Math.ceil(Math.log(n)/Math.LN2))}function sl(n){return Math.pow(2,Math.floor(Math.log(n)/Math.LN2))}function ng(n,e,t,i,s){let r=Math.cos,o=Math.sin,a=r(t/2),l=o(t/2),c=r((e+i)/2),h=o((e+i)/2),f=r((e-i)/2),u=o((e-i)/2),d=r((i-e)/2),g=o((i-e)/2);switch(s){case"XYX":n.set(a*h,l*f,l*u,a*c);break;case"YZY":n.set(l*u,a*h,l*f,a*c);break;case"ZXZ":n.set(l*f,l*u,a*h,a*c);break;case"XZX":n.set(a*h,l*g,l*d,a*c);break;case"YXY":n.set(l*d,a*h,l*g,a*c);break;case"ZYZ":n.set(l*g,l*d,a*h,a*c);break;default:console.warn("THREE.MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: "+s)}}function Mi(n,e){switch(e.constructor){case Float32Array:return n;case Uint32Array:return n/4294967295;case Uint16Array:return n/65535;case Uint8Array:return n/255;case Int32Array:return Math.max(n/2147483647,-1);case Int16Array:return Math.max(n/32767,-1);case Int8Array:return Math.max(n/127,-1);default:throw new Error("Invalid component type.")}}function At(n,e){switch(e.constructor){case Float32Array:return n;case Uint32Array:return Math.round(n*4294967295);case Uint16Array:return Math.round(n*65535);case Uint8Array:return Math.round(n*255);case Int32Array:return Math.round(n*2147483647);case Int16Array:return Math.round(n*32767);case Int8Array:return Math.round(n*127);default:throw new Error("Invalid component type.")}}var Ll={DEG2RAD:wo,RAD2DEG:Uo,generateUUID:Si,clamp:Yt,euclideanModulo:cu,mapLinear:Gm,inverseLerp:Wm,lerp:Ao,damp:Xm,pingpong:qm,smoothstep:Ym,smootherstep:Zm,randInt:Jm,randFloat:Km,randFloatSpread:$m,seededRandom:jm,degToRad:Qm,radToDeg:eg,isPowerOfTwo:_h,ceilPowerOfTwo:tg,floorPowerOfTwo:sl,setQuaternionFromProperEuler:ng,normalize:At,denormalize:Mi},j=class n{constructor(e=0,t=0){n.prototype.isVector2=!0,this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){let t=this.x,i=this.y,s=e.elements;return this.x=s[0]*t+s[3]*i+s[6],this.y=s[1]*t+s[4]*i+s[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(Yt(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y;return t*t+i*i}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){let i=Math.cos(t),s=Math.sin(t),r=this.x-e.x,o=this.y-e.y;return this.x=r*i-o*s+e.x,this.y=r*s+o*i+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}},ht=class n{constructor(e,t,i,s,r,o,a,l,c){n.prototype.isMatrix3=!0,this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,a,l,c)}set(e,t,i,s,r,o,a,l,c){let h=this.elements;return h[0]=e,h[1]=s,h[2]=a,h[3]=t,h[4]=r,h[5]=l,h[6]=i,h[7]=o,h[8]=c,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],this}extractBasis(e,t,i){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),i.setFromMatrix3Column(this,2),this}setFromMatrix4(e){let t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],a=i[3],l=i[6],c=i[1],h=i[4],f=i[7],u=i[2],d=i[5],g=i[8],y=s[0],p=s[3],m=s[6],b=s[1],_=s[4],E=s[7],U=s[2],L=s[5],w=s[8];return r[0]=o*y+a*b+l*U,r[3]=o*p+a*_+l*L,r[6]=o*m+a*E+l*w,r[1]=c*y+h*b+f*U,r[4]=c*p+h*_+f*L,r[7]=c*m+h*E+f*w,r[2]=u*y+d*b+g*U,r[5]=u*p+d*_+g*L,r[8]=u*m+d*E+g*w,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8];return t*o*h-t*a*c-i*r*h+i*a*l+s*r*c-s*o*l}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8],f=h*o-a*c,u=a*l-h*r,d=c*r-o*l,g=t*f+i*u+s*d;if(g===0)return this.set(0,0,0,0,0,0,0,0,0);let y=1/g;return e[0]=f*y,e[1]=(s*c-h*i)*y,e[2]=(a*i-s*o)*y,e[3]=u*y,e[4]=(h*t-s*l)*y,e[5]=(s*r-a*t)*y,e[6]=d*y,e[7]=(i*l-c*t)*y,e[8]=(o*t-i*r)*y,this}transpose(){let e,t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){let t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,i,s,r,o,a){let l=Math.cos(r),c=Math.sin(r);return this.set(i*l,i*c,-i*(l*o+c*a)+o+e,-s*c,s*l,-s*(-c*o+l*a)+a+t,0,0,1),this}scale(e,t){return this.premultiply(zc.makeScale(e,t)),this}rotate(e){return this.premultiply(zc.makeRotation(-e)),this}translate(e,t){return this.premultiply(zc.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,i,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<9;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<9;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e}clone(){return new this.constructor().fromArray(this.elements)}},zc=new ht;function op(n){for(let e=n.length-1;e>=0;--e)if(n[e]>=65535)return!0;return!1}function rl(n){return document.createElementNS("http://www.w3.org/1999/xhtml",n)}function ig(){let n=rl("canvas");return n.style.display="block",n}var Kf={};function Ro(n){n in Kf||(Kf[n]=!0,console.warn(n))}var $f=new ht().set(.8224621,.177538,0,.0331941,.9668058,0,.0170827,.0723974,.9105199),jf=new ht().set(1.2249401,-.2249404,0,-.0420569,1.0420571,0,-.0196376,-.0786361,1.0982735),ba={[Gi]:{transfer:el,primaries:tl,toReference:n=>n,fromReference:n=>n},[Ht]:{transfer:Pt,primaries:tl,toReference:n=>n.convertSRGBToLinear(),fromReference:n=>n.convertLinearToSRGB()},[Il]:{transfer:el,primaries:nl,toReference:n=>n.applyMatrix3(jf),fromReference:n=>n.applyMatrix3($f)},[lu]:{transfer:Pt,primaries:nl,toReference:n=>n.convertSRGBToLinear().applyMatrix3(jf),fromReference:n=>n.applyMatrix3($f).convertLinearToSRGB()}},sg=new Set([Gi,Il]),Et={enabled:!0,_workingColorSpace:Gi,get workingColorSpace(){return this._workingColorSpace},set workingColorSpace(n){if(!sg.has(n))throw new Error(`Unsupported working color space, "${n}".`);this._workingColorSpace=n},convert:function(n,e,t){if(this.enabled===!1||e===t||!e||!t)return n;let i=ba[e].toReference,s=ba[t].fromReference;return s(i(n))},fromWorkingColorSpace:function(n,e){return this.convert(n,this._workingColorSpace,e)},toWorkingColorSpace:function(n,e){return this.convert(n,e,this._workingColorSpace)},getPrimaries:function(n){return ba[n].primaries},getTransfer:function(n){return n===Dn?el:ba[n].transfer}};function Lr(n){return n<.04045?n*.0773993808:Math.pow(n*.9478672986+.0521327014,2.4)}function Oc(n){return n<.0031308?n*12.92:1.055*Math.pow(n,.41666)-.055}var hr,ol=class{static getDataURL(e){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>"u")return e.src;let t;if(e instanceof HTMLCanvasElement)t=e;else{hr===void 0&&(hr=rl("canvas")),hr.width=e.width,hr.height=e.height;let i=hr.getContext("2d");e instanceof ImageData?i.putImageData(e,0,0):i.drawImage(e,0,0,e.width,e.height),t=hr}return t.width>2048||t.height>2048?(console.warn("THREE.ImageUtils.getDataURL: Image converted to jpg for performance reasons",e),t.toDataURL("image/jpeg",.6)):t.toDataURL("image/png")}static sRGBToLinear(e){if(typeof HTMLImageElement<"u"&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&e instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&e instanceof ImageBitmap){let t=rl("canvas");t.width=e.width,t.height=e.height;let i=t.getContext("2d");i.drawImage(e,0,0,e.width,e.height);let s=i.getImageData(0,0,e.width,e.height),r=s.data;for(let o=0;o<r.length;o++)r[o]=Lr(r[o]/255)*255;return i.putImageData(s,0,0),t}else if(e.data){let t=e.data.slice(0);for(let i=0;i<t.length;i++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[i]=Math.floor(Lr(t[i]/255)*255):t[i]=Lr(t[i]);return{data:t,width:e.width,height:e.height}}else return console.warn("THREE.ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),e}},rg=0,al=class{constructor(e=null){this.isSource=!0,Object.defineProperty(this,"id",{value:rg++}),this.uuid=Si(),this.data=e,this.version=0}set needsUpdate(e){e===!0&&this.version++}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];let i={uuid:this.uuid,url:""},s=this.data;if(s!==null){let r;if(Array.isArray(s)){r=[];for(let o=0,a=s.length;o<a;o++)s[o].isDataTexture?r.push(Fc(s[o].image)):r.push(Fc(s[o]))}else r=Fc(s);i.url=r}return t||(e.images[this.uuid]=i),i}};function Fc(n){return typeof HTMLImageElement<"u"&&n instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&n instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&n instanceof ImageBitmap?ol.getDataURL(n):n.data?{data:Array.from(n.data),width:n.width,height:n.height,type:n.data.constructor.name}:(console.warn("THREE.Texture: Unable to serialize Texture."),{})}var og=0,Qn=class n extends Ai{constructor(e=n.DEFAULT_IMAGE,t=n.DEFAULT_MAPPING,i=hi,s=hi,r=jn,o=Do,a=ui,l=ds,c=n.DEFAULT_ANISOTROPY,h=Dn){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:og++}),this.uuid=Si(),this.name="",this.source=new al(e),this.mipmaps=[],this.mapping=t,this.channel=0,this.wrapS=i,this.wrapT=s,this.magFilter=r,this.minFilter=o,this.anisotropy=c,this.format=a,this.internalFormat=null,this.type=l,this.offset=new j(0,0),this.repeat=new j(1,1),this.center=new j(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new ht,this.generateMipmaps=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,typeof h=="string"?this.colorSpace=h:(Ro("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace=h===Os?Ht:Dn),this.userData={},this.version=0,this.onUpdate=null,this.isRenderTargetTexture=!1,this.needsPMREMUpdate=!1}get image(){return this.source.data}set image(e=null){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];let i={metadata:{version:4.6,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(i.userData=this.userData),t||(e.textures[this.uuid]=i),i}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(e){if(this.mapping!==Jd)return e;if(e.applyMatrix3(this.matrix),e.x<0||e.x>1)switch(this.wrapS){case Lo:e.x=e.x-Math.floor(e.x);break;case hi:e.x=e.x<0?0:1;break;case mh:Math.abs(Math.floor(e.x)%2)===1?e.x=Math.ceil(e.x)-e.x:e.x=e.x-Math.floor(e.x);break}if(e.y<0||e.y>1)switch(this.wrapT){case Lo:e.y=e.y-Math.floor(e.y);break;case hi:e.y=e.y<0?0:1;break;case mh:Math.abs(Math.floor(e.y)%2)===1?e.y=Math.ceil(e.y)-e.y:e.y=e.y-Math.floor(e.y);break}return this.flipY&&(e.y=1-e.y),e}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}get encoding(){return Ro("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace===Ht?Os:ip}set encoding(e){Ro("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace=e===Os?Ht:Dn}};Qn.DEFAULT_IMAGE=null;Qn.DEFAULT_MAPPING=Jd;Qn.DEFAULT_ANISOTROPY=1;var zt=class n{constructor(e=0,t=0,i=0,s=1){n.prototype.isVector4=!0,this.x=e,this.y=t,this.z=i,this.w=s}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,i,s){return this.x=e,this.y=t,this.z=i,this.w=s,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w!==void 0?e.w:1,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=this.w,o=e.elements;return this.x=o[0]*t+o[4]*i+o[8]*s+o[12]*r,this.y=o[1]*t+o[5]*i+o[9]*s+o[13]*r,this.z=o[2]*t+o[6]*i+o[10]*s+o[14]*r,this.w=o[3]*t+o[7]*i+o[11]*s+o[15]*r,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){this.w=2*Math.acos(e.w);let t=Math.sqrt(1-e.w*e.w);return t<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/t,this.y=e.y/t,this.z=e.z/t),this}setAxisAngleFromRotationMatrix(e){let t,i,s,r,l=e.elements,c=l[0],h=l[4],f=l[8],u=l[1],d=l[5],g=l[9],y=l[2],p=l[6],m=l[10];if(Math.abs(h-u)<.01&&Math.abs(f-y)<.01&&Math.abs(g-p)<.01){if(Math.abs(h+u)<.1&&Math.abs(f+y)<.1&&Math.abs(g+p)<.1&&Math.abs(c+d+m-3)<.1)return this.set(1,0,0,0),this;t=Math.PI;let _=(c+1)/2,E=(d+1)/2,U=(m+1)/2,L=(h+u)/4,w=(f+y)/4,D=(g+p)/4;return _>E&&_>U?_<.01?(i=0,s=.707106781,r=.707106781):(i=Math.sqrt(_),s=L/i,r=w/i):E>U?E<.01?(i=.707106781,s=0,r=.707106781):(s=Math.sqrt(E),i=L/s,r=D/s):U<.01?(i=.707106781,s=.707106781,r=0):(r=Math.sqrt(U),i=w/r,s=D/r),this.set(i,s,r,t),this}let b=Math.sqrt((p-g)*(p-g)+(f-y)*(f-y)+(u-h)*(u-h));return Math.abs(b)<.001&&(b=1),this.x=(p-g)/b,this.y=(f-y)/b,this.z=(u-h)/b,this.w=Math.acos((c+d+m-1)/2),this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this.z=Math.max(e.z,Math.min(t.z,this.z)),this.w=Math.max(e.w,Math.min(t.w,this.w)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this.z=Math.max(e,Math.min(t,this.z)),this.w=Math.max(e,Math.min(t,this.w)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this.w=e.w+(t.w-e.w)*i,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}},vh=class extends Ai{constructor(e=1,t=1,i={}){super(),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=1,this.scissor=new zt(0,0,e,t),this.scissorTest=!1,this.viewport=new zt(0,0,e,t);let s={width:e,height:t,depth:1};i.encoding!==void 0&&(Ro("THREE.WebGLRenderTarget: option.encoding has been replaced by option.colorSpace."),i.colorSpace=i.encoding===Os?Ht:Dn),i=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:jn,depthBuffer:!0,stencilBuffer:!1,depthTexture:null,samples:0},i),this.texture=new Qn(s,i.mapping,i.wrapS,i.wrapT,i.magFilter,i.minFilter,i.format,i.type,i.anisotropy,i.colorSpace),this.texture.isRenderTargetTexture=!0,this.texture.flipY=!1,this.texture.generateMipmaps=i.generateMipmaps,this.texture.internalFormat=i.internalFormat,this.depthBuffer=i.depthBuffer,this.stencilBuffer=i.stencilBuffer,this.depthTexture=i.depthTexture,this.samples=i.samples}setSize(e,t,i=1){(this.width!==e||this.height!==t||this.depth!==i)&&(this.width=e,this.height=t,this.depth=i,this.texture.image.width=e,this.texture.image.height=t,this.texture.image.depth=i,this.dispose()),this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.texture=e.texture.clone(),this.texture.isRenderTargetTexture=!0;let t=Object.assign({},e.texture.image);return this.texture.source=new al(t),this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,e.depthTexture!==null&&(this.depthTexture=e.depthTexture.clone()),this.samples=e.samples,this}dispose(){this.dispatchEvent({type:"dispose"})}},hn=class extends vh{constructor(e=1,t=1,i={}){super(e,t,i),this.isWebGLRenderTarget=!0}},ll=class extends Qn{constructor(e=null,t=1,i=1,s=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=Pn,this.minFilter=Pn,this.wrapR=hi,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var xh=class extends Qn{constructor(e=null,t=1,i=1,s=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=Pn,this.minFilter=Pn,this.wrapR=hi,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var un=class{constructor(e=0,t=0,i=0,s=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=i,this._w=s}static slerpFlat(e,t,i,s,r,o,a){let l=i[s+0],c=i[s+1],h=i[s+2],f=i[s+3],u=r[o+0],d=r[o+1],g=r[o+2],y=r[o+3];if(a===0){e[t+0]=l,e[t+1]=c,e[t+2]=h,e[t+3]=f;return}if(a===1){e[t+0]=u,e[t+1]=d,e[t+2]=g,e[t+3]=y;return}if(f!==y||l!==u||c!==d||h!==g){let p=1-a,m=l*u+c*d+h*g+f*y,b=m>=0?1:-1,_=1-m*m;if(_>Number.EPSILON){let U=Math.sqrt(_),L=Math.atan2(U,m*b);p=Math.sin(p*L)/U,a=Math.sin(a*L)/U}let E=a*b;if(l=l*p+u*E,c=c*p+d*E,h=h*p+g*E,f=f*p+y*E,p===1-a){let U=1/Math.sqrt(l*l+c*c+h*h+f*f);l*=U,c*=U,h*=U,f*=U}}e[t]=l,e[t+1]=c,e[t+2]=h,e[t+3]=f}static multiplyQuaternionsFlat(e,t,i,s,r,o){let a=i[s],l=i[s+1],c=i[s+2],h=i[s+3],f=r[o],u=r[o+1],d=r[o+2],g=r[o+3];return e[t]=a*g+h*f+l*d-c*u,e[t+1]=l*g+h*u+c*f-a*d,e[t+2]=c*g+h*d+a*u-l*f,e[t+3]=h*g-a*f-l*u-c*d,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,i,s){return this._x=e,this._y=t,this._z=i,this._w=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){let i=e._x,s=e._y,r=e._z,o=e._order,a=Math.cos,l=Math.sin,c=a(i/2),h=a(s/2),f=a(r/2),u=l(i/2),d=l(s/2),g=l(r/2);switch(o){case"XYZ":this._x=u*h*f+c*d*g,this._y=c*d*f-u*h*g,this._z=c*h*g+u*d*f,this._w=c*h*f-u*d*g;break;case"YXZ":this._x=u*h*f+c*d*g,this._y=c*d*f-u*h*g,this._z=c*h*g-u*d*f,this._w=c*h*f+u*d*g;break;case"ZXY":this._x=u*h*f-c*d*g,this._y=c*d*f+u*h*g,this._z=c*h*g+u*d*f,this._w=c*h*f-u*d*g;break;case"ZYX":this._x=u*h*f-c*d*g,this._y=c*d*f+u*h*g,this._z=c*h*g-u*d*f,this._w=c*h*f+u*d*g;break;case"YZX":this._x=u*h*f+c*d*g,this._y=c*d*f+u*h*g,this._z=c*h*g-u*d*f,this._w=c*h*f-u*d*g;break;case"XZY":this._x=u*h*f-c*d*g,this._y=c*d*f-u*h*g,this._z=c*h*g+u*d*f,this._w=c*h*f+u*d*g;break;default:console.warn("THREE.Quaternion: .setFromEuler() encountered an unknown order: "+o)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){let i=t/2,s=Math.sin(i);return this._x=e.x*s,this._y=e.y*s,this._z=e.z*s,this._w=Math.cos(i),this._onChangeCallback(),this}setFromRotationMatrix(e){let t=e.elements,i=t[0],s=t[4],r=t[8],o=t[1],a=t[5],l=t[9],c=t[2],h=t[6],f=t[10],u=i+a+f;if(u>0){let d=.5/Math.sqrt(u+1);this._w=.25/d,this._x=(h-l)*d,this._y=(r-c)*d,this._z=(o-s)*d}else if(i>a&&i>f){let d=2*Math.sqrt(1+i-a-f);this._w=(h-l)/d,this._x=.25*d,this._y=(s+o)/d,this._z=(r+c)/d}else if(a>f){let d=2*Math.sqrt(1+a-i-f);this._w=(r-c)/d,this._x=(s+o)/d,this._y=.25*d,this._z=(l+h)/d}else{let d=2*Math.sqrt(1+f-i-a);this._w=(o-s)/d,this._x=(r+c)/d,this._y=(l+h)/d,this._z=.25*d}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let i=e.dot(t)+1;return i<Number.EPSILON?(i=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=i):(this._x=0,this._y=-e.z,this._z=e.y,this._w=i)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=i),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs(Yt(this.dot(e),-1,1)))}rotateTowards(e,t){let i=this.angleTo(e);if(i===0)return this;let s=Math.min(1,t/i);return this.slerp(e,s),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x=this._x*e,this._y=this._y*e,this._z=this._z*e,this._w=this._w*e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){let i=e._x,s=e._y,r=e._z,o=e._w,a=t._x,l=t._y,c=t._z,h=t._w;return this._x=i*h+o*a+s*c-r*l,this._y=s*h+o*l+r*a-i*c,this._z=r*h+o*c+i*l-s*a,this._w=o*h-i*a-s*l-r*c,this._onChangeCallback(),this}slerp(e,t){if(t===0)return this;if(t===1)return this.copy(e);let i=this._x,s=this._y,r=this._z,o=this._w,a=o*e._w+i*e._x+s*e._y+r*e._z;if(a<0?(this._w=-e._w,this._x=-e._x,this._y=-e._y,this._z=-e._z,a=-a):this.copy(e),a>=1)return this._w=o,this._x=i,this._y=s,this._z=r,this;let l=1-a*a;if(l<=Number.EPSILON){let d=1-t;return this._w=d*o+t*this._w,this._x=d*i+t*this._x,this._y=d*s+t*this._y,this._z=d*r+t*this._z,this.normalize(),this}let c=Math.sqrt(l),h=Math.atan2(c,a),f=Math.sin((1-t)*h)/c,u=Math.sin(t*h)/c;return this._w=o*f+this._w*u,this._x=i*f+this._x*u,this._y=s*f+this._y*u,this._z=r*f+this._z*u,this._onChangeCallback(),this}slerpQuaternions(e,t,i){return this.copy(e).slerp(t,i)}random(){let e=Math.random(),t=Math.sqrt(1-e),i=Math.sqrt(e),s=2*Math.PI*Math.random(),r=2*Math.PI*Math.random();return this.set(t*Math.cos(s),i*Math.sin(r),i*Math.cos(r),t*Math.sin(s))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},x=class n{constructor(e=0,t=0,i=0){n.prototype.isVector3=!0,this.x=e,this.y=t,this.z=i}set(e,t,i){return i===void 0&&(i=this.z),this.x=e,this.y=t,this.z=i,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(Qf.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(Qf.setFromAxisAngle(e,t))}applyMatrix3(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[3]*i+r[6]*s,this.y=r[1]*t+r[4]*i+r[7]*s,this.z=r[2]*t+r[5]*i+r[8]*s,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=e.elements,o=1/(r[3]*t+r[7]*i+r[11]*s+r[15]);return this.x=(r[0]*t+r[4]*i+r[8]*s+r[12])*o,this.y=(r[1]*t+r[5]*i+r[9]*s+r[13])*o,this.z=(r[2]*t+r[6]*i+r[10]*s+r[14])*o,this}applyQuaternion(e){let t=this.x,i=this.y,s=this.z,r=e.x,o=e.y,a=e.z,l=e.w,c=2*(o*s-a*i),h=2*(a*t-r*s),f=2*(r*i-o*t);return this.x=t+l*c+o*f-a*h,this.y=i+l*h+a*c-r*f,this.z=s+l*f+r*h-o*c,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[4]*i+r[8]*s,this.y=r[1]*t+r[5]*i+r[9]*s,this.z=r[2]*t+r[6]*i+r[10]*s,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this.z=Math.max(e.z,Math.min(t.z,this.z)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this.z=Math.max(e,Math.min(t,this.z)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){let i=e.x,s=e.y,r=e.z,o=t.x,a=t.y,l=t.z;return this.x=s*l-r*a,this.y=r*o-i*l,this.z=i*a-s*o,this}projectOnVector(e){let t=e.lengthSq();if(t===0)return this.set(0,0,0);let i=e.dot(this)/t;return this.copy(e).multiplyScalar(i)}projectOnPlane(e){return kc.copy(this).projectOnVector(e),this.sub(kc)}reflect(e){return this.sub(kc.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(Yt(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y,s=this.z-e.z;return t*t+i*i+s*s}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,i){let s=Math.sin(t)*e;return this.x=s*Math.sin(i),this.y=Math.cos(t)*e,this.z=s*Math.cos(i),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,i){return this.x=e*Math.sin(t),this.y=i,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){let t=this.setFromMatrixColumn(e,0).length(),i=this.setFromMatrixColumn(e,1).length(),s=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=i,this.z=s,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let e=(Math.random()-.5)*2,t=Math.random()*Math.PI*2,i=Math.sqrt(1-e**2);return this.x=i*Math.cos(t),this.y=i*Math.sin(t),this.z=e,this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}},kc=new x,Qf=new un,Wi=class{constructor(e=new x(1/0,1/0,1/0),t=new x(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t+=3)this.expandByPoint(ai.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,i=e.count;t<i;t++)this.expandByPoint(ai.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){let i=ai.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(i),this.max.copy(e).add(i),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);let i=e.geometry;if(i!==void 0){let r=i.getAttribute("position");if(t===!0&&r!==void 0&&e.isInstancedMesh!==!0)for(let o=0,a=r.count;o<a;o++)e.isMesh===!0?e.getVertexPosition(o,ai):ai.fromBufferAttribute(r,o),ai.applyMatrix4(e.matrixWorld),this.expandByPoint(ai);else e.boundingBox!==void 0?(e.boundingBox===null&&e.computeBoundingBox(),Ma.copy(e.boundingBox)):(i.boundingBox===null&&i.computeBoundingBox(),Ma.copy(i.boundingBox)),Ma.applyMatrix4(e.matrixWorld),this.union(Ma)}let s=e.children;for(let r=0,o=s.length;r<o;r++)this.expandByObject(s[r],t);return this}containsPoint(e){return!(e.x<this.min.x||e.x>this.max.x||e.y<this.min.y||e.y>this.max.y||e.z<this.min.z||e.z>this.max.z)}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return!(e.max.x<this.min.x||e.min.x>this.max.x||e.max.y<this.min.y||e.min.y>this.max.y||e.max.z<this.min.z||e.min.z>this.max.z)}intersectsSphere(e){return this.clampPoint(e.center,ai),ai.distanceToSquared(e.center)<=e.radius*e.radius}intersectsPlane(e){let t,i;return e.normal.x>0?(t=e.normal.x*this.min.x,i=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,i=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,i+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,i+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,i+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,i+=e.normal.z*this.min.z),t<=-e.constant&&i>=-e.constant}intersectsTriangle(e){if(this.isEmpty())return!1;this.getCenter(_o),Ea.subVectors(this.max,_o),ur.subVectors(e.a,_o),fr.subVectors(e.b,_o),dr.subVectors(e.c,_o),is.subVectors(fr,ur),ss.subVectors(dr,fr),As.subVectors(ur,dr);let t=[0,-is.z,is.y,0,-ss.z,ss.y,0,-As.z,As.y,is.z,0,-is.x,ss.z,0,-ss.x,As.z,0,-As.x,-is.y,is.x,0,-ss.y,ss.x,0,-As.y,As.x,0];return!Bc(t,ur,fr,dr,Ea)||(t=[1,0,0,0,1,0,0,0,1],!Bc(t,ur,fr,dr,Ea))?!1:(Sa.crossVectors(is,ss),t=[Sa.x,Sa.y,Sa.z],Bc(t,ur,fr,dr,Ea))}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,ai).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize(ai).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()?this:(zi[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),zi[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),zi[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),zi[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),zi[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),zi[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),zi[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),zi[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(zi),this)}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}},zi=[new x,new x,new x,new x,new x,new x,new x,new x],ai=new x,Ma=new Wi,ur=new x,fr=new x,dr=new x,is=new x,ss=new x,As=new x,_o=new x,Ea=new x,Sa=new x,Rs=new x;function Bc(n,e,t,i,s){for(let r=0,o=n.length-3;r<=o;r+=3){Rs.fromArray(n,r);let a=s.x*Math.abs(Rs.x)+s.y*Math.abs(Rs.y)+s.z*Math.abs(Rs.z),l=e.dot(Rs),c=t.dot(Rs),h=i.dot(Rs);if(Math.max(-Math.max(l,c,h),Math.min(l,c,h))>a)return!1}return!0}var ag=new Wi,vo=new x,Hc=new x,Or=class{constructor(e=new x,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){let i=this.center;t!==void 0?i.copy(t):ag.setFromPoints(e).getCenter(i);let s=0;for(let r=0,o=e.length;r<o;r++)s=Math.max(s,i.distanceToSquared(e[r]));return this.radius=Math.sqrt(s),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){let t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){let i=this.center.distanceToSquared(e);return t.copy(e),i>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius=this.radius*e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;vo.subVectors(e,this.center);let t=vo.lengthSq();if(t>this.radius*this.radius){let i=Math.sqrt(t),s=(i-this.radius)*.5;this.center.addScaledVector(vo,s/i),this.radius+=s}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(Hc.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint(vo.copy(e.center).add(Hc)),this.expandByPoint(vo.copy(e.center).sub(Hc))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}},Oi=new x,Vc=new x,Ta=new x,rs=new x,Gc=new x,wa=new x,Wc=new x,Fs=class{constructor(e=new x,t=new x(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,Oi)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);let i=t.dot(this.direction);return i<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,i)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){let t=Oi.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):(Oi.copy(this.origin).addScaledVector(this.direction,t),Oi.distanceToSquared(e))}distanceSqToSegment(e,t,i,s){Vc.copy(e).add(t).multiplyScalar(.5),Ta.copy(t).sub(e).normalize(),rs.copy(this.origin).sub(Vc);let r=e.distanceTo(t)*.5,o=-this.direction.dot(Ta),a=rs.dot(this.direction),l=-rs.dot(Ta),c=rs.lengthSq(),h=Math.abs(1-o*o),f,u,d,g;if(h>0)if(f=o*l-a,u=o*a-l,g=r*h,f>=0)if(u>=-g)if(u<=g){let y=1/h;f*=y,u*=y,d=f*(f+o*u+2*a)+u*(o*f+u+2*l)+c}else u=r,f=Math.max(0,-(o*u+a)),d=-f*f+u*(u+2*l)+c;else u=-r,f=Math.max(0,-(o*u+a)),d=-f*f+u*(u+2*l)+c;else u<=-g?(f=Math.max(0,-(-o*r+a)),u=f>0?-r:Math.min(Math.max(-r,-l),r),d=-f*f+u*(u+2*l)+c):u<=g?(f=0,u=Math.min(Math.max(-r,-l),r),d=u*(u+2*l)+c):(f=Math.max(0,-(o*r+a)),u=f>0?r:Math.min(Math.max(-r,-l),r),d=-f*f+u*(u+2*l)+c);else u=o>0?-r:r,f=Math.max(0,-(o*u+a)),d=-f*f+u*(u+2*l)+c;return i&&i.copy(this.origin).addScaledVector(this.direction,f),s&&s.copy(Vc).addScaledVector(Ta,u),d}intersectSphere(e,t){Oi.subVectors(e.center,this.origin);let i=Oi.dot(this.direction),s=Oi.dot(Oi)-i*i,r=e.radius*e.radius;if(s>r)return null;let o=Math.sqrt(r-s),a=i-o,l=i+o;return l<0?null:a<0?this.at(l,t):this.at(a,t)}intersectsSphere(e){return this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){let t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;let i=-(this.origin.dot(e.normal)+e.constant)/t;return i>=0?i:null}intersectPlane(e,t){let i=this.distanceToPlane(e);return i===null?null:this.at(i,t)}intersectsPlane(e){let t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let i,s,r,o,a,l,c=1/this.direction.x,h=1/this.direction.y,f=1/this.direction.z,u=this.origin;return c>=0?(i=(e.min.x-u.x)*c,s=(e.max.x-u.x)*c):(i=(e.max.x-u.x)*c,s=(e.min.x-u.x)*c),h>=0?(r=(e.min.y-u.y)*h,o=(e.max.y-u.y)*h):(r=(e.max.y-u.y)*h,o=(e.min.y-u.y)*h),i>o||r>s||((r>i||isNaN(i))&&(i=r),(o<s||isNaN(s))&&(s=o),f>=0?(a=(e.min.z-u.z)*f,l=(e.max.z-u.z)*f):(a=(e.max.z-u.z)*f,l=(e.min.z-u.z)*f),i>l||a>s)||((a>i||i!==i)&&(i=a),(l<s||s!==s)&&(s=l),s<0)?null:this.at(i>=0?i:s,t)}intersectsBox(e){return this.intersectBox(e,Oi)!==null}intersectTriangle(e,t,i,s,r){Gc.subVectors(t,e),wa.subVectors(i,e),Wc.crossVectors(Gc,wa);let o=this.direction.dot(Wc),a;if(o>0){if(s)return null;a=1}else if(o<0)a=-1,o=-o;else return null;rs.subVectors(this.origin,e);let l=a*this.direction.dot(wa.crossVectors(rs,wa));if(l<0)return null;let c=a*this.direction.dot(Gc.cross(rs));if(c<0||l+c>o)return null;let h=-a*rs.dot(Wc);return h<0?null:this.at(h/o,r)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},Rt=class n{constructor(e,t,i,s,r,o,a,l,c,h,f,u,d,g,y,p){n.prototype.isMatrix4=!0,this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,a,l,c,h,f,u,d,g,y,p)}set(e,t,i,s,r,o,a,l,c,h,f,u,d,g,y,p){let m=this.elements;return m[0]=e,m[4]=t,m[8]=i,m[12]=s,m[1]=r,m[5]=o,m[9]=a,m[13]=l,m[2]=c,m[6]=h,m[10]=f,m[14]=u,m[3]=d,m[7]=g,m[11]=y,m[15]=p,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new n().fromArray(this.elements)}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],t[9]=i[9],t[10]=i[10],t[11]=i[11],t[12]=i[12],t[13]=i[13],t[14]=i[14],t[15]=i[15],this}copyPosition(e){let t=this.elements,i=e.elements;return t[12]=i[12],t[13]=i[13],t[14]=i[14],this}setFromMatrix3(e){let t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,i){return e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),i.setFromMatrixColumn(this,2),this}makeBasis(e,t,i){return this.set(e.x,t.x,i.x,0,e.y,t.y,i.y,0,e.z,t.z,i.z,0,0,0,0,1),this}extractRotation(e){let t=this.elements,i=e.elements,s=1/pr.setFromMatrixColumn(e,0).length(),r=1/pr.setFromMatrixColumn(e,1).length(),o=1/pr.setFromMatrixColumn(e,2).length();return t[0]=i[0]*s,t[1]=i[1]*s,t[2]=i[2]*s,t[3]=0,t[4]=i[4]*r,t[5]=i[5]*r,t[6]=i[6]*r,t[7]=0,t[8]=i[8]*o,t[9]=i[9]*o,t[10]=i[10]*o,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){let t=this.elements,i=e.x,s=e.y,r=e.z,o=Math.cos(i),a=Math.sin(i),l=Math.cos(s),c=Math.sin(s),h=Math.cos(r),f=Math.sin(r);if(e.order==="XYZ"){let u=o*h,d=o*f,g=a*h,y=a*f;t[0]=l*h,t[4]=-l*f,t[8]=c,t[1]=d+g*c,t[5]=u-y*c,t[9]=-a*l,t[2]=y-u*c,t[6]=g+d*c,t[10]=o*l}else if(e.order==="YXZ"){let u=l*h,d=l*f,g=c*h,y=c*f;t[0]=u+y*a,t[4]=g*a-d,t[8]=o*c,t[1]=o*f,t[5]=o*h,t[9]=-a,t[2]=d*a-g,t[6]=y+u*a,t[10]=o*l}else if(e.order==="ZXY"){let u=l*h,d=l*f,g=c*h,y=c*f;t[0]=u-y*a,t[4]=-o*f,t[8]=g+d*a,t[1]=d+g*a,t[5]=o*h,t[9]=y-u*a,t[2]=-o*c,t[6]=a,t[10]=o*l}else if(e.order==="ZYX"){let u=o*h,d=o*f,g=a*h,y=a*f;t[0]=l*h,t[4]=g*c-d,t[8]=u*c+y,t[1]=l*f,t[5]=y*c+u,t[9]=d*c-g,t[2]=-c,t[6]=a*l,t[10]=o*l}else if(e.order==="YZX"){let u=o*l,d=o*c,g=a*l,y=a*c;t[0]=l*h,t[4]=y-u*f,t[8]=g*f+d,t[1]=f,t[5]=o*h,t[9]=-a*h,t[2]=-c*h,t[6]=d*f+g,t[10]=u-y*f}else if(e.order==="XZY"){let u=o*l,d=o*c,g=a*l,y=a*c;t[0]=l*h,t[4]=-f,t[8]=c*h,t[1]=u*f+y,t[5]=o*h,t[9]=d*f-g,t[2]=g*f-d,t[6]=a*h,t[10]=y*f+u}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(lg,e,cg)}lookAt(e,t,i){let s=this.elements;return kn.subVectors(e,t),kn.lengthSq()===0&&(kn.z=1),kn.normalize(),os.crossVectors(i,kn),os.lengthSq()===0&&(Math.abs(i.z)===1?kn.x+=1e-4:kn.z+=1e-4,kn.normalize(),os.crossVectors(i,kn)),os.normalize(),Aa.crossVectors(kn,os),s[0]=os.x,s[4]=Aa.x,s[8]=kn.x,s[1]=os.y,s[5]=Aa.y,s[9]=kn.y,s[2]=os.z,s[6]=Aa.z,s[10]=kn.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],a=i[4],l=i[8],c=i[12],h=i[1],f=i[5],u=i[9],d=i[13],g=i[2],y=i[6],p=i[10],m=i[14],b=i[3],_=i[7],E=i[11],U=i[15],L=s[0],w=s[4],D=s[8],M=s[12],v=s[1],I=s[5],z=s[9],W=s[13],R=s[2],B=s[6],H=s[10],Y=s[14],Q=s[3],$=s[7],re=s[11],ae=s[15];return r[0]=o*L+a*v+l*R+c*Q,r[4]=o*w+a*I+l*B+c*$,r[8]=o*D+a*z+l*H+c*re,r[12]=o*M+a*W+l*Y+c*ae,r[1]=h*L+f*v+u*R+d*Q,r[5]=h*w+f*I+u*B+d*$,r[9]=h*D+f*z+u*H+d*re,r[13]=h*M+f*W+u*Y+d*ae,r[2]=g*L+y*v+p*R+m*Q,r[6]=g*w+y*I+p*B+m*$,r[10]=g*D+y*z+p*H+m*re,r[14]=g*M+y*W+p*Y+m*ae,r[3]=b*L+_*v+E*R+U*Q,r[7]=b*w+_*I+E*B+U*$,r[11]=b*D+_*z+E*H+U*re,r[15]=b*M+_*W+E*Y+U*ae,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[4],s=e[8],r=e[12],o=e[1],a=e[5],l=e[9],c=e[13],h=e[2],f=e[6],u=e[10],d=e[14],g=e[3],y=e[7],p=e[11],m=e[15];return g*(+r*l*f-s*c*f-r*a*u+i*c*u+s*a*d-i*l*d)+y*(+t*l*d-t*c*u+r*o*u-s*o*d+s*c*h-r*l*h)+p*(+t*c*f-t*a*d-r*o*f+i*o*d+r*a*h-i*c*h)+m*(-s*a*h-t*l*f+t*a*u+s*o*f-i*o*u+i*l*h)}transpose(){let e=this.elements,t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,i){let s=this.elements;return e.isVector3?(s[12]=e.x,s[13]=e.y,s[14]=e.z):(s[12]=e,s[13]=t,s[14]=i),this}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8],f=e[9],u=e[10],d=e[11],g=e[12],y=e[13],p=e[14],m=e[15],b=f*p*c-y*u*c+y*l*d-a*p*d-f*l*m+a*u*m,_=g*u*c-h*p*c-g*l*d+o*p*d+h*l*m-o*u*m,E=h*y*c-g*f*c+g*a*d-o*y*d-h*a*m+o*f*m,U=g*f*l-h*y*l-g*a*u+o*y*u+h*a*p-o*f*p,L=t*b+i*_+s*E+r*U;if(L===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let w=1/L;return e[0]=b*w,e[1]=(y*u*r-f*p*r-y*s*d+i*p*d+f*s*m-i*u*m)*w,e[2]=(a*p*r-y*l*r+y*s*c-i*p*c-a*s*m+i*l*m)*w,e[3]=(f*l*r-a*u*r-f*s*c+i*u*c+a*s*d-i*l*d)*w,e[4]=_*w,e[5]=(h*p*r-g*u*r+g*s*d-t*p*d-h*s*m+t*u*m)*w,e[6]=(g*l*r-o*p*r-g*s*c+t*p*c+o*s*m-t*l*m)*w,e[7]=(o*u*r-h*l*r+h*s*c-t*u*c-o*s*d+t*l*d)*w,e[8]=E*w,e[9]=(g*f*r-h*y*r-g*i*d+t*y*d+h*i*m-t*f*m)*w,e[10]=(o*y*r-g*a*r+g*i*c-t*y*c-o*i*m+t*a*m)*w,e[11]=(h*a*r-o*f*r-h*i*c+t*f*c+o*i*d-t*a*d)*w,e[12]=U*w,e[13]=(h*y*s-g*f*s+g*i*u-t*y*u-h*i*p+t*f*p)*w,e[14]=(g*a*s-o*y*s-g*i*l+t*y*l+o*i*p-t*a*p)*w,e[15]=(o*f*s-h*a*s+h*i*l-t*f*l-o*i*u+t*a*u)*w,this}scale(e){let t=this.elements,i=e.x,s=e.y,r=e.z;return t[0]*=i,t[4]*=s,t[8]*=r,t[1]*=i,t[5]*=s,t[9]*=r,t[2]*=i,t[6]*=s,t[10]*=r,t[3]*=i,t[7]*=s,t[11]*=r,this}getMaxScaleOnAxis(){let e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],i=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],s=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,i,s))}makeTranslation(e,t,i){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,i,0,0,0,1),this}makeRotationX(e){let t=Math.cos(e),i=Math.sin(e);return this.set(1,0,0,0,0,t,-i,0,0,i,t,0,0,0,0,1),this}makeRotationY(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,0,i,0,0,1,0,0,-i,0,t,0,0,0,0,1),this}makeRotationZ(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,0,i,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){let i=Math.cos(t),s=Math.sin(t),r=1-i,o=e.x,a=e.y,l=e.z,c=r*o,h=r*a;return this.set(c*o+i,c*a-s*l,c*l+s*a,0,c*a+s*l,h*a+i,h*l-s*o,0,c*l-s*a,h*l+s*o,r*l*l+i,0,0,0,0,1),this}makeScale(e,t,i){return this.set(e,0,0,0,0,t,0,0,0,0,i,0,0,0,0,1),this}makeShear(e,t,i,s,r,o){return this.set(1,i,r,0,e,1,o,0,t,s,1,0,0,0,0,1),this}compose(e,t,i){let s=this.elements,r=t._x,o=t._y,a=t._z,l=t._w,c=r+r,h=o+o,f=a+a,u=r*c,d=r*h,g=r*f,y=o*h,p=o*f,m=a*f,b=l*c,_=l*h,E=l*f,U=i.x,L=i.y,w=i.z;return s[0]=(1-(y+m))*U,s[1]=(d+E)*U,s[2]=(g-_)*U,s[3]=0,s[4]=(d-E)*L,s[5]=(1-(u+m))*L,s[6]=(p+b)*L,s[7]=0,s[8]=(g+_)*w,s[9]=(p-b)*w,s[10]=(1-(u+y))*w,s[11]=0,s[12]=e.x,s[13]=e.y,s[14]=e.z,s[15]=1,this}decompose(e,t,i){let s=this.elements,r=pr.set(s[0],s[1],s[2]).length(),o=pr.set(s[4],s[5],s[6]).length(),a=pr.set(s[8],s[9],s[10]).length();this.determinant()<0&&(r=-r),e.x=s[12],e.y=s[13],e.z=s[14],li.copy(this);let c=1/r,h=1/o,f=1/a;return li.elements[0]*=c,li.elements[1]*=c,li.elements[2]*=c,li.elements[4]*=h,li.elements[5]*=h,li.elements[6]*=h,li.elements[8]*=f,li.elements[9]*=f,li.elements[10]*=f,t.setFromRotationMatrix(li),i.x=r,i.y=o,i.z=a,this}makePerspective(e,t,i,s,r,o,a=Vi){let l=this.elements,c=2*r/(t-e),h=2*r/(i-s),f=(t+e)/(t-e),u=(i+s)/(i-s),d,g;if(a===Vi)d=-(o+r)/(o-r),g=-2*o*r/(o-r);else if(a===il)d=-o/(o-r),g=-o*r/(o-r);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+a);return l[0]=c,l[4]=0,l[8]=f,l[12]=0,l[1]=0,l[5]=h,l[9]=u,l[13]=0,l[2]=0,l[6]=0,l[10]=d,l[14]=g,l[3]=0,l[7]=0,l[11]=-1,l[15]=0,this}makeOrthographic(e,t,i,s,r,o,a=Vi){let l=this.elements,c=1/(t-e),h=1/(i-s),f=1/(o-r),u=(t+e)*c,d=(i+s)*h,g,y;if(a===Vi)g=(o+r)*f,y=-2*f;else if(a===il)g=r*f,y=-1*f;else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+a);return l[0]=2*c,l[4]=0,l[8]=0,l[12]=-u,l[1]=0,l[5]=2*h,l[9]=0,l[13]=-d,l[2]=0,l[6]=0,l[10]=y,l[14]=-g,l[3]=0,l[7]=0,l[11]=0,l[15]=1,this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<16;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<16;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e[t+9]=i[9],e[t+10]=i[10],e[t+11]=i[11],e[t+12]=i[12],e[t+13]=i[13],e[t+14]=i[14],e[t+15]=i[15],e}},pr=new x,li=new Rt,lg=new x(0,0,0),cg=new x(1,1,1),os=new x,Aa=new x,kn=new x,ed=new Rt,td=new un,cl=class n{constructor(e=0,t=0,i=0,s=n.DEFAULT_ORDER){this.isEuler=!0,this._x=e,this._y=t,this._z=i,this._order=s}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,i,s=this._order){return this._x=e,this._y=t,this._z=i,this._order=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,i=!0){let s=e.elements,r=s[0],o=s[4],a=s[8],l=s[1],c=s[5],h=s[9],f=s[2],u=s[6],d=s[10];switch(t){case"XYZ":this._y=Math.asin(Yt(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(-h,d),this._z=Math.atan2(-o,r)):(this._x=Math.atan2(u,c),this._z=0);break;case"YXZ":this._x=Math.asin(-Yt(h,-1,1)),Math.abs(h)<.9999999?(this._y=Math.atan2(a,d),this._z=Math.atan2(l,c)):(this._y=Math.atan2(-f,r),this._z=0);break;case"ZXY":this._x=Math.asin(Yt(u,-1,1)),Math.abs(u)<.9999999?(this._y=Math.atan2(-f,d),this._z=Math.atan2(-o,c)):(this._y=0,this._z=Math.atan2(l,r));break;case"ZYX":this._y=Math.asin(-Yt(f,-1,1)),Math.abs(f)<.9999999?(this._x=Math.atan2(u,d),this._z=Math.atan2(l,r)):(this._x=0,this._z=Math.atan2(-o,c));break;case"YZX":this._z=Math.asin(Yt(l,-1,1)),Math.abs(l)<.9999999?(this._x=Math.atan2(-h,c),this._y=Math.atan2(-f,r)):(this._x=0,this._y=Math.atan2(a,d));break;case"XZY":this._z=Math.asin(-Yt(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(u,c),this._y=Math.atan2(a,r)):(this._x=Math.atan2(-h,d),this._y=0);break;default:console.warn("THREE.Euler: .setFromRotationMatrix() encountered an unknown order: "+t)}return this._order=t,i===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,i){return ed.makeRotationFromQuaternion(e),this.setFromRotationMatrix(ed,t,i)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return td.setFromEuler(this),this.setFromQuaternion(td,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};cl.DEFAULT_ORDER="XYZ";var No=class{constructor(){this.mask=1}set(e){this.mask=(1<<e|0)>>>0}enable(e){this.mask|=1<<e|0}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e|0}disable(e){this.mask&=~(1<<e|0)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return(this.mask&(1<<e|0))!==0}},hg=0,nd=new x,mr=new un,Fi=new Rt,Ra=new x,xo=new x,ug=new x,fg=new un,id=new x(1,0,0),sd=new x(0,1,0),rd=new x(0,0,1),dg={type:"added"},pg={type:"removed"},fn=class n extends Ai{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:hg++}),this.uuid=Si(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=n.DEFAULT_UP.clone();let e=new x,t=new cl,i=new un,s=new x(1,1,1);function r(){i.setFromEuler(t,!1)}function o(){t.setFromQuaternion(i,void 0,!1)}t._onChange(r),i._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:e},rotation:{configurable:!0,enumerable:!0,value:t},quaternion:{configurable:!0,enumerable:!0,value:i},scale:{configurable:!0,enumerable:!0,value:s},modelViewMatrix:{value:new Rt},normalMatrix:{value:new ht}}),this.matrix=new Rt,this.matrixWorld=new Rt,this.matrixAutoUpdate=n.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=n.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new No,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.userData={}}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return mr.setFromAxisAngle(e,t),this.quaternion.multiply(mr),this}rotateOnWorldAxis(e,t){return mr.setFromAxisAngle(e,t),this.quaternion.premultiply(mr),this}rotateX(e){return this.rotateOnAxis(id,e)}rotateY(e){return this.rotateOnAxis(sd,e)}rotateZ(e){return this.rotateOnAxis(rd,e)}translateOnAxis(e,t){return nd.copy(e).applyQuaternion(this.quaternion),this.position.add(nd.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis(id,e)}translateY(e){return this.translateOnAxis(sd,e)}translateZ(e){return this.translateOnAxis(rd,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(Fi.copy(this.matrixWorld).invert())}lookAt(e,t,i){e.isVector3?Ra.copy(e):Ra.set(e,t,i);let s=this.parent;this.updateWorldMatrix(!0,!1),xo.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?Fi.lookAt(xo,Ra,this.up):Fi.lookAt(Ra,xo,this.up),this.quaternion.setFromRotationMatrix(Fi),s&&(Fi.extractRotation(s.matrixWorld),mr.setFromRotationMatrix(Fi),this.quaternion.premultiply(mr.invert()))}add(e){if(arguments.length>1){for(let t=0;t<arguments.length;t++)this.add(arguments[t]);return this}return e===this?(console.error("THREE.Object3D.add: object can't be added as a child of itself.",e),this):(e&&e.isObject3D?(e.parent!==null&&e.parent.remove(e),e.parent=this,this.children.push(e),e.dispatchEvent(dg)):console.error("THREE.Object3D.add: object not an instance of THREE.Object3D.",e),this)}remove(e){if(arguments.length>1){for(let i=0;i<arguments.length;i++)this.remove(arguments[i]);return this}let t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(pg)),this}removeFromParent(){let e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),Fi.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),Fi.multiply(e.parent.matrixWorld)),e.applyMatrix4(Fi),this.add(e),e.updateWorldMatrix(!1,!0),this}getObjectById(e){return this.getObjectByProperty("id",e)}getObjectByName(e){return this.getObjectByProperty("name",e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let i=0,s=this.children.length;i<s;i++){let o=this.children[i].getObjectByProperty(e,t);if(o!==void 0)return o}}getObjectsByProperty(e,t,i=[]){this[e]===t&&i.push(this);let s=this.children;for(let r=0,o=s.length;r<o;r++)s[r].getObjectsByProperty(e,t,i);return i}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(xo,e,ug),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(xo,fg,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);let t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}traverse(e){e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverseVisible(e)}traverseAncestors(e){let t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale),this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix),this.matrixWorldNeedsUpdate=!1,e=!0);let t=this.children;for(let i=0,s=t.length;i<s;i++){let r=t[i];(r.matrixWorldAutoUpdate===!0||e===!0)&&r.updateMatrixWorld(e)}}updateWorldMatrix(e,t){let i=this.parent;if(e===!0&&i!==null&&i.matrixWorldAutoUpdate===!0&&i.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix),t===!0){let s=this.children;for(let r=0,o=s.length;r<o;r++){let a=s[r];a.matrixWorldAutoUpdate===!0&&a.updateWorldMatrix(!1,!0)}}}toJSON(e){let t=e===void 0||typeof e=="string",i={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},i.metadata={version:4.6,type:"Object",generator:"Object3D.toJSON"});let s={};s.uuid=this.uuid,s.type=this.type,this.name!==""&&(s.name=this.name),this.castShadow===!0&&(s.castShadow=!0),this.receiveShadow===!0&&(s.receiveShadow=!0),this.visible===!1&&(s.visible=!1),this.frustumCulled===!1&&(s.frustumCulled=!1),this.renderOrder!==0&&(s.renderOrder=this.renderOrder),Object.keys(this.userData).length>0&&(s.userData=this.userData),s.layers=this.layers.mask,s.matrix=this.matrix.toArray(),s.up=this.up.toArray(),this.matrixAutoUpdate===!1&&(s.matrixAutoUpdate=!1),this.isInstancedMesh&&(s.type="InstancedMesh",s.count=this.count,s.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(s.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(s.type="BatchedMesh",s.perObjectFrustumCulled=this.perObjectFrustumCulled,s.sortObjects=this.sortObjects,s.drawRanges=this._drawRanges,s.reservedRanges=this._reservedRanges,s.visibility=this._visibility,s.active=this._active,s.bounds=this._bounds.map(a=>({boxInitialized:a.boxInitialized,boxMin:a.box.min.toArray(),boxMax:a.box.max.toArray(),sphereInitialized:a.sphereInitialized,sphereRadius:a.sphere.radius,sphereCenter:a.sphere.center.toArray()})),s.maxGeometryCount=this._maxGeometryCount,s.maxVertexCount=this._maxVertexCount,s.maxIndexCount=this._maxIndexCount,s.geometryInitialized=this._geometryInitialized,s.geometryCount=this._geometryCount,s.matricesTexture=this._matricesTexture.toJSON(e),this.boundingSphere!==null&&(s.boundingSphere={center:s.boundingSphere.center.toArray(),radius:s.boundingSphere.radius}),this.boundingBox!==null&&(s.boundingBox={min:s.boundingBox.min.toArray(),max:s.boundingBox.max.toArray()}));function r(a,l){return a[l.uuid]===void 0&&(a[l.uuid]=l.toJSON(e)),l.uuid}if(this.isScene)this.background&&(this.background.isColor?s.background=this.background.toJSON():this.background.isTexture&&(s.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(s.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){s.geometry=r(e.geometries,this.geometry);let a=this.geometry.parameters;if(a!==void 0&&a.shapes!==void 0){let l=a.shapes;if(Array.isArray(l))for(let c=0,h=l.length;c<h;c++){let f=l[c];r(e.shapes,f)}else r(e.shapes,l)}}if(this.isSkinnedMesh&&(s.bindMode=this.bindMode,s.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(r(e.skeletons,this.skeleton),s.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){let a=[];for(let l=0,c=this.material.length;l<c;l++)a.push(r(e.materials,this.material[l]));s.material=a}else s.material=r(e.materials,this.material);if(this.children.length>0){s.children=[];for(let a=0;a<this.children.length;a++)s.children.push(this.children[a].toJSON(e).object)}if(this.animations.length>0){s.animations=[];for(let a=0;a<this.animations.length;a++){let l=this.animations[a];s.animations.push(r(e.animations,l))}}if(t){let a=o(e.geometries),l=o(e.materials),c=o(e.textures),h=o(e.images),f=o(e.shapes),u=o(e.skeletons),d=o(e.animations),g=o(e.nodes);a.length>0&&(i.geometries=a),l.length>0&&(i.materials=l),c.length>0&&(i.textures=c),h.length>0&&(i.images=h),f.length>0&&(i.shapes=f),u.length>0&&(i.skeletons=u),d.length>0&&(i.animations=d),g.length>0&&(i.nodes=g)}return i.object=s,i;function o(a){let l=[];for(let c in a){let h=a[c];delete h.metadata,l.push(h)}return l}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let i=0;i<e.children.length;i++){let s=e.children[i];this.add(s.clone())}return this}};fn.DEFAULT_UP=new x(0,1,0);fn.DEFAULT_MATRIX_AUTO_UPDATE=!0;fn.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;var ci=new x,ki=new x,Xc=new x,Bi=new x,gr=new x,yr=new x,od=new x,qc=new x,Yc=new x,Zc=new x,Ca=!1,Us=class n{constructor(e=new x,t=new x,i=new x){this.a=e,this.b=t,this.c=i}static getNormal(e,t,i,s){s.subVectors(i,t),ci.subVectors(e,t),s.cross(ci);let r=s.lengthSq();return r>0?s.multiplyScalar(1/Math.sqrt(r)):s.set(0,0,0)}static getBarycoord(e,t,i,s,r){ci.subVectors(s,t),ki.subVectors(i,t),Xc.subVectors(e,t);let o=ci.dot(ci),a=ci.dot(ki),l=ci.dot(Xc),c=ki.dot(ki),h=ki.dot(Xc),f=o*c-a*a;if(f===0)return r.set(0,0,0),null;let u=1/f,d=(c*l-a*h)*u,g=(o*h-a*l)*u;return r.set(1-d-g,g,d)}static containsPoint(e,t,i,s){return this.getBarycoord(e,t,i,s,Bi)===null?!1:Bi.x>=0&&Bi.y>=0&&Bi.x+Bi.y<=1}static getUV(e,t,i,s,r,o,a,l){return Ca===!1&&(console.warn("THREE.Triangle.getUV() has been renamed to THREE.Triangle.getInterpolation()."),Ca=!0),this.getInterpolation(e,t,i,s,r,o,a,l)}static getInterpolation(e,t,i,s,r,o,a,l){return this.getBarycoord(e,t,i,s,Bi)===null?(l.x=0,l.y=0,"z"in l&&(l.z=0),"w"in l&&(l.w=0),null):(l.setScalar(0),l.addScaledVector(r,Bi.x),l.addScaledVector(o,Bi.y),l.addScaledVector(a,Bi.z),l)}static isFrontFacing(e,t,i,s){return ci.subVectors(i,t),ki.subVectors(e,t),ci.cross(ki).dot(s)<0}set(e,t,i){return this.a.copy(e),this.b.copy(t),this.c.copy(i),this}setFromPointsAndIndices(e,t,i,s){return this.a.copy(e[t]),this.b.copy(e[i]),this.c.copy(e[s]),this}setFromAttributeAndIndices(e,t,i,s){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,i),this.c.fromBufferAttribute(e,s),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return ci.subVectors(this.c,this.b),ki.subVectors(this.a,this.b),ci.cross(ki).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(e){return n.getNormal(this.a,this.b,this.c,e)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(e,t){return n.getBarycoord(e,this.a,this.b,this.c,t)}getUV(e,t,i,s,r){return Ca===!1&&(console.warn("THREE.Triangle.getUV() has been renamed to THREE.Triangle.getInterpolation()."),Ca=!0),n.getInterpolation(e,this.a,this.b,this.c,t,i,s,r)}getInterpolation(e,t,i,s,r){return n.getInterpolation(e,this.a,this.b,this.c,t,i,s,r)}containsPoint(e){return n.containsPoint(e,this.a,this.b,this.c)}isFrontFacing(e){return n.isFrontFacing(this.a,this.b,this.c,e)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){let i=this.a,s=this.b,r=this.c,o,a;gr.subVectors(s,i),yr.subVectors(r,i),qc.subVectors(e,i);let l=gr.dot(qc),c=yr.dot(qc);if(l<=0&&c<=0)return t.copy(i);Yc.subVectors(e,s);let h=gr.dot(Yc),f=yr.dot(Yc);if(h>=0&&f<=h)return t.copy(s);let u=l*f-h*c;if(u<=0&&l>=0&&h<=0)return o=l/(l-h),t.copy(i).addScaledVector(gr,o);Zc.subVectors(e,r);let d=gr.dot(Zc),g=yr.dot(Zc);if(g>=0&&d<=g)return t.copy(r);let y=d*c-l*g;if(y<=0&&c>=0&&g<=0)return a=c/(c-g),t.copy(i).addScaledVector(yr,a);let p=h*g-d*f;if(p<=0&&f-h>=0&&d-g>=0)return od.subVectors(r,s),a=(f-h)/(f-h+(d-g)),t.copy(s).addScaledVector(od,a);let m=1/(p+y+u);return o=y*m,a=u*m,t.copy(i).addScaledVector(gr,o).addScaledVector(yr,a)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}},ap={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},as={h:0,s:0,l:0},Pa={h:0,s:0,l:0};function Jc(n,e,t){return t<0&&(t+=1),t>1&&(t-=1),t<1/6?n+(e-n)*6*t:t<1/2?e:t<2/3?n+(e-n)*6*(2/3-t):n}var ge=class{constructor(e,t,i){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,i)}set(e,t,i){if(t===void 0&&i===void 0){let s=e;s&&s.isColor?this.copy(s):typeof s=="number"?this.setHex(s):typeof s=="string"&&this.setStyle(s)}else this.setRGB(e,t,i);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=Ht){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,Et.toWorkingColorSpace(this,t),this}setRGB(e,t,i,s=Et.workingColorSpace){return this.r=e,this.g=t,this.b=i,Et.toWorkingColorSpace(this,s),this}setHSL(e,t,i,s=Et.workingColorSpace){if(e=cu(e,1),t=Yt(t,0,1),i=Yt(i,0,1),t===0)this.r=this.g=this.b=i;else{let r=i<=.5?i*(1+t):i+t-i*t,o=2*i-r;this.r=Jc(o,r,e+1/3),this.g=Jc(o,r,e),this.b=Jc(o,r,e-1/3)}return Et.toWorkingColorSpace(this,s),this}setStyle(e,t=Ht){function i(r){r!==void 0&&parseFloat(r)<1&&console.warn("THREE.Color: Alpha component of "+e+" will be ignored.")}let s;if(s=/^(\w+)\(([^\)]*)\)/.exec(e)){let r,o=s[1],a=s[2];switch(o){case"rgb":case"rgba":if(r=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setRGB(Math.min(255,parseInt(r[1],10))/255,Math.min(255,parseInt(r[2],10))/255,Math.min(255,parseInt(r[3],10))/255,t);if(r=/^\s*(\d+)\%\s*,\s*(\d+)\%\s*,\s*(\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setRGB(Math.min(100,parseInt(r[1],10))/100,Math.min(100,parseInt(r[2],10))/100,Math.min(100,parseInt(r[3],10))/100,t);break;case"hsl":case"hsla":if(r=/^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\%\s*,\s*(\d*\.?\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setHSL(parseFloat(r[1])/360,parseFloat(r[2])/100,parseFloat(r[3])/100,t);break;default:console.warn("THREE.Color: Unknown color model "+e)}}else if(s=/^\#([A-Fa-f\d]+)$/.exec(e)){let r=s[1],o=r.length;if(o===3)return this.setRGB(parseInt(r.charAt(0),16)/15,parseInt(r.charAt(1),16)/15,parseInt(r.charAt(2),16)/15,t);if(o===6)return this.setHex(parseInt(r,16),t);console.warn("THREE.Color: Invalid hex color "+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=Ht){let i=ap[e.toLowerCase()];return i!==void 0?this.setHex(i,t):console.warn("THREE.Color: Unknown color "+e),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=Lr(e.r),this.g=Lr(e.g),this.b=Lr(e.b),this}copyLinearToSRGB(e){return this.r=Oc(e.r),this.g=Oc(e.g),this.b=Oc(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=Ht){return Et.fromWorkingColorSpace(vn.copy(this),e),Math.round(Yt(vn.r*255,0,255))*65536+Math.round(Yt(vn.g*255,0,255))*256+Math.round(Yt(vn.b*255,0,255))}getHexString(e=Ht){return("000000"+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=Et.workingColorSpace){Et.fromWorkingColorSpace(vn.copy(this),t);let i=vn.r,s=vn.g,r=vn.b,o=Math.max(i,s,r),a=Math.min(i,s,r),l,c,h=(a+o)/2;if(a===o)l=0,c=0;else{let f=o-a;switch(c=h<=.5?f/(o+a):f/(2-o-a),o){case i:l=(s-r)/f+(s<r?6:0);break;case s:l=(r-i)/f+2;break;case r:l=(i-s)/f+4;break}l/=6}return e.h=l,e.s=c,e.l=h,e}getRGB(e,t=Et.workingColorSpace){return Et.fromWorkingColorSpace(vn.copy(this),t),e.r=vn.r,e.g=vn.g,e.b=vn.b,e}getStyle(e=Ht){Et.fromWorkingColorSpace(vn.copy(this),e);let t=vn.r,i=vn.g,s=vn.b;return e!==Ht?`color(${e} ${t.toFixed(3)} ${i.toFixed(3)} ${s.toFixed(3)})`:`rgb(${Math.round(t*255)},${Math.round(i*255)},${Math.round(s*255)})`}offsetHSL(e,t,i){return this.getHSL(as),this.setHSL(as.h+e,as.s+t,as.l+i)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,i){return this.r=e.r+(t.r-e.r)*i,this.g=e.g+(t.g-e.g)*i,this.b=e.b+(t.b-e.b)*i,this}lerpHSL(e,t){this.getHSL(as),e.getHSL(Pa);let i=Ao(as.h,Pa.h,t),s=Ao(as.s,Pa.s,t),r=Ao(as.l,Pa.l,t);return this.setHSL(i,s,r),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){let t=this.r,i=this.g,s=this.b,r=e.elements;return this.r=r[0]*t+r[3]*i+r[6]*s,this.g=r[1]*t+r[4]*i+r[7]*s,this.b=r[2]*t+r[5]*i+r[8]*s,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},vn=new ge;ge.NAMES=ap;var mg=0,Ri=class extends Ai{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:mg++}),this.uuid=Si(),this.name="",this.type="Material",this.blending=us,this.side=Ti,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=uh,this.blendDst=fh,this.blendEquation=Ls,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new ge(0,0,0),this.blendAlpha=0,this.depthFunc=$a,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=Yf,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=cr,this.stencilZFail=cr,this.stencilZPass=cr,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBuild(){}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(let t in e){let i=e[t];if(i===void 0){console.warn(`THREE.Material: parameter '${t}' has value of undefined.`);continue}let s=this[t];if(s===void 0){console.warn(`THREE.Material: '${t}' is not a property of THREE.${this.type}.`);continue}s&&s.isColor?s.set(i):s&&s.isVector3&&i&&i.isVector3?s.copy(i):this[t]=i}}toJSON(e){let t=e===void 0||typeof e=="string";t&&(e={textures:{},images:{}});let i={metadata:{version:4.6,type:"Material",generator:"Material.toJSON"}};i.uuid=this.uuid,i.type=this.type,this.name!==""&&(i.name=this.name),this.color&&this.color.isColor&&(i.color=this.color.getHex()),this.roughness!==void 0&&(i.roughness=this.roughness),this.metalness!==void 0&&(i.metalness=this.metalness),this.sheen!==void 0&&(i.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(i.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(i.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(i.emissive=this.emissive.getHex()),this.emissiveIntensity&&this.emissiveIntensity!==1&&(i.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(i.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(i.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(i.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(i.shininess=this.shininess),this.clearcoat!==void 0&&(i.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(i.clearcoatRoughness=this.clearcoatRoughness),this.clearcoatMap&&this.clearcoatMap.isTexture&&(i.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(i.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(i.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,i.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.iridescence!==void 0&&(i.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(i.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessRange!==void 0&&(i.iridescenceThicknessRange=this.iridescenceThicknessRange),this.iridescenceMap&&this.iridescenceMap.isTexture&&(i.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(i.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(i.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(i.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(i.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(i.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(i.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(i.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(i.lightMap=this.lightMap.toJSON(e).uuid,i.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(i.aoMap=this.aoMap.toJSON(e).uuid,i.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(i.bumpMap=this.bumpMap.toJSON(e).uuid,i.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(i.normalMap=this.normalMap.toJSON(e).uuid,i.normalMapType=this.normalMapType,i.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(i.displacementMap=this.displacementMap.toJSON(e).uuid,i.displacementScale=this.displacementScale,i.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(i.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(i.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(i.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(i.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(i.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(i.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(i.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(i.combine=this.combine)),this.envMapIntensity!==void 0&&(i.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(i.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(i.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(i.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(i.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(i.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(i.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(i.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&this.attenuationDistance!==1/0&&(i.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(i.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(i.size=this.size),this.shadowSide!==null&&(i.shadowSide=this.shadowSide),this.sizeAttenuation!==void 0&&(i.sizeAttenuation=this.sizeAttenuation),this.blending!==us&&(i.blending=this.blending),this.side!==Ti&&(i.side=this.side),this.vertexColors===!0&&(i.vertexColors=!0),this.opacity<1&&(i.opacity=this.opacity),this.transparent===!0&&(i.transparent=!0),this.blendSrc!==uh&&(i.blendSrc=this.blendSrc),this.blendDst!==fh&&(i.blendDst=this.blendDst),this.blendEquation!==Ls&&(i.blendEquation=this.blendEquation),this.blendSrcAlpha!==null&&(i.blendSrcAlpha=this.blendSrcAlpha),this.blendDstAlpha!==null&&(i.blendDstAlpha=this.blendDstAlpha),this.blendEquationAlpha!==null&&(i.blendEquationAlpha=this.blendEquationAlpha),this.blendColor&&this.blendColor.isColor&&(i.blendColor=this.blendColor.getHex()),this.blendAlpha!==0&&(i.blendAlpha=this.blendAlpha),this.depthFunc!==$a&&(i.depthFunc=this.depthFunc),this.depthTest===!1&&(i.depthTest=this.depthTest),this.depthWrite===!1&&(i.depthWrite=this.depthWrite),this.colorWrite===!1&&(i.colorWrite=this.colorWrite),this.stencilWriteMask!==255&&(i.stencilWriteMask=this.stencilWriteMask),this.stencilFunc!==Yf&&(i.stencilFunc=this.stencilFunc),this.stencilRef!==0&&(i.stencilRef=this.stencilRef),this.stencilFuncMask!==255&&(i.stencilFuncMask=this.stencilFuncMask),this.stencilFail!==cr&&(i.stencilFail=this.stencilFail),this.stencilZFail!==cr&&(i.stencilZFail=this.stencilZFail),this.stencilZPass!==cr&&(i.stencilZPass=this.stencilZPass),this.stencilWrite===!0&&(i.stencilWrite=this.stencilWrite),this.rotation!==void 0&&this.rotation!==0&&(i.rotation=this.rotation),this.polygonOffset===!0&&(i.polygonOffset=!0),this.polygonOffsetFactor!==0&&(i.polygonOffsetFactor=this.polygonOffsetFactor),this.polygonOffsetUnits!==0&&(i.polygonOffsetUnits=this.polygonOffsetUnits),this.linewidth!==void 0&&this.linewidth!==1&&(i.linewidth=this.linewidth),this.dashSize!==void 0&&(i.dashSize=this.dashSize),this.gapSize!==void 0&&(i.gapSize=this.gapSize),this.scale!==void 0&&(i.scale=this.scale),this.dithering===!0&&(i.dithering=!0),this.alphaTest>0&&(i.alphaTest=this.alphaTest),this.alphaHash===!0&&(i.alphaHash=!0),this.alphaToCoverage===!0&&(i.alphaToCoverage=!0),this.premultipliedAlpha===!0&&(i.premultipliedAlpha=!0),this.forceSinglePass===!0&&(i.forceSinglePass=!0),this.wireframe===!0&&(i.wireframe=!0),this.wireframeLinewidth>1&&(i.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!=="round"&&(i.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!=="round"&&(i.wireframeLinejoin=this.wireframeLinejoin),this.flatShading===!0&&(i.flatShading=!0),this.visible===!1&&(i.visible=!1),this.toneMapped===!1&&(i.toneMapped=!1),this.fog===!1&&(i.fog=!1),Object.keys(this.userData).length>0&&(i.userData=this.userData);function s(r){let o=[];for(let a in r){let l=r[a];delete l.metadata,o.push(l)}return o}if(t){let r=s(e.textures),o=s(e.images);r.length>0&&(i.textures=r),o.length>0&&(i.images=o)}return i}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;let t=e.clippingPlanes,i=null;if(t!==null){let s=t.length;i=new Array(s);for(let r=0;r!==s;++r)i[r]=t[r].clone()}return this.clippingPlanes=i,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(e){e===!0&&this.version++}},Zt=class extends Ri{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new ge(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.combine=Zd,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}};var qt=new x,Ia=new j,bn=class{constructor(e,t,i=!1){if(Array.isArray(e))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,this.name="",this.array=e,this.itemSize=t,this.count=e!==void 0?e.length/t:0,this.normalized=i,this.usage=gh,this._updateRange={offset:0,count:-1},this.updateRanges=[],this.gpuType=cs,this.version=0}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}get updateRange(){return console.warn("THREE.BufferAttribute: updateRange() is deprecated and will be removed in r169. Use addUpdateRange() instead."),this._updateRange}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this}copyAt(e,t,i){e*=this.itemSize,i*=t.itemSize;for(let s=0,r=this.itemSize;s<r;s++)this.array[e+s]=t.array[i+s];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,i=this.count;t<i;t++)Ia.fromBufferAttribute(this,t),Ia.applyMatrix3(e),this.setXY(t,Ia.x,Ia.y);else if(this.itemSize===3)for(let t=0,i=this.count;t<i;t++)qt.fromBufferAttribute(this,t),qt.applyMatrix3(e),this.setXYZ(t,qt.x,qt.y,qt.z);return this}applyMatrix4(e){for(let t=0,i=this.count;t<i;t++)qt.fromBufferAttribute(this,t),qt.applyMatrix4(e),this.setXYZ(t,qt.x,qt.y,qt.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)qt.fromBufferAttribute(this,t),qt.applyNormalMatrix(e),this.setXYZ(t,qt.x,qt.y,qt.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)qt.fromBufferAttribute(this,t),qt.transformDirection(e),this.setXYZ(t,qt.x,qt.y,qt.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let i=this.array[e*this.itemSize+t];return this.normalized&&(i=Mi(i,this.array)),i}setComponent(e,t,i){return this.normalized&&(i=At(i,this.array)),this.array[e*this.itemSize+t]=i,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=Mi(t,this.array)),t}setX(e,t){return this.normalized&&(t=At(t,this.array)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=Mi(t,this.array)),t}setY(e,t){return this.normalized&&(t=At(t,this.array)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=Mi(t,this.array)),t}setZ(e,t){return this.normalized&&(t=At(t,this.array)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=Mi(t,this.array)),t}setW(e,t){return this.normalized&&(t=At(t,this.array)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,i){return e*=this.itemSize,this.normalized&&(t=At(t,this.array),i=At(i,this.array)),this.array[e+0]=t,this.array[e+1]=i,this}setXYZ(e,t,i,s){return e*=this.itemSize,this.normalized&&(t=At(t,this.array),i=At(i,this.array),s=At(s,this.array)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this}setXYZW(e,t,i,s,r){return e*=this.itemSize,this.normalized&&(t=At(t,this.array),i=At(i,this.array),s=At(s,this.array),r=At(r,this.array)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this.array[e+3]=r,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return this.name!==""&&(e.name=this.name),this.usage!==gh&&(e.usage=this.usage),e}};var hl=class extends bn{constructor(e,t,i){super(new Uint16Array(e),t,i)}};var ul=class extends bn{constructor(e,t,i){super(new Uint32Array(e),t,i)}};var et=class extends bn{constructor(e,t,i){super(new Float32Array(e),t,i)}};var gg=0,$n=new Rt,Kc=new fn,_r=new x,Bn=new Wi,bo=new Wi,an=new x,Ut=class n extends Ai{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:gg++}),this.uuid=Si(),this.name="",this.type="BufferGeometry",this.index=null,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={}}getIndex(){return this.index}setIndex(e){return Array.isArray(e)?this.index=new(op(e)?ul:hl)(e,1):this.index=e,this}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,i=0){this.groups.push({start:e,count:t,materialIndex:i})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){let t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);let i=this.attributes.normal;if(i!==void 0){let r=new ht().getNormalMatrix(e);i.applyNormalMatrix(r),i.needsUpdate=!0}let s=this.attributes.tangent;return s!==void 0&&(s.transformDirection(e),s.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}applyQuaternion(e){return $n.makeRotationFromQuaternion(e),this.applyMatrix4($n),this}rotateX(e){return $n.makeRotationX(e),this.applyMatrix4($n),this}rotateY(e){return $n.makeRotationY(e),this.applyMatrix4($n),this}rotateZ(e){return $n.makeRotationZ(e),this.applyMatrix4($n),this}translate(e,t,i){return $n.makeTranslation(e,t,i),this.applyMatrix4($n),this}scale(e,t,i){return $n.makeScale(e,t,i),this.applyMatrix4($n),this}lookAt(e){return Kc.lookAt(e),Kc.updateMatrix(),this.applyMatrix4(Kc.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(_r).negate(),this.translate(_r.x,_r.y,_r.z),this}setFromPoints(e){let t=[];for(let i=0,s=e.length;i<s;i++){let r=e[i];t.push(r.x,r.y,r.z||0)}return this.setAttribute("position",new et(t,3)),this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new Wi);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error('THREE.BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box. Alternatively set "mesh.frustumCulled" to "false".',this),this.boundingBox.set(new x(-1/0,-1/0,-1/0),new x(1/0,1/0,1/0));return}if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let i=0,s=t.length;i<s;i++){let r=t[i];Bn.setFromBufferAttribute(r),this.morphTargetsRelative?(an.addVectors(this.boundingBox.min,Bn.min),this.boundingBox.expandByPoint(an),an.addVectors(this.boundingBox.max,Bn.max),this.boundingBox.expandByPoint(an)):(this.boundingBox.expandByPoint(Bn.min),this.boundingBox.expandByPoint(Bn.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&console.error('THREE.BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new Or);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error('THREE.BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere. Alternatively set "mesh.frustumCulled" to "false".',this),this.boundingSphere.set(new x,1/0);return}if(e){let i=this.boundingSphere.center;if(Bn.setFromBufferAttribute(e),t)for(let r=0,o=t.length;r<o;r++){let a=t[r];bo.setFromBufferAttribute(a),this.morphTargetsRelative?(an.addVectors(Bn.min,bo.min),Bn.expandByPoint(an),an.addVectors(Bn.max,bo.max),Bn.expandByPoint(an)):(Bn.expandByPoint(bo.min),Bn.expandByPoint(bo.max))}Bn.getCenter(i);let s=0;for(let r=0,o=e.count;r<o;r++)an.fromBufferAttribute(e,r),s=Math.max(s,i.distanceToSquared(an));if(t)for(let r=0,o=t.length;r<o;r++){let a=t[r],l=this.morphTargetsRelative;for(let c=0,h=a.count;c<h;c++)an.fromBufferAttribute(a,c),l&&(_r.fromBufferAttribute(e,c),an.add(_r)),s=Math.max(s,i.distanceToSquared(an))}this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius)&&console.error('THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){let e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){console.error("THREE.BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}let i=e.array,s=t.position.array,r=t.normal.array,o=t.uv.array,a=s.length/3;this.hasAttribute("tangent")===!1&&this.setAttribute("tangent",new bn(new Float32Array(4*a),4));let l=this.getAttribute("tangent").array,c=[],h=[];for(let v=0;v<a;v++)c[v]=new x,h[v]=new x;let f=new x,u=new x,d=new x,g=new j,y=new j,p=new j,m=new x,b=new x;function _(v,I,z){f.fromArray(s,v*3),u.fromArray(s,I*3),d.fromArray(s,z*3),g.fromArray(o,v*2),y.fromArray(o,I*2),p.fromArray(o,z*2),u.sub(f),d.sub(f),y.sub(g),p.sub(g);let W=1/(y.x*p.y-p.x*y.y);isFinite(W)&&(m.copy(u).multiplyScalar(p.y).addScaledVector(d,-y.y).multiplyScalar(W),b.copy(d).multiplyScalar(y.x).addScaledVector(u,-p.x).multiplyScalar(W),c[v].add(m),c[I].add(m),c[z].add(m),h[v].add(b),h[I].add(b),h[z].add(b))}let E=this.groups;E.length===0&&(E=[{start:0,count:i.length}]);for(let v=0,I=E.length;v<I;++v){let z=E[v],W=z.start,R=z.count;for(let B=W,H=W+R;B<H;B+=3)_(i[B+0],i[B+1],i[B+2])}let U=new x,L=new x,w=new x,D=new x;function M(v){w.fromArray(r,v*3),D.copy(w);let I=c[v];U.copy(I),U.sub(w.multiplyScalar(w.dot(I))).normalize(),L.crossVectors(D,I);let W=L.dot(h[v])<0?-1:1;l[v*4]=U.x,l[v*4+1]=U.y,l[v*4+2]=U.z,l[v*4+3]=W}for(let v=0,I=E.length;v<I;++v){let z=E[v],W=z.start,R=z.count;for(let B=W,H=W+R;B<H;B+=3)M(i[B+0]),M(i[B+1]),M(i[B+2])}}computeVertexNormals(){let e=this.index,t=this.getAttribute("position");if(t!==void 0){let i=this.getAttribute("normal");if(i===void 0)i=new bn(new Float32Array(t.count*3),3),this.setAttribute("normal",i);else for(let u=0,d=i.count;u<d;u++)i.setXYZ(u,0,0,0);let s=new x,r=new x,o=new x,a=new x,l=new x,c=new x,h=new x,f=new x;if(e)for(let u=0,d=e.count;u<d;u+=3){let g=e.getX(u+0),y=e.getX(u+1),p=e.getX(u+2);s.fromBufferAttribute(t,g),r.fromBufferAttribute(t,y),o.fromBufferAttribute(t,p),h.subVectors(o,r),f.subVectors(s,r),h.cross(f),a.fromBufferAttribute(i,g),l.fromBufferAttribute(i,y),c.fromBufferAttribute(i,p),a.add(h),l.add(h),c.add(h),i.setXYZ(g,a.x,a.y,a.z),i.setXYZ(y,l.x,l.y,l.z),i.setXYZ(p,c.x,c.y,c.z)}else for(let u=0,d=t.count;u<d;u+=3)s.fromBufferAttribute(t,u+0),r.fromBufferAttribute(t,u+1),o.fromBufferAttribute(t,u+2),h.subVectors(o,r),f.subVectors(s,r),h.cross(f),i.setXYZ(u+0,h.x,h.y,h.z),i.setXYZ(u+1,h.x,h.y,h.z),i.setXYZ(u+2,h.x,h.y,h.z);this.normalizeNormals(),i.needsUpdate=!0}}normalizeNormals(){let e=this.attributes.normal;for(let t=0,i=e.count;t<i;t++)an.fromBufferAttribute(e,t),an.normalize(),e.setXYZ(t,an.x,an.y,an.z)}toNonIndexed(){function e(a,l){let c=a.array,h=a.itemSize,f=a.normalized,u=new c.constructor(l.length*h),d=0,g=0;for(let y=0,p=l.length;y<p;y++){a.isInterleavedBufferAttribute?d=l[y]*a.data.stride+a.offset:d=l[y]*h;for(let m=0;m<h;m++)u[g++]=c[d++]}return new bn(u,h,f)}if(this.index===null)return console.warn("THREE.BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;let t=new n,i=this.index.array,s=this.attributes;for(let a in s){let l=s[a],c=e(l,i);t.setAttribute(a,c)}let r=this.morphAttributes;for(let a in r){let l=[],c=r[a];for(let h=0,f=c.length;h<f;h++){let u=c[h],d=e(u,i);l.push(d)}t.morphAttributes[a]=l}t.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;for(let a=0,l=o.length;a<l;a++){let c=o[a];t.addGroup(c.start,c.count,c.materialIndex)}return t}toJSON(){let e={metadata:{version:4.6,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(e.uuid=this.uuid,e.type=this.type,this.name!==""&&(e.name=this.name),Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0){let l=this.parameters;for(let c in l)l[c]!==void 0&&(e[c]=l[c]);return e}e.data={attributes:{}};let t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});let i=this.attributes;for(let l in i){let c=i[l];e.data.attributes[l]=c.toJSON(e.data)}let s={},r=!1;for(let l in this.morphAttributes){let c=this.morphAttributes[l],h=[];for(let f=0,u=c.length;f<u;f++){let d=c[f];h.push(d.toJSON(e.data))}h.length>0&&(s[l]=h,r=!0)}r&&(e.data.morphAttributes=s,e.data.morphTargetsRelative=this.morphTargetsRelative);let o=this.groups;o.length>0&&(e.data.groups=JSON.parse(JSON.stringify(o)));let a=this.boundingSphere;return a!==null&&(e.data.boundingSphere={center:a.center.toArray(),radius:a.radius}),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let t={};this.name=e.name;let i=e.index;i!==null&&this.setIndex(i.clone(t));let s=e.attributes;for(let c in s){let h=s[c];this.setAttribute(c,h.clone(t))}let r=e.morphAttributes;for(let c in r){let h=[],f=r[c];for(let u=0,d=f.length;u<d;u++)h.push(f[u].clone(t));this.morphAttributes[c]=h}this.morphTargetsRelative=e.morphTargetsRelative;let o=e.groups;for(let c=0,h=o.length;c<h;c++){let f=o[c];this.addGroup(f.start,f.count,f.materialIndex)}let a=e.boundingBox;a!==null&&(this.boundingBox=a.clone());let l=e.boundingSphere;return l!==null&&(this.boundingSphere=l.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this}dispose(){this.dispatchEvent({type:"dispose"})}},ad=new Rt,Cs=new Fs,La=new Or,ld=new x,vr=new x,xr=new x,br=new x,$c=new x,Da=new x,Ua=new j,Na=new j,za=new j,cd=new x,hd=new x,ud=new x,Oa=new x,Fa=new x,it=class extends fn{constructor(e=new Ut,t=new Zt){super(),this.isMesh=!0,this.type="Mesh",this.geometry=e,this.material=t,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0&&(this.morphTargetInfluences=e.morphTargetInfluences.slice()),e.morphTargetDictionary!==void 0&&(this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary)),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}getVertexPosition(e,t){let i=this.geometry,s=i.attributes.position,r=i.morphAttributes.position,o=i.morphTargetsRelative;t.fromBufferAttribute(s,e);let a=this.morphTargetInfluences;if(r&&a){Da.set(0,0,0);for(let l=0,c=r.length;l<c;l++){let h=a[l],f=r[l];h!==0&&($c.fromBufferAttribute(f,e),o?Da.addScaledVector($c,h):Da.addScaledVector($c.sub(t),h))}t.add(Da)}return t}raycast(e,t){let i=this.geometry,s=this.material,r=this.matrixWorld;s!==void 0&&(i.boundingSphere===null&&i.computeBoundingSphere(),La.copy(i.boundingSphere),La.applyMatrix4(r),Cs.copy(e.ray).recast(e.near),!(La.containsPoint(Cs.origin)===!1&&(Cs.intersectSphere(La,ld)===null||Cs.origin.distanceToSquared(ld)>(e.far-e.near)**2))&&(ad.copy(r).invert(),Cs.copy(e.ray).applyMatrix4(ad),!(i.boundingBox!==null&&Cs.intersectsBox(i.boundingBox)===!1)&&this._computeIntersections(e,t,Cs)))}_computeIntersections(e,t,i){let s,r=this.geometry,o=this.material,a=r.index,l=r.attributes.position,c=r.attributes.uv,h=r.attributes.uv1,f=r.attributes.normal,u=r.groups,d=r.drawRange;if(a!==null)if(Array.isArray(o))for(let g=0,y=u.length;g<y;g++){let p=u[g],m=o[p.materialIndex],b=Math.max(p.start,d.start),_=Math.min(a.count,Math.min(p.start+p.count,d.start+d.count));for(let E=b,U=_;E<U;E+=3){let L=a.getX(E),w=a.getX(E+1),D=a.getX(E+2);s=ka(this,m,e,i,c,h,f,L,w,D),s&&(s.faceIndex=Math.floor(E/3),s.face.materialIndex=p.materialIndex,t.push(s))}}else{let g=Math.max(0,d.start),y=Math.min(a.count,d.start+d.count);for(let p=g,m=y;p<m;p+=3){let b=a.getX(p),_=a.getX(p+1),E=a.getX(p+2);s=ka(this,o,e,i,c,h,f,b,_,E),s&&(s.faceIndex=Math.floor(p/3),t.push(s))}}else if(l!==void 0)if(Array.isArray(o))for(let g=0,y=u.length;g<y;g++){let p=u[g],m=o[p.materialIndex],b=Math.max(p.start,d.start),_=Math.min(l.count,Math.min(p.start+p.count,d.start+d.count));for(let E=b,U=_;E<U;E+=3){let L=E,w=E+1,D=E+2;s=ka(this,m,e,i,c,h,f,L,w,D),s&&(s.faceIndex=Math.floor(E/3),s.face.materialIndex=p.materialIndex,t.push(s))}}else{let g=Math.max(0,d.start),y=Math.min(l.count,d.start+d.count);for(let p=g,m=y;p<m;p+=3){let b=p,_=p+1,E=p+2;s=ka(this,o,e,i,c,h,f,b,_,E),s&&(s.faceIndex=Math.floor(p/3),t.push(s))}}}};function yg(n,e,t,i,s,r,o,a){let l;if(e.side===jt?l=i.intersectTriangle(o,r,s,!0,a):l=i.intersectTriangle(s,r,o,e.side===Ti,a),l===null)return null;Fa.copy(a),Fa.applyMatrix4(n.matrixWorld);let c=t.ray.origin.distanceTo(Fa);return c<t.near||c>t.far?null:{distance:c,point:Fa.clone(),object:n}}function ka(n,e,t,i,s,r,o,a,l,c){n.getVertexPosition(a,vr),n.getVertexPosition(l,xr),n.getVertexPosition(c,br);let h=yg(n,e,t,i,vr,xr,br,Oa);if(h){s&&(Ua.fromBufferAttribute(s,a),Na.fromBufferAttribute(s,l),za.fromBufferAttribute(s,c),h.uv=Us.getInterpolation(Oa,vr,xr,br,Ua,Na,za,new j)),r&&(Ua.fromBufferAttribute(r,a),Na.fromBufferAttribute(r,l),za.fromBufferAttribute(r,c),h.uv1=Us.getInterpolation(Oa,vr,xr,br,Ua,Na,za,new j),h.uv2=h.uv1),o&&(cd.fromBufferAttribute(o,a),hd.fromBufferAttribute(o,l),ud.fromBufferAttribute(o,c),h.normal=Us.getInterpolation(Oa,vr,xr,br,cd,hd,ud,new x),h.normal.dot(i.direction)>0&&h.normal.multiplyScalar(-1));let f={a,b:l,c,normal:new x,materialIndex:0};Us.getNormal(vr,xr,br,f.normal),h.face=f}return h}var ei=class n extends Ut{constructor(e=1,t=1,i=1,s=1,r=1,o=1){super(),this.type="BoxGeometry",this.parameters={width:e,height:t,depth:i,widthSegments:s,heightSegments:r,depthSegments:o};let a=this;s=Math.floor(s),r=Math.floor(r),o=Math.floor(o);let l=[],c=[],h=[],f=[],u=0,d=0;g("z","y","x",-1,-1,i,t,e,o,r,0),g("z","y","x",1,-1,i,t,-e,o,r,1),g("x","z","y",1,1,e,i,t,s,o,2),g("x","z","y",1,-1,e,i,-t,s,o,3),g("x","y","z",1,-1,e,t,i,s,r,4),g("x","y","z",-1,-1,e,t,-i,s,r,5),this.setIndex(l),this.setAttribute("position",new et(c,3)),this.setAttribute("normal",new et(h,3)),this.setAttribute("uv",new et(f,2));function g(y,p,m,b,_,E,U,L,w,D,M){let v=E/w,I=U/D,z=E/2,W=U/2,R=L/2,B=w+1,H=D+1,Y=0,Q=0,$=new x;for(let re=0;re<H;re++){let ae=re*I-W;for(let pe=0;pe<B;pe++){let q=pe*v-z;$[y]=q*b,$[p]=ae*_,$[m]=R,c.push($.x,$.y,$.z),$[y]=0,$[p]=0,$[m]=L>0?1:-1,h.push($.x,$.y,$.z),f.push(pe/w),f.push(1-re/D),Y+=1}}for(let re=0;re<D;re++)for(let ae=0;ae<w;ae++){let pe=u+ae+B*re,q=u+ae+B*(re+1),ie=u+(ae+1)+B*(re+1),Ee=u+(ae+1)+B*re;l.push(pe,q,Ee),l.push(q,ie,Ee),Q+=6}a.addGroup(d,Q,M),d+=Q,u+=Y}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.depth,e.widthSegments,e.heightSegments,e.depthSegments)}};function Fr(n){let e={};for(let t in n){e[t]={};for(let i in n[t]){let s=n[t][i];s&&(s.isColor||s.isMatrix3||s.isMatrix4||s.isVector2||s.isVector3||s.isVector4||s.isTexture||s.isQuaternion)?s.isRenderTargetTexture?(console.warn("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),e[t][i]=null):e[t][i]=s.clone():Array.isArray(s)?e[t][i]=s.slice():e[t][i]=s}}return e}function Cn(n){let e={};for(let t=0;t<n.length;t++){let i=Fr(n[t]);for(let s in i)e[s]=i[s]}return e}function _g(n){let e=[];for(let t=0;t<n.length;t++)e.push(n[t].clone());return e}function lp(n){return n.getRenderTarget()===null?n.outputColorSpace:Et.workingColorSpace}var ys={clone:Fr,merge:Cn},vg=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,xg=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,Jt=class extends Ri{constructor(e){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=vg,this.fragmentShader=xg,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={derivatives:!1,fragDepth:!1,drawBuffers:!1,shaderTextureLOD:!1,clipCullDistance:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=Fr(e.uniforms),this.uniformsGroups=_g(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this}toJSON(e){let t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(let s in this.uniforms){let o=this.uniforms[s].value;o&&o.isTexture?t.uniforms[s]={type:"t",value:o.toJSON(e).uuid}:o&&o.isColor?t.uniforms[s]={type:"c",value:o.getHex()}:o&&o.isVector2?t.uniforms[s]={type:"v2",value:o.toArray()}:o&&o.isVector3?t.uniforms[s]={type:"v3",value:o.toArray()}:o&&o.isVector4?t.uniforms[s]={type:"v4",value:o.toArray()}:o&&o.isMatrix3?t.uniforms[s]={type:"m3",value:o.toArray()}:o&&o.isMatrix4?t.uniforms[s]={type:"m4",value:o.toArray()}:t.uniforms[s]={value:o}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;let i={};for(let s in this.extensions)this.extensions[s]===!0&&(i[s]=!0);return Object.keys(i).length>0&&(t.extensions=i),t}},fl=class extends fn{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new Rt,this.projectionMatrix=new Rt,this.projectionMatrixInverse=new Rt,this.coordinateSystem=Vi}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorldInverse.copy(this.matrixWorld).invert()}updateWorldMatrix(e,t){super.updateWorldMatrix(e,t),this.matrixWorldInverse.copy(this.matrixWorld).invert()}clone(){return new this.constructor().copy(this)}},xn=class extends fl{constructor(e=50,t=1,i=.1,s=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=e,this.zoom=1,this.near=i,this.far=s,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){let t=.5*this.getFilmHeight()/e;this.fov=Uo*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){let e=Math.tan(wo*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return Uo*2*Math.atan(Math.tan(wo*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}setViewOffset(e,t,i,s,r,o){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=this.near,t=e*Math.tan(wo*.5*this.fov)/this.zoom,i=2*t,s=this.aspect*i,r=-.5*s,o=this.view;if(this.view!==null&&this.view.enabled){let l=o.fullWidth,c=o.fullHeight;r+=o.offsetX*s/l,t-=o.offsetY*i/c,s*=o.width/l,i*=o.height/c}let a=this.filmOffset;a!==0&&(r+=e*a/this.getFilmWidth()),this.projectionMatrix.makePerspective(r,r+s,t,t-i,e,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}},Mr=-90,Er=1,bh=class extends fn{constructor(e,t,i){super(),this.type="CubeCamera",this.renderTarget=i,this.coordinateSystem=null,this.activeMipmapLevel=0;let s=new xn(Mr,Er,e,t);s.layers=this.layers,this.add(s);let r=new xn(Mr,Er,e,t);r.layers=this.layers,this.add(r);let o=new xn(Mr,Er,e,t);o.layers=this.layers,this.add(o);let a=new xn(Mr,Er,e,t);a.layers=this.layers,this.add(a);let l=new xn(Mr,Er,e,t);l.layers=this.layers,this.add(l);let c=new xn(Mr,Er,e,t);c.layers=this.layers,this.add(c)}updateCoordinateSystem(){let e=this.coordinateSystem,t=this.children.concat(),[i,s,r,o,a,l]=t;for(let c of t)this.remove(c);if(e===Vi)i.up.set(0,1,0),i.lookAt(1,0,0),s.up.set(0,1,0),s.lookAt(-1,0,0),r.up.set(0,0,-1),r.lookAt(0,1,0),o.up.set(0,0,1),o.lookAt(0,-1,0),a.up.set(0,1,0),a.lookAt(0,0,1),l.up.set(0,1,0),l.lookAt(0,0,-1);else if(e===il)i.up.set(0,-1,0),i.lookAt(-1,0,0),s.up.set(0,-1,0),s.lookAt(1,0,0),r.up.set(0,0,1),r.lookAt(0,1,0),o.up.set(0,0,-1),o.lookAt(0,-1,0),a.up.set(0,-1,0),a.lookAt(0,0,1),l.up.set(0,-1,0),l.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+e);for(let c of t)this.add(c),c.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();let{renderTarget:i,activeMipmapLevel:s}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());let[r,o,a,l,c,h]=this.children,f=e.getRenderTarget(),u=e.getActiveCubeFace(),d=e.getActiveMipmapLevel(),g=e.xr.enabled;e.xr.enabled=!1;let y=i.texture.generateMipmaps;i.texture.generateMipmaps=!1,e.setRenderTarget(i,0,s),e.render(t,r),e.setRenderTarget(i,1,s),e.render(t,o),e.setRenderTarget(i,2,s),e.render(t,a),e.setRenderTarget(i,3,s),e.render(t,l),e.setRenderTarget(i,4,s),e.render(t,c),i.texture.generateMipmaps=y,e.setRenderTarget(i,5,s),e.render(t,h),e.setRenderTarget(f,u,d),e.xr.enabled=g,i.texture.needsPMREMUpdate=!0}},dl=class extends Qn{constructor(e,t,i,s,r,o,a,l,c,h){e=e!==void 0?e:[],t=t!==void 0?t:Ur,super(e,t,i,s,r,o,a,l,c,h),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}},Mh=class extends hn{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;let i={width:e,height:e,depth:1},s=[i,i,i,i,i,i];t.encoding!==void 0&&(Ro("THREE.WebGLCubeRenderTarget: option.encoding has been replaced by option.colorSpace."),t.colorSpace=t.encoding===Os?Ht:Dn),this.texture=new dl(s,t.mapping,t.wrapS,t.wrapT,t.magFilter,t.minFilter,t.format,t.type,t.anisotropy,t.colorSpace),this.texture.isRenderTargetTexture=!0,this.texture.generateMipmaps=t.generateMipmaps!==void 0?t.generateMipmaps:!1,this.texture.minFilter=t.minFilter!==void 0?t.minFilter:jn}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;let i={uniforms:{tEquirect:{value:null}},vertexShader:`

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
			`},s=new ei(5,5,5),r=new Jt({name:"CubemapFromEquirect",uniforms:Fr(i.uniforms),vertexShader:i.vertexShader,fragmentShader:i.fragmentShader,side:jt,blending:Ei});r.uniforms.tEquirect.value=t;let o=new it(s,r),a=t.minFilter;return t.minFilter===Do&&(t.minFilter=jn),new bh(1,10,this).update(e,o),t.minFilter=a,o.geometry.dispose(),o.material.dispose(),this}clear(e,t,i,s){let r=e.getRenderTarget();for(let o=0;o<6;o++)e.setRenderTarget(this,o),e.clear(t,i,s);e.setRenderTarget(r)}},jc=new x,bg=new x,Mg=new ht,Hn=class{constructor(e=new x(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,i,s){return this.normal.set(e,t,i),this.constant=s,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,i){let s=jc.subVectors(i,t).cross(bg.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(s,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){let e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t){let i=e.delta(jc),s=this.normal.dot(i);if(s===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;let r=-(e.start.dot(this.normal)+this.constant)/s;return r<0||r>1?null:t.copy(e.start).addScaledVector(i,r)}intersectsLine(e){let t=this.distanceToPoint(e.start),i=this.distanceToPoint(e.end);return t<0&&i>0||i<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){let i=t||Mg.getNormalMatrix(e),s=this.coplanarPoint(jc).applyMatrix4(e),r=this.normal.applyMatrix3(i).normalize();return this.constant=-s.dot(r),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}},Ps=new Or,Ba=new x,zo=class{constructor(e=new Hn,t=new Hn,i=new Hn,s=new Hn,r=new Hn,o=new Hn){this.planes=[e,t,i,s,r,o]}set(e,t,i,s,r,o){let a=this.planes;return a[0].copy(e),a[1].copy(t),a[2].copy(i),a[3].copy(s),a[4].copy(r),a[5].copy(o),this}copy(e){let t=this.planes;for(let i=0;i<6;i++)t[i].copy(e.planes[i]);return this}setFromProjectionMatrix(e,t=Vi){let i=this.planes,s=e.elements,r=s[0],o=s[1],a=s[2],l=s[3],c=s[4],h=s[5],f=s[6],u=s[7],d=s[8],g=s[9],y=s[10],p=s[11],m=s[12],b=s[13],_=s[14],E=s[15];if(i[0].setComponents(l-r,u-c,p-d,E-m).normalize(),i[1].setComponents(l+r,u+c,p+d,E+m).normalize(),i[2].setComponents(l+o,u+h,p+g,E+b).normalize(),i[3].setComponents(l-o,u-h,p-g,E-b).normalize(),i[4].setComponents(l-a,u-f,p-y,E-_).normalize(),t===Vi)i[5].setComponents(l+a,u+f,p+y,E+_).normalize();else if(t===il)i[5].setComponents(a,f,y,_).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),Ps.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{let t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),Ps.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(Ps)}intersectsSprite(e){return Ps.center.set(0,0,0),Ps.radius=.7071067811865476,Ps.applyMatrix4(e.matrixWorld),this.intersectsSphere(Ps)}intersectsSphere(e){let t=this.planes,i=e.center,s=-e.radius;for(let r=0;r<6;r++)if(t[r].distanceToPoint(i)<s)return!1;return!0}intersectsBox(e){let t=this.planes;for(let i=0;i<6;i++){let s=t[i];if(Ba.x=s.normal.x>0?e.max.x:e.min.x,Ba.y=s.normal.y>0?e.max.y:e.min.y,Ba.z=s.normal.z>0?e.max.z:e.min.z,s.distanceToPoint(Ba)<0)return!1}return!0}containsPoint(e){let t=this.planes;for(let i=0;i<6;i++)if(t[i].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}};function cp(){let n=null,e=!1,t=null,i=null;function s(r,o){t(r,o),i=n.requestAnimationFrame(s)}return{start:function(){e!==!0&&t!==null&&(i=n.requestAnimationFrame(s),e=!0)},stop:function(){n.cancelAnimationFrame(i),e=!1},setAnimationLoop:function(r){t=r},setContext:function(r){n=r}}}function Eg(n,e){let t=e.isWebGL2,i=new WeakMap;function s(c,h){let f=c.array,u=c.usage,d=f.byteLength,g=n.createBuffer();n.bindBuffer(h,g),n.bufferData(h,f,u),c.onUploadCallback();let y;if(f instanceof Float32Array)y=n.FLOAT;else if(f instanceof Uint16Array)if(c.isFloat16BufferAttribute)if(t)y=n.HALF_FLOAT;else throw new Error("THREE.WebGLAttributes: Usage of Float16BufferAttribute requires WebGL2.");else y=n.UNSIGNED_SHORT;else if(f instanceof Int16Array)y=n.SHORT;else if(f instanceof Uint32Array)y=n.UNSIGNED_INT;else if(f instanceof Int32Array)y=n.INT;else if(f instanceof Int8Array)y=n.BYTE;else if(f instanceof Uint8Array)y=n.UNSIGNED_BYTE;else if(f instanceof Uint8ClampedArray)y=n.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+f);return{buffer:g,type:y,bytesPerElement:f.BYTES_PER_ELEMENT,version:c.version,size:d}}function r(c,h,f){let u=h.array,d=h._updateRange,g=h.updateRanges;if(n.bindBuffer(f,c),d.count===-1&&g.length===0&&n.bufferSubData(f,0,u),g.length!==0){for(let y=0,p=g.length;y<p;y++){let m=g[y];t?n.bufferSubData(f,m.start*u.BYTES_PER_ELEMENT,u,m.start,m.count):n.bufferSubData(f,m.start*u.BYTES_PER_ELEMENT,u.subarray(m.start,m.start+m.count))}h.clearUpdateRanges()}d.count!==-1&&(t?n.bufferSubData(f,d.offset*u.BYTES_PER_ELEMENT,u,d.offset,d.count):n.bufferSubData(f,d.offset*u.BYTES_PER_ELEMENT,u.subarray(d.offset,d.offset+d.count)),d.count=-1),h.onUploadCallback()}function o(c){return c.isInterleavedBufferAttribute&&(c=c.data),i.get(c)}function a(c){c.isInterleavedBufferAttribute&&(c=c.data);let h=i.get(c);h&&(n.deleteBuffer(h.buffer),i.delete(c))}function l(c,h){if(c.isGLBufferAttribute){let u=i.get(c);(!u||u.version<c.version)&&i.set(c,{buffer:c.buffer,type:c.type,bytesPerElement:c.elementSize,version:c.version});return}c.isInterleavedBufferAttribute&&(c=c.data);let f=i.get(c);if(f===void 0)i.set(c,s(c,h));else if(f.version<c.version){if(f.size!==c.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");r(f.buffer,c,h),f.version=c.version}}return{get:o,remove:a,update:l}}var Mn=class n extends Ut{constructor(e=1,t=1,i=1,s=1){super(),this.type="PlaneGeometry",this.parameters={width:e,height:t,widthSegments:i,heightSegments:s};let r=e/2,o=t/2,a=Math.floor(i),l=Math.floor(s),c=a+1,h=l+1,f=e/a,u=t/l,d=[],g=[],y=[],p=[];for(let m=0;m<h;m++){let b=m*u-o;for(let _=0;_<c;_++){let E=_*f-r;g.push(E,-b,0),y.push(0,0,1),p.push(_/a),p.push(1-m/l)}}for(let m=0;m<l;m++)for(let b=0;b<a;b++){let _=b+c*m,E=b+c*(m+1),U=b+1+c*(m+1),L=b+1+c*m;d.push(_,E,L),d.push(E,U,L)}this.setIndex(d),this.setAttribute("position",new et(g,3)),this.setAttribute("normal",new et(y,3)),this.setAttribute("uv",new et(p,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.widthSegments,e.heightSegments)}},Sg=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,Tg=`#ifdef USE_ALPHAHASH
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
#endif`,wg=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,Ag=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,Rg=`#ifdef USE_ALPHATEST
	if ( diffuseColor.a < alphaTest ) discard;
#endif`,Cg=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,Pg=`#ifdef USE_AOMAP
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
#endif`,Ig=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,Lg=`#ifdef USE_BATCHING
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
#endif`,Dg=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( batchId );
#endif`,Ug=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,Ng=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,zg=`float G_BlinnPhong_Implicit( ) {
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
} // validated`,Og=`#ifdef USE_IRIDESCENCE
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
#endif`,Fg=`#ifdef USE_BUMPMAP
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
#endif`,kg=`#if NUM_CLIPPING_PLANES > 0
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
#endif`,Bg=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,Hg=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,Vg=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,Gg=`#if defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#elif defined( USE_COLOR )
	diffuseColor.rgb *= vColor;
#endif`,Wg=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR )
	varying vec3 vColor;
#endif`,Xg=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
	varying vec3 vColor;
#endif`,qg=`#if defined( USE_COLOR_ALPHA )
	vColor = vec4( 1.0 );
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
	vColor = vec3( 1.0 );
#endif
#ifdef USE_COLOR
	vColor *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.xyz *= instanceColor.xyz;
#endif`,Yg=`#define PI 3.141592653589793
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
} // validated`,Zg=`#ifdef ENVMAP_TYPE_CUBE_UV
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
#endif`,Jg=`vec3 transformedNormal = objectNormal;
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
#endif`,Kg=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,$g=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,jg=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,Qg=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,ey="gl_FragColor = linearToOutputTexel( gl_FragColor );",ty=`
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
}`,ny=`#ifdef USE_ENVMAP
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
#endif`,iy=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform float flipEnvMap;
	#ifdef ENVMAP_TYPE_CUBE
		uniform samplerCube envMap;
	#else
		uniform sampler2D envMap;
	#endif
	
#endif`,sy=`#ifdef USE_ENVMAP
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
#endif`,ry=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,oy=`#ifdef USE_ENVMAP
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
#endif`,ay=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,ly=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,cy=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,hy=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,uy=`#ifdef USE_GRADIENTMAP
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
}`,fy=`#ifdef USE_LIGHTMAP
	vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
	vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
	reflectedLight.indirectDiffuse += lightMapIrradiance;
#endif`,dy=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,py=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,my=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,gy=`uniform bool receiveShadow;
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
#endif`,yy=`#ifdef USE_ENVMAP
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
#endif`,_y=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,vy=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,xy=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,by=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,My=`PhysicalMaterial material;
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
#endif`,Ey=`struct PhysicalMaterial {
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
}`,Sy=`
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
#endif`,Ty=`#if defined( RE_IndirectDiffuse )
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
#endif`,wy=`#if defined( RE_IndirectDiffuse )
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,Ay=`#if defined( USE_LOGDEPTHBUF ) && defined( USE_LOGDEPTHBUF_EXT )
	gl_FragDepthEXT = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,Ry=`#if defined( USE_LOGDEPTHBUF ) && defined( USE_LOGDEPTHBUF_EXT )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,Cy=`#ifdef USE_LOGDEPTHBUF
	#ifdef USE_LOGDEPTHBUF_EXT
		varying float vFragDepth;
		varying float vIsPerspective;
	#else
		uniform float logDepthBufFC;
	#endif
#endif`,Py=`#ifdef USE_LOGDEPTHBUF
	#ifdef USE_LOGDEPTHBUF_EXT
		vFragDepth = 1.0 + gl_Position.w;
		vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
	#else
		if ( isPerspectiveMatrix( projectionMatrix ) ) {
			gl_Position.z = log2( max( EPSILON, gl_Position.w + 1.0 ) ) * logDepthBufFC - 1.0;
			gl_Position.z *= gl_Position.w;
		}
	#endif
#endif`,Iy=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = vec4( mix( pow( sampledDiffuseColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), sampledDiffuseColor.rgb * 0.0773993808, vec3( lessThanEqual( sampledDiffuseColor.rgb, vec3( 0.04045 ) ) ) ), sampledDiffuseColor.w );
	
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,Ly=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,Dy=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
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
#endif`,Uy=`#if defined( USE_POINTS_UV )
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
#endif`,Ny=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,zy=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,Oy=`#if defined( USE_MORPHCOLORS ) && defined( MORPHTARGETS_TEXTURE )
	vColor *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,Fy=`#ifdef USE_MORPHNORMALS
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
#endif`,ky=`#ifdef USE_MORPHTARGETS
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
#endif`,By=`#ifdef USE_MORPHTARGETS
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
#endif`,Hy=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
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
vec3 nonPerturbedNormal = normal;`,Vy=`#ifdef USE_NORMALMAP_OBJECTSPACE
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
#endif`,Gy=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,Wy=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,Xy=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
	#endif
#endif`,qy=`#ifdef USE_NORMALMAP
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
#endif`,Yy=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,Zy=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,Jy=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,Ky=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,$y=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,jy=`vec3 packNormalToRGB( const in vec3 normal ) {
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
}`,Qy=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,e1=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,t1=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,n1=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,i1=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,s1=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,r1=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,o1=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,a1=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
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
#endif`,l1=`float getShadowMask() {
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
}`,c1=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,h1=`#ifdef USE_SKINNING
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
#endif`,u1=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,f1=`#ifdef USE_SKINNING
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
#endif`,d1=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,p1=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,m1=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,g1=`#ifndef saturate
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
vec3 CustomToneMapping( vec3 color ) { return color; }`,y1=`#ifdef USE_TRANSMISSION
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
#endif`,_1=`#ifdef USE_TRANSMISSION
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
#endif`,v1=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,x1=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,b1=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,M1=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,E1=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,S1=`uniform sampler2D t2D;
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
}`,T1=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,w1=`#ifdef ENVMAP_TYPE_CUBE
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
}`,A1=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,R1=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,C1=`#include <common>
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
}`,P1=`#if DEPTH_PACKING == 3200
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
}`,I1=`#define DISTANCE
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
}`,L1=`#define DISTANCE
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
}`,D1=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,U1=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,N1=`uniform float scale;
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
}`,z1=`uniform vec3 diffuse;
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
}`,O1=`#include <common>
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
}`,F1=`uniform vec3 diffuse;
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
}`,k1=`#define LAMBERT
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
}`,B1=`#define LAMBERT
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
}`,H1=`#define MATCAP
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
}`,V1=`#define MATCAP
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
}`,G1=`#define NORMAL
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
}`,W1=`#define NORMAL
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
}`,X1=`#define PHONG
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
}`,q1=`#define PHONG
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
}`,Y1=`#define STANDARD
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
}`,Z1=`#define STANDARD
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
}`,J1=`#define TOON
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
}`,K1=`#define TOON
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
}`,$1=`uniform float size;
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
}`,j1=`uniform vec3 diffuse;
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
}`,Q1=`#include <common>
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
}`,st={alphahash_fragment:Sg,alphahash_pars_fragment:Tg,alphamap_fragment:wg,alphamap_pars_fragment:Ag,alphatest_fragment:Rg,alphatest_pars_fragment:Cg,aomap_fragment:Pg,aomap_pars_fragment:Ig,batching_pars_vertex:Lg,batching_vertex:Dg,begin_vertex:Ug,beginnormal_vertex:Ng,bsdfs:zg,iridescence_fragment:Og,bumpmap_pars_fragment:Fg,clipping_planes_fragment:kg,clipping_planes_pars_fragment:Bg,clipping_planes_pars_vertex:Hg,clipping_planes_vertex:Vg,color_fragment:Gg,color_pars_fragment:Wg,color_pars_vertex:Xg,color_vertex:qg,common:Yg,cube_uv_reflection_fragment:Zg,defaultnormal_vertex:Jg,displacementmap_pars_vertex:Kg,displacementmap_vertex:$g,emissivemap_fragment:jg,emissivemap_pars_fragment:Qg,colorspace_fragment:ey,colorspace_pars_fragment:ty,envmap_fragment:ny,envmap_common_pars_fragment:iy,envmap_pars_fragment:sy,envmap_pars_vertex:ry,envmap_physical_pars_fragment:yy,envmap_vertex:oy,fog_vertex:ay,fog_pars_vertex:ly,fog_fragment:cy,fog_pars_fragment:hy,gradientmap_pars_fragment:uy,lightmap_fragment:fy,lightmap_pars_fragment:dy,lights_lambert_fragment:py,lights_lambert_pars_fragment:my,lights_pars_begin:gy,lights_toon_fragment:_y,lights_toon_pars_fragment:vy,lights_phong_fragment:xy,lights_phong_pars_fragment:by,lights_physical_fragment:My,lights_physical_pars_fragment:Ey,lights_fragment_begin:Sy,lights_fragment_maps:Ty,lights_fragment_end:wy,logdepthbuf_fragment:Ay,logdepthbuf_pars_fragment:Ry,logdepthbuf_pars_vertex:Cy,logdepthbuf_vertex:Py,map_fragment:Iy,map_pars_fragment:Ly,map_particle_fragment:Dy,map_particle_pars_fragment:Uy,metalnessmap_fragment:Ny,metalnessmap_pars_fragment:zy,morphcolor_vertex:Oy,morphnormal_vertex:Fy,morphtarget_pars_vertex:ky,morphtarget_vertex:By,normal_fragment_begin:Hy,normal_fragment_maps:Vy,normal_pars_fragment:Gy,normal_pars_vertex:Wy,normal_vertex:Xy,normalmap_pars_fragment:qy,clearcoat_normal_fragment_begin:Yy,clearcoat_normal_fragment_maps:Zy,clearcoat_pars_fragment:Jy,iridescence_pars_fragment:Ky,opaque_fragment:$y,packing:jy,premultiplied_alpha_fragment:Qy,project_vertex:e1,dithering_fragment:t1,dithering_pars_fragment:n1,roughnessmap_fragment:i1,roughnessmap_pars_fragment:s1,shadowmap_pars_fragment:r1,shadowmap_pars_vertex:o1,shadowmap_vertex:a1,shadowmask_pars_fragment:l1,skinbase_vertex:c1,skinning_pars_vertex:h1,skinning_vertex:u1,skinnormal_vertex:f1,specularmap_fragment:d1,specularmap_pars_fragment:p1,tonemapping_fragment:m1,tonemapping_pars_fragment:g1,transmission_fragment:y1,transmission_pars_fragment:_1,uv_pars_fragment:v1,uv_pars_vertex:x1,uv_vertex:b1,worldpos_vertex:M1,background_vert:E1,background_frag:S1,backgroundCube_vert:T1,backgroundCube_frag:w1,cube_vert:A1,cube_frag:R1,depth_vert:C1,depth_frag:P1,distanceRGBA_vert:I1,distanceRGBA_frag:L1,equirect_vert:D1,equirect_frag:U1,linedashed_vert:N1,linedashed_frag:z1,meshbasic_vert:O1,meshbasic_frag:F1,meshlambert_vert:k1,meshlambert_frag:B1,meshmatcap_vert:H1,meshmatcap_frag:V1,meshnormal_vert:G1,meshnormal_frag:W1,meshphong_vert:X1,meshphong_frag:q1,meshphysical_vert:Y1,meshphysical_frag:Z1,meshtoon_vert:J1,meshtoon_frag:K1,points_vert:$1,points_frag:j1,shadow_vert:Q1,shadow_frag:e_,sprite_vert:t_,sprite_frag:n_},Se={common:{diffuse:{value:new ge(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new ht},alphaMap:{value:null},alphaMapTransform:{value:new ht},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new ht}},envmap:{envMap:{value:null},flipEnvMap:{value:-1},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new ht}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new ht}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new ht},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new ht},normalScale:{value:new j(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new ht},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new ht}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new ht}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new ht}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new ge(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMap:{value:[]},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotShadowMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMap:{value:[]},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null}},points:{diffuse:{value:new ge(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new ht},alphaTest:{value:0},uvTransform:{value:new ht}},sprite:{diffuse:{value:new ge(16777215)},opacity:{value:1},center:{value:new j(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new ht},alphaMap:{value:null},alphaMapTransform:{value:new ht},alphaTest:{value:0}}},bi={basic:{uniforms:Cn([Se.common,Se.specularmap,Se.envmap,Se.aomap,Se.lightmap,Se.fog]),vertexShader:st.meshbasic_vert,fragmentShader:st.meshbasic_frag},lambert:{uniforms:Cn([Se.common,Se.specularmap,Se.envmap,Se.aomap,Se.lightmap,Se.emissivemap,Se.bumpmap,Se.normalmap,Se.displacementmap,Se.fog,Se.lights,{emissive:{value:new ge(0)}}]),vertexShader:st.meshlambert_vert,fragmentShader:st.meshlambert_frag},phong:{uniforms:Cn([Se.common,Se.specularmap,Se.envmap,Se.aomap,Se.lightmap,Se.emissivemap,Se.bumpmap,Se.normalmap,Se.displacementmap,Se.fog,Se.lights,{emissive:{value:new ge(0)},specular:{value:new ge(1118481)},shininess:{value:30}}]),vertexShader:st.meshphong_vert,fragmentShader:st.meshphong_frag},standard:{uniforms:Cn([Se.common,Se.envmap,Se.aomap,Se.lightmap,Se.emissivemap,Se.bumpmap,Se.normalmap,Se.displacementmap,Se.roughnessmap,Se.metalnessmap,Se.fog,Se.lights,{emissive:{value:new ge(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:st.meshphysical_vert,fragmentShader:st.meshphysical_frag},toon:{uniforms:Cn([Se.common,Se.aomap,Se.lightmap,Se.emissivemap,Se.bumpmap,Se.normalmap,Se.displacementmap,Se.gradientmap,Se.fog,Se.lights,{emissive:{value:new ge(0)}}]),vertexShader:st.meshtoon_vert,fragmentShader:st.meshtoon_frag},matcap:{uniforms:Cn([Se.common,Se.bumpmap,Se.normalmap,Se.displacementmap,Se.fog,{matcap:{value:null}}]),vertexShader:st.meshmatcap_vert,fragmentShader:st.meshmatcap_frag},points:{uniforms:Cn([Se.points,Se.fog]),vertexShader:st.points_vert,fragmentShader:st.points_frag},dashed:{uniforms:Cn([Se.common,Se.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:st.linedashed_vert,fragmentShader:st.linedashed_frag},depth:{uniforms:Cn([Se.common,Se.displacementmap]),vertexShader:st.depth_vert,fragmentShader:st.depth_frag},normal:{uniforms:Cn([Se.common,Se.bumpmap,Se.normalmap,Se.displacementmap,{opacity:{value:1}}]),vertexShader:st.meshnormal_vert,fragmentShader:st.meshnormal_frag},sprite:{uniforms:Cn([Se.sprite,Se.fog]),vertexShader:st.sprite_vert,fragmentShader:st.sprite_frag},background:{uniforms:{uvTransform:{value:new ht},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:st.background_vert,fragmentShader:st.background_frag},backgroundCube:{uniforms:{envMap:{value:null},flipEnvMap:{value:-1},backgroundBlurriness:{value:0},backgroundIntensity:{value:1}},vertexShader:st.backgroundCube_vert,fragmentShader:st.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:st.cube_vert,fragmentShader:st.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:st.equirect_vert,fragmentShader:st.equirect_frag},distanceRGBA:{uniforms:Cn([Se.common,Se.displacementmap,{referencePosition:{value:new x},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:st.distanceRGBA_vert,fragmentShader:st.distanceRGBA_frag},shadow:{uniforms:Cn([Se.lights,Se.fog,{color:{value:new ge(0)},opacity:{value:1}}]),vertexShader:st.shadow_vert,fragmentShader:st.shadow_frag}};bi.physical={uniforms:Cn([bi.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new ht},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new ht},clearcoatNormalScale:{value:new j(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new ht},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new ht},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new ht},sheen:{value:0},sheenColor:{value:new ge(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new ht},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new ht},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new ht},transmissionSamplerSize:{value:new j},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new ht},attenuationDistance:{value:0},attenuationColor:{value:new ge(0)},specularColor:{value:new ge(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new ht},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new ht},anisotropyVector:{value:new j},anisotropyMap:{value:null},anisotropyMapTransform:{value:new ht}}]),vertexShader:st.meshphysical_vert,fragmentShader:st.meshphysical_frag};var Ha={r:0,b:0,g:0};function i_(n,e,t,i,s,r,o){let a=new ge(0),l=r===!0?0:1,c,h,f=null,u=0,d=null;function g(p,m){let b=!1,_=m.isScene===!0?m.background:null;_&&_.isTexture&&(_=(m.backgroundBlurriness>0?t:e).get(_)),_===null?y(a,l):_&&_.isColor&&(y(_,1),b=!0);let E=n.xr.getEnvironmentBlendMode();E==="additive"?i.buffers.color.setClear(0,0,0,1,o):E==="alpha-blend"&&i.buffers.color.setClear(0,0,0,0,o),(n.autoClear||b)&&n.clear(n.autoClearColor,n.autoClearDepth,n.autoClearStencil),_&&(_.isCubeTexture||_.mapping===Pl)?(h===void 0&&(h=new it(new ei(1,1,1),new Jt({name:"BackgroundCubeMaterial",uniforms:Fr(bi.backgroundCube.uniforms),vertexShader:bi.backgroundCube.vertexShader,fragmentShader:bi.backgroundCube.fragmentShader,side:jt,depthTest:!1,depthWrite:!1,fog:!1})),h.geometry.deleteAttribute("normal"),h.geometry.deleteAttribute("uv"),h.onBeforeRender=function(U,L,w){this.matrixWorld.copyPosition(w.matrixWorld)},Object.defineProperty(h.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),s.update(h)),h.material.uniforms.envMap.value=_,h.material.uniforms.flipEnvMap.value=_.isCubeTexture&&_.isRenderTargetTexture===!1?-1:1,h.material.uniforms.backgroundBlurriness.value=m.backgroundBlurriness,h.material.uniforms.backgroundIntensity.value=m.backgroundIntensity,h.material.toneMapped=Et.getTransfer(_.colorSpace)!==Pt,(f!==_||u!==_.version||d!==n.toneMapping)&&(h.material.needsUpdate=!0,f=_,u=_.version,d=n.toneMapping),h.layers.enableAll(),p.unshift(h,h.geometry,h.material,0,0,null)):_&&_.isTexture&&(c===void 0&&(c=new it(new Mn(2,2),new Jt({name:"BackgroundMaterial",uniforms:Fr(bi.background.uniforms),vertexShader:bi.background.vertexShader,fragmentShader:bi.background.fragmentShader,side:Ti,depthTest:!1,depthWrite:!1,fog:!1})),c.geometry.deleteAttribute("normal"),Object.defineProperty(c.material,"map",{get:function(){return this.uniforms.t2D.value}}),s.update(c)),c.material.uniforms.t2D.value=_,c.material.uniforms.backgroundIntensity.value=m.backgroundIntensity,c.material.toneMapped=Et.getTransfer(_.colorSpace)!==Pt,_.matrixAutoUpdate===!0&&_.updateMatrix(),c.material.uniforms.uvTransform.value.copy(_.matrix),(f!==_||u!==_.version||d!==n.toneMapping)&&(c.material.needsUpdate=!0,f=_,u=_.version,d=n.toneMapping),c.layers.enableAll(),p.unshift(c,c.geometry,c.material,0,0,null))}function y(p,m){p.getRGB(Ha,lp(n)),i.buffers.color.setClear(Ha.r,Ha.g,Ha.b,m,o)}return{getClearColor:function(){return a},setClearColor:function(p,m=1){a.set(p),l=m,y(a,l)},getClearAlpha:function(){return l},setClearAlpha:function(p){l=p,y(a,l)},render:g}}function s_(n,e,t,i){let s=n.getParameter(n.MAX_VERTEX_ATTRIBS),r=i.isWebGL2?null:e.get("OES_vertex_array_object"),o=i.isWebGL2||r!==null,a={},l=p(null),c=l,h=!1;function f(R,B,H,Y,Q){let $=!1;if(o){let re=y(Y,H,B);c!==re&&(c=re,d(c.object)),$=m(R,Y,H,Q),$&&b(R,Y,H,Q)}else{let re=B.wireframe===!0;(c.geometry!==Y.id||c.program!==H.id||c.wireframe!==re)&&(c.geometry=Y.id,c.program=H.id,c.wireframe=re,$=!0)}Q!==null&&t.update(Q,n.ELEMENT_ARRAY_BUFFER),($||h)&&(h=!1,D(R,B,H,Y),Q!==null&&n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,t.get(Q).buffer))}function u(){return i.isWebGL2?n.createVertexArray():r.createVertexArrayOES()}function d(R){return i.isWebGL2?n.bindVertexArray(R):r.bindVertexArrayOES(R)}function g(R){return i.isWebGL2?n.deleteVertexArray(R):r.deleteVertexArrayOES(R)}function y(R,B,H){let Y=H.wireframe===!0,Q=a[R.id];Q===void 0&&(Q={},a[R.id]=Q);let $=Q[B.id];$===void 0&&($={},Q[B.id]=$);let re=$[Y];return re===void 0&&(re=p(u()),$[Y]=re),re}function p(R){let B=[],H=[],Y=[];for(let Q=0;Q<s;Q++)B[Q]=0,H[Q]=0,Y[Q]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:B,enabledAttributes:H,attributeDivisors:Y,object:R,attributes:{},index:null}}function m(R,B,H,Y){let Q=c.attributes,$=B.attributes,re=0,ae=H.getAttributes();for(let pe in ae)if(ae[pe].location>=0){let ie=Q[pe],Ee=$[pe];if(Ee===void 0&&(pe==="instanceMatrix"&&R.instanceMatrix&&(Ee=R.instanceMatrix),pe==="instanceColor"&&R.instanceColor&&(Ee=R.instanceColor)),ie===void 0||ie.attribute!==Ee||Ee&&ie.data!==Ee.data)return!0;re++}return c.attributesNum!==re||c.index!==Y}function b(R,B,H,Y){let Q={},$=B.attributes,re=0,ae=H.getAttributes();for(let pe in ae)if(ae[pe].location>=0){let ie=$[pe];ie===void 0&&(pe==="instanceMatrix"&&R.instanceMatrix&&(ie=R.instanceMatrix),pe==="instanceColor"&&R.instanceColor&&(ie=R.instanceColor));let Ee={};Ee.attribute=ie,ie&&ie.data&&(Ee.data=ie.data),Q[pe]=Ee,re++}c.attributes=Q,c.attributesNum=re,c.index=Y}function _(){let R=c.newAttributes;for(let B=0,H=R.length;B<H;B++)R[B]=0}function E(R){U(R,0)}function U(R,B){let H=c.newAttributes,Y=c.enabledAttributes,Q=c.attributeDivisors;H[R]=1,Y[R]===0&&(n.enableVertexAttribArray(R),Y[R]=1),Q[R]!==B&&((i.isWebGL2?n:e.get("ANGLE_instanced_arrays"))[i.isWebGL2?"vertexAttribDivisor":"vertexAttribDivisorANGLE"](R,B),Q[R]=B)}function L(){let R=c.newAttributes,B=c.enabledAttributes;for(let H=0,Y=B.length;H<Y;H++)B[H]!==R[H]&&(n.disableVertexAttribArray(H),B[H]=0)}function w(R,B,H,Y,Q,$,re){re===!0?n.vertexAttribIPointer(R,B,H,Q,$):n.vertexAttribPointer(R,B,H,Y,Q,$)}function D(R,B,H,Y){if(i.isWebGL2===!1&&(R.isInstancedMesh||Y.isInstancedBufferGeometry)&&e.get("ANGLE_instanced_arrays")===null)return;_();let Q=Y.attributes,$=H.getAttributes(),re=B.defaultAttributeValues;for(let ae in $){let pe=$[ae];if(pe.location>=0){let q=Q[ae];if(q===void 0&&(ae==="instanceMatrix"&&R.instanceMatrix&&(q=R.instanceMatrix),ae==="instanceColor"&&R.instanceColor&&(q=R.instanceColor)),q!==void 0){let ie=q.normalized,Ee=q.itemSize,Re=t.get(q);if(Re===void 0)continue;let Ae=Re.buffer,Xe=Re.type,Ye=Re.bytesPerElement,Le=i.isWebGL2===!0&&(Xe===n.INT||Xe===n.UNSIGNED_INT||q.gpuType===Kd);if(q.isInterleavedBufferAttribute){let Ze=q.data,F=Ze.stride,_e=q.offset;if(Ze.isInstancedInterleavedBuffer){for(let te=0;te<pe.locationSize;te++)U(pe.location+te,Ze.meshPerAttribute);R.isInstancedMesh!==!0&&Y._maxInstanceCount===void 0&&(Y._maxInstanceCount=Ze.meshPerAttribute*Ze.count)}else for(let te=0;te<pe.locationSize;te++)E(pe.location+te);n.bindBuffer(n.ARRAY_BUFFER,Ae);for(let te=0;te<pe.locationSize;te++)w(pe.location+te,Ee/pe.locationSize,Xe,ie,F*Ye,(_e+Ee/pe.locationSize*te)*Ye,Le)}else{if(q.isInstancedBufferAttribute){for(let Ze=0;Ze<pe.locationSize;Ze++)U(pe.location+Ze,q.meshPerAttribute);R.isInstancedMesh!==!0&&Y._maxInstanceCount===void 0&&(Y._maxInstanceCount=q.meshPerAttribute*q.count)}else for(let Ze=0;Ze<pe.locationSize;Ze++)E(pe.location+Ze);n.bindBuffer(n.ARRAY_BUFFER,Ae);for(let Ze=0;Ze<pe.locationSize;Ze++)w(pe.location+Ze,Ee/pe.locationSize,Xe,ie,Ee*Ye,Ee/pe.locationSize*Ze*Ye,Le)}}else if(re!==void 0){let ie=re[ae];if(ie!==void 0)switch(ie.length){case 2:n.vertexAttrib2fv(pe.location,ie);break;case 3:n.vertexAttrib3fv(pe.location,ie);break;case 4:n.vertexAttrib4fv(pe.location,ie);break;default:n.vertexAttrib1fv(pe.location,ie)}}}}L()}function M(){z();for(let R in a){let B=a[R];for(let H in B){let Y=B[H];for(let Q in Y)g(Y[Q].object),delete Y[Q];delete B[H]}delete a[R]}}function v(R){if(a[R.id]===void 0)return;let B=a[R.id];for(let H in B){let Y=B[H];for(let Q in Y)g(Y[Q].object),delete Y[Q];delete B[H]}delete a[R.id]}function I(R){for(let B in a){let H=a[B];if(H[R.id]===void 0)continue;let Y=H[R.id];for(let Q in Y)g(Y[Q].object),delete Y[Q];delete H[R.id]}}function z(){W(),h=!0,c!==l&&(c=l,d(c.object))}function W(){l.geometry=null,l.program=null,l.wireframe=!1}return{setup:f,reset:z,resetDefaultState:W,dispose:M,releaseStatesOfGeometry:v,releaseStatesOfProgram:I,initAttributes:_,enableAttribute:E,disableUnusedAttributes:L}}function r_(n,e,t,i){let s=i.isWebGL2,r;function o(h){r=h}function a(h,f){n.drawArrays(r,h,f),t.update(f,r,1)}function l(h,f,u){if(u===0)return;let d,g;if(s)d=n,g="drawArraysInstanced";else if(d=e.get("ANGLE_instanced_arrays"),g="drawArraysInstancedANGLE",d===null){console.error("THREE.WebGLBufferRenderer: using THREE.InstancedBufferGeometry but hardware does not support extension ANGLE_instanced_arrays.");return}d[g](r,h,f,u),t.update(f,r,u)}function c(h,f,u){if(u===0)return;let d=e.get("WEBGL_multi_draw");if(d===null)for(let g=0;g<u;g++)this.render(h[g],f[g]);else{d.multiDrawArraysWEBGL(r,h,0,f,0,u);let g=0;for(let y=0;y<u;y++)g+=f[y];t.update(g,r,1)}}this.setMode=o,this.render=a,this.renderInstances=l,this.renderMultiDraw=c}function o_(n,e,t){let i;function s(){if(i!==void 0)return i;if(e.has("EXT_texture_filter_anisotropic")===!0){let w=e.get("EXT_texture_filter_anisotropic");i=n.getParameter(w.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else i=0;return i}function r(w){if(w==="highp"){if(n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.HIGH_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.HIGH_FLOAT).precision>0)return"highp";w="mediump"}return w==="mediump"&&n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.MEDIUM_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let o=typeof WebGL2RenderingContext<"u"&&n.constructor.name==="WebGL2RenderingContext",a=t.precision!==void 0?t.precision:"highp",l=r(a);l!==a&&(console.warn("THREE.WebGLRenderer:",a,"not supported, using",l,"instead."),a=l);let c=o||e.has("WEBGL_draw_buffers"),h=t.logarithmicDepthBuffer===!0,f=n.getParameter(n.MAX_TEXTURE_IMAGE_UNITS),u=n.getParameter(n.MAX_VERTEX_TEXTURE_IMAGE_UNITS),d=n.getParameter(n.MAX_TEXTURE_SIZE),g=n.getParameter(n.MAX_CUBE_MAP_TEXTURE_SIZE),y=n.getParameter(n.MAX_VERTEX_ATTRIBS),p=n.getParameter(n.MAX_VERTEX_UNIFORM_VECTORS),m=n.getParameter(n.MAX_VARYING_VECTORS),b=n.getParameter(n.MAX_FRAGMENT_UNIFORM_VECTORS),_=u>0,E=o||e.has("OES_texture_float"),U=_&&E,L=o?n.getParameter(n.MAX_SAMPLES):0;return{isWebGL2:o,drawBuffers:c,getMaxAnisotropy:s,getMaxPrecision:r,precision:a,logarithmicDepthBuffer:h,maxTextures:f,maxVertexTextures:u,maxTextureSize:d,maxCubemapSize:g,maxAttributes:y,maxVertexUniforms:p,maxVaryings:m,maxFragmentUniforms:b,vertexTextures:_,floatFragmentTextures:E,floatVertexTextures:U,maxSamples:L}}function a_(n){let e=this,t=null,i=0,s=!1,r=!1,o=new Hn,a=new ht,l={value:null,needsUpdate:!1};this.uniform=l,this.numPlanes=0,this.numIntersection=0,this.init=function(f,u){let d=f.length!==0||u||i!==0||s;return s=u,i=f.length,d},this.beginShadows=function(){r=!0,h(null)},this.endShadows=function(){r=!1},this.setGlobalState=function(f,u){t=h(f,u,0)},this.setState=function(f,u,d){let g=f.clippingPlanes,y=f.clipIntersection,p=f.clipShadows,m=n.get(f);if(!s||g===null||g.length===0||r&&!p)r?h(null):c();else{let b=r?0:i,_=b*4,E=m.clippingState||null;l.value=E,E=h(g,u,_,d);for(let U=0;U!==_;++U)E[U]=t[U];m.clippingState=E,this.numIntersection=y?this.numPlanes:0,this.numPlanes+=b}};function c(){l.value!==t&&(l.value=t,l.needsUpdate=i>0),e.numPlanes=i,e.numIntersection=0}function h(f,u,d,g){let y=f!==null?f.length:0,p=null;if(y!==0){if(p=l.value,g!==!0||p===null){let m=d+y*4,b=u.matrixWorldInverse;a.getNormalMatrix(b),(p===null||p.length<m)&&(p=new Float32Array(m));for(let _=0,E=d;_!==y;++_,E+=4)o.copy(f[_]).applyMatrix4(b,a),o.normal.toArray(p,E),p[E+3]=o.constant}l.value=p,l.needsUpdate=!0}return e.numPlanes=y,e.numIntersection=0,p}}function l_(n){let e=new WeakMap;function t(o,a){return a===dh?o.mapping=Ur:a===ph&&(o.mapping=Nr),o}function i(o){if(o&&o.isTexture){let a=o.mapping;if(a===dh||a===ph)if(e.has(o)){let l=e.get(o).texture;return t(l,o.mapping)}else{let l=o.image;if(l&&l.height>0){let c=new Mh(l.height/2);return c.fromEquirectangularTexture(n,o),e.set(o,c),o.addEventListener("dispose",s),t(c.texture,o.mapping)}else return null}}return o}function s(o){let a=o.target;a.removeEventListener("dispose",s);let l=e.get(a);l!==void 0&&(e.delete(a),l.dispose())}function r(){e=new WeakMap}return{get:i,dispose:r}}var kr=class extends fl{constructor(e=-1,t=1,i=1,s=-1,r=.1,o=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=i,this.bottom=s,this.near=r,this.far=o,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,i,s,r,o){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),i=(this.right+this.left)/2,s=(this.top+this.bottom)/2,r=i-e,o=i+e,a=s+t,l=s-t;if(this.view!==null&&this.view.enabled){let c=(this.right-this.left)/this.view.fullWidth/this.zoom,h=(this.top-this.bottom)/this.view.fullHeight/this.zoom;r+=c*this.view.offsetX,o=r+c*this.view.width,a-=h*this.view.offsetY,l=a-h*this.view.height}this.projectionMatrix.makeOrthographic(r,o,a,l,this.near,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}},Cr=4,fd=[.125,.215,.35,.446,.526,.582],Ds=20,Qc=new kr,dd=new ge,eh=null,th=0,nh=0,Is=(1+Math.sqrt(5))/2,Sr=1/Is,pd=[new x(1,1,1),new x(-1,1,1),new x(1,1,-1),new x(-1,1,-1),new x(0,Is,Sr),new x(0,Is,-Sr),new x(Sr,0,Is),new x(-Sr,0,Is),new x(Is,Sr,0),new x(-Is,Sr,0)],Br=class{constructor(e){this._renderer=e,this._pingPongRenderTarget=null,this._lodMax=0,this._cubeSize=0,this._lodPlanes=[],this._sizeLods=[],this._sigmas=[],this._blurMaterial=null,this._cubemapMaterial=null,this._equirectMaterial=null,this._compileMaterial(this._blurMaterial)}fromScene(e,t=0,i=.1,s=100){eh=this._renderer.getRenderTarget(),th=this._renderer.getActiveCubeFace(),nh=this._renderer.getActiveMipmapLevel(),this._setSize(256);let r=this._allocateTargets();return r.depthBuffer=!0,this._sceneToCubeUV(e,i,s,r),t>0&&this._blur(r,0,0,t),this._applyPMREM(r),this._cleanup(r),r}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=yd(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=gd(),this._compileMaterial(this._equirectMaterial))}dispose(){this._dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose()}_setSize(e){this._lodMax=Math.floor(Math.log2(e)),this._cubeSize=Math.pow(2,this._lodMax)}_dispose(){this._blurMaterial!==null&&this._blurMaterial.dispose(),this._pingPongRenderTarget!==null&&this._pingPongRenderTarget.dispose();for(let e=0;e<this._lodPlanes.length;e++)this._lodPlanes[e].dispose()}_cleanup(e){this._renderer.setRenderTarget(eh,th,nh),e.scissorTest=!1,Va(e,0,0,e.width,e.height)}_fromTexture(e,t){e.mapping===Ur||e.mapping===Nr?this._setSize(e.image.length===0?16:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4),eh=this._renderer.getRenderTarget(),th=this._renderer.getActiveCubeFace(),nh=this._renderer.getActiveMipmapLevel();let i=t||this._allocateTargets();return this._textureToCubeUV(e,i),this._applyPMREM(i),this._cleanup(i),i}_allocateTargets(){let e=3*Math.max(this._cubeSize,112),t=4*this._cubeSize,i={magFilter:jn,minFilter:jn,generateMipmaps:!1,type:Vn,format:ui,colorSpace:Gi,depthBuffer:!1},s=md(e,t,i);if(this._pingPongRenderTarget===null||this._pingPongRenderTarget.width!==e||this._pingPongRenderTarget.height!==t){this._pingPongRenderTarget!==null&&this._dispose(),this._pingPongRenderTarget=md(e,t,i);let{_lodMax:r}=this;({sizeLods:this._sizeLods,lodPlanes:this._lodPlanes,sigmas:this._sigmas}=c_(r)),this._blurMaterial=h_(r,e,t)}return s}_compileMaterial(e){let t=new it(this._lodPlanes[0],e);this._renderer.compile(t,Qc)}_sceneToCubeUV(e,t,i,s){let a=new xn(90,1,t,i),l=[1,-1,1,1,1,1],c=[1,1,1,-1,-1,-1],h=this._renderer,f=h.autoClear,u=h.toneMapping;h.getClearColor(dd),h.toneMapping=fs,h.autoClear=!1;let d=new Zt({name:"PMREM.Background",side:jt,depthWrite:!1,depthTest:!1}),g=new it(new ei,d),y=!1,p=e.background;p?p.isColor&&(d.color.copy(p),e.background=null,y=!0):(d.color.copy(dd),y=!0);for(let m=0;m<6;m++){let b=m%3;b===0?(a.up.set(0,l[m],0),a.lookAt(c[m],0,0)):b===1?(a.up.set(0,0,l[m]),a.lookAt(0,c[m],0)):(a.up.set(0,l[m],0),a.lookAt(0,0,c[m]));let _=this._cubeSize;Va(s,b*_,m>2?_:0,_,_),h.setRenderTarget(s),y&&h.render(g,a),h.render(e,a)}g.geometry.dispose(),g.material.dispose(),h.toneMapping=u,h.autoClear=f,e.background=p}_textureToCubeUV(e,t){let i=this._renderer,s=e.mapping===Ur||e.mapping===Nr;s?(this._cubemapMaterial===null&&(this._cubemapMaterial=yd()),this._cubemapMaterial.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):this._equirectMaterial===null&&(this._equirectMaterial=gd());let r=s?this._cubemapMaterial:this._equirectMaterial,o=new it(this._lodPlanes[0],r),a=r.uniforms;a.envMap.value=e;let l=this._cubeSize;Va(t,0,0,3*l,2*l),i.setRenderTarget(t),i.render(o,Qc)}_applyPMREM(e){let t=this._renderer,i=t.autoClear;t.autoClear=!1;for(let s=1;s<this._lodPlanes.length;s++){let r=Math.sqrt(this._sigmas[s]*this._sigmas[s]-this._sigmas[s-1]*this._sigmas[s-1]),o=pd[(s-1)%pd.length];this._blur(e,s-1,s,r,o)}t.autoClear=i}_blur(e,t,i,s,r){let o=this._pingPongRenderTarget;this._halfBlur(e,o,t,i,s,"latitudinal",r),this._halfBlur(o,e,i,i,s,"longitudinal",r)}_halfBlur(e,t,i,s,r,o,a){let l=this._renderer,c=this._blurMaterial;o!=="latitudinal"&&o!=="longitudinal"&&console.error("blur direction must be either latitudinal or longitudinal!");let h=3,f=new it(this._lodPlanes[s],c),u=c.uniforms,d=this._sizeLods[i]-1,g=isFinite(r)?Math.PI/(2*d):2*Math.PI/(2*Ds-1),y=r/g,p=isFinite(r)?1+Math.floor(h*y):Ds;p>Ds&&console.warn(`sigmaRadians, ${r}, is too large and will clip, as it requested ${p} samples when the maximum is set to ${Ds}`);let m=[],b=0;for(let w=0;w<Ds;++w){let D=w/y,M=Math.exp(-D*D/2);m.push(M),w===0?b+=M:w<p&&(b+=2*M)}for(let w=0;w<m.length;w++)m[w]=m[w]/b;u.envMap.value=e.texture,u.samples.value=p,u.weights.value=m,u.latitudinal.value=o==="latitudinal",a&&(u.poleAxis.value=a);let{_lodMax:_}=this;u.dTheta.value=g,u.mipInt.value=_-i;let E=this._sizeLods[s],U=3*E*(s>_-Cr?s-_+Cr:0),L=4*(this._cubeSize-E);Va(t,U,L,3*E,2*E),l.setRenderTarget(t),l.render(f,Qc)}};function c_(n){let e=[],t=[],i=[],s=n,r=n-Cr+1+fd.length;for(let o=0;o<r;o++){let a=Math.pow(2,s);t.push(a);let l=1/a;o>n-Cr?l=fd[o-n+Cr-1]:o===0&&(l=0),i.push(l);let c=1/(a-2),h=-c,f=1+c,u=[h,h,f,h,f,f,h,h,f,f,h,f],d=6,g=6,y=3,p=2,m=1,b=new Float32Array(y*g*d),_=new Float32Array(p*g*d),E=new Float32Array(m*g*d);for(let L=0;L<d;L++){let w=L%3*2/3-1,D=L>2?0:-1,M=[w,D,0,w+2/3,D,0,w+2/3,D+1,0,w,D,0,w+2/3,D+1,0,w,D+1,0];b.set(M,y*g*L),_.set(u,p*g*L);let v=[L,L,L,L,L,L];E.set(v,m*g*L)}let U=new Ut;U.setAttribute("position",new bn(b,y)),U.setAttribute("uv",new bn(_,p)),U.setAttribute("faceIndex",new bn(E,m)),e.push(U),s>Cr&&s--}return{lodPlanes:e,sizeLods:t,sigmas:i}}function md(n,e,t){let i=new hn(n,e,t);return i.texture.mapping=Pl,i.texture.name="PMREM.cubeUv",i.scissorTest=!0,i}function Va(n,e,t,i,s){n.viewport.set(e,t,i,s),n.scissor.set(e,t,i,s)}function h_(n,e,t){let i=new Float32Array(Ds),s=new x(0,1,0);return new Jt({name:"SphericalGaussianBlur",defines:{n:Ds,CUBEUV_TEXEL_WIDTH:1/e,CUBEUV_TEXEL_HEIGHT:1/t,CUBEUV_MAX_MIP:`${n}.0`},uniforms:{envMap:{value:null},samples:{value:1},weights:{value:i},latitudinal:{value:!1},dTheta:{value:0},mipInt:{value:0},poleAxis:{value:s}},vertexShader:hu(),fragmentShader:`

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
		`,blending:Ei,depthTest:!1,depthWrite:!1})}function gd(){return new Jt({name:"EquirectangularToCubeUV",uniforms:{envMap:{value:null}},vertexShader:hu(),fragmentShader:`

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
		`,blending:Ei,depthTest:!1,depthWrite:!1})}function yd(){return new Jt({name:"CubemapToCubeUV",uniforms:{envMap:{value:null},flipEnvMap:{value:-1}},vertexShader:hu(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			uniform float flipEnvMap;

			varying vec3 vOutputDirection;

			uniform samplerCube envMap;

			void main() {

				gl_FragColor = textureCube( envMap, vec3( flipEnvMap * vOutputDirection.x, vOutputDirection.yz ) );

			}
		`,blending:Ei,depthTest:!1,depthWrite:!1})}function hu(){return`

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
	`}function u_(n){let e=new WeakMap,t=null;function i(a){if(a&&a.isTexture){let l=a.mapping,c=l===dh||l===ph,h=l===Ur||l===Nr;if(c||h)if(a.isRenderTargetTexture&&a.needsPMREMUpdate===!0){a.needsPMREMUpdate=!1;let f=e.get(a);return t===null&&(t=new Br(n)),f=c?t.fromEquirectangular(a,f):t.fromCubemap(a,f),e.set(a,f),f.texture}else{if(e.has(a))return e.get(a).texture;{let f=a.image;if(c&&f&&f.height>0||h&&f&&s(f)){t===null&&(t=new Br(n));let u=c?t.fromEquirectangular(a):t.fromCubemap(a);return e.set(a,u),a.addEventListener("dispose",r),u.texture}else return null}}}return a}function s(a){let l=0,c=6;for(let h=0;h<c;h++)a[h]!==void 0&&l++;return l===c}function r(a){let l=a.target;l.removeEventListener("dispose",r);let c=e.get(l);c!==void 0&&(e.delete(l),c.dispose())}function o(){e=new WeakMap,t!==null&&(t.dispose(),t=null)}return{get:i,dispose:o}}function f_(n){let e={};function t(i){if(e[i]!==void 0)return e[i];let s;switch(i){case"WEBGL_depth_texture":s=n.getExtension("WEBGL_depth_texture")||n.getExtension("MOZ_WEBGL_depth_texture")||n.getExtension("WEBKIT_WEBGL_depth_texture");break;case"EXT_texture_filter_anisotropic":s=n.getExtension("EXT_texture_filter_anisotropic")||n.getExtension("MOZ_EXT_texture_filter_anisotropic")||n.getExtension("WEBKIT_EXT_texture_filter_anisotropic");break;case"WEBGL_compressed_texture_s3tc":s=n.getExtension("WEBGL_compressed_texture_s3tc")||n.getExtension("MOZ_WEBGL_compressed_texture_s3tc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_s3tc");break;case"WEBGL_compressed_texture_pvrtc":s=n.getExtension("WEBGL_compressed_texture_pvrtc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_pvrtc");break;default:s=n.getExtension(i)}return e[i]=s,s}return{has:function(i){return t(i)!==null},init:function(i){i.isWebGL2?(t("EXT_color_buffer_float"),t("WEBGL_clip_cull_distance")):(t("WEBGL_depth_texture"),t("OES_texture_float"),t("OES_texture_half_float"),t("OES_texture_half_float_linear"),t("OES_standard_derivatives"),t("OES_element_index_uint"),t("OES_vertex_array_object"),t("ANGLE_instanced_arrays")),t("OES_texture_float_linear"),t("EXT_color_buffer_half_float"),t("WEBGL_multisampled_render_to_texture")},get:function(i){let s=t(i);return s===null&&console.warn("THREE.WebGLRenderer: "+i+" extension not supported."),s}}}function d_(n,e,t,i){let s={},r=new WeakMap;function o(f){let u=f.target;u.index!==null&&e.remove(u.index);for(let g in u.attributes)e.remove(u.attributes[g]);for(let g in u.morphAttributes){let y=u.morphAttributes[g];for(let p=0,m=y.length;p<m;p++)e.remove(y[p])}u.removeEventListener("dispose",o),delete s[u.id];let d=r.get(u);d&&(e.remove(d),r.delete(u)),i.releaseStatesOfGeometry(u),u.isInstancedBufferGeometry===!0&&delete u._maxInstanceCount,t.memory.geometries--}function a(f,u){return s[u.id]===!0||(u.addEventListener("dispose",o),s[u.id]=!0,t.memory.geometries++),u}function l(f){let u=f.attributes;for(let g in u)e.update(u[g],n.ARRAY_BUFFER);let d=f.morphAttributes;for(let g in d){let y=d[g];for(let p=0,m=y.length;p<m;p++)e.update(y[p],n.ARRAY_BUFFER)}}function c(f){let u=[],d=f.index,g=f.attributes.position,y=0;if(d!==null){let b=d.array;y=d.version;for(let _=0,E=b.length;_<E;_+=3){let U=b[_+0],L=b[_+1],w=b[_+2];u.push(U,L,L,w,w,U)}}else if(g!==void 0){let b=g.array;y=g.version;for(let _=0,E=b.length/3-1;_<E;_+=3){let U=_+0,L=_+1,w=_+2;u.push(U,L,L,w,w,U)}}else return;let p=new(op(u)?ul:hl)(u,1);p.version=y;let m=r.get(f);m&&e.remove(m),r.set(f,p)}function h(f){let u=r.get(f);if(u){let d=f.index;d!==null&&u.version<d.version&&c(f)}else c(f);return r.get(f)}return{get:a,update:l,getWireframeAttribute:h}}function p_(n,e,t,i){let s=i.isWebGL2,r;function o(d){r=d}let a,l;function c(d){a=d.type,l=d.bytesPerElement}function h(d,g){n.drawElements(r,g,a,d*l),t.update(g,r,1)}function f(d,g,y){if(y===0)return;let p,m;if(s)p=n,m="drawElementsInstanced";else if(p=e.get("ANGLE_instanced_arrays"),m="drawElementsInstancedANGLE",p===null){console.error("THREE.WebGLIndexedBufferRenderer: using THREE.InstancedBufferGeometry but hardware does not support extension ANGLE_instanced_arrays.");return}p[m](r,g,a,d*l,y),t.update(g,r,y)}function u(d,g,y){if(y===0)return;let p=e.get("WEBGL_multi_draw");if(p===null)for(let m=0;m<y;m++)this.render(d[m]/l,g[m]);else{p.multiDrawElementsWEBGL(r,g,0,a,d,0,y);let m=0;for(let b=0;b<y;b++)m+=g[b];t.update(m,r,1)}}this.setMode=o,this.setIndex=c,this.render=h,this.renderInstances=f,this.renderMultiDraw=u}function m_(n){let e={geometries:0,textures:0},t={frame:0,calls:0,triangles:0,points:0,lines:0};function i(r,o,a){switch(t.calls++,o){case n.TRIANGLES:t.triangles+=a*(r/3);break;case n.LINES:t.lines+=a*(r/2);break;case n.LINE_STRIP:t.lines+=a*(r-1);break;case n.LINE_LOOP:t.lines+=a*r;break;case n.POINTS:t.points+=a*r;break;default:console.error("THREE.WebGLInfo: Unknown draw mode:",o);break}}function s(){t.calls=0,t.triangles=0,t.points=0,t.lines=0}return{memory:e,render:t,programs:null,autoReset:!0,reset:s,update:i}}function g_(n,e){return n[0]-e[0]}function y_(n,e){return Math.abs(e[1])-Math.abs(n[1])}function __(n,e,t){let i={},s=new Float32Array(8),r=new WeakMap,o=new zt,a=[];for(let c=0;c<8;c++)a[c]=[c,0];function l(c,h,f){let u=c.morphTargetInfluences;if(e.isWebGL2===!0){let d=h.morphAttributes.position||h.morphAttributes.normal||h.morphAttributes.color,g=d!==void 0?d.length:0,y=r.get(h);if(y===void 0||y.count!==g){let R=function(){z.dispose(),r.delete(h),h.removeEventListener("dispose",R)};y!==void 0&&y.texture.dispose();let b=h.morphAttributes.position!==void 0,_=h.morphAttributes.normal!==void 0,E=h.morphAttributes.color!==void 0,U=h.morphAttributes.position||[],L=h.morphAttributes.normal||[],w=h.morphAttributes.color||[],D=0;b===!0&&(D=1),_===!0&&(D=2),E===!0&&(D=3);let M=h.attributes.position.count*D,v=1;M>e.maxTextureSize&&(v=Math.ceil(M/e.maxTextureSize),M=e.maxTextureSize);let I=new Float32Array(M*v*4*g),z=new ll(I,M,v,g);z.type=cs,z.needsUpdate=!0;let W=D*4;for(let B=0;B<g;B++){let H=U[B],Y=L[B],Q=w[B],$=M*v*4*B;for(let re=0;re<H.count;re++){let ae=re*W;b===!0&&(o.fromBufferAttribute(H,re),I[$+ae+0]=o.x,I[$+ae+1]=o.y,I[$+ae+2]=o.z,I[$+ae+3]=0),_===!0&&(o.fromBufferAttribute(Y,re),I[$+ae+4]=o.x,I[$+ae+5]=o.y,I[$+ae+6]=o.z,I[$+ae+7]=0),E===!0&&(o.fromBufferAttribute(Q,re),I[$+ae+8]=o.x,I[$+ae+9]=o.y,I[$+ae+10]=o.z,I[$+ae+11]=Q.itemSize===4?o.w:1)}}y={count:g,texture:z,size:new j(M,v)},r.set(h,y),h.addEventListener("dispose",R)}let p=0;for(let b=0;b<u.length;b++)p+=u[b];let m=h.morphTargetsRelative?1:1-p;f.getUniforms().setValue(n,"morphTargetBaseInfluence",m),f.getUniforms().setValue(n,"morphTargetInfluences",u),f.getUniforms().setValue(n,"morphTargetsTexture",y.texture,t),f.getUniforms().setValue(n,"morphTargetsTextureSize",y.size)}else{let d=u===void 0?0:u.length,g=i[h.id];if(g===void 0||g.length!==d){g=[];for(let _=0;_<d;_++)g[_]=[_,0];i[h.id]=g}for(let _=0;_<d;_++){let E=g[_];E[0]=_,E[1]=u[_]}g.sort(y_);for(let _=0;_<8;_++)_<d&&g[_][1]?(a[_][0]=g[_][0],a[_][1]=g[_][1]):(a[_][0]=Number.MAX_SAFE_INTEGER,a[_][1]=0);a.sort(g_);let y=h.morphAttributes.position,p=h.morphAttributes.normal,m=0;for(let _=0;_<8;_++){let E=a[_],U=E[0],L=E[1];U!==Number.MAX_SAFE_INTEGER&&L?(y&&h.getAttribute("morphTarget"+_)!==y[U]&&h.setAttribute("morphTarget"+_,y[U]),p&&h.getAttribute("morphNormal"+_)!==p[U]&&h.setAttribute("morphNormal"+_,p[U]),s[_]=L,m+=L):(y&&h.hasAttribute("morphTarget"+_)===!0&&h.deleteAttribute("morphTarget"+_),p&&h.hasAttribute("morphNormal"+_)===!0&&h.deleteAttribute("morphNormal"+_),s[_]=0)}let b=h.morphTargetsRelative?1:1-m;f.getUniforms().setValue(n,"morphTargetBaseInfluence",b),f.getUniforms().setValue(n,"morphTargetInfluences",s)}}return{update:l}}function v_(n,e,t,i){let s=new WeakMap;function r(l){let c=i.render.frame,h=l.geometry,f=e.get(l,h);if(s.get(f)!==c&&(e.update(f),s.set(f,c)),l.isInstancedMesh&&(l.hasEventListener("dispose",a)===!1&&l.addEventListener("dispose",a),s.get(l)!==c&&(t.update(l.instanceMatrix,n.ARRAY_BUFFER),l.instanceColor!==null&&t.update(l.instanceColor,n.ARRAY_BUFFER),s.set(l,c))),l.isSkinnedMesh){let u=l.skeleton;s.get(u)!==c&&(u.update(),s.set(u,c))}return f}function o(){s=new WeakMap}function a(l){let c=l.target;c.removeEventListener("dispose",a),t.remove(c.instanceMatrix),c.instanceColor!==null&&t.remove(c.instanceColor)}return{update:r,dispose:o}}var pl=class extends Qn{constructor(e,t,i,s,r,o,a,l,c,h){if(h=h!==void 0?h:zs,h!==zs&&h!==zr)throw new Error("DepthTexture format must be either THREE.DepthFormat or THREE.DepthStencilFormat");i===void 0&&h===zs&&(i=ls),i===void 0&&h===zr&&(i=Ns),super(null,s,r,o,a,l,h,i,c),this.isDepthTexture=!0,this.image={width:e,height:t},this.magFilter=a!==void 0?a:Pn,this.minFilter=l!==void 0?l:Pn,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.compareFunction=e.compareFunction,this}toJSON(e){let t=super.toJSON(e);return this.compareFunction!==null&&(t.compareFunction=this.compareFunction),t}},hp=new Qn,up=new pl(1,1);up.compareFunction=rp;var fp=new ll,dp=new xh,pp=new dl,_d=[],vd=[],xd=new Float32Array(16),bd=new Float32Array(9),Md=new Float32Array(4);function qr(n,e,t){let i=n[0];if(i<=0||i>0)return n;let s=e*t,r=_d[s];if(r===void 0&&(r=new Float32Array(s),_d[s]=r),e!==0){i.toArray(r,0);for(let o=1,a=0;o!==e;++o)a+=t,n[o].toArray(r,a)}return r}function Qt(n,e){if(n.length!==e.length)return!1;for(let t=0,i=n.length;t<i;t++)if(n[t]!==e[t])return!1;return!0}function en(n,e){for(let t=0,i=e.length;t<i;t++)n[t]=e[t]}function Dl(n,e){let t=vd[e];t===void 0&&(t=new Int32Array(e),vd[e]=t);for(let i=0;i!==e;++i)t[i]=n.allocateTextureUnit();return t}function x_(n,e){let t=this.cache;t[0]!==e&&(n.uniform1f(this.addr,e),t[0]=e)}function b_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2f(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Qt(t,e))return;n.uniform2fv(this.addr,e),en(t,e)}}function M_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3f(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else if(e.r!==void 0)(t[0]!==e.r||t[1]!==e.g||t[2]!==e.b)&&(n.uniform3f(this.addr,e.r,e.g,e.b),t[0]=e.r,t[1]=e.g,t[2]=e.b);else{if(Qt(t,e))return;n.uniform3fv(this.addr,e),en(t,e)}}function E_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4f(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Qt(t,e))return;n.uniform4fv(this.addr,e),en(t,e)}}function S_(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Qt(t,e))return;n.uniformMatrix2fv(this.addr,!1,e),en(t,e)}else{if(Qt(t,i))return;Md.set(i),n.uniformMatrix2fv(this.addr,!1,Md),en(t,i)}}function T_(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Qt(t,e))return;n.uniformMatrix3fv(this.addr,!1,e),en(t,e)}else{if(Qt(t,i))return;bd.set(i),n.uniformMatrix3fv(this.addr,!1,bd),en(t,i)}}function w_(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Qt(t,e))return;n.uniformMatrix4fv(this.addr,!1,e),en(t,e)}else{if(Qt(t,i))return;xd.set(i),n.uniformMatrix4fv(this.addr,!1,xd),en(t,i)}}function A_(n,e){let t=this.cache;t[0]!==e&&(n.uniform1i(this.addr,e),t[0]=e)}function R_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2i(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Qt(t,e))return;n.uniform2iv(this.addr,e),en(t,e)}}function C_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3i(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Qt(t,e))return;n.uniform3iv(this.addr,e),en(t,e)}}function P_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4i(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Qt(t,e))return;n.uniform4iv(this.addr,e),en(t,e)}}function I_(n,e){let t=this.cache;t[0]!==e&&(n.uniform1ui(this.addr,e),t[0]=e)}function L_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2ui(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Qt(t,e))return;n.uniform2uiv(this.addr,e),en(t,e)}}function D_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3ui(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Qt(t,e))return;n.uniform3uiv(this.addr,e),en(t,e)}}function U_(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4ui(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Qt(t,e))return;n.uniform4uiv(this.addr,e),en(t,e)}}function N_(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s);let r=this.type===n.SAMPLER_2D_SHADOW?up:hp;t.setTexture2D(e||r,s)}function z_(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture3D(e||dp,s)}function O_(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTextureCube(e||pp,s)}function F_(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture2DArray(e||fp,s)}function k_(n){switch(n){case 5126:return x_;case 35664:return b_;case 35665:return M_;case 35666:return E_;case 35674:return S_;case 35675:return T_;case 35676:return w_;case 5124:case 35670:return A_;case 35667:case 35671:return R_;case 35668:case 35672:return C_;case 35669:case 35673:return P_;case 5125:return I_;case 36294:return L_;case 36295:return D_;case 36296:return U_;case 35678:case 36198:case 36298:case 36306:case 35682:return N_;case 35679:case 36299:case 36307:return z_;case 35680:case 36300:case 36308:case 36293:return O_;case 36289:case 36303:case 36311:case 36292:return F_}}function B_(n,e){n.uniform1fv(this.addr,e)}function H_(n,e){let t=qr(e,this.size,2);n.uniform2fv(this.addr,t)}function V_(n,e){let t=qr(e,this.size,3);n.uniform3fv(this.addr,t)}function G_(n,e){let t=qr(e,this.size,4);n.uniform4fv(this.addr,t)}function W_(n,e){let t=qr(e,this.size,4);n.uniformMatrix2fv(this.addr,!1,t)}function X_(n,e){let t=qr(e,this.size,9);n.uniformMatrix3fv(this.addr,!1,t)}function q_(n,e){let t=qr(e,this.size,16);n.uniformMatrix4fv(this.addr,!1,t)}function Y_(n,e){n.uniform1iv(this.addr,e)}function Z_(n,e){n.uniform2iv(this.addr,e)}function J_(n,e){n.uniform3iv(this.addr,e)}function K_(n,e){n.uniform4iv(this.addr,e)}function $_(n,e){n.uniform1uiv(this.addr,e)}function j_(n,e){n.uniform2uiv(this.addr,e)}function Q_(n,e){n.uniform3uiv(this.addr,e)}function ev(n,e){n.uniform4uiv(this.addr,e)}function tv(n,e,t){let i=this.cache,s=e.length,r=Dl(t,s);Qt(i,r)||(n.uniform1iv(this.addr,r),en(i,r));for(let o=0;o!==s;++o)t.setTexture2D(e[o]||hp,r[o])}function nv(n,e,t){let i=this.cache,s=e.length,r=Dl(t,s);Qt(i,r)||(n.uniform1iv(this.addr,r),en(i,r));for(let o=0;o!==s;++o)t.setTexture3D(e[o]||dp,r[o])}function iv(n,e,t){let i=this.cache,s=e.length,r=Dl(t,s);Qt(i,r)||(n.uniform1iv(this.addr,r),en(i,r));for(let o=0;o!==s;++o)t.setTextureCube(e[o]||pp,r[o])}function sv(n,e,t){let i=this.cache,s=e.length,r=Dl(t,s);Qt(i,r)||(n.uniform1iv(this.addr,r),en(i,r));for(let o=0;o!==s;++o)t.setTexture2DArray(e[o]||fp,r[o])}function rv(n){switch(n){case 5126:return B_;case 35664:return H_;case 35665:return V_;case 35666:return G_;case 35674:return W_;case 35675:return X_;case 35676:return q_;case 5124:case 35670:return Y_;case 35667:case 35671:return Z_;case 35668:case 35672:return J_;case 35669:case 35673:return K_;case 5125:return $_;case 36294:return j_;case 36295:return Q_;case 36296:return ev;case 35678:case 36198:case 36298:case 36306:case 35682:return tv;case 35679:case 36299:case 36307:return nv;case 35680:case 36300:case 36308:case 36293:return iv;case 36289:case 36303:case 36311:case 36292:return sv}}var Eh=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.setValue=k_(t.type)}},Sh=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=rv(t.type)}},Th=class{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,i){let s=this.seq;for(let r=0,o=s.length;r!==o;++r){let a=s[r];a.setValue(e,t[a.id],i)}}},ih=/(\w+)(\])?(\[|\.)?/g;function Ed(n,e){n.seq.push(e),n.map[e.id]=e}function ov(n,e,t){let i=n.name,s=i.length;for(ih.lastIndex=0;;){let r=ih.exec(i),o=ih.lastIndex,a=r[1],l=r[2]==="]",c=r[3];if(l&&(a=a|0),c===void 0||c==="["&&o+2===s){Ed(t,c===void 0?new Eh(a,n,e):new Sh(a,n,e));break}else{let f=t.map[a];f===void 0&&(f=new Th(a),Ed(t,f)),t=f}}}var Dr=class{constructor(e,t){this.seq=[],this.map={};let i=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let s=0;s<i;++s){let r=e.getActiveUniform(t,s),o=e.getUniformLocation(t,r.name);ov(r,o,this)}}setValue(e,t,i,s){let r=this.map[t];r!==void 0&&r.setValue(e,i,s)}setOptional(e,t,i){let s=t[i];s!==void 0&&this.setValue(e,i,s)}static upload(e,t,i,s){for(let r=0,o=t.length;r!==o;++r){let a=t[r],l=i[a.id];l.needsUpdate!==!1&&a.setValue(e,l.value,s)}}static seqWithValue(e,t){let i=[];for(let s=0,r=e.length;s!==r;++s){let o=e[s];o.id in t&&i.push(o)}return i}};function Sd(n,e,t){let i=n.createShader(e);return n.shaderSource(i,t),n.compileShader(i),i}var av=37297,lv=0;function cv(n,e){let t=n.split(`
`),i=[],s=Math.max(e-6,0),r=Math.min(e+6,t.length);for(let o=s;o<r;o++){let a=o+1;i.push(`${a===e?">":" "} ${a}: ${t[o]}`)}return i.join(`
`)}function hv(n){let e=Et.getPrimaries(Et.workingColorSpace),t=Et.getPrimaries(n),i;switch(e===t?i="":e===nl&&t===tl?i="LinearDisplayP3ToLinearSRGB":e===tl&&t===nl&&(i="LinearSRGBToLinearDisplayP3"),n){case Gi:case Il:return[i,"LinearTransferOETF"];case Ht:case lu:return[i,"sRGBTransferOETF"];default:return console.warn("THREE.WebGLProgram: Unsupported color space:",n),[i,"LinearTransferOETF"]}}function Td(n,e,t){let i=n.getShaderParameter(e,n.COMPILE_STATUS),s=n.getShaderInfoLog(e).trim();if(i&&s==="")return"";let r=/ERROR: 0:(\d+)/.exec(s);if(r){let o=parseInt(r[1]);return t.toUpperCase()+`

`+s+`

`+cv(n.getShaderSource(e),o)}else return s}function uv(n,e){let t=hv(e);return`vec4 ${n}( vec4 value ) { return ${t[0]}( ${t[1]}( value ) ); }`}function fv(n,e){let t;switch(e){case iu:t="Linear";break;case su:t="Reinhard";break;case ru:t="OptimizedCineon";break;case Yo:t="ACESFilmic";break;case ou:t="AgX";break;case Em:t="Custom";break;default:console.warn("THREE.WebGLProgram: Unsupported toneMapping:",e),t="Linear"}return"vec3 "+n+"( vec3 color ) { return "+t+"ToneMapping( color ); }"}function dv(n){return[n.extensionDerivatives||n.envMapCubeUVHeight||n.bumpMap||n.normalMapTangentSpace||n.clearcoatNormalMap||n.flatShading||n.shaderID==="physical"?"#extension GL_OES_standard_derivatives : enable":"",(n.extensionFragDepth||n.logarithmicDepthBuffer)&&n.rendererExtensionFragDepth?"#extension GL_EXT_frag_depth : enable":"",n.extensionDrawBuffers&&n.rendererExtensionDrawBuffers?"#extension GL_EXT_draw_buffers : require":"",(n.extensionShaderTextureLOD||n.envMap||n.transmission)&&n.rendererExtensionShaderTextureLod?"#extension GL_EXT_shader_texture_lod : enable":""].filter(Pr).join(`
`)}function pv(n){return[n.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":""].filter(Pr).join(`
`)}function mv(n){let e=[];for(let t in n){let i=n[t];i!==!1&&e.push("#define "+t+" "+i)}return e.join(`
`)}function gv(n,e){let t={},i=n.getProgramParameter(e,n.ACTIVE_ATTRIBUTES);for(let s=0;s<i;s++){let r=n.getActiveAttrib(e,s),o=r.name,a=1;r.type===n.FLOAT_MAT2&&(a=2),r.type===n.FLOAT_MAT3&&(a=3),r.type===n.FLOAT_MAT4&&(a=4),t[o]={type:r.type,location:n.getAttribLocation(e,o),locationSize:a}}return t}function Pr(n){return n!==""}function wd(n,e){let t=e.numSpotLightShadows+e.numSpotLightMaps-e.numSpotLightShadowsWithMaps;return n.replace(/NUM_DIR_LIGHTS/g,e.numDirLights).replace(/NUM_SPOT_LIGHTS/g,e.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,e.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,t).replace(/NUM_RECT_AREA_LIGHTS/g,e.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,e.numPointLights).replace(/NUM_HEMI_LIGHTS/g,e.numHemiLights).replace(/NUM_DIR_LIGHT_SHADOWS/g,e.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,e.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,e.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,e.numPointLightShadows)}function Ad(n,e){return n.replace(/NUM_CLIPPING_PLANES/g,e.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,e.numClippingPlanes-e.numClipIntersection)}var yv=/^[ \t]*#include +<([\w\d./]+)>/gm;function wh(n){return n.replace(yv,vv)}var _v=new Map([["encodings_fragment","colorspace_fragment"],["encodings_pars_fragment","colorspace_pars_fragment"],["output_fragment","opaque_fragment"]]);function vv(n,e){let t=st[e];if(t===void 0){let i=_v.get(e);if(i!==void 0)t=st[i],console.warn('THREE.WebGLRenderer: Shader chunk "%s" has been deprecated. Use "%s" instead.',e,i);else throw new Error("Can not resolve #include <"+e+">")}return wh(t)}var xv=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function Rd(n){return n.replace(xv,bv)}function bv(n,e,t,i){let s="";for(let r=parseInt(e);r<parseInt(t);r++)s+=i.replace(/\[\s*i\s*\]/g,"[ "+r+" ]").replace(/UNROLLED_LOOP_INDEX/g,r);return s}function Cd(n){let e="precision "+n.precision+` float;
precision `+n.precision+" int;";return n.precision==="highp"?e+=`
#define HIGH_PRECISION`:n.precision==="mediump"?e+=`
#define MEDIUM_PRECISION`:n.precision==="lowp"&&(e+=`
#define LOW_PRECISION`),e}function Mv(n){let e="SHADOWMAP_TYPE_BASIC";return n.shadowMapType===Yd?e="SHADOWMAP_TYPE_PCF":n.shadowMapType===nu?e="SHADOWMAP_TYPE_PCF_SOFT":n.shadowMapType===Hi&&(e="SHADOWMAP_TYPE_VSM"),e}function Ev(n){let e="ENVMAP_TYPE_CUBE";if(n.envMap)switch(n.envMapMode){case Ur:case Nr:e="ENVMAP_TYPE_CUBE";break;case Pl:e="ENVMAP_TYPE_CUBE_UV";break}return e}function Sv(n){let e="ENVMAP_MODE_REFLECTION";if(n.envMap)switch(n.envMapMode){case Nr:e="ENVMAP_MODE_REFRACTION";break}return e}function Tv(n){let e="ENVMAP_BLENDING_NONE";if(n.envMap)switch(n.combine){case Zd:e="ENVMAP_BLENDING_MULTIPLY";break;case bm:e="ENVMAP_BLENDING_MIX";break;case Mm:e="ENVMAP_BLENDING_ADD";break}return e}function wv(n){let e=n.envMapCubeUVHeight;if(e===null)return null;let t=Math.log2(e)-2,i=1/e;return{texelWidth:1/(3*Math.max(Math.pow(2,t),7*16)),texelHeight:i,maxMip:t}}function Av(n,e,t,i){let s=n.getContext(),r=t.defines,o=t.vertexShader,a=t.fragmentShader,l=Mv(t),c=Ev(t),h=Sv(t),f=Tv(t),u=wv(t),d=t.isWebGL2?"":dv(t),g=pv(t),y=mv(r),p=s.createProgram(),m,b,_=t.glslVersion?"#version "+t.glslVersion+`
`:"";t.isRawShaderMaterial?(m=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,y].filter(Pr).join(`
`),m.length>0&&(m+=`
`),b=[d,"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,y].filter(Pr).join(`
`),b.length>0&&(b+=`
`)):(m=[Cd(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,y,t.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",t.batching?"#define USE_BATCHING":"",t.instancing?"#define USE_INSTANCING":"",t.instancingColor?"#define USE_INSTANCING_COLOR":"",t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+h:"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.displacementMap?"#define USE_DISPLACEMENTMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.mapUv?"#define MAP_UV "+t.mapUv:"",t.alphaMapUv?"#define ALPHAMAP_UV "+t.alphaMapUv:"",t.lightMapUv?"#define LIGHTMAP_UV "+t.lightMapUv:"",t.aoMapUv?"#define AOMAP_UV "+t.aoMapUv:"",t.emissiveMapUv?"#define EMISSIVEMAP_UV "+t.emissiveMapUv:"",t.bumpMapUv?"#define BUMPMAP_UV "+t.bumpMapUv:"",t.normalMapUv?"#define NORMALMAP_UV "+t.normalMapUv:"",t.displacementMapUv?"#define DISPLACEMENTMAP_UV "+t.displacementMapUv:"",t.metalnessMapUv?"#define METALNESSMAP_UV "+t.metalnessMapUv:"",t.roughnessMapUv?"#define ROUGHNESSMAP_UV "+t.roughnessMapUv:"",t.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+t.anisotropyMapUv:"",t.clearcoatMapUv?"#define CLEARCOATMAP_UV "+t.clearcoatMapUv:"",t.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+t.clearcoatNormalMapUv:"",t.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+t.clearcoatRoughnessMapUv:"",t.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+t.iridescenceMapUv:"",t.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+t.iridescenceThicknessMapUv:"",t.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+t.sheenColorMapUv:"",t.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+t.sheenRoughnessMapUv:"",t.specularMapUv?"#define SPECULARMAP_UV "+t.specularMapUv:"",t.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+t.specularColorMapUv:"",t.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+t.specularIntensityMapUv:"",t.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+t.transmissionMapUv:"",t.thicknessMapUv?"#define THICKNESSMAP_UV "+t.thicknessMapUv:"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.flatShading?"#define FLAT_SHADED":"",t.skinning?"#define USE_SKINNING":"",t.morphTargets?"#define USE_MORPHTARGETS":"",t.morphNormals&&t.flatShading===!1?"#define USE_MORPHNORMALS":"",t.morphColors&&t.isWebGL2?"#define USE_MORPHCOLORS":"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_TEXTURE":"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_TEXTURE_STRIDE "+t.morphTextureStride:"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_COUNT "+t.morphTargetsCount:"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.sizeAttenuation?"#define USE_SIZEATTENUATION":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.useLegacyLights?"#define LEGACY_LIGHTS":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",t.logarithmicDepthBuffer&&t.rendererExtensionFragDepth?"#define USE_LOGDEPTHBUF_EXT":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#if ( defined( USE_MORPHTARGETS ) && ! defined( MORPHTARGETS_TEXTURE ) )","	attribute vec3 morphTarget0;","	attribute vec3 morphTarget1;","	attribute vec3 morphTarget2;","	attribute vec3 morphTarget3;","	#ifdef USE_MORPHNORMALS","		attribute vec3 morphNormal0;","		attribute vec3 morphNormal1;","		attribute vec3 morphNormal2;","		attribute vec3 morphNormal3;","	#else","		attribute vec3 morphTarget4;","		attribute vec3 morphTarget5;","		attribute vec3 morphTarget6;","		attribute vec3 morphTarget7;","	#endif","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(Pr).join(`
`),b=[d,Cd(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,y,t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.matcap?"#define USE_MATCAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+c:"",t.envMap?"#define "+h:"",t.envMap?"#define "+f:"",u?"#define CUBEUV_TEXEL_WIDTH "+u.texelWidth:"",u?"#define CUBEUV_TEXEL_HEIGHT "+u.texelHeight:"",u?"#define CUBEUV_MAX_MIP "+u.maxMip+".0":"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoat?"#define USE_CLEARCOAT":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescence?"#define USE_IRIDESCENCE":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaTest?"#define USE_ALPHATEST":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.sheen?"#define USE_SHEEN":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors||t.instancingColor?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.gradientMap?"#define USE_GRADIENTMAP":"",t.flatShading?"#define FLAT_SHADED":"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.useLegacyLights?"#define LEGACY_LIGHTS":"",t.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",t.logarithmicDepthBuffer&&t.rendererExtensionFragDepth?"#define USE_LOGDEPTHBUF_EXT":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",t.toneMapping!==fs?"#define TONE_MAPPING":"",t.toneMapping!==fs?st.tonemapping_pars_fragment:"",t.toneMapping!==fs?fv("toneMapping",t.toneMapping):"",t.dithering?"#define DITHERING":"",t.opaque?"#define OPAQUE":"",st.colorspace_pars_fragment,uv("linearToOutputTexel",t.outputColorSpace),t.useDepthPacking?"#define DEPTH_PACKING "+t.depthPacking:"",`
`].filter(Pr).join(`
`)),o=wh(o),o=wd(o,t),o=Ad(o,t),a=wh(a),a=wd(a,t),a=Ad(a,t),o=Rd(o),a=Rd(a),t.isWebGL2&&t.isRawShaderMaterial!==!0&&(_=`#version 300 es
`,m=[g,"precision mediump sampler2DArray;","#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+m,b=["precision mediump sampler2DArray;","#define varying in",t.glslVersion===Zf?"":"layout(location = 0) out highp vec4 pc_fragColor;",t.glslVersion===Zf?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+b);let E=_+m+o,U=_+b+a,L=Sd(s,s.VERTEX_SHADER,E),w=Sd(s,s.FRAGMENT_SHADER,U);s.attachShader(p,L),s.attachShader(p,w),t.index0AttributeName!==void 0?s.bindAttribLocation(p,0,t.index0AttributeName):t.morphTargets===!0&&s.bindAttribLocation(p,0,"position"),s.linkProgram(p);function D(z){if(n.debug.checkShaderErrors){let W=s.getProgramInfoLog(p).trim(),R=s.getShaderInfoLog(L).trim(),B=s.getShaderInfoLog(w).trim(),H=!0,Y=!0;if(s.getProgramParameter(p,s.LINK_STATUS)===!1)if(H=!1,typeof n.debug.onShaderError=="function")n.debug.onShaderError(s,p,L,w);else{let Q=Td(s,L,"vertex"),$=Td(s,w,"fragment");console.error("THREE.WebGLProgram: Shader Error "+s.getError()+" - VALIDATE_STATUS "+s.getProgramParameter(p,s.VALIDATE_STATUS)+`

Program Info Log: `+W+`
`+Q+`
`+$)}else W!==""?console.warn("THREE.WebGLProgram: Program Info Log:",W):(R===""||B==="")&&(Y=!1);Y&&(z.diagnostics={runnable:H,programLog:W,vertexShader:{log:R,prefix:m},fragmentShader:{log:B,prefix:b}})}s.deleteShader(L),s.deleteShader(w),M=new Dr(s,p),v=gv(s,p)}let M;this.getUniforms=function(){return M===void 0&&D(this),M};let v;this.getAttributes=function(){return v===void 0&&D(this),v};let I=t.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return I===!1&&(I=s.getProgramParameter(p,av)),I},this.destroy=function(){i.releaseStatesOfProgram(this),s.deleteProgram(p),this.program=void 0},this.type=t.shaderType,this.name=t.shaderName,this.id=lv++,this.cacheKey=e,this.usedTimes=1,this.program=p,this.vertexShader=L,this.fragmentShader=w,this}var Rv=0,Ah=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e){let t=e.vertexShader,i=e.fragmentShader,s=this._getShaderStage(t),r=this._getShaderStage(i),o=this._getShaderCacheForMaterial(e);return o.has(s)===!1&&(o.add(s),s.usedTimes++),o.has(r)===!1&&(o.add(r),r.usedTimes++),this}remove(e){let t=this.materialCache.get(e);for(let i of t)i.usedTimes--,i.usedTimes===0&&this.shaderCache.delete(i.code);return this.materialCache.delete(e),this}getVertexShaderID(e){return this._getShaderStage(e.vertexShader).id}getFragmentShaderID(e){return this._getShaderStage(e.fragmentShader).id}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){let t=this.materialCache,i=t.get(e);return i===void 0&&(i=new Set,t.set(e,i)),i}_getShaderStage(e){let t=this.shaderCache,i=t.get(e);return i===void 0&&(i=new Rh(e),t.set(e,i)),i}},Rh=class{constructor(e){this.id=Rv++,this.code=e,this.usedTimes=0}};function Cv(n,e,t,i,s,r,o){let a=new No,l=new Ah,c=[],h=s.isWebGL2,f=s.logarithmicDepthBuffer,u=s.vertexTextures,d=s.precision,g={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distanceRGBA",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function y(M){return M===0?"uv":`uv${M}`}function p(M,v,I,z,W){let R=z.fog,B=W.geometry,H=M.isMeshStandardMaterial?z.environment:null,Y=(M.isMeshStandardMaterial?t:e).get(M.envMap||H),Q=Y&&Y.mapping===Pl?Y.image.height:null,$=g[M.type];M.precision!==null&&(d=s.getMaxPrecision(M.precision),d!==M.precision&&console.warn("THREE.WebGLProgram.getParameters:",M.precision,"not supported, using",d,"instead."));let re=B.morphAttributes.position||B.morphAttributes.normal||B.morphAttributes.color,ae=re!==void 0?re.length:0,pe=0;B.morphAttributes.position!==void 0&&(pe=1),B.morphAttributes.normal!==void 0&&(pe=2),B.morphAttributes.color!==void 0&&(pe=3);let q,ie,Ee,Re;if($){let wn=bi[$];q=wn.vertexShader,ie=wn.fragmentShader}else q=M.vertexShader,ie=M.fragmentShader,l.update(M),Ee=l.getVertexShaderID(M),Re=l.getFragmentShaderID(M);let Ae=n.getRenderTarget(),Xe=W.isInstancedMesh===!0,Ye=W.isBatchedMesh===!0,Le=!!M.map,Ze=!!M.matcap,F=!!Y,_e=!!M.aoMap,te=!!M.lightMap,de=!!M.bumpMap,ne=!!M.normalMap,Ue=!!M.displacementMap,we=!!M.emissiveMap,C=!!M.metalnessMap,S=!!M.roughnessMap,G=M.anisotropy>0,ue=M.clearcoat>0,le=M.iridescence>0,oe=M.sheen>0,Ie=M.transmission>0,Te=G&&!!M.anisotropyMap,Ce=ue&&!!M.clearcoatMap,Fe=ue&&!!M.clearcoatNormalMap,$e=ue&&!!M.clearcoatRoughnessMap,ce=le&&!!M.iridescenceMap,at=le&&!!M.iridescenceThicknessMap,N=oe&&!!M.sheenColorMap,he=oe&&!!M.sheenRoughnessMap,Me=!!M.specularMap,me=!!M.specularColorMap,Ne=!!M.specularIntensityMap,lt=Ie&&!!M.transmissionMap,pt=Ie&&!!M.thicknessMap,rt=!!M.gradientMap,be=!!M.alphaMap,k=M.alphaTest>0,ve=!!M.alphaHash,xe=!!M.extensions,Ge=!!B.attributes.uv1,ze=!!B.attributes.uv2,yt=!!B.attributes.uv3,xt=fs;return M.toneMapped&&(Ae===null||Ae.isXRRenderTarget===!0)&&(xt=n.toneMapping),{isWebGL2:h,shaderID:$,shaderType:M.type,shaderName:M.name,vertexShader:q,fragmentShader:ie,defines:M.defines,customVertexShaderID:Ee,customFragmentShaderID:Re,isRawShaderMaterial:M.isRawShaderMaterial===!0,glslVersion:M.glslVersion,precision:d,batching:Ye,instancing:Xe,instancingColor:Xe&&W.instanceColor!==null,supportsVertexTextures:u,outputColorSpace:Ae===null?n.outputColorSpace:Ae.isXRRenderTarget===!0?Ae.texture.colorSpace:Gi,map:Le,matcap:Ze,envMap:F,envMapMode:F&&Y.mapping,envMapCubeUVHeight:Q,aoMap:_e,lightMap:te,bumpMap:de,normalMap:ne,displacementMap:u&&Ue,emissiveMap:we,normalMapObjectSpace:ne&&M.normalMapType===Nm,normalMapTangentSpace:ne&&M.normalMapType===sp,metalnessMap:C,roughnessMap:S,anisotropy:G,anisotropyMap:Te,clearcoat:ue,clearcoatMap:Ce,clearcoatNormalMap:Fe,clearcoatRoughnessMap:$e,iridescence:le,iridescenceMap:ce,iridescenceThicknessMap:at,sheen:oe,sheenColorMap:N,sheenRoughnessMap:he,specularMap:Me,specularColorMap:me,specularIntensityMap:Ne,transmission:Ie,transmissionMap:lt,thicknessMap:pt,gradientMap:rt,opaque:M.transparent===!1&&M.blending===us,alphaMap:be,alphaTest:k,alphaHash:ve,combine:M.combine,mapUv:Le&&y(M.map.channel),aoMapUv:_e&&y(M.aoMap.channel),lightMapUv:te&&y(M.lightMap.channel),bumpMapUv:de&&y(M.bumpMap.channel),normalMapUv:ne&&y(M.normalMap.channel),displacementMapUv:Ue&&y(M.displacementMap.channel),emissiveMapUv:we&&y(M.emissiveMap.channel),metalnessMapUv:C&&y(M.metalnessMap.channel),roughnessMapUv:S&&y(M.roughnessMap.channel),anisotropyMapUv:Te&&y(M.anisotropyMap.channel),clearcoatMapUv:Ce&&y(M.clearcoatMap.channel),clearcoatNormalMapUv:Fe&&y(M.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:$e&&y(M.clearcoatRoughnessMap.channel),iridescenceMapUv:ce&&y(M.iridescenceMap.channel),iridescenceThicknessMapUv:at&&y(M.iridescenceThicknessMap.channel),sheenColorMapUv:N&&y(M.sheenColorMap.channel),sheenRoughnessMapUv:he&&y(M.sheenRoughnessMap.channel),specularMapUv:Me&&y(M.specularMap.channel),specularColorMapUv:me&&y(M.specularColorMap.channel),specularIntensityMapUv:Ne&&y(M.specularIntensityMap.channel),transmissionMapUv:lt&&y(M.transmissionMap.channel),thicknessMapUv:pt&&y(M.thicknessMap.channel),alphaMapUv:be&&y(M.alphaMap.channel),vertexTangents:!!B.attributes.tangent&&(ne||G),vertexColors:M.vertexColors,vertexAlphas:M.vertexColors===!0&&!!B.attributes.color&&B.attributes.color.itemSize===4,vertexUv1s:Ge,vertexUv2s:ze,vertexUv3s:yt,pointsUvs:W.isPoints===!0&&!!B.attributes.uv&&(Le||be),fog:!!R,useFog:M.fog===!0,fogExp2:R&&R.isFogExp2,flatShading:M.flatShading===!0,sizeAttenuation:M.sizeAttenuation===!0,logarithmicDepthBuffer:f,skinning:W.isSkinnedMesh===!0,morphTargets:B.morphAttributes.position!==void 0,morphNormals:B.morphAttributes.normal!==void 0,morphColors:B.morphAttributes.color!==void 0,morphTargetsCount:ae,morphTextureStride:pe,numDirLights:v.directional.length,numPointLights:v.point.length,numSpotLights:v.spot.length,numSpotLightMaps:v.spotLightMap.length,numRectAreaLights:v.rectArea.length,numHemiLights:v.hemi.length,numDirLightShadows:v.directionalShadowMap.length,numPointLightShadows:v.pointShadowMap.length,numSpotLightShadows:v.spotShadowMap.length,numSpotLightShadowsWithMaps:v.numSpotLightShadowsWithMaps,numLightProbes:v.numLightProbes,numClippingPlanes:o.numPlanes,numClipIntersection:o.numIntersection,dithering:M.dithering,shadowMapEnabled:n.shadowMap.enabled&&I.length>0,shadowMapType:n.shadowMap.type,toneMapping:xt,useLegacyLights:n._useLegacyLights,decodeVideoTexture:Le&&M.map.isVideoTexture===!0&&Et.getTransfer(M.map.colorSpace)===Pt,premultipliedAlpha:M.premultipliedAlpha,doubleSided:M.side===gt,flipSided:M.side===jt,useDepthPacking:M.depthPacking>=0,depthPacking:M.depthPacking||0,index0AttributeName:M.index0AttributeName,extensionDerivatives:xe&&M.extensions.derivatives===!0,extensionFragDepth:xe&&M.extensions.fragDepth===!0,extensionDrawBuffers:xe&&M.extensions.drawBuffers===!0,extensionShaderTextureLOD:xe&&M.extensions.shaderTextureLOD===!0,extensionClipCullDistance:xe&&M.extensions.clipCullDistance&&i.has("WEBGL_clip_cull_distance"),rendererExtensionFragDepth:h||i.has("EXT_frag_depth"),rendererExtensionDrawBuffers:h||i.has("WEBGL_draw_buffers"),rendererExtensionShaderTextureLod:h||i.has("EXT_shader_texture_lod"),rendererExtensionParallelShaderCompile:i.has("KHR_parallel_shader_compile"),customProgramCacheKey:M.customProgramCacheKey()}}function m(M){let v=[];if(M.shaderID?v.push(M.shaderID):(v.push(M.customVertexShaderID),v.push(M.customFragmentShaderID)),M.defines!==void 0)for(let I in M.defines)v.push(I),v.push(M.defines[I]);return M.isRawShaderMaterial===!1&&(b(v,M),_(v,M),v.push(n.outputColorSpace)),v.push(M.customProgramCacheKey),v.join()}function b(M,v){M.push(v.precision),M.push(v.outputColorSpace),M.push(v.envMapMode),M.push(v.envMapCubeUVHeight),M.push(v.mapUv),M.push(v.alphaMapUv),M.push(v.lightMapUv),M.push(v.aoMapUv),M.push(v.bumpMapUv),M.push(v.normalMapUv),M.push(v.displacementMapUv),M.push(v.emissiveMapUv),M.push(v.metalnessMapUv),M.push(v.roughnessMapUv),M.push(v.anisotropyMapUv),M.push(v.clearcoatMapUv),M.push(v.clearcoatNormalMapUv),M.push(v.clearcoatRoughnessMapUv),M.push(v.iridescenceMapUv),M.push(v.iridescenceThicknessMapUv),M.push(v.sheenColorMapUv),M.push(v.sheenRoughnessMapUv),M.push(v.specularMapUv),M.push(v.specularColorMapUv),M.push(v.specularIntensityMapUv),M.push(v.transmissionMapUv),M.push(v.thicknessMapUv),M.push(v.combine),M.push(v.fogExp2),M.push(v.sizeAttenuation),M.push(v.morphTargetsCount),M.push(v.morphAttributeCount),M.push(v.numDirLights),M.push(v.numPointLights),M.push(v.numSpotLights),M.push(v.numSpotLightMaps),M.push(v.numHemiLights),M.push(v.numRectAreaLights),M.push(v.numDirLightShadows),M.push(v.numPointLightShadows),M.push(v.numSpotLightShadows),M.push(v.numSpotLightShadowsWithMaps),M.push(v.numLightProbes),M.push(v.shadowMapType),M.push(v.toneMapping),M.push(v.numClippingPlanes),M.push(v.numClipIntersection),M.push(v.depthPacking)}function _(M,v){a.disableAll(),v.isWebGL2&&a.enable(0),v.supportsVertexTextures&&a.enable(1),v.instancing&&a.enable(2),v.instancingColor&&a.enable(3),v.matcap&&a.enable(4),v.envMap&&a.enable(5),v.normalMapObjectSpace&&a.enable(6),v.normalMapTangentSpace&&a.enable(7),v.clearcoat&&a.enable(8),v.iridescence&&a.enable(9),v.alphaTest&&a.enable(10),v.vertexColors&&a.enable(11),v.vertexAlphas&&a.enable(12),v.vertexUv1s&&a.enable(13),v.vertexUv2s&&a.enable(14),v.vertexUv3s&&a.enable(15),v.vertexTangents&&a.enable(16),v.anisotropy&&a.enable(17),v.alphaHash&&a.enable(18),v.batching&&a.enable(19),M.push(a.mask),a.disableAll(),v.fog&&a.enable(0),v.useFog&&a.enable(1),v.flatShading&&a.enable(2),v.logarithmicDepthBuffer&&a.enable(3),v.skinning&&a.enable(4),v.morphTargets&&a.enable(5),v.morphNormals&&a.enable(6),v.morphColors&&a.enable(7),v.premultipliedAlpha&&a.enable(8),v.shadowMapEnabled&&a.enable(9),v.useLegacyLights&&a.enable(10),v.doubleSided&&a.enable(11),v.flipSided&&a.enable(12),v.useDepthPacking&&a.enable(13),v.dithering&&a.enable(14),v.transmission&&a.enable(15),v.sheen&&a.enable(16),v.opaque&&a.enable(17),v.pointsUvs&&a.enable(18),v.decodeVideoTexture&&a.enable(19),M.push(a.mask)}function E(M){let v=g[M.type],I;if(v){let z=bi[v];I=ys.clone(z.uniforms)}else I=M.uniforms;return I}function U(M,v){let I;for(let z=0,W=c.length;z<W;z++){let R=c[z];if(R.cacheKey===v){I=R,++I.usedTimes;break}}return I===void 0&&(I=new Av(n,v,M,r),c.push(I)),I}function L(M){if(--M.usedTimes===0){let v=c.indexOf(M);c[v]=c[c.length-1],c.pop(),M.destroy()}}function w(M){l.remove(M)}function D(){l.dispose()}return{getParameters:p,getProgramCacheKey:m,getUniforms:E,acquireProgram:U,releaseProgram:L,releaseShaderCache:w,programs:c,dispose:D}}function Pv(){let n=new WeakMap;function e(r){let o=n.get(r);return o===void 0&&(o={},n.set(r,o)),o}function t(r){n.delete(r)}function i(r,o,a){n.get(r)[o]=a}function s(){n=new WeakMap}return{get:e,remove:t,update:i,dispose:s}}function Iv(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.material.id!==e.material.id?n.material.id-e.material.id:n.z!==e.z?n.z-e.z:n.id-e.id}function Pd(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.z!==e.z?e.z-n.z:n.id-e.id}function Id(){let n=[],e=0,t=[],i=[],s=[];function r(){e=0,t.length=0,i.length=0,s.length=0}function o(f,u,d,g,y,p){let m=n[e];return m===void 0?(m={id:f.id,object:f,geometry:u,material:d,groupOrder:g,renderOrder:f.renderOrder,z:y,group:p},n[e]=m):(m.id=f.id,m.object=f,m.geometry=u,m.material=d,m.groupOrder=g,m.renderOrder=f.renderOrder,m.z=y,m.group=p),e++,m}function a(f,u,d,g,y,p){let m=o(f,u,d,g,y,p);d.transmission>0?i.push(m):d.transparent===!0?s.push(m):t.push(m)}function l(f,u,d,g,y,p){let m=o(f,u,d,g,y,p);d.transmission>0?i.unshift(m):d.transparent===!0?s.unshift(m):t.unshift(m)}function c(f,u){t.length>1&&t.sort(f||Iv),i.length>1&&i.sort(u||Pd),s.length>1&&s.sort(u||Pd)}function h(){for(let f=e,u=n.length;f<u;f++){let d=n[f];if(d.id===null)break;d.id=null,d.object=null,d.geometry=null,d.material=null,d.group=null}}return{opaque:t,transmissive:i,transparent:s,init:r,push:a,unshift:l,finish:h,sort:c}}function Lv(){let n=new WeakMap;function e(i,s){let r=n.get(i),o;return r===void 0?(o=new Id,n.set(i,[o])):s>=r.length?(o=new Id,r.push(o)):o=r[s],o}function t(){n=new WeakMap}return{get:e,dispose:t}}function Dv(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"DirectionalLight":t={direction:new x,color:new ge};break;case"SpotLight":t={position:new x,direction:new x,color:new ge,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":t={position:new x,color:new ge,distance:0,decay:0};break;case"HemisphereLight":t={direction:new x,skyColor:new ge,groundColor:new ge};break;case"RectAreaLight":t={color:new ge,position:new x,halfWidth:new x,halfHeight:new x};break}return n[e.id]=t,t}}}function Uv(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"DirectionalLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new j};break;case"SpotLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new j};break;case"PointLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new j,shadowCameraNear:1,shadowCameraFar:1e3};break}return n[e.id]=t,t}}}var Nv=0;function zv(n,e){return(e.castShadow?2:0)-(n.castShadow?2:0)+(e.map?1:0)-(n.map?1:0)}function Ov(n,e){let t=new Dv,i=Uv(),s={version:0,hash:{directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let h=0;h<9;h++)s.probe.push(new x);let r=new x,o=new Rt,a=new Rt;function l(h,f){let u=0,d=0,g=0;for(let z=0;z<9;z++)s.probe[z].set(0,0,0);let y=0,p=0,m=0,b=0,_=0,E=0,U=0,L=0,w=0,D=0,M=0;h.sort(zv);let v=f===!0?Math.PI:1;for(let z=0,W=h.length;z<W;z++){let R=h[z],B=R.color,H=R.intensity,Y=R.distance,Q=R.shadow&&R.shadow.map?R.shadow.map.texture:null;if(R.isAmbientLight)u+=B.r*H*v,d+=B.g*H*v,g+=B.b*H*v;else if(R.isLightProbe){for(let $=0;$<9;$++)s.probe[$].addScaledVector(R.sh.coefficients[$],H);M++}else if(R.isDirectionalLight){let $=t.get(R);if($.color.copy(R.color).multiplyScalar(R.intensity*v),R.castShadow){let re=R.shadow,ae=i.get(R);ae.shadowBias=re.bias,ae.shadowNormalBias=re.normalBias,ae.shadowRadius=re.radius,ae.shadowMapSize=re.mapSize,s.directionalShadow[y]=ae,s.directionalShadowMap[y]=Q,s.directionalShadowMatrix[y]=R.shadow.matrix,E++}s.directional[y]=$,y++}else if(R.isSpotLight){let $=t.get(R);$.position.setFromMatrixPosition(R.matrixWorld),$.color.copy(B).multiplyScalar(H*v),$.distance=Y,$.coneCos=Math.cos(R.angle),$.penumbraCos=Math.cos(R.angle*(1-R.penumbra)),$.decay=R.decay,s.spot[m]=$;let re=R.shadow;if(R.map&&(s.spotLightMap[w]=R.map,w++,re.updateMatrices(R),R.castShadow&&D++),s.spotLightMatrix[m]=re.matrix,R.castShadow){let ae=i.get(R);ae.shadowBias=re.bias,ae.shadowNormalBias=re.normalBias,ae.shadowRadius=re.radius,ae.shadowMapSize=re.mapSize,s.spotShadow[m]=ae,s.spotShadowMap[m]=Q,L++}m++}else if(R.isRectAreaLight){let $=t.get(R);$.color.copy(B).multiplyScalar(H),$.halfWidth.set(R.width*.5,0,0),$.halfHeight.set(0,R.height*.5,0),s.rectArea[b]=$,b++}else if(R.isPointLight){let $=t.get(R);if($.color.copy(R.color).multiplyScalar(R.intensity*v),$.distance=R.distance,$.decay=R.decay,R.castShadow){let re=R.shadow,ae=i.get(R);ae.shadowBias=re.bias,ae.shadowNormalBias=re.normalBias,ae.shadowRadius=re.radius,ae.shadowMapSize=re.mapSize,ae.shadowCameraNear=re.camera.near,ae.shadowCameraFar=re.camera.far,s.pointShadow[p]=ae,s.pointShadowMap[p]=Q,s.pointShadowMatrix[p]=R.shadow.matrix,U++}s.point[p]=$,p++}else if(R.isHemisphereLight){let $=t.get(R);$.skyColor.copy(R.color).multiplyScalar(H*v),$.groundColor.copy(R.groundColor).multiplyScalar(H*v),s.hemi[_]=$,_++}}b>0&&(e.isWebGL2?n.has("OES_texture_float_linear")===!0?(s.rectAreaLTC1=Se.LTC_FLOAT_1,s.rectAreaLTC2=Se.LTC_FLOAT_2):(s.rectAreaLTC1=Se.LTC_HALF_1,s.rectAreaLTC2=Se.LTC_HALF_2):n.has("OES_texture_float_linear")===!0?(s.rectAreaLTC1=Se.LTC_FLOAT_1,s.rectAreaLTC2=Se.LTC_FLOAT_2):n.has("OES_texture_half_float_linear")===!0?(s.rectAreaLTC1=Se.LTC_HALF_1,s.rectAreaLTC2=Se.LTC_HALF_2):console.error("THREE.WebGLRenderer: Unable to use RectAreaLight. Missing WebGL extensions.")),s.ambient[0]=u,s.ambient[1]=d,s.ambient[2]=g;let I=s.hash;(I.directionalLength!==y||I.pointLength!==p||I.spotLength!==m||I.rectAreaLength!==b||I.hemiLength!==_||I.numDirectionalShadows!==E||I.numPointShadows!==U||I.numSpotShadows!==L||I.numSpotMaps!==w||I.numLightProbes!==M)&&(s.directional.length=y,s.spot.length=m,s.rectArea.length=b,s.point.length=p,s.hemi.length=_,s.directionalShadow.length=E,s.directionalShadowMap.length=E,s.pointShadow.length=U,s.pointShadowMap.length=U,s.spotShadow.length=L,s.spotShadowMap.length=L,s.directionalShadowMatrix.length=E,s.pointShadowMatrix.length=U,s.spotLightMatrix.length=L+w-D,s.spotLightMap.length=w,s.numSpotLightShadowsWithMaps=D,s.numLightProbes=M,I.directionalLength=y,I.pointLength=p,I.spotLength=m,I.rectAreaLength=b,I.hemiLength=_,I.numDirectionalShadows=E,I.numPointShadows=U,I.numSpotShadows=L,I.numSpotMaps=w,I.numLightProbes=M,s.version=Nv++)}function c(h,f){let u=0,d=0,g=0,y=0,p=0,m=f.matrixWorldInverse;for(let b=0,_=h.length;b<_;b++){let E=h[b];if(E.isDirectionalLight){let U=s.directional[u];U.direction.setFromMatrixPosition(E.matrixWorld),r.setFromMatrixPosition(E.target.matrixWorld),U.direction.sub(r),U.direction.transformDirection(m),u++}else if(E.isSpotLight){let U=s.spot[g];U.position.setFromMatrixPosition(E.matrixWorld),U.position.applyMatrix4(m),U.direction.setFromMatrixPosition(E.matrixWorld),r.setFromMatrixPosition(E.target.matrixWorld),U.direction.sub(r),U.direction.transformDirection(m),g++}else if(E.isRectAreaLight){let U=s.rectArea[y];U.position.setFromMatrixPosition(E.matrixWorld),U.position.applyMatrix4(m),a.identity(),o.copy(E.matrixWorld),o.premultiply(m),a.extractRotation(o),U.halfWidth.set(E.width*.5,0,0),U.halfHeight.set(0,E.height*.5,0),U.halfWidth.applyMatrix4(a),U.halfHeight.applyMatrix4(a),y++}else if(E.isPointLight){let U=s.point[d];U.position.setFromMatrixPosition(E.matrixWorld),U.position.applyMatrix4(m),d++}else if(E.isHemisphereLight){let U=s.hemi[p];U.direction.setFromMatrixPosition(E.matrixWorld),U.direction.transformDirection(m),p++}}}return{setup:l,setupView:c,state:s}}function Ld(n,e){let t=new Ov(n,e),i=[],s=[];function r(){i.length=0,s.length=0}function o(f){i.push(f)}function a(f){s.push(f)}function l(f){t.setup(i,f)}function c(f){t.setupView(i,f)}return{init:r,state:{lightsArray:i,shadowsArray:s,lights:t},setupLights:l,setupLightsView:c,pushLight:o,pushShadow:a}}function Fv(n,e){let t=new WeakMap;function i(r,o=0){let a=t.get(r),l;return a===void 0?(l=new Ld(n,e),t.set(r,[l])):o>=a.length?(l=new Ld(n,e),a.push(l)):l=a[o],l}function s(){t=new WeakMap}return{get:i,dispose:s}}var Ch=class extends Ri{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=Dm,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}},Ph=class extends Ri{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}},kv=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,Bv=`uniform sampler2D shadow_pass;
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
}`;function Hv(n,e,t){let i=new zo,s=new j,r=new j,o=new zt,a=new Ch({depthPacking:Um}),l=new Ph,c={},h=t.maxTextureSize,f={[Ti]:jt,[jt]:Ti,[gt]:gt},u=new Jt({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new j},radius:{value:4}},vertexShader:kv,fragmentShader:Bv}),d=u.clone();d.defines.HORIZONTAL_PASS=1;let g=new Ut;g.setAttribute("position",new bn(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let y=new it(g,u),p=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=Yd;let m=this.type;this.render=function(L,w,D){if(p.enabled===!1||p.autoUpdate===!1&&p.needsUpdate===!1||L.length===0)return;let M=n.getRenderTarget(),v=n.getActiveCubeFace(),I=n.getActiveMipmapLevel(),z=n.state;z.setBlending(Ei),z.buffers.color.setClear(1,1,1,1),z.buffers.depth.setTest(!0),z.setScissorTest(!1);let W=m!==Hi&&this.type===Hi,R=m===Hi&&this.type!==Hi;for(let B=0,H=L.length;B<H;B++){let Y=L[B],Q=Y.shadow;if(Q===void 0){console.warn("THREE.WebGLShadowMap:",Y,"has no shadow.");continue}if(Q.autoUpdate===!1&&Q.needsUpdate===!1)continue;s.copy(Q.mapSize);let $=Q.getFrameExtents();if(s.multiply($),r.copy(Q.mapSize),(s.x>h||s.y>h)&&(s.x>h&&(r.x=Math.floor(h/$.x),s.x=r.x*$.x,Q.mapSize.x=r.x),s.y>h&&(r.y=Math.floor(h/$.y),s.y=r.y*$.y,Q.mapSize.y=r.y)),Q.map===null||W===!0||R===!0){let ae=this.type!==Hi?{minFilter:Pn,magFilter:Pn}:{};Q.map!==null&&Q.map.dispose(),Q.map=new hn(s.x,s.y,ae),Q.map.texture.name=Y.name+".shadowMap",Q.camera.updateProjectionMatrix()}n.setRenderTarget(Q.map),n.clear();let re=Q.getViewportCount();for(let ae=0;ae<re;ae++){let pe=Q.getViewport(ae);o.set(r.x*pe.x,r.y*pe.y,r.x*pe.z,r.y*pe.w),z.viewport(o),Q.updateMatrices(Y,ae),i=Q.getFrustum(),E(w,D,Q.camera,Y,this.type)}Q.isPointLightShadow!==!0&&this.type===Hi&&b(Q,D),Q.needsUpdate=!1}m=this.type,p.needsUpdate=!1,n.setRenderTarget(M,v,I)};function b(L,w){let D=e.update(y);u.defines.VSM_SAMPLES!==L.blurSamples&&(u.defines.VSM_SAMPLES=L.blurSamples,d.defines.VSM_SAMPLES=L.blurSamples,u.needsUpdate=!0,d.needsUpdate=!0),L.mapPass===null&&(L.mapPass=new hn(s.x,s.y)),u.uniforms.shadow_pass.value=L.map.texture,u.uniforms.resolution.value=L.mapSize,u.uniforms.radius.value=L.radius,n.setRenderTarget(L.mapPass),n.clear(),n.renderBufferDirect(w,null,D,u,y,null),d.uniforms.shadow_pass.value=L.mapPass.texture,d.uniforms.resolution.value=L.mapSize,d.uniforms.radius.value=L.radius,n.setRenderTarget(L.map),n.clear(),n.renderBufferDirect(w,null,D,d,y,null)}function _(L,w,D,M){let v=null,I=D.isPointLight===!0?L.customDistanceMaterial:L.customDepthMaterial;if(I!==void 0)v=I;else if(v=D.isPointLight===!0?l:a,n.localClippingEnabled&&w.clipShadows===!0&&Array.isArray(w.clippingPlanes)&&w.clippingPlanes.length!==0||w.displacementMap&&w.displacementScale!==0||w.alphaMap&&w.alphaTest>0||w.map&&w.alphaTest>0){let z=v.uuid,W=w.uuid,R=c[z];R===void 0&&(R={},c[z]=R);let B=R[W];B===void 0&&(B=v.clone(),R[W]=B,w.addEventListener("dispose",U)),v=B}if(v.visible=w.visible,v.wireframe=w.wireframe,M===Hi?v.side=w.shadowSide!==null?w.shadowSide:w.side:v.side=w.shadowSide!==null?w.shadowSide:f[w.side],v.alphaMap=w.alphaMap,v.alphaTest=w.alphaTest,v.map=w.map,v.clipShadows=w.clipShadows,v.clippingPlanes=w.clippingPlanes,v.clipIntersection=w.clipIntersection,v.displacementMap=w.displacementMap,v.displacementScale=w.displacementScale,v.displacementBias=w.displacementBias,v.wireframeLinewidth=w.wireframeLinewidth,v.linewidth=w.linewidth,D.isPointLight===!0&&v.isMeshDistanceMaterial===!0){let z=n.properties.get(v);z.light=D}return v}function E(L,w,D,M,v){if(L.visible===!1)return;if(L.layers.test(w.layers)&&(L.isMesh||L.isLine||L.isPoints)&&(L.castShadow||L.receiveShadow&&v===Hi)&&(!L.frustumCulled||i.intersectsObject(L))){L.modelViewMatrix.multiplyMatrices(D.matrixWorldInverse,L.matrixWorld);let W=e.update(L),R=L.material;if(Array.isArray(R)){let B=W.groups;for(let H=0,Y=B.length;H<Y;H++){let Q=B[H],$=R[Q.materialIndex];if($&&$.visible){let re=_(L,$,M,v);L.onBeforeShadow(n,L,w,D,W,re,Q),n.renderBufferDirect(D,null,W,re,L,Q),L.onAfterShadow(n,L,w,D,W,re,Q)}}}else if(R.visible){let B=_(L,R,M,v);L.onBeforeShadow(n,L,w,D,W,B,null),n.renderBufferDirect(D,null,W,B,L,null),L.onAfterShadow(n,L,w,D,W,B,null)}}let z=L.children;for(let W=0,R=z.length;W<R;W++)E(z[W],w,D,M,v)}function U(L){L.target.removeEventListener("dispose",U);for(let D in c){let M=c[D],v=L.target.uuid;v in M&&(M[v].dispose(),delete M[v])}}}function Vv(n,e,t){let i=t.isWebGL2;function s(){let k=!1,ve=new zt,xe=null,Ge=new zt(0,0,0,0);return{setMask:function(ze){xe!==ze&&!k&&(n.colorMask(ze,ze,ze,ze),xe=ze)},setLocked:function(ze){k=ze},setClear:function(ze,yt,xt,rn,wn){wn===!0&&(ze*=rn,yt*=rn,xt*=rn),ve.set(ze,yt,xt,rn),Ge.equals(ve)===!1&&(n.clearColor(ze,yt,xt,rn),Ge.copy(ve))},reset:function(){k=!1,xe=null,Ge.set(-1,0,0,0)}}}function r(){let k=!1,ve=null,xe=null,Ge=null;return{setTest:function(ze){ze?Ye(n.DEPTH_TEST):Le(n.DEPTH_TEST)},setMask:function(ze){ve!==ze&&!k&&(n.depthMask(ze),ve=ze)},setFunc:function(ze){if(xe!==ze){switch(ze){case pm:n.depthFunc(n.NEVER);break;case mm:n.depthFunc(n.ALWAYS);break;case gm:n.depthFunc(n.LESS);break;case $a:n.depthFunc(n.LEQUAL);break;case ym:n.depthFunc(n.EQUAL);break;case _m:n.depthFunc(n.GEQUAL);break;case vm:n.depthFunc(n.GREATER);break;case xm:n.depthFunc(n.NOTEQUAL);break;default:n.depthFunc(n.LEQUAL)}xe=ze}},setLocked:function(ze){k=ze},setClear:function(ze){Ge!==ze&&(n.clearDepth(ze),Ge=ze)},reset:function(){k=!1,ve=null,xe=null,Ge=null}}}function o(){let k=!1,ve=null,xe=null,Ge=null,ze=null,yt=null,xt=null,rn=null,wn=null;return{setTest:function(Dt){k||(Dt?Ye(n.STENCIL_TEST):Le(n.STENCIL_TEST))},setMask:function(Dt){ve!==Dt&&!k&&(n.stencilMask(Dt),ve=Dt)},setFunc:function(Dt,An,xi){(xe!==Dt||Ge!==An||ze!==xi)&&(n.stencilFunc(Dt,An,xi),xe=Dt,Ge=An,ze=xi)},setOp:function(Dt,An,xi){(yt!==Dt||xt!==An||rn!==xi)&&(n.stencilOp(Dt,An,xi),yt=Dt,xt=An,rn=xi)},setLocked:function(Dt){k=Dt},setClear:function(Dt){wn!==Dt&&(n.clearStencil(Dt),wn=Dt)},reset:function(){k=!1,ve=null,xe=null,Ge=null,ze=null,yt=null,xt=null,rn=null,wn=null}}}let a=new s,l=new r,c=new o,h=new WeakMap,f=new WeakMap,u={},d={},g=new WeakMap,y=[],p=null,m=!1,b=null,_=null,E=null,U=null,L=null,w=null,D=null,M=new ge(0,0,0),v=0,I=!1,z=null,W=null,R=null,B=null,H=null,Y=n.getParameter(n.MAX_COMBINED_TEXTURE_IMAGE_UNITS),Q=!1,$=0,re=n.getParameter(n.VERSION);re.indexOf("WebGL")!==-1?($=parseFloat(/^WebGL (\d)/.exec(re)[1]),Q=$>=1):re.indexOf("OpenGL ES")!==-1&&($=parseFloat(/^OpenGL ES (\d)/.exec(re)[1]),Q=$>=2);let ae=null,pe={},q=n.getParameter(n.SCISSOR_BOX),ie=n.getParameter(n.VIEWPORT),Ee=new zt().fromArray(q),Re=new zt().fromArray(ie);function Ae(k,ve,xe,Ge){let ze=new Uint8Array(4),yt=n.createTexture();n.bindTexture(k,yt),n.texParameteri(k,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(k,n.TEXTURE_MAG_FILTER,n.NEAREST);for(let xt=0;xt<xe;xt++)i&&(k===n.TEXTURE_3D||k===n.TEXTURE_2D_ARRAY)?n.texImage3D(ve,0,n.RGBA,1,1,Ge,0,n.RGBA,n.UNSIGNED_BYTE,ze):n.texImage2D(ve+xt,0,n.RGBA,1,1,0,n.RGBA,n.UNSIGNED_BYTE,ze);return yt}let Xe={};Xe[n.TEXTURE_2D]=Ae(n.TEXTURE_2D,n.TEXTURE_2D,1),Xe[n.TEXTURE_CUBE_MAP]=Ae(n.TEXTURE_CUBE_MAP,n.TEXTURE_CUBE_MAP_POSITIVE_X,6),i&&(Xe[n.TEXTURE_2D_ARRAY]=Ae(n.TEXTURE_2D_ARRAY,n.TEXTURE_2D_ARRAY,1,1),Xe[n.TEXTURE_3D]=Ae(n.TEXTURE_3D,n.TEXTURE_3D,1,1)),a.setClear(0,0,0,1),l.setClear(1),c.setClear(0),Ye(n.DEPTH_TEST),l.setFunc($a),we(!1),C(df),Ye(n.CULL_FACE),ne(Ei);function Ye(k){u[k]!==!0&&(n.enable(k),u[k]=!0)}function Le(k){u[k]!==!1&&(n.disable(k),u[k]=!1)}function Ze(k,ve){return d[k]!==ve?(n.bindFramebuffer(k,ve),d[k]=ve,i&&(k===n.DRAW_FRAMEBUFFER&&(d[n.FRAMEBUFFER]=ve),k===n.FRAMEBUFFER&&(d[n.DRAW_FRAMEBUFFER]=ve)),!0):!1}function F(k,ve){let xe=y,Ge=!1;if(k)if(xe=g.get(ve),xe===void 0&&(xe=[],g.set(ve,xe)),k.isWebGLMultipleRenderTargets){let ze=k.texture;if(xe.length!==ze.length||xe[0]!==n.COLOR_ATTACHMENT0){for(let yt=0,xt=ze.length;yt<xt;yt++)xe[yt]=n.COLOR_ATTACHMENT0+yt;xe.length=ze.length,Ge=!0}}else xe[0]!==n.COLOR_ATTACHMENT0&&(xe[0]=n.COLOR_ATTACHMENT0,Ge=!0);else xe[0]!==n.BACK&&(xe[0]=n.BACK,Ge=!0);Ge&&(t.isWebGL2?n.drawBuffers(xe):e.get("WEBGL_draw_buffers").drawBuffersWEBGL(xe))}function _e(k){return p!==k?(n.useProgram(k),p=k,!0):!1}let te={[Ls]:n.FUNC_ADD,[Q0]:n.FUNC_SUBTRACT,[em]:n.FUNC_REVERSE_SUBTRACT};if(i)te[gf]=n.MIN,te[yf]=n.MAX;else{let k=e.get("EXT_blend_minmax");k!==null&&(te[gf]=k.MIN_EXT,te[yf]=k.MAX_EXT)}let de={[tm]:n.ZERO,[nm]:n.ONE,[im]:n.SRC_COLOR,[uh]:n.SRC_ALPHA,[cm]:n.SRC_ALPHA_SATURATE,[am]:n.DST_COLOR,[rm]:n.DST_ALPHA,[sm]:n.ONE_MINUS_SRC_COLOR,[fh]:n.ONE_MINUS_SRC_ALPHA,[lm]:n.ONE_MINUS_DST_COLOR,[om]:n.ONE_MINUS_DST_ALPHA,[hm]:n.CONSTANT_COLOR,[um]:n.ONE_MINUS_CONSTANT_COLOR,[fm]:n.CONSTANT_ALPHA,[dm]:n.ONE_MINUS_CONSTANT_ALPHA};function ne(k,ve,xe,Ge,ze,yt,xt,rn,wn,Dt){if(k===Ei){m===!0&&(Le(n.BLEND),m=!1);return}if(m===!1&&(Ye(n.BLEND),m=!0),k!==j0){if(k!==b||Dt!==I){if((_!==Ls||L!==Ls)&&(n.blendEquation(n.FUNC_ADD),_=Ls,L=Ls),Dt)switch(k){case us:n.blendFuncSeparate(n.ONE,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case wi:n.blendFunc(n.ONE,n.ONE);break;case pf:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case mf:n.blendFuncSeparate(n.ZERO,n.SRC_COLOR,n.ZERO,n.SRC_ALPHA);break;default:console.error("THREE.WebGLState: Invalid blending: ",k);break}else switch(k){case us:n.blendFuncSeparate(n.SRC_ALPHA,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case wi:n.blendFunc(n.SRC_ALPHA,n.ONE);break;case pf:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case mf:n.blendFunc(n.ZERO,n.SRC_COLOR);break;default:console.error("THREE.WebGLState: Invalid blending: ",k);break}E=null,U=null,w=null,D=null,M.set(0,0,0),v=0,b=k,I=Dt}return}ze=ze||ve,yt=yt||xe,xt=xt||Ge,(ve!==_||ze!==L)&&(n.blendEquationSeparate(te[ve],te[ze]),_=ve,L=ze),(xe!==E||Ge!==U||yt!==w||xt!==D)&&(n.blendFuncSeparate(de[xe],de[Ge],de[yt],de[xt]),E=xe,U=Ge,w=yt,D=xt),(rn.equals(M)===!1||wn!==v)&&(n.blendColor(rn.r,rn.g,rn.b,wn),M.copy(rn),v=wn),b=k,I=!1}function Ue(k,ve){k.side===gt?Le(n.CULL_FACE):Ye(n.CULL_FACE);let xe=k.side===jt;ve&&(xe=!xe),we(xe),k.blending===us&&k.transparent===!1?ne(Ei):ne(k.blending,k.blendEquation,k.blendSrc,k.blendDst,k.blendEquationAlpha,k.blendSrcAlpha,k.blendDstAlpha,k.blendColor,k.blendAlpha,k.premultipliedAlpha),l.setFunc(k.depthFunc),l.setTest(k.depthTest),l.setMask(k.depthWrite),a.setMask(k.colorWrite);let Ge=k.stencilWrite;c.setTest(Ge),Ge&&(c.setMask(k.stencilWriteMask),c.setFunc(k.stencilFunc,k.stencilRef,k.stencilFuncMask),c.setOp(k.stencilFail,k.stencilZFail,k.stencilZPass)),G(k.polygonOffset,k.polygonOffsetFactor,k.polygonOffsetUnits),k.alphaToCoverage===!0?Ye(n.SAMPLE_ALPHA_TO_COVERAGE):Le(n.SAMPLE_ALPHA_TO_COVERAGE)}function we(k){z!==k&&(k?n.frontFace(n.CW):n.frontFace(n.CCW),z=k)}function C(k){k!==K0?(Ye(n.CULL_FACE),k!==W&&(k===df?n.cullFace(n.BACK):k===$0?n.cullFace(n.FRONT):n.cullFace(n.FRONT_AND_BACK))):Le(n.CULL_FACE),W=k}function S(k){k!==R&&(Q&&n.lineWidth(k),R=k)}function G(k,ve,xe){k?(Ye(n.POLYGON_OFFSET_FILL),(B!==ve||H!==xe)&&(n.polygonOffset(ve,xe),B=ve,H=xe)):Le(n.POLYGON_OFFSET_FILL)}function ue(k){k?Ye(n.SCISSOR_TEST):Le(n.SCISSOR_TEST)}function le(k){k===void 0&&(k=n.TEXTURE0+Y-1),ae!==k&&(n.activeTexture(k),ae=k)}function oe(k,ve,xe){xe===void 0&&(ae===null?xe=n.TEXTURE0+Y-1:xe=ae);let Ge=pe[xe];Ge===void 0&&(Ge={type:void 0,texture:void 0},pe[xe]=Ge),(Ge.type!==k||Ge.texture!==ve)&&(ae!==xe&&(n.activeTexture(xe),ae=xe),n.bindTexture(k,ve||Xe[k]),Ge.type=k,Ge.texture=ve)}function Ie(){let k=pe[ae];k!==void 0&&k.type!==void 0&&(n.bindTexture(k.type,null),k.type=void 0,k.texture=void 0)}function Te(){try{n.compressedTexImage2D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function Ce(){try{n.compressedTexImage3D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function Fe(){try{n.texSubImage2D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function $e(){try{n.texSubImage3D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function ce(){try{n.compressedTexSubImage2D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function at(){try{n.compressedTexSubImage3D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function N(){try{n.texStorage2D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function he(){try{n.texStorage3D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function Me(){try{n.texImage2D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function me(){try{n.texImage3D.apply(n,arguments)}catch(k){console.error("THREE.WebGLState:",k)}}function Ne(k){Ee.equals(k)===!1&&(n.scissor(k.x,k.y,k.z,k.w),Ee.copy(k))}function lt(k){Re.equals(k)===!1&&(n.viewport(k.x,k.y,k.z,k.w),Re.copy(k))}function pt(k,ve){let xe=f.get(ve);xe===void 0&&(xe=new WeakMap,f.set(ve,xe));let Ge=xe.get(k);Ge===void 0&&(Ge=n.getUniformBlockIndex(ve,k.name),xe.set(k,Ge))}function rt(k,ve){let Ge=f.get(ve).get(k);h.get(ve)!==Ge&&(n.uniformBlockBinding(ve,Ge,k.__bindingPointIndex),h.set(ve,Ge))}function be(){n.disable(n.BLEND),n.disable(n.CULL_FACE),n.disable(n.DEPTH_TEST),n.disable(n.POLYGON_OFFSET_FILL),n.disable(n.SCISSOR_TEST),n.disable(n.STENCIL_TEST),n.disable(n.SAMPLE_ALPHA_TO_COVERAGE),n.blendEquation(n.FUNC_ADD),n.blendFunc(n.ONE,n.ZERO),n.blendFuncSeparate(n.ONE,n.ZERO,n.ONE,n.ZERO),n.blendColor(0,0,0,0),n.colorMask(!0,!0,!0,!0),n.clearColor(0,0,0,0),n.depthMask(!0),n.depthFunc(n.LESS),n.clearDepth(1),n.stencilMask(4294967295),n.stencilFunc(n.ALWAYS,0,4294967295),n.stencilOp(n.KEEP,n.KEEP,n.KEEP),n.clearStencil(0),n.cullFace(n.BACK),n.frontFace(n.CCW),n.polygonOffset(0,0),n.activeTexture(n.TEXTURE0),n.bindFramebuffer(n.FRAMEBUFFER,null),i===!0&&(n.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),n.bindFramebuffer(n.READ_FRAMEBUFFER,null)),n.useProgram(null),n.lineWidth(1),n.scissor(0,0,n.canvas.width,n.canvas.height),n.viewport(0,0,n.canvas.width,n.canvas.height),u={},ae=null,pe={},d={},g=new WeakMap,y=[],p=null,m=!1,b=null,_=null,E=null,U=null,L=null,w=null,D=null,M=new ge(0,0,0),v=0,I=!1,z=null,W=null,R=null,B=null,H=null,Ee.set(0,0,n.canvas.width,n.canvas.height),Re.set(0,0,n.canvas.width,n.canvas.height),a.reset(),l.reset(),c.reset()}return{buffers:{color:a,depth:l,stencil:c},enable:Ye,disable:Le,bindFramebuffer:Ze,drawBuffers:F,useProgram:_e,setBlending:ne,setMaterial:Ue,setFlipSided:we,setCullFace:C,setLineWidth:S,setPolygonOffset:G,setScissorTest:ue,activeTexture:le,bindTexture:oe,unbindTexture:Ie,compressedTexImage2D:Te,compressedTexImage3D:Ce,texImage2D:Me,texImage3D:me,updateUBOMapping:pt,uniformBlockBinding:rt,texStorage2D:N,texStorage3D:he,texSubImage2D:Fe,texSubImage3D:$e,compressedTexSubImage2D:ce,compressedTexSubImage3D:at,scissor:Ne,viewport:lt,reset:be}}function Gv(n,e,t,i,s,r,o){let a=s.isWebGL2,l=e.has("WEBGL_multisampled_render_to_texture")?e.get("WEBGL_multisampled_render_to_texture"):null,c=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),h=new WeakMap,f,u=new WeakMap,d=!1;try{d=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function g(C,S){return d?new OffscreenCanvas(C,S):rl("canvas")}function y(C,S,G,ue){let le=1;if((C.width>ue||C.height>ue)&&(le=ue/Math.max(C.width,C.height)),le<1||S===!0)if(typeof HTMLImageElement<"u"&&C instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&C instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&C instanceof ImageBitmap){let oe=S?sl:Math.floor,Ie=oe(le*C.width),Te=oe(le*C.height);f===void 0&&(f=g(Ie,Te));let Ce=G?g(Ie,Te):f;return Ce.width=Ie,Ce.height=Te,Ce.getContext("2d").drawImage(C,0,0,Ie,Te),console.warn("THREE.WebGLRenderer: Texture has been resized from ("+C.width+"x"+C.height+") to ("+Ie+"x"+Te+")."),Ce}else return"data"in C&&console.warn("THREE.WebGLRenderer: Image in DataTexture is too big ("+C.width+"x"+C.height+")."),C;return C}function p(C){return _h(C.width)&&_h(C.height)}function m(C){return a?!1:C.wrapS!==hi||C.wrapT!==hi||C.minFilter!==Pn&&C.minFilter!==jn}function b(C,S){return C.generateMipmaps&&S&&C.minFilter!==Pn&&C.minFilter!==jn}function _(C){n.generateMipmap(C)}function E(C,S,G,ue,le=!1){if(a===!1)return S;if(C!==null){if(n[C]!==void 0)return n[C];console.warn("THREE.WebGLRenderer: Attempt to use non-existing WebGL internal format '"+C+"'")}let oe=S;if(S===n.RED&&(G===n.FLOAT&&(oe=n.R32F),G===n.HALF_FLOAT&&(oe=n.R16F),G===n.UNSIGNED_BYTE&&(oe=n.R8)),S===n.RED_INTEGER&&(G===n.UNSIGNED_BYTE&&(oe=n.R8UI),G===n.UNSIGNED_SHORT&&(oe=n.R16UI),G===n.UNSIGNED_INT&&(oe=n.R32UI),G===n.BYTE&&(oe=n.R8I),G===n.SHORT&&(oe=n.R16I),G===n.INT&&(oe=n.R32I)),S===n.RG&&(G===n.FLOAT&&(oe=n.RG32F),G===n.HALF_FLOAT&&(oe=n.RG16F),G===n.UNSIGNED_BYTE&&(oe=n.RG8)),S===n.RGBA){let Ie=le?el:Et.getTransfer(ue);G===n.FLOAT&&(oe=n.RGBA32F),G===n.HALF_FLOAT&&(oe=n.RGBA16F),G===n.UNSIGNED_BYTE&&(oe=Ie===Pt?n.SRGB8_ALPHA8:n.RGBA8),G===n.UNSIGNED_SHORT_4_4_4_4&&(oe=n.RGBA4),G===n.UNSIGNED_SHORT_5_5_5_1&&(oe=n.RGB5_A1)}return(oe===n.R16F||oe===n.R32F||oe===n.RG16F||oe===n.RG32F||oe===n.RGBA16F||oe===n.RGBA32F)&&e.get("EXT_color_buffer_float"),oe}function U(C,S,G){return b(C,G)===!0||C.isFramebufferTexture&&C.minFilter!==Pn&&C.minFilter!==jn?Math.log2(Math.max(S.width,S.height))+1:C.mipmaps!==void 0&&C.mipmaps.length>0?C.mipmaps.length:C.isCompressedTexture&&Array.isArray(C.image)?S.mipmaps.length:1}function L(C){return C===Pn||C===_f||C===Cc?n.NEAREST:n.LINEAR}function w(C){let S=C.target;S.removeEventListener("dispose",w),M(S),S.isVideoTexture&&h.delete(S)}function D(C){let S=C.target;S.removeEventListener("dispose",D),I(S)}function M(C){let S=i.get(C);if(S.__webglInit===void 0)return;let G=C.source,ue=u.get(G);if(ue){let le=ue[S.__cacheKey];le.usedTimes--,le.usedTimes===0&&v(C),Object.keys(ue).length===0&&u.delete(G)}i.remove(C)}function v(C){let S=i.get(C);n.deleteTexture(S.__webglTexture);let G=C.source,ue=u.get(G);delete ue[S.__cacheKey],o.memory.textures--}function I(C){let S=C.texture,G=i.get(C),ue=i.get(S);if(ue.__webglTexture!==void 0&&(n.deleteTexture(ue.__webglTexture),o.memory.textures--),C.depthTexture&&C.depthTexture.dispose(),C.isWebGLCubeRenderTarget)for(let le=0;le<6;le++){if(Array.isArray(G.__webglFramebuffer[le]))for(let oe=0;oe<G.__webglFramebuffer[le].length;oe++)n.deleteFramebuffer(G.__webglFramebuffer[le][oe]);else n.deleteFramebuffer(G.__webglFramebuffer[le]);G.__webglDepthbuffer&&n.deleteRenderbuffer(G.__webglDepthbuffer[le])}else{if(Array.isArray(G.__webglFramebuffer))for(let le=0;le<G.__webglFramebuffer.length;le++)n.deleteFramebuffer(G.__webglFramebuffer[le]);else n.deleteFramebuffer(G.__webglFramebuffer);if(G.__webglDepthbuffer&&n.deleteRenderbuffer(G.__webglDepthbuffer),G.__webglMultisampledFramebuffer&&n.deleteFramebuffer(G.__webglMultisampledFramebuffer),G.__webglColorRenderbuffer)for(let le=0;le<G.__webglColorRenderbuffer.length;le++)G.__webglColorRenderbuffer[le]&&n.deleteRenderbuffer(G.__webglColorRenderbuffer[le]);G.__webglDepthRenderbuffer&&n.deleteRenderbuffer(G.__webglDepthRenderbuffer)}if(C.isWebGLMultipleRenderTargets)for(let le=0,oe=S.length;le<oe;le++){let Ie=i.get(S[le]);Ie.__webglTexture&&(n.deleteTexture(Ie.__webglTexture),o.memory.textures--),i.remove(S[le])}i.remove(S),i.remove(C)}let z=0;function W(){z=0}function R(){let C=z;return C>=s.maxTextures&&console.warn("THREE.WebGLTextures: Trying to use "+C+" texture units while this GPU supports only "+s.maxTextures),z+=1,C}function B(C){let S=[];return S.push(C.wrapS),S.push(C.wrapT),S.push(C.wrapR||0),S.push(C.magFilter),S.push(C.minFilter),S.push(C.anisotropy),S.push(C.internalFormat),S.push(C.format),S.push(C.type),S.push(C.generateMipmaps),S.push(C.premultiplyAlpha),S.push(C.flipY),S.push(C.unpackAlignment),S.push(C.colorSpace),S.join()}function H(C,S){let G=i.get(C);if(C.isVideoTexture&&Ue(C),C.isRenderTargetTexture===!1&&C.version>0&&G.__version!==C.version){let ue=C.image;if(ue===null)console.warn("THREE.WebGLRenderer: Texture marked for update but no image data found.");else if(ue.complete===!1)console.warn("THREE.WebGLRenderer: Texture marked for update but image is incomplete");else{Ee(G,C,S);return}}t.bindTexture(n.TEXTURE_2D,G.__webglTexture,n.TEXTURE0+S)}function Y(C,S){let G=i.get(C);if(C.version>0&&G.__version!==C.version){Ee(G,C,S);return}t.bindTexture(n.TEXTURE_2D_ARRAY,G.__webglTexture,n.TEXTURE0+S)}function Q(C,S){let G=i.get(C);if(C.version>0&&G.__version!==C.version){Ee(G,C,S);return}t.bindTexture(n.TEXTURE_3D,G.__webglTexture,n.TEXTURE0+S)}function $(C,S){let G=i.get(C);if(C.version>0&&G.__version!==C.version){Re(G,C,S);return}t.bindTexture(n.TEXTURE_CUBE_MAP,G.__webglTexture,n.TEXTURE0+S)}let re={[Lo]:n.REPEAT,[hi]:n.CLAMP_TO_EDGE,[mh]:n.MIRRORED_REPEAT},ae={[Pn]:n.NEAREST,[_f]:n.NEAREST_MIPMAP_NEAREST,[Cc]:n.NEAREST_MIPMAP_LINEAR,[jn]:n.LINEAR,[Sm]:n.LINEAR_MIPMAP_NEAREST,[Do]:n.LINEAR_MIPMAP_LINEAR},pe={[zm]:n.NEVER,[Vm]:n.ALWAYS,[Om]:n.LESS,[rp]:n.LEQUAL,[Fm]:n.EQUAL,[Hm]:n.GEQUAL,[km]:n.GREATER,[Bm]:n.NOTEQUAL};function q(C,S,G){if(G?(n.texParameteri(C,n.TEXTURE_WRAP_S,re[S.wrapS]),n.texParameteri(C,n.TEXTURE_WRAP_T,re[S.wrapT]),(C===n.TEXTURE_3D||C===n.TEXTURE_2D_ARRAY)&&n.texParameteri(C,n.TEXTURE_WRAP_R,re[S.wrapR]),n.texParameteri(C,n.TEXTURE_MAG_FILTER,ae[S.magFilter]),n.texParameteri(C,n.TEXTURE_MIN_FILTER,ae[S.minFilter])):(n.texParameteri(C,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(C,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE),(C===n.TEXTURE_3D||C===n.TEXTURE_2D_ARRAY)&&n.texParameteri(C,n.TEXTURE_WRAP_R,n.CLAMP_TO_EDGE),(S.wrapS!==hi||S.wrapT!==hi)&&console.warn("THREE.WebGLRenderer: Texture is not power of two. Texture.wrapS and Texture.wrapT should be set to THREE.ClampToEdgeWrapping."),n.texParameteri(C,n.TEXTURE_MAG_FILTER,L(S.magFilter)),n.texParameteri(C,n.TEXTURE_MIN_FILTER,L(S.minFilter)),S.minFilter!==Pn&&S.minFilter!==jn&&console.warn("THREE.WebGLRenderer: Texture is not power of two. Texture.minFilter should be set to THREE.NearestFilter or THREE.LinearFilter.")),S.compareFunction&&(n.texParameteri(C,n.TEXTURE_COMPARE_MODE,n.COMPARE_REF_TO_TEXTURE),n.texParameteri(C,n.TEXTURE_COMPARE_FUNC,pe[S.compareFunction])),e.has("EXT_texture_filter_anisotropic")===!0){let ue=e.get("EXT_texture_filter_anisotropic");if(S.magFilter===Pn||S.minFilter!==Cc&&S.minFilter!==Do||S.type===cs&&e.has("OES_texture_float_linear")===!1||a===!1&&S.type===Vn&&e.has("OES_texture_half_float_linear")===!1)return;(S.anisotropy>1||i.get(S).__currentAnisotropy)&&(n.texParameterf(C,ue.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(S.anisotropy,s.getMaxAnisotropy())),i.get(S).__currentAnisotropy=S.anisotropy)}}function ie(C,S){let G=!1;C.__webglInit===void 0&&(C.__webglInit=!0,S.addEventListener("dispose",w));let ue=S.source,le=u.get(ue);le===void 0&&(le={},u.set(ue,le));let oe=B(S);if(oe!==C.__cacheKey){le[oe]===void 0&&(le[oe]={texture:n.createTexture(),usedTimes:0},o.memory.textures++,G=!0),le[oe].usedTimes++;let Ie=le[C.__cacheKey];Ie!==void 0&&(le[C.__cacheKey].usedTimes--,Ie.usedTimes===0&&v(S)),C.__cacheKey=oe,C.__webglTexture=le[oe].texture}return G}function Ee(C,S,G){let ue=n.TEXTURE_2D;(S.isDataArrayTexture||S.isCompressedArrayTexture)&&(ue=n.TEXTURE_2D_ARRAY),S.isData3DTexture&&(ue=n.TEXTURE_3D);let le=ie(C,S),oe=S.source;t.bindTexture(ue,C.__webglTexture,n.TEXTURE0+G);let Ie=i.get(oe);if(oe.version!==Ie.__version||le===!0){t.activeTexture(n.TEXTURE0+G);let Te=Et.getPrimaries(Et.workingColorSpace),Ce=S.colorSpace===Dn?null:Et.getPrimaries(S.colorSpace),Fe=S.colorSpace===Dn||Te===Ce?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,S.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,S.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,S.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,Fe);let $e=m(S)&&p(S.image)===!1,ce=y(S.image,$e,!1,s.maxTextureSize);ce=we(S,ce);let at=p(ce)||a,N=r.convert(S.format,S.colorSpace),he=r.convert(S.type),Me=E(S.internalFormat,N,he,S.colorSpace,S.isVideoTexture);q(ue,S,at);let me,Ne=S.mipmaps,lt=a&&S.isVideoTexture!==!0&&Me!==np,pt=Ie.__version===void 0||le===!0,rt=U(S,ce,at);if(S.isDepthTexture)Me=n.DEPTH_COMPONENT,a?S.type===cs?Me=n.DEPTH_COMPONENT32F:S.type===ls?Me=n.DEPTH_COMPONENT24:S.type===Ns?Me=n.DEPTH24_STENCIL8:Me=n.DEPTH_COMPONENT16:S.type===cs&&console.error("WebGLRenderer: Floating point depth texture requires WebGL2."),S.format===zs&&Me===n.DEPTH_COMPONENT&&S.type!==au&&S.type!==ls&&(console.warn("THREE.WebGLRenderer: Use UnsignedShortType or UnsignedIntType for DepthFormat DepthTexture."),S.type=ls,he=r.convert(S.type)),S.format===zr&&Me===n.DEPTH_COMPONENT&&(Me=n.DEPTH_STENCIL,S.type!==Ns&&(console.warn("THREE.WebGLRenderer: Use UnsignedInt248Type for DepthStencilFormat DepthTexture."),S.type=Ns,he=r.convert(S.type))),pt&&(lt?t.texStorage2D(n.TEXTURE_2D,1,Me,ce.width,ce.height):t.texImage2D(n.TEXTURE_2D,0,Me,ce.width,ce.height,0,N,he,null));else if(S.isDataTexture)if(Ne.length>0&&at){lt&&pt&&t.texStorage2D(n.TEXTURE_2D,rt,Me,Ne[0].width,Ne[0].height);for(let be=0,k=Ne.length;be<k;be++)me=Ne[be],lt?t.texSubImage2D(n.TEXTURE_2D,be,0,0,me.width,me.height,N,he,me.data):t.texImage2D(n.TEXTURE_2D,be,Me,me.width,me.height,0,N,he,me.data);S.generateMipmaps=!1}else lt?(pt&&t.texStorage2D(n.TEXTURE_2D,rt,Me,ce.width,ce.height),t.texSubImage2D(n.TEXTURE_2D,0,0,0,ce.width,ce.height,N,he,ce.data)):t.texImage2D(n.TEXTURE_2D,0,Me,ce.width,ce.height,0,N,he,ce.data);else if(S.isCompressedTexture)if(S.isCompressedArrayTexture){lt&&pt&&t.texStorage3D(n.TEXTURE_2D_ARRAY,rt,Me,Ne[0].width,Ne[0].height,ce.depth);for(let be=0,k=Ne.length;be<k;be++)me=Ne[be],S.format!==ui?N!==null?lt?t.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,be,0,0,0,me.width,me.height,ce.depth,N,me.data,0,0):t.compressedTexImage3D(n.TEXTURE_2D_ARRAY,be,Me,me.width,me.height,ce.depth,0,me.data,0,0):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):lt?t.texSubImage3D(n.TEXTURE_2D_ARRAY,be,0,0,0,me.width,me.height,ce.depth,N,he,me.data):t.texImage3D(n.TEXTURE_2D_ARRAY,be,Me,me.width,me.height,ce.depth,0,N,he,me.data)}else{lt&&pt&&t.texStorage2D(n.TEXTURE_2D,rt,Me,Ne[0].width,Ne[0].height);for(let be=0,k=Ne.length;be<k;be++)me=Ne[be],S.format!==ui?N!==null?lt?t.compressedTexSubImage2D(n.TEXTURE_2D,be,0,0,me.width,me.height,N,me.data):t.compressedTexImage2D(n.TEXTURE_2D,be,Me,me.width,me.height,0,me.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):lt?t.texSubImage2D(n.TEXTURE_2D,be,0,0,me.width,me.height,N,he,me.data):t.texImage2D(n.TEXTURE_2D,be,Me,me.width,me.height,0,N,he,me.data)}else if(S.isDataArrayTexture)lt?(pt&&t.texStorage3D(n.TEXTURE_2D_ARRAY,rt,Me,ce.width,ce.height,ce.depth),t.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,0,ce.width,ce.height,ce.depth,N,he,ce.data)):t.texImage3D(n.TEXTURE_2D_ARRAY,0,Me,ce.width,ce.height,ce.depth,0,N,he,ce.data);else if(S.isData3DTexture)lt?(pt&&t.texStorage3D(n.TEXTURE_3D,rt,Me,ce.width,ce.height,ce.depth),t.texSubImage3D(n.TEXTURE_3D,0,0,0,0,ce.width,ce.height,ce.depth,N,he,ce.data)):t.texImage3D(n.TEXTURE_3D,0,Me,ce.width,ce.height,ce.depth,0,N,he,ce.data);else if(S.isFramebufferTexture){if(pt)if(lt)t.texStorage2D(n.TEXTURE_2D,rt,Me,ce.width,ce.height);else{let be=ce.width,k=ce.height;for(let ve=0;ve<rt;ve++)t.texImage2D(n.TEXTURE_2D,ve,Me,be,k,0,N,he,null),be>>=1,k>>=1}}else if(Ne.length>0&&at){lt&&pt&&t.texStorage2D(n.TEXTURE_2D,rt,Me,Ne[0].width,Ne[0].height);for(let be=0,k=Ne.length;be<k;be++)me=Ne[be],lt?t.texSubImage2D(n.TEXTURE_2D,be,0,0,N,he,me):t.texImage2D(n.TEXTURE_2D,be,Me,N,he,me);S.generateMipmaps=!1}else lt?(pt&&t.texStorage2D(n.TEXTURE_2D,rt,Me,ce.width,ce.height),t.texSubImage2D(n.TEXTURE_2D,0,0,0,N,he,ce)):t.texImage2D(n.TEXTURE_2D,0,Me,N,he,ce);b(S,at)&&_(ue),Ie.__version=oe.version,S.onUpdate&&S.onUpdate(S)}C.__version=S.version}function Re(C,S,G){if(S.image.length!==6)return;let ue=ie(C,S),le=S.source;t.bindTexture(n.TEXTURE_CUBE_MAP,C.__webglTexture,n.TEXTURE0+G);let oe=i.get(le);if(le.version!==oe.__version||ue===!0){t.activeTexture(n.TEXTURE0+G);let Ie=Et.getPrimaries(Et.workingColorSpace),Te=S.colorSpace===Dn?null:Et.getPrimaries(S.colorSpace),Ce=S.colorSpace===Dn||Ie===Te?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,S.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,S.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,S.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,Ce);let Fe=S.isCompressedTexture||S.image[0].isCompressedTexture,$e=S.image[0]&&S.image[0].isDataTexture,ce=[];for(let be=0;be<6;be++)!Fe&&!$e?ce[be]=y(S.image[be],!1,!0,s.maxCubemapSize):ce[be]=$e?S.image[be].image:S.image[be],ce[be]=we(S,ce[be]);let at=ce[0],N=p(at)||a,he=r.convert(S.format,S.colorSpace),Me=r.convert(S.type),me=E(S.internalFormat,he,Me,S.colorSpace),Ne=a&&S.isVideoTexture!==!0,lt=oe.__version===void 0||ue===!0,pt=U(S,at,N);q(n.TEXTURE_CUBE_MAP,S,N);let rt;if(Fe){Ne&&lt&&t.texStorage2D(n.TEXTURE_CUBE_MAP,pt,me,at.width,at.height);for(let be=0;be<6;be++){rt=ce[be].mipmaps;for(let k=0;k<rt.length;k++){let ve=rt[k];S.format!==ui?he!==null?Ne?t.compressedTexSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+be,k,0,0,ve.width,ve.height,he,ve.data):t.compressedTexImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+be,k,me,ve.width,ve.height,0,ve.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+be,k,0,0,ve.width,ve.height,he,Me,ve.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+be,k,me,ve.width,ve.height,0,he,Me,ve.data)}}}else{rt=S.mipmaps,Ne&&lt&&(rt.length>0&&pt++,t.texStorage2D(n.TEXTURE_CUBE_MAP,pt,me,ce[0].width,ce[0].height));for(let be=0;be<6;be++)if($e){Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+be,0,0,0,ce[be].width,ce[be].height,he,Me,ce[be].data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+be,0,me,ce[be].width,ce[be].height,0,he,Me,ce[be].data);for(let k=0;k<rt.length;k++){let xe=rt[k].image[be].image;Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+be,k+1,0,0,xe.width,xe.height,he,Me,xe.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+be,k+1,me,xe.width,xe.height,0,he,Me,xe.data)}}else{Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+be,0,0,0,he,Me,ce[be]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+be,0,me,he,Me,ce[be]);for(let k=0;k<rt.length;k++){let ve=rt[k];Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+be,k+1,0,0,he,Me,ve.image[be]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+be,k+1,me,he,Me,ve.image[be])}}}b(S,N)&&_(n.TEXTURE_CUBE_MAP),oe.__version=le.version,S.onUpdate&&S.onUpdate(S)}C.__version=S.version}function Ae(C,S,G,ue,le,oe){let Ie=r.convert(G.format,G.colorSpace),Te=r.convert(G.type),Ce=E(G.internalFormat,Ie,Te,G.colorSpace);if(!i.get(S).__hasExternalTextures){let $e=Math.max(1,S.width>>oe),ce=Math.max(1,S.height>>oe);le===n.TEXTURE_3D||le===n.TEXTURE_2D_ARRAY?t.texImage3D(le,oe,Ce,$e,ce,S.depth,0,Ie,Te,null):t.texImage2D(le,oe,Ce,$e,ce,0,Ie,Te,null)}t.bindFramebuffer(n.FRAMEBUFFER,C),ne(S)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,ue,le,i.get(G).__webglTexture,0,de(S)):(le===n.TEXTURE_2D||le>=n.TEXTURE_CUBE_MAP_POSITIVE_X&&le<=n.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&n.framebufferTexture2D(n.FRAMEBUFFER,ue,le,i.get(G).__webglTexture,oe),t.bindFramebuffer(n.FRAMEBUFFER,null)}function Xe(C,S,G){if(n.bindRenderbuffer(n.RENDERBUFFER,C),S.depthBuffer&&!S.stencilBuffer){let ue=a===!0?n.DEPTH_COMPONENT24:n.DEPTH_COMPONENT16;if(G||ne(S)){let le=S.depthTexture;le&&le.isDepthTexture&&(le.type===cs?ue=n.DEPTH_COMPONENT32F:le.type===ls&&(ue=n.DEPTH_COMPONENT24));let oe=de(S);ne(S)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,oe,ue,S.width,S.height):n.renderbufferStorageMultisample(n.RENDERBUFFER,oe,ue,S.width,S.height)}else n.renderbufferStorage(n.RENDERBUFFER,ue,S.width,S.height);n.framebufferRenderbuffer(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.RENDERBUFFER,C)}else if(S.depthBuffer&&S.stencilBuffer){let ue=de(S);G&&ne(S)===!1?n.renderbufferStorageMultisample(n.RENDERBUFFER,ue,n.DEPTH24_STENCIL8,S.width,S.height):ne(S)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,ue,n.DEPTH24_STENCIL8,S.width,S.height):n.renderbufferStorage(n.RENDERBUFFER,n.DEPTH_STENCIL,S.width,S.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.RENDERBUFFER,C)}else{let ue=S.isWebGLMultipleRenderTargets===!0?S.texture:[S.texture];for(let le=0;le<ue.length;le++){let oe=ue[le],Ie=r.convert(oe.format,oe.colorSpace),Te=r.convert(oe.type),Ce=E(oe.internalFormat,Ie,Te,oe.colorSpace),Fe=de(S);G&&ne(S)===!1?n.renderbufferStorageMultisample(n.RENDERBUFFER,Fe,Ce,S.width,S.height):ne(S)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,Fe,Ce,S.width,S.height):n.renderbufferStorage(n.RENDERBUFFER,Ce,S.width,S.height)}}n.bindRenderbuffer(n.RENDERBUFFER,null)}function Ye(C,S){if(S&&S.isWebGLCubeRenderTarget)throw new Error("Depth Texture with cube render targets is not supported");if(t.bindFramebuffer(n.FRAMEBUFFER,C),!(S.depthTexture&&S.depthTexture.isDepthTexture))throw new Error("renderTarget.depthTexture must be an instance of THREE.DepthTexture");(!i.get(S.depthTexture).__webglTexture||S.depthTexture.image.width!==S.width||S.depthTexture.image.height!==S.height)&&(S.depthTexture.image.width=S.width,S.depthTexture.image.height=S.height,S.depthTexture.needsUpdate=!0),H(S.depthTexture,0);let ue=i.get(S.depthTexture).__webglTexture,le=de(S);if(S.depthTexture.format===zs)ne(S)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,ue,0,le):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,ue,0);else if(S.depthTexture.format===zr)ne(S)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,ue,0,le):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,ue,0);else throw new Error("Unknown depthTexture format")}function Le(C){let S=i.get(C),G=C.isWebGLCubeRenderTarget===!0;if(C.depthTexture&&!S.__autoAllocateDepthBuffer){if(G)throw new Error("target.depthTexture not supported in Cube render targets");Ye(S.__webglFramebuffer,C)}else if(G){S.__webglDepthbuffer=[];for(let ue=0;ue<6;ue++)t.bindFramebuffer(n.FRAMEBUFFER,S.__webglFramebuffer[ue]),S.__webglDepthbuffer[ue]=n.createRenderbuffer(),Xe(S.__webglDepthbuffer[ue],C,!1)}else t.bindFramebuffer(n.FRAMEBUFFER,S.__webglFramebuffer),S.__webglDepthbuffer=n.createRenderbuffer(),Xe(S.__webglDepthbuffer,C,!1);t.bindFramebuffer(n.FRAMEBUFFER,null)}function Ze(C,S,G){let ue=i.get(C);S!==void 0&&Ae(ue.__webglFramebuffer,C,C.texture,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,0),G!==void 0&&Le(C)}function F(C){let S=C.texture,G=i.get(C),ue=i.get(S);C.addEventListener("dispose",D),C.isWebGLMultipleRenderTargets!==!0&&(ue.__webglTexture===void 0&&(ue.__webglTexture=n.createTexture()),ue.__version=S.version,o.memory.textures++);let le=C.isWebGLCubeRenderTarget===!0,oe=C.isWebGLMultipleRenderTargets===!0,Ie=p(C)||a;if(le){G.__webglFramebuffer=[];for(let Te=0;Te<6;Te++)if(a&&S.mipmaps&&S.mipmaps.length>0){G.__webglFramebuffer[Te]=[];for(let Ce=0;Ce<S.mipmaps.length;Ce++)G.__webglFramebuffer[Te][Ce]=n.createFramebuffer()}else G.__webglFramebuffer[Te]=n.createFramebuffer()}else{if(a&&S.mipmaps&&S.mipmaps.length>0){G.__webglFramebuffer=[];for(let Te=0;Te<S.mipmaps.length;Te++)G.__webglFramebuffer[Te]=n.createFramebuffer()}else G.__webglFramebuffer=n.createFramebuffer();if(oe)if(s.drawBuffers){let Te=C.texture;for(let Ce=0,Fe=Te.length;Ce<Fe;Ce++){let $e=i.get(Te[Ce]);$e.__webglTexture===void 0&&($e.__webglTexture=n.createTexture(),o.memory.textures++)}}else console.warn("THREE.WebGLRenderer: WebGLMultipleRenderTargets can only be used with WebGL2 or WEBGL_draw_buffers extension.");if(a&&C.samples>0&&ne(C)===!1){let Te=oe?S:[S];G.__webglMultisampledFramebuffer=n.createFramebuffer(),G.__webglColorRenderbuffer=[],t.bindFramebuffer(n.FRAMEBUFFER,G.__webglMultisampledFramebuffer);for(let Ce=0;Ce<Te.length;Ce++){let Fe=Te[Ce];G.__webglColorRenderbuffer[Ce]=n.createRenderbuffer(),n.bindRenderbuffer(n.RENDERBUFFER,G.__webglColorRenderbuffer[Ce]);let $e=r.convert(Fe.format,Fe.colorSpace),ce=r.convert(Fe.type),at=E(Fe.internalFormat,$e,ce,Fe.colorSpace,C.isXRRenderTarget===!0),N=de(C);n.renderbufferStorageMultisample(n.RENDERBUFFER,N,at,C.width,C.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+Ce,n.RENDERBUFFER,G.__webglColorRenderbuffer[Ce])}n.bindRenderbuffer(n.RENDERBUFFER,null),C.depthBuffer&&(G.__webglDepthRenderbuffer=n.createRenderbuffer(),Xe(G.__webglDepthRenderbuffer,C,!0)),t.bindFramebuffer(n.FRAMEBUFFER,null)}}if(le){t.bindTexture(n.TEXTURE_CUBE_MAP,ue.__webglTexture),q(n.TEXTURE_CUBE_MAP,S,Ie);for(let Te=0;Te<6;Te++)if(a&&S.mipmaps&&S.mipmaps.length>0)for(let Ce=0;Ce<S.mipmaps.length;Ce++)Ae(G.__webglFramebuffer[Te][Ce],C,S,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+Te,Ce);else Ae(G.__webglFramebuffer[Te],C,S,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+Te,0);b(S,Ie)&&_(n.TEXTURE_CUBE_MAP),t.unbindTexture()}else if(oe){let Te=C.texture;for(let Ce=0,Fe=Te.length;Ce<Fe;Ce++){let $e=Te[Ce],ce=i.get($e);t.bindTexture(n.TEXTURE_2D,ce.__webglTexture),q(n.TEXTURE_2D,$e,Ie),Ae(G.__webglFramebuffer,C,$e,n.COLOR_ATTACHMENT0+Ce,n.TEXTURE_2D,0),b($e,Ie)&&_(n.TEXTURE_2D)}t.unbindTexture()}else{let Te=n.TEXTURE_2D;if((C.isWebGL3DRenderTarget||C.isWebGLArrayRenderTarget)&&(a?Te=C.isWebGL3DRenderTarget?n.TEXTURE_3D:n.TEXTURE_2D_ARRAY:console.error("THREE.WebGLTextures: THREE.Data3DTexture and THREE.DataArrayTexture only supported with WebGL2.")),t.bindTexture(Te,ue.__webglTexture),q(Te,S,Ie),a&&S.mipmaps&&S.mipmaps.length>0)for(let Ce=0;Ce<S.mipmaps.length;Ce++)Ae(G.__webglFramebuffer[Ce],C,S,n.COLOR_ATTACHMENT0,Te,Ce);else Ae(G.__webglFramebuffer,C,S,n.COLOR_ATTACHMENT0,Te,0);b(S,Ie)&&_(Te),t.unbindTexture()}C.depthBuffer&&Le(C)}function _e(C){let S=p(C)||a,G=C.isWebGLMultipleRenderTargets===!0?C.texture:[C.texture];for(let ue=0,le=G.length;ue<le;ue++){let oe=G[ue];if(b(oe,S)){let Ie=C.isWebGLCubeRenderTarget?n.TEXTURE_CUBE_MAP:n.TEXTURE_2D,Te=i.get(oe).__webglTexture;t.bindTexture(Ie,Te),_(Ie),t.unbindTexture()}}}function te(C){if(a&&C.samples>0&&ne(C)===!1){let S=C.isWebGLMultipleRenderTargets?C.texture:[C.texture],G=C.width,ue=C.height,le=n.COLOR_BUFFER_BIT,oe=[],Ie=C.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,Te=i.get(C),Ce=C.isWebGLMultipleRenderTargets===!0;if(Ce)for(let Fe=0;Fe<S.length;Fe++)t.bindFramebuffer(n.FRAMEBUFFER,Te.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+Fe,n.RENDERBUFFER,null),t.bindFramebuffer(n.FRAMEBUFFER,Te.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+Fe,n.TEXTURE_2D,null,0);t.bindFramebuffer(n.READ_FRAMEBUFFER,Te.__webglMultisampledFramebuffer),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,Te.__webglFramebuffer);for(let Fe=0;Fe<S.length;Fe++){oe.push(n.COLOR_ATTACHMENT0+Fe),C.depthBuffer&&oe.push(Ie);let $e=Te.__ignoreDepthValues!==void 0?Te.__ignoreDepthValues:!1;if($e===!1&&(C.depthBuffer&&(le|=n.DEPTH_BUFFER_BIT),C.stencilBuffer&&(le|=n.STENCIL_BUFFER_BIT)),Ce&&n.framebufferRenderbuffer(n.READ_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.RENDERBUFFER,Te.__webglColorRenderbuffer[Fe]),$e===!0&&(n.invalidateFramebuffer(n.READ_FRAMEBUFFER,[Ie]),n.invalidateFramebuffer(n.DRAW_FRAMEBUFFER,[Ie])),Ce){let ce=i.get(S[Fe]).__webglTexture;n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,ce,0)}n.blitFramebuffer(0,0,G,ue,0,0,G,ue,le,n.NEAREST),c&&n.invalidateFramebuffer(n.READ_FRAMEBUFFER,oe)}if(t.bindFramebuffer(n.READ_FRAMEBUFFER,null),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),Ce)for(let Fe=0;Fe<S.length;Fe++){t.bindFramebuffer(n.FRAMEBUFFER,Te.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+Fe,n.RENDERBUFFER,Te.__webglColorRenderbuffer[Fe]);let $e=i.get(S[Fe]).__webglTexture;t.bindFramebuffer(n.FRAMEBUFFER,Te.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+Fe,n.TEXTURE_2D,$e,0)}t.bindFramebuffer(n.DRAW_FRAMEBUFFER,Te.__webglMultisampledFramebuffer)}}function de(C){return Math.min(s.maxSamples,C.samples)}function ne(C){let S=i.get(C);return a&&C.samples>0&&e.has("WEBGL_multisampled_render_to_texture")===!0&&S.__useRenderToTexture!==!1}function Ue(C){let S=o.render.frame;h.get(C)!==S&&(h.set(C,S),C.update())}function we(C,S){let G=C.colorSpace,ue=C.format,le=C.type;return C.isCompressedTexture===!0||C.isVideoTexture===!0||C.format===yh||G!==Gi&&G!==Dn&&(Et.getTransfer(G)===Pt?a===!1?e.has("EXT_sRGB")===!0&&ue===ui?(C.format=yh,C.minFilter=jn,C.generateMipmaps=!1):S=ol.sRGBToLinear(S):(ue!==ui||le!==ds)&&console.warn("THREE.WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):console.error("THREE.WebGLTextures: Unsupported texture color space:",G)),S}this.allocateTextureUnit=R,this.resetTextureUnits=W,this.setTexture2D=H,this.setTexture2DArray=Y,this.setTexture3D=Q,this.setTextureCube=$,this.rebindTextures=Ze,this.setupRenderTarget=F,this.updateRenderTargetMipmap=_e,this.updateMultisampleRenderTarget=te,this.setupDepthRenderbuffer=Le,this.setupFrameBufferTexture=Ae,this.useMultisampledRTT=ne}function Wv(n,e,t){let i=t.isWebGL2;function s(r,o=Dn){let a,l=Et.getTransfer(o);if(r===ds)return n.UNSIGNED_BYTE;if(r===$d)return n.UNSIGNED_SHORT_4_4_4_4;if(r===jd)return n.UNSIGNED_SHORT_5_5_5_1;if(r===Tm)return n.BYTE;if(r===wm)return n.SHORT;if(r===au)return n.UNSIGNED_SHORT;if(r===Kd)return n.INT;if(r===ls)return n.UNSIGNED_INT;if(r===cs)return n.FLOAT;if(r===Vn)return i?n.HALF_FLOAT:(a=e.get("OES_texture_half_float"),a!==null?a.HALF_FLOAT_OES:null);if(r===Am)return n.ALPHA;if(r===ui)return n.RGBA;if(r===Rm)return n.LUMINANCE;if(r===Cm)return n.LUMINANCE_ALPHA;if(r===zs)return n.DEPTH_COMPONENT;if(r===zr)return n.DEPTH_STENCIL;if(r===yh)return a=e.get("EXT_sRGB"),a!==null?a.SRGB_ALPHA_EXT:null;if(r===Pm)return n.RED;if(r===Qd)return n.RED_INTEGER;if(r===Im)return n.RG;if(r===ep)return n.RG_INTEGER;if(r===tp)return n.RGBA_INTEGER;if(r===Pc||r===Ic||r===Lc||r===Dc)if(l===Pt)if(a=e.get("WEBGL_compressed_texture_s3tc_srgb"),a!==null){if(r===Pc)return a.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(r===Ic)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(r===Lc)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(r===Dc)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(a=e.get("WEBGL_compressed_texture_s3tc"),a!==null){if(r===Pc)return a.COMPRESSED_RGB_S3TC_DXT1_EXT;if(r===Ic)return a.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(r===Lc)return a.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(r===Dc)return a.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(r===vf||r===xf||r===bf||r===Mf)if(a=e.get("WEBGL_compressed_texture_pvrtc"),a!==null){if(r===vf)return a.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(r===xf)return a.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(r===bf)return a.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(r===Mf)return a.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(r===np)return a=e.get("WEBGL_compressed_texture_etc1"),a!==null?a.COMPRESSED_RGB_ETC1_WEBGL:null;if(r===Ef||r===Sf)if(a=e.get("WEBGL_compressed_texture_etc"),a!==null){if(r===Ef)return l===Pt?a.COMPRESSED_SRGB8_ETC2:a.COMPRESSED_RGB8_ETC2;if(r===Sf)return l===Pt?a.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:a.COMPRESSED_RGBA8_ETC2_EAC}else return null;if(r===Tf||r===wf||r===Af||r===Rf||r===Cf||r===Pf||r===If||r===Lf||r===Df||r===Uf||r===Nf||r===zf||r===Of||r===Ff)if(a=e.get("WEBGL_compressed_texture_astc"),a!==null){if(r===Tf)return l===Pt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:a.COMPRESSED_RGBA_ASTC_4x4_KHR;if(r===wf)return l===Pt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:a.COMPRESSED_RGBA_ASTC_5x4_KHR;if(r===Af)return l===Pt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:a.COMPRESSED_RGBA_ASTC_5x5_KHR;if(r===Rf)return l===Pt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:a.COMPRESSED_RGBA_ASTC_6x5_KHR;if(r===Cf)return l===Pt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:a.COMPRESSED_RGBA_ASTC_6x6_KHR;if(r===Pf)return l===Pt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:a.COMPRESSED_RGBA_ASTC_8x5_KHR;if(r===If)return l===Pt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:a.COMPRESSED_RGBA_ASTC_8x6_KHR;if(r===Lf)return l===Pt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:a.COMPRESSED_RGBA_ASTC_8x8_KHR;if(r===Df)return l===Pt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:a.COMPRESSED_RGBA_ASTC_10x5_KHR;if(r===Uf)return l===Pt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:a.COMPRESSED_RGBA_ASTC_10x6_KHR;if(r===Nf)return l===Pt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:a.COMPRESSED_RGBA_ASTC_10x8_KHR;if(r===zf)return l===Pt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:a.COMPRESSED_RGBA_ASTC_10x10_KHR;if(r===Of)return l===Pt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:a.COMPRESSED_RGBA_ASTC_12x10_KHR;if(r===Ff)return l===Pt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:a.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(r===Uc||r===kf||r===Bf)if(a=e.get("EXT_texture_compression_bptc"),a!==null){if(r===Uc)return l===Pt?a.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:a.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(r===kf)return a.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(r===Bf)return a.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(r===Lm||r===Hf||r===Vf||r===Gf)if(a=e.get("EXT_texture_compression_rgtc"),a!==null){if(r===Uc)return a.COMPRESSED_RED_RGTC1_EXT;if(r===Hf)return a.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(r===Vf)return a.COMPRESSED_RED_GREEN_RGTC2_EXT;if(r===Gf)return a.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return r===Ns?i?n.UNSIGNED_INT_24_8:(a=e.get("WEBGL_depth_texture"),a!==null?a.UNSIGNED_INT_24_8_WEBGL:null):n[r]!==void 0?n[r]:null}return{convert:s}}var Ih=class extends xn{constructor(e=[]){super(),this.isArrayCamera=!0,this.cameras=e}},hs=class extends fn{constructor(){super(),this.isGroup=!0,this.type="Group"}},Xv={type:"move"},Co=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new hs,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new hs,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new x,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new x),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new hs,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new x,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new x),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){let t=this._hand;if(t)for(let i of e.hand.values())this._getHandJoint(t,i)}return this.dispatchEvent({type:"connected",data:e}),this}disconnect(e){return this.dispatchEvent({type:"disconnected",data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,i){let s=null,r=null,o=null,a=this._targetRay,l=this._grip,c=this._hand;if(e&&t.session.visibilityState!=="visible-blurred"){if(c&&e.hand){o=!0;for(let y of e.hand.values()){let p=t.getJointPose(y,i),m=this._getHandJoint(c,y);p!==null&&(m.matrix.fromArray(p.transform.matrix),m.matrix.decompose(m.position,m.rotation,m.scale),m.matrixWorldNeedsUpdate=!0,m.jointRadius=p.radius),m.visible=p!==null}let h=c.joints["index-finger-tip"],f=c.joints["thumb-tip"],u=h.position.distanceTo(f.position),d=.02,g=.005;c.inputState.pinching&&u>d+g?(c.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:e.handedness,target:this})):!c.inputState.pinching&&u<=d-g&&(c.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:e.handedness,target:this}))}else l!==null&&e.gripSpace&&(r=t.getPose(e.gripSpace,i),r!==null&&(l.matrix.fromArray(r.transform.matrix),l.matrix.decompose(l.position,l.rotation,l.scale),l.matrixWorldNeedsUpdate=!0,r.linearVelocity?(l.hasLinearVelocity=!0,l.linearVelocity.copy(r.linearVelocity)):l.hasLinearVelocity=!1,r.angularVelocity?(l.hasAngularVelocity=!0,l.angularVelocity.copy(r.angularVelocity)):l.hasAngularVelocity=!1));a!==null&&(s=t.getPose(e.targetRaySpace,i),s===null&&r!==null&&(s=r),s!==null&&(a.matrix.fromArray(s.transform.matrix),a.matrix.decompose(a.position,a.rotation,a.scale),a.matrixWorldNeedsUpdate=!0,s.linearVelocity?(a.hasLinearVelocity=!0,a.linearVelocity.copy(s.linearVelocity)):a.hasLinearVelocity=!1,s.angularVelocity?(a.hasAngularVelocity=!0,a.angularVelocity.copy(s.angularVelocity)):a.hasAngularVelocity=!1,this.dispatchEvent(Xv)))}return a!==null&&(a.visible=s!==null),l!==null&&(l.visible=r!==null),c!==null&&(c.visible=o!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){let i=new hs;i.matrixAutoUpdate=!1,i.visible=!1,e.joints[t.jointName]=i,e.add(i)}return e.joints[t.jointName]}},Lh=class extends Ai{constructor(e,t){super();let i=this,s=null,r=1,o=null,a="local-floor",l=1,c=null,h=null,f=null,u=null,d=null,g=null,y=t.getContextAttributes(),p=null,m=null,b=[],_=[],E=new j,U=null,L=new xn;L.layers.enable(1),L.viewport=new zt;let w=new xn;w.layers.enable(2),w.viewport=new zt;let D=[L,w],M=new Ih;M.layers.enable(1),M.layers.enable(2);let v=null,I=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(q){let ie=b[q];return ie===void 0&&(ie=new Co,b[q]=ie),ie.getTargetRaySpace()},this.getControllerGrip=function(q){let ie=b[q];return ie===void 0&&(ie=new Co,b[q]=ie),ie.getGripSpace()},this.getHand=function(q){let ie=b[q];return ie===void 0&&(ie=new Co,b[q]=ie),ie.getHandSpace()};function z(q){let ie=_.indexOf(q.inputSource);if(ie===-1)return;let Ee=b[ie];Ee!==void 0&&(Ee.update(q.inputSource,q.frame,c||o),Ee.dispatchEvent({type:q.type,data:q.inputSource}))}function W(){s.removeEventListener("select",z),s.removeEventListener("selectstart",z),s.removeEventListener("selectend",z),s.removeEventListener("squeeze",z),s.removeEventListener("squeezestart",z),s.removeEventListener("squeezeend",z),s.removeEventListener("end",W),s.removeEventListener("inputsourceschange",R);for(let q=0;q<b.length;q++){let ie=_[q];ie!==null&&(_[q]=null,b[q].disconnect(ie))}v=null,I=null,e.setRenderTarget(p),d=null,u=null,f=null,s=null,m=null,pe.stop(),i.isPresenting=!1,e.setPixelRatio(U),e.setSize(E.width,E.height,!1),i.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(q){r=q,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(q){a=q,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return c||o},this.setReferenceSpace=function(q){c=q},this.getBaseLayer=function(){return u!==null?u:d},this.getBinding=function(){return f},this.getFrame=function(){return g},this.getSession=function(){return s},this.setSession=async function(q){if(s=q,s!==null){if(p=e.getRenderTarget(),s.addEventListener("select",z),s.addEventListener("selectstart",z),s.addEventListener("selectend",z),s.addEventListener("squeeze",z),s.addEventListener("squeezestart",z),s.addEventListener("squeezeend",z),s.addEventListener("end",W),s.addEventListener("inputsourceschange",R),y.xrCompatible!==!0&&await t.makeXRCompatible(),U=e.getPixelRatio(),e.getSize(E),s.renderState.layers===void 0||e.capabilities.isWebGL2===!1){let ie={antialias:s.renderState.layers===void 0?y.antialias:!0,alpha:!0,depth:y.depth,stencil:y.stencil,framebufferScaleFactor:r};d=new XRWebGLLayer(s,t,ie),s.updateRenderState({baseLayer:d}),e.setPixelRatio(1),e.setSize(d.framebufferWidth,d.framebufferHeight,!1),m=new hn(d.framebufferWidth,d.framebufferHeight,{format:ui,type:ds,colorSpace:e.outputColorSpace,stencilBuffer:y.stencil})}else{let ie=null,Ee=null,Re=null;y.depth&&(Re=y.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,ie=y.stencil?zr:zs,Ee=y.stencil?Ns:ls);let Ae={colorFormat:t.RGBA8,depthFormat:Re,scaleFactor:r};f=new XRWebGLBinding(s,t),u=f.createProjectionLayer(Ae),s.updateRenderState({layers:[u]}),e.setPixelRatio(1),e.setSize(u.textureWidth,u.textureHeight,!1),m=new hn(u.textureWidth,u.textureHeight,{format:ui,type:ds,depthTexture:new pl(u.textureWidth,u.textureHeight,Ee,void 0,void 0,void 0,void 0,void 0,void 0,ie),stencilBuffer:y.stencil,colorSpace:e.outputColorSpace,samples:y.antialias?4:0});let Xe=e.properties.get(m);Xe.__ignoreDepthValues=u.ignoreDepthValues}m.isXRRenderTarget=!0,this.setFoveation(l),c=null,o=await s.requestReferenceSpace(a),pe.setContext(s),pe.start(),i.isPresenting=!0,i.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(s!==null)return s.environmentBlendMode};function R(q){for(let ie=0;ie<q.removed.length;ie++){let Ee=q.removed[ie],Re=_.indexOf(Ee);Re>=0&&(_[Re]=null,b[Re].disconnect(Ee))}for(let ie=0;ie<q.added.length;ie++){let Ee=q.added[ie],Re=_.indexOf(Ee);if(Re===-1){for(let Xe=0;Xe<b.length;Xe++)if(Xe>=_.length){_.push(Ee),Re=Xe;break}else if(_[Xe]===null){_[Xe]=Ee,Re=Xe;break}if(Re===-1)break}let Ae=b[Re];Ae&&Ae.connect(Ee)}}let B=new x,H=new x;function Y(q,ie,Ee){B.setFromMatrixPosition(ie.matrixWorld),H.setFromMatrixPosition(Ee.matrixWorld);let Re=B.distanceTo(H),Ae=ie.projectionMatrix.elements,Xe=Ee.projectionMatrix.elements,Ye=Ae[14]/(Ae[10]-1),Le=Ae[14]/(Ae[10]+1),Ze=(Ae[9]+1)/Ae[5],F=(Ae[9]-1)/Ae[5],_e=(Ae[8]-1)/Ae[0],te=(Xe[8]+1)/Xe[0],de=Ye*_e,ne=Ye*te,Ue=Re/(-_e+te),we=Ue*-_e;ie.matrixWorld.decompose(q.position,q.quaternion,q.scale),q.translateX(we),q.translateZ(Ue),q.matrixWorld.compose(q.position,q.quaternion,q.scale),q.matrixWorldInverse.copy(q.matrixWorld).invert();let C=Ye+Ue,S=Le+Ue,G=de-we,ue=ne+(Re-we),le=Ze*Le/S*C,oe=F*Le/S*C;q.projectionMatrix.makePerspective(G,ue,le,oe,C,S),q.projectionMatrixInverse.copy(q.projectionMatrix).invert()}function Q(q,ie){ie===null?q.matrixWorld.copy(q.matrix):q.matrixWorld.multiplyMatrices(ie.matrixWorld,q.matrix),q.matrixWorldInverse.copy(q.matrixWorld).invert()}this.updateCamera=function(q){if(s===null)return;M.near=w.near=L.near=q.near,M.far=w.far=L.far=q.far,(v!==M.near||I!==M.far)&&(s.updateRenderState({depthNear:M.near,depthFar:M.far}),v=M.near,I=M.far);let ie=q.parent,Ee=M.cameras;Q(M,ie);for(let Re=0;Re<Ee.length;Re++)Q(Ee[Re],ie);Ee.length===2?Y(M,L,w):M.projectionMatrix.copy(L.projectionMatrix),$(q,M,ie)};function $(q,ie,Ee){Ee===null?q.matrix.copy(ie.matrixWorld):(q.matrix.copy(Ee.matrixWorld),q.matrix.invert(),q.matrix.multiply(ie.matrixWorld)),q.matrix.decompose(q.position,q.quaternion,q.scale),q.updateMatrixWorld(!0),q.projectionMatrix.copy(ie.projectionMatrix),q.projectionMatrixInverse.copy(ie.projectionMatrixInverse),q.isPerspectiveCamera&&(q.fov=Uo*2*Math.atan(1/q.projectionMatrix.elements[5]),q.zoom=1)}this.getCamera=function(){return M},this.getFoveation=function(){if(!(u===null&&d===null))return l},this.setFoveation=function(q){l=q,u!==null&&(u.fixedFoveation=q),d!==null&&d.fixedFoveation!==void 0&&(d.fixedFoveation=q)};let re=null;function ae(q,ie){if(h=ie.getViewerPose(c||o),g=ie,h!==null){let Ee=h.views;d!==null&&(e.setRenderTargetFramebuffer(m,d.framebuffer),e.setRenderTarget(m));let Re=!1;Ee.length!==M.cameras.length&&(M.cameras.length=0,Re=!0);for(let Ae=0;Ae<Ee.length;Ae++){let Xe=Ee[Ae],Ye=null;if(d!==null)Ye=d.getViewport(Xe);else{let Ze=f.getViewSubImage(u,Xe);Ye=Ze.viewport,Ae===0&&(e.setRenderTargetTextures(m,Ze.colorTexture,u.ignoreDepthValues?void 0:Ze.depthStencilTexture),e.setRenderTarget(m))}let Le=D[Ae];Le===void 0&&(Le=new xn,Le.layers.enable(Ae),Le.viewport=new zt,D[Ae]=Le),Le.matrix.fromArray(Xe.transform.matrix),Le.matrix.decompose(Le.position,Le.quaternion,Le.scale),Le.projectionMatrix.fromArray(Xe.projectionMatrix),Le.projectionMatrixInverse.copy(Le.projectionMatrix).invert(),Le.viewport.set(Ye.x,Ye.y,Ye.width,Ye.height),Ae===0&&(M.matrix.copy(Le.matrix),M.matrix.decompose(M.position,M.quaternion,M.scale)),Re===!0&&M.cameras.push(Le)}}for(let Ee=0;Ee<b.length;Ee++){let Re=_[Ee],Ae=b[Ee];Re!==null&&Ae!==void 0&&Ae.update(Re,ie,c||o)}re&&re(q,ie),ie.detectedPlanes&&i.dispatchEvent({type:"planesdetected",data:ie}),g=null}let pe=new cp;pe.setAnimationLoop(ae),this.setAnimationLoop=function(q){re=q},this.dispose=function(){}}};function qv(n,e){function t(p,m){p.matrixAutoUpdate===!0&&p.updateMatrix(),m.value.copy(p.matrix)}function i(p,m){m.color.getRGB(p.fogColor.value,lp(n)),m.isFog?(p.fogNear.value=m.near,p.fogFar.value=m.far):m.isFogExp2&&(p.fogDensity.value=m.density)}function s(p,m,b,_,E){m.isMeshBasicMaterial||m.isMeshLambertMaterial?r(p,m):m.isMeshToonMaterial?(r(p,m),f(p,m)):m.isMeshPhongMaterial?(r(p,m),h(p,m)):m.isMeshStandardMaterial?(r(p,m),u(p,m),m.isMeshPhysicalMaterial&&d(p,m,E)):m.isMeshMatcapMaterial?(r(p,m),g(p,m)):m.isMeshDepthMaterial?r(p,m):m.isMeshDistanceMaterial?(r(p,m),y(p,m)):m.isMeshNormalMaterial?r(p,m):m.isLineBasicMaterial?(o(p,m),m.isLineDashedMaterial&&a(p,m)):m.isPointsMaterial?l(p,m,b,_):m.isSpriteMaterial?c(p,m):m.isShadowMaterial?(p.color.value.copy(m.color),p.opacity.value=m.opacity):m.isShaderMaterial&&(m.uniformsNeedUpdate=!1)}function r(p,m){p.opacity.value=m.opacity,m.color&&p.diffuse.value.copy(m.color),m.emissive&&p.emissive.value.copy(m.emissive).multiplyScalar(m.emissiveIntensity),m.map&&(p.map.value=m.map,t(m.map,p.mapTransform)),m.alphaMap&&(p.alphaMap.value=m.alphaMap,t(m.alphaMap,p.alphaMapTransform)),m.bumpMap&&(p.bumpMap.value=m.bumpMap,t(m.bumpMap,p.bumpMapTransform),p.bumpScale.value=m.bumpScale,m.side===jt&&(p.bumpScale.value*=-1)),m.normalMap&&(p.normalMap.value=m.normalMap,t(m.normalMap,p.normalMapTransform),p.normalScale.value.copy(m.normalScale),m.side===jt&&p.normalScale.value.negate()),m.displacementMap&&(p.displacementMap.value=m.displacementMap,t(m.displacementMap,p.displacementMapTransform),p.displacementScale.value=m.displacementScale,p.displacementBias.value=m.displacementBias),m.emissiveMap&&(p.emissiveMap.value=m.emissiveMap,t(m.emissiveMap,p.emissiveMapTransform)),m.specularMap&&(p.specularMap.value=m.specularMap,t(m.specularMap,p.specularMapTransform)),m.alphaTest>0&&(p.alphaTest.value=m.alphaTest);let b=e.get(m).envMap;if(b&&(p.envMap.value=b,p.flipEnvMap.value=b.isCubeTexture&&b.isRenderTargetTexture===!1?-1:1,p.reflectivity.value=m.reflectivity,p.ior.value=m.ior,p.refractionRatio.value=m.refractionRatio),m.lightMap){p.lightMap.value=m.lightMap;let _=n._useLegacyLights===!0?Math.PI:1;p.lightMapIntensity.value=m.lightMapIntensity*_,t(m.lightMap,p.lightMapTransform)}m.aoMap&&(p.aoMap.value=m.aoMap,p.aoMapIntensity.value=m.aoMapIntensity,t(m.aoMap,p.aoMapTransform))}function o(p,m){p.diffuse.value.copy(m.color),p.opacity.value=m.opacity,m.map&&(p.map.value=m.map,t(m.map,p.mapTransform))}function a(p,m){p.dashSize.value=m.dashSize,p.totalSize.value=m.dashSize+m.gapSize,p.scale.value=m.scale}function l(p,m,b,_){p.diffuse.value.copy(m.color),p.opacity.value=m.opacity,p.size.value=m.size*b,p.scale.value=_*.5,m.map&&(p.map.value=m.map,t(m.map,p.uvTransform)),m.alphaMap&&(p.alphaMap.value=m.alphaMap,t(m.alphaMap,p.alphaMapTransform)),m.alphaTest>0&&(p.alphaTest.value=m.alphaTest)}function c(p,m){p.diffuse.value.copy(m.color),p.opacity.value=m.opacity,p.rotation.value=m.rotation,m.map&&(p.map.value=m.map,t(m.map,p.mapTransform)),m.alphaMap&&(p.alphaMap.value=m.alphaMap,t(m.alphaMap,p.alphaMapTransform)),m.alphaTest>0&&(p.alphaTest.value=m.alphaTest)}function h(p,m){p.specular.value.copy(m.specular),p.shininess.value=Math.max(m.shininess,1e-4)}function f(p,m){m.gradientMap&&(p.gradientMap.value=m.gradientMap)}function u(p,m){p.metalness.value=m.metalness,m.metalnessMap&&(p.metalnessMap.value=m.metalnessMap,t(m.metalnessMap,p.metalnessMapTransform)),p.roughness.value=m.roughness,m.roughnessMap&&(p.roughnessMap.value=m.roughnessMap,t(m.roughnessMap,p.roughnessMapTransform)),e.get(m).envMap&&(p.envMapIntensity.value=m.envMapIntensity)}function d(p,m,b){p.ior.value=m.ior,m.sheen>0&&(p.sheenColor.value.copy(m.sheenColor).multiplyScalar(m.sheen),p.sheenRoughness.value=m.sheenRoughness,m.sheenColorMap&&(p.sheenColorMap.value=m.sheenColorMap,t(m.sheenColorMap,p.sheenColorMapTransform)),m.sheenRoughnessMap&&(p.sheenRoughnessMap.value=m.sheenRoughnessMap,t(m.sheenRoughnessMap,p.sheenRoughnessMapTransform))),m.clearcoat>0&&(p.clearcoat.value=m.clearcoat,p.clearcoatRoughness.value=m.clearcoatRoughness,m.clearcoatMap&&(p.clearcoatMap.value=m.clearcoatMap,t(m.clearcoatMap,p.clearcoatMapTransform)),m.clearcoatRoughnessMap&&(p.clearcoatRoughnessMap.value=m.clearcoatRoughnessMap,t(m.clearcoatRoughnessMap,p.clearcoatRoughnessMapTransform)),m.clearcoatNormalMap&&(p.clearcoatNormalMap.value=m.clearcoatNormalMap,t(m.clearcoatNormalMap,p.clearcoatNormalMapTransform),p.clearcoatNormalScale.value.copy(m.clearcoatNormalScale),m.side===jt&&p.clearcoatNormalScale.value.negate())),m.iridescence>0&&(p.iridescence.value=m.iridescence,p.iridescenceIOR.value=m.iridescenceIOR,p.iridescenceThicknessMinimum.value=m.iridescenceThicknessRange[0],p.iridescenceThicknessMaximum.value=m.iridescenceThicknessRange[1],m.iridescenceMap&&(p.iridescenceMap.value=m.iridescenceMap,t(m.iridescenceMap,p.iridescenceMapTransform)),m.iridescenceThicknessMap&&(p.iridescenceThicknessMap.value=m.iridescenceThicknessMap,t(m.iridescenceThicknessMap,p.iridescenceThicknessMapTransform))),m.transmission>0&&(p.transmission.value=m.transmission,p.transmissionSamplerMap.value=b.texture,p.transmissionSamplerSize.value.set(b.width,b.height),m.transmissionMap&&(p.transmissionMap.value=m.transmissionMap,t(m.transmissionMap,p.transmissionMapTransform)),p.thickness.value=m.thickness,m.thicknessMap&&(p.thicknessMap.value=m.thicknessMap,t(m.thicknessMap,p.thicknessMapTransform)),p.attenuationDistance.value=m.attenuationDistance,p.attenuationColor.value.copy(m.attenuationColor)),m.anisotropy>0&&(p.anisotropyVector.value.set(m.anisotropy*Math.cos(m.anisotropyRotation),m.anisotropy*Math.sin(m.anisotropyRotation)),m.anisotropyMap&&(p.anisotropyMap.value=m.anisotropyMap,t(m.anisotropyMap,p.anisotropyMapTransform))),p.specularIntensity.value=m.specularIntensity,p.specularColor.value.copy(m.specularColor),m.specularColorMap&&(p.specularColorMap.value=m.specularColorMap,t(m.specularColorMap,p.specularColorMapTransform)),m.specularIntensityMap&&(p.specularIntensityMap.value=m.specularIntensityMap,t(m.specularIntensityMap,p.specularIntensityMapTransform))}function g(p,m){m.matcap&&(p.matcap.value=m.matcap)}function y(p,m){let b=e.get(m).light;p.referencePosition.value.setFromMatrixPosition(b.matrixWorld),p.nearDistance.value=b.shadow.camera.near,p.farDistance.value=b.shadow.camera.far}return{refreshFogUniforms:i,refreshMaterialUniforms:s}}function Yv(n,e,t,i){let s={},r={},o=[],a=t.isWebGL2?n.getParameter(n.MAX_UNIFORM_BUFFER_BINDINGS):0;function l(b,_){let E=_.program;i.uniformBlockBinding(b,E)}function c(b,_){let E=s[b.id];E===void 0&&(g(b),E=h(b),s[b.id]=E,b.addEventListener("dispose",p));let U=_.program;i.updateUBOMapping(b,U);let L=e.render.frame;r[b.id]!==L&&(u(b),r[b.id]=L)}function h(b){let _=f();b.__bindingPointIndex=_;let E=n.createBuffer(),U=b.__size,L=b.usage;return n.bindBuffer(n.UNIFORM_BUFFER,E),n.bufferData(n.UNIFORM_BUFFER,U,L),n.bindBuffer(n.UNIFORM_BUFFER,null),n.bindBufferBase(n.UNIFORM_BUFFER,_,E),E}function f(){for(let b=0;b<a;b++)if(o.indexOf(b)===-1)return o.push(b),b;return console.error("THREE.WebGLRenderer: Maximum number of simultaneously usable uniforms groups reached."),0}function u(b){let _=s[b.id],E=b.uniforms,U=b.__cache;n.bindBuffer(n.UNIFORM_BUFFER,_);for(let L=0,w=E.length;L<w;L++){let D=Array.isArray(E[L])?E[L]:[E[L]];for(let M=0,v=D.length;M<v;M++){let I=D[M];if(d(I,L,M,U)===!0){let z=I.__offset,W=Array.isArray(I.value)?I.value:[I.value],R=0;for(let B=0;B<W.length;B++){let H=W[B],Y=y(H);typeof H=="number"||typeof H=="boolean"?(I.__data[0]=H,n.bufferSubData(n.UNIFORM_BUFFER,z+R,I.__data)):H.isMatrix3?(I.__data[0]=H.elements[0],I.__data[1]=H.elements[1],I.__data[2]=H.elements[2],I.__data[3]=0,I.__data[4]=H.elements[3],I.__data[5]=H.elements[4],I.__data[6]=H.elements[5],I.__data[7]=0,I.__data[8]=H.elements[6],I.__data[9]=H.elements[7],I.__data[10]=H.elements[8],I.__data[11]=0):(H.toArray(I.__data,R),R+=Y.storage/Float32Array.BYTES_PER_ELEMENT)}n.bufferSubData(n.UNIFORM_BUFFER,z,I.__data)}}}n.bindBuffer(n.UNIFORM_BUFFER,null)}function d(b,_,E,U){let L=b.value,w=_+"_"+E;if(U[w]===void 0)return typeof L=="number"||typeof L=="boolean"?U[w]=L:U[w]=L.clone(),!0;{let D=U[w];if(typeof L=="number"||typeof L=="boolean"){if(D!==L)return U[w]=L,!0}else if(D.equals(L)===!1)return D.copy(L),!0}return!1}function g(b){let _=b.uniforms,E=0,U=16;for(let w=0,D=_.length;w<D;w++){let M=Array.isArray(_[w])?_[w]:[_[w]];for(let v=0,I=M.length;v<I;v++){let z=M[v],W=Array.isArray(z.value)?z.value:[z.value];for(let R=0,B=W.length;R<B;R++){let H=W[R],Y=y(H),Q=E%U;Q!==0&&U-Q<Y.boundary&&(E+=U-Q),z.__data=new Float32Array(Y.storage/Float32Array.BYTES_PER_ELEMENT),z.__offset=E,E+=Y.storage}}}let L=E%U;return L>0&&(E+=U-L),b.__size=E,b.__cache={},this}function y(b){let _={boundary:0,storage:0};return typeof b=="number"||typeof b=="boolean"?(_.boundary=4,_.storage=4):b.isVector2?(_.boundary=8,_.storage=8):b.isVector3||b.isColor?(_.boundary=16,_.storage=12):b.isVector4?(_.boundary=16,_.storage=16):b.isMatrix3?(_.boundary=48,_.storage=48):b.isMatrix4?(_.boundary=64,_.storage=64):b.isTexture?console.warn("THREE.WebGLRenderer: Texture samplers can not be part of an uniforms group."):console.warn("THREE.WebGLRenderer: Unsupported uniform value type.",b),_}function p(b){let _=b.target;_.removeEventListener("dispose",p);let E=o.indexOf(_.__bindingPointIndex);o.splice(E,1),n.deleteBuffer(s[_.id]),delete s[_.id],delete r[_.id]}function m(){for(let b in s)n.deleteBuffer(s[b]);o=[],s={},r={}}return{bind:l,update:c,dispose:m}}var Oo=class{constructor(e={}){let{canvas:t=ig(),context:i=null,depth:s=!0,stencil:r=!0,alpha:o=!1,antialias:a=!1,premultipliedAlpha:l=!0,preserveDrawingBuffer:c=!1,powerPreference:h="default",failIfMajorPerformanceCaveat:f=!1}=e;this.isWebGLRenderer=!0;let u;i!==null?u=i.getContextAttributes().alpha:u=o;let d=new Uint32Array(4),g=new Int32Array(4),y=null,p=null,m=[],b=[];this.domElement=t,this.debug={checkShaderErrors:!0,onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this._outputColorSpace=Ht,this._useLegacyLights=!1,this.toneMapping=fs,this.toneMappingExposure=1;let _=this,E=!1,U=0,L=0,w=null,D=-1,M=null,v=new zt,I=new zt,z=null,W=new ge(0),R=0,B=t.width,H=t.height,Y=1,Q=null,$=null,re=new zt(0,0,B,H),ae=new zt(0,0,B,H),pe=!1,q=new zo,ie=!1,Ee=!1,Re=null,Ae=new Rt,Xe=new j,Ye=new x,Le={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0};function Ze(){return w===null?Y:1}let F=i;function _e(P,V){for(let Z=0;Z<P.length;Z++){let K=P[Z],X=t.getContext(K,V);if(X!==null)return X}return null}try{let P={alpha:!0,depth:s,stencil:r,antialias:a,premultipliedAlpha:l,preserveDrawingBuffer:c,powerPreference:h,failIfMajorPerformanceCaveat:f};if("setAttribute"in t&&t.setAttribute("data-engine",`three.js r${tu}`),t.addEventListener("webglcontextlost",be,!1),t.addEventListener("webglcontextrestored",k,!1),t.addEventListener("webglcontextcreationerror",ve,!1),F===null){let V=["webgl2","webgl","experimental-webgl"];if(_.isWebGL1Renderer===!0&&V.shift(),F=_e(V,P),F===null)throw _e(V)?new Error("Error creating WebGL context with your selected attributes."):new Error("Error creating WebGL context.")}typeof WebGLRenderingContext<"u"&&F instanceof WebGLRenderingContext&&console.warn("THREE.WebGLRenderer: WebGL 1 support was deprecated in r153 and will be removed in r163."),F.getShaderPrecisionFormat===void 0&&(F.getShaderPrecisionFormat=function(){return{rangeMin:1,rangeMax:1,precision:1}})}catch(P){throw console.error("THREE.WebGLRenderer: "+P.message),P}let te,de,ne,Ue,we,C,S,G,ue,le,oe,Ie,Te,Ce,Fe,$e,ce,at,N,he,Me,me,Ne,lt;function pt(){te=new f_(F),de=new o_(F,te,e),te.init(de),me=new Wv(F,te,de),ne=new Vv(F,te,de),Ue=new m_(F),we=new Pv,C=new Gv(F,te,ne,we,de,me,Ue),S=new l_(_),G=new u_(_),ue=new Eg(F,de),Ne=new s_(F,te,ue,de),le=new d_(F,ue,Ue,Ne),oe=new v_(F,le,ue,Ue),N=new __(F,de,C),$e=new a_(we),Ie=new Cv(_,S,G,te,de,Ne,$e),Te=new qv(_,we),Ce=new Lv,Fe=new Fv(te,de),at=new i_(_,S,G,ne,oe,u,l),ce=new Hv(_,oe,de),lt=new Yv(F,Ue,de,ne),he=new r_(F,te,Ue,de),Me=new p_(F,te,Ue,de),Ue.programs=Ie.programs,_.capabilities=de,_.extensions=te,_.properties=we,_.renderLists=Ce,_.shadowMap=ce,_.state=ne,_.info=Ue}pt();let rt=new Lh(_,F);this.xr=rt,this.getContext=function(){return F},this.getContextAttributes=function(){return F.getContextAttributes()},this.forceContextLoss=function(){let P=te.get("WEBGL_lose_context");P&&P.loseContext()},this.forceContextRestore=function(){let P=te.get("WEBGL_lose_context");P&&P.restoreContext()},this.getPixelRatio=function(){return Y},this.setPixelRatio=function(P){P!==void 0&&(Y=P,this.setSize(B,H,!1))},this.getSize=function(P){return P.set(B,H)},this.setSize=function(P,V,Z=!0){if(rt.isPresenting){console.warn("THREE.WebGLRenderer: Can't change size while VR device is presenting.");return}B=P,H=V,t.width=Math.floor(P*Y),t.height=Math.floor(V*Y),Z===!0&&(t.style.width=P+"px",t.style.height=V+"px"),this.setViewport(0,0,P,V)},this.getDrawingBufferSize=function(P){return P.set(B*Y,H*Y).floor()},this.setDrawingBufferSize=function(P,V,Z){B=P,H=V,Y=Z,t.width=Math.floor(P*Z),t.height=Math.floor(V*Z),this.setViewport(0,0,P,V)},this.getCurrentViewport=function(P){return P.copy(v)},this.getViewport=function(P){return P.copy(re)},this.setViewport=function(P,V,Z,K){P.isVector4?re.set(P.x,P.y,P.z,P.w):re.set(P,V,Z,K),ne.viewport(v.copy(re).multiplyScalar(Y).floor())},this.getScissor=function(P){return P.copy(ae)},this.setScissor=function(P,V,Z,K){P.isVector4?ae.set(P.x,P.y,P.z,P.w):ae.set(P,V,Z,K),ne.scissor(I.copy(ae).multiplyScalar(Y).floor())},this.getScissorTest=function(){return pe},this.setScissorTest=function(P){ne.setScissorTest(pe=P)},this.setOpaqueSort=function(P){Q=P},this.setTransparentSort=function(P){$=P},this.getClearColor=function(P){return P.copy(at.getClearColor())},this.setClearColor=function(){at.setClearColor.apply(at,arguments)},this.getClearAlpha=function(){return at.getClearAlpha()},this.setClearAlpha=function(){at.setClearAlpha.apply(at,arguments)},this.clear=function(P=!0,V=!0,Z=!0){let K=0;if(P){let X=!1;if(w!==null){let Pe=w.texture.format;X=Pe===tp||Pe===ep||Pe===Qd}if(X){let Pe=w.texture.type,Oe=Pe===ds||Pe===ls||Pe===au||Pe===Ns||Pe===$d||Pe===jd,qe=at.getClearColor(),Je=at.getClearAlpha(),ot=qe.r,Qe=qe.g,nt=qe.b;Oe?(d[0]=ot,d[1]=Qe,d[2]=nt,d[3]=Je,F.clearBufferuiv(F.COLOR,0,d)):(g[0]=ot,g[1]=Qe,g[2]=nt,g[3]=Je,F.clearBufferiv(F.COLOR,0,g))}else K|=F.COLOR_BUFFER_BIT}V&&(K|=F.DEPTH_BUFFER_BIT),Z&&(K|=F.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),F.clear(K)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.dispose=function(){t.removeEventListener("webglcontextlost",be,!1),t.removeEventListener("webglcontextrestored",k,!1),t.removeEventListener("webglcontextcreationerror",ve,!1),Ce.dispose(),Fe.dispose(),we.dispose(),S.dispose(),G.dispose(),oe.dispose(),Ne.dispose(),lt.dispose(),Ie.dispose(),rt.dispose(),rt.removeEventListener("sessionstart",wn),rt.removeEventListener("sessionend",Dt),Re&&(Re.dispose(),Re=null),An.stop()};function be(P){P.preventDefault(),console.log("THREE.WebGLRenderer: Context Lost."),E=!0}function k(){console.log("THREE.WebGLRenderer: Context Restored."),E=!1;let P=Ue.autoReset,V=ce.enabled,Z=ce.autoUpdate,K=ce.needsUpdate,X=ce.type;pt(),Ue.autoReset=P,ce.enabled=V,ce.autoUpdate=Z,ce.needsUpdate=K,ce.type=X}function ve(P){console.error("THREE.WebGLRenderer: A WebGL context could not be created. Reason: ",P.statusMessage)}function xe(P){let V=P.target;V.removeEventListener("dispose",xe),Ge(V)}function Ge(P){ze(P),we.remove(P)}function ze(P){let V=we.get(P).programs;V!==void 0&&(V.forEach(function(Z){Ie.releaseProgram(Z)}),P.isShaderMaterial&&Ie.releaseShaderCache(P))}this.renderBufferDirect=function(P,V,Z,K,X,Pe){V===null&&(V=Le);let Oe=X.isMesh&&X.matrixWorld.determinant()<0,qe=q0(P,V,Z,K,X);ne.setMaterial(K,Oe);let Je=Z.index,ot=1;if(K.wireframe===!0){if(Je=le.getWireframeAttribute(Z),Je===void 0)return;ot=2}let Qe=Z.drawRange,nt=Z.attributes.position,Gt=Qe.start*ot,Fn=(Qe.start+Qe.count)*ot;Pe!==null&&(Gt=Math.max(Gt,Pe.start*ot),Fn=Math.min(Fn,(Pe.start+Pe.count)*ot)),Je!==null?(Gt=Math.max(Gt,0),Fn=Math.min(Fn,Je.count)):nt!=null&&(Gt=Math.max(Gt,0),Fn=Math.min(Fn,nt.count));let on=Fn-Gt;if(on<0||on===1/0)return;Ne.setup(X,K,qe,Z,Je);let Ni,Ot=he;if(Je!==null&&(Ni=ue.get(Je),Ot=Me,Ot.setIndex(Ni)),X.isMesh)K.wireframe===!0?(ne.setLineWidth(K.wireframeLinewidth*Ze()),Ot.setMode(F.LINES)):Ot.setMode(F.TRIANGLES);else if(X.isLine){let ct=K.linewidth;ct===void 0&&(ct=1),ne.setLineWidth(ct*Ze()),X.isLineSegments?Ot.setMode(F.LINES):X.isLineLoop?Ot.setMode(F.LINE_LOOP):Ot.setMode(F.LINE_STRIP)}else X.isPoints?Ot.setMode(F.POINTS):X.isSprite&&Ot.setMode(F.TRIANGLES);if(X.isBatchedMesh)Ot.renderMultiDraw(X._multiDrawStarts,X._multiDrawCounts,X._multiDrawCount);else if(X.isInstancedMesh)Ot.renderInstances(Gt,on,X.count);else if(Z.isInstancedBufferGeometry){let ct=Z._maxInstanceCount!==void 0?Z._maxInstanceCount:1/0,Tc=Math.min(Z.instanceCount,ct);Ot.renderInstances(Gt,on,Tc)}else Ot.render(Gt,on)};function yt(P,V,Z){P.transparent===!0&&P.side===gt&&P.forceSinglePass===!1?(P.side=jt,P.needsUpdate=!0,xa(P,V,Z),P.side=Ti,P.needsUpdate=!0,xa(P,V,Z),P.side=gt):xa(P,V,Z)}this.compile=function(P,V,Z=null){Z===null&&(Z=P),p=Fe.get(Z),p.init(),b.push(p),Z.traverseVisible(function(X){X.isLight&&X.layers.test(V.layers)&&(p.pushLight(X),X.castShadow&&p.pushShadow(X))}),P!==Z&&P.traverseVisible(function(X){X.isLight&&X.layers.test(V.layers)&&(p.pushLight(X),X.castShadow&&p.pushShadow(X))}),p.setupLights(_._useLegacyLights);let K=new Set;return P.traverse(function(X){let Pe=X.material;if(Pe)if(Array.isArray(Pe))for(let Oe=0;Oe<Pe.length;Oe++){let qe=Pe[Oe];yt(qe,Z,X),K.add(qe)}else yt(Pe,Z,X),K.add(Pe)}),b.pop(),p=null,K},this.compileAsync=function(P,V,Z=null){let K=this.compile(P,V,Z);return new Promise(X=>{function Pe(){if(K.forEach(function(Oe){we.get(Oe).currentProgram.isReady()&&K.delete(Oe)}),K.size===0){X(P);return}setTimeout(Pe,10)}te.get("KHR_parallel_shader_compile")!==null?Pe():setTimeout(Pe,10)})};let xt=null;function rn(P){xt&&xt(P)}function wn(){An.stop()}function Dt(){An.start()}let An=new cp;An.setAnimationLoop(rn),typeof self<"u"&&An.setContext(self),this.setAnimationLoop=function(P){xt=P,rt.setAnimationLoop(P),P===null?An.stop():An.start()},rt.addEventListener("sessionstart",wn),rt.addEventListener("sessionend",Dt),this.render=function(P,V){if(V!==void 0&&V.isCamera!==!0){console.error("THREE.WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(E===!0)return;P.matrixWorldAutoUpdate===!0&&P.updateMatrixWorld(),V.parent===null&&V.matrixWorldAutoUpdate===!0&&V.updateMatrixWorld(),rt.enabled===!0&&rt.isPresenting===!0&&(rt.cameraAutoUpdate===!0&&rt.updateCamera(V),V=rt.getCamera()),P.isScene===!0&&P.onBeforeRender(_,P,V,w),p=Fe.get(P,b.length),p.init(),b.push(p),Ae.multiplyMatrices(V.projectionMatrix,V.matrixWorldInverse),q.setFromProjectionMatrix(Ae),Ee=this.localClippingEnabled,ie=$e.init(this.clippingPlanes,Ee),y=Ce.get(P,m.length),y.init(),m.push(y),xi(P,V,0,_.sortObjects),y.finish(),_.sortObjects===!0&&y.sort(Q,$),this.info.render.frame++,ie===!0&&$e.beginShadows();let Z=p.state.shadowsArray;if(ce.render(Z,P,V),ie===!0&&$e.endShadows(),this.info.autoReset===!0&&this.info.reset(),at.render(y,P),p.setupLights(_._useLegacyLights),V.isArrayCamera){let K=V.cameras;for(let X=0,Pe=K.length;X<Pe;X++){let Oe=K[X];af(y,P,Oe,Oe.viewport)}}else af(y,P,V);w!==null&&(C.updateMultisampleRenderTarget(w),C.updateRenderTargetMipmap(w)),P.isScene===!0&&P.onAfterRender(_,P,V),Ne.resetDefaultState(),D=-1,M=null,b.pop(),b.length>0?p=b[b.length-1]:p=null,m.pop(),m.length>0?y=m[m.length-1]:y=null};function xi(P,V,Z,K){if(P.visible===!1)return;if(P.layers.test(V.layers)){if(P.isGroup)Z=P.renderOrder;else if(P.isLOD)P.autoUpdate===!0&&P.update(V);else if(P.isLight)p.pushLight(P),P.castShadow&&p.pushShadow(P);else if(P.isSprite){if(!P.frustumCulled||q.intersectsSprite(P)){K&&Ye.setFromMatrixPosition(P.matrixWorld).applyMatrix4(Ae);let Oe=oe.update(P),qe=P.material;qe.visible&&y.push(P,Oe,qe,Z,Ye.z,null)}}else if((P.isMesh||P.isLine||P.isPoints)&&(!P.frustumCulled||q.intersectsObject(P))){let Oe=oe.update(P),qe=P.material;if(K&&(P.boundingSphere!==void 0?(P.boundingSphere===null&&P.computeBoundingSphere(),Ye.copy(P.boundingSphere.center)):(Oe.boundingSphere===null&&Oe.computeBoundingSphere(),Ye.copy(Oe.boundingSphere.center)),Ye.applyMatrix4(P.matrixWorld).applyMatrix4(Ae)),Array.isArray(qe)){let Je=Oe.groups;for(let ot=0,Qe=Je.length;ot<Qe;ot++){let nt=Je[ot],Gt=qe[nt.materialIndex];Gt&&Gt.visible&&y.push(P,Oe,Gt,Z,Ye.z,nt)}}else qe.visible&&y.push(P,Oe,qe,Z,Ye.z,null)}}let Pe=P.children;for(let Oe=0,qe=Pe.length;Oe<qe;Oe++)xi(Pe[Oe],V,Z,K)}function af(P,V,Z,K){let X=P.opaque,Pe=P.transmissive,Oe=P.transparent;p.setupLightsView(Z),ie===!0&&$e.setGlobalState(_.clippingPlanes,Z),Pe.length>0&&X0(X,Pe,V,Z),K&&ne.viewport(v.copy(K)),X.length>0&&va(X,V,Z),Pe.length>0&&va(Pe,V,Z),Oe.length>0&&va(Oe,V,Z),ne.buffers.depth.setTest(!0),ne.buffers.depth.setMask(!0),ne.buffers.color.setMask(!0),ne.setPolygonOffset(!1)}function X0(P,V,Z,K){if((Z.isScene===!0?Z.overrideMaterial:null)!==null)return;let Pe=de.isWebGL2;Re===null&&(Re=new hn(1,1,{generateMipmaps:!0,type:te.has("EXT_color_buffer_half_float")?Vn:ds,minFilter:Do,samples:Pe?4:0})),_.getDrawingBufferSize(Xe),Pe?Re.setSize(Xe.x,Xe.y):Re.setSize(sl(Xe.x),sl(Xe.y));let Oe=_.getRenderTarget();_.setRenderTarget(Re),_.getClearColor(W),R=_.getClearAlpha(),R<1&&_.setClearColor(16777215,.5),_.clear();let qe=_.toneMapping;_.toneMapping=fs,va(P,Z,K),C.updateMultisampleRenderTarget(Re),C.updateRenderTargetMipmap(Re);let Je=!1;for(let ot=0,Qe=V.length;ot<Qe;ot++){let nt=V[ot],Gt=nt.object,Fn=nt.geometry,on=nt.material,Ni=nt.group;if(on.side===gt&&Gt.layers.test(K.layers)){let Ot=on.side;on.side=jt,on.needsUpdate=!0,lf(Gt,Z,K,Fn,on,Ni),on.side=Ot,on.needsUpdate=!0,Je=!0}}Je===!0&&(C.updateMultisampleRenderTarget(Re),C.updateRenderTargetMipmap(Re)),_.setRenderTarget(Oe),_.setClearColor(W,R),_.toneMapping=qe}function va(P,V,Z){let K=V.isScene===!0?V.overrideMaterial:null;for(let X=0,Pe=P.length;X<Pe;X++){let Oe=P[X],qe=Oe.object,Je=Oe.geometry,ot=K===null?Oe.material:K,Qe=Oe.group;qe.layers.test(Z.layers)&&lf(qe,V,Z,Je,ot,Qe)}}function lf(P,V,Z,K,X,Pe){P.onBeforeRender(_,V,Z,K,X,Pe),P.modelViewMatrix.multiplyMatrices(Z.matrixWorldInverse,P.matrixWorld),P.normalMatrix.getNormalMatrix(P.modelViewMatrix),X.onBeforeRender(_,V,Z,K,P,Pe),X.transparent===!0&&X.side===gt&&X.forceSinglePass===!1?(X.side=jt,X.needsUpdate=!0,_.renderBufferDirect(Z,V,K,X,P,Pe),X.side=Ti,X.needsUpdate=!0,_.renderBufferDirect(Z,V,K,X,P,Pe),X.side=gt):_.renderBufferDirect(Z,V,K,X,P,Pe),P.onAfterRender(_,V,Z,K,X,Pe)}function xa(P,V,Z){V.isScene!==!0&&(V=Le);let K=we.get(P),X=p.state.lights,Pe=p.state.shadowsArray,Oe=X.state.version,qe=Ie.getParameters(P,X.state,Pe,V,Z),Je=Ie.getProgramCacheKey(qe),ot=K.programs;K.environment=P.isMeshStandardMaterial?V.environment:null,K.fog=V.fog,K.envMap=(P.isMeshStandardMaterial?G:S).get(P.envMap||K.environment),ot===void 0&&(P.addEventListener("dispose",xe),ot=new Map,K.programs=ot);let Qe=ot.get(Je);if(Qe!==void 0){if(K.currentProgram===Qe&&K.lightsStateVersion===Oe)return hf(P,qe),Qe}else qe.uniforms=Ie.getUniforms(P),P.onBuild(Z,qe,_),P.onBeforeCompile(qe,_),Qe=Ie.acquireProgram(qe,Je),ot.set(Je,Qe),K.uniforms=qe.uniforms;let nt=K.uniforms;return(!P.isShaderMaterial&&!P.isRawShaderMaterial||P.clipping===!0)&&(nt.clippingPlanes=$e.uniform),hf(P,qe),K.needsLights=Z0(P),K.lightsStateVersion=Oe,K.needsLights&&(nt.ambientLightColor.value=X.state.ambient,nt.lightProbe.value=X.state.probe,nt.directionalLights.value=X.state.directional,nt.directionalLightShadows.value=X.state.directionalShadow,nt.spotLights.value=X.state.spot,nt.spotLightShadows.value=X.state.spotShadow,nt.rectAreaLights.value=X.state.rectArea,nt.ltc_1.value=X.state.rectAreaLTC1,nt.ltc_2.value=X.state.rectAreaLTC2,nt.pointLights.value=X.state.point,nt.pointLightShadows.value=X.state.pointShadow,nt.hemisphereLights.value=X.state.hemi,nt.directionalShadowMap.value=X.state.directionalShadowMap,nt.directionalShadowMatrix.value=X.state.directionalShadowMatrix,nt.spotShadowMap.value=X.state.spotShadowMap,nt.spotLightMatrix.value=X.state.spotLightMatrix,nt.spotLightMap.value=X.state.spotLightMap,nt.pointShadowMap.value=X.state.pointShadowMap,nt.pointShadowMatrix.value=X.state.pointShadowMatrix),K.currentProgram=Qe,K.uniformsList=null,Qe}function cf(P){if(P.uniformsList===null){let V=P.currentProgram.getUniforms();P.uniformsList=Dr.seqWithValue(V.seq,P.uniforms)}return P.uniformsList}function hf(P,V){let Z=we.get(P);Z.outputColorSpace=V.outputColorSpace,Z.batching=V.batching,Z.instancing=V.instancing,Z.instancingColor=V.instancingColor,Z.skinning=V.skinning,Z.morphTargets=V.morphTargets,Z.morphNormals=V.morphNormals,Z.morphColors=V.morphColors,Z.morphTargetsCount=V.morphTargetsCount,Z.numClippingPlanes=V.numClippingPlanes,Z.numIntersection=V.numClipIntersection,Z.vertexAlphas=V.vertexAlphas,Z.vertexTangents=V.vertexTangents,Z.toneMapping=V.toneMapping}function q0(P,V,Z,K,X){V.isScene!==!0&&(V=Le),C.resetTextureUnits();let Pe=V.fog,Oe=K.isMeshStandardMaterial?V.environment:null,qe=w===null?_.outputColorSpace:w.isXRRenderTarget===!0?w.texture.colorSpace:Gi,Je=(K.isMeshStandardMaterial?G:S).get(K.envMap||Oe),ot=K.vertexColors===!0&&!!Z.attributes.color&&Z.attributes.color.itemSize===4,Qe=!!Z.attributes.tangent&&(!!K.normalMap||K.anisotropy>0),nt=!!Z.morphAttributes.position,Gt=!!Z.morphAttributes.normal,Fn=!!Z.morphAttributes.color,on=fs;K.toneMapped&&(w===null||w.isXRRenderTarget===!0)&&(on=_.toneMapping);let Ni=Z.morphAttributes.position||Z.morphAttributes.normal||Z.morphAttributes.color,Ot=Ni!==void 0?Ni.length:0,ct=we.get(K),Tc=p.state.lights;if(ie===!0&&(Ee===!0||P!==M)){let Kn=P===M&&K.id===D;$e.setState(K,P,Kn)}let Bt=!1;K.version===ct.__version?(ct.needsLights&&ct.lightsStateVersion!==Tc.state.version||ct.outputColorSpace!==qe||X.isBatchedMesh&&ct.batching===!1||!X.isBatchedMesh&&ct.batching===!0||X.isInstancedMesh&&ct.instancing===!1||!X.isInstancedMesh&&ct.instancing===!0||X.isSkinnedMesh&&ct.skinning===!1||!X.isSkinnedMesh&&ct.skinning===!0||X.isInstancedMesh&&ct.instancingColor===!0&&X.instanceColor===null||X.isInstancedMesh&&ct.instancingColor===!1&&X.instanceColor!==null||ct.envMap!==Je||K.fog===!0&&ct.fog!==Pe||ct.numClippingPlanes!==void 0&&(ct.numClippingPlanes!==$e.numPlanes||ct.numIntersection!==$e.numIntersection)||ct.vertexAlphas!==ot||ct.vertexTangents!==Qe||ct.morphTargets!==nt||ct.morphNormals!==Gt||ct.morphColors!==Fn||ct.toneMapping!==on||de.isWebGL2===!0&&ct.morphTargetsCount!==Ot)&&(Bt=!0):(Bt=!0,ct.__version=K.version);let Ts=ct.currentProgram;Bt===!0&&(Ts=xa(K,V,X));let uf=!1,yo=!1,wc=!1,yn=Ts.getUniforms(),ws=ct.uniforms;if(ne.useProgram(Ts.program)&&(uf=!0,yo=!0,wc=!0),K.id!==D&&(D=K.id,yo=!0),uf||M!==P){yn.setValue(F,"projectionMatrix",P.projectionMatrix),yn.setValue(F,"viewMatrix",P.matrixWorldInverse);let Kn=yn.map.cameraPosition;Kn!==void 0&&Kn.setValue(F,Ye.setFromMatrixPosition(P.matrixWorld)),de.logarithmicDepthBuffer&&yn.setValue(F,"logDepthBufFC",2/(Math.log(P.far+1)/Math.LN2)),(K.isMeshPhongMaterial||K.isMeshToonMaterial||K.isMeshLambertMaterial||K.isMeshBasicMaterial||K.isMeshStandardMaterial||K.isShaderMaterial)&&yn.setValue(F,"isOrthographic",P.isOrthographicCamera===!0),M!==P&&(M=P,yo=!0,wc=!0)}if(X.isSkinnedMesh){yn.setOptional(F,X,"bindMatrix"),yn.setOptional(F,X,"bindMatrixInverse");let Kn=X.skeleton;Kn&&(de.floatVertexTextures?(Kn.boneTexture===null&&Kn.computeBoneTexture(),yn.setValue(F,"boneTexture",Kn.boneTexture,C)):console.warn("THREE.WebGLRenderer: SkinnedMesh can only be used with WebGL 2. With WebGL 1 OES_texture_float and vertex textures support is required."))}X.isBatchedMesh&&(yn.setOptional(F,X,"batchingTexture"),yn.setValue(F,"batchingTexture",X._matricesTexture,C));let Ac=Z.morphAttributes;if((Ac.position!==void 0||Ac.normal!==void 0||Ac.color!==void 0&&de.isWebGL2===!0)&&N.update(X,Z,Ts),(yo||ct.receiveShadow!==X.receiveShadow)&&(ct.receiveShadow=X.receiveShadow,yn.setValue(F,"receiveShadow",X.receiveShadow)),K.isMeshGouraudMaterial&&K.envMap!==null&&(ws.envMap.value=Je,ws.flipEnvMap.value=Je.isCubeTexture&&Je.isRenderTargetTexture===!1?-1:1),yo&&(yn.setValue(F,"toneMappingExposure",_.toneMappingExposure),ct.needsLights&&Y0(ws,wc),Pe&&K.fog===!0&&Te.refreshFogUniforms(ws,Pe),Te.refreshMaterialUniforms(ws,K,Y,H,Re),Dr.upload(F,cf(ct),ws,C)),K.isShaderMaterial&&K.uniformsNeedUpdate===!0&&(Dr.upload(F,cf(ct),ws,C),K.uniformsNeedUpdate=!1),K.isSpriteMaterial&&yn.setValue(F,"center",X.center),yn.setValue(F,"modelViewMatrix",X.modelViewMatrix),yn.setValue(F,"normalMatrix",X.normalMatrix),yn.setValue(F,"modelMatrix",X.matrixWorld),K.isShaderMaterial||K.isRawShaderMaterial){let Kn=K.uniformsGroups;for(let Rc=0,J0=Kn.length;Rc<J0;Rc++)if(de.isWebGL2){let ff=Kn[Rc];lt.update(ff,Ts),lt.bind(ff,Ts)}else console.warn("THREE.WebGLRenderer: Uniform Buffer Objects can only be used with WebGL 2.")}return Ts}function Y0(P,V){P.ambientLightColor.needsUpdate=V,P.lightProbe.needsUpdate=V,P.directionalLights.needsUpdate=V,P.directionalLightShadows.needsUpdate=V,P.pointLights.needsUpdate=V,P.pointLightShadows.needsUpdate=V,P.spotLights.needsUpdate=V,P.spotLightShadows.needsUpdate=V,P.rectAreaLights.needsUpdate=V,P.hemisphereLights.needsUpdate=V}function Z0(P){return P.isMeshLambertMaterial||P.isMeshToonMaterial||P.isMeshPhongMaterial||P.isMeshStandardMaterial||P.isShadowMaterial||P.isShaderMaterial&&P.lights===!0}this.getActiveCubeFace=function(){return U},this.getActiveMipmapLevel=function(){return L},this.getRenderTarget=function(){return w},this.setRenderTargetTextures=function(P,V,Z){we.get(P.texture).__webglTexture=V,we.get(P.depthTexture).__webglTexture=Z;let K=we.get(P);K.__hasExternalTextures=!0,K.__hasExternalTextures&&(K.__autoAllocateDepthBuffer=Z===void 0,K.__autoAllocateDepthBuffer||te.has("WEBGL_multisampled_render_to_texture")===!0&&(console.warn("THREE.WebGLRenderer: Render-to-texture extension was disabled because an external texture was provided"),K.__useRenderToTexture=!1))},this.setRenderTargetFramebuffer=function(P,V){let Z=we.get(P);Z.__webglFramebuffer=V,Z.__useDefaultFramebuffer=V===void 0},this.setRenderTarget=function(P,V=0,Z=0){w=P,U=V,L=Z;let K=!0,X=null,Pe=!1,Oe=!1;if(P){let Je=we.get(P);Je.__useDefaultFramebuffer!==void 0?(ne.bindFramebuffer(F.FRAMEBUFFER,null),K=!1):Je.__webglFramebuffer===void 0?C.setupRenderTarget(P):Je.__hasExternalTextures&&C.rebindTextures(P,we.get(P.texture).__webglTexture,we.get(P.depthTexture).__webglTexture);let ot=P.texture;(ot.isData3DTexture||ot.isDataArrayTexture||ot.isCompressedArrayTexture)&&(Oe=!0);let Qe=we.get(P).__webglFramebuffer;P.isWebGLCubeRenderTarget?(Array.isArray(Qe[V])?X=Qe[V][Z]:X=Qe[V],Pe=!0):de.isWebGL2&&P.samples>0&&C.useMultisampledRTT(P)===!1?X=we.get(P).__webglMultisampledFramebuffer:Array.isArray(Qe)?X=Qe[Z]:X=Qe,v.copy(P.viewport),I.copy(P.scissor),z=P.scissorTest}else v.copy(re).multiplyScalar(Y).floor(),I.copy(ae).multiplyScalar(Y).floor(),z=pe;if(ne.bindFramebuffer(F.FRAMEBUFFER,X)&&de.drawBuffers&&K&&ne.drawBuffers(P,X),ne.viewport(v),ne.scissor(I),ne.setScissorTest(z),Pe){let Je=we.get(P.texture);F.framebufferTexture2D(F.FRAMEBUFFER,F.COLOR_ATTACHMENT0,F.TEXTURE_CUBE_MAP_POSITIVE_X+V,Je.__webglTexture,Z)}else if(Oe){let Je=we.get(P.texture),ot=V||0;F.framebufferTextureLayer(F.FRAMEBUFFER,F.COLOR_ATTACHMENT0,Je.__webglTexture,Z||0,ot)}D=-1},this.readRenderTargetPixels=function(P,V,Z,K,X,Pe,Oe){if(!(P&&P.isWebGLRenderTarget)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let qe=we.get(P).__webglFramebuffer;if(P.isWebGLCubeRenderTarget&&Oe!==void 0&&(qe=qe[Oe]),qe){ne.bindFramebuffer(F.FRAMEBUFFER,qe);try{let Je=P.texture,ot=Je.format,Qe=Je.type;if(ot!==ui&&me.convert(ot)!==F.getParameter(F.IMPLEMENTATION_COLOR_READ_FORMAT)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}let nt=Qe===Vn&&(te.has("EXT_color_buffer_half_float")||de.isWebGL2&&te.has("EXT_color_buffer_float"));if(Qe!==ds&&me.convert(Qe)!==F.getParameter(F.IMPLEMENTATION_COLOR_READ_TYPE)&&!(Qe===cs&&(de.isWebGL2||te.has("OES_texture_float")||te.has("WEBGL_color_buffer_float")))&&!nt){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}V>=0&&V<=P.width-K&&Z>=0&&Z<=P.height-X&&F.readPixels(V,Z,K,X,me.convert(ot),me.convert(Qe),Pe)}finally{let Je=w!==null?we.get(w).__webglFramebuffer:null;ne.bindFramebuffer(F.FRAMEBUFFER,Je)}}},this.copyFramebufferToTexture=function(P,V,Z=0){let K=Math.pow(2,-Z),X=Math.floor(V.image.width*K),Pe=Math.floor(V.image.height*K);C.setTexture2D(V,0),F.copyTexSubImage2D(F.TEXTURE_2D,Z,0,0,P.x,P.y,X,Pe),ne.unbindTexture()},this.copyTextureToTexture=function(P,V,Z,K=0){let X=V.image.width,Pe=V.image.height,Oe=me.convert(Z.format),qe=me.convert(Z.type);C.setTexture2D(Z,0),F.pixelStorei(F.UNPACK_FLIP_Y_WEBGL,Z.flipY),F.pixelStorei(F.UNPACK_PREMULTIPLY_ALPHA_WEBGL,Z.premultiplyAlpha),F.pixelStorei(F.UNPACK_ALIGNMENT,Z.unpackAlignment),V.isDataTexture?F.texSubImage2D(F.TEXTURE_2D,K,P.x,P.y,X,Pe,Oe,qe,V.image.data):V.isCompressedTexture?F.compressedTexSubImage2D(F.TEXTURE_2D,K,P.x,P.y,V.mipmaps[0].width,V.mipmaps[0].height,Oe,V.mipmaps[0].data):F.texSubImage2D(F.TEXTURE_2D,K,P.x,P.y,Oe,qe,V.image),K===0&&Z.generateMipmaps&&F.generateMipmap(F.TEXTURE_2D),ne.unbindTexture()},this.copyTextureToTexture3D=function(P,V,Z,K,X=0){if(_.isWebGL1Renderer){console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: can only be used with WebGL2.");return}let Pe=P.max.x-P.min.x+1,Oe=P.max.y-P.min.y+1,qe=P.max.z-P.min.z+1,Je=me.convert(K.format),ot=me.convert(K.type),Qe;if(K.isData3DTexture)C.setTexture3D(K,0),Qe=F.TEXTURE_3D;else if(K.isDataArrayTexture||K.isCompressedArrayTexture)C.setTexture2DArray(K,0),Qe=F.TEXTURE_2D_ARRAY;else{console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: only supports THREE.DataTexture3D and THREE.DataTexture2DArray.");return}F.pixelStorei(F.UNPACK_FLIP_Y_WEBGL,K.flipY),F.pixelStorei(F.UNPACK_PREMULTIPLY_ALPHA_WEBGL,K.premultiplyAlpha),F.pixelStorei(F.UNPACK_ALIGNMENT,K.unpackAlignment);let nt=F.getParameter(F.UNPACK_ROW_LENGTH),Gt=F.getParameter(F.UNPACK_IMAGE_HEIGHT),Fn=F.getParameter(F.UNPACK_SKIP_PIXELS),on=F.getParameter(F.UNPACK_SKIP_ROWS),Ni=F.getParameter(F.UNPACK_SKIP_IMAGES),Ot=Z.isCompressedTexture?Z.mipmaps[X]:Z.image;F.pixelStorei(F.UNPACK_ROW_LENGTH,Ot.width),F.pixelStorei(F.UNPACK_IMAGE_HEIGHT,Ot.height),F.pixelStorei(F.UNPACK_SKIP_PIXELS,P.min.x),F.pixelStorei(F.UNPACK_SKIP_ROWS,P.min.y),F.pixelStorei(F.UNPACK_SKIP_IMAGES,P.min.z),Z.isDataTexture||Z.isData3DTexture?F.texSubImage3D(Qe,X,V.x,V.y,V.z,Pe,Oe,qe,Je,ot,Ot.data):Z.isCompressedArrayTexture?(console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: untested support for compressed srcTexture."),F.compressedTexSubImage3D(Qe,X,V.x,V.y,V.z,Pe,Oe,qe,Je,Ot.data)):F.texSubImage3D(Qe,X,V.x,V.y,V.z,Pe,Oe,qe,Je,ot,Ot),F.pixelStorei(F.UNPACK_ROW_LENGTH,nt),F.pixelStorei(F.UNPACK_IMAGE_HEIGHT,Gt),F.pixelStorei(F.UNPACK_SKIP_PIXELS,Fn),F.pixelStorei(F.UNPACK_SKIP_ROWS,on),F.pixelStorei(F.UNPACK_SKIP_IMAGES,Ni),X===0&&K.generateMipmaps&&F.generateMipmap(Qe),ne.unbindTexture()},this.initTexture=function(P){P.isCubeTexture?C.setTextureCube(P,0):P.isData3DTexture?C.setTexture3D(P,0):P.isDataArrayTexture||P.isCompressedArrayTexture?C.setTexture2DArray(P,0):C.setTexture2D(P,0),ne.unbindTexture()},this.resetState=function(){U=0,L=0,w=null,ne.reset(),Ne.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return Vi}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;let t=this.getContext();t.drawingBufferColorSpace=e===lu?"display-p3":"srgb",t.unpackColorSpace=Et.workingColorSpace===Il?"display-p3":"srgb"}get outputEncoding(){return console.warn("THREE.WebGLRenderer: Property .outputEncoding has been removed. Use .outputColorSpace instead."),this.outputColorSpace===Ht?Os:ip}set outputEncoding(e){console.warn("THREE.WebGLRenderer: Property .outputEncoding has been removed. Use .outputColorSpace instead."),this.outputColorSpace=e===Os?Ht:Gi}get useLegacyLights(){return console.warn("THREE.WebGLRenderer: The property .useLegacyLights has been deprecated. Migrate your lighting according to the following guide: https://discourse.threejs.org/t/updates-to-lighting-in-three-js-r155/53733."),this._useLegacyLights}set useLegacyLights(e){console.warn("THREE.WebGLRenderer: The property .useLegacyLights has been deprecated. Migrate your lighting according to the following guide: https://discourse.threejs.org/t/updates-to-lighting-in-three-js-r155/53733."),this._useLegacyLights=e}},Dh=class extends Oo{};Dh.prototype.isWebGL1Renderer=!0;var Hr=class extends fn{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(e,t){return super.copy(e,t),e.background!==null&&(this.background=e.background.clone()),e.environment!==null&&(this.environment=e.environment.clone()),e.fog!==null&&(this.fog=e.fog.clone()),this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,e.overrideMaterial!==null&&(this.overrideMaterial=e.overrideMaterial.clone()),this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){let t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),this.backgroundBlurriness>0&&(t.object.backgroundBlurriness=this.backgroundBlurriness),this.backgroundIntensity!==1&&(t.object.backgroundIntensity=this.backgroundIntensity),t}},Uh=class{constructor(e,t){this.isInterleavedBuffer=!0,this.array=e,this.stride=t,this.count=e!==void 0?e.length/t:0,this.usage=gh,this._updateRange={offset:0,count:-1},this.updateRanges=[],this.version=0,this.uuid=Si()}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}get updateRange(){return console.warn("THREE.InterleavedBuffer: updateRange() is deprecated and will be removed in r169. Use addUpdateRange() instead."),this._updateRange}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.array=new e.array.constructor(e.array),this.count=e.count,this.stride=e.stride,this.usage=e.usage,this}copyAt(e,t,i){e*=this.stride,i*=t.stride;for(let s=0,r=this.stride;s<r;s++)this.array[e+s]=t.array[i+s];return this}set(e,t=0){return this.array.set(e,t),this}clone(e){e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=Si()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=this.array.slice(0).buffer);let t=new this.array.constructor(e.arrayBuffers[this.array.buffer._uuid]),i=new this.constructor(t,this.stride);return i.setUsage(this.usage),i}onUpload(e){return this.onUploadCallback=e,this}toJSON(e){return e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=Si()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=Array.from(new Uint32Array(this.array.buffer))),{uuid:this.uuid,buffer:this.array.buffer._uuid,type:this.array.constructor.name,stride:this.stride}}},Rn=new x,ml=class n{constructor(e,t,i,s=!1){this.isInterleavedBufferAttribute=!0,this.name="",this.data=e,this.itemSize=t,this.offset=i,this.normalized=s}get count(){return this.data.count}get array(){return this.data.array}set needsUpdate(e){this.data.needsUpdate=e}applyMatrix4(e){for(let t=0,i=this.data.count;t<i;t++)Rn.fromBufferAttribute(this,t),Rn.applyMatrix4(e),this.setXYZ(t,Rn.x,Rn.y,Rn.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)Rn.fromBufferAttribute(this,t),Rn.applyNormalMatrix(e),this.setXYZ(t,Rn.x,Rn.y,Rn.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)Rn.fromBufferAttribute(this,t),Rn.transformDirection(e),this.setXYZ(t,Rn.x,Rn.y,Rn.z);return this}setX(e,t){return this.normalized&&(t=At(t,this.array)),this.data.array[e*this.data.stride+this.offset]=t,this}setY(e,t){return this.normalized&&(t=At(t,this.array)),this.data.array[e*this.data.stride+this.offset+1]=t,this}setZ(e,t){return this.normalized&&(t=At(t,this.array)),this.data.array[e*this.data.stride+this.offset+2]=t,this}setW(e,t){return this.normalized&&(t=At(t,this.array)),this.data.array[e*this.data.stride+this.offset+3]=t,this}getX(e){let t=this.data.array[e*this.data.stride+this.offset];return this.normalized&&(t=Mi(t,this.array)),t}getY(e){let t=this.data.array[e*this.data.stride+this.offset+1];return this.normalized&&(t=Mi(t,this.array)),t}getZ(e){let t=this.data.array[e*this.data.stride+this.offset+2];return this.normalized&&(t=Mi(t,this.array)),t}getW(e){let t=this.data.array[e*this.data.stride+this.offset+3];return this.normalized&&(t=Mi(t,this.array)),t}setXY(e,t,i){return e=e*this.data.stride+this.offset,this.normalized&&(t=At(t,this.array),i=At(i,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this}setXYZ(e,t,i,s){return e=e*this.data.stride+this.offset,this.normalized&&(t=At(t,this.array),i=At(i,this.array),s=At(s,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this.data.array[e+2]=s,this}setXYZW(e,t,i,s,r){return e=e*this.data.stride+this.offset,this.normalized&&(t=At(t,this.array),i=At(i,this.array),s=At(s,this.array),r=At(r,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this.data.array[e+2]=s,this.data.array[e+3]=r,this}clone(e){if(e===void 0){console.log("THREE.InterleavedBufferAttribute.clone(): Cloning an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let i=0;i<this.count;i++){let s=i*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)t.push(this.data.array[s+r])}return new bn(new this.array.constructor(t),this.itemSize,this.normalized)}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.clone(e)),new n(e.interleavedBuffers[this.data.uuid],this.itemSize,this.offset,this.normalized)}toJSON(e){if(e===void 0){console.log("THREE.InterleavedBufferAttribute.toJSON(): Serializing an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let i=0;i<this.count;i++){let s=i*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)t.push(this.data.array[s+r])}return{itemSize:this.itemSize,type:this.array.constructor.name,array:t,normalized:this.normalized}}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.toJSON(e)),{isInterleavedBufferAttribute:!0,itemSize:this.itemSize,data:this.data.uuid,offset:this.offset,normalized:this.normalized}}},ks=class extends Ri{constructor(e){super(),this.isSpriteMaterial=!0,this.type="SpriteMaterial",this.color=new ge(16777215),this.map=null,this.alphaMap=null,this.rotation=0,this.sizeAttenuation=!0,this.transparent=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.alphaMap=e.alphaMap,this.rotation=e.rotation,this.sizeAttenuation=e.sizeAttenuation,this.fog=e.fog,this}},Tr,Mo=new x,wr=new x,Ar=new x,Rr=new j,Eo=new j,mp=new Rt,Ga=new x,So=new x,Wa=new x,Dd=new j,sh=new j,Ud=new j,Bs=class extends fn{constructor(e=new ks){if(super(),this.isSprite=!0,this.type="Sprite",Tr===void 0){Tr=new Ut;let t=new Float32Array([-.5,-.5,0,0,0,.5,-.5,0,1,0,.5,.5,0,1,1,-.5,.5,0,0,1]),i=new Uh(t,5);Tr.setIndex([0,1,2,0,2,3]),Tr.setAttribute("position",new ml(i,3,0,!1)),Tr.setAttribute("uv",new ml(i,2,3,!1))}this.geometry=Tr,this.material=e,this.center=new j(.5,.5)}raycast(e,t){e.camera===null&&console.error('THREE.Sprite: "Raycaster.camera" needs to be set in order to raycast against sprites.'),wr.setFromMatrixScale(this.matrixWorld),mp.copy(e.camera.matrixWorld),this.modelViewMatrix.multiplyMatrices(e.camera.matrixWorldInverse,this.matrixWorld),Ar.setFromMatrixPosition(this.modelViewMatrix),e.camera.isPerspectiveCamera&&this.material.sizeAttenuation===!1&&wr.multiplyScalar(-Ar.z);let i=this.material.rotation,s,r;i!==0&&(r=Math.cos(i),s=Math.sin(i));let o=this.center;Xa(Ga.set(-.5,-.5,0),Ar,o,wr,s,r),Xa(So.set(.5,-.5,0),Ar,o,wr,s,r),Xa(Wa.set(.5,.5,0),Ar,o,wr,s,r),Dd.set(0,0),sh.set(1,0),Ud.set(1,1);let a=e.ray.intersectTriangle(Ga,So,Wa,!1,Mo);if(a===null&&(Xa(So.set(-.5,.5,0),Ar,o,wr,s,r),sh.set(0,1),a=e.ray.intersectTriangle(Ga,Wa,So,!1,Mo),a===null))return;let l=e.ray.origin.distanceTo(Mo);l<e.near||l>e.far||t.push({distance:l,point:Mo.clone(),uv:Us.getInterpolation(Mo,Ga,So,Wa,Dd,sh,Ud,new j),face:null,object:this})}copy(e,t){return super.copy(e,t),e.center!==void 0&&this.center.copy(e.center),this.material=e.material,this}};function Xa(n,e,t,i,s,r){Rr.subVectors(n,t).addScalar(.5).multiply(i),s!==void 0?(Eo.x=r*Rr.x-s*Rr.y,Eo.y=s*Rr.x+r*Rr.y):Eo.copy(Rr),n.copy(e),n.x+=Eo.x,n.y+=Eo.y,n.applyMatrix4(mp)}var Vr=class extends Ri{constructor(e){super(),this.isLineBasicMaterial=!0,this.type="LineBasicMaterial",this.color=new ge(16777215),this.map=null,this.linewidth=1,this.linecap="round",this.linejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.linewidth=e.linewidth,this.linecap=e.linecap,this.linejoin=e.linejoin,this.fog=e.fog,this}},Nd=new x,zd=new x,Od=new Rt,rh=new Fs,qa=new Or,gl=class extends fn{constructor(e=new Ut,t=new Vr){super(),this.isLine=!0,this.type="Line",this.geometry=e,this.material=t,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,i=[0];for(let s=1,r=t.count;s<r;s++)Nd.fromBufferAttribute(t,s-1),zd.fromBufferAttribute(t,s),i[s]=i[s-1],i[s]+=Nd.distanceTo(zd);e.setAttribute("lineDistance",new et(i,1))}else console.warn("THREE.Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}raycast(e,t){let i=this.geometry,s=this.matrixWorld,r=e.params.Line.threshold,o=i.drawRange;if(i.boundingSphere===null&&i.computeBoundingSphere(),qa.copy(i.boundingSphere),qa.applyMatrix4(s),qa.radius+=r,e.ray.intersectsSphere(qa)===!1)return;Od.copy(s).invert(),rh.copy(e.ray).applyMatrix4(Od);let a=r/((this.scale.x+this.scale.y+this.scale.z)/3),l=a*a,c=new x,h=new x,f=new x,u=new x,d=this.isLineSegments?2:1,g=i.index,p=i.attributes.position;if(g!==null){let m=Math.max(0,o.start),b=Math.min(g.count,o.start+o.count);for(let _=m,E=b-1;_<E;_+=d){let U=g.getX(_),L=g.getX(_+1);if(c.fromBufferAttribute(p,U),h.fromBufferAttribute(p,L),rh.distanceSqToSegment(c,h,u,f)>l)continue;u.applyMatrix4(this.matrixWorld);let D=e.ray.origin.distanceTo(u);D<e.near||D>e.far||t.push({distance:D,point:f.clone().applyMatrix4(this.matrixWorld),index:_,face:null,faceIndex:null,object:this})}}else{let m=Math.max(0,o.start),b=Math.min(p.count,o.start+o.count);for(let _=m,E=b-1;_<E;_+=d){if(c.fromBufferAttribute(p,_),h.fromBufferAttribute(p,_+1),rh.distanceSqToSegment(c,h,u,f)>l)continue;u.applyMatrix4(this.matrixWorld);let L=e.ray.origin.distanceTo(u);L<e.near||L>e.far||t.push({distance:L,point:f.clone().applyMatrix4(this.matrixWorld),index:_,face:null,faceIndex:null,object:this})}}}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}};var Hs=class extends Qn{constructor(e,t,i,s,r,o,a,l,c){super(e,t,i,s,r,o,a,l,c),this.isCanvasTexture=!0,this.needsUpdate=!0}},ti=class{constructor(){this.type="Curve",this.arcLengthDivisions=200}getPoint(){return console.warn("THREE.Curve: .getPoint() not implemented."),null}getPointAt(e,t){let i=this.getUtoTmapping(e);return this.getPoint(i,t)}getPoints(e=5){let t=[];for(let i=0;i<=e;i++)t.push(this.getPoint(i/e));return t}getSpacedPoints(e=5){let t=[];for(let i=0;i<=e;i++)t.push(this.getPointAt(i/e));return t}getLength(){let e=this.getLengths();return e[e.length-1]}getLengths(e=this.arcLengthDivisions){if(this.cacheArcLengths&&this.cacheArcLengths.length===e+1&&!this.needsUpdate)return this.cacheArcLengths;this.needsUpdate=!1;let t=[],i,s=this.getPoint(0),r=0;t.push(0);for(let o=1;o<=e;o++)i=this.getPoint(o/e),r+=i.distanceTo(s),t.push(r),s=i;return this.cacheArcLengths=t,t}updateArcLengths(){this.needsUpdate=!0,this.getLengths()}getUtoTmapping(e,t){let i=this.getLengths(),s=0,r=i.length,o;t?o=t:o=e*i[r-1];let a=0,l=r-1,c;for(;a<=l;)if(s=Math.floor(a+(l-a)/2),c=i[s]-o,c<0)a=s+1;else if(c>0)l=s-1;else{l=s;break}if(s=l,i[s]===o)return s/(r-1);let h=i[s],u=i[s+1]-h,d=(o-h)/u;return(s+d)/(r-1)}getTangent(e,t){let s=e-1e-4,r=e+1e-4;s<0&&(s=0),r>1&&(r=1);let o=this.getPoint(s),a=this.getPoint(r),l=t||(o.isVector2?new j:new x);return l.copy(a).sub(o).normalize(),l}getTangentAt(e,t){let i=this.getUtoTmapping(e);return this.getTangent(i,t)}computeFrenetFrames(e,t){let i=new x,s=[],r=[],o=[],a=new x,l=new Rt;for(let d=0;d<=e;d++){let g=d/e;s[d]=this.getTangentAt(g,new x)}r[0]=new x,o[0]=new x;let c=Number.MAX_VALUE,h=Math.abs(s[0].x),f=Math.abs(s[0].y),u=Math.abs(s[0].z);h<=c&&(c=h,i.set(1,0,0)),f<=c&&(c=f,i.set(0,1,0)),u<=c&&i.set(0,0,1),a.crossVectors(s[0],i).normalize(),r[0].crossVectors(s[0],a),o[0].crossVectors(s[0],r[0]);for(let d=1;d<=e;d++){if(r[d]=r[d-1].clone(),o[d]=o[d-1].clone(),a.crossVectors(s[d-1],s[d]),a.length()>Number.EPSILON){a.normalize();let g=Math.acos(Yt(s[d-1].dot(s[d]),-1,1));r[d].applyMatrix4(l.makeRotationAxis(a,g))}o[d].crossVectors(s[d],r[d])}if(t===!0){let d=Math.acos(Yt(r[0].dot(r[e]),-1,1));d/=e,s[0].dot(a.crossVectors(r[0],r[e]))>0&&(d=-d);for(let g=1;g<=e;g++)r[g].applyMatrix4(l.makeRotationAxis(s[g],d*g)),o[g].crossVectors(s[g],r[g])}return{tangents:s,normals:r,binormals:o}}clone(){return new this.constructor().copy(this)}copy(e){return this.arcLengthDivisions=e.arcLengthDivisions,this}toJSON(){let e={metadata:{version:4.6,type:"Curve",generator:"Curve.toJSON"}};return e.arcLengthDivisions=this.arcLengthDivisions,e.type=this.type,e}fromJSON(e){return this.arcLengthDivisions=e.arcLengthDivisions,this}},Fo=class extends ti{constructor(e=0,t=0,i=1,s=1,r=0,o=Math.PI*2,a=!1,l=0){super(),this.isEllipseCurve=!0,this.type="EllipseCurve",this.aX=e,this.aY=t,this.xRadius=i,this.yRadius=s,this.aStartAngle=r,this.aEndAngle=o,this.aClockwise=a,this.aRotation=l}getPoint(e,t){let i=t||new j,s=Math.PI*2,r=this.aEndAngle-this.aStartAngle,o=Math.abs(r)<Number.EPSILON;for(;r<0;)r+=s;for(;r>s;)r-=s;r<Number.EPSILON&&(o?r=0:r=s),this.aClockwise===!0&&!o&&(r===s?r=-s:r=r-s);let a=this.aStartAngle+e*r,l=this.aX+this.xRadius*Math.cos(a),c=this.aY+this.yRadius*Math.sin(a);if(this.aRotation!==0){let h=Math.cos(this.aRotation),f=Math.sin(this.aRotation),u=l-this.aX,d=c-this.aY;l=u*h-d*f+this.aX,c=u*f+d*h+this.aY}return i.set(l,c)}copy(e){return super.copy(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}toJSON(){let e=super.toJSON();return e.aX=this.aX,e.aY=this.aY,e.xRadius=this.xRadius,e.yRadius=this.yRadius,e.aStartAngle=this.aStartAngle,e.aEndAngle=this.aEndAngle,e.aClockwise=this.aClockwise,e.aRotation=this.aRotation,e}fromJSON(e){return super.fromJSON(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}},Nh=class extends Fo{constructor(e,t,i,s,r,o){super(e,t,i,i,s,r,o),this.isArcCurve=!0,this.type="ArcCurve"}};function uu(){let n=0,e=0,t=0,i=0;function s(r,o,a,l){n=r,e=a,t=-3*r+3*o-2*a-l,i=2*r-2*o+a+l}return{initCatmullRom:function(r,o,a,l,c){s(o,a,c*(a-r),c*(l-o))},initNonuniformCatmullRom:function(r,o,a,l,c,h,f){let u=(o-r)/c-(a-r)/(c+h)+(a-o)/h,d=(a-o)/h-(l-o)/(h+f)+(l-a)/f;u*=h,d*=h,s(o,a,u,d)},calc:function(r){let o=r*r,a=o*r;return n+e*r+t*o+i*a}}}var Ya=new x,oh=new uu,ah=new uu,lh=new uu,ms=class extends ti{constructor(e=[],t=!1,i="centripetal",s=.5){super(),this.isCatmullRomCurve3=!0,this.type="CatmullRomCurve3",this.points=e,this.closed=t,this.curveType=i,this.tension=s}getPoint(e,t=new x){let i=t,s=this.points,r=s.length,o=(r-(this.closed?0:1))*e,a=Math.floor(o),l=o-a;this.closed?a+=a>0?0:(Math.floor(Math.abs(a)/r)+1)*r:l===0&&a===r-1&&(a=r-2,l=1);let c,h;this.closed||a>0?c=s[(a-1)%r]:(Ya.subVectors(s[0],s[1]).add(s[0]),c=Ya);let f=s[a%r],u=s[(a+1)%r];if(this.closed||a+2<r?h=s[(a+2)%r]:(Ya.subVectors(s[r-1],s[r-2]).add(s[r-1]),h=Ya),this.curveType==="centripetal"||this.curveType==="chordal"){let d=this.curveType==="chordal"?.5:.25,g=Math.pow(c.distanceToSquared(f),d),y=Math.pow(f.distanceToSquared(u),d),p=Math.pow(u.distanceToSquared(h),d);y<1e-4&&(y=1),g<1e-4&&(g=y),p<1e-4&&(p=y),oh.initNonuniformCatmullRom(c.x,f.x,u.x,h.x,g,y,p),ah.initNonuniformCatmullRom(c.y,f.y,u.y,h.y,g,y,p),lh.initNonuniformCatmullRom(c.z,f.z,u.z,h.z,g,y,p)}else this.curveType==="catmullrom"&&(oh.initCatmullRom(c.x,f.x,u.x,h.x,this.tension),ah.initCatmullRom(c.y,f.y,u.y,h.y,this.tension),lh.initCatmullRom(c.z,f.z,u.z,h.z,this.tension));return i.set(oh.calc(l),ah.calc(l),lh.calc(l)),i}copy(e){super.copy(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(s.clone())}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,i=this.points.length;t<i;t++){let s=this.points[t];e.points.push(s.toArray())}return e.closed=this.closed,e.curveType=this.curveType,e.tension=this.tension,e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(new x().fromArray(s))}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}};function Fd(n,e,t,i,s){let r=(i-e)*.5,o=(s-t)*.5,a=n*n,l=n*a;return(2*t-2*i+r+o)*l+(-3*t+3*i-2*r-o)*a+r*n+t}function Zv(n,e){let t=1-n;return t*t*e}function Jv(n,e){return 2*(1-n)*n*e}function Kv(n,e){return n*n*e}function Po(n,e,t,i){return Zv(n,e)+Jv(n,t)+Kv(n,i)}function $v(n,e){let t=1-n;return t*t*t*e}function jv(n,e){let t=1-n;return 3*t*t*n*e}function Qv(n,e){return 3*(1-n)*n*n*e}function ex(n,e){return n*n*n*e}function Io(n,e,t,i,s){return $v(n,e)+jv(n,t)+Qv(n,i)+ex(n,s)}var yl=class extends ti{constructor(e=new j,t=new j,i=new j,s=new j){super(),this.isCubicBezierCurve=!0,this.type="CubicBezierCurve",this.v0=e,this.v1=t,this.v2=i,this.v3=s}getPoint(e,t=new j){let i=t,s=this.v0,r=this.v1,o=this.v2,a=this.v3;return i.set(Io(e,s.x,r.x,o.x,a.x),Io(e,s.y,r.y,o.y,a.y)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},zh=class extends ti{constructor(e=new x,t=new x,i=new x,s=new x){super(),this.isCubicBezierCurve3=!0,this.type="CubicBezierCurve3",this.v0=e,this.v1=t,this.v2=i,this.v3=s}getPoint(e,t=new x){let i=t,s=this.v0,r=this.v1,o=this.v2,a=this.v3;return i.set(Io(e,s.x,r.x,o.x,a.x),Io(e,s.y,r.y,o.y,a.y),Io(e,s.z,r.z,o.z,a.z)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},_l=class extends ti{constructor(e=new j,t=new j){super(),this.isLineCurve=!0,this.type="LineCurve",this.v1=e,this.v2=t}getPoint(e,t=new j){let i=t;return e===1?i.copy(this.v2):(i.copy(this.v2).sub(this.v1),i.multiplyScalar(e).add(this.v1)),i}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new j){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Oh=class extends ti{constructor(e=new x,t=new x){super(),this.isLineCurve3=!0,this.type="LineCurve3",this.v1=e,this.v2=t}getPoint(e,t=new x){let i=t;return e===1?i.copy(this.v2):(i.copy(this.v2).sub(this.v1),i.multiplyScalar(e).add(this.v1)),i}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new x){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},vl=class extends ti{constructor(e=new j,t=new j,i=new j){super(),this.isQuadraticBezierCurve=!0,this.type="QuadraticBezierCurve",this.v0=e,this.v1=t,this.v2=i}getPoint(e,t=new j){let i=t,s=this.v0,r=this.v1,o=this.v2;return i.set(Po(e,s.x,r.x,o.x),Po(e,s.y,r.y,o.y)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},xl=class extends ti{constructor(e=new x,t=new x,i=new x){super(),this.isQuadraticBezierCurve3=!0,this.type="QuadraticBezierCurve3",this.v0=e,this.v1=t,this.v2=i}getPoint(e,t=new x){let i=t,s=this.v0,r=this.v1,o=this.v2;return i.set(Po(e,s.x,r.x,o.x),Po(e,s.y,r.y,o.y),Po(e,s.z,r.z,o.z)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},bl=class extends ti{constructor(e=[]){super(),this.isSplineCurve=!0,this.type="SplineCurve",this.points=e}getPoint(e,t=new j){let i=t,s=this.points,r=(s.length-1)*e,o=Math.floor(r),a=r-o,l=s[o===0?o:o-1],c=s[o],h=s[o>s.length-2?s.length-1:o+1],f=s[o>s.length-3?s.length-1:o+2];return i.set(Fd(a,l.x,c.x,h.x,f.x),Fd(a,l.y,c.y,h.y,f.y)),i}copy(e){super.copy(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(s.clone())}return this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,i=this.points.length;t<i;t++){let s=this.points[t];e.points.push(s.toArray())}return e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(new j().fromArray(s))}return this}},Ml=Object.freeze({__proto__:null,ArcCurve:Nh,CatmullRomCurve3:ms,CubicBezierCurve:yl,CubicBezierCurve3:zh,EllipseCurve:Fo,LineCurve:_l,LineCurve3:Oh,QuadraticBezierCurve:vl,QuadraticBezierCurve3:xl,SplineCurve:bl}),Fh=class extends ti{constructor(){super(),this.type="CurvePath",this.curves=[],this.autoClose=!1}add(e){this.curves.push(e)}closePath(){let e=this.curves[0].getPoint(0),t=this.curves[this.curves.length-1].getPoint(1);if(!e.equals(t)){let i=e.isVector2===!0?"LineCurve":"LineCurve3";this.curves.push(new Ml[i](t,e))}return this}getPoint(e,t){let i=e*this.getLength(),s=this.getCurveLengths(),r=0;for(;r<s.length;){if(s[r]>=i){let o=s[r]-i,a=this.curves[r],l=a.getLength(),c=l===0?0:1-o/l;return a.getPointAt(c,t)}r++}return null}getLength(){let e=this.getCurveLengths();return e[e.length-1]}updateArcLengths(){this.needsUpdate=!0,this.cacheLengths=null,this.getCurveLengths()}getCurveLengths(){if(this.cacheLengths&&this.cacheLengths.length===this.curves.length)return this.cacheLengths;let e=[],t=0;for(let i=0,s=this.curves.length;i<s;i++)t+=this.curves[i].getLength(),e.push(t);return this.cacheLengths=e,e}getSpacedPoints(e=40){let t=[];for(let i=0;i<=e;i++)t.push(this.getPoint(i/e));return this.autoClose&&t.push(t[0]),t}getPoints(e=12){let t=[],i;for(let s=0,r=this.curves;s<r.length;s++){let o=r[s],a=o.isEllipseCurve?e*2:o.isLineCurve||o.isLineCurve3?1:o.isSplineCurve?e*o.points.length:e,l=o.getPoints(a);for(let c=0;c<l.length;c++){let h=l[c];i&&i.equals(h)||(t.push(h),i=h)}}return this.autoClose&&t.length>1&&!t[t.length-1].equals(t[0])&&t.push(t[0]),t}copy(e){super.copy(e),this.curves=[];for(let t=0,i=e.curves.length;t<i;t++){let s=e.curves[t];this.curves.push(s.clone())}return this.autoClose=e.autoClose,this}toJSON(){let e=super.toJSON();e.autoClose=this.autoClose,e.curves=[];for(let t=0,i=this.curves.length;t<i;t++){let s=this.curves[t];e.curves.push(s.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.autoClose=e.autoClose,this.curves=[];for(let t=0,i=e.curves.length;t<i;t++){let s=e.curves[t];this.curves.push(new Ml[s.type]().fromJSON(s))}return this}},gs=class extends Fh{constructor(e){super(),this.type="Path",this.currentPoint=new j,e&&this.setFromPoints(e)}setFromPoints(e){this.moveTo(e[0].x,e[0].y);for(let t=1,i=e.length;t<i;t++)this.lineTo(e[t].x,e[t].y);return this}moveTo(e,t){return this.currentPoint.set(e,t),this}lineTo(e,t){let i=new _l(this.currentPoint.clone(),new j(e,t));return this.curves.push(i),this.currentPoint.set(e,t),this}quadraticCurveTo(e,t,i,s){let r=new vl(this.currentPoint.clone(),new j(e,t),new j(i,s));return this.curves.push(r),this.currentPoint.set(i,s),this}bezierCurveTo(e,t,i,s,r,o){let a=new yl(this.currentPoint.clone(),new j(e,t),new j(i,s),new j(r,o));return this.curves.push(a),this.currentPoint.set(r,o),this}splineThru(e){let t=[this.currentPoint.clone()].concat(e),i=new bl(t);return this.curves.push(i),this.currentPoint.copy(e[e.length-1]),this}arc(e,t,i,s,r,o){let a=this.currentPoint.x,l=this.currentPoint.y;return this.absarc(e+a,t+l,i,s,r,o),this}absarc(e,t,i,s,r,o){return this.absellipse(e,t,i,i,s,r,o),this}ellipse(e,t,i,s,r,o,a,l){let c=this.currentPoint.x,h=this.currentPoint.y;return this.absellipse(e+c,t+h,i,s,r,o,a,l),this}absellipse(e,t,i,s,r,o,a,l){let c=new Fo(e,t,i,s,r,o,a,l);if(this.curves.length>0){let f=c.getPoint(0);f.equals(this.currentPoint)||this.lineTo(f.x,f.y)}this.curves.push(c);let h=c.getPoint(1);return this.currentPoint.copy(h),this}copy(e){return super.copy(e),this.currentPoint.copy(e.currentPoint),this}toJSON(){let e=super.toJSON();return e.currentPoint=this.currentPoint.toArray(),e}fromJSON(e){return super.fromJSON(e),this.currentPoint.fromArray(e.currentPoint),this}},ko=class n extends Ut{constructor(e=[new j(0,-.5),new j(.5,0),new j(0,.5)],t=12,i=0,s=Math.PI*2){super(),this.type="LatheGeometry",this.parameters={points:e,segments:t,phiStart:i,phiLength:s},t=Math.floor(t),s=Yt(s,0,Math.PI*2);let r=[],o=[],a=[],l=[],c=[],h=1/t,f=new x,u=new j,d=new x,g=new x,y=new x,p=0,m=0;for(let b=0;b<=e.length-1;b++)switch(b){case 0:p=e[b+1].x-e[b].x,m=e[b+1].y-e[b].y,d.x=m*1,d.y=-p,d.z=m*0,y.copy(d),d.normalize(),l.push(d.x,d.y,d.z);break;case e.length-1:l.push(y.x,y.y,y.z);break;default:p=e[b+1].x-e[b].x,m=e[b+1].y-e[b].y,d.x=m*1,d.y=-p,d.z=m*0,g.copy(d),d.x+=y.x,d.y+=y.y,d.z+=y.z,d.normalize(),l.push(d.x,d.y,d.z),y.copy(g)}for(let b=0;b<=t;b++){let _=i+b*h*s,E=Math.sin(_),U=Math.cos(_);for(let L=0;L<=e.length-1;L++){f.x=e[L].x*E,f.y=e[L].y,f.z=e[L].x*U,o.push(f.x,f.y,f.z),u.x=b/t,u.y=L/(e.length-1),a.push(u.x,u.y);let w=l[3*L+0]*E,D=l[3*L+1],M=l[3*L+0]*U;c.push(w,D,M)}}for(let b=0;b<t;b++)for(let _=0;_<e.length-1;_++){let E=_+b*e.length,U=E,L=E+e.length,w=E+e.length+1,D=E+1;r.push(U,L,D),r.push(w,D,L)}this.setIndex(r),this.setAttribute("position",new et(o,3)),this.setAttribute("uv",new et(a,2)),this.setAttribute("normal",new et(c,3))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.points,e.segments,e.phiStart,e.phiLength)}},Xi=class n extends ko{constructor(e=1,t=1,i=4,s=8){let r=new gs;r.absarc(0,-t/2,e,Math.PI*1.5,0),r.absarc(0,t/2,e,0,Math.PI*.5),super(r.getPoints(i),s),this.type="CapsuleGeometry",this.parameters={radius:e,length:t,capSegments:i,radialSegments:s}}static fromJSON(e){return new n(e.radius,e.length,e.capSegments,e.radialSegments)}},Ci=class n extends Ut{constructor(e=1,t=32,i=0,s=Math.PI*2){super(),this.type="CircleGeometry",this.parameters={radius:e,segments:t,thetaStart:i,thetaLength:s},t=Math.max(3,t);let r=[],o=[],a=[],l=[],c=new x,h=new j;o.push(0,0,0),a.push(0,0,1),l.push(.5,.5);for(let f=0,u=3;f<=t;f++,u+=3){let d=i+f/t*s;c.x=e*Math.cos(d),c.y=e*Math.sin(d),o.push(c.x,c.y,c.z),a.push(0,0,1),h.x=(o[u]/e+1)/2,h.y=(o[u+1]/e+1)/2,l.push(h.x,h.y)}for(let f=1;f<=t;f++)r.push(f,f+1,0);this.setIndex(r),this.setAttribute("position",new et(o,3)),this.setAttribute("normal",new et(a,3)),this.setAttribute("uv",new et(l,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.segments,e.thetaStart,e.thetaLength)}},ke=class n extends Ut{constructor(e=1,t=1,i=1,s=32,r=1,o=!1,a=0,l=Math.PI*2){super(),this.type="CylinderGeometry",this.parameters={radiusTop:e,radiusBottom:t,height:i,radialSegments:s,heightSegments:r,openEnded:o,thetaStart:a,thetaLength:l};let c=this;s=Math.floor(s),r=Math.floor(r);let h=[],f=[],u=[],d=[],g=0,y=[],p=i/2,m=0;b(),o===!1&&(e>0&&_(!0),t>0&&_(!1)),this.setIndex(h),this.setAttribute("position",new et(f,3)),this.setAttribute("normal",new et(u,3)),this.setAttribute("uv",new et(d,2));function b(){let E=new x,U=new x,L=0,w=(t-e)/i;for(let D=0;D<=r;D++){let M=[],v=D/r,I=v*(t-e)+e;for(let z=0;z<=s;z++){let W=z/s,R=W*l+a,B=Math.sin(R),H=Math.cos(R);U.x=I*B,U.y=-v*i+p,U.z=I*H,f.push(U.x,U.y,U.z),E.set(B,w,H).normalize(),u.push(E.x,E.y,E.z),d.push(W,1-v),M.push(g++)}y.push(M)}for(let D=0;D<s;D++)for(let M=0;M<r;M++){let v=y[M][D],I=y[M+1][D],z=y[M+1][D+1],W=y[M][D+1];h.push(v,I,W),h.push(I,z,W),L+=6}c.addGroup(m,L,0),m+=L}function _(E){let U=g,L=new j,w=new x,D=0,M=E===!0?e:t,v=E===!0?1:-1;for(let z=1;z<=s;z++)f.push(0,p*v,0),u.push(0,v,0),d.push(.5,.5),g++;let I=g;for(let z=0;z<=s;z++){let R=z/s*l+a,B=Math.cos(R),H=Math.sin(R);w.x=M*H,w.y=p*v,w.z=M*B,f.push(w.x,w.y,w.z),u.push(0,v,0),L.x=B*.5+.5,L.y=H*.5*v+.5,d.push(L.x,L.y),g++}for(let z=0;z<s;z++){let W=U+z,R=I+z;E===!0?h.push(R,R+1,W):h.push(R+1,R,W),D+=3}c.addGroup(m,D,E===!0?1:2),m+=D}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radiusTop,e.radiusBottom,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}},qi=class n extends ke{constructor(e=1,t=1,i=32,s=1,r=!1,o=0,a=Math.PI*2){super(0,e,t,i,s,r,o,a),this.type="ConeGeometry",this.parameters={radius:e,height:t,radialSegments:i,heightSegments:s,openEnded:r,thetaStart:o,thetaLength:a}}static fromJSON(e){return new n(e.radius,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}},kh=class n extends Ut{constructor(e=[],t=[],i=1,s=0){super(),this.type="PolyhedronGeometry",this.parameters={vertices:e,indices:t,radius:i,detail:s};let r=[],o=[];a(s),c(i),h(),this.setAttribute("position",new et(r,3)),this.setAttribute("normal",new et(r.slice(),3)),this.setAttribute("uv",new et(o,2)),s===0?this.computeVertexNormals():this.normalizeNormals();function a(b){let _=new x,E=new x,U=new x;for(let L=0;L<t.length;L+=3)d(t[L+0],_),d(t[L+1],E),d(t[L+2],U),l(_,E,U,b)}function l(b,_,E,U){let L=U+1,w=[];for(let D=0;D<=L;D++){w[D]=[];let M=b.clone().lerp(E,D/L),v=_.clone().lerp(E,D/L),I=L-D;for(let z=0;z<=I;z++)z===0&&D===L?w[D][z]=M:w[D][z]=M.clone().lerp(v,z/I)}for(let D=0;D<L;D++)for(let M=0;M<2*(L-D)-1;M++){let v=Math.floor(M/2);M%2===0?(u(w[D][v+1]),u(w[D+1][v]),u(w[D][v])):(u(w[D][v+1]),u(w[D+1][v+1]),u(w[D+1][v]))}}function c(b){let _=new x;for(let E=0;E<r.length;E+=3)_.x=r[E+0],_.y=r[E+1],_.z=r[E+2],_.normalize().multiplyScalar(b),r[E+0]=_.x,r[E+1]=_.y,r[E+2]=_.z}function h(){let b=new x;for(let _=0;_<r.length;_+=3){b.x=r[_+0],b.y=r[_+1],b.z=r[_+2];let E=p(b)/2/Math.PI+.5,U=m(b)/Math.PI+.5;o.push(E,1-U)}g(),f()}function f(){for(let b=0;b<o.length;b+=6){let _=o[b+0],E=o[b+2],U=o[b+4],L=Math.max(_,E,U),w=Math.min(_,E,U);L>.9&&w<.1&&(_<.2&&(o[b+0]+=1),E<.2&&(o[b+2]+=1),U<.2&&(o[b+4]+=1))}}function u(b){r.push(b.x,b.y,b.z)}function d(b,_){let E=b*3;_.x=e[E+0],_.y=e[E+1],_.z=e[E+2]}function g(){let b=new x,_=new x,E=new x,U=new x,L=new j,w=new j,D=new j;for(let M=0,v=0;M<r.length;M+=9,v+=6){b.set(r[M+0],r[M+1],r[M+2]),_.set(r[M+3],r[M+4],r[M+5]),E.set(r[M+6],r[M+7],r[M+8]),L.set(o[v+0],o[v+1]),w.set(o[v+2],o[v+3]),D.set(o[v+4],o[v+5]),U.copy(b).add(_).add(E).divideScalar(3);let I=p(U);y(L,v+0,b,I),y(w,v+2,_,I),y(D,v+4,E,I)}}function y(b,_,E,U){U<0&&b.x===1&&(o[_]=b.x-1),E.x===0&&E.z===0&&(o[_]=U/2/Math.PI+.5)}function p(b){return Math.atan2(b.z,-b.x)}function m(b){return Math.atan2(-b.y,Math.sqrt(b.x*b.x+b.z*b.z))}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.vertices,e.indices,e.radius,e.details)}};var In=class extends gs{constructor(e){super(e),this.uuid=Si(),this.type="Shape",this.holes=[]}getPointsHoles(e){let t=[];for(let i=0,s=this.holes.length;i<s;i++)t[i]=this.holes[i].getPoints(e);return t}extractPoints(e){return{shape:this.getPoints(e),holes:this.getPointsHoles(e)}}copy(e){super.copy(e),this.holes=[];for(let t=0,i=e.holes.length;t<i;t++){let s=e.holes[t];this.holes.push(s.clone())}return this}toJSON(){let e=super.toJSON();e.uuid=this.uuid,e.holes=[];for(let t=0,i=this.holes.length;t<i;t++){let s=this.holes[t];e.holes.push(s.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.uuid=e.uuid,this.holes=[];for(let t=0,i=e.holes.length;t<i;t++){let s=e.holes[t];this.holes.push(new gs().fromJSON(s))}return this}},tx={triangulate:function(n,e,t=2){let i=e&&e.length,s=i?e[0]*t:n.length,r=gp(n,0,s,t,!0),o=[];if(!r||r.next===r.prev)return o;let a,l,c,h,f,u,d;if(i&&(r=ox(n,e,r,t)),n.length>80*t){a=c=n[0],l=h=n[1];for(let g=t;g<s;g+=t)f=n[g],u=n[g+1],f<a&&(a=f),u<l&&(l=u),f>c&&(c=f),u>h&&(h=u);d=Math.max(c-a,h-l),d=d!==0?32767/d:0}return Bo(r,o,t,a,l,d,0),o}};function gp(n,e,t,i,s){let r,o;if(s===yx(n,e,t,i)>0)for(r=e;r<t;r+=i)o=kd(r,n[r],n[r+1],o);else for(r=t-i;r>=e;r-=i)o=kd(r,n[r],n[r+1],o);return o&&Ul(o,o.next)&&(Vo(o),o=o.next),o}function Vs(n,e){if(!n)return n;e||(e=n);let t=n,i;do if(i=!1,!t.steiner&&(Ul(t,t.next)||Ft(t.prev,t,t.next)===0)){if(Vo(t),t=e=t.prev,t===t.next)break;i=!0}else t=t.next;while(i||t!==e);return e}function Bo(n,e,t,i,s,r,o){if(!n)return;!o&&r&&ux(n,i,s,r);let a=n,l,c;for(;n.prev!==n.next;){if(l=n.prev,c=n.next,r?ix(n,i,s,r):nx(n)){e.push(l.i/t|0),e.push(n.i/t|0),e.push(c.i/t|0),Vo(n),n=c.next,a=c.next;continue}if(n=c,n===a){o?o===1?(n=sx(Vs(n),e,t),Bo(n,e,t,i,s,r,2)):o===2&&rx(n,e,t,i,s,r):Bo(Vs(n),e,t,i,s,r,1);break}}}function nx(n){let e=n.prev,t=n,i=n.next;if(Ft(e,t,i)>=0)return!1;let s=e.x,r=t.x,o=i.x,a=e.y,l=t.y,c=i.y,h=s<r?s<o?s:o:r<o?r:o,f=a<l?a<c?a:c:l<c?l:c,u=s>r?s>o?s:o:r>o?r:o,d=a>l?a>c?a:c:l>c?l:c,g=i.next;for(;g!==e;){if(g.x>=h&&g.x<=u&&g.y>=f&&g.y<=d&&Ir(s,a,r,l,o,c,g.x,g.y)&&Ft(g.prev,g,g.next)>=0)return!1;g=g.next}return!0}function ix(n,e,t,i){let s=n.prev,r=n,o=n.next;if(Ft(s,r,o)>=0)return!1;let a=s.x,l=r.x,c=o.x,h=s.y,f=r.y,u=o.y,d=a<l?a<c?a:c:l<c?l:c,g=h<f?h<u?h:u:f<u?f:u,y=a>l?a>c?a:c:l>c?l:c,p=h>f?h>u?h:u:f>u?f:u,m=Bh(d,g,e,t,i),b=Bh(y,p,e,t,i),_=n.prevZ,E=n.nextZ;for(;_&&_.z>=m&&E&&E.z<=b;){if(_.x>=d&&_.x<=y&&_.y>=g&&_.y<=p&&_!==s&&_!==o&&Ir(a,h,l,f,c,u,_.x,_.y)&&Ft(_.prev,_,_.next)>=0||(_=_.prevZ,E.x>=d&&E.x<=y&&E.y>=g&&E.y<=p&&E!==s&&E!==o&&Ir(a,h,l,f,c,u,E.x,E.y)&&Ft(E.prev,E,E.next)>=0))return!1;E=E.nextZ}for(;_&&_.z>=m;){if(_.x>=d&&_.x<=y&&_.y>=g&&_.y<=p&&_!==s&&_!==o&&Ir(a,h,l,f,c,u,_.x,_.y)&&Ft(_.prev,_,_.next)>=0)return!1;_=_.prevZ}for(;E&&E.z<=b;){if(E.x>=d&&E.x<=y&&E.y>=g&&E.y<=p&&E!==s&&E!==o&&Ir(a,h,l,f,c,u,E.x,E.y)&&Ft(E.prev,E,E.next)>=0)return!1;E=E.nextZ}return!0}function sx(n,e,t){let i=n;do{let s=i.prev,r=i.next.next;!Ul(s,r)&&yp(s,i,i.next,r)&&Ho(s,r)&&Ho(r,s)&&(e.push(s.i/t|0),e.push(i.i/t|0),e.push(r.i/t|0),Vo(i),Vo(i.next),i=n=r),i=i.next}while(i!==n);return Vs(i)}function rx(n,e,t,i,s,r){let o=n;do{let a=o.next.next;for(;a!==o.prev;){if(o.i!==a.i&&px(o,a)){let l=_p(o,a);o=Vs(o,o.next),l=Vs(l,l.next),Bo(o,e,t,i,s,r,0),Bo(l,e,t,i,s,r,0);return}a=a.next}o=o.next}while(o!==n)}function ox(n,e,t,i){let s=[],r,o,a,l,c;for(r=0,o=e.length;r<o;r++)a=e[r]*i,l=r<o-1?e[r+1]*i:n.length,c=gp(n,a,l,i,!1),c===c.next&&(c.steiner=!0),s.push(dx(c));for(s.sort(ax),r=0;r<s.length;r++)t=lx(s[r],t);return t}function ax(n,e){return n.x-e.x}function lx(n,e){let t=cx(n,e);if(!t)return e;let i=_p(t,n);return Vs(i,i.next),Vs(t,t.next)}function cx(n,e){let t=e,i=-1/0,s,r=n.x,o=n.y;do{if(o<=t.y&&o>=t.next.y&&t.next.y!==t.y){let u=t.x+(o-t.y)*(t.next.x-t.x)/(t.next.y-t.y);if(u<=r&&u>i&&(i=u,s=t.x<t.next.x?t:t.next,u===r))return s}t=t.next}while(t!==e);if(!s)return null;let a=s,l=s.x,c=s.y,h=1/0,f;t=s;do r>=t.x&&t.x>=l&&r!==t.x&&Ir(o<c?r:i,o,l,c,o<c?i:r,o,t.x,t.y)&&(f=Math.abs(o-t.y)/(r-t.x),Ho(t,n)&&(f<h||f===h&&(t.x>s.x||t.x===s.x&&hx(s,t)))&&(s=t,h=f)),t=t.next;while(t!==a);return s}function hx(n,e){return Ft(n.prev,n,e.prev)<0&&Ft(e.next,n,n.next)<0}function ux(n,e,t,i){let s=n;do s.z===0&&(s.z=Bh(s.x,s.y,e,t,i)),s.prevZ=s.prev,s.nextZ=s.next,s=s.next;while(s!==n);s.prevZ.nextZ=null,s.prevZ=null,fx(s)}function fx(n){let e,t,i,s,r,o,a,l,c=1;do{for(t=n,n=null,r=null,o=0;t;){for(o++,i=t,a=0,e=0;e<c&&(a++,i=i.nextZ,!!i);e++);for(l=c;a>0||l>0&&i;)a!==0&&(l===0||!i||t.z<=i.z)?(s=t,t=t.nextZ,a--):(s=i,i=i.nextZ,l--),r?r.nextZ=s:n=s,s.prevZ=r,r=s;t=i}r.nextZ=null,c*=2}while(o>1);return n}function Bh(n,e,t,i,s){return n=(n-t)*s|0,e=(e-i)*s|0,n=(n|n<<8)&16711935,n=(n|n<<4)&252645135,n=(n|n<<2)&858993459,n=(n|n<<1)&1431655765,e=(e|e<<8)&16711935,e=(e|e<<4)&252645135,e=(e|e<<2)&858993459,e=(e|e<<1)&1431655765,n|e<<1}function dx(n){let e=n,t=n;do(e.x<t.x||e.x===t.x&&e.y<t.y)&&(t=e),e=e.next;while(e!==n);return t}function Ir(n,e,t,i,s,r,o,a){return(s-o)*(e-a)>=(n-o)*(r-a)&&(n-o)*(i-a)>=(t-o)*(e-a)&&(t-o)*(r-a)>=(s-o)*(i-a)}function px(n,e){return n.next.i!==e.i&&n.prev.i!==e.i&&!mx(n,e)&&(Ho(n,e)&&Ho(e,n)&&gx(n,e)&&(Ft(n.prev,n,e.prev)||Ft(n,e.prev,e))||Ul(n,e)&&Ft(n.prev,n,n.next)>0&&Ft(e.prev,e,e.next)>0)}function Ft(n,e,t){return(e.y-n.y)*(t.x-e.x)-(e.x-n.x)*(t.y-e.y)}function Ul(n,e){return n.x===e.x&&n.y===e.y}function yp(n,e,t,i){let s=Ja(Ft(n,e,t)),r=Ja(Ft(n,e,i)),o=Ja(Ft(t,i,n)),a=Ja(Ft(t,i,e));return!!(s!==r&&o!==a||s===0&&Za(n,t,e)||r===0&&Za(n,i,e)||o===0&&Za(t,n,i)||a===0&&Za(t,e,i))}function Za(n,e,t){return e.x<=Math.max(n.x,t.x)&&e.x>=Math.min(n.x,t.x)&&e.y<=Math.max(n.y,t.y)&&e.y>=Math.min(n.y,t.y)}function Ja(n){return n>0?1:n<0?-1:0}function mx(n,e){let t=n;do{if(t.i!==n.i&&t.next.i!==n.i&&t.i!==e.i&&t.next.i!==e.i&&yp(t,t.next,n,e))return!0;t=t.next}while(t!==n);return!1}function Ho(n,e){return Ft(n.prev,n,n.next)<0?Ft(n,e,n.next)>=0&&Ft(n,n.prev,e)>=0:Ft(n,e,n.prev)<0||Ft(n,n.next,e)<0}function gx(n,e){let t=n,i=!1,s=(n.x+e.x)/2,r=(n.y+e.y)/2;do t.y>r!=t.next.y>r&&t.next.y!==t.y&&s<(t.next.x-t.x)*(r-t.y)/(t.next.y-t.y)+t.x&&(i=!i),t=t.next;while(t!==n);return i}function _p(n,e){let t=new Hh(n.i,n.x,n.y),i=new Hh(e.i,e.x,e.y),s=n.next,r=e.prev;return n.next=e,e.prev=n,t.next=s,s.prev=t,i.next=t,t.prev=i,r.next=i,i.prev=r,i}function kd(n,e,t,i){let s=new Hh(n,e,t);return i?(s.next=i.next,s.prev=i,i.next.prev=s,i.next=s):(s.prev=s,s.next=s),s}function Vo(n){n.next.prev=n.prev,n.prev.next=n.next,n.prevZ&&(n.prevZ.nextZ=n.nextZ),n.nextZ&&(n.nextZ.prevZ=n.prevZ)}function Hh(n,e,t){this.i=n,this.x=e,this.y=t,this.prev=null,this.next=null,this.z=0,this.prevZ=null,this.nextZ=null,this.steiner=!1}function yx(n,e,t,i){let s=0;for(let r=e,o=t-i;r<t;r+=i)s+=(n[o]-n[r])*(n[r+1]+n[o+1]),o=r;return s}var ps=class n{static area(e){let t=e.length,i=0;for(let s=t-1,r=0;r<t;s=r++)i+=e[s].x*e[r].y-e[r].x*e[s].y;return i*.5}static isClockWise(e){return n.area(e)<0}static triangulateShape(e,t){let i=[],s=[],r=[];Bd(e),Hd(i,e);let o=e.length;t.forEach(Bd);for(let l=0;l<t.length;l++)s.push(o),o+=t[l].length,Hd(i,t[l]);let a=tx.triangulate(i,s);for(let l=0;l<a.length;l+=3)r.push(a.slice(l,l+3));return r}};function Bd(n){let e=n.length;e>2&&n[e-1].equals(n[0])&&n.pop()}function Hd(n,e){for(let t=0;t<e.length;t++)n.push(e[t].x),n.push(e[t].y)}var Pi=class n extends Ut{constructor(e=new In([new j(.5,.5),new j(-.5,.5),new j(-.5,-.5),new j(.5,-.5)]),t={}){super(),this.type="ExtrudeGeometry",this.parameters={shapes:e,options:t},e=Array.isArray(e)?e:[e];let i=this,s=[],r=[];for(let a=0,l=e.length;a<l;a++){let c=e[a];o(c)}this.setAttribute("position",new et(s,3)),this.setAttribute("uv",new et(r,2)),this.computeVertexNormals();function o(a){let l=[],c=t.curveSegments!==void 0?t.curveSegments:12,h=t.steps!==void 0?t.steps:1,f=t.depth!==void 0?t.depth:1,u=t.bevelEnabled!==void 0?t.bevelEnabled:!0,d=t.bevelThickness!==void 0?t.bevelThickness:.2,g=t.bevelSize!==void 0?t.bevelSize:d-.1,y=t.bevelOffset!==void 0?t.bevelOffset:0,p=t.bevelSegments!==void 0?t.bevelSegments:3,m=t.extrudePath,b=t.UVGenerator!==void 0?t.UVGenerator:_x,_,E=!1,U,L,w,D;m&&(_=m.getSpacedPoints(h),E=!0,u=!1,U=m.computeFrenetFrames(h,!1),L=new x,w=new x,D=new x),u||(p=0,d=0,g=0,y=0);let M=a.extractPoints(c),v=M.shape,I=M.holes;if(!ps.isClockWise(v)){v=v.reverse();for(let F=0,_e=I.length;F<_e;F++){let te=I[F];ps.isClockWise(te)&&(I[F]=te.reverse())}}let W=ps.triangulateShape(v,I),R=v;for(let F=0,_e=I.length;F<_e;F++){let te=I[F];v=v.concat(te)}function B(F,_e,te){return _e||console.error("THREE.ExtrudeGeometry: vec does not exist"),F.clone().addScaledVector(_e,te)}let H=v.length,Y=W.length;function Q(F,_e,te){let de,ne,Ue,we=F.x-_e.x,C=F.y-_e.y,S=te.x-F.x,G=te.y-F.y,ue=we*we+C*C,le=we*G-C*S;if(Math.abs(le)>Number.EPSILON){let oe=Math.sqrt(ue),Ie=Math.sqrt(S*S+G*G),Te=_e.x-C/oe,Ce=_e.y+we/oe,Fe=te.x-G/Ie,$e=te.y+S/Ie,ce=((Fe-Te)*G-($e-Ce)*S)/(we*G-C*S);de=Te+we*ce-F.x,ne=Ce+C*ce-F.y;let at=de*de+ne*ne;if(at<=2)return new j(de,ne);Ue=Math.sqrt(at/2)}else{let oe=!1;we>Number.EPSILON?S>Number.EPSILON&&(oe=!0):we<-Number.EPSILON?S<-Number.EPSILON&&(oe=!0):Math.sign(C)===Math.sign(G)&&(oe=!0),oe?(de=-C,ne=we,Ue=Math.sqrt(ue)):(de=we,ne=C,Ue=Math.sqrt(ue/2))}return new j(de/Ue,ne/Ue)}let $=[];for(let F=0,_e=R.length,te=_e-1,de=F+1;F<_e;F++,te++,de++)te===_e&&(te=0),de===_e&&(de=0),$[F]=Q(R[F],R[te],R[de]);let re=[],ae,pe=$.concat();for(let F=0,_e=I.length;F<_e;F++){let te=I[F];ae=[];for(let de=0,ne=te.length,Ue=ne-1,we=de+1;de<ne;de++,Ue++,we++)Ue===ne&&(Ue=0),we===ne&&(we=0),ae[de]=Q(te[de],te[Ue],te[we]);re.push(ae),pe=pe.concat(ae)}for(let F=0;F<p;F++){let _e=F/p,te=d*Math.cos(_e*Math.PI/2),de=g*Math.sin(_e*Math.PI/2)+y;for(let ne=0,Ue=R.length;ne<Ue;ne++){let we=B(R[ne],$[ne],de);Ae(we.x,we.y,-te)}for(let ne=0,Ue=I.length;ne<Ue;ne++){let we=I[ne];ae=re[ne];for(let C=0,S=we.length;C<S;C++){let G=B(we[C],ae[C],de);Ae(G.x,G.y,-te)}}}let q=g+y;for(let F=0;F<H;F++){let _e=u?B(v[F],pe[F],q):v[F];E?(w.copy(U.normals[0]).multiplyScalar(_e.x),L.copy(U.binormals[0]).multiplyScalar(_e.y),D.copy(_[0]).add(w).add(L),Ae(D.x,D.y,D.z)):Ae(_e.x,_e.y,0)}for(let F=1;F<=h;F++)for(let _e=0;_e<H;_e++){let te=u?B(v[_e],pe[_e],q):v[_e];E?(w.copy(U.normals[F]).multiplyScalar(te.x),L.copy(U.binormals[F]).multiplyScalar(te.y),D.copy(_[F]).add(w).add(L),Ae(D.x,D.y,D.z)):Ae(te.x,te.y,f/h*F)}for(let F=p-1;F>=0;F--){let _e=F/p,te=d*Math.cos(_e*Math.PI/2),de=g*Math.sin(_e*Math.PI/2)+y;for(let ne=0,Ue=R.length;ne<Ue;ne++){let we=B(R[ne],$[ne],de);Ae(we.x,we.y,f+te)}for(let ne=0,Ue=I.length;ne<Ue;ne++){let we=I[ne];ae=re[ne];for(let C=0,S=we.length;C<S;C++){let G=B(we[C],ae[C],de);E?Ae(G.x,G.y+_[h-1].y,_[h-1].x+te):Ae(G.x,G.y,f+te)}}}ie(),Ee();function ie(){let F=s.length/3;if(u){let _e=0,te=H*_e;for(let de=0;de<Y;de++){let ne=W[de];Xe(ne[2]+te,ne[1]+te,ne[0]+te)}_e=h+p*2,te=H*_e;for(let de=0;de<Y;de++){let ne=W[de];Xe(ne[0]+te,ne[1]+te,ne[2]+te)}}else{for(let _e=0;_e<Y;_e++){let te=W[_e];Xe(te[2],te[1],te[0])}for(let _e=0;_e<Y;_e++){let te=W[_e];Xe(te[0]+H*h,te[1]+H*h,te[2]+H*h)}}i.addGroup(F,s.length/3-F,0)}function Ee(){let F=s.length/3,_e=0;Re(R,_e),_e+=R.length;for(let te=0,de=I.length;te<de;te++){let ne=I[te];Re(ne,_e),_e+=ne.length}i.addGroup(F,s.length/3-F,1)}function Re(F,_e){let te=F.length;for(;--te>=0;){let de=te,ne=te-1;ne<0&&(ne=F.length-1);for(let Ue=0,we=h+p*2;Ue<we;Ue++){let C=H*Ue,S=H*(Ue+1),G=_e+de+C,ue=_e+ne+C,le=_e+ne+S,oe=_e+de+S;Ye(G,ue,le,oe)}}}function Ae(F,_e,te){l.push(F),l.push(_e),l.push(te)}function Xe(F,_e,te){Le(F),Le(_e),Le(te);let de=s.length/3,ne=b.generateTopUV(i,s,de-3,de-2,de-1);Ze(ne[0]),Ze(ne[1]),Ze(ne[2])}function Ye(F,_e,te,de){Le(F),Le(_e),Le(de),Le(_e),Le(te),Le(de);let ne=s.length/3,Ue=b.generateSideWallUV(i,s,ne-6,ne-3,ne-2,ne-1);Ze(Ue[0]),Ze(Ue[1]),Ze(Ue[3]),Ze(Ue[1]),Ze(Ue[2]),Ze(Ue[3])}function Le(F){s.push(l[F*3+0]),s.push(l[F*3+1]),s.push(l[F*3+2])}function Ze(F){r.push(F.x),r.push(F.y)}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON(),t=this.parameters.shapes,i=this.parameters.options;return vx(t,i,e)}static fromJSON(e,t){let i=[];for(let r=0,o=e.shapes.length;r<o;r++){let a=t[e.shapes[r]];i.push(a)}let s=e.options.extrudePath;return s!==void 0&&(e.options.extrudePath=new Ml[s.type]().fromJSON(s)),new n(i,e.options)}},_x={generateTopUV:function(n,e,t,i,s){let r=e[t*3],o=e[t*3+1],a=e[i*3],l=e[i*3+1],c=e[s*3],h=e[s*3+1];return[new j(r,o),new j(a,l),new j(c,h)]},generateSideWallUV:function(n,e,t,i,s,r){let o=e[t*3],a=e[t*3+1],l=e[t*3+2],c=e[i*3],h=e[i*3+1],f=e[i*3+2],u=e[s*3],d=e[s*3+1],g=e[s*3+2],y=e[r*3],p=e[r*3+1],m=e[r*3+2];return Math.abs(a-h)<Math.abs(o-c)?[new j(o,1-l),new j(c,1-f),new j(u,1-g),new j(y,1-m)]:[new j(a,1-l),new j(h,1-f),new j(d,1-g),new j(p,1-m)]}};function vx(n,e,t){if(t.shapes=[],Array.isArray(n))for(let i=0,s=n.length;i<s;i++){let r=n[i];t.shapes.push(r.uuid)}else t.shapes.push(n.uuid);return t.options=Object.assign({},e),e.extrudePath!==void 0&&(t.options.extrudePath=e.extrudePath.toJSON()),t}var Go=class n extends kh{constructor(e=1,t=0){let i=[1,0,0,-1,0,0,0,1,0,0,-1,0,0,0,1,0,0,-1],s=[0,2,4,0,4,3,0,3,5,0,5,2,1,2,5,1,5,3,1,3,4,1,4,2];super(i,s,e,t),this.type="OctahedronGeometry",this.parameters={radius:e,detail:t}}static fromJSON(e){return new n(e.radius,e.detail)}},El=class n extends Ut{constructor(e=.5,t=1,i=32,s=1,r=0,o=Math.PI*2){super(),this.type="RingGeometry",this.parameters={innerRadius:e,outerRadius:t,thetaSegments:i,phiSegments:s,thetaStart:r,thetaLength:o},i=Math.max(3,i),s=Math.max(1,s);let a=[],l=[],c=[],h=[],f=e,u=(t-e)/s,d=new x,g=new j;for(let y=0;y<=s;y++){for(let p=0;p<=i;p++){let m=r+p/i*o;d.x=f*Math.cos(m),d.y=f*Math.sin(m),l.push(d.x,d.y,d.z),c.push(0,0,1),g.x=(d.x/t+1)/2,g.y=(d.y/t+1)/2,h.push(g.x,g.y)}f+=u}for(let y=0;y<s;y++){let p=y*(i+1);for(let m=0;m<i;m++){let b=m+p,_=b,E=b+i+1,U=b+i+2,L=b+1;a.push(_,E,L),a.push(E,U,L)}}this.setIndex(a),this.setAttribute("position",new et(l,3)),this.setAttribute("normal",new et(c,3)),this.setAttribute("uv",new et(h,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.innerRadius,e.outerRadius,e.thetaSegments,e.phiSegments,e.thetaStart,e.thetaLength)}},Wo=class n extends Ut{constructor(e=new In([new j(0,.5),new j(-.5,-.5),new j(.5,-.5)]),t=12){super(),this.type="ShapeGeometry",this.parameters={shapes:e,curveSegments:t};let i=[],s=[],r=[],o=[],a=0,l=0;if(Array.isArray(e)===!1)c(e);else for(let h=0;h<e.length;h++)c(e[h]),this.addGroup(a,l,h),a+=l,l=0;this.setIndex(i),this.setAttribute("position",new et(s,3)),this.setAttribute("normal",new et(r,3)),this.setAttribute("uv",new et(o,2));function c(h){let f=s.length/3,u=h.extractPoints(t),d=u.shape,g=u.holes;ps.isClockWise(d)===!1&&(d=d.reverse());for(let p=0,m=g.length;p<m;p++){let b=g[p];ps.isClockWise(b)===!0&&(g[p]=b.reverse())}let y=ps.triangulateShape(d,g);for(let p=0,m=g.length;p<m;p++){let b=g[p];d=d.concat(b)}for(let p=0,m=d.length;p<m;p++){let b=d[p];s.push(b.x,b.y,0),r.push(0,0,1),o.push(b.x,b.y)}for(let p=0,m=y.length;p<m;p++){let b=y[p],_=b[0]+f,E=b[1]+f,U=b[2]+f;i.push(_,E,U),l+=3}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON(),t=this.parameters.shapes;return xx(t,e)}static fromJSON(e,t){let i=[];for(let s=0,r=e.shapes.length;s<r;s++){let o=t[e.shapes[s]];i.push(o)}return new n(i,e.curveSegments)}};function xx(n,e){if(e.shapes=[],Array.isArray(n))for(let t=0,i=n.length;t<i;t++){let s=n[t];e.shapes.push(s.uuid)}else e.shapes.push(n.uuid);return e}var je=class n extends Ut{constructor(e=1,t=32,i=16,s=0,r=Math.PI*2,o=0,a=Math.PI){super(),this.type="SphereGeometry",this.parameters={radius:e,widthSegments:t,heightSegments:i,phiStart:s,phiLength:r,thetaStart:o,thetaLength:a},t=Math.max(3,Math.floor(t)),i=Math.max(2,Math.floor(i));let l=Math.min(o+a,Math.PI),c=0,h=[],f=new x,u=new x,d=[],g=[],y=[],p=[];for(let m=0;m<=i;m++){let b=[],_=m/i,E=0;m===0&&o===0?E=.5/t:m===i&&l===Math.PI&&(E=-.5/t);for(let U=0;U<=t;U++){let L=U/t;f.x=-e*Math.cos(s+L*r)*Math.sin(o+_*a),f.y=e*Math.cos(o+_*a),f.z=e*Math.sin(s+L*r)*Math.sin(o+_*a),g.push(f.x,f.y,f.z),u.copy(f).normalize(),y.push(u.x,u.y,u.z),p.push(L+E,1-_),b.push(c++)}h.push(b)}for(let m=0;m<i;m++)for(let b=0;b<t;b++){let _=h[m][b+1],E=h[m][b],U=h[m+1][b],L=h[m+1][b+1];(m!==0||o>0)&&d.push(_,E,L),(m!==i-1||l<Math.PI)&&d.push(E,U,L)}this.setIndex(d),this.setAttribute("position",new et(g,3)),this.setAttribute("normal",new et(y,3)),this.setAttribute("uv",new et(p,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.widthSegments,e.heightSegments,e.phiStart,e.phiLength,e.thetaStart,e.thetaLength)}};var Kt=class n extends Ut{constructor(e=1,t=.4,i=12,s=48,r=Math.PI*2){super(),this.type="TorusGeometry",this.parameters={radius:e,tube:t,radialSegments:i,tubularSegments:s,arc:r},i=Math.floor(i),s=Math.floor(s);let o=[],a=[],l=[],c=[],h=new x,f=new x,u=new x;for(let d=0;d<=i;d++)for(let g=0;g<=s;g++){let y=g/s*r,p=d/i*Math.PI*2;f.x=(e+t*Math.cos(p))*Math.cos(y),f.y=(e+t*Math.cos(p))*Math.sin(y),f.z=t*Math.sin(p),a.push(f.x,f.y,f.z),h.x=e*Math.cos(y),h.y=e*Math.sin(y),u.subVectors(f,h).normalize(),l.push(u.x,u.y,u.z),c.push(g/s),c.push(d/i)}for(let d=1;d<=i;d++)for(let g=1;g<=s;g++){let y=(s+1)*d+g-1,p=(s+1)*(d-1)+g-1,m=(s+1)*(d-1)+g,b=(s+1)*d+g;o.push(y,p,b),o.push(p,m,b)}this.setIndex(o),this.setAttribute("position",new et(a,3)),this.setAttribute("normal",new et(l,3)),this.setAttribute("uv",new et(c,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.tube,e.radialSegments,e.tubularSegments,e.arc)}};var Gr=class n extends Ut{constructor(e=new xl(new x(-1,-1,0),new x(-1,1,0),new x(1,1,0)),t=64,i=1,s=8,r=!1){super(),this.type="TubeGeometry",this.parameters={path:e,tubularSegments:t,radius:i,radialSegments:s,closed:r};let o=e.computeFrenetFrames(t,r);this.tangents=o.tangents,this.normals=o.normals,this.binormals=o.binormals;let a=new x,l=new x,c=new j,h=new x,f=[],u=[],d=[],g=[];y(),this.setIndex(g),this.setAttribute("position",new et(f,3)),this.setAttribute("normal",new et(u,3)),this.setAttribute("uv",new et(d,2));function y(){for(let _=0;_<t;_++)p(_);p(r===!1?t:0),b(),m()}function p(_){h=e.getPointAt(_/t,h);let E=o.normals[_],U=o.binormals[_];for(let L=0;L<=s;L++){let w=L/s*Math.PI*2,D=Math.sin(w),M=-Math.cos(w);l.x=M*E.x+D*U.x,l.y=M*E.y+D*U.y,l.z=M*E.z+D*U.z,l.normalize(),u.push(l.x,l.y,l.z),a.x=h.x+i*l.x,a.y=h.y+i*l.y,a.z=h.z+i*l.z,f.push(a.x,a.y,a.z)}}function m(){for(let _=1;_<=t;_++)for(let E=1;E<=s;E++){let U=(s+1)*(_-1)+(E-1),L=(s+1)*_+(E-1),w=(s+1)*_+E,D=(s+1)*(_-1)+E;g.push(U,L,D),g.push(L,w,D)}}function b(){for(let _=0;_<=t;_++)for(let E=0;E<=s;E++)c.x=_/t,c.y=E/s,d.push(c.x,c.y)}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON();return e.path=this.parameters.path.toJSON(),e}static fromJSON(e){return new n(new Ml[e.path.type]().fromJSON(e.path),e.tubularSegments,e.radius,e.radialSegments,e.closed)}};var Sl=class extends Ri{constructor(e){super(),this.isShadowMaterial=!0,this.type="ShadowMaterial",this.color=new ge(0),this.transparent=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.fog=e.fog,this}},Tl=class extends Jt{constructor(e){super(e),this.isRawShaderMaterial=!0,this.type="RawShaderMaterial"}},ni=class extends Ri{constructor(e){super(),this.isMeshStandardMaterial=!0,this.defines={STANDARD:""},this.type="MeshStandardMaterial",this.color=new ge(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new ge(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=sp,this.normalScale=new j(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.defines={STANDARD:""},this.color.copy(e.color),this.roughness=e.roughness,this.metalness=e.metalness,this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.emissive.copy(e.emissive),this.emissiveMap=e.emissiveMap,this.emissiveIntensity=e.emissiveIntensity,this.bumpMap=e.bumpMap,this.bumpScale=e.bumpScale,this.normalMap=e.normalMap,this.normalMapType=e.normalMapType,this.normalScale.copy(e.normalScale),this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.roughnessMap=e.roughnessMap,this.metalnessMap=e.metalnessMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapIntensity=e.envMapIntensity,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.flatShading=e.flatShading,this.fog=e.fog,this}},Be=class extends ni{constructor(e){super(),this.isMeshPhysicalMaterial=!0,this.defines={STANDARD:"",PHYSICAL:""},this.type="MeshPhysicalMaterial",this.anisotropyRotation=0,this.anisotropyMap=null,this.clearcoatMap=null,this.clearcoatRoughness=0,this.clearcoatRoughnessMap=null,this.clearcoatNormalScale=new j(1,1),this.clearcoatNormalMap=null,this.ior=1.5,Object.defineProperty(this,"reflectivity",{get:function(){return Yt(2.5*(this.ior-1)/(this.ior+1),0,1)},set:function(t){this.ior=(1+.4*t)/(1-.4*t)}}),this.iridescenceMap=null,this.iridescenceIOR=1.3,this.iridescenceThicknessRange=[100,400],this.iridescenceThicknessMap=null,this.sheenColor=new ge(0),this.sheenColorMap=null,this.sheenRoughness=1,this.sheenRoughnessMap=null,this.transmissionMap=null,this.thickness=0,this.thicknessMap=null,this.attenuationDistance=1/0,this.attenuationColor=new ge(1,1,1),this.specularIntensity=1,this.specularIntensityMap=null,this.specularColor=new ge(1,1,1),this.specularColorMap=null,this._anisotropy=0,this._clearcoat=0,this._iridescence=0,this._sheen=0,this._transmission=0,this.setValues(e)}get anisotropy(){return this._anisotropy}set anisotropy(e){this._anisotropy>0!=e>0&&this.version++,this._anisotropy=e}get clearcoat(){return this._clearcoat}set clearcoat(e){this._clearcoat>0!=e>0&&this.version++,this._clearcoat=e}get iridescence(){return this._iridescence}set iridescence(e){this._iridescence>0!=e>0&&this.version++,this._iridescence=e}get sheen(){return this._sheen}set sheen(e){this._sheen>0!=e>0&&this.version++,this._sheen=e}get transmission(){return this._transmission}set transmission(e){this._transmission>0!=e>0&&this.version++,this._transmission=e}copy(e){return super.copy(e),this.defines={STANDARD:"",PHYSICAL:""},this.anisotropy=e.anisotropy,this.anisotropyRotation=e.anisotropyRotation,this.anisotropyMap=e.anisotropyMap,this.clearcoat=e.clearcoat,this.clearcoatMap=e.clearcoatMap,this.clearcoatRoughness=e.clearcoatRoughness,this.clearcoatRoughnessMap=e.clearcoatRoughnessMap,this.clearcoatNormalMap=e.clearcoatNormalMap,this.clearcoatNormalScale.copy(e.clearcoatNormalScale),this.ior=e.ior,this.iridescence=e.iridescence,this.iridescenceMap=e.iridescenceMap,this.iridescenceIOR=e.iridescenceIOR,this.iridescenceThicknessRange=[...e.iridescenceThicknessRange],this.iridescenceThicknessMap=e.iridescenceThicknessMap,this.sheen=e.sheen,this.sheenColor.copy(e.sheenColor),this.sheenColorMap=e.sheenColorMap,this.sheenRoughness=e.sheenRoughness,this.sheenRoughnessMap=e.sheenRoughnessMap,this.transmission=e.transmission,this.transmissionMap=e.transmissionMap,this.thickness=e.thickness,this.thicknessMap=e.thicknessMap,this.attenuationDistance=e.attenuationDistance,this.attenuationColor.copy(e.attenuationColor),this.specularIntensity=e.specularIntensity,this.specularIntensityMap=e.specularIntensityMap,this.specularColor.copy(e.specularColor),this.specularColorMap=e.specularColorMap,this}};function Ka(n,e,t){return!n||!t&&n.constructor===e?n:typeof e.BYTES_PER_ELEMENT=="number"?new e(n):Array.prototype.slice.call(n)}function bx(n){return ArrayBuffer.isView(n)&&!(n instanceof DataView)}var Wr=class{constructor(e,t,i,s){this.parameterPositions=e,this._cachedIndex=0,this.resultBuffer=s!==void 0?s:new t.constructor(i),this.sampleValues=t,this.valueSize=i,this.settings=null,this.DefaultSettings_={}}evaluate(e){let t=this.parameterPositions,i=this._cachedIndex,s=t[i],r=t[i-1];n:{e:{let o;t:{i:if(!(e<s)){for(let a=i+2;;){if(s===void 0){if(e<r)break i;return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}if(i===a)break;if(r=s,s=t[++i],e<s)break e}o=t.length;break t}if(!(e>=r)){let a=t[1];e<a&&(i=2,r=a);for(let l=i-2;;){if(r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(i===l)break;if(s=r,r=t[--i-1],e>=r)break e}o=i,i=0;break t}break n}for(;i<o;){let a=i+o>>>1;e<t[a]?o=a:i=a+1}if(s=t[i],r=t[i-1],r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(s===void 0)return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}this._cachedIndex=i,this.intervalChanged_(i,r,s)}return this.interpolate_(i,r,e,s)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(e){let t=this.resultBuffer,i=this.sampleValues,s=this.valueSize,r=e*s;for(let o=0;o!==s;++o)t[o]=i[r+o];return t}interpolate_(){throw new Error("call to abstract method")}intervalChanged_(){}},Vh=class extends Wr{constructor(e,t,i,s){super(e,t,i,s),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:Wf,endingEnd:Wf}}intervalChanged_(e,t,i){let s=this.parameterPositions,r=e-2,o=e+1,a=s[r],l=s[o];if(a===void 0)switch(this.getSettings_().endingStart){case Xf:r=e,a=2*t-i;break;case qf:r=s.length-2,a=t+s[r]-s[r+1];break;default:r=e,a=i}if(l===void 0)switch(this.getSettings_().endingEnd){case Xf:o=e,l=2*i-t;break;case qf:o=1,l=i+s[1]-s[0];break;default:o=e-1,l=t}let c=(i-t)*.5,h=this.valueSize;this._weightPrev=c/(t-a),this._weightNext=c/(l-i),this._offsetPrev=r*h,this._offsetNext=o*h}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,c=l-a,h=this._offsetPrev,f=this._offsetNext,u=this._weightPrev,d=this._weightNext,g=(i-t)/(s-t),y=g*g,p=y*g,m=-u*p+2*u*y-u*g,b=(1+u)*p+(-1.5-2*u)*y+(-.5+u)*g+1,_=(-1-d)*p+(1.5+d)*y+.5*g,E=d*p-d*y;for(let U=0;U!==a;++U)r[U]=m*o[h+U]+b*o[c+U]+_*o[l+U]+E*o[f+U];return r}},Gh=class extends Wr{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,c=l-a,h=(i-t)/(s-t),f=1-h;for(let u=0;u!==a;++u)r[u]=o[c+u]*f+o[l+u]*h;return r}},Wh=class extends Wr{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e){return this.copySampleValue_(e-1)}},fi=class{constructor(e,t,i,s){if(e===void 0)throw new Error("THREE.KeyframeTrack: track name is undefined");if(t===void 0||t.length===0)throw new Error("THREE.KeyframeTrack: no keyframes in track named "+e);this.name=e,this.times=Ka(t,this.TimeBufferType),this.values=Ka(i,this.ValueBufferType),this.setInterpolation(s||this.DefaultInterpolation)}static toJSON(e){let t=e.constructor,i;if(t.toJSON!==this.toJSON)i=t.toJSON(e);else{i={name:e.name,times:Ka(e.times,Array),values:Ka(e.values,Array)};let s=e.getInterpolation();s!==e.DefaultInterpolation&&(i.interpolation=s)}return i.type=e.ValueTypeName,i}InterpolantFactoryMethodDiscrete(e){return new Wh(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodLinear(e){return new Gh(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodSmooth(e){return new Vh(this.times,this.values,this.getValueSize(),e)}setInterpolation(e){let t;switch(e){case ja:t=this.InterpolantFactoryMethodDiscrete;break;case Qa:t=this.InterpolantFactoryMethodLinear;break;case Nc:t=this.InterpolantFactoryMethodSmooth;break}if(t===void 0){let i="unsupported interpolation for "+this.ValueTypeName+" keyframe track named "+this.name;if(this.createInterpolant===void 0)if(e!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw new Error(i);return console.warn("THREE.KeyframeTrack:",i),this}return this.createInterpolant=t,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return ja;case this.InterpolantFactoryMethodLinear:return Qa;case this.InterpolantFactoryMethodSmooth:return Nc}}getValueSize(){return this.values.length/this.times.length}shift(e){if(e!==0){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]+=e}return this}scale(e){if(e!==1){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]*=e}return this}trim(e,t){let i=this.times,s=i.length,r=0,o=s-1;for(;r!==s&&i[r]<e;)++r;for(;o!==-1&&i[o]>t;)--o;if(++o,r!==0||o!==s){r>=o&&(o=Math.max(o,1),r=o-1);let a=this.getValueSize();this.times=i.slice(r,o),this.values=this.values.slice(r*a,o*a)}return this}validate(){let e=!0,t=this.getValueSize();t-Math.floor(t)!==0&&(console.error("THREE.KeyframeTrack: Invalid value size in track.",this),e=!1);let i=this.times,s=this.values,r=i.length;r===0&&(console.error("THREE.KeyframeTrack: Track is empty.",this),e=!1);let o=null;for(let a=0;a!==r;a++){let l=i[a];if(typeof l=="number"&&isNaN(l)){console.error("THREE.KeyframeTrack: Time is not a valid number.",this,a,l),e=!1;break}if(o!==null&&o>l){console.error("THREE.KeyframeTrack: Out of order keys.",this,a,l,o),e=!1;break}o=l}if(s!==void 0&&bx(s))for(let a=0,l=s.length;a!==l;++a){let c=s[a];if(isNaN(c)){console.error("THREE.KeyframeTrack: Value is not a valid number.",this,a,c),e=!1;break}}return e}optimize(){let e=this.times.slice(),t=this.values.slice(),i=this.getValueSize(),s=this.getInterpolation()===Nc,r=e.length-1,o=1;for(let a=1;a<r;++a){let l=!1,c=e[a],h=e[a+1];if(c!==h&&(a!==1||c!==e[0]))if(s)l=!0;else{let f=a*i,u=f-i,d=f+i;for(let g=0;g!==i;++g){let y=t[f+g];if(y!==t[u+g]||y!==t[d+g]){l=!0;break}}}if(l){if(a!==o){e[o]=e[a];let f=a*i,u=o*i;for(let d=0;d!==i;++d)t[u+d]=t[f+d]}++o}}if(r>0){e[o]=e[r];for(let a=r*i,l=o*i,c=0;c!==i;++c)t[l+c]=t[a+c];++o}return o!==e.length?(this.times=e.slice(0,o),this.values=t.slice(0,o*i)):(this.times=e,this.values=t),this}clone(){let e=this.times.slice(),t=this.values.slice(),i=this.constructor,s=new i(this.name,e,t);return s.createInterpolant=this.createInterpolant,s}};fi.prototype.TimeBufferType=Float32Array;fi.prototype.ValueBufferType=Float32Array;fi.prototype.DefaultInterpolation=Qa;var Gs=class extends fi{};Gs.prototype.ValueTypeName="bool";Gs.prototype.ValueBufferType=Array;Gs.prototype.DefaultInterpolation=ja;Gs.prototype.InterpolantFactoryMethodLinear=void 0;Gs.prototype.InterpolantFactoryMethodSmooth=void 0;var Xh=class extends fi{};Xh.prototype.ValueTypeName="color";var qh=class extends fi{};qh.prototype.ValueTypeName="number";var Yh=class extends Wr{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=(i-t)/(s-t),c=e*a;for(let h=c+a;c!==h;c+=4)un.slerpFlat(r,0,o,c-a,o,c,l);return r}},Xo=class extends fi{InterpolantFactoryMethodLinear(e){return new Yh(this.times,this.values,this.getValueSize(),e)}};Xo.prototype.ValueTypeName="quaternion";Xo.prototype.DefaultInterpolation=Qa;Xo.prototype.InterpolantFactoryMethodSmooth=void 0;var Ws=class extends fi{};Ws.prototype.ValueTypeName="string";Ws.prototype.ValueBufferType=Array;Ws.prototype.DefaultInterpolation=ja;Ws.prototype.InterpolantFactoryMethodLinear=void 0;Ws.prototype.InterpolantFactoryMethodSmooth=void 0;var Zh=class extends fi{};Zh.prototype.ValueTypeName="vector";var Jh=class{constructor(e,t,i){let s=this,r=!1,o=0,a=0,l,c=[];this.onStart=void 0,this.onLoad=e,this.onProgress=t,this.onError=i,this.itemStart=function(h){a++,r===!1&&s.onStart!==void 0&&s.onStart(h,o,a),r=!0},this.itemEnd=function(h){o++,s.onProgress!==void 0&&s.onProgress(h,o,a),o===a&&(r=!1,s.onLoad!==void 0&&s.onLoad())},this.itemError=function(h){s.onError!==void 0&&s.onError(h)},this.resolveURL=function(h){return l?l(h):h},this.setURLModifier=function(h){return l=h,this},this.addHandler=function(h,f){return c.push(h,f),this},this.removeHandler=function(h){let f=c.indexOf(h);return f!==-1&&c.splice(f,2),this},this.getHandler=function(h){for(let f=0,u=c.length;f<u;f+=2){let d=c[f],g=c[f+1];if(d.global&&(d.lastIndex=0),d.test(h))return g}return null}}},Mx=new Jh,Kh=class{constructor(e){this.manager=e!==void 0?e:Mx,this.crossOrigin="anonymous",this.withCredentials=!1,this.path="",this.resourcePath="",this.requestHeader={}}load(){}loadAsync(e,t){let i=this;return new Promise(function(s,r){i.load(e,s,t,r)})}parse(){}setCrossOrigin(e){return this.crossOrigin=e,this}setWithCredentials(e){return this.withCredentials=e,this}setPath(e){return this.path=e,this}setResourcePath(e){return this.resourcePath=e,this}setRequestHeader(e){return this.requestHeader=e,this}};Kh.DEFAULT_MATERIAL_NAME="__DEFAULT";var qo=class extends fn{constructor(e,t=1){super(),this.isLight=!0,this.type="Light",this.color=new ge(e),this.intensity=t}dispose(){}copy(e,t){return super.copy(e,t),this.color.copy(e.color),this.intensity=e.intensity,this}toJSON(e){let t=super.toJSON(e);return t.object.color=this.color.getHex(),t.object.intensity=this.intensity,this.groundColor!==void 0&&(t.object.groundColor=this.groundColor.getHex()),this.distance!==void 0&&(t.object.distance=this.distance),this.angle!==void 0&&(t.object.angle=this.angle),this.decay!==void 0&&(t.object.decay=this.decay),this.penumbra!==void 0&&(t.object.penumbra=this.penumbra),this.shadow!==void 0&&(t.object.shadow=this.shadow.toJSON()),t}},wl=class extends qo{constructor(e,t,i){super(e,i),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy(fn.DEFAULT_UP),this.updateMatrix(),this.groundColor=new ge(t)}copy(e,t){return super.copy(e,t),this.groundColor.copy(e.groundColor),this}},ch=new Rt,Vd=new x,Gd=new x,Al=class{constructor(e){this.camera=e,this.bias=0,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new j(512,512),this.map=null,this.mapPass=null,this.matrix=new Rt,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new zo,this._frameExtents=new j(1,1),this._viewportCount=1,this._viewports=[new zt(0,0,1,1)]}getViewportCount(){return this._viewportCount}getFrustum(){return this._frustum}updateMatrices(e){let t=this.camera,i=this.matrix;Vd.setFromMatrixPosition(e.matrixWorld),t.position.copy(Vd),Gd.setFromMatrixPosition(e.target.matrixWorld),t.lookAt(Gd),t.updateMatrixWorld(),ch.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),this._frustum.setFromProjectionMatrix(ch),i.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),i.multiply(ch)}getViewport(e){return this._viewports[e]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(e){return this.camera=e.camera.clone(),this.bias=e.bias,this.radius=e.radius,this.mapSize.copy(e.mapSize),this}clone(){return new this.constructor().copy(this)}toJSON(){let e={};return this.bias!==0&&(e.bias=this.bias),this.normalBias!==0&&(e.normalBias=this.normalBias),this.radius!==1&&(e.radius=this.radius),(this.mapSize.x!==512||this.mapSize.y!==512)&&(e.mapSize=this.mapSize.toArray()),e.camera=this.camera.toJSON(!1).object,delete e.camera.matrix,e}};var Wd=new Rt,To=new x,hh=new x,$h=class extends Al{constructor(){super(new xn(90,1,.5,500)),this.isPointLightShadow=!0,this._frameExtents=new j(4,2),this._viewportCount=6,this._viewports=[new zt(2,1,1,1),new zt(0,1,1,1),new zt(3,1,1,1),new zt(1,1,1,1),new zt(3,0,1,1),new zt(1,0,1,1)],this._cubeDirections=[new x(1,0,0),new x(-1,0,0),new x(0,0,1),new x(0,0,-1),new x(0,1,0),new x(0,-1,0)],this._cubeUps=[new x(0,1,0),new x(0,1,0),new x(0,1,0),new x(0,1,0),new x(0,0,1),new x(0,0,-1)]}updateMatrices(e,t=0){let i=this.camera,s=this.matrix,r=e.distance||i.far;r!==i.far&&(i.far=r,i.updateProjectionMatrix()),To.setFromMatrixPosition(e.matrixWorld),i.position.copy(To),hh.copy(i.position),hh.add(this._cubeDirections[t]),i.up.copy(this._cubeUps[t]),i.lookAt(hh),i.updateMatrixWorld(),s.makeTranslation(-To.x,-To.y,-To.z),Wd.multiplyMatrices(i.projectionMatrix,i.matrixWorldInverse),this._frustum.setFromProjectionMatrix(Wd)}},Xs=class extends qo{constructor(e,t,i=0,s=2){super(e,t),this.isPointLight=!0,this.type="PointLight",this.distance=i,this.decay=s,this.shadow=new $h}get power(){return this.intensity*4*Math.PI}set power(e){this.intensity=e/(4*Math.PI)}dispose(){this.shadow.dispose()}copy(e,t){return super.copy(e,t),this.distance=e.distance,this.decay=e.decay,this.shadow=e.shadow.clone(),this}},jh=class extends Al{constructor(){super(new kr(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}},Xr=class extends qo{constructor(e,t){super(e,t),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy(fn.DEFAULT_UP),this.updateMatrix(),this.target=new fn,this.shadow=new jh}dispose(){this.shadow.dispose()}copy(e){return super.copy(e),this.target=e.target.clone(),this.shadow=e.shadow.clone(),this}};var Rl=class{constructor(e=!0){this.autoStart=e,this.startTime=0,this.oldTime=0,this.elapsedTime=0,this.running=!1}start(){this.startTime=Xd(),this.oldTime=this.startTime,this.elapsedTime=0,this.running=!0}stop(){this.getElapsedTime(),this.running=!1,this.autoStart=!1}getElapsedTime(){return this.getDelta(),this.elapsedTime}getDelta(){let e=0;if(this.autoStart&&!this.running)return this.start(),0;if(this.running){let t=Xd();e=(t-this.oldTime)/1e3,this.oldTime=t,this.elapsedTime+=e}return e}};function Xd(){return(typeof performance>"u"?Date:performance).now()}var fu="\\[\\]\\.:\\/",Ex=new RegExp("["+fu+"]","g"),du="[^"+fu+"]",Sx="[^"+fu.replace("\\.","")+"]",Tx=/((?:WC+[\/:])*)/.source.replace("WC",du),wx=/(WCOD+)?/.source.replace("WCOD",Sx),Ax=/(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC",du),Rx=/\.(WC+)(?:\[(.+)\])?/.source.replace("WC",du),Cx=new RegExp("^"+Tx+wx+Ax+Rx+"$"),Px=["material","materials","bones","map"],Qh=class{constructor(e,t,i){let s=i||Nt.parseTrackName(t);this._targetGroup=e,this._bindings=e.subscribe_(t,s)}getValue(e,t){this.bind();let i=this._targetGroup.nCachedObjects_,s=this._bindings[i];s!==void 0&&s.getValue(e,t)}setValue(e,t){let i=this._bindings;for(let s=this._targetGroup.nCachedObjects_,r=i.length;s!==r;++s)i[s].setValue(e,t)}bind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].bind()}unbind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].unbind()}},Nt=class n{constructor(e,t,i){this.path=t,this.parsedPath=i||n.parseTrackName(t),this.node=n.findNode(e,this.parsedPath.nodeName),this.rootNode=e,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(e,t,i){return e&&e.isAnimationObjectGroup?new n.Composite(e,t,i):new n(e,t,i)}static sanitizeNodeName(e){return e.replace(/\s/g,"_").replace(Ex,"")}static parseTrackName(e){let t=Cx.exec(e);if(t===null)throw new Error("PropertyBinding: Cannot parse trackName: "+e);let i={nodeName:t[2],objectName:t[3],objectIndex:t[4],propertyName:t[5],propertyIndex:t[6]},s=i.nodeName&&i.nodeName.lastIndexOf(".");if(s!==void 0&&s!==-1){let r=i.nodeName.substring(s+1);Px.indexOf(r)!==-1&&(i.nodeName=i.nodeName.substring(0,s),i.objectName=r)}if(i.propertyName===null||i.propertyName.length===0)throw new Error("PropertyBinding: can not parse propertyName from trackName: "+e);return i}static findNode(e,t){if(t===void 0||t===""||t==="."||t===-1||t===e.name||t===e.uuid)return e;if(e.skeleton){let i=e.skeleton.getBoneByName(t);if(i!==void 0)return i}if(e.children){let i=function(r){for(let o=0;o<r.length;o++){let a=r[o];if(a.name===t||a.uuid===t)return a;let l=i(a.children);if(l)return l}return null},s=i(e.children);if(s)return s}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(e,t){e[t]=this.targetObject[this.propertyName]}_getValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)e[t++]=i[s]}_getValue_arrayElement(e,t){e[t]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(e,t){this.resolvedProperty.toArray(e,t)}_setValue_direct(e,t){this.targetObject[this.propertyName]=e[t]}_setValue_direct_setNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++]}_setValue_array_setNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(e,t){this.resolvedProperty[this.propertyIndex]=e[t]}_setValue_arrayElement_setNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(e,t){this.resolvedProperty.fromArray(e,t)}_setValue_fromArray_setNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(e,t){this.bind(),this.getValue(e,t)}_setValue_unbound(e,t){this.bind(),this.setValue(e,t)}bind(){let e=this.node,t=this.parsedPath,i=t.objectName,s=t.propertyName,r=t.propertyIndex;if(e||(e=n.findNode(this.rootNode,t.nodeName),this.node=e),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!e){console.warn("THREE.PropertyBinding: No target node found for track: "+this.path+".");return}if(i){let c=t.objectIndex;switch(i){case"materials":if(!e.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.materials){console.error("THREE.PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.",this);return}e=e.material.materials;break;case"bones":if(!e.skeleton){console.error("THREE.PropertyBinding: Can not bind to bones as node does not have a skeleton.",this);return}e=e.skeleton.bones;for(let h=0;h<e.length;h++)if(e[h].name===c){c=h;break}break;case"map":if("map"in e){e=e.map;break}if(!e.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.map){console.error("THREE.PropertyBinding: Can not bind to material.map as node.material does not have a map.",this);return}e=e.material.map;break;default:if(e[i]===void 0){console.error("THREE.PropertyBinding: Can not bind to objectName of node undefined.",this);return}e=e[i]}if(c!==void 0){if(e[c]===void 0){console.error("THREE.PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.",this,e);return}e=e[c]}}let o=e[s];if(o===void 0){let c=t.nodeName;console.error("THREE.PropertyBinding: Trying to update property for track: "+c+"."+s+" but it wasn't found.",e);return}let a=this.Versioning.None;this.targetObject=e,e.needsUpdate!==void 0?a=this.Versioning.NeedsUpdate:e.matrixWorldNeedsUpdate!==void 0&&(a=this.Versioning.MatrixWorldNeedsUpdate);let l=this.BindingType.Direct;if(r!==void 0){if(s==="morphTargetInfluences"){if(!e.geometry){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.",this);return}if(!e.geometry.morphAttributes){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.",this);return}e.morphTargetDictionary[r]!==void 0&&(r=e.morphTargetDictionary[r])}l=this.BindingType.ArrayElement,this.resolvedProperty=o,this.propertyIndex=r}else o.fromArray!==void 0&&o.toArray!==void 0?(l=this.BindingType.HasFromToArray,this.resolvedProperty=o):Array.isArray(o)?(l=this.BindingType.EntireArray,this.resolvedProperty=o):this.propertyName=s;this.getValue=this.GetterByBindingType[l],this.setValue=this.SetterByBindingTypeAndVersioning[l][a]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};Nt.Composite=Qh;Nt.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3};Nt.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2};Nt.prototype.GetterByBindingType=[Nt.prototype._getValue_direct,Nt.prototype._getValue_array,Nt.prototype._getValue_arrayElement,Nt.prototype._getValue_toArray];Nt.prototype.SetterByBindingTypeAndVersioning=[[Nt.prototype._setValue_direct,Nt.prototype._setValue_direct_setNeedsUpdate,Nt.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[Nt.prototype._setValue_array,Nt.prototype._setValue_array_setNeedsUpdate,Nt.prototype._setValue_array_setMatrixWorldNeedsUpdate],[Nt.prototype._setValue_arrayElement,Nt.prototype._setValue_arrayElement_setNeedsUpdate,Nt.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[Nt.prototype._setValue_fromArray,Nt.prototype._setValue_fromArray_setNeedsUpdate,Nt.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var Wb=new Float32Array(1);var Cl=class{constructor(e,t,i=0,s=1/0){this.ray=new Fs(e,t),this.near=i,this.far=s,this.camera=null,this.layers=new No,this.params={Mesh:{},Line:{threshold:1},LOD:{},Points:{threshold:1},Sprite:{}}}set(e,t){this.ray.set(e,t)}setFromCamera(e,t){t.isPerspectiveCamera?(this.ray.origin.setFromMatrixPosition(t.matrixWorld),this.ray.direction.set(e.x,e.y,.5).unproject(t).sub(this.ray.origin).normalize(),this.camera=t):t.isOrthographicCamera?(this.ray.origin.set(e.x,e.y,(t.near+t.far)/(t.near-t.far)).unproject(t),this.ray.direction.set(0,0,-1).transformDirection(t.matrixWorld),this.camera=t):console.error("THREE.Raycaster: Unsupported camera type: "+t.type)}intersectObject(e,t=!0,i=[]){return eu(e,this,i,t),i.sort(qd),i}intersectObjects(e,t=!0,i=[]){for(let s=0,r=e.length;s<r;s++)eu(e[s],this,i,t);return i.sort(qd),i}};function qd(n,e){return n.distance-e.distance}function eu(n,e,t,i){if(n.layers.test(e.layers)&&n.raycast(e,t),i===!0){let s=n.children;for(let r=0,o=s.length;r<o;r++)eu(s[r],e,t,!0)}}var di=class{constructor(e=1,t=0,i=0){return this.radius=e,this.phi=t,this.theta=i,this}set(e,t,i){return this.radius=e,this.phi=t,this.theta=i,this}copy(e){return this.radius=e.radius,this.phi=e.phi,this.theta=e.theta,this}makeSafe(){return this.phi=Math.max(1e-6,Math.min(Math.PI-1e-6,this.phi)),this}setFromVector3(e){return this.setFromCartesianCoords(e.x,e.y,e.z)}setFromCartesianCoords(e,t,i){return this.radius=Math.sqrt(e*e+t*t+i*i),this.radius===0?(this.theta=0,this.phi=0):(this.theta=Math.atan2(e,i),this.phi=Math.acos(Yt(t/this.radius,-1,1))),this}clone(){return new this.constructor().copy(this)}};typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:tu}}));typeof window<"u"&&(window.__THREE__?console.warn("WARNING: Multiple instances of Three.js being imported."):window.__THREE__=tu);var vp={type:"change"},pu={type:"start"},xp={type:"end"},Nl=new Fs,bp=new Hn,Lx=Math.cos(70*Ll.DEG2RAD),zl=class extends Ai{constructor(e,t){super(),this.object=e,this.domElement=t,this.domElement.style.touchAction="none",this.enabled=!0,this.target=new x,this.cursor=new x,this.minDistance=0,this.maxDistance=1/0,this.minZoom=0,this.maxZoom=1/0,this.minTargetRadius=0,this.maxTargetRadius=1/0,this.minPolarAngle=0,this.maxPolarAngle=Math.PI,this.minAzimuthAngle=-1/0,this.maxAzimuthAngle=1/0,this.enableDamping=!1,this.dampingFactor=.05,this.enableZoom=!0,this.zoomSpeed=1,this.enableRotate=!0,this.rotateSpeed=1,this.enablePan=!0,this.panSpeed=1,this.screenSpacePanning=!0,this.keyPanSpeed=7,this.zoomToCursor=!1,this.autoRotate=!1,this.autoRotateSpeed=2,this.keys={LEFT:"ArrowLeft",UP:"ArrowUp",RIGHT:"ArrowRight",BOTTOM:"ArrowDown"},this.mouseButtons={LEFT:qs.ROTATE,MIDDLE:qs.DOLLY,RIGHT:qs.PAN},this.touches={ONE:Ys.ROTATE,TWO:Ys.DOLLY_PAN},this.target0=this.target.clone(),this.position0=this.object.position.clone(),this.zoom0=this.object.zoom,this._domElementKeyEvents=null,this.getPolarAngle=function(){return a.phi},this.getAzimuthalAngle=function(){return a.theta},this.getDistance=function(){return this.object.position.distanceTo(this.target)},this.listenToKeyEvents=function(N){N.addEventListener("keydown",oe),this._domElementKeyEvents=N},this.stopListenToKeyEvents=function(){this._domElementKeyEvents.removeEventListener("keydown",oe),this._domElementKeyEvents=null},this.saveState=function(){i.target0.copy(i.target),i.position0.copy(i.object.position),i.zoom0=i.object.zoom},this.reset=function(){i.target.copy(i.target0),i.object.position.copy(i.position0),i.object.zoom=i.zoom0,i.object.updateProjectionMatrix(),i.dispatchEvent(vp),i.update(),r=s.NONE},this.update=function(){let N=new x,he=new un().setFromUnitVectors(e.up,new x(0,1,0)),Me=he.clone().invert(),me=new x,Ne=new un,lt=new x,pt=2*Math.PI;return function(be=null){let k=i.object.position;N.copy(k).sub(i.target),N.applyQuaternion(he),a.setFromVector3(N),i.autoRotate&&r===s.NONE&&I(M(be)),i.enableDamping?(a.theta+=l.theta*i.dampingFactor,a.phi+=l.phi*i.dampingFactor):(a.theta+=l.theta,a.phi+=l.phi);let ve=i.minAzimuthAngle,xe=i.maxAzimuthAngle;isFinite(ve)&&isFinite(xe)&&(ve<-Math.PI?ve+=pt:ve>Math.PI&&(ve-=pt),xe<-Math.PI?xe+=pt:xe>Math.PI&&(xe-=pt),ve<=xe?a.theta=Math.max(ve,Math.min(xe,a.theta)):a.theta=a.theta>(ve+xe)/2?Math.max(ve,a.theta):Math.min(xe,a.theta)),a.phi=Math.max(i.minPolarAngle,Math.min(i.maxPolarAngle,a.phi)),a.makeSafe(),i.enableDamping===!0?i.target.addScaledVector(h,i.dampingFactor):i.target.add(h),i.target.sub(i.cursor),i.target.clampLength(i.minTargetRadius,i.maxTargetRadius),i.target.add(i.cursor),i.zoomToCursor&&L||i.object.isOrthographicCamera?a.radius=$(a.radius):a.radius=$(a.radius*c),N.setFromSpherical(a),N.applyQuaternion(Me),k.copy(i.target).add(N),i.object.lookAt(i.target),i.enableDamping===!0?(l.theta*=1-i.dampingFactor,l.phi*=1-i.dampingFactor,h.multiplyScalar(1-i.dampingFactor)):(l.set(0,0,0),h.set(0,0,0));let Ge=!1;if(i.zoomToCursor&&L){let ze=null;if(i.object.isPerspectiveCamera){let yt=N.length();ze=$(yt*c);let xt=yt-ze;i.object.position.addScaledVector(E,xt),i.object.updateMatrixWorld()}else if(i.object.isOrthographicCamera){let yt=new x(U.x,U.y,0);yt.unproject(i.object),i.object.zoom=Math.max(i.minZoom,Math.min(i.maxZoom,i.object.zoom/c)),i.object.updateProjectionMatrix(),Ge=!0;let xt=new x(U.x,U.y,0);xt.unproject(i.object),i.object.position.sub(xt).add(yt),i.object.updateMatrixWorld(),ze=N.length()}else console.warn("WARNING: OrbitControls.js encountered an unknown camera type - zoom to cursor disabled."),i.zoomToCursor=!1;ze!==null&&(this.screenSpacePanning?i.target.set(0,0,-1).transformDirection(i.object.matrix).multiplyScalar(ze).add(i.object.position):(Nl.origin.copy(i.object.position),Nl.direction.set(0,0,-1).transformDirection(i.object.matrix),Math.abs(i.object.up.dot(Nl.direction))<Lx?e.lookAt(i.target):(bp.setFromNormalAndCoplanarPoint(i.object.up,i.target),Nl.intersectPlane(bp,i.target))))}else i.object.isOrthographicCamera&&(i.object.zoom=Math.max(i.minZoom,Math.min(i.maxZoom,i.object.zoom/c)),i.object.updateProjectionMatrix(),Ge=!0);return c=1,L=!1,Ge||me.distanceToSquared(i.object.position)>o||8*(1-Ne.dot(i.object.quaternion))>o||lt.distanceToSquared(i.target)>0?(i.dispatchEvent(vp),me.copy(i.object.position),Ne.copy(i.object.quaternion),lt.copy(i.target),!0):!1}}(),this.dispose=function(){i.domElement.removeEventListener("contextmenu",Ce),i.domElement.removeEventListener("pointerdown",we),i.domElement.removeEventListener("pointercancel",S),i.domElement.removeEventListener("wheel",le),i.domElement.removeEventListener("pointermove",C),i.domElement.removeEventListener("pointerup",S),i._domElementKeyEvents!==null&&(i._domElementKeyEvents.removeEventListener("keydown",oe),i._domElementKeyEvents=null)};let i=this,s={NONE:-1,ROTATE:0,DOLLY:1,PAN:2,TOUCH_ROTATE:3,TOUCH_PAN:4,TOUCH_DOLLY_PAN:5,TOUCH_DOLLY_ROTATE:6},r=s.NONE,o=1e-6,a=new di,l=new di,c=1,h=new x,f=new j,u=new j,d=new j,g=new j,y=new j,p=new j,m=new j,b=new j,_=new j,E=new x,U=new j,L=!1,w=[],D={};function M(N){return N!==null?2*Math.PI/60*i.autoRotateSpeed*N:2*Math.PI/60/60*i.autoRotateSpeed}function v(N){let he=Math.abs(N)/(100*(window.devicePixelRatio|0));return Math.pow(.95,i.zoomSpeed*he)}function I(N){l.theta-=N}function z(N){l.phi-=N}let W=function(){let N=new x;return function(Me,me){N.setFromMatrixColumn(me,0),N.multiplyScalar(-Me),h.add(N)}}(),R=function(){let N=new x;return function(Me,me){i.screenSpacePanning===!0?N.setFromMatrixColumn(me,1):(N.setFromMatrixColumn(me,0),N.crossVectors(i.object.up,N)),N.multiplyScalar(Me),h.add(N)}}(),B=function(){let N=new x;return function(Me,me){let Ne=i.domElement;if(i.object.isPerspectiveCamera){let lt=i.object.position;N.copy(lt).sub(i.target);let pt=N.length();pt*=Math.tan(i.object.fov/2*Math.PI/180),W(2*Me*pt/Ne.clientHeight,i.object.matrix),R(2*me*pt/Ne.clientHeight,i.object.matrix)}else i.object.isOrthographicCamera?(W(Me*(i.object.right-i.object.left)/i.object.zoom/Ne.clientWidth,i.object.matrix),R(me*(i.object.top-i.object.bottom)/i.object.zoom/Ne.clientHeight,i.object.matrix)):(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - pan disabled."),i.enablePan=!1)}}();function H(N){i.object.isPerspectiveCamera||i.object.isOrthographicCamera?c/=N:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),i.enableZoom=!1)}function Y(N){i.object.isPerspectiveCamera||i.object.isOrthographicCamera?c*=N:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),i.enableZoom=!1)}function Q(N,he){if(!i.zoomToCursor)return;L=!0;let Me=i.domElement.getBoundingClientRect(),me=N-Me.left,Ne=he-Me.top,lt=Me.width,pt=Me.height;U.x=me/lt*2-1,U.y=-(Ne/pt)*2+1,E.set(U.x,U.y,1).unproject(i.object).sub(i.object.position).normalize()}function $(N){return Math.max(i.minDistance,Math.min(i.maxDistance,N))}function re(N){f.set(N.clientX,N.clientY)}function ae(N){Q(N.clientX,N.clientX),m.set(N.clientX,N.clientY)}function pe(N){g.set(N.clientX,N.clientY)}function q(N){u.set(N.clientX,N.clientY),d.subVectors(u,f).multiplyScalar(i.rotateSpeed);let he=i.domElement;I(2*Math.PI*d.x/he.clientHeight),z(2*Math.PI*d.y/he.clientHeight),f.copy(u),i.update()}function ie(N){b.set(N.clientX,N.clientY),_.subVectors(b,m),_.y>0?H(v(_.y)):_.y<0&&Y(v(_.y)),m.copy(b),i.update()}function Ee(N){y.set(N.clientX,N.clientY),p.subVectors(y,g).multiplyScalar(i.panSpeed),B(p.x,p.y),g.copy(y),i.update()}function Re(N){Q(N.clientX,N.clientY),N.deltaY<0?Y(v(N.deltaY)):N.deltaY>0&&H(v(N.deltaY)),i.update()}function Ae(N){let he=!1;switch(N.code){case i.keys.UP:N.ctrlKey||N.metaKey||N.shiftKey?z(2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):B(0,i.keyPanSpeed),he=!0;break;case i.keys.BOTTOM:N.ctrlKey||N.metaKey||N.shiftKey?z(-2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):B(0,-i.keyPanSpeed),he=!0;break;case i.keys.LEFT:N.ctrlKey||N.metaKey||N.shiftKey?I(2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):B(i.keyPanSpeed,0),he=!0;break;case i.keys.RIGHT:N.ctrlKey||N.metaKey||N.shiftKey?I(-2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):B(-i.keyPanSpeed,0),he=!0;break}he&&(N.preventDefault(),i.update())}function Xe(N){if(w.length===1)f.set(N.pageX,N.pageY);else{let he=at(N),Me=.5*(N.pageX+he.x),me=.5*(N.pageY+he.y);f.set(Me,me)}}function Ye(N){if(w.length===1)g.set(N.pageX,N.pageY);else{let he=at(N),Me=.5*(N.pageX+he.x),me=.5*(N.pageY+he.y);g.set(Me,me)}}function Le(N){let he=at(N),Me=N.pageX-he.x,me=N.pageY-he.y,Ne=Math.sqrt(Me*Me+me*me);m.set(0,Ne)}function Ze(N){i.enableZoom&&Le(N),i.enablePan&&Ye(N)}function F(N){i.enableZoom&&Le(N),i.enableRotate&&Xe(N)}function _e(N){if(w.length==1)u.set(N.pageX,N.pageY);else{let Me=at(N),me=.5*(N.pageX+Me.x),Ne=.5*(N.pageY+Me.y);u.set(me,Ne)}d.subVectors(u,f).multiplyScalar(i.rotateSpeed);let he=i.domElement;I(2*Math.PI*d.x/he.clientHeight),z(2*Math.PI*d.y/he.clientHeight),f.copy(u)}function te(N){if(w.length===1)y.set(N.pageX,N.pageY);else{let he=at(N),Me=.5*(N.pageX+he.x),me=.5*(N.pageY+he.y);y.set(Me,me)}p.subVectors(y,g).multiplyScalar(i.panSpeed),B(p.x,p.y),g.copy(y)}function de(N){let he=at(N),Me=N.pageX-he.x,me=N.pageY-he.y,Ne=Math.sqrt(Me*Me+me*me);b.set(0,Ne),_.set(0,Math.pow(b.y/m.y,i.zoomSpeed)),H(_.y),m.copy(b);let lt=(N.pageX+he.x)*.5,pt=(N.pageY+he.y)*.5;Q(lt,pt)}function ne(N){i.enableZoom&&de(N),i.enablePan&&te(N)}function Ue(N){i.enableZoom&&de(N),i.enableRotate&&_e(N)}function we(N){i.enabled!==!1&&(w.length===0&&(i.domElement.setPointerCapture(N.pointerId),i.domElement.addEventListener("pointermove",C),i.domElement.addEventListener("pointerup",S)),Fe(N),N.pointerType==="touch"?Ie(N):G(N))}function C(N){i.enabled!==!1&&(N.pointerType==="touch"?Te(N):ue(N))}function S(N){$e(N),w.length===0&&(i.domElement.releasePointerCapture(N.pointerId),i.domElement.removeEventListener("pointermove",C),i.domElement.removeEventListener("pointerup",S)),i.dispatchEvent(xp),r=s.NONE}function G(N){let he;switch(N.button){case 0:he=i.mouseButtons.LEFT;break;case 1:he=i.mouseButtons.MIDDLE;break;case 2:he=i.mouseButtons.RIGHT;break;default:he=-1}switch(he){case qs.DOLLY:if(i.enableZoom===!1)return;ae(N),r=s.DOLLY;break;case qs.ROTATE:if(N.ctrlKey||N.metaKey||N.shiftKey){if(i.enablePan===!1)return;pe(N),r=s.PAN}else{if(i.enableRotate===!1)return;re(N),r=s.ROTATE}break;case qs.PAN:if(N.ctrlKey||N.metaKey||N.shiftKey){if(i.enableRotate===!1)return;re(N),r=s.ROTATE}else{if(i.enablePan===!1)return;pe(N),r=s.PAN}break;default:r=s.NONE}r!==s.NONE&&i.dispatchEvent(pu)}function ue(N){switch(r){case s.ROTATE:if(i.enableRotate===!1)return;q(N);break;case s.DOLLY:if(i.enableZoom===!1)return;ie(N);break;case s.PAN:if(i.enablePan===!1)return;Ee(N);break}}function le(N){i.enabled===!1||i.enableZoom===!1||r!==s.NONE||(N.preventDefault(),i.dispatchEvent(pu),Re(N),i.dispatchEvent(xp))}function oe(N){i.enabled===!1||i.enablePan===!1||Ae(N)}function Ie(N){switch(ce(N),w.length){case 1:switch(i.touches.ONE){case Ys.ROTATE:if(i.enableRotate===!1)return;Xe(N),r=s.TOUCH_ROTATE;break;case Ys.PAN:if(i.enablePan===!1)return;Ye(N),r=s.TOUCH_PAN;break;default:r=s.NONE}break;case 2:switch(i.touches.TWO){case Ys.DOLLY_PAN:if(i.enableZoom===!1&&i.enablePan===!1)return;Ze(N),r=s.TOUCH_DOLLY_PAN;break;case Ys.DOLLY_ROTATE:if(i.enableZoom===!1&&i.enableRotate===!1)return;F(N),r=s.TOUCH_DOLLY_ROTATE;break;default:r=s.NONE}break;default:r=s.NONE}r!==s.NONE&&i.dispatchEvent(pu)}function Te(N){switch(ce(N),r){case s.TOUCH_ROTATE:if(i.enableRotate===!1)return;_e(N),i.update();break;case s.TOUCH_PAN:if(i.enablePan===!1)return;te(N),i.update();break;case s.TOUCH_DOLLY_PAN:if(i.enableZoom===!1&&i.enablePan===!1)return;ne(N),i.update();break;case s.TOUCH_DOLLY_ROTATE:if(i.enableZoom===!1&&i.enableRotate===!1)return;Ue(N),i.update();break;default:r=s.NONE}}function Ce(N){i.enabled!==!1&&N.preventDefault()}function Fe(N){w.push(N.pointerId)}function $e(N){delete D[N.pointerId];for(let he=0;he<w.length;he++)if(w[he]==N.pointerId){w.splice(he,1);return}}function ce(N){let he=D[N.pointerId];he===void 0&&(he=new j,D[N.pointerId]=he),he.set(N.pageX,N.pageY)}function at(N){let he=N.pointerId===w[0]?w[1]:w[0];return D[he]}i.domElement.addEventListener("contextmenu",Ce),i.domElement.addEventListener("pointerdown",we),i.domElement.addEventListener("pointercancel",S),i.domElement.addEventListener("wheel",le,{passive:!1}),this.update()}};var Zo=new x;function ii(n,e,t,i,s,r){let o=2*Math.PI*s/4,a=Math.max(r-2*s,0),l=Math.PI/4;Zo.copy(e),Zo[i]=0,Zo.normalize();let c=.5*o/(o+a),h=1-Zo.angleTo(n)/l;return Math.sign(Zo[t])===1?h*c:a/(o+a)+c+c*(1-h)}var He=class extends ei{constructor(e=1,t=1,i=1,s=2,r=.1){if(s=s*2+1,r=Math.min(e/2,t/2,i/2,r),super(1,1,1,s,s,s),s===1)return;let o=this.toNonIndexed();this.index=null,this.attributes.position=o.attributes.position,this.attributes.normal=o.attributes.normal,this.attributes.uv=o.attributes.uv;let a=new x,l=new x,c=new x(e,t,i).divideScalar(2).subScalar(r),h=this.attributes.position.array,f=this.attributes.normal.array,u=this.attributes.uv.array,d=h.length/6,g=new x,y=.5/s;for(let p=0,m=0;p<h.length;p+=3,m+=2)switch(a.fromArray(h,p),l.copy(a),l.x-=Math.sign(l.x)*y,l.y-=Math.sign(l.y)*y,l.z-=Math.sign(l.z)*y,l.normalize(),h[p+0]=c.x*Math.sign(a.x)+l.x*r,h[p+1]=c.y*Math.sign(a.y)+l.y*r,h[p+2]=c.z*Math.sign(a.z)+l.z*r,f[p+0]=l.x,f[p+1]=l.y,f[p+2]=l.z,Math.floor(p/d)){case 0:g.set(1,0,0),u[m+0]=ii(g,l,"z","y",r,i),u[m+1]=1-ii(g,l,"y","z",r,t);break;case 1:g.set(-1,0,0),u[m+0]=1-ii(g,l,"z","y",r,i),u[m+1]=1-ii(g,l,"y","z",r,t);break;case 2:g.set(0,1,0),u[m+0]=1-ii(g,l,"x","z",r,e),u[m+1]=ii(g,l,"z","x",r,i);break;case 3:g.set(0,-1,0),u[m+0]=1-ii(g,l,"x","z",r,e),u[m+1]=1-ii(g,l,"z","x",r,i);break;case 4:g.set(0,0,1),u[m+0]=1-ii(g,l,"x","y",r,e),u[m+1]=1-ii(g,l,"y","x",r,t);break;case 5:g.set(0,0,-1),u[m+0]=ii(g,l,"x","y",r,e),u[m+1]=1-ii(g,l,"y","x",r,t);break}}};var Ol=class extends Hr{constructor(e=null){super();let t=new ei;t.deleteAttribute("uv");let i=new ni({side:jt}),s=new ni,r=5;e!==null&&e._useLegacyLights===!1&&(r=900);let o=new Xs(16777215,r,28,2);o.position.set(.418,16.199,.3),this.add(o);let a=new it(t,i);a.position.set(-.757,13.219,.717),a.scale.set(31.713,28.305,28.591),this.add(a);let l=new it(t,s);l.position.set(-10.906,2.009,1.846),l.rotation.set(0,-.195,0),l.scale.set(2.328,7.905,4.651),this.add(l);let c=new it(t,s);c.position.set(-5.607,-.754,-.758),c.rotation.set(0,.994,0),c.scale.set(1.97,1.534,3.955),this.add(c);let h=new it(t,s);h.position.set(6.167,.857,7.803),h.rotation.set(0,.561,0),h.scale.set(3.927,6.285,3.687),this.add(h);let f=new it(t,s);f.position.set(-2.017,.018,6.124),f.rotation.set(0,.333,0),f.scale.set(2.002,4.566,2.064),this.add(f);let u=new it(t,s);u.position.set(2.291,-.756,-2.621),u.rotation.set(0,-.286,0),u.scale.set(1.546,1.552,1.496),this.add(u);let d=new it(t,s);d.position.set(-2.193,-.369,-5.547),d.rotation.set(0,.516,0),d.scale.set(3.875,3.487,2.986),this.add(d);let g=new it(t,Yr(50));g.position.set(-16.116,14.37,8.208),g.scale.set(.1,2.428,2.739),this.add(g);let y=new it(t,Yr(50));y.position.set(-16.109,18.021,-8.207),y.scale.set(.1,2.425,2.751),this.add(y);let p=new it(t,Yr(17));p.position.set(14.904,12.198,-1.832),p.scale.set(.15,4.265,6.331),this.add(p);let m=new it(t,Yr(43));m.position.set(-.462,8.89,14.52),m.scale.set(4.38,5.441,.088),this.add(m);let b=new it(t,Yr(20));b.position.set(3.235,11.486,-12.541),b.scale.set(2.5,2,.1),this.add(b);let _=new it(t,Yr(100));_.position.set(0,20,0),_.scale.set(1,.1,1),this.add(_)}dispose(){let e=new Set;this.traverse(t=>{t.isMesh&&(e.add(t.geometry),e.add(t.material))});for(let t of e)t.dispose()}};function Yr(n){let e=new Zt;return e.color.setScalar(n),e}var Fl={name:"CopyShader",uniforms:{tDiffuse:{value:null},opacity:{value:1}},vertexShader:`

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


		}`};var Gn=class{constructor(){this.isPass=!0,this.enabled=!0,this.needsSwap=!0,this.clear=!1,this.renderToScreen=!1}setSize(){}render(){console.error("THREE.Pass: .render() must be implemented in derived pass.")}dispose(){}},Dx=new kr(-1,1,1,-1,0,1),mu=class extends Ut{constructor(){super(),this.setAttribute("position",new et([-1,3,0,-1,-1,0,3,-1,0],3)),this.setAttribute("uv",new et([0,2,0,0,2,0],2))}},Ux=new mu,_s=class{constructor(e){this._mesh=new it(Ux,e)}dispose(){this._mesh.geometry.dispose()}render(e){e.render(this._mesh,Dx)}get material(){return this._mesh.material}set material(e){this._mesh.material=e}};var Zr=class extends Gn{constructor(e,t){super(),this.textureID=t!==void 0?t:"tDiffuse",e instanceof Jt?(this.uniforms=e.uniforms,this.material=e):e&&(this.uniforms=ys.clone(e.uniforms),this.material=new Jt({name:e.name!==void 0?e.name:"unspecified",defines:Object.assign({},e.defines),uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader})),this.fsQuad=new _s(this.material)}render(e,t,i){this.uniforms[this.textureID]&&(this.uniforms[this.textureID].value=i.texture),this.fsQuad.material=this.material,this.renderToScreen?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this.fsQuad.render(e))}dispose(){this.material.dispose(),this.fsQuad.dispose()}};var Jo=class extends Gn{constructor(e,t){super(),this.scene=e,this.camera=t,this.clear=!0,this.needsSwap=!1,this.inverse=!1}render(e,t,i){let s=e.getContext(),r=e.state;r.buffers.color.setMask(!1),r.buffers.depth.setMask(!1),r.buffers.color.setLocked(!0),r.buffers.depth.setLocked(!0);let o,a;this.inverse?(o=0,a=1):(o=1,a=0),r.buffers.stencil.setTest(!0),r.buffers.stencil.setOp(s.REPLACE,s.REPLACE,s.REPLACE),r.buffers.stencil.setFunc(s.ALWAYS,o,4294967295),r.buffers.stencil.setClear(a),r.buffers.stencil.setLocked(!0),e.setRenderTarget(i),this.clear&&e.clear(),e.render(this.scene,this.camera),e.setRenderTarget(t),this.clear&&e.clear(),e.render(this.scene,this.camera),r.buffers.color.setLocked(!1),r.buffers.depth.setLocked(!1),r.buffers.color.setMask(!0),r.buffers.depth.setMask(!0),r.buffers.stencil.setLocked(!1),r.buffers.stencil.setFunc(s.EQUAL,1,4294967295),r.buffers.stencil.setOp(s.KEEP,s.KEEP,s.KEEP),r.buffers.stencil.setLocked(!0)}},kl=class extends Gn{constructor(){super(),this.needsSwap=!1}render(e){e.state.buffers.stencil.setLocked(!1),e.state.buffers.stencil.setTest(!1)}};var Ko=class{constructor(e,t){if(this.renderer=e,this._pixelRatio=e.getPixelRatio(),t===void 0){let i=e.getSize(new j);this._width=i.width,this._height=i.height,t=new hn(this._width*this._pixelRatio,this._height*this._pixelRatio,{type:Vn}),t.texture.name="EffectComposer.rt1"}else this._width=t.width,this._height=t.height;this.renderTarget1=t,this.renderTarget2=t.clone(),this.renderTarget2.texture.name="EffectComposer.rt2",this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2,this.renderToScreen=!0,this.passes=[],this.copyPass=new Zr(Fl),this.copyPass.material.blending=Ei,this.clock=new Rl}swapBuffers(){let e=this.readBuffer;this.readBuffer=this.writeBuffer,this.writeBuffer=e}addPass(e){this.passes.push(e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}insertPass(e,t){this.passes.splice(t,0,e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}removePass(e){let t=this.passes.indexOf(e);t!==-1&&this.passes.splice(t,1)}isLastEnabledPass(e){for(let t=e+1;t<this.passes.length;t++)if(this.passes[t].enabled)return!1;return!0}render(e){e===void 0&&(e=this.clock.getDelta());let t=this.renderer.getRenderTarget(),i=!1;for(let s=0,r=this.passes.length;s<r;s++){let o=this.passes[s];if(o.enabled!==!1){if(o.renderToScreen=this.renderToScreen&&this.isLastEnabledPass(s),o.render(this.renderer,this.writeBuffer,this.readBuffer,e,i),o.needsSwap){if(i){let a=this.renderer.getContext(),l=this.renderer.state.buffers.stencil;l.setFunc(a.NOTEQUAL,1,4294967295),this.copyPass.render(this.renderer,this.writeBuffer,this.readBuffer,e),l.setFunc(a.EQUAL,1,4294967295)}this.swapBuffers()}Jo!==void 0&&(o instanceof Jo?i=!0:o instanceof kl&&(i=!1))}}this.renderer.setRenderTarget(t)}reset(e){if(e===void 0){let t=this.renderer.getSize(new j);this._pixelRatio=this.renderer.getPixelRatio(),this._width=t.width,this._height=t.height,e=this.renderTarget1.clone(),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.renderTarget1=e,this.renderTarget2=e.clone(),this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2}setSize(e,t){this._width=e,this._height=t;let i=this._width*this._pixelRatio,s=this._height*this._pixelRatio;this.renderTarget1.setSize(i,s),this.renderTarget2.setSize(i,s);for(let r=0;r<this.passes.length;r++)this.passes[r].setSize(i,s)}setPixelRatio(e){this._pixelRatio=e,this.setSize(this._width,this._height)}dispose(){this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.copyPass.dispose()}};var $o=class extends Gn{constructor(e,t,i=null,s=null,r=null){super(),this.scene=e,this.camera=t,this.overrideMaterial=i,this.clearColor=s,this.clearAlpha=r,this.clear=!0,this.clearDepth=!1,this.needsSwap=!1,this._oldClearColor=new ge}render(e,t,i){let s=e.autoClear;e.autoClear=!1;let r,o;this.overrideMaterial!==null&&(o=this.scene.overrideMaterial,this.scene.overrideMaterial=this.overrideMaterial),this.clearColor!==null&&(e.getClearColor(this._oldClearColor),e.setClearColor(this.clearColor)),this.clearAlpha!==null&&(r=e.getClearAlpha(),e.setClearAlpha(this.clearAlpha)),this.clearDepth==!0&&e.clearDepth(),e.setRenderTarget(this.renderToScreen?null:i),this.clear===!0&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),e.render(this.scene,this.camera),this.clearColor!==null&&e.setClearColor(this._oldClearColor),this.clearAlpha!==null&&e.setClearAlpha(r),this.overrideMaterial!==null&&(this.scene.overrideMaterial=o),e.autoClear=s}};var Mp={name:"LuminosityHighPassShader",shaderID:"luminosityHighPass",uniforms:{tDiffuse:{value:null},luminosityThreshold:{value:1},smoothWidth:{value:1},defaultColor:{value:new ge(0)},defaultOpacity:{value:0}},vertexShader:`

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

		}`};var Jr=class n extends Gn{constructor(e,t,i,s){super(),this.strength=t!==void 0?t:1,this.radius=i,this.threshold=s,this.resolution=e!==void 0?new j(e.x,e.y):new j(256,256),this.clearColor=new ge(0,0,0),this.renderTargetsHorizontal=[],this.renderTargetsVertical=[],this.nMips=5;let r=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);this.renderTargetBright=new hn(r,o,{type:Vn}),this.renderTargetBright.texture.name="UnrealBloomPass.bright",this.renderTargetBright.texture.generateMipmaps=!1;for(let f=0;f<this.nMips;f++){let u=new hn(r,o,{type:Vn});u.texture.name="UnrealBloomPass.h"+f,u.texture.generateMipmaps=!1,this.renderTargetsHorizontal.push(u);let d=new hn(r,o,{type:Vn});d.texture.name="UnrealBloomPass.v"+f,d.texture.generateMipmaps=!1,this.renderTargetsVertical.push(d),r=Math.round(r/2),o=Math.round(o/2)}let a=Mp;this.highPassUniforms=ys.clone(a.uniforms),this.highPassUniforms.luminosityThreshold.value=s,this.highPassUniforms.smoothWidth.value=.01,this.materialHighPassFilter=new Jt({uniforms:this.highPassUniforms,vertexShader:a.vertexShader,fragmentShader:a.fragmentShader}),this.separableBlurMaterials=[];let l=[3,5,7,9,11];r=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);for(let f=0;f<this.nMips;f++)this.separableBlurMaterials.push(this.getSeperableBlurMaterial(l[f])),this.separableBlurMaterials[f].uniforms.invSize.value=new j(1/r,1/o),r=Math.round(r/2),o=Math.round(o/2);this.compositeMaterial=this.getCompositeMaterial(this.nMips),this.compositeMaterial.uniforms.blurTexture1.value=this.renderTargetsVertical[0].texture,this.compositeMaterial.uniforms.blurTexture2.value=this.renderTargetsVertical[1].texture,this.compositeMaterial.uniforms.blurTexture3.value=this.renderTargetsVertical[2].texture,this.compositeMaterial.uniforms.blurTexture4.value=this.renderTargetsVertical[3].texture,this.compositeMaterial.uniforms.blurTexture5.value=this.renderTargetsVertical[4].texture,this.compositeMaterial.uniforms.bloomStrength.value=t,this.compositeMaterial.uniforms.bloomRadius.value=.1;let c=[1,.8,.6,.4,.2];this.compositeMaterial.uniforms.bloomFactors.value=c,this.bloomTintColors=[new x(1,1,1),new x(1,1,1),new x(1,1,1),new x(1,1,1),new x(1,1,1)],this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors;let h=Fl;this.copyUniforms=ys.clone(h.uniforms),this.blendMaterial=new Jt({uniforms:this.copyUniforms,vertexShader:h.vertexShader,fragmentShader:h.fragmentShader,blending:wi,depthTest:!1,depthWrite:!1,transparent:!0}),this.enabled=!0,this.needsSwap=!1,this._oldClearColor=new ge,this.oldClearAlpha=1,this.basic=new Zt,this.fsQuad=new _s(null)}dispose(){for(let e=0;e<this.renderTargetsHorizontal.length;e++)this.renderTargetsHorizontal[e].dispose();for(let e=0;e<this.renderTargetsVertical.length;e++)this.renderTargetsVertical[e].dispose();this.renderTargetBright.dispose();for(let e=0;e<this.separableBlurMaterials.length;e++)this.separableBlurMaterials[e].dispose();this.compositeMaterial.dispose(),this.blendMaterial.dispose(),this.basic.dispose(),this.fsQuad.dispose()}setSize(e,t){let i=Math.round(e/2),s=Math.round(t/2);this.renderTargetBright.setSize(i,s);for(let r=0;r<this.nMips;r++)this.renderTargetsHorizontal[r].setSize(i,s),this.renderTargetsVertical[r].setSize(i,s),this.separableBlurMaterials[r].uniforms.invSize.value=new j(1/i,1/s),i=Math.round(i/2),s=Math.round(s/2)}render(e,t,i,s,r){e.getClearColor(this._oldClearColor),this.oldClearAlpha=e.getClearAlpha();let o=e.autoClear;e.autoClear=!1,e.setClearColor(this.clearColor,0),r&&e.state.buffers.stencil.setTest(!1),this.renderToScreen&&(this.fsQuad.material=this.basic,this.basic.map=i.texture,e.setRenderTarget(null),e.clear(),this.fsQuad.render(e)),this.highPassUniforms.tDiffuse.value=i.texture,this.highPassUniforms.luminosityThreshold.value=this.threshold,this.fsQuad.material=this.materialHighPassFilter,e.setRenderTarget(this.renderTargetBright),e.clear(),this.fsQuad.render(e);let a=this.renderTargetBright;for(let l=0;l<this.nMips;l++)this.fsQuad.material=this.separableBlurMaterials[l],this.separableBlurMaterials[l].uniforms.colorTexture.value=a.texture,this.separableBlurMaterials[l].uniforms.direction.value=n.BlurDirectionX,e.setRenderTarget(this.renderTargetsHorizontal[l]),e.clear(),this.fsQuad.render(e),this.separableBlurMaterials[l].uniforms.colorTexture.value=this.renderTargetsHorizontal[l].texture,this.separableBlurMaterials[l].uniforms.direction.value=n.BlurDirectionY,e.setRenderTarget(this.renderTargetsVertical[l]),e.clear(),this.fsQuad.render(e),a=this.renderTargetsVertical[l];this.fsQuad.material=this.compositeMaterial,this.compositeMaterial.uniforms.bloomStrength.value=this.strength,this.compositeMaterial.uniforms.bloomRadius.value=this.radius,this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,e.setRenderTarget(this.renderTargetsHorizontal[0]),e.clear(),this.fsQuad.render(e),this.fsQuad.material=this.blendMaterial,this.copyUniforms.tDiffuse.value=this.renderTargetsHorizontal[0].texture,r&&e.state.buffers.stencil.setTest(!0),this.renderToScreen?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(i),this.fsQuad.render(e)),e.setClearColor(this._oldClearColor,this.oldClearAlpha),e.autoClear=o}getSeperableBlurMaterial(e){let t=[];for(let i=0;i<e;i++)t.push(.39894*Math.exp(-.5*i*i/(e*e))/e);return new Jt({defines:{KERNEL_RADIUS:e},uniforms:{colorTexture:{value:null},invSize:{value:new j(.5,.5)},direction:{value:new j(.5,.5)},gaussianCoefficients:{value:t}},vertexShader:`varying vec2 vUv;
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
				}`})}getCompositeMaterial(e){return new Jt({defines:{NUM_MIPS:e},uniforms:{blurTexture1:{value:null},blurTexture2:{value:null},blurTexture3:{value:null},blurTexture4:{value:null},blurTexture5:{value:null},bloomStrength:{value:1},bloomFactors:{value:null},bloomTintColors:{value:null},bloomRadius:{value:0}},vertexShader:`varying vec2 vUv;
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
				}`})}};Jr.BlurDirectionX=new j(1,0);Jr.BlurDirectionY=new j(0,1);var Ep={name:"OutputShader",uniforms:{tDiffuse:{value:null},toneMappingExposure:{value:1}},vertexShader:`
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

		}`};var Bl=class extends Gn{constructor(){super();let e=Ep;this.uniforms=ys.clone(e.uniforms),this.material=new Tl({name:e.name,uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader}),this.fsQuad=new _s(this.material),this._outputColorSpace=null,this._toneMapping=null}render(e,t,i){this.uniforms.tDiffuse.value=i.texture,this.uniforms.toneMappingExposure.value=e.toneMappingExposure,(this._outputColorSpace!==e.outputColorSpace||this._toneMapping!==e.toneMapping)&&(this._outputColorSpace=e.outputColorSpace,this._toneMapping=e.toneMapping,this.material.defines={},Et.getTransfer(this._outputColorSpace)===Pt&&(this.material.defines.SRGB_TRANSFER=""),this._toneMapping===iu?this.material.defines.LINEAR_TONE_MAPPING="":this._toneMapping===su?this.material.defines.REINHARD_TONE_MAPPING="":this._toneMapping===ru?this.material.defines.CINEON_TONE_MAPPING="":this._toneMapping===Yo?this.material.defines.ACES_FILMIC_TONE_MAPPING="":this._toneMapping===ou&&(this.material.defines.AGX_TONE_MAPPING=""),this.material.needsUpdate=!0),this.renderToScreen===!0?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this.fsQuad.render(e))}dispose(){this.material.dispose(),this.fsQuad.dispose()}};window.__stashBooted=!0;var t0=n=>document.querySelector(n),On=(n,e)=>{let t={type:n,...e||{}};try{window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(t))}catch{}try{typeof window.onStashEvent=="function"&&window.onStashEvent(t)}catch{}},zu=(n,e)=>On("track",{name:n,props:e||{}}),Lt=(n,e,t)=>Math.max(e,Math.min(t,n)),Xt=(n,e,t)=>n+(e-n)*t,Ct=(n,e,t,i)=>Xt(n,e,1-Math.exp(-t*i)),fe=(n,e)=>n+Math.random()*(e-n),Yl=n=>n[Math.floor(Math.random()*n.length)],Ui=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches,ec=[{id:"cloud",name:"Cloud",shell:"#eef2f7",shade:"#c3ccd9",price:0},{id:"mint",name:"Mint",shell:"#c6f6dd",shade:"#7fd6ad",price:0},{id:"peach",name:"Peach",shell:"#fed7aa",shade:"#f0a46a",price:0},{id:"blush",name:"Blush",shell:"#fbcfe8",shade:"#e79cc4",price:0},{id:"lilac",name:"Lilac",shell:"#ddd6fe",shade:"#a99bf0",price:0},{id:"sky",name:"Sky",shell:"#bae6fd",shade:"#7cc4ec",price:0},{id:"lemon",name:"Lemon",shell:"#fef08a",shade:"#dcc548",price:0},{id:"coral",name:"Coral",shell:"#fecaca",shade:"#ee8f8f",price:0},{id:"graphite",name:"Graphite",shell:"#64748b",shade:"#3f4b5e",price:120},{id:"cherry",name:"Cherry",shell:"#fb7185",shade:"#be123c",price:150},{id:"ocean",name:"Ocean",shell:"#60a5fa",shade:"#1d4ed8",price:150},{id:"gold",name:"Gold",shell:"#fcd34d",shade:"#c08a0c",price:250,metal:!0},{id:"black",name:"Black",shell:"#23272f",shade:"#121419",price:150,gloss:!0}],ao=[{id:"green",name:"Green",hex:"#34d399",price:0},{id:"blue",name:"Blue",hex:"#60a5fa",price:0},{id:"pink",name:"Pink",hex:"#f472b6",price:0},{id:"white",name:"White",hex:"#f1f5f9",price:0},{id:"teal",name:"Teal",hex:"#2dd4bf",price:60},{id:"cyan",name:"Cyan",hex:"#22d3ee",price:60},{id:"purple",name:"Purple",hex:"#a78bfa",price:60},{id:"lime",name:"Lime",hex:"#a3e635",price:60}],Ou=[{id:"dots",name:"Dots",price:0},{id:"big",name:"Big eyes",price:0},{id:"cat",name:"Cat",price:0},{id:"sunny",name:"Sunny",price:0},{id:"robot",name:"Robot",price:0},{id:"calm",name:"Calm",price:0},{id:"wink",name:"Wink",price:80},{id:"smirk",name:"Smirk",price:80},{id:"tongue",name:"Cheeky",price:80},{id:"kawaii",name:"Squee",price:90},{id:"shy",name:"Shy",price:90},{id:"heart",name:"Heart eyes",price:100},{id:"star",name:"Star eyes",price:100},{id:"sparkle",name:"Sparkle",price:120},{id:"pixel",name:"Pixel",price:120},{id:"money",name:"Money eyes",price:150},{id:"matrix",name:"Glitch code",price:1e5,founder:!0}],uc=[["hat","Hats"],["top","Tops"],["neck","Neck"],["hand","Hand"],["back","Back"],["bag","Bags"],["glasses","Glasses"],["watch","Watches"]],Fu={hat:[{id:"bow",name:"Bow",price:60},{id:"beanie",name:"Beanie",price:80},{id:"cap",name:"Cap",price:100},{id:"bucket",name:"Bucket hat",price:120},{id:"headphones",name:"Headphones",price:150},{id:"crown",name:"Crown",price:600},{id:"party",name:"Party hat",price:70},{id:"beret",name:"Beret",price:90},{id:"chef",name:"Chef hat",price:110},{id:"tophat",name:"Top hat",price:140},{id:"flowercrown",name:"Flower crown",price:160},{id:"foundercap",name:"Founder cap",price:1e5,founder:!0}],top:[{id:"tee",name:"Coin tee",price:60},{id:"stripes",name:"Stripes",price:90},{id:"hawaiian",name:"Hawaiian",price:120},{id:"hoodie",name:"Hoodie",price:150},{id:"varsity",name:"Varsity",price:200},{id:"suit",name:"Suit",price:250},{id:"tiedye",name:"Tie-dye",price:110},{id:"football",name:"Football shirt",price:140},{id:"denim",name:"Denim jacket",price:180},{id:"puffer",name:"Puffer jacket",price:220},{id:"founderjacket",name:"Founder jacket",price:1e5,founder:!0}],neck:[{id:"bowtie",name:"Bow tie",price:50},{id:"scarf",name:"Scarf",price:100},{id:"chain",name:"Gold chain",price:180},{id:"chain67",name:"67 chain",price:67},{id:"bandana",name:"Bandana",price:70},{id:"medal",name:"Gold medal",price:120},{id:"pearls",name:"Pearls",price:160}],hand:[{id:"matcha",name:"Iced matcha",price:90},{id:"boba",name:"Boba tea",price:90},{id:"coin",name:"Gold coin",price:50},{id:"balloon",name:"Balloon",price:70},{id:"receipt",name:"Receipt",price:40},{id:"icecream",name:"Ice cream",price:60},{id:"coffee",name:"Coffee",price:80},{id:"piggy",name:"Piggy bank",price:100},{id:"phone",name:"Phone",price:130}],back:[{id:"backpack",name:"Backpack",price:150},{id:"cape",name:"Cape",price:300},{id:"wings",name:"Wings",price:350},{id:"jetpack",name:"Jetpack",price:400},{id:"skateboard",name:"Skateboard",price:220},{id:"guitar",name:"Guitar",price:280}],bag:[{id:"bumbag",name:"Bum bag",price:90},{id:"crossbody",name:"Crossbody",price:120},{id:"moneysack",name:"Money sack",price:200},{id:"tote",name:"Tote bag",price:100}],glasses:[{id:"round",name:"Round specs",price:90},{id:"star",name:"Star specs",price:120},{id:"shades",name:"Shades",price:150},{id:"visor",name:"Cyber visor",price:200},{id:"hearts",name:"Heart specs",price:110},{id:"goggles",name:"Ski goggles",price:170},{id:"foundershades",name:"Founder shades",price:1e5,founder:!0}],watch:[{id:"sport",name:"Sport",price:80},{id:"classic",name:"Classic",price:120},{id:"smart",name:"Smart",price:150},{id:"diamond",name:"Diamond",price:500},{id:"beads",name:"Bead bracelet",price:60},{id:"fitband",name:"Fitness band",price:160}]},n0=new Set(["hat","glasses"]),i0=new Set(["beanie","cap","foundercap","bucket","headphones","tophat","beret","chef"]),Zl=["baby","kid","teen","grown"],Nx=["ok","low","glitch","critical","dead"];var s0={baby:.84,kid:.88,teen:.96,grown:1.04},jo={shell:"#a8b0bc",shade:"#7c8594"},ku={hat:null,top:null,neck:null,hand:null,back:null,bag:null,glasses:null,watch:null},zx={colour:"cloud",led:"green",face:"dots",wear:{...ku}},J={...zx,wear:{...ku},stage:"baby",life:"ok",mood:"happy"},Vt=()=>Zl.includes(J.stage)?J.stage:"baby";var Sp=()=>["low","glitch","critical"].includes(J.life),lo=()=>(ao.find(n=>n.id===J.led)||ao[0]).hex,Bu=()=>ec.find(n=>n.id===J.colour)||ec[0],zn=t0("#c"),Hu=t0("#stage"),Tn;try{Tn=new Oo({canvas:zn,antialias:!0,alpha:!0,powerPreference:"high-performance"})}catch(n){throw On("error",{reason:"no_webgl"}),n}Tn.setPixelRatio(Math.min(window.devicePixelRatio||1,2));Tn.toneMapping=Yo;Tn.toneMappingExposure=.86;Tn.shadowMap.enabled=!0;Tn.shadowMap.type=nu;var Mt=new Hr,Ox=new Br(Tn);Mt.environment=Ox.fromScene(new Ol,.04).texture;var Tp=(n,e,t)=>{let i=document.createElement("canvas");i.width=64,i.height=256;let s=i.getContext("2d"),r=s.createRadialGradient(32,100,0,32,110,190);r.addColorStop(0,n),r.addColorStop(.48,e),r.addColorStop(1,t),s.fillStyle=r,s.fillRect(0,0,64,256);let o=new Hs(i);return o.colorSpace=Ht,o},Tu={live:Tp("#2a3f66","#182644","#0f182b"),dead:Tp("#323b4b","#1e2430","#10141b")};Mt.background=Tu.live;var nn=new xn(34,1,.1,60);nn.position.set(.9,1.3,5);var qn=null,Xn=null,wp=null,Fx=new Zt({color:0}),kx=new Vr({color:0}),gu=new Map,Bx=n=>{let e=n.material;return!e||Array.isArray(e)?!1:e===yc||n.userData.glow?!0:!!(e.emissive&&(e.emissiveIntensity||0)*Math.max(e.emissive.r,e.emissive.g,e.emissive.b)>.9)};try{let n=()=>new hn(1,1,{type:Vn,samples:4});Xn=new Ko(Tn,n()),Xn.renderToScreen=!1,Xn.addPass(new $o(Mt,nn)),wp=new Jr(new j(256,256),.55,.3,.32),Xn.addPass(wp);let e=new Zr(new Jt({uniforms:{baseTexture:{value:null},bloomTexture:{value:Xn.renderTarget2.texture}},vertexShader:"varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",fragmentShader:"uniform sampler2D baseTexture; uniform sampler2D bloomTexture; varying vec2 vUv; void main() { gl_FragColor = texture2D(baseTexture, vUv) + vec4(texture2D(bloomTexture, vUv).rgb, 0.0); }"}),"baseTexture");e.needsSwap=!0,qn=new Ko(Tn,n()),qn.addPass(new $o(Mt,nn)),qn.addPass(e),qn.addPass(new Bl)}catch{qn=null,Xn=null}var Zs={frames:0,time:0,checked:!1},tc=()=>{if(!qn||!Xn){Tn.render(Mt,nn);return}let n=Mt.background;Mt.background=null,Mt.traverse(e=>{(e.isMesh&&!Bx(e)||e.isLine)&&(gu.set(e,e.material),e.material=e.isLine?kx:Fx)}),Xn.render(),gu.forEach((e,t)=>{t.material=e}),gu.clear(),Mt.background=n,qn.render()},kt=new zl(nn,zn);kt.enableDamping=!0;kt.dampingFactor=.08;kt.enablePan=!1;kt.rotateSpeed=.75;kt.zoomSpeed=.8;kt.minPolarAngle=.28;kt.maxPolarAngle=Math.PI*.54;kt.target.set(0,.9,0);var wu=new wl(14543103,1712952,.85);Mt.add(wu);var es=new Xr(16774890,2.3);es.position.set(2.4,4.2,3.2);es.castShadow=!0;es.shadow.mapSize.set(2048,2048);Object.assign(es.shadow.camera,{left:-2.2,right:2.2,top:3.2,bottom:-1.2,near:.5,far:14});es.shadow.bias=-4e-4;es.shadow.normalBias=.025;Mt.add(es);var oa=new Xr(8246268,1.7);oa.position.set(-3,2.6,-3.2);Mt.add(oa);var r0=new Xr(12891645,.5);r0.position.set(-3,1.2,2.5);Mt.add(r0);function tt(n,e,t,i={}){let s=document.createElement("canvas");s.width=n,s.height=e;let r=s.getContext("2d");t(r,n,e);let o=new Hs(s);return o.colorSpace=i.linear?Dn:Ht,o.anisotropy=4,i.repeat&&(o.wrapS=o.wrapT=Lo,o.repeat.set(i.repeat[0],i.repeat[1])),o}function fc(n){return(e,t,i)=>{let s=e.createRadialGradient(t/2,i/2,0,t/2,i/2,t/2);n.forEach(([r,o])=>s.addColorStop(r,o)),e.fillStyle=s,e.fillRect(0,0,t,i)}}var Hx=new Zt({map:tt(256,256,fc([[0,"rgba(148,170,210,0.20)"],[.55,"rgba(120,140,180,0.08)"],[1,"rgba(0,0,0,0)"]])),transparent:!0,depthWrite:!1}),o0=new it(new Ci(2.6,64),Hx);o0.rotation.x=-Math.PI/2;Mt.add(o0);var a0=new Zt({color:3462041,transparent:!0,opacity:.16,depthWrite:!1}),Vu=new it(new El(1.62,1.645,96),a0);Vu.rotation.x=-Math.PI/2;Vu.position.y=.003;Mt.add(Vu);var dc=new it(new Mn(7,7),new Sl({opacity:.3}));dc.rotation.x=-Math.PI/2;dc.position.y=.002;dc.receiveShadow=!0;Mt.add(dc);var pc=new it(new Mn(1.7,1.7),new Zt({map:tt(128,128,fc([[0,"rgba(2,6,14,0.75)"],[.5,"rgba(2,6,14,0.3)"],[1,"rgba(2,6,14,0)"]])),transparent:!0,depthWrite:!1}));pc.rotation.x=-Math.PI/2;pc.position.y=.004;Mt.add(pc);var vs=(n,e={})=>new Be({color:n,roughness:.42,metalness:0,clearcoat:.6,clearcoatRoughness:.28,...e}),De={shell:vs("#eef2f7",{sheen:.4,sheenColor:new ge("#ffffff"),sheenRoughness:.6}),shade:vs("#c3ccd9",{roughness:.5}),sleeve:vs("#eef2f7"),fore:vs("#eef2f7"),leg:vs("#c3ccd9",{roughness:.5}),dark:vs("#0b1220",{roughness:.25,clearcoat:1}),led:new ni({color:0,emissive:new ge("#34d399"),emissiveIntensity:2.4,roughness:.3}),gold:new Be({color:"#f5c542",metalness:1,roughness:.2,clearcoat:.5}),silver:new Be({color:"#eef2f7",metalness:1,roughness:.14,clearcoat:.6}),glass:new Be({color:"#ffffff",roughness:.05,metalness:0,transparent:!0,opacity:.28,clearcoat:1,side:gt,depthWrite:!1})},yu=new Map,ee=(n,e)=>{let t=n+JSON.stringify(e||{});return yu.has(t)||yu.set(t,vs(n,e)),yu.get(t)},Vx=(n,e=2)=>new ni({color:0,emissive:new ge(n),emissiveIntensity:e});function O(n,e,t,i){let s=new it(n,e);return s.castShadow=!0,s.receiveShadow=!0,i&&(s.userData.part=i),t&&t.add(s),s}var se=(n,e=0,t=0,i=0)=>{let s=new hs;return s.position.set(e,t,i),n&&n.add(s),s};function rr(n,e,t,i){let s=n[0]-e,r=n[1]-e,o=n[2]-e,a=Math.max(Math.abs(t)-s,0),l=Math.max(Math.abs(i)-r,0),c=a*a+l*l;return c>=e*e?o:o+Math.sqrt(e*e-c)}function bs(n,e,t,i,s,r,o,a=44,l=30){let c=new Mn(n,e,a,l),h=c.attributes.position;for(let f=0;f<h.count;f++){let u=h.getX(f)+t,d=h.getY(f)+i;h.setXYZ(f,u,d,rr(s,r,u,d)+o)}return c.computeVertexNormals(),c}var gi=[.64,.54,.5],Yn=.4,Gu=[.56,.54,.49],mc=.48,$t=[.4,.3,.31],cn=.24,Jn=.48,nc=.3,gc=512,l0=348,ya=document.createElement("canvas");ya.width=gc;ya.height=l0;var Gx=ya.getContext("2d"),ca=new Hs(ya);ca.colorSpace=Ht;ca.anisotropy=8;var yc=new Be({color:16777215,map:ca,emissive:16777215,emissiveMap:ca,emissiveIntensity:1.3,roughness:.16,metalness:0,clearcoat:1,clearcoatRoughness:.05,alphaTest:.5});function dn(n,e,t,i,s,r){n.beginPath(),n.moveTo(e+r,t),n.arcTo(e+i,t,e+i,t+s,r),n.arcTo(e+i,t+s,e,t+s,r),n.arcTo(e,t+s,e,t,r),n.arcTo(e,t,e+i,t,r),n.closePath()}function _a(n,e,t,i){let s=e/gc;n.save(),n.setTransform(1,0,0,1,0,0),n.clearRect(0,0,e,t),dn(n,0,0,e,t,t*.44),n.fillStyle=i.expr==="off"?"#070b13":"#0b1220",n.fill(),n.clip();let r=n.createRadialGradient(e*.38,t*.3,4,e*.5,t*.5,e*.62);if(r.addColorStop(0,"rgba(120,160,255,0.06)"),r.addColorStop(1,"rgba(0,0,0,0.3)"),n.fillStyle=r,n.fillRect(0,0,e,t),n.save(),i.crt){let v=Math.max(.015,1-i.crt*1.25),I=i.crt>.8?Math.max(.02,1-(i.crt-.8)*5):1;n.translate(e/2,t/2),n.scale(I,v),n.translate(-e/2,-t/2)}let o=i.col,a=i.glow??1;n.fillStyle=o,n.strokeStyle=o,n.lineCap="round",n.lineJoin="round",n.shadowColor=o,n.shadowBlur=26*s*a;let l=(i.lx||0)*24*s,c=(i.ly||0)*16*s,h=164*s+l,f=348*s+l,u=164*s+c,d=256*s+l,g=250*s+c,y=i.blink||0,p=(v,I,z)=>{n.save(),n.translate(v,I),n.scale(1,Math.max(.1,1-y)),z(),n.restore()},m=(v,I,z)=>{n.beginPath(),n.arc(v,I,z,0,Math.PI*2),n.fill()},b=(v,I,z,W=g)=>{n.lineWidth=z*s,n.beginPath(),n.moveTo(d-v*s,W),n.quadraticCurveTo(d,W+I*s,d+v*s,W),n.stroke()},_=(v,I)=>{n.beginPath(),n.moveTo(d-v*s,g-8*s),n.quadraticCurveTo(d,g+I*s,d+v*s,g-8*s),n.closePath(),n.fill()},E=(v,I,z,W)=>{n.lineWidth=W*s,n.beginPath(),n.arc(v,I+z*.45*s,z*s,Math.PI*1.12,Math.PI*1.88),n.stroke()},U=(v,I,z)=>{n.save(),n.shadowBlur=0,n.fillStyle="rgba(255,255,255,0.92)",m(v*s,I*s,z*s),n.restore()},L=1+(i.chub||0)*.7,w=(v=.42)=>{n.save(),n.shadowBlur=0,n.fillStyle=`rgba(251,113,133,${Math.min(.85,v*(1+(i.chub||0)*.5))})`,n.beginPath(),n.ellipse(90*s+l*.5,240*s+c*.5,34*s*L,18*s*L,0,0,Math.PI*2),n.ellipse(422*s+l*.5,240*s+c*.5,34*s*L,18*s*L,0,0,Math.PI*2),n.fill(),n.restore()},D=v=>{n.save(),n.shadowBlur=0,n.strokeStyle=`rgba(226,232,240,${v})`,n.lineWidth=5*s,n.beginPath(),n.moveTo(430*s,0),n.lineTo(388*s,72*s),n.lineTo(428*s,124*s),n.lineTo(356*s,206*s),n.lineTo(386*s,300*s),n.moveTo(388*s,72*s),n.lineTo(318*s,60*s),n.moveTo(428*s,124*s),n.lineTo(500*s,150*s),n.moveTo(356*s,206*s),n.lineTo(300*s,236*s),n.stroke(),n.restore()};switch(i.expr){case"big":p(h,u,()=>{m(0,0,54*s),U(-16,-18,15)}),p(f,u,()=>{m(0,0,54*s),U(-16,-18,15)}),b(34,28,18,g+10*s),w();break;case"cat":p(h,u,()=>m(0,0,30*s)),p(f,u,()=>m(0,0,30*s)),n.beginPath(),n.moveTo(d-14*s,g-36*s),n.lineTo(d+14*s,g-36*s),n.lineTo(d,g-22*s),n.closePath(),n.fill(),n.lineWidth=15*s,n.beginPath(),n.moveTo(d-52*s,g-4*s),n.quadraticCurveTo(d-26*s,g+32*s,d,g-6*s),n.quadraticCurveTo(d+26*s,g+32*s,d+52*s,g-4*s),n.stroke(),n.lineWidth=7*s,n.beginPath(),n.moveTo(34*s,206*s),n.lineTo(104*s,220*s),n.moveTo(34*s,250*s),n.lineTo(104*s,240*s),n.moveTo(478*s,206*s),n.lineTo(408*s,220*s),n.moveTo(478*s,250*s),n.lineTo(408*s,240*s),n.stroke(),w(.3);break;case"sunny":E(h,u,40,20),E(f,u,40,20),_(62,78),w(.5);break;case"wink":p(h,u,()=>m(0,0,36*s)),n.lineWidth=20*s,n.beginPath(),n.moveTo(f-36*s,u+6*s),n.quadraticCurveTo(f,u-30*s,f+36*s,u+6*s),n.stroke(),b(54,40,20),n.save(),n.shadowBlur=0,n.fillStyle="#fb7185",n.beginPath(),n.ellipse(d+22*s,g+26*s,16*s,13*s,0,0,Math.PI),n.fill(),n.restore(),w();break;case"pixel":{let v=22*s,I=(z,W,R,B)=>n.fillRect(R+z*v-v/2,B+W*v-v/2,v*.9,v*.9);p(h,u,()=>{I(-.5,-.5,0,0),I(.5,-.5,0,0),I(-.5,.5,0,0),I(.5,.5,0,0)}),p(f,u,()=>{I(-.5,-.5,0,0),I(.5,-.5,0,0),I(-.5,.5,0,0),I(.5,.5,0,0)}),[[-3,0],[-2,1],[-1,1],[0,1],[1,1],[2,1],[3,0]].forEach(([z,W])=>I(z,W,d,g-6*s)),n.save(),n.shadowBlur=0,n.fillStyle="rgba(11,18,32,0.55)";for(let z=0;z<e;z+=8*s)n.fillRect(z,0,2*s,t);for(let z=0;z<t;z+=8*s)n.fillRect(0,z,e,2*s);n.restore();break}case"worried":p(h,u+18*s,()=>m(0,0,26*s)),p(f,u+18*s,()=>m(0,0,26*s)),n.lineWidth=15*s,n.beginPath(),n.moveTo(h-44*s,u-36*s),n.lineTo(h+30*s,u-14*s),n.moveTo(f+44*s,u-36*s),n.lineTo(f-30*s,u-14*s),n.stroke(),n.lineWidth=17*s,n.beginPath(),n.moveTo(d-60*s,g+20*s),n.quadraticCurveTo(d-30*s,g-6*s,d,g+12*s),n.quadraticCurveTo(d+30*s,g+30*s,d+60*s,g+6*s),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="#7dd3fc",n.beginPath(),n.moveTo(452*s,56*s),n.quadraticCurveTo(474*s,92*s,452*s,100*s),n.quadraticCurveTo(430*s,92*s,452*s,56*s),n.fill(),n.restore();break;case"cheer":E(h,u,44,24),E(f,u,44,24),_(66,92),w(.55);break;case"squint":n.lineWidth=22*s,[h,f].forEach(v=>{n.beginPath(),n.moveTo(v-36*s,u+18*s),n.lineTo(v,u-16*s),n.lineTo(v+36*s,u+18*s),n.stroke()}),_(60,84),w(.6);break;case"sleepy":[h,f].forEach(v=>{n.beginPath(),n.arc(v,u+4*s,34*s,0,Math.PI),n.closePath(),n.fill(),n.lineWidth=10*s,n.beginPath(),n.moveTo(v-42*s,u+2*s),n.lineTo(v+42*s,u+2*s),n.stroke()}),b(22,6,16,g+8*s);break;case"asleep":n.lineWidth=14*s,[h,f].forEach(v=>{n.beginPath(),n.moveTo(v-36*s,u+4*s),n.quadraticCurveTo(v,u+22*s,v+36*s,u+4*s),n.stroke()}),n.beginPath(),n.ellipse(d,g+12*s,(12+10*(i.snore||0))*s,(8+20*(i.snore||0))*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d,g+13*s,(6+7*(i.snore||0))*s,(3+14*(i.snore||0))*s,0,0,Math.PI*2),n.fill(),n.restore(),w(.5);break;case"dizzy":n.lineWidth=11*s,[h,f].forEach((v,I)=>{n.beginPath();for(let z=0;z<Math.PI*4.2;z+=.2){let W=(4+z*6.5)*s,R=z*(I?-1:1)+i.t*6,B=v+Math.cos(R)*W,H=u+Math.sin(R)*W;z===0?n.moveTo(B,H):n.lineTo(B,H)}n.stroke()}),n.lineWidth=15*s,n.beginPath(),n.moveTo(d-56*s,g+10*s);for(let v=1;v<=8;v++)n.lineTo(d-56*s+v*14*s,g+10*s+(v%2?-12:12)*s);n.stroke();break;case"glitch":{p(h,u,()=>m(0,0,34*s)),n.fillRect(f-40*s,u-6*s,80*s,24*s),n.lineWidth=15*s,n.beginPath(),n.moveTo(d-64*s,g+10*s);for(let I=1;I<=6;I++)n.lineTo(d-64*s+I*21.3*s,g+10*s+(I%2?-22:0)*s);n.stroke(),n.shadowBlur=0,n.globalAlpha=.3,n.fillRect(0,70*s,e,16*s),n.fillRect(70*s,284*s,e*.6,10*s),n.globalAlpha=1;let v=3+Math.floor(Math.random()*4);for(let I=0;I<v;I++){let z=Math.random()*t,W=(6+Math.random()*34)*s,R=(Math.random()-.5)*80*s;n.drawImage((ya===n.canvas,n.canvas),0,z,e,W,R,z,e,W)}for(let I=0;I<6;I++)n.globalAlpha=.22,n.fillRect(Math.random()*e,Math.random()*t,fe(8,60)*s,fe(4,14)*s);n.globalAlpha=1;break}case"critical":n.lineWidth=20*s,[h,f].forEach(v=>{n.beginPath(),n.moveTo(v-30*s,u-30*s),n.lineTo(v+30*s,u+30*s),n.moveTo(v+30*s,u-30*s),n.lineTo(v-30*s,u+30*s),n.stroke()}),n.lineWidth=18*s,n.beginPath(),n.moveTo(d-56*s,g+26*s),n.quadraticCurveTo(d,g-28*s,d+56*s,g+26*s),n.stroke(),D(.85);break;case"off":n.shadowBlur=0,n.strokeStyle="#2b3646",n.lineWidth=14*s,n.beginPath(),n.arc(256*s,176*s,46*s,-Math.PI/2+.65,-Math.PI/2-.65+Math.PI*2),n.stroke(),n.beginPath(),n.moveTo(256*s,112*s),n.lineTo(256*s,172*s),n.stroke(),D(.55);break;case"boot":{n.font=`700 ${78*s}px Fredoka, 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("STASH",e/2,t*.42),n.lineWidth=6*s,dn(n,e*.25,t*.62,e*.5,24*s,12*s),n.stroke(),dn(n,e*.25+6*s,t*.62+6*s,Math.max(1,(e*.5-12*s)*Lt(i.progress,0,1)),12*s,6*s),n.fill();break}case"charge":{let v=e*.3,I=t*.28,z=e*.36,W=t*.44;n.lineWidth=14*s,dn(n,v,I,z,W,22*s),n.stroke(),n.fillRect(v+z+8*s,I+W*.32,18*s,W*.36),dn(n,v+18*s,I+18*s,Math.max(1,(z-36*s)*Lt(i.progress,0,1)),W-36*s,10*s),n.fill(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.moveTo(e*.5+6*s,I+26*s),n.lineTo(e*.45,t*.52),n.lineTo(e*.5,t*.52),n.lineTo(e*.48,I+W-26*s),n.lineTo(e*.56,t*.46),n.lineTo(e*.51,t*.46),n.closePath(),n.fill();break}case"robot":p(h,u,()=>{dn(n,-36*s,-26*s,72*s,52*s,12*s),n.fill()}),p(f,u,()=>{dn(n,-36*s,-26*s,72*s,52*s,12*s),n.fill()}),dn(n,d-64*s,g-6*s,128*s,20*s,8*s),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",[-22,0,22].forEach(v=>n.fillRect(d+(v-3)*s,g-8*s,6*s,24*s)),n.restore();break;case"calm":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.arc(v,u-14*s,36*s,Math.PI*.15,Math.PI*.85),n.stroke()}),b(36,22,16,g+4*s),w(.38);break;case"smirk":p(h,u+6*s,()=>m(0,0,32*s)),p(f,u+6*s,()=>m(0,0,32*s)),n.lineWidth=13*s,n.beginPath(),n.moveTo(f-40*s,u-48*s),n.quadraticCurveTo(f,u-74*s,f+42*s,u-52*s),n.stroke(),n.lineWidth=18*s,n.beginPath(),n.moveTo(d-52*s,g+14*s),n.quadraticCurveTo(d+10*s,g+30*s,d+58*s,g-14*s),n.stroke(),w(.3);break;case"tongue":p(h,u,()=>m(0,0,32*s)),n.lineWidth=18*s,n.beginPath(),n.moveTo(f-34*s,u-18*s),n.lineTo(f+30*s,u),n.lineTo(f-34*s,u+18*s),n.stroke(),_(58,62),n.save(),n.shadowBlur=0,n.fillStyle="#fb7185",n.beginPath(),n.ellipse(d+14*s,g+30*s,24*s,26*s,0,0,Math.PI*2),n.fill(),n.strokeStyle="#be123c",n.lineWidth=4*s,n.beginPath(),n.moveTo(d+14*s,g+14*s),n.lineTo(d+14*s,g+38*s),n.stroke(),n.restore(),w(.45);break;case"kawaii":n.lineWidth=20*s,n.beginPath(),n.moveTo(h-32*s,u-30*s),n.lineTo(h+26*s,u),n.lineTo(h-32*s,u+30*s),n.stroke(),n.beginPath(),n.moveTo(f+32*s,u-30*s),n.lineTo(f-26*s,u),n.lineTo(f+32*s,u+30*s),n.stroke(),n.lineWidth=14*s,n.beginPath(),n.moveTo(d-40*s,g),n.quadraticCurveTo(d-20*s,g+30*s,d,g+2*s),n.quadraticCurveTo(d+20*s,g+30*s,d+40*s,g),n.stroke(),w(.7);break;case"shy":p(h-10*s,u+20*s,()=>m(0,0,31*s)),p(f-10*s,u+20*s,()=>m(0,0,31*s)),n.lineWidth=12*s,n.beginPath(),n.moveTo(d-30*s,g+14*s),n.quadraticCurveTo(d-15*s,g+4*s,d,g+14*s),n.quadraticCurveTo(d+15*s,g+24*s,d+30*s,g+14*s),n.stroke(),w(.8),n.save(),n.shadowBlur=0,n.strokeStyle="rgba(251,113,133,0.9)",n.lineWidth=5*s,[70,92,114,398,420,442].forEach(v=>{n.beginPath(),n.moveTo(v*s+l*.5,228*s+c*.5),n.lineTo((v-10)*s+l*.5,252*s+c*.5),n.stroke()}),n.restore();break;case"heart":{let v=(z,W,R)=>{n.beginPath(),n.moveTo(z,W+R*.9),n.bezierCurveTo(z-R*1.6,W-R*.1,z-R*.9,W-R*1.3,z,W-R*.45),n.bezierCurveTo(z+R*.9,W-R*1.3,z+R*1.6,W-R*.1,z,W+R*.9),n.fill()};n.save(),n.fillStyle="#fb7185",n.shadowColor="#fb7185";let I=1+Math.sin((i.t||0)*7)*.06;p(h,u,()=>v(0,0,44*s*I)),p(f,u,()=>v(0,0,44*s*I)),n.restore(),_(54,70);break}case"star":{let v=(z,W,R,B)=>{n.beginPath();for(let H=0;H<10;H++){let Y=H/10*Math.PI*2-Math.PI/2,Q=H%2?B:R;n.lineTo(z+Math.cos(Y)*Q,W+Math.sin(Y)*Q)}n.closePath(),n.fill()};n.save(),n.fillStyle="#fde047",n.shadowColor="#fde047";let I=Math.sin((i.t||0)*3)*.12;[h,f].forEach(z=>p(z,u,()=>{n.rotate(I),v(0,0,52*s,22*s)})),n.restore(),_(60,80),w(.4);break}case"sparkle":p(h,u,()=>{m(0,0,56*s),U(-18,-20,17),U(16,18,8)}),p(f,u,()=>{m(0,0,56*s),U(-18,-20,17),U(16,18,8)}),n.lineWidth=14*s,n.beginPath(),n.arc(d,g+8*s,16*s,0,Math.PI*2),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="rgba(255,255,255,0.9)",[[70,80,12],[450,70,10],[440,270,8]].forEach(([v,I,z])=>{let W=.6+.4*Math.abs(Math.sin((i.t||0)*4+v));n.beginPath(),n.moveTo(v*s,(I-z*1.8*W)*s),n.lineTo((v+z*.4)*s,I*s),n.lineTo(v*s,(I+z*1.8*W)*s),n.lineTo((v-z*.4)*s,I*s),n.closePath(),n.fill(),n.beginPath(),n.moveTo((v-z*1.8*W)*s,I*s),n.lineTo(v*s,(I+z*.4)*s),n.lineTo((v+z*1.8*W)*s,I*s),n.lineTo(v*s,(I-z*.4)*s),n.closePath(),n.fill()}),n.restore(),w(.5);break;case"money":n.save(),n.fillStyle="#fbbf24",n.shadowColor="#fbbf24",n.font=`800 ${128*s}px -apple-system, 'Helvetica Neue', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",[h,f].forEach(v=>p(v,u+6*s,()=>n.fillText("\xA3",0,0))),n.restore(),_(70,86),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.fillRect(d-64*s,g-8*s,128*s,10*s),n.restore();break;case"sip":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.arc(v,u-10*s,34*s,Math.PI*.18,Math.PI*.82),n.stroke()}),n.beginPath(),n.ellipse(d-20*s,g+6*s,15*s,12*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d-20*s,g+6*s,6*s,5*s,0,0,Math.PI*2),n.fill(),n.restore(),w(.6);break;case"content":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.arc(v,u+18*s,36*s,Math.PI*1.15,Math.PI*1.85),n.stroke()}),b(40,26,16,g+4*s),w(.7);break;case"yawn":n.lineWidth=14*s,[h,f].forEach(v=>{n.beginPath(),n.moveTo(v-36*s,u+4*s),n.quadraticCurveTo(v,u+18*s,v+36*s,u+4*s),n.stroke()}),n.beginPath(),n.ellipse(d,g+14*s,30*s,40*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d,g+16*s,19*s,28*s,0,0,Math.PI*2),n.fill(),n.restore();break;case"surprised":p(h,u-6*s,()=>{m(0,0,40*s),U(-12,-14,11)}),p(f,u-6*s,()=>{m(0,0,40*s),U(-12,-14,11)}),n.lineWidth=14*s,n.beginPath(),n.ellipse(d,g+12*s,20*s,26*s,0,0,Math.PI*2),n.stroke();break;case"angry":n.lineWidth=17*s,n.beginPath(),n.moveTo(h-46*s,u-44*s),n.lineTo(h+36*s,u-12*s),n.moveTo(f+46*s,u-44*s),n.lineTo(f-36*s,u-12*s),n.stroke(),[h,f].forEach(v=>{n.beginPath(),n.arc(v,u+8*s,30*s,0,Math.PI),n.closePath(),n.fill()}),n.lineWidth=18*s,n.beginPath(),n.moveTo(d-50*s,g+26*s),n.quadraticCurveTo(d,g-18*s,d+50*s,g+26*s),n.stroke();break;case"pant":n.lineWidth=16*s,[h,f].forEach((v,I)=>{let z=I?-1:1;n.beginPath(),n.moveTo(v-30*s*z,u-16*s),n.lineTo(v+18*s*z,u+4*s),n.lineTo(v-30*s*z,u+22*s),n.stroke()}),n.beginPath(),n.ellipse(d,g+14*s,26*s,22*s+Math.sin((i.t||0)*12)*6*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d,g+16*s,15*s,12*s+Math.sin((i.t||0)*12)*4*s,0,0,Math.PI*2),n.fill(),n.fillStyle="#7dd3fc",n.beginPath(),n.moveTo(452*s,56*s),n.quadraticCurveTo(474*s,92*s,452*s,100*s),n.quadraticCurveTo(430*s,92*s,452*s,56*s),n.fill(),n.restore(),w(.7);break;case"stuffed":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.arc(v,u+18*s,34*s,Math.PI*1.15,Math.PI*1.85),n.stroke()}),n.lineWidth=12*s,n.beginPath(),n.ellipse(d,g+8*s,13*s,15*s,0,0,Math.PI*2),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="rgba(251,113,133,0.75)",n.beginPath(),n.ellipse(96*s,236*s,48*s,30*s,0,0,Math.PI*2),n.ellipse(416*s,236*s,48*s,30*s,0,0,Math.PI*2),n.fill(),n.restore();break;case"buzzed":{let v=Math.sin((i.t||0)*61)*4*s,I=Math.cos((i.t||0)*53)*3*s;[h,f].forEach(z=>{n.lineWidth=12*s,n.beginPath(),n.arc(z+v,u+I,46*s,0,Math.PI*2),n.stroke(),m(z+v*2,u+I*2,13*s)}),n.lineWidth=12*s,n.beginPath();for(let z=0;z<=8;z++){let W=d-56*s+z*14*s,R=g+8*s+(z%2?-9:9)*s;z?n.lineTo(W,R):n.moveTo(W,R)}n.stroke();break}case"matrix":{let v=i.t||0,I=(pe,q)=>{let ie=Math.sin(pe*127.1+q*311.7)*43758.5453;return ie-Math.floor(ie)};n.save(),n.shadowBlur=0,n.font=`700 ${20*s}px 'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Noto Sans JP', monospace`,n.textAlign="center",n.textBaseline="middle";let z=22*s,W=Math.ceil(e/z),R=Math.ceil(t/z)+1,B=Math.floor(v*9);for(let pe=0;pe<W;pe++){let q=5+I(pe,1)*7,ie=5+Math.floor(I(pe,2)*8),Ee=(v*q+I(pe,3)*40)%(R+ie);for(let Re=0;Re<ie;Re++){let Ae=Math.floor(Ee)-Re;Ae<0||Ae>=R||(n.globalAlpha=Re===0?.7:.42*(1-Re/ie),n.fillStyle=Re===0?"#bbf7d0":"#16a34a",n.save(),n.translate(pe*z+z/2,Ae*z),n.scale(-1,1),n.fillText(no[Math.floor(I(pe*31+Ae,B+(Re?0:7))*no.length)],0,0),n.restore())}}n.restore(),n.globalAlpha=1;let H=Math.floor(v*6),Y=I(H,9)<.45,Q=I(H,10)<.12,$=Y?(I(H,11)-.5)*(Q?120:44)*s:0,re=Y?(I(H,12)-.5)*(Q?60:22)*s:0,ae=(pe,q,ie)=>{n.save(),n.translate(pe,q),n.fillStyle=ie,n.strokeStyle=ie;let Ee=I(H,13)<.2;[h,f].forEach(Re=>p(Re,u,()=>{Ee?n.fillRect(-32*s,-32*s,64*s,64*s):m(0,0,36*s)})),b(52,42,20),n.restore()};if(Y&&(n.save(),n.globalCompositeOperation="lighter",n.shadowBlur=0,ae($-9*s,re,"rgba(248,113,113,0.75)"),ae($+9*s,re,"rgba(34,211,238,0.75)"),n.restore()),ae($,re,o),Y){let pe=2+Math.floor(I(H,14)*3);for(let q=0;q<pe;q++){let ie=I(H,20+q)*t,Ee=(8+I(H,30+q)*30)*s,Re=(I(H,40+q)-.5)*90*s;n.drawImage(n.canvas,0,ie,e,Ee,Re,ie,e,Ee)}}break}case"strain":{let v=1+Math.sin((i.t||0)*30)*.04;n.lineWidth=21*s,[h,f].forEach((I,z)=>{let W=z?-1:1;n.beginPath(),n.moveTo(I-38*s*W,u-26*s*v),n.lineTo(I+20*s*W,u+2*s),n.lineTo(I-38*s*W,u+28*s*v),n.stroke()}),n.lineWidth=12*s,dn(n,d-62*s,g-14*s,124*s,50*s,18*s),n.stroke(),n.save(),n.shadowBlur=0,n.globalAlpha=.9,dn(n,d-56*s,g-8*s,112*s,38*s,14*s),n.fill(),n.globalAlpha=1,n.fillStyle="#0b1220",n.fillRect(d-56*s,g+9*s,112*s,4*s),[-28,0,28].forEach(I=>n.fillRect(d+(I-2)*s,g-8*s,4*s,38*s)),n.restore(),w(.85),n.save(),n.shadowBlur=0,n.strokeStyle="rgba(248,113,113,0.9)",n.lineWidth=7*s,[[60,70,-1],[452,70,1]].forEach(([I,z,W])=>{for(let R=0;R<3;R++)n.beginPath(),n.moveTo((I+W*R*4)*s,(z+R*22)*s),n.lineTo((I+W*(26+R*4))*s,(z+R*22-8)*s),n.stroke()}),n.restore();break}case"puff":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.moveTo(v-40*s,u+4*s),n.quadraticCurveTo(v,u-18*s,v+40*s,u+4*s),n.stroke()}),n.lineWidth=14*s,n.beginPath(),n.moveTo(d-22*s,g+10*s),n.lineTo(d+22*s,g+10*s),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="rgba(251,113,133,0.8)",n.beginPath(),n.ellipse(104*s,236*s,56*s,40*s,0,0,Math.PI*2),n.ellipse(408*s,236*s,56*s,40*s,0,0,Math.PI*2),n.fill(),n.strokeStyle=o,n.lineWidth=8*s,n.beginPath(),n.arc(104*s,236*s,56*s,Math.PI*.75,Math.PI*1.25),n.stroke(),n.beginPath(),n.arc(408*s,236*s,56*s,-Math.PI*.25,Math.PI*.25),n.stroke(),n.restore();break;case"focus":[h,f].forEach((v,I)=>{let z=I?-1:1;n.save(),n.beginPath(),n.moveTo(v-50*s,u-12*s-z*10*s),n.lineTo(v+50*s,u-12*s+z*10*s),n.lineTo(v+50*s,u+60*s),n.lineTo(v-50*s,u+60*s),n.closePath(),n.clip(),p(v,u+6*s,()=>m(0,0,34*s)),n.restore(),n.lineWidth=15*s,n.beginPath(),n.moveTo(v-46*s,u-22*s-z*12*s),n.lineTo(v+40*s,u-22*s+z*12*s),n.stroke()}),n.lineWidth=16*s,n.beginPath(),n.moveTo(d-34*s,g+14*s),n.quadraticCurveTo(d,g+6*s,d+34*s,g+14*s),n.stroke(),w(.5);break;case"phew":n.lineWidth=18*s,[h,f].forEach(v=>{n.beginPath(),n.arc(v,u+18*s,36*s,Math.PI*1.15,Math.PI*1.85),n.stroke()}),n.beginPath(),n.ellipse(d,g+14*s,22*s,26*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d,g+16*s,12*s,16*s,0,0,Math.PI*2),n.fill(),n.restore(),w(.75);break;default:p(h,u,()=>m(0,0,36*s)),p(f,u,()=>m(0,0,36*s)),b(52,42,20),w()}if(n.restore(),i.tired&&yb(n,e,i),i.sweat>.05&&i.expr!=="off"){n.save(),n.shadowBlur=0;let v=Math.min(4,1+Math.floor(i.sweat*4));for(let I=0;I<v;I++){let z=I%2?1:-1,W=.32+.11*I,R=((i.t||0)*W+I*.37)%1,B=(256+z*(196+(I>>1)*26))*s,H=(28+R*250)*s,Y=(9+3*i.sweat)*s,Q=Math.min(1,1.6-R*1.6)*Math.min(1,i.sweat*3);n.globalAlpha=Q,n.strokeStyle="rgba(186,230,253,0.35)",n.lineWidth=4*s,n.beginPath(),n.moveTo(B,H-Y*4),n.lineTo(B,H-Y),n.stroke(),n.fillStyle="#7dd3fc",n.beginPath(),n.moveTo(B,H-Y*1.9),n.quadraticCurveTo(B+Y*1.1,H-Y*.2,B,H+Y),n.quadraticCurveTo(B-Y*1.1,H-Y*.2,B,H-Y*1.9),n.fill(),n.fillStyle="rgba(255,255,255,0.9)",n.beginPath(),n.arc(B-Y*.3,H-Y*.1,Y*.28,0,7),n.fill()}n.restore()}i.crt&&(n.save(),n.globalAlpha=Math.min(1,i.crt*2)*(1-Math.max(0,i.crt-.85)*6),n.fillStyle="#e2e8f0",n.fillRect(e*.1,t/2-2*s,e*.8*(i.crt>.8?Math.max(0,1-(i.crt-.8)*5):1),4*s),n.restore()),n.shadowBlur=0;let M=n.createLinearGradient(0,0,e*.55,t*.7);M.addColorStop(0,"rgba(255,255,255,0.07)"),M.addColorStop(.5,"rgba(255,255,255,0)"),n.fillStyle=M,n.fillRect(0,0,e,t),n.fillStyle="rgba(255,255,255,0.022)";for(let v=0;v<t;v+=6*s)n.fillRect(0,v,e,2*s);n.restore()}var vt=se(Mt),mn=se(vt),yi=.26,Wu=se(mn,0,yi,0),tr=[-1,1].map(n=>{let e=se(Wu,n*.14,-yi,0);O(new Xi(.1,.14,6,18),De.leg,e,"leg").position.y=.2;let t=O(new je(.12,32,20),De.leg,e,"leg");t.position.set(0,.065,.03),t.scale.set(1,.62,1.25);let i=O(new ke(.112,.118,.026,32),ee("#334155",{roughness:.85,clearcoat:0}),e,"leg");return i.position.set(0,.016,.03),i.scale.z=1.25,e}),c0=se(mn);[-1,1].forEach(n=>{let e=O(new je(1,24,16),De.shade,c0,"leg");e.position.set(n*.2,.07,.08),e.scale.set(.16,.085,.19)});var dt=se(mn),_i=O(new He(.8,.6,.62,5,cn),De.shell,dt,"body");_i.position.y=Jn;var h0=O(new He(.805,.2,.625,4,.09),De.shade,dt,"body");h0.position.y=.26;h0.scale.set(1,1,1);var Xu=O(new He(.26,.055,.06,2,.025),De.dark,dt,"slot");Xu.position.set(0,.63,rr($t,cn,0,.63-Jn)-.018);var _c=O(new je(.07,24,16),De.led,dt,"body");_c.position.set(0,.44,.305);_c.scale.z=.45;var mt=O(new He(.8,.6,.62,6,cn),De.sleeve,dt,"body");mt.position.y=Jn;mt.scale.set(1.045,1.035,1.06);mt.visible=!1;var aa=new Hn(new x(0,1,0),-nc);Tn.localClippingEnabled=!0;var _u=(()=>{let n=Math.abs(nc-Jn)-($t[1]-cn),e=Math.sqrt(cn*cn-n*n),t=($t[0]-cn+e)*1.05,i=($t[2]-cn+e)*1.066,s=e*1.05,r=new In;r.moveTo(-t+s,-i),r.lineTo(t-s,-i),r.absarc(t-s,-i+s,s,-Math.PI/2,0),r.lineTo(t,i-s),r.absarc(t-s,i-s,s,0,Math.PI/2),r.lineTo(-t+s,i),r.absarc(-t+s,i-s,s,Math.PI/2,Math.PI),r.lineTo(-t,-i+s),r.absarc(-t+s,-i+s,s,Math.PI,Math.PI*1.5);let o=r.getSpacedPoints(120).map(l=>new x(l.x,nc+.006,l.y));o.pop();let a=O(new Gr(new ms(o,!0),160,.018,8,!0),vs("#ffffff",{roughness:.8,clearcoat:.04}),dt,"body");return a.visible=!1,a})();function u0(n){let e=se(mn,n*.45,.6,0),t=O(new Xi(.074,.12,8,20),De.sleeve,e,"arm");t.position.y=-.095;let i=se(e,0,-.19,0),s=O(new Xi(.068,.1,8,20),De.fore,i,"arm");s.position.y=-.085;let r=se(i,0,-.13,0),o=se(i,0,-.205,0),a=se(o),l=se(a);l.scale.x=n;let c=O(new je(1,32,22),De.shade,l,"arm");c.scale.set(.078,.084,.064);let h=O(new je(1,24,16),De.shade,l,"arm");h.scale.set(.05,.03,.045),h.position.set(.02,.05,-.01);let f=se(l);f.rotation.order="YXZ",[0,1,2].forEach(()=>O(new Ut,De.shade,f,"arm"));let u=se(l);O(new Xi(.024,.036,6,14),De.shade,u,"arm").position.y=-.026;let d=se(l),g=se(d);g.scale.x=n;let y={g:e,elbow:i,upper:t,fore:s,hand:o,handUp:a,side:l,palm:c,fingers:f,thumb:u,holdIn:d,holdFix:g,wrist:r,s:n,grip:"",upright:0};return Sn(y,"open"),y}var vu=new Map,Wx=new Xi(.02,.05,6,14);function Ap(n,e,t=.022){let i=n.toFixed(3)+":"+e.toFixed(2)+":"+t;return vu.has(i)||vu.set(i,new Kt(n,t,12,24,e)),vu.get(i)}function Sn(n,e,t=.09,i={}){let s=[e,t,i.dz,i.dy,i.dt,i.w,i.h,i.rf].join(":");if(n.grip===s)return;n.grip=s;let r=n.fingers,o=n.thumb,a=n.holdIn;r.rotation.set(0,0,0),r.position.set(0,0,0),r.scale.set(1,1,1),o.rotation.set(0,0,0),o.position.set(0,0,0),a.position.set(0,0,0),a.rotation.set(0,0,0);let l=r.children,c=(h,f,u,d,g)=>l.forEach((y,p)=>{y.geometry=Ap(h+(g?g[p]:0),f[p],d),y.position.set(0,0,u[p]),y.rotation.set(0,0,0)});if(e==="wrap"){let h=new x(.005,-.005,t+.045+(i.dz||0));c(t+.016,[Math.PI*.8,Math.PI*.86,Math.PI*.72],[-.036,.002,.04],.022,i.rf),r.rotation.set(Math.PI/2,Math.PI*.32,0),r.position.copy(h);let f=Math.PI*.74,u=t+.026+(i.dt||0);o.position.set(h.x+Math.cos(f)*u,h.y+.03,h.z+Math.sin(f)*u),o.rotation.set(.35,0,-.5),a.position.copy(h)}else if(e==="flat"){let h=i.w||.13,f=i.t||.018,u=new x(0,0,.064+f/2+(i.dz||0)),d=f/2+.017;c(d,[Math.PI*1.08,Math.PI*1.12,Math.PI*1.02],[-.036,.002,.04],.02),r.rotation.set(Math.PI/2,Math.PI/2,0),r.position.set(u.x+h/2-d+.022,u.y,u.z),o.position.set(u.x-h/2-.006,u.y+.035,u.z+.004),o.rotation.set(0,0,.18),a.position.copy(u)}else if(e==="cradle"){let h=i.h||.12;c(.05,[Math.PI*.42,Math.PI*.46,Math.PI*.4],[-.034,0,.034],.021),r.rotation.set(Math.PI/2,-Math.PI*.5,0),r.position.set(0,.03,.03),o.position.set(-.06,.05,.02),o.rotation.set(.2,0,.5),a.position.set(0,.084+h,.01)}else if(e==="peace")l.forEach((h,f)=>{f<2?(h.geometry=Wx,h.position.set(f?.024:-.022,.118,.012),h.rotation.set(-.12,0,f?-.22:.24)):(h.geometry=Ap(.026,Math.PI*1.25,.02),h.position.set(.035,.03,.052),h.rotation.set(0,Math.PI/2,0))}),o.position.set(-.03,.03,.06),o.rotation.set(1,0,-1.4);else if(e==="fist"){let h=new x(0,-.01,.05);c(.026,[Math.PI*1.3,Math.PI*1.35,Math.PI*1.2],[-.032,0,.032],.02),r.rotation.set(Math.PI/2,Math.PI*.42,0),r.position.copy(h),o.position.set(-.045,.035,.07),o.rotation.set(1,0,-1.3),a.position.copy(h)}else e==="pinch"?(c(.04,[Math.PI*.62,Math.PI*.55,Math.PI*.45],[-.026,0,.026],.02),r.rotation.set(0,Math.PI/2,Math.PI*.12),r.position.set(0,.04,.05),o.position.set(-.05,.05,.05),o.rotation.set(.2,0,-2.4),a.position.set(0,.09+(i.dy||0),.06)):(c(.045,[Math.PI*.45,Math.PI*.5,Math.PI*.42],[-.034,0,.034],.021),r.rotation.set(0,0,-Math.PI*.22),r.position.set(.012,-.03,0),o.position.set(-.055,0,.035),o.rotation.set(.4,0,-.75))}var sn=u0(-1),St=u0(1),ri=se(mn,0,.74,0),ut=se(ri,0,.5,0),vc=O(new He(1.28,1.08,1,7,Yn),De.shell,ut,"head"),f0=O(new He(1.12,1.08,.98,7,mc),De.shell,ut,"head"),qu=O(bs(1,.68,0,0,gi,Yn,.004),yc,ut,"head"),Yu=O(bs(.76,.5,0,-.03,Gu,mc,.004),yc,ut,"head");qu.castShadow=Yu.castShadow=!1;var Au=new ni({color:0,emissive:new ge("#34d399"),emissiveIntensity:1.4,roughness:.4}),xc=[-1,1].map(n=>{let e=O(new je(.135,32,20),De.shade,ut,"head");e.position.set(n*.655,-.02,0),e.scale.set(.55,1,1);let t=O(new Kt(.075,.012,10,36),Au,e,"head");return t.rotation.y=Math.PI/2,t.position.x=n*.118,t.scale.set(1/.55*.55,1,1),t.castShadow=!1,e}),co=se(ut,0,.5,0),na=O(new ke(.026,.032,.28,14),De.shade,co,"antenna");na.position.y=.14;var to=O(new je(.066,24,16),De.led,co,"antenna");to.position.y=.3;var d0=tt(128,128,fc([[0,"rgba(255,255,255,1)"],[.25,"rgba(255,255,255,0.45)"],[1,"rgba(255,255,255,0)"]])),Ss=new Bs(new ks({map:d0,color:3462041,transparent:!0,depthWrite:!1,blending:wi,opacity:.9}));Ss.scale.setScalar(.5);Ss.userData.noHit=!0;to.add(Ss);var nr=new Bs(Ss.material.clone());nr.scale.setScalar(.42);nr.userData.noHit=!0;nr.position.z=.06;_c.add(nr);var ha=new Xs(3462041,.9,2.2,2);ha.position.set(0,-.05,.85);ut.add(ha);var p0=se(ut,0,.54,0),ia=se(ut,0,.02,.5),m0=se(ut),Qs=se(dt),Rp=se(dt),Cp=se(dt),Di=se(ut,.27,.12,.42);{let n=[new x(0,0,0),new x(.05,.16,.03),new x(-.02,.34,.05),new x(.07,.52,.04),new x(.16,.66,.02)],e=new ms(n);O(new Gr(e,40,.022,8),ee("#16a34a",{roughness:.6}),Di,"plant");let t=(r,o,a,l)=>{let c=e.getPoint(r),h=O(new je(1,18,12),ee(l,{roughness:.5}),Di,"plant");h.position.copy(c),h.scale.set(.13*a,.045*a,.06*a),h.rotation.set(.2,0,o),h.translateX(.1*a*Math.sign(o))};t(.3,.6,1,"#22c55e"),t(.52,-.7,.9,"#4ade80"),t(.74,.5,.8,"#22c55e");let i=e.getPoint(1),s=se(Di,i.x,i.y,i.z);for(let r=0;r<6;r++){let o=r/6*Math.PI*2,a=O(new je(.055,16,12),ee("#f9a8d4",{roughness:.5,sheen:1,sheenColor:new ge("#fff")}),s,"plant");a.position.set(Math.cos(o)*.065,Math.sin(o)*.065,0),a.scale.z=.5}O(new je(.04,16,12),ee("#fde047",{roughness:.6}),s,"plant").position.z=.02,s.rotation.x=-.4}Di.scale.setScalar(.001);Di.visible=!1;var ua=se(Mt);{let n=ee("#22c55e",{roughness:.7,clearcoat:0}),e=ee("#16a34a",{roughness:.7,clearcoat:0});for(let t=0;t<26;t++){let i=fe(0,Math.PI*2),s=fe(.38,1.05),r=se(ua,Math.cos(i)*s-.15,0,Math.sin(i)*s*.8);for(let o=0;o<3;o++){let a=O(new qi(.018,fe(.08,.17),5),o%2?n:e,r);a.position.set(fe(-.03,.03),.05,fe(-.03,.03)),a.rotation.z=fe(-.4,.4),a.rotation.x=fe(-.3,.3)}if(t%6===0){let o=O(new je(.022,10,8),ee("#f8fafc"),r);o.position.set(0,.14,0),O(new je(.01,8,6),ee("#fde047"),o).position.z=.016}}}ua.scale.setScalar(.001);ua.visible=!1;function Hl(n,e,t=512,i=256,s){return tt(t,i,(r,o,a)=>{r.fillStyle=n,r.fillRect(0,0,o,a),e&&e(r,o,a)},s?{repeat:s}:{})}var g0=(n,e,t,i,s="\xA3")=>{n.fillStyle="#fbbf24",n.beginPath(),n.arc(e,t,i,0,7),n.fill(),n.strokeStyle="#b45309",n.lineWidth=i*.12,n.beginPath(),n.arc(e,t,i*.72,0,7),n.stroke(),n.fillStyle="#92400e",n.font=`800 ${i*1.1}px 'DM Sans', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText(s,e,t+i*.06)},Xx=(n,e,t)=>{n.fillStyle="#1e3a8a";for(let i=t*.06;i<t;i+=t/5.2)n.fillRect(0,i,e,t/14)},qx=(n,e,t)=>{let i=fa(7);for(let s=0;s<26;s++){let r=i()*e,o=i()*t,a=10+i()*14;n.fillStyle="#15803d",n.beginPath(),n.ellipse(r+a,o+a*.6,a*.9,a*.35,.6,0,7),n.fill(),n.fillStyle=s%3?"#fde68a":"#fff7ed";for(let l=0;l<5;l++){let c=l/5*Math.PI*2;n.beginPath(),n.arc(r+Math.cos(c)*a*.55,o+Math.sin(c)*a*.55,a*.45,0,7),n.fill()}n.fillStyle="#ea580c",n.beginPath(),n.arc(r,o,a*.28,0,7),n.fill()}};function fa(n){return()=>{n|=0,n=n+1831565813|0;let e=Math.imul(n^n>>>15,1|n);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296}}var no="\uFF71\uFF72\uFF73\uFF74\uFF75\uFF76\uFF77\uFF78\uFF79\uFF7A\uFF7B\uFF7C\uFF7D\uFF7E\uFF7F\uFF80\uFF81\uFF82\uFF83\uFF84\uFF85\uFF86\uFF87\uFF88\uFF89\uFF8A\uFF8B\uFF8C\uFF8D\uFF8E\uFF8F\uFF90\uFF91\uFF92\uFF93\uFF94\uFF95\uFF96\uFF97\uFF98\uFF99\uFF9A\uFF9B\uFF9C\uFF9D0123456789\xA3$";function y0(n,e,t,i={}){let s=tt(n,e,d=>{d.fillStyle="#000",d.fillRect(0,0,n,e)},i.repeat?{repeat:i.repeat}:{}),r=s.image,o=r.getContext("2d"),a=Math.floor(n/t),l=Math.ceil(e/t),c=fa(i.seed||17),h=Array.from({length:a},()=>({y:-c()*l,v:.5+c()*.9})),f=0,u=d=>{if(f+=d,f<1/18)return;let g=f;f=0,o.fillStyle=`rgba(0,0,0,${i.fade??.16})`,o.fillRect(0,0,n,e),o.font=`700 ${t*.92}px 'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Noto Sans JP', 'MS Gothic', monospace`,o.textAlign="center",o.textBaseline="middle",h.forEach((y,p)=>{let m=Math.floor(y.y);y.y+=y.v*g*18*(i.speed||1);let b=Math.floor(y.y);if(b<0||b===m)return;let _=p*t+t/2,E=b*t+t/2,U=no[Math.floor(Math.random()*no.length)];o.save(),o.translate(_,E-t),o.scale(-1,1),o.fillStyle=i.tail||"#16a34a",o.fillText(U,0,0),o.restore(),o.save(),o.translate(_,E),o.scale(-1,1),o.fillStyle=i.head||"#dcfce7",o.fillText(no[Math.floor(Math.random()*no.length)],0,0),o.restore(),b>l+4&&Math.random()<.08&&(y.y=-Math.random()*6,y.v=.5+Math.random()*.9)}),s.needsUpdate=!0};for(let d=0;d<90;d++)u(1/17);return{tex:s,step:u}}var _0=y0(256,256,16,{seed:1,fade:.14}),ir={tee:{base:"#10b981",sleeve:"#10b981",hem:"#047857",front:(n,e,t)=>g0(n,e*.5,t*.46,t*.2)},stripes:{base:"#f8fafc",sleeve:"#f8fafc",hem:"#1e3a8a",all:Xx},hawaiian:{base:"#f97316",sleeve:"#f97316",hem:"#c2410c",all:qx,front:(n,e,t)=>{n.fillStyle="rgba(0,0,0,0.12)",n.fillRect(e*.495,0,e*.012,t),n.fillStyle="#fff7ed",[.25,.5,.75].forEach(i=>{n.beginPath(),n.arc(e*.52,t*i,7,0,7),n.fill()})}},hoodie:{base:"#64748b",sleeve:"#64748b",long:!0,hem:"#475569",front:(n,e,t)=>{n.fillStyle="#4b5a70",n.beginPath(),n.moveTo(e*.3,t*.95),n.lineTo(e*.34,t*.55),n.lineTo(e*.66,t*.55),n.lineTo(e*.7,t*.95),n.closePath(),n.fill(),n.strokeStyle="#f1f5f9",n.lineWidth=7,n.lineCap="round",n.beginPath(),n.moveTo(e*.45,0),n.lineTo(e*.44,t*.34),n.moveTo(e*.55,0),n.lineTo(e*.56,t*.3),n.stroke()}},varsity:{base:"#1e3a8a",sleeve:"#f1f5f9",long:!0,hem:"#f8fafc",front:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.42}px Fredoka, 'DM Sans', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("S",e*.32,t*.42),[.2,.42,.64].forEach(i=>{n.beginPath(),n.arc(e*.56,t*i,8,0,7),n.fill()}),n.fillRect(0,t*.86,e,t*.04),n.fillRect(0,t*.93,e,t*.04)},all:(n,e,t)=>{n.fillStyle="#f8fafc",n.fillRect(0,t*.86,e,t*.04),n.fillRect(0,t*.93,e,t*.04)}},puffer:{base:"#0ea5e9",sleeve:"#0ea5e9",long:!0,hem:"#0369a1",puffy:!0,extra:"puffer_collar",all:(n,e,t)=>{for(let i=0;i<t;i+=t/6){let s=n.createLinearGradient(0,i,0,i+t/6);s.addColorStop(0,"rgba(255,255,255,0.18)"),s.addColorStop(.55,"rgba(255,255,255,0)"),s.addColorStop(1,"rgba(0,0,0,0.22)"),n.fillStyle=s,n.fillRect(0,i,e,t/6)}},front:(n,e,t)=>{n.fillStyle="#e2e8f0",n.fillRect(e*.495,0,e*.012,t)}},denim:{base:"#3b6ea5",sleeve:"#3b6ea5",long:!0,hem:"#284f78",all:(n,e,t)=>{n.strokeStyle="rgba(255,255,255,0.08)",n.lineWidth=2;for(let i=-t;i<e;i+=6)n.beginPath(),n.moveTo(i,0),n.lineTo(i+t,t),n.stroke()},front:(n,e,t)=>{n.strokeStyle="#f59e0b",n.setLineDash([6,5]),n.lineWidth=3,[[.28,.25],[.6,.25]].forEach(([i,s])=>{n.strokeRect(e*i,t*s,e*.12,t*.2)}),n.beginPath(),n.moveTo(e*.5,0),n.lineTo(e*.5,t),n.stroke(),n.setLineDash([]),n.fillStyle="#d1d5db",[.2,.45,.7].forEach(i=>{n.beginPath(),n.arc(e*.52,t*i,6,0,7),n.fill()})}},football:{base:"#16a34a",sleeve:"#f8fafc",hem:"#f8fafc",all:(n,e,t)=>{n.fillStyle="#15803d";for(let i=0;i<e;i+=40)n.fillRect(i,0,20,t)},front:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.55}px -apple-system, Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("10",e*.5,t*.5)},back:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.25}px -apple-system, Arial`,n.textAlign="center",n.fillText("STASH",e/2,t*.3),n.font=`800 ${t*.5}px -apple-system, Arial`,n.fillText("10",e/2,t*.75)}},tiedye:{base:"#f472b6",sleeve:"#f472b6",hem:"#be185d",all:(n,e,t)=>{let i=["#f472b6","#fde047","#60a5fa","#a78bfa","#34d399"];for(let s=Math.max(e,t);s>0;s-=18){n.fillStyle=i[Math.floor(s/18)%i.length],n.beginPath();for(let r=0;r<Math.PI*2;r+=.1){let o=s+Math.sin(r*6+s*.05)*10;n.lineTo(e/2+Math.cos(r)*o,t*.45+Math.sin(r)*o*.8)}n.fill()}}},founderjacket:{base:"#6b4226",sleeve:"#6b4226",long:!0,hem:"#4a2c18",extra:"founder_collar",leather:!0,open:.13,all:(n,e,t)=>{let i=fa(11);for(let s=0;s<2600;s++)n.fillStyle=i()<.5?"rgba(255,236,214,0.05)":"rgba(40,20,8,0.28)",n.fillRect(i()*e,i()*t,1.5,1.5);n.strokeStyle="rgba(255,236,214,0.07)",n.lineWidth=2;for(let s=0;s<9;s++){let r=i()*t,o=i()*e;n.beginPath(),n.moveTo(o,r),n.quadraticCurveTo(o+30,r-6,o+60+i()*40,r+2),n.stroke()}},front:(n,e,t)=>{let s=e*.37,r=e*(.5+.13);n.fillStyle="#16181d",n.fillRect(s,-t*.2,r-s,t*1.4),[[s,1],[r,-1]].forEach(([o,a])=>{let l=n.createLinearGradient(o,0,o+a*e*.05,0);l.addColorStop(0,"rgba(0,0,0,0.6)"),l.addColorStop(1,"rgba(0,0,0,0)"),n.fillStyle=l,n.fillRect(Math.min(o,o+a*e*.05),-t*.2,e*.05,t*1.4)}),n.fillStyle="#16181d",n.beginPath(),n.moveTo(s,-t*.2),n.lineTo(e*.5,t*.08),n.lineTo(r,-t*.2),n.closePath(),n.fill(),[-1,1].forEach(o=>{let a=e*(.5+o*.13);n.fillStyle="#4a2c18",n.beginPath(),n.moveTo(a,-t*.2),n.lineTo(a+o*e*.17,-t*.2),n.lineTo(a+o*e*.03,t*.42),n.lineTo(a,t*.46),n.closePath(),n.fill(),n.strokeStyle="rgba(255,236,214,0.22)",n.lineWidth=3,n.beginPath(),n.moveTo(a+o*e*.17,-t*.2),n.lineTo(a+o*e*.03,t*.42),n.lineTo(a,t*.46),n.lineTo(a,t*1.2),n.stroke(),n.strokeStyle="#a8a29e",n.lineWidth=3,n.setLineDash([5,4]),n.beginPath(),n.moveTo(a+o*7,t*.48),n.lineTo(a+o*7,t*1.2),n.stroke(),n.setLineDash([])}),$i(n,e*.24,t*.62,t*.28,{fg:"#fef3c7",dot:"#22c55e"})},back:(n,e,t)=>{$i(n,e/2,t*.42,t*.5,{fg:"#fef3c7",dot:"#22c55e"})}},suit:{base:"#111827",sleeve:"#111827",long:!0,hem:"#030712",front:(n,e,t)=>{n.fillStyle="#f8fafc",n.beginPath(),n.moveTo(e*.38,0),n.lineTo(e*.62,0),n.lineTo(e*.5,t*.72),n.closePath(),n.fill(),n.fillStyle="#dc2626",n.beginPath(),n.moveTo(e*.47,t*.04),n.lineTo(e*.53,t*.04),n.lineTo(e*.545,t*.5),n.lineTo(e*.5,t*.62),n.lineTo(e*.455,t*.5),n.closePath(),n.fill(),n.strokeStyle="#374151",n.lineWidth=5,n.beginPath(),n.moveTo(e*.36,0),n.lineTo(e*.48,t*.75),n.moveTo(e*.64,0),n.lineTo(e*.52,t*.75),n.stroke(),n.fillStyle="#4b5563",[.8,.92].forEach(i=>{n.beginPath(),n.arc(e*.5,t*i,7,0,7),n.fill()})}}};function Yx(n,e,t,i,s){n.beginPath();for(let r=0;r<10;r++){let o=r/10*Math.PI*2-Math.PI/2,a=r%2?s:i;n.lineTo(e+Math.cos(o)*a,t+Math.sin(o)*a)}n.closePath(),n.fill()}var xu=new Map;function Pp(n,e,t){n.save(),n.translate(0,e*.1),n.scale(1,.68),t(),n.restore()}function Ip(n,e,t){if(e&&t){n.roughness!==.34&&(n.roughness=.34,n.clearcoat=.55,n.sheen=.08,n.needsUpdate=!0);return}let i=e?.78:.42,s=e?.04:.6,r=e?.22:0;n.roughness===i&&n.sheen===r||(n.roughness=i,n.clearcoat=s,n.sheen=r,n.sheenColor=new ge("#ffffff"),n.sheenRoughness=.6,n.needsUpdate=!0)}function v0(n,e,t=1){let i=n+"@"+t;if(xu.has(i))return xu.get(i);let s=(f,u,d)=>{f.save(),f.translate(u/2,0),f.scale(1/t,1),f.translate(-u/2,0),d(),f.restore()},r={roughness:.78,clearcoat:.04,sheen:.22,sheenColor:new ge("#ffffff"),sheenRoughness:.6,clippingPlanes:[aa],clipShadows:!0},o=e.all?Hl(e.base,e.all,256,256):null,a=new Be({color:"#ffffff",map:o||Hl(e.base,null,8,8),...r}),l=new Be({color:"#ffffff",map:Hl(e.base,(f,u,d)=>{e.all&&e.all(f,u,d),e.front&&Pp(f,d,()=>s(f,u,()=>e.front(f,u,d)))}),...r}),c=e.back?new Be({color:"#ffffff",map:Hl(e.base,(f,u,d)=>Pp(f,d,()=>s(f,u,()=>e.back(f,u,d)))),...r}):a,h=[a,a,a,a,l,c];return e.leather&&h.forEach(f=>{f.roughness=.34,f.clearcoat=.55,f.clearcoatRoughness=.35,f.sheen=.08}),xu.set(i,h),h}var It=new Map,x0=[];function Yi(n,e){x0.push({obj:n,fn:e})}function Jl(n,e,t,i,s=20){return O(new qi(n,e,s),t,i,"item")}function Lp(n,e,t,i=1){let s=se(n);return[-1,1].forEach(r=>{let o=Jl(.13*i,.23*i,ee(e,{roughness:.5}),s);o.position.x=r*.11*i,o.rotation.z=r*Math.PI/2,o.scale.z=.55}),O(new je(.058*i,16,12),ee(t),s,"item"),s}function tn(n,e,t,i,s=!1,r=64){let o=new ms(n,s);return O(new Gr(o,r,e,10,s),t,i,"item")}function b0(n,e,t,i,s){let r=O(new je(1,40,20,0,Math.PI*2,0,Math.PI/2),i,s,"item");return r.scale.set(n,e,t),r}var Dp=tt(256,32,(n,e,t)=>{n.fillStyle="#000",n.fillRect(0,0,e,t),n.strokeStyle="#fff",n.lineWidth=6;for(let i=0;i<8;i++)n.beginPath(),n.ellipse(i*32+16,t/2,13,9,0,0,7),n.stroke()},{linear:!0,repeat:[18,1]}),ln={full:{key:"f",half:gi,r:Yn,screenTop:.34,pods:!1},pods:{key:"p",half:gi,r:Yn,screenTop:.34,pods:!0},baby:{key:"b",half:Gu,r:mc,screenTop:.22,pods:!1}},M0=new x(0,1,0),Up=new x,Zx=new x,sa=n=>e=>ji(e,n.half,n.r),si=n=>ji(Zx.set(n.x,n.y-Jn,n.z),$t,cn);function Jx(n,e,t,i,s=2){let r=0,o=s;for(let a=0;a<28;a++){let l=(r+o)/2;Up.copy(t).multiplyScalar(l).add(e),n(Up)<i?r=l:o=l}return t.clone().multiplyScalar((r+o)/2).add(e)}function Ms(n,e,t,i=0){let s=new x(0,n.half[1]-n.r,0);return Jx(sa(n),s,new x(Math.cos(t)*Math.sin(e),Math.sin(t),Math.cos(t)*Math.cos(e)),i)}function Ru(n,e,t,i=0){let s=-1.45,r=Math.PI/2;for(let o=0;o<24;o++){let a=(s+r)/2;Ms(n,e,a,i).y<t?s=a:r=a}return(s+r)/2}var $s=(n,e,t,i=0)=>Ms(n,e,Ru(n,e,t,i),i);function io(n,e,t=.002){let i=new x,s=(r,o,a)=>n(i.set(e.x+r,e.y+o,e.z+a));return new x(s(t,0,0)-s(-t,0,0),s(0,t,0)-s(0,-t,0),s(0,0,t)-s(0,0,-t)).normalize()}function Es(n,e,t){for(let i=0;i<6;i++){let s=n(e)-t;if(Math.abs(s)<1e-4)break;e.addScaledVector(io(n,e),-s)}return e}var Np=(n,e)=>(n.quaternion.setFromUnitVectors(M0,e.clone().normalize()),n),so=n=>Array.from({length:n},(e,t)=>-Math.PI+2*Math.PI*t/n);function Ji(n,e=!0){let t=n[0].length,i=e?t+1:t,s=n.length,r=new Float32Array(i*s*3),o=new Float32Array(i*s*2),a=[];for(let c=0;c<s;c++)for(let h=0;h<i;h++){let f=n[c][h%t],u=c*i+h;r[u*3]=f.x,r[u*3+1]=f.y,r[u*3+2]=f.z,o[u*2]=h/(i-1),o[u*2+1]=c/(s-1)}for(let c=0;c<s-1;c++)for(let h=0;h<i-1;h++){let f=c*i+h,u=f+1,d=f+i,g=d+1;a.push(f,u,d,u,g,d)}let l=new Ut;if(l.setAttribute("position",new bn(r,3)),l.setAttribute("uv",new bn(o,2)),l.setIndex(a),l.computeVertexNormals(),e){let c=l.attributes.normal;for(let h=0;h<s;h++){let f=h*i,u=f+t,d=c.getX(f)+c.getX(u),g=c.getY(f)+c.getY(u),y=c.getZ(f)+c.getZ(u),p=Math.hypot(d,g,y)||1;c.setXYZ(f,d/p,g/p,y/p),c.setXYZ(u,d/p,g/p,y/p)}}return l}function xs(n,{yb:e,yt:t=null,off:i=.03,n:s=72,m:r=26}){let o=so(s),a=typeof i=="function"?i:()=>i,l=o.map(f=>Ru(n,f,e(f),a(0,f))),c=o.map(f=>t?Ru(n,f,t(f),a(1,f)):Math.PI/2),h=[];for(let f=0;f<=r;f++){let u=f/r;h.push(o.map((d,g)=>Ms(n,d,Xt(l[g],c[g],u),a(u,d))))}return{geo:Ji(h),rings:h,A:o}}function Cu(n,e,{w:t,dy:i=()=>0,thick:s=.022,steps:r=7,closeU:o=!0}){let a=n.map((h,f)=>{let u=n[(f-1+n.length)%n.length],d=n[(f+1)%n.length],y=!o&&(f===0||f===n.length-1)?f===0?n[1].clone().sub(h):h.clone().sub(n[f-1]):d.clone().sub(u);return new x(-y.z,0,y.x).normalize()}),l=(h,f)=>n.map((u,d)=>u.clone().addScaledVector(a[d],t(e[d])*h).add(new x(0,i(h,e[d])+f,0))),c=[];for(let h=0;h<=r;h++)c.push(l(h/r,-s/2));for(let h=r;h>=0;h--)c.push(l(h/r,s/2));return c.push(c[0]),Ji(c,o)}function js(n,e,{w:t=.06,t:i=.016,off:s=.022,closed:r=!1,seg:o=90}={}){let l=new ms(e.map(f=>Es(n,f.clone(),s+i/2)),r).getSpacedPoints(o);r&&l.pop();let c=l.length,h=l.map((f,u)=>{let d=Es(n,f.clone(),s+i/2),g=io(n,d),y=r||u>0&&u<c-1?l[(u+1)%c].clone().sub(l[(u-1+c)%c]):u===0?l[1].clone().sub(l[0]):l[u].clone().sub(l[u-1]),p=new x().crossVectors(y.normalize(),g).normalize(),m=(b,_)=>d.clone().addScaledVector(p,b*t/2).addScaledVector(g,_*i/2);return[m(1,1),m(1,-1),m(-1,-1),m(-1,1)]});return r&&h.push(h[0]),Ji(h,!0)}function Qo(n,e,t,i,s=.01){let r=n.attributes.position;for(let o=0;o<r.count;o++){let a=r.getX(o),l=r.getY(o),c=r.getZ(o),h=Lt(e<0?(c-(t-i))/i:(t+i-c)/i,0,1);r.setZ(o,c+(e*(rr($t,cn,a,l-Jn)+s)-t)*Math.pow(h,1.5))}return n.computeVertexNormals(),n}function bu(n,e,t,i,s=.062){[-1,1].forEach(o=>{let a=[[.2,i,-.33],[.22,.79,-.12],[.22,.79,.12],[.2,.68,.33],[.2,.5,.34],[.27,.3,.29],[.39,.22,.06],[.35,.23,-.2],[.22,t,-.32]].map(([c,h,f])=>new x(o*c,h,f));O(js(si,a,{w:s,t:.016,off:.012}),e,n,"item").userData.underHead=!0,O(new He(.075,.034,.016,2,.006),De.silver,n,"item").position.copy(Es(si,new x(o*.2,.44,.34),.032))}),O(js(si,[new x(-.2,.57,.33),new x(0,.57,.34),new x(.2,.57,.33)],{w:.03,t:.012,off:.03,seg:30}),e,n,"item"),O(new He(.06,.04,.02,2,.008),ee("#0f172a",{roughness:.4}),n,"item").position.copy(Es(si,new x(0,.57,.34),.046))}function $i(n,e,t,i,s={}){let r=(o,a)=>[e+o*i,t+a*i];n.save(),s.bg&&(dn(n,e-i/2,t-i/2,i,i,i*.22),n.fillStyle=s.bg,n.fill()),n.fillStyle=s.fg||"#ffffff",n.strokeStyle=s.fg||"#ffffff",n.lineCap="butt",n.lineJoin="round",n.lineWidth=i*.08,n.font=`800 ${i*.66}px 'DM Sans', 'Arial Black', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("$",...r(0,-.08)),n.beginPath(),n.moveTo(...r(-.37,-.04)),n.lineTo(...r(-.17,.16)),n.moveTo(...r(.37,-.04)),n.lineTo(...r(.17,.16)),n.stroke(),n.beginPath(),n.moveTo(...r(-.37,.15)),n.lineTo(...r(0,.35)),n.lineTo(...r(.37,.15)),n.stroke(),n.fillStyle=s.dot||"#22c55e",n.beginPath(),n.arc(...r(.3,-.3),i*.08,0,7),n.fill(),n.restore()}var E0=(n={})=>tt(256,256,(e,t,i)=>{n.fill&&(e.fillStyle=n.fill,e.fillRect(0,0,t,i)),$i(e,t/2,i/2,t*(n.size||.86),n)});function Ki(n,e,t={}){let i=new it(t.round?new Ci(e/2,40):new Mn(e,e),new Be({map:E0(t),transparent:!t.fill&&!t.bg,roughness:t.roughness??.5,clearcoat:t.clearcoat??.3,alphaTest:.05}));return i.userData.part="item",n.add(i),i}function Kx(n,e,t=.78,i=1.06){let s=se(null),r=new Mn(1,1,12,16),o=r.attributes.position.array.slice(),a=new Be({color:n,roughness:.6,sheen:1,sheenColor:new ge("#ffffff"),sheenRoughness:.5,side:jt}),l=new Be({color:e,roughness:.55,sheen:1,sheenColor:new ge("#ffffff"),sheenRoughness:.5,side:Ti}),c=O(r,a,s,"item"),h=O(r,l,s,"item");c.userData.underHead=h.userData.underHead=!0,c.castShadow=!0,h.castShadow=!1;let f=r.attributes.position,u=g=>{for(let y=0;y<f.count;y++){let p=o[y*3]+.5,m=o[y*3+1]+.5,b=Xt(i,.6,m),_=(p-.5)*b,E=Xt(-t,0,m),U=1-m,L=2*p-1,w=-.03-.16*U-.1*(1-L*L)*(.4+U)+Math.sin(g*2.3+m*5+p*3.2)*.03*U+(d.lift||0)*-.25*U*U;f.setXYZ(y,_,E+(d.lift||0)*.12*U*U,w)}f.needsUpdate=!0,r.computeVertexNormals()},d={g:s,shape:u,lift:0};return u(0),s.position.set(0,.79,-.3),Yi(s,g=>{s.visible&&s.parent&&s.parent.visible&&u(g)}),s}var vi={matcha:{type:"wrap",r:.095,dz:.005,dt:-.01,rf:[0,-.009,-.018],kind:"drink"},boba:{type:"wrap",r:.088,dz:.005,dt:-.01,rf:[0,0,-.009],kind:"drink"},coffee:{type:"wrap",r:.08,dz:.005,dt:-.01,rf:[0,0,-.012],kind:"drink"},icecream:{type:"wrap",r:.052,dz:.005,rf:[0,-.015,-.024],kind:"icecream"},coin:{type:"pinch",dy:.024,kind:"coin"},receipt:{type:"pinch",dy:-.03,kind:"receipt"},balloon:{type:"fist",kind:"balloon"},phone:{type:"flat",w:.13,t:.018,kind:"phone"},piggy:{type:"cradle",h:.122,kind:"piggy"}};function zp(n,e){let t=se(null,0,-n.half[1],0),i=n.screenTop,s=tt(1024,256,(p,m,b)=>{p.fillStyle=e.crown,p.fillRect(0,0,m,b),p.fillStyle="rgba(255,255,255,0.05)";for(let _=0;_<b;_+=4)p.fillRect(0,_,m,1);p.strokeStyle=e.seam,p.lineWidth=5;for(let _=0;_<=6;_++)p.beginPath(),p.moveTo(_*m/6,b),p.lineTo(_*m/6,0),p.stroke();p.fillStyle=e.seam;for(let _=0;_<6;_++)p.beginPath(),p.arc((_+.5)*m/6,b*.2,4,0,7),p.fill();(e.backward?[0,m]:[m*.5]).forEach(_=>{p.save(),p.translate(_,b*.6),p.scale(.62,1),$i(p,0,0,b*.48,e.logo),p.restore()}),e.extra&&e.extra(p,m,b)}),r=p=>i+.04-.11*(1-Math.cos(p))/2,o=xs(n,{yb:r,off:p=>.026+.018*Math.sin(p*Math.PI)}),a=new Be({map:s,roughness:.78,clearcoat:.05,sheen:.4,side:gt});O(o.geo,a,t,"item");let l=ee(e.brim,{roughness:.7,side:gt});O(new je(.036,16,12),l,t,"item").position.copy(Ms(n,0,Math.PI/2,.035)),tn(o.rings[0],.012,l,t,!0,144);let c=e.backward?Math.PI:0,h=p=>p-c,f=Array.from({length:41},(p,m)=>c+Xt(-1.3,1.3,m/40)),u=f.map(p=>$s(n,p,r(p)+.01,.04)),d=p=>(e.backward?.3:.36)*Math.pow(Math.max(0,Math.cos(h(p)/1.3*Math.PI/2)),.55)+.004,g=(p,m)=>(e.backward?-.02*p:-.06*p-.03*p*p)-.05*(h(m)/1.3)*(h(m)/1.3)*p,y=O(Cu(u,f,{closeU:!1,w:d,dy:g,thick:.024}),l,t,"item");if(y.castShadow=!0,e.edge){let p=f.map((m,b)=>{let _=u[b],E=new x(_.x,0,_.z).normalize();return _.clone().addScaledVector(E,d(m)-.004).add(new x(0,g(1,m)-.006,0))});tn(p,.009,new ni({color:"#052e16",emissive:new ge(e.edge),emissiveIntensity:1.6}),t,!1,80)}return t}var Ks={bow:(n=ln.full)=>{let e=se(null,0,-n.half[1],0),t=$s(n,.95,n.half[1]-.075,.02),i=io(sa(n),t),s=Lp(e,"#f472b6","#db2777");return s.position.copy(t).addScaledVector(i,.042),s.quaternion.setFromUnitVectors(new x(0,0,1),i),s.rotateZ(-.4),e},beanie:(n=ln.full)=>{let e=se(null,0,-n.half[1],0),t=n.screenTop,i=(u,d,g)=>tt(1024,32,(y,p,m)=>{y.fillStyle=u,y.fillRect(0,0,p,m);let b=p/g;for(let _=0;_<g;_++){let E=y.createLinearGradient(_*b,0,(_+1)*b,0);E.addColorStop(0,d),E.addColorStop(.5,u),E.addColorStop(1,d),y.fillStyle=E,y.fillRect(_*b,0,b,m)}}),s=u=>t+.035-.14*(1-Math.cos(u))/2,r=xs(n,{yb:s,off:u=>.028+.05*u*u});O(r.geo,new Be({map:i("#f97316","#dc5f0c",70),roughness:.95,sheen:1,sheenColor:new ge("#fed7aa"),sheenRoughness:.7,side:gt}),e,"item");let o=xs(n,{yb:u=>s(u)-.015,yt:u=>s(u)+.12,off:.062,m:6}),a=new Be({map:i("#c2410c","#9a3412",90),roughness:.95,sheen:1,sheenColor:new ge("#fdba74"),sheenRoughness:.7,side:gt});O(o.geo,a,e,"item"),[o.rings[0],o.rings[o.rings.length-1]].forEach(u=>tn(u,.026,a,e,!0,144));let l=new je(.11,32,24),c=l.attributes.position,h=fa(3);for(let u=0;u<c.count;u++){let d=1+(h()-.5)*.16;c.setXYZ(u,c.getX(u)*d,c.getY(u)*d,c.getZ(u)*d)}l.computeVertexNormals();let f=Ms(n,0,Math.PI/2,.078);return O(l,ee("#fdba74",{roughness:1,clearcoat:0,sheen:1,sheenColor:new ge("#fff7ed")}),e,"item").position.copy(f).add(new x(0,.085,0)),e},cap:(n=ln.full)=>zp(n,{crown:"#2563eb",seam:"#1e40af",brim:"#1e3a8a",logo:{fg:"#ffffff",dot:"#4ade80"}}),foundercap:(n=ln.full)=>zp(n,{crown:"#0d0f12",seam:"#1f2937",brim:"#08090b",logo:{fg:"#ffffff",dot:"#22c55e"},backward:!0,edge:"#22c55e",extra:(e,t,i)=>{e.fillStyle="#050608",e.beginPath(),e.ellipse(t*.5,i,t*.055,i*.3,0,Math.PI,0),e.fill(),e.fillStyle="#374151",dn(e,t*.43,i*.84,t*.14,i*.07,6),e.fill(),e.fillStyle="#9ca3af",[.455,.48,.505,.53].forEach(s=>{e.beginPath(),e.arc(t*s,i*.875,3.5,0,7),e.fill()}),e.save(),e.translate(t*.5,i*.52),e.scale(.62,1),$i(e,0,0,i*.42,{fg:"#ffffff",dot:"#22c55e"}),e.restore()}}),bucket:(n=ln.full)=>{let e=se(null,0,-n.half[1],0),t=n.screenTop,i=tt(512,128,(c,h,f)=>{c.fillStyle="#84cc16",c.fillRect(0,0,h,f),c.fillStyle="rgba(0,0,0,0.07)";for(let u=0;u<h;u+=3)c.fillRect(u,0,1,f);for(let u=0;u<f;u+=3)c.fillRect(0,u,h,1)}),s=new Be({map:i,roughness:.85,sheen:.5,side:gt}),r=c=>t+.03-.05*(1-Math.cos(c))/2,o=xs(n,{yb:r,off:c=>.034+.03*c});O(o.geo,s,e,"item");let a=xs(n,{yb:c=>r(c)+.005,yt:c=>r(c)+.065,off:.05,m:3});O(a.geo,ee("#4d7c0f",{roughness:.7,side:gt}),e,"item");let l=O(Cu(o.rings[0],o.A,{w:()=>.21,dy:c=>-.075*c-.025*c*c,thick:.026}),s,e,"item");return l.castShadow=!0,e},headphones:(n=ln.full)=>{let e=se(null,0,-n.half[1],0),t=sa(n),i=-.02,s=n.pods?.745:n.half[0]+.004,r=s+.095,o=ee("#1f2937",{roughness:.38,clearcoat:.6}),a=ee("#f43f5e",{roughness:.7,sheen:.6}),l=[];for(let f=0;f<=20;f++){let u=Xt(.22,Math.PI-.22,f/20);l.push(Ms(n,u<Math.PI/2?Math.PI/2:-Math.PI/2,u<Math.PI/2?u:Math.PI-u,.05))}O(js(t,l,{w:.1,t:.04,off:.03,seg:80}),o,e,"item");let c=O(new Xi(.032,.34,6,16),a,e,"item");c.rotation.z=Math.PI/2,c.position.copy(Ms(n,0,Math.PI/2,.034)),c.scale.set(1,1,1.3);let h=new Be({map:E0({fill:"#1f2937",size:.62}),roughness:.4,clearcoat:.6});return[-1,1].forEach(f=>{let u=l[f>0?0:l.length-1],d=O(new ke(.17,.17,.13,40),[o,h,h],e,"item");d.rotation.z=Math.PI/2,d.rotation.x=f>0?0:Math.PI,d.position.set(f*r,i,0);let g=O(new ke(.135,.135,.032,32),a,e,"item");g.rotation.z=Math.PI/2,g.position.set(f*(s+.016),i,0),tn([u,new x(f*Xt(u.x*f,r,.6),Xt(u.y,i+.17,.55),0),new x(f*r,i+.165,0)],.022,De.silver,e,!1,16)}),e},crown:(n=ln.full)=>{let e=se(null,0,-n.half[1],0),t=De.gold,i=so(72),s=n.half[1]-.075,r=.16,o=i.map(l=>$s(n,l,s,.022)),a=(l,c)=>o.map(h=>new x(h.x*l,h.y+c,h.z*l));O(Ji([a(1,0),a(1.03,r*.5),a(1.05,r)]),t,e,"item"),O(Ji([a(.985,0),a(1.015,r*.5),a(1.035,r)]),ee("#a16207",{roughness:.5,metalness:.6,side:jt}),e,"item"),tn(a(1.005,.004),.017,t,e,!0,144),tn(a(1.045,r),.015,t,e,!0,144);for(let l=0;l<8;l++){let c=Math.round((l+.5)*72/8)%72,h=a(1.045,r)[c],f=new x(h.x,0,h.z).normalize(),u=se(e);u.position.copy(h),Np(u,M0.clone().addScaledVector(f,.22));let d=Jl(.05,.16,t,u,4);d.position.y=.075,d.rotation.y=Math.PI/4,O(new je(.026,12,10),t,u,"item").position.y=.165}return[["#ef4444",0],["#3b82f6",.62],["#10b981",-.62]].forEach(([l,c])=>{let h=Math.round((c+Math.PI)/(2*Math.PI)*72)%72,f=a(1.03,r*.48)[h],u=new x(f.x,0,f.z).normalize(),d=O(new Go(.042),new Be({color:l,roughness:.05,metalness:.1,clearcoat:1,emissive:l,emissiveIntensity:.25}),e,"item");d.position.copy(f).addScaledVector(u,.012),d.scale.set(1,1.2,.55),d.lookAt(d.position.clone().add(u))}),e},hoodie_hood:()=>{let n=se(null),e=ee("#64748b",{roughness:.85,clearcoat:0,sheen:.6}),t=[[-.34,.7,.16],[-.36,.76,-.06],[-.22,.79,-.26],[0,.8,-.32],[.22,.79,-.26],[.36,.76,-.06],[.34,.7,.16]].map(([s,r,o])=>Es(si,new x(s,r,o),.085));tn(t,.08,e,n,!1,48).userData.underHead=!0;let i=ee("#e2e8f0",{roughness:.8});return[-1,1].forEach(s=>{let r=Es(si,new x(s*.1,.7,.33),.04),o=Es(si,new x(s*.11,.55,.34),.04);tn([r,r.clone().lerp(o,.5),o],.009,i,n,!1,10),O(new je(.016,10,8),i,n,"item").position.copy(o)}),n},bowtie:()=>{let n=Lp(null,"#f43f5e","#be123c",.72);return n.position.set(0,.6,.36),n},scarf:()=>{let n=se(null),e=ee("#10b981",{roughness:.9,clearcoat:0,sheen:1,sheenColor:new ge("#a7f3d0")}),t=O(new Kt(.37,.078,16,48),e,n,"item");t.rotation.x=Math.PI/2,t.scale.set(1.06,.84,1),t.position.y=.735;let i=O(new He(.14,.34,.05,3,.02),ee("#047857",{roughness:.9,clearcoat:0}),n,"item");return i.position.set(.17,.57,.335),i.rotation.z=.14,n},chain:()=>{let n=se(null),e=[];for(let s=0;s<24;s++){let r=s/24*Math.PI*2,o=Math.max(0,Math.cos(r));e.push(new x(Math.sin(r)*.31,.765-.2*Math.pow(o,1.6),Math.cos(r)*.3+.035))}let t=De.gold.clone();t.bumpMap=Dp,t.bumpScale=2,tn(e,.018,t,n,!0,120);let i=O(new ke(.068,.068,.022,32),De.gold,n,"item");return i.rotation.x=Math.PI/2,i.position.set(0,.5,.345),n},chain67:()=>{let n=se(null),e=[];for(let u=0;u<24;u++){let d=u/24*Math.PI*2,g=Math.max(0,Math.cos(d));e.push(new x(Math.sin(d)*.31,.765-.17*Math.pow(g,1.6),Math.cos(d)*.3+.04))}let t=De.silver.clone();t.bumpMap=Dp,t.bumpScale=3,tn(e,.022,t,n,!0,120);let i=se(n,0,.6,.35),s=new In,r=.24,o=.16,a=.045;s.moveTo(-r/2+a,-o/2),s.lineTo(r/2-a,-o/2),s.quadraticCurveTo(r/2,-o/2,r/2,-o/2+a),s.lineTo(r/2,o/2-a),s.quadraticCurveTo(r/2,o/2,r/2-a,o/2),s.lineTo(-r/2+a,o/2),s.quadraticCurveTo(-r/2,o/2,-r/2,o/2-a),s.lineTo(-r/2,-o/2+a),s.quadraticCurveTo(-r/2,-o/2,-r/2+a,-o/2),O(new Pi(s,{depth:.025,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:3}),De.gold,i,"item").position.set(0,-.11,-.005);let c=tt(256,172,(u,d,g)=>{let y=u.createLinearGradient(0,0,0,g);y.addColorStop(0,"#fff3c4"),y.addColorStop(.5,"#f5c542"),y.addColorStop(1,"#b7791f"),u.clearRect(0,0,d,g),u.font=`800 ${g*.82}px 'DM Sans', 'Arial Black', Arial, sans-serif`,u.textAlign="center",u.textBaseline="middle",u.lineWidth=10,u.strokeStyle="#7c4a03",u.strokeText("67",d/2,g*.56),u.fillStyle=y,u.fillText("67",d/2,g*.56),u.fillStyle="#ffffff";for(let p=0;p<22;p++){let m=p/22,b=m<.5?Xt(10,d-10,m*2):Xt(d-10,10,(m-.5)*2),_=m<.5?9:g-9;u.beginPath(),u.arc(b,_,5,0,7),u.fill()}}),h=new it(new Mn(.235,.158),new Be({map:c,transparent:!0,metalness:.7,roughness:.25,emissive:"#ffffff",emissiveMap:c,emissiveIntensity:.35}));h.position.set(0,-.11,.032),h.userData.part="item",i.add(h);let f=O(new Kt(.025,.008,8,16),De.silver,i,"item");return f.position.y=-.02,Yi(i,u=>{i.rotation.z=Math.sin(u*1.7)*.06}),i.userData.sparkle=!0,n},matcha:()=>{let n=se(null,0,0,0),e=tt(64,256,(l,c,h)=>{let f=l.createLinearGradient(0,0,0,h);f.addColorStop(0,"#9bd067"),f.addColorStop(.42,"#7cb342"),f.addColorStop(.55,"#c8dfa6"),f.addColorStop(.62,"#f4f1e6"),f.addColorStop(1,"#f7f4ea"),l.fillStyle=f,l.fillRect(0,0,c,h),l.fillStyle="rgba(124,179,66,0.5)";for(let u=0;u<5;u++)l.beginPath(),l.ellipse(fe(0,c),fe(h*.5,h*.75),fe(6,16),fe(10,26),0,0,7),l.fill()});O(new ke(.088,.07,.22,32),new Be({map:e,roughness:.25,clearcoat:.5}),n,"item").position.y=0;let t=O(new ke(.098,.078,.27,32,1,!0),De.glass,n,"item");t.position.y=.02,t.castShadow=!1;let i=O(new je(.1,28,12,0,Math.PI*2,0,Math.PI/2),De.glass,n,"item");i.scale.y=.42,i.position.y=.155,i.castShadow=!1;let s=O(new Kt(.099,.008,8,32),ee("#e2e8f0"),n,"item");s.rotation.x=Math.PI/2,s.position.y=.155;for(let l=0;l<3;l++){let c=O(new He(.055,.055,.055,2,.012),new Be({color:"#e0f2fe",roughness:.05,transparent:!0,opacity:.55,clearcoat:1}),n,"item");c.position.set(fe(-.03,.03),.075+l*.02,fe(-.03,.03)),c.rotation.set(fe(0,3),fe(0,3),0)}let r=O(new ke(.013,.013,.36,12),ee("#34d399",{roughness:.3}),n,"item");r.position.set(.03,.2,0),r.rotation.z=-.18;let o=O(new ke(.094,.084,.07,32,1,!0),ee("#f4f1e6",{roughness:.9,clearcoat:0,side:gt}),n,"item");o.position.y=.03;let a=tt(128,40,(l,c,h)=>{l.fillStyle="#f4f1e6",l.fillRect(0,0,c,h),l.fillStyle="#4d7c0f",l.beginPath(),l.ellipse(c*.5,h*.5,16,8,-.5,0,7),l.fill(),l.font="700 14px 'DM Sans', Arial",l.fillStyle="#365314",l.textAlign="left",l.fillText("matcha",c*.6,h*.62),l.textAlign="right",l.fillText("matcha",c*.4,h*.62)});return o.material=new Be({map:a,roughness:.9,side:gt}),n},boba:()=>{let n=se(null,0,0,0);O(new ke(.088,.07,.22,32),ee("#c08457",{roughness:.3}),n,"item");let e=O(new ke(.098,.078,.27,32,1,!0),De.glass,n,"item");e.position.y=.02,e.castShadow=!1;let t=O(new Ci(.1,32),new Be({color:"#fbcfe8",transparent:!0,opacity:.7,roughness:.1,clearcoat:1}),n,"item");t.rotation.x=-Math.PI/2,t.position.y=.155;let i=ee("#1f1308",{roughness:.15,clearcoat:1});for(let r=0;r<12;r++){let o=r*2.4;O(new je(.019,12,10),i,n,"item").position.set(Math.cos(o)*.045*(r%3?1:.4),-.085+Math.floor(r/6)*.03,Math.sin(o)*.045*(r%3?1:.4))}let s=O(new ke(.02,.02,.38,14),ee("#f472b6",{roughness:.3}),n,"item");return s.position.set(.025,.19,0),s.rotation.z=-.16,n},coin:()=>{let n=se(null,0,0,0);n.userData.baseY=.11;let e=tt(256,256,(s,r,o)=>{s.fillStyle="#f5c542",s.fillRect(0,0,r,o),g0(s,r/2,o/2,r*.46)}),t=new Be({map:e,metalness:.9,roughness:.25,clearcoat:.6}),i=O(new ke(.13,.13,.034,48),[De.gold,t,t],n,"item");return i.rotation.x=Math.PI/2,n.userData.sparkle=!0,n},balloon:()=>{let n=se(null),e=10,t=.82,i=t/e,s=Array.from({length:e+1},(y,p)=>new x(-.35*(p/e),i*p,.08*(p/e))),r=s.map(y=>y.clone()),o=s.map(()=>new x),a=!1,l=new Ut().setFromPoints(s),c=new gl(l,new Vr({color:"#e2e8f0"}));n.add(c);let h=se(n),f=O(new je(.2,40,28),ee("#fb7185",{roughness:.1,clearcoat:1}),h,"item");f.scale.set(1,1.16,1),f.position.y=.23;let u=O(new je(.04,12,10),new Zt({color:"#ffffff",transparent:!0,opacity:.6}),h,"item");u.position.set(-.07,.33,.15),u.scale.set(1,1.6,.4),Jl(.035,.05,ee("#e11d48"),h).position.y=0;let d=new x,g=new x;return Yi(n,(y,p)=>{if(!Qi(n)){a=!1;return}if(n.updateWorldMatrix(!0,!1),n.getWorldPosition(d),!a){for(let w=0;w<=e;w++)o[w].copy(s[w]).applyMatrix4(n.matrixWorld),r[w].copy(o[w]);a=!0}let m=Math.min(p||.016,.033);for(let w=1;w<=e;w++){let D=g.copy(o[w]).sub(r[w]).multiplyScalar(.94);r[w].copy(o[w]);let M=w===e?3.2:.6;o[w].add(D),o[w].y+=M*m*m,o[w].x+=Math.sin(y*1.1+w)*12e-5}o[0].copy(d);for(let w=0;w<6;w++)for(let D=0;D<e;D++){let M=o[D],v=o[D+1];g.copy(v).sub(M);let I=g.length()||1e-6,z=(I-i*vt.scale.y)/I;D===0?v.addScaledVector(g,-z):(M.addScaledVector(g,.5*z),v.addScaledVector(g,-.5*z))}let b=ut.worldToLocal(o[e].clone().add(new x(0,.23*vt.scale.y,0))),_=ji(b,gi,Yn)-.26;if(_<0){let w=b.clone().addScaledVector(io(sa(ln.full),b),-_);o[e].add(ut.localToWorld(w).sub(ut.localToWorld(b.clone())))}Qi(_i)&&[[.23,.27],[0,.07]].forEach(([w,D])=>{let M=_i.worldToLocal(o[e].clone().add(new x(0,w*vt.scale.y,0))),v=ji(M,$t,cn)-(D+.04)/Math.max(.001,Math.min(dt.scale.x,dt.scale.y,dt.scale.z)*vt.scale.x);if(v<0){let I=W=>ji(W,$t,cn),z=M.clone().addScaledVector(io(I,M),-v);o[e].add(_i.localToWorld(z).sub(_i.localToWorld(M.clone())))}}),xc.forEach(w=>{if(!Qi(w))return;w.getWorldPosition(g);let D=o[e].clone().add(new x(0,.23*vt.scale.y,0)),M=D.distanceTo(g),v=(.135+.26)*vt.scale.y;M<v&&o[e].add(D.sub(g).multiplyScalar((v-M)/Math.max(M,1e-4)))});let E=new Rt().copy(n.matrixWorld).invert(),U=l.attributes.position;for(let w=0;w<=e;w++)g.copy(o[w]).applyMatrix4(E),U.setXYZ(w,g.x,g.y,g.z);U.needsUpdate=!0,l.computeBoundingSphere(),g.copy(o[e]).applyMatrix4(E),h.position.copy(g);let L=o[e].clone().sub(o[e-1]).normalize();h.rotation.z=-Math.atan2(L.x,L.y)*.6,h.rotation.x=Math.atan2(L.z,L.y)*.6}),n},backpack:()=>{let n=se(null),e=ee("#f59e0b",{roughness:.62,sheen:.3}),t=ee("#b45309",{roughness:.6}),i=.6,s=.46,r=.24,o=.47,a=-.312,l=new He(i,s,r,6,.1);l.translate(0,o,a-r/2),Qo(l,-1,a,r,.008),O(l,e,n,"item");let c=new He(.42,.24,.09,4,.04);c.translate(0,o-.07,a-r+.015),O(c,t,n,"item");let h=Ki(n,.15,{bg:"#78350f",size:.8,roughness:.6});return h.rotation.y=Math.PI,h.position.set(0,o-.06,a-r-.032),tn([new x(-.22,o+.17,a-r+.01),new x(-.1,o+.215,a-r*.55),new x(.1,o+.215,a-r*.55),new x(.22,o+.17,a-r+.01)],.008,t,n,!1,24),O(new He(.03,.05,.012,2,.005),De.silver,n,"item").position.set(.22,o+.15,a-r+0),O(new Kt(.06,.016,8,20,Math.PI),t,n,"item").position.set(0,o+s/2-.01,a-r*.45),bu(n,ee("#92400e",{roughness:.7}),o-.16,o+.2),n},cape:()=>Kx("#8b5cf6","#6d28d9"),wings:()=>{let n=se(null),e=new In;e.moveTo(0,0),e.bezierCurveTo(.15,.35,.55,.58,.8,.52),e.quadraticCurveTo(.74,.32,.65,.34),e.quadraticCurveTo(.58,.16,.47,.2),e.quadraticCurveTo(.37,.02,.26,.08),e.quadraticCurveTo(.13,-.08,0,0);let t=new Pi(e,{depth:.022,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2});t.translate(0,0,-.011);let i=new Be({color:"#e0f2fe",roughness:.25,sheen:1,sheenColor:new ge("#bae6fd"),clearcoat:.6,iridescence:.7,transmission:.25,thickness:.05}),s=new He(.22,.16,.1,3,.045);s.translate(0,.52,-.36),Qo(s,-1,-.312,.1,.006),O(s,ee("#e0f2fe",{roughness:.35,clearcoat:.6}),n,"item");let r=[-1,1].map(o=>{let a=se(n,o*.07,.5,-.41),l=se(a);l.rotation.set(-.62,0,o*.18);let c=O(t,i,l,"item");return c.scale.x=o,a});return Yi(n,o=>{let a=.28+Math.sin(o*4.2)*.2;r[0].rotation.y=a,r[1].rotation.y=-a}),n},jetpack:()=>{let n=se(null),e=ee("#334155",{roughness:.4,clearcoat:.5}),t=-.312,i=.47,s=new He(.5,.4,.09,4,.04);s.translate(0,i,t-.045),Qo(s,-1,t,.09,.006),O(s,e,n,"item");let r=tt(512,256,(a,l,c)=>{let h=a.createLinearGradient(0,0,l,0);h.addColorStop(0,"#94a3b8"),h.addColorStop(.5,"#e2e8f0"),h.addColorStop(1,"#94a3b8"),a.fillStyle="#cbd5e1",a.fillRect(0,0,l,c),a.fillStyle="#ef4444",a.fillRect(0,c*.06,l,c*.07),a.fillRect(0,c*.87,l,c*.07),$i(a,l*.5,c*.5,c*.46,{fg:"#0f172a",dot:"#16a34a"})}),o=new Be({map:r,metalness:.75,roughness:.28,clearcoat:.6});return[-1,1].forEach(a=>{let l=a*.155,c=t-.09-.075;O(new ke(.105,.105,.36,32),o,n,"item").position.set(l,i+.02,c),b0(.105,.1,.105,ee("#ef4444",{roughness:.3,clearcoat:1}),n).position.set(l,i+.2,c),O(new ke(.058,.085,.08,20),e,n,"item").position.set(l,i-.2,c);let h=new it(new qi(.07,.3,16),new Zt({color:"#fb923c",transparent:!0,opacity:.85,blending:wi,depthWrite:!1}));h.rotation.x=Math.PI,h.position.set(l,i-.38,c),n.add(h);let f=new it(new qi(.035,.18,12),new Zt({color:"#fde68a",transparent:!0,opacity:.95,blending:wi,depthWrite:!1}));f.rotation.x=Math.PI,f.position.set(l,i-.33,c),n.add(f),Yi(h,()=>{let u=.8+Math.random()*.45;h.scale.set(1,u,1),f.scale.set(1,.7+Math.random()*.5,1)})}),bu(n,ee("#1f2937",{roughness:.6}),i-.14,i+.18),n.userData.hover=!0,n},bumbag:()=>{let n=se(null),e=[];for(let l=0;l<16;l++){let c=l/16*Math.PI*2;e.push(new x(Math.sin(c)*.42,.37,Math.cos(c)*.34))}O(js(si,e,{w:.045,t:.014,off:.01,closed:!0,seg:120}),ee("#1f2937",{roughness:.6}),n,"item");let t=.31,i=new He(.34,.17,.12,4,.055);i.translate(0,.35,t+.06),Qo(i,1,t,.12,.012),O(i,ee("#ec4899",{roughness:.5}),n,"item");let s=t+.12+.002;return O(new ei(.27,.008,.008),ee("#9d174d"),n,"item").position.set(0,.395,s-.01),Ki(n,.085,{bg:"#ffffff",fg:"#ec4899",dot:"#22c55e",size:.8}).position.set(0,.338,s),O(new He(.02,.035,.008,2,.004),De.silver,n,"item").position.set(.12,.38,s),n},crossbody:()=>{let n=se(null),e=[new x(.3,.8,0),new x(.22,.7,.3),new x(0,.52,.33),new x(-.24,.36,.3),new x(-.42,.3,0),new x(-.24,.38,-.3),new x(.02,.56,-.33),new x(.24,.72,-.28)];O(js(si,e,{w:.04,t:.012,off:.01,closed:!0,seg:120}),ee("#7c2d12",{roughness:.6}),n,"item").userData.underHead=!0;let t=.27,i=new He(.25,.2,.08,3,.03);i.translate(-.26,.31,t+.04),Qo(i,1,t,.08,.012),O(i,ee("#a16207",{roughness:.55}),n,"item");let s=rr($t,cn,-.26,.36-Jn)+.012+.08,r=O(new He(.25,.1,.02,3,.008),ee("#854d0e",{roughness:.55}),n,"item");r.position.set(-.26,.37,s),r.rotation.y=-.35;let o=Ki(n,.07,{bg:"#fde68a",fg:"#78350f",dot:"#16a34a",size:.8,round:!0});return o.position.set(-.26,.36,s+.012),o.rotation.y=-.35,n},moneysack:()=>{let n=se(null,.85,0,.3),e=[[.001,0],[.12,.01],[.2,.06],[.23,.15],[.2,.25],[.12,.31],[.06,.34],[.08,.38],[.11,.41],[.001,.42]].map(([r,o])=>new j(r,o)),t=tt(256,128,(r,o,a)=>{r.fillStyle="#d6b37a",r.fillRect(0,0,o,a),r.fillStyle="#78350f",r.font=`800 ${a*.5}px 'DM Sans', Arial`,r.textAlign="center",r.textBaseline="middle",r.fillText("\xA3",o*.5,a*.58)});O(new ko(e,36,Math.PI),new Be({map:t,roughness:.9,sheen:.6}),n,"item").scale.set(1,1,.9);let s=O(new Kt(.065,.015,8,20),ee("#a16207",{roughness:.8}),n,"item");return s.rotation.x=Math.PI/2,s.position.y=.345,n.rotation.set(0,-.6,-.05),n.userData.sparkle=!0,n},round:()=>{let n=se(null),e=ee("#f59e0b",{roughness:.3,metalness:.3});[-1,1].forEach(s=>{O(new Kt(.125,.02,10,36),e,n,"item").position.set(s*.18,0,.05)});let t=O(new ke(.014,.014,.11,8),e,n,"item");t.rotation.z=Math.PI/2,t.position.set(0,.03,.05);let i=new Be({color:"#fff7ed",transparent:!0,opacity:.12,roughness:0,clearcoat:1});return[-1,1].forEach(s=>{let r=O(new Ci(.115,32),i,n,"item");r.position.set(s*.18,0,.05),r.castShadow=!1}),n},star:()=>{let n=se(null),e=new In,t=new gs;for(let o=0;o<10;o++){let a=o/10*Math.PI*2+Math.PI/2,l=o%2?.075:.16,c=Math.cos(a)*l,h=Math.sin(a)*l;o?e.lineTo(c,h):e.moveTo(c,h);let f=o%2?.045:.105,u=Math.cos(a)*f,d=Math.sin(a)*f;o?t.lineTo(u,d):t.moveTo(u,d)}e.holes.push(t);let i=new Pi(e,{depth:.025,bevelEnabled:!0,bevelThickness:.01,bevelSize:.008,bevelSegments:2}),s=ee("#f472b6",{roughness:.25});[-1,1].forEach(o=>O(i,s,n,"item").position.set(o*.18,0,.03));let r=O(new ke(.014,.014,.1,8),s,n,"item");return r.rotation.z=Math.PI/2,r.position.set(0,.02,.045),n},shades:()=>{let n=se(null),e=new In,t=.28,i=.19,s=.07;e.moveTo(-t/2+s,-i/2),e.lineTo(t/2-s,-i/2),e.quadraticCurveTo(t/2,-i/2,t/2,-i/2+s),e.lineTo(t/2,i/2),e.lineTo(-t/2,i/2),e.lineTo(-t/2,-i/2+s),e.quadraticCurveTo(-t/2,-i/2,-t/2+s,-i/2);let r=new Pi(e,{depth:.02,bevelEnabled:!0,bevelThickness:.012,bevelSize:.012,bevelSegments:3}),o=new Be({color:"#0b0f19",roughness:.04,clearcoat:1,transparent:!0,opacity:.9,metalness:.2});return[-1,1].forEach(l=>O(r,o,n,"item").position.set(l*.18,0,.03)),O(new He(.62,.035,.03,2,.012),ee("#111827",{roughness:.3}),n,"item").position.set(0,.095,.05),n},visor:()=>{let n=se(null),e=new Be({color:"#22d3ee",emissive:"#0891b2",emissiveIntensity:.7,roughness:.05,transparent:!0,opacity:.55,clearcoat:1,side:gt,depthWrite:!1}),t=O(bs(1.18,.22,0,.02,gi,Yn,.055,40,6),e,n,"item"),i=O(bs(.92,.18,0,-.016,Gu,mc,.05,40,6),e,n,"item");t.castShadow=i.castShadow=!1,n.userData.full=t,n.userData.baby=i;let s=new Zt({color:"#ecfeff"}),r=new it(bs(.3,.018,-.3,.07,gi,Yn,.062,10,1),s);return n.add(r),n.userData.full2=r,n},tophat:(n=ln.full)=>{let e=se(null,0,-n.half[1],0),t=ee("#111827",{roughness:.4,clearcoat:.5,side:gt}),i=so(72),s=n.half[1]-.1,r=.5,o=i.map(u=>$s(n,u,s,.03)),a=(u,d)=>o.map(g=>new x(g.x*u,d,g.z*u)),c=[[0,1],[.12,.98],[.55,.965],[.9,.995],[.98,1]].map(([u,d])=>a(d,s+u*r));c.push(a(.985,s+r),a(.7,s+r),a(.3,s+r),a(0,s+r)),O(Ji(c),t,e,"item"),O(Ji([a(1.012,s+.012),a(.995,s+.1)]),ee("#dc2626",{roughness:.55,side:gt}),e,"item"),O(new He(.085,.06,.02,2,.008),De.gold,e,"item").position.copy(a(1,s+.056)[36]).add(new x(0,0,.012));let f=O(Cu(a(1,s+.004),i,{w:()=>.13,dy:(u,d)=>(.08*Math.pow(Math.sin(d),2)-.012)*u*u,thick:.024}),t,e,"item");return f.castShadow=!0,e},beret:(n=ln.full)=>{let e=se(null,0,-n.half[1],0),t=ee("#b91c1c",{roughness:.92,clearcoat:0,sheen:1,sheenColor:new ge("#fecaca"),side:gt}),i=h=>n.half[1]-.115+.045*Math.sin(h),s=xs(n,{yb:i,yt:h=>i(h)+.045,off:.024,m:3});O(s.geo,t,e,"item");let r=s.rings[s.rings.length-1],o=Math.max(...r.map(h=>h.y)),l=[[1,0],[1.13,.025],[1.23,.06],[1.25,.1],[1.13,.145],[.8,.18],[.42,.198],[0,.205]].map(([h,f],u)=>r.map(d=>new x(d.x*h+.08*(u/7)*h,Xt(d.y,o,ft(u/3))+f,d.z*h)));return O(Ji(l),t,e,"item"),O(new ke(.018,.028,.06,10),t,e,"item").position.set(.08,o+.225,0),e},party:(n=ln.full)=>{let e=se(null,0,-n.half[1],0),t=tt(256,256,(c,h,f)=>{c.fillStyle="#f472b6",c.fillRect(0,0,h,f),c.fillStyle="#fde047";for(let d=-h;d<h*2;d+=46)c.save(),c.translate(d,0),c.rotate(.6),c.fillRect(0,-f,20,f*3),c.restore();c.fillStyle="#60a5fa";let u=fa(5);for(let d=0;d<26;d++)c.beginPath(),c.arc(u()*h,u()*f,5,0,7),c.fill()}),i=Ms(n,Math.PI*.4,.74,0),s=io(sa(n),i),r=se(e);r.position.copy(i).addScaledVector(s,-.018),Np(r,s);let o=O(new qi(.17,.42,40,1,!0),new Be({map:t,roughness:.55,clearcoat:.3,side:gt}),r,"item");o.position.y=.21;let a=O(new je(.055,18,14),ee("#fde047",{roughness:.95,clearcoat:0,sheen:1}),r,"item");a.position.y=.43;let l=O(new Kt(.165,.026,10,40),ee("#ffffff",{roughness:.95,clearcoat:0,sheen:1}),r,"item");return l.rotation.x=Math.PI/2,l.position.y=.03,Yi(a,c=>{a.position.x=Math.sin(c*3)*.008}),e},chef:(n=ln.full)=>{let e=se(null,0,-n.half[1],0),t=n.screenTop,i=ee("#f8fafc",{roughness:.9,clearcoat:0,sheen:.8,sheenColor:new ge("#ffffff"),side:gt}),s=f=>t+.035-.07*(1-Math.cos(f))/2,r=xs(n,{yb:s,yt:f=>s(f)+.15,off:.03,m:6});O(r.geo,i,e,"item");let o=r.rings[r.rings.length-1],a=Math.max(...o.map(f=>f.y)),l=r.A,c=[[1,0],[1.1,.05],[1.2,.15],[1.23,.26],[1.15,.36],[.93,.43],[.56,.47],[.22,.485],[0,.49]],h=c.map(([f,u],d)=>o.map((g,y)=>{let p=1+.05*Math.sin(l[y]*9)*Math.sin(Math.PI*d/(c.length-1));return new x(g.x*f*p,Xt(g.y,a,Math.min(1,d/2))+u,g.z*f*p)}));return O(Ji(h),i,e,"item"),tn(r.rings[0],.014,ee("#e2e8f0",{roughness:.9}),e,!0,144),e},flowercrown:(n=ln.full)=>{let e=se(null,0,-n.half[1],0),t=so(64),i=t.map(a=>$s(n,a,n.half[1]-.13,.026)),s=ee("#16a34a",{roughness:.7});tn(i,.02,s,e,!0,128);let r=ee("#22c55e",{roughness:.6});for(let a=2;a<64;a+=5){let l=i[a],c=i[(a+1)%64],h=O(new je(1,12,8),r,e,"item");h.position.copy(l).add(new x(0,.012,0)),h.scale.set(.045,.012,.022),h.lookAt(c.clone().add(new x(0,.04,0)))}let o=["#f9a8d4","#fde047","#ffffff","#c4b5fd","#fb7185","#fde047","#f9a8d4","#ffffff","#c4b5fd"];return o.forEach((a,l)=>{let c=i[Math.round(l*64/o.length)%64],h=new x(c.x,0,c.z).normalize().add(new x(0,.75,0)).normalize(),f=se(e);f.position.copy(c).addScaledVector(h,.012),f.quaternion.setFromUnitVectors(new x(0,0,1),h);for(let u=0;u<5;u++){let d=u/5*Math.PI*2,g=O(new je(.035,12,10),ee(a,{roughness:.5,sheen:1}),f,"item");g.position.set(Math.cos(d)*.038,Math.sin(d)*.038,0),g.scale.z=.45}O(new je(.022,10,8),ee("#f59e0b"),f,"item").position.z=.012}),e},foundershades:()=>{let n=se(null),e=ee("#0b0b0c",{roughness:.25,metalness:.6}),t=new Be({color:"#020403",roughness:.05,clearcoat:1,metalness:.3}),i=new Be({color:"#020403",roughness:.05,clearcoat:1,metalness:.3,emissive:new ge("#ffffff"),emissiveMap:_0.tex,emissiveIntensity:.9});[-1,1].forEach(r=>{let o=O(new ke(1,1,.02,40),t,n,"item");o.rotation.x=Math.PI/2,o.scale.set(.135,1,.085),o.position.set(r*.19,0,.035);let a=O(new Ci(1,40),i,n,"item");a.scale.set(.133,.083,1),a.position.set(r*.19,0,.0455);let l=O(new Kt(1,.1,10,48),e,n,"item");l.scale.set(.137,.088,.12),l.position.set(r*.19,0,.046)});let s=O(new ke(.008,.008,.12,8),e,n,"item");return s.rotation.z=Math.PI/2,s.position.set(0,.03,.05),n},founder_collar:()=>{let e=O(new Kt(.31,.06,14,40,Math.PI*2-1.1),ee("#6b4226",{roughness:.34,clearcoat:.55}),null,"item");return e.rotation.set(Math.PI/2,0,Math.PI/2+.55),e.position.set(0,.77,.01),e.scale.set(1.2,1.05,1),e},puffer_collar:()=>{let n=O(new Kt(.31,.075,16,40),ee("#0ea5e9",{roughness:.4,clearcoat:.7}),null,"item");return n.rotation.x=Math.PI/2,n.position.set(0,.77,.01),n.scale.set(1.2,1.05,1),n},medal:()=>{let n=se(null);[-1,1].forEach(i=>{let s=O(new He(.07,.3,.012,2,.004),ee(i<0?"#2563eb":"#dc2626",{roughness:.6}),n,"item");s.position.set(i*.06,.63,.335),s.rotation.z=i*.38});let e=tt(256,256,(i,s,r)=>{let o=i.createRadialGradient(s*.4,r*.35,10,s/2,r/2,s/2);o.addColorStop(0,"#fff3c4"),o.addColorStop(.6,"#f5c542"),o.addColorStop(1,"#b7791f"),i.fillStyle=o,i.fillRect(0,0,s,r),i.fillStyle="#7c4a03",i.font=`800 ${r*.55}px -apple-system, Arial, sans-serif`,i.textAlign="center",i.textBaseline="middle",i.fillText("1",s/2,r*.54)}),t=O(new ke(.085,.085,.02,40),[De.gold,new Be({map:e,metalness:.8,roughness:.25,clearcoat:.7}),De.gold],n,"item");return t.rotation.x=Math.PI/2,t.position.set(0,.47,.345),n.userData.sparkle=!0,n},pearls:()=>{let n=se(null),e=new Be({color:"#fdf8f2",roughness:.15,clearcoat:1,sheen:1,sheenColor:new ge("#fbcfe8"),iridescence:.4});for(let t=0;t<30;t++){let i=t/30*Math.PI*2,s=Math.max(0,Math.cos(i));O(new je(.024,14,10),e,n,"item").position.set(Math.sin(i)*.31,.765-.15*Math.pow(s,1.6),Math.cos(i)*.3+.04)}return n},bandana:()=>{let n=se(null),e=tt(256,256,(l,c,h)=>{l.fillStyle="#dc2626",l.fillRect(0,0,c,h),l.fillStyle="#ffffff";for(let f=12;f<h;f+=32)for(let u=f/32%2*16;u<c;u+=32)l.beginPath(),l.arc(u,f,5,0,7),l.fill();l.strokeStyle="#fff",l.lineWidth=4,l.strokeRect(10,10,c-20,h-20)}),t=new In;t.moveTo(-.24,0),t.lineTo(.24,0),t.lineTo(0,-.24),t.closePath();let i=new Wo(t,8),s=i.attributes.uv,r=i.attributes.position;for(let l=0;l<r.count;l++){s.setXY(l,r.getX(l)/.48+.5,-r.getY(l)/.24);let c=r.getX(l),h=r.getY(l);r.setZ(l,-.06*(c*c)/.06+.02*(h/-.24))}i.computeVertexNormals();let o=O(i,new Be({map:e,roughness:.85,side:gt}),n,"item");o.position.set(0,.74,.34),o.rotation.x=-.18;let a=O(new Kt(.33,.03,10,40),new Be({map:e,roughness:.85}),n,"item");return a.rotation.x=Math.PI/2,a.scale.set(1.08,.9,1),a.position.y=.76,n},phone:()=>{let n=se(null),e=O(new He(.13,.24,.018,3,.012),ee("#111827",{roughness:.25,clearcoat:1,metalness:.3}),n,"item"),t=document.createElement("canvas");t.width=128,t.height=240;let i=t.getContext("2d"),s=new Hs(t);s.colorSpace=Ht;let r=f=>{i.fillStyle="#0b1220",i.fillRect(0,0,128,240),i.fillStyle="#121b2c",i.fillRect(8,14-f%60,112,44),i.fillStyle="#34d399",i.font="700 16px -apple-system, Arial",i.fillText("\xA3128",16,42-f%60),i.strokeStyle="#34d399",i.lineWidth=3,i.beginPath();for(let u=0;u<10;u++)i.lineTo(10+u*12,150-(u*7+Math.sin(u+f*.05)*6)-f%60*.3);i.stroke();for(let u=0;u<4;u++)i.fillStyle="#18233a",i.fillRect(8,168+u*22-f%22,112,16);s.needsUpdate=!0};r(0),n.userData.drawScreen=r;let o=document.createElement("canvas");o.width=192,o.height=130;let a=o.getContext("2d");n.userData.selfie=(f,u)=>{if(f==="flash"){i.fillStyle="#ffffff",i.fillRect(0,0,128,240),s.needsUpdate=!0;return}if((f==="view"||!n.userData.took)&&(_a(a,192,130,{expr:f==="view"?"big":"wink",col:lo(),glow:.9,t:u}),n.userData.took=f!=="view"),i.fillStyle="#0b1220",i.fillRect(0,0,128,240),f==="view"){let d=i.createLinearGradient(0,0,0,240);d.addColorStop(0,"#1e3a5f"),d.addColorStop(1,"#0f172a"),i.fillStyle=d,i.fillRect(0,20,128,170),i.fillStyle="#e2e8f0",dn(i,16,52,96,90,30),i.fill(),i.drawImage(o,22,64,84,57),i.strokeStyle="rgba(255,255,255,0.5)",i.lineWidth=1;for(let g=1;g<3;g++)i.beginPath(),i.moveTo(g*128/3,20),i.lineTo(g*128/3,190),i.stroke(),i.beginPath(),i.moveTo(0,20+g*170/3),i.lineTo(128,20+g*170/3),i.stroke();i.fillStyle="#ffffff",i.beginPath(),i.arc(64,214,14,0,7),i.fill(),i.strokeStyle="#0b1220",i.lineWidth=3,i.beginPath(),i.arc(64,214,10,0,7),i.stroke()}else{i.fillStyle="#111827",i.fillRect(0,0,128,240),i.fillStyle="#f8fafc",dn(i,12,38,104,140,6),i.fill();let d=i.createLinearGradient(0,46,0,136);d.addColorStop(0,"#38bdf8"),d.addColorStop(1,"#a78bfa"),i.fillStyle=d,i.fillRect(20,46,88,90),i.fillStyle="#e2e8f0",dn(i,30,58,68,64,22),i.fill(),i.drawImage(o,34,68,60,41),i.fillStyle="#0f172a",i.font="700 13px -apple-system, Arial",i.textAlign="center",i.fillText("me + my stash",64,160),i.fillStyle="#fb7185",i.font="700 22px -apple-system, Arial",i.fillText("\u2665 1",64,206)}s.needsUpdate=!0};let l=new it(new Mn(.115,.215),new Zt({map:s}));l.position.z=-.0095,l.rotation.y=Math.PI,n.add(l),l.userData.part="item";let c=O(new ke(.012,.012,.006,16),ee("#334155",{roughness:.1}),n,"item");return c.rotation.x=Math.PI/2,c.position.set(-.035,.09,.011),Ki(n,.05,{size:.9,fg:"#e2e8f0",dot:"#34d399"}).position.set(0,-.01,.0095),n},icecream:()=>{let n=se(null),e=tt(128,128,(a,l,c)=>{a.fillStyle="#d6a061",a.fillRect(0,0,l,c),a.strokeStyle="#a16207",a.lineWidth=4;for(let h=-l;h<l*2;h+=18)a.beginPath(),a.moveTo(h,0),a.lineTo(h+c,c),a.moveTo(h,c),a.lineTo(h+c,0),a.stroke()},{repeat:[2,1]}),t=O(new qi(.055,.18,28,1,!0),new Be({map:e,roughness:.8,side:gt}),n,"item");t.rotation.x=Math.PI,t.position.y=-.03;let i=O(new je(.065,28,20),ee("#f9a8d4",{roughness:.6,clearcoat:.3}),n,"item");i.position.y=.085,i.scale.y=.92;let s=O(new je(.058,28,20),ee("#a7f3d0",{roughness:.6,clearcoat:.3}),n,"item");s.position.y=.17,s.scale.y=.9;let r=O(new je(.02,16,12),ee("#dc2626",{roughness:.15,clearcoat:1}),n,"item");r.position.y=.235;let o=O(new je(.014,10,8),ee("#f9a8d4",{roughness:.5}),n,"item");return o.position.set(.05,.05,.02),o.scale.y=1.6,Yi(o,a=>{let l=a*.25%1;o.position.y=.06-l*.07,o.scale.setScalar(l<.9?1:.001),o.scale.y=l<.9?1.6:.001}),n.userData.scoops=[i,s],n},piggy:()=>{let n=se(null),e=ee("#f9a8d4",{roughness:.3,clearcoat:.8}),t=ee("#db2777",{roughness:.4});O(new je(.11,32,24),e,n,"item").scale.set(1,.88,1.3);let s=O(new ke(.04,.045,.03,24),e,n,"item");s.rotation.x=Math.PI/2,s.position.z=.15,[-1,1].forEach(o=>{O(new je(.008,8,6),t,n,"item").position.set(o*.014,0,.166);let a=Jl(.03,.05,e,n,12);a.position.set(o*.06,.09,.07),a.rotation.z=-o*.4,[-1,1].forEach(l=>{O(new ke(.02,.018,.04,12),e,n,"item").position.set(o*.06,-.09,l*.07)})}),[-1,1].forEach(o=>{O(new je(.01,8,6),ee("#111827"),n,"item").position.set(o*.04,.035,.125)});let r=O(new He(.05,.008,.014,1,.003),ee("#111827"),n,"item");return r.position.y=.097,tn([new x(0,.01,-.14),new x(.02,.04,-.17),new x(-.01,.06,-.17),new x(.01,.05,-.155)],.006,e,n,!1,20),n.rotation.y=.5,n.scale.setScalar(1.15),n},coffee:()=>{let n=se(null),e=O(new ke(.075,.058,.2,32,1,!0),ee("#f8fafc",{roughness:.75,side:gt}),n,"item"),t=tt(256,64,(o,a,l)=>{o.fillStyle="#92400e",o.fillRect(0,0,a,l),o.fillStyle="#fde68a",o.font="800 30px -apple-system, Arial",o.textAlign="center",o.textBaseline="middle",o.fillText("\u2605 STASH \u2605",a/2,l/2+2)}),i=O(new ke(.073,.066,.075,32,1,!0),new Be({map:t,roughness:.9,side:gt}),n,"item");i.position.y=-.005,i.scale.setScalar(1.015);let s=O(new ke(.08,.08,.025,32),ee("#1f2937",{roughness:.4}),n,"item");s.position.y=.112;let r=O(new ke(.068,.078,.02,32),ee("#334155",{roughness:.4}),n,"item");return r.position.y=.13,O(new ke(.075,.075,.004,32),ee("#3f2a1d"),n,"item").position.y=.098,n.userData.steam=!0,n},receipt:()=>{let n=se(null),e=tt(128,512,(r,o,a)=>{r.fillStyle="#fafaf9",r.fillRect(0,0,o,a),r.fillStyle="#78716c",r.font="700 14px Menlo, monospace",r.fillText("STASH MART",18,26);for(let l=0;l<16;l++)r.fillRect(12,50+l*24,40+Math.random()*30,5),r.fillRect(o-40,50+l*24,26,5);r.fillStyle="#111827",r.font="800 16px Menlo, monospace",r.fillText("TOTAL \xA312",14,a-30)}),t=new Mn(.12,.36,1,24),i=t.attributes.position;for(let r=0;r<i.count;r++){let o=i.getY(r);i.setZ(r,Math.max(0,-o-.05)*Math.max(0,-o-.05)*1.6)}t.computeVertexNormals();let s=O(t,new Be({map:e,roughness:.95,side:gt}),n,"item");return s.position.y=-.17,s.castShadow=!0,n.userData.strip=s,n},guitar:()=>{let n=se(null),e=ee("#c2763a",{roughness:.45,clearcoat:.9}),t=ee("#3f2a1d",{roughness:.5}),i=new In;i.absarc(0,-.12,.16,0,Math.PI*2,!1);let s=new In;s.absarc(0,.1,.12,0,Math.PI*2,!1);let r=new Pi(i,{depth:.07,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2,curveSegments:32}),o=new Pi(s,{depth:.07,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2,curveSegments:32}),a=se(n,.2,.36,-.335);a.rotation.x=-.34;let l=se(a);l.rotation.set(0,Math.PI,.66),l.scale.setScalar(1.25),O(r,e,l,"item"),O(o,e,l,"item"),O(new Ci(.045,24),ee("#1c1008"),l,"item").position.set(0,0,.081),O(new He(.09,.02,.012,2,.004),t,l,"item").position.set(0,-.16,.083),Ki(l,.07,{bg:"#0f172a",size:.82,round:!0}).position.set(.075,-.2,.0805),O(new He(.05,.42,.03,2,.01),t,l,"item").position.set(0,.42,.05),O(new He(.07,.1,.03,2,.01),t,l,"item").position.set(0,.67,.05);for(let y=0;y<4;y++)O(new ke(.0025,.0025,.62,4),De.silver,l,"item").position.set(-.012+y*.008,.25,.083);let g=ee("#111827",{roughness:.6});return O(js(si,[new x(.34,.3,-.22),new x(.4,.3,.05),new x(.24,.4,.3),new x(0,.55,.32),new x(-.22,.7,.28),new x(-.3,.8,0),new x(-.22,.72,-.28),new x(-.12,.66,-.31)],{w:.05,t:.014,off:.012}),g,n,"item").userData.underHead=!0,n},skateboard:()=>{let n=se(null),e=tt(1024,256,(a,l,c)=>{let h=a.createLinearGradient(0,0,l,0);h.addColorStop(0,"#22d3ee"),h.addColorStop(.5,"#a78bfa"),h.addColorStop(1,"#f472b6"),a.fillStyle=h,a.fillRect(0,0,l,c),$i(a,l*.3,c*.5,c*.78,{fg:"#0f172a",dot:"#fde047"}),a.fillStyle="#0f172a",a.font=`800 ${c*.42}px 'DM Sans', 'Arial Black', Arial, sans-serif`,a.textAlign="left",a.textBaseline="middle",a.fillText("STASH",l*.42,c*.54)}),t=se(n,0,.45,-.37);t.rotation.z=.12;let i=new He(.96,.26,.026,5,.012),s=i.attributes.position;for(let a=0;a<s.count;a++){let l=s.getX(a),c=Math.max(0,Math.abs(l)-.36)/.12;s.setZ(a,s.getZ(a)+c*c*.05)}i.computeVertexNormals();let r=ee("#111827",{roughness:.95,clearcoat:0}),o=ee("#1f2937");return O(i,[o,o,o,o,r,new Be({map:e,roughness:.4,clearcoat:.6})],t,"item"),[-1,1].forEach(a=>{O(new He(.03,.17,.03,2,.008),De.silver,t,"item").position.set(a*.3,0,-.03),[-1,1].forEach(c=>{O(new ke(.032,.032,.032,20),ee("#fde68a",{roughness:.5}),t,"item").position.set(a*.3,c*.095,-.052)})}),bu(n,ee("#111827",{roughness:.6}),.32,.6),n},tote:()=>{let n=se(null),e=tt(256,288,(l,c,h)=>{l.fillStyle="#f5f0e6",l.fillRect(0,0,c,h),l.fillStyle="rgba(0,0,0,0.04)";for(let f=0;f<c;f+=3)l.fillRect(f,0,1,h);$i(l,c/2,h*.4,c*.5,{bg:"#0f172a",fg:"#ffffff",dot:"#22c55e"}),l.fillStyle="#0f172a",l.font=`800 ${h*.13}px 'DM Sans', 'Arial Black', Arial, sans-serif`,l.textAlign="center",l.textBaseline="middle",l.fillText("STASH",c/2,h*.8)}),t=ee("#ece4d4",{roughness:.95}),i=new Be({map:e,roughness:.95}),s=O(new He(.26,.29,.06,3,.02),[t,t,t,t,i,i],n,"item");s.position.set(.42,.33,-.37),s.rotation.set(0,.62,.04),s.updateMatrix();let r=new x(-.1,.13,0).applyMatrix4(s.matrix),o=new x(.1,.13,0).applyMatrix4(s.matrix),a=[[.34,.58,-.24],[.3,.66,-.13],[.2,.8,-.02],[.27,.68,-.27],[.35,.58,-.31]].map(([l,c,h])=>Es(si,new x(l,c,h),.02));return O(js(si,a,{w:.034,t:.012,off:.012,seg:50}),t,n,"item").userData.underHead=!0,tn([r,r.clone().lerp(a[0],.5).add(new x(0,.02,0)),a[0]],.012,t,n,!1,12),tn([o,o.clone().lerp(a[4],.5).add(new x(0,.02,0)),a[4]],.012,t,n,!1,12),n},hearts:()=>{let n=se(null),e=new In;e.moveTo(0,-.09),e.bezierCurveTo(-.17,0,-.11,.12,0,.05),e.bezierCurveTo(.11,.12,.17,0,0,-.09);let t=new gs;t.moveTo(0,-.065),t.bezierCurveTo(-.13,0,-.085,.09,0,.03),t.bezierCurveTo(.085,.09,.13,0,0,-.065),e.holes.push(t);let i=new Pi(e,{depth:.02,bevelEnabled:!0,bevelThickness:.008,bevelSize:.006,bevelSegments:2,curveSegments:18}),s=ee("#ef4444",{roughness:.25}),r=new In(t.getPoints(24)),o=new Be({color:"#fb7185",transparent:!0,opacity:.45,roughness:.05,clearcoat:1});[-1,1].forEach(l=>{O(i,s,n,"item").position.set(l*.18,0,.03);let c=O(new Wo(r),o,n,"item");c.position.set(l*.18,0,.04),c.castShadow=!1});let a=O(new ke(.012,.012,.12,8),s,n,"item");return a.rotation.z=Math.PI/2,a.position.set(0,.03,.045),n},goggles:()=>{let n=se(null),e=tt(256,64,(r,o,a)=>{let l=r.createLinearGradient(0,0,o,a);l.addColorStop(0,"#f97316"),l.addColorStop(.5,"#facc15"),l.addColorStop(1,"#a855f7"),r.fillStyle=l,r.fillRect(0,0,o,a),r.fillStyle="rgba(255,255,255,0.35)",r.fillRect(o*.1,a*.15,o*.25,a*.12)}),t=O(bs(1,.28,0,.06,gi,Yn,.045,40,8),ee("#111827",{roughness:.4}),n,"item"),i=O(bs(.9,.2,0,.06,gi,Yn,.06,40,8),new Be({map:e,roughness:.05,metalness:.4,clearcoat:1}),n,"item");t.castShadow=i.castShadow=!1;let s=so(72).map(r=>$s(ln.full,r,.15,.04));return tn(s,.035,ee("#2563eb",{roughness:.7}),n,!0,144),n.userData.onHead=!0,n},fitband:()=>{let n=se(null),e=tt(256,32,(r,o,a)=>{r.fillStyle="#1f2937",r.fillRect(0,0,o,a),r.strokeStyle="#374151",r.lineWidth=2;for(let l=0;l<o;l+=6)r.beginPath(),r.moveTo(l,0),r.lineTo(l+3,a),r.stroke()},{repeat:[3,1]}),t=O(new Kt(.084,.024,12,40),new Be({map:e,roughness:.95,sheen:.6}),n,"item");t.rotation.x=Math.PI/2,t.scale.set(1,1,1.25),O(new He(.075,.032,.05,3,.012),ee("#0b0f19",{roughness:.3,clearcoat:1}),n,"item").position.set(0,0,.1);let s=O(new Mn(.014,.014),Vx("#34d399",2.2),n,"item");return s.position.set(.024,.017,.1),s.rotation.x=-Math.PI/2,Yi(s,r=>{s.material.emissiveIntensity=1+Math.max(0,Math.sin(r*7.5))*2.5}),n},beads:()=>{let n=se(null),e=["#f472b6","#fde047","#60a5fa","#34d399","#a78bfa","#fb923c"];for(let i=0;i<14;i++){let s=i/14*Math.PI*2;O(new je(.022,14,10),ee(e[i%e.length],{roughness:.2,clearcoat:1}),n,"item").position.set(Math.cos(s)*.088,0,Math.sin(s)*.088)}return O(new He(.04,.04,.03,2,.008),ee("#ffffff",{roughness:.3}),n,"item").position.set(0,0,.1),n},sport:()=>Vl("#a3e635","#0b1220"),classic:()=>Vl("#92400e","#fde68a",!0),smart:()=>Vl("#111827","led"),diamond:()=>Vl("#e5e7eb","gem")};function Vl(n,e,t){let i=se(null),s=O(new Kt(.084,.026,10,30),ee(n,{roughness:.4,metalness:n==="#e5e7eb"?.9:0}),i,"item");s.rotation.x=Math.PI/2;let r=se(i,0,0,.095);if(e==="led"){let o=O(new He(.1,.1,.03,2,.02),ee("#111827"),r,"item"),a=O(new Mn(.075,.075),De.led,r,"item");a.position.z=.017}else if(e==="gem"){O(new ke(.05,.05,.03,24),De.silver,r,"item").rotation.x=Math.PI/2;let o=O(new Go(.045),new Be({color:"#e0f2fe",roughness:0,metalness:0,clearcoat:1,emissive:"#7dd3fc",emissiveIntensity:.4}),r,"item");o.position.z=.03,i.userData.sparkle=!0}else{let o=O(new ke(.055,.055,.03,28),t?De.gold:ee("#1f2937"),r,"item");o.rotation.x=Math.PI/2;let a=O(new Ci(.045,28),ee(e,{roughness:.3}),r,"item");a.position.z=.016}return i}var Zu=n=>n==="baby"?ln.baby:n==="teen"||n==="grown"?ln.pods:ln.full;function bc(n,e,t=Vt()){if(n!=="hat")return e;let i=Zu(t).key;return e+"@"+(i==="p"&&e!=="headphones"?"f":i)}function Gl(n,e){if(!It.has(n)){let t=e();It.set(n,t)}return It.get(n)}function la(n,e){n.parent!==e&&e.add(n)}var oi={shell:new ge("#eef2f7"),shade:new ge("#c3ccd9")};function or(){let n=Vt(),e=n==="baby",t=d=>!e||n0.has(d);It.forEach(d=>{d.visible=!1}),mt.visible=!1,_u.visible=!1;for(let[d]of uc){let g=J.wear[d];if(!g||!Ks[g]||!t(d)||d==="top")continue;let y={hat:p0,glasses:ia,neck:Qs,hand:sn.holdFix,back:Rp,bag:Cp,watch:St.wrist}[d],p=d==="hat"?Gl(bc(d,g,n),()=>Ks[g](Zu(n))):Gl(g,Ks[g]);la(p,g==="visor"||g==="goggles"?m0:y),g==="goggles"&&(p.scale.setScalar(e?.86:1),p.position.set(0,e?-.05:0,e?-.02:0)),p.visible=!0,g==="visor"&&(p.userData.full.visible=!e,p.userData.full2.visible=!e,p.userData.baby.visible=e)}let i=t("hand")?J.wear.hand:null,s=i&&vi[i]||{type:"open"};Sn(sn,s.type,s.r,s),Sn(St,"open"),J._held=i;let r=null,o=!1,a=!e&&ir[J.wear.top]?J.wear.top:null;if(a){let d=ir[a];if(mt.material=v0("t:"+a,d,mt.userData.aspect||1),mt.visible=!0,r=d.sleeve,o=!!d.long,_u.material.color.set(d.hem||Ec(d.base,"#000000",.3)),_u.visible=!0,a==="hoodie"){let g=Gl("hoodie_hood",Ks.hoodie_hood);la(g,dt),g.visible=!0}if(d.extra&&Ks[d.extra]){let g=Gl(d.extra,Ks[d.extra]);la(g,dt),g.visible=!0}mt.scale.set(d.puffy?1.08:1.045,d.puffy?1.05:1.035,d.puffy?1.1:1.06)}Qs.position.z=mt.visible?.035:0,Qs.scale.set(mt.visible?1.06:1,1,1),[Cp,Rp].forEach(d=>d.scale.set(mt.visible?mt.scale.x*1.01:1,1,mt.visible?mt.scale.z*1.01:1));let l=Bu();De.shell.metalness=l.metal?.65:0,De.shell.roughness=l.metal?.25:l.gloss?.3:.42,De.shell.clearcoat=l.gloss?1:.6,De.shell.sheen=l.gloss?.15:.4,oi.shell.set(l.shell),oi.shade.set(l.shade),oi.sleeve=new ge(r||l.shell),oi.fore=new ge(o?r:l.shell),oi.longSleeve=o;let c=!!(a&&ir[a].leather);Ip(De.sleeve,!!r,c),Ip(De.fore,o,c);let h=r?1.13:1,f=o?1.1:1;J._armK={k:h,k2:f},[sn,St].forEach(d=>{d.upper.scale.set(h,1,h),d.fore.scale.set(f,1,f)}),oi.leg=new ge(l.shade);let u=t("hat")?J.wear.hat:null;J._antennaHidden=!!(u&&i0.has(u)),J._hover=!e&&J.wear.back==="jetpack",er.visible=u==="foundercap",$x(),S0()}function $x(){let n=Vt(),e=n==="baby";f0.visible=Yu.visible=e,vc.visible=qu.visible=!e,dt.visible=!e,Wu.visible=!e,c0.visible=e,sn.g.visible=St.g.visible=!e,xc.forEach(t=>{t.visible=n==="teen"||n==="grown"}),co.visible=!J._antennaHidden&&n!=="kid",e?(na.scale.y=.45,na.position.y=.063,to.position.y=.15,to.scale.setScalar(.75)):(na.scale.y=1,na.position.y=.14,to.position.y=.3,to.scale.setScalar(1)),Ss.visible=n==="grown"&&J.life!=="dead",_c.visible=n==="grown"&&!mt.visible,ri.position.y=e?.1:.74,ut.position.y=e?.54:.5,e?(ia.position.set(0,-.016,.47),ia.scale.setScalar(.76)):(ia.position.set(0,.02,.5),ia.scale.setScalar(1)),ha.position.z=e?.8:.85,Di.position.set(e?.2:.27,e?.08:.12,e?.4:.42)}function S0(){let n=uc.map(([e])=>J.wear[e]).filter(Boolean).map(e=>{var t;return(t=Object.values(Fu).flat().find(i=>i.id===e))==null?void 0:t.name}).filter(Boolean);zn.setAttribute("aria-label",`Stash, ${J.stage}, ${Bu().name} shell${n.length?", wearing "+n.join(", "):""}`)}var go={glow:d0,heart:tt(128,128,(n,e)=>{n.fillStyle="#fb7185",n.shadowColor="#fb7185",n.shadowBlur=16,n.beginPath(),n.moveTo(e/2,e*.82),n.bezierCurveTo(e*.1,e*.55,e*.12,e*.18,e/2,e*.34),n.bezierCurveTo(e*.88,e*.18,e*.9,e*.55,e/2,e*.82),n.fill()}),spark:tt(64,64,fc([[0,"rgba(255,255,240,1)"],[.2,"rgba(253,224,71,0.9)"],[.55,"rgba(251,146,60,0.25)"],[1,"rgba(251,146,60,0)"]])),star:tt(128,128,(n,e)=>{let t=n.createRadialGradient(e/2,e/2,0,e/2,e/2,e/2);t.addColorStop(0,"rgba(255,255,255,1)"),t.addColorStop(1,"rgba(255,255,255,0)"),n.fillStyle=t,n.beginPath(),n.moveTo(e/2,0),n.quadraticCurveTo(e*.55,e*.45,e,e/2),n.quadraticCurveTo(e*.55,e*.55,e/2,e),n.quadraticCurveTo(e*.45,e*.55,0,e/2),n.quadraticCurveTo(e*.45,e*.45,e/2,0),n.fill()}),z:tt(128,128,(n,e)=>{n.fillStyle="#cbd5e1",n.font=`600 ${e*.8}px Fredoka, 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("z",e/2,e/2)}),plus:tt(256,128,(n,e,t)=>{n.font=`800 ${t*.62}px 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.lineWidth=10,n.strokeStyle="rgba(4,20,14,0.85)",n.strokeText("+10",e/2,t/2),n.fillStyle="#fbbf24",n.fillText("+10",e/2,t/2)})};go.drop=tt(64,96,(n,e,t)=>{let i=n.createLinearGradient(0,t*.2,0,t);i.addColorStop(0,"#e0f2fe"),i.addColorStop(1,"#38bdf8"),n.fillStyle=i,n.beginPath(),n.moveTo(e/2,t*.04),n.bezierCurveTo(e*.62,t*.3,e*.94,t*.5,e*.94,t*.68),n.arc(e/2,t*.68,e*.44,0,Math.PI),n.bezierCurveTo(e*.06,t*.5,e*.38,t*.3,e/2,t*.04),n.fill(),n.strokeStyle="rgba(14,116,144,0.55)",n.lineWidth=3,n.stroke(),n.fillStyle="rgba(255,255,255,0.95)",n.beginPath(),n.ellipse(e*.36,t*.66,e*.1,t*.09,-.5,0,7),n.fill()});go.note=tt(128,128,(n,e)=>{n.fillStyle="#ffffff",n.beginPath(),n.ellipse(e*.38,e*.72,e*.16,e*.12,-.4,0,7),n.fill(),n.fillRect(e*.5,e*.18,e*.07,e*.55),n.beginPath(),n.moveTo(e*.57,e*.18),n.quadraticCurveTo(e*.85,e*.3,e*.78,e*.48),n.lineTo(e*.57,e*.34),n.fill()});var ro=[];function wt(n,e,t={}){if(ro.length>170)return;let i=new ks({map:go[n],color:t.color||16777215,transparent:!0,depthWrite:!1,blending:t.add?wi:us}),s=new Bs(i);s.position.copy(e);let r=t.size||.15;s.scale.set(r*(t.aspect||1),r,1),Mt.add(s),ro.push({s,v:(t.v||new x).clone(),g:t.g??0,life:t.life||1,age:0,size:r,aspect:t.aspect||1,grow:t.grow||0,drag:t.drag||0,wob:t.wob||0,ph:Math.random()*6,align:!!t.align,splash:!!t.splash})}function jx(n){for(let e=ro.length-1;e>=0;e--){let t=ro[e];if(t.age+=n,t.age>=t.life){Mt.remove(t.s),t.s.material.dispose(),ro.splice(e,1);continue}if(t.v.y-=t.g*n,t.drag&&t.v.multiplyScalar(1-t.drag*n),t.s.position.addScaledVector(t.v,n),t.wob&&(t.s.position.x+=Math.sin(t.age*6+t.ph)*t.wob*n),t.align&&(t.s.material.rotation=Math.atan2(t.v.x,-t.v.y)),t.splash&&t.s.position.y<.015){let r=t.s.position.clone().setY(.02);for(let o=0;o<3;o++)wt("glow",r,{v:new x(fe(-.25,.25),fe(.25,.5),fe(-.1,.25)),g:3,size:.022,life:.32,color:8246268,add:!0});Mt.remove(t.s),t.s.material.dispose(),ro.splice(e,1);continue}let i=t.age/t.life;t.s.material.opacity=i<.15?i/.15:1-Math.pow((i-.15)/.85,2);let s=t.size*(1+t.grow*t.age);t.s.scale.set(s*t.aspect,s,1)}}var Kl=[],Qx=new ke(.07,.07,.018,28);function Mc(n,e=1,t=1){for(let i=0;i<e;i++){let s=new it(Qx,De.gold);s.castShadow=!0,s.position.copy(n),Mt.add(s),Kl.push({m:s,v:new x(fe(-.5,.5)*t,fe(2,2.8),fe(.4,.9)),w:new x(fe(4,9),fe(-3,3),fe(-2,2)),age:0,bounced:0})}}function eb(n){for(let e=Kl.length-1;e>=0;e--){let t=Kl[e];if(t.age+=n,t.v.y-=6.5*n,t.m.position.addScaledVector(t.v,n),t.m.rotation.x+=t.w.x*n,t.m.rotation.y+=t.w.y*n,t.m.position.y<.01&&(t.m.position.y=.01,t.bounced<2?(t.v.y=-t.v.y*.4,t.v.x*=.6,t.v.z*=.6,t.bounced++):(t.v.set(0,0,0),t.w.multiplyScalar(.9))),t.age>2.2){let i=Math.max(0,1-(t.age-2.2)/.5);t.m.scale.setScalar(i),i<=0&&(Mt.remove(t.m),Kl.splice(e,1))}}}var ea=null,$l=!0,Op=!1;function T0(){if(!$l)return null;if(!ea)try{ea=new(window.AudioContext||window.webkitAudioContext)}catch{return null}return ea.state==="suspended"&&ea.resume(),ea}function Ke(n,e,t={}){let i=T0();if(!i)return;let s=i.currentTime+(t.delay||0),r=i.createOscillator(),o=i.createGain();r.type=t.type||"sine",r.frequency.setValueAtTime(n,s),t.slide&&r.frequency.exponentialRampToValueAtTime(Math.max(30,n*t.slide),s+e),o.gain.setValueAtTime(1e-4,s),o.gain.exponentialRampToValueAtTime(t.vol||.1,s+(t.attack||.01)),o.gain.exponentialRampToValueAtTime(1e-4,s+e),r.connect(o).connect(i.destination),r.start(s),r.stop(s+e+.05)}var ye={boop(){Ke(520,.16,{slide:1.7}),Ke(780,.14,{delay:.07,slide:1.35,vol:.08})},coin(){Ke(988,.08,{type:"square",vol:.04}),Ke(1319,.28,{type:"square",vol:.04,delay:.07})},up(){[523,659,784,1047].forEach((n,e)=>Ke(n,.22,{type:"triangle",vol:.09,delay:e*.08}))},sad(){[392,349,311,262].forEach((n,e)=>Ke(n,.42,{type:"triangle",vol:.07,delay:e*.3}))},zap(){Ke(160,.22,{type:"sawtooth",vol:.035,slide:.45}),Ke(900,.06,{type:"square",vol:.025,delay:.05})},bleep(){Ke(1200,.08,{type:"square",vol:.035}),Ke(1600,.09,{type:"square",vol:.035,delay:.09})},pick(){Ke(660,.08,{type:"triangle",vol:.06}),Ke(990,.08,{type:"triangle",vol:.05,delay:.05})},off(){Ke(440,1,{vol:.09,slide:.12})},boot(){[262,392,523,784].forEach((n,e)=>Ke(n,.2,{vol:.08,delay:.2+e*.13}))},charge(){Ke(200,1.2,{type:"sawtooth",vol:.03,slide:4.5})},snore(){Ke(130,.7,{vol:.05,slide:.8,attack:.2}),Ke(96,.9,{type:"sawtooth",vol:.018,slide:.85,attack:.3}),Ke(1180,.7,{type:"sine",vol:.012,slide:.62,attack:.2,delay:1.5})},grr(){Ke(110,.32,{type:"sawtooth",vol:.05,slide:.8}),Ke(140,.22,{type:"sawtooth",vol:.035,delay:.12,slide:.7})},thudStep(){Ke(85,.12,{type:"sine",vol:.09,slide:.7})},puff(){[0,.35,.7].forEach(n=>Ke(240,.16,{type:"triangle",vol:.035,delay:n,slide:.6}))},thud(){Ke(70,.18,{type:"sine",vol:.12,slide:.6})},burp(){Ke(120,.26,{type:"sawtooth",vol:.05,slide:.65}),Ke(95,.18,{type:"triangle",vol:.05,delay:.1,slide:.8})},chomp(){Ke(260,.05,{type:"square",vol:.03}),Ke(200,.06,{type:"square",vol:.025,delay:.06})},ding(){Ke(1568,.12,{type:"sine",vol:.03}),Ke(2093,.16,{type:"sine",vol:.025,delay:.08})},lift(){Ke(330,.1,{type:"triangle",vol:.05,slide:1.4})},shutter(){Ke(2600,.025,{type:"square",vol:.05}),Ke(900,.05,{type:"square",vol:.045,delay:.05,slide:.6})},giggle(){[700,820,700,900].forEach((n,e)=>Ke(n,.07,{type:"triangle",vol:.06,delay:e*.075}))},whoosh(){Ke(300,.5,{type:"sine",vol:.05,slide:3})},slurp(){Ke(520,.07,{type:"triangle",vol:.025,slide:1.4})},ahh(){Ke(392,.35,{type:"sine",vol:.05,slide:.8})},beat(){Ke(90,.12,{type:"sine",vol:.08}),Ke(90,.12,{type:"sine",vol:.06,delay:.18})},yawn(){Ke(330,.9,{type:"sine",vol:.05,slide:.55,attack:.25})},note(){Ke(Yl([523,587,659,784]),.14,{type:"triangle",vol:.04})},step(){Ke(140,.05,{type:"sine",vol:.03})},purr(){for(let n=0;n<6;n++)Ke(110+n%2*8,.12,{type:"sine",vol:.04,delay:n*.1})}};function w0(){Op||(Op=!0,T0())}var T={t:0,blink:0,nextBlink:2,look:new j,lookTarget:new j,lastPointer:-10,nextWander:1,squint:0,dizzy:0,taps:[],spin:0,bounceY:0,bounceV:0,scale:s0.grown,scaleV:0,crt:0,crtOn:!1,boot:0,charge:0,plant:0,plantWiggle:0,deadAt:-1,lean:0,flicker:1,nextZ:0,nextSpark:0,nextCheer:0,hoverY:0,glitchJit:0,sparkle:0,flash:0,surprise:0,idleFace:null,idleFaceT:0,nextIdle:7,wave:0,paused:!1},Fp=["lz","lx","lez","lex","rz","rx","rez","rex"],pi={lz:-.38,lx:0,lez:.18,lex:-.1,rz:.38,rx:0,rez:-.18,rex:-.1},Wl={},kp="";function A0(n){let e=zn.getBoundingClientRect(),t=(n.clientX-e.left)/e.width*2-1,i=-((n.clientY-e.top)/e.height)*2+1;T.lookTarget.set(Lt(t*1.2,-1,1),Lt((i-.15)*1.2,-1,1)),T.lastPointer=T.t}var Kr={down:{lz:-.38,lx:0,lez:.18,lex:-.1,rz:.38,rx:0,rez:-.18,rex:-.1},wave:{rz:1.32,rx:0,rez:1.3,rex:0,swing:.32},hold:{lz:-.5,lx:-.2,lez:.08,lex:-1.25},holdLow:{lz:-.5,lx:-.08,lez:.08,lex:-.9},cheer:{lz:-2,lx:0,lez:-.4,lex:0,rz:2,rx:0,rez:.4,rex:0,swing:.14},hips:{lz:-.95,lx:.12,lez:1.75,lex:.25,rz:.95,rx:.12,rez:-1.75,rex:.25},worried:{lz:-.25,lx:-.6,lez:.5,lex:-.7,rz:.25,rx:-.6,rez:-.5,rex:-.7},low:{lz:-.36,lx:.06,lez:.14,lex:0,rz:.36,rx:.06,rez:-.14,rex:0},critical:{lz:-.38,lx:0,lez:.16,lex:-.05,rz:.6,rx:.12,rez:-.25,rex:0},dead:{lz:-.4,lx:.12,lez:.12,lex:0,rz:.46,rx:.15,rez:-.06,rex:0}};function R0(n){let e=Vt(),t=J.life,i=!!J.wear.hand&&e!=="baby"&&t!=="dead",s=a=>({...Kr[a]}),r={...s("down"),lean:0,headZ:0,headX:0},o=t==="dead"||t==="critical"||t==="glitch"||t==="low";if(t==="dead")r={...s("dead"),lean:-.24,headZ:-.1,headX:.34};else if(t==="critical")r={...s("critical"),lean:-.085,headZ:-.06+Math.sin(n*9)*.01,headX:.12};else if(t==="glitch")r={...s("down"),lean:0,headZ:0,headX:.05},Math.random()<.04&&(T.glitchJit=fe(-.06,.06)),r.headZ+=T.glitchJit;else if(t==="low")r={...s("low"),lean:0,headZ:.05*Math.sin(n*.8),headX:.16};else if(J.mood==="cheer"){let a=Math.sin(n*9)*Kr.cheer.swing;r={...s("cheer"),lean:0,headZ:Math.sin(n*4.5)*.05,headX:-.06},r.lz-=a,r.lez+=a,r.rz+=a,r.rez-=a}else if(J.mood==="worried")r={...s("worried"),lean:0,headZ:Math.sin(n*13)*.012,headX:.06};else if(J.mood==="angry")r={...s("hips"),lean:0,headZ:Math.sin(n*1.6)*.025,headX:.09};else if(e==="teen"||e==="grown"){let a=Kr.wave;r.rz=a.rz,r.rx=a.rx,r.rez=a.rez+Math.sin(n*7.5)*a.swing,r.rex=a.rex}if(i&&Object.assign(r,t==="low"||t==="critical"?Kr.holdLow:Kr.hold),T.wave>0&&!o){let a=Kr.wave;r.rz=a.rz,r.rx=a.rx,r.rez=a.rez+Math.sin(n*15)*(a.swing+.06),r.rex=a.rex}return!o&&(e!=="baby"||O0.has(A.name))&&Sb(r,n),r}function C0(n){let e=J.life,t=lo(),i=J.face,s=1;if(T.crt>0&&T.crtOn)return{expr:"critical",col:"#f87171",glow:1,crt:T.crt,t:n};if(T.boot>0)return{expr:"boot",col:t,glow:1,progress:1-T.boot/1.9,t:n};if(T.charge>0)return{expr:"charge",col:"#34d399",glow:1.2,progress:1-T.charge/1.5,t:n};if(e==="dead")return{expr:"off",col:"#334155",glow:0,t:n};if(Ln&&(e==="ok"||e==="low")){let o=Ln.to>Ln.from,a=Ln.t;return{expr:Ui?o?"surprised":"content":a<1.2?o?"big":"focus":a<3.6?o?"surprised":"cheer":o?"shy":"content",col:t,glow:1.1,blink:0,lx:0,ly:o&&a<1.2&&!Ui?.3:0,t:n}}if(T.dizzy>0)return{expr:"dizzy",col:t,glow:1,t:n};if(e==="critical")return{expr:"critical",col:"#f87171",glow:T.flicker,t:n};if(e==="glitch")return{expr:"glitch",col:"#fbbf24",glow:1,t:Math.floor(n*14)};if(T.squint>0)return{expr:"squint",col:t,glow:1.15,t:n,lx:T.look.x,ly:T.look.y};if(T.surprise>0)return{expr:"surprised",col:t,glow:1.1,t:n,lx:T.look.x,ly:T.look.y};if(A.face&&e==="ok")return{expr:A.face,col:t,glow:1.1,blink:A.face==="sip"||A.face==="content"||A.face==="yawn"?0:T.blink,lx:T.look.x,ly:T.look.y,t:n};if(e==="low")return{expr:"sleepy",col:Ec(t,"#0b1220",.45),glow:.5,lx:T.look.x*.4,ly:T.look.y*.4,t:n};J.mood==="worried"?(i="worried",t="#fbbf24"):J.mood==="angry"?(i="angry",t="#fb923c"):J.mood==="cheer"?i="cheer":T.idleFace&&T.idleFaceT>0&&(i=T.idleFace);let r=i==="heart"||i==="star"||i==="sparkle"||i==="matrix"?Math.floor(n*20)/20:n;return{expr:i,col:t,glow:s,blink:T.blink,lx:T.look.x,ly:T.look.y,t:r}}function Ec(n,e,t){return"#"+new ge(n).lerp(new ge(e),t).getHexString()}function Mu(){let n=J.life;return n==="dead"?"#000000":n==="critical"?"#f87171":n==="glitch"||J.mood==="worried"&&n!=="low"?"#fbbf24":J.mood==="angry"&&n==="ok"?"#fb923c":n==="ok"&&bt.party>.3?Ec(lo(),"#"+new ge().setHSL(T.t*.35%1,.9,.6).getHexString(),Math.min(1,bt.party)):lo()}function gn(n,e){let t=new x;ut.getWorldPosition(t);for(let i=0;i<e;i++)wt(n,t.clone().add(new x(fe(-.7,.7),fe(-.6,.6),fe(.2,.6))),{v:new x(fe(-.6,.6),fe(.2,1.2),fe(0,.5)),size:fe(.08,.2),life:fe(.7,1.3),add:!0,color:n==="star"?16708551:16777215})}function Pu(n,e){let t=J.stage,i=J.life,s=Zl.includes(n.stage)?n.stage:t,r=Nx.includes(n.life)?n.life:i,o=["happy","worried","cheer","angry"].includes(n.mood)?n.mood:J.mood;if(J.stage=s,J.life=r,J.mood=r==="dead"?"happy":o,T.crt=0,T.crtOn=!1,e){r==="dead"&&(T.plant=1,T.deadAt=-10),or();return}i==="dead"&&r!=="dead"?(T.plant=Math.min(T.plant,.4),T.boot=1.9,ye.boot(),T.scaleV+=1.4,setTimeout(()=>gn("star",14),1900)):r==="dead"&&i!=="dead"?(T.crtOn=!0,T.crt=1e-4,T.deadAt=T.t,ye.off(),setTimeout(()=>ye.sad(),900)):r==="ok"&&i!=="ok"?(T.charge=1.5,ye.charge(),setTimeout(()=>{ye.up(),gn("star",16),ic(4)},1500)):r!==i&&(r==="low"?ye.snore():r==="glitch"?ye.zap():r==="critical"&&(ye.zap(),setTimeout(()=>ye.zap(),180))),Zl.indexOf(s)>Zl.indexOf(t)&&(T.scaleV+=1.6,gn("star",18),ye.up(),setTimeout(()=>ic(3),300)),o==="cheer"&&r!=="dead"&&(ye.up(),gn("star",10)),or()}function ic(n){let e=new x;Xu.getWorldPosition(e),Vt()==="baby"&&ut.getWorldPosition(e),Mc(e,n)}function P0(n){let e=new x;ut.getWorldPosition(e);let t=tt(256,128,(i,s,r)=>{i.font=`800 ${r*.56}px -apple-system, 'Helvetica Neue', Arial, sans-serif`,i.textAlign="center",i.textBaseline="middle",i.lineWidth=10,i.strokeStyle="rgba(4,20,14,0.85)",i.strokeText(n,s/2,r/2),i.fillStyle="#fbbf24",i.fillText(n,s/2,r/2)});go._plus=t,wt("_plus",e.add(new x(0,.7,.4)),{v:new x(0,.6,0),size:.34,aspect:2,life:1.6})}var A={name:null,t:0,dur:0,rightUpright:0,fired:{},lastBeat:-1},ft=n=>(n=Lt(n,0,1),n*n*(3-2*n));var _t=(n,e=.18,t=.2)=>n<e?ft(n/e):n>1-t?ft((1-n)/t):1;function Eu(n,e,t=.36,i=.14){if(n<0)return{k:0,rising:!1,top:!1,n:-1};let s=Math.floor(n/e),r=n/e%1;return{k:r<t?ft(r/t):r<t+i?1:1-ft((r-t-i)/(1-t-i)),rising:r<t,top:r>=t&&r<t+i,n:s}}function ta(n,e,t,i){let s=Lt((e-t)/(i-t),0,1),r=ft(s/.12),o=Math.sin(s*Math.PI*9)*Math.max(0,1-s*1.6)*r;A.headY=o*.42,n.headZ+=o*.08,n.headX+=.06*r-.12*ft((s-.6)/.3),A.effort=0,A.strain=0,A.face=s<.55?"strain":"phew",A.once("fling",s>.06)&&(Zi(4,1.5),ye.whoosh()),A.once("fling2",s>.22)&&Zi(3,1.2),A.once("ahh",s>.6)&&(ye.ahh(),ut.getWorldPosition(Ve),wt("glow",Ve.clone().add(new x(0,-.2,.62)),{v:new x(0,.25,.25),size:.18,grow:1.8,life:1.1,color:14870768}))}var Bp=()=>-.8-.45*bt.round-(J.wear.bag==="bumbag"?.35:0)-(J.wear.top&&ir[J.wear.top]&&ir[J.wear.top].puffy?.15:0),Hp=n=>{if(!J._held)return n;let e={...n};return["lz","lx","lez","lex"].forEach(t=>delete e[t]),e},We=(n,e,t)=>{for(let i in e)typeof e[i]=="number"&&typeof n[i]=="number"&&(n[i]=Xt(n[i],e[i],t))};var ns={sip:{dur:3.2,pose:(n,e)=>{let t=_t(n,.22,.22);We(e,{lz:-.14,lx:-1.55,lez:.44,lex:-.5,headX:.18,headZ:.08,lean:.03},t),A.headY=-.42*t,A.item={rz:-.2*t,rx:.12*t},A.face=n>.24&&n<.78?"sip":n>=.78?"content":null,n>.3&&n<.74&&A.beat(.13)&&Rb()},end:()=>{gn("star",5),ye.ahh()}},flip:{dur:1.7,pose:(n,e)=>{let t=n<.16?ft(n/.16):n<.24?1-ft((n-.16)/.08):0;We(e,{lex:-1.25+.35*t,lx:-.2+.15*t},1);let i=Lt((n-.22)/.6,0,1);A.item={x:-.35*Math.sin(i*Math.PI),y:Math.sin(i*Math.PI)*.72,rx:i*Math.PI*8},T.lookTarget.set(-.4,.2+Math.sin(i*Math.PI)*.8),T.lastPointer=T.t,A.face=i>0&&i<1?"surprised":n>=.82?"squint":null,A.once("toss",n>.22)&&ye.coin(),A.once("catch",n>.82)&&(ye.coin(),T.bounceV+=.6)}},tug:{dur:1.9,pose:(n,e)=>{let t=Math.sin(n*Math.PI*3)*_t(n,.1,.25);We(e,{lex:-1.25+.4*t,lx:-.2+.2*t},1),T.lookTarget.set(-.6,.9),T.lastPointer=T.t,A.face="sunny"}},wrist:{dur:2.6,pose:(n,e)=>{let t=_t(n,.22,.22);if(We(e,{rz:.32,rx:-1.25,rez:-.9,rex:-.55,headX:.22,headZ:-.05},t),A.headY=.36*t,t>.5&&(T.lookTarget.set(.75,-.7),T.lastPointer=T.t),A.face=n>.25&&n<.8?J.wear.watch==="fitband"?"calm":"big":null,A.once("read",n>.35))if(J.wear.watch==="fitband"){let i=new x;St.wrist.getWorldPosition(i),wt("heart",i.add(new x(0,.1,.1)),{v:new x(0,.5,0),size:.12,life:1.2}),P0(`${68+Math.floor(Math.random()*14)} bpm`),ye.beat()}else T.flash=.6,ye.bleep()}},stretch:{dur:2.8,pose:(n,e)=>{let t=_t(n,.3,.3),i=!!J._held;We(e,i?{rz:2.2,rx:0,rez:.25,rex:0,headX:-.18,lean:0}:{lz:-2.2,lx:0,lez:-.25,lex:0,rz:2.2,rx:0,rez:.25,rex:0,headX:-.18},t),A.face=n>.2&&n<.75?"yawn":null,A.once("yawn",n>.2)&&ye.yawn()}},dance:{dur:4.4,pose:(n,e,t)=>{let i=_t(n,.1,.12),s=Math.sin(t*9),r=!J._held;We(e,{rz:1.6+s*.5,rx:0,rez:.7-s*.5,rex:0,headZ:s*.12,lean:s*.05},i),r&&We(e,{lz:-1.6+s*.5,lx:0,lez:-.7-s*.5,lex:0},i),A.bob=Math.abs(s)*.06*i,A.sway=Math.sin(t*4.5)*.35*i,A.face="sunny",A.beat(.42)&&(ut.getWorldPosition(Ve),wt("note",Ve.clone().add(new x(fe(-.6,.6),.4,.3)),{v:new x(fe(-.2,.2),.6,0),size:.16,life:1.4,wob:.6,color:11006928}),ye.note())}},admire:{dur:2.2,pose:(n,e)=>{let t=_t(n,.35,.2);J._held||We(e,{lz:-.95,lx:0,lez:1.25,lex:.15},t),We(e,{rz:.95,rx:0,rez:-1.25,rex:.15,headX:-.08},t),A.face="squint"}},pet:{dur:1.4,pose:(n,e,t)=>{let i=_t(n,.15,.3),s=J._held?-1:1;We(e,{headZ:s*(.14+Math.sin(t*11)*.04),headX:.12},i),A.face="content",A.beat(.32)&&(ut.getWorldPosition(Ve),wt("heart",Ve.clone().add(new x(fe(-.4,.4),.55,.3)),{v:new x(0,.6,.1),size:.12,life:1.1,wob:.4}))}},scroll:{dur:3.4,pose:(n,e)=>{let t=_t(n,.2,.2);We(e,{lz:-.12,lx:-1.15,lez:.6,lex:-.85,headX:.3,headZ:.04},t),A.headY=-.3*t,A.item={ry:Math.PI*t,rx:-.35*t,rz:.25*t},T.lookTarget.set(-.4,-.7),T.lastPointer=T.t,A.face=n>.2&&n<.62?"big":n>=.62&&n<.85?"squint":null;let i=It.get("phone");i&&i.userData.drawScreen&&A.beat(.08)&&i.userData.drawScreen(A.t*40),A.once("giggle",n>.62)&&ye.giggle()}},selfie:{dur:4.6,pose:(n,e,t)=>{let i=_t(n,.14,.16),s=ft((n-.6)/.12);We(e,{lz:-.6,lx:-2.39,lez:.08,lex:-.08,headX:-.1,headZ:-.1,rz:1.2,rx:-.3,rez:1.6,rex:-.25},i*(1-s)),We(e,{lz:-.3,lx:-1.3,lez:.35,lex:-.5,headX:.04,headZ:-.08},i*s),A.headY=-.32*i*(1-s),A.item={rx:-.3*i*(1-s),ry:(-2*(1-s)+Math.PI*s)*i},A.rightUpright=i*(1-s),Sn(St,n>.1&&n<.6?"peace":"open");let r=It.get("phone");r&&r.userData.selfie&&A.beat(.06)&&r.userData.selfie(n<.5?"view":n<.56?"flash":"photo",t),A.face=n<.16?null:n<.48?"big":n<.6?"wink":n<.9?"heart":null,A.once("shutter",n>.5)&&wb(),A.once("photo",n>.535)&&Ab(),A.once("giggle",n>.72)&&ye.giggle()},end:()=>{let n=It.get("phone");n&&(n.userData.took=!1,n.userData.drawScreen&&n.userData.drawScreen(0))}},munch:{dur:4.4,pose:(n,e)=>{let t=_t(n,.14,.18),i=n<.64,s=ft((n-.66)/.1)*t;We(e,{rz:.2,rx:-1.72,rez:-.5,rex:-.62,headX:.24,headZ:-.08},t*(i?1:0)),We(e,{rz:.42,rx:Bp(),rez:-.7,rex:-.35,headX:.04},s),i&&(e.rex+=Math.sin(A.t*20)*.04*t),A.rightUpright=i?t:0,A.once("grab",n>.05)&&(Sn(St,"pinch",.09,{dy:.035}),Js.scale.setScalar(1),Js.visible=!0);let r=Math.floor(A.t/.42);if(n>.24&&i&&A.once("bite"+r,!0)){ye.chomp(),Js.scale.multiplyScalar(.85),Js.getWorldPosition(Ve);for(let o=0;o<3;o++)wt("glow",Ve.clone(),{v:new x(fe(-.3,.3),fe(0,.3),fe(.1,.4)),g:1.6,size:.025,life:.7,color:16096779})}A.once("gone",n>.64)&&(Js.visible=!1,Sn(St,"open")),A.once("burp",n>.84)&&(ye.burp(),T.puff=1,ut.getWorldPosition(Ve),wt("glow",Ve.clone().add(new x(0,-.1,.6)),{v:new x(0,.3,.2),size:.16,grow:1.6,life:1,color:14870768})),A.face=n<.2?"big":i?"kawaii":"stuffed"},cleanup:()=>{Js.visible&&(Js.visible=!1,Sn(St,"open"))}},flex:{dur:2.4,pose:(n,e)=>{let t=_t(n,.2,.25);We(e,Hp({lz:-1.3,lx:-.25,lez:-1.75,lex:-.2,rz:1.3,rx:-.25,rez:1.75,rex:-.2,headX:-.06}),t),A.rightUpright=t,A.face=n>.18&&n<.86?"smirk":null,A.once("pow",n>.32)&&(ye.up(),gn("star",8),T.bounceV+=.6)}},gym:{dur:9.4,pose:(n,e)=>{let t=_t(n,.07,.1),i=A.t-.75,s=n>.075&&n<.7?1:0;A.once("kit",n>.05)&&jr(!0,"gym");let r=1.2,o=Eu(i,r),a=Eu(i-r/2,r),l=ft((n-.38)/.24),c=o.k*s,h=a.k*s,f=ft((n-.7)/.04)*(1-ft((n-.86)/.05)),u=ft((n-.87)/.05)*t,d=1-Math.max(f,u),g=1.62-.16*bt.buff;We(e,{lz:-.48,lx:-.12-.42*c,lez:.14,lex:-.2-g*c,rz:.48,rx:-.12-.42*h,rez:-.14,rex:-.2-g*h,headX:.02-.08*l*Math.max(c,h),headZ:(h-c)*.06},t*d),We(e,{lz:-.5,lx:.12,lez:.1,lex:0,rz:.5,rx:.12,rez:-.1,rex:0},f),We(e,{lz:-1.3,lx:-.25,lez:-1.75,lex:-.2,rz:1.3,rx:-.25,rez:1.75,rex:-.2,headX:-.06},u),A.rightUpright=0,A.freeHands=!0,A.bob=(-.015*(c+h)-.02*l*Math.max(c,h))*t,e.lean+=(h-c)*.04*l;let y=s&&(o.top&&o.n>=0||a.top&&a.n>=0);A.effort=s?.55+.45*l:0,A.strain=y?.4+.6*l:0,s&&i>0&&A.once("L"+o.n,o.top)&&(ye.lift(),o.n>1&&Zi(1+(l>.5?1:0))),s&&i>0&&A.once("R"+a.n,a.top)&&(ye.lift(),a.n>1&&l>.3&&Zi(1)),A.once("drop",n>.74)&&(ho.forEach(p=>{p.visible=!1}),ye.thud(),T.bounceV-=.4),n>=.74&&n<.86?ta(e,n,.74,.86):A.face=n<.075?"calm":s?y?"strain":l>.55?"puff":"focus":"smirk",A.once("pow",n>.9)&&(ye.up(),gn("star",10),T.bounceV+=.7)},cleanup:()=>Qr()},bench:{dur:9.6,pose:(n,e)=>{let t=_t(n,.1,.1);A.once("kit",n>.01)&&jr(!0,"bench"),A.benchPress=n>.14&&n<.79;let i=ft((n-.06)/.08)*(1-ft((n-.8)/.08));Object.assign(A,{freeHands:!0,tilt:-.95*i,legTilt:(-.5+.95*i)*t,floorY:ra,headFree:!0,liftK:t,facing:-.5*t});let s=A.t-1.5,r=Eu(s,1.45,.34,.16),o=n>.15&&n<.76?1:0,a=o?r.k:0,l=ft((n-.42)/.24),c={lz:-1.05,lx:-.62,lez:0,lex:-.98,rz:1.05,rx:-.62,rez:0,rex:-.98},h={lz:-.3,lx:-1.32,lez:0,lex:-.02,rz:.3,rx:-1.32,rez:0,rex:-.02};A.press=a;let f={};for(let d in c)f[d]=Xt(c[d],h[d],a);We(e,{...f,headX:.3,headZ:0,lean:0},i),A.headY=0;let u=o&&r.top&&r.n>=0;A.effort=o?.6+.4*l:0,A.strain=u?.5+.5*l:o&&r.rising?.25:0,A.legKick=o?Math.sin(A.t*9)*.06*l:0,n>=.8&&n<.92?ta(e,n,.8,.92):A.face=n<.12?null:n<.8?u||r.rising&&a>.45?"strain":l>.5?"puff":"focus":"smirk",o&&s>0&&A.once("rep"+r.n,r.top)&&(ye.lift(),r.n>=1&&Zi(1+(l>.5?1:0))),A.once("pow",n>.93)&&(ye.up(),gn("star",8),T.bounceV+=.5)},cleanup:()=>Qr()},pilates:{dur:11.5,pose:(n,e,t)=>{let i=_t(n,.08,.1);A.once("kit",n>.01)&&jr(!0,"pilates");let s=0,r=0,o=-.75;if(n<.52){let a=Math.max(0,A.t-.8)*1.45,l=(1-Math.cos(a))/2,c=Math.sin(a)<0;s=Xt(.3,-1.3,l)*ft(n/.08),We(e,{lz:-.3,lx:-1.35,lez:.1,lex:-.1,rz:.3,rx:-1.35,rez:-.1,rex:-.1,headX:.22+.12*(1-l)},i),A.face=l>.6?"focus":c&&l<.5?"strain":"focus",A.strain=c&&l<.45?.6:0,A.effort=.6,A.headY=.35*ft(-s)}else if(n<.84){s=-1.15,r=-.7;let a=Math.sin(t*16)*.16;We(e,{lz:-.22,lx:.22+a,lez:.05,lex:0,rz:.22,rx:.22+a,rez:-.05,rex:0,headX:.36},i),A.face=Math.floor(A.t/1.1)%2?"puff":"strain",A.strain=.55,A.effort=1,A.headY=.4,A.beat(.9)&&Zi(1)}else We(e,{lz:-1.15,rz:1.15,lez:.3,rez:-.3,headX:-.05},i),A.effort=0,A.strain=0,A.headY=0,n<.93?ta(e,n,.84,.93):A.face="content";Object.assign(A,{freeHands:!0,tilt:s*i,legTilt:(-Math.PI/2-s+r)*i,floorY:.025,headFree:!1,liftK:i,facing:o*i}),A.once("breathe",n>.6)&&ye.puff()},cleanup:()=>Qr()},treadmill:{dur:8.6,pose:(n,e,t)=>{let i=_t(n,.1,.12),s=bt.round;A.once("kit",n>.02)&&jr(!0,"treadmill");let r=Lt(t-(A.lastT??t),0,.1);A.lastT=t;let o=i*(n<.76?1:1-.75*ft((n-.76)/.08));A.step=(A.step||0)+12*(1-.3*s)*r*o;let a=Math.sin(A.step),l=ft((n-.35)/.3);Object.assign(A,{freeHands:!0,facing:1*i,stepAmp:.6*o,tilt:.12*o}),A.runPace=o,A.bob=0,We(e,{lz:-.4,lx:a*.75*o,lez:.15,lex:-1.3,rz:.4,rx:-a*.75*o,rez:-.15,rex:-1.3,headX:.06+.08*l,headZ:a*.04*o},i),Ii.userData.speed=1.6*o,A.effort=n<.8?.5+.5*l:0,A.strain=0,n>=.82&&n<.94?ta(e,n,.82,.94):A.face=n<.12?null:n<.35?"focus":n<.82?Math.floor(A.t/1.6)%3===2?"puff":"pant":"content";let c=Math.floor(A.step/Math.PI);n>.08&&n<.92&&A.once("s"+c,!0)&&(ye.step(),c%5===4&&n<.8&&Zi(1+(l>.5?1:0)))},cleanup:()=>{Ii.userData.speed=1.6,Qr()}},jacks:{dur:6.4,pose:(n,e)=>{let t=_t(n,.08,.12),i=D0(A.t),s=i.active;A.once("kit",n>.01)&&jr(!0,"jacks"),A.freeHands=!0;let r=i.spread;We(e,{lz:-.38-1.45*r,lez:.12,lx:0,lex:0,rz:.38+1.45*r,rez:-.12,rx:0,rex:0,headX:-.04*r},t),A.legSpread=r,A.jumpHeight=i.height;let o=ft((n-.3)/.3);i.landing>0&&A.once("land"+i.landing,!0)&&(ye.step(),i.landing%3===0&&Zi(1+(o>.6?1:0),1.1)),A.effort=s?.5+.5*o:0,n>=.8&&n<.93?ta(e,n,.8,.93):A.face=n<.3?"kawaii":n<.55?"focus":n<.8?"pant":"content"},cleanup:()=>Qr()},belly:{dur:2.6,pose:(n,e,t)=>{let i=_t(n,.2,.25),s=!!J._held,r=Bp();We(e,{rz:.42,rx:r,rez:-.7+Math.sin(t*9)*.1,rex:-.35,headX:.12},i),s||We(e,{lz:-.42,lx:r,lez:.7-Math.sin(t*9)*.1,lex:-.35},i),A.face=n>.15&&n<.85?"stuffed":null,A.once("burp",n>.6)&&Math.random()<.6&&ye.burp()}},stomp:{dur:1.8,pose:(n,e,t)=>{let i=_t(n,.1,.25);We(e,Hp({lz:-.66,lx:.08,lez:.32,lex:-.12,rz:.66,rx:.08,rez:-.32,rex:-.12,headX:.12,headZ:Math.sin(t*14)*.05}),i),A.face="angry",A.once("hop",n>.12)&&(T.bounceV+=1.2),A.once("thud",n>.42)&&(ye.thud(),ye.grr(),ut.getWorldPosition(Ve),[-1,1].forEach(s=>{for(let r=0;r<3;r++)wt("glow",Ve.clone().add(new x(s*.62,.3,0)),{v:new x(s*fe(.2,.5),fe(.4,.8),0),size:.13,grow:1.5,life:1,color:14870768})}))}},buzz:{dur:1.8,pose:(n,e,t)=>{let i=_t(n,.1,.2);We(e,{headZ:Math.sin(t*38)*.06,headX:-.04},i),vt.position.x+=Math.sin(t*70)*.012*i,T.lookTarget.set(Math.sin(t*9)*.8,.1),T.lastPointer=T.t,A.face="buzzed",A.once("zip",n>.1)&&Ke(880,.25,{type:"square",vol:.025,slide:1.6})}},swat:{dur:1.6,pose:(n,e)=>{let t=_t(n,.15,.3),i=Math.sin(Lt(n/.5,0,1)*Math.PI);if(We(e,{rz:1.5+i*.4,rx:-.3,rez:.5+i*.8,rex:0,headZ:-.06},t),A.face=n<.4?"worried":"squint",A.once("hit",n>.3)){let s=L0.find(r=>r.s.visible);s&&(s.pop=1.4,ye.ding(),wt("spark",s.s.position.clone(),{size:.12,life:.4,add:!0}))}}},lick:{dur:3,pose:(n,e,t)=>{let i=_t(n,.22,.22);We(e,{lz:-.14,lx:-1.56,lez:.44,lex:-.52,headX:.16,headZ:.06},i),A.headY=-.4*i,A.item={rz:-.3*i},A.face=n>.24&&n<.8?"tongue":n>=.8?"content":null;let s=It.get("icecream");s&&s.userData.scoops.forEach((r,o)=>{r.scale.x=r.scale.z=1+Math.max(0,Math.sin(t*9+o))*.06*i}),n>.3&&n<.76&&A.beat(.35)&&ye.slurp()}},shake:{dur:2,pose:(n,e,t)=>{let i=_t(n,.15,.25),s=Math.sin(t*28)*i;if(We(e,{lez:.08+.25*s,lex:-1.1+.12*s,lx:-.35,headZ:-.12*i},1),A.item={rz:.3*s},T.lookTarget.set(-.5,-.3),T.lastPointer=T.t,A.face=n>.15&&n<.7?"big":n>=.7?"money":null,n>.15&&n<.7&&A.beat(.11)&&ye.coin(),A.once("pop",n>.72)){let r=It.get("piggy");r&&(r.getWorldPosition(Ve),Mc(Ve.clone().add(new x(0,.1,0)),1,.5))}}},read:{dur:3.4,pose:(n,e)=>{let t=_t(n,.2,.2);We(e,{lz:-.2,lx:-1.2,lez:.5,lex:-.7,headX:.25},t),A.headY=-.25*t,A.item={rx:-.25*t};let i=It.get("receipt");i&&(i.userData.strip.scale.y=1+.6*ft((n-.1)/.4)*t),T.lookTarget.set(-.35+Math.sin(n*30)*.12,-.7+n*.3),T.lastPointer=T.t,A.face=n>.2&&n<.55?"big":n>=.55&&n<.72?"surprised":n>=.72?"content":null}},sit:{dur:7,pose:(n,e,t)=>{let i=_t(n,.14,.14);A.bob=-.17*i,A.legX=-1.35*i,We(e,{lez:.3,lex:-.2,rez:-.3,rex:-.2},J._held?0:i),We(e,{lz:J._held?e.lz:-.62,rz:.62,lean:Math.sin(t*.9)*.03,headX:.04+Math.sin(t*.5)*.04},i),A.face=n>.2&&n<.85?"calm":null,A.once("plop",n>.13)&&(ye.step(),T.bounceV+=.3)}},nod:{dur:3.4,pose:(n,e)=>{let t=ft(n/.7)*(n<.72?1:0),i=n>=.72?_t((n-.72)/.28,.1,.5):0,s=!!J._held;We(e,{headX:(s?.34:.45)*t-.12*i,headZ:.12*t,lean:.04*t},1),s&&We(e,{lz:-.66,lx:.08,lez:.1,lex:-.55},t),A.face=n<.72?"sleepy":"surprised",A.once("jolt",n>.72)&&(T.bounceV+=1,ye.bleep()),n<.7&&A.beat(1.1)&&(ut.getWorldPosition(Ve),wt("z",Ve.clone().add(new x(.55,.45,.1)),{v:new x(.12,.35,0),size:.16,life:1.8,grow:.4,wob:.3}))}},hello:{dur:1.8,pose:(n,e,t)=>{let i=_t(n,.15,.25);We(e,{rz:1.4,rx:0,rez:1.25+Math.sin(t*16)*.35,rex:0,headZ:-.08},i),A.face="sunny",A.once("hop",n>.1)&&(T.bounceV+=1.3,ye.boop())}},walk:{dur:6,pose:(n,e,t)=>{let i=bt.round,s=bt.jitter,r=bt.buff,o=_t(n,.1,.14),a=i>.45&&n>.42&&n<.6,l=i>.45?(n<.42?n:n<.6?.42:n-.18)/.82:n,c=Math.sin(l*Math.PI*2)*.5*(1-.3*i),h=Math.cos(l*Math.PI*2),f=10*(1-.42*i)*(1+.55*s);A.walkX=c*o,A.facing=a?0:Math.atan2(h,.35)*.9*o*(h===0?0:1);let u=Lt(t-(A.lastT??t),0,.1);A.lastT=t,a||(A.step=(A.step||0)+f*u);let d=A.step,g=a?0:(.42*(1-.38*i)+.08*r)*o;A.stepAmp=g;let y=Math.sin(d);e.lean+=y*(.035+.13*i)*o*(a?0:1),A.bob=-Math.abs(y)*(.012+.04*i)*o*(a?0:1)+(s>.3?Math.abs(Math.sin(d*2))*.02*s*o:0);let p=.32*i;We(e,{lz:-.38-p+y*.25*(1-.5*i),rz:.38+p+y*.25*(1-.5*i)},J._held?0:o),J._held||We(e,{lx:y*(.45+.2*r)*(1-.4*i)},o),We(e,{rx:-y*(.45+.2*r)*(1-.4*i),headX:-.07*r+.08*i},o),a?(We(e,{headX:.18,rz:.42,rx:-.75,rez:-.7,rex:-.35},o),A.face="pant",A.once("puff",!0)&&(ye.puff(),Zi())):A.face=s>.5?"buzzed":r>.5?"smirk":null;let m=Math.floor(d/Math.PI);!a&&A.once("step"+m,!0)&&(i>.35?ye.thudStep():ye.step(),i>.5&&(T.bounceV-=.15))}}};J.body={round:0,jitter:0,bags:0,pings:0,party:0,buff:0};var bt={round:0,jitter:0,party:0,buff:0},Ln=null;function tb(n){if((Ln==null?void 0:Ln.id)===n.id)return;ar(!0),po("all");let e=Lt(Number(n.from)||0,0,1),t=Lt(Number(n.to)||0,0,1);bt.round=e,J.body.round=t,Ln={id:n.id,from:e,to:t,t:0},T.nextIdle=8}function nb(n){if(!Ln)return!1;let e=Ln;e.t+=n;let t=Lt((e.t-1.2)/2.4,0,1);return bt.round=Ui?e.t<1.2?e.from:e.to:Xt(e.from,e.to,t*t*(3-2*t)),e.t>=4.2&&(bt.round=e.to,Ln=null,On("sizeComplete",{id:e.id})),!0}function Iu(n,e){if(!n||typeof n!="object")return;let t=(i,s=1)=>typeof i=="number"&&Number.isFinite(i)?Lt(i,0,s):0;J.body={round:t(n.round),jitter:t(n.jitter),bags:Math.round(t(n.bags,3)),pings:Math.round(t(n.pings,5)),party:t(n.party),buff:t(n.buff)},e&&Object.assign(bt,{round:J.body.round,jitter:J.body.jitter,party:J.body.party,buff:J.body.buff})}var ib=se(Mt),sb=[[.62,.58,-.45],[-.6,.66,.4],[.94,-.14,-.9]],rb=sb.map(([n,e,t],i)=>{let s=se(ib,n,0,e);s.rotation.y=t;let r=["#f472b6","#fbbf24","#60a5fa"][i],o=ee(r,{roughness:.85,clearcoat:0}),a=O(new He(.22,.26,.11,2,.012),o,s,"item");a.position.y=.13;let l=O(new He(.225,.03,.115,2,.008),ee(Ec(r,"#000000",.18),{roughness:.8}),s,"item");return l.position.y=.25,O(new Kt(.055,.008,6,20,Math.PI),ee("#f8fafc",{roughness:.9}),s,"item").position.set(0,.26,0),Ki(s,.1,{bg:"#ffffff",fg:r,dot:"#22c55e",size:.78}).position.set(0,.13,.0565),s.scale.setScalar(.001),s.visible=!1,s}),ob=tt(128,128,(n,e)=>{n.fillStyle="#ef4444",n.beginPath(),n.arc(e/2,e/2,e*.42,0,7),n.fill(),n.fillStyle="#ffffff",n.beginPath(),n.moveTo(e*.32,e*.62),n.quadraticCurveTo(e*.32,e*.3,e/2,e*.3),n.quadraticCurveTo(e*.68,e*.3,e*.68,e*.62),n.lineTo(e*.74,e*.68),n.lineTo(e*.26,e*.68),n.closePath(),n.fill(),n.beginPath(),n.arc(e/2,e*.74,e*.06,0,7),n.fill()}),Ju=se(dt,0,.36,rr($t,cn,0,.36-Jn)-.004);Ju.visible=!1;var I0=O(new je(.024,16,12),De.shade,Ju,"body");I0.scale.set(1,1.3,.35);var L0=Array.from({length:5},(n,e)=>{let t=new Bs(new ks({map:ob,transparent:!0,depthWrite:!1}));return t.userData.noHit=!0,t.scale.setScalar(.001),t.visible=!1,Mt.add(t),{s:t,pop:0,k:0,ph:e*1.7}});function ab(){let n=se(null),e=ee("#334155",{roughness:.35,metalness:.6});return O(new ke(.018,.018,.29,12),De.silver,n,"item"),[-1,1].forEach(t=>{let i=O(new ke(.056,.056,.04,24),e,n,"item");i.position.y=t*.132}),n.visible=!1,n}var ho=[sn,St].map(n=>{let e=ab();return e.rotation.x=Math.PI/2,n.holdFix.add(e),e}),jl=(()=>{let n=se(null);return n.visible=!1,n})();p0.add(jl);var Vp="";function Gp(n){let e=Zu(Vt());if(n&&Vp!==e.key){jl.clear();let t=xs(e,{yb:()=>e.screenTop+.02,yt:()=>e.screenTop+.1,off:.03,m:4}),i=O(t.geo,ee("#ef4444",{roughness:.9,clearcoat:0,side:gt}),jl,"item");i.position.y=-e.half[1],Vp=e.key}jl.visible=n}var Js=(()=>{let n=se(null),e=ee("#f59e0b",{roughness:.55}),t=O(new ke(.068,.062,.03,24),e,n,"item");t.position.y=-.04;let i=O(new ke(.072,.072,.026,24),ee("#78350f",{roughness:.8}),n,"item");i.position.y=-.013;let s=O(new ei(.11,.006,.11),ee("#facc15",{roughness:.5}),n,"item");s.position.y=.003,s.rotation.y=.4;let r=O(new ke(.076,.07,.008,18),ee("#22c55e",{roughness:.6}),n,"item");r.position.y=.011;let o=b0(.07,.05,.07,e,n);o.position.y=.015;for(let a=0;a<7;a++){let l=a/7*Math.PI*2,c=O(new je(.005,6,4),ee("#fef3c7"),n,"item");c.position.set(Math.cos(l)*.035,.055,Math.sin(l)*.035),c.scale.set(1.6,.6,1)}return n.visible=!1,St.holdFix.add(n),n})();function D0(n){let s=Lt(n-.48,0,4.4),r=Math.min(9,Math.floor(s/.44)),o=(s-r*.44)/.44,a=Lt((o-.2)/.8,0,1),c=r%2===0?ft(a):1-ft(a);return{active:n>=.48&&n<.48+.44*10,spread:c,height:.24*4*a*(1-a),landing:Math.min(10,Math.floor(s/.44))}}var Xl=new x;function da(n,e=3){n.updateWorldMatrix(!0,!1);let t=n.geometry.attributes.position,i=9;for(let s=0;s<t.count;s+=e)Xl.fromBufferAttribute(t,s).applyMatrix4(n.matrixWorld),vt.worldToLocal(Xl),Xl.y<i&&(i=Xl.y);return i}function lb(n,e,t){let i=dt.scale.y,s=dt.scale.z,r=Math.cos(n),o=Math.sin(n),a=cn*Math.min(i,s),l=$t[1]*i,c=$t[2]*s,h=yi+(Jn*i-yi)*r-((l-a)*Math.abs(r)+(c-a)*Math.abs(o)+a),f=n+ri.rotation.x,u=Math.cos(f),d=Math.sin(f),g=ri.position.y-yi,p=yi+g*r+ut.position.y*u-((gi[1]-Yn)*Math.abs(u)+(gi[2]-Yn)*Math.abs(d)+Yn);return t?Math.max(e-h,.01-p):e-Math.min(h,p)}var lr=se(vt),ra=.17,U0=ee("#111827",{roughness:.7}),Lu=ee("#334155",{roughness:.4,metalness:.5}),Ku=(()=>{let n=se(lr);return O(new He(.5,.07,.56,3,.03),U0,n,"item").position.set(0,ra-.035,-.24),[[-.16,-.02],[.16,-.02],[-.16,-.46],[.16,-.46]].forEach(([s,r])=>{O(new ke(.02,.02,ra-.07,10),Lu,n,"item").position.set(s,(ra-.07)/2,r)}),O(new He(.46,.03,.06,2,.012),Lu,n,"item").position.set(0,.015,-.46),Ki(n,.06,{bg:"#22c55e",size:.8}).position.set(0,ra-.035,.041),n.visible=!1,n})(),sc=(()=>{let n=se(mn),e=O(new He(.5,.48,.07,3,.03),U0,n,"item");return e.position.z=-.035,O(new ke(.018,.018,.4,10),Lu,n,"item").position.set(0,-.06,-.09),n.visible=!1,n})(),mi=(()=>{let n=se(mn),e=ee("#1f2937",{roughness:.35,metalness:.6}),t=O(new ke(.016,.016,1,12),De.silver,n,"item");t.rotation.z=Math.PI/2;let i=[-1,1].map(s=>{let r=se(n);return[0,.05].forEach((o,a)=>{let l=O(new ke(a?.11:.15,a?.11:.15,.04,28),e,r,"item");l.rotation.z=Math.PI/2,l.position.x=s*o}),r});return n.userData.fit=s=>{n.userData.halfGrip=s,t.scale.y=s*2+.5,i[0].position.x=-s-.14,i[1].position.x=s+.14},n.visible=!1,n})(),$u=(()=>{let n=se(lr);O(new He(1,.025,2.1,2,.012),ee("#a78bfa",{roughness:.9,clearcoat:0}),n,"item").position.set(0,.0125,-.55);let t=Ki(n,.16,{fg:"#ffffff",dot:"#22c55e",size:.85});return t.rotation.x=-Math.PI/2,t.position.set(0,.026,.38),n.visible=!1,n})(),Ii=(()=>{let n=se(lr),e=ee("#334155",{roughness:.4,metalness:.4}),t=tt(64,256,(l,c,h)=>{l.fillStyle="#111827",l.fillRect(0,0,c,h),l.fillStyle="#1f2937";for(let f=0;f<h;f+=16)l.fillRect(0,f,c,6)},{repeat:[1,4]});O(new He(.86,.1,1.5,3,.04),e,n,"item").position.set(0,.05,.05);let s=O(new Mn(.7,1.4),new ni({map:t,roughness:.9}),n,"item");s.rotation.x=-Math.PI/2,s.position.set(0,.102,.05),[-1,1].forEach(l=>{tn([new x(l*.4,.1,.66),new x(l*.43,.75,.74),new x(l*.86,.78,.5),new x(l*.88,.78,.15)],.022,De.silver,n,!1,30)});let r=tt(256,128,(l,c,h)=>{l.fillStyle="#0b1220",l.fillRect(0,0,c,h),$i(l,46,h/2,64,{}),l.fillStyle="#34d399",l.font="700 40px -apple-system, Arial",l.fillText("2.4 km",92,64),l.fillStyle="#94a3b8",l.font="600 24px -apple-system, Arial",l.fillText("keep going!",92,98)}),o=O(new He(.5,.2,.08,3,.03),e,n,"item");o.position.set(0,.62,.8),o.rotation.x=.5;let a=new it(new Mn(.42,.16),new Zt({map:r}));return a.position.set(0,.62+.02,.8-.048),a.rotation.set(.5,Math.PI,0),a.userData.part="item",n.add(a),Yi(n,(l,c)=>{n.visible&&(t.offset.y-=(c||.016)*(n.userData.speed??1.6))}),n.userData.base=new x(1.22,1,1.12),n.scale.copy(n.userData.base),n.userData.beltY=.102,n.visible=!1,n})();Ku.name="bench";sc.name="backrest";mi.name="barbell";$u.name="mat";Ii.name="treadmill";ho.forEach((n,e)=>{n.name="dumbbell"+e});var uo={gym:[],bench:[Ku,sc,mi],pilates:[$u],treadmill:[Ii],jacks:[]},cb=23,ju=6,hb=22,oo=3.6,N0=null,Qu=()=>N0??new Date().getHours(),Wp=(n=Qu())=>n>=cb||n<ju,ub=(n=Qu())=>n>=hb||n<ju;function Xp(n,e=n.getHours()){let t=new Date(n.getFullYear(),n.getMonth(),n.getDate()-(e<ju?1:0));return`${t.getFullYear()}-${t.getMonth()+1}-${t.getDate()}`}var ts=null,z0=()=>ts!==null&&Xp(new Date(ts))===Xp(new Date,Qu());function fb(){ts=Date.now()}var O0=new Set(["sleep","wake","morning"]),fo=()=>O0.has(A.name),pa=()=>A.name==="sleep",sr=.3,qp=.16,ma=-.8,Sc=.3,Zn=(()=>{let n=se(lr),e=ee("#8b5e3c",{roughness:.55,clearcoat:.3}),t=ee("#6f4a2f",{roughness:.6,clearcoat:.2}),i=ee("#f1f5f9",{roughness:.85,clearcoat:0});O(new He(1.9,.16,2.7,3,.05),e,n,"bed").position.set(0,.11,-.2),O(new He(1.8,.13,2.6,4,.06),i,n,"bed").position.set(0,sr-.065,-.2),O(new He(1.95,1.25,.12,4,.06),e,n,"bed").position.set(0,.62,-1.56),O(new He(1.6,.8,.04,3,.03),t,n,"bed").position.set(0,.74,-1.49),O(new He(1.95,.42,.1,3,.04),e,n,"bed").position.set(0,.21,1.17);let c=tt(256,128,(y,p,m)=>{y.fillStyle="#f8fafc",y.fillRect(0,0,p,m),y.fillStyle="#dbeafe";for(let b=0;b<p;b+=28)y.fillRect(b,0,9,m)}),h=O(new He(1.35,qp,.72,4,.075),new Be({map:c,roughness:.9,sheen:.6,sheenColor:new ge("#ffffff")}),n,"bed");h.position.set(0,sr+qp/2-.02,-1.05);let f=tt(256,256,(y,p,m)=>{y.fillStyle="#4f62d6",y.fillRect(0,0,p,m),y.fillStyle="#ffd66b",[[40,50,9],[150,30,7],[210,120,10],[90,150,8],[30,220,7],[170,210,9]].forEach(([b,_,E])=>Yx(y,b,_,E,E*.45)),y.fillStyle="#fef3c7",y.beginPath(),y.arc(120,95,14,0,7),y.fill(),y.fillStyle="#4f62d6",y.beginPath(),y.arc(128,90,12,0,7),y.fill(),y.strokeStyle="rgba(30,41,120,0.45)",y.lineWidth=3,y.setLineDash([8,8]),y.strokeRect(6,6,p-12,m-12)},{repeat:[2,2]}),u=new Be({map:f,roughness:.92,sheen:.5,sheenColor:new ge("#c7d2fe")});O(new He(1.94,.24,1.62,4,.08),u,n,"bed").position.set(0,sr-.06,.38);let g=O(new je(1,40,24,0,Math.PI*2,0,Math.PI/2),u,n,"bed");return n.userData={legs:g,pillow:h,pop:1},n.visible=!1,n})(),Li=(()=>{let n=se(mn),e=Zn.userData.legs.material,t=O(new je(1,40,24),e,n,"bed"),i=O(new je(1,40,16),ee("#f1f5f9",{roughness:.85,clearcoat:0}),n,"bed");return n.userData={wrap:t,fold:i},n.visible=!1,n})();Zn.name="bed";Li.name="duvet";var pn=(()=>{let n=se(m0),e=tt(512,160,(r,o,a)=>{let l=r.createLinearGradient(0,0,0,a);l.addColorStop(0,"#c4b5fd"),l.addColorStop(1,"#a78bfa"),r.fillStyle=l,r.fillRect(0,0,o,a),r.strokeStyle="rgba(255,255,255,0.55)",r.lineWidth=6,r.setLineDash([14,10]),r.strokeRect(10,10,o-20,a-20),r.setLineDash([]),r.strokeStyle="#4c1d95",r.lineCap="round",r.lineWidth=12,[o*.3,o*.7].forEach(c=>{r.beginPath(),r.moveTo(c-62,a*.44),r.quadraticCurveTo(c,a*.78,c+62,a*.44),r.stroke(),r.lineWidth=8,[-40,0,40].forEach(h=>{r.beginPath(),r.moveTo(c+h,a*.66+(h?-4:0)),r.lineTo(c+h*1.3,a*.84),r.stroke()}),r.lineWidth=12}),r.fillStyle="rgba(255,255,255,0.28)",r.beginPath(),r.ellipse(o*.22,a*.22,o*.12,a*.07,-.1,0,7),r.fill()}),t=new Be({map:e,roughness:.35,sheen:1,sheenColor:new ge("#ede9fe"),clearcoat:.4}),i=O(bs(1.02,.32,0,.06,gi,Yn,.03,40,8),t,n,"item");i.castShadow=!1;let s=so(72).map(r=>$s(ln.full,r,.13,.028));return n.userData.strap=tn(s,.03,ee("#8b5cf6",{roughness:.6}),n,!0,144),n.visible=!1,n})();pn.name="sleepMask";var ef=.07;function rc(n){if(n){Qr();let e=J._held&&It.get(J._held);e&&(e.visible=!1),["hat","glasses","back","bag"].forEach(t=>{let i=J.wear[t],s=i&&It.get(t==="hat"?bc(t,i):i);s&&(s.visible=!1)}),J._hover=!1,er.visible=!1,Zn.visible=!0,Li.visible=Vt()!=="baby",pn.visible=!0,pn.position.set(0,0,0),pn.rotation.set(0,0,0),pn.scale.setScalar(Vt()==="baby"?.86:1),pn.userData.strap.visible=Vt()!=="baby",Vt()==="baby"&&pn.position.set(0,-.05,ef),Sn(sn,"open"),Sn(St,"open")}else Zn.visible=!1,Li.visible=!1,pn.visible=!1,or();S0(),n&&zn.setAttribute("aria-label",`${zn.getAttribute("aria-label")}, asleep. Tap Stash to wake it up`)}ns.sleep={dur:1/0,pose:(n,e,t)=>{let i=ft(A.t/1.4),s=Vt()==="baby";A.once("bed",!0)&&rc(!0);let r=s?0:ma;We(e,{lz:-.18,lx:-.62,lez:.95,lex:-.95,rz:.18,rx:-.62,rez:-.95,rex:-.95,headX:s?.25:.32,headZ:.26},i),A.headY=0,A.face="asleep",A.freeHands=!0,T.lookTarget.set(0,0),T.lastPointer=T.t,Object.assign(A,{tilt:r*i,legTilt:s?0:(-Math.PI/2-r+Sc)*i,floorY:sr+(s?.1:.02),headFree:!1,liftK:i,facing:.42*i});let o=Math.floor((t+oo*.25)/oo),a=Math.floor((t-oo*.25)/oo);A.once("snore"+o,A.t>1)&&ye.snore(),A.once("z"+a,A.t>1)&&(ut.getWorldPosition(Ve),wt("z",Ve.clone().add(new x(.5,.35,.15)),{v:new x(.14,.32,0),size:.2,life:2.4,grow:.5,wob:.3}))},cleanup:()=>{rc(!1),On("bedtime",{asleep:!1,wokeAt:ts})}};ns.wake={dur:3.4,pose:(n,e)=>{let t=Vt()==="baby",i=ft((n-.18)/.32),s=ft((n-.62)/.22),r=t?0:ma*(1-i);if(n<.18)A.face="surprised",We(e,{lz:-.5,lx:-.3,lez:.4,lex:-.4,rz:.5,rx:-.3,rez:-.4,rex:-.4},1);else if(n<.62){A.face="yawn";let l=_t((n-.18)/.44,.3,.3);We(e,{lz:-2.5,lx:0,lez:-.3,lex:0,rz:2.5,rx:0,rez:.3,rex:0,headX:-.15},l)}else A.face=n<.85?"sleepy":null;A.headY=0,A.freeHands=!0,Object.assign(A,{tilt:r,legTilt:t?0:(-Math.PI/2-r+Sc)*(1-s),floorY:(sr+(t?.1:.02))*(1-s),headFree:!1,liftK:1-s,facing:.42*(1-s)});let o=ft(n/.12),a=ft((n-.6)/.15);pn.rotation.x=-.9*o,pn.position.y=(t?-.05:0)+.28*o,pn.position.z=(t?ef:0)-.12*o,pn.scale.setScalar(Math.max(.001,(t?.86:1)*(1-a))),Zn.userData.pop=1-s,Zn.visible=s<.98,Li.visible=!t&&s<.4,A.once("start",!0)&&(T.bounceV+=1.2,ye.bleep(),On("bedtime",{asleep:!1,wokeAt:ts})),A.once("yawn",n>.2)&&ye.yawn(),A.once("hop",n>.66)&&(T.bounceV+=1,ye.thudStep())},cleanup:()=>rc(!1)};function tf(n){if(!En("sleep",!0))return!1;if(n){A.t=2;let e=Vt()==="baby";T.tilt=e?0:ma,T.legTilt=e?0:-Math.PI/2-ma+Sc,T.facing=.42}else Zn.userData.pop=0;return On("bedtime",{asleep:!0}),zu("stash_pet_asleep",{instant:!!n}),!0}function nf(){return pa()?(fb(),zu("stash_pet_woken",{}),Ui?(ar(!0),On("bedtime",{asleep:!1,wokeAt:ts}),!0):(A.name="wake",A.t=0,A.dur=ns.wake.dur,A.fired={},!0)):!1}var db=new x(1.25,0,.3),Nn=(()=>{let n=se(lr);n.position.copy(db);let e=O(new ke(.17,.13,.38,32,1,!0),ee("#64748b",{roughness:.45,metalness:.3,side:gt}),n,"item");e.position.y=.19,O(new ke(.13,.13,.01,32),ee("#334155"),n,"item").position.y=.005;let t=O(new Kt(.17,.016,10,40),ee("#22c55e",{roughness:.4}),n,"item");return t.rotation.x=Math.PI/2,t.position.y=.38,Ki(n,.07,{bg:"#22c55e",size:.8}).position.set(0,.2,.155),n.userData.pop=1,n.visible=!1,n})();Nn.name="bin";var Wt=null,Wn={on:!1,from:new x,to:new x,t:0};function Yp(n){if(n){Wt||(Wt=Ks.coffee()),la(Wt,St.holdFix),Wt.position.set(0,0,0),Wt.rotation.set(0,0,0),Wt.visible=!0;let e=vi.coffee;Sn(St,e.type,e.r,e)}else Wt&&(Wt.visible=!1,la(Wt,St.holdFix),Sn(St,"open"));Wn.on=!1}ns.morning={dur:7.6,pose:(n,e,t)=>{let i=Vt()==="baby",s=(h,f)=>ft((n-h)/(f-h)),r=s(.06,.24),o=s(.26,.36),a=i?0:ma*(1-r);Object.assign(A,{tilt:a,legTilt:i?0:(-Math.PI/2-a+Sc)*(1-o),floorY:(sr+(i?.1:.02))*(1-o),headFree:!1,liftK:1-o,facing:.42*(1-o),freeHands:!0}),A.headY=0;let l=s(0,.08),c=s(.28,.36);if(pn.rotation.x=-.9*l,pn.position.y=(i?-.05:0)+.28*l,pn.position.z=(i?ef:0)-.12*l,pn.scale.setScalar(Math.max(.001,(i?.86:1)*(1-c))),Zn.userData.pop=1-o,Zn.visible=o<.98,Li.visible=!i&&o<.4,A.once("start",!0)&&(On("bedtime",{asleep:!1,wokeAt:ts}),zu("stash_pet_morning",{})),n<.06?A.face="sleepy":n<.3&&(A.face="yawn",We(e,{lz:-2.5,lx:0,lez:-.3,lex:0,rz:2.5,rx:0,rez:.3,rex:0,headX:-.15},_t((n-.06)/.24,.3,.3))),A.once("yawn",n>.08)&&ye.yawn(),i){n>=.3&&(A.face=n<.8?"sleepy":"cheer"),A.once("hop",n>.8)&&(T.bounceV+=1.4,ye.up(),gn("star",10));return}if(A.once("cup",n>.36)&&(Yp(!0),Nn.visible=!0,Nn.userData.pop=0,ye.pick()),Wt&&Wt.visible&&!Wn.on&&Wt.scale.setScalar(Math.max(.001,s(.36,.4))),A.rightUpright=n>.36&&n<.72?1:0,n>=.3&&n<.4)A.face="sleepy";else if(n>=.4&&n<.66){let h=_t((n-.4)/.26,.2,.2);We(e,{rz:.14,rx:-1.55,rez:-.44,rex:-.5,headX:.18,headZ:-.08,lean:.03},h),A.headY=.42*h,A.face=h>.6?"sip":"sleepy",h>.6&&A.beat(.45)&&ye.slurp()}else n>=.66&&n<.72?(A.face="squint",We(e,{rz:.35,rx:-1.3,rez:-1.2,rex:-.6},s(.66,.7))):n>=.72&&n<.84?(We(e,{rz:1.25,rx:-.5,rez:-.2,rex:-.1},s(.72,.75)),A.face="surprised",T.lookTarget.set(.9,-.2),T.lastPointer=T.t):n>=.84&&(A.face=n<.9?"big":"cheer",We(e,{lz:-2,lex:0,rz:2,rex:0},_t((n-.84)/.16,.25,.3)));A.once("throw",n>.73)&&Wt&&(Mt.attach(Wt),Wn.on=!0,Wn.t=0,Wn.from.copy(Wt.position),Nn.updateWorldMatrix(!0,!1),Nn.localToWorld(Wn.to.set(0,.42,0)),Sn(St,"open"),ye.whoosh()),A.once("awake",n>.85)&&(T.bounceV+=1.6,T.surprise=0,ye.up(),gn("star",14),T.flash=1),n>.9&&(Nn.userData.pop=Math.max(0,1-(n-.9)/.08))},cleanup:()=>{rc(!1),Yp(!1),Nn.visible=!1}};function F0(){return pa()?Ui?(ar(!0),!0):(A.name="morning",A.t=0,A.dur=ns.morning.dur,A.fired={},A.lastBeat=-1,!0):!1}function pb(n){if(Nn.visible){let t=Nn.userData.pop;A.name==="morning"&&t<1&&A.t/A.dur<.9&&(Nn.userData.pop=Math.min(1,t+n*2.6));let i=Nn.userData.pop>=1?1:1+2.2*Math.pow(Nn.userData.pop-1,3)+1.2*Math.pow(Nn.userData.pop-1,2);Nn.scale.set(1,Math.max(.001,i),1)}if(!Wn.on||!Wt)return;Wn.t=Math.min(1,Wn.t+n/.7);let e=Wn.t;Wt.position.lerpVectors(Wn.from,Wn.to,e),Wt.position.y+=Math.sin(e*Math.PI)*.7*T.scale,Wt.rotation.x+=n*9,Wt.rotation.z-=n*5,e>=1&&(Wn.on=!1,Wt.visible=!1,ye.thud(),setTimeout(()=>ye.ding(),90))}var ql=new x,oc=0;function mb(n,e){if(Zn.visible){let t=Zn.userData,i=Math.max(1,dt.scale.x);vt.updateMatrixWorld(!0),tr[0].children[1].getWorldPosition(ql),vt.worldToLocal(ql);let s=sr+.04,r=Math.max(.12,ql.y+.16-s),o=ql.z+.1;t.legs.scale.set(.4*i+.12,r,Math.max(.7,o+.75)),t.legs.position.set(0,s,o-.12),t.legs.visible=Vt()!=="baby",A.name==="sleep"&&t.pop<1&&(t.pop=Math.min(1,t.pop+n*2.4));let a=t.pop>=1?1:1+2.2*Math.pow(t.pop-1,3)+1.2*Math.pow(t.pop-1,2);Zn.scale.set(1,Math.max(.001,a),1)}if(Li.visible){let t=dt.scale.x,i=dt.scale.z,s=dt.scale.y,r=$t[0]*2*t*1.16+.04,o=$t[2]*2*i*1.18+.04;Li.userData.wrap.scale.set(r/2,.24*s,o/2),Li.userData.wrap.position.set(0,(Jn-.12)*s,.02),Li.userData.fold.scale.set(r/2*.86,.06,o/2*.86),Li.userData.fold.position.set(0,(Jn+.07)*s,.02)}if(pb(n),!(e<oc)){if(oc=e+5,pa()&&!Wp()){F0();return}Wp()&&!z0()&&J.life==="ok"&&!A.name&&!Ln&&!T.kit&&tf(e<1)}}var gb=n=>(n+oo*.25)/oo%1;function yb(n,e,t){let i=e/gc,s=(t.lx||0)*24*i,r=(t.ly||0)*16*i,o=164*i+r;n.save(),n.shadowBlur=0,[164*i+s,348*i+s].forEach(a=>{let l=a<e/2?-1:1;n.fillStyle="#0b1220",n.beginPath(),n.moveTo(a-72*i,o-84*i),n.lineTo(a+72*i,o-84*i),n.lineTo(a+72*i,o+(l>0?14:2)*i),n.quadraticCurveTo(a,o+16*i,a-72*i,o+(l<0?14:2)*i),n.closePath(),n.fill(),n.strokeStyle=t.col,n.globalAlpha=.95,n.lineWidth=10*i,n.lineCap="round",n.beginPath(),n.moveTo(a-48*i,o+(l<0?12:4)*i),n.quadraticCurveTo(a,o+14*i,a+48*i,o+(l>0?12:4)*i),n.stroke(),n.globalAlpha=.5,n.lineWidth=7*i,n.beginPath(),n.moveTo(a-38*i,o+52*i),n.quadraticCurveTo(a,o+68*i,a+38*i,o+52*i),n.stroke()}),n.restore()}var er=(()=>{let n=y0(512,256,16,{seed:5,fade:.12,speed:1.2,repeat:[3,1]}),e=tt(4,128,(i,s,r)=>{let o=i.createLinearGradient(0,0,0,r);o.addColorStop(0,"#000"),o.addColorStop(.12,"#fff"),o.addColorStop(.7,"#aaa"),o.addColorStop(1,"#000"),i.fillStyle=o,i.fillRect(0,0,s,r)}),t=new it(new ke(.98,1.08,1.7,64,1,!0,.7,Math.PI*2-1.4),new Zt({map:n.tex,alphaMap:e,color:"#4ade80",transparent:!0,opacity:.75,blending:wi,depthWrite:!1,side:gt}));return t.position.y=.85,t.userData.noHit=!0,t.userData.glow=!0,t.castShadow=!1,t.visible=!1,vt.add(t),t.userData.step=n.step,t})();var _b=new Rt,vb=new Rt,xb=new Rt;function bb(n,e){var w;let t=J.life,i=t!=="dead",s=Vt(),r=s==="baby",o=J.body;nb(n)||(bt.round=Ct(bt.round,i?o.round:o.round*.6,1.4,n)),bt.jitter=Ct(bt.jitter,i&&t==="ok"?o.jitter:0,2,n),bt.party=Ct(bt.party,i&&t==="ok"?o.party:0,2,n),bt.buff=Ct(bt.buff,o.buff,1.4,n);let a=bt.round,l=T.puff||0,c=1+Lt(-T.bounceV*.012,-.03,.05)*a,h=(1+.72*a+.06*l)*c,f=1+.86*a+.1*l;r||dt.scale.set(h,dt.scale.y*(1+.1*a),f);let u=mt.visible?mt.scale.x:1,d=.074*(((w=J._armK)==null?void 0:w.k)||1)*(1+.6*bt.buff)*(1+.28*a),g=Math.max((.45+.31*a+.025*l)*u+.05*bt.buff,$t[0]*h*u+d*.7+.018);sn.g.position.x=-g,St.g.position.x=g;let y=$t[2]*f*(mt.visible?mt.scale.z:1),p=A.name==="bench"?Math.max(0,y-.17)*_t(A.t/A.dur,.12,.12):0;[sn,St].forEach(D=>{D.g.position.z=p}),T.legSpread=A.name==="jacks"?A.legSpread:Ct(T.legSpread||0,A.legSpread||0,14,n),tr.forEach((D,M)=>{let v=M?1:-1;D.position.x=v*(.14+.13*a+.15*T.legSpread),D.rotation.z=v*.32*T.legSpread,D.scale.set(1+.5*a,1-.14*a,1+.4*a),D.rotation.y=v*.32*a}),Ju.visible=!r&&a>.2&&!mt.visible,I0.scale.setScalar(Lt((a-.2)*2,.001,1));let m=new x(dt.scale.x*Qs.scale.x,dt.scale.y*Qs.scale.y,dt.scale.z*Qs.scale.z),b=1+.12*a,_=J.wear.neck&&It.get(J.wear.neck);if(_&&_.visible){let D=v=>v.isMesh&&(v.geometry.type==="TorusGeometry"||v.geometry.type==="TubeGeometry");(_.position.z>.15?[_]:_.children.filter(v=>!D(v))).forEach(v=>{v.userData.base||(v.updateMatrix(),v.userData.base={p:v.position.clone(),q:v.quaternion.clone(),s:v.scale.clone()},v.matrixAutoUpdate=!1);let I=v.userData.base,z=I.p.z;if(I.p.z>.15&&_!==v){let W=rr($t,cn,I.p.x*Qs.scale.x,I.p.y-Jn);z=W+(I.p.z-W)/m.z}else if(_===v){let W=rr($t,cn,I.p.x,I.p.y-Jn);z=W+(I.p.z-W)/m.z}v.matrix.makeTranslation(I.p.x,I.p.y,z).multiply(_b.makeScale(1/m.x,1/m.y,1/m.z)).multiply(xb.makeRotationFromQuaternion(I.q)).multiply(vb.makeScale(I.s.x*b,I.s.y*b,I.s.z*b)),v.matrixWorldNeedsUpdate=!0})}["puffer_collar"].forEach(D=>{let M=It.get(D);if(!M||!M.visible)return;M.userData.baseScale||(M.userData.baseScale=M.scale.clone());let v=M.userData.baseScale,I=1+.3*a;M.scale.set(v.x*I/dt.scale.x,v.y,v.z*I/dt.scale.z)});let E=!r&&mt.visible&&ir[J.wear.top]?J.wear.top:null;if(E){let D=Math.round(dt.scale.x/dt.scale.y*5)/5;D!==mt.userData.aspect&&(mt.userData.aspect=D,mt.material=v0("t:"+E,ir[E],D))}let U=(1+.6*bt.buff)*(1+.28*a);[sn,St].forEach(D=>{let M=J._armK||{k:1,k2:1};D.upper.scale.set(M.k*U,1,M.k*U);let v=(1+.32*bt.buff)*(1+.22*a);D.fore.scale.set(M.k2*v,1,M.k2*v)});{let D=J._armK||{k:1,k2:1},M=D.k2*(1+.32*bt.buff)*(1+.22*a);ho.forEach(I=>I.scale.set(1,1+.9*(M-1),1));let v=J.wear.watch&&It.get(J.wear.watch);v&&v.scale.set(M,1,M)}let L=bt.jitter;if(L>.01&&(vt.position.x+=Math.sin(e*57)*.008*L,ri.rotation.z+=Math.sin(e*43)*.022*L,i&&e>(T.nextZap||0)&&(T.nextZap=e+fe(1.2,2.6)/Math.max(.3,L),wt("spark",Ve.clone().add(new x(fe(-.5,.5),.75*T.scale,fe(0,.3))),{v:new x(fe(-.4,.4),.5,0),size:.09,life:.4,add:!0}))),rb.forEach((D,M)=>{let v=i&&M<o.bags&&!T.kit,I=Ct(D.scale.x,v?1:.001,6,n);D.scale.setScalar(I),D.visible=I>.01}),ut.getWorldPosition(Ve),L0.forEach((D,M)=>{let v=i&&M<o.pings;if(D.k=Ct(D.k,v?1:0,5,n),D.s.visible=D.k>.02,!D.s.visible)return;let I=Math.max(1,o.pings),z=e*.55+M/I*Math.PI*2;v&&Math.random()<n*.12&&(D.pop=1,M===0&&ye.ding()),D.pop=Math.max(0,D.pop-n*3),D.s.position.set(Ve.x+Math.cos(z)*.98*T.scale,Ve.y+(.38+Math.sin(e*2.2+D.ph)*.06)*T.scale,Ve.z+Math.sin(z)*.62*T.scale+.05),D.s.scale.setScalar((.22+D.pop*.09+Math.sin(e*9+D.ph)*.006)*D.k*T.scale)}),bt.party>.3&&i&&e>(T.nextConfetti||0)){T.nextConfetti=e+fe(4,7);for(let D=0;D<10;D++)wt("glow",Ve.clone().add(new x(fe(-.6,.6),.9,fe(0,.4))),{v:new x(fe(-.3,.3),fe(-.2,.3),fe(-.1,.2)),g:.8,size:.05,life:1.6,add:!0,color:new ge().setHSL(Math.random(),.9,.6).getHex()})}if(J.mood==="angry"&&i&&t==="ok"&&e>(T.nextSteam2||0)){T.nextSteam2=e+.45;let D=Math.random()<.5?-1:1;wt("glow",Ve.clone().add(new x(D*.62*T.scale,.3*T.scale,0)),{v:new x(D*.25,.5,0),size:.12,grow:1.4,life:.9,color:14870768,wob:.2})}T.puff=Math.max(0,l-n*.6),Mb(n,y)}var Zp=new x(0,-1,0);function Mb(n,e){if(T.kit!=="bench")return;let t=!!A.benchPress,i=ft((A.t/A.dur-.14)/.04)*(1-ft((A.t/A.dur-.75)/.04));if(T.press=Ct(T.press||0,A.press||0,12,n),mi.visible=t&&i>.98,!t)return;let s=T.press,r=mi.userData.halfGrip;mi.position.set(0,.48+.12*s,e+.11+.09*s),mi.quaternion.identity(),[sn,St].forEach(o=>{let a=new un().setFromAxisAngle(new x(0,1,0),o.s*Math.PI/2),l=o.holdIn.position.clone();l.x*=o.s,l.applyQuaternion(a);let c=new x(o.s*r,mi.position.y,mi.position.z).sub(l),h=c.clone().sub(o.g.position),f=h.length(),u=.19,d=.205,g=Lt(f,.016,u+d-.001),y=h.normalize(),p=(u*u-d*d+g*g)/(2*g),m=Math.sqrt(Math.max(0,u*u-p*p)),b=new x(o.s,0,0).addScaledVector(y,-o.s*y.x).normalize(),_=o.g.position.clone().addScaledVector(y,p).addScaledVector(b,m),E=new un().setFromUnitVectors(Zp,_.clone().sub(o.g.position).normalize()),U=new un().setFromUnitVectors(Zp,c.clone().sub(_).normalize());o.g.quaternion.slerp(E,i),o.elbow.quaternion.slerp(E.clone().invert().multiply(U),i),o.handUp.quaternion.slerp(U.clone().invert().multiply(a),i)})}function Du(n){return Math.min(da(n.children[1],1),da(n.children[2],1))}function Eb(){if(A.name==="treadmill"&&Ii.visible){Ii.position.y=-vt.position.y/vt.scale.y;let n=Ii.position.y+Ii.userData.beltY*Ii.scale.y,e=A.runPace||0,t=[];tr.forEach((i,s)=>{let r=((A.step/(Math.PI*2)+s*.5)%1+1)%1,o=r>=.5,a=o?(r-.5)*2:r*2,l=.15*e,c=o?Xt(-l,l,ft(a)):Xt(l,-l,a);i.position.z=c,i.rotation.x=-Math.atan2(c,yi)*.55,t[s]=o?Math.sin(a*Math.PI)*.12*e:0}),mn.position.y+=n+.025*e,tr.forEach((i,s)=>{let r=Du(i),o=n+.004+t[s],a=vt.worldToLocal(i.parent.localToWorld(new x)),l=vt.worldToLocal(i.parent.localToWorld(new x(0,1,0)));i.position.y+=(o-r)/(l.y-a.y)})}else if(A.name==="jacks"){vt.position.y=(A.jumpHeight||0)*vt.scale.y;let n=Math.min(...tr.map(Du));mn.position.y+=.004-n}}var k0={tilt:0,legTilt:0,floorY:null,headFree:!1,freeHands:!1,legSpread:0,liftK:1,effort:0,strain:0,legKick:0,benchPress:!1,press:0,runPace:0,jumpHeight:0},Uu={sip:"drink",flip:"coin",tug:"balloon",scroll:"phone",selfie:"phone",lick:"icecream",shake:"piggy",read:"receipt"};function En(n,e){let t=ns[n];return!t||Ln||Uu[n]&&!(J._held&&vi[J._held]&&vi[J._held].kind===Uu[n])||A.name&&!e?!1:(A.name&&ar(!0),Object.assign(A,{name:n,t:0,dur:t.dur,face:null,headY:null,item:null,rightUpright:0,bob:0,sway:0,walkX:0,facing:0,step:0,stepAmp:0,legX:0,fired:{},lastBeat:-1,lastT:void 0,...k0}),!0)}function ar(n){let e=A.name,t=ns[A.name];t&&t.end&&!n&&t.end(),t&&t.cleanup&&t.cleanup(),Object.assign(A,{name:null,face:null,headY:null,item:null,rightUpright:0,bob:0,sway:0,walkX:0,facing:0,stepAmp:0,legX:0,...k0}),Sn(St,"open"),uo[e]&&On("workoutComplete",{completed:!n,workout:e})}A.once=(n,e)=>!e||A.fired[n]?!1:(A.fired[n]=!0,!0);A.beat=n=>{let e=Math.floor(A.t/n);return e===A.lastBeat?!1:(A.lastBeat=e,!0)};function Sb(n,e){A.name&&ns[A.name].pose(Lt(A.t/A.dur,0,1),n,e)}function Jp(){let n=new Date().getHours(),t=n>=22||n<6?["nod","nod","stretch","sit"]:["stretch","walk","dance","sit"],i=J._held&&vi[J._held]?vi[J._held].kind:null;i&&t.push(...Array(3).fill({drink:"sip",coin:"flip",balloon:"tug",phone:"scroll",icecream:"lick",piggy:"shake",receipt:"read"}[i]).filter(Boolean)),i==="phone"&&t.push("selfie","selfie"),J.wear.watch&&t.push("wrist","wrist");let s=J.body||{};return s.round>.3&&t.push("belly","belly","munch"),s.party>.3&&t.push("dance","dance"),s.jitter>.3&&t.push("buzz","buzz"),s.pings>0&&t.push("swat"),s.buff>.3&&t.push("flex","flex"),t}function jr(n,e="gym"){let t=J._held&&It.get(J._held);if(Object.values(uo).flat().forEach(i=>{i.visible=!1}),n){t&&(t.visible=!1),["hat","back","bag"].forEach(s=>{let r=J.wear[s],o=r&&It.get(bc(s,r));o&&(o.visible=!1)}),J._hover=!1,co.visible=Vt()!=="kid",er.visible=!1;let i=e==="pilates"||e==="jacks"?"open":"fist";Sn(sn,i),Sn(St,i),ho.forEach(s=>{s.visible=e==="gym"}),(uo[e]||[]).forEach(s=>{s.visible=!0,s.userData.pop=s.parent===lr&&s!==mi?0:1}),e==="bench"&&(mi.userData.fit(Math.abs(St.g.position.x)+.05),mi.visible=!1,T.press=0),Gp(!0),T.kit=e}else ho.forEach(i=>{i.visible=!1}),Gp(!1),T.kit=null,or()}var Qr=()=>{T.kit&&jr(!1)};function Zi(n=2,e=1){if(J.life!=="ok")return;let t=new x;ut.getWorldPosition(t);for(let i=0;i<n;i++){let s=Math.random()<.5?-1:1,r=Math.random()<.3;Ve.set(r?fe(-.4,.4):s*.64,r?.5:fe(.05,.38),fe(.05,.4)),ut.localToWorld(Ve);let o=Ve.clone().sub(t).setY(0).normalize();wt("drop",Ve.clone(),{v:o.multiplyScalar(fe(.5,.9)*e).add(new x(0,fe(.6,1.1)*e,fe(0,.3))),g:4.2,size:fe(.055,.075)*T.scale,life:1.6,aspect:.66,align:!0,splash:!0})}}function Tb(){let n=Math.random()<.5?-1:1;Ve.set(n*.66,fe(-.15,.3),fe(-.1,.35)),ut.localToWorld(Ve),wt("drop",Ve.clone(),{v:new x(n*.08,-.15,.04),g:3.2,size:fe(.045,.06)*T.scale,life:1.5,aspect:.66,align:!0,splash:!0})}var sf=new Xs(16777215,0,2.6,2);Mt.add(sf);function wb(){let n=It.get("phone");if(!n)return;n.getWorldPosition(Ve),sf.position.copy(Ve),T.camFlash=1,ye.shutter(),wt("glow",Ve.clone(),{size:.9,life:.28,add:!0,color:16777215});for(let t=0;t<6;t++)wt("spark",Ve.clone(),{v:new x(fe(-.6,.6),fe(-.3,.6),fe(0,.5)),size:.06,life:.45,add:!0,drag:3});let e=document.createElement("canvas");e.width=192,e.height=130,_a(e.getContext("2d"),192,130,{expr:"wink",col:lo(),glow:.9,t:T.t}),go._photo=tt(220,260,(t,i,s)=>{t.fillStyle="#f8fafc",dn(t,0,0,i,s,10),t.fill();let r=t.createLinearGradient(0,14,0,196);r.addColorStop(0,"#38bdf8"),r.addColorStop(1,"#a78bfa"),t.fillStyle=r,t.fillRect(14,14,i-28,182),t.fillStyle="#e2e8f0",dn(t,40,44,i-80,120,40),t.fill(),t.drawImage(e,50,62,i-100,82),t.fillStyle="#0f172a",t.font="700 22px -apple-system, Arial",t.textAlign="center",t.fillText("me + my stash",i/2,232)})}function Ab(){let n=It.get("phone");!n||!go._photo||(n.getWorldPosition(Ve),wt("_photo",Ve.clone().add(new x(0,.1,.1)),{v:new x(.12,.42,.2),size:.34,aspect:220/260,life:2.2,drag:1.2,wob:.12}))}function Rb(){let n=J._held&&It.get(J._held);n&&(n.getWorldPosition(Ve),wt("glow",Ve.clone().add(new x(fe(-.03,.03),.16,.02)),{v:new x(0,.25,0),size:.03,life:.6,add:!0,color:16777215}),ye.slurp())}var ac=new Cl,lc=new j,eo=null,Un=null;zn.addEventListener("pointerdown",n=>{eo={x:n.clientX,y:n.clientY,t:performance.now()},w0(),A0(n);let e=Cb(n);Un=e&&e.part==="head"&&J.life==="ok"?{x:n.clientX,y:n.clientY,dist:0}:null,Un&&(kt.enabled=!1)});zn.addEventListener("pointermove",n=>{A0(n),Un&&(Un.dist+=Math.hypot(n.clientX-Un.x,n.clientY-Un.y),Un.x=n.clientX,Un.y=n.clientY,Un.dist>60&&(Un.dist=0,A.name!=="pet"?(En("pet",!0),ye.purr(),On("tap",{part:"pat"})):A.t=Math.min(A.t,.4)))});var B0=n=>{eo&&!(Un!=null&&Un.dist)&&Math.hypot(n.clientX-eo.x,n.clientY-eo.y)<10&&performance.now()-eo.t<450&&Pb(n),eo=null,Un=null,kt.enabled=!0};zn.addEventListener("pointerup",B0);zn.addEventListener("pointercancel",B0);function Cb(n){let e=zn.getBoundingClientRect();lc.set((n.clientX-e.left)/e.width*2-1,-((n.clientY-e.top)/e.height)*2+1),ac.setFromCamera(lc,nn);let t=ac.intersectObject(vt,!0).filter(r=>!r.object.userData.noHit&&!r.object.isSprite&&!r.object.isLine&&Qi(r.object));if(!t.length)return null;let i=t[0].object,s=null;for(;i&&!s;)s=i.userData.part,i=i.parent;return{part:s||"body",point:t[0].point,object:t[0].object}}function Qi(n){for(;n;){if(!n.visible)return!1;n=n.parent}return!0}function Pb(n){let e=zn.getBoundingClientRect();lc.set((n.clientX-e.left)/e.width*2-1,-((n.clientY-e.top)/e.height)*2+1),ac.setFromCamera(lc,nn);let t=ac.intersectObject(vt,!0).filter(r=>!r.object.userData.noHit&&!r.object.isSprite&&!r.object.isLine&&Qi(r.object));if(!t.length)return;let i=t[0].object,s=null;for(;i&&!s;)s=i.userData.part,i=i.parent;Ib(s||"body",t[0].point)}function Ib(n,e){let t=J.life;On("tap",{part:n});let i=T.t;if(T.taps=T.taps.filter(r=>i-r<2.2),T.taps.push(i),t==="dead"){T.plantWiggle=1,Ke(220,.4,{vol:.05,slide:.8});return}if(fo()){nf();return}if(T.taps.length>=5&&t!=="critical"){T.taps=[],T.spin=1,T.dizzy=1.8,ye.whoosh(),setTimeout(()=>ye.giggle(),500);return}if(t==="critical"){H0(10),ye.zap(),T.bounceV+=.6;return}if(t==="glitch"){T.glitchJit=fe(-.2,.2),ye.zap();return}if(t==="low"){T.squint=.6,ye.snore();return}if(n==="antenna"){T.flash=1,ye.bleep(),gn("star",6);return}if(n==="slot"||n==="body"&&e.y<.9){let r=new x;Xu.getWorldPosition(r),Mc(r,1,.6),wt("plus",r.clone().add(new x(0,.15,.2)),{v:new x(0,.7,0),size:.24,aspect:2,life:1.1}),ye.coin(),T.bounceV+=.9;return}if(n==="arm"){if(J.wear.watch&&e.x>0&&En("wrist",!0))return;T.wave=1.2,ye.giggle();return}if(n==="item"){let r=J._held&&vi[J._held]?vi[J._held].kind:null,o={drink:"sip",coin:"flip",balloon:"tug",phone:"selfie",icecream:"lick",piggy:"shake",receipt:"read"}[r];if(r==="phone"&&(o=(T.phoneTaps=(T.phoneTaps||0)+1)%2?"selfie":"scroll"),o&&Lb(e)&&En(o,!0))return;T.bounceV+=.8,ye.pick(),gn("star",5);return}if(n==="plant"){T.bounceV+=.8,ye.pick(),gn("star",5);return}T.squint=1.1,T.bounceV+=1.5,ye.boop();let s=new x;ut.getWorldPosition(s);for(let r=0;r<5;r++)wt("heart",s.clone().add(new x(fe(-.5,.5),fe(.1,.5),.5)),{v:new x(fe(-.3,.3),fe(.7,1.2),.1),size:fe(.1,.17),life:fe(1,1.5),wob:.4})}function Lb(n){let e=J._held&&It.get(J._held);return e?(e.getWorldPosition(Ve),Ve.distanceTo(n)<.45):!1}function H0(n){let e=new x;xc[1].getWorldPosition(e);for(let t=0;t<n;t++)wt("spark",e.clone().add(new x(.06,.05,.05)),{v:new x(fe(.2,1.4),fe(.4,1.6),fe(-.4,.6)),g:4,size:fe(.04,.09),life:fe(.35,.7),add:!0})}var Ve=new x,Kp=new un,Db=new un,cc=performance.now(),$p=!0,hc=0;function rf(n){let e=Math.min(.05,(n-cc)/1e3);cc=n,T.t+=e,V0(e),Bb(e),kt.update(),tc(),!Zs.checked&&T.t>1&&(Zs.frames++,Zs.time+=e,Zs.time>2.5&&(Zs.checked=!0,Zs.time/Zs.frames>.024&&(qn=null,Xn=null,Tn.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5)),of()))),$p&&($p=!1,On("ready",{ms:Math.round(performance.now())})),hc=T.paused?0:requestAnimationFrame(rf)}function V0(n){let e=T.t,t=J.life,i=Vt(t);if(["squint","dizzy","spin","boot","charge","wave","flash","plantWiggle","surprise","idleFaceT"].forEach(R=>{T[R]>0&&(T[R]=Math.max(0,T[R]-n*(R==="spin"?1.25:R==="flash"?2.5:1)))}),T.crtOn&&(T.crt=Math.min(1,T.crt+n/.9),T.crt>=1&&(T.crtOn=!1,T.crt=0)),T.nextBlink-=n,T.nextBlink<=0&&(T.blinkT=.16,T.nextBlink=fe(2,5.2),Math.random()<.2&&(T.nextBlink=.25)),T.blinkT>0?(T.blinkT-=n,T.blink=Math.sin(Lt(1-T.blinkT/.16,0,1)*Math.PI)):T.blink=0,T.nextIdle-=n,T.nextIdle<=0&&!fo()){if(T.nextIdle=fe(8,15),t==="ok"&&J.mood==="angry"&&!Ui&&i!=="baby"&&!A.name)En(Math.random()<.6?"stomp":Yl(Jp()));else if(t==="ok"&&J.mood==="happy"&&!Ui){let R=Math.random();i!=="baby"&&!A.name&&R<.55?En(Yl(Jp())):R<.66?T.squint=.9:R<.8?(T.idleFace=Yl(["calm","smirk","tongue","kawaii"].filter(B=>B!==J.face)),T.idleFaceT=1.4):R<.9&&i!=="baby"?T.wave=1.1:(T.surprise=.7,T.bounceV+=.7)}}e-T.lastPointer>3&&(T.nextWander-=n,T.nextWander<=0&&(T.lookTarget.set(fe(-.7,.7),fe(-.4,.5)),T.nextWander=fe(1.6,3.6)));let s=t!=="dead";T.look.x=Ct(T.look.x,s?T.lookTarget.x:0,6,n),T.look.y=Ct(T.look.y,s?T.lookTarget.y:0,6,n);let r=s0[i];T.scaleV+=(r-T.scale)*120*n,T.scaleV*=Math.exp(-9*n),T.scale+=T.scaleV*n,T.bounceV+=-T.bounceY*160*n,T.bounceV*=Math.exp(-7*n),T.bounceY+=T.bounceV*n;let o=J.mood==="cheer"&&t!=="dead"&&!Sp()?Math.abs(Math.sin(e*4.5))*.12:0,a=J._hover&&t!=="dead"?.16+Math.sin(e*2.2)*.05:0;T.hoverY=Ct(T.hoverY,a,3,n);let l=bt.round,c=Math.sin(e*(t==="low"?1.2:2.1-.7*l))*(Ui?.004:.012+.018*l),h=A.name&&uo[A.name]?1:1-Lt(T.bounceV*.02,-.06,.06);vt.scale.set(T.scale/Math.sqrt(h),T.scale*h,T.scale/Math.sqrt(h)),vt.position.y=Math.max(0,T.bounceY)+o+T.hoverY,vt.rotation.y=(T.spin>0?(1-T.spin)*Math.PI*2:0)+(T.facing||0),dt.scale.y=1+c,ri.position.y=(i==="baby"?.1:.74-.07*l)+c*.6,A.name&&(A.t+=n,(A.t>=A.dur||t!=="ok")&&ar(t!=="ok")),mb(n,e);let f=A.name&&A.effort||0;T.sweat=Lt((T.sweat||0)+(f?f*.2:t==="ok"?-.045:-.3)*n,0,1),t==="ok"&&i!=="baby"&&T.sweat>.12&&Math.random()<n*T.sweat*2.4&&Tb(),t==="ok"&&i!=="baby"&&T.sweat>.5&&f>.7&&e>(T.nextHeat||0)&&(T.nextHeat=e+fe(.5,1.1),ut.getWorldPosition(Ve),wt("glow",Ve.clone().add(new x(fe(-.4,.4),.6*T.scale,fe(-.1,.2))),{v:new x(fe(-.05,.05),.45,0),size:.1,grow:1.6,life:1.1,wob:.25,color:14870768}));let u=R0(e),d=t==="dead"?4:12.5,g=.9;Fp.forEach(R=>{let B=(Wl[R]||0)+(d*d*(u[R]-pi[R])-2*g*d*(Wl[R]||0))*n;Wl[R]=B,pi[R]+=B*n}),A.name==="jacks"&&Fp.forEach(R=>{pi[R]=u[R],Wl[R]=0});let y=A.strain?Math.sin(e*43)*.03*A.strain:0;sn.g.rotation.set(pi.lx+y,0,pi.lz),sn.elbow.rotation.set(pi.lex-y,0,pi.lez),St.g.rotation.set(pi.rx-y,0,pi.rz),St.elbow.rotation.set(pi.rex+y,0,pi.rez),[sn,St].forEach(R=>{let B=R===sn?J._held&&i!=="baby"&&t!=="dead"&&!A.freeHands?1:0:A.rightUpright||0;R.upright=Ct(R.upright,B,10,n),Kp.copy(R.g.quaternion).multiply(R.elbow.quaternion).invert(),R.handUp.quaternion.copy(Db).slerp(Kp,R.upright)});let p=t==="ok"&&!A.name?Math.sin(e*.7)*.018:0;T.lean=Ct(T.lean,u.lean+p,t==="dead"?1.6:5,n),mn.rotation.z=T.lean;let m=t==="dead"?1.6:7;ri.rotation.z=Ct(ri.rotation.z,u.headZ,m,n)+(A.strain?Math.sin(e*37)*.012*A.strain:0),ri.rotation.x=Ct(ri.rotation.x,u.headX+(s?-T.look.y*.12:0),m,n),ut.rotation.y=Ct(ut.rotation.y,A.headY!==null&&A.headY!==void 0?A.headY:s?T.look.x*.28:0,6,n),T.walkX=Ct(T.walkX||0,A.walkX||0,4,n),T.facing=Ct(T.facing||0,A.facing||0,5,n),vt.position.x=T.walkX,vt.position.y+=T.bob=Ct(T.bob||0,A.bob||0,6,n),T.legX=Ct(T.legX||0,A.legX||0,6,n),tr.forEach((R,B)=>{R.position.y=-yi,R.position.z=0,R.rotation.x=Math.sin((A.step||0)+B*Math.PI)*(A.stepAmp||0)+T.legX+(A.legKick||0)*(B?-1:1)}),mn.rotation.y=A.sway||0,T.tilt=Ct(T.tilt||0,A.tilt||0,4.5,n),T.legTilt=Ct(T.legTilt||0,A.legTilt||0,4.5,n),mn.rotation.x=T.tilt,Wu.rotation.x=T.legTilt;let b=A.floorY!==void 0&&A.floorY!==null?lb(T.tilt,A.floorY,A.headFree)*(A.liftK??1):0;if(T.lift=Ct(T.lift||0,b,7,n),mn.position.set(0,yi-yi*Math.cos(T.tilt)+T.lift,-yi*Math.sin(T.tilt)),A.floorY!==void 0&&A.floorY!==null){let R=da(mt.visible?mt:_i),B=da(vc),H=A.liftK??1,Y=A.headFree?Math.max(A.floorY*H+.004-R,.012-B):A.floorY*H+.004-Math.min(R,B);Y>0&&(mn.position.y+=Y,T.lift+=Y)}bb(n,e),sc.visible&&sc.position.set(0,.5*dt.scale.y,-($t[2]*dt.scale.z*(mt.visible?mt.scale.z:1)+.006));for(let R of[Ku,$u,Ii]){if(!R.visible||(R.userData.pop??1)>=1)continue;R.userData.pop=Math.min(1,R.userData.pop+n*2.6);let B=R.userData.pop,H=1+2.2*Math.pow(B-1,3)+1.2*Math.pow(B-1,2),Y=R.userData.base||Ve.set(1,1,1);R.scale.set(Y.x,Y.y*Math.max(.001,H),Y.z)}Eb(),mt.visible&&(dt.updateWorldMatrix(!0,!1),aa.normal.set(0,1,0),aa.constant=-nc,aa.applyMatrix4(dt.matrixWorld));let _=J._held&&It.get(J._held);if(_){let R=A.item||{};_.position.set(R.x||0,(_.userData.baseY||0)+(R.y||0),R.z||0),_.rotation.set(R.rx||0,R.ry||0,R.rz||0)}{let R=ri.rotation.z+mn.rotation.z,B=ri.rotation.x,H=vt.position.y,Y=T.antPrev?{z:R-T.antPrev.z,x:B-T.antPrev.x,y:H-T.antPrev.y}:{z:0,x:0,y:0};T.antPrev={z:R,x:B,y:H},T.antV=T.antV||{z:0,x:0},T.ant=T.ant||{z:0,x:0};let Q=t==="dead"?-.9:Math.sin(e*3)*.03,$=0;T.antV.z+=-Y.z*40+(Q-T.ant.z)*120*n,T.antV.x+=-Y.x*40-Y.y*12+($-T.ant.x)*120*n,T.antV.z*=Math.exp(-6*n),T.antV.x*=Math.exp(-6*n),T.ant.z=Lt(T.ant.z+T.antV.z*n,-1,1),T.ant.x=Lt(T.ant.x+T.antV.x*n,-.6,.6),co.rotation.z=T.ant.z,co.rotation.x=T.ant.x}qu.position.x=Yu.position.x=t==="glitch"&&Math.random()<.15?fe(-.01,.01):0;let E=t==="dead",U=E?Ub.set(jo.shell):oi.shell;De.shell.color.lerp(U,1-Math.exp(-4*n)),De.shade.color.lerp(E?Nb.set(jo.shade):oi.shade,1-Math.exp(-4*n)),De.sleeve.color.lerp(E&&!mt.visible?zb.set(jo.shell):oi.sleeve,1-Math.exp(-6*n)),De.fore.color.lerp(E&&!(mt.visible&&oi.longSleeve)?Fb.set(jo.shell):oi.fore,1-Math.exp(-6*n)),De.leg.color.lerp(E?Ob.set(jo.shade):oi.leg,1-Math.exp(-6*n));let L=Mu();$r.set(L),T.camFlash>0&&(T.camFlash=Math.max(0,T.camFlash-n*4.5)),sf.intensity=(T.camFlash||0)*9,Tn.toneMappingExposure=.86+(T.camFlash||0)*.55;let w=i==="grown"?2.6:1.6;t==="low"&&(w=.8),E&&(w=0),T.flash>0&&(w+=T.flash*6),t==="critical"&&(Math.random()<.08?T.flicker=fe(.15,1):T.flicker=Ct(T.flicker,1,4,n),w*=T.flicker),De.led.emissive.copy($r),De.led.emissiveIntensity=w,Au.emissive.copy($r),Au.emissiveIntensity=E?0:w*.55,Ss.material.color.copy($r),Ss.material.opacity=(t==="low"?.4:.9)+T.flash*.6,Ss.scale.setScalar(.5+Math.sin(e*3)*.04+T.flash*.5),nr.material.color.copy($r),nr.material.opacity=E?0:.7,nr.visible=!E,ha.color.copy($r),ha.intensity=E?0:(t==="low"?.35:.9)*(t==="critical"?T.flicker:1),yc.emissiveIntensity=E?.6:t==="low"?.85:1.3;let D=C0(e);D.expr==="asleep"&&(D.snore=Math.round(Math.exp(-gb(e)*5)*10)/10),D.tired=t==="ok"&&ub()&&!fo()&&["dots","big","cat","robot","smirk","tongue","shy","sparkle","pixel","wink","heart","star","money"].includes(D.expr),D.chub=Math.round(bt.round*10)/10,D.sweat=t==="ok"&&i!=="baby"?Math.round(T.sweat*10)/10:0;let M=[D.chub,D.expr,D.col,(D.glow||0).toFixed(2),Math.round((D.lx||0)*30),Math.round((D.ly||0)*30),Math.round((D.blink||0)*12),D.crt?D.crt.toFixed(3):0,D.progress?D.progress.toFixed(2):0,D.expr==="glitch"||D.expr==="dizzy"||D.expr==="buzzed"||D.expr==="pant"||D.expr==="strain"||D.expr==="matrix"||D.sweat>.05?D.t.toFixed(2):0,D.sweat,D.mask||"",D.fangs?1:0,D.snore??"",D.tired?1:0].join("|");M!==kp&&(kp=M,_a(Gx,gc,l0,D),ca.needsUpdate=!0);let v=E&&e-T.deadAt>1.4?1:0;T.plant=Ct(T.plant,v,v?1.3:4,n),Di.visible=T.plant>.01,ua.visible=Di.visible;let I=T.plant<1?1-Math.pow(1-T.plant,3):1;if(Di.scale.setScalar(Math.max(.001,I*(i==="baby"?.75:1))),Di.rotation.z=Math.sin(e*1.4)*.05+Math.sin(e*18)*.12*T.plantWiggle,ua.scale.setScalar(Math.max(.001,I)),t==="low"&&e>T.nextZ&&(T.nextZ=e+1.3,ut.getWorldPosition(Ve),wt("z",Ve.clone().add(new x(.55,.45,.1)),{v:new x(.12,.35,0),size:.18,life:2.2,grow:.4,wob:.3})),t==="critical"&&e>T.nextSpark&&(T.nextSpark=e+fe(.4,1.4),H0(6),Math.random()<.4&&ye.zap()),J.mood==="cheer"&&!Sp()&&t!=="dead"&&e>T.nextCheer&&(T.nextCheer=e+.9,ut.getWorldPosition(Ve),Mc(Ve.clone().add(new x(0,.6,0)),1,1.4)),J._held==="coffee"&&e>(T.nextSteam||0)){T.nextSteam=e+.5;let R=It.get("coffee");R&&Qi(R)&&(R.getWorldPosition(Ve),wt("glow",Ve.clone().add(new x(fe(-.02,.02),.17,0)),{v:new x(fe(-.03,.03),.18,0),size:.07,life:1.8,grow:1.2,wob:.2,color:13358561}))}T.sparkle-=n,T.sparkle<=0&&(T.sparkle=.35,It.forEach(R=>{if(R.visible&&R.userData.sparkle&&Qi(R)){let B=new Wi().setFromObject(R);B.isEmpty()||wt("star",new x(fe(B.min.x,B.max.x),fe(B.min.y,B.max.y),B.max.z+.02),{size:fe(.05,.1),life:.5,add:!0})}}));let z=Bu().id==="black"&&!E;wu.intensity=Ct(wu.intensity,E?.6:.85,3,n),oa.color.lerp(E?jp.set("#94a3b8"):jp.set("#7dd3fc"),1-Math.exp(-3*n)),oa.intensity=Ct(oa.intensity,z?2.6:1.7,3,n),es.intensity=Ct(es.intensity,E?1.7:2.3,3,n),a0.color.lerp(E?Qp.set("#64748b"):Qp.set(Mu()==="#000000"?"#34d399":Mu()),1-Math.exp(-3*n)),Hu.classList.toggle("dead",E),Mt.background=E?Tu.dead:Tu.live,pc.scale.setScalar(T.scale*(1-Math.min(.5,vt.position.y))),x0.forEach(R=>R.fn(e,n));let W=J.wear;W.glasses==="foundershades"&&!E&&_0.step(n),er.visible=W.hat==="foundercap"&&!E&&!T.kit,er.visible&&(er.userData.step(n),er.material.opacity=(t==="ok"?.7:.3)*(.92+Math.sin(e*2.3)*.08)),jx(n),eb(n)}var Ub=new ge,Nb=new ge,zb=new ge,Ob=new ge,jp=new ge,Qp=new ge,Fb=new ge,$r=new ge,ga=5;function of(){let n=Hu.getBoundingClientRect(),e=Math.max(1,n.width),t=Math.max(1,n.height);Tn.setSize(e,t,!1),nn.aspect=e/t;let i=Math.tan(Ll.degToRad(nn.fov/2)),s=1.9/i,r=1.25/(i*nn.aspect),o=Math.max(s,r),a=nn.position.clone().sub(kt.target),l=a.length();a.setLength(l*(o/ga)),nn.position.copy(kt.target).add(a),ga=o,kt.minDistance=o*.5,kt.maxDistance=o*1.7,nn.updateProjectionMatrix(),qn&&(qn.setPixelRatio(Tn.getPixelRatio()),qn.setSize(e,t)),Xn&&(Xn.setPixelRatio(Tn.getPixelRatio()),Xn.setSize(e,t)),T.paused&&tc()}new ResizeObserver(of).observe(Hu);var kb={hat:"head",glasses:"head",top:"body",neck:"body",bag:"body",hand:"body",watch:"body",back:"back"},Tt={on:!1,t:0,fromT:new x,toT:new x,from:new di,to:new di};function po(n){if(G0=n||"all",mo=0,Ui)return;Vt(J.life)==="baby"&&n!=="all"&&(n="head");let t=new x,i=new di().setFromVector3(nn.position.clone().sub(kt.target)),s=1,r=Math.abs(i.theta)>1.1?.3*Math.sign(i.theta||1):i.theta,o=1.42;n==="head"?(ut.getWorldPosition(t),t.y+=.04,s=.64):n==="body"?(_i.getWorldPosition(t),t.y+=.08,s=.56,o=1.4):n==="back"?(_i.getWorldPosition(t),t.y+=.26,s=.86,r=2.45,o=1.32):(t.set(0,.9,0),r=.18,o=1.45),Tt.fromT.copy(kt.target),Tt.toT.copy(t),Tt.from.copy(i),Tt.to.set(ga*s,o,r);let a=Tt.to.theta-Tt.from.theta;for(;a>Math.PI;)a-=Math.PI*2;for(;a<-Math.PI;)a+=Math.PI*2;Tt.to.theta=Tt.from.theta+a,Tt.t=0,Tt.on=!0}function Bb(n){if(mo&&T.t>mo&&po(G0),!Tt.on)return;Tt.t=Math.min(1,Tt.t+n/.9);let e=Tt.t<.5?2*Tt.t*Tt.t:1-Math.pow(-2*Tt.t+2,2)/2;kt.target.lerpVectors(Tt.fromT,Tt.toT,e);let t=new di(Xt(Tt.from.radius,Tt.to.radius,e),Xt(Tt.from.phi,Tt.to.phi,e),Xt(Tt.from.theta,Tt.to.theta,e));nn.position.copy(kt.target).add(new x().setFromSpherical(t)),Tt.t>=1&&(Tt.on=!1)}var G0="all",mo=0;zn.addEventListener("pointerdown",()=>{Tt.on=!1,mo=0});zn.addEventListener("pointerup",()=>{mo=T.t+5});function ji(n,e,t){let i=Math.abs(n.x)-(e[0]-t),s=Math.abs(n.y)-(e[1]-t),r=Math.abs(n.z)-(e[2]-t),o=Math.max(i,0),a=Math.max(s,0),l=Math.max(r,0);return Math.sqrt(o*o+a*a+l*l)+Math.min(Math.max(i,Math.max(s,r)),0)-t}var Su=(n,e,t)=>Math.hypot(n.x,n.y-Lt(n.y,-t/2,t/2),n.z)-e;function Hb(n=["hand"],e={}){Mt.updateMatrixWorld(!0);let t=[];if(e.hand){let c=sn,h=f=>u=>(u.length()-1)*Math.min(f.x,f.y,f.z);t.push({name:"palm",m:c.palm,sdf:h(c.palm.scale)}),c.fingers.children.forEach((f,u)=>{let{radius:d,tube:g,arc:y}=f.geometry.parameters;t.push({name:"finger"+u,m:f,sdf:p=>{let m=Math.atan2(p.y,p.x);return m<0&&(m+=Math.PI*2),m<=y?Math.hypot(Math.hypot(p.x,p.y)-d,p.z)-g:Math.min(Math.hypot(p.x-d,p.y,p.z),Math.hypot(p.x-d*Math.cos(y),p.y-d*Math.sin(y),p.z))-g}})}),t.push({name:"thumb",m:c.thumb.children[0],sdf:f=>Su(f,.024,.036)})}e.arms&&[sn,St].forEach((c,h)=>{t.push({name:"upper"+h,m:c.upper,sdf:f=>Su(f,.074,.12)}),t.push({name:"fore"+h,m:c.fore,sdf:f=>Su(f,.068,.1)})}),Vt()==="baby"?t.push({name:"head",m:f0,sdf:c=>ji(c,[.56,.54,.49],.48)}):(t.push({name:"head",m:vc,sdf:c=>ji(c,[.64,.54,.5],.4)}),t.push({name:"body",m:_i,sdf:c=>ji(c,[.4,.3,.31],.24)}),e.clothes&&mt.visible&&t.push({name:"shirt",m:mt,sdf:c=>ji(c,$t,cn)}),xc.forEach((c,h)=>{Qi(c)&&t.push({name:"pod"+h,m:c,sdf:f=>f.length()-.135})}));let s=[],r=new Rt,o=new x,a={},l=n.map(c=>{let h=J.wear[c],f=bc(c,h);return h&&It.has(f)?[h,It.get(f)]:null}).filter(Boolean).concat((e.objects||[]).map((c,h)=>[c.name||"object"+h,c]));for(let[c,h]of l){if(!Qi(h))continue;let f=null;h.traverse(u=>{if(!u.isMesh||!u.visible||!u.geometry||!u.geometry.attributes.position)return;let d=u.geometry.attributes.position;for(let g of t)if(!(u.userData.underHead&&g.name==="head")){r.copy(g.m.matrixWorld).invert();for(let y=0;y<d.count;y+=2){o.fromBufferAttribute(d,y).applyMatrix4(u.matrixWorld).applyMatrix4(r);let p=g.sdf(o);p<-(e.tol??.004)&&(!f||p<f.depth)&&(f={item:c,part:g.name,depth:+p.toFixed(3)}),e.gaps&&p<(a[g.name]??9)&&(a[g.name]=p)}}}),f&&s.push(f)}return e.gaps?{out:s,gaps:Object.fromEntries(Object.entries(a).map(([c,h])=>[c,+h.toFixed(3)]))}:s}function Vb(n,e=1/30){for(let t=0;t<n;t+=e)T.t+=e,V0(e)}function Nu(n,e={}){if(!n||typeof n!="object")return;let t=JSON.stringify({c:J.colour,l:J.led,f:J.face,w:J.wear});if(ec.some(s=>s.id===n.colour)&&(J.colour=n.colour),ao.some(s=>s.id===n.led)&&(J.led=n.led),Ou.some(s=>s.id===n.face)&&(J.face=n.face),n.wear&&typeof n.wear=="object"){let s={...ku};for(let[r]of uc){let o=n.wear[r];o&&(Fu[r]||[]).some(a=>a.id===o)&&(s[r]=o)}J.wear=s}let i=t!==JSON.stringify({c:J.colour,l:J.led,f:J.face,w:J.wear});if(or(),i&&!e.quiet){if(T.bounceV+=.8,gn("star",6),ye.pick(),e.slot&&setTimeout(()=>po(kb[e.slot]||"all"),60),e.slot&&J.wear[e.slot]&&J.life==="ok"&&Vt()!=="baby"){let s=e.slot==="hand"&&vi[J.wear.hand]?vi[J.wear.hand].kind:null,r={drink:"sip",coin:"flip",balloon:"tug",phone:"selfie",icecream:"lick",piggy:"shake",receipt:"read"}[s];setTimeout(()=>En(r||(e.slot==="watch"?"wrist":"admire"),!0),700)}J.wear.back==="jetpack"&&e.slot==="back"&&ye.whoosh(),e.kind==="led"&&(T.flash=1),e.kind==="face"&&(T.squint=0,T.idleFaceT=0)}}var e0={buy:()=>{ye.coin(),setTimeout(()=>ye.up(),120),gn("star",18),T.bounceV+=1.4,T.spin=1,ic(3)},earn:n=>{ye.coin(),ic(Math.min(6,Math.max(1,Math.round((n&&n.points||10)/10)))),n&&n.points&&P0("+"+n.points),T.bounceV+=1,T.squint=.8},cheer:()=>{let n=J.mood;J.mood="cheer",ye.up(),gn("star",12),setTimeout(()=>{J.mood==="cheer"&&(J.mood=n==="cheer"?"happy":n)},2600)},wave:()=>{T.wave=1.4,ye.giggle()},spin:()=>{T.spin=1,T.dizzy=1.4,ye.whoosh(),setTimeout(()=>ye.giggle(),500)},surprise:()=>{T.spin=1,gn("star",14),ye.up(),T.bounceV+=1.3},dance:()=>En("dance",!0),cross:()=>En("stomp",!0),munch:()=>En("munch",!0),buzz:()=>En("buzz",!0),flex:()=>En("flex",!0),gym:n=>En(n&&n.workout&&uo[n.workout]?n.workout:"gym",!0),bags:()=>{T.bounceV+=.6,ye.thud()},act:n=>n&&En(n.action,!0),shake:()=>{T.bounceV+=.5,Ke(300,.12,{type:"triangle",vol:.05,slide:.7})}};function Ql(n){if(!(!n||typeof n!="object"))switch(n.type){case"init":Ln=null,Number.isFinite(n.wokeAt)&&(ts=n.wokeAt),n.body&&Iu(n.body,!0),typeof n.sound=="boolean"&&($l=n.sound),n.status&&Pu(n.status,!0),Nu(n.look,{quiet:!0}),n.focus&&po(n.focus);break;case"look":Nu(n.look,n);break;case"status":Pu(n.status||{},!!n.quiet);break;case"body":Iu(n.body,!!n.quiet);break;case"sizeReveal":tb(n);break;case"reducedMotion":Ui=!!n.on;break;case"focus":po(n.kind||"all");break;case"fx":!Ln&&e0[n.name]&&(pa()&&ar(!0),e0[n.name](n));break;case"clock":N0=Number.isInteger(n.hour)&&n.hour>=0&&n.hour<24?n.hour:null,oc=0;break;case"bedtime":Number.isFinite(n.wokeAt)&&(ts=n.wokeAt,pa()&&z0()&&ar(!0)),n.asleep===!0?tf(!!n.instant):n.asleep===!1&&nf();break;case"sound":$l=!!n.on,$l&&ye.pick();break;case"pause":if(n.on)T.paused=!0,T.pausedAt=performance.now();else if(T.paused){T.paused=!1;let e=performance.now()-(T.pausedAt||0);cc=performance.now(),hc||(hc=requestAnimationFrame(rf)),e>8e3&&J.life==="ok"&&Vt()!=="baby"&&!fo()&&setTimeout(()=>{fo()||En("hello",!0)},400),oc=0}break;case"touch":w0();break;case"faceThumbs":{let e=(ao.find(r=>r.id===n.led)||ao[0]).hex,t={},i=document.createElement("canvas");i.width=192,i.height=130;let s=i.getContext("2d");for(let r of Ou)_a(s,i.width,i.height,{expr:r.id,col:e,glow:.9,t:1.3}),t[r.id]=i.toDataURL("image/png");On("faceThumbs",{led:n.led,thumbs:t});break}default:}}var W0=n=>{let e=n&&n.data;if(typeof e=="string")try{e=JSON.parse(e)}catch{return}Ql(e)};window.addEventListener("message",W0);document.addEventListener("message",W0);window.StashScene={handle:Ql,catalogue:{SHELLS:ec,LEDS:ao,FACES:Ou,SLOTS:uc,ITEMS:Fu,BABY_OK:n0,HIDES_ANTENNA:i0},drawFace:_a,ledHex:lo,state:J,debug:{clipReport:Hb,simulate:Vb,anim:T,faceParams:C0,setStatus:Pu,setLookFromHost:Nu,focusOn:po,built:It,act:A,startAction:n=>En(n,!0),render:()=>tc(),ACTIONS:ns,sleep:n=>tf(!!n),wake:()=>nf(),morning:()=>F0(),setHour:n=>Ql({type:"clock",hour:n}),inBed:()=>fo(),bedKit:Zn,sleepMask:pn,GRIPS:vi,NEEDS:Uu,gymProps:lr,WORKOUT_KIT:uo,dumbbells:ho,headShell:vc,body:_i,shirt:mt,hemPlane:aa,torso:mn,root:vt,legs:tr,lowestY:da,footY:Du,jackMotion:D0,setBody:Iu,bodyNow:bt,armL:sn,armR:St,setGrip:Sn,applyLook:or,poseTarget:R0,bloom:n=>(n||(qn=null,Xn=null),!!qn),pause:n=>Ql({type:"pause",on:!!n}),cam:()=>({pos:nn.position.toArray().map(n=>+n.toFixed(2)),target:kt.target.toArray().map(n=>+n.toFixed(2)),baseDist:ga,min:kt.minDistance}),camAt:(n="all",e=1,t=.25,i=1.4)=>{let s={handL:sn.hand,handR:St.hand,head:ut,body:_i,all:vt}[n]||vt;mo=0,Tt.on=!1,kt.minDistance=.05,Mt.updateMatrixWorld(!0);let r=new x;s.getWorldPosition(r),n==="all"&&r.set(0,.9,0),kt.target.copy(r),nn.position.copy(r).add(new x().setFromSpherical(new di(ga*e,i,t))),nn.lookAt(r),nn.updateMatrixWorld(),tc()}}};var Gb=()=>{or(),of(),hc=requestAnimationFrame(n=>{cc=n,rf(n)})};Gb();On("booted");})();
