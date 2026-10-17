/* GENERATED from stash-pet/scene.js (4b07b765c22eb36a). Do not edit. */
"use strict";(()=>{var yu="160",nr={LEFT:0,MIDDLE:1,RIGHT:2,ROTATE:0,DOLLY:1,PAN:2},ir={ROTATE:0,PAN:1,DOLLY_PAN:2,DOLLY_ROTATE:3},lm=0,Sf=1,cm=2;var sp=1,_u=2,qi=3,Ci=0,en=1,gt=2;var Ai=0,fs=1,Pi=2,Tf=3,wf=4,hm=5,Vs=100,um=101,fm=102,Af=103,Rf=104,dm=200,pm=201,mm=202,gm=203,Ah=204,Rh=205,ym=206,_m=207,vm=208,xm=209,bm=210,Mm=211,Em=212,Sm=213,Tm=214,wm=0,Am=1,Rm=2,fl=3,Cm=4,Pm=5,Im=6,Lm=7,rp=0,Dm=1,Um=2,ds=0,vu=1,xu=2,bu=3,ta=4,Nm=5,Mu=6;var op=300,kr=301,Br=302,Ch=303,Ph=304,Xl=306,Bo=1e3,mi=1001,Ih=1002,Rn=1003,Cf=1004;var Xc=1005;var ei=1006,zm=1007;var Ho=1008;var ps=1009,Om=1010,Fm=1011,Eu=1012,ap=1013,cs=1014,hs=1015,Hn=1016,lp=1017,cp=1018,Xs=1020,km=1021,gi=1023,Bm=1024,Hm=1025,qs=1026,Hr=1027,Vm=1028,hp=1029,Gm=1030,up=1031,fp=1033,qc=33776,Yc=33777,Zc=33778,Jc=33779,Pf=35840,If=35841,Lf=35842,Df=35843,dp=36196,Uf=37492,Nf=37496,zf=37808,Of=37809,Ff=37810,kf=37811,Bf=37812,Hf=37813,Vf=37814,Gf=37815,Wf=37816,Xf=37817,qf=37818,Yf=37819,Zf=37820,Jf=37821,Kc=36492,Kf=36494,$f=36495,Wm=36283,jf=36284,Qf=36285,ed=36286;var dl=2300,pl=2301,$c=2302,td=2400,nd=2401,id=2402;var pp=3e3,Ys=3001,Xm=3200,qm=3201,mp=0,Ym=1,Un="",Yt="srgb",Zi="srgb-linear",Su="display-p3",ql="display-p3-linear",ml="linear",Lt="srgb",gl="rec709",yl="p3";var pr=7680;var sd=519,Zm=512,Jm=513,Km=514,gp=515,$m=516,jm=517,Qm=518,eg=519,Lh=35044;var rd="300 es",Dh=1035,Yi=2e3,_l=2001,Ii=class{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});let i=this._listeners;i[e]===void 0&&(i[e]=[]),i[e].indexOf(t)===-1&&i[e].push(t)}hasEventListener(e,t){if(this._listeners===void 0)return!1;let i=this._listeners;return i[e]!==void 0&&i[e].indexOf(t)!==-1}removeEventListener(e,t){if(this._listeners===void 0)return;let s=this._listeners[e];if(s!==void 0){let r=s.indexOf(t);r!==-1&&s.splice(r,1)}}dispatchEvent(e){if(this._listeners===void 0)return;let i=this._listeners[e.type];if(i!==void 0){e.target=this;let s=i.slice(0);for(let r=0,o=s.length;r<o;r++)s[r].call(this,e);e.target=null}}},mn=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"],od=1234567,Uo=Math.PI/180,Vo=180/Math.PI;function Ri(){let n=Math.random()*4294967295|0,e=Math.random()*4294967295|0,t=Math.random()*4294967295|0,i=Math.random()*4294967295|0;return(mn[n&255]+mn[n>>8&255]+mn[n>>16&255]+mn[n>>24&255]+"-"+mn[e&255]+mn[e>>8&255]+"-"+mn[e>>16&15|64]+mn[e>>24&255]+"-"+mn[t&63|128]+mn[t>>8&255]+"-"+mn[t>>16&255]+mn[t>>24&255]+mn[i&255]+mn[i>>8&255]+mn[i>>16&255]+mn[i>>24&255]).toLowerCase()}function $t(n,e,t){return Math.max(e,Math.min(t,n))}function Tu(n,e){return(n%e+e)%e}function tg(n,e,t,i,s){return i+(n-e)*(s-i)/(t-e)}function ng(n,e,t){return n!==e?(t-n)/(e-n):0}function No(n,e,t){return(1-t)*n+t*e}function ig(n,e,t,i){return No(n,e,1-Math.exp(-t*i))}function sg(n,e=1){return e-Math.abs(Tu(n,e*2)-e)}function rg(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*(3-2*n))}function og(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*n*(n*(n*6-15)+10))}function ag(n,e){return n+Math.floor(Math.random()*(e-n+1))}function lg(n,e){return n+Math.random()*(e-n)}function cg(n){return n*(.5-Math.random())}function hg(n){n!==void 0&&(od=n);let e=od+=1831565813;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}function ug(n){return n*Uo}function fg(n){return n*Vo}function Uh(n){return(n&n-1)===0&&n!==0}function dg(n){return Math.pow(2,Math.ceil(Math.log(n)/Math.LN2))}function vl(n){return Math.pow(2,Math.floor(Math.log(n)/Math.LN2))}function pg(n,e,t,i,s){let r=Math.cos,o=Math.sin,a=r(t/2),l=o(t/2),c=r((e+i)/2),h=o((e+i)/2),u=r((e-i)/2),f=o((e-i)/2),d=r((i-e)/2),g=o((i-e)/2);switch(s){case"XYX":n.set(a*h,l*u,l*f,a*c);break;case"YZY":n.set(l*f,a*h,l*u,a*c);break;case"ZXZ":n.set(l*u,l*f,a*h,a*c);break;case"XZX":n.set(a*h,l*g,l*d,a*c);break;case"YXY":n.set(l*d,a*h,l*g,a*c);break;case"ZYZ":n.set(l*g,l*d,a*h,a*c);break;default:console.warn("THREE.MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: "+s)}}function wi(n,e){switch(e.constructor){case Float32Array:return n;case Uint32Array:return n/4294967295;case Uint16Array:return n/65535;case Uint8Array:return n/255;case Int32Array:return Math.max(n/2147483647,-1);case Int16Array:return Math.max(n/32767,-1);case Int8Array:return Math.max(n/127,-1);default:throw new Error("Invalid component type.")}}function At(n,e){switch(e.constructor){case Float32Array:return n;case Uint32Array:return Math.round(n*4294967295);case Uint16Array:return Math.round(n*65535);case Uint8Array:return Math.round(n*255);case Int32Array:return Math.round(n*2147483647);case Int16Array:return Math.round(n*32767);case Int8Array:return Math.round(n*127);default:throw new Error("Invalid component type.")}}var Yl={DEG2RAD:Uo,RAD2DEG:Vo,generateUUID:Ri,clamp:$t,euclideanModulo:Tu,mapLinear:tg,inverseLerp:ng,lerp:No,damp:ig,pingpong:sg,smoothstep:rg,smootherstep:og,randInt:ag,randFloat:lg,randFloatSpread:cg,seededRandom:hg,degToRad:ug,radToDeg:fg,isPowerOfTwo:Uh,ceilPowerOfTwo:dg,floorPowerOfTwo:vl,setQuaternionFromProperEuler:pg,normalize:At,denormalize:wi},j=class n{constructor(e=0,t=0){n.prototype.isVector2=!0,this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){let t=this.x,i=this.y,s=e.elements;return this.x=s[0]*t+s[3]*i+s[6],this.y=s[1]*t+s[4]*i+s[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos($t(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y;return t*t+i*i}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){let i=Math.cos(t),s=Math.sin(t),r=this.x-e.x,o=this.y-e.y;return this.x=r*i-o*s+e.x,this.y=r*s+o*i+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}},ut=class n{constructor(e,t,i,s,r,o,a,l,c){n.prototype.isMatrix3=!0,this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,a,l,c)}set(e,t,i,s,r,o,a,l,c){let h=this.elements;return h[0]=e,h[1]=s,h[2]=a,h[3]=t,h[4]=r,h[5]=l,h[6]=i,h[7]=o,h[8]=c,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],this}extractBasis(e,t,i){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),i.setFromMatrix3Column(this,2),this}setFromMatrix4(e){let t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],a=i[3],l=i[6],c=i[1],h=i[4],u=i[7],f=i[2],d=i[5],g=i[8],y=s[0],p=s[3],m=s[6],x=s[1],_=s[4],M=s[7],D=s[2],P=s[5],A=s[8];return r[0]=o*y+a*x+l*D,r[3]=o*p+a*_+l*P,r[6]=o*m+a*M+l*A,r[1]=c*y+h*x+u*D,r[4]=c*p+h*_+u*P,r[7]=c*m+h*M+u*A,r[2]=f*y+d*x+g*D,r[5]=f*p+d*_+g*P,r[8]=f*m+d*M+g*A,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8];return t*o*h-t*a*c-i*r*h+i*a*l+s*r*c-s*o*l}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8],u=h*o-a*c,f=a*l-h*r,d=c*r-o*l,g=t*u+i*f+s*d;if(g===0)return this.set(0,0,0,0,0,0,0,0,0);let y=1/g;return e[0]=u*y,e[1]=(s*c-h*i)*y,e[2]=(a*i-s*o)*y,e[3]=f*y,e[4]=(h*t-s*l)*y,e[5]=(s*r-a*t)*y,e[6]=d*y,e[7]=(i*l-c*t)*y,e[8]=(o*t-i*r)*y,this}transpose(){let e,t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){let t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,i,s,r,o,a){let l=Math.cos(r),c=Math.sin(r);return this.set(i*l,i*c,-i*(l*o+c*a)+o+e,-s*c,s*l,-s*(-c*o+l*a)+a+t,0,0,1),this}scale(e,t){return this.premultiply(jc.makeScale(e,t)),this}rotate(e){return this.premultiply(jc.makeRotation(-e)),this}translate(e,t){return this.premultiply(jc.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,i,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<9;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<9;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e}clone(){return new this.constructor().fromArray(this.elements)}},jc=new ut;function yp(n){for(let e=n.length-1;e>=0;--e)if(n[e]>=65535)return!0;return!1}function xl(n){return document.createElementNS("http://www.w3.org/1999/xhtml",n)}function mg(){let n=xl("canvas");return n.style.display="block",n}var ad={};function zo(n){n in ad||(ad[n]=!0,console.warn(n))}var ld=new ut().set(.8224621,.177538,0,.0331941,.9668058,0,.0170827,.0723974,.9105199),cd=new ut().set(1.2249401,-.2249404,0,-.0420569,1.0420571,0,-.0196376,-.0786361,1.0982735),za={[Zi]:{transfer:ml,primaries:gl,toReference:n=>n,fromReference:n=>n},[Yt]:{transfer:Lt,primaries:gl,toReference:n=>n.convertSRGBToLinear(),fromReference:n=>n.convertLinearToSRGB()},[ql]:{transfer:ml,primaries:yl,toReference:n=>n.applyMatrix3(cd),fromReference:n=>n.applyMatrix3(ld)},[Su]:{transfer:Lt,primaries:yl,toReference:n=>n.convertSRGBToLinear().applyMatrix3(cd),fromReference:n=>n.applyMatrix3(ld).convertLinearToSRGB()}},gg=new Set([Zi,ql]),Et={enabled:!0,_workingColorSpace:Zi,get workingColorSpace(){return this._workingColorSpace},set workingColorSpace(n){if(!gg.has(n))throw new Error(`Unsupported working color space, "${n}".`);this._workingColorSpace=n},convert:function(n,e,t){if(this.enabled===!1||e===t||!e||!t)return n;let i=za[e].toReference,s=za[t].fromReference;return s(i(n))},fromWorkingColorSpace:function(n,e){return this.convert(n,this._workingColorSpace,e)},toWorkingColorSpace:function(n,e){return this.convert(n,e,this._workingColorSpace)},getPrimaries:function(n){return za[n].primaries},getTransfer:function(n){return n===Un?ml:za[n].transfer}};function Or(n){return n<.04045?n*.0773993808:Math.pow(n*.9478672986+.0521327014,2.4)}function Qc(n){return n<.0031308?n*12.92:1.055*Math.pow(n,.41666)-.055}var mr,bl=class{static getDataURL(e){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>"u")return e.src;let t;if(e instanceof HTMLCanvasElement)t=e;else{mr===void 0&&(mr=xl("canvas")),mr.width=e.width,mr.height=e.height;let i=mr.getContext("2d");e instanceof ImageData?i.putImageData(e,0,0):i.drawImage(e,0,0,e.width,e.height),t=mr}return t.width>2048||t.height>2048?(console.warn("THREE.ImageUtils.getDataURL: Image converted to jpg for performance reasons",e),t.toDataURL("image/jpeg",.6)):t.toDataURL("image/png")}static sRGBToLinear(e){if(typeof HTMLImageElement<"u"&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&e instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&e instanceof ImageBitmap){let t=xl("canvas");t.width=e.width,t.height=e.height;let i=t.getContext("2d");i.drawImage(e,0,0,e.width,e.height);let s=i.getImageData(0,0,e.width,e.height),r=s.data;for(let o=0;o<r.length;o++)r[o]=Or(r[o]/255)*255;return i.putImageData(s,0,0),t}else if(e.data){let t=e.data.slice(0);for(let i=0;i<t.length;i++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[i]=Math.floor(Or(t[i]/255)*255):t[i]=Or(t[i]);return{data:t,width:e.width,height:e.height}}else return console.warn("THREE.ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),e}},yg=0,Ml=class{constructor(e=null){this.isSource=!0,Object.defineProperty(this,"id",{value:yg++}),this.uuid=Ri(),this.data=e,this.version=0}set needsUpdate(e){e===!0&&this.version++}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];let i={uuid:this.uuid,url:""},s=this.data;if(s!==null){let r;if(Array.isArray(s)){r=[];for(let o=0,a=s.length;o<a;o++)s[o].isDataTexture?r.push(eh(s[o].image)):r.push(eh(s[o]))}else r=eh(s);i.url=r}return t||(e.images[this.uuid]=i),i}};function eh(n){return typeof HTMLImageElement<"u"&&n instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&n instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&n instanceof ImageBitmap?bl.getDataURL(n):n.data?{data:Array.from(n.data),width:n.width,height:n.height,type:n.data.constructor.name}:(console.warn("THREE.Texture: Unable to serialize Texture."),{})}var _g=0,ti=class n extends Ii{constructor(e=n.DEFAULT_IMAGE,t=n.DEFAULT_MAPPING,i=mi,s=mi,r=ei,o=Ho,a=gi,l=ps,c=n.DEFAULT_ANISOTROPY,h=Un){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:_g++}),this.uuid=Ri(),this.name="",this.source=new Ml(e),this.mipmaps=[],this.mapping=t,this.channel=0,this.wrapS=i,this.wrapT=s,this.magFilter=r,this.minFilter=o,this.anisotropy=c,this.format=a,this.internalFormat=null,this.type=l,this.offset=new j(0,0),this.repeat=new j(1,1),this.center=new j(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new ut,this.generateMipmaps=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,typeof h=="string"?this.colorSpace=h:(zo("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace=h===Ys?Yt:Un),this.userData={},this.version=0,this.onUpdate=null,this.isRenderTargetTexture=!1,this.needsPMREMUpdate=!1}get image(){return this.source.data}set image(e=null){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];let i={metadata:{version:4.6,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(i.userData=this.userData),t||(e.textures[this.uuid]=i),i}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(e){if(this.mapping!==op)return e;if(e.applyMatrix3(this.matrix),e.x<0||e.x>1)switch(this.wrapS){case Bo:e.x=e.x-Math.floor(e.x);break;case mi:e.x=e.x<0?0:1;break;case Ih:Math.abs(Math.floor(e.x)%2)===1?e.x=Math.ceil(e.x)-e.x:e.x=e.x-Math.floor(e.x);break}if(e.y<0||e.y>1)switch(this.wrapT){case Bo:e.y=e.y-Math.floor(e.y);break;case mi:e.y=e.y<0?0:1;break;case Ih:Math.abs(Math.floor(e.y)%2)===1?e.y=Math.ceil(e.y)-e.y:e.y=e.y-Math.floor(e.y);break}return this.flipY&&(e.y=1-e.y),e}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}get encoding(){return zo("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace===Yt?Ys:pp}set encoding(e){zo("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace=e===Ys?Yt:Un}};ti.DEFAULT_IMAGE=null;ti.DEFAULT_MAPPING=op;ti.DEFAULT_ANISOTROPY=1;var Bt=class n{constructor(e=0,t=0,i=0,s=1){n.prototype.isVector4=!0,this.x=e,this.y=t,this.z=i,this.w=s}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,i,s){return this.x=e,this.y=t,this.z=i,this.w=s,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w!==void 0?e.w:1,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=this.w,o=e.elements;return this.x=o[0]*t+o[4]*i+o[8]*s+o[12]*r,this.y=o[1]*t+o[5]*i+o[9]*s+o[13]*r,this.z=o[2]*t+o[6]*i+o[10]*s+o[14]*r,this.w=o[3]*t+o[7]*i+o[11]*s+o[15]*r,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){this.w=2*Math.acos(e.w);let t=Math.sqrt(1-e.w*e.w);return t<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/t,this.y=e.y/t,this.z=e.z/t),this}setAxisAngleFromRotationMatrix(e){let t,i,s,r,l=e.elements,c=l[0],h=l[4],u=l[8],f=l[1],d=l[5],g=l[9],y=l[2],p=l[6],m=l[10];if(Math.abs(h-f)<.01&&Math.abs(u-y)<.01&&Math.abs(g-p)<.01){if(Math.abs(h+f)<.1&&Math.abs(u+y)<.1&&Math.abs(g+p)<.1&&Math.abs(c+d+m-3)<.1)return this.set(1,0,0,0),this;t=Math.PI;let _=(c+1)/2,M=(d+1)/2,D=(m+1)/2,P=(h+f)/4,A=(u+y)/4,F=(g+p)/4;return _>M&&_>D?_<.01?(i=0,s=.707106781,r=.707106781):(i=Math.sqrt(_),s=P/i,r=A/i):M>D?M<.01?(i=.707106781,s=0,r=.707106781):(s=Math.sqrt(M),i=P/s,r=F/s):D<.01?(i=.707106781,s=.707106781,r=0):(r=Math.sqrt(D),i=A/r,s=F/r),this.set(i,s,r,t),this}let x=Math.sqrt((p-g)*(p-g)+(u-y)*(u-y)+(f-h)*(f-h));return Math.abs(x)<.001&&(x=1),this.x=(p-g)/x,this.y=(u-y)/x,this.z=(f-h)/x,this.w=Math.acos((c+d+m-1)/2),this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this.z=Math.max(e.z,Math.min(t.z,this.z)),this.w=Math.max(e.w,Math.min(t.w,this.w)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this.z=Math.max(e,Math.min(t,this.z)),this.w=Math.max(e,Math.min(t,this.w)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this.w=e.w+(t.w-e.w)*i,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}},Nh=class extends Ii{constructor(e=1,t=1,i={}){super(),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=1,this.scissor=new Bt(0,0,e,t),this.scissorTest=!1,this.viewport=new Bt(0,0,e,t);let s={width:e,height:t,depth:1};i.encoding!==void 0&&(zo("THREE.WebGLRenderTarget: option.encoding has been replaced by option.colorSpace."),i.colorSpace=i.encoding===Ys?Yt:Un),i=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:ei,depthBuffer:!0,stencilBuffer:!1,depthTexture:null,samples:0},i),this.texture=new ti(s,i.mapping,i.wrapS,i.wrapT,i.magFilter,i.minFilter,i.format,i.type,i.anisotropy,i.colorSpace),this.texture.isRenderTargetTexture=!0,this.texture.flipY=!1,this.texture.generateMipmaps=i.generateMipmaps,this.texture.internalFormat=i.internalFormat,this.depthBuffer=i.depthBuffer,this.stencilBuffer=i.stencilBuffer,this.depthTexture=i.depthTexture,this.samples=i.samples}setSize(e,t,i=1){(this.width!==e||this.height!==t||this.depth!==i)&&(this.width=e,this.height=t,this.depth=i,this.texture.image.width=e,this.texture.image.height=t,this.texture.image.depth=i,this.dispose()),this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.texture=e.texture.clone(),this.texture.isRenderTargetTexture=!0;let t=Object.assign({},e.texture.image);return this.texture.source=new Ml(t),this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,e.depthTexture!==null&&(this.depthTexture=e.depthTexture.clone()),this.samples=e.samples,this}dispose(){this.dispatchEvent({type:"dispose"})}},un=class extends Nh{constructor(e=1,t=1,i={}){super(e,t,i),this.isWebGLRenderTarget=!0}},El=class extends ti{constructor(e=null,t=1,i=1,s=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=Rn,this.minFilter=Rn,this.wrapR=mi,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var zh=class extends ti{constructor(e=null,t=1,i=1,s=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=Rn,this.minFilter=Rn,this.wrapR=mi,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var tn=class{constructor(e=0,t=0,i=0,s=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=i,this._w=s}static slerpFlat(e,t,i,s,r,o,a){let l=i[s+0],c=i[s+1],h=i[s+2],u=i[s+3],f=r[o+0],d=r[o+1],g=r[o+2],y=r[o+3];if(a===0){e[t+0]=l,e[t+1]=c,e[t+2]=h,e[t+3]=u;return}if(a===1){e[t+0]=f,e[t+1]=d,e[t+2]=g,e[t+3]=y;return}if(u!==y||l!==f||c!==d||h!==g){let p=1-a,m=l*f+c*d+h*g+u*y,x=m>=0?1:-1,_=1-m*m;if(_>Number.EPSILON){let D=Math.sqrt(_),P=Math.atan2(D,m*x);p=Math.sin(p*P)/D,a=Math.sin(a*P)/D}let M=a*x;if(l=l*p+f*M,c=c*p+d*M,h=h*p+g*M,u=u*p+y*M,p===1-a){let D=1/Math.sqrt(l*l+c*c+h*h+u*u);l*=D,c*=D,h*=D,u*=D}}e[t]=l,e[t+1]=c,e[t+2]=h,e[t+3]=u}static multiplyQuaternionsFlat(e,t,i,s,r,o){let a=i[s],l=i[s+1],c=i[s+2],h=i[s+3],u=r[o],f=r[o+1],d=r[o+2],g=r[o+3];return e[t]=a*g+h*u+l*d-c*f,e[t+1]=l*g+h*f+c*u-a*d,e[t+2]=c*g+h*d+a*f-l*u,e[t+3]=h*g-a*u-l*f-c*d,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,i,s){return this._x=e,this._y=t,this._z=i,this._w=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){let i=e._x,s=e._y,r=e._z,o=e._order,a=Math.cos,l=Math.sin,c=a(i/2),h=a(s/2),u=a(r/2),f=l(i/2),d=l(s/2),g=l(r/2);switch(o){case"XYZ":this._x=f*h*u+c*d*g,this._y=c*d*u-f*h*g,this._z=c*h*g+f*d*u,this._w=c*h*u-f*d*g;break;case"YXZ":this._x=f*h*u+c*d*g,this._y=c*d*u-f*h*g,this._z=c*h*g-f*d*u,this._w=c*h*u+f*d*g;break;case"ZXY":this._x=f*h*u-c*d*g,this._y=c*d*u+f*h*g,this._z=c*h*g+f*d*u,this._w=c*h*u-f*d*g;break;case"ZYX":this._x=f*h*u-c*d*g,this._y=c*d*u+f*h*g,this._z=c*h*g-f*d*u,this._w=c*h*u+f*d*g;break;case"YZX":this._x=f*h*u+c*d*g,this._y=c*d*u+f*h*g,this._z=c*h*g-f*d*u,this._w=c*h*u-f*d*g;break;case"XZY":this._x=f*h*u-c*d*g,this._y=c*d*u-f*h*g,this._z=c*h*g+f*d*u,this._w=c*h*u+f*d*g;break;default:console.warn("THREE.Quaternion: .setFromEuler() encountered an unknown order: "+o)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){let i=t/2,s=Math.sin(i);return this._x=e.x*s,this._y=e.y*s,this._z=e.z*s,this._w=Math.cos(i),this._onChangeCallback(),this}setFromRotationMatrix(e){let t=e.elements,i=t[0],s=t[4],r=t[8],o=t[1],a=t[5],l=t[9],c=t[2],h=t[6],u=t[10],f=i+a+u;if(f>0){let d=.5/Math.sqrt(f+1);this._w=.25/d,this._x=(h-l)*d,this._y=(r-c)*d,this._z=(o-s)*d}else if(i>a&&i>u){let d=2*Math.sqrt(1+i-a-u);this._w=(h-l)/d,this._x=.25*d,this._y=(s+o)/d,this._z=(r+c)/d}else if(a>u){let d=2*Math.sqrt(1+a-i-u);this._w=(r-c)/d,this._x=(s+o)/d,this._y=.25*d,this._z=(l+h)/d}else{let d=2*Math.sqrt(1+u-i-a);this._w=(o-s)/d,this._x=(r+c)/d,this._y=(l+h)/d,this._z=.25*d}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let i=e.dot(t)+1;return i<Number.EPSILON?(i=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=i):(this._x=0,this._y=-e.z,this._z=e.y,this._w=i)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=i),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs($t(this.dot(e),-1,1)))}rotateTowards(e,t){let i=this.angleTo(e);if(i===0)return this;let s=Math.min(1,t/i);return this.slerp(e,s),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x=this._x*e,this._y=this._y*e,this._z=this._z*e,this._w=this._w*e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){let i=e._x,s=e._y,r=e._z,o=e._w,a=t._x,l=t._y,c=t._z,h=t._w;return this._x=i*h+o*a+s*c-r*l,this._y=s*h+o*l+r*a-i*c,this._z=r*h+o*c+i*l-s*a,this._w=o*h-i*a-s*l-r*c,this._onChangeCallback(),this}slerp(e,t){if(t===0)return this;if(t===1)return this.copy(e);let i=this._x,s=this._y,r=this._z,o=this._w,a=o*e._w+i*e._x+s*e._y+r*e._z;if(a<0?(this._w=-e._w,this._x=-e._x,this._y=-e._y,this._z=-e._z,a=-a):this.copy(e),a>=1)return this._w=o,this._x=i,this._y=s,this._z=r,this;let l=1-a*a;if(l<=Number.EPSILON){let d=1-t;return this._w=d*o+t*this._w,this._x=d*i+t*this._x,this._y=d*s+t*this._y,this._z=d*r+t*this._z,this.normalize(),this}let c=Math.sqrt(l),h=Math.atan2(c,a),u=Math.sin((1-t)*h)/c,f=Math.sin(t*h)/c;return this._w=o*u+this._w*f,this._x=i*u+this._x*f,this._y=s*u+this._y*f,this._z=r*u+this._z*f,this._onChangeCallback(),this}slerpQuaternions(e,t,i){return this.copy(e).slerp(t,i)}random(){let e=Math.random(),t=Math.sqrt(1-e),i=Math.sqrt(e),s=2*Math.PI*Math.random(),r=2*Math.PI*Math.random();return this.set(t*Math.cos(s),i*Math.sin(r),i*Math.cos(r),t*Math.sin(s))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},v=class n{constructor(e=0,t=0,i=0){n.prototype.isVector3=!0,this.x=e,this.y=t,this.z=i}set(e,t,i){return i===void 0&&(i=this.z),this.x=e,this.y=t,this.z=i,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(hd.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(hd.setFromAxisAngle(e,t))}applyMatrix3(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[3]*i+r[6]*s,this.y=r[1]*t+r[4]*i+r[7]*s,this.z=r[2]*t+r[5]*i+r[8]*s,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=e.elements,o=1/(r[3]*t+r[7]*i+r[11]*s+r[15]);return this.x=(r[0]*t+r[4]*i+r[8]*s+r[12])*o,this.y=(r[1]*t+r[5]*i+r[9]*s+r[13])*o,this.z=(r[2]*t+r[6]*i+r[10]*s+r[14])*o,this}applyQuaternion(e){let t=this.x,i=this.y,s=this.z,r=e.x,o=e.y,a=e.z,l=e.w,c=2*(o*s-a*i),h=2*(a*t-r*s),u=2*(r*i-o*t);return this.x=t+l*c+o*u-a*h,this.y=i+l*h+a*c-r*u,this.z=s+l*u+r*h-o*c,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[4]*i+r[8]*s,this.y=r[1]*t+r[5]*i+r[9]*s,this.z=r[2]*t+r[6]*i+r[10]*s,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this.z=Math.max(e.z,Math.min(t.z,this.z)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this.z=Math.max(e,Math.min(t,this.z)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){let i=e.x,s=e.y,r=e.z,o=t.x,a=t.y,l=t.z;return this.x=s*l-r*a,this.y=r*o-i*l,this.z=i*a-s*o,this}projectOnVector(e){let t=e.lengthSq();if(t===0)return this.set(0,0,0);let i=e.dot(this)/t;return this.copy(e).multiplyScalar(i)}projectOnPlane(e){return th.copy(this).projectOnVector(e),this.sub(th)}reflect(e){return this.sub(th.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos($t(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y,s=this.z-e.z;return t*t+i*i+s*s}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,i){let s=Math.sin(t)*e;return this.x=s*Math.sin(i),this.y=Math.cos(t)*e,this.z=s*Math.cos(i),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,i){return this.x=e*Math.sin(t),this.y=i,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){let t=this.setFromMatrixColumn(e,0).length(),i=this.setFromMatrixColumn(e,1).length(),s=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=i,this.z=s,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let e=(Math.random()-.5)*2,t=Math.random()*Math.PI*2,i=Math.sqrt(1-e**2);return this.x=i*Math.cos(t),this.y=i*Math.sin(t),this.z=e,this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}},th=new v,hd=new tn,Li=class{constructor(e=new v(1/0,1/0,1/0),t=new v(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t+=3)this.expandByPoint(fi.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,i=e.count;t<i;t++)this.expandByPoint(fi.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){let i=fi.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(i),this.max.copy(e).add(i),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);let i=e.geometry;if(i!==void 0){let r=i.getAttribute("position");if(t===!0&&r!==void 0&&e.isInstancedMesh!==!0)for(let o=0,a=r.count;o<a;o++)e.isMesh===!0?e.getVertexPosition(o,fi):fi.fromBufferAttribute(r,o),fi.applyMatrix4(e.matrixWorld),this.expandByPoint(fi);else e.boundingBox!==void 0?(e.boundingBox===null&&e.computeBoundingBox(),Oa.copy(e.boundingBox)):(i.boundingBox===null&&i.computeBoundingBox(),Oa.copy(i.boundingBox)),Oa.applyMatrix4(e.matrixWorld),this.union(Oa)}let s=e.children;for(let r=0,o=s.length;r<o;r++)this.expandByObject(s[r],t);return this}containsPoint(e){return!(e.x<this.min.x||e.x>this.max.x||e.y<this.min.y||e.y>this.max.y||e.z<this.min.z||e.z>this.max.z)}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return!(e.max.x<this.min.x||e.min.x>this.max.x||e.max.y<this.min.y||e.min.y>this.max.y||e.max.z<this.min.z||e.min.z>this.max.z)}intersectsSphere(e){return this.clampPoint(e.center,fi),fi.distanceToSquared(e.center)<=e.radius*e.radius}intersectsPlane(e){let t,i;return e.normal.x>0?(t=e.normal.x*this.min.x,i=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,i=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,i+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,i+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,i+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,i+=e.normal.z*this.min.z),t<=-e.constant&&i>=-e.constant}intersectsTriangle(e){if(this.isEmpty())return!1;this.getCenter(wo),Fa.subVectors(this.max,wo),gr.subVectors(e.a,wo),yr.subVectors(e.b,wo),_r.subVectors(e.c,wo),ss.subVectors(yr,gr),rs.subVectors(_r,yr),Os.subVectors(gr,_r);let t=[0,-ss.z,ss.y,0,-rs.z,rs.y,0,-Os.z,Os.y,ss.z,0,-ss.x,rs.z,0,-rs.x,Os.z,0,-Os.x,-ss.y,ss.x,0,-rs.y,rs.x,0,-Os.y,Os.x,0];return!nh(t,gr,yr,_r,Fa)||(t=[1,0,0,0,1,0,0,0,1],!nh(t,gr,yr,_r,Fa))?!1:(ka.crossVectors(ss,rs),t=[ka.x,ka.y,ka.z],nh(t,gr,yr,_r,Fa))}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,fi).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize(fi).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()?this:(Hi[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),Hi[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),Hi[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),Hi[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),Hi[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),Hi[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),Hi[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),Hi[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(Hi),this)}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}},Hi=[new v,new v,new v,new v,new v,new v,new v,new v],fi=new v,Oa=new Li,gr=new v,yr=new v,_r=new v,ss=new v,rs=new v,Os=new v,wo=new v,Fa=new v,ka=new v,Fs=new v;function nh(n,e,t,i,s){for(let r=0,o=n.length-3;r<=o;r+=3){Fs.fromArray(n,r);let a=s.x*Math.abs(Fs.x)+s.y*Math.abs(Fs.y)+s.z*Math.abs(Fs.z),l=e.dot(Fs),c=t.dot(Fs),h=i.dot(Fs);if(Math.max(-Math.max(l,c,h),Math.min(l,c,h))>a)return!1}return!0}var vg=new Li,Ao=new v,ih=new v,gs=class{constructor(e=new v,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){let i=this.center;t!==void 0?i.copy(t):vg.setFromPoints(e).getCenter(i);let s=0;for(let r=0,o=e.length;r<o;r++)s=Math.max(s,i.distanceToSquared(e[r]));return this.radius=Math.sqrt(s),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){let t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){let i=this.center.distanceToSquared(e);return t.copy(e),i>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius=this.radius*e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;Ao.subVectors(e,this.center);let t=Ao.lengthSq();if(t>this.radius*this.radius){let i=Math.sqrt(t),s=(i-this.radius)*.5;this.center.addScaledVector(Ao,s/i),this.radius+=s}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(ih.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint(Ao.copy(e.center).add(ih)),this.expandByPoint(Ao.copy(e.center).sub(ih))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}},Vi=new v,sh=new v,Ba=new v,os=new v,rh=new v,Ha=new v,oh=new v,Zs=class{constructor(e=new v,t=new v(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,Vi)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);let i=t.dot(this.direction);return i<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,i)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){let t=Vi.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):(Vi.copy(this.origin).addScaledVector(this.direction,t),Vi.distanceToSquared(e))}distanceSqToSegment(e,t,i,s){sh.copy(e).add(t).multiplyScalar(.5),Ba.copy(t).sub(e).normalize(),os.copy(this.origin).sub(sh);let r=e.distanceTo(t)*.5,o=-this.direction.dot(Ba),a=os.dot(this.direction),l=-os.dot(Ba),c=os.lengthSq(),h=Math.abs(1-o*o),u,f,d,g;if(h>0)if(u=o*l-a,f=o*a-l,g=r*h,u>=0)if(f>=-g)if(f<=g){let y=1/h;u*=y,f*=y,d=u*(u+o*f+2*a)+f*(o*u+f+2*l)+c}else f=r,u=Math.max(0,-(o*f+a)),d=-u*u+f*(f+2*l)+c;else f=-r,u=Math.max(0,-(o*f+a)),d=-u*u+f*(f+2*l)+c;else f<=-g?(u=Math.max(0,-(-o*r+a)),f=u>0?-r:Math.min(Math.max(-r,-l),r),d=-u*u+f*(f+2*l)+c):f<=g?(u=0,f=Math.min(Math.max(-r,-l),r),d=f*(f+2*l)+c):(u=Math.max(0,-(o*r+a)),f=u>0?r:Math.min(Math.max(-r,-l),r),d=-u*u+f*(f+2*l)+c);else f=o>0?-r:r,u=Math.max(0,-(o*f+a)),d=-u*u+f*(f+2*l)+c;return i&&i.copy(this.origin).addScaledVector(this.direction,u),s&&s.copy(sh).addScaledVector(Ba,f),d}intersectSphere(e,t){Vi.subVectors(e.center,this.origin);let i=Vi.dot(this.direction),s=Vi.dot(Vi)-i*i,r=e.radius*e.radius;if(s>r)return null;let o=Math.sqrt(r-s),a=i-o,l=i+o;return l<0?null:a<0?this.at(l,t):this.at(a,t)}intersectsSphere(e){return this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){let t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;let i=-(this.origin.dot(e.normal)+e.constant)/t;return i>=0?i:null}intersectPlane(e,t){let i=this.distanceToPlane(e);return i===null?null:this.at(i,t)}intersectsPlane(e){let t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let i,s,r,o,a,l,c=1/this.direction.x,h=1/this.direction.y,u=1/this.direction.z,f=this.origin;return c>=0?(i=(e.min.x-f.x)*c,s=(e.max.x-f.x)*c):(i=(e.max.x-f.x)*c,s=(e.min.x-f.x)*c),h>=0?(r=(e.min.y-f.y)*h,o=(e.max.y-f.y)*h):(r=(e.max.y-f.y)*h,o=(e.min.y-f.y)*h),i>o||r>s||((r>i||isNaN(i))&&(i=r),(o<s||isNaN(s))&&(s=o),u>=0?(a=(e.min.z-f.z)*u,l=(e.max.z-f.z)*u):(a=(e.max.z-f.z)*u,l=(e.min.z-f.z)*u),i>l||a>s)||((a>i||i!==i)&&(i=a),(l<s||s!==s)&&(s=l),s<0)?null:this.at(i>=0?i:s,t)}intersectsBox(e){return this.intersectBox(e,Vi)!==null}intersectTriangle(e,t,i,s,r){rh.subVectors(t,e),Ha.subVectors(i,e),oh.crossVectors(rh,Ha);let o=this.direction.dot(oh),a;if(o>0){if(s)return null;a=1}else if(o<0)a=-1,o=-o;else return null;os.subVectors(this.origin,e);let l=a*this.direction.dot(Ha.crossVectors(os,Ha));if(l<0)return null;let c=a*this.direction.dot(rh.cross(os));if(c<0||l+c>o)return null;let h=-a*os.dot(oh);return h<0?null:this.at(h/o,r)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},yt=class n{constructor(e,t,i,s,r,o,a,l,c,h,u,f,d,g,y,p){n.prototype.isMatrix4=!0,this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,a,l,c,h,u,f,d,g,y,p)}set(e,t,i,s,r,o,a,l,c,h,u,f,d,g,y,p){let m=this.elements;return m[0]=e,m[4]=t,m[8]=i,m[12]=s,m[1]=r,m[5]=o,m[9]=a,m[13]=l,m[2]=c,m[6]=h,m[10]=u,m[14]=f,m[3]=d,m[7]=g,m[11]=y,m[15]=p,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new n().fromArray(this.elements)}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],t[9]=i[9],t[10]=i[10],t[11]=i[11],t[12]=i[12],t[13]=i[13],t[14]=i[14],t[15]=i[15],this}copyPosition(e){let t=this.elements,i=e.elements;return t[12]=i[12],t[13]=i[13],t[14]=i[14],this}setFromMatrix3(e){let t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,i){return e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),i.setFromMatrixColumn(this,2),this}makeBasis(e,t,i){return this.set(e.x,t.x,i.x,0,e.y,t.y,i.y,0,e.z,t.z,i.z,0,0,0,0,1),this}extractRotation(e){let t=this.elements,i=e.elements,s=1/vr.setFromMatrixColumn(e,0).length(),r=1/vr.setFromMatrixColumn(e,1).length(),o=1/vr.setFromMatrixColumn(e,2).length();return t[0]=i[0]*s,t[1]=i[1]*s,t[2]=i[2]*s,t[3]=0,t[4]=i[4]*r,t[5]=i[5]*r,t[6]=i[6]*r,t[7]=0,t[8]=i[8]*o,t[9]=i[9]*o,t[10]=i[10]*o,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){let t=this.elements,i=e.x,s=e.y,r=e.z,o=Math.cos(i),a=Math.sin(i),l=Math.cos(s),c=Math.sin(s),h=Math.cos(r),u=Math.sin(r);if(e.order==="XYZ"){let f=o*h,d=o*u,g=a*h,y=a*u;t[0]=l*h,t[4]=-l*u,t[8]=c,t[1]=d+g*c,t[5]=f-y*c,t[9]=-a*l,t[2]=y-f*c,t[6]=g+d*c,t[10]=o*l}else if(e.order==="YXZ"){let f=l*h,d=l*u,g=c*h,y=c*u;t[0]=f+y*a,t[4]=g*a-d,t[8]=o*c,t[1]=o*u,t[5]=o*h,t[9]=-a,t[2]=d*a-g,t[6]=y+f*a,t[10]=o*l}else if(e.order==="ZXY"){let f=l*h,d=l*u,g=c*h,y=c*u;t[0]=f-y*a,t[4]=-o*u,t[8]=g+d*a,t[1]=d+g*a,t[5]=o*h,t[9]=y-f*a,t[2]=-o*c,t[6]=a,t[10]=o*l}else if(e.order==="ZYX"){let f=o*h,d=o*u,g=a*h,y=a*u;t[0]=l*h,t[4]=g*c-d,t[8]=f*c+y,t[1]=l*u,t[5]=y*c+f,t[9]=d*c-g,t[2]=-c,t[6]=a*l,t[10]=o*l}else if(e.order==="YZX"){let f=o*l,d=o*c,g=a*l,y=a*c;t[0]=l*h,t[4]=y-f*u,t[8]=g*u+d,t[1]=u,t[5]=o*h,t[9]=-a*h,t[2]=-c*h,t[6]=d*u+g,t[10]=f-y*u}else if(e.order==="XZY"){let f=o*l,d=o*c,g=a*l,y=a*c;t[0]=l*h,t[4]=-u,t[8]=c*h,t[1]=f*u+y,t[5]=o*h,t[9]=d*u-g,t[2]=g*u-d,t[6]=a*h,t[10]=y*u+f}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(xg,e,bg)}lookAt(e,t,i){let s=this.elements;return Fn.subVectors(e,t),Fn.lengthSq()===0&&(Fn.z=1),Fn.normalize(),as.crossVectors(i,Fn),as.lengthSq()===0&&(Math.abs(i.z)===1?Fn.x+=1e-4:Fn.z+=1e-4,Fn.normalize(),as.crossVectors(i,Fn)),as.normalize(),Va.crossVectors(Fn,as),s[0]=as.x,s[4]=Va.x,s[8]=Fn.x,s[1]=as.y,s[5]=Va.y,s[9]=Fn.y,s[2]=as.z,s[6]=Va.z,s[10]=Fn.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],a=i[4],l=i[8],c=i[12],h=i[1],u=i[5],f=i[9],d=i[13],g=i[2],y=i[6],p=i[10],m=i[14],x=i[3],_=i[7],M=i[11],D=i[15],P=s[0],A=s[4],F=s[8],E=s[12],b=s[1],L=s[5],I=s[9],V=s[13],T=s[2],N=s[6],H=s[10],q=s[14],Q=s[3],$=s[7],se=s[11],ae=s[15];return r[0]=o*P+a*b+l*T+c*Q,r[4]=o*A+a*L+l*N+c*$,r[8]=o*F+a*I+l*H+c*se,r[12]=o*E+a*V+l*q+c*ae,r[1]=h*P+u*b+f*T+d*Q,r[5]=h*A+u*L+f*N+d*$,r[9]=h*F+u*I+f*H+d*se,r[13]=h*E+u*V+f*q+d*ae,r[2]=g*P+y*b+p*T+m*Q,r[6]=g*A+y*L+p*N+m*$,r[10]=g*F+y*I+p*H+m*se,r[14]=g*E+y*V+p*q+m*ae,r[3]=x*P+_*b+M*T+D*Q,r[7]=x*A+_*L+M*N+D*$,r[11]=x*F+_*I+M*H+D*se,r[15]=x*E+_*V+M*q+D*ae,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[4],s=e[8],r=e[12],o=e[1],a=e[5],l=e[9],c=e[13],h=e[2],u=e[6],f=e[10],d=e[14],g=e[3],y=e[7],p=e[11],m=e[15];return g*(+r*l*u-s*c*u-r*a*f+i*c*f+s*a*d-i*l*d)+y*(+t*l*d-t*c*f+r*o*f-s*o*d+s*c*h-r*l*h)+p*(+t*c*u-t*a*d-r*o*u+i*o*d+r*a*h-i*c*h)+m*(-s*a*h-t*l*u+t*a*f+s*o*u-i*o*f+i*l*h)}transpose(){let e=this.elements,t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,i){let s=this.elements;return e.isVector3?(s[12]=e.x,s[13]=e.y,s[14]=e.z):(s[12]=e,s[13]=t,s[14]=i),this}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8],u=e[9],f=e[10],d=e[11],g=e[12],y=e[13],p=e[14],m=e[15],x=u*p*c-y*f*c+y*l*d-a*p*d-u*l*m+a*f*m,_=g*f*c-h*p*c-g*l*d+o*p*d+h*l*m-o*f*m,M=h*y*c-g*u*c+g*a*d-o*y*d-h*a*m+o*u*m,D=g*u*l-h*y*l-g*a*f+o*y*f+h*a*p-o*u*p,P=t*x+i*_+s*M+r*D;if(P===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let A=1/P;return e[0]=x*A,e[1]=(y*f*r-u*p*r-y*s*d+i*p*d+u*s*m-i*f*m)*A,e[2]=(a*p*r-y*l*r+y*s*c-i*p*c-a*s*m+i*l*m)*A,e[3]=(u*l*r-a*f*r-u*s*c+i*f*c+a*s*d-i*l*d)*A,e[4]=_*A,e[5]=(h*p*r-g*f*r+g*s*d-t*p*d-h*s*m+t*f*m)*A,e[6]=(g*l*r-o*p*r-g*s*c+t*p*c+o*s*m-t*l*m)*A,e[7]=(o*f*r-h*l*r+h*s*c-t*f*c-o*s*d+t*l*d)*A,e[8]=M*A,e[9]=(g*u*r-h*y*r-g*i*d+t*y*d+h*i*m-t*u*m)*A,e[10]=(o*y*r-g*a*r+g*i*c-t*y*c-o*i*m+t*a*m)*A,e[11]=(h*a*r-o*u*r-h*i*c+t*u*c+o*i*d-t*a*d)*A,e[12]=D*A,e[13]=(h*y*s-g*u*s+g*i*f-t*y*f-h*i*p+t*u*p)*A,e[14]=(g*a*s-o*y*s-g*i*l+t*y*l+o*i*p-t*a*p)*A,e[15]=(o*u*s-h*a*s+h*i*l-t*u*l-o*i*f+t*a*f)*A,this}scale(e){let t=this.elements,i=e.x,s=e.y,r=e.z;return t[0]*=i,t[4]*=s,t[8]*=r,t[1]*=i,t[5]*=s,t[9]*=r,t[2]*=i,t[6]*=s,t[10]*=r,t[3]*=i,t[7]*=s,t[11]*=r,this}getMaxScaleOnAxis(){let e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],i=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],s=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,i,s))}makeTranslation(e,t,i){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,i,0,0,0,1),this}makeRotationX(e){let t=Math.cos(e),i=Math.sin(e);return this.set(1,0,0,0,0,t,-i,0,0,i,t,0,0,0,0,1),this}makeRotationY(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,0,i,0,0,1,0,0,-i,0,t,0,0,0,0,1),this}makeRotationZ(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,0,i,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){let i=Math.cos(t),s=Math.sin(t),r=1-i,o=e.x,a=e.y,l=e.z,c=r*o,h=r*a;return this.set(c*o+i,c*a-s*l,c*l+s*a,0,c*a+s*l,h*a+i,h*l-s*o,0,c*l-s*a,h*l+s*o,r*l*l+i,0,0,0,0,1),this}makeScale(e,t,i){return this.set(e,0,0,0,0,t,0,0,0,0,i,0,0,0,0,1),this}makeShear(e,t,i,s,r,o){return this.set(1,i,r,0,e,1,o,0,t,s,1,0,0,0,0,1),this}compose(e,t,i){let s=this.elements,r=t._x,o=t._y,a=t._z,l=t._w,c=r+r,h=o+o,u=a+a,f=r*c,d=r*h,g=r*u,y=o*h,p=o*u,m=a*u,x=l*c,_=l*h,M=l*u,D=i.x,P=i.y,A=i.z;return s[0]=(1-(y+m))*D,s[1]=(d+M)*D,s[2]=(g-_)*D,s[3]=0,s[4]=(d-M)*P,s[5]=(1-(f+m))*P,s[6]=(p+x)*P,s[7]=0,s[8]=(g+_)*A,s[9]=(p-x)*A,s[10]=(1-(f+y))*A,s[11]=0,s[12]=e.x,s[13]=e.y,s[14]=e.z,s[15]=1,this}decompose(e,t,i){let s=this.elements,r=vr.set(s[0],s[1],s[2]).length(),o=vr.set(s[4],s[5],s[6]).length(),a=vr.set(s[8],s[9],s[10]).length();this.determinant()<0&&(r=-r),e.x=s[12],e.y=s[13],e.z=s[14],di.copy(this);let c=1/r,h=1/o,u=1/a;return di.elements[0]*=c,di.elements[1]*=c,di.elements[2]*=c,di.elements[4]*=h,di.elements[5]*=h,di.elements[6]*=h,di.elements[8]*=u,di.elements[9]*=u,di.elements[10]*=u,t.setFromRotationMatrix(di),i.x=r,i.y=o,i.z=a,this}makePerspective(e,t,i,s,r,o,a=Yi){let l=this.elements,c=2*r/(t-e),h=2*r/(i-s),u=(t+e)/(t-e),f=(i+s)/(i-s),d,g;if(a===Yi)d=-(o+r)/(o-r),g=-2*o*r/(o-r);else if(a===_l)d=-o/(o-r),g=-o*r/(o-r);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+a);return l[0]=c,l[4]=0,l[8]=u,l[12]=0,l[1]=0,l[5]=h,l[9]=f,l[13]=0,l[2]=0,l[6]=0,l[10]=d,l[14]=g,l[3]=0,l[7]=0,l[11]=-1,l[15]=0,this}makeOrthographic(e,t,i,s,r,o,a=Yi){let l=this.elements,c=1/(t-e),h=1/(i-s),u=1/(o-r),f=(t+e)*c,d=(i+s)*h,g,y;if(a===Yi)g=(o+r)*u,y=-2*u;else if(a===_l)g=r*u,y=-1*u;else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+a);return l[0]=2*c,l[4]=0,l[8]=0,l[12]=-f,l[1]=0,l[5]=2*h,l[9]=0,l[13]=-d,l[2]=0,l[6]=0,l[10]=y,l[14]=-g,l[3]=0,l[7]=0,l[11]=0,l[15]=1,this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<16;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<16;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e[t+9]=i[9],e[t+10]=i[10],e[t+11]=i[11],e[t+12]=i[12],e[t+13]=i[13],e[t+14]=i[14],e[t+15]=i[15],e}},vr=new v,di=new yt,xg=new v(0,0,0),bg=new v(1,1,1),as=new v,Va=new v,Fn=new v,ud=new yt,fd=new tn,Sl=class n{constructor(e=0,t=0,i=0,s=n.DEFAULT_ORDER){this.isEuler=!0,this._x=e,this._y=t,this._z=i,this._order=s}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,i,s=this._order){return this._x=e,this._y=t,this._z=i,this._order=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,i=!0){let s=e.elements,r=s[0],o=s[4],a=s[8],l=s[1],c=s[5],h=s[9],u=s[2],f=s[6],d=s[10];switch(t){case"XYZ":this._y=Math.asin($t(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(-h,d),this._z=Math.atan2(-o,r)):(this._x=Math.atan2(f,c),this._z=0);break;case"YXZ":this._x=Math.asin(-$t(h,-1,1)),Math.abs(h)<.9999999?(this._y=Math.atan2(a,d),this._z=Math.atan2(l,c)):(this._y=Math.atan2(-u,r),this._z=0);break;case"ZXY":this._x=Math.asin($t(f,-1,1)),Math.abs(f)<.9999999?(this._y=Math.atan2(-u,d),this._z=Math.atan2(-o,c)):(this._y=0,this._z=Math.atan2(l,r));break;case"ZYX":this._y=Math.asin(-$t(u,-1,1)),Math.abs(u)<.9999999?(this._x=Math.atan2(f,d),this._z=Math.atan2(l,r)):(this._x=0,this._z=Math.atan2(-o,c));break;case"YZX":this._z=Math.asin($t(l,-1,1)),Math.abs(l)<.9999999?(this._x=Math.atan2(-h,c),this._y=Math.atan2(-u,r)):(this._x=0,this._y=Math.atan2(a,d));break;case"XZY":this._z=Math.asin(-$t(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(f,c),this._y=Math.atan2(a,r)):(this._x=Math.atan2(-h,d),this._y=0);break;default:console.warn("THREE.Euler: .setFromRotationMatrix() encountered an unknown order: "+t)}return this._order=t,i===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,i){return ud.makeRotationFromQuaternion(e),this.setFromRotationMatrix(ud,t,i)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return fd.setFromEuler(this),this.setFromQuaternion(fd,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};Sl.DEFAULT_ORDER="XYZ";var Go=class{constructor(){this.mask=1}set(e){this.mask=(1<<e|0)>>>0}enable(e){this.mask|=1<<e|0}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e|0}disable(e){this.mask&=~(1<<e|0)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return(this.mask&(1<<e|0))!==0}},Mg=0,dd=new v,xr=new tn,Gi=new yt,Ga=new v,Ro=new v,Eg=new v,Sg=new tn,pd=new v(1,0,0),md=new v(0,1,0),gd=new v(0,0,1),Tg={type:"added"},wg={type:"removed"},fn=class n extends Ii{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:Mg++}),this.uuid=Ri(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=n.DEFAULT_UP.clone();let e=new v,t=new Sl,i=new tn,s=new v(1,1,1);function r(){i.setFromEuler(t,!1)}function o(){t.setFromQuaternion(i,void 0,!1)}t._onChange(r),i._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:e},rotation:{configurable:!0,enumerable:!0,value:t},quaternion:{configurable:!0,enumerable:!0,value:i},scale:{configurable:!0,enumerable:!0,value:s},modelViewMatrix:{value:new yt},normalMatrix:{value:new ut}}),this.matrix=new yt,this.matrixWorld=new yt,this.matrixAutoUpdate=n.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=n.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new Go,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.userData={}}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return xr.setFromAxisAngle(e,t),this.quaternion.multiply(xr),this}rotateOnWorldAxis(e,t){return xr.setFromAxisAngle(e,t),this.quaternion.premultiply(xr),this}rotateX(e){return this.rotateOnAxis(pd,e)}rotateY(e){return this.rotateOnAxis(md,e)}rotateZ(e){return this.rotateOnAxis(gd,e)}translateOnAxis(e,t){return dd.copy(e).applyQuaternion(this.quaternion),this.position.add(dd.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis(pd,e)}translateY(e){return this.translateOnAxis(md,e)}translateZ(e){return this.translateOnAxis(gd,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(Gi.copy(this.matrixWorld).invert())}lookAt(e,t,i){e.isVector3?Ga.copy(e):Ga.set(e,t,i);let s=this.parent;this.updateWorldMatrix(!0,!1),Ro.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?Gi.lookAt(Ro,Ga,this.up):Gi.lookAt(Ga,Ro,this.up),this.quaternion.setFromRotationMatrix(Gi),s&&(Gi.extractRotation(s.matrixWorld),xr.setFromRotationMatrix(Gi),this.quaternion.premultiply(xr.invert()))}add(e){if(arguments.length>1){for(let t=0;t<arguments.length;t++)this.add(arguments[t]);return this}return e===this?(console.error("THREE.Object3D.add: object can't be added as a child of itself.",e),this):(e&&e.isObject3D?(e.parent!==null&&e.parent.remove(e),e.parent=this,this.children.push(e),e.dispatchEvent(Tg)):console.error("THREE.Object3D.add: object not an instance of THREE.Object3D.",e),this)}remove(e){if(arguments.length>1){for(let i=0;i<arguments.length;i++)this.remove(arguments[i]);return this}let t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(wg)),this}removeFromParent(){let e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),Gi.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),Gi.multiply(e.parent.matrixWorld)),e.applyMatrix4(Gi),this.add(e),e.updateWorldMatrix(!1,!0),this}getObjectById(e){return this.getObjectByProperty("id",e)}getObjectByName(e){return this.getObjectByProperty("name",e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let i=0,s=this.children.length;i<s;i++){let o=this.children[i].getObjectByProperty(e,t);if(o!==void 0)return o}}getObjectsByProperty(e,t,i=[]){this[e]===t&&i.push(this);let s=this.children;for(let r=0,o=s.length;r<o;r++)s[r].getObjectsByProperty(e,t,i);return i}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(Ro,e,Eg),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(Ro,Sg,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);let t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}traverse(e){e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverseVisible(e)}traverseAncestors(e){let t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale),this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix),this.matrixWorldNeedsUpdate=!1,e=!0);let t=this.children;for(let i=0,s=t.length;i<s;i++){let r=t[i];(r.matrixWorldAutoUpdate===!0||e===!0)&&r.updateMatrixWorld(e)}}updateWorldMatrix(e,t){let i=this.parent;if(e===!0&&i!==null&&i.matrixWorldAutoUpdate===!0&&i.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix),t===!0){let s=this.children;for(let r=0,o=s.length;r<o;r++){let a=s[r];a.matrixWorldAutoUpdate===!0&&a.updateWorldMatrix(!1,!0)}}}toJSON(e){let t=e===void 0||typeof e=="string",i={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},i.metadata={version:4.6,type:"Object",generator:"Object3D.toJSON"});let s={};s.uuid=this.uuid,s.type=this.type,this.name!==""&&(s.name=this.name),this.castShadow===!0&&(s.castShadow=!0),this.receiveShadow===!0&&(s.receiveShadow=!0),this.visible===!1&&(s.visible=!1),this.frustumCulled===!1&&(s.frustumCulled=!1),this.renderOrder!==0&&(s.renderOrder=this.renderOrder),Object.keys(this.userData).length>0&&(s.userData=this.userData),s.layers=this.layers.mask,s.matrix=this.matrix.toArray(),s.up=this.up.toArray(),this.matrixAutoUpdate===!1&&(s.matrixAutoUpdate=!1),this.isInstancedMesh&&(s.type="InstancedMesh",s.count=this.count,s.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(s.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(s.type="BatchedMesh",s.perObjectFrustumCulled=this.perObjectFrustumCulled,s.sortObjects=this.sortObjects,s.drawRanges=this._drawRanges,s.reservedRanges=this._reservedRanges,s.visibility=this._visibility,s.active=this._active,s.bounds=this._bounds.map(a=>({boxInitialized:a.boxInitialized,boxMin:a.box.min.toArray(),boxMax:a.box.max.toArray(),sphereInitialized:a.sphereInitialized,sphereRadius:a.sphere.radius,sphereCenter:a.sphere.center.toArray()})),s.maxGeometryCount=this._maxGeometryCount,s.maxVertexCount=this._maxVertexCount,s.maxIndexCount=this._maxIndexCount,s.geometryInitialized=this._geometryInitialized,s.geometryCount=this._geometryCount,s.matricesTexture=this._matricesTexture.toJSON(e),this.boundingSphere!==null&&(s.boundingSphere={center:s.boundingSphere.center.toArray(),radius:s.boundingSphere.radius}),this.boundingBox!==null&&(s.boundingBox={min:s.boundingBox.min.toArray(),max:s.boundingBox.max.toArray()}));function r(a,l){return a[l.uuid]===void 0&&(a[l.uuid]=l.toJSON(e)),l.uuid}if(this.isScene)this.background&&(this.background.isColor?s.background=this.background.toJSON():this.background.isTexture&&(s.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(s.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){s.geometry=r(e.geometries,this.geometry);let a=this.geometry.parameters;if(a!==void 0&&a.shapes!==void 0){let l=a.shapes;if(Array.isArray(l))for(let c=0,h=l.length;c<h;c++){let u=l[c];r(e.shapes,u)}else r(e.shapes,l)}}if(this.isSkinnedMesh&&(s.bindMode=this.bindMode,s.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(r(e.skeletons,this.skeleton),s.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){let a=[];for(let l=0,c=this.material.length;l<c;l++)a.push(r(e.materials,this.material[l]));s.material=a}else s.material=r(e.materials,this.material);if(this.children.length>0){s.children=[];for(let a=0;a<this.children.length;a++)s.children.push(this.children[a].toJSON(e).object)}if(this.animations.length>0){s.animations=[];for(let a=0;a<this.animations.length;a++){let l=this.animations[a];s.animations.push(r(e.animations,l))}}if(t){let a=o(e.geometries),l=o(e.materials),c=o(e.textures),h=o(e.images),u=o(e.shapes),f=o(e.skeletons),d=o(e.animations),g=o(e.nodes);a.length>0&&(i.geometries=a),l.length>0&&(i.materials=l),c.length>0&&(i.textures=c),h.length>0&&(i.images=h),u.length>0&&(i.shapes=u),f.length>0&&(i.skeletons=f),d.length>0&&(i.animations=d),g.length>0&&(i.nodes=g)}return i.object=s,i;function o(a){let l=[];for(let c in a){let h=a[c];delete h.metadata,l.push(h)}return l}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let i=0;i<e.children.length;i++){let s=e.children[i];this.add(s.clone())}return this}};fn.DEFAULT_UP=new v(0,1,0);fn.DEFAULT_MATRIX_AUTO_UPDATE=!0;fn.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;var pi=new v,Wi=new v,ah=new v,Xi=new v,br=new v,Mr=new v,yd=new v,lh=new v,ch=new v,hh=new v,Wa=!1,Ws=class n{constructor(e=new v,t=new v,i=new v){this.a=e,this.b=t,this.c=i}static getNormal(e,t,i,s){s.subVectors(i,t),pi.subVectors(e,t),s.cross(pi);let r=s.lengthSq();return r>0?s.multiplyScalar(1/Math.sqrt(r)):s.set(0,0,0)}static getBarycoord(e,t,i,s,r){pi.subVectors(s,t),Wi.subVectors(i,t),ah.subVectors(e,t);let o=pi.dot(pi),a=pi.dot(Wi),l=pi.dot(ah),c=Wi.dot(Wi),h=Wi.dot(ah),u=o*c-a*a;if(u===0)return r.set(0,0,0),null;let f=1/u,d=(c*l-a*h)*f,g=(o*h-a*l)*f;return r.set(1-d-g,g,d)}static containsPoint(e,t,i,s){return this.getBarycoord(e,t,i,s,Xi)===null?!1:Xi.x>=0&&Xi.y>=0&&Xi.x+Xi.y<=1}static getUV(e,t,i,s,r,o,a,l){return Wa===!1&&(console.warn("THREE.Triangle.getUV() has been renamed to THREE.Triangle.getInterpolation()."),Wa=!0),this.getInterpolation(e,t,i,s,r,o,a,l)}static getInterpolation(e,t,i,s,r,o,a,l){return this.getBarycoord(e,t,i,s,Xi)===null?(l.x=0,l.y=0,"z"in l&&(l.z=0),"w"in l&&(l.w=0),null):(l.setScalar(0),l.addScaledVector(r,Xi.x),l.addScaledVector(o,Xi.y),l.addScaledVector(a,Xi.z),l)}static isFrontFacing(e,t,i,s){return pi.subVectors(i,t),Wi.subVectors(e,t),pi.cross(Wi).dot(s)<0}set(e,t,i){return this.a.copy(e),this.b.copy(t),this.c.copy(i),this}setFromPointsAndIndices(e,t,i,s){return this.a.copy(e[t]),this.b.copy(e[i]),this.c.copy(e[s]),this}setFromAttributeAndIndices(e,t,i,s){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,i),this.c.fromBufferAttribute(e,s),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return pi.subVectors(this.c,this.b),Wi.subVectors(this.a,this.b),pi.cross(Wi).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(e){return n.getNormal(this.a,this.b,this.c,e)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(e,t){return n.getBarycoord(e,this.a,this.b,this.c,t)}getUV(e,t,i,s,r){return Wa===!1&&(console.warn("THREE.Triangle.getUV() has been renamed to THREE.Triangle.getInterpolation()."),Wa=!0),n.getInterpolation(e,this.a,this.b,this.c,t,i,s,r)}getInterpolation(e,t,i,s,r){return n.getInterpolation(e,this.a,this.b,this.c,t,i,s,r)}containsPoint(e){return n.containsPoint(e,this.a,this.b,this.c)}isFrontFacing(e){return n.isFrontFacing(this.a,this.b,this.c,e)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){let i=this.a,s=this.b,r=this.c,o,a;br.subVectors(s,i),Mr.subVectors(r,i),lh.subVectors(e,i);let l=br.dot(lh),c=Mr.dot(lh);if(l<=0&&c<=0)return t.copy(i);ch.subVectors(e,s);let h=br.dot(ch),u=Mr.dot(ch);if(h>=0&&u<=h)return t.copy(s);let f=l*u-h*c;if(f<=0&&l>=0&&h<=0)return o=l/(l-h),t.copy(i).addScaledVector(br,o);hh.subVectors(e,r);let d=br.dot(hh),g=Mr.dot(hh);if(g>=0&&d<=g)return t.copy(r);let y=d*c-l*g;if(y<=0&&c>=0&&g<=0)return a=c/(c-g),t.copy(i).addScaledVector(Mr,a);let p=h*g-d*u;if(p<=0&&u-h>=0&&d-g>=0)return yd.subVectors(r,s),a=(u-h)/(u-h+(d-g)),t.copy(s).addScaledVector(yd,a);let m=1/(p+y+f);return o=y*m,a=f*m,t.copy(i).addScaledVector(br,o).addScaledVector(Mr,a)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}},_p={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},ls={h:0,s:0,l:0},Xa={h:0,s:0,l:0};function uh(n,e,t){return t<0&&(t+=1),t>1&&(t-=1),t<1/6?n+(e-n)*6*t:t<1/2?e:t<2/3?n+(e-n)*6*(2/3-t):n}var ge=class{constructor(e,t,i){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,i)}set(e,t,i){if(t===void 0&&i===void 0){let s=e;s&&s.isColor?this.copy(s):typeof s=="number"?this.setHex(s):typeof s=="string"&&this.setStyle(s)}else this.setRGB(e,t,i);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=Yt){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,Et.toWorkingColorSpace(this,t),this}setRGB(e,t,i,s=Et.workingColorSpace){return this.r=e,this.g=t,this.b=i,Et.toWorkingColorSpace(this,s),this}setHSL(e,t,i,s=Et.workingColorSpace){if(e=Tu(e,1),t=$t(t,0,1),i=$t(i,0,1),t===0)this.r=this.g=this.b=i;else{let r=i<=.5?i*(1+t):i+t-i*t,o=2*i-r;this.r=uh(o,r,e+1/3),this.g=uh(o,r,e),this.b=uh(o,r,e-1/3)}return Et.toWorkingColorSpace(this,s),this}setStyle(e,t=Yt){function i(r){r!==void 0&&parseFloat(r)<1&&console.warn("THREE.Color: Alpha component of "+e+" will be ignored.")}let s;if(s=/^(\w+)\(([^\)]*)\)/.exec(e)){let r,o=s[1],a=s[2];switch(o){case"rgb":case"rgba":if(r=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setRGB(Math.min(255,parseInt(r[1],10))/255,Math.min(255,parseInt(r[2],10))/255,Math.min(255,parseInt(r[3],10))/255,t);if(r=/^\s*(\d+)\%\s*,\s*(\d+)\%\s*,\s*(\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setRGB(Math.min(100,parseInt(r[1],10))/100,Math.min(100,parseInt(r[2],10))/100,Math.min(100,parseInt(r[3],10))/100,t);break;case"hsl":case"hsla":if(r=/^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\%\s*,\s*(\d*\.?\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setHSL(parseFloat(r[1])/360,parseFloat(r[2])/100,parseFloat(r[3])/100,t);break;default:console.warn("THREE.Color: Unknown color model "+e)}}else if(s=/^\#([A-Fa-f\d]+)$/.exec(e)){let r=s[1],o=r.length;if(o===3)return this.setRGB(parseInt(r.charAt(0),16)/15,parseInt(r.charAt(1),16)/15,parseInt(r.charAt(2),16)/15,t);if(o===6)return this.setHex(parseInt(r,16),t);console.warn("THREE.Color: Invalid hex color "+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=Yt){let i=_p[e.toLowerCase()];return i!==void 0?this.setHex(i,t):console.warn("THREE.Color: Unknown color "+e),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=Or(e.r),this.g=Or(e.g),this.b=Or(e.b),this}copyLinearToSRGB(e){return this.r=Qc(e.r),this.g=Qc(e.g),this.b=Qc(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=Yt){return Et.fromWorkingColorSpace(gn.copy(this),e),Math.round($t(gn.r*255,0,255))*65536+Math.round($t(gn.g*255,0,255))*256+Math.round($t(gn.b*255,0,255))}getHexString(e=Yt){return("000000"+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=Et.workingColorSpace){Et.fromWorkingColorSpace(gn.copy(this),t);let i=gn.r,s=gn.g,r=gn.b,o=Math.max(i,s,r),a=Math.min(i,s,r),l,c,h=(a+o)/2;if(a===o)l=0,c=0;else{let u=o-a;switch(c=h<=.5?u/(o+a):u/(2-o-a),o){case i:l=(s-r)/u+(s<r?6:0);break;case s:l=(r-i)/u+2;break;case r:l=(i-s)/u+4;break}l/=6}return e.h=l,e.s=c,e.l=h,e}getRGB(e,t=Et.workingColorSpace){return Et.fromWorkingColorSpace(gn.copy(this),t),e.r=gn.r,e.g=gn.g,e.b=gn.b,e}getStyle(e=Yt){Et.fromWorkingColorSpace(gn.copy(this),e);let t=gn.r,i=gn.g,s=gn.b;return e!==Yt?`color(${e} ${t.toFixed(3)} ${i.toFixed(3)} ${s.toFixed(3)})`:`rgb(${Math.round(t*255)},${Math.round(i*255)},${Math.round(s*255)})`}offsetHSL(e,t,i){return this.getHSL(ls),this.setHSL(ls.h+e,ls.s+t,ls.l+i)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,i){return this.r=e.r+(t.r-e.r)*i,this.g=e.g+(t.g-e.g)*i,this.b=e.b+(t.b-e.b)*i,this}lerpHSL(e,t){this.getHSL(ls),e.getHSL(Xa);let i=No(ls.h,Xa.h,t),s=No(ls.s,Xa.s,t),r=No(ls.l,Xa.l,t);return this.setHSL(i,s,r),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){let t=this.r,i=this.g,s=this.b,r=e.elements;return this.r=r[0]*t+r[3]*i+r[6]*s,this.g=r[1]*t+r[4]*i+r[7]*s,this.b=r[2]*t+r[5]*i+r[8]*s,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},gn=new ge;ge.NAMES=_p;var Ag=0,Di=class extends Ii{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:Ag++}),this.uuid=Ri(),this.name="",this.type="Material",this.blending=fs,this.side=Ci,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=Ah,this.blendDst=Rh,this.blendEquation=Vs,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new ge(0,0,0),this.blendAlpha=0,this.depthFunc=fl,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=sd,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=pr,this.stencilZFail=pr,this.stencilZPass=pr,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBuild(){}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(let t in e){let i=e[t];if(i===void 0){console.warn(`THREE.Material: parameter '${t}' has value of undefined.`);continue}let s=this[t];if(s===void 0){console.warn(`THREE.Material: '${t}' is not a property of THREE.${this.type}.`);continue}s&&s.isColor?s.set(i):s&&s.isVector3&&i&&i.isVector3?s.copy(i):this[t]=i}}toJSON(e){let t=e===void 0||typeof e=="string";t&&(e={textures:{},images:{}});let i={metadata:{version:4.6,type:"Material",generator:"Material.toJSON"}};i.uuid=this.uuid,i.type=this.type,this.name!==""&&(i.name=this.name),this.color&&this.color.isColor&&(i.color=this.color.getHex()),this.roughness!==void 0&&(i.roughness=this.roughness),this.metalness!==void 0&&(i.metalness=this.metalness),this.sheen!==void 0&&(i.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(i.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(i.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(i.emissive=this.emissive.getHex()),this.emissiveIntensity&&this.emissiveIntensity!==1&&(i.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(i.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(i.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(i.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(i.shininess=this.shininess),this.clearcoat!==void 0&&(i.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(i.clearcoatRoughness=this.clearcoatRoughness),this.clearcoatMap&&this.clearcoatMap.isTexture&&(i.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(i.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(i.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,i.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.iridescence!==void 0&&(i.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(i.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessRange!==void 0&&(i.iridescenceThicknessRange=this.iridescenceThicknessRange),this.iridescenceMap&&this.iridescenceMap.isTexture&&(i.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(i.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(i.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(i.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(i.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(i.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(i.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(i.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(i.lightMap=this.lightMap.toJSON(e).uuid,i.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(i.aoMap=this.aoMap.toJSON(e).uuid,i.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(i.bumpMap=this.bumpMap.toJSON(e).uuid,i.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(i.normalMap=this.normalMap.toJSON(e).uuid,i.normalMapType=this.normalMapType,i.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(i.displacementMap=this.displacementMap.toJSON(e).uuid,i.displacementScale=this.displacementScale,i.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(i.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(i.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(i.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(i.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(i.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(i.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(i.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(i.combine=this.combine)),this.envMapIntensity!==void 0&&(i.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(i.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(i.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(i.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(i.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(i.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(i.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(i.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&this.attenuationDistance!==1/0&&(i.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(i.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(i.size=this.size),this.shadowSide!==null&&(i.shadowSide=this.shadowSide),this.sizeAttenuation!==void 0&&(i.sizeAttenuation=this.sizeAttenuation),this.blending!==fs&&(i.blending=this.blending),this.side!==Ci&&(i.side=this.side),this.vertexColors===!0&&(i.vertexColors=!0),this.opacity<1&&(i.opacity=this.opacity),this.transparent===!0&&(i.transparent=!0),this.blendSrc!==Ah&&(i.blendSrc=this.blendSrc),this.blendDst!==Rh&&(i.blendDst=this.blendDst),this.blendEquation!==Vs&&(i.blendEquation=this.blendEquation),this.blendSrcAlpha!==null&&(i.blendSrcAlpha=this.blendSrcAlpha),this.blendDstAlpha!==null&&(i.blendDstAlpha=this.blendDstAlpha),this.blendEquationAlpha!==null&&(i.blendEquationAlpha=this.blendEquationAlpha),this.blendColor&&this.blendColor.isColor&&(i.blendColor=this.blendColor.getHex()),this.blendAlpha!==0&&(i.blendAlpha=this.blendAlpha),this.depthFunc!==fl&&(i.depthFunc=this.depthFunc),this.depthTest===!1&&(i.depthTest=this.depthTest),this.depthWrite===!1&&(i.depthWrite=this.depthWrite),this.colorWrite===!1&&(i.colorWrite=this.colorWrite),this.stencilWriteMask!==255&&(i.stencilWriteMask=this.stencilWriteMask),this.stencilFunc!==sd&&(i.stencilFunc=this.stencilFunc),this.stencilRef!==0&&(i.stencilRef=this.stencilRef),this.stencilFuncMask!==255&&(i.stencilFuncMask=this.stencilFuncMask),this.stencilFail!==pr&&(i.stencilFail=this.stencilFail),this.stencilZFail!==pr&&(i.stencilZFail=this.stencilZFail),this.stencilZPass!==pr&&(i.stencilZPass=this.stencilZPass),this.stencilWrite===!0&&(i.stencilWrite=this.stencilWrite),this.rotation!==void 0&&this.rotation!==0&&(i.rotation=this.rotation),this.polygonOffset===!0&&(i.polygonOffset=!0),this.polygonOffsetFactor!==0&&(i.polygonOffsetFactor=this.polygonOffsetFactor),this.polygonOffsetUnits!==0&&(i.polygonOffsetUnits=this.polygonOffsetUnits),this.linewidth!==void 0&&this.linewidth!==1&&(i.linewidth=this.linewidth),this.dashSize!==void 0&&(i.dashSize=this.dashSize),this.gapSize!==void 0&&(i.gapSize=this.gapSize),this.scale!==void 0&&(i.scale=this.scale),this.dithering===!0&&(i.dithering=!0),this.alphaTest>0&&(i.alphaTest=this.alphaTest),this.alphaHash===!0&&(i.alphaHash=!0),this.alphaToCoverage===!0&&(i.alphaToCoverage=!0),this.premultipliedAlpha===!0&&(i.premultipliedAlpha=!0),this.forceSinglePass===!0&&(i.forceSinglePass=!0),this.wireframe===!0&&(i.wireframe=!0),this.wireframeLinewidth>1&&(i.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!=="round"&&(i.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!=="round"&&(i.wireframeLinejoin=this.wireframeLinejoin),this.flatShading===!0&&(i.flatShading=!0),this.visible===!1&&(i.visible=!1),this.toneMapped===!1&&(i.toneMapped=!1),this.fog===!1&&(i.fog=!1),Object.keys(this.userData).length>0&&(i.userData=this.userData);function s(r){let o=[];for(let a in r){let l=r[a];delete l.metadata,o.push(l)}return o}if(t){let r=s(e.textures),o=s(e.images);r.length>0&&(i.textures=r),o.length>0&&(i.images=o)}return i}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;let t=e.clippingPlanes,i=null;if(t!==null){let s=t.length;i=new Array(s);for(let r=0;r!==s;++r)i[r]=t[r].clone()}return this.clippingPlanes=i,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(e){e===!0&&this.version++}},jt=class extends Di{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new ge(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.combine=rp,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}};var Kt=new v,qa=new j,_n=class{constructor(e,t,i=!1){if(Array.isArray(e))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,this.name="",this.array=e,this.itemSize=t,this.count=e!==void 0?e.length/t:0,this.normalized=i,this.usage=Lh,this._updateRange={offset:0,count:-1},this.updateRanges=[],this.gpuType=hs,this.version=0}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}get updateRange(){return console.warn("THREE.BufferAttribute: updateRange() is deprecated and will be removed in r169. Use addUpdateRange() instead."),this._updateRange}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this}copyAt(e,t,i){e*=this.itemSize,i*=t.itemSize;for(let s=0,r=this.itemSize;s<r;s++)this.array[e+s]=t.array[i+s];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,i=this.count;t<i;t++)qa.fromBufferAttribute(this,t),qa.applyMatrix3(e),this.setXY(t,qa.x,qa.y);else if(this.itemSize===3)for(let t=0,i=this.count;t<i;t++)Kt.fromBufferAttribute(this,t),Kt.applyMatrix3(e),this.setXYZ(t,Kt.x,Kt.y,Kt.z);return this}applyMatrix4(e){for(let t=0,i=this.count;t<i;t++)Kt.fromBufferAttribute(this,t),Kt.applyMatrix4(e),this.setXYZ(t,Kt.x,Kt.y,Kt.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)Kt.fromBufferAttribute(this,t),Kt.applyNormalMatrix(e),this.setXYZ(t,Kt.x,Kt.y,Kt.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)Kt.fromBufferAttribute(this,t),Kt.transformDirection(e),this.setXYZ(t,Kt.x,Kt.y,Kt.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let i=this.array[e*this.itemSize+t];return this.normalized&&(i=wi(i,this.array)),i}setComponent(e,t,i){return this.normalized&&(i=At(i,this.array)),this.array[e*this.itemSize+t]=i,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=wi(t,this.array)),t}setX(e,t){return this.normalized&&(t=At(t,this.array)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=wi(t,this.array)),t}setY(e,t){return this.normalized&&(t=At(t,this.array)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=wi(t,this.array)),t}setZ(e,t){return this.normalized&&(t=At(t,this.array)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=wi(t,this.array)),t}setW(e,t){return this.normalized&&(t=At(t,this.array)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,i){return e*=this.itemSize,this.normalized&&(t=At(t,this.array),i=At(i,this.array)),this.array[e+0]=t,this.array[e+1]=i,this}setXYZ(e,t,i,s){return e*=this.itemSize,this.normalized&&(t=At(t,this.array),i=At(i,this.array),s=At(s,this.array)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this}setXYZW(e,t,i,s,r){return e*=this.itemSize,this.normalized&&(t=At(t,this.array),i=At(i,this.array),s=At(s,this.array),r=At(r,this.array)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this.array[e+3]=r,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return this.name!==""&&(e.name=this.name),this.usage!==Lh&&(e.usage=this.usage),e}};var Tl=class extends _n{constructor(e,t,i){super(new Uint16Array(e),t,i)}};var wl=class extends _n{constructor(e,t,i){super(new Uint32Array(e),t,i)}};var je=class extends _n{constructor(e,t,i){super(new Float32Array(e),t,i)}};var Rg=0,Qn=new yt,fh=new fn,Er=new v,kn=new Li,Co=new Li,cn=new v,Ft=class n extends Ii{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:Rg++}),this.uuid=Ri(),this.name="",this.type="BufferGeometry",this.index=null,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={}}getIndex(){return this.index}setIndex(e){return Array.isArray(e)?this.index=new(yp(e)?wl:Tl)(e,1):this.index=e,this}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,i=0){this.groups.push({start:e,count:t,materialIndex:i})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){let t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);let i=this.attributes.normal;if(i!==void 0){let r=new ut().getNormalMatrix(e);i.applyNormalMatrix(r),i.needsUpdate=!0}let s=this.attributes.tangent;return s!==void 0&&(s.transformDirection(e),s.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}applyQuaternion(e){return Qn.makeRotationFromQuaternion(e),this.applyMatrix4(Qn),this}rotateX(e){return Qn.makeRotationX(e),this.applyMatrix4(Qn),this}rotateY(e){return Qn.makeRotationY(e),this.applyMatrix4(Qn),this}rotateZ(e){return Qn.makeRotationZ(e),this.applyMatrix4(Qn),this}translate(e,t,i){return Qn.makeTranslation(e,t,i),this.applyMatrix4(Qn),this}scale(e,t,i){return Qn.makeScale(e,t,i),this.applyMatrix4(Qn),this}lookAt(e){return fh.lookAt(e),fh.updateMatrix(),this.applyMatrix4(fh.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(Er).negate(),this.translate(Er.x,Er.y,Er.z),this}setFromPoints(e){let t=[];for(let i=0,s=e.length;i<s;i++){let r=e[i];t.push(r.x,r.y,r.z||0)}return this.setAttribute("position",new je(t,3)),this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new Li);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error('THREE.BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box. Alternatively set "mesh.frustumCulled" to "false".',this),this.boundingBox.set(new v(-1/0,-1/0,-1/0),new v(1/0,1/0,1/0));return}if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let i=0,s=t.length;i<s;i++){let r=t[i];kn.setFromBufferAttribute(r),this.morphTargetsRelative?(cn.addVectors(this.boundingBox.min,kn.min),this.boundingBox.expandByPoint(cn),cn.addVectors(this.boundingBox.max,kn.max),this.boundingBox.expandByPoint(cn)):(this.boundingBox.expandByPoint(kn.min),this.boundingBox.expandByPoint(kn.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&console.error('THREE.BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new gs);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error('THREE.BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere. Alternatively set "mesh.frustumCulled" to "false".',this),this.boundingSphere.set(new v,1/0);return}if(e){let i=this.boundingSphere.center;if(kn.setFromBufferAttribute(e),t)for(let r=0,o=t.length;r<o;r++){let a=t[r];Co.setFromBufferAttribute(a),this.morphTargetsRelative?(cn.addVectors(kn.min,Co.min),kn.expandByPoint(cn),cn.addVectors(kn.max,Co.max),kn.expandByPoint(cn)):(kn.expandByPoint(Co.min),kn.expandByPoint(Co.max))}kn.getCenter(i);let s=0;for(let r=0,o=e.count;r<o;r++)cn.fromBufferAttribute(e,r),s=Math.max(s,i.distanceToSquared(cn));if(t)for(let r=0,o=t.length;r<o;r++){let a=t[r],l=this.morphTargetsRelative;for(let c=0,h=a.count;c<h;c++)cn.fromBufferAttribute(a,c),l&&(Er.fromBufferAttribute(e,c),cn.add(Er)),s=Math.max(s,i.distanceToSquared(cn))}this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius)&&console.error('THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){let e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){console.error("THREE.BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}let i=e.array,s=t.position.array,r=t.normal.array,o=t.uv.array,a=s.length/3;this.hasAttribute("tangent")===!1&&this.setAttribute("tangent",new _n(new Float32Array(4*a),4));let l=this.getAttribute("tangent").array,c=[],h=[];for(let b=0;b<a;b++)c[b]=new v,h[b]=new v;let u=new v,f=new v,d=new v,g=new j,y=new j,p=new j,m=new v,x=new v;function _(b,L,I){u.fromArray(s,b*3),f.fromArray(s,L*3),d.fromArray(s,I*3),g.fromArray(o,b*2),y.fromArray(o,L*2),p.fromArray(o,I*2),f.sub(u),d.sub(u),y.sub(g),p.sub(g);let V=1/(y.x*p.y-p.x*y.y);isFinite(V)&&(m.copy(f).multiplyScalar(p.y).addScaledVector(d,-y.y).multiplyScalar(V),x.copy(d).multiplyScalar(y.x).addScaledVector(f,-p.x).multiplyScalar(V),c[b].add(m),c[L].add(m),c[I].add(m),h[b].add(x),h[L].add(x),h[I].add(x))}let M=this.groups;M.length===0&&(M=[{start:0,count:i.length}]);for(let b=0,L=M.length;b<L;++b){let I=M[b],V=I.start,T=I.count;for(let N=V,H=V+T;N<H;N+=3)_(i[N+0],i[N+1],i[N+2])}let D=new v,P=new v,A=new v,F=new v;function E(b){A.fromArray(r,b*3),F.copy(A);let L=c[b];D.copy(L),D.sub(A.multiplyScalar(A.dot(L))).normalize(),P.crossVectors(F,L);let V=P.dot(h[b])<0?-1:1;l[b*4]=D.x,l[b*4+1]=D.y,l[b*4+2]=D.z,l[b*4+3]=V}for(let b=0,L=M.length;b<L;++b){let I=M[b],V=I.start,T=I.count;for(let N=V,H=V+T;N<H;N+=3)E(i[N+0]),E(i[N+1]),E(i[N+2])}}computeVertexNormals(){let e=this.index,t=this.getAttribute("position");if(t!==void 0){let i=this.getAttribute("normal");if(i===void 0)i=new _n(new Float32Array(t.count*3),3),this.setAttribute("normal",i);else for(let f=0,d=i.count;f<d;f++)i.setXYZ(f,0,0,0);let s=new v,r=new v,o=new v,a=new v,l=new v,c=new v,h=new v,u=new v;if(e)for(let f=0,d=e.count;f<d;f+=3){let g=e.getX(f+0),y=e.getX(f+1),p=e.getX(f+2);s.fromBufferAttribute(t,g),r.fromBufferAttribute(t,y),o.fromBufferAttribute(t,p),h.subVectors(o,r),u.subVectors(s,r),h.cross(u),a.fromBufferAttribute(i,g),l.fromBufferAttribute(i,y),c.fromBufferAttribute(i,p),a.add(h),l.add(h),c.add(h),i.setXYZ(g,a.x,a.y,a.z),i.setXYZ(y,l.x,l.y,l.z),i.setXYZ(p,c.x,c.y,c.z)}else for(let f=0,d=t.count;f<d;f+=3)s.fromBufferAttribute(t,f+0),r.fromBufferAttribute(t,f+1),o.fromBufferAttribute(t,f+2),h.subVectors(o,r),u.subVectors(s,r),h.cross(u),i.setXYZ(f+0,h.x,h.y,h.z),i.setXYZ(f+1,h.x,h.y,h.z),i.setXYZ(f+2,h.x,h.y,h.z);this.normalizeNormals(),i.needsUpdate=!0}}normalizeNormals(){let e=this.attributes.normal;for(let t=0,i=e.count;t<i;t++)cn.fromBufferAttribute(e,t),cn.normalize(),e.setXYZ(t,cn.x,cn.y,cn.z)}toNonIndexed(){function e(a,l){let c=a.array,h=a.itemSize,u=a.normalized,f=new c.constructor(l.length*h),d=0,g=0;for(let y=0,p=l.length;y<p;y++){a.isInterleavedBufferAttribute?d=l[y]*a.data.stride+a.offset:d=l[y]*h;for(let m=0;m<h;m++)f[g++]=c[d++]}return new _n(f,h,u)}if(this.index===null)return console.warn("THREE.BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;let t=new n,i=this.index.array,s=this.attributes;for(let a in s){let l=s[a],c=e(l,i);t.setAttribute(a,c)}let r=this.morphAttributes;for(let a in r){let l=[],c=r[a];for(let h=0,u=c.length;h<u;h++){let f=c[h],d=e(f,i);l.push(d)}t.morphAttributes[a]=l}t.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;for(let a=0,l=o.length;a<l;a++){let c=o[a];t.addGroup(c.start,c.count,c.materialIndex)}return t}toJSON(){let e={metadata:{version:4.6,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(e.uuid=this.uuid,e.type=this.type,this.name!==""&&(e.name=this.name),Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0){let l=this.parameters;for(let c in l)l[c]!==void 0&&(e[c]=l[c]);return e}e.data={attributes:{}};let t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});let i=this.attributes;for(let l in i){let c=i[l];e.data.attributes[l]=c.toJSON(e.data)}let s={},r=!1;for(let l in this.morphAttributes){let c=this.morphAttributes[l],h=[];for(let u=0,f=c.length;u<f;u++){let d=c[u];h.push(d.toJSON(e.data))}h.length>0&&(s[l]=h,r=!0)}r&&(e.data.morphAttributes=s,e.data.morphTargetsRelative=this.morphTargetsRelative);let o=this.groups;o.length>0&&(e.data.groups=JSON.parse(JSON.stringify(o)));let a=this.boundingSphere;return a!==null&&(e.data.boundingSphere={center:a.center.toArray(),radius:a.radius}),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let t={};this.name=e.name;let i=e.index;i!==null&&this.setIndex(i.clone(t));let s=e.attributes;for(let c in s){let h=s[c];this.setAttribute(c,h.clone(t))}let r=e.morphAttributes;for(let c in r){let h=[],u=r[c];for(let f=0,d=u.length;f<d;f++)h.push(u[f].clone(t));this.morphAttributes[c]=h}this.morphTargetsRelative=e.morphTargetsRelative;let o=e.groups;for(let c=0,h=o.length;c<h;c++){let u=o[c];this.addGroup(u.start,u.count,u.materialIndex)}let a=e.boundingBox;a!==null&&(this.boundingBox=a.clone());let l=e.boundingSphere;return l!==null&&(this.boundingSphere=l.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this}dispose(){this.dispatchEvent({type:"dispose"})}},_d=new yt,ks=new Zs,Ya=new gs,vd=new v,Sr=new v,Tr=new v,wr=new v,dh=new v,Za=new v,Ja=new j,Ka=new j,$a=new j,xd=new v,bd=new v,Md=new v,ja=new v,Qa=new v,nt=class extends fn{constructor(e=new Ft,t=new jt){super(),this.isMesh=!0,this.type="Mesh",this.geometry=e,this.material=t,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0&&(this.morphTargetInfluences=e.morphTargetInfluences.slice()),e.morphTargetDictionary!==void 0&&(this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary)),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}getVertexPosition(e,t){let i=this.geometry,s=i.attributes.position,r=i.morphAttributes.position,o=i.morphTargetsRelative;t.fromBufferAttribute(s,e);let a=this.morphTargetInfluences;if(r&&a){Za.set(0,0,0);for(let l=0,c=r.length;l<c;l++){let h=a[l],u=r[l];h!==0&&(dh.fromBufferAttribute(u,e),o?Za.addScaledVector(dh,h):Za.addScaledVector(dh.sub(t),h))}t.add(Za)}return t}raycast(e,t){let i=this.geometry,s=this.material,r=this.matrixWorld;s!==void 0&&(i.boundingSphere===null&&i.computeBoundingSphere(),Ya.copy(i.boundingSphere),Ya.applyMatrix4(r),ks.copy(e.ray).recast(e.near),!(Ya.containsPoint(ks.origin)===!1&&(ks.intersectSphere(Ya,vd)===null||ks.origin.distanceToSquared(vd)>(e.far-e.near)**2))&&(_d.copy(r).invert(),ks.copy(e.ray).applyMatrix4(_d),!(i.boundingBox!==null&&ks.intersectsBox(i.boundingBox)===!1)&&this._computeIntersections(e,t,ks)))}_computeIntersections(e,t,i){let s,r=this.geometry,o=this.material,a=r.index,l=r.attributes.position,c=r.attributes.uv,h=r.attributes.uv1,u=r.attributes.normal,f=r.groups,d=r.drawRange;if(a!==null)if(Array.isArray(o))for(let g=0,y=f.length;g<y;g++){let p=f[g],m=o[p.materialIndex],x=Math.max(p.start,d.start),_=Math.min(a.count,Math.min(p.start+p.count,d.start+d.count));for(let M=x,D=_;M<D;M+=3){let P=a.getX(M),A=a.getX(M+1),F=a.getX(M+2);s=el(this,m,e,i,c,h,u,P,A,F),s&&(s.faceIndex=Math.floor(M/3),s.face.materialIndex=p.materialIndex,t.push(s))}}else{let g=Math.max(0,d.start),y=Math.min(a.count,d.start+d.count);for(let p=g,m=y;p<m;p+=3){let x=a.getX(p),_=a.getX(p+1),M=a.getX(p+2);s=el(this,o,e,i,c,h,u,x,_,M),s&&(s.faceIndex=Math.floor(p/3),t.push(s))}}else if(l!==void 0)if(Array.isArray(o))for(let g=0,y=f.length;g<y;g++){let p=f[g],m=o[p.materialIndex],x=Math.max(p.start,d.start),_=Math.min(l.count,Math.min(p.start+p.count,d.start+d.count));for(let M=x,D=_;M<D;M+=3){let P=M,A=M+1,F=M+2;s=el(this,m,e,i,c,h,u,P,A,F),s&&(s.faceIndex=Math.floor(M/3),s.face.materialIndex=p.materialIndex,t.push(s))}}else{let g=Math.max(0,d.start),y=Math.min(l.count,d.start+d.count);for(let p=g,m=y;p<m;p+=3){let x=p,_=p+1,M=p+2;s=el(this,o,e,i,c,h,u,x,_,M),s&&(s.faceIndex=Math.floor(p/3),t.push(s))}}}};function Cg(n,e,t,i,s,r,o,a){let l;if(e.side===en?l=i.intersectTriangle(o,r,s,!0,a):l=i.intersectTriangle(s,r,o,e.side===Ci,a),l===null)return null;Qa.copy(a),Qa.applyMatrix4(n.matrixWorld);let c=t.ray.origin.distanceTo(Qa);return c<t.near||c>t.far?null:{distance:c,point:Qa.clone(),object:n}}function el(n,e,t,i,s,r,o,a,l,c){n.getVertexPosition(a,Sr),n.getVertexPosition(l,Tr),n.getVertexPosition(c,wr);let h=Cg(n,e,t,i,Sr,Tr,wr,ja);if(h){s&&(Ja.fromBufferAttribute(s,a),Ka.fromBufferAttribute(s,l),$a.fromBufferAttribute(s,c),h.uv=Ws.getInterpolation(ja,Sr,Tr,wr,Ja,Ka,$a,new j)),r&&(Ja.fromBufferAttribute(r,a),Ka.fromBufferAttribute(r,l),$a.fromBufferAttribute(r,c),h.uv1=Ws.getInterpolation(ja,Sr,Tr,wr,Ja,Ka,$a,new j),h.uv2=h.uv1),o&&(xd.fromBufferAttribute(o,a),bd.fromBufferAttribute(o,l),Md.fromBufferAttribute(o,c),h.normal=Ws.getInterpolation(ja,Sr,Tr,wr,xd,bd,Md,new v),h.normal.dot(i.direction)>0&&h.normal.multiplyScalar(-1));let u={a,b:l,c,normal:new v,materialIndex:0};Ws.getNormal(Sr,Tr,wr,u.normal),h.face=u}return h}var ni=class n extends Ft{constructor(e=1,t=1,i=1,s=1,r=1,o=1){super(),this.type="BoxGeometry",this.parameters={width:e,height:t,depth:i,widthSegments:s,heightSegments:r,depthSegments:o};let a=this;s=Math.floor(s),r=Math.floor(r),o=Math.floor(o);let l=[],c=[],h=[],u=[],f=0,d=0;g("z","y","x",-1,-1,i,t,e,o,r,0),g("z","y","x",1,-1,i,t,-e,o,r,1),g("x","z","y",1,1,e,i,t,s,o,2),g("x","z","y",1,-1,e,i,-t,s,o,3),g("x","y","z",1,-1,e,t,i,s,r,4),g("x","y","z",-1,-1,e,t,-i,s,r,5),this.setIndex(l),this.setAttribute("position",new je(c,3)),this.setAttribute("normal",new je(h,3)),this.setAttribute("uv",new je(u,2));function g(y,p,m,x,_,M,D,P,A,F,E){let b=M/A,L=D/F,I=M/2,V=D/2,T=P/2,N=A+1,H=F+1,q=0,Q=0,$=new v;for(let se=0;se<H;se++){let ae=se*L-V;for(let pe=0;pe<N;pe++){let Z=pe*b-I;$[y]=Z*x,$[p]=ae*_,$[m]=T,c.push($.x,$.y,$.z),$[y]=0,$[p]=0,$[m]=P>0?1:-1,h.push($.x,$.y,$.z),u.push(pe/A),u.push(1-se/F),q+=1}}for(let se=0;se<F;se++)for(let ae=0;ae<A;ae++){let pe=f+ae+N*se,Z=f+ae+N*(se+1),ne=f+(ae+1)+N*(se+1),Me=f+(ae+1)+N*se;l.push(pe,Z,Me),l.push(Z,ne,Me),Q+=6}a.addGroup(d,Q,E),d+=Q,f+=q}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.depth,e.widthSegments,e.heightSegments,e.depthSegments)}};function Vr(n){let e={};for(let t in n){e[t]={};for(let i in n[t]){let s=n[t][i];s&&(s.isColor||s.isMatrix3||s.isMatrix4||s.isVector2||s.isVector3||s.isVector4||s.isTexture||s.isQuaternion)?s.isRenderTargetTexture?(console.warn("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),e[t][i]=null):e[t][i]=s.clone():Array.isArray(s)?e[t][i]=s.slice():e[t][i]=s}}return e}function An(n){let e={};for(let t=0;t<n.length;t++){let i=Vr(n[t]);for(let s in i)e[s]=i[s]}return e}function Pg(n){let e=[];for(let t=0;t<n.length;t++)e.push(n[t].clone());return e}function vp(n){return n.getRenderTarget()===null?n.outputColorSpace:Et.workingColorSpace}var vs={clone:Vr,merge:An},Ig=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,Lg=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,Qt=class extends Di{constructor(e){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=Ig,this.fragmentShader=Lg,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={derivatives:!1,fragDepth:!1,drawBuffers:!1,shaderTextureLOD:!1,clipCullDistance:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=Vr(e.uniforms),this.uniformsGroups=Pg(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this}toJSON(e){let t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(let s in this.uniforms){let o=this.uniforms[s].value;o&&o.isTexture?t.uniforms[s]={type:"t",value:o.toJSON(e).uuid}:o&&o.isColor?t.uniforms[s]={type:"c",value:o.getHex()}:o&&o.isVector2?t.uniforms[s]={type:"v2",value:o.toArray()}:o&&o.isVector3?t.uniforms[s]={type:"v3",value:o.toArray()}:o&&o.isVector4?t.uniforms[s]={type:"v4",value:o.toArray()}:o&&o.isMatrix3?t.uniforms[s]={type:"m3",value:o.toArray()}:o&&o.isMatrix4?t.uniforms[s]={type:"m4",value:o.toArray()}:t.uniforms[s]={value:o}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;let i={};for(let s in this.extensions)this.extensions[s]===!0&&(i[s]=!0);return Object.keys(i).length>0&&(t.extensions=i),t}},Al=class extends fn{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new yt,this.projectionMatrix=new yt,this.projectionMatrixInverse=new yt,this.coordinateSystem=Yi}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorldInverse.copy(this.matrixWorld).invert()}updateWorldMatrix(e,t){super.updateWorldMatrix(e,t),this.matrixWorldInverse.copy(this.matrixWorld).invert()}clone(){return new this.constructor().copy(this)}},yn=class extends Al{constructor(e=50,t=1,i=.1,s=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=e,this.zoom=1,this.near=i,this.far=s,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){let t=.5*this.getFilmHeight()/e;this.fov=Vo*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){let e=Math.tan(Uo*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return Vo*2*Math.atan(Math.tan(Uo*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}setViewOffset(e,t,i,s,r,o){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=this.near,t=e*Math.tan(Uo*.5*this.fov)/this.zoom,i=2*t,s=this.aspect*i,r=-.5*s,o=this.view;if(this.view!==null&&this.view.enabled){let l=o.fullWidth,c=o.fullHeight;r+=o.offsetX*s/l,t-=o.offsetY*i/c,s*=o.width/l,i*=o.height/c}let a=this.filmOffset;a!==0&&(r+=e*a/this.getFilmWidth()),this.projectionMatrix.makePerspective(r,r+s,t,t-i,e,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}},Ar=-90,Rr=1,Oh=class extends fn{constructor(e,t,i){super(),this.type="CubeCamera",this.renderTarget=i,this.coordinateSystem=null,this.activeMipmapLevel=0;let s=new yn(Ar,Rr,e,t);s.layers=this.layers,this.add(s);let r=new yn(Ar,Rr,e,t);r.layers=this.layers,this.add(r);let o=new yn(Ar,Rr,e,t);o.layers=this.layers,this.add(o);let a=new yn(Ar,Rr,e,t);a.layers=this.layers,this.add(a);let l=new yn(Ar,Rr,e,t);l.layers=this.layers,this.add(l);let c=new yn(Ar,Rr,e,t);c.layers=this.layers,this.add(c)}updateCoordinateSystem(){let e=this.coordinateSystem,t=this.children.concat(),[i,s,r,o,a,l]=t;for(let c of t)this.remove(c);if(e===Yi)i.up.set(0,1,0),i.lookAt(1,0,0),s.up.set(0,1,0),s.lookAt(-1,0,0),r.up.set(0,0,-1),r.lookAt(0,1,0),o.up.set(0,0,1),o.lookAt(0,-1,0),a.up.set(0,1,0),a.lookAt(0,0,1),l.up.set(0,1,0),l.lookAt(0,0,-1);else if(e===_l)i.up.set(0,-1,0),i.lookAt(-1,0,0),s.up.set(0,-1,0),s.lookAt(1,0,0),r.up.set(0,0,1),r.lookAt(0,1,0),o.up.set(0,0,-1),o.lookAt(0,-1,0),a.up.set(0,-1,0),a.lookAt(0,0,1),l.up.set(0,-1,0),l.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+e);for(let c of t)this.add(c),c.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();let{renderTarget:i,activeMipmapLevel:s}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());let[r,o,a,l,c,h]=this.children,u=e.getRenderTarget(),f=e.getActiveCubeFace(),d=e.getActiveMipmapLevel(),g=e.xr.enabled;e.xr.enabled=!1;let y=i.texture.generateMipmaps;i.texture.generateMipmaps=!1,e.setRenderTarget(i,0,s),e.render(t,r),e.setRenderTarget(i,1,s),e.render(t,o),e.setRenderTarget(i,2,s),e.render(t,a),e.setRenderTarget(i,3,s),e.render(t,l),e.setRenderTarget(i,4,s),e.render(t,c),i.texture.generateMipmaps=y,e.setRenderTarget(i,5,s),e.render(t,h),e.setRenderTarget(u,f,d),e.xr.enabled=g,i.texture.needsPMREMUpdate=!0}},Rl=class extends ti{constructor(e,t,i,s,r,o,a,l,c,h){e=e!==void 0?e:[],t=t!==void 0?t:kr,super(e,t,i,s,r,o,a,l,c,h),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}},Fh=class extends un{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;let i={width:e,height:e,depth:1},s=[i,i,i,i,i,i];t.encoding!==void 0&&(zo("THREE.WebGLCubeRenderTarget: option.encoding has been replaced by option.colorSpace."),t.colorSpace=t.encoding===Ys?Yt:Un),this.texture=new Rl(s,t.mapping,t.wrapS,t.wrapT,t.magFilter,t.minFilter,t.format,t.type,t.anisotropy,t.colorSpace),this.texture.isRenderTargetTexture=!0,this.texture.generateMipmaps=t.generateMipmaps!==void 0?t.generateMipmaps:!1,this.texture.minFilter=t.minFilter!==void 0?t.minFilter:ei}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;let i={uniforms:{tEquirect:{value:null}},vertexShader:`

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
			`},s=new ni(5,5,5),r=new Qt({name:"CubemapFromEquirect",uniforms:Vr(i.uniforms),vertexShader:i.vertexShader,fragmentShader:i.fragmentShader,side:en,blending:Ai});r.uniforms.tEquirect.value=t;let o=new nt(s,r),a=t.minFilter;return t.minFilter===Ho&&(t.minFilter=ei),new Oh(1,10,this).update(e,o),t.minFilter=a,o.geometry.dispose(),o.material.dispose(),this}clear(e,t,i,s){let r=e.getRenderTarget();for(let o=0;o<6;o++)e.setRenderTarget(this,o),e.clear(t,i,s);e.setRenderTarget(r)}},ph=new v,Dg=new v,Ug=new ut,Bn=class{constructor(e=new v(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,i,s){return this.normal.set(e,t,i),this.constant=s,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,i){let s=ph.subVectors(i,t).cross(Dg.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(s,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){let e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t){let i=e.delta(ph),s=this.normal.dot(i);if(s===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;let r=-(e.start.dot(this.normal)+this.constant)/s;return r<0||r>1?null:t.copy(e.start).addScaledVector(i,r)}intersectsLine(e){let t=this.distanceToPoint(e.start),i=this.distanceToPoint(e.end);return t<0&&i>0||i<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){let i=t||Ug.getNormalMatrix(e),s=this.coplanarPoint(ph).applyMatrix4(e),r=this.normal.applyMatrix3(i).normalize();return this.constant=-s.dot(r),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}},Bs=new gs,tl=new v,Wo=class{constructor(e=new Bn,t=new Bn,i=new Bn,s=new Bn,r=new Bn,o=new Bn){this.planes=[e,t,i,s,r,o]}set(e,t,i,s,r,o){let a=this.planes;return a[0].copy(e),a[1].copy(t),a[2].copy(i),a[3].copy(s),a[4].copy(r),a[5].copy(o),this}copy(e){let t=this.planes;for(let i=0;i<6;i++)t[i].copy(e.planes[i]);return this}setFromProjectionMatrix(e,t=Yi){let i=this.planes,s=e.elements,r=s[0],o=s[1],a=s[2],l=s[3],c=s[4],h=s[5],u=s[6],f=s[7],d=s[8],g=s[9],y=s[10],p=s[11],m=s[12],x=s[13],_=s[14],M=s[15];if(i[0].setComponents(l-r,f-c,p-d,M-m).normalize(),i[1].setComponents(l+r,f+c,p+d,M+m).normalize(),i[2].setComponents(l+o,f+h,p+g,M+x).normalize(),i[3].setComponents(l-o,f-h,p-g,M-x).normalize(),i[4].setComponents(l-a,f-u,p-y,M-_).normalize(),t===Yi)i[5].setComponents(l+a,f+u,p+y,M+_).normalize();else if(t===_l)i[5].setComponents(a,u,y,_).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),Bs.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{let t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),Bs.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(Bs)}intersectsSprite(e){return Bs.center.set(0,0,0),Bs.radius=.7071067811865476,Bs.applyMatrix4(e.matrixWorld),this.intersectsSphere(Bs)}intersectsSphere(e){let t=this.planes,i=e.center,s=-e.radius;for(let r=0;r<6;r++)if(t[r].distanceToPoint(i)<s)return!1;return!0}intersectsBox(e){let t=this.planes;for(let i=0;i<6;i++){let s=t[i];if(tl.x=s.normal.x>0?e.max.x:e.min.x,tl.y=s.normal.y>0?e.max.y:e.min.y,tl.z=s.normal.z>0?e.max.z:e.min.z,s.distanceToPoint(tl)<0)return!1}return!0}containsPoint(e){let t=this.planes;for(let i=0;i<6;i++)if(t[i].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}};function xp(){let n=null,e=!1,t=null,i=null;function s(r,o){t(r,o),i=n.requestAnimationFrame(s)}return{start:function(){e!==!0&&t!==null&&(i=n.requestAnimationFrame(s),e=!0)},stop:function(){n.cancelAnimationFrame(i),e=!1},setAnimationLoop:function(r){t=r},setContext:function(r){n=r}}}function Ng(n,e){let t=e.isWebGL2,i=new WeakMap;function s(c,h){let u=c.array,f=c.usage,d=u.byteLength,g=n.createBuffer();n.bindBuffer(h,g),n.bufferData(h,u,f),c.onUploadCallback();let y;if(u instanceof Float32Array)y=n.FLOAT;else if(u instanceof Uint16Array)if(c.isFloat16BufferAttribute)if(t)y=n.HALF_FLOAT;else throw new Error("THREE.WebGLAttributes: Usage of Float16BufferAttribute requires WebGL2.");else y=n.UNSIGNED_SHORT;else if(u instanceof Int16Array)y=n.SHORT;else if(u instanceof Uint32Array)y=n.UNSIGNED_INT;else if(u instanceof Int32Array)y=n.INT;else if(u instanceof Int8Array)y=n.BYTE;else if(u instanceof Uint8Array)y=n.UNSIGNED_BYTE;else if(u instanceof Uint8ClampedArray)y=n.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+u);return{buffer:g,type:y,bytesPerElement:u.BYTES_PER_ELEMENT,version:c.version,size:d}}function r(c,h,u){let f=h.array,d=h._updateRange,g=h.updateRanges;if(n.bindBuffer(u,c),d.count===-1&&g.length===0&&n.bufferSubData(u,0,f),g.length!==0){for(let y=0,p=g.length;y<p;y++){let m=g[y];t?n.bufferSubData(u,m.start*f.BYTES_PER_ELEMENT,f,m.start,m.count):n.bufferSubData(u,m.start*f.BYTES_PER_ELEMENT,f.subarray(m.start,m.start+m.count))}h.clearUpdateRanges()}d.count!==-1&&(t?n.bufferSubData(u,d.offset*f.BYTES_PER_ELEMENT,f,d.offset,d.count):n.bufferSubData(u,d.offset*f.BYTES_PER_ELEMENT,f.subarray(d.offset,d.offset+d.count)),d.count=-1),h.onUploadCallback()}function o(c){return c.isInterleavedBufferAttribute&&(c=c.data),i.get(c)}function a(c){c.isInterleavedBufferAttribute&&(c=c.data);let h=i.get(c);h&&(n.deleteBuffer(h.buffer),i.delete(c))}function l(c,h){if(c.isGLBufferAttribute){let f=i.get(c);(!f||f.version<c.version)&&i.set(c,{buffer:c.buffer,type:c.type,bytesPerElement:c.elementSize,version:c.version});return}c.isInterleavedBufferAttribute&&(c=c.data);let u=i.get(c);if(u===void 0)i.set(c,s(c,h));else if(u.version<c.version){if(u.size!==c.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");r(u.buffer,c,h),u.version=c.version}}return{get:o,remove:a,update:l}}var vn=class n extends Ft{constructor(e=1,t=1,i=1,s=1){super(),this.type="PlaneGeometry",this.parameters={width:e,height:t,widthSegments:i,heightSegments:s};let r=e/2,o=t/2,a=Math.floor(i),l=Math.floor(s),c=a+1,h=l+1,u=e/a,f=t/l,d=[],g=[],y=[],p=[];for(let m=0;m<h;m++){let x=m*f-o;for(let _=0;_<c;_++){let M=_*u-r;g.push(M,-x,0),y.push(0,0,1),p.push(_/a),p.push(1-m/l)}}for(let m=0;m<l;m++)for(let x=0;x<a;x++){let _=x+c*m,M=x+c*(m+1),D=x+1+c*(m+1),P=x+1+c*m;d.push(_,M,P),d.push(M,D,P)}this.setIndex(d),this.setAttribute("position",new je(g,3)),this.setAttribute("normal",new je(y,3)),this.setAttribute("uv",new je(p,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.widthSegments,e.heightSegments)}},zg=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,Og=`#ifdef USE_ALPHAHASH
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
#endif`,Fg=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,kg=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,Bg=`#ifdef USE_ALPHATEST
	if ( diffuseColor.a < alphaTest ) discard;
#endif`,Hg=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,Vg=`#ifdef USE_AOMAP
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
#endif`,Gg=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,Wg=`#ifdef USE_BATCHING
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
#endif`,Xg=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( batchId );
#endif`,qg=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,Yg=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,Zg=`float G_BlinnPhong_Implicit( ) {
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
} // validated`,Jg=`#ifdef USE_IRIDESCENCE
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
#endif`,Kg=`#ifdef USE_BUMPMAP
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
#endif`,$g=`#if NUM_CLIPPING_PLANES > 0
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
#endif`,jg=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,Qg=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,ey=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,ty=`#if defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#elif defined( USE_COLOR )
	diffuseColor.rgb *= vColor;
#endif`,ny=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR )
	varying vec3 vColor;
#endif`,iy=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
	varying vec3 vColor;
#endif`,sy=`#if defined( USE_COLOR_ALPHA )
	vColor = vec4( 1.0 );
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
	vColor = vec3( 1.0 );
#endif
#ifdef USE_COLOR
	vColor *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.xyz *= instanceColor.xyz;
#endif`,ry=`#define PI 3.141592653589793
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
} // validated`,oy=`#ifdef ENVMAP_TYPE_CUBE_UV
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
#endif`,ay=`vec3 transformedNormal = objectNormal;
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
#endif`,ly=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,cy=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,hy=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,uy=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,fy="gl_FragColor = linearToOutputTexel( gl_FragColor );",dy=`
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
}`,py=`#ifdef USE_ENVMAP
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
#endif`,my=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform float flipEnvMap;
	#ifdef ENVMAP_TYPE_CUBE
		uniform samplerCube envMap;
	#else
		uniform sampler2D envMap;
	#endif
	
#endif`,gy=`#ifdef USE_ENVMAP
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
#endif`,yy=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,_y=`#ifdef USE_ENVMAP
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
#endif`,vy=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,xy=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,by=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,My=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,Ey=`#ifdef USE_GRADIENTMAP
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
}`,Sy=`#ifdef USE_LIGHTMAP
	vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
	vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
	reflectedLight.indirectDiffuse += lightMapIrradiance;
#endif`,Ty=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,wy=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,Ay=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,Ry=`uniform bool receiveShadow;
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
#endif`,Cy=`#ifdef USE_ENVMAP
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
#endif`,Py=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,Iy=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,Ly=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,Dy=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,Uy=`PhysicalMaterial material;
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
#endif`,Ny=`struct PhysicalMaterial {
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
}`,zy=`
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
#endif`,Oy=`#if defined( RE_IndirectDiffuse )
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
#endif`,Fy=`#if defined( RE_IndirectDiffuse )
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,ky=`#if defined( USE_LOGDEPTHBUF ) && defined( USE_LOGDEPTHBUF_EXT )
	gl_FragDepthEXT = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,By=`#if defined( USE_LOGDEPTHBUF ) && defined( USE_LOGDEPTHBUF_EXT )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,Hy=`#ifdef USE_LOGDEPTHBUF
	#ifdef USE_LOGDEPTHBUF_EXT
		varying float vFragDepth;
		varying float vIsPerspective;
	#else
		uniform float logDepthBufFC;
	#endif
#endif`,Vy=`#ifdef USE_LOGDEPTHBUF
	#ifdef USE_LOGDEPTHBUF_EXT
		vFragDepth = 1.0 + gl_Position.w;
		vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
	#else
		if ( isPerspectiveMatrix( projectionMatrix ) ) {
			gl_Position.z = log2( max( EPSILON, gl_Position.w + 1.0 ) ) * logDepthBufFC - 1.0;
			gl_Position.z *= gl_Position.w;
		}
	#endif
#endif`,Gy=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = vec4( mix( pow( sampledDiffuseColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), sampledDiffuseColor.rgb * 0.0773993808, vec3( lessThanEqual( sampledDiffuseColor.rgb, vec3( 0.04045 ) ) ) ), sampledDiffuseColor.w );
	
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,Wy=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,Xy=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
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
#endif`,qy=`#if defined( USE_POINTS_UV )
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
#endif`,Yy=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,Zy=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,Jy=`#if defined( USE_MORPHCOLORS ) && defined( MORPHTARGETS_TEXTURE )
	vColor *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,Ky=`#ifdef USE_MORPHNORMALS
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
#endif`,$y=`#ifdef USE_MORPHTARGETS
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
#endif`,jy=`#ifdef USE_MORPHTARGETS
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
#endif`,Qy=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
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
vec3 nonPerturbedNormal = normal;`,e_=`#ifdef USE_NORMALMAP_OBJECTSPACE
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
#endif`,t_=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,n_=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,i_=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
	#endif
#endif`,s_=`#ifdef USE_NORMALMAP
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
#endif`,r_=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,o_=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,a_=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,l_=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,c_=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,h_=`vec3 packNormalToRGB( const in vec3 normal ) {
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
}`,u_=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,f_=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,d_=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,p_=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,m_=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,g_=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,y_=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,__=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,v_=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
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
#endif`,x_=`float getShadowMask() {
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
}`,b_=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,M_=`#ifdef USE_SKINNING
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
#endif`,E_=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,S_=`#ifdef USE_SKINNING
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
#endif`,T_=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,w_=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,A_=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,R_=`#ifndef saturate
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
vec3 CustomToneMapping( vec3 color ) { return color; }`,C_=`#ifdef USE_TRANSMISSION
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
#endif`,P_=`#ifdef USE_TRANSMISSION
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
#endif`,I_=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,L_=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,D_=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,U_=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,N_=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,z_=`uniform sampler2D t2D;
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
}`,O_=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,F_=`#ifdef ENVMAP_TYPE_CUBE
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
}`,k_=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,B_=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,H_=`#include <common>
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
}`,V_=`#if DEPTH_PACKING == 3200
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
}`,G_=`#define DISTANCE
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
}`,W_=`#define DISTANCE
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
}`,X_=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,q_=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Y_=`uniform float scale;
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
}`,Z_=`uniform vec3 diffuse;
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
}`,J_=`#include <common>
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
}`,K_=`uniform vec3 diffuse;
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
}`,$_=`#define LAMBERT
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
}`,j_=`#define LAMBERT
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
}`,Q_=`#define MATCAP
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
}`,e1=`#define MATCAP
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
}`,t1=`#define NORMAL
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
}`,n1=`#define NORMAL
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
}`,i1=`#define PHONG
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
}`,s1=`#define PHONG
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
}`,r1=`#define STANDARD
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
}`,o1=`#define STANDARD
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
}`,a1=`#define TOON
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
}`,l1=`#define TOON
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
}`,c1=`uniform float size;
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
}`,h1=`uniform vec3 diffuse;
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
}`,u1=`#include <common>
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
}`,f1=`uniform vec3 color;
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
}`,d1=`uniform float rotation;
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
}`,p1=`uniform vec3 diffuse;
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
}`,it={alphahash_fragment:zg,alphahash_pars_fragment:Og,alphamap_fragment:Fg,alphamap_pars_fragment:kg,alphatest_fragment:Bg,alphatest_pars_fragment:Hg,aomap_fragment:Vg,aomap_pars_fragment:Gg,batching_pars_vertex:Wg,batching_vertex:Xg,begin_vertex:qg,beginnormal_vertex:Yg,bsdfs:Zg,iridescence_fragment:Jg,bumpmap_pars_fragment:Kg,clipping_planes_fragment:$g,clipping_planes_pars_fragment:jg,clipping_planes_pars_vertex:Qg,clipping_planes_vertex:ey,color_fragment:ty,color_pars_fragment:ny,color_pars_vertex:iy,color_vertex:sy,common:ry,cube_uv_reflection_fragment:oy,defaultnormal_vertex:ay,displacementmap_pars_vertex:ly,displacementmap_vertex:cy,emissivemap_fragment:hy,emissivemap_pars_fragment:uy,colorspace_fragment:fy,colorspace_pars_fragment:dy,envmap_fragment:py,envmap_common_pars_fragment:my,envmap_pars_fragment:gy,envmap_pars_vertex:yy,envmap_physical_pars_fragment:Cy,envmap_vertex:_y,fog_vertex:vy,fog_pars_vertex:xy,fog_fragment:by,fog_pars_fragment:My,gradientmap_pars_fragment:Ey,lightmap_fragment:Sy,lightmap_pars_fragment:Ty,lights_lambert_fragment:wy,lights_lambert_pars_fragment:Ay,lights_pars_begin:Ry,lights_toon_fragment:Py,lights_toon_pars_fragment:Iy,lights_phong_fragment:Ly,lights_phong_pars_fragment:Dy,lights_physical_fragment:Uy,lights_physical_pars_fragment:Ny,lights_fragment_begin:zy,lights_fragment_maps:Oy,lights_fragment_end:Fy,logdepthbuf_fragment:ky,logdepthbuf_pars_fragment:By,logdepthbuf_pars_vertex:Hy,logdepthbuf_vertex:Vy,map_fragment:Gy,map_pars_fragment:Wy,map_particle_fragment:Xy,map_particle_pars_fragment:qy,metalnessmap_fragment:Yy,metalnessmap_pars_fragment:Zy,morphcolor_vertex:Jy,morphnormal_vertex:Ky,morphtarget_pars_vertex:$y,morphtarget_vertex:jy,normal_fragment_begin:Qy,normal_fragment_maps:e_,normal_pars_fragment:t_,normal_pars_vertex:n_,normal_vertex:i_,normalmap_pars_fragment:s_,clearcoat_normal_fragment_begin:r_,clearcoat_normal_fragment_maps:o_,clearcoat_pars_fragment:a_,iridescence_pars_fragment:l_,opaque_fragment:c_,packing:h_,premultiplied_alpha_fragment:u_,project_vertex:f_,dithering_fragment:d_,dithering_pars_fragment:p_,roughnessmap_fragment:m_,roughnessmap_pars_fragment:g_,shadowmap_pars_fragment:y_,shadowmap_pars_vertex:__,shadowmap_vertex:v_,shadowmask_pars_fragment:x_,skinbase_vertex:b_,skinning_pars_vertex:M_,skinning_vertex:E_,skinnormal_vertex:S_,specularmap_fragment:T_,specularmap_pars_fragment:w_,tonemapping_fragment:A_,tonemapping_pars_fragment:R_,transmission_fragment:C_,transmission_pars_fragment:P_,uv_pars_fragment:I_,uv_pars_vertex:L_,uv_vertex:D_,worldpos_vertex:U_,background_vert:N_,background_frag:z_,backgroundCube_vert:O_,backgroundCube_frag:F_,cube_vert:k_,cube_frag:B_,depth_vert:H_,depth_frag:V_,distanceRGBA_vert:G_,distanceRGBA_frag:W_,equirect_vert:X_,equirect_frag:q_,linedashed_vert:Y_,linedashed_frag:Z_,meshbasic_vert:J_,meshbasic_frag:K_,meshlambert_vert:$_,meshlambert_frag:j_,meshmatcap_vert:Q_,meshmatcap_frag:e1,meshnormal_vert:t1,meshnormal_frag:n1,meshphong_vert:i1,meshphong_frag:s1,meshphysical_vert:r1,meshphysical_frag:o1,meshtoon_vert:a1,meshtoon_frag:l1,points_vert:c1,points_frag:h1,shadow_vert:u1,shadow_frag:f1,sprite_vert:d1,sprite_frag:p1},Ee={common:{diffuse:{value:new ge(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new ut},alphaMap:{value:null},alphaMapTransform:{value:new ut},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new ut}},envmap:{envMap:{value:null},flipEnvMap:{value:-1},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new ut}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new ut}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new ut},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new ut},normalScale:{value:new j(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new ut},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new ut}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new ut}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new ut}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new ge(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMap:{value:[]},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotShadowMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMap:{value:[]},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null}},points:{diffuse:{value:new ge(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new ut},alphaTest:{value:0},uvTransform:{value:new ut}},sprite:{diffuse:{value:new ge(16777215)},opacity:{value:1},center:{value:new j(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new ut},alphaMap:{value:null},alphaMapTransform:{value:new ut},alphaTest:{value:0}}},Ti={basic:{uniforms:An([Ee.common,Ee.specularmap,Ee.envmap,Ee.aomap,Ee.lightmap,Ee.fog]),vertexShader:it.meshbasic_vert,fragmentShader:it.meshbasic_frag},lambert:{uniforms:An([Ee.common,Ee.specularmap,Ee.envmap,Ee.aomap,Ee.lightmap,Ee.emissivemap,Ee.bumpmap,Ee.normalmap,Ee.displacementmap,Ee.fog,Ee.lights,{emissive:{value:new ge(0)}}]),vertexShader:it.meshlambert_vert,fragmentShader:it.meshlambert_frag},phong:{uniforms:An([Ee.common,Ee.specularmap,Ee.envmap,Ee.aomap,Ee.lightmap,Ee.emissivemap,Ee.bumpmap,Ee.normalmap,Ee.displacementmap,Ee.fog,Ee.lights,{emissive:{value:new ge(0)},specular:{value:new ge(1118481)},shininess:{value:30}}]),vertexShader:it.meshphong_vert,fragmentShader:it.meshphong_frag},standard:{uniforms:An([Ee.common,Ee.envmap,Ee.aomap,Ee.lightmap,Ee.emissivemap,Ee.bumpmap,Ee.normalmap,Ee.displacementmap,Ee.roughnessmap,Ee.metalnessmap,Ee.fog,Ee.lights,{emissive:{value:new ge(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:it.meshphysical_vert,fragmentShader:it.meshphysical_frag},toon:{uniforms:An([Ee.common,Ee.aomap,Ee.lightmap,Ee.emissivemap,Ee.bumpmap,Ee.normalmap,Ee.displacementmap,Ee.gradientmap,Ee.fog,Ee.lights,{emissive:{value:new ge(0)}}]),vertexShader:it.meshtoon_vert,fragmentShader:it.meshtoon_frag},matcap:{uniforms:An([Ee.common,Ee.bumpmap,Ee.normalmap,Ee.displacementmap,Ee.fog,{matcap:{value:null}}]),vertexShader:it.meshmatcap_vert,fragmentShader:it.meshmatcap_frag},points:{uniforms:An([Ee.points,Ee.fog]),vertexShader:it.points_vert,fragmentShader:it.points_frag},dashed:{uniforms:An([Ee.common,Ee.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:it.linedashed_vert,fragmentShader:it.linedashed_frag},depth:{uniforms:An([Ee.common,Ee.displacementmap]),vertexShader:it.depth_vert,fragmentShader:it.depth_frag},normal:{uniforms:An([Ee.common,Ee.bumpmap,Ee.normalmap,Ee.displacementmap,{opacity:{value:1}}]),vertexShader:it.meshnormal_vert,fragmentShader:it.meshnormal_frag},sprite:{uniforms:An([Ee.sprite,Ee.fog]),vertexShader:it.sprite_vert,fragmentShader:it.sprite_frag},background:{uniforms:{uvTransform:{value:new ut},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:it.background_vert,fragmentShader:it.background_frag},backgroundCube:{uniforms:{envMap:{value:null},flipEnvMap:{value:-1},backgroundBlurriness:{value:0},backgroundIntensity:{value:1}},vertexShader:it.backgroundCube_vert,fragmentShader:it.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:it.cube_vert,fragmentShader:it.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:it.equirect_vert,fragmentShader:it.equirect_frag},distanceRGBA:{uniforms:An([Ee.common,Ee.displacementmap,{referencePosition:{value:new v},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:it.distanceRGBA_vert,fragmentShader:it.distanceRGBA_frag},shadow:{uniforms:An([Ee.lights,Ee.fog,{color:{value:new ge(0)},opacity:{value:1}}]),vertexShader:it.shadow_vert,fragmentShader:it.shadow_frag}};Ti.physical={uniforms:An([Ti.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new ut},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new ut},clearcoatNormalScale:{value:new j(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new ut},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new ut},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new ut},sheen:{value:0},sheenColor:{value:new ge(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new ut},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new ut},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new ut},transmissionSamplerSize:{value:new j},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new ut},attenuationDistance:{value:0},attenuationColor:{value:new ge(0)},specularColor:{value:new ge(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new ut},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new ut},anisotropyVector:{value:new j},anisotropyMap:{value:null},anisotropyMapTransform:{value:new ut}}]),vertexShader:it.meshphysical_vert,fragmentShader:it.meshphysical_frag};var nl={r:0,b:0,g:0};function m1(n,e,t,i,s,r,o){let a=new ge(0),l=r===!0?0:1,c,h,u=null,f=0,d=null;function g(p,m){let x=!1,_=m.isScene===!0?m.background:null;_&&_.isTexture&&(_=(m.backgroundBlurriness>0?t:e).get(_)),_===null?y(a,l):_&&_.isColor&&(y(_,1),x=!0);let M=n.xr.getEnvironmentBlendMode();M==="additive"?i.buffers.color.setClear(0,0,0,1,o):M==="alpha-blend"&&i.buffers.color.setClear(0,0,0,0,o),(n.autoClear||x)&&n.clear(n.autoClearColor,n.autoClearDepth,n.autoClearStencil),_&&(_.isCubeTexture||_.mapping===Xl)?(h===void 0&&(h=new nt(new ni(1,1,1),new Qt({name:"BackgroundCubeMaterial",uniforms:Vr(Ti.backgroundCube.uniforms),vertexShader:Ti.backgroundCube.vertexShader,fragmentShader:Ti.backgroundCube.fragmentShader,side:en,depthTest:!1,depthWrite:!1,fog:!1})),h.geometry.deleteAttribute("normal"),h.geometry.deleteAttribute("uv"),h.onBeforeRender=function(D,P,A){this.matrixWorld.copyPosition(A.matrixWorld)},Object.defineProperty(h.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),s.update(h)),h.material.uniforms.envMap.value=_,h.material.uniforms.flipEnvMap.value=_.isCubeTexture&&_.isRenderTargetTexture===!1?-1:1,h.material.uniforms.backgroundBlurriness.value=m.backgroundBlurriness,h.material.uniforms.backgroundIntensity.value=m.backgroundIntensity,h.material.toneMapped=Et.getTransfer(_.colorSpace)!==Lt,(u!==_||f!==_.version||d!==n.toneMapping)&&(h.material.needsUpdate=!0,u=_,f=_.version,d=n.toneMapping),h.layers.enableAll(),p.unshift(h,h.geometry,h.material,0,0,null)):_&&_.isTexture&&(c===void 0&&(c=new nt(new vn(2,2),new Qt({name:"BackgroundMaterial",uniforms:Vr(Ti.background.uniforms),vertexShader:Ti.background.vertexShader,fragmentShader:Ti.background.fragmentShader,side:Ci,depthTest:!1,depthWrite:!1,fog:!1})),c.geometry.deleteAttribute("normal"),Object.defineProperty(c.material,"map",{get:function(){return this.uniforms.t2D.value}}),s.update(c)),c.material.uniforms.t2D.value=_,c.material.uniforms.backgroundIntensity.value=m.backgroundIntensity,c.material.toneMapped=Et.getTransfer(_.colorSpace)!==Lt,_.matrixAutoUpdate===!0&&_.updateMatrix(),c.material.uniforms.uvTransform.value.copy(_.matrix),(u!==_||f!==_.version||d!==n.toneMapping)&&(c.material.needsUpdate=!0,u=_,f=_.version,d=n.toneMapping),c.layers.enableAll(),p.unshift(c,c.geometry,c.material,0,0,null))}function y(p,m){p.getRGB(nl,vp(n)),i.buffers.color.setClear(nl.r,nl.g,nl.b,m,o)}return{getClearColor:function(){return a},setClearColor:function(p,m=1){a.set(p),l=m,y(a,l)},getClearAlpha:function(){return l},setClearAlpha:function(p){l=p,y(a,l)},render:g}}function g1(n,e,t,i){let s=n.getParameter(n.MAX_VERTEX_ATTRIBS),r=i.isWebGL2?null:e.get("OES_vertex_array_object"),o=i.isWebGL2||r!==null,a={},l=p(null),c=l,h=!1;function u(T,N,H,q,Q){let $=!1;if(o){let se=y(q,H,N);c!==se&&(c=se,d(c.object)),$=m(T,q,H,Q),$&&x(T,q,H,Q)}else{let se=N.wireframe===!0;(c.geometry!==q.id||c.program!==H.id||c.wireframe!==se)&&(c.geometry=q.id,c.program=H.id,c.wireframe=se,$=!0)}Q!==null&&t.update(Q,n.ELEMENT_ARRAY_BUFFER),($||h)&&(h=!1,F(T,N,H,q),Q!==null&&n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,t.get(Q).buffer))}function f(){return i.isWebGL2?n.createVertexArray():r.createVertexArrayOES()}function d(T){return i.isWebGL2?n.bindVertexArray(T):r.bindVertexArrayOES(T)}function g(T){return i.isWebGL2?n.deleteVertexArray(T):r.deleteVertexArrayOES(T)}function y(T,N,H){let q=H.wireframe===!0,Q=a[T.id];Q===void 0&&(Q={},a[T.id]=Q);let $=Q[N.id];$===void 0&&($={},Q[N.id]=$);let se=$[q];return se===void 0&&(se=p(f()),$[q]=se),se}function p(T){let N=[],H=[],q=[];for(let Q=0;Q<s;Q++)N[Q]=0,H[Q]=0,q[Q]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:N,enabledAttributes:H,attributeDivisors:q,object:T,attributes:{},index:null}}function m(T,N,H,q){let Q=c.attributes,$=N.attributes,se=0,ae=H.getAttributes();for(let pe in ae)if(ae[pe].location>=0){let ne=Q[pe],Me=$[pe];if(Me===void 0&&(pe==="instanceMatrix"&&T.instanceMatrix&&(Me=T.instanceMatrix),pe==="instanceColor"&&T.instanceColor&&(Me=T.instanceColor)),ne===void 0||ne.attribute!==Me||Me&&ne.data!==Me.data)return!0;se++}return c.attributesNum!==se||c.index!==q}function x(T,N,H,q){let Q={},$=N.attributes,se=0,ae=H.getAttributes();for(let pe in ae)if(ae[pe].location>=0){let ne=$[pe];ne===void 0&&(pe==="instanceMatrix"&&T.instanceMatrix&&(ne=T.instanceMatrix),pe==="instanceColor"&&T.instanceColor&&(ne=T.instanceColor));let Me={};Me.attribute=ne,ne&&ne.data&&(Me.data=ne.data),Q[pe]=Me,se++}c.attributes=Q,c.attributesNum=se,c.index=q}function _(){let T=c.newAttributes;for(let N=0,H=T.length;N<H;N++)T[N]=0}function M(T){D(T,0)}function D(T,N){let H=c.newAttributes,q=c.enabledAttributes,Q=c.attributeDivisors;H[T]=1,q[T]===0&&(n.enableVertexAttribArray(T),q[T]=1),Q[T]!==N&&((i.isWebGL2?n:e.get("ANGLE_instanced_arrays"))[i.isWebGL2?"vertexAttribDivisor":"vertexAttribDivisorANGLE"](T,N),Q[T]=N)}function P(){let T=c.newAttributes,N=c.enabledAttributes;for(let H=0,q=N.length;H<q;H++)N[H]!==T[H]&&(n.disableVertexAttribArray(H),N[H]=0)}function A(T,N,H,q,Q,$,se){se===!0?n.vertexAttribIPointer(T,N,H,Q,$):n.vertexAttribPointer(T,N,H,q,Q,$)}function F(T,N,H,q){if(i.isWebGL2===!1&&(T.isInstancedMesh||q.isInstancedBufferGeometry)&&e.get("ANGLE_instanced_arrays")===null)return;_();let Q=q.attributes,$=H.getAttributes(),se=N.defaultAttributeValues;for(let ae in $){let pe=$[ae];if(pe.location>=0){let Z=Q[ae];if(Z===void 0&&(ae==="instanceMatrix"&&T.instanceMatrix&&(Z=T.instanceMatrix),ae==="instanceColor"&&T.instanceColor&&(Z=T.instanceColor)),Z!==void 0){let ne=Z.normalized,Me=Z.itemSize,Re=t.get(Z);if(Re===void 0)continue;let Ae=Re.buffer,Be=Re.type,Xe=Re.bytesPerElement,Le=i.isWebGL2===!0&&(Be===n.INT||Be===n.UNSIGNED_INT||Z.gpuType===ap);if(Z.isInterleavedBufferAttribute){let qe=Z.data,O=qe.stride,ye=Z.offset;if(qe.isInstancedInterleavedBuffer){for(let ee=0;ee<pe.locationSize;ee++)D(pe.location+ee,qe.meshPerAttribute);T.isInstancedMesh!==!0&&q._maxInstanceCount===void 0&&(q._maxInstanceCount=qe.meshPerAttribute*qe.count)}else for(let ee=0;ee<pe.locationSize;ee++)M(pe.location+ee);n.bindBuffer(n.ARRAY_BUFFER,Ae);for(let ee=0;ee<pe.locationSize;ee++)A(pe.location+ee,Me/pe.locationSize,Be,ne,O*Xe,(ye+Me/pe.locationSize*ee)*Xe,Le)}else{if(Z.isInstancedBufferAttribute){for(let qe=0;qe<pe.locationSize;qe++)D(pe.location+qe,Z.meshPerAttribute);T.isInstancedMesh!==!0&&q._maxInstanceCount===void 0&&(q._maxInstanceCount=Z.meshPerAttribute*Z.count)}else for(let qe=0;qe<pe.locationSize;qe++)M(pe.location+qe);n.bindBuffer(n.ARRAY_BUFFER,Ae);for(let qe=0;qe<pe.locationSize;qe++)A(pe.location+qe,Me/pe.locationSize,Be,ne,Me*Xe,Me/pe.locationSize*qe*Xe,Le)}}else if(se!==void 0){let ne=se[ae];if(ne!==void 0)switch(ne.length){case 2:n.vertexAttrib2fv(pe.location,ne);break;case 3:n.vertexAttrib3fv(pe.location,ne);break;case 4:n.vertexAttrib4fv(pe.location,ne);break;default:n.vertexAttrib1fv(pe.location,ne)}}}}P()}function E(){I();for(let T in a){let N=a[T];for(let H in N){let q=N[H];for(let Q in q)g(q[Q].object),delete q[Q];delete N[H]}delete a[T]}}function b(T){if(a[T.id]===void 0)return;let N=a[T.id];for(let H in N){let q=N[H];for(let Q in q)g(q[Q].object),delete q[Q];delete N[H]}delete a[T.id]}function L(T){for(let N in a){let H=a[N];if(H[T.id]===void 0)continue;let q=H[T.id];for(let Q in q)g(q[Q].object),delete q[Q];delete H[T.id]}}function I(){V(),h=!0,c!==l&&(c=l,d(c.object))}function V(){l.geometry=null,l.program=null,l.wireframe=!1}return{setup:u,reset:I,resetDefaultState:V,dispose:E,releaseStatesOfGeometry:b,releaseStatesOfProgram:L,initAttributes:_,enableAttribute:M,disableUnusedAttributes:P}}function y1(n,e,t,i){let s=i.isWebGL2,r;function o(h){r=h}function a(h,u){n.drawArrays(r,h,u),t.update(u,r,1)}function l(h,u,f){if(f===0)return;let d,g;if(s)d=n,g="drawArraysInstanced";else if(d=e.get("ANGLE_instanced_arrays"),g="drawArraysInstancedANGLE",d===null){console.error("THREE.WebGLBufferRenderer: using THREE.InstancedBufferGeometry but hardware does not support extension ANGLE_instanced_arrays.");return}d[g](r,h,u,f),t.update(u,r,f)}function c(h,u,f){if(f===0)return;let d=e.get("WEBGL_multi_draw");if(d===null)for(let g=0;g<f;g++)this.render(h[g],u[g]);else{d.multiDrawArraysWEBGL(r,h,0,u,0,f);let g=0;for(let y=0;y<f;y++)g+=u[y];t.update(g,r,1)}}this.setMode=o,this.render=a,this.renderInstances=l,this.renderMultiDraw=c}function _1(n,e,t){let i;function s(){if(i!==void 0)return i;if(e.has("EXT_texture_filter_anisotropic")===!0){let A=e.get("EXT_texture_filter_anisotropic");i=n.getParameter(A.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else i=0;return i}function r(A){if(A==="highp"){if(n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.HIGH_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.HIGH_FLOAT).precision>0)return"highp";A="mediump"}return A==="mediump"&&n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.MEDIUM_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let o=typeof WebGL2RenderingContext<"u"&&n.constructor.name==="WebGL2RenderingContext",a=t.precision!==void 0?t.precision:"highp",l=r(a);l!==a&&(console.warn("THREE.WebGLRenderer:",a,"not supported, using",l,"instead."),a=l);let c=o||e.has("WEBGL_draw_buffers"),h=t.logarithmicDepthBuffer===!0,u=n.getParameter(n.MAX_TEXTURE_IMAGE_UNITS),f=n.getParameter(n.MAX_VERTEX_TEXTURE_IMAGE_UNITS),d=n.getParameter(n.MAX_TEXTURE_SIZE),g=n.getParameter(n.MAX_CUBE_MAP_TEXTURE_SIZE),y=n.getParameter(n.MAX_VERTEX_ATTRIBS),p=n.getParameter(n.MAX_VERTEX_UNIFORM_VECTORS),m=n.getParameter(n.MAX_VARYING_VECTORS),x=n.getParameter(n.MAX_FRAGMENT_UNIFORM_VECTORS),_=f>0,M=o||e.has("OES_texture_float"),D=_&&M,P=o?n.getParameter(n.MAX_SAMPLES):0;return{isWebGL2:o,drawBuffers:c,getMaxAnisotropy:s,getMaxPrecision:r,precision:a,logarithmicDepthBuffer:h,maxTextures:u,maxVertexTextures:f,maxTextureSize:d,maxCubemapSize:g,maxAttributes:y,maxVertexUniforms:p,maxVaryings:m,maxFragmentUniforms:x,vertexTextures:_,floatFragmentTextures:M,floatVertexTextures:D,maxSamples:P}}function v1(n){let e=this,t=null,i=0,s=!1,r=!1,o=new Bn,a=new ut,l={value:null,needsUpdate:!1};this.uniform=l,this.numPlanes=0,this.numIntersection=0,this.init=function(u,f){let d=u.length!==0||f||i!==0||s;return s=f,i=u.length,d},this.beginShadows=function(){r=!0,h(null)},this.endShadows=function(){r=!1},this.setGlobalState=function(u,f){t=h(u,f,0)},this.setState=function(u,f,d){let g=u.clippingPlanes,y=u.clipIntersection,p=u.clipShadows,m=n.get(u);if(!s||g===null||g.length===0||r&&!p)r?h(null):c();else{let x=r?0:i,_=x*4,M=m.clippingState||null;l.value=M,M=h(g,f,_,d);for(let D=0;D!==_;++D)M[D]=t[D];m.clippingState=M,this.numIntersection=y?this.numPlanes:0,this.numPlanes+=x}};function c(){l.value!==t&&(l.value=t,l.needsUpdate=i>0),e.numPlanes=i,e.numIntersection=0}function h(u,f,d,g){let y=u!==null?u.length:0,p=null;if(y!==0){if(p=l.value,g!==!0||p===null){let m=d+y*4,x=f.matrixWorldInverse;a.getNormalMatrix(x),(p===null||p.length<m)&&(p=new Float32Array(m));for(let _=0,M=d;_!==y;++_,M+=4)o.copy(u[_]).applyMatrix4(x,a),o.normal.toArray(p,M),p[M+3]=o.constant}l.value=p,l.needsUpdate=!0}return e.numPlanes=y,e.numIntersection=0,p}}function x1(n){let e=new WeakMap;function t(o,a){return a===Ch?o.mapping=kr:a===Ph&&(o.mapping=Br),o}function i(o){if(o&&o.isTexture){let a=o.mapping;if(a===Ch||a===Ph)if(e.has(o)){let l=e.get(o).texture;return t(l,o.mapping)}else{let l=o.image;if(l&&l.height>0){let c=new Fh(l.height/2);return c.fromEquirectangularTexture(n,o),e.set(o,c),o.addEventListener("dispose",s),t(c.texture,o.mapping)}else return null}}return o}function s(o){let a=o.target;a.removeEventListener("dispose",s);let l=e.get(a);l!==void 0&&(e.delete(a),l.dispose())}function r(){e=new WeakMap}return{get:i,dispose:r}}var Gr=class extends Al{constructor(e=-1,t=1,i=1,s=-1,r=.1,o=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=i,this.bottom=s,this.near=r,this.far=o,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,i,s,r,o){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),i=(this.right+this.left)/2,s=(this.top+this.bottom)/2,r=i-e,o=i+e,a=s+t,l=s-t;if(this.view!==null&&this.view.enabled){let c=(this.right-this.left)/this.view.fullWidth/this.zoom,h=(this.top-this.bottom)/this.view.fullHeight/this.zoom;r+=c*this.view.offsetX,o=r+c*this.view.width,a-=h*this.view.offsetY,l=a-h*this.view.height}this.projectionMatrix.makeOrthographic(r,o,a,l,this.near,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}},Ur=4,Ed=[.125,.215,.35,.446,.526,.582],Gs=20,mh=new Gr,Sd=new ge,gh=null,yh=0,_h=0,Hs=(1+Math.sqrt(5))/2,Cr=1/Hs,Td=[new v(1,1,1),new v(-1,1,1),new v(1,1,-1),new v(-1,1,-1),new v(0,Hs,Cr),new v(0,Hs,-Cr),new v(Cr,0,Hs),new v(-Cr,0,Hs),new v(Hs,Cr,0),new v(-Hs,Cr,0)],Wr=class{constructor(e){this._renderer=e,this._pingPongRenderTarget=null,this._lodMax=0,this._cubeSize=0,this._lodPlanes=[],this._sizeLods=[],this._sigmas=[],this._blurMaterial=null,this._cubemapMaterial=null,this._equirectMaterial=null,this._compileMaterial(this._blurMaterial)}fromScene(e,t=0,i=.1,s=100){gh=this._renderer.getRenderTarget(),yh=this._renderer.getActiveCubeFace(),_h=this._renderer.getActiveMipmapLevel(),this._setSize(256);let r=this._allocateTargets();return r.depthBuffer=!0,this._sceneToCubeUV(e,i,s,r),t>0&&this._blur(r,0,0,t),this._applyPMREM(r),this._cleanup(r),r}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=Rd(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=Ad(),this._compileMaterial(this._equirectMaterial))}dispose(){this._dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose()}_setSize(e){this._lodMax=Math.floor(Math.log2(e)),this._cubeSize=Math.pow(2,this._lodMax)}_dispose(){this._blurMaterial!==null&&this._blurMaterial.dispose(),this._pingPongRenderTarget!==null&&this._pingPongRenderTarget.dispose();for(let e=0;e<this._lodPlanes.length;e++)this._lodPlanes[e].dispose()}_cleanup(e){this._renderer.setRenderTarget(gh,yh,_h),e.scissorTest=!1,il(e,0,0,e.width,e.height)}_fromTexture(e,t){e.mapping===kr||e.mapping===Br?this._setSize(e.image.length===0?16:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4),gh=this._renderer.getRenderTarget(),yh=this._renderer.getActiveCubeFace(),_h=this._renderer.getActiveMipmapLevel();let i=t||this._allocateTargets();return this._textureToCubeUV(e,i),this._applyPMREM(i),this._cleanup(i),i}_allocateTargets(){let e=3*Math.max(this._cubeSize,112),t=4*this._cubeSize,i={magFilter:ei,minFilter:ei,generateMipmaps:!1,type:Hn,format:gi,colorSpace:Zi,depthBuffer:!1},s=wd(e,t,i);if(this._pingPongRenderTarget===null||this._pingPongRenderTarget.width!==e||this._pingPongRenderTarget.height!==t){this._pingPongRenderTarget!==null&&this._dispose(),this._pingPongRenderTarget=wd(e,t,i);let{_lodMax:r}=this;({sizeLods:this._sizeLods,lodPlanes:this._lodPlanes,sigmas:this._sigmas}=b1(r)),this._blurMaterial=M1(r,e,t)}return s}_compileMaterial(e){let t=new nt(this._lodPlanes[0],e);this._renderer.compile(t,mh)}_sceneToCubeUV(e,t,i,s){let a=new yn(90,1,t,i),l=[1,-1,1,1,1,1],c=[1,1,1,-1,-1,-1],h=this._renderer,u=h.autoClear,f=h.toneMapping;h.getClearColor(Sd),h.toneMapping=ds,h.autoClear=!1;let d=new jt({name:"PMREM.Background",side:en,depthWrite:!1,depthTest:!1}),g=new nt(new ni,d),y=!1,p=e.background;p?p.isColor&&(d.color.copy(p),e.background=null,y=!0):(d.color.copy(Sd),y=!0);for(let m=0;m<6;m++){let x=m%3;x===0?(a.up.set(0,l[m],0),a.lookAt(c[m],0,0)):x===1?(a.up.set(0,0,l[m]),a.lookAt(0,c[m],0)):(a.up.set(0,l[m],0),a.lookAt(0,0,c[m]));let _=this._cubeSize;il(s,x*_,m>2?_:0,_,_),h.setRenderTarget(s),y&&h.render(g,a),h.render(e,a)}g.geometry.dispose(),g.material.dispose(),h.toneMapping=f,h.autoClear=u,e.background=p}_textureToCubeUV(e,t){let i=this._renderer,s=e.mapping===kr||e.mapping===Br;s?(this._cubemapMaterial===null&&(this._cubemapMaterial=Rd()),this._cubemapMaterial.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):this._equirectMaterial===null&&(this._equirectMaterial=Ad());let r=s?this._cubemapMaterial:this._equirectMaterial,o=new nt(this._lodPlanes[0],r),a=r.uniforms;a.envMap.value=e;let l=this._cubeSize;il(t,0,0,3*l,2*l),i.setRenderTarget(t),i.render(o,mh)}_applyPMREM(e){let t=this._renderer,i=t.autoClear;t.autoClear=!1;for(let s=1;s<this._lodPlanes.length;s++){let r=Math.sqrt(this._sigmas[s]*this._sigmas[s]-this._sigmas[s-1]*this._sigmas[s-1]),o=Td[(s-1)%Td.length];this._blur(e,s-1,s,r,o)}t.autoClear=i}_blur(e,t,i,s,r){let o=this._pingPongRenderTarget;this._halfBlur(e,o,t,i,s,"latitudinal",r),this._halfBlur(o,e,i,i,s,"longitudinal",r)}_halfBlur(e,t,i,s,r,o,a){let l=this._renderer,c=this._blurMaterial;o!=="latitudinal"&&o!=="longitudinal"&&console.error("blur direction must be either latitudinal or longitudinal!");let h=3,u=new nt(this._lodPlanes[s],c),f=c.uniforms,d=this._sizeLods[i]-1,g=isFinite(r)?Math.PI/(2*d):2*Math.PI/(2*Gs-1),y=r/g,p=isFinite(r)?1+Math.floor(h*y):Gs;p>Gs&&console.warn(`sigmaRadians, ${r}, is too large and will clip, as it requested ${p} samples when the maximum is set to ${Gs}`);let m=[],x=0;for(let A=0;A<Gs;++A){let F=A/y,E=Math.exp(-F*F/2);m.push(E),A===0?x+=E:A<p&&(x+=2*E)}for(let A=0;A<m.length;A++)m[A]=m[A]/x;f.envMap.value=e.texture,f.samples.value=p,f.weights.value=m,f.latitudinal.value=o==="latitudinal",a&&(f.poleAxis.value=a);let{_lodMax:_}=this;f.dTheta.value=g,f.mipInt.value=_-i;let M=this._sizeLods[s],D=3*M*(s>_-Ur?s-_+Ur:0),P=4*(this._cubeSize-M);il(t,D,P,3*M,2*M),l.setRenderTarget(t),l.render(u,mh)}};function b1(n){let e=[],t=[],i=[],s=n,r=n-Ur+1+Ed.length;for(let o=0;o<r;o++){let a=Math.pow(2,s);t.push(a);let l=1/a;o>n-Ur?l=Ed[o-n+Ur-1]:o===0&&(l=0),i.push(l);let c=1/(a-2),h=-c,u=1+c,f=[h,h,u,h,u,u,h,h,u,u,h,u],d=6,g=6,y=3,p=2,m=1,x=new Float32Array(y*g*d),_=new Float32Array(p*g*d),M=new Float32Array(m*g*d);for(let P=0;P<d;P++){let A=P%3*2/3-1,F=P>2?0:-1,E=[A,F,0,A+2/3,F,0,A+2/3,F+1,0,A,F,0,A+2/3,F+1,0,A,F+1,0];x.set(E,y*g*P),_.set(f,p*g*P);let b=[P,P,P,P,P,P];M.set(b,m*g*P)}let D=new Ft;D.setAttribute("position",new _n(x,y)),D.setAttribute("uv",new _n(_,p)),D.setAttribute("faceIndex",new _n(M,m)),e.push(D),s>Ur&&s--}return{lodPlanes:e,sizeLods:t,sigmas:i}}function wd(n,e,t){let i=new un(n,e,t);return i.texture.mapping=Xl,i.texture.name="PMREM.cubeUv",i.scissorTest=!0,i}function il(n,e,t,i,s){n.viewport.set(e,t,i,s),n.scissor.set(e,t,i,s)}function M1(n,e,t){let i=new Float32Array(Gs),s=new v(0,1,0);return new Qt({name:"SphericalGaussianBlur",defines:{n:Gs,CUBEUV_TEXEL_WIDTH:1/e,CUBEUV_TEXEL_HEIGHT:1/t,CUBEUV_MAX_MIP:`${n}.0`},uniforms:{envMap:{value:null},samples:{value:1},weights:{value:i},latitudinal:{value:!1},dTheta:{value:0},mipInt:{value:0},poleAxis:{value:s}},vertexShader:wu(),fragmentShader:`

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
		`,blending:Ai,depthTest:!1,depthWrite:!1})}function Ad(){return new Qt({name:"EquirectangularToCubeUV",uniforms:{envMap:{value:null}},vertexShader:wu(),fragmentShader:`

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
		`,blending:Ai,depthTest:!1,depthWrite:!1})}function Rd(){return new Qt({name:"CubemapToCubeUV",uniforms:{envMap:{value:null},flipEnvMap:{value:-1}},vertexShader:wu(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			uniform float flipEnvMap;

			varying vec3 vOutputDirection;

			uniform samplerCube envMap;

			void main() {

				gl_FragColor = textureCube( envMap, vec3( flipEnvMap * vOutputDirection.x, vOutputDirection.yz ) );

			}
		`,blending:Ai,depthTest:!1,depthWrite:!1})}function wu(){return`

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
	`}function E1(n){let e=new WeakMap,t=null;function i(a){if(a&&a.isTexture){let l=a.mapping,c=l===Ch||l===Ph,h=l===kr||l===Br;if(c||h)if(a.isRenderTargetTexture&&a.needsPMREMUpdate===!0){a.needsPMREMUpdate=!1;let u=e.get(a);return t===null&&(t=new Wr(n)),u=c?t.fromEquirectangular(a,u):t.fromCubemap(a,u),e.set(a,u),u.texture}else{if(e.has(a))return e.get(a).texture;{let u=a.image;if(c&&u&&u.height>0||h&&u&&s(u)){t===null&&(t=new Wr(n));let f=c?t.fromEquirectangular(a):t.fromCubemap(a);return e.set(a,f),a.addEventListener("dispose",r),f.texture}else return null}}}return a}function s(a){let l=0,c=6;for(let h=0;h<c;h++)a[h]!==void 0&&l++;return l===c}function r(a){let l=a.target;l.removeEventListener("dispose",r);let c=e.get(l);c!==void 0&&(e.delete(l),c.dispose())}function o(){e=new WeakMap,t!==null&&(t.dispose(),t=null)}return{get:i,dispose:o}}function S1(n){let e={};function t(i){if(e[i]!==void 0)return e[i];let s;switch(i){case"WEBGL_depth_texture":s=n.getExtension("WEBGL_depth_texture")||n.getExtension("MOZ_WEBGL_depth_texture")||n.getExtension("WEBKIT_WEBGL_depth_texture");break;case"EXT_texture_filter_anisotropic":s=n.getExtension("EXT_texture_filter_anisotropic")||n.getExtension("MOZ_EXT_texture_filter_anisotropic")||n.getExtension("WEBKIT_EXT_texture_filter_anisotropic");break;case"WEBGL_compressed_texture_s3tc":s=n.getExtension("WEBGL_compressed_texture_s3tc")||n.getExtension("MOZ_WEBGL_compressed_texture_s3tc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_s3tc");break;case"WEBGL_compressed_texture_pvrtc":s=n.getExtension("WEBGL_compressed_texture_pvrtc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_pvrtc");break;default:s=n.getExtension(i)}return e[i]=s,s}return{has:function(i){return t(i)!==null},init:function(i){i.isWebGL2?(t("EXT_color_buffer_float"),t("WEBGL_clip_cull_distance")):(t("WEBGL_depth_texture"),t("OES_texture_float"),t("OES_texture_half_float"),t("OES_texture_half_float_linear"),t("OES_standard_derivatives"),t("OES_element_index_uint"),t("OES_vertex_array_object"),t("ANGLE_instanced_arrays")),t("OES_texture_float_linear"),t("EXT_color_buffer_half_float"),t("WEBGL_multisampled_render_to_texture")},get:function(i){let s=t(i);return s===null&&console.warn("THREE.WebGLRenderer: "+i+" extension not supported."),s}}}function T1(n,e,t,i){let s={},r=new WeakMap;function o(u){let f=u.target;f.index!==null&&e.remove(f.index);for(let g in f.attributes)e.remove(f.attributes[g]);for(let g in f.morphAttributes){let y=f.morphAttributes[g];for(let p=0,m=y.length;p<m;p++)e.remove(y[p])}f.removeEventListener("dispose",o),delete s[f.id];let d=r.get(f);d&&(e.remove(d),r.delete(f)),i.releaseStatesOfGeometry(f),f.isInstancedBufferGeometry===!0&&delete f._maxInstanceCount,t.memory.geometries--}function a(u,f){return s[f.id]===!0||(f.addEventListener("dispose",o),s[f.id]=!0,t.memory.geometries++),f}function l(u){let f=u.attributes;for(let g in f)e.update(f[g],n.ARRAY_BUFFER);let d=u.morphAttributes;for(let g in d){let y=d[g];for(let p=0,m=y.length;p<m;p++)e.update(y[p],n.ARRAY_BUFFER)}}function c(u){let f=[],d=u.index,g=u.attributes.position,y=0;if(d!==null){let x=d.array;y=d.version;for(let _=0,M=x.length;_<M;_+=3){let D=x[_+0],P=x[_+1],A=x[_+2];f.push(D,P,P,A,A,D)}}else if(g!==void 0){let x=g.array;y=g.version;for(let _=0,M=x.length/3-1;_<M;_+=3){let D=_+0,P=_+1,A=_+2;f.push(D,P,P,A,A,D)}}else return;let p=new(yp(f)?wl:Tl)(f,1);p.version=y;let m=r.get(u);m&&e.remove(m),r.set(u,p)}function h(u){let f=r.get(u);if(f){let d=u.index;d!==null&&f.version<d.version&&c(u)}else c(u);return r.get(u)}return{get:a,update:l,getWireframeAttribute:h}}function w1(n,e,t,i){let s=i.isWebGL2,r;function o(d){r=d}let a,l;function c(d){a=d.type,l=d.bytesPerElement}function h(d,g){n.drawElements(r,g,a,d*l),t.update(g,r,1)}function u(d,g,y){if(y===0)return;let p,m;if(s)p=n,m="drawElementsInstanced";else if(p=e.get("ANGLE_instanced_arrays"),m="drawElementsInstancedANGLE",p===null){console.error("THREE.WebGLIndexedBufferRenderer: using THREE.InstancedBufferGeometry but hardware does not support extension ANGLE_instanced_arrays.");return}p[m](r,g,a,d*l,y),t.update(g,r,y)}function f(d,g,y){if(y===0)return;let p=e.get("WEBGL_multi_draw");if(p===null)for(let m=0;m<y;m++)this.render(d[m]/l,g[m]);else{p.multiDrawElementsWEBGL(r,g,0,a,d,0,y);let m=0;for(let x=0;x<y;x++)m+=g[x];t.update(m,r,1)}}this.setMode=o,this.setIndex=c,this.render=h,this.renderInstances=u,this.renderMultiDraw=f}function A1(n){let e={geometries:0,textures:0},t={frame:0,calls:0,triangles:0,points:0,lines:0};function i(r,o,a){switch(t.calls++,o){case n.TRIANGLES:t.triangles+=a*(r/3);break;case n.LINES:t.lines+=a*(r/2);break;case n.LINE_STRIP:t.lines+=a*(r-1);break;case n.LINE_LOOP:t.lines+=a*r;break;case n.POINTS:t.points+=a*r;break;default:console.error("THREE.WebGLInfo: Unknown draw mode:",o);break}}function s(){t.calls=0,t.triangles=0,t.points=0,t.lines=0}return{memory:e,render:t,programs:null,autoReset:!0,reset:s,update:i}}function R1(n,e){return n[0]-e[0]}function C1(n,e){return Math.abs(e[1])-Math.abs(n[1])}function P1(n,e,t){let i={},s=new Float32Array(8),r=new WeakMap,o=new Bt,a=[];for(let c=0;c<8;c++)a[c]=[c,0];function l(c,h,u){let f=c.morphTargetInfluences;if(e.isWebGL2===!0){let d=h.morphAttributes.position||h.morphAttributes.normal||h.morphAttributes.color,g=d!==void 0?d.length:0,y=r.get(h);if(y===void 0||y.count!==g){let T=function(){I.dispose(),r.delete(h),h.removeEventListener("dispose",T)};y!==void 0&&y.texture.dispose();let x=h.morphAttributes.position!==void 0,_=h.morphAttributes.normal!==void 0,M=h.morphAttributes.color!==void 0,D=h.morphAttributes.position||[],P=h.morphAttributes.normal||[],A=h.morphAttributes.color||[],F=0;x===!0&&(F=1),_===!0&&(F=2),M===!0&&(F=3);let E=h.attributes.position.count*F,b=1;E>e.maxTextureSize&&(b=Math.ceil(E/e.maxTextureSize),E=e.maxTextureSize);let L=new Float32Array(E*b*4*g),I=new El(L,E,b,g);I.type=hs,I.needsUpdate=!0;let V=F*4;for(let N=0;N<g;N++){let H=D[N],q=P[N],Q=A[N],$=E*b*4*N;for(let se=0;se<H.count;se++){let ae=se*V;x===!0&&(o.fromBufferAttribute(H,se),L[$+ae+0]=o.x,L[$+ae+1]=o.y,L[$+ae+2]=o.z,L[$+ae+3]=0),_===!0&&(o.fromBufferAttribute(q,se),L[$+ae+4]=o.x,L[$+ae+5]=o.y,L[$+ae+6]=o.z,L[$+ae+7]=0),M===!0&&(o.fromBufferAttribute(Q,se),L[$+ae+8]=o.x,L[$+ae+9]=o.y,L[$+ae+10]=o.z,L[$+ae+11]=Q.itemSize===4?o.w:1)}}y={count:g,texture:I,size:new j(E,b)},r.set(h,y),h.addEventListener("dispose",T)}let p=0;for(let x=0;x<f.length;x++)p+=f[x];let m=h.morphTargetsRelative?1:1-p;u.getUniforms().setValue(n,"morphTargetBaseInfluence",m),u.getUniforms().setValue(n,"morphTargetInfluences",f),u.getUniforms().setValue(n,"morphTargetsTexture",y.texture,t),u.getUniforms().setValue(n,"morphTargetsTextureSize",y.size)}else{let d=f===void 0?0:f.length,g=i[h.id];if(g===void 0||g.length!==d){g=[];for(let _=0;_<d;_++)g[_]=[_,0];i[h.id]=g}for(let _=0;_<d;_++){let M=g[_];M[0]=_,M[1]=f[_]}g.sort(C1);for(let _=0;_<8;_++)_<d&&g[_][1]?(a[_][0]=g[_][0],a[_][1]=g[_][1]):(a[_][0]=Number.MAX_SAFE_INTEGER,a[_][1]=0);a.sort(R1);let y=h.morphAttributes.position,p=h.morphAttributes.normal,m=0;for(let _=0;_<8;_++){let M=a[_],D=M[0],P=M[1];D!==Number.MAX_SAFE_INTEGER&&P?(y&&h.getAttribute("morphTarget"+_)!==y[D]&&h.setAttribute("morphTarget"+_,y[D]),p&&h.getAttribute("morphNormal"+_)!==p[D]&&h.setAttribute("morphNormal"+_,p[D]),s[_]=P,m+=P):(y&&h.hasAttribute("morphTarget"+_)===!0&&h.deleteAttribute("morphTarget"+_),p&&h.hasAttribute("morphNormal"+_)===!0&&h.deleteAttribute("morphNormal"+_),s[_]=0)}let x=h.morphTargetsRelative?1:1-m;u.getUniforms().setValue(n,"morphTargetBaseInfluence",x),u.getUniforms().setValue(n,"morphTargetInfluences",s)}}return{update:l}}function I1(n,e,t,i){let s=new WeakMap;function r(l){let c=i.render.frame,h=l.geometry,u=e.get(l,h);if(s.get(u)!==c&&(e.update(u),s.set(u,c)),l.isInstancedMesh&&(l.hasEventListener("dispose",a)===!1&&l.addEventListener("dispose",a),s.get(l)!==c&&(t.update(l.instanceMatrix,n.ARRAY_BUFFER),l.instanceColor!==null&&t.update(l.instanceColor,n.ARRAY_BUFFER),s.set(l,c))),l.isSkinnedMesh){let f=l.skeleton;s.get(f)!==c&&(f.update(),s.set(f,c))}return u}function o(){s=new WeakMap}function a(l){let c=l.target;c.removeEventListener("dispose",a),t.remove(c.instanceMatrix),c.instanceColor!==null&&t.remove(c.instanceColor)}return{update:r,dispose:o}}var Cl=class extends ti{constructor(e,t,i,s,r,o,a,l,c,h){if(h=h!==void 0?h:qs,h!==qs&&h!==Hr)throw new Error("DepthTexture format must be either THREE.DepthFormat or THREE.DepthStencilFormat");i===void 0&&h===qs&&(i=cs),i===void 0&&h===Hr&&(i=Xs),super(null,s,r,o,a,l,h,i,c),this.isDepthTexture=!0,this.image={width:e,height:t},this.magFilter=a!==void 0?a:Rn,this.minFilter=l!==void 0?l:Rn,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.compareFunction=e.compareFunction,this}toJSON(e){let t=super.toJSON(e);return this.compareFunction!==null&&(t.compareFunction=this.compareFunction),t}},bp=new ti,Mp=new Cl(1,1);Mp.compareFunction=gp;var Ep=new El,Sp=new zh,Tp=new Rl,Cd=[],Pd=[],Id=new Float32Array(16),Ld=new Float32Array(9),Dd=new Float32Array(4);function Kr(n,e,t){let i=n[0];if(i<=0||i>0)return n;let s=e*t,r=Cd[s];if(r===void 0&&(r=new Float32Array(s),Cd[s]=r),e!==0){i.toArray(r,0);for(let o=1,a=0;o!==e;++o)a+=t,n[o].toArray(r,a)}return r}function nn(n,e){if(n.length!==e.length)return!1;for(let t=0,i=n.length;t<i;t++)if(n[t]!==e[t])return!1;return!0}function sn(n,e){for(let t=0,i=e.length;t<i;t++)n[t]=e[t]}function Zl(n,e){let t=Pd[e];t===void 0&&(t=new Int32Array(e),Pd[e]=t);for(let i=0;i!==e;++i)t[i]=n.allocateTextureUnit();return t}function L1(n,e){let t=this.cache;t[0]!==e&&(n.uniform1f(this.addr,e),t[0]=e)}function D1(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2f(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(nn(t,e))return;n.uniform2fv(this.addr,e),sn(t,e)}}function U1(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3f(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else if(e.r!==void 0)(t[0]!==e.r||t[1]!==e.g||t[2]!==e.b)&&(n.uniform3f(this.addr,e.r,e.g,e.b),t[0]=e.r,t[1]=e.g,t[2]=e.b);else{if(nn(t,e))return;n.uniform3fv(this.addr,e),sn(t,e)}}function N1(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4f(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(nn(t,e))return;n.uniform4fv(this.addr,e),sn(t,e)}}function z1(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(nn(t,e))return;n.uniformMatrix2fv(this.addr,!1,e),sn(t,e)}else{if(nn(t,i))return;Dd.set(i),n.uniformMatrix2fv(this.addr,!1,Dd),sn(t,i)}}function O1(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(nn(t,e))return;n.uniformMatrix3fv(this.addr,!1,e),sn(t,e)}else{if(nn(t,i))return;Ld.set(i),n.uniformMatrix3fv(this.addr,!1,Ld),sn(t,i)}}function F1(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(nn(t,e))return;n.uniformMatrix4fv(this.addr,!1,e),sn(t,e)}else{if(nn(t,i))return;Id.set(i),n.uniformMatrix4fv(this.addr,!1,Id),sn(t,i)}}function k1(n,e){let t=this.cache;t[0]!==e&&(n.uniform1i(this.addr,e),t[0]=e)}function B1(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2i(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(nn(t,e))return;n.uniform2iv(this.addr,e),sn(t,e)}}function H1(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3i(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(nn(t,e))return;n.uniform3iv(this.addr,e),sn(t,e)}}function V1(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4i(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(nn(t,e))return;n.uniform4iv(this.addr,e),sn(t,e)}}function G1(n,e){let t=this.cache;t[0]!==e&&(n.uniform1ui(this.addr,e),t[0]=e)}function W1(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2ui(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(nn(t,e))return;n.uniform2uiv(this.addr,e),sn(t,e)}}function X1(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3ui(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(nn(t,e))return;n.uniform3uiv(this.addr,e),sn(t,e)}}function q1(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4ui(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(nn(t,e))return;n.uniform4uiv(this.addr,e),sn(t,e)}}function Y1(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s);let r=this.type===n.SAMPLER_2D_SHADOW?Mp:bp;t.setTexture2D(e||r,s)}function Z1(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture3D(e||Sp,s)}function J1(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTextureCube(e||Tp,s)}function K1(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture2DArray(e||Ep,s)}function $1(n){switch(n){case 5126:return L1;case 35664:return D1;case 35665:return U1;case 35666:return N1;case 35674:return z1;case 35675:return O1;case 35676:return F1;case 5124:case 35670:return k1;case 35667:case 35671:return B1;case 35668:case 35672:return H1;case 35669:case 35673:return V1;case 5125:return G1;case 36294:return W1;case 36295:return X1;case 36296:return q1;case 35678:case 36198:case 36298:case 36306:case 35682:return Y1;case 35679:case 36299:case 36307:return Z1;case 35680:case 36300:case 36308:case 36293:return J1;case 36289:case 36303:case 36311:case 36292:return K1}}function j1(n,e){n.uniform1fv(this.addr,e)}function Q1(n,e){let t=Kr(e,this.size,2);n.uniform2fv(this.addr,t)}function ev(n,e){let t=Kr(e,this.size,3);n.uniform3fv(this.addr,t)}function tv(n,e){let t=Kr(e,this.size,4);n.uniform4fv(this.addr,t)}function nv(n,e){let t=Kr(e,this.size,4);n.uniformMatrix2fv(this.addr,!1,t)}function iv(n,e){let t=Kr(e,this.size,9);n.uniformMatrix3fv(this.addr,!1,t)}function sv(n,e){let t=Kr(e,this.size,16);n.uniformMatrix4fv(this.addr,!1,t)}function rv(n,e){n.uniform1iv(this.addr,e)}function ov(n,e){n.uniform2iv(this.addr,e)}function av(n,e){n.uniform3iv(this.addr,e)}function lv(n,e){n.uniform4iv(this.addr,e)}function cv(n,e){n.uniform1uiv(this.addr,e)}function hv(n,e){n.uniform2uiv(this.addr,e)}function uv(n,e){n.uniform3uiv(this.addr,e)}function fv(n,e){n.uniform4uiv(this.addr,e)}function dv(n,e,t){let i=this.cache,s=e.length,r=Zl(t,s);nn(i,r)||(n.uniform1iv(this.addr,r),sn(i,r));for(let o=0;o!==s;++o)t.setTexture2D(e[o]||bp,r[o])}function pv(n,e,t){let i=this.cache,s=e.length,r=Zl(t,s);nn(i,r)||(n.uniform1iv(this.addr,r),sn(i,r));for(let o=0;o!==s;++o)t.setTexture3D(e[o]||Sp,r[o])}function mv(n,e,t){let i=this.cache,s=e.length,r=Zl(t,s);nn(i,r)||(n.uniform1iv(this.addr,r),sn(i,r));for(let o=0;o!==s;++o)t.setTextureCube(e[o]||Tp,r[o])}function gv(n,e,t){let i=this.cache,s=e.length,r=Zl(t,s);nn(i,r)||(n.uniform1iv(this.addr,r),sn(i,r));for(let o=0;o!==s;++o)t.setTexture2DArray(e[o]||Ep,r[o])}function yv(n){switch(n){case 5126:return j1;case 35664:return Q1;case 35665:return ev;case 35666:return tv;case 35674:return nv;case 35675:return iv;case 35676:return sv;case 5124:case 35670:return rv;case 35667:case 35671:return ov;case 35668:case 35672:return av;case 35669:case 35673:return lv;case 5125:return cv;case 36294:return hv;case 36295:return uv;case 36296:return fv;case 35678:case 36198:case 36298:case 36306:case 35682:return dv;case 35679:case 36299:case 36307:return pv;case 35680:case 36300:case 36308:case 36293:return mv;case 36289:case 36303:case 36311:case 36292:return gv}}var kh=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.setValue=$1(t.type)}},Bh=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=yv(t.type)}},Hh=class{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,i){let s=this.seq;for(let r=0,o=s.length;r!==o;++r){let a=s[r];a.setValue(e,t[a.id],i)}}},vh=/(\w+)(\])?(\[|\.)?/g;function Ud(n,e){n.seq.push(e),n.map[e.id]=e}function _v(n,e,t){let i=n.name,s=i.length;for(vh.lastIndex=0;;){let r=vh.exec(i),o=vh.lastIndex,a=r[1],l=r[2]==="]",c=r[3];if(l&&(a=a|0),c===void 0||c==="["&&o+2===s){Ud(t,c===void 0?new kh(a,n,e):new Bh(a,n,e));break}else{let u=t.map[a];u===void 0&&(u=new Hh(a),Ud(t,u)),t=u}}}var Fr=class{constructor(e,t){this.seq=[],this.map={};let i=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let s=0;s<i;++s){let r=e.getActiveUniform(t,s),o=e.getUniformLocation(t,r.name);_v(r,o,this)}}setValue(e,t,i,s){let r=this.map[t];r!==void 0&&r.setValue(e,i,s)}setOptional(e,t,i){let s=t[i];s!==void 0&&this.setValue(e,i,s)}static upload(e,t,i,s){for(let r=0,o=t.length;r!==o;++r){let a=t[r],l=i[a.id];l.needsUpdate!==!1&&a.setValue(e,l.value,s)}}static seqWithValue(e,t){let i=[];for(let s=0,r=e.length;s!==r;++s){let o=e[s];o.id in t&&i.push(o)}return i}};function Nd(n,e,t){let i=n.createShader(e);return n.shaderSource(i,t),n.compileShader(i),i}var vv=37297,xv=0;function bv(n,e){let t=n.split(`
`),i=[],s=Math.max(e-6,0),r=Math.min(e+6,t.length);for(let o=s;o<r;o++){let a=o+1;i.push(`${a===e?">":" "} ${a}: ${t[o]}`)}return i.join(`
`)}function Mv(n){let e=Et.getPrimaries(Et.workingColorSpace),t=Et.getPrimaries(n),i;switch(e===t?i="":e===yl&&t===gl?i="LinearDisplayP3ToLinearSRGB":e===gl&&t===yl&&(i="LinearSRGBToLinearDisplayP3"),n){case Zi:case ql:return[i,"LinearTransferOETF"];case Yt:case Su:return[i,"sRGBTransferOETF"];default:return console.warn("THREE.WebGLProgram: Unsupported color space:",n),[i,"LinearTransferOETF"]}}function zd(n,e,t){let i=n.getShaderParameter(e,n.COMPILE_STATUS),s=n.getShaderInfoLog(e).trim();if(i&&s==="")return"";let r=/ERROR: 0:(\d+)/.exec(s);if(r){let o=parseInt(r[1]);return t.toUpperCase()+`

`+s+`

`+bv(n.getShaderSource(e),o)}else return s}function Ev(n,e){let t=Mv(e);return`vec4 ${n}( vec4 value ) { return ${t[0]}( ${t[1]}( value ) ); }`}function Sv(n,e){let t;switch(e){case vu:t="Linear";break;case xu:t="Reinhard";break;case bu:t="OptimizedCineon";break;case ta:t="ACESFilmic";break;case Mu:t="AgX";break;case Nm:t="Custom";break;default:console.warn("THREE.WebGLProgram: Unsupported toneMapping:",e),t="Linear"}return"vec3 "+n+"( vec3 color ) { return "+t+"ToneMapping( color ); }"}function Tv(n){return[n.extensionDerivatives||n.envMapCubeUVHeight||n.bumpMap||n.normalMapTangentSpace||n.clearcoatNormalMap||n.flatShading||n.shaderID==="physical"?"#extension GL_OES_standard_derivatives : enable":"",(n.extensionFragDepth||n.logarithmicDepthBuffer)&&n.rendererExtensionFragDepth?"#extension GL_EXT_frag_depth : enable":"",n.extensionDrawBuffers&&n.rendererExtensionDrawBuffers?"#extension GL_EXT_draw_buffers : require":"",(n.extensionShaderTextureLOD||n.envMap||n.transmission)&&n.rendererExtensionShaderTextureLod?"#extension GL_EXT_shader_texture_lod : enable":""].filter(Nr).join(`
`)}function wv(n){return[n.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":""].filter(Nr).join(`
`)}function Av(n){let e=[];for(let t in n){let i=n[t];i!==!1&&e.push("#define "+t+" "+i)}return e.join(`
`)}function Rv(n,e){let t={},i=n.getProgramParameter(e,n.ACTIVE_ATTRIBUTES);for(let s=0;s<i;s++){let r=n.getActiveAttrib(e,s),o=r.name,a=1;r.type===n.FLOAT_MAT2&&(a=2),r.type===n.FLOAT_MAT3&&(a=3),r.type===n.FLOAT_MAT4&&(a=4),t[o]={type:r.type,location:n.getAttribLocation(e,o),locationSize:a}}return t}function Nr(n){return n!==""}function Od(n,e){let t=e.numSpotLightShadows+e.numSpotLightMaps-e.numSpotLightShadowsWithMaps;return n.replace(/NUM_DIR_LIGHTS/g,e.numDirLights).replace(/NUM_SPOT_LIGHTS/g,e.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,e.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,t).replace(/NUM_RECT_AREA_LIGHTS/g,e.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,e.numPointLights).replace(/NUM_HEMI_LIGHTS/g,e.numHemiLights).replace(/NUM_DIR_LIGHT_SHADOWS/g,e.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,e.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,e.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,e.numPointLightShadows)}function Fd(n,e){return n.replace(/NUM_CLIPPING_PLANES/g,e.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,e.numClippingPlanes-e.numClipIntersection)}var Cv=/^[ \t]*#include +<([\w\d./]+)>/gm;function Vh(n){return n.replace(Cv,Iv)}var Pv=new Map([["encodings_fragment","colorspace_fragment"],["encodings_pars_fragment","colorspace_pars_fragment"],["output_fragment","opaque_fragment"]]);function Iv(n,e){let t=it[e];if(t===void 0){let i=Pv.get(e);if(i!==void 0)t=it[i],console.warn('THREE.WebGLRenderer: Shader chunk "%s" has been deprecated. Use "%s" instead.',e,i);else throw new Error("Can not resolve #include <"+e+">")}return Vh(t)}var Lv=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function kd(n){return n.replace(Lv,Dv)}function Dv(n,e,t,i){let s="";for(let r=parseInt(e);r<parseInt(t);r++)s+=i.replace(/\[\s*i\s*\]/g,"[ "+r+" ]").replace(/UNROLLED_LOOP_INDEX/g,r);return s}function Bd(n){let e="precision "+n.precision+` float;
precision `+n.precision+" int;";return n.precision==="highp"?e+=`
#define HIGH_PRECISION`:n.precision==="mediump"?e+=`
#define MEDIUM_PRECISION`:n.precision==="lowp"&&(e+=`
#define LOW_PRECISION`),e}function Uv(n){let e="SHADOWMAP_TYPE_BASIC";return n.shadowMapType===sp?e="SHADOWMAP_TYPE_PCF":n.shadowMapType===_u?e="SHADOWMAP_TYPE_PCF_SOFT":n.shadowMapType===qi&&(e="SHADOWMAP_TYPE_VSM"),e}function Nv(n){let e="ENVMAP_TYPE_CUBE";if(n.envMap)switch(n.envMapMode){case kr:case Br:e="ENVMAP_TYPE_CUBE";break;case Xl:e="ENVMAP_TYPE_CUBE_UV";break}return e}function zv(n){let e="ENVMAP_MODE_REFLECTION";if(n.envMap)switch(n.envMapMode){case Br:e="ENVMAP_MODE_REFRACTION";break}return e}function Ov(n){let e="ENVMAP_BLENDING_NONE";if(n.envMap)switch(n.combine){case rp:e="ENVMAP_BLENDING_MULTIPLY";break;case Dm:e="ENVMAP_BLENDING_MIX";break;case Um:e="ENVMAP_BLENDING_ADD";break}return e}function Fv(n){let e=n.envMapCubeUVHeight;if(e===null)return null;let t=Math.log2(e)-2,i=1/e;return{texelWidth:1/(3*Math.max(Math.pow(2,t),7*16)),texelHeight:i,maxMip:t}}function kv(n,e,t,i){let s=n.getContext(),r=t.defines,o=t.vertexShader,a=t.fragmentShader,l=Uv(t),c=Nv(t),h=zv(t),u=Ov(t),f=Fv(t),d=t.isWebGL2?"":Tv(t),g=wv(t),y=Av(r),p=s.createProgram(),m,x,_=t.glslVersion?"#version "+t.glslVersion+`
`:"";t.isRawShaderMaterial?(m=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,y].filter(Nr).join(`
`),m.length>0&&(m+=`
`),x=[d,"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,y].filter(Nr).join(`
`),x.length>0&&(x+=`
`)):(m=[Bd(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,y,t.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",t.batching?"#define USE_BATCHING":"",t.instancing?"#define USE_INSTANCING":"",t.instancingColor?"#define USE_INSTANCING_COLOR":"",t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+h:"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.displacementMap?"#define USE_DISPLACEMENTMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.mapUv?"#define MAP_UV "+t.mapUv:"",t.alphaMapUv?"#define ALPHAMAP_UV "+t.alphaMapUv:"",t.lightMapUv?"#define LIGHTMAP_UV "+t.lightMapUv:"",t.aoMapUv?"#define AOMAP_UV "+t.aoMapUv:"",t.emissiveMapUv?"#define EMISSIVEMAP_UV "+t.emissiveMapUv:"",t.bumpMapUv?"#define BUMPMAP_UV "+t.bumpMapUv:"",t.normalMapUv?"#define NORMALMAP_UV "+t.normalMapUv:"",t.displacementMapUv?"#define DISPLACEMENTMAP_UV "+t.displacementMapUv:"",t.metalnessMapUv?"#define METALNESSMAP_UV "+t.metalnessMapUv:"",t.roughnessMapUv?"#define ROUGHNESSMAP_UV "+t.roughnessMapUv:"",t.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+t.anisotropyMapUv:"",t.clearcoatMapUv?"#define CLEARCOATMAP_UV "+t.clearcoatMapUv:"",t.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+t.clearcoatNormalMapUv:"",t.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+t.clearcoatRoughnessMapUv:"",t.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+t.iridescenceMapUv:"",t.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+t.iridescenceThicknessMapUv:"",t.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+t.sheenColorMapUv:"",t.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+t.sheenRoughnessMapUv:"",t.specularMapUv?"#define SPECULARMAP_UV "+t.specularMapUv:"",t.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+t.specularColorMapUv:"",t.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+t.specularIntensityMapUv:"",t.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+t.transmissionMapUv:"",t.thicknessMapUv?"#define THICKNESSMAP_UV "+t.thicknessMapUv:"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.flatShading?"#define FLAT_SHADED":"",t.skinning?"#define USE_SKINNING":"",t.morphTargets?"#define USE_MORPHTARGETS":"",t.morphNormals&&t.flatShading===!1?"#define USE_MORPHNORMALS":"",t.morphColors&&t.isWebGL2?"#define USE_MORPHCOLORS":"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_TEXTURE":"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_TEXTURE_STRIDE "+t.morphTextureStride:"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_COUNT "+t.morphTargetsCount:"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.sizeAttenuation?"#define USE_SIZEATTENUATION":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.useLegacyLights?"#define LEGACY_LIGHTS":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",t.logarithmicDepthBuffer&&t.rendererExtensionFragDepth?"#define USE_LOGDEPTHBUF_EXT":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#if ( defined( USE_MORPHTARGETS ) && ! defined( MORPHTARGETS_TEXTURE ) )","	attribute vec3 morphTarget0;","	attribute vec3 morphTarget1;","	attribute vec3 morphTarget2;","	attribute vec3 morphTarget3;","	#ifdef USE_MORPHNORMALS","		attribute vec3 morphNormal0;","		attribute vec3 morphNormal1;","		attribute vec3 morphNormal2;","		attribute vec3 morphNormal3;","	#else","		attribute vec3 morphTarget4;","		attribute vec3 morphTarget5;","		attribute vec3 morphTarget6;","		attribute vec3 morphTarget7;","	#endif","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(Nr).join(`
`),x=[d,Bd(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,y,t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.matcap?"#define USE_MATCAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+c:"",t.envMap?"#define "+h:"",t.envMap?"#define "+u:"",f?"#define CUBEUV_TEXEL_WIDTH "+f.texelWidth:"",f?"#define CUBEUV_TEXEL_HEIGHT "+f.texelHeight:"",f?"#define CUBEUV_MAX_MIP "+f.maxMip+".0":"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoat?"#define USE_CLEARCOAT":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescence?"#define USE_IRIDESCENCE":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaTest?"#define USE_ALPHATEST":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.sheen?"#define USE_SHEEN":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors||t.instancingColor?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.gradientMap?"#define USE_GRADIENTMAP":"",t.flatShading?"#define FLAT_SHADED":"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.useLegacyLights?"#define LEGACY_LIGHTS":"",t.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",t.logarithmicDepthBuffer&&t.rendererExtensionFragDepth?"#define USE_LOGDEPTHBUF_EXT":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",t.toneMapping!==ds?"#define TONE_MAPPING":"",t.toneMapping!==ds?it.tonemapping_pars_fragment:"",t.toneMapping!==ds?Sv("toneMapping",t.toneMapping):"",t.dithering?"#define DITHERING":"",t.opaque?"#define OPAQUE":"",it.colorspace_pars_fragment,Ev("linearToOutputTexel",t.outputColorSpace),t.useDepthPacking?"#define DEPTH_PACKING "+t.depthPacking:"",`
`].filter(Nr).join(`
`)),o=Vh(o),o=Od(o,t),o=Fd(o,t),a=Vh(a),a=Od(a,t),a=Fd(a,t),o=kd(o),a=kd(a),t.isWebGL2&&t.isRawShaderMaterial!==!0&&(_=`#version 300 es
`,m=[g,"precision mediump sampler2DArray;","#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+m,x=["precision mediump sampler2DArray;","#define varying in",t.glslVersion===rd?"":"layout(location = 0) out highp vec4 pc_fragColor;",t.glslVersion===rd?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+x);let M=_+m+o,D=_+x+a,P=Nd(s,s.VERTEX_SHADER,M),A=Nd(s,s.FRAGMENT_SHADER,D);s.attachShader(p,P),s.attachShader(p,A),t.index0AttributeName!==void 0?s.bindAttribLocation(p,0,t.index0AttributeName):t.morphTargets===!0&&s.bindAttribLocation(p,0,"position"),s.linkProgram(p);function F(I){if(n.debug.checkShaderErrors){let V=s.getProgramInfoLog(p).trim(),T=s.getShaderInfoLog(P).trim(),N=s.getShaderInfoLog(A).trim(),H=!0,q=!0;if(s.getProgramParameter(p,s.LINK_STATUS)===!1)if(H=!1,typeof n.debug.onShaderError=="function")n.debug.onShaderError(s,p,P,A);else{let Q=zd(s,P,"vertex"),$=zd(s,A,"fragment");console.error("THREE.WebGLProgram: Shader Error "+s.getError()+" - VALIDATE_STATUS "+s.getProgramParameter(p,s.VALIDATE_STATUS)+`

Program Info Log: `+V+`
`+Q+`
`+$)}else V!==""?console.warn("THREE.WebGLProgram: Program Info Log:",V):(T===""||N==="")&&(q=!1);q&&(I.diagnostics={runnable:H,programLog:V,vertexShader:{log:T,prefix:m},fragmentShader:{log:N,prefix:x}})}s.deleteShader(P),s.deleteShader(A),E=new Fr(s,p),b=Rv(s,p)}let E;this.getUniforms=function(){return E===void 0&&F(this),E};let b;this.getAttributes=function(){return b===void 0&&F(this),b};let L=t.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return L===!1&&(L=s.getProgramParameter(p,vv)),L},this.destroy=function(){i.releaseStatesOfProgram(this),s.deleteProgram(p),this.program=void 0},this.type=t.shaderType,this.name=t.shaderName,this.id=xv++,this.cacheKey=e,this.usedTimes=1,this.program=p,this.vertexShader=P,this.fragmentShader=A,this}var Bv=0,Gh=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e){let t=e.vertexShader,i=e.fragmentShader,s=this._getShaderStage(t),r=this._getShaderStage(i),o=this._getShaderCacheForMaterial(e);return o.has(s)===!1&&(o.add(s),s.usedTimes++),o.has(r)===!1&&(o.add(r),r.usedTimes++),this}remove(e){let t=this.materialCache.get(e);for(let i of t)i.usedTimes--,i.usedTimes===0&&this.shaderCache.delete(i.code);return this.materialCache.delete(e),this}getVertexShaderID(e){return this._getShaderStage(e.vertexShader).id}getFragmentShaderID(e){return this._getShaderStage(e.fragmentShader).id}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){let t=this.materialCache,i=t.get(e);return i===void 0&&(i=new Set,t.set(e,i)),i}_getShaderStage(e){let t=this.shaderCache,i=t.get(e);return i===void 0&&(i=new Wh(e),t.set(e,i)),i}},Wh=class{constructor(e){this.id=Bv++,this.code=e,this.usedTimes=0}};function Hv(n,e,t,i,s,r,o){let a=new Go,l=new Gh,c=[],h=s.isWebGL2,u=s.logarithmicDepthBuffer,f=s.vertexTextures,d=s.precision,g={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distanceRGBA",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function y(E){return E===0?"uv":`uv${E}`}function p(E,b,L,I,V){let T=I.fog,N=V.geometry,H=E.isMeshStandardMaterial?I.environment:null,q=(E.isMeshStandardMaterial?t:e).get(E.envMap||H),Q=q&&q.mapping===Xl?q.image.height:null,$=g[E.type];E.precision!==null&&(d=s.getMaxPrecision(E.precision),d!==E.precision&&console.warn("THREE.WebGLProgram.getParameters:",E.precision,"not supported, using",d,"instead."));let se=N.morphAttributes.position||N.morphAttributes.normal||N.morphAttributes.color,ae=se!==void 0?se.length:0,pe=0;N.morphAttributes.position!==void 0&&(pe=1),N.morphAttributes.normal!==void 0&&(pe=2),N.morphAttributes.color!==void 0&&(pe=3);let Z,ne,Me,Re;if($){let Sn=Ti[$];Z=Sn.vertexShader,ne=Sn.fragmentShader}else Z=E.vertexShader,ne=E.fragmentShader,l.update(E),Me=l.getVertexShaderID(E),Re=l.getFragmentShaderID(E);let Ae=n.getRenderTarget(),Be=V.isInstancedMesh===!0,Xe=V.isBatchedMesh===!0,Le=!!E.map,qe=!!E.matcap,O=!!q,ye=!!E.aoMap,ee=!!E.lightMap,de=!!E.bumpMap,te=!!E.normalMap,Ue=!!E.displacementMap,we=!!E.emissiveMap,R=!!E.metalnessMap,S=!!E.roughnessMap,W=E.anisotropy>0,ue=E.clearcoat>0,le=E.iridescence>0,re=E.sheen>0,Ie=E.transmission>0,Se=W&&!!E.anisotropyMap,Ce=ue&&!!E.clearcoatMap,Fe=ue&&!!E.clearcoatNormalMap,Je=ue&&!!E.clearcoatRoughnessMap,ce=le&&!!E.iridescenceMap,lt=le&&!!E.iridescenceThicknessMap,z=re&&!!E.sheenColorMap,he=re&&!!E.sheenRoughnessMap,be=!!E.specularMap,me=!!E.specularColorMap,Ne=!!E.specularIntensityMap,ct=Ie&&!!E.transmissionMap,dt=Ie&&!!E.thicknessMap,rt=!!E.gradientMap,xe=!!E.alphaMap,B=E.alphaTest>0,_e=!!E.alphaHash,ve=!!E.extensions,ke=!!N.attributes.uv1,ze=!!N.attributes.uv2,mt=!!N.attributes.uv3,xt=ds;return E.toneMapped&&(Ae===null||Ae.isXRRenderTarget===!0)&&(xt=n.toneMapping),{isWebGL2:h,shaderID:$,shaderType:E.type,shaderName:E.name,vertexShader:Z,fragmentShader:ne,defines:E.defines,customVertexShaderID:Me,customFragmentShaderID:Re,isRawShaderMaterial:E.isRawShaderMaterial===!0,glslVersion:E.glslVersion,precision:d,batching:Xe,instancing:Be,instancingColor:Be&&V.instanceColor!==null,supportsVertexTextures:f,outputColorSpace:Ae===null?n.outputColorSpace:Ae.isXRRenderTarget===!0?Ae.texture.colorSpace:Zi,map:Le,matcap:qe,envMap:O,envMapMode:O&&q.mapping,envMapCubeUVHeight:Q,aoMap:ye,lightMap:ee,bumpMap:de,normalMap:te,displacementMap:f&&Ue,emissiveMap:we,normalMapObjectSpace:te&&E.normalMapType===Ym,normalMapTangentSpace:te&&E.normalMapType===mp,metalnessMap:R,roughnessMap:S,anisotropy:W,anisotropyMap:Se,clearcoat:ue,clearcoatMap:Ce,clearcoatNormalMap:Fe,clearcoatRoughnessMap:Je,iridescence:le,iridescenceMap:ce,iridescenceThicknessMap:lt,sheen:re,sheenColorMap:z,sheenRoughnessMap:he,specularMap:be,specularColorMap:me,specularIntensityMap:Ne,transmission:Ie,transmissionMap:ct,thicknessMap:dt,gradientMap:rt,opaque:E.transparent===!1&&E.blending===fs,alphaMap:xe,alphaTest:B,alphaHash:_e,combine:E.combine,mapUv:Le&&y(E.map.channel),aoMapUv:ye&&y(E.aoMap.channel),lightMapUv:ee&&y(E.lightMap.channel),bumpMapUv:de&&y(E.bumpMap.channel),normalMapUv:te&&y(E.normalMap.channel),displacementMapUv:Ue&&y(E.displacementMap.channel),emissiveMapUv:we&&y(E.emissiveMap.channel),metalnessMapUv:R&&y(E.metalnessMap.channel),roughnessMapUv:S&&y(E.roughnessMap.channel),anisotropyMapUv:Se&&y(E.anisotropyMap.channel),clearcoatMapUv:Ce&&y(E.clearcoatMap.channel),clearcoatNormalMapUv:Fe&&y(E.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:Je&&y(E.clearcoatRoughnessMap.channel),iridescenceMapUv:ce&&y(E.iridescenceMap.channel),iridescenceThicknessMapUv:lt&&y(E.iridescenceThicknessMap.channel),sheenColorMapUv:z&&y(E.sheenColorMap.channel),sheenRoughnessMapUv:he&&y(E.sheenRoughnessMap.channel),specularMapUv:be&&y(E.specularMap.channel),specularColorMapUv:me&&y(E.specularColorMap.channel),specularIntensityMapUv:Ne&&y(E.specularIntensityMap.channel),transmissionMapUv:ct&&y(E.transmissionMap.channel),thicknessMapUv:dt&&y(E.thicknessMap.channel),alphaMapUv:xe&&y(E.alphaMap.channel),vertexTangents:!!N.attributes.tangent&&(te||W),vertexColors:E.vertexColors,vertexAlphas:E.vertexColors===!0&&!!N.attributes.color&&N.attributes.color.itemSize===4,vertexUv1s:ke,vertexUv2s:ze,vertexUv3s:mt,pointsUvs:V.isPoints===!0&&!!N.attributes.uv&&(Le||xe),fog:!!T,useFog:E.fog===!0,fogExp2:T&&T.isFogExp2,flatShading:E.flatShading===!0,sizeAttenuation:E.sizeAttenuation===!0,logarithmicDepthBuffer:u,skinning:V.isSkinnedMesh===!0,morphTargets:N.morphAttributes.position!==void 0,morphNormals:N.morphAttributes.normal!==void 0,morphColors:N.morphAttributes.color!==void 0,morphTargetsCount:ae,morphTextureStride:pe,numDirLights:b.directional.length,numPointLights:b.point.length,numSpotLights:b.spot.length,numSpotLightMaps:b.spotLightMap.length,numRectAreaLights:b.rectArea.length,numHemiLights:b.hemi.length,numDirLightShadows:b.directionalShadowMap.length,numPointLightShadows:b.pointShadowMap.length,numSpotLightShadows:b.spotShadowMap.length,numSpotLightShadowsWithMaps:b.numSpotLightShadowsWithMaps,numLightProbes:b.numLightProbes,numClippingPlanes:o.numPlanes,numClipIntersection:o.numIntersection,dithering:E.dithering,shadowMapEnabled:n.shadowMap.enabled&&L.length>0,shadowMapType:n.shadowMap.type,toneMapping:xt,useLegacyLights:n._useLegacyLights,decodeVideoTexture:Le&&E.map.isVideoTexture===!0&&Et.getTransfer(E.map.colorSpace)===Lt,premultipliedAlpha:E.premultipliedAlpha,doubleSided:E.side===gt,flipSided:E.side===en,useDepthPacking:E.depthPacking>=0,depthPacking:E.depthPacking||0,index0AttributeName:E.index0AttributeName,extensionDerivatives:ve&&E.extensions.derivatives===!0,extensionFragDepth:ve&&E.extensions.fragDepth===!0,extensionDrawBuffers:ve&&E.extensions.drawBuffers===!0,extensionShaderTextureLOD:ve&&E.extensions.shaderTextureLOD===!0,extensionClipCullDistance:ve&&E.extensions.clipCullDistance&&i.has("WEBGL_clip_cull_distance"),rendererExtensionFragDepth:h||i.has("EXT_frag_depth"),rendererExtensionDrawBuffers:h||i.has("WEBGL_draw_buffers"),rendererExtensionShaderTextureLod:h||i.has("EXT_shader_texture_lod"),rendererExtensionParallelShaderCompile:i.has("KHR_parallel_shader_compile"),customProgramCacheKey:E.customProgramCacheKey()}}function m(E){let b=[];if(E.shaderID?b.push(E.shaderID):(b.push(E.customVertexShaderID),b.push(E.customFragmentShaderID)),E.defines!==void 0)for(let L in E.defines)b.push(L),b.push(E.defines[L]);return E.isRawShaderMaterial===!1&&(x(b,E),_(b,E),b.push(n.outputColorSpace)),b.push(E.customProgramCacheKey),b.join()}function x(E,b){E.push(b.precision),E.push(b.outputColorSpace),E.push(b.envMapMode),E.push(b.envMapCubeUVHeight),E.push(b.mapUv),E.push(b.alphaMapUv),E.push(b.lightMapUv),E.push(b.aoMapUv),E.push(b.bumpMapUv),E.push(b.normalMapUv),E.push(b.displacementMapUv),E.push(b.emissiveMapUv),E.push(b.metalnessMapUv),E.push(b.roughnessMapUv),E.push(b.anisotropyMapUv),E.push(b.clearcoatMapUv),E.push(b.clearcoatNormalMapUv),E.push(b.clearcoatRoughnessMapUv),E.push(b.iridescenceMapUv),E.push(b.iridescenceThicknessMapUv),E.push(b.sheenColorMapUv),E.push(b.sheenRoughnessMapUv),E.push(b.specularMapUv),E.push(b.specularColorMapUv),E.push(b.specularIntensityMapUv),E.push(b.transmissionMapUv),E.push(b.thicknessMapUv),E.push(b.combine),E.push(b.fogExp2),E.push(b.sizeAttenuation),E.push(b.morphTargetsCount),E.push(b.morphAttributeCount),E.push(b.numDirLights),E.push(b.numPointLights),E.push(b.numSpotLights),E.push(b.numSpotLightMaps),E.push(b.numHemiLights),E.push(b.numRectAreaLights),E.push(b.numDirLightShadows),E.push(b.numPointLightShadows),E.push(b.numSpotLightShadows),E.push(b.numSpotLightShadowsWithMaps),E.push(b.numLightProbes),E.push(b.shadowMapType),E.push(b.toneMapping),E.push(b.numClippingPlanes),E.push(b.numClipIntersection),E.push(b.depthPacking)}function _(E,b){a.disableAll(),b.isWebGL2&&a.enable(0),b.supportsVertexTextures&&a.enable(1),b.instancing&&a.enable(2),b.instancingColor&&a.enable(3),b.matcap&&a.enable(4),b.envMap&&a.enable(5),b.normalMapObjectSpace&&a.enable(6),b.normalMapTangentSpace&&a.enable(7),b.clearcoat&&a.enable(8),b.iridescence&&a.enable(9),b.alphaTest&&a.enable(10),b.vertexColors&&a.enable(11),b.vertexAlphas&&a.enable(12),b.vertexUv1s&&a.enable(13),b.vertexUv2s&&a.enable(14),b.vertexUv3s&&a.enable(15),b.vertexTangents&&a.enable(16),b.anisotropy&&a.enable(17),b.alphaHash&&a.enable(18),b.batching&&a.enable(19),E.push(a.mask),a.disableAll(),b.fog&&a.enable(0),b.useFog&&a.enable(1),b.flatShading&&a.enable(2),b.logarithmicDepthBuffer&&a.enable(3),b.skinning&&a.enable(4),b.morphTargets&&a.enable(5),b.morphNormals&&a.enable(6),b.morphColors&&a.enable(7),b.premultipliedAlpha&&a.enable(8),b.shadowMapEnabled&&a.enable(9),b.useLegacyLights&&a.enable(10),b.doubleSided&&a.enable(11),b.flipSided&&a.enable(12),b.useDepthPacking&&a.enable(13),b.dithering&&a.enable(14),b.transmission&&a.enable(15),b.sheen&&a.enable(16),b.opaque&&a.enable(17),b.pointsUvs&&a.enable(18),b.decodeVideoTexture&&a.enable(19),E.push(a.mask)}function M(E){let b=g[E.type],L;if(b){let I=Ti[b];L=vs.clone(I.uniforms)}else L=E.uniforms;return L}function D(E,b){let L;for(let I=0,V=c.length;I<V;I++){let T=c[I];if(T.cacheKey===b){L=T,++L.usedTimes;break}}return L===void 0&&(L=new kv(n,b,E,r),c.push(L)),L}function P(E){if(--E.usedTimes===0){let b=c.indexOf(E);c[b]=c[c.length-1],c.pop(),E.destroy()}}function A(E){l.remove(E)}function F(){l.dispose()}return{getParameters:p,getProgramCacheKey:m,getUniforms:M,acquireProgram:D,releaseProgram:P,releaseShaderCache:A,programs:c,dispose:F}}function Vv(){let n=new WeakMap;function e(r){let o=n.get(r);return o===void 0&&(o={},n.set(r,o)),o}function t(r){n.delete(r)}function i(r,o,a){n.get(r)[o]=a}function s(){n=new WeakMap}return{get:e,remove:t,update:i,dispose:s}}function Gv(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.material.id!==e.material.id?n.material.id-e.material.id:n.z!==e.z?n.z-e.z:n.id-e.id}function Hd(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.z!==e.z?e.z-n.z:n.id-e.id}function Vd(){let n=[],e=0,t=[],i=[],s=[];function r(){e=0,t.length=0,i.length=0,s.length=0}function o(u,f,d,g,y,p){let m=n[e];return m===void 0?(m={id:u.id,object:u,geometry:f,material:d,groupOrder:g,renderOrder:u.renderOrder,z:y,group:p},n[e]=m):(m.id=u.id,m.object=u,m.geometry=f,m.material=d,m.groupOrder=g,m.renderOrder=u.renderOrder,m.z=y,m.group=p),e++,m}function a(u,f,d,g,y,p){let m=o(u,f,d,g,y,p);d.transmission>0?i.push(m):d.transparent===!0?s.push(m):t.push(m)}function l(u,f,d,g,y,p){let m=o(u,f,d,g,y,p);d.transmission>0?i.unshift(m):d.transparent===!0?s.unshift(m):t.unshift(m)}function c(u,f){t.length>1&&t.sort(u||Gv),i.length>1&&i.sort(f||Hd),s.length>1&&s.sort(f||Hd)}function h(){for(let u=e,f=n.length;u<f;u++){let d=n[u];if(d.id===null)break;d.id=null,d.object=null,d.geometry=null,d.material=null,d.group=null}}return{opaque:t,transmissive:i,transparent:s,init:r,push:a,unshift:l,finish:h,sort:c}}function Wv(){let n=new WeakMap;function e(i,s){let r=n.get(i),o;return r===void 0?(o=new Vd,n.set(i,[o])):s>=r.length?(o=new Vd,r.push(o)):o=r[s],o}function t(){n=new WeakMap}return{get:e,dispose:t}}function Xv(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"DirectionalLight":t={direction:new v,color:new ge};break;case"SpotLight":t={position:new v,direction:new v,color:new ge,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":t={position:new v,color:new ge,distance:0,decay:0};break;case"HemisphereLight":t={direction:new v,skyColor:new ge,groundColor:new ge};break;case"RectAreaLight":t={color:new ge,position:new v,halfWidth:new v,halfHeight:new v};break}return n[e.id]=t,t}}}function qv(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"DirectionalLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new j};break;case"SpotLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new j};break;case"PointLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new j,shadowCameraNear:1,shadowCameraFar:1e3};break}return n[e.id]=t,t}}}var Yv=0;function Zv(n,e){return(e.castShadow?2:0)-(n.castShadow?2:0)+(e.map?1:0)-(n.map?1:0)}function Jv(n,e){let t=new Xv,i=qv(),s={version:0,hash:{directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let h=0;h<9;h++)s.probe.push(new v);let r=new v,o=new yt,a=new yt;function l(h,u){let f=0,d=0,g=0;for(let I=0;I<9;I++)s.probe[I].set(0,0,0);let y=0,p=0,m=0,x=0,_=0,M=0,D=0,P=0,A=0,F=0,E=0;h.sort(Zv);let b=u===!0?Math.PI:1;for(let I=0,V=h.length;I<V;I++){let T=h[I],N=T.color,H=T.intensity,q=T.distance,Q=T.shadow&&T.shadow.map?T.shadow.map.texture:null;if(T.isAmbientLight)f+=N.r*H*b,d+=N.g*H*b,g+=N.b*H*b;else if(T.isLightProbe){for(let $=0;$<9;$++)s.probe[$].addScaledVector(T.sh.coefficients[$],H);E++}else if(T.isDirectionalLight){let $=t.get(T);if($.color.copy(T.color).multiplyScalar(T.intensity*b),T.castShadow){let se=T.shadow,ae=i.get(T);ae.shadowBias=se.bias,ae.shadowNormalBias=se.normalBias,ae.shadowRadius=se.radius,ae.shadowMapSize=se.mapSize,s.directionalShadow[y]=ae,s.directionalShadowMap[y]=Q,s.directionalShadowMatrix[y]=T.shadow.matrix,M++}s.directional[y]=$,y++}else if(T.isSpotLight){let $=t.get(T);$.position.setFromMatrixPosition(T.matrixWorld),$.color.copy(N).multiplyScalar(H*b),$.distance=q,$.coneCos=Math.cos(T.angle),$.penumbraCos=Math.cos(T.angle*(1-T.penumbra)),$.decay=T.decay,s.spot[m]=$;let se=T.shadow;if(T.map&&(s.spotLightMap[A]=T.map,A++,se.updateMatrices(T),T.castShadow&&F++),s.spotLightMatrix[m]=se.matrix,T.castShadow){let ae=i.get(T);ae.shadowBias=se.bias,ae.shadowNormalBias=se.normalBias,ae.shadowRadius=se.radius,ae.shadowMapSize=se.mapSize,s.spotShadow[m]=ae,s.spotShadowMap[m]=Q,P++}m++}else if(T.isRectAreaLight){let $=t.get(T);$.color.copy(N).multiplyScalar(H),$.halfWidth.set(T.width*.5,0,0),$.halfHeight.set(0,T.height*.5,0),s.rectArea[x]=$,x++}else if(T.isPointLight){let $=t.get(T);if($.color.copy(T.color).multiplyScalar(T.intensity*b),$.distance=T.distance,$.decay=T.decay,T.castShadow){let se=T.shadow,ae=i.get(T);ae.shadowBias=se.bias,ae.shadowNormalBias=se.normalBias,ae.shadowRadius=se.radius,ae.shadowMapSize=se.mapSize,ae.shadowCameraNear=se.camera.near,ae.shadowCameraFar=se.camera.far,s.pointShadow[p]=ae,s.pointShadowMap[p]=Q,s.pointShadowMatrix[p]=T.shadow.matrix,D++}s.point[p]=$,p++}else if(T.isHemisphereLight){let $=t.get(T);$.skyColor.copy(T.color).multiplyScalar(H*b),$.groundColor.copy(T.groundColor).multiplyScalar(H*b),s.hemi[_]=$,_++}}x>0&&(e.isWebGL2?n.has("OES_texture_float_linear")===!0?(s.rectAreaLTC1=Ee.LTC_FLOAT_1,s.rectAreaLTC2=Ee.LTC_FLOAT_2):(s.rectAreaLTC1=Ee.LTC_HALF_1,s.rectAreaLTC2=Ee.LTC_HALF_2):n.has("OES_texture_float_linear")===!0?(s.rectAreaLTC1=Ee.LTC_FLOAT_1,s.rectAreaLTC2=Ee.LTC_FLOAT_2):n.has("OES_texture_half_float_linear")===!0?(s.rectAreaLTC1=Ee.LTC_HALF_1,s.rectAreaLTC2=Ee.LTC_HALF_2):console.error("THREE.WebGLRenderer: Unable to use RectAreaLight. Missing WebGL extensions.")),s.ambient[0]=f,s.ambient[1]=d,s.ambient[2]=g;let L=s.hash;(L.directionalLength!==y||L.pointLength!==p||L.spotLength!==m||L.rectAreaLength!==x||L.hemiLength!==_||L.numDirectionalShadows!==M||L.numPointShadows!==D||L.numSpotShadows!==P||L.numSpotMaps!==A||L.numLightProbes!==E)&&(s.directional.length=y,s.spot.length=m,s.rectArea.length=x,s.point.length=p,s.hemi.length=_,s.directionalShadow.length=M,s.directionalShadowMap.length=M,s.pointShadow.length=D,s.pointShadowMap.length=D,s.spotShadow.length=P,s.spotShadowMap.length=P,s.directionalShadowMatrix.length=M,s.pointShadowMatrix.length=D,s.spotLightMatrix.length=P+A-F,s.spotLightMap.length=A,s.numSpotLightShadowsWithMaps=F,s.numLightProbes=E,L.directionalLength=y,L.pointLength=p,L.spotLength=m,L.rectAreaLength=x,L.hemiLength=_,L.numDirectionalShadows=M,L.numPointShadows=D,L.numSpotShadows=P,L.numSpotMaps=A,L.numLightProbes=E,s.version=Yv++)}function c(h,u){let f=0,d=0,g=0,y=0,p=0,m=u.matrixWorldInverse;for(let x=0,_=h.length;x<_;x++){let M=h[x];if(M.isDirectionalLight){let D=s.directional[f];D.direction.setFromMatrixPosition(M.matrixWorld),r.setFromMatrixPosition(M.target.matrixWorld),D.direction.sub(r),D.direction.transformDirection(m),f++}else if(M.isSpotLight){let D=s.spot[g];D.position.setFromMatrixPosition(M.matrixWorld),D.position.applyMatrix4(m),D.direction.setFromMatrixPosition(M.matrixWorld),r.setFromMatrixPosition(M.target.matrixWorld),D.direction.sub(r),D.direction.transformDirection(m),g++}else if(M.isRectAreaLight){let D=s.rectArea[y];D.position.setFromMatrixPosition(M.matrixWorld),D.position.applyMatrix4(m),a.identity(),o.copy(M.matrixWorld),o.premultiply(m),a.extractRotation(o),D.halfWidth.set(M.width*.5,0,0),D.halfHeight.set(0,M.height*.5,0),D.halfWidth.applyMatrix4(a),D.halfHeight.applyMatrix4(a),y++}else if(M.isPointLight){let D=s.point[d];D.position.setFromMatrixPosition(M.matrixWorld),D.position.applyMatrix4(m),d++}else if(M.isHemisphereLight){let D=s.hemi[p];D.direction.setFromMatrixPosition(M.matrixWorld),D.direction.transformDirection(m),p++}}}return{setup:l,setupView:c,state:s}}function Gd(n,e){let t=new Jv(n,e),i=[],s=[];function r(){i.length=0,s.length=0}function o(u){i.push(u)}function a(u){s.push(u)}function l(u){t.setup(i,u)}function c(u){t.setupView(i,u)}return{init:r,state:{lightsArray:i,shadowsArray:s,lights:t},setupLights:l,setupLightsView:c,pushLight:o,pushShadow:a}}function Kv(n,e){let t=new WeakMap;function i(r,o=0){let a=t.get(r),l;return a===void 0?(l=new Gd(n,e),t.set(r,[l])):o>=a.length?(l=new Gd(n,e),a.push(l)):l=a[o],l}function s(){t=new WeakMap}return{get:i,dispose:s}}var Xh=class extends Di{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=Xm,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}},qh=class extends Di{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}},$v=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,jv=`uniform sampler2D shadow_pass;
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
}`;function Qv(n,e,t){let i=new Wo,s=new j,r=new j,o=new Bt,a=new Xh({depthPacking:qm}),l=new qh,c={},h=t.maxTextureSize,u={[Ci]:en,[en]:Ci,[gt]:gt},f=new Qt({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new j},radius:{value:4}},vertexShader:$v,fragmentShader:jv}),d=f.clone();d.defines.HORIZONTAL_PASS=1;let g=new Ft;g.setAttribute("position",new _n(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let y=new nt(g,f),p=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=sp;let m=this.type;this.render=function(P,A,F){if(p.enabled===!1||p.autoUpdate===!1&&p.needsUpdate===!1||P.length===0)return;let E=n.getRenderTarget(),b=n.getActiveCubeFace(),L=n.getActiveMipmapLevel(),I=n.state;I.setBlending(Ai),I.buffers.color.setClear(1,1,1,1),I.buffers.depth.setTest(!0),I.setScissorTest(!1);let V=m!==qi&&this.type===qi,T=m===qi&&this.type!==qi;for(let N=0,H=P.length;N<H;N++){let q=P[N],Q=q.shadow;if(Q===void 0){console.warn("THREE.WebGLShadowMap:",q,"has no shadow.");continue}if(Q.autoUpdate===!1&&Q.needsUpdate===!1)continue;s.copy(Q.mapSize);let $=Q.getFrameExtents();if(s.multiply($),r.copy(Q.mapSize),(s.x>h||s.y>h)&&(s.x>h&&(r.x=Math.floor(h/$.x),s.x=r.x*$.x,Q.mapSize.x=r.x),s.y>h&&(r.y=Math.floor(h/$.y),s.y=r.y*$.y,Q.mapSize.y=r.y)),Q.map===null||V===!0||T===!0){let ae=this.type!==qi?{minFilter:Rn,magFilter:Rn}:{};Q.map!==null&&Q.map.dispose(),Q.map=new un(s.x,s.y,ae),Q.map.texture.name=q.name+".shadowMap",Q.camera.updateProjectionMatrix()}n.setRenderTarget(Q.map),n.clear();let se=Q.getViewportCount();for(let ae=0;ae<se;ae++){let pe=Q.getViewport(ae);o.set(r.x*pe.x,r.y*pe.y,r.x*pe.z,r.y*pe.w),I.viewport(o),Q.updateMatrices(q,ae),i=Q.getFrustum(),M(A,F,Q.camera,q,this.type)}Q.isPointLightShadow!==!0&&this.type===qi&&x(Q,F),Q.needsUpdate=!1}m=this.type,p.needsUpdate=!1,n.setRenderTarget(E,b,L)};function x(P,A){let F=e.update(y);f.defines.VSM_SAMPLES!==P.blurSamples&&(f.defines.VSM_SAMPLES=P.blurSamples,d.defines.VSM_SAMPLES=P.blurSamples,f.needsUpdate=!0,d.needsUpdate=!0),P.mapPass===null&&(P.mapPass=new un(s.x,s.y)),f.uniforms.shadow_pass.value=P.map.texture,f.uniforms.resolution.value=P.mapSize,f.uniforms.radius.value=P.radius,n.setRenderTarget(P.mapPass),n.clear(),n.renderBufferDirect(A,null,F,f,y,null),d.uniforms.shadow_pass.value=P.mapPass.texture,d.uniforms.resolution.value=P.mapSize,d.uniforms.radius.value=P.radius,n.setRenderTarget(P.map),n.clear(),n.renderBufferDirect(A,null,F,d,y,null)}function _(P,A,F,E){let b=null,L=F.isPointLight===!0?P.customDistanceMaterial:P.customDepthMaterial;if(L!==void 0)b=L;else if(b=F.isPointLight===!0?l:a,n.localClippingEnabled&&A.clipShadows===!0&&Array.isArray(A.clippingPlanes)&&A.clippingPlanes.length!==0||A.displacementMap&&A.displacementScale!==0||A.alphaMap&&A.alphaTest>0||A.map&&A.alphaTest>0){let I=b.uuid,V=A.uuid,T=c[I];T===void 0&&(T={},c[I]=T);let N=T[V];N===void 0&&(N=b.clone(),T[V]=N,A.addEventListener("dispose",D)),b=N}if(b.visible=A.visible,b.wireframe=A.wireframe,E===qi?b.side=A.shadowSide!==null?A.shadowSide:A.side:b.side=A.shadowSide!==null?A.shadowSide:u[A.side],b.alphaMap=A.alphaMap,b.alphaTest=A.alphaTest,b.map=A.map,b.clipShadows=A.clipShadows,b.clippingPlanes=A.clippingPlanes,b.clipIntersection=A.clipIntersection,b.displacementMap=A.displacementMap,b.displacementScale=A.displacementScale,b.displacementBias=A.displacementBias,b.wireframeLinewidth=A.wireframeLinewidth,b.linewidth=A.linewidth,F.isPointLight===!0&&b.isMeshDistanceMaterial===!0){let I=n.properties.get(b);I.light=F}return b}function M(P,A,F,E,b){if(P.visible===!1)return;if(P.layers.test(A.layers)&&(P.isMesh||P.isLine||P.isPoints)&&(P.castShadow||P.receiveShadow&&b===qi)&&(!P.frustumCulled||i.intersectsObject(P))){P.modelViewMatrix.multiplyMatrices(F.matrixWorldInverse,P.matrixWorld);let V=e.update(P),T=P.material;if(Array.isArray(T)){let N=V.groups;for(let H=0,q=N.length;H<q;H++){let Q=N[H],$=T[Q.materialIndex];if($&&$.visible){let se=_(P,$,E,b);P.onBeforeShadow(n,P,A,F,V,se,Q),n.renderBufferDirect(F,null,V,se,P,Q),P.onAfterShadow(n,P,A,F,V,se,Q)}}}else if(T.visible){let N=_(P,T,E,b);P.onBeforeShadow(n,P,A,F,V,N,null),n.renderBufferDirect(F,null,V,N,P,null),P.onAfterShadow(n,P,A,F,V,N,null)}}let I=P.children;for(let V=0,T=I.length;V<T;V++)M(I[V],A,F,E,b)}function D(P){P.target.removeEventListener("dispose",D);for(let F in c){let E=c[F],b=P.target.uuid;b in E&&(E[b].dispose(),delete E[b])}}}function ex(n,e,t){let i=t.isWebGL2;function s(){let B=!1,_e=new Bt,ve=null,ke=new Bt(0,0,0,0);return{setMask:function(ze){ve!==ze&&!B&&(n.colorMask(ze,ze,ze,ze),ve=ze)},setLocked:function(ze){B=ze},setClear:function(ze,mt,xt,an,Sn){Sn===!0&&(ze*=an,mt*=an,xt*=an),_e.set(ze,mt,xt,an),ke.equals(_e)===!1&&(n.clearColor(ze,mt,xt,an),ke.copy(_e))},reset:function(){B=!1,ve=null,ke.set(-1,0,0,0)}}}function r(){let B=!1,_e=null,ve=null,ke=null;return{setTest:function(ze){ze?Xe(n.DEPTH_TEST):Le(n.DEPTH_TEST)},setMask:function(ze){_e!==ze&&!B&&(n.depthMask(ze),_e=ze)},setFunc:function(ze){if(ve!==ze){switch(ze){case wm:n.depthFunc(n.NEVER);break;case Am:n.depthFunc(n.ALWAYS);break;case Rm:n.depthFunc(n.LESS);break;case fl:n.depthFunc(n.LEQUAL);break;case Cm:n.depthFunc(n.EQUAL);break;case Pm:n.depthFunc(n.GEQUAL);break;case Im:n.depthFunc(n.GREATER);break;case Lm:n.depthFunc(n.NOTEQUAL);break;default:n.depthFunc(n.LEQUAL)}ve=ze}},setLocked:function(ze){B=ze},setClear:function(ze){ke!==ze&&(n.clearDepth(ze),ke=ze)},reset:function(){B=!1,_e=null,ve=null,ke=null}}}function o(){let B=!1,_e=null,ve=null,ke=null,ze=null,mt=null,xt=null,an=null,Sn=null;return{setTest:function(Dt){B||(Dt?Xe(n.STENCIL_TEST):Le(n.STENCIL_TEST))},setMask:function(Dt){_e!==Dt&&!B&&(n.stencilMask(Dt),_e=Dt)},setFunc:function(Dt,Tn,Si){(ve!==Dt||ke!==Tn||ze!==Si)&&(n.stencilFunc(Dt,Tn,Si),ve=Dt,ke=Tn,ze=Si)},setOp:function(Dt,Tn,Si){(mt!==Dt||xt!==Tn||an!==Si)&&(n.stencilOp(Dt,Tn,Si),mt=Dt,xt=Tn,an=Si)},setLocked:function(Dt){B=Dt},setClear:function(Dt){Sn!==Dt&&(n.clearStencil(Dt),Sn=Dt)},reset:function(){B=!1,_e=null,ve=null,ke=null,ze=null,mt=null,xt=null,an=null,Sn=null}}}let a=new s,l=new r,c=new o,h=new WeakMap,u=new WeakMap,f={},d={},g=new WeakMap,y=[],p=null,m=!1,x=null,_=null,M=null,D=null,P=null,A=null,F=null,E=new ge(0,0,0),b=0,L=!1,I=null,V=null,T=null,N=null,H=null,q=n.getParameter(n.MAX_COMBINED_TEXTURE_IMAGE_UNITS),Q=!1,$=0,se=n.getParameter(n.VERSION);se.indexOf("WebGL")!==-1?($=parseFloat(/^WebGL (\d)/.exec(se)[1]),Q=$>=1):se.indexOf("OpenGL ES")!==-1&&($=parseFloat(/^OpenGL ES (\d)/.exec(se)[1]),Q=$>=2);let ae=null,pe={},Z=n.getParameter(n.SCISSOR_BOX),ne=n.getParameter(n.VIEWPORT),Me=new Bt().fromArray(Z),Re=new Bt().fromArray(ne);function Ae(B,_e,ve,ke){let ze=new Uint8Array(4),mt=n.createTexture();n.bindTexture(B,mt),n.texParameteri(B,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(B,n.TEXTURE_MAG_FILTER,n.NEAREST);for(let xt=0;xt<ve;xt++)i&&(B===n.TEXTURE_3D||B===n.TEXTURE_2D_ARRAY)?n.texImage3D(_e,0,n.RGBA,1,1,ke,0,n.RGBA,n.UNSIGNED_BYTE,ze):n.texImage2D(_e+xt,0,n.RGBA,1,1,0,n.RGBA,n.UNSIGNED_BYTE,ze);return mt}let Be={};Be[n.TEXTURE_2D]=Ae(n.TEXTURE_2D,n.TEXTURE_2D,1),Be[n.TEXTURE_CUBE_MAP]=Ae(n.TEXTURE_CUBE_MAP,n.TEXTURE_CUBE_MAP_POSITIVE_X,6),i&&(Be[n.TEXTURE_2D_ARRAY]=Ae(n.TEXTURE_2D_ARRAY,n.TEXTURE_2D_ARRAY,1,1),Be[n.TEXTURE_3D]=Ae(n.TEXTURE_3D,n.TEXTURE_3D,1,1)),a.setClear(0,0,0,1),l.setClear(1),c.setClear(0),Xe(n.DEPTH_TEST),l.setFunc(fl),we(!1),R(Sf),Xe(n.CULL_FACE),te(Ai);function Xe(B){f[B]!==!0&&(n.enable(B),f[B]=!0)}function Le(B){f[B]!==!1&&(n.disable(B),f[B]=!1)}function qe(B,_e){return d[B]!==_e?(n.bindFramebuffer(B,_e),d[B]=_e,i&&(B===n.DRAW_FRAMEBUFFER&&(d[n.FRAMEBUFFER]=_e),B===n.FRAMEBUFFER&&(d[n.DRAW_FRAMEBUFFER]=_e)),!0):!1}function O(B,_e){let ve=y,ke=!1;if(B)if(ve=g.get(_e),ve===void 0&&(ve=[],g.set(_e,ve)),B.isWebGLMultipleRenderTargets){let ze=B.texture;if(ve.length!==ze.length||ve[0]!==n.COLOR_ATTACHMENT0){for(let mt=0,xt=ze.length;mt<xt;mt++)ve[mt]=n.COLOR_ATTACHMENT0+mt;ve.length=ze.length,ke=!0}}else ve[0]!==n.COLOR_ATTACHMENT0&&(ve[0]=n.COLOR_ATTACHMENT0,ke=!0);else ve[0]!==n.BACK&&(ve[0]=n.BACK,ke=!0);ke&&(t.isWebGL2?n.drawBuffers(ve):e.get("WEBGL_draw_buffers").drawBuffersWEBGL(ve))}function ye(B){return p!==B?(n.useProgram(B),p=B,!0):!1}let ee={[Vs]:n.FUNC_ADD,[um]:n.FUNC_SUBTRACT,[fm]:n.FUNC_REVERSE_SUBTRACT};if(i)ee[Af]=n.MIN,ee[Rf]=n.MAX;else{let B=e.get("EXT_blend_minmax");B!==null&&(ee[Af]=B.MIN_EXT,ee[Rf]=B.MAX_EXT)}let de={[dm]:n.ZERO,[pm]:n.ONE,[mm]:n.SRC_COLOR,[Ah]:n.SRC_ALPHA,[bm]:n.SRC_ALPHA_SATURATE,[vm]:n.DST_COLOR,[ym]:n.DST_ALPHA,[gm]:n.ONE_MINUS_SRC_COLOR,[Rh]:n.ONE_MINUS_SRC_ALPHA,[xm]:n.ONE_MINUS_DST_COLOR,[_m]:n.ONE_MINUS_DST_ALPHA,[Mm]:n.CONSTANT_COLOR,[Em]:n.ONE_MINUS_CONSTANT_COLOR,[Sm]:n.CONSTANT_ALPHA,[Tm]:n.ONE_MINUS_CONSTANT_ALPHA};function te(B,_e,ve,ke,ze,mt,xt,an,Sn,Dt){if(B===Ai){m===!0&&(Le(n.BLEND),m=!1);return}if(m===!1&&(Xe(n.BLEND),m=!0),B!==hm){if(B!==x||Dt!==L){if((_!==Vs||P!==Vs)&&(n.blendEquation(n.FUNC_ADD),_=Vs,P=Vs),Dt)switch(B){case fs:n.blendFuncSeparate(n.ONE,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case Pi:n.blendFunc(n.ONE,n.ONE);break;case Tf:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case wf:n.blendFuncSeparate(n.ZERO,n.SRC_COLOR,n.ZERO,n.SRC_ALPHA);break;default:console.error("THREE.WebGLState: Invalid blending: ",B);break}else switch(B){case fs:n.blendFuncSeparate(n.SRC_ALPHA,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case Pi:n.blendFunc(n.SRC_ALPHA,n.ONE);break;case Tf:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case wf:n.blendFunc(n.ZERO,n.SRC_COLOR);break;default:console.error("THREE.WebGLState: Invalid blending: ",B);break}M=null,D=null,A=null,F=null,E.set(0,0,0),b=0,x=B,L=Dt}return}ze=ze||_e,mt=mt||ve,xt=xt||ke,(_e!==_||ze!==P)&&(n.blendEquationSeparate(ee[_e],ee[ze]),_=_e,P=ze),(ve!==M||ke!==D||mt!==A||xt!==F)&&(n.blendFuncSeparate(de[ve],de[ke],de[mt],de[xt]),M=ve,D=ke,A=mt,F=xt),(an.equals(E)===!1||Sn!==b)&&(n.blendColor(an.r,an.g,an.b,Sn),E.copy(an),b=Sn),x=B,L=!1}function Ue(B,_e){B.side===gt?Le(n.CULL_FACE):Xe(n.CULL_FACE);let ve=B.side===en;_e&&(ve=!ve),we(ve),B.blending===fs&&B.transparent===!1?te(Ai):te(B.blending,B.blendEquation,B.blendSrc,B.blendDst,B.blendEquationAlpha,B.blendSrcAlpha,B.blendDstAlpha,B.blendColor,B.blendAlpha,B.premultipliedAlpha),l.setFunc(B.depthFunc),l.setTest(B.depthTest),l.setMask(B.depthWrite),a.setMask(B.colorWrite);let ke=B.stencilWrite;c.setTest(ke),ke&&(c.setMask(B.stencilWriteMask),c.setFunc(B.stencilFunc,B.stencilRef,B.stencilFuncMask),c.setOp(B.stencilFail,B.stencilZFail,B.stencilZPass)),W(B.polygonOffset,B.polygonOffsetFactor,B.polygonOffsetUnits),B.alphaToCoverage===!0?Xe(n.SAMPLE_ALPHA_TO_COVERAGE):Le(n.SAMPLE_ALPHA_TO_COVERAGE)}function we(B){I!==B&&(B?n.frontFace(n.CW):n.frontFace(n.CCW),I=B)}function R(B){B!==lm?(Xe(n.CULL_FACE),B!==V&&(B===Sf?n.cullFace(n.BACK):B===cm?n.cullFace(n.FRONT):n.cullFace(n.FRONT_AND_BACK))):Le(n.CULL_FACE),V=B}function S(B){B!==T&&(Q&&n.lineWidth(B),T=B)}function W(B,_e,ve){B?(Xe(n.POLYGON_OFFSET_FILL),(N!==_e||H!==ve)&&(n.polygonOffset(_e,ve),N=_e,H=ve)):Le(n.POLYGON_OFFSET_FILL)}function ue(B){B?Xe(n.SCISSOR_TEST):Le(n.SCISSOR_TEST)}function le(B){B===void 0&&(B=n.TEXTURE0+q-1),ae!==B&&(n.activeTexture(B),ae=B)}function re(B,_e,ve){ve===void 0&&(ae===null?ve=n.TEXTURE0+q-1:ve=ae);let ke=pe[ve];ke===void 0&&(ke={type:void 0,texture:void 0},pe[ve]=ke),(ke.type!==B||ke.texture!==_e)&&(ae!==ve&&(n.activeTexture(ve),ae=ve),n.bindTexture(B,_e||Be[B]),ke.type=B,ke.texture=_e)}function Ie(){let B=pe[ae];B!==void 0&&B.type!==void 0&&(n.bindTexture(B.type,null),B.type=void 0,B.texture=void 0)}function Se(){try{n.compressedTexImage2D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function Ce(){try{n.compressedTexImage3D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function Fe(){try{n.texSubImage2D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function Je(){try{n.texSubImage3D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function ce(){try{n.compressedTexSubImage2D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function lt(){try{n.compressedTexSubImage3D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function z(){try{n.texStorage2D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function he(){try{n.texStorage3D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function be(){try{n.texImage2D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function me(){try{n.texImage3D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function Ne(B){Me.equals(B)===!1&&(n.scissor(B.x,B.y,B.z,B.w),Me.copy(B))}function ct(B){Re.equals(B)===!1&&(n.viewport(B.x,B.y,B.z,B.w),Re.copy(B))}function dt(B,_e){let ve=u.get(_e);ve===void 0&&(ve=new WeakMap,u.set(_e,ve));let ke=ve.get(B);ke===void 0&&(ke=n.getUniformBlockIndex(_e,B.name),ve.set(B,ke))}function rt(B,_e){let ke=u.get(_e).get(B);h.get(_e)!==ke&&(n.uniformBlockBinding(_e,ke,B.__bindingPointIndex),h.set(_e,ke))}function xe(){n.disable(n.BLEND),n.disable(n.CULL_FACE),n.disable(n.DEPTH_TEST),n.disable(n.POLYGON_OFFSET_FILL),n.disable(n.SCISSOR_TEST),n.disable(n.STENCIL_TEST),n.disable(n.SAMPLE_ALPHA_TO_COVERAGE),n.blendEquation(n.FUNC_ADD),n.blendFunc(n.ONE,n.ZERO),n.blendFuncSeparate(n.ONE,n.ZERO,n.ONE,n.ZERO),n.blendColor(0,0,0,0),n.colorMask(!0,!0,!0,!0),n.clearColor(0,0,0,0),n.depthMask(!0),n.depthFunc(n.LESS),n.clearDepth(1),n.stencilMask(4294967295),n.stencilFunc(n.ALWAYS,0,4294967295),n.stencilOp(n.KEEP,n.KEEP,n.KEEP),n.clearStencil(0),n.cullFace(n.BACK),n.frontFace(n.CCW),n.polygonOffset(0,0),n.activeTexture(n.TEXTURE0),n.bindFramebuffer(n.FRAMEBUFFER,null),i===!0&&(n.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),n.bindFramebuffer(n.READ_FRAMEBUFFER,null)),n.useProgram(null),n.lineWidth(1),n.scissor(0,0,n.canvas.width,n.canvas.height),n.viewport(0,0,n.canvas.width,n.canvas.height),f={},ae=null,pe={},d={},g=new WeakMap,y=[],p=null,m=!1,x=null,_=null,M=null,D=null,P=null,A=null,F=null,E=new ge(0,0,0),b=0,L=!1,I=null,V=null,T=null,N=null,H=null,Me.set(0,0,n.canvas.width,n.canvas.height),Re.set(0,0,n.canvas.width,n.canvas.height),a.reset(),l.reset(),c.reset()}return{buffers:{color:a,depth:l,stencil:c},enable:Xe,disable:Le,bindFramebuffer:qe,drawBuffers:O,useProgram:ye,setBlending:te,setMaterial:Ue,setFlipSided:we,setCullFace:R,setLineWidth:S,setPolygonOffset:W,setScissorTest:ue,activeTexture:le,bindTexture:re,unbindTexture:Ie,compressedTexImage2D:Se,compressedTexImage3D:Ce,texImage2D:be,texImage3D:me,updateUBOMapping:dt,uniformBlockBinding:rt,texStorage2D:z,texStorage3D:he,texSubImage2D:Fe,texSubImage3D:Je,compressedTexSubImage2D:ce,compressedTexSubImage3D:lt,scissor:Ne,viewport:ct,reset:xe}}function tx(n,e,t,i,s,r,o){let a=s.isWebGL2,l=e.has("WEBGL_multisampled_render_to_texture")?e.get("WEBGL_multisampled_render_to_texture"):null,c=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),h=new WeakMap,u,f=new WeakMap,d=!1;try{d=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function g(R,S){return d?new OffscreenCanvas(R,S):xl("canvas")}function y(R,S,W,ue){let le=1;if((R.width>ue||R.height>ue)&&(le=ue/Math.max(R.width,R.height)),le<1||S===!0)if(typeof HTMLImageElement<"u"&&R instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&R instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&R instanceof ImageBitmap){let re=S?vl:Math.floor,Ie=re(le*R.width),Se=re(le*R.height);u===void 0&&(u=g(Ie,Se));let Ce=W?g(Ie,Se):u;return Ce.width=Ie,Ce.height=Se,Ce.getContext("2d").drawImage(R,0,0,Ie,Se),console.warn("THREE.WebGLRenderer: Texture has been resized from ("+R.width+"x"+R.height+") to ("+Ie+"x"+Se+")."),Ce}else return"data"in R&&console.warn("THREE.WebGLRenderer: Image in DataTexture is too big ("+R.width+"x"+R.height+")."),R;return R}function p(R){return Uh(R.width)&&Uh(R.height)}function m(R){return a?!1:R.wrapS!==mi||R.wrapT!==mi||R.minFilter!==Rn&&R.minFilter!==ei}function x(R,S){return R.generateMipmaps&&S&&R.minFilter!==Rn&&R.minFilter!==ei}function _(R){n.generateMipmap(R)}function M(R,S,W,ue,le=!1){if(a===!1)return S;if(R!==null){if(n[R]!==void 0)return n[R];console.warn("THREE.WebGLRenderer: Attempt to use non-existing WebGL internal format '"+R+"'")}let re=S;if(S===n.RED&&(W===n.FLOAT&&(re=n.R32F),W===n.HALF_FLOAT&&(re=n.R16F),W===n.UNSIGNED_BYTE&&(re=n.R8)),S===n.RED_INTEGER&&(W===n.UNSIGNED_BYTE&&(re=n.R8UI),W===n.UNSIGNED_SHORT&&(re=n.R16UI),W===n.UNSIGNED_INT&&(re=n.R32UI),W===n.BYTE&&(re=n.R8I),W===n.SHORT&&(re=n.R16I),W===n.INT&&(re=n.R32I)),S===n.RG&&(W===n.FLOAT&&(re=n.RG32F),W===n.HALF_FLOAT&&(re=n.RG16F),W===n.UNSIGNED_BYTE&&(re=n.RG8)),S===n.RGBA){let Ie=le?ml:Et.getTransfer(ue);W===n.FLOAT&&(re=n.RGBA32F),W===n.HALF_FLOAT&&(re=n.RGBA16F),W===n.UNSIGNED_BYTE&&(re=Ie===Lt?n.SRGB8_ALPHA8:n.RGBA8),W===n.UNSIGNED_SHORT_4_4_4_4&&(re=n.RGBA4),W===n.UNSIGNED_SHORT_5_5_5_1&&(re=n.RGB5_A1)}return(re===n.R16F||re===n.R32F||re===n.RG16F||re===n.RG32F||re===n.RGBA16F||re===n.RGBA32F)&&e.get("EXT_color_buffer_float"),re}function D(R,S,W){return x(R,W)===!0||R.isFramebufferTexture&&R.minFilter!==Rn&&R.minFilter!==ei?Math.log2(Math.max(S.width,S.height))+1:R.mipmaps!==void 0&&R.mipmaps.length>0?R.mipmaps.length:R.isCompressedTexture&&Array.isArray(R.image)?S.mipmaps.length:1}function P(R){return R===Rn||R===Cf||R===Xc?n.NEAREST:n.LINEAR}function A(R){let S=R.target;S.removeEventListener("dispose",A),E(S),S.isVideoTexture&&h.delete(S)}function F(R){let S=R.target;S.removeEventListener("dispose",F),L(S)}function E(R){let S=i.get(R);if(S.__webglInit===void 0)return;let W=R.source,ue=f.get(W);if(ue){let le=ue[S.__cacheKey];le.usedTimes--,le.usedTimes===0&&b(R),Object.keys(ue).length===0&&f.delete(W)}i.remove(R)}function b(R){let S=i.get(R);n.deleteTexture(S.__webglTexture);let W=R.source,ue=f.get(W);delete ue[S.__cacheKey],o.memory.textures--}function L(R){let S=R.texture,W=i.get(R),ue=i.get(S);if(ue.__webglTexture!==void 0&&(n.deleteTexture(ue.__webglTexture),o.memory.textures--),R.depthTexture&&R.depthTexture.dispose(),R.isWebGLCubeRenderTarget)for(let le=0;le<6;le++){if(Array.isArray(W.__webglFramebuffer[le]))for(let re=0;re<W.__webglFramebuffer[le].length;re++)n.deleteFramebuffer(W.__webglFramebuffer[le][re]);else n.deleteFramebuffer(W.__webglFramebuffer[le]);W.__webglDepthbuffer&&n.deleteRenderbuffer(W.__webglDepthbuffer[le])}else{if(Array.isArray(W.__webglFramebuffer))for(let le=0;le<W.__webglFramebuffer.length;le++)n.deleteFramebuffer(W.__webglFramebuffer[le]);else n.deleteFramebuffer(W.__webglFramebuffer);if(W.__webglDepthbuffer&&n.deleteRenderbuffer(W.__webglDepthbuffer),W.__webglMultisampledFramebuffer&&n.deleteFramebuffer(W.__webglMultisampledFramebuffer),W.__webglColorRenderbuffer)for(let le=0;le<W.__webglColorRenderbuffer.length;le++)W.__webglColorRenderbuffer[le]&&n.deleteRenderbuffer(W.__webglColorRenderbuffer[le]);W.__webglDepthRenderbuffer&&n.deleteRenderbuffer(W.__webglDepthRenderbuffer)}if(R.isWebGLMultipleRenderTargets)for(let le=0,re=S.length;le<re;le++){let Ie=i.get(S[le]);Ie.__webglTexture&&(n.deleteTexture(Ie.__webglTexture),o.memory.textures--),i.remove(S[le])}i.remove(S),i.remove(R)}let I=0;function V(){I=0}function T(){let R=I;return R>=s.maxTextures&&console.warn("THREE.WebGLTextures: Trying to use "+R+" texture units while this GPU supports only "+s.maxTextures),I+=1,R}function N(R){let S=[];return S.push(R.wrapS),S.push(R.wrapT),S.push(R.wrapR||0),S.push(R.magFilter),S.push(R.minFilter),S.push(R.anisotropy),S.push(R.internalFormat),S.push(R.format),S.push(R.type),S.push(R.generateMipmaps),S.push(R.premultiplyAlpha),S.push(R.flipY),S.push(R.unpackAlignment),S.push(R.colorSpace),S.join()}function H(R,S){let W=i.get(R);if(R.isVideoTexture&&Ue(R),R.isRenderTargetTexture===!1&&R.version>0&&W.__version!==R.version){let ue=R.image;if(ue===null)console.warn("THREE.WebGLRenderer: Texture marked for update but no image data found.");else if(ue.complete===!1)console.warn("THREE.WebGLRenderer: Texture marked for update but image is incomplete");else{Me(W,R,S);return}}t.bindTexture(n.TEXTURE_2D,W.__webglTexture,n.TEXTURE0+S)}function q(R,S){let W=i.get(R);if(R.version>0&&W.__version!==R.version){Me(W,R,S);return}t.bindTexture(n.TEXTURE_2D_ARRAY,W.__webglTexture,n.TEXTURE0+S)}function Q(R,S){let W=i.get(R);if(R.version>0&&W.__version!==R.version){Me(W,R,S);return}t.bindTexture(n.TEXTURE_3D,W.__webglTexture,n.TEXTURE0+S)}function $(R,S){let W=i.get(R);if(R.version>0&&W.__version!==R.version){Re(W,R,S);return}t.bindTexture(n.TEXTURE_CUBE_MAP,W.__webglTexture,n.TEXTURE0+S)}let se={[Bo]:n.REPEAT,[mi]:n.CLAMP_TO_EDGE,[Ih]:n.MIRRORED_REPEAT},ae={[Rn]:n.NEAREST,[Cf]:n.NEAREST_MIPMAP_NEAREST,[Xc]:n.NEAREST_MIPMAP_LINEAR,[ei]:n.LINEAR,[zm]:n.LINEAR_MIPMAP_NEAREST,[Ho]:n.LINEAR_MIPMAP_LINEAR},pe={[Zm]:n.NEVER,[eg]:n.ALWAYS,[Jm]:n.LESS,[gp]:n.LEQUAL,[Km]:n.EQUAL,[Qm]:n.GEQUAL,[$m]:n.GREATER,[jm]:n.NOTEQUAL};function Z(R,S,W){if(W?(n.texParameteri(R,n.TEXTURE_WRAP_S,se[S.wrapS]),n.texParameteri(R,n.TEXTURE_WRAP_T,se[S.wrapT]),(R===n.TEXTURE_3D||R===n.TEXTURE_2D_ARRAY)&&n.texParameteri(R,n.TEXTURE_WRAP_R,se[S.wrapR]),n.texParameteri(R,n.TEXTURE_MAG_FILTER,ae[S.magFilter]),n.texParameteri(R,n.TEXTURE_MIN_FILTER,ae[S.minFilter])):(n.texParameteri(R,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(R,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE),(R===n.TEXTURE_3D||R===n.TEXTURE_2D_ARRAY)&&n.texParameteri(R,n.TEXTURE_WRAP_R,n.CLAMP_TO_EDGE),(S.wrapS!==mi||S.wrapT!==mi)&&console.warn("THREE.WebGLRenderer: Texture is not power of two. Texture.wrapS and Texture.wrapT should be set to THREE.ClampToEdgeWrapping."),n.texParameteri(R,n.TEXTURE_MAG_FILTER,P(S.magFilter)),n.texParameteri(R,n.TEXTURE_MIN_FILTER,P(S.minFilter)),S.minFilter!==Rn&&S.minFilter!==ei&&console.warn("THREE.WebGLRenderer: Texture is not power of two. Texture.minFilter should be set to THREE.NearestFilter or THREE.LinearFilter.")),S.compareFunction&&(n.texParameteri(R,n.TEXTURE_COMPARE_MODE,n.COMPARE_REF_TO_TEXTURE),n.texParameteri(R,n.TEXTURE_COMPARE_FUNC,pe[S.compareFunction])),e.has("EXT_texture_filter_anisotropic")===!0){let ue=e.get("EXT_texture_filter_anisotropic");if(S.magFilter===Rn||S.minFilter!==Xc&&S.minFilter!==Ho||S.type===hs&&e.has("OES_texture_float_linear")===!1||a===!1&&S.type===Hn&&e.has("OES_texture_half_float_linear")===!1)return;(S.anisotropy>1||i.get(S).__currentAnisotropy)&&(n.texParameterf(R,ue.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(S.anisotropy,s.getMaxAnisotropy())),i.get(S).__currentAnisotropy=S.anisotropy)}}function ne(R,S){let W=!1;R.__webglInit===void 0&&(R.__webglInit=!0,S.addEventListener("dispose",A));let ue=S.source,le=f.get(ue);le===void 0&&(le={},f.set(ue,le));let re=N(S);if(re!==R.__cacheKey){le[re]===void 0&&(le[re]={texture:n.createTexture(),usedTimes:0},o.memory.textures++,W=!0),le[re].usedTimes++;let Ie=le[R.__cacheKey];Ie!==void 0&&(le[R.__cacheKey].usedTimes--,Ie.usedTimes===0&&b(S)),R.__cacheKey=re,R.__webglTexture=le[re].texture}return W}function Me(R,S,W){let ue=n.TEXTURE_2D;(S.isDataArrayTexture||S.isCompressedArrayTexture)&&(ue=n.TEXTURE_2D_ARRAY),S.isData3DTexture&&(ue=n.TEXTURE_3D);let le=ne(R,S),re=S.source;t.bindTexture(ue,R.__webglTexture,n.TEXTURE0+W);let Ie=i.get(re);if(re.version!==Ie.__version||le===!0){t.activeTexture(n.TEXTURE0+W);let Se=Et.getPrimaries(Et.workingColorSpace),Ce=S.colorSpace===Un?null:Et.getPrimaries(S.colorSpace),Fe=S.colorSpace===Un||Se===Ce?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,S.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,S.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,S.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,Fe);let Je=m(S)&&p(S.image)===!1,ce=y(S.image,Je,!1,s.maxTextureSize);ce=we(S,ce);let lt=p(ce)||a,z=r.convert(S.format,S.colorSpace),he=r.convert(S.type),be=M(S.internalFormat,z,he,S.colorSpace,S.isVideoTexture);Z(ue,S,lt);let me,Ne=S.mipmaps,ct=a&&S.isVideoTexture!==!0&&be!==dp,dt=Ie.__version===void 0||le===!0,rt=D(S,ce,lt);if(S.isDepthTexture)be=n.DEPTH_COMPONENT,a?S.type===hs?be=n.DEPTH_COMPONENT32F:S.type===cs?be=n.DEPTH_COMPONENT24:S.type===Xs?be=n.DEPTH24_STENCIL8:be=n.DEPTH_COMPONENT16:S.type===hs&&console.error("WebGLRenderer: Floating point depth texture requires WebGL2."),S.format===qs&&be===n.DEPTH_COMPONENT&&S.type!==Eu&&S.type!==cs&&(console.warn("THREE.WebGLRenderer: Use UnsignedShortType or UnsignedIntType for DepthFormat DepthTexture."),S.type=cs,he=r.convert(S.type)),S.format===Hr&&be===n.DEPTH_COMPONENT&&(be=n.DEPTH_STENCIL,S.type!==Xs&&(console.warn("THREE.WebGLRenderer: Use UnsignedInt248Type for DepthStencilFormat DepthTexture."),S.type=Xs,he=r.convert(S.type))),dt&&(ct?t.texStorage2D(n.TEXTURE_2D,1,be,ce.width,ce.height):t.texImage2D(n.TEXTURE_2D,0,be,ce.width,ce.height,0,z,he,null));else if(S.isDataTexture)if(Ne.length>0&&lt){ct&&dt&&t.texStorage2D(n.TEXTURE_2D,rt,be,Ne[0].width,Ne[0].height);for(let xe=0,B=Ne.length;xe<B;xe++)me=Ne[xe],ct?t.texSubImage2D(n.TEXTURE_2D,xe,0,0,me.width,me.height,z,he,me.data):t.texImage2D(n.TEXTURE_2D,xe,be,me.width,me.height,0,z,he,me.data);S.generateMipmaps=!1}else ct?(dt&&t.texStorage2D(n.TEXTURE_2D,rt,be,ce.width,ce.height),t.texSubImage2D(n.TEXTURE_2D,0,0,0,ce.width,ce.height,z,he,ce.data)):t.texImage2D(n.TEXTURE_2D,0,be,ce.width,ce.height,0,z,he,ce.data);else if(S.isCompressedTexture)if(S.isCompressedArrayTexture){ct&&dt&&t.texStorage3D(n.TEXTURE_2D_ARRAY,rt,be,Ne[0].width,Ne[0].height,ce.depth);for(let xe=0,B=Ne.length;xe<B;xe++)me=Ne[xe],S.format!==gi?z!==null?ct?t.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,xe,0,0,0,me.width,me.height,ce.depth,z,me.data,0,0):t.compressedTexImage3D(n.TEXTURE_2D_ARRAY,xe,be,me.width,me.height,ce.depth,0,me.data,0,0):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):ct?t.texSubImage3D(n.TEXTURE_2D_ARRAY,xe,0,0,0,me.width,me.height,ce.depth,z,he,me.data):t.texImage3D(n.TEXTURE_2D_ARRAY,xe,be,me.width,me.height,ce.depth,0,z,he,me.data)}else{ct&&dt&&t.texStorage2D(n.TEXTURE_2D,rt,be,Ne[0].width,Ne[0].height);for(let xe=0,B=Ne.length;xe<B;xe++)me=Ne[xe],S.format!==gi?z!==null?ct?t.compressedTexSubImage2D(n.TEXTURE_2D,xe,0,0,me.width,me.height,z,me.data):t.compressedTexImage2D(n.TEXTURE_2D,xe,be,me.width,me.height,0,me.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):ct?t.texSubImage2D(n.TEXTURE_2D,xe,0,0,me.width,me.height,z,he,me.data):t.texImage2D(n.TEXTURE_2D,xe,be,me.width,me.height,0,z,he,me.data)}else if(S.isDataArrayTexture)ct?(dt&&t.texStorage3D(n.TEXTURE_2D_ARRAY,rt,be,ce.width,ce.height,ce.depth),t.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,0,ce.width,ce.height,ce.depth,z,he,ce.data)):t.texImage3D(n.TEXTURE_2D_ARRAY,0,be,ce.width,ce.height,ce.depth,0,z,he,ce.data);else if(S.isData3DTexture)ct?(dt&&t.texStorage3D(n.TEXTURE_3D,rt,be,ce.width,ce.height,ce.depth),t.texSubImage3D(n.TEXTURE_3D,0,0,0,0,ce.width,ce.height,ce.depth,z,he,ce.data)):t.texImage3D(n.TEXTURE_3D,0,be,ce.width,ce.height,ce.depth,0,z,he,ce.data);else if(S.isFramebufferTexture){if(dt)if(ct)t.texStorage2D(n.TEXTURE_2D,rt,be,ce.width,ce.height);else{let xe=ce.width,B=ce.height;for(let _e=0;_e<rt;_e++)t.texImage2D(n.TEXTURE_2D,_e,be,xe,B,0,z,he,null),xe>>=1,B>>=1}}else if(Ne.length>0&&lt){ct&&dt&&t.texStorage2D(n.TEXTURE_2D,rt,be,Ne[0].width,Ne[0].height);for(let xe=0,B=Ne.length;xe<B;xe++)me=Ne[xe],ct?t.texSubImage2D(n.TEXTURE_2D,xe,0,0,z,he,me):t.texImage2D(n.TEXTURE_2D,xe,be,z,he,me);S.generateMipmaps=!1}else ct?(dt&&t.texStorage2D(n.TEXTURE_2D,rt,be,ce.width,ce.height),t.texSubImage2D(n.TEXTURE_2D,0,0,0,z,he,ce)):t.texImage2D(n.TEXTURE_2D,0,be,z,he,ce);x(S,lt)&&_(ue),Ie.__version=re.version,S.onUpdate&&S.onUpdate(S)}R.__version=S.version}function Re(R,S,W){if(S.image.length!==6)return;let ue=ne(R,S),le=S.source;t.bindTexture(n.TEXTURE_CUBE_MAP,R.__webglTexture,n.TEXTURE0+W);let re=i.get(le);if(le.version!==re.__version||ue===!0){t.activeTexture(n.TEXTURE0+W);let Ie=Et.getPrimaries(Et.workingColorSpace),Se=S.colorSpace===Un?null:Et.getPrimaries(S.colorSpace),Ce=S.colorSpace===Un||Ie===Se?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,S.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,S.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,S.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,Ce);let Fe=S.isCompressedTexture||S.image[0].isCompressedTexture,Je=S.image[0]&&S.image[0].isDataTexture,ce=[];for(let xe=0;xe<6;xe++)!Fe&&!Je?ce[xe]=y(S.image[xe],!1,!0,s.maxCubemapSize):ce[xe]=Je?S.image[xe].image:S.image[xe],ce[xe]=we(S,ce[xe]);let lt=ce[0],z=p(lt)||a,he=r.convert(S.format,S.colorSpace),be=r.convert(S.type),me=M(S.internalFormat,he,be,S.colorSpace),Ne=a&&S.isVideoTexture!==!0,ct=re.__version===void 0||ue===!0,dt=D(S,lt,z);Z(n.TEXTURE_CUBE_MAP,S,z);let rt;if(Fe){Ne&&ct&&t.texStorage2D(n.TEXTURE_CUBE_MAP,dt,me,lt.width,lt.height);for(let xe=0;xe<6;xe++){rt=ce[xe].mipmaps;for(let B=0;B<rt.length;B++){let _e=rt[B];S.format!==gi?he!==null?Ne?t.compressedTexSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+xe,B,0,0,_e.width,_e.height,he,_e.data):t.compressedTexImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+xe,B,me,_e.width,_e.height,0,_e.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+xe,B,0,0,_e.width,_e.height,he,be,_e.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+xe,B,me,_e.width,_e.height,0,he,be,_e.data)}}}else{rt=S.mipmaps,Ne&&ct&&(rt.length>0&&dt++,t.texStorage2D(n.TEXTURE_CUBE_MAP,dt,me,ce[0].width,ce[0].height));for(let xe=0;xe<6;xe++)if(Je){Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+xe,0,0,0,ce[xe].width,ce[xe].height,he,be,ce[xe].data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+xe,0,me,ce[xe].width,ce[xe].height,0,he,be,ce[xe].data);for(let B=0;B<rt.length;B++){let ve=rt[B].image[xe].image;Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+xe,B+1,0,0,ve.width,ve.height,he,be,ve.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+xe,B+1,me,ve.width,ve.height,0,he,be,ve.data)}}else{Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+xe,0,0,0,he,be,ce[xe]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+xe,0,me,he,be,ce[xe]);for(let B=0;B<rt.length;B++){let _e=rt[B];Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+xe,B+1,0,0,he,be,_e.image[xe]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+xe,B+1,me,he,be,_e.image[xe])}}}x(S,z)&&_(n.TEXTURE_CUBE_MAP),re.__version=le.version,S.onUpdate&&S.onUpdate(S)}R.__version=S.version}function Ae(R,S,W,ue,le,re){let Ie=r.convert(W.format,W.colorSpace),Se=r.convert(W.type),Ce=M(W.internalFormat,Ie,Se,W.colorSpace);if(!i.get(S).__hasExternalTextures){let Je=Math.max(1,S.width>>re),ce=Math.max(1,S.height>>re);le===n.TEXTURE_3D||le===n.TEXTURE_2D_ARRAY?t.texImage3D(le,re,Ce,Je,ce,S.depth,0,Ie,Se,null):t.texImage2D(le,re,Ce,Je,ce,0,Ie,Se,null)}t.bindFramebuffer(n.FRAMEBUFFER,R),te(S)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,ue,le,i.get(W).__webglTexture,0,de(S)):(le===n.TEXTURE_2D||le>=n.TEXTURE_CUBE_MAP_POSITIVE_X&&le<=n.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&n.framebufferTexture2D(n.FRAMEBUFFER,ue,le,i.get(W).__webglTexture,re),t.bindFramebuffer(n.FRAMEBUFFER,null)}function Be(R,S,W){if(n.bindRenderbuffer(n.RENDERBUFFER,R),S.depthBuffer&&!S.stencilBuffer){let ue=a===!0?n.DEPTH_COMPONENT24:n.DEPTH_COMPONENT16;if(W||te(S)){let le=S.depthTexture;le&&le.isDepthTexture&&(le.type===hs?ue=n.DEPTH_COMPONENT32F:le.type===cs&&(ue=n.DEPTH_COMPONENT24));let re=de(S);te(S)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,re,ue,S.width,S.height):n.renderbufferStorageMultisample(n.RENDERBUFFER,re,ue,S.width,S.height)}else n.renderbufferStorage(n.RENDERBUFFER,ue,S.width,S.height);n.framebufferRenderbuffer(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.RENDERBUFFER,R)}else if(S.depthBuffer&&S.stencilBuffer){let ue=de(S);W&&te(S)===!1?n.renderbufferStorageMultisample(n.RENDERBUFFER,ue,n.DEPTH24_STENCIL8,S.width,S.height):te(S)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,ue,n.DEPTH24_STENCIL8,S.width,S.height):n.renderbufferStorage(n.RENDERBUFFER,n.DEPTH_STENCIL,S.width,S.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.RENDERBUFFER,R)}else{let ue=S.isWebGLMultipleRenderTargets===!0?S.texture:[S.texture];for(let le=0;le<ue.length;le++){let re=ue[le],Ie=r.convert(re.format,re.colorSpace),Se=r.convert(re.type),Ce=M(re.internalFormat,Ie,Se,re.colorSpace),Fe=de(S);W&&te(S)===!1?n.renderbufferStorageMultisample(n.RENDERBUFFER,Fe,Ce,S.width,S.height):te(S)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,Fe,Ce,S.width,S.height):n.renderbufferStorage(n.RENDERBUFFER,Ce,S.width,S.height)}}n.bindRenderbuffer(n.RENDERBUFFER,null)}function Xe(R,S){if(S&&S.isWebGLCubeRenderTarget)throw new Error("Depth Texture with cube render targets is not supported");if(t.bindFramebuffer(n.FRAMEBUFFER,R),!(S.depthTexture&&S.depthTexture.isDepthTexture))throw new Error("renderTarget.depthTexture must be an instance of THREE.DepthTexture");(!i.get(S.depthTexture).__webglTexture||S.depthTexture.image.width!==S.width||S.depthTexture.image.height!==S.height)&&(S.depthTexture.image.width=S.width,S.depthTexture.image.height=S.height,S.depthTexture.needsUpdate=!0),H(S.depthTexture,0);let ue=i.get(S.depthTexture).__webglTexture,le=de(S);if(S.depthTexture.format===qs)te(S)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,ue,0,le):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,ue,0);else if(S.depthTexture.format===Hr)te(S)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,ue,0,le):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,ue,0);else throw new Error("Unknown depthTexture format")}function Le(R){let S=i.get(R),W=R.isWebGLCubeRenderTarget===!0;if(R.depthTexture&&!S.__autoAllocateDepthBuffer){if(W)throw new Error("target.depthTexture not supported in Cube render targets");Xe(S.__webglFramebuffer,R)}else if(W){S.__webglDepthbuffer=[];for(let ue=0;ue<6;ue++)t.bindFramebuffer(n.FRAMEBUFFER,S.__webglFramebuffer[ue]),S.__webglDepthbuffer[ue]=n.createRenderbuffer(),Be(S.__webglDepthbuffer[ue],R,!1)}else t.bindFramebuffer(n.FRAMEBUFFER,S.__webglFramebuffer),S.__webglDepthbuffer=n.createRenderbuffer(),Be(S.__webglDepthbuffer,R,!1);t.bindFramebuffer(n.FRAMEBUFFER,null)}function qe(R,S,W){let ue=i.get(R);S!==void 0&&Ae(ue.__webglFramebuffer,R,R.texture,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,0),W!==void 0&&Le(R)}function O(R){let S=R.texture,W=i.get(R),ue=i.get(S);R.addEventListener("dispose",F),R.isWebGLMultipleRenderTargets!==!0&&(ue.__webglTexture===void 0&&(ue.__webglTexture=n.createTexture()),ue.__version=S.version,o.memory.textures++);let le=R.isWebGLCubeRenderTarget===!0,re=R.isWebGLMultipleRenderTargets===!0,Ie=p(R)||a;if(le){W.__webglFramebuffer=[];for(let Se=0;Se<6;Se++)if(a&&S.mipmaps&&S.mipmaps.length>0){W.__webglFramebuffer[Se]=[];for(let Ce=0;Ce<S.mipmaps.length;Ce++)W.__webglFramebuffer[Se][Ce]=n.createFramebuffer()}else W.__webglFramebuffer[Se]=n.createFramebuffer()}else{if(a&&S.mipmaps&&S.mipmaps.length>0){W.__webglFramebuffer=[];for(let Se=0;Se<S.mipmaps.length;Se++)W.__webglFramebuffer[Se]=n.createFramebuffer()}else W.__webglFramebuffer=n.createFramebuffer();if(re)if(s.drawBuffers){let Se=R.texture;for(let Ce=0,Fe=Se.length;Ce<Fe;Ce++){let Je=i.get(Se[Ce]);Je.__webglTexture===void 0&&(Je.__webglTexture=n.createTexture(),o.memory.textures++)}}else console.warn("THREE.WebGLRenderer: WebGLMultipleRenderTargets can only be used with WebGL2 or WEBGL_draw_buffers extension.");if(a&&R.samples>0&&te(R)===!1){let Se=re?S:[S];W.__webglMultisampledFramebuffer=n.createFramebuffer(),W.__webglColorRenderbuffer=[],t.bindFramebuffer(n.FRAMEBUFFER,W.__webglMultisampledFramebuffer);for(let Ce=0;Ce<Se.length;Ce++){let Fe=Se[Ce];W.__webglColorRenderbuffer[Ce]=n.createRenderbuffer(),n.bindRenderbuffer(n.RENDERBUFFER,W.__webglColorRenderbuffer[Ce]);let Je=r.convert(Fe.format,Fe.colorSpace),ce=r.convert(Fe.type),lt=M(Fe.internalFormat,Je,ce,Fe.colorSpace,R.isXRRenderTarget===!0),z=de(R);n.renderbufferStorageMultisample(n.RENDERBUFFER,z,lt,R.width,R.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+Ce,n.RENDERBUFFER,W.__webglColorRenderbuffer[Ce])}n.bindRenderbuffer(n.RENDERBUFFER,null),R.depthBuffer&&(W.__webglDepthRenderbuffer=n.createRenderbuffer(),Be(W.__webglDepthRenderbuffer,R,!0)),t.bindFramebuffer(n.FRAMEBUFFER,null)}}if(le){t.bindTexture(n.TEXTURE_CUBE_MAP,ue.__webglTexture),Z(n.TEXTURE_CUBE_MAP,S,Ie);for(let Se=0;Se<6;Se++)if(a&&S.mipmaps&&S.mipmaps.length>0)for(let Ce=0;Ce<S.mipmaps.length;Ce++)Ae(W.__webglFramebuffer[Se][Ce],R,S,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+Se,Ce);else Ae(W.__webglFramebuffer[Se],R,S,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+Se,0);x(S,Ie)&&_(n.TEXTURE_CUBE_MAP),t.unbindTexture()}else if(re){let Se=R.texture;for(let Ce=0,Fe=Se.length;Ce<Fe;Ce++){let Je=Se[Ce],ce=i.get(Je);t.bindTexture(n.TEXTURE_2D,ce.__webglTexture),Z(n.TEXTURE_2D,Je,Ie),Ae(W.__webglFramebuffer,R,Je,n.COLOR_ATTACHMENT0+Ce,n.TEXTURE_2D,0),x(Je,Ie)&&_(n.TEXTURE_2D)}t.unbindTexture()}else{let Se=n.TEXTURE_2D;if((R.isWebGL3DRenderTarget||R.isWebGLArrayRenderTarget)&&(a?Se=R.isWebGL3DRenderTarget?n.TEXTURE_3D:n.TEXTURE_2D_ARRAY:console.error("THREE.WebGLTextures: THREE.Data3DTexture and THREE.DataArrayTexture only supported with WebGL2.")),t.bindTexture(Se,ue.__webglTexture),Z(Se,S,Ie),a&&S.mipmaps&&S.mipmaps.length>0)for(let Ce=0;Ce<S.mipmaps.length;Ce++)Ae(W.__webglFramebuffer[Ce],R,S,n.COLOR_ATTACHMENT0,Se,Ce);else Ae(W.__webglFramebuffer,R,S,n.COLOR_ATTACHMENT0,Se,0);x(S,Ie)&&_(Se),t.unbindTexture()}R.depthBuffer&&Le(R)}function ye(R){let S=p(R)||a,W=R.isWebGLMultipleRenderTargets===!0?R.texture:[R.texture];for(let ue=0,le=W.length;ue<le;ue++){let re=W[ue];if(x(re,S)){let Ie=R.isWebGLCubeRenderTarget?n.TEXTURE_CUBE_MAP:n.TEXTURE_2D,Se=i.get(re).__webglTexture;t.bindTexture(Ie,Se),_(Ie),t.unbindTexture()}}}function ee(R){if(a&&R.samples>0&&te(R)===!1){let S=R.isWebGLMultipleRenderTargets?R.texture:[R.texture],W=R.width,ue=R.height,le=n.COLOR_BUFFER_BIT,re=[],Ie=R.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,Se=i.get(R),Ce=R.isWebGLMultipleRenderTargets===!0;if(Ce)for(let Fe=0;Fe<S.length;Fe++)t.bindFramebuffer(n.FRAMEBUFFER,Se.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+Fe,n.RENDERBUFFER,null),t.bindFramebuffer(n.FRAMEBUFFER,Se.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+Fe,n.TEXTURE_2D,null,0);t.bindFramebuffer(n.READ_FRAMEBUFFER,Se.__webglMultisampledFramebuffer),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,Se.__webglFramebuffer);for(let Fe=0;Fe<S.length;Fe++){re.push(n.COLOR_ATTACHMENT0+Fe),R.depthBuffer&&re.push(Ie);let Je=Se.__ignoreDepthValues!==void 0?Se.__ignoreDepthValues:!1;if(Je===!1&&(R.depthBuffer&&(le|=n.DEPTH_BUFFER_BIT),R.stencilBuffer&&(le|=n.STENCIL_BUFFER_BIT)),Ce&&n.framebufferRenderbuffer(n.READ_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.RENDERBUFFER,Se.__webglColorRenderbuffer[Fe]),Je===!0&&(n.invalidateFramebuffer(n.READ_FRAMEBUFFER,[Ie]),n.invalidateFramebuffer(n.DRAW_FRAMEBUFFER,[Ie])),Ce){let ce=i.get(S[Fe]).__webglTexture;n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,ce,0)}n.blitFramebuffer(0,0,W,ue,0,0,W,ue,le,n.NEAREST),c&&n.invalidateFramebuffer(n.READ_FRAMEBUFFER,re)}if(t.bindFramebuffer(n.READ_FRAMEBUFFER,null),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),Ce)for(let Fe=0;Fe<S.length;Fe++){t.bindFramebuffer(n.FRAMEBUFFER,Se.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+Fe,n.RENDERBUFFER,Se.__webglColorRenderbuffer[Fe]);let Je=i.get(S[Fe]).__webglTexture;t.bindFramebuffer(n.FRAMEBUFFER,Se.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+Fe,n.TEXTURE_2D,Je,0)}t.bindFramebuffer(n.DRAW_FRAMEBUFFER,Se.__webglMultisampledFramebuffer)}}function de(R){return Math.min(s.maxSamples,R.samples)}function te(R){let S=i.get(R);return a&&R.samples>0&&e.has("WEBGL_multisampled_render_to_texture")===!0&&S.__useRenderToTexture!==!1}function Ue(R){let S=o.render.frame;h.get(R)!==S&&(h.set(R,S),R.update())}function we(R,S){let W=R.colorSpace,ue=R.format,le=R.type;return R.isCompressedTexture===!0||R.isVideoTexture===!0||R.format===Dh||W!==Zi&&W!==Un&&(Et.getTransfer(W)===Lt?a===!1?e.has("EXT_sRGB")===!0&&ue===gi?(R.format=Dh,R.minFilter=ei,R.generateMipmaps=!1):S=bl.sRGBToLinear(S):(ue!==gi||le!==ps)&&console.warn("THREE.WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):console.error("THREE.WebGLTextures: Unsupported texture color space:",W)),S}this.allocateTextureUnit=T,this.resetTextureUnits=V,this.setTexture2D=H,this.setTexture2DArray=q,this.setTexture3D=Q,this.setTextureCube=$,this.rebindTextures=qe,this.setupRenderTarget=O,this.updateRenderTargetMipmap=ye,this.updateMultisampleRenderTarget=ee,this.setupDepthRenderbuffer=Le,this.setupFrameBufferTexture=Ae,this.useMultisampledRTT=te}function nx(n,e,t){let i=t.isWebGL2;function s(r,o=Un){let a,l=Et.getTransfer(o);if(r===ps)return n.UNSIGNED_BYTE;if(r===lp)return n.UNSIGNED_SHORT_4_4_4_4;if(r===cp)return n.UNSIGNED_SHORT_5_5_5_1;if(r===Om)return n.BYTE;if(r===Fm)return n.SHORT;if(r===Eu)return n.UNSIGNED_SHORT;if(r===ap)return n.INT;if(r===cs)return n.UNSIGNED_INT;if(r===hs)return n.FLOAT;if(r===Hn)return i?n.HALF_FLOAT:(a=e.get("OES_texture_half_float"),a!==null?a.HALF_FLOAT_OES:null);if(r===km)return n.ALPHA;if(r===gi)return n.RGBA;if(r===Bm)return n.LUMINANCE;if(r===Hm)return n.LUMINANCE_ALPHA;if(r===qs)return n.DEPTH_COMPONENT;if(r===Hr)return n.DEPTH_STENCIL;if(r===Dh)return a=e.get("EXT_sRGB"),a!==null?a.SRGB_ALPHA_EXT:null;if(r===Vm)return n.RED;if(r===hp)return n.RED_INTEGER;if(r===Gm)return n.RG;if(r===up)return n.RG_INTEGER;if(r===fp)return n.RGBA_INTEGER;if(r===qc||r===Yc||r===Zc||r===Jc)if(l===Lt)if(a=e.get("WEBGL_compressed_texture_s3tc_srgb"),a!==null){if(r===qc)return a.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(r===Yc)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(r===Zc)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(r===Jc)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(a=e.get("WEBGL_compressed_texture_s3tc"),a!==null){if(r===qc)return a.COMPRESSED_RGB_S3TC_DXT1_EXT;if(r===Yc)return a.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(r===Zc)return a.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(r===Jc)return a.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(r===Pf||r===If||r===Lf||r===Df)if(a=e.get("WEBGL_compressed_texture_pvrtc"),a!==null){if(r===Pf)return a.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(r===If)return a.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(r===Lf)return a.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(r===Df)return a.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(r===dp)return a=e.get("WEBGL_compressed_texture_etc1"),a!==null?a.COMPRESSED_RGB_ETC1_WEBGL:null;if(r===Uf||r===Nf)if(a=e.get("WEBGL_compressed_texture_etc"),a!==null){if(r===Uf)return l===Lt?a.COMPRESSED_SRGB8_ETC2:a.COMPRESSED_RGB8_ETC2;if(r===Nf)return l===Lt?a.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:a.COMPRESSED_RGBA8_ETC2_EAC}else return null;if(r===zf||r===Of||r===Ff||r===kf||r===Bf||r===Hf||r===Vf||r===Gf||r===Wf||r===Xf||r===qf||r===Yf||r===Zf||r===Jf)if(a=e.get("WEBGL_compressed_texture_astc"),a!==null){if(r===zf)return l===Lt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:a.COMPRESSED_RGBA_ASTC_4x4_KHR;if(r===Of)return l===Lt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:a.COMPRESSED_RGBA_ASTC_5x4_KHR;if(r===Ff)return l===Lt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:a.COMPRESSED_RGBA_ASTC_5x5_KHR;if(r===kf)return l===Lt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:a.COMPRESSED_RGBA_ASTC_6x5_KHR;if(r===Bf)return l===Lt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:a.COMPRESSED_RGBA_ASTC_6x6_KHR;if(r===Hf)return l===Lt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:a.COMPRESSED_RGBA_ASTC_8x5_KHR;if(r===Vf)return l===Lt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:a.COMPRESSED_RGBA_ASTC_8x6_KHR;if(r===Gf)return l===Lt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:a.COMPRESSED_RGBA_ASTC_8x8_KHR;if(r===Wf)return l===Lt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:a.COMPRESSED_RGBA_ASTC_10x5_KHR;if(r===Xf)return l===Lt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:a.COMPRESSED_RGBA_ASTC_10x6_KHR;if(r===qf)return l===Lt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:a.COMPRESSED_RGBA_ASTC_10x8_KHR;if(r===Yf)return l===Lt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:a.COMPRESSED_RGBA_ASTC_10x10_KHR;if(r===Zf)return l===Lt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:a.COMPRESSED_RGBA_ASTC_12x10_KHR;if(r===Jf)return l===Lt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:a.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(r===Kc||r===Kf||r===$f)if(a=e.get("EXT_texture_compression_bptc"),a!==null){if(r===Kc)return l===Lt?a.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:a.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(r===Kf)return a.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(r===$f)return a.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(r===Wm||r===jf||r===Qf||r===ed)if(a=e.get("EXT_texture_compression_rgtc"),a!==null){if(r===Kc)return a.COMPRESSED_RED_RGTC1_EXT;if(r===jf)return a.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(r===Qf)return a.COMPRESSED_RED_GREEN_RGTC2_EXT;if(r===ed)return a.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return r===Xs?i?n.UNSIGNED_INT_24_8:(a=e.get("WEBGL_depth_texture"),a!==null?a.UNSIGNED_INT_24_8_WEBGL:null):n[r]!==void 0?n[r]:null}return{convert:s}}var Yh=class extends yn{constructor(e=[]){super(),this.isArrayCamera=!0,this.cameras=e}},us=class extends fn{constructor(){super(),this.isGroup=!0,this.type="Group"}},ix={type:"move"},Oo=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new us,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new us,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new v,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new v),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new us,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new v,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new v),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){let t=this._hand;if(t)for(let i of e.hand.values())this._getHandJoint(t,i)}return this.dispatchEvent({type:"connected",data:e}),this}disconnect(e){return this.dispatchEvent({type:"disconnected",data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,i){let s=null,r=null,o=null,a=this._targetRay,l=this._grip,c=this._hand;if(e&&t.session.visibilityState!=="visible-blurred"){if(c&&e.hand){o=!0;for(let y of e.hand.values()){let p=t.getJointPose(y,i),m=this._getHandJoint(c,y);p!==null&&(m.matrix.fromArray(p.transform.matrix),m.matrix.decompose(m.position,m.rotation,m.scale),m.matrixWorldNeedsUpdate=!0,m.jointRadius=p.radius),m.visible=p!==null}let h=c.joints["index-finger-tip"],u=c.joints["thumb-tip"],f=h.position.distanceTo(u.position),d=.02,g=.005;c.inputState.pinching&&f>d+g?(c.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:e.handedness,target:this})):!c.inputState.pinching&&f<=d-g&&(c.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:e.handedness,target:this}))}else l!==null&&e.gripSpace&&(r=t.getPose(e.gripSpace,i),r!==null&&(l.matrix.fromArray(r.transform.matrix),l.matrix.decompose(l.position,l.rotation,l.scale),l.matrixWorldNeedsUpdate=!0,r.linearVelocity?(l.hasLinearVelocity=!0,l.linearVelocity.copy(r.linearVelocity)):l.hasLinearVelocity=!1,r.angularVelocity?(l.hasAngularVelocity=!0,l.angularVelocity.copy(r.angularVelocity)):l.hasAngularVelocity=!1));a!==null&&(s=t.getPose(e.targetRaySpace,i),s===null&&r!==null&&(s=r),s!==null&&(a.matrix.fromArray(s.transform.matrix),a.matrix.decompose(a.position,a.rotation,a.scale),a.matrixWorldNeedsUpdate=!0,s.linearVelocity?(a.hasLinearVelocity=!0,a.linearVelocity.copy(s.linearVelocity)):a.hasLinearVelocity=!1,s.angularVelocity?(a.hasAngularVelocity=!0,a.angularVelocity.copy(s.angularVelocity)):a.hasAngularVelocity=!1,this.dispatchEvent(ix)))}return a!==null&&(a.visible=s!==null),l!==null&&(l.visible=r!==null),c!==null&&(c.visible=o!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){let i=new us;i.matrixAutoUpdate=!1,i.visible=!1,e.joints[t.jointName]=i,e.add(i)}return e.joints[t.jointName]}},Zh=class extends Ii{constructor(e,t){super();let i=this,s=null,r=1,o=null,a="local-floor",l=1,c=null,h=null,u=null,f=null,d=null,g=null,y=t.getContextAttributes(),p=null,m=null,x=[],_=[],M=new j,D=null,P=new yn;P.layers.enable(1),P.viewport=new Bt;let A=new yn;A.layers.enable(2),A.viewport=new Bt;let F=[P,A],E=new Yh;E.layers.enable(1),E.layers.enable(2);let b=null,L=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(Z){let ne=x[Z];return ne===void 0&&(ne=new Oo,x[Z]=ne),ne.getTargetRaySpace()},this.getControllerGrip=function(Z){let ne=x[Z];return ne===void 0&&(ne=new Oo,x[Z]=ne),ne.getGripSpace()},this.getHand=function(Z){let ne=x[Z];return ne===void 0&&(ne=new Oo,x[Z]=ne),ne.getHandSpace()};function I(Z){let ne=_.indexOf(Z.inputSource);if(ne===-1)return;let Me=x[ne];Me!==void 0&&(Me.update(Z.inputSource,Z.frame,c||o),Me.dispatchEvent({type:Z.type,data:Z.inputSource}))}function V(){s.removeEventListener("select",I),s.removeEventListener("selectstart",I),s.removeEventListener("selectend",I),s.removeEventListener("squeeze",I),s.removeEventListener("squeezestart",I),s.removeEventListener("squeezeend",I),s.removeEventListener("end",V),s.removeEventListener("inputsourceschange",T);for(let Z=0;Z<x.length;Z++){let ne=_[Z];ne!==null&&(_[Z]=null,x[Z].disconnect(ne))}b=null,L=null,e.setRenderTarget(p),d=null,f=null,u=null,s=null,m=null,pe.stop(),i.isPresenting=!1,e.setPixelRatio(D),e.setSize(M.width,M.height,!1),i.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(Z){r=Z,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(Z){a=Z,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return c||o},this.setReferenceSpace=function(Z){c=Z},this.getBaseLayer=function(){return f!==null?f:d},this.getBinding=function(){return u},this.getFrame=function(){return g},this.getSession=function(){return s},this.setSession=async function(Z){if(s=Z,s!==null){if(p=e.getRenderTarget(),s.addEventListener("select",I),s.addEventListener("selectstart",I),s.addEventListener("selectend",I),s.addEventListener("squeeze",I),s.addEventListener("squeezestart",I),s.addEventListener("squeezeend",I),s.addEventListener("end",V),s.addEventListener("inputsourceschange",T),y.xrCompatible!==!0&&await t.makeXRCompatible(),D=e.getPixelRatio(),e.getSize(M),s.renderState.layers===void 0||e.capabilities.isWebGL2===!1){let ne={antialias:s.renderState.layers===void 0?y.antialias:!0,alpha:!0,depth:y.depth,stencil:y.stencil,framebufferScaleFactor:r};d=new XRWebGLLayer(s,t,ne),s.updateRenderState({baseLayer:d}),e.setPixelRatio(1),e.setSize(d.framebufferWidth,d.framebufferHeight,!1),m=new un(d.framebufferWidth,d.framebufferHeight,{format:gi,type:ps,colorSpace:e.outputColorSpace,stencilBuffer:y.stencil})}else{let ne=null,Me=null,Re=null;y.depth&&(Re=y.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,ne=y.stencil?Hr:qs,Me=y.stencil?Xs:cs);let Ae={colorFormat:t.RGBA8,depthFormat:Re,scaleFactor:r};u=new XRWebGLBinding(s,t),f=u.createProjectionLayer(Ae),s.updateRenderState({layers:[f]}),e.setPixelRatio(1),e.setSize(f.textureWidth,f.textureHeight,!1),m=new un(f.textureWidth,f.textureHeight,{format:gi,type:ps,depthTexture:new Cl(f.textureWidth,f.textureHeight,Me,void 0,void 0,void 0,void 0,void 0,void 0,ne),stencilBuffer:y.stencil,colorSpace:e.outputColorSpace,samples:y.antialias?4:0});let Be=e.properties.get(m);Be.__ignoreDepthValues=f.ignoreDepthValues}m.isXRRenderTarget=!0,this.setFoveation(l),c=null,o=await s.requestReferenceSpace(a),pe.setContext(s),pe.start(),i.isPresenting=!0,i.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(s!==null)return s.environmentBlendMode};function T(Z){for(let ne=0;ne<Z.removed.length;ne++){let Me=Z.removed[ne],Re=_.indexOf(Me);Re>=0&&(_[Re]=null,x[Re].disconnect(Me))}for(let ne=0;ne<Z.added.length;ne++){let Me=Z.added[ne],Re=_.indexOf(Me);if(Re===-1){for(let Be=0;Be<x.length;Be++)if(Be>=_.length){_.push(Me),Re=Be;break}else if(_[Be]===null){_[Be]=Me,Re=Be;break}if(Re===-1)break}let Ae=x[Re];Ae&&Ae.connect(Me)}}let N=new v,H=new v;function q(Z,ne,Me){N.setFromMatrixPosition(ne.matrixWorld),H.setFromMatrixPosition(Me.matrixWorld);let Re=N.distanceTo(H),Ae=ne.projectionMatrix.elements,Be=Me.projectionMatrix.elements,Xe=Ae[14]/(Ae[10]-1),Le=Ae[14]/(Ae[10]+1),qe=(Ae[9]+1)/Ae[5],O=(Ae[9]-1)/Ae[5],ye=(Ae[8]-1)/Ae[0],ee=(Be[8]+1)/Be[0],de=Xe*ye,te=Xe*ee,Ue=Re/(-ye+ee),we=Ue*-ye;ne.matrixWorld.decompose(Z.position,Z.quaternion,Z.scale),Z.translateX(we),Z.translateZ(Ue),Z.matrixWorld.compose(Z.position,Z.quaternion,Z.scale),Z.matrixWorldInverse.copy(Z.matrixWorld).invert();let R=Xe+Ue,S=Le+Ue,W=de-we,ue=te+(Re-we),le=qe*Le/S*R,re=O*Le/S*R;Z.projectionMatrix.makePerspective(W,ue,le,re,R,S),Z.projectionMatrixInverse.copy(Z.projectionMatrix).invert()}function Q(Z,ne){ne===null?Z.matrixWorld.copy(Z.matrix):Z.matrixWorld.multiplyMatrices(ne.matrixWorld,Z.matrix),Z.matrixWorldInverse.copy(Z.matrixWorld).invert()}this.updateCamera=function(Z){if(s===null)return;E.near=A.near=P.near=Z.near,E.far=A.far=P.far=Z.far,(b!==E.near||L!==E.far)&&(s.updateRenderState({depthNear:E.near,depthFar:E.far}),b=E.near,L=E.far);let ne=Z.parent,Me=E.cameras;Q(E,ne);for(let Re=0;Re<Me.length;Re++)Q(Me[Re],ne);Me.length===2?q(E,P,A):E.projectionMatrix.copy(P.projectionMatrix),$(Z,E,ne)};function $(Z,ne,Me){Me===null?Z.matrix.copy(ne.matrixWorld):(Z.matrix.copy(Me.matrixWorld),Z.matrix.invert(),Z.matrix.multiply(ne.matrixWorld)),Z.matrix.decompose(Z.position,Z.quaternion,Z.scale),Z.updateMatrixWorld(!0),Z.projectionMatrix.copy(ne.projectionMatrix),Z.projectionMatrixInverse.copy(ne.projectionMatrixInverse),Z.isPerspectiveCamera&&(Z.fov=Vo*2*Math.atan(1/Z.projectionMatrix.elements[5]),Z.zoom=1)}this.getCamera=function(){return E},this.getFoveation=function(){if(!(f===null&&d===null))return l},this.setFoveation=function(Z){l=Z,f!==null&&(f.fixedFoveation=Z),d!==null&&d.fixedFoveation!==void 0&&(d.fixedFoveation=Z)};let se=null;function ae(Z,ne){if(h=ne.getViewerPose(c||o),g=ne,h!==null){let Me=h.views;d!==null&&(e.setRenderTargetFramebuffer(m,d.framebuffer),e.setRenderTarget(m));let Re=!1;Me.length!==E.cameras.length&&(E.cameras.length=0,Re=!0);for(let Ae=0;Ae<Me.length;Ae++){let Be=Me[Ae],Xe=null;if(d!==null)Xe=d.getViewport(Be);else{let qe=u.getViewSubImage(f,Be);Xe=qe.viewport,Ae===0&&(e.setRenderTargetTextures(m,qe.colorTexture,f.ignoreDepthValues?void 0:qe.depthStencilTexture),e.setRenderTarget(m))}let Le=F[Ae];Le===void 0&&(Le=new yn,Le.layers.enable(Ae),Le.viewport=new Bt,F[Ae]=Le),Le.matrix.fromArray(Be.transform.matrix),Le.matrix.decompose(Le.position,Le.quaternion,Le.scale),Le.projectionMatrix.fromArray(Be.projectionMatrix),Le.projectionMatrixInverse.copy(Le.projectionMatrix).invert(),Le.viewport.set(Xe.x,Xe.y,Xe.width,Xe.height),Ae===0&&(E.matrix.copy(Le.matrix),E.matrix.decompose(E.position,E.quaternion,E.scale)),Re===!0&&E.cameras.push(Le)}}for(let Me=0;Me<x.length;Me++){let Re=_[Me],Ae=x[Me];Re!==null&&Ae!==void 0&&Ae.update(Re,ne,c||o)}se&&se(Z,ne),ne.detectedPlanes&&i.dispatchEvent({type:"planesdetected",data:ne}),g=null}let pe=new xp;pe.setAnimationLoop(ae),this.setAnimationLoop=function(Z){se=Z},this.dispose=function(){}}};function sx(n,e){function t(p,m){p.matrixAutoUpdate===!0&&p.updateMatrix(),m.value.copy(p.matrix)}function i(p,m){m.color.getRGB(p.fogColor.value,vp(n)),m.isFog?(p.fogNear.value=m.near,p.fogFar.value=m.far):m.isFogExp2&&(p.fogDensity.value=m.density)}function s(p,m,x,_,M){m.isMeshBasicMaterial||m.isMeshLambertMaterial?r(p,m):m.isMeshToonMaterial?(r(p,m),u(p,m)):m.isMeshPhongMaterial?(r(p,m),h(p,m)):m.isMeshStandardMaterial?(r(p,m),f(p,m),m.isMeshPhysicalMaterial&&d(p,m,M)):m.isMeshMatcapMaterial?(r(p,m),g(p,m)):m.isMeshDepthMaterial?r(p,m):m.isMeshDistanceMaterial?(r(p,m),y(p,m)):m.isMeshNormalMaterial?r(p,m):m.isLineBasicMaterial?(o(p,m),m.isLineDashedMaterial&&a(p,m)):m.isPointsMaterial?l(p,m,x,_):m.isSpriteMaterial?c(p,m):m.isShadowMaterial?(p.color.value.copy(m.color),p.opacity.value=m.opacity):m.isShaderMaterial&&(m.uniformsNeedUpdate=!1)}function r(p,m){p.opacity.value=m.opacity,m.color&&p.diffuse.value.copy(m.color),m.emissive&&p.emissive.value.copy(m.emissive).multiplyScalar(m.emissiveIntensity),m.map&&(p.map.value=m.map,t(m.map,p.mapTransform)),m.alphaMap&&(p.alphaMap.value=m.alphaMap,t(m.alphaMap,p.alphaMapTransform)),m.bumpMap&&(p.bumpMap.value=m.bumpMap,t(m.bumpMap,p.bumpMapTransform),p.bumpScale.value=m.bumpScale,m.side===en&&(p.bumpScale.value*=-1)),m.normalMap&&(p.normalMap.value=m.normalMap,t(m.normalMap,p.normalMapTransform),p.normalScale.value.copy(m.normalScale),m.side===en&&p.normalScale.value.negate()),m.displacementMap&&(p.displacementMap.value=m.displacementMap,t(m.displacementMap,p.displacementMapTransform),p.displacementScale.value=m.displacementScale,p.displacementBias.value=m.displacementBias),m.emissiveMap&&(p.emissiveMap.value=m.emissiveMap,t(m.emissiveMap,p.emissiveMapTransform)),m.specularMap&&(p.specularMap.value=m.specularMap,t(m.specularMap,p.specularMapTransform)),m.alphaTest>0&&(p.alphaTest.value=m.alphaTest);let x=e.get(m).envMap;if(x&&(p.envMap.value=x,p.flipEnvMap.value=x.isCubeTexture&&x.isRenderTargetTexture===!1?-1:1,p.reflectivity.value=m.reflectivity,p.ior.value=m.ior,p.refractionRatio.value=m.refractionRatio),m.lightMap){p.lightMap.value=m.lightMap;let _=n._useLegacyLights===!0?Math.PI:1;p.lightMapIntensity.value=m.lightMapIntensity*_,t(m.lightMap,p.lightMapTransform)}m.aoMap&&(p.aoMap.value=m.aoMap,p.aoMapIntensity.value=m.aoMapIntensity,t(m.aoMap,p.aoMapTransform))}function o(p,m){p.diffuse.value.copy(m.color),p.opacity.value=m.opacity,m.map&&(p.map.value=m.map,t(m.map,p.mapTransform))}function a(p,m){p.dashSize.value=m.dashSize,p.totalSize.value=m.dashSize+m.gapSize,p.scale.value=m.scale}function l(p,m,x,_){p.diffuse.value.copy(m.color),p.opacity.value=m.opacity,p.size.value=m.size*x,p.scale.value=_*.5,m.map&&(p.map.value=m.map,t(m.map,p.uvTransform)),m.alphaMap&&(p.alphaMap.value=m.alphaMap,t(m.alphaMap,p.alphaMapTransform)),m.alphaTest>0&&(p.alphaTest.value=m.alphaTest)}function c(p,m){p.diffuse.value.copy(m.color),p.opacity.value=m.opacity,p.rotation.value=m.rotation,m.map&&(p.map.value=m.map,t(m.map,p.mapTransform)),m.alphaMap&&(p.alphaMap.value=m.alphaMap,t(m.alphaMap,p.alphaMapTransform)),m.alphaTest>0&&(p.alphaTest.value=m.alphaTest)}function h(p,m){p.specular.value.copy(m.specular),p.shininess.value=Math.max(m.shininess,1e-4)}function u(p,m){m.gradientMap&&(p.gradientMap.value=m.gradientMap)}function f(p,m){p.metalness.value=m.metalness,m.metalnessMap&&(p.metalnessMap.value=m.metalnessMap,t(m.metalnessMap,p.metalnessMapTransform)),p.roughness.value=m.roughness,m.roughnessMap&&(p.roughnessMap.value=m.roughnessMap,t(m.roughnessMap,p.roughnessMapTransform)),e.get(m).envMap&&(p.envMapIntensity.value=m.envMapIntensity)}function d(p,m,x){p.ior.value=m.ior,m.sheen>0&&(p.sheenColor.value.copy(m.sheenColor).multiplyScalar(m.sheen),p.sheenRoughness.value=m.sheenRoughness,m.sheenColorMap&&(p.sheenColorMap.value=m.sheenColorMap,t(m.sheenColorMap,p.sheenColorMapTransform)),m.sheenRoughnessMap&&(p.sheenRoughnessMap.value=m.sheenRoughnessMap,t(m.sheenRoughnessMap,p.sheenRoughnessMapTransform))),m.clearcoat>0&&(p.clearcoat.value=m.clearcoat,p.clearcoatRoughness.value=m.clearcoatRoughness,m.clearcoatMap&&(p.clearcoatMap.value=m.clearcoatMap,t(m.clearcoatMap,p.clearcoatMapTransform)),m.clearcoatRoughnessMap&&(p.clearcoatRoughnessMap.value=m.clearcoatRoughnessMap,t(m.clearcoatRoughnessMap,p.clearcoatRoughnessMapTransform)),m.clearcoatNormalMap&&(p.clearcoatNormalMap.value=m.clearcoatNormalMap,t(m.clearcoatNormalMap,p.clearcoatNormalMapTransform),p.clearcoatNormalScale.value.copy(m.clearcoatNormalScale),m.side===en&&p.clearcoatNormalScale.value.negate())),m.iridescence>0&&(p.iridescence.value=m.iridescence,p.iridescenceIOR.value=m.iridescenceIOR,p.iridescenceThicknessMinimum.value=m.iridescenceThicknessRange[0],p.iridescenceThicknessMaximum.value=m.iridescenceThicknessRange[1],m.iridescenceMap&&(p.iridescenceMap.value=m.iridescenceMap,t(m.iridescenceMap,p.iridescenceMapTransform)),m.iridescenceThicknessMap&&(p.iridescenceThicknessMap.value=m.iridescenceThicknessMap,t(m.iridescenceThicknessMap,p.iridescenceThicknessMapTransform))),m.transmission>0&&(p.transmission.value=m.transmission,p.transmissionSamplerMap.value=x.texture,p.transmissionSamplerSize.value.set(x.width,x.height),m.transmissionMap&&(p.transmissionMap.value=m.transmissionMap,t(m.transmissionMap,p.transmissionMapTransform)),p.thickness.value=m.thickness,m.thicknessMap&&(p.thicknessMap.value=m.thicknessMap,t(m.thicknessMap,p.thicknessMapTransform)),p.attenuationDistance.value=m.attenuationDistance,p.attenuationColor.value.copy(m.attenuationColor)),m.anisotropy>0&&(p.anisotropyVector.value.set(m.anisotropy*Math.cos(m.anisotropyRotation),m.anisotropy*Math.sin(m.anisotropyRotation)),m.anisotropyMap&&(p.anisotropyMap.value=m.anisotropyMap,t(m.anisotropyMap,p.anisotropyMapTransform))),p.specularIntensity.value=m.specularIntensity,p.specularColor.value.copy(m.specularColor),m.specularColorMap&&(p.specularColorMap.value=m.specularColorMap,t(m.specularColorMap,p.specularColorMapTransform)),m.specularIntensityMap&&(p.specularIntensityMap.value=m.specularIntensityMap,t(m.specularIntensityMap,p.specularIntensityMapTransform))}function g(p,m){m.matcap&&(p.matcap.value=m.matcap)}function y(p,m){let x=e.get(m).light;p.referencePosition.value.setFromMatrixPosition(x.matrixWorld),p.nearDistance.value=x.shadow.camera.near,p.farDistance.value=x.shadow.camera.far}return{refreshFogUniforms:i,refreshMaterialUniforms:s}}function rx(n,e,t,i){let s={},r={},o=[],a=t.isWebGL2?n.getParameter(n.MAX_UNIFORM_BUFFER_BINDINGS):0;function l(x,_){let M=_.program;i.uniformBlockBinding(x,M)}function c(x,_){let M=s[x.id];M===void 0&&(g(x),M=h(x),s[x.id]=M,x.addEventListener("dispose",p));let D=_.program;i.updateUBOMapping(x,D);let P=e.render.frame;r[x.id]!==P&&(f(x),r[x.id]=P)}function h(x){let _=u();x.__bindingPointIndex=_;let M=n.createBuffer(),D=x.__size,P=x.usage;return n.bindBuffer(n.UNIFORM_BUFFER,M),n.bufferData(n.UNIFORM_BUFFER,D,P),n.bindBuffer(n.UNIFORM_BUFFER,null),n.bindBufferBase(n.UNIFORM_BUFFER,_,M),M}function u(){for(let x=0;x<a;x++)if(o.indexOf(x)===-1)return o.push(x),x;return console.error("THREE.WebGLRenderer: Maximum number of simultaneously usable uniforms groups reached."),0}function f(x){let _=s[x.id],M=x.uniforms,D=x.__cache;n.bindBuffer(n.UNIFORM_BUFFER,_);for(let P=0,A=M.length;P<A;P++){let F=Array.isArray(M[P])?M[P]:[M[P]];for(let E=0,b=F.length;E<b;E++){let L=F[E];if(d(L,P,E,D)===!0){let I=L.__offset,V=Array.isArray(L.value)?L.value:[L.value],T=0;for(let N=0;N<V.length;N++){let H=V[N],q=y(H);typeof H=="number"||typeof H=="boolean"?(L.__data[0]=H,n.bufferSubData(n.UNIFORM_BUFFER,I+T,L.__data)):H.isMatrix3?(L.__data[0]=H.elements[0],L.__data[1]=H.elements[1],L.__data[2]=H.elements[2],L.__data[3]=0,L.__data[4]=H.elements[3],L.__data[5]=H.elements[4],L.__data[6]=H.elements[5],L.__data[7]=0,L.__data[8]=H.elements[6],L.__data[9]=H.elements[7],L.__data[10]=H.elements[8],L.__data[11]=0):(H.toArray(L.__data,T),T+=q.storage/Float32Array.BYTES_PER_ELEMENT)}n.bufferSubData(n.UNIFORM_BUFFER,I,L.__data)}}}n.bindBuffer(n.UNIFORM_BUFFER,null)}function d(x,_,M,D){let P=x.value,A=_+"_"+M;if(D[A]===void 0)return typeof P=="number"||typeof P=="boolean"?D[A]=P:D[A]=P.clone(),!0;{let F=D[A];if(typeof P=="number"||typeof P=="boolean"){if(F!==P)return D[A]=P,!0}else if(F.equals(P)===!1)return F.copy(P),!0}return!1}function g(x){let _=x.uniforms,M=0,D=16;for(let A=0,F=_.length;A<F;A++){let E=Array.isArray(_[A])?_[A]:[_[A]];for(let b=0,L=E.length;b<L;b++){let I=E[b],V=Array.isArray(I.value)?I.value:[I.value];for(let T=0,N=V.length;T<N;T++){let H=V[T],q=y(H),Q=M%D;Q!==0&&D-Q<q.boundary&&(M+=D-Q),I.__data=new Float32Array(q.storage/Float32Array.BYTES_PER_ELEMENT),I.__offset=M,M+=q.storage}}}let P=M%D;return P>0&&(M+=D-P),x.__size=M,x.__cache={},this}function y(x){let _={boundary:0,storage:0};return typeof x=="number"||typeof x=="boolean"?(_.boundary=4,_.storage=4):x.isVector2?(_.boundary=8,_.storage=8):x.isVector3||x.isColor?(_.boundary=16,_.storage=12):x.isVector4?(_.boundary=16,_.storage=16):x.isMatrix3?(_.boundary=48,_.storage=48):x.isMatrix4?(_.boundary=64,_.storage=64):x.isTexture?console.warn("THREE.WebGLRenderer: Texture samplers can not be part of an uniforms group."):console.warn("THREE.WebGLRenderer: Unsupported uniform value type.",x),_}function p(x){let _=x.target;_.removeEventListener("dispose",p);let M=o.indexOf(_.__bindingPointIndex);o.splice(M,1),n.deleteBuffer(s[_.id]),delete s[_.id],delete r[_.id]}function m(){for(let x in s)n.deleteBuffer(s[x]);o=[],s={},r={}}return{bind:l,update:c,dispose:m}}var Xo=class{constructor(e={}){let{canvas:t=mg(),context:i=null,depth:s=!0,stencil:r=!0,alpha:o=!1,antialias:a=!1,premultipliedAlpha:l=!0,preserveDrawingBuffer:c=!1,powerPreference:h="default",failIfMajorPerformanceCaveat:u=!1}=e;this.isWebGLRenderer=!0;let f;i!==null?f=i.getContextAttributes().alpha:f=o;let d=new Uint32Array(4),g=new Int32Array(4),y=null,p=null,m=[],x=[];this.domElement=t,this.debug={checkShaderErrors:!0,onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this._outputColorSpace=Yt,this._useLegacyLights=!1,this.toneMapping=ds,this.toneMappingExposure=1;let _=this,M=!1,D=0,P=0,A=null,F=-1,E=null,b=new Bt,L=new Bt,I=null,V=new ge(0),T=0,N=t.width,H=t.height,q=1,Q=null,$=null,se=new Bt(0,0,N,H),ae=new Bt(0,0,N,H),pe=!1,Z=new Wo,ne=!1,Me=!1,Re=null,Ae=new yt,Be=new j,Xe=new v,Le={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0};function qe(){return A===null?q:1}let O=i;function ye(C,G){for(let J=0;J<C.length;J++){let K=C[J],Y=t.getContext(K,G);if(Y!==null)return Y}return null}try{let C={alpha:!0,depth:s,stencil:r,antialias:a,premultipliedAlpha:l,preserveDrawingBuffer:c,powerPreference:h,failIfMajorPerformanceCaveat:u};if("setAttribute"in t&&t.setAttribute("data-engine",`three.js r${yu}`),t.addEventListener("webglcontextlost",xe,!1),t.addEventListener("webglcontextrestored",B,!1),t.addEventListener("webglcontextcreationerror",_e,!1),O===null){let G=["webgl2","webgl","experimental-webgl"];if(_.isWebGL1Renderer===!0&&G.shift(),O=ye(G,C),O===null)throw ye(G)?new Error("Error creating WebGL context with your selected attributes."):new Error("Error creating WebGL context.")}typeof WebGLRenderingContext<"u"&&O instanceof WebGLRenderingContext&&console.warn("THREE.WebGLRenderer: WebGL 1 support was deprecated in r153 and will be removed in r163."),O.getShaderPrecisionFormat===void 0&&(O.getShaderPrecisionFormat=function(){return{rangeMin:1,rangeMax:1,precision:1}})}catch(C){throw console.error("THREE.WebGLRenderer: "+C.message),C}let ee,de,te,Ue,we,R,S,W,ue,le,re,Ie,Se,Ce,Fe,Je,ce,lt,z,he,be,me,Ne,ct;function dt(){ee=new S1(O),de=new _1(O,ee,e),ee.init(de),me=new nx(O,ee,de),te=new ex(O,ee,de),Ue=new A1(O),we=new Vv,R=new tx(O,ee,te,we,de,me,Ue),S=new x1(_),W=new E1(_),ue=new Ng(O,de),Ne=new g1(O,ee,ue,de),le=new T1(O,ue,Ue,Ne),re=new I1(O,le,ue,Ue),z=new P1(O,de,R),Je=new v1(we),Ie=new Hv(_,S,W,ee,de,Ne,Je),Se=new sx(_,we),Ce=new Wv,Fe=new Kv(ee,de),lt=new m1(_,S,W,te,re,f,l),ce=new Qv(_,re,de),ct=new rx(O,Ue,de,te),he=new y1(O,ee,Ue,de),be=new w1(O,ee,Ue,de),Ue.programs=Ie.programs,_.capabilities=de,_.extensions=ee,_.properties=we,_.renderLists=Ce,_.shadowMap=ce,_.state=te,_.info=Ue}dt();let rt=new Zh(_,O);this.xr=rt,this.getContext=function(){return O},this.getContextAttributes=function(){return O.getContextAttributes()},this.forceContextLoss=function(){let C=ee.get("WEBGL_lose_context");C&&C.loseContext()},this.forceContextRestore=function(){let C=ee.get("WEBGL_lose_context");C&&C.restoreContext()},this.getPixelRatio=function(){return q},this.setPixelRatio=function(C){C!==void 0&&(q=C,this.setSize(N,H,!1))},this.getSize=function(C){return C.set(N,H)},this.setSize=function(C,G,J=!0){if(rt.isPresenting){console.warn("THREE.WebGLRenderer: Can't change size while VR device is presenting.");return}N=C,H=G,t.width=Math.floor(C*q),t.height=Math.floor(G*q),J===!0&&(t.style.width=C+"px",t.style.height=G+"px"),this.setViewport(0,0,C,G)},this.getDrawingBufferSize=function(C){return C.set(N*q,H*q).floor()},this.setDrawingBufferSize=function(C,G,J){N=C,H=G,q=J,t.width=Math.floor(C*J),t.height=Math.floor(G*J),this.setViewport(0,0,C,G)},this.getCurrentViewport=function(C){return C.copy(b)},this.getViewport=function(C){return C.copy(se)},this.setViewport=function(C,G,J,K){C.isVector4?se.set(C.x,C.y,C.z,C.w):se.set(C,G,J,K),te.viewport(b.copy(se).multiplyScalar(q).floor())},this.getScissor=function(C){return C.copy(ae)},this.setScissor=function(C,G,J,K){C.isVector4?ae.set(C.x,C.y,C.z,C.w):ae.set(C,G,J,K),te.scissor(L.copy(ae).multiplyScalar(q).floor())},this.getScissorTest=function(){return pe},this.setScissorTest=function(C){te.setScissorTest(pe=C)},this.setOpaqueSort=function(C){Q=C},this.setTransparentSort=function(C){$=C},this.getClearColor=function(C){return C.copy(lt.getClearColor())},this.setClearColor=function(){lt.setClearColor.apply(lt,arguments)},this.getClearAlpha=function(){return lt.getClearAlpha()},this.setClearAlpha=function(){lt.setClearAlpha.apply(lt,arguments)},this.clear=function(C=!0,G=!0,J=!0){let K=0;if(C){let Y=!1;if(A!==null){let Pe=A.texture.format;Y=Pe===fp||Pe===up||Pe===hp}if(Y){let Pe=A.texture.type,Oe=Pe===ps||Pe===cs||Pe===Eu||Pe===Xs||Pe===lp||Pe===cp,Ge=lt.getClearColor(),Ye=lt.getClearAlpha(),ot=Ge.r,$e=Ge.g,tt=Ge.b;Oe?(d[0]=ot,d[1]=$e,d[2]=tt,d[3]=Ye,O.clearBufferuiv(O.COLOR,0,d)):(g[0]=ot,g[1]=$e,g[2]=tt,g[3]=Ye,O.clearBufferiv(O.COLOR,0,g))}else K|=O.COLOR_BUFFER_BIT}G&&(K|=O.DEPTH_BUFFER_BIT),J&&(K|=O.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),O.clear(K)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.dispose=function(){t.removeEventListener("webglcontextlost",xe,!1),t.removeEventListener("webglcontextrestored",B,!1),t.removeEventListener("webglcontextcreationerror",_e,!1),Ce.dispose(),Fe.dispose(),we.dispose(),S.dispose(),W.dispose(),re.dispose(),Ne.dispose(),ct.dispose(),Ie.dispose(),rt.dispose(),rt.removeEventListener("sessionstart",Sn),rt.removeEventListener("sessionend",Dt),Re&&(Re.dispose(),Re=null),Tn.stop()};function xe(C){C.preventDefault(),console.log("THREE.WebGLRenderer: Context Lost."),M=!0}function B(){console.log("THREE.WebGLRenderer: Context Restored."),M=!1;let C=Ue.autoReset,G=ce.enabled,J=ce.autoUpdate,K=ce.needsUpdate,Y=ce.type;dt(),Ue.autoReset=C,ce.enabled=G,ce.autoUpdate=J,ce.needsUpdate=K,ce.type=Y}function _e(C){console.error("THREE.WebGLRenderer: A WebGL context could not be created. Reason: ",C.statusMessage)}function ve(C){let G=C.target;G.removeEventListener("dispose",ve),ke(G)}function ke(C){ze(C),we.remove(C)}function ze(C){let G=we.get(C).programs;G!==void 0&&(G.forEach(function(J){Ie.releaseProgram(J)}),C.isShaderMaterial&&Ie.releaseShaderCache(C))}this.renderBufferDirect=function(C,G,J,K,Y,Pe){G===null&&(G=Le);let Oe=Y.isMesh&&Y.matrixWorld.determinant()<0,Ge=sm(C,G,J,K,Y);te.setMaterial(K,Oe);let Ye=J.index,ot=1;if(K.wireframe===!0){if(Ye=le.getWireframeAttribute(J),Ye===void 0)return;ot=2}let $e=J.drawRange,tt=J.attributes.position,Jt=$e.start*ot,On=($e.start+$e.count)*ot;Pe!==null&&(Jt=Math.max(Jt,Pe.start*ot),On=Math.min(On,(Pe.start+Pe.count)*ot)),Ye!==null?(Jt=Math.max(Jt,0),On=Math.min(On,Ye.count)):tt!=null&&(Jt=Math.max(Jt,0),On=Math.min(On,tt.count));let ln=On-Jt;if(ln<0||ln===1/0)return;Ne.setup(Y,K,Ge,J,Ye);let Bi,Vt=he;if(Ye!==null&&(Bi=ue.get(Ye),Vt=be,Vt.setIndex(Bi)),Y.isMesh)K.wireframe===!0?(te.setLineWidth(K.wireframeLinewidth*qe()),Vt.setMode(O.LINES)):Vt.setMode(O.TRIANGLES);else if(Y.isLine){let ht=K.linewidth;ht===void 0&&(ht=1),te.setLineWidth(ht*qe()),Y.isLineSegments?Vt.setMode(O.LINES):Y.isLineLoop?Vt.setMode(O.LINE_LOOP):Vt.setMode(O.LINE_STRIP)}else Y.isPoints?Vt.setMode(O.POINTS):Y.isSprite&&Vt.setMode(O.TRIANGLES);if(Y.isBatchedMesh)Vt.renderMultiDraw(Y._multiDrawStarts,Y._multiDrawCounts,Y._multiDrawCount);else if(Y.isInstancedMesh)Vt.renderInstances(Jt,ln,Y.count);else if(J.isInstancedBufferGeometry){let ht=J._maxInstanceCount!==void 0?J._maxInstanceCount:1/0,Hc=Math.min(J.instanceCount,ht);Vt.renderInstances(Jt,ln,Hc)}else Vt.render(Jt,ln)};function mt(C,G,J){C.transparent===!0&&C.side===gt&&C.forceSinglePass===!1?(C.side=en,C.needsUpdate=!0,Na(C,G,J),C.side=Ci,C.needsUpdate=!0,Na(C,G,J),C.side=gt):Na(C,G,J)}this.compile=function(C,G,J=null){J===null&&(J=C),p=Fe.get(J),p.init(),x.push(p),J.traverseVisible(function(Y){Y.isLight&&Y.layers.test(G.layers)&&(p.pushLight(Y),Y.castShadow&&p.pushShadow(Y))}),C!==J&&C.traverseVisible(function(Y){Y.isLight&&Y.layers.test(G.layers)&&(p.pushLight(Y),Y.castShadow&&p.pushShadow(Y))}),p.setupLights(_._useLegacyLights);let K=new Set;return C.traverse(function(Y){let Pe=Y.material;if(Pe)if(Array.isArray(Pe))for(let Oe=0;Oe<Pe.length;Oe++){let Ge=Pe[Oe];mt(Ge,J,Y),K.add(Ge)}else mt(Pe,J,Y),K.add(Pe)}),x.pop(),p=null,K},this.compileAsync=function(C,G,J=null){let K=this.compile(C,G,J);return new Promise(Y=>{function Pe(){if(K.forEach(function(Oe){we.get(Oe).currentProgram.isReady()&&K.delete(Oe)}),K.size===0){Y(C);return}setTimeout(Pe,10)}ee.get("KHR_parallel_shader_compile")!==null?Pe():setTimeout(Pe,10)})};let xt=null;function an(C){xt&&xt(C)}function Sn(){Tn.stop()}function Dt(){Tn.start()}let Tn=new xp;Tn.setAnimationLoop(an),typeof self<"u"&&Tn.setContext(self),this.setAnimationLoop=function(C){xt=C,rt.setAnimationLoop(C),C===null?Tn.stop():Tn.start()},rt.addEventListener("sessionstart",Sn),rt.addEventListener("sessionend",Dt),this.render=function(C,G){if(G!==void 0&&G.isCamera!==!0){console.error("THREE.WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(M===!0)return;C.matrixWorldAutoUpdate===!0&&C.updateMatrixWorld(),G.parent===null&&G.matrixWorldAutoUpdate===!0&&G.updateMatrixWorld(),rt.enabled===!0&&rt.isPresenting===!0&&(rt.cameraAutoUpdate===!0&&rt.updateCamera(G),G=rt.getCamera()),C.isScene===!0&&C.onBeforeRender(_,C,G,A),p=Fe.get(C,x.length),p.init(),x.push(p),Ae.multiplyMatrices(G.projectionMatrix,G.matrixWorldInverse),Z.setFromProjectionMatrix(Ae),Me=this.localClippingEnabled,ne=Je.init(this.clippingPlanes,Me),y=Ce.get(C,m.length),y.init(),m.push(y),Si(C,G,0,_.sortObjects),y.finish(),_.sortObjects===!0&&y.sort(Q,$),this.info.render.frame++,ne===!0&&Je.beginShadows();let J=p.state.shadowsArray;if(ce.render(J,C,G),ne===!0&&Je.endShadows(),this.info.autoReset===!0&&this.info.reset(),lt.render(y,C),p.setupLights(_._useLegacyLights),G.isArrayCamera){let K=G.cameras;for(let Y=0,Pe=K.length;Y<Pe;Y++){let Oe=K[Y];_f(y,C,Oe,Oe.viewport)}}else _f(y,C,G);A!==null&&(R.updateMultisampleRenderTarget(A),R.updateRenderTargetMipmap(A)),C.isScene===!0&&C.onAfterRender(_,C,G),Ne.resetDefaultState(),F=-1,E=null,x.pop(),x.length>0?p=x[x.length-1]:p=null,m.pop(),m.length>0?y=m[m.length-1]:y=null};function Si(C,G,J,K){if(C.visible===!1)return;if(C.layers.test(G.layers)){if(C.isGroup)J=C.renderOrder;else if(C.isLOD)C.autoUpdate===!0&&C.update(G);else if(C.isLight)p.pushLight(C),C.castShadow&&p.pushShadow(C);else if(C.isSprite){if(!C.frustumCulled||Z.intersectsSprite(C)){K&&Xe.setFromMatrixPosition(C.matrixWorld).applyMatrix4(Ae);let Oe=re.update(C),Ge=C.material;Ge.visible&&y.push(C,Oe,Ge,J,Xe.z,null)}}else if((C.isMesh||C.isLine||C.isPoints)&&(!C.frustumCulled||Z.intersectsObject(C))){let Oe=re.update(C),Ge=C.material;if(K&&(C.boundingSphere!==void 0?(C.boundingSphere===null&&C.computeBoundingSphere(),Xe.copy(C.boundingSphere.center)):(Oe.boundingSphere===null&&Oe.computeBoundingSphere(),Xe.copy(Oe.boundingSphere.center)),Xe.applyMatrix4(C.matrixWorld).applyMatrix4(Ae)),Array.isArray(Ge)){let Ye=Oe.groups;for(let ot=0,$e=Ye.length;ot<$e;ot++){let tt=Ye[ot],Jt=Ge[tt.materialIndex];Jt&&Jt.visible&&y.push(C,Oe,Jt,J,Xe.z,tt)}}else Ge.visible&&y.push(C,Oe,Ge,J,Xe.z,null)}}let Pe=C.children;for(let Oe=0,Ge=Pe.length;Oe<Ge;Oe++)Si(Pe[Oe],G,J,K)}function _f(C,G,J,K){let Y=C.opaque,Pe=C.transmissive,Oe=C.transparent;p.setupLightsView(J),ne===!0&&Je.setGlobalState(_.clippingPlanes,J),Pe.length>0&&im(Y,Pe,G,J),K&&te.viewport(b.copy(K)),Y.length>0&&Ua(Y,G,J),Pe.length>0&&Ua(Pe,G,J),Oe.length>0&&Ua(Oe,G,J),te.buffers.depth.setTest(!0),te.buffers.depth.setMask(!0),te.buffers.color.setMask(!0),te.setPolygonOffset(!1)}function im(C,G,J,K){if((J.isScene===!0?J.overrideMaterial:null)!==null)return;let Pe=de.isWebGL2;Re===null&&(Re=new un(1,1,{generateMipmaps:!0,type:ee.has("EXT_color_buffer_half_float")?Hn:ps,minFilter:Ho,samples:Pe?4:0})),_.getDrawingBufferSize(Be),Pe?Re.setSize(Be.x,Be.y):Re.setSize(vl(Be.x),vl(Be.y));let Oe=_.getRenderTarget();_.setRenderTarget(Re),_.getClearColor(V),T=_.getClearAlpha(),T<1&&_.setClearColor(16777215,.5),_.clear();let Ge=_.toneMapping;_.toneMapping=ds,Ua(C,J,K),R.updateMultisampleRenderTarget(Re),R.updateRenderTargetMipmap(Re);let Ye=!1;for(let ot=0,$e=G.length;ot<$e;ot++){let tt=G[ot],Jt=tt.object,On=tt.geometry,ln=tt.material,Bi=tt.group;if(ln.side===gt&&Jt.layers.test(K.layers)){let Vt=ln.side;ln.side=en,ln.needsUpdate=!0,vf(Jt,J,K,On,ln,Bi),ln.side=Vt,ln.needsUpdate=!0,Ye=!0}}Ye===!0&&(R.updateMultisampleRenderTarget(Re),R.updateRenderTargetMipmap(Re)),_.setRenderTarget(Oe),_.setClearColor(V,T),_.toneMapping=Ge}function Ua(C,G,J){let K=G.isScene===!0?G.overrideMaterial:null;for(let Y=0,Pe=C.length;Y<Pe;Y++){let Oe=C[Y],Ge=Oe.object,Ye=Oe.geometry,ot=K===null?Oe.material:K,$e=Oe.group;Ge.layers.test(J.layers)&&vf(Ge,G,J,Ye,ot,$e)}}function vf(C,G,J,K,Y,Pe){C.onBeforeRender(_,G,J,K,Y,Pe),C.modelViewMatrix.multiplyMatrices(J.matrixWorldInverse,C.matrixWorld),C.normalMatrix.getNormalMatrix(C.modelViewMatrix),Y.onBeforeRender(_,G,J,K,C,Pe),Y.transparent===!0&&Y.side===gt&&Y.forceSinglePass===!1?(Y.side=en,Y.needsUpdate=!0,_.renderBufferDirect(J,G,K,Y,C,Pe),Y.side=Ci,Y.needsUpdate=!0,_.renderBufferDirect(J,G,K,Y,C,Pe),Y.side=gt):_.renderBufferDirect(J,G,K,Y,C,Pe),C.onAfterRender(_,G,J,K,Y,Pe)}function Na(C,G,J){G.isScene!==!0&&(G=Le);let K=we.get(C),Y=p.state.lights,Pe=p.state.shadowsArray,Oe=Y.state.version,Ge=Ie.getParameters(C,Y.state,Pe,G,J),Ye=Ie.getProgramCacheKey(Ge),ot=K.programs;K.environment=C.isMeshStandardMaterial?G.environment:null,K.fog=G.fog,K.envMap=(C.isMeshStandardMaterial?W:S).get(C.envMap||K.environment),ot===void 0&&(C.addEventListener("dispose",ve),ot=new Map,K.programs=ot);let $e=ot.get(Ye);if($e!==void 0){if(K.currentProgram===$e&&K.lightsStateVersion===Oe)return bf(C,Ge),$e}else Ge.uniforms=Ie.getUniforms(C),C.onBuild(J,Ge,_),C.onBeforeCompile(Ge,_),$e=Ie.acquireProgram(Ge,Ye),ot.set(Ye,$e),K.uniforms=Ge.uniforms;let tt=K.uniforms;return(!C.isShaderMaterial&&!C.isRawShaderMaterial||C.clipping===!0)&&(tt.clippingPlanes=Je.uniform),bf(C,Ge),K.needsLights=om(C),K.lightsStateVersion=Oe,K.needsLights&&(tt.ambientLightColor.value=Y.state.ambient,tt.lightProbe.value=Y.state.probe,tt.directionalLights.value=Y.state.directional,tt.directionalLightShadows.value=Y.state.directionalShadow,tt.spotLights.value=Y.state.spot,tt.spotLightShadows.value=Y.state.spotShadow,tt.rectAreaLights.value=Y.state.rectArea,tt.ltc_1.value=Y.state.rectAreaLTC1,tt.ltc_2.value=Y.state.rectAreaLTC2,tt.pointLights.value=Y.state.point,tt.pointLightShadows.value=Y.state.pointShadow,tt.hemisphereLights.value=Y.state.hemi,tt.directionalShadowMap.value=Y.state.directionalShadowMap,tt.directionalShadowMatrix.value=Y.state.directionalShadowMatrix,tt.spotShadowMap.value=Y.state.spotShadowMap,tt.spotLightMatrix.value=Y.state.spotLightMatrix,tt.spotLightMap.value=Y.state.spotLightMap,tt.pointShadowMap.value=Y.state.pointShadowMap,tt.pointShadowMatrix.value=Y.state.pointShadowMatrix),K.currentProgram=$e,K.uniformsList=null,$e}function xf(C){if(C.uniformsList===null){let G=C.currentProgram.getUniforms();C.uniformsList=Fr.seqWithValue(G.seq,C.uniforms)}return C.uniformsList}function bf(C,G){let J=we.get(C);J.outputColorSpace=G.outputColorSpace,J.batching=G.batching,J.instancing=G.instancing,J.instancingColor=G.instancingColor,J.skinning=G.skinning,J.morphTargets=G.morphTargets,J.morphNormals=G.morphNormals,J.morphColors=G.morphColors,J.morphTargetsCount=G.morphTargetsCount,J.numClippingPlanes=G.numClippingPlanes,J.numIntersection=G.numClipIntersection,J.vertexAlphas=G.vertexAlphas,J.vertexTangents=G.vertexTangents,J.toneMapping=G.toneMapping}function sm(C,G,J,K,Y){G.isScene!==!0&&(G=Le),R.resetTextureUnits();let Pe=G.fog,Oe=K.isMeshStandardMaterial?G.environment:null,Ge=A===null?_.outputColorSpace:A.isXRRenderTarget===!0?A.texture.colorSpace:Zi,Ye=(K.isMeshStandardMaterial?W:S).get(K.envMap||Oe),ot=K.vertexColors===!0&&!!J.attributes.color&&J.attributes.color.itemSize===4,$e=!!J.attributes.tangent&&(!!K.normalMap||K.anisotropy>0),tt=!!J.morphAttributes.position,Jt=!!J.morphAttributes.normal,On=!!J.morphAttributes.color,ln=ds;K.toneMapped&&(A===null||A.isXRRenderTarget===!0)&&(ln=_.toneMapping);let Bi=J.morphAttributes.position||J.morphAttributes.normal||J.morphAttributes.color,Vt=Bi!==void 0?Bi.length:0,ht=we.get(K),Hc=p.state.lights;if(ne===!0&&(Me===!0||C!==E)){let jn=C===E&&K.id===F;Je.setState(K,C,jn)}let qt=!1;K.version===ht.__version?(ht.needsLights&&ht.lightsStateVersion!==Hc.state.version||ht.outputColorSpace!==Ge||Y.isBatchedMesh&&ht.batching===!1||!Y.isBatchedMesh&&ht.batching===!0||Y.isInstancedMesh&&ht.instancing===!1||!Y.isInstancedMesh&&ht.instancing===!0||Y.isSkinnedMesh&&ht.skinning===!1||!Y.isSkinnedMesh&&ht.skinning===!0||Y.isInstancedMesh&&ht.instancingColor===!0&&Y.instanceColor===null||Y.isInstancedMesh&&ht.instancingColor===!1&&Y.instanceColor!==null||ht.envMap!==Ye||K.fog===!0&&ht.fog!==Pe||ht.numClippingPlanes!==void 0&&(ht.numClippingPlanes!==Je.numPlanes||ht.numIntersection!==Je.numIntersection)||ht.vertexAlphas!==ot||ht.vertexTangents!==$e||ht.morphTargets!==tt||ht.morphNormals!==Jt||ht.morphColors!==On||ht.toneMapping!==ln||de.isWebGL2===!0&&ht.morphTargetsCount!==Vt)&&(qt=!0):(qt=!0,ht.__version=K.version);let Ns=ht.currentProgram;qt===!0&&(Ns=Na(K,G,Y));let Mf=!1,To=!1,Vc=!1,pn=Ns.getUniforms(),zs=ht.uniforms;if(te.useProgram(Ns.program)&&(Mf=!0,To=!0,Vc=!0),K.id!==F&&(F=K.id,To=!0),Mf||E!==C){pn.setValue(O,"projectionMatrix",C.projectionMatrix),pn.setValue(O,"viewMatrix",C.matrixWorldInverse);let jn=pn.map.cameraPosition;jn!==void 0&&jn.setValue(O,Xe.setFromMatrixPosition(C.matrixWorld)),de.logarithmicDepthBuffer&&pn.setValue(O,"logDepthBufFC",2/(Math.log(C.far+1)/Math.LN2)),(K.isMeshPhongMaterial||K.isMeshToonMaterial||K.isMeshLambertMaterial||K.isMeshBasicMaterial||K.isMeshStandardMaterial||K.isShaderMaterial)&&pn.setValue(O,"isOrthographic",C.isOrthographicCamera===!0),E!==C&&(E=C,To=!0,Vc=!0)}if(Y.isSkinnedMesh){pn.setOptional(O,Y,"bindMatrix"),pn.setOptional(O,Y,"bindMatrixInverse");let jn=Y.skeleton;jn&&(de.floatVertexTextures?(jn.boneTexture===null&&jn.computeBoneTexture(),pn.setValue(O,"boneTexture",jn.boneTexture,R)):console.warn("THREE.WebGLRenderer: SkinnedMesh can only be used with WebGL 2. With WebGL 1 OES_texture_float and vertex textures support is required."))}Y.isBatchedMesh&&(pn.setOptional(O,Y,"batchingTexture"),pn.setValue(O,"batchingTexture",Y._matricesTexture,R));let Gc=J.morphAttributes;if((Gc.position!==void 0||Gc.normal!==void 0||Gc.color!==void 0&&de.isWebGL2===!0)&&z.update(Y,J,Ns),(To||ht.receiveShadow!==Y.receiveShadow)&&(ht.receiveShadow=Y.receiveShadow,pn.setValue(O,"receiveShadow",Y.receiveShadow)),K.isMeshGouraudMaterial&&K.envMap!==null&&(zs.envMap.value=Ye,zs.flipEnvMap.value=Ye.isCubeTexture&&Ye.isRenderTargetTexture===!1?-1:1),To&&(pn.setValue(O,"toneMappingExposure",_.toneMappingExposure),ht.needsLights&&rm(zs,Vc),Pe&&K.fog===!0&&Se.refreshFogUniforms(zs,Pe),Se.refreshMaterialUniforms(zs,K,q,H,Re),Fr.upload(O,xf(ht),zs,R)),K.isShaderMaterial&&K.uniformsNeedUpdate===!0&&(Fr.upload(O,xf(ht),zs,R),K.uniformsNeedUpdate=!1),K.isSpriteMaterial&&pn.setValue(O,"center",Y.center),pn.setValue(O,"modelViewMatrix",Y.modelViewMatrix),pn.setValue(O,"normalMatrix",Y.normalMatrix),pn.setValue(O,"modelMatrix",Y.matrixWorld),K.isShaderMaterial||K.isRawShaderMaterial){let jn=K.uniformsGroups;for(let Wc=0,am=jn.length;Wc<am;Wc++)if(de.isWebGL2){let Ef=jn[Wc];ct.update(Ef,Ns),ct.bind(Ef,Ns)}else console.warn("THREE.WebGLRenderer: Uniform Buffer Objects can only be used with WebGL 2.")}return Ns}function rm(C,G){C.ambientLightColor.needsUpdate=G,C.lightProbe.needsUpdate=G,C.directionalLights.needsUpdate=G,C.directionalLightShadows.needsUpdate=G,C.pointLights.needsUpdate=G,C.pointLightShadows.needsUpdate=G,C.spotLights.needsUpdate=G,C.spotLightShadows.needsUpdate=G,C.rectAreaLights.needsUpdate=G,C.hemisphereLights.needsUpdate=G}function om(C){return C.isMeshLambertMaterial||C.isMeshToonMaterial||C.isMeshPhongMaterial||C.isMeshStandardMaterial||C.isShadowMaterial||C.isShaderMaterial&&C.lights===!0}this.getActiveCubeFace=function(){return D},this.getActiveMipmapLevel=function(){return P},this.getRenderTarget=function(){return A},this.setRenderTargetTextures=function(C,G,J){we.get(C.texture).__webglTexture=G,we.get(C.depthTexture).__webglTexture=J;let K=we.get(C);K.__hasExternalTextures=!0,K.__hasExternalTextures&&(K.__autoAllocateDepthBuffer=J===void 0,K.__autoAllocateDepthBuffer||ee.has("WEBGL_multisampled_render_to_texture")===!0&&(console.warn("THREE.WebGLRenderer: Render-to-texture extension was disabled because an external texture was provided"),K.__useRenderToTexture=!1))},this.setRenderTargetFramebuffer=function(C,G){let J=we.get(C);J.__webglFramebuffer=G,J.__useDefaultFramebuffer=G===void 0},this.setRenderTarget=function(C,G=0,J=0){A=C,D=G,P=J;let K=!0,Y=null,Pe=!1,Oe=!1;if(C){let Ye=we.get(C);Ye.__useDefaultFramebuffer!==void 0?(te.bindFramebuffer(O.FRAMEBUFFER,null),K=!1):Ye.__webglFramebuffer===void 0?R.setupRenderTarget(C):Ye.__hasExternalTextures&&R.rebindTextures(C,we.get(C.texture).__webglTexture,we.get(C.depthTexture).__webglTexture);let ot=C.texture;(ot.isData3DTexture||ot.isDataArrayTexture||ot.isCompressedArrayTexture)&&(Oe=!0);let $e=we.get(C).__webglFramebuffer;C.isWebGLCubeRenderTarget?(Array.isArray($e[G])?Y=$e[G][J]:Y=$e[G],Pe=!0):de.isWebGL2&&C.samples>0&&R.useMultisampledRTT(C)===!1?Y=we.get(C).__webglMultisampledFramebuffer:Array.isArray($e)?Y=$e[J]:Y=$e,b.copy(C.viewport),L.copy(C.scissor),I=C.scissorTest}else b.copy(se).multiplyScalar(q).floor(),L.copy(ae).multiplyScalar(q).floor(),I=pe;if(te.bindFramebuffer(O.FRAMEBUFFER,Y)&&de.drawBuffers&&K&&te.drawBuffers(C,Y),te.viewport(b),te.scissor(L),te.setScissorTest(I),Pe){let Ye=we.get(C.texture);O.framebufferTexture2D(O.FRAMEBUFFER,O.COLOR_ATTACHMENT0,O.TEXTURE_CUBE_MAP_POSITIVE_X+G,Ye.__webglTexture,J)}else if(Oe){let Ye=we.get(C.texture),ot=G||0;O.framebufferTextureLayer(O.FRAMEBUFFER,O.COLOR_ATTACHMENT0,Ye.__webglTexture,J||0,ot)}F=-1},this.readRenderTargetPixels=function(C,G,J,K,Y,Pe,Oe){if(!(C&&C.isWebGLRenderTarget)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let Ge=we.get(C).__webglFramebuffer;if(C.isWebGLCubeRenderTarget&&Oe!==void 0&&(Ge=Ge[Oe]),Ge){te.bindFramebuffer(O.FRAMEBUFFER,Ge);try{let Ye=C.texture,ot=Ye.format,$e=Ye.type;if(ot!==gi&&me.convert(ot)!==O.getParameter(O.IMPLEMENTATION_COLOR_READ_FORMAT)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}let tt=$e===Hn&&(ee.has("EXT_color_buffer_half_float")||de.isWebGL2&&ee.has("EXT_color_buffer_float"));if($e!==ps&&me.convert($e)!==O.getParameter(O.IMPLEMENTATION_COLOR_READ_TYPE)&&!($e===hs&&(de.isWebGL2||ee.has("OES_texture_float")||ee.has("WEBGL_color_buffer_float")))&&!tt){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}G>=0&&G<=C.width-K&&J>=0&&J<=C.height-Y&&O.readPixels(G,J,K,Y,me.convert(ot),me.convert($e),Pe)}finally{let Ye=A!==null?we.get(A).__webglFramebuffer:null;te.bindFramebuffer(O.FRAMEBUFFER,Ye)}}},this.copyFramebufferToTexture=function(C,G,J=0){let K=Math.pow(2,-J),Y=Math.floor(G.image.width*K),Pe=Math.floor(G.image.height*K);R.setTexture2D(G,0),O.copyTexSubImage2D(O.TEXTURE_2D,J,0,0,C.x,C.y,Y,Pe),te.unbindTexture()},this.copyTextureToTexture=function(C,G,J,K=0){let Y=G.image.width,Pe=G.image.height,Oe=me.convert(J.format),Ge=me.convert(J.type);R.setTexture2D(J,0),O.pixelStorei(O.UNPACK_FLIP_Y_WEBGL,J.flipY),O.pixelStorei(O.UNPACK_PREMULTIPLY_ALPHA_WEBGL,J.premultiplyAlpha),O.pixelStorei(O.UNPACK_ALIGNMENT,J.unpackAlignment),G.isDataTexture?O.texSubImage2D(O.TEXTURE_2D,K,C.x,C.y,Y,Pe,Oe,Ge,G.image.data):G.isCompressedTexture?O.compressedTexSubImage2D(O.TEXTURE_2D,K,C.x,C.y,G.mipmaps[0].width,G.mipmaps[0].height,Oe,G.mipmaps[0].data):O.texSubImage2D(O.TEXTURE_2D,K,C.x,C.y,Oe,Ge,G.image),K===0&&J.generateMipmaps&&O.generateMipmap(O.TEXTURE_2D),te.unbindTexture()},this.copyTextureToTexture3D=function(C,G,J,K,Y=0){if(_.isWebGL1Renderer){console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: can only be used with WebGL2.");return}let Pe=C.max.x-C.min.x+1,Oe=C.max.y-C.min.y+1,Ge=C.max.z-C.min.z+1,Ye=me.convert(K.format),ot=me.convert(K.type),$e;if(K.isData3DTexture)R.setTexture3D(K,0),$e=O.TEXTURE_3D;else if(K.isDataArrayTexture||K.isCompressedArrayTexture)R.setTexture2DArray(K,0),$e=O.TEXTURE_2D_ARRAY;else{console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: only supports THREE.DataTexture3D and THREE.DataTexture2DArray.");return}O.pixelStorei(O.UNPACK_FLIP_Y_WEBGL,K.flipY),O.pixelStorei(O.UNPACK_PREMULTIPLY_ALPHA_WEBGL,K.premultiplyAlpha),O.pixelStorei(O.UNPACK_ALIGNMENT,K.unpackAlignment);let tt=O.getParameter(O.UNPACK_ROW_LENGTH),Jt=O.getParameter(O.UNPACK_IMAGE_HEIGHT),On=O.getParameter(O.UNPACK_SKIP_PIXELS),ln=O.getParameter(O.UNPACK_SKIP_ROWS),Bi=O.getParameter(O.UNPACK_SKIP_IMAGES),Vt=J.isCompressedTexture?J.mipmaps[Y]:J.image;O.pixelStorei(O.UNPACK_ROW_LENGTH,Vt.width),O.pixelStorei(O.UNPACK_IMAGE_HEIGHT,Vt.height),O.pixelStorei(O.UNPACK_SKIP_PIXELS,C.min.x),O.pixelStorei(O.UNPACK_SKIP_ROWS,C.min.y),O.pixelStorei(O.UNPACK_SKIP_IMAGES,C.min.z),J.isDataTexture||J.isData3DTexture?O.texSubImage3D($e,Y,G.x,G.y,G.z,Pe,Oe,Ge,Ye,ot,Vt.data):J.isCompressedArrayTexture?(console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: untested support for compressed srcTexture."),O.compressedTexSubImage3D($e,Y,G.x,G.y,G.z,Pe,Oe,Ge,Ye,Vt.data)):O.texSubImage3D($e,Y,G.x,G.y,G.z,Pe,Oe,Ge,Ye,ot,Vt),O.pixelStorei(O.UNPACK_ROW_LENGTH,tt),O.pixelStorei(O.UNPACK_IMAGE_HEIGHT,Jt),O.pixelStorei(O.UNPACK_SKIP_PIXELS,On),O.pixelStorei(O.UNPACK_SKIP_ROWS,ln),O.pixelStorei(O.UNPACK_SKIP_IMAGES,Bi),Y===0&&K.generateMipmaps&&O.generateMipmap($e),te.unbindTexture()},this.initTexture=function(C){C.isCubeTexture?R.setTextureCube(C,0):C.isData3DTexture?R.setTexture3D(C,0):C.isDataArrayTexture||C.isCompressedArrayTexture?R.setTexture2DArray(C,0):R.setTexture2D(C,0),te.unbindTexture()},this.resetState=function(){D=0,P=0,A=null,te.reset(),Ne.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return Yi}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;let t=this.getContext();t.drawingBufferColorSpace=e===Su?"display-p3":"srgb",t.unpackColorSpace=Et.workingColorSpace===ql?"display-p3":"srgb"}get outputEncoding(){return console.warn("THREE.WebGLRenderer: Property .outputEncoding has been removed. Use .outputColorSpace instead."),this.outputColorSpace===Yt?Ys:pp}set outputEncoding(e){console.warn("THREE.WebGLRenderer: Property .outputEncoding has been removed. Use .outputColorSpace instead."),this.outputColorSpace=e===Ys?Yt:Zi}get useLegacyLights(){return console.warn("THREE.WebGLRenderer: The property .useLegacyLights has been deprecated. Migrate your lighting according to the following guide: https://discourse.threejs.org/t/updates-to-lighting-in-three-js-r155/53733."),this._useLegacyLights}set useLegacyLights(e){console.warn("THREE.WebGLRenderer: The property .useLegacyLights has been deprecated. Migrate your lighting according to the following guide: https://discourse.threejs.org/t/updates-to-lighting-in-three-js-r155/53733."),this._useLegacyLights=e}},Jh=class extends Xo{};Jh.prototype.isWebGL1Renderer=!0;var Xr=class extends fn{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(e,t){return super.copy(e,t),e.background!==null&&(this.background=e.background.clone()),e.environment!==null&&(this.environment=e.environment.clone()),e.fog!==null&&(this.fog=e.fog.clone()),this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,e.overrideMaterial!==null&&(this.overrideMaterial=e.overrideMaterial.clone()),this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){let t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),this.backgroundBlurriness>0&&(t.object.backgroundBlurriness=this.backgroundBlurriness),this.backgroundIntensity!==1&&(t.object.backgroundIntensity=this.backgroundIntensity),t}},Kh=class{constructor(e,t){this.isInterleavedBuffer=!0,this.array=e,this.stride=t,this.count=e!==void 0?e.length/t:0,this.usage=Lh,this._updateRange={offset:0,count:-1},this.updateRanges=[],this.version=0,this.uuid=Ri()}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}get updateRange(){return console.warn("THREE.InterleavedBuffer: updateRange() is deprecated and will be removed in r169. Use addUpdateRange() instead."),this._updateRange}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.array=new e.array.constructor(e.array),this.count=e.count,this.stride=e.stride,this.usage=e.usage,this}copyAt(e,t,i){e*=this.stride,i*=t.stride;for(let s=0,r=this.stride;s<r;s++)this.array[e+s]=t.array[i+s];return this}set(e,t=0){return this.array.set(e,t),this}clone(e){e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=Ri()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=this.array.slice(0).buffer);let t=new this.array.constructor(e.arrayBuffers[this.array.buffer._uuid]),i=new this.constructor(t,this.stride);return i.setUsage(this.usage),i}onUpload(e){return this.onUploadCallback=e,this}toJSON(e){return e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=Ri()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=Array.from(new Uint32Array(this.array.buffer))),{uuid:this.uuid,buffer:this.array.buffer._uuid,type:this.array.constructor.name,stride:this.stride}}},wn=new v,Pl=class n{constructor(e,t,i,s=!1){this.isInterleavedBufferAttribute=!0,this.name="",this.data=e,this.itemSize=t,this.offset=i,this.normalized=s}get count(){return this.data.count}get array(){return this.data.array}set needsUpdate(e){this.data.needsUpdate=e}applyMatrix4(e){for(let t=0,i=this.data.count;t<i;t++)wn.fromBufferAttribute(this,t),wn.applyMatrix4(e),this.setXYZ(t,wn.x,wn.y,wn.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)wn.fromBufferAttribute(this,t),wn.applyNormalMatrix(e),this.setXYZ(t,wn.x,wn.y,wn.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)wn.fromBufferAttribute(this,t),wn.transformDirection(e),this.setXYZ(t,wn.x,wn.y,wn.z);return this}setX(e,t){return this.normalized&&(t=At(t,this.array)),this.data.array[e*this.data.stride+this.offset]=t,this}setY(e,t){return this.normalized&&(t=At(t,this.array)),this.data.array[e*this.data.stride+this.offset+1]=t,this}setZ(e,t){return this.normalized&&(t=At(t,this.array)),this.data.array[e*this.data.stride+this.offset+2]=t,this}setW(e,t){return this.normalized&&(t=At(t,this.array)),this.data.array[e*this.data.stride+this.offset+3]=t,this}getX(e){let t=this.data.array[e*this.data.stride+this.offset];return this.normalized&&(t=wi(t,this.array)),t}getY(e){let t=this.data.array[e*this.data.stride+this.offset+1];return this.normalized&&(t=wi(t,this.array)),t}getZ(e){let t=this.data.array[e*this.data.stride+this.offset+2];return this.normalized&&(t=wi(t,this.array)),t}getW(e){let t=this.data.array[e*this.data.stride+this.offset+3];return this.normalized&&(t=wi(t,this.array)),t}setXY(e,t,i){return e=e*this.data.stride+this.offset,this.normalized&&(t=At(t,this.array),i=At(i,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this}setXYZ(e,t,i,s){return e=e*this.data.stride+this.offset,this.normalized&&(t=At(t,this.array),i=At(i,this.array),s=At(s,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this.data.array[e+2]=s,this}setXYZW(e,t,i,s,r){return e=e*this.data.stride+this.offset,this.normalized&&(t=At(t,this.array),i=At(i,this.array),s=At(s,this.array),r=At(r,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this.data.array[e+2]=s,this.data.array[e+3]=r,this}clone(e){if(e===void 0){console.log("THREE.InterleavedBufferAttribute.clone(): Cloning an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let i=0;i<this.count;i++){let s=i*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)t.push(this.data.array[s+r])}return new _n(new this.array.constructor(t),this.itemSize,this.normalized)}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.clone(e)),new n(e.interleavedBuffers[this.data.uuid],this.itemSize,this.offset,this.normalized)}toJSON(e){if(e===void 0){console.log("THREE.InterleavedBufferAttribute.toJSON(): Serializing an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let i=0;i<this.count;i++){let s=i*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)t.push(this.data.array[s+r])}return{itemSize:this.itemSize,type:this.array.constructor.name,array:t,normalized:this.normalized}}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.toJSON(e)),{isInterleavedBufferAttribute:!0,itemSize:this.itemSize,data:this.data.uuid,offset:this.offset,normalized:this.normalized}}},Js=class extends Di{constructor(e){super(),this.isSpriteMaterial=!0,this.type="SpriteMaterial",this.color=new ge(16777215),this.map=null,this.alphaMap=null,this.rotation=0,this.sizeAttenuation=!0,this.transparent=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.alphaMap=e.alphaMap,this.rotation=e.rotation,this.sizeAttenuation=e.sizeAttenuation,this.fog=e.fog,this}},Pr,Po=new v,Ir=new v,Lr=new v,Dr=new j,Io=new j,wp=new yt,sl=new v,Lo=new v,rl=new v,Wd=new j,xh=new j,Xd=new j,Ks=class extends fn{constructor(e=new Js){if(super(),this.isSprite=!0,this.type="Sprite",Pr===void 0){Pr=new Ft;let t=new Float32Array([-.5,-.5,0,0,0,.5,-.5,0,1,0,.5,.5,0,1,1,-.5,.5,0,0,1]),i=new Kh(t,5);Pr.setIndex([0,1,2,0,2,3]),Pr.setAttribute("position",new Pl(i,3,0,!1)),Pr.setAttribute("uv",new Pl(i,2,3,!1))}this.geometry=Pr,this.material=e,this.center=new j(.5,.5)}raycast(e,t){e.camera===null&&console.error('THREE.Sprite: "Raycaster.camera" needs to be set in order to raycast against sprites.'),Ir.setFromMatrixScale(this.matrixWorld),wp.copy(e.camera.matrixWorld),this.modelViewMatrix.multiplyMatrices(e.camera.matrixWorldInverse,this.matrixWorld),Lr.setFromMatrixPosition(this.modelViewMatrix),e.camera.isPerspectiveCamera&&this.material.sizeAttenuation===!1&&Ir.multiplyScalar(-Lr.z);let i=this.material.rotation,s,r;i!==0&&(r=Math.cos(i),s=Math.sin(i));let o=this.center;ol(sl.set(-.5,-.5,0),Lr,o,Ir,s,r),ol(Lo.set(.5,-.5,0),Lr,o,Ir,s,r),ol(rl.set(.5,.5,0),Lr,o,Ir,s,r),Wd.set(0,0),xh.set(1,0),Xd.set(1,1);let a=e.ray.intersectTriangle(sl,Lo,rl,!1,Po);if(a===null&&(ol(Lo.set(-.5,.5,0),Lr,o,Ir,s,r),xh.set(0,1),a=e.ray.intersectTriangle(sl,rl,Lo,!1,Po),a===null))return;let l=e.ray.origin.distanceTo(Po);l<e.near||l>e.far||t.push({distance:l,point:Po.clone(),uv:Ws.getInterpolation(Po,sl,Lo,rl,Wd,xh,Xd,new j),face:null,object:this})}copy(e,t){return super.copy(e,t),e.center!==void 0&&this.center.copy(e.center),this.material=e.material,this}};function ol(n,e,t,i,s,r){Dr.subVectors(n,t).addScalar(.5).multiply(i),s!==void 0?(Io.x=r*Dr.x-s*Dr.y,Io.y=s*Dr.x+r*Dr.y):Io.copy(Dr),n.copy(e),n.x+=Io.x,n.y+=Io.y,n.applyMatrix4(wp)}var qr=class extends Di{constructor(e){super(),this.isLineBasicMaterial=!0,this.type="LineBasicMaterial",this.color=new ge(16777215),this.map=null,this.linewidth=1,this.linecap="round",this.linejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.linewidth=e.linewidth,this.linecap=e.linecap,this.linejoin=e.linejoin,this.fog=e.fog,this}},qd=new v,Yd=new v,Zd=new yt,bh=new Zs,al=new gs,Il=class extends fn{constructor(e=new Ft,t=new qr){super(),this.isLine=!0,this.type="Line",this.geometry=e,this.material=t,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,i=[0];for(let s=1,r=t.count;s<r;s++)qd.fromBufferAttribute(t,s-1),Yd.fromBufferAttribute(t,s),i[s]=i[s-1],i[s]+=qd.distanceTo(Yd);e.setAttribute("lineDistance",new je(i,1))}else console.warn("THREE.Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}raycast(e,t){let i=this.geometry,s=this.matrixWorld,r=e.params.Line.threshold,o=i.drawRange;if(i.boundingSphere===null&&i.computeBoundingSphere(),al.copy(i.boundingSphere),al.applyMatrix4(s),al.radius+=r,e.ray.intersectsSphere(al)===!1)return;Zd.copy(s).invert(),bh.copy(e.ray).applyMatrix4(Zd);let a=r/((this.scale.x+this.scale.y+this.scale.z)/3),l=a*a,c=new v,h=new v,u=new v,f=new v,d=this.isLineSegments?2:1,g=i.index,p=i.attributes.position;if(g!==null){let m=Math.max(0,o.start),x=Math.min(g.count,o.start+o.count);for(let _=m,M=x-1;_<M;_+=d){let D=g.getX(_),P=g.getX(_+1);if(c.fromBufferAttribute(p,D),h.fromBufferAttribute(p,P),bh.distanceSqToSegment(c,h,f,u)>l)continue;f.applyMatrix4(this.matrixWorld);let F=e.ray.origin.distanceTo(f);F<e.near||F>e.far||t.push({distance:F,point:u.clone().applyMatrix4(this.matrixWorld),index:_,face:null,faceIndex:null,object:this})}}else{let m=Math.max(0,o.start),x=Math.min(p.count,o.start+o.count);for(let _=m,M=x-1;_<M;_+=d){if(c.fromBufferAttribute(p,_),h.fromBufferAttribute(p,_+1),bh.distanceSqToSegment(c,h,f,u)>l)continue;f.applyMatrix4(this.matrixWorld);let P=e.ray.origin.distanceTo(f);P<e.near||P>e.far||t.push({distance:P,point:u.clone().applyMatrix4(this.matrixWorld),index:_,face:null,faceIndex:null,object:this})}}}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}};var $s=class extends ti{constructor(e,t,i,s,r,o,a,l,c){super(e,t,i,s,r,o,a,l,c),this.isCanvasTexture=!0,this.needsUpdate=!0}},ii=class{constructor(){this.type="Curve",this.arcLengthDivisions=200}getPoint(){return console.warn("THREE.Curve: .getPoint() not implemented."),null}getPointAt(e,t){let i=this.getUtoTmapping(e);return this.getPoint(i,t)}getPoints(e=5){let t=[];for(let i=0;i<=e;i++)t.push(this.getPoint(i/e));return t}getSpacedPoints(e=5){let t=[];for(let i=0;i<=e;i++)t.push(this.getPointAt(i/e));return t}getLength(){let e=this.getLengths();return e[e.length-1]}getLengths(e=this.arcLengthDivisions){if(this.cacheArcLengths&&this.cacheArcLengths.length===e+1&&!this.needsUpdate)return this.cacheArcLengths;this.needsUpdate=!1;let t=[],i,s=this.getPoint(0),r=0;t.push(0);for(let o=1;o<=e;o++)i=this.getPoint(o/e),r+=i.distanceTo(s),t.push(r),s=i;return this.cacheArcLengths=t,t}updateArcLengths(){this.needsUpdate=!0,this.getLengths()}getUtoTmapping(e,t){let i=this.getLengths(),s=0,r=i.length,o;t?o=t:o=e*i[r-1];let a=0,l=r-1,c;for(;a<=l;)if(s=Math.floor(a+(l-a)/2),c=i[s]-o,c<0)a=s+1;else if(c>0)l=s-1;else{l=s;break}if(s=l,i[s]===o)return s/(r-1);let h=i[s],f=i[s+1]-h,d=(o-h)/f;return(s+d)/(r-1)}getTangent(e,t){let s=e-1e-4,r=e+1e-4;s<0&&(s=0),r>1&&(r=1);let o=this.getPoint(s),a=this.getPoint(r),l=t||(o.isVector2?new j:new v);return l.copy(a).sub(o).normalize(),l}getTangentAt(e,t){let i=this.getUtoTmapping(e);return this.getTangent(i,t)}computeFrenetFrames(e,t){let i=new v,s=[],r=[],o=[],a=new v,l=new yt;for(let d=0;d<=e;d++){let g=d/e;s[d]=this.getTangentAt(g,new v)}r[0]=new v,o[0]=new v;let c=Number.MAX_VALUE,h=Math.abs(s[0].x),u=Math.abs(s[0].y),f=Math.abs(s[0].z);h<=c&&(c=h,i.set(1,0,0)),u<=c&&(c=u,i.set(0,1,0)),f<=c&&i.set(0,0,1),a.crossVectors(s[0],i).normalize(),r[0].crossVectors(s[0],a),o[0].crossVectors(s[0],r[0]);for(let d=1;d<=e;d++){if(r[d]=r[d-1].clone(),o[d]=o[d-1].clone(),a.crossVectors(s[d-1],s[d]),a.length()>Number.EPSILON){a.normalize();let g=Math.acos($t(s[d-1].dot(s[d]),-1,1));r[d].applyMatrix4(l.makeRotationAxis(a,g))}o[d].crossVectors(s[d],r[d])}if(t===!0){let d=Math.acos($t(r[0].dot(r[e]),-1,1));d/=e,s[0].dot(a.crossVectors(r[0],r[e]))>0&&(d=-d);for(let g=1;g<=e;g++)r[g].applyMatrix4(l.makeRotationAxis(s[g],d*g)),o[g].crossVectors(s[g],r[g])}return{tangents:s,normals:r,binormals:o}}clone(){return new this.constructor().copy(this)}copy(e){return this.arcLengthDivisions=e.arcLengthDivisions,this}toJSON(){let e={metadata:{version:4.6,type:"Curve",generator:"Curve.toJSON"}};return e.arcLengthDivisions=this.arcLengthDivisions,e.type=this.type,e}fromJSON(e){return this.arcLengthDivisions=e.arcLengthDivisions,this}},qo=class extends ii{constructor(e=0,t=0,i=1,s=1,r=0,o=Math.PI*2,a=!1,l=0){super(),this.isEllipseCurve=!0,this.type="EllipseCurve",this.aX=e,this.aY=t,this.xRadius=i,this.yRadius=s,this.aStartAngle=r,this.aEndAngle=o,this.aClockwise=a,this.aRotation=l}getPoint(e,t){let i=t||new j,s=Math.PI*2,r=this.aEndAngle-this.aStartAngle,o=Math.abs(r)<Number.EPSILON;for(;r<0;)r+=s;for(;r>s;)r-=s;r<Number.EPSILON&&(o?r=0:r=s),this.aClockwise===!0&&!o&&(r===s?r=-s:r=r-s);let a=this.aStartAngle+e*r,l=this.aX+this.xRadius*Math.cos(a),c=this.aY+this.yRadius*Math.sin(a);if(this.aRotation!==0){let h=Math.cos(this.aRotation),u=Math.sin(this.aRotation),f=l-this.aX,d=c-this.aY;l=f*h-d*u+this.aX,c=f*u+d*h+this.aY}return i.set(l,c)}copy(e){return super.copy(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}toJSON(){let e=super.toJSON();return e.aX=this.aX,e.aY=this.aY,e.xRadius=this.xRadius,e.yRadius=this.yRadius,e.aStartAngle=this.aStartAngle,e.aEndAngle=this.aEndAngle,e.aClockwise=this.aClockwise,e.aRotation=this.aRotation,e}fromJSON(e){return super.fromJSON(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}},$h=class extends qo{constructor(e,t,i,s,r,o){super(e,t,i,i,s,r,o),this.isArcCurve=!0,this.type="ArcCurve"}};function Au(){let n=0,e=0,t=0,i=0;function s(r,o,a,l){n=r,e=a,t=-3*r+3*o-2*a-l,i=2*r-2*o+a+l}return{initCatmullRom:function(r,o,a,l,c){s(o,a,c*(a-r),c*(l-o))},initNonuniformCatmullRom:function(r,o,a,l,c,h,u){let f=(o-r)/c-(a-r)/(c+h)+(a-o)/h,d=(a-o)/h-(l-o)/(h+u)+(l-a)/u;f*=h,d*=h,s(o,a,f,d)},calc:function(r){let o=r*r,a=o*r;return n+e*r+t*o+i*a}}}var ll=new v,Mh=new Au,Eh=new Au,Sh=new Au,ys=class extends ii{constructor(e=[],t=!1,i="centripetal",s=.5){super(),this.isCatmullRomCurve3=!0,this.type="CatmullRomCurve3",this.points=e,this.closed=t,this.curveType=i,this.tension=s}getPoint(e,t=new v){let i=t,s=this.points,r=s.length,o=(r-(this.closed?0:1))*e,a=Math.floor(o),l=o-a;this.closed?a+=a>0?0:(Math.floor(Math.abs(a)/r)+1)*r:l===0&&a===r-1&&(a=r-2,l=1);let c,h;this.closed||a>0?c=s[(a-1)%r]:(ll.subVectors(s[0],s[1]).add(s[0]),c=ll);let u=s[a%r],f=s[(a+1)%r];if(this.closed||a+2<r?h=s[(a+2)%r]:(ll.subVectors(s[r-1],s[r-2]).add(s[r-1]),h=ll),this.curveType==="centripetal"||this.curveType==="chordal"){let d=this.curveType==="chordal"?.5:.25,g=Math.pow(c.distanceToSquared(u),d),y=Math.pow(u.distanceToSquared(f),d),p=Math.pow(f.distanceToSquared(h),d);y<1e-4&&(y=1),g<1e-4&&(g=y),p<1e-4&&(p=y),Mh.initNonuniformCatmullRom(c.x,u.x,f.x,h.x,g,y,p),Eh.initNonuniformCatmullRom(c.y,u.y,f.y,h.y,g,y,p),Sh.initNonuniformCatmullRom(c.z,u.z,f.z,h.z,g,y,p)}else this.curveType==="catmullrom"&&(Mh.initCatmullRom(c.x,u.x,f.x,h.x,this.tension),Eh.initCatmullRom(c.y,u.y,f.y,h.y,this.tension),Sh.initCatmullRom(c.z,u.z,f.z,h.z,this.tension));return i.set(Mh.calc(l),Eh.calc(l),Sh.calc(l)),i}copy(e){super.copy(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(s.clone())}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,i=this.points.length;t<i;t++){let s=this.points[t];e.points.push(s.toArray())}return e.closed=this.closed,e.curveType=this.curveType,e.tension=this.tension,e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(new v().fromArray(s))}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}};function Jd(n,e,t,i,s){let r=(i-e)*.5,o=(s-t)*.5,a=n*n,l=n*a;return(2*t-2*i+r+o)*l+(-3*t+3*i-2*r-o)*a+r*n+t}function ox(n,e){let t=1-n;return t*t*e}function ax(n,e){return 2*(1-n)*n*e}function lx(n,e){return n*n*e}function Fo(n,e,t,i){return ox(n,e)+ax(n,t)+lx(n,i)}function cx(n,e){let t=1-n;return t*t*t*e}function hx(n,e){let t=1-n;return 3*t*t*n*e}function ux(n,e){return 3*(1-n)*n*n*e}function fx(n,e){return n*n*n*e}function ko(n,e,t,i,s){return cx(n,e)+hx(n,t)+ux(n,i)+fx(n,s)}var Ll=class extends ii{constructor(e=new j,t=new j,i=new j,s=new j){super(),this.isCubicBezierCurve=!0,this.type="CubicBezierCurve",this.v0=e,this.v1=t,this.v2=i,this.v3=s}getPoint(e,t=new j){let i=t,s=this.v0,r=this.v1,o=this.v2,a=this.v3;return i.set(ko(e,s.x,r.x,o.x,a.x),ko(e,s.y,r.y,o.y,a.y)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},jh=class extends ii{constructor(e=new v,t=new v,i=new v,s=new v){super(),this.isCubicBezierCurve3=!0,this.type="CubicBezierCurve3",this.v0=e,this.v1=t,this.v2=i,this.v3=s}getPoint(e,t=new v){let i=t,s=this.v0,r=this.v1,o=this.v2,a=this.v3;return i.set(ko(e,s.x,r.x,o.x,a.x),ko(e,s.y,r.y,o.y,a.y),ko(e,s.z,r.z,o.z,a.z)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},Dl=class extends ii{constructor(e=new j,t=new j){super(),this.isLineCurve=!0,this.type="LineCurve",this.v1=e,this.v2=t}getPoint(e,t=new j){let i=t;return e===1?i.copy(this.v2):(i.copy(this.v2).sub(this.v1),i.multiplyScalar(e).add(this.v1)),i}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new j){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Qh=class extends ii{constructor(e=new v,t=new v){super(),this.isLineCurve3=!0,this.type="LineCurve3",this.v1=e,this.v2=t}getPoint(e,t=new v){let i=t;return e===1?i.copy(this.v2):(i.copy(this.v2).sub(this.v1),i.multiplyScalar(e).add(this.v1)),i}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new v){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Ul=class extends ii{constructor(e=new j,t=new j,i=new j){super(),this.isQuadraticBezierCurve=!0,this.type="QuadraticBezierCurve",this.v0=e,this.v1=t,this.v2=i}getPoint(e,t=new j){let i=t,s=this.v0,r=this.v1,o=this.v2;return i.set(Fo(e,s.x,r.x,o.x),Fo(e,s.y,r.y,o.y)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Nl=class extends ii{constructor(e=new v,t=new v,i=new v){super(),this.isQuadraticBezierCurve3=!0,this.type="QuadraticBezierCurve3",this.v0=e,this.v1=t,this.v2=i}getPoint(e,t=new v){let i=t,s=this.v0,r=this.v1,o=this.v2;return i.set(Fo(e,s.x,r.x,o.x),Fo(e,s.y,r.y,o.y),Fo(e,s.z,r.z,o.z)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},zl=class extends ii{constructor(e=[]){super(),this.isSplineCurve=!0,this.type="SplineCurve",this.points=e}getPoint(e,t=new j){let i=t,s=this.points,r=(s.length-1)*e,o=Math.floor(r),a=r-o,l=s[o===0?o:o-1],c=s[o],h=s[o>s.length-2?s.length-1:o+1],u=s[o>s.length-3?s.length-1:o+2];return i.set(Jd(a,l.x,c.x,h.x,u.x),Jd(a,l.y,c.y,h.y,u.y)),i}copy(e){super.copy(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(s.clone())}return this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,i=this.points.length;t<i;t++){let s=this.points[t];e.points.push(s.toArray())}return e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(new j().fromArray(s))}return this}},Ol=Object.freeze({__proto__:null,ArcCurve:$h,CatmullRomCurve3:ys,CubicBezierCurve:Ll,CubicBezierCurve3:jh,EllipseCurve:qo,LineCurve:Dl,LineCurve3:Qh,QuadraticBezierCurve:Ul,QuadraticBezierCurve3:Nl,SplineCurve:zl}),eu=class extends ii{constructor(){super(),this.type="CurvePath",this.curves=[],this.autoClose=!1}add(e){this.curves.push(e)}closePath(){let e=this.curves[0].getPoint(0),t=this.curves[this.curves.length-1].getPoint(1);if(!e.equals(t)){let i=e.isVector2===!0?"LineCurve":"LineCurve3";this.curves.push(new Ol[i](t,e))}return this}getPoint(e,t){let i=e*this.getLength(),s=this.getCurveLengths(),r=0;for(;r<s.length;){if(s[r]>=i){let o=s[r]-i,a=this.curves[r],l=a.getLength(),c=l===0?0:1-o/l;return a.getPointAt(c,t)}r++}return null}getLength(){let e=this.getCurveLengths();return e[e.length-1]}updateArcLengths(){this.needsUpdate=!0,this.cacheLengths=null,this.getCurveLengths()}getCurveLengths(){if(this.cacheLengths&&this.cacheLengths.length===this.curves.length)return this.cacheLengths;let e=[],t=0;for(let i=0,s=this.curves.length;i<s;i++)t+=this.curves[i].getLength(),e.push(t);return this.cacheLengths=e,e}getSpacedPoints(e=40){let t=[];for(let i=0;i<=e;i++)t.push(this.getPoint(i/e));return this.autoClose&&t.push(t[0]),t}getPoints(e=12){let t=[],i;for(let s=0,r=this.curves;s<r.length;s++){let o=r[s],a=o.isEllipseCurve?e*2:o.isLineCurve||o.isLineCurve3?1:o.isSplineCurve?e*o.points.length:e,l=o.getPoints(a);for(let c=0;c<l.length;c++){let h=l[c];i&&i.equals(h)||(t.push(h),i=h)}}return this.autoClose&&t.length>1&&!t[t.length-1].equals(t[0])&&t.push(t[0]),t}copy(e){super.copy(e),this.curves=[];for(let t=0,i=e.curves.length;t<i;t++){let s=e.curves[t];this.curves.push(s.clone())}return this.autoClose=e.autoClose,this}toJSON(){let e=super.toJSON();e.autoClose=this.autoClose,e.curves=[];for(let t=0,i=this.curves.length;t<i;t++){let s=this.curves[t];e.curves.push(s.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.autoClose=e.autoClose,this.curves=[];for(let t=0,i=e.curves.length;t<i;t++){let s=e.curves[t];this.curves.push(new Ol[s.type]().fromJSON(s))}return this}},_s=class extends eu{constructor(e){super(),this.type="Path",this.currentPoint=new j,e&&this.setFromPoints(e)}setFromPoints(e){this.moveTo(e[0].x,e[0].y);for(let t=1,i=e.length;t<i;t++)this.lineTo(e[t].x,e[t].y);return this}moveTo(e,t){return this.currentPoint.set(e,t),this}lineTo(e,t){let i=new Dl(this.currentPoint.clone(),new j(e,t));return this.curves.push(i),this.currentPoint.set(e,t),this}quadraticCurveTo(e,t,i,s){let r=new Ul(this.currentPoint.clone(),new j(e,t),new j(i,s));return this.curves.push(r),this.currentPoint.set(i,s),this}bezierCurveTo(e,t,i,s,r,o){let a=new Ll(this.currentPoint.clone(),new j(e,t),new j(i,s),new j(r,o));return this.curves.push(a),this.currentPoint.set(r,o),this}splineThru(e){let t=[this.currentPoint.clone()].concat(e),i=new zl(t);return this.curves.push(i),this.currentPoint.copy(e[e.length-1]),this}arc(e,t,i,s,r,o){let a=this.currentPoint.x,l=this.currentPoint.y;return this.absarc(e+a,t+l,i,s,r,o),this}absarc(e,t,i,s,r,o){return this.absellipse(e,t,i,i,s,r,o),this}ellipse(e,t,i,s,r,o,a,l){let c=this.currentPoint.x,h=this.currentPoint.y;return this.absellipse(e+c,t+h,i,s,r,o,a,l),this}absellipse(e,t,i,s,r,o,a,l){let c=new qo(e,t,i,s,r,o,a,l);if(this.curves.length>0){let u=c.getPoint(0);u.equals(this.currentPoint)||this.lineTo(u.x,u.y)}this.curves.push(c);let h=c.getPoint(1);return this.currentPoint.copy(h),this}copy(e){return super.copy(e),this.currentPoint.copy(e.currentPoint),this}toJSON(){let e=super.toJSON();return e.currentPoint=this.currentPoint.toArray(),e}fromJSON(e){return super.fromJSON(e),this.currentPoint.fromArray(e.currentPoint),this}},Yo=class n extends Ft{constructor(e=[new j(0,-.5),new j(.5,0),new j(0,.5)],t=12,i=0,s=Math.PI*2){super(),this.type="LatheGeometry",this.parameters={points:e,segments:t,phiStart:i,phiLength:s},t=Math.floor(t),s=$t(s,0,Math.PI*2);let r=[],o=[],a=[],l=[],c=[],h=1/t,u=new v,f=new j,d=new v,g=new v,y=new v,p=0,m=0;for(let x=0;x<=e.length-1;x++)switch(x){case 0:p=e[x+1].x-e[x].x,m=e[x+1].y-e[x].y,d.x=m*1,d.y=-p,d.z=m*0,y.copy(d),d.normalize(),l.push(d.x,d.y,d.z);break;case e.length-1:l.push(y.x,y.y,y.z);break;default:p=e[x+1].x-e[x].x,m=e[x+1].y-e[x].y,d.x=m*1,d.y=-p,d.z=m*0,g.copy(d),d.x+=y.x,d.y+=y.y,d.z+=y.z,d.normalize(),l.push(d.x,d.y,d.z),y.copy(g)}for(let x=0;x<=t;x++){let _=i+x*h*s,M=Math.sin(_),D=Math.cos(_);for(let P=0;P<=e.length-1;P++){u.x=e[P].x*M,u.y=e[P].y,u.z=e[P].x*D,o.push(u.x,u.y,u.z),f.x=x/t,f.y=P/(e.length-1),a.push(f.x,f.y);let A=l[3*P+0]*M,F=l[3*P+1],E=l[3*P+0]*D;c.push(A,F,E)}}for(let x=0;x<t;x++)for(let _=0;_<e.length-1;_++){let M=_+x*e.length,D=M,P=M+e.length,A=M+e.length+1,F=M+1;r.push(D,P,F),r.push(A,F,P)}this.setIndex(r),this.setAttribute("position",new je(o,3)),this.setAttribute("uv",new je(a,2)),this.setAttribute("normal",new je(c,3))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.points,e.segments,e.phiStart,e.phiLength)}},Ji=class n extends Yo{constructor(e=1,t=1,i=4,s=8){let r=new _s;r.absarc(0,-t/2,e,Math.PI*1.5,0),r.absarc(0,t/2,e,0,Math.PI*.5),super(r.getPoints(i),s),this.type="CapsuleGeometry",this.parameters={radius:e,length:t,capSegments:i,radialSegments:s}}static fromJSON(e){return new n(e.radius,e.length,e.capSegments,e.radialSegments)}},Ui=class n extends Ft{constructor(e=1,t=32,i=0,s=Math.PI*2){super(),this.type="CircleGeometry",this.parameters={radius:e,segments:t,thetaStart:i,thetaLength:s},t=Math.max(3,t);let r=[],o=[],a=[],l=[],c=new v,h=new j;o.push(0,0,0),a.push(0,0,1),l.push(.5,.5);for(let u=0,f=3;u<=t;u++,f+=3){let d=i+u/t*s;c.x=e*Math.cos(d),c.y=e*Math.sin(d),o.push(c.x,c.y,c.z),a.push(0,0,1),h.x=(o[f]/e+1)/2,h.y=(o[f+1]/e+1)/2,l.push(h.x,h.y)}for(let u=1;u<=t;u++)r.push(u,u+1,0);this.setIndex(r),this.setAttribute("position",new je(o,3)),this.setAttribute("normal",new je(a,3)),this.setAttribute("uv",new je(l,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.segments,e.thetaStart,e.thetaLength)}},He=class n extends Ft{constructor(e=1,t=1,i=1,s=32,r=1,o=!1,a=0,l=Math.PI*2){super(),this.type="CylinderGeometry",this.parameters={radiusTop:e,radiusBottom:t,height:i,radialSegments:s,heightSegments:r,openEnded:o,thetaStart:a,thetaLength:l};let c=this;s=Math.floor(s),r=Math.floor(r);let h=[],u=[],f=[],d=[],g=0,y=[],p=i/2,m=0;x(),o===!1&&(e>0&&_(!0),t>0&&_(!1)),this.setIndex(h),this.setAttribute("position",new je(u,3)),this.setAttribute("normal",new je(f,3)),this.setAttribute("uv",new je(d,2));function x(){let M=new v,D=new v,P=0,A=(t-e)/i;for(let F=0;F<=r;F++){let E=[],b=F/r,L=b*(t-e)+e;for(let I=0;I<=s;I++){let V=I/s,T=V*l+a,N=Math.sin(T),H=Math.cos(T);D.x=L*N,D.y=-b*i+p,D.z=L*H,u.push(D.x,D.y,D.z),M.set(N,A,H).normalize(),f.push(M.x,M.y,M.z),d.push(V,1-b),E.push(g++)}y.push(E)}for(let F=0;F<s;F++)for(let E=0;E<r;E++){let b=y[E][F],L=y[E+1][F],I=y[E+1][F+1],V=y[E][F+1];h.push(b,L,V),h.push(L,I,V),P+=6}c.addGroup(m,P,0),m+=P}function _(M){let D=g,P=new j,A=new v,F=0,E=M===!0?e:t,b=M===!0?1:-1;for(let I=1;I<=s;I++)u.push(0,p*b,0),f.push(0,b,0),d.push(.5,.5),g++;let L=g;for(let I=0;I<=s;I++){let T=I/s*l+a,N=Math.cos(T),H=Math.sin(T);A.x=E*H,A.y=p*b,A.z=E*N,u.push(A.x,A.y,A.z),f.push(0,b,0),P.x=N*.5+.5,P.y=H*.5*b+.5,d.push(P.x,P.y),g++}for(let I=0;I<s;I++){let V=D+I,T=L+I;M===!0?h.push(T,T+1,V):h.push(T+1,T,V),F+=3}c.addGroup(m,F,M===!0?1:2),m+=F}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radiusTop,e.radiusBottom,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}},Ki=class n extends He{constructor(e=1,t=1,i=32,s=1,r=!1,o=0,a=Math.PI*2){super(0,e,t,i,s,r,o,a),this.type="ConeGeometry",this.parameters={radius:e,height:t,radialSegments:i,heightSegments:s,openEnded:r,thetaStart:o,thetaLength:a}}static fromJSON(e){return new n(e.radius,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}},tu=class n extends Ft{constructor(e=[],t=[],i=1,s=0){super(),this.type="PolyhedronGeometry",this.parameters={vertices:e,indices:t,radius:i,detail:s};let r=[],o=[];a(s),c(i),h(),this.setAttribute("position",new je(r,3)),this.setAttribute("normal",new je(r.slice(),3)),this.setAttribute("uv",new je(o,2)),s===0?this.computeVertexNormals():this.normalizeNormals();function a(x){let _=new v,M=new v,D=new v;for(let P=0;P<t.length;P+=3)d(t[P+0],_),d(t[P+1],M),d(t[P+2],D),l(_,M,D,x)}function l(x,_,M,D){let P=D+1,A=[];for(let F=0;F<=P;F++){A[F]=[];let E=x.clone().lerp(M,F/P),b=_.clone().lerp(M,F/P),L=P-F;for(let I=0;I<=L;I++)I===0&&F===P?A[F][I]=E:A[F][I]=E.clone().lerp(b,I/L)}for(let F=0;F<P;F++)for(let E=0;E<2*(P-F)-1;E++){let b=Math.floor(E/2);E%2===0?(f(A[F][b+1]),f(A[F+1][b]),f(A[F][b])):(f(A[F][b+1]),f(A[F+1][b+1]),f(A[F+1][b]))}}function c(x){let _=new v;for(let M=0;M<r.length;M+=3)_.x=r[M+0],_.y=r[M+1],_.z=r[M+2],_.normalize().multiplyScalar(x),r[M+0]=_.x,r[M+1]=_.y,r[M+2]=_.z}function h(){let x=new v;for(let _=0;_<r.length;_+=3){x.x=r[_+0],x.y=r[_+1],x.z=r[_+2];let M=p(x)/2/Math.PI+.5,D=m(x)/Math.PI+.5;o.push(M,1-D)}g(),u()}function u(){for(let x=0;x<o.length;x+=6){let _=o[x+0],M=o[x+2],D=o[x+4],P=Math.max(_,M,D),A=Math.min(_,M,D);P>.9&&A<.1&&(_<.2&&(o[x+0]+=1),M<.2&&(o[x+2]+=1),D<.2&&(o[x+4]+=1))}}function f(x){r.push(x.x,x.y,x.z)}function d(x,_){let M=x*3;_.x=e[M+0],_.y=e[M+1],_.z=e[M+2]}function g(){let x=new v,_=new v,M=new v,D=new v,P=new j,A=new j,F=new j;for(let E=0,b=0;E<r.length;E+=9,b+=6){x.set(r[E+0],r[E+1],r[E+2]),_.set(r[E+3],r[E+4],r[E+5]),M.set(r[E+6],r[E+7],r[E+8]),P.set(o[b+0],o[b+1]),A.set(o[b+2],o[b+3]),F.set(o[b+4],o[b+5]),D.copy(x).add(_).add(M).divideScalar(3);let L=p(D);y(P,b+0,x,L),y(A,b+2,_,L),y(F,b+4,M,L)}}function y(x,_,M,D){D<0&&x.x===1&&(o[_]=x.x-1),M.x===0&&M.z===0&&(o[_]=D/2/Math.PI+.5)}function p(x){return Math.atan2(x.z,-x.x)}function m(x){return Math.atan2(-x.y,Math.sqrt(x.x*x.x+x.z*x.z))}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.vertices,e.indices,e.radius,e.details)}};var Cn=class extends _s{constructor(e){super(e),this.uuid=Ri(),this.type="Shape",this.holes=[]}getPointsHoles(e){let t=[];for(let i=0,s=this.holes.length;i<s;i++)t[i]=this.holes[i].getPoints(e);return t}extractPoints(e){return{shape:this.getPoints(e),holes:this.getPointsHoles(e)}}copy(e){super.copy(e),this.holes=[];for(let t=0,i=e.holes.length;t<i;t++){let s=e.holes[t];this.holes.push(s.clone())}return this}toJSON(){let e=super.toJSON();e.uuid=this.uuid,e.holes=[];for(let t=0,i=this.holes.length;t<i;t++){let s=this.holes[t];e.holes.push(s.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.uuid=e.uuid,this.holes=[];for(let t=0,i=e.holes.length;t<i;t++){let s=e.holes[t];this.holes.push(new _s().fromJSON(s))}return this}},dx={triangulate:function(n,e,t=2){let i=e&&e.length,s=i?e[0]*t:n.length,r=Ap(n,0,s,t,!0),o=[];if(!r||r.next===r.prev)return o;let a,l,c,h,u,f,d;if(i&&(r=_x(n,e,r,t)),n.length>80*t){a=c=n[0],l=h=n[1];for(let g=t;g<s;g+=t)u=n[g],f=n[g+1],u<a&&(a=u),f<l&&(l=f),u>c&&(c=u),f>h&&(h=f);d=Math.max(c-a,h-l),d=d!==0?32767/d:0}return Zo(r,o,t,a,l,d,0),o}};function Ap(n,e,t,i,s){let r,o;if(s===Cx(n,e,t,i)>0)for(r=e;r<t;r+=i)o=Kd(r,n[r],n[r+1],o);else for(r=t-i;r>=e;r-=i)o=Kd(r,n[r],n[r+1],o);return o&&Jl(o,o.next)&&(Ko(o),o=o.next),o}function js(n,e){if(!n)return n;e||(e=n);let t=n,i;do if(i=!1,!t.steiner&&(Jl(t,t.next)||Gt(t.prev,t,t.next)===0)){if(Ko(t),t=e=t.prev,t===t.next)break;i=!0}else t=t.next;while(i||t!==e);return e}function Zo(n,e,t,i,s,r,o){if(!n)return;!o&&r&&Ex(n,i,s,r);let a=n,l,c;for(;n.prev!==n.next;){if(l=n.prev,c=n.next,r?mx(n,i,s,r):px(n)){e.push(l.i/t|0),e.push(n.i/t|0),e.push(c.i/t|0),Ko(n),n=c.next,a=c.next;continue}if(n=c,n===a){o?o===1?(n=gx(js(n),e,t),Zo(n,e,t,i,s,r,2)):o===2&&yx(n,e,t,i,s,r):Zo(js(n),e,t,i,s,r,1);break}}}function px(n){let e=n.prev,t=n,i=n.next;if(Gt(e,t,i)>=0)return!1;let s=e.x,r=t.x,o=i.x,a=e.y,l=t.y,c=i.y,h=s<r?s<o?s:o:r<o?r:o,u=a<l?a<c?a:c:l<c?l:c,f=s>r?s>o?s:o:r>o?r:o,d=a>l?a>c?a:c:l>c?l:c,g=i.next;for(;g!==e;){if(g.x>=h&&g.x<=f&&g.y>=u&&g.y<=d&&zr(s,a,r,l,o,c,g.x,g.y)&&Gt(g.prev,g,g.next)>=0)return!1;g=g.next}return!0}function mx(n,e,t,i){let s=n.prev,r=n,o=n.next;if(Gt(s,r,o)>=0)return!1;let a=s.x,l=r.x,c=o.x,h=s.y,u=r.y,f=o.y,d=a<l?a<c?a:c:l<c?l:c,g=h<u?h<f?h:f:u<f?u:f,y=a>l?a>c?a:c:l>c?l:c,p=h>u?h>f?h:f:u>f?u:f,m=nu(d,g,e,t,i),x=nu(y,p,e,t,i),_=n.prevZ,M=n.nextZ;for(;_&&_.z>=m&&M&&M.z<=x;){if(_.x>=d&&_.x<=y&&_.y>=g&&_.y<=p&&_!==s&&_!==o&&zr(a,h,l,u,c,f,_.x,_.y)&&Gt(_.prev,_,_.next)>=0||(_=_.prevZ,M.x>=d&&M.x<=y&&M.y>=g&&M.y<=p&&M!==s&&M!==o&&zr(a,h,l,u,c,f,M.x,M.y)&&Gt(M.prev,M,M.next)>=0))return!1;M=M.nextZ}for(;_&&_.z>=m;){if(_.x>=d&&_.x<=y&&_.y>=g&&_.y<=p&&_!==s&&_!==o&&zr(a,h,l,u,c,f,_.x,_.y)&&Gt(_.prev,_,_.next)>=0)return!1;_=_.prevZ}for(;M&&M.z<=x;){if(M.x>=d&&M.x<=y&&M.y>=g&&M.y<=p&&M!==s&&M!==o&&zr(a,h,l,u,c,f,M.x,M.y)&&Gt(M.prev,M,M.next)>=0)return!1;M=M.nextZ}return!0}function gx(n,e,t){let i=n;do{let s=i.prev,r=i.next.next;!Jl(s,r)&&Rp(s,i,i.next,r)&&Jo(s,r)&&Jo(r,s)&&(e.push(s.i/t|0),e.push(i.i/t|0),e.push(r.i/t|0),Ko(i),Ko(i.next),i=n=r),i=i.next}while(i!==n);return js(i)}function yx(n,e,t,i,s,r){let o=n;do{let a=o.next.next;for(;a!==o.prev;){if(o.i!==a.i&&wx(o,a)){let l=Cp(o,a);o=js(o,o.next),l=js(l,l.next),Zo(o,e,t,i,s,r,0),Zo(l,e,t,i,s,r,0);return}a=a.next}o=o.next}while(o!==n)}function _x(n,e,t,i){let s=[],r,o,a,l,c;for(r=0,o=e.length;r<o;r++)a=e[r]*i,l=r<o-1?e[r+1]*i:n.length,c=Ap(n,a,l,i,!1),c===c.next&&(c.steiner=!0),s.push(Tx(c));for(s.sort(vx),r=0;r<s.length;r++)t=xx(s[r],t);return t}function vx(n,e){return n.x-e.x}function xx(n,e){let t=bx(n,e);if(!t)return e;let i=Cp(t,n);return js(i,i.next),js(t,t.next)}function bx(n,e){let t=e,i=-1/0,s,r=n.x,o=n.y;do{if(o<=t.y&&o>=t.next.y&&t.next.y!==t.y){let f=t.x+(o-t.y)*(t.next.x-t.x)/(t.next.y-t.y);if(f<=r&&f>i&&(i=f,s=t.x<t.next.x?t:t.next,f===r))return s}t=t.next}while(t!==e);if(!s)return null;let a=s,l=s.x,c=s.y,h=1/0,u;t=s;do r>=t.x&&t.x>=l&&r!==t.x&&zr(o<c?r:i,o,l,c,o<c?i:r,o,t.x,t.y)&&(u=Math.abs(o-t.y)/(r-t.x),Jo(t,n)&&(u<h||u===h&&(t.x>s.x||t.x===s.x&&Mx(s,t)))&&(s=t,h=u)),t=t.next;while(t!==a);return s}function Mx(n,e){return Gt(n.prev,n,e.prev)<0&&Gt(e.next,n,n.next)<0}function Ex(n,e,t,i){let s=n;do s.z===0&&(s.z=nu(s.x,s.y,e,t,i)),s.prevZ=s.prev,s.nextZ=s.next,s=s.next;while(s!==n);s.prevZ.nextZ=null,s.prevZ=null,Sx(s)}function Sx(n){let e,t,i,s,r,o,a,l,c=1;do{for(t=n,n=null,r=null,o=0;t;){for(o++,i=t,a=0,e=0;e<c&&(a++,i=i.nextZ,!!i);e++);for(l=c;a>0||l>0&&i;)a!==0&&(l===0||!i||t.z<=i.z)?(s=t,t=t.nextZ,a--):(s=i,i=i.nextZ,l--),r?r.nextZ=s:n=s,s.prevZ=r,r=s;t=i}r.nextZ=null,c*=2}while(o>1);return n}function nu(n,e,t,i,s){return n=(n-t)*s|0,e=(e-i)*s|0,n=(n|n<<8)&16711935,n=(n|n<<4)&252645135,n=(n|n<<2)&858993459,n=(n|n<<1)&1431655765,e=(e|e<<8)&16711935,e=(e|e<<4)&252645135,e=(e|e<<2)&858993459,e=(e|e<<1)&1431655765,n|e<<1}function Tx(n){let e=n,t=n;do(e.x<t.x||e.x===t.x&&e.y<t.y)&&(t=e),e=e.next;while(e!==n);return t}function zr(n,e,t,i,s,r,o,a){return(s-o)*(e-a)>=(n-o)*(r-a)&&(n-o)*(i-a)>=(t-o)*(e-a)&&(t-o)*(r-a)>=(s-o)*(i-a)}function wx(n,e){return n.next.i!==e.i&&n.prev.i!==e.i&&!Ax(n,e)&&(Jo(n,e)&&Jo(e,n)&&Rx(n,e)&&(Gt(n.prev,n,e.prev)||Gt(n,e.prev,e))||Jl(n,e)&&Gt(n.prev,n,n.next)>0&&Gt(e.prev,e,e.next)>0)}function Gt(n,e,t){return(e.y-n.y)*(t.x-e.x)-(e.x-n.x)*(t.y-e.y)}function Jl(n,e){return n.x===e.x&&n.y===e.y}function Rp(n,e,t,i){let s=hl(Gt(n,e,t)),r=hl(Gt(n,e,i)),o=hl(Gt(t,i,n)),a=hl(Gt(t,i,e));return!!(s!==r&&o!==a||s===0&&cl(n,t,e)||r===0&&cl(n,i,e)||o===0&&cl(t,n,i)||a===0&&cl(t,e,i))}function cl(n,e,t){return e.x<=Math.max(n.x,t.x)&&e.x>=Math.min(n.x,t.x)&&e.y<=Math.max(n.y,t.y)&&e.y>=Math.min(n.y,t.y)}function hl(n){return n>0?1:n<0?-1:0}function Ax(n,e){let t=n;do{if(t.i!==n.i&&t.next.i!==n.i&&t.i!==e.i&&t.next.i!==e.i&&Rp(t,t.next,n,e))return!0;t=t.next}while(t!==n);return!1}function Jo(n,e){return Gt(n.prev,n,n.next)<0?Gt(n,e,n.next)>=0&&Gt(n,n.prev,e)>=0:Gt(n,e,n.prev)<0||Gt(n,n.next,e)<0}function Rx(n,e){let t=n,i=!1,s=(n.x+e.x)/2,r=(n.y+e.y)/2;do t.y>r!=t.next.y>r&&t.next.y!==t.y&&s<(t.next.x-t.x)*(r-t.y)/(t.next.y-t.y)+t.x&&(i=!i),t=t.next;while(t!==n);return i}function Cp(n,e){let t=new iu(n.i,n.x,n.y),i=new iu(e.i,e.x,e.y),s=n.next,r=e.prev;return n.next=e,e.prev=n,t.next=s,s.prev=t,i.next=t,t.prev=i,r.next=i,i.prev=r,i}function Kd(n,e,t,i){let s=new iu(n,e,t);return i?(s.next=i.next,s.prev=i,i.next.prev=s,i.next=s):(s.prev=s,s.next=s),s}function Ko(n){n.next.prev=n.prev,n.prev.next=n.next,n.prevZ&&(n.prevZ.nextZ=n.nextZ),n.nextZ&&(n.nextZ.prevZ=n.prevZ)}function iu(n,e,t){this.i=n,this.x=e,this.y=t,this.prev=null,this.next=null,this.z=0,this.prevZ=null,this.nextZ=null,this.steiner=!1}function Cx(n,e,t,i){let s=0;for(let r=e,o=t-i;r<t;r+=i)s+=(n[o]-n[r])*(n[r+1]+n[o+1]),o=r;return s}var ms=class n{static area(e){let t=e.length,i=0;for(let s=t-1,r=0;r<t;s=r++)i+=e[s].x*e[r].y-e[r].x*e[s].y;return i*.5}static isClockWise(e){return n.area(e)<0}static triangulateShape(e,t){let i=[],s=[],r=[];$d(e),jd(i,e);let o=e.length;t.forEach($d);for(let l=0;l<t.length;l++)s.push(o),o+=t[l].length,jd(i,t[l]);let a=dx.triangulate(i,s);for(let l=0;l<a.length;l+=3)r.push(a.slice(l,l+3));return r}};function $d(n){let e=n.length;e>2&&n[e-1].equals(n[0])&&n.pop()}function jd(n,e){for(let t=0;t<e.length;t++)n.push(e[t].x),n.push(e[t].y)}var Ni=class n extends Ft{constructor(e=new Cn([new j(.5,.5),new j(-.5,.5),new j(-.5,-.5),new j(.5,-.5)]),t={}){super(),this.type="ExtrudeGeometry",this.parameters={shapes:e,options:t},e=Array.isArray(e)?e:[e];let i=this,s=[],r=[];for(let a=0,l=e.length;a<l;a++){let c=e[a];o(c)}this.setAttribute("position",new je(s,3)),this.setAttribute("uv",new je(r,2)),this.computeVertexNormals();function o(a){let l=[],c=t.curveSegments!==void 0?t.curveSegments:12,h=t.steps!==void 0?t.steps:1,u=t.depth!==void 0?t.depth:1,f=t.bevelEnabled!==void 0?t.bevelEnabled:!0,d=t.bevelThickness!==void 0?t.bevelThickness:.2,g=t.bevelSize!==void 0?t.bevelSize:d-.1,y=t.bevelOffset!==void 0?t.bevelOffset:0,p=t.bevelSegments!==void 0?t.bevelSegments:3,m=t.extrudePath,x=t.UVGenerator!==void 0?t.UVGenerator:Px,_,M=!1,D,P,A,F;m&&(_=m.getSpacedPoints(h),M=!0,f=!1,D=m.computeFrenetFrames(h,!1),P=new v,A=new v,F=new v),f||(p=0,d=0,g=0,y=0);let E=a.extractPoints(c),b=E.shape,L=E.holes;if(!ms.isClockWise(b)){b=b.reverse();for(let O=0,ye=L.length;O<ye;O++){let ee=L[O];ms.isClockWise(ee)&&(L[O]=ee.reverse())}}let V=ms.triangulateShape(b,L),T=b;for(let O=0,ye=L.length;O<ye;O++){let ee=L[O];b=b.concat(ee)}function N(O,ye,ee){return ye||console.error("THREE.ExtrudeGeometry: vec does not exist"),O.clone().addScaledVector(ye,ee)}let H=b.length,q=V.length;function Q(O,ye,ee){let de,te,Ue,we=O.x-ye.x,R=O.y-ye.y,S=ee.x-O.x,W=ee.y-O.y,ue=we*we+R*R,le=we*W-R*S;if(Math.abs(le)>Number.EPSILON){let re=Math.sqrt(ue),Ie=Math.sqrt(S*S+W*W),Se=ye.x-R/re,Ce=ye.y+we/re,Fe=ee.x-W/Ie,Je=ee.y+S/Ie,ce=((Fe-Se)*W-(Je-Ce)*S)/(we*W-R*S);de=Se+we*ce-O.x,te=Ce+R*ce-O.y;let lt=de*de+te*te;if(lt<=2)return new j(de,te);Ue=Math.sqrt(lt/2)}else{let re=!1;we>Number.EPSILON?S>Number.EPSILON&&(re=!0):we<-Number.EPSILON?S<-Number.EPSILON&&(re=!0):Math.sign(R)===Math.sign(W)&&(re=!0),re?(de=-R,te=we,Ue=Math.sqrt(ue)):(de=we,te=R,Ue=Math.sqrt(ue/2))}return new j(de/Ue,te/Ue)}let $=[];for(let O=0,ye=T.length,ee=ye-1,de=O+1;O<ye;O++,ee++,de++)ee===ye&&(ee=0),de===ye&&(de=0),$[O]=Q(T[O],T[ee],T[de]);let se=[],ae,pe=$.concat();for(let O=0,ye=L.length;O<ye;O++){let ee=L[O];ae=[];for(let de=0,te=ee.length,Ue=te-1,we=de+1;de<te;de++,Ue++,we++)Ue===te&&(Ue=0),we===te&&(we=0),ae[de]=Q(ee[de],ee[Ue],ee[we]);se.push(ae),pe=pe.concat(ae)}for(let O=0;O<p;O++){let ye=O/p,ee=d*Math.cos(ye*Math.PI/2),de=g*Math.sin(ye*Math.PI/2)+y;for(let te=0,Ue=T.length;te<Ue;te++){let we=N(T[te],$[te],de);Ae(we.x,we.y,-ee)}for(let te=0,Ue=L.length;te<Ue;te++){let we=L[te];ae=se[te];for(let R=0,S=we.length;R<S;R++){let W=N(we[R],ae[R],de);Ae(W.x,W.y,-ee)}}}let Z=g+y;for(let O=0;O<H;O++){let ye=f?N(b[O],pe[O],Z):b[O];M?(A.copy(D.normals[0]).multiplyScalar(ye.x),P.copy(D.binormals[0]).multiplyScalar(ye.y),F.copy(_[0]).add(A).add(P),Ae(F.x,F.y,F.z)):Ae(ye.x,ye.y,0)}for(let O=1;O<=h;O++)for(let ye=0;ye<H;ye++){let ee=f?N(b[ye],pe[ye],Z):b[ye];M?(A.copy(D.normals[O]).multiplyScalar(ee.x),P.copy(D.binormals[O]).multiplyScalar(ee.y),F.copy(_[O]).add(A).add(P),Ae(F.x,F.y,F.z)):Ae(ee.x,ee.y,u/h*O)}for(let O=p-1;O>=0;O--){let ye=O/p,ee=d*Math.cos(ye*Math.PI/2),de=g*Math.sin(ye*Math.PI/2)+y;for(let te=0,Ue=T.length;te<Ue;te++){let we=N(T[te],$[te],de);Ae(we.x,we.y,u+ee)}for(let te=0,Ue=L.length;te<Ue;te++){let we=L[te];ae=se[te];for(let R=0,S=we.length;R<S;R++){let W=N(we[R],ae[R],de);M?Ae(W.x,W.y+_[h-1].y,_[h-1].x+ee):Ae(W.x,W.y,u+ee)}}}ne(),Me();function ne(){let O=s.length/3;if(f){let ye=0,ee=H*ye;for(let de=0;de<q;de++){let te=V[de];Be(te[2]+ee,te[1]+ee,te[0]+ee)}ye=h+p*2,ee=H*ye;for(let de=0;de<q;de++){let te=V[de];Be(te[0]+ee,te[1]+ee,te[2]+ee)}}else{for(let ye=0;ye<q;ye++){let ee=V[ye];Be(ee[2],ee[1],ee[0])}for(let ye=0;ye<q;ye++){let ee=V[ye];Be(ee[0]+H*h,ee[1]+H*h,ee[2]+H*h)}}i.addGroup(O,s.length/3-O,0)}function Me(){let O=s.length/3,ye=0;Re(T,ye),ye+=T.length;for(let ee=0,de=L.length;ee<de;ee++){let te=L[ee];Re(te,ye),ye+=te.length}i.addGroup(O,s.length/3-O,1)}function Re(O,ye){let ee=O.length;for(;--ee>=0;){let de=ee,te=ee-1;te<0&&(te=O.length-1);for(let Ue=0,we=h+p*2;Ue<we;Ue++){let R=H*Ue,S=H*(Ue+1),W=ye+de+R,ue=ye+te+R,le=ye+te+S,re=ye+de+S;Xe(W,ue,le,re)}}}function Ae(O,ye,ee){l.push(O),l.push(ye),l.push(ee)}function Be(O,ye,ee){Le(O),Le(ye),Le(ee);let de=s.length/3,te=x.generateTopUV(i,s,de-3,de-2,de-1);qe(te[0]),qe(te[1]),qe(te[2])}function Xe(O,ye,ee,de){Le(O),Le(ye),Le(de),Le(ye),Le(ee),Le(de);let te=s.length/3,Ue=x.generateSideWallUV(i,s,te-6,te-3,te-2,te-1);qe(Ue[0]),qe(Ue[1]),qe(Ue[3]),qe(Ue[1]),qe(Ue[2]),qe(Ue[3])}function Le(O){s.push(l[O*3+0]),s.push(l[O*3+1]),s.push(l[O*3+2])}function qe(O){r.push(O.x),r.push(O.y)}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON(),t=this.parameters.shapes,i=this.parameters.options;return Ix(t,i,e)}static fromJSON(e,t){let i=[];for(let r=0,o=e.shapes.length;r<o;r++){let a=t[e.shapes[r]];i.push(a)}let s=e.options.extrudePath;return s!==void 0&&(e.options.extrudePath=new Ol[s.type]().fromJSON(s)),new n(i,e.options)}},Px={generateTopUV:function(n,e,t,i,s){let r=e[t*3],o=e[t*3+1],a=e[i*3],l=e[i*3+1],c=e[s*3],h=e[s*3+1];return[new j(r,o),new j(a,l),new j(c,h)]},generateSideWallUV:function(n,e,t,i,s,r){let o=e[t*3],a=e[t*3+1],l=e[t*3+2],c=e[i*3],h=e[i*3+1],u=e[i*3+2],f=e[s*3],d=e[s*3+1],g=e[s*3+2],y=e[r*3],p=e[r*3+1],m=e[r*3+2];return Math.abs(a-h)<Math.abs(o-c)?[new j(o,1-l),new j(c,1-u),new j(f,1-g),new j(y,1-m)]:[new j(a,1-l),new j(h,1-u),new j(d,1-g),new j(p,1-m)]}};function Ix(n,e,t){if(t.shapes=[],Array.isArray(n))for(let i=0,s=n.length;i<s;i++){let r=n[i];t.shapes.push(r.uuid)}else t.shapes.push(n.uuid);return t.options=Object.assign({},e),e.extrudePath!==void 0&&(t.options.extrudePath=e.extrudePath.toJSON()),t}var $o=class n extends tu{constructor(e=1,t=0){let i=[1,0,0,-1,0,0,0,1,0,0,-1,0,0,0,1,0,0,-1],s=[0,2,4,0,4,3,0,3,5,0,5,2,1,2,5,1,5,3,1,3,4,1,4,2];super(i,s,e,t),this.type="OctahedronGeometry",this.parameters={radius:e,detail:t}}static fromJSON(e){return new n(e.radius,e.detail)}},Fl=class n extends Ft{constructor(e=.5,t=1,i=32,s=1,r=0,o=Math.PI*2){super(),this.type="RingGeometry",this.parameters={innerRadius:e,outerRadius:t,thetaSegments:i,phiSegments:s,thetaStart:r,thetaLength:o},i=Math.max(3,i),s=Math.max(1,s);let a=[],l=[],c=[],h=[],u=e,f=(t-e)/s,d=new v,g=new j;for(let y=0;y<=s;y++){for(let p=0;p<=i;p++){let m=r+p/i*o;d.x=u*Math.cos(m),d.y=u*Math.sin(m),l.push(d.x,d.y,d.z),c.push(0,0,1),g.x=(d.x/t+1)/2,g.y=(d.y/t+1)/2,h.push(g.x,g.y)}u+=f}for(let y=0;y<s;y++){let p=y*(i+1);for(let m=0;m<i;m++){let x=m+p,_=x,M=x+i+1,D=x+i+2,P=x+1;a.push(_,M,P),a.push(M,D,P)}}this.setIndex(a),this.setAttribute("position",new je(l,3)),this.setAttribute("normal",new je(c,3)),this.setAttribute("uv",new je(h,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.innerRadius,e.outerRadius,e.thetaSegments,e.phiSegments,e.thetaStart,e.thetaLength)}},jo=class n extends Ft{constructor(e=new Cn([new j(0,.5),new j(-.5,-.5),new j(.5,-.5)]),t=12){super(),this.type="ShapeGeometry",this.parameters={shapes:e,curveSegments:t};let i=[],s=[],r=[],o=[],a=0,l=0;if(Array.isArray(e)===!1)c(e);else for(let h=0;h<e.length;h++)c(e[h]),this.addGroup(a,l,h),a+=l,l=0;this.setIndex(i),this.setAttribute("position",new je(s,3)),this.setAttribute("normal",new je(r,3)),this.setAttribute("uv",new je(o,2));function c(h){let u=s.length/3,f=h.extractPoints(t),d=f.shape,g=f.holes;ms.isClockWise(d)===!1&&(d=d.reverse());for(let p=0,m=g.length;p<m;p++){let x=g[p];ms.isClockWise(x)===!0&&(g[p]=x.reverse())}let y=ms.triangulateShape(d,g);for(let p=0,m=g.length;p<m;p++){let x=g[p];d=d.concat(x)}for(let p=0,m=d.length;p<m;p++){let x=d[p];s.push(x.x,x.y,0),r.push(0,0,1),o.push(x.x,x.y)}for(let p=0,m=y.length;p<m;p++){let x=y[p],_=x[0]+u,M=x[1]+u,D=x[2]+u;i.push(_,M,D),l+=3}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON(),t=this.parameters.shapes;return Lx(t,e)}static fromJSON(e,t){let i=[];for(let s=0,r=e.shapes.length;s<r;s++){let o=t[e.shapes[s]];i.push(o)}return new n(i,e.curveSegments)}};function Lx(n,e){if(e.shapes=[],Array.isArray(n))for(let t=0,i=n.length;t<i;t++){let s=n[t];e.shapes.push(s.uuid)}else e.shapes.push(n.uuid);return e}var Qe=class n extends Ft{constructor(e=1,t=32,i=16,s=0,r=Math.PI*2,o=0,a=Math.PI){super(),this.type="SphereGeometry",this.parameters={radius:e,widthSegments:t,heightSegments:i,phiStart:s,phiLength:r,thetaStart:o,thetaLength:a},t=Math.max(3,Math.floor(t)),i=Math.max(2,Math.floor(i));let l=Math.min(o+a,Math.PI),c=0,h=[],u=new v,f=new v,d=[],g=[],y=[],p=[];for(let m=0;m<=i;m++){let x=[],_=m/i,M=0;m===0&&o===0?M=.5/t:m===i&&l===Math.PI&&(M=-.5/t);for(let D=0;D<=t;D++){let P=D/t;u.x=-e*Math.cos(s+P*r)*Math.sin(o+_*a),u.y=e*Math.cos(o+_*a),u.z=e*Math.sin(s+P*r)*Math.sin(o+_*a),g.push(u.x,u.y,u.z),f.copy(u).normalize(),y.push(f.x,f.y,f.z),p.push(P+M,1-_),x.push(c++)}h.push(x)}for(let m=0;m<i;m++)for(let x=0;x<t;x++){let _=h[m][x+1],M=h[m][x],D=h[m+1][x],P=h[m+1][x+1];(m!==0||o>0)&&d.push(_,M,P),(m!==i-1||l<Math.PI)&&d.push(M,D,P)}this.setIndex(d),this.setAttribute("position",new je(g,3)),this.setAttribute("normal",new je(y,3)),this.setAttribute("uv",new je(p,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.widthSegments,e.heightSegments,e.phiStart,e.phiLength,e.thetaStart,e.thetaLength)}};var Pn=class n extends Ft{constructor(e=1,t=.4,i=12,s=48,r=Math.PI*2){super(),this.type="TorusGeometry",this.parameters={radius:e,tube:t,radialSegments:i,tubularSegments:s,arc:r},i=Math.floor(i),s=Math.floor(s);let o=[],a=[],l=[],c=[],h=new v,u=new v,f=new v;for(let d=0;d<=i;d++)for(let g=0;g<=s;g++){let y=g/s*r,p=d/i*Math.PI*2;u.x=(e+t*Math.cos(p))*Math.cos(y),u.y=(e+t*Math.cos(p))*Math.sin(y),u.z=t*Math.sin(p),a.push(u.x,u.y,u.z),h.x=e*Math.cos(y),h.y=e*Math.sin(y),f.subVectors(u,h).normalize(),l.push(f.x,f.y,f.z),c.push(g/s),c.push(d/i)}for(let d=1;d<=i;d++)for(let g=1;g<=s;g++){let y=(s+1)*d+g-1,p=(s+1)*(d-1)+g-1,m=(s+1)*(d-1)+g,x=(s+1)*d+g;o.push(y,p,x),o.push(p,m,x)}this.setIndex(o),this.setAttribute("position",new je(a,3)),this.setAttribute("normal",new je(l,3)),this.setAttribute("uv",new je(c,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.tube,e.radialSegments,e.tubularSegments,e.arc)}};var Yr=class n extends Ft{constructor(e=new Nl(new v(-1,-1,0),new v(-1,1,0),new v(1,1,0)),t=64,i=1,s=8,r=!1){super(),this.type="TubeGeometry",this.parameters={path:e,tubularSegments:t,radius:i,radialSegments:s,closed:r};let o=e.computeFrenetFrames(t,r);this.tangents=o.tangents,this.normals=o.normals,this.binormals=o.binormals;let a=new v,l=new v,c=new j,h=new v,u=[],f=[],d=[],g=[];y(),this.setIndex(g),this.setAttribute("position",new je(u,3)),this.setAttribute("normal",new je(f,3)),this.setAttribute("uv",new je(d,2));function y(){for(let _=0;_<t;_++)p(_);p(r===!1?t:0),x(),m()}function p(_){h=e.getPointAt(_/t,h);let M=o.normals[_],D=o.binormals[_];for(let P=0;P<=s;P++){let A=P/s*Math.PI*2,F=Math.sin(A),E=-Math.cos(A);l.x=E*M.x+F*D.x,l.y=E*M.y+F*D.y,l.z=E*M.z+F*D.z,l.normalize(),f.push(l.x,l.y,l.z),a.x=h.x+i*l.x,a.y=h.y+i*l.y,a.z=h.z+i*l.z,u.push(a.x,a.y,a.z)}}function m(){for(let _=1;_<=t;_++)for(let M=1;M<=s;M++){let D=(s+1)*(_-1)+(M-1),P=(s+1)*_+(M-1),A=(s+1)*_+M,F=(s+1)*(_-1)+M;g.push(D,P,F),g.push(P,A,F)}}function x(){for(let _=0;_<=t;_++)for(let M=0;M<=s;M++)c.x=_/t,c.y=M/s,d.push(c.x,c.y)}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON();return e.path=this.parameters.path.toJSON(),e}static fromJSON(e){return new n(new Ol[e.path.type]().fromJSON(e.path),e.tubularSegments,e.radius,e.radialSegments,e.closed)}};var kl=class extends Di{constructor(e){super(),this.isShadowMaterial=!0,this.type="ShadowMaterial",this.color=new ge(0),this.transparent=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.fog=e.fog,this}},Bl=class extends Qt{constructor(e){super(e),this.isRawShaderMaterial=!0,this.type="RawShaderMaterial"}},si=class extends Di{constructor(e){super(),this.isMeshStandardMaterial=!0,this.defines={STANDARD:""},this.type="MeshStandardMaterial",this.color=new ge(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new ge(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=mp,this.normalScale=new j(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.defines={STANDARD:""},this.color.copy(e.color),this.roughness=e.roughness,this.metalness=e.metalness,this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.emissive.copy(e.emissive),this.emissiveMap=e.emissiveMap,this.emissiveIntensity=e.emissiveIntensity,this.bumpMap=e.bumpMap,this.bumpScale=e.bumpScale,this.normalMap=e.normalMap,this.normalMapType=e.normalMapType,this.normalScale.copy(e.normalScale),this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.roughnessMap=e.roughnessMap,this.metalnessMap=e.metalnessMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapIntensity=e.envMapIntensity,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.flatShading=e.flatShading,this.fog=e.fog,this}},We=class extends si{constructor(e){super(),this.isMeshPhysicalMaterial=!0,this.defines={STANDARD:"",PHYSICAL:""},this.type="MeshPhysicalMaterial",this.anisotropyRotation=0,this.anisotropyMap=null,this.clearcoatMap=null,this.clearcoatRoughness=0,this.clearcoatRoughnessMap=null,this.clearcoatNormalScale=new j(1,1),this.clearcoatNormalMap=null,this.ior=1.5,Object.defineProperty(this,"reflectivity",{get:function(){return $t(2.5*(this.ior-1)/(this.ior+1),0,1)},set:function(t){this.ior=(1+.4*t)/(1-.4*t)}}),this.iridescenceMap=null,this.iridescenceIOR=1.3,this.iridescenceThicknessRange=[100,400],this.iridescenceThicknessMap=null,this.sheenColor=new ge(0),this.sheenColorMap=null,this.sheenRoughness=1,this.sheenRoughnessMap=null,this.transmissionMap=null,this.thickness=0,this.thicknessMap=null,this.attenuationDistance=1/0,this.attenuationColor=new ge(1,1,1),this.specularIntensity=1,this.specularIntensityMap=null,this.specularColor=new ge(1,1,1),this.specularColorMap=null,this._anisotropy=0,this._clearcoat=0,this._iridescence=0,this._sheen=0,this._transmission=0,this.setValues(e)}get anisotropy(){return this._anisotropy}set anisotropy(e){this._anisotropy>0!=e>0&&this.version++,this._anisotropy=e}get clearcoat(){return this._clearcoat}set clearcoat(e){this._clearcoat>0!=e>0&&this.version++,this._clearcoat=e}get iridescence(){return this._iridescence}set iridescence(e){this._iridescence>0!=e>0&&this.version++,this._iridescence=e}get sheen(){return this._sheen}set sheen(e){this._sheen>0!=e>0&&this.version++,this._sheen=e}get transmission(){return this._transmission}set transmission(e){this._transmission>0!=e>0&&this.version++,this._transmission=e}copy(e){return super.copy(e),this.defines={STANDARD:"",PHYSICAL:""},this.anisotropy=e.anisotropy,this.anisotropyRotation=e.anisotropyRotation,this.anisotropyMap=e.anisotropyMap,this.clearcoat=e.clearcoat,this.clearcoatMap=e.clearcoatMap,this.clearcoatRoughness=e.clearcoatRoughness,this.clearcoatRoughnessMap=e.clearcoatRoughnessMap,this.clearcoatNormalMap=e.clearcoatNormalMap,this.clearcoatNormalScale.copy(e.clearcoatNormalScale),this.ior=e.ior,this.iridescence=e.iridescence,this.iridescenceMap=e.iridescenceMap,this.iridescenceIOR=e.iridescenceIOR,this.iridescenceThicknessRange=[...e.iridescenceThicknessRange],this.iridescenceThicknessMap=e.iridescenceThicknessMap,this.sheen=e.sheen,this.sheenColor.copy(e.sheenColor),this.sheenColorMap=e.sheenColorMap,this.sheenRoughness=e.sheenRoughness,this.sheenRoughnessMap=e.sheenRoughnessMap,this.transmission=e.transmission,this.transmissionMap=e.transmissionMap,this.thickness=e.thickness,this.thicknessMap=e.thicknessMap,this.attenuationDistance=e.attenuationDistance,this.attenuationColor.copy(e.attenuationColor),this.specularIntensity=e.specularIntensity,this.specularIntensityMap=e.specularIntensityMap,this.specularColor.copy(e.specularColor),this.specularColorMap=e.specularColorMap,this}};function ul(n,e,t){return!n||!t&&n.constructor===e?n:typeof e.BYTES_PER_ELEMENT=="number"?new e(n):Array.prototype.slice.call(n)}function Dx(n){return ArrayBuffer.isView(n)&&!(n instanceof DataView)}var Zr=class{constructor(e,t,i,s){this.parameterPositions=e,this._cachedIndex=0,this.resultBuffer=s!==void 0?s:new t.constructor(i),this.sampleValues=t,this.valueSize=i,this.settings=null,this.DefaultSettings_={}}evaluate(e){let t=this.parameterPositions,i=this._cachedIndex,s=t[i],r=t[i-1];n:{e:{let o;t:{i:if(!(e<s)){for(let a=i+2;;){if(s===void 0){if(e<r)break i;return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}if(i===a)break;if(r=s,s=t[++i],e<s)break e}o=t.length;break t}if(!(e>=r)){let a=t[1];e<a&&(i=2,r=a);for(let l=i-2;;){if(r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(i===l)break;if(s=r,r=t[--i-1],e>=r)break e}o=i,i=0;break t}break n}for(;i<o;){let a=i+o>>>1;e<t[a]?o=a:i=a+1}if(s=t[i],r=t[i-1],r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(s===void 0)return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}this._cachedIndex=i,this.intervalChanged_(i,r,s)}return this.interpolate_(i,r,e,s)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(e){let t=this.resultBuffer,i=this.sampleValues,s=this.valueSize,r=e*s;for(let o=0;o!==s;++o)t[o]=i[r+o];return t}interpolate_(){throw new Error("call to abstract method")}intervalChanged_(){}},su=class extends Zr{constructor(e,t,i,s){super(e,t,i,s),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:td,endingEnd:td}}intervalChanged_(e,t,i){let s=this.parameterPositions,r=e-2,o=e+1,a=s[r],l=s[o];if(a===void 0)switch(this.getSettings_().endingStart){case nd:r=e,a=2*t-i;break;case id:r=s.length-2,a=t+s[r]-s[r+1];break;default:r=e,a=i}if(l===void 0)switch(this.getSettings_().endingEnd){case nd:o=e,l=2*i-t;break;case id:o=1,l=i+s[1]-s[0];break;default:o=e-1,l=t}let c=(i-t)*.5,h=this.valueSize;this._weightPrev=c/(t-a),this._weightNext=c/(l-i),this._offsetPrev=r*h,this._offsetNext=o*h}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,c=l-a,h=this._offsetPrev,u=this._offsetNext,f=this._weightPrev,d=this._weightNext,g=(i-t)/(s-t),y=g*g,p=y*g,m=-f*p+2*f*y-f*g,x=(1+f)*p+(-1.5-2*f)*y+(-.5+f)*g+1,_=(-1-d)*p+(1.5+d)*y+.5*g,M=d*p-d*y;for(let D=0;D!==a;++D)r[D]=m*o[h+D]+x*o[c+D]+_*o[l+D]+M*o[u+D];return r}},ru=class extends Zr{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,c=l-a,h=(i-t)/(s-t),u=1-h;for(let f=0;f!==a;++f)r[f]=o[c+f]*u+o[l+f]*h;return r}},ou=class extends Zr{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e){return this.copySampleValue_(e-1)}},yi=class{constructor(e,t,i,s){if(e===void 0)throw new Error("THREE.KeyframeTrack: track name is undefined");if(t===void 0||t.length===0)throw new Error("THREE.KeyframeTrack: no keyframes in track named "+e);this.name=e,this.times=ul(t,this.TimeBufferType),this.values=ul(i,this.ValueBufferType),this.setInterpolation(s||this.DefaultInterpolation)}static toJSON(e){let t=e.constructor,i;if(t.toJSON!==this.toJSON)i=t.toJSON(e);else{i={name:e.name,times:ul(e.times,Array),values:ul(e.values,Array)};let s=e.getInterpolation();s!==e.DefaultInterpolation&&(i.interpolation=s)}return i.type=e.ValueTypeName,i}InterpolantFactoryMethodDiscrete(e){return new ou(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodLinear(e){return new ru(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodSmooth(e){return new su(this.times,this.values,this.getValueSize(),e)}setInterpolation(e){let t;switch(e){case dl:t=this.InterpolantFactoryMethodDiscrete;break;case pl:t=this.InterpolantFactoryMethodLinear;break;case $c:t=this.InterpolantFactoryMethodSmooth;break}if(t===void 0){let i="unsupported interpolation for "+this.ValueTypeName+" keyframe track named "+this.name;if(this.createInterpolant===void 0)if(e!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw new Error(i);return console.warn("THREE.KeyframeTrack:",i),this}return this.createInterpolant=t,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return dl;case this.InterpolantFactoryMethodLinear:return pl;case this.InterpolantFactoryMethodSmooth:return $c}}getValueSize(){return this.values.length/this.times.length}shift(e){if(e!==0){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]+=e}return this}scale(e){if(e!==1){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]*=e}return this}trim(e,t){let i=this.times,s=i.length,r=0,o=s-1;for(;r!==s&&i[r]<e;)++r;for(;o!==-1&&i[o]>t;)--o;if(++o,r!==0||o!==s){r>=o&&(o=Math.max(o,1),r=o-1);let a=this.getValueSize();this.times=i.slice(r,o),this.values=this.values.slice(r*a,o*a)}return this}validate(){let e=!0,t=this.getValueSize();t-Math.floor(t)!==0&&(console.error("THREE.KeyframeTrack: Invalid value size in track.",this),e=!1);let i=this.times,s=this.values,r=i.length;r===0&&(console.error("THREE.KeyframeTrack: Track is empty.",this),e=!1);let o=null;for(let a=0;a!==r;a++){let l=i[a];if(typeof l=="number"&&isNaN(l)){console.error("THREE.KeyframeTrack: Time is not a valid number.",this,a,l),e=!1;break}if(o!==null&&o>l){console.error("THREE.KeyframeTrack: Out of order keys.",this,a,l,o),e=!1;break}o=l}if(s!==void 0&&Dx(s))for(let a=0,l=s.length;a!==l;++a){let c=s[a];if(isNaN(c)){console.error("THREE.KeyframeTrack: Value is not a valid number.",this,a,c),e=!1;break}}return e}optimize(){let e=this.times.slice(),t=this.values.slice(),i=this.getValueSize(),s=this.getInterpolation()===$c,r=e.length-1,o=1;for(let a=1;a<r;++a){let l=!1,c=e[a],h=e[a+1];if(c!==h&&(a!==1||c!==e[0]))if(s)l=!0;else{let u=a*i,f=u-i,d=u+i;for(let g=0;g!==i;++g){let y=t[u+g];if(y!==t[f+g]||y!==t[d+g]){l=!0;break}}}if(l){if(a!==o){e[o]=e[a];let u=a*i,f=o*i;for(let d=0;d!==i;++d)t[f+d]=t[u+d]}++o}}if(r>0){e[o]=e[r];for(let a=r*i,l=o*i,c=0;c!==i;++c)t[l+c]=t[a+c];++o}return o!==e.length?(this.times=e.slice(0,o),this.values=t.slice(0,o*i)):(this.times=e,this.values=t),this}clone(){let e=this.times.slice(),t=this.values.slice(),i=this.constructor,s=new i(this.name,e,t);return s.createInterpolant=this.createInterpolant,s}};yi.prototype.TimeBufferType=Float32Array;yi.prototype.ValueBufferType=Float32Array;yi.prototype.DefaultInterpolation=pl;var Qs=class extends yi{};Qs.prototype.ValueTypeName="bool";Qs.prototype.ValueBufferType=Array;Qs.prototype.DefaultInterpolation=dl;Qs.prototype.InterpolantFactoryMethodLinear=void 0;Qs.prototype.InterpolantFactoryMethodSmooth=void 0;var au=class extends yi{};au.prototype.ValueTypeName="color";var lu=class extends yi{};lu.prototype.ValueTypeName="number";var cu=class extends Zr{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=(i-t)/(s-t),c=e*a;for(let h=c+a;c!==h;c+=4)tn.slerpFlat(r,0,o,c-a,o,c,l);return r}},Qo=class extends yi{InterpolantFactoryMethodLinear(e){return new cu(this.times,this.values,this.getValueSize(),e)}};Qo.prototype.ValueTypeName="quaternion";Qo.prototype.DefaultInterpolation=pl;Qo.prototype.InterpolantFactoryMethodSmooth=void 0;var er=class extends yi{};er.prototype.ValueTypeName="string";er.prototype.ValueBufferType=Array;er.prototype.DefaultInterpolation=dl;er.prototype.InterpolantFactoryMethodLinear=void 0;er.prototype.InterpolantFactoryMethodSmooth=void 0;var hu=class extends yi{};hu.prototype.ValueTypeName="vector";var uu=class{constructor(e,t,i){let s=this,r=!1,o=0,a=0,l,c=[];this.onStart=void 0,this.onLoad=e,this.onProgress=t,this.onError=i,this.itemStart=function(h){a++,r===!1&&s.onStart!==void 0&&s.onStart(h,o,a),r=!0},this.itemEnd=function(h){o++,s.onProgress!==void 0&&s.onProgress(h,o,a),o===a&&(r=!1,s.onLoad!==void 0&&s.onLoad())},this.itemError=function(h){s.onError!==void 0&&s.onError(h)},this.resolveURL=function(h){return l?l(h):h},this.setURLModifier=function(h){return l=h,this},this.addHandler=function(h,u){return c.push(h,u),this},this.removeHandler=function(h){let u=c.indexOf(h);return u!==-1&&c.splice(u,2),this},this.getHandler=function(h){for(let u=0,f=c.length;u<f;u+=2){let d=c[u],g=c[u+1];if(d.global&&(d.lastIndex=0),d.test(h))return g}return null}}},Ux=new uu,fu=class{constructor(e){this.manager=e!==void 0?e:Ux,this.crossOrigin="anonymous",this.withCredentials=!1,this.path="",this.resourcePath="",this.requestHeader={}}load(){}loadAsync(e,t){let i=this;return new Promise(function(s,r){i.load(e,s,t,r)})}parse(){}setCrossOrigin(e){return this.crossOrigin=e,this}setWithCredentials(e){return this.withCredentials=e,this}setPath(e){return this.path=e,this}setResourcePath(e){return this.resourcePath=e,this}setRequestHeader(e){return this.requestHeader=e,this}};fu.DEFAULT_MATERIAL_NAME="__DEFAULT";var ea=class extends fn{constructor(e,t=1){super(),this.isLight=!0,this.type="Light",this.color=new ge(e),this.intensity=t}dispose(){}copy(e,t){return super.copy(e,t),this.color.copy(e.color),this.intensity=e.intensity,this}toJSON(e){let t=super.toJSON(e);return t.object.color=this.color.getHex(),t.object.intensity=this.intensity,this.groundColor!==void 0&&(t.object.groundColor=this.groundColor.getHex()),this.distance!==void 0&&(t.object.distance=this.distance),this.angle!==void 0&&(t.object.angle=this.angle),this.decay!==void 0&&(t.object.decay=this.decay),this.penumbra!==void 0&&(t.object.penumbra=this.penumbra),this.shadow!==void 0&&(t.object.shadow=this.shadow.toJSON()),t}},Hl=class extends ea{constructor(e,t,i){super(e,i),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy(fn.DEFAULT_UP),this.updateMatrix(),this.groundColor=new ge(t)}copy(e,t){return super.copy(e,t),this.groundColor.copy(e.groundColor),this}},Th=new yt,Qd=new v,ep=new v,Vl=class{constructor(e){this.camera=e,this.bias=0,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new j(512,512),this.map=null,this.mapPass=null,this.matrix=new yt,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new Wo,this._frameExtents=new j(1,1),this._viewportCount=1,this._viewports=[new Bt(0,0,1,1)]}getViewportCount(){return this._viewportCount}getFrustum(){return this._frustum}updateMatrices(e){let t=this.camera,i=this.matrix;Qd.setFromMatrixPosition(e.matrixWorld),t.position.copy(Qd),ep.setFromMatrixPosition(e.target.matrixWorld),t.lookAt(ep),t.updateMatrixWorld(),Th.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),this._frustum.setFromProjectionMatrix(Th),i.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),i.multiply(Th)}getViewport(e){return this._viewports[e]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(e){return this.camera=e.camera.clone(),this.bias=e.bias,this.radius=e.radius,this.mapSize.copy(e.mapSize),this}clone(){return new this.constructor().copy(this)}toJSON(){let e={};return this.bias!==0&&(e.bias=this.bias),this.normalBias!==0&&(e.normalBias=this.normalBias),this.radius!==1&&(e.radius=this.radius),(this.mapSize.x!==512||this.mapSize.y!==512)&&(e.mapSize=this.mapSize.toArray()),e.camera=this.camera.toJSON(!1).object,delete e.camera.matrix,e}};var tp=new yt,Do=new v,wh=new v,du=class extends Vl{constructor(){super(new yn(90,1,.5,500)),this.isPointLightShadow=!0,this._frameExtents=new j(4,2),this._viewportCount=6,this._viewports=[new Bt(2,1,1,1),new Bt(0,1,1,1),new Bt(3,1,1,1),new Bt(1,1,1,1),new Bt(3,0,1,1),new Bt(1,0,1,1)],this._cubeDirections=[new v(1,0,0),new v(-1,0,0),new v(0,0,1),new v(0,0,-1),new v(0,1,0),new v(0,-1,0)],this._cubeUps=[new v(0,1,0),new v(0,1,0),new v(0,1,0),new v(0,1,0),new v(0,0,1),new v(0,0,-1)]}updateMatrices(e,t=0){let i=this.camera,s=this.matrix,r=e.distance||i.far;r!==i.far&&(i.far=r,i.updateProjectionMatrix()),Do.setFromMatrixPosition(e.matrixWorld),i.position.copy(Do),wh.copy(i.position),wh.add(this._cubeDirections[t]),i.up.copy(this._cubeUps[t]),i.lookAt(wh),i.updateMatrixWorld(),s.makeTranslation(-Do.x,-Do.y,-Do.z),tp.multiplyMatrices(i.projectionMatrix,i.matrixWorldInverse),this._frustum.setFromProjectionMatrix(tp)}},tr=class extends ea{constructor(e,t,i=0,s=2){super(e,t),this.isPointLight=!0,this.type="PointLight",this.distance=i,this.decay=s,this.shadow=new du}get power(){return this.intensity*4*Math.PI}set power(e){this.intensity=e/(4*Math.PI)}dispose(){this.shadow.dispose()}copy(e,t){return super.copy(e,t),this.distance=e.distance,this.decay=e.decay,this.shadow=e.shadow.clone(),this}},pu=class extends Vl{constructor(){super(new Gr(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}},Jr=class extends ea{constructor(e,t){super(e,t),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy(fn.DEFAULT_UP),this.updateMatrix(),this.target=new fn,this.shadow=new pu}dispose(){this.shadow.dispose()}copy(e){return super.copy(e),this.target=e.target.clone(),this.shadow=e.shadow.clone(),this}};var Gl=class{constructor(e=!0){this.autoStart=e,this.startTime=0,this.oldTime=0,this.elapsedTime=0,this.running=!1}start(){this.startTime=np(),this.oldTime=this.startTime,this.elapsedTime=0,this.running=!0}stop(){this.getElapsedTime(),this.running=!1,this.autoStart=!1}getElapsedTime(){return this.getDelta(),this.elapsedTime}getDelta(){let e=0;if(this.autoStart&&!this.running)return this.start(),0;if(this.running){let t=np();e=(t-this.oldTime)/1e3,this.oldTime=t,this.elapsedTime+=e}return e}};function np(){return(typeof performance>"u"?Date:performance).now()}var Ru="\\[\\]\\.:\\/",Nx=new RegExp("["+Ru+"]","g"),Cu="[^"+Ru+"]",zx="[^"+Ru.replace("\\.","")+"]",Ox=/((?:WC+[\/:])*)/.source.replace("WC",Cu),Fx=/(WCOD+)?/.source.replace("WCOD",zx),kx=/(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC",Cu),Bx=/\.(WC+)(?:\[(.+)\])?/.source.replace("WC",Cu),Hx=new RegExp("^"+Ox+Fx+kx+Bx+"$"),Vx=["material","materials","bones","map"],mu=class{constructor(e,t,i){let s=i||kt.parseTrackName(t);this._targetGroup=e,this._bindings=e.subscribe_(t,s)}getValue(e,t){this.bind();let i=this._targetGroup.nCachedObjects_,s=this._bindings[i];s!==void 0&&s.getValue(e,t)}setValue(e,t){let i=this._bindings;for(let s=this._targetGroup.nCachedObjects_,r=i.length;s!==r;++s)i[s].setValue(e,t)}bind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].bind()}unbind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].unbind()}},kt=class n{constructor(e,t,i){this.path=t,this.parsedPath=i||n.parseTrackName(t),this.node=n.findNode(e,this.parsedPath.nodeName),this.rootNode=e,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(e,t,i){return e&&e.isAnimationObjectGroup?new n.Composite(e,t,i):new n(e,t,i)}static sanitizeNodeName(e){return e.replace(/\s/g,"_").replace(Nx,"")}static parseTrackName(e){let t=Hx.exec(e);if(t===null)throw new Error("PropertyBinding: Cannot parse trackName: "+e);let i={nodeName:t[2],objectName:t[3],objectIndex:t[4],propertyName:t[5],propertyIndex:t[6]},s=i.nodeName&&i.nodeName.lastIndexOf(".");if(s!==void 0&&s!==-1){let r=i.nodeName.substring(s+1);Vx.indexOf(r)!==-1&&(i.nodeName=i.nodeName.substring(0,s),i.objectName=r)}if(i.propertyName===null||i.propertyName.length===0)throw new Error("PropertyBinding: can not parse propertyName from trackName: "+e);return i}static findNode(e,t){if(t===void 0||t===""||t==="."||t===-1||t===e.name||t===e.uuid)return e;if(e.skeleton){let i=e.skeleton.getBoneByName(t);if(i!==void 0)return i}if(e.children){let i=function(r){for(let o=0;o<r.length;o++){let a=r[o];if(a.name===t||a.uuid===t)return a;let l=i(a.children);if(l)return l}return null},s=i(e.children);if(s)return s}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(e,t){e[t]=this.targetObject[this.propertyName]}_getValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)e[t++]=i[s]}_getValue_arrayElement(e,t){e[t]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(e,t){this.resolvedProperty.toArray(e,t)}_setValue_direct(e,t){this.targetObject[this.propertyName]=e[t]}_setValue_direct_setNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++]}_setValue_array_setNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(e,t){this.resolvedProperty[this.propertyIndex]=e[t]}_setValue_arrayElement_setNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(e,t){this.resolvedProperty.fromArray(e,t)}_setValue_fromArray_setNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(e,t){this.bind(),this.getValue(e,t)}_setValue_unbound(e,t){this.bind(),this.setValue(e,t)}bind(){let e=this.node,t=this.parsedPath,i=t.objectName,s=t.propertyName,r=t.propertyIndex;if(e||(e=n.findNode(this.rootNode,t.nodeName),this.node=e),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!e){console.warn("THREE.PropertyBinding: No target node found for track: "+this.path+".");return}if(i){let c=t.objectIndex;switch(i){case"materials":if(!e.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.materials){console.error("THREE.PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.",this);return}e=e.material.materials;break;case"bones":if(!e.skeleton){console.error("THREE.PropertyBinding: Can not bind to bones as node does not have a skeleton.",this);return}e=e.skeleton.bones;for(let h=0;h<e.length;h++)if(e[h].name===c){c=h;break}break;case"map":if("map"in e){e=e.map;break}if(!e.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.map){console.error("THREE.PropertyBinding: Can not bind to material.map as node.material does not have a map.",this);return}e=e.material.map;break;default:if(e[i]===void 0){console.error("THREE.PropertyBinding: Can not bind to objectName of node undefined.",this);return}e=e[i]}if(c!==void 0){if(e[c]===void 0){console.error("THREE.PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.",this,e);return}e=e[c]}}let o=e[s];if(o===void 0){let c=t.nodeName;console.error("THREE.PropertyBinding: Trying to update property for track: "+c+"."+s+" but it wasn't found.",e);return}let a=this.Versioning.None;this.targetObject=e,e.needsUpdate!==void 0?a=this.Versioning.NeedsUpdate:e.matrixWorldNeedsUpdate!==void 0&&(a=this.Versioning.MatrixWorldNeedsUpdate);let l=this.BindingType.Direct;if(r!==void 0){if(s==="morphTargetInfluences"){if(!e.geometry){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.",this);return}if(!e.geometry.morphAttributes){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.",this);return}e.morphTargetDictionary[r]!==void 0&&(r=e.morphTargetDictionary[r])}l=this.BindingType.ArrayElement,this.resolvedProperty=o,this.propertyIndex=r}else o.fromArray!==void 0&&o.toArray!==void 0?(l=this.BindingType.HasFromToArray,this.resolvedProperty=o):Array.isArray(o)?(l=this.BindingType.EntireArray,this.resolvedProperty=o):this.propertyName=s;this.getValue=this.GetterByBindingType[l],this.setValue=this.SetterByBindingTypeAndVersioning[l][a]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};kt.Composite=mu;kt.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3};kt.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2};kt.prototype.GetterByBindingType=[kt.prototype._getValue_direct,kt.prototype._getValue_array,kt.prototype._getValue_arrayElement,kt.prototype._getValue_toArray];kt.prototype.SetterByBindingTypeAndVersioning=[[kt.prototype._setValue_direct,kt.prototype._setValue_direct_setNeedsUpdate,kt.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[kt.prototype._setValue_array,kt.prototype._setValue_array_setNeedsUpdate,kt.prototype._setValue_array_setMatrixWorldNeedsUpdate],[kt.prototype._setValue_arrayElement,kt.prototype._setValue_arrayElement_setNeedsUpdate,kt.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[kt.prototype._setValue_fromArray,kt.prototype._setValue_fromArray_setNeedsUpdate,kt.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var uM=new Float32Array(1);var Wl=class{constructor(e,t,i=0,s=1/0){this.ray=new Zs(e,t),this.near=i,this.far=s,this.camera=null,this.layers=new Go,this.params={Mesh:{},Line:{threshold:1},LOD:{},Points:{threshold:1},Sprite:{}}}set(e,t){this.ray.set(e,t)}setFromCamera(e,t){t.isPerspectiveCamera?(this.ray.origin.setFromMatrixPosition(t.matrixWorld),this.ray.direction.set(e.x,e.y,.5).unproject(t).sub(this.ray.origin).normalize(),this.camera=t):t.isOrthographicCamera?(this.ray.origin.set(e.x,e.y,(t.near+t.far)/(t.near-t.far)).unproject(t),this.ray.direction.set(0,0,-1).transformDirection(t.matrixWorld),this.camera=t):console.error("THREE.Raycaster: Unsupported camera type: "+t.type)}intersectObject(e,t=!0,i=[]){return gu(e,this,i,t),i.sort(ip),i}intersectObjects(e,t=!0,i=[]){for(let s=0,r=e.length;s<r;s++)gu(e[s],this,i,t);return i.sort(ip),i}};function ip(n,e){return n.distance-e.distance}function gu(n,e,t,i){if(n.layers.test(e.layers)&&n.raycast(e,t),i===!0){let s=n.children;for(let r=0,o=s.length;r<o;r++)gu(s[r],e,t,!0)}}var _i=class{constructor(e=1,t=0,i=0){return this.radius=e,this.phi=t,this.theta=i,this}set(e,t,i){return this.radius=e,this.phi=t,this.theta=i,this}copy(e){return this.radius=e.radius,this.phi=e.phi,this.theta=e.theta,this}makeSafe(){return this.phi=Math.max(1e-6,Math.min(Math.PI-1e-6,this.phi)),this}setFromVector3(e){return this.setFromCartesianCoords(e.x,e.y,e.z)}setFromCartesianCoords(e,t,i){return this.radius=Math.sqrt(e*e+t*t+i*i),this.radius===0?(this.theta=0,this.phi=0):(this.theta=Math.atan2(e,i),this.phi=Math.acos($t(t/this.radius,-1,1))),this}clone(){return new this.constructor().copy(this)}};typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:yu}}));typeof window<"u"&&(window.__THREE__?console.warn("WARNING: Multiple instances of Three.js being imported."):window.__THREE__=yu);var Pp={type:"change"},Pu={type:"start"},Ip={type:"end"},Kl=new Zs,Lp=new Bn,Wx=Math.cos(70*Yl.DEG2RAD),$l=class extends Ii{constructor(e,t){super(),this.object=e,this.domElement=t,this.domElement.style.touchAction="none",this.enabled=!0,this.target=new v,this.cursor=new v,this.minDistance=0,this.maxDistance=1/0,this.minZoom=0,this.maxZoom=1/0,this.minTargetRadius=0,this.maxTargetRadius=1/0,this.minPolarAngle=0,this.maxPolarAngle=Math.PI,this.minAzimuthAngle=-1/0,this.maxAzimuthAngle=1/0,this.enableDamping=!1,this.dampingFactor=.05,this.enableZoom=!0,this.zoomSpeed=1,this.enableRotate=!0,this.rotateSpeed=1,this.enablePan=!0,this.panSpeed=1,this.screenSpacePanning=!0,this.keyPanSpeed=7,this.zoomToCursor=!1,this.autoRotate=!1,this.autoRotateSpeed=2,this.keys={LEFT:"ArrowLeft",UP:"ArrowUp",RIGHT:"ArrowRight",BOTTOM:"ArrowDown"},this.mouseButtons={LEFT:nr.ROTATE,MIDDLE:nr.DOLLY,RIGHT:nr.PAN},this.touches={ONE:ir.ROTATE,TWO:ir.DOLLY_PAN},this.target0=this.target.clone(),this.position0=this.object.position.clone(),this.zoom0=this.object.zoom,this._domElementKeyEvents=null,this.getPolarAngle=function(){return a.phi},this.getAzimuthalAngle=function(){return a.theta},this.getDistance=function(){return this.object.position.distanceTo(this.target)},this.listenToKeyEvents=function(z){z.addEventListener("keydown",re),this._domElementKeyEvents=z},this.stopListenToKeyEvents=function(){this._domElementKeyEvents.removeEventListener("keydown",re),this._domElementKeyEvents=null},this.saveState=function(){i.target0.copy(i.target),i.position0.copy(i.object.position),i.zoom0=i.object.zoom},this.reset=function(){i.target.copy(i.target0),i.object.position.copy(i.position0),i.object.zoom=i.zoom0,i.object.updateProjectionMatrix(),i.dispatchEvent(Pp),i.update(),r=s.NONE},this.update=function(){let z=new v,he=new tn().setFromUnitVectors(e.up,new v(0,1,0)),be=he.clone().invert(),me=new v,Ne=new tn,ct=new v,dt=2*Math.PI;return function(xe=null){let B=i.object.position;z.copy(B).sub(i.target),z.applyQuaternion(he),a.setFromVector3(z),i.autoRotate&&r===s.NONE&&L(E(xe)),i.enableDamping?(a.theta+=l.theta*i.dampingFactor,a.phi+=l.phi*i.dampingFactor):(a.theta+=l.theta,a.phi+=l.phi);let _e=i.minAzimuthAngle,ve=i.maxAzimuthAngle;isFinite(_e)&&isFinite(ve)&&(_e<-Math.PI?_e+=dt:_e>Math.PI&&(_e-=dt),ve<-Math.PI?ve+=dt:ve>Math.PI&&(ve-=dt),_e<=ve?a.theta=Math.max(_e,Math.min(ve,a.theta)):a.theta=a.theta>(_e+ve)/2?Math.max(_e,a.theta):Math.min(ve,a.theta)),a.phi=Math.max(i.minPolarAngle,Math.min(i.maxPolarAngle,a.phi)),a.makeSafe(),i.enableDamping===!0?i.target.addScaledVector(h,i.dampingFactor):i.target.add(h),i.target.sub(i.cursor),i.target.clampLength(i.minTargetRadius,i.maxTargetRadius),i.target.add(i.cursor),i.zoomToCursor&&P||i.object.isOrthographicCamera?a.radius=$(a.radius):a.radius=$(a.radius*c),z.setFromSpherical(a),z.applyQuaternion(be),B.copy(i.target).add(z),i.object.lookAt(i.target),i.enableDamping===!0?(l.theta*=1-i.dampingFactor,l.phi*=1-i.dampingFactor,h.multiplyScalar(1-i.dampingFactor)):(l.set(0,0,0),h.set(0,0,0));let ke=!1;if(i.zoomToCursor&&P){let ze=null;if(i.object.isPerspectiveCamera){let mt=z.length();ze=$(mt*c);let xt=mt-ze;i.object.position.addScaledVector(M,xt),i.object.updateMatrixWorld()}else if(i.object.isOrthographicCamera){let mt=new v(D.x,D.y,0);mt.unproject(i.object),i.object.zoom=Math.max(i.minZoom,Math.min(i.maxZoom,i.object.zoom/c)),i.object.updateProjectionMatrix(),ke=!0;let xt=new v(D.x,D.y,0);xt.unproject(i.object),i.object.position.sub(xt).add(mt),i.object.updateMatrixWorld(),ze=z.length()}else console.warn("WARNING: OrbitControls.js encountered an unknown camera type - zoom to cursor disabled."),i.zoomToCursor=!1;ze!==null&&(this.screenSpacePanning?i.target.set(0,0,-1).transformDirection(i.object.matrix).multiplyScalar(ze).add(i.object.position):(Kl.origin.copy(i.object.position),Kl.direction.set(0,0,-1).transformDirection(i.object.matrix),Math.abs(i.object.up.dot(Kl.direction))<Wx?e.lookAt(i.target):(Lp.setFromNormalAndCoplanarPoint(i.object.up,i.target),Kl.intersectPlane(Lp,i.target))))}else i.object.isOrthographicCamera&&(i.object.zoom=Math.max(i.minZoom,Math.min(i.maxZoom,i.object.zoom/c)),i.object.updateProjectionMatrix(),ke=!0);return c=1,P=!1,ke||me.distanceToSquared(i.object.position)>o||8*(1-Ne.dot(i.object.quaternion))>o||ct.distanceToSquared(i.target)>0?(i.dispatchEvent(Pp),me.copy(i.object.position),Ne.copy(i.object.quaternion),ct.copy(i.target),!0):!1}}(),this.dispose=function(){i.domElement.removeEventListener("contextmenu",Ce),i.domElement.removeEventListener("pointerdown",we),i.domElement.removeEventListener("pointercancel",S),i.domElement.removeEventListener("wheel",le),i.domElement.removeEventListener("pointermove",R),i.domElement.removeEventListener("pointerup",S),i._domElementKeyEvents!==null&&(i._domElementKeyEvents.removeEventListener("keydown",re),i._domElementKeyEvents=null)};let i=this,s={NONE:-1,ROTATE:0,DOLLY:1,PAN:2,TOUCH_ROTATE:3,TOUCH_PAN:4,TOUCH_DOLLY_PAN:5,TOUCH_DOLLY_ROTATE:6},r=s.NONE,o=1e-6,a=new _i,l=new _i,c=1,h=new v,u=new j,f=new j,d=new j,g=new j,y=new j,p=new j,m=new j,x=new j,_=new j,M=new v,D=new j,P=!1,A=[],F={};function E(z){return z!==null?2*Math.PI/60*i.autoRotateSpeed*z:2*Math.PI/60/60*i.autoRotateSpeed}function b(z){let he=Math.abs(z)/(100*(window.devicePixelRatio|0));return Math.pow(.95,i.zoomSpeed*he)}function L(z){l.theta-=z}function I(z){l.phi-=z}let V=function(){let z=new v;return function(be,me){z.setFromMatrixColumn(me,0),z.multiplyScalar(-be),h.add(z)}}(),T=function(){let z=new v;return function(be,me){i.screenSpacePanning===!0?z.setFromMatrixColumn(me,1):(z.setFromMatrixColumn(me,0),z.crossVectors(i.object.up,z)),z.multiplyScalar(be),h.add(z)}}(),N=function(){let z=new v;return function(be,me){let Ne=i.domElement;if(i.object.isPerspectiveCamera){let ct=i.object.position;z.copy(ct).sub(i.target);let dt=z.length();dt*=Math.tan(i.object.fov/2*Math.PI/180),V(2*be*dt/Ne.clientHeight,i.object.matrix),T(2*me*dt/Ne.clientHeight,i.object.matrix)}else i.object.isOrthographicCamera?(V(be*(i.object.right-i.object.left)/i.object.zoom/Ne.clientWidth,i.object.matrix),T(me*(i.object.top-i.object.bottom)/i.object.zoom/Ne.clientHeight,i.object.matrix)):(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - pan disabled."),i.enablePan=!1)}}();function H(z){i.object.isPerspectiveCamera||i.object.isOrthographicCamera?c/=z:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),i.enableZoom=!1)}function q(z){i.object.isPerspectiveCamera||i.object.isOrthographicCamera?c*=z:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),i.enableZoom=!1)}function Q(z,he){if(!i.zoomToCursor)return;P=!0;let be=i.domElement.getBoundingClientRect(),me=z-be.left,Ne=he-be.top,ct=be.width,dt=be.height;D.x=me/ct*2-1,D.y=-(Ne/dt)*2+1,M.set(D.x,D.y,1).unproject(i.object).sub(i.object.position).normalize()}function $(z){return Math.max(i.minDistance,Math.min(i.maxDistance,z))}function se(z){u.set(z.clientX,z.clientY)}function ae(z){Q(z.clientX,z.clientX),m.set(z.clientX,z.clientY)}function pe(z){g.set(z.clientX,z.clientY)}function Z(z){f.set(z.clientX,z.clientY),d.subVectors(f,u).multiplyScalar(i.rotateSpeed);let he=i.domElement;L(2*Math.PI*d.x/he.clientHeight),I(2*Math.PI*d.y/he.clientHeight),u.copy(f),i.update()}function ne(z){x.set(z.clientX,z.clientY),_.subVectors(x,m),_.y>0?H(b(_.y)):_.y<0&&q(b(_.y)),m.copy(x),i.update()}function Me(z){y.set(z.clientX,z.clientY),p.subVectors(y,g).multiplyScalar(i.panSpeed),N(p.x,p.y),g.copy(y),i.update()}function Re(z){Q(z.clientX,z.clientY),z.deltaY<0?q(b(z.deltaY)):z.deltaY>0&&H(b(z.deltaY)),i.update()}function Ae(z){let he=!1;switch(z.code){case i.keys.UP:z.ctrlKey||z.metaKey||z.shiftKey?I(2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):N(0,i.keyPanSpeed),he=!0;break;case i.keys.BOTTOM:z.ctrlKey||z.metaKey||z.shiftKey?I(-2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):N(0,-i.keyPanSpeed),he=!0;break;case i.keys.LEFT:z.ctrlKey||z.metaKey||z.shiftKey?L(2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):N(i.keyPanSpeed,0),he=!0;break;case i.keys.RIGHT:z.ctrlKey||z.metaKey||z.shiftKey?L(-2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):N(-i.keyPanSpeed,0),he=!0;break}he&&(z.preventDefault(),i.update())}function Be(z){if(A.length===1)u.set(z.pageX,z.pageY);else{let he=lt(z),be=.5*(z.pageX+he.x),me=.5*(z.pageY+he.y);u.set(be,me)}}function Xe(z){if(A.length===1)g.set(z.pageX,z.pageY);else{let he=lt(z),be=.5*(z.pageX+he.x),me=.5*(z.pageY+he.y);g.set(be,me)}}function Le(z){let he=lt(z),be=z.pageX-he.x,me=z.pageY-he.y,Ne=Math.sqrt(be*be+me*me);m.set(0,Ne)}function qe(z){i.enableZoom&&Le(z),i.enablePan&&Xe(z)}function O(z){i.enableZoom&&Le(z),i.enableRotate&&Be(z)}function ye(z){if(A.length==1)f.set(z.pageX,z.pageY);else{let be=lt(z),me=.5*(z.pageX+be.x),Ne=.5*(z.pageY+be.y);f.set(me,Ne)}d.subVectors(f,u).multiplyScalar(i.rotateSpeed);let he=i.domElement;L(2*Math.PI*d.x/he.clientHeight),I(2*Math.PI*d.y/he.clientHeight),u.copy(f)}function ee(z){if(A.length===1)y.set(z.pageX,z.pageY);else{let he=lt(z),be=.5*(z.pageX+he.x),me=.5*(z.pageY+he.y);y.set(be,me)}p.subVectors(y,g).multiplyScalar(i.panSpeed),N(p.x,p.y),g.copy(y)}function de(z){let he=lt(z),be=z.pageX-he.x,me=z.pageY-he.y,Ne=Math.sqrt(be*be+me*me);x.set(0,Ne),_.set(0,Math.pow(x.y/m.y,i.zoomSpeed)),H(_.y),m.copy(x);let ct=(z.pageX+he.x)*.5,dt=(z.pageY+he.y)*.5;Q(ct,dt)}function te(z){i.enableZoom&&de(z),i.enablePan&&ee(z)}function Ue(z){i.enableZoom&&de(z),i.enableRotate&&ye(z)}function we(z){i.enabled!==!1&&(A.length===0&&(i.domElement.setPointerCapture(z.pointerId),i.domElement.addEventListener("pointermove",R),i.domElement.addEventListener("pointerup",S)),Fe(z),z.pointerType==="touch"?Ie(z):W(z))}function R(z){i.enabled!==!1&&(z.pointerType==="touch"?Se(z):ue(z))}function S(z){Je(z),A.length===0&&(i.domElement.releasePointerCapture(z.pointerId),i.domElement.removeEventListener("pointermove",R),i.domElement.removeEventListener("pointerup",S)),i.dispatchEvent(Ip),r=s.NONE}function W(z){let he;switch(z.button){case 0:he=i.mouseButtons.LEFT;break;case 1:he=i.mouseButtons.MIDDLE;break;case 2:he=i.mouseButtons.RIGHT;break;default:he=-1}switch(he){case nr.DOLLY:if(i.enableZoom===!1)return;ae(z),r=s.DOLLY;break;case nr.ROTATE:if(z.ctrlKey||z.metaKey||z.shiftKey){if(i.enablePan===!1)return;pe(z),r=s.PAN}else{if(i.enableRotate===!1)return;se(z),r=s.ROTATE}break;case nr.PAN:if(z.ctrlKey||z.metaKey||z.shiftKey){if(i.enableRotate===!1)return;se(z),r=s.ROTATE}else{if(i.enablePan===!1)return;pe(z),r=s.PAN}break;default:r=s.NONE}r!==s.NONE&&i.dispatchEvent(Pu)}function ue(z){switch(r){case s.ROTATE:if(i.enableRotate===!1)return;Z(z);break;case s.DOLLY:if(i.enableZoom===!1)return;ne(z);break;case s.PAN:if(i.enablePan===!1)return;Me(z);break}}function le(z){i.enabled===!1||i.enableZoom===!1||r!==s.NONE||(z.preventDefault(),i.dispatchEvent(Pu),Re(z),i.dispatchEvent(Ip))}function re(z){i.enabled===!1||i.enablePan===!1||Ae(z)}function Ie(z){switch(ce(z),A.length){case 1:switch(i.touches.ONE){case ir.ROTATE:if(i.enableRotate===!1)return;Be(z),r=s.TOUCH_ROTATE;break;case ir.PAN:if(i.enablePan===!1)return;Xe(z),r=s.TOUCH_PAN;break;default:r=s.NONE}break;case 2:switch(i.touches.TWO){case ir.DOLLY_PAN:if(i.enableZoom===!1&&i.enablePan===!1)return;qe(z),r=s.TOUCH_DOLLY_PAN;break;case ir.DOLLY_ROTATE:if(i.enableZoom===!1&&i.enableRotate===!1)return;O(z),r=s.TOUCH_DOLLY_ROTATE;break;default:r=s.NONE}break;default:r=s.NONE}r!==s.NONE&&i.dispatchEvent(Pu)}function Se(z){switch(ce(z),r){case s.TOUCH_ROTATE:if(i.enableRotate===!1)return;ye(z),i.update();break;case s.TOUCH_PAN:if(i.enablePan===!1)return;ee(z),i.update();break;case s.TOUCH_DOLLY_PAN:if(i.enableZoom===!1&&i.enablePan===!1)return;te(z),i.update();break;case s.TOUCH_DOLLY_ROTATE:if(i.enableZoom===!1&&i.enableRotate===!1)return;Ue(z),i.update();break;default:r=s.NONE}}function Ce(z){i.enabled!==!1&&z.preventDefault()}function Fe(z){A.push(z.pointerId)}function Je(z){delete F[z.pointerId];for(let he=0;he<A.length;he++)if(A[he]==z.pointerId){A.splice(he,1);return}}function ce(z){let he=F[z.pointerId];he===void 0&&(he=new j,F[z.pointerId]=he),he.set(z.pageX,z.pageY)}function lt(z){let he=z.pointerId===A[0]?A[1]:A[0];return F[he]}i.domElement.addEventListener("contextmenu",Ce),i.domElement.addEventListener("pointerdown",we),i.domElement.addEventListener("pointercancel",S),i.domElement.addEventListener("wheel",le,{passive:!1}),this.update()}};var na=new v;function ri(n,e,t,i,s,r){let o=2*Math.PI*s/4,a=Math.max(r-2*s,0),l=Math.PI/4;na.copy(e),na[i]=0,na.normalize();let c=.5*o/(o+a),h=1-na.angleTo(n)/l;return Math.sign(na[t])===1?h*c:a/(o+a)+c+c*(1-h)}var Ze=class extends ni{constructor(e=1,t=1,i=1,s=2,r=.1){if(s=s*2+1,r=Math.min(e/2,t/2,i/2,r),super(1,1,1,s,s,s),s===1)return;let o=this.toNonIndexed();this.index=null,this.attributes.position=o.attributes.position,this.attributes.normal=o.attributes.normal,this.attributes.uv=o.attributes.uv;let a=new v,l=new v,c=new v(e,t,i).divideScalar(2).subScalar(r),h=this.attributes.position.array,u=this.attributes.normal.array,f=this.attributes.uv.array,d=h.length/6,g=new v,y=.5/s;for(let p=0,m=0;p<h.length;p+=3,m+=2)switch(a.fromArray(h,p),l.copy(a),l.x-=Math.sign(l.x)*y,l.y-=Math.sign(l.y)*y,l.z-=Math.sign(l.z)*y,l.normalize(),h[p+0]=c.x*Math.sign(a.x)+l.x*r,h[p+1]=c.y*Math.sign(a.y)+l.y*r,h[p+2]=c.z*Math.sign(a.z)+l.z*r,u[p+0]=l.x,u[p+1]=l.y,u[p+2]=l.z,Math.floor(p/d)){case 0:g.set(1,0,0),f[m+0]=ri(g,l,"z","y",r,i),f[m+1]=1-ri(g,l,"y","z",r,t);break;case 1:g.set(-1,0,0),f[m+0]=1-ri(g,l,"z","y",r,i),f[m+1]=1-ri(g,l,"y","z",r,t);break;case 2:g.set(0,1,0),f[m+0]=1-ri(g,l,"x","z",r,e),f[m+1]=ri(g,l,"z","x",r,i);break;case 3:g.set(0,-1,0),f[m+0]=1-ri(g,l,"x","z",r,e),f[m+1]=1-ri(g,l,"z","x",r,i);break;case 4:g.set(0,0,1),f[m+0]=1-ri(g,l,"x","y",r,e),f[m+1]=1-ri(g,l,"y","x",r,t);break;case 5:g.set(0,0,-1),f[m+0]=ri(g,l,"x","y",r,e),f[m+1]=1-ri(g,l,"y","x",r,t);break}}};var jl=class extends Xr{constructor(e=null){super();let t=new ni;t.deleteAttribute("uv");let i=new si({side:en}),s=new si,r=5;e!==null&&e._useLegacyLights===!1&&(r=900);let o=new tr(16777215,r,28,2);o.position.set(.418,16.199,.3),this.add(o);let a=new nt(t,i);a.position.set(-.757,13.219,.717),a.scale.set(31.713,28.305,28.591),this.add(a);let l=new nt(t,s);l.position.set(-10.906,2.009,1.846),l.rotation.set(0,-.195,0),l.scale.set(2.328,7.905,4.651),this.add(l);let c=new nt(t,s);c.position.set(-5.607,-.754,-.758),c.rotation.set(0,.994,0),c.scale.set(1.97,1.534,3.955),this.add(c);let h=new nt(t,s);h.position.set(6.167,.857,7.803),h.rotation.set(0,.561,0),h.scale.set(3.927,6.285,3.687),this.add(h);let u=new nt(t,s);u.position.set(-2.017,.018,6.124),u.rotation.set(0,.333,0),u.scale.set(2.002,4.566,2.064),this.add(u);let f=new nt(t,s);f.position.set(2.291,-.756,-2.621),f.rotation.set(0,-.286,0),f.scale.set(1.546,1.552,1.496),this.add(f);let d=new nt(t,s);d.position.set(-2.193,-.369,-5.547),d.rotation.set(0,.516,0),d.scale.set(3.875,3.487,2.986),this.add(d);let g=new nt(t,$r(50));g.position.set(-16.116,14.37,8.208),g.scale.set(.1,2.428,2.739),this.add(g);let y=new nt(t,$r(50));y.position.set(-16.109,18.021,-8.207),y.scale.set(.1,2.425,2.751),this.add(y);let p=new nt(t,$r(17));p.position.set(14.904,12.198,-1.832),p.scale.set(.15,4.265,6.331),this.add(p);let m=new nt(t,$r(43));m.position.set(-.462,8.89,14.52),m.scale.set(4.38,5.441,.088),this.add(m);let x=new nt(t,$r(20));x.position.set(3.235,11.486,-12.541),x.scale.set(2.5,2,.1),this.add(x);let _=new nt(t,$r(100));_.position.set(0,20,0),_.scale.set(1,.1,1),this.add(_)}dispose(){let e=new Set;this.traverse(t=>{t.isMesh&&(e.add(t.geometry),e.add(t.material))});for(let t of e)t.dispose()}};function $r(n){let e=new jt;return e.color.setScalar(n),e}var Ql={name:"CopyShader",uniforms:{tDiffuse:{value:null},opacity:{value:1}},vertexShader:`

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


		}`};var Vn=class{constructor(){this.isPass=!0,this.enabled=!0,this.needsSwap=!0,this.clear=!1,this.renderToScreen=!1}setSize(){}render(){console.error("THREE.Pass: .render() must be implemented in derived pass.")}dispose(){}},Xx=new Gr(-1,1,1,-1,0,1),Iu=class extends Ft{constructor(){super(),this.setAttribute("position",new je([-1,3,0,-1,-1,0,3,-1,0],3)),this.setAttribute("uv",new je([0,2,0,0,2,0],2))}},qx=new Iu,xs=class{constructor(e){this._mesh=new nt(qx,e)}dispose(){this._mesh.geometry.dispose()}render(e){e.render(this._mesh,Xx)}get material(){return this._mesh.material}set material(e){this._mesh.material=e}};var jr=class extends Vn{constructor(e,t){super(),this.textureID=t!==void 0?t:"tDiffuse",e instanceof Qt?(this.uniforms=e.uniforms,this.material=e):e&&(this.uniforms=vs.clone(e.uniforms),this.material=new Qt({name:e.name!==void 0?e.name:"unspecified",defines:Object.assign({},e.defines),uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader})),this.fsQuad=new xs(this.material)}render(e,t,i){this.uniforms[this.textureID]&&(this.uniforms[this.textureID].value=i.texture),this.fsQuad.material=this.material,this.renderToScreen?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this.fsQuad.render(e))}dispose(){this.material.dispose(),this.fsQuad.dispose()}};var ia=class extends Vn{constructor(e,t){super(),this.scene=e,this.camera=t,this.clear=!0,this.needsSwap=!1,this.inverse=!1}render(e,t,i){let s=e.getContext(),r=e.state;r.buffers.color.setMask(!1),r.buffers.depth.setMask(!1),r.buffers.color.setLocked(!0),r.buffers.depth.setLocked(!0);let o,a;this.inverse?(o=0,a=1):(o=1,a=0),r.buffers.stencil.setTest(!0),r.buffers.stencil.setOp(s.REPLACE,s.REPLACE,s.REPLACE),r.buffers.stencil.setFunc(s.ALWAYS,o,4294967295),r.buffers.stencil.setClear(a),r.buffers.stencil.setLocked(!0),e.setRenderTarget(i),this.clear&&e.clear(),e.render(this.scene,this.camera),e.setRenderTarget(t),this.clear&&e.clear(),e.render(this.scene,this.camera),r.buffers.color.setLocked(!1),r.buffers.depth.setLocked(!1),r.buffers.color.setMask(!0),r.buffers.depth.setMask(!0),r.buffers.stencil.setLocked(!1),r.buffers.stencil.setFunc(s.EQUAL,1,4294967295),r.buffers.stencil.setOp(s.KEEP,s.KEEP,s.KEEP),r.buffers.stencil.setLocked(!0)}},ec=class extends Vn{constructor(){super(),this.needsSwap=!1}render(e){e.state.buffers.stencil.setLocked(!1),e.state.buffers.stencil.setTest(!1)}};var sa=class{constructor(e,t){if(this.renderer=e,this._pixelRatio=e.getPixelRatio(),t===void 0){let i=e.getSize(new j);this._width=i.width,this._height=i.height,t=new un(this._width*this._pixelRatio,this._height*this._pixelRatio,{type:Hn}),t.texture.name="EffectComposer.rt1"}else this._width=t.width,this._height=t.height;this.renderTarget1=t,this.renderTarget2=t.clone(),this.renderTarget2.texture.name="EffectComposer.rt2",this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2,this.renderToScreen=!0,this.passes=[],this.copyPass=new jr(Ql),this.copyPass.material.blending=Ai,this.clock=new Gl}swapBuffers(){let e=this.readBuffer;this.readBuffer=this.writeBuffer,this.writeBuffer=e}addPass(e){this.passes.push(e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}insertPass(e,t){this.passes.splice(t,0,e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}removePass(e){let t=this.passes.indexOf(e);t!==-1&&this.passes.splice(t,1)}isLastEnabledPass(e){for(let t=e+1;t<this.passes.length;t++)if(this.passes[t].enabled)return!1;return!0}render(e){e===void 0&&(e=this.clock.getDelta());let t=this.renderer.getRenderTarget(),i=!1;for(let s=0,r=this.passes.length;s<r;s++){let o=this.passes[s];if(o.enabled!==!1){if(o.renderToScreen=this.renderToScreen&&this.isLastEnabledPass(s),o.render(this.renderer,this.writeBuffer,this.readBuffer,e,i),o.needsSwap){if(i){let a=this.renderer.getContext(),l=this.renderer.state.buffers.stencil;l.setFunc(a.NOTEQUAL,1,4294967295),this.copyPass.render(this.renderer,this.writeBuffer,this.readBuffer,e),l.setFunc(a.EQUAL,1,4294967295)}this.swapBuffers()}ia!==void 0&&(o instanceof ia?i=!0:o instanceof ec&&(i=!1))}}this.renderer.setRenderTarget(t)}reset(e){if(e===void 0){let t=this.renderer.getSize(new j);this._pixelRatio=this.renderer.getPixelRatio(),this._width=t.width,this._height=t.height,e=this.renderTarget1.clone(),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.renderTarget1=e,this.renderTarget2=e.clone(),this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2}setSize(e,t){this._width=e,this._height=t;let i=this._width*this._pixelRatio,s=this._height*this._pixelRatio;this.renderTarget1.setSize(i,s),this.renderTarget2.setSize(i,s);for(let r=0;r<this.passes.length;r++)this.passes[r].setSize(i,s)}setPixelRatio(e){this._pixelRatio=e,this.setSize(this._width,this._height)}dispose(){this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.copyPass.dispose()}};var ra=class extends Vn{constructor(e,t,i=null,s=null,r=null){super(),this.scene=e,this.camera=t,this.overrideMaterial=i,this.clearColor=s,this.clearAlpha=r,this.clear=!0,this.clearDepth=!1,this.needsSwap=!1,this._oldClearColor=new ge}render(e,t,i){let s=e.autoClear;e.autoClear=!1;let r,o;this.overrideMaterial!==null&&(o=this.scene.overrideMaterial,this.scene.overrideMaterial=this.overrideMaterial),this.clearColor!==null&&(e.getClearColor(this._oldClearColor),e.setClearColor(this.clearColor)),this.clearAlpha!==null&&(r=e.getClearAlpha(),e.setClearAlpha(this.clearAlpha)),this.clearDepth==!0&&e.clearDepth(),e.setRenderTarget(this.renderToScreen?null:i),this.clear===!0&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),e.render(this.scene,this.camera),this.clearColor!==null&&e.setClearColor(this._oldClearColor),this.clearAlpha!==null&&e.setClearAlpha(r),this.overrideMaterial!==null&&(this.scene.overrideMaterial=o),e.autoClear=s}};var Dp={name:"LuminosityHighPassShader",shaderID:"luminosityHighPass",uniforms:{tDiffuse:{value:null},luminosityThreshold:{value:1},smoothWidth:{value:1},defaultColor:{value:new ge(0)},defaultOpacity:{value:0}},vertexShader:`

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

		}`};var Qr=class n extends Vn{constructor(e,t,i,s){super(),this.strength=t!==void 0?t:1,this.radius=i,this.threshold=s,this.resolution=e!==void 0?new j(e.x,e.y):new j(256,256),this.clearColor=new ge(0,0,0),this.renderTargetsHorizontal=[],this.renderTargetsVertical=[],this.nMips=5;let r=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);this.renderTargetBright=new un(r,o,{type:Hn}),this.renderTargetBright.texture.name="UnrealBloomPass.bright",this.renderTargetBright.texture.generateMipmaps=!1;for(let u=0;u<this.nMips;u++){let f=new un(r,o,{type:Hn});f.texture.name="UnrealBloomPass.h"+u,f.texture.generateMipmaps=!1,this.renderTargetsHorizontal.push(f);let d=new un(r,o,{type:Hn});d.texture.name="UnrealBloomPass.v"+u,d.texture.generateMipmaps=!1,this.renderTargetsVertical.push(d),r=Math.round(r/2),o=Math.round(o/2)}let a=Dp;this.highPassUniforms=vs.clone(a.uniforms),this.highPassUniforms.luminosityThreshold.value=s,this.highPassUniforms.smoothWidth.value=.01,this.materialHighPassFilter=new Qt({uniforms:this.highPassUniforms,vertexShader:a.vertexShader,fragmentShader:a.fragmentShader}),this.separableBlurMaterials=[];let l=[3,5,7,9,11];r=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);for(let u=0;u<this.nMips;u++)this.separableBlurMaterials.push(this.getSeperableBlurMaterial(l[u])),this.separableBlurMaterials[u].uniforms.invSize.value=new j(1/r,1/o),r=Math.round(r/2),o=Math.round(o/2);this.compositeMaterial=this.getCompositeMaterial(this.nMips),this.compositeMaterial.uniforms.blurTexture1.value=this.renderTargetsVertical[0].texture,this.compositeMaterial.uniforms.blurTexture2.value=this.renderTargetsVertical[1].texture,this.compositeMaterial.uniforms.blurTexture3.value=this.renderTargetsVertical[2].texture,this.compositeMaterial.uniforms.blurTexture4.value=this.renderTargetsVertical[3].texture,this.compositeMaterial.uniforms.blurTexture5.value=this.renderTargetsVertical[4].texture,this.compositeMaterial.uniforms.bloomStrength.value=t,this.compositeMaterial.uniforms.bloomRadius.value=.1;let c=[1,.8,.6,.4,.2];this.compositeMaterial.uniforms.bloomFactors.value=c,this.bloomTintColors=[new v(1,1,1),new v(1,1,1),new v(1,1,1),new v(1,1,1),new v(1,1,1)],this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors;let h=Ql;this.copyUniforms=vs.clone(h.uniforms),this.blendMaterial=new Qt({uniforms:this.copyUniforms,vertexShader:h.vertexShader,fragmentShader:h.fragmentShader,blending:Pi,depthTest:!1,depthWrite:!1,transparent:!0}),this.enabled=!0,this.needsSwap=!1,this._oldClearColor=new ge,this.oldClearAlpha=1,this.basic=new jt,this.fsQuad=new xs(null)}dispose(){for(let e=0;e<this.renderTargetsHorizontal.length;e++)this.renderTargetsHorizontal[e].dispose();for(let e=0;e<this.renderTargetsVertical.length;e++)this.renderTargetsVertical[e].dispose();this.renderTargetBright.dispose();for(let e=0;e<this.separableBlurMaterials.length;e++)this.separableBlurMaterials[e].dispose();this.compositeMaterial.dispose(),this.blendMaterial.dispose(),this.basic.dispose(),this.fsQuad.dispose()}setSize(e,t){let i=Math.round(e/2),s=Math.round(t/2);this.renderTargetBright.setSize(i,s);for(let r=0;r<this.nMips;r++)this.renderTargetsHorizontal[r].setSize(i,s),this.renderTargetsVertical[r].setSize(i,s),this.separableBlurMaterials[r].uniforms.invSize.value=new j(1/i,1/s),i=Math.round(i/2),s=Math.round(s/2)}render(e,t,i,s,r){e.getClearColor(this._oldClearColor),this.oldClearAlpha=e.getClearAlpha();let o=e.autoClear;e.autoClear=!1,e.setClearColor(this.clearColor,0),r&&e.state.buffers.stencil.setTest(!1),this.renderToScreen&&(this.fsQuad.material=this.basic,this.basic.map=i.texture,e.setRenderTarget(null),e.clear(),this.fsQuad.render(e)),this.highPassUniforms.tDiffuse.value=i.texture,this.highPassUniforms.luminosityThreshold.value=this.threshold,this.fsQuad.material=this.materialHighPassFilter,e.setRenderTarget(this.renderTargetBright),e.clear(),this.fsQuad.render(e);let a=this.renderTargetBright;for(let l=0;l<this.nMips;l++)this.fsQuad.material=this.separableBlurMaterials[l],this.separableBlurMaterials[l].uniforms.colorTexture.value=a.texture,this.separableBlurMaterials[l].uniforms.direction.value=n.BlurDirectionX,e.setRenderTarget(this.renderTargetsHorizontal[l]),e.clear(),this.fsQuad.render(e),this.separableBlurMaterials[l].uniforms.colorTexture.value=this.renderTargetsHorizontal[l].texture,this.separableBlurMaterials[l].uniforms.direction.value=n.BlurDirectionY,e.setRenderTarget(this.renderTargetsVertical[l]),e.clear(),this.fsQuad.render(e),a=this.renderTargetsVertical[l];this.fsQuad.material=this.compositeMaterial,this.compositeMaterial.uniforms.bloomStrength.value=this.strength,this.compositeMaterial.uniforms.bloomRadius.value=this.radius,this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,e.setRenderTarget(this.renderTargetsHorizontal[0]),e.clear(),this.fsQuad.render(e),this.fsQuad.material=this.blendMaterial,this.copyUniforms.tDiffuse.value=this.renderTargetsHorizontal[0].texture,r&&e.state.buffers.stencil.setTest(!0),this.renderToScreen?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(i),this.fsQuad.render(e)),e.setClearColor(this._oldClearColor,this.oldClearAlpha),e.autoClear=o}getSeperableBlurMaterial(e){let t=[];for(let i=0;i<e;i++)t.push(.39894*Math.exp(-.5*i*i/(e*e))/e);return new Qt({defines:{KERNEL_RADIUS:e},uniforms:{colorTexture:{value:null},invSize:{value:new j(.5,.5)},direction:{value:new j(.5,.5)},gaussianCoefficients:{value:t}},vertexShader:`varying vec2 vUv;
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
				}`})}getCompositeMaterial(e){return new Qt({defines:{NUM_MIPS:e},uniforms:{blurTexture1:{value:null},blurTexture2:{value:null},blurTexture3:{value:null},blurTexture4:{value:null},blurTexture5:{value:null},bloomStrength:{value:1},bloomFactors:{value:null},bloomTintColors:{value:null},bloomRadius:{value:0}},vertexShader:`varying vec2 vUv;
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
				}`})}};Qr.BlurDirectionX=new j(1,0);Qr.BlurDirectionY=new j(0,1);var Up={name:"OutputShader",uniforms:{tDiffuse:{value:null},toneMappingExposure:{value:1}},vertexShader:`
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

		}`};var tc=class extends Vn{constructor(){super();let e=Up;this.uniforms=vs.clone(e.uniforms),this.material=new Bl({name:e.name,uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader}),this.fsQuad=new xs(this.material),this._outputColorSpace=null,this._toneMapping=null}render(e,t,i){this.uniforms.tDiffuse.value=i.texture,this.uniforms.toneMappingExposure.value=e.toneMappingExposure,(this._outputColorSpace!==e.outputColorSpace||this._toneMapping!==e.toneMapping)&&(this._outputColorSpace=e.outputColorSpace,this._toneMapping=e.toneMapping,this.material.defines={},Et.getTransfer(this._outputColorSpace)===Lt&&(this.material.defines.SRGB_TRANSFER=""),this._toneMapping===vu?this.material.defines.LINEAR_TONE_MAPPING="":this._toneMapping===xu?this.material.defines.REINHARD_TONE_MAPPING="":this._toneMapping===bu?this.material.defines.CINEON_TONE_MAPPING="":this._toneMapping===ta?this.material.defines.ACES_FILMIC_TONE_MAPPING="":this._toneMapping===Mu&&(this.material.defines.AGX_TONE_MAPPING=""),this.material.needsUpdate=!0),this.renderToScreen===!0?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this.fsQuad.render(e))}dispose(){this.material.dispose(),this.fsQuad.dispose()}};window.__stashBooted=!0;var m0=n=>document.querySelector(n),Us=(n,e)=>{let t={type:n,...e||{}};try{window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(t))}catch{}try{typeof window.onStashEvent=="function"&&window.onStashEvent(t)}catch{}};var It=(n,e,t)=>Math.max(e,Math.min(t,n)),Wt=(n,e,t)=>n+(e-n)*t,Ct=(n,e,t,i)=>Wt(n,e,1-Math.exp(-t*i)),fe=(n,e)=>n+Math.random()*(e-n),ac=n=>n[Math.floor(Math.random()*n.length)],Cs=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches,gc=[{id:"cloud",name:"Cloud",shell:"#eef2f7",shade:"#c3ccd9",price:0},{id:"mint",name:"Mint",shell:"#c6f6dd",shade:"#7fd6ad",price:0},{id:"peach",name:"Peach",shell:"#fed7aa",shade:"#f0a46a",price:0},{id:"blush",name:"Blush",shell:"#fbcfe8",shade:"#e79cc4",price:0},{id:"lilac",name:"Lilac",shell:"#ddd6fe",shade:"#a99bf0",price:0},{id:"sky",name:"Sky",shell:"#bae6fd",shade:"#7cc4ec",price:0},{id:"lemon",name:"Lemon",shell:"#fef08a",shade:"#dcc548",price:0},{id:"coral",name:"Coral",shell:"#fecaca",shade:"#ee8f8f",price:0},{id:"graphite",name:"Graphite",shell:"#64748b",shade:"#3f4b5e",price:120},{id:"cherry",name:"Cherry",shell:"#fb7185",shade:"#be123c",price:150},{id:"ocean",name:"Ocean",shell:"#60a5fa",shade:"#1d4ed8",price:150},{id:"gold",name:"Gold",shell:"#fcd34d",shade:"#c08a0c",price:250,metal:!0},{id:"black",name:"Black",shell:"#23272f",shade:"#121419",price:150,gloss:!0}],go=[{id:"green",name:"Green",hex:"#34d399",price:0},{id:"blue",name:"Blue",hex:"#60a5fa",price:0},{id:"pink",name:"Pink",hex:"#f472b6",price:0},{id:"white",name:"White",hex:"#f1f5f9",price:0},{id:"teal",name:"Teal",hex:"#2dd4bf",price:60},{id:"cyan",name:"Cyan",hex:"#22d3ee",price:60},{id:"purple",name:"Purple",hex:"#a78bfa",price:60},{id:"lime",name:"Lime",hex:"#a3e635",price:60}],ju=[{id:"dots",name:"Dots",price:0},{id:"big",name:"Big eyes",price:0},{id:"cat",name:"Cat",price:0},{id:"sunny",name:"Sunny",price:0},{id:"robot",name:"Robot",price:0},{id:"calm",name:"Calm",price:0},{id:"wink",name:"Wink",price:80},{id:"smirk",name:"Smirk",price:80},{id:"tongue",name:"Cheeky",price:80},{id:"kawaii",name:"Squee",price:90},{id:"shy",name:"Shy",price:90},{id:"heart",name:"Heart eyes",price:100},{id:"star",name:"Star eyes",price:100},{id:"sparkle",name:"Sparkle",price:120},{id:"pixel",name:"Pixel",price:120},{id:"money",name:"Money eyes",price:150},{id:"matrix",name:"Glitch code",price:1e5,founder:!0}],Ac=[["hat","Hats"],["top","Tops"],["neck","Neck"],["hand","Hand"],["back","Back"],["bag","Bags"],["glasses","Glasses"],["watch","Watches"]],Rc={hat:[{id:"bow",name:"Bow",price:60},{id:"beanie",name:"Beanie",price:80},{id:"cap",name:"Cap",price:100},{id:"bucket",name:"Bucket hat",price:120},{id:"headphones",name:"Headphones",price:150},{id:"crown",name:"Crown",price:600},{id:"party",name:"Party hat",price:70},{id:"beret",name:"Beret",price:90},{id:"chef",name:"Chef hat",price:110},{id:"tophat",name:"Top hat",price:140},{id:"flowercrown",name:"Flower crown",price:160},{id:"foundercap",name:"Founder cap",price:1e5,founder:!0}],top:[{id:"tee",name:"Coin tee",price:60},{id:"stripes",name:"Stripes",price:90},{id:"hawaiian",name:"Hawaiian",price:120},{id:"hoodie",name:"Hoodie",price:150},{id:"varsity",name:"Varsity",price:200},{id:"suit",name:"Suit",price:250},{id:"tiedye",name:"Tie-dye",price:110},{id:"football",name:"Football shirt",price:140},{id:"denim",name:"Denim jacket",price:180},{id:"puffer",name:"Puffer jacket",price:220},{id:"founderjacket",name:"Founder jacket",price:1e5,founder:!0}],neck:[{id:"bowtie",name:"Bow tie",price:50},{id:"scarf",name:"Scarf",price:100},{id:"chain",name:"Gold chain",price:180},{id:"chain67",name:"67 chain",price:67},{id:"bandana",name:"Bandana",price:70},{id:"medal",name:"Gold medal",price:120},{id:"pearls",name:"Pearls",price:160}],hand:[{id:"matcha",name:"Iced matcha",price:90},{id:"boba",name:"Boba tea",price:90},{id:"coin",name:"Gold coin",price:50},{id:"balloon",name:"Balloon",price:70},{id:"receipt",name:"Receipt",price:40},{id:"icecream",name:"Ice cream",price:60},{id:"coffee",name:"Coffee",price:80},{id:"piggy",name:"Piggy bank",price:100},{id:"phone",name:"Phone",price:130}],back:[{id:"backpack",name:"Backpack",price:150},{id:"cape",name:"Cape",price:300},{id:"wings",name:"Wings",price:350},{id:"jetpack",name:"Jetpack",price:400},{id:"skateboard",name:"Skateboard",price:220},{id:"guitar",name:"Guitar",price:280}],bag:[{id:"bumbag",name:"Bum bag",price:90},{id:"crossbody",name:"Crossbody",price:120},{id:"moneysack",name:"Money sack",price:200},{id:"tote",name:"Tote bag",price:100}],glasses:[{id:"round",name:"Round specs",price:90},{id:"star",name:"Star specs",price:120},{id:"shades",name:"Shades",price:150},{id:"visor",name:"Cyber visor",price:200},{id:"hearts",name:"Heart specs",price:110},{id:"goggles",name:"Ski goggles",price:170},{id:"foundershades",name:"Founder shades",price:1e5,founder:!0}],watch:[{id:"sport",name:"Sport",price:80},{id:"classic",name:"Classic",price:120},{id:"smart",name:"Smart",price:150},{id:"diamond",name:"Diamond",price:500},{id:"beads",name:"Bead bracelet",price:60},{id:"fitband",name:"Fitness band",price:160}]},g0=new Set(["hat","glasses"]),y0=new Set(["beanie","cap","foundercap","bucket","headphones","tophat","beret","chef"]),lc=["baby","kid","teen","grown"],Yx=["ok","low","glitch","critical","dead"];var _0={baby:.84,kid:.88,teen:.96,grown:1.04},oa={shell:"#a8b0bc",shade:"#7c8594"},Qu={hat:null,top:null,neck:null,hand:null,back:null,bag:null,glasses:null,watch:null},Zx={colour:"cloud",led:"green",face:"dots",wear:{...Qu}},X={...Zx,wear:{...Qu},stage:"baby",life:"ok",mood:"happy"},En=()=>lc.includes(X.stage)?X.stage:"baby";var Np=()=>["low","glitch","critical"].includes(X.life),yo=()=>(go.find(n=>n.id===X.led)||go[0]).hex,ef=()=>gc.find(n=>n.id===X.colour)||gc[0],ui=m0("#c"),tf=m0("#stage"),Mn;try{Mn=new Xo({canvas:ui,antialias:!0,alpha:!0,powerPreference:"high-performance"})}catch(n){throw Us("error",{reason:"no_webgl"}),n}Mn.setPixelRatio(Math.min(window.devicePixelRatio||1,2));Mn.toneMapping=ta;Mn.toneMappingExposure=.86;Mn.shadowMap.enabled=!0;Mn.shadowMap.type=_u;var wt=new Xr,Jx=new Wr(Mn);wt.environment=Jx.fromScene(new jl,.04).texture;var zp=(n,e,t)=>{let i=document.createElement("canvas");i.width=64,i.height=256;let s=i.getContext("2d"),r=s.createRadialGradient(32,100,0,32,110,190);r.addColorStop(0,n),r.addColorStop(.48,e),r.addColorStop(1,t),s.fillStyle=r,s.fillRect(0,0,64,256);let o=new $s(i);return o.colorSpace=Yt,o},Gu={live:zp("#2a3f66","#182644","#0f182b"),dead:zp("#323b4b","#1e2430","#10141b")};wt.background=Gu.live;var rn=new yn(34,1,.1,60);rn.position.set(.9,1.3,5);var Zn=null,Xn=null,Op=null,Kx=new jt({color:0}),$x=new qr({color:0}),Lu=new Map,jx=n=>{let e=n.material;return!e||Array.isArray(e)?!1:e===Lc||n.userData.glow?!0:!!(e.emissive&&(e.emissiveIntensity||0)*Math.max(e.emissive.r,e.emissive.g,e.emissive.b)>.9)};try{let n=()=>new un(1,1,{type:Hn,samples:4});Xn=new sa(Mn,n()),Xn.renderToScreen=!1,Xn.addPass(new ra(wt,rn)),Op=new Qr(new j(256,256),.55,.3,.32),Xn.addPass(Op);let e=new jr(new Qt({uniforms:{baseTexture:{value:null},bloomTexture:{value:Xn.renderTarget2.texture}},vertexShader:"varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",fragmentShader:"uniform sampler2D baseTexture; uniform sampler2D bloomTexture; varying vec2 vUv; void main() { gl_FragColor = texture2D(baseTexture, vUv) + vec4(texture2D(bloomTexture, vUv).rgb, 0.0); }"}),"baseTexture");e.needsSwap=!0,Zn=new sa(Mn,n()),Zn.addPass(new ra(wt,rn)),Zn.addPass(e),Zn.addPass(new tc)}catch{Zn=null,Xn=null}var sr={frames:0,time:0,checked:!1},yc=()=>{if(!Zn||!Xn){Mn.render(wt,rn);return}let n=wt.background;wt.background=null,wt.traverse(e=>{(e.isMesh&&!jx(e)||e.isLine)&&(Lu.set(e,e.material),e.material=e.isLine?$x:Kx)}),Xn.render(),Lu.forEach((e,t)=>{t.material=e}),Lu.clear(),wt.background=n,Zn.render()},Xt=new $l(rn,ui);Xt.enableDamping=!0;Xt.dampingFactor=.08;Xt.enablePan=!1;Xt.rotateSpeed=.75;Xt.zoomSpeed=.8;Xt.minPolarAngle=.28;Xt.maxPolarAngle=Math.PI*.54;Xt.target.set(0,.9,0);var Wu=new Hl(14543103,1712952,.85);wt.add(Wu);var ns=new Jr(16774890,2.3);ns.position.set(2.4,4.2,3.2);ns.castShadow=!0;ns.shadow.mapSize.set(2048,2048);Object.assign(ns.shadow.camera,{left:-2.2,right:2.2,top:3.2,bottom:-1.2,near:.5,far:14});ns.shadow.bias=-4e-4;ns.shadow.normalBias=.025;wt.add(ns);var _a=new Jr(8246268,1.7);_a.position.set(-3,2.6,-3.2);wt.add(_a);var v0=new Jr(12891645,.5);v0.position.set(-3,1.2,2.5);wt.add(v0);function at(n,e,t,i={}){let s=document.createElement("canvas");s.width=n,s.height=e;let r=s.getContext("2d");t(r,n,e);let o=new $s(s);return o.colorSpace=i.linear?Un:Yt,o.anisotropy=4,i.repeat&&(o.wrapS=o.wrapT=Bo,o.repeat.set(i.repeat[0],i.repeat[1])),o}function Cc(n){return(e,t,i)=>{let s=e.createRadialGradient(t/2,i/2,0,t/2,i/2,t/2);n.forEach(([r,o])=>s.addColorStop(r,o)),e.fillStyle=s,e.fillRect(0,0,t,i)}}var Qx=new jt({map:at(256,256,Cc([[0,"rgba(148,170,210,0.20)"],[.55,"rgba(120,140,180,0.08)"],[1,"rgba(0,0,0,0)"]])),transparent:!0,depthWrite:!1}),x0=new nt(new Ui(2.6,64),Qx);x0.rotation.x=-Math.PI/2;wt.add(x0);var b0=new jt({color:3462041,transparent:!0,opacity:.16,depthWrite:!1}),nf=new nt(new Fl(1.62,1.645,96),b0);nf.rotation.x=-Math.PI/2;nf.position.y=.003;wt.add(nf);var Pc=new nt(new vn(7,7),new kl({opacity:.3}));Pc.rotation.x=-Math.PI/2;Pc.position.y=.002;Pc.receiveShadow=!0;wt.add(Pc);var Ic=new nt(new vn(1.7,1.7),new jt({map:at(128,128,Cc([[0,"rgba(2,6,14,0.75)"],[.5,"rgba(2,6,14,0.3)"],[1,"rgba(2,6,14,0)"]])),transparent:!0,depthWrite:!1}));Ic.rotation.x=-Math.PI/2;Ic.position.y=.004;wt.add(Ic);var Ms=(n,e={})=>new We({color:n,roughness:.42,metalness:0,clearcoat:.6,clearcoatRoughness:.28,...e}),De={shell:Ms("#eef2f7",{sheen:.4,sheenColor:new ge("#ffffff"),sheenRoughness:.6}),shade:Ms("#c3ccd9",{roughness:.5}),sleeve:Ms("#eef2f7"),fore:Ms("#eef2f7"),leg:Ms("#c3ccd9",{roughness:.5}),dark:Ms("#0b1220",{roughness:.25,clearcoat:1}),led:new si({color:0,emissive:new ge("#34d399"),emissiveIntensity:2.4,roughness:.3}),gold:new We({color:"#f5c542",metalness:1,roughness:.2,clearcoat:.5}),silver:new We({color:"#eef2f7",metalness:1,roughness:.14,clearcoat:.6}),glass:new We({color:"#ffffff",roughness:.05,metalness:0,transparent:!0,opacity:.28,clearcoat:1,side:gt,depthWrite:!1})},Du=new Map,ie=(n,e)=>{let t=n+JSON.stringify(e||{});return Du.has(t)||Du.set(t,Ms(n,e)),Du.get(t)},eb=(n,e=2)=>new si({color:0,emissive:new ge(n),emissiveIntensity:e});function k(n,e,t,i){let s=new nt(n,e);return s.castShadow=!0,s.receiveShadow=!0,i&&(s.userData.part=i),t&&t.add(s),s}var oe=(n,e=0,t=0,i=0)=>{let s=new us;return s.position.set(e,t,i),n&&n.add(s),s};function qn(n,e,t,i){let s=n[0]-e,r=n[1]-e,o=n[2]-e,a=Math.max(Math.abs(t)-s,0),l=Math.max(Math.abs(i)-r,0),c=a*a+l*l;return c>=e*e?o:o+Math.sqrt(e*e-c)}function ar(n,e,t,i,s,r,o,a=44,l=30){let c=new vn(n,e,a,l),h=c.attributes.position;for(let u=0;u<h.count;u++){let f=h.getX(u)+t,d=h.getY(u)+i;h.setXYZ(u,f,d,qn(s,r,f,d)+o)}return c.computeVertexNormals(),c}var Ei=[.64,.54,.5],Kn=.4,ba=[.56,.54,.49],_o=.48,Ut=[.4,.3,.31],Nt=.24,on=.48,vo=.3,sf=512,M0=348,Ia=document.createElement("canvas");Ia.width=sf;Ia.height=M0;var tb=Ia.getContext("2d"),Ma=new $s(Ia);Ma.colorSpace=Yt;Ma.anisotropy=8;var Lc=new We({color:16777215,map:Ma,emissive:16777215,emissiveMap:Ma,emissiveIntensity:1.3,roughness:.16,metalness:0,clearcoat:1,clearcoatRoughness:.05,alphaTest:.5});function dn(n,e,t,i,s,r){n.beginPath(),n.moveTo(e+r,t),n.arcTo(e+i,t,e+i,t+s,r),n.arcTo(e+i,t+s,e,t+s,r),n.arcTo(e,t+s,e,t,r),n.arcTo(e,t,e+i,t,r),n.closePath()}function La(n,e,t,i){let s=e/sf;n.save(),n.setTransform(1,0,0,1,0,0),n.clearRect(0,0,e,t),dn(n,0,0,e,t,t*.44),n.fillStyle=i.expr==="off"?"#070b13":"#0b1220",n.fill(),n.clip();let r=n.createRadialGradient(e*.38,t*.3,4,e*.5,t*.5,e*.62);if(r.addColorStop(0,"rgba(120,160,255,0.06)"),r.addColorStop(1,"rgba(0,0,0,0.3)"),n.fillStyle=r,n.fillRect(0,0,e,t),n.save(),i.crt){let b=Math.max(.015,1-i.crt*1.25),L=i.crt>.8?Math.max(.02,1-(i.crt-.8)*5):1;n.translate(e/2,t/2),n.scale(L,b),n.translate(-e/2,-t/2)}let o=i.col,a=i.glow??1;n.fillStyle=o,n.strokeStyle=o,n.lineCap="round",n.lineJoin="round",n.shadowColor=o,n.shadowBlur=26*s*a;let l=(i.lx||0)*24*s,c=(i.ly||0)*16*s,h=164*s+l,u=348*s+l,f=164*s+c,d=256*s+l,g=250*s+c,y=i.blink||0,p=(b,L,I)=>{n.save(),n.translate(b,L),n.scale(1,Math.max(.1,1-y)),I(),n.restore()},m=(b,L,I)=>{n.beginPath(),n.arc(b,L,I,0,Math.PI*2),n.fill()},x=(b,L,I,V=g)=>{n.lineWidth=I*s,n.beginPath(),n.moveTo(d-b*s,V),n.quadraticCurveTo(d,V+L*s,d+b*s,V),n.stroke()},_=(b,L)=>{n.beginPath(),n.moveTo(d-b*s,g-8*s),n.quadraticCurveTo(d,g+L*s,d+b*s,g-8*s),n.closePath(),n.fill()},M=(b,L,I,V)=>{n.lineWidth=V*s,n.beginPath(),n.arc(b,L+I*.45*s,I*s,Math.PI*1.12,Math.PI*1.88),n.stroke()},D=(b,L,I)=>{n.save(),n.shadowBlur=0,n.fillStyle="rgba(255,255,255,0.92)",m(b*s,L*s,I*s),n.restore()},P=1+(i.chub||0)*.7,A=(b=.42)=>{n.save(),n.shadowBlur=0,n.fillStyle=`rgba(251,113,133,${Math.min(.85,b*(1+(i.chub||0)*.5))})`,n.beginPath(),n.ellipse(90*s+l*.5,240*s+c*.5,34*s*P,18*s*P,0,0,Math.PI*2),n.ellipse(422*s+l*.5,240*s+c*.5,34*s*P,18*s*P,0,0,Math.PI*2),n.fill(),n.restore()},F=b=>{n.save(),n.shadowBlur=0,n.strokeStyle=`rgba(226,232,240,${b})`,n.lineWidth=5*s,n.beginPath(),n.moveTo(430*s,0),n.lineTo(388*s,72*s),n.lineTo(428*s,124*s),n.lineTo(356*s,206*s),n.lineTo(386*s,300*s),n.moveTo(388*s,72*s),n.lineTo(318*s,60*s),n.moveTo(428*s,124*s),n.lineTo(500*s,150*s),n.moveTo(356*s,206*s),n.lineTo(300*s,236*s),n.stroke(),n.restore()};switch(i.expr){case"big":p(h,f,()=>{m(0,0,54*s),D(-16,-18,15)}),p(u,f,()=>{m(0,0,54*s),D(-16,-18,15)}),x(34,28,18,g+10*s),A();break;case"cat":p(h,f,()=>m(0,0,30*s)),p(u,f,()=>m(0,0,30*s)),n.beginPath(),n.moveTo(d-14*s,g-36*s),n.lineTo(d+14*s,g-36*s),n.lineTo(d,g-22*s),n.closePath(),n.fill(),n.lineWidth=15*s,n.beginPath(),n.moveTo(d-52*s,g-4*s),n.quadraticCurveTo(d-26*s,g+32*s,d,g-6*s),n.quadraticCurveTo(d+26*s,g+32*s,d+52*s,g-4*s),n.stroke(),n.lineWidth=7*s,n.beginPath(),n.moveTo(34*s,206*s),n.lineTo(104*s,220*s),n.moveTo(34*s,250*s),n.lineTo(104*s,240*s),n.moveTo(478*s,206*s),n.lineTo(408*s,220*s),n.moveTo(478*s,250*s),n.lineTo(408*s,240*s),n.stroke(),A(.3);break;case"sunny":M(h,f,40,20),M(u,f,40,20),_(62,78),A(.5);break;case"wink":p(h,f,()=>m(0,0,36*s)),n.lineWidth=20*s,n.beginPath(),n.moveTo(u-36*s,f+6*s),n.quadraticCurveTo(u,f-30*s,u+36*s,f+6*s),n.stroke(),x(54,40,20),n.save(),n.shadowBlur=0,n.fillStyle="#fb7185",n.beginPath(),n.ellipse(d+22*s,g+26*s,16*s,13*s,0,0,Math.PI),n.fill(),n.restore(),A();break;case"pixel":{let b=22*s,L=(I,V,T,N)=>n.fillRect(T+I*b-b/2,N+V*b-b/2,b*.9,b*.9);p(h,f,()=>{L(-.5,-.5,0,0),L(.5,-.5,0,0),L(-.5,.5,0,0),L(.5,.5,0,0)}),p(u,f,()=>{L(-.5,-.5,0,0),L(.5,-.5,0,0),L(-.5,.5,0,0),L(.5,.5,0,0)}),[[-3,0],[-2,1],[-1,1],[0,1],[1,1],[2,1],[3,0]].forEach(([I,V])=>L(I,V,d,g-6*s)),n.save(),n.shadowBlur=0,n.fillStyle="rgba(11,18,32,0.55)";for(let I=0;I<e;I+=8*s)n.fillRect(I,0,2*s,t);for(let I=0;I<t;I+=8*s)n.fillRect(0,I,e,2*s);n.restore();break}case"worried":p(h,f+18*s,()=>m(0,0,26*s)),p(u,f+18*s,()=>m(0,0,26*s)),n.lineWidth=15*s,n.beginPath(),n.moveTo(h-44*s,f-36*s),n.lineTo(h+30*s,f-14*s),n.moveTo(u+44*s,f-36*s),n.lineTo(u-30*s,f-14*s),n.stroke(),n.lineWidth=17*s,n.beginPath(),n.moveTo(d-60*s,g+20*s),n.quadraticCurveTo(d-30*s,g-6*s,d,g+12*s),n.quadraticCurveTo(d+30*s,g+30*s,d+60*s,g+6*s),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="#7dd3fc",n.beginPath(),n.moveTo(452*s,56*s),n.quadraticCurveTo(474*s,92*s,452*s,100*s),n.quadraticCurveTo(430*s,92*s,452*s,56*s),n.fill(),n.restore();break;case"cheer":M(h,f,44,24),M(u,f,44,24),_(66,92),A(.55);break;case"squint":n.lineWidth=22*s,[h,u].forEach(b=>{n.beginPath(),n.moveTo(b-36*s,f+18*s),n.lineTo(b,f-16*s),n.lineTo(b+36*s,f+18*s),n.stroke()}),_(60,84),A(.6);break;case"sleepy":[h,u].forEach(b=>{n.beginPath(),n.arc(b,f+4*s,34*s,0,Math.PI),n.closePath(),n.fill(),n.lineWidth=10*s,n.beginPath(),n.moveTo(b-42*s,f+2*s),n.lineTo(b+42*s,f+2*s),n.stroke()}),x(22,6,16,g+8*s);break;case"dizzy":n.lineWidth=11*s,[h,u].forEach((b,L)=>{n.beginPath();for(let I=0;I<Math.PI*4.2;I+=.2){let V=(4+I*6.5)*s,T=I*(L?-1:1)+i.t*6,N=b+Math.cos(T)*V,H=f+Math.sin(T)*V;I===0?n.moveTo(N,H):n.lineTo(N,H)}n.stroke()}),n.lineWidth=15*s,n.beginPath(),n.moveTo(d-56*s,g+10*s);for(let b=1;b<=8;b++)n.lineTo(d-56*s+b*14*s,g+10*s+(b%2?-12:12)*s);n.stroke();break;case"glitch":{p(h,f,()=>m(0,0,34*s)),n.fillRect(u-40*s,f-6*s,80*s,24*s),n.lineWidth=15*s,n.beginPath(),n.moveTo(d-64*s,g+10*s);for(let L=1;L<=6;L++)n.lineTo(d-64*s+L*21.3*s,g+10*s+(L%2?-22:0)*s);n.stroke(),n.shadowBlur=0,n.globalAlpha=.3,n.fillRect(0,70*s,e,16*s),n.fillRect(70*s,284*s,e*.6,10*s),n.globalAlpha=1;let b=3+Math.floor(Math.random()*4);for(let L=0;L<b;L++){let I=Math.random()*t,V=(6+Math.random()*34)*s,T=(Math.random()-.5)*80*s;n.drawImage((Ia===n.canvas,n.canvas),0,I,e,V,T,I,e,V)}for(let L=0;L<6;L++)n.globalAlpha=.22,n.fillRect(Math.random()*e,Math.random()*t,fe(8,60)*s,fe(4,14)*s);n.globalAlpha=1;break}case"critical":n.lineWidth=20*s,[h,u].forEach(b=>{n.beginPath(),n.moveTo(b-30*s,f-30*s),n.lineTo(b+30*s,f+30*s),n.moveTo(b+30*s,f-30*s),n.lineTo(b-30*s,f+30*s),n.stroke()}),n.lineWidth=18*s,n.beginPath(),n.moveTo(d-56*s,g+26*s),n.quadraticCurveTo(d,g-28*s,d+56*s,g+26*s),n.stroke(),F(.85);break;case"off":n.shadowBlur=0,n.strokeStyle="#2b3646",n.lineWidth=14*s,n.beginPath(),n.arc(256*s,176*s,46*s,-Math.PI/2+.65,-Math.PI/2-.65+Math.PI*2),n.stroke(),n.beginPath(),n.moveTo(256*s,112*s),n.lineTo(256*s,172*s),n.stroke(),F(.55);break;case"boot":{n.font=`700 ${78*s}px Fredoka, 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("STASH",e/2,t*.42),n.lineWidth=6*s,dn(n,e*.25,t*.62,e*.5,24*s,12*s),n.stroke(),dn(n,e*.25+6*s,t*.62+6*s,Math.max(1,(e*.5-12*s)*It(i.progress,0,1)),12*s,6*s),n.fill();break}case"charge":{let b=e*.3,L=t*.28,I=e*.36,V=t*.44;n.lineWidth=14*s,dn(n,b,L,I,V,22*s),n.stroke(),n.fillRect(b+I+8*s,L+V*.32,18*s,V*.36),dn(n,b+18*s,L+18*s,Math.max(1,(I-36*s)*It(i.progress,0,1)),V-36*s,10*s),n.fill(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.moveTo(e*.5+6*s,L+26*s),n.lineTo(e*.45,t*.52),n.lineTo(e*.5,t*.52),n.lineTo(e*.48,L+V-26*s),n.lineTo(e*.56,t*.46),n.lineTo(e*.51,t*.46),n.closePath(),n.fill();break}case"robot":p(h,f,()=>{dn(n,-36*s,-26*s,72*s,52*s,12*s),n.fill()}),p(u,f,()=>{dn(n,-36*s,-26*s,72*s,52*s,12*s),n.fill()}),dn(n,d-64*s,g-6*s,128*s,20*s,8*s),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",[-22,0,22].forEach(b=>n.fillRect(d+(b-3)*s,g-8*s,6*s,24*s)),n.restore();break;case"calm":n.lineWidth=18*s,[h,u].forEach(b=>{n.beginPath(),n.arc(b,f-14*s,36*s,Math.PI*.15,Math.PI*.85),n.stroke()}),x(36,22,16,g+4*s),A(.38);break;case"smirk":p(h,f+6*s,()=>m(0,0,32*s)),p(u,f+6*s,()=>m(0,0,32*s)),n.lineWidth=13*s,n.beginPath(),n.moveTo(u-40*s,f-48*s),n.quadraticCurveTo(u,f-74*s,u+42*s,f-52*s),n.stroke(),n.lineWidth=18*s,n.beginPath(),n.moveTo(d-52*s,g+14*s),n.quadraticCurveTo(d+10*s,g+30*s,d+58*s,g-14*s),n.stroke(),A(.3);break;case"tongue":p(h,f,()=>m(0,0,32*s)),n.lineWidth=18*s,n.beginPath(),n.moveTo(u-34*s,f-18*s),n.lineTo(u+30*s,f),n.lineTo(u-34*s,f+18*s),n.stroke(),_(58,62),n.save(),n.shadowBlur=0,n.fillStyle="#fb7185",n.beginPath(),n.ellipse(d+14*s,g+30*s,24*s,26*s,0,0,Math.PI*2),n.fill(),n.strokeStyle="#be123c",n.lineWidth=4*s,n.beginPath(),n.moveTo(d+14*s,g+14*s),n.lineTo(d+14*s,g+38*s),n.stroke(),n.restore(),A(.45);break;case"kawaii":n.lineWidth=20*s,n.beginPath(),n.moveTo(h-32*s,f-30*s),n.lineTo(h+26*s,f),n.lineTo(h-32*s,f+30*s),n.stroke(),n.beginPath(),n.moveTo(u+32*s,f-30*s),n.lineTo(u-26*s,f),n.lineTo(u+32*s,f+30*s),n.stroke(),n.lineWidth=14*s,n.beginPath(),n.moveTo(d-40*s,g),n.quadraticCurveTo(d-20*s,g+30*s,d,g+2*s),n.quadraticCurveTo(d+20*s,g+30*s,d+40*s,g),n.stroke(),A(.7);break;case"shy":p(h-10*s,f+20*s,()=>m(0,0,31*s)),p(u-10*s,f+20*s,()=>m(0,0,31*s)),n.lineWidth=12*s,n.beginPath(),n.moveTo(d-30*s,g+14*s),n.quadraticCurveTo(d-15*s,g+4*s,d,g+14*s),n.quadraticCurveTo(d+15*s,g+24*s,d+30*s,g+14*s),n.stroke(),A(.8),n.save(),n.shadowBlur=0,n.strokeStyle="rgba(251,113,133,0.9)",n.lineWidth=5*s,[70,92,114,398,420,442].forEach(b=>{n.beginPath(),n.moveTo(b*s+l*.5,228*s+c*.5),n.lineTo((b-10)*s+l*.5,252*s+c*.5),n.stroke()}),n.restore();break;case"heart":{let b=(I,V,T)=>{n.beginPath(),n.moveTo(I,V+T*.9),n.bezierCurveTo(I-T*1.6,V-T*.1,I-T*.9,V-T*1.3,I,V-T*.45),n.bezierCurveTo(I+T*.9,V-T*1.3,I+T*1.6,V-T*.1,I,V+T*.9),n.fill()};n.save(),n.fillStyle="#fb7185",n.shadowColor="#fb7185";let L=1+Math.sin((i.t||0)*7)*.06;p(h,f,()=>b(0,0,44*s*L)),p(u,f,()=>b(0,0,44*s*L)),n.restore(),_(54,70);break}case"star":{let b=(I,V,T,N)=>{n.beginPath();for(let H=0;H<10;H++){let q=H/10*Math.PI*2-Math.PI/2,Q=H%2?N:T;n.lineTo(I+Math.cos(q)*Q,V+Math.sin(q)*Q)}n.closePath(),n.fill()};n.save(),n.fillStyle="#fde047",n.shadowColor="#fde047";let L=Math.sin((i.t||0)*3)*.12;[h,u].forEach(I=>p(I,f,()=>{n.rotate(L),b(0,0,52*s,22*s)})),n.restore(),_(60,80),A(.4);break}case"sparkle":p(h,f,()=>{m(0,0,56*s),D(-18,-20,17),D(16,18,8)}),p(u,f,()=>{m(0,0,56*s),D(-18,-20,17),D(16,18,8)}),n.lineWidth=14*s,n.beginPath(),n.arc(d,g+8*s,16*s,0,Math.PI*2),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="rgba(255,255,255,0.9)",[[70,80,12],[450,70,10],[440,270,8]].forEach(([b,L,I])=>{let V=.6+.4*Math.abs(Math.sin((i.t||0)*4+b));n.beginPath(),n.moveTo(b*s,(L-I*1.8*V)*s),n.lineTo((b+I*.4)*s,L*s),n.lineTo(b*s,(L+I*1.8*V)*s),n.lineTo((b-I*.4)*s,L*s),n.closePath(),n.fill(),n.beginPath(),n.moveTo((b-I*1.8*V)*s,L*s),n.lineTo(b*s,(L+I*.4)*s),n.lineTo((b+I*1.8*V)*s,L*s),n.lineTo(b*s,(L-I*.4)*s),n.closePath(),n.fill()}),n.restore(),A(.5);break;case"money":n.save(),n.fillStyle="#fbbf24",n.shadowColor="#fbbf24",n.font=`800 ${128*s}px -apple-system, 'Helvetica Neue', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",[h,u].forEach(b=>p(b,f+6*s,()=>n.fillText("\xA3",0,0))),n.restore(),_(70,86),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.fillRect(d-64*s,g-8*s,128*s,10*s),n.restore();break;case"sip":n.lineWidth=18*s,[h,u].forEach(b=>{n.beginPath(),n.arc(b,f-10*s,34*s,Math.PI*.18,Math.PI*.82),n.stroke()}),n.beginPath(),n.ellipse(d-20*s,g+6*s,15*s,12*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d-20*s,g+6*s,6*s,5*s,0,0,Math.PI*2),n.fill(),n.restore(),A(.6);break;case"content":n.lineWidth=18*s,[h,u].forEach(b=>{n.beginPath(),n.arc(b,f+18*s,36*s,Math.PI*1.15,Math.PI*1.85),n.stroke()}),x(40,26,16,g+4*s),A(.7);break;case"yawn":n.lineWidth=14*s,[h,u].forEach(b=>{n.beginPath(),n.moveTo(b-36*s,f+4*s),n.quadraticCurveTo(b,f+18*s,b+36*s,f+4*s),n.stroke()}),n.beginPath(),n.ellipse(d,g+14*s,30*s,40*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d,g+16*s,19*s,28*s,0,0,Math.PI*2),n.fill(),n.restore();break;case"surprised":p(h,f-6*s,()=>{m(0,0,40*s),D(-12,-14,11)}),p(u,f-6*s,()=>{m(0,0,40*s),D(-12,-14,11)}),n.lineWidth=14*s,n.beginPath(),n.ellipse(d,g+12*s,20*s,26*s,0,0,Math.PI*2),n.stroke();break;case"angry":n.lineWidth=17*s,n.beginPath(),n.moveTo(h-46*s,f-44*s),n.lineTo(h+36*s,f-12*s),n.moveTo(u+46*s,f-44*s),n.lineTo(u-36*s,f-12*s),n.stroke(),[h,u].forEach(b=>{n.beginPath(),n.arc(b,f+8*s,30*s,0,Math.PI),n.closePath(),n.fill()}),n.lineWidth=18*s,n.beginPath(),n.moveTo(d-50*s,g+26*s),n.quadraticCurveTo(d,g-18*s,d+50*s,g+26*s),n.stroke();break;case"pant":n.lineWidth=16*s,[h,u].forEach((b,L)=>{let I=L?-1:1;n.beginPath(),n.moveTo(b-30*s*I,f-16*s),n.lineTo(b+18*s*I,f+4*s),n.lineTo(b-30*s*I,f+22*s),n.stroke()}),n.beginPath(),n.ellipse(d,g+14*s,26*s,22*s+Math.sin((i.t||0)*12)*6*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d,g+16*s,15*s,12*s+Math.sin((i.t||0)*12)*4*s,0,0,Math.PI*2),n.fill(),n.fillStyle="#7dd3fc",n.beginPath(),n.moveTo(452*s,56*s),n.quadraticCurveTo(474*s,92*s,452*s,100*s),n.quadraticCurveTo(430*s,92*s,452*s,56*s),n.fill(),n.restore(),A(.7);break;case"stuffed":n.lineWidth=18*s,[h,u].forEach(b=>{n.beginPath(),n.arc(b,f+18*s,34*s,Math.PI*1.15,Math.PI*1.85),n.stroke()}),n.lineWidth=12*s,n.beginPath(),n.ellipse(d,g+8*s,13*s,15*s,0,0,Math.PI*2),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="rgba(251,113,133,0.75)",n.beginPath(),n.ellipse(96*s,236*s,48*s,30*s,0,0,Math.PI*2),n.ellipse(416*s,236*s,48*s,30*s,0,0,Math.PI*2),n.fill(),n.restore();break;case"buzzed":{let b=Math.sin((i.t||0)*61)*4*s,L=Math.cos((i.t||0)*53)*3*s;[h,u].forEach(I=>{n.lineWidth=12*s,n.beginPath(),n.arc(I+b,f+L,46*s,0,Math.PI*2),n.stroke(),m(I+b*2,f+L*2,13*s)}),n.lineWidth=12*s,n.beginPath();for(let I=0;I<=8;I++){let V=d-56*s+I*14*s,T=g+8*s+(I%2?-9:9)*s;I?n.lineTo(V,T):n.moveTo(V,T)}n.stroke();break}case"matrix":{let b=i.t||0,L=(pe,Z)=>{let ne=Math.sin(pe*127.1+Z*311.7)*43758.5453;return ne-Math.floor(ne)};n.save(),n.shadowBlur=0,n.font=`700 ${20*s}px 'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Noto Sans JP', monospace`,n.textAlign="center",n.textBaseline="middle";let I=22*s,V=Math.ceil(e/I),T=Math.ceil(t/I)+1,N=Math.floor(b*9);for(let pe=0;pe<V;pe++){let Z=5+L(pe,1)*7,ne=5+Math.floor(L(pe,2)*8),Me=(b*Z+L(pe,3)*40)%(T+ne);for(let Re=0;Re<ne;Re++){let Ae=Math.floor(Me)-Re;Ae<0||Ae>=T||(n.globalAlpha=Re===0?.7:.42*(1-Re/ne),n.fillStyle=Re===0?"#bbf7d0":"#16a34a",n.save(),n.translate(pe*I+I/2,Ae*I),n.scale(-1,1),n.fillText(lo[Math.floor(L(pe*31+Ae,N+(Re?0:7))*lo.length)],0,0),n.restore())}}n.restore(),n.globalAlpha=1;let H=Math.floor(b*6),q=L(H,9)<.45,Q=L(H,10)<.12,$=q?(L(H,11)-.5)*(Q?120:44)*s:0,se=q?(L(H,12)-.5)*(Q?60:22)*s:0,ae=(pe,Z,ne)=>{n.save(),n.translate(pe,Z),n.fillStyle=ne,n.strokeStyle=ne;let Me=L(H,13)<.2;[h,u].forEach(Re=>p(Re,f,()=>{Me?n.fillRect(-32*s,-32*s,64*s,64*s):m(0,0,36*s)})),x(52,42,20),n.restore()};if(q&&(n.save(),n.globalCompositeOperation="lighter",n.shadowBlur=0,ae($-9*s,se,"rgba(248,113,113,0.75)"),ae($+9*s,se,"rgba(34,211,238,0.75)"),n.restore()),ae($,se,o),q){let pe=2+Math.floor(L(H,14)*3);for(let Z=0;Z<pe;Z++){let ne=L(H,20+Z)*t,Me=(8+L(H,30+Z)*30)*s,Re=(L(H,40+Z)-.5)*90*s;n.drawImage(n.canvas,0,ne,e,Me,Re,ne,e,Me)}}break}case"strain":{let b=1+Math.sin((i.t||0)*30)*.04;n.lineWidth=21*s,[h,u].forEach((L,I)=>{let V=I?-1:1;n.beginPath(),n.moveTo(L-38*s*V,f-26*s*b),n.lineTo(L+20*s*V,f+2*s),n.lineTo(L-38*s*V,f+28*s*b),n.stroke()}),n.lineWidth=12*s,dn(n,d-62*s,g-14*s,124*s,50*s,18*s),n.stroke(),n.save(),n.shadowBlur=0,n.globalAlpha=.9,dn(n,d-56*s,g-8*s,112*s,38*s,14*s),n.fill(),n.globalAlpha=1,n.fillStyle="#0b1220",n.fillRect(d-56*s,g+9*s,112*s,4*s),[-28,0,28].forEach(L=>n.fillRect(d+(L-2)*s,g-8*s,4*s,38*s)),n.restore(),A(.85),n.save(),n.shadowBlur=0,n.strokeStyle="rgba(248,113,113,0.9)",n.lineWidth=7*s,[[60,70,-1],[452,70,1]].forEach(([L,I,V])=>{for(let T=0;T<3;T++)n.beginPath(),n.moveTo((L+V*T*4)*s,(I+T*22)*s),n.lineTo((L+V*(26+T*4))*s,(I+T*22-8)*s),n.stroke()}),n.restore();break}case"puff":n.lineWidth=18*s,[h,u].forEach(b=>{n.beginPath(),n.moveTo(b-40*s,f+4*s),n.quadraticCurveTo(b,f-18*s,b+40*s,f+4*s),n.stroke()}),n.lineWidth=14*s,n.beginPath(),n.moveTo(d-22*s,g+10*s),n.lineTo(d+22*s,g+10*s),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="rgba(251,113,133,0.8)",n.beginPath(),n.ellipse(104*s,236*s,56*s,40*s,0,0,Math.PI*2),n.ellipse(408*s,236*s,56*s,40*s,0,0,Math.PI*2),n.fill(),n.strokeStyle=o,n.lineWidth=8*s,n.beginPath(),n.arc(104*s,236*s,56*s,Math.PI*.75,Math.PI*1.25),n.stroke(),n.beginPath(),n.arc(408*s,236*s,56*s,-Math.PI*.25,Math.PI*.25),n.stroke(),n.restore();break;case"focus":[h,u].forEach((b,L)=>{let I=L?-1:1;n.save(),n.beginPath(),n.moveTo(b-50*s,f-12*s-I*10*s),n.lineTo(b+50*s,f-12*s+I*10*s),n.lineTo(b+50*s,f+60*s),n.lineTo(b-50*s,f+60*s),n.closePath(),n.clip(),p(b,f+6*s,()=>m(0,0,34*s)),n.restore(),n.lineWidth=15*s,n.beginPath(),n.moveTo(b-46*s,f-22*s-I*12*s),n.lineTo(b+40*s,f-22*s+I*12*s),n.stroke()}),n.lineWidth=16*s,n.beginPath(),n.moveTo(d-34*s,g+14*s),n.quadraticCurveTo(d,g+6*s,d+34*s,g+14*s),n.stroke(),A(.5);break;case"phew":n.lineWidth=18*s,[h,u].forEach(b=>{n.beginPath(),n.arc(b,f+18*s,36*s,Math.PI*1.15,Math.PI*1.85),n.stroke()}),n.beginPath(),n.ellipse(d,g+14*s,22*s,26*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d,g+16*s,12*s,16*s,0,0,Math.PI*2),n.fill(),n.restore(),A(.75);break;default:p(h,f,()=>m(0,0,36*s)),p(u,f,()=>m(0,0,36*s)),x(52,42,20),A()}if(n.restore(),i.sweat>.05&&i.expr!=="off"){n.save(),n.shadowBlur=0;let b=Math.min(4,1+Math.floor(i.sweat*4));for(let L=0;L<b;L++){let I=L%2?1:-1,V=.32+.11*L,T=((i.t||0)*V+L*.37)%1,N=(256+I*(196+(L>>1)*26))*s,H=(28+T*250)*s,q=(9+3*i.sweat)*s,Q=Math.min(1,1.6-T*1.6)*Math.min(1,i.sweat*3);n.globalAlpha=Q,n.strokeStyle="rgba(186,230,253,0.35)",n.lineWidth=4*s,n.beginPath(),n.moveTo(N,H-q*4),n.lineTo(N,H-q),n.stroke(),n.fillStyle="#7dd3fc",n.beginPath(),n.moveTo(N,H-q*1.9),n.quadraticCurveTo(N+q*1.1,H-q*.2,N,H+q),n.quadraticCurveTo(N-q*1.1,H-q*.2,N,H-q*1.9),n.fill(),n.fillStyle="rgba(255,255,255,0.9)",n.beginPath(),n.arc(N-q*.3,H-q*.1,q*.28,0,7),n.fill()}n.restore()}i.crt&&(n.save(),n.globalAlpha=Math.min(1,i.crt*2)*(1-Math.max(0,i.crt-.85)*6),n.fillStyle="#e2e8f0",n.fillRect(e*.1,t/2-2*s,e*.8*(i.crt>.8?Math.max(0,1-(i.crt-.8)*5):1),4*s),n.restore()),n.shadowBlur=0;let E=n.createLinearGradient(0,0,e*.55,t*.7);E.addColorStop(0,"rgba(255,255,255,0.07)"),E.addColorStop(.5,"rgba(255,255,255,0)"),n.fillStyle=E,n.fillRect(0,0,e,t),n.fillStyle="rgba(255,255,255,0.022)";for(let b=0;b<t;b+=6*s)n.fillRect(0,b,e,2*s);n.restore()}var vt=oe(wt),bn=oe(vt),bi=.26,rf=oe(bn,0,bi,0),hr=[-1,1].map(n=>{let e=oe(rf,n*.14,-bi,0);k(new Ji(.1,.14,6,18),De.leg,e,"leg").position.y=.2;let t=k(new Qe(.12,32,20),De.leg,e,"leg");t.position.set(0,.065,.03),t.scale.set(1,.62,1.25);let i=k(new He(.112,.118,.026,32),ie("#334155",{roughness:.85,clearcoat:0}),e,"leg");return i.position.set(0,.016,.03),i.scale.z=1.25,e}),E0=oe(bn);[-1,1].forEach(n=>{let e=k(new Qe(1,24,16),De.shade,E0,"leg");e.position.set(n*.2,.07,.08),e.scale.set(.16,.085,.19)});var _t=oe(bn),Mi=k(new Ze(.8,.6,.62,5,Nt),De.shell,_t,"body");Mi.position.y=on;var S0=k(new Ze(.805,.2,.625,4,.09),De.shade,_t,"body");S0.position.y=.26;S0.scale.set(1,1,1);var of=k(new Ze(.26,.055,.06,2,.025),De.dark,_t,"slot");of.position.set(0,.63,qn(Ut,Nt,0,.63-on)-.018);var Dc=k(new Qe(.07,24,16),De.led,_t,"body");Dc.position.set(0,.44,.305);Dc.scale.z=.45;var st=k(new Ze(.8,.6,.62,6,Nt),De.sleeve,_t,"body");st.position.y=on;st.scale.set(1.045,1.035,1.06);st.visible=!1;var va=new Bn(new v(0,1,0),-vo);Mn.localClippingEnabled=!0;var Uu=(()=>{let n=Math.abs(vo-on)-(Ut[1]-Nt),e=Math.sqrt(Nt*Nt-n*n),t=(Ut[0]-Nt+e)*1.05,i=(Ut[2]-Nt+e)*1.066,s=e*1.05,r=new Cn;r.moveTo(-t+s,-i),r.lineTo(t-s,-i),r.absarc(t-s,-i+s,s,-Math.PI/2,0),r.lineTo(t,i-s),r.absarc(t-s,i-s,s,0,Math.PI/2),r.lineTo(-t+s,i),r.absarc(-t+s,i-s,s,Math.PI/2,Math.PI),r.lineTo(-t,-i+s),r.absarc(-t+s,-i+s,s,Math.PI,Math.PI*1.5);let o=r.getSpacedPoints(120).map(l=>new v(l.x,vo+.006,l.y));o.pop();let a=k(new Yr(new ys(o,!0),160,.018,8,!0),Ms("#ffffff",{roughness:.8,clearcoat:.04}),_t,"body");return a.visible=!1,a})();function T0(n){let e=oe(bn,n*.45,.6,0),t=k(new Ji(.074,.12,8,20),De.sleeve,e,"arm");t.position.y=-.095;let i=oe(e,0,-.19,0),s=k(new Ji(.068,.1,8,20),De.fore,i,"arm");s.position.y=-.085;let r=oe(i,0,-.13,0),o=oe(i,0,-.205,0),a=oe(o),l=oe(a);l.scale.x=n;let c=k(new Qe(1,32,22),De.shade,l,"arm");c.scale.set(.078,.084,.064);let h=k(new Qe(1,24,16),De.shade,l,"arm");h.scale.set(.05,.03,.045),h.position.set(.02,.05,-.01);let u=oe(l);u.rotation.order="YXZ",[0,1,2].forEach(()=>k(new Ft,De.shade,u,"arm"));let f=oe(l);k(new Ji(.024,.036,6,14),De.shade,f,"arm").position.y=-.026;let d=oe(l),g=oe(d);g.scale.x=n;let y={g:e,elbow:i,upper:t,fore:s,hand:o,handUp:a,side:l,palm:c,fingers:u,thumb:f,holdIn:d,holdFix:g,wrist:r,s:n,grip:"",upright:0};return hi(y,"open"),y}var Nu=new Map,nb=new Ji(.02,.05,6,14);function Fp(n,e,t=.022){let i=n.toFixed(3)+":"+e.toFixed(2)+":"+t;return Nu.has(i)||Nu.set(i,new Pn(n,t,12,24,e)),Nu.get(i)}function hi(n,e,t=.09,i={}){let s=[e,t,i.dz,i.dy,i.dt,i.w,i.h,i.rf].join(":");if(n.grip===s)return;n.grip=s;let r=n.fingers,o=n.thumb,a=n.holdIn;r.rotation.set(0,0,0),r.position.set(0,0,0),r.scale.set(1,1,1),o.rotation.set(0,0,0),o.position.set(0,0,0),a.position.set(0,0,0),a.rotation.set(0,0,0);let l=r.children,c=(h,u,f,d,g)=>l.forEach((y,p)=>{y.geometry=Fp(h+(g?g[p]:0),u[p],d),y.position.set(0,0,f[p]),y.rotation.set(0,0,0)});if(e==="wrap"){let h=new v(.005,-.005,t+.045+(i.dz||0));c(t+.016,[Math.PI*.8,Math.PI*.86,Math.PI*.72],[-.036,.002,.04],.022,i.rf),r.rotation.set(Math.PI/2,Math.PI*.32,0),r.position.copy(h);let u=Math.PI*.74,f=t+.026+(i.dt||0);o.position.set(h.x+Math.cos(u)*f,h.y+.03,h.z+Math.sin(u)*f),o.rotation.set(.35,0,-.5),a.position.copy(h)}else if(e==="flat"){let h=i.w||.13,u=i.t||.018,f=new v(0,0,.064+u/2+(i.dz||0)),d=u/2+.017;c(d,[Math.PI*1.08,Math.PI*1.12,Math.PI*1.02],[-.036,.002,.04],.02),r.rotation.set(Math.PI/2,Math.PI/2,0),r.position.set(f.x+h/2-d+.022,f.y,f.z),o.position.set(f.x-h/2-.006,f.y+.035,f.z+.004),o.rotation.set(0,0,.18),a.position.copy(f)}else if(e==="cradle"){let h=i.h||.12;c(.05,[Math.PI*.42,Math.PI*.46,Math.PI*.4],[-.034,0,.034],.021),r.rotation.set(Math.PI/2,-Math.PI*.5,0),r.position.set(0,.03,.03),o.position.set(-.06,.05,.02),o.rotation.set(.2,0,.5),a.position.set(0,.084+h+(i.dy||0),.01+(i.dz||0))}else if(e==="peace")l.forEach((h,u)=>{u<2?(h.geometry=nb,h.position.set(u?.024:-.022,.118,.012),h.rotation.set(-.12,0,u?-.22:.24)):(h.geometry=Fp(.026,Math.PI*1.25,.02),h.position.set(.035,.03,.052),h.rotation.set(0,Math.PI/2,0))}),o.position.set(-.03,.03,.06),o.rotation.set(1,0,-1.4);else if(e==="fist"){let h=new v(0,-.01,.05);c(.026,[Math.PI*1.3,Math.PI*1.35,Math.PI*1.2],[-.032,0,.032],.02),r.rotation.set(Math.PI/2,Math.PI*.42,0),r.position.copy(h),o.position.set(-.045,.035,.07),o.rotation.set(1,0,-1.3),a.position.copy(h)}else e==="pinch"?(c(.04,[Math.PI*.62,Math.PI*.55,Math.PI*.45],[-.026,0,.026],.02),r.rotation.set(0,Math.PI/2,Math.PI*.12),r.position.set(0,.04,.05),o.position.set(-.05,.05,.05),o.rotation.set(.2,0,-2.4),a.position.set(0,.09+(i.dy||0),.06)):(c(.045,[Math.PI*.45,Math.PI*.5,Math.PI*.42],[-.034,0,.034],.021),r.rotation.set(0,0,-Math.PI*.22),r.position.set(.012,-.03,0),o.position.set(-.055,0,.035),o.rotation.set(.4,0,-.75))}var zt=T0(-1),Mt=T0(1),oi=oe(bn,0,.74,0),ft=oe(oi,0,.5,0),Uc=k(new Ze(1.28,1.08,1,7,Kn),De.shell,ft,"head"),w0=k(new Ze(1.12,1.08,.98,7,_o),De.shell,ft,"head"),af=k(ar(1,.68,0,0,Ei,Kn,.004),Lc,ft,"head"),lf=k(ar(.76,.5,0,-.03,ba,_o,.004),Lc,ft,"head");af.castShadow=lf.castShadow=!1;var Xu=new si({color:0,emissive:new ge("#34d399"),emissiveIntensity:1.4,roughness:.4}),Nc=[-1,1].map(n=>{let e=k(new Qe(.135,32,20),De.shade,ft,"head");e.position.set(n*.655,-.02,0),e.scale.set(.55,1,1);let t=k(new Pn(.075,.012,10,36),Xu,e,"head");return t.rotation.y=Math.PI/2,t.position.x=n*.118,t.scale.set(1/.55*.55,1,1),t.castShadow=!1,e}),xo=oe(ft,0,.5,0),fa=k(new He(.026,.032,.28,14),De.shade,xo,"antenna");fa.position.y=.14;var ao=k(new Qe(.066,24,16),De.led,xo,"antenna");ao.position.y=.3;var A0=at(128,128,Cc([[0,"rgba(255,255,255,1)"],[.25,"rgba(255,255,255,0.45)"],[1,"rgba(255,255,255,0)"]])),Ps=new Ks(new Js({map:A0,color:3462041,transparent:!0,depthWrite:!1,blending:Pi,opacity:.9}));Ps.scale.setScalar(.5);Ps.userData.noHit=!0;ao.add(Ps);var ur=new Ks(Ps.material.clone());ur.scale.setScalar(.42);ur.userData.noHit=!0;ur.position.z=.06;Dc.add(ur);var Ea=new tr(3462041,.9,2.2,2);Ea.position.set(0,-.05,.85);ft.add(Ea);var R0=oe(ft,0,.54,0),da=oe(ft,0,.02,.5),ib=oe(ft),or=oe(_t),kp=oe(_t),Bp=oe(_t),Fi=oe(ft,.27,.12,.42);{let n=[new v(0,0,0),new v(.05,.16,.03),new v(-.02,.34,.05),new v(.07,.52,.04),new v(.16,.66,.02)],e=new ys(n);k(new Yr(e,40,.022,8),ie("#16a34a",{roughness:.6}),Fi,"plant");let t=(r,o,a,l)=>{let c=e.getPoint(r),h=k(new Qe(1,18,12),ie(l,{roughness:.5}),Fi,"plant");h.position.copy(c),h.scale.set(.13*a,.045*a,.06*a),h.rotation.set(.2,0,o),h.translateX(.1*a*Math.sign(o))};t(.3,.6,1,"#22c55e"),t(.52,-.7,.9,"#4ade80"),t(.74,.5,.8,"#22c55e");let i=e.getPoint(1),s=oe(Fi,i.x,i.y,i.z);for(let r=0;r<6;r++){let o=r/6*Math.PI*2,a=k(new Qe(.055,16,12),ie("#f9a8d4",{roughness:.5,sheen:1,sheenColor:new ge("#fff")}),s,"plant");a.position.set(Math.cos(o)*.065,Math.sin(o)*.065,0),a.scale.z=.5}k(new Qe(.04,16,12),ie("#fde047",{roughness:.6}),s,"plant").position.z=.02,s.rotation.x=-.4}Fi.scale.setScalar(.001);Fi.visible=!1;var Sa=oe(wt);{let n=ie("#22c55e",{roughness:.7,clearcoat:0}),e=ie("#16a34a",{roughness:.7,clearcoat:0});for(let t=0;t<26;t++){let i=fe(0,Math.PI*2),s=fe(.38,1.05),r=oe(Sa,Math.cos(i)*s-.15,0,Math.sin(i)*s*.8);for(let o=0;o<3;o++){let a=k(new Ki(.018,fe(.08,.17),5),o%2?n:e,r);a.position.set(fe(-.03,.03),.05,fe(-.03,.03)),a.rotation.z=fe(-.4,.4),a.rotation.x=fe(-.3,.3)}if(t%6===0){let o=k(new Qe(.022,10,8),ie("#f8fafc"),r);o.position.set(0,.14,0),k(new Qe(.01,8,6),ie("#fde047"),o).position.z=.016}}}Sa.scale.setScalar(.001);Sa.visible=!1;function nc(n,e,t=512,i=256,s){return at(t,i,(r,o,a)=>{r.fillStyle=n,r.fillRect(0,0,o,a),e&&e(r,o,a)},s?{repeat:s}:{})}var C0=(n,e,t,i,s="\xA3")=>{n.fillStyle="#fbbf24",n.beginPath(),n.arc(e,t,i,0,7),n.fill(),n.strokeStyle="#b45309",n.lineWidth=i*.12,n.beginPath(),n.arc(e,t,i*.72,0,7),n.stroke(),n.fillStyle="#92400e",n.font=`800 ${i*1.1}px 'DM Sans', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText(s,e,t+i*.06)},sb=(n,e,t)=>{n.fillStyle="#1e3a8a";for(let i=t*.06;i<t;i+=t/5.2)n.fillRect(0,i,e,t/14)},rb=(n,e,t)=>{let i=Ta(7);for(let s=0;s<26;s++){let r=i()*e,o=i()*t,a=10+i()*14;n.fillStyle="#15803d",n.beginPath(),n.ellipse(r+a,o+a*.6,a*.9,a*.35,.6,0,7),n.fill(),n.fillStyle=s%3?"#fde68a":"#fff7ed";for(let l=0;l<5;l++){let c=l/5*Math.PI*2;n.beginPath(),n.arc(r+Math.cos(c)*a*.55,o+Math.sin(c)*a*.55,a*.45,0,7),n.fill()}n.fillStyle="#ea580c",n.beginPath(),n.arc(r,o,a*.28,0,7),n.fill()}};function Ta(n){return()=>{n|=0,n=n+1831565813|0;let e=Math.imul(n^n>>>15,1|n);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296}}var lo="\uFF71\uFF72\uFF73\uFF74\uFF75\uFF76\uFF77\uFF78\uFF79\uFF7A\uFF7B\uFF7C\uFF7D\uFF7E\uFF7F\uFF80\uFF81\uFF82\uFF83\uFF84\uFF85\uFF86\uFF87\uFF88\uFF89\uFF8A\uFF8B\uFF8C\uFF8D\uFF8E\uFF8F\uFF90\uFF91\uFF92\uFF93\uFF94\uFF95\uFF96\uFF97\uFF98\uFF99\uFF9A\uFF9B\uFF9C\uFF9D0123456789\xA3$";function P0(n,e,t,i={}){let s=at(n,e,d=>{d.fillStyle="#000",d.fillRect(0,0,n,e)},i.repeat?{repeat:i.repeat}:{}),r=s.image,o=r.getContext("2d"),a=Math.floor(n/t),l=Math.ceil(e/t),c=Ta(i.seed||17),h=Array.from({length:a},()=>({y:-c()*l,v:.5+c()*.9})),u=0,f=d=>{if(u+=d,u<1/18)return;let g=u;u=0,o.fillStyle=`rgba(0,0,0,${i.fade??.16})`,o.fillRect(0,0,n,e),o.font=`700 ${t*.92}px 'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Noto Sans JP', 'MS Gothic', monospace`,o.textAlign="center",o.textBaseline="middle",h.forEach((y,p)=>{let m=Math.floor(y.y);y.y+=y.v*g*18*(i.speed||1);let x=Math.floor(y.y);if(x<0||x===m)return;let _=p*t+t/2,M=x*t+t/2,D=lo[Math.floor(Math.random()*lo.length)];o.save(),o.translate(_,M-t),o.scale(-1,1),o.fillStyle=i.tail||"#16a34a",o.fillText(D,0,0),o.restore(),o.save(),o.translate(_,M),o.scale(-1,1),o.fillStyle=i.head||"#dcfce7",o.fillText(lo[Math.floor(Math.random()*lo.length)],0,0),o.restore(),x>l+4&&Math.random()<.08&&(y.y=-Math.random()*6,y.v=.5+Math.random()*.9)}),s.needsUpdate=!0};for(let d=0;d<90;d++)f(1/17);return{tex:s,step:f}}var I0=P0(256,256,16,{seed:1,fade:.14}),Is={tee:{base:"#10b981",sleeve:"#10b981",hem:"#047857",front:(n,e,t)=>C0(n,e*.5,t*.46,t*.2)},stripes:{base:"#f8fafc",sleeve:"#f8fafc",hem:"#1e3a8a",all:sb},hawaiian:{base:"#f97316",sleeve:"#f97316",hem:"#c2410c",all:rb,front:(n,e,t)=>{n.fillStyle="rgba(0,0,0,0.12)",n.fillRect(e*.495,0,e*.012,t),n.fillStyle="#fff7ed",[.25,.5,.75].forEach(i=>{n.beginPath(),n.arc(e*.52,t*i,7,0,7),n.fill()})}},hoodie:{base:"#64748b",sleeve:"#64748b",long:!0,hem:"#475569",front:(n,e,t)=>{n.fillStyle="#4b5a70",n.beginPath(),n.moveTo(e*.3,t*.95),n.lineTo(e*.34,t*.55),n.lineTo(e*.66,t*.55),n.lineTo(e*.7,t*.95),n.closePath(),n.fill(),n.strokeStyle="#f1f5f9",n.lineWidth=7,n.lineCap="round",n.beginPath(),n.moveTo(e*.45,0),n.lineTo(e*.44,t*.34),n.moveTo(e*.55,0),n.lineTo(e*.56,t*.3),n.stroke()}},varsity:{base:"#1e3a8a",sleeve:"#f1f5f9",long:!0,hem:"#f8fafc",front:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.42}px Fredoka, 'DM Sans', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("S",e*.32,t*.42),[.2,.42,.64].forEach(i=>{n.beginPath(),n.arc(e*.56,t*i,8,0,7),n.fill()}),n.fillRect(0,t*.86,e,t*.04),n.fillRect(0,t*.93,e,t*.04)},all:(n,e,t)=>{n.fillStyle="#f8fafc",n.fillRect(0,t*.86,e,t*.04),n.fillRect(0,t*.93,e,t*.04)}},puffer:{base:"#0ea5e9",sleeve:"#0ea5e9",long:!0,hem:"#0369a1",puffy:!0,extra:"puffer_collar",all:(n,e,t)=>{for(let i=0;i<t;i+=t/6){let s=n.createLinearGradient(0,i,0,i+t/6);s.addColorStop(0,"rgba(255,255,255,0.18)"),s.addColorStop(.55,"rgba(255,255,255,0)"),s.addColorStop(1,"rgba(0,0,0,0.22)"),n.fillStyle=s,n.fillRect(0,i,e,t/6)}},front:(n,e,t)=>{n.fillStyle="#e2e8f0",n.fillRect(e*.495,0,e*.012,t)}},denim:{base:"#3b6ea5",sleeve:"#3b6ea5",long:!0,hem:"#284f78",all:(n,e,t)=>{n.strokeStyle="rgba(255,255,255,0.08)",n.lineWidth=2;for(let i=-t;i<e;i+=6)n.beginPath(),n.moveTo(i,0),n.lineTo(i+t,t),n.stroke()},front:(n,e,t)=>{n.strokeStyle="#f59e0b",n.setLineDash([6,5]),n.lineWidth=3,[[.28,.25],[.6,.25]].forEach(([i,s])=>{n.strokeRect(e*i,t*s,e*.12,t*.2)}),n.beginPath(),n.moveTo(e*.5,0),n.lineTo(e*.5,t),n.stroke(),n.setLineDash([]),n.fillStyle="#d1d5db",[.2,.45,.7].forEach(i=>{n.beginPath(),n.arc(e*.52,t*i,6,0,7),n.fill()})}},football:{base:"#16a34a",sleeve:"#f8fafc",hem:"#f8fafc",all:(n,e,t)=>{n.fillStyle="#15803d";for(let i=0;i<e;i+=40)n.fillRect(i,0,20,t)},front:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.55}px -apple-system, Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("10",e*.5,t*.5)},back:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.25}px -apple-system, Arial`,n.textAlign="center",n.fillText("STASH",e/2,t*.3),n.font=`800 ${t*.5}px -apple-system, Arial`,n.fillText("10",e/2,t*.75)}},tiedye:{base:"#f472b6",sleeve:"#f472b6",hem:"#be185d",all:(n,e,t)=>{let i=["#f472b6","#fde047","#60a5fa","#a78bfa","#34d399"];for(let s=Math.max(e,t);s>0;s-=18){n.fillStyle=i[Math.floor(s/18)%i.length],n.beginPath();for(let r=0;r<Math.PI*2;r+=.1){let o=s+Math.sin(r*6+s*.05)*10;n.lineTo(e/2+Math.cos(r)*o,t*.45+Math.sin(r)*o*.8)}n.fill()}}},founderjacket:{base:"#6b4226",sleeve:"#6b4226",long:!0,hem:"#4a2c18",extra:"founder_collar",leather:!0,open:.13,all:(n,e,t)=>{let i=Ta(11);for(let s=0;s<2600;s++)n.fillStyle=i()<.5?"rgba(255,236,214,0.05)":"rgba(40,20,8,0.28)",n.fillRect(i()*e,i()*t,1.5,1.5);n.strokeStyle="rgba(255,236,214,0.07)",n.lineWidth=2;for(let s=0;s<9;s++){let r=i()*t,o=i()*e;n.beginPath(),n.moveTo(o,r),n.quadraticCurveTo(o+30,r-6,o+60+i()*40,r+2),n.stroke()}},front:(n,e,t)=>{let s=e*.37,r=e*(.5+.13);n.fillStyle="#16181d",n.fillRect(s,-t*.2,r-s,t*1.4),[[s,1],[r,-1]].forEach(([o,a])=>{let l=n.createLinearGradient(o,0,o+a*e*.05,0);l.addColorStop(0,"rgba(0,0,0,0.6)"),l.addColorStop(1,"rgba(0,0,0,0)"),n.fillStyle=l,n.fillRect(Math.min(o,o+a*e*.05),-t*.2,e*.05,t*1.4)}),n.fillStyle="#16181d",n.beginPath(),n.moveTo(s,-t*.2),n.lineTo(e*.5,t*.08),n.lineTo(r,-t*.2),n.closePath(),n.fill(),[-1,1].forEach(o=>{let a=e*(.5+o*.13);n.fillStyle="#4a2c18",n.beginPath(),n.moveTo(a,-t*.2),n.lineTo(a+o*e*.17,-t*.2),n.lineTo(a+o*e*.03,t*.42),n.lineTo(a,t*.46),n.closePath(),n.fill(),n.strokeStyle="rgba(255,236,214,0.22)",n.lineWidth=3,n.beginPath(),n.moveTo(a+o*e*.17,-t*.2),n.lineTo(a+o*e*.03,t*.42),n.lineTo(a,t*.46),n.lineTo(a,t*1.2),n.stroke(),n.strokeStyle="#a8a29e",n.lineWidth=3,n.setLineDash([5,4]),n.beginPath(),n.moveTo(a+o*7,t*.48),n.lineTo(a+o*7,t*1.2),n.stroke(),n.setLineDash([])}),ts(n,e*.24,t*.62,t*.28,{fg:"#fef3c7",dot:"#22c55e"})},back:(n,e,t)=>{ts(n,e/2,t*.42,t*.5,{fg:"#fef3c7",dot:"#22c55e"})}},suit:{base:"#111827",sleeve:"#111827",long:!0,hem:"#030712",front:(n,e,t)=>{n.fillStyle="#f8fafc",n.beginPath(),n.moveTo(e*.38,0),n.lineTo(e*.62,0),n.lineTo(e*.5,t*.72),n.closePath(),n.fill(),n.fillStyle="#dc2626",n.beginPath(),n.moveTo(e*.47,t*.04),n.lineTo(e*.53,t*.04),n.lineTo(e*.545,t*.5),n.lineTo(e*.5,t*.62),n.lineTo(e*.455,t*.5),n.closePath(),n.fill(),n.strokeStyle="#374151",n.lineWidth=5,n.beginPath(),n.moveTo(e*.36,0),n.lineTo(e*.48,t*.75),n.moveTo(e*.64,0),n.lineTo(e*.52,t*.75),n.stroke(),n.fillStyle="#4b5563",[.8,.92].forEach(i=>{n.beginPath(),n.arc(e*.5,t*i,7,0,7),n.fill()})}}};var zu=new Map;function Hp(n,e,t){n.save(),n.translate(0,e*.1),n.scale(1,.68),t(),n.restore()}function Vp(n,e,t){if(e&&t){n.roughness!==.34&&(n.roughness=.34,n.clearcoat=.55,n.sheen=.08,n.needsUpdate=!0);return}let i=e?.78:.42,s=e?.04:.6,r=e?.22:0;n.roughness===i&&n.sheen===r||(n.roughness=i,n.clearcoat=s,n.sheen=r,n.sheenColor=new ge("#ffffff"),n.sheenRoughness=.6,n.needsUpdate=!0)}function L0(n,e,t=1){let i=n+"@"+t;if(zu.has(i))return zu.get(i);let s=(u,f,d)=>{u.save(),u.translate(f/2,0),u.scale(1/t,1),u.translate(-f/2,0),d(),u.restore()},r={roughness:.78,clearcoat:.04,sheen:.22,sheenColor:new ge("#ffffff"),sheenRoughness:.6,clippingPlanes:[va],clipShadows:!0},o=e.all?nc(e.base,e.all,256,256):null,a=new We({color:"#ffffff",map:o||nc(e.base,null,8,8),...r}),l=new We({color:"#ffffff",map:nc(e.base,(u,f,d)=>{e.all&&e.all(u,f,d),e.front&&Hp(u,d,()=>s(u,f,()=>e.front(u,f,d)))}),...r}),c=e.back?new We({color:"#ffffff",map:nc(e.base,(u,f,d)=>Hp(u,d,()=>s(u,f,()=>e.back(u,f,d)))),...r}):a,h=[a,a,a,a,l,c];return e.leather&&h.forEach(u=>{u.roughness=.34,u.clearcoat=.55,u.clearcoatRoughness=.35,u.sheen=.08}),zu.set(i,h),h}var St=new Map,D0=[];function $i(n,e){D0.push({obj:n,fn:e})}function cc(n,e,t,i,s=20){return k(new Ki(n,e,s),t,i,"item")}function Gp(n,e,t,i=1){let s=oe(n);return[-1,1].forEach(r=>{let o=cc(.13*i,.23*i,ie(e,{roughness:.5}),s);o.position.x=r*.11*i,o.rotation.z=r*Math.PI/2,o.scale.z=.55}),k(new Qe(.058*i,16,12),ie(t),s,"item"),s}function Zt(n,e,t,i,s=!1,r=64){let o=new ys(n,s);return k(new Yr(o,r,e,10,s),t,i,"item")}function U0(n,e,t,i,s){let r=k(new Qe(1,40,20,0,Math.PI*2,0,Math.PI/2),i,s,"item");return r.scale.set(n,e,t),r}var Wp=at(256,32,(n,e,t)=>{n.fillStyle="#000",n.fillRect(0,0,e,t),n.strokeStyle="#fff",n.lineWidth=6;for(let i=0;i<8;i++)n.beginPath(),n.ellipse(i*32+16,t/2,13,9,0,0,7),n.stroke()},{linear:!0,repeat:[18,1]}),hn={full:{key:"f",half:Ei,r:Kn,screenTop:.34,pods:!1},pods:{key:"p",half:Ei,r:Kn,screenTop:.34,pods:!0},baby:{key:"b",half:ba,r:_o,screenTop:.22,pods:!1}},N0=new v(0,1,0),Xp=new v,ob=new v,pa=n=>e=>po(e,n.half,n.r),ai=n=>po(ob.set(n.x,n.y-on,n.z),Ut,Nt);function z0(n,e,t,i,s=2){let r=0,o=s;for(let a=0;a<28;a++){let l=(r+o)/2;Xp.copy(t).multiplyScalar(l).add(e),n(Xp)<i?r=l:o=l}return t.clone().multiplyScalar((r+o)/2).add(e)}function ws(n,e,t,i=0){let s=new v(0,n.half[1]-n.r,0);return z0(pa(n),s,new v(Math.cos(t)*Math.sin(e),Math.sin(t),Math.cos(t)*Math.cos(e)),i)}function qu(n,e,t,i=0){let s=-1.45,r=Math.PI/2;for(let o=0;o<24;o++){let a=(s+r)/2;ws(n,e,a,i).y<t?s=a:r=a}return(s+r)/2}var io=(n,e,t,i=0)=>ws(n,e,qu(n,e,t,i),i);function co(n,e,t=.002){let i=new v,s=(r,o,a)=>n(i.set(e.x+r,e.y+o,e.z+a));return new v(s(t,0,0)-s(-t,0,0),s(0,t,0)-s(0,-t,0),s(0,0,t)-s(0,0,-t)).normalize()}function fr(n,e,t){for(let i=0;i<6;i++){let s=n(e)-t;if(Math.abs(s)<1e-4)break;e.addScaledVector(co(n,e),-s)}return e}var qp=(n,e)=>(n.quaternion.setFromUnitVectors(N0,e.clone().normalize()),n),ma=n=>Array.from({length:n},(e,t)=>-Math.PI+2*Math.PI*t/n);function es(n,e=!0){let t=n[0].length,i=e?t+1:t,s=n.length,r=new Float32Array(i*s*3),o=new Float32Array(i*s*2),a=[];for(let c=0;c<s;c++)for(let h=0;h<i;h++){let u=n[c][h%t],f=c*i+h;r[f*3]=u.x,r[f*3+1]=u.y,r[f*3+2]=u.z,o[f*2]=h/(i-1),o[f*2+1]=c/(s-1)}for(let c=0;c<s-1;c++)for(let h=0;h<i-1;h++){let u=c*i+h,f=u+1,d=u+i,g=d+1;a.push(u,f,d,f,g,d)}let l=new Ft;if(l.setAttribute("position",new _n(r,3)),l.setAttribute("uv",new _n(o,2)),l.setIndex(a),l.computeVertexNormals(),e){let c=l.attributes.normal;for(let h=0;h<s;h++){let u=h*i,f=u+t,d=c.getX(u)+c.getX(f),g=c.getY(u)+c.getY(f),y=c.getZ(u)+c.getZ(f),p=Math.hypot(d,g,y)||1;c.setXYZ(u,d/p,g/p,y/p),c.setXYZ(f,d/p,g/p,y/p)}}return l}function Es(n,{yb:e,yt:t=null,off:i=.03,n:s=72,m:r=26}){let o=ma(s),a=typeof i=="function"?i:()=>i,l=o.map(u=>qu(n,u,e(u),a(0,u))),c=o.map(u=>t?qu(n,u,t(u),a(1,u)):Math.PI/2),h=[];for(let u=0;u<=r;u++){let f=u/r;h.push(o.map((d,g)=>ws(n,d,Wt(l[g],c[g],f),a(f,d))))}return{geo:es(h),rings:h,A:o}}function Yu(n,e,{w:t,dy:i=()=>0,thick:s=.022,steps:r=7,closeU:o=!0}){let a=n.map((h,u)=>{let f=n[(u-1+n.length)%n.length],d=n[(u+1)%n.length],y=!o&&(u===0||u===n.length-1)?u===0?n[1].clone().sub(h):h.clone().sub(n[u-1]):d.clone().sub(f);return new v(-y.z,0,y.x).normalize()}),l=(h,u)=>n.map((f,d)=>f.clone().addScaledVector(a[d],t(e[d])*h).add(new v(0,i(h,e[d])+u,0))),c=[];for(let h=0;h<=r;h++)c.push(l(h/r,-s/2));for(let h=r;h>=0;h--)c.push(l(h/r,s/2));return c.push(c[0]),es(c,o)}function lr(n,e,{w:t=.06,t:i=.016,off:s=.022,closed:r=!1,seg:o=90}={}){let l=new ys(e.map(u=>fr(n,u.clone(),s+i/2)),r).getSpacedPoints(o);r&&l.pop();let c=l.length,h=l.map((u,f)=>{let d=fr(n,u.clone(),s+i/2),g=co(n,d),y=r||f>0&&f<c-1?l[(f+1)%c].clone().sub(l[(f-1+c)%c]):f===0?l[1].clone().sub(l[0]):l[f].clone().sub(l[f-1]),p=new v().crossVectors(y.normalize(),g).normalize(),m=(x,_)=>d.clone().addScaledVector(p,x*t/2).addScaledVector(g,_*i/2);return[m(1,1),m(1,-1),m(-1,-1),m(-1,1)]});return r&&h.push(h[0]),es(h,!0)}function aa(n,e,t,i,s=.01){let r=n.attributes.position;for(let o=0;o<r.count;o++){let a=r.getX(o),l=r.getY(o),c=r.getZ(o),h=It(e<0?(c-(t-i))/i:(t+i-c)/i,0,1);r.setZ(o,c+(e*(qn(Ut,Nt,a,l-on)+s)-t)*Math.pow(h,1.5))}return n.computeVertexNormals(),n}function Ou(n,e,t,i,s=.062){[-1,1].forEach(o=>{let a=[[.2,i,-.33],[.22,.79,-.12],[.22,.79,.12],[.2,.68,.33],[.2,.5,.34],[.27,.3,.29],[.39,.22,.06],[.35,.23,-.2],[.22,t,-.32]].map(([c,h,u])=>new v(o*c,h,u));k(lr(ai,a,{w:s,t:.016,off:.012}),e,n,"item").userData.underHead=!0,k(new Ze(.075,.034,.016,2,.006),De.silver,n,"item").position.copy(fr(ai,new v(o*.2,.44,.34),.032))}),k(lr(ai,[new v(-.2,.57,.33),new v(0,.57,.34),new v(.2,.57,.33)],{w:.03,t:.012,off:.03,seg:30}),e,n,"item"),k(new Ze(.06,.04,.02,2,.008),ie("#0f172a",{roughness:.4}),n,"item").position.copy(fr(ai,new v(0,.57,.34),.046))}var ab=new v(0,1.24,0);function bs(n,{dip:e=0,out:t=0,n:i=72,from:s=null,to:r=null}={}){let o=s!==null,a=new v,l=h=>Array.from({length:i},(u,f)=>{let d=o?Wt(s,r,f/(i-1)):-Math.PI+2*Math.PI*f/i,g=Math.max(0,Math.cos(d));return z0(ai,new v(0,h-e*Math.pow(g,1.6),0),new v(Math.sin(d),0,Math.cos(d)),n+t+.004)}),c=.78;for(;c>.5&&l(c).some(h=>po(a.copy(h).sub(ab),Ei,Kn)<n+.012);)c-=.005;return l(c)}function ts(n,e,t,i,s={}){let r=(o,a)=>[e+o*i,t+a*i];n.save(),s.bg&&(dn(n,e-i/2,t-i/2,i,i,i*.22),n.fillStyle=s.bg,n.fill()),n.fillStyle=s.fg||"#ffffff",n.strokeStyle=s.fg||"#ffffff",n.lineCap="butt",n.lineJoin="round",n.lineWidth=i*.08,n.font=`800 ${i*.66}px 'DM Sans', 'Arial Black', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("$",...r(0,-.08)),n.beginPath(),n.moveTo(...r(-.37,-.04)),n.lineTo(...r(-.17,.16)),n.moveTo(...r(.37,-.04)),n.lineTo(...r(.17,.16)),n.stroke(),n.beginPath(),n.moveTo(...r(-.37,.15)),n.lineTo(...r(0,.35)),n.lineTo(...r(.37,.15)),n.stroke(),n.fillStyle=s.dot||"#22c55e",n.beginPath(),n.arc(...r(.3,-.3),i*.08,0,7),n.fill(),n.restore()}var O0=(n={})=>at(256,256,(e,t,i)=>{n.fill&&(e.fillStyle=n.fill,e.fillRect(0,0,t,i)),ts(e,t/2,i/2,t*(n.size||.86),n)});function Ss(n,e,t={}){let i=new nt(t.round?new Ui(e/2,40):new vn(e,e),new We({map:O0(t),transparent:!t.fill&&!t.bg,roughness:t.roughness??.5,clearcoat:t.clearcoat??.3,alphaTest:.05}));return i.userData.part="item",n.add(i),i}var lb=.7;function cb(n,e,t=.7,i=1.06){let s=oe(null),r=new vn(1,1,12,16),o=r.attributes.position.array.slice(),a=new We({color:n,roughness:.6,sheen:1,sheenColor:new ge("#ffffff"),sheenRoughness:.5,side:en}),l=new We({color:e,roughness:.55,sheen:1,sheenColor:new ge("#ffffff"),sheenRoughness:.5,side:Ci}),c=k(r,a,s,"item"),h=k(r,l,s,"item");c.castShadow=!0,h.castShadow=!1;let u=r.attributes.position,f=d=>{for(let g=0;g<u.count;g++){let y=o[g*3]+.5,p=o[g*3+1]+.5,m=Wt(i,.6,p),x=(y-.5)*m,_=lb+Wt(-t,0,p),M=1-p,D=2*y-1,P=-.33-.16*M-.1*(1-D*D)*(.4+M)+Math.sin(d*2.3+p*5+y*3.2)*.03*M,A=-(qn(Ut,Nt,x,_-on)+.014);u.setXYZ(g,x,_,Wt(A,Math.min(A,P),bt(M/.3)))}u.needsUpdate=!0,r.computeVertexNormals()};return f(0),In(c).userData.soft.live=!0,$i(s,d=>{s.visible&&s.parent&&s.parent.visible&&f(d)}),s}var Dn={matcha:{type:"wrap",r:.095,dz:.005,dt:-.01,rf:[0,-.009,-.018],kind:"drink"},boba:{type:"wrap",r:.088,dz:.005,dt:-.01,rf:[0,0,-.009],kind:"drink"},coffee:{type:"wrap",r:.08,dz:.005,dt:-.01,rf:[0,0,-.012],kind:"drink"},icecream:{type:"wrap",r:.052,dz:.005,rf:[0,-.015,-.024],kind:"icecream"},coin:{type:"pinch",dy:.024,kind:"coin"},receipt:{type:"pinch",dy:-.03,kind:"receipt"},balloon:{type:"fist",kind:"balloon"},phone:{type:"flat",w:.13,t:.018,kind:"phone"},piggy:{type:"cradle",h:.122,kind:"piggy"}};function Yp(n,e){let t=oe(null,0,-n.half[1],0),i=n.screenTop,s=at(1024,256,(p,m,x)=>{p.fillStyle=e.crown,p.fillRect(0,0,m,x),p.fillStyle="rgba(255,255,255,0.05)";for(let _=0;_<x;_+=4)p.fillRect(0,_,m,1);p.strokeStyle=e.seam,p.lineWidth=5;for(let _=0;_<=6;_++)p.beginPath(),p.moveTo(_*m/6,x),p.lineTo(_*m/6,0),p.stroke();p.fillStyle=e.seam;for(let _=0;_<6;_++)p.beginPath(),p.arc((_+.5)*m/6,x*.2,4,0,7),p.fill();(e.backward?[0,m]:[m*.5]).forEach(_=>{p.save(),p.translate(_,x*.6),p.scale(.62,1),ts(p,0,0,x*.48,e.logo),p.restore()}),e.extra&&e.extra(p,m,x)}),r=p=>i+.04-.11*(1-Math.cos(p))/2,o=Es(n,{yb:r,off:p=>.026+.018*Math.sin(p*Math.PI)}),a=new We({map:s,roughness:.78,clearcoat:.05,sheen:.4,side:gt});k(o.geo,a,t,"item");let l=ie(e.brim,{roughness:.7,side:gt});k(new Qe(.036,16,12),l,t,"item").position.copy(ws(n,0,Math.PI/2,.035)),Zt(o.rings[0],.012,l,t,!0,144);let c=e.backward?Math.PI:0,h=p=>p-c,u=Array.from({length:41},(p,m)=>c+Wt(-1.3,1.3,m/40)),f=u.map(p=>io(n,p,r(p)+.01,.04)),d=p=>(e.backward?.3:.36)*Math.pow(Math.max(0,Math.cos(h(p)/1.3*Math.PI/2)),.55)+.004,g=(p,m)=>(e.backward?-.02*p:-.06*p-.03*p*p)-.05*(h(m)/1.3)*(h(m)/1.3)*p*Math.min(1,d(m)/.12),y=k(Yu(f,u,{closeU:!1,w:d,dy:g,thick:.024}),l,t,"item");if(y.castShadow=!0,e.edge){let p=u.map((m,x)=>{let _=f[x],M=new v(_.x,0,_.z).normalize();return _.clone().addScaledVector(M,d(m)-.004).add(new v(0,g(1,m)-.006,0))});Zt(p,.009,new si({color:"#052e16",emissive:new ge(e.edge),emissiveIntensity:1.6}),t,!1,80)}return t}var eo={bow:(n=hn.full)=>{let e=oe(null,0,-n.half[1],0),t=io(n,.95,n.half[1]-.075,.02),i=co(pa(n),t),s=Gp(e,"#f472b6","#db2777");return s.position.copy(t).addScaledVector(i,.042),s.quaternion.setFromUnitVectors(new v(0,0,1),i),s.rotateZ(-.4),e},beanie:(n=hn.full)=>{let e=oe(null,0,-n.half[1],0),t=n.screenTop,i=(f,d,g)=>at(1024,32,(y,p,m)=>{y.fillStyle=f,y.fillRect(0,0,p,m);let x=p/g;for(let _=0;_<g;_++){let M=y.createLinearGradient(_*x,0,(_+1)*x,0);M.addColorStop(0,d),M.addColorStop(.5,f),M.addColorStop(1,d),y.fillStyle=M,y.fillRect(_*x,0,x,m)}}),s=f=>t+.035-.14*(1-Math.cos(f))/2,r=Es(n,{yb:s,off:f=>.028+.05*f*f});k(r.geo,new We({map:i("#f97316","#dc5f0c",70),roughness:.95,sheen:1,sheenColor:new ge("#fed7aa"),sheenRoughness:.7,side:gt}),e,"item");let o=Es(n,{yb:f=>s(f)-.015,yt:f=>s(f)+.12,off:.062,m:6}),a=new We({map:i("#c2410c","#9a3412",90),roughness:.95,sheen:1,sheenColor:new ge("#fdba74"),sheenRoughness:.7,side:gt});k(o.geo,a,e,"item"),[o.rings[0],o.rings[o.rings.length-1]].forEach(f=>Zt(f,.026,a,e,!0,144));let l=new Qe(.11,32,24),c=l.attributes.position,h=Ta(3);for(let f=0;f<c.count;f++){let d=1+(h()-.5)*.16;c.setXYZ(f,c.getX(f)*d,c.getY(f)*d,c.getZ(f)*d)}l.computeVertexNormals();let u=ws(n,0,Math.PI/2,.078);return k(l,ie("#fdba74",{roughness:1,clearcoat:0,sheen:1,sheenColor:new ge("#fff7ed")}),e,"item").position.copy(u).add(new v(0,.085,0)),e},cap:(n=hn.full)=>Yp(n,{crown:"#2563eb",seam:"#1e40af",brim:"#1e3a8a",logo:{fg:"#ffffff",dot:"#4ade80"}}),foundercap:(n=hn.full)=>Yp(n,{crown:"#0d0f12",seam:"#1f2937",brim:"#08090b",logo:{fg:"#ffffff",dot:"#22c55e"},backward:!0,edge:"#22c55e",extra:(e,t,i)=>{e.fillStyle="#050608",e.beginPath(),e.ellipse(t*.5,i,t*.055,i*.3,0,Math.PI,0),e.fill(),e.fillStyle="#374151",dn(e,t*.43,i*.84,t*.14,i*.07,6),e.fill(),e.fillStyle="#9ca3af",[.455,.48,.505,.53].forEach(s=>{e.beginPath(),e.arc(t*s,i*.875,3.5,0,7),e.fill()}),e.save(),e.translate(t*.5,i*.52),e.scale(.62,1),ts(e,0,0,i*.42,{fg:"#ffffff",dot:"#22c55e"}),e.restore()}}),bucket:(n=hn.full)=>{let e=oe(null,0,-n.half[1],0),t=n.screenTop,i=at(512,128,(c,h,u)=>{c.fillStyle="#84cc16",c.fillRect(0,0,h,u),c.fillStyle="rgba(0,0,0,0.07)";for(let f=0;f<h;f+=3)c.fillRect(f,0,1,u);for(let f=0;f<u;f+=3)c.fillRect(0,f,h,1)}),s=new We({map:i,roughness:.85,sheen:.5,side:gt}),r=c=>t+.03-.05*(1-Math.cos(c))/2,o=Es(n,{yb:r,off:c=>.034+.03*c});k(o.geo,s,e,"item");let a=Es(n,{yb:c=>r(c)+.005,yt:c=>r(c)+.065,off:.05,m:3});k(a.geo,ie("#4d7c0f",{roughness:.7,side:gt}),e,"item");let l=k(Yu(o.rings[0],o.A,{w:()=>.21,dy:c=>-.075*c-.025*c*c,thick:.026}),s,e,"item");return l.castShadow=!0,e},headphones:(n=hn.full)=>{let e=oe(null,0,-n.half[1],0),t=pa(n),i=-.02,s=n.pods?.745:n.half[0]+.004,r=s+.095,o=ie("#1f2937",{roughness:.38,clearcoat:.6}),a=ie("#f43f5e",{roughness:.7,sheen:.6}),l=[];for(let u=0;u<=20;u++){let f=Wt(.22,Math.PI-.22,u/20);l.push(ws(n,f<Math.PI/2?Math.PI/2:-Math.PI/2,f<Math.PI/2?f:Math.PI-f,.05))}k(lr(t,l,{w:.1,t:.04,off:.03,seg:80}),o,e,"item");let c=k(new Ji(.032,.34,6,16),a,e,"item");c.rotation.z=Math.PI/2,c.position.copy(ws(n,0,Math.PI/2,.034)),c.scale.set(1,1,1.3);let h=new We({map:O0({fill:"#1f2937",size:.62}),roughness:.4,clearcoat:.6});return[-1,1].forEach(u=>{let f=l[u>0?0:l.length-1],d=k(new He(.17,.17,.13,40),[o,h,h],e,"item");d.rotation.z=Math.PI/2,d.rotation.x=u>0?0:Math.PI,d.position.set(u*r,i,0);let g=k(new He(.135,.135,.032,32),a,e,"item");g.rotation.z=Math.PI/2,g.position.set(u*(s+.016),i,0),Zt([f,new v(u*Wt(f.x*u,r,.6),Wt(f.y,i+.17,.55),0),new v(u*r,i+.165,0)],.022,De.silver,e,!1,16)}),e},crown:(n=hn.full)=>{let e=oe(null,0,-n.half[1],0),t=De.gold,i=ma(72),s=n.half[1]-.075,r=.16,o=i.map(l=>io(n,l,s,.022)),a=(l,c)=>o.map(h=>new v(h.x*l,h.y+c,h.z*l));k(es([a(1,0),a(1.03,r*.5),a(1.05,r)]),t,e,"item"),k(es([a(.985,0),a(1.015,r*.5),a(1.035,r)]),ie("#a16207",{roughness:.5,metalness:.6,side:en}),e,"item"),Zt(a(1.005,.004),.017,t,e,!0,144),Zt(a(1.045,r),.015,t,e,!0,144);for(let l=0;l<8;l++){let c=Math.round((l+.5)*72/8)%72,h=a(1.045,r)[c],u=new v(h.x,0,h.z).normalize(),f=oe(e);f.position.copy(h),qp(f,N0.clone().addScaledVector(u,.22));let d=cc(.05,.16,t,f,4);d.position.y=.075,d.rotation.y=Math.PI/4,k(new Qe(.026,12,10),t,f,"item").position.y=.165}return[["#ef4444",0],["#3b82f6",.62],["#10b981",-.62]].forEach(([l,c])=>{let h=Math.round((c+Math.PI)/(2*Math.PI)*72)%72,u=a(1.03,r*.48)[h],f=new v(u.x,0,u.z).normalize(),d=k(new $o(.042),new We({color:l,roughness:.05,metalness:.1,clearcoat:1,emissive:l,emissiveIntensity:.25}),e,"item");d.position.copy(u).addScaledVector(f,.012),d.scale.set(1,1.2,.55),d.lookAt(d.position.clone().add(f))}),e},hoodie_hood:()=>{let n=oe(null),e=ie("#64748b",{roughness:.85,clearcoat:0,sheen:.6}),t=bs(.08,{out:.02,from:1.1,to:Math.PI*2-1.1,n:40}),i=t[0].y;In(Zt(t,.08,e,n,!1,48)),[t[0],t[t.length-1]].forEach(r=>{In(k(new Qe(.08,20,14),e,n,"item")).position.copy(r)});let s=ie("#e2e8f0",{roughness:.8});return[-1,1].forEach(r=>{let o=fr(ai,new v(r*.1,i-.02,.33),.04),a=fr(ai,new v(r*.11,i-.17,.34),.04);In(Zt([o,o.clone().lerp(a,.5),a],.009,s,n,!1,10)),In(k(new Qe(.016,10,8),s,n,"item")).position.copy(a)}),n},bowtie:()=>{let n=ua(Gp(null,"#f43f5e","#be123c",.72));return n.position.set(0,.6,.36),n},scarf:()=>{let n=oe(null),e=ie("#10b981",{roughness:.9,clearcoat:0,sheen:1,sheenColor:new ge("#a7f3d0")}),t=bs(.07),i=t[t.length/2];In(Zt(t,.07,e,n,!0,96));let s=In(k(new Ze(.14,.34,.05,3,.02),ie("#047857",{roughness:.9,clearcoat:0}),n,"item")),r=i.y-.17;return s.position.set(.17,r,qn(Ut,Nt,.17,r-on)+.032),s.rotation.z=.14,n},chain:()=>{let n=oe(null),e=bs(.018,{dip:.19}),t=e[e.length/2],i=De.gold.clone();i.bumpMap=Wp,i.bumpScale=2,In(Zt(e,.018,i,n,!0,120));let s=t.y-.065,r=ua(k(new He(.068,.068,.022,32),De.gold,n,"item"));return r.rotation.x=Math.PI/2,r.position.set(0,s,qn(Ut,Nt,0,s-on)+.016),n},chain67:()=>{let n=oe(null),e=bs(.022,{dip:.16}),t=e[e.length/2],i=De.silver.clone();i.bumpMap=Wp,i.bumpScale=3,In(Zt(e,.022,i,n,!0,120));let s=ua(oe(n,0,t.y+.005,qn(Ut,Nt,0,t.y-.11-on)+.04)),r=new Cn,o=.24,a=.16,l=.045;r.moveTo(-o/2+l,-a/2),r.lineTo(o/2-l,-a/2),r.quadraticCurveTo(o/2,-a/2,o/2,-a/2+l),r.lineTo(o/2,a/2-l),r.quadraticCurveTo(o/2,a/2,o/2-l,a/2),r.lineTo(-o/2+l,a/2),r.quadraticCurveTo(-o/2,a/2,-o/2,a/2-l),r.lineTo(-o/2,-a/2+l),r.quadraticCurveTo(-o/2,-a/2,-o/2+l,-a/2),k(new Ni(r,{depth:.025,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:3}),De.gold,s,"item").position.set(0,-.11,-.005);let h=at(256,172,(d,g,y)=>{let p=d.createLinearGradient(0,0,0,y);p.addColorStop(0,"#fff3c4"),p.addColorStop(.5,"#f5c542"),p.addColorStop(1,"#b7791f"),d.clearRect(0,0,g,y),d.font=`800 ${y*.82}px 'DM Sans', 'Arial Black', Arial, sans-serif`,d.textAlign="center",d.textBaseline="middle",d.lineWidth=10,d.strokeStyle="#7c4a03",d.strokeText("67",g/2,y*.56),d.fillStyle=p,d.fillText("67",g/2,y*.56),d.fillStyle="#ffffff";for(let m=0;m<22;m++){let x=m/22,_=x<.5?Wt(10,g-10,x*2):Wt(g-10,10,(x-.5)*2),M=x<.5?9:y-9;d.beginPath(),d.arc(_,M,5,0,7),d.fill()}}),u=new nt(new vn(.235,.158),new We({map:h,transparent:!0,metalness:.7,roughness:.25,emissive:"#ffffff",emissiveMap:h,emissiveIntensity:.35}));u.position.set(0,-.11,.032),u.userData.part="item",s.add(u);let f=k(new Pn(.025,.008,8,16),De.silver,s,"item");return f.position.y=-.02,$i(s,d=>{s.rotation.z=Math.sin(d*1.7)*.06}),s.userData.sparkle=!0,n},matcha:()=>{let n=oe(null,0,0,0),e=at(64,256,(l,c,h)=>{let u=l.createLinearGradient(0,0,0,h);u.addColorStop(0,"#9bd067"),u.addColorStop(.42,"#7cb342"),u.addColorStop(.55,"#c8dfa6"),u.addColorStop(.62,"#f4f1e6"),u.addColorStop(1,"#f7f4ea"),l.fillStyle=u,l.fillRect(0,0,c,h),l.fillStyle="rgba(124,179,66,0.5)";for(let f=0;f<5;f++)l.beginPath(),l.ellipse(fe(0,c),fe(h*.5,h*.75),fe(6,16),fe(10,26),0,0,7),l.fill()});k(new He(.088,.07,.22,32),new We({map:e,roughness:.25,clearcoat:.5}),n,"item").position.y=0;let t=k(new He(.098,.078,.27,32,1,!0),De.glass,n,"item");t.position.y=.02,t.castShadow=!1;let i=k(new Qe(.1,28,12,0,Math.PI*2,0,Math.PI/2),De.glass,n,"item");i.scale.y=.42,i.position.y=.155,i.castShadow=!1;let s=k(new Pn(.099,.008,8,32),ie("#e2e8f0"),n,"item");s.rotation.x=Math.PI/2,s.position.y=.155;for(let l=0;l<3;l++){let c=k(new Ze(.055,.055,.055,2,.012),new We({color:"#e0f2fe",roughness:.05,transparent:!0,opacity:.55,clearcoat:1}),n,"item");c.position.set(fe(-.03,.03),.075+l*.02,fe(-.03,.03)),c.rotation.set(fe(0,3),fe(0,3),0)}let r=k(new He(.013,.013,.36,12),ie("#34d399",{roughness:.3}),n,"item");r.position.set(.03,.2,0),r.rotation.z=-.18;let o=k(new He(.094,.084,.07,32,1,!0),ie("#f4f1e6",{roughness:.9,clearcoat:0,side:gt}),n,"item");o.position.y=.03;let a=at(128,40,(l,c,h)=>{l.fillStyle="#f4f1e6",l.fillRect(0,0,c,h),l.fillStyle="#4d7c0f",l.beginPath(),l.ellipse(c*.5,h*.5,16,8,-.5,0,7),l.fill(),l.font="700 14px 'DM Sans', Arial",l.fillStyle="#365314",l.textAlign="left",l.fillText("matcha",c*.6,h*.62),l.textAlign="right",l.fillText("matcha",c*.4,h*.62)});return o.material=new We({map:a,roughness:.9,side:gt}),n},boba:()=>{let n=oe(null,0,0,0);k(new He(.088,.07,.22,32),ie("#c08457",{roughness:.3}),n,"item");let e=k(new He(.098,.078,.27,32,1,!0),De.glass,n,"item");e.position.y=.02,e.castShadow=!1;let t=k(new Ui(.1,32),new We({color:"#fbcfe8",transparent:!0,opacity:.7,roughness:.1,clearcoat:1}),n,"item");t.rotation.x=-Math.PI/2,t.position.y=.155;let i=ie("#1f1308",{roughness:.15,clearcoat:1});for(let r=0;r<12;r++){let o=r*2.4;k(new Qe(.019,12,10),i,n,"item").position.set(Math.cos(o)*.045*(r%3?1:.4),-.085+Math.floor(r/6)*.03,Math.sin(o)*.045*(r%3?1:.4))}let s=k(new He(.02,.02,.38,14),ie("#f472b6",{roughness:.3}),n,"item");return s.position.set(.025,.19,0),s.rotation.z=-.16,n},coin:()=>{let n=oe(null,0,0,0);n.userData.baseY=.11;let e=at(256,256,(s,r,o)=>{s.fillStyle="#f5c542",s.fillRect(0,0,r,o),C0(s,r/2,o/2,r*.46)}),t=new We({map:e,metalness:.9,roughness:.25,clearcoat:.6}),i=k(new He(.13,.13,.034,48),[De.gold,t,t],n,"item");return i.rotation.x=Math.PI/2,n.userData.sparkle=!0,n},balloon:()=>{let n=oe(null),e=10,t=.82,i=t/e,s=Array.from({length:e+1},(y,p)=>new v(-.35*(p/e),i*p,.08*(p/e))),r=s.map(y=>y.clone()),o=s.map(()=>new v),a=!1,l=new Ft().setFromPoints(s),c=new Il(l,new qr({color:"#e2e8f0"}));n.add(c);let h=oe(n),u=k(new Qe(.2,40,28),ie("#fb7185",{roughness:.1,clearcoat:1}),h,"item");u.scale.set(1,1.16,1),u.position.y=.23;let f=k(new Qe(.04,12,10),new jt({color:"#ffffff",transparent:!0,opacity:.6}),h,"item");f.position.set(-.07,.33,.15),f.scale.set(1,1.6,.4),cc(.035,.05,ie("#e11d48"),h).position.y=0;let d=new v,g=new v;return $i(n,(y,p)=>{if(!$n(n)){a=!1;return}if(n.updateWorldMatrix(!0,!1),n.getWorldPosition(d),!a){for(let A=0;A<=e;A++)o[A].copy(s[A]).applyMatrix4(n.matrixWorld),r[A].copy(o[A]);a=!0}let m=Math.min(p||.016,.033);for(let A=1;A<=e;A++){let F=g.copy(o[A]).sub(r[A]).multiplyScalar(.94);r[A].copy(o[A]);let E=A===e?3.2:.6;o[A].add(F),o[A].y+=E*m*m,o[A].x+=Math.sin(y*1.1+A)*12e-5}o[0].copy(d);for(let A=0;A<6;A++)for(let F=0;F<e;F++){let E=o[F],b=o[F+1];g.copy(b).sub(E);let L=g.length()||1e-6,I=(L-i*vt.scale.y)/L;F===0?b.addScaledVector(g,-I):(E.addScaledVector(g,.5*I),b.addScaledVector(g,-.5*I))}let x=ft.worldToLocal(o[e].clone().add(new v(0,.23*vt.scale.y,0))),_=po(x,Ei,Kn)-.26;if(_<0){let A=x.clone().addScaledVector(co(pa(hn.full),x),-_);o[e].add(ft.localToWorld(A).sub(ft.localToWorld(x.clone())))}$n(Mi)&&[[.23,.27],[0,.07]].forEach(([A,F])=>{let E=Mi.worldToLocal(o[e].clone().add(new v(0,A*vt.scale.y,0))),b=po(E,Ut,Nt)-(F+.04)/Math.max(.001,Math.min(_t.scale.x,_t.scale.y,_t.scale.z)*vt.scale.x);if(b<0){let L=V=>po(V,Ut,Nt),I=E.clone().addScaledVector(co(L,E),-b);o[e].add(Mi.localToWorld(I).sub(Mi.localToWorld(E.clone())))}}),Nc.forEach(A=>{if(!$n(A))return;A.getWorldPosition(g);let F=o[e].clone().add(new v(0,.23*vt.scale.y,0)),E=F.distanceTo(g),b=(.135+.26)*vt.scale.y;E<b&&o[e].add(F.sub(g).multiplyScalar((b-E)/Math.max(E,1e-4)))});let M=new yt().copy(n.matrixWorld).invert(),D=l.attributes.position;for(let A=0;A<=e;A++)g.copy(o[A]).applyMatrix4(M),D.setXYZ(A,g.x,g.y,g.z);D.needsUpdate=!0,l.computeBoundingSphere(),g.copy(o[e]).applyMatrix4(M),h.position.copy(g);let P=o[e].clone().sub(o[e-1]).normalize();h.rotation.z=-Math.atan2(P.x,P.y)*.6,h.rotation.x=Math.atan2(P.z,P.y)*.6}),n},backpack:()=>{let n=oe(null),e=ie("#f59e0b",{roughness:.62,sheen:.3}),t=ie("#b45309",{roughness:.6}),i=.6,s=.46,r=.24,o=.47,a=-.312,l=new Ze(i,s,r,6,.1);l.translate(0,o,a-r/2),aa(l,-1,a,r,.008),k(l,e,n,"item");let c=new Ze(.42,.24,.09,4,.04);c.translate(0,o-.07,a-r+.015),k(c,t,n,"item");let h=Ss(n,.15,{bg:"#78350f",size:.8,roughness:.6});return h.rotation.y=Math.PI,h.position.set(0,o-.06,a-r-.032),Zt([new v(-.22,o+.17,a-r+.01),new v(-.1,o+.215,a-r*.55),new v(.1,o+.215,a-r*.55),new v(.22,o+.17,a-r+.01)],.008,t,n,!1,24),k(new Ze(.03,.05,.012,2,.005),De.silver,n,"item").position.set(.22,o+.15,a-r+0),k(new Pn(.06,.016,8,20,Math.PI),t,n,"item").position.set(0,o+s/2-.01,a-r*.45),Ou(n,ie("#92400e",{roughness:.7}),o-.16,o+.2),n},cape:()=>cb("#8b5cf6","#6d28d9"),wings:()=>{let n=oe(null),e=new Cn;e.moveTo(0,0),e.bezierCurveTo(.15,.35,.55,.58,.8,.52),e.quadraticCurveTo(.74,.32,.65,.34),e.quadraticCurveTo(.58,.16,.47,.2),e.quadraticCurveTo(.37,.02,.26,.08),e.quadraticCurveTo(.13,-.08,0,0);let t=new Ni(e,{depth:.022,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2});t.translate(0,0,-.011);let i=new We({color:"#e0f2fe",roughness:.25,sheen:1,sheenColor:new ge("#bae6fd"),clearcoat:.6,iridescence:.7,transmission:.25,thickness:.05}),s=new Ze(.22,.16,.1,3,.045);s.translate(0,.52,-.36),aa(s,-1,-.312,.1,.006),k(s,ie("#e0f2fe",{roughness:.35,clearcoat:.6}),n,"item");let r=[-1,1].map(o=>{let a=oe(n,o*.07,.5,-.41),l=oe(a);l.rotation.set(-.62,0,o*.18);let c=k(t,i,l,"item");return c.scale.x=o,a});return $i(n,o=>{let a=.28+Math.sin(o*4.2)*.2;r[0].rotation.y=a,r[1].rotation.y=-a}),n},jetpack:()=>{let n=oe(null),e=ie("#334155",{roughness:.4,clearcoat:.5}),t=-.312,i=.47,s=new Ze(.5,.4,.09,4,.04);s.translate(0,i,t-.045),aa(s,-1,t,.09,.006),k(s,e,n,"item");let r=at(512,256,(a,l,c)=>{let h=a.createLinearGradient(0,0,l,0);h.addColorStop(0,"#94a3b8"),h.addColorStop(.5,"#e2e8f0"),h.addColorStop(1,"#94a3b8"),a.fillStyle="#cbd5e1",a.fillRect(0,0,l,c),a.fillStyle="#ef4444",a.fillRect(0,c*.06,l,c*.07),a.fillRect(0,c*.87,l,c*.07),ts(a,l*.5,c*.5,c*.46,{fg:"#0f172a",dot:"#16a34a"})}),o=new We({map:r,metalness:.75,roughness:.28,clearcoat:.6});return[-1,1].forEach(a=>{let l=a*.155,c=t-.09-.075;k(new He(.105,.105,.36,32),o,n,"item").position.set(l,i+.02,c),U0(.105,.1,.105,ie("#ef4444",{roughness:.3,clearcoat:1}),n).position.set(l,i+.2,c),k(new He(.058,.085,.08,20),e,n,"item").position.set(l,i-.2,c);let h=new nt(new Ki(.07,.3,16),new jt({color:"#fb923c",transparent:!0,opacity:.85,blending:Pi,depthWrite:!1}));h.rotation.x=Math.PI,h.position.set(l,i-.38,c),n.add(h);let u=new nt(new Ki(.035,.18,12),new jt({color:"#fde68a",transparent:!0,opacity:.95,blending:Pi,depthWrite:!1}));u.rotation.x=Math.PI,u.position.set(l,i-.33,c),n.add(u),$i(h,()=>{let f=.8+Math.random()*.45;h.scale.set(1,f,1),u.scale.set(1,.7+Math.random()*.5,1)})}),Ou(n,ie("#1f2937",{roughness:.6}),i-.14,i+.18),n.userData.hover=!0,n},bumbag:()=>{let n=oe(null),e=[];for(let l=0;l<16;l++){let c=l/16*Math.PI*2;e.push(new v(Math.sin(c)*.42,.37,Math.cos(c)*.34))}k(lr(ai,e,{w:.045,t:.014,off:.01,closed:!0,seg:120}),ie("#1f2937",{roughness:.6}),n,"item");let t=.31,i=new Ze(.34,.17,.12,4,.055);i.translate(0,.35,t+.06),aa(i,1,t,.12,.012),k(i,ie("#ec4899",{roughness:.5}),n,"item");let s=t+.12+.002;return k(new ni(.27,.008,.008),ie("#9d174d"),n,"item").position.set(0,.395,s-.01),Ss(n,.085,{bg:"#ffffff",fg:"#ec4899",dot:"#22c55e",size:.8}).position.set(0,.338,s),k(new Ze(.02,.035,.008,2,.004),De.silver,n,"item").position.set(.12,.38,s),n},crossbody:()=>{let n=oe(null),e=[new v(.3,.8,0),new v(.22,.7,.3),new v(0,.52,.33),new v(-.24,.36,.3),new v(-.42,.3,0),new v(-.24,.38,-.3),new v(.02,.56,-.33),new v(.24,.72,-.28)];k(lr(ai,e,{w:.04,t:.012,off:.01,closed:!0,seg:120}),ie("#7c2d12",{roughness:.6}),n,"item").userData.underHead=!0;let t=.27,i=new Ze(.25,.2,.08,3,.03);i.translate(-.26,.31,t+.04),aa(i,1,t,.08,.012),k(i,ie("#a16207",{roughness:.55}),n,"item");let s=qn(Ut,Nt,-.26,.36-on)+.012+.08,r=k(new Ze(.25,.1,.02,3,.008),ie("#854d0e",{roughness:.55}),n,"item");r.position.set(-.26,.37,s),r.rotation.y=-.35;let o=Ss(n,.07,{bg:"#fde68a",fg:"#78350f",dot:"#16a34a",size:.8,round:!0});return o.position.set(-.26,.36,s+.012),o.rotation.y=-.35,n},moneysack:()=>{let n=oe(null,.85,0,.3),e=[[.001,0],[.12,.01],[.2,.06],[.23,.15],[.2,.25],[.12,.31],[.06,.34],[.08,.38],[.11,.41],[.001,.42]].map(([r,o])=>new j(r,o)),t=at(256,128,(r,o,a)=>{r.fillStyle="#d6b37a",r.fillRect(0,0,o,a),r.fillStyle="#78350f",r.font=`800 ${a*.5}px 'DM Sans', Arial`,r.textAlign="center",r.textBaseline="middle",r.fillText("\xA3",o*.5,a*.58)});k(new Yo(e,36,Math.PI),new We({map:t,roughness:.9,sheen:.6}),n,"item").scale.set(1,1,.9);let s=k(new Pn(.065,.015,8,20),ie("#a16207",{roughness:.8}),n,"item");return s.rotation.x=Math.PI/2,s.position.y=.345,n.rotation.set(0,-.6,-.05),n.userData.sparkle=!0,n},round:()=>{let n=oe(null),e=ie("#f59e0b",{roughness:.3,metalness:.3});[-1,1].forEach(s=>{k(new Pn(.125,.02,10,36),e,n,"item").position.set(s*.18,0,.05)});let t=k(new He(.014,.014,.11,8),e,n,"item");t.rotation.z=Math.PI/2,t.position.set(0,.03,.05);let i=new We({color:"#fff7ed",transparent:!0,opacity:.12,roughness:0,clearcoat:1});return[-1,1].forEach(s=>{let r=k(new Ui(.115,32),i,n,"item");r.position.set(s*.18,0,.05),r.castShadow=!1}),n},star:()=>{let n=oe(null),e=new Cn,t=new _s;for(let o=0;o<10;o++){let a=o/10*Math.PI*2+Math.PI/2,l=o%2?.075:.16,c=Math.cos(a)*l,h=Math.sin(a)*l;o?e.lineTo(c,h):e.moveTo(c,h);let u=o%2?.045:.105,f=Math.cos(a)*u,d=Math.sin(a)*u;o?t.lineTo(f,d):t.moveTo(f,d)}e.holes.push(t);let i=new Ni(e,{depth:.025,bevelEnabled:!0,bevelThickness:.01,bevelSize:.008,bevelSegments:2}),s=ie("#f472b6",{roughness:.25});[-1,1].forEach(o=>k(i,s,n,"item").position.set(o*.18,0,.03));let r=k(new He(.014,.014,.1,8),s,n,"item");return r.rotation.z=Math.PI/2,r.position.set(0,.02,.045),n},shades:()=>{let n=oe(null),e=new Cn,t=.28,i=.19,s=.07;e.moveTo(-t/2+s,-i/2),e.lineTo(t/2-s,-i/2),e.quadraticCurveTo(t/2,-i/2,t/2,-i/2+s),e.lineTo(t/2,i/2),e.lineTo(-t/2,i/2),e.lineTo(-t/2,-i/2+s),e.quadraticCurveTo(-t/2,-i/2,-t/2+s,-i/2);let r=new Ni(e,{depth:.02,bevelEnabled:!0,bevelThickness:.012,bevelSize:.012,bevelSegments:3}),o=new We({color:"#0b0f19",roughness:.04,clearcoat:1,transparent:!0,opacity:.9,metalness:.2});return[-1,1].forEach(l=>k(r,o,n,"item").position.set(l*.18,0,.03)),k(new Ze(.62,.035,.03,2,.012),ie("#111827",{roughness:.3}),n,"item").position.set(0,.095,.05),n},visor:()=>{let n=oe(null),e=new We({color:"#22d3ee",emissive:"#0891b2",emissiveIntensity:.7,roughness:.05,transparent:!0,opacity:.55,clearcoat:1,side:gt,depthWrite:!1}),t=k(ar(1.18,.22,0,.02,Ei,Kn,.055,40,6),e,n,"item"),i=k(ar(.92,.18,0,-.016,ba,_o,.05,40,6),e,n,"item");t.castShadow=i.castShadow=!1,n.userData.full=t,n.userData.baby=i;let s=new jt({color:"#ecfeff"}),r=new nt(ar(.3,.018,-.3,.07,Ei,Kn,.062,10,1),s);return n.add(r),n.userData.full2=r,n},tophat:(n=hn.full)=>{let e=oe(null,0,-n.half[1],0),t=ie("#111827",{roughness:.4,clearcoat:.5,side:gt}),i=ma(72),s=n.half[1]-.1,r=.5,o=i.map(f=>io(n,f,s,.03)),a=(f,d)=>o.map(g=>new v(g.x*f,d,g.z*f)),c=[[0,1],[.12,.98],[.55,.965],[.9,.995],[.98,1]].map(([f,d])=>a(d,s+f*r));c.push(a(.985,s+r),a(.7,s+r),a(.3,s+r),a(0,s+r)),k(es(c),t,e,"item"),k(es([a(1.012,s+.012),a(.995,s+.1)]),ie("#dc2626",{roughness:.55,side:gt}),e,"item"),k(new Ze(.085,.06,.02,2,.008),De.gold,e,"item").position.copy(a(1,s+.056)[36]).add(new v(0,0,.012));let u=k(Yu(a(1,s+.004),i,{w:()=>.13,dy:(f,d)=>(.08*Math.pow(Math.sin(d),2)-.012)*f*f,thick:.024}),t,e,"item");return u.castShadow=!0,e},beret:(n=hn.full)=>{let e=oe(null,0,-n.half[1],0),t=ie("#b91c1c",{roughness:.92,clearcoat:0,sheen:1,sheenColor:new ge("#fecaca"),side:gt}),i=h=>n.half[1]-.115+.045*Math.sin(h),s=Es(n,{yb:i,yt:h=>i(h)+.045,off:.024,m:3});k(s.geo,t,e,"item");let r=s.rings[s.rings.length-1],o=Math.max(...r.map(h=>h.y)),l=[[1,0],[1.13,.025],[1.23,.06],[1.25,.1],[1.13,.145],[.8,.18],[.42,.198],[0,.205]].map(([h,u],f)=>r.map(d=>new v(d.x*h+.08*(f/7)*h,Wt(d.y,o,bt(f/3))+u,d.z*h)));return k(es(l),t,e,"item"),k(new He(.018,.028,.06,10),t,e,"item").position.set(.08,o+.225,0),e},party:(n=hn.full)=>{let e=oe(null,0,-n.half[1],0),t=at(256,256,(c,h,u)=>{c.fillStyle="#f472b6",c.fillRect(0,0,h,u),c.fillStyle="#fde047";for(let d=-h;d<h*2;d+=46)c.save(),c.translate(d,0),c.rotate(.6),c.fillRect(0,-u,20,u*3),c.restore();c.fillStyle="#60a5fa";let f=Ta(5);for(let d=0;d<26;d++)c.beginPath(),c.arc(f()*h,f()*u,5,0,7),c.fill()}),i=ws(n,Math.PI*.4,.74,0),s=co(pa(n),i),r=oe(e);r.position.copy(i).addScaledVector(s,.004),qp(r,s);let o=k(new Ki(.17,.42,40,1,!0),new We({map:t,roughness:.55,clearcoat:.3,side:gt}),r,"item");o.position.y=.21;let a=k(new Qe(.055,18,14),ie("#fde047",{roughness:.95,clearcoat:0,sheen:1}),r,"item");a.position.y=.43;let l=k(new Pn(.165,.026,10,40),ie("#ffffff",{roughness:.95,clearcoat:0,sheen:1}),r,"item");return l.rotation.x=Math.PI/2,l.position.y=.03,$i(a,c=>{a.position.x=Math.sin(c*3)*.008}),e},chef:(n=hn.full)=>{let e=oe(null,0,-n.half[1],0),t=n.screenTop,i=ie("#f8fafc",{roughness:.9,clearcoat:0,sheen:.8,sheenColor:new ge("#ffffff"),side:gt}),s=u=>t+.035-.07*(1-Math.cos(u))/2,r=Es(n,{yb:s,yt:u=>s(u)+.15,off:.03,m:6});k(r.geo,i,e,"item");let o=r.rings[r.rings.length-1],a=Math.max(...o.map(u=>u.y)),l=r.A,c=[[1,0],[1.1,.05],[1.2,.15],[1.23,.26],[1.15,.36],[.93,.43],[.56,.47],[.22,.485],[0,.49]],h=c.map(([u,f],d)=>o.map((g,y)=>{let p=1+.05*Math.sin(l[y]*9)*Math.sin(Math.PI*d/(c.length-1));return new v(g.x*u*p,Wt(g.y,a,Math.min(1,d/2))+f,g.z*u*p)}));return k(es(h),i,e,"item"),Zt(r.rings[0],.014,ie("#e2e8f0",{roughness:.9}),e,!0,144),e},flowercrown:(n=hn.full)=>{let e=oe(null,0,-n.half[1],0),t=ma(64),i=t.map(a=>io(n,a,n.half[1]-.13,.026)),s=ie("#16a34a",{roughness:.7});Zt(i,.02,s,e,!0,128);let r=ie("#22c55e",{roughness:.6});for(let a=2;a<64;a+=5){let l=i[a],c=i[(a+1)%64],h=k(new Qe(1,12,8),r,e,"item");h.position.copy(l).add(new v(0,.012,0)),h.scale.set(.045,.012,.022),h.lookAt(c.clone().add(new v(0,.04,0)))}let o=["#f9a8d4","#fde047","#ffffff","#c4b5fd","#fb7185","#fde047","#f9a8d4","#ffffff","#c4b5fd"];return o.forEach((a,l)=>{let c=i[Math.round(l*64/o.length)%64],h=new v(c.x,0,c.z).normalize().add(new v(0,.75,0)).normalize(),u=oe(e);u.position.copy(c).addScaledVector(h,.012),u.quaternion.setFromUnitVectors(new v(0,0,1),h);for(let f=0;f<5;f++){let d=f/5*Math.PI*2,g=k(new Qe(.035,12,10),ie(a,{roughness:.5,sheen:1}),u,"item");g.position.set(Math.cos(d)*.038,Math.sin(d)*.038,0),g.scale.z=.45}k(new Qe(.022,10,8),ie("#f59e0b"),u,"item").position.z=.012}),e},foundershades:()=>{let n=oe(null),e=ie("#0b0b0c",{roughness:.25,metalness:.6}),t=new We({color:"#020403",roughness:.05,clearcoat:1,metalness:.3}),i=new We({color:"#020403",roughness:.05,clearcoat:1,metalness:.3,emissive:new ge("#ffffff"),emissiveMap:I0.tex,emissiveIntensity:.9});[-1,1].forEach(r=>{let o=k(new He(1,1,.02,40),t,n,"item");o.rotation.x=Math.PI/2,o.scale.set(.135,1,.085),o.position.set(r*.19,0,.035);let a=k(new Ui(1,40),i,n,"item");a.scale.set(.133,.083,1),a.position.set(r*.19,0,.0455);let l=k(new Pn(1,.1,10,48),e,n,"item");l.scale.set(.137,.088,.12),l.position.set(r*.19,0,.046)});let s=k(new He(.008,.008,.12,8),e,n,"item");return s.rotation.z=Math.PI/2,s.position.set(0,.03,.05),n},founder_collar:()=>{let e=ie("#6b4226",{roughness:.34,clearcoat:.55}),t=oe(null),i=bs(.06,{out:.03,from:.55,to:Math.PI*2-.55,n:64});return In(Zt(i,.06,e,t,!1,96)),[i[0],i[i.length-1]].forEach(s=>{In(k(new Qe(.06,20,14),e,t,"item")).position.copy(s)}),t},puffer_collar:()=>In(Zt(bs(.075,{out:.04}),.075,ie("#0ea5e9",{roughness:.4,clearcoat:.7}),null,!0,120)),medal:()=>{let n=oe(null);[-1,1].forEach(i=>{let s=In(k(new Ze(.07,.26,.012,2,.004),ie(i<0?"#2563eb":"#dc2626",{roughness:.6}),n,"item"));s.position.set(i*.055,.6,qn(Ut,Nt,i*.055,.6-on)+.012),s.rotation.z=i*.38});let e=at(256,256,(i,s,r)=>{let o=i.createRadialGradient(s*.4,r*.35,10,s/2,r/2,s/2);o.addColorStop(0,"#fff3c4"),o.addColorStop(.6,"#f5c542"),o.addColorStop(1,"#b7791f"),i.fillStyle=o,i.fillRect(0,0,s,r),i.fillStyle="#7c4a03",i.font=`800 ${r*.55}px -apple-system, Arial, sans-serif`,i.textAlign="center",i.textBaseline="middle",i.fillText("1",s/2,r*.54)}),t=ua(k(new He(.085,.085,.02,40),[De.gold,new We({map:e,metalness:.8,roughness:.25,clearcoat:.7}),De.gold],n,"item"));return t.rotation.x=Math.PI/2,t.position.set(0,.47,qn(Ut,Nt,0,.47-on)+.03),n.userData.sparkle=!0,n},pearls:()=>{let n=oe(null),e=new We({color:"#fdf8f2",roughness:.15,clearcoat:1,sheen:1,sheenColor:new ge("#fbcfe8"),iridescence:.4});return bs(.024,{dip:.15,n:30}).forEach(t=>{let i=ua(k(new Qe(.024,14,10),e,n,"item"));i.position.copy(t),i.userData.onRing=!0}),n},bandana:()=>{let n=oe(null),e=at(256,256,(c,h,u)=>{c.fillStyle="#dc2626",c.fillRect(0,0,h,u),c.fillStyle="#ffffff";for(let f=12;f<u;f+=32)for(let d=f/32%2*16;d<h;d+=32)c.beginPath(),c.arc(d,f,5,0,7),c.fill();c.strokeStyle="#fff",c.lineWidth=4,c.strokeRect(10,10,h-20,u-20)}),t=new Cn;t.moveTo(-.24,0),t.lineTo(.24,0),t.lineTo(0,-.24),t.closePath();let i=new jo(t,8),s=i.attributes.uv,r=i.attributes.position;for(let c=0;c<r.count;c++){s.setXY(c,r.getX(c)/.48+.5,-r.getY(c)/.24);let h=r.getX(c),u=r.getY(c);r.setZ(c,-.06*(h*h)/.06+.02*(u/-.24))}i.computeVertexNormals();let o=bs(.03),a=o[o.length/2],l=In(k(i,new We({map:e,roughness:.85,side:gt}),n,"item"));return l.position.set(0,a.y-.005,a.z),l.rotation.x=-.18,In(Zt(o,.03,new We({map:e,roughness:.85}),n,!0,96)),n},phone:()=>{let n=oe(null),e=k(new Ze(.13,.24,.018,3,.012),ie("#111827",{roughness:.25,clearcoat:1,metalness:.3}),n,"item"),t=document.createElement("canvas");t.width=128,t.height=240;let i=t.getContext("2d"),s=new $s(t);s.colorSpace=Yt;let r=u=>{i.fillStyle="#0b1220",i.fillRect(0,0,128,240),i.fillStyle="#121b2c",i.fillRect(8,14-u%60,112,44),i.fillStyle="#34d399",i.font="700 16px -apple-system, Arial",i.fillText("\xA3128",16,42-u%60),i.strokeStyle="#34d399",i.lineWidth=3,i.beginPath();for(let f=0;f<10;f++)i.lineTo(10+f*12,150-(f*7+Math.sin(f+u*.05)*6)-u%60*.3);i.stroke();for(let f=0;f<4;f++)i.fillStyle="#18233a",i.fillRect(8,168+f*22-u%22,112,16);s.needsUpdate=!0};r(0),n.userData.drawScreen=r;let o=document.createElement("canvas");o.width=192,o.height=130;let a=o.getContext("2d");n.userData.selfie=(u,f)=>{if(u==="flash"){i.fillStyle="#ffffff",i.fillRect(0,0,128,240),s.needsUpdate=!0;return}if((u==="view"||!n.userData.took)&&(La(a,192,130,{expr:u==="view"?"big":"wink",col:yo(),glow:.9,t:f}),n.userData.took=u!=="view"),i.fillStyle="#0b1220",i.fillRect(0,0,128,240),u==="view"){let d=i.createLinearGradient(0,0,0,240);d.addColorStop(0,"#1e3a5f"),d.addColorStop(1,"#0f172a"),i.fillStyle=d,i.fillRect(0,20,128,170),i.fillStyle="#e2e8f0",dn(i,16,52,96,90,30),i.fill(),i.drawImage(o,22,64,84,57),i.strokeStyle="rgba(255,255,255,0.5)",i.lineWidth=1;for(let g=1;g<3;g++)i.beginPath(),i.moveTo(g*128/3,20),i.lineTo(g*128/3,190),i.stroke(),i.beginPath(),i.moveTo(0,20+g*170/3),i.lineTo(128,20+g*170/3),i.stroke();i.fillStyle="#ffffff",i.beginPath(),i.arc(64,214,14,0,7),i.fill(),i.strokeStyle="#0b1220",i.lineWidth=3,i.beginPath(),i.arc(64,214,10,0,7),i.stroke()}else{i.fillStyle="#111827",i.fillRect(0,0,128,240),i.fillStyle="#f8fafc",dn(i,12,38,104,140,6),i.fill();let d=i.createLinearGradient(0,46,0,136);d.addColorStop(0,"#38bdf8"),d.addColorStop(1,"#a78bfa"),i.fillStyle=d,i.fillRect(20,46,88,90),i.fillStyle="#e2e8f0",dn(i,30,58,68,64,22),i.fill(),i.drawImage(o,34,68,60,41),i.fillStyle="#0f172a",i.font="700 13px -apple-system, Arial",i.textAlign="center",i.fillText("me + my stash",64,160),i.fillStyle="#fb7185",i.font="700 22px -apple-system, Arial",i.fillText("\u2665 1",64,206)}s.needsUpdate=!0};let l=new nt(new vn(.115,.215),new jt({map:s}));l.position.z=-.0095,l.rotation.y=Math.PI,n.add(l),l.userData.part="item";let c=k(new He(.012,.012,.006,16),ie("#334155",{roughness:.1}),n,"item");return c.rotation.x=Math.PI/2,c.position.set(-.035,.09,.011),Ss(n,.05,{size:.9,fg:"#e2e8f0",dot:"#34d399"}).position.set(0,-.01,.0095),n},icecream:()=>{let n=oe(null),e=at(128,128,(a,l,c)=>{a.fillStyle="#d6a061",a.fillRect(0,0,l,c),a.strokeStyle="#a16207",a.lineWidth=4;for(let h=-l;h<l*2;h+=18)a.beginPath(),a.moveTo(h,0),a.lineTo(h+c,c),a.moveTo(h,c),a.lineTo(h+c,0),a.stroke()},{repeat:[2,1]}),t=k(new Ki(.055,.18,28,1,!0),new We({map:e,roughness:.8,side:gt}),n,"item");t.rotation.x=Math.PI,t.position.y=-.03;let i=k(new Qe(.065,28,20),ie("#f9a8d4",{roughness:.6,clearcoat:.3}),n,"item");i.position.y=.085,i.scale.y=.92;let s=k(new Qe(.058,28,20),ie("#a7f3d0",{roughness:.6,clearcoat:.3}),n,"item");s.position.y=.17,s.scale.y=.9;let r=k(new Qe(.02,16,12),ie("#dc2626",{roughness:.15,clearcoat:1}),n,"item");r.position.y=.235;let o=k(new Qe(.014,10,8),ie("#f9a8d4",{roughness:.5}),n,"item");return o.position.set(.05,.05,.02),o.scale.y=1.6,$i(o,a=>{let l=a*.25%1;o.position.y=.06-l*.07,o.scale.setScalar(l<.9?1:.001),o.scale.y=l<.9?1.6:.001}),n.userData.scoops=[i,s],n},piggy:()=>{let n=oe(null),e=ie("#f9a8d4",{roughness:.3,clearcoat:.8}),t=ie("#db2777",{roughness:.4});k(new Qe(.11,32,24),e,n,"item").scale.set(1,.88,1.3);let s=k(new He(.04,.045,.03,24),e,n,"item");s.rotation.x=Math.PI/2,s.position.z=.15,[-1,1].forEach(o=>{k(new Qe(.008,8,6),t,n,"item").position.set(o*.014,0,.166);let a=cc(.03,.05,e,n,12);a.position.set(o*.06,.09,.07),a.rotation.z=-o*.4,[-1,1].forEach(l=>{k(new He(.02,.018,.04,12),e,n,"item").position.set(o*.06,-.09,l*.07)})}),[-1,1].forEach(o=>{k(new Qe(.01,8,6),ie("#111827"),n,"item").position.set(o*.04,.035,.125)});let r=k(new Ze(.05,.008,.014,1,.003),ie("#111827"),n,"item");return r.position.y=.097,Zt([new v(0,.01,-.14),new v(.02,.04,-.17),new v(-.01,.06,-.17),new v(.01,.05,-.155)],.006,e,n,!1,20),n.rotation.y=.5,n.scale.setScalar(1.15),n},coffee:()=>{let n=oe(null),e=k(new He(.075,.058,.2,32,1,!0),ie("#f8fafc",{roughness:.75,side:gt}),n,"item"),t=at(256,64,(o,a,l)=>{o.fillStyle="#92400e",o.fillRect(0,0,a,l),o.fillStyle="#fde68a",o.font="800 30px -apple-system, Arial",o.textAlign="center",o.textBaseline="middle",o.fillText("\u2605 STASH \u2605",a/2,l/2+2)}),i=k(new He(.073,.066,.075,32,1,!0),new We({map:t,roughness:.9,side:gt}),n,"item");i.position.y=-.005,i.scale.setScalar(1.015);let s=k(new He(.08,.08,.025,32),ie("#1f2937",{roughness:.4}),n,"item");s.position.y=.112;let r=k(new He(.068,.078,.02,32),ie("#334155",{roughness:.4}),n,"item");return r.position.y=.13,k(new He(.075,.075,.004,32),ie("#3f2a1d"),n,"item").position.y=.098,n.userData.steam=!0,n},receipt:()=>{let n=oe(null),e=at(128,512,(r,o,a)=>{r.fillStyle="#fafaf9",r.fillRect(0,0,o,a),r.fillStyle="#78716c",r.font="700 14px Menlo, monospace",r.fillText("STASH MART",18,26);for(let l=0;l<16;l++)r.fillRect(12,50+l*24,40+Math.random()*30,5),r.fillRect(o-40,50+l*24,26,5);r.fillStyle="#111827",r.font="800 16px Menlo, monospace",r.fillText("TOTAL \xA312",14,a-30)}),t=new vn(.12,.36,1,24),i=t.attributes.position;for(let r=0;r<i.count;r++){let o=i.getY(r);i.setZ(r,Math.max(0,-o-.05)*Math.max(0,-o-.05)*1.6)}t.computeVertexNormals();let s=k(t,new We({map:e,roughness:.95,side:gt}),n,"item");return s.position.y=-.17,s.castShadow=!0,n.userData.strip=s,n},guitar:()=>{let n=oe(null),e=ie("#c2763a",{roughness:.45,clearcoat:.9}),t=ie("#3f2a1d",{roughness:.5}),i=new Cn;i.absarc(0,-.12,.16,0,Math.PI*2,!1);let s=new Cn;s.absarc(0,.1,.12,0,Math.PI*2,!1);let r=new Ni(i,{depth:.07,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2,curveSegments:32}),o=new Ni(s,{depth:.07,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2,curveSegments:32}),a=oe(n,.2,.36,-.335);a.rotation.x=-.34;let l=oe(a);l.rotation.set(0,Math.PI,.66),l.scale.setScalar(1.25),k(r,e,l,"item"),k(o,e,l,"item"),k(new Ui(.045,24),ie("#1c1008"),l,"item").position.set(0,0,.081),k(new Ze(.09,.02,.012,2,.004),t,l,"item").position.set(0,-.16,.083),Ss(l,.07,{bg:"#0f172a",size:.82,round:!0}).position.set(.075,-.2,.0805),k(new Ze(.05,.42,.03,2,.01),t,l,"item").position.set(0,.42,.05),k(new Ze(.07,.1,.03,2,.01),t,l,"item").position.set(0,.67,.05);for(let y=0;y<4;y++)k(new He(.0025,.0025,.62,4),De.silver,l,"item").position.set(-.012+y*.008,.25,.083);let g=ie("#111827",{roughness:.6});return k(lr(ai,[new v(.34,.3,-.22),new v(.4,.3,.05),new v(.24,.4,.3),new v(0,.55,.32),new v(-.22,.7,.28),new v(-.3,.8,0),new v(-.22,.72,-.28),new v(-.12,.66,-.31)],{w:.05,t:.014,off:.012}),g,n,"item").userData.underHead=!0,n},skateboard:()=>{let n=oe(null),e=at(1024,256,(a,l,c)=>{let h=a.createLinearGradient(0,0,l,0);h.addColorStop(0,"#22d3ee"),h.addColorStop(.5,"#a78bfa"),h.addColorStop(1,"#f472b6"),a.fillStyle=h,a.fillRect(0,0,l,c),ts(a,l*.3,c*.5,c*.78,{fg:"#0f172a",dot:"#fde047"}),a.fillStyle="#0f172a",a.font=`800 ${c*.42}px 'DM Sans', 'Arial Black', Arial, sans-serif`,a.textAlign="left",a.textBaseline="middle",a.fillText("STASH",l*.42,c*.54)}),t=oe(n,0,.45,-.37);t.rotation.z=.12;let i=new Ze(.96,.26,.026,5,.012),s=i.attributes.position;for(let a=0;a<s.count;a++){let l=s.getX(a),c=Math.max(0,Math.abs(l)-.36)/.12;s.setZ(a,s.getZ(a)+c*c*.05)}i.computeVertexNormals();let r=ie("#111827",{roughness:.95,clearcoat:0}),o=ie("#1f2937");return k(i,[o,o,o,o,r,new We({map:e,roughness:.4,clearcoat:.6})],t,"item"),[-1,1].forEach(a=>{k(new Ze(.03,.17,.03,2,.008),De.silver,t,"item").position.set(a*.3,0,-.03),[-1,1].forEach(c=>{k(new He(.032,.032,.032,20),ie("#fde68a",{roughness:.5}),t,"item").position.set(a*.3,c*.095,-.052)})}),Ou(n,ie("#111827",{roughness:.6}),.32,.6),n},tote:()=>{let n=oe(null),e=at(256,288,(l,c,h)=>{l.fillStyle="#f5f0e6",l.fillRect(0,0,c,h),l.fillStyle="rgba(0,0,0,0.04)";for(let u=0;u<c;u+=3)l.fillRect(u,0,1,h);ts(l,c/2,h*.4,c*.5,{bg:"#0f172a",fg:"#ffffff",dot:"#22c55e"}),l.fillStyle="#0f172a",l.font=`800 ${h*.13}px 'DM Sans', 'Arial Black', Arial, sans-serif`,l.textAlign="center",l.textBaseline="middle",l.fillText("STASH",c/2,h*.8)}),t=ie("#ece4d4",{roughness:.95}),i=new We({map:e,roughness:.95}),s=k(new Ze(.26,.29,.06,3,.02),[t,t,t,t,i,i],n,"item");s.position.set(.42,.33,-.37),s.rotation.set(0,.62,.04),s.updateMatrix();let r=new v(-.1,.13,0).applyMatrix4(s.matrix),o=new v(.1,.13,0).applyMatrix4(s.matrix),a=[[.34,.58,-.24],[.3,.66,-.13],[.2,.8,-.02],[.27,.68,-.27],[.35,.58,-.31]].map(([l,c,h])=>fr(ai,new v(l,c,h),.02));return k(lr(ai,a,{w:.034,t:.012,off:.012,seg:50}),t,n,"item").userData.underHead=!0,Zt([r,r.clone().lerp(a[0],.5).add(new v(0,.02,0)),a[0]],.012,t,n,!1,12),Zt([o,o.clone().lerp(a[4],.5).add(new v(0,.02,0)),a[4]],.012,t,n,!1,12),n},hearts:()=>{let n=oe(null),e=new Cn;e.moveTo(0,-.09),e.bezierCurveTo(-.17,0,-.11,.12,0,.05),e.bezierCurveTo(.11,.12,.17,0,0,-.09);let t=new _s;t.moveTo(0,-.065),t.bezierCurveTo(-.13,0,-.085,.09,0,.03),t.bezierCurveTo(.085,.09,.13,0,0,-.065),e.holes.push(t);let i=new Ni(e,{depth:.02,bevelEnabled:!0,bevelThickness:.008,bevelSize:.006,bevelSegments:2,curveSegments:18}),s=ie("#ef4444",{roughness:.25}),r=new Cn(t.getPoints(24)),o=new We({color:"#fb7185",transparent:!0,opacity:.45,roughness:.05,clearcoat:1});[-1,1].forEach(l=>{k(i,s,n,"item").position.set(l*.18,0,.03);let c=k(new jo(r),o,n,"item");c.position.set(l*.18,0,.04),c.castShadow=!1});let a=k(new He(.012,.012,.12,8),s,n,"item");return a.rotation.z=Math.PI/2,a.position.set(0,.03,.045),n},goggles:()=>{let n=oe(null),e=at(256,64,(o,a,l)=>{let c=o.createLinearGradient(0,0,a,l);c.addColorStop(0,"#f97316"),c.addColorStop(.5,"#facc15"),c.addColorStop(1,"#a855f7"),o.fillStyle=c,o.fillRect(0,0,a,l),o.fillStyle="rgba(255,255,255,0.35)",o.fillRect(a*.1,l*.15,a*.25,l*.12)}),t=ie("#111827",{roughness:.4}),i=new We({map:e,roughness:.05,metalness:.4,clearcoat:1}),s=ie("#2563eb",{roughness:.7}),r=(o,a,l,c)=>{let h=oe(n),u=k(ar(a,.28*a,0,l,o.half,o.r,.045,40,8),t,h,"item"),f=k(ar(a*.9,.2*a,0,l,o.half,o.r,.06,40,8),i,h,"item");return u.castShadow=f.castShadow=!1,Zt(ma(72).map(d=>io(o,d,c,.04)),.035,s,h,!0,144),h};return n.userData.full=r(hn.full,1,.06,.15),n.userData.baby=r(hn.baby,.8,0,.09),n.userData.onHead=!0,n},fitband:()=>{let n=oe(null),e=at(256,32,(r,o,a)=>{r.fillStyle="#1f2937",r.fillRect(0,0,o,a),r.strokeStyle="#374151",r.lineWidth=2;for(let l=0;l<o;l+=6)r.beginPath(),r.moveTo(l,0),r.lineTo(l+3,a),r.stroke()},{repeat:[3,1]}),t=k(new Pn(.093,.024,12,40),new We({map:e,roughness:.95,sheen:.6}),n,"item");t.rotation.x=Math.PI/2,t.scale.set(1,1,1.25),k(new Ze(.075,.032,.05,3,.012),ie("#0b0f19",{roughness:.3,clearcoat:1}),n,"item").position.set(0,0,.11);let s=k(new vn(.014,.014),eb("#34d399",2.2),n,"item");return s.position.set(.024,.017,.11),s.rotation.x=-Math.PI/2,$i(s,r=>{s.material.emissiveIntensity=1+Math.max(0,Math.sin(r*7.5))*2.5}),n},beads:()=>{let n=oe(null),e=["#f472b6","#fde047","#60a5fa","#34d399","#a78bfa","#fb923c"];for(let i=0;i<14;i++){let s=i/14*Math.PI*2;k(new Qe(.022,14,10),ie(e[i%e.length],{roughness:.2,clearcoat:1}),n,"item").position.set(Math.cos(s)*.093,0,Math.sin(s)*.093)}return k(new Ze(.04,.04,.03,2,.008),ie("#ffffff",{roughness:.3}),n,"item").position.set(0,0,.11),n},sport:()=>ic("#a3e635","#0b1220"),classic:()=>ic("#92400e","#fde68a",!0),smart:()=>ic("#111827","led"),diamond:()=>ic("#e5e7eb","gem")};function ic(n,e,t){let i=oe(null),s=k(new Pn(.095,.026,10,30),ie(n,{roughness:.4,metalness:n==="#e5e7eb"?.9:0}),i,"item");s.rotation.x=Math.PI/2;let r=oe(i,0,0,.106);if(e==="led"){let o=k(new Ze(.1,.1,.03,2,.02),ie("#111827"),r,"item"),a=k(new vn(.075,.075),De.led,r,"item");a.position.z=.017}else if(e==="gem"){k(new He(.05,.05,.03,24),De.silver,r,"item").rotation.x=Math.PI/2;let o=k(new $o(.045),new We({color:"#e0f2fe",roughness:0,metalness:0,clearcoat:1,emissive:"#7dd3fc",emissiveIntensity:.4}),r,"item");o.position.z=.03,i.userData.sparkle=!0}else{let o=k(new He(.055,.055,.03,28),t?De.gold:ie("#1f2937"),r,"item");o.rotation.x=Math.PI/2;let a=k(new Ui(.045,28),ie(e,{roughness:.3}),r,"item");a.position.z=.016}return i}var cf=n=>n==="baby"?hn.baby:n==="teen"||n==="grown"?hn.pods:hn.full;function hf(n,e,t=En()){if(n!=="hat")return e;let i=cf(t).key;return e+"@"+(i==="p"&&e!=="headphones"?"f":i)}function sc(n,e){if(!St.has(n)){let t=e();t.traverse(i=>{(i.userData.soft||i.userData.firm)&&(t.userData.fits=!0)}),St.set(n,t)}return St.get(n)}function Fu(n,e){n.parent!==e&&e.add(n)}var li={shell:new ge("#eef2f7"),shade:new ge("#c3ccd9")};function dr(){let n=En(),e=n==="baby",t=d=>!e||g0.has(d);St.forEach(d=>{d.visible=!1}),st.visible=!1,Uu.visible=!1;for(let[d]of Ac){let g=X.wear[d];if(!g||!eo[g]||!t(d)||d==="top")continue;let y={hat:R0,glasses:da,neck:or,hand:zt.holdFix,back:kp,bag:Bp,watch:Mt.wrist}[d],p=d==="hat"?sc(hf(d,g,n),()=>eo[g](cf(n))):sc(g,eo[g]);Fu(p,g==="visor"||g==="goggles"?ib:y),g==="goggles"&&(p.userData.full.visible=!e,p.userData.baby.visible=e),p.visible=!0,g==="visor"&&(p.userData.full.visible=!e,p.userData.full2.visible=!e,p.userData.baby.visible=e)}let i=t("hand")?X.wear.hand:null,s=i&&Dn[i]||{type:"open"};hi(zt,s.type,s.r,s),hi(Mt,"open"),zt.fat=0,X._held=i;let r=null,o=!1,a=!e&&Is[X.wear.top]?X.wear.top:null;if(a){let d=Is[a];if(st.material=L0("t:"+a,d,st.userData.aspect||1),st.visible=!0,r=d.sleeve,o=!!d.long,Uu.material.color.set(d.hem||Oc(d.base,"#000000",.3)),Uu.visible=!0,a==="hoodie"){let g=sc("hoodie_hood",eo.hoodie_hood);Fu(g,_t),g.visible=!0}if(d.extra&&eo[d.extra]){let g=sc(d.extra,eo[d.extra]);Fu(g,_t),g.visible=!0}st.scale.set(d.puffy?1.08:1.045,d.puffy?1.05:1.035,d.puffy?1.1:1.06)}[Bp,kp].forEach(d=>d.scale.set(st.visible?st.scale.x*1.01:1,1,st.visible?st.scale.z*1.01:1));let l=ef();De.shell.metalness=l.metal?.65:0,De.shell.roughness=l.metal?.25:l.gloss?.3:.42,De.shell.clearcoat=l.gloss?1:.6,De.shell.sheen=l.gloss?.15:.4,li.shell.set(l.shell),li.shade.set(l.shade),li.sleeve=new ge(r||l.shell),li.fore=new ge(o?r:l.shell),li.longSleeve=o;let c=!!(a&&Is[a].leather);Vp(De.sleeve,!!r,c),Vp(De.fore,o,c);let h=r?1.13:1,u=o?1.1:1;X._armK={k:h,k2:u},[zt,Mt].forEach(d=>{d.upper.scale.set(h,1,h),d.fore.scale.set(u,1,u)}),li.leg=new ge(l.shade);let f=t("hat")?X.wear.hat:null;X._antennaHidden=!!(f&&y0.has(f)),X._hover=!e&&X.wear.back==="jetpack",uo.visible=f==="foundercap",hb(),ub()}function hb(){let n=En(),e=n==="baby";w0.visible=lf.visible=e,Uc.visible=af.visible=!e,_t.visible=!e,rf.visible=!e,E0.visible=e,zt.g.visible=Mt.g.visible=!e,Nc.forEach(t=>{t.visible=n==="teen"||n==="grown"}),xo.visible=!X._antennaHidden&&n!=="kid",e?(fa.scale.y=.45,fa.position.y=.063,ao.position.y=.15,ao.scale.setScalar(.75)):(fa.scale.y=1,fa.position.y=.14,ao.position.y=.3,ao.scale.setScalar(1)),Ps.visible=n==="grown"&&X.life!=="dead",Dc.visible=n==="grown"&&!st.visible,oi.position.y=e?.1:.74,ft.position.y=e?.54:.5,e?(da.position.set(0,-.016,.476),da.scale.setScalar(.76)):(da.position.set(0,.02,.5),da.scale.setScalar(1)),Ea.position.z=e?.8:.85,Fi.position.set(e?.2:.27,e?.08:.12,e?.4:.42)}function ub(){let n=Ac.map(([e])=>X.wear[e]).filter(Boolean).map(e=>{var t;return(t=Object.values(Rc).flat().find(i=>i.id===e))==null?void 0:t.name}).filter(Boolean);ui.setAttribute("aria-label",`Stash, ${X.stage}, ${ef().name} shell${n.length?", wearing "+n.join(", "):""}`)}var So={glow:A0,heart:at(128,128,(n,e)=>{n.fillStyle="#fb7185",n.shadowColor="#fb7185",n.shadowBlur=16,n.beginPath(),n.moveTo(e/2,e*.82),n.bezierCurveTo(e*.1,e*.55,e*.12,e*.18,e/2,e*.34),n.bezierCurveTo(e*.88,e*.18,e*.9,e*.55,e/2,e*.82),n.fill()}),spark:at(64,64,Cc([[0,"rgba(255,255,240,1)"],[.2,"rgba(253,224,71,0.9)"],[.55,"rgba(251,146,60,0.25)"],[1,"rgba(251,146,60,0)"]])),star:at(128,128,(n,e)=>{let t=n.createRadialGradient(e/2,e/2,0,e/2,e/2,e/2);t.addColorStop(0,"rgba(255,255,255,1)"),t.addColorStop(1,"rgba(255,255,255,0)"),n.fillStyle=t,n.beginPath(),n.moveTo(e/2,0),n.quadraticCurveTo(e*.55,e*.45,e,e/2),n.quadraticCurveTo(e*.55,e*.55,e/2,e),n.quadraticCurveTo(e*.45,e*.55,0,e/2),n.quadraticCurveTo(e*.45,e*.45,e/2,0),n.fill()}),z:at(128,128,(n,e)=>{n.fillStyle="#cbd5e1",n.font=`600 ${e*.8}px Fredoka, 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("z",e/2,e/2)}),plus:at(256,128,(n,e,t)=>{n.font=`800 ${t*.62}px 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.lineWidth=10,n.strokeStyle="rgba(4,20,14,0.85)",n.strokeText("+10",e/2,t/2),n.fillStyle="#fbbf24",n.fillText("+10",e/2,t/2)})};So.drop=at(64,96,(n,e,t)=>{let i=n.createLinearGradient(0,t*.2,0,t);i.addColorStop(0,"#e0f2fe"),i.addColorStop(1,"#38bdf8"),n.fillStyle=i,n.beginPath(),n.moveTo(e/2,t*.04),n.bezierCurveTo(e*.62,t*.3,e*.94,t*.5,e*.94,t*.68),n.arc(e/2,t*.68,e*.44,0,Math.PI),n.bezierCurveTo(e*.06,t*.5,e*.38,t*.3,e/2,t*.04),n.fill(),n.strokeStyle="rgba(14,116,144,0.55)",n.lineWidth=3,n.stroke(),n.fillStyle="rgba(255,255,255,0.95)",n.beginPath(),n.ellipse(e*.36,t*.66,e*.1,t*.09,-.5,0,7),n.fill()});So.note=at(128,128,(n,e)=>{n.fillStyle="#ffffff",n.beginPath(),n.ellipse(e*.38,e*.72,e*.16,e*.12,-.4,0,7),n.fill(),n.fillRect(e*.5,e*.18,e*.07,e*.55),n.beginPath(),n.moveTo(e*.57,e*.18),n.quadraticCurveTo(e*.85,e*.3,e*.78,e*.48),n.lineTo(e*.57,e*.34),n.fill()});var ho=[];function Pt(n,e,t={}){if(ho.length>170)return;let i=new Js({map:So[n],color:t.color||16777215,transparent:!0,depthWrite:!1,blending:t.add?Pi:fs}),s=new Ks(i);s.position.copy(e);let r=t.size||.15;s.scale.set(r*(t.aspect||1),r,1),wt.add(s),ho.push({s,v:(t.v||new v).clone(),g:t.g??0,life:t.life||1,age:0,size:r,aspect:t.aspect||1,grow:t.grow||0,drag:t.drag||0,wob:t.wob||0,ph:Math.random()*6,align:!!t.align,splash:!!t.splash})}function fb(n){for(let e=ho.length-1;e>=0;e--){let t=ho[e];if(t.age+=n,t.age>=t.life){wt.remove(t.s),t.s.material.dispose(),ho.splice(e,1);continue}if(t.v.y-=t.g*n,t.drag&&t.v.multiplyScalar(1-t.drag*n),t.s.position.addScaledVector(t.v,n),t.wob&&(t.s.position.x+=Math.sin(t.age*6+t.ph)*t.wob*n),t.align&&(t.s.material.rotation=Math.atan2(t.v.x,-t.v.y)),t.splash&&t.s.position.y<.015){let r=t.s.position.clone().setY(.02);for(let o=0;o<3;o++)Pt("glow",r,{v:new v(fe(-.25,.25),fe(.25,.5),fe(-.1,.25)),g:3,size:.022,life:.32,color:8246268,add:!0});wt.remove(t.s),t.s.material.dispose(),ho.splice(e,1);continue}let i=t.age/t.life;t.s.material.opacity=i<.15?i/.15:1-Math.pow((i-.15)/.85,2);let s=t.size*(1+t.grow*t.age);t.s.scale.set(s*t.aspect,s,1)}}var hc=[],db=new He(.07,.07,.018,28);function zc(n,e=1,t=1){for(let i=0;i<e;i++){let s=new nt(db,De.gold);s.castShadow=!0,s.position.copy(n),wt.add(s),hc.push({m:s,v:new v(fe(-.5,.5)*t,fe(2,2.8),fe(.4,.9)),w:new v(fe(4,9),fe(-3,3),fe(-2,2)),age:0,bounced:0})}}function pb(n){for(let e=hc.length-1;e>=0;e--){let t=hc[e];if(t.age+=n,t.v.y-=6.5*n,t.m.position.addScaledVector(t.v,n),t.m.rotation.x+=t.w.x*n,t.m.rotation.y+=t.w.y*n,t.m.position.y<.01&&(t.m.position.y=.01,t.bounced<2?(t.v.y=-t.v.y*.4,t.v.x*=.6,t.v.z*=.6,t.bounced++):(t.v.set(0,0,0),t.w.multiplyScalar(.9))),t.age>2.2){let i=Math.max(0,1-(t.age-2.2)/.5);t.m.scale.setScalar(i),i<=0&&(wt.remove(t.m),hc.splice(e,1))}}}var la=null,uc=!0,Zp=!1;function F0(){if(!uc)return null;if(!la)try{la=new(window.AudioContext||window.webkitAudioContext)}catch{return null}return la.state==="suspended"&&la.resume(),la}function Ke(n,e,t={}){let i=F0();if(!i)return;let s=i.currentTime+(t.delay||0),r=i.createOscillator(),o=i.createGain();r.type=t.type||"sine",r.frequency.setValueAtTime(n,s),t.slide&&r.frequency.exponentialRampToValueAtTime(Math.max(30,n*t.slide),s+e),o.gain.setValueAtTime(1e-4,s),o.gain.exponentialRampToValueAtTime(t.vol||.1,s+(t.attack||.01)),o.gain.exponentialRampToValueAtTime(1e-4,s+e),r.connect(o).connect(i.destination),r.start(s),r.stop(s+e+.05)}var Te={boop(){Ke(520,.16,{slide:1.7}),Ke(780,.14,{delay:.07,slide:1.35,vol:.08})},coin(){Ke(988,.08,{type:"square",vol:.04}),Ke(1319,.28,{type:"square",vol:.04,delay:.07})},up(){[523,659,784,1047].forEach((n,e)=>Ke(n,.22,{type:"triangle",vol:.09,delay:e*.08}))},sad(){[392,349,311,262].forEach((n,e)=>Ke(n,.42,{type:"triangle",vol:.07,delay:e*.3}))},zap(){Ke(160,.22,{type:"sawtooth",vol:.035,slide:.45}),Ke(900,.06,{type:"square",vol:.025,delay:.05})},bleep(){Ke(1200,.08,{type:"square",vol:.035}),Ke(1600,.09,{type:"square",vol:.035,delay:.09})},pick(){Ke(660,.08,{type:"triangle",vol:.06}),Ke(990,.08,{type:"triangle",vol:.05,delay:.05})},off(){Ke(440,1,{vol:.09,slide:.12})},boot(){[262,392,523,784].forEach((n,e)=>Ke(n,.2,{vol:.08,delay:.2+e*.13}))},charge(){Ke(200,1.2,{type:"sawtooth",vol:.03,slide:4.5})},snore(){Ke(130,.7,{vol:.05,slide:.8,attack:.2})},grr(){Ke(110,.32,{type:"sawtooth",vol:.05,slide:.8}),Ke(140,.22,{type:"sawtooth",vol:.035,delay:.12,slide:.7})},thudStep(){Ke(85,.12,{type:"sine",vol:.09,slide:.7})},puff(){[0,.35,.7].forEach(n=>Ke(240,.16,{type:"triangle",vol:.035,delay:n,slide:.6}))},thud(){Ke(70,.18,{type:"sine",vol:.12,slide:.6})},burp(){Ke(120,.26,{type:"sawtooth",vol:.05,slide:.65}),Ke(95,.18,{type:"triangle",vol:.05,delay:.1,slide:.8})},chomp(){Ke(260,.05,{type:"square",vol:.03}),Ke(200,.06,{type:"square",vol:.025,delay:.06})},ding(){Ke(1568,.12,{type:"sine",vol:.03}),Ke(2093,.16,{type:"sine",vol:.025,delay:.08})},lift(){Ke(330,.1,{type:"triangle",vol:.05,slide:1.4})},shutter(){Ke(2600,.025,{type:"square",vol:.05}),Ke(900,.05,{type:"square",vol:.045,delay:.05,slide:.6})},giggle(){[700,820,700,900].forEach((n,e)=>Ke(n,.07,{type:"triangle",vol:.06,delay:e*.075}))},whoosh(){Ke(300,.5,{type:"sine",vol:.05,slide:3})},slurp(){Ke(520,.07,{type:"triangle",vol:.025,slide:1.4})},ahh(){Ke(392,.35,{type:"sine",vol:.05,slide:.8})},beat(){Ke(90,.12,{type:"sine",vol:.08}),Ke(90,.12,{type:"sine",vol:.06,delay:.18})},yawn(){Ke(330,.9,{type:"sine",vol:.05,slide:.55,attack:.25})},note(){Ke(ac([523,587,659,784]),.14,{type:"triangle",vol:.04})},step(){Ke(140,.05,{type:"sine",vol:.03})},purr(){for(let n=0;n<6;n++)Ke(110+n%2*8,.12,{type:"sine",vol:.04,delay:n*.1})}};function k0(){Zp||(Zp=!0,F0())}var w={t:0,blink:0,nextBlink:2,look:new j,lookTarget:new j,lastPointer:-10,nextWander:1,squint:0,dizzy:0,taps:[],spin:0,bounceY:0,bounceV:0,scale:_0.grown,scaleV:0,crt:0,crtOn:!1,boot:0,charge:0,plant:0,plantWiggle:0,deadAt:-1,lean:0,flicker:1,nextZ:0,nextSpark:0,nextCheer:0,hoverY:0,glitchJit:0,sparkle:0,flash:0,surprise:0,idleFace:null,idleFaceT:0,nextIdle:7,wave:0,paused:!1},Jp=["lz","lx","lez","lex","rz","rx","rez","rex"],vi={lz:-.38,lx:0,lez:.18,lex:-.1,rz:.38,rx:0,rez:-.18,rex:-.1},rc={},Kp="";function B0(n){let e=ui.getBoundingClientRect(),t=(n.clientX-e.left)/e.width*2-1,i=-((n.clientY-e.top)/e.height)*2+1;w.lookTarget.set(It(t*1.2,-1,1),It((i-.15)*1.2,-1,1)),w.lastPointer=w.t}var to={down:{lz:-.38,lx:0,lez:.18,lex:-.1,rz:.38,rx:0,rez:-.18,rex:-.1},wave:{rz:1.32,rx:0,rez:1.3,rex:0,swing:.32},hold:{lz:-.5,lx:-.2,lez:.08,lex:-1.25},holdLow:{lz:-.5,lx:-.08,lez:.08,lex:-.9},cheer:{lz:-2,lx:0,lez:-.4,lex:0,rz:2,rx:0,rez:.4,rex:0,swing:.14},hips:{lz:-.95,lx:.12,lez:1.75,lex:.25,rz:.95,rx:.12,rez:-1.75,rex:.25},worried:{lz:-.25,lx:-.6,lez:.5,lex:-.7,rz:.25,rx:-.6,rez:-.5,rex:-.7},low:{lz:-.36,lx:.06,lez:.14,lex:0,rz:.36,rx:.06,rez:-.14,rex:0},critical:{lz:-.38,lx:0,lez:.16,lex:-.05,rz:.6,rx:.12,rez:-.25,rex:0},dead:{lz:-.4,lx:.12,lez:.12,lex:0,rz:.46,rx:.15,rez:-.06,rex:0}};function H0(n){let e=En(),t=X.life,i=!!X.wear.hand&&e!=="baby",s=l=>({...to[l]}),r={...s("down"),lean:0,headZ:0,headX:0},o=t==="dead"||t==="critical"||t==="glitch"||t==="low";if(t==="dead")r={...s("dead"),lean:-.24,headZ:-.1,headX:.34};else if(t==="critical")r={...s("critical"),lean:-.085,headZ:-.06+Math.sin(n*9)*.01,headX:.12};else if(t==="glitch")r={...s("down"),lean:0,headZ:0,headX:.05},Math.random()<.04&&(w.glitchJit=fe(-.06,.06)),r.headZ+=w.glitchJit;else if(t==="low")r={...s("low"),lean:0,headZ:.05*Math.sin(n*.8),headX:.16};else if(X.mood==="cheer"){let l=Math.sin(n*9)*to.cheer.swing;r={...s("cheer"),lean:0,headZ:Math.sin(n*4.5)*.05,headX:-.06},r.lz-=l,r.lez+=l,r.rz+=l,r.rez-=l}else if(X.mood==="worried")r={...s("worried"),lean:0,headZ:Math.sin(n*13)*.012,headX:.06};else if(X.mood==="angry")r={...s("hips"),lean:0,headZ:Math.sin(n*1.6)*.025,headX:.09};else if(e==="teen"||e==="grown"){let l=to.wave;r.rz=l.rz,r.rx=l.rx,r.rez=l.rez+Math.sin(n*7.5)*l.swing,r.rex=l.rex}let a=Dn[X.wear.hand]&&Dn[X.wear.hand].type==="cradle";if(i&&Object.assign(r,(t==="low"||t==="critical"||t==="dead")&&!a?to.holdLow:to.hold),w.wave>0&&!o){let l=to.wave;r.rz=l.rz,r.rx=l.rx,r.rez=l.rez+Math.sin(n*15)*(l.swing+.06),r.rex=l.rex}return!o&&e!=="baby"&&Cb(r,n),a&&i&&!w.kit&&r.lex>-1.2&&(r.lex=-1.2),r}function V0(n){let e=X.life,t=yo(),i=X.face,s=1;if(w.crt>0&&w.crtOn)return{expr:"critical",col:"#f87171",glow:1,crt:w.crt,t:n};if(w.boot>0)return{expr:"boot",col:t,glow:1,progress:1-w.boot/1.9,t:n};if(w.charge>0)return{expr:"charge",col:"#34d399",glow:1.2,progress:1-w.charge/1.5,t:n};if(e==="dead")return{expr:"off",col:"#334155",glow:0,t:n};if(zn&&(e==="ok"||e==="low")){let o=zn.to>zn.from,a=zn.t;return{expr:Cs?o?"surprised":"content":a<1.2?o?"big":"focus":a<3.6?o?"surprised":"cheer":o?"shy":"content",col:t,glow:1.1,blink:0,lx:0,ly:o&&a<1.2&&!Cs?.3:0,t:n}}if(w.dizzy>0)return{expr:"dizzy",col:t,glow:1,t:n};if(e==="critical")return{expr:"critical",col:"#f87171",glow:w.flicker,t:n};if(e==="glitch")return{expr:"glitch",col:"#fbbf24",glow:1,t:Math.floor(n*14)};if(w.squint>0)return{expr:"squint",col:t,glow:1.15,t:n,lx:w.look.x,ly:w.look.y};if(w.surprise>0)return{expr:"surprised",col:t,glow:1.1,t:n,lx:w.look.x,ly:w.look.y};if(U.face&&e==="ok")return{expr:U.face,col:t,glow:1.1,blink:U.face==="sip"||U.face==="content"||U.face==="yawn"?0:w.blink,lx:w.look.x,ly:w.look.y,t:n};if(e==="low")return{expr:"sleepy",col:Oc(t,"#0b1220",.45),glow:.5,lx:w.look.x*.4,ly:w.look.y*.4,t:n};X.mood==="worried"?(i="worried",t="#fbbf24"):X.mood==="angry"?(i="angry",t="#fb923c"):X.mood==="cheer"?i="cheer":w.idleFace&&w.idleFaceT>0&&(i=w.idleFace);let r=i==="heart"||i==="star"||i==="sparkle"||i==="matrix"?Math.floor(n*20)/20:n;return{expr:i,col:t,glow:s,blink:w.blink,lx:w.look.x,ly:w.look.y,t:r}}function Oc(n,e,t){return"#"+new ge(n).lerp(new ge(e),t).getHexString()}function ku(){let n=X.life;return n==="dead"?"#000000":n==="critical"?"#f87171":n==="glitch"||X.mood==="worried"&&n!=="low"?"#fbbf24":X.mood==="angry"&&n==="ok"?"#fb923c":n==="ok"&&pt.party>.3?Oc(yo(),"#"+new ge().setHSL(w.t*.35%1,.9,.6).getHexString(),Math.min(1,pt.party)):yo()}function Ln(n,e){let t=new v;ft.getWorldPosition(t);for(let i=0;i<e;i++)Pt(n,t.clone().add(new v(fe(-.7,.7),fe(-.6,.6),fe(.2,.6))),{v:new v(fe(-.6,.6),fe(.2,1.2),fe(0,.5)),size:fe(.08,.2),life:fe(.7,1.3),add:!0,color:n==="star"?16708551:16777215})}function _c(n,e){let t=X.stage,i=X.life,s=lc.includes(n.stage)?n.stage:t,r=Yx.includes(n.life)?n.life:i,o=["happy","worried","cheer","angry"].includes(n.mood)?n.mood:X.mood;if(X.stage=s,X.life=r,X.mood=r==="dead"?"happy":o,w.crt=0,w.crtOn=!1,e){r==="dead"&&(w.plant=1,w.deadAt=-10),dr();return}i==="dead"&&r!=="dead"?(w.plant=Math.min(w.plant,.4),w.boot=1.9,Te.boot(),w.scaleV+=1.4,setTimeout(()=>Ln("star",14),1900)):r==="dead"&&i!=="dead"?(w.crtOn=!0,w.crt=1e-4,w.deadAt=w.t,Te.off(),setTimeout(()=>Te.sad(),900)):r==="ok"&&i!=="ok"?(w.charge=1.5,Te.charge(),setTimeout(()=>{Te.up(),Ln("star",16),vc(4)},1500)):r!==i&&(r==="low"?Te.snore():r==="glitch"?Te.zap():r==="critical"&&(Te.zap(),setTimeout(()=>Te.zap(),180))),lc.indexOf(s)>lc.indexOf(t)&&(w.scaleV+=1.6,Ln("star",18),Te.up(),setTimeout(()=>vc(3),300)),o==="cheer"&&r!=="dead"&&(Te.up(),Ln("star",10)),dr()}function vc(n){let e=new v;of.getWorldPosition(e),En()==="baby"&&ft.getWorldPosition(e),zc(e,n)}function G0(n){let e=new v;ft.getWorldPosition(e);let t=at(256,128,(i,s,r)=>{i.font=`800 ${r*.56}px -apple-system, 'Helvetica Neue', Arial, sans-serif`,i.textAlign="center",i.textBaseline="middle",i.lineWidth=10,i.strokeStyle="rgba(4,20,14,0.85)",i.strokeText(n,s/2,r/2),i.fillStyle="#fbbf24",i.fillText(n,s/2,r/2)});So._plus=t,Pt("_plus",e.add(new v(0,.7,.4)),{v:new v(0,.6,0),size:.34,aspect:2,life:1.6})}var U={name:null,t:0,dur:0,rightUpright:0,fired:{},lastBeat:-1},bt=n=>(n=It(n,0,1),n*n*(3-2*n));var Rt=(n,e=.18,t=.2)=>n<e?bt(n/e):n>1-t?bt((1-n)/t):1;function Bu(n,e,t=.36,i=.14){if(n<0)return{k:0,rising:!1,top:!1,n:-1};let s=Math.floor(n/e),r=n/e%1;return{k:r<t?bt(r/t):r<t+i?1:1-bt((r-t-i)/(1-t-i)),rising:r<t,top:r>=t&&r<t+i,n:s}}function ca(n,e,t,i){let s=It((e-t)/(i-t),0,1),r=bt(s/.12),o=Math.sin(s*Math.PI*9)*Math.max(0,1-s*1.6)*r;U.headY=o*.42,n.headZ+=o*.08,n.headX+=.06*r-.12*bt((s-.6)/.3),U.effort=0,U.strain=0,U.face=s<.55?"strain":"phew",U.once("fling",s>.06)&&(ji(4,1.5),Te.whoosh()),U.once("fling2",s>.22)&&ji(3,1.2),U.once("ahh",s>.6)&&(Te.ahh(),ft.getWorldPosition(Ve),Pt("glow",Ve.clone().add(new v(0,-.2,.62)),{v:new v(0,.25,.25),size:.18,grow:1.8,life:1.1,color:14870768}))}var $p=()=>-.8-.45*pt.round-(X.wear.bag==="bumbag"?.35:0)-(X.wear.top&&Is[X.wear.top]&&Is[X.wear.top].puffy?.15:0),jp=n=>{if(!X._held)return n;let e={...n};return["lz","lx","lez","lex"].forEach(t=>delete e[t]),e},et=(n,e,t)=>{for(let i in e)typeof e[i]=="number"&&typeof n[i]=="number"&&(n[i]=Wt(n[i],e[i],t))};var bo={sip:{dur:3.2,pose:(n,e)=>{let t=Rt(n,.22,.22);et(e,{lz:-.14,lx:-1.55,lez:.44,lex:-.5,headX:.18,headZ:.08,lean:.03},t),U.headY=-.42*t,U.item={rz:-.2*t,rx:.12*t},U.face=n>.24&&n<.78?"sip":n>=.78?"content":null,n>.3&&n<.74&&U.beat(.13)&&Db()},end:()=>{Ln("star",5),Te.ahh()}},flip:{dur:1.7,pose:(n,e)=>{let t=n<.16?bt(n/.16):n<.24?1-bt((n-.16)/.08):0;et(e,{lex:-1.25+.35*t,lx:-.2+.15*t},1);let i=It((n-.22)/.6,0,1);U.item={x:-.35*Math.sin(i*Math.PI),y:Math.sin(i*Math.PI)*.72,rx:i*Math.PI*8},w.lookTarget.set(-.4,.2+Math.sin(i*Math.PI)*.8),w.lastPointer=w.t,U.face=i>0&&i<1?"surprised":n>=.82?"squint":null,U.once("toss",n>.22)&&Te.coin(),U.once("catch",n>.82)&&(Te.coin(),w.bounceV+=.6)}},tug:{dur:1.9,pose:(n,e)=>{let t=Math.sin(n*Math.PI*3)*Rt(n,.1,.25);et(e,{lex:-1.25+.4*t,lx:-.2+.2*t},1),w.lookTarget.set(-.6,.9),w.lastPointer=w.t,U.face="sunny"}},wrist:{dur:2.6,pose:(n,e)=>{let t=Rt(n,.22,.22);if(et(e,{rz:.32,rx:-1.25,rez:-.9,rex:-.55,headX:.12,headZ:-.05},t),U.headY=.36*t,t>.5&&(w.lookTarget.set(.75,-.7),w.lastPointer=w.t),U.face=n>.25&&n<.8?X.wear.watch==="fitband"?"calm":"big":null,U.once("read",n>.35))if(X.wear.watch==="fitband"){let i=new v;Mt.wrist.getWorldPosition(i),Pt("heart",i.add(new v(0,.1,.1)),{v:new v(0,.5,0),size:.12,life:1.2}),G0(`${68+Math.floor(Math.random()*14)} bpm`),Te.beat()}else w.flash=.6,Te.bleep()}},stretch:{dur:2.8,pose:(n,e)=>{let t=Rt(n,.3,.3),i=!!X._held,s=X.wear.back?-.08:-.18;et(e,i?{rz:2.2,rx:0,rez:.25,rex:0,headX:s,lean:0}:{lz:-2.2,lx:0,lez:-.25,lex:0,rz:2.2,rx:0,rez:.25,rex:0,headX:s},t),U.face=n>.2&&n<.75?"yawn":null,U.once("yawn",n>.2)&&Te.yawn()}},dance:{dur:4.4,pose:(n,e,t)=>{let i=Rt(n,.1,.12),s=Math.sin(t*9),r=!X._held;et(e,{rz:1.6+s*.5,rx:0,rez:.7-s*.5,rex:0,headZ:s*.12,lean:s*.05},i),r&&et(e,{lz:-1.6+s*.5,lx:0,lez:-.7-s*.5,lex:0},i),U.bob=Math.abs(s)*.06*i,U.sway=Math.sin(t*4.5)*.35*i,U.face="sunny",U.beat(.42)&&(ft.getWorldPosition(Ve),Pt("note",Ve.clone().add(new v(fe(-.6,.6),.4,.3)),{v:new v(fe(-.2,.2),.6,0),size:.16,life:1.4,wob:.6,color:11006928}),Te.note())}},admire:{dur:2.2,pose:(n,e)=>{let t=Rt(n,.35,.2);X._held||et(e,{lz:-.95,lx:0,lez:1.25,lex:.15},t),et(e,{rz:.95,rx:0,rez:-1.25,rex:.15,headX:-.08},t),U.face="squint"}},pet:{dur:1.4,pose:(n,e,t)=>{let i=Rt(n,.15,.3),s=X._held?-1:1;et(e,{headZ:s*(.14+Math.sin(t*11)*.04),headX:.12},i),U.face="content",U.beat(.32)&&(ft.getWorldPosition(Ve),Pt("heart",Ve.clone().add(new v(fe(-.4,.4),.55,.3)),{v:new v(0,.6,.1),size:.12,life:1.1,wob:.4}))}},scroll:{dur:3.4,pose:(n,e)=>{let t=Rt(n,.2,.2);et(e,{lz:-.12,lx:-1.15,lez:.6,lex:-.85,headX:.3,headZ:.04},t),U.headY=-.3*t,U.item={ry:Math.PI*t,rx:-.35*t,rz:.25*t},w.lookTarget.set(-.4,-.7),w.lastPointer=w.t,U.face=n>.2&&n<.62?"big":n>=.62&&n<.85?"squint":null;let i=St.get("phone");i&&i.userData.drawScreen&&U.beat(.08)&&i.userData.drawScreen(U.t*40),U.once("giggle",n>.62)&&Te.giggle()}},selfie:{dur:4.6,pose:(n,e,t)=>{let i=Rt(n,.14,.16),s=bt((n-.6)/.12);et(e,{lz:-.6,lx:-2.39,lez:.08,lex:-.08,headX:-.1,headZ:-.1,rz:1.2,rx:-.3,rez:1.6,rex:-.25},i*(1-s)),et(e,{lz:-.3,lx:-1.3,lez:.35,lex:-.5,headX:.04,headZ:-.08},i*s),U.headY=-.32*i*(1-s),U.item={rx:-.3*i*(1-s),ry:(-2*(1-s)+Math.PI*s)*i},U.rightUpright=i*(1-s),hi(Mt,n>.1&&n<.6?"peace":"open");let r=St.get("phone");r&&r.userData.selfie&&U.beat(.06)&&r.userData.selfie(n<.5?"view":n<.56?"flash":"photo",t),U.face=n<.16?null:n<.48?"big":n<.6?"wink":n<.9?"heart":null,U.once("shutter",n>.5)&&Ib(),U.once("photo",n>.535)&&Lb(),U.once("giggle",n>.72)&&Te.giggle()},end:()=>{let n=St.get("phone");n&&(n.userData.took=!1,n.userData.drawScreen&&n.userData.drawScreen(0))}},munch:{dur:4.4,pose:(n,e)=>{let t=Rt(n,.14,.18),i=n<.64,s=bt((n-.66)/.1)*t;et(e,{rz:.2,rx:-1.66,rez:-.5,rex:-.62,headX:.2,headZ:-.08},t*(i?1:0)),et(e,{rz:.42,rx:$p(),rez:-.7,rex:-.35,headX:.04},s),i&&(e.rex+=Math.sin(U.t*20)*.04*t),U.rightUpright=i?t:0,U.once("grab",n>.13)&&(hi(Mt,"pinch",.09,{dy:.035+Math.max(0,Mt.fore.scale.x-1)*.07}),zi.scale.setScalar(1),zi.visible=!0);let r=Math.floor(U.t/.42);if(n>.24&&i&&U.once("bite"+r,!0)){Te.chomp(),zi.scale.multiplyScalar(.85),zi.getWorldPosition(Ve);for(let o=0;o<3;o++)Pt("glow",Ve.clone(),{v:new v(fe(-.3,.3),fe(0,.3),fe(.1,.4)),g:1.6,size:.025,life:.7,color:16096779})}U.once("gone",n>.64)&&(zi.visible=!1,hi(Mt,"open")),U.once("burp",n>.84)&&(Te.burp(),w.puff=1,ft.getWorldPosition(Ve),Pt("glow",Ve.clone().add(new v(0,-.1,.6)),{v:new v(0,.3,.2),size:.16,grow:1.6,life:1,color:14870768})),U.face=n<.2?"big":i?"kawaii":"stuffed"},cleanup:()=>{zi.visible&&(zi.visible=!1,hi(Mt,"open"))}},flex:{dur:2.4,pose:(n,e)=>{let t=Rt(n,.2,.25);et(e,jp({lz:-1.3,lx:-.25,lez:-1.75,lex:-.2,rz:1.3,rx:-.25,rez:1.75,rex:-.2,headX:-.06}),t),U.rightUpright=t,U.face=n>.18&&n<.86?"smirk":null,U.once("pow",n>.32)&&(Te.up(),Ln("star",8),w.bounceV+=.6)}},gym:{dur:9.4,pose:(n,e)=>{let t=Rt(n,.07,.1),i=U.t-.75,s=n>.075&&n<.7?1:0;U.once("kit",n>.05)&&so(!0,"gym");let r=1.2,o=Bu(i,r),a=Bu(i-r/2,r),l=bt((n-.38)/.24),c=o.k*s,h=a.k*s,u=bt((n-.7)/.04)*(1-bt((n-.86)/.05)),f=bt((n-.87)/.05)*t,d=1-Math.max(u,f),g=1.62-.16*pt.buff;et(e,{lz:-.48,lx:-.12-.42*c,lez:.14,lex:-.2-g*c,rz:.48,rx:-.12-.42*h,rez:-.14,rex:-.2-g*h,headX:.02-.08*l*Math.max(c,h),headZ:(h-c)*.06},t*d),et(e,{lz:-.5,lx:.12,lez:.1,lex:0,rz:.5,rx:.12,rez:-.1,rex:0},u),et(e,{lz:-1.3,lx:-.25,lez:-1.75,lex:-.2,rz:1.3,rx:-.25,rez:1.75,rex:-.2,headX:-.06},f),U.rightUpright=0,U.freeHands=!0,U.bob=(-.015*(c+h)-.02*l*Math.max(c,h))*t,e.lean+=(h-c)*.04*l;let y=s&&(o.top&&o.n>=0||a.top&&a.n>=0);U.effort=s?.55+.45*l:0,U.strain=y?.4+.6*l:0,s&&i>0&&U.once("L"+o.n,o.top)&&(Te.lift(),o.n>1&&ji(1+(l>.5?1:0))),s&&i>0&&U.once("R"+a.n,a.top)&&(Te.lift(),a.n>1&&l>.3&&ji(1)),U.once("drop",n>.74)&&(is.forEach(p=>{p.visible=!1}),Te.thud(),w.bounceV-=.4),n>=.74&&n<.86?ca(e,n,.74,.86):U.face=n<.075?"calm":s?y?"strain":l>.55?"puff":"focus":"smirk",U.once("pow",n>.9)&&(Te.up(),Ln("star",10),w.bounceV+=.7)},cleanup:()=>ha()},bench:{dur:9.6,pose:(n,e)=>{let t=Rt(n,.1,.1);U.once("kit",n>.01)&&so(!0,"bench"),U.benchPress=n>.14&&n<.79;let i=bt((n-.06)/.08)*(1-bt((n-.8)/.08));ci.visible=i>.92,Object.assign(U,{freeHands:!0,tilt:-.95*i,legTilt:(-.5+.95*i)*t,floorY:ga,headFree:!0,liftK:t,facing:-.5*t});let s=U.t-1.5,r=Bu(s,1.45,.34,.16),o=n>.15&&n<.76?1:0,a=o?r.k:0,l=bt((n-.42)/.24),c={lz:-1.05,lx:-.62,lez:0,lex:-.98,rz:1.05,rx:-.62,rez:0,rex:-.98},h={lz:-.3,lx:-1.32,lez:0,lex:-.02,rz:.3,rx:-1.32,rez:0,rex:-.02};U.press=a;let u={};for(let d in c)u[d]=Wt(c[d],h[d],a);et(e,{...u,headX:.3,headZ:0,lean:0},i),U.headY=0;let f=o&&r.top&&r.n>=0;U.effort=o?.6+.4*l:0,U.strain=f?.5+.5*l:o&&r.rising?.25:0,U.legKick=o?Math.sin(U.t*9)*.06*l:0,n>=.8&&n<.92?ca(e,n,.8,.92):U.face=n<.12?null:n<.8?f||r.rising&&a>.45?"strain":l>.5?"puff":"focus":"smirk",o&&s>0&&U.once("rep"+r.n,r.top)&&(Te.lift(),r.n>=1&&ji(1+(l>.5?1:0))),U.once("pow",n>.93)&&(Te.up(),Ln("star",8),w.bounceV+=.5)},cleanup:()=>ha()},pilates:{dur:11.5,pose:(n,e,t)=>{let i=Rt(n,.08,.1);U.once("kit",n>.01)&&so(!0,"pilates");let s=0,r=0,o=-.75;if(n<.52){let a=Math.max(0,U.t-.8)*1.45,l=(1-Math.cos(a))/2,c=Math.sin(a)<0;s=Wt(.3,-1.3,l)*bt(n/.08),et(e,{lz:-.3,lx:-1.35,lez:.1,lex:-.1,rz:.3,rx:-1.35,rez:-.1,rex:-.1,headX:.22+.12*(1-l)},i),U.face=l>.6?"focus":c&&l<.5?"strain":"focus",U.strain=c&&l<.45?.6:0,U.effort=.6,U.headY=.35*bt(-s)}else if(n<.84){s=-1.15,r=-.7;let a=Math.sin(t*16)*.16;et(e,{lz:-.22,lx:.22+a,lez:.05,lex:0,rz:.22,rx:.22+a,rez:-.05,rex:0,headX:.36},i),U.face=Math.floor(U.t/1.1)%2?"puff":"strain",U.strain=.55,U.effort=1,U.headY=.4,U.beat(.9)&&ji(1)}else et(e,{lz:-1.15,rz:1.15,lez:.3,rez:-.3,headX:-.05},i),U.effort=0,U.strain=0,U.headY=0,n<.93?ca(e,n,.84,.93):U.face="content";Object.assign(U,{freeHands:!0,tilt:s*i,legTilt:(-Math.PI/2-s+r)*i,floorY:.025,headFree:!1,liftK:i,facing:o*i}),U.once("breathe",n>.6)&&Te.puff()},cleanup:()=>ha()},treadmill:{dur:8.6,pose:(n,e,t)=>{let i=Rt(n,.1,.12),s=pt.round;U.once("kit",n>.02)&&so(!0,"treadmill");let r=It(t-(U.lastT??t),0,.1);U.lastT=t;let o=i*(n<.76?1:1-.75*bt((n-.76)/.08));U.step=(U.step||0)+12*(1-.3*s)*r*o;let a=Math.sin(U.step),l=bt((n-.35)/.3);Object.assign(U,{freeHands:!0,facing:1*i,stepAmp:.6*o,tilt:.12*o}),U.runPace=o,U.bob=0,et(e,{lz:-.4,lx:a*.75*o,lez:.15,lex:-1.3,rz:.4,rx:-a*.75*o,rez:-.15,rex:-1.3,headX:.06+.08*l,headZ:a*.04*o},i),xi.userData.speed=1.6*o,U.effort=n<.8?.5+.5*l:0,U.strain=0,n>=.82&&n<.94?ca(e,n,.82,.94):U.face=n<.12?null:n<.35?"focus":n<.82?Math.floor(U.t/1.6)%3===2?"puff":"pant":"content";let c=Math.floor(U.step/Math.PI);n>.08&&n<.92&&U.once("s"+c,!0)&&(Te.step(),c%5===4&&n<.8&&ji(1+(l>.5?1:0)))},cleanup:()=>{xi.userData.speed=1.6,ha()}},jacks:{dur:6.4,pose:(n,e)=>{let t=Rt(n,.08,.12),i=q0(U.t),s=i.active;U.once("kit",n>.01)&&so(!0,"jacks"),U.freeHands=!0;let r=i.spread;et(e,{lz:-.38-1.45*r,lez:.12,lx:0,lex:0,rz:.38+1.45*r,rez:-.12,rx:0,rex:0,headX:-.04*r},t),U.legSpread=r,U.jumpHeight=i.height;let o=bt((n-.3)/.3);i.landing>0&&U.once("land"+i.landing,!0)&&(Te.step(),i.landing%3===0&&ji(1+(o>.6?1:0),1.1)),U.effort=s?.5+.5*o:0,n>=.8&&n<.93?ca(e,n,.8,.93):U.face=n<.3?"kawaii":n<.55?"focus":n<.8?"pant":"content"},cleanup:()=>ha()},belly:{dur:2.6,pose:(n,e,t)=>{let i=Rt(n,.2,.25),s=!!X._held,r=$p();et(e,{rz:.42,rx:r,rez:-.7+Math.sin(t*9)*.1,rex:-.35,headX:.12},i),s||et(e,{lz:-.42,lx:r,lez:.7-Math.sin(t*9)*.1,lex:-.35},i),U.face=n>.15&&n<.85?"stuffed":null,U.once("burp",n>.6)&&Math.random()<.6&&Te.burp()}},stomp:{dur:1.8,pose:(n,e,t)=>{let i=Rt(n,.1,.25);et(e,jp({lz:-.66,lx:.08,lez:.32,lex:-.12,rz:.66,rx:.08,rez:-.32,rex:-.12,headX:.12,headZ:Math.sin(t*14)*.05}),i),U.face="angry",U.once("hop",n>.12)&&(w.bounceV+=1.2),U.once("thud",n>.42)&&(Te.thud(),Te.grr(),ft.getWorldPosition(Ve),[-1,1].forEach(s=>{for(let r=0;r<3;r++)Pt("glow",Ve.clone().add(new v(s*.62,.3,0)),{v:new v(s*fe(.2,.5),fe(.4,.8),0),size:.13,grow:1.5,life:1,color:14870768})}))}},buzz:{dur:1.8,pose:(n,e,t)=>{let i=Rt(n,.1,.2);et(e,{headZ:Math.sin(t*38)*.06,headX:-.04},i),vt.position.x+=Math.sin(t*70)*.012*i,w.lookTarget.set(Math.sin(t*9)*.8,.1),w.lastPointer=w.t,U.face="buzzed",U.once("zip",n>.1)&&Ke(880,.25,{type:"square",vol:.025,slide:1.6})}},swat:{dur:1.6,pose:(n,e)=>{let t=Rt(n,.15,.3),i=Math.sin(It(n/.5,0,1)*Math.PI);if(et(e,{rz:1.5+i*.4,rx:-.3,rez:.5+i*.8,rex:0,headZ:-.06},t),U.face=n<.4?"worried":"squint",U.once("hit",n>.3)){let s=X0.find(r=>r.s.visible);s&&(s.pop=1.4,Te.ding(),Pt("spark",s.s.position.clone(),{size:.12,life:.4,add:!0}))}}},lick:{dur:3,pose:(n,e,t)=>{let i=Rt(n,.22,.22);et(e,{lz:-.14,lx:-1.56,lez:.44,lex:-.52,headX:.16,headZ:.06},i),U.headY=-.4*i,U.item={rz:-.3*i},U.face=n>.24&&n<.8?"tongue":n>=.8?"content":null;let s=St.get("icecream");s&&s.userData.scoops.forEach((r,o)=>{r.scale.x=r.scale.z=1+Math.max(0,Math.sin(t*9+o))*.06*i}),n>.3&&n<.76&&U.beat(.35)&&Te.slurp()}},shake:{dur:2,pose:(n,e,t)=>{let i=Rt(n,.15,.25),s=Math.sin(t*28)*i;if(et(e,{lez:.08+.25*s,lex:-1.1+.12*s,lx:-.35,headZ:-.12*i},1),U.item={rz:.3*s},w.lookTarget.set(-.5,-.3),w.lastPointer=w.t,U.face=n>.15&&n<.7?"big":n>=.7?"money":null,n>.15&&n<.7&&U.beat(.11)&&Te.coin(),U.once("pop",n>.72)){let r=St.get("piggy");r&&(r.getWorldPosition(Ve),zc(Ve.clone().add(new v(0,.1,0)),1,.5))}}},read:{dur:3.4,pose:(n,e)=>{let t=Rt(n,.2,.2);et(e,{lz:-.2,lx:-1.2,lez:.5,lex:-.7,headX:.25},t),U.headY=-.25*t,U.item={rx:-.25*t};let i=St.get("receipt");i&&(i.userData.strip.scale.y=1+.6*bt((n-.1)/.4)*t),w.lookTarget.set(-.35+Math.sin(n*30)*.12,-.7+n*.3),w.lastPointer=w.t,U.face=n>.2&&n<.55?"big":n>=.55&&n<.72?"surprised":n>=.72?"content":null}},sit:{dur:7,pose:(n,e,t)=>{let i=Rt(n,.14,.14);U.bob=-.17*i,U.legX=-1.35*i,et(e,{lez:.3,lex:-.2,rez:-.3,rex:-.2},X._held?0:i),et(e,{lz:X._held?e.lz:-.62,rz:.62,lean:Math.sin(t*.9)*.03,headX:.04+Math.sin(t*.5)*.04},i),U.face=n>.2&&n<.85?"calm":null,U.once("plop",n>.13)&&(Te.step(),w.bounceV+=.3)}},nod:{dur:3.4,pose:(n,e)=>{let t=bt(n/.7)*(n<.72?1:0),i=n>=.72?Rt((n-.72)/.28,.1,.5):0,s=!!X._held,r=s&&Dn[X._held]&&Dn[X._held].type==="cradle";et(e,{headX:(r?.2:s?.34:.45)*t-.12*i,headZ:.12*t,lean:.04*t},1),s&&!r&&et(e,{lz:-.66,lx:.08,lez:.1,lex:-.55},t),U.face=n<.72?"sleepy":"surprised",U.once("jolt",n>.72)&&(w.bounceV+=1,Te.bleep()),n<.7&&U.beat(1.1)&&(ft.getWorldPosition(Ve),Pt("z",Ve.clone().add(new v(.55,.45,.1)),{v:new v(.12,.35,0),size:.16,life:1.8,grow:.4,wob:.3}))}},hello:{dur:1.8,pose:(n,e,t)=>{let i=Rt(n,.15,.25);et(e,{rz:1.4,rx:0,rez:1.25+Math.sin(t*16)*.35,rex:0,headZ:-.08},i),U.face="sunny",U.once("hop",n>.1)&&(w.bounceV+=1.3,Te.boop())}},walk:{dur:6,pose:(n,e,t)=>{let i=pt.round,s=pt.jitter,r=pt.buff,o=Rt(n,.1,.14),a=i>.45&&n>.42&&n<.6,l=i>.45?(n<.42?n:n<.6?.42:n-.18)/.82:n,c=Math.sin(l*Math.PI*2)*.5*(1-.3*i),h=Math.cos(l*Math.PI*2),u=10*(1-.42*i)*(1+.55*s);U.walkX=c*o,U.facing=a?0:Math.atan2(h,.35)*.9*o*(h===0?0:1);let f=It(t-(U.lastT??t),0,.1);U.lastT=t,a||(U.step=(U.step||0)+u*f);let d=U.step,g=a?0:(.42*(1-.38*i)+.08*r)*o;U.stepAmp=g;let y=Math.sin(d);e.lean+=y*(.035+.13*i)*o*(a?0:1),U.bob=-Math.abs(y)*(.012+.04*i)*o*(a?0:1)+(s>.3?Math.abs(Math.sin(d*2))*.02*s*o:0);let p=.32*i;et(e,{lz:-.38-p+y*.25*(1-.5*i),rz:.38+p+y*.25*(1-.5*i)},X._held?0:o),X._held||et(e,{lx:y*(.45+.2*r)*(1-.4*i)},o),et(e,{rx:-y*(.45+.2*r)*(1-.4*i),headX:-.07*r+.08*i},o),a?(et(e,{headX:.18,rz:.42,rx:-.75,rez:-.7,rex:-.35},o),U.face="pant",U.once("puff",!0)&&(Te.puff(),ji())):U.face=s>.5?"buzzed":r>.5?"smirk":null;let m=Math.floor(d/Math.PI);!a&&U.once("step"+m,!0)&&(i>.35?Te.thudStep():Te.step(),i>.5&&(w.bounceV-=.15))}}};X.body={round:0,jitter:0,bags:0,pings:0,party:0,buff:0};var pt={round:0,jitter:0,party:0,buff:0},zn=null;function mb(n){if((zn==null?void 0:zn.id)===n.id)return;Ra(!0),Mo("all");let e=It(Number(n.from)||0,0,1),t=It(Number(n.to)||0,0,1);pt.round=e,X.body.round=t,zn={id:n.id,from:e,to:t,t:0},w.nextIdle=8}function gb(n){if(!zn)return!1;let e=zn;e.t+=n;let t=It((e.t-1.2)/2.4,0,1);return pt.round=Cs?e.t<1.2?e.from:e.to:Wt(e.from,e.to,t*t*(3-2*t)),e.t>=4.2&&(pt.round=e.to,zn=null,Us("sizeComplete",{id:e.id})),!0}function wa(n,e){if(!n||typeof n!="object")return;let t=(i,s=1)=>typeof i=="number"&&Number.isFinite(i)?It(i,0,s):0;X.body={round:t(n.round),jitter:t(n.jitter),bags:Math.round(t(n.bags,3)),pings:Math.round(t(n.pings,5)),party:t(n.party),buff:t(n.buff)},e&&Object.assign(pt,{round:X.body.round,jitter:X.body.jitter,party:X.body.party,buff:X.body.buff})}var yb=oe(wt),_b=[[.62,.58,-.45],[-.6,.66,.4],[.94,-.14,-.9]],vb=_b.map(([n,e,t],i)=>{let s=oe(yb,n,0,e);s.rotation.y=t;let r=["#f472b6","#fbbf24","#60a5fa"][i],o=ie(r,{roughness:.85,clearcoat:0}),a=k(new Ze(.22,.26,.11,2,.012),o,s,"item");a.position.y=.13;let l=k(new Ze(.225,.03,.115,2,.008),ie(Oc(r,"#000000",.18),{roughness:.8}),s,"item");return l.position.y=.25,k(new Pn(.055,.008,6,20,Math.PI),ie("#f8fafc",{roughness:.9}),s,"item").position.set(0,.26,0),Ss(s,.1,{bg:"#ffffff",fg:r,dot:"#22c55e",size:.78}).position.set(0,.13,.0565),s.scale.setScalar(.001),s.visible=!1,s}),xb=at(128,128,(n,e)=>{n.fillStyle="#ef4444",n.beginPath(),n.arc(e/2,e/2,e*.42,0,7),n.fill(),n.fillStyle="#ffffff",n.beginPath(),n.moveTo(e*.32,e*.62),n.quadraticCurveTo(e*.32,e*.3,e/2,e*.3),n.quadraticCurveTo(e*.68,e*.3,e*.68,e*.62),n.lineTo(e*.74,e*.68),n.lineTo(e*.26,e*.68),n.closePath(),n.fill(),n.beginPath(),n.arc(e/2,e*.74,e*.06,0,7),n.fill()}),uf=oe(_t,0,.36,qn(Ut,Nt,0,.36-on)-.004);uf.visible=!1;var W0=k(new Qe(.024,16,12),De.shade,uf,"body");W0.scale.set(1,1.3,.35);var X0=Array.from({length:5},(n,e)=>{let t=new Ks(new Js({map:xb,transparent:!0,depthWrite:!1}));return t.userData.noHit=!0,t.scale.setScalar(.001),t.visible=!1,wt.add(t),{s:t,pop:0,k:0,ph:e*1.7}});function bb(){let n=oe(null),e=ie("#334155",{roughness:.35,metalness:.6});return k(new He(.018,.018,.29,12),De.silver,n,"item"),[-1,1].forEach(t=>{let i=k(new He(.056,.056,.04,24),e,n,"item");i.position.y=t*.132}),n.visible=!1,n}var is=[zt,Mt].map(n=>{let e=bb();return e.rotation.x=Math.PI/2,n.holdFix.add(e),e}),Ls=(()=>{let n=oe(null);return n.visible=!1,n})();R0.add(Ls);var Qp="";function e0(n){let e=cf(En());if(n&&Qp!==e.key){Ls.clear();let t=Es(e,{yb:()=>e.screenTop+.02,yt:()=>e.screenTop+.1,off:.03,m:4}),i=k(t.geo,ie("#ef4444",{roughness:.9,clearcoat:0,side:gt}),Ls,"item");i.position.y=-e.half[1],Qp=e.key}Ls.visible=n}var zi=(()=>{let n=oe(null),e=ie("#f59e0b",{roughness:.55}),t=k(new He(.068,.062,.03,24),e,n,"item");t.position.y=-.04;let i=k(new He(.072,.072,.026,24),ie("#78350f",{roughness:.8}),n,"item");i.position.y=-.013;let s=k(new ni(.11,.006,.11),ie("#facc15",{roughness:.5}),n,"item");s.position.y=.003,s.rotation.y=.4;let r=k(new He(.076,.07,.008,18),ie("#22c55e",{roughness:.6}),n,"item");r.position.y=.011;let o=U0(.07,.05,.07,e,n);o.position.y=.015;for(let a=0;a<7;a++){let l=a/7*Math.PI*2,c=k(new Qe(.005,6,4),ie("#fef3c7"),n,"item");c.position.set(Math.cos(l)*.035,.055,Math.sin(l)*.035),c.scale.set(1.6,.6,1)}return n.visible=!1,Mt.holdFix.add(n),n})();function q0(n){let s=It(n-.48,0,4.4),r=Math.min(9,Math.floor(s/.44)),o=(s-r*.44)/.44,a=It((o-.2)/.8,0,1),c=r%2===0?bt(a):1-bt(a);return{active:n>=.48&&n<.48+.44*10,spread:c,height:.24*4*a*(1-a),landing:Math.min(10,Math.floor(s/.44))}}var oc=new v;function fo(n,e=-9,t=3){n.updateWorldMatrix(!0,!1);let i=n.geometry.attributes.position,s=9;for(let r=0;r<i.count;r+=t)i.getY(r)<e||(oc.fromBufferAttribute(i,r).applyMatrix4(n.matrixWorld),vt.worldToLocal(oc),oc.y<s&&(s=oc.y));return s}function Mb(n,e,t){let i=_t.scale.y,s=_t.scale.z,r=Math.cos(n),o=Math.sin(n),a=Nt*Math.min(i,s),l=Ut[1]*i,c=Ut[2]*s,h=bi+(on*i-bi)*r-((l-a)*Math.abs(r)+(c-a)*Math.abs(o)+a),u=n+oi.rotation.x,f=Math.cos(u),d=Math.sin(u),g=oi.position.y-bi,p=bi+g*r+ft.position.y*f-((Ei[1]-Kn)*Math.abs(f)+(Ei[2]-Kn)*Math.abs(d)+Kn);return t?Math.max(e-h,.01-p):e-Math.min(h,p)}var Da=oe(vt),ga=.17,Y0=ie("#111827",{roughness:.7}),Zu=ie("#334155",{roughness:.4,metalness:.5}),Fc=(()=>{let n=oe(Da,0,0,-.24);return k(new Ze(.5,.07,.56,3,.03),Y0,n,"item").position.set(0,ga-.035,-.24),[[-.16,-.02],[.16,-.02],[-.16,-.46],[.16,-.46]].forEach(([s,r])=>{k(new He(.02,.02,ga-.07,10),Zu,n,"item").position.set(s,(ga-.07)/2,r)}),k(new Ze(.46,.03,.06,2,.012),Zu,n,"item").position.set(0,.015,-.46),Ss(n,.06,{bg:"#22c55e",size:.8}).position.set(0,ga-.035,.041),n.visible=!1,n})(),Aa=(()=>{let n=oe(bn),e=k(new Ze(.5,.48,.07,3,.03),Y0,n,"item");return e.position.z=-.035,k(new He(.018,.018,.4,10),Zu,n,"item").position.set(0,-.06,-.09),n.visible=!1,n})(),ci=(()=>{let n=oe(bn),e=ie("#1f2937",{roughness:.35,metalness:.6}),t=k(new He(.016,.016,1,12),De.silver,n,"item");t.rotation.z=Math.PI/2;let i=[-1,1].map(s=>{let r=oe(n);return[0,.05].forEach((o,a)=>{let l=k(new He(a?.11:.15,a?.11:.15,.04,28),e,r,"item");l.rotation.z=Math.PI/2,l.position.x=s*o}),r});return n.userData.fit=s=>{n.userData.halfGrip=s,t.scale.y=s*2+.5,i[0].position.x=-s-.14,i[1].position.x=s+.14},n.visible=!1,n})(),kc=(()=>{let n=oe(Da);k(new Ze(1,.025,2.1,2,.012),ie("#a78bfa",{roughness:.9,clearcoat:0}),n,"item").position.set(0,.0125,-.55);let t=Ss(n,.16,{fg:"#ffffff",dot:"#22c55e",size:.85});return t.rotation.x=-Math.PI/2,t.position.set(0,.026,.38),n.visible=!1,n})(),xi=(()=>{let n=oe(Da),e=ie("#334155",{roughness:.4,metalness:.4}),t=at(64,256,(l,c,h)=>{l.fillStyle="#111827",l.fillRect(0,0,c,h),l.fillStyle="#1f2937";for(let u=0;u<h;u+=16)l.fillRect(0,u,c,6)},{repeat:[1,4]});k(new Ze(.86,.1,1.5,3,.04),e,n,"item").position.set(0,.05,.05);let s=k(new vn(.7,1.4),new si({map:t,roughness:.9}),n,"item");s.rotation.x=-Math.PI/2,s.position.set(0,.102,.05),[-1,1].forEach(l=>{Zt([new v(l*.4,.1,.66),new v(l*.43,.75,.74),new v(l*.86,.78,.5),new v(l*.88,.78,.15)],.022,De.silver,n,!1,30)});let r=at(256,128,(l,c,h)=>{l.fillStyle="#0b1220",l.fillRect(0,0,c,h),ts(l,46,h/2,64,{}),l.fillStyle="#34d399",l.font="700 40px -apple-system, Arial",l.fillText("2.4 km",92,64),l.fillStyle="#94a3b8",l.font="600 24px -apple-system, Arial",l.fillText("keep going!",92,98)}),o=k(new Ze(.5,.2,.08,3,.03),e,n,"item");o.position.set(0,.62,.8),o.rotation.x=.5;let a=new nt(new vn(.42,.16),new jt({map:r}));return a.position.set(0,.62+.02,.8-.048),a.rotation.set(.5,Math.PI,0),a.userData.part="item",n.add(a),$i(n,(l,c)=>{n.visible&&(t.offset.y-=(c||.016)*(n.userData.speed??1.6))}),n.userData.base=new v(1.32,1,1.12),n.scale.copy(n.userData.base),n.userData.beltY=.102,n.visible=!1,n})();Ls.name="sweatband";zi.name="burger";Fc.name="bench";Aa.name="backrest";ci.name="barbell";kc.name="mat";xi.name="treadmill";is.forEach((n,e)=>{n.name="dumbbell"+e});var Ds={gym:[],bench:[Fc,Aa,ci],pilates:[kc],treadmill:[xi],jacks:[]},uo=(()=>{let n=P0(512,256,16,{seed:5,fade:.12,speed:1.2,repeat:[3,1]}),e=at(4,128,(i,s,r)=>{let o=i.createLinearGradient(0,0,0,r);o.addColorStop(0,"#000"),o.addColorStop(.12,"#fff"),o.addColorStop(.7,"#aaa"),o.addColorStop(1,"#000"),i.fillStyle=o,i.fillRect(0,0,s,r)}),t=new nt(new He(.98,1.08,1.7,64,1,!0,.7,Math.PI*2-1.4),new jt({map:n.tex,alphaMap:e,color:"#4ade80",transparent:!0,opacity:.75,blending:Pi,depthWrite:!1,side:gt}));return t.position.y=.85,t.userData.noHit=!0,t.userData.glow=!0,t.castShadow=!1,t.visible=!1,vt.add(t),t.userData.step=n.step,t})();var Eb=new yt,Sb=new yt,Tb=new yt;function wb(n,e){var L;let t=X.life,i=t!=="dead",s=En(),r=s==="baby",o=X.body;gb(n)||(pt.round=Ct(pt.round,i?o.round:o.round*.6,1.4,n)),pt.jitter=Ct(pt.jitter,i&&t==="ok"?o.jitter:0,2,n),pt.party=Ct(pt.party,i&&t==="ok"?o.party:0,2,n),pt.buff=Ct(pt.buff,o.buff,1.4,n);let a=pt.round,l=w.puff||0,c=1+It(-w.bounceV*.012,-.03,.05)*a,h=(1+.72*a+.06*l)*c,u=1+.86*a+.1*l;r||_t.scale.set(h,_t.scale.y*(1+.1*a),u);let f=st.visible?st.scale.x:1,d=.074*(((L=X._armK)==null?void 0:L.k)||1)*(1+.6*pt.buff)*(1+.28*a),g=Math.max((.45+.31*a+.025*l)*f+.05*pt.buff,Ut[0]*h*f+d*.7+.018);zt.g.position.x=-g,Mt.g.position.x=g;let y=Ut[2]*u*(st.visible?st.scale.z:1),p=U.name==="bench"?Math.max(0,y-.17)*Rt(U.t/U.dur,.12,.12):0;[zt,Mt].forEach(I=>{I.g.position.z=p}),w.legSpread=U.name==="jacks"?U.legSpread:Ct(w.legSpread||0,U.legSpread||0,14,n),hr.forEach((I,V)=>{let T=V?1:-1;I.position.x=T*(.14+.13*a+.15*w.legSpread),I.rotation.z=T*.32*w.legSpread,I.scale.set(1+.5*a,1-.14*a,1+.4*a),I.rotation.y=T*.32*a}),uf.visible=!r&&a>.2&&!st.visible,W0.scale.setScalar(It((a-.2)*2,.001,1));let m=new v(_t.scale.x*or.scale.x,_t.scale.y*or.scale.y,_t.scale.z*or.scale.z),x=1+.12*a,_=1+.3*a,M=_/_t.scale.x,D=_/_t.scale.z,P=!r&&Is[X.wear.top],A=X.wear.neck&&St.get(X.wear.neck);if(A&&A.visible){let I=T=>T.isMesh&&(T.geometry.type==="TorusGeometry"||T.geometry.type==="TubeGeometry");A.children.forEach(T=>{I(T)&&T.scale.set(M/or.scale.x,1,D/or.scale.z)}),(A.position.z>.15?[A]:A.children.filter(T=>!I(T))).forEach(T=>{T.userData.base||(T.updateMatrix(),T.userData.base={p:T.position.clone(),q:T.quaternion.clone(),s:T.scale.clone()},T.matrixAutoUpdate=!1);let N=T.userData.base,H=N.p.z;if(N.p.z>.15&&A!==T){let q=qn(Ut,Nt,N.p.x*or.scale.x,N.p.y-on);H=q+(N.p.z-q)/m.z}else if(A===T){let q=qn(Ut,Nt,N.p.x,N.p.y-on);H=q+(N.p.z-q)/m.z}T.userData.onRing&&(H=N.p.z*D),T.matrix.makeTranslation(N.p.x*(T.userData.onRing?M:1),N.p.y,H).multiply(Eb.makeScale(1/m.x,1/m.y,1/m.z)).multiply(Tb.makeRotationFromQuaternion(N.q)).multiply(Sb.makeScale(N.s.x*x,N.s.y*x,N.s.z*x)),T.matrixWorldNeedsUpdate=!0})}["hoodie_hood",P&&P.extra].forEach(I=>{let V=I&&St.get(I);V&&V.visible&&V.scale.set(M,1,D)});let F=!r&&st.visible&&Is[X.wear.top]?X.wear.top:null;if(F){let I=Math.round(_t.scale.x/_t.scale.y*5)/5;I!==st.userData.aspect&&(st.userData.aspect=I,st.material=L0("t:"+F,Is[F],I))}let E=(1+.6*pt.buff)*(1+.28*a);[zt,Mt].forEach(I=>{let V=X._armK||{k:1,k2:1};I.upper.scale.set(V.k*E,1,V.k*E);let T=(1+.32*pt.buff)*(1+.22*a);I.fore.scale.set(V.k2*T,1,V.k2*T)});{let I=X._armK||{k:1,k2:1},V=I.k2*(1+.32*pt.buff)*(1+.22*a);is.forEach(q=>q.scale.set(1,1+.9*(V-1),1));let T=X.wear.watch&&St.get(X.wear.watch);T&&T.scale.set(V,1,V);let N=X._held&&Dn[X._held],H=Math.round(Math.max(0,zt.fore.scale.x-1)*.07*400)/400;N&&!w.kit&&H!==zt.fat&&(zt.fat=H,hi(zt,N.type,N.r,{...N,dz:(N.dz||0)+(N.type==="wrap"||N.type==="flat"||N.type==="cradle"?H:0),dy:(N.dy||0)+(N.type==="pinch"||N.type==="cradle"?H:0)}))}let b=pt.jitter;if(b>.01&&(vt.position.x+=Math.sin(e*57)*.008*b,oi.rotation.z+=Math.sin(e*43)*.022*b,i&&e>(w.nextZap||0)&&(w.nextZap=e+fe(1.2,2.6)/Math.max(.3,b),Pt("spark",Ve.clone().add(new v(fe(-.5,.5),.75*w.scale,fe(0,.3))),{v:new v(fe(-.4,.4),.5,0),size:.09,life:.4,add:!0}))),vb.forEach((I,V)=>{let T=i&&V<o.bags&&!w.kit,N=Ct(I.scale.x,T?1:.001,6,n);I.scale.setScalar(N),I.visible=N>.01}),ft.getWorldPosition(Ve),X0.forEach((I,V)=>{let T=i&&V<o.pings;if(I.k=Ct(I.k,T?1:0,5,n),I.s.visible=I.k>.02,!I.s.visible)return;let N=Math.max(1,o.pings),H=e*.55+V/N*Math.PI*2;T&&Math.random()<n*.12&&(I.pop=1,V===0&&Te.ding()),I.pop=Math.max(0,I.pop-n*3),I.s.position.set(Ve.x+Math.cos(H)*.98*w.scale,Ve.y+(.38+Math.sin(e*2.2+I.ph)*.06)*w.scale,Ve.z+Math.sin(H)*.62*w.scale+.05),I.s.scale.setScalar((.22+I.pop*.09+Math.sin(e*9+I.ph)*.006)*I.k*w.scale)}),pt.party>.3&&i&&e>(w.nextConfetti||0)){w.nextConfetti=e+fe(4,7);for(let I=0;I<10;I++)Pt("glow",Ve.clone().add(new v(fe(-.6,.6),.9,fe(0,.4))),{v:new v(fe(-.3,.3),fe(-.2,.3),fe(-.1,.2)),g:.8,size:.05,life:1.6,add:!0,color:new ge().setHSL(Math.random(),.9,.6).getHex()})}if(X.mood==="angry"&&i&&t==="ok"&&e>(w.nextSteam2||0)){w.nextSteam2=e+.45;let I=Math.random()<.5?-1:1;Pt("glow",Ve.clone().add(new v(I*.62*w.scale,.3*w.scale,0)),{v:new v(I*.25,.5,0),size:.12,grow:1.4,life:.9,color:14870768,wob:.2})}w.puff=Math.max(0,l-n*.6),Ab(n,y)}var t0=new v(0,-1,0);function Ab(n,e){if(w.kit!=="bench")return;let t=!!U.benchPress,i=bt((U.t/U.dur-.14)/.04)*(1-bt((U.t/U.dur-.75)/.04));if(w.press=Ct(w.press||0,U.press||0,12,n),ci.visible=t&&i>.98,!t)return;let s=w.press,r=ci.userData.halfGrip;ci.position.set(0,.48+.12*s,e+.11+.09*s),ci.quaternion.identity(),[zt,Mt].forEach(o=>{let a=new tn().setFromAxisAngle(new v(0,1,0),o.s*Math.PI/2),l=o.holdIn.position.clone();l.x*=o.s,l.applyQuaternion(a);let c=new v(o.s*r,ci.position.y,ci.position.z).sub(l),h=c.clone().sub(o.g.position),u=h.length(),f=.19,d=.205,g=It(u,.016,f+d-.001),y=h.normalize(),p=(f*f-d*d+g*g)/(2*g),m=Math.sqrt(Math.max(0,f*f-p*p)),x=new v(o.s,0,0).addScaledVector(y,-o.s*y.x).normalize(),_=o.g.position.clone().addScaledVector(y,p).addScaledVector(x,m),M=new tn().setFromUnitVectors(t0,_.clone().sub(o.g.position).normalize()),D=new tn().setFromUnitVectors(t0,c.clone().sub(_).normalize());o.g.quaternion.slerp(M,i),o.elbow.quaternion.slerp(M.clone().invert().multiply(D),i),o.handUp.quaternion.slerp(D.clone().invert().multiply(a),i)})}function Ju(n){return Math.min(fo(n.children[1],-9,1),fo(n.children[2],-9,1))}function Rb(){if(U.name==="treadmill"&&xi.visible){xi.position.y=-vt.position.y/vt.scale.y;let n=xi.position.y+xi.userData.beltY*xi.scale.y,e=U.runPace||0,t=[];hr.forEach((i,s)=>{let r=((U.step/(Math.PI*2)+s*.5)%1+1)%1,o=r>=.5,a=o?(r-.5)*2:r*2,l=.15*e,c=o?Wt(-l,l,bt(a)):Wt(l,-l,a);i.position.z=c,i.rotation.x=-Math.atan2(c,bi)*.55,t[s]=o?Math.sin(a*Math.PI)*.12*e:0}),bn.position.y+=n+.025*e,hr.forEach((i,s)=>{let r=Ju(i),o=n+.004+t[s],a=vt.worldToLocal(i.parent.localToWorld(new v)),l=vt.worldToLocal(i.parent.localToWorld(new v(0,1,0)));i.position.y+=(o-r)/(l.y-a.y)})}else if(U.name==="jacks"){vt.position.y=(U.jumpHeight||0)*vt.scale.y;let n=Math.min(...hr.map(Ju));bn.position.y+=.004-n}}var Z0={tilt:0,legTilt:0,floorY:null,headFree:!1,freeHands:!1,legSpread:0,liftK:1,effort:0,strain:0,legKick:0,benchPress:!1,press:0,runPace:0,jumpHeight:0},xc={sip:"drink",flip:"coin",tug:"balloon",scroll:"phone",selfie:"phone",lick:"icecream",shake:"piggy",read:"receipt"};function xn(n,e){let t=bo[n];if(!t||zn||xc[n]&&!(X._held&&Dn[X._held]&&Dn[X._held].kind===xc[n])||U.name&&!e)return!1;if(U.name&&Ra(!0),Ds[n]){let i=X._held&&St.get(X._held);i&&(i.visible=!1)}return Object.assign(U,{name:n,t:0,dur:t.dur,face:null,headY:null,item:null,rightUpright:0,bob:0,sway:0,walkX:0,facing:0,step:0,stepAmp:0,legX:0,fired:{},lastBeat:-1,lastT:void 0,...Z0}),!0}function Ra(n){let e=U.name,t=bo[U.name];t&&t.end&&!n&&t.end(),t&&t.cleanup&&t.cleanup(),Object.assign(U,{name:null,face:null,headY:null,item:null,rightUpright:0,bob:0,sway:0,walkX:0,facing:0,stepAmp:0,legX:0,...Z0}),hi(Mt,"open"),Ds[e]&&Us("workoutComplete",{completed:!n,workout:e})}U.once=(n,e)=>!e||U.fired[n]?!1:(U.fired[n]=!0,!0);U.beat=n=>{let e=Math.floor(U.t/n);return e===U.lastBeat?!1:(U.lastBeat=e,!0)};function Cb(n,e){U.name&&bo[U.name].pose(It(U.t/U.dur,0,1),n,e)}function n0(){let n=new Date().getHours(),t=n>=22||n<6?["nod","nod","stretch","sit"]:["stretch","walk","dance","sit"],i=X._held&&Dn[X._held]?Dn[X._held].kind:null;i&&t.push(...Array(3).fill({drink:"sip",coin:"flip",balloon:"tug",phone:"scroll",icecream:"lick",piggy:"shake",receipt:"read"}[i]).filter(Boolean)),i==="phone"&&t.push("selfie","selfie"),X.wear.watch&&t.push("wrist","wrist");let s=X.body||{};return s.round>.3&&t.push("belly","belly","munch"),s.party>.3&&t.push("dance","dance"),s.jitter>.3&&t.push("buzz","buzz"),s.pings>0&&t.push("swat"),s.buff>.3&&t.push("flex","flex"),t}function so(n,e="gym"){let t=X._held&&St.get(X._held);if(Object.values(Ds).flat().forEach(i=>{i.visible=!1}),n){t&&(t.visible=!1),["hat","back","bag"].forEach(s=>{let r=X.wear[s],o=r&&St.get(hf(s,r));o&&(o.visible=!1)}),X._hover=!1,xo.visible=En()!=="kid",uo.visible=!1;let i=e==="pilates"||e==="jacks"?"open":"fist";hi(zt,i),hi(Mt,i),is.forEach(s=>{s.visible=e==="gym"}),(Ds[e]||[]).forEach(s=>{s.visible=!0,s.userData.pop=s.parent===Da&&s!==ci?0:1}),e==="bench"&&(ci.userData.fit(Math.abs(Mt.g.position.x)+.05),ci.visible=!1,w.press=0),e0(!0),w.kit=e}else is.forEach(i=>{i.visible=!1}),e0(!1),w.kit=null,dr()}var ha=()=>{w.kit?so(!1):dr(),w.heldBack=w.t+.6};function ji(n=2,e=1){if(X.life!=="ok")return;let t=new v;ft.getWorldPosition(t);for(let i=0;i<n;i++){let s=Math.random()<.5?-1:1,r=Math.random()<.3;Ve.set(r?fe(-.4,.4):s*.64,r?.5:fe(.05,.38),fe(.05,.4)),ft.localToWorld(Ve);let o=Ve.clone().sub(t).setY(0).normalize();Pt("drop",Ve.clone(),{v:o.multiplyScalar(fe(.5,.9)*e).add(new v(0,fe(.6,1.1)*e,fe(0,.3))),g:4.2,size:fe(.055,.075)*w.scale,life:1.6,aspect:.66,align:!0,splash:!0})}}function Pb(){let n=Math.random()<.5?-1:1;Ve.set(n*.66,fe(-.15,.3),fe(-.1,.35)),ft.localToWorld(Ve),Pt("drop",Ve.clone(),{v:new v(n*.08,-.15,.04),g:3.2,size:fe(.045,.06)*w.scale,life:1.5,aspect:.66,align:!0,splash:!0})}var ff=new tr(16777215,0,2.6,2);wt.add(ff);function Ib(){let n=St.get("phone");if(!n)return;n.getWorldPosition(Ve),ff.position.copy(Ve),w.camFlash=1,Te.shutter(),Pt("glow",Ve.clone(),{size:.9,life:.28,add:!0,color:16777215});for(let t=0;t<6;t++)Pt("spark",Ve.clone(),{v:new v(fe(-.6,.6),fe(-.3,.6),fe(0,.5)),size:.06,life:.45,add:!0,drag:3});let e=document.createElement("canvas");e.width=192,e.height=130,La(e.getContext("2d"),192,130,{expr:"wink",col:yo(),glow:.9,t:w.t}),So._photo=at(220,260,(t,i,s)=>{t.fillStyle="#f8fafc",dn(t,0,0,i,s,10),t.fill();let r=t.createLinearGradient(0,14,0,196);r.addColorStop(0,"#38bdf8"),r.addColorStop(1,"#a78bfa"),t.fillStyle=r,t.fillRect(14,14,i-28,182),t.fillStyle="#e2e8f0",dn(t,40,44,i-80,120,40),t.fill(),t.drawImage(e,50,62,i-100,82),t.fillStyle="#0f172a",t.font="700 22px -apple-system, Arial",t.textAlign="center",t.fillText("me + my stash",i/2,232)})}function Lb(){let n=St.get("phone");!n||!So._photo||(n.getWorldPosition(Ve),Pt("_photo",Ve.clone().add(new v(0,.1,.1)),{v:new v(.12,.42,.2),size:.34,aspect:220/260,life:2.2,drag:1.2,wob:.12}))}function Db(){let n=X._held&&St.get(X._held);n&&(n.getWorldPosition(Ve),Pt("glow",Ve.clone().add(new v(fe(-.03,.03),.16,.02)),{v:new v(0,.25,0),size:.03,life:.6,add:!0,color:16777215}),Te.slurp())}var bc=new Wl,Mc=new j,ro=null,Nn=null;ui.addEventListener("pointerdown",n=>{ro={x:n.clientX,y:n.clientY,t:performance.now()},k0(),B0(n);let e=Ub(n);Nn=e&&e.part==="head"&&X.life==="ok"?{x:n.clientX,y:n.clientY,dist:0}:null,Nn&&(Xt.enabled=!1)});ui.addEventListener("pointermove",n=>{B0(n),Nn&&(Nn.dist+=Math.hypot(n.clientX-Nn.x,n.clientY-Nn.y),Nn.x=n.clientX,Nn.y=n.clientY,Nn.dist>60&&(Nn.dist=0,U.name!=="pet"?(xn("pet",!0),Te.purr(),Us("tap",{part:"pat"})):U.t=Math.min(U.t,.4)))});var J0=n=>{ro&&!(Nn!=null&&Nn.dist)&&Math.hypot(n.clientX-ro.x,n.clientY-ro.y)<10&&performance.now()-ro.t<450&&Nb(n),ro=null,Nn=null,Xt.enabled=!0};ui.addEventListener("pointerup",J0);ui.addEventListener("pointercancel",J0);function Ub(n){let e=ui.getBoundingClientRect();Mc.set((n.clientX-e.left)/e.width*2-1,-((n.clientY-e.top)/e.height)*2+1),bc.setFromCamera(Mc,rn);let t=bc.intersectObject(vt,!0).filter(r=>!r.object.userData.noHit&&!r.object.isSprite&&!r.object.isLine&&$n(r.object));if(!t.length)return null;let i=t[0].object,s=null;for(;i&&!s;)s=i.userData.part,i=i.parent;return{part:s||"body",point:t[0].point,object:t[0].object}}function $n(n){for(;n;){if(!n.visible)return!1;n=n.parent}return!0}function Nb(n){let e=ui.getBoundingClientRect();Mc.set((n.clientX-e.left)/e.width*2-1,-((n.clientY-e.top)/e.height)*2+1),bc.setFromCamera(Mc,rn);let t=bc.intersectObject(vt,!0).filter(r=>!r.object.userData.noHit&&!r.object.isSprite&&!r.object.isLine&&$n(r.object));if(!t.length)return;let i=t[0].object,s=null;for(;i&&!s;)s=i.userData.part,i=i.parent;zb(s||"body",t[0].point)}function zb(n,e){let t=X.life;Us("tap",{part:n});let i=w.t;if(w.taps=w.taps.filter(r=>i-r<2.2),w.taps.push(i),t==="dead"){w.plantWiggle=1,Ke(220,.4,{vol:.05,slide:.8});return}if(w.taps.length>=5&&t!=="critical"){w.taps=[],w.spin=1,w.dizzy=1.8,Te.whoosh(),setTimeout(()=>Te.giggle(),500);return}if(t==="critical"){K0(10),Te.zap(),w.bounceV+=.6;return}if(t==="glitch"){w.glitchJit=fe(-.2,.2),Te.zap();return}if(t==="low"){w.squint=.6,Te.snore();return}if(n==="antenna"){w.flash=1,Te.bleep(),Ln("star",6);return}if(n==="slot"||n==="body"&&e.y<.9){let r=new v;of.getWorldPosition(r),zc(r,1,.6),Pt("plus",r.clone().add(new v(0,.15,.2)),{v:new v(0,.7,0),size:.24,aspect:2,life:1.1}),Te.coin(),w.bounceV+=.9;return}if(n==="arm"){if(X.wear.watch&&e.x>0&&xn("wrist",!0))return;w.wave=1.2,Te.giggle();return}if(n==="item"){let r=X._held&&Dn[X._held]?Dn[X._held].kind:null,o={drink:"sip",coin:"flip",balloon:"tug",phone:"selfie",icecream:"lick",piggy:"shake",receipt:"read"}[r];if(r==="phone"&&(o=(w.phoneTaps=(w.phoneTaps||0)+1)%2?"selfie":"scroll"),o&&Ob(e)&&xn(o,!0))return;w.bounceV+=.8,Te.pick(),Ln("star",5);return}if(n==="plant"){w.bounceV+=.8,Te.pick(),Ln("star",5);return}w.squint=1.1,w.bounceV+=1.5,Te.boop();let s=new v;ft.getWorldPosition(s);for(let r=0;r<5;r++)Pt("heart",s.clone().add(new v(fe(-.5,.5),fe(.1,.5),.5)),{v:new v(fe(-.3,.3),fe(.7,1.2),.1),size:fe(.1,.17),life:fe(1,1.5),wob:.4})}function Ob(n){let e=X._held&&St.get(X._held);return e?(e.getWorldPosition(Ve),Ve.distanceTo(n)<.45):!1}function K0(n){let e=new v;Nc[1].getWorldPosition(e);for(let t=0;t<n;t++)Pt("spark",e.clone().add(new v(.06,.05,.05)),{v:new v(fe(.2,1.4),fe(.4,1.6),fe(-.4,.6)),g:4,size:fe(.04,.09),life:fe(.35,.7),add:!0})}var Ve=new v,i0=new tn,Fb=new tn,Ec=performance.now(),s0=!0,Sc=0;function df(n){let e=Math.min(.05,(n-Ec)/1e3);Ec=n,w.t+=e,$0(e),Xb(e),Xt.update(),yc(),!sr.checked&&w.t>1&&(sr.frames++,sr.time+=e,sr.time>2.5&&(sr.checked=!0,sr.time/sr.frames>.024&&(Zn=null,Xn=null,Mn.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5)),pf()))),s0&&(s0=!1,Us("ready",{ms:Math.round(performance.now())})),Sc=w.paused?0:requestAnimationFrame(df)}function $0(n){let e=w.t,t=X.life,i=En(t);if(["squint","dizzy","spin","boot","charge","wave","flash","plantWiggle","surprise","idleFaceT"].forEach(T=>{w[T]>0&&(w[T]=Math.max(0,w[T]-n*(T==="spin"?1.25:T==="flash"?2.5:1)))}),w.crtOn&&(w.crt=Math.min(1,w.crt+n/.9),w.crt>=1&&(w.crtOn=!1,w.crt=0)),w.nextBlink-=n,w.nextBlink<=0&&(w.blinkT=.16,w.nextBlink=fe(2,5.2),Math.random()<.2&&(w.nextBlink=.25)),w.blinkT>0?(w.blinkT-=n,w.blink=Math.sin(It(1-w.blinkT/.16,0,1)*Math.PI)):w.blink=0,w.nextIdle-=n,w.nextIdle<=0){if(w.nextIdle=fe(8,15),t==="ok"&&X.mood==="angry"&&!Cs&&i!=="baby"&&!U.name)xn(Math.random()<.6?"stomp":ac(n0()));else if(t==="ok"&&X.mood==="happy"&&!Cs){let T=Math.random();i!=="baby"&&!U.name&&T<.55?xn(ac(n0())):T<.66?w.squint=.9:T<.8?(w.idleFace=ac(["calm","smirk","tongue","kawaii"].filter(N=>N!==X.face)),w.idleFaceT=1.4):T<.9&&i!=="baby"?w.wave=1.1:(w.surprise=.7,w.bounceV+=.7)}}e-w.lastPointer>3&&(w.nextWander-=n,w.nextWander<=0&&(w.lookTarget.set(fe(-.7,.7),fe(-.4,.5)),w.nextWander=fe(1.6,3.6)));let s=t!=="dead";w.look.x=Ct(w.look.x,s?w.lookTarget.x:0,6,n),w.look.y=Ct(w.look.y,s?w.lookTarget.y:0,6,n);let r=_0[i];w.scaleV+=(r-w.scale)*120*n,w.scaleV*=Math.exp(-9*n),w.scale+=w.scaleV*n,w.bounceV+=-w.bounceY*160*n,w.bounceV*=Math.exp(-7*n),w.bounceY+=w.bounceV*n;let o=X.mood==="cheer"&&t!=="dead"&&!Np()?Math.abs(Math.sin(e*4.5))*.12:0,a=X._hover&&t!=="dead"?.16+Math.sin(e*2.2)*.05:0;w.hoverY=Ct(w.hoverY,a,3,n);let l=pt.round,c=Math.sin(e*(t==="low"?1.2:2.1-.7*l))*(Cs?.004:.012+.018*l),h=U.name&&Ds[U.name]?1:1-It(w.bounceV*.02,-.06,.06);vt.scale.set(w.scale/Math.sqrt(h),w.scale*h,w.scale/Math.sqrt(h)),vt.position.y=Math.max(0,w.bounceY)+o+w.hoverY,vt.rotation.y=(w.spin>0?(1-w.spin)*Math.PI*2:0)+(w.facing||0),_t.scale.y=1+c,oi.position.y=(i==="baby"?.1:.74-.07*l)+c*.6,U.name&&(U.t+=n,(U.t>=U.dur||t!=="ok")&&Ra(t!=="ok"));let u=U.name&&U.effort||0;w.sweat=It((w.sweat||0)+(u?u*.2:t==="ok"?-.045:-.3)*n,0,1),t==="ok"&&i!=="baby"&&w.sweat>.12&&Math.random()<n*w.sweat*2.4&&Pb(),t==="ok"&&i!=="baby"&&w.sweat>.5&&u>.7&&e>(w.nextHeat||0)&&(w.nextHeat=e+fe(.5,1.1),ft.getWorldPosition(Ve),Pt("glow",Ve.clone().add(new v(fe(-.4,.4),.6*w.scale,fe(-.1,.2))),{v:new v(fe(-.05,.05),.45,0),size:.1,grow:1.6,life:1.1,wob:.25,color:14870768}));let f=H0(e),d=t==="dead"?4:12.5,g=.9;Jp.forEach(T=>{let N=(rc[T]||0)+(d*d*(f[T]-vi[T])-2*g*d*(rc[T]||0))*n;rc[T]=N,vi[T]+=N*n}),U.name==="jacks"&&Jp.forEach(T=>{vi[T]=f[T],rc[T]=0});let y=U.strain?Math.sin(e*43)*.03*U.strain:0;zt.g.rotation.set(vi.lx+y,0,vi.lz),zt.elbow.rotation.set(vi.lex-y,0,vi.lez),Mt.g.rotation.set(vi.rx-y,0,vi.rz),Mt.elbow.rotation.set(vi.rex+y,0,vi.rez),[zt,Mt].forEach(T=>{let N=T===zt?X._held&&i!=="baby"&&!U.freeHands?1:0:U.rightUpright||0;T.upright=Ct(T.upright,N,10,n)}),mc();let p=t==="ok"&&!U.name?Math.sin(e*.7)*.018:0;w.lean=Ct(w.lean,f.lean+p,t==="dead"?1.6:5,n),bn.rotation.z=w.lean;let m=t==="dead"?1.6:7;oi.rotation.z=Ct(oi.rotation.z,f.headZ,m,n)+(U.strain?Math.sin(e*37)*.012*U.strain:0),oi.rotation.x=Ct(oi.rotation.x,f.headX+(s?-w.look.y*.12:0),m,n),ft.rotation.y=Ct(ft.rotation.y,U.headY!==null&&U.headY!==void 0?U.headY:s?w.look.x*.28:0,6,n),w.walkX=Ct(w.walkX||0,U.walkX||0,4,n),w.facing=Ct(w.facing||0,U.facing||0,5,n),vt.position.x=w.walkX,vt.position.y+=w.bob=Ct(w.bob||0,U.bob||0,6,n),w.legX=Ct(w.legX||0,U.legX||0,6,n),hr.forEach((T,N)=>{T.position.y=-bi,T.position.z=0,T.rotation.x=Math.sin((U.step||0)+N*Math.PI)*(U.stepAmp||0)+w.legX+(U.legKick||0)*(N?-1:1)}),bn.rotation.y=U.sway||0,w.tilt=Ct(w.tilt||0,U.tilt||0,4.5,n),w.legTilt=Ct(w.legTilt||0,U.legTilt||0,4.5,n),bn.rotation.x=w.tilt,rf.rotation.x=w.legTilt;let x=U.floorY!==void 0&&U.floorY!==null?Mb(w.tilt,U.floorY,U.headFree)*(U.liftK??1):0;if(w.lift=Ct(w.lift||0,x,7,n),bn.position.set(0,bi-bi*Math.cos(w.tilt)+w.lift,-bi*Math.sin(w.tilt)),U.floorY!==void 0&&U.floorY!==null){let T=Math.min(fo(Mi),st.visible?fo(st,(vo-on)/st.scale.y):9),N=fo(Uc),H=U.liftK??1,q=U.headFree?Math.max(U.floorY*H+.004-T,.012-N):U.floorY*H+.004-Math.min(T,N);q>0&&(bn.position.y+=q,w.lift+=q)}wb(n,e),Aa.visible&&Aa.position.set(0,.5*_t.scale.y,-(Ut[2]*_t.scale.z*(st.visible?st.scale.z:1)+.006));for(let T of[Fc,kc,xi]){if(!T.visible||(T.userData.pop??1)>=1)continue;T.userData.pop=Math.min(1,T.userData.pop+n*2.6);let N=T.userData.pop,H=1+2.2*Math.pow(N-1,3)+1.2*Math.pow(N-1,2),q=T.userData.base||Ve.set(1,1,1);T.scale.set(q.x,q.y*Math.max(.001,H),q.z)}Rb(),st.visible&&(_t.updateWorldMatrix(!0,!1),va.normal.set(0,1,0),va.constant=-vo,va.applyMatrix4(_t.matrixWorld));let _=X._held&&St.get(X._held);if(_&&w.heldBack&&(w.t<w.heldBack?_.visible=!1:(_.visible=!w.kit,w.heldBack=0)),_){let T=U.item||{};_.position.set(T.x||0,(_.userData.baseY||0)+(T.y||0),T.z||0),_.rotation.set(T.rx||0,T.ry||0,T.rz||0)}{let T=oi.rotation.z+bn.rotation.z,N=oi.rotation.x,H=vt.position.y,q=w.antPrev?{z:T-w.antPrev.z,x:N-w.antPrev.x,y:H-w.antPrev.y}:{z:0,x:0,y:0};w.antPrev={z:T,x:N,y:H},w.antV=w.antV||{z:0,x:0},w.ant=w.ant||{z:0,x:0};let Q=t==="dead"?-.9:Math.sin(e*3)*.03,$=0;w.antV.z+=-q.z*40+(Q-w.ant.z)*120*n,w.antV.x+=-q.x*40-q.y*12+($-w.ant.x)*120*n,w.antV.z*=Math.exp(-6*n),w.antV.x*=Math.exp(-6*n),w.ant.z=It(w.ant.z+w.antV.z*n,-1,1),w.ant.x=It(w.ant.x+w.antV.x*n,-.6,.6),xo.rotation.z=w.ant.z,xo.rotation.x=w.ant.x}af.position.x=lf.position.x=t==="glitch"&&Math.random()<.15?fe(-.01,.01):0;let M=t==="dead",D=M?kb.set(oa.shell):li.shell;De.shell.color.lerp(D,1-Math.exp(-4*n)),De.shade.color.lerp(M?Bb.set(oa.shade):li.shade,1-Math.exp(-4*n)),De.sleeve.color.lerp(M&&!st.visible?Hb.set(oa.shell):li.sleeve,1-Math.exp(-6*n)),De.fore.color.lerp(M&&!(st.visible&&li.longSleeve)?Gb.set(oa.shell):li.fore,1-Math.exp(-6*n)),De.leg.color.lerp(M?Vb.set(oa.shade):li.leg,1-Math.exp(-6*n));let P=ku();no.set(P),w.camFlash>0&&(w.camFlash=Math.max(0,w.camFlash-n*4.5)),ff.intensity=(w.camFlash||0)*9,Mn.toneMappingExposure=.86+(w.camFlash||0)*.55;let A=i==="grown"?2.6:1.6;t==="low"&&(A=.8),M&&(A=0),w.flash>0&&(A+=w.flash*6),t==="critical"&&(Math.random()<.08?w.flicker=fe(.15,1):w.flicker=Ct(w.flicker,1,4,n),A*=w.flicker),De.led.emissive.copy(no),De.led.emissiveIntensity=A,Xu.emissive.copy(no),Xu.emissiveIntensity=M?0:A*.55,Ps.material.color.copy(no),Ps.material.opacity=(t==="low"?.4:.9)+w.flash*.6,Ps.scale.setScalar(.5+Math.sin(e*3)*.04+w.flash*.5),ur.material.color.copy(no),ur.material.opacity=M?0:.7,ur.visible=!M,Ea.color.copy(no),Ea.intensity=M?0:(t==="low"?.35:.9)*(t==="critical"?w.flicker:1),Lc.emissiveIntensity=M?.6:t==="low"?.85:1.3;let F=V0(e);F.chub=Math.round(pt.round*10)/10,F.sweat=t==="ok"&&i!=="baby"?Math.round(w.sweat*10)/10:0;let E=[F.chub,F.expr,F.col,(F.glow||0).toFixed(2),Math.round((F.lx||0)*30),Math.round((F.ly||0)*30),Math.round((F.blink||0)*12),F.crt?F.crt.toFixed(3):0,F.progress?F.progress.toFixed(2):0,F.expr==="glitch"||F.expr==="dizzy"||F.expr==="buzzed"||F.expr==="pant"||F.expr==="strain"||F.expr==="matrix"||F.sweat>.05?F.t.toFixed(2):0,F.sweat,F.mask||"",F.fangs?1:0].join("|");E!==Kp&&(Kp=E,La(tb,sf,M0,F),Ma.needsUpdate=!0);let b=M&&e-w.deadAt>1.4?1:0;w.plant=Ct(w.plant,b,b?1.3:4,n),Fi.visible=w.plant>.01,Sa.visible=Fi.visible;let L=w.plant<1?1-Math.pow(1-w.plant,3):1;if(Fi.scale.setScalar(Math.max(.001,L*(i==="baby"?.75:1))),Fi.rotation.z=Math.sin(e*1.4)*.05+Math.sin(e*18)*.12*w.plantWiggle,Sa.scale.setScalar(Math.max(.001,L)),t==="low"&&e>w.nextZ&&(w.nextZ=e+1.3,ft.getWorldPosition(Ve),Pt("z",Ve.clone().add(new v(.55,.45,.1)),{v:new v(.12,.35,0),size:.18,life:2.2,grow:.4,wob:.3})),t==="critical"&&e>w.nextSpark&&(w.nextSpark=e+fe(.4,1.4),K0(6),Math.random()<.4&&Te.zap()),X.mood==="cheer"&&!Np()&&t!=="dead"&&e>w.nextCheer&&(w.nextCheer=e+.9,ft.getWorldPosition(Ve),zc(Ve.clone().add(new v(0,.6,0)),1,1.4)),X._held==="coffee"&&e>(w.nextSteam||0)){w.nextSteam=e+.5;let T=St.get("coffee");T&&$n(T)&&(T.getWorldPosition(Ve),Pt("glow",Ve.clone().add(new v(fe(-.02,.02),.17,0)),{v:new v(fe(-.03,.03),.18,0),size:.07,life:1.8,grow:1.2,wob:.2,color:13358561}))}w.sparkle-=n,w.sparkle<=0&&(w.sparkle=.35,St.forEach(T=>{if(T.visible&&T.userData.sparkle&&$n(T)){let N=new Li().setFromObject(T);N.isEmpty()||Pt("star",new v(fe(N.min.x,N.max.x),fe(N.min.y,N.max.y),N.max.z+.02),{size:fe(.05,.1),life:.5,add:!0})}}));let I=ef().id==="black"&&!M;if(Wu.intensity=Ct(Wu.intensity,M?.6:.85,3,n),_a.color.lerp(M?r0.set("#94a3b8"):r0.set("#7dd3fc"),1-Math.exp(-3*n)),_a.intensity=Ct(_a.intensity,I?2.6:1.7,3,n),ns.intensity=Ct(ns.intensity,M?1.7:2.3,3,n),b0.color.lerp(M?o0.set("#64748b"):o0.set(ku()==="#000000"?"#34d399":ku()),1-Math.exp(-3*n)),tf.classList.toggle("dead",M),wt.background=M?Gu.dead:Gu.live,Ic.scale.setScalar(w.scale*(1-Math.min(.5,vt.position.y))),D0.forEach(T=>T.fn(e,n)),vt.updateMatrixWorld(!0),Q0){let T=performance.now();w.kit==="bench"&&U.benchPress||aM();let N=performance.now();nM(),pc.arms+=N-T,pc.settle+=performance.now()-N,pc.frames++}let V=X.wear;V.glasses==="foundershades"&&!M&&I0.step(n),uo.visible=V.hat==="foundercap"&&!M&&!w.kit,uo.visible&&(uo.userData.step(n),uo.material.opacity=(t==="ok"?.7:.3)*(.92+Math.sin(e*2.3)*.08)),fb(n),pb(n)}var kb=new ge,Bb=new ge,Hb=new ge,Vb=new ge,r0=new ge,o0=new ge,Gb=new ge,no=new ge,Ca=5;function pf(){let n=tf.getBoundingClientRect(),e=Math.max(1,n.width),t=Math.max(1,n.height);Mn.setSize(e,t,!1),rn.aspect=e/t;let i=Math.tan(Yl.degToRad(rn.fov/2)),s=1.9/i,r=1.25/(i*rn.aspect),o=Math.max(s,r),a=rn.position.clone().sub(Xt.target),l=a.length();a.setLength(l*(o/Ca)),rn.position.copy(Xt.target).add(a),Ca=o,Xt.minDistance=o*.5,Xt.maxDistance=o*1.7,rn.updateProjectionMatrix(),Zn&&(Zn.setPixelRatio(Mn.getPixelRatio()),Zn.setSize(e,t)),Xn&&(Xn.setPixelRatio(Mn.getPixelRatio()),Xn.setSize(e,t)),w.paused&&yc()}new ResizeObserver(pf).observe(tf);var Wb={hat:"head",glasses:"head",top:"body",neck:"body",bag:"body",hand:"body",watch:"body",back:"back"},Tt={on:!1,t:0,fromT:new v,toT:new v,from:new _i,to:new _i};function Mo(n){if(j0=n||"all",Eo=0,Cs)return;En(X.life)==="baby"&&n!=="all"&&(n="head");let t=new v,i=new _i().setFromVector3(rn.position.clone().sub(Xt.target)),s=1,r=Math.abs(i.theta)>1.1?.3*Math.sign(i.theta||1):i.theta,o=1.42;n==="head"?(ft.getWorldPosition(t),t.y+=.04,s=.64):n==="body"?(Mi.getWorldPosition(t),t.y+=.08,s=.56,o=1.4):n==="back"?(Mi.getWorldPosition(t),t.y+=.26,s=.86,r=2.45,o=1.32):(t.set(0,.9,0),r=.18,o=1.45),Tt.fromT.copy(Xt.target),Tt.toT.copy(t),Tt.from.copy(i),Tt.to.set(Ca*s,o,r);let a=Tt.to.theta-Tt.from.theta;for(;a>Math.PI;)a-=Math.PI*2;for(;a<-Math.PI;)a+=Math.PI*2;Tt.to.theta=Tt.from.theta+a,Tt.t=0,Tt.on=!0}function Xb(n){if(Eo&&w.t>Eo&&Mo(j0),!Tt.on)return;Tt.t=Math.min(1,Tt.t+n/.9);let e=Tt.t<.5?2*Tt.t*Tt.t:1-Math.pow(-2*Tt.t+2,2)/2;Xt.target.lerpVectors(Tt.fromT,Tt.toT,e);let t=new _i(Wt(Tt.from.radius,Tt.to.radius,e),Wt(Tt.from.phi,Tt.to.phi,e),Wt(Tt.from.theta,Tt.to.theta,e));rn.position.copy(Xt.target).add(new v().setFromSpherical(t)),Tt.t>=1&&(Tt.on=!1)}var j0="all",Eo=0;ui.addEventListener("pointerdown",()=>{Tt.on=!1,Eo=0});ui.addEventListener("pointerup",()=>{Eo=w.t+5});function po(n,e,t){let i=Math.abs(n.x)-(e[0]-t),s=Math.abs(n.y)-(e[1]-t),r=Math.abs(n.z)-(e[2]-t),o=Math.max(i,0),a=Math.max(s,0),l=Math.max(r,0);return Math.sqrt(o*o+a*a+l*l)+Math.min(Math.max(i,Math.max(s,r)),0)-t}function ya(n,e,t,i){let s=Math.abs(n.x)-(e[0]-t),r=Math.abs(n.y)-(e[1]-t),o=Math.abs(n.z)-(e[2]-t),a=Math.max(s,0),l=Math.max(r,0),c=Math.max(o,0),h=Math.sqrt(a*a+l*l+c*c);return h>1e-9?i.set(Math.sign(n.x)*a/h,Math.sign(n.y)*l/h,Math.sign(n.z)*c/h):s>=r&&s>=o?i.set(n.x<0?-1:1,0,0):r>=o?i.set(0,n.y<0?-1:1,0):i.set(0,0,n.z<0?-1:1),h+Math.min(Math.max(s,r,o),0)-t}function Hu(n,e,t,i){i.set(n.x,n.y-It(n.y,-t/2,t/2),n.z);let s=i.length();return s>1e-9?i.divideScalar(s):i.set(1,0,0),s-e}function fc(n,e,t){let i=n.length();return i>1e-9?t.copy(n).divideScalar(i):t.set(0,1,0),i-e}var qb=(n,e,t)=>Math.hypot(n.x,n.y-It(n.y,-t/2,t/2),n.z)-e,Wn=(n,e,t,i,s)=>({name:n,m:e,d:t,br:i,side:s,inv:new yt,k:1,c:new v,r:0}),Yn={head:Object.assign(Wn("head",Uc,(n,e)=>ya(n,Ei,Kn,e),.98),{under:n=>a0(n,Ei,Kn)}),babyHead:Object.assign(Wn("head",w0,(n,e)=>ya(n,ba,_o,e),.93),{under:n=>a0(n,ba,_o)}),body:Wn("body",Mi,(n,e)=>ya(n,Ut,Nt,e),.63),top:Wn("top",st,(n,e)=>n.y<(vo-on)/st.scale.y?(e.set(0,-1,0),9):ya(n,Ut,Nt,e),.63),ears:Nc.map(n=>Wn("ear",n,(e,t)=>fc(e,.135,t),.135)),legs:hr.flatMap(n=>[Wn("leg",n.children[0],(e,t)=>Hu(e,.1,.14,t),.17),Wn("leg",n.children[1],(e,t)=>fc(e,.12,t),.12)]),arms:[zt,Mt].map((n,e)=>{let t=e?"R":"L";return[Wn("upper",n.upper,(i,s)=>(Tc.copy(i).y+=.03,Hu(Tc,.074,.06,s)),.11,t),Wn("fore",n.fore,(i,s)=>Hu(i,.068,.1,s),.12,t),Wn("hand",n.palm,(i,s)=>fc(i,1,s),1,t)]})};function a0(n,e,t){let i=Math.max(Math.abs(n.x)-(e[0]-t),0),s=Math.max(Math.abs(n.z)-(e[2]-t),0),r=t*t-i*i-s*s;return r>0?-(e[1]-t)-Math.sqrt(r):null}Yn.top.lip=(n,e)=>ya(n,Ut,Nt,e);var Oi=(n,e)=>Math.hypot(n[e],n[e+1],n[e+2]);function ki(n){n.inv.copy(n.m.matrixWorld).invert();let e=n.m.matrixWorld.elements;return n.k=Math.min(Oi(e,0),Oi(e,4),Oi(e,8)),n.c.setFromMatrixPosition(n.m.matrixWorld),n.r=n.br*Math.max(Oi(e,0),Oi(e,4),Oi(e,8)),n}function Bc(n,e,t=.02){return n.geometry.boundingSphere||n.geometry.computeBoundingSphere(),Ts.copy(n.geometry.boundingSphere).applyMatrix4(n.matrixWorld),e.filter(i=>i.c.distanceTo(Ts.center)<i.r+Ts.radius+t)}function mf(){if(En()==="baby")return[ki(Yn.babyHead)];let n=[Yn.head,Yn.body];return st.visible&&n.push(Yn.top),Yn.ears.forEach(e=>{e.m.visible&&n.push(e)}),n.concat(Yn.legs).map(ki)}var Tc=new v,Ot=new v,Jn=new v,Yb=new v,Ht=new v,As=new v,Zb=new v,Qi=new v,Gn=new v,dc=new v,xa=new v,wc=new yt,l0=new yt,Jb=new tn,c0=new tn,Ts=new gs,Rs=.006,cr=.008,Q0=!0,pc={arms:0,settle:0,frames:0};function gf(n,e,t){let i=!1;for(let s=0;s<8;s++){let r=!1;for(let o of e){if(o.c.distanceToSquared(n)>(o.r+t)*(o.r+t))continue;Ot.copy(n).applyMatrix4(o.inv);let a=o.d(Ot,Jn)*o.k;if(a>=t)continue;if(o.under&&a<0&&Kb(n,e))return i;let l=o.under&&s<4&&Ot.y<0?o.under(Ot):null;l!==null?Ot.y=l-t/o.k-1e-4:Ot.addScaledVector(Jn,(t-a)/o.k+1e-4),n.copy(Ot).applyMatrix4(o.m.matrixWorld),r=!0}if(!r)break;i=!0}return i}function Kb(n,e){for(let t of e)if((t.name==="body"||t.name==="top")&&(Tc.copy(n).applyMatrix4(t.inv),t.d(Tc,Yb)<0))return!0;return!1}function In(n){let e=n.geometry;return e.computeBoundingSphere(),e.boundingSphere.radius+=.25,n.userData.soft={rest:Float32Array.from(e.attributes.position.array),restN:Float32Array.from(e.attributes.normal.array)},n}var ua=n=>(n.userData.firm=!0,n),Vu=Array.from({length:24},()=>new yt),$b=[],h0=[],jb=n=>{let e=new Li;for(let t=0;t<n.length;t+=3)e.expandByPoint(Ot.set(n[t],n[t+1],n[t+2]));return[0,1,2,3,4,5,6,7].map(t=>[t&1?e.max.x:e.min.x,t&2?e.max.y:e.min.y,t&4?e.max.z:e.min.z])};function Qb(n,e){let t=n.userData.soft,i=n.geometry.attributes.position;t.live&&t.rest.set(i.array),e=Bc(n,e,Rs);let s=t.live?"live":(st.visible?X.wear.top+st.scale.x:"bare")+":"+Math.round(pt.round*10)+":"+Math.round(pt.buff*10);t.key!==s&&(t.key=s,t.dressed=Float32Array.from(t.rest),t.live||eM(n,t,e),t.fresh=!0);let r=t.live?t.rest:t.dressed,o=!t.live&&(t.moved||t.fresh);e.forEach((h,u)=>Vu[u].multiplyMatrices(h.inv,n.matrixWorld));let a=t.cache||(t.cache=new Map),l=$b;(t.fresh||t.live)&&(a.clear(),t.corners=jb(r)),e.forEach((h,u)=>{let f=Vu[u],d=f.elements,g=a.get(h),y=0;if(g){let p=g.ref.elements;for(let[m,x,_]of t.corners)y=Math.max(y,Math.hypot((d[0]-p[0])*m+(d[4]-p[4])*x+(d[8]-p[8])*_+d[12]-p[12],(d[1]-p[1])*m+(d[5]-p[5])*x+(d[9]-p[9])*_+d[13]-p[13],(d[2]-p[2])*m+(d[6]-p[6])*x+(d[10]-p[10])*_+d[14]-p[14]))}if(!g||y>.03){g||(g={ref:new yt,d0:new Float32Array(i.count)},a.set(h,g)),g.ref.copy(f),y=0;let p=h.lip||h.d;for(let m=0;m<i.count;m++){let x=r[m*3],_=r[m*3+1],M=r[m*3+2];g.d0[m]=p(Ot.set(d[0]*x+d[4]*_+d[8]*M+d[12],d[1]*x+d[5]*_+d[9]*M+d[13],d[2]*x+d[6]*_+d[10]*M+d[14]),Jn)}}l[u]=y,h0[u]=g.d0}),wc.copy(n.matrixWorld).invert();let c=0;for(let h=0;h<i.count;h++){let u=r[h*3],f=r[h*3+1],d=r[h*3+2],g=!1;for(let y=0;y<e.length&&!g;y++){if(h0[y][h]-l[y]>=Rs/e[y].k)continue;let p=Vu[y].elements;Ot.set(p[0]*u+p[4]*f+p[8]*d+p[12],p[1]*u+p[5]*f+p[9]*d+p[13],p[2]*u+p[6]*f+p[10]*d+p[14]),g=e[y].d(Ot,Jn)*e[y].k<Rs}g&&gf(Ht.set(u,f,d).applyMatrix4(n.matrixWorld),e,Rs)?(c++,Ht.applyMatrix4(wc),i.setXYZ(h,Ht.x,Ht.y,Ht.z)):o&&i.setXYZ(h,u,f,d)}(c||o)&&(i.needsUpdate=!0),(t.fresh||Math.abs(c-(t.shaded||0))>i.count*.02||o&&!c||t.live&&c)&&(c||t.dressedBent?n.geometry.computeVertexNormals():t.live||(n.geometry.attributes.normal.array.set(t.restN),n.geometry.attributes.normal.needsUpdate=!0),t.shaded=c),t.moved=c>0,t.fresh=!1}function eM(n,e,t){let i=e.dressed,s=t.filter(r=>r.name==="body"||r.name==="top");wc.copy(n.matrixWorld).invert(),e.dressedBent=!1;for(let r=0;r<i.length;r+=3)Ht.set(i[r],i[r+1],i[r+2]).applyMatrix4(n.matrixWorld),gf(Ht,s,Rs*1.5)&&(Ht.applyMatrix4(wc),i[r]=Ht.x,i[r+1]=Ht.y,i[r+2]=Ht.z,e.dressedBent=!0)}function yf(n,e,t,i=1,s=0){return n.traverseVisible(r=>{if(!r.isMesh||!r.userData.part)return;let o=Bc(r,e,t);if(!o.length)return;let a=r.geometry.attributes.position,l=a.count>900?i*2:i;for(let c=0;c<a.count;c+=l){Ht.fromBufferAttribute(a,c).applyMatrix4(r.matrixWorld);for(let h of o){Ot.copy(Ht).applyMatrix4(h.inv);let u=h.d(Ot,Jn)*h.k-t;u<s&&(s=u,dc.copy(Ht),xa.copy(Ot).addScaledVector(Jn,-u/h.k+1e-4).applyMatrix4(h.m.matrixWorld).sub(Ht))}}}),s}function em(n,e,t=Rs){let i=!0;return n.traverseVisible(s=>{if(!(!i||!s.isMesh)){s.geometry.boundingSphere||s.geometry.computeBoundingSphere(),Ts.copy(s.geometry.boundingSphere).applyMatrix4(s.matrixWorld);for(let r of e)if(!(r.c.distanceTo(Ts.center)>r.r+Ts.radius+t)&&(Ot.copy(Ts.center).applyMatrix4(r.inv),r.d(Ot,Jn)*r.k-Ts.radius<t)){i=!1;return}}}),i}function tM(n,e){let t=(st.visible?X.wear.top+st.scale.x:"bare")+":"+Math.round(pt.round*10);if(n.userData.firmKey!==t){let i=n.matrix.clone();u0(n,e.filter(s=>s.name==="body"||s.name==="top"),Rs*1.5),n.userData.dress=n.matrix.clone().multiply(i.clone().invert()),n.matrix.copy(i),n.userData.firmKey=t}n.matrix.premultiply(n.userData.dress),n.matrixWorldNeedsUpdate=!0,n.updateMatrixWorld(!0),!em(n,e)&&u0(n,e)}function u0(n,e,t=Rs){if(n.isMesh&&n.geometry.type==="SphereGeometry"){let i=n.geometry.parameters.radius*Math.max(Oi(n.matrixWorld.elements,0),Oi(n.matrixWorld.elements,4),Oi(n.matrixWorld.elements,8));Ht.setFromMatrixPosition(n.matrixWorld),As.copy(Ht),gf(Ht,e,t+i)&&(Qi.copy(As),Gn.copy(Ht),n.parent.worldToLocal(Qi),n.parent.worldToLocal(Gn),Gn.sub(Qi),n.matrix.premultiply(l0.makeTranslation(Gn.x,Gn.y,Gn.z)),n.matrixWorldNeedsUpdate=!0,n.updateMatrixWorld(!0));return}for(let i=0;i<4;i++){if(n.updateMatrixWorld(!0),yf(n,e,t)===0)return;Qi.setFromMatrixPosition(n.matrixWorld),Gn.copy(Qi).add(xa),n.parent.worldToLocal(Qi),n.parent.worldToLocal(Gn),Gn.sub(Qi),n.matrix.premultiply(l0.makeTranslation(Gn.x,Gn.y,Gn.z)),n.matrixWorldNeedsUpdate=!0}n.updateMatrixWorld(!0)}function nM(){let n=null;St.forEach(e=>{!e.userData.fits||!$n(e)||(n||(n=mf(),En()!=="baby"&&Yn.arms.forEach(t=>t.forEach(i=>n.push(ki(i))))),e.traverseVisible(t=>{t.userData.soft&&Qb(t,n)}),e.traverseVisible(t=>{t.userData.firm&&tM(t,n)}))})}var iM=[["upper",-.06,.074],["fore",-.05,.068],["fore",0,.068],["fore",.05,.068],["palm",0,.09]],Ku=[];function sM(){Ku.length=0;let n=(e,t)=>e.traverse(i=>{i.isMesh&&i.userData.part==="item"&&!i.userData.soft&&$n(i)&&!(t===null&&rM(i))&&Ku.push({m:i,owner:t})});St.forEach((e,t)=>{if(!e.parent||!e.visible)return;let i=t.split("@")[0];n(e,i===X._held?"L":X.wear.watch===i?"R":null)}),[Fc,Aa,kc,xi].forEach(e=>{e.visible&&n(e,null)}),n(is[0],"L"),n(is[1],"R"),n(zi,"R"),Ls.visible&&n(Ls,null)}var rM=n=>{for(let e=n;e;e=e.parent)if(e.userData.firm)return!0;return!1},mo=[];function f0(n,e,t){mo.length=0;let i=(r,o)=>mo.push([r.clone(),o.clone()]),s=Yn.arms[e==="L"?0:1].map(ki);for(let[r,o,a]of iM){let l=n[r];As.set(0,o,0).applyMatrix4(l.matrixWorld);let c=a*Oi((r==="palm"?n.hand:l).matrixWorld.elements,0);for(let h of t){Ot.copy(As).applyMatrix4(h.inv);let u=h.d(Ot,Jn)*h.k-c-cr;u<0&&i(As,Ht.copy(Ot).add(Jn).applyMatrix4(h.m.matrixWorld).sub(As).setLength(-u))}}for(let{m:r,owner:o}of Ku){if(o===e){if(em(r,t,cr))continue;yf(r,t,cr,r.geometry.attributes.position.count>400?2:1)<0&&i(dc,xa);continue}if(o)continue;let a=Bc(r,s,cr);if(!a.length)continue;let l=r.geometry.attributes.position,c=l.count>900?3:l.count>300?2:1,h=0;for(let u=0;u<l.count;u+=c){Ht.fromBufferAttribute(l,u).applyMatrix4(r.matrixWorld);for(let f of a){Ot.copy(Ht).applyMatrix4(f.inv);let d=f.d(Ot,Jn)*f.k-cr;d<h&&(h=d,dc.copy(Ht),xa.copy(Ot).add(Jn).applyMatrix4(f.m.matrixWorld).sub(Ht).setLength(d))}}h<0&&i(dc,xa)}return mo.length}var d0=new v,rr=new v;function oM(n){n.g.getWorldPosition(Qi),rr.set(0,0,0);let e=0;for(let[i,s]of mo){let r=Gn.copy(i).sub(Qi),o=r.lengthSq();if(o<1e-6)continue;let a=Zb.copy(s).addScaledVector(r,-r.dot(s)/o),l=a.length();if(l<1e-6)continue;let c=Math.atan2(l,Math.sqrt(o));d0.crossVectors(r,a).setLength(c),rr.add(d0),e=Math.max(e,c)}let t=rr.length();t<1e-6||(t>e*1.2?rr.setLength(e*1.2):rr.multiplyScalar(1.2),n.g.parent.getWorldQuaternion(c0),As.copy(rr).normalize().applyQuaternion(c0.invert()),n.g.quaternion.premultiply(Jb.setFromAxisAngle(As,rr.length())),n.g.updateMatrixWorld(!0))}function mc(){[zt,Mt].forEach(n=>{i0.copy(n.g.quaternion).multiply(n.elbow.quaternion).invert(),n.handUp.quaternion.copy(Fb).slerp(i0,n.upright)})}function aM(){if(En()==="baby")return;let n=mf();sM();let e=X.wear.watch&&St.get(X.wear.watch);if(e&&$n(e)){let t=[ki(Yn.arms[1][0])];for(let i=0;i<10&&(Mt.g.updateMatrixWorld(!0),ki(t[0]),yf(e,t,cr)<0);i++)Mt.elbow.rotation.x*=.88,Mt.elbow.rotation.z*=.88}[[zt,"L"],[Mt,"R"]].forEach(([t,i])=>{for(let r=0;r<8&&(t.g.updateMatrixWorld(!0),mc(),t.g.updateMatrixWorld(!0),!!f0(t,i,n));r++)oM(t);let s=()=>(t.g.updateMatrixWorld(!0),mc(),t.g.updateMatrixWorld(!0),f0(t,i,n),mo.reduce((r,[,o])=>r+Math.max(0,o.length()-(cr-.004)),0));for(let r=0,o=mo.length?s():0;r<4&&o>0;r++){let a=t.elbow.rotation.x,l=t.elbow.rotation.z,c=o,h=a,u=l;for(let f of[.88,1.12]){t.elbow.rotation.set(a*f,0,l*f);let d=s();d<c&&(c=d,h=a*f,u=l*f)}if(t.elbow.rotation.set(h,0,u),c>=o)break;o=c}}),mc()}var lM=.04;function tm(n=["hand"],e={}){vt.updateMatrixWorld(!0);let t=n==="all",i=e.tol??.004,s=En()==="baby",r=mf().slice();if((e.arms||t)&&!s&&Yn.arms.forEach(u=>u.forEach(f=>r.push(ki(f)))),e.hand){let u=zt;r.push(ki(Wn("palm",u.palm,(f,d)=>fc(f,1,d)))),u.fingers.children.forEach((f,d)=>{let{radius:g,tube:y,arc:p}=f.geometry.parameters;r.push(ki(Wn("finger"+d,f,m=>{let x=Math.atan2(m.y,m.x);return x<0&&(x+=Math.PI*2),x<=p?Math.hypot(Math.hypot(m.x,m.y)-g,m.z)-y:Math.min(Math.hypot(m.x-g,m.y,m.z),Math.hypot(m.x-g*Math.cos(p),m.y-g*Math.sin(p),m.z))-y})))}),r.push(ki(Wn("thumb",u.thumb.children[0],f=>qb(f,.024,.036))))}let o=s?[]:[Yn.body,...st.visible?[Yn.top]:[]],a=[];t?(St.forEach((u,f)=>{u.parent&&$n(u)&&a.push([f.split("@")[0],u])}),[...Object.values(Ds).flat(),...is,Ls,zi].forEach(u=>{$n(u)&&a.push([u.name,u])}),s||[zt,Mt].forEach((u,f)=>a.push([(st.visible?"sleeve":"arm")+(f?"R":"L"),u.fore,f?"R":"L"],[f?"handR":"handL",u.palm,f?"R":"L"]))):n.forEach(u=>{let f=X.wear[u],d=f&&hf(u,f);d&&St.has(d)&&a.push([f,St.get(d)])}),(e.objects||[]).forEach((u,f)=>a.push([u.name||"object"+f,u]));let l=[],c=new v,h={};for(let[u,f,d]of a){if(!$n(f))continue;let g=null;f.traverseVisible(y=>{if(!y.isMesh||!y.geometry||!y.geometry.attributes.position||!d&&!y.userData.part)return;let p=y.geometry.attributes.position;for(let m of Bc(y,r,.01))if(!(d&&(m.side||m.name==="palm"||m.name.startsWith("finger")||m.name==="thumb"))&&!(u===X._held&&m.side==="L"&&m.name==="hand")&&!((u==="barbell"||u.startsWith("dumbbell"))&&m.name==="hand")&&!(u==="burger"&&m.side==="R"&&m.name==="hand"))for(let x=0;x<p.count;x++){c.fromBufferAttribute(p,x).applyMatrix4(y.matrixWorld),Ot.copy(c).applyMatrix4(m.inv);let _=m.d(Ot,Jn)*m.k;e.gaps&&_<(h[m.name]??9)&&(h[m.name]=_),!(_>=-i||g&&_>=g.depth)&&(u==="barbell"&&m.name==="fore"&&_>-.012||m.name==="head"&&o.some(M=>(Ot.copy(c).applyMatrix4(M.inv),M.d(Ot,Jn)*M.k<(y.userData.underHead?lM:0)))||(g={item:u,part:m.name+(m.side||""),depth:+_.toFixed(3)}))}}),g&&l.push(g)}return e.gaps?{out:l,gaps:Object.fromEntries(Object.entries(h).map(([u,f])=>[u,+f.toFixed(3)]))}:l}function cM(n={}){let e={slim:{round:0,buff:0},round:{round:1,buff:0},strong:{round:0,buff:1},roundstrong:{round:1,buff:1}},t=[["happy",{}],["wave",{}],["cheer",{mood:"cheer"}],["angry",{mood:"angry"}],["worried",{mood:"worried"}],["low",{life:"low"}],["critical",{life:"critical"}],["glitch",{life:"glitch"}],["dead",{life:"dead"}]],i=y=>Rc[y].map(p=>p.id),s=[null,...i("top")],r=[null,...i("hand")],o=(y,p)=>y[(p%y.length+y.length)%y.length],a=(y,p)=>({top:s[y%s.length],neck:p<7?i("neck")[p]:null,back:o(i("back"),p+y),bag:o(i("bag"),p+2*y),hat:o(i("hat"),p+y),glasses:o(i("glasses"),p+y),watch:o(i("watch"),p),hand:r[(p+y)%r.length]}),l={stage:X.stage,life:X.life,mood:X.mood,look:{colour:X.colour,led:X.led,face:X.face,wear:{...X.wear}},body:{...X.body}},c=new Map,h=0,u=y=>{h++;for(let p of tm("all",{tol:n.tol})){let m=p.item+"|"+p.part,x=c.get(m);!x||p.depth<x.depth?c.set(m,{...p,n:(x?x.n:0)+1,at:y}):x.n++}},f=(y,p,m,x={})=>{Ra(!0),_c({stage:p,life:"ok",mood:"happy",...x},!0),Pa({wear:y},{quiet:!0}),wa(e[m],!0),w.nextIdle=1e9,w.wave=0},d=n.stages||["kid","teen","grown"],g=n.bodies||Object.keys(e);if(n.poses!==!1)for(let y=0;y<s.length;y++)for(let p=0;p<8;p++)for(let m of d)for(let x of g)for(let[_,M]of t){let D=a(y,p);f(D,m,x,M),_==="wave"&&(w.wave=1.4),oo(1.2),u({wear:D,stage:m,body:x,pose:_})}if(n.actions!==!1){let y={drink:"matcha",coin:"coin",balloon:"balloon",phone:"phone",icecream:"icecream",piggy:"piggy",receipt:"receipt"};for(let p of n.actionNames||Object.keys(bo))for(let m=0;m<(n.outfits??12);m++)for(let x of d)for(let _ of n.actionBodies||["slim","round","roundstrong"]){let M=a(m,m%8),D=xc[p];if(D&&(M.hand=D==="drink"?["matcha","boba","coffee"][m%3]:y[D]),f(M,x,_),oo(.6),!!xn(p,!0)){for(let P=0;U.name===p&&P<bo[p].dur+.01;P+=n.step||.2)oo(n.step||.2),u({wear:M,stage:x,body:_,action:p,t:+P.toFixed(1)});Ra(!0),oo(.2)}}}if(n.baby!==!1)for(let y of[null,...i("hat")])for(let p of[null,...i("glasses")])for(let[m,x]of t)f({hat:y,glasses:p},"baby","slim",x),oo(1.2),u({wear:{hat:y,glasses:p},stage:"baby",pose:m});return f(l.look.wear,l.stage,"slim",{life:l.life,mood:l.mood}),Pa(l.look,{quiet:!0}),wa(l.body,!0),{checks:h,clips:[...c.values()].sort((y,p)=>y.depth-p.depth)}}function oo(n,e=1/30){for(let t=0;t<n;t+=e)w.t+=e,$0(e)}function Pa(n,e={}){if(!n||typeof n!="object")return;let t=JSON.stringify({c:X.colour,l:X.led,f:X.face,w:X.wear});if(gc.some(s=>s.id===n.colour)&&(X.colour=n.colour),go.some(s=>s.id===n.led)&&(X.led=n.led),ju.some(s=>s.id===n.face)&&(X.face=n.face),n.wear&&typeof n.wear=="object"){let s={...Qu};for(let[r]of Ac){let o=n.wear[r];o&&(Rc[r]||[]).some(a=>a.id===o)&&(s[r]=o)}X.wear=s}let i=t!==JSON.stringify({c:X.colour,l:X.led,f:X.face,w:X.wear});if(dr(),i&&!e.quiet){if(w.bounceV+=.8,Ln("star",6),Te.pick(),e.slot&&setTimeout(()=>Mo(Wb[e.slot]||"all"),60),e.slot&&X.wear[e.slot]&&X.life==="ok"&&En()!=="baby"){let s=e.slot==="hand"&&Dn[X.wear.hand]?Dn[X.wear.hand].kind:null,r={drink:"sip",coin:"flip",balloon:"tug",phone:"selfie",icecream:"lick",piggy:"shake",receipt:"read"}[s];setTimeout(()=>xn(r||(e.slot==="watch"?"wrist":"admire"),!0),700)}X.wear.back==="jetpack"&&e.slot==="back"&&Te.whoosh(),e.kind==="led"&&(w.flash=1),e.kind==="face"&&(w.squint=0,w.idleFaceT=0)}}var p0={buy:()=>{Te.coin(),setTimeout(()=>Te.up(),120),Ln("star",18),w.bounceV+=1.4,w.spin=1,vc(3)},earn:n=>{Te.coin(),vc(Math.min(6,Math.max(1,Math.round((n&&n.points||10)/10)))),n&&n.points&&G0("+"+n.points),w.bounceV+=1,w.squint=.8},cheer:()=>{let n=X.mood;X.mood="cheer",Te.up(),Ln("star",12),setTimeout(()=>{X.mood==="cheer"&&(X.mood=n==="cheer"?"happy":n)},2600)},wave:()=>{w.wave=1.4,Te.giggle()},spin:()=>{w.spin=1,w.dizzy=1.4,Te.whoosh(),setTimeout(()=>Te.giggle(),500)},surprise:()=>{w.spin=1,Ln("star",14),Te.up(),w.bounceV+=1.3},dance:()=>xn("dance",!0),cross:()=>xn("stomp",!0),munch:()=>xn("munch",!0),buzz:()=>xn("buzz",!0),flex:()=>xn("flex",!0),gym:n=>xn(n&&n.workout&&Ds[n.workout]?n.workout:"gym",!0),bags:()=>{w.bounceV+=.6,Te.thud()},act:n=>n&&xn(n.action,!0),shake:()=>{w.bounceV+=.5,Ke(300,.12,{type:"triangle",vol:.05,slide:.7})}};function $u(n){if(!(!n||typeof n!="object"))switch(n.type){case"init":zn=null,n.body&&wa(n.body,!0),typeof n.sound=="boolean"&&(uc=n.sound),n.status&&_c(n.status,!0),Pa(n.look,{quiet:!0}),n.focus&&Mo(n.focus);break;case"look":Pa(n.look,n);break;case"status":_c(n.status||{},!!n.quiet);break;case"body":wa(n.body,!!n.quiet);break;case"sizeReveal":mb(n);break;case"reducedMotion":Cs=!!n.on;break;case"focus":Mo(n.kind||"all");break;case"fx":!zn&&p0[n.name]&&p0[n.name](n);break;case"sound":uc=!!n.on,uc&&Te.pick();break;case"pause":if(n.on)w.paused=!0,w.pausedAt=performance.now();else if(w.paused){w.paused=!1;let e=performance.now()-(w.pausedAt||0);Ec=performance.now(),Sc||(Sc=requestAnimationFrame(df)),e>8e3&&X.life==="ok"&&En()!=="baby"&&setTimeout(()=>xn("hello",!0),400)}break;case"touch":k0();break;case"faceThumbs":{let e=(go.find(r=>r.id===n.led)||go[0]).hex,t={},i=document.createElement("canvas");i.width=192,i.height=130;let s=i.getContext("2d");for(let r of ju)La(s,i.width,i.height,{expr:r.id,col:e,glow:.9,t:1.3}),t[r.id]=i.toDataURL("image/png");Us("faceThumbs",{led:n.led,thumbs:t});break}default:}}var nm=n=>{let e=n&&n.data;if(typeof e=="string")try{e=JSON.parse(e)}catch{return}$u(e)};window.addEventListener("message",nm);document.addEventListener("message",nm);window.StashScene={handle:$u,catalogue:{SHELLS:gc,LEDS:go,FACES:ju,SLOTS:Ac,ITEMS:Rc,BABY_OK:g0,HIDES_ANTENNA:y0},drawFace:La,ledHex:yo,state:X,debug:{clipReport:tm,clipSweep:cM,fit:n=>{Q0=!!n},fitMs:pc,simulate:oo,anim:w,faceParams:V0,setStatus:_c,setLookFromHost:Pa,focusOn:Mo,built:St,act:U,startAction:n=>xn(n,!0),render:()=>yc(),ACTIONS:bo,GRIPS:Dn,NEEDS:xc,gymProps:Da,WORKOUT_KIT:Ds,dumbbells:is,headShell:Uc,body:Mi,shirt:st,hemPlane:va,torso:bn,root:vt,legs:hr,lowestY:fo,footY:Ju,jackMotion:q0,setBody:wa,bodyNow:pt,armL:zt,armR:Mt,setGrip:hi,applyLook:dr,poseTarget:H0,bloom:n=>(n||(Zn=null,Xn=null),!!Zn),pause:n=>$u({type:"pause",on:!!n}),cam:()=>({pos:rn.position.toArray().map(n=>+n.toFixed(2)),target:Xt.target.toArray().map(n=>+n.toFixed(2)),baseDist:Ca,min:Xt.minDistance}),camAt:(n="all",e=1,t=.25,i=1.4)=>{let s={handL:zt.hand,handR:Mt.hand,head:ft,body:Mi,all:vt}[n]||vt;Eo=0,Tt.on=!1,Xt.minDistance=.05,wt.updateMatrixWorld(!0);let r=new v;s.getWorldPosition(r),n==="all"&&r.set(0,.9,0),Xt.target.copy(r),rn.position.copy(r).add(new v().setFromSpherical(new _i(Ca*e,i,t))),rn.lookAt(r),rn.updateMatrixWorld(),yc()}}};var hM=()=>{dr(),pf(),Sc=requestAnimationFrame(n=>{Ec=n,df(n)})};hM();Us("booted");})();
